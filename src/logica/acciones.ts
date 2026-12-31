/* Lo que puedes hacer con el libro. Cada acción devuelve los cambios, o el motivo por el que no se puede.
   Casi nada se bloquea (0.6): un saldo que no alcanza avisa, pero se guarda */
import { TOPE } from "./dinero.ts";
import type { Centavos } from "./dinero.ts";
import { esFecha } from "./fechas.ts";
import type { Fecha } from "./fechas.ts";
import { abonado, faltaDeuda, nombreDe, porCobrar, porPagar, saldoAl, saldoEnCuadre, saldos } from "./calculos.ts";
import { SIN_IDENTIFICAR, anotadas, aplicar, categoriaDe, esCredito, extraAlInicio, siguienteOrden, vivos } from "./libro.ts";
import type { Cambio, Cuenta, Deuda, Libro, Movimiento, TipoGasto } from "./libro.ts";

export type Motivo = "monto" | "alto" | "categoria" | "cuenta" | "misma" | "fecha" | "antes" | "futuro" | "amigo" | "partes" | "demas";
export type Hecho = { ok: true; cambios: Cambio[] } | { ok: false; motivo: Motivo };
const no = (motivo: Motivo): Hecho => ({ ok: false, motivo });
export const MENSAJE: Record<Motivo, string> = {
  monto: "Escribe un monto", alto: "Ese monto es muy alto", categoria: "Elige una categoría", cuenta: "Elige una cuenta", misma: "Elige dos cuentas distintas",
  fecha: "Esa fecha no existe", antes: "Ese día ya está incluido en tu saldo inicial", futuro: "Esa fecha todavía no llega",
  amigo: "Elige con quién lo compartiste", partes: "Lo de tus amigos es más que el total", demas: "Es más de lo que falta",
};
export const tocadas = (m: Pick<Movimiento, "cuenta" | "destino">) => (m.destino ? [m.cuenta, m.destino] : [m.cuenta]);
/* El primer día que se puede elegir: el más reciente en que empezó a contar alguna de las cuentas que toca (1.2 y 9.5) */
export const primerDia = (l: Libro, m: Pick<Movimiento, "cuenta" | "destino" | "deuda">): Fecha => [...tocadas(m).map(c => l.cuentas[c]?.desde ?? ""), l.deudas[m.deuda ?? ""]?.desde ?? ""].sort().at(-1) ?? "";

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
    if (m.reparte?.length) {
      if (m.clase !== "gasto" || m.reparte.some(p => !l.amigos[p.id] || l.amigos[p.id]!.borrado || !Number.isInteger(p.monto) || p.monto <= 0) || new Set(m.reparte.map(p => p.id)).size !== m.reparte.length) return no("amigo");
      if (sumar(m.reparte) > m.monto) return no("partes");
    }
    if (m.clase === "gasto") tipo = m.tipo ?? categoriaDe(l, m.categoria)!.tipo;
  } else if (m.clase === "cobro") {
    if (esCredito(c)) return no("cuenta");
    if (!l.amigos[m.amigo ?? ""] || l.amigos[m.amigo!]!.borrado) return no("amigo");
    if (sumar(m.cubre) + (m.sobra ?? 0) !== m.monto) return no("monto");
    if (m.sobra && categoriaDe(l, m.categoria)?.clase !== "ingreso") return no("categoria");
  } else if (m.clase === "abono") {
    const x = l.deudas[m.deuda ?? ""];
    if (!x || x.borrado || esCredito(c)) return no("cuenta");
    if (m.monto > faltaDeuda(l, x.id, vivos(l).filter(y => y.id !== m.id))) return no("demas");
    if (x.origen === "plazos" && categoriaDe(l, m.categoria)?.clase !== "gasto") return no("categoria");
    if (m.categoria) tipo = m.tipo ?? categoriaDe(l, m.categoria)!.tipo;
  } else {
    if (!d || d.borrado || d.cerrada || d.inicial === null || esCredito(c) || esCredito(d) !== (m.clase === "pago")) return no("cuenta");
    if (c.id === d.id) return no("misma");
  }
  if (!esFecha(m.fecha)) return no("fecha");
  if (m.fecha > hoy) return no("futuro");
  if (m.fecha < primerDia(l, m)) return no("antes");
  return { ok: true, cambios: [{ t: "movimientos", v: limpio({ ...m, ...(tipo && { tipo }) }) }] };
}
const sumar = (a: { monto: Centavos }[] = []) => a.reduce((s, x) => s + x.monto, 0);
/* Quita lo que va vacío: se guarda y se envía menos */
const limpio = (m: Movimiento): Movimiento => Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== undefined && v !== "" && v !== false && !(k === "sobra" && !v) && !(Array.isArray(v) && !v.length))) as Movimiento;

/* Toca el primer día de alguna de sus cuentas: la app pregunta si fue después de anotar el saldo (1.2) */
export const esPrimerDia = (l: Libro, m: Movimiento) => tocadas(m).some(c => l.cuentas[c]?.desde === m.fecha);

export const mismoSitio = (a: Movimiento, m: Movimiento) => a.fecha === m.fecha && tocadas(a).join() === tocadas(m).join();
/* Un gasto y sus pagos de "¿Ya me pagó?", con lo que respondiste de cada uno: cada respuesta vale solo para su movimiento. Si todo ya estaba incluido, no hay nada que guardar */
export const segunRespuestas = (movs: Movimiento[], incluidos: string[]): Movimiento[] | null => (movs.every(m => incluidos.includes(m.id)) ? null : movs.map(m => (incluidos.includes(m.id) ? { ...m, incluido: true } : m)));

/* ---- Editar (9.8) ---- */
/* arreglo: cómo quedan los pagos de tus amigos. Va junto, para decidir una sola vez si una cuenta se reabre */
export function editar(l: Libro, m: Movimiento, hoy: Fecha, arreglo: Cambio[] = []): Hecho {
  const a = l.movimientos[m.id]; if (!a || a.borrado || a.clase === "ajuste") return no("monto");
  /* Una cuenta cerrada que ya tenía este movimiento lo conserva */
  const mias = tocadas(a), abierto = aplicar(l, mias.flatMap((id): Cambio[] => { const c = l.cuentas[id]; return c?.cerrada ? [{ t: "cuentas", v: sinCierre(c) }] : []; }));
  /* Lo que ya estaba en tu saldo inicial sigue así, salvo que cambies su día o su cuenta (1.2) */
  const { incluido: _, ...suelto } = m, r = anotar(abierto, a.incluido && mismoSitio(a, m) ? { ...suelto, incluido: true } : suelto, hoy); return r.ok ? { ok: true, cambios: conReapertura(l, conSobraUsada(l, [...r.cambios, ...arreglo], a.clase === "cobro" ? (a.cubre ?? []).map(p => p.id) : [m.id])) } : r;
}
/* Si un amigo te había dado de más y ahora le falta algo de ese mismo gasto (subiste su parte, o quitaste otro pago), lo que sobraba lo cubre y deja de ser ingreso (4.4) */
function conSobraUsada(l: Libro, cambios: Cambio[], gastos: string[]): Cambio[] {
  const todos = [...cambios];
  for (const id of gastos) for (const p of l.movimientos[id]?.reparte ?? []) {
    const n = aplicar(l, todos), x = porCobrar(n, p.id).find(y => y.id === id); let falta = x ? x.monto - x.cubierto : 0;
    for (const { pago } of x?.por ?? []) {
      const c = n.movimientos[pago]!, va = Math.min(falta, c.sobra ?? 0); if (va <= 0) continue; falta -= va;
      const { sobra, categoria, extra, ...solo } = c, cubre = c.cubre!.map(y => (y.id === id ? { ...y, monto: y.monto + va } : y));
      todos.push({ t: "movimientos", v: limpio(sobra! > va ? { ...c, cubre, sobra: sobra! - va } : { ...solo, cubre }) });
    }
  }
  return todos;
}
const sinCierre = ({ cerrada: _, ...c }: Cuenta): Cuenta => c;
/* Si un cambio le devuelve saldo a una cuenta cerrada, se reabre: su dinero nunca queda escondido */
function conReapertura(l: Libro, cambios: Cambio[]): Cambio[] {
  const n = aplicar(l, cambios), s = saldos(n);
  return [...cambios, ...anotadas(n).filter(c => c.cerrada && s[c.id]).map((c): Cambio => ({ t: "cuentas", v: sinCierre(c) }))];
}

/* Al corregir se sigue ofreciendo lo que ya tenía el movimiento: una cuenta cerrada, o el débito que le quitaste a la cuenta */
export const conSuyas = (l: Libro, m: Movimiento): Libro => aplicar(l, tocadas(m).flatMap((id): Cambio[] => { const c = l.cuentas[id]; return c && (c.cerrada || (m.debito && id === m.cuenta && !c.debito)) ? [{ t: "cuentas", v: { ...sinCierre(c), ...(m.debito && id === m.cuenta && { debito: true }) } }] : []; }));

/* ---- Corregir un gasto compartido que ya te pagaron (9.5) ---- */
/* Lo que cada amigo te pagó de este gasto y ya no le toca. Sin nada de más, no hay que preguntar */
/* pagado: todo lo que te dio en esos pagos, también lo que ya contaba como ingreso */
export type DeMas = { amigo: string; pagado: Centavos; parte: Centavos };
export function deMas(l: Libro, m: Movimiento): DeMas[] {
  const a = l.movimientos[m.id]; if (!a || a.borrado || a.clase !== "gasto") return [];
  return (a.reparte ?? []).flatMap(p => { const pagos = yaCobrado(l, m.id).filter(x => x.amigo === p.id), cubierto = sumar(pagos), parte = m.clase === "gasto" ? m.reparte?.find(x => x.id === p.id)?.monto ?? 0 : 0; return cubierto > parte ? [{ amigo: p.id, pagado: pagos.reduce((s, x) => s + x.monto + x.mas, 0), parte }] : []; });
}
/* real: "Sí me dio $20", y lo que sobra es un ingreso en esa categoría. Si no, el pago se corrige */
export function ajustarCobros(l: Libro, m: Movimiento, ahora: number, real: boolean, categoria?: string): Cambio[] {
  const queda = new Map(deMas(l, m).map(x => [x.amigo, x.parte])), mas = new Map(yaCobrado(l, m.id).map(x => [x.pago, x.mas]));
  return vivos(l).flatMap((c): Cambio[] => {
    const p = c.cubre?.find(x => x.id === m.id); if (c.clase !== "cobro" || !p || !queda.has(c.amigo!)) return [];
    const va = Math.min(p.monto, queda.get(c.amigo!)!), de = p.monto - va; queda.set(c.amigo!, queda.get(c.amigo!)! - va);
    const suya = real ? 0 : mas.get(c.id) ?? 0;
    return de || suya ? [quitarDeCobro(c, m.id, de, ahora, real ? { sobra: categoria! } : {}, suya)] : [];
  });
}
/* Si todos esos pagos ya tenían algo de más, su categoría ya está elegida: no se vuelve a preguntar */
export function categoriaDeMas(l: Libro, m: Movimiento): string[] {
  const c = ajustarCobros(l, m, 0, true, "").map(x => (x.v as Movimiento).categoria); return c.every(Boolean) ? [...new Set(c as string[])] : [];
}
/* Le quita a un pago lo que cubría de algo. Ese dinero nunca entró, quedó como ingreso o ahora se lo debes */
function quitarDeCobro(c: Movimiento, id: string, de: Centavos, ahora: number, a: { sobra?: string; deuda?: string }, mas: Centavos = 0): Cambio {
  const cubre = (c.cubre ?? []).map(x => (x.id === id ? { ...x, monto: x.monto - de } : x)).filter(x => x.monto > 0);
  if (a.sobra) { const categoria = c.sobra ? c.categoria! : a.sobra; return { t: "movimientos", v: limpio({ ...c, cubre, sobra: (c.sobra ?? 0) + de, categoria, extra: c.sobra ? !!c.extra : extraAlInicio(categoria) }) }; }
  const { sobra: _, categoria: __, extra: ___, ...solo } = c, r = mas ? solo : c, todo = de + mas; // lo que sobraba sigue la misma suerte
  if (a.deuda) return { t: "movimientos", v: { ...r, cubre: [...cubre, { id: a.deuda, monto: todo }] } };
  return { t: "movimientos", v: c.monto > todo ? limpio({ ...r, cubre, monto: c.monto - todo }) : { ...c, borrado: ahora } };
}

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
/* Un gasto compartido que tus amigos ya te pagaron: hay que preguntar si ese dinero entró de verdad */
/* mas: lo que ese pago traía de sobra. Si solo cubría este gasto, corre su misma suerte (4.4) */
export type CobroDe = PagoDe & { amigo: string; mas: Centavos };
export function yaCobrado(l: Libro, id: string): CobroDe[] {
  const m = l.movimientos[id]; if (!m || m.clase !== "gasto") return [];
  return (m.reparte ?? []).flatMap(p => (porCobrar(l, p.id).find(x => x.id === id)?.por ?? []).map(x => { const c = l.movimientos[x.pago]!; return { ...x, amigo: p.id, mas: c.cubre!.every(y => y.id === id) ? c.sobra ?? 0 : 0 }; }));
}
/* Bajar una deuda por debajo de lo que ya abonaste se bloquea (9.5). Pasa al borrar o bajar el pago de donde nació */
export const deudaAbonada = (l: Libro, m: Movimiento): Deuda | undefined => (m.clase === "cobro" ? (m.cubre ?? []).flatMap(x => { const d = l.deudas[x.id]; return d && !d.borrado && d.total - x.monto < abonado(d.id, vivos(l)) ? [d] : []; })[0] : undefined);
/* corregir: "No salieron de mi cuenta", y los pagos bajan. Si no, lo pagado queda a favor en la tarjeta */
export function borrar(l: Libro, id: string, ahora: number, corregir = false, entraron = false): Cambio[] {
  const m = l.movimientos[id]; if (!m || m.borrado || deudaAbonada(l, m)) return [];
  const pagos = corregir ? yaPagado(l, id) : [], v: Movimiento = { ...m, borrado: ahora };
  delete v.corrige; if (pagos.length) v.corrige = pagos;
  /* Una parte de un gasto fijo o de un sueldo: lo que falta vuelve a quedar por confirmar (9.7) */
  const abre = m.plantilla ? Object.values(l.movimientos).filter(x => !x.borrado && x.id !== id && x.plantilla === m.plantilla && x.mes === m.mes && x.cierra).map(({ cierra: _, ...x }): Cambio => ({ t: "movimientos", v: x })) : [];
  /* Gasto compartido ya pagado: "No" quita ese pago. "Sí: ahora le debo" lo deja, y nace una deuda con cada amigo (9.6) */
  const cobros = yaCobrado(l, id), porAmigo = new Map<string, Deuda>(); let orden = siguienteOrden(l.deudas);
  if (entraron) for (const c of cobros) { const f = l.movimientos[c.pago]!.fecha, x = porAmigo.get(c.amigo); porAmigo.set(c.amigo, x ? { ...x, total: x.total + c.monto + c.mas, desde: f > x.desde ? f : x.desde } : { id: `${id}-${c.amigo}`.slice(0, 80), nombre: nombreDe(l, m), origen: "prestado", total: c.monto + c.mas, desde: f, amigo: c.amigo, viene: id, orden: orden++ }); }
  /* Al borrar el pago de donde nació una deuda, la deuda se va con él */
  const nacidas = m.clase === "cobro" ? (m.cubre ?? []).flatMap((x): Cambio[] => { const d = l.deudas[x.id]; return d && !d.borrado ? [{ t: "deudas", v: d.total > x.monto ? { ...d, total: d.total - x.monto } : { ...d, borrado: ahora } }] : []; }) : [];
  return conReapertura(l, conSobraUsada(l, [{ t: "movimientos", v }, ...abre, ...nacidas, ...[...porAmigo.values()].map((d): Cambio => ({ t: "deudas", v: d })), ...cobros.map(c => quitarDeCobro(l.movimientos[c.pago]!, id, c.monto, ahora, entraron ? { deuda: porAmigo.get(c.amigo)!.id } : {}, c.mas)), ...pagos.map(({ pago, monto }): Cambio => {
    const p = l.movimientos[pago]!, queda = p.monto - monto;
    return { t: "movimientos", v: queda > 0 ? { ...p, monto: queda } : { ...p, borrado: ahora } };
  })], m.clase === "cobro" ? (m.cubre ?? []).map(x => x.id) : []));
}
/* "Deshacer": vuelve a poner las filas como estaban */
export const comoEstaban = (l: Libro, cambios: Cambio[]): Cambio[] => cambios.flatMap(c => { const v = l[c.t][c.v.id]; return [{ t: c.t, v: v ?? { ...c.v, borrado: 1 } } as Cambio]; }); // lo que nació con el cambio se quita

/* Una cuenta o una categoría solo se borra si no tiene movimientos (8.6 y 9.11) */
export const cuentaConMovimientos = (l: Libro, id: string) => Object.values(l.movimientos).some(m => !m.borrado && tocadas(m).includes(id));
export const categoriaEnUso = (l: Libro, id: string) => Object.values(l.movimientos).some(m => !m.borrado && m.categoria === id) || Object.values(l.plantillas).some(p => !p.borrado && p.categoria === id) || Object.values(l.deudas).some(d => !d.borrado && d.categoria === id);
/* Un amigo solo se borra si no hay nada entre ustedes (9.11) */
export const amigoEnUso = (l: Libro, id: string) => Object.values(l.movimientos).some(m => !m.borrado && (m.amigo === id || m.reparte?.some(p => p.id === id))) || Object.values(l.deudas).some(d => !d.borrado && d.amigo === id);
export const nombreRepetido = (r: Record<string, { id: string; nombre: string; borrado?: number }>, nombre: string, yo?: string) => Object.values(r).some(x => !x.borrado && x.id !== yo && x.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
