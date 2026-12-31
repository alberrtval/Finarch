/* Gasto compartido y Deudas, con los números de las reglas 3.1, 3.2, 4.2, 4.8 a 4.11, 9.5 y 9.6 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ajustarCobros, amigoEnUso, anotar, borrar, categoriaDeMas, cerrar, comoEstaban, deMas, deudaAbonada, editar, segunRespuestas, yaCobrado } from "../src/logica/acciones.ts";
import { faltaDe, faltaDeuda, gastoDe, partesIguales, porCobrar, porPagar, repartoCobro, repartoEditado, resumenMes, resumir, saldos } from "../src/logica/calculos.ts";
import { aplicar } from "../src/logica/libro.ts";
import type { Cambio, Deuda, Libro, Movimiento } from "../src/logica/libro.ts";
import { base, hacer } from "./ayuda.ts";

const HOY = "2026-04-30", inicio = (): Libro => aplicar(base(), [{ t: "amigos", v: { id: "a1", nombre: "Amigo 1", orden: 1 } }, { t: "amigos", v: { id: "a2", nombre: "Amigo 2", orden: 2 } }]);
const r = (l: Libro) => resumir(l, HOY), foto = (l: Libro) => { const x = r(l); return [x.saldo["corriente"], x.saldo["efectivo"], x.mes.gastos, x.mes.ingresos, x.teDeben, x.debes, x.total]; };
const pedido = (l = inicio()) => hacer(l, { id: "pedido", nota: "Pedido", monto: 3000, reparte: [{ id: "a1", monto: 2000 }] });
const cobro = (l: Libro, monto: number, mas: Partial<Movimiento> = {}) => hacer(l, { id: "cobro", clase: "cobro", cuenta: "efectivo", amigo: "a1", monto, cubre: repartoCobro(l, "a1", monto), ...mas });
const deuda = (mas: Partial<Deuda> = {}): Cambio => ({ t: "deudas", v: { id: "d", nombre: "Carro", origen: "plazos", total: 100000, desde: "2026-04-02", categoria: "casa", orden: 1, ...mas } });

test("gasto compartido: la tabla de la 4.8", () => {
  const l = pedido(), pagado = cobro(l, 2000);
  assert.deepEqual(foto(inicio()), [65000, 4000, 0, 0, 0, 0, 97000]);
  assert.deepEqual(foto(l), [62000, 4000, 1000, 0, 2000, 0, 94000]);
  assert.deepEqual(foto(pagado), [62000, 6000, 1000, 0, 0, 0, 96000]);
  const todo = hacer(inicio(), { monto: 3000, reparte: [{ id: "a1", monto: 3000 }] }); // todo es de él: préstamo, no gasto
  assert.deepEqual(foto(todo), [62000, 4000, 0, 0, 3000, 0, 94000]); assert.equal(resumenMes(todo, "2026-04", HOY).categorias.length, 0);
});
test("partes iguales: los centavos van a tu parte (4.10)", () => {
  assert.deepEqual(partesIguales(4000, ["a1", "a2"]).map(p => p.monto), [1333, 1333]);
  const l = hacer(inicio(), { monto: 4000, reparte: partesIguales(4000, ["a1", "a2"]) }); assert.equal(r(l).mes.gastos, 1334); assert.equal(r(l).teDeben, 2666);
});
test("primero lo más antiguo, y puedes cambiarlo (4.11). Pago parcial (4.2)", () => {
  const l = hacer(hacer(inicio(), { id: "uno", monto: 2000, reparte: [{ id: "a1", monto: 2000 }], fecha: "2026-04-05" }), { id: "dos", monto: 1500, reparte: [{ id: "a1", monto: 1500 }], fecha: "2026-04-08" });
  assert.deepEqual(repartoCobro(l, "a1", 3000), [{ id: "uno", monto: 2000 }, { id: "dos", monto: 1000 }]);
  assert.deepEqual(repartoCobro(l, "a1", 1500, ["dos"]), [{ id: "dos", monto: 1500 }]);
  assert.equal(faltaDe(porCobrar(cobro(l, 3000), "a1")), 500);
});
test("si te pagan de más, lo que sobra es un ingreso (4.4)", () => {
  const l = cobro(pedido(), 2500, { sobra: 500, categoria: "otros-ingresos" }); assert.deepEqual(foto(l), [62000, 6500, 1000, 500, 0, 0, 96500]);
  const x = anotar(pedido(), { id: "z", clase: "cobro", cuenta: "efectivo", amigo: "a1", monto: 2500, creado: 1, fecha: "2026-04-10", cubre: [{ id: "pedido", monto: 2000 }] }, HOY); assert.equal(x.ok, false); // nada queda sin explicar
});
test("borrar un gasto compartido que ya te pagaron: la tabla de la 9.6", () => {
  const l = cobro(pedido(), 2000), no = aplicar(l, borrar(l, "pedido", 9)), cambios = borrar(l, "pedido", 9, false, true), si = aplicar(l, cambios);
  assert.equal(yaCobrado(l, "pedido")[0]!.monto, 2000);
  assert.deepEqual(foto(no), [65000, 4000, 0, 0, 0, 0, 97000 - 0]);
  assert.deepEqual(foto(si), [65000, 6000, 0, 0, 0, 2000, 99000]);
  assert.deepEqual(foto(aplicar(si, comoEstaban(l, cambios))), foto(l)); // Deshacer
  /* Ese pago ahora es la deuda: si lo borras, se van juntos. Con un abono, no se puede (9.5) */
  assert.deepEqual(foto(aplicar(si, borrar(si, "cobro", 10))), foto(no));
  const d = Object.values(si.deudas).find(x => !x.borrado)!, ab = hacer(si, { id: "ab", clase: "abono", cuenta: "efectivo", deuda: d.id, monto: 500 });
  assert.equal(r(ab).debes, 1500); assert.equal(r(ab).mes.gastos, 0); assert.equal(borrar(ab, "cobro", 10).length, 0); assert.ok(deudaAbonada(ab, ab.movimientos["cobro"]!));
});
test("un pago que cubría dos gastos: borrar uno deja lo del otro", () => {
  let l = hacer(pedido(), { id: "taxi", monto: 1000, reparte: [{ id: "a1", monto: 1000 }], fecha: "2026-04-11" }); l = cobro(l, 3000, { fecha: "2026-04-12" });
  const no = aplicar(l, borrar(l, "pedido", 9)); assert.equal(no.movimientos["cobro"]!.monto, 1000); assert.equal(r(no).teDeben, 0);
  const si = aplicar(l, borrar(l, "pedido", 9, false, true)); assert.equal(si.movimientos["cobro"]!.monto, 3000); assert.deepEqual([r(si).teDeben, r(si).debes], [0, 2000]);
});
test("bajar la parte de un amigo que ya pagó: pregunta (9.5)", () => {
  const l = cobro(pedido(), 2000), m = { ...l.movimientos["pedido"]!, reparte: [{ id: "a1", monto: 1500 }] }, e = editar(l, m, HOY); assert.ok(e.ok);
  assert.deepEqual(deMas(l, m), [{ amigo: "a1", pagado: 2000, parte: 1500 }]);
  const con = (real: boolean) => aplicar(l, [...(e.ok ? e.cambios : []), ...ajustarCobros(l, m, 9, real, "otros-ingresos")]);
  assert.deepEqual(foto(con(false)), [62000, 5500, 1500, 0, 0, 0, 95500]); assert.deepEqual(foto(con(true)), [62000, 6000, 1500, 500, 0, 0, 96000]);
  assert.equal(deMas(l, { ...m, reparte: [{ id: "a1", monto: 2500 }] }).length, 0);
});
test("deudas: el origen decide si el abono es gasto (3.2), y baja sola (3.1)", () => {
  let l = aplicar(inicio(), [deuda()]); assert.deepEqual([r(l).debes, r(l).total], [100000, 97000]);
  l = hacer(hacer(l, { id: "x1", clase: "abono", deuda: "d", monto: 20000, categoria: "casa" }), { id: "x2", clase: "abono", deuda: "d", monto: 20000, categoria: "casa" });
  assert.deepEqual([r(l).debes, r(l).mes.gastos, saldos(l)["corriente"]], [60000, 40000, 25000]); assert.equal(gastoDe(l.movimientos["x1"]!), 20000);
  const p = hacer(aplicar(inicio(), [deuda({ origen: "prestado", total: 5000 })]), { clase: "abono", deuda: "d", monto: 5000 }); assert.deepEqual([r(p).debes, r(p).mes.gastos, r(p).total], [0, 0, 92000]);
  const malo = (x: Partial<Movimiento>) => { const q = anotar(l, { id: "q", clase: "abono", deuda: "d", categoria: "casa", cuenta: "corriente", fecha: "2026-04-10", creado: 1, monto: 100, ...x }, HOY); return q.ok ? "ok" : q.motivo; };
  assert.deepEqual([malo({}), malo({ monto: 60001 }), malo({ cuenta: "tc" }), malo({ fecha: "2026-04-01" }), malo({ deuda: "nada" })], ["ok", "demas", "cuenta", "antes", "cuenta"]);
  assert.equal(r(aplicar(l, borrar(l, "x1", 9))).debes, 80000); // borrar un abono (9.7)
});
test("lo que no se puede compartir, y cuándo se borra un amigo (9.11)", () => {
  const l = inicio(), no = (reparte: Movimiento["reparte"], mas: Partial<Movimiento> = {}) => { const q = anotar(l, { id: "q", clase: "gasto", categoria: "comida", cuenta: "corriente", fecha: "2026-04-10", creado: 1, monto: 1000, reparte: reparte!, ...mas }, HOY); return q.ok ? "ok" : q.motivo; };
  assert.deepEqual([no([{ id: "a1", monto: 1001 }]), no([{ id: "nadie", monto: 1 }]), no([{ id: "a1", monto: 1 }, { id: "a1", monto: 1 }]), no([{ id: "a1", monto: -1 }])], ["partes", "amigo", "amigo", "amigo"]);
  assert.equal(amigoEnUso(l, "a1"), false); assert.equal(amigoEnUso(pedido(), "a1"), true); assert.equal(amigoEnUso(aplicar(l, [deuda({ amigo: "a1" })]), "a1"), true);
});

test("corregir un pago sin cambiar el monto no reparte otra vez (9.8)", () => {
  let l = cobro(pedido(), 2500, { sobra: 500, categoria: "otros-ingresos" }); l = hacer(l, { id: "otro", monto: 3000, reparte: [{ id: "a1", monto: 2000 }], fecha: "2026-04-12" });
  const c = l.movimientos["cobro"]!, p = [{ id: "pedido", monto: 2000 }];
  assert.deepEqual(repartoEditado(l, c, 2500), { cubre: p, sobra: 500 });
  assert.deepEqual(repartoEditado(l, c, 2200), { cubre: p, sobra: 200 }); // baja: primero lo que sobraba
  assert.deepEqual(repartoEditado(l, c, 1500), { cubre: [{ id: "pedido", monto: 1500 }], sobra: 0 });
  assert.deepEqual(repartoEditado(l, c, 5000), { cubre: [...p, { id: "otro", monto: 2000 }], sobra: 1000 }); // sube: solo la diferencia
});
test("borrar un gasto que te pagaron de más: lo que sobraba corre la misma suerte (4.4 y 9.6)", () => {
  const l = cobro(pedido(), 2500, { sobra: 500, categoria: "otros-ingresos" });
  assert.equal(yaCobrado(l, "pedido")[0]!.mas, 500);
  assert.deepEqual(foto(aplicar(l, borrar(l, "pedido", 9))), foto(inicio()));
  const si = aplicar(l, borrar(l, "pedido", 9, false, true)); assert.deepEqual(foto(si), [65000, 6500, 0, 0, 0, 2500, 99500]); assert.equal(si.movimientos["cobro"]!.sobra, undefined);
  assert.deepEqual(foto(aplicar(si, borrar(si, "cobro", 10))), foto(inicio()));
});
test("si el pago cubría otro gasto, lo que sobraba se queda como ingreso", () => {
  let l = hacer(pedido(), { id: "taxi", monto: 1000, reparte: [{ id: "a1", monto: 1000 }] }); l = cobro(l, 3500, { sobra: 500, categoria: "otros-ingresos" });
  const no = aplicar(l, borrar(l, "pedido", 9)); assert.deepEqual([no.movimientos["cobro"]!.monto, no.movimientos["cobro"]!.sobra, r(no).mes.ingresos], [1500, 500, 500]);
});
test("un pago de donde nació una deuda se borra si lo abonado todavía cabe (9.5)", () => {
  let l = hacer(inicio(), { id: "g", monto: 3000, reparte: [{ id: "a1", monto: 3000 }] });
  l = cobro(l, 1000, { id: "c1" }); l = cobro(l, 2000, { id: "c2", cubre: [{ id: "g", monto: 2000 }] }); l = aplicar(l, borrar(l, "g", 9, false, true));
  const d = Object.values(l.deudas)[0]!; assert.equal(d.total, 3000); l = hacer(l, { id: "ab", clase: "abono", cuenta: "efectivo", deuda: d.id, monto: 500 });
  const x = aplicar(l, borrar(l, "c1", 10)); assert.equal(r(x).debes, 1500); // $20 menos $5
  const y = hacer(l, { id: "ab2", clase: "abono", cuenta: "efectivo", deuda: d.id, monto: 2000 }); assert.equal(borrar(y, "c1", 10).length, 0);
});
test("corregir la parte de un amigo reabre la cuenta cerrada donde pagó (9.11), y no pide dos veces la categoría", () => {
  let l = cobro(pedido(), 2000, { cuenta: "ahorro" }); const s = saldos(l)["ahorro"]!; l = hacer(l, { id: "t", clase: "transferencia", cuenta: "ahorro", destino: "corriente", monto: s }); l = aplicar(l, cerrar(l, "ahorro", HOY)!);
  const m = { ...l.movimientos["pedido"]!, reparte: [{ id: "a1", monto: 1500 }] }, e = editar(l, m, HOY), x = editar(l, m, HOY, ajustarCobros(l, m, 9, false)); assert.ok(e.ok && x.ok);
  const n = aplicar(l, x.ok ? x.cambios : []); assert.equal(saldos(n)["ahorro"], -500); assert.equal(n.cuentas["ahorro"]!.cerrada, undefined);
  assert.deepEqual(categoriaDeMas(l, m), []);
  const con = aplicar(l, [...(e.ok ? e.cambios : []), ...ajustarCobros(l, m, 9, true, "otros-ingresos")]); assert.deepEqual(categoriaDeMas(con, { ...m, reparte: [{ id: "a1", monto: 1000 }] }), ["otros-ingresos"]);
});
test("al azar: nada se pierde ni se cubre dos veces", () => {
  let semilla = 7; const az = (n: number) => { semilla = (semilla * 48271) % 2147483647; return semilla % n; };
  for (let v = 0; v < 150; v++) {
    let l = inicio(); const antes = r(l).total;
    for (let i = 0; i < 14; i++) {
      const vivosM = Object.values(l.movimientos).filter(m => !m.borrado), uno = vivosM[az(Math.max(1, vivosM.length))], id = `m${i}`, a = ["a1", "a2"][az(2)]!; let cambios: Cambio[] = [];
      const base = { id, creado: i, fecha: "2026-04-10", cuenta: ["corriente", "efectivo"][az(2)]! };
      const hecho = (m: Movimiento) => { const q = anotar(l, m, HOY); return q.ok ? q.cambios : []; };
      switch (az(5)) {
        case 0: { const t = 300 + az(3000), p = 1 + az(t); cambios = hecho({ ...base, clase: "gasto", categoria: "comida", monto: t, reparte: [{ id: a, monto: p }], ...(az(3) ? {} : { cuenta: "tc" }) }); break; }
        case 1: { const t = 100 + az(3000), cubre = repartoCobro(l, a, t), so = t - cubre.reduce((q, p) => q + p.monto, 0); cambios = hecho({ ...base, clase: "cobro", amigo: a, monto: t, cubre, ...(so && { sobra: so, categoria: "otros-ingresos" }) }); break; }
        case 2: { if (!uno) break; cambios = borrar(l, uno.id, 100 + i, !!az(2), !!az(2)); assert.deepEqual(foto(aplicar(aplicar(l, cambios), comoEstaban(l, cambios))), foto(l)); break; }
        case 3: { const d = Object.values(l.deudas).find(x => !x.borrado); if (d) cambios = hecho({ ...base, clase: "abono", deuda: d.id, monto: 1 + az(d.total) }); break; }
        default: { if (!uno) break; if (uno.clase === "cobro") { const t = 100 + az(3000), z = repartoEditado(l, uno, t); const q = editar(l, { ...uno, monto: t, cubre: z.cubre, sobra: z.sobra, categoria: "otros-ingresos" }, HOY); if (q.ok) cambios = q.cambios; }
          else if (uno.reparte) { const m = { ...uno, reparte: [{ id: uno.reparte[0]!.id, monto: 1 + az(uno.monto) }] }, q = editar(l, m, HOY, ajustarCobros(l, m, 100 + i, !!az(2), "otros-ingresos")); if (q.ok) cambios = q.cambios; } }
      }
      l = aplicar(l, cambios);
      const x = r(l), vs = Object.values(l.movimientos).filter(m => !m.borrado);
      for (const m of vs) if (m.clase === "cobro") assert.equal(m.monto, (m.cubre ?? []).reduce((q, p) => q + p.monto, 0) + (m.sobra ?? 0));
      for (const b of ["a1", "a2"]) for (const y of porCobrar(l, b)) { assert.ok(y.cubierto <= y.monto); }
      for (const d of Object.values(l.deudas)) if (!d.borrado) assert.ok(faltaDeuda(l, d.id) >= 0);
      /* Lo que cambió tu total se explica entero: ingresos, gastos, lo que te deben y lo que debes */
      assert.equal(x.total - antes, x.mes.ingresos - x.mes.gastos - x.teDeben + x.debes);
    }
  }
});

test("cambiar la parte de un amigo que te dio de más (4.4 y 9.5)", () => {
  const l = cobro(pedido(), 2500, { sobra: 500, categoria: "otros-ingresos" }), pon = (monto: number) => ({ ...l.movimientos["pedido"]!, reparte: [{ id: "a1", monto }] });
  const con = (monto: number, real?: boolean) => { const q = editar(l, pon(monto), HOY, real === undefined ? [] : ajustarCobros(l, pon(monto), 9, real, "otros-ingresos")); assert.ok(q.ok); return foto(aplicar(l, q.ok ? q.cambios : [])); };
  assert.deepEqual(deMas(l, pon(1500)), [{ amigo: "a1", pagado: 2500, parte: 1500 }]); assert.equal(deMas(l, pon(2000)).length, 0);
  assert.deepEqual(con(1500, false), [62000, 5500, 1500, 0, 0, 0, 95500]); // "No, me dio $15"
  assert.deepEqual(con(1500, true), [62000, 6500, 1500, 1000, 0, 0, 96500]); // "Sí me dio $25": gané $10
  assert.deepEqual(con(2500), [62000, 6500, 500, 0, 0, 0, 96500]); // su parte era $25: ya no sobra nada
  assert.deepEqual(con(2200), [62000, 6500, 800, 300, 0, 0, 96500]);
});
test("si el gasto y su pago se compensan, la cuenta cerrada sigue cerrada", () => {
  let l = cobro(hacer(inicio(), { id: "pedido", cuenta: "ahorro", monto: 3000, reparte: [{ id: "a1", monto: 2000 }] }), 2000, { cuenta: "ahorro" }); l = hacer(l, { id: "t", clase: "transferencia", cuenta: "ahorro", destino: "corriente", monto: saldos(l)["ahorro"]! }); l = aplicar(l, cerrar(l, "ahorro", HOY)!);
  const m = { ...l.movimientos["pedido"]!, monto: 2500, reparte: [{ id: "a1", monto: 1500 }] }, q = editar(l, m, HOY, ajustarCobros(l, m, 9, false)); assert.ok(q.ok);
  const n = aplicar(l, q.ok ? q.cambios : []); assert.equal(saldos(n)["ahorro"], 0); assert.ok(n.cuentas["ahorro"]!.cerrada);
});

test("borrar uno de dos pagos: lo que sobraba del otro cubre lo que vuelve a faltar (4.4)", () => {
  let l = cobro(pedido(), 1000, { id: "c1" }); l = cobro(l, 1500, { id: "c2", cubre: [{ id: "pedido", monto: 1000 }], sobra: 500, categoria: "otros-ingresos" });
  assert.deepEqual(foto(aplicar(l, borrar(l, "c1", 9))), [62000, 5500, 1000, 0, 500, 0, 95500]);
});

test("primer día, un gasto y \"¿Ya me pagó?\" juntos: cada respuesta vale solo para su movimiento (1.2 y 4.9)", () => {
  const DIA = "2026-04-02", g: Movimiento = { id: "g", clase: "gasto", fecha: DIA, creado: 1, monto: 3000, cuenta: "corriente", categoria: "comida", reparte: [{ id: "a1", monto: 2000 }] }, p: Movimiento = { id: "p", clase: "cobro", fecha: DIA, creado: 2, monto: 2000, cuenta: "efectivo", amigo: "a1", cubre: [{ id: "g", monto: 2000 }] };
  const con = (...inc: string[]) => { let l = inicio(); for (const m of segunRespuestas([g, p], inc) ?? []) { const x = anotar(l, m, HOY); assert.ok(x.ok); l = aplicar(l, x.ok ? x.cambios : []); } return l; };
  /* corriente, efectivo, gasto, ingreso, te deben, debes, total */
  assert.deepEqual(foto(con()), [62000, 6000, 1000, 0, 0, 0, 96000]);
  assert.deepEqual(foto(con("p")), [62000, 4000, 1000, 0, 0, 0, 94000]);
  assert.deepEqual(foto(con("g")), [65000, 6000, 0, 0, 0, 0, 99000]);
  assert.deepEqual(con("g", "p"), inicio()); // nada que guardar
  /* Corregir la nota no mueve la cuenta. Cambiar el día sí: deja de estar incluido */
  const l = con("g"), pon = (mas: Partial<Movimiento>) => { const { incluido: _, ...m } = l.movimientos["g"]!, x = editar(l, { ...m, ...mas }, HOY); assert.ok(x.ok); return aplicar(l, x.ok ? x.cambios : []); };
  assert.deepEqual(foto(pon({ nota: "Pedido" })), foto(l)); assert.equal(pon({ fecha: "2026-04-03" }).movimientos["g"]!.incluido, undefined); assert.equal(saldos(pon({ fecha: "2026-04-03" }))["corriente"], 62000);
  /* Borrar el gasto: ninguna respuesta mueve lo que ya estaba incluido, y "Deshacer" lo deja igual */
  const q = con("p"), no = borrar(q, "g", 9), si = borrar(q, "g", 9, false, true);
  assert.deepEqual(foto(aplicar(q, no)), [65000, 4000, 0, 0, 0, 0, 97000]); assert.deepEqual(foto(aplicar(q, si)), [65000, 4000, 0, 0, 0, 2000, 97000]); assert.deepEqual(foto(aplicar(aplicar(q, si), comoEstaban(q, si))), foto(q));
});
test("con tarjeta: una compra ya incluida no se suma a \"Por pagar\", y el amigo que falta sigue debiendo (1.2)", () => {
  const DIA = "2026-04-02", g: Movimiento = { id: "g", clase: "gasto", fecha: DIA, creado: 1, monto: 3000, cuenta: "tc", categoria: "comida", reparte: [{ id: "a1", monto: 1000 }, { id: "a2", monto: 1000 }] }, p: Movimiento = { id: "p", clase: "cobro", fecha: DIA, creado: 2, monto: 1000, cuenta: "efectivo", amigo: "a1", cubre: [{ id: "g", monto: 1000 }] };
  let l = inicio(); for (const m of segunRespuestas([g, p], ["g"])!) { const x = anotar(l, m, HOY); assert.ok(x.ok); l = aplicar(l, x.ok ? x.cambios : []); }
  assert.equal(saldos(l)["tc"], -12000); assert.deepEqual(porPagar(l, "tc").map(x => x.monto), [12000]); assert.equal(saldos(l)["efectivo"], 5000); assert.equal(r(l).teDeben, 1000);
});
