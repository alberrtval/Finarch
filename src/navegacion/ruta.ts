/* A dónde vas y cómo vuelves. Usa el historial del navegador para que el gesto o botón
   "atrás" de Android y el deslizar desde el borde del iPhone regresen a Inicio y no cierren la app */
export type Pantalla = "inicio" | "mes" | "anotar" | "cuenta";
export type Hoja = "pagar" | "pruebas";
export type Ruta = { pantalla: Pantalla; id?: string; hoja?: Hoja };
type Entrada = { finarch: 1; ruta: Ruta; d: number };
type Oyente = (ruta: Ruta, animar: boolean) => void;

const INICIO: Ruta = { pantalla: "inicio" };
let actual: Entrada = { finarch: 1, ruta: INICIO, d: 0 };
let oyente: Oyente = () => {};
let volviendo: ReturnType<typeof setTimeout> | undefined;
let cola: (() => void) | undefined;

const esEntrada = (s: unknown): s is Entrada => !!s && typeof s === "object" && (s as Entrada).finarch === 1;

export function iniciarRuta(f: Oyente): { ruta: Ruta; parar: () => void } {
  oyente = f;
  if (esEntrada(history.state)) {
    const { hoja: _, ...ruta } = history.state.ruta; // al recargar, la hoja no se vuelve a abrir
    actual = { ...history.state, ruta };
  }
  history.replaceState(actual, "");
  addEventListener("popstate", alVolver);
  return { ruta: actual.ruta, parar: () => removeEventListener("popstate", alVolver) };
}
function alVolver(e: PopStateEvent) {
  clearTimeout(volviendo); volviendo = undefined;
  actual = esEntrada(e.state) ? e.state : { finarch: 1, ruta: INICIO, d: 0 };
  /* Si el navegador ya movió la pantalla con el dedo, no se anima otra vez */
  oyente(actual.ruta, !(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition);
  const f = cola; cola = undefined; f?.();
}
function retroceder(pasos: number, destino: Ruta) {
  if (volviendo !== undefined) return;
  volviendo = setTimeout(() => { // por si el navegador no avisa
    volviendo = undefined; cola = undefined;
    actual = { finarch: 1, ruta: destino, d: 0 }; history.replaceState(actual, ""); oyente(destino, true);
  }, 500);
  history.go(-pasos);
}
export function ir(ruta: Ruta) {
  if (volviendo !== undefined) { cola = () => ir(ruta); return; }
  const a = actual.ruta;
  if (a.pantalla === ruta.pantalla && a.id === ruta.id && a.hoja === ruta.hoja) return;
  const reemplaza = !ruta.hoja && (!!a.hoja || a.pantalla !== "inicio");
  actual = { finarch: 1, ruta, d: reemplaza ? actual.d : actual.d + 1 };
  if (reemplaza) history.replaceState(actual, ""); else history.pushState(actual, "");
  oyente(ruta, true);
}
export const abrirHoja = (hoja: Hoja) => ir({ ...actual.ruta, hoja });
export function cerrarHoja() {
  const { hoja, ...ruta } = actual.ruta;
  if (hoja) retroceder(1, ruta);
}
export function irAInicio() {
  if (actual.d > 0) retroceder(actual.d, INICIO);
}
