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
  const centavos = Math.round((Number.parseFloat(c.valor) || 0) * 100);
  return `${c.data}|${centavos}|${normDesc(c.descricao)}|${parcela}`;
}

// Mapa assinatura → fatura salva onde ela aparece (a primeira encontrada).
function indexarFaturas(faturas, campo) {
  const onde = new Map();
  (faturas || []).forEach((f) => (f[campo] || []).forEach((x) => {
    const k = assinaturaCompra(x);
    if (!onde.has(k)) onde.set(k, f);
  }));
  return onde;
}

/**
 * Para cada item, a fatura salva em que ele já aparece (ou null). Usado na
 * revisão para avisar o usuário ANTES de salvar.
 * @param {Array<object>} itens
 * @param {Array<object>} faturas
 * @param {"compras"|"pagamentos"} campo
 * @returns {Array<object|null>}
 */
export function encontrarDuplicadas(itens, faturas, campo = "compras") {
  const onde = indexarFaturas(faturas, campo);
  return (itens || []).map((c) => onde.get(assinaturaCompra(c)) || null);
}

/**
 * Separa os itens novos dos que já existem nas faturas salvas.
 * @param {Array<object>} itens       compras (ou pagamentos) lidos da fatura
 * @param {Array<object>} faturas     cartões já salvos
 * @param {"compras"|"pagamentos"} campo lista da fatura salva a comparar
 * @param {Set<number>} manter        índices que o usuário confirmou NÃO serem duplicados
 * @returns {{ novas: Array<object>, duplicadas: number }}
 */
export function separarJaImportadas(itens, faturas, campo = "compras", manter = new Set()) {
  const onde = encontrarDuplicadas(itens, faturas, campo);
  const novas = (itens || []).filter((_, i) => !onde[i] || manter.has(i));
  return { novas, duplicadas: (itens || []).length - novas.length };
}
