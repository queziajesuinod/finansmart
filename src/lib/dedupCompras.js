// Dedup de compras/pagamentos ao salvar uma fatura importada (reimportação).
//
// Assinatura = DATA + VALOR + COMERCIANTE + PARCELA. O comerciante evita que duas
// compras distintas de mesma data e valor (dois cafés de R$ 10 no mesmo dia) sejam
// tomadas como a mesma. A PARCELA é essencial: bancos como Itaú e Bradesco imprimem
// a data da compra ORIGINAL em toda parcela, e o leitor tira o "05/08" da descrição —
// sem o nº da parcela, a 06/08 desta fatura colidia com a 05/08 da fatura anterior e
// era descartada, derrubando o total ao importar o mês seguinte.

const normDesc = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 40);

/**
 * @param {{ data?: string, valor?: number, descricao?: string, parcelas?: number, parcelaAtual?: number }} c
 * @returns {string}
 */
export function assinaturaCompra(c) {
  const parcela = `${c.parcelaAtual || 1}/${c.parcelas || 1}`;
  return `${c.data}|${Math.round((c.valor || 0) * 100)}|${normDesc(c.descricao)}|${parcela}`;
}

/**
 * Separa os itens novos dos que já existem nas faturas salvas.
 * @param {Array<object>} itens       compras (ou pagamentos) lidos da fatura
 * @param {Array<object>} faturas     cartões já salvos
 * @param {"compras"|"pagamentos"} campo lista da fatura salva a comparar
 * @returns {{ novas: Array<object>, duplicadas: number }}
 */
export function separarJaImportadas(itens, faturas, campo = "compras") {
  const existentes = new Set();
  (faturas || []).forEach((f) => (f[campo] || []).forEach((x) => existentes.add(assinaturaCompra(x))));
  const novas = (itens || []).filter((c) => !existentes.has(assinaturaCompra(c)));
  return { novas, duplicadas: (itens || []).length - novas.length };
}
