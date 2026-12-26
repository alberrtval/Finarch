import { useMemo, useState } from "react";
import { almacen, useEstado } from "../estado.ts";
import { aCentavos, escrito, formatear, teclear } from "../logica/dinero.ts";
import { cuentaDe } from "../logica/finanzas.ts";
import { irAInicio } from "../navegacion/ruta.ts";
import { Cabecera, Opciones, Segun, turno, useTemblor } from "../piezas/comunes.tsx";

const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "borrar"];

export function Anotar() {
  const { datos: d, carga } = useEstado();
  const [texto, setTexto] = useState(""), [cat, setCat] = useState(d.categorias[0]!.id), [desde, setDesde] = useState(d.cuentas[0]!.id), [listo, setListo] = useState(false);
  const { el, temblar } = useTemblor();
  const cats = useMemo(() => d.categorias.map(c => ({ id: c.id, nombre: c.nombre })), [d.categorias]), cuentas = useMemo(() => d.cuentas.map(c => ({ id: c.id, nombre: c.corto })), [d.cuentas]);

  function guardar() {
    if (listo) return; // doble toque: solo cuenta el primero
    const r = almacen.anotar(aCentavos(texto), cat, desde);
    if (!r.ok) {
      temblar();
      almacen.avisar(r.motivo === "saldo" ? `En ${cuentaDe(d, desde)?.corto} no alcanza` : r.motivo === "alto" ? "Ese monto es muy alto" : r.motivo === "monto" ? "Escribe un monto" : "Elige una opción", "error");
      return;
    }
    setListo(true);
    almacen.avisar(`Anotado: ${formatear(aCentavos(texto))} en ${d.categorias.find(c => c.id === cat)!.nombre}`);
    irAInicio();
  }
  return (
    <>
      <Cabecera titulo="Anotar un gasto" />
      <div className="rueda con-barra">
        <Segun filas={6}>
          <div className="tarjeta vidrio alto entra" style={turno(0)}>
            {/* Lo que escribes siempre se ve, aunque los montos estén ocultos (11.7) */}
            <div className="escrito" ref={el}><span className="rotulo">Monto</span><b className={`num${texto ? "" : " vacio"}`} aria-live="polite"><span key={texto} className="cifra">{escrito(texto)}</span></b></div>
            <Opciones nombre="Categoría" lista={cats} valor={cat} alElegir={setCat} />
            <Opciones nombre="Pagado con" lista={cuentas} valor={desde} alElegir={setDesde} />
          </div>
          <div className="tarjeta vidrio teclas entra" style={turno(1)}>
            {TECLAS.map(k => (
              <button key={k} onClick={() => setTexto(x => teclear(x, k))} aria-label={k === "borrar" ? "Borrar" : k === "." ? "Punto" : undefined}>
                <span>{k === "borrar" ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-5-6zM12.500 9.500l5 5M17.500 9.500l-5 5" /></svg> : k}</span>
              </button>
            ))}
          </div>
        </Segun>
        {carga === "lista" && <div className="muelle vidrio"><button className="boton lleno toca" onClick={guardar}>Guardar gasto</button></div>}
      </div>
    </>
  );
}
