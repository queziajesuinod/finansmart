// @ts-nocheck
// Planejamento do mês: quanto dá para gastar por dia, estimativa de fatura que
// ainda não chegou e a folga que aparece quando parcelas acabam.
import { addMonths, daysInMonth, mesRefDe } from "./constants.js";
import { parcelaEmprestimoNoMes } from "./finance.js";
import { merchantKey } from "./parseFatura.js";

const MESES_DE_BASE = 3;
const idx = (ano, mesIdx) => ano * 12 + mesIdx;
const idxDaFatura = (c) => { const [a, m] = String(c.mesRef || "").split("-").map(Number); return idx(a, m); };
const chaveCartao = (c) => String(c.nome || c.banco || "").toLowerCase().trim();

// Fatura estimada em (ano, mesIdx) para os cartões SEM fatura importada naquele mês:
// média das últimas faturas de cada um (até 3, anteriores ou iguais a `ref`). As
// parcelas ficam de fora: elas já entram na conta pela lista de Parcelados.
export function faturaEstimada(cartoes, ano, mesIdx, ref) {
  const alvo = idx(ano, mesIdx), fim = idx(ref.ano, ref.mesIdx);
  const comFatura = new Set((cartoes || []).filter((c) => idxDaFatura(c) === alvo).map(chaveCartao));
  const porCartao = new Map();
  for (const c of cartoes || []) {
    const i = idxDaFatura(c), chave = chaveCartao(c);
    if (comFatura.has(chave) || !(i <= fim && i >= fim - MESES_DE_BASE)) continue;
    const parcelas = (c.compras || []).filter((x) => x.parcelas > 1).reduce((s, x) => s + (Number(x.valor) || 0), 0);
    const meses = porCartao.get(chave) || new Map();
    meses.set(i, (meses.get(i) || 0) + Math.max(0, (Number(c.total) || 0) - parcelas));
    porCartao.set(chave, meses);
  }
  let total = 0;
  for (const meses of porCartao.values()) {
    const ultimas = [...meses].sort((a, b) => b[0] - a[0]).slice(0, MESES_DE_BASE).map(([, v]) => v);
    total += ultimas.reduce((s, v) => s + v, 0) / ultimas.length;
  }
  return total;
}

// Contas marcadas como fixas no mês passado que ainda não foram lançadas neste.
export function fixasPendentes(doMes, doMesAnterior) {
  const lancadas = new Set((doMes || []).map((d) => merchantKey(d.descricao)));
  return (doMesAnterior || []).filter((d) => d.fixo && !lancadas.has(merchantKey(d.descricao))).reduce((s, d) => s + (Number(d.valor) || 0), 0);
}

// Quanto dá para gastar por dia até o fim do mês (contando hoje). O gasto de hoje
// volta para a conta, para o número do dia não mudar a cada lançamento.
export function limiteDiario({ hoje = new Date(), renda, gastos, cartaoEstimado = 0, fixas = 0, metas = 0, gastoHoje = 0 }) {
  const ultimoDia = daysInMonth(hoje.getFullYear(), hoje.getMonth());
  const dias = ultimoDia - hoje.getDate() + 1;
  const semMetas = renda - gastos - cartaoEstimado - fixas;
  const livre = semMetas - metas;
  const situacao = semMetas < 0 ? "vermelho" : livre < 0 ? "metas" : "ok";
  const porDia = Math.max(0, (livre + gastoHoje) / dias);
  return { situacao, ultimoDia, dias, semMetas, livre, porDia, restaHoje: porDia - gastoHoje, porDiaAmanha: dias > 1 ? Math.max(0, livre / (dias - 1)) : null };
}

// Parcelas e empréstimos que terminam logo: por mês em que a folga começa,
// { ano, mesIdx, mes, total, itens }. `total` é o valor que sobra por mês.
export function folgasFuturas({ parcelados = [], emprestimos = [], hoje = new Date(), meses = 6 }) {
  const porMes = new Map();
  const somar = (i, item) => porMes.set(i, [...(porMes.get(i) || []), item]);
  const agora = idx(hoje.getFullYear(), hoje.getMonth());
  for (const p of parcelados) {
    const fim = addMonths(p.dataCompra, p.totalParcelas - 1);
    const i = idx(fim.getFullYear(), fim.getMonth()) + 1;
    if (i > agora && i <= agora + meses && p.valorParcela > 0) somar(i, { nome: p.descricao, valor: Number(p.valorParcela) });
  }
  for (const e of emprestimos) {
    for (let i = agora + 1; i <= agora + meses; i++) {
      const ultima = parcelaEmprestimoNoMes(e, Math.floor((i - 1) / 12), (i - 1) % 12);
      if (ultima && !parcelaEmprestimoNoMes(e, Math.floor(i / 12), i % 12)) { somar(i, { nome: e.instituicao || "Empréstimo", valor: ultima.valor }); break; }
    }
  }
  return [...porMes].sort((a, b) => a[0] - b[0]).map(([i, itens]) => {
    const ano = Math.floor(i / 12), mesIdx = i % 12;
    return { ano, mesIdx, mes: mesRefDe(ano, mesIdx), itens, total: itens.reduce((s, x) => s + x.valor, 0) };
  });
}
