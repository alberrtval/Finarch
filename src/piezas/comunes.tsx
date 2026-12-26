/* Piezas pequeñas que comparten todas las pantallas */
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { almacen, useEstado } from "../estado.ts";
import { OCULTO, formatear } from "../logica/dinero.ts";
import type { Centavos } from "../logica/dinero.ts";
import { animar, tiempo } from "../navegacion/movimiento.ts";
import { nombreAnterior, volver } from "../navegacion/ruta.ts";
import { SinEnviar } from "./SinEnviar.tsx";

/* Un bloque que entra: sube un poco y aparece. "i" es su turno en la fila */
export const turno = (i: number) => ({ "--i": Math.min(i, 8) }) as CSSProperties;

/* Un monto. Al cambiar, ocultar o mostrar, entra con un fundido */
export function Monto({ v, signo = false }: { v: Centavos; signo?: boolean }) {
  const { oculto } = useEstado();
  const t = oculto ? (v < 0 ? "−" : "") + OCULTO : (signo && v > 0 ? "+" : "") + formatear(v);
  return <span key={t} className="monto">{t}</span>;
}

/* Un número que cuenta desde su valor anterior. "espera" lo congela (por ejemplo, mientras anotas) */
export function Contador({ v, espera = false, retraso = 0, alCambiar }: { v: Centavos; espera?: boolean; retraso?: number; alCambiar?: (texto: string, el: HTMLElement) => void }) {
  const { oculto } = useEstado(), el = useRef<HTMLSpanElement>(null), visto = useRef(0);
  useLayoutEffect(() => {
    const e = el.current!;
    if (oculto) { e.textContent = OCULTO; visto.current = v; alCambiar?.(OCULTO, e); return; }
    if (espera) { e.textContent = formatear(visto.current); return; }
    const a = visto.current, enteros = a % 100 === 0 && v % 100 === 0;
    alCambiar?.(formatear(v), e);
    if (a === v) { e.textContent = formatear(v); return; }
    e.textContent = formatear(a);
    return animar(tiempo("cuenta"), p => {
      const x = a + (v - a) * p;
      visto.current = p === 1 ? v : enteros ? Math.round(x / 100) * 100 : Math.round(x);
      e.textContent = formatear(visto.current);
    }, retraso);
  }, [v, oculto, espera, retraso, alCambiar]);
  return <span key={oculto ? "o" : "v"} className="monto"><span ref={el} aria-hidden="true" /><span className="solo-lector">{oculto ? "Monto oculto" : formatear(v)}</span></span>;
}

/* Sube, baja y deuda se distinguen también por la forma, no solo por el color */
export function Marca({ de }: { de: "sube" | "baja" | "deuda" }) {
  return (
    <svg className={`marca m-${de}`} viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
      {de === "sube" ? <path d="M5 1l4.4 8H.6z" /> : de === "baja" ? <path className="hueco" d="M1.4 1.8h7.2L5 8.4z" /> : <><path className="hueco" d="M5 .9L9.1 5 5 9.1.9 5z" /><path d="M5 .9V9.1L.9 5z" /></>}
    </svg>
  );
}

export function Cabecera({ titulo }: { titulo: string }) {
  const [atras] = useState(nombreAnterior); // no cambia mientras la pantalla se va
  return (
    <header className="cabecera">
      <button className="a-inicio toca" onClick={volver} aria-label={"Volver a " + atras.toLowerCase()}><span>{atras}</span></button>
      <span className="cabecera-fin"><SinEnviar corto /><h1 className="rotulo">{titulo}</h1></span>
    </header>
  );
}

/* Opciones unidas. La marca de "elegido" se desliza de una opción a otra. Si no caben, la fila se desliza con el dedo.
   "aparte" abre un grupo nuevo, como "Del banco" */
export function Opciones<T extends string>({ nombre, lista, valor, alElegir }: { nombre: string; lista: { id: T; nombre: string; aparte?: string }[]; valor: T; alElegir: (id: T) => void }) {
  const caja = useRef<HTMLDivElement>(null), marca = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const poner = (quieto: boolean) => {
      const b = caja.current?.querySelector<HTMLElement>('[aria-pressed="true"]'), m = marca.current;
      if (!b || !m) return;
      if (quieto) m.style.transition = "none";
      /* Lo elegido siempre a la vista, aunque la fila no quepa */
      const c = caja.current!; if (b.offsetLeft < c.scrollLeft || b.offsetLeft + b.offsetWidth > c.scrollLeft + c.clientWidth) c.scrollLeft = b.offsetLeft - (c.clientWidth - b.offsetWidth) / 2;
      m.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth / 100})`;
      if (quieto) { void m.offsetWidth; m.style.transition = ""; }
    };
    poner(!marca.current!.style.transform);
    let primera = true;
    const r = new ResizeObserver(() => { if (primera) { primera = false; return; } poner(true); });
    r.observe(caja.current!);
    return () => { r.disconnect(); };
  }, [valor, lista]);
  return (
    <div className="grupo">
      {nombre && <span className="rotulo">{nombre}</span>}
      <div className={`opciones${lista.length > 4 ? " larga" : ""}`} ref={caja} role="group" aria-label={nombre || "Opciones"}>
        <i className="opciones-marca" ref={marca} aria-hidden="true" />
        {lista.map(x => <Fragment key={x.id}>{x.aparte && <span className="aparte-opcion">{x.aparte}</span>}<button type="button" aria-pressed={x.id === valor} onClick={() => alElegir(x.id)}>{x.nombre}</button></Fragment>)}
      </div>
    </div>
  );
}

/* Lo que se ve mientras no hay datos: cargando, error o el contenido. El cambio siempre es con un fundido */
export function Segun({ filas, children }: { filas: number; children: ReactNode }) {
  const { carga } = useEstado();
  if (carga === "cargando") return (
    <div className="tarjeta vidrio cargando entra" role="status" aria-label="Cargando">
      {Array.from({ length: filas }, (_, i) => <div key={i} className="hueso" style={turno(i)}><i /><i /></div>)}
    </div>
  );
  if (carga === "error") return (
    <div className="tarjeta vidrio aparte entra" role="alert">
      <svg className="dibujo tiembla" viewBox="0 0 64 64" aria-hidden="true"><circle className="traza" pathLength={1} cx="32" cy="32" r="26" /><path className="traza t2" pathLength={1} d="M32 18v17" /><path className="traza t2" pathLength={1} d="M32 45v.01" /></svg>
      <h2 className="nombre">No se pudo cargar</h2>
      <p className="texto-2">Lo que anotaste sigue guardado.</p>
      <button className="boton claro toca" onClick={() => void almacen.cargar()}>Reintentar</button>
    </div>
  );
  return <>{children}</>;
}

export function Vacio({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="aparte">
      <svg className="dibujo" viewBox="0 0 64 64" aria-hidden="true"><circle className="traza" pathLength={1} cx="32" cy="32" r="26" /><path className="traza t2" pathLength={1} d="M22 32h20" /></svg>
      <h2 className="nombre">{titulo}</h2>
      <p className="texto-2">{texto}</p>
    </div>
  );
}

/* Barra de avance: crece desde la izquierda */
export function Barra({ parte, i = 0 }: { parte: number; i?: number }) {
  return <span className="barra"><i style={{ ...turno(i), transform: `scaleX(${Math.max(0, Math.min(1, parte)).toFixed(3)})` }} /></span>;
}

/* Hace temblar un elemento cuando algo no se puede */
export function useTemblor() {
  const el = useRef<HTMLDivElement>(null), a = useRef<Animation | null>(null);
  useEffect(() => () => a.current?.cancel(), []);
  return { el, temblar() {
    const ms = tiempo("cuenta"); if (!ms || !el.current?.animate) return;
    a.current?.cancel();
    a.current = el.current.animate([0, -7, 6, -4, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: ms * 0.6, easing: "ease-out" });
  } };
}
