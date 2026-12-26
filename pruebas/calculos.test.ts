import { test } from "node:test";
import assert from "node:assert/strict";
import { avisosTarjeta, formas, historial, pendientes, porPagar, resumenMes, resumir, saldos, ultimaForma, yaAvisa } from "../src/logica/calculos.ts";
import { diaEn, esFecha, sumarMes, tituloMes } from "../src/logica/fechas.ts";
import { aplicar } from "../src/logica/libro.ts";
import type { Cambio, Plantilla } from "../src/logica/libro.ts";
import { base, cuenta, hacer, total } from "./ayuda.ts";

const fijo = (x: Partial<Plantilla> = {}): Cambio => ({ t: "plantillas", v: { id: "internet", clase: "fijo", nombre: "Internet", monto: 3500, dia: 5, desdeMes: "2026-04", categoria: "recibos", orden: 1, ...x } });

test("tu primer mes: los mismos números de las reglas", () => {
  let l = aplicar(base(), [fijo(), fijo({ id: "sueldo", clase: "sueldo", nombre: "Sueldo", monto: 90000, dia: 30, categoria: "salario" })]);
  assert.equal(total(l), 97000);
  l = hacer(l, { monto: 800, cuenta: "efectivo", fecha: "2026-04-02" }); assert.equal(total(l), 96200);
  l = hacer(l, { monto: 3500, debito: true, categoria: "recibos", plantilla: "internet", mes: "2026-04", cierra: true, fecha: "2026-04-05" }); assert.equal(total(l), 92700);
  l = hacer(l, { clase: "pago", monto: 12000, destino: "tc", fecha: "2026-04-25" }); assert.equal(total(l), 92700);
  l = hacer(l, { clase: "ingreso", monto: 90000, categoria: "salario", plantilla: "sueldo", mes: "2026-04", cierra: true, fecha: "2026-04-30" }); assert.equal(total(l), 182700);
  const m = resumenMes(l, "2026-04", "2026-05-10");
  assert.deepEqual([m.ingresos, m.gastos, m.ahorro, m.resultado, m.incompleto], [90000, 4300, 85700, 85700, true]);
  assert.deepEqual(saldos(l), { efectivo: 3200, corriente: 139500, ahorro: 40000, tc: 0 });
});
test("lo que ya debías no es gasto, ni al anotarlo ni al pagarlo", () => {
  const l = hacer(base(), { clase: "pago", monto: 12000, destino: "tc" });
  assert.equal(resumenMes(l, "2026-04", "2026-04-20").gastos, 0); assert.deepEqual(porPagar(l, "tc").map(x => [x.nombre, x.cubierto]), [["Lo que ya debías al empezar", 12000]]);
});
function tarjeta() {
  let l = aplicar(base(), [cuenta("tc", "Tarjeta de crédito 1", "credito", 0)]);
  for (const [id, monto, dia] of [["med", 2500, "05"], ["cena", 3000, "11"], ["camisa", 4500, "18"]] as const) l = hacer(l, { id, monto, cuenta: "tc", fecha: "2026-04-" + dia });
  return l;
}
test("un pago sin marcar cubre primero lo más antiguo", () => {
  const l = hacer(tarjeta(), { clase: "pago", monto: 4000, cuenta: "ahorro", destino: "tc", fecha: "2026-04-20" });
  assert.deepEqual(porPagar(l, "tc").map(x => x.monto - x.cubierto), [0, 1500, 4500]); assert.equal(saldos(l).tc, -6000);
});
test("un pago marcado cubre lo que marcaste", () => {
  const l = hacer(tarjeta(), { clase: "pago", monto: 4500, cuenta: "ahorro", destino: "tc", cubre: [{ id: "camisa", monto: 4500 }], fecha: "2026-04-20" });
  assert.deepEqual(porPagar(l, "tc").map(x => x.monto - x.cubierto), [2500, 3000, 0]);
});
test("pagar de más queda a tu favor y cubre la próxima compra", () => {
  let l = hacer(tarjeta(), { clase: "pago", monto: 12000, cuenta: "ahorro", destino: "tc", fecha: "2026-04-20" }); assert.equal(saldos(l).tc, 2000);
  l = hacer(l, { monto: 5000, cuenta: "tc", fecha: "2026-04-21" }); assert.equal(saldos(l).tc, -3000); assert.equal(porPagar(l, "tc").at(-1)!.cubierto, 2000);
});
test("recompensa abonada a la tarjeta: baja la deuda y va aparte", () => {
  const l = hacer(tarjeta(), { clase: "ingreso", monto: 1000, categoria: "recompensas", extra: true, cuenta: "tc" });
  assert.equal(saldos(l).tc, -9000); const m = resumenMes(l, "2026-04", "2026-04-20"); assert.deepEqual([m.ingresos, m.ingresosExtra], [0, 1000]);
});
test("una transferencia no es gasto ni ingreso; su comisión sí es gasto", () => {
  const l = hacer(base(), { clase: "transferencia", monto: 10000, destino: "ahorro", comision: 100 }), m = resumenMes(l, "2026-04", "2026-04-20");
  assert.deepEqual([saldos(l).corriente, saldos(l).ahorro, m.gastos, m.ingresos, m.categorias[0]!.id], [54900, 50000, 100, 0, "comisiones"]);
});
test("lo extraordinario va aparte", () => {
  let l = hacer(base(), { monto: 40000 }); l = hacer(l, { monto: 130000, extra: true });
  const m = resumenMes(l, "2026-04", "2026-04-20"); assert.deepEqual([m.gastos, m.gastosExtra, m.ahorro, m.resultado], [40000, 130000, -40000, -170000]);
  assert.equal(m.porDia.reduce((a, b) => a + b, 0), 40000);
});
test("gasto fijo: avisa 3 días antes, se atrasa, se paga en partes y se salta", () => {
  let l = aplicar(base(), [fijo()]); const abril = (h: string) => pendientes(l, h).filter(p => p.mes === "2026-04");
  assert.equal(yaAvisa(abril("2026-04-01")[0]!), false); assert.equal(yaAvisa(abril("2026-04-02")[0]!), true); assert.equal(abril("2026-04-08")[0]!.dias, -3);
  l = hacer(l, { monto: 1000, plantilla: "internet", mes: "2026-04", categoria: "recibos", cuenta: "efectivo" }); assert.equal(abril("2026-04-20")[0]!.resta, 2500);
  assert.deepEqual(ultimaForma(l, "internet"), { cuenta: "efectivo", debito: false });
  l = hacer(l, { monto: 2500, plantilla: "internet", mes: "2026-04", categoria: "recibos", debito: true }); assert.equal(abril("2026-04-20").length, 0); assert.deepEqual(ultimaForma(l, "internet"), { cuenta: "corriente", debito: true });
  assert.deepEqual(pendientes(l, "2026-05-01").map(p => p.mes), ["2026-05", "2026-06"]);
  l = aplicar(l, [{ t: "saltos", v: { id: "internet:2026-05", plantilla: "internet", mes: "2026-05" } }]); assert.deepEqual(pendientes(l, "2026-05-01").map(p => p.mes), ["2026-06"]);
});
test("pagar tarde cuenta en el mes en que de verdad pagaste", () => {
  let l = aplicar(base(), [fijo()]); l = hacer(l, { monto: 3500, plantilla: "internet", mes: "2026-04", cierra: true, categoria: "recibos", fecha: "2026-05-03" });
  assert.equal(resumenMes(l, "2026-04", "2026-05-10").gastos, 0); assert.equal(resumenMes(l, "2026-05", "2026-05-10").gastos, 3500);
});
test("días 29, 30 y 31, bisiestos y cambio de año", () => {
  assert.equal(diaEn("2026-02", 30), "2026-02-28"); assert.equal(diaEn("2028-02", 31), "2028-02-29"); assert.equal(diaEn("2026-04", 31), "2026-04-30");
  assert.equal(sumarMes("2026-12", 1), "2027-01"); assert.equal(sumarMes("2026-01", -1), "2025-12"); assert.equal(sumarMes("2026-12", -12), "2025-12");
  assert.ok(!esFecha("2026-02-30")); assert.ok(!esFecha("2026-13-01")); assert.ok(esFecha("2028-02-29")); assert.equal(tituloMes("2025-12", "2026-01-01"), "Diciembre 2025");
});
test("la tarjeta avisa 3 días antes, también al cruzar de mes", () => {
  const l = aplicar(base(), [cuenta("tc", "T", "credito", 12000, "2026-04-02", { pago: 1 })]), s = saldos(l);
  assert.equal(avisosTarjeta(l, "2026-04-28", s)[0]?.dias, 3); assert.equal(avisosTarjeta(l, "2026-04-27", s).length, 0); assert.equal(avisosTarjeta(l, "2026-05-01", s)[0]?.dias, 0);
});
test("formas de pago: el débito sale de su cuenta y no hay crédito para transferir", () => {
  assert.deepEqual(formas(base()).map(f => f.id), ["efectivo", "corriente", "corriente+debito", "ahorro", "tc"]); assert.deepEqual(formas(base(), false).map(f => f.id), ["efectivo", "corriente", "ahorro"]);
});
test("una cuenta sin anotar no cuenta ni se ofrece", () => {
  const l = aplicar(base(), [cuenta("efectivo", "Efectivo", "efectivo", null)]); assert.equal(total(l), 93000); assert.ok(!formas(l).some(f => f.id === "efectivo"));
});
test("el historial termina en el saldo de hoy", () => {
  const l = hacer(hacer(base(), { monto: 1000 }), { monto: 500, fecha: "2026-05-02" }), h = historial(l, "corriente", "2026-05-03");
  assert.deepEqual(h, [64000, 63500, 63500]); assert.equal(h.at(-1), resumir(l, "2026-05-03").saldo.corriente);
});
