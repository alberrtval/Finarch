/* Preferencias de este teléfono: modo claro u oscuro y vidrio. No son datos de dinero */
export type Modo = "auto" | "claro" | "oscuro";
const raiz = document.documentElement, sistema = matchMedia("(prefers-color-scheme: dark)");

export const memoria = {
  leer(k: string) { try { return localStorage.getItem("finarch:" + k); } catch { return null; } },
  guardar(k: string, v: string) { try { localStorage.setItem("finarch:" + k, v); } catch { /* sin espacio o en modo privado: no pasa nada */ } },
};
export const leerModo = (): Modo => { const m = memoria.leer("modo"); return m === "claro" || m === "oscuro" ? m : "auto"; };
export const leerVidrio = () => memoria.leer("vidrio") !== "no";

export function aplicarModo() {
  const m = leerModo(), oscuro = m === "oscuro" || (m === "auto" && sistema.matches);
  raiz.dataset.modo = oscuro ? "oscuro" : "claro";
  const c = getComputedStyle(raiz).getPropertyValue("--fondo").trim();
  if (c) document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = c;
}
export const ponerModo = (m: Modo) => { memoria.guardar("modo", m); aplicarModo(); };
export function ponerVidrio(si: boolean) { memoria.guardar("vidrio", si ? "si" : "no"); raiz.dataset.vidrio = si ? "si" : "no"; }
export function iniciarAjustes() {
  raiz.dataset.vidrio = leerVidrio() ? "si" : "no";
  aplicarModo();
  sistema.addEventListener("change", aplicarModo);
}
