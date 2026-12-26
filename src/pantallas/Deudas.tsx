/* Deudas, la parte pequeña de la etapa 1: anotar lo que falta, abonar y ver cuánto debes (3.1, 3.2 y 3.4) */
import { useState } from "react";
import { almacen, useEstado, useResumen } from "../estado.ts";
import { codigo } from "../logica/almacen.ts";
import { primerDia } from "../logica/acciones.ts";
import { abonado, faltaDeuda, propiasDe } from "../logica/calculos.ts";
import { TOPE, aCentavos, aTexto, formatear } from "../logica/dinero.ts";
import { corta } from "../logica/fechas.ts";
import { categoriaDe, deudasDe, paraAnotar, siguienteOrden } from "../logica/libro.ts";
import type { Cambio, Deuda, Movimiento, Origen } from "../logica/libro.ts";
import { ir, volver } from "../navegacion/ruta.ts";
import { Campo, CampoFecha, CampoLista, CampoMonto, Elegir, Renglon } from "../piezas/campos.tsx";
import { Barra, Cabecera, Contador, Marca, Monto, Segun, Vacio, turno, useTemblor } from "../piezas/comunes.tsx";
import { amigoPorNombre } from "../piezas/Compartir.tsx";
import { ListaMovimientos } from "../piezas/ListaMovimientos.tsx";
import { usePrimerDia } from "../piezas/PrimerDia.tsx";
import { quitarConDeshacer } from "./Fichas.tsx";

const ORIGENES: { id: Origen; nombre: string; pie: string }[] = [
  { id: "prestado", nombre: "Me prestaron dinero", pie: "Devolverlo no es un gasto" },
  { id: "plazos", nombre: "Compré algo a plazos", pie: "Cada abono es un gasto" },
  { id: "parte", nombre: "Alguien pagó mi parte", pie: "Devolverlo no es un gasto" },
];

export function Deudas() {
  const { libro: l } = useEstado(), r = useResumen(), todas = deudasDe(l).map(d => ({ d, falta: faltaDeuda(l, d.id, r.movs) })), abiertas = todas.filter(x => x.falta > 0), pagadas = todas.filter(x => x.falta <= 0);
  const Fila = ({ d, falta }: { d: Deuda; falta: number }) => <Renglon nombre={d.nombre} pie={d.amigo && l.amigos[d.amigo] ? "Le debes a " + l.amigos[d.amigo]!.nombre : ORIGENES.find(o => o.id === d.origen)!.nombre} dato={<Monto v={falta || d.total} />} alTocar={() => ir({ pantalla: "deuda", id: d.id })} />;
  return (
    <>
      <Cabecera titulo="Deudas" />
      <div className="rueda"><Segun filas={4}>
        <section className="tarjeta vidrio alto entra" style={turno(0)}><span className="rotulo">Debes</span><div className="grande"><b className={`num${r.debes ? " es-deuda" : ""}`}><Contador v={r.debes} /></b>{r.debes > 0 && <Marca de="deuda" />}</div><p className="texto-2">Va aparte: no cambia tu total neto. Tus tarjetas no están aquí.</p></section>
        <section className="tarjeta vidrio alto entra" style={turno(1)}>{abiertas.length ? abiertas.map(x => <Fila key={x.d.id} {...x} />) : <Vacio titulo="No debes nada" texto="Si le debes a alguien o compraste algo a plazos, agrégalo aquí." />}</section>
        <button type="button" className="boton claro toca ancho entra" style={turno(2)} onClick={() => ir({ pantalla: "ficha-deuda", id: "nueva" })}>+ Agregar deuda</button>
        {pagadas.length > 0 && <section className="tarjeta vidrio alto entra" style={turno(3)}><h2 className="rotulo">Pagadas</h2>{pagadas.map(x => <Fila key={x.d.id} {...x} />)}</section>}
      </Segun></div>
    </>
  );
}

export function PantallaDeuda({ id }: { id: string }) {
  const { libro: l } = useEstado(), { movs } = useResumen(), d = l.deudas[id]!, falta = faltaDeuda(l, id, movs), ya = abonado(id, movs), abonos = movs.filter(m => m.deuda === id).reverse(), quien = d.amigo ? l.amigos[d.amigo] : undefined, [listo, setListo] = useState(false);
  return (
    <>
      <Cabecera titulo="Deuda" />
      <div className="rueda"><Segun filas={5}>
        <section className="tarjeta vidrio alto entra" style={turno(0)}>
          <h2 className="nombre">{d.nombre}</h2>
          <span className="rotulo">{falta > 0 ? "Debes" : "Pagada"}</span>
          {falta > 0 && <div className="grande"><b className="num es-deuda"><Contador v={falta} /></b><Marca de="deuda" /></div>}
          <p className="texto-2">{quien ? `A ${quien.nombre} · ` : ""}{ORIGENES.find(o => o.id === d.origen)!.nombre} · Desde el {corta(d.desde)}</p>
          {ya > 0 && <div className="cambia"><p>Ya abonaste <Monto v={ya} /> de <Monto v={d.total} />.</p><Barra parte={ya / d.total} /></div>}
          {falta > 0 && <button type="button" className="boton lleno toca ancho" onClick={() => ir({ pantalla: "abonar", id })}>Abonar</button>}
          <button type="button" className="boton claro toca ancho" onClick={() => ir({ pantalla: "ficha-deuda", id })}>Editar</button>
          {/* Con abonos no se borra: se cierra sola al llegar a $0 (9.11). La que nació de un gasto borrado se va con su pago */}
          {!abonos.length && !d.viene && <button type="button" className="boton claro toca ancho" onClick={() => { if (listo) return; setListo(true); quitarConDeshacer([{ t: "deudas", v: { ...d, borrado: almacen.ahora() } }], `Borraste ${d.nombre}`); volver(); }}>Borrar</button>}
          {d.viene && <p className="texto-2 aire">Nació de un gasto compartido que borraste.</p>}
        </section>
        {abonos.length > 0 && <section className="tarjeta vidrio alto entra" style={turno(1)}><h2 className="rotulo">Abonos</h2><ListaMovimientos movs={abonos} /></section>}
      </Segun></div>
    </>
  );
}

export function FichaDeuda({ id }: { id: string }) {
  const { libro: l, hoy, oculto } = useEstado(), { movs } = useResumen(), { el, temblar } = useTemblor(), d = l.deudas[id], ya = d ? abonado(id, movs) : 0, suya = categoriaDe(l, d?.categoria);
  const { tuyas } = paraAnotar(l, "gasto"), cats = [...(suya && !tuyas.some(c => c.id === suya.id) ? [suya] : []), ...tuyas].map(c => ({ id: c.id, nombre: c.nombre }));
  const [nombre, setNombre] = useState(d?.nombre ?? ""), [origen, setOrigen] = useState<Origen | "">(d?.origen ?? ""), [total, setTotal] = useState(d ? aTexto(d.total) : ""), [quien, setQuien] = useState(d?.amigo ? l.amigos[d.amigo]?.nombre ?? "" : ""), [cat, setCat] = useState(d?.categoria ?? cats[0]?.id ?? ""), [listo, setListo] = useState(false);
  const falta = (t: string) => { temblar(); almacen.avisar(t, "error"); };
  function guardar() {
    if (listo) return;
    const monto = d?.viene ? d.total : aCentavos(total);
    if (!nombre.trim()) return falta("Escribe un nombre");
    if (!origen) return falta("Elige de dónde viene");
    if (!monto) return falta("Escribe cuánto falta");
    if (monto > TOPE) return falta("Ese monto es muy alto");
    if (monto < ya) return falta(oculto ? "Es menos de lo que ya abonaste. Primero corrige el abono" : `Ya abonaste ${formatear(ya)}. Primero corrige el abono`);
    const a = quien.trim() ? amigoPorNombre(l, quien) : undefined, { amigo: _, categoria: __, ...resto } = d ?? { id: codigo(), desde: hoy, orden: siguienteOrden(l.deudas) } as Partial<Deuda> & Pick<Deuda, "id" | "desde" | "orden">;
    const cambios: Cambio[] = a && !l.amigos[a.id] ? [{ t: "amigos", v: a }] : [];
    setListo(true);
    void almacen.guardar([...cambios, { t: "deudas", v: { ...resto, nombre: nombre.trim(), origen, total: monto, ...(a && { amigo: a.id }), ...(origen === "plazos" && { categoria: cat }) } }]);
    almacen.avisar("Guardado"); volver();
  }
  return (
    <>
      <Cabecera titulo={d ? "Editar deuda" : "Deuda nueva"} />
      <div className="rueda"><Segun filas={5}><div className="tarjeta vidrio alto entra" ref={el}>
        <Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} ejemplo="Computadora" largo={30} />
        {/* El origen decide si los abonos fueron gasto: con abonos ya no cambia */}
        {ya || d?.viene ? <p className="texto-2 aire">{ORIGENES.find(o => o.id === d!.origen)!.nombre}</p> : <><h2 className="rotulo">De dónde viene</h2><Elegir valor={origen} alElegir={o => setOrigen(o as Origen)} lista={ORIGENES} /></>}
        {!d?.viene && <CampoMonto nombre={d ? "Total que anotaste" : "Falta hoy"} valor={total} alCambiar={setTotal} ayuda={d ? "Sin restar lo que ya abonaste" : "No mueve ninguna de tus cuentas"} />}
        {origen === "plazos" && <CampoLista nombre="Categoría" valor={cat} lista={cats} alCambiar={setCat} />}
        <Campo nombre="A quién, si quieres" valor={quien} alCambiar={setQuien} ejemplo="Amigo 1" largo={30} />
        <div className="acciones una"><button type="button" className="boton lleno toca" onClick={guardar}>Guardar</button></div>
      </div></Segun></div>
    </>
  );
}

/* Abonar lo que quieras, cuando quieras (3.7). edita: corriges un abono */
export function Abonar({ id, edita: e }: { id: string; edita?: Movimiento }) {
  const { libro: l, hoy, oculto } = useEstado(), r = useResumen(), { guardar, pregunta } = usePrimerDia(), { el, temblar } = useTemblor(), d = l.deudas[id]!, falta = faltaDeuda(l, id, r.movs) + (e?.monto ?? 0);
  const cuentas = propiasDe(l, e?.cuenta), [cod] = useState(() => e?.id ?? codigo()), [texto, setTexto] = useState(e ? aTexto(e.monto) : ""), [desde, setDesde] = useState(e?.cuenta ?? ""), [fecha, setFecha] = useState(e?.fecha ?? hoy), [nota, setNota] = useState(e?.nota ?? ""), [listo, setListo] = useState(false), [todo, setTodo] = useState(false), monto = aCentavos(texto);
  function abonar() {
    if (listo) return;
    if (!desde) { temblar(); almacen.avisar("Elige desde qué cuenta", "error"); return; }
    if (monto > falta) { temblar(); almacen.avisar(oculto ? "Es más de lo que falta" : `Solo faltan ${formatear(falta)}`, "error"); return; }
    guardar({ id: cod, clase: "abono", fecha, creado: e?.creado ?? almacen.ahora(), monto, cuenta: desde, deuda: id, nota: nota.trim(), ...(d.origen === "plazos" && { categoria: e?.categoria ?? d.categoria!, ...(e?.tipo && { tipo: e.tipo }) }) },
      { alMal: temblar, alGuardar: () => { setListo(true); volver(); }, ...(e && { edita: e }), texto: e ? "Listo, quedó corregido" : monto === falta ? `Terminaste de pagar ${d.nombre}` : `Abonaste${oculto ? "" : " " + formatear(monto)} a ${d.nombre}` });
  }
  return (
    <>
      <Cabecera titulo={e ? "Editar" : "Abonar"} />
      <div className="rueda con-barra"><Segun filas={5}>
        {!falta && !listo ? <div className="tarjeta vidrio entra"><Vacio titulo="Pagada" texto="Ya no debes nada aquí." /></div> : <>
          <section className="tarjeta vidrio alto entra" style={turno(0)} ref={el}>
            <h2 className="nombre">{d.nombre}</h2><p className="texto-2">Faltan <Monto v={falta} /></p>
            <CampoMonto nombre="Abonas" valor={todo && oculto ? "" : texto} alCambiar={v => { setTodo(false); setTexto(v); }} {...(todo && oculto ? { ayuda: "Todo lo que falta" } : d.origen !== "plazos" && { ayuda: "No cuenta como gasto" })} />
            <button type="button" className="boton claro toca ancho" onClick={() => { setTodo(true); setTexto(aTexto(falta)); }}>Todo lo que falta</button>
          </section>
          <section className="tarjeta vidrio alto entra" style={turno(1)}>
            <h2 className="rotulo">Pagado desde</h2>
            <Elegir valor={desde} alElegir={setDesde} lista={cuentas.map(c => ({ ...c, dato: <b className="num"><Monto v={r.saldo[c.id] ?? 0} /></b> }))} />
            <CampoFecha nombre="Fecha" valor={fecha} alCambiar={setFecha} min={primerDia(l, { cuenta: desde, deuda: id })} max={hoy} />
            {e && <Campo nombre="Nota, si quieres" valor={nota} alCambiar={setNota} largo={80} />}
          </section>
        </>}
      </Segun>
        {(falta > 0 || listo) && <div className="muelle vidrio"><button className="boton lleno toca" onClick={abonar}>{e ? "Guardar cambios" : <>Abonar <Monto v={monto} /></>}</button></div>}
      </div>
      {pregunta}
    </>
  );
}
