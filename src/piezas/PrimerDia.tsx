/* El primer día no se bloquea: la app pregunta si eso pasó después de anotar tu saldo (1.2) */
import { useState } from "react";
import { almacen } from "../estado.ts";
import { MENSAJE, ajustarCobros, anotar, avisoCuadre, categoriaDeMas, deMas, editar, esPrimerDia, mismoSitio, segunRespuestas, tocadas } from "../logica/acciones.ts";
import type { AvisoCuadre, DeMas, Hecho } from "../logica/acciones.ts";
import { formatear } from "../logica/dinero.ts";
import { larga } from "../logica/fechas.ts";
import { nombreDe, saldos } from "../logica/calculos.ts";
import { aplicar, categoriaDe, esCredito, paraAnotar } from "../logica/libro.ts";
import type { Cambio, Libro, Movimiento } from "../logica/libro.ts";
import { Hoja, usePregunta } from "./Hoja.tsx";
import { Elegir } from "./campos.tsx";
import { Monto } from "./comunes.tsx";

type Extra = { alMal: () => void; alGuardar: () => void; texto: string; ademas?: (l: Libro) => Cambio[]; edita?: Movimiento;
  previos?: Cambio[]; tambien?: Movimiento[]; // amigos nuevos, y los pagos de "¿Ya me pagó?" que se guardan en el mismo paso (4.9)
  arreglo?: Cambio[] }; // cómo quedan los pagos si bajaste la parte de un amigo (9.5)
const nada = () => {};
/* Un doble toque no debe responder solo: los primeros toques de una pregunta que acaba de salir no cuentan */
export function useATiempo() { const [nace] = useState(() => performance.now()); return (f: () => void) => { if (performance.now() - nace > 350) f(); }; }

export function usePrimerDia() {
  const [espera, setEspera] = useState<{ m: Movimiento; x: Extra; cuadre?: AvisoCuadre; demas?: DeMas[]; faltan?: Movimiento[]; incluidos?: string[] } | null>(null), hoja = usePregunta();
  function probar(m: Movimiento, x: Extra): Hecho {
    const { libro, hoy } = almacen.estado(); let cambios = [...(x.previos ?? [])];
    for (const [i, y] of [m, ...(x.tambien ?? [])].entries()) {
      const l = aplicar(libro, cambios), r = !i && x.edita ? editar(l, y, hoy, x.arreglo) : anotar(l, y, hoy); if (!r.ok) return r;
      cambios = [...cambios, ...r.cambios];
    }
    return { ok: true, cambios };
  }
  function guardar(m: Movimiento, x: Extra, igual = false) {
    const e = almacen.estado(), r = probar(m, x);
    if (!r.ok) { hoja.cerrar(); x.alMal(); almacen.avisar(MENSAJE[r.motivo], "error"); return; }
    const demas = x.edita && !x.arreglo ? deMas(e.libro, m) : [];
    if (demas.length) { setEspera({ m, x, demas }); hoja.abrir(); return; }
    const cuadre = x.edita && !igual ? avisoCuadre(e.libro, r.cambios) : null;
    if (cuadre) { setEspera({ m, x, cuadre }); hoja.abrir(); return; }
    void almacen.guardar([...r.cambios, ...(x.ademas?.(aplicar(e.libro, r.cambios)) ?? [])]);
    /* Si el saldo no alcanza, avisa y no bloquea (0.6) */
    const l = almacen.estado().libro, s = saldos(l), corta = (m.incluido ? [] : tocadas(m)).map(c => l.cuentas[c]!).find(c => !esCredito(c) && (s[c.id] ?? 0) < 0);
    almacen.avisar(corta ? `${x.texto}. ${corta.nombre} quedó en ${e.oculto ? "negativo" : formatear(s[corta.id]!)}` : x.texto, "bien", corta ? { dura: 5000 } : {});
    x.alGuardar();
  }
  /* Con "¿Ya me pagó?", cada respuesta vale solo para su movimiento (1.2 y 4.9) */
  function responder(incluido: boolean) {
    const { m, x, faltan, incluidos = [] } = espera!, van = incluido ? [...incluidos, faltan![0]!.id] : incluidos, resto = faltan!.slice(1), juntos = !!x.tambien?.length;
    if (resto.length && (juntos || !incluido)) { setEspera({ ...espera!, faltan: resto, incluidos: van }); return; }
    const r = segunRespuestas([m, ...(x.tambien ?? [])], van);
    if (!r) { hoja.cerrar(); almacen.avisar("No se guardó nada: ya estaba incluido"); return; }
    hoja.ocultar(); guardar(r[0]!, { ...x, tambien: r.slice(1) });
  }
  return {
    guardar(m: Movimiento, x: Extra) {
      const l = almacen.estado().libro, a = x.edita, faltan = [m, ...(x.tambien ?? [])].filter(y => esPrimerDia(l, y)); // la pregunta sale con cada movimiento de ese día (1.2)
      /* Al corregir solo se vuelve a preguntar si cambió la fecha o la cuenta */
      if (probar(m, x).ok && faltan.length && !(a && mismoSitio(a, m))) { setEspera({ m, x, faltan }); hoja.abrir(); } else guardar(m, x);
    },
    pregunta: <Hoja abierta={hoja.abierta} titulo={espera?.demas ? "Ya te había pagado" : espera?.cuadre ? "Ya habías cuadrado" : "¿Fue después?"} alCerrar={hoja.cerrar} alSalir={nada}>{espera?.demas ? <PideDeMas lista={espera.demas} l={almacen.estado().libro} fijas={categoriaDeMas(almacen.estado().libro, espera.m)} alElegir={(real, cat) => { hoja.ocultar(); guardar(espera.m, { ...espera.x, arreglo: ajustarCobros(almacen.estado().libro, espera.m, almacen.ahora(), real, cat) }); }} alNo={hoja.cerrar} /> : espera?.cuadre ? <PideCuadre a={espera.cuadre} boton="Guardar igual" alSi={() => { hoja.ocultar(); guardar(espera.m, espera.x, true); }} alNo={hoja.cerrar} /> : espera?.faltan?.[0] && <Contenido key={espera.faltan[0].id} m={espera.faltan[0]} previos={espera.x.previos ?? []} juntos={!!espera.x.tambien?.length} alSi={() => responder(false)} alNo={() => responder(true)} />}</Hoja>,
  };
}
/* Aviso por un cuadre (9.4): no bloquea */
export function PideCuadre({ a, boton, alSi, alNo }: { a: AvisoCuadre; boton: string; alSi: () => void; alNo: () => void }) {
  const q = a.cuenta.cuadre!, aTiempo = useATiempo();
  return (
    <>
      <h2 className="nombre">Ya habías cuadrado</h2>
      <p>El {larga(q.fecha)}, {a.cuenta.nombre} cuadró en <Monto v={q.saldo} />. Con este cambio, ese día quedaría en <Monto v={a.queda} />.</p>
      <div className="acciones una"><button className="boton claro toca" onClick={() => aTiempo(alSi)}>{boton}</button><button className="boton lleno toca" onClick={alNo}>Cancelar</button></div>
    </>
  );
}
/* Bajaste la parte de un amigo por debajo de lo que ya te dio (9.5): no bloquea, pregunta */
function PideDeMas({ lista, l, fijas, alElegir, alNo }: { lista: DeMas[]; l: Libro; fijas: string[]; alElegir: (real: boolean, categoria?: string) => void; alNo: () => void }) {
  const [elige, setElige] = useState(false), aTiempo = useATiempo(), uno = lista.length === 1 ? lista[0]! : null, total = lista.reduce((s, x) => s + x.pagado - x.parte, 0);
  if (elige) return <PideCategoria total={total} l={l} alElegir={c => alElegir(true, c)} alNo={alNo} />;
  return (
    <>
      <h2 className="nombre">Ya te había pagado</h2>
      {lista.map(x => <p key={x.amigo}>{l.amigos[x.amigo]?.nombre} aparece pagándote <Monto v={x.pagado} />, pero ahora le tocan <Monto v={x.parte} />.</p>)}
      {fijas.length > 0 && <p className="texto-2">Si te lo dio, entra en {fijas.map(c => categoriaDe(l, c)?.nombre).join(" y ")}, junto con lo que ya sobraba.</p>}
      <div className="acciones una">
        <button className="boton claro toca" onClick={() => aTiempo(() => (fijas.length ? alElegir(true, fijas[0]) : setElige(true)))}>{uno ? <>Sí me dio <Monto v={uno.pagado} />: gané <Monto v={total} /></> : <>Sí me lo dieron: gané <Monto v={total} /></>}</button>
        <button className="boton claro toca" onClick={() => aTiempo(() => alElegir(false))}>{uno ? (uno.parte ? <>No, me dio <Monto v={uno.parte} /></> : "No, no me dio nada") : "No, me dieron solo lo que les toca"}</button>
        <button className="boton lleno toca" onClick={alNo}>Cancelar</button>
      </div>
    </>
  );
}
function PideCategoria({ total, l, alElegir, alNo }: { total: number; l: Libro; alElegir: (c: string) => void; alNo: () => void }) {
  const aTiempo = useATiempo();
  return <div className="cambia"><h2 className="nombre">Te quedan <Monto v={total} /> de más</h2><p>Es un ingreso. ¿En qué categoría entra?</p><Elegir valor="" alElegir={c => aTiempo(() => alElegir(c))} lista={paraAnotar(l, "ingreso").tuyas.map(c => ({ id: c.id, nombre: c.nombre }))} /><div className="acciones una"><button className="boton lleno toca" onClick={alNo}>Cancelar</button></div></div>;
}
function Contenido({ m, previos, juntos, alSi, alNo }: { m: Movimiento; previos: Cambio[]; juntos: boolean; alSi: () => void; alNo: () => void }) {
  const l = aplicar(almacen.estado().libro, previos), suyas = tocadas(m).map(x => l.cuentas[x]!).filter(x => x.desde === m.fecha), aTiempo = useATiempo();
  return (
    <>
      <h2 className="nombre">{nombreDe(l, m)}, <Monto v={m.monto} /></h2>
      {suyas.map(c => <p key={c.id} className="texto-2">Ese día anotaste que {esCredito(c) ? "debías" : "tenías"} <Monto v={c.inicial!} /> en {c.nombre}.</p>)}
      <p>¿Esto fue después?</p>
      <div className="acciones una"><button className="boton lleno toca" onClick={() => aTiempo(alSi)}>Fue después{!juntos && ": guardar"}</button><button className="boton claro toca" onClick={() => aTiempo(alNo)}>Ya estaba incluido{!juntos && ": no guardar"}</button></div>
    </>
  );
}
