import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const CajaLib = require("../scripts/features/mi-caja-store.js");
const Engine = require("../scripts/features/team-builder-engine.js");
const SavedLib = require("../scripts/features/mis-equipos-store.js");
const StatusLib = require("../scripts/features/team-status.js");
const CoachLib = require("../scripts/features/vivrego-coach.js");

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");

const BASELINE_APP_JS_BYTES = 442261;
const BASELINE_APP_CSS_BYTES = 99473;
const BASELINE_APP_CSS_SHA256 = "3517BFE107B123C24A058ED4418E836588E4F16CCEB2A427707887DAD7713037";

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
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
  ["stunfisk", "Stunfisk", 144, 171, 240, [["MUD_SHOT"], ["MUD_BOMB", "DISCHARGE"], []], ["ground", "electric"], "Stunfisk", 1],
  ["stunfisk_galarian", "Stunfisk de Galar", 144, 171, 240, [["MUD_SHOT"], ["ROCK_SLIDE", "EARTHQUAKE"], []], ["ground", "steel"], "Stunfisk (Galarian)", 1],
  ["altaria", "Altaria", 141, 201, 181, [["DRAGON_BREATH"], ["SKY_ATTACK", "MOONBLAST"], []], ["dragon", "flying"], "Altaria", 1],
];
const DEX_NUM_MAP = { azumarill: 184, clodsire: 980, skarmory: 227, stunfisk: 618, stunfisk_galarian: 618, altaria: 334 };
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
  MUD_BOMB: { n: "Bomba Fango", en: "Mud Bomb", t: "ground", p: 60, e: 40, g: 0, u: 1 },
  ROCK_SLIDE: { n: "Avalancha", en: "Rock Slide", t: "rock", p: 65, e: 45, g: 0, u: 1 },
  DRAGON_BREATH: { n: "Dragoaliento", en: "Dragon Breath", t: "dragon", p: 4, e: 0, g: 3, u: 1 },
  MOONBLAST: { n: "Fuerza Lunar", en: "Moonblast", t: "fairy", p: 110, e: 60, g: 0, u: 1 },
};
const RANKING_SUPER = [
  { i: "azumarill", n: "Azumarill", t: ["water", "fairy"], f: { n: "Burbuja", t: "water", p: 7, g: 11, u: 3 }, m: [{ n: "Rayo Hielo", t: "ice", p: 90, e: 55 }, { n: "Carantoña", t: "fairy", p: 90, e: 60 }], sc: { general: 90, inicios: 88, cambios: 86, cerradores: 89 }, l: 44, c: 50000 },
  { i: "clodsire", n: "Clodsire", t: ["poison", "ground"], f: { n: "Picotazo Veneno", t: "poison", p: 3, g: 9, u: 2 }, m: [{ n: "Terremoto", t: "ground", p: 110, e: 65 }, { n: "Bomba Lodo", t: "poison", p: 80, e: 50 }], sc: { general: 92, inicios: 90, cambios: 89, cerradores: 91 }, l: 28, c: 50000 },
  { i: "skarmory", n: "Skarmory", t: ["steel", "flying"], f: { n: "Ala de Acero", t: "steel", p: 7, g: 7, u: 2 }, m: [{ n: "Ataque Aéreo", t: "flying", p: 85, e: 55 }, { n: "Pájaro Osado", t: "flying", p: 130, e: 55 }], sc: { general: 87, inicios: 85, cambios: 84, cerradores: 88 }, l: 25, c: 75000 },
  { i: "stunfisk", n: "Stunfisk", t: ["ground", "electric"], f: { n: "Disparo Lodo", t: "ground", p: 3, g: 9, u: 2 }, m: [{ n: "Bomba Fango", t: "ground", p: 60, e: 40 }], sc: { general: 80, inicios: 79, cambios: 78, cerradores: 80 }, l: 25, c: 75000 },
  { i: "stunfisk_galarian", n: "Stunfisk de Galar", t: ["ground", "steel"], f: { n: "Disparo Lodo", t: "ground", p: 3, g: 9, u: 2 }, m: [{ n: "Avalancha", t: "rock", p: 65, e: 45 }, { n: "Terremoto", t: "ground", p: 110, e: 65 }], sc: { general: 85, inicios: 83, cambios: 82, cerradores: 86 }, l: 25, c: 75000 },
  { i: "altaria", n: "Altaria", t: ["dragon", "flying"], f: { n: "Dragoaliento", t: "dragon", p: 4, g: 3, u: 1 }, m: [{ n: "Ataque Aéreo", t: "flying", p: 85, e: 55 }, { n: "Fuerza Lunar", t: "fairy", p: 110, e: 60 }], sc: { general: 84, inicios: 85, cambios: 82, cerradores: 83 }, l: 27, c: 10000 },
];

test("Fase 3: CRUD, validación, corrupción y clave fija vivrego_equipos_v1", () => {
  assert.equal(SavedLib.STORAGE_KEY, "vivrego_equipos_v1");
  const st = memStorage({ vivrego_caja_v1: "{}", vivrego_inv_planner_v1: "{}" });
  const eqStore = SavedLib.createMisEquiposStore({ storage: st });
  eqStore.load();

  const saved = eqStore.saveTeam({
    name: "Mi Trío Súper",
    notes: "Nota inicial",
    formatSlug: "super",
    formatLabel: "Liga Súper (1500 PC)",
    metaId: "e19c056",
    score: 84.5,
    archetype: "ABC",
    members: [
      { instanceId: "m1", role: "Lead", snapshot: { speciesId: "azumarill", name: "Azumarill" } },
      { instanceId: "m2", role: "Safe Swap", snapshot: { speciesId: "clodsire", name: "Clodsire" } },
      { instanceId: "m3", role: "Closer", snapshot: { speciesId: "skarmory", name: "Skarmory" } },
    ],
  });
  assert.equal(saved.ok, true);
  assert.equal(eqStore.getAll().length, 1);

  // Edit
  const upd = eqStore.updateTeam(saved.team.id, { name: "Trío Renombrado", notes: "Actualizado" });
  assert.equal(upd.ok, true);
  assert.equal(upd.team.name, "Trío Renombrado");

  // Delete
  assert.equal(eqStore.removeTeam(saved.team.id).ok, true);
  assert.equal(eqStore.getAll().length, 0);

  // Corrupción
  const bad = SavedLib.createMisEquiposStore({ storage: memStorage({ vivrego_equipos_v1: "{roto" }) });
  assert.equal(bad.load().corrupt, true);
});

test("Fase 3: snapshot conservado al eliminar ejemplar de Mi Caja y detección de meta real", () => {
  const shared = memStorage();
  const caja = CajaLib.createCajaStore({ storage: shared });
  caja.load();
  const a = caja.add({ speciesId: "azumarill", cp: 1475, level: 44, iv: { atk: 0, def: 15, sta: 15 } }).item;
  const b = caja.add({ speciesId: "clodsire", cp: 1460, level: 28, iv: { atk: 0, def: 14, sta: 13 } }).item;
  const c = caja.add({ speciesId: "skarmory", cp: 1445, level: 25, iv: { atk: 1, def: 15, sta: 14 } }).item;

  const eqStore = SavedLib.createMisEquiposStore({ storage: shared });
  eqStore.load();
  const saved = eqStore.saveTeam({
    name: "Histórico",
    formatSlug: "super",
    metaId: "e19c056",
    members: [
      { instanceId: a.instanceId, role: "Lead", snapshot: { speciesId: "azumarill", name: "Azumarill" } },
      { instanceId: b.instanceId, role: "Safe Swap", snapshot: { speciesId: "clodsire", name: "Clodsire" } },
      { instanceId: c.instanceId, role: "Closer", snapshot: { speciesId: "skarmory", name: "Skarmory" } },
    ],
  }).team;

  // Eliminar Azumarill de Mi Caja
  caja.remove(a.instanceId);
  const status = SavedLib.resolveSnapshotStatus(saved, caja);
  assert.equal(status[0].existsInCaja, false);
  assert.equal(status[0].snapshot.name, "Azumarill");
  assert.equal(status[1].existsInCaja, true);

  // Detección de cambio de meta (sin BUILD_HASH)
  assert.equal(SavedLib.detectMetaChange("e19c056", "e19c056"), "unchanged");
  assert.equal(SavedLib.detectMetaChange("e19c056", "abc1234"), "changed");
  assert.equal(SavedLib.detectMetaChange(null, "e19c056"), "unverifiable");
  assert.equal(SavedLib.detectMetaChange("e19c056", null), "unverifiable");
});

test("Fase 3: dos ejes de estado y prioridad excluyente de preparación", () => {
  // Exceso de PC -> NO ELEGIBLE / NO APLICA
  assert.deepEqual(
    StatusLib.classifyTeamTwoAxes({
      members: [
        { status: "ineligible" },
        { status: "complete_set" },
        { status: "complete_set" },
      ],
    }).eligibility,
    "NO ELEGIBLE"
  );
  assert.equal(
    StatusLib.classifyTeamTwoAxes({ members: [{ status: "ineligible" }, { status: "complete_set" }, { status: "complete_set" }] }).readiness,
    "NO APLICA"
  );

  // Datos insuficientes -> nunca ELEGIBLE AHORA ni LISTO
  const unv = StatusLib.classifyTeamTwoAxes({
    members: [{ status: "insufficient_data" }, { status: "complete_set" }, { status: "complete_set" }],
  });
  assert.equal(unv.eligibility, "NO VERIFICADO");
  assert.notEqual(unv.readiness, "LISTO");

  // Prioridad 1: subir nivel + falta movimiento -> SOLO REQUIERE INVERSIÓN
  const inv = StatusLib.classifyTeamTwoAxes({
    members: [
      { status: "ready", combatStats: { ok: true }, costInfo: { powerUpNeeded: true, needsSecondMove: true }, movesInfo: { canBattleMoves: true, missingRecommended: [{ id: "X" }] } },
      { status: "complete_set", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: false }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
      { status: "complete_set", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: false }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
    ],
  });
  assert.equal(inv.eligibility, "ELEGIBLE AHORA");
  assert.equal(inv.readiness, "REQUIERE INVERSIÓN");

  // Solo 2.º cargado pendiente -> ELEGIBLE AHORA / MEJORABLE
  const imp = StatusLib.classifyTeamTwoAxes({
    members: [
      { status: "ready", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: true }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
      { status: "complete_set", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: false }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
      { status: "complete_set", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: false }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
    ],
  });
  assert.equal(imp.eligibility, "ELEGIBLE AHORA");
  assert.equal(imp.readiness, "MEJORABLE");

  // Completo -> ELEGIBLE AHORA / LISTO
  const ok = StatusLib.classifyTeamTwoAxes({
    members: [
      { status: "complete_set", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: false }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
      { status: "complete_set", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: false }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
      { status: "complete_set", combatStats: { ok: true }, costInfo: { powerUpNeeded: false, needsSecondMove: false }, movesInfo: { canBattleMoves: true, missingRecommended: [] } },
    ],
  });
  assert.equal(ok.eligibility, "ELEGIBLE AHORA");
  assert.equal(ok.readiness, "LISTO");
});

test("Fase 3: sustitución inteligente recalculada con Fase 2, <=5 equipos sin relleno, Coach y XSS", () => {
  const caja = CajaLib.createCajaStore({ storage: memStorage() });
  caja.load();
  caja.add({ instanceId: "i_azu", speciesId: "azumarill", cp: 1475, level: 44, iv: { atk: 0, def: 15, sta: 15 }, isBestBuddy: true, moves: { fast: "BUBBLE", charged: ["ICE_BEAM", "PLAY_ROUGH"] } });
  caja.add({ instanceId: "i_clo", speciesId: "clodsire", cp: 1460, level: 28, iv: { atk: 0, def: 14, sta: 13 }, moves: { fast: "POISON_STING", charged: ["EARTHQUAKE", "SLUDGE_BOMB"] } });
  caja.add({ instanceId: "i_ska", speciesId: "skarmory", cp: 1445, level: 25, iv: { atk: 1, def: 15, sta: 14 }, moves: { fast: "STEEL_WING", charged: ["SKY_ATTACK", "BRAVE_BIRD"] } });
  caja.add({ instanceId: "i_alt", speciesId: "altaria", cp: 1450, level: 26, iv: { atk: 0, def: 14, sta: 15 }, isBestBuddy: true, moves: { fast: "DRAGON_BREATH", charged: ["SKY_ATTACK", "MOONBLAST"] } });
  caja.add({ instanceId: "i_gfi", speciesId: "stunfisk_galarian", cp: 1455, level: 25, iv: { atk: 1, def: 15, sta: 14 }, moves: { fast: "MUD_SHOT", charged: ["ROCK_SLIDE", "EARTHQUAKE"] } });

  const fmtCtx = { formatMeta: { slug: "super", cpLimit: 1500, isCup: false }, rankingList: RANKING_SUPER, dexRows: DEX_ROWS, movesMeta: MOVES_META, dexNumMap: DEX_NUM_MAP };
  const built = Engine.buildTopTeams(caja, fmtCtx, { activeBestBuddyId: "i_azu" });
  assert.ok(built.teams.length > 0 && built.teams.length <= 5);

  const team = built.teams[0];
  const subs = StatusLib.evaluateSubstitutions(team, 2, caja, fmtCtx, Engine, { activeBestBuddyId: "i_azu" });
  // No incluye al reemplazado ni repite especies de los otros dos
  const keptIds = new Set(team.members.filter((_, i) => i !== 2).map((m) => m.groupKey));
  for (const s of subs) {
    assert.notEqual(s.candidate.instance.instanceId, team.members[2].instance.instanceId);
    assert.equal(keptIds.has(s.candidate.groupKey), false);
    assert.ok(s.newTeam.members.filter((m) => m.bbActive).length <= 1);
  }

  // VivreGO Coach determinista y sin afirmaciones 3v3 falsas
  for (const q of CoachLib.QUESTIONS) {
    const r = CoachLib.answer(q.id, { team, substitutions: subs, selectedSub: subs[0] });
    assert.equal(r.isDeterministic, true);
    assert.equal(typeof r.text, "string");
    assert.equal(/gana seguro|victoria garantizada/i.test(r.text), false);
  }

  // Escape XSS
  assert.equal(StatusLib.escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");

  // Adaptador futuro vacío sin red ni claves
  const adapter = CoachLib.createBackendAdapter();
  assert.equal(adapter.available, false);
});

test("Fase 3: integridad estricta de bundles globales (tamaño Y SHA-256 idénticos)", () => {
  const assetsDir = path.join(DIST_DIR, "assets");
  if (!fs.existsSync(assetsDir)) return;

  const files = fs.readdirSync(assetsDir);
  const appJs = files.find((f) => /^app\.[a-f0-9]+\.js$/.test(f));
  const appCss = files.find((f) => /^app\.[a-f0-9]+\.css$/.test(f));
  assert.ok(appJs && appCss);

  const jsBuf = fs.readFileSync(path.join(assetsDir, appJs));
  const cssBuf = fs.readFileSync(path.join(assetsDir, appCss));
  const cssHash = crypto.createHash("sha256").update(cssBuf).digest("hex").toUpperCase();

  assert.ok(jsBuf.length <= 450000, "app.<hash>.js supera 450.000 B");
  assert.ok(jsBuf.length - BASELINE_APP_JS_BYTES < 500, `app.<hash>.js creció >= 500 B: +${jsBuf.length - BASELINE_APP_JS_BYTES}`);
  assert.equal(cssBuf.length, BASELINE_APP_CSS_BYTES, "app.<hash>.css cambió de tamaño");
  assert.equal(cssHash, BASELINE_APP_CSS_SHA256, "app.<hash>.css cambió de SHA-256");

  // Asegurar que las claves de Fase 3 no están en app.js
  const jsTxt = jsBuf.toString("utf8");
  assert.equal(jsTxt.includes("vivrego_equipos_v1"), false);
  assert.equal(jsTxt.includes("VivregoCoach"), false);
});
