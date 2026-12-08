/**
 * Pruebas unitarias offline para resolución de rutas por pathname (07-router-init.js)
 * e integridad SEO (canonical, JSON-LD y sitemap.xml) sobre dist/.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ROUTER_JS_PATH = path.join(ROOT, "scripts", "js", "07-router-init.js");
const DIST_DIR = path.join(ROOT, "dist");

function loadRouterHelpers() {
  const src = fs.readFileSync(ROUTER_JS_PATH, "utf8");
  const endMarker = "function parseHashParams";
  const idx = src.indexOf(endMarker);
  assert.ok(idx !== -1, "No se encontró el bloque inicial de rutas en 07-router-init.js");
  const headSrc = src.slice(0, idx);

  const ctx = vm.createContext({ Object, String });
  vm.runInContext(
    `${headSrc}\nglobalThis.__ROUTER_API__ = { resolveViewFromPathname, getCanonicalPathnameForView };`,
    ctx,
    { filename: "scripts/js/07-router-init.js" }
  );
  return ctx.__ROUTER_API__;
}

const routerApi = loadRouterHelpers();

test("Resolución de vistas y rutas canónicas por pathname en 07-router-init.js", () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(routerApi.resolveViewFromPathname("/calculadora-iv"))),
    { view: "iv", league: null }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(routerApi.resolveViewFromPathname("/calculadora-iv/"))),
    { view: "iv", league: null }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(routerApi.resolveViewFromPathname("/analizador-equipos/"))),
    { view: "equipo", league: null }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(routerApi.resolveViewFromPathname("/calculadora-tipos/"))),
    { view: "tipos", league: null }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(routerApi.resolveViewFromPathname("/calendario-eventos/"))),
    { view: "calendario", league: null }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(routerApi.resolveViewFromPathname("/copa-catch/"))),
    { view: "ranking", league: "catch" }
  );
  assert.equal(routerApi.resolveViewFromPathname("/"), null);

  assert.equal(routerApi.getCanonicalPathnameForView("inicio"), "/");
  assert.equal(routerApi.getCanonicalPathnameForView("iv"), "/calculadora-iv/");
  assert.equal(routerApi.getCanonicalPathnameForView("equipo"), "/analizador-equipos/");
  assert.equal(routerApi.getCanonicalPathnameForView("tipos"), "/calculadora-tipos/");
  assert.equal(routerApi.getCanonicalPathnameForView("calendario"), "/calendario-eventos/");
  assert.equal(routerApi.getCanonicalPathnameForView("ranking"), null);
});

test("Integridad de canonical, JSON-LD y sitemap.xml en dist/ cuando el build está presente", () => {
  const sitemapPath = path.join(DIST_DIR, "sitemap.xml");
  if (!fs.existsSync(sitemapPath)) {
    return;
  }
  const sitemapTxt = fs.readFileSync(sitemapPath, "utf8");
  const locs = Array.from(sitemapTxt.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
  assert.ok(locs.length > 10);
  assert.equal(locs.length, new Set(locs).size, "sitemap.xml no debe tener URLs duplicadas");

  const expectedPaths = [
    "/calculadora-iv/",
    "/analizador-equipos/",
    "/calculadora-tipos/",
    "/calendario-eventos/",
    "/guias/",
    "/guias/que-son-los-iv-pvp/",
    "/guias/rango-1-producto-estadisticas/",
    "/guias/diferencias-ligas-super-ultra-master/",
    "/guias/pokemon-xl-cuando-subir/",
    "/guias/turnos-y-energia-pvp/",
    "/guias/elegir-movimientos-rapidos-cargados/",
  ];

  const seenCanonicals = new Set();
  for (const rel of expectedPaths) {
    const htmlPath = path.join(DIST_DIR, rel.slice(1), "index.html");
    assert.ok(fs.existsSync(htmlPath), `Falta ${rel}index.html en dist/`);
    const html = fs.readFileSync(htmlPath, "utf8");
    const mCan = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);
    assert.ok(mCan, `Falta canonical en ${rel}`);
    assert.ok(!seenCanonicals.has(mCan[1]), `Canonical duplicado: ${mCan[1]}`);
    seenCanonicals.add(mCan[1]);
    assert.ok(locs.includes(mCan[1]), `Falta ${mCan[1]} en sitemap.xml`);

    const ldMatches = Array.from(html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi));
    assert.ok(ldMatches.length >= 1, `Falta JSON-LD en ${rel}`);
    for (const m of ldMatches) {
      assert.doesNotThrow(() => JSON.parse(m[1]), `JSON-LD inválido en ${rel}`);
    }
  }
});
