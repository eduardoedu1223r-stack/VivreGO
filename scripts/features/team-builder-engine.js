/* Constructor Inteligente de Equipos PvP — Motor determinista (Fase 2).
 * Módulo independiente fuera de scripts/js/ (+0 B al bundle global).
 * Consume VivregoCajaStore exclusivamente a través de su API pública (getAll()).
 * Los resultados de combate son estimaciones heurísticas/matemáticas basadas en
 * estadísticas reales del ejemplar (NO son simulaciones oficiales de PvPoke).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.VivregoTeamBuilder = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const F32 = Math.fround;
  const CPI = [
    0.094, 0.16639787, 0.21573247, 0.25572005, 0.29024988, 0.3210876, 0.34921268,
    0.3752356, 0.39956728, 0.4225, 0.44310755, 0.4627984, 0.48168495, 0.49985844,
    0.51739395, 0.5343543, 0.5507927, 0.5667545, 0.5822789, 0.5974, 0.6121573,
    0.6265671, 0.64065295, 0.65443063, 0.667934, 0.6811649, 0.69414365, 0.7068842,
    0.7193991, 0.7317, 0.7377695, 0.74378943, 0.74976104, 0.7556855, 0.76156384,
    0.76739717, 0.7731865, 0.77893275, 0.784637, 0.7903, 0.79530001, 0.8003,
    0.8053, 0.81029999, 0.81529999, 0.82029999, 0.82529999, 0.83029999, 0.83529999,
    0.84029999, 0.84529999,
  ].map(F32);

  function cpm(level) {
    const l = Number(level);
    if (!Number.isFinite(l) || l < 1 || l > 51) return null;
    const i = Math.floor(l) - 1;
    if (Number.isInteger(l)) return CPI[i];
    if (i + 1 >= CPI.length) return CPI[CPI.length - 1];
    return F32(Math.sqrt(F32(F32(F32(CPI[i] * CPI[i]) + F32(CPI[i + 1] * CPI[i + 1])) / F32(2))));
  }

  function calcCp(baseStats, ivArr, cpmVal) {
    const cf = F32(cpmVal);
    const atk = F32(baseStats[0] + ivArr[0]);
    const sqD = F32(Math.sqrt(F32(baseStats[1] + ivArr[1])));
    const sqH = F32(Math.sqrt(F32(baseStats[2] + ivArr[2])));
    const factor = F32(F32(F32(atk * sqD) * sqH) / F32(10));
    const c2 = F32(cf * cf);
    return Math.max(10, Math.floor(F32(factor * c2)));
  }

  const POWERUP_BRACKETS = [
    [1, 2.5, 200, 1, 0], [3, 4.5, 400, 1, 0], [5, 6.5, 600, 1, 0], [7, 8.5, 800, 1, 0], [9, 10.5, 1000, 1, 0],
    [11, 12.5, 1300, 2, 0], [13, 14.5, 1600, 2, 0], [15, 16.5, 1900, 2, 0], [17, 18.5, 2200, 2, 0], [19, 20.5, 2500, 2, 0],
    [21, 22.5, 3000, 3, 0], [23, 24.5, 3500, 3, 0], [25, 25.5, 4000, 3, 0], [26, 26.5, 4000, 4, 0], [27, 28.5, 4500, 4, 0],
    [29, 30.5, 5000, 4, 0], [31, 32.5, 6000, 6, 0], [33, 34.5, 7000, 8, 0], [35, 36.5, 8000, 10, 0], [37, 38.5, 9000, 12, 0],
    [39, 39.5, 10000, 15, 0], [40, 41.5, 10000, 0, 10], [42, 43.5, 11000, 0, 12], [44, 45.5, 12000, 0, 15],
    [46, 47.5, 13000, 0, 17], [48, 49.5, 14000, 0, 20],
  ];

  function calcPowerUpCost(fromLvl, toLvl, modifier) {
    const start = Math.max(1, Math.min(50, Number(fromLvl) || 1));
    const end = Math.min(50, Number(toLvl) || 1);
    if (end <= start) return { dust: 0, candy: 0, xl: 0 };
    const mod = modifier || "normal";
    const dustMult = mod === "shadow" ? 1.2 : mod === "purified" ? 0.9 : mod === "lucky" ? 0.5 : 1;
    const candyMult = mod === "shadow" ? 1.2 : mod === "purified" ? 0.9 : 1;
    let dust = 0, candy = 0, xl = 0;
    for (let l = start; l < end; l += 0.5) {
      const br = POWERUP_BRACKETS.find((b) => l >= b[0] && l <= b[1]);
      if (!br) continue;
      dust += Math.ceil(br[2] * dustMult);
      candy += Math.ceil(br[3] * candyMult);
      xl += Math.ceil(br[4] * candyMult);
    }
    return { dust, candy, xl };
  }

  const TYPES = [
    "normal", "fire", "water", "electric", "grass", "ice",
    "fighting", "poison", "ground", "flying", "psychic", "bug",
    "rock", "ghost", "dragon", "dark", "steel", "fairy",
  ];

  // Multiplicadores oficiales de Pokémon GO (1.6 / 0.625 / 0.390625)
  const GO_SE = 1.6;
  const GO_RES = 0.625;
  const GO_IMM = 0.390625;

  const TYPE_CHART = {
    normal: { rock: GO_RES, steel: GO_RES, ghost: GO_IMM },
    fire: { grass: GO_SE, ice: GO_SE, bug: GO_SE, steel: GO_SE, fire: GO_RES, water: GO_RES, rock: GO_RES, dragon: GO_RES },
    water: { fire: GO_SE, ground: GO_SE, rock: GO_SE, water: GO_RES, grass: GO_RES, dragon: GO_RES },
    electric: { water: GO_SE, flying: GO_SE, electric: GO_RES, grass: GO_RES, dragon: GO_RES, ground: GO_IMM },
    grass: { water: GO_SE, ground: GO_SE, rock: GO_SE, fire: GO_RES, grass: GO_RES, poison: GO_RES, flying: GO_RES, bug: GO_RES, dragon: GO_RES, steel: GO_RES },
    ice: { grass: GO_SE, ground: GO_SE, flying: GO_SE, dragon: GO_SE, fire: GO_RES, water: GO_RES, ice: GO_RES, steel: GO_RES },
    fighting: { normal: GO_SE, ice: GO_SE, rock: GO_SE, dark: GO_SE, steel: GO_SE, poison: GO_RES, flying: GO_RES, psychic: GO_RES, bug: GO_RES, fairy: GO_RES, ghost: GO_IMM },
    poison: { grass: GO_SE, fairy: GO_SE, poison: GO_RES, ground: GO_RES, rock: GO_RES, ghost: GO_RES, steel: GO_IMM },
    ground: { fire: GO_SE, electric: GO_SE, poison: GO_SE, rock: GO_SE, steel: GO_SE, grass: GO_RES, bug: GO_RES, flying: GO_IMM },
    flying: { grass: GO_SE, fighting: GO_SE, bug: GO_SE, electric: GO_RES, rock: GO_RES, steel: GO_RES },
    psychic: { fighting: GO_SE, poison: GO_SE, psychic: GO_RES, steel: GO_RES, dark: GO_IMM },
    bug: { grass: GO_SE, psychic: GO_SE, dark: GO_SE, fire: GO_RES, fighting: GO_RES, poison: GO_RES, flying: GO_RES, ghost: GO_RES, steel: GO_RES, fairy: GO_RES },
    rock: { fire: GO_SE, ice: GO_SE, flying: GO_SE, bug: GO_SE, fighting: GO_RES, ground: GO_RES, steel: GO_RES },
    ghost: { psychic: GO_SE, ghost: GO_SE, dark: GO_RES, normal: GO_IMM },
    dragon: { dragon: GO_SE, steel: GO_RES, fairy: GO_IMM },
    dark: { psychic: GO_SE, ghost: GO_SE, fighting: GO_RES, dark: GO_RES, fairy: GO_RES },
    steel: { ice: GO_SE, rock: GO_SE, fairy: GO_SE, fire: GO_RES, water: GO_RES, electric: GO_RES, steel: GO_RES },
    fairy: { fighting: GO_SE, dragon: GO_SE, dark: GO_SE, fire: GO_RES, poison: GO_RES, steel: GO_RES },
  };

  function typeEff(atkType, defTypes) {
    const row = TYPE_CHART[String(atkType || "").toLowerCase()];
    if (!row || !Array.isArray(defTypes)) return 1;
    let m = 1;
    for (const dt of defTypes) {
      const k = String(dt || "").toLowerCase();
      if (row[k] !== undefined) m *= row[k];
    }
    return m;
  }

  // Pesos documentados de los 7 componentes normalizados (escala 0–100)
  const SCORE_WEIGHTS = Object.freeze({
    metaRanking: 0.22,
    threatCoverage: 0.22,
    defensiveSynergy: 0.16,
    offensiveCoverage: 0.12,
    rolesAndOrder: 0.12,
    movesAvailability: 0.08,
    pendingCost: 0.08,
  });

  const FORM_SUFFIXES = [
    "_shadow", "_purified", "_mega_x", "_mega_y", "_mega",
    "_alolan", "_galarian", "_hisuian", "_paldean",
    "_altered", "_origin", "_incarnate", "_therian",
    "_crowned_sword", "_crowned_shield", "_dusk_mane", "_dawn_wings",
    "_standard", "_zen", "_sunny", "_rainy", "_snowy",
    "_plant", "_sandy", "_trash", "_heat", "_wash", "_frost", "_fan", "_mow",
    "_normal", "_attack", "_defense", "_speed", "_land", "_sky",
    "_ordinary", "_resolute", "_aria", "_pirouette",
    "_single_strike", "_rapid_strike", "_amped", "_low_key",
    "_male", "_female", "_small", "_average", "_large", "_super",
    "_midday", "_midnight", "_dusk", "_black", "_white", "_hero", "_zero",
    "_ice", "_noice", "_curly", "_droopy", "_stretchy",
    "_red_striped", "_blue_striped", "_white_striped",
    "_family_of_four", "_family_of_three", "_two_segment", "_three_segment",
    "_10", "_50", "_complete",
  ];

  function normalizeBaseSpeciesId(speciesId) {
    let s = String(speciesId || "").trim().toLowerCase();
    let changed = true;
    while (changed) {
      changed = false;
      for (const suf of FORM_SUFFIXES) {
        if (s.endsWith(suf) && s.length > suf.length) {
          s = s.slice(0, -suf.length);
          changed = true;
          break;
        }
      }
    }
    return s;
  }

  /* Devuelve una clave única por especie de Pokédex Nacional para impedir duplicados.
   * Si dexNumMap está disponible usa `dex:<numero>`; si no, normaliza el speciesId base.
   */
  function getSpeciesGroupKey(speciesId, dexNumMap) {
    const sid = String(speciesId || "").trim().toLowerCase();
    if (dexNumMap) {
      const n = dexNumMap instanceof Map ? dexNumMap.get(sid) : dexNumMap[sid];
      if (Number.isInteger(n) && n > 0) return `dex:${n}`;
    }
    return `base:${normalizeBaseSpeciesId(sid)}`;
  }

  function normMoveName(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[_\-\s]+/g, " ")
      .trim();
  }

  function buildMoveNameIndex(movesMeta) {
    const byNorm = new Map();
    if (!movesMeta || typeof movesMeta !== "object") return byNorm;
    for (const [mid, m] of Object.entries(movesMeta)) {
      if (!m || typeof m !== "object") continue;
      if (m.n) byNorm.set(normMoveName(m.n), mid);
      if (m.en) byNorm.set(normMoveName(m.en), mid);
      byNorm.set(normMoveName(mid), mid);
    }
    return byNorm;
  }

  function isUnlimitedCpLimit(cpLimit) {
    if (cpLimit === null || cpLimit === undefined || cpLimit === Infinity) return true;
    const n = Number(cpLimit);
    return !Number.isFinite(n) || n >= 10000;
  }

  function hasCompleteIv(iv) {
    return Boolean(
      iv &&
      Number.isInteger(iv.atk) &&
      Number.isInteger(iv.def) &&
      Number.isInteger(iv.sta)
    );
  }

  /* Calcula las estadísticas reales de combate de un ejemplar de Mi Caja.
   * NUNCA utiliza IV de referencia (0/15/15 ni 15/15/15) como sustituto.
   */
  function resolveInstanceCombatStats(instance, dexRow, options) {
    const opts = options || {};
    if (!instance || !dexRow || !Array.isArray(dexRow)) {
      return { ok: false, reason: "missing_species_data", source: "calculado_instancia" };
    }
    if (!hasCompleteIv(instance.iv)) {
      return { ok: false, reason: "missing_iv", source: "calculado_instancia" };
    }
    const baseLevel = Number(instance.level);
    if (!Number.isFinite(baseLevel) || baseLevel < 1 || baseLevel > 51) {
      return { ok: false, reason: "missing_level", source: "calculado_instancia" };
    }

    const canUseBB = Boolean(instance.isBestBuddy) && Boolean(opts.bestBuddyActive);
    const effectiveLevel = canUseBB ? Math.min(51, baseLevel + 1) : baseLevel;
    const mult = cpm(effectiveLevel);
    if (!Number.isFinite(mult) || mult <= 0) {
      return { ok: false, reason: "invalid_level", source: "calculado_instancia" };
    }

    const baseAtk = Number(dexRow[2]);
    const baseDef = Number(dexRow[3]);
    const baseSta = Number(dexRow[4]);
    const isShadow = Boolean(instance.isShadow);
    const atk = (baseAtk + instance.iv.atk) * mult * (isShadow ? 1.2 : 1.0);
    const def = (baseDef + instance.iv.def) * mult * (isShadow ? 0.8333333 : 1.0);
    const hp = Math.max(10, Math.floor((baseSta + instance.iv.sta) * mult));
    const cp = calcCp([baseAtk, baseDef, baseSta], [instance.iv.atk, instance.iv.def, instance.iv.sta], mult);

    return {
      ok: true,
      atk,
      def,
      hp,
      cp,
      level: baseLevel,
      effectiveLevel,
      bestBuddyApplied: canUseBB && effectiveLevel > baseLevel,
      isShadow,
      iv: { atk: instance.iv.atk, def: instance.iv.def, sta: instance.iv.sta },
      source: "calculado_instancia",
    };
  }

  function resolveEffectiveSpeciesKeyForRanking(instance) {
    const sid = String(instance && instance.speciesId ? instance.speciesId : "").toLowerCase();
    if (instance && instance.isShadow && !sid.endsWith("_shadow")) return `${sid}_shadow`;
    return sid;
  }

  function findRankingEntry(instance, rankingById) {
    const effId = resolveEffectiveSpeciesKeyForRanking(instance);
    if (rankingById.has(effId)) return rankingById.get(effId);
    const sid = String(instance.speciesId || "").toLowerCase();
    if (rankingById.has(sid)) return rankingById.get(sid);
    return null;
  }

  function getMoveObj(moveId, movesMeta) {
    if (!moveId) return null;
    const m = movesMeta && movesMeta[moveId];
    if (!m) return { id: moveId, n: moveId, t: "normal", p: null, e: 0, g: 0, u: 1, unverified: true };
    return {
      id: moveId,
      n: m.n || moveId,
      t: String(m.t || "normal").toLowerCase(),
      p: Number.isFinite(Number(m.p)) ? Number(m.p) : null,
      e: Number.isFinite(Number(m.e)) ? Number(m.e) : 0,
      g: Number.isFinite(Number(m.g)) ? Number(m.g) : 0,
      u: Number.isFinite(Number(m.u)) ? Math.max(1, Number(m.u)) : 1,
      unverified: false,
    };
  }

  function analyzeInstanceMoves(instance, dexRow, rankEntry, movesMeta, moveNameIdx) {
    const movePool = dexRow && Array.isArray(dexRow[5]) ? dexRow[5] : [[], [], []];
    const learnableFast = new Set(movePool[0] || []);
    const learnableCharged = new Set(movePool[1] || []);
    const legacySet = new Set(movePool[2] || []);

    const ownedFast = instance.moves && instance.moves.fast ? instance.moves.fast : null;
    const ownedCharged = instance.moves && Array.isArray(instance.moves.charged)
      ? instance.moves.charged.filter(Boolean)
      : [];

    const recFastId = rankEntry && rankEntry.f && rankEntry.f.n
      ? (moveNameIdx.get(normMoveName(rankEntry.f.n)) || null)
      : null;
    const recChargedIds = rankEntry && Array.isArray(rankEntry.m)
      ? rankEntry.m.map((cm) => (cm && cm.n ? (moveNameIdx.get(normMoveName(cm.n)) || null) : null)).filter(Boolean)
      : [];

    const classifyMove = (mid, isFast) => {
      if (!mid) return "unknown";
      const inMeta = Boolean(movesMeta && movesMeta[mid]);
      if (legacySet.has(mid)) return "legacy";
      if (isFast ? learnableFast.has(mid) : learnableCharged.has(mid)) return "learnable";
      return inMeta ? "unverified" : "unverified";
    };

    const usesLegacyOwned =
      (ownedFast && legacySet.has(ownedFast)) ||
      ownedCharged.some((m) => legacySet.has(m));
    const ownedLegacyMoves = [ownedFast, ...ownedCharged].filter((m) => m && legacySet.has(m));
    const recUsesLegacy =
      (recFastId && legacySet.has(recFastId)) ||
      recChargedIds.some((m) => legacySet.has(m));

    const hasRecFast = recFastId ? ownedFast === recFastId : false;
    const matchedCharged = recChargedIds.filter((rid) => ownedCharged.includes(rid));
    const hasFullRecCharged = recChargedIds.length > 0 && matchedCharged.length >= recChargedIds.length;
    const missingRecommended = [];
    if (recFastId && !hasRecFast) {
      missingRecommended.push({ id: recFastId, slot: "fast", legacy: legacySet.has(recFastId), name: getMoveObj(recFastId, movesMeta).n });
    }
    for (const cid of recChargedIds) {
      if (!ownedCharged.includes(cid)) {
        missingRecommended.push({ id: cid, slot: "charged", legacy: legacySet.has(cid), name: getMoveObj(cid, movesMeta).n });
      }
    }

    const canBattleMoves = Boolean(ownedFast) && ownedCharged.length >= 1;
    const isCompleteSet = canBattleMoves && (recFastId ? hasRecFast : true) && (recChargedIds.length > 0 ? hasFullRecCharged : true);

    return {
      ownedFast,
      ownedCharged,
      ownedFastCategory: classifyMove(ownedFast, true),
      ownedChargedCategories: ownedCharged.map((m) => ({ id: m, category: classifyMove(m, false) })),
      recommendedFastId: recFastId,
      recommendedChargedIds: recChargedIds,
      missingRecommended,
      usesLegacyOwned,
      ownedLegacyMoves,
      recUsesLegacy,
      canBattleMoves,
      isCompleteSet,
      matchedRatio:
        recFastId || recChargedIds.length
          ? ((recFastId ? (hasRecFast ? 1 : 0) : 0) + matchedCharged.length) /
            ((recFastId ? 1 : 0) + recChargedIds.length)
          : null,
    };
  }

  function calcGoMoveDamage(move, attTypes, defTypes, attStats, defStats) {
    const pow = Number(move && move.p);
    if (!Number.isFinite(pow) || pow <= 0) return 1;
    const mType = move && move.t ? move.t : "normal";
    const stab = Array.isArray(attTypes) && attTypes.includes(mType) ? 1.2 : 1.0;
    const eff = typeEff(mType, defTypes || []);
    return Math.floor(0.5 * pow * (attStats.atk / Math.max(1, defStats.def)) * stab * eff) + 1;
  }

  /* Simulación heurística 1v1 usando las estadísticas REALES del ejemplar. */
  function simulateInstance1v1(instData, oppMon, oppStats, opts) {
    const o = opts || {};
    const sA0 = o.shA !== undefined ? o.shA : 1;
    const sB0 = o.shB !== undefined ? o.shB : 1;
    const stA = instData.combatStats;
    const fA = instData.fastMoveObj;
    const chA = instData.chargedMoveObjs || [];
    const fB = oppMon && oppMon.f ? oppMon.f : null;

    if (!(stA && stA.ok && oppStats && fA && fB && Number.isFinite(Number(fA.p)) && Number.isFinite(Number(fB.p)))) {
      return { rating: null, wins: false, loses: false, isHeuristic: true, source: "sin_datos_suficientes" };
    }

    const prep = (f, chList, attTypes, defTypes, s1, s2) => {
      const fTurns = Math.max(1, Math.round(Number(f.u) || 1));
      const fEnergy = Math.max(1, Number(f.g) || 1);
      const fDmg = calcGoMoveDamage(f, attTypes, defTypes, s1, s2);
      const ch = (Array.isArray(chList) ? chList : [])
        .filter((c) => c && Number.isFinite(Number(c.e)) && Number(c.e) > 0)
        .map((c) => {
          const e = Number(c.e);
          const d = calcGoMoveDamage(c, attTypes, defTypes, s1, s2);
          return { energy: e, dmg: d, dpe: d / e };
        });
      return {
        fTurns,
        fEnergy,
        fDmg,
        bestCharged: ch.slice().sort((x, y) => y.dpe - x.dpe || x.energy - y.energy)[0] || null,
        baitCharged: ch.slice().sort((x, y) => x.energy - y.energy || y.dpe - x.dpe)[0] || null,
      };
    };

    const mA = prep(fA, chA, instData.types, oppMon.t || [], stA, oppStats);
    const mB = prep(fB, oppMon.m || [], oppMon.t || [], instData.types, oppStats, stA);

    let hpA = stA.hp, hpB = oppStats.hp, enA = 0, enB = 0, shA = sA0, shB = sB0, cdA = 0, cdB = 0;
    const pick = (m, en, sh) =>
      !m.bestCharged
        ? null
        : sh > 0 && m.baitCharged && en >= m.baitCharged.energy && (en < m.bestCharged.energy || m.baitCharged.energy < m.bestCharged.energy)
        ? m.baitCharged
        : en >= m.bestCharged.energy
        ? m.bestCharged
        : m.baitCharged && en >= m.baitCharged.energy
        ? m.baitCharged
        : null;

    for (let t = 0; t < 360 && hpA > 0 && hpB > 0; t++) {
      const aR = cdA === 0, bR = cdB === 0;
      const cA = aR ? pick(mA, enA, shB) : null;
      const cB = bR ? pick(mB, enB, shA) : null;
      if (cA || cB) {
        const a1 = cA && (!cB || stA.atk >= oppStats.atk);
        const go = (isA) => {
          if (isA && cA && hpA > 0 && hpB > 0) {
            enA -= cA.energy;
            if (shB > 0) { shB--; hpB -= 1; } else hpB -= cA.dmg;
            cdA = 1;
          } else if (!isA && cB && hpA > 0 && hpB > 0) {
            enB -= cB.energy;
            if (shA > 0) { shA--; hpA -= 1; } else hpA -= cB.dmg;
            cdB = 1;
          }
        };
        if (a1) { go(true); go(false); } else { go(false); go(true); }
        if (aR && !cA) { hpB -= mA.fDmg; enA = Math.min(100, enA + mA.fEnergy); cdA = mA.fTurns; }
        if (bR && !cB) { hpA -= mB.fDmg; enB = Math.min(100, enB + mB.fEnergy); cdB = mB.fTurns; }
      } else {
        if (aR) { hpB -= mA.fDmg; enA = Math.min(100, enA + mA.fEnergy); cdA = mA.fTurns; }
        if (bR) { hpA -= mB.fDmg; enB = Math.min(100, enB + mB.fEnergy); cdB = mB.fTurns; }
      }
      if (cdA > 0) cdA--;
      if (cdB > 0) cdB--;
    }

    hpA = Math.max(0, hpA);
    hpB = Math.max(0, hpB);
    let rating = 500;
    if (hpA > 0 && hpB <= 0) rating = Math.min(1000, Math.max(501, 500 + Math.round((hpA / stA.hp) * 500)));
    else if (hpB > 0 && hpA <= 0) rating = Math.max(0, Math.min(499, 500 - Math.round((hpB / oppStats.hp) * 500)));
    else if (hpA !== hpB) rating = Math.max(0, Math.min(1000, Math.round(500 + ((hpA / stA.hp) - (hpB / oppStats.hp)) * 500)));

    return {
      rating,
      wins: rating > 500,
      loses: rating < 500,
      isHeuristic: true,
      source: "heuristica_instancia",
    };
  }

  function resolveRefStatsForThreat(oppMon, dexById, cpLimit) {
    if (!oppMon) return null;
    const baseId = String(oppMon.i || "").toLowerCase();
    const isShadow = baseId.endsWith("_shadow");
    const dexRow = dexById.get(baseId) || dexById.get(baseId.replace(/_shadow$/, ""));
    if (!dexRow) return null;
    const baseStats = [Number(dexRow[2]), Number(dexRow[3]), Number(dexRow[4])];
    const unlimited = isUnlimitedCpLimit(cpLimit);
    const ivA = unlimited ? 15 : 4;
    const ivD = unlimited ? 15 : 14;
    const ivH = unlimited ? 15 : 14;
    const lvl = Number.isFinite(Number(oppMon.l)) ? Number(oppMon.l) : (unlimited ? 50 : 30);
    const mult = cpm(lvl) || (unlimited ? 0.84029999 : 0.7317);
    return {
      atk: (baseStats[0] + ivA) * mult * (isShadow ? 1.2 : 1.0),
      def: (baseStats[1] + ivD) * mult * (isShadow ? 0.8333333 : 1.0),
      hp: Math.max(10, Math.floor((baseStats[2] + ivH) * mult)),
    };
  }

  function estimatePendingCost(instance, dexRow, rankEntry, unlimited, cpLimit, movesInfo) {
    const costMod = instance.isShadow ? "shadow" : instance.isPurified ? "purified" : instance.isLucky ? "lucky" : "normal";
    let targetLvl = null;
    if (rankEntry && Number.isFinite(Number(rankEntry.l))) {
      targetLvl = Math.min(50, Number(rankEntry.l));
    } else if (unlimited) {
      targetLvl = 50;
    } else if (dexRow && hasCompleteIv(instance.iv)) {
      const base = [Number(dexRow[2]), Number(dexRow[3]), Number(dexRow[4])];
      const ivArr = [instance.iv.atk, instance.iv.def, instance.iv.sta];
      for (let l = 50; l >= 1; l -= 0.5) {
        if (calcCp(base, ivArr, cpm(l)) <= cpLimit) { targetLvl = l; break; }
      }
    }

    let dust = null, candy = null, xl = null;
    let powerUpNeeded = false;
    if (Number.isFinite(Number(instance.level)) && Number.isFinite(targetLvl)) {
      const pu = calcPowerUpCost(Number(instance.level), targetLvl, costMod);
      dust = pu.dust;
      candy = pu.candy;
      xl = pu.xl;
      powerUpNeeded = targetLvl > Number(instance.level);
    }

    const needsSecondMove = !instance.secondMoveUnlocked && (!movesInfo.ownedCharged || movesInfo.ownedCharged.length < 2);
    let secondMoveDust = null;
    if (needsSecondMove && rankEntry && Number.isFinite(Number(rankEntry.c))) {
      secondMoveDust = Number(rankEntry.c);
    }
    const totalDust = dust !== null || secondMoveDust !== null
      ? (dust || 0) + (secondMoveDust || 0)
      : null;

    return {
      known: dust !== null || secondMoveDust !== null,
      targetLevel: targetLvl,
      powerUpNeeded,
      needsSecondMove,
      powerUpDust: dust,
      secondMoveDust,
      totalDust,
      candy,
      xl,
      usesXL: Boolean(
        (xl !== null && xl > 0) ||
        (Number.isFinite(Number(instance.level)) && Number(instance.level) > 40) ||
        (Number.isFinite(targetLvl) && targetLvl > 40)
      ),
      costSource: dust !== null ? "calculado_niveles" : "estimado_parcial",
    };
  }

  /* Evalúa elegibilidad, estado, movimientos, coste y estadísticas reales de un ejemplar. */
  function evaluateInstance(instance, context) {
    const {
      formatMeta,
      rankingById,
      dexById,
      dexNumMap,
      movesMeta,
      moveNameIdx,
      activeBestBuddyId,
    } = context;

    const sid = String(instance.speciesId || "").toLowerCase();
    const dexRow = dexById.get(sid) || dexById.get(sid.replace(/_shadow$/, ""));
    const types = dexRow && Array.isArray(dexRow[6]) ? dexRow[6] : [];
    const name = dexRow && dexRow[1] ? dexRow[1] : sid;
    const rankEntry = findRankingEntry(instance, rankingById);
    const groupKey = getSpeciesGroupKey(sid, dexNumMap);
    const unlimited = isUnlimitedCpLimit(formatMeta.cpLimit);
    const cap = unlimited ? Infinity : Number(formatMeta.cpLimit);

    const isAllowedInCup = formatMeta.isCup
      ? Boolean(rankEntry)
      : true;
    const allowedTypes = Array.isArray(formatMeta.allowedTypes) && formatMeta.allowedTypes.length
      ? new Set(formatMeta.allowedTypes.map((t) => String(t).toLowerCase()))
      : null;
    const violatesTypes = allowedTypes ? !types.some((t) => allowedTypes.has(t)) : false;

    const statsWithoutBB = resolveInstanceCombatStats(instance, dexRow, { bestBuddyActive: false });
    const statsWithBB = instance.isBestBuddy
      ? resolveInstanceCombatStats(instance, dexRow, { bestBuddyActive: true })
      : statsWithoutBB;

    const bbRequestedForThis = Boolean(activeBestBuddyId) && activeBestBuddyId === instance.instanceId && Boolean(instance.isBestBuddy);
    const combatStats = bbRequestedForThis ? statsWithBB : statsWithoutBB;

    const cpWithoutBB = statsWithoutBB.ok ? statsWithoutBB.cp : (Number.isInteger(instance.cp) ? instance.cp : null);
    const cpWithBB = statsWithBB.ok ? statsWithBB.cp : cpWithoutBB;
    const effectiveCp = bbRequestedForThis ? cpWithBB : cpWithoutBB;

    const overCapWithoutBB = !unlimited && cpWithoutBB !== null && cpWithoutBB > cap;
    const overCapWithBB = !unlimited && cpWithBB !== null && cpWithBB > cap;
    const bbBreaksCap = Boolean(instance.isBestBuddy) && !overCapWithoutBB && overCapWithBB;

    const movesInfo = analyzeInstanceMoves(instance, dexRow, rankEntry, movesMeta, moveNameIdx);
    const costInfo = estimatePendingCost(instance, dexRow, rankEntry, unlimited, cap, movesInfo);

    const reasons = [];
    let status = "ready";

    if (!dexRow) {
      status = "insufficient_data";
      reasons.push("Especie no encontrada en dex.json.");
    } else if (!isAllowedInCup || violatesTypes) {
      status = "ineligible";
      reasons.push(violatesTypes ? "No cumple los tipos permitidos de la copa." : "No figura como especie elegible en esta copa.");
    } else if (bbRequestedForThis && overCapWithBB) {
      status = "ineligible";
      reasons.push(`Con el bonus de Mejor Compañero (+1 nivel) alcanza ${cpWithBB} PC y supera el límite de ${cap} PC.`);
    } else if (overCapWithoutBB) {
      status = "ineligible";
      reasons.push(`Supera el límite de ${cap} PC (${cpWithoutBB} PC). No puede reducirse su PC.`);
    } else if (!hasCompleteIv(instance.iv) || !Number.isFinite(Number(instance.level)) || (effectiveCp === null && !unlimited)) {
      status = "insufficient_data";
      const miss = [];
      if (!hasCompleteIv(instance.iv)) miss.push("IV completos");
      if (!Number.isFinite(Number(instance.level))) miss.push("nivel");
      if (effectiveCp === null && !unlimited) miss.push("PC");
      reasons.push(`Faltan datos para verificar el ejemplar: ${miss.join(", ")}.`);
    } else if (!movesInfo.canBattleMoves) {
      status = "needs_investment";
      reasons.push("Falta ataque rápido o al menos 1 ataque cargado.");
    } else if (movesInfo.isCompleteSet && !costInfo.powerUpNeeded) {
      status = "complete_set";
    } else if (costInfo.powerUpNeeded || movesInfo.missingRecommended.length > 0) {
      status = "ready";
      if (costInfo.powerUpNeeded) reasons.push(`Requiere subir hasta Nv. ${costInfo.targetLevel} para rendimiento óptimo.`);
      if (movesInfo.missingRecommended.length > 0) reasons.push("Puede combatir ya, pero no tiene todos los movimientos recomendados.");
    }

    const fastMoveObj = getMoveObj(movesInfo.ownedFast, movesMeta);
    const chargedMoveObjs = movesInfo.ownedCharged.map((mid) => getMoveObj(mid, movesMeta));

    return {
      instance,
      speciesId: sid,
      groupKey,
      name,
      types,
      rankEntry,
      rankScore: rankEntry && rankEntry.sc && Number.isFinite(Number(rankEntry.sc.general)) ? Number(rankEntry.sc.general) : null,
      roles: rankEntry && rankEntry.sc ? rankEntry.sc : null,
      status,
      eligible: status === "ready" || status === "complete_set" || status === "needs_investment",
      canBattle: (status === "ready" || status === "complete_set") && movesInfo.canBattleMoves,
      reasons,
      cpWithoutBB,
      cpWithBB,
      effectiveCp,
      bbEligible: Boolean(instance.isBestBuddy) && !overCapWithBB,
      bbBreaksCap,
      bbActive: bbRequestedForThis && combatStats.ok && combatStats.bestBuddyApplied,
      combatStats,
      statsWithoutBB,
      statsWithBB,
      fastMoveObj,
      chargedMoveObjs,
      movesInfo,
      costInfo,
      dataSource: combatStats.ok ? "calculado_instancia" : "datos_parciales_usuario",
    };
  }

  function normalizeExcludedSet(raw) {
    const out = new Set();
    if (!raw) return out;
    const list = Array.isArray(raw) ? raw : (raw instanceof Set ? Array.from(raw) : String(raw).split(/[,;\n]+/));
    for (const entry of list) {
      const s = String(entry || "").trim().toLowerCase();
      if (s) out.add(s);
    }
    return out;
  }

  function passesUserFilters(ev, filters) {
    if (!ev.eligible) return false;
    if (filters.excludedSpecies && filters.excludedSpecies.size > 0) {
      const sid = String(ev.speciesId || "").toLowerCase();
      const base = normalizeBaseSpeciesId(sid);
      if (filters.excludedSpecies.has(sid) || filters.excludedSpecies.has(base)) return false;
    }
    if (filters.readyOnly && !ev.canBattle) return false;
    if (filters.excludeShadow && ev.instance.isShadow) return false;
    if (filters.excludeXL && ev.costInfo.usesXL) return false;
    if (filters.excludeLegacy && (ev.movesInfo.usesLegacyOwned || ev.movesInfo.recUsesLegacy)) return false;
    if (Number.isFinite(filters.maxDust) && ev.costInfo.totalDust !== null && ev.costInfo.totalDust > filters.maxDust) {
      return false;
    }
    if (Number.isFinite(filters.maxXL) && ev.costInfo.xl !== null && ev.costInfo.xl > filters.maxXL) {
      return false;
    }
    return true;
  }

  /* Preselección multicriterio agrupada por ESPECIE (nunca por ranking únicamente). */
  function preselectCandidates(evaluated, threats, options) {
    const opts = options || {};
    const maxSpecies = opts.maxSpecies || 18;
    const bySpecies = new Map();

    for (const ev of evaluated) {
      let arr = bySpecies.get(ev.groupKey);
      if (!arr) {
        arr = [];
        bySpecies.set(ev.groupKey, arr);
      }
      arr.push(ev);
    }

    const scoreCandidate = (ev) => {
      let s = 0;
      s += ev.rankScore !== null ? ev.rankScore : 45;
      if (ev.instance.favorite && opts.prioritizeFavorites) s += 15;
      if (ev.status === "complete_set") s += 8;
      else if (ev.status === "ready") s += 4;
      if (ev.costInfo.totalDust !== null && opts.prioritizeBudget) {
        s += Math.max(0, 12 - ev.costInfo.totalDust / 25000);
      }
      // Cobertura rápida frente a amenazas del meta
      if (threats.length) {
        let hits = 0;
        for (const th of threats.slice(0, 15)) {
          if (ev.chargedMoveObjs.some((m) => m && typeEff(m.t, th.t || []) > 1)) hits++;
        }
        s += (hits / Math.min(15, threats.length)) * 12;
      }
      return s;
    };

    const speciesBuckets = [];
    for (const [groupKey, list] of bySpecies.entries()) {
      list.sort((a, b) => scoreCandidate(b) - scoreCandidate(a));
      speciesBuckets.push({
        groupKey,
        topScore: scoreCandidate(list[0]),
        // Conservar el mejor ejemplar de cada especie (los duplicados compiten entre sí).
        best: list[0],
        alternatives: list.slice(1),
      });
    }

    speciesBuckets.sort((a, b) => b.topScore - a.topScore);
    return speciesBuckets.slice(0, maxSpecies).map((b) => b.best);
  }

  function assignRolesAndOrder(team3) {
    const perms = [
      [0, 1, 2], [0, 2, 1], [1, 0, 2],
      [1, 2, 0], [2, 0, 1], [2, 1, 0],
    ];
    let bestPerm = perms[0];
    let bestScore = -Infinity;
    for (const p of perms) {
      const lead = team3[p[0]].roles;
      const swap = team3[p[1]].roles;
      const closer = team3[p[2]].roles;
      const sLead = lead && Number.isFinite(lead.inicios) ? lead.inicios : (team3[p[0]].rankScore || 50);
      const sSwap = swap && Number.isFinite(swap.cambios) ? swap.cambios : (team3[p[1]].rankScore || 50);
      const sCloser = closer && Number.isFinite(closer.cerradores) ? closer.cerradores : (team3[p[2]].rankScore || 50);
      const total = sLead + sSwap + sCloser;
      if (total > bestScore) {
        bestScore = total;
        bestPerm = p;
      }
    }
    const ordered = bestPerm.map((idx) => team3[idx]);
    const wkCounts = TYPES.map((atk) => ordered.filter((m) => typeEff(atk, m.types) > 1).length);
    const sharedBy2 = ordered.filter((_, i) => i >= 1);
    const backWeak = TYPES.some((atk) => sharedBy2.every((m) => typeEff(atk, m.types) > 1) && typeEff(atk, ordered[0].types) <= 1);
    const frontBackWeak = TYPES.some((atk) => typeEff(atk, ordered[0].types) > 1 && typeEff(atk, ordered[2].types) > 1 && typeEff(atk, ordered[1].types) <= 1);
    const archetype = backWeak ? "ABB" : frontBackWeak ? "ABA" : "ABC";
    const maxShared = Math.max(0, ...wkCounts);

    return {
      ordered,
      roles: ["Lead", "Safe Swap", "Closer"],
      archetype,
      roleScore: Math.max(0, Math.min(100, Math.round((bestScore / 3) - (maxShared >= 3 ? 12 : 0)))),
    };
  }

  /* Puntuación normalizada 0–100 de un equipo de 3 especies distintas. */
  function scoreTeam(team3, threats, threatStatsMap, opts) {
    // 1. Rendimiento meta / ranking individual (omitir si ningún dato existe)
    const rankScores = team3.map((m) => m.rankScore).filter((v) => v !== null);
    const metaRanking = rankScores.length
      ? Math.max(0, Math.min(100, rankScores.reduce((a, b) => a + b, 0) / rankScores.length))
      : null;

    // 2. Cobertura de amenazas (simulación heurística 1v1 con stats reales)
    const covered = [];
    const dangerous = [];
    let threatScoreSum = 0;
    let threatEvalCount = 0;
    const simCache = opts.simCache || new Map();

    for (const th of threats) {
      const oppStats = threatStatsMap.get(th.i);
      const outcomes = [];
      for (const m of team3) {
        const key = `${m.instance.instanceId}|${m.bbActive ? 1 : 0}|${th.i}`;
        let sim = simCache.get(key);
        if (!sim) {
          sim = simulateInstance1v1(m, th, oppStats, { shA: 1, shB: 1 });
          simCache.set(key, sim);
        }
        outcomes.push({ name: m.name, rating: sim.rating, wins: sim.wins, isHeuristic: true, source: sim.source });
      }
      const validOut = outcomes.filter((o) => o.rating !== null);
      if (!validOut.length) continue;
      threatEvalCount++;
      const best = Math.max(...validOut.map((o) => o.rating));
      const winners = validOut.filter((o) => o.wins);
      threatScoreSum += best / 10; // 0..100
      if (winners.length >= 1) {
        covered.push({ id: th.i, name: th.n || th.i, bestRating: best, winners: winners.map((w) => w.name) });
      } else {
        dangerous.push({ id: th.i, name: th.n || th.i, bestRating: best });
      }
    }
    const threatCoverage = threatEvalCount > 0 ? Math.max(0, Math.min(100, threatScoreSum / threatEvalCount)) : null;

    // 3. Sinergia defensiva (debilidades compartidas / dobles)
    const sharedWeaknesses = [];
    let defPenalty = 0;
    for (const atk of TYPES) {
      const hits = team3.filter((m) => typeEff(atk, m.types) > 1).length;
      const dbl = team3.filter((m) => typeEff(atk, m.types) > 1.7).length;
      if (hits >= 2) {
        sharedWeaknesses.push({ type: atk, count: hits, doubleCount: dbl });
        defPenalty += hits === 3 ? 22 : 9;
      }
      defPenalty += dbl * 6;
    }
    const defensiveSynergy = Math.max(0, Math.min(100, 100 - defPenalty));

    // 4. Cobertura ofensiva (sobre los 18 tipos)
    let hitTypes = 0;
    const knownMoveMons = team3.filter((m) => m.fastMoveObj || m.chargedMoveObjs.length > 0);
    let offensiveCoverage = null;
    if (knownMoveMons.length > 0) {
      for (const defT of TYPES) {
        const coveredType = team3.some((m) => {
          const allMoves = [m.fastMoveObj, ...(m.chargedMoveObjs || [])].filter(Boolean);
          return allMoves.some((mv) => typeEff(mv.t, [defT]) > 1);
        });
        if (coveredType) hitTypes++;
      }
      offensiveCoverage = Math.round((hitTypes / TYPES.length) * 100);
    }

    // 5. Roles y orden
    const roleInfo = assignRolesAndOrder(team3);
    const rolesAndOrder = roleInfo.roleScore;

    // 6. Movimientos disponibles (omitir si ninguno tiene info de meta)
    const ratios = team3.map((m) => m.movesInfo.matchedRatio).filter((v) => v !== null);
    const movesAvailability = ratios.length
      ? Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 100)
      : null;

    // 7. Coste pendiente (0 dust = 100, >= 500k dust = 0)
    const dustValues = team3.map((m) => m.costInfo.totalDust).filter((v) => v !== null);
    const totalPendingDust = dustValues.length ? dustValues.reduce((a, b) => a + b, 0) : null;
    const totalPendingXL = team3.reduce((s, m) => s + (m.costInfo.xl || 0), 0);
    const pendingCost = totalPendingDust !== null
      ? Math.max(0, Math.min(100, Math.round(100 - (totalPendingDust / 500000) * 100)))
      : null;

    const components = {
      metaRanking,
      threatCoverage,
      defensiveSynergy,
      offensiveCoverage,
      rolesAndOrder,
      movesAvailability,
      pendingCost,
    };

    // Renormalizar pesos sobre los componentes conocidos (NUNCA convertir null en 0)
    let weightedSum = 0;
    let knownWeight = 0;
    const missingComponents = [];
    for (const [k, w] of Object.entries(SCORE_WEIGHTS)) {
      const val = components[k];
      if (val === null || !Number.isFinite(val)) {
        missingComponents.push(k);
        continue;
      }
      weightedSum += val * w;
      knownWeight += w;
    }

    let finalScore = knownWeight > 0 ? weightedSum / knownWeight : 0;
    // Ajustes suaves por preferencias explícitas del usuario
    if (opts.prioritizeFavorites) {
      const favCount = team3.filter((m) => m.instance.favorite).length;
      finalScore = Math.min(100, finalScore + favCount * 2.5);
    }
    if (opts.prioritizeBudget && pendingCost !== null) {
      finalScore = Math.min(100, finalScore + (pendingCost - 50) * 0.08);
    }

    const activeBBMembers = team3.filter((m) => m.bbActive);
    const status = team3.every((m) => m.status === "complete_set")
      ? "complete_set"
      : team3.every((m) => m.canBattle)
      ? "ready"
      : "needs_investment";

    return {
      score: Math.round(finalScore * 10) / 10,
      knownWeightRatio: Math.round(knownWeight * 100) / 100,
      missingComponents,
      components,
      weights: SCORE_WEIGHTS,
      members: roleInfo.ordered,
      roles: roleInfo.roles,
      archetype: roleInfo.archetype,
      coveredThreats: covered.slice(0, 8),
      dangerousThreats: dangerous.sort((a, b) => a.bestRating - b.bestRating).slice(0, 6),
      sharedWeaknesses,
      totalPendingDust,
      totalPendingXL,
      requiredMoves: roleInfo.ordered.flatMap((m) =>
        m.movesInfo.missingRecommended.map((mr) => ({ species: m.name, ...mr }))
      ),
      status,
      bestBuddyMemberId: activeBBMembers.length ? activeBBMembers[0].instance.instanceId : null,
      bestBuddyMemberName: activeBBMembers.length ? activeBBMembers[0].name : null,
      dataOrigin: {
        stats: team3.every((m) => m.combatStats.ok) ? "calculado_instancia" : "mixto_o_parcial",
        matchups: threatEvalCount > 0 ? "heuristica_instancia" : "sin_simulacion",
        officialPvPoke: false,
      },
    };
  }

  /* Punto de entrada principal del motor de construcción de equipos.
   * `storeOrItems` puede ser una instancia de VivregoCajaStore (se llama solo getAll())
   * o un arreglo de ejemplares en tests unitarios.
   */
  function buildTopTeams(storeOrItems, formatContext, options) {
    const opts = options || {};
    const items = storeOrItems && typeof storeOrItems.getAll === "function"
      ? storeOrItems.getAll()
      : Array.isArray(storeOrItems)
      ? storeOrItems
      : [];

    const fmt = formatContext && formatContext.formatMeta ? formatContext.formatMeta : {
      slug: "super",
      label: "Liga Súper (1500 PC)",
      cpLimit: 1500,
      isCup: false,
    };
    const rankingList = Array.isArray(formatContext && formatContext.rankingList) ? formatContext.rankingList : [];
    const dexRows = Array.isArray(formatContext && formatContext.dexRows) ? formatContext.dexRows : [];
    const movesMeta = (formatContext && formatContext.movesMeta) || {};
    const dexNumMap = (formatContext && formatContext.dexNumMap) || null;

    const dexById = new Map();
    for (const row of dexRows) {
      if (Array.isArray(row) && row[0]) dexById.set(String(row[0]).toLowerCase(), row);
    }
    const rankingById = new Map();
    for (const entry of rankingList) {
      if (entry && entry.i) rankingById.set(String(entry.i).toLowerCase(), entry);
    }
    const moveNameIdx = buildMoveNameIndex(movesMeta);

    const activeBestBuddyId = opts.activeBestBuddyId || null;
    const evalCtx = { formatMeta: fmt, rankingById, dexById, dexNumMap, movesMeta, moveNameIdx, activeBestBuddyId };
    const evaluated = items.map((inst) => evaluateInstance(inst, evalCtx));

    const filters = {
      readyOnly: Boolean(opts.readyOnly),
      excludeShadow: Boolean(opts.excludeShadow),
      excludeXL: Boolean(opts.excludeXL),
      excludeLegacy: Boolean(opts.excludeLegacy),
      prioritizeFavorites: Boolean(opts.prioritizeFavorites),
      prioritizeBudget: Boolean(opts.prioritizeBudget),
      excludedSpecies: normalizeExcludedSet(opts.excludedSpecies),
      maxDust: Number.isFinite(Number(opts.maxDust)) && opts.maxDust !== "" && opts.maxDust !== null ? Number(opts.maxDust) : Infinity,
      maxXL: Number.isFinite(Number(opts.maxXL)) && opts.maxXL !== "" && opts.maxXL !== null ? Number(opts.maxXL) : Infinity,
    };

    const filtered = evaluated.filter((ev) => passesUserFilters(ev, filters));
    const threats = rankingList.slice(0, opts.threatTopN || 20);
    const threatStatsMap = new Map();
    for (const th of threats) {
      threatStatsMap.set(th.i, resolveRefStatsForThreat(th, dexById, fmt.cpLimit));
    }

    const candidates = preselectCandidates(filtered, threats, {
      maxSpecies: opts.maxSpecies || 18,
      prioritizeFavorites: filters.prioritizeFavorites,
      prioritizeBudget: filters.prioritizeBudget,
    });

    const teams = [];
    const simCache = new Map();
    const scoreOpts = {
      simCache,
      prioritizeFavorites: filters.prioritizeFavorites,
      prioritizeBudget: filters.prioritizeBudget,
    };

    const n = candidates.length;
    for (let i = 0; i < n - 2; i++) {
      for (let j = i + 1; j < n - 1; j++) {
        if (candidates[i].groupKey === candidates[j].groupKey) continue;
        for (let k = j + 1; k < n; k++) {
          if (candidates[k].groupKey === candidates[i].groupKey || candidates[k].groupKey === candidates[j].groupKey) {
            continue;
          }
          const trio = [candidates[i], candidates[j], candidates[k]];
          // Garantizar máximo 1 integrante con bonus de Mejor Compañero activo
          const bbActiveCount = trio.filter((m) => m.bbActive).length;
          if (bbActiveCount > 1) continue;
          const scored = scoreTeam(trio, threats, threatStatsMap, scoreOpts);
          teams.push(scored);
        }
      }
    }

    teams.sort((a, b) => b.score - a.score);

    const statusCounts = { ready: 0, complete_set: 0, needs_investment: 0, ineligible: 0, insufficient_data: 0 };
    const unverifiedIds = new Set();
    for (const ev of evaluated) {
      statusCounts[ev.status] = (statusCounts[ev.status] || 0) + 1;
      if (ev.status === "insufficient_data" || ev.status === "needs_investment") {
        unverifiedIds.add(ev.instance.instanceId);
      }
    }

    return {
      format: fmt,
      teams: teams.slice(0, opts.topN || 5),
      totalCombinations: teams.length,
      totalInventory: items.length,
      eligibleCount: filtered.length,
      candidateSpeciesCount: candidates.length,
      statusCounts,
      unverifiedCount: unverifiedIds.size,
      evaluated,
      dexSource: dexNumMap ? "gamemaster_dex_num" : "normalizacion_species_id",
      weights: SCORE_WEIGHTS,
      disclaimer: "Estimación heurística/matemática calculada con estadísticas reales de cada ejemplar. No equivale a simulación oficial de PvPoke ni combate 3v3 completo.",
    };
  }

  return {
    TYPES,
    SCORE_WEIGHTS,
    cpm,
    calcCp,
    calcPowerUpCost,
    typeEff,
    normalizeBaseSpeciesId,
    getSpeciesGroupKey,
    isUnlimitedCpLimit,
    resolveInstanceCombatStats,
    simulateInstance1v1,
    evaluateInstance,
    preselectCandidates,
    scoreTeam,
    buildTopTeams,
  };
});
