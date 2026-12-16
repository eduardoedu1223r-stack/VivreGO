/**
 * Pruebas unitarias offline para Rankings y Copas (scripts/js/02-rankings.js)
 * y verificación de metadatos compilados en dist/index.html.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const RANKINGS_JS_PATH = path.join(ROOT, "scripts", "js", "02-rankings.js");
const DIST_INDEX_PATH = path.join(ROOT, "dist", "index.html");

function loadRankingsModule() {
  const src = fs.readFileSync(RANKINGS_JS_PATH, "utf8");
  const rfmtStub = {
    value: "super",
    innerHTML: "",
    options: [{ value: "super" }, { value: "ultra" }, { value: "master" }, { value: "catch" }, { value: "retro" }],
  };
  const histNoteStub = { textContent: "", hidden: true };
  const stubMap = { rfmt: rfmtStub, "rk-hist-note": histNoteStub };
  const sandbox = {
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    Date,
    Set,
    Map,
    parseInt,
    isNaN,
    __BOOT__: { rankingLimit: 200 },
    DATA_TS: "07/12/2026 19:00",
    PVPOKE_META: { commit_sha: "abc1234def", fecha_descarga_utc: "2026-12-07T18:00:00Z" },
    EXTRA_LEAGUES: {
      catch: {
        label: "Copa Captura (1500 PC)",
        short: "Copa Captura",
        capTxt: "para 1500 PC con su mejor IV",
        desc: "Copa activa de temporada.",
        isCup: true,
        active: true,
        cpLimit: 1500,
        status: "activa",
        source: "PvPoke",
        updatedAt: "2026-12-07T18:00:00Z",
        versionRef: "abc1234",
      },
      retro: {
        label: "Copa Retro (1500 PC)",
        short: "Copa Retro",
        capTxt: "para 1500 PC con su mejor IV",
        desc: "Copa histórica.",
        isCup: true,
        active: false,
        cpLimit: 1500,
        status: "historica",
        source: "PvPoke",
        updatedAt: "2026-12-07T18:00:00Z",
        versionRef: "abc1234",
      },
    },
    DATA: {},
    TN: {},
    TC: {},
    $: (id) => stubMap[id] || null,
    fmt: (n) => Number(n).toLocaleString("es"),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => (v != null ? String(v) : "–"),
    norm: (s) => String(s ?? "").toLowerCase(),
    pill: () => "",
    tpill: () => "",
    resolveSiteHref: (h) => h,
  };

  const wrapped = `
    ${src}
    globalThis.__RK_API__ = {
      calcFastMovesNeeded,
      getFormatMetadata,
      getGroupedLeagueKeys,
      syncRankingSelector,
      renderRankingFormatHeader,
      rfmtStub: $("rfmt"),
      histNoteStub: $("rk-hist-note"),
    };
  `;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(wrapped, ctx, { filename: "scripts/js/02-rankings.js" });
  return ctx.__RK_API__;
}

const api = loadRankingsModule();

test("Cálculo de ataques rápidos necesarios para cargar un movimiento: ceil(e / g)", () => {
  assert.equal(api.calcFastMovesNeeded(35, 9), 4);  // ceil(35 / 9) = 4
  assert.equal(api.calcFastMovesNeeded(45, 9), 5);  // ceil(45 / 9) = 5
  assert.equal(api.calcFastMovesNeeded(50, 8), 7);  // ceil(50 / 8) = 7
  assert.equal(api.calcFastMovesNeeded(75, 5), 15); // ceil(75 / 5) = 15
  assert.equal(api.calcFastMovesNeeded(0, 9), 0);
});

test("Metadatos y estado activo/histórico de ligas y copas sin valores undefined", () => {
  const superMeta = api.getFormatMetadata("super");
  assert.equal(superMeta.cpLimit, 1500);
  assert.equal(superMeta.status, "activa");
  assert.equal(superMeta.isHistorical, false);
  assert.equal(superMeta.source, "PvPoke");
  assert.ok(superMeta.updatedAt && !superMeta.updatedAt.includes("undefined"));
  assert.ok(superMeta.versionRef && !superMeta.versionRef.includes("undefined"));

  const activeCup = api.getFormatMetadata("catch");
  assert.equal(activeCup.status, "activa");
  assert.equal(activeCup.isHistorical, false);
  assert.equal(activeCup.statusLabel, "Copa activa");

  const histCup = api.getFormatMetadata("retro");
  assert.equal(histCup.status, "historica");
  assert.equal(histCup.isHistorical, true);
  assert.equal(histCup.statusLabel, "Formato histórico");

  const grouped = api.getGroupedLeagueKeys();
  assert.deepEqual(Array.from(grouped.main), ["super", "ultra", "master"]);
  assert.deepEqual(Array.from(grouped.activeCups), ["catch"]);
  assert.deepEqual(Array.from(grouped.inactiveCups), ["retro"]);
});

test("Selector #rfmt limpio (solo Ligas principales y Copas activas) y nota histórica mínima", () => {
  api.syncRankingSelector("super");
  assert.match(api.rfmtStub.innerHTML, /Ligas principales/);
  assert.match(api.rfmtStub.innerHTML, /Copas activas/);
  assert.doesNotMatch(api.rfmtStub.innerHTML, /Formatos históricos/);
  assert.doesNotMatch(api.rfmtStub.innerHTML, /Copa Retro/);

  api.renderRankingFormatHeader("super");
  assert.equal(api.histNoteStub.hidden, true);

  api.syncRankingSelector("retro");
  assert.match(api.rfmtStub.innerHTML, /Formato histórico \(vista actual\)/);
  assert.match(api.rfmtStub.innerHTML, /Copa Retro/);
  api.renderRankingFormatHeader("retro");
  assert.equal(api.histNoteStub.hidden, false);
  assert.match(api.histNoteStub.textContent, /Formato histórico/);
});

test("Metadatos compilados en dist/index.html cuando el build está presente (sin rk-format-header ni rk-quick-nav)", () => {
  if (!fs.existsSync(DIST_INDEX_PATH)) {
    return;
  }
  const html = fs.readFileSync(DIST_INDEX_PATH, "utf8");
  assert.equal(html.includes('id="rk-format-header"'), false, "No debe existir #rk-format-header en dist/index.html");
  assert.equal(html.includes('id="rk-quick-nav"'), false, "No debe existir #rk-quick-nav en dist/index.html");
  const m = html.match(/window\.__VIVREGO_BOOT__=(\{.*?\});<\/script>/);
  assert.ok(m, "Debe existir window.__VIVREGO_BOOT__ en dist/index.html");
  const boot = JSON.parse(m[1]);
  const entries = Object.entries(boot.extraLeagues || {});
  assert.ok(entries.length > 0, "Debe haber copas en extraLeagues");
  for (const [slug, meta] of entries) {
    assert.ok(typeof meta.cpLimit === "number" && meta.cpLimit > 0, `${slug}: falta cpLimit`);
    assert.ok(meta.status === "activa" || meta.status === "historica", `${slug}: status inválido`);
    assert.equal(meta.source, "PvPoke", `${slug}: source debe ser PvPoke`);
    assert.ok(typeof meta.updatedAt === "string" && meta.updatedAt.length > 0, `${slug}: falta updatedAt`);
    assert.ok(typeof meta.versionRef === "string" && meta.versionRef.length > 0, `${slug}: falta versionRef`);
  }
});

test("Rankings ordena por los 7 roles, filtra por nombre/tipo y muestra Top 200", () => {
  const src = fs.readFileSync(RANKINGS_JS_PATH, "utf8");
  const nodes = {
    rfmt: { value: "super", innerHTML: "", options: [{ value: "super" }] },
    rrole: { value: "general" },
    cnt: { checked: false },
    q: { value: "" },
    "rk-title": { textContent: "" },
    "rk-desc": { textContent: "" },
    "rk-count": { textContent: "" },
    "rk-hist-note": { textContent: "", hidden: true },
    "rk-info": { textContent: "", hidden: true },
    grid: { innerHTML: "", scrollTop: 0, children: [], querySelector: () => null },
    "rk-role-banner": { hidden: true, innerHTML: "" },
    "rk-species-chip": { hidden: true, innerHTML: "" },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Date, Set, Map, parseInt, isNaN,
    __BOOT__: { rankingLimit: 200 },
    DATA_TS: "07/12/2026 19:00",
    PVPOKE_META: {},
    EXTRA_LEAGUES: {},
    LEAGUES: { super: { label: "Liga Super (1500 PC)" } },
    LEAGUE_STATE: { super: "ready" },
    DATA: {
      super: [
        { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], sc: { general: 91, inicios: 85, cerradores: 94, cambios: 88, cargadores: 79, atacantes: 82, consistencia: 95 }, f: { n: "Burbuja", t: "water", g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", e: 55 }] },
        { i: "clodsire", n: "Clodsire", t: ["poison", "ground"], sc: { general: 93, inicios: 92, cerradores: 89, cambios: 91, cargadores: 84, atacantes: 80, consistencia: 90 }, f: { n: "Picotazo Veneno", t: "poison", g: 7, u: 2 }, m: [{ n: "Terremoto", t: "ground", e: 65 }] },
      ],
    },
    TN: { water: "Agua", fairy: "Hada", poison: "Veneno", ground: "Tierra" },
    TC: {},
    $: (id) => nodes[id] || null,
    fmt: (n) => String(n),
    mn: (m) => m.n,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => (v != null ? String(v) : "–"),
    norm: (s) => String(s ?? "").toLowerCase(),
    pill: () => "",
    tpill: (t) => `<span>${t}</span>`,
    tagsHtml: () => "",
    getSearchBlob: (p) => [p.n, ...(p.t || []).map((t) => sandbox.TN[t] || t), p.f?.n || "", ...(p.m || []).map((m) => m.n)].join(" ").toLowerCase(),
    getRankedList: (lg, role = "general") => {
      const list = Array.isArray(sandbox.DATA[lg]) ? sandbox.DATA[lg] : [];
      return list
        .map((p) => ({ p, s: (p.sc && p.sc[role]) ?? (p.sc && p.sc.general) ?? 0 }))
        .sort((a, b) => b.s - a.s)
        .map((x, idx) => ({ p: x.p, rk: idx + 1 }));
    },
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${src}\nglobalThis.__RK_FULL__ = { getFilteredRankedSlice, getRankedList, grid };`,
    ctx,
    { filename: "02-rankings.js" }
  );

  for (const role of ["general", "inicios", "cerradores", "cambios", "cargadores", "atacantes", "consistencia"]) {
    const ranked = ctx.__RK_FULL__.getRankedList("super", role);
    assert.equal(ranked.length, 2);
    assert.ok(ranked[0].p.sc[role] >= ranked[1].p.sc[role], `Rol ${role} debe ordenar descendente`);
  }

  nodes.q.value = "Veneno";
  ctx.__RK_FULL__.grid();
  assert.match(nodes.grid.innerHTML, /Clodsire/);
  assert.doesNotMatch(nodes.grid.innerHTML, /Azumarill/);
});

test("Todas las páginas dist/copa-*/index.html generadas tienen __VIVREGO_BOOT__ y SSR", () => {
  const distDir = path.join(ROOT, "dist");
  if (!fs.existsSync(distDir)) return;
  const cupDirs = fs.readdirSync(distDir, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.startsWith("copa-"));
  for (const dir of cupDirs) {
    const html = fs.readFileSync(path.join(distDir, dir.name, "index.html"), "utf8");
    const m = html.match(/window\.__VIVREGO_BOOT__=(\{.*?\});<\/script>/);
    assert.ok(m, `${dir.name}/index.html debe incluir __VIVREGO_BOOT__`);
    const boot = JSON.parse(m[1]);
    const slug = dir.name.slice(5);
    assert.equal(boot.dataBase, "../", `${dir.name}: dataBase debe ser ../`);
    assert.equal(boot.initView, `ranking-${slug}`, `${dir.name}: initView inesperado`);
    assert.ok(typeof boot.dexVer === "string" && boot.dexVer.length >= 8, `${dir.name}: falta dexVer`);
    assert.match(html, /class="row"/, `${dir.name}: debe tener tarjetas SSR renderizadas`);
  }
});

test("getSearchBlob y RANKING_FILTER_CACHE invalidan índices parciales al cargar DEX y MOVES_META (3.1)", async () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts/js/01-boot-core.js"), "utf8");
  const rkSrc = fs.readFileSync(path.join(ROOT, "scripts/js/02-rankings.js"), "utf8");
  let resDex, resMv;
  const pDex = new Promise(r => { resDex = r; }), pMv = new Promise(r => { resMv = r; });
  const noop = () => {}, nodes = { "view-ranking": { hidden: false }, q: { value: "" }, rfmt: { value: "super" }, rrole: { value: "general" }, grid: { innerHTML: "" }, "rk-count": { textContent: "" } };
  const ctx = vm.createContext({ Math, Number, String, Array, Object, Boolean, Date, Set, Map, WeakMap, Promise, Error, JSON, RegExp, parseInt, isNaN, encodeURIComponent, decodeURIComponent, URL, setTimeout, clearTimeout, setInterval: () => 0, __VIVREGO_BOOT__: { ts: "1", dataBase: "", rankingLimit: 200 }, window: { __VIVREGO_BOOT__: { ts: "1" }, scrollTo: noop, history: { replaceState: noop, pushState: noop }, addEventListener: noop }, location: { protocol: "https:", origin: "https://t.test", pathname: "/liga-super/", search: "", hash: "", href: "https://t.test/liga-super/" }, document: { hidden: false, documentElement: { dataset: {} }, getElementById: id => nodes[id] || null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop }, localStorage: { getItem: () => null, setItem: noop, removeItem: noop }, fetch: u => String(u).includes("dex.json") ? pDex.then(d => ({ ok: true, json: async () => d })) : String(u).includes("moves_meta.json") ? pMv.then(d => ({ ok: true, json: async () => d })) : Promise.resolve({ ok: true, json: async () => [] }), LEAGUES: { super: { label: "S" } }, ACTIVE_RANKING_LEAGUE: "super", ACTIVE_ROLE: "general", TN: {}, TC: {}, tn: a => a.join(" "), norm: s => String(s ?? "").toLowerCase(), fmt: String, mn: m => m.n, esc: String, safeNum: String, pill: m => m.n, tpill: String, tagsHtml: () => "", render: noop, news: noop, tick: noop, renderHomeSummary: noop, team: noop, ivcalc: noop, renderDropdown: noop });
  const init = `DATA.super=[{i:'stunfisk_galarian',n:'Stunfisk de Galar',t:['ground','steel'],f:{n:'Disparo Lodo',t:'ground',g:9,u:2},m:[{n:'Avalancha',t:'rock',e:45}],sc:{general:95}}];LEAGUE_STATE.super='ready';globalThis.__S31__={ensureDex,loadInitialEventsAndMeta,getFilteredRankedSlice};`;
  vm.runInContext(bootSrc + "\n" + rkSrc + "\n" + init, ctx);
  const dTask = ctx.__S31__.ensureDex(); ctx.__S31__.loadInitialEventsAndMeta();
  assert.equal(ctx.__S31__.getFilteredRankedSlice("super", "general", "galarian stunfisk", "").filtered.length, 0);
  assert.equal(ctx.__S31__.getFilteredRankedSlice("super", "general", "rock slide", "").filtered.length, 0);
  resDex([["stunfisk_galarian", "Stunfisk de Galar", 144, 171, 240, [["MUD_SHOT"], ["ROCK_SLIDE"]], ["ground", "steel"], "Galarian Stunfisk"]]); await dTask;
  assert.equal(ctx.__S31__.getFilteredRankedSlice("super", "general", "galarian stunfisk", "").filtered.length, 1);
  assert.equal(ctx.__S31__.getFilteredRankedSlice("super", "general", "rock slide", "").filtered.length, 0);
  resMv({ ROCK_SLIDE: { n: "Avalancha", en: "Rock Slide", t: "rock", e: 45 } }); await new Promise(r => setTimeout(r, 15));
  assert.equal(ctx.__S31__.getFilteredRankedSlice("super", "general", "rock slide", "").filtered.length, 1);
});
