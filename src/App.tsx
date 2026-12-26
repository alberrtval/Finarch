import { memo, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Medida, PRUEBAS, almacen, useEstado } from "./estado.ts";
import type { Medidas } from "./estado.ts";
import { Cabecera, Segun } from "./piezas/comunes.tsx";
import type { Estado } from "./logica/almacen.ts";
import { Anillo } from "./piezas/Anillo.tsx";
import { Avisos } from "./piezas/Avisos.tsx";
import { cerrarHoja, iniciarRuta, ir } from "./navegacion/ruta.ts";
import type { Ruta } from "./navegacion/ruta.ts";
import { tiempo } from "./navegacion/movimiento.ts";
import { alMedir, viajar } from "./navegacion/viaje.ts";
import { apagarVidrioSolo, vigilaVidrio } from "./navegacion/ajustes.ts";
import { crearVigia } from "./logica/fluidez.ts";
import { perfilDe } from "./logica/libro.ts";
import { Amigos, Cobrar, PantallaAmigo } from "./pantallas/Amigos.tsx";
import { Anotar } from "./pantallas/Anotar.tsx";
import { Cuadrar } from "./pantallas/Cuadrar.tsx";
import { Cuenta } from "./pantallas/Cuenta.tsx";
import { Confirmar } from "./pantallas/Confirmar.tsx";
import { Abonar, Deudas, FichaDeuda, PantallaDeuda } from "./pantallas/Deudas.tsx";
import { HojaMovimiento } from "./pantallas/HojaMovimiento.tsx";
import { HojaPruebas } from "./pantallas/HojaPruebas.tsx";
import { Inicio } from "./pantallas/Inicio.tsx";
import { Categorias, Cuentas, Fijos, PantallaCategoria, PantallaCuenta, PantallaFijo } from "./pantallas/Listas.tsx";
import { Mes } from "./pantallas/Mes.tsx";
import { Movimientos } from "./pantallas/Movimientos.tsx";
import { Pagar } from "./pantallas/Pagar.tsx";
import { Ajustes, Perfil } from "./pantallas/Perfil.tsx";
import { PrimerUso } from "./pantallas/PrimerUso.tsx";

type Capa = { n: number; ruta: Ruta; sale: boolean };
const DOBLE_TOQUE = 350;
/* Cada hoja quita solo su propia marca: puede que otra ya esté abriendo */
const quitarMarca = (h: string) => () => { const d = document.documentElement.dataset; if (d.hoja === h) delete d.hoja; };
const movimientoFuera = quitarMarca("movimiento"), pruebasFuera = quitarMarca("pruebas");
const abrirCuenta = (id: string) => ir({ pantalla: "cuenta", id });
const limitar = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/* El tamaño del anillo sale del tamaño de la pantalla: sirve igual en un celular chico que en uno grande */
function medir(ancho: number, alto: number): Medidas & { y: number } {
  const anillo = Math.round(limitar(Math.min(ancho - 120, alto * 0.39), 160, 320));
  return { ancho, alto, anillo, y: 46 + Math.round(limitar((alto - 780) * 0.2, 0, 32)) };
}

export function App() {
  const marco = useRef<HTMLDivElement>(null), anillo = useRef<HTMLDivElement>(null), cambio = useRef(-1e4);
  const [capas, setCapas] = useState<Capa[]>([]);
  const [hoja, setHoja] = useState<Ruta["hoja"]>(), [hojaId, setHojaId] = useState("");
  const [m, setM] = useState(() => medir(innerWidth, innerHeight));
  const { libro, carga } = useEstado(), primera = carga === "lista" && !perfilDe(libro).listo;
  const actual = capas[capas.length - 1]?.ruta ?? { pantalla: "inicio" as const };
  /* Una hoja solo cuenta como abierta si hay algo que mostrar: un movimiento borrado ya no tiene hoja */
  const mov = libro.movimientos[hojaId], tapa = hoja === "pregunta" || (hoja === "movimiento" && (!mov || !!mov.borrado)) ? undefined : hoja;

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
      if (r.pantalla === antes.pantalla && r.id === antes.id) { antes = r; setHoja(r.hoja); if (r.hojaId) setHojaId(r.hojaId); return; }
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

  /* El vidrio se apaga solo si varios viajes van lentos, avisa una vez y no vuelve a opinar. Tu elección en Ajustes siempre manda */
  useLayoutEffect(() => {
    const vigia = crearVigia(() => {
      if (!vigilaVidrio()) return;
      apagarVidrioSolo();
      almacen.avisarLuego("Apagué el efecto de vidrio para que vaya más fluido. Lo enciendes en Perfil, Ajustes", 7000);
    });
    alMedir(c => { if (vigilaVidrio()) vigia.viaje(c); });
    return () => alMedir(null);
  }, []);

  /* Debajo de una hoja abierta, el vidrio se apaga: solo la hoja desenfoca */
  useLayoutEffect(() => { if (tapa) document.documentElement.dataset.hoja = tapa; }, [tapa]);

  /* Un doble toque no debe caer en lo que acaba de aparecer debajo del dedo. Las teclas y la cabecera sí responden al instante */
  const filtrar = (e: MouseEvent) => {
    if (e.detail > 0 && performance.now() - cambio.current < DOBLE_TOQUE && !(e.target as Element).closest(".teclas, .opciones, .cabecera, .aviso")) { e.stopPropagation(); e.preventDefault(); }
  };

  const estilo = { "--s": m.anillo + "px", "--x": Math.round((m.ancho - m.anillo) / 2) + "px", "--y": m.y + "px", "--k": 36 / m.anillo } as CSSProperties;
  return (
    <Medida value={m}>
      <div className="marco" ref={marco} style={estilo} onClickCapture={filtrar}>
        <i className="cielo" aria-hidden="true" />
        <div className="app">
          {capas.map(c => (
            <main key={c.n} className={`vista v-${c.ruta.pantalla === "editar" ? "anotar" : c.ruta.pantalla}${c.sale ? " sale" : ""}`} inert={c.sale || !!tapa} tabIndex={-1}>
              {primera ? <PrimerUso /> : <Contenido ruta={c.ruta} carga={carga} />}
            </main>
          ))}
          {!primera && <Anillo ref={anillo} carga={carga} sello={actual.pantalla !== "inicio"} espera={actual.pantalla === "anotar" || actual.pantalla === "editar"}
            quieto={!!tapa} alAbrir={abrirCuenta} />}
        </div>
        <HojaMovimiento id={hojaId} abierta={hoja === "movimiento"} alCerrar={cerrarHoja} alSalir={movimientoFuera} />
        {PRUEBAS && <HojaPruebas abierta={hoja === "pruebas"} alCerrar={cerrarHoja} alSalir={pruebasFuera} />}
        <Avisos />
      </div>
    </Medida>
  );
}

/* memo: la pantalla que se va no se vuelve a calcular justo cuando nace la nueva */
const Contenido = memo(function Contenido({ ruta, carga }: { ruta: Ruta; carga: Estado["carga"] }) {
  /* Al recargar dentro de una pantalla, primero se lee lo guardado: así ningún formulario nace vacío */
  if (carga !== "lista" && ruta.pantalla !== "inicio") return <><Cabecera titulo="" /><div className="rueda"><Segun filas={5}>{null}</Segun></div></>;
  const id = ruta.id ?? "", l = almacen.estado().libro, c = l.cuentas[id], d = l.deudas[id], a = l.amigos[id];
  switch (ruta.pantalla) {
    case "mes": return <Mes />;
    case "anotar": return <Anotar {...(id && { cuadre: id })} />;
    case "editar": { const m = l.movimientos[id]; if (!m || m.borrado || m.clase === "ajuste") break; return m.clase === "cobro" ? <Cobrar id={m.amigo!} edita={m} /> : m.clase === "abono" ? <Abonar id={m.deuda!} edita={m} /> : <Anotar edita={m} />; }
    case "cuadrar": return <Cuadrar {...(c && { id })} />;
    case "movimientos": return <Movimientos />;
    case "perfil": return <Perfil />;
    case "ajustes": return <Ajustes />;
    case "cuentas": return <Cuentas />;
    case "ficha-cuenta": return <PantallaCuenta id={id} />;
    case "fijos": return <Fijos />;
    case "ficha-fijo": return <PantallaFijo id={id} />;
    case "categorias": return <Categorias />;
    case "ficha-categoria": return <PantallaCategoria id={id} />;
    case "deudas": return <Deudas />;
    case "deuda": if (d && !d.borrado) return <PantallaDeuda id={id} />; break;
    case "ficha-deuda": if (!d?.borrado) return <FichaDeuda id={id} />; break;
    case "abonar": if (d && !d.borrado) return <Abonar id={id} />; break;
    case "amigos": return <Amigos />;
    case "amigo": if (a && !a.borrado) return <PantallaAmigo id={id} />; break;
    case "cobrar": if (a && !a.borrado) return <Cobrar id={id} />; break;
    case "confirmar": return <Confirmar id={id} />;
    case "pagar": if (c) return <Pagar id={id} />; break;
    case "cuenta": if (c) return <Cuenta id={id} />; break;
  }
  return <Inicio />;
});
