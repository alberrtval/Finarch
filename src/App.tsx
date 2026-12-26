import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Medida, almacen, useEstado } from "./estado.ts";
import type { Medidas } from "./estado.ts";
import { Anillo } from "./piezas/Anillo.tsx";
import { Avisos } from "./piezas/Avisos.tsx";
import { cerrarHoja, iniciarRuta, ir } from "./navegacion/ruta.ts";
import type { Ruta } from "./navegacion/ruta.ts";
import { tiempo } from "./navegacion/movimiento.ts";
import { viajar } from "./navegacion/viaje.ts";
import { cuentaDe, deuda } from "./logica/finanzas.ts";
import { Anotar } from "./pantallas/Anotar.tsx";
import { Cuenta } from "./pantallas/Cuenta.tsx";
import { HojaPago } from "./pantallas/HojaPago.tsx";
import { HojaPruebas } from "./pantallas/HojaPruebas.tsx";
import { Inicio } from "./pantallas/Inicio.tsx";
import { Mes } from "./pantallas/Mes.tsx";

type Capa = { n: number; ruta: Ruta; sale: boolean };
const DOBLE_TOQUE = 350;
/* Cada hoja quita solo su propia marca: puede que otra ya esté abriendo */
const quitarMarca = (h: string) => () => { const d = document.documentElement.dataset; if (d.hoja === h) delete d.hoja; };
const pagoFuera = quitarMarca("pagar"), pruebasFuera = quitarMarca("pruebas");
const limitar = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* El tamaño del anillo sale del tamaño de la pantalla: sirve igual en un celular chico que en uno grande */
function medir(ancho: number, alto: number): Medidas & { y: number } {
  const anillo = Math.round(limitar(Math.min(ancho - 120, alto * 0.39), 160, 320));
  return { ancho, alto, anillo, y: 46 + Math.round(limitar((alto - 780) * 0.2, 0, 32)) };
}

export function App() {
  const marco = useRef<HTMLDivElement>(null), anillo = useRef<HTMLDivElement>(null), cambio = useRef(-1e4);
  const [capas, setCapas] = useState<Capa[]>([]);
  const [pedida, setHoja] = useState<Ruta["hoja"]>();
  const [m, setM] = useState(() => medir(innerWidth, innerHeight));
  const { datos, carga } = useEstado();
  /* Si vuelves a una hoja de pago cuando ya no hay deuda, no se abre */
  const hoja = pedida === "pagar" && !deuda(datos) ? undefined : pedida;
  const actual = capas[capas.length - 1]?.ruta ?? { pantalla: "inicio" as const };

  useLayoutEffect(() => {
    const el = marco.current!, tomar = () => {
      const c = el.querySelector(".app")!;
      setM(a => { const b = medir(c.clientWidth || innerWidth, c.clientHeight || innerHeight); return a.ancho === b.ancho && a.alto === b.alto ? a : b; });
    };
    tomar();
    const o = new ResizeObserver(tomar);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  useLayoutEffect(() => {
    let n = 0, antes: Ruta;
    const quitar = new Set<ReturnType<typeof setTimeout>>();
    const { ruta, parar } = iniciarRuta((r, animar) => {
      cambio.current = performance.now();
      if (r.pantalla === antes.pantalla && r.id === antes.id) { antes = r; setHoja(r.hoja); return; }
      antes = r;
      const mio = ++n;
      viajar(dejar => {
        flushSync(() => {
          setHoja(r.hoja);
          setCapas(c => [...(dejar ? c.slice(-1).map(x => ({ ...x, sale: true })) : []), { n: mio, ruta: r, sale: false }]);
        });
        if (dejar) { const id = setTimeout(() => { quitar.delete(id); setCapas(c => c.filter(x => !x.sale || x.n >= mio)); }, tiempo("salida")); quitar.add(id); }
        marco.current?.querySelector<HTMLElement>(".vista:not(.sale)")?.focus({ preventScroll: true });
      }, () => anillo.current, animar);
    });
    antes = ruta;
    setCapas([{ n: 0, ruta, sale: false }]);
    return () => { parar(); quitar.forEach(clearTimeout); };
  }, []);

  /* Al abrir la app y al pasar de cargando a contenido, los bloques entran sin vidrio y luego se enciende */
  useLayoutEffect(() => {
    const r = document.documentElement; r.dataset.entrada = "si";
    const id = setTimeout(() => { delete r.dataset.entrada; }, tiempo("entrada") * 1.8);
    return () => clearTimeout(id);
  }, [carga]);

  /* Debajo de una hoja abierta, el vidrio se apaga: solo la hoja desenfoca */
  useLayoutEffect(() => { if (hoja) document.documentElement.dataset.hoja = hoja; }, [hoja]);

  /* Un doble toque no debe caer en lo que acaba de aparecer debajo del dedo. Las teclas y la cabecera sí responden al instante */
  const filtrar = (e: MouseEvent) => {
    if (e.detail > 0 && performance.now() - cambio.current < DOBLE_TOQUE && !(e.target as Element).closest(".teclas, .opciones, .cabecera")) { e.stopPropagation(); e.preventDefault(); }
  };

  const estilo = { "--s": m.anillo + "px", "--x": Math.round((m.ancho - m.anillo) / 2) + "px", "--y": m.y + "px", "--k": 36 / m.anillo } as CSSProperties;
  return (
    <Medida value={m}>
      <div className="marco" ref={marco} style={estilo} onClickCapture={filtrar}>
        <i className="cielo" aria-hidden="true" />
        <div className="app">
          {capas.map(c => (
            <main key={c.n} className={`vista v-${c.ruta.pantalla}${c.sale ? " sale" : ""}`} inert={c.sale || !!hoja} tabIndex={-1}>
              <Contenido ruta={c.ruta} />
            </main>
          ))}
          <Anillo ref={anillo} datos={datos} carga={carga} sello={actual.pantalla !== "inicio"} espera={actual.pantalla === "anotar"}
            quieto={!!hoja} alAbrir={id => ir({ pantalla: "cuenta", id })} />
        </div>
        <HojaPago abierta={hoja === "pagar"} alCerrar={cerrarHoja} alSalir={pagoFuera} />
        <HojaPruebas abierta={hoja === "pruebas"} alCerrar={cerrarHoja} alSalir={pruebasFuera} />
        <Avisos />
      </div>
    </Medida>
  );
}

function Contenido({ ruta }: { ruta: Ruta }) {
  const id = ruta.id ?? "";
  if (ruta.pantalla === "mes") return <Mes />;
  if (ruta.pantalla === "anotar") return <Anotar />;
  if (ruta.pantalla === "cuenta" && cuentaDe(almacen.estado().datos, id)) return <Cuenta id={id} />;
  return <Inicio />;
}
