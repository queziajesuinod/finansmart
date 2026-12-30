// @ts-nocheck
// Aviso de novidades da versão: uma novidade por vez, com o GIF de como usar.
import { useEffect, useRef, useState } from "react";
import { X } from "../lib/icons.jsx";

const dataBR = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR");

export default function Novidades({ versoes, onClose }) {
  const ref = useRef(null);
  const [passo, setPasso] = useState(0);
  // <dialog> nativo: prende o foco e fecha no Esc.
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  const itens = versoes.flatMap((v) => v.itens.map((i) => ({ ...i, versao: v.versao, data: v.data })));
  const item = itens[passo];
  const ultimo = passo === itens.length - 1;
  const base = `/novidades/${item.versao}/${item.gif}`;
  return (
    <dialog ref={ref} className="nov" aria-labelledby="nov-titulo" onClose={onClose}>
      <header>
        <p><b>Novidades</b> da versão {item.versao}, {dataBR(item.data)}</p>
        <button type="button" className="icon-btn" aria-label="Fechar novidades" onClick={() => ref.current.close()}><X size={16} /></button>
      </header>
      <div className="nov-corpo">
        {item.gif && (
          <picture key={passo}>
            <source media="(prefers-reduced-motion: reduce)" srcSet={`${base}.png`} />
            <img src={`${base}.gif`} width="360" height="400" alt={`Demonstração: ${item.titulo}`} />
          </picture>
        )}
        <div aria-live="polite">
          <h2 id="nov-titulo">{item.titulo}</h2>
          <p>{item.texto}</p>
        </div>
      </div>
      <footer>
        <span>{passo + 1} de {itens.length}</span>
        {passo > 0 && <button type="button" className="btn ghost" onClick={() => setPasso(passo - 1)}>Voltar</button>}
        <button type="button" className="btn primary" autoFocus onClick={() => (ultimo ? ref.current.close() : setPasso(passo + 1))}>{ultimo ? "Entendi" : "Próxima"}</button>
      </footer>
    </dialog>
  );
}
