import { sesion, useEstado, useModo, useSesion, useVidrio, useVidrioSolo } from "../estado.ts";
import { ponerModo, ponerVidrio } from "../navegacion/ajustes.ts";
import type { Modo } from "../navegacion/ajustes.ts";
import { fundir } from "../navegacion/viaje.ts";
import { ir } from "../navegacion/ruta.ts";
import { amigosDe, cuentasDe, deudasDe, plantillasDe, tuyas } from "../logica/libro.ts";
import { Renglon } from "../piezas/campos.tsx";
import { Cabecera, Opciones, Segun, turno } from "../piezas/comunes.tsx";
import { Hoja, usePregunta } from "../piezas/Hoja.tsx";

const nada = () => {};
const cuantas = (n: number, una: string, varias: string) => (n ? `${n} ${n === 1 ? una : varias}` : "Todavía nada");

export function Perfil() {
  const { libro: l, sinEnviar: n } = useEstado(), { usuario } = useSesion(), cerrar = usePregunta();
  return (
    <>
      <Cabecera titulo="Perfil" />
      <div className="rueda"><Segun filas={4}>
        <div className="tarjeta vidrio alto entra" style={turno(0)}>
          <Renglon nombre="Cuentas y tarjetas" pie={cuantas(cuentasDe(l).length, "guardada", "guardadas")} alTocar={() => ir({ pantalla: "cuentas" })} />
          <Renglon nombre="Sueldo y gastos fijos" pie={cuantas(plantillasDe(l).length, "guardado", "guardados")} alTocar={() => ir({ pantalla: "fijos" })} />
          <Renglon nombre="Deudas" pie={cuantas(deudasDe(l).length, "guardada", "guardadas")} alTocar={() => ir({ pantalla: "deudas" })} />
          <Renglon nombre="Te deben" pie={cuantas(amigosDe(l).length, "amigo", "amigos")} alTocar={() => ir({ pantalla: "amigos" })} />
          <Renglon nombre="Categorías" pie={cuantas(tuyas(l, "gasto").length, "de gasto", "de gasto")} alTocar={() => ir({ pantalla: "categorias" })} />
          <Renglon nombre="Ajustes" pie="Modo oscuro y vidrio" alTocar={() => ir({ pantalla: "ajustes" })} />
        </div>
        {usuario && <div className="enlaces entra" style={turno(1)}>
          <p className="tu-correo">{usuario.correo}</p>
          <button type="button" className="boton claro toca ancho" onClick={cerrar.abrir}>Cerrar sesión</button>
        </div>}
      </Segun></div>
      <Hoja abierta={cerrar.abierta} titulo="¿Cerrar sesión?" alCerrar={cerrar.cerrar} alSalir={nada}>
        <h2 className="nombre">¿Cerrar sesión?</h2>
        {/* Avisa si falta enviar algo (11.6) */}
        <p className="texto-2">{n > 0 && `Tienes ${n} ${n === 1 ? "cambio" : "cambios"} sin guardar en internet. `}Lo que anotaste sigue en este teléfono y lo verás al entrar otra vez con tu correo.</p>
        <div className="acciones una"><button className="boton claro toca" onClick={() => sesion.salir()}>Cerrar sesión</button><button className="boton lleno toca" onClick={cerrar.cerrar}>Seguir aquí</button></div>
      </Hoja>
    </>
  );
}

const MODOS: { id: Modo; nombre: string }[] = [{ id: "auto", nombre: "Automático" }, { id: "claro", nombre: "Claro" }, { id: "oscuro", nombre: "Oscuro" }];
const SI_NO: { id: "si" | "no"; nombre: string }[] = [{ id: "si", nombre: "Encendido" }, { id: "no", nombre: "Apagado" }];
export function Ajustes() {
  const modo = useModo(), vidrio = useVidrio(), solo = useVidrioSolo();
  return (
    <>
      <Cabecera titulo="Ajustes" />
      <div className="rueda">
        <div className="tarjeta vidrio alto entra" style={turno(0)}><Opciones nombre="Modo" lista={MODOS} valor={modo} alElegir={m => fundir(() => ponerModo(m))} /></div>
        <div className="tarjeta vidrio alto entra" style={turno(1)}>
          <Opciones nombre="Vidrio" lista={SI_NO} valor={vidrio ? "si" : "no"} alElegir={v => ponerVidrio(v === "si")} />
          <p key={String(solo)} className="texto-2 aire cambia">{solo ? "Lo apagó la app porque varios cambios de pantalla iban lentos. Si lo enciendes, así se queda." : "Es el efecto borroso detrás de las tarjetas. Lo que elijas aquí se respeta."}</p>
        </div>
      </div>
    </>
  );
}
