// Testes de integração: reforços das metas, uso das assinaturas e novidades vistas.
const test = require("node:test");
const { after } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const app = require("../src/app");
const { sequelize } = require("../src/models");

after(async () => { await sequelize.close(); });

async function novoUsuario() {
  const email = `plan_${Date.now()}_${Math.round(Math.random() * 1e6)}@example.com`;
  const reg = await request(app).post("/auth/register").send({ nome: "Plano", email, senha: "senha12345" });
  const auth = (r) => r.set("Authorization", `Bearer ${reg.body.token}`);
  return {
    post: (url, corpo) => auth(request(app).post(url)).send(corpo),
    put: (url, corpo) => auth(request(app).put(url)).send(corpo),
    get: (url) => auth(request(app).get(url)),
  };
}

test("reforços da meta são salvos e o que vier inválido é descartado", async () => {
  const u = await novoUsuario();
  const bom = { valor: 320, desde: "2027-03", origem: "TV" };
  const ruins = [{ valor: -5, desde: "2027-03" }, { valor: 10, desde: "março" }, null, { valor: "x", desde: "2027-03" }];
  const r = await u.put("/api/goals", [{ nome: "Viagem", alvo: 5000, atual: 0, reforcos: [bom, ...ruins], inicioMes: { mes: "2026-12", atual: 50 } }, { nome: "Sem reforço", alvo: 10, atual: 0, inicioMes: { mes: "x" } }]);
  assert.equal(r.status, 200);
  const { goals } = (await u.get("/api/state")).body;
  assert.deepEqual(goals.find((g) => g.nome === "Viagem").reforcos, [bom]);
  assert.deepEqual(goals.find((g) => g.nome === "Sem reforço").reforcos, []);
  assert.deepEqual(goals.map((g) => g.inicioMes).sort(), [{ mes: "2026-12", atual: 50 }, null]);
});

test("resposta sobre a assinatura é por pessoa, pode mudar e ser apagada", async () => {
  const u = await novoUsuario();
  const responder = (corpo) => u.post("/auth/assinaturas/uso", corpo);
  await responder({ chave: "netflix", uso: "nao" });
  await responder({ chave: "spotify", uso: "sim" });
  const salvo = (await u.get("/auth/me")).body.user.assinaturasUso;
  assert.equal(salvo.netflix.uso, "nao");
  assert.equal(salvo.spotify.uso, "sim");
  assert.ok(!Number.isNaN(Date.parse(salvo.netflix.em)));
  assert.deepEqual(Object.keys((await responder({ chave: "netflix", uso: null })).body.assinaturasUso), ["spotify"]);
  for (const ruim of [{ chave: "__proto__", uso: "sim" }, { chave: "netflix", uso: "talvez" }, { chave: ["a"], uso: "sim" }, {}]) assert.equal((await responder(ruim)).status, 400);
  assert.equal((await request(app).post("/auth/assinaturas/uso").send({ chave: "a", uso: "sim" })).status, 401);
});

test("novidades vistas guardam a maior versão", async () => {
  const u = await novoUsuario();
  const marcar = (versao) => u.post("/auth/novidades/vistas", { versao });
  const vistas = async () => (await u.get("/auth/me")).body.user.novidadesVistas;
  assert.equal(await vistas(), null);
  await marcar("1.9.0");
  await marcar("1.10.0");
  await marcar("1.2.0");
  assert.equal(await vistas(), "1.10.0");
  for (const ruim of ["1.2", "abc", undefined]) assert.equal((await marcar(ruim)).status, 400);
});
