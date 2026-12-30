import test from "node:test";
import assert from "node:assert/strict";
import { faturaEstimada, fixasPendentes, limiteDiario, folgasFuturas } from "../src/lib/planejamento.js";
import { planoMeta, reservaMetas, reservaFutura, atualizarGuardado, previsaoMeta } from "../src/lib/metas.js";
import { interpretarCompra, avaliarCompra, sugerirCompra } from "../src/lib/compra.js";

const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≉ ${b}`);
const HOJE = new Date(2026, 11, 22, 15); // 22/dez: faltam 10 dias contando hoje
const fluxo = (...saldos) => Array.from({ length: 30 }, (_, i) => ({ mesIdx: i % 12, ano: 2027, saldo: saldos[i] ?? saldos[saldos.length - 1] }));

test("limite diário desconta tudo e divide pelos dias que faltam, contando hoje", () => {
  const r = limiteDiario({ hoje: HOJE, renda: 5000, gastos: 3000, cartaoEstimado: 500, fixas: 200, metas: 300 });
  assert.deepEqual([r.situacao, r.dias, r.ultimoDia, r.porDia], ["ok", 10, 31, 100]);
});

test("gasto de hoje não muda o limite do dia, só o que resta", () => {
  const antes = limiteDiario({ hoje: HOJE, renda: 5000, gastos: 4000 });
  const depois = limiteDiario({ hoje: HOJE, renda: 5000, gastos: 4130, gastoHoje: 130 });
  assert.equal(depois.porDia, antes.porDia);
  assert.equal(depois.restaHoje, -30);
  perto(depois.porDiaAmanha, 870 / 9);
});

test("separa conta no vermelho de meta que não cabe; último dia não divide por zero", () => {
  assert.equal(limiteDiario({ hoje: HOJE, renda: 1000, gastos: 1200 }).situacao, "vermelho");
  assert.equal(limiteDiario({ hoje: HOJE, renda: 1000, gastos: 900, metas: 300 }).situacao, "metas");
  const fim = limiteDiario({ hoje: new Date(2026, 11, 31), renda: 1000, gastos: 900 });
  assert.deepEqual([fim.dias, fim.porDia, fim.porDiaAmanha], [1, 100, null]);
});

test("fatura estimada: média por cartão, sem parcelas, só para quem não tem fatura no mês", () => {
  const c = (nome, mesRef, total, parcela = 0) => ({ nome, mesRef, total, compras: parcela ? [{ valor: parcela, parcelas: 5 }] : [] });
  const cartoes = [c("Nubank", "2026-9", 1000, 200), c("Nubank", "2026-10", 1200), c("Itaú", "2026-10", 300), c("Itaú", "2026-11", 500), c("Antigo", "2026-1", 9999)];
  const ref = { ano: 2026, mesIdx: 11 };
  assert.equal(faturaEstimada(cartoes, 2026, 11, ref), 1000);
  assert.equal(faturaEstimada(cartoes, 2027, 1, ref), 1400);
  assert.equal(faturaEstimada([], 2027, 1, ref), 0);
});

test("contas fixas do mês passado ainda não lançadas", () => {
  const antes = [{ descricao: "Aluguel", valor: 2000, fixo: true }, { descricao: "Internet", valor: 100, fixo: true }, { descricao: "Pizza", valor: 80 }];
  assert.equal(fixasPendentes([{ descricao: "aluguel ", valor: 2100 }], antes), 100);
});

test("folga começa no mês seguinte à última parcela e junta parcelas com empréstimo", () => {
  const parcelados = [
    { descricao: "TV", dataCompra: "2026-10-31", totalParcelas: 5, valorParcela: 200 },      // última em fev
    { descricao: "Curso", dataCompra: "2026-01-10", totalParcelas: 12, valorParcela: 50 },    // última em dez
    { descricao: "Longe", dataCompra: "2026-12-10", totalParcelas: 24, valorParcela: 999 },
  ];
  const emprestimos = [{ instituicao: "Caixa", sistema: "PRICE", valorContratado: 1200, taxa: 0, parcelas: 12, dataPrimeira: "2026-03-05" }]; // última em fev
  const r = folgasFuturas({ parcelados, emprestimos, hoje: HOJE });
  assert.deepEqual(r.map((f) => [f.mes, f.total, f.itens.length]), [["2027-01", 50, 1], ["2027-03", 300, 2]]);
});

test("metas: valor mensal, reforço só a partir do mês e previsão de conclusão", () => {
  const meta = { alvo: 1200, atual: 0, prazo: "2027-12-20", reforcos: [{ valor: 100, desde: "2027-03" }] };
  assert.deepEqual(planoMeta(meta, HOJE), { resto: 1200, meses: 12, mensal: 100 });
  assert.equal(reservaMetas([meta], HOJE), 100);
  assert.equal(reservaMetas([meta], new Date(2027, 2, 1)), 1200 / 9 + 100);
  assert.deepEqual(previsaoMeta({ ...meta, reforcos: [] }, HOJE), { ano: 2027, mesIdx: 10 });
  assert.deepEqual(previsaoMeta(meta, HOJE), { ano: 2027, mesIdx: 6 });
  assert.equal(previsaoMeta({ alvo: 100, atual: 0 }, HOJE), null);
  assert.equal(reservaMetas([{ alvo: 100, atual: 100, prazo: "2027-12-20" }, { alvo: 500, atual: 0, prazo: "2026-01-01" }], HOJE), 0);
});

test("guardar no mês não libera o dinheiro para gastar; no mês seguinte recalcula", () => {
  const meta = { alvo: 1000, atual: 0, prazo: "2026-12-31" };
  const depois = atualizarGuardado(atualizarGuardado(meta, 100, HOJE), 1000, HOJE);
  assert.deepEqual(depois.inicioMes, { mes: "2026-12", atual: 0 });
  assert.equal(reservaMetas([depois], HOJE), 1000);
  assert.equal(reservaMetas([depois], new Date(2027, 0, 5)), 0);
});

test("reserva futura soma o reforço quando começa e para quando a meta conclui", () => {
  const meta = { alvo: 1200, atual: 0, prazo: "2027-12-20", reforcos: [{ valor: 100, desde: "2027-03" }] };
  assert.deepEqual([[2027, 1], [2027, 2], [2027, 7]].map(([a, m]) => reservaFutura([meta], a, m, HOJE)), [100, 200, 0]);
});

test("entende a frase da compra", () => {
  const casos = {
    "celular, R$ 2.400 em 10x": ["Celular", 2400, 10],
    "notebook 3500 em 12 vezes": ["Notebook", 3500, 12],
    "TV 10x de 240": ["Tv", 2400, 10],
    "iphone 15 por 5 mil em 12x": ["Iphone 15", 5000, 12],
    "geladeira 1.899,90 à vista": ["Geladeira", 1899.9, 1],
    "R$ 300": ["Compra", 300, 1],
    "tênis 299.90 3x": ["Tênis", 299.9, 3],
    "celular 10x R$ 240": ["Celular", 2400, 10],
    "iphone 15 10x 500": ["Iphone 15", 5000, 10],
    "sofá 2400 10x 240": ["Sofá", 2400, 10],
    "xbox 4000 em 10 x": ["Xbox", 4000, 10],
  };
  for (const [frase, [nome, valor, parcelas]] of Object.entries(casos)) assert.deepEqual(interpretarCompra(frase), { nome, valor, parcelas }, frase);
  for (const ruim of ["", "celular", "celular em 10x"]) assert.equal(interpretarCompra(ruim), null, ruim);
});

test("avalia a compra e sugere adiar quando não cabe", () => {
  const f = fluxo(500, 500, 60, 500);
  const r = avaliarCompra(f, { valor: 2400, parcelas: 10 });
  assert.equal(r.cabe, false);
  assert.deepEqual(r.meses.filter((m) => m.depois < 0).map((m) => [m.mesIdx, m.depois]), [[2, -180]]);
  const s = sugerirCompra(f, { valor: 2400, parcelas: 10 });
  assert.deepEqual([s.inicio, s.parcelas, s.parcela], [3, 5, 480]);
  assert.equal(avaliarCompra(f, { valor: 600, parcelas: 10 }).cabe, true);
  assert.equal(sugerirCompra(fluxo(-10), { valor: 100, parcelas: 1 }), null);
});
