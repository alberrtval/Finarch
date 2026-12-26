/* Fechas como texto "2026-04-18": se ordenan solas y no cambian con la zona horaria */
export type Fecha = string;
export type Mes = string; // "2026-04"
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dos = (n: number) => String(n).padStart(2, "0");
const partes = (m: string) => { const [a = 0, b = 1, c = 1] = m.split("-").map(Number); return { a, b, c }; };

export const aFecha = (d: Date): Fecha => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const esFecha = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && partes(f).b >= 1 && partes(f).b <= 12 && partes(f).c >= 1 && partes(f).c <= diasDelMes(mesDe(f));
export const mesDe = (f: Fecha): Mes => f.slice(0, 7);
export const diaDe = (f: Fecha) => partes(f).c;
export const diasDelMes = (m: Mes) => { const { a, b } = partes(m); return new Date(Date.UTC(a, b, 0)).getUTCDate(); };
export function sumarMes(m: Mes, n: number): Mes { const { a, b } = partes(m), t = a * 12 + b - 1 + n; return `${Math.floor(t / 12)}-${dos(t % 12 + 1)}`; }
/* Un día 29, 30 o 31 cae el último día de un mes más corto (2.4, fechas del gasto fijo) */
export const diaEn = (m: Mes, dia: number): Fecha => `${m}-${dos(Math.min(dia, diasDelMes(m)))}`;
export const diasEntre = (a: Fecha, b: Fecha) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export const sumarDias = (f: Fecha, n: number): Fecha => new Date(Date.parse(f) + n * 864e5).toISOString().slice(0, 10);

export const nombreMes = (m: Mes) => MESES[partes(m).b - 1] ?? "";
export const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/* "Abril", o "Abril 2025" si no es de este año */
export const tituloMes = (m: Mes, hoy: Fecha) => mayuscula(nombreMes(m)) + (m.slice(0, 4) === hoy.slice(0, 4) ? "" : " " + m.slice(0, 4));
export const corta = (f: Fecha) => `${diaDe(f)} ${nombreMes(f).slice(0, 3)}`;
export const larga = (f: Fecha) => `${diaDe(f)} de ${nombreMes(f)}`;
