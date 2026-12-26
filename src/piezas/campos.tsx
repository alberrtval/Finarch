/* Campos para escribir y elegir. La letra mide 16 px o más: si no, el iPhone acerca la pantalla al tocarlos */
import { useId } from "react";
import type { ReactNode } from "react";
import { limpiarMonto } from "../logica/dinero.ts";

export function Campo({ nombre, valor, alCambiar, ayuda, ejemplo, largo = 40, alSalir }: { nombre: string; valor: string; alCambiar: (v: string) => void; alSalir?: () => void; ayuda?: string; ejemplo?: string; largo?: number }) {
  const id = useId();
  return (
    <div className="campo">
      <label className="rotulo" htmlFor={id}>{nombre}</label>
      <input id={id} type="text" value={valor} maxLength={largo} placeholder={ejemplo} autoComplete="off" enterKeyHint="done" onChange={e => alCambiar(e.target.value)} onKeyDown={soltar} onBlur={alSalir} />
      {ayuda && <small className="texto-2">{ayuda}</small>}
    </div>
  );
}
export function CampoMonto({ nombre, valor, alCambiar, ayuda }: { nombre: string; valor: string; alCambiar: (v: string) => void; ayuda?: string }) {
  const id = useId();
  return (
    <div className="campo campo-monto">
      <label className="nombre-campo" htmlFor={id}>{nombre}</label>
      <span className="num con-signo">$<input id={id} type="text" inputMode="decimal" value={valor} placeholder="0" autoComplete="off" enterKeyHint="done" onChange={e => alCambiar(limpiarMonto(e.target.value))} onKeyDown={soltar} /></span>
      {ayuda && <small className="texto-2">{ayuda}</small>}
    </div>
  );
}
const soltar = (e: { key: string; currentTarget: HTMLElement }) => { if (e.key === "Enter") e.currentTarget.blur(); };

export function CampoFecha({ nombre, valor, alCambiar, min, max }: { nombre: string; valor: string; alCambiar: (v: string) => void; min: string; max: string }) {
  const id = useId();
  return <div className="campo campo-monto"><label className="nombre-campo" htmlFor={id}>{nombre}</label><input id={id} className="fecha" type="date" value={valor} min={min} max={max} required onChange={e => { if (e.target.value) alCambiar(e.target.value); }} /></div>;
}
const Flecha = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.500l6 6 6-6" /></svg>;
/* Un día del mes, del 1 al 31. 0: todavía no se sabe */
export function CampoDia({ nombre, valor, alCambiar, opcional = false }: { nombre: string; valor: number; alCambiar: (v: number) => void; opcional?: boolean }) {
  const id = useId();
  return (
    <div className="campo campo-monto"><label className="nombre-campo" htmlFor={id}>{nombre}</label>
      <span className="con-flecha"><select id={id} value={valor} onChange={e => alCambiar(Number(e.target.value))}>
        {(opcional || !valor) && <option value={0}>{opcional ? "Después" : "Elige"}</option>}
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select><Flecha /></span>
    </div>
  );
}
export function CampoLista<T extends string>({ nombre, valor, lista, alCambiar }: { nombre: string; valor: T; lista: { id: T; nombre: string }[]; alCambiar: (v: T) => void }) {
  const id = useId();
  return <div className="campo campo-monto"><label className="nombre-campo" htmlFor={id}>{nombre}</label><span className="con-flecha"><select id={id} value={valor} onChange={e => alCambiar(e.target.value as T)}>{lista.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select><Flecha /></span></div>;
}
export function Casilla({ si, alCambiar, children, fija = false }: { si: boolean; alCambiar: (v: boolean) => void; children: ReactNode; fija?: boolean }) {
  return <button type="button" className="eleccion casilla toca" role="checkbox" aria-checked={si} aria-disabled={fija} onClick={() => { if (!fija) alCambiar(!si); }}><i /><span>{children}</span></button>;
}
/* Una lista donde se elige uno. "pie" explica qué pasa: "Sale de Corriente" */
export function Elegir({ lista, valor, alElegir }: { lista: { id: string; nombre: string; pie?: string; dato?: ReactNode }[]; valor: string; alElegir: (id: string) => void }) {
  return <div role="radiogroup">{lista.map(x => <button type="button" key={x.id} className="eleccion toca" role="radio" aria-checked={x.id === valor} onClick={() => alElegir(x.id)}><i /><span>{x.nombre}{x.pie && <small className="texto-2">{x.pie}</small>}</span>{x.dato}</button>)}</div>;
}
export function Renglon({ nombre, pie, dato, alTocar }: { nombre: string; pie?: ReactNode; dato?: ReactNode; alTocar: () => void }) {
  return <button type="button" className="renglon toca" onClick={alTocar}><span>{nombre}{pie && <small className="texto-2">{pie}</small>}</span>{dato && <b className="num">{dato}</b>}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.500 6l6 6-6 6" /></svg></button>;
}
