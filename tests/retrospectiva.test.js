import test from "node:test";
import assert from "node:assert/strict";
import { mesDaRetrospectiva, montarRetrospectiva, compararMeses } from "../src/lib/retrospectiva.js";

const base = { ano: 2026, mesIdx: 10, mes: "2026-11", atual: { entrou: 5000, saiu: 3000 }, anterior: { entrou: 5000, saiu: 2000 } };
const compra = (descricao, valor, categoria, parcelas = 1) => ({ descricao, valor, categoria, parcelas });

test("mês da retrospectiva é o anterior, inclusive na virada do ano e no dia 31", () => {
  assert.deepEqual(mesDaRetrospectiva(new Date(2027, 0, 1)), { ano: 2026, mesIdx: 11, mes: "2026-12" });
  assert.equal(mesDaRetrospectiva(new Date(2026, 11, 31)).mes, "2026-11");
});

test("mês sem movimento não gera retrospectiva", () => {
  assert.equal(montarRetrospectiva({ ...base, atual: { entrou: 0, saiu: 0 } }), null);
});

test("top 3 soma lançamentos e cartão do mês, desconta estorno e ignora outras faturas", () => {
  const r = montarRetrospectiva({
    ...base,
    despesas: [{ categoria: "moradia", valor: 500 }, { categoria: "saude", valor: 10 }],
    cartoes: [
      { mesRef: "2026-10", total: 390, compras: [compra("Mercado", 300, "alimentacao"), compra("Uber", 150, "transporte"), compra("Estorno Uber", -60, "transporte")] },
      { mesRef: "2026-9", total: 9999, compras: [compra("Viagem", 9999, "lazer")] },
    ],
  });
  assert.deepEqual(r.categorias.map((c) => [c.id, c.total, c.pct]), [["moradia", 500, 56], ["alimentacao", 300, 33], ["transporte", 90, 10]]);
  assert.equal(r.saldo, 2000);
});

test("cartão: maior compra avulsa, lugar favorito e peso das parcelas", () => {
  const cartoes = [{ mesRef: "2026-10", total: 1000, compras: [
    compra("iFood", 50, "alimentacao"), compra("iFood", 70, "alimentacao"), compra("Farmácia", 180, "saude"), compra("Notebook 03/10", 700, "outros", 10),
  ] }];
  const { cartao } = montarRetrospectiva({ ...base, cartoes });
  assert.deepEqual(cartao.maiorCompra, { nome: "Farmácia", valor: 180 });
  assert.deepEqual(cartao.favorito, { nome: "iFood", vezes: 2, total: 120 });
  assert.deepEqual(cartao.parcelas, { qtd: 1, valor: 700, pct: 70 });
  assert.equal(montarRetrospectiva({ ...base, cartoes, comCartao: false }).cartao, null);
  assert.equal(montarRetrospectiva(base).cartao, null);
});

test("comparação com o mês anterior", () => {
  assert.equal(compararMeses(150, 100, "outubro"), "50% a mais que em outubro");
  assert.equal(compararMeses(80, 100, "outubro"), "20% a menos que em outubro");
  assert.equal(compararMeses(100, 100, "outubro"), "No mesmo ritmo de outubro");
  assert.equal(compararMeses(350, 100, "outubro"), "3 vezes o de outubro");
  assert.equal(compararMeses(100, 0, "outubro"), null);
});
