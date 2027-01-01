import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const CajaLib = require("../scripts/features/mi-caja-store.js");
const CpLib = require("../scripts/features/mi-caja-cp.js");
const Engine = require("../scripts/features/team-builder-engine.js");
const StatusLib = require("../scripts/features/team-status.js");
const CoachLib = require("../scripts/features/vivrego-coach.js");

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");

const BASELINE_APP_JS_BYTES = 442261;
const BASELINE_APP_CSS_BYTES = 99473;
const BASELINE_APP_CSS_SHA256 = "3517BFE107B123C24A058ED4418E836588E4F16CCEB2A427707887DAD7713037";

function memStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const DEX_ROWS = [
  ["azumarill", "Azumarill", 112, 152, 225, [["BUBBLE"], ["ICE_BEAM", "PLAY_ROUGH"], []], ["water", "fairy"], "Azumarill", 1],
  ["clodsire", "Clodsire", 127, 151, 277, [["POISON_STING"], ["EARTHQUAKE", "SLUDGE_BOMB"], []], ["poison", "ground"], "Clodsire", 1],
  ["skarmory", "Skarmory", 148, 226, 163, [["STEEL_WING"], ["SKY_ATTACK", "BRAVE_BIRD"], []], ["steel", "flying"], "Skarmory", 1],
  ["swampert", "Swampert", 208, 175, 225, [["MUD_SHOT"], ["EARTHQUAKE", "SURF"], ["HYDRO_CANNON"]], ["water", "ground"], "Swampert", 1],
  ["cramorant", "Cramorant", 184, 150, 172, [["WATER_GUN"], ["SURF", "DRILL_PECK"], []], ["flying", "water"], "Cramorant", 1],
  ["dialga", "Dialga", 275, 211, 205, [["DRAGON_BREATH"], ["IRON_HEAD", "DRACO_METEOR"], []], ["steel", "dragon"], "Dialga", 1],
];
const DEX_NUM_MAP = { azumarill: 184, clodsire: 980, skarmory: 227, swampert: 260, cramorant: 845, dialga: 483 };
const MOVES_META = {
  BUBBLE: { n: "Burbuja", en: "Bubble", t: "water", p: 7, e: 0, g: 11, u: 3 },
  ICE_BEAM: { n: "Rayo Hielo", en: "Ice Beam", t: "ice", p: 90, e: 55, g: 0, u: 1 },
  PLAY_ROUGH: { n: "Carantoña", en: "Play Rough", t: "fairy", p: 90, e: 60, g: 0, u: 1 },
  POISON_STING: { n: "Picotazo Veneno", en: "Poison Sting", t: "poison", p: 3, e: 0, g: 9, u: 2 },
  EARTHQUAKE: { n: "Terremoto", en: "Earthquake", t: "ground", p: 110, e: 65, g: 0, u: 1 },
  SLUDGE_BOMB: { n: "Bomba Lodo", en: "Sludge Bomb", t: "poison", p: 80, e: 50, g: 0, u: 1 },
  STEEL_WING: { n: "Ala de Acero", en: "Steel Wing", t: "steel", p: 7, e: 0, g: 7, u: 2 },
  SKY_ATTACK: { n: "Ataque Aéreo", en: "Sky Attack", t: "flying", p: 85, e: 55, g: 0, u: 1 },
  BRAVE_BIRD: { n: "Pájaro Osado", en: "Brave Bird", t: "flying", p: 130, e: 55, g: 0, u: 1 },
  MUD_SHOT: { n: "Disparo Lodo", en: "Mud Shot", t: "ground", p: 3, e: 0, g: 9, u: 2 },
  HYDRO_CANNON: { n: "Hidrocañón", en: "Hydro Cannon", t: "water", p: 80, e: 40, g: 0, u: 1 },
  WATER_GUN: { n: "Pistola Agua", en: "Water Gun", t: "water", p: 3, e: 0, g: 3, u: 1 },
  SURF: { n: "Surf", en: "Surf", t: "water", p: 75, e: 45, g: 0, u: 1 },
  DRILL_PECK: { n: "Pico Taladro", en: "Drill Peck", t: "flying", p: 65, e: 40, g: 0, u: 1 },
  DRAGON_BREATH: { n: "Dragoaliento", en: "Dragon Breath", t: "dragon", p: 4, e: 0, g: 3, u: 1 },
  IRON_HEAD: { n: "Cabeza de Hierro", en: "Iron Head", t: "steel", p: 70, e: 50, g: 0, u: 1 },
};
const RANKING_SUPER = [
  { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", p: 7, g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", p: 90, e: 55 }, { n: "Carantoña", t: "fairy", p: 90, e: 60 }], sc: { general: 90, inicios: 88, cambios: 86, cerradores: 89 }, l: 44, c: 50000 },
  { i: "clodsire", n: "Clodsire", t: ["poison", "ground"], f: { n: "Picotazo Veneno", t: "poison", p: 3, g: 9, u: 2 }, m: [{ n: "Terremoto", t: "ground", p: 110, e: 65 }, { n: "Bomba Lodo", t: "poison", p: 80, e: 50 }], sc: { general: 92, inicios: 90, cambios: 89, cerradores: 91 }, l: 28, c: 50000 },
  { i: "skarmory", n: "Skarmory", t: ["steel", "flying"], f: { n: "Ala de Acero", t: "steel", p: 7, g: 7, u: 2 }, m: [{ n: "Ataque Aéreo", t: "flying", p: 85, e: 55 }, { n: "Pájaro Osado", t: "flying", p: 130, e: 55 }], sc: { general: 87, inicios: 85, cambios: 84, cerradores: 88 }, l: 25, c: 75000 },
  { i: "swampert", n: "Swampert", t: ["water", "ground"], f: { n: "Disparo Lodo", t: "ground", p: 3, g: 9, u: 2 }, m: [{ n: "Hidrocañón", t: "water", p: 80, e: 40 }, { n: "Terremoto", t: "ground", p: 110, e: 65 }], sc: { general: 86, inicios: 84, cambios: 82, cerradores: 88 }, l: 19, c: 10000 },
  { i: "cramorant", n: "Cramorant", t: ["flying", "water"], f: { n: "Pistola Agua", t: "water", p: 3, g: 3, u: 1 }, m: [{ n: "Surf", t: "water", p: 75, e: 45 }, { n: "Pico Taladro", t: "flying", p: 65, e: 40 }], sc: { general: 88, inicios: 87, cambios: 86, cerradores: 85 }, l: 24, c: 50000 },
];

test("Pase de corrección: fórmula CPM/PC de mi-caja-cp.js coincide exactamente con el motor", () => {
  const levels = [1, 1.5, 15, 20, 25.5, 30, 40, 45.5, 50, 51];
  for (const lv of levels) {
    assert.equal(CpLib.cpm(lv), Engine.cpm(lv), `CPM difiere en nivel ${lv}`);
    const cpHelper = CpLib.calcCp([112, 152, 225], [0, 15, 15], CpLib.cpm(lv));
    const cpEngine = Engine.calcCp([112, 152, 225], [0, 15, 15], Engine.cpm(lv));
    assert.equal(cpHelper, cpEngine, `PC difiere en nivel ${lv}`);
  }
  assert.equal(CpLib.cpm(20.05), null, "Incrementos distintos de 0,5 deben rechazarse");
});

test("Pase de corrección: concordancia IV/nivel/PC sobre nivel base", () => {
  const base = [112, 152, 225]; // Azumarill
  const expected = CpLib.calcCp(base, [0, 15, 15], CpLib.cpm(44));
  const ok = CpLib.checkCpConcordance(base, { atk: 0, def: 15, sta: 15 }, 44, expected, 1);
  assert.equal(ok.status, "match");
  assert.equal(ok.expectedCp, expected);

  const mismatch = CpLib.checkCpConcordance(base, { atk: 0, def: 15, sta: 15 }, 44, expected + 120, 1);
  assert.equal(mismatch.status, "mismatch");
  assert.equal(mismatch.expectedCp, expected);

  const missing = CpLib.checkCpConcordance(base, { atk: 0, def: 15, sta: 15 }, 44, null, 1);
  assert.equal(missing.status, "missing_cp");
  assert.equal(missing.expectedCp, expected);
});

test("Pase de corrección: parseo seguro de /mi-caja/?add=... (step 0.5, bb=1 sin sumar +1, sin XSS)", () => {
  const validIds = new Set(["azumarill", "dialga"]);

  const ok = CpLib.parseAddParams("?add=azumarill&iv=0-15-15&lv=44.5&cp=1482&bb=1", validIds);
  assert.equal(ok.present, true);
  assert.equal(ok.ok, true);
  assert.equal(ok.data.speciesId, "azumarill");
  assert.deepEqual(ok.data.iv, { atk: 0, def: 15, sta: 15 });
  assert.equal(ok.data.level, 44.5);
  assert.equal(ok.data.cp, 1482);
  assert.equal(ok.data.isBestBuddy, true);

  // Nivel con paso 0.05 -> rechazado (no redondear silenciosamente)
  const badStep = CpLib.parseAddParams("?add=azumarill&iv=0-15-15&lv=20.05&cp=660", validIds);
  assert.equal(badStep.ok, false);

  // Especie inexistente / XSS
  const badSp = CpLib.parseAddParams("?add=<script>alert(1)</script>&iv=0-15-15&lv=20&cp=660", validIds);
  assert.equal(badSp.ok, false);

  // IV fuera de rango
  const badIv = CpLib.parseAddParams("?add=azumarill&iv=0-16-15&lv=20&cp=660", validIds);
  assert.equal(badIv.ok, false);

  // bb distinto de 1
  const badBb = CpLib.parseAddParams("?add=azumarill&iv=0-15-15&lv=20&cp=660&bb=true", validIds);
  assert.equal(badBb.ok, false);

  // PC negativo o no entero
  const badCp = CpLib.parseAddParams("?add=azumarill&iv=0-15-15&lv=20&cp=-10", validIds);
  assert.equal(badCp.ok, false);
});

test("Pase de corrección: evaluateInstance() detecta legacy desde dex.json[row][5][2] y falta de IV/nivel en Liga Master", () => {
  const dexById = new Map(DEX_ROWS.map((r) => [r[0], r]));
  const rankingById = new Map(RANKING_SUPER.map((r) => [r.i, r]));
  const moveNameIdx = new Map();
  for (const [mid, m] of Object.entries(MOVES_META)) {
    moveNameIdx.set(m.n.toLowerCase(), mid);
    moveNameIdx.set(m.en.toLowerCase(), mid);
    moveNameIdx.set(mid.toLowerCase(), mid);
  }

  // Swampert con Hidrocañón (legacy confirmado en DEX_ROWS[3][5][2])
  const evSw = Engine.evaluateInstance(
    { instanceId: "sw1", speciesId: "swampert", cp: 1490, level: 19, iv: { atk: 0, def: 14, sta: 14 }, moves: { fast: "MUD_SHOT", charged: ["HYDRO_CANNON", "EARTHQUAKE"] } },
    { formatMeta: { slug: "super", cpLimit: 1500, isCup: false }, rankingById, dexById, dexNumMap: DEX_NUM_MAP, movesMeta: MOVES_META, moveNameIdx }
  );
  assert.equal(evSw.movesInfo.usesLegacyOwned, true);
  assert.deepEqual(evSw.movesInfo.ownedLegacyMoves, ["HYDRO_CANNON"]);

  // Liga Master sin IV/nivel -> insufficient_data (NO verificado)
  const evDialgaNoIv = Engine.evaluateInstance(
    { instanceId: "d1", speciesId: "dialga", cp: 4038, level: null, iv: { atk: null, def: null, sta: null }, moves: { fast: "DRAGON_BREATH", charged: ["IRON_HEAD"] } },
    { formatMeta: { slug: "master", cpLimit: 10000, isCup: false }, rankingById, dexById, dexNumMap: DEX_NUM_MAP, movesMeta: MOVES_META, moveNameIdx }
  );
  assert.equal(evDialgaNoIv.status, "insufficient_data");
  assert.equal(StatusLib.classifyTeamTwoAxes({ members: [evDialgaNoIv, evSw, evSw] }).eligibility, "NO VERIFICADO");
});

test("Pase de corrección: unverifiedCount sin duplicados y exclusión manual en buildTopTeams() y evaluateSubstitutions()", () => {
  const caja = CajaLib.createCajaStore({ storage: memStorage() });
  caja.load();
  caja.add({ instanceId: "a1", speciesId: "azumarill", cp: 1475, level: 44, iv: { atk: 0, def: 15, sta: 15 }, moves: { fast: "BUBBLE", charged: ["ICE_BEAM", "PLAY_ROUGH"] } });
  caja.add({ instanceId: "c1", speciesId: "clodsire", cp: 1460, level: 28, iv: { atk: 0, def: 14, sta: 13 }, moves: { fast: "POISON_STING", charged: ["EARTHQUAKE", "SLUDGE_BOMB"] } });
  caja.add({ instanceId: "s1", speciesId: "skarmory", cp: 1445, level: 25, iv: { atk: 1, def: 15, sta: 14 }, moves: { fast: "STEEL_WING", charged: ["SKY_ATTACK", "BRAVE_BIRD"] } });
  caja.add({ instanceId: "cr1", speciesId: "cramorant", cp: 1450, level: 24, iv: { atk: 2, def: 14, sta: 14 }, moves: { fast: "WATER_GUN", charged: ["SURF", "DRILL_PECK"] } });
  // Sin ataques -> needs_investment, debe contar en unverifiedCount una sola vez
  caja.add({ instanceId: "sw_no_mv", speciesId: "swampert", cp: 1490, level: 19, iv: { atk: 0, def: 14, sta: 14 }, moves: { fast: null, charged: [] } });

  const fmtCtx = { formatMeta: { slug: "super", cpLimit: 1500, isCup: false }, rankingList: RANKING_SUPER, dexRows: DEX_ROWS, movesMeta: MOVES_META, dexNumMap: DEX_NUM_MAP };
  const out = Engine.buildTopTeams(caja, fmtCtx, { excludedSpecies: "cramorant" });

  assert.equal(out.unverifiedCount, 1);
  assert.equal(out.teams.every((t) => t.members.every((m) => m.speciesId !== "cramorant")), true, "cramorant debe quedar excluido en buildTopTeams");

  // También debe quedar excluido en evaluateSubstitutions
  const subs = StatusLib.evaluateSubstitutions(out.teams[0], 0, caja, fmtCtx, Engine, { excludedSpecies: "cramorant" });
  assert.equal(subs.every((s) => s.candidate.speciesId !== "cramorant"), true, "cramorant debe quedar excluido en evaluateSubstitutions");

  // Etiquetas legibles en VivreGO Coach
  assert.equal(CoachLib.labelSources(["calculo_propio"]).includes("Cálculo propio"), true);
});

test("Pase de corrección: integridad de presupuestos (app.js < +500 B, app.css SHA-256 idéntico) y ausencia de textos técnicos", () => {
  const assetsDir = path.join(DIST_DIR, "assets");
  if (!fs.existsSync(assetsDir)) return;

  const files = fs.readdirSync(assetsDir);
  const appJs = files.find((f) => /^app\.[a-f0-9]+\.js$/.test(f));
  const appCss = files.find((f) => /^app\.[a-f0-9]+\.css$/.test(f));
  const mcJs = files.find((f) => /^mi-caja\.[a-f0-9]+\.js$/.test(f));
  const cbJs = files.find((f) => /^constructor\.[a-f0-9]+\.js$/.test(f));
  assert.ok(appJs && appCss && mcJs && cbJs);

  const jsBuf = fs.readFileSync(path.join(assetsDir, appJs));
  const cssBuf = fs.readFileSync(path.join(assetsDir, appCss));
  const cssHash = crypto.createHash("sha256").update(cssBuf).digest("hex").toUpperCase();

  assert.ok(jsBuf.length <= 450000, `app.js supera 450.000 B: ${jsBuf.length}`);
  assert.ok(jsBuf.length - BASELINE_APP_JS_BYTES < 500, `app.js creció >= 500 B: +${jsBuf.length - BASELINE_APP_JS_BYTES} B`);
  assert.equal(cssBuf.length, BASELINE_APP_CSS_BYTES, "app.css cambió de tamaño");
  assert.equal(cssHash, BASELINE_APP_CSS_SHA256, "app.css cambió de SHA-256");

  // Limpieza de textos técnicos visibles en los bundles de UI
  const mcTxt = fs.readFileSync(path.join(assetsDir, mcJs), "utf8");
  assert.equal(mcTxt.includes("Base para el futuro constructor"), false);
  assert.equal(mcTxt.includes("ID DE INSTANCIA"), false);
  assert.equal(mcTxt.includes("o speciesId"), false);

  const cbTxt = fs.readFileSync(path.join(assetsDir, cbJs), "utf8");
  assert.equal(cbTxt.includes("clave local:"), false);
  assert.equal(cbTxt.includes("(${out.dexSource})"), false);
});

test("Autocálculo de nivel desde IV + PC (inferLevelsFromCp)", () => {
  const azuBase = [112, 152, 225];
  const karpBase = [29, 85, 85];

  // Azumarill, nivel entero (44) -> 1 coincidencia exacta
  const cp44 = CpLib.calcCp(azuBase, [0, 15, 15], CpLib.cpm(44));
  const rInt = CpLib.inferLevelsFromCp(azuBase, { atk: 0, def: 15, sta: 15 }, cp44);
  assert.equal(rInt.ok, true);
  assert.equal(rInt.exactMatches.length, 1);
  assert.equal(rInt.exactMatches[0].level, 44);
  assert.equal(rInt.exactMatches[0].cp, cp44);
  assert.equal(rInt.exactMatches[0].diff, 0);
  assert.equal(rInt.nearMatches.length, 0);

  // Azumarill, nivel intermedio (44.5) -> 1 coincidencia exacta
  const cp445 = CpLib.calcCp(azuBase, [0, 15, 15], CpLib.cpm(44.5));
  const rHalf = CpLib.inferLevelsFromCp(azuBase, { atk: 0, def: 15, sta: 15 }, cp445);
  assert.equal(rHalf.ok, true);
  assert.equal(rHalf.exactMatches.length, 1);
  assert.equal(rHalf.exactMatches[0].level, 44.5);
  assert.equal(rHalf.nearMatches.length, 0);

  // Magikarp, PC 10 -> varias coincidencias exactas ordenadas ascendente
  const rKarp = CpLib.inferLevelsFromCp(karpBase, { atk: 0, def: 0, sta: 0 }, 10);
  assert.equal(rKarp.ok, true);
  assert.ok(rKarp.exactMatches.length >= 2, "Magikarp PC 10 debe devolver múltiples niveles");
  for (let i = 1; i < rKarp.exactMatches.length; i++) {
    assert.ok(rKarp.exactMatches[i].level > rKarp.exactMatches[i - 1].level);
  }
  assert.equal(rKarp.nearMatches.length, 0);

  // Azumarill, PC 1279 e IV 0/15/15 -> sugerencia cercana (±1 PC) si no hay exacta
  const rNear = CpLib.inferLevelsFromCp(azuBase, { atk: 0, def: 15, sta: 15 }, 1279);
  assert.equal(rNear.ok, true);
  if (rNear.exactMatches.length === 0) {
    assert.ok(rNear.nearMatches.length >= 1, "Debe ofrecer al menos una sugerencia cercana (±1 PC)");
    assert.ok(rNear.nearMatches.every((m) => Math.abs(m.cp - 1279) <= 1));
  } else {
    assert.equal(rNear.nearMatches.length, 0);
  }

  // Azumarill, PC 9999 -> sin coincidencias
  const rNone = CpLib.inferLevelsFromCp(azuBase, { atk: 0, def: 15, sta: 15 }, 9999);
  assert.equal(rNone.ok, true);
  assert.equal(rNone.exactMatches.length, 0);
  assert.equal(rNone.nearMatches.length, 0);

  // Entradas inválidas
  assert.equal(CpLib.inferLevelsFromCp(azuBase, { atk: 16, def: 15, sta: 15 }, 1000).ok, false);
  assert.equal(CpLib.inferLevelsFromCp(azuBase, { atk: 0, def: 15, sta: 15 }, -10).ok, false);
  assert.equal(CpLib.inferLevelsFromCp(azuBase, { atk: 0, def: 15, sta: 15 }, 1000.5).ok, false);
  assert.equal(CpLib.inferLevelsFromCp([0, 100, 100], { atk: 0, def: 15, sta: 15 }, 1000).ok, false);

  // Coincidencia exacta con fórmula CPM/PC del motor existente
  assert.equal(CpLib.calcCp(azuBase, [0, 15, 15], CpLib.cpm(44)), Engine.calcCp(azuBase, [0, 15, 15], Engine.cpm(44)));
});
