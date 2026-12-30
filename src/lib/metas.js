// @ts-nocheck
// Contas das metas: quanto guardar por mês, reforços agendados e previsão de conclusão.
// Reforço = valor extra por mês a partir de um mês ({ valor, desde: "YYYY-MM", origem }),
// criado quando a folga de uma parcela que acabou é mandada para a meta.
import { mesRefDe, monthDiff } from "./constants.js";

const LIMITE_MESES = 600;
const DIA_MS = 86400000;

export function planoMeta(g, hoje = new Date()) {
  const resto = Math.max(0, (Number(g.alvo) || 0) - (Number(g.atual) || 0));
  if (!g.prazo) return { resto, meses: null, mensal: 0 };
  const dias = Math.round((new Date(`${g.prazo}T12:00:00`) - hoje) / DIA_MS);
  // Meses de calendário até o prazo (mín. 1 quando ainda há prazo no futuro).
  const meses = Math.max(0, monthDiff(hoje, g.prazo), dias > 0 ? 1 : 0);
  return { resto, meses, mensal: meses > 0 ? resto / meses : 0 };
}

const reforcoEm = (g, mes) => (g.reforcos || []).filter((r) => r.desde <= mes).reduce((s, r) => s + (Number(r.valor) || 0), 0);

// Muda o valor guardado lembrando quanto havia no começo do mês (`inicioMes`).
export function atualizarGuardado(g, atual, hoje = new Date()) {
  const mes = mesRefDe(hoje.getFullYear(), hoje.getMonth());
  return { ...g, atual, inicioMes: g.inicioMes?.mes === mes ? g.inicioMes : { mes, atual: Number(g.atual) || 0 } };
}

// Quanto as metas pedem no mês de `hoje`, sem passar do que falta em cada uma. Conta
// a partir do guardado no começo do mês: guardar não é despesa, então o dinheiro que
// já foi para a meta precisa continuar reservado.
export function reservaMetas(goals, hoje = new Date()) {
  const mes = mesRefDe(hoje.getFullYear(), hoje.getMonth());
  return (goals || []).reduce((s, meta) => {
    const g = meta.inicioMes?.mes === mes ? { ...meta, atual: meta.inicioMes.atual } : meta;
    const { resto, mensal } = planoMeta(g, hoje);
    return s + Math.min(resto, mensal + reforcoEm(g, mes));
  }, 0);
}

// Mês em que a meta fica pronta no ritmo atual + reforços, ou null se nunca.
export function previsaoMeta(g, hoje = new Date()) {
  const { resto, mensal } = planoMeta(g, hoje);
  if (resto <= 0) return null;
  let guardado = 0;
  for (let i = 0; i < LIMITE_MESES; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() + i, 1);
    guardado += mensal + reforcoEm(g, mesRefDe(d.getFullYear(), d.getMonth()));
    if (guardado >= resto - 0.005) return { ano: d.getFullYear(), mesIdx: d.getMonth() };
  }
  return null;
}

// Quanto as metas vão pedir num mês futuro: ritmo de hoje + reforços já ativos, até concluir.
export function reservaFutura(goals, ano, mesIdx, hoje = new Date()) {
  return (goals || []).reduce((s, g) => {
    const fim = previsaoMeta(g, hoje);
    if (!fim || mesRefDe(ano, mesIdx) > mesRefDe(fim.ano, fim.mesIdx)) return s;
    return s + planoMeta(g, hoje).mensal + reforcoEm(g, mesRefDe(ano, mesIdx));
  }, 0);
}
