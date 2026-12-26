import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useEstado, useMedidas, useResumen } from "../estado.ts";
import { formatear } from "../logica/dinero.ts";
import { resumenMes } from "../logica/calculos.ts";
import type { ResumenMes } from "../logica/calculos.ts";
import { mesDe, sumarMes, tituloMes } from "../logica/fechas.ts";
import { perfilDe } from "../logica/libro.ts";
import { Barra, Cabecera, Contador, Monto, Segun, Vacio, turno } from "../piezas/comunes.tsx";

/* El mes sencillo (7.2, vista de mes). El presupuesto y las comparaciones llegan con la etapa 4 */
export function Mes() {
  const { libro: l, hoy } = useEstado(), { movs } = useResumen(), este = mesDe(hoy), [mes, setMes] = useState(este);
  const m = useMemo(() => resumenMes(l, mes, hoy, movs), [l, mes, hoy, movs]), primero = mesDe(perfilDe(l).inicio ?? hoy), max = Math.max(1, ...m.categorias.map(c => c.gastado)), aparte = m.ingresosExtra || m.gastosExtra || m.ajustes;
  const Linea = ({ n, v, signo = false }: { n: string; v: number; signo?: boolean }) => <div className="linea-mes"><span>{n}</span><b className="num"><Monto v={v} signo={signo} /></b></div>;
  return (
    <>
      <Cabecera titulo="Tu mes" />
      <div className="rueda">
        <Segun filas={6}>
          <section className="tarjeta vidrio alto entra" style={turno(0)}>
            <div className="paso-mes"><button className="icono toca" disabled={mes <= primero} onClick={() => setMes(sumarMes(mes, -1))} aria-label="Mes anterior"><svg viewBox="0 0 24 24"><path d="M14.500 6l-6 6 6 6" /></svg></button><h2 key={mes} className="nombre monto">{tituloMes(mes, hoy)}</h2><button className="icono toca" disabled={mes >= este} onClick={() => setMes(sumarMes(mes, 1))} aria-label="Mes siguiente"><svg viewBox="0 0 24 24"><path d="M9.500 6l6 6-6 6" /></svg></button></div>
            <span className="rotulo">{mes === este ? "Llevas gastado" : "Gastaste"}</span>
            <div className="grande"><b className="num"><Contador v={m.gastos} /></b></div>
            {m.incompleto && <p className="texto-2">Mes incompleto: empezaste a mitad de mes.</p>}
          </section>
          <section className="tarjeta vidrio alto entra" style={turno(1)}>
            <Linea n="Ingresos normales" v={m.ingresos} /><Linea n="Gastos normales" v={-m.gastos} /><Linea n="Ahorro del mes" v={m.ahorro} />
            {aparte ? <><h2 className="rotulo sub-mes">Aparte</h2>{!!m.ingresosExtra && <Linea n="Ingresos extraordinarios" v={m.ingresosExtra} signo />}{!!m.gastosExtra && <Linea n="Gastos extraordinarios" v={-m.gastosExtra} />}{!!m.ajustes && <Linea n="Ajustes de saldo" v={m.ajustes} signo />}</> : null}
            <div className="total-mes"><Linea n="Resultado del mes" v={m.resultado} /></div>
          </section>
          {m.gastos ? (
            <div key={mes} className="grupo-mes">
              <section className="tarjeta vidrio alto entra" style={turno(2)}><Grafico m={m} esHoy={mes === este} /></section>
              <section className="tarjeta vidrio alto entra" style={turno(3)}>
                <h2 className="rotulo">En qué gastaste</h2>
                {m.categorias.map((c, i) => <div key={c.id} className="categoria entra" style={turno(i + 3)}><span>{c.nombre}</span><b className="num"><Monto v={c.gastado} /></b><Barra parte={c.gastado / max} i={i + 3} /></div>)}
              </section>
            </div>
          ) : <section className="tarjeta vidrio entra" style={turno(2)}><Vacio titulo="Todavía no hay gastos" texto="Cuando anotes uno en este mes, aquí lo verás." /></section>}
        </Segun>
      </div>
    </>
  );
}

/* La línea se dibuja al entrar y después sigue al dedo, día por día */
function Grafico({ m, esHoy }: { m: ResumenMes; esHoy: boolean }) {
  const { ancho, alto } = useMedidas(), { oculto } = useEstado(), a = useMemo(() => { let s = 0; return m.porDia.map(v => (s += v)); }, [m.porDia]), n = a.length;
  const [dia, setDia] = useState(n - 1), caja = useRef<HTMLDivElement>(null);
  const W = Math.max(200, Math.min(ancho, 560) - 40), H = Math.round(Math.max(96, Math.min(200, alto * 0.18)));
  const max = Math.max(1, a[n - 1] ?? 0) * 1.1, X = (i: number) => 1 + i / (m.dias - 1) * (W - 2), Y = (v: number) => H - 2 - v / max * (H - 14);
  const elegir = (i: number) => setDia(Math.max(0, Math.min(n - 1, i)));
  const seguir = (x: number) => { const r = caja.current!.getBoundingClientRect(); elegir(Math.round((x - r.left - 1) / Math.max(1, r.width - 2) * (m.dias - 1))); };
  useLayoutEffect(() => setDia(x => Math.min(x, n - 1)), [n]);
  const valor = a[Math.min(dia, n - 1)] ?? 0;
  return (
    <>
      <div className="lectura"><span className="rotulo">{esHoy && dia === n - 1 ? "Hoy · día " : "Día "}{dia + 1}</span><b className="num"><Monto v={valor} /></b></div>
      <div className="trazo" ref={caja} tabIndex={0} role="slider" aria-label="Gasto acumulado, día por día" aria-valuemin={1} aria-valuemax={n} aria-valuenow={dia + 1}
        aria-valuetext={`Día ${dia + 1}: ${oculto ? "monto oculto" : formatear(valor)}`}
        onPointerDown={e => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sin captura: igual funciona */ } seguir(e.clientX); }}
        onPointerMove={e => { if (e.pointerType !== "mouse" || e.buttons) seguir(e.clientX); }}
        onKeyDown={e => { const p = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (p) { e.preventDefault(); elegir(dia + p); } }}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
          <line className="piso" x1="0" x2={W} y1={H - 1.5} y2={H - 1.5} />
          <path className="linea traza" pathLength={1} d={"M" + (n > 1 ? a : [0, ...a]).map((v, i) => X(i).toFixed(1) + " " + Y(v).toFixed(1)).join("L")} />
          <g className="cursor" style={{ transform: `translateX(${X(dia).toFixed(1)}px)` }}><line y1="0" y2={H - 2} /><circle r="4" cy={Y(valor)} /></g>
        </svg>
      </div>
      <div className="eje"><span>Día 1</span>{esHoy && n > 3 && n < m.dias - 3 && <b style={{ left: X(n - 1) / W * 100 + "%" }}>Hoy</b>}<span>Día {m.dias}</span></div>
    </>
  );
}
