import { test } from "node:test";
import assert from "node:assert/strict";
import { codigo, crearAlmacen } from "../src/logica/almacen.ts";
import { depositoMemoria } from "../src/datos/deposito.ts";
import type { Envio } from "../src/datos/deposito.ts";
import type { Cambio } from "../src/logica/libro.ts";
import { cuenta } from "./ayuda.ts";

const quieto = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
function preparar({ conEnvio = true } = {}) {
  const guardado: Record<string, string> = {}, deposito = depositoMemoria(), enviados: Envio[][] = [], reloj = new Map<number, () => void>(); let id = 0;
  const red = { falla: false, espera: null as Promise<void> | null }, dia = { hoy: "2026-04-18" };
  const a = crearAlmacen({ deposito, hoy: () => dia.hoy, ahora: () => 7, memoria: { leer: k => guardado[k] ?? null, guardar: (k, v) => { guardado[k] = v; } },
    enviar: conEnvio ? async e => { if (red.espera) await red.espera; if (red.falla) throw new Error("x"); enviados.push(e); } : null, reloj: { poner: f => { reloj.set(++id, f); return id; }, quitar: x => { reloj.delete(x as number); } } });
  const pasar = () => { const f = [...reloj.values()]; reloj.clear(); f.forEach(x => x()); };
  return { a, deposito, enviados, red, dia, pasar, guardado };
}
const c = (id: string, v = 100): Cambio => cuenta(id, id, "ahorro", v);

test("lo anotado queda guardado: otra apertura lo encuentra", async () => {
  const { a, deposito } = preparar({ conEnvio: false }); await a.cargar(); assert.equal(a.estado().carga, "lista");
  assert.equal(await a.guardar([c("a")]), true); assert.equal((await deposito.leer()).libro.cuentas["a"]?.inicial, 100); assert.equal(a.estado().sinEnviar, 1); assert.equal(a.estado().fase, "quieto");
});
test("con señal se envía y el contador vuelve a cero", async () => {
  const { a, pasar, enviados } = preparar(); await a.cargar(); await a.guardar([c("a")]); await quieto();
  assert.equal(enviados.length, 1); assert.deepEqual([a.estado().sinEnviar, a.estado().fase], [0, "enviado"]); pasar(); assert.equal(a.estado().fase, "quieto");
});
test("sin señal se acumula, y al volver se envía una sola vez", async () => {
  const { a, enviados } = preparar(); await a.cargar(); a.senal(false); await a.guardar([c("a")]); await a.guardar([c("b")]); await a.guardar([c("a", 200)]);
  assert.equal(a.estado().sinEnviar, 2); a.senal(true); await quieto(); assert.equal(a.estado().sinEnviar, 0); assert.equal(enviados.flat().length, 2);
});
test("si el envío falla no se pierde nada", async () => {
  const { a, red } = preparar(); await a.cargar(); red.falla = true; await a.guardar([c("a")]); await quieto(); assert.deepEqual([a.estado().fase, a.estado().sinEnviar], ["error", 1]);
  red.falla = false; await a.enviar(); await quieto(); assert.equal(a.estado().sinEnviar, 0);
});
test("si lo cambias mientras se envía, el cambio nuevo también sale", async () => {
  const { a, red, enviados } = preparar(); await a.cargar(); let suelta = () => {}; red.espera = new Promise(r => { suelta = r; });
  await a.guardar([c("a")]); await quieto(); await a.guardar([c("a", 999)]); red.espera = null; suelta(); await quieto(); await quieto();
  assert.equal(a.estado().sinEnviar, 0); assert.equal((enviados.at(-1)![0]!.v as { inicial: number }).inicial, 999); assert.equal(enviados.length, 2);
});
test("si el teléfono no puede guardar, lo dice y vuelve a lo guardado", async () => {
  const { a, deposito } = preparar(); await a.cargar(); deposito.escribir = async () => { throw new Error("sin espacio"); };
  assert.equal(await a.guardar([c("a")]), false); assert.equal(a.estado().libro.cuentas["a"], undefined); assert.equal(a.aviso()?.tono, "error");
});
test("si no se puede leer, muestra el error y se puede reintentar", async () => {
  const { a, deposito } = preparar(), leer = deposito.leer; deposito.leer = async () => { throw new Error("x"); }; await a.cargar(); assert.equal(a.estado().carga, "error"); deposito.leer = leer; await a.cargar(); assert.equal(a.estado().carga, "lista");
});
test("al volver otro día cambia la fecha, y el ojo se recuerda", async () => {
  const { a, dia, guardado } = preparar(); dia.hoy = "2026-04-19"; a.revisarDia(); assert.equal(a.estado().hoy, "2026-04-19"); a.alternarOculto(); assert.equal(guardado["oculto"], "si");
});
test("un aviso con Deshacer dura 10 segundos", () => { const { a } = preparar(); a.avisar("x", "bien", { accion: { texto: "Deshacer", hacer() {} } }); assert.equal(a.aviso()!.dura, 10000); });
test("los códigos no se repiten", () => { assert.equal(new Set(Array.from({ length: 2000 }, codigo)).size, 2000); });
test("otra pestaña: releer trae lo que guardó, sin perder lo que se está escribiendo", async () => {
  const { a, deposito } = preparar({ conEnvio: false }); await a.cargar(); const b = crearAlmacen({ deposito, hoy: () => "2026-04-18", memoria: { leer: () => null, guardar() {} }, enviar: null }); await b.cargar();
  await a.guardar([c("a")]); assert.equal(b.estado().libro.cuentas["a"], undefined); await b.releer(); assert.ok(b.estado().libro.cuentas["a"]);
  const p = b.guardar([c("b")]), r = b.releer(); assert.ok(b.estado().libro.cuentas["b"]); await Promise.all([p, r]); assert.deepEqual(Object.keys(b.estado().libro.cuentas), ["a", "b"]);
});
test("sin haber cargado no se escribe nada", async () => {
  const { a, deposito } = preparar({ conEnvio: false }), leer = deposito.leer; deposito.leer = async () => { throw new Error("x"); }; await a.cargar(); assert.equal(a.estado().carga, "error");
  assert.equal(await a.guardar([c("a")]), false); assert.equal(a.aviso()?.tono, "error"); deposito.leer = leer; assert.deepEqual((await deposito.leer()).libro.cuentas, {});
});
test("si falla una escritura, la siguiente no desaparece de la pantalla", async () => {
  const { a, deposito } = preparar({ conEnvio: false }); await a.cargar(); const escribir = deposito.escribir; let una = true; deposito.escribir = async e => { if (una) { una = false; throw new Error("x"); } return escribir(e); };
  assert.deepEqual(await Promise.all([a.guardar([c("uno")]), a.guardar([c("dos")])]), [false, true]); assert.deepEqual(Object.keys(a.estado().libro.cuentas), ["dos"]);
});
