/* Mi Caja — Helper independiente de cálculo CPM/PC y parseo seguro de ?add=...
 * Mantiene la fórmula float32 exacta de VivreGO fuera del bundle global app.<hash>.js.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.VivregoCajaCp = factory();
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
    if (Math.abs(l * 2 - Math.round(l * 2)) > 1e-9) return null;
    const i = Math.floor(l) - 1;
    if (Number.isInteger(l)) return CPI[i];
    if (i + 1 >= CPI.length) return CPI[CPI.length - 1];
    return F32(Math.sqrt(F32(F32(F32(CPI[i] * CPI[i]) + F32(CPI[i + 1] * CPI[i + 1])) / F32(2))));
  }

  function calcCp(baseStats, ivArr, cpmVal) {
    if (!Array.isArray(baseStats) || baseStats.length < 3 || !Array.isArray(ivArr) || ivArr.length < 3) return null;
    if (!Number.isFinite(Number(cpmVal)) || Number(cpmVal) <= 0) return null;
    const cf = F32(cpmVal);
    const atk = F32(baseStats[0] + ivArr[0]);
    const sqD = F32(Math.sqrt(F32(baseStats[1] + ivArr[1])));
    const sqH = F32(Math.sqrt(F32(baseStats[2] + ivArr[2])));
    const factor = F32(F32(F32(atk * sqD) * sqH) / F32(10));
    const c2 = F32(cf * cf);
    return Math.max(10, Math.floor(F32(factor * c2)));
  }

  /* Comprueba concordancia entre IV, nivel BASE y PC (tolerancia ±1 PC por redondeo). */
  function checkCpConcordance(baseStats, iv, level, enteredCp, tolerance) {
    const tol = Number.isFinite(Number(tolerance)) ? Number(tolerance) : 1;
    const hasBase = Array.isArray(baseStats) && baseStats.length >= 3 && baseStats.every((n) => Number.isFinite(Number(n)) && Number(n) > 0);
    const hasIv = Boolean(
      iv &&
      Number.isInteger(iv.atk) && iv.atk >= 0 && iv.atk <= 15 &&
      Number.isInteger(iv.def) && iv.def >= 0 && iv.def <= 15 &&
      Number.isInteger(iv.sta) && iv.sta >= 0 && iv.sta <= 15
    );
    const lv = Number(level);
    const cVal = Number.isFinite(lv) ? cpm(lv) : null;
    if (!hasBase || !hasIv || cVal === null) {
      return { status: "insufficient", expectedCp: null, diff: null, tolerance: tol };
    }
    const expectedCp = calcCp(baseStats, [iv.atk, iv.def, iv.sta], cVal);
    if (enteredCp === null || enteredCp === undefined || enteredCp === "") {
      return { status: "missing_cp", expectedCp, diff: null, tolerance: tol };
    }
    const curCp = Number(enteredCp);
    if (!Number.isInteger(curCp)) {
      return { status: "invalid_cp", expectedCp, diff: null, tolerance: tol };
    }
    const diff = curCp - expectedCp;
    return {
      status: Math.abs(diff) <= tol ? "match" : "mismatch",
      expectedCp,
      diff,
      tolerance: tol,
    };
  }

  /* Parsea y valida estrictamente ?add=<speciesId>&iv=<a-d-p>&lv=<nivelBase>&cp=<pcBase>[&bb=1].
   * Nunca redondea silenciosamente niveles y solo acepta bb="1" como verdadero.
   */
  function parseAddParams(searchStr, validSpeciesIds) {
    const params = new URLSearchParams(searchStr || "");
    if (!params.has("add")) return { present: false, ok: false, errors: [], data: null };

    const errors = [];
    const speciesId = String(params.get("add") || "").trim().toLowerCase();
    if (!speciesId) {
      errors.push("Falta el identificador de especie (add).");
    } else if (validSpeciesIds && !validSpeciesIds.has(speciesId)) {
      errors.push(`La especie "${speciesId}" no existe en la Pokédex de VivreGO.`);
    }

    let iv = { atk: null, def: null, sta: null };
    if (params.has("iv")) {
      const ivRaw = String(params.get("iv") || "").trim();
      const parts = ivRaw.split("-");
      if (parts.length !== 3 || !parts.every((p) => /^\d{1,2}$/.test(p))) {
        errors.push("Formato de IV inválido (se esperaba a-d-p entre 0 y 15).");
      } else {
        const nums = parts.map((p) => Number(p));
        if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 15)) {
          errors.push("Los IV deben estar entre 0 y 15.");
        } else {
          iv = { atk: nums[0], def: nums[1], sta: nums[2] };
        }
      }
    }

    let level = null;
    if (params.has("lv")) {
      const lvRaw = String(params.get("lv") || "").trim();
      if (!/^\d{1,2}(?:\.\d+)?$/.test(lvRaw)) {
        errors.push("Formato de nivel inválido.");
      } else {
        const lvNum = Number(lvRaw);
        if (!Number.isFinite(lvNum) || lvNum < 1 || lvNum > 51) {
          errors.push("El nivel debe estar entre 1 y 51.");
        } else if (Math.abs(lvNum * 2 - Math.round(lvNum * 2)) > 1e-9) {
          errors.push("El nivel debe estar en incrementos exactos de 0,5 (no se redondea automáticamente).");
        } else {
          level = lvNum;
        }
      }
    }

    let cp = null;
    if (params.has("cp")) {
      const cpRaw = String(params.get("cp") || "").trim();
      if (!/^\d+$/.test(cpRaw)) {
        errors.push("Los PC deben ser un entero positivo.");
      } else {
        const cpNum = Number(cpRaw);
        if (!Number.isInteger(cpNum) || cpNum < 10 || cpNum > 10000) {
          errors.push("Los PC deben estar entre 10 y 10000.");
        } else {
          cp = cpNum;
        }
      }
    }

    let isBestBuddy = false;
    if (params.has("bb")) {
      const bbRaw = String(params.get("bb") || "").trim();
      if (bbRaw === "1") isBestBuddy = true;
      else if (bbRaw === "0" || bbRaw === "") isBestBuddy = false;
      else errors.push("Valor de bb inválido (solo se acepta bb=1).");
    }

    if (errors.length) {
      return { present: true, ok: false, errors, data: null };
    }

    return {
      present: true,
      ok: true,
      errors: [],
      data: {
        speciesId,
        iv,
        level,
        cp,
        isBestBuddy,
        fromCalculator: true,
      },
    };
  }

  /* Infiere niveles base (1.0 a 51.0 en pasos de 0,5) a partir de baseStats + IV + PC.
   * Función pura: no accede al DOM/localStorage, no muta entradas y no aplica bonus BB +1.
   */
  function inferLevelsFromCp(baseStats, ivs, targetCp) {
    if (
      !Array.isArray(baseStats) ||
      baseStats.length < 3 ||
      !Number.isFinite(Number(baseStats[0])) || Number(baseStats[0]) <= 0 ||
      !Number.isFinite(Number(baseStats[1])) || Number(baseStats[1]) <= 0 ||
      !Number.isFinite(Number(baseStats[2])) || Number(baseStats[2]) <= 0
    ) {
      return { ok: false, exactMatches: [], nearMatches: [], error: "Las estadísticas base de la especie no son válidas." };
    }
    const base = [Number(baseStats[0]), Number(baseStats[1]), Number(baseStats[2])];

    if (
      !ivs || typeof ivs !== "object" || Array.isArray(ivs) ||
      !Number.isInteger(ivs.atk) || ivs.atk < 0 || ivs.atk > 15 ||
      !Number.isInteger(ivs.def) || ivs.def < 0 || ivs.def > 15 ||
      !Number.isInteger(ivs.sta) || ivs.sta < 0 || ivs.sta > 15
    ) {
      return { ok: false, exactMatches: [], nearMatches: [], error: "Los tres IV (Ataque, Defensa y PS) deben ser enteros entre 0 y 15." };
    }
    const ivArr = [ivs.atk, ivs.def, ivs.sta];

    if (typeof targetCp !== "number" || !Number.isFinite(targetCp) || !Number.isInteger(targetCp) || targetCp < 10 || targetCp > 10000) {
      return { ok: false, exactMatches: [], nearMatches: [], error: "El PC objetivo debe ser un entero entre 10 y 10000." };
    }

    const exactMatches = [];
    const candidatesNear = [];
    for (let half = 2; half <= 102; half++) {
      const level = half / 2;
      const cVal = cpm(level);
      const cp = calcCp(base, ivArr, cVal);
      if (cp === null) continue;
      const diff = cp - targetCp;
      if (diff === 0) {
        exactMatches.push({ level, cp, diff: 0 });
      } else if (Math.abs(diff) <= 1) {
        candidatesNear.push({ level, cp, diff });
      }
    }

    exactMatches.sort((a, b) => a.level - b.level);
    const nearMatches = exactMatches.length === 0
      ? candidatesNear.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff) || a.level - b.level)
      : [];

    return { ok: true, exactMatches, nearMatches, error: null };
  }

  return {
    cpm,
    calcCp,
    checkCpConcordance,
    inferLevelsFromCp,
    parseAddParams,
  };
});
