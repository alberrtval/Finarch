import { test } from "node:test";
import assert from "node:assert/strict";
import { candadoDePestanas, crearSesion, leerEnlace } from "../src/logica/sesion.ts";

/* Todo inventado: un servidor de mentira que guarda lo que le piden y responde lo que toque */
const ID = "11111111-1111-4111-8111-111111111111", OTRO = "22222222-2222-4222-8222-222222222222", CORREO = "ana@ejemplo.com", HORA = 3_600_000;
type Pedido = { metodo: string; ruta: string; cuerpo: Record<string, unknown>; cabeceras: Record<string, string> };
type Dada = { estado?: number; cuerpo?: unknown; crudo?: string } | "red" | "nunca" | Promise<unknown>;
const jwt = (id: string, correo: string) => `x.${Buffer.from(JSON.stringify({ sub: id, email: correo })).toString("base64url")}.firma`;
const claves = (n: string, id = ID, correo = CORREO) => ({ access_token: "acceso-" + n, refresh_token: "refresco-" + n, expires_in: 3600, user: { id, email: correo } });
const falla = (estado: number, error_code: string, msg = "", mas = {}) => ({ estado, cuerpo: { code: estado, error_code, msg, ...mas } });
const enlaceDe = (tipo: string, id = ID, correo = CORREO) => `#access_token=${jwt(id, correo)}&refresh_token=r-enlace&expires_in=3600&token_type=bearer&type=${tipo}`;
const guardada = (n: string, mas = {}, id = ID) => JSON.stringify({ usuario: { id, correo: CORREO }, claves: { acceso: "acceso-" + n, refresco: "refresco-" + n, recibido: 0, vence: HORA, ...mas } });
const quieto = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };

function preparar({ disco = {} as Record<string, string>, hash = "", url = "https://base.ejemplo/" as string | undefined, clave = "sb_publishable_x" as string | undefined, sinGuardar = false, candado = undefined as undefined | typeof candadoDePestanas } = {}) {
  const pedidos: Pedido[] = [], respuestas: Dada[] = [], direccion = { hash }, hora = { t: 1000 }, timers = new Map<number, () => void>(); let n = 0;
  const pedir = (async (u: string, o: RequestInit) => {
    pedidos.push({ metodo: o.method!, ruta: u.replace("https://base.ejemplo/auth/v1/", ""), cuerpo: o.body ? JSON.parse(o.body as string) : {}, cabeceras: o.headers as Record<string, string> });
    let r = respuestas.shift(); if (r instanceof Promise) r = await r as Dada;
    if (r === "nunca") return new Promise(() => {});
    if (!r || r === "red") throw new TypeError("Failed to fetch");
    const x = r as { estado?: number; cuerpo?: unknown; crudo?: string };
    return new Response(x.crudo ?? JSON.stringify(x.cuerpo ?? {}), { status: x.estado ?? 200 });
  }) as typeof fetch;
  const abrir = () => crearSesion({ url, clave, origen: "https://app.ejemplo", pedir, ...(candado && { candado }), enlace: { leer: () => direccion.hash, limpiar: () => { direccion.hash = ""; } },
    memoria: { leer: k => disco[k] ?? null, guardar: (k, v) => { if (sinGuardar) throw new Error("lleno"); disco[k] = v; }, borrar: k => { delete disco[k]; } },
    reloj: { ahora: () => hora.t, poner: f => { timers.set(++n, f); return n; }, quitar: x => { timers.delete(x as number); } } });
  return { s: abrir(), abrir, disco, pedidos, respuestas, direccion, hora, timers };
}

test("sin los dos datos de la base la app funciona sin usuario", async () => {
  for (const o of [{ url: "" }, { clave: " " }]) {
    const { s, pedidos, direccion } = preparar({ ...o, hash: enlaceDe("signup") }); assert.equal(s.estado().fase, "sin configurar"); await s.iniciar(); assert.equal(s.estado().fase, "sin configurar"); assert.equal(direccion.hash, "");
    assert.equal((await s.entrar(CORREO, "clave-1")).ok, false); assert.deepEqual(await s.acceso(ID), { ok: false, motivo: "fuera" }); assert.equal(pedidos.length, 0);
  }
});
test("la primera vez empieza cargando y queda fuera", async () => {
  const { s, pedidos } = preparar(); assert.equal(s.estado().fase, "cargando"); await s.iniciar();
  assert.deepEqual(s.estado(), { fase: "fuera", usuario: null, correo: "", vencida: false, aviso: null }); assert.equal(pedidos.length, 0);
});
test("crear la cuenta manda la invitación y pide revisar el correo", async () => {
  const { s, pedidos, respuestas, disco } = preparar(); await s.iniciar(); respuestas.push({ cuerpo: { id: ID, email: CORREO } });
  const r = await s.crearCuenta(" " + CORREO + " ", "clave-larga", " abcd-1234 "); assert.equal(r.ok, true); assert.match(r.mensaje, /Revisa tu correo/); assert.equal(s.estado().fase, "fuera");
  assert.deepEqual(pedidos[0], { metodo: "POST", ruta: "signup?redirect_to=https%3A%2F%2Fapp.ejemplo", cuerpo: { email: CORREO, password: "clave-larga", data: { invitacion: "abcd-1234" } }, cabeceras: { apikey: "sb_publishable_x", "Content-Type": "application/json" } });
  assert.ok(!JSON.stringify(disco).includes("clave-larga"));
});
test("un correo que ya tiene cuenta recibe la misma respuesta", async () => {
  const dice: string[] = [];
  for (const d of [{ cuerpo: { id: ID, email: CORREO } }, { cuerpo: { id: OTRO, email: CORREO, identities: [] } }, falla(422, "user_already_exists", "User already registered"), falla(429, "over_email_send_rate_limit", "For security purposes, you can only request this after 47 seconds.")]) {
    const { s, respuestas } = preparar(); await s.iniciar(); respuestas.push(d); dice.push(JSON.stringify(await s.crearCuenta(CORREO, "clave-larga", "abcd")));
  }
  assert.equal(new Set(dice).size, 1);
});
test("cada falla al crear la cuenta se explica en español", async () => {
  const casos: [Dada, string, RegExp][] = [
    [falla(500, "unexpected_failure", "Database error saving new user"), "invitacion", /código de invitación/],
    [{ estado: 500, cuerpo: { code: "unexpected_failure", message: "Database error saving new user" } }, "invitacion", /código/],
    [falla(422, "weak_password", "Password should be at least 8 characters.", { weak_password: { reasons: ["length"] } }), "contraseña", /al menos 8/],
    [falla(422, "weak_password", "Password is known to be weak and easy to guess", { weak_password: { reasons: ["pwned"] } }), "contraseña", /adivinar/],
    [falla(422, "weak_password", "Password should contain at least one character of each", { weak_password: { reasons: ["characters"] } }), "contraseña", /mayúsculas/],
    [falla(400, "validation_failed", "Password cannot be longer than 72 characters"), "contraseña", /larga/],
    [falla(429, "over_email_send_rate_limit", "email rate limit exceeded"), "espera", /una hora/],
    [falla(429, "over_request_rate_limit", "Request rate limit reached"), "espera", /Espera/],
    [falla(400, "email_address_invalid", "Email address is invalid"), "correo", /no parece válido/],
    [falla(422, "signup_disabled", "Signups not allowed for this instance"), "cerrado", /crear cuentas/],
    [falla(500, "unexpected_failure", "Error sending confirmation email"), "servicio", /minutos/],
    ["red", "red", /conexión/], [{ estado: 503, crudo: "<html>" }, "servicio", /servicio/], [{ crudo: "<html>wifi" }, "servicio", /servicio/],
  ];
  for (const [d, motivo, frase] of casos) {
    const { s, respuestas } = preparar(); await s.iniciar(); respuestas.push(d);
    const r = await s.crearCuenta(CORREO, "clave-larga", "abcd"); assert.ok(!r.ok); assert.equal(r.motivo, motivo); assert.match(r.mensaje, frase);
  }
});
test("lo que falta se dice sin llamar al servidor", async () => {
  const { s, pedidos } = preparar(); await s.iniciar(); const m = async (p: Promise<{ ok: boolean; motivo?: string }>) => (await p).motivo;
  assert.deepEqual([await m(s.crearCuenta("ana", "x", "y")), await m(s.crearCuenta(CORREO, "", "y")), await m(s.crearCuenta(CORREO, "x", " ")), await m(s.entrar(CORREO, "")), await m(s.recuperar("ana@"))], ["correo", "contraseña", "invitacion", "contraseña", "correo"]); assert.equal(pedidos.length, 0);
});
test("entrar guarda la sesión, nunca la contraseña, y nada secreto sale en el estado", async () => {
  const { s, abrir, respuestas, disco, pedidos } = preparar(); await s.iniciar(); respuestas.push({ cuerpo: claves("1") });
  assert.equal((await s.entrar(CORREO, "clave-larga")).ok, true); assert.equal(pedidos[0]!.ruta, "token?grant_type=password");
  assert.deepEqual([s.estado().fase, s.estado().usuario], ["dentro", { id: ID, correo: CORREO }]); assert.ok(!JSON.stringify(disco).includes("clave-larga")); assert.doesNotMatch(JSON.stringify(s.estado()), /acceso-|refresco-/);
  const b = abrir(); await b.iniciar(); assert.equal(b.estado().fase, "dentro"); assert.equal(pedidos.length, 1);
});
test("correo o contraseña malos, y correo sin confirmar", async () => {
  const { s, respuestas } = preparar(); await s.iniciar();
  respuestas.push(falla(400, "invalid_credentials", "Invalid login credentials"), { estado: 400, cuerpo: { error: "invalid_grant", error_description: "Invalid login credentials" } }, falla(400, "email_not_confirmed", "Email not confirmed"), { cuerpo: { access_token: "a" } });
  const m = async () => { const r = await s.entrar(CORREO, "x"); return r.ok ? "" : r.motivo; };
  assert.deepEqual([await m(), await m(), await m(), await m()], ["datos", "datos", "sin confirmar", "servicio"]); assert.equal(s.estado().fase, "fuera");
});
test("pedir un enlace responde lo mismo exista o no la cuenta", async () => {
  const { s, respuestas, pedidos } = preparar(); await s.iniciar(); const dice = new Set<string>();
  for (const d of [{ cuerpo: {} }, falla(429, "over_email_send_rate_limit", "you can only request this after 9 seconds"), falla(429, "over_email_send_rate_limit", "email rate limit exceeded"), falla(500, "unexpected_failure", "Error sending recovery email"), falla(400, "email_address_not_authorized")]) { respuestas.push(d, d); for (const r of [await s.recuperar(CORREO), await s.reenviar(CORREO)]) { assert.equal(r.ok, true); dice.add(r.mensaje); } }
  assert.equal(dice.size, 1); assert.deepEqual([pedidos[0]!.ruta, pedidos[1]!.ruta], ["recover?redirect_to=https%3A%2F%2Fapp.ejemplo", "resend?redirect_to=https%3A%2F%2Fapp.ejemplo"]); assert.deepEqual(pedidos[1]!.cuerpo, { email: CORREO, type: "signup" });
  for (const d of ["red", falla(429, "over_request_rate_limit"), { estado: 520, crudo: "<html>" }, { estado: 401, cuerpo: { message: "Invalid API key" } }] as Dada[]) { respuestas.push(d); assert.equal((await s.recuperar(CORREO)).ok, false); }
});
test("el enlace de recuperar limpia la dirección y pide la contraseña nueva", async () => {
  const { s, abrir, direccion, respuestas, pedidos, disco } = preparar({ hash: enlaceDe("recovery"), disco: { pidio: JSON.stringify(CORREO) } }); const p = s.iniciar(); assert.equal(direccion.hash, ""); await p;
  assert.deepEqual([s.estado().fase, s.estado().correo, s.estado().usuario], ["nueva contraseña", CORREO, null]);
  const b = abrir(); await b.iniciar(); assert.equal(b.estado().fase, "nueva contraseña"); // recargar no la pierde
  respuestas.push(falla(429, "over_request_rate_limit"), falla(422, "same_password", "New password should be different from the old password."), { cuerpo: { id: ID, email: CORREO } });
  assert.equal((await b.ponerContrasena("nueva-clave")).ok, false); assert.match((await b.ponerContrasena("nueva-clave")).mensaje, /Esa ya es/); assert.equal(b.estado().fase, "nueva contraseña");
  assert.equal((await b.ponerContrasena("nueva-clave")).ok, true); assert.equal(b.estado().fase, "dentro"); assert.equal(b.estado().usuario?.id, ID);
  assert.deepEqual([pedidos[2]!.metodo, pedidos[2]!.ruta, pedidos[2]!.cuerpo], ["PUT", "user", { password: "nueva-clave" }]); assert.equal(pedidos[2]!.cabeceras.Authorization, "Bearer " + jwt(ID, CORREO)); assert.deepEqual(Object.keys(disco), ["sesion"]); assert.ok(!JSON.stringify(disco).includes("nueva-clave"));
});
test("la contraseña nueva entra directo solo en la cuenta que ya estaba aquí o si el enlace se pidió aquí", async () => {
  const otro = "beto@ejemplo.com", casos: [Record<string, string>, string, string, RegExp][] = [
    [{}, "fuera", "", /Entra con ella.*ícono/], // Safari, cuando la app está instalada
    [{ pidio: JSON.stringify(CORREO) }, "fuera", "", /Entra con ella/],
    [{ pidio: JSON.stringify(otro) }, "dentro", OTRO, /lista\.$/],
    [{ sesion: guardada("1") }, "dentro", ID, /otra cuenta/],
    [{ sesion: guardada("1"), pidio: JSON.stringify(otro) }, "dentro", ID, /otra cuenta/],
    [{ sesion: guardada("1", {}, OTRO) }, "dentro", OTRO, /lista\.$/],
    [{ sesion: JSON.stringify({ usuario: { id: OTRO, correo: otro }, claves: null }) }, "dentro", OTRO, /lista\.$/],
  ];
  for (const [disco, fase, id, frase] of casos) {
    const { s, respuestas } = preparar({ hash: enlaceDe("recovery", OTRO, otro), disco }), antes = disco.sesion; await s.iniciar(); respuestas.push({ cuerpo: { id: OTRO, email: otro } });
    assert.equal((await s.ponerContrasena("nueva-clave")).ok, true); assert.deepEqual([s.estado().fase, s.estado().usuario?.id ?? ""], [fase, id]); assert.match(s.estado().aviso!.texto, frase); assert.equal(disco.recuperar, undefined); assert.equal(disco.pidio, undefined);
    if (id !== OTRO) assert.equal(disco.sesion, antes);
  }
  const { s, respuestas, disco } = preparar(); await s.iniciar(); respuestas.push("red", { cuerpo: {} }, { cuerpo: claves("1") }); await s.recuperar(CORREO); assert.deepEqual(disco, {});
  await s.recuperar(" " + CORREO + " "); assert.deepEqual(disco, { pidio: JSON.stringify(CORREO) }); await s.entrar(CORREO, "x"); assert.deepEqual(Object.keys(disco), ["sesion"]);
});
test("si la respuesta se perdió, repetir la misma contraseña la da por guardada", async () => {
  for (const d of ["red", { estado: 503, crudo: "" }, { crudo: "<html>" }] as Dada[]) {
    const { s, respuestas } = preparar({ hash: enlaceDe("recovery"), disco: { pidio: JSON.stringify(CORREO) } }); await s.iniciar(); respuestas.push(d, falla(422, "same_password"));
    assert.equal((await s.ponerContrasena("nueva-clave")).ok, false); assert.equal((await s.ponerContrasena("nueva-clave")).ok, true); assert.deepEqual([s.estado().fase, s.estado().usuario?.id], ["dentro", ID]);
  }
  const { s, respuestas } = preparar({ hash: enlaceDe("recovery") }); await s.iniciar(); respuestas.push("red"); await s.ponerContrasena("nueva-clave"); s.cancelarContrasena(); assert.equal(s.estado().fase, "fuera"); assert.match(s.estado().aviso!.texto, /No se pudo saber/);
});
test("si el enlace vence al poner la contraseña lo dice, y la sesión de antes sigue", async () => {
  const { s, respuestas } = preparar({ hash: enlaceDe("recovery", OTRO), disco: { sesion: guardada("1") } }); await s.iniciar(); assert.equal(s.estado().fase, "nueva contraseña");
  respuestas.push(falla(403, "bad_jwt", "invalid JWT: token is expired")); const r = await s.ponerContrasena("nueva-clave"); assert.ok(!r.ok); assert.equal(r.motivo, "enlace"); assert.equal(s.estado().usuario?.id, ID); assert.equal(s.estado().aviso?.tono, "error");
});
test("cancelar la contraseña nueva, o dejarla más de una hora, vuelve a lo de antes", async () => {
  const { s, abrir, hora, disco } = preparar({ hash: enlaceDe("recovery") }); await s.iniciar(); hora.t += HORA + 1; const b = abrir(); await b.iniciar(); assert.equal(b.estado().fase, "fuera"); assert.deepEqual(disco, {});
  s.cancelarContrasena(); assert.equal(s.estado().fase, "fuera");
});
test("confirmar el correo entra directo solo si la cuenta se creó aquí", async () => {
  const { s, respuestas, pedidos, disco } = preparar({ hash: enlaceDe("signup"), disco: { registro: JSON.stringify(CORREO) } }); respuestas.push({ cuerpo: { id: ID, email: CORREO } }); await s.iniciar();
  assert.equal(s.estado().fase, "dentro"); assert.deepEqual([pedidos[0]!.metodo, pedidos[0]!.ruta], ["GET", "user"]); assert.deepEqual(Object.keys(disco), ["sesion"]);
  const b = preparar({ hash: enlaceDe("signup") }); await b.s.iniciar(); assert.equal(b.s.estado().fase, "fuera"); assert.match(b.s.estado().aviso!.texto, /confirmado/); assert.equal(b.pedidos.length, 0); assert.deepEqual(b.disco, {});
  b.s.quitarAviso(); assert.equal(b.s.estado().aviso, null);
});
test("un enlace inventado o sin señal no abre nada", async () => {
  for (const d of [falla(403, "bad_jwt", "invalid JWT"), "red", { cuerpo: { id: OTRO, email: "otra@ejemplo.com" } }] as Dada[]) { const { s, respuestas } = preparar({ hash: enlaceDe("signup"), disco: { registro: JSON.stringify(CORREO) } }); respuestas.push(d); await s.iniciar(); assert.equal(s.estado().fase, "fuera"); assert.match(s.estado().aviso!.texto, /Entra con/); }
});
test("un enlace de otra cuenta no reemplaza la que está abierta", async () => {
  const { s, disco, pedidos } = preparar({ hash: enlaceDe("signup", OTRO, "otra@ejemplo.com"), disco: { sesion: guardada("1") } }); await s.iniciar(); assert.equal(s.estado().usuario?.id, ID); assert.match(s.estado().aviso!.texto, /otra cuenta/); assert.equal(disco.sesion, guardada("1")); assert.equal(pedidos.length, 0);
});
test("lee los enlaces vencidos, rotos y ajenos", async () => {
  assert.deepEqual(leerEnlace(""), { tipo: "nada" }); assert.deepEqual(leerEnlace("#inicio"), { tipo: "nada" }); assert.deepEqual(leerEnlace("#access_token=a"), { tipo: "error", vencido: false });
  const hash = "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"; assert.deepEqual(leerEnlace(hash), { tipo: "error", vencido: true });
  const { s, direccion } = preparar({ hash }); await s.iniciar(); assert.equal(direccion.hash, ""); assert.match(s.estado().aviso!.texto, /venció/); assert.equal(s.estado().fase, "fuera");
  const b = preparar({ hash: "#inicio" }); await b.s.iniciar(); assert.equal(b.direccion.hash, "#inicio");
  const c = preparar({ hash: "#access_token=roto&refresh_token=b&type=recovery" }); await c.s.iniciar(); assert.equal(c.s.estado().fase, "fuera"); assert.equal(c.s.estado().aviso?.tono, "error");
});
test("sin señal y con la sesión vieja entra al instante y nadie sale", async () => {
  const { s, hora, pedidos, respuestas, disco } = preparar({ disco: { sesion: guardada("1") } }); hora.t = 90 * 24 * HORA; respuestas.push("nunca");
  void s.iniciar(); await quieto(); assert.equal(pedidos.length, 1); assert.equal(s.estado().fase, "dentro"); assert.equal(disco.sesion, guardada("1"));
});
test("red caída, servidor caído, límite o clave de la app mala no sacan a nadie", async () => {
  for (const [d, motivo] of [["red", "red"], [{ estado: 503, crudo: "" }, "servicio"], [falla(500, "unexpected_failure"), "servicio"], [falla(429, "over_request_rate_limit"), "servicio"], [{ estado: 401, cuerpo: { message: "Invalid API key" } }, "servicio"], [{ crudo: "<html>wifi" }, "servicio"], [{ cuerpo: claves("2", OTRO) }, "servicio"]] as [Dada, string][]) {
    const { s, hora, respuestas, disco } = preparar({ disco: { sesion: guardada("1") } }); await s.iniciar(); hora.t = HORA; respuestas.push(d); assert.deepEqual(await s.acceso(ID), { ok: false, motivo }); assert.equal(s.estado().fase, "dentro"); assert.equal(disco.sesion, guardada("1"));
  }
});
test("una respuesta que no llega se corta y se puede reintentar", async () => {
  const { s, hora, respuestas, timers } = preparar({ disco: { sesion: guardada("1") } }); await s.iniciar(); hora.t = HORA; respuestas.push("nunca", { cuerpo: claves("2") });
  const p = s.acceso(ID); await quieto(); [...timers.values()].forEach(f => f()); assert.deepEqual(await p, { ok: false, motivo: "red" }); assert.equal(timers.size, 0); assert.deepEqual(await s.acceso(ID), { ok: true, token: "acceso-2" });
});
test("solo el rechazo claro pide entrar otra vez, con el correo ya escrito", async () => {
  for (const d of [falla(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found"), falla(400, "refresh_token_already_used"), falla(403, "session_not_found"), { estado: 400, cuerpo: { error: "invalid_grant", error_description: "Invalid Refresh Token" } }]) {
    const { s, abrir, hora, respuestas, pedidos } = preparar({ disco: { sesion: guardada("1") } }); hora.t = HORA; respuestas.push(d); await s.iniciar();
    const e = { fase: "fuera", usuario: null, correo: CORREO, vencida: true, aviso: null }; assert.deepEqual(s.estado(), e); assert.deepEqual(await s.acceso(ID), { ok: false, motivo: "fuera" });
    const b = abrir(); await b.iniciar(); assert.deepEqual(b.estado(), e); assert.equal(pedidos.length, 1);
    respuestas.push({ cuerpo: claves("2") }); await b.entrar(CORREO, "clave-larga"); assert.deepEqual([b.estado().fase, b.estado().usuario?.id, b.estado().vencida], ["dentro", ID, false]);
  }
});
test("varios pedidos a la vez renuevan una sola vez", async () => {
  const { s, hora, respuestas, pedidos, disco } = preparar({ disco: { sesion: guardada("1") } }); await s.iniciar(); hora.t = HORA; respuestas.push({ cuerpo: claves("2") }); const antes = s.estado();
  const r = await Promise.all([s.acceso(ID), s.acceso(ID), s.acceso(ID)]); assert.ok(r.every(x => x.ok && x.token === "acceso-2")); assert.equal(pedidos.length, 1); assert.deepEqual(pedidos[0]!.cuerpo, { refresh_token: "refresco-1" }); assert.match(disco.sesion!, /refresco-2/); assert.equal(s.estado(), antes); // renovar no repinta nada
});
test("dos pestañas: con candado renueva una y la otra usa lo suyo", async () => {
  let cola: Promise<unknown> = Promise.resolve(); const candado = <T>(f: () => Promise<T>) => { const p = cola.then(f); cola = p.catch(() => {}); return p; };
  const { s, abrir, hora, respuestas, pedidos } = preparar({ disco: { sesion: guardada("1") }, candado }); const b = abrir(); await s.iniciar(); await b.iniciar(); hora.t = HORA; respuestas.push({ cuerpo: claves("2") });
  assert.deepEqual(await Promise.all([s.acceso(ID), b.acceso(ID)]), [{ ok: true, token: "acceso-2" }, { ok: true, token: "acceso-2" }]); assert.equal(pedidos.length, 1);
});
test("dos pestañas sin candado: el rechazo por llegar segunda no saca a nadie", async () => {
  const { s, abrir, hora, respuestas } = preparar({ disco: { sesion: guardada("1") } }); const b = abrir(); await s.iniciar(); await b.iniciar(); hora.t = HORA;
  let suelta = (_: unknown) => {}; respuestas.push({ cuerpo: claves("2") }, new Promise(r => { suelta = r; }));
  const pa = s.acceso(ID), pb = b.acceso(ID); await pa; suelta(falla(400, "refresh_token_already_used")); assert.deepEqual(await pb, { ok: true, token: "acceso-2" }); assert.equal(b.estado().fase, "dentro");
});
test("entrar mientras se renueva: manda lo más nuevo", async () => {
  for (const tarde of [{ cuerpo: claves("viejo") }, falla(400, "refresh_token_not_found")]) {
    const { s, hora, respuestas, disco } = preparar({ disco: { sesion: guardada("1") } }); await s.iniciar(); hora.t = HORA; let suelta = (_: unknown) => {}; respuestas.push(new Promise(r => { suelta = r; }), { cuerpo: claves("b", OTRO, "otra@ejemplo.com") });
    const p = s.acceso(ID); await quieto(); await s.entrar("otra@ejemplo.com", "x"); suelta(tarde); assert.deepEqual(await p, { ok: false, motivo: "fuera" }); assert.equal(s.estado().usuario?.id, OTRO); assert.match(disco.sesion!, /refresco-b/);
  }
});
test("otra pestaña entra con otra cuenta: el acceso no se mezcla", async () => {
  const { s, abrir, respuestas } = preparar({ disco: { sesion: guardada("1") } }); const b = abrir(); await s.iniciar(); await b.iniciar(); respuestas.push({ cuerpo: claves("2", OTRO, "otra@ejemplo.com") }); await b.entrar("otra@ejemplo.com", "x");
  let veces = 0; s.suscribir(() => { veces++; }); s.releer(); s.releer(); assert.equal(veces, 1); assert.equal(s.estado().usuario?.id, OTRO); assert.deepEqual(await s.acceso(ID), { ok: false, motivo: "fuera" }); assert.deepEqual(await s.acceso(OTRO), { ok: true, token: "acceso-2" });
});
test("una sesión guardada rota se descarta y se explica", async () => {
  for (const roto of ["{", "null", "[]", "{}", guardada("1", { vence: "x" }), guardada("1", { refresco: "" }), guardada("1", {}, "../otro")]) { const { s, disco } = preparar({ disco: { sesion: roto, recuperar: "{" } }); await s.iniciar(); assert.equal(s.estado().fase, "fuera", roto); assert.match(s.estado().aviso!.texto, /sigue en este teléfono/); assert.deepEqual(disco, {}); }
});
test("el reloj mal puesto: renueva si retrocedió, y si el servidor rechaza el acceso", async () => {
  const { s, hora, respuestas, pedidos } = preparar({ disco: { sesion: guardada("1", { recibido: 10 * HORA, vence: 11 * HORA }) } }); hora.t = 10 * HORA; await s.iniciar(); assert.equal(pedidos.length, 0);
  hora.t = HORA; respuestas.push({ cuerpo: { ...claves("2"), expires_at: 1 } }, { cuerpo: claves("3") }); assert.deepEqual(await s.acceso(ID), { ok: true, token: "acceso-2" }); assert.deepEqual(await s.acceso(ID), { ok: true, token: "acceso-2" });
  assert.deepEqual(await s.acceso(ID, "acceso-2"), { ok: true, token: "acceso-3" }); assert.deepEqual(await s.acceso(ID, "acceso-2"), { ok: true, token: "acceso-3" }); assert.equal(pedidos.length, 2);
});
test("si el teléfono no deja guardar, la sesión dura mientras esté abierta", async () => {
  const { s, hora, respuestas, disco } = preparar({ sinGuardar: true, disco: { sesion: guardada("1", {}, OTRO) } }); await s.iniciar(); respuestas.push({ cuerpo: claves("1") }, { cuerpo: claves("2") }); await s.entrar(CORREO, "x"); assert.equal(s.estado().usuario?.id, ID); assert.deepEqual(disco, {}); hora.t += HORA; assert.deepEqual(await s.acceso(ID), { ok: true, token: "acceso-2" });
});
test("el candado entre pestañas va de uno en uno y deja pasar los errores", async () => {
  const orden: string[] = []; const f = (n: string) => async () => { orden.push(n + "1"); await new Promise(r => setTimeout(r, 5)); orden.push(n + "2"); return n; };
  assert.deepEqual(await Promise.all([candadoDePestanas(f("a")), candadoDePestanas(f("b"))]), ["a", "b"]); if (navigator.locks) assert.deepEqual(orden, ["a1", "a2", "b1", "b2"]); await assert.rejects(candadoDePestanas(async () => { throw new Error("x"); }), /x/);
});
test("nada se escribe en la consola", async () => {
  const dicho: unknown[] = [], antes = { ...console }; for (const k of ["log", "warn", "error", "info", "debug"] as const) console[k] = (...a: unknown[]) => { dicho.push(a); };
  try { const { s, respuestas } = preparar({ hash: enlaceDe("recovery") }); await s.iniciar(); respuestas.push("red", falla(400, "x"), { cuerpo: claves("1") }); await s.ponerContrasena("c"); await s.entrar(CORREO, "c"); await s.entrar(CORREO, "c"); } finally { Object.assign(console, antes); }
  assert.deepEqual(dicho, []);
});
test("cerrar sesión sale al instante, avisa al servidor y no borra lo de nadie más", async () => {
  const { s, disco, respuestas, pedidos } = preparar({ disco: { sesion: guardada("1"), registro: '"a"', pidio: '"b"', oculto: "si" } }); await s.iniciar(); respuestas.push("red"); s.salir();
  const e = s.estado(); assert.equal(e.fase, "fuera"); assert.equal(e.usuario, null); assert.equal(e.correo, ""); assert.equal(e.vencida, false); assert.match(e.aviso!.texto, /sigue en este teléfono/); assert.deepEqual(disco, { oculto: "si" });
  await quieto(); assert.equal(pedidos.length, 1); assert.equal(pedidos[0]!.ruta, "logout?scope=local"); assert.equal(pedidos[0]!.cabeceras.Authorization, "Bearer acceso-1"); s.salir(); assert.equal(pedidos.length, 1); assert.equal(s.estado().fase, "fuera");
});
test("cerrar sesión en una pestaña saca a la otra, y una renovación a medias no la revive", async () => {
  const { s, abrir, disco, hora, respuestas } = preparar({ disco: { sesion: guardada("1") } }); const b = abrir(); await s.iniciar(); await b.iniciar();
  let suelta!: (x: Dada) => void; respuestas.push(new Promise<Dada>(k => { suelta = k; }) as unknown as Dada); hora.t = 2 * HORA; const r = b.acceso(ID); await quieto(); s.salir(); suelta({ cuerpo: claves("2") });
  assert.deepEqual(await r, { ok: false, motivo: "fuera" }); assert.equal(b.estado().fase, "fuera"); assert.equal("sesion" in disco, false);
  const d = preparar({ disco: { sesion: guardada("1") } }), c = d.abrir(); await d.s.iniciar(); await c.iniciar(); d.s.salir(); c.releer(); assert.equal(c.estado().fase, "fuera");
});
