import { test } from "node:test";
import assert from "node:assert/strict";
import { anotar, avisoCuadre, borrar, cerrar, conSuyas, cuadrar, editar, reabrir, categoriaEnUso, comoEstaban, cuentaConMovimientos, esPrimerDia, nombreRepetido, primerDia, yaPagado } from "../src/logica/acciones.ts";
import { avisosTarjeta, buscarForma, formas, pendientes, porPagar, reparto, resumenMes, saldos } from "../src/logica/calculos.ts";
import { aplicar } from "../src/logica/libro.ts";
import type { Movimiento } from "../src/logica/libro.ts";
import { base, cuenta, hacer, total } from "./ayuda.ts";

const m = (x: Partial<Movimiento>): Movimiento => ({ id: "x", clase: "gasto", fecha: "2026-04-10", creado: 1, monto: 100, cuenta: "corriente", categoria: "comida", ...x });
const motivo = (x: Partial<Movimiento>, l = base()) => { const r = anotar(l, m(x), "2026-04-20"); return r.ok ? "ok" : r.motivo; };

test("lo que no se puede anotar", () => {
  for (const [x, y] of [[{ monto: 0 }, "monto"], [{ monto: 1.5 }, "monto"], [{ monto: -5 }, "monto"], [{ monto: 1e9 }, "alto"], [{ categoria: "salario" }, "categoria"], [{ categoria: "nada" }, "categoria"], [{ cuenta: "nada" }, "cuenta"], [{ fecha: "2026-04-01" }, "antes"], [{ fecha: "2026-04-21" }, "futuro"], [{ fecha: "2026-02-31" }, "fecha"],
    [{ clase: "transferencia", destino: "corriente" }, "misma"], [{ clase: "transferencia", destino: "tc" }, "cuenta"], [{ clase: "transferencia", cuenta: "tc", destino: "corriente" }, "cuenta"], [{ clase: "pago", destino: "ahorro" }, "cuenta"], [{ clase: "transferencia" }, "cuenta"]] as [Partial<Movimiento>, string][]) assert.equal(motivo(x), y, JSON.stringify(x));
});
test("un saldo que no alcanza no bloquea (0.6)", () => { assert.equal(motivo({ monto: 9000000 }), "ok"); });
test("cada cuenta tiene su primer día", () => {
  const l = aplicar(base(), [cuenta("tc2", "Tarjeta 2", "credito", 15000, "2026-04-06")]);
  assert.equal(motivo({ cuenta: "tc2", fecha: "2026-04-04" }, l), "antes"); assert.equal(motivo({ cuenta: "tc2", fecha: "2026-04-06" }, l), "ok");
  assert.equal(primerDia(l, { cuenta: "corriente", destino: "tc2" }), "2026-04-06"); assert.ok(esPrimerDia(l, m({ cuenta: "tc2", fecha: "2026-04-06" }))); assert.ok(!esPrimerDia(l, m({ fecha: "2026-04-06" })));
});
/* El ejemplo de la mochila (9.6): Corriente $650, tres compras por $100, pagadas todas */
function mochila() {
  let l = aplicar(base(), [cuenta("tc", "T", "credito", 0), cuenta("efectivo", "E", "efectivo", null), cuenta("ahorro", "A", "ahorro", null)]);
  for (const [id, monto] of [["med", 2500], ["cena", 3000], ["mochila", 4500]] as const) l = hacer(l, { id, monto, cuenta: "tc" });
  return hacer(l, { id: "pago", clase: "pago", monto: 10000, destino: "tc", fecha: "2026-04-15" });
}
test("borrar una compra pagada: 'No' corrige el pago", () => {
  const l = mochila(); assert.deepEqual(yaPagado(l, "mochila"), [{ pago: "pago", monto: 4500 }]);
  const d = aplicar(l, borrar(l, "mochila", 9, true)); assert.deepEqual([saldos(d).corriente, saldos(d).tc, total(d), resumenMes(d, "2026-04", "2026-04-20").gastos], [59500, 0, 59500, 5500]);
});
test("borrar una compra pagada: 'Sí' lo deja a favor", () => {
  const l = mochila(), d = aplicar(l, borrar(l, "mochila", 9)); assert.deepEqual([saldos(d).corriente, saldos(d).tc, total(d)], [55000, 4500, 59500]);
});
test("deshacer deja todo exactamente como estaba", () => {
  const l = mochila(); for (const corrige of [true, false]) { const c = borrar(l, "mochila", 9, corrige), d = aplicar(aplicar(l, c), comoEstaban(l, c)); assert.deepEqual(d, l); }
});
test("borrar un pago vuelve a dejar la deuda, y una transferencia se lleva su comisión", () => {
  const l = mochila(), d = aplicar(l, borrar(l, "pago", 9)); assert.deepEqual([saldos(d).corriente, saldos(d).tc], [65000, -10000]);
  let t = hacer(base(), { id: "tr", clase: "transferencia", monto: 20000, destino: "ahorro", comision: 100 }); t = aplicar(t, borrar(t, "tr", 9)); assert.equal(total(t), 97000);
  assert.deepEqual(borrar(t, "tr", 10), []);
});
test("lo que tiene movimientos no se borra", () => {
  const l = hacer(base(), { id: "z" }); assert.ok(cuentaConMovimientos(l, "corriente")); assert.ok(!cuentaConMovimientos(l, "ahorro")); assert.ok(categoriaEnUso(l, "comida")); assert.ok(!categoriaEnUso(l, "casa"));
  const d = aplicar(l, borrar(l, "z", 9)); assert.ok(!cuentaConMovimientos(d, "corriente")); assert.ok(nombreRepetido(l.cuentas, " corriente ")); assert.ok(!nombreRepetido(l.cuentas, "Corriente", "corriente"));
});
test("editar: cambia saldo y mes, y conserva quién es (9.8)", () => {
  const l = hacer(base(), { id: "e", monto: 4500, fecha: "2026-04-10" }), a = l.movimientos.e!, hoy = "2026-05-20";
  const e = (x: Partial<Movimiento>) => { const r = editar(l, { ...a, ...x }, hoy); assert.ok(r.ok); return aplicar(l, r.cambios); };
  assert.equal(saldos(e({ monto: 5000 })).corriente, 60000);
  const f = e({ fecha: "2026-05-03" }); assert.deepEqual([resumenMes(f, "2026-04", hoy).gastos, resumenMes(f, "2026-05", hoy).gastos, saldos(f).corriente], [0, 4500, 60500]);
  assert.deepEqual([saldos(e({ cuenta: "efectivo" })).corriente, saldos(e({ cuenta: "efectivo" })).efectivo], [65000, -500]);
  assert.ok(!editar(l, { ...a, fecha: "2026-04-01" }, hoy).ok); assert.ok(!editar(l, { ...a, id: "otro" }, hoy).ok); assert.ok(!editar(l, { ...a, categoria: "sin-identificar" }, hoy).ok);
});
test("convertir un gasto en transferencia (9.9)", () => {
  const l = hacer(base(), { id: "r", monto: 4000 }), { categoria: _, ...a } = l.movimientos.r!, r = editar(l, { ...a, clase: "transferencia", destino: "efectivo" }, "2026-04-20"); assert.ok(r.ok);
  const d = aplicar(l, r.cambios); assert.deepEqual([saldos(d).corriente, saldos(d).efectivo, resumenMes(d, "2026-04", "2026-04-20").gastos], [61000, 8000, 0]);
});
test("cuadrar: los cuatro botones del ejemplo (1.15)", () => {
  const l = base(), mes = (x: typeof l) => resumenMes(x, "2026-04", "2026-04-20"), g = aplicar(l, cuadrar(l, "efectivo", "2026-04-20", 3000, "gaste", "q", 50)), a = aplicar(l, cuadrar(l, "efectivo", "2026-04-20", 3000, "ajuste", "q", 50));
  assert.deepEqual([saldos(g).efectivo, mes(g).gastos, mes(g).ajustes, mes(g).categorias[0]?.nombre], [3000, 1000, 0, "Sin identificar"]);
  assert.deepEqual([saldos(a).efectivo, mes(a).gastos, mes(a).ajustes, mes(a).resultado], [3000, 0, -1000, -1000]);
  const r = editar(g, { ...g.movimientos.q!, categoria: "comida" }, "2026-04-20"); assert.ok(r.ok); assert.equal(mes(aplicar(g, r.cambios)).gastos, 1000); assert.equal(avisoCuadre(g, r.cambios), null);
});
test("cuadrar una tarjeta: 'Por pagar' sigue sumando lo mismo que el saldo", () => {
  let l = hacer(base(), { monto: 3000, cuenta: "tc" });
  for (const real of [-16000, -9000, 500, -100]) { l = aplicar(l, cuadrar(l, "tc", "2026-04-20", real, "ajuste", "q" + real, 60 - real / 1000)); assert.equal(saldos(l).tc, real); assert.equal(porPagar(l, "tc").reduce((s, x) => s + x.monto - x.cubierto, 0), Math.max(0, -real)); }
});
test("aviso por un cuadre (9.4): solo si mueve lo que ya cuadró", () => {
  let l = hacer(base(), { id: "a", monto: 4500, fecha: "2026-04-10" }); const real = saldos(l).corriente!;
  l = aplicar(l, cuadrar(l, "corriente", "2026-04-15", real, "cuadra", "q", 1e6)); l = hacer(l, { id: "b", monto: 100, fecha: "2026-04-16" });
  assert.equal(avisoCuadre(l, borrar(l, "a", 9))?.queda, real + 4500); assert.equal(avisoCuadre(l, borrar(l, "b", 9)), null);
  const nota = editar(l, { ...l.movimientos.a!, nota: "x" }, "2026-04-20"); assert.ok(nota.ok); assert.equal(avisoCuadre(l, nota.cambios), null);
});
test("cerrar pide $0, y borrar algo suyo la reabre para no esconder dinero (9.11)", () => {
  let l = base(); assert.equal(cerrar(l, "ahorro", "2026-04-20"), null); assert.equal(cerrar(l, "efectivo", "2026-04-20"), null);
  l = hacer(l, { id: "t", clase: "transferencia", cuenta: "ahorro", destino: "corriente", monto: 40000 }); const antes = total(l); l = aplicar(l, cerrar(l, "ahorro", "2026-04-20")!);
  assert.equal(total(l), antes); assert.equal(anotar(l, m({ cuenta: "ahorro" }), "2026-04-20").ok, false); assert.ok(!formas(l).some(f => f.cuenta === "ahorro"));
  const c = borrar(l, "t", 9), d = aplicar(l, c); assert.equal(d.cuentas.ahorro!.cerrada, undefined); assert.equal(total(d), antes); assert.deepEqual(aplicar(d, comoEstaban(l, c)), l);
  assert.equal(aplicar(l, reabrir(l, "ahorro")).cuentas.ahorro!.cerrada, undefined);
});
test("anotar tarde una compra vieja no cambia lo que un pago ya cubrió (1.10)", () => {
  let l = mochila(); l = aplicar(l, borrar(l, "pago", 5)); l = hacer(l, { id: "p2", clase: "pago", monto: 10000, destino: "tc", fecha: "2026-04-15", cubre: reparto(l, "tc", 10000) });
  l = hacer(l, { id: "tarde", monto: 3000, cuenta: "tc", fecha: "2026-04-03" }); assert.deepEqual(yaPagado(l, "tarde"), []); assert.deepEqual(yaPagado(l, "mochila"), [{ pago: "p2", monto: 4500 }]);
  assert.deepEqual(porPagar(l, "tc").filter(x => x.cubierto < x.monto).map(x => x.id), ["tarde"]); assert.deepEqual(reparto(mochilaSinPago(), "tc", 5000, ["mochila"]), [{ id: "mochila", monto: 4500 }, { id: "med", monto: 500 }]);
});
const mochilaSinPago = () => { const l = mochila(); return aplicar(l, borrar(l, "pago", 5)); };
test("borrar una parte de un gasto fijo devuelve lo que falta (9.7)", () => {
  let l = aplicar(base(), [{ t: "plantillas", v: { id: "net", clase: "fijo", nombre: "Internet", monto: 3500, dia: 20, desdeMes: "2026-04", categoria: "recibos", orden: 1 } }]); const p = { plantilla: "net", mes: "2026-04", categoria: "recibos" };
  l = hacer(l, { id: "p1", monto: 2000, ...p }); l = hacer(l, { id: "p2", monto: 1500, cierra: true, ...p }); const abril = (x: typeof l) => pendientes(x, "2026-04-18").find(y => y.mes === "2026-04"); assert.equal(abril(l), undefined);
  const c = borrar(l, "p1", 9); assert.equal(abril(aplicar(l, c))?.resta, 2000); assert.deepEqual(aplicar(aplicar(l, c), comoEstaban(l, c)), l);
});
test("la tarjeta sigue en Avisos después de vencer, hasta pagar lo de ese corte (10.3)", () => {
  let l = hacer(base(), { monto: 3000, cuenta: "tc", fecha: "2026-04-20" }); const aviso = (x: typeof l, hoy: string) => avisosTarjeta(x, hoy, saldos(x)).map(a => [a.dias, a.debe]);
  assert.deepEqual([aviso(l, "2026-04-18"), aviso(l, "2026-04-25"), aviso(l, "2026-04-27")], [[], [[0, 15000]], [[-2, 12000]]]);
  l = hacer(l, { clase: "pago", monto: 12000, destino: "tc", fecha: "2026-04-25" }); assert.deepEqual([aviso(l, "2026-04-27"), aviso(l, "2026-05-23"), aviso(l, "2026-05-26")], [[], [[2, 3000]], [[-1, 3000]]]);
});
test("cada gasto recuerda el tipo que tenía su categoría (8.2)", () => {
  let l = hacer(base(), { id: "g" }); l = aplicar(l, [{ t: "categorias", v: { ...l.categorias.comida!, tipo: "deseo" } }]); assert.equal(l.movimientos.g!.tipo, "necesidad"); assert.equal(hacer(l, { id: "h" }).movimientos.h!.tipo, "deseo");
});
test("una forma con débito que ya no está cae en la misma cuenta, no en otra (9.8 y 9.9)", () => {
  const b = base(), l = aplicar(hacer(b, { id: "z", debito: true, monto: 4000 }), [{ t: "cuentas", v: { ...b.cuentas["corriente"]!, debito: false } }]), z = l.movimientos["z"]!;
  assert.equal(buscarForma(formas(conSuyas(l, z)), "corriente+debito")?.id, "corriente+debito");
  assert.equal(buscarForma(formas(l, false), "corriente+debito")?.id, "corriente");
  assert.equal(buscarForma(formas(l), "no-existe"), undefined);
});
