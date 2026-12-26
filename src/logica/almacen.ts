/* Estado de la app. Las pantallas leen y piden cambios aquí; no tocan los datos por su cuenta.
   En este esqueleto todo vive en la memoria: al cerrar la app, vuelve a los datos inventados. */
import { anotarGasto, pagarTarjeta } from "./finanzas.ts";
import type { Datos, Resultado } from "./finanzas.ts";
import { demo, vacio } from "./demo.ts";

export type Fase = "quieto" | "enviando" | "enviado" | "error";
export type Estado = {
  datos: Datos;
  origen: "demo" | "vacio";
  carga: "lista" | "cargando" | "error";
  oculto: boolean;
  sinEnviar: number;
  fase: Fase;
  /* Solo para probar: finge que no hay señal o que el servidor falla */
  sinSenal: boolean;
  falla: boolean;
};
export type Aviso = { n: number; texto: string; tono: "bien" | "error" };

type Reloj = { poner: (f: () => void, ms: number) => unknown; quitar: (id: unknown) => void };
type Memoria = { leer: (k: string) => string | null; guardar: (k: string, v: string) => void };

const ENVIO = 700, VISTO = 1300, CARGA = 1800;

/* Código propio de cada movimiento: es lo que evitará duplicados al enviar (9.13).
   randomUUID solo existe con https, por eso no se usa */
export function codigo(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, "0")).join("");
}

export function crearAlmacen(memoria: Memoria, reloj: Reloj = { poner: (f, ms) => setTimeout(f, ms), quitar: id => clearTimeout(id as number) }) {
  let e: Estado = { datos: demo(), origen: "demo", carga: "lista", oculto: memoria.leer("oculto") === "si", sinEnviar: 0, fase: "quieto", sinSenal: false, falla: false };
  let aviso: Aviso | null = null, n = 0;
  let tEnvio: unknown, tCarga: unknown;
  const oyentes = new Set<() => void>();
  const poner = (x: Partial<Estado>) => { e = { ...e, ...x }; oyentes.forEach(f => f()); };
  const avisar = (texto: string, tono: Aviso["tono"] = "bien") => { aviso = { n: ++n, texto, tono }; oyentes.forEach(f => f()); };

  /* Envío simulado: no sale nada a internet. El de verdad llega en los pasos 5 (base de datos) y 7 (sincronización) */
  function enviar() {
    reloj.quitar(tEnvio);
    if (!e.sinEnviar) { if (e.fase !== "quieto") poner({ fase: "quieto" }); return; }
    if (e.sinSenal) { poner({ fase: "quieto" }); return; }
    poner({ fase: "enviando" });
    tEnvio = reloj.poner(() => {
      if (e.falla) { poner({ fase: "error" }); return; }
      poner({ sinEnviar: 0, fase: "enviado" });
      tEnvio = reloj.poner(() => poner({ fase: "quieto" }), VISTO);
    }, ENVIO);
  }
  function guardar(r: Resultado): Resultado {
    if (r.ok) { poner({ datos: r.datos, sinEnviar: e.sinEnviar + 1 }); enviar(); }
    return r;
  }

  return {
    estado: () => e,
    aviso: () => aviso,
    suscribir: (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; },
    avisar,
    anotar: (monto: number, categoria: string, desde: string) => guardar(anotarGasto(e.datos, { id: codigo(), monto, categoria, desde })),
    pagar: (desde: string) => guardar(pagarTarjeta(e.datos, desde, codigo())),
    enviar,
    alternarOculto() { memoria.guardar("oculto", e.oculto ? "no" : "si"); poner({ oculto: !e.oculto }); },
    /* Vuelve a cargar sin tocar lo anotado ni lo que falta enviar */
    reintentar() {
      reloj.quitar(tCarga);
      poner({ carga: "cargando" });
      tCarga = reloj.poner(() => { poner({ carga: "lista" }); if (e.sinEnviar && e.fase !== "enviando") enviar(); }, CARGA);
    },
    /* ---- Solo para el panel de pruebas ---- */
    senal(hay: boolean) { poner({ sinSenal: !hay }); enviar(); },
    fallar(si: boolean) { poner({ falla: si }); if (!si && e.fase === "error") enviar(); },
    cargar(que: Estado["origen"]) {
      reloj.quitar(tCarga); reloj.quitar(tEnvio);
      poner({ carga: "cargando", fase: "quieto" });
      tCarga = reloj.poner(() => poner({ datos: que === "vacio" ? vacio() : demo(), origen: que, carga: "lista", sinEnviar: 0, fase: "quieto" }), CARGA);
    },
    romper() { reloj.quitar(tCarga); poner({ carga: "error" }); },
  };
}
export type Almacen = ReturnType<typeof crearAlmacen>;
