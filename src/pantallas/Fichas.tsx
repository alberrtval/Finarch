/* Formularios de cuentas, tarjetas, sueldo, gastos fijos y categorías. Los usan el primer uso y Perfil */
import { useState } from "react";
import type { ReactNode } from "react";
import { almacen, useEstado } from "../estado.ts";
import { categoriaEnUso, cerrar, comoEstaban, cuentaConMovimientos, nombreRepetido } from "../logica/acciones.ts";
import { codigo } from "../logica/almacen.ts";
import { TOPE, aCentavos, aTexto, formatear } from "../logica/dinero.ts";
import { mesDe, nombreMes, sumarMes } from "../logica/fechas.ts";
import { DE_LA_APP, NUNCA_SE_BORRAN, activas, categoriaDe, paraAnotar, perfilDe, siguienteOrden } from "../logica/libro.ts";
import type { Cambio, Categoria, Cuenta, Plantilla, TipoCuenta, TipoGasto } from "../logica/libro.ts";
import { Campo, CampoDia, CampoLista, CampoMonto, Casilla } from "../piezas/campos.tsx";
import { Opciones, useTemblor } from "../piezas/comunes.tsx";

const falta = (temblar: () => void, texto: string) => { temblar(); almacen.avisar(texto, "error"); };
/* El primer saldo que anotas pone tu fecha de inicio: hoy (1.1). Un campo en blanco no cuenta */
export function conInicio(cambios: Cambio[]): Cambio[] { const { libro, hoy } = almacen.estado(), p = perfilDe(libro), haySaldo = cambios.some(c => c.t === "cuentas" && c.v.inicial !== null); return !haySaldo || (p.inicio && (p.listo || activas(libro).length)) ? cambios : [{ t: "perfil", v: { ...p, inicio: hoy, visto: hoy } }, ...cambios]; }

export function quitarConDeshacer(cambios: Cambio[], texto: string) {
  const antes = comoEstaban(almacen.estado().libro, cambios);
  void almacen.guardar(cambios);
  almacen.avisar(texto, "bien", { accion: { texto: "Deshacer", hacer: () => void almacen.guardar(antes) } });
}

type Fin = { alGuardar: () => void; extra?: ReactNode };
const TIPOS: { id: TipoCuenta; nombre: string }[] = [{ id: "corriente", nombre: "Corriente" }, { id: "ahorro", nombre: "Ahorro" }, { id: "prepago", nombre: "Prepago" }];

export function FichaCuenta({ cuenta: c, credito = false, alGuardar, extra, boton = "Guardar" }: Fin & { cuenta?: Cuenta; credito?: boolean; boton?: string }) {
  const { libro: l, hoy } = useEstado(), { el, temblar } = useTemblor(), esTarjeta = c ? c.tipo === "credito" : credito, sinAnotar = !c || c.inicial === null;
  const [nombre, setNombre] = useState(c?.nombre ?? ""), [tipo, setTipo] = useState<TipoCuenta>(c?.tipo ?? "corriente"), [monto, setMonto] = useState(""), [debito, setDebito] = useState(!!c?.debito), [corte, setCorte] = useState(c?.corte ?? 0), [pago, setPago] = useState(c?.pago ?? 0), [listo, setListo] = useState(false);
  function guardar() {
    if (listo) return;
    if (!nombre.trim()) return falta(temblar, "Escribe un nombre");
    if (nombreRepetido(l.cuentas, nombre, c?.id)) return falta(temblar, "Ya tienes una con ese nombre");
    if (sinAnotar && !monto) return falta(temblar, esTarjeta ? "Escribe cuánto debes. Puede ser $0" : "Escribe cuánto tiene. Puede ser $0");
    if (aCentavos(monto) > TOPE) return falta(temblar, "Ese monto es muy alto");
    const v: Cuenta = { ...(c ?? { id: codigo(), orden: siguienteOrden(l.cuentas) }), nombre: nombre.trim(), tipo: esTarjeta ? "credito" : tipo, ...(sinAnotar ? { inicial: aCentavos(monto), desde: hoy } : { inicial: c.inicial, desde: c.desde }) };
    if (debito && (v.tipo === "corriente" || v.tipo === "ahorro")) v.debito = true; else delete v.debito;
    if (corte) v.corte = corte; else delete v.corte;
    if (pago) v.pago = pago; else delete v.pago;
    setListo(true); void almacen.guardar(conInicio([{ t: "cuentas", v }])); alGuardar();
  }
  return (
    <div className="ficha" ref={el}>
      {tipo !== "efectivo" && <Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} ejemplo={esTarjeta ? "Tarjeta de crédito 1" : "Ahorro 1"} largo={30} />}
      {!c && !esTarjeta && <Opciones nombre="Tipo" lista={TIPOS} valor={tipo} alElegir={setTipo} />}
      {sinAnotar && <CampoMonto nombre={esTarjeta ? "Debes hoy" : "Tiene hoy"} valor={monto} alCambiar={setMonto} ayuda={esTarjeta ? "Sin las cuotas que aún no te cargan" : "Lo que de verdad te queda"} />}
      {(tipo === "corriente" || tipo === "ahorro") && !esTarjeta && <Casilla si={debito} alCambiar={setDebito}>Tiene tarjeta de débito</Casilla>}
      {esTarjeta && <><CampoDia nombre="Día de corte" valor={corte} alCambiar={setCorte} opcional /><CampoDia nombre="Día de pago" valor={pago} alCambiar={setPago} opcional /></>}
      <div className="acciones una"><button type="button" className="boton lleno toca" onClick={guardar}>{boton}</button>{extra}</div>
    </div>
  );
}

export function FichaFijo({ fijo: p, clase, alGuardar, extra, boton = "Guardar" }: Fin & { fijo?: Plantilla; clase: Plantilla["clase"]; boton?: string }) {
  const { libro: l, hoy } = useEstado(), { el, temblar } = useTemblor(), sueldo = clase === "sueldo", este = mesDe(hoy);
  const { tuyas, banco } = paraAnotar(l, "gasto"), suya = categoriaDe(l, p?.categoria), cats = [...tuyas, ...banco].map(c => ({ id: c.id, nombre: c.nombre }));
  if (!sueldo && suya && !cats.some(c => c.id === suya.id)) cats.unshift({ id: suya.id, nombre: suya.nombre + " (oculta)" });
  const [nombre, setNombre] = useState(p?.nombre ?? (sueldo ? "Sueldo" : "")), [monto, setMonto] = useState(p ? aTexto(p.monto) : ""), [dia, setDia] = useState(p?.dia ?? 0), [cat, setCat] = useState(p?.categoria ?? cats.find(c => c.id === "recibos")?.id ?? cats[0]?.id ?? ""), [ya, setYa] = useState<"no" | "si">("no"), [listo, setListo] = useState(false);
  function guardar() {
    if (listo) return;
    if (!nombre.trim()) return falta(temblar, "Escribe un nombre");
    if (!aCentavos(monto)) return falta(temblar, "Escribe un monto");
    if (!dia) return falta(temblar, "Elige el día");
    setListo(true);
    void almacen.guardar([{ t: "plantillas", v: { ...(p ?? { id: codigo(), clase, orden: siguienteOrden(l.plantillas), desdeMes: ya === "si" ? sumarMes(este, 1) : este }), nombre: nombre.trim(), monto: aCentavos(monto), dia, categoria: sueldo ? "salario" : cat } }]);
    alGuardar();
  }
  return (
    <div className="ficha" ref={el}>
      <Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} ejemplo={sueldo ? "Sueldo" : "Internet"} largo={30} />
      <CampoMonto nombre="Monto" valor={monto} alCambiar={setMonto} />
      <CampoDia nombre={sueldo ? "Día que llega" : "Día de pago"} valor={dia} alCambiar={setDia} />
      {!sueldo && <CampoLista nombre="Categoría" valor={cat} lista={cats} alCambiar={setCat} />}
      {!p && <Opciones nombre={`¿Ya ${sueldo ? "recibiste" : "pagaste"} el de ${nombreMes(este)}?`} lista={[{ id: "no" as const, nombre: "No" }, { id: "si" as const, nombre: "Sí" }]} valor={ya} alElegir={setYa} />}
      <p className="texto-2 aire">{sueldo ? "No suma hasta que lo confirmes." : "Con qué lo pagas lo eliges después, al marcarlo como pagado."}</p>
      <div className="acciones una"><button type="button" className="boton lleno toca" onClick={guardar}>{boton}</button>{extra}</div>
    </div>
  );
}

export const TIPOS_GASTO: { id: TipoGasto; nombre: string }[] = [{ id: "necesidad", nombre: "Necesidad" }, { id: "deseo", nombre: "Deseo" }, { id: "compromiso", nombre: "Compromiso" }];
export function FichaCategoria({ categoria: c, clase, alGuardar, alBorrar }: Fin & { alBorrar: () => void; categoria?: Categoria; clase: Categoria["clase"] }) {
  const { libro: l } = useEstado(), { el, temblar } = useTemblor(), fija = !!c && NUNCA_SE_BORRAN.includes(c.id);
  const [nombre, setNombre] = useState(c?.nombre ?? ""), [tipo, setTipo] = useState<TipoGasto>(c?.tipo ?? "necesidad"), [ver, setVer] = useState(!c?.oculta), [listo, setListo] = useState(false);
  function guardar() {
    if (listo) return;
    if (!nombre.trim()) return falta(temblar, "Escribe un nombre");
    if (nombreRepetido(l.categorias, nombre, c?.id) || DE_LA_APP.some(x => x.toLowerCase() === nombre.trim().toLowerCase())) return falta(temblar, "Ya tienes una con ese nombre");
    const v: Categoria = { ...(c ?? { id: codigo(), clase, orden: Math.max(0, ...Object.values(l.categorias).filter(x => x.clase === clase && !NUNCA_SE_BORRAN.includes(x.id)).map(x => x.orden)) + 0.5 }), nombre: nombre.trim(), ...(clase === "gasto" && { tipo }) };
    if (ver) delete v.oculta; else v.oculta = true;
    setListo(true); void almacen.guardar([{ t: "categorias", v }]); alGuardar();
  }
  return (
    <div className="ficha" ref={el}>
      <Campo nombre="Nombre" valor={nombre} alCambiar={setNombre} largo={30} />
      {clase === "gasto" && c?.id !== "otros" && <Opciones nombre="Tipo" lista={TIPOS_GASTO} valor={tipo} alElegir={setTipo} />}
      {c && !fija && <Casilla si={ver} alCambiar={setVer}>Sale al anotar</Casilla>}
      <div className="acciones una"><button type="button" className="boton lleno toca" onClick={guardar}>Guardar</button>
        {c && !fija && <button type="button" className="boton claro toca" onClick={() => {
          if (listo) return;
          if (categoriaEnUso(l, c.id)) return falta(temblar, "Tiene movimientos o gastos fijos. Quita “Sale al anotar” para ocultarla");
          setListo(true); quitarConDeshacer([{ t: "categorias", v: { ...c, borrado: almacen.ahora() } }], `Borraste ${c.nombre}`); alBorrar();
        }}>Borrar</button>}
      </div>
    </div>
  );
}

export function BorrarCuenta({ c, alBorrar }: { c: Cuenta; alBorrar: () => void }) {
  const { libro: l } = useEstado(), [listo, setListo] = useState(false);
  if (c.tipo === "efectivo") return null;
  /* Con movimientos no se borra: se cierra, y pide estar en $0 (9.11) */
  if (!listo && cuentaConMovimientos(l, c.id)) return <button type="button" className="boton claro toca" onClick={() => {
    const cambios = cerrar(l, c.id, almacen.estado().hoy);
    if (!cambios) { almacen.avisar(c.tipo === "credito" ? "Para cerrarla no debe tener deuda ni saldo a favor" : "Para cerrarla, su saldo debe estar en $0", "error"); return; }
    setListo(true); quitarConDeshacer(cambios, `Cerraste ${c.nombre}`); alBorrar();
  }}>{c.tipo === "credito" ? "Cerrar tarjeta" : "Cerrar cuenta"}</button>;
  return <button type="button" className="boton claro toca" onClick={() => { if (listo) return; setListo(true); quitarConDeshacer([{ t: "cuentas", v: { ...c, borrado: almacen.ahora() } }], `Borraste ${c.nombre}${c.inicial ? ", con " + formatear(c.inicial) : ""}`); alBorrar(); }}>Borrar</button>;
}
