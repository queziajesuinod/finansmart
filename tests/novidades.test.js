import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { VERSOES, compararVersoes, versoesNaoVistas } from "../src/lib/novidades.js";
import { detectarAssinaturas, situacaoAssinatura } from "../src/lib/subscriptions.js";

const raiz = new URL("../", import.meta.url);

test("a versão dos pacotes é a do topo das novidades, e toda imagem citada existe", () => {
  for (const p of ["package.json", "server/package.json"]) assert.equal(JSON.parse(readFileSync(new URL(p, raiz))).version, VERSOES[0].versao, p);
  for (const { versao, itens } of VERSOES) for (const { gif } of itens.filter((i) => i.gif)) for (const ext of ["gif", "png"]) assert.ok(existsSync(new URL(`public/novidades/${versao}/${gif}.${ext}`, raiz)), `${versao}/${gif}.${ext}`);
});

test("só a versão atual tem GIF: os das anteriores são apagados", () => {
  const [atual, ...antigas] = VERSOES;
  assert.deepEqual(antigas.flatMap((v) => v.itens).filter((i) => i.gif), []);
  const pasta = new URL("public/novidades/", raiz);
  assert.deepEqual((existsSync(pasta) ? readdirSync(pasta) : []).filter((p) => p !== atual.versao), []);
});

test("avisa só do que a pessoa ainda não viu, e não avisa conta nova", () => {
  const versoes = [{ versao: "1.10.0", data: "2027-03-01" }, { versao: "1.9.0", data: "2027-02-01" }, { versao: "1.1.0", data: "2026-12-30" }];
  const ver = (q) => versoesNaoVistas(q, versoes).map((v) => v.versao);
  assert.ok(compararVersoes("1.10.0", "1.9.0") > 0);
  assert.deepEqual(ver({ vistas: null, criadoEm: "2026-01-01T00:00:00Z" }), ["1.10.0", "1.9.0", "1.1.0"]);
  assert.deepEqual(ver({ vistas: "1.9.0", criadoEm: "2026-01-01" }), ["1.10.0"]);
  assert.deepEqual(ver({ vistas: "1.10.0", criadoEm: "2026-01-01" }), []);
  assert.deepEqual(ver({ vistas: null, criadoEm: "2027-02-15" }), ["1.10.0"]);
});

test("serviço sem cobrança há mais de 3 meses sai da lista de assinaturas", () => {
  const fatura = (data, ...nomes) => ({ nome: "Nubank", compras: nomes.map((descricao) => ({ descricao, valor: 50, data, parcelas: 1 })) });
  const { itens } = detectarAssinaturas({ cartoes: [fatura("2026-01-10", "Netflix", "Spotify"), fatura("2026-05-10", "Spotify", "Mercado")] });
  assert.deepEqual(itens.map((i) => [i.nome, i.ultima]), [["Spotify", "2026-05-10"]]);
});

test("situação da assinatura conforme a resposta", () => {
  const hoje = new Date("2026-12-30T12:00:00Z"), item = { ultima: "2026-12-10" };
  assert.equal(situacaoAssinatura(item, undefined, hoje), "perguntar");
  assert.equal(situacaoAssinatura(item, { uso: "sim", em: "2026-12-01T10:00:00Z" }, hoje), "usa");
  assert.equal(situacaoAssinatura(item, { uso: "sim", em: "2026-08-01T10:00:00Z" }, hoje), "perguntar");
  assert.equal(situacaoAssinatura(item, { uso: "nao", em: "2026-12-10T10:00:00Z" }, hoje), "cancelar");
  assert.equal(situacaoAssinatura(item, { uso: "nao", em: "2026-11-20T10:00:00Z" }, hoje), "cobrada");
});
