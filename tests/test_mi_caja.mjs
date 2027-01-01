import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const StoreLib = require("../scripts/features/mi-caja-store.js");

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    _dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

test("Mi Caja: usa la clave fija vivrego_caja_v1 independiente de otras claves", () => {
  assert.equal(StoreLib.STORAGE_KEY, "vivrego_caja_v1");
  assert.equal(StoreLib.SCHEMA_VERSION, 1);
  const storage = makeMemoryStorage({
    vivrego_inv_planner_v1: JSON.stringify({ projects: [{ id: "p1" }] }),
  });
  const store = StoreLib.createCajaStore({ storage });
  store.load();
  const res = store.add({ speciesId: "azumarill", cp: 1499 });
  assert.equal(res.ok, true);
  const rawCaja = storage.getItem("vivrego_caja_v1");
  assert.ok(rawCaja, "Debe persistir bajo vivrego_caja_v1");
  const parsed = JSON.parse(rawCaja);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(typeof parsed.updatedAt, "string");
  assert.equal(parsed.items.length, 1);
  assert.equal(
    storage.getItem("vivrego_inv_planner_v1"),
    JSON.stringify({ projects: [{ id: "p1" }] }),
    "No debe alterar INV_STORAGE_KEY del planificador"
  );
});

test("Mi Caja: crear, editar, duplicar, eliminar y múltiples ejemplares de la misma especie", () => {
  const storage = makeMemoryStorage();
  const store = StoreLib.createCajaStore({ storage });
  store.load();

  const a = store.add({
    speciesId: "azumarill",
    nickname: "Súper #1",
    cp: 1499,
    level: 45.5,
    iv: { atk: 0, def: 15, sta: 15 },
    moves: { fast: "BUBBLE", charged: ["ICE_BEAM", "PLAY_ROUGH"] },
    secondMoveUnlocked: true,
    favorite: true,
    notes: "Principal para Liga Súper",
  });
  assert.equal(a.ok, true);

  const b = store.add({
    speciesId: "azumarill",
    nickname: "Súper con suerte",
    cp: 1497,
    level: 40,
    iv: { atk: 12, def: 13, sta: 14 },
    moves: { fast: "BUBBLE", charged: ["HYDRO_PUMP"] },
    isLucky: true,
  });
  assert.equal(b.ok, true);
  assert.notEqual(a.item.instanceId, b.item.instanceId);
  assert.equal(store.getBySpecies("azumarill").length, 2);

  // Editar
  const upd = store.update(b.item.instanceId, {
    cp: 1498,
    favorite: true,
    moves: { charged: ["HYDRO_PUMP", "ICE_BEAM"] },
  });
  assert.equal(upd.ok, true);
  assert.equal(upd.item.cp, 1498);
  assert.equal(upd.item.favorite, true);
  assert.equal(upd.item.secondMoveUnlocked, true);

  // Duplicar
  const dup = store.duplicate(a.item.instanceId);
  assert.equal(dup.ok, true);
  assert.notEqual(dup.item.instanceId, a.item.instanceId);
  assert.equal(dup.item.speciesId, "azumarill");
  assert.equal(store.getAll().length, 3);

  // Persistencia al recargar
  const reloaded = StoreLib.createCajaStore({ storage });
  const loadRes = reloaded.load();
  assert.equal(loadRes.ok, true);
  assert.equal(reloaded.getAll().length, 3);

  // Eliminar
  const del = reloaded.remove(dup.item.instanceId);
  assert.equal(del.ok, true);
  assert.equal(reloaded.getAll().length, 2);
});

test("Mi Caja: gestiona campos incompletos sin inventar datos y expone consultas de Fase 2", () => {
  const storage = makeMemoryStorage();
  const store = StoreLib.createCajaStore({ storage });
  store.load();

  const incomplete = store.add({ speciesId: "clodsire" });
  assert.equal(incomplete.ok, true);
  assert.equal(incomplete.item.cp, null);
  assert.equal(incomplete.item.level, null);
  assert.deepEqual(incomplete.item.iv, { atk: null, def: null, sta: null });
  assert.deepEqual(incomplete.item.moves, { fast: null, charged: [] });
  assert.equal(StoreLib.isIncomplete(incomplete.item), true);
  assert.ok(StoreLib.getMissingFields(incomplete.item).includes("PC"));

  const complete = store.add({
    speciesId: "skarmory",
    cp: 1496,
    level: 27.5,
    iv: { atk: 1, def: 15, sta: 14 },
    moves: { fast: "STEEL_WING", charged: ["SKY_ATTACK", "BRAVE_BIRD"] },
    favorite: true,
  });
  assert.equal(complete.ok, true);
  assert.equal(StoreLib.isIncomplete(complete.item), false);

  assert.equal(store.getAll().length, 2);
  assert.equal(store.getWithCompleteIV().length, 1);
  assert.equal(store.getWithKnownMoves().length, 1);
  assert.equal(store.getFavorites().length, 1);
  assert.equal(store.getIncomplete().length, 1);
  assert.equal(store.getBySpecies("clodsire").length, 1);
});

test("Mi Caja: valida datos inválidos y detecta localStorage corrupto", () => {
  const storage = makeMemoryStorage();
  const store = StoreLib.createCajaStore({ storage, validSpeciesIds: new Set(["azumarill"]) });
  store.load();

  assert.equal(store.add({ speciesId: "no_existe" }).ok, false);
  assert.equal(store.add({ speciesId: "azumarill", cp: 5 }).ok, false);
  assert.equal(store.add({ speciesId: "azumarill", level: 40.3 }).ok, false);
  assert.equal(store.add({ speciesId: "azumarill", iv: { atk: 16, def: 10, sta: 10 } }).ok, false);
  assert.equal(store.add({ speciesId: "azumarill", isShadow: true, isPurified: true }).ok, false);
  assert.equal(
    store.add({ speciesId: "azumarill", moves: { charged: ["A", "B", "C"] } }).ok,
    false
  );

  // Datos corruptos en localStorage
  const badStorage = makeMemoryStorage({ vivrego_caja_v1: "{no-es-json" });
  const badStore = StoreLib.createCajaStore({ storage: badStorage });
  const loadBad = badStore.load();
  assert.equal(loadBad.ok, false);
  assert.equal(loadBad.corrupt, true);
  assert.equal(badStore.getMeta().corrupt, true);

  // Esquema incompatible
  const oldSchema = makeMemoryStorage({
    vivrego_caja_v1: JSON.stringify({ schemaVersion: 99, items: [] }),
  });
  const oldStore = StoreLib.createCajaStore({ storage: oldSchema });
  assert.equal(oldStore.load().corrupt, true);
});

test("Mi Caja: exportar e importar JSON, detectar duplicados y no sobrescribir sin confirmación", () => {
  const storage = makeMemoryStorage();
  const store = StoreLib.createCajaStore({ storage });
  store.load();

  store.add({
    instanceId: "mc_fixed_1",
    speciesId: "swampert",
    cp: 1495,
    level: 19,
    iv: { atk: 0, def: 14, sta: 14 },
    moves: { fast: "MUD_SHOT", charged: ["HYDRO_CANNON", "EARTHQUAKE"] },
  });

  const exported = store.exportBackup();
  const parsed = JSON.parse(exported);
  assert.equal(parsed.storageKey, "vivrego_caja_v1");
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.items.length, 1);

  // Duplicados dentro del archivo -> rechazado
  const dupFile = JSON.stringify({
    schemaVersion: 1,
    items: [
      { instanceId: "dup_1", speciesId: "pikachu" },
      { instanceId: "dup_1", speciesId: "raichu" },
    ],
  });
  const valDup = store.validateImport(dupFile);
  assert.equal(valDup.ok, false);
  assert.deepEqual(valDup.duplicatesInFile, ["dup_1"]);

  // Duplicado con existente -> merge sin skipExisting no modifica
  const mergeBlocked = store.importBackup(exported, { mode: "merge" });
  assert.equal(mergeBlocked.ok, false);
  assert.equal(mergeBlocked.validation.duplicatesWithExisting.length, 1);
  assert.equal(store.getAll().length, 1);

  // Combinar archivo mixto omitiendo duplicados
  const mixed = JSON.stringify({
    schemaVersion: 1,
    items: [
      { instanceId: "mc_fixed_1", speciesId: "swampert", cp: 1495 },
      { instanceId: "mc_new_2", speciesId: "sableye", cp: 1499 },
    ],
  });
  const merged = store.importBackup(mixed, { mode: "merge", skipExisting: true });
  assert.equal(merged.ok, true);
  assert.equal(merged.importedCount, 1);
  assert.equal(merged.skippedCount, 1);
  assert.equal(store.getAll().length, 2);

  // Reemplazar explícito
  const replaced = store.importBackup(exported, { mode: "replace" });
  assert.equal(replaced.ok, true);
  assert.equal(store.getAll().length, 1);
  assert.equal(store.getAll()[0].instanceId, "mc_fixed_1");
});

test("Mi Caja: aislamiento del bundle, presupuesto y carga exclusiva en /mi-caja/", () => {
  const assetsDir = path.join(DIST_DIR, "assets");
  if (!fs.existsSync(assetsDir)) return;

  const files = fs.readdirSync(assetsDir);
  const appJs = files.find((f) => /^app\.[a-f0-9]+\.js$/.test(f));
  const appCss = files.find((f) => /^app\.[a-f0-9]+\.css$/.test(f));
  const mcJs = files.find((f) => /^mi-caja\.[a-f0-9]+\.js$/.test(f));
  const mcCss = files.find((f) => /^mi-caja\.[a-f0-9]+\.css$/.test(f));

  assert.ok(appJs, "Falta dist/assets/app.<hash>.js");
  assert.ok(appCss, "Falta dist/assets/app.<hash>.css");
  assert.ok(mcJs, "Falta dist/assets/mi-caja.<hash>.js");
  assert.ok(mcCss, "Falta dist/assets/mi-caja.<hash>.css");

  const appJsSize = fs.statSync(path.join(assetsDir, appJs)).size;
  const appCssSize = fs.statSync(path.join(assetsDir, appCss)).size;
  const mcJsSize = fs.statSync(path.join(assetsDir, mcJs)).size;
  assert.ok(appJsSize <= 450_000, `app.js supera 450.000 B: ${appJsSize}`);
  assert.ok(appCssSize <= 100_000, `app.css supera 100.000 B: ${appCssSize}`);
  assert.ok(mcJsSize > 0, "mi-caja.js no debe estar vacío");

  const appJsTxt = fs.readFileSync(path.join(assetsDir, appJs), "utf8");
  assert.equal(appJsTxt.includes("vivrego_caja_v1"), false, "app.js no debe incluir vivreg_caja_v1");
  assert.equal(appJsTxt.includes("VivregoCajaStore"), false, "app.js no debe incluir VivregoCajaStore");

  // Comprobar que SOLO dist/mi-caja/index.html carga mi-caja.<hash>.js
  const mcHtmlPath = path.join(DIST_DIR, "mi-caja", "index.html");
  assert.equal(fs.existsSync(mcHtmlPath), true, "Falta dist/mi-caja/index.html");
  const mcHtml = fs.readFileSync(mcHtmlPath, "utf8");
  assert.ok(mcHtml.includes(mcJs), "dist/mi-caja/index.html debe cargar mi-caja.<hash>.js");
  assert.ok(mcHtml.includes(mcCss), "dist/mi-caja/index.html debe cargar mi-caja.<hash>.css");
  assert.equal(mcHtml.includes("<img"), false, "dist/mi-caja/index.html no debe contener <img>");

  const otherHtmls = [
    path.join(DIST_DIR, "index.html"),
    path.join(DIST_DIR, "liga-super", "index.html"),
    path.join(DIST_DIR, "analizador-equipos", "index.html"),
    path.join(DIST_DIR, "calendario-eventos", "index.html"),
    path.join(DIST_DIR, "cambios-temporada", "index.html"),
  ];
  for (const hp of otherHtmls) {
    if (!fs.existsSync(hp)) continue;
    const html = fs.readFileSync(hp, "utf8");
    assert.equal(
      html.includes(mcJs),
      false,
      `${path.relative(DIST_DIR, hp)} no debe cargar ${mcJs}`
    );
  }
});
