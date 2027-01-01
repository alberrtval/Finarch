/* Antes del primer uso (sección 12): entrar, crear tu usuario con invitación y recuperar la contraseña.
   La contraseña solo vive en su campo: no pasa al estado, ni al historial, ni se guarda */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, InputHTMLAttributes, KeyboardEvent, ReactNode } from "react";
import { sesion, useSesion } from "../estado.ts";
import type { Motivo, Resultado } from "../logica/sesion.ts";
import { turno, useTemblor } from "../piezas/comunes.tsx";
import { useDobleToque, useEntrada, useMarco } from "../piezas/marco.ts";

type Vista = "entrar" | "crear" | "olvide" | "reenviar" | "revisa";
type Revisa = { de: "crear" | "olvide" | "reenviar"; texto: string; correo: string }; // correo: a dónde se envió, aunque después cambies el campo
type Ir = (v: Vista) => void;
type Fallo = { n: number; motivo: Motivo; mensaje: string };

/* El paso va en el historial para que "atrás" regrese a Entrar y no cierre la app. Solo va su nombre */
const enHistorial = (): Vista => { const v: unknown = history.state?.entrada; return v === "crear" || v === "olvide" || v === "reenviar" || v === "revisa" ? v : "entrar"; };

export function Entrada() {
  const { fase, correo: conocido, vencida, aviso } = useSesion(), { marco, estilo } = useMarco(), { cambio, filtrar } = useDobleToque();
  const [paso, setPaso] = useState(enHistorial), [revisa, setRevisa] = useState<Revisa | null>(null), [correo, setCorreo] = useState(conocido), zona = useRef<HTMLElement>(null);
  const vista = paso === "revisa" && !revisa ? "entrar" : paso, ver = fase === "fuera" ? vista : fase, antes = useRef(ver), atras = useRef(-1e4);

  useLayoutEffect(() => {
    const r = document.documentElement; delete r.dataset.hoja; delete r.dataset.viaje; // por si la sesión terminó con algo abierto
    if (!history.state?.entrada) history.replaceState({ entrada: "entrar" }, "");
    const alVolver = () => { atras.current = -1e4; setPaso(enHistorial()); };
    addEventListener("popstate", alVolver);
    return () => removeEventListener("popstate", alVolver);
  }, []);
  useEffect(() => { if (conocido) setCorreo(c => c || conocido); }, [conocido]);
  useEntrada(ver);
  /* Al cambiar de pantalla, el lector la anuncia y el teclado no salta solo */
  useLayoutEffect(() => { if (antes.current === ver) return; antes.current = ver; cambio.current = performance.now(); zona.current?.focus({ preventScroll: true }); }, [ver, cambio]);

  const ir: Ir = v => {
    const ahora = enHistorial(); // no lo que se veía: la respuesta pudo llegar después de cambiar de pantalla
    if (v === "entrar" && ahora !== v) { // dos toques seguidos vuelven una sola vez: el segundo saldría de la app
      const t = performance.now(); if (t - atras.current > 500) { atras.current = t; history.back(); }
      return;
    }
    if (v !== ahora) { if (ahora === "entrar") history.pushState({ entrada: v }, ""); else history.replaceState({ entrada: v }, ""); }
    setPaso(v);
  };
  const tocar: Ir = v => { sesion.quitarAviso(); ir(v); };
  const listo = (r: Revisa) => { setRevisa(r); ir("revisa"); };
  const comun = { correo, setCorreo, ir: tocar };

  return (
    <div className="marco" ref={marco} style={estilo} onClickCapture={filtrar}>
      <i className="cielo" aria-hidden="true" />
      <div className="app">
        <main className="vista v-entrada" ref={zona} tabIndex={-1} aria-labelledby="titulo-entrada">
          <header className="cabecera">
            {fase === "fuera" && vista !== "entrar" ? <button type="button" className="a-inicio sin-sello toca" onClick={() => tocar("entrar")}><span>‹ Entrar</span></button>
              : <span className="logo"><svg viewBox="0 0 40 40" aria-hidden="true"><path className="traza" data-tono="1" pathLength={1} d="M20.500 5A15 15 0 1 1 6.900 27.500" /><path className="traza" data-tono="2" pathLength={1} d="M6 25.900A15 15 0 0 1 10.900 7.900" /><path className="traza" data-tono="3" pathLength={1} d="M12.500 6.900A15 15 0 0 1 18.700 5" /></svg><span className="rotulo">Finarch</span></span>}
          </header>
          <div key={ver} className="rueda recorrido">
            <div className="paso">
              {fase === "fuera" && aviso && <Nota error={aviso.tono === "error"} texto={aviso.texto}>{aviso.tono === "error" && vista === "entrar" && <><button type="button" className="boton claro toca" onClick={() => tocar("reenviar")}>Confirmar mi correo</button><button type="button" className="boton claro toca" onClick={() => tocar("olvide")}>Cambiar mi contraseña</button></>}</Nota>}
              {fase === "cargando" ? <Abriendo />
                : fase === "nueva contraseña" ? <Nueva alVencer={() => ir("olvide")} />
                : vista === "crear" ? <Crear {...comun} alListo={listo} />
                : vista === "olvide" || vista === "reenviar" ? <Pedir key={vista} cual={vista} {...comun} alListo={listo} />
                : vista === "revisa" ? <Revisar {...revisa!} ir={tocar} />
                : <Entrar vencida={vencida && !aviso} {...comun} />}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

type Comun = { correo: string; setCorreo: (c: string) => void; ir: Ir };
const Titulo = ({ children }: { children: ReactNode }) => <h1 id="titulo-entrada" className="titulo entra">{children}</h1>;
function Nota({ texto, error, children }: { texto: string; error: boolean; children?: ReactNode }) {
  return <div className="tarjeta vidrio alto entra" role={error ? "alert" : "status"}><p>{texto}</p>{children && <div className="acciones una">{children}</div>}</div>;
}
function Abriendo() {
  return <><Titulo>Abriendo tu enlace</Titulo><div className="tarjeta vidrio cargando entra" role="status" aria-label="Cargando">{[0, 1, 2].map(i => <div key={i} className="hueso" style={turno(i)}><i /><i /></div>)}</div></>;
}

function Entrar({ vencida, correo, setCorreo, ir }: Comun & { vencida: boolean }) {
  const f = useEnvio(d => sesion.entrar(correo, d("contrasena"))), otra = useEnvio(() => sesion.reenviar(correo)), sinConfirmar = f.fallo?.motivo === "sin confirmar";
  return (
    <>
      <Titulo>Entrar</Titulo>
      {vencida && <p className="texto-2 entra">Tu sesión terminó. Entra otra vez: lo que anotaste sigue en este teléfono.</p>}
      <Formulario f={f} boton="Entrar" espera="Entrando" extra={sinConfirmar && <>
        <button type="button" className="boton claro toca ancho cambia" aria-busy={otra.espera} aria-disabled={otra.espera} onClick={() => otra.enviar(() => "")}><Espera si={otra.espera}>{otra.espera ? "Enviando" : "Enviar otro enlace"}</Espera></button>
        <Mensaje f={otra} />
      </>}>
        <CampoCorreo valor={correo} alCambiar={setCorreo} fallo={f.fallo} />
        <CampoClave nombre="Contraseña" auto="current-password" fallo={f.fallo} />
      </Formulario>
      <div className="enlaces entra" style={turno(2)}>
        <button type="button" className="boton toca" onClick={() => ir("olvide")}>Olvidé mi contraseña</button>
        <button type="button" className="boton claro toca ancho" onClick={() => ir("crear")}>Crear usuario</button>
      </div>
    </>
  );
}

function Crear({ correo, setCorreo, ir, alListo }: Comun & { alListo: (r: Revisa) => void }) {
  const f = useEnvio(d => sesion.crearCuenta(correo, d("contrasena"), d("invitacion")), r => { if (r.mensaje) alListo({ de: "crear", texto: r.mensaje, correo }); });
  return (
    <>
      <Titulo>Crear usuario</Titulo>
      <p className="texto-2 entra">Necesitas un código de invitación. Te lo da quien te invitó.</p>
      <Formulario f={f} boton="Crear usuario" espera="Creando">
        <CampoCorreo valor={correo} alCambiar={setCorreo} fallo={f.fallo} />
        <CampoClave nombre="Contraseña" auto="new-password" fallo={f.fallo} />
        <CampoTexto nombre="Código de invitación" name="invitacion" type="text" autoComplete="off" autoCapitalize="characters" maxLength={80} enterKeyHint="done" ayuda="Cada código sirve una sola vez." mal={f.fallo?.motivo === "invitacion" && f.fallo} />
      </Formulario>
      <div className="enlaces entra" style={turno(2)}><button type="button" className="boton toca" onClick={() => ir("entrar")}>Ya tengo usuario</button></div>
    </>
  );
}

/* La respuesta es la misma exista o no la cuenta */
function Pedir({ cual, correo, setCorreo, alListo }: Comun & { cual: "olvide" | "reenviar"; alListo: (r: Revisa) => void }) {
  const f = useEnvio(() => (cual === "olvide" ? sesion.recuperar(correo) : sesion.reenviar(correo)), r => { sesion.quitarAviso(); alListo({ de: cual, texto: r.mensaje, correo }); });
  return (
    <>
      <Titulo>{cual === "olvide" ? "Olvidé mi contraseña" : "Confirmar tu correo"}</Titulo>
      <p className="texto-2 entra">{cual === "olvide" ? "Te enviamos un enlace para escribir una nueva." : "Te enviamos otro enlace para confirmarlo."}</p>
      <Formulario f={f} boton="Enviar enlace" espera="Enviando"><CampoCorreo valor={correo} alCambiar={setCorreo} fallo={f.fallo} hecho /></Formulario>
    </>
  );
}

function Revisar({ de, texto, correo, ir }: Revisa & { ir: Ir }) {
  const f = useEnvio(() => (de === "olvide" ? sesion.recuperar(correo) : sesion.reenviar(correo)));
  return (
    <>
      <Titulo>Revisa tu correo</Titulo>
      <div className="tarjeta vidrio alto entra" style={turno(1)}>
        <svg className="dibujo sobre" viewBox="0 0 64 64" aria-hidden="true"><path className="traza" pathLength={1} d="M10 16h44v32H10z" /><path className="traza t2" pathLength={1} d="M10 18l22 18 22-18" /></svg>
        <p className="tu-correo">{correo.trim()}</p>
        <p className="texto-2 aire">{texto}</p>
        <p className="texto-2">{de === "olvide" ? "Si el enlace se abre en otra ventana, escribe ahí la nueva, vuelve aquí y entra con ella." : "Si el enlace se abre en otra ventana, vuelve aquí y entra con tu contraseña."}</p>
        <div className="acciones una">
          <button type="button" className="boton claro toca" aria-busy={f.espera} aria-disabled={f.espera} onClick={() => f.enviar(() => "")}><Espera si={f.espera}>{f.espera ? "Enviando" : "Enviar otro enlace"}</Espera></button>
          <button type="button" className="boton lleno toca" onClick={() => ir("entrar")}>Ir a Entrar</button>
        </div>
        <Mensaje f={f} />
      </div>
    </>
  );
}

/* El correo va a la vista: así sabes de qué cuenta es el enlace, y el teléfono guarda la contraseña donde toca */
function Nueva({ alVencer }: { alVencer: () => void }) {
  const { correo } = useSesion();
  const f = useEnvio(d => sesion.ponerContrasena(d("contrasena")), undefined, r => { if (r.motivo === "enlace" && sesion.estado().fase === "fuera") alVencer(); });
  return (
    <>
      <Titulo>Escribe una contraseña nueva</Titulo>
      <Formulario f={f} boton="Guardar contraseña" espera="Guardando">
        <CampoTexto nombre="Tu correo" name="correo" type="email" autoComplete="username" value={correo} readOnly />
        <CampoClave nombre="Contraseña nueva" auto="new-password" fallo={f.fallo} />
      </Formulario>
      <div className="enlaces entra" style={turno(2)}><button type="button" className="boton toca" aria-disabled={f.espera} onClick={() => { if (!f.espera) sesion.cancelarContrasena(); }}>Dejar la que tenía</button></div>
    </>
  );
}

/* Un envío a la vez: el segundo toque no hace nada mientras se espera la respuesta */
type Envio = { espera: boolean; fallo: Fallo | null; hecho: { n: number; mensaje: string } | null; enviar: (dato: (k: string) => string) => void };
function useEnvio(hacer: (dato: (k: string) => string) => Promise<Resultado>, alBien?: (r: Extract<Resultado, { ok: true }>) => void, alMal?: (r: Extract<Resultado, { ok: false }>) => void): Envio {
  const ocupado = useRef(false), n = useRef(0), [espera, setEspera] = useState(false), [fallo, setFallo] = useState<Fallo | null>(null), [hecho, setHecho] = useState<Envio["hecho"]>(null);
  async function enviar(dato: (k: string) => string) {
    if (ocupado.current) return;
    ocupado.current = true; setEspera(true); setHecho(null);
    const r = await hacer(dato).catch((): Resultado => ({ ok: false, motivo: "servicio", mensaje: "Algo falló. Prueba otra vez." }));
    ocupado.current = false; setEspera(false); n.current++;
    if (r.ok) { setFallo(null); setHecho({ n: n.current, mensaje: r.mensaje }); alBien?.(r); }
    else { setFallo({ n: n.current, motivo: r.motivo, mensaje: r.mensaje }); alMal?.(r); }
  }
  return { espera, fallo, hecho, enviar: d => void enviar(d) };
}

/* Los errores de un campo van debajo de él y lo enfocan. Los demás, junto al botón */
const DE_CAMPO: Motivo[] = ["correo", "contraseña", "invitacion"];
function Formulario({ f, boton, espera, children, extra }: { f: Envio; boton: string; espera: string; children: ReactNode; extra?: ReactNode }) {
  const { el, temblar } = useTemblor(), forma = useRef<HTMLFormElement>(null), fallo = f.fallo;
  useEffect(() => { if (!fallo) return; temblar(); forma.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [fallo]);
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    f.enviar(k => String(d.get(k) ?? ""));
  }
  /* "Siguiente" en el teclado pasa al campo que falta. Si ya están todos, envía */
  function seguir(e: KeyboardEvent<HTMLFormElement>) {
    const x = e.target as HTMLInputElement; if (e.key !== "Enter" || x.enterKeyHint !== "next") return;
    const campos = [...e.currentTarget.querySelectorAll("input")], otro = campos.slice(campos.indexOf(x) + 1).find(c => !c.value);
    if (otro) { e.preventDefault(); otro.focus(); }
  }
  return (
    <form ref={forma} noValidate onSubmit={enviar} onKeyDown={seguir} className="entra" style={turno(1)}>
      <div className="tarjeta vidrio alto" ref={el}>
        {children}
        {fallo && !DE_CAMPO.includes(fallo.motivo) && <p key={fallo.n} className="es-deuda aire cambia" role="alert">{fallo.mensaje}</p>}
        {extra}
        <button type="submit" className="boton lleno toca" aria-busy={f.espera} aria-disabled={f.espera}><Espera si={f.espera}>{f.espera ? espera : boton}</Espera></button>
      </div>
    </form>
  );
}
const Espera = ({ si, children }: { si: boolean; children: string }) => <span key={children} className={si ? "esperando" : "monto"}>{children}</span>;
const Mensaje = ({ f }: { f: Envio }) => <div role="status">{f.hecho ? <p key={f.hecho.n} className="aire cambia">{f.hecho.mensaje}</p> : f.fallo && <p key={f.fallo.n} className="es-deuda aire cambia">{f.fallo.mensaje}</p>}</div>;

function CampoTexto({ nombre, ayuda, mal, extra, ...resto }: { nombre: string; ayuda?: string; mal?: Fallo | false | undefined; extra?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId(), pie = mal ? mal.mensaje : ayuda;
  return (
    <div className="campo">
      <label className="rotulo" htmlFor={id}>{nombre}</label>
      <span className="con-ojo"><input id={id} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={!!mal} {...(pie && { "aria-describedby": id + "p" })} {...resto} />{extra}</span>
      {pie && <small key={mal ? mal.n : "a"} id={id + "p"} className={mal ? "es-deuda cambia" : "texto-2"} {...(mal && { role: "alert" })}>{pie}</small>}
    </div>
  );
}
const CampoCorreo = ({ valor, alCambiar, fallo, hecho = false }: { valor: string; alCambiar: (v: string) => void; fallo: Fallo | null; hecho?: boolean }) =>
  <CampoTexto nombre="Correo" name="correo" type="email" inputMode="email" autoComplete="email" maxLength={254} enterKeyHint={hecho ? "send" : "next"} value={valor} onChange={e => alCambiar(e.target.value)} mal={fallo?.motivo === "correo" && fallo} />;

/* El ojo muestra u oculta lo que escribes. Al enviar se oculta: así el teléfono no la guarda como un texto cualquiera */
function CampoClave({ nombre, auto, fallo }: { nombre: string; auto: "current-password" | "new-password"; fallo: Fallo | null }) {
  const [ver, setVer] = useState(false), caja = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const forma = caja.current?.form, ocultar = () => setVer(false);
    forma?.addEventListener("submit", ocultar);
    return () => forma?.removeEventListener("submit", ocultar);
  }, []);
  return (
    <CampoTexto nombre={nombre} name="contrasena" type={ver ? "text" : "password"} autoComplete={auto} enterKeyHint={auto === "current-password" ? "go" : "next"} mal={fallo?.motivo === "contraseña" && fallo}
      extra={<button ref={caja} type="button" className="icono ojo toca" aria-pressed={!ver} aria-label="Ocultar contraseña" onPointerDown={e => e.preventDefault()} onClick={() => setVer(!ver)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="2.800" /><path className="tacha" pathLength={1} d="M4 4l16 16" /></svg></button>} />
  );
}
