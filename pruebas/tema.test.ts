/* El contraste se comprueba solo: si alguien cambia un color y deja de leerse, esto falla */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync("src/tema/lavanda.css", "utf8");
const bloque = (cab: string) => { const i = css.indexOf("color-scheme: " + cab); assert.ok(i > 0); return css.slice(i, css.indexOf("\n}", i)); };
const crudo = (b: string) => Object.fromEntries([...b.matchAll(/--([\w-]+): ([^;]+);/g)].map(m => [m[1]!, m[2]!]));
type C = [number, number, number, number];
function color(v: Record<string, string>, k: string): C {
  const x = v[k]; assert.ok(x, "falta --" + k);
  const r = /^var\(--([\w-]+)\)$/.exec(x); if (r) return color(v, r[1]!);
  if (x.startsWith("#")) return [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)).concat(1) as C;
  return x.match(/[\d.]+/g)!.map(Number) as C;
}
const sobre = (a: C, b: C): C => [0, 1, 2].map(i => a[i]! * a[3] + b[i]! * (1 - a[3])).concat(1) as C;
const luz = (c: C) => { const [r, g, b] = c.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }) as [number, number, number]; return .2126 * r + .7152 * g + .0722 * b; };
const contraste = (a: C, b: C) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

for (const modo of ["light", "dark"]) test("contraste en modo " + (modo === "light" ? "claro" : "oscuro"), () => {
  const v = crudo(bloque(modo)), fondos = ["fondo", "circulo-1", "circulo-2", "circulo-3"].map(k => color(v, k));
  const superficies = [...fondos, ...["vidrio", "vidrio-barra"].flatMap(k => fondos.map(f => sobre(color(v, k), f)))];
  const peor = (k: string, donde: C[]) => Math.min(...donde.map(f => contraste(color(v, k), f)));
  for (const k of ["texto", "texto-2", "deuda", "sube", "acento"]) assert.ok(peor(k, superficies) >= 4.5, `${k}: ${peor(k, superficies).toFixed(2)}`);
  for (const k of ["filo-1", "filo-2", "filo-3", "filo-deuda", "control", "canto"]) assert.ok(peor(k, superficies) >= 3, `${k}: ${peor(k, superficies).toFixed(2)}`);
  assert.ok(contraste(color(v, "sobre-relleno"), color(v, "relleno")) >= 4.5);
});
test("los colores del manifiesto son los del tema", () => {
  const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")), v = crudo(bloque("light"));
  assert.equal(m.background_color.toLowerCase(), v.fondo!.toLowerCase()); assert.equal(m.theme_color.toLowerCase(), v.fondo!.toLowerCase());
});
test("no hay colores sueltos fuera del tema", () => {
  const base = readFileSync("src/tema/base.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(base.match(/#[0-9a-f]{3,8}\b|rgba?\(|cubic-bezier|\d+m?s\b/gi) ?? [], []);
});
