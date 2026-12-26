/* Cuentas y cálculos. Aquí no hay pantallas ni navegador: solo datos que entran y datos que salen */
import type { Centavos } from "./dinero.ts";

export type TipoCuenta = "cuenta" | "efectivo" | "credito";
export type Cuenta = { id: string; nombre: string; corto: string; tipo: TipoCuenta; tono: "1" | "2" | "3" | "deuda" };
export type Movimiento = { id: string; dia: string; nombre: string; valor: Centavos; pagada?: boolean };
export type Categoria = { id: string; nombre: string; gastado: Centavos };
export type Datos = {
  mes: string;
  hoy: number;
  dias: number;
  presupuesto: Centavos;
  cuentas: Cuenta[];
  /* En la tarjeta de crédito, el saldo es lo que debes */
  saldos: Record<string, Centavos>;
  movimientos: Record<string, Movimiento[]>;
  historial: Record<string, Centavos[]>;
  gastoDiario: Centavos[];
  categorias: Categoria[];
};

export const esCredito = (c: Cuenta) => c.tipo === "credito";
export const cuentaDe = (d: Datos, id: string | undefined) => d.cuentas.find(c => c.id === id);
export const saldoDe = (d: Datos, id: string): Centavos => d.saldos[id] ?? 0;
export const propias = (d: Datos) => d.cuentas.filter(c => !esCredito(c));
export const tarjetaDe = (d: Datos) => d.cuentas.find(esCredito);
const sumar = (a: number[]) => a.reduce((x, y) => x + y, 0);

export const deuda = (d: Datos): Centavos => sumar(d.cuentas.filter(esCredito).map(c => saldoDe(d, c.id)));
export const totalNeto = (d: Datos): Centavos => sumar(propias(d).map(c => saldoDe(d, c.id))) - deuda(d);
export const gastado = (d: Datos): Centavos => sumar(d.gastoDiario);
export function acumulado(d: Datos): Centavos[] {
  let s = 0;
  return d.gastoDiario.map(v => (s += v));
}

export type Resultado = { ok: true; datos: Datos } | { ok: false; motivo: "monto" | "alto" | "categoria" | "cuenta" | "saldo" | "nada" };
export type Gasto = { id: string; monto: Centavos; categoria: string; desde: string };

const TOPE: Centavos = 999999;

export function anotarGasto(d: Datos, g: Gasto): Resultado {
  if (!Number.isInteger(g.monto) || g.monto <= 0) return { ok: false, motivo: "monto" };
  if (g.monto > TOPE) return { ok: false, motivo: "alto" };
  const cat = d.categorias.find(c => c.id === g.categoria), cuenta = cuentaDe(d, g.desde);
  if (!cat) return { ok: false, motivo: "categoria" };
  if (!cuenta) return { ok: false, motivo: "cuenta" };
  const credito = esCredito(cuenta), saldo = saldoDe(d, cuenta.id);
  if (!credito && saldo < g.monto) return { ok: false, motivo: "saldo" };
  const mov: Movimiento = { id: g.id, dia: "Hoy", nombre: cat.nombre, valor: -g.monto };
  return {
    ok: true,
    datos: {
      ...d,
      saldos: { ...d.saldos, [cuenta.id]: credito ? saldo + g.monto : saldo - g.monto },
      movimientos: { ...d.movimientos, [cuenta.id]: [mov, ...(d.movimientos[cuenta.id] ?? [])] },
      gastoDiario: d.gastoDiario.map((v, i) => (i === d.gastoDiario.length - 1 ? v + g.monto : v)),
      categorias: d.categorias.map(c => (c.id === cat.id ? { ...c, gastado: c.gastado + g.monto } : c)),
    },
  };
}

/* "Ya pagué": sale dinero de una cuenta y la deuda queda en cero. El total neto no cambia */
export function pagarTarjeta(d: Datos, desde: string, id: string): Resultado {
  const t = tarjetaDe(d), cuenta = cuentaDe(d, desde), monto = deuda(d);
  if (!t || monto <= 0) return { ok: false, motivo: "nada" };
  if (!cuenta || esCredito(cuenta)) return { ok: false, motivo: "cuenta" };
  if (saldoDe(d, desde) < monto) return { ok: false, motivo: "saldo" };
  return {
    ok: true,
    datos: {
      ...d,
      saldos: { ...d.saldos, [desde]: saldoDe(d, desde) - monto, [t.id]: 0 },
      movimientos: {
        ...d.movimientos,
        [desde]: [{ id: id + "-sale", dia: "Hoy", nombre: "Pago de " + t.corto, valor: -monto }, ...(d.movimientos[desde] ?? [])],
        [t.id]: [
          { id: id + "-entra", dia: "Hoy", nombre: "Pago desde " + cuenta.corto, valor: monto },
          ...(d.movimientos[t.id] ?? []).map(m => (m.valor < 0 ? { ...m, pagada: true } : m)),
        ],
      },
    },
  };
}
