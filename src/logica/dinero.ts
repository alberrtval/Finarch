/* El dinero se guarda en centavos enteros: así 0.10 + 0.20 da exactamente 0.30 */
export type Centavos = number;

const SIGNO = "−"; // signo menos de verdad (U+2212), no un guion

export function formatear(c: Centavos): string {
  const abs = Math.abs(Math.round(c));
  const enteros = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+$)/g, ",");
  const resto = abs % 100;
  return (c < 0 && abs > 0 ? SIGNO : "") + "$" + enteros + (resto ? "." + String(resto).padStart(2, "0") : "");
}

export const OCULTO = "$••••••";

/* Convierte lo escrito en el teclado ("12.5") a centavos, sin pasar por decimales */
export function aCentavos(texto: string): Centavos {
  const [e = "", d = ""] = texto.split(".");
  return Number(e || "0") * 100 + Number(d.slice(0, 2).padEnd(2, "0") || "0");
}

/* Lo que se ve mientras escribes: "1250." se muestra "$1,250." */
export function escrito(texto: string): string {
  const [e = "", d] = texto.split(".");
  return formatear(Number(e || "0") * 100) + (d === undefined ? "" : "." + d);
}

/* Reglas del teclado: hasta 4 cifras enteras y 2 decimales */
export function teclear(texto: string, tecla: string): string {
  if (tecla === "borrar") return texto.slice(0, -1);
  if (tecla === ".") return texto.includes(".") ? texto : (texto || "0") + ".";
  if (!/^\d$/.test(tecla)) return texto;
  const [e = "", d] = texto.split(".");
  if (d !== undefined) return d.length < 2 ? texto + tecla : texto;
  if (texto === "0") return tecla;
  return e.length < 4 ? texto + tecla : texto;
}
