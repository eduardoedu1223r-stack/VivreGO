import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const StoreLib = require("../scripts/features/mi-caja-store.js");
const Engine = require("../scripts/features/team-builder-engine.js");

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

// Datos mínimos realistas para pruebas deterministas
const DEX_ROWS = [
  ["azumarill", "Azumarill", 112, 152, 225, [["BUBBLE", "ROCK_SMASH"], ["ICE_BEAM", "PLAY_ROUGH", "HYDRO_PUMP"], []], ["water", "fairy"], "Azumarill", 1],
  ["stunfisk", "Stunfisk", 144, 171, 240, [["MUD_SHOT", "THUNDER_SHOCK"], ["MUD_BOMB", "DISCHARGE"], []], ["ground", "electric"], "Stunfisk", 1],
  ["stunfisk_galarian", "Stunfisk de Galar", 144, 171, 240, [["MUD_SHOT", "METAL_CLAW"], ["ROCK_SLIDE", "EARTHQUAKE"], []], ["ground", "steel"], "Stunfisk (Galarian)", 1],
  ["skarmory", "Skarmory", 148, 226, 163, [["STEEL_WING", "AIR_SLASH"], ["SKY_ATTACK", "BRAVE_BIRD"], []], ["steel", "flying"], "Skarmory", 1],
  ["clodsire", "Clodsire", 127, 151, 277, [["POISON_STING", "MUD_SHOT"], ["EARTHQUAKE", "SLUDGE_BOMB", "STONE_EDGE"], []], ["poison", "ground"], "Clodsire", 1],
  ["swampert", "Swampert", 208, 175, 225, [["MUD_SHOT", "WATER_GUN"], ["EARTHQUAKE", "SURF"], ["HYDRO_CANNON"]], ["water", "ground"], "Swampert", 1],
  ["swampert_shadow", "Swampert Oscuro", 208, 175, 225, [["MUD_SHOT", "WATER_GUN"], ["EARTHQUAKE", "SURF"], ["HYDRO_CANNON"]], ["water", "ground"], "Swampert (Shadow)", 1],
  ["dialga", "Dialga", 275, 211, 205, [["DRAGON_BREATH"], ["IRON_HEAD", "DRACO_METEOR"], []], ["steel", "dragon"], "Dialga", 1],
];

const DEX_NUM_MAP = {
  azumarill: 184,
  stunfisk: 618,
  stunfisk_galarian: 618,
  skarmory: 227,
  clodsire: 980,
  swampert: 260,
  swampert_shadow: 260,
  dialga: 483,
};

const MOVES_META = {
  BUBBLE: { n: "Burbuja", en: "Bubble", t: "water", p: 7, e: 0, g: 11, u: 3 },
  ICE_BEAM: { n: "Rayo Hielo", en: "Ice Beam", t: "ice", p: 90, e: 55, g: 0, u: 1 },
  PLAY_ROUGH: { n: "Carantoña", en: "Play Rough", t: "fairy", p: 90, e: 60, g: 0, u: 1 },
  HYDRO_PUMP: { n: "Hidrobomba", en: "Hydro Pump", t: "water", p: 130, e: 75, g: 0, u: 1 },
  MUD_SHOT: { n: "Disparo Lodo", en: "Mud Shot", t: "ground", p: 3, e: 0, g: 9, u: 2 },
  MUD_BOMB: { n: "Bomba Fango", en: "Mud Bomb", t: "ground", p: 60, e: 40, g: 0, u: 1 },
  DISCHARGE: { n: "Chispazo", en: "Discharge", t: "electric", p: 55, e: 45, g: 0, u: 1 },
  ROCK_SLIDE: { n: "Avalancha", en: "Rock Slide", t: "rock", p: 65, e: 45, g: 0, u: 1 },
  EARTHQUAKE: { n: "Terremoto", en: "Earthquake", t: "ground", p: 110, e: 65, g: 0, u: 1 },
  STEEL_WING: { n: "Ala de Acero", en: "Steel Wing", t: "steel", p: 7, e: 0, g: 7, u: 2 },
  SKY_ATTACK: { n: "Ataque Aéreo", en: "Sky Attack", t: "flying", p: 85, e: 55, g: 0, u: 1 },
  BRAVE_BIRD: { n: "Pájaro Osado", en: "Brave Bird", t: "flying", p: 130, e: 55, g: 0, u: 1 },
  POISON_STING: { n: "Picotazo Veneno", en: "Poison Sting", t: "poison", p: 3, e: 0, g: 9, u: 2 },
  SLUDGE_BOMB: { n: "Bomba Lodo", en: "Sludge Bomb", t: "poison", p: 80, e: 50, g: 0, u: 1 },
  HYDRO_CANNON: { n: "Hidrocañón", en: "Hydro Cannon", t: "water", p: 80, e: 40, g: 0, u: 1 },
  SURF: { n: "Surf", en: "Surf", t: "water", p: 75, e: 45, g: 0, u: 1 },
  DRAGON_BREATH: { n: "Dragoaliento", en: "Dragon Breath", t: "dragon", p: 4, e: 0, g: 3, u: 1 },
  IRON_HEAD: { n: "Cabeza de Hierro", en: "Iron Head", t: "steel", p: 70, e: 50, g: 0, u: 1 },
};

const RANKING_SUPER = [
  { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", p: 7, g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", p: 90, e: 55 }, { n: "Carantoña", t: "fairy", p: 90, e: 60 }], sc: { general: 90, inicios: 88, cambios: 86, cerradores: 89 }, l: 45.5, c: 50000 },
  { i: "clodsire", n: "Clodsire", t: ["poison", "ground"], f: { n: "Picotazo Veneno", t: "poison", p: 3, g: 9, u: 2 }, m: [{ n: "Terremoto", t: "ground", p: 110, e: 65 }, { n: "Bomba Lodo", t: "poison", p: 80, e: 50 }], sc: { general: 92, inicios: 90, cambios: 89, cerradores: 91 }, l: 30, c: 50000 },
  { i: "skarmory", n: "Skarmory", t: ["steel", "flying"], f: { n: "Ala de Acero", t: "steel", p: 7, g: 7, u: 2 }, m: [{ n: "Ataque Aéreo", t: "flying", p: 85, e: 55 }, { n: "Pájaro Osado", t: "flying", p: 130, e: 55 }], sc: { general: 87, inicios: 85, cambios: 84, cerradores: 88 }, l: 27, c: 75000 },
  { i: "stunfisk_galarian", n: "Stunfisk de Galar", t: ["ground", "steel"], f: { n: "Disparo Lodo", t: "ground", p: 3, g: 9, u: 2 }, m: [{ n: "Avalancha", t: "rock", p: 65, e: 45 }, { n: "Terremoto", t: "ground", p: 110, e: 65 }], sc: { general: 85, inicios: 83, cambios: 82, cerradores: 86 }, l: 27, c: 75000 },
  { i: "stunfisk", n: "Stunfisk", t: ["ground", "electric"], f: { n: "Disparo Lodo", t: "ground", p: 3, g: 9, u: 2 }, m: [{ n: "Bomba Fango", t: "ground", p: 60, e: 40 }, { n: "Chispazo", t: "electric", p: 55, e: 45 }], sc: { general: 80, inicios: 79, cambios: 78, cerradores: 80 }, l: 27.5, c: 75000 },
  { i: "swampert_shadow", n: "Swampert Oscuro", t: ["water", "ground"], f: { n: "Disparo Lodo", t: "ground", p: 3, g: 9, u: 2 }, m: [{ n: "Hidrocañón", t: "water", p: 80, e: 40 }, { n: "Terremoto", t: "ground", p: 110, e: 65 }], sc: { general: 86, inicios: 84, cambios: 82, cerradores: 88 }, l: 19, c: 12000 },
];

function makeStore(items) {
  const store = StoreLib.createCajaStore({ storage: makeMemoryStorage() });
  store.load();
  for (const it of items) {
    const res = store.add(it);
    assert.equal(res.ok, true, `No se pudo añadir ${it.speciesId}: ${(res.errors || []).join(" ")}`);
  }
  return store;
}

test("Fase 2: dos Azumarill con IV distintos usan sus estadísticas reales (no IV de referencia)", () => {
  const azuRow = DEX_ROWS[0];
  const lowAtk = { speciesId: "azumarill", level: 45.5, iv: { atk: 0, def: 15, sta: 15 }, isShadow: false, isBestBuddy: false };
  const highAtk = { speciesId: "azumarill", level: 40, iv: { atk: 15, def: 0, sta: 0 }, isShadow: false, isBestBuddy: false };

  const st1 = Engine.resolveInstanceCombatStats(lowAtk, azuRow, { bestBuddyActive: false });
  const st2 = Engine.resolveInstanceCombatStats(highAtk, azuRow, { bestBuddyActive: false });

  assert.equal(st1.ok, true);
  assert.equal(st2.ok, true);
  assert.notEqual(st1.cp, st2.cp);
  assert.notEqual(st1.atk, st2.atk);
  assert.notEqual(st1.def, st2.def);
  assert.notEqual(st1.hp, st2.hp);
  assert.equal(st1.source, "calculado_instancia");
  assert.ok(st1.def > st2.def, "0/15/15 debe tener más defensa real que 15/0/0");

  // Sin IV completos no debe inventar IV de referencia
  const missingIv = { speciesId: "azumarill", level: 40, iv: { atk: null, def: 15, sta: 15 } };
  const stMissing = Engine.resolveInstanceCombatStats(missingIv, azuRow);
  assert.equal(stMissing.ok, false);
  assert.equal(stMissing.reason, "missing_iv");
});

test("Fase 2: prohibición estricta de duplicados de especie (Stunfisk y Stunfisk de Galar)", () => {
  assert.equal(
    Engine.getSpeciesGroupKey("stunfisk", DEX_NUM_MAP),
    Engine.getSpeciesGroupKey("stunfisk_galarian", DEX_NUM_MAP)
  );
  // También funciona con normalización por speciesId si no hay mapa de dex
  assert.equal(
    Engine.getSpeciesGroupKey("stunfisk", null),
    Engine.getSpeciesGroupKey("stunfisk_galarian", null)
  );

  const store = makeStore([
    { speciesId: "stunfisk", cp: 1460, level: 25, iv: { atk: 2, def: 14, sta: 14 }, moves: { fast: "MUD_SHOT", charged: ["MUD_BOMB"] } },
    { speciesId: "stunfisk_galarian", cp: 1455, level: 25, iv: { atk: 1, def: 15, sta: 14 }, moves: { fast: "MUD_SHOT", charged: ["ROCK_SLIDE"] } },
    { speciesId: "azumarill", cp: 1475, level: 44, iv: { atk: 0, def: 15, sta: 15 }, moves: { fast: "BUBBLE", charged: ["ICE_BEAM"] } },
  ]);

  const out = Engine.buildTopTeams(store, {
    formatMeta: { slug: "super", label: "Liga Súper (1500 PC)", cpLimit: 1500, isCup: false },
    rankingList: RANKING_SUPER,
    dexRows: DEX_ROWS,
    movesMeta: MOVES_META,
    dexNumMap: DEX_NUM_MAP,
  });
  assert.equal(out.teams.length, 0, "No debe formar equipo con Stunfisk y Stunfisk de Galar juntos");
  assert.equal(out.candidateSpeciesCount, 2);
});

test("Fase 2: Mejor Compañero diferencia cinta sin bonus vs bonus activo (+1 nivel, máx. 1)", () => {
  const dialgaRow = DEX_ROWS.find((r) => r[0] === "dialga");
  const inst = { instanceId: "d1", speciesId: "dialga", level: 50, iv: { atk: 15, def: 15, sta: 15 }, isBestBuddy: true, isShadow: false };

  const withoutBonus = Engine.resolveInstanceCombatStats(inst, dialgaRow, { bestBuddyActive: false });
  const withBonus = Engine.resolveInstanceCombatStats(inst, dialgaRow, { bestBuddyActive: true });

  assert.equal(withoutBonus.effectiveLevel, 50);
  assert.equal(withoutBonus.bestBuddyApplied, false);
  assert.equal(withBonus.effectiveLevel, 51);
  assert.equal(withBonus.bestBuddyApplied, true);
  assert.ok(withBonus.cp > withoutBonus.cp);

  // En equipo solo puede haber máximo 1 con bonus activo
  const store = makeStore([
    { instanceId: "a1", speciesId: "azumarill", cp: 1475, level: 44, iv: { atk: 0, def: 15, sta: 15 }, isBestBuddy: true, moves: { fast: "BUBBLE", charged: ["ICE_BEAM"] } },
    { instanceId: "c1", speciesId: "clodsire", cp: 1460, level: 28, iv: { atk: 0, def: 14, sta: 13 }, isBestBuddy: true, moves: { fast: "POISON_STING", charged: ["EARTHQUAKE"] } },
    { instanceId: "s1", speciesId: "skarmory", cp: 1445, level: 25, iv: { atk: 1, def: 15, sta: 14 }, isBestBuddy: false, moves: { fast: "STEEL_WING", charged: ["SKY_ATTACK"] } },
  ]);
  const out = Engine.buildTopTeams(
    store,
    { formatMeta: { slug: "super", cpLimit: 1500, isCup: false }, rankingList: RANKING_SUPER, dexRows: DEX_ROWS, movesMeta: MOVES_META, dexNumMap: DEX_NUM_MAP },
    { activeBestBuddyId: "a1" }
  );
  assert.equal(out.teams.length, 1);
  assert.equal(out.teams[0].members.filter((m) => m.bbActive).length, 1);
  assert.equal(out.teams[0].bestBuddyMemberId, "a1");
});

test("Fase 2: Pokémon con 1 solo cargado es listo para combatir; elegibilidad en Súper, Ultra, Master y copa", () => {
  const store = makeStore([
    { speciesId: "azumarill", cp: 1499, level: 45.5, iv: { atk: 0, def: 15, sta: 15 }, moves: { fast: "BUBBLE", charged: ["ICE_BEAM"] } },
    { speciesId: "clodsire", cp: 1496, level: 30, iv: { atk: 0, def: 14, sta: 13 }, moves: { fast: "POISON_STING", charged: ["EARTHQUAKE", "SLUDGE_BOMB"] } },
    { speciesId: "skarmory", cp: 1495, level: 27, iv: { atk: 1, def: 15, sta: 14 }, moves: { fast: "STEEL_WING", charged: ["SKY_ATTACK", "BRAVE_BIRD"] } },
    { speciesId: "dialga", cp: 4038, level: 40, iv: { atk: 15, def: 15, sta: 15 }, moves: { fast: "DRAGON_BREATH", charged: ["IRON_HEAD"] } },
  ]);

  const superOut = Engine.buildTopTeams(
    store,
    { formatMeta: { slug: "super", cpLimit: 1500, isCup: false }, rankingList: RANKING_SUPER, dexRows: DEX_ROWS, movesMeta: MOVES_META, dexNumMap: DEX_NUM_MAP },
    { readyOnly: true }
  );
  assert.equal(superOut.teams.length, 1, "El Azumarill con 1 solo cargado debe ser listo para combatir");
  const azuEval = superOut.evaluated.find((e) => e.speciesId === "azumarill");
  assert.equal(azuEval.status, "ready");
  assert.equal(azuEval.canBattle, true);
  const dialgaSuper = superOut.evaluated.find((e) => e.speciesId === "dialga");
  assert.equal(dialgaSuper.status, "ineligible");

  // Liga Master trata 10000 como sin límite de PC
  assert.equal(Engine.isUnlimitedCpLimit(10000), true);
  const masterOut = Engine.buildTopTeams(
    store,
    { formatMeta: { slug: "master", cpLimit: 10000, isCup: false }, rankingList: RANKING_SUPER, dexRows: DEX_ROWS, movesMeta: MOVES_META, dexNumMap: DEX_NUM_MAP }
  );
  const dialgaMaster = masterOut.evaluated.find((e) => e.speciesId === "dialga");
  assert.equal(dialgaMaster.eligible, true);

  // Copa con tipos permitidos (ej. solo agua/veneno) excluye Skarmory
  const cupOut = Engine.buildTopTeams(
    store,
    { formatMeta: { slug: "copa_test", cpLimit: 1500, isCup: true, allowedTypes: ["water", "poison"] }, rankingList: RANKING_SUPER, dexRows: DEX_ROWS, movesMeta: MOVES_META, dexNumMap: DEX_NUM_MAP }
  );
  assert.equal(cupOut.evaluated.find((e) => e.speciesId === "skarmory").status, "ineligible");
});

test("Fase 2: oscuros, legacy, filtros (sin XL, sin oscuros, tope de Polvos) y datos desconocidos no convertidos en 0", () => {
  const store = makeStore([
    { speciesId: "azumarill", cp: 1495, level: 45.5, iv: { atk: 0, def: 15, sta: 15 }, moves: { fast: "BUBBLE", charged: ["ICE_BEAM", "PLAY_ROUGH"] } },
    { speciesId: "clodsire", cp: 1496, level: 30, iv: { atk: 0, def: 14, sta: 13 }, moves: { fast: "POISON_STING", charged: ["EARTHQUAKE", "SLUDGE_BOMB"] } },
    { speciesId: "skarmory", cp: 1495, level: 27, iv: { atk: 1, def: 15, sta: 14 }, moves: { fast: "STEEL_WING", charged: ["SKY_ATTACK", "BRAVE_BIRD"] } },
    { speciesId: "swampert", cp: 1493, level: 19, iv: { atk: 0, def: 14, sta: 14 }, isShadow: true, moves: { fast: "MUD_SHOT", charged: ["HYDRO_CANNON", "EARTHQUAKE"] } },
  ]);

  const baseCtx = { formatMeta: { slug: "super", cpLimit: 1500, isCup: false }, rankingList: RANKING_SUPER, dexRows: DEX_ROWS, movesMeta: MOVES_META, dexNumMap: DEX_NUM_MAP };

  // Excluir oscuros
  const noShadow = Engine.buildTopTeams(store, baseCtx, { excludeShadow: true });
  assert.equal(noShadow.evaluated.filter((e) => e.eligible && e.instance.isShadow).length >= 1, true);
  assert.equal(noShadow.teams.every((t) => t.members.every((m) => !m.instance.isShadow)), true);

  // Excluir XL excluye Azumarill (Nv. 45.5)
  const noXL = Engine.buildTopTeams(store, baseCtx, { excludeXL: true });
  assert.equal(noXL.teams.every((t) => t.members.every((m) => m.speciesId !== "azumarill")), true);

  // Excluir MT élite excluye Swampert con Hidrocañón legacy
  const noLegacy = Engine.buildTopTeams(store, baseCtx, { excludeLegacy: true });
  assert.equal(noLegacy.teams.every((t) => t.members.every((m) => m.speciesId !== "swampert")), true);

  // Verificar que estadísticas de oscuro aplican x1.2 ataque / x0.8333333 defensa
  const swRow = DEX_ROWS.find((r) => r[0] === "swampert");
  const stNormal = Engine.resolveInstanceCombatStats({ speciesId: "swampert", level: 19, iv: { atk: 0, def: 14, sta: 14 }, isShadow: false }, swRow);
  const stShadow = Engine.resolveInstanceCombatStats({ speciesId: "swampert", level: 19, iv: { atk: 0, def: 14, sta: 14 }, isShadow: true }, swRow);
  assert.ok(stShadow.atk > stNormal.atk * 1.19);
  assert.ok(stShadow.def < stNormal.def * 0.84);

  // Datos desconocidos (sin movimientos): no se convierten en 0 sino en null y se renormalizan
  const incStore = makeStore([
    { speciesId: "azumarill", cp: 1475, level: 44, iv: { atk: 0, def: 15, sta: 15 } },
    { speciesId: "clodsire", cp: 1460, level: 28, iv: { atk: 0, def: 14, sta: 13 } },
    { speciesId: "skarmory", cp: 1445, level: 25, iv: { atk: 1, def: 15, sta: 14 } },
  ]);
  const incOut = Engine.buildTopTeams(incStore, baseCtx);
  assert.equal(incOut.teams.length, 1);
  assert.equal(incOut.teams[0].components.offensiveCoverage, null, "Sin movimientos conocidos debe ser null, no 0");
  assert.ok(incOut.teams[0].missingComponents.includes("offensiveCoverage"));
  assert.ok(incOut.teams[0].knownWeightRatio < 1);
  assert.equal(incOut.unverifiedCount, 3, "Los 3 sin movimientos deben contarse en unverifiedCount");

  // Sin IV ni nivel -> insufficient_data, no se forman equipos verificados
  const noIvStore = makeStore([
    { speciesId: "azumarill", cp: 1495 },
    { speciesId: "clodsire", cp: 1496 },
    { speciesId: "skarmory", cp: 1495 },
  ]);
  const noIvOut = Engine.buildTopTeams(noIvStore, baseCtx);
  assert.equal(noIvOut.teams.length, 0);
  assert.equal(noIvOut.statusCounts.insufficient_data, 3);
});

test("Fase 2: aislamiento de bundles, presupuesto exacto (+0 B) y carga exclusiva en /constructor/", () => {
  const assetsDir = path.join(DIST_DIR, "assets");
  if (!fs.existsSync(assetsDir)) return;

  const files = fs.readdirSync(assetsDir);
  const appJs = files.find((f) => /^app\.[a-f0-9]+\.js$/.test(f));
  const appCss = files.find((f) => /^app\.[a-f0-9]+\.css$/.test(f));
  const cbJs = files.find((f) => /^constructor\.[a-f0-9]+\.js$/.test(f));
  const cbCss = files.find((f) => /^constructor\.[a-f0-9]+\.css$/.test(f));

  assert.ok(appJs && appCss, "Faltan bundles globales app.*");
  assert.ok(cbJs && cbCss, "Faltan bundles independientes constructor.*");

  const appJsSize = fs.statSync(path.join(assetsDir, appJs)).size;
  assert.ok(appJsSize <= 450000, `app.<hash>.js supera 450.000 B: ${appJsSize}`);
  assert.ok(appJsSize - 442261 < 500, `app.<hash>.js creció >= 500 B respecto a la base: ${appJsSize}`);
  assert.equal(fs.statSync(path.join(assetsDir, appCss)).size, 99473, "app.<hash>.css debe mantenerse en 99.473 B (+0 B)");

  const appJsTxt = fs.readFileSync(path.join(assetsDir, appJs), "utf8");
  assert.equal(appJsTxt.includes("VivregoTeamBuilder"), false, "app.js no debe incluir VivregoTeamBuilder");

  const cbHtmlPath = path.join(DIST_DIR, "constructor", "index.html");
  assert.equal(fs.existsSync(cbHtmlPath), true, "Falta dist/constructor/index.html");
  const cbHtml = fs.readFileSync(cbHtmlPath, "utf8");
  assert.ok(cbHtml.includes(cbJs) && cbHtml.includes(cbCss));
  assert.equal(cbHtml.includes("<img"), false, "dist/constructor/index.html no debe contener <img>");

  for (const rel of ["index.html", "mi-caja/index.html", "liga-super/index.html", "analizador-equipos/index.html", "calendario-eventos/index.html", "cambios-temporada/index.html"]) {
    const p = path.join(DIST_DIR, rel);
    if (!fs.existsSync(p)) continue;
    assert.equal(fs.readFileSync(p, "utf8").includes(cbJs), false, `${rel} no debe cargar ${cbJs}`);
  }
});
