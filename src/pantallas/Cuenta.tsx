import { useEstado, useMedidas } from "../estado.ts";
import { cuentaDe, esCredito, saldoDe } from "../logica/finanzas.ts";
import { abrirHoja } from "../navegacion/ruta.ts";
import { Cabecera, Contador, Marca, Monto, Segun, Vacio, turno } from "../piezas/comunes.tsx";

const TIPO = { cuenta: "Cuenta", efectivo: "En mano", credito: "Tarjeta de crédito" };

export function Cuenta({ id }: { id: string }) {
  const { datos: d } = useEstado(), { ancho } = useMedidas(), c = cuentaDe(d, id)!, cr = esCredito(c), s = saldoDe(d, id), movs = d.movimientos[id] ?? [];
  /* Línea fina con el saldo de los últimos días */
  const h = [...(d.historial[id] ?? []), s], W = Math.max(200, Math.min(ancho, 560) - 40), H = 40, lo = Math.min(...h), hi = Math.max(...h);
  const y = (v: number) => (hi === lo ? H / 2 : H - 2 - (v - lo) / (hi - lo) * (H - 4)).toFixed(1);
  const linea = `M0 ${y(h[0]!)}` + h.slice(1).map((v, i) => `H${((i + 1) / (h.length - 1) * W).toFixed(1)}V${y(v)}`).join("");
  return (
    <>
      <Cabecera titulo={TIPO[c.tipo]} />
      <div className="rueda">
        <Segun filas={6}>
          <section className="tarjeta vidrio alto entra" style={turno(0)}>
            <h2 className="nombre">{c.nombre}</h2>
            <span className="rotulo">{!cr ? "Saldo" : s ? "Por pagar" : "Al día"}</span>
            <div className="grande"><b className={`num${cr && s ? " es-deuda" : ""}`}><Contador v={s} /></b>{cr && s > 0 && <Marca de="deuda" />}</div>
            {cr && !s && <p className="cambia">No debes nada en esta tarjeta.</p>}
            {h.length > 1 && <svg className="historia" data-tono={c.tono} viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true"><path className="traza" pathLength={1} d={linea} /></svg>}
            {cr && s > 0 && <button className="boton lleno toca" onClick={() => abrirHoja("pagar")}>Ya pagué</button>}
          </section>
          <section className="tarjeta vidrio alto entra" style={turno(1)}>
            {movs.length ? (
              <>
                <h2 className="rotulo">{cr ? "Compras y pagos" : "Movimientos"}</h2>
                <ul className="lista">
                  {movs.map((m, i) => (
                    <li key={m.id} className={`entra${m.pagada ? " pagada" : ""}`} style={turno(i + 2)}>
                      <span className="dia">{m.dia}</span><span>{m.nombre}{m.pagada && <i className="etiqueta cambia">Pagado</i>}</span>
                      <b className={`num${m.valor > 0 ? " es-sube" : cr && !m.pagada ? " es-deuda" : ""}`}><Marca de={m.valor > 0 ? "sube" : cr && !m.pagada ? "deuda" : "baja"} /><Monto v={m.valor} signo /></b>
                    </li>
                  ))}
                </ul>
              </>
            ) : <Vacio titulo="Todavía no hay movimientos" texto="Lo que anotes en esta cuenta sale aquí." />}
          </section>
        </Segun>
      </div>
    </>
  );
}
