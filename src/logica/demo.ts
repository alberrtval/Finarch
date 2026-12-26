/* Datos inventados para probar el esqueleto. Se quitan en la etapa 1: la app empieza vacía */
import type { Datos, Movimiento } from "./finanzas.ts";

const mov = (cuenta: string, filas: [string, string, number][]): Movimiento[] =>
  filas.map(([dia, nombre, v], i) => ({ id: `demo-${cuenta}-${i}`, dia, nombre, valor: v * 100 }));
const c = (a: number[]) => a.map(v => v * 100);

export const demo = (): Datos => ({
  mes: "Abril",
  hoy: 18,
  dias: 30,
  presupuesto: 60000,
  cuentas: [
    { id: "corriente", nombre: "Corriente", corto: "Corriente", tipo: "cuenta", tono: "1" },
    { id: "ahorro", nombre: "Ahorro 1", corto: "Ahorro 1", tipo: "cuenta", tono: "2" },
    { id: "efectivo", nombre: "Efectivo", corto: "Efectivo", tipo: "efectivo", tono: "3" },
    { id: "tarjeta", nombre: "Tarjeta de crédito 1", corto: "Tarjeta 1", tipo: "credito", tono: "deuda" },
  ],
  saldos: { corriente: 65000, ahorro: 40000, efectivo: 4000, tarjeta: 10000 },
  movimientos: {
    corriente: mov("corriente", [["17 abr", "Supermercado", -16], ["16 abr", "Gasolina", -45], ["15 abr", "Sueldo", 500], ["14 abr", "Internet", -36], ["12 abr", "A Ahorro 1", -100], ["8 abr", "Alquiler", -110]]),
    ahorro: mov("ahorro", [["12 abr", "Desde Corriente", 100], ["1 abr", "Saldo inicial", 300]]),
    efectivo: mov("efectivo", [["18 abr", "Pan", -4], ["13 abr", "Taxi", -7], ["10 abr", "Regalo", 40]]),
    tarjeta: mov("tarjeta", [["18 abr", "Mochila", -45], ["11 abr", "Cena", -30], ["5 abr", "Medicinas", -25]]),
  },
  historial: {
    corriente: c([457, 457, 457, 457, 457, 457, 457, 347, 347, 347, 347, 247, 247, 211, 711, 666, 650, 650]),
    ahorro: c([300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 300, 400, 400, 400, 400, 400, 400, 400]),
    efectivo: c([11, 11, 11, 11, 11, 11, 11, 11, 11, 51, 51, 51, 44, 44, 44, 44, 44, 40]),
    tarjeta: c([0, 0, 0, 0, 25, 25, 25, 25, 25, 25, 55, 55, 55, 55, 55, 55, 55, 100]),
  },
  gastoDiario: c([40, 12, 22, 8, 30, 25, 6, 44, 18, 9, 30, 14, 22, 36, 7, 45, 16, 28]),
  categorias: [
    { id: "comida", nombre: "Comida", gastado: 15000 },
    { id: "casa", nombre: "Casa", gastado: 11000 },
    { id: "transporte", nombre: "Transporte", gastado: 7200 },
    { id: "salud", nombre: "Salud", gastado: 4500 },
    { id: "otros", nombre: "Otros", gastado: 3500 },
  ],
});

/* Las mismas cuentas sin nada anotado: sirve para ver los estados vacíos */
export function vacio(): Datos {
  const d = demo();
  return {
    ...d,
    saldos: Object.fromEntries(d.cuentas.map(x => [x.id, 0])),
    movimientos: {},
    historial: {},
    gastoDiario: d.gastoDiario.map(() => 0),
    categorias: d.categorias.map(x => ({ ...x, gastado: 0 })),
  };
}
