import { useEffect, useState } from "react";
import { almacen, useEstado } from "../estado.ts";
import { formatear } from "../logica/dinero.ts";
import { cuentaDe, deuda, propias, saldoDe, tarjetaDe } from "../logica/finanzas.ts";
import { Hoja } from "../piezas/Hoja.tsx";
import { Marca, Monto, turno, useTemblor } from "../piezas/comunes.tsx";

export function HojaPago({ abierta, alCerrar, alSalir }: { abierta: boolean; alCerrar: () => void; alSalir: () => void }) {
  const { datos: d, oculto } = useEstado(), debe = deuda(d), t = tarjetaDe(d), cuentas = propias(d);
  const [desde, setDesde] = useState(""), { el, temblar } = useTemblor();
  useEffect(() => { if (abierta) { const x = almacen.estado().datos; setDesde((propias(x).find(c => saldoDe(x, c.id) >= deuda(x)) ?? propias(x)[0])?.id ?? ""); } }, [abierta]);

  function pagar() {
    const monto = debe, r = almacen.pagar(desde);
    if (!r.ok) {
      if (r.motivo === "nada") { alCerrar(); return; } // doble toque: ya se pagó
      temblar(); almacen.avisar(`En ${cuentaDe(d, desde)?.corto} no alcanza`, "error"); return;
    }
    almacen.avisar(`Pagaste ${oculto ? "la tarjeta" : formatear(monto)} desde ${cuentaDe(d, desde)!.corto}. El total neto no cambia: ya restaba esa deuda`);
    alCerrar();
  }
  return (
    <Hoja abierta={abierta && debe > 0} titulo="Ya pagué" alCerrar={alCerrar} alSalir={alSalir}>
      <h2 className="nombre">Ya pagué</h2>
      <p className="texto-2">{t?.corto} · Por pagar <b className="num es-deuda"><Marca de="deuda" /><Monto v={debe} /></b></p>
      <span className="rotulo">¿Desde qué cuenta?</span>
      <div ref={el}>
        {cuentas.map((c, i) => (
          <button key={c.id} className="eleccion toca entra" style={turno(i + 1)} aria-pressed={c.id === desde} onClick={() => setDesde(c.id)}>
            <i /><span>{c.corto}</span>{saldoDe(d, c.id) < debe && <small>No alcanza</small>}<b className="num"><Monto v={saldoDe(d, c.id)} /></b>
          </button>
        ))}
      </div>
      <p className="texto-2">El total neto no cambia: ya restaba esa deuda.</p>
      <div className="acciones"><button className="boton claro toca" onClick={alCerrar}>Cancelar</button><button className="boton lleno toca" onClick={pagar}>Pagar <Monto v={debe} /></button></div>
    </Hoja>
  );
}
