/* Un gasto fijo o un sueldo que espera: no cuenta hasta que lo confirmas (2.2, 2.3 y 2.10) */
import { useState } from "react";
import { almacen, useEstado, useResumen } from "../estado.ts";
import { codigo } from "../logica/almacen.ts";
import { primerDia } from "../logica/acciones.ts";
import { buscarForma, formas, ultimaForma } from "../logica/calculos.ts";
import { aCentavos, aTexto, formatear } from "../logica/dinero.ts";
import { larga } from "../logica/fechas.ts";
import { extraAlInicio } from "../logica/libro.ts";
import { volver } from "../navegacion/ruta.ts";
import { CampoFecha, CampoMonto, Elegir } from "../piezas/campos.tsx";
import { Cabecera, Monto, Segun, Vacio, turno, useTemblor } from "../piezas/comunes.tsx";
import { Hoja, usePregunta } from "../piezas/Hoja.tsx";
import { usePrimerDia } from "../piezas/PrimerDia.tsx";
import { nombrePendiente } from "./Inicio.tsx";

const nada = () => {};
export function Confirmar({ id }: { id: string }) {
  const { libro: l, hoy, oculto } = useEstado(), r = useResumen(), vivo = r.pendientes.find(x => x.id === id), [p] = useState(vivo), { guardar, pregunta } = usePrimerDia(), { el, temblar } = useTemblor();
  const sueldo = p?.plantilla.clase === "sueldo", lista = formas(l).filter(f => !sueldo || (!f.debito && l.cuentas[f.cuenta]!.tipo !== "credito"));
  const [monto, setMonto] = useState(p ? aTexto(p.resta) : ""), [escrito, setEscrito] = useState(false), [cod] = useState(codigo), [fecha, setFecha] = useState(hoy), [listo, setListo] = useState(false), partes = usePregunta();
  const [ultima] = useState(() => { const u = p && ultimaForma(l, p.plantilla.id); return u ? buscarForma(lista, u.cuenta + (u.debito ? "+debito" : ""))?.id ?? "" : ""; }), [forma, setForma] = useState(ultima);
  if (!p || (!vivo && !listo)) return <><Cabecera titulo="Avisos" /><div className="rueda"><div className="tarjeta vidrio entra"><Vacio titulo="Ya está resuelto" texto="No queda nada por confirmar aquí." /></div></div></>;
  const f = lista.find(x => x.id === forma), nombre = nombrePendiente(p, hoy);

  function anotar(cierra: boolean) {
    partes.ocultar();
    guardar({ id: cod, clase: sueldo ? "ingreso" : "gasto", fecha, creado: almacen.ahora(), monto: aCentavos(monto), cuenta: f!.cuenta, debito: f!.debito, categoria: p!.plantilla.categoria, extra: sueldo && extraAlInicio(p!.plantilla.categoria), plantilla: p!.plantilla.id, mes: p!.mes, cierra },
      { alMal: temblar, alGuardar: () => { setListo(true); volver(); }, texto: `${sueldo ? "Recibido" : "Pagado"}: ${nombre}${oculto ? "" : ", " + formatear(aCentavos(monto))}` });
  }
  function alGuardar() {
    if (listo) return;
    if (!f) { temblar(); almacen.avisar(sueldo ? "Elige dónde lo recibiste" : "Elige con qué lo pagaste", "error"); return; }
    if (!sueldo && aCentavos(monto) > 0 && aCentavos(monto) < p!.resta) partes.abrir(); else anotar(true);
  }
  function esteMesNo() {
    if (listo) return;
    setListo(true); void almacen.guardar([{ t: "saltos", v: { id: p!.id, plantilla: p!.plantilla.id, mes: p!.mes } }]);
    almacen.avisar(`${nombre}: este mes no`, "bien", { accion: { texto: "Deshacer", hacer: () => void almacen.guardar([{ t: "saltos", v: { id: p!.id, plantilla: p!.plantilla.id, mes: p!.mes, borrado: almacen.ahora() } }]) } });
    volver();
  }
  return (
    <>
      <Cabecera titulo={sueldo ? "Por confirmar" : "Gasto fijo"} />
      <div className="rueda con-barra">
        <Segun filas={5}>
          <section className="tarjeta vidrio alto entra" style={turno(0)}>
            <h2 className="nombre">{nombre}</h2><p className="texto-2">{sueldo ? "Llega" : "Se paga"} el {larga(p.fecha)}</p>
            <CampoMonto nombre={sueldo ? "Recibiste" : "Pagaste"} valor={oculto && !escrito ? "" : monto} alCambiar={v => { setEscrito(true); setMonto(v); }} {...(oculto && !escrito && { ayuda: "El monto de siempre" })} />
            <CampoFecha nombre="Fecha" valor={fecha} alCambiar={setFecha} min={f ? primerDia(l, { cuenta: f.cuenta }) : ""} max={hoy} />
          </section>
          <section className="tarjeta vidrio alto entra" style={turno(1)} ref={el}>
            <h2 className="rotulo">{sueldo ? "Recibido en" : "Pagado con"}</h2>
            <Elegir valor={forma} alElegir={setForma} lista={lista.map(x => { const pie = [x.pie, x.id === ultima && "La última vez"].filter(Boolean).join(" · "); return { id: x.id, nombre: x.nombre, ...(pie && { pie }) }; })} />
          </section>
          <button type="button" className="boton claro toca ancho entra" style={turno(2)} onClick={esteMesNo}>Este mes no</button>
        </Segun>
        <div className="muelle vidrio"><button className="boton lleno toca" onClick={alGuardar}>{sueldo ? "Ya lo recibí" : "Ya lo pagué"}</button></div>
      </div>
      <Hoja abierta={partes.abierta} titulo="¿Eso era todo?" alCerrar={partes.cerrar} alSalir={nada}>
        <h2 className="nombre">¿Eso era todo?</h2><p className="texto-2">Pagaste {formatear(aCentavos(monto))} de <Monto v={p.resta} />.</p>
        <div className="acciones una"><button className="boton claro toca" onClick={() => anotar(true)}>Sí, era todo</button><button className="boton claro toca" onClick={() => anotar(false)}>No, faltan <Monto v={p.resta - aCentavos(monto)} /></button></div>
      </Hoja>
      {pregunta}
    </>
  );
}
