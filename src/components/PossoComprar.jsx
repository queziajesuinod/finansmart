// @ts-nocheck
// "Posso comprar?": a pessoa escreve a compra e vê o efeito nos próximos meses.
import { useState } from "react";
import { C, MONTH_NAMES, fmt, tint } from "../lib/constants";
import { MAX_PARCELAS, avaliarCompra, interpretarCompra, sugerirCompra } from "../lib/compra";
import { Card, Inp } from "./ui";
import { CircleCheck, TriangleAlert } from "../lib/icons.jsx";

const nomeMes = (m) => MONTH_NAMES[m.mesIdx].toLowerCase() + (m.ano > new Date().getFullYear() + 1 ? ` de ${m.ano}` : "");
const lista = (nomes) => new Intl.ListFormat("pt-BR").format(nomes);
const emVezes = (n) => (n > 1 ? `em ${n}x` : "à vista");

function Resposta({ compra, fluxo, reservaEm }) {
  const { meses, parcela, cabe } = avaliarCompra(fluxo, compra);
  const pior = meses.reduce((a, b) => (b.depois < a.depois ? b : a));
  const causados = meses.filter((m) => m.antes >= 0 && m.depois < 0);
  const jaNegativos = meses.filter((m) => m.antes < 0);
  // Mês em que mais falta para as metas depois da compra.
  const aperto = meses.map((m) => ({ ...m, reserva: reservaEm(m.ano, m.mesIdx) })).filter((m) => m.reserva > 0 && m.depois < m.reserva)
    .reduce((a, b) => (a && a.reserva - a.depois >= b.reserva - b.depois ? a : b), null);
  const apertaMetas = cabe && aperto !== null;
  const outra = cabe ? null : sugerirCompra(fluxo, compra);
  const cor = !cabe ? C.red : apertaMetas ? C.amber : C.emerald;
  const Icone = cabe && !apertaMetas ? CircleCheck : TriangleAlert;
  const maior = Math.max(1, ...meses.map((m) => Math.abs(m.depois)));
  return (
    <div>
      <p className="pc-eco">{compra.nome}: {fmt(compra.valor)} {compra.parcelas > 1 ? `em ${compra.parcelas}x de ${fmt(parcela)}` : "à vista"}, a partir de {nomeMes(meses[0])}</p>
      <div className="pc-veredito" style={{ color: cor, background: tint(cor, 9), borderColor: tint(cor, 24) }}>
        <Icone size={18} aria-hidden="true" />
        <div>
          <b>{!cabe ? "Não cabe assim" : apertaMetas ? "Cabe, mas aperta suas metas" : "Cabe no seu bolso"}</b>
          <p>
            {cabe
              ? (apertaMetas
                ? <>Em {nomeMes(aperto)} sobram {fmt(aperto.depois)}, e suas metas pedem {fmt(aperto.reserva)}.</>
                : <>No mês mais apertado, {nomeMes(pior)}, ainda sobram {fmt(pior.depois)}.</>)
              : <>Em {nomeMes(pior)} você fica {fmt(-pior.depois)} no vermelho{causados.length > 1 ? `. Ao todo, ${causados.length} meses passam a fechar negativos` : ""}.</>}
            {jaNegativos.length > 0 && <> {jaNegativos.length > 3 ? `${jaNegativos.length} desses meses já` : `${lista(jaNegativos.map(nomeMes)).replace(/^./, (l) => l.toUpperCase())} já`} {jaNegativos.length > 1 ? "fechariam" : "fecharia"} no vermelho mesmo sem a compra.</>}
          </p>
          {!cabe && (outra
            ? <p><strong>{emVezes(outra.parcelas).replace(/^./, (l) => l.toUpperCase())}{outra.parcelas > 1 ? ` de ${fmt(outra.parcela)}` : ""} a partir de {nomeMes(outra.mes)}, cabe.</strong></p>
            : <p>Não achamos um parcelamento de até {Math.max(12, compra.parcelas)}x que caiba nos próximos meses. Vale juntar antes de comprar.</p>)}
        </div>
      </div>
      <h3 className="pc-sub">Quanto sobra em cada mês com a compra</h3>
      <ol className="pc-meses">
        {meses.map((m) => (
          <li key={`${m.ano}-${m.mesIdx}`}>
            <span>{MONTH_NAMES[m.mesIdx].slice(0, 3)}/{String(m.ano).slice(2)}</span>
            <i aria-hidden="true"><b style={{ width: `${(Math.abs(m.depois) / maior) * 100}%`, background: m.depois < 0 ? C.red : C.emerald }} /></i>
            <span style={{ color: m.depois < 0 ? C.red : C.text }}>{m.depois < 0 ? "−" : ""}{fmt(Math.abs(m.depois))}</span>
          </li>
        ))}
      </ol>
      <p className="pl-nota">É uma estimativa: usa sua renda, os compromissos já conhecidos e a média dos seus gastos. Não considera juros nem o dinheiro que você já tem guardado.</p>
    </div>
  );
}

export default function PossoComprar({ prever, temRenda, reservaEm }) {
  const [frase, setFrase] = useState("");
  const [compra, setCompra] = useState(null);
  const [erro, setErro] = useState("");
  const verificar = (e) => {
    e.preventDefault();
    const lida = interpretarCompra(frase);
    const problema = !temRenda ? "Cadastre sua renda em Receitas para o app saber o que cabe."
      : !lida ? "Não achei o valor. Escreva como no exemplo: celular, R$ 2.400 em 10x."
        : lida.parcelas > MAX_PARCELAS ? `O app avalia compras em até ${MAX_PARCELAS}x.` : "";
    setErro(problema);
    setCompra(problema ? null : lida);
  };
  return (
    <Card>
      <h2 className="pl-titulo">Posso comprar?</h2>
      <form className="pc-form" onSubmit={verificar}>
        <Inp aria-label="O que você quer comprar, valor e parcelas" placeholder="celular, R$ 2.400 em 10x" maxLength={120} enterKeyHint="go" value={frase} onChange={(e) => setFrase(e.target.value)} style={{ fontSize: 16 }} />
        <button type="submit" className="btn primary" disabled={!frase.trim()}>Verificar</button>
      </form>
      <div aria-live="polite">
        {erro && <p className="pl-texto" style={{ color: C.red, marginTop: 10 }}>{erro}</p>}
        {compra && <Resposta compra={compra} fluxo={prever()} reservaEm={reservaEm} />}
      </div>
    </Card>
  );
}
