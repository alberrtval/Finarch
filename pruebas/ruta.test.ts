import { test } from "node:test";
import assert from "node:assert/strict";

/* Un historial de mentira: lo justo para ir, volver y cambiar de persona */
const pasos: unknown[] = [null]; let i = 0, alVolver = (_: { state: unknown }) => {};
Object.assign(globalThis, {
  history: { get state() { return pasos[i]; }, pushState: (s: unknown) => { pasos.splice(++i, pasos.length, s); }, replaceState: (s: unknown) => { pasos[i] = s; }, go: (n: number) => { i += n; alVolver({ state: pasos[i] }); } },
  addEventListener: (_: string, f: typeof alVolver) => { alVolver = f; }, removeEventListener: () => {},
});
const { iniciarRuta, ir } = await import("../src/navegacion/ruta.ts");

test("los pasos del historial de otra persona se descartan y se borran", () => {
  let veo = ""; const abrir = (de: string) => { const x = iniciarRuta(de, r => { veo = r.pantalla; }); veo = x.ruta.pantalla; return x; };
  const ana = abrir("ana"); ir({ pantalla: "cuadrar" }); ir({ pantalla: "anotar", id: '{"real":43210}' }); ana.parar();
  const otraVez = abrir("ana"); assert.equal(veo, "anotar"); history.go(-1); assert.equal(veo, "cuadrar"); otraVez.parar(); // recargar no pierde lo suyo
  abrir("beto"); assert.equal(veo, "inicio"); history.go(1); assert.equal(veo, "inicio"); assert.ok(!JSON.stringify(pasos[i]).includes("43210"));
  ir({ pantalla: "mes" }); history.go(-1); assert.equal(veo, "inicio"); history.go(1); assert.equal(veo, "mes");
});
test("sin usuario, los pasos de antes siguen sirviendo", () => {
  pasos.splice(0, pasos.length, { finarch: 1, ruta: { pantalla: "mes" }, d: 0, antes: null }); i = 0; assert.equal(iniciarRuta("", () => {}).ruta.pantalla, "mes");
});
