import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import { cpSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// https://vite.dev/config/
//
// Default (`vite build` / `vite dev`): multi-asset app.
// Setting SINGLES_ENTRY opts into vite-plugin-singlefile; SINGLES_OUT_DIR
// selects its output directory. This optional mode inlines JS/CSS/fonts and
// skips public/ copying so the entry can be opened via file://.
const singlesEntry = process.env.SINGLES_ENTRY;
const singlesOutDir = process.env.SINGLES_OUT_DIR;

function cesiumPlugin(): Plugin {
  let resolvedBase = "/";
  let outDir = "dist";

  function createCesiumMiddleware(preferBuildDir: boolean): import("vite").Connect.NextHandleFunction {
    return (req, res, next) => {
      const url = req.url ? req.url.split("?")[0] : "";
      const baseNorm = resolvedBase.endsWith("/") ? resolvedBase : resolvedBase + "/";
      const cesiumPrefix = baseNorm + "cesium/";
      const altPrefix = "/cesium/";

      let relativePath: string | null = null;
      if (url.startsWith(cesiumPrefix)) {
        relativePath = url.slice(cesiumPrefix.length);
      } else if (url.startsWith(altPrefix)) {
        relativePath = url.slice(altPrefix.length);
      }

      const outCesiumRoot = resolve(process.cwd(), outDir, "cesium");
      const buildCesiumRoot = resolve(process.cwd(), "node_modules/cesium/Build/Cesium");
      const outCesiumIsComplete =
        existsSync(resolve(outCesiumRoot, "Workers")) && existsSync(resolve(outCesiumRoot, "Assets"));
      const cesiumRoot = preferBuildDir
        ? existsSync(buildCesiumRoot)
          ? buildCesiumRoot
          : outCesiumRoot
        : outCesiumIsComplete
          ? outCesiumRoot
          : buildCesiumRoot;
      const fixtureRoot = resolve(process.cwd(), outDir, "fixtures/3dtiles");

      function safeResolveInRoot(
        rootDir: string,
        rawRelPath: string,
      ): { ok: true; path: string } | { ok: false; code: number } {
        if (!rawRelPath || rawRelPath.includes("\0")) return { ok: false, code: 400 };
        let decoded: string;
        try {
          decoded = decodeURIComponent(rawRelPath);
        } catch {
          return { ok: false, code: 400 };
        }
        if (decoded.includes("\0")) return { ok: false, code: 400 };
        const fullPath = resolve(rootDir, decoded);
        const rootNorm = resolve(rootDir);
        if (!fullPath.startsWith(rootNorm + "/") && fullPath !== rootNorm) {
          return { ok: false, code: 403 };
        }
        return { ok: true, path: fullPath };
      }

      if (relativePath !== null) {
        const resPath = safeResolveInRoot(cesiumRoot, relativePath);
        if (!resPath.ok) {
          res.statusCode = resPath.code;
          res.end("Access Denied");
          return;
        }
        const filePath = resPath.path;
        if (existsSync(filePath) && statSync(filePath).isFile()) {
          if (filePath.endsWith(".js") || filePath.endsWith(".mjs")) {
            res.setHeader("Content-Type", "application/javascript");
          } else if (filePath.endsWith(".json")) {
            res.setHeader("Content-Type", "application/json");
          } else if (filePath.endsWith(".css")) {
            res.setHeader("Content-Type", "text/css");
          } else if (filePath.endsWith(".png")) {
            res.setHeader("Content-Type", "image/png");
          } else if (filePath.endsWith(".jpg") || filePath.endsWith(".jpeg")) {
            res.setHeader("Content-Type", "image/jpeg");
          } else if (filePath.endsWith(".wasm")) {
            res.setHeader("Content-Type", "application/wasm");
          } else if (filePath.endsWith(".b3dm") || filePath.endsWith(".glb")) {
            res.setHeader("Content-Type", "model/gltf-binary");
          }
          res.end(readFileSync(filePath));
          return;
        }
        res.statusCode = 404;
        res.end("Not Found");
        return;
      }

      // Fixture serving
      const fixturePrefix = baseNorm + "fixtures/3dtiles/";
      const altFixturePrefix = "/fixtures/3dtiles/";
      let fixtureRel: string | null = null;
      if (url.startsWith(fixturePrefix)) {
        fixtureRel = url.slice(fixturePrefix.length);
      } else if (url.startsWith(altFixturePrefix)) {
        fixtureRel = url.slice(altFixturePrefix.length);
      }

      if (fixtureRel !== null) {
        const resPath = safeResolveInRoot(fixtureRoot, fixtureRel);
        if (!resPath.ok) {
          res.statusCode = resPath.code;
          res.end("Access Denied");
          return;
        }
        const fixturePath = resPath.path;
        if (existsSync(fixturePath) && statSync(fixturePath).isFile()) {
          if (fixturePath.endsWith(".json")) res.setHeader("Content-Type", "application/json");
          else if (fixturePath.endsWith(".glb")) res.setHeader("Content-Type", "model/gltf-binary");
          res.end(readFileSync(fixturePath));
          return;
        }
      }

      next();
    };
  }
  return {
    name: "vite-plugin-cesium-custom",
    configResolved(config) {
      resolvedBase = config.base || "/";
      outDir = config.build.outDir || "dist";
    },
    configureServer(server) {
      server.middlewares.use(createCesiumMiddleware(true));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createCesiumMiddleware(false));
    },
    closeBundle() {
      if (!singlesEntry) {
        const destCesium = resolve(process.cwd(), outDir, "cesium");
        const srcCesium = resolve(process.cwd(), "node_modules/cesium/Build/Cesium");
        const dirs = ["Assets", "ThirdParty", "Widgets", "Workers"];
        for (const dir of dirs) {
          const srcDir = resolve(srcCesium, dir);
          const targetDir = resolve(destCesium, dir);
          if (existsSync(srcDir)) {
            mkdirSync(targetDir, { recursive: true });
            cpSync(srcDir, targetDir, { recursive: true });
          }
        }
      }
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || "/",
  define: {
    __SINGLES__: !!singlesEntry,
  },
  resolve: {
    // The gimbal blueprint imports model code from the sibling 3D Object Studio
    // workspace. Force both source trees to share this app's Three.js instance
    // so Object3D subclass checks (and other instanceof checks) remain valid.
    dedupe: ["three"],
    alias: {
      "@zip.js/zip.js/lib/zip-no-worker.js": "@zip.js/zip.js",
      "@content": resolve(process.cwd(), "content"),
      "@": resolve(process.cwd(), "src"),
    },
  },
  // Mission Studio loads Cesium lazily. Include it up front so Vite does not
  // discover and re-optimize the large dependency after the app has loaded,
  // which can leave the scene requesting an outdated `cesium.js?v=...` URL.
  optimizeDeps: {
    include: ["cesium"],
  },
  plugins: [react(), tailwindcss(), cesiumPlugin(), ...(singlesEntry ? [viteSingleFile()] : [])],
  server: {
    proxy: {
      "/api/terrain/prepare": "http://127.0.0.1:8794",
    },
  },
  build: singlesEntry
    ? {
        outDir: singlesOutDir ?? "dist",
        emptyOutDir: true,
        copyPublicDir: false,
        assetsInlineLimit: 100000000,
        chunkSizeWarningLimit: 100000000,
        rollupOptions: {
          input: { index: resolve(process.cwd(), singlesEntry) },
        },
      }
    : {},
});
