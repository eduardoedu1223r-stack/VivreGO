/**
 * Pruebas unitarias offline para el Analizador de Equipo (scripts/js/03-team-analyzer.js).
 * Verifica ritmo de energía/turnos, amenazas 1v1 sin respuesta y balance de reemplazo.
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

function loadTeamAnalyzer() {
  const src = fs.readFileSync(TEAM_JS_PATH, "utf8");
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

  const sandbox = {
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    Set,
    Map,
    JSON,
    TY,
    TN,
    TC: {},
    CH,
    DOUBLE_WEAK_MIN: 2.55,
    DOUBLE_WEAK_LABEL: "×2,56",
    isDoubleWeak: (v) => v >= 2.55,
    mx: (a, d) =>
      d.reduce(
        (m, x) =>
          CH[a][0].includes(x) ? m * 1.6 : CH[a][1].includes(x) ? m * 0.625 : CH[a][2].includes(x) ? m * 0.390625 : m,
        1
      ),
    esc: (s) => String(s ?? ""),
    tn: (a) => a.join(" / "),
    $: () => null,
    DEX: [
      ["azumarill", "Azumarill", 112, 152, 225],
      ["stunfisk_galarian", "Stunfisk de Galar", 144, 171, 240],
      ["bastiodon", "Bastiodon", 94, 286, 155],
      ["medicham", "Medicham", 121, 152, 155],
      ["sableye", "Sableye", 141, 136, 137],
    ],
    DATA: {},
    META_TEAMS: {},
    TEAM_SEL: [null, null, null],
    location: { href: "https://vivrego.test/#equipo" },
  };

  const wrapped = `
    ${src}
    globalThis.__TEAM_API__ = {
      evaluateMemberEnergyAndRole,
      getMatchupRating,
      evaluate1v1Outcome,
      analyzeTeamThreats1v1,
      evaluateReplacementTradeoff,
    };
  `;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(wrapped, ctx, { filename: "scripts/js/03-team-analyzer.js" });
  return ctx.__TEAM_API__;
}

const api = loadTeamAnalyzer();

test("Evaluación de ritmo de energía y turnos desde cooldown/500", () => {
  // Disparo Lodo (cooldown 1000ms -> u=2, g=9 -> 4.5 E/turno) + Avalancha (45 E -> 5 rápidos = 10 turnos)
  const fastSpammer = {
    i: "stunfisk_galarian",
    n: "Stunfisk de Galar",
    t: ["ground", "steel"],
    f: { n: "Disparo Lodo", t: "ground", g: 9, u: Math.max(1, Math.round(1000 / 500)), p: 3 },
    m: [
      { n: "Avalancha", t: "rock", p: 65, e: 45 },
      { n: "Terremoto", t: "ground", p: 110, e: 65 },
    ],
    sc: { general: 92, inicios: 88, cambios: 90, cerradores: 89 },
  };
  const erFast = api.evaluateMemberEnergyAndRole(fastSpammer);
  assert.equal(erFast.ept, 4.5);
  assert.equal(erFast.turnsToFirst, 10);
  assert.equal(erFast.energyLabel, "Generación rápida");

  // Antiaéreo (cooldown 1500ms -> u=3, g=8 -> 2.67 E/turno) + Roca Afilada (55 E -> 7 rápidos = 21 turnos)
  const slowTank = {
    i: "bastiodon",
    n: "Bastiodon",
    t: ["rock", "steel"],
    f: { n: "Antiaéreo", t: "rock", g: 8, u: Math.max(1, Math.round(1500 / 500)), p: 12 },
    m: [{ n: "Roca Afilada", t: "rock", p: 100, e: 55 }],
    sc: { general: 85, inicios: 78, cambios: 70, cerradores: 86 },
  };
  const erSlow = api.evaluateMemberEnergyAndRole(slowTank);
  assert.equal(erSlow.ept, 2.67);
  assert.equal(erSlow.turnsToFirst, 21);
  assert.equal(erSlow.energyLabel, "Carga lenta / Alto impacto");
});

test("Detección de amenaza 1v1 sin respuesta (0 respuestas) con rating de PvPoke", () => {
  const bastiodon = {
    i: "bastiodon",
    n: "Bastiodon",
    t: ["rock", "steel"],
    f: { n: "Antiaéreo", t: "rock", g: 8, u: 3, p: 12 },
    m: [{ n: "Roca Afilada", t: "rock", p: 100, e: 55 }],
    mu: { medicham: 210, azumarill: 380 },
  };
  const stunfisk = {
    i: "stunfisk_galarian",
    n: "Stunfisk de Galar",
    t: ["ground", "steel"],
    f: { n: "Disparo Lodo", t: "ground", g: 9, u: 2, p: 3 },
    m: [{ n: "Avalancha", t: "rock", p: 65, e: 45 }],
    mu: { medicham: 320 },
  };
  const registeel = {
    i: "registeel",
    n: "Registeel",
    t: ["steel"],
    f: { n: "Fijar Blanco", t: "normal", g: 5, u: 1, p: 1 },
    m: [{ n: "Onda Certera", t: "fighting", p: 150, e: 75 }],
    mu: { medicham: 290 },
  };
  const medichamThreat = {
    i: "medicham",
    n: "Medicham",
    t: ["fighting", "psychic"],
    f: { n: "Contraataque", t: "fighting", g: 7, u: 2, p: 8 },
    m: [{ n: "Puño Hielo", t: "ice", p: 55, e: 40 }],
    mu: { bastiodon: 790, stunfisk_galarian: 680, registeel: 710 },
  };

  const trio = [bastiodon, stunfisk, registeel];
  const threats = api.analyzeTeamThreats1v1(trio, [medichamThreat, ...trio]);
  assert.equal(threats.length, 1);
  assert.equal(threats[0].p.i, "medicham");
  assert.equal(threats[0].unanswered, true);
  assert.equal(threats[0].winners.length, 0);
  assert.equal(threats[0].losers.length, 3);
});

test("Balance y justificación de sugerencia de reemplazo (trade-offs)", () => {
  const bastiodon = {
    i: "bastiodon",
    n: "Bastiodon",
    t: ["rock", "steel"],
    f: { n: "Antiaéreo", t: "rock", g: 8, u: 3, p: 12 },
    m: [{ n: "Roca Afilada", t: "rock", p: 100, e: 55 }],
    mu: { medicham: 210 },
  };
  const azumarill = {
    i: "azumarill",
    n: "Azumarill",
    t: ["water", "fairy"],
    f: { n: "Burbuja", t: "water", g: 11, u: 3, p: 7 },
    m: [{ n: "Rayo Hielo", t: "ice", p: 90, e: 55 }],
    mu: { medicham: 470 },
  };
  const registeel = {
    i: "registeel",
    n: "Registeel",
    t: ["steel"],
    f: { n: "Fijar Blanco", t: "normal", g: 5, u: 1, p: 1 },
    m: [{ n: "Onda Certera", t: "fighting", p: 150, e: 75 }],
    mu: { medicham: 290 },
  };
  const sableye = {
    i: "sableye",
    n: "Sableye",
    t: ["dark", "ghost"],
    f: { n: "Garra Umbría", t: "ghost", g: 8, u: 2, p: 6 },
    m: [{ n: "Juego Sucio", t: "dark", p: 70, e: 45 }],
    mu: { medicham: 640 },
    rk: 12,
  };
  const medichamThreat = {
    i: "medicham",
    n: "Medicham",
    t: ["fighting", "psychic"],
    f: { n: "Contraataque", t: "fighting", g: 7, u: 2, p: 8 },
    m: [{ n: "Puño Hielo", t: "ice", p: 55, e: 40 }],
  };

  const trio = [bastiodon, azumarill, registeel];
  const threats = api.analyzeTeamThreats1v1(trio, [medichamThreat, ...trio]);
  const diff = api.evaluateReplacementTradeoff(trio, 2, sableye, threats);

  assert.ok(diff.coveredThreats.includes("Medicham"));
  assert.ok(diff.oldWk.includes("fighting"));
  assert.ok(!diff.newWk.includes("fighting"), "Reemplazar Registeel por Sableye debe eliminar debilidad compartida a Lucha");
  assert.match(diff.justification, /Sustituir a Registeel por Sableye/);
  assert.match(diff.justification, /Medicham/);
});
