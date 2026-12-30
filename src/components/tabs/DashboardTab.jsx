// @ts-nocheck
import { useState, useMemo } from "react";
import { C, MONTH_NAMES, CATEGORIES, fmt, fmtPct, tint } from "../../lib/constants";
import { Card, Label, Badge, Bar, Empty, STitle, Divider, MoneyInput, Valores, fonteValor } from "../ui";
import { CatIcon, Wallet, ReceiptText, CreditCard, Landmark, ShoppingBag, CircleCheck, TriangleAlert, Siren, TrendingUp, PiggyBank } from "../../lib/icons.jsx";
import AssinaturasPanel from "../AssinaturasPanel.jsx";
import GastoDiario from "../GastoDiario.jsx";
import PossoComprar from "../PossoComprar.jsx";
import FolgasParcelas from "../FolgasParcelas.jsx";

const STATUS_ICON = { superavit: CircleCheck, equilibrado: TriangleAlert, deficit: Siren };
// Chip de status fica SEMPRE sobre o cartão azul escuro → cores claras fixas.
const CHIP = {
  superavit: { bg: "rgba(51,214,159,.18)", fg: "#9DF2CF", bd: "rgba(51,214,159,.45)" },
  equilibrado: { bg: "rgba(251,191,36,.18)", fg: "#FFD79A", bd: "rgba(251,191,36,.45)" },
  deficit: { bg: "rgba(255,107,134,.18)", fg: "#FFB3C1", bd: "rgba(255,107,134,.45)" },
};

const fmtNum = (v) => new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0);
const catInfo = (id) => CATEGORIES.find((c) => c.id === id) || { label: "Outros", color: "var(--cat-outros)" };
function diaMes(d) {
  const dt = new Date(String(d || "") + "T12:00:00");
  if (isNaN(dt.getTime())) return "";
  return `${String(dt.getDate()).padStart(2, "0")} ${MONTH_NAMES[dt.getMonth()].slice(0, 3)}`;
}

// Caminhos do gráfico de área a partir de uma série de valores.
function chartPaths(vals, W = 320, H = 118) {
  const n = vals.length;
  if (!n) return { area: "", line: "", last: null };
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const padX = 8, padTop = 14, padBot = 16, innerW = W - padX * 2, innerH = H - padTop - padBot;
  const pts = vals.map((v, i) => [n === 1 ? W / 2 : padX + (i / (n - 1)) * innerW, padTop + (1 - (v - min) / span) * innerH]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${pts[n - 1][0].toFixed(1)},${H} L${pts[0][0].toFixed(1)},${H} Z`;
  return { area, line, last: pts[n - 1] };
}

export default function DashboardTab({ income, setIncome, rendaStr, rendaHerdada, salarioVig, totalRenda, rendaNum, extraNum, rendaManualNum = 0, rendaHoleritesNum = 0, extraManualNum = 0, rendaExtrasMembrosNum = 0, membros = [], holerites = [], setHolerites, rendasExtras = [], setRendasExtras, totalDespesas, despesasLancadas, parcelasMensais, parcelasCartaoMes, faturasCartaoMes, aportesInvestMes = 0, saldoAtual, projecao, pctMes, pctGasto, gastoDiario, statusInfo, porCategoria, orcamentos = [], budgets = [], setBudgets, fluxoPrevisto = [], totalEmprestimos, gastoDoDia, preverCompra, temRenda, reservaEm, folgas = [], goals = [], setGoals, assinaturasUso, onResponderAssinatura, onCadastrarRenda, despesas, monthIdx, year, assinaturas, assinMinMeses, onAssinMinMeses, historicoMeses = [], setTab }) {
  const chip = statusInfo ? (CHIP[statusInfo.statusIcon] || CHIP.equilibrado) : null;

  // Série de saldo (renda − despesas) dos últimos meses, para a evolução.
  const serie6 = useMemo(() => (historicoMeses || []).map((m) => ({ label: m.label, saldo: (m.renda || 0) - (m.despesas || 0) })), [historicoMeses]);
  const [range, setRange] = useState("6M");
  const serie = range === "3M" ? serie6.slice(-3) : serie6;
  const vals = serie.map((s) => s.saldo);
  const { area, line, last } = useMemo(() => chartPaths(vals), [range, serie6]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastSaldo = vals.length ? vals[vals.length - 1] : saldoAtual;
  const firstSaldo = vals.length ? vals[0] : 0;
  const delta = firstSaldo ? Math.round(((lastSaldo - firstSaldo) / Math.abs(firstSaldo)) * 100) : 0;

  const txs = useMemo(() => [...(despesas || [])].sort((a, b) => String(b.data || "").localeCompare(String(a.data || ""))).slice(0, 4), [despesas]);

  // Orçamento: edita o teto PADRÃO (mesRef null) de uma categoria. 0 = remove o limite.
  const setLimite = (catId, valor) => {
    if (!setBudgets) return;
    const lim = Number(valor) || 0;
    const outros = (budgets || []).filter((b) => !(b.categoria === catId && !b.mesRef));
    setBudgets(lim > 0 ? [...outros, { categoria: catId, limite: lim, mesRef: null }] : outros);
  };
  const corOrc = (pct) => (pct >= 100 ? C.red : pct >= 80 ? C.amber : C.emerald);
  const [orcAberto, setOrcAberto] = useState(false);
  // "Gastos por categoria" (gasto do mês + orçamento integrado): mostra categorias
  // com gasto OU limite, maior gasto primeiro.
  const catView = useMemo(() => orcamentos.filter((o) => o.gasto > 0 || o.limite > 0).sort((a, b) => b.gasto - a.gasto), [orcamentos]);

  // Previsão de fluxo: meses no vermelho e escala das barras.
  const fpNeg = (fluxoPrevisto || []).filter((f) => f.saldo < 0).length;
  const fpMaxAbs = Math.max(1, ...(fluxoPrevisto || []).map((f) => Math.abs(f.saldo)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {gastoDoDia && <GastoDiario g={gastoDoDia} onCadastrarRenda={onCadastrarRenda} />}

      {/* HERO — cartão-extrato com onda */}
      <section className="vg-card" aria-label="Previsão do mês">
        <svg className="vg-wave" viewBox="0 0 360 210" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="vgwv" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#6A6AFF" stopOpacity=".5" />
              <stop offset="1" stopColor="#1414C8" stopOpacity=".1" />
            </linearGradient>
          </defs>
          <path d="M360 0 L232 0 C262 54 196 92 250 140 C280 166 300 190 300 210 L360 210 Z" fill="url(#vgwv)" />
          <path d="M360 0 L286 0 C300 46 250 78 300 128 C322 150 338 182 338 210 L360 210 Z" fill="#8080FF" fillOpacity=".16" />
        </svg>
        <div className="vg-sheen" />
        <div className="vg-cnt">
          <div className="vg-top">
            <div className="vg-kic">Previsão fim de {MONTH_NAMES[monthIdx]}</div>
            {chip && (
              <span className="vg-chip" style={{ background: chip.bg, color: chip.fg, borderColor: chip.bd }}>
                {(() => { const I = STATUS_ICON[statusInfo.statusIcon]; return <I size={13} strokeWidth={2.6} />; })()}
                {statusInfo.label}
              </span>
            )}
          </div>
          <Valores><div className="vg-bal valor" style={projecao < 0 ? { color: "#FFB3C1" } : null}><small>R$</small>{fmtNum(projecao)}</div></Valores>
          <div className="vg-desc">{statusInfo ? statusInfo.desc : "Informe sua renda para ver a projeção do mês."}</div>
        </div>
      </section>

      {/* KPIs — leitura rápida do mês */}
      {(totalRenda > 0 || totalDespesas > 0) && (
        <Valores className="kpi-grid">
          {[
            { label: "Saldo atual", v: saldoAtual, c: saldoAtual < 0 ? C.red : C.emerald, Icon: PiggyBank, hint: "Renda − gastos até agora" },
            { label: "Gasto do mês", v: totalDespesas, c: C.amber, Icon: ReceiptText, hint: totalRenda > 0 ? `${fmtPct(pctGasto)} da renda` : null },
            { label: "Entrou", v: totalRenda, c: C.indigo, Icon: Wallet, hint: "Renda do mês" },
          ].map((k) => (
            <div key={k.label} style={{ background: "var(--surface)", border: `1px solid ${C.border}`, borderRadius: "var(--r-md)", padding: "12px clamp(10px, 3vw, 14px)", boxShadow: "var(--shadow-sm)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 10.5, fontWeight: 700, color: C.muted, textTransform: "uppercase", letterSpacing: ".04em" }}><k.Icon size={13} color={k.c} strokeWidth={2.2} /> {k.label}</div>
              <div className="valor" style={{ fontSize: fonteValor("clamp(15px, 4.4vw, 18px)"), fontWeight: 800, letterSpacing: "-.03em", marginTop: 5, color: k.c, fontVariantNumeric: "tabular-nums" }}>{fmt(k.v)}</div>
              {k.hint && <div style={{ fontSize: 10.5, color: C.muted, marginTop: 2 }}>{k.hint}</div>}
            </div>
          ))}
        </Valores>
      )}

      <div className="cols-desk">
      {/* EVOLUÇÃO DO SALDO */}
      {serie6.length > 1 && (
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 2 }}>
            <STitle style={{ marginBottom: 0 }}>Evolução do saldo</STitle>
            <div className="seg" role="group" aria-label="Período">
              <button aria-pressed={range === "3M"} onClick={() => setRange("3M")}>3M</button>
              <button aria-pressed={range === "6M"} onClick={() => setRange("6M")}>6M</button>
            </div>
          </div>
          <div className="vg-chartcap">
            <b style={lastSaldo < 0 ? { color: C.red } : null}>{fmt(lastSaldo)}</b>
            {delta !== 0 && <span style={{ fontSize: 11, fontWeight: 800, color: delta >= 0 ? C.emerald : C.red }}>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}% vs. {serie[0]?.label}</span>}
          </div>
          <svg className="vg-chart" viewBox="0 0 320 118" preserveAspectRatio="none" aria-hidden="true" style={{ color: C.muted }}>
            <defs>
              <linearGradient id="vgArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: "var(--primary)", stopOpacity: .35 }} />
                <stop offset="1" style={{ stopColor: "var(--primary)", stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <line x1="0" y1="34" x2="320" y2="34" style={{ stroke: "var(--border)" }} />
            <line x1="0" y1="74" x2="320" y2="74" style={{ stroke: "var(--border)" }} />
            {area && <path d={area} fill="url(#vgArea)" />}
            {line && <path d={line} fill="none" style={{ stroke: "var(--primary)" }} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
            {last && <circle cx={last[0]} cy={last[1]} r="5" style={{ fill: "var(--primary)", stroke: "var(--surface)" }} strokeWidth="2.5" />}
          </svg>
          <div className="vg-xlabels">{serie.map((s, i) => <span key={i}>{s.label}</span>)}</div>
        </Card>
      )}

      {/* TRANSAÇÕES RECENTES */}
      {txs.length > 0 && (
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <STitle style={{ marginBottom: 0 }}>Transações recentes</STitle>
            {setTab && <button onClick={() => setTab("extrato")} style={{ background: "none", border: 0, color: C.primary, fontSize: 11.5, fontWeight: 800, cursor: "pointer" }}>Ver tudo</button>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {txs.map((t) => {
              const ci = catInfo(t.categoria);
              return (
                <div key={t.id} className="tx-row">
                  <span className="ti" style={{ background: tint(ci.color, 16), color: ci.color, borderColor: tint(ci.color, 24) }}><CatIcon id={t.categoria} size={18} /></span>
                  <div className="tm"><b>{t.descricao || ci.label}</b><span>{diaMes(t.data)} · {ci.label}</span></div>
                  <div className="amt" style={{ color: C.text }}>−{fmt(t.valor)}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      </div>

      <PossoComprar prever={preverCompra} temRenda={temRenda} reservaEm={reservaEm} />

      <FolgasParcelas folgas={folgas} goals={goals} setGoals={setGoals} onCriarMeta={() => setTab("metas")} />

      {/* PREVISÃO DE FLUXO — próximos meses */}
      {fluxoPrevisto.length > 0 && totalRenda > 0 && (
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 2 }}>
            <STitle style={{ marginBottom: 0 }}>Previsão dos próximos meses</STitle>
            <TrendingUp size={15} color={C.muted} />
          </div>
          <p style={{ fontSize: 11, color: C.muted, margin: "2px 0 12px", lineHeight: 1.5 }}>
            Renda recorrente − compromissos já conhecidos (faturas, parcelas, empréstimos) e a média dos seus gastos. Sem fatura importada, estimamos o cartão pelas últimas.
          </p>
          {fpNeg > 0 && (
            <div style={{ display: "flex", gap: 8, alignItems: "center", background: tint(C.red, 9), border: `1px solid ${tint(C.red, 22)}`, color: C.red, borderRadius: "var(--r-sm)", padding: "9px 12px", fontSize: 12, fontWeight: 700, marginBottom: 12 }}>
              <Siren size={14} /> {fpNeg} {fpNeg > 1 ? "meses podem fechar" : "mês pode fechar"} no vermelho
            </div>
          )}
          {fluxoPrevisto.map((f, i) => (
            <div key={i} style={{ marginBottom: 11 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{f.label}/{f.ano}</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: f.saldo < 0 ? C.red : C.emerald, fontVariantNumeric: "tabular-nums" }}>{f.saldo < 0 ? "−" : "+"}{fmt(Math.abs(f.saldo))}</span>
              </div>
              <Bar pct={(Math.abs(f.saldo) / fpMaxAbs) * 100} color={f.saldo < 0 ? C.red : C.emerald} />
            </div>
          ))}
        </Card>
      )}

      {/* Composição */}
      {(parcelasMensais > 0 || parcelasCartaoMes > 0 || faturasCartaoMes > 0 || aportesInvestMes > 0) && totalDespesas > 0 && (
        <Card>
          <STitle>Composição das despesas do mês</STitle>
          {[
            { l: "Lançamentos / gastos variáveis", v: despesasLancadas, c: C.amber, Icon: ReceiptText },
            { l: "Cartão pago no mês", v: faturasCartaoMes, c: C.indigo, Icon: CreditCard },
            { l: "Parcelas de empréstimos", v: parcelasMensais, c: C.rose, Icon: Landmark },
            { l: "Parcelas avulsas", v: parcelasCartaoMes, c: C.cyan, Icon: ShoppingBag },
            { l: "Aportes de investimento", v: aportesInvestMes, c: C.emerald, Icon: TrendingUp },
          ].filter((x) => x.v > 0).map((x) => (
            <div key={x.l} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: C.subtle, display: "flex", alignItems: "center", gap: 8 }}><x.Icon size={14} color={x.c} strokeWidth={2} /> {x.l}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: x.c }}>{fmt(x.v)}</span>
            </div>
          ))}
          <Divider />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 13, fontWeight: 700 }}>Total de despesas</span>
            <span style={{ fontSize: 15, fontWeight: 800, color: C.amber }}>{fmt(totalDespesas)}</span>
          </div>
        </Card>
      )}

      {/* Gastos por categoria — com orçamento integrado (ver × definir limites) */}
      {(catView.length > 0 || setBudgets) && (
        <Card>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: orcAberto ? 4 : 12 }}>
            <STitle style={{ marginBottom: 0 }}>Gastos por categoria</STitle>
            {setBudgets && <button onClick={() => setOrcAberto((v) => !v)} style={{ background: "none", border: 0, color: C.primary, fontSize: 11.5, fontWeight: 800, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 5 }}><PiggyBank size={13} /> {orcAberto ? "Concluir" : "Definir limites"}</button>}
          </div>

          {orcAberto ? (
            <>
              <p style={{ fontSize: 11, color: C.muted, margin: "0 0 12px", lineHeight: 1.5 }}>Defina um teto mensal por categoria. Quem tiver limite ganha uma barra de acompanhamento em {MONTH_NAMES[monthIdx]}.</p>
              {orcamentos.map((o) => (
                <div key={o.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}><CatIcon id={o.id} size={16} color={o.color} /> {o.label}</span>
                  <div style={{ width: 120 }}><MoneyInput value={o.limite || ""} onChange={(e) => setLimite(o.id, e.target.value)} placeholder="Sem limite" style={{ padding: "7px 10px", fontSize: 12.5, textAlign: "right" }} /></div>
                </div>
              ))}
            </>
          ) : catView.length === 0 ? (
            <div style={{ fontSize: 12, color: C.muted }}>Sem gastos registrados neste mês.</div>
          ) : (
            catView.map((o) => {
              const temLimite = o.limite > 0;
              const cor = temLimite ? corOrc(o.pct) : o.color;
              return (
                <div key={o.id} style={{ marginBottom: 13 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}><CatIcon id={o.id} size={16} color={o.color} /> {o.label}</span>
                    {temLimite ? (
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: cor, fontVariantNumeric: "tabular-nums" }}>{fmt(o.gasto)} <span style={{ color: C.muted, fontWeight: 600 }}>/ {fmt(o.limite)}</span></span>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 10, color: C.muted }}>{totalRenda > 0 ? fmtPct(o.gasto / totalRenda * 100) : "—"}</span>
                        <span style={{ fontSize: 13, fontWeight: 700, color: cor, fontVariantNumeric: "tabular-nums" }}>{fmt(o.gasto)}</span>
                      </div>
                    )}
                  </div>
                  <Bar pct={temLimite ? Math.min(100, o.pct) : (totalRenda > 0 ? o.gasto / totalRenda * 100 : 0)} color={cor} />
                  {temLimite && o.pct >= 100 && <div style={{ fontSize: 10.5, color: C.red, fontWeight: 700, marginTop: 3 }}>Estourou o limite</div>}
                </div>
              );
            })
          )}
        </Card>
      )}

      {/* Assinaturas & recorrentes (detectadas automaticamente) */}
      <AssinaturasPanel assinaturas={assinaturas} minMeses={assinMinMeses} onMinMeses={onAssinMinMeses} uso={assinaturasUso} onResponder={onResponderAssinatura} />

      {totalRenda > 0 && despesas.length === 0 && <Empty icon="" title="Nenhuma despesa ainda" sub='Use "Lançamentos" ou importe uma fatura em "Cartões de Crédito".' />}
    </div>
  );
}
