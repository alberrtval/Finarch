/* El primer día no se bloquea: la app pregunta si eso pasó después de anotar tu saldo (1.2) */
import { useState } from "react";
import { almacen } from "../estado.ts";
import { MENSAJE, anotar, avisoCuadre, editar, esPrimerDia, tocadas } from "../logica/acciones.ts";
import type { AvisoCuadre } from "../logica/acciones.ts";
import { formatear } from "../logica/dinero.ts";
import { larga } from "../logica/fechas.ts";
import { nombreDe, saldos } from "../logica/calculos.ts";
import { aplicar, esCredito } from "../logica/libro.ts";
import type { Cambio, Libro, Movimiento } from "../logica/libro.ts";
import { Hoja, usePregunta } from "./Hoja.tsx";
import { Monto } from "./comunes.tsx";

type Extra = { alMal: () => void; alGuardar: () => void; texto: string; ademas?: (l: Libro) => Cambio[]; edita?: Movimiento };
const nada = () => {};

export function usePrimerDia() {
  const [espera, setEspera] = useState<{ m: Movimiento; x: Extra; cuadre?: AvisoCuadre } | null>(null), hoja = usePregunta();
  const probar = (m: Movimiento, x: Extra) => { const e = almacen.estado(); return (x.edita ? editar : anotar)(e.libro, m, e.hoy); };
  function guardar(m: Movimiento, x: Extra, igual = false) {
    const e = almacen.estado(), r = probar(m, x);
    if (!r.ok) { hoja.cerrar(); x.alMal(); almacen.avisar(MENSAJE[r.motivo], "error"); return; }
    const cuadre = x.edita && !igual ? avisoCuadre(e.libro, r.cambios) : null;
    if (cuadre) { setEspera({ m, x, cuadre }); hoja.abrir(); return; }
    void almacen.guardar([...r.cambios, ...(x.ademas?.(aplicar(e.libro, r.cambios)) ?? [])]);
    /* Si el saldo no alcanza, avisa y no bloquea (0.6) */
    const l = almacen.estado().libro, s = saldos(l), corta = tocadas(m).map(c => l.cuentas[c]!).find(c => !esCredito(c) && (s[c.id] ?? 0) < 0);
    almacen.avisar(corta ? `${x.texto}. ${corta.nombre} quedó en ${formatear(s[corta.id]!)}` : x.texto, "bien", corta ? { dura: 5000 } : {});
    x.alGuardar();
  }
  return {
    guardar(m: Movimiento, x: Extra) {
      const l = almacen.estado().libro, a = x.edita;
      /* Al corregir solo se vuelve a preguntar si cambió la fecha o la cuenta */
      if (probar(m, x).ok && esPrimerDia(l, m) && !(a && a.fecha === m.fecha && tocadas(a).join() === tocadas(m).join())) { setEspera({ m, x }); hoja.abrir(); } else guardar(m, x);
    },
    pregunta: <Hoja abierta={hoja.abierta} titulo={espera?.cuadre ? "Ya habías cuadrado" : "¿Fue después?"} alCerrar={hoja.cerrar} alSalir={nada}>{espera?.cuadre ? <PideCuadre a={espera.cuadre} boton="Guardar igual" alSi={() => { hoja.ocultar(); guardar(espera.m, espera.x, true); }} alNo={hoja.cerrar} /> : espera && <Contenido m={espera.m}
      alSi={() => { hoja.ocultar(); guardar(espera.m, espera.x); }} alNo={() => { hoja.cerrar(); almacen.avisar("No se guardó: ya estaba incluido"); }} />}</Hoja>,
  };
}
/* Aviso por un cuadre (9.4): no bloquea */
export function PideCuadre({ a, boton, alSi, alNo }: { a: AvisoCuadre; boton: string; alSi: () => void; alNo: () => void }) {
  const q = a.cuenta.cuadre!, [nace] = useState(() => performance.now()); // un doble toque no debe responder solo
  return (
    <>
      <h2 className="nombre">Ya habías cuadrado</h2>
      <p>El {larga(q.fecha)}, {a.cuenta.nombre} cuadró en <Monto v={q.saldo} />. Con este cambio, ese día quedaría en <Monto v={a.queda} />.</p>
      <div className="acciones una"><button className="boton claro toca" onClick={() => { if (performance.now() - nace > 350) alSi(); }}>{boton}</button><button className="boton lleno toca" onClick={alNo}>Cancelar</button></div>
    </>
  );
}
function Contenido({ m, alSi, alNo }: { m: Movimiento; alSi: () => void; alNo: () => void }) {
  const l = almacen.estado().libro, c = tocadas(m).map(x => l.cuentas[x]!).find(x => x.desde === m.fecha)!, debe = esCredito(c);
  return (
    <>
      <h2 className="nombre">{nombreDe(l, m)}, {formatear(m.monto)}</h2>
      <p className="texto-2">Ese día anotaste que {debe ? "debías" : "tenías"} {formatear(c.inicial!)} en {c.nombre}.</p>
      <p>¿Esto fue después?</p>
      <div className="acciones una"><button className="boton lleno toca" onClick={alSi}>Fue después: guardar</button><button className="boton claro toca" onClick={alNo}>Ya estaba incluido: no guardar</button></div>
    </>
  );
}
