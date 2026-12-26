/* El recorrido de la primera vez (sección 12). Cada cosa se guarda al agregarla y vuelves al mismo paso */
import { useEffect, useRef, useState } from "react";
import { almacen, useEstado, useResumen } from "../estado.ts";
import { categoriaEnUso } from "../logica/acciones.ts";
import { yaAvisa } from "../logica/calculos.ts";
import { TOPE, aCentavos, aTexto } from "../logica/dinero.ts";
import { diaDe, larga } from "../logica/fechas.ts";
import { MARCADAS, OPCIONALES, activas, categoriasElegidas, cuentasDe, perfilDe, plantillasDe, tarjetas } from "../logica/libro.ts";
import type { Cambio, Perfil } from "../logica/libro.ts";
import { ir } from "../navegacion/ruta.ts";
import { CampoMonto, Casilla, Renglon } from "../piezas/campos.tsx";
import { Contador, Monto, Segun, turno, useTemblor } from "../piezas/comunes.tsx";
import { BorrarCuenta, FichaCuenta, FichaFijo, conInicio } from "./Fichas.tsx";

const TITULO = ["", "Tu dinero hoy", "Tarjetas de crédito", "Categorías", "Tu sueldo", "Gastos fijos", "Listo"];

export function PrimerUso() {
  const { libro: l, hoy, oculto } = useEstado(), p = perfilDe(l), paso = p.paso, rueda = useRef<HTMLDivElement>(null);
  const cambiar = (x: Partial<Perfil>, otros: Cambio[] = []) => void almacen.guardar([{ t: "perfil", v: { ...perfilDe(almacen.estado().libro), ...x } }, ...otros]);
  const seguir = () => cambiar({ paso: paso + 1 });
  useEffect(() => { rueda.current?.scrollTo(0, 0); }, [paso]);
  /* Volviste otro día sin terminar: tus saldos pueden haber cambiado (decisión 21) */
  const otroDia = p.inicio !== null && p.visto !== hoy && activas(l).length > 0;
  return (
    <>
      <header className="cabecera">
        {paso > 1 && !otroDia ? <button className="a-inicio sin-sello toca" onClick={() => cambiar({ paso: paso - 1 })}><span>‹ Atrás</span></button> : <span />}
        <span className="cabecera-fin"><span className="rotulo">{!otroDia && paso < 6 && `${paso} de 5`}</span>
          <button className="icono ojo toca" onClick={almacen.alternarOculto} aria-pressed={oculto} aria-label="Ocultar montos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="2.800" /><path className="tacha" pathLength={1} d="M4 4l16 16" /></svg></button></span>
      </header>
      <div className="rueda recorrido" ref={rueda}>
        <Segun filas={5}>
          <div key={otroDia ? "otro" : paso} className="paso">
            <h1 className="titulo entra">{otroDia ? "Seguimos donde quedaste" : TITULO[paso]}</h1>
            {otroDia ? <OtroDia cambiar={cambiar} /> : paso === 1 ? <Dinero seguir={seguir} /> : paso === 2 ? <Credito seguir={seguir} /> : paso === 3 ? <Categorias seguir={c => cambiar({ paso: 4 }, c)} /> : paso === 4 ? <Plantillas key="s" clase="sueldo" seguir={seguir} /> : paso === 5 ? <Plantillas key="f" clase="fijo" seguir={seguir} /> : <Listo terminar={a => { cambiar({ listo: true }); ir({ pantalla: a }); }} />}
          </div>
        </Segun>
      </div>
    </>
  );
}

function OtroDia({ cambiar }: { cambiar: (x: Partial<Perfil>, c?: Cambio[]) => void }) {
  const { libro: l, hoy } = useEstado(), p = perfilDe(l);
  return (
    <div className="tarjeta vidrio alto entra" style={turno(1)}>
      <span className="rotulo">Ya anotaste</span>
      {activas(l).map(c => <div key={c.id} className="linea-mes"><span>{c.nombre}</span><b className="num"><Monto v={c.tipo === "credito" ? -c.inicial! : c.inicial!} /></b></div>)}
      <p className="aire">Empezaste el {larga(p.inicio!)} y hoy es {diaDe(hoy)}. ¿Tus saldos siguen iguales?</p>
      <div className="acciones una">
        <button type="button" className="boton claro toca" onClick={() => cambiar({ inicio: hoy, visto: hoy, paso: 1 }, cuentasDe(l).map(c => ({ t: "cuentas", v: { ...c, desde: hoy } })))}>No: empezar hoy y revisarlos</button>
        <p className="texto-2">Lo que pasó del {larga(p.inicio!)} a hoy no se anota.</p>
        <button type="button" className="boton lleno toca" onClick={() => cambiar({ visto: hoy })}>Sí: seguir con el {larga(p.inicio!)}</button>
      </div>
    </div>
  );
}

function Dinero({ seguir }: { seguir: () => void }) {
  const { libro: l, hoy } = useEstado(), { tienes } = useResumen(), { el, temblar } = useTemblor(), cuentas = cuentasDe(l).filter(c => c.tipo !== "credito" && c.tipo !== "efectivo"), efectivo = cuentasDe(l).find(c => c.tipo === "efectivo");
  const [enMano, setEnMano] = useState(typeof efectivo?.inicial === "number" ? aTexto(efectivo.inicial) : ""), [nueva, setNueva] = useState(false), [abierta, setAbierta] = useState("");
  /* Se guarda al salir del campo. Si lo dejas en blanco, queda "todavía no anotado", no en $0 */
  function guardarEfectivo(alSeguir = false) {
    const inicial = enMano ? aCentavos(enMano) : null;
    if (inicial !== null && inicial > TOPE) return;
    if (inicial === (efectivo?.inicial ?? null) && (efectivo || !alSeguir)) return;
    void almacen.guardar(conInicio([{ t: "cuentas", v: { ...(efectivo ?? { id: "efectivo", nombre: "Efectivo", tipo: "efectivo" as const, orden: 0, desde: hoy }), ...(typeof efectivo?.inicial !== "number" && { desde: hoy }), inicial } }]));
  }
  return (
    <>
      <p className="texto-2 entra">{perfilDe(l).inicio && perfilDe(l).inicio !== hoy ? `Empezaste el ${larga(perfilDe(l).inicio!)}.` : `Empiezas hoy, ${larga(hoy)}.`} Escribe lo que de verdad te queda. Si ayer pagaste algo y el banco todavía no lo descuenta, réstalo.</p>
      <div className="tarjeta vidrio alto entra" style={turno(1)} ref={el} onBlur={() => guardarEfectivo()}><CampoMonto nombre="Efectivo" valor={enMano} alCambiar={setEnMano} /></div>
      {cuentas.map(c => <div key={c.id} className="tarjeta vidrio alto entra">{abierta === c.id ? <Corregir id={c.id} fin={() => setAbierta("")} /> : <Renglon nombre={c.nombre} {...(c.debito && { pie: "Con tarjeta de débito" })} dato={<Monto v={c.inicial ?? 0} />} alTocar={() => setAbierta(c.id)} />}</div>)}
      {nueva ? <div className="tarjeta vidrio alto entra"><FichaCuenta boton="Guardar cuenta" alGuardar={() => setNueva(false)} extra={<button type="button" className="boton claro toca" onClick={() => setNueva(false)}>Cancelar</button>} /></div>
        : <button type="button" className="boton claro toca ancho entra" style={turno(2)} onClick={() => setNueva(true)}>+ Agregar cuenta</button>}
      <div className="linea-mes tienes entra" style={turno(3)}><span>Tienes</span><b className="num"><Contador v={tienes} /></b></div>
      <button type="button" className="boton lleno toca entra" style={turno(4)} onClick={() => {
        guardarEfectivo(true);
        if (!activas(almacen.estado().libro).some(c => c.tipo !== "credito")) { temblar(); almacen.avisar("Anota al menos un lugar con su saldo. Puede ser $0", "error"); return; }
        if (nueva) { almacen.avisar("Guarda o cancela la cuenta nueva", "error"); return; }
        seguir();
      }}>Continuar</button>
    </>
  );
}
/* En el recorrido todavía se puede corregir el saldo: no hay nada más anotado */
function Corregir({ id, fin }: { id: string; fin: () => void }) {
  const { libro: l } = useEstado(), c = l.cuentas[id]!;
  return <><FichaCuenta cuenta={{ ...c, inicial: null }} alGuardar={fin} extra={<><BorrarCuenta c={c} alBorrar={fin} /><button type="button" className="boton claro toca" onClick={fin}>Cancelar</button></>} /></>;
}

function Credito({ seguir }: { seguir: () => void }) {
  const { libro: l } = useEstado(), lista = tarjetas(l), [n, setN] = useState(lista.length ? 0 : 1), [abierta, setAbierta] = useState("");
  return (
    <>
      {lista.map(c => <div key={c.id} className="tarjeta vidrio alto entra">{abierta === c.id ? <Corregir id={c.id} fin={() => setAbierta("")} /> : <Renglon nombre={c.nombre} pie={c.corte && c.pago ? `Corta el ${c.corte}, se paga el ${c.pago}` : "Falta poner sus fechas"} dato={<Monto v={-c.inicial!} />} alTocar={() => setAbierta(c.id)} />}</div>)}
      {n > 0 ? <div key={n} className="tarjeta vidrio alto entra" style={turno(1)}><FichaCuenta credito boton="Guardar tarjeta" alGuardar={() => setN(0)} /></div> : <button type="button" className="boton claro toca ancho entra" onClick={() => setN(codigoN())}>+ Agregar otra tarjeta</button>}
      {lista.length ? <button type="button" className="boton lleno toca entra" onClick={seguir}>Continuar</button> : <><button type="button" className="boton claro toca ancho entra" style={turno(2)} onClick={seguir}>No tengo tarjeta</button><button type="button" className="boton claro toca ancho entra" style={turno(3)} onClick={seguir}>Lo hago después</button></>}
    </>
  );
}
let serie = 1;
const codigoN = () => ++serie;

function Categorias({ seguir }: { seguir: (c: Cambio[]) => void }) {
  const { libro: l } = useEstado(), hay = Object.values(l.categorias).filter(c => !c.borrado && c.clase === "gasto").map(c => c.id), [si, setSi] = useState<string[]>(hay.length ? hay : MARCADAS.map(x => x[0]));
  const Grupo = (titulo: string, lista: typeof MARCADAS, i: number) => <section className="tarjeta vidrio alto entra" style={turno(i)}><h2 className="rotulo">{titulo}</h2><div className="dos">{lista.map(([id, nombre]) => <Casilla key={id} fija={id === "otros" || (si.includes(id) && categoriaEnUso(l, id))} si={si.includes(id)} alCambiar={v => setSi(v ? [...si, id] : si.filter(x => x !== id))}>{nombre}</Casilla>)}</div></section>;
  return (
    <>
      <p className="texto-2 entra">Las cambias cuando quieras.</p>
      {Grupo("Gastos", MARCADAS, 1)}{Grupo("Más", OPCIONALES, 2)}
      <p className="texto-2 entra" style={turno(3)}>De ingresos vienen cuatro: Salario, Trabajos extra, Regalos recibidos y Otros ingresos.</p>
      <button type="button" className="boton lleno toca entra" style={turno(4)} onClick={() => seguir([...hay.filter(id => !si.includes(id) && id !== "otros").map((id): Cambio => ({ t: "categorias", v: { ...l.categorias[id]!, borrado: almacen.ahora() } })), ...categoriasElegidas(si)])}>Continuar</button>
    </>
  );
}

function Plantillas({ clase, seguir }: { clase: "sueldo" | "fijo"; seguir: () => void }) {
  const { libro: l } = useEstado(), lista = plantillasDe(l, clase), [n, setN] = useState(lista.length ? 0 : 1);
  const quitar = (id: string) => void almacen.guardar([{ t: "plantillas", v: { ...l.plantillas[id]!, borrado: almacen.ahora() } }]);
  return (
    <>
      {lista.length > 0 && <div className="tarjeta vidrio alto entra">{lista.map(p => <div key={p.id} className="linea-mes"><span>{p.nombre}<small className="texto-2">Día {p.dia}</small></span><b className="num"><Monto v={p.monto} /></b><button type="button" className="boton claro toca" onClick={() => quitar(p.id)} aria-label={"Quitar " + p.nombre}>Quitar</button></div>)}</div>}
      {n > 0 ? <div key={n} className="tarjeta vidrio alto entra" style={turno(1)}><FichaFijo clase={clase} alGuardar={() => setN(0)} /></div> : <button type="button" className="boton claro toca ancho entra" onClick={() => setN(codigoN())}>+ Agregar otro</button>}
      {clase === "fijo" && <p className="texto-2 entra" style={turno(2)}>Si al cancelarlo hoy todavía deberías dinero, no es un gasto fijo: es una deuda.</p>}
      {lista.length ? <button type="button" className="boton lleno toca entra" onClick={seguir}>Continuar</button> : <button type="button" className="boton claro toca ancho entra" style={turno(3)} onClick={seguir}>Lo hago después</button>}
    </>
  );
}

function Listo({ terminar }: { terminar: (a: "anotar" | "deudas") => void }) {
  const r = useResumen(), avisos = r.pendientes.filter(yaAvisa);
  return (
    <>
      <div className="tarjeta vidrio alto entra" style={turno(1)}>
        <span className="rotulo">Total neto</span><div className="grande"><b className="num"><Contador v={r.total} /></b></div><p>El dinero que tienes hoy</p>
        {r.debe > 0 && <p className="texto-2">Ya incluye <Monto v={-r.debe} /> de tarjetas de crédito</p>}
      </div>
      {avisos.length > 0 && <div className="tarjeta vidrio alto entra" style={turno(2)}><span className="rotulo">Avisos</span>{avisos.map(a => <div key={a.id} className="linea-mes"><span>{a.plantilla.nombre}<small className="texto-2">{a.plantilla.clase === "sueldo" ? "Por confirmar" : larga(a.fecha)}</small></span><b className="num"><Monto v={a.resta} /></b></div>)}</div>}
      <div className="tarjeta vidrio alto entra" style={turno(3)}><h2 className="rotulo">Para terminar, cuando quieras</h2><Renglon nombre="Deudas" pie="Lo que debes fuera de tus tarjetas" alTocar={() => terminar("deudas")} /></div>
      <button type="button" className="boton lleno toca entra" style={turno(4)} onClick={() => terminar("anotar")}>Anotar mi primer gasto</button>
    </>
  );
}
