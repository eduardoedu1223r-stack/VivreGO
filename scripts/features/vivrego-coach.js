/* VivreGO Coach — Asistente 100 % determinista (Fase 3).
 * Alimentado únicamente por datos estructurados del motor de Fase 2.
 * Prohibido inventar rankings, movimientos, costes o afirmar victorias en combates 3v3 completos.
 * Incluye adaptador vacío documentado para futura conexión opcional por backend.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.VivregoCoach = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const QUESTIONS = [
    { id: "why_recommend", label: "¿Por qué recomiendas este equipo?" },
    { id: "biggest_weakness", label: "¿Cuál es su mayor debilidad?" },
    { id: "why_lead", label: "¿Por qué este Pokémon es el Lead?" },
    { id: "what_to_improve", label: "¿Qué debería mejorar primero?" },
    { id: "cheaper_alt", label: "¿Qué alternativa de mi caja es más económica?" },
    { id: "what_if_sub", label: "¿Qué cambia si sustituyo al integrante?" },
    { id: "compare_saved", label: "¿En qué supera a otro equipo guardado?" },
  ];

  function fmtNum(n) {
    return n === null || n === undefined || !Number.isFinite(Number(n))
      ? "sin datos"
      : Math.round(Number(n)).toLocaleString("es-ES");
  }

  function answer(questionId, ctx) {
    const c = ctx || {};
    const team = c.team;
    if (!team) {
      return {
        text: "Selecciona o calcula primero un equipo válido para consultar a VivreGO Coach.",
        sources: ["sin_equipo"],
        isDeterministic: true,
      };
    }

    const members = Array.isArray(team.members) ? team.members : [];
    const comp = team.components || {};
    const wk = Array.isArray(team.sharedWeaknesses) ? team.sharedWeaknesses : [];
    const dng = Array.isArray(team.dangerousThreats) ? team.dangerousThreats : [];
    const req = Array.isArray(team.requiredMoves) ? team.requiredMoves : [];

    switch (questionId) {
      case "why_recommend": {
        const parts = [
          `Este equipo tiene estructura ${team.archetype} y una puntuación normalizada de ${team.score}/100 (cálculo propio con pesos ponderados; no garantiza victorias en combate 3v3 completo).`,
        ];
        if (comp.metaRanking !== null && comp.metaRanking !== undefined) {
          parts.push(`Meta/Ranking: ${Math.round(comp.metaRanking)}/100 (dato de rankings).`);
        }
        if (comp.defensiveSynergy !== null && comp.defensiveSynergy !== undefined) {
          parts.push(`Sinergia defensiva: ${Math.round(comp.defensiveSynergy)}/100 (cálculo propio de tipos).`);
        }
        if (comp.threatCoverage !== null && comp.threatCoverage !== undefined) {
          parts.push(`Cobertura frente a amenazas evaluadas: ${Math.round(comp.threatCoverage)}/100 (estimación heurística 1v1).`);
        }
        if (team.missingComponents && team.missingComponents.length) {
          parts.push(`Nota: faltan datos para ${team.missingComponents.join(", ")}, por lo que se renormalizaron los pesos sobre el ${Math.round(team.knownWeightRatio * 100)}% conocido.`);
        }
        return { text: parts.join(" "), sources: ["rankings", "calculo_propio", "estimacion_heuristica"], isDeterministic: true };
      }

      case "biggest_weakness": {
        const parts = [];
        if (wk.length) {
          const top = wk.slice().sort((a, b) => b.count - a.count || b.doubleCount - a.doubleCount)[0];
          parts.push(`Debilidad compartida principal: ${top.type} (afecta a ${top.count} integrantes${top.doubleCount ? `, ${top.doubleCount} con daño doble` : ""}).`);
        } else {
          parts.push("No se detectan debilidades de tipo compartidas por dos o más integrantes (cálculo propio de tipos).");
        }
        if (dng.length) {
          parts.push(`Amenazas del meta más peligrosas según estimación heurística 1v1: ${dng.slice(0, 3).map((d) => d.name).join(", ")}.`);
        } else {
          parts.push("Sin amenazas críticas detectadas en el subconjunto simulado (no equivale a un 3v3 completo).");
        }
        return { text: parts.join(" "), sources: ["calculo_propio", "estimacion_heuristica"], isDeterministic: true };
      }

      case "why_lead": {
        const lead = members[0];
        if (!lead) return { text: "No hay datos del Lead disponible.", sources: [], isDeterministic: true };
        const leadRoleScore = lead.roles && Number.isFinite(Number(lead.roles.inicios))
          ? `${lead.roles.inicios}/100 en el rol Inicios (dato de rankings)`
          : "sin puntuación específica de Inicios en los rankings (se usó respaldo general)";
        return {
          text: `${lead.name} ocupa la posición de Lead por su desempeño ${leadRoleScore} y el equilibrio del orden ${team.archetype} junto a ${members[1] ? members[1].name : "—"} (Safe Swap) y ${members[2] ? members[2].name : "—"} (Closer).`,
          sources: ["rankings", "calculo_propio"],
          isDeterministic: true,
        };
      }

      case "what_to_improve": {
        const steps = [];
        const needLvl = members.filter((m) => m.costInfo && m.costInfo.powerUpNeeded);
        if (needLvl.length) {
          steps.push(`1) Subir nivel de ${needLvl.map((m) => `${m.name} (hasta Nv. ${m.costInfo.targetLevel})`).join(", ")} (coste calculado por niveles).`);
        }
        if (req.length) {
          steps.push(`2) Ajustar movimientos recomendados: ${req.slice(0, 4).map((r) => `${r.species} → ${r.name}${r.legacy ? " [MT élite]" : ""}`).join("; ")}.`);
        }
        const need2nd = members.filter((m) => m.costInfo && m.costInfo.needsSecondMove);
        if (need2nd.length) {
          steps.push(`3) Opcional: desbloquear 2.º cargado en ${need2nd.map((m) => m.name).join(", ")}.`);
        }
        if (!steps.length) {
          return {
            text: "Según los datos registrados en Mi Caja y los rankings cargados, no hay mejoras obligatorias ni movimientos pendientes detectados.",
            sources: ["datos_reales", "rankings"],
            isDeterministic: true,
          };
        }
        return { text: steps.join(" "), sources: ["datos_reales", "rankings", "calculo_propio"], isDeterministic: true };
      }

      case "cheaper_alt": {
        const subs = Array.isArray(c.substitutions) ? c.substitutions : [];
        const cheaper = subs.filter((s) => s.costDelta !== null && s.costDelta < 0).sort((a, b) => a.costDelta - b.costDelta);
        if (!cheaper.length) {
          return {
            text: "No hay una alternativa evaluada en tu caja con menor coste pendiente verificable para el integrante seleccionado.",
            sources: ["datos_reales"],
            isDeterministic: true,
          };
        }
        const best = cheaper[0];
        return {
          text: `${best.candidate.name} reduce el coste pendiente estimado en ${fmtNum(Math.abs(best.costDelta))} Polvos con una variación de puntuación de ${best.scoreDelta >= 0 ? "+" : ""}${best.scoreDelta} puntos (cálculo propio recalculado con el motor de Fase 2).`,
          sources: ["datos_reales", "calculo_propio"],
          isDeterministic: true,
        };
      }

      case "what_if_sub": {
        const sub = c.selectedSub;
        if (!sub) {
          return {
            text: "Elige una sustitución en el panel de sustitución inteligente para comparar exactamente qué cambia.",
            sources: ["datos_reales"],
            isDeterministic: true,
          };
        }
        const parts = [
          `Al cambiar por ${sub.candidate.name}, la puntuación varía en ${sub.scoreDelta >= 0 ? "+" : ""}${sub.scoreDelta} (${sub.newTeam.score}/100, cálculo propio).`,
        ];
        if (sub.threatsGained.length) parts.push(`Amenazas ganadas (estimación): ${sub.threatsGained.slice(0, 4).join(", ")}.`);
        if (sub.threatsLost.length) parts.push(`Amenazas perdidas (estimación): ${sub.threatsLost.slice(0, 4).join(", ")}.`);
        if (sub.costDelta !== null) parts.push(`Variación de coste: ${sub.costDelta >= 0 ? "+" : ""}${fmtNum(sub.costDelta)} Polvos.`);
        return { text: parts.join(" "), sources: ["calculo_propio", "estimacion_heuristica"], isDeterministic: true };
      }

      case "compare_saved": {
        const other = c.comparedTeam;
        if (!other) {
          return {
            text: "Selecciona un equipo guardado en Mis Equipos para comparar sus puntuaciones y estructuras.",
            sources: ["datos_reales"],
            isDeterministic: true,
          };
        }
        if (team.score === null || other.score === null) {
          return {
            text: "Falta la puntuación guardada de uno de los dos equipos; no se puede comparar numéricamente.",
            sources: ["datos_reales"],
            isDeterministic: true,
          };
        }
        const diff = Math.round((team.score - other.score) * 10) / 10;
        const cmpTxt = diff > 0
          ? `supera a "${other.name}" por +${diff} puntos`
          : diff < 0
          ? `está ${Math.abs(diff)} puntos por debajo de "${other.name}"`
          : `empata en puntuación con "${other.name}"`;
        return {
          text: `El equipo actual (${team.score}/100, ${team.archetype}) ${cmpTxt} (${other.score}/100, ${other.archetype}). Comparación basada en puntuaciones guardadas; no equivale a resultado oficial 3v3.`,
          sources: ["calculo_propio"],
          isDeterministic: true,
        };
      }

      default:
        return {
          text: "Pregunta no reconocida. Usa uno de los chips rápidos disponibles.",
          sources: [],
          isDeterministic: true,
        };
    }
  }

  const SOURCE_LABEL = {
    rankings: "Rankings",
    calculo_propio: "Cálculo propio",
    estimacion_heuristica: "Estimación heurística 1v1",
    datos_reales: "Datos reales del ejemplar",
    sin_equipo: "Sin equipo seleccionado",
  };

  function labelSources(list) {
    if (!Array.isArray(list)) return [];
    return list.map((s) => SOURCE_LABEL[s] || s);
  }

  /* Adaptador vacío documentado para futura conexión opcional con LLM en backend.
   * No contiene claves de API ni realiza llamadas de red.
   */
  function createBackendAdapter(_config) {
    return {
      available: false,
      ask: async function () {
        throw new Error("Adaptador de backend no configurado. VivreGO Coach opera en modo determinista local.");
      },
    };
  }

  return {
    QUESTIONS,
    SOURCE_LABEL,
    labelSources,
    answer,
    createBackendAdapter,
  };
});
