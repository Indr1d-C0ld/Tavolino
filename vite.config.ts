import { execSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { isMigrationFile } from "./scripts/migration-plan.mjs";

/** The files `src/lib/db.ts` globs — same directory, same non-recursive scope. */
function hasGlobbedMigrations(root: string): boolean {
  try {
    return readdirSync(join(root, "migrations")).some(isMigrationFile);
  } catch {
    return false;
  }
}

/**
 * Finish PGLite bootstrap during dev-server setup (before traffic). Vite awaits
 * async `configureServer` hooks. Production: `src/lib/db` kicks `ensureDbReady`
 * on import.
 *
 * Vite awaiting the hook puts this on time-to-first-render, so an app with no
 * migrations — no schema to apply — skips it entirely rather than paying for a
 * PGLite instance it never queries.
 */
function pgliteBootstrapPlugin(): Plugin {
  return {
    name: "app-builder:pglite-bootstrap",
    apply: "serve",
    async configureServer(server) {
      if (!hasGlobbedMigrations(server.config.root)) return;
      try {
        const mod = (await server.ssrLoadModule("/src/lib/db.ts")) as {
          ensureDbReady?: () => Promise<void>;
        };
        if (typeof mod.ensureDbReady === "function") {
          await mod.ensureDbReady();
        }
      } catch (err) {
        console.error("[app-builder] DB bootstrap failed:", err);
        throw err;
      }
    },
  };
}

/** Commit e data del build, letti dal bot Telegram tramite /tavolino/api/stato. */
function buildStamp() {
  let commit = "sconosciuto";
  try {
    commit = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
    const dirty = execSync("git status --porcelain", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
    if (dirty) commit += "+modifiche";
  } catch {
    /* fuori da git: resta "sconosciuto" */
  }
  return { commit, built: new Date().toISOString() };
}

/** Prefisso del sito: Balthasar lo serve sotto https://timrouter.dns.army/tavolino/. */
const base = process.env.TAVOLINO_BASE?.trim() || "/tavolino/";

export default defineConfig(({ command, isPreview }) => ({
  base,
  define: { __TAVOLINO_BUILD__: JSON.stringify(buildStamp()) },
  server: {
    // Solo questa macchina: un server di sviluppo aperto alla rete è una porta sul computer
    // (GHSA-p4f5-76q4-ffq7). Per provare da un telefono si usa la build.
    host: "127.0.0.1",
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 8140,
    strictPort: true,
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    pgliteBootstrapPlugin(),
    tailwindcss(),
    tanstackStart(),
    ...(command === "build" || isPreview
      ? [
          nitro({
            preset: "node-server",
            // File statici (Stockfish, favicon) serviti sotto lo stesso prefisso dell'app.
            baseURL: base,
            // Al SIGTERM chiude il database ed esce (solo nell'app compilata, non in sviluppo).
            plugins: ["./src/lib/server/spegnimento.ts"],
            // PGlite carica pglite.wasm/pglite.data accanto al suo modulo: copiamo il
            // pacchetto intero in .output/server/node_modules invece di impacchettarlo.
            traceDeps: ["@electric-sql/pglite*"],
            // Stockfish (1,8 MB) viaggia compresso e resta nella cache del browser:
            // dal server di casa scaricarlo può richiedere quasi un minuto.
            compressPublicAssets: { gzip: true, brotli: true },
            routeRules: {
              // Qui si scrivono password: il sito non si lascia incorniciare da altri.
              "/**": {
                headers: {
                  "content-security-policy": "frame-ancestors 'self'",
                  "x-frame-options": "SAMEORIGIN",
                  "x-content-type-options": "nosniff",
                  "referrer-policy": "strict-origin-when-cross-origin",
                },
              },
              // Nitro antepone da solo il prefisso (baseURL)
              "/engines/**": {
                headers: { "cache-control": "public, max-age=2592000, immutable" },
              },
            },
          }),
        ]
      : []),
    viteReact(),
  ],
}));
