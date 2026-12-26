import { test } from "node:test";
import assert from "node:assert/strict";
import { acumulado, anotarGasto, deuda, gastado, pagarTarjeta, saldoDe, totalNeto } from "../src/logica/finanzas.ts";
import type { Datos, Resultado } from "../src/logica/finanzas.ts";
import { demo, vacio } from "../src/logica/demo.ts";

const bien = (r: Resultado): Datos => { assert.ok(r.ok); return r.datos; };
const motivo = (r: Resultado) => (r.ok ? "ok" : r.motivo);
const cuadra = (d: Datos) => assert.equal(d.categorias.reduce((a, c) => a + c.gastado, 0), gastado(d));

test("los datos inventados cuadran", () => {
  const d = demo();
  assert.equal(totalNeto(d), 99000); assert.equal(deuda(d), 10000); assert.equal(gastado(d), 41200); cuadra(d);
  assert.equal(acumulado(d).at(-1), 41200);
  assert.equal(d.gastoDiario.length, d.hoy);
  for (const c of d.cuentas) assert.equal(d.historial[c.id]!.at(-1), saldoDe(d, c.id), c.id);
});
test("anotar baja la cuenta, el total y sube el gasto del mes", () => {
  const antes = demo(), d = bien(anotarGasto(antes, { id: "a", monto: 1250, categoria: "comida", desde: "corriente" }));
  assert.equal(totalNeto(d), 97750); assert.equal(saldoDe(d, "corriente"), 63750); assert.equal(gastado(d), 42450); cuadra(d);
  assert.equal(d.movimientos.corriente![0]!.valor, -1250);
  assert.equal(totalNeto(antes), 99000, "no cambia los datos anteriores");
});
test("anotar con tarjeta sube la deuda y no toca las cuentas", () => {
  const d = bien(anotarGasto(demo(), { id: "a", monto: 2000, categoria: "otros", desde: "tarjeta" }));
  assert.equal(deuda(d), 12000); assert.equal(saldoDe(d, "corriente"), 65000); assert.equal(totalNeto(d), 97000);
});
test("pagar la tarjeta no cambia el total neto", () => {
  const d = bien(pagarTarjeta(demo(), "corriente", "p"));
  assert.equal(totalNeto(d), 99000); assert.equal(deuda(d), 0); assert.equal(saldoDe(d, "corriente"), 55000);
  assert.ok(d.movimientos.tarjeta!.filter(m => m.valor < 0).every(m => m.pagada));
  assert.equal(motivo(pagarTarjeta(d, "corriente", "q")), "nada");
});
test("rechaza lo que no se puede", () => {
  const g = (x: object) => motivo(anotarGasto(demo(), { id: "a", monto: 100, categoria: "comida", desde: "efectivo", ...x }));
  assert.equal(g({}), "ok"); assert.equal(g({ monto: 0 }), "monto"); assert.equal(g({ monto: 0.5 }), "monto"); assert.equal(g({ monto: NaN }), "monto");
  assert.equal(g({ monto: 1000000 }), "alto"); assert.equal(g({ monto: 4001 }), "saldo"); assert.equal(g({ categoria: "x" }), "categoria"); assert.equal(g({ desde: "x" }), "cuenta");
  assert.equal(motivo(pagarTarjeta(demo(), "efectivo", "p")), "saldo"); assert.equal(motivo(pagarTarjeta(demo(), "tarjeta", "p")), "cuenta");
});
test("vacío no tiene nada anotado", () => {
  const d = vacio();
  assert.equal(totalNeto(d), 0); assert.equal(gastado(d), 0); assert.equal(deuda(d), 0);
});
