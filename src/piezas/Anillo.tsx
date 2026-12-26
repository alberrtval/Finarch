/* El anillo: la firma de Finarch. Un arco por cuenta, según su saldo, y la deuda por dentro en tramos cortos.
   Nunca se desmonta: viaja del centro de Inicio a la esquina de las demás pantallas y vuelve. */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Ref } from "react";
import { useEstado, useMedidas, useResumen } from "../estado.ts";
import { OCULTO, formatear } from "../logica/dinero.ts";
import { activas, esCredito, propias, tarjetas } from "../logica/libro.ts";
import type { Cuenta, Libro } from "../logica/libro.ts";
import { animar, tiempo } from "../navegacion/movimiento.ts";
import { Contador, Monto } from "./comunes.tsx";

type Arco = { a: number; b: number }; // grados desde arriba, como un reloj
type Forma = Record<string, Arco>;
const HUECO = 4, MINIMO = 26, ATERRIZA = 260;

function arco(r: number, a: number, b: number) {
  const p = (g: number) => { const t = (g - 90) * Math.PI / 180; return (100 + r * Math.cos(t)).toFixed(2) + " " + (100 + r * Math.sin(t)).toFixed(2); };
  return `M${p(a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${p(b)}`;
}
function tramos(r: number, a: number, b: number, crece: number) {
  const n = Math.max(1, Math.round((b - a) / 9)), paso = (b - a) / n, aire = Math.min(1.4, paso / 4);
  let d = "";
  for (let i = 0; i < n; i++) d += arco(r, a + i * paso + aire - crece, a + (i + 1) * paso - aire + crece);
  return d;
}
/* Cada arco mide según su saldo, con un mínimo para que se pueda tocar */
function forma(l: Libro, saldo: Record<string, number>): Forma {
  const f: Forma = {}, de = (c: Cuenta) => saldo[c.id] ?? 0, con = propias(l).filter(c => de(c) > 0), suma = con.reduce((s, c) => s + de(c), 0);
  const total = 360 - HUECO * con.length, minimo = Math.min(MINIMO, total / Math.max(1, con.length));
  let w = con.map(c => Math.max(minimo, de(c) / suma * total));
  const sobra = w.reduce((x, y) => x + y, 0) - total, grande = w.reduce((x, y) => x + Math.max(0, y - minimo), 0);
  if (sobra > 0 && grande > 0) w = w.map(x => x - sobra * Math.max(0, x - minimo) / grande);
  let a = HUECO / 2;
  con.forEach((c, i) => { f[c.id] = { a, b: a + w[i]! }; a += w[i]! + HUECO; });
  /* La deuda, por dentro: un tramo por tarjeta, uno detrás de otro */
  const deben = tarjetas(l).filter(c => de(c) < 0), debe = -deben.reduce((s, c) => s + de(c), 0);
  if (debe > 0) {
    const arco = suma > 0 ? Math.max(30 * deben.length, Math.min(352, debe / suma * 360)) : 352, cada = Math.min(arco, 352) - HUECO * (deben.length - 1);
    a = 2; for (const c of deben) { const ancho = Math.max(cada / deben.length / 2, -de(c) / debe * cada); f[c.id] = { a, b: Math.min(358, a + ancho) }; a += ancho + HUECO; }
  }
  return f;
}
/* Tres tonos que se repiten en orden si tienes más cuentas */
export const tonoDe = (l: Libro, c: Cuenta) => (esCredito(c) ? "deuda" : String(Math.max(0, propias(l).findIndex(x => x.id === c.id)) % 3 + 1));

type Props = { ref: Ref<HTMLDivElement>; carga: "lista" | "cargando" | "error"; sello: boolean; espera: boolean; quieto: boolean; alAbrir: (id: string) => void };

export function Anillo({ ref, carga, sello, espera, quieto, alAbrir }: Props) {
  const { oculto, libro } = useEstado(), { saldo, total } = useResumen(), { anillo: S } = useMedidas(), cuentas = activas(libro);
  const [elegida, setElegida] = useState<string | null>(null), [ultima, setUltima] = useState<Cuenta | null>(null);
  const svg = useRef<SVGSVGElement>(null), regla = useRef<HTMLSpanElement>(null), actual = useRef<Forma>({}), habiaSello = useRef(false);
  const meta = useMemo(() => (carga === "lista" ? forma(libro, saldo) : {}), [libro, saldo, carga]);
  const sel = !sello && elegida && meta[elegida] ? cuentas.find(c => c.id === elegida) ?? null : null;
  if (sel && sel !== ultima) setUltima(sel); // conserva el nombre mientras se desvanece
  if (sello && elegida) setElegida(null);

  const pintar = useCallback((f: Forma) => {
    svg.current?.querySelectorAll<SVGGElement>("g[data-id]").forEach(g => {
      const x = f[g.dataset.id!], ve = !!x && x.b - x.a > 0.6, [filo, relleno, toque] = g.children as unknown as SVGPathElement[];
      g.style.display = ve ? "" : "none";
      if (!ve) return;
      const debe = g.dataset.tono === "deuda", r = debe ? 79 : 91, e = 1.2 / r * 180 / Math.PI;
      filo!.setAttribute("d", debe ? tramos(r, x.a, x.b, e) : arco(r, x.a - e, x.b + e));
      relleno!.setAttribute("d", debe ? tramos(r, x.a, x.b, 0) : arco(r, x.a, x.b));
      toque!.setAttribute("d", arco(debe ? 72 : 98, x.a, x.b));
    });
  }, []);

  /* Los arcos crecen o se encogen hasta su nueva medida. Si vienes de otra pantalla, esperan a que el anillo aterrice */
  useLayoutEffect(() => {
    if (espera) { habiaSello.current = sello; if (!Object.keys(actual.current).length) { actual.current = meta; pintar(meta); } return; }
    const de = actual.current, ids = [...new Set([...Object.keys(de), ...Object.keys(meta)])];
    const igual = ids.every(id => de[id] && meta[id] && Math.abs(de[id].a - meta[id].a) < 0.01 && Math.abs(de[id].b - meta[id].b) < 0.01);
    const retraso = habiaSello.current && !sello ? ATERRIZA : 0;
    habiaSello.current = sello;
    if (igual) { pintar(meta); return; }
    pintar(de);
    return animar(tiempo("cuenta"), p => {
      const f: Forma = {};
      for (const id of ids) {
        const x = de[id] ?? { a: meta[id]!.a, b: meta[id]!.a }, y = meta[id] ?? { a: x.a, b: x.a };
        if (p === 1 && !meta[id]) continue;
        f[id] = { a: x.a + (y.a - x.a) * p, b: x.b + (y.b - x.b) * p };
      }
      actual.current = f; pintar(f);
    }, retraso);
  }, [meta, espera, sello, pintar]);

  /* Mide el texto con la letra real y lo achica hasta que cabe dentro del anillo */
  const ajustar = useCallback((texto: string, el: HTMLElement) => {
    const r = regla.current, caja = el.closest<HTMLElement>(".cifras"); if (!r || !caja) return;
    const poner = () => {
      const max = Math.round(S * 0.165);
      r.style.fontSize = max + "px"; r.textContent = texto;
      caja.style.fontSize = Math.max(14, Math.floor(max * Math.min(1, S * 0.64 / (r.offsetWidth || 1)))) + "px";
    };
    poner(); document.fonts?.ready.then(poner, () => {});
  }, [S]);

  const cual = sel ?? ultima, vSel = cual ? saldo[cual.id] ?? 0 : 0, credito = !!cual && esCredito(cual) && vSel < 0;
  const nombreSel = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { if (cual && nombreSel.current) ajustar(oculto ? OCULTO : formatear(vSel), nombreSel.current); }, [cual, vSel, oculto, ajustar]);

  const tocar = (id: string) => (elegida === id ? alAbrir(id) : setElegida(id)); // el primer toque nombra, el segundo abre
  return (
    <div ref={ref} className={`anillo${sello ? " sello" : ""}${sel ? " con-elegida" : ""}`} data-carga={carga} data-vacio={Object.keys(meta).length ? undefined : ""} inert={sello || quieto}>
      {/* Va primero: el total la necesita para medirse al abrir la app */}
      <span className="num regla" ref={regla} aria-hidden="true" />
      <svg ref={svg} viewBox="0 0 200 200" role="group" aria-label="Tus cuentas">
        <circle className="pista" cx="100" cy="100" r="79" />
        <circle className="pista pulso" cx="100" cy="100" r="91" />
        {cuentas.map(c => (
          <g key={c.id} data-id={c.id} data-tono={tonoDe(libro, c)} className={sel && sel.id !== c.id ? "tenue" : ""}>
            <path className="filo" /><path className="relleno" />
            <path className="toque" role="button" tabIndex={0} aria-label={`${c.nombre}: ${oculto ? "monto oculto" : formatear(saldo[c.id] ?? 0)}`}
              onClick={() => tocar(c.id)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tocar(c.id); } }} />
          </g>
        ))}
      </svg>
      <button className="centro-anillo" onClick={() => setElegida(null)}>
        <span className="cara cara-total" aria-hidden={!!sel}><span className="rotulo">Total neto</span><b className="num cifras">{carga === "lista" ? <Contador v={total} espera={espera} retraso={ATERRIZA} alCambiar={ajustar} /> : <span className="monto" aria-hidden="true">···</span>}</b><span key={carga} className="sub monto">{carga === "lista" ? "El dinero que tienes hoy" : carga === "cargando" ? "Cargando" : "No se pudo cargar"}</span></span>
        <span className="cara cara-cuenta" aria-hidden={!sel}><span key={cual?.id} className="rotulo monto">{cual?.nombre}</span><b className={`num cifras${credito ? " es-deuda" : ""}`}><span ref={nombreSel}><Monto v={vSel} /></span></b></span>
      </button>
      <button className="abrir" inert={!sel} onClick={() => sel && alAbrir(sel.id)} aria-label={cual ? "Abrir " + cual.nombre : "Abrir"}><span>Abrir ›</span></button>
    </div>
  );
}
