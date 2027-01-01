/* Cuadrar (1.15): comparas la app con tu saldo real, una cuenta o todas a la vez */
import { useEffect, useState } from "react";
import { almacen, useEstado } from "../estado.ts";
import { codigo } from "../logica/almacen.ts";
import type { Almacen } from "../logica/almacen.ts";
import { avisoCuadre, cuadrar } from "../logica/acciones.ts";
import type { Arreglo, AvisoCuadre } from "../logica/acciones.ts";
import { saldoAl } from "../logica/calculos.ts";
import { TOPE, aCentavos } from "../logica/dinero.ts";
import type { Centavos } from "../logica/dinero.ts";
import { corta } from "../logica/fechas.ts";
import type { Fecha } from "../logica/fechas.ts";
import { activas, esCredito } from "../logica/libro.ts";
import type { Cambio, Cuenta } from "../logica/libro.ts";
import { ir } from "../navegacion/ruta.ts";
import { CampoFecha, CampoMonto, Casilla } from "../piezas/campos.tsx";
import { Hoja, usePregunta } from "../piezas/Hoja.tsx";
import { PideCuadre } from "../piezas/PrimerDia.tsx";
import { Cabecera, Monto, Segun, Vacio, turno } from "../piezas/comunes.tsx";

/* Lo que ya escribiste se conserva si vas a "Ya me acordé, lo anoto" y vuelves. de: el almacén de quien lo escribió, para que no le aparezca a otra persona (11.13) */
const nada = () => {};
type Escrito = { texto: string; favor?: boolean };
let guardado: { de: Almacen; fecha: Fecha; escrito: Record<string, Escrito>; vistas: string[] } | null = null;
export type Pedido = { cuenta: string; fecha: Fecha; real: Centavos; falta: Centavos };
export const leerPedido = (t: string): Pedido | null => { try { return JSON.parse(t) as Pedido; } catch { return null; } };

export function Cuadrar({ id }: { id?: string }) {
  const { libro: l, hoy } = useEstado(), [antes] = useState(() => (guardado?.de === almacen ? guardado : null));
  const [fecha, setFecha] = useState(antes?.fecha ?? hoy), [escrito, setEscrito] = useState<Record<string, Escrito>>(antes?.escrito ?? {}), [vistas, setVistas] = useState<string[]>(antes?.vistas ?? []);
  const [espera, setEspera] = useState<{ a: AvisoCuadre; cambios: Cambio[]; texto: string } | null>(null), hoja = usePregunta();
  useEffect(() => { guardado = null; }, []);
  const todas = activas(l).filter(c => !id || c.id === id), lista = todas.filter(c => c.desde <= fecha), min = todas.map(c => c.desde).sort()[0] ?? hoy;
  function arreglar(c: Cuenta, real: Centavos, como: Arreglo, texto: string) {
    const l = almacen.estado().libro, cambios = cuadrar(l, c.id, fecha, real, como, codigo(), almacen.ahora());
    /* Arreglar un día anterior mueve lo que ya cuadraste después: avisa y no bloquea (9.4) */
    const a = c.cuadre && c.cuadre.fecha > fecha ? avisoCuadre(l, cambios) : null;
    if (a) { setEspera({ a, cambios, texto }); hoja.abrir(); } else listo(cambios, texto);
  }
  function listo(cambios: Cambio[], texto: string) {
    void almacen.guardar(cambios); almacen.avisar(texto);
  }
  return (
    <>
      <Cabecera titulo="Cuadrar" />
      <div className="rueda"><Segun filas={5}>
        <div className="tarjeta vidrio alto entra" style={turno(0)}>
          <p className="texto-2 aire">Escribe cuánto hay de verdad. {!id && "Lo que dejes en blanco no se compara."}</p>
          <CampoFecha nombre="Al terminar el día" valor={fecha} alCambiar={f => { setFecha(f); setVistas([]); }} min={min} max={hoy} />
        </div>
        {lista.map((c, i) => {
          const x = escrito[c.id] ?? { texto: "" }, cr = esCredito(c), app = saldoAl(l, c.id, fecha), monto = aCentavos(x.texto), real = cr && !x.favor ? -monto : monto, falta = real - app;
          const hecho = x.texto !== "" && c.cuadre?.fecha === fecha && c.cuadre.saldo === real && !falta, poner = (y: Partial<Escrito>) => { setEscrito({ ...escrito, [c.id]: { ...x, ...y } }); setVistas(vistas.filter(v => v !== c.id)); };
          const acordar = () => { guardado = { de: almacen, fecha, escrito, vistas }; const p: Pedido = { cuenta: c.id, fecha, real, falta }; ir({ pantalla: "anotar", id: JSON.stringify(p) }); };
          /* Qué botón resalta (1.16) */
          const gaste = c.tipo === "efectivo" && falta < 0, mal = c.tipo === "efectivo" && falta > 0, tono = (si: boolean) => `boton ${si ? "lleno" : "claro"} toca`;
          return (
            <section key={c.id} className="tarjeta vidrio alto entra" style={turno(i + 1)}>
              <h2 className="nombre">{c.nombre}</h2>
              <p className="texto-2">La app dice {cr && app ? (app < 0 ? "que debes " : "que tienes a favor ") : ""}<Monto v={cr ? Math.abs(app) : app} /></p>
              <CampoMonto nombre={cr ? (x.favor ? "A tu favor" : "Debes") : "Hay"} valor={x.texto} alCambiar={texto => poner({ texto })} />
              {cr && <Casilla si={!!x.favor} alCambiar={favor => poner({ favor })}>Es saldo a mi favor</Casilla>}
              {monto > TOPE ? <p>Ese monto es muy alto.</p> : hecho ? <p className="cambia">Cuadrada el {corta(fecha)}.</p> : x.texto === "" || vistas.includes(c.id) ? null : !falta && c.cuadre && c.cuadre.fecha > fecha ? <p className="cambia">Coincide. Después la cuadraste, el {corta(c.cuadre.fecha)}.</p> : !falta
                ? <div className="acciones una"><button type="button" className="boton lleno toca" onClick={() => arreglar(c, real, "cuadra", `${c.nombre} cuadra`)}>Coincide: marcar como cuadrada</button></div>
                : <div className="cambia"><p>{falta < 0 ? (cr ? "Debes " : "Faltan ") : cr ? "Debes " : "Sobran "}<b className="num"><Monto v={Math.abs(falta)} /></b>{cr && (falta < 0 ? " más de lo que dice la app" : " menos de lo que dice la app")}.</p>
                  <div className="acciones una">
                    <button type="button" className={tono(!gaste && !mal)} onClick={acordar}>Ya me acordé, lo anoto</button>
                    {falta < 0 && <button type="button" className={tono(gaste)} onClick={() => arreglar(c, real, "gaste", "Quedó en “Sin identificar”")}>Los gasté, pero no sé en qué</button>}
                    <button type="button" className={tono(mal)} onClick={() => arreglar(c, real, "ajuste", "Quedó en “Ajustes de saldo”. No es gasto")}>{falta < 0 ? "No los gasté, la app estaba mal" : "La app estaba mal"}</button>
                    <button type="button" className="boton claro toca" onClick={() => setVistas([...vistas, c.id])}>Lo veo después</button>
                  </div></div>}
            </section>
          );
        })}
        {!lista.length && <div className="tarjeta vidrio entra"><Vacio titulo="Nada que cuadrar" texto="Ese día todavía no anotabas ninguna cuenta." /></div>}
      </Segun></div>
      <Hoja abierta={hoja.abierta} titulo="Ya habías cuadrado" alCerrar={hoja.cerrar} alSalir={nada}>{espera && <PideCuadre a={espera.a} boton="Guardar igual" alSi={() => { hoja.cerrar(); listo(espera.cambios, espera.texto); }} alNo={hoja.cerrar} />}</Hoja>
    </>
  );
}
