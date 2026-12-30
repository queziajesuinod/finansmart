// @ts-nocheck
// Retrospectiva do mês anterior: resume o que já está carregado no Dashboard.
import { CATEGORIES, mesRefDe } from "./constants.js";
import { merchantKey } from "./parseFatura.js";

const TOP = 3;
const soma = (lista, valor) => lista.reduce((s, x) => s + (Number(valor(x)) || 0), 0);

// Mês anterior a `hoje`: { ano, mesIdx, mes: "YYYY-MM" }.
export function mesDaRetrospectiva(hoje = new Date()) {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  return { ano: d.getFullYear(), mesIdx: d.getMonth(), mes: mesRefDe(d.getFullYear(), d.getMonth()) };
}

// Lugar em que a pessoa mais comprou (parcelas não contam: a compra foi uma só).
function lugarFavorito(avulsas) {
  const lugares = new Map();
  for (const x of avulsas) {
    const chave = merchantKey(x.descricao);
    if (!chave) continue;
    const atual = lugares.get(chave) || { nome: x.descricao, vezes: 0, total: 0 };
    lugares.set(chave, { ...atual, vezes: atual.vezes + 1, total: atual.total + Number(x.valor) });
  }
  const [top] = [...lugares.values()].sort((a, b) => b.vezes - a.vezes || b.total - a.total);
  return top && top.vezes > 1 ? top : null;
}

function resumoCartao(faturas) {
  const compras = faturas.flatMap((c) => c.compras || []).filter((x) => Number(x.valor) > 0);
  if (!compras.length) return null;
  const avulsas = compras.filter((x) => !(x.parcelas > 1));
  const parceladas = compras.filter((x) => x.parcelas > 1);
  const total = soma(faturas, (c) => c.total) || soma(compras, (x) => x.valor);
  const valorParcelas = soma(parceladas, (x) => x.valor);
  const [maior] = [...avulsas].sort((a, b) => b.valor - a.valor);
  return {
    total,
    compras: compras.length,
    maiorCompra: maior ? { nome: maior.descricao, valor: Number(maior.valor) } : null,
    favorito: lugarFavorito(avulsas),
    parcelas: parceladas.length ? { qtd: parceladas.length, valor: valorParcelas, pct: Math.min(100, Math.round((valorParcelas / total) * 100)) } : null,
  };
}

// `atual`/`anterior`: { entrou, saiu } do mês e do mês antes dele, já calculados
// com a mesma conta da Visão Geral. Retorna null quando o mês não teve movimento.
export function montarRetrospectiva({ ano, mesIdx, mes, atual, anterior, origens = [], despesas = [], cartoes = [], comCartao = true }) {
  if (!(atual.entrou > 0) && !(atual.saiu > 0)) return null;
  const faturas = cartoes.filter((c) => c.mesRef === `${ano}-${mesIdx}`);
  const gastos = [...despesas, ...faturas.flatMap((c) => c.compras || [])];
  const categorias = CATEGORIES
    .map((c) => ({ id: c.id, label: c.label, total: soma(gastos.filter((g) => (g.categoria || "outros") === c.id), (g) => g.valor) }))
    .filter((c) => c.total > 0)
    .sort((a, b) => b.total - a.total);
  const totalCategorias = soma(categorias, (c) => c.total);
  return {
    ano, mesIdx, mes,
    entrou: atual.entrou, saiu: atual.saiu, saldo: atual.entrou - atual.saiu,
    entrouAnterior: anterior.entrou, saiuAnterior: anterior.saiu,
    origens: origens.filter((o) => o.valor > 0).sort((a, b) => b.valor - a.valor),
    categorias: categorias.slice(0, TOP).map((c) => ({ ...c, pct: Math.round((c.total / totalCategorias) * 100) })),
    cartao: comCartao ? resumoCartao(faturas) : null,
  };
}

// "12% a mais que em outubro"; saltos grandes leem melhor em vezes. null sem base.
export function compararMeses(valor, anterior, nomeAnterior) {
  if (!(anterior > 0) || !(valor > 0)) return null;
  const pct = Math.round((valor / anterior - 1) * 100);
  if (pct >= 200) return `${Math.floor(valor / anterior)} vezes o de ${nomeAnterior}`;
  return pct === 0 ? `No mesmo ritmo de ${nomeAnterior}` : `${Math.abs(pct)}% a ${pct > 0 ? "mais" : "menos"} que em ${nomeAnterior}`;
}
