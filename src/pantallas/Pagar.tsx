/* "Ya pagué" (1.10): cuánto y desde dónde. No es un gasto: el gasto ya contó el día de la compra */
import { useState } from "react";
import { almacen, useEstado, useResumen } from "../estado.ts";
import { codigo } from "../logica/almacen.ts";
import { primerDia } from "../logica/acciones.ts";
import { formas, porPagar, reparto } from "../logica/calculos.ts";
import { aCentavos, formatear } from "../logica/dinero.ts";
import { corta } from "../logica/fechas.ts";
import { volver } from "../navegacion/ruta.ts";
import { CampoFecha, CampoMonto, Elegir } from "../piezas/campos.tsx";
import { Cabecera, Monto, Segun, Vacio, turno, useTemblor } from "../piezas/comunes.tsx";
import { usePrimerDia } from "../piezas/PrimerDia.tsx";

type Cuanto = "todo" | "marcado" | "otro";
export function Pagar({ id }: { id: string }) {
  const { libro: l, hoy, oculto } = useEstado(), r = useResumen(), t = l.cuentas[id]!, debe = Math.max(0, -(r.saldo[id] ?? 0)), { guardar, pregunta } = usePrimerDia(), { el, temblar } = useTemblor();
  const [marcadas, setMarcadas] = useState<string[]>([]), [cuanto, setCuanto] = useState<Cuanto>("todo"), [otro, setOtro] = useState(""), [desde, setDesde] = useState(""), [fecha, setFecha] = useState(hoy), [listo, setListo] = useState(false), [cod] = useState(codigo);
  const lista = porPagar(l, id, r.movs).filter(x => x.cubierto < x.monto), suma = lista.filter(x => marcadas.includes(x.id)).reduce((s, x) => s + x.monto - x.cubierto, 0);
  const monto = cuanto === "todo" ? debe : cuanto === "marcado" ? suma : aCentavos(otro), cuentas = formas(l, false);
  function pagar() {
    if (listo) return;
    if (!desde) { temblar(); almacen.avisar("Elige desde qué cuenta", "error"); return; }
    if (!monto && cuanto === "marcado") { temblar(); almacen.avisar("Marca al menos una compra", "error"); return; }
    guardar({ id: cod, clase: "pago", fecha, creado: almacen.ahora(), monto, cuenta: desde, destino: id, cubre: reparto(l, id, monto, cuanto === "todo" ? [] : marcadas, r.movs) },
      { alMal: temblar, alGuardar: () => { setListo(true); volver(); }, texto: `Pagaste ${oculto ? "la tarjeta" : formatear(monto)} desde ${l.cuentas[desde]?.nombre}` });
  }
  return (
    <>
      <Cabecera titulo="Ya pagué" />
      <div className="rueda con-barra">
        <Segun filas={6}>
          {!debe && !listo ? <div className="tarjeta vidrio entra"><Vacio titulo="Al día" texto="No debes nada en esta tarjeta." /></div> : <>
            <section className="tarjeta vidrio alto entra" style={turno(0)}>
              <h2 className="nombre">{t.nombre}</h2><span className="rotulo">Por pagar</span>
              {lista.map(x => <button type="button" key={x.id} className="eleccion toca" role="checkbox" aria-checked={marcadas.includes(x.id)} onClick={() => { const m = marcadas.includes(x.id) ? marcadas.filter(y => y !== x.id) : [...marcadas, x.id]; setMarcadas(m); if (cuanto === "todo" && m.length) setCuanto("marcado"); if (!m.length && cuanto === "marcado") setCuanto("todo"); }}><i /><span>{x.nombre}<small className="texto-2">{corta(x.fecha)}{x.cubierto > 0 && " · falta una parte"}</small></span><b className="num"><Monto v={x.monto - x.cubierto} /></b></button>)}
            </section>
            <section className="tarjeta vidrio alto entra" style={turno(1)}>
              <h2 className="rotulo">¿Cuánto pagaste?</h2>
              <Elegir valor={cuanto} alElegir={c => setCuanto(c as Cuanto)} lista={[{ id: "todo", nombre: "Todo", dato: <b className="num"><Monto v={debe} /></b> }, { id: "marcado", nombre: "Solo lo que marqué", dato: <b className="num"><Monto v={suma} /></b> }, { id: "otro", nombre: "Otro monto" }]} />
              {cuanto === "otro" && <div className="cambia"><CampoMonto nombre="Pagaste" valor={otro} alCambiar={setOtro} {...(monto > debe && { ayuda: "Lo que sobra queda a tu favor en la tarjeta" })} /></div>}
            </section>
            <section className="tarjeta vidrio alto entra" style={turno(2)} ref={el}>
              <h2 className="rotulo">Pagado desde</h2>
              <Elegir valor={desde} alElegir={setDesde} lista={cuentas.map(c => ({ id: c.id, nombre: c.nombre, dato: <b className="num"><Monto v={r.saldo[c.id] ?? 0} /></b> }))} />
              <CampoFecha nombre="Fecha" valor={fecha} alCambiar={setFecha} min={primerDia(l, { cuenta: desde || id, destino: id })} max={hoy} />
            </section>
          </>}
        </Segun>
        {(debe > 0 || listo) && <div className="muelle vidrio"><button className="boton lleno toca" onClick={pagar}>Ya pagué <Monto v={monto} /></button></div>}
      </div>
      {pregunta}
    </>
  );
}
