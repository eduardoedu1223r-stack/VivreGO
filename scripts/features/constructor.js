/* Constructor Inteligente de Equipos PvP — Fase 3 (/constructor/).
 * Integra: estados en 2 ejes, análisis desplegable, sustitución inteligente (motor Fase 2),
 * Mis Equipos (vivrego_equipos_v1), enlaces URL verificados y VivreGO Coach determinista.
 */
(function () {
  "use strict";

  const rootEl = document.getElementById("constructor-app");
  if (!rootEl) return;

  const StoreLib = window.VivregoCajaStore;
  const Engine = window.VivregoTeamBuilder;
  const SavedLib = window.VivregoMisEquiposStore;
  const StatusLib = window.VivregoTeamStatus;
  const CoachLib = window.VivregoCoach;

  if (!StoreLib || !Engine || !SavedLib || !StatusLib) {
    rootEl.textContent = "No se pudo inicializar el Constructor de Equipos.";
    return;
  }

  const esc = StatusLib.escapeHtml;
  const TYPES_ES = {
    normal: "Normal", fire: "Fuego", water: "Agua", electric: "Eléctrico",
    grass: "Planta", ice: "Hielo", fighting: "Lucha", poison: "Veneno",
    ground: "Tierra", flying: "Volador", psychic: "Psíquico", bug: "Bicho",
    rock: "Roca", ghost: "Fantasma", dragon: "Dragón", dark: "Siniestro",
    steel: "Acero", fairy: "Hada",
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

  let cajaStore = null;
  let savedStore = null;
  let formatosMeta = { copas_activas: [], formatos: {} };
  let dexRows = [];
  let movesMeta = {};
  let dexNumMap = null;
  let currentMetaId = null;
  const leagueCache = new Map();

  let lastTeams = [];
  let lastBuildOut = null;
  let lastFormat = null;
  let lastRankingList = [];
  let lastOpts = {};
  let selectedCoachTeamIdx = 0;
  let lastSubstitutions = [];
  let selectedSub = null;
  let compareSelection = [];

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
    const items = cajaStore.getAll().filter((x) => x.isBestBuddy);
    const dexMap = new Map(dexRows.map((r) => [String(r[0]).toLowerCase(), r[1]]));
    return items.map((x) => {
      const name = dexMap.get(String(x.speciesId).toLowerCase()) || x.speciesId;
      const lbl = x.nickname ? `${name} (${x.nickname})` : name;
      return `<option value="${esc(x.instanceId)}">${esc(lbl)}${x.cp !== null ? " · " + esc(x.cp) + " PC" : ""}</option>`;
    }).join("");
  }

  function renderShell() {
    const fmtOptions = getFormatList().map((f) => `<option value="${esc(f.slug)}">${esc(f.label)}</option>`).join("");
    const metaNote = currentMetaId
      ? `Versión real del meta: <code>${esc(String(currentMetaId).slice(0, 12))}</code>`
      : "Versión real del meta: no verificable (sin commit_sha ni fecha en metadatos)";

    rootEl.innerHTML = `
      <div class="cb-page">
        <a href="/" class="back">← Volver al inicio</a>
        <div class="cb-head">
          <h1>Constructor de Equipos PvP</h1>
          <p class="sub">Evalúa tu inventario de <a href="/mi-caja/">Mi Caja</a>, guarda tus favoritos en Mis Equipos, analiza sustituciones reales y consulta a VivreGO Coach.</p>
        </div>

        <p class="cb-note"><strong>Transparencia de datos:</strong> Los combates son <em>estimaciones heurísticas/matemáticas</em> con las estadísticas reales de cada ejemplar (NO simulaciones 3v3 oficiales de PvPoke). ${metaNote}. Nota: <code>localStorage</code> es local y no se sincroniza entre dispositivos.</p>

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
                ${getBestBuddyOptions()}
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
            <div class="cb-field" style="grid-column:1 / -1">
              <label for="cb-exclude">Excluir especies en este cálculo (opcional, separadas por coma)</label>
              <input type="text" id="cb-exclude" placeholder="Ej. cramorant, mimikyu">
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
        <div id="cb-sub-mount"></div>

        ${CoachLib ? `
        <section class="cb-coach" id="cb-coach-section" aria-label="VivreGO Coach determinista">
          <h2>VivreGO Coach</h2>
          <p class="mu" style="margin:0">Respuestas 100 % deterministas basadas únicamente en los datos del motor de Fase 2 (sin APIs externas).</p>
          <div class="cb-chips" id="cb-coach-chips">
            ${CoachLib.QUESTIONS.map((q) => `<button type="button" class="cb-btn cb-btn-sm" data-coach-q="${esc(q.id)}">${esc(q.label)}</button>`).join("")}
          </div>
          <div class="cb-coach-ans" id="cb-coach-ans">Elige una pregunta rápida para analizar el equipo seleccionado.</div>
        </section>` : ""}

        <section class="cb-saved-section" aria-label="Mis Equipos guardados">
          <h2>Mis Equipos</h2>
          <div id="cb-saved-corrupt" class="cb-note" style="border-color:var(--red);color:var(--red)" hidden></div>
          <div id="cb-saved-list" class="cb-saved-grid"></div>
          <div id="cb-compare-mount"></div>
        </section>
      </div>

      <dialog id="cb-save-dialog" class="cb-dialog" aria-labelledby="cb-save-title">
        <form id="cb-save-form" class="cb-dialog-body">
          <h2 id="cb-save-title" style="margin:0">Guardar en Mis Equipos</h2>
          <input type="hidden" id="cb-save-idx">
          <input type="hidden" id="cb-save-edit-id">
          <div class="cb-field">
            <label for="cb-save-name">Nombre del equipo</label>
            <input type="text" id="cb-save-name" maxlength="80" required placeholder="Ej. Mi trío Súper">
          </div>
          <div class="cb-field">
            <label for="cb-save-notes">Notas (opcional)</label>
            <textarea id="cb-save-notes" maxlength="500" style="min-height:70px;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--ink)" placeholder="Ej. Abrir agresivo contra Hada…"></textarea>
          </div>
          <div class="cb-dialog-foot">
            <button type="button" class="cb-btn cb-btn-sm" id="cb-save-cancel">Cancelar</button>
            <button type="submit" class="cb-btn cb-btn-sm cb-btn-primary">Guardar</button>
          </div>
        </form>
      </dialog>
    `;
  }

  function axisBadgeClass(val) {
    if (val === "ELEGIBLE AHORA" || val === "LISTO") return "is-ok";
    if (val === "NO ELEGIBLE") return "is-bad";
    return "is-warn";
  }

  function renderResults(out) {
    const resEl = document.getElementById("cb-results");
    if (!resEl) return;

    const unverifiedTotal = Number.isFinite(Number(out.unverifiedCount))
      ? out.unverifiedCount
      : (out.statusCounts.insufficient_data || 0);
    const summaryHtml = `
      <section class="cb-summary" aria-label="Resumen de evaluación">
        <div class="cb-stat"><b>${esc(out.totalInventory)}</b><span>En Mi Caja</span></div>
        <div class="cb-stat"><b>${esc(out.eligibleCount)}</b><span>Elegibles</span></div>
        <div class="cb-stat"><b>${esc(out.candidateSpeciesCount)}</b><span>Especies evaluadas</span></div>
        <div class="cb-stat"><b>${esc(out.totalCombinations)}</b><span>Tríos analizados</span></div>
        <div class="cb-stat"><b>${esc(out.statusCounts.ineligible || 0)}</b><span>No elegibles</span></div>
        <div class="cb-stat"><b>${esc(unverifiedTotal)}</b><span>Sin verificar / faltan datos</span></div>
      </section>
    `;

    if (!out.totalInventory) {
      resEl.innerHTML = summaryHtml + `
        <div class="cb-empty">
          <h3>Tu caja está vacía</h3>
          <p>Añade al menos 3 Pokémon de especies distintas en Mi Caja para generar equipos.</p>
          <a href="/mi-caja/" class="cb-btn cb-btn-primary" style="text-decoration:none;display:inline-flex">Ir a Mi Caja →</a>
        </div>`;
      return;
    }

    if (!out.teams.length) {
      resEl.innerHTML = summaryHtml + `
        <div class="cb-empty">
          <h3>No se encontraron equipos válidos</h3>
          <p>Se requieren al menos 3 especies distintas elegibles que cumplan los filtros activos. Nunca se rellena con duplicados ni inválidos.</p>
        </div>`;
      return;
    }

    const teamsHtml = out.teams.slice(0, 5).map((t, idx) => {
      const axes = StatusLib.classifyTeamTwoAxes(t);
      const membersHtml = t.members.map((m, mi) => {
        const legacySet = new Set(m.movesInfo && Array.isArray(m.movesInfo.ownedLegacyMoves) ? m.movesInfo.ownedLegacyMoves : []);
        const fmtMv = (mv) => legacySet.has(mv.id) ? `${esc(mv.n)} <span class="cb-badge is-warn">Legacy / MT élite</span>` : esc(mv.n);
        const fastTxt = m.fastMoveObj ? fmtMv(m.fastMoveObj) : "—";
        const chTxt = m.chargedMoveObjs && m.chargedMoveObjs.length ? m.chargedMoveObjs.map(fmtMv).join(" / ") : "—";
        const ivTxt = m.combatStats.ok
          ? `${m.combatStats.iv.atk}/${m.combatStats.iv.def}/${m.combatStats.iv.sta} · Nv. ${m.combatStats.effectiveLevel}`
          : "IV/Nivel sin verificar";
        const ivUrl = StatusLib.buildIvUrl(m, lastFormat ? lastFormat.slug : "super");
        return `
          <div class="cb-member">
            <span class="cb-role">${esc(t.roles[mi])}</span>
            <h3>${esc(m.name)}${m.instance.nickname ? ` <small class="mu">(Apodo: ${esc(m.instance.nickname)})</small>` : ""}</h3>
            <div class="cb-meta">${m.effectiveCp !== null ? esc(m.effectiveCp) + " PC" : "PC —"} · ${esc(ivTxt)}</div>
            <div class="cb-meta">Ataques: ${fastTxt} · ${chTxt}</div>
            <div class="cb-badges">
              ${m.bbActive ? `<span class="cb-badge is-ok">BB +1 activo</span>` : (m.instance.isBestBuddy ? `<span class="cb-badge">Cinta BB</span>` : "")}
              ${m.instance.isShadow ? `<span class="cb-badge is-warn">Oscuro</span>` : ""}
              ${m.instance.isPurified ? `<span class="cb-badge">Purificado</span>` : ""}
              ${m.instance.isLucky ? `<span class="cb-badge">Con suerte</span>` : ""}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">
              <button type="button" class="cb-btn cb-btn-sm" data-sub-team="${idx}" data-sub-slot="${mi}">Sustituir</button>
              <a href="${esc(ivUrl)}" class="cb-btn cb-btn-sm" style="text-decoration:none">Ver IV</a>
            </div>
          </div>`;
      }).join("");

      const compHtml = Object.entries(t.components).map(([k, v]) => {
        const wPct = Math.round((t.weights[k] || 0) * 100);
        return `<div><span>${esc(COMP_LABEL[k] || k)} (${wPct}%)</span><strong>${v === null ? "Sin datos" : Math.round(v) + "/100"}</strong></div>`;
      }).join("");

      const wkTxt = t.sharedWeaknesses.length
        ? t.sharedWeaknesses.map((w) => `${TYPES_ES[w.type] || w.type} (×${w.count}${w.doubleCount ? ", " + w.doubleCount + " doble" : ""})`).join(", ")
        : "Sin debilidades compartidas";
      const covTxt = t.coveredThreats.length ? t.coveredThreats.map((x) => x.name).join(", ") : "—";
      const dngTxt = t.dangerousThreats.length ? t.dangerousThreats.map((x) => x.name).join(", ") : "Ninguna crítica";
      const reqTxt = t.requiredMoves.length
        ? t.requiredMoves.map((r) => `${r.species}: ${r.name}${r.legacy ? " (Legacy / MT élite)" : ""}`).join(" · ")
        : "Ninguno pendiente";
      const missingCompTxt = Array.isArray(t.missingComponents) && t.missingComponents.length
        ? t.missingComponents.map((k) => COMP_LABEL[k] || k).join(", ")
        : "Ninguno";
      const memberMissingTxt = t.members
        .map((m) => {
          const miss = [];
          if (!m.combatStats || !m.combatStats.ok) {
            if (!m.instance.iv || !Number.isInteger(m.instance.iv.atk) || !Number.isInteger(m.instance.iv.def) || !Number.isInteger(m.instance.iv.sta)) miss.push("IV");
            if (!Number.isFinite(Number(m.instance.level))) miss.push("nivel");
          }
          if (!m.movesInfo || !m.movesInfo.ownedFast) miss.push("ataque rápido");
          if (!m.movesInfo || !Array.isArray(m.movesInfo.ownedCharged) || m.movesInfo.ownedCharged.length === 0) miss.push("ataque cargado");
          return miss.length ? `${m.name}: ${miss.join(", ")}` : "";
        })
        .filter(Boolean)
        .join(" · ");

      const STATS_ORIGIN_LABEL = {
        calculado_instancia: "Cálculo real por ejemplar",
        mixto_o_parcial: "Datos mixtos o parciales",
      };
      const MATCHUP_ORIGIN_LABEL = {
        heuristica_instancia: "Estimación heurística 1v1",
        sin_simulacion: "Sin simulación disponible",
      };
      const anUrl = StatusLib.buildAnalyzerUrl(t.members, lastFormat ? lastFormat.slug : "super");
      const invUrl = StatusLib.buildInvestPlannerUrl();

      return `
        <article class="cb-team-card" data-team-idx="${idx}">
          <div class="cb-team-head">
            <h2>#${idx + 1} · Equipo ${esc(t.archetype)}</h2>
            <span class="cb-score-pill">${esc(t.score)} / 100</span>
          </div>
          <div class="cb-axes">
            <span class="cb-badge ${axisBadgeClass(axes.eligibility)}">Elegibilidad: ${esc(axes.eligibility)}</span>
            <span class="cb-badge ${axisBadgeClass(axes.readiness)}">Preparación: ${esc(axes.readiness)}</span>
            <span class="cb-badge">Cobertura de análisis: ${Math.round(t.knownWeightRatio * 100)}%</span>
          </div>
          <div class="cb-members">${membersHtml}</div>
          <details class="cb-analysis">
            <summary>Análisis detallado y procedencia de datos</summary>
            <div class="cb-breakdown" style="margin-bottom:8px">${compHtml}</div>
            <div class="cb-details">
              <p><strong>Componentes de análisis sin datos:</strong> ${esc(missingCompTxt)}</p>
              <p><strong>Datos pendientes en ejemplares:</strong> ${esc(memberMissingTxt || "Ninguno")}</p>
              <p><strong>Debilidades compartidas (Cálculo propio):</strong> ${esc(wkTxt)}</p>
              <p><strong>Amenazas cubiertas (estimación heurística 1v1):</strong> ${esc(covTxt)}</p>
              <p><strong>Amenazas peligrosas (estimación heurística 1v1):</strong> ${esc(dngTxt)}</p>
              <p><strong>Movimientos recomendados pendientes (rankings):</strong> ${esc(reqTxt)}</p>
              <p><strong>Coste pendiente estimado (Cálculo propio):</strong> ${t.totalPendingDust !== null ? fmtNum(t.totalPendingDust) + " Polvos" : "Sin datos"} · ${t.totalPendingXL} XL</p>
              <p class="mu"><strong>Origen:</strong> estadísticas=${esc(STATS_ORIGIN_LABEL[t.dataOrigin.stats] || t.dataOrigin.stats)}, enfrentamientos=${esc(MATCHUP_ORIGIN_LABEL[t.dataOrigin.matchups] || t.dataOrigin.matchups)}, simulación oficial PvPoke=${t.dataOrigin.officialPvPoke ? "sí" : "no"}.</p>
            </div>
          </details>
          <div class="cb-team-actions">
            <button type="button" class="cb-btn cb-btn-sm cb-btn-primary" data-save-team="${idx}">Guardar en Mis Equipos</button>
            <button type="button" class="cb-btn cb-btn-sm" data-coach-select="${idx}">Consultar Coach</button>
            <a href="${esc(anUrl)}" class="cb-btn cb-btn-sm" style="text-decoration:none">Abrir en Analizador</a>
            <a href="${esc(invUrl)}" class="cb-btn cb-btn-sm" style="text-decoration:none">Planificador</a>
            <button type="button" class="cb-btn cb-btn-sm" data-copy-share="${idx}">Copiar enlace</button>
          </div>
        </article>`;
    }).join("");

    resEl.innerHTML = summaryHtml + `<div class="cb-teams">${teamsHtml}</div>`;
  }

  function renderSubstitutions(teamIdx, slotIdx) {
    const mount = document.getElementById("cb-sub-mount");
    const team = lastTeams[teamIdx];
    if (!mount || !team || !lastFormat) return;
    selectedCoachTeamIdx = teamIdx;
    const subs = StatusLib.evaluateSubstitutions(
      team,
      slotIdx,
      cajaStore,
      { formatMeta: lastFormat, rankingList: lastRankingList, dexRows, movesMeta, dexNumMap },
      Engine,
      lastOpts
    );
    lastSubstitutions = subs;
    selectedSub = subs[0] || null;
    const replacing = team.members[slotIdx];

    if (!subs.length) {
      mount.innerHTML = `
        <section class="cb-panel cb-sub-panel">
          <div class="cb-sub-top">
            <strong>Sustitución para ${esc(replacing.name)}</strong>
            <button type="button" class="cb-btn cb-btn-sm" id="cb-sub-close">Cerrar</button>
          </div>
          <p class="mu" style="margin:0">No hay otros ejemplares elegibles en Mi Caja que cumplan las reglas de especie única (Pokédex Nacional) y Mejor Compañero.</p>
        </section>`;
      return;
    }

    const rows = subs.slice(0, 6).map((s, si) => `
      <div class="cb-sub-row">
        <div class="cb-sub-top">
          <strong>${esc(s.candidate.name)}${s.candidate.instance.nickname ? ` (${esc(s.candidate.instance.nickname)})` : ""}</strong>
          <span class="cb-badge ${s.scoreDelta >= 0 ? "is-ok" : "is-warn"}">${s.scoreDelta >= 0 ? "+" : ""}${esc(s.scoreDelta)} pts (${esc(s.newTeam.score)}/100)</span>
        </div>
        <div class="cb-meta">
          Ganadas: ${esc(s.threatsGained.length ? s.threatsGained.slice(0, 3).join(", ") : "—")} ·
          Perdidas: ${esc(s.threatsLost.length ? s.threatsLost.slice(0, 3).join(", ") : "—")} ·
          Coste: ${s.costDelta !== null ? (s.costDelta >= 0 ? "+" : "") + fmtNum(s.costDelta) + " Polvos" : "sin datos"}
          ${s.archetypeChange ? " · Estructura: " + esc(s.archetypeChange) : ""}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button type="button" class="cb-btn cb-btn-sm cb-btn-primary" data-apply-sub="${si}" data-sub-t="${teamIdx}" data-sub-s="${slotIdx}">Aplicar sustitución</button>
        </div>
      </div>`).join("");

    mount.innerHTML = `
      <section class="cb-panel cb-sub-panel">
        <div class="cb-sub-top">
          <strong>Sustitución inteligente para ${esc(replacing.name)} (${esc(team.roles[slotIdx])})</strong>
          <button type="button" class="cb-btn cb-btn-sm" id="cb-sub-close">Cerrar</button>
        </div>
        <p class="mu" style="margin:0">Recalculado con el motor completo de Fase 2 usando únicamente ejemplares actuales de Mi Caja (excluyendo el sustituido y duplicados de Pokédex Nacional).</p>
        ${rows}
      </section>`;
  }

  function renderSavedTeams() {
    const listEl = document.getElementById("cb-saved-list");
    const corruptEl = document.getElementById("cb-saved-corrupt");
    if (!listEl) return;

    const meta = savedStore.getMeta();
    if (corruptEl) {
      corruptEl.hidden = !meta.corrupt;
      if (meta.corrupt) corruptEl.textContent = meta.corruptError || "Datos corruptos en vivrego_equipos_v1.";
    }

    const teams = savedStore.getAll();
    if (!teams.length) {
      listEl.innerHTML = `<p class="mu">Aún no has guardado equipos en Mis Equipos.</p>`;
      return;
    }

    listEl.innerHTML = teams.map((t) => {
      const metaState = SavedLib.detectMetaChange(t.metaId, currentMetaId);
      const metaBadge = metaState === "changed"
        ? `<span class="cb-badge is-warn">El meta ha cambiado</span>`
        : metaState === "unchanged"
        ? `<span class="cb-badge is-ok">Meta vigente</span>`
        : `<span class="cb-badge">No se puede verificar si el meta ha cambiado</span>`;

      const snapStatus = SavedLib.resolveSnapshotStatus(t, cajaStore);
      const memTxt = snapStatus.map((m) =>
        `${esc(m.snapshot.name)}${!m.existsInCaja ? ' <span class="cb-badge is-bad">Eliminado de Mi Caja</span>' : ""}`
      ).join(" · ");

      const anUrl = StatusLib.buildAnalyzerUrl(t.members, t.formatSlug);
      const isCmp = compareSelection.includes(t.id);

      return `
        <article class="cb-saved-card">
          <div class="cb-team-head">
            <h3 style="margin:0">${esc(t.name)}</h3>
            <span class="cb-score-pill" style="font-size:.9rem">${t.score !== null ? esc(t.score) + "/100" : "—"}</span>
          </div>
          <div class="cb-badges">
            <span class="cb-badge">${esc(t.formatLabel)}</span>
            <span class="cb-badge">${esc(t.archetype)}</span>
            <span class="cb-badge">Motor v${esc(t.engineVersion)}</span>
            ${metaBadge}
          </div>
          <div class="cb-meta">${memTxt}</div>
          ${t.notes ? `<p class="mu" style="margin:0;white-space:pre-wrap">${esc(t.notes)}</p>` : ""}
          <div class="cb-team-actions">
            <button type="button" class="cb-btn cb-btn-sm" data-saved-cmp="${esc(t.id)}">${isCmp ? "Quitar de comparar" : "Comparar"}</button>
            <button type="button" class="cb-btn cb-btn-sm" data-saved-edit="${esc(t.id)}">Editar</button>
            <a href="${esc(anUrl)}" class="cb-btn cb-btn-sm" style="text-decoration:none">Analizador</a>
            <button type="button" class="cb-btn cb-btn-sm cb-btn-danger" data-saved-del="${esc(t.id)}">Eliminar</button>
          </div>
        </article>`;
    }).join("");

    renderCompareBox();
  }

  function renderCompareBox() {
    const mount = document.getElementById("cb-compare-mount");
    if (!mount) return;
    if (compareSelection.length !== 2) {
      mount.innerHTML = "";
      return;
    }
    const a = savedStore.getById(compareSelection[0]);
    const b = savedStore.getById(compareSelection[1]);
    if (!a || !b) {
      mount.innerHTML = "";
      return;
    }
    const diff = a.score !== null && b.score !== null ? Math.round((a.score - b.score) * 10) / 10 : null;
    mount.innerHTML = `
      <div class="cb-compare-box">
        <div class="cb-sub-top">
          <strong>Comparación: ${esc(a.name)} vs ${esc(b.name)}</strong>
          <button type="button" class="cb-btn cb-btn-sm" id="cb-cmp-clear">Cerrar</button>
        </div>
        <div class="cb-meta" style="margin-top:6px">
          ${esc(a.name)}: <b>${a.score !== null ? esc(a.score) + "/100" : "—"}</b> (${esc(a.archetype)}, ${esc(a.formatLabel)}) ·
          ${esc(b.name)}: <b>${b.score !== null ? esc(b.score) + "/100" : "—"}</b> (${esc(b.archetype)}, ${esc(b.formatLabel)})
          ${diff !== null ? ` · Diferencia: <b>${diff >= 0 ? "+" : ""}${esc(diff)} pts</b>` : ""}
        </div>
      </div>`;
  }

  function openSaveDialog(teamIdx, editId) {
    const dlg = document.getElementById("cb-save-dialog");
    document.getElementById("cb-save-idx").value = teamIdx !== null ? String(teamIdx) : "";
    document.getElementById("cb-save-edit-id").value = editId || "";
    if (editId) {
      const existing = savedStore.getById(editId);
      document.getElementById("cb-save-title").textContent = "Editar equipo guardado";
      document.getElementById("cb-save-name").value = existing ? existing.name : "";
      document.getElementById("cb-save-notes").value = existing ? existing.notes : "";
    } else {
      const t = lastTeams[teamIdx];
      document.getElementById("cb-save-title").textContent = "Guardar en Mis Equipos";
      document.getElementById("cb-save-name").value = t && lastFormat ? `${lastFormat.label} · ${t.archetype}` : "Mi equipo";
      document.getElementById("cb-save-notes").value = "";
    }
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  }

  async function loadLeague(fmt) {
    if (leagueCache.has(fmt.slug)) return leagueCache.get(fmt.slug);
    const res = await fetch(`../${fmt.file}`);
    if (!res.ok) throw new Error(`No se pudo cargar ${fmt.file}`);
    const data = await res.json();
    leagueCache.set(fmt.slug, data);
    return data;
  }

  async function runBuilder() {
    const statusEl = document.getElementById("cb-status");
    const slug = document.getElementById("cb-format").value;
    const fmt = getFormatList().find((f) => f.slug === slug) || getFormatList()[0];
    statusEl.textContent = "Calculando…";
    try {
      const rankingList = await loadLeague(fmt);
      const maxDustRaw = document.getElementById("cb-max-dust").value;
      const maxXlRaw = document.getElementById("cb-max-xl").value;
      lastFormat = fmt;
      lastRankingList = rankingList;
      lastOpts = {
        activeBestBuddyId: document.getElementById("cb-bb").value || null,
        readyOnly: document.getElementById("cb-ready-only").checked,
        excludeShadow: document.getElementById("cb-no-shadow").checked,
        excludeXL: document.getElementById("cb-no-xl").checked,
        excludeLegacy: document.getElementById("cb-no-legacy").checked,
        prioritizeFavorites: document.getElementById("cb-prio-fav").checked,
        prioritizeBudget: document.getElementById("cb-prio-budget").checked,
        excludedSpecies: document.getElementById("cb-exclude") ? document.getElementById("cb-exclude").value : "",
        maxDust: maxDustRaw === "" ? null : Number(maxDustRaw),
        maxXL: maxXlRaw === "" ? null : Number(maxXlRaw),
      };
      const out = Engine.buildTopTeams(
        cajaStore,
        { formatMeta: fmt, rankingList, dexRows, movesMeta, dexNumMap },
        lastOpts
      );
      lastTeams = out.teams;
      lastBuildOut = out;
      selectedCoachTeamIdx = 0;
      lastSubstitutions = [];
      selectedSub = null;
      document.getElementById("cb-sub-mount").innerHTML = "";
      renderResults(out);
      statusEl.textContent = `Listo · ${out.teams.length} equipo(s) válidos encontrados.`;
    } catch (err) {
      statusEl.textContent = `Error: ${err.message}`;
    }
  }

  function bindEvents() {
    document.getElementById("cb-run").addEventListener("click", runBuilder);
    document.getElementById("cb-format").addEventListener("change", runBuilder);

    rootEl.addEventListener("click", (e) => {
      const subBtn = e.target.closest("[data-sub-team]");
      if (subBtn) {
        renderSubstitutions(Number(subBtn.getAttribute("data-sub-team")), Number(subBtn.getAttribute("data-sub-slot")));
        return;
      }
      if (e.target.id === "cb-sub-close") {
        document.getElementById("cb-sub-mount").innerHTML = "";
        return;
      }
      const applyBtn = e.target.closest("[data-apply-sub]");
      if (applyBtn) {
        const si = Number(applyBtn.getAttribute("data-apply-sub"));
        const ti = Number(applyBtn.getAttribute("data-sub-t"));
        const sub = lastSubstitutions[si];
        if (!sub || !window.confirm(`¿Aplicar sustitución por ${sub.candidate.name}?`)) return;
        lastTeams[ti] = sub.newTeam;
        selectedCoachTeamIdx = ti;
        document.getElementById("cb-sub-mount").innerHTML = "";
        const nextOut = lastBuildOut
          ? Object.assign({}, lastBuildOut, { teams: lastTeams })
          : {
              totalInventory: cajaStore.getAll().length,
              eligibleCount: cajaStore.getAll().length,
              candidateSpeciesCount: lastTeams.length ? 3 : 0,
              totalCombinations: 1,
              statusCounts: { ineligible: 0, insufficient_data: 0 },
              unverifiedCount: 0,
              teams: lastTeams,
            };
        renderResults(nextOut);
        return;
      }
      const saveBtn = e.target.closest("[data-save-team]");
      if (saveBtn) {
        openSaveDialog(Number(saveBtn.getAttribute("data-save-team")), null);
        return;
      }
      const copyBtn = e.target.closest("[data-copy-share]");
      if (copyBtn) {
        const t = lastTeams[Number(copyBtn.getAttribute("data-copy-share"))];
        if (!t) return;
        const url = window.location.origin + StatusLib.buildAnalyzerUrl(t.members, lastFormat ? lastFormat.slug : "super");
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => {
            document.getElementById("cb-status").textContent = "Enlace copiado (solo lectura; localStorage no se sincroniza).";
          });
        }
        return;
      }
      const coachSel = e.target.closest("[data-coach-select]");
      if (coachSel) {
        selectedCoachTeamIdx = Number(coachSel.getAttribute("data-coach-select"));
        const sec = document.getElementById("cb-coach-section");
        if (sec) sec.scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      }
      const coachQ = e.target.closest("[data-coach-q]");
      if (coachQ && CoachLib) {
        const qid = coachQ.getAttribute("data-coach-q");
        const comparedTeam = compareSelection.length ? savedStore.getById(compareSelection[0]) : (savedStore.getAll()[0] || null);
        const res = CoachLib.answer(qid, {
          team: lastTeams[selectedCoachTeamIdx] || null,
          substitutions: lastSubstitutions,
          selectedSub,
          comparedTeam,
        });
        const srcLabels = typeof CoachLib.labelSources === "function" ? CoachLib.labelSources(res.sources) : (res.sources || []);
        document.getElementById("cb-coach-ans").innerHTML =
          `<div>${esc(res.text)}</div>` +
          (srcLabels.length ? `<div class="mu" style="margin-top:6px">Fuentes: ${esc(srcLabels.join(", "))} · Modo determinista</div>` : "");
        return;
      }
      const edSaved = e.target.closest("[data-saved-edit]");
      if (edSaved) {
        openSaveDialog(null, edSaved.getAttribute("data-saved-edit"));
        return;
      }
      const delSaved = e.target.closest("[data-saved-del]");
      if (delSaved) {
        const id = delSaved.getAttribute("data-saved-del");
        if (!window.confirm("¿Eliminar este equipo de Mis Equipos?")) return;
        savedStore.removeTeam(id);
        compareSelection = compareSelection.filter((x) => x !== id);
        renderSavedTeams();
        return;
      }
      const cmpSaved = e.target.closest("[data-saved-cmp]");
      if (cmpSaved) {
        const id = cmpSaved.getAttribute("data-saved-cmp");
        if (compareSelection.includes(id)) compareSelection = compareSelection.filter((x) => x !== id);
        else compareSelection = compareSelection.slice(-1).concat([id]);
        renderSavedTeams();
        return;
      }
      if (e.target.id === "cb-cmp-clear") {
        compareSelection = [];
        renderSavedTeams();
      }
    });

    document.getElementById("cb-save-cancel").addEventListener("click", () => {
      document.getElementById("cb-save-dialog").close();
    });

    document.getElementById("cb-save-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("cb-save-name").value;
      const notes = document.getElementById("cb-save-notes").value;
      const editId = document.getElementById("cb-save-edit-id").value;
      if (editId) {
        savedStore.updateTeam(editId, { name, notes });
      } else {
        const idx = Number(document.getElementById("cb-save-idx").value);
        const t = lastTeams[idx];
        if (t && lastFormat) {
          savedStore.saveTeam({
            name,
            notes,
            formatSlug: lastFormat.slug,
            formatLabel: lastFormat.label,
            engineVersion: StatusLib.ENGINE_VERSION,
            metaId: currentMetaId,
            score: t.score,
            archetype: t.archetype,
            members: t.members.map((m, mi) => ({
              instanceId: m.instance.instanceId,
              role: t.roles[mi],
              snapshot: {
                speciesId: m.speciesId,
                name: m.name,
                nickname: m.instance.nickname,
                cp: m.effectiveCp,
                level: m.instance.level,
                iv: m.instance.iv,
                moves: m.instance.moves,
                secondMoveUnlocked: m.instance.secondMoveUnlocked,
                isShadow: m.instance.isShadow,
                isPurified: m.instance.isPurified,
                isLucky: m.instance.isLucky,
                isBestBuddy: m.instance.isBestBuddy,
                bestBuddyActive: m.bbActive,
                types: m.types,
              },
            })),
          });
        }
      }
      document.getElementById("cb-save-dialog").close();
      renderSavedTeams();
    });
  }

  async function init() {
    cajaStore = StoreLib.createCajaStore();
    cajaStore.load();
    savedStore = SavedLib.createMisEquiposStore();
    savedStore.load();
    try {
      const [fmtRes, dexRes, mvRes, dmRes, metaRes] = await Promise.all([
        fetch("../data/formatos.json"),
        fetch("../data/dex.json"),
        fetch("../data/moves_meta.json"),
        fetch("../data/species_dex_map.json"),
        fetch("../data/metadatos_pvpoke.json"),
      ]);
      if (fmtRes.ok) formatosMeta = await fmtRes.json();
      if (dexRes.ok) dexRows = await dexRes.json();
      if (mvRes.ok) movesMeta = await mvRes.json();
      if (dmRes.ok) dexNumMap = await dmRes.json();
      if (metaRes.ok) {
        const metaObj = await metaRes.json();
        const sha = metaObj && typeof metaObj.commit_sha === "string" && metaObj.commit_sha !== "desconocido"
          ? metaObj.commit_sha
          : null;
        currentMetaId = sha || (metaObj && metaObj.fecha_descarga_utc ? String(metaObj.fecha_descarga_utc) : null);
      }
    } catch (_) {
      // Continuar con datos parciales
    }

    renderShell();
    bindEvents();
    renderSavedTeams();
    await runBuilder();
  }

  init();
})();
