import { almacen, PRUEBAS, useEstado, useResumen } from "../estado.ts";
import { yaAvisa } from "../logica/calculos.ts";
import type { Pendiente } from "../logica/calculos.ts";
import { diaDe, mesDe, nombreMes, tituloMes } from "../logica/fechas.ts";
import { activas, esCredito, tarjetas } from "../logica/libro.ts";
import { abrirHoja, ir } from "../navegacion/ruta.ts";
import { tonoDe } from "../piezas/Anillo.tsx";
import { Marca, Monto, Segun, turno } from "../piezas/comunes.tsx";
import { SinEnviar } from "../piezas/SinEnviar.tsx";
import { Renglon } from "../piezas/campos.tsx";

const vence = (d: number) => (d < 0 ? `Venció hace ${-d} ${d === -1 ? "día" : "días"}` : d === 0 ? "Vence hoy" : d === 1 ? "Vence mañana" : `Vence en ${d} días`);
/* Un pago atrasado lleva su mes en el nombre: "Internet de marzo" (2.2) */
export const nombrePendiente = (p: Pendiente, hoy: string) => p.plantilla.nombre + (p.mes < mesDe(hoy) ? " de " + nombreMes(p.mes) : "");

export function Inicio() {
  const { libro: l, hoy, oculto } = useEstado(), r = useResumen(), avisos = r.pendientes.filter(yaAvisa), cuentas = activas(l);
  return (
    <>
      <header className="cabecera">
        <h1 className="rotulo">{tituloMes(mesDe(hoy), hoy)} · día {diaDe(hoy)}</h1>
        <span className="cabecera-fin">
          <SinEnviar />
          {PRUEBAS && <button className="icono toca" onClick={() => abrirHoja("pruebas")} aria-label="Panel de pruebas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h9m5 0h2M4 16h2m5 0h9" /><circle cx="15.500" cy="8" r="2.500" /><circle cx="8.500" cy="16" r="2.500" /></svg></button>}
          <button className="icono ojo toca" onClick={almacen.alternarOculto} aria-pressed={oculto} aria-label="Ocultar montos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="2.800" /><path className="tacha" pathLength={1} d="M4 4l16 16" /></svg></button>
          <button className="icono toca" onClick={() => ir({ pantalla: "perfil" })} aria-label="Perfil"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.500" r="3.700" /><path d="M4.500 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6" /></svg></button>
        </span>
      </header>
      <div className="lugar-anillo" />
      <div className="rueda con-barra">
        <Segun filas={4}>
          <div className={`tarjeta vidrio cuadro entra${cuentas.length % 2 ? " impar" : ""}`} style={turno(0)}>
            {cuentas.map(c => {
              const s = r.saldo[c.id] ?? 0, debe = esCredito(c) && s < 0, dia = esCredito(c) && !s;
              return (
                <button key={c.id} className="celda toca" onClick={() => ir({ pantalla: "cuenta", id: c.id })}>
                  <i className="muestra" data-tono={dia ? "al-dia" : tonoDe(l, c)} /><span className="rotulo">{c.nombre}</span>
                  <b className={`num${debe ? " es-deuda" : ""}`}>{dia ? <span key="dia" className="monto">Al día</span> : <>{debe && <Marca de="deuda" />}<Monto v={s} /></>}</b>
                </button>
              );
            })}
          </div>
          {(avisos.length > 0 || r.avisosTarjeta.length > 0) && (
            <section className="tarjeta vidrio alto entra" style={turno(1)}>
              <h2 className="rotulo">Avisos</h2>
              {avisos.map(p => <Renglon key={p.id} nombre={nombrePendiente(p, hoy)} pie={p.plantilla.clase === "sueldo" ? "Por confirmar" : vence(p.dias)} dato={<Monto v={p.resta} />} alTocar={() => ir({ pantalla: "confirmar", id: p.id })} />)}
              {r.avisosTarjeta.map(t => <Renglon key={t.cuenta} nombre={t.nombre} pie={t.dias < 0 ? vence(t.dias) : t.dias === 0 ? "Se paga hoy" : t.dias === 1 ? "Se paga mañana" : `Se paga en ${t.dias} días`} dato={<Monto v={t.debe} />} alTocar={() => ir({ pantalla: "pagar", id: t.cuenta })} />)}
            </section>
          )}
          <div className="tarjeta vidrio entra" style={turno(2)}>
            {tarjetas(l).filter(t => (r.saldo[t.id] ?? 0) < 0).map(t => <div key={t.id} className="fila cambia"><div><span className="rotulo">Por pagar · {t.nombre}</span><b className="num es-deuda"><Marca de="deuda" /><Monto v={-r.saldo[t.id]!} /></b></div><button className="boton claro toca" onClick={() => ir({ pantalla: "pagar", id: t.id })}>Pagar</button></div>)}
            <button className="fila mes toca" onClick={() => ir({ pantalla: "mes" })}>
              <span className="rotulo">Llevas gastado</span><span className="texto-2 de"><b className="num"><Monto v={r.mes.gastos} /></b> ›</span>
            </button>
            {/* "Aparte" (1.14): no cambia el total neto */}
            {r.debes > 0 && <button className="fila toca cambia" onClick={() => ir({ pantalla: "deudas" })}><span className="rotulo">Aparte: debes</span><span className="texto-2 de"><b className="num"><Monto v={r.debes} /></b> ›</span></button>}
            {r.teDeben > 0 && <button className="fila toca cambia" onClick={() => ir({ pantalla: "amigos" })}><span className="rotulo">Te deben</span><span className="texto-2 de"><b className="num"><Monto v={r.teDeben} /></b> ›</span></button>}
            <button className="fila toca" onClick={() => ir({ pantalla: "movimientos" })}><span className="rotulo">Movimientos</span><span className="texto-2">Ver todos ›</span></button>
          </div>
        </Segun>
        <div className="muelle vidrio"><button className="boton lleno toca" onClick={() => ir({ pantalla: "anotar" })}>Anotar</button></div>
      </div>
    </>
  );
}
