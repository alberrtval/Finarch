import { useEffect, useState } from "react";
import { useAviso } from "../estado.ts";

export function Avisos() {
  const a = useAviso(), [visto, setVisto] = useState(0);
  useEffect(() => { if (!a) return; const id = setTimeout(() => setVisto(a.n), a.dura); return () => clearTimeout(id); }, [a]);
  const se = !!a && a.n !== visto;
  return (
    <div className="aviso-zona" role="status">
      {a && (
        <div key={a.n} className={`aviso${se ? "" : " sale"}`} data-tono={a.tono}>
          <svg viewBox="0 0 24 24" aria-hidden="true">{a.tono === "bien" ? <path className="traza" pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" /> : <><path className="traza" pathLength={1} d="M12 5v9" /><path className="traza t2" pathLength={1} d="M12 18.500v.01" /></>}</svg>
          <span>{a.texto}</span>
          {a.accion && <button type="button" className="toca" inert={!se} onClick={() => { a.accion!.hacer(); setVisto(a.n); }}>{a.accion.texto}</button>}
        </div>
      )}
    </div>
  );
}
