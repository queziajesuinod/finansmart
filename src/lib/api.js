// @ts-nocheck
// Cliente da API do FinançaSmart. O access token (JWT) é curto e vive SÓ na
// memória (nunca no localStorage) — brecha mínima caso haja XSS. A sessão longa
// fica num refresh cookie httpOnly rotativo: quando o access token expira, o
// request() chama /auth/refresh em silêncio e repete a chamada.
import {
  startRegistration,
  startAuthentication,
  browserSupportsWebAuthn,
  browserSupportsWebAuthnAutofill,
} from "@simplewebauthn/browser";

// Em produção o backend serve o próprio frontend, então VITE_API_URL="" (mesma origem).
// Em dev, sem a variável, aponta para o backend local.
const API_URL = (import.meta.env && import.meta.env.VITE_API_URL !== undefined) ? import.meta.env.VITE_API_URL : "http://127.0.0.1:3333";

// Access token em memória (não persiste). Recarregar a página o zera — o boot
// refaz o /auth/refresh pelo cookie.
let accessToken = null;
export function getToken() { return accessToken; }
export function setToken(t) { accessToken = t || null; }
export function clearToken() { accessToken = null; }
export const googleLoginUrl = `${API_URL}/auth/google`;

// Renovação single-flight: várias chamadas que levam 401 ao mesmo tempo
// compartilham um único /auth/refresh em vez de dispararem vários.
let refreshPromise = null;
async function rawRefresh() {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) { accessToken = null; return null; }
    const data = await res.json();
    accessToken = data.token || null;
    return data; // { token, user, access }
  } catch {
    accessToken = null;
    return null;
  }
}
// Entre abas, um lock do navegador faz uma renovação por vez: duas abas usando o
// mesmo cookie juntas pareceriam reuso de token e derrubariam a sessão.
function refreshComLock() {
  return navigator.locks ? navigator.locks.request("fs-refresh", rawRefresh) : rawRefresh();
}
function refreshSession() {
  if (!refreshPromise) refreshPromise = refreshComLock().finally(() => { refreshPromise = null; });
  return refreshPromise;
}

// Endpoints de entrada de sessão: um 401 aqui é "credencial inválida", não
// "token expirado" — não faz sentido tentar refresh (evita loop).
const NO_REFRESH = /^\/auth\/(login|register|refresh|logout|webauthn\/login)/;

// Revisão de cada coleção, como veio do servidor. Vai em X-Data-Rev nos PUTs de
// /api/<coleção>; se outro aparelho salvou depois, o servidor responde 409
// (code "stale_data") em vez de deixar este sobrescrever com dados antigos.
const revs = {};
let revsCarregadas = false;
const chaveRev = (method, path) => (method === "PUT" && path.startsWith("/api/") ? path.slice(5).replace(/-/g, "_") : null);

async function request(method, path, body, _retried = false) {
  const chave = chaveRev(method, path);
  const res = await fetch(`${API_URL}${path}`, {
    method,
    credentials: "include", // envia/recebe o refresh cookie httpOnly
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(chave && revsCarregadas ? { "X-Data-Rev": String(revs[chave] ?? 0) } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Access token expirado: renova pelo cookie (uma vez) e repete a chamada.
  if (res.status === 401 && !_retried && !NO_REFRESH.test(path)) {
    const refreshed = await refreshSession();
    if (refreshed) return request(method, path, body, true);
  }

  let data = null;
  try { data = await res.json(); } catch { /* sem corpo */ }

  if (!res.ok) {
    const err = new Error((data && data.error) || `Erro ${res.status}`);
    err.status = res.status;
    err.code = data && data.code;
    err.data = data;
    if (res.status === 401) clearToken();
    throw err;
  }
  if (chave && data && typeof data.rev === "number") revs[chave] = data.rev;
  return data;
}

// ─── Auth ────────────────────────────────────────────────────
export async function authConfig() {
  try { return await request("GET", "/auth/config"); } catch { return { googleEnabled: false }; }
}
export async function register(payload) {
  const data = await request("POST", "/auth/register", payload);
  setToken(data.token);
  return data; // { token, user, access }
}
export async function login(payload) {
  const data = await request("POST", "/auth/login", payload);
  setToken(data.token);
  return data;
}
// Presença: marca o usuário como online. Best-effort, não afeta o uso do app.
export async function ping() {
  try { await request("POST", "/auth/ping"); } catch { /* offline ou sessão expirada */ }
}
export async function me() {
  return request("GET", "/auth/me"); // { user, access }
}
// Boot/reabertura: tenta restaurar a sessão pelo refresh cookie. null se não há sessão.
export async function refresh() {
  return refreshSession(); // { token, user, access } | null
}
// Retrospectiva mensal aberta: some em todos os aparelhos da pessoa.
export function retrospectivaVista(mes) { return request("POST", "/auth/retrospectiva/vista", { mes }); }
export function novidadesVistas(versao) { return request("POST", "/auth/novidades/vistas", { versao }); }
// "Ainda usa?" de uma assinatura: "sim", "nao" ou null (apaga). → { assinaturasUso }
export function responderAssinatura(chave, uso) { return request("POST", "/auth/assinaturas/uso", { chave, uso }); }
export function updateProfile(payload) { return request("PUT", "/auth/profile", payload); } // { user }
export function changePassword(payload) { return request("POST", "/auth/change-password", payload); }
export async function logout() {
  try { await request("POST", "/auth/logout"); } catch { /* best-effort */ }
  clearToken();
}

// ─── Passkeys (WebAuthn) ─────────────────────────────────────
export function webauthnSupported() { return browserSupportsWebAuthn(); }
export function webauthnAutofillSupported() { return browserSupportsWebAuthnAutofill(); }

// Cria uma passkey para a conta logada (pede Face ID / digital).
export async function registerPasskey(nome) {
  const options = await request("POST", "/auth/webauthn/register/options");
  const response = await startRegistration({ optionsJSON: options });
  return request("POST", "/auth/webauthn/register/verify", { response, nome }); // { passkeys }
}

// Login sem senha. Se autofill=true, usa a UI condicional (sugestão no campo).
export async function loginWithPasskey({ autofill = false } = {}) {
  const options = await request("POST", "/auth/webauthn/login/options");
  const response = await startAuthentication({ optionsJSON: options, useBrowserAutofill: autofill });
  const data = await request("POST", "/auth/webauthn/login/verify", { response });
  setToken(data.token);
  return data; // { token, user, access }
}

export function listPasskeys() { return request("GET", "/auth/webauthn/credentials"); } // { passkeys }
export function deletePasskey(id) { return request("DELETE", `/auth/webauthn/credentials/${id}`); }

// ─── Dispositivos / sessões ativas ───────────────────────────
export function listSessions() { return request("GET", "/auth/sessions"); } // { sessions }
export function revokeSession(id) { return request("DELETE", `/auth/sessions/${id}`); }

// ─── Web Push (notificações no celular) ──────────────────────
export function pushVapidKey() { return request("GET", "/auth/push/key"); } // { key }
export function pushSubscribe(sub) { return request("POST", "/auth/push/subscribe", sub); }
export function pushUnsubscribe(endpoint) { return request("POST", "/auth/push/unsubscribe", { endpoint }); }

// ─── Família (household) ─────────────────────────────────────
export function householdMembers() { return request("GET", "/auth/household/members"); } // { members, invites, canManage, ownerNome }
export function createHouseholdInvite(body) { return request("POST", "/auth/household/invites", body); } // { token, url, ... }
export function revokeHouseholdInvite(id) { return request("DELETE", `/auth/household/invites/${id}`); }
export function getHouseholdInvite(token) { return request("GET", `/auth/household/invites/${token}`); } // { valido, nome, ownerNome, role }
export async function acceptHouseholdInvite(token, body) {
  const data = await request("POST", `/auth/household/invites/${token}/accept`, body);
  setToken(data.token);
  return data; // { token, user, access }
}
export function setMemberRole(id, role) { return request("PUT", `/auth/household/members/${id}/role`, { role }); }
export function removeMember(id) { return request("DELETE", `/auth/household/members/${id}`); }

// ─── Estado (dados do domínio) ───────────────────────────────
const numToInput = (n) => (n && Number(n) !== 0 ? String(n) : "");

// Carrega tudo e converte para os formatos que o Dashboard já usa.
export async function getState() {
  const s = await request("GET", "/api/state");
  for (const k of Object.keys(revs)) delete revs[k];
  Object.assign(revs, s.revs || {});
  revsCarregadas = true;

  const incomes = {};
  for (const i of s.incomes || []) {
    incomes[`${i.ano}-${i.mes}`] = { renda: numToInput(i.renda), extra: numToInput(i.extra) };
  }

  const despesas = {};
  for (const d of s.despesas || []) {
    const key = `${d.ano}-${d.mes}`;
    (despesas[key] = despesas[key] || []).push({
      id: d.id, descricao: d.descricao, valor: Number(d.valor) || 0,
      categoria: d.categoria, data: d.data, fixo: !!d.fixo, membroId: d.membroId || null,
    });
  }

  return {
    incomes,
    despesas,
    emprestimos: s.emprestimos || [],
    parcelados: s.parcelados || [],
    cartoes: s.cartoes || [],
    goals: s.goals || [],
    budgets: s.budgets || [],
    categoryRules: s.categoryRules || {},
    globalCategoryRules: s.globalCategoryRules || {},
    avisoGlobal: s.avisoGlobal || "",
    cardProfiles: s.cardProfiles || [],
    membros: s.membros || [],
    holerites: s.holerites || [],
    rendasExtras: s.rendasExtras || [],
    investimentos: s.investimentos || [],
  };
}

// parse da chave "ano-monthIdx"
function parseKey(key) {
  const [ano, mes] = String(key).split("-");
  return { ano: parseInt(ano, 10), mes: parseInt(mes, 10) };
}

// ─── Saves (replace-all por coleção) ─────────────────────────
export function saveIncomes(map) {
  const arr = Object.entries(map || {}).map(([key, v]) => {
    const { ano, mes } = parseKey(key);
    return { ano, mes, renda: v.renda, extra: v.extra };
  });
  return request("PUT", "/api/incomes", arr);
}

export function saveDespesas(map) {
  const arr = [];
  for (const [key, list] of Object.entries(map || {})) {
    const { ano, mes } = parseKey(key);
    for (const d of list || []) {
      arr.push({ descricao: d.descricao, valor: d.valor, categoria: d.categoria, data: d.data, fixo: d.fixo, ano, mes, membroId: d.membroId || null });
    }
  }
  return request("PUT", "/api/despesas", arr);
}

export function saveEmprestimos(arr) { return request("PUT", "/api/emprestimos", arr || []); }
export function saveParcelados(arr) { return request("PUT", "/api/parcelados", arr || []); }
export function saveCartoes(arr) { return request("PUT", "/api/cartoes", arr || []); }
export function saveGoals(arr) { return request("PUT", "/api/goals", arr || []); }
export function saveBudgets(arr) { return request("PUT", "/api/budgets", arr || []); }
export function saveCategoryRules(map) { return request("PUT", "/api/category-rules", map || {}); }
export function saveCardProfiles(arr) { return request("PUT", "/api/card-profiles", arr || []); }
export function saveMembros(arr) { return request("PUT", "/api/membros", arr || []); }
export function saveHolerites(arr) { return request("PUT", "/api/holerites", arr || []); }
export function saveRendasExtras(arr) { return request("PUT", "/api/rendas-extras", arr || []); }
export function saveInvestimentos(arr) { return request("PUT", "/api/investimentos", arr || []); }

// "Começar do zero": apaga todas as coleções financeiras (só o titular). Destrutivo.
export function resetAllData() { return request("POST", "/api/reset", { confirmacao: true }); }

// ─── Leitura de fatura com IA (reforço) ──────────────────────
// Envia o texto já extraído do PDF (o PDF não sai do dispositivo) e recebe as
// compras estruturadas. refMonth é 1-12.
export function aiImportFatura({ texto, refYear, refMonth }) {
  return request("POST", "/api/import/ai", { texto, refYear, refMonth });
}

// Registra o resumo de uma importação (métricas + correções) p/ a análise do admin.
// Best-effort: nunca deve travar a importação, então o chamador ignora erros.
export function saveImportLog(report) { return request("POST", "/api/import-log", report || {}); }

// ─── Assistente financeiro (IA) ──────────────────────────────
export function askAssistant({ pergunta, contexto, historico }) {
  return request("POST", "/api/assistant", { pergunta, contexto, historico });
}

// ─── Planos (tela de assinatura) ─────────────────────────────
export function getPlans() { return request("GET", "/plans"); }

// ─── Administração (só para role admin) ──────────────────────
export const admin = {
  modules: () => request("GET", "/admin/modules"),
  moduleCreate: (b) => request("POST", "/admin/modules", b),
  moduleUpdate: (id, b) => request("PUT", `/admin/modules/${id}`, b),
  moduleDelete: (id) => request("DELETE", `/admin/modules/${id}`),
  plans: () => request("GET", "/admin/plans"),
  planCreate: (b) => request("POST", "/admin/plans", b),
  planUpdate: (id, b) => request("PUT", `/admin/plans/${id}`, b),
  planDelete: (id) => request("DELETE", `/admin/plans/${id}`),
  users: (qs = "") => request("GET", `/admin/users${qs ? `?${qs}` : ""}`),
  userDetail: (id) => request("GET", `/admin/users/${id}`),
  userGrant: (id, b) => request("POST", `/admin/users/${id}/grant`, b),
  userRevoke: (id) => request("POST", `/admin/users/${id}/revoke`),
  userDelete: (id, confirmacao) => request("DELETE", `/admin/users/${id}`, { confirmacao }),
  userRole: (id, b) => request("POST", `/admin/users/${id}/role`, b),
  imports: (page = 1) => request("GET", `/admin/imports?page=${page}`),
  globalRulePromote: (b) => request("POST", "/admin/global-rules", b),
  globalRuleDelete: (id) => request("DELETE", `/admin/global-rules/${id}`),
  overview: () => request("GET", "/admin/overview"),
  settings: () => request("GET", "/admin/settings"),
  settingsSave: (b) => request("PUT", "/admin/settings", b),
};
