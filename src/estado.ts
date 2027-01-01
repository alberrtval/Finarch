/* Une el almacén (lógica) con las pantallas (React) */
import { createContext, useContext, useSyncExternalStore } from "react";
import { depositoLocal } from "./datos/deposito.ts";
import { crearAlmacen } from "./logica/almacen.ts";
import type { Almacen, Estado } from "./logica/almacen.ts";
import { resumir } from "./logica/calculos.ts";
import type { Resumen } from "./logica/calculos.ts";
import { aFecha, esFecha } from "./logica/fechas.ts";
import type { Libro } from "./logica/libro.ts";
import { candadoDePestanas, crearSesion } from "./logica/sesion.ts";
import { leerModo, leerVidrio, memoria, oirAjustes, vidrioApagadoSolo } from "./navegacion/ajustes.ts";

/* Modo de pruebas: se abre con /?pruebas. Usa un depósito aparte, así nunca toca lo tuyo.
   Con /?pruebas&hoy=2026-04-18 finge que es otro día */
const q = new URLSearchParams(location.search);
export const PRUEBAS = q.has("pruebas");
const fingido = PRUEBAS ? q.get("hoy") : null;
const hoy = () => (fingido && esFecha(fingido) ? fingido : aFecha(new Date()));
export const falla = { si: false };
const envioFingido = async () => { await new Promise(r => setTimeout(r, 700)); if (falla.si) throw new Error("falla fingida"); };

/* Quién usa la app. En modo de pruebas, o si falta una de las dos variables, funciona sin usuario */
export const sesion = crearSesion({
  url: PRUEBAS ? "" : import.meta.env.VITE_SUPABASE_URL, clave: PRUEBAS ? "" : import.meta.env.VITE_SUPABASE_CLAVE_PUBLICA,
  origen: location.origin, memoria, pedir: (...a) => fetch(...a), candado: candadoDePestanas,
  enlace: { leer: () => location.hash, limpiar: () => history.replaceState(history.state, "", location.pathname + location.search) },
});
export const useSesion = () => useSyncExternalStore(sesion.suscribir, sesion.estado);

/* Cada persona tiene su propio depósito en el teléfono (11.13). "finarch", sin nombre, es el de antes de que hubiera usuarios: no se toca ni se le da a nadie.
   Cambia solo cuando entra otra persona, y App se monta de nuevo. Lo que se estaba escribiendo termina en el depósito de su dueño */
export let almacen: Almacen;
let abierto = "", canal: BroadcastChannel | null = null;
function abrirAlmacen() {
  const { fase, usuario, aviso } = sesion.estado(), nombre = PRUEBAS ? "finarch-pruebas" : fase === "sin configurar" ? "finarch" : usuario && "finarch-" + usuario.id;
  if (!nombre) return;
  if (nombre !== abierto) {
    abierto = nombre; canal?.close();
    /* Dos pestañas o ventanas abiertas: cuando una guarda, la otra vuelve a leer */
    const mio = canal = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(nombre);
    const nuevo = almacen = crearAlmacen({ deposito: depositoLocal(nombre), memoria, hoy, enviar: PRUEBAS ? envioFingido : null, alEscribir: () => { if (mio === canal) mio?.postMessage(1); } });
    if (mio) mio.onmessage = () => void nuevo.releer();
    void nuevo.cargar();
  }
  if (aviso) { almacen.avisar(aviso.texto, aviso.tono, { dura: 6000 }); sesion.quitarAviso(); } // lo que dejó un enlace del correo
}
/* Con una sesión guardada, el almacén queda abierto antes de pintar, sin esperar a internet (9.13) */
export function iniciarEstado() {
  sesion.suscribir(abrirAlmacen); abrirAlmacen();
  void sesion.iniciar();
  addEventListener("storage", e => { if (!PRUEBAS && (e.key === null || e.key.startsWith("finarch:"))) sesion.releer(); });
}
export const useEstado = (): Estado => useSyncExternalStore(almacen.suscribir, almacen.estado);
export const useAviso = () => useSyncExternalStore(almacen.suscribir, almacen.aviso);

/* Lo calculado se guarda hasta que cambie el libro o el día: todas las pantallas comparten la misma cuenta */
let ultimo: { l: Libro; h: string; r: Resumen } | null = null;
export function resumenDe({ libro, hoy: h }: Estado): Resumen {
  if (ultimo?.l !== libro || ultimo.h !== h) ultimo = { l: libro, h, r: resumir(libro, h) };
  return ultimo.r;
}
export const useResumen = () => resumenDe(useEstado());

export const useVidrio = () => useSyncExternalStore(oirAjustes, leerVidrio);
export const useVidrioSolo = () => useSyncExternalStore(oirAjustes, vidrioApagadoSolo);
export const useModo = () => useSyncExternalStore(oirAjustes, leerModo);

/* Medidas de la pantalla, para el gráfico y el anillo */
export type Medidas = { ancho: number; alto: number; anillo: number };
export const Medida = createContext<Medidas>({ ancho: 375, alto: 667, anillo: 240 });
export const useMedidas = () => useContext(Medida);
