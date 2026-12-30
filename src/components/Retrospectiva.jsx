// @ts-nocheck
// Retrospectiva do mês anterior: um cartão na Visão Geral que abre em tela cheia.
// Abrir já marca como vista (por pessoa, no servidor); ao fechar, o cartão some.
import { useEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";
import { fmt, MONTH_NAMES } from "../lib/constants";
import { compararMeses } from "../lib/retrospectiva";
import { CatIcon, X } from "../lib/icons.jsx";
import { retrospectivaVista } from "../lib/api";

const DURACAO_CONTAGEM_MS = 1400;
const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const nomeDoMes = (r, soma = 0) => MONTH_NAMES[(r.mesIdx + soma + 12) % 12].toLowerCase();

// Largura média de um caractere do valor (em), para a fonte caber numa linha.
const LARGURA_CARACTERE = 0.6;
const fonteQueCabe = (valor) => `min(clamp(36px, 11.5vw, 60px), calc(min(100vw - 40px, 480px) / ${fmt(valor).length * LARGURA_CARACTERE}))`;

// Valor que sobe de zero até o total; leitor de tela ouve só o valor final.
function Contagem({ valor }) {
  const [n, setN] = useState(() => (semMovimento() ? valor : 0));
  useEffect(() => {
    if (semMovimento()) { setN(valor); return undefined; }
    const inicio = performance.now();
    let quadro = requestAnimationFrame(function passo(agora) {
      const t = Math.min(1, Math.max(0, (agora - inicio) / DURACAO_CONTAGEM_MS));
      setN(valor * (1 - (1 - t) ** 3));
      if (t < 1) quadro = requestAnimationFrame(passo);
    });
    return () => cancelAnimationFrame(quadro);
  }, [valor]);
  return <><span aria-hidden="true">{fmt(n)}</span><span className="retro-leitor">{fmt(valor)}</span></>;
}

function Barras({ itens }) {
  const maior = Math.max(...itens.map((i) => i.valor));
  return (
    <ol className="retro-lista">
      {itens.map((i, idx) => (
        <li key={i.id} style={{ animationDelay: `${250 + idx * 150}ms` }}>
          <span className="retro-linha">
            <b>{i.icone && <CatIcon id={i.icone} size={17} />}{i.nome}</b>
            <span>{fmt(i.valor)}{i.detalhe && <small>{i.detalhe}</small>}</span>
          </span>
          <span className="retro-barra" aria-hidden="true"><i style={{ width: `${(i.valor / maior) * 100}%`, animationDelay: `${400 + idx * 150}ms` }} /></span>
        </li>
      ))}
    </ol>
  );
}

function Total({ olho, valor, comparacao }) {
  return (
    <>
      <p className="retro-olho">{olho}</p>
      <p className="retro-numero" style={{ fontSize: fonteQueCabe(valor) }}><Contagem valor={valor} /></p>
      {comparacao && <p className="retro-selo">{comparacao}</p>}
    </>
  );
}

function Saiu({ r }) {
  return (
    <>
      <Total olho="Saiu" valor={r.saiu} comparacao={compararMeses(r.saiu, r.saiuAnterior, nomeDoMes(r, -1))} />
      {r.origens.length > 1 && <><h3 className="retro-sub">Por onde saiu</h3><Barras itens={r.origens} /></>}
    </>
  );
}

function Categorias({ r }) {
  const [top] = r.categorias;
  return (
    <>
      <p className="retro-olho">Você gastou mais com</p>
      <h2 className="retro-capa">{top.label}</h2>
      <p className="retro-texto">{top.pct}% das suas despesas e compras no cartão</p>
      {r.categorias.length > 1 && (
        <>
          <h3 className="retro-sub">Top {r.categorias.length} categorias</h3>
          <Barras itens={r.categorias.map((c) => ({ id: c.id, icone: c.id, nome: c.label, valor: c.total, detalhe: `${c.pct}%` }))} />
        </>
      )}
    </>
  );
}

function Cartao({ r }) {
  const { total, compras, maiorCompra, favorito, parcelas } = r.cartao;
  const fatos = [
    favorito && { rotulo: "Onde você mais comprou", nome: favorito.nome, valor: `${favorito.vezes} vezes, ${fmt(favorito.total)}` },
    maiorCompra && { rotulo: "Maior compra à vista", nome: maiorCompra.nome, valor: fmt(maiorCompra.valor) },
    parcelas && { rotulo: "Parcelas na fatura", nome: `${parcelas.pct}% do total`, valor: `${parcelas.qtd} ${parcelas.qtd === 1 ? "parcela" : "parcelas"}, ${fmt(parcelas.valor)}` },
  ].filter(Boolean);
  return (
    <>
      <Total olho="No cartão de crédito" valor={total} />
      <p className="retro-texto">em {compras} {compras === 1 ? "compra" : "compras"} na fatura de {nomeDoMes(r)}</p>
      <dl className="retro-fatos">
        {fatos.map((f, i) => (
          <div key={f.rotulo} style={{ animationDelay: `${250 + i * 180}ms` }}>
            <dt>{f.rotulo}</dt>
            <dd><b>{f.nome}</b><span>{f.valor}</span></dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Fim({ r }) {
  const proximo = nomeDoMes(r, 1);
  if (!(r.entrou > 0)) return <><h2 className="retro-capa">Esse foi {nomeDoMes(r)}</h2><p className="retro-texto">Cadastre suas receitas para ver também quanto sobra em {proximo}.</p></>;
  const sobrou = r.saldo >= 0;
  return (
    <>
      <Total olho={sobrou ? "No fim do mês, sobrou" : "No fim do mês, faltou"} valor={Math.abs(r.saldo)} />
      <p className="retro-texto">{sobrou ? `Bom trabalho. Que ${proximo} seja melhor ainda.` : `Saiu mais do que entrou. Acompanhe ${proximo} de perto para virar o jogo.`}</p>
    </>
  );
}

function Historia({ r, onClose }) {
  const ref = useRef(null);
  const seguir = useRef(null);
  const [passo, setPasso] = useState(0);
  // <dialog> nativo: prende o foco, fecha no Esc e deixa o resto da tela inerte.
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  const mes = nomeDoMes(r);
  const slides = [
    <><p className="retro-olho">Retrospectiva</p><h2 className="retro-capa">Seu mês de {mes}</h2><p className="retro-texto">Veja para onde foi o seu dinheiro</p></>,
    r.entrou > 0 && <Total olho="Entrou" valor={r.entrou} comparacao={compararMeses(r.entrou, r.entrouAnterior, nomeDoMes(r, -1))} />,
    r.saiu > 0 && <Saiu r={r} />,
    r.categorias.length > 0 && <Categorias r={r} />,
    r.cartao && <Cartao r={r} />,
    <Fim r={r} />,
  ].filter(Boolean);
  const ultimo = passo === slides.length - 1;
  const mover = (d) => {
    const novo = Math.min(slides.length - 1, Math.max(0, passo + d));
    if (novo === 0) seguir.current?.focus(); // o Voltar some na capa: não perde o foco
    setPasso(novo);
  };
  const onKeyDown = (e) => { if (e.key === "ArrowRight") mover(1); if (e.key === "ArrowLeft") mover(-1); };

  return (
    <dialog ref={ref} className="retro" aria-label={`Retrospectiva de ${mes}`} onClose={onClose} onKeyDown={onKeyDown}>
      <div className="retro-topo">
        <div className="retro-passos" role="img" aria-label={`Parte ${passo + 1} de ${slides.length}`}>{slides.map((_, i) => <i key={i} className={i <= passo ? "feito" : undefined} />)}</div>
        <button type="button" className="retro-fechar" aria-label="Fechar retrospectiva" onClick={() => ref.current?.close()}><X size={22} /></button>
      </div>
      <div className="retro-palco" aria-live="polite"><section key={passo} className="retro-slide">{slides[passo]}</section></div>
      <div className="retro-acoes">
        {passo > 0 && <button type="button" className="retro-btn" onClick={() => mover(-1)}>Voltar</button>}
        <button ref={seguir} type="button" className="retro-btn cheio" onClick={() => (ultimo ? ref.current?.close() : mover(1))}>{ultimo ? "Fechar" : passo === 0 ? "Começar" : "Próximo"}</button>
      </div>
    </dialog>
  );
}

export default function CartaoRetrospectiva({ r, onVista }) {
  const [aberta, setAberta] = useState(false);
  // Se não der para salvar, o cartão some agora e volta na próxima visita.
  const abrir = () => { setAberta(true); retrospectivaVista(r.mes).catch(() => {}); };
  return (
    <>
      <button type="button" className="retro-cartao" onClick={abrir}>
        <span className="retro-cartao-barras" aria-hidden="true"><i /><i /><i /><i /></span>
        <span className="retro-cartao-texto"><b>Retrospectiva de {nomeDoMes(r)}</b><span>Veja como foi o seu mês</span></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      {aberta && <Historia r={r} onClose={() => { setAberta(false); onVista(r.mes); }} />}
    </>
  );
}
