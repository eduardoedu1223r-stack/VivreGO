/**
 * Pruebas unitarias offline para el Calendario de Eventos (scripts/js/05-events.js).
 * Verifica transiciones de estado al cruzar medianoche, manejo de zonas horarias/offsets
 * y renderizado/ordenamiento seguro con eventos incompletos.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const EVENTS_JS_PATH = path.join(ROOT, "scripts", "js", "05-events.js");

function createEventsHarness(events = [], fixedNow = null) {
  const src = fs.readFileSync(EVENTS_JS_PATH, "utf8");
  const nodes = {
    evs: { innerHTML: "", hidden: false, querySelector: () => null },
    news: { innerHTML: "", hidden: false },
    d: { textContent: "" },
    h: { textContent: "" },
    m: { textContent: "" },
    s: { textContent: "" },
    cdnote: { textContent: "" },
    "cal-toggle-past": { hidden: true, textContent: "", setAttribute() {} },
  };
  const sandbox = {
    Math, Number, String, Array, Object, Boolean,
    Date: fixedNow
      ? class FixedDate extends Date {
          constructor(...args) {
            super(...(args.length ? args : [fixedNow.getTime()]));
          }
          static now() {
            return fixedNow.getTime();
          }
        }
      : Date,
    RegExp, Set, Map, URL,
    EVENTS: events,
    EVENTS_STATE: "ready",
    CAL_FILTER: "all",
    $: (id) => nodes[id] || null,
    esc: (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
    document: { activeElement: null },
  };
  const ctx = vm.createContext(sandbox);
  vm.runInContext(
    `${src}\nglobalThis.__EV_API__ = { parseIsoLocal, eventBounds, eventTemporalStatus, formatEventTime, foldIcsLine, pickHeroEvent, eventFuenteTipo, eventStatusMeta, eventEstadoBadge, render, news, tick };`,
    ctx,
    { filename: "scripts/js/05-events.js" }
  );
  return { api: ctx.__EV_API__, nodes };
}

test("Transición de estado próximo -> en curso -> finalizado al cruzar medianoche y cambio de día", () => {
  const { api } = createEventsHarness();
  const evDiaCompleto = {
    titulo: "Evento de día completo",
    inicio: "2026-12-10",
    fin: "2026-12-10",
    todo_el_dia: true,
  };
  const bounds = api.eventBounds(evDiaCompleto);

  const antes = new Date(2026, 11, 9, 23, 59, 59);
  const justoInicio = new Date(2026, 11, 10, 0, 0, 0);
  const finDia = new Date(2026, 11, 10, 23, 59, 59);
  const diaSiguiente = new Date(2026, 11, 11, 0, 0, 0);

  assert.equal(api.eventTemporalStatus(bounds.s, bounds.en, antes).key, "next");
  assert.equal(api.eventTemporalStatus(bounds.s, bounds.en, justoInicio).key, "live");
  assert.equal(api.eventTemporalStatus(bounds.s, bounds.en, finDia).key, "live");
  assert.equal(api.eventTemporalStatus(bounds.s, bounds.en, diaSiguiente).key, "done");
});

test("Cálculo de zonas horarias y offsets explícitos (Z, -05:00, +02:00) vs hora local", () => {
  const { api } = createEventsHarness();

  const globalUtc = {
    titulo: "Evento global UTC",
    inicio: "2026-12-20T14:00:00Z",
    fin: "2026-12-20T17:00:00Z",
    todo_el_dia: false,
  };
  const offsetNeg = {
    titulo: "Evento offset -05:00",
    inicio: "2026-12-20T09:00:00-05:00",
    fin: "2026-12-20T12:00:00-05:00",
    todo_el_dia: false,
  };
  const bUtc = api.eventBounds(globalUtc);
  const bNeg = api.eventBounds(offsetNeg);
  assert.equal(bUtc.s.getTime(), bNeg.s.getTime());
  assert.equal(bUtc.en.getTime(), bNeg.en.getTime());
  assert.match(api.formatEventTime(globalUtc), /Hora global/);

  const localEv = {
    titulo: "Evento hora local",
    inicio: "2026-12-20T14:00:00",
    fin: "2026-12-20T17:00:00",
    todo_el_dia: false,
  };
  assert.match(api.formatEventTime(localEv), /Hora local/);
});

test("Renderizado y ordenamiento seguro ante eventos con datos incompletos (sin fin, sin hora o sin descripción)", () => {
  const nowYear = new Date().getFullYear() + 1;
  const incompleteEvents = [
    { titulo: "Evento sin fin", tipo: "evento", inicio: `${nowYear}-07-01`, todo_el_dia: true },
    { titulo: "Evento sin descripción", tipo: "evento", inicio: `${nowYear}-06-15`, fin: `${nowYear}-06-16` },
    { titulo: "Evento anterior", tipo: "destacada", inicio: `${nowYear}-05-10`, fin: `${nowYear}-05-10` },
  ];
  const { api, nodes } = createEventsHarness(incompleteEvents);

  assert.doesNotThrow(() => api.render());
  assert.doesNotThrow(() => api.news());
  assert.doesNotThrow(() => api.tick());
  assert.match(nodes.evs.innerHTML, /Evento anterior/);
  assert.match(nodes.evs.innerHTML, /Evento sin descripción/);
  const posAnterior = nodes.evs.innerHTML.indexOf("Evento anterior");
  const posSinDesc = nodes.evs.innerHTML.indexOf("Evento sin descripción");
  assert.ok(posAnterior < posSinDesc, "Debe ordenar cronológicamente por fecha de inicio");
});

test("pickHeroEvent y tick ignoran eventos destacados provisionales y usan solo confirmados (2.1)", () => {
  const now = new Date(2026, 11, 20, 10, 0, 0);
  const evProvisional = {
    titulo: "Día de la Comunidad Provisional",
    tipo: "comunidad",
    inicio: "2026-12-20T14:00:00",
    fin: "2026-12-20T17:00:00",
    destacado: true,
    estado: "provisional",
  };
  const { api, nodes } = createEventsHarness([evProvisional], now);
  assert.equal(api.pickHeroEvent(now), null);
  api.render();
  api.tick();
  assert.equal(nodes.cdnote.textContent, "No hay próximos eventos con horario confirmado.");
  assert.match(nodes.evs.innerHTML, /Día de la Comunidad Provisional/);

  const evConfirmado = {
    titulo: "Hora Destacada Confirmada",
    tipo: "destacada",
    inicio: "2026-12-21T18:00:00",
    fin: "2026-12-21T19:00:00",
    destacado: true,
    estado: "confirmado",
  };
  const h2 = createEventsHarness([evProvisional, evConfirmado], now);
  assert.equal(h2.api.pickHeroEvent(now).ev.titulo, "Hora Destacada Confirmada");
});

test("foldIcsLine respeta el límite de 75 octetos UTF-8 con ASCII, tildes/ñ y emojis (2.2)", () => {
  const { api } = createEventsHarness();
  const cases = [
    "DESCRIPTION:" + "A".repeat(220),
    "DESCRIPTION:Bonificación especial de Día de la Comunidad en España con múltiples incursiones épicas y ataques únicos para Pokémon de edición limitada.",
    "SUMMARY:🔥⚡🎯" + "Evento PvP con emojis 💧🌿🪨 y tildes áéíóúñÁÉÍÓÚÑ ".repeat(4),
  ];
  for (const raw of cases) {
    const folded = api.foldIcsLine(raw);
    const lines = folded.split("\r\n");
    assert.ok(lines.length > 1, "Debe plegar líneas mayores a 75 octetos");
    for (const ln of lines) {
      assert.ok(Buffer.byteLength(ln, "utf8") <= 75, `Línea excede 75 octetos: ${Buffer.byteLength(ln, "utf8")}`);
    }
    assert.equal(folded.replace(/\r\n /g, ""), raw);
  }
});

test("Badges y clasificación distinguen oficial, comunitaria, provisional y desconocida (incluyendo heredados)", () => {
  const { api } = createEventsHarness();

  const evOfi = {
    titulo: "Oficial Confirmado",
    estado: "confirmado",
    fuente_tipo: "oficial",
    fuente_url: "https://pokemongolive.com/post/x",
  };
  const evComConf = {
    titulo: "Comunitario Confirmado",
    estado: "confirmado",
    fuente_tipo: "comunitaria",
    fuente_url: "https://leekduck.com/events/x/",
  };
  const evComProv = {
    titulo: "Comunitario Provisional",
    estado: "provisional",
    fuente_url: "https://leekduck.com/events/y/", // heredado sin fuente_tipo
  };
  const evDesc = {
    titulo: "Desconocido",
    estado: "provisional",
    fuente_url: null,
  };

  assert.equal(api.eventFuenteTipo(evOfi), "oficial");
  assert.match(api.eventEstadoBadge(evOfi), /Confirmado oficialmente/);

  assert.equal(api.eventFuenteTipo(evComConf), "comunitaria");
  assert.match(api.eventEstadoBadge(evComConf), /Confirmado \(comunidad\)/);
  assert.doesNotMatch(api.eventEstadoBadge(evComConf), /Confirmado oficialmente/);

  assert.equal(api.eventFuenteTipo(evComProv), "comunitaria");
  assert.match(api.eventEstadoBadge(evComProv), /Provisional · Comunidad/);

  assert.equal(api.eventFuenteTipo(evDesc), "desconocida");
  assert.match(api.eventEstadoBadge(evDesc), /Pendiente de verificar/);
});
