/* Lo que puedes hacer con el libro. Cada acción devuelve los cambios, o el motivo por el que no se puede.
   Casi nada se bloquea (0.6): un saldo que no alcanza avisa, pero se guarda */
import { TOPE } from "./dinero.ts";
import type { Centavos } from "./dinero.ts";
import { esFecha } from "./fechas.ts";
import type { Fecha } from "./fechas.ts";
import { porPagar, saldoAl, saldoEnCuadre, saldos } from "./calculos.ts";
import { SIN_IDENTIFICAR, anotadas, aplicar, categoriaDe, esCredito } from "./libro.ts";
import type { Cambio, Cuenta, Libro, Movimiento, TipoGasto } from "./libro.ts";

export type Motivo = "monto" | "alto" | "categoria" | "cuenta" | "misma" | "fecha" | "antes" | "futuro";
export type Hecho = { ok: true; cambios: Cambio[] } | { ok: false; motivo: Motivo };
const no = (motivo: Motivo): Hecho => ({ ok: false, motivo });
export const MENSAJE: Record<Motivo, string> = {
  monto: "Escribe un monto", alto: "Ese monto es muy alto", categoria: "Elige una categoría", cuenta: "Elige una cuenta", misma: "Elige dos cuentas distintas",
  fecha: "Esa fecha no existe", antes: "Ese día ya está incluido en tu saldo inicial", futuro: "Esa fecha todavía no llega",
};
export const tocadas = (m: Pick<Movimiento, "cuenta" | "destino">) => (m.destino ? [m.cuenta, m.destino] : [m.cuenta]);
/* El primer día que se puede elegir: el más reciente en que empezó a contar alguna de las cuentas que toca (1.2 y 9.5) */
export const primerDia = (l: Libro, m: Pick<Movimiento, "cuenta" | "destino">): Fecha => tocadas(m).map(c => l.cuentas[c]?.desde ?? "").sort().at(-1) ?? "";

export function anotar(l: Libro, m: Movimiento, hoy: Fecha): Hecho {
  if (!Number.isInteger(m.monto) || m.monto <= 0) return no("monto");
  if (m.monto > TOPE || (m.comision ?? 0) > TOPE) return no("alto");
  const c = l.cuentas[m.cuenta], d = m.destino === undefined ? undefined : l.cuentas[m.destino];
  if (!c || c.borrado || c.cerrada || c.inicial === null) return no("cuenta");
  if (m.clase === "ajuste") return no("monto"); // solo sale de cuadrar
  let tipo: TipoGasto | undefined;
  if (m.clase === "gasto" || m.clase === "ingreso") {
    if (categoriaDe(l, m.categoria)?.clase !== m.clase) return no("categoria");
    /* Nada entra a mano en "Sin identificar" (8.3), pero lo que ya está ahí se puede corregir */
    if (m.categoria === SIN_IDENTIFICAR.id && l.movimientos[m.id]?.categoria !== m.categoria) return no("categoria");
    if (m.clase === "gasto") tipo = m.tipo ?? categoriaDe(l, m.categoria)!.tipo;
  } else {
    if (!d || d.borrado || d.cerrada || d.inicial === null || esCredito(c) || esCredito(d) !== (m.clase === "pago")) return no("cuenta");
    if (c.id === d.id) return no("misma");
  }
  if (!esFecha(m.fecha)) return no("fecha");
  if (m.fecha > hoy) return no("futuro");
  if (m.fecha < primerDia(l, m)) return no("antes");
  return { ok: true, cambios: [{ t: "movimientos", v: limpio({ ...m, ...(tipo && { tipo }) }) }] };
}
/* Quita lo que va vacío: se guarda y se envía menos */
const limpio = (m: Movimiento): Movimiento => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined && v !== "" && v !== false && !(Array.isArray(v) && !v.length))) as Movimiento;

/* Toca el primer día de alguna de sus cuentas: la app pregunta si fue después de anotar el saldo (1.2) */
export const esPrimerDia = (l: Libro, m: Movimiento) => tocadas(m).some(c => l.cuentas[c]?.desde === m.fecha);

/* ---- Editar (9.8) ---- */
export function editar(l: Libro, m: Movimiento, hoy: Fecha): Hecho {
  const a = l.movimientos[m.id]; if (!a || a.borrado || a.clase === "ajuste") return no("monto");
  /* Una cuenta cerrada que ya tenía este movimiento lo conserva */
  const mias = tocadas(a), abierto = aplicar(l, mias.flatMap((id): Cambio[] => { const c = l.cuentas[id]; return c?.cerrada ? [{ t: "cuentas", v: sinCierre(c) }] : []; }));
  const r = anotar(abierto, m, hoy); return r.ok ? { ok: true, cambios: conReapertura(l, r.cambios) } : r;
}
const sinCierre = ({ cerrada: _, ...c }: Cuenta): Cuenta => c;
/* Si un cambio le devuelve saldo a una cuenta cerrada, se reabre: su dinero nunca queda escondido */
function conReapertura(l: Libro, cambios: Cambio[]): Cambio[] {
  const s = saldos(aplicar(l, cambios));
  return [...cambios, ...anotadas(l).filter(c => c.cerrada && s[c.id]).map((c): Cambio => ({ t: "cuentas", v: sinCierre(c) }))];
}

/* Al corregir se sigue ofreciendo lo que ya tenía el movimiento: una cuenta cerrada, o el débito que le quitaste a la cuenta */
export const conSuyas = (l: Libro, m: Movimiento): Libro => aplicar(l, tocadas(m).flatMap((id): Cambio[] => { const c = l.cuentas[id]; return c && (c.cerrada || (m.debito && id === m.cuenta && !c.debito)) ? [{ t: "cuentas", v: { ...sinCierre(c), ...(m.debito && id === m.cuenta && { debito: true }) } }] : []; }));

/* ---- Cuadrar (1.15) ---- */
export type Arreglo = "cuadra" | "gaste" | "ajuste";
export function cuadrar(l: Libro, cuenta: string, fecha: Fecha, real: Centavos, como: Arreglo, id: string, ahora: number): Cambio[] {
  const c = l.cuentas[cuenta]!, falta = real - saldoAl(l, cuenta, fecha), cambios: Cambio[] = [];
  if (como === "gaste" && falta < 0) cambios.push({ t: "movimientos", v: { id, clase: "gasto", fecha, creado: ahora, monto: -falta, cuenta, categoria: SIN_IDENTIFICAR.id, tipo: "sin" } });
  if (como === "ajuste" && falta) cambios.push({ t: "movimientos", v: { id, clase: "ajuste", fecha, creado: ahora, monto: falta, cuenta } });
  if (!c.cuadre || c.cuadre.fecha <= fecha) cambios.push({ t: "cuentas", v: { ...c, cuadre: { fecha, saldo: real, cuando: ahora } } });
  return cambios;
}
/* Si un cambio mueve lo que ya cuadró, la app avisa y no bloquea (9.4) */
export type AvisoCuadre = { cuenta: Cuenta; queda: Centavos };
export function avisoCuadre(l: Libro, cambios: Cambio[]): AvisoCuadre | null {
  const n = aplicar(l, cambios);
  for (const c of anotadas(l)) if (c.cuadre) { const queda = saldoEnCuadre(n, c.id)!; if (queda !== saldoEnCuadre(l, c.id)) return { cuenta: c, queda }; }
  return null;
}

/* ---- Cerrar y reabrir una cuenta (9.11): solo en $0. Su historial se queda ---- */
export function cerrar(l: Libro, id: string, hoy: Fecha): Cambio[] | null { const c = l.cuentas[id]; return !c || c.tipo === "efectivo" || saldos(l)[id] ? null : [{ t: "cuentas", v: { ...c, cerrada: hoy } }]; }
export const reabrir = (l: Libro, id: string): Cambio[] => [{ t: "cuentas", v: sinCierre(l.cuentas[id]!) }];

/* ---- Borrar (9.3 y 9.6) ---- */
export type PagoDe = { pago: string; monto: Centavos };
/* Si una compra con tarjeta ya se pagó, hay que preguntar si ese dinero salió de verdad */
export function yaPagado(l: Libro, id: string): PagoDe[] {
  const m = l.movimientos[id];
  if (!m || m.clase !== "gasto" || !esCredito(l.cuentas[m.cuenta]!)) return [];
  return (porPagar(l, m.cuenta).find(x => x.id === id)?.por ?? []).filter(p => l.movimientos[p.pago]?.clase === "pago");
}
/* corregir: "No salieron de mi cuenta", y los pagos bajan. Si no, lo pagado queda a favor en la tarjeta */
export function borrar(l: Libro, id: string, ahora: number, corregir = false): Cambio[] {
  const m = l.movimientos[id]; if (!m || m.borrado) return [];
  const pagos = corregir ? yaPagado(l, id) : [], v: Movimiento = { ...m, borrado: ahora };
  delete v.corrige; if (pagos.length) v.corrige = pagos;
  /* Una parte de un gasto fijo o de un sueldo: lo que falta vuelve a quedar por confirmar (9.7) */
  const abre = m.plantilla ? Object.values(l.movimientos).filter(x => !x.borrado && x.id !== id && x.plantilla === m.plantilla && x.mes === m.mes && x.cierra).map(({ cierra: _, ...x }): Cambio => ({ t: "movimientos", v: x })) : [];
  return conReapertura(l, [{ t: "movimientos", v }, ...abre, ...pagos.map(({ pago, monto }): Cambio => {
    const p = l.movimientos[pago]!, queda = p.monto - monto;
    return { t: "movimientos", v: queda > 0 ? { ...p, monto: queda } : { ...p, borrado: ahora } };
  })]);
}
/* "Deshacer": vuelve a poner las filas como estaban */
export const comoEstaban = (l: Libro, cambios: Cambio[]): Cambio[] => cambios.flatMap(c => { const v = l[c.t][c.v.id]; return v ? [{ t: c.t, v } as Cambio] : []; });

/* Una cuenta o una categoría solo se borra si no tiene movimientos (8.6 y 9.11) */
export const cuentaConMovimientos = (l: Libro, id: string) => Object.values(l.movimientos).some(m => !m.borrado && tocadas(m).includes(id));
export const categoriaEnUso = (l: Libro, id: string) => Object.values(l.movimientos).some(m => !m.borrado && m.categoria === id) || Object.values(l.plantillas).some(p => !p.borrado && p.categoria === id);
export const nombreRepetido = (r: Record<string, { id: string; nombre: string; borrado?: number }>, nombre: string, yo?: string) => Object.values(r).some(x => !x.borrado && x.id !== yo && x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
