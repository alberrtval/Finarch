/* Une el almacén (lógica) con las pantallas (React) */
import { createContext, useContext, useSyncExternalStore } from "react";
import { depositoLocal } from "./datos/deposito.ts";
import { crearAlmacen } from "./logica/almacen.ts";
import type { Estado } from "./logica/almacen.ts";
import { resumir } from "./logica/calculos.ts";
import type { Resumen } from "./logica/calculos.ts";
import { aFecha, esFecha } from "./logica/fechas.ts";
import type { Libro } from "./logica/libro.ts";
import { leerModo, leerVidrio, memoria, oirAjustes, vidrioApagadoSolo } from "./navegacion/ajustes.ts";

/* Modo de pruebas: se abre con /?pruebas. Usa un depósito aparte, así nunca toca lo tuyo.
   Con /?pruebas&hoy=2026-04-18 finge que es otro día */
const q = new URLSearchParams(location.search);
export const PRUEBAS = q.has("pruebas");
const fingido = PRUEBAS ? q.get("hoy") : null;
const hoy = () => (fingido && esFecha(fingido) ? fingido : aFecha(new Date()));
export const falla = { si: false };
const envioFingido = async () => { await new Promise(r => setTimeout(r, 700)); if (falla.si) throw new Error("falla fingida"); };

export const deposito = depositoLocal(PRUEBAS ? "finarch-pruebas" : "finarch");
/* Dos pestañas o ventanas abiertas: cuando una guarda, la otra vuelve a leer */
const canal = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(PRUEBAS ? "finarch-pruebas" : "finarch");
export const almacen = crearAlmacen({ deposito, memoria, hoy, enviar: PRUEBAS ? envioFingido : null, alEscribir: () => canal?.postMessage(1) });
if (canal) canal.onmessage = () => void almacen.releer();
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
