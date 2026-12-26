/* "2 sin enviar": siempre a la vista mientras haya algo pendiente. Tocarlo intenta enviar */
import { useEffect, useState } from "react";
import { almacen, useEstado } from "../estado.ts";

const GRACIA = 1000; // con buena señal se envía antes de esto: así no parpadea en cada gasto

export function SinEnviar({ corto = false }: { corto?: boolean }) {
  const { sinEnviar: n, fase, sinSenal } = useEstado();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!n && fase === "quieto") { setVisible(false); return; }
    if (!n) return; // "enviado": si ya se veía, se queda un momento con la marca
    if (sinSenal || fase === "error") { setVisible(true); return; }
    const id = setTimeout(() => setVisible(true), GRACIA);
    return () => clearTimeout(id);
  }, [n, fase, sinSenal]);
  const listo = !n, texto = listo ? "Enviado" : fase === "enviando" ? "Enviando" : fase === "error" ? "Reintentar" : "sin enviar";
  return (
    <button className={`envio toca${visible ? " se-ve" : ""}`} data-fase={fase} inert={!visible} onClick={() => void almacen.enviar()}
      aria-label={listo ? "Todo enviado" : `${n} sin enviar${fase === "error" ? ". No se pudo enviar. Tocar para reintentar" : ""}`}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {listo ? <path className="traza" pathLength={1} d="M5 12.5l4.5 4.5L19 7.5" /> : <><path className="flecha" d="M12 18V7m-4.5 4L12 6.5l4.5 4.5" /><path d="M5 20h14" /></>}
      </svg>
      {!listo && <b key={n} className="cifra">{n}</b>}
      {!corto && <span key={texto} className="monto">{texto}</span>}
    </button>
  );
}
