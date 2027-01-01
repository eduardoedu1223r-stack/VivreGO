/* Constructor Inteligente de Equipos PvP — Interfaz funcional básica (/constructor/).
 * Consume VivregoCajaStore exclusivamente mediante su API pública (load(), getAll()).
 * No toca directamente localStorage ni la clave vivrego_caja_v1.
 */
(function () {
  "use strict";

  const rootEl = document.getElementById("constructor-app");
  if (!rootEl) return;

  const StoreLib = window.VivregoCajaStore;
  const Engine = window.VivregoTeamBuilder;
  if (!StoreLib || !Engine) {
    rootEl.textContent = "No se pudo inicializar el motor del Constructor de Equipos.";
    return;
  }

  const TYPES_ES = {
    normal: "Normal", fire: "Fuego", water: "Agua", electric: "Eléctrico",
    grass: "Planta", ice: "Hielo", fighting: "Lucha", poison: "Veneno",
    ground: "Tierra", flying: "Volador", psychic: "Psíquico", bug: "Bicho",
    rock: "Roca", ghost: "Fantasma", dragon: "Dragón", dark: "Siniestro",
    steel: "Acero", fairy: "Hada",
  };
  const STATUS_LABEL = {
    complete_set: "Set competitivo completo",
    ready: "Listo para combatir",
    needs_investment: "Requiere inversión",
    ineligible: "No elegible",
    insufficient_data: "Datos insuficientes",
  };
  const COMP_LABEL = {
    metaRanking: "Meta / Ranking",
    threatCoverage: "Cobertura amenazas",
    defensiveSynergy: "Sinergia defensiva",
    offensiveCoverage: "Cobertura ofensiva",
    rolesAndOrder: "Roles y orden",
    movesAvailability: "Movimientos",
    pendingCost: "Coste pendiente",
  };

  let store = null;
  let formatosMeta = { copas_activas: [], formatos: {} };
  let dexRows = [];
  let movesMeta = {};
  let dexNumMap = null;
  let leagueCache = new Map();

  function esc(val) {
    return String(val === null || val === undefined ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtNum(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
    return Math.round(Number(n)).toLocaleString("es-ES");
  }

  function getFormatList() {
    const list = [
      { slug: "super", label: "Liga Súper (1500 PC)", cpLimit: 1500, isCup: false, file: "data/liga_super.json" },
      { slug: "ultra", label: "Liga Ultra (2500 PC)", cpLimit: 2500, isCup: false, file: "data/liga_ultra.json" },
      { slug: "master", label: "Liga Master (Sin límite)", cpLimit: 10000, isCup: false, file: "data/liga_master.json" },
    ];
    const activas = Array.isArray(formatosMeta.copas_activas) ? formatosMeta.copas_activas : [];
    const extra = formatosMeta.formatos || {};
    for (const slug of activas) {
      const m = extra[slug];
      if (!m) continue;
      list.push({
        slug,
        label: m.label || slug,
        cpLimit: Number.isFinite(Number(m.cpLimit)) ? Number(m.cpLimit) : 1500,
        isCup: true,
        file: m.file || `data/liga_${slug}.json`,
      });
    }
    return list;
  }

  function getBestBuddyOptions() {
    const items = store.getAll().filter((x) => x.isBestBuddy);
    const dexMap = new Map(dexRows.map((r) => [String(r[0]).toLowerCase(), r[1]]));
    return items.map((x) => {
      const name = dexMap.get(String(x.speciesId).toLowerCase()) || x.speciesId;
      const lbl = x.nickname ? `${name} (${x.nickname})` : name;
      return `<option value="${esc(x.instanceId)}">${esc(lbl)}${x.cp !== null ? " · " + esc(x.cp) + " PC" : ""}</option>`;
    }).join("");
  }

  function renderShell() {
    const fmtOptions = getFormatList()
      .map((f) => `<option value="${esc(f.slug)}">${esc(f.label)}</option>`)
      .join("");
    const bbOptions = getBestBuddyOptions();

    rootEl.innerHTML = `
      <div class="cb-page">
        <a href="/" class="back">← Volver al inicio</a>
        <div class="cb-head">
          <h1>Constructor de Equipos PvP</h1>
          <p class="sub">Evalúa tu inventario de <a href="/mi-caja/">Mi Caja</a> y propone los 5 mejores equipos de 3 especies distintas según el formato competitivo elegido.</p>
        </div>

        <p class="cb-note"><strong>Aviso de transparencia:</strong> Los cálculos de combate son una <em>estimación heurística/matemática</em> basada en las estadísticas reales de cada ejemplar (IV, nivel, oscuro y bonus de Mejor Compañero activo). No son simulaciones oficiales de PvPoke ni combates 3v3 completos.</p>

        <section class="cb-panel" aria-label="Configuración del constructor">
          <div class="cb-grid-ctl">
            <div class="cb-field">
              <label for="cb-format">Liga o copa activa</label>
              <select id="cb-format">${fmtOptions}</select>
            </div>
            <div class="cb-field">
              <label for="cb-bb">Bonus de Mejor Compañero activo (+1 nivel, máx. 1)</label>
              <select id="cb-bb">
                <option value="">Ninguno (solo cinta sin bonus)</option>
                ${bbOptions}
              </select>
            </div>
            <div class="cb-field">
              <label for="cb-max-dust">Tope opcional de Polvos pendientes</label>
              <input type="number" id="cb-max-dust" min="0" step="1000" placeholder="Sin límite">
            </div>
            <div class="cb-field">
              <label for="cb-max-xl">Tope opcional de Caramelos XL</label>
              <input type="number" id="cb-max-xl" min="0" step="10" placeholder="Sin límite">
            </div>
          </div>
          <div class="cb-checks" role="group" aria-label="Filtros y prioridades">
            <label><input type="checkbox" id="cb-ready-only"> Solo listos para combatir</label>
            <label><input type="checkbox" id="cb-no-shadow"> Excluir oscuros</label>
            <label><input type="checkbox" id="cb-no-xl"> Excluir Caramelos XL</label>
            <label><input type="checkbox" id="cb-no-legacy"> Excluir MT élite</label>
            <label><input type="checkbox" id="cb-prio-fav"> Priorizar favoritos</label>
            <label><input type="checkbox" id="cb-prio-budget"> Priorizar económicos</label>
          </div>
          <div class="cb-actions">
            <button type="button" class="cb-btn cb-btn-primary" id="cb-run">Calcular mejores equipos</button>
            <span id="cb-status" class="mu" role="status" aria-live="polite"></span>
          </div>
        </section>

        <div id="cb-results"></div>
      </div>
    `;
  }

  async function loadLeague(fmt) {
    if (leagueCache.has(fmt.slug)) return leagueCache.get(fmt.slug);
    const res = await fetch(`../${fmt.file}`);
    if (!res.ok) throw new Error(`No se pudo cargar ${fmt.file}`);
    const data = await res.json();
    leagueCache.set(fmt.slug, data);
    return data;
  }

  function renderResults(out) {
    const resEl = document.getElementById("cb-results");
    if (!resEl) return;

    const summaryHtml = `
      <section class="cb-summary" aria-label="Resumen de evaluación">
        <div class="cb-stat"><b>${esc(out.totalInventory)}</b><span>En Mi Caja</span></div>
        <div class="cb-stat"><b>${esc(out.eligibleCount)}</b><span>Elegibles</span></div>
        <div class="cb-stat"><b>${esc(out.candidateSpeciesCount)}</b><span>Especies evaluadas</span></div>
        <div class="cb-stat"><b>${esc(out.totalCombinations)}</b><span>Tríos analizados</span></div>
        <div class="cb-stat"><b>${esc(out.statusCounts.ineligible || 0)}</b><span>No elegibles</span></div>
        <div class="cb-stat"><b>${esc(out.statusCounts.insufficient_data || 0)}</b><span>Datos insuficientes</span></div>
      </section>
    `;

    if (!out.totalInventory) {
      resEl.innerHTML = summaryHtml + `
        <div class="cb-empty">
          <h3>Tu caja está vacía</h3>
          <p>Añade al menos 3 Pokémon de especies diferentes en Mi Caja para generar equipos.</p>
          <a href="/mi-caja/" class="cb-btn cb-btn-primary" style="text-decoration:none;display:inline-flex">Ir a Mi Caja →</a>
        </div>
      `;
      return;
    }

    if (!out.teams.length) {
      resEl.innerHTML = summaryHtml + `
        <div class="cb-empty">
          <h3>No se encontraron equipos válidos</h3>
          <p>Se necesitan al menos 3 especies distintas elegibles que cumplan los filtros y presupuestos activos.</p>
        </div>
      `;
      return;
    }

    const teamsHtml = out.teams.map((t, idx) => {
      const membersHtml = t.members.map((m, mi) => {
        const badgeCls = m.status === "complete_set" ? "is-ok" : m.status === "ready" ? "is-ok" : "is-warn";
        const fastTxt = m.fastMoveObj ? m.fastMoveObj.n : "—";
        const chTxt = m.chargedMoveObjs && m.chargedMoveObjs.length ? m.chargedMoveObjs.map((c) => c.n).join(" / ") : "—";
        const ivTxt = m.combatStats.ok
          ? `${m.combatStats.iv.atk}/${m.combatStats.iv.def}/${m.combatStats.iv.sta} · Nv. ${m.combatStats.effectiveLevel}`
          : "IV/Nivel sin completar";
        return `
          <div class="cb-member">
            <span class="cb-role">${esc(t.roles[mi])}</span>
            <h3>${esc(m.name)}${m.instance.nickname ? ` <small class="mu">(${esc(m.instance.nickname)})</small>` : ""}</h3>
            <div class="cb-meta">${m.effectiveCp !== null ? esc(m.effectiveCp) + " PC" : "PC —"} · ${esc(ivTxt)}</div>
            <div class="cb-meta">Ataques: ${esc(fastTxt)} · ${esc(chTxt)}</div>
            <div class="cb-badges">
              <span class="cb-badge ${badgeCls}">${esc(STATUS_LABEL[m.status] || m.status)}</span>
              ${m.bbActive ? `<span class="cb-badge is-ok">BB +1 activo</span>` : (m.instance.isBestBuddy ? `<span class="cb-badge">Cinta BB</span>` : "")}
              ${m.instance.isShadow ? `<span class="cb-badge is-warn">Oscuro</span>` : ""}
            </div>
          </div>
        `;
      }).join("");

      const compHtml = Object.entries(t.components).map(([k, v]) => {
        const wPct = Math.round((t.weights[k] || 0) * 100);
        return `<div><span>${esc(COMP_LABEL[k] || k)} (${wPct}%)</span><strong>${v === null ? "Sin datos" : Math.round(v) + "/100"}</strong></div>`;
      }).join("");

      const wkTxt = t.sharedWeaknesses.length
        ? t.sharedWeaknesses.map((w) => `${TYPES_ES[w.type] || w.type} (×${w.count})`).join(", ")
        : "Sin debilidades compartidas";
      const covTxt = t.coveredThreats.length ? t.coveredThreats.map((x) => x.name).join(", ") : "—";
      const dngTxt = t.dangerousThreats.length ? t.dangerousThreats.map((x) => x.name).join(", ") : "Ninguna crítica";
      const reqTxt = t.requiredMoves.length
        ? t.requiredMoves.map((r) => `${r.species}: ${r.name}${r.legacy ? " (MT élite)" : ""}`).join(" · ")
        : "Ninguno pendiente";

      return `
        <article class="cb-team-card">
          <div class="cb-team-head">
            <h2>#${idx + 1} · Equipo ${esc(t.archetype)}</h2>
            <span class="cb-score-pill">${esc(t.score)} / 100</span>
          </div>
          <div class="cb-badges">
            <span class="cb-badge ${t.status === "complete_set" ? "is-ok" : "is-warn"}">${esc(STATUS_LABEL[t.status] || t.status)}</span>
            <span class="cb-badge">Datos usados: ${Math.round(t.knownWeightRatio * 100)}%</span>
            <span class="cb-badge">Origen: ${esc(t.dataOrigin.matchups)}</span>
            ${t.bestBuddyMemberName ? `<span class="cb-badge is-ok">Mejor Compañero: ${esc(t.bestBuddyMemberName)}</span>` : ""}
          </div>
          <div class="cb-members">${membersHtml}</div>
          <div class="cb-breakdown" aria-label="Desglose de puntuación">${compHtml}</div>
          <div class="cb-details">
            <p><strong>Debilidades compartidas:</strong> ${esc(wkTxt)}</p>
            <p><strong>Amenazas cubiertas (estimación):</strong> ${esc(covTxt)}</p>
            <p><strong>Amenazas peligrosas (estimación):</strong> ${esc(dngTxt)}</p>
            <p><strong>Movimientos recomendados pendientes:</strong> ${esc(reqTxt)}</p>
            <p><strong>Coste pendiente estimado:</strong> ${t.totalPendingDust !== null ? fmtNum(t.totalPendingDust) + " Polvos" : "Sin datos"} · ${t.totalPendingXL} XL</p>
          </div>
        </article>
      `;
    }).join("");

    resEl.innerHTML = summaryHtml + `<div class="cb-teams">${teamsHtml}</div>`;
  }

  async function runBuilder() {
    const statusEl = document.getElementById("cb-status");
    const slug = document.getElementById("cb-format").value;
    const fmt = getFormatList().find((f) => f.slug === slug) || getFormatList()[0];
    statusEl.textContent = "Cargando datos del formato y calculando…";
    try {
      const rankingList = await loadLeague(fmt);
      const maxDustRaw = document.getElementById("cb-max-dust").value;
      const maxXlRaw = document.getElementById("cb-max-xl").value;
      const out = Engine.buildTopTeams(
        store,
        { formatMeta: fmt, rankingList, dexRows, movesMeta, dexNumMap },
        {
          activeBestBuddyId: document.getElementById("cb-bb").value || null,
          readyOnly: document.getElementById("cb-ready-only").checked,
          excludeShadow: document.getElementById("cb-no-shadow").checked,
          excludeXL: document.getElementById("cb-no-xl").checked,
          excludeLegacy: document.getElementById("cb-no-legacy").checked,
          prioritizeFavorites: document.getElementById("cb-prio-fav").checked,
          prioritizeBudget: document.getElementById("cb-prio-budget").checked,
          maxDust: maxDustRaw === "" ? null : Number(maxDustRaw),
          maxXL: maxXlRaw === "" ? null : Number(maxXlRaw),
        }
      );
      renderResults(out);
      statusEl.textContent = `Listo · ${out.teams.length} equipo(s) mostrados (${out.dexSource}).`;
    } catch (err) {
      statusEl.textContent = `Error: ${err.message}`;
    }
  }

  async function init() {
    store = StoreLib.createCajaStore();
    store.load();
    try {
      const [fmtRes, dexRes, mvRes, dmRes] = await Promise.all([
        fetch("../data/formatos.json"),
        fetch("../data/dex.json"),
        fetch("../data/moves_meta.json"),
        fetch("../data/species_dex_map.json"),
      ]);
      if (fmtRes.ok) formatosMeta = await fmtRes.json();
      if (dexRes.ok) dexRows = await dexRes.json();
      if (mvRes.ok) movesMeta = await mvRes.json();
      if (dmRes.ok) dexNumMap = await dmRes.json();
    } catch (_) {
      // Continuar con datos parciales si alguno falla
    }

    renderShell();
    document.getElementById("cb-run").addEventListener("click", runBuilder);
    document.getElementById("cb-format").addEventListener("change", runBuilder);
    await runBuilder();
  }

  init();
})();
