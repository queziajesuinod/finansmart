// Dedup de compras ao salvar uma fatura importada. Regressão: a parcela N de uma
// compra parcelada tem a MESMA data (compra original), valor e descrição (sem o
// "05/08") que a parcela N-1 da fatura anterior — e era descartada como duplicada,
// derrubando o total da fatura ao importar o mês seguinte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { assinaturaCompra, separarJaImportadas, encontrarDuplicadas } from "../src/lib/dedupCompras.js";

const autobel = (parcelaAtual) => ({ data: "2026-04-29", valor: 902.87, descricao: "AUTOBEL VEICULOS", parcelas: 8, parcelaAtual });

test("parcelas diferentes da mesma compra têm assinaturas diferentes", () => {
  assert.notEqual(assinaturaCompra(autobel(5)), assinaturaCompra(autobel(6)));
});

test("a mesma parcela (reimportação da mesma fatura) tem a mesma assinatura", () => {
  assert.equal(assinaturaCompra(autobel(6)), assinaturaCompra({ ...autobel(6), descricao: "  autobel   veiculos " }));
});

test("compra à vista sem campos de parcela equivale a 1/1", () => {
  const a = { data: "2026-10-12", valor: 99.95, descricao: "RI HAPPY" };
  assert.equal(assinaturaCompra(a), assinaturaCompra({ ...a, parcelas: 1, parcelaAtual: 1 }));
});

test("importar o mês seguinte mantém as parcelas novas", () => {
  const faturasSalvas = [{ compras: [autobel(5)] }];
  const { novas, duplicadas } = separarJaImportadas([autobel(6)], faturasSalvas);
  assert.equal(novas.length, 1);
  assert.equal(duplicadas, 0);
});

test("valor em texto (como vem do formulário de revisão) gera a mesma assinatura", () => {
  assert.equal(assinaturaCompra({ ...autobel(6), valor: "902.87" }), assinaturaCompra(autobel(6)));
});

test("encontrarDuplicadas aponta em qual fatura salva cada item já existe", () => {
  const fatSet = { id: "f1", nome: "Itaú Azul", mesRef: "2026-8", compras: [autobel(6)] };
  const avista = { data: "2026-10-12", valor: 99.95, descricao: "RI HAPPY" };
  const r = encontrarDuplicadas([autobel(6), avista], [fatSet]);
  assert.equal(r.length, 2);
  assert.equal(r[0], fatSet);
  assert.equal(r[1], null);
});

test("itens marcados para manter não são descartados mesmo se repetidos", () => {
  const faturasSalvas = [{ compras: [autobel(6)] }];
  const { novas, duplicadas } = separarJaImportadas([autobel(6)], faturasSalvas, "compras", new Set([0]));
  assert.equal(novas.length, 1);
  assert.equal(duplicadas, 0);
});

test("reimportar a mesma fatura descarta o que já existe", () => {
  const faturasSalvas = [{ compras: [autobel(6)] }];
  const avista = { data: "2026-10-12", valor: 99.95, descricao: "RI HAPPY", parcelas: 1, parcelaAtual: 1 };
  const { novas, duplicadas } = separarJaImportadas([autobel(6), avista], faturasSalvas);
  assert.deepEqual(novas, [avista]);
  assert.equal(duplicadas, 1);
});
