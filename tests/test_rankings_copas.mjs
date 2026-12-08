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
