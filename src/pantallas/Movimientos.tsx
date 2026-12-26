import { useMemo, useState } from "react";
import { useEstado, useResumen } from "../estado.ts";
import { YA_DEBIAS, gastoDe, ingresoDe } from "../logica/calculos.ts";
import { corta } from "../logica/fechas.ts";
import { anotadas, esCredito } from "../logica/libro.ts";
import { Cabecera, Monto, Opciones, Segun, Vacio, turno } from "../piezas/comunes.tsx";
import { ListaMovimientos } from "../piezas/ListaMovimientos.tsx";

type Filtro = "todos" | "gasto" | "ingreso" | "transferencia";
const FILTROS: { id: Filtro; nombre: string }[] = [{ id: "todos", nombre: "Todos" }, { id: "gasto", nombre: "Gastos" }, { id: "ingreso", nombre: "Ingresos" }, { id: "transferencia", nombre: "Transfer." }];

export function Movimientos() {
  const { libro: l } = useEstado(), { movs } = useResumen(), [f, setF] = useState<Filtro>("todos");
  const lista = useMemo(() => movs.filter(m => f === "todos" || (f === "gasto" ? gastoDe(m) > 0 || !!m.comision : f === "ingreso" ? ingresoDe(m) > 0 : m.clase === f)).reverse(), [movs, f]);
  const g = lista.reduce((s, m) => s + gastoDe(m) + (m.comision ?? 0), 0), i = lista.reduce((s, m) => s + ingresoDe(m), 0); // de un gasto compartido, solo tu parte (11.2)
  return (
    <>
      <Cabecera titulo="Movimientos" />
      <div className="rueda">
        <Segun filas={6}>
          <div className="tarjeta vidrio alto entra" style={turno(0)}>
            <Opciones nombre="" lista={FILTROS} valor={f} alElegir={setF} />
            {(g > 0 || i > 0) && <p className="texto-2 aire">{g > 0 && <>Gastos <b className="num"><Monto v={g} /></b></>}{g > 0 && i > 0 && " · "}{i > 0 && <>Ingresos <b className="num"><Monto v={i} /></b></>}</p>}
          </div>
          <section key={f} className="tarjeta vidrio alto entra" style={turno(1)}>
            {lista.length ? <ListaMovimientos movs={lista} {...((f === "gasto" || f === "ingreso") && { solo: f })} /> : <Vacio titulo="Nada por aquí" texto="Lo que anotes sale en esta lista." />}
          </section>
          {f === "todos" && <section className="tarjeta vidrio alto entra" style={turno(2)}><h2 className="rotulo">Saldos iniciales</h2><ul className="lista quieta">{anotadas(l).map(c => <li key={c.id}><span className="dia">{corta(c.desde)}</span><span className="que">{c.nombre}<small className="texto-2">{esCredito(c) ? YA_DEBIAS : "Lo que tenías ese día"}</small></span><b className="num"><Monto v={esCredito(c) ? -c.inicial! : c.inicial!} /></b></li>)}</ul></section>}
        </Segun>
      </div>
    </>
  );
}
