/* El viaje del anillo: se mueve desde donde estaba hasta donde queda, con Web Animations.
   No usa View Transitions porque el navegador ignora los toques mientras duran: al anotar se perdían
   las primeras teclas. Así la pantalla nueva responde desde el primer instante.
   Mientras dura, data-viaje apaga el vidrio. */
import { curva, reducido, tiempo } from "./movimiento.ts";

const raiz = document.documentElement, COLA = 200;
let turno = 0, vuelo: Animation | null = null, medir: ((cuadros: number[]) => void) | null = null;
/* Quien quiera saber si los viajes van lentos (App.tsx, para el vidrio) */
export const alMedir = (f: typeof medir) => { medir = f; };

/* Anota cuánto tarda cada cuadro durante el viaje y un momento después, cuando el vidrio vuelve */
function cronometrar(ms: number, mio: number) {
  const f = medir, cuadros: number[] = [], t0 = performance.now(); let antes = t0, visible = !document.hidden;
  if (!f) return;
  const tic = () => {
    const t = performance.now(); cuadros.push(t - antes); antes = t; visible &&= !document.hidden;
    if (mio !== turno) return; // otro viaje lo interrumpió
    if (t - t0 < ms) requestAnimationFrame(tic); else if (visible) f(cuadros);
  };
  requestAnimationFrame(tic);
}

/* cambiar(true): deja un momento la pantalla anterior para que se desvanezca */
export function viajar(cambiar: (dejarAnterior: boolean) => void, anillo: () => HTMLElement | null, animado: boolean) {
  const mio = ++turno, el = anillo();
  const llegar = () => { if (mio === turno) { delete raiz.dataset.viaje; vuelo = null; } };
  const parar = () => { vuelo?.cancel(); vuelo = null; };
  if (!animado || reducido() || !el?.animate) { parar(); cambiar(false); llegar(); return; }
  raiz.dataset.viaje = "si";
  const desde = getComputedStyle(el).transform; // la posición real, aunque venga a medio vuelo
  parar();
  cambiar(true);
  vuelo = el.animate([{ transform: desde }, { transform: getComputedStyle(el).transform }], { duration: tiempo("viaje"), easing: curva() });
  vuelo.finished.then(llegar, () => {});
  cronometrar(tiempo("viaje") + COLA, mio);
}

/* Cambio de claro a oscuro: un fundido de toda la pantalla */
export function fundir(cambiar: () => void) {
  if (reducido()) { cambiar(); return; }
  if (typeof document.startViewTransition !== "function") {
    cambiar(); document.querySelector(".marco")?.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: tiempo("cambio"), easing: curva() }); return;
  }
  raiz.dataset.fundido = "si";
  const t = document.startViewTransition(cambiar), fin = () => { delete raiz.dataset.fundido; };
  t.ready.catch(() => {}); t.updateCallbackDone.catch(() => {});
  t.finished.then(fin, fin);
}
