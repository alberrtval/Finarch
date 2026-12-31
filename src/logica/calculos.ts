/* Todo lo que la app calcula a partir del libro. Sin pantallas ni navegador */
import type { Centavos } from "./dinero.ts";
import { diaDe, diaEn, diasDelMes, diasEntre, mesDe, sumarMes } from "./fechas.ts";
import type { Fecha, Mes } from "./fechas.ts";
import { propias, activas, amigosDe, anotadas, categoriaDe, deudasDe, esCredito, nombreCategoria, plantillasDe, vivos } from "./libro.ts";
import type { Libro, Movimiento, Parte, Plantilla } from "./libro.ts";

/* Qué cuentas toca un movimiento y cuánto cambia el dinero en cada una */
export function efectos(m: Movimiento): [cuenta: string, cambio: Centavos][] {
  if (m.incluido) return []; // ya estaba en tu saldo inicial (1.2)
  if (m.clase === "ingreso" || m.clase === "ajuste" || m.clase === "cobro") return [[m.cuenta, m.monto]];
  if (m.clase === "gasto" || m.clase === "abono") return [[m.cuenta, -m.monto]];
  return [[m.cuenta, -m.monto - (m.comision ?? 0)], [m.destino!, m.monto]];
}
/* Saldo de cada cuenta. En una tarjeta de crédito, negativo es lo que debes y positivo es saldo a tu favor (1.11) */
export function saldos(l: Libro, movs = vivos(l)): Record<string, Centavos> {
  const s: Record<string, Centavos> = {};
  for (const c of anotadas(l)) s[c.id] = esCredito(c) ? -c.inicial! : c.inicial!;
  for (const m of movs) for (const [c, v] of efectos(m)) if (c in s) s[c] = s[c]! + v;
  return s;
}
/* Saldo de una cuenta contando solo algunos movimientos: los de un día y antes, o los que ya estaban al cuadrar */
export const saldoAl = (l: Libro, id: string, fecha: Fecha, movs = vivos(l)): Centavos => saldos(l, movs.filter(m => m.fecha <= fecha))[id] ?? 0;
export function saldoEnCuadre(l: Libro, id: string): Centavos | null {
  const q = l.cuentas[id]?.cuadre; if (!q) return null;
  return saldos(l, vivos(l).filter(m => m.fecha < q.fecha || (m.fecha === q.fecha && m.creado <= q.cuando)))[id] ?? 0;
}

/* ---- Por pagar (1.10): qué cubrió cada pago ---- */
export type PorPagar = { id: string; nombre: string; fecha: Fecha; monto: Centavos; cubierto: Centavos; por: { pago: string; monto: Centavos }[] };
export const YA_DEBIAS = "Lo que ya debías al empezar";
export function porPagar(l: Libro, tarjeta: string, movs = vivos(l)): PorPagar[] {
  const c = l.cuentas[tarjeta]; if (!c) return [];
  const lista: PorPagar[] = [];
  if (c.inicial) lista.push({ id: "inicial", nombre: YA_DEBIAS, fecha: c.desde, monto: c.inicial, cubierto: 0, por: [] });
  for (const m of movs) if (m.cuenta === tarjeta && !m.incluido && (m.clase === "gasto" || (m.clase === "ajuste" && m.monto < 0))) lista.push({ id: m.id, nombre: nombreDe(l, m), fecha: m.fecha, monto: Math.abs(m.monto), cubierto: 0, por: [] });
  const poner = (x: PorPagar | undefined, p: Movimiento, tope: Centavos) => { const v = x ? Math.min(tope, x.monto - x.cubierto) : 0; if (v <= 0) return 0; x!.cubierto += v; x!.por.push({ pago: p.id, monto: v }); return v; };
  /* Primero, lo que cada pago cubrió el día que lo hiciste. Eso ya no cambia, aunque después anotes algo más viejo */
  const sobras = new Map<string, Centavos>();
  for (const p of movs) if (p.clase === "pago" && p.destino === tarjeta) { let queda = p.monto; for (const c of p.cubre ?? []) queda -= poner(lista.find(x => x.id === c.id), p, Math.min(queda, c.monto)); sobras.set(p.id, queda); }
  for (const p of movs) {
    if (!((p.clase === "pago" && p.destino === tarjeta) || ((p.clase === "ingreso" || (p.clase === "ajuste" && p.monto > 0)) && p.cuenta === tarjeta))) continue;
    /* Lo que sobra cubre lo demás, de lo más antiguo a lo más nuevo */
    let queda = sobras.get(p.id) ?? p.monto;
    for (const x of lista) queda -= poner(x, p, queda);
  }
  return lista;
}
/* Qué cubre un pago nuevo: primero lo que marcaste y después lo más antiguo */
export function reparto(l: Libro, tarjeta: string, monto: Centavos, marcadas: string[] = [], movs = vivos(l)): Parte[] {
  return cubrir(porPagar(l, tarjeta, movs), monto, marcadas);
}
function cubrir(lista: PorPagar[], monto: Centavos, marcadas: string[]): Parte[] {
  const debe = lista.filter(x => x.cubierto < x.monto), partes: Parte[] = []; let queda = monto;
  for (const x of [...debe.filter(x => marcadas.includes(x.id)), ...debe.filter(x => !marcadas.includes(x.id))]) { const v = Math.min(queda, x.monto - x.cubierto); if (v > 0) { partes.push({ id: x.id, monto: v }); queda -= v; } }
  return partes;
}

/* ---- Gasto compartido y "Te deben" (4.8 a 4.11) ---- */
const suma = (a: Parte[] = []) => a.reduce((s, x) => s + x.monto, 0);
export const miParte = (m: Movimiento): Centavos => m.monto - suma(m.reparte);
/* Lo que un movimiento cuenta como gasto o como ingreso del mes. De un gasto compartido, solo tu parte */
export const gastoDe = (m: Movimiento): Centavos => (m.incluido ? 0 : m.clase === "gasto" ? miParte(m) : m.clase === "abono" && m.categoria ? m.monto : 0);
export const ingresoDe = (m: Movimiento): Centavos => (m.incluido ? 0 : m.clase === "ingreso" ? m.monto : m.clase === "cobro" ? m.sobra ?? 0 : 0);
/* Lo que cada amigo te debe, de lo más antiguo a lo más nuevo, y qué pago cubrió cada cosa */
export function porCobrar(l: Libro, amigo: string, movs = vivos(l)): PorPagar[] {
  const lista: PorPagar[] = movs.flatMap(m => { const x = m.clase === "gasto" ? m.reparte?.find(p => p.id === amigo) : undefined; return x ? [{ id: m.id, nombre: nombreDe(l, m), fecha: m.fecha, monto: x.monto, cubierto: 0, por: [] }] : []; });
  for (const p of movs) if (p.clase === "cobro" && p.amigo === amigo) for (const c of p.cubre ?? []) { const x = lista.find(y => y.id === c.id); if (x) { x.cubierto += c.monto; x.por.push({ pago: p.id, monto: c.monto }); } }
  return lista;
}
export const faltaDe = (lista: PorPagar[]) => lista.reduce((s, x) => s + Math.max(0, x.monto - x.cubierto), 0);
/* "Me pagó": primero lo que marcaste y después lo más antiguo (4.11) */
export function repartoCobro(l: Libro, amigo: string, monto: Centavos, marcadas: string[] = [], movs = vivos(l)): Parte[] { return cubrir(porCobrar(l, amigo, movs), monto, marcadas); }
/* Al corregir un pago solo se mueve la diferencia: lo que ya cubría se queda (9.8). Si baja, primero sale de lo que sobraba y después de lo último que cubrió */
export function repartoEditado(l: Libro, e: Movimiento, monto: Centavos): { cubre: Parte[]; sobra: Centavos } {
  const cubre = (e.cubre ?? []).map(p => ({ ...p })); let sobra = e.sobra ?? 0, dif = monto - e.monto;
  if (dif > 0) {
    for (const p of repartoCobro(l, e.amigo!, dif)) { const x = cubre.find(y => y.id === p.id); if (x) x.monto += p.monto; else cubre.push(p); dif -= p.monto; }
    return { cubre, sobra: sobra + dif };
  }
  let quita = -dif; const s = Math.min(sobra, quita); sobra -= s; quita -= s;
  for (const p of [...cubre].reverse()) if (!l.deudas[p.id]) { const q = Math.min(p.monto, quita); p.monto -= q; quita -= q; }
  return { cubre: cubre.filter(p => p.monto > 0), sobra };
}
/* "Recibido en" recuerda tu última elección (4.9) */
export function ultimoCobro(l: Libro): string { const c = vivos(l).filter(m => m.clase === "cobro").sort((a, b) => b.creado - a.creado)[0]?.cuenta; return c && propiasDe(l).some(x => x.id === c) ? c : ""; }
/* Partes iguales: los centavos que sobran van a tu parte (4.10) */
export const partesIguales = (total: Centavos, amigos: string[]): Parte[] => amigos.map(id => ({ id, monto: Math.floor(total / (amigos.length + 1)) }));

/* ---- Deudas (3.1): lo que falta, después de tus abonos ---- */
export const abonado = (deuda: string, movs: Movimiento[]) => movs.reduce((s, m) => s + (m.clase === "abono" && m.deuda === deuda ? m.monto : 0), 0);
export const faltaDeuda = (l: Libro, deuda: string, movs = vivos(l)): Centavos => (l.deudas[deuda]?.total ?? 0) - abonado(deuda, movs);

/* ---- Nombres para leer de un vistazo (0.3) ---- */
export function nombreDe(l: Libro, m: Movimiento): string {
  if (m.nota) return m.nota;
  if (m.plantilla) return l.plantillas[m.plantilla]?.nombre ?? nombreCategoria(l, m.categoria);
  if (m.clase === "transferencia") return "Transferencia";
  if (m.clase === "pago") return "Pago de tarjeta";
  if (m.clase === "ajuste") return "Ajuste de saldo";
  if (m.clase === "cobro") return "Te pagó " + (l.amigos[m.amigo ?? ""]?.nombre ?? "un amigo");
  if (m.clase === "abono") return "Abono: " + (l.deudas[m.deuda ?? ""]?.nombre ?? "deuda");
  return nombreCategoria(l, m.categoria);
}
export function recorrido(l: Libro, m: Movimiento): string {
  const c = (m.debito ? "Débito " : "") + (l.cuentas[m.cuenta]?.nombre ?? ""), d = m.destino ? l.cuentas[m.destino]?.nombre ?? "" : nombreCategoria(l, m.categoria);
  if (m.clase === "ajuste") return c;
  if (m.clase === "cobro") return `${l.amigos[m.amigo ?? ""]?.nombre ?? ""} a ${c}`;
  if (m.clase === "abono") return `${c} a ${l.deudas[m.deuda ?? ""]?.nombre ?? ""}`;
  return m.clase === "ingreso" ? `${d} a ${c}` : `${c} a ${d}`;
}

/* ---- El mes (7.2) ---- */
export type LineaGasto = { categoria: string; monto: Centavos; fecha: Fecha; extra: boolean };
function lineas(movs: Movimiento[], mes: Mes) {
  const gastos: LineaGasto[] = [], ingresos: LineaGasto[] = [];
  for (const m of movs) {
    if (mesDe(m.fecha) !== mes) continue;
    const g = gastoDe(m), i = ingresoDe(m);
    if (g) gastos.push({ categoria: m.categoria!, monto: g, fecha: m.fecha, extra: !!m.extra });
    if (i) ingresos.push({ categoria: m.categoria!, monto: i, fecha: m.fecha, extra: !!m.extra });
    if (m.comision) gastos.push({ categoria: "comisiones", monto: m.comision, fecha: m.fecha, extra: false }); // 2.14
  }
  return { gastos, ingresos };
}
const sumar = (a: LineaGasto[]) => a.reduce((s, x) => s + x.monto, 0);
export type ResumenMes = {
  mes: Mes; dias: number; ultimo: number; incompleto: boolean;
  ingresos: Centavos; gastos: Centavos; ahorro: Centavos; ingresosExtra: Centavos; gastosExtra: Centavos; ajustes: Centavos; resultado: Centavos;
  porDia: Centavos[]; categorias: { id: string; nombre: string; gastado: Centavos }[];
};
export function resumenMes(l: Libro, mes: Mes, hoy: Fecha, movs = vivos(l)): ResumenMes {
  const { gastos, ingresos } = lineas(movs, mes), normales = gastos.filter(g => !g.extra), dias = diasDelMes(mes);
  const ultimo = mes === mesDe(hoy) ? diaDe(hoy) : dias, porDia = Array<number>(ultimo).fill(0), porCat = new Map<string, number>();
  for (const g of normales) { const i = Math.min(ultimo, diaDe(g.fecha)) - 1; porDia[i] = porDia[i]! + g.monto; porCat.set(g.categoria, (porCat.get(g.categoria) ?? 0) + g.monto); }
  const gn = sumar(normales), ge = sumar(gastos) - gn, iN = sumar(ingresos.filter(x => !x.extra)), ie = sumar(ingresos) - iN;
  const ajustes = movs.filter(m => m.clase === "ajuste" && mesDe(m.fecha) === mes).reduce((s, m) => s + m.monto, 0), inicio = l.perfil["perfil"]?.inicio;
  return {
    mes, dias, ultimo, incompleto: !!inicio && mesDe(inicio) === mes && diaDe(inicio) > 1,
    ingresos: iN, gastos: gn, ahorro: iN - gn, ingresosExtra: ie, gastosExtra: ge, ajustes, resultado: iN - gn + ie - ge + ajustes, porDia,
    categorias: [...porCat].map(([id, gastado]) => ({ id, nombre: categoriaDe(l, id)?.nombre ?? "Sin categoría", gastado })).sort((a, b) => b.gastado - a.gastado),
  };
}

/* ---- Sueldo y gastos fijos (2.2, 2.3 y 2.10) ---- */
export type Pendiente = { id: string; plantilla: Plantilla; mes: Mes; fecha: Fecha; resta: Centavos; dias: number };
export const idPendiente = (plantilla: string, mes: Mes) => `${plantilla}:${mes}`;
/* Lo que cada plantilla tiene sin resolver, hasta el mes que viene */
export function pendientes(l: Libro, hoy: Fecha, movs = vivos(l)): Pendiente[] {
  const pagado = new Map<string, { suma: Centavos; cierra: boolean }>(), lista: Pendiente[] = [], fin = sumarMes(mesDe(hoy), 1);
  for (const m of movs) if (m.plantilla && m.mes) { const k = idPendiente(m.plantilla, m.mes), x = pagado.get(k) ?? { suma: 0, cierra: false }; pagado.set(k, { suma: x.suma + m.monto, cierra: x.cierra || !!m.cierra }); }
  for (const p of plantillasDe(l)) for (let mes = p.desdeMes; mes <= fin && (!p.hastaMes || mes <= p.hastaMes); mes = sumarMes(mes, 1)) {
    const id = idPendiente(p.id, mes), x = pagado.get(id), salto = l.saltos[id];
    if ((salto && !salto.borrado) || x?.cierra || (x && x.suma >= p.monto)) continue;
    const fecha = diaEn(mes, p.dia);
    lista.push({ id, plantilla: p, mes, fecha, resta: p.monto - (x?.suma ?? 0), dias: diasEntre(hoy, fecha) });
  }
  return lista.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
}
/* Cuándo sale en "Avisos" (10.1): un gasto fijo, 3 días antes; un sueldo, el día que tocaba */
export const yaAvisa = (p: Pendiente) => p.dias <= (p.plantilla.clase === "fijo" ? 3 : 0);
/* La última forma de pago de esa plantilla (2.2) */
export function ultimaForma(l: Libro, plantilla: string): { cuenta: string; debito: boolean } | null {
  const m = vivos(l).filter(x => x.plantilla === plantilla).sort((a, b) => b.creado - a.creado)[0];
  return m ? { cuenta: m.cuenta, debito: !!m.debito } : null;
}
export type AvisoTarjeta = { cuenta: string; nombre: string; dias: number; debe: Centavos };
export function avisosTarjeta(l: Libro, hoy: Fecha, s: Record<string, Centavos>): AvisoTarjeta[] {
  const antesDe = (f: Fecha, dia: number) => { const x = diaEn(mesDe(f), dia); return x < f ? x : diaEn(sumarMes(mesDe(f), -1), dia); };
  return activas(l).filter(c => esCredito(c) && c.pago && (s[c.id] ?? 0) < 0).flatMap(c => {
    /* Si la última fecha de pago ya pasó y queda algo de ese corte, sigue en "Avisos" hasta que lo pagues (10.3).
       Lo que compraste después del corte no vence todavía */
    const vencio = antesDe(hoy, c.pago!);
    if (vencio >= c.desde) {
      const corte = c.corte ? antesDe(vencio, c.corte) : vencio, dia = corte < c.desde ? c.desde : corte, movs = vivos(l);
      const pagado = movs.filter(m => m.fecha > dia).reduce((t, m) => t + (m.clase === "gasto" ? 0 : efectos(m).filter(x => x[0] === c.id && x[1] > 0).reduce((u, x) => u + x[1], 0)), 0), resta = -saldoAl(l, c.id, dia, movs) - pagado;
      if (resta > 0) return [{ cuenta: c.id, nombre: c.nombre, dias: diasEntre(hoy, vencio), debe: Math.min(resta, -s[c.id]!) }];
    }
    const este = diaEn(mesDe(hoy), c.pago!), f = este >= hoy ? este : diaEn(sumarMes(mesDe(hoy), 1), c.pago!), dias = diasEntre(hoy, f);
    return dias <= 3 ? [{ cuenta: c.id, nombre: c.nombre, dias, debe: -s[c.id]! }] : [];
  });
}

/* ---- Todo lo que usan las pantallas, calculado de una vez ---- */
export type Resumen = {
  hoy: Fecha; movs: Movimiento[]; saldo: Record<string, Centavos>;
  debes: Centavos; teDeben: Centavos; // "Aparte" (1.14): no cambian el total neto
  tienes: Centavos; debe: Centavos; total: Centavos; mes: ResumenMes; pendientes: Pendiente[]; avisosTarjeta: AvisoTarjeta[];
};
export function resumir(l: Libro, hoy: Fecha): Resumen {
  const movs = vivos(l), saldo = saldos(l, movs);
  let tienes = 0, debe = 0;
  for (const c of anotadas(l)) { const v = saldo[c.id] ?? 0; if (esCredito(c) && v < 0) debe -= v; else tienes += v; }
  const debes = deudasDe(l).reduce((s, d) => s + Math.max(0, faltaDeuda(l, d.id, movs)), 0), teDeben = amigosDe(l).reduce((s, a) => s + faltaDe(porCobrar(l, a.id, movs)), 0);
  return { hoy, movs, saldo, debes, teDeben, tienes, debe, total: tienes - debe, mes: resumenMes(l, mesDe(hoy), hoy, movs), pendientes: pendientes(l, hoy, movs), avisosTarjeta: avisosTarjeta(l, hoy, saldo) };
}
/* Saldo de una cuenta al terminar cada día de este mes, para su línea */
export function historial(l: Libro, id: string, hoy: Fecha, movs = vivos(l)): Centavos[] {
  const c = l.cuentas[id]; if (!c || c.inicial === null) return [];
  const mes = mesDe(hoy), salida: Centavos[] = [], primero = mesDe(c.desde) === mes ? diaDe(c.desde) : 1;
  let s = esCredito(c) ? -c.inicial : c.inicial, i = 0;
  for (let d = primero; d <= diaDe(hoy); d++) {
    const f = diaEn(mes, d);
    for (; i < movs.length && movs[i]!.fecha <= f; i++) for (const [cta, v] of efectos(movs[i]!)) if (cta === id) s += v;
    salida.push(s);
  }
  return salida;
}

/* "Pagado con" (1.9): tus cuentas, su tarjeta de débito si tienen, el efectivo y las tarjetas de crédito.
   El débito no tiene saldo propio: sale de su cuenta (1.4) */
/* Tus cuentas y el efectivo, para recibir o abonar. "suya": al corregir, la que ya tenía aunque esté cerrada */
export const propiasDe = (l: Libro, suya?: string) => [...propias(l), ...(suya && l.cuentas[suya]?.cerrada ? [l.cuentas[suya]!] : [])].map(c => ({ id: c.id, nombre: c.nombre }));
/* La forma guardada puede ya no estar: le quitaste el débito a la cuenta, o es una transferencia. Entonces vale otra de la MISMA cuenta, nunca una distinta */
export const buscarForma = (lista: Forma[], id: string): Forma | undefined => lista.find(f => f.id === id) ?? lista.find(f => f.cuenta === id.split("+")[0]);
export type Forma = { id: string; cuenta: string; debito: boolean; nombre: string; corto: string; pie?: string };
export function formas(l: Libro, credito = true): Forma[] {
  const lista = activas(l).filter(c => credito || !esCredito(c));
  return lista.flatMap((c): Forma[] => [
    { id: c.id, cuenta: c.id, debito: false, nombre: c.nombre, corto: c.nombre, ...(esCredito(c) && { pie: "Pasa a “Por pagar”" }) },
    ...(credito && c.debito ? [{ id: c.id + "+debito", cuenta: c.id, debito: true, nombre: "Tarjeta de débito", corto: "Débito " + c.nombre, pie: "Sale de " + c.nombre }] : []),
  ]);
}
