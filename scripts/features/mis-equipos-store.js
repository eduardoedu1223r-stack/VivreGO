/* Mis Equipos — Almacenamiento independiente versionado (Fase 3).
 * Clave fija: vivrego_equipos_v1 (independiente de BUILD_HASH, INV_PROJECTS y vivrego_caja_v1).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.VivregoMisEquiposStore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_KEY = "vivrego_equipos_v1";
  const SCHEMA_VERSION = 1;
  const MAX_NAME_LEN = 80;
  const MAX_NOTES_LEN = 500;

  function nowIso() {
    return new Date().toISOString();
  }

  function genId() {
    return `eq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function cloneMember(m) {
    const snap = m.snapshot && typeof m.snapshot === "object" ? m.snapshot : {};
    return {
      instanceId: String(m.instanceId || ""),
      role: String(m.role || ""),
      snapshot: {
        speciesId: String(snap.speciesId || ""),
        name: String(snap.name || snap.speciesId || ""),
        nickname: String(snap.nickname || ""),
        cp: snap.cp === null || snap.cp === undefined ? null : Number(snap.cp),
        level: snap.level === null || snap.level === undefined ? null : Number(snap.level),
        iv: snap.iv && typeof snap.iv === "object"
          ? {
              atk: snap.iv.atk === null || snap.iv.atk === undefined ? null : Number(snap.iv.atk),
              def: snap.iv.def === null || snap.iv.def === undefined ? null : Number(snap.iv.def),
              sta: snap.iv.sta === null || snap.iv.sta === undefined ? null : Number(snap.iv.sta),
            }
          : { atk: null, def: null, sta: null },
        moves: snap.moves && typeof snap.moves === "object"
          ? {
              fast: snap.moves.fast || null,
              charged: Array.isArray(snap.moves.charged) ? snap.moves.charged.slice(0, 2) : [],
            }
          : { fast: null, charged: [] },
        secondMoveUnlocked: Boolean(snap.secondMoveUnlocked),
        isShadow: Boolean(snap.isShadow),
        isPurified: Boolean(snap.isPurified),
        isLucky: Boolean(snap.isLucky),
        isBestBuddy: Boolean(snap.isBestBuddy),
        bestBuddyActive: Boolean(snap.bestBuddyActive),
        types: Array.isArray(snap.types) ? snap.types.slice(0, 2) : [],
      },
    };
  }

  function cloneTeam(t) {
    return {
      id: t.id,
      name: t.name,
      notes: t.notes,
      formatSlug: t.formatSlug,
      formatLabel: t.formatLabel,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      engineVersion: t.engineVersion,
      metaId: t.metaId === undefined ? null : t.metaId,
      score: t.score === null || t.score === undefined ? null : Number(t.score),
      archetype: String(t.archetype || "ABC"),
      members: Array.isArray(t.members) ? t.members.map(cloneMember) : [],
    };
  }

  function validateTeam(raw, allowGenId) {
    const errors = [];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { valid: false, errors: ["El equipo guardado no es un objeto válido."], team: null };
    }
    let id = typeof raw.id === "string" ? raw.id.trim() : "";
    if (!id) {
      if (allowGenId) id = genId();
      else errors.push("Falta id de equipo válido.");
    }
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name) errors.push("El equipo debe tener un nombre.");
    if (name.length > MAX_NAME_LEN) errors.push(`El nombre no puede superar ${MAX_NAME_LEN} caracteres.`);

    const notes = typeof raw.notes === "string" ? raw.notes.trim() : "";
    if (notes.length > MAX_NOTES_LEN) errors.push(`Las notas no pueden superar ${MAX_NOTES_LEN} caracteres.`);

    const formatSlug = typeof raw.formatSlug === "string" ? raw.formatSlug.trim() : "";
    if (!formatSlug) errors.push("Falta formatSlug válido.");

    if (!Array.isArray(raw.members) || raw.members.length !== 3) {
      errors.push("El equipo debe contener exactamente 3 integrantes.");
    }
    const members = Array.isArray(raw.members) ? raw.members.map(cloneMember) : [];
    for (const m of members) {
      if (!m.instanceId) errors.push("Cada integrante debe incluir instanceId.");
      if (!m.snapshot.speciesId) errors.push("Cada integrante debe incluir snapshot.speciesId.");
    }

    const metaId =
      raw.metaId === null || raw.metaId === undefined || raw.metaId === ""
        ? null
        : String(raw.metaId).trim();

    if (errors.length) return { valid: false, errors, team: null };
    return {
      valid: true,
      errors: [],
      team: {
        id,
        name,
        notes,
        formatSlug,
        formatLabel: typeof raw.formatLabel === "string" && raw.formatLabel.trim() ? raw.formatLabel.trim() : formatSlug,
        createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : nowIso(),
        updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : nowIso(),
        engineVersion: typeof raw.engineVersion === "string" && raw.engineVersion ? raw.engineVersion : "2.0.0",
        metaId,
        score: raw.score === null || raw.score === undefined ? null : Number(raw.score),
        archetype: typeof raw.archetype === "string" && raw.archetype ? raw.archetype : "ABC",
        members,
      },
    };
  }

  /* Detecta si el meta ha cambiado comparando únicamente identificadores reales
   * (commit_sha / fecha_descarga_utc). Nunca usa BUILD_HASH.
   */
  function detectMetaChange(savedMetaId, currentMetaId) {
    if (!savedMetaId || !currentMetaId) return "unverifiable";
    return String(savedMetaId).trim() === String(currentMetaId).trim() ? "unchanged" : "changed";
  }

  /* Verifica qué integrantes siguen presentes en Mi Caja (solo API pública de VivregoCajaStore). */
  function resolveSnapshotStatus(savedTeam, cajaStore) {
    if (!savedTeam || !Array.isArray(savedTeam.members)) return [];
    const existingIds = new Set(
      cajaStore && typeof cajaStore.getAll === "function"
        ? cajaStore.getAll().map((x) => x.instanceId)
        : []
    );
    return savedTeam.members.map((m) => ({
      instanceId: m.instanceId,
      role: m.role,
      snapshot: m.snapshot,
      existsInCaja: existingIds.has(m.instanceId),
    }));
  }

  function createMisEquiposStore(options) {
    const opts = options || {};
    function getStorage() {
      if (opts.storage) return opts.storage;
      if (typeof localStorage !== "undefined") return localStorage;
      return null;
    }

    let state = {
      schemaVersion: SCHEMA_VERSION,
      updatedAt: null,
      teams: [],
      corrupt: false,
      corruptError: null,
    };

    function load() {
      const store = getStorage();
      if (!store) return { ok: false, error: "localStorage no disponible.", corrupt: false, teams: [] };
      let raw = null;
      try {
        raw = store.getItem(STORAGE_KEY);
      } catch (err) {
        return { ok: false, error: String(err && err.message ? err.message : err), corrupt: false, teams: [] };
      }
      if (raw === null || raw === "") {
        state = { schemaVersion: SCHEMA_VERSION, updatedAt: null, teams: [], corrupt: false, corruptError: null };
        return { ok: true, empty: true, corrupt: false, teams: [] };
      }
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        state = {
          schemaVersion: SCHEMA_VERSION,
          updatedAt: null,
          teams: [],
          corrupt: true,
          corruptError: "Los datos de vivrego_equipos_v1 no son JSON válido.",
        };
        return { ok: false, corrupt: true, error: state.corruptError, teams: [] };
      }
      if (!parsed || typeof parsed !== "object" || parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.teams)) {
        state = {
          schemaVersion: SCHEMA_VERSION,
          updatedAt: null,
          teams: [],
          corrupt: true,
          corruptError: `Estructura o versión incompatible en vivrego_equipos_v1.`,
        };
        return { ok: false, corrupt: true, error: state.corruptError, teams: [] };
      }
      const seen = new Set();
      const loaded = [];
      for (const r of parsed.teams) {
        const res = validateTeam(r, false);
        if (res.valid && !seen.has(res.team.id)) {
          seen.add(res.team.id);
          loaded.push(res.team);
        }
      }
      const isCorrupt = parsed.teams.length > 0 && loaded.length === 0;
      state = {
        schemaVersion: SCHEMA_VERSION,
        updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : nowIso(),
        teams: loaded,
        corrupt: isCorrupt,
        corruptError: isCorrupt ? "Ningún equipo guardado superó la validación de esquema." : null,
      };
      return { ok: !isCorrupt, corrupt: isCorrupt, teams: loaded.map(cloneTeam) };
    }

    function persist() {
      const store = getStorage();
      if (!store) return { ok: false, error: "localStorage no disponible." };
      const env = {
        schemaVersion: SCHEMA_VERSION,
        updatedAt: nowIso(),
        teams: state.teams.map(cloneTeam),
      };
      try {
        store.setItem(STORAGE_KEY, JSON.stringify(env));
        state.updatedAt = env.updatedAt;
        state.corrupt = false;
        state.corruptError = null;
        return { ok: true, updatedAt: env.updatedAt };
      } catch (err) {
        return { ok: false, error: String(err && err.message ? err.message : err) };
      }
    }

    function saveTeam(input) {
      const res = validateTeam(input, true);
      if (!res.valid) return { ok: false, errors: res.errors, team: null };
      if (state.teams.some((t) => t.id === res.team.id)) {
        return { ok: false, errors: [`Ya existe un equipo con id "${res.team.id}".`], team: null };
      }
      state.teams.unshift(res.team);
      const saved = persist();
      if (!saved.ok) {
        state.teams.shift();
        return { ok: false, errors: [saved.error], team: null };
      }
      return { ok: true, team: cloneTeam(res.team) };
    }

    function updateTeam(id, patch) {
      const idx = state.teams.findIndex((t) => t.id === id);
      if (idx === -1) return { ok: false, errors: ["Equipo no encontrado."], team: null };
      const cur = state.teams[idx];
      const merged = Object.assign({}, cloneTeam(cur), {
        name: patch && patch.name !== undefined ? patch.name : cur.name,
        notes: patch && patch.notes !== undefined ? patch.notes : cur.notes,
        updatedAt: nowIso(),
      });
      const res = validateTeam(merged, false);
      if (!res.valid) return { ok: false, errors: res.errors, team: null };
      state.teams[idx] = res.team;
      const saved = persist();
      if (!saved.ok) {
        state.teams[idx] = cur;
        return { ok: false, errors: [saved.error], team: null };
      }
      return { ok: true, team: cloneTeam(res.team) };
    }

    function removeTeam(id) {
      const idx = state.teams.findIndex((t) => t.id === id);
      if (idx === -1) return { ok: false, errors: ["Equipo no encontrado."] };
      const [removed] = state.teams.splice(idx, 1);
      const saved = persist();
      if (!saved.ok) {
        state.teams.splice(idx, 0, removed);
        return { ok: false, errors: [saved.error] };
      }
      return { ok: true, removed: cloneTeam(removed) };
    }

    function clearAndReset() {
      state.teams = [];
      state.corrupt = false;
      state.corruptError = null;
      return persist();
    }

    return {
      STORAGE_KEY,
      SCHEMA_VERSION,
      load,
      saveTeam,
      updateTeam,
      removeTeam,
      clearAndReset,
      getAll: () => state.teams.map(cloneTeam),
      getById: (id) => {
        const f = state.teams.find((t) => t.id === id);
        return f ? cloneTeam(f) : null;
      },
      getMeta: () => ({
        storageKey: STORAGE_KEY,
        schemaVersion: SCHEMA_VERSION,
        updatedAt: state.updatedAt,
        count: state.teams.length,
        corrupt: state.corrupt,
        corruptError: state.corruptError,
      }),
      readRaw: () => {
        const s = getStorage();
        try { return s ? s.getItem(STORAGE_KEY) : null; } catch (_) { return null; }
      },
    };
  }

  return {
    STORAGE_KEY,
    SCHEMA_VERSION,
    createMisEquiposStore,
    validateTeam,
    detectMetaChange,
    resolveSnapshotStatus,
  };
});
