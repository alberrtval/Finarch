import { test } from "node:test";
import assert from "node:assert/strict";
import { crearVigia, fueLento } from "../src/logica/fluidez.ts";

const n = (veces: number, ms: number) => Array<number>(veces).fill(ms);
test("un viaje normal no es lento, aunque tenga un tirón", () => {
  assert.equal(fueLento(n(43, 16.7)), false); assert.equal(fueLento([220, ...n(30, 16.7)]), false); assert.equal(fueLento([90, 50, ...n(35, 16.7)]), false); assert.equal(fueLento(n(86, 8.3)), false);
});
test("con ahorro de batería el iPhone va a 30 cuadros: no es trabarse", () => { assert.equal(fueLento(n(22, 33.4)), false); });
test("cuadros largos repetidos sí son lentos", () => { assert.equal(fueLento([...n(20, 16.7), 60, 70, 80, 90]), true); assert.equal(fueLento(n(12, 60)), true); assert.equal(fueLento(n(5, 150)), true); });
test("si la app quedó detrás, no se cuenta", () => { assert.equal(fueLento([16, 16, 16, 16, 4000]), null); assert.equal(fueLento([16]), null); });
test("se apaga con 3 viajes lentos de los últimos 5, no con menos", () => {
  let veces = 0; const v = crearVigia(() => veces++), lento = n(12, 60), bien = n(40, 16.7);
  for (const x of [lento, bien, bien, bien, bien, lento, bien, lento]) v.viaje(x); assert.equal(veces, 0);
  v.viaje(lento); assert.equal(veces, 1);
});
