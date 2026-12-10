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
