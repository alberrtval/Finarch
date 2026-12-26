/* Hoja que sube desde abajo. Al cerrarse conserva lo último que mostraba hasta desaparecer */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { curva, curvaSale, tiempo } from "../navegacion/movimiento.ts";
import { abrirPregunta, cerrarPregunta, oirPregunta } from "../navegacion/ruta.ts";

/* Una hoja que abre la pantalla para preguntar algo. "Atrás" la cierra y no te saca de donde estabas */
export function usePregunta() {
  const [abierta, setAbierta] = useState(false);
  useEffect(() => oirPregunta(sigue => { if (!sigue) setAbierta(false); }), []);
  return { abierta, abrir() { setAbierta(true); abrirPregunta(); }, cerrar() { setAbierta(false); cerrarPregunta(); }, ocultar() { setAbierta(false); } };
}

type Fase = "cerrada" | "entra" | "abierta" | "sale";

export function Hoja({ abierta, titulo, alCerrar, alSalir, children }: { abierta: boolean; titulo: string; alCerrar: () => void; alSalir: () => void; children: ReactNode }) {
  const [fase, setFase] = useState<Fase>("cerrada");
  const panel = useRef<HTMLDivElement>(null), velo = useRef<HTMLDivElement>(null), vuelos = useRef<Animation[]>([]), ultimo = useRef<ReactNode>(null), volverA = useRef<Element | null>(null);
  if (abierta) ultimo.current = children;
  if (abierta && (fase === "cerrada" || fase === "sale")) setFase("entra");
  if (!abierta && (fase === "entra" || fase === "abierta")) setFase("sale");

  /* Sube y baja desde donde esté: si la reabres a medio cerrar, no salta */
  useLayoutEffect(() => {
    if (fase === "cerrada") { vuelos.current = []; return; }
    const p = panel.current, v = velo.current, entra = fase === "entra", ms = tiempo(entra ? "hoja" : "salida");
    if (fase === "abierta" || !ms || !p?.animate || !v) return;
    const abajo = "translateY(100%)", nueva = entra && !vuelos.current.length;
    const deP = nueva ? abajo : getComputedStyle(p).transform, deV = nueva ? "0" : getComputedStyle(v).opacity;
    vuelos.current.forEach(a => a.cancel());
    const o: KeyframeAnimationOptions = { duration: ms, easing: entra ? curva() : curvaSale(), fill: entra ? "none" : "forwards" };
    vuelos.current = [p.animate([{ transform: deP }, { transform: entra ? "none" : abajo }], o), v.animate([{ opacity: deV }, { opacity: entra ? 1 : 0 }], o)];
  }, [fase]);

  useEffect(() => {
    if (fase === "cerrada" || fase === "abierta") return;
    const id = setTimeout(() => {
      if (fase === "entra") { setFase("abierta"); return; }
      setFase("cerrada"); alSalir();
      if (volverA.current instanceof HTMLElement && volverA.current.isConnected) volverA.current.focus({ preventScroll: true });
    }, tiempo(fase === "entra" ? "hoja" : "salida"));
    if (fase === "entra") { volverA.current ??= document.activeElement; panel.current?.focus({ preventScroll: true }); } 
    return () => clearTimeout(id);
  }, [fase, alSalir]);
  useEffect(() => { if (fase === "cerrada") volverA.current = null; }, [fase]);
  useEffect(() => {
    if (!abierta) return;
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") alCerrar(); };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [abierta, alCerrar]);

  if (fase === "cerrada") return null;
  return (
    <div className="hoja" data-fase={fase} role="dialog" aria-modal="true" aria-label={titulo} inert={fase === "sale"}>
      <div className="velo" ref={velo} onClick={alCerrar} />
      <div className="panel vidrio-hoja" ref={panel} tabIndex={-1}><div className="panel-dentro">{ultimo.current}</div></div>
    </div>
  );
}
