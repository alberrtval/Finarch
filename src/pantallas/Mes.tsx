import { useLayoutEffect, useRef, useState } from "react";
import { useEstado, useMedidas } from "../estado.ts";
import { formatear } from "../logica/dinero.ts";
import { acumulado, gastado } from "../logica/finanzas.ts";
import type { Datos } from "../logica/finanzas.ts";
import { Barra, Cabecera, Contador, Monto, Segun, Vacio, turno } from "../piezas/comunes.tsx";

export function Mes() {
  const { datos: d } = useEstado(), g = gastado(d), queda = d.presupuesto - g, max = Math.max(1, ...d.categorias.map(c => c.gastado));
  return (
    <>
      <Cabecera titulo={d.mes} />
      <div className="rueda">
        <Segun filas={6}>
          <section className="tarjeta vidrio alto entra" style={turno(0)}>
            <span className="rotulo">Llevas gastado</span>
            <div className="grande"><b className="num"><Contador v={g} /></b><span className="texto-2">de <Monto v={d.presupuesto} /></span></div>
            <p>{queda >= 0 ? "Te quedan " : "Te pasaste "}<Monto v={Math.abs(queda)} /> del presupuesto</p>
          </section>
          {g ? (
            <>
              <section className="tarjeta vidrio alto entra" style={turno(1)}><Grafico d={d} /></section>
              <section className="tarjeta vidrio alto entra" style={turno(2)}>
                <h2 className="rotulo">Por categoría</h2>
                {d.categorias.map((c, i) => <div key={c.id} className="categoria entra" style={turno(i + 3)}><span>{c.nombre}</span><b className="num"><Monto v={c.gastado} /></b><Barra parte={c.gastado / max} i={i + 3} /></div>)}
              </section>
            </>
          ) : <section className="tarjeta vidrio entra" style={turno(1)}><Vacio titulo="Todavía no hay gastos" texto="Cuando anotes el primero, aquí verás tu mes." /></section>}
        </Segun>
      </div>
    </>
  );
}

/* La línea se dibuja al entrar y después sigue al dedo, día por día */
function Grafico({ d }: { d: Datos }) {
  const { ancho, alto } = useMedidas(), { oculto } = useEstado(), a = acumulado(d), n = a.length;
  const [dia, setDia] = useState(n - 1), caja = useRef<HTMLDivElement>(null);
  const W = Math.max(200, Math.min(ancho, 560) - 40), H = Math.round(Math.max(96, Math.min(200, alto * 0.18)));
  const max = Math.max(d.presupuesto, a[n - 1] ?? 0) * 1.1, X = (i: number) => 1 + i / (d.dias - 1) * (W - 2), Y = (v: number) => H - 2 - v / max * (H - 14), tope = Y(d.presupuesto);
  const elegir = (i: number) => setDia(Math.max(0, Math.min(n - 1, i)));
  const seguir = (x: number) => { const r = caja.current!.getBoundingClientRect(); elegir(Math.round((x - r.left - 1) / Math.max(1, r.width - 2) * (d.dias - 1))); };
  useLayoutEffect(() => setDia(x => Math.min(x, n - 1)), [n]);
  const valor = a[dia] ?? 0;
  return (
    <>
      <div className="lectura"><span className="rotulo">{dia === n - 1 ? "Hoy · día " : "Día "}{dia + 1}</span><b className="num"><Monto v={valor} /></b></div>
      <div className="trazo" ref={caja} tabIndex={0} role="slider" aria-label="Gasto acumulado, día por día" aria-valuemin={1} aria-valuemax={n} aria-valuenow={dia + 1}
        aria-valuetext={`Día ${dia + 1}: ${oculto ? "monto oculto" : formatear(valor)}`}
        onPointerDown={e => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura: igual funciona */ } seguir(e.clientX); }}
        onPointerMove={e => { if (e.pointerType !== "mouse" || e.buttons) seguir(e.clientX); }}
        onKeyDown={e => { const p = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (p) { e.preventDefault(); elegir(dia + p); } }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
          <line className="piso" x1="0" x2={W} y1={H - 1.5} y2={H - 1.5} /><line className="limite" x1="0" x2={W} y1={tope} y2={tope} />
          <text x={W} y={tope - 5} textAnchor="end">Presupuesto {oculto ? "" : formatear(d.presupuesto)}</text>
          <path className="linea traza" pathLength={1} d={"M" + a.map((v, i) => X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("L")} />
          <g className="cursor" style={{ transform: `translateX(${X(dia).toFixed(1)}px)` }}><line y1="0" y2={H - 2} /><circle r="4" cy={Y(valor)} /></g>
        </svg>
      </div>
      <div className="eje"><span>Día 1</span><b style={{ left: X(n - 1) / W * 100 + "%" }}>Hoy</b><span>Día {d.dias}</span></div>
    </>
  );
}
