/* A dónde vas y cómo vuelves. Usa el historial del navegador para que el gesto o botón
   "atrás" de Android y el deslizar desde el borde del iPhone regresen y no cierren la app */
export type Pantalla = "inicio" | "mes" | "anotar" | "editar" | "cuadrar" | "cuenta" | "pagar" | "confirmar" | "movimientos" | "perfil" | "ajustes" | "cuentas" | "ficha-cuenta" | "fijos" | "ficha-fijo" | "categorias" | "ficha-categoria" | "deudas" | "deuda" | "ficha-deuda" | "abonar" | "amigos" | "amigo" | "cobrar";
/* pregunta: una hoja que abre la propia pantalla, como "¿Esto fue después?". Está en el camino para que "atrás" solo la cierre */
export type Hoja = "movimiento" | "pruebas" | "pregunta";
export type Ruta = { pantalla: Pantalla; id?: string; hoja?: Hoja; hojaId?: string };
/* d: cuántos pasos hay hasta Inicio. antes: de dónde vienes, para el nombre del botón de volver. de: la persona que dio ese paso */
type Entrada = { finarch: 1; de?: string; ruta: Ruta; d: number; antes: Ruta | null };
type Oyente = (ruta: Ruta, animar: boolean) => void;

const INICIO: Ruta = { pantalla: "inicio" }, PRIMERA: Entrada = { finarch: 1, ruta: INICIO, d: 0, antes: null };
const NOMBRE: Partial<Record<Pantalla, string>> = { inicio: "Inicio", perfil: "Perfil", cuentas: "Cuentas", fijos: "Fijos", categorias: "Categorías", cuenta: "Cuenta", movimientos: "Lista", cuadrar: "Cuadrar", deudas: "Deudas", deuda: "Deuda", amigos: "Te deben", amigo: "Amigo" };
let actual = PRIMERA, persona = "";
let oyente: Oyente = () => {};
let volviendo: ReturnType<typeof setTimeout> | undefined;
let cola: (() => void) | undefined;

const alPreguntar = new Set<(sigue: boolean) => void>();
export const oirPregunta = (f: (sigue: boolean) => void) => { alPreguntar.add(f); return () => { alPreguntar.delete(f); }; };
let preguntando = false;
export const abrirPregunta = () => { preguntando = true; ir({ ...sinHoja(actual.ruta), hoja: "pregunta" }); };
export const cerrarPregunta = () => { preguntando = false; if (actual.ruta.hoja === "pregunta") cerrarHoja(); };
const esEntrada = (s: unknown): s is Entrada => !!s && typeof s === "object" && (s as Entrada).finarch === 1 && "antes" in s;
/* Los pasos que dejó otra persona en este navegador se descartan: pueden llevar sus montos (11.13) */
const mio = (s: unknown): Entrada => (esEntrada(s) && (s.de ?? "") === persona ? s : { ...PRIMERA, de: persona });
const sinHoja = ({ hoja: _, hojaId: __, ...r }: Ruta): Ruta => r;

export function iniciarRuta(de: string, f: Oyente): { ruta: Ruta; parar: () => void } {
  oyente = f; persona = de;
  const e = mio(history.state);
  actual = { ...e, ruta: sinHoja(e.ruta) };
  addEventListener("popstate", alVolver);
  /* Al recargar, la hoja no se vuelve a abrir: se sale de su paso, para que no quede un "volver" que no hace nada */
  if (e.ruta.hoja && e.d > 0) retroceder(1, actual.ruta); else history.replaceState(actual, "");
  return { ruta: actual.ruta, parar: () => removeEventListener("popstate", alVolver) };
}
function alVolver(e: PopStateEvent) {
  clearTimeout(volviendo); volviendo = undefined;
  actual = mio(e.state);
  if (actual !== e.state) history.replaceState(actual, "");
  if (actual.ruta.hoja !== "pregunta") preguntando = false;
  alPreguntar.forEach(f => f(actual.ruta.hoja === "pregunta"));
  if (actual.ruta.hoja === "pregunta" && !preguntando) { cola = undefined; retroceder(1, sinHoja(actual.ruta)); return; } // "adelante" hacia una pregunta que ya no existe
  /* Si el navegador ya movió la pantalla con el dedo, no se anima otra vez */
  oyente(actual.ruta, !(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition);
  const f = cola; cola = undefined; f?.();
}
function retroceder(pasos: number, destino: Ruta) {
  if (volviendo !== undefined) return;
  volviendo = setTimeout(() => { // por si el navegador no avisa
    volviendo = undefined; cola = undefined;
    actual = { ...PRIMERA, de: persona, ruta: destino, d: Math.max(0, actual.d - pasos) }; history.replaceState(actual, ""); oyente(destino, true);
  }, 500);
  history.go(-pasos);
}
export function ir(ruta: Ruta) {
  if (volviendo !== undefined) { cola = () => ir(ruta); return; }
  const a = actual.ruta;
  if (a.pantalla === ruta.pantalla && a.id === ruta.id && a.hoja === ruta.hoja && a.hojaId === ruta.hojaId) return;
  const reemplaza = !ruta.hoja && !!a.hoja; // de una hoja a otra pantalla: la hoja no queda en el camino
  actual = { finarch: 1, de: persona, ruta, d: reemplaza ? actual.d : actual.d + 1, antes: sinHoja(a) };
  if (reemplaza) history.replaceState(actual, ""); else history.pushState(actual, "");
  oyente(ruta, true);
}
export const abrirHoja = (hoja: Hoja, hojaId?: string) => ir({ ...sinHoja(actual.ruta), hoja, ...(hojaId && { hojaId }) });
export function cerrarHoja() { if (actual.ruta.hoja) retroceder(1, sinHoja(actual.ruta)); }
/* Con una hoja abierta, volver sale de la hoja y de la pantalla */
export function volver() { preguntando = false; if (actual.d > 0) retroceder(Math.min(actual.d, actual.ruta.hoja ? 2 : 1), actual.ruta.hoja ? INICIO : actual.antes ?? INICIO); else if (actual.ruta.pantalla !== "inicio") { actual = { ...PRIMERA, de: persona }; history.replaceState(actual, ""); oyente(INICIO, true); } }
export function irAInicio() { preguntando = false; if (actual.d > 0) retroceder(actual.d, INICIO); }
export const nombreAnterior = () => NOMBRE[actual.antes?.pantalla ?? "inicio"] ?? "Volver";
