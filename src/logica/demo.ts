/* Datos inventados: solo existen en el modo de pruebas (/?pruebas), en un depósito aparte del tuyo */
import type { Centavos } from "./dinero.ts";
import { diaEn, mesDe, sumarMes } from "./fechas.ts";
import type { Fecha } from "./fechas.ts";
import { efectos } from "./calculos.ts";
import { categoriasElegidas } from "./libro.ts";
import type { Cambio, Cuenta, Movimiento } from "./libro.ts";

const HOY: Record<string, Centavos> = { corriente: 65000, ahorro: 40000, efectivo: 4000, tarjeta: -10000 };
type Fila = [mes: 0 | 1, dia: number, clase: Movimiento["clase"], monto: number, cuenta: string, a: string, nota?: string, extra?: boolean];
const FILAS: Fila[] = [
  [0, 3, "gasto", 110, "corriente", "casa", "Alquiler"], [0, 9, "gasto", 42, "corriente", "comida", "Supermercado"], [0, 15, "ingreso", 500, "corriente", "salario", "Sueldo"], [0, 21, "gasto", 25, "efectivo", "salud", "Farmacia"],
  [1, 1, "gasto", 40, "corriente", "comida", "Supermercado"], [1, 5, "gasto", 25, "tarjeta", "salud", "Medicinas"], [1, 8, "gasto", 110, "corriente", "casa", "Alquiler"], [1, 10, "ingreso", 40, "efectivo", "recibidos", "Regalo", true], [1, 11, "gasto", 30, "tarjeta", "comida", "Cena"],
  [1, 12, "transferencia", 100, "corriente", "ahorro"], [1, 13, "gasto", 7, "efectivo", "transporte", "Taxi"], [1, 15, "ingreso", 500, "corriente", "salario", "Sueldo"], [1, 16, "gasto", 45, "corriente", "transporte", "Gasolina"], [1, 17, "gasto", 16, "corriente", "comida", "Supermercado"], [1, 18, "gasto", 45, "tarjeta", "otros", "Mochila"], [1, 18, "gasto", 4, "efectivo", "comida", "Pan"],
];
export function demo(hoy: Fecha): Cambio[] {
  const antes = sumarMes(mesDe(hoy), -1), inicio = antes + "-01";
  const movs = FILAS.map(([m, dia, clase, monto, cuenta, a, nota, extra], i): Movimiento => ({ id: "demo-" + i, clase, fecha: diaEn(m ? mesDe(hoy) : antes, dia), creado: i, monto: monto * 100, cuenta, ...(clase === "transferencia" ? { destino: a } : { categoria: a }), ...(nota && { nota }), ...(extra && { extra }) })).filter(m => m.fecha <= hoy);
  const cuentas = ([["efectivo", "Efectivo", "efectivo"], ["corriente", "Corriente", "corriente"], ["ahorro", "Ahorro 1", "ahorro"], ["tarjeta", "Tarjeta de crédito 1", "credito"]] as const).map(([id, nombre, tipo], i): Cuenta => {
    const movido = movs.flatMap(efectos).filter(x => x[0] === id).reduce((s, x) => s + x[1], 0), base = HOY[id]! - movido;
    return { id, nombre, tipo, inicial: tipo === "credito" ? Math.max(0, -base) : base, desde: inicio, orden: i + 1, ...(id === "corriente" && { debito: true }), ...(tipo === "credito" && { corte: 1, pago: 25 }) };
  });
  return [
    { t: "perfil", v: { id: "perfil", inicio, paso: 6, listo: true, visto: hoy } },
    ...cuentas.map((v): Cambio => ({ t: "cuentas", v })), ...categoriasElegidas(["comida", "casa", "recibos", "transporte", "salud", "entretenimiento", "ropa", "regalos"]), ...movs.map((v): Cambio => ({ t: "movimientos", v })),
    { t: "plantillas", v: { id: "demo-sueldo", clase: "sueldo", nombre: "Sueldo", monto: 50000, dia: 30, desdeMes: mesDe(hoy), categoria: "salario", orden: 1 } },
    { t: "plantillas", v: { id: "demo-internet", clase: "fijo", nombre: "Internet", monto: 3500, dia: 20, desdeMes: mesDe(hoy), categoria: "recibos", orden: 2 } },
  ];
}
