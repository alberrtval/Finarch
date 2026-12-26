/* Lo que se administra desde Perfil: cuentas, sueldo y gastos fijos, y categorías */
import { useState } from "react";
import { almacen, useEstado, useResumen } from "../estado.ts";
import { DEL_BANCO, SIN_IDENTIFICAR, activas, cuentasDe, esCredito, plantillasDe, tuyas } from "../logica/libro.ts";
import { reabrir } from "../logica/acciones.ts";
import type { Categoria, Plantilla } from "../logica/libro.ts";
import { corta } from "../logica/fechas.ts";
import { ir, volver } from "../navegacion/ruta.ts";
import { Renglon } from "../piezas/campos.tsx";
import { Cabecera, Monto, Opciones, Segun, Vacio, turno } from "../piezas/comunes.tsx";
import { TIPO } from "./Cuenta.tsx";
import { BorrarCuenta, FichaCategoria, FichaCuenta, FichaFijo, quitarConDeshacer } from "./Fichas.tsx";

/* Al llegar con "adelante" a algo que ya borraste */
const YA_NO = <><Cabecera titulo="" /><div className="rueda"><Vacio titulo="Ya no está" texto="Lo borraste. Vuelve para ver tu lista." /></div></>;

export function Cuentas() {
  const { libro: l } = useEstado(), { saldo } = useResumen(), cerradas = cuentasDe(l).filter(c => c.cerrada);
  return (
    <>
      <Cabecera titulo="Cuentas y tarjetas" />
      <div className="rueda"><Segun filas={4}>
        <div className="tarjeta vidrio alto entra" style={turno(0)}>{cuentasDe(l).filter(c => !c.cerrada).map(c => <Renglon key={c.id} nombre={c.nombre} pie={c.inicial === null ? "Todavía no lo anotas" : esCredito(c) && !(c.corte && c.pago) ? "Falta poner sus fechas" : TIPO[c.tipo]} {...(c.inicial !== null && { dato: <Monto v={saldo[c.id] ?? 0} /> })} alTocar={() => ir({ pantalla: "ficha-cuenta", id: c.id })} />)}</div>
        <button type="button" className="boton claro toca ancho entra" style={turno(1)} onClick={() => ir({ pantalla: "ficha-cuenta", id: "nueva" })}>+ Agregar cuenta</button>
        <button type="button" className="boton claro toca ancho entra" style={turno(2)} onClick={() => ir({ pantalla: "ficha-cuenta", id: "nueva-tarjeta" })}>+ Agregar tarjeta de crédito</button>
        {activas(l).length > 0 && <button type="button" className="boton claro toca ancho entra" style={turno(3)} onClick={() => ir({ pantalla: "cuadrar" })}>Cuadrar con tus saldos reales</button>}
        {cerradas.length > 0 && <section className="tarjeta vidrio alto entra" style={turno(4)}><h2 className="rotulo">Cerradas</h2>{cerradas.map(c => <Renglon key={c.id} nombre={c.nombre} pie={`Cerrada el ${corta(c.cerrada!)}`} alTocar={() => ir({ pantalla: "ficha-cuenta", id: c.id })} />)}</section>}
      </Segun></div>
    </>
  );
}
export function PantallaCuenta({ id }: { id: string }) {
  const { libro: l } = useEstado(), c = l.cuentas[id], fin = () => { almacen.avisar("Guardado"); volver(); }, [ida] = useState(() => !!c?.borrado);
  if (ida) return YA_NO;
  return (
    <>
      <Cabecera titulo={c?.nombre ?? (id === "nueva" ? "Cuenta nueva" : "Tarjeta nueva")} />
      <div className="rueda"><Segun filas={4}><div className="tarjeta vidrio alto entra">
        {c?.tipo === "efectivo" && c.inicial !== null ? <p className="aire">El efectivo es una sola billetera y ya está anotada.</p> : c?.cerrada ? <><p className="aire">Está cerrada: no sale en tus listas y su historial se queda.</p><div className="acciones una"><button type="button" className="boton lleno toca" onClick={() => { void almacen.guardar(reabrir(l, id)); almacen.avisar(`Reabriste ${c.nombre}`); volver(); }}>Reabrir</button><button type="button" className="boton claro toca" onClick={() => ir({ pantalla: "cuenta", id })}>Ver sus movimientos</button></div></> : <FichaCuenta {...(c && { cuenta: c })} credito={id === "nueva-tarjeta"} alGuardar={fin} extra={c && <BorrarCuenta c={c} alBorrar={volver} />} />}
      </div></Segun></div>
    </>
  );
}

export function Fijos() {
  const { libro: l } = useEstado(), { pendientes } = useResumen();
  const Grupo = ({ clase, titulo, i }: { clase: Plantilla["clase"]; titulo: string; i: number }) => {
    const lista = plantillasDe(l, clase);
    return (
      <section className="tarjeta vidrio alto entra" style={turno(i)}>
        <h2 className="rotulo">{titulo}</h2>
        {lista.map(p => { const x = pendientes.find(y => y.plantilla.id === p.id); return (
          <div key={p.id} className="fijo"><Renglon nombre={p.nombre} pie={x ? "Próximo: " + corta(x.fecha) : "Nada pendiente"} dato={<Monto v={p.monto} />} alTocar={() => ir({ pantalla: "ficha-fijo", id: p.id })} />
            {x && <button type="button" className="boton claro toca" onClick={() => ir({ pantalla: "confirmar", id: x.id })}>{clase === "sueldo" ? "Ya lo recibí" : "Ya lo pagué"}</button>}</div>); })}
        <button type="button" className="boton claro toca ancho" onClick={() => ir({ pantalla: "ficha-fijo", id: clase })}>{clase === "sueldo" ? "+ Agregar sueldo" : "+ Agregar gasto fijo"}</button>
      </section>
    );
  };
  return <><Cabecera titulo="Sueldo y fijos" /><div className="rueda"><Segun filas={4}>{Grupo({ clase: "sueldo", titulo: "Sueldo", i: 0 })}{Grupo({ clase: "fijo", titulo: "Gastos fijos", i: 1 })}</Segun></div></>;
}
export function PantallaFijo({ id }: { id: string }) {
  const { libro: l } = useEstado(), p = l.plantillas[id], clase = p?.clase ?? (id === "sueldo" ? "sueldo" : "fijo"), [listo, setListo] = useState(false), [ida] = useState(() => !!p?.borrado);
  if (ida) return YA_NO;
  return (
    <>
      <Cabecera titulo={p?.nombre ?? (clase === "sueldo" ? "Sueldo nuevo" : "Gasto fijo nuevo")} />
      <div className="rueda"><Segun filas={4}><div className="tarjeta vidrio alto entra">
        <FichaFijo {...(p && { fijo: p })} clase={clase} alGuardar={() => { almacen.avisar("Guardado"); volver(); }} extra={p && <button type="button" className="boton claro toca" onClick={() => { if (listo) return; setListo(true); quitarConDeshacer([{ t: "plantillas", v: { ...p, borrado: almacen.ahora() } }], `Quitaste ${p.nombre}. Lo que ya anotaste se queda`); volver(); }}>Quitar</button>} />
      </div></Segun></div>
    </>
  );
}

const CLASES: { id: Categoria["clase"]; nombre: string }[] = [{ id: "gasto", nombre: "Gastos" }, { id: "ingreso", nombre: "Ingresos" }];
export const NOMBRE_TIPO = { necesidad: "Necesidad", deseo: "Deseo", compromiso: "Compromiso", sin: "Sin clasificar" };
export function Categorias() {
  const { libro: l } = useEstado(), [clase, setClase] = useState<Categoria["clase"]>("gasto"), lista = tuyas(l, clase);
  return (
    <>
      <Cabecera titulo="Categorías" />
      <div className="rueda"><Segun filas={6}>
        <div className="tarjeta vidrio alto entra" style={turno(0)}><Opciones nombre="" lista={CLASES} valor={clase} alElegir={setClase} /></div>
        <section key={clase} className="tarjeta vidrio alto entra" style={turno(1)}>
          <h2 className="rotulo">Tus categorías</h2>
          {lista.length ? lista.map(c => <Renglon key={c.id} nombre={c.nombre} {...((c.tipo || c.oculta) && { pie: [c.tipo && NOMBRE_TIPO[c.tipo], c.oculta && "Oculta"].filter(Boolean).join(" · ") })} alTocar={() => ir({ pantalla: "ficha-categoria", id: c.id })} />) : <Vacio titulo="Todavía nada" texto="Agrega la primera." />}
          <button type="button" className="boton claro toca ancho" onClick={() => ir({ pantalla: "ficha-categoria", id: clase })}>+ Nueva categoría</button>
        </section>
        <section className="tarjeta vidrio alto entra" style={turno(2)}><h2 className="rotulo">Automáticas (no se pueden cambiar)</h2>{[...DEL_BANCO, SIN_IDENTIFICAR].filter(c => c.clase === clase).map(c => <p key={c.id} className="aire">{c.nombre}</p>)}</section>
      </Segun></div>
    </>
  );
}
export function PantallaCategoria({ id }: { id: string }) {
  const { libro: l } = useEstado(), c = l.categorias[id], [ida] = useState(() => !!c?.borrado);
  if (ida) return YA_NO;
  return <><Cabecera titulo={c?.nombre ?? "Categoría nueva"} /><div className="rueda"><Segun filas={4}><div className="tarjeta vidrio alto entra"><FichaCategoria {...(c && { categoria: c })} clase={c?.clase ?? (id === "ingreso" ? "ingreso" : "gasto")} alGuardar={() => { almacen.avisar("Listo"); volver(); }} alBorrar={volver} /></div></Segun></div></>;
}
