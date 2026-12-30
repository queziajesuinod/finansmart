// @ts-nocheck
// "Posso comprar?": entende a frase digitada e testa a compra na previsão de meses.
export const MAX_PARCELAS = 24;
export const MAX_ADIAMENTO = 5;           // até quantos meses adiar ao sugerir
const PARCELAS_SUGERIDAS = 12;
const NUM = "(?:\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)";

function paraNumero(txt) {
  if (txt.includes(",")) return parseFloat(txt.replace(/\./g, "").replace(",", "."));
  return parseFloat(/^\d{1,3}(\.\d{3})+$/.test(txt) ? txt.replace(/\./g, "") : txt);
}

// "celular, R$ 2.400 em 10x" → { nome, valor, parcelas }. Aceita "10x de 240",
// "12 vezes", "5 mil" e "à vista". null se não houver valor.
export function interpretarCompra(frase) {
  let resto = ` ${String(frase || "").toLowerCase()} `;
  let parcelas = 1, valor = null;
  const comDe = resto.match(new RegExp(`(\\d{1,2})\\s*(?:x|vezes|parcelas)\\s*de\\s*(?:r\\$)?\\s*(${NUM})`));
  // "10x R$ 240" também é o valor da parcela, a não ser que a frase traga um valor maior (o total).
  const colado = comDe ? null : resto.match(new RegExp(`(\\d{1,2})\\s*(?:x|vezes|parcelas)\\s*(?:r\\$)?\\s*(${NUM})(?!\\s*mil(?![a-z]))`));
  const outros = colado ? [...resto.replace(colado[0], " ").matchAll(new RegExp(NUM, "g"))].map((m) => paraNumero(m[0])) : [];
  const valorDaParcela = comDe || (colado && outros.every((n) => n < paraNumero(colado[2])) ? colado : null);
  const vezes = comDe || colado || resto.match(/(\d{1,2})\s*(?:x(?![a-z])|vezes|parcelas)/);
  if (vezes) { parcelas = Math.max(1, parseInt(vezes[1], 10)); resto = resto.replace(vezes[0], " "); }
  if (valorDaParcela) valor = parcelas * paraNumero(valorDaParcela[2]);
  else {
    const achados = [...resto.matchAll(new RegExp(`(r\\$)?\\s*(${NUM})(\\s*mil(?![a-z]))?`, "g"))]
      .map((m) => ({ txt: m[0], cifrao: Boolean(m[1]), valor: paraNumero(m[2]) * (m[3] ? 1000 : 1) }));
    // Com "R$" não há dúvida; sem ele, o maior número (o outro costuma ser o modelo: "iphone 15").
    const [melhor] = achados.sort((a, b) => b.cifrao - a.cifrao || b.valor - a.valor);
    if (melhor) { valor = melhor.valor; resto = resto.replace(melhor.txt, " "); }
  }
  if (!(valor > 0)) return null;
  const nome = resto.replace(/r\$|[àa] vista/g, " ").replace(/[,;.]/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:(?:um|uma|comprar|de|por|em)\s+)+/, "").replace(/(?:\s+|^)(?:de|por|em|no|na|custa|a)$/g, "").replace(/\s+(?:de|por|em)$/, "").trim();
  return { nome: nome ? nome[0].toUpperCase() + nome.slice(1) : "Compra", valor, parcelas };
}

// Efeito da compra em cada mês de parcela. `fluxo[0]` é o próximo mês.
export function avaliarCompra(fluxo, { valor, parcelas }, inicio = 0) {
  const parcela = valor / parcelas;
  const meses = fluxo.slice(inicio, inicio + parcelas).map((f) => ({ ...f, antes: f.saldo, depois: f.saldo - parcela }));
  return { parcela, meses, cabe: meses.length === parcelas && meses.every((m) => m.depois >= 0) };
}

// Primeira alternativa que cabe: adia o mínimo possível e, em cada mês, usa o
// menor número de parcelas. null se nada couber.
export function sugerirCompra(fluxo, compra) {
  for (let inicio = 0; inicio <= MAX_ADIAMENTO; inicio++) {
    for (let parcelas = 1; parcelas <= Math.max(PARCELAS_SUGERIDAS, compra.parcelas); parcelas++) {
      const r = avaliarCompra(fluxo, { ...compra, parcelas }, inicio);
      if (r.cabe) return { inicio, parcelas, parcela: r.parcela, mes: r.meses[0] };
    }
  }
  return null;
}
