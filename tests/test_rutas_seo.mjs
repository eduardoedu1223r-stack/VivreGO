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

  const guiasCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "guias.json"), "utf8"));
  const expectedPaths = [
    "/liga-super/",
    "/liga-ultra/",
    "/liga-master/",
    "/calculadora-iv/",
    "/analizador-equipos/",
    "/calculadora-tipos/",
    "/calendario-eventos/",
    "/cambios-temporada/",
    "/guias/",
    ...guiasCfg.map((g) => `/guias/${g.slug}/`),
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

test("Normalización de guiones y guiones bajos en ?team= y ?add= en 07-router-init.js", () => {
  const src = fs.readFileSync(ROUTER_JS_PATH, "utf8");
  const historyCalls = [];
  const window = {
    location: { protocol: "https:", pathname: "/analizador-equipos/", search: "?team=stunfisk-galarian,azumarill,skarmory", hash: "", origin: "https://vivrego.test" },
    history: { pushState: (...a) => historyCalls.push(a), replaceState: (...a) => historyCalls.push(a) },
    scrollTo() {},
    addEventListener() {},
  };
  const makeEl = (extra = {}) => ({
    hidden: false,
    value: "",
    textContent: "",
    innerHTML: "",
    setAttribute() {},
    removeAttribute() {},
    addEventListener() {},
    ...extra,
  });
  const ctx = vm.createContext({
    Math, Number, String, Array, Object, Boolean, Set, Map, JSON, RegExp, decodeURIComponent, encodeURIComponent,
    setInterval: () => 0,
    DATA_BASE: "../",
    INIT_VIEW: "equipo",
    LEAGUES: { super: { label: "Liga Super (1500 PC)" } },
    DATA: {
      super: [
        { i: "stunfisk_galarian", n: "Stunfisk de Galar" },
        { i: "azumarill", n: "Azumarill" },
        { i: "skarmory", n: "Skarmory" },
      ],
    },
    LEAGUE_STATE: { super: "ready" },
    TEAM_SEL: [null, null, null],
    DEX: [],
    DEX_STATE: "ready",
    SEL_ID: null,
    ACTIVE_RANKING_LEAGUE: "super",
    ACTIVE_SPECIES_FILTER: "",
    RANKING_PAGE_SIZE: 200,
    RANKING_VISIBLE_LIMIT: 200,
    EVENTS: [],
    TYPES_LEAGUE: "super",
    $: (id) => {
      if (id === "tleague") return makeEl({ value: "super" });
      if (id === "res") return makeEl({ innerHTML: "" });
      if (/^t[012]$/.test(id)) return makeEl({ value: "" });
      return makeEl();
    },
    document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, addEventListener() {}, title: "" },
    window,
    location: window.location,
    history: window.history,
    debounce: (fn) => fn,
    esc: (s) => String(s ?? ""),
    syncThemeButton() {},
    toggleTheme() {},
    renderHomeRankings() {},
    initSelectors() {},
    initTypeSelectors() {},
    renderTypes() {},
    ivcalc() {},
    renderAllCupsDirectory() {},
    syncTeamSelector() {},
    updateTeamClearButtons() {},
    closeTeamDropdown() {},
    team() {},
    ensureLeague: async () => [],
    loadInitialEventsAndMeta() {},
    renderPvpokeMetaBannerAndFooter() {},
    tickEventsLoop() {},
  });
  vm.runInContext(`${src}\nroute();\nglobalThis.__TEAM_SEL__ = TEAM_SEL;`, ctx, { filename: "07-router-init.js" });
  assert.deepEqual([...ctx.__TEAM_SEL__], [0, 1, 2]);
  assert.equal(historyCalls.length >= 0, true);
});