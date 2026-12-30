// @ts-nocheck
// "Quanto posso gastar hoje?": o número do topo da Visão Geral, com a conta aberta.
import { C, MONTH_NAMES, fmt, today } from "../lib/constants";
import { Card, Valores, fonteValor } from "./ui";

const forte = { color: C.text };

function Situacao({ g }) {
  const mes = MONTH_NAMES[today.getMonth()].toLowerCase();
  if (g.situacao === "vermelho") return <>As contas de {mes} passam da sua renda em <strong style={{ color: C.red }}>{fmt(-g.semMetas)}</strong>. O ideal é não gastar mais nada este mês.</>;
  if (g.situacao === "metas") return <>As contas fecham, mas faltam <strong style={{ color: C.amber }}>{fmt(-g.livre)}</strong> para guardar o que as metas pedem este mês.</>;
  if (!(g.gastoHoje > 0)) return <>Já descontamos contas, cartão, parcelas e metas.</>;
  if (g.restaHoje >= 0) return <>Hoje você já gastou {fmt(g.gastoHoje)}. Ainda pode gastar <strong style={forte}>{fmt(g.restaHoje)}</strong>.</>;
  return <>Hoje você já gastou {fmt(g.gastoHoje)}, {fmt(-g.restaHoje)} acima do limite.{g.porDiaAmanha != null && <> A partir de amanhã, são <strong style={forte}>{fmt(g.porDiaAmanha)}</strong> por dia.</>}</>;
}

export default function GastoDiario({ g, onCadastrarRenda }) {
  if (!(g.renda > 0)) {
    return (
      <Card>
        <h2 className="pl-titulo">Quanto posso gastar hoje?</h2>
        <p className="pl-texto">Cadastre sua renda para ver quanto dá para gastar por dia até o fim do mês.</p>
        {onCadastrarRenda && <button type="button" className="btn ghost sm" style={{ marginTop: 12 }} onClick={onCadastrarRenda}>Cadastrar renda</button>}
      </Card>
    );
  }
  const linhas = [
    ["Renda do mês", g.renda],
    ...g.origens.filter((o) => o.valor > 0).map((o) => [o.nome, -o.valor]),
    ["Fatura do cartão (estimada)", -g.cartaoEstimado],
    ["Contas fixas ainda não lançadas", -g.fixas],
    ["Guardar para as metas", -g.metas],
  ].filter(([, v]) => v);
  return (
    <Card>
      <h2 className="pl-titulo">Você pode gastar</h2>
      <Valores className="gd-linha">
        <div className="gd-numero valor" style={{ fontSize: fonteValor("clamp(30px, 9vw, 40px)"), color: g.situacao === "ok" ? C.text : g.situacao === "metas" ? C.amber : C.red }}>{fmt(g.porDia)}</div>
      </Valores>
      <p className="gd-periodo">{g.dias > 1 ? `por dia até o dia ${g.ultimoDia}` : "hoje, último dia do mês"}</p>
      <p className="pl-texto"><Situacao g={g} /></p>
      <details className="gd-conta">
        <summary>Ver a conta</summary>
        <dl>
          {linhas.map(([nome, v]) => <div key={nome}><dt>{nome}</dt><dd>{v < 0 ? "−" : ""}{fmt(Math.abs(v))}</dd></div>)}
          <div className="total"><dt>Livre até o dia {g.ultimoDia}</dt><dd style={{ color: g.livre < 0 ? C.red : C.emerald }}>{g.livre < 0 ? "−" : ""}{fmt(Math.abs(g.livre))}</dd></div>
          {g.gastoHoje > 0 && <div><dt>Gasto de hoje, que volta para a divisão</dt><dd>{fmt(g.gastoHoje)}</dd></div>}
          <div><dt>Dividido por</dt><dd>{g.dias} {g.dias > 1 ? "dias" : "dia"}, contando hoje</dd></div>
        </dl>
        {g.cartaoEstimado > 0 && <p className="pl-nota">A fatura deste mês ainda não foi importada. Usamos a média das últimas, sem as parcelas.</p>}
      </details>
    </Card>
  );
}
