/* Un movimiento: qué fue, corregirlo o borrarlo */
import { useState } from "react";
import { almacen, useEstado } from "../estado.ts";
import { avisoCuadre, borrar, comoEstaban, yaPagado } from "../logica/acciones.ts";
import { nombreDe, recorrido } from "../logica/calculos.ts";
import { formatear } from "../logica/dinero.ts";
import { larga } from "../logica/fechas.ts";
import type { AvisoCuadre } from "../logica/acciones.ts";
import { ir } from "../navegacion/ruta.ts";
import { Hoja } from "../piezas/Hoja.tsx";
import { PideCuadre } from "../piezas/PrimerDia.tsx";
import { Monto } from "../piezas/comunes.tsx";

export function HojaMovimiento({ id, abierta, alCerrar, alSalir }: { id: string; abierta: boolean; alCerrar: () => void; alSalir: () => void }) {
  const { libro: l, oculto } = useEstado(), m = l.movimientos[id], pagado = m && !m.borrado ? yaPagado(l, id).reduce((s, p) => s + p.monto, 0) : 0;
  const [aviso, setAviso] = useState<{ id: string; a: AvisoCuadre; corregir: boolean } | null>(null), pide = aviso?.id === id ? aviso : null;
  function quitar(corregir: boolean, igual = false) {
    const antes = almacen.estado().libro, cambios = borrar(antes, id, almacen.ahora(), corregir); if (!cambios.length) return;
    const a = igual ? null : avisoCuadre(antes, cambios); if (a) { setAviso({ id, a, corregir }); return; }
    void almacen.guardar(cambios); alCerrar();
    const x = antes.movimientos[id]!;
    almacen.avisar(`Borraste ${nombreDe(antes, x)}${oculto ? "" : ", " + formatear(x.monto)}${x.comision ? ", y su comisión" : ""}`, "bien", { accion: { texto: "Deshacer", hacer: () => { void almacen.guardar(comoEstaban(antes, cambios)); almacen.avisar("Listo, volvió"); } } });
  }
  return (
    <Hoja abierta={abierta && !!m && !m.borrado} titulo="Movimiento" alCerrar={alCerrar} alSalir={() => { setAviso(null); alSalir(); }}>
      {pide ? <PideCuadre a={pide.a} boton="Borrar igual" alSi={() => quitar(pide.corregir, true)} alNo={() => { setAviso(null); alCerrar(); }} /> : m && <>
        <h2 className="nombre">{nombreDe(l, m)}</h2>
        <p className="texto-2">{recorrido(l, m)} · {larga(m.fecha)}</p>
        <div className="grande"><b className="num"><Monto v={m.monto} /></b></div>
        {!!m.comision && <p className="texto-2">Más <Monto v={m.comision} /> de comisión</p>}
        {pagado > 0 ? <>
          <p>Para borrarlo: ya pagaste <Monto v={pagado} /> de esta compra. ¿Ese dinero salió de tu cuenta?</p>
          <div className="acciones una">
            <button className="boton claro toca" onClick={() => quitar(true)}>No: borrar y corregir el pago</button>
            <button className="boton claro toca" onClick={() => quitar(false)}>Sí: borrar y dejarlo a mi favor</button>
            <button className="boton lleno toca" onClick={alCerrar}>Cancelar</button>
          </div>
        </> : <div className="acciones"><button className="boton claro toca" onClick={() => quitar(false)}>Borrar</button><button className="boton lleno toca" onClick={alCerrar}>Cerrar</button></div>}
        {m.clase !== "ajuste" && <button className="boton claro toca ancho" onClick={() => ir({ pantalla: "editar", id })}>Editar</button>}
      </>}
    </Hoja>
  );
}
