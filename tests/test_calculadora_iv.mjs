/**
 * Suite de pruebas automáticas para la Calculadora de Rango PvP de VivreGO.
 *
 * Ejecución manual (requiere Node.js >= 18):
 *   node --test tests/test_calculadora_iv.mjs
 *
 * Extrae y ejecuta el código real de `scripts/js/06-iv-calculator.js` en un contexto VM
 * aislado para verificar las fórmulas float32 (`Math.fround`), ligas, pisos de IV,
 * casos borde y enlaces compartidos `#iv=...` sin duplicar la lógica.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const IV_CALC_PATH = path.join(ROOT, "scripts", "js", "06-iv-calculator.js");
const DEX_PATH = path.join(ROOT, "dist", "data", "dex.json");

function createStubElement(id, initialValue = "") {
  return {
    id,
    value: initialValue,
    checked: false,
    hidden: false,
    innerHTML: "",
    textContent: "",
    options: [],
    style: {},
    dataset: {},
    attributes: {},
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    getAttribute(k) {
      return this.attributes[k] ?? null;
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    scrollIntoView() {},
    classList: {
      toggle() {},
    },
  };
}

function loadCalculatorFromSource() {
  assert.ok(fs.existsSync(IV_CALC_PATH), "No se encontró el módulo fuente scripts/js/06-iv-calculator.js");
  const calcSource = fs.readFileSync(IV_CALC_PATH, "utf8");
  assert.ok(
    calcSource.includes("/* CALCULADORA DE RANGO PVP (PRECISIÓN FLOAT32) */"),
    "No se encontró el encabezado de la Calculadora IV en scripts/js/06-iv-calculator.js"
  );

  const elements = {
    dq: createStubElement("dq", ""),
    dres: createStubElement("dres", ""),
    ivr: createStubElement("ivr", ""),
    a: createStubElement("a", "15"),
    dd: createStubElement("dd", "15"),
    p: createStubElement("p", "15"),
    miniv: createStubElement("miniv", "0"),
    xl: Object.assign(createStubElement("xl", ""), { checked: true }),
    bb: Object.assign(createStubElement("bb", ""), { checked: false }),
  };
  elements.miniv.options = ["0", "2", "6", "10", "12"].map((v) => ({ value: v }));

  const sandbox = {
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    JSON,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    isNaN,
    requestAnimationFrame: (fn) => fn(),
    location: { href: "https://vivrego.test/#iv" },
    resolveSiteHref: (h) => h,
    document: { querySelectorAll: () => [] },
    $: (id) => elements[id] || null,
    esc: (s) => String(s ?? ""),
    safeNum: (v) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? String(Number(v)) : "–"),
    fmt: (n) => Number(n).toLocaleString("es"),
    norm: (s) =>
      String(s ?? "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, ""),
    DEX_STATE: "ready",
    DEX: [
      ["azumarill", "Azumarill", 112, 152, 225],
      ["medicham", "Medicham", 121, 152, 155],
      ["stunfisk_galarian", "Stunfisk de Galar", 144, 171, 240],
      ["umbreon", "Umbreon", 126, 240, 216],
      ["dialga", "Dialga", 275, 211, 205],
      ["mewtwo", "Mewtwo", 300, 182, 214],
    ],
  };

  const wrapped = `
    ${calcSource}
    globalThis.__IV_API__ = {
      F32, CPI, cpm, LV, calcCp, statProd, league, realStatsAt,
      calcPowerUpCost, sortIvRows, ivcalc,
      buildIvShareUrl, applySharedIvSpec,
      pick, renderDropdown, selectPokemon,
      getAcList: () => AC_LIST,
      getSelId: () => SEL_ID,
      setSelId: (id) => { SEL_ID = id; },
      getLastLg: () => LAST_ACTIVE_IV_LG,
      getState: () => ({
        IV_MODIFIER,
        IV_CUR_LVL,
        IV_SUMMARY_OPEN,
        IV_TOP_N,
        IV_SORT,
        IV_CMP_A,
        IV_CMP_B,
        LAST_ACTIVE_IV_LG,
      }),
      setState: (patch) => {
        if (patch.IV_MODIFIER !== undefined) IV_MODIFIER = patch.IV_MODIFIER;
        if (patch.IV_CUR_LVL !== undefined) IV_CUR_LVL = patch.IV_CUR_LVL;
        if (patch.IV_TOP_N !== undefined) IV_TOP_N = patch.IV_TOP_N;
        if (patch.IV_SORT !== undefined) IV_SORT = patch.IV_SORT;
        if (patch.IV_CMP_A !== undefined) IV_CMP_A = patch.IV_CMP_A;
        if (patch.IV_CMP_B !== undefined) IV_CMP_B = patch.IV_CMP_B;
        if (patch.LAST_ACTIVE_IV_LG !== undefined) LAST_ACTIVE_IV_LG = patch.LAST_ACTIVE_IV_LG;
      },
    };
  `;

  const ctx = vm.createContext(sandbox);
  vm.runInContext(wrapped, ctx, { filename: "scripts/js/06-iv-calculator.js" });
  return { api: ctx.__IV_API__, elements, sandbox };
}

const { api, elements, sandbox } = loadCalculatorFromSource();

test("Consistencia con dist/data/dex.json cuando el build está presente", () => {
  if (!fs.existsSync(DEX_PATH)) {
    return;
  }
  const dex = JSON.parse(fs.readFileSync(DEX_PATH, "utf8"));
  const byId = new Map(dex.map((row) => [row[0], row]));
  const expectedBase = {
    azumarill: [112, 152, 225],
    medicham: [121, 152, 155],
    stunfisk_galarian: [144, 171, 240],
    umbreon: [126, 240, 216],
    dialga: [275, 211, 205],
  };
  for (const [speciesId, stats] of Object.entries(expectedBase)) {
    const row = byId.get(speciesId);
    assert.ok(row, `Falta la especie ${speciesId} en dist/data/dex.json`);
    assert.deepEqual(row.slice(2, 5), stats, `Estadísticas base distintas para ${speciesId}`);
  }
});

test("Liga Super (1500 PC): Azumarill con XL (Nv. 50) y sin XL (Nv. 40)", () => {
  const azumarill = [112, 152, 225];

  const conXl = api.league(azumarill, 1500, [0, 15, 15], 50, 0);
  assert.equal(conXl.n, 4096);
  assert.equal(conXl.rank, 1);
  assert.equal(conXl.me.l, 45.5);
  assert.equal(conXl.me.cp, 1499);
  assert.equal(conXl.me.p, 2451821.5);

  const sinXl = api.league(azumarill, 1500, [8, 15, 15], 40, 0);
  assert.equal(sinXl.n, 4096);
  assert.equal(sinXl.rank, 1);
  assert.equal(sinXl.me.l, 40);
  assert.equal(sinXl.me.cp, 1500);
  assert.equal(sinXl.me.p, 2365611.75);
});

test("Liga Super (1500 PC): Medicham con XL (Nv. 50) y con XL + Mejor Compañero (Nv. 51)", () => {
  const medicham = [121, 152, 155];

  const conXl = api.league(medicham, 1500, [5, 15, 15], 50, 0);
  assert.equal(conXl.rank, 1);
  assert.equal(conXl.me.l, 50);
  assert.equal(conXl.me.cp, 1499);
  assert.equal(conXl.me.p, 2109813.5);

  const conMc = api.league(medicham, 1500, [4, 15, 14], 51, 0);
  assert.equal(conMc.me.l, 51);
  assert.equal(conMc.me.cp, 1500);
  assert.equal(conMc.me.p, 2118052);
  assert.equal(conMc.rank, 3);
  assert.deepEqual(
    { a: conMc.best.a, d: conMc.best.d, h: conMc.best.h, l: conMc.best.l, cp: conMc.best.cp, p: conMc.best.p },
    { a: 4, d: 15, h: 15, l: 50.5, cp: 1496, p: 2120388.25 }
  );
});

test("Liga Super y Ultra (Nv. 51): Stunfisk de Galar y Umbreon", () => {
  const stunfiskG = [144, 171, 240];
  const stGl = api.league(stunfiskG, 1500, [0, 12, 15], 50, 0);
  assert.equal(stGl.rank, 1);
  assert.equal(stGl.best.l, 27);
  assert.equal(stGl.best.cp, 1498);
  assert.equal(stGl.best.p, 2247427);

  const stUl = api.league(stunfiskG, 2500, [15, 15, 15], 51, 0);
  assert.equal(stUl.rank, 1);
  assert.equal(stUl.me.l, 51);
  assert.equal(stUl.me.cp, 2474);
  assert.equal(stUl.me.p, 4543288.5);

  const umbreon = [126, 240, 216];
  const umGl = api.league(umbreon, 1500, [0, 15, 15], 50, 0);
  assert.equal(umGl.rank, 1);
  assert.equal(umGl.best.l, 27.5);
  assert.equal(umGl.best.cp, 1500);
  assert.equal(umGl.best.p, 2538669);

  const umUl = api.league(umbreon, 2500, [15, 15, 15], 51, 0);
  assert.equal(umUl.rank, 1);
  assert.equal(umUl.me.l, 51);
  assert.equal(umUl.me.cp, 2445);
  assert.equal(umUl.me.p, 5009745.5);
});

test("Liga Master (Sin límite): Dialga Nv. 50, Nv. 51 y comparación 15/14/12 vs 15/15/15", () => {
  const dialga = [275, 211, 205];

  const ml50 = api.league(dialga, Infinity, [15, 15, 15], 50, 0);
  assert.equal(ml50.rank, 1);
  assert.equal(ml50.me.l, 50);
  assert.equal(ml50.me.cp, 4565);
  assert.equal(ml50.me.p, 8515163);

  const ml51 = api.league(dialga, Infinity, [15, 15, 15], 51, 0);
  assert.equal(ml51.rank, 1);
  assert.equal(ml51.me.l, 51);
  assert.equal(ml51.me.cp, 4620);
  assert.equal(ml51.me.p, 8663631);

  const mlSub = api.league(dialga, Infinity, [15, 14, 12], 50, 0);
  assert.equal(mlSub.rank, 33);
  assert.equal(mlSub.me.cp, 4524);
  assert.equal(mlSub.me.p, 8385338.5);

  const c50 = api.cpm(50);
  const hundoStats = api.realStatsAt(dialga, [15, 15, 15], c50);
  const subStats = api.realStatsAt(dialga, [15, 14, 12], c50);
  assert.equal(subStats.a - hundoStats.a, 0);
  assert.equal(subStats.d - hundoStats.d, api.F32(189.06748962402344) - api.F32(189.9077911376953));
  assert.equal(subStats.h - hundoStats.h, -2);
});

test("Pisos de IV (miniv): 0, 2, 6, 10 y 12", () => {
  const azumarill = [112, 152, 225];
  for (const miniv of [0, 2, 6, 10, 12]) {
    const r = api.league(azumarill, 1500, [0, 15, 15], 50, miniv);
    assert.ok(r !== null);
    assert.equal(r.n, (16 - miniv) ** 3);
    assert.ok(r.best.a >= miniv && r.best.d >= miniv && r.best.h >= miniv);
    if (miniv === 0) {
      assert.ok(r.me);
      assert.equal(r.rank, 1);
    } else {
      assert.equal(r.me, undefined);
      assert.equal(r.rank, 0);
    }
  }
});

test("Tope de PC inalcanzable devuelve null sin lanzar errores", () => {
  const mewtwo = [300, 182, 214];
  const r = api.league(mewtwo, 10, [0, 0, 0], 50, 0);
  assert.equal(r, null);
});

test("Piso mínimo de PS (10) y PC (10) en estadísticas mínimas", () => {
  const c1 = api.cpm(1);
  assert.equal(api.calcCp([0, 0, 0], [0, 0, 0], c1), 10);
  const st = api.realStatsAt([0, 0, 0], [0, 0, 0], c1);
  assert.equal(st.h, 10);
  assert.equal(st.p, 0);
});

test("Empates en statProd: mismo rank y desempate de best por mayor cp y mayor a", () => {
  const especieBase1 = [90, 74, 1];
  const r15 = api.league(especieBase1, 52, [15, 15, 15], 50, 14);
  const r14 = api.league(especieBase1, 52, [15, 15, 14], 50, 14);

  assert.equal(r15.n, 8);
  assert.equal(r15.me.l, 7.5);
  assert.equal(r14.me.l, 7.5);
  assert.equal(r15.me.p, 12277.048828125);
  assert.equal(r14.me.p, 12277.048828125);
  assert.equal(r15.rank, 1);
  assert.equal(r14.rank, 1);

  assert.equal(r15.me.cp, 52);
  assert.equal(r14.me.cp, 50);
  assert.ok(r15.me.cp > r14.me.cp);

  assert.deepEqual([r14.best.a, r14.best.d, r14.best.h], [15, 15, 15]);
  assert.equal(r14.best.cp, 52);

  const idx15 = r14.top.findIndex((x) => x.a === 15 && x.d === 15 && x.h === 15);
  const idx14 = r14.top.findIndex((x) => x.a === 15 && x.d === 15 && x.h === 14);
  assert.equal(idx15, 0);
  assert.equal(idx14, 1);
  assert.ok(idx15 < idx14);
});

test("Enlaces compartidos (#iv=...): serialización y parseo redondo con buildIvShareUrl y applySharedIvSpec", () => {
  api.setSelId("azumarill");
  elements.a.value = "8";
  elements.dd.value = "15";
  elements.p.value = "15";
  elements.miniv.value = "6";
  elements.xl.checked = false;
  elements.bb.checked = true;

  const url = api.buildIvShareUrl("ultra");
  assert.equal(url, "https://vivrego.test/#iv=ultra:azumarill:8-15-15?min=6&xl=0&bb=1");

  // Reiniciar estado antes de aplicar el enlace
  api.setSelId(null);
  elements.a.value = "15";
  elements.dd.value = "15";
  elements.p.value = "15";
  elements.miniv.value = "0";
  elements.xl.checked = true;
  elements.bb.checked = false;

  api.applySharedIvSpec({ lg: "ultra", sid: "azumarill", ivs: [8, 15, 15] }, { min: "6", xl: "0", bb: "1" });
  assert.equal(api.getSelId(), "azumarill");
  assert.equal(api.getLastLg(), "ultra");
  assert.equal(elements.a.value, "8");
  assert.equal(elements.dd.value, "15");
  assert.equal(elements.p.value, "15");
  assert.equal(elements.miniv.value, "6");
  assert.equal(elements.xl.checked, false);
  assert.equal(elements.bb.checked, true);

  // Rechazo controlado de liga inválida e IV fuera de rango
  api.applySharedIvSpec({ lg: "copa_invalida", sid: "azumarill", ivs: [0, 15, 15] }, {});
  assert.equal(api.getSelId(), null);
  assert.match(elements.ivr.innerHTML, /err-box/);

  api.applySharedIvSpec({ lg: "super", sid: "azumarill", ivs: [16, 15, 15] }, {});
  assert.equal(api.getSelId(), null);
  assert.match(elements.ivr.innerHTML, /err-box/);
});

test("Legendario con piso 10/10/10 (Cresselia) en Liga Ultra y Liga Master (Nv. 50 y Nv. 51 MC)", () => {
  const cresselia = [152, 258, 260];
  if (fs.existsSync(DEX_PATH)) {
    const dex = JSON.parse(fs.readFileSync(DEX_PATH, "utf8"));
    const row = dex.find((x) => x[0] === "cresselia");
    assert.ok(row, "Debe existir cresselia en dist/data/dex.json");
    assert.deepEqual(row.slice(2, 5), cresselia);
  }

  const ultra = api.league(cresselia, 2500, [10, 15, 15], 50, 10);
  assert.ok(ultra, "Cresselia debe ser elegible en Liga Ultra con piso 10");
  assert.equal(ultra.n, 216, "Piso 10/10/10 debe tener exactamente 6^3 = 216 combinaciones");
  assert.ok(ultra.best.cp <= 2500);
  assert.ok(ultra.top.every((row) => row.a >= 10 && row.d >= 10 && row.h >= 10 && row.cp <= 2500));

  const ultraBestCheck = api.league(cresselia, 2500, [ultra.best.a, ultra.best.d, ultra.best.h], 50, 10);
  assert.equal(ultraBestCheck.rank, 1);

  const master50 = api.league(cresselia, Infinity, [15, 15, 15], 50, 10);
  const master51 = api.league(cresselia, Infinity, [15, 15, 15], 51, 10);
  assert.equal(master50.n, 216);
  assert.equal(master51.n, 216);
  assert.equal(master50.rank, 1);
  assert.equal(master51.rank, 1);
  assert.deepEqual([master50.best.a, master50.best.d, master50.best.h], [15, 15, 15]);
  assert.deepEqual([master51.best.a, master51.best.d, master51.best.h], [15, 15, 15]);
  assert.ok(master51.me.cp > master50.me.cp, "Nv. 51 MC debe tener mayor PC que Nv. 50 en Master");
});

test("Singular con piso 10/10/10 (Mew) en Liga Súper sin IV < 10 ni PC > 1500", () => {
  const mew = [210, 210, 225];
  if (fs.existsSync(DEX_PATH)) {
    const dex = JSON.parse(fs.readFileSync(DEX_PATH, "utf8"));
    const row = dex.find((x) => x[0] === "mew");
    assert.ok(row, "Debe existir mew en dist/data/dex.json");
    assert.deepEqual(row.slice(2, 5), mew);
  }

  const r = api.league(mew, 1500, [10, 14, 15], 50, 10);
  assert.ok(r, "Mew debe ser elegible en Liga Súper con piso 10");
  assert.equal(r.n, 216);
  assert.ok(r.me && r.me.cp <= 1500);
  assert.ok(r.best.a >= 10 && r.best.d >= 10 && r.best.h >= 10 && r.best.cp <= 1500);
  assert.ok(r.top.every((row) => row.a >= 10 && row.d >= 10 && row.h >= 10 && row.cp <= 1500));
});

test("Forma regional frente a forma base (Sandslash vs Sandslash de Alola): stats, PC máximo y Rango 1 distintos", () => {
  const baseStats = [182, 175, 181];
  const alolaStats = [177, 195, 181];
  if (fs.existsSync(DEX_PATH)) {
    const dex = JSON.parse(fs.readFileSync(DEX_PATH, "utf8"));
    const rowBase = dex.find((x) => x[0] === "sandslash");
    const rowAlola = dex.find((x) => x[0] === "sandslash_alolan");
    assert.ok(rowBase && rowAlola, "Deben existir sandslash y sandslash_alolan en dist/data/dex.json");
    assert.deepEqual(rowBase.slice(2, 5), baseStats);
    assert.deepEqual(rowAlola.slice(2, 5), alolaStats);
  }

  assert.notDeepEqual(baseStats, alolaStats);
  const maxCpBase = api.calcCp(baseStats, [15, 15, 15], api.cpm(50));
  const maxCpAlola = api.calcCp(alolaStats, [15, 15, 15], api.cpm(50));
  assert.notEqual(maxCpBase, maxCpAlola);

  const rBase = api.league(baseStats, 1500, [0, 15, 15], 50, 0);
  const rAlola = api.league(alolaStats, 1500, [0, 15, 15], 50, 0);
  assert.equal(rBase.n, 4096);
  assert.equal(rAlola.n, 4096);
  assert.notDeepEqual(
    [rBase.best.a, rBase.best.d, rBase.best.h, rBase.best.l, rBase.best.cp],
    [rAlola.best.a, rAlola.best.d, rAlola.best.h, rAlola.best.l, rAlola.best.cp]
  );
});

test("Especie dependiente de Caramelos XL (Carbink y Bastiodon) en Nv. 50 y Nv. 51 MC cerca de 1500 PC", () => {
  const carbink = [95, 285, 137];
  const bastiodon = [94, 286, 155];
  if (fs.existsSync(DEX_PATH)) {
    const dex = JSON.parse(fs.readFileSync(DEX_PATH, "utf8"));
    const rowCarbink = dex.find((x) => x[0] === "carbink");
    const rowBastiodon = dex.find((x) => x[0] === "bastiodon");
    assert.ok(rowCarbink && rowBastiodon, "Deben existir carbink y bastiodon en dist/data/dex.json");
    assert.deepEqual(rowCarbink.slice(2, 5), carbink);
    assert.deepEqual(rowBastiodon.slice(2, 5), bastiodon);
  }

  const c50 = api.league(carbink, 1500, [15, 15, 15], 50, 0);
  const c51 = api.league(carbink, 1500, [15, 15, 15], 51, 0);
  assert.ok(c50.best.l > 40 && c50.best.cp <= 1500, "Carbink Nv. 50 debe requerir XL y respetar <= 1500 PC");
  assert.ok(c51.best.l > 40 && c51.best.cp <= 1500, "Carbink Nv. 51 debe requerir XL y respetar <= 1500 PC");
  assert.ok(c51.best.p >= c50.best.p);
  assert.equal(c50.best.cp, api.calcCp(carbink, [c50.best.a, c50.best.d, c50.best.h], api.cpm(c50.best.l)));

  const b50 = api.league(bastiodon, 1500, [0, 15, 15], 50, 0);
  const b51 = api.league(bastiodon, 1500, [0, 15, 15], 51, 0);
  assert.ok(b50.best.l > 40 && b50.best.cp <= 1500);
  assert.ok(b51.best.l > 40 && b51.best.cp <= 1500);
  assert.ok(b51.best.p >= b50.best.p);
});

test("Pisos de intercambio (1/1/1, 2/2/2, 5/5/5): conteo exacto (16 - piso)^3 y Rango 1 al 100 %", () => {
  const azumarill = [112, 152, 225];
  for (const piso of [1, 2, 5]) {
    const probe = api.league(azumarill, 1500, [piso, piso, piso], 50, piso);
    assert.equal(probe.n, (16 - piso) ** 3, `Conteo incorrecto para piso ${piso}`);
    const rBest = api.league(azumarill, 1500, [probe.best.a, probe.best.d, probe.best.h], 50, piso);
    assert.equal(rBest.rank, 1);
    assert.equal(Math.round((rBest.me.p / rBest.best.p) * 100), 100);
  }
});

test("Evoluciones con restricciones de PC/evolución (Copa Chica 500 PC vs Super 1500 PC)", () => {
  // Marill (pre-evolución: [89, 93, 172]) vs Azumarill ([112, 152, 225])
  const marill = [89, 93, 172];
  const azumarill = [112, 152, 225];
  const rLittle = api.league(marill, 500, [0, 15, 15], 50, 0);
  const rAzuLittle = api.league(azumarill, 500, [0, 15, 15], 50, 0);
  assert.ok(rLittle && rLittle.best.cp <= 500);
  assert.ok(rAzuLittle && rAzuLittle.best.cp <= 500);
  assert.ok(rLittle.best.l > rAzuLittle.best.l, "La pre-evolución alcanza mayor nivel en 500 PC");

  // En Liga Super (1500 PC), Marill al máximo (15/15/15 Nv. 50) no alcanza 1500 PC, mientras Azumarill sí lo supera
  const marillMaxCp = api.calcCp(marill, [15, 15, 15], api.cpm(50));
  const azuMaxCp = api.calcCp(azumarill, [15, 15, 15], api.cpm(50));
  assert.ok(marillMaxCp < 1500, `Marill Nv.50 debe quedar por debajo de 1500 PC (fue ${marillMaxCp})`);
  assert.ok(azuMaxCp > 1500, `Azumarill Nv.50 debe superar 1500 PC (fue ${azuMaxCp})`);
});

test("Contrastación independiente de statProd y calcCp en múltiples especies", () => {
  const f = Math.fround;
  const refCp = (s, iv, c) => {
    const cf = f(c);
    const num = f(f(f(s[0] + iv[0]) * f(Math.sqrt(f(s[1] + iv[1])))) * f(Math.sqrt(f(s[2] + iv[2]))));
    return Math.max(10, Math.floor(f(f(num / f(10)) * f(cf * cf))));
  };
  const refProd = (s, iv, c) => {
    const cf = f(c);
    const a = f(f(s[0] + iv[0]) * cf);
    const d = f(f(s[1] + iv[1]) * cf);
    const h = Math.max(10, Math.floor(f(f(s[2] + iv[2]) * cf)));
    return f(f(a * d) * f(h));
  };

  const cases = [
    [[112, 152, 225], [0, 15, 15], 45.5],
    [[121, 152, 155], [5, 15, 15], 50],
    [[95, 285, 137], [4, 14, 15], 49.5],
    [[275, 211, 205], [15, 15, 15], 51],
  ];
  for (const [s, iv, lvl] of cases) {
    const c = api.cpm(lvl);
    assert.equal(api.calcCp(s, iv, c), refCp(s, iv, c));
    assert.equal(api.statProd(s[0] + iv[0], s[1] + iv[1], s[2] + iv[2], c), refProd(s, iv, c));
  }
});

test("Interacción simulada con el campo de búsqueda y autocompletado", () => {
  api.setSelId(null);
  elements.dq.value = "azu";
  api.renderDropdown("azu");
  const list = api.getAcList();
  assert.ok(list.length >= 1 && list[0][0] === "azumarill");
  assert.equal(elements.dres.hidden, false);
  assert.match(elements.dres.innerHTML, /Azumarill/);

  api.selectPokemon(list[0]);
  assert.equal(api.getSelId(), "azumarill");
  assert.equal(elements.dq.value, "Azumarill");
  assert.equal(elements.dres.hidden, true);
  assert.match(elements.ivr.innerHTML, /Azumarill/);
});

test("Rediseño IV: 5 columnas, sin pestaña Custom, sin <img> y contador dinámico 4096 vs 216", () => {
  api.setSelId("azumarill");
  elements.miniv.value = "0";
  elements.xl.checked = true;
  elements.bb.checked = false;
  elements.a.value = "0";
  elements.dd.value = "15";
  elements.p.value = "15";
  api.ivcalc();

  const html0 = elements.ivr.innerHTML;
  assert.doesNotMatch(html0, /<img\b/i, "No debe renderizar imágenes en #ivr");
  assert.doesNotMatch(html0, /Custom/i, "No debe existir pestaña Custom");
  assert.match(html0, /de 4096|de 4\.096/, "Con miniv=0 el total de combinaciones debe ser 4096");
  assert.match(html0, /Puesto/);
  assert.match(html0, /IVs/);
  assert.match(html0, /PC/);
  assert.match(html0, /Nv\./);
  assert.match(html0, /%/);

  elements.miniv.value = "10";
  api.ivcalc();
  const html10 = elements.ivr.innerHTML;
  assert.match(html10, /de 216/, "Con miniv=10 el total de combinaciones debe ser 216");
  elements.miniv.value = "0";
});

test("calcPowerUpCost calcula Polvos, Caramelos y XL para normal, shadow (+20%) y purified (-10%)", () => {
  const norm = api.calcPowerUpCost(20, 40, "normal");
  const shad = api.calcPowerUpCost(20, 40, "shadow");
  const puri = api.calcPowerUpCost(20, 40, "purified");

  assert.equal(norm.dust, 225000);
  assert.equal(norm.candy, 248);
  assert.equal(norm.xl, 0);
  assert.equal(shad.dust, 270000);
  assert.equal(shad.candy, 312);
  assert.equal(puri.dust, 202500);
  assert.equal(puri.candy, 238);

  const xlCost = api.calcPowerUpCost(40, 50, "normal");
  assert.equal(xlCost.xl, 296);
  assert.equal(xlCost.candy, 0);

  const zeroCost = api.calcPowerUpCost(25, 20, "normal");
  assert.deepEqual({ ...zeroCost }, { dust: 0, candy: 0, xl: 0 });
});

test("Roundtrip de slider de nivel y enlace compartido #iv=...", () => {
  api.setSelId("azumarill");
  api.setState({ IV_CUR_LVL: 15, IV_MODIFIER: "purified", LAST_ACTIVE_IV_LG: "super" });
  elements.a.value = "0";
  elements.dd.value = "15";
  elements.p.value = "15";
  elements.miniv.value = "10";
  elements.xl.checked = false;
  elements.bb.checked = true;

  const url = api.buildIvShareUrl("super");
  assert.match(url, /#iv=super:azumarill:0-15-15\?min=10&xl=0&bb=1/);

  // Reset and re-apply via applySharedIvSpec
  api.setSelId(null);
  elements.miniv.value = "0";
  elements.xl.checked = true;
  elements.bb.checked = false;
  api.applySharedIvSpec({ lg: "super", sid: "azumarill", ivs: [0, 15, 15] }, { min: "10", xl: "0", bb: "1" });
  assert.equal(api.getSelId(), "azumarill");
  assert.equal(elements.miniv.value, "10");
  assert.equal(elements.xl.checked, false);
  assert.equal(elements.bb.checked, true);
  assert.equal(api.getState().IV_CUR_LVL, 15);
  elements.miniv.value = "0";
  elements.xl.checked = true;
  elements.bb.checked = false;
});

test("sortIvRows ordena numéricamente por iv (a*256+d*16+h), brechas #1/#N-1 y comparador A vs B", () => {
  const sample = [
    { rank: 3, a: 2, d: 15, h: 15, cp: 1495, l: 45, p: 2000 },
    { rank: 1, a: 0, d: 15, h: 15, cp: 1499, l: 45.5, p: 2100 },
    { rank: 2, a: 10, d: 15, h: 15, cp: 1490, l: 43, p: 2050 },
  ];
  const byIvAsc = api.sortIvRows(sample, "iv", "asc", 2100);
  // a=0 -> 255, a=2 -> 767, a=10 -> 2815
  assert.deepEqual(byIvAsc.map((r) => r.a), [0, 2, 10]);

  const byRankDesc = api.sortIvRows(sample, "rank", "desc", 2100);
  assert.deepEqual(byRankDesc.map((r) => r.rank), [3, 2, 1]);

  // Gap & comparator check
  api.setSelId("azumarill");
  api.setState({ IV_CMP_A: [0, 15, 15], IV_CMP_B: [15, 15, 15], LAST_ACTIVE_IV_LG: "super" });
  elements.a.value = "0";
  elements.dd.value = "14";
  elements.p.value = "15";
  api.ivcalc();
  const html = elements.ivr.innerHTML;
  assert.match(html, /#1/, "Debe mostrar brecha frente al Rango #1");
  assert.match(html, /Comparar dos combinaciones de IV \(A vs\. B\)/);
  assert.match(html, /CMP/, "Debe mostrar ganador CMP en el comparador");
  assert.match(html, /iv-pk-card/, "Debe renderizar tarjeta independiente de especie");
  assert.match(html, /iv-lvl-bar/, "Debe renderizar barra de nivel actual y costes");
  assert.match(html, /iv-league-grid/, "Debe renderizar rejilla de 3 tarjetas de ligas");
  assert.match(html, /iv-tabs-grid/, "Debe renderizar pestañas alineadas");
  assert.match(html, /<details class="box" id="iv-cmp-details">/, "El comparador A vs B debe iniciar colapsado");
});

test("Regresión de tabla CPM (niveles enteros y medios niveles 1-51)", () => {
  const f = Math.fround;
  const expectedInt = [
    [1, f(0.094)],
    [10, f(0.4225)],
    [20, f(0.5974)],
    [30, f(0.7317)],
    [40, f(0.7903)],
    [45, f(0.81529999)],
    [50, f(0.84029999)],
    [51, f(0.84529999)],
  ];
  for (const [lvl, val] of expectedInt) {
    assert.equal(api.cpm(lvl), val, `CPM incorrecto en nivel ${lvl}`);
  }

  // Medios niveles: sqrt((cpm(n)^2 + cpm(n+1)^2) / 2) en float32
  const half = (lo, hi) => f(Math.sqrt(f(f(f(f(lo) * f(lo)) + f(f(hi) * f(hi))) / f(2))));
  assert.equal(api.cpm(45.5), half(0.81529999, 0.82029999), "CPM incorrecto en nivel 45.5");
  assert.equal(api.cpm(49.5), half(0.83529999, 0.84029999), "CPM incorrecto en nivel 49.5");
});
