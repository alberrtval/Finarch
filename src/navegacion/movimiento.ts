/* Lee duraciones y curvas del tema (src/tema/lavanda.css): ahí es donde se cambian */
const consulta = matchMedia("(prefers-reduced-motion: reduce)");
export const reducido = () => consulta.matches;

const leer = (v: string) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
export type Tiempo = "viaje" | "entrada" | "salida" | "hoja" | "cambio" | "toque" | "cuenta" | "dibujo";
export function tiempo(t: Tiempo): number {
  if (reducido()) return 0;
  const v = leer("--t-" + t), n = parseFloat(v);
  return Number.isFinite(n) ? (v.endsWith("ms") ? n : n * 1000) : 200;
}
export const curva = () => leer("--curva") || "ease-out";
export const curvaSale = () => leer("--curva-sale") || "ease-in";

/* Va de 0 a 1 frenando al final. Devuelve cómo detenerlo */
export function animar(ms: number, paso: (p: number) => void, espera = 0): () => void {
  if (ms <= 0) { paso(1); return () => {}; }
  let id = 0, t0 = 0;
  const tic = (t: number) => {
    t0 ||= t + espera;
    const p = Math.min(1, Math.max(0, (t - t0) / ms));
    if (t >= t0) paso(1 - (1 - p) ** 4);
    if (p < 1) id = requestAnimationFrame(tic);
  };
  id = requestAnimationFrame(tic);
  return () => cancelAnimationFrame(id);
}
