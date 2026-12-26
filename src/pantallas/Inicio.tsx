import { almacen, useEstado } from "../estado.ts";
import { formatear } from "../logica/dinero.ts";
import { deuda, esCredito, gastado, saldoDe, tarjetaDe } from "../logica/finanzas.ts";
import { abrirHoja, ir } from "../navegacion/ruta.ts";
import { Barra, Marca, Monto, Segun, turno } from "../piezas/comunes.tsx";
import { SinEnviar } from "../piezas/SinEnviar.tsx";

export function Inicio() {
  const { datos: d, oculto } = useEstado(), debe = deuda(d), t = tarjetaDe(d), g = gastado(d);
  return (
    <>
      <header className="cabecera">
        <h1 className="rotulo">{d.mes} · día {d.hoy}</h1>
        <span className="cabecera-fin">
          <SinEnviar />
          <button className="icono toca" onClick={() => abrirHoja("pruebas")} aria-label="Panel de pruebas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h9m5 0h2M4 16h2m5 0h9" /><circle cx="15.500" cy="8" r="2.500" /><circle cx="8.500" cy="16" r="2.500" /></svg></button>
          <button className="icono ojo toca" onClick={almacen.alternarOculto} aria-pressed={oculto} aria-label="Ocultar montos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="2.800" /><path className="tacha" pathLength={1} d="M4 4l16 16" /></svg></button>
        </span>
      </header>
      <div className="lugar-anillo" />
      <div className="rueda con-barra">
        <Segun filas={4}>
          <div className="tarjeta vidrio cuadro entra" style={turno(0)}>
            {d.cuentas.map(c => {
              const cr = esCredito(c), s = saldoDe(d, c.id);
              return (
                <button key={c.id} className="celda toca" onClick={() => ir({ pantalla: "cuenta", id: c.id })}>
                  <i className="muestra" data-tono={cr && !s ? "al-dia" : c.tono} /><span className="rotulo">{c.corto}</span>
                  <b className={`num${cr && s ? " es-deuda" : ""}`}>{cr && !s ? <span key="dia" className="monto">Al día</span> : <>{cr && <Marca de="deuda" />}<Monto v={cr ? -s : s} /></>}</b>
                </button>
              );
            })}
          </div>
          <div className="tarjeta vidrio entra" style={turno(1)}>
            {t && (debe > 0
              ? <div key="debe" className="fila cambia"><div><span className="rotulo">Por pagar · {t.corto}</span><b className="num es-deuda"><Marca de="deuda" /><Monto v={debe} /></b></div><button className="boton claro toca" onClick={() => abrirHoja("pagar")}>Ya pagué</button></div>
              : <div key="dia" className="fila cambia"><div><span className="rotulo">{t.corto}</span><b className="num es-sube"><svg className="visto" viewBox="0 0 24 24" aria-hidden="true"><path className="traza" pathLength={1} d="M5 12.500l4.500 4.500L19 7.500" /></svg>Al día</b></div><span className="texto-2">No debes nada</span></div>)}
            <button className="fila mes toca" onClick={() => ir({ pantalla: "mes" })}>
              <span className="rotulo">Llevas gastado</span><span className="texto-2 de"><b className="num"><Monto v={g} /></b><span className={formatear(g).length > 8 ? "si-cabe" : ""}> de <Monto v={d.presupuesto} /></span> ›</span>
              <Barra parte={g / d.presupuesto} i={2} />
            </button>
          </div>
        </Segun>
        <div className="muelle vidrio"><button className="boton lleno toca" onClick={() => ir({ pantalla: "anotar" })}>Anotar un gasto</button></div>
      </div>
    </>
  );
}
