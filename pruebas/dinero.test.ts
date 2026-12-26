import { test } from "node:test";
import assert from "node:assert/strict";
import { aCentavos, aTexto, escrito, formatear, limpiarMonto, teclear } from "../src/logica/dinero.ts";

test("formatea con coma de miles, punto decimal y menos de verdad", () => {
  assert.equal(formatear(99000), "$990");
  assert.equal(formatear(1234567), "$12,345.67");
  assert.equal(formatear(100000000), "$1,000,000");
  assert.equal(formatear(1205), "$12.05");
  assert.equal(formatear(-10000), "−$100");
  assert.equal(formatear(-0), "$0");
  assert.equal(formatear(0), "$0");
});
test("lo escrito pasa a centavos exactos", () => {
  for (const [t, c] of [["", 0], ["0.", 0], ["12.5", 1250], ["12.05", 1205], ["0.29", 29], ["9999.99", 999999], ["1.1", 110]] as const) assert.equal(aCentavos(t), c, t);
});
test("el teclado respeta sus límites", () => {
  const escribir = (s: string) => [...s].reduce(teclear, "");
  assert.equal(escribir("0012"), "12");
  assert.equal(escribir("12.345"), "12.34");
  assert.equal(escribir("12345678"), "123456");
  assert.equal(escribir(".5"), "0.5");
  assert.equal(escribir("1..2"), "1.2");
  assert.equal(teclear("12.", "borrar"), "12");
  assert.equal(teclear("", "borrar"), "");
  assert.equal(escrito("1250."), "$1,250.");
  assert.equal(escrito("1250.5"), "$1,250.5");
});
test("un campo acepta comas, signos y texto pegado", () => {
  for (const [t, c] of [["$1,250.50", "1250.50"], ["1,250", "1250"], ["12,5", "12.5"], ["12,", "12."], ["1.2.3", "1.23"], ["abc", ""], ["007", "7"], ["-40", "40"]] as const) assert.equal(limpiarMonto(t), c, t);
  assert.equal(aTexto(1250), "12.50"); assert.equal(aTexto(4000), "40");
});
