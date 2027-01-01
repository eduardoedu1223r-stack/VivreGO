/* Helpers de Fase 3: Estados en 2 ejes, Sustitución inteligente (motor Fase 2),
 * URLs verificadas de VivreGO y escape XSS.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.VivregoTeamStatus = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const ENGINE_VERSION = "2.0.0";

  function escapeHtml(val) {
    return String(val === null || val === undefined ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* Dos ejes estrictamente separados:
   * 1) Elegibilidad: "ELEGIBLE AHORA" | "NO ELEGIBLE" | "NO VERIFICADO"
   * 2) Preparación (excluyente por prioridad):
   *    1. REQUIERE INVERSIÓN (prioridad más alta si es elegible y necesita subir nivel o falta cargado básico)
   *    2. MEJORABLE (elegible y cumple configuración principal, con mejoras opcionales pendientes)
   *    3. LISTO (elegible y sin mejoras pendientes según el motor)
   *    Si es NO ELEGIBLE -> "NO APLICA"
   */
  function classifyTeamTwoAxes(team) {
    const members = team && Array.isArray(team.members) ? team.members : [];
    if (members.length !== 3) {
      return { eligibility: "NO VERIFICADO", readiness: "NO VERIFICADO", reasons: ["El equipo no tiene 3 integrantes."] };
    }

    const hasIneligible = members.some((m) => m.status === "ineligible");
    if (hasIneligible) {
      return {
        eligibility: "NO ELEGIBLE",
        readiness: "NO APLICA",
        reasons: ["Al menos un integrante incumple las reglas o supera el tope de PC del formato."],
      };
    }

    const hasUnverified = members.some(
      (m) =>
        m.status === "insufficient_data" ||
        !(m.combatStats && m.combatStats.ok)
    );
    if (hasUnverified) {
      return {
        eligibility: "NO VERIFICADO",
        readiness: "NO VERIFICADO",
        reasons: ["Faltan datos necesarios (IV completos o nivel) para verificar el ejemplar."],
      };
    }

    // Prioridad 1: REQUIERE INVERSIÓN
    const needsInvestment = members.some(
      (m) =>
        m.status === "needs_investment" ||
        (m.costInfo && m.costInfo.powerUpNeeded) ||
        !(m.movesInfo && m.movesInfo.canBattleMoves)
    );
    if (needsInvestment) {
      return {
        eligibility: "ELEGIBLE AHORA",
        readiness: "REQUIERE INVERSIÓN",
        reasons: ["Es elegible actualmente, pero requiere subir nivel o completar ataques básicos para alcanzar su configuración objetivo."],
      };
    }

    // Prioridad 2: MEJORABLE (mejoras opcionales: 2.º ataque o movimiento recomendado)
    const improvable = members.some(
      (m) =>
        (m.costInfo && m.costInfo.needsSecondMove) ||
        (m.movesInfo && Array.isArray(m.movesInfo.missingRecommended) && m.movesInfo.missingRecommended.length > 0)
    );
    if (improvable) {
      return {
        eligibility: "ELEGIBLE AHORA",
        readiness: "MEJORABLE",
        reasons: ["Elegible y listo para combatir con mejoras opcionales pendientes (p. ej. 2.º ataque o movimientos recomendados)."],
      };
    }

    // Prioridad 3: LISTO
    return {
      eligibility: "ELEGIBLE AHORA",
      readiness: "LISTO",
      reasons: ["Cumple la elegibilidad y la configuración competitiva completa definida por el motor."],
    };
  }

  /* Sustitución inteligente: evalúa reemplazos EXCLUSIVAMENTE desde Mi Caja,
   * recalculando el equipo completo con el motor de Fase 2 (Engine.scoreTeam).
   */
  function evaluateSubstitutions(currentTeam, slotIndex, cajaStoreOrItems, formatContext, Engine, options) {
    const opts = options || {};
    if (!currentTeam || !Array.isArray(currentTeam.members) || slotIndex < 0 || slotIndex > 2) {
      return [];
    }
    const items = cajaStoreOrItems && typeof cajaStoreOrItems.getAll === "function"
      ? cajaStoreOrItems.getAll()
      : Array.isArray(cajaStoreOrItems)
      ? cajaStoreOrItems
      : [];

    const replacing = currentTeam.members[slotIndex];
    const kept = currentTeam.members.filter((_, idx) => idx !== slotIndex);
    const keptGroupKeys = new Set(kept.map((m) => m.groupKey));
    const keptBBActive = kept.some((m) => m.bbActive);

    const fmt = formatContext.formatMeta;
    const rankingList = Array.isArray(formatContext.rankingList) ? formatContext.rankingList : [];
    const dexRows = Array.isArray(formatContext.dexRows) ? formatContext.dexRows : [];
    const movesMeta = formatContext.movesMeta || {};
    const dexNumMap = formatContext.dexNumMap || null;

    const dexById = new Map();
    for (const r of dexRows) if (Array.isArray(r) && r[0]) dexById.set(String(r[0]).toLowerCase(), r);
    const rankingById = new Map();
    for (const e of rankingList) if (e && e.i) rankingById.set(String(e.i).toLowerCase(), e);

    const threats = rankingList.slice(0, opts.threatTopN || 20);
    const threatStatsMap = new Map();
    const buildMoveIdx = () => {
      const m = new Map();
      const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[_\-\s]+/g, " ").trim();
      for (const [mid, mv] of Object.entries(movesMeta)) {
        if (!mv) continue;
        if (mv.n) m.set(norm(mv.n), mid);
        if (mv.en) m.set(norm(mv.en), mid);
        m.set(norm(mid), mid);
      }
      return m;
    };
    const moveNameIdx = buildMoveIdx();

    const resolveThreatStats = (th) => {
      const sid = String(th.i || "").toLowerCase();
      const isSh = sid.endsWith("_shadow");
      const dr = dexById.get(sid) || dexById.get(sid.replace(/_shadow$/, ""));
      if (!dr) return null;
      const unlim = Engine.isUnlimitedCpLimit(fmt.cpLimit);
      const lvl = Number.isFinite(Number(th.l)) ? Number(th.l) : (unlim ? 50 : 30);
      const mult = Engine.cpm(lvl) || 0.7317;
      const ivA = unlim ? 15 : 4, ivD = unlim ? 15 : 14, ivH = unlim ? 15 : 14;
      return {
        atk: (Number(dr[2]) + ivA) * mult * (isSh ? 1.2 : 1.0),
        def: (Number(dr[3]) + ivD) * mult * (isSh ? 0.8333333 : 1.0),
        hp: Math.max(10, Math.floor((Number(dr[4]) + ivH) * mult)),
      };
    };
    for (const th of threats) threatStatsMap.set(th.i, resolveThreatStats(th));

    const prevCoveredIds = new Set((currentTeam.coveredThreats || []).map((t) => t.id));
    const prevWkSet = new Set((currentTeam.sharedWeaknesses || []).map((w) => w.type));
    const excludedSet = new Set();
    if (opts.excludedSpecies) {
      const rawList = Array.isArray(opts.excludedSpecies)
        ? opts.excludedSpecies
        : (opts.excludedSpecies instanceof Set ? Array.from(opts.excludedSpecies) : String(opts.excludedSpecies).split(/[,;\n]+/));
      for (const entry of rawList) {
        const s = String(entry || "").trim().toLowerCase();
        if (s) excludedSet.add(s);
      }
    }
    const simCache = new Map();

    const results = [];
    for (const candInst of items) {
      // Excluir el ejemplar reemplazado y los otros dos actuales
      const replacingId = replacing.instance ? replacing.instance.instanceId : replacing.instanceId;
      if (candInst.instanceId === replacingId) continue;
      if (kept.some((k) => (k.instance ? k.instance.instanceId : k.instanceId) === candInst.instanceId)) continue;

      if (excludedSet.size > 0) {
        const candSid = String(candInst.speciesId || "").toLowerCase();
        const candBase = typeof Engine.normalizeBaseSpeciesId === "function" ? Engine.normalizeBaseSpeciesId(candSid) : candSid;
        if (excludedSet.has(candSid) || excludedSet.has(candBase)) continue;
      }

      const candGroup = Engine.getSpeciesGroupKey(candInst.speciesId, dexNumMap);
      // Prohibir repetir número de Pokédex Nacional de los otros dos integrantes
      if (keptGroupKeys.has(candGroup)) continue;

      // Respetar máximo 1 Mejor Compañero activo por equipo
      const candBB = !keptBBActive && opts.activeBestBuddyId === candInst.instanceId ? candInst.instanceId : (kept.find((k) => k.bbActive)?.instance.instanceId || null);

      const ev = Engine.evaluateInstance(candInst, {
        formatMeta: fmt,
        rankingById,
        dexById,
        dexNumMap,
        movesMeta,
        moveNameIdx,
        activeBestBuddyId: candBB,
      });
      if (!ev.eligible) continue;

      const trio = kept.concat([ev]);
      if (trio.filter((m) => m.bbActive).length > 1) continue;

      const newTeam = Engine.scoreTeam(trio, threats, threatStatsMap, {
        simCache,
        prioritizeFavorites: Boolean(opts.prioritizeFavorites),
        prioritizeBudget: Boolean(opts.prioritizeBudget),
      });

      const newCoveredIds = new Set((newTeam.coveredThreats || []).map((t) => t.id));
      const newWkSet = new Set((newTeam.sharedWeaknesses || []).map((w) => w.type));

      const threatsGained = (newTeam.coveredThreats || []).filter((t) => !prevCoveredIds.has(t.id)).map((t) => t.name);
      const threatsLost = (currentTeam.coveredThreats || []).filter((t) => !newCoveredIds.has(t.id)).map((t) => t.name);
      const newWeaknesses = (newTeam.sharedWeaknesses || []).filter((w) => !prevWkSet.has(w.type)).map((w) => w.type);
      const removedWeaknesses = (currentTeam.sharedWeaknesses || []).filter((w) => !newWkSet.has(w.type)).map((w) => w.type);

      const costDelta =
        newTeam.totalPendingDust !== null && currentTeam.totalPendingDust !== null
          ? newTeam.totalPendingDust - currentTeam.totalPendingDust
          : null;

      results.push({
        candidate: ev,
        newTeam,
        scoreDelta: Math.round((newTeam.score - currentTeam.score) * 10) / 10,
        threatsGained,
        threatsLost,
        newWeaknesses,
        removedWeaknesses,
        costDelta,
        archetypeChange: currentTeam.archetype !== newTeam.archetype ? `${currentTeam.archetype} → ${newTeam.archetype}` : null,
      });
    }

    results.sort((a, b) => b.scoreDelta - a.scoreDelta);
    return results;
  }

  /* URLs verificadas según buildTeamShareUrl (03-team-analyzer.js),
   * buildIvShareUrl (06-iv-calculator.js) y template.html (?abrir=eq-invest-planner).
   */
  function buildAnalyzerUrl(members, formatSlug) {
    if (!Array.isArray(members) || members.length < 3) return "";
    const slugs = members.map((m) => encodeURIComponent(m.speciesId || (m.snapshot && m.snapshot.speciesId) || "")).join(",");
    const lgParam = formatSlug && formatSlug !== "super" ? `&league=${encodeURIComponent(formatSlug)}` : "";
    return `/analizador-equipos/?team=${slugs}${lgParam}`;
  }

  function buildIvUrl(member, formatSlug) {
    const snap = member && member.snapshot ? member.snapshot : member;
    if (!snap) return "";
    const sid = snap.speciesId || (member && member.speciesId) || "";
    if (!sid) return "";
    const iv = snap.iv || (member.instance && member.instance.iv) || {};
    const a = Number.isInteger(iv.atk) ? iv.atk : 15;
    const d = Number.isInteger(iv.def) ? iv.def : 15;
    const s = Number.isInteger(iv.sta) ? iv.sta : 15;
    const lg = ["super", "ultra", "master"].includes(formatSlug) ? formatSlug : "super";
    const bb = Boolean(member.bbActive || snap.bestBuddyActive) ? "?bb=1" : "";
    return `/calculadora-iv/#iv=${lg}:${encodeURIComponent(sid)}:${a}-${d}-${s}${bb}`;
  }

  function buildInvestPlannerUrl() {
    return "/analizador-equipos/?abrir=eq-invest-planner";
  }

  return {
    ENGINE_VERSION,
    escapeHtml,
    classifyTeamTwoAxes,
    evaluateSubstitutions,
    buildAnalyzerUrl,
    buildIvUrl,
    buildInvestPlannerUrl,
  };
});
