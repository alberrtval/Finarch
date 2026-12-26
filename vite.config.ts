import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

/* Al construir, escribe dist/sw.js con la lista exacta de archivos de la app y una versión nueva si algo cambió */
function sinSenal(): Plugin {
  let salida = "dist";
  return {
    name: "finarch-sin-senal",
    apply: "build",
    configResolved(c) { salida = join(c.root, c.build.outDir); },
    closeBundle() {
      const lista = (readdirSync(salida, { recursive: true, withFileTypes: true }))
        .filter(f => f.isFile() && !["sw.js", "index.html", "_headers"].includes(f.name))
        .map(f => relative(salida, join(f.parentPath, f.name)).split(sep).join("/")).sort();
      const plantilla = readFileSync("herramientas/sin-senal.js", "utf8"), h = createHash("sha256").update(plantilla);
      for (const f of ["index.html", ...lista]) h.update(f).update(readFileSync(join(salida, f)));
      writeFileSync(join(salida, "sw.js"), plantilla
        .replace("__VERSION__", h.digest("hex").slice(0, 12))
        .replace("__ARCHIVOS__", JSON.stringify(["/", ...lista.map(f => "/" + f)])));
      /* Reglas de seguridad que manda Cloudflare con cada archivo: la app solo carga lo suyo y solo habla con la base de datos */
      const enLinea = [...readFileSync(join(salida, "index.html"), "utf8").matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash("sha256").update(m[1]!.replace(/\r\n?/g, "\n")).digest("base64")}'`).join(" ");
      writeFileSync(join(salida, "_headers"), ["/*",
        `  Content-Security-Policy: default-src 'none'; script-src 'self' ${enLinea}; style-src 'self'; font-src 'self'; img-src 'self'; manifest-src 'self'; worker-src 'self'; connect-src 'self' https://*.supabase.co; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        "  X-Content-Type-Options: nosniff", "  Referrer-Policy: no-referrer", "  Permissions-Policy: camera=(), microphone=(), geolocation=()", "  X-Robots-Tag: noindex",
        "/sw.js", "  Cache-Control: no-cache", "/assets/*", "  Cache-Control: public, max-age=31536000, immutable", ""].join("\n"));
    },
  };
}

export default defineConfig({
  plugins: [react(), sinSenal()],
  build: { target: ["es2020", "safari15.5", "chrome102"], assetsInlineLimit: 0 },
  /* El servidor de desarrollo nunca entrega documentos ni claves */
  server: { fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/docs/**", "**/vista-previa/**"] } },
});
