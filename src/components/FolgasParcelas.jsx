// @ts-nocheck
// Parcelas que acabam: quanto sobra por mês e o convite para mandar para uma meta.
import { useState } from "react";
import { C, MONTH_NAMES, fmt } from "../lib/constants";
import { planoMeta, previsaoMeta } from "../lib/metas";
import { Card, Sel } from "./ui";
import { CircleCheck } from "../lib/icons.jsx";

const mesAno = (m) => `${MONTH_NAMES[m.mesIdx].toLowerCase()} de ${m.ano}`;

function efeito(meta, nova) {
  const antes = previsaoMeta(meta), depois = previsaoMeta(nova);
  if (!depois) return "";
  if (antes && antes.ano === depois.ano && antes.mesIdx === depois.mesIdx) return `${meta.nome} continua prevista para ${mesAno(depois)}.`;
  return `${meta.nome} fica pronta em ${mesAno(depois)}${antes ? `, e não em ${mesAno(antes)}` : ""}.`;
}

function Folga({ f, goals, setGoals, onCriarMeta }) {
  const abertas = goals.filter((g) => planoMeta(g).resto > 0);
  const [escolhida, setEscolhida] = useState("");
  const meta = abertas.find((g) => g.id === escolhida) || abertas[0];
  const enviado = goals.flatMap((g) => g.reforcos || []).filter((r) => r.desde === f.mes).reduce((s, r) => s + r.valor, 0);
  const livre = Math.round((f.total - enviado) * 100) / 100;
  const nomes = f.itens.map((i) => i.nome).join(", ");
  const nova = meta && { ...meta, reforcos: [...(meta.reforcos || []), { valor: livre, desde: f.mes, origem: nomes }] };
  return (
    <li>
      <p className="fg-frase">Em {MONTH_NAMES[f.mesIdx].toLowerCase()} você ganha <strong style={{ color: C.emerald }}>{fmt(f.total)}</strong> de folga por mês.</p>
      <p className="pl-nota">{f.itens.length > 1 ? "Terminam" : "Termina"}: {nomes}</p>
      {enviado > 0 && <p className="fg-enviado"><CircleCheck size={14} aria-hidden="true" /> {fmt(enviado)} por mês já {livre > 0 ? "vão" : "vai"} para suas metas</p>}
      {setGoals && livre > 0 && (meta ? (
        <>
          <div className="fg-acao">
            {abertas.length > 1 && <Sel aria-label="Meta que recebe a folga" value={meta.id} onChange={(e) => setEscolhida(e.target.value)}>{abertas.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</Sel>}
            <button type="button" className="btn primary sm" onClick={() => setGoals(goals.map((g) => (g.id === meta.id ? nova : g)))}>Mandar {fmt(livre)} para {abertas.length > 1 ? "a meta" : meta.nome}</button>
          </div>
          <p className="pl-nota">{efeito(meta, nova)}</p>
        </>
      ) : <button type="button" className="btn ghost sm" style={{ marginTop: 10 }} onClick={onCriarMeta}>Criar uma meta para esse dinheiro</button>)}
    </li>
  );
}

export default function FolgasParcelas({ folgas, goals, setGoals, onCriarMeta }) {
  if (!folgas.length) return null;
  return (
    <Card>
      <h2 className="pl-titulo">Parcelas que acabam</h2>
      <ul className="fg-lista">{folgas.map((f) => <Folga key={f.mes} f={f} goals={goals} setGoals={setGoals} onCriarMeta={onCriarMeta} />)}</ul>
    </Card>
  );
}
