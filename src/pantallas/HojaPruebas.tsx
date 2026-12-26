/* Panel solo para probar: aparece abriendo la app con /?pruebas, sobre datos inventados aparte de los tuyos */
import { useState } from "react";
import { almacen, falla, useEstado } from "../estado.ts";
import { demo } from "../logica/demo.ts";
import { Hoja } from "../piezas/Hoja.tsx";
import { Opciones } from "../piezas/comunes.tsx";

const RED: { id: "bien" | "sin" | "falla"; nombre: string }[] = [{ id: "bien", nombre: "Con señal" }, { id: "sin", nombre: "Sin señal" }, { id: "falla", nombre: "Falla" }];
export function HojaPruebas({ abierta, alCerrar, alSalir }: { abierta: boolean; alCerrar: () => void; alSalir: () => void }) {
  const e = useEstado(), [red, setRed] = useState<"bien" | "sin" | "falla">(e.sinSenal ? "sin" : falla.si ? "falla" : "bien");
  const cargar = (que: "demo" | "vacio") => { alCerrar(); void almacen.reemplazar(que === "demo" ? demo(e.hoy) : []); };
  return (
    <Hoja abierta={abierta} titulo="Panel de pruebas" alCerrar={alCerrar} alSalir={alSalir}>
      <h2 className="nombre">Panel de pruebas</h2>
      <p className="texto-2">Datos inventados, guardados aparte de los tuyos. Nada sale a internet.</p>
      <Opciones nombre="Envío" lista={RED} valor={red} alElegir={x => { setRed(x); falla.si = x === "falla"; almacen.senal(x !== "sin"); }} />
      <div className="acciones una">
        <button className="boton claro toca" onClick={() => cargar("demo")}>Cargar datos inventados</button>
        <button className="boton claro toca" onClick={() => cargar("vacio")}>Empezar vacía</button>
        <button className="boton claro toca" onClick={() => { almacen.romper(); alCerrar(); }}>Ver el error de carga</button>
        <button className="boton lleno toca" onClick={alCerrar}>Cerrar</button>
      </div>
    </Hoja>
  );
}
