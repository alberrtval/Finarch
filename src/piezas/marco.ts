/* Lo que comparten la app y las pantallas de antes de entrar: las medidas, los bloques que entran y el doble toque */
import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import type { Medidas } from "../estado.ts";
import { tiempo } from "../navegacion/movimiento.ts";

const DOBLE_TOQUE = 350;
const limitar = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* El tamaño del anillo sale del tamaño de la pantalla: sirve igual en un celular chico que en uno grande */
function medir(ancho: number, alto: number): Medidas & { y: number } {
  const anillo = Math.round(limitar(Math.min(ancho - 120, alto * 0.39), 160, 320));
  return { ancho, alto, anillo, y: 46 + Math.round(limitar((alto - 780) * 0.2, 0, 32)) };
}
export function useMarco() {
  const marco = useRef<HTMLDivElement>(null), [m, setM] = useState(() => medir(innerWidth, innerHeight));
  useLayoutEffect(() => {
    const el = marco.current!, tomar = () => {
      const c = el.querySelector(".app")!;
      setM(a => { const b = medir(c.clientWidth || innerWidth, c.clientHeight || innerHeight); return a.ancho === b.ancho && a.alto === b.alto ? a : b; });
    };
    tomar();
    const o = new ResizeObserver(tomar);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const estilo = { "--s": m.anillo + "px", "--x": Math.round((m.ancho - m.anillo) / 2) + "px", "--y": m.y + "px", "--k": 36 / m.anillo } as CSSProperties;
  return { marco, m, estilo };
}

/* Al abrir la app y al cambiar lo que se ve, los bloques entran sin vidrio y luego se enciende */
export function useEntrada(cambio: unknown) {
  useLayoutEffect(() => {
    const r = document.documentElement; r.dataset.entrada = "si";
    const id = setTimeout(() => { delete r.dataset.entrada; }, tiempo("entrada") * 1.8);
    return () => clearTimeout(id);
  }, [cambio]);
}

/* Un doble toque no debe caer en lo que acaba de aparecer debajo del dedo. Las teclas y la cabecera sí responden al instante */
export function useDobleToque(recien = false) {
  const cambio = useRef(-1e4);
  useLayoutEffect(() => { if (recien) cambio.current = performance.now(); }, []);
  const filtrar = (e: MouseEvent) => {
    if (e.detail > 0 && performance.now() - cambio.current < DOBLE_TOQUE && !(e.target as Element).closest(".teclas, .opciones, .cabecera, .aviso")) { e.stopPropagation(); e.preventDefault(); }
  };
  return { cambio, filtrar };
}
