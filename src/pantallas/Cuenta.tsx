import { useEstado, useMedidas, useResumen } from "../estado.ts";
import { historial, porPagar } from "../logica/calculos.ts";
import { tocadas } from "../logica/acciones.ts";
import { esCredito } from "../logica/libro.ts";
import { ir } from "../navegacion/ruta.ts";
import { tonoDe } from "../piezas/Anillo.tsx";
import { Cabecera, Contador, Marca, Segun, Vacio, turno } from "../piezas/comunes.tsx";
import { ListaMovimientos } from "../piezas/ListaMovimientos.tsx";

export const TIPO = { corriente: "Cuenta corriente", ahorro: "Cuenta de ahorro", prepago: "Prepago", efectivo: "En mano", credito: "Tarjeta de crédito" };

export function Cuenta({ id }: { id: string }) {
  const { libro: l, hoy } = useEstado(), r = useResumen(), { ancho } = useMedidas(), c = l.cuentas[id]!, cr = esCredito(c), s = r.saldo[id] ?? 0, debe = cr && s < 0;
  const movs = r.movs.filter(m => tocadas(m).includes(id)).reverse(), pagadas = new Set(cr ? porPagar(l, id, r.movs).filter(x => x.cubierto >= x.monto).map(x => x.id) : []);
  /* Línea fina con el saldo de los últimos días */
  const h = historial(l, id, hoy, r.movs).map(v => (cr ? -v : v)), W = Math.max(200, Math.min(ancho, 560) - 40), H = 40, lo = Math.min(...h), hi = Math.max(...h);
  const y = (v: number) => (hi === lo ? H / 2 : H - 2 - (v - lo) / (hi - lo) * (H - 4)).toFixed(1);
  const linea = h.length > 1 ? `M0 ${y(h[0]!)}` + h.slice(1).map((v, i) => `H${((i + 1) / (h.length - 1) * W).toFixed(1)}V${y(v)}`).join("") : "";
  return (
    <>
      <Cabecera titulo={TIPO[c.tipo]} />
      <div className="rueda">
        <Segun filas={6}>
          <section className="tarjeta vidrio alto entra" style={turno(0)}>
            <h2 className="nombre">{c.nombre}</h2>
            <span className="rotulo">{!cr ? "Saldo" : debe ? "Por pagar" : s ? "A tu favor" : "Al día"}</span>
            <div className="grande"><b className={`num${debe ? " es-deuda" : ""}`}><Contador v={cr ? Math.abs(s) : s} /></b>{debe && <Marca de="deuda" />}</div>
            {cr && !s && <p className="cambia">No debes nada en esta tarjeta.</p>}
            {linea && <svg className="historia" data-tono={tonoDe(l, c)} viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true"><path className="traza" pathLength={1} d={linea} /></svg>}
            {debe && <button className="boton lleno toca" onClick={() => ir({ pantalla: "pagar", id })}>Pagar</button>}
            {!c.cerrada && <button className="boton claro toca ancho" onClick={() => ir({ pantalla: "cuadrar", id })}>Cuadrar</button>}
          </section>
          <section className="tarjeta vidrio alto entra" style={turno(1)}>
            {movs.length ? <><h2 className="rotulo">{cr ? "Compras y pagos" : "Movimientos"}</h2><ListaMovimientos movs={movs} desde={id} pagadas={pagadas} /></>
              : <Vacio titulo="Todavía no hay movimientos" texto="Lo que anotes en esta cuenta sale aquí." />}
          </section>
        </Segun>
      </div>
    </>
  );
}
