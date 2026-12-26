/* Estado de la app. Las pantallas leen y piden cambios aquí; no tocan los datos por su cuenta */
import type { Deposito, Envio } from "../datos/deposito.ts";
import { aplicar, libroVacio } from "./libro.ts";
import type { Cambio, Libro } from "./libro.ts";
import type { Fecha } from "./fechas.ts";

export type Fase = "quieto" | "enviando" | "enviado" | "error";
export type Estado = { libro: Libro; hoy: Fecha; carga: "lista" | "cargando" | "error"; oculto: boolean; sinEnviar: number; fase: Fase; sinSenal: boolean };
export type Aviso = { n: number; texto: string; tono: "bien" | "error"; dura: number; accion?: { texto: string; hacer: () => void } };

type Reloj = { poner: (f: () => void, ms: number) => unknown; quitar: (id: unknown) => void };
type Memoria = { leer: (k: string) => string | null; guardar: (k: string, v: string) => void };
type Opciones = {
  deposito: Deposito; memoria: Memoria; hoy: () => Fecha;
  /* Cómo se envía a internet. null: todavía no hay a dónde (llega con los pasos 5, base de datos, y 7, sincronización) */
  enviar: ((e: Envio[]) => Promise<void>) | null;
  reloj?: Reloj; ahora?: () => number;
  alEscribir?: () => void; // para avisar a otras pestañas abiertas
};
const VISTO = 1300, DURA = 2600, DESHACER = 10000;

/* Código propio de cada cosa que creas: es lo que evita duplicados al enviar (9.13).
   randomUUID solo existe con https, por eso no se usa */
export function codigo(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
}

export function crearAlmacen({ deposito, memoria, hoy, enviar: mandar, reloj = { poner: (f, ms) => setTimeout(f, ms), quitar: id => clearTimeout(id as number) }, ahora = Date.now, alEscribir = () => {} }: Opciones) {
  let e: Estado = { libro: libroVacio(), hoy: hoy(), carga: "cargando", oculto: memoria.leer("oculto") === "si", sinEnviar: 0, fase: "quieto", sinSenal: false };
  let aviso: Aviso | null = null, n = 0, deshacerHasta = 0, tEnvio: unknown, escritura: Promise<unknown> = Promise.resolve();
  const porEscribir = new Set<Cambio[]>(); // lo que ya ves y todavía se está escribiendo
  const conLoMio = (l: Libro) => [...porEscribir].reduce(aplicar, l);
  const oyentes = new Set<() => void>();
  const poner = (x: Partial<Estado>) => { e = { ...e, ...x }; oyentes.forEach(f => f()); };
  const avisar: (texto: string, tono?: Aviso["tono"], extra?: { dura?: number; accion?: Aviso["accion"] }) => void = (texto: string, tono: Aviso["tono"] = "bien", extra: { dura?: number; accion?: Aviso["accion"] } = {}) => { aviso = { n: ++n, texto, tono, dura: extra.dura ?? (extra.accion ? DESHACER : DURA), ...(extra.accion && { accion: extra.accion }) }; deshacerHasta = extra.accion ? ahora() + aviso.dura : 0; oyentes.forEach(f => f()); };

  /* Un aviso que puede esperar: nunca le quita el lugar a un "Deshacer" */
  function avisarLuego(texto: string, dura: number) { const falta = deshacerHasta - ahora(); if (falta > 0) reloj.poner(() => avisarLuego(texto, dura), falta + 50); else avisar(texto, "bien", { dura }); }

  async function cargar() {
    poner({ carga: "cargando" });
    try { const { libro, faltan } = await deposito.leer(); poner({ libro, sinEnviar: faltan, carga: "lista", hoy: hoy() }); void enviar(); }
    catch { poner({ carga: "error" }); }
  }
  async function enviar() {
    if (!mandar || e.fase === "enviando") return;
    reloj.quitar(tEnvio);
    if (!e.sinEnviar || e.sinSenal) { if (e.fase !== "quieto") poner({ fase: "quieto" }); return; }
    poner({ fase: "enviando" });
    let faltan: number;
    try { const lote = await deposito.cola(); await mandar(lote); faltan = await deposito.enviados(lote); }
    catch { poner({ fase: "error" }); return; }
    if (faltan) { poner({ sinEnviar: faltan, fase: "quieto" }); void enviar(); return; } // anotaste algo mientras se enviaba
    poner({ sinEnviar: 0, fase: "enviado" });
    tEnvio = reloj.poner(() => { if (e.fase === "enviado") poner({ fase: "quieto" }); }, VISTO);
  }
  /* Se ve al instante y se escribe enseguida. Si el teléfono no lo pudo guardar, se dice y se vuelve a lo guardado */
  function guardar(cambios: Cambio[]): Promise<boolean> {
    if (!cambios.length) return Promise.resolve(true);
    /* Sin haber leído lo tuyo no se escribe nada: podría pisarlo */
    if (e.carga !== "lista") { avisar("Todavía no se cargó lo que tienes guardado", "error", { dura: 5000 }); return Promise.resolve(false); }
    const cuando = ahora();
    poner({ libro: aplicar(e.libro, cambios) }); porEscribir.add(cambios);
    const p = escritura.then(() => deposito.escribir(cambios.map(c => ({ ...c, id: c.v.id, op: codigo(), cuando }) as Envio)))
      .then(faltan => { porEscribir.delete(cambios); poner({ sinEnviar: faltan }); alEscribir(); void enviar(); return true; },
        async () => { porEscribir.delete(cambios); avisar("No se pudo guardar en este teléfono", "error", { dura: 6000 }); await deposito.leer().then(({ libro }) => poner({ libro: conLoMio(libro) }), () => poner({ carga: "error" })); return false; });
    escritura = p;
    return p;
  }
  /* Otra pestaña cambió algo, o volviste a la app: se lee otra vez lo guardado */
  async function releer() {
    if (e.carga !== "lista") return;
    await escritura;
    try { const { libro, faltan } = await deposito.leer(); if (e.carga === "lista") poner({ libro: conLoMio(libro), sinEnviar: faltan }); } catch { /* sigue lo que ya se veía */ }
  }
  return {
    estado: () => e,
    aviso: () => aviso,
    suscribir: (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; },
    avisar, avisarLuego, cargar, releer, guardar, enviar, ahora,
    /* Al volver a la app puede ser otro día */
    revisarDia() { const h = hoy(); if (h !== e.hoy) poner({ hoy: h }); },
    alternarOculto() { memoria.guardar("oculto", e.oculto ? "no" : "si"); poner({ oculto: !e.oculto }); },
    senal(hay: boolean) { poner({ sinSenal: !hay }); void enviar(); },
    /* Solo para el panel de pruebas */
    romper() { poner({ carga: "error" }); },
    async reemplazar(cambios: Cambio[]) { poner({ carga: "cargando" }); await deposito.vaciar(); await deposito.escribir(cambios.map(c => ({ ...c, id: c.v.id, op: codigo(), cuando: ahora() }) as Envio)); await deposito.enviados(await deposito.cola()); alEscribir(); await cargar(); },
  };
}
export type Almacen = ReturnType<typeof crearAlmacen>;
