import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();
const ivCode = fs.readFileSync(path.join(ROOT, "scripts/js/06-iv-calculator.js"), "utf8");
const invCode = fs.readFileSync(path.join(ROOT, "scripts/js/03b-invest-planner.js"), "utf8");
const esimCode = fs.readFileSync(path.join(ROOT, "scripts/js/03c-energy-simulator.js"), "utf8");

function extractFn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `No se encontró function ${name}`);
  let i = src.indexOf("{", start);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Llaves sin cerrar en ${name}`);
}

function extractConstArray(src, name) {
  const m = src.match(new RegExp(`const\\s+${name}\\s*=\\s*\\[`));
  assert.ok(m, `No se encontró const ${name}`);
  const start = m.index;
  let i = src.indexOf("[", start);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === "[") depth++;
    else if (src[i] === "]") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1) + ";";
    }
  }
  throw new Error(`Corchetes sin cerrar en ${name}`);
}

function makeSandbox() {
  const ctx = {
    Math,
    Number,
    Array,
    Object,
    String,
    Boolean,
    INV_STATE: { a: [], b: [] },
    ESIM_STATE: {
      energy: 0,
      turns: 0,
      fasts: 0,
      wasted: 0,
      generated: 0,
      oppTurns: 3,
      events: [],
    },
    findInvMon: (id, list) => (Array.isArray(list) ? list.find((p) => p.i === id) || null : null),
    stopEsimAuto: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(extractConstArray(ivCode, "POWERUP_BRACKETS"), ctx);
  vm.runInContext(extractFn(ivCode, "calcPowerUpCost"), ctx);
  for (const fn of ["calcInvRow", "calcInvSide"]) {
    vm.runInContext(extractFn(invCode, fn), ctx);
  }
  for (const fn of ["isOptimalTiming", "stepEsimFast", "stepEsimCharge", "resetEsimRun"]) {
    vm.runInContext(extractFn(esimCode, fn), ctx);
  }
  return ctx;
}

test("Planificador: costes normal, shadow (+20 %), purified (-10 %) y lucky (-50 % polvo)", () => {
  const sb = makeSandbox();
  const n = sb.calcPowerUpCost(20, 40, "normal");
  const s = sb.calcPowerUpCost(20, 40, "shadow");
  const p = sb.calcPowerUpCost(20, 40, "purified");
  const l = sb.calcPowerUpCost(20, 40, "lucky");

  assert.ok(n.dust > 0 && n.candy > 0);
  assert.ok(s.dust > n.dust && s.candy > n.candy);
  assert.ok(p.dust < n.dust && p.candy < n.candy);
  assert.ok(l.dust < n.dust && l.candy === n.candy);
  assert.equal(Math.abs(l.dust - Math.ceil(n.dust * 0.5)) <= 20, true);
});

test("Planificador: nivel inicial >= final devuelve 0 de coste", () => {
  const sb = makeSandbox();
  const eq = sb.calcPowerUpCost(40, 40, "normal");
  const gt = sb.calcPowerUpCost(45, 30, "normal");
  assert.deepEqual({ ...eq }, { dust: 0, candy: 0, xl: 0 });
  assert.deepEqual({ ...gt }, { dust: 0, candy: 0, xl: 0 });
});

test("Planificador: calcInvRow calcula 2.º cargado con multiplicador y marca missingM2 si p.c == null", () => {
  const sb = makeSandbox();
  const list = [
    { i: "azumarill", n: "Azumarill", c: 50000 },
    { i: "sin_coste", n: "Sin Coste", c: null },
  ];
  const rNorm = sb.calcInvRow({ id: "azumarill", from: 20, to: 40, mod: "normal", m2: true }, list);
  const rShad = sb.calcInvRow({ id: "azumarill", from: 20, to: 40, mod: "shadow", m2: true }, list);
  const rPuri = sb.calcInvRow({ id: "azumarill", from: 20, to: 40, mod: "purified", m2: true }, list);
  const rLucky = sb.calcInvRow({ id: "azumarill", from: 20, to: 40, mod: "lucky", m2: true }, list);
  const rMiss = sb.calcInvRow({ id: "sin_coste", from: 20, to: 30, mod: "normal", m2: true }, list);

  assert.equal(rNorm.dustM2, 50000);
  assert.equal(rShad.dustM2, 60000);
  assert.equal(rPuri.dustM2, 40000);
  assert.equal(rLucky.dustM2, 50000);
  assert.equal(rMiss.missingM2, true);
  assert.equal(rMiss.dustM2, 0);
});

test("Simulador: tope de 100 energía y cálculo exacto de energía desperdiciada", () => {
  const sb = makeSandbox();
  sb.resetEsimRun();
  const voltSwitch = { n: "Voltiocambio", g: 16, u: 4 };
  for (let i = 0; i < 7; i++) sb.stepEsimFast(voltSwitch);

  assert.equal(sb.ESIM_STATE.energy, 100);
  assert.equal(sb.ESIM_STATE.generated, 112);
  assert.equal(sb.ESIM_STATE.wasted, 12);
  assert.equal(sb.ESIM_STATE.turns, 28);
  assert.equal(sb.ESIM_STATE.fasts, 7);
});

test("Simulador: movimientos rápidos de 1, 2, 3, 4 y 5 turnos y cargados con distintos costes", () => {
  const sb = makeSandbox();
  sb.resetEsimRun();
  for (const u of [1, 2, 3, 4, 5]) {
    sb.stepEsimFast({ n: `Fast ${u}T`, g: 4, u });
  }
  assert.equal(sb.ESIM_STATE.turns, 1 + 2 + 3 + 4 + 5);
  assert.equal(sb.ESIM_STATE.energy, 20);

  // No debe lanzar cargado si no hay energía suficiente
  sb.stepEsimCharge({ n: "Caro", e: 55 });
  assert.equal(sb.ESIM_STATE.energy, 20);

  // Cargado alcanzable tras generar más energía
  sb.stepEsimFast({ n: "Boost", g: 40, u: 3 });
  assert.equal(sb.ESIM_STATE.energy, 60);
  sb.stepEsimCharge({ n: "Medio", e: 45 });
  assert.equal(sb.ESIM_STATE.energy, 15);
  assert.equal(sb.ESIM_STATE.events.at(-1).kind, "charge");

  // Timing con rival de 1, 2, 3, 4 y 5 turnos
  assert.equal(sb.isOptimalTiming(1, 1).ok, false);
  assert.equal(sb.isOptimalTiming(1, 2).ok, true);
  assert.equal(sb.isOptimalTiming(2, 2).ok, false);
  assert.equal(sb.isOptimalTiming(2, 3).ok, true);
  assert.equal(sb.isOptimalTiming(3, 4).ok, true);
  assert.equal(sb.isOptimalTiming(4, 5).ok, true);

  sb.resetEsimRun();
  assert.equal(sb.ESIM_STATE.energy, 0);
  assert.equal(sb.ESIM_STATE.turns, 0);
  assert.equal(sb.ESIM_STATE.events.length, 0);
});
