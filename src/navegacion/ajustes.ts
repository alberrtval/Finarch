/* Preferencias de este teléfono: modo claro u oscuro y vidrio. No son datos de dinero */
export type Modo = "auto" | "claro" | "oscuro";
const raiz = document.documentElement, sistema = matchMedia("(prefers-color-scheme: dark)");
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach(f => f());
export const oirAjustes = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

/* El modo de pruebas tiene sus propias preferencias: no cambia las tuyas */
const PREFIJO = new URLSearchParams(location.search).has("pruebas") ? "finarch-pruebas:" : "finarch:";
export const memoria = {
  leer(k: string) { try { return localStorage.getItem(PREFIJO + k); } catch { return null; } },
  guardar(k: string, v: string) { try { localStorage.setItem(PREFIJO + k, v); } catch { /* sin espacio o en modo privado: no pasa nada */ } },
  borrar(k: string) { try { localStorage.removeItem(PREFIJO + k); } catch { /* en modo privado no había nada */ } },
};
export const leerModo = (): Modo => { const m = memoria.leer("modo"); return m === "claro" || m === "oscuro" ? m : "auto"; };

export function aplicarModo() {
  const m = leerModo(), oscuro = m === "oscuro" || (m === "auto" && sistema.matches);
  raiz.dataset.modo = oscuro ? "oscuro" : "claro";
  const c = getComputedStyle(raiz).getPropertyValue("--fondo").trim();
  if (c) document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = c;
}
export const ponerModo = (m: Modo) => { memoria.guardar("modo", m); aplicarModo(); avisar(); };

/* El vidrio se apaga de dos formas. "vidrio" es lo que tú elegiste y siempre manda.
   "vidrio-solo" lo escribe la app cuando varios viajes van lentos, y solo vale si tú no has elegido */
const eleccion = () => { const v = memoria.leer("vidrio"); return v === "si" || v === "no" ? v : null; };
export const leerVidrio = () => (eleccion() ?? memoria.leer("vidrio-solo")) !== "no";
export const vidrioApagadoSolo = () => !eleccion() && memoria.leer("vidrio-solo") === "no";
export const vigilaVidrio = () => !eleccion() && memoria.leer("vidrio-solo") !== "no";
const aplicarVidrio = () => { raiz.dataset.vidrio = leerVidrio() ? "si" : "no"; avisar(); };
export function ponerVidrio(si: boolean) { memoria.guardar("vidrio", si ? "si" : "no"); aplicarVidrio(); }
export function apagarVidrioSolo() { memoria.guardar("vidrio-solo", "no"); aplicarVidrio(); }

export function iniciarAjustes() {
  aplicarVidrio(); aplicarModo();
  sistema.addEventListener("change", aplicarModo);
}
