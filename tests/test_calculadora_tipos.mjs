/**
 * Pruebas unitarias offline para la Calculadora de Tipos (scripts/js/04-type-calculator.js).
 * Verifica multiplicadores exactos de Pokémon GO (incluyendo resistencia doble 0,390625 y
 * triple 0,244140625), modo ofensivo/defensivo y comparador diferencial A vs. B.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const TYPES_JS_PATH = path.join(ROOT, "scripts", "js", "04-type-calculator.js");

function loadTypeCalculator() {
  const src = fs.readFileSync(TYPES_JS_PATH, "utf8");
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

  const mx = (a, d) =>
    d.reduce(
      (m, x) =>
        CH[a][0].includes(x) ? m * 1.6 : CH[a][1].includes(x) ? m * 0.625 : CH[a][2].includes(x) ? m * 0.390625 : m,
      1
    );

  const sandbox = {
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    Set,
    Map,
    TY,
    TN,
    TC: {},
    CH,
    mx,
    tn: (a) => a.map((t) => TN[t] || t).join(" / "),
    $: () => null,
    LEAGUES: {},
    TEAM_SEL: [null, null, null],
    LEAGUE_STATE: {},
    RANKING_PAGE_SIZE: 200,
    getRankedList: () => [],
    resolveSiteHref: (h) => h,
  };

  const wrapped = `
    ${src}
    globalThis.__TYPES_API__ = {
      mx,
      classifyTypeMultiplier,
      evaluateTypeProfile,
      compareTypeCombinations,
    };
  `;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(wrapped, ctx, { filename: "scripts/js/04-type-calculator.js" });
  return ctx.__TYPES_API__;
}

const api = loadTypeCalculator();

test("Multiplicadores exactos de Pokémon GO: ×2,56, ×1,60, ×1,00, ×0,625, ×0,390625 y ×0,244140625", () => {
  // Doble debilidad: Eléctrico vs Agua/Volador = 1.6 * 1.6 = 2.56
  const mDblWk = api.mx("electric", ["water", "flying"]);
  assert.ok(Math.abs(mDblWk - 2.56) < 1e-9);
  const cDblWk = api.classifyTypeMultiplier(mDblWk);
  assert.equal(cDblWk.multText, "×2,56");
  assert.equal(cDblWk.label, "Debilidad doble");

  // Resistencia doble / Inmunidad en saga principal: Tierra vs Volador = 0.390625
  const mDblRes = api.mx("ground", ["flying"]);
  assert.equal(mDblRes, 0.390625);
  const cDblRes = api.classifyTypeMultiplier(mDblRes);
  assert.equal(cDblRes.multText, "×0,39");
  assert.equal(cDblRes.label, "Resistencia doble / Inmunidad en saga principal");

  // Resistencia triple: Tierra vs Planta/Volador = 0.625 * 0.390625 = 0.244140625
  const mTrpRes = api.mx("ground", ["grass", "flying"]);
  assert.equal(mTrpRes, 0.244140625);
  const cTrpRes = api.classifyTypeMultiplier(mTrpRes);
  assert.equal(cTrpRes.multText, "×0,24");
  assert.equal(cTrpRes.label, "Resistencia triple");

  // Resistencia triple: Fantasma vs Normal/Siniestro = 0.390625 * 0.625 = 0.244140625
  assert.equal(api.mx("ghost", ["normal", "dark"]), 0.244140625);
});

test("Modo Defensivo y Modo Ofensivo (1 o 2 tipos atacantes)", () => {
  const defProfile = api.evaluateTypeProfile("def", "water", "ground");
  assert.equal(defProfile.mode, "def");
  assert.deepEqual(defProfile.perType.grass.info.multText, "×2,56");
  assert.deepEqual(defProfile.perType.electric.info.multText, "×0,625");
  assert.match(defProfile.summaryText, /×2,56/);

  const defImmProfile = api.evaluateTypeProfile("def", "steel", "fairy");
  assert.deepEqual(defImmProfile.perType.dragon.info.multText, "×0,24");
  assert.match(defImmProfile.summaryText, /×0,24/);

  const defFairyProfile = api.evaluateTypeProfile("def", "fairy", "");
  assert.deepEqual(defFairyProfile.perType.dragon.info.multText, "×0,39");
  assert.match(defFairyProfile.summaryText, /×0,39/);

  // Ataque combinado Hielo + Tierra (cobertura BoltBeam/EdgeQuake-like): golpea súper efectivo a muchos tipos
  const atkSingle = api.evaluateTypeProfile("atk", "ice", "");
  const atkDual = api.evaluateTypeProfile("atk", "ice", "ground");
  const wkSingle = atkSingle.groups.find((g) => g.key === "wk").types.length;
  const wkDual = atkDual.groups.find((g) => g.key === "wk").types.length;
  assert.equal(wkSingle, 4); // grass, ground, flying, dragon
  assert.equal(wkDual, 9);   // + fire, electric, poison, rock, steel
});

test("Comparador diferencial A vs. B muestra solo los tipos cuyo multiplicador cambia", () => {
  const cmp = api.compareTypeCombinations("def", ["water", "ground"], ["water", "flying"]);
  assert.ok(cmp.diffs.length > 0 && cmp.diffs.length < 18, "Solo deben listarse los tipos que cambian");

  const diffTypes = new Set(cmp.diffs.map((d) => d.type));
  // Normal (1.00) y Fuego (0.625) no cambian entre Agua/Tierra y Agua/Volador
  assert.equal(diffTypes.has("normal"), false);
  assert.equal(diffTypes.has("fire"), false);

  // Eléctrico cambia de ×0,625 (Agua/Tierra) a ×2,56 (Agua/Volador)
  const elec = cmp.diffs.find((d) => d.type === "electric");
  assert.ok(elec);
  assert.equal(elec.infoA.multText, "×0,625");
  assert.equal(elec.infoB.multText, "×2,56");

  // Planta cambia de ×2,56 (Agua/Tierra) a ×1,00 (Agua/Volador)
  const grass = cmp.diffs.find((d) => d.type === "grass");
  assert.ok(grass);
  assert.equal(grass.infoA.multText, "×2,56");
  assert.equal(grass.infoB.multText, "×1,00");

  // Combinaciones equivalentes (independientes del orden) dan 0 diferencias
  const sameCmp = api.compareTypeCombinations("def", ["water", "ground"], ["ground", "water"]);
  assert.equal(sameCmp.diffs.length, 0);
});

test("Todos los 18 tipos devuelven 18 relaciones en modo defensivo y ofensivo", () => {
  const TY = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
    "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
  ];
  for (const mode of ["def", "atk"]) {
    for (const t of TY) {
      const profile = api.evaluateTypeProfile(mode, t, "");
      const total = profile.groups.reduce((acc, g) => acc + g.types.length, 0);
      assert.equal(total, 18, `${mode}/${t} debe cubrir los 18 tipos`);
    }
  }
});

test("Combinaciones duales clave: steel/fairy, ghost/dark, bug/steel y rock/ground", () => {
  const sf = api.evaluateTypeProfile("def", "steel", "fairy");
  assert.deepEqual([...sf.groups.find((g) => g.key === "wk").types], ["fire", "ground"]);
  assert.equal(sf.groups.find((g) => g.key === "trpRes").types.includes("dragon"), true);

  const gd = api.evaluateTypeProfile("def", "ghost", "dark");
  assert.deepEqual([...gd.groups.find((g) => g.key === "wk").types], ["fairy"]);
  assert.equal(gd.groups.find((g) => g.key === "dblRes").types.includes("psychic"), true);

  const bs = api.evaluateTypeProfile("def", "bug", "steel");
  assert.deepEqual([...bs.groups.find((g) => g.key === "dblWk").types], ["fire"]);
  assert.equal(bs.groups.find((g) => g.key === "wk").types.length, 0);

  const rg = api.evaluateTypeProfile("def", "rock", "ground");
  assert.deepEqual([...rg.groups.find((g) => g.key === "dblWk").types], ["water", "grass"]);
});

test("Modo defensivo de 1 tipo filtra únicamente Pokémon monotipo y lo aclara en el subtítulo", () => {
  const src = fs.readFileSync(TYPES_JS_PATH, "utf8");
  const TY = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
    "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
  ];
  const TN = Object.fromEntries(TY.map((t) => [t, t]));
  const CH = Object.fromEntries(TY.map((t) => [t, [[], [], []]]));
  function makeEl(tag) {
    return {
      tagName: tag,
      className: "",
      style: {},
      dataset: {},
      children: [],
      textContent: "",
      setAttribute() {},
      addEventListener() {},
      appendChild(c) { this.children.push(c); return c; },
      replaceChildren(...c) { this.children = c; },
    };
  }
  function collectText(n) {
    if (!n) return "";
    return (n.textContent || "") + (Array.isArray(n.children) ? n.children.map(collectText).join(" ") : "");
  }
  const resEl = makeEl("div");
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Set, Map,
    TY, TN, TC: {}, CH,
    mx: () => 1,
    tn: (a) => a.join(" / "),
    $: (id) => (id === "types-res" ? resEl : id === "ty1" ? { value: "water" } : id === "ty2" ? { value: "", disabled: false } : null),
    document: { createElement: makeEl, createTextNode: (t) => ({ textContent: String(t), children: [] }) },
    LEAGUES: { super: { label: "Liga Super (1500 PC)" } },
    TEAM_SEL: [null, null, null],
    LEAGUE_STATE: { super: "ready" },
    RANKING_PAGE_SIZE: 200,
    getRankedList: () => [
      { p: { i: "feraligatr", n: "Feraligatr", t: ["water"], sc: { general: 92 } }, rk: 1 },
      { p: { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], sc: { general: 94 } }, rk: 2 },
    ],
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${src}\nTYPES_MODE = "def";\nrenderTypes();`, ctx, { filename: "04-type-calculator.js" });
  const text = collectText(resEl);
  assert.match(text, /monotipo/);
  assert.match(text, /Feraligatr/);
  assert.doesNotMatch(text, /Azumarill/);
});

test("Bloque 4 Tipos: Top 8 PvP con enlace estático solo si dexRow[8]===1 y comparador de hasta 3 especies", async () => {
  const src = fs.readFileSync(TYPES_JS_PATH, "utf8");
  const TY = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
    "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
  ];
  const TN = Object.fromEntries(TY.map((t) => [t, t]));
  const CH = Object.fromEntries(TY.map((t) => [t, [[], [], []]]));
  let ensureLeagueCalls = 0;
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Set, Map, Promise,
    TY, TN, TC: {}, CH,
    mx: (atk, def) => {
      if (atk === "electric" && def.includes("water")) return 1.6;
      if (atk === "grass" && def.includes("water") && def.includes("ground")) return 2.56;
      if (atk === "ground" && def.includes("steel")) return 1.6;
      return 1;
    },
    tn: (a) => a.join(" / "),
    norm: (s) => String(s ?? "").toLowerCase(),
    $: () => null,
    document: { createElement: () => ({}), createTextNode: (t) => ({ textContent: String(t) }) },
    LEAGUES: {
      super: { label: "Liga Super (1500 PC)" },
      ultra: { label: "Liga Ultra (2500 PC)" },
      master: { label: "Liga Master" },
    },
    LEAGUE_STATE: { super: "ready", ultra: "idle", master: "idle" },
    RANKING_PAGE_SIZE: 200,
    DEX: [
      ["azumarill", "Azumarill", 112, 152, 225, [], ["water", "fairy"], "Azumarill", 1],
      ["swampert", "Swampert", 208, 175, 225, [], ["water", "ground"], "Swampert", 0],
      ["registeel", "Registeel", 143, 285, 190, [], ["steel"], "Registeel", 1],
    ],
    DEX_STATE: "ready",
    ensureDex: () => Promise.resolve(),
    ensureLeague: async (lg) => {
      ensureLeagueCalls++;
      sandbox.LEAGUE_STATE[lg] = "ready";
    },
    getRankedList: (lg) => {
      if (lg === "super") {
        return [
          { p: { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], sc: { general: 94 } }, rk: 1 },
          { p: { i: "swampert", n: "Swampert", t: ["water", "ground"], sc: { general: 91 } }, rk: 2 },
        ];
      }
      return [{ p: { i: "swampert", n: "Swampert", t: ["water", "ground"], sc: { general: 93 } }, rk: 1 }];
    },
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${src}\nglobalThis.__TP4__ = { getFeaturedPvpByTypes, compareSpeciesDefense, ensureOpenLeaguesForTypes, hasStaticPokemonPage };`,
    ctx,
    { filename: "04-type-calculator-b4.js" }
  );

  // 1. Carga bajo demanda cacheada
  await ctx.__TP4__.ensureOpenLeaguesForTypes();
  const firstCalls = ensureLeagueCalls;
  await ctx.__TP4__.ensureOpenLeaguesForTypes();
  assert.equal(ensureLeagueCalls, firstCalls, "ensureOpenLeaguesForTypes debe cachear tras la primera ejecución");

  // 2. Enlace estático solo cuando dexRow[8] === 1
  assert.equal(ctx.__TP4__.hasStaticPokemonPage("azumarill"), true);
  assert.equal(ctx.__TP4__.hasStaticPokemonPage("swampert"), false);
  const top = ctx.__TP4__.getFeaturedPvpByTypes("def", ["water", "fairy"]);
  assert.equal(top.length, 1);
  assert.equal(top[0].p.i, "azumarill");

  // 3. Comparador defensivo de hasta 3 especies
  const cmp = ctx.__TP4__.compareSpeciesDefense(["azumarill", "swampert", "registeel"]);
  assert.equal(cmp.species.length, 3);
  assert.equal(cmp.rows.length, 18);
  const grassRow = cmp.rows.find((r) => r.atkType === "grass");
  assert.equal(grassRow.cells[1].mult, 2.56);
});

test("Bento Calculadora de Tipos: Fuego/Volador ×2,56 ante Roca, inmunidad Tierra ×0,39, sin <img> y matriz 18×18", () => {
  const src = fs.readFileSync(TYPES_JS_PATH, "utf8");
  const TY = [
    "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
    "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
  ];
  const TN = Object.fromEntries(TY.map((t) => [t, t]));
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
  const mx = (a, d) => d.reduce((m, x) => CH[a][0].includes(x) ? m * 1.6 : CH[a][1].includes(x) ? m * 0.625 : CH[a][2].includes(x) ? m * 0.390625 : m, 1);

  function makeEl(tag) {
    return {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: "",
      style: {},
      dataset: {},
      children: [],
      attributes: {},
      setAttribute(k, v) { this.attributes[k] = String(v); },
      appendChild(c) { if (c) this.children.push(c); return c; },
      replaceChildren(...ns) { this.children = ns.filter(Boolean); },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          if (!n || !n.children) return;
          for (const ch of n.children) {
            if (sel === "img" && ch.tagName === "IMG") out.push(ch);
            else if (sel === "tbody tr" && ch.tagName === "TR" && n.tagName === "TBODY") out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
    };
  }
  const nodes = {
    ty1: { value: "fire", disabled: false },
    ty2: { value: "flying", disabled: false },
    "types-go-toggle": { checked: true },
    "types-mode-def": { setAttribute() {} },
    "types-mode-atk": { setAttribute() {} },
    "types-compare-toggle": { setAttribute() {} },
    "types-compare-ctl": { hidden: true },
    "tp-summary-card": makeEl("div"),
    "tp-center-col": makeEl("div"),
    "tp-offense-box": makeEl("div"),
    "tp-counters": makeEl("div"),
    "tp-tip": makeEl("div"),
    "tp-matrix-wrap": makeEl("div"),
    "types-res": makeEl("div"),
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean, Set, Map,
    TY, TN, TC: {}, CH, mx,
    tn: (a) => a.join(" / "),
    $: (id) => nodes[id] || null,
    document: {
      createElement: (t) => makeEl(t),
      createElementNS: (_ns, t) => makeEl(t),
      createTextNode: (t) => ({ textContent: String(t) }),
    },
    DATA: { super: [] },
    LEAGUES: { super: { short: "Super", label: "Liga Super" } },
    LEAGUE_STATE: { super: "ready" },
    TEAM_SEL: [null, null, null],
    DEX: [],
    getRankedList: () => [],
    resolveSiteHref: (h) => h,
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(`${src}\nrenderTypes();\nglobalThis.__BENTO__ = { evaluateBentoTypeProfile };`, ctx, { filename: "bento.js" });

  // Fuego/Volador en Modo Defensor (GO): Roca en Doble Debilidad (×2,56) y Tierra en Resistencia (×0,625)
  const defGo = ctx.__BENTO__.evaluateBentoTypeProfile("def", "fire", "flying", true);
  assert.equal(defGo.groups.length, 6);
  assert.deepEqual([...defGo.groups.find((g) => g.key === "dblWk").types], ["rock"]);
  assert.equal(defGo.groups.find((g) => g.key === "res").types.includes("ground"), true);

  // Agua/Volador o Volador puro en Modo Defensor (GO): Tierra en Inmunidad en GO (×0,39)
  const defFlyGo = ctx.__BENTO__.evaluateBentoTypeProfile("def", "flying", "", true);
  assert.deepEqual([...defFlyGo.groups.find((g) => g.key === "imm").types], ["ground"]);

  // Modo Atacante (Tierra): Eléctrico en Inmunidad en GO (×0,39) en GO, ×0 en clásico
  const atkGo = ctx.__BENTO__.evaluateBentoTypeProfile("atk", "ground", "", true);
  assert.equal(atkGo.groups.find((g) => g.key === "imm").multText, "×0,39");
  assert.deepEqual([...atkGo.groups.find((g) => g.key === "imm").types], ["flying"]);

  const atkClassic = ctx.__BENTO__.evaluateBentoTypeProfile("atk", "ground", "", false);
  assert.equal(atkClassic.groups.find((g) => g.key === "imm").multText, "×0");

  // Sin etiquetas <img> en todo el DOM de la calculadora y matriz 18x18 renderizada
  assert.equal(nodes["tp-summary-card"].querySelectorAll("img").length, 0);
  assert.equal(nodes["tp-center-col"].querySelectorAll("img").length, 0);
  assert.equal(nodes["tp-counters"].querySelectorAll("img").length, 0);
  assert.equal(nodes["tp-matrix-wrap"].querySelectorAll("tbody tr").length, 18);
});
