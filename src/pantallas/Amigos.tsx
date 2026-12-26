/* "Te deben": lo que hay entre tú y cada amigo (4.13), y "Me pagó" (4.9) */
import { useState } from "react";
import { almacen, useEstado, useResumen } from "../estado.ts";
import { codigo } from "../logica/almacen.ts";
import { amigoEnUso, nombreRepetido, primerDia } from "../logica/acciones.ts";
import { faltaDe, faltaDeuda, porCobrar, propiasDe, repartoCobro, repartoEditado, ultimoCobro } from "../logica/calculos.ts";
import type { PorPagar } from "../logica/calculos.ts";
import { aCentavos, aTexto, formatear } from "../logica/dinero.ts";
import { corta } from "../logica/fechas.ts";
import { amigosDe, categoriaDe, deudasDe, extraAlInicio, paraAnotar } from "../logica/libro.ts";
import type { Movimiento } from "../logica/libro.ts";
import { abrirHoja, ir, volver } from "../navegacion/ruta.ts";
import { Campo, CampoFecha, CampoLista, CampoMonto, Elegir, Renglon } from "../piezas/campos.tsx";
import { Cabecera, Contador, Monto, Segun, Vacio, turno, useTemblor } from "../piezas/comunes.tsx";
import { ListaMovimientos } from "../piezas/ListaMovimientos.tsx";
import { usePrimerDia } from "../piezas/PrimerDia.tsx";
import { quitarConDeshacer } from "./Fichas.tsx";

const ESTADO = (x: PorPagar) => (x.cubierto >= x.monto ? "Saldado" : x.cubierto ? "Parcial" : "Pendiente"); // 4.2

export function Amigos() {
  const { libro: l } = useEstado(), r = useResumen(), lista = amigosDe(l);
  return (
    <>
      <Cabecera titulo="Te deben" />
      <div className="rueda"><Segun filas={4}>
        <section className="tarjeta vidrio alto entra" style={turno(0)}><span className="rotulo">Te deben</span><div className="grande"><b className="num"><Contador v={r.teDeben} /></b></div><p className="texto-2">Va aparte: no cambia tu total neto.</p></section>
        <section className="tarjeta vidrio alto entra" style={turno(1)}>
          {lista.length ? lista.map(a => { const falta = faltaDe(porCobrar(l, a.id, r.movs)), debes = deudasDe(l).filter(d => d.amigo === a.id).reduce((s, d) => s + faltaDeuda(l, d.id, r.movs), 0); return <Renglon key={a.id} nombre={a.nombre} pie={falta ? "Te debe" : debes ? "Le debes" : "No se deben nada"} dato={<Monto v={falta || debes} />} alTocar={() => ir({ pantalla: "amigo", id: a.id })} />; })
            : <Vacio titulo="Nadie te debe" texto="Al anotar un gasto, marca “Gasto compartido” y lo de tu amigo sale aquí." />}
        </section>
      </Segun></div>
    </>
  );
}

export function PantallaAmigo({ id }: { id: string }) {
  const { libro: l } = useEstado(), { movs } = useResumen(), { el, temblar } = useTemblor(), a = l.amigos[id]!, cosas = porCobrar(l, id, movs), falta = faltaDe(cosas), deudas = deudasDe(l).filter(d => d.amigo === id);
  const [nombre, setNombre] = useState(a.nombre), [cambia, setCambia] = useState(false), [listo, setListo] = useState(false), debes = deudas.reduce((s, d) => s + faltaDeuda(l, d.id, movs), 0);
  const entre = movs.filter(m => m.amigo === id || deudas.some(d => d.id === m.deuda)).reverse();
  function renombrar() {
    if (!nombre.trim() || nombreRepetido(l.amigos, nombre, id)) { temblar(); almacen.avisar(nombre.trim() ? "Ya tienes un amigo con ese nombre" : "Escribe un nombre", "error"); return; }
    void almacen.guardar([{ t: "amigos", v: { ...a, nombre: nombre.trim() } }]); setCambia(false); almacen.avisar("Guardado");
  }
  return (
    <>
      <Cabecera titulo="Amigo" />
      <div className="rueda"><Segun filas={5}>
        <section className="tarjeta vidrio alto entra" style={turno(0)}>
          <h2 className="nombre">{a.nombre}</h2>
          <span className="rotulo">{falta ? "Te debe" : "No te debe nada"}</span>
          {falta > 0 && <div className="grande"><b className="num"><Contador v={falta} /></b></div>}
          {debes > 0 && <p>Le debes <Monto v={debes} />.</p>}
          {falta > 0 && <button type="button" className="boton lleno toca ancho" onClick={() => ir({ pantalla: "cobrar", id })}>Me pagó</button>}
          {cambia ? <div className="cambia" ref={el}><Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} largo={30} /><button type="button" className="boton claro toca ancho" onClick={renombrar}>Guardar nombre</button></div> : <button type="button" className="boton claro toca ancho" onClick={() => setCambia(true)}>Cambiar nombre</button>}
          {(listo || !amigoEnUso(l, id)) && <button type="button" className="boton claro toca ancho" onClick={() => { if (listo) return; setListo(true); quitarConDeshacer([{ t: "amigos", v: { ...a, borrado: almacen.ahora() } }], `Borraste a ${a.nombre}`); volver(); }}>Borrar</button>}
        </section>
        {cosas.length > 0 && <section className="tarjeta vidrio alto entra" style={turno(1)}><h2 className="rotulo">Lo que pagaste por {a.nombre}</h2>{[...cosas].reverse().map(x => <Renglon key={x.id} nombre={x.nombre} pie={`${corta(x.fecha)} · ${ESTADO(x)}${x.cubierto && x.cubierto < x.monto ? ", falta una parte" : ""}`} dato={<Monto v={x.cubierto >= x.monto ? x.monto : x.monto - x.cubierto} />} alTocar={() => abrirHoja("movimiento", x.id)} />)}</section>}
        {deudas.length > 0 && <section className="tarjeta vidrio alto entra" style={turno(2)}><h2 className="rotulo">Lo que le debes</h2>{deudas.map(d => { const f = faltaDeuda(l, d.id, movs); return <Renglon key={d.id} nombre={d.nombre} pie={f ? "Falta" : "Pagada"} dato={<Monto v={f || d.total} />} alTocar={() => ir({ pantalla: "deuda", id: d.id })} />; })}</section>}
        {entre.length > 0 && <section className="tarjeta vidrio alto entra" style={turno(3)}><h2 className="rotulo">Pagos entre ustedes</h2><ListaMovimientos movs={entre} /></section>}
      </Segun></div>
    </>
  );
}

/* "Me pagó". edita: corriges un pago que ya anotaste (9.8) */
export function Cobrar({ id, edita: e }: { id: string; edita?: Movimiento }) {
  const { libro: l, hoy, oculto } = useEstado(), { movs } = useResumen(), { guardar, pregunta } = usePrimerDia(), { el, temblar } = useTemblor(), a = l.amigos[id]!;
  const [cod] = useState(() => e?.id ?? codigo()), otros = movs.filter(m => m.id !== cod), lista = porCobrar(l, id, otros).filter(x => x.cubierto < x.monto), falta = faltaDe(lista);
  /* Lo que de este pago ya es una deuda tuya (9.6) se queda como está */
  const fijas = (e?.cubre ?? []).filter(p => l.deudas[p.id]), fijo = fijas.reduce((s, p) => s + p.monto, 0);
  const cuentas = propiasDe(l, e?.cuenta), antes = e?.cubre?.map(p => p.id) ?? [];
  const [marcadas, setMarcadas] = useState<string[]>(antes), [texto, setTexto] = useState(e ? aTexto(e.monto) : ""), [escrito, setEscrito] = useState(!!e), [en, setEn] = useState(e?.cuenta ?? ultimoCobro(l)), [fecha, setFecha] = useState(e?.fecha ?? hoy), [nota, setNota] = useState(e?.nota ?? ""), [cat, setCat] = useState(e?.categoria ?? ""), [listo, setListo] = useState(false);
  const suma = lista.filter(x => marcadas.includes(x.id)).reduce((s, x) => s + x.monto - x.cubierto, 0), monto = escrito ? aCentavos(texto) : suma || falta, mismas = !!e && marcadas.length === antes.length && antes.every(x => marcadas.includes(x));
  /* Al corregir sin cambiar lo marcado, lo que ya cubría se queda (9.8) */
  const { cubre, sobra } = mismas ? repartoEditado(l, e!, monto) : (() => { const n = repartoCobro(l, id, Math.max(0, monto - fijo), marcadas, otros); return { cubre: [...n, ...fijas], sobra: Math.max(0, monto - fijo - n.reduce((s, p) => s + p.monto, 0)) }; })();
  const suya = e?.sobra ? categoriaDe(l, e.categoria) : undefined, tuyas = paraAnotar(l, "ingreso").tuyas;
  const cats = [{ id: "", nombre: "Elige" }, ...[...(suya && !tuyas.some(c => c.id === suya.id) ? [suya] : []), ...tuyas].map(c => ({ id: c.id, nombre: c.nombre }))];
  function cobrar() {
    if (listo) return;
    if (!en) { temblar(); almacen.avisar("Elige dónde lo recibiste", "error"); return; }
    if (monto < fijo) { temblar(); almacen.avisar(`${oculto ? "Parte" : formatear(fijo)} de este pago ya es una deuda tuya`, "error"); return; }
    if (sobra && !cat) { temblar(); almacen.avisar("Elige en qué categoría entra lo que sobra", "error"); return; }
    guardar({ id: cod, clase: "cobro", fecha, creado: e?.creado ?? almacen.ahora(), monto, cuenta: en, amigo: id, nota: nota.trim(), cubre, ...(sobra && { sobra, categoria: cat, extra: e?.sobra && cat === e.categoria ? !!e.extra : extraAlInicio(cat) }) },
      { alMal: temblar, alGuardar: () => { setListo(true); volver(); }, ...(e && { edita: e }), texto: e ? "Listo, quedó corregido" : `${a.nombre} te pagó${oculto ? "" : " " + formatear(monto)}` });
  }
  return (
    <>
      <Cabecera titulo={e ? "Editar" : "Me pagó"} />
      <div className="rueda con-barra"><Segun filas={5}>
        {!falta && !listo && !e ? <div className="tarjeta vidrio entra"><Vacio titulo="Al día" texto={`${a.nombre} no te debe nada.`} /></div> : <>
          <section className="tarjeta vidrio alto entra" style={turno(0)}>
            <h2 className="nombre">{a.nombre}</h2><span className="rotulo">Te debe</span>
            {lista.map(x => <button type="button" key={x.id} className="eleccion toca" role="checkbox" aria-checked={marcadas.includes(x.id)} onClick={() => { setMarcadas(marcadas.includes(x.id) ? marcadas.filter(y => y !== x.id) : [...marcadas, x.id]); }}><i /><span>{x.nombre}<small className="texto-2">{corta(x.fecha)}{x.cubierto > 0 && " · falta una parte"}</small></span><b className="num"><Monto v={x.monto - x.cubierto} /></b></button>)}
            {lista.length > 1 && <p className="texto-2 aire">Si no marcas nada, cubre primero lo más antiguo.</p>}
          </section>
          <section className="tarjeta vidrio alto entra" style={turno(1)} ref={el}>
            <CampoMonto nombre="Te dio" valor={escrito ? texto : oculto ? "" : aTexto(monto)} alCambiar={v => { setEscrito(true); setTexto(v); }} {...(oculto && !escrito && { ayuda: suma ? "Todo lo que marcaste" : "Todo lo que te debe" })} />
            {sobra > 0 && <div className="cambia"><p>Te dio <Monto v={sobra} /> de más. Eso es un ingreso.</p><CampoLista nombre="Categoría" valor={cat} lista={cats} alCambiar={setCat} /></div>}
            <h2 className="rotulo">Recibido en</h2>
            <Elegir valor={en} alElegir={setEn} lista={cuentas} />
            <CampoFecha nombre="Fecha" valor={fecha} alCambiar={setFecha} min={en ? primerDia(l, { cuenta: en }) : ""} max={hoy} />
            {e && <Campo nombre="Nota, si quieres" valor={nota} alCambiar={setNota} largo={80} />}
          </section>
        </>}
      </Segun>
        {(falta > 0 || listo || e) && <div className="muelle vidrio"><button className="boton lleno toca" onClick={cobrar}>{e ? "Guardar cambios" : <>Me pagó <Monto v={monto} /></>}</button></div>}
      </div>
      {pregunta}
    </>
  );
}
