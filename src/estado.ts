/* Une el almacén (lógica) con las pantallas (React) */
import { createContext, useContext, useSyncExternalStore } from "react";
import { crearAlmacen } from "./logica/almacen.ts";
import type { Estado } from "./logica/almacen.ts";
import { memoria } from "./navegacion/ajustes.ts";

export const almacen = crearAlmacen(memoria);
export const useEstado = (): Estado => useSyncExternalStore(almacen.suscribir, almacen.estado);
export const useAviso = () => useSyncExternalStore(almacen.suscribir, almacen.aviso);

/* Medidas de la pantalla, para el gráfico y el anillo */
export type Medidas = { ancho: number; alto: number; anillo: number };
export const Medida = createContext<Medidas>({ ancho: 375, alto: 667, anillo: 240 });
export const useMedidas = () => useContext(Medida);
