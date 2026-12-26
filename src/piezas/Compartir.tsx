/* Gasto compartido (4.8 y 4.10): con quién, cuánto le toca a cada quien y si ya te pagó */
import { useState } from "react";
import { codigo } from "../logica/almacen.ts";
import { miParte, partesIguales, propiasDe, ultimoCobro } from "../logica/calculos.ts";
import { aCentavos, aTexto } from "../logica/dinero.ts";
import type { Centavos } from "../logica/dinero.ts";
import { amigosDe, siguienteOrden } from "../logica/libro.ts";
import type { Amigo, Cambio, Libro, Movimiento, Parte } from "../logica/libro.ts";
import { Campo, CampoLista, CampoMonto, Casilla } from "./campos.tsx";
import { Monto, Opciones } from "./comunes.tsx";

type Reparto = "iguales" | "mano";
const REPARTOS: { id: Reparto; nombre: string }[] = [{ id: "iguales", nombre: "Partes iguales" }, { id: "mano", nombre: "Montos a mano" }];
const igual = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* Escribir un nombre: si ya existe, es el mismo amigo. Si no, nace al guardar */
export function amigoPorNombre(l: Libro, nombre: string, nuevos: Amigo[] = []): Amigo {
  return [...amigosDe(l), ...nuevos].find(a => igual(a.nombre, nombre)) ?? { id: codigo(), nombre: nombre.trim(), orden: siguienteOrden(l.amigos) + nuevos.length };
}

export function useCompartir(l: Libro, e?: Movimiento) {
  const suyas = e?.reparte ?? [], enIguales = !e || suyas.every(p => p.monto === partesIguales(e.monto, suyas.map(x => x.id))[0]?.monto);
  const [si, setSi] = useState(suyas.length > 0), [con, setCon] = useState<string[]>(suyas.map(p => p.id)), [nuevos, setNuevos] = useState<Amigo[]>([]), [nombre, setNombre] = useState(""), [modo, setModo] = useState<Reparto>(enIguales ? "iguales" : "mano");
  const [mia, setMia] = useState(e && suyas.length ? aTexto(miParte(e)) : ""), [montos, setMontos] = useState<Record<string, string>>(Object.fromEntries(suyas.map(p => [p.id, aTexto(p.monto)])));
  const [ya, setYa] = useState<string[]>([]), [en, setEn] = useState(() => ultimoCobro(l) || (propiasDe(l)[0]?.id ?? ""));
  const todos = [...amigosDe(l), ...nuevos];
  /* Con montos a mano, cambiar quiénes son no cambia lo que ya le tocaba a cada uno */
  function pasar(ahora: string[], modoNuevo: Reparto, total: Centavos) {
    const suyos = { ...montos }, solo = modo === "mano" && con.length === 1 ? con[0]! : "", queda = modoNuevo === "mano" && ahora.length === 1 ? ahora[0]! : "";
    /* Al dejar de ser el único, lo suyo se escribe. Sin total todavía no se puede saber, y queda vacío */
    if (solo && solo !== queda && mia.trim()) { const x = total - aCentavos(mia); if (x > 0) suyos[solo] = aTexto(x); else delete suyos[solo]; setMontos(suyos); }
    if (queda && queda !== solo) { const suyo = aCentavos(suyos[queda] ?? ""); setMia(suyo > 0 && total >= suyo ? aTexto(total - suyo) : ""); }
    setCon(ahora); setModo(modoNuevo);
  }
  const cambiarCon = (ahora: string[], total: Centavos) => pasar(ahora, modo, total);
  function sumarAmigo(total: Centavos) {
    if (!nombre.trim()) return;
    const a = amigoPorNombre(l, nombre, nuevos);
    if (!todos.some(x => x.id === a.id)) setNuevos([...nuevos, a]);
    if (!con.includes(a.id)) cambiarCon([...con, a.id], total);
    setNombre("");
  }
  /* Con un solo amigo escribes tu parte y lo demás es de él. Con varios, escribes lo de cada uno */
  const partes = (total: Centavos): Parte[] => (!si ? [] : modo === "iguales" ? partesIguales(total, con) : con.length === 1 ? (mia.trim() ? [{ id: con[0]!, monto: total - aCentavos(mia) }] : []) : con.map(id => ({ id, monto: aCentavos(montos[id] ?? "") }))).filter(p => p.monto);
  return { si, setSi, con, cambiarCon, todos, nombre, setNombre, sumarAmigo, modo, pasar, mia, setMia, montos, setMontos, ya, setYa, en, setEn, partes,
    /* Los amigos nuevos que de verdad quedaron en el gasto */
    nacen: (): Cambio[] => nuevos.filter(a => con.includes(a.id)).map((v): Cambio => ({ t: "amigos", v })) };
}

export function Compartir({ x, total, l, nuevo }: { x: ReturnType<typeof useCompartir>; total: Centavos; l: Libro; nuevo: boolean }) {
  const partes = x.partes(total), mio = total - partes.reduce((s, p) => s + p.monto, 0), cuentas = propiasDe(l), nombreDe = (id: string) => x.todos.find(a => a.id === id)?.nombre ?? "";
  return (
    <>
      <Casilla si={x.si} alCambiar={x.setSi}>Gasto compartido<small className="texto-2">Solo tu parte cuenta como gasto</small></Casilla>
      {x.si && <div className="cambia">
        {x.todos.map(a => <Casilla key={a.id} si={x.con.includes(a.id)} alCambiar={v => x.cambiarCon(v ? [...x.con, a.id] : x.con.filter(y => y !== a.id), total)}>{a.nombre}</Casilla>)}
        <Campo nombre={x.todos.length ? "Otro amigo" : "¿Con quién?"} valor={x.nombre} alCambiar={x.setNombre} alSalir={() => x.sumarAmigo(total)} ejemplo="Amigo 1" largo={30} />
        {x.con.length > 0 && <>
          <Opciones nombre="Cómo se reparte" lista={REPARTOS} valor={x.modo} alElegir={m => x.pasar(x.con, m, total)} />
          {x.modo === "mano" && (x.con.length === 1 ? <CampoMonto nombre="Mi parte" valor={x.mia} alCambiar={x.setMia} ayuda="Si todo es de tu amigo, escribe 0" /> : x.con.map(id => <CampoMonto key={id} nombre={nombreDe(id)} valor={x.montos[id] ?? ""} alCambiar={v => x.setMontos({ ...x.montos, [id]: v })} />))}
          {!(x.modo === "mano" && x.con.length === 1) && <div className="linea-mes"><span>Mi parte</span><b className="num"><Monto v={mio} /></b></div>}
          {partes.map(p => <div key={p.id} className="linea-mes"><span>Te debe {nombreDe(p.id)}</span><b className="num"><Monto v={p.monto} /></b></div>)}
          {total > 0 && mio === 0 && partes.length > 0 && <p className="texto-2 aire">Todo es de otros: queda como préstamo y no suma en tus gastos.</p>}
          {nuevo && <>{x.con.map(id => <Casilla key={id} si={x.ya.includes(id)} alCambiar={v => x.setYa(v ? [...x.ya, id] : x.ya.filter(y => y !== id))}>¿Ya me pagó {nombreDe(id)}?</Casilla>)}
            {x.con.some(id => x.ya.includes(id)) && <CampoLista nombre="Recibido en" valor={cuentas.some(c => c.id === x.en) ? x.en : cuentas[0]?.id ?? ""} lista={cuentas} alCambiar={x.setEn} />}</>}
        </>}
      </div>}
    </>
  );
}
