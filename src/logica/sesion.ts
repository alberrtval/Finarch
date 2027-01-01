/* Quién está usando la app: crear la cuenta con invitación, entrar y recuperar la contraseña.
   Habla con Supabase Auth con fetch. Sin señal nadie sale de su cuenta (9.13).
   La contraseña nunca se guarda, y ni ella ni los códigos de acceso salen en el estado, los avisos o la consola */
export type Usuario = { id: string; correo: string };
export type FaseSesion = "sin configurar" | "cargando" | "fuera" | "dentro" | "nueva contraseña";
export type AvisoSesion = { texto: string; tono: "bien" | "error" };
export type EstadoSesion = {
  fase: FaseSesion;
  usuario: Usuario | null; // solo dentro: su id dice qué depósito se abre
  correo: string; // para mostrarlo o dejarlo ya escrito
  vencida: boolean; // estabas dentro y el servidor pide que entres otra vez: lo anotado sigue en el teléfono
  aviso: AvisoSesion | null; // lo que dejó un enlace del correo
};
export type Motivo = "red" | "servicio" | "espera" | "datos" | "sin confirmar" | "contraseña" | "invitacion" | "correo" | "cerrado" | "enlace" | "sin configurar";
export type Resultado = { ok: true; mensaje: string } | { ok: false; motivo: Motivo; mensaje: string };
export type Acceso = { ok: true; token: string } | { ok: false; motivo: "fuera" | "red" | "servicio" };

/* recibido y vence usan la hora de este teléfono, nunca la del servidor: así no importa si el reloj está mal puesto */
type Claves = { acceso: string; refresco: string; recibido: number; vence: number };
type Guardada = { usuario: Usuario; claves: Claves | null }; // sin claves: el servidor las rechazó
type Memoria = { leer: (k: string) => string | null; guardar: (k: string, v: string) => void; borrar: (k: string) => void };
type Reloj = { ahora: () => number; poner: (f: () => void, ms: number) => unknown; quitar: (id: unknown) => void };
type Candado = <T>(f: () => Promise<T>) => Promise<T>;
type Opciones = {
  url?: string | undefined; clave?: string | undefined; // si falta una, la app funciona sin usuario
  origen: string; // a dónde vuelven los enlaces del correo
  enlace: { leer: () => string; limpiar: () => void }; // lo que va después de # en la dirección
  memoria: Memoria; pedir: typeof fetch; reloj?: Reloj;
  candado?: Candado; // para que dos pestañas no renueven a la vez
};
type Respuesta = { tipo: "bien"; datos: unknown } | { tipo: "error"; estado: number; codigo: string; texto: string; razones: string[] } | { tipo: "red" } | { tipo: "servicio" };
type Fallo = Exclude<Respuesta, { tipo: "bien" }>;

const MARGEN = 60_000, ESPERA = 15_000, ENLACE_DURA = 3_600_000;
const SESION = "sesion", RECUPERAR = "recuperar", REGISTRO = "registro", PIDIO = "pidio"; // los dos últimos: el correo con el que aquí se creó la cuenta o se pidió recuperarla

const objeto = (x: unknown): Record<string, unknown> => (x && typeof x === "object" ? x as Record<string, unknown> : {});
const texto = (x: unknown) => (typeof x === "string" ? x : "");
const numero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const json = (s: string): unknown => { try { return JSON.parse(s); } catch { return null; } };
const mismoCorreo = (a: string, b: string) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

/* El id le da nombre al depósito del teléfono: solo se acepta con su forma normal */
function usuarioDe(x: unknown, correo: unknown = objeto(x).email): Usuario | null {
  const id = texto(objeto(x).id);
  return /^[\w-]{1,64}$/.test(id) ? { id, correo: texto(correo) } : null;
}
function guardadaDe(crudo: string | null): Guardada | null {
  const o = objeto(json(crudo ?? "")), usuario = usuarioDe(o.usuario, objeto(o.usuario).correo), c = objeto(o.claves);
  if (!usuario) return null;
  if (o.claves === null) return { usuario, claves: null };
  const acceso = texto(c.acceso), refresco = texto(c.refresco);
  return acceso && refresco && numero(c.recibido) && numero(c.vence) ? { usuario, claves: { acceso, refresco, recibido: c.recibido, vence: c.vence } } : null;
}
function clavesDe(x: unknown, pedido: number): Claves | null {
  const o = objeto(x), acceso = texto(o.access_token), refresco = texto(o.refresh_token), dura = Number(o.expires_in);
  return acceso && refresco ? { acceso, refresco, recibido: pedido, vence: pedido + (dura > 0 ? dura : 3600) * 1000 } : null;
}
/* Solo para saber de quién dice ser un enlace. Quien decide si vale es el servidor */
function duenoDe(token: string): Usuario | null {
  try {
    const o = objeto(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))));
    return usuarioDe({ id: o.sub }, o.email);
  } catch { return null; }
}

export type Enlace = { tipo: "nada" } | { tipo: "error"; vencido: boolean } | { tipo: "claves"; recuperar: boolean; datos: Record<string, string> };
export function leerEnlace(hash: string): Enlace {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  if (q.has("error") || q.has("error_code")) return { tipo: "error", vencido: q.get("error_code") === "otp_expired" || /expired|invalid/i.test(q.get("error_description") ?? "") };
  if (!q.has("access_token")) return { tipo: "nada" };
  return q.get("access_token") && q.get("refresh_token") ? { tipo: "claves", recuperar: q.get("type") === "recovery", datos: Object.fromEntries(q) } : { tipo: "error", vencido: false };
}

/* Un candado entre pestañas del mismo navegador. Una pestaña congelada puede quedarse con él: a los 10 segundos se sigue sin esperarla */
export const candadoDePestanas: Candado = async f => {
  if (typeof navigator === "undefined" || !navigator.locks) return f();
  const corte = new AbortController(), t = setTimeout(() => corte.abort(), 10_000);
  let empezo = false;
  try { return await navigator.locks.request("finarch-sesion", { signal: corte.signal }, () => { empezo = true; clearTimeout(t); return f(); }) as Awaited<ReturnType<typeof f>>; }
  catch (e) { if (empezo) throw e; return f(); }
  finally { clearTimeout(t); }
};

const mal = (motivo: Motivo, mensaje: string): Resultado => ({ ok: false, motivo, mensaje });
const ENVIADO = "Revisa tu correo. Si hay una cuenta con esa dirección, te llegará un enlace. Si no llega, espera unos minutos y pide otro.";
const REVISA = "Revisa tu correo y abre el enlace para confirmar tu cuenta. Si ya tenías una, entra con tu contraseña.";
const ENLACE_VENCIDO = "Ese enlace venció o ya se usó. Pide otro.";
/* En el iPhone, el enlace se abre en Safari, que no comparte nada con la app instalada */
const DESDE_ICONO = " Si usas Finarch desde el ícono de tu teléfono, hazlo ahí.";

/* El límite de correos de una sola dirección ("after 47 seconds") solo aparece si esa cuenta existe */
const limiteDeCorreos = (f: Fallo) => f.tipo === "error" && (f.codigo === "over_email_send_rate_limit" || /email rate limit|only request this (after|once)/i.test(f.texto));
const limiteDeUno = (f: Fallo) => f.tipo === "error" && /only request this (after|once)/i.test(f.texto);

/* Al pedir un correo, estas fallas solo salen si la cuenta existe (o si no existe): no se muestran */
const delataCuenta = (f: Fallo) => limiteDeCorreos(f) || (f.tipo === "error" && (["email_address_not_authorized", "user_not_found", "email_not_confirmed", "user_banned"].includes(f.codigo) || /error sending/i.test(f.texto)));

const esLaMisma = (r: Respuesta) => r.tipo === "error" && (r.codigo === "same_password" || /different from the old password/i.test(r.texto));

/* Lo que responde el servidor, en palabras sencillas (0.3). El texto original nunca se muestra */
function explicar(f: Fallo): Resultado {
  if (f.tipo === "red") return mal("red", "No hay conexión. Revisa tu señal y prueba otra vez.");
  const servicio = mal("servicio", "El servicio no respondió bien. Prueba otra vez en unos minutos.");
  if (f.tipo === "servicio") return servicio;
  const es = (...c: string[]) => c.includes(f.codigo), dice = (r: RegExp) => r.test(f.texto);
  if (limiteDeCorreos(f)) return mal("espera", "Ahora no se pueden enviar más correos. Prueba otra vez dentro de una hora.");
  if (f.estado === 429) return mal("espera", "Hubo muchos intentos seguidos. Espera unos minutos y prueba otra vez.");
  if (es("invalid_credentials") || dice(/invalid login credentials/i)) return mal("datos", "El correo o la contraseña no coinciden.");
  if (es("email_not_confirmed") || dice(/email not confirmed/i)) return mal("sin confirmar", "Falta confirmar tu correo. Abre el enlace que te enviamos.");
  if (esLaMisma(f)) return mal("contraseña", "Esa ya es tu contraseña. Escribe una distinta.");
  if (dice(/password.*longer than/i)) return mal("contraseña", "Esa contraseña es demasiado larga. Usa 72 letras o menos.");
  if (es("weak_password") || dice(/password should/i)) {
    if (f.razones.includes("pwned") || dice(/known to be weak/i)) return mal("contraseña", "Esa contraseña es muy conocida y fácil de adivinar. Escribe otra.");
    const min = /at least (\d+) characters/i.exec(f.texto)?.[1];
    if (min) return mal("contraseña", `La contraseña es muy corta. Usa al menos ${min} letras o números.`);
    return mal("contraseña", f.razones.includes("characters") || dice(/at least one character/i) ? "A la contraseña le faltan tipos de letra. Combina mayúsculas, minúsculas, números y símbolos." : "La contraseña es muy fácil. Usa una más larga.");
  }
  if (es("email_address_not_authorized")) return mal("correo", "Todavía no se pueden enviar correos a esa dirección.");
  if (es("email_address_invalid") || dice(/(validate|invalid).*email|email.*invalid/i)) return mal("correo", "Ese correo no parece válido. Revísalo.");
  if (es("signup_disabled", "email_provider_disabled")) return mal("cerrado", "Por ahora no se pueden crear cuentas.");
  if (es("user_banned")) return mal("cerrado", "No se puede entrar con esta cuenta.");
  return servicio;
}
/* Rechazo claro de la sesión. Cualquier otra falla (red, servidor caído, clave de la app mal puesta) no saca a nadie */
const RECHAZOS = ["refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned", "invalid_grant"];
const rechazaSesion = (f: Fallo) => f.tipo === "error" && f.estado >= 400 && f.estado < 500 && f.estado !== 429 && (RECHAZOS.includes(f.codigo) || /invalid refresh token/i.test(f.texto));
const rechazaEnlace = (f: Fallo) => f.tipo === "error" && f.estado >= 400 && f.estado < 500 && (["bad_jwt", "no_authorization", "session_not_found", "session_expired", "user_not_found"].includes(f.codigo) || /invalid JWT|token is expired/i.test(f.texto));

export function crearSesion({ url = "", clave = "", origen, enlace, memoria, pedir, candado = f => f(), reloj = { ahora: () => Date.now(), poner: (f, ms) => setTimeout(f, ms), quitar: id => clearTimeout(id as number) } }: Opciones) {
  const base = url.trim().replace(/\/+$/, ""), publica = clave.trim(), configurada = !!base && !!publica;
  let actual: Guardada | null = null, recuperar: Guardada | null = null, dudosa: Guardada | null = null, cargando = true, aviso: AvisoSesion | null = null, seGuarda = true, renovando: Promise<"bien" | "fuera" | "red" | "servicio"> | null = null;
  let e: EstadoSesion = { fase: configurada ? "cargando" : "sin configurar", usuario: null, correo: "", vencida: false, aviso: null };
  const oyentes = new Set<() => void>();

  function publicar() {
    const fase: FaseSesion = !configurada ? "sin configurar" : cargando ? "cargando" : recuperar ? "nueva contraseña" : actual?.claves ? "dentro" : "fuera";
    const u = fase === "dentro" ? actual!.usuario : null, usuario = u && e.usuario?.id === u.id && e.usuario.correo === u.correo ? e.usuario : u;
    const x: EstadoSesion = { fase, usuario, correo: (fase === "nueva contraseña" ? recuperar : actual)?.usuario.correo ?? "", vencida: fase === "fuera" && !!actual, aviso };
    if ((Object.keys(x) as (keyof EstadoSesion)[]).every(k => x[k] === e[k])) return;
    e = x; oyentes.forEach(f => f());
  }
  const leer = (k: string) => { try { return memoria.leer(k); } catch { return null; } };
  const borrar = (k: string) => { try { memoria.borrar(k); } catch { /* sin permiso para guardar: no había nada */ } };
  /* Si el teléfono no deja guardar, la sesión dura mientras la app siga abierta */
  function escribir(k: string, v: unknown) { const s = JSON.stringify(v); try { memoria.guardar(k, s); return memoria.leer(k) === s; } catch { return false; } }
  function poner(g: Guardada) {
    actual = g; seGuarda = escribir(SESION, g);
    if (!seGuarda && guardadaDe(leer(SESION))?.usuario.id !== g.usuario.id) borrar(SESION); // que al abrir no aparezca la cuenta de otra persona
    publicar();
  }
  const enDisco = () => (seGuarda ? guardadaDe(leer(SESION)) : null);
  const saliste = () => { if (!seGuarda) return false; try { return memoria.leer(SESION) === null; } catch { return false; } }; // otra pestaña cerró la sesión
  const vigente = (c: Claves) => { const t = reloj.ahora(); return t >= c.recibido - MARGEN && t < c.vence - MARGEN; }; // si el reloj retrocedió, no se sabe cuánto le queda

  async function llamar(metodo: string, ruta: string, cuerpo: unknown, token?: string): Promise<Respuesta> {
    const corte = new AbortController(); let t: unknown;
    const tarde = new Promise<Respuesta>(ok => { t = reloj.poner(() => { corte.abort(); ok({ tipo: "red" }); }, ESPERA); });
    const ida = async (): Promise<Respuesta> => {
      let r: Response, crudo: string;
      try {
        r = await pedir(base + "/auth/v1/" + ruta, { method: metodo, signal: corte.signal, cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer",
          headers: { apikey: publica, ...(cuerpo !== undefined && { "Content-Type": "application/json" }), ...(token && { Authorization: "Bearer " + token }) }, ...(cuerpo !== undefined && { body: JSON.stringify(cuerpo) }) });
        crudo = await r.text();
      } catch { return { tipo: "red" }; }
      const datos = json(crudo), o = objeto(datos);
      if (r.ok) return datos && typeof datos === "object" ? { tipo: "bien", datos } : { tipo: "servicio" }; // un wifi con página de entrada responde 200 con otra cosa
      if (r.status >= 502 && r.status <= 504) return { tipo: "servicio" };
      const razones = objeto(o.weak_password).reasons;
      return { tipo: "error", estado: r.status, codigo: texto(o.error_code) || texto(o.code) || texto(o.error), texto: texto(o.msg) || texto(o.message) || texto(o.error_description), razones: Array.isArray(razones) ? razones.map(texto) : [] };
    };
    try { return await Promise.race([ida(), tarde]); } finally { reloj.quitar(t); }
  }
  const aDonde = "redirect_to=" + encodeURIComponent(origen);

  function adentro(datos: unknown, pedido: number): boolean {
    const claves = clavesDe(datos, pedido), usuario = usuarioDe(objeto(datos).user);
    if (!claves || !usuario) return false;
    recuperar = null; borrar(RECUPERAR); borrar(REGISTRO); borrar(PIDIO); aviso = null; cargando = false;
    poner({ usuario, claves });
    return true;
  }

  /* Renueva el acceso. El código de renovar sirve una sola vez, por eso va uno a la vez, también entre pestañas */
  function renovar(rechazado?: string) {
    return (renovando ??= candado(async () => {
      const antes = enDisco();
      if (antes && antes.claves?.refresco !== actual?.claves?.refresco) { actual = antes; publicar(); } // otra pestaña ya lo hizo
      const quien = actual, c = quien?.claves;
      if (!quien || !c) return "fuera";
      if (vigente(c) && c.acceso !== rechazado) return "bien";
      const pedido = reloj.ahora(), r = await llamar("POST", "token?grant_type=refresh_token", { refresh_token: c.refresco });
      /* Mientras tanto alguien pudo entrar aquí o en otra pestaña: lo más nuevo manda */
      if (saliste()) { actual = null; publicar(); return "fuera"; }
      const ahora = enDisco();
      if (actual?.claves?.refresco === c.refresco && ahora && ahora.claves?.refresco !== c.refresco) { actual = ahora; publicar(); }
      if (actual?.claves?.refresco !== c.refresco) return actual?.claves ? "bien" : "fuera";
      if (r.tipo === "bien") {
        const claves = clavesDe(r.datos, pedido), usuario = usuarioDe(objeto(r.datos).user) ?? quien.usuario;
        if (!claves || usuario.id !== quien.usuario.id) return "servicio";
        poner({ usuario: usuario.correo ? usuario : quien.usuario, claves });
        return "bien";
      }
      if (rechazaSesion(r)) { poner({ usuario: quien.usuario, claves: null }); return "fuera"; }
      return r.tipo === "red" ? "red" : "servicio";
    }).finally(() => { renovando = null; }));
  }

  const soltarEnlace = () => { recuperar = null; dudosa = null; borrar(RECUPERAR); };
  /* Igual que al confirmar: un enlace ajeno no te mete en la cuenta de otra persona ni saca la tuya.
     Entra directo si es la cuenta que ya estaba aquí, o si el enlace se pidió en este navegador y no hay otra abierta */
  function cambiada(usuario: Usuario, claves: Claves) {
    const estaba = enDisco() ?? actual, mia = estaba?.usuario.id === usuario.id, otra = !mia && !!estaba?.claves, pedida = mismoCorreo(texto(json(leer(PIDIO) ?? "")), usuario.correo);
    soltarEnlace(); borrar(PIDIO);
    aviso = { texto: otra ? "La contraseña de ese correo ya cambió, pero aquí está abierta otra cuenta." : mia || pedida ? "Tu contraseña nueva ya está lista." : "Tu contraseña nueva ya está lista. Entra con ella." + DESDE_ICONO, tono: "bien" };
    if (mia || (pedida && !otra)) { borrar(REGISTRO); poner({ usuario, claves }); } else publicar();
  }
  async function abrirEnlace(l: Exclude<Enlace, { tipo: "nada" }>) {
    if (l.tipo === "error") { aviso = { texto: l.vencido ? "Ese enlace venció o ya se usó. Si ya confirmaste tu correo, entra con tu contraseña. Si no, pide otro enlace para lo que ibas a hacer." : "Ese enlace no funcionó. Pide otro.", tono: "error" }; return; }
    const claves = clavesDe(l.datos, reloj.ahora()), dueno = claves && duenoDe(claves.acceso);
    if (!claves || !dueno) { aviso = { texto: "Ese enlace no funcionó. Pide otro.", tono: "error" }; return; }
    /* El enlace sirve una vez: se guarda aparte por si recargas, sin tocar la sesión que ya estaba */
    if (l.recuperar) { recuperar = { usuario: dueno, claves }; escribir(RECUPERAR, recuperar); return; }
    aviso = { texto: "Tu correo quedó confirmado. Entra con tu correo y tu contraseña." + DESDE_ICONO, tono: "bien" };
    if (actual?.claves) { if (actual.usuario.id === dueno.id) aviso = { texto: "Tu correo quedó confirmado.", tono: "bien" }; else aviso = { texto: "Ese correo quedó confirmado, pero aquí está abierta otra cuenta.", tono: "bien" }; return; }
    /* Solo entra directo si la cuenta se creó en este navegador: así un enlace ajeno no te mete en la cuenta de otra persona */
    if (!mismoCorreo(texto(json(leer(REGISTRO) ?? "")), dueno.correo)) return;
    const r = await llamar("GET", "user", undefined, claves.acceso), usuario = r.tipo === "bien" ? usuarioDe(r.datos) : null;
    /* Mientras se comprobaba pudo entrar otra pestaña */
    if (enDisco()?.claves) { actual = enDisco(); aviso = null; return; }
    if (usuario && mismoCorreo(texto(json(leer(REGISTRO) ?? "")), usuario.correo)) { aviso = null; borrar(REGISTRO); poner({ usuario, claves }); }
  }

  const correoVale = (c: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c);
  const CORREO_MAL = mal("correo", "Ese correo no parece válido. Revísalo."), SIN_CONFIGURAR = mal("sin configurar", "La app no está conectada a internet todavía."), FALTA_CLAVE = mal("contraseña", "Escribe tu contraseña.");
  const revisar = (correo: string, contrasena?: string) => (!configurada ? SIN_CONFIGURAR : !correoVale(correo) ? CORREO_MAL : contrasena === "" ? FALTA_CLAVE : null);
  /* Pedir un correo responde lo mismo exista o no la cuenta. Las fallas que no dependen de eso sí se dicen */
  async function pedirCorreo(ruta: string, correo: string, mas: object): Promise<Resultado> {
    const c = correo.trim(), no = revisar(c); if (no) return no;
    const r = await llamar("POST", ruta + "?" + aDonde, { email: c, ...mas });
    if (r.tipo === "bien") return { ok: true, mensaje: ENVIADO };
    return delataCuenta(r) ? { ok: true, mensaje: ENVIADO } : explicar(r);
  }

  return {
    estado: () => e,
    suscribir: (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; },
    quitarAviso() { aviso = null; publicar(); },

    /* Se llama una vez al abrir, antes de pintar. Con una sesión guardada entra al instante, sin esperar a internet (9.13) */
    async iniciar() {
      const l = leerEnlace(enlace.leer());
      if (l.tipo !== "nada") enlace.limpiar(); // lo primero: las claves no se quedan en la dirección ni en el historial
      if (!configurada) return;
      const crudo = leer(SESION), pendiente = leer(RECUPERAR);
      actual = guardadaDe(crudo);
      if (crudo && !actual) { borrar(SESION); aviso = { texto: "No se pudo leer tu sesión. Entra otra vez: lo que anotaste sigue en este teléfono.", tono: "error" }; }
      const p = guardadaDe(pendiente), edad = p?.claves ? reloj.ahora() - p.claves.recibido : -1;
      if (p && edad >= 0 && edad < ENLACE_DURA) recuperar = p; else if (pendiente) borrar(RECUPERAR);
      if (l.tipo !== "nada") await abrirEnlace(l);
      cargando = false; publicar();
      if (actual?.claves && !vigente(actual.claves)) await renovar();
    },

    async crearCuenta(correo: string, contrasena: string, invitacion: string): Promise<Resultado> {
      const c = correo.trim(), codigo = invitacion.trim(), no = revisar(c, contrasena); if (no) return no;
      if (!codigo) return mal("invitacion", "Escribe tu código de invitación.");
      const pedido = reloj.ahora(), r = await llamar("POST", "signup?" + aDonde, { email: c, password: contrasena, data: { invitacion: codigo } });
      if (r.tipo === "bien") { if (adentro(r.datos, pedido)) return { ok: true, mensaje: "" }; escribir(REGISTRO, c); return { ok: true, mensaje: REVISA }; }
      /* Ninguna de estas dos dice si el correo ya tenía cuenta */
      if (limiteDeUno(r) || (r.tipo === "error" && (["user_already_exists", "email_exists"].includes(r.codigo) || /already registered/i.test(r.texto)))) { escribir(REGISTRO, c); return { ok: true, mensaje: REVISA }; }
      if (r.tipo === "error" && /database error/i.test(r.texto)) return mal("invitacion", "No se pudo crear la cuenta. Revisa el código de invitación: puede estar mal escrito o ya usado.");
      return explicar(r);
    },

    async entrar(correo: string, contrasena: string): Promise<Resultado> {
      const c = correo.trim(), no = revisar(c, contrasena); if (no) return no;
      const pedido = reloj.ahora(), r = await llamar("POST", "token?grant_type=password", { email: c, password: contrasena });
      if (r.tipo !== "bien") return explicar(r);
      return adentro(r.datos, pedido) ? { ok: true, mensaje: "" } : explicar({ tipo: "servicio" });
    },

    async recuperar(correo: string): Promise<Resultado> {
      const r = await pedirCorreo("recover", correo, {});
      if (r.ok) escribir(PIDIO, correo.trim());
      return r;
    },
    /* Otro correo para confirmar la cuenta: el primero vence */
    reenviar: (correo: string) => pedirCorreo("resend", correo, { type: "signup" }),

    async ponerContrasena(nueva: string): Promise<Resultado> {
      if (!configurada) return SIN_CONFIGURAR;
      const quien = recuperar; if (!quien?.claves) return mal("enlace", ENLACE_VENCIDO);
      if (!nueva) return mal("contraseña", "Escribe tu contraseña nueva.");
      const r = await llamar("PUT", "user", { password: nueva }, quien.claves.acceso);
      /* Si el envío anterior se quedó sin respuesta, "esa ya es tu contraseña" quiere decir que sí se guardó */
      const yaEstaba = dudosa === quien && esLaMisma(r), usuario = r.tipo === "bien" ? usuarioDe(r.datos) : yaEstaba ? quien.usuario : null;
      if (usuario) { if (recuperar === quien) cambiada(usuario, quien.claves); return { ok: true, mensaje: "Tu contraseña nueva ya está lista." }; }
      if (r.tipo === "bien" || r.tipo === "red" || r.tipo === "servicio") dudosa = quien;
      if (r.tipo === "bien") return explicar({ tipo: "servicio" });
      if (!rechazaEnlace(r)) return explicar(r);
      if (recuperar === quien) { soltarEnlace(); aviso = { texto: ENLACE_VENCIDO, tono: "error" }; publicar(); }
      return mal("enlace", ENLACE_VENCIDO);
    },
    /* Dejar la contraseña como estaba y volver a donde estabas */
    cancelarContrasena() {
      if (recuperar && dudosa === recuperar) aviso = { texto: "No se pudo saber si tu contraseña cambió. Prueba con la nueva y, si no sirve, con la de antes.", tono: "bien" };
      soltarEnlace(); publicar();
    },

    /* Cerrar sesión (11.6). Sale aunque no haya señal y no borra nada de lo anotado en el teléfono.
       Al servidor se le avisa para que ese acceso deje de servir, solo en este aparato */
    salir() {
      const c = actual?.claves; if (!c) return;
      actual = null; soltarEnlace(); [SESION, REGISTRO, PIDIO].forEach(borrar);
      aviso = { texto: "Cerraste tu sesión. Lo que anotaste sigue en este teléfono y lo verás al entrar otra vez.", tono: "bien" };
      publicar();
      void llamar("POST", "logout?scope=local", undefined, c.acceso);
    },

    /* Otra pestaña entró, salió o renovó (evento "storage") */
    releer() { if (!configurada || cargando) return; const s = enDisco(); if (s || (actual && saliste())) { actual = s; publicar(); } },

    /* Para enviar datos (sincronización): un acceso que sirve ahora, y solo si sigue dentro esa misma persona.
       Si el servidor lo rechazó con 401, se pide otra vez pasando el rechazado */
    async acceso(id: string, rechazado?: string): Promise<Acceso> {
      const mio = () => (actual?.usuario.id === id ? actual.claves : null);
      let c = mio();
      if (!c) return { ok: false, motivo: "fuera" };
      if (vigente(c) && c.acceso !== rechazado) return { ok: true, token: c.acceso };
      const r = await renovar(rechazado);
      c = mio();
      if (!c) return { ok: false, motivo: "fuera" };
      return r === "bien" ? { ok: true, token: c.acceso } : { ok: false, motivo: r };
    },
  };
}
export type Sesion = ReturnType<typeof crearSesion>;
