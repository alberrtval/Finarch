import { test } from "node:test";
import assert from "node:assert/strict";
import { codigo, crearAlmacen } from "../src/logica/almacen.ts";

function preparar(guardado: Record<string, string> = {}) {
  let id = 0; const cola = new Map<number, () => void>();
  const a = crearAlmacen({ leer: k => guardado[k] ?? null, guardar: (k, v) => { guardado[k] = v; } }, { poner: f => { cola.set(++id, f); return id; }, quitar: x => { cola.delete(x as number); } });
  const pasar = () => { const f = [...cola.values()]; cola.clear(); f.forEach(x => x()); };
  return { a, pasar, guardado, cola };
}
test("con señal, lo anotado se envía y el contador vuelve a cero", () => {
  const { a, pasar } = preparar();
  a.anotar(100, "comida", "corriente");
  assert.equal(a.estado().sinEnviar, 1); assert.equal(a.estado().fase, "enviando");
  pasar(); assert.equal(a.estado().sinEnviar, 0); assert.equal(a.estado().fase, "enviado");
  pasar(); assert.equal(a.estado().fase, "quieto");
});
test("sin señal se acumula, y al volver se envía", () => {
  const { a, pasar } = preparar();
  a.senal(false); a.anotar(100, "comida", "corriente"); a.anotar(200, "comida", "corriente"); pasar();
  assert.equal(a.estado().sinEnviar, 2); assert.equal(a.estado().fase, "quieto");
  a.senal(true); pasar(); assert.equal(a.estado().sinEnviar, 0);
});
test("si el envío falla no se pierde nada y se puede reintentar", () => {
  const { a, pasar } = preparar();
  a.fallar(true); a.anotar(100, "comida", "corriente"); pasar();
  assert.equal(a.estado().fase, "error"); assert.equal(a.estado().sinEnviar, 1);
  a.enviar(); pasar(); assert.equal(a.estado().fase, "error");
  a.fallar(false); pasar(); assert.equal(a.estado().sinEnviar, 0);
});
test("anotar mientras se envía no pierde el segundo", () => {
  const { a, pasar, cola } = preparar();
  a.anotar(100, "comida", "corriente"); a.anotar(100, "comida", "corriente");
  assert.equal(cola.size, 1); assert.equal(a.estado().sinEnviar, 2); pasar(); assert.equal(a.estado().sinEnviar, 0);
});
test("reintentar una carga que falló no borra lo anotado ni lo pendiente", () => {
  const { a, pasar } = preparar();
  a.senal(false); a.anotar(500, "comida", "corriente"); const antes = a.estado().datos;
  a.romper(); a.reintentar(); assert.equal(a.estado().carga, "cargando"); pasar();
  assert.equal(a.estado().carga, "lista"); assert.equal(a.estado().datos, antes); assert.equal(a.estado().sinEnviar, 1);
});
test("cambiar de datos a medio envío no deja el envío pegado", () => {
  const { a } = preparar();
  a.anotar(500, "comida", "corriente"); a.cargar("demo"); a.romper();
  assert.equal(a.estado().fase, "quieto"); assert.equal(a.estado().sinEnviar, 1);
});
test("lo rechazado no cuenta como pendiente", () => {
  const { a } = preparar();
  assert.equal(a.anotar(0, "comida", "corriente").ok, false); assert.equal(a.estado().sinEnviar, 0);
});
test("el ojo recuerda cómo lo dejaste", () => {
  const g = {}; preparar(g).a.alternarOculto();
  assert.equal(preparar(g).a.estado().oculto, true);
  assert.equal(preparar().a.estado().oculto, false, "empieza abierto");
});
test("los códigos no se repiten", () => { assert.equal(new Set(Array.from({ length: 2000 }, codigo)).size, 2000); });
