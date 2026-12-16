/**
 * Pruebas unitarias offline de auditoría (sin jsdom):
 * 1. tickEventsLoop() cada 1000 ms conserva instancias DOM y document.activeElement.
 * 2. Tarjetas de eventos sin controles interactivos anidados.
 * 3. Nivel óptimo Rango 1 (`l`) numérico en dist/data/liga_super.json y filtro «Sin Caramelos XL».
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const EVENTS_JS_PATH = path.join(ROOT, "scripts", "js", "05-events.js");
const TEAM_JS_PATH = path.join(ROOT, "scripts", "js", "03-team-analyzer.js");
const LIGA_SUPER_PATH = path.join(ROOT, "dist", "data", "liga_super.json");

function makeMockNode(id = "") {
  let html = "";
  const node = {
    id,
    textContent: "",
    hidden: false,
    _children: [],
    attributes: {},
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    getAttribute(k) {
      return this.attributes[k] ?? null;
    },
    closest() {
      return null;
    },
    querySelector() {
      return null;
    },
    focus() {
      this._focused = true;
    },
    get innerHTML() {
      return html;
    },
    set innerHTML(val) {
      html = String(val);
      // Crea una instancia de objeto por tarjeta para verificar identidad referencial (===)
      const count = (html.match(/data-ev-idx="/g) || []).length;
      this._children = Array.from({ length: count }, (_, i) => ({
        tag: "CARD",
        idx: i,
        attributes: { "data-ev-idx": String(i) },
        getAttribute(k) {
          return this.attributes[k] ?? null;
        },
        closest(sel) {
          return sel.includes(id) ? node : null;
        },
        focus() {},
      }));
    },
  };
  return node;
}

test("tickEventsLoop (1000 ms) actualiza contadores sin recrear nodos DOM ni perder activeElement", () => {
  const src = fs.readFileSync(EVENTS_JS_PATH, "utf8");
  const els = {
    evs: makeMockNode("evs"),
    news: makeMockNode("news"),
    d: makeMockNode("d"),
    h: makeMockNode("h"),
    m: makeMockNode("m"),
    s: makeMockNode("s"),
    cdnote: makeMockNode("cdnote"),
    "cal-toggle-past": makeMockNode("cal-toggle-past"),
  };
  const futureStart = new Date(Date.now() + 3600_000).toISOString();
  const futureEnd = new Date(Date.now() + 7200_000).toISOString();

  const focusedBtn = {
    id: "focused-ev-btn",
    getAttribute(k) {
      return k === "data-ev-idx" ? "0" : null;
    },
    closest(sel) {
      return sel.includes("evs") ? els.evs : null;
    },
  };

  const sandbox = {
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    Date,
    RegExp,
    Blob: class {},
    URL: { createObjectURL: () => "", revokeObjectURL: () => {} },
    document: { activeElement: focusedBtn, createElement: () => makeMockNode() },
    EVENTS_STATE: "ready",
    CAL_FILTER: "all",
    EVENTS: [
      {
        titulo: "Evento Futuro Test",
        tipo: "evento",
        inicio: futureStart,
        fin: futureEnd,
        todo_el_dia: false,
        destacado: true,
        variocolor: true,
        estado: "provisional",
        fuente: "Pokémon GO Live",
        fuente_url: "",
      },
    ],
    $: (id) => els[id] || null,
    esc: (s) => String(s ?? ""),
    norm: (s) => String(s ?? "").toLowerCase(),
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${src}\nglobalThis.__EV_API__ = { render, news, tickEventsLoop };`,
    ctx,
    { filename: "scripts/js/05-events.js" }
  );
  const api = ctx.__EV_API__;

  api.render();
  api.news();
  const initialEvsChildren = els.evs._children;
  const initialNewsChildren = els.news._children;
  assert.ok(initialEvsChildren.length > 0);
  assert.ok(initialNewsChildren.length > 0);

  // Simular múltiples ticks de 1000 ms sin cambio de estado temporal
  api.tickEventsLoop();
  api.tickEventsLoop();

  assert.strictEqual(els.evs._children, initialEvsChildren, "No debe reconstruir los nodos de #evs en cada tick");
  assert.strictEqual(els.news._children, initialNewsChildren, "No debe reconstruir los nodos de #news en cada tick");
  assert.strictEqual(sandbox.document.activeElement, focusedBtn, "Debe conservar document.activeElement");
});

test("Tarjetas de eventos no contienen controles interactivos anidados", () => {
  const src = fs.readFileSync(EVENTS_JS_PATH, "utf8");
  const els = {
    evs: makeMockNode("evs"),
    news: makeMockNode("news"),
    "cal-toggle-past": makeMockNode("cal-toggle-past"),
  };
  const futureStart = new Date(Date.now() + 3600_000).toISOString();
  const futureEnd = new Date(Date.now() + 7200_000).toISOString();
  const sandbox = {
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    Date,
    RegExp,
    EVENTS_STATE: "ready",
    CAL_FILTER: "all",
    EVENTS: [
      {
        titulo: "Hora destacada Test",
        tipo: "destacada",
        inicio: futureStart,
        fin: futureEnd,
        todo_el_dia: false,
        destacado: true,
        variocolor: true,
        estado: "confirmado",
        fuente: "Pokémon GO Live",
        fuente_url: "https://pokemongolive.com/news",
      },
    ],
    $: (id) => els[id] || null,
    esc: (s) => String(s ?? ""),
    norm: (s) => String(s ?? "").toLowerCase(),
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${src}\nglobalThis.__EV_API__ = { render, news };`, ctx);
  ctx.__EV_API__.render();
  ctx.__EV_API__.news();

  for (const html of [els.evs.innerHTML, els.news.innerHTML]) {
    assert.equal(/role="button"/.test(html), false, "No debe usar contenedores con role='button' que envuelvan botones");
    assert.equal(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*?<button\b/i.test(html), false, "No debe anidar <button> dentro de <button>");
    assert.equal(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*?<(?:div|p|h\d|li|article)\b/i.test(html), false, "No debe meter elementos de bloque dentro de <button>");
  }
});

test("Nivel Rango 1 (l) numérico en liga_super.json y exclusión en filtro Sin Caramelos XL", () => {
  if (fs.existsSync(LIGA_SUPER_PATH)) {
    const liga = JSON.parse(fs.readFileSync(LIGA_SUPER_PATH, "utf8"));
    assert.ok(Array.isArray(liga) && liga.length > 0);
    for (const mon of liga) {
      assert.equal(typeof mon.l, "number", `${mon.i} debe tener l numérico`);
      assert.ok(mon.l >= 1 && mon.l <= 51, `${mon.i} l fuera de rango: ${mon.l}`);
    }
    const azu = liga.find((m) => m.i === "azumarill");
    const carbink = liga.find((m) => m.i === "carbink");
    if (azu) assert.ok(azu.l > 40, `Azumarill debe tener l > 40 (recibido ${azu.l})`);
    if (carbink) assert.ok(carbink.l > 40, `Carbink debe tener l > 40 (recibido ${carbink.l})`);
  }

  const teamSrc = fs.readFileSync(TEAM_JS_PATH, "utf8");
  const TY = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
    "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
  ];
  const TN = Object.fromEntries(TY.map((t) => [t, t]));
  const CH = Object.fromEntries(TY.map((t) => [t, [[], [], []]]));
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Set, Map, JSON,
    TY, TN, TC: {}, CH,
    DOUBLE_WEAK_MIN: 2.55,
    DOUBLE_WEAK_LABEL: "×2,56",
    isDoubleWeak: (v) => v >= 2.55,
    mx: () => 1,
    esc: (s) => String(s ?? ""),
    tn: (a) => a.join(" / "),
    tagsHtml: () => "",
    tpill: () => "",
    $: () => null,
    DEX: [],
    DATA: {},
    META_TEAMS: {},
    TEAM_SEL: [0, null, null],
    location: { href: "https://vivrego.test/#equipo" },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${teamSrc}\nSUG_NO_XL = true;\nglobalThis.__TEAM_TEST__ = { buildSuggestionsBox };`,
    ctx,
    { filename: "scripts/js/03-team-analyzer.js" }
  );

  const list = [
    { i: "swampert", n: "Swampert", t: ["water", "ground"], f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 }, m: [{ n: "Hidrocañón", t: "water", e: 40 }], sc: { general: 90 }, l: 19 },
    { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 91 }, l: 45.5 },
    { i: "carbink", n: "Carbink", t: ["rock", "fairy"], f: { n: "Lanzarrocas", t: "rock", g: 8, u: 3 }, m: [{ n: "Fuerza Lunar", t: "fairy", e: 60 }], sc: { general: 89 }, l: 49.5 },
    { i: "altaria", n: "Altaria", t: ["dragon", "flying"], f: { n: "Dragoaliento", t: "dragon", g: 3, u: 1 }, m: [{ n: "Ataque Aéreo", t: "flying", e: 50 }], sc: { general: 88 }, l: 29 },
  ];
  const html = ctx.__TEAM_TEST__.buildSuggestionsBox("super", list, [{ slot: 0, idx: 0, mon: list[0] }], false, [], []);
  assert.doesNotMatch(html, /Azumarill/, "SUG_NO_XL debe excluir Azumarill (l=45.5)");
  assert.doesNotMatch(html, /Carbink/, "SUG_NO_XL debe excluir Carbink (l=49.5)");
  assert.match(html, /Altaria/, "SUG_NO_XL debe mantener Altaria (l=29)");
});

test("Carga diferida de dex.json con cache-busting ?v=dexVer y actualización automática de #iv", async () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "01-boot-core.js"), "utf8");
  const ivSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "06-iv-calculator.js"), "utf8");

  const nodes = {
    "view-iv": { hidden: false },
    ivr: { innerHTML: "" },
    dq: { value: "azu", setAttribute() {} },
    dres: { innerHTML: "", hidden: false },
    a: { value: "0" },
    dd: { value: "15" },
    p: { value: "15" },
    miniv: { value: "0" },
    xl: { checked: true },
    bb: { checked: false },
  };

  let resolveFetch;
  const fetchedUrls = [];
  const bootCfg = { ts: "07/12/2026 23:00", dataBase: "", dexVer: "deadbeef", rankingLimit: 200 };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Set, Map, Promise, Error, JSON, RegExp, encodeURIComponent,
    __VIVREGO_BOOT__: bootCfg,
    window: { __VIVREGO_BOOT__: bootCfg, location: { protocol: "https:", hash: "#iv", search: "" } },
    fetch: (url) => {
      fetchedUrls.push(url);
      return new Promise((res) => {
        resolveFetch = res;
      });
    },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { hidden: false, getElementById: (id) => nodes[id] || null },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${bootSrc}\n${ivSrc}\nglobalThis.__DEX_TEST__ = { ensureDex, renderDropdown, ivcalc, getState: () => ({ DEX_STATE, DEX_LEN: DEX.length }) };`,
    ctx,
    { filename: "boot+iv" }
  );

  const p = ctx.__DEX_TEST__.ensureDex();
  assert.equal(fetchedUrls[0], "/data/dex.json?v=deadbeef");
  assert.equal(ctx.__DEX_TEST__.getState().DEX_STATE, "loading");
  assert.match(nodes.ivr.innerHTML, /Cargando Pokédex/);

  ctx.__DEX_TEST__.renderDropdown("azu");
  assert.match(nodes.dres.innerHTML, /Cargando Pokédex/);
  assert.doesNotMatch(nodes.dres.innerHTML, /Sin coincidencias/);

  resolveFetch({
    ok: true,
    json: async () => [["azumarill", "Azumarill", 112, 152, 225, ["water", "fairy"]]],
  });
  await p;

  assert.equal(ctx.__DEX_TEST__.getState().DEX_STATE, "ready");
  assert.equal(ctx.__DEX_TEST__.getState().DEX_LEN, 1);
  assert.match(nodes.dres.innerHTML, /Azumarill/);
  assert.match(nodes.ivr.innerHTML, /Selecciona un Pokémon de la lista/);
});

test("formatEventTime no muestra 12:00 a. m. cuando ev.fin solo tiene fecha (YYYY-MM-DD) en evento con hora", () => {
  const src = fs.readFileSync(EVENTS_JS_PATH, "utf8");
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, RegExp,
    $: () => null,
    document: { activeElement: null },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${src}\nglobalThis.__EV_TIME__ = formatEventTime;`, ctx, { filename: "05-events.js" });

  const out = ctx.__EV_TIME__({
    titulo: "Evento prueba",
    inicio: "2026-06-14T10:00:00",
    fin: "2026-06-15",
  });
  assert.match(out, /fin del día/);
  assert.doesNotMatch(out, /12:00|00:00/);
});

test("Resolución de data/dex.json desde /calculadora-iv(/), /analizador-equipos(/) y tras pushState, con retry no-store y refresco en #iv y #equipo", async () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "01-boot-core.js"), "utf8");
  const ivSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "06-iv-calculator.js"), "utf8");

  for (const [pathname, dataBase] of [
    ["/calculadora-iv/", "../"],
    ["/calculadora-iv", "../"],
    ["/analizador-equipos/", "../"],
    ["/analizador-equipos", "../"],
    ["/calculadora-iv/", ""],
    ["/analizador-equipos/", ""],
  ]) {
    const fetched = [];
    const bootCfg = { ts: "07/12/2026 23:00", dataBase, dexVer: "v1234567", rankingLimit: 200 };
    const sandbox = {
      Math, Number, String, Array, Object, Boolean, Set, Map, Promise, Error, JSON, RegExp, Date, encodeURIComponent,
      __VIVREGO_BOOT__: bootCfg,
      window: { __VIVREGO_BOOT__: bootCfg, location: { protocol: "https:", pathname, hash: "", search: "" } },
      fetch: async (url, opts) => {
        fetched.push({ url, opts });
        return { ok: true, json: async () => [["azumarill", "Azumarill", 112, 152, 225, ["water", "fairy"]]] };
      },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      document: { hidden: false, getElementById: () => null },
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(`${bootSrc}\nglobalThis.__RUN__ = () => ensureDex();`, ctx, { filename: `path-${pathname}` });
    await ctx.__RUN__();
    assert.equal(fetched[0].url, "/data/dex.json?v=v1234567", `Falló para ${pathname} con dataBase=${JSON.stringify(dataBase)}`);
  }

  let teamCalls = 0;
  let removedKeys = [];
  let attempt = 0;
  const calls = [];
  const nodes = {
    "view-iv": { hidden: false },
    "view-equipo": { hidden: false },
    ivr: { innerHTML: "" },
    dq: { value: "", setAttribute() {} },
    dres: { innerHTML: "", hidden: true },
  };
  const bootCfg = { ts: "07/12/2026 23:00", dataBase: "../", dexVer: "abc12345", rankingLimit: 200 };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Set, Map, Promise, Error, JSON, RegExp, Date, encodeURIComponent,
    __VIVREGO_BOOT__: bootCfg,
    window: { __VIVREGO_BOOT__: bootCfg, location: { protocol: "https:", pathname: "/calculadora-iv", hash: "", search: "" } },
    team: () => { teamCalls++; },
    fetch: async (url, opts) => {
      attempt++;
      calls.push({ url, opts });
      if (attempt === 1) return { ok: false, status: 503 };
      return { ok: true, json: async () => [["azumarill", "Azumarill", 112, 152, 225, ["water", "fairy"]]] };
    },
    localStorage: {
      getItem: () => null,
      setItem() {},
      removeItem(k) { removedKeys.push(k); },
    },
    document: { hidden: false, getElementById: (id) => nodes[id] || null },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${bootSrc}\n${ivSrc}\nglobalThis.__RETRY_TEST__ = { ensureDex, retryDex, getState: () => ({ DEX_STATE, DEX_ERROR_DETAIL }) };`,
    ctx,
    { filename: "retry-test" }
  );

  await assert.rejects(ctx.__RETRY_TEST__.ensureDex(), /HTTP 503 \(\/data\/dex\.json\?v=abc12345\)/);
  assert.equal(ctx.__RETRY_TEST__.getState().DEX_STATE, "error");
  assert.match(nodes.ivr.innerHTML, /HTTP 503 \(\/data\/dex\.json\?v=abc12345\)/);
  assert.match(nodes.ivr.innerHTML, /data-retry-dex="1"/);
  assert.equal(teamCalls >= 1, true);

  const prevTeamCalls = teamCalls;
  ctx.__RETRY_TEST__.retryDex();
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(calls.length, 2);
  assert.match(calls[1].url, /^\/data\/dex\.json\?v=abc12345&cb=\d+$/);
  assert.equal(calls[1].opts && calls[1].opts.cache, "no-store");
  assert.equal(removedKeys.includes("vivrego:07/12/2026 23:00:data/dex.json"), true);
  assert.equal(ctx.__RETRY_TEST__.getState().DEX_STATE, "ready");
  assert.equal(teamCalls > prevTeamCalls, true);
  assert.match(nodes.ivr.innerHTML, /Escribe el nombre de un Pokémon/);
});

test("Auditoría SEO en dist/: title único, un único <h1> específico, og:image/twitter:image y dist/assets/og-vivrego.png", () => {
  const distDir = path.join(ROOT, "dist");
  if (!fs.existsSync(distDir)) return;

  const ogPngPath = path.join(distDir, "assets", "og-vivrego.png");
  assert.equal(fs.existsSync(ogPngPath), true, "Falta dist/assets/og-vivrego.png");
  assert.ok(fs.statSync(ogPngPath).size > 0, "dist/assets/og-vivrego.png está vacío");

  const htmlFiles = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile() && ent.name === "index.html") htmlFiles.push(full);
    }
  }
  walk(distDir);
  assert.ok(htmlFiles.length >= 10, "Deben existir páginas index.html compiladas en dist/");

  const seenTitles = new Set();
  for (const file of htmlFiles) {
    const rel = path.relative(distDir, file).replace(/\\/g, "/");
    const html = fs.readFileSync(file, "utf8");

    const titleMatch = html.match(/<title>(.*?)<\/title>/is);
    assert.ok(titleMatch && titleMatch[1].trim(), `${rel}: falta <title> no vacío`);
    const titleTxt = titleMatch[1].trim();
    assert.equal(seenTitles.has(titleTxt), false, `${rel}: <title> duplicado (${titleTxt})`);
    seenTitles.add(titleTxt);

    const h1Matches = [...html.matchAll(/<h1(?:\s[^>]*)?>(.*?)<\/h1>/gis)];
    assert.equal(h1Matches.length, 1, `${rel}: debe tener exactamente 1 <h1> (tiene ${h1Matches.length})`);
    const h1Text = h1Matches[0][1].replace(/<[^>]+>/g, "").trim();
    assert.ok(h1Text.length > 0, `${rel}: <h1> vacío`);
    assert.doesNotMatch(h1Text, /Pokémon GO en español: eventos, IV y rankings\./, `${rel}: conserva <h1> genérico`);

    const ogImg = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']*)["']/i);
    const twCard = html.match(/<meta\s+name=["']twitter:card["']\s+content=["']([^"']*)["']/i);
    const twImg = html.match(/<meta\s+name=["']twitter:image["']\s+content=["']([^"']*)["']/i);
    assert.ok(ogImg && /^https:\/\/.+\/assets\/og-vivrego\.png$/.test(ogImg[1]), `${rel}: og:image inválido`);
    assert.ok(twCard && twCard[1] === "summary_large_image", `${rel}: twitter:card debe ser summary_large_image`);
    assert.ok(twImg && /^https:\/\/.+\/assets\/og-vivrego\.png$/.test(twImg[1]), `${rel}: twitter:image inválido`);
  }
});

test("Rotación dinámica de copas por reloj y coincidencia exacta de ID (mega_1500 sin activar mega_2500/mega_10000)", () => {
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "02-rankings.js"), "utf8");
  const bootCfg = {
    rankingLimit: 200,
    copasActivas: [],
    rotacionCopas: [
      {
        inicio: "2026-12-08T13:00:00-08:00",
        fin: "2026-12-15T13:00:00-08:00",
        copas: ["mega_1500", "mountain"],
      },
    ],
  };
  const rfmtStub = { value: "super", innerHTML: "", options: [] };
  const homeRankingsStub = { innerHTML: "" };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, parseInt, isNaN,
    __BOOT__: bootCfg,
    DATA_TS: "09/12/2026 23:00",
    PVPOKE_META: {},
    EXTRA_LEAGUES: {
      mega_1500: { label: "Liga Mega (1500 PC)", short: "Liga Mega", desc: "Mega 1500", isCup: true, active: false, cpLimit: 1500, status: "historica" },
      mega_2500: { label: "Liga Mega (2500 PC)", short: "Liga Mega", desc: "Mega 2500", isCup: true, active: false, cpLimit: 2500, status: "historica" },
      mega_10000: { label: "Liga Mega (Master)", short: "Liga Mega", desc: "Mega Master", isCup: true, active: false, cpLimit: 10000, status: "historica" },
      mountain: { label: "Copa Montaña", short: "Copa Montaña", desc: "Montaña", isCup: true, active: false, cpLimit: 1500, status: "historica" },
    },
    DATA: {},
    TN: {},
    TC: {},
    $: (id) => (id === "rfmt" ? rfmtStub : id === "home-rankings" ? homeRankingsStub : null),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    norm: (s) => String(s ?? "").toLowerCase(),
    pill: () => "",
    tpill: () => "",
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${rkSrc}\nglobalThis.__ROT__ = { getGroupedLeagueKeys, syncRankingSelector, renderHomeRankings, LEAGUES };`,
    ctx,
    { filename: "02-rankings.js" }
  );

  // Dentro de la ventana: solo mega_1500 y mountain activas; mega_2500 y mega_10000 inactivas
  const insideMs = Date.parse("2026-12-10T12:00:00-08:00");
  const gInside = ctx.__ROT__.getGroupedLeagueKeys(insideMs);
  assert.deepEqual([...gInside.activeCups], ["mega_1500", "mountain"]);
  assert.equal(ctx.__ROT__.LEAGUES.mega_2500.active, false);
  assert.equal(ctx.__ROT__.LEAGUES.mega_10000.active, false);

  // Fuera de la ventana: ninguna copa activa, sin errores
  const outsideMs = Date.parse("2026-12-16T12:00:00-08:00");
  const gOutside = ctx.__ROT__.getGroupedLeagueKeys(outsideMs);
  assert.deepEqual([...gOutside.activeCups], []);
  assert.doesNotThrow(() => ctx.__ROT__.syncRankingSelector("super"));
  assert.doesNotThrow(() => ctx.__ROT__.renderHomeRankings());
});

test("Fase 3: búsqueda bilingüe (Hydro Cannon), filtros de Meta Accesible y ?team= en URL compartible", () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "01-boot-core.js"), "utf8");
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "02-rankings.js"), "utf8");

  const nodes = {
    rfmt: { value: "super", innerHTML: "", options: [{ value: "super" }] },
    rrole: { value: "general" },
    cnt: { checked: false },
    "rk-no-xl": { checked: true },
    "rk-low-cost": { checked: true },
    "rk-no-legacy": { checked: true },
    q: { value: "Hydro Cannon" },
    "rk-title": { textContent: "" },
    "rk-desc": { textContent: "" },
    "rk-hist-note": { textContent: "", hidden: true },
    "rk-accessible-note": { textContent: "", hidden: true },
    "rk-role-notice": { textContent: "", hidden: true },
    "rk-role-desc": { textContent: "" },
    grid: { innerHTML: "", scrollTop: 0, children: [], querySelector: () => null },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, WeakMap, Promise, Error, JSON, RegExp, parseInt, isNaN, encodeURIComponent,
    __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 },
    window: { __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 }, location: { protocol: "https:", pathname: "/", hash: "", search: "" } },
    document: { hidden: false, documentElement: { dataset: {} }, getElementById: (id) => nodes[id] || null },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => ({ ok: true, json: async () => [] }),
    TN: { water: "Agua", ground: "Tierra", fairy: "Hada" },
    TC: {},
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${bootSrc}\n${rkSrc}\nDEX = [["swampert","Swampert",208,175,225,[[],[]],["water","ground"],"Swampert"]];\nMOVES_META = { HYDRO_CANNON: { n: "Hidrocañón", en: "Hydro Cannon" } };\nDATA.super = [\n  { i: "swampert", n: "Swampert", t: ["water","ground"], f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 }, m: [{ n: "Hidrocañón", t: "water", e: 40, x: false }], sc: { general: 91 }, l: 19, c: 10000 },\n  { i: "azumarill", n: "Azumarill", t: ["water","fairy"], f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 92 }, l: 45.5, c: 50000 },\n  { i: "dewgong", n: "Dewgong", t: ["water","ice"], f: { n: "Canto Helado", t: "ice", g: 12, u: 3, x: true }, m: [{ n: "Viento Hielo", t: "ice", e: 45, x: true }], sc: { general: 88 }, l: 29, c: 50000 }\n];\nLEAGUE_STATE.super = "ready";\nglobalThis.__F3__ = { grid };`,
    ctx,
    { filename: "fase3-test" }
  );

  ctx.__F3__.grid();
  assert.match(nodes.grid.innerHTML, /Swampert/, "Debe encontrar Swampert buscando 'Hydro Cannon' en inglés");
  assert.doesNotMatch(nodes.grid.innerHTML, /Azumarill/, "Sin XL debe excluir Azumarill (l=45.5)");
  assert.doesNotMatch(nodes.grid.innerHTML, /Dewgong/, "Sin Legacy debe excluir Dewgong");
  assert.equal(nodes["rk-accessible-note"].hidden, false);
  assert.match(nodes["rk-accessible-note"].textContent, /Meta Accesible/);
});

test("Bloque 2 Analizador de Equipos: ritmo de energía (tope 100), cambio seguro determinista, Aplicar cambio y Trío B", () => {
  const teamSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "03-team-analyzer.js"), "utf8");
  const nodes = {
    tleague: { value: "super", innerHTML: "" },
    t0: { value: "" },
    t1: { value: "" },
    t2: { value: "" },
    res: { innerHTML: "", querySelectorAll: () => [] },
    "team-live-status": { textContent: "" },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, WeakMap, Promise, Error, JSON, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    location: { href: "https://vivrego.test/analizador-equipos/", pathname: "/analizador-equipos/", search: "", hash: "" },
    history: { replaceState() {}, pushState() {} },
    $: (id) => nodes[id] || null,
    document: {
      getElementById: (id) => nodes[id] || null,
      querySelectorAll: () => [],
    },
    TN: { water: "Agua", ground: "Tierra", fairy: "Hada", steel: "Acero", fighting: "Lucha", ghost: "Fantasma", dark: "Siniestro", flying: "Volador" },
    TC: {},
    TY: ["water", "ground", "fairy", "steel", "fighting", "ghost", "dark", "flying"],
    TYPES: ["water", "ground", "fairy", "steel", "fighting", "ghost", "dark", "flying"],
    EFF: {
      water: { ground: 1.6 },
      ground: { steel: 1.6 },
      fighting: { steel: 1.6, dark: 1.6, fairy: 0.625, ghost: 0.390625 },
      fairy: { fighting: 1.6, dark: 1.6, steel: 0.625 },
      ghost: { ghost: 1.6, dark: 0.625 },
      dark: { ghost: 1.6, fighting: 0.625, fairy: 0.625 },
      steel: { fairy: 1.6, water: 0.625, steel: 0.625 },
      flying: { fighting: 1.6, steel: 0.625 },
    },
    mx: (a, def) => {
      if (def.includes("dark") && def.includes("ghost") && a === "fairy") return 1.6;
      if (def.includes("steel") && def.includes("flying") && (a === "fire" || a === "electric")) return 1.6;
      return 1;
    },
    LEAGUES: { super: { cpLimit: 1500, name: "Liga Super" } },
    DATA: {
      super: [
        {
          i: "swampert", n: "Swampert", t: ["water", "ground"], l: 19,
          f: { id: "MUD_SHOT", n: "Disparo Lodo", t: "ground", g: 9, u: 2 },
          m: [{ id: "HYDRO_CANNON", n: "Hidrocañón", t: "water", e: 40 }, { id: "EARTHQUAKE", n: "Terremoto", t: "ground", e: 65 }],
          sc: { general: 91, switches: 84, leads: 90, closers: 89 },
        },
        {
          i: "sableye", n: "Sableye", t: ["dark", "ghost"], l: 49.5,
          f: { id: "SHADOW_CLAW", n: "Garra Umbría", t: "ghost", g: 8, u: 2 },
          m: [{ id: "FOUL_PLAY", n: "Juego Sucio", t: "dark", e: 45 }, { id: "RETURN", n: "Retribución", t: "normal", e: 70 }],
          sc: { general: 90, switches: 95, leads: 86, closers: 88 },
        },
        {
          i: "skarmory", n: "Skarmory", t: ["steel", "flying"], l: 27,
          f: { id: "STEEL_WING", n: "Ala de Acero", t: "steel", g: 7, u: 2 },
          m: [{ id: "SKY_ATTACK", n: "Ataque Aéreo", t: "flying", e: 55 }, { id: "BRAVE_BIRD", n: "Pájaro Osado", t: "flying", e: 55 }],
          sc: { general: 89, switches: 80, leads: 85, closers: 92 },
        },
        {
          i: "azumarill", n: "Azumarill", t: ["water", "fairy"], l: 45.5,
          f: { id: "BUBBLE", n: "Burbuja", t: "water", g: 11, u: 3 },
          m: [{ id: "ICE_BEAM", n: "Rayo Hielo", t: "ice", e: 55 }, { id: "PLAY_ROUGH", n: "Carantoña", t: "fairy", e: 60 }],
          sc: { general: 94, switches: 89, leads: 91, closers: 95 },
        },
      ],
    },
    DEX: [
      ["swampert", "Swampert", 208, 175, 225, [["MUD_SHOT"], ["HYDRO_CANNON", "EARTHQUAKE"]], ["water", "ground"], "Swampert"],
      ["sableye", "Sableye", 141, 136, 137, [["SHADOW_CLAW"], ["FOUL_PLAY", "RETURN"]], ["dark", "ghost"], "Sableye"],
      ["skarmory", "Skarmory", 148, 226, 163, [["STEEL_WING"], ["SKY_ATTACK", "BRAVE_BIRD"]], ["steel", "flying"], "Skarmory"],
      ["azumarill", "Azumarill", 112, 152, 225, [["BUBBLE"], ["ICE_BEAM", "PLAY_ROUGH"]], ["water", "fairy"], "Azumarill"],
    ],
    DEX_STATE: "ready",
    LEAGUE_STATE: { super: "ready" },
    META_TEAMS: {},
    ensureMetaTeams: () => Promise.resolve(),
    MOVES_META: {
      MUD_SHOT: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 },
      HYDRO_CANNON: { n: "Hidrocañón", t: "water", e: 40 },
      SHADOW_CLAW: { n: "Garra Umbría", t: "ghost", g: 8, u: 2 },
      FOUL_PLAY: { n: "Juego Sucio", t: "dark", e: 45 },
      STEEL_WING: { n: "Ala de Acero", t: "steel", g: 7, u: 2 },
      SKY_ATTACK: { n: "Ataque Aéreo", t: "flying", e: 55 },
    },
    ensureDex: () => Promise.resolve(),
    ensureLeague: () => Promise.resolve(),
    ensureMovesMeta: () => Promise.resolve(),
    resolveSiteHref: (h) => h,
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    mclr: () => "#999",
    badge: (t) => `<span>${t}</span>`,
    weak: (t) => {
      const out = {};
      if (t.includes("dark") && t.includes("ghost")) out.fairy = 1.6;
      if (t.includes("steel") && t.includes("flying")) { out.fire = 1.6; out.electric = 1.6; }
      return out;
    },
    score: (p) => (p.sc && p.sc.general) || 0,
    xlTag: (p) => (p.l > 40 ? "XL" : ""),
    tagsHtml: () => "",
    rankRowMeta: () => "",
    isDoubleWeak: () => false,
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${teamSrc}\nTEAM_SEL = [0, 1, 2];\nglobalThis.__B2__ = { calcFastMovesSequence, pickDeterministicSafeSwap, compareTeamsSideBySide, team, renderTeamEnergyPanel, setTeamBInput: (v) => { TEAM_B_INPUT = v; } };`,
    ctx,
    { filename: "03-team-analyzer-b2.js" }
  );

  // 1. calcFastMovesSequence con tope de 100 de energía y acarreo
  const seq = ctx.__B2__.calcFastMovesSequence(9, 40, 2, 3);
  assert.equal(seq[0].basicos, 5); // 5 * 9 = 45 >= 40 (sobra 5)
  assert.equal(seq[1].basicos, 4); // 5 + 4 * 9 = 41 >= 40 (sobra 1)
  assert.equal(seq[2].basicos, 5); // 1 + 5 * 9 = 46 >= 40

  // 2. pickDeterministicSafeSwap elige Sableye (switches: 95, 1 debilidad)
  const list = sandbox.DATA.super;
  const T = [list[0], list[1], list[2]];
  const safe = ctx.__B2__.pickDeterministicSafeSwap(T);
  assert.equal(safe.p.i, "sableye");

  // 3. compareTeamsSideBySide con URL ?team=... y slugs
  const cmp = ctx.__B2__.compareTeamsSideBySide("super", T, "https://vivrego.es/analizador-equipos/?team=azumarill,swampert,skarmory", list);
  assert.equal(cmp.valid, true);
  assert.equal(cmp.teamB.length, 3);

  // 4. team() renderiza ritmo de energía, cambio seguro, Aplicar cambio y Trío B
  ctx.__B2__.setTeamBInput("azumarill,swampert,skarmory");
  ctx.__B2__.team();
  assert.match(nodes.res.innerHTML, /Ritmo de energía y conteo de básicos del trío/);
  assert.match(nodes.res.innerHTML, /Cambio seguro recomendado/);
  assert.match(nodes.res.innerHTML, /Comparar contra otro equipo \(Trío B\)/);
  assert.match(nodes.res.innerHTML, /Aplicar cambio/);
  assert.match(nodes.res.innerHTML, /eq-trio-card/);
  assert.match(nodes.res.innerHTML, /eq-cov-grid/);
});

test("Bloque 3 Analizador de Equipos: autocompletado completo desde DEX cuando no está en DATA.super", () => {
  const teamSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "03-team-analyzer.js"), "utf8");
  const nodes = {
    tleague: { value: "super", innerHTML: "" },
    t0: { value: "" },
    t1: { value: "" },
    t2: { value: "" },
    res: { innerHTML: "", querySelectorAll: () => [] },
    "team-live-status": { textContent: "" },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    location: { href: "https://vivrego.test/analizador-equipos/", pathname: "/analizador-equipos/", search: "", hash: "" },
    history: { replaceState() {}, pushState() {} },
    $: (id) => nodes[id] || null,
    document: { getElementById: (id) => nodes[id] || null, querySelectorAll: () => [] },
    TN: { steel: "Acero", flying: "Volador", water: "Agua" },
    TC: {},
    TY: ["steel", "flying", "water"],
    TYPES: ["steel", "flying", "water"],
    mx: () => 1,
    LEAGUES: { super: { cpLimit: 1500, name: "Liga Super" } },
    DATA: {
      super: [
        { i: "azumarill", n: "Azumarill", t: ["water"], l: 45, f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 94 } },
      ],
    },
    DEX: [
      ["azumarill", "Azumarill", 112, 152, 225, [["BUBBLE"], ["ICE_BEAM"]], ["water"], "Azumarill", 1],
      ["skarmory", "Skarmory", 148, 226, 163, [["STEEL_WING"], ["SKY_ATTACK"]], ["steel", "flying"], "Skarmory", 1],
    ],
    DEX_STATE: "ready",
    LEAGUE_STATE: { super: "ready" },
    META_TEAMS: {},
    MOVES_META: {
      STEEL_WING: { n: "Ala de Acero", t: "steel", g: 7, u: 2 },
      SKY_ATTACK: { n: "Ataque Aéreo", t: "flying", e: 55 },
    },
    ensureDex: () => Promise.resolve(),
    ensureLeague: () => Promise.resolve(),
    ensureMovesMeta: () => Promise.resolve(),
    ensureMetaTeams: () => Promise.resolve(),
    resolveSiteHref: (h) => h,
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    mclr: () => "#999",
    badge: (t) => `<span>${t}</span>`,
    weak: () => ({}),
    score: (p) => (p.sc && p.sc.general) || 0,
    xlTag: () => "",
    tagsHtml: () => "",
    rankRowMeta: () => "",
    isDoubleWeak: () => false,
    TEAM_SEL: [null, null, null],
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${teamSrc}\nglobalThis.__DEX_TEAM__ = { getTeamCandidates, resolveTeamSlotItem, team, setTeamSel: (s) => { TEAM_SEL = s; } };`,
    ctx,
    { filename: "03-team-analyzer-dex.js" }
  );

  const cands = ctx.__DEX_TEAM__.getTeamCandidates(0, "skarmory");
  assert.equal(cands.length, 1);
  assert.equal(cands[0].fromDex, true);
  assert.equal(cands[0].p.i, "skarmory");

  const resolved = ctx.__DEX_TEAM__.resolveTeamSlotItem("super", "skarmory");
  assert.equal(resolved.mon.i, "skarmory");
  assert.equal(resolved.mon.f.n, "Ala de Acero");
  assert.equal(resolved.mon.m[0].n, "Ataque Aéreo");

  ctx.__DEX_TEAM__.setTeamSel(["skarmory", null, null]);
  ctx.__DEX_TEAM__.team();
  assert.match(nodes.res.innerHTML, /Skarmory/);
  assert.match(nodes.res.innerHTML, /eq-trio-placeholder/);
});

test("Rankings: autocompletado sobre todo DEX y tarjeta de respaldo fuera del Top cargado", () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "01-boot-core.js"), "utf8");
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "02-rankings.js"), "utf8");
  const nodes = {
    rfmt: { value: "super", innerHTML: "", options: [{ value: "super" }] },
    rrole: { value: "general", innerHTML: "" },
    cnt: { checked: false },
    "rk-no-xl": { checked: false },
    "rk-low-cost": { checked: false },
    "rk-no-legacy": { checked: false },
    q: { value: "skarmory", setAttribute() {} },
    "rk-ac": { innerHTML: "", hidden: true, querySelectorAll: () => [] },
    "rk-title": { textContent: "" },
    "rk-desc": { textContent: "" },
    "rk-hist-note": { textContent: "", hidden: true },
    "rk-accessible-note": { textContent: "", hidden: true },
    "rk-role-notice": { textContent: "", hidden: true },
    "rk-role-desc": { textContent: "" },
    grid: { innerHTML: "", scrollTop: 0, children: [], querySelector: () => null },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, WeakMap, Promise, Error, JSON, RegExp, parseInt, isNaN, encodeURIComponent,
    __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 },
    window: { __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 }, location: { protocol: "https:", pathname: "/", hash: "", search: "" } },
    document: { hidden: false, documentElement: { dataset: {} }, getElementById: (id) => nodes[id] || null },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => ({ ok: true, json: async () => [] }),
    TN: { steel: "Acero", flying: "Volador", water: "Agua" },
    TC: {},
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${bootSrc}\n${rkSrc}\nDEX_STATE = "ready";\nDEX = [["azumarill","Azumarill",112,152,225,[["BUBBLE"],["ICE_BEAM"]],["water"],"Azumarill",1],["skarmory","Skarmory",148,226,163,[["STEEL_WING"],["SKY_ATTACK"]],["steel","flying"],"Skarmory",1]];\nMOVES_META = { STEEL_WING: { n: "Ala de Acero", t: "steel", g: 7, u: 2 }, SKY_ATTACK: { n: "Ataque Aéreo", t: "flying", e: 55 } };\nDATA.super = [{ i: "azumarill", n: "Azumarill", t: ["water"], f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 94 }, l: 45.5, c: 50000 }];\nLEAGUE_STATE.super = "ready";\nglobalThis.__RK_FB__ = { renderRankingDropdown, getRankingAcCandidates, grid };`,
    ctx,
    { filename: "rk-fallback-test.js" }
  );

  // 1. Autocompletado encuentra Skarmory fuera del Top
  const cands = ctx.__RK_FB__.getRankingAcCandidates("skarmory");
  assert.equal(cands.length, 1);
  assert.equal(cands[0].id, "skarmory");
  assert.equal(cands[0].fromDex, true);

  ctx.__RK_FB__.renderRankingDropdown("skarmory");
  assert.equal(nodes["rk-ac"].hidden, false);
  assert.match(nodes["rk-ac"].innerHTML, /Fuera del Top/);
  assert.match(nodes["rk-ac"].innerHTML, /Skarmory/);

  // 2. grid() muestra tarjeta de respaldo con enlaces Ver IVs y Añadir a Equipo
  ctx.__RK_FB__.grid();
  assert.match(nodes.grid.innerHTML, /rk-fb-card/);
  assert.match(nodes.grid.innerHTML, /Fuera del Top 1 en Liga Super/);
  assert.match(nodes.grid.innerHTML, /Skarmory/);
  assert.match(nodes.grid.innerHTML, /Ala de Acero/);
  assert.match(nodes.grid.innerHTML, /Ataque Aéreo/);
  assert.match(nodes.grid.innerHTML, /\/calculadora-iv\/\?pokemon=skarmory/);
  assert.match(nodes.grid.innerHTML, /\/analizador-equipos\/\?add=skarmory/);
});

test("Rankings y Analizador de Equipos: Skarmory #201+ en liga_super con movimientos traducidos y conteo real", () => {
  if (!fs.existsSync(LIGA_SUPER_PATH)) return;
  const ligaSuper = JSON.parse(fs.readFileSync(LIGA_SUPER_PATH, "utf8"));
  assert.ok(ligaSuper.length > 200, `liga_super.json debe exportar >200 especies (tiene ${ligaSuper.length})`);
  const skIdx = ligaSuper.findIndex((p) => p && p.i === "skarmory");
  assert.ok(skIdx >= 200, `Skarmory debe estar en #201+ (encontrado en #${skIdx + 1})`);
  const sk = ligaSuper[skIdx];
  assert.equal(sk.f && typeof sk.f.n, "string", "Debe tener ataque rápido traducido");
  assert.ok(Array.isArray(sk.m) && sk.m.length === 2, "Debe tener 2 ataques cargados recomendados");
  assert.doesNotMatch(sk.f.n, /_/);
  assert.doesNotMatch(sk.m[0].n, /_/);

  // 1. En Rankings, buscar skarmory muestra su fila normal .row con su puesto real (#201+)
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "01-boot-core.js"), "utf8");
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "02-rankings.js"), "utf8");
  const rkNodes = {
    rfmt: { value: "super", innerHTML: "", options: [{ value: "super" }] },
    rrole: { value: "general", innerHTML: "" },
    cnt: { checked: false },
    "rk-no-xl": { checked: false },
    "rk-low-cost": { checked: false },
    "rk-no-legacy": { checked: false },
    q: { value: "skarmory", setAttribute() {} },
    "rk-ac": { innerHTML: "", hidden: true, querySelectorAll: () => [] },
    "rk-title": { textContent: "" },
    "rk-desc": { textContent: "" },
    "rk-hist-note": { textContent: "", hidden: true },
    "rk-accessible-note": { textContent: "", hidden: true },
    "rk-role-notice": { textContent: "", hidden: true },
    "rk-role-desc": { textContent: "" },
    grid: { innerHTML: "", scrollTop: 0, children: [], querySelector: () => null },
  };
  const rkSandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, WeakMap, Promise, Error, JSON, RegExp, parseInt, isNaN, encodeURIComponent,
    __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 },
    window: { __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 }, location: { protocol: "https:", pathname: "/", hash: "", search: "" } },
    document: { hidden: false, documentElement: { dataset: {} }, getElementById: (id) => rkNodes[id] || null },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch: async () => ({ ok: true, json: async () => [] }),
    TN: { steel: "Acero", flying: "Volador", ground: "Tierra" },
    TC: {},
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    resolveSiteHref: (h) => h,
  };
  const rkCtx = vm.createContext(rkSandbox);
  vm.runInContext(
    `${bootSrc}\n${rkSrc}\nDEX_STATE = "ready";\nDEX = [];\nDATA.super = ${JSON.stringify(ligaSuper)};\nLEAGUE_STATE.super = "ready";\ngrid();`,
    rkCtx,
    { filename: "rk-skarmory-real.js" }
  );
  assert.match(rkNodes.grid.innerHTML, new RegExp(`#${skIdx + 1}`));
  assert.match(rkNodes.grid.innerHTML, /Skarmory/);
  assert.doesNotMatch(rkNodes.grid.innerHTML, /rk-fb-card/, "Al estar clasificado en #201+, no debe usar tarjeta de respaldo");

  // 2. En Analizador de Equipos, elegir Skarmory carga su puesto real #201+ y sus 2 cargados recomendados
  const teamSrc = fs.readFileSync(TEAM_JS_PATH, "utf8");
  const eqNodes = {
    tleague: { value: "super", innerHTML: "" },
    t0: { value: "" }, t1: { value: "" }, t2: { value: "" },
    res: { innerHTML: "", querySelectorAll: () => [] },
    "team-live-status": { textContent: "" },
  };
  const eqSandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    location: { href: "https://vivrego.test/analizador-equipos/", pathname: "/analizador-equipos/", search: "", hash: "" },
    history: { replaceState() {}, pushState() {} },
    $: (id) => eqNodes[id] || null,
    document: { getElementById: (id) => eqNodes[id] || null, querySelectorAll: () => [] },
    TN: { steel: "Acero", flying: "Volador", ground: "Tierra", water: "Agua", fairy: "Hada", dark: "Siniestro", ghost: "Fantasma" },
    TC: {},
    TY: ["steel", "flying", "ground", "water", "fairy", "dark", "ghost"],
    TYPES: ["steel", "flying", "ground", "water", "fairy", "dark", "ghost"],
    mx: () => 1,
    LEAGUES: { super: { cpLimit: 1500, name: "Liga Super" } },
    DATA: { super: ligaSuper },
    DEX: [],
    DEX_STATE: "ready",
    LEAGUE_STATE: { super: "ready" },
    META_TEAMS: {},
    MOVES_META: {},
    ensureDex: () => Promise.resolve(),
    ensureLeague: () => Promise.resolve(),
    ensureMovesMeta: () => Promise.resolve(),
    ensureMetaTeams: () => Promise.resolve(),
    resolveSiteHref: (h) => h,
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    mclr: () => "#999",
    badge: (t) => `<span>${t}</span>`,
    weak: () => ({}),
    score: (p) => (p.sc && p.sc.general) || 0,
    xlTag: () => "",
    tagsHtml: () => "",
    rankRowMeta: () => "",
    isDoubleWeak: () => false,
    TEAM_SEL: [null, null, null],
  };
  const eqCtx = vm.createContext(eqSandbox);
  vm.runInContext(
    `${teamSrc}\nTEAM_SEL = [0, 1, ${skIdx}];\nteam();`,
    eqCtx,
    { filename: "team-skarmory-real.js" }
  );
  assert.match(eqNodes.res.innerHTML, new RegExp(`#${skIdx + 1}`));
  assert.match(eqNodes.res.innerHTML, /Skarmory/);
  assert.match(eqNodes.res.innerHTML, new RegExp(sk.f.n));
  assert.match(eqNodes.res.innerHTML, new RegExp(sk.m[0].n));
  assert.match(eqNodes.res.innerHTML, new RegExp(sk.m[1].n));
  assert.doesNotMatch(eqNodes.res.innerHTML, /sin cargados/i);
});

test("Rankings: Novedades del meta (cambios, estable y fallo de red sin bloquear tabla)", async () => {
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "02-rankings.js"), "utf8");
  const rkNodes = {
    rfmt: { value: "super", innerHTML: "", options: [{ value: "super" }, { value: "ultra" }] },
    rrole: { value: "general", innerHTML: "" },
    q: { value: "", setAttribute() {} },
    cnt: { checked: false },
    "rk-no-xl": { checked: false },
    "rk-low-cost": { checked: false },
    "rk-no-legacy": { checked: false },
    "rk-title": { textContent: "" },
    "rk-desc": { textContent: "" },
    "rk-hist-note": { textContent: "", hidden: true },
    "rk-accessible-note": { textContent: "", hidden: true },
    "rk-role-desc": { textContent: "" },
    "rk-role-notice": { textContent: "", hidden: true },
    "rk-meta-changes": { hidden: true },
    "rk-meta-changes-badge": { textContent: "", className: "tag" },
    "rk-meta-changes-body": { innerHTML: "" },
    grid: { innerHTML: "", scrollTop: 0, children: [], querySelector: () => null },
  };
  const makeSandbox = (fetchFn) => ({
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, Promise,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    __BOOT__: { rankingLimit: 200 },
    EXTRA_LEAGUES: {},
    PVPOKE_META: {},
    DATA_TS: "10/12/2026 22:00",
    DATA: {
      super: [{ i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 92 }, l: 45, c: 50000 }],
      ultra: [{ i: "cresselia", n: "Cresselia", t: ["psychic"], f: { n: "Psicocorte", t: "psychic", g: 9, u: 2 }, m: [{ n: "Hierba Lazo", t: "grass", e: 50 }], sc: { general: 94 }, l: 30, c: 100000 }],
    },
    DEX: [["azumarill", "Azumarill", 112, 152, 225, [], ["water", "fairy"], "Azumarill", 1]],
    MOVES_META: { PSYCHO_CUT: { n: "Psicocorte" }, MOONBLAST: { n: "Fuerza Lunar" }, GRASS_KNOT: { n: "Hierba Lazo" } },
    LEAGUE_STATE: { super: "ready", ultra: "ready" },
    ACTIVE_VIEW: "ranking",
    $: (id) => rkNodes[id] || null,
    document: { getElementById: (id) => rkNodes[id] || null, querySelectorAll: () => [] },
    getRankedList: (lg) => (lg === "ultra"
      ? [{ p: { i: "cresselia", n: "Cresselia", t: ["psychic"], f: { n: "Psicocorte", t: "psychic", g: 9, u: 2 }, m: [{ n: "Hierba Lazo", t: "grass", e: 50 }], sc: { general: 94 }, l: 30, c: 100000 }, rk: 1 }]
      : [{ p: { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 92 }, l: 45, c: 50000 }, rk: 1 }]),
    fetchJson: fetchFn,
    TN: { water: "Agua", fairy: "Hada", psychic: "Psíquico", ice: "Hielo", grass: "Planta" },
    TC: {},
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    resolveSiteHref: (h) => h,
  });

  // 1. Con cambios en super y estable en ultra
  const mockChanges = {
    formatos: {
      super: {
        entradas_top100: [{ speciesId: "azumarill", rank: 12, prevRank: 105 }],
        salidas_top100: [{ speciesId: "skarmory", prevRank: 95, rank: 130 }],
        cambios_rango_5: [{ speciesId: "azumarill", prevRank: 20, rank: 12, delta: 8 }],
        cambios_moveset: [{ speciesId: "azumarill", rank: 12, ahora: { fastMove: "PSYCHO_CUT", chargedMoves: ["GRASS_KNOT", "MOONBLAST"] } }],
      },
      ultra: { entradas_top100: [], salidas_top100: [], cambios_rango_5: [], cambios_moveset: [] },
    },
  };
  const ctx1 = vm.createContext(makeSandbox(async () => mockChanges));
  vm.runInContext(`${rkSrc}\nACTIVE_RANKING_LEAGUE="super"; grid();`, ctx1, { filename: "rk-meta-1.js" });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rkNodes["rk-meta-changes"].hidden, false);
  assert.equal(rkNodes["rk-meta-changes-badge"].textContent, "4 cambios");
  assert.match(rkNodes["rk-meta-changes-body"].innerHTML, /data-testid="meta-changes-list"/);
  assert.match(rkNodes["rk-meta-changes-body"].innerHTML, /Azumarill/);
  assert.match(rkNodes["rk-meta-changes-body"].innerHTML, /Psicocorte/);

  vm.runInContext(`ACTIVE_RANKING_LEAGUE="ultra"; grid();`, ctx1, { filename: "rk-meta-2.js" });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rkNodes["rk-meta-changes"].hidden, false);
  assert.equal(rkNodes["rk-meta-changes-badge"].textContent, "Sin cambios");
  assert.match(rkNodes["rk-meta-changes-body"].innerHTML, /data-testid="meta-changes-empty"/);

  // 2. Fallo de red no bloquea la tabla principal
  rkNodes["rk-meta-changes"].hidden = true;
  rkNodes.grid.innerHTML = "";
  const ctxErr = vm.createContext(makeSandbox(async () => { throw new Error("Network down"); }));
  vm.runInContext(`${rkSrc}\nACTIVE_RANKING_LEAGUE="super"; grid();`, ctxErr, { filename: "rk-meta-err.js" });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rkNodes["rk-meta-changes"].hidden, true);
  assert.match(rkNodes.grid.innerHTML, /Azumarill/, "La tabla principal debe seguir renderizándose tras fallo de red");
});

test("Analizador de Equipos: Equipos destacados carga trío y aplica movimientos exactos del JSON", async () => {
  const teamSrc = fs.readFileSync(TEAM_JS_PATH, "utf8");
  const featuredData = JSON.parse(fs.readFileSync(path.join(ROOT, "config", "equipos_destacados.json"), "utf8"));
  function makeMockNode(tag = "div") {
    return {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: "",
      hidden: false,
      disabled: false,
      checked: false,
      open: false,
      value: "",
      style: {},
      dataset: {},
      attributes: {},
      children: [],
      onclick: null,
      setAttribute(k, v) {
        this.attributes[k] = String(v);
        if (k === "data-testid") this.testid = String(v);
      },
      getAttribute(k) { return this.attributes[k] || null; },
      appendChild(ch) { if (ch) this.children.push(ch); return ch; },
      replaceChildren(...nodes) { this.children = nodes.filter(Boolean); },
      findByTestId(id) {
        if (this.testid === id || this.attributes["data-testid"] === id) return this;
        for (const ch of this.children) {
          if (ch && typeof ch.findByTestId === "function") {
            const found = ch.findByTestId(id);
            if (found) return found;
          }
        }
        return null;
      },
    };
  }
  const eqNodes = {
    tleague: { value: "super", innerHTML: "" },
    t0: { value: "", setAttribute() {} }, t1: { value: "", setAttribute() {} }, t2: { value: "", setAttribute() {} },
    tl0: { hidden: true }, tl1: { hidden: true }, tl2: { hidden: true },
    "eq-featured-mount": makeMockNode("div"),
    res: { innerHTML: "", scrollTop: 0, querySelectorAll: () => [] },
  };
  eqNodes["eq-featured-mount"].hidden = true;

  // En DATA.super ponemos movimientos por defecto DISTINTOS a los del equipo destacado para verificar que no se sobrescriben
  const mockSuper = [
    { i: "altaria", n: "Altaria", t: ["dragon", "flying"], f: { n: "Picotazo", t: "flying", g: 5, u: 2 }, m: [{ n: "Brillo Mágico", t: "fairy", e: 70 }, { n: "Pulso Dragón", t: "dragon", e: 60 }], sc: { general: 88, inicios: 87, cambios: 85, cerradores: 84 }, l: 29, c: 10000 },
    { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Golpe Roca", t: "fighting", g: 7, u: 3 }, m: [{ n: "Hidrobomba", t: "water", e: 75 }, { n: "Carantoña", t: "fairy", e: 60 }], sc: { general: 92, inicios: 90, cambios: 91, cerradores: 89 }, l: 45, c: 10000 },
    { i: "stunfisk_galarian", n: "Stunfisk de Galar", t: ["ground", "steel"], f: { n: "Garra Metal", t: "steel", g: 7, u: 2 }, m: [{ n: "Foco Resplandor", t: "steel", e: 70 }, { n: "Agua Lodosa", t: "ground", e: 35 }], sc: { general: 91, inicios: 88, cambios: 90, cerradores: 92 }, l: 27, c: 75000 },
  ];
  const mockMoves = {
    DRAGON_BREATH: { n: "Dragoaliento", t: "dragon", p: 4, g: 3, u: 1 },
    SKY_ATTACK: { n: "Ataque Aéreo", t: "flying", p: 75, e: 50 },
    MOONBLAST: { n: "Fuerza Lunar", t: "fairy", p: 110, e: 60 },
    BUBBLE: { n: "Burbuja", t: "water", p: 7, g: 11, u: 3 },
    ICE_BEAM: { n: "Rayo Hielo", t: "ice", p: 90, e: 55 },
    PLAY_ROUGH: { n: "Carantoña", t: "fairy", p: 90, e: 60 },
    MUD_SHOT: { n: "Disparo Lodo", t: "ground", p: 3, g: 9, u: 2 },
    ROCK_SLIDE: { n: "Avalancha", t: "rock", p: 65, e: 45 },
    EARTHQUAKE: { n: "Terremoto", t: "ground", p: 110, e: 65 },
  };
  const eqSandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, Promise,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    location: { href: "https://vivrego.test/analizador-equipos/", pathname: "/analizador-equipos/", search: "", hash: "" },
    history: { replaceState() {}, pushState() {} },
    $: (id) => eqNodes[id] || null,
    document: {
      getElementById: (id) => eqNodes[id] || null,
      createElement: (tag) => makeMockNode(tag),
      createTextNode: (txt) => ({ textContent: String(txt) }),
      querySelectorAll: () => [],
      querySelector: () => null,
    },
    fetchJson: async (rel) => (rel === "data/equipos_destacados.json" ? featuredData : []),
    TN: { dragon: "Dragón", flying: "Volador", water: "Agua", fairy: "Hada", ground: "Tierra", steel: "Acero", ice: "Hielo", rock: "Roca", fighting: "Lucha" },
    TC: {},
    TY: ["dragon", "flying", "water", "fairy", "ground", "steel", "ice", "rock", "fighting"],
    mx: () => 1,
    LEAGUES: { super: { cpLimit: 1500, label: "Liga Super" }, catch: { cpLimit: 1500, label: "Copa Catch" } },
    DATA: { super: mockSuper, catch: mockSuper },
    DEX: [
      ["altaria", "Altaria", 141, 201, 181, [["DRAGON_BREATH"], ["SKY_ATTACK", "MOONBLAST"]], ["dragon", "flying"]],
      ["azumarill", "Azumarill", 112, 152, 225, [["BUBBLE"], ["ICE_BEAM", "PLAY_ROUGH"]], ["water", "fairy"]],
      ["stunfisk_galarian", "Stunfisk de Galar", 144, 171, 240, [["MUD_SHOT"], ["ROCK_SLIDE", "EARTHQUAKE"]], ["ground", "steel"]],
    ],
    DEX_STATE: "ready",
    LEAGUE_STATE: { super: "ready", catch: "ready" },
    META_TEAMS: {},
    MOVES_META: mockMoves,
    ensureDex: () => Promise.resolve(),
    ensureLeague: () => Promise.resolve(),
    resolveSiteHref: (h) => h,
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    tagsHtml: () => "",
    isDoubleWeak: () => false,
  };
  const eqCtx = vm.createContext(eqSandbox);
  vm.runInContext(`${teamSrc}\nteam();`, eqCtx, { filename: "team-featured.js" });
  await new Promise((r) => setTimeout(r, 15));

  const mount = eqNodes["eq-featured-mount"];
  assert.equal(mount.hidden, false);
  const card = mount.findByTestId("featured-team-card");
  assert.ok(card, "Debe renderizar tarjeta con data-testid='featured-team-card'");
  assert.ok(card.findByTestId("featured-team-title"));
  assert.ok(card.findByTestId("featured-team-desc"));
  assert.ok(card.findByTestId("featured-team-members"));
  assert.ok(card.findByTestId("featured-team-cost"));
  const loadBtn = card.findByTestId("featured-team-load-btn");
  assert.ok(loadBtn && typeof loadBtn.onclick === "function");

  // Cargar equipo destacado y verificar que aplica los movimientos exactos del JSON
  loadBtn.onclick();
  const state1 = JSON.parse(vm.runInContext("JSON.stringify({TEAM_SEL, TEAM_MOVE_OVERRIDES})", eqCtx));
  assert.deepEqual(state1.TEAM_SEL, [0, 1, 2]);
  assert.equal(eqNodes.t0.value, "Altaria");
  assert.equal(eqNodes.t1.value, "Azumarill");
  assert.equal(eqNodes.t2.value, "Stunfisk de Galar");
  assert.equal(state1.TEAM_MOVE_OVERRIDES[0].f, "Dragoaliento");
  assert.equal(state1.TEAM_MOVE_OVERRIDES[0].c0, "Ataque Aéreo");
  assert.equal(state1.TEAM_MOVE_OVERRIDES[0].c1, "Fuerza Lunar");
  assert.match(eqNodes.res.innerHTML, /Dragoaliento/);
  assert.match(eqNodes.res.innerHTML, /Rayo Hielo/);
  assert.match(eqNodes.res.innerHTML, /Avalancha/);

  // En una copa sin equipos destacados, se oculta el contenedor sin alterar TEAM_SEL
  eqNodes.tleague.value = "catch";
  vm.runInContext(`team();`, eqCtx, { filename: "team-featured-cup.js" });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(mount.hidden, true);
  const state2 = JSON.parse(vm.runInContext("JSON.stringify({TEAM_SEL})", eqCtx));
  assert.deepEqual(state2.TEAM_SEL, [0, 1, 2]);
});

test("Boot cache: pruneStorage() conserva datos cacheados con CACHE_PREFIX (BUILD_HASH !== DATA_TS) sin re-fetch", async () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "01-boot-core.js"), "utf8");
  const store = new Map();
  const buildHash = "abc12345";
  const dexSample = [["azumarill", "Azumarill", 112, 152, 225, [[], []], ["water", "fairy"], "Azumarill", 1]];
  const superSample = [{ i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 92 }, l: 45, c: 50000 }];
  store.set(`vivrego:${buildHash}:data/dex.json`, JSON.stringify(dexSample));
  store.set(`vivrego:${buildHash}:data/liga_super.json`, JSON.stringify(superSample));
  store.set(`vivrego:oldhash99:data/dex.json`, JSON.stringify(dexSample));

  let fetchCalls = 0;
  const localStorageMock = {
    get length() { return store.size; },
    key(i) { return Array.from(store.keys())[i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, Promise,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    window: { __VIVREGO_BOOT__: { ts: "10/12/2026 23:00", buildHash, dataBase: "/", dexVer: "v1" }, location: { protocol: "https:" } },
    document: { documentElement: { dataset: {} }, getElementById: () => null },
    localStorage: localStorageMock,
    fetch: async () => { fetchCalls++; throw new Error("No debe invocar fetch en acierto de caché"); },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(bootSrc, ctx, { filename: "boot-cache.js" });

  // pruneStorage() corrió al cargar boot-core.js: debe conservar el hash actual y purgar el viejo
  assert.equal(store.has(`vivrego:${buildHash}:data/dex.json`), true);
  assert.equal(store.has(`vivrego:${buildHash}:data/liga_super.json`), true);
  assert.equal(store.has(`vivrego:oldhash99:data/dex.json`), false);

  const dexRes = await vm.runInContext(`fetchJson("data/dex.json")`, ctx);
  const superRes = await vm.runInContext(`fetchJson("data/liga_super.json")`, ctx);
  assert.equal(fetchCalls, 0);
  assert.equal(dexRes[0][0], "azumarill");
  assert.equal(superRes[0].i, "azumarill");
});

test("Rankings: rotación con copa inexistente o lista vacía aplica respaldo seguro a 'super'", () => {
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "02-rankings.js"), "utf8");
  const rfmt = { value: "copa_inexistente", innerHTML: "", options: [{ value: "super" }] };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, parseInt, parseFloat, isNaN,
    __BOOT__: {
      rankingLimit: 200,
      rotacionCopas: [
        { inicio: "2026-12-08T13:00:00-08:00", fin: "2026-12-15T13:00:00-08:00", copas: ["copa_inexistente"] },
        { inicio: "2026-12-08T13:00:00-08:00", fin: "2026-12-15T13:00:00-08:00", copas: [] },
      ],
      copasActivas: [],
    },
    EXTRA_LEAGUES: {},
    PVPOKE_META: {},
    DATA_TS: "10/12/2026 23:00",
    DATA: {},
    LEAGUE_STATE: {},
    $: (id) => (id === "rfmt" ? rfmt : null),
    esc: (s) => String(s ?? ""),
    norm: (s) => String(s ?? "").toLowerCase(),
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(rkSrc, ctx, { filename: "rk-safe-fallback.js" });
  const activeSet = vm.runInContext(`getActiveCupsSet(Date.parse("2026-12-10T12:00:00-08:00"))`, ctx);
  assert.equal(activeSet.size, 0);
  assert.equal(vm.runInContext(`resolveSafeLeagueKey("copa_inexistente")`, ctx), "super");
  vm.runInContext(`syncRankingSelector("copa_inexistente")`, ctx);
  assert.equal(rfmt.value, "super");
});

test("Analizador de Equipos: distingue Simulación PvPoke vs Estimación heurística y muestra nota de alcance", () => {
  const teamSrc = fs.readFileSync(TEAM_JS_PATH, "utf8");
  function makeMockNode(tag = "div") {
    return {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: "",
      hidden: false,
      open: false,
      value: "",
      style: {},
      dataset: {},
      attributes: {},
      children: [],
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] || null; },
      appendChild(ch) { if (ch) this.children.push(ch); return ch; },
      replaceChildren(...nodes) { this.children = nodes.filter(Boolean); },
      findAllByTestId(id, out = []) {
        if (this.attributes["data-testid"] === id) out.push(this);
        for (const ch of this.children) {
          if (ch && typeof ch.findAllByTestId === "function") ch.findAllByTestId(id, out);
        }
        return out;
      },
    };
  }
  const resNode = {
    _html: "",
    scrollTop: 0,
    set innerHTML(v) { this._html = v; },
    get innerHTML() { return this._html; },
    querySelectorAll: () => [],
  };
  const threatsMount = makeMockNode("div");
  const eqNodes = {
    tleague: { value: "super", innerHTML: "" },
    t0: { value: "" }, t1: { value: "" }, t2: { value: "" },
    "team-threats-mount": threatsMount,
    res: resNode,
  };
  const mockSuper = [
    { i: "altaria", n: "Altaria", t: ["dragon", "flying"], f: { n: "Dragoaliento", t: "dragon", g: 3, u: 1 }, m: [{ n: "Ataque Aéreo", t: "flying", e: 50 }], sc: { general: 88, inicios: 87, cambios: 85, cerradores: 84 }, l: 29, c: 10000, mu: { azumarill_pvp: 620 } },
    { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }], sc: { general: 92, inicios: 90, cambios: 91, cerradores: 89 }, l: 45, c: 10000, mu: { azumarill_pvp: 380 } },
    { i: "stunfisk_galarian", n: "Stunfisk de Galar", t: ["ground", "steel"], f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 }, m: [{ n: "Avalancha", t: "rock", e: 45 }], sc: { general: 91, inicios: 88, cambios: 90, cerradores: 92 }, l: 27, c: 75000, mu: { azumarill_pvp: 410 } },
    // Amenaza con datos reales PvPoke (mu presente en los 3)
    { i: "azumarill_pvp", n: "Amenaza PvPoke", t: ["ice"], f: { n: "Rayo Hielo", t: "ice", g: 5, u: 2 }, m: [{ n: "Ventisca", t: "ice", e: 75 }], sc: { general: 95 }, l: 40, c: 50000 },
    // Amenaza SIN datos PvPoke -> debe etiquetarse como Estimación heurística
    { i: "amenaza_heur", n: "Amenaza Heurística", t: ["ice"], f: { n: "Vaho Gélido", t: "ice", g: 5, u: 2 }, m: [{ n: "Alud", t: "ice", e: 45 }], sc: { general: 90 }, l: 40, c: 50000 },
  ];
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp,
    parseInt, parseFloat, isNaN, encodeURIComponent, decodeURIComponent,
    location: { href: "https://vivrego.test/analizador-equipos/", pathname: "/analizador-equipos/", search: "", hash: "" },
    history: { replaceState() {}, pushState() {} },
    $: (id) => eqNodes[id] || null,
    document: {
      getElementById: (id) => eqNodes[id] || null,
      createElement: (tag) => makeMockNode(tag),
      createTextNode: (txt) => ({ textContent: String(txt) }),
      querySelectorAll: () => [],
    },
    TN: { dragon: "Dragón", flying: "Volador", water: "Agua", fairy: "Hada", ground: "Tierra", steel: "Acero", ice: "Hielo", rock: "Roca" },
    TC: {},
    TY: ["dragon", "flying", "water", "fairy", "ground", "steel", "ice", "rock"],
    mx: (a, d) => (a === "ice" && (d.includes("dragon") || d.includes("flying") || d.includes("ground")) ? 1.6 : 1),
    LEAGUES: { super: { cpLimit: 1500, label: "Liga Super" } },
    DATA: { super: mockSuper },
    DEX: [],
    DEX_STATE: "ready",
    LEAGUE_STATE: { super: "ready" },
    META_TEAMS: {},
    MOVES_META: {},
    ensureDex: () => Promise.resolve(),
    ensureLeague: () => Promise.resolve(),
    resolveSiteHref: (h) => h,
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => String(v ?? "–"),
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    tpill: (t) => `<span>${t}</span>`,
    tagsHtml: () => "",
    isDoubleWeak: () => false,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${teamSrc}\nTEAM_SEL = [0, 1, 2];\nteam();`, ctx, { filename: "team-transparency.js" });

  const scopeNotes = threatsMount.findAllByTestId("team-scope-note");
  assert.equal(scopeNotes.length, 1);
  assert.match(scopeNotes[0].textContent, /Top 30/);
  assert.match(scopeNotes[0].textContent, /Top 100/);

  const items = threatsMount.findAllByTestId("threat-item");
  const pvpItem = items.find((n) => n.attributes["data-source"] === "pvpoke");
  const heurItem = items.find((n) => n.attributes["data-source"] === "heuristica");
  assert.ok(pvpItem, "Debe marcar amenaza con datos PvPoke como data-source='pvpoke'");
  assert.ok(heurItem, "Debe marcar amenaza sin datos PvPoke como data-source='heuristica'");
  assert.equal(pvpItem.findAllByTestId("threat-source-badge")[0].textContent, "Simulación PvPoke");
  assert.equal(heurItem.findAllByTestId("threat-source-badge")[0].textContent, "Estimación heurística");
});

test("Buscador global: lazy loading sin fetch al inicio y navegación al enfocar/escribir", async () => {
  const routerSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "07-router-init.js"), "utf8");
  const startIdx = routerSrc.indexOf("/* BUSCADOR GLOBAL BAJO DEMANDA */");
  const endIdx = routerSrc.indexOf("initGlobalSearch();", startIdx);
  assert.ok(startIdx >= 0 && endIdx > startIdx, "Debe existir el bloque del buscador global");
  const gsSrc = routerSrc.slice(startIdx, endIdx + "initGlobalSearch();".length);

  let dexCalls = 0, movesCalls = 0, navigatedTo = "";
  const gsInput = {
    value: "",
    onfocus: null,
    oninput: null,
    onkeydown: null,
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    closest() { return null; },
  };
  const gsList = { hidden: true, innerHTML: "", onclick: null, querySelectorAll: () => [] };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, Promise,
    encodeURIComponent, decodeURIComponent,
    DEX_STATE: "idle",
    DEX: [],
    MOVES_META: {},
    LEAGUES: { super: { label: "Liga Super (1500 PC)", isCup: false } },
    $: (id) => (id === "global-search" ? gsInput : id === "global-search-list" ? gsList : null),
    document: { addEventListener() {} },
    window: { location: { assign(u) { navigatedTo = u; } } },
    norm: (s) => String(s ?? "").toLowerCase(),
    esc: (s) => String(s ?? ""),
    resolveSiteHref: (h) => h,
    ensureDex: async () => {
      dexCalls++;
      sandbox.DEX_STATE = "ready";
      sandbox.DEX = [["azumarill", "Azumarill", 112, 152, 225, [[], []], ["water", "fairy"], "Azumarill", 1]];
      return sandbox.DEX;
    },
    fetchJson: async (rel) => {
      if (rel === "data/moves_meta.json") {
        movesCalls++;
        return { HYDRO_CANNON: { n: "Hidrocañón", en: "Hydro Cannon" } };
      }
      return [];
    },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(gsSrc, ctx, { filename: "global-search-lazy.js" });

  // Al iniciar, cero peticiones fetch
  assert.equal(dexCalls, 0);
  assert.equal(movesCalls, 0);

  // Al enfocar y escribir, dispara carga diferida y filtra en tiempo real
  gsInput.onfocus();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(dexCalls, 1);
  assert.equal(movesCalls, 1);

  gsInput.value = "hydro";
  gsInput.oninput();
  assert.equal(gsList.hidden, false);
  assert.match(gsList.innerHTML, /Hidrocañón/);
  assert.match(gsList.innerHTML, /data-gs-idx="0"/);

  // Enter navega directamente a la ficha del movimiento
  gsInput.onkeydown({ key: "Enter", preventDefault() {} });
  assert.equal(navigatedTo, "/movimientos/hydro-cannon/");
});

test("Portada (#view-inicio): panel resumen muestra ligas activas, novedades del meta y próximos eventos", async () => {
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "02-rankings.js"), "utf8");
  const nodes = {
    "home-rankings": { innerHTML: "" },
    "home-summary": { hidden: false },
    "home-sum-leagues-body": { innerHTML: "" },
    "home-sum-meta-body": { innerHTML: "" },
    "home-sum-events-body": { innerHTML: "" },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, JSON, RegExp, Promise,
    __BOOT__: { rankingLimit: 200, rotacionCopas: [], copasActivas: [] },
    EXTRA_LEAGUES: {},
    PVPOKE_META: {},
    DATA_TS: "10/12/2026 23:40",
    DATA: { super: [{ i: "azumarill", n: "Azumarill" }] },
    EVENTS: [{ titulo: "Día de la Comunidad", inicio: "2026-12-15", fin: "2026-12-16" }],
    EVENTS_STATE: "ready",
    LEAGUE_STATE: { super: "ready" },
    $: (id) => nodes[id] || null,
    fetchJson: async () => ({
      formatos: {
        super: { entradas_top100: [{ speciesId: "azumarill", rank: 5 }], salidas_top100: [], cambios_rango_5: [], cambios_moveset: [] },
      },
    }),
    esc: (s) => String(s ?? ""),
    norm: (s) => String(s ?? "").toLowerCase(),
    safeNum: (v) => String(v ?? "–"),
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${rkSrc}\nrenderHomeRankings();`, ctx, { filename: "home-summary.js" });
  await new Promise((r) => setTimeout(r, 15));

  assert.match(nodes["home-sum-leagues-body"].innerHTML, /Liga Super/);
  assert.match(nodes["home-sum-meta-body"].innerHTML, /Azumarill/);
  assert.match(nodes["home-sum-events-body"].innerHTML, /Día de la Comunidad/);
});

test("Fichas de Pokémon: .pk-tchip con i aria-hidden bien formado y CSS con background (3.2)", () => {
  const pySrc = fs.readFileSync(path.join(ROOT, "scripts", "pokemon_view.py"), "utf8");
  const cssSrc = fs.readFileSync(path.join(ROOT, "scripts", "styles", "03-features.css"), "utf8");
  assert.equal(pySrc.includes("+gt+lt+/i+gt+"), false, "No debe haber etiquetas de cierre sin abrir en pokemon_view.py");
  const needle = String.fromCharCode(62, 60) + "i aria-hidden=" + String.fromCharCode(34) + "true" + String.fromCharCode(34) + String.fromCharCode(62, 60) + "/i" + String.fromCharCode(62);
  const matches = pySrc.split(needle).length - 1;
  assert.equal(matches, 5, "Las 5 construcciones de .pk-tchip deben abrir y cerrar i");
  assert.match(cssSrc, /\.pk-tchip i\{[^}]*background:var\(--tc,#888\)/);
  const pkSample = path.join(ROOT, "dist", "pokemon", "azumarill", "index.html");
  if (fs.existsSync(pkSample)) {
    const html = fs.readFileSync(pkSample, "utf8");
    assert.equal(html.includes("+gt+lt+/i+gt+"), false, "dist/pokemon/azumarill/index.html no debe tener cierres huerfanos");
    assert.equal(html.includes("pk-tchip"), true);
    assert.equal(html.includes(needle), true);
  }
});
