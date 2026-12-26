/* Lista de movimientos. Muestra de 40 en 40 para no hacer esperar a un celular lento */
import { useState } from "react";
import { useEstado } from "../estado.ts";
import { efectos, nombreDe, recorrido } from "../logica/calculos.ts";
import { corta } from "../logica/fechas.ts";
import { esCredito } from "../logica/libro.ts";
import type { Movimiento } from "../logica/libro.ts";
import { abrirHoja } from "../navegacion/ruta.ts";
import { Marca, Monto, turno } from "./comunes.tsx";

const TANDA = 40;
export function ListaMovimientos({ movs, desde, pagadas, soloGastos = false }: { movs: Movimiento[]; soloGastos?: boolean; desde?: string; pagadas?: Set<string> }) {
  const { libro: l } = useEstado(), [cuantos, setCuantos] = useState(TANDA);
  return (
    <>
      <ul className="lista">
        {movs.slice(0, cuantos).map((m, i) => {
          /* En el filtro de gastos, de una transferencia solo sale su comisión (2.14) */
          const comision = soloGastos && m.clase !== "gasto" ? m.comision ?? 0 : 0;
          /* Dentro de una cuenta importa cuánto cambió ella. En la lista general, una transferencia no suma ni resta */
          const v = desde ? efectos(m).filter(x => x[0] === desde).reduce((s, x) => s + x[1], 0) : comision ? -comision : m.clase === "gasto" ? -m.monto : m.monto, pagada = !!pagadas?.has(m.id);
          const neutro = !desde && !comision && (m.clase === "transferencia" || m.clase === "pago"), deuda = !pagada && m.clase === "gasto" && !!desde && esCredito(l.cuentas[m.cuenta]!);
          return (
            <li key={m.id} className={`entra${pagada ? " pagada" : ""}`} style={turno(i % TANDA + 2)}>
              <button type="button" className="toca" onClick={() => abrirHoja("movimiento", m.id)}>
                <span className="dia">{corta(m.fecha)}</span><span className="que">{comision ? "Comisión" : nombreDe(l, m)}{pagada && <i className="etiqueta cambia">Pagado</i>}{m.extra && <i className="etiqueta">Extra</i>}<small className="texto-2">{recorrido(l, m)}</small></span>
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
