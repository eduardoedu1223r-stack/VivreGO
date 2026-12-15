/**
 * Pruebas unitarias offline para el Analizador de Equipos (scripts/js/03-team-analyzer.js).
 * Verifica debilidades compartidas en un trío, cobertura ofensiva/defensiva
 * y comportamiento seguro sin excepciones ante equipos incompletos (0, 1 o 2 Pokémon).
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const TEAM_JS_PATH = path.join(ROOT, "scripts", "js", "03-team-analyzer.js");

function createTeamHarness() {
  const src = fs.readFileSync(TEAM_JS_PATH, "utf8");
  const TY = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
    "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
  ];
  const TN = {
    normal: "Normal", fire: "Fuego", water: "Agua", electric: "Eléctrico",
    grass: "Planta", ice: "Hielo", fighting: "Lucha", poison: "Veneno",
    ground: "Tierra", flying: "Volador", psychic: "Psíquico", bug: "Bicho",
    rock: "Roca", ghost: "Fantasma", dragon: "Dragón", dark: "Siniestro",
    steel: "Acero", fairy: "Hada",
  };
  const CH = Object.fromEntries(
    Object.entries({
      normal: "|rock steel|ghost",
      fire: "grass ice bug steel|fire water rock dragon|",
      water: "fire ground rock|water grass dragon|",
      electric: "water flying|electric grass dragon|ground",
      grass: "water ground rock|fire grass poison flying bug dragon steel|",
      ice: "grass ground flying dragon|fire water ice steel|",
      fighting: "normal ice rock dark steel|poison flying psychic bug fairy|ghost",
      poison: "grass fairy|poison ground rock ghost|steel",
      ground: "fire electric poison rock steel|grass bug|flying",
      flying: "grass fighting bug|electric rock steel|",
      psychic: "fighting poison|psychic steel|dark",
      bug: "grass psychic dark|fire fighting poison flying ghost steel fairy|",
      rock: "fire ice flying bug|fighting ground steel|",
      ghost: "psychic ghost|dark|normal",
      dragon: "dragon|steel|fairy",
      dark: "psychic ghost|fighting dark fairy|",
      steel: "ice rock fairy|fire water electric steel|",
      fairy: "fighting dragon dark|fire poison steel|",
    }).map(([k, v]) => [k, v.split("|").map((x) => x.split(" ").filter(Boolean))])
  );

  const superData = [
    {
      i: "swampert",
      n: "Swampert",
      t: ["water", "ground"],
      f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 },
      m: [
        { n: "Hidrocañón", t: "water", e: 40 },
        { n: "Terremoto", t: "ground", e: 65 },
      ],
      sc: { general: 91, inicios: 88, cambios: 86, cerradores: 92 },
      l: 19,
      c: 10000,
    },
    {
      i: "whiscash",
      n: "Whiscash",
      t: ["water", "ground"],
      f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 },
      m: [
        { n: "Bomba Fango", t: "ground", e: 40 },
        { n: "Escaldar", t: "water", e: 50 },
      ],
      sc: { general: 87, inicios: 84, cambios: 85, cerradores: 86 },
      l: 28,
      c: 10000,
    },
    {
      i: "skarmory",
      n: "Skarmory",
      t: ["steel", "flying"],
      f: { n: "Ala de Acero", t: "steel", g: 7, u: 2 },
      m: [
        { n: "Ataque Aéreo", t: "flying", e: 50 },
        { n: "Pájaro Osado", t: "flying", e: 55 },
      ],
      sc: { general: 90, inicios: 89, cambios: 85, cerradores: 91 },
      l: 27.5,
      c: 75000,
    },
  ];

  const nodes = {
    res: { innerHTML: "", querySelector: () => null },
    tleague: { value: "super", innerHTML: "", options: [{ value: "super" }] },
    "view-equipo": { hidden: false },
    "team-threats-mount": { replaceChildren() {} },
  };

  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Set, Map, JSON,
    TY, TN, TC: {}, LEAGUES: { super: { label: "Liga Súper" }, ultra: { label: "Liga Ultra" }, master: { label: "Liga Master" } }, ACTIVE_RANKING_LEAGUE: "super", TYPES_LEAGUE: "super", SEL_ID: null, EVENT_TYPE_FILTER: "all", EVENT_CAT_FILTER: "all", CH,
    DOUBLE_WEAK_MIN: 2.55,
    DOUBLE_WEAK_LABEL: "×2,56",
    isDoubleWeak: (v) => v >= 2.55,
    mx: (a, d) =>
      d.reduce(
        (m, x) =>
          CH[a][0].includes(x) ? m * 1.6 : CH[a][1].includes(x) ? m * 0.625 : CH[a][2].includes(x) ? m * 0.390625 : m,
        1
      ),
    fmt: (n) => String(n),
    fmtMx: (v) => [String(v), v > 1 ? "wk" : "res"],
    esc: (s) => String(s ?? ""),
    tn: (a) => a.map((t) => TN[t] || t).join(" / "),
    tagsHtml: () => "",
    tpill: (t) => `<span>${TN[t] || t}</span>`,
    pill: (m) => `<span>${m ? m.n : ""}</span>`,
    domEl: (tag, props = {}, ...children) => ({ tag, props, children }),
    document: {
      createElement: (tag) => ({
        tagName: tag,
        className: "",
        style: {},
        dataset: {},
        children: [],
        setAttribute() {},
        appendChild(c) { this.children.push(c); return c; },
      }),
      createTextNode: (t) => ({ textContent: String(t) }),
    },
    $: (id) => nodes[id] || null,
    DEX: [],
    MOVES_META: { WATER_GUN_FAST: { n: "Pistola Agua", t: "water", g: 3, u: 1 } },
    DEX_STATE: "ready",
    DATA: { super: superData },
    LEAGUES: { super: { label: "Liga Super (1500 PC)" } },
    LEAGUE_STATE: { super: "ready" },
    META_TEAMS: { super: [] },
    TEAM_SEL: [null, null, null],
    location: { href: "https://vivrego.test/#equipo" },
  };

  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${src}\nglobalThis.__TEAM_API__ = { team, setTeamSel: (s) => { TEAM_SEL = s; }, setMoveOverrides: (ov) => { TEAM_MOVE_OVERRIDES = ov || {}; }, getTeamMonWithMoves, getMatchupRating, evaluate1v1Outcome, analyzeTeamThreats1v1 };`,
    ctx,
    { filename: "scripts/js/03-team-analyzer.js" }
  );
  return { api: ctx.__TEAM_API__, res: nodes.res };
}

test("Equipo de 3 Pokémon detecta debilidades compartidas/dobles y cobertura ofensiva/defensiva", () => {
  const { api, res } = createTeamHarness();
  api.setTeamSel([0, 1, 2]); // Swampert + Whiscash (×2,56 a Planta) + Skarmory
  api.team();

  assert.match(res.innerHTML, /Swampert \(×2,56 a Planta\)/);
  assert.match(res.innerHTML, /Whiscash \(×2,56 a Planta\)/);
  assert.match(res.innerHTML, /Debilidad(?:es)? compartida(?:s)?.*Planta/s);
  assert.match(res.innerHTML, /Resistencia(?:s)? compartida(?:s)?.*Veneno/s);
  assert.match(res.innerHTML, /Cobertura ofensiva diferenciada/);
  assert.match(res.innerHTML, /Ataques cargados.*(?:de 18 tipos|\/18)/);
});

test("Equipos incompletos (0, 1 o 2 Pokémon) se renderizan sin lanzar excepciones", () => {
  const { api, res } = createTeamHarness();

  api.setTeamSel([null, null, null]);
  assert.doesNotThrow(() => api.team());
  assert.match(res.innerHTML, /Elige hasta tres Pokémon distintos/);

  api.setTeamSel([0, null, null]);
  assert.doesNotThrow(() => api.team());
  assert.match(res.innerHTML, /Has seleccionado <strong>1 de 3<\/strong> Pokémon/);

  api.setTeamSel([0, 2, null]);
  assert.doesNotThrow(() => api.team());
  assert.match(res.innerHTML, /Has seleccionado <strong>2 de 3<\/strong> Pokémon/);
});

test("Cambiar movimientos invalida mu precalculado en ambos sentidos (1.1)", () => {
  const { api } = createTeamHarness();
  const swampert = {
    i: "swampert", n: "Swampert", t: ["water", "ground"],
    f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 },
    m: [{ n: "Hidrocañón", t: "water", e: 40 }, { n: "Terremoto", t: "ground", e: 65 }],
    mu: { venusaur: 320 }
  };
  const venusaur = {
    i: "venusaur", n: "Venusaur", t: ["grass", "poison"],
    f: { n: "Látigo Cepa", t: "grass", g: 8, u: 2 },
    m: [{ n: "Planta Feroz", t: "grass", e: 45 }],
    mu: { swampert: 680 }
  };
  assert.equal(api.getMatchupRating(swampert, venusaur), 320);
  api.setMoveOverrides({ 0: { f: "Pistola Agua" } });
  const modified = api.getTeamMonWithMoves(swampert, 0);
  assert.equal(modified._customMoves, true);
  assert.equal(api.getMatchupRating(modified, venusaur), null);
  assert.equal(api.getMatchupRating(venusaur, modified), null);
  const outcome = api.evaluate1v1Outcome(modified, venusaur);
  assert.equal(typeof outcome.rating, "number");
  assert.ok(outcome.rating >= 0 && outcome.rating <= 1000);
  assert.equal(outcome.source, "heuristica_custom");
  assert.equal(outcome.customMoves, true);
});

test("Simulación 1-1 por estadísticas y daño recalcula ganador y etiqueta estado mixto", () => {
  const { api } = createTeamHarness();
  const baseA = {
    i: "charizard", n: "Charizard", t: ["fire", "flying"],
    f: { n: "Giro Fuego", t: "fire", p: 13, g: 10, u: 3 },
    m: [{ n: "Anillo Ígneo", t: "fire", p: 110, e: 50 }],
    mu: { registeel: 720 }
  };
  const allyB = {
    i: "altaria", n: "Altaria", t: ["dragon", "flying"],
    f: { n: "Dragoaliento", t: "dragon", p: 4, g: 3, u: 1 },
    m: [{ n: "Ataque Aéreo", t: "flying", p: 75, e: 50 }],
    mu: { registeel: 430 }
  };
  const registeel = {
    i: "registeel", n: "Registeel", t: ["steel"],
    f: { n: "Fijar Blanco", t: "steel", p: 1, g: 5, u: 1 },
    m: [{ n: "Cañón Foco", t: "steel", p: 110, e: 70 }]
  };
  api.setMoveOverrides({ 0: { f: "Pistola Agua" } });
  const modA = api.getTeamMonWithMoves(baseA, 0);
  const allyC = { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", p: 7, g: 11, u: 3 }, m: [{ n: "Carantoña", t: "fairy", p: 90, e: 60 }], mu: { registeel: 390 } };
  const threats = api.analyzeTeamThreats1v1([modA, allyB, allyC], [registeel], "super");
  assert.equal(threats.length, 1);
  assert.equal(threats[0].isMixed, true);
  assert.equal(threats[0].usedPvpoke, true);
  assert.equal(threats[0].hasHeuristic, true);
});

test("analyzeTeamThreats1v1 no colisiona entre rankings de igual longitud y mismo #1 (1.2)", () => {
  const { api } = createTeamHarness();
  const team = [
    { i: "swampert", n: "Swampert", t: ["water", "ground"], f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 }, m: [{ n: "Hidrocañón", t: "water", e: 40 }] },
    { i: "whiscash", n: "Whiscash", t: ["water", "ground"], f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2 }, m: [{ n: "Bomba Fango", t: "ground", e: 40 }] },
    { i: "skarmory", n: "Skarmory", t: ["steel", "flying"], f: { n: "Ala de Acero", t: "steel", g: 7, u: 2 }, m: [{ n: "Ataque Aéreo", t: "flying", e: 50 }] }
  ];
  const firstSame = { i: "altaria", n: "Altaria", t: ["dragon", "flying"], f: { n: "Dragoaliento", t: "dragon", g: 3, u: 1 }, m: [{ n: "Ataque Aéreo", t: "flying", e: 50 }], mu: { swampert: 450, whiscash: 440, skarmory: 420 } };
  const rankingA = [firstSame, { i: "venusaur", n: "Venusaur", t: ["grass", "poison"], f: { n: "Látigo Cepa", t: "grass", g: 8, u: 2 }, m: [{ n: "Planta Feroz", t: "grass", e: 45 }], mu: { swampert: 750, whiscash: 760, skarmory: 350 } }];
  const rankingB = [firstSame, { i: "meganium", n: "Meganium", t: ["grass"], f: { n: "Látigo Cepa", t: "grass", g: 8, u: 2 }, m: [{ n: "Planta Feroz", t: "grass", e: 45 }], mu: { swampert: 770, whiscash: 780, skarmory: 360 } }];
  const resA = api.analyzeTeamThreats1v1(team, rankingA);
  const resB = api.analyzeTeamThreats1v1(team, rankingB);
  assert.equal(resA[0].p.i, "venusaur");
  assert.equal(resB[0].p.i, "meganium");
});

test("buildTeamShareUrl y applySharedTeamIds preservan y validan movimientos personalizados por slot (2.3)", () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "01-boot-core.js"), "utf8");
  const teamSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "03-team-analyzer.js"), "utf8");
  const routerSrc = fs.readFileSync(path.join(ROOT, "scripts", "js", "07-router-init.js"), "utf8");
  const nodes = { tleague: { value: "super", innerHTML: "", options: [{ value: "super" }] }, t0: { value: "", setAttribute: () => {} }, t1: { value: "", setAttribute: () => {} }, t2: { value: "", setAttribute: () => {} }, tl0: { innerHTML: "", hidden: true, querySelectorAll: () => [], addEventListener: () => {} }, tl1: { innerHTML: "", hidden: true, querySelectorAll: () => [] }, tl2: { innerHTML: "", hidden: true, querySelectorAll: () => [] }, res: { innerHTML: "", scrollTop: 0 } };
  const sandbox = { Math, Number, String, Array, Object, Boolean, Date, Set, Map, WeakMap, Promise, Error, JSON, RegExp, parseInt, isNaN, encodeURIComponent, decodeURIComponent, URL, __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 }, window: { __VIVREGO_BOOT__: { ts: "10/12/2026 00:00", dataBase: "", rankingLimit: 200 }, scrollTo() {}, history: { replaceState() {}, pushState() {} }, addEventListener: () => {} }, location: { protocol: "https:", origin: "https://vivrego.test", pathname: "/analizador-equipos/", search: "", hash: "", href: "https://vivrego.test/analizador-equipos/" }, document: { hidden: false, documentElement: { dataset: {} }, title: "", getElementById: (id) => nodes[id] || null, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: async () => ({ ok: true, json: async () => ({}) }), TN: { water: "Agua", ground: "Tierra", fairy: "Hada", steel: "Acero", flying: "Volador" }, TC: {}, tn: (a) => a.join(" / "), norm: (s) => String(s ?? "").toLowerCase(), fmt: (n) => String(n), mn: (m) => m.n, esc: (s) => String(s ?? ""), safeNum: (v) => String(v ?? "-"), pill: (m) => `<span>${m ? m.n : ""}</span>`, tpill: (t) => `<span>${t}</span>`, tagsHtml: () => "", resolveSiteHref: (h) => h, team: () => {}, grid: () => {}, renderHomeRankings: () => {}, initSelectors: () => {}, initTypeSelectors: () => {}, loadIvOptions: () => {}, initTypeChips: () => {}, initIvControls: () => {}, setInterval: () => 0, GO: () => {}, Master: () => {}, Movimiento: () => {}, Pokémon: () => {}, Súper: () => {}, Ultra: () => {}, VISTAS: () => {}, applySharedIvSpec: () => {}, buildIvShareUrl: () => {}, calcCp: () => {}, calcPowerUpCost: () => {}, closeDropdown: () => {}, closeIvSettingsModal: () => {}, closeRankingDropdown: () => {}, cpm: () => {}, downloadEventIcs: () => {}, ensureGlobalSearchData: () => Promise.resolve(), ensureOpenLeaguesForTypes: () => {}, equipo: () => {}, exacto: () => {}, exactos: () => {}, fmt: () => {}, grid: () => {}, highlightAc: () => {}, highlightIvLeagueCard: () => {}, highlightRankingAc: () => {}, initSelectors: () => {}, initTypeSelectors: () => {}, ivcalc: () => {}, league: () => {}, lv: () => {}, normalizeIvLeague: () => {}, openEventModal: () => {}, openIvSettingsModal: () => {}, render: () => {}, renderAllCupsDirectory: () => {}, renderDropdown: () => {}, renderHomeRankings: () => {}, renderRankingDropdown: () => {}, renderTypes: () => {}, requestAnimationFrame: () => {}, selectPokemon: () => {}, selectRankingAc: () => {}, syncCompareType2Options: () => {}, syncRankingSelector: () => {}, syncRoleDesc: () => {}, syncRoleOptions: () => {}, syncTeamSelector: () => {}, syncType2Options: () => {}, tn: () => {}, válido: () => {}, renderCupsDirectory: () => {}, tickEventsLoop: () => {}, startEventsLoop: () => {}, renderTypes: () => {}, render: () => {}, news: () => {}, tick: () => {}, ACTIVE_RANKING_LEAGUE: "super", TYPES_LEAGUE: "super", SEL_ID: null, EVENT_TYPE_FILTER: "all", EVENT_CAT_FILTER: "all", LEAGUES: { super: { label: "Liga Súper" }, ultra: { label: "Liga Ultra" }, master: { label: "Liga Master" } }, updateTeamClearButtons: () => {}, closeTeamDropdown: () => {} };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${bootSrc}\n${teamSrc}\n${routerSrc}\nDEX=[["swampert","Swampert",208,175,225,[["MUD_SHOT","WATER_GUN"],["HYDRO_CANNON","EARTHQUAKE","SLUDGE_WAVE"]],["water","ground"],"Swampert"],["azumarill","Azumarill",112,152,225,[["BUBBLE"],["ICE_BEAM","PLAY_ROUGH","HYDRO_PUMP"]],["water","fairy"],"Azumarill"],["skarmory","Skarmory",148,226,163,[["STEEL_WING","AIR_SLASH"],["SKY_ATTACK","BRAVE_BIRD"]],["steel","flying"],"Skarmory"]];MOVES_META={MUD_SHOT:{n:"Disparo Lodo",t:"ground",g:9,u:2},WATER_GUN:{n:"Pistola Agua",t:"water",g:3,u:1},HYDRO_CANNON:{n:"Hidrocañón",t:"water",e:40},EARTHQUAKE:{n:"Terremoto",t:"ground",e:65},SLUDGE_WAVE:{n:"Onda Tóxica",t:"poison",e:65},BUBBLE:{n:"Burbuja",t:"water",g:11,u:3},ICE_BEAM:{n:"Rayo Hielo",t:"ice",e:55},PLAY_ROUGH:{n:"Carantoña",t:"fairy",e:60},HYDRO_PUMP:{n:"Hidrobomba",t:"water",e:75},STEEL_WING:{n:"Ala de Acero",t:"steel",g:7,u:2},AIR_SLASH:{n:"Tajo Aéreo",t:"flying",g:9,u:3},SKY_ATTACK:{n:"Ataque Aéreo",t:"flying",e:50},BRAVE_BIRD:{n:"Pájaro Osado",t:"flying",e:55}};DATA.super=[{i:"swampert",n:"Swampert",t:["water","ground"],f:{n:"Disparo Lodo",t:"ground",g:9,u:2},m:[{n:"Hidrocañón",t:"water",e:40},{n:"Terremoto",t:"ground",e:65}],sc:{general:91}},{i:"azumarill",n:"Azumarill",t:["water","fairy"],f:{n:"Burbuja",t:"water",g:11,u:3},m:[{n:"Rayo Hielo",t:"ice",e:55},{n:"Carantoña",t:"fairy",e:60}],sc:{general:92}},{i:"skarmory",n:"Skarmory",t:["steel","flying"],f:{n:"Ala de Acero",t:"steel",g:7,u:2},m:[{n:"Ataque Aéreo",t:"flying",e:50},{n:"Pájaro Osado",t:"flying",e:55}],sc:{general:89}}];LEAGUE_STATE.super="ready";TEAM_SEL=[0,1,2];TEAM_MOVE_OVERRIDES=[{c1:"Onda Tóxica"},{c1:"Hidrobomba"},{f:"Tajo Aéreo"}];globalThis.__S__={buildTeamShareUrl,applySharedTeamIds,getTeamMonWithMoves,dataSuper:DATA.super};`, ctx, { filename: "share-moves-test" });
  const url = ctx.__S__.buildTeamShareUrl();
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get("team"), "swampert,azumarill,skarmory");
  assert.match(parsed.searchParams.get("moves"), /^v1:/);
  ctx.__S__.applySharedTeamIds("super", ["swampert", "azumarill", "skarmory"], null, parsed.searchParams.get("moves"));
  assert.equal(ctx.__S__.getTeamMonWithMoves(ctx.__S__.dataSuper[0], 0).m[1].n, "Onda Tóxica");
  assert.equal(ctx.__S__.getTeamMonWithMoves(ctx.__S__.dataSuper[1], 1).m[1].n, "Hidrobomba");
  assert.equal(ctx.__S__.getTeamMonWithMoves(ctx.__S__.dataSuper[2], 2).f.n, "Tajo Aéreo");
  ctx.__S__.applySharedTeamIds("super", ["swampert", "azumarill", "skarmory"], null, "v1:BUBBLE.HYDRO_CANNON.HYDRO_PUMP,..,..");
  const safe = ctx.__S__.getTeamMonWithMoves(ctx.__S__.dataSuper[0], 0);
  assert.equal(safe.f.n, "Disparo Lodo");
  assert.equal(safe.m[1].n, "Terremoto");
});
