import { useMemo, useState } from "react";
import { almacen, useEstado } from "../estado.ts";
import { codigo } from "../logica/almacen.ts";
import { conSuyas, cuadrar, primerDia } from "../logica/acciones.ts";
import { buscarForma, formas, propiasDe, saldoAl } from "../logica/calculos.ts";
import { aCentavos, aTexto, escrito, formatear, teclear } from "../logica/dinero.ts";
import { categoriaDe, esCredito, extraAlInicio, paraAnotar } from "../logica/libro.ts";
import type { Movimiento, TipoGasto } from "../logica/libro.ts";
import { irAInicio, volver } from "../navegacion/ruta.ts";
import { Campo, CampoFecha, CampoMonto, Casilla } from "../piezas/campos.tsx";
import { leerPedido } from "./Cuadrar.tsx";
import { Compartir, useCompartir } from "../piezas/Compartir.tsx";
import { Cabecera, Opciones, Segun, turno, useTemblor } from "../piezas/comunes.tsx";
import { TIPOS_GASTO } from "./Fichas.tsx";
import { usePrimerDia } from "../piezas/PrimerDia.tsx";

type Clase = Exclude<Movimiento["clase"], "ajuste" | "cobro" | "abono">;
const TECLAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "borrar"];
const CLASES: { id: Clase; nombre: string }[] = [{ id: "gasto", nombre: "Gasto" }, { id: "ingreso", nombre: "Ingreso" }, { id: "transferencia", nombre: "Transferencia" }];

/* edita: el movimiento que corriges (9.8). cuadre: vienes de cuadrar, con "Ya me acordé, lo anoto" (1.15) */
export function Anotar({ edita: e, cuadre }: { edita?: Movimiento; cuadre?: string }) {
  const { libro: l, hoy, carga } = useEstado(), { guardar, pregunta } = usePrimerDia(), { el, temblar } = useTemblor();
  const [pide] = useState(() => (cuadre ? leerPedido(cuadre) : null)), corrige = !!e;
  const [clase, setClase] = useState<Clase>((e?.clase as Clase) ?? (pide && pide.falta > 0 ? "ingreso" : "gasto")), [texto, setTexto] = useState(e || pide ? aTexto(e?.monto ?? Math.abs(pide!.falta)) : ""), [listo, setListo] = useState(false), [id] = useState(() => e?.id ?? codigo()), [codigos] = useState<string[]>([]);
  const [cats, setCats] = useState<Partial<Record<Clase, string>>>(e?.categoria ? { [e.clase]: e.categoria } : {}), [formaElegida, setForma] = useState(e ? e.cuenta + (e.debito ? "+debito" : "") : pide?.cuenta ?? ""), [aElegida, setA] = useState(e?.destino ?? "");
  const [fecha, setFecha] = useState(e?.fecha ?? pide?.fecha ?? hoy), [nota, setNota] = useState(e?.nota ?? ""), [comision, setComision] = useState(e?.comision ? aTexto(e.comision) : ""), [extra, setExtra] = useState<boolean | null>(e ? !!e.extra : null);
  const [tipo, setTipo] = useState<TipoGasto | null>(e?.tipo ?? null);
  const comparte = useCompartir(l, e), puedeCompartir = clase === "gasto" && !e?.plantilla;
  const esPago = clase === "pago", mueve = clase === "transferencia" || esPago;

  const listaCats = useMemo(() => { if (clase === "transferencia" || clase === "pago") return []; const { tuyas, banco } = paraAnotar(l, clase), suya = e && e.clase === clase && !tuyas.some(c => c.id === e.categoria) ? categoriaDe(l, e.categoria) : undefined;
    /* Al corregir sale también la que ya tenía, aunque esté oculta o sea automática. El grupo "Del banco" solo sale al anotar */
    if (e) return [...(suya ? [{ id: suya.id, nombre: suya.nombre }] : []), ...tuyas.map(c => ({ id: c.id, nombre: c.nombre }))];
    return [...tuyas.map(c => ({ id: c.id, nombre: c.nombre })), ...banco.map((c, i) => ({ id: c.id, nombre: c.nombre, ...(!i && { aparte: "Del banco" }) }))]; }, [l, clase, e]);
  const listaFormas = useMemo(() => { const x = e ? conSuyas(l, e) : l; return clase === "ingreso" ? formas(x).filter(f => !f.debito) : formas(x, clase === "gasto"); }, [l, clase, e]), opFormas = useMemo(() => listaFormas.map(f => ({ id: f.id, nombre: f.corto })), [listaFormas]);
  const cat = cats[clase] ?? listaCats[0]?.id ?? "", forma = buscarForma(listaFormas, formaElegida) ?? listaFormas[0], de = forma?.cuenta ?? "";
  const opA = useMemo(() => opFormas.filter(f => f.id !== de), [opFormas, de]), a = opA.some(f => f.id === aElegida) ? aElegida : opA[0]?.id ?? "";
  const esTransf = clase === "transferencia", destino = esPago ? e!.destino! : a, esExtra = !mueve && (extra ?? (clase === "ingreso" && extraAlInicio(cat))), min = primerDia(l, { cuenta: de, ...(mueve && { destino }) });

  const tipoDeCat = categoriaDe(l, cat)?.tipo ?? "sin";
  function alGuardar() {
    if (listo) return; // doble toque: solo cuenta el primero
    const monto = aCentavos(texto), suyo = e && { creado: e.creado, ...(e.clase === clase && { ...(e.plantilla && { plantilla: e.plantilla }), ...(e.mes && { mes: e.mes }), ...(e.cierra && { cierra: true }), ...(e.cubre && { cubre: e.cubre }) }) };
    const reparte = puedeCompartir ? comparte.partes(monto) : [], cobros = e ? [] : reparte.filter(p => comparte.ya.includes(p.id)), mias = propiasDe(l);
    if (puedeCompartir && comparte.si && monto > 0 && (!comparte.con.length || reparte.length !== comparte.con.length)) { temblar(); almacen.avisar(comparte.con.length === 1 && comparte.modo === "mano" ? "Escribe tu parte. Debe quedar algo para tu amigo" : comparte.con.length ? "Escribe cuánto le toca a cada amigo" : "Elige con quién lo compartiste", "error"); return; }
    if (reparte.some(p => p.monto < 0)) { temblar(); almacen.avisar("Tu parte es más que el total", "error"); return; }
    const m: Movimiento = { id, clase, fecha, creado: almacen.ahora(), ...suyo, monto, cuenta: de, nota: nota.trim(), ...(esPago ? { destino } : esTransf ? { destino: a, comision: aCentavos(comision) } : { categoria: cat, extra: esExtra, ...(clase === "gasto" && tipo && { tipo }), ...(reparte.length && { reparte }), debito: !!forma?.debito }) };
    guardar(m, { alMal: temblar, alGuardar: () => { setListo(true); if (e || pide) volver(); else irAInicio(); }, ...(e && { edita: e }), previos: puedeCompartir && comparte.si ? comparte.nacen() : [],
      tambien: cobros.map((p, i): Movimiento => ({ id: codigos[i] ??= codigo(), clase: "cobro", fecha, creado: almacen.ahora() + i + 1, monto: p.monto, cuenta: mias.some(c => c.id === comparte.en) ? comparte.en : mias[0]?.id ?? "", amigo: p.id, cubre: [{ id, monto: p.monto }] })),
      /* Si con esto la cuenta ya coincide con tu saldo real, queda cuadrada */
      ...(pide && { ademas: x => (saldoAl(x, pide.cuenta, pide.fecha) === pide.real ? cuadrar(x, pide.cuenta, pide.fecha, pide.real, "cuadra", "", almacen.ahora()) : []) }),
      texto: e ? "Listo, quedó corregido" : `Anotado: ${formatear(monto)} ${esTransf ? "a " + l.cuentas[a]?.nombre : "en " + categoriaDe(l, cat)?.nombre}` });
  }
  return (
    <>
      <Cabecera titulo={corrige ? "Editar" : "Anotar"} />
      <div className="rueda con-barra">
        <Segun filas={6}>
          <div className="tarjeta vidrio alto entra" style={turno(0)}>
            {!corrige && <Opciones nombre="" lista={CLASES} valor={clase} alElegir={c => { setClase(c); setExtra(null); }} />}
            {/* Lo que escribes siempre se ve, aunque los montos estén ocultos (11.7) */}
            <div className="escrito" ref={el}><span className="rotulo">Monto</span><b className={`num${texto ? "" : " vacio"}${texto.length > 6 ? " largo" : ""}`} aria-live="polite"><span key={texto} className="cifra">{escrito(texto)}</span></b></div>
            {!mueve && <Opciones key={clase} nombre="Categoría" lista={listaCats} valor={cat} alElegir={c => { setCats({ ...cats, [clase]: c }); setTipo(null); }} />}
            <Opciones key={clase + "de"} nombre={clase === "gasto" ? "Pagado con" : esPago ? "Pagado desde" : esTransf ? "Sale de" : "Entra a"} lista={opFormas} valor={forma?.id ?? ""} alElegir={setForma} />
            {esTransf && (opA.length ? <Opciones nombre="Llega a" lista={opA} valor={a} alElegir={setA} /> : <p className="texto-2 aire">Para transferir hacen falta dos cuentas. Agrégala en Perfil.</p>)}
          </div>
          <div className="tarjeta vidrio teclas entra" style={turno(1)}>
            {TECLAS.map(k => (
              <button type="button" key={k} onClick={() => setTexto(x => teclear(x, k))} aria-label={k === "borrar" ? "Borrar" : k === "." ? "Punto" : undefined}>
                <span>{k === "borrar" ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-5-6zM12.500 9.500l5 5M17.500 9.500l-5 5" /></svg> : k}</span>
              </button>
            ))}
          </div>
          <div className="tarjeta vidrio alto entra" style={turno(2)}>
            <CampoFecha nombre="Fecha" valor={fecha} alCambiar={setFecha} min={min} max={hoy} />
            <Campo nombre="Nota, si quieres" valor={nota} alCambiar={setNota} ejemplo="Almuerzos de la semana" largo={80} />
            {corrige && clase === "gasto" && tipoDeCat !== "sin" && <Opciones nombre="Tipo" lista={TIPOS_GASTO} valor={tipo ?? tipoDeCat} alElegir={setTipo} />}
            {esPago ? null : esTransf ? <CampoMonto nombre="Comisión" valor={comision} alCambiar={setComision} ayuda="Si te cobraron, se anota como gasto" /> : <Casilla si={esExtra} alCambiar={setExtra}>Extraordinario<small className="texto-2">{clase === "gasto" ? "Grande y no esperas repetirlo" : "No lo recibes cada mes"}</small></Casilla>}
            {puedeCompartir && <Compartir x={comparte} total={aCentavos(texto)} l={l} nuevo={!e} />}
          </div>
          {/* Un retiro anotado como gasto (9.9) */}
          {e?.clase === "gasto" && !e.plantilla && !e.reparte && !esCredito(l.cuentas[e.cuenta]!) && opFormas.length > 1 && <button type="button" className="boton claro toca ancho entra" style={turno(3)} onClick={() => { setClase(esTransf ? "gasto" : "transferencia"); }}>{esTransf ? "Dejarlo como gasto" : "Convertir en transferencia"}</button>}
        </Segun>
        {carga === "lista" && <div className="muelle vidrio"><button className="boton lleno toca" onClick={alGuardar}>Guardar {corrige ? "cambios" : clase}</button></div>}
      </div>
      {pregunta}
    </>
  );
}
