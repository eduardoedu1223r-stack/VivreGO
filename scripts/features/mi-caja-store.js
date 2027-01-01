/* Mi Caja — Módulo independiente de almacenamiento, validación y consultas (Fase 1).
 * Clave fija independiente de BUILD_HASH, cachés e INV_STORAGE_KEY.
 * Separado completamente de la lógica visual y reutilizable en Fase 2.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.VivregoCajaStore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "vivrego_caja_v1";
  const SCHEMA_VERSION = 1;
  const MAX_NICKNAME_LEN = 60;
  const MAX_NOTES_LEN = 500;
  const CP_MIN = 10;
  const CP_MAX = 10000;
  const LEVEL_MIN = 1;
  const LEVEL_MAX = 51;

  function nowIso() {
    return new Date().toISOString();
  }

  function generateInstanceId() {
    const rnd = Math.random().toString(36).slice(2, 10);
    const ts = Date.now().toString(36);
    return `mc_${ts}_${rnd}`;
  }

  function cloneItem(item) {
    return {
      instanceId: item.instanceId,
      speciesId: item.speciesId,
      nickname: item.nickname,
      cp: item.cp,
      level: item.level,
      iv: {
        atk: item.iv.atk,
        def: item.iv.def,
        sta: item.iv.sta,
      },
      moves: {
        fast: item.moves.fast,
        charged: item.moves.charged.slice(),
      },
      secondMoveUnlocked: item.secondMoveUnlocked,
      isShadow: item.isShadow,
      isPurified: item.isPurified,
      isLucky: item.isLucky,
      isBestBuddy: item.isBestBuddy,
      favorite: item.favorite,
      notes: item.notes,
    };
  }

  function parseOptionalInt(value, min, max, label, errors) {
    if (value === null || value === undefined || value === "") return null;
    const num = typeof value === "number" ? value : Number(String(value).trim());
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < min || num > max) {
      errors.push(`${label} debe ser un entero entre ${min} y ${max}.`);
      return null;
    }
    return num;
  }

  function parseOptionalLevel(value, errors) {
    if (value === null || value === undefined || value === "") return null;
    const num = typeof value === "number" ? value : Number(String(value).trim().replace(",", "."));
    if (!Number.isFinite(num) || num < LEVEL_MIN || num > LEVEL_MAX) {
      errors.push(`El nivel debe estar entre ${LEVEL_MIN} y ${LEVEL_MAX}.`);
      return null;
    }
    if (Math.abs(num * 2 - Math.round(num * 2)) > 1e-9) {
      errors.push("El nivel debe avanzar en incrementos de 0,5 (ej. 40, 40.5, 50).");
      return null;
    }
    return Math.round(num * 2) / 2;
  }

  function parseOptionalString(value) {
    if (value === null || value === undefined) return null;
    const str = String(value).trim();
    return str === "" ? null : str;
  }

  function validateItem(raw, options) {
    const opts = options || {};
    const errors = [];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { valid: false, errors: ["El registro debe ser un objeto JSON válido."], item: null };
    }

    const speciesId = typeof raw.speciesId === "string" ? raw.speciesId.trim().toLowerCase() : "";
    if (!speciesId) {
      errors.push("Debes indicar una especie válida (speciesId).");
    } else if (opts.validSpeciesIds && !opts.validSpeciesIds.has(speciesId)) {
      errors.push(`La especie "${speciesId}" no existe en los datos de VivreGO.`);
    }

    let instanceId = typeof raw.instanceId === "string" ? raw.instanceId.trim() : "";
    if (!instanceId) {
      if (opts.allowGeneratedId) {
        instanceId = generateInstanceId();
      } else {
        errors.push("Falta instanceId válido.");
      }
    }

    let nickname = "";
    if (raw.nickname !== null && raw.nickname !== undefined) {
      if (typeof raw.nickname !== "string") {
        errors.push("El apodo debe ser texto.");
      } else {
        nickname = raw.nickname.trim();
        if (nickname.length > MAX_NICKNAME_LEN) {
          errors.push(`El apodo no puede superar ${MAX_NICKNAME_LEN} caracteres.`);
        }
      }
    }

    const cp = parseOptionalInt(raw.cp, CP_MIN, CP_MAX, "Los PC", errors);
    const level = parseOptionalLevel(raw.level, errors);

    const rawIv = raw.iv && typeof raw.iv === "object" && !Array.isArray(raw.iv) ? raw.iv : {};
    if (raw.iv !== undefined && raw.iv !== null && (typeof raw.iv !== "object" || Array.isArray(raw.iv))) {
      errors.push("El campo iv debe ser un objeto con atk, def y sta.");
    }
    const iv = {
      atk: parseOptionalInt(rawIv.atk, 0, 15, "IV de Ataque", errors),
      def: parseOptionalInt(rawIv.def, 0, 15, "IV de Defensa", errors),
      sta: parseOptionalInt(rawIv.sta, 0, 15, "IV de PS", errors),
    };

    const rawMoves = raw.moves && typeof raw.moves === "object" && !Array.isArray(raw.moves) ? raw.moves : {};
    if (raw.moves !== undefined && raw.moves !== null && (typeof raw.moves !== "object" || Array.isArray(raw.moves))) {
      errors.push("El campo moves debe ser un objeto con fast y charged.");
    }
    const fast = parseOptionalString(rawMoves.fast);
    let charged = [];
    if (rawMoves.charged !== undefined && rawMoves.charged !== null) {
      if (!Array.isArray(rawMoves.charged)) {
        errors.push("moves.charged debe ser una lista de ataques.");
      } else {
        const seen = new Set();
        for (const entry of rawMoves.charged) {
          const mv = parseOptionalString(entry);
          if (!mv) continue;
          if (!seen.has(mv)) {
            seen.add(mv);
            charged.push(mv);
          }
        }
        if (charged.length > 2) {
          errors.push("Un Pokémon no puede tener más de 2 ataques cargados.");
          charged = charged.slice(0, 2);
        }
      }
    }

    const secondMoveUnlocked = Boolean(raw.secondMoveUnlocked) || charged.length >= 2;
    const isShadow = Boolean(raw.isShadow);
    const isPurified = Boolean(raw.isPurified);
    if (isShadow && isPurified) {
      errors.push("Un Pokémon no puede ser oscuro y purificado a la vez.");
    }
    const isLucky = Boolean(raw.isLucky);
    const isBestBuddy = Boolean(raw.isBestBuddy);
    const favorite = Boolean(raw.favorite);

    let notes = "";
    if (raw.notes !== null && raw.notes !== undefined) {
      if (typeof raw.notes !== "string") {
        errors.push("Las notas deben ser texto.");
      } else {
        notes = raw.notes.trim();
        if (notes.length > MAX_NOTES_LEN) {
          errors.push(`Las notas no pueden superar ${MAX_NOTES_LEN} caracteres.`);
        }
      }
    }

    const item = {
      instanceId,
      speciesId,
      nickname,
      cp,
      level,
      iv,
      moves: { fast, charged },
      secondMoveUnlocked,
      isShadow,
      isPurified,
      isLucky,
      isBestBuddy,
      favorite,
      notes,
    };

    return { valid: errors.length === 0, errors, item: errors.length === 0 ? item : null };
  }

  function hasCompleteIV(item) {
    if (!item || !item.iv) return false;
    return (
      Number.isInteger(item.iv.atk) &&
      Number.isInteger(item.iv.def) &&
      Number.isInteger(item.iv.sta)
    );
  }

  function hasKnownMoves(item) {
    if (!item || !item.moves) return false;
    return Boolean(item.moves.fast) && Array.isArray(item.moves.charged) && item.moves.charged.length > 0;
  }

  function getMissingFields(item) {
    const missing = [];
    if (item.cp === null || item.cp === undefined) missing.push("PC");
    if (item.level === null || item.level === undefined) missing.push("Nivel");
    if (!hasCompleteIV(item)) missing.push("IV");
    if (!item.moves || !item.moves.fast) missing.push("Ataque rápido");
    if (!item.moves || !Array.isArray(item.moves.charged) || item.moves.charged.length === 0) {
      missing.push("Ataque cargado");
    }
    return missing;
  }

  function isIncomplete(item) {
    return getMissingFields(item).length > 0;
  }

  function createEmptyEnvelope() {
    return {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: nowIso(),
      items: [],
    };
  }

  /* Punto de entrada para futuras migraciones de esquema. */
  function migrateEnvelope(parsed) {
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, error: "El formato del inventario guardado no es un objeto válido.", envelope: null };
    }
    const ver = parsed.schemaVersion;
    if (ver === SCHEMA_VERSION) {
      if (!Array.isArray(parsed.items)) {
        return { ok: false, error: "La lista de ejemplares (items) está corrupta o no es un arreglo.", envelope: null };
      }
      return {
        ok: true,
        migrated: false,
        envelope: {
          schemaVersion: SCHEMA_VERSION,
          updatedAt: typeof parsed.updatedAt === "string" && parsed.updatedAt ? parsed.updatedAt : nowIso(),
          items: parsed.items,
        },
      };
    }
    return {
      ok: false,
      error: `Versión de esquema no compatible: ${String(ver)}. Se esperaba ${SCHEMA_VERSION}.`,
      envelope: null,
    };
  }

  function createCajaStore(options) {
    const opts = options || {};
    const storageKey = STORAGE_KEY;
    const validSpeciesIds = opts.validSpeciesIds || null;

    function getStorage() {
      if (opts.storage) return opts.storage;
      if (typeof localStorage !== "undefined") return localStorage;
      return null;
    }

    let state = {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: null,
      items: [],
      corrupt: false,
      corruptError: null,
      lastError: null,
    };

    function load() {
      const store = getStorage();
      if (!store) {
        state = {
          schemaVersion: SCHEMA_VERSION,
          updatedAt: null,
          items: [],
          corrupt: false,
          corruptError: null,
          lastError: "localStorage no está disponible en este entorno.",
        };
        return { ok: false, error: state.lastError, corrupt: false, items: [] };
      }

      let raw = null;
      try {
        raw = store.getItem(storageKey);
      } catch (err) {
        state.lastError = `No se pudo leer localStorage: ${err && err.message ? err.message : String(err)}`;
        return { ok: false, error: state.lastError, corrupt: false, items: [] };
      }

      if (raw === null || raw === "") {
        state = {
          schemaVersion: SCHEMA_VERSION,
          updatedAt: null,
          items: [],
          corrupt: false,
          corruptError: null,
          lastError: null,
        };
        return { ok: true, empty: true, corrupt: false, items: [] };
      }

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        state = {
          schemaVersion: SCHEMA_VERSION,
          updatedAt: null,
          items: [],
          corrupt: true,
          corruptError: "Los datos guardados en vivrego_caja_v1 no son JSON válido.",
          lastError: "Los datos guardados en vivrego_caja_v1 no son JSON válido.",
        };
        return { ok: false, error: state.corruptError, corrupt: true, items: [] };
      }

      const migrated = migrateEnvelope(parsed);
      if (!migrated.ok) {
        state = {
          schemaVersion: SCHEMA_VERSION,
          updatedAt: null,
          items: [],
          corrupt: true,
          corruptError: migrated.error,
          lastError: migrated.error,
        };
        return { ok: false, error: migrated.error, corrupt: true, items: [] };
      }

      const seenIds = new Set();
      const loadedItems = [];
      const warnings = [];
      migrated.envelope.items.forEach((rawItem, idx) => {
        const res = validateItem(rawItem, { allowGeneratedId: false });
        if (!res.valid) {
          warnings.push(`Ejemplar #${idx + 1} inválido: ${res.errors.join(" ")}`);
          return;
        }
        if (seenIds.has(res.item.instanceId)) {
          warnings.push(`ID duplicado omitido al cargar: ${res.item.instanceId}`);
          return;
        }
        seenIds.add(res.item.instanceId);
        loadedItems.push(res.item);
      });

      const isCorrupt = migrated.envelope.items.length > 0 && loadedItems.length === 0;
      state = {
        schemaVersion: SCHEMA_VERSION,
        updatedAt: migrated.envelope.updatedAt,
        items: loadedItems,
        corrupt: isCorrupt,
        corruptError: isCorrupt ? warnings.join(" ") : null,
        lastError: warnings.length ? warnings.join(" ") : null,
      };
      return { ok: !isCorrupt, corrupt: isCorrupt, warnings, items: loadedItems.map(cloneItem) };
    }

    function persist() {
      const store = getStorage();
      if (!store) {
        return { ok: false, error: "localStorage no está disponible para guardar el inventario." };
      }
      const envelope = {
        schemaVersion: SCHEMA_VERSION,
        updatedAt: nowIso(),
        items: state.items.map(cloneItem),
      };
      try {
        store.setItem(storageKey, JSON.stringify(envelope));
        state.updatedAt = envelope.updatedAt;
        state.corrupt = false;
        state.corruptError = null;
        state.lastError = null;
        return { ok: true, updatedAt: envelope.updatedAt };
      } catch (err) {
        const msg = `No se pudo guardar en localStorage: ${err && err.message ? err.message : String(err)}`;
        state.lastError = msg;
        return { ok: false, error: msg };
      }
    }

    function add(input) {
      const res = validateItem(input, { allowGeneratedId: true, validSpeciesIds });
      if (!res.valid) return { ok: false, errors: res.errors, item: null };
      if (state.items.some((x) => x.instanceId === res.item.instanceId)) {
        return { ok: false, errors: [`Ya existe un ejemplar con instanceId "${res.item.instanceId}".`], item: null };
      }
      state.items.push(res.item);
      const saved = persist();
      if (!saved.ok) {
        state.items.pop();
        return { ok: false, errors: [saved.error], item: null };
      }
      return { ok: true, item: cloneItem(res.item) };
    }

    function update(instanceId, patch) {
      const idx = state.items.findIndex((x) => x.instanceId === instanceId);
      if (idx === -1) return { ok: false, errors: ["No se encontró el ejemplar solicitado."], item: null };
      const current = state.items[idx];
      const merged = Object.assign({}, cloneItem(current), patch || {}, {
        instanceId: current.instanceId,
        iv: Object.assign({}, current.iv, patch && patch.iv ? patch.iv : {}),
        moves: Object.assign(
          {},
          current.moves,
          patch && patch.moves
            ? {
                fast: patch.moves.fast !== undefined ? patch.moves.fast : current.moves.fast,
                charged: Array.isArray(patch.moves.charged)
                  ? patch.moves.charged
                  : current.moves.charged.slice(),
              }
            : {}
        ),
      });
      const res = validateItem(merged, { allowGeneratedId: false, validSpeciesIds });
      if (!res.valid) return { ok: false, errors: res.errors, item: null };
      state.items[idx] = res.item;
      const saved = persist();
      if (!saved.ok) {
        state.items[idx] = current;
        return { ok: false, errors: [saved.error], item: null };
      }
      return { ok: true, item: cloneItem(res.item) };
    }

    function remove(instanceId) {
      const idx = state.items.findIndex((x) => x.instanceId === instanceId);
      if (idx === -1) return { ok: false, errors: ["No se encontró el ejemplar a eliminar."] };
      const [removed] = state.items.splice(idx, 1);
      const saved = persist();
      if (!saved.ok) {
        state.items.splice(idx, 0, removed);
        return { ok: false, errors: [saved.error] };
      }
      return { ok: true, removed: cloneItem(removed) };
    }

    function duplicate(instanceId) {
      const orig = state.items.find((x) => x.instanceId === instanceId);
      if (!orig) return { ok: false, errors: ["No se encontró el ejemplar a duplicar."], item: null };
      const copy = cloneItem(orig);
      copy.instanceId = generateInstanceId();
      if (copy.nickname) {
        copy.nickname = `${copy.nickname} (copia)`.slice(0, MAX_NICKNAME_LEN);
      }
      return add(copy);
    }

    function clearAndReset() {
      state.items = [];
      state.corrupt = false;
      state.corruptError = null;
      return persist();
    }

    function exportBackup() {
      return JSON.stringify(
        {
          app: "VivreGO",
          storageKey,
          schemaVersion: SCHEMA_VERSION,
          updatedAt: state.updatedAt || nowIso(),
          exportedAt: nowIso(),
          items: state.items.map(cloneItem),
        },
        null,
        2
      );
    }

    function validateImport(jsonText) {
      if (typeof jsonText !== "string" || !jsonText.trim()) {
        return { ok: false, errors: ["El archivo JSON está vacío."], items: [], duplicatesInFile: [], duplicatesWithExisting: [] };
      }
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch (err) {
        return {
          ok: false,
          errors: [`JSON inválido: ${err && err.message ? err.message : String(err)}`],
          items: [],
          duplicatesInFile: [],
          duplicatesWithExisting: [],
        };
      }

      const migrated = migrateEnvelope(parsed);
      if (!migrated.ok) {
        return { ok: false, errors: [migrated.error], items: [], duplicatesInFile: [], duplicatesWithExisting: [] };
      }

      const errors = [];
      const validItems = [];
      const seenInFile = new Set();
      const duplicatesInFile = [];
      const existingIds = new Set(state.items.map((x) => x.instanceId));
      const duplicatesWithExisting = [];

      migrated.envelope.items.forEach((rawItem, idx) => {
        const res = validateItem(rawItem, { allowGeneratedId: false, validSpeciesIds });
        if (!res.valid) {
          errors.push(`Registro #${idx + 1}: ${res.errors.join(" ")}`);
          return;
        }
        if (seenInFile.has(res.item.instanceId)) {
          duplicatesInFile.push(res.item.instanceId);
          errors.push(`Registro #${idx + 1}: instanceId duplicado dentro del archivo (${res.item.instanceId}).`);
          return;
        }
        seenInFile.add(res.item.instanceId);
        if (existingIds.has(res.item.instanceId)) {
          duplicatesWithExisting.push(res.item.instanceId);
        }
        validItems.push(res.item);
      });

      return {
        ok: errors.length === 0,
        schemaVersion: migrated.envelope.schemaVersion,
        totalInFile: migrated.envelope.items.length,
        errors,
        items: validItems.map(cloneItem),
        duplicatesInFile,
        duplicatesWithExisting,
      };
    }

    function importBackup(jsonText, importOptions) {
      const iopts = importOptions || {};
      const mode = iopts.mode === "replace" ? "replace" : "merge";
      const validation = validateImport(jsonText);
      if (!validation.ok) {
        return { ok: false, errors: validation.errors, validation };
      }
      if (mode === "merge" && validation.duplicatesWithExisting.length > 0 && !iopts.skipExisting) {
        return {
          ok: false,
          errors: [
            `Se detectaron ${validation.duplicatesWithExisting.length} identificador(es) ya existentes en Mi Caja. Confirma si deseas omitirlos o reemplazar el inventario.`,
          ],
          validation,
        };
      }

      const prevItems = state.items.map(cloneItem);
      let importedCount = 0;
      let skippedCount = 0;

      if (mode === "replace") {
        state.items = validation.items.map(cloneItem);
        importedCount = state.items.length;
      } else {
        const existingIds = new Set(state.items.map((x) => x.instanceId));
        for (const item of validation.items) {
          if (existingIds.has(item.instanceId)) {
            skippedCount += 1;
            continue;
          }
          existingIds.add(item.instanceId);
          state.items.push(cloneItem(item));
          importedCount += 1;
        }
      }

      const saved = persist();
      if (!saved.ok) {
        state.items = prevItems;
        return { ok: false, errors: [saved.error], validation };
      }
      return { ok: true, mode, importedCount, skippedCount, total: state.items.length, validation };
    }

    /* Interfaces reutilizables para la Fase 2 (Constructor Inteligente de Equipos PvP). */
    function getAll() {
      return state.items.map(cloneItem);
    }

    function getById(instanceId) {
      const found = state.items.find((x) => x.instanceId === instanceId);
      return found ? cloneItem(found) : null;
    }

    function getBySpecies(speciesId) {
      const sid = String(speciesId || "").trim().toLowerCase();
      return state.items.filter((x) => x.speciesId === sid).map(cloneItem);
    }

    function getWithCompleteIV() {
      return state.items.filter(hasCompleteIV).map(cloneItem);
    }

    function getWithKnownMoves() {
      return state.items.filter(hasKnownMoves).map(cloneItem);
    }

    function getFavorites() {
      return state.items.filter((x) => x.favorite).map(cloneItem);
    }

    function getIncomplete() {
      return state.items.filter(isIncomplete).map(cloneItem);
    }

    function getMeta() {
      return {
        storageKey,
        schemaVersion: SCHEMA_VERSION,
        updatedAt: state.updatedAt,
        count: state.items.length,
        corrupt: state.corrupt,
        corruptError: state.corruptError,
        lastError: state.lastError,
      };
    }

    function readRaw() {
      const store = getStorage();
      if (!store) return null;
      try {
        return store.getItem(storageKey);
      } catch (_) {
        return null;
      }
    }

    return {
      STORAGE_KEY: storageKey,
      SCHEMA_VERSION,
      load,
      add,
      update,
      remove,
      duplicate,
      clearAndReset,
      exportBackup,
      validateImport,
      importBackup,
      getAll,
      getById,
      getBySpecies,
      getWithCompleteIV,
      getWithKnownMoves,
      getFavorites,
      getIncomplete,
      getMeta,
      readRaw,
    };
  }

  return {
    STORAGE_KEY,
    SCHEMA_VERSION,
    createCajaStore,
    validateItem,
    migrateEnvelope,
    hasCompleteIV,
    hasKnownMoves,
    getMissingFields,
    isIncomplete,
    generateInstanceId,
    createEmptyEnvelope,
  };
});
