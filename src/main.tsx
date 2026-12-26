import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./tema/lavanda.css";
import "./tema/base.css";
import { App } from "./App.tsx";
import { Red } from "./piezas/Red.tsx";
import { almacen } from "./estado.ts";
import { iniciarAjustes } from "./navegacion/ajustes.ts";

iniciarAjustes();
void almacen.cargar();
addEventListener("online", () => void almacen.enviar());
document.addEventListener("visibilitychange", () => { if (!document.hidden) { almacen.revisarDia(); void almacen.releer(); } });
/* Le pide al teléfono que no borre lo guardado si se queda sin espacio */
navigator.storage?.persist?.().catch(() => {});
addEventListener("touchstart", () => {}, { passive: true }); // activa :active en Safari

createRoot(document.getElementById("raiz")!).render(<StrictMode><Red><App /></Red></StrictMode>);

/* Abrir sin señal: solo con https (paso 4, publicarla) o en esta computadora */
if (import.meta.env.PROD && "serviceWorker" in navigator && isSecureContext)
  addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });
