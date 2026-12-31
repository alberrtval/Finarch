/* Lista de movimientos. Muestra de 40 en 40 para no hacer esperar a un celular lento */
import { useState } from "react";
import { useEstado } from "../estado.ts";
import { efectos, gastoDe, ingresoDe, miParte, nombreDe, recorrido } from "../logica/calculos.ts";
import { corta } from "../logica/fechas.ts";
import { esCredito } from "../logica/libro.ts";
import type { Movimiento } from "../logica/libro.ts";
import { abrirHoja } from "../navegacion/ruta.ts";
import { Marca, Monto, turno } from "./comunes.tsx";

const TANDA = 40;
export function ListaMovimientos({ movs, desde, pagadas, solo }: { movs: Movimiento[]; solo?: "gasto" | "ingreso"; desde?: string; pagadas?: Set<string> }) {
  const { libro: l } = useEstado(), [cuantos, setCuantos] = useState(TANDA);
  return (
    <>
      <ul className="lista">
        {movs.slice(0, cuantos).map((m, i) => {
          /* En el filtro de gastos, de una transferencia solo sale su comisión (2.14) */
          const comision = solo === "gasto" && !gastoDe(m) ? m.comision ?? 0 : 0;
          /* Dentro de una cuenta importa cuánto cambió ella. En la lista general, una transferencia no suma ni resta */
          const v = m.incluido ? m.monto : desde ? efectos(m).filter(x => x[0] === desde).reduce((s, x) => s + x[1], 0) : comision ? -comision : solo === "gasto" ? -gastoDe(m) : solo === "ingreso" ? ingresoDe(m) : m.clase === "gasto" || m.clase === "abono" ? -m.monto : m.monto, pagada = !!pagadas?.has(m.id);
          const neutro = m.incluido || (!desde && !comision && (m.clase === "transferencia" || m.clase === "pago")), deuda = !pagada && m.clase === "gasto" && !m.incluido && !!desde && esCredito(l.cuentas[m.cuenta]!);
          return (
            <li key={m.id} className={`entra${pagada ? " pagada" : ""}`} style={turno(i % TANDA + 2)}>
              <button type="button" className="toca" onClick={() => abrirHoja("movimiento", m.id)}>
                <span className="dia">{corta(m.fecha)}</span><span className="que">{comision ? "Comisión" : nombreDe(l, m)}{pagada && <i className="etiqueta cambia">Pagado</i>}{m.incluido && <i className="etiqueta">Ya incluido</i>}{m.extra && <i className="etiqueta">Extra</i>}<small className="texto-2">{recorrido(l, m)}{m.reparte && <> · Tu parte <Monto v={miParte(m)} /></>}</small></span>
                <b className={`num${neutro ? "" : v > 0 ? " es-sube" : deuda ? " es-deuda" : ""}`}>{!neutro && <Marca de={v > 0 ? "sube" : deuda ? "deuda" : "baja"} />}<Monto v={v} signo={!neutro} /></b>
              </button>
            </li>
          );
        })}
      </ul>
      {movs.length > cuantos && <button type="button" className="boton claro toca ancho" onClick={() => setCuantos(cuantos + TANDA)}>Ver más</button>}
    </>
  );
}
