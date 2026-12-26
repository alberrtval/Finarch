/* Un libro de prueba con los números de "Tu primer mes" (sección 12 de las reglas) */
import { anotar } from "../src/logica/acciones.ts";
import { resumir } from "../src/logica/calculos.ts";
import { aplicar, categoriasElegidas, libroVacio } from "../src/logica/libro.ts";
import type { Cambio, Cuenta, Libro, Movimiento } from "../src/logica/libro.ts";

export const cuenta = (id: string, nombre: string, tipo: Cuenta["tipo"], inicial: number | null, desde = "2026-04-02", mas: Partial<Cuenta> = {}): Cambio => ({ t: "cuentas", v: { id, nombre, tipo, inicial, desde, orden: 1, ...mas } });
export const base = (): Libro => aplicar(libroVacio(), [
  { t: "perfil", v: { id: "perfil", inicio: "2026-04-02", paso: 6, listo: true, visto: "2026-04-02" } },
  cuenta("efectivo", "Efectivo", "efectivo", 4000), cuenta("corriente", "Corriente", "corriente", 65000, "2026-04-02", { orden: 2, debito: true }), cuenta("ahorro", "Ahorro 1", "ahorro", 40000, "2026-04-02", { orden: 3 }),
  cuenta("tc", "Tarjeta de crédito 1", "credito", 12000, "2026-04-02", { orden: 4, corte: 1, pago: 25 }),
  ...categoriasElegidas(["comida", "casa", "recibos"]),
]);
let n = 0;
export function hacer(l: Libro, m: Partial<Movimiento>, hoy = "2026-12-31"): Libro {
  const r = anotar(l, { id: "m" + ++n, clase: "gasto", fecha: "2026-04-10", creado: n, monto: 100, cuenta: "corriente", ...(m.clase && m.clase !== "gasto" ? {} : { categoria: "comida" }), ...m }, hoy);
  if (!r.ok) throw new Error(r.motivo);
  return aplicar(l, r.cambios);
}
export const total = (l: Libro, hoy = "2026-05-31") => resumir(l, hoy).total;
