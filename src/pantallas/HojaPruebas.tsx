/* Panel solo para probar el esqueleto. No va en la app final */
import { useState } from "react";
import { almacen, useEstado } from "../estado.ts";
import { leerModo, leerVidrio, ponerModo, ponerVidrio } from "../navegacion/ajustes.ts";
import type { Modo } from "../navegacion/ajustes.ts";
import { fundir } from "../navegacion/viaje.ts";
import { Hoja } from "../piezas/Hoja.tsx";
import { Opciones } from "../piezas/comunes.tsx";

const MODOS: { id: Modo; nombre: string }[] = [{ id: "auto", nombre: "Automático" }, { id: "claro", nombre: "Claro" }, { id: "oscuro", nombre: "Oscuro" }];
const SI_NO: { id: "si" | "no"; nombre: string }[] = [{ id: "si", nombre: "Encendido" }, { id: "no", nombre: "Apagado" }];
const DATOS: { id: "demo" | "vacio" | "error"; nombre: string }[] = [{ id: "demo", nombre: "Con datos" }, { id: "vacio", nombre: "Vacía" }, { id: "error", nombre: "Error" }];
const RED: { id: "bien" | "sin" | "falla"; nombre: string }[] = [{ id: "bien", nombre: "Con señal" }, { id: "sin", nombre: "Sin señal" }, { id: "falla", nombre: "Falla" }];

export function HojaPruebas({ abierta, alCerrar, alSalir }: { abierta: boolean; alCerrar: () => void; alSalir: () => void }) {
  const e = useEstado(), [modo, setModo] = useState(leerModo), [vidrio, setVidrio] = useState(leerVidrio);
  return (
    <Hoja abierta={abierta} titulo="Panel de pruebas" alCerrar={alCerrar} alSalir={alSalir}>
      <h2 className="nombre">Panel de pruebas</h2>
      <p className="texto-2">Solo para probar: no va en la app final. Los datos son inventados y nada sale a internet.</p>
      <Opciones nombre="Modo" lista={MODOS} valor={modo} alElegir={m => { setModo(m); fundir(() => ponerModo(m)); }} />
      <Opciones nombre="Vidrio" lista={SI_NO} valor={vidrio ? "si" : "no"} alElegir={v => { setVidrio(v === "si"); ponerVidrio(v === "si"); }} />
      <Opciones nombre="Datos" lista={DATOS} valor={e.carga === "error" ? "error" : e.origen} alElegir={x => { if (x === "error") almacen.romper(); else almacen.cargar(x); alCerrar(); }} />
      <Opciones nombre="Envío" lista={RED} valor={e.sinSenal ? "sin" : e.falla ? "falla" : "bien"} alElegir={x => { almacen.fallar(x === "falla"); almacen.senal(x !== "sin"); }} />
      <div className="acciones una"><button className="boton claro toca" onClick={alCerrar}>Cerrar</button></div>
    </Hoja>
  );
}
