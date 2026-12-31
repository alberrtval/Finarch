/* Un movimiento: qué fue, corregirlo o borrarlo */
import { useState } from "react";
import { almacen, useEstado } from "../estado.ts";
import { avisoCuadre, borrar, comoEstaban, deudaAbonada, yaCobrado, yaPagado } from "../logica/acciones.ts";
import { miParte, nombreDe, porCobrar, recorrido } from "../logica/calculos.ts";
import { formatear } from "../logica/dinero.ts";
import { larga } from "../logica/fechas.ts";
import type { AvisoCuadre } from "../logica/acciones.ts";
import { ir } from "../navegacion/ruta.ts";
import { Hoja } from "../piezas/Hoja.tsx";
import { PideCuadre, useATiempo } from "../piezas/PrimerDia.tsx";
import { Monto } from "../piezas/comunes.tsx";

export function HojaMovimiento({ id, abierta, alCerrar, alSalir }: { id: string; abierta: boolean; alCerrar: () => void; alSalir: () => void }) {
  const { libro: l, oculto } = useEstado(), m = l.movimientos[id], pagado = m && !m.borrado ? yaPagado(l, id).reduce((s, p) => s + p.monto, 0) : 0, cobros = m && !m.borrado ? yaCobrado(l, id) : [], cobrado = cobros.reduce((s, p) => s + p.monto + p.mas, 0), quienes = [...new Set(cobros.map(c => l.amigos[c.amigo]?.nombre))], bloquea = m && deudaAbonada(l, m);
  const [tarjeta, setTarjeta] = useState<{ id: string; corregir: boolean } | null>(null), sigue = tarjeta?.id === id ? tarjeta : null; // la primera de dos preguntas ya respondida
  const [aviso, setAviso] = useState<{ id: string; a: AvisoCuadre; corregir: boolean; entraron: boolean } | null>(null), pide = aviso?.id === id ? aviso : null;
  function quitar(corregir: boolean, igual = false, entraron = false) {
    const antes = almacen.estado().libro, cambios = borrar(antes, id, almacen.ahora(), corregir, entraron); if (!cambios.length) return;
    const a = igual ? null : avisoCuadre(antes, cambios); if (a) { setAviso({ id, a, corregir, entraron }); return; }
    void almacen.guardar(cambios); alCerrar();
    const x = antes.movimientos[id]!;
    almacen.avisar(`Borraste ${nombreDe(antes, x)}${oculto ? "" : ", " + formatear(x.monto)}${x.comision ? ", y su comisión" : ""}${x.reparte && !cobros.length ? (x.reparte.length === 1 ? `, y lo que te debía ${antes.amigos[x.reparte[0]!.id]?.nombre}` : ", y lo que te debían") : ""}`, "bien", { accion: { texto: "Deshacer", hacer: () => { void almacen.guardar(comoEstaban(antes, cambios)); almacen.avisar("Listo, volvió"); } } });
  }
  const responder = (corregir: boolean) => (cobrado ? setTarjeta({ id, corregir }) : quitar(corregir));
  return (
    <Hoja abierta={abierta && !!m && !m.borrado} titulo="Movimiento" alCerrar={alCerrar} alSalir={() => { setAviso(null); setTarjeta(null); alSalir(); }}>
      {pide ? <PideCuadre a={pide.a} boton="Borrar igual" alSi={() => quitar(pide.corregir, true, pide.entraron)} alNo={() => { setAviso(null); alCerrar(); }} /> : m && <>
        <h2 className="nombre">{nombreDe(l, m)}</h2>
        <p className="texto-2">{recorrido(l, m)} · {larga(m.fecha)}</p>
        <div className="grande"><b className="num"><Monto v={m.monto} /></b></div>
        {m.incluido && <p className="texto-2">Ya estaba en tu saldo inicial: no cambió tu cuenta</p>}
        {!!m.comision && <p className="texto-2">Más <Monto v={m.comision} /> de comisión</p>}
        {m.reparte && <div className="cambia"><p>Tu parte: <Monto v={miParte(m)} /></p>{m.reparte.map(p => { const x = porCobrar(l, p.id).find(y => y.id === id), falta = x ? x.monto - x.cubierto : 0; return <p key={p.id} className="texto-2">{l.amigos[p.id]?.nombre}: <Monto v={p.monto} />{falta <= 0 ? ", ya te pagó" : x!.cubierto ? <>, faltan <Monto v={falta} /></> : ", te lo debe"}</p>; })}</div>}
        {!!m.sobra && <p className="texto-2"><Monto v={m.sobra} /> de más, cuentan como ingreso</p>}
        {bloquea ? <><p>No se puede borrar: ya abonaste a la deuda “{bloquea.nombre}”, que salió de este pago. Primero borra esos abonos.</p><div className="acciones una"><button className="boton lleno toca" onClick={alCerrar}>Cerrar</button></div></>
        : cobrado > 0 && (!pagado || sigue) ? <PideCobro quienes={quienes} cobrado={cobrado} pagos={cobros.length} alElegir={entraron => quitar(!!sigue?.corregir, false, entraron)} alNo={alCerrar} /> : pagado > 0 ? <>
          <p>Para borrarlo: ya pagaste <Monto v={pagado} /> de esta compra. ¿Ese dinero salió de tu cuenta?</p>
          <div className="acciones una">
            <button className="boton claro toca" onClick={() => responder(true)}>No: borrar y corregir el pago</button>
            <button className="boton claro toca" onClick={() => responder(false)}>Sí: borrar y dejarlo a mi favor</button>
            <button className="boton lleno toca" onClick={alCerrar}>Cancelar</button>
          </div>
        </> : <div className="acciones"><button className="boton claro toca" onClick={() => quitar(false)}>Borrar</button><button className="boton lleno toca" onClick={alCerrar}>Cerrar</button></div>}
        {m.clase !== "ajuste" && <button className="boton claro toca ancho" onClick={() => ir({ pantalla: "editar", id })}>Editar</button>}
      </>}
    </Hoja>
  );
}

function PideCobro({ quienes, cobrado, pagos, alElegir, alNo }: { quienes: (string | undefined)[]; cobrado: number; pagos: number; alElegir: (entraron: boolean) => void; alNo: () => void }) {
  const aTiempo = useATiempo();
  return (
    <div className="cambia">
      <p>Para borrarlo: {quienes.join(" y ")} {quienes.length === 1 ? "te pagó" : "te pagaron"} <Monto v={cobrado} />. ¿Ese dinero entró de verdad?</p>
      <div className="acciones una">
        <button className="boton claro toca" onClick={() => aTiempo(() => alElegir(false))}>No: borrar también {pagos === 1 ? "ese pago" : "esos pagos"}</button>
        <button className="boton claro toca" onClick={() => aTiempo(() => alElegir(true))}>Sí: ahora {quienes.length === 1 ? <>le debo <Monto v={cobrado} /> a {quienes[0]}</> : "les debo ese dinero"}</button>
        <button className="boton lleno toca" onClick={() => aTiempo(alNo)}>Cancelar</button>
      </div>
    </div>
  );
}
