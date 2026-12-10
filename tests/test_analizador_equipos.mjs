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
    TY, TN, TC: {}, CH,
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
    `${src}\nglobalThis.__TEAM_API__ = { team, setTeamSel: (s) => { TEAM_SEL = s; } };`,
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
