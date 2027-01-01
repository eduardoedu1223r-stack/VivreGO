/* Mi Caja — Interfaz independiente de inventario personal (Fase 1).
 * Depende únicamente de VivregoCajaStore (mi-caja-store.js) y los datos públicos
 * ../data/dex.json y ../data/moves_meta.json. No se incluye en app.<hash>.js.
 */
(function () {
  "use strict";

  const rootEl = document.getElementById("mi-caja-app");
  if (!rootEl) return;

  const StoreLib = window.VivregoCajaStore;
  const CpLib = window.VivregoCajaCp || null;
  if (!StoreLib) {
    rootEl.textContent = "No se pudo inicializar el módulo de almacenamiento de Mi Caja.";
    return;
  }

  const TYPES_ES = {
    normal: "Normal", fire: "Fuego", water: "Agua", electric: "Eléctrico",
    grass: "Planta", ice: "Hielo", fighting: "Lucha", poison: "Veneno",
    ground: "Tierra", flying: "Volador", psychic: "Psíquico", bug: "Bicho",
    rock: "Roca", ghost: "Fantasma", dragon: "Dragón", dark: "Siniestro",
    steel: "Acero", fairy: "Hada",
  };
  const TYPES_COLOR = {
    normal: "#8a8a5e", fire: "#d86b1e", water: "#3f70d6", electric: "#b38b00",
    grass: "#4e9631", ice: "#499da0", fighting: "#b02b24", poison: "#8f348f",
    ground: "#b28d30", flying: "#7c67cc", psychic: "#d93d6d", bug: "#808c16",
    rock: "#937f25", ghost: "#604b85", dragon: "#5c2be0", dark: "#5c483a",
    steel: "#747c94", fairy: "#c96880",
  };

  let dexRows = [];
  let dexById = new Map();
  let movesMeta = {};
  let validSpeciesIds = null;
  let store = null;

  const uiState = {
    search: "",
    type: "",
    favOnly: false,
    incompleteOnly: false,
    sort: "name_asc",
    selectedQuickSpeciesId: "",
    pendingImportText: "",
    pendingImportValidation: null,
  };

  function esc(val) {
    return String(val === null || val === undefined ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function norm(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function getSpeciesInfo(speciesId) {
    const sid = String(speciesId || "").toLowerCase();
    const row = dexById.get(sid);
    if (!row) {
      return {
        speciesId: sid,
        name: sid,
        nameEn: sid,
        types: [],
        fastMoves: [],
        chargedMoves: [],
        legacyMoves: [],
        known: false,
      };
    }
    const movePool = Array.isArray(row[5]) ? row[5] : [[], [], []];
    const baseStats = Array.isArray(row[2]) ? null : (Number.isFinite(Number(row[2])) ? [Number(row[2]), Number(row[3]), Number(row[4])] : null);
    return {
      speciesId: row[0],
      name: row[1] || row[0],
      nameEn: row[7] || row[1] || row[0],
      baseStats,
      types: Array.isArray(row[6]) ? row[6] : [],
      fastMoves: Array.isArray(movePool[0]) ? movePool[0] : [],
      chargedMoves: Array.isArray(movePool[1]) ? movePool[1] : [],
      legacyMoves: Array.isArray(movePool[2]) ? movePool[2] : [],
      known: true,
    };
  }

  function getMoveLabel(moveId) {
    if (!moveId) return "";
    const meta = movesMeta[moveId];
    return meta && meta.n ? meta.n : String(moveId).replace(/_/g, " ");
  }

  function showMessage(text, kind) {
    const el = document.getElementById("mc-msg");
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
      el.className = "mc-msg";
      return;
    }
    el.hidden = false;
    el.className = `mc-msg is-${kind || "ok"}`;
    el.textContent = text;
  }

  function renderShell() {
    const typeOptions = Object.keys(TYPES_ES)
      .sort((a, b) => TYPES_ES[a].localeCompare(TYPES_ES[b], "es"))
      .map((t) => `<option value="${esc(t)}">${esc(TYPES_ES[t])}</option>`)
      .join("");

    rootEl.innerHTML = `
      <div class="mc-page">
        <a href="/" class="back">← Volver al inicio</a>
        <div class="mc-head">
          <div>
            <h1>Mi Caja</h1>
            <p class="sub">Inventario personal guardado localmente en tu navegador para construir y evaluar tus equipos PvP.</p>
          </div>
          <div class="mc-head-actions">
            <a href="/constructor/" class="mc-btn" style="text-decoration:none">Ir al Constructor →</a>
            <button type="button" class="mc-btn" id="mc-btn-export">Exportar JSON</button>
            <button type="button" class="mc-btn" id="mc-btn-import">Importar JSON</button>
            <button type="button" class="mc-btn mc-btn-primary" id="mc-btn-new">+ Añadir Pokémon</button>
          </div>
        </div>

        <div id="mc-msg" class="mc-msg" role="status" aria-live="polite" hidden></div>
        <div id="mc-corrupt-box" class="box" style="border-color:var(--red);margin:0 0 14px" hidden>
          <h3 style="color:var(--red)">Datos guardados dañados o incompatibles</h3>
          <p id="mc-corrupt-detail" class="mu"></p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">
            <button type="button" class="mc-btn mc-btn-sm" id="mc-btn-dl-raw">Descargar respaldo bruto</button>
            <button type="button" class="mc-btn mc-btn-sm mc-btn-danger" id="mc-btn-reset-corrupt">Reiniciar inventario vacío</button>
          </div>
        </div>

        <section class="mc-stats" aria-label="Resumen del inventario">
          <div class="mc-stat"><b id="mc-stat-total">0</b><span>Ejemplares</span></div>
          <div class="mc-stat"><b id="mc-stat-fav">0</b><span>Favoritos</span></div>
          <div class="mc-stat"><b id="mc-stat-inc">0</b><span>Incompletos</span></div>
        </section>

        <section class="box mc-quick" aria-labelledby="mc-quick-title">
          <h2 id="mc-quick-title">Registro rápido</h2>
          <form id="mc-quick-form" class="mc-quick-grid" novalidate>
            <div class="mc-field mc-ac-wrap">
              <label for="mc-q-species">Especie (nombre o ID)</label>
              <input type="text" id="mc-q-species" placeholder="Ej. Azumarill, Clodsire…" autocomplete="off" role="combobox" aria-autocomplete="list" aria-controls="mc-q-ac" aria-expanded="false">
              <div id="mc-q-ac" class="mc-ac-list" role="listbox" hidden></div>
            </div>
            <div class="mc-field">
              <label for="mc-q-nick">Apodo (opcional)</label>
              <input type="text" id="mc-q-nick" maxlength="60" placeholder="Ej. Súper #1">
            </div>
            <div class="mc-field">
              <label for="mc-q-cp">PC (opcional)</label>
              <input type="number" id="mc-q-cp" min="10" max="10000" step="1" inputmode="numeric" placeholder="Ej. 1499">
            </div>
            <button type="submit" class="mc-btn mc-btn-primary">Añadir</button>
          </form>
        </section>

        <section class="mc-toolbar" aria-label="Buscar y filtrar inventario">
          <input type="search" id="mc-search" placeholder="Buscar por nombre o apodo…" aria-label="Buscar en Mi Caja">
          <select id="mc-filter-type" aria-label="Filtrar por tipo">
            <option value="">Todos los tipos</option>
            ${typeOptions}
          </select>
          <select id="mc-sort" aria-label="Ordenar inventario">
            <option value="name_asc">Nombre (A–Z)</option>
            <option value="name_desc">Nombre (Z–A)</option>
            <option value="cp_desc">PC (mayor a menor)</option>
            <option value="cp_asc">PC (menor a mayor)</option>
          </select>
          <div class="mc-filter-pills">
            <button type="button" class="flt-btn" id="mc-filter-fav" aria-pressed="false">★ Favoritos</button>
            <button type="button" class="flt-btn" id="mc-filter-inc" aria-pressed="false">Incompletos</button>
          </div>
        </section>

        <div id="mc-list" class="mc-grid" aria-live="polite"></div>
        <div id="mc-empty" class="mc-empty" hidden>
          <h3 id="mc-empty-title">Tu caja está vacía</h3>
          <p id="mc-empty-desc">Añade tus primeros Pokémon con el registro rápido de arriba o con el formulario completo.</p>
          <button type="button" class="mc-btn mc-btn-primary" id="mc-empty-add">+ Añadir primer Pokémon</button>
        </div>

        <p class="mc-source-note">Nota: Todos los campos mostrados (PC, nivel, IV y movimientos) son introducidos por ti; Mi Caja no inventa ni sobrescribe valores desconocidos. Los datos se almacenan solo en este dispositivo.</p>
      </div>

      <dialog id="mc-edit-dialog" class="mc-dialog" aria-labelledby="mc-edit-title">
        <form id="mc-edit-form" class="mc-dialog-body" novalidate>
          <div class="mc-dialog-head">
            <h2 id="mc-edit-title">Añadir Pokémon</h2>
            <button type="button" class="mc-close" data-mc-close="mc-edit-dialog" aria-label="Cerrar">×</button>
          </div>
          <div id="mc-edit-err" class="mc-msg is-err" hidden></div>
          <div id="mc-edit-info" class="mc-msg is-warn" hidden></div>
          <div id="mc-cp-check" class="mc-cp-check" hidden></div>
          <div id="mc-level-detect" class="mc-level-detect" hidden></div>
          <input type="hidden" id="mc-f-id">
          <div class="mc-form-grid">
            <div class="mc-field mc-span-2 mc-ac-wrap">
              <label for="mc-f-species">Especie (obligatoria)</label>
              <input type="text" id="mc-f-species" placeholder="Busca un Pokémon de VivreGO…" autocomplete="off" role="combobox" aria-autocomplete="list" aria-controls="mc-f-ac" aria-expanded="false">
              <input type="hidden" id="mc-f-species-id">
              <div id="mc-f-ac" class="mc-ac-list" role="listbox" hidden></div>
            </div>
            <div class="mc-field mc-span-2">
              <label for="mc-f-nick">Apodo (opcional)</label>
              <input type="text" id="mc-f-nick" maxlength="60" placeholder="Ej. Lead Copa Color">
            </div>
            <div class="mc-field">
              <label for="mc-f-cp">PC actuales (opcional)</label>
              <input type="number" id="mc-f-cp" min="10" max="10000" step="1" inputmode="numeric" placeholder="Sin definir">
            </div>
            <div class="mc-field">
              <label for="mc-f-level">Nivel actual (1–51, pasos 0,5)</label>
              <div class="mc-level-row">
                <input type="number" id="mc-f-level" min="1" max="51" step="0.5" inputmode="decimal" placeholder="Sin definir">
                <button type="button" class="mc-btn mc-btn-sm" id="mc-btn-detect-lvl">Detectar nivel</button>
              </div>
            </div>
            <div class="mc-field mc-span-2">
              <label>IV (0–15, deja vacío si no los conoces)</label>
              <div class="mc-iv-row">
                <input type="number" id="mc-f-iv-atk" min="0" max="15" step="1" inputmode="numeric" placeholder="Ataque" aria-label="IV de Ataque">
                <input type="number" id="mc-f-iv-def" min="0" max="15" step="1" inputmode="numeric" placeholder="Defensa" aria-label="IV de Defensa">
                <input type="number" id="mc-f-iv-sta" min="0" max="15" step="1" inputmode="numeric" placeholder="PS" aria-label="IV de PS">
              </div>
            </div>
            <div class="mc-field mc-span-2">
              <label for="mc-f-fast">Ataque rápido actual</label>
              <select id="mc-f-fast"><option value="">Sin especificar</option></select>
            </div>
            <div class="mc-field">
              <label for="mc-f-c1">Ataque cargado 1</label>
              <select id="mc-f-c1"><option value="">Sin especificar</option></select>
            </div>
            <div class="mc-field">
              <label for="mc-f-c2">Ataque cargado 2</label>
              <select id="mc-f-c2"><option value="">Sin especificar</option></select>
            </div>
            <div class="mc-span-2 mc-checks" role="group" aria-label="Atributos del ejemplar">
              <label><input type="checkbox" id="mc-f-second"> Segundo ataque desbloqueado</label>
              <label><input type="checkbox" id="mc-f-shadow"> Oscuro</label>
              <label><input type="checkbox" id="mc-f-purified"> Purificado</label>
              <label><input type="checkbox" id="mc-f-lucky"> Con suerte</label>
              <label><input type="checkbox" id="mc-f-bb"> Mejor Compañero</label>
              <label><input type="checkbox" id="mc-f-fav"> Favorito</label>
            </div>
            <div class="mc-field mc-span-2">
              <label for="mc-f-notes">Notas personales (opcional)</label>
              <textarea id="mc-f-notes" maxlength="500" placeholder="Ej. Falta MT élite, subir a nivel 45,5…"></textarea>
            </div>
          </div>
          <div class="mc-dialog-foot">
            <button type="button" class="mc-btn" data-mc-close="mc-edit-dialog">Cancelar</button>
            <button type="submit" class="mc-btn mc-btn-primary">Guardar ejemplar</button>
          </div>
        </form>
      </dialog>

      <dialog id="mc-import-dialog" class="mc-dialog" aria-labelledby="mc-import-title">
        <div class="mc-dialog-body">
          <div class="mc-dialog-head">
            <h2 id="mc-import-title">Importar copia de seguridad JSON</h2>
            <button type="button" class="mc-close" data-mc-close="mc-import-dialog" aria-label="Cerrar">×</button>
          </div>
          <div class="mc-field">
            <label for="mc-imp-file">Seleccionar archivo .json</label>
            <input type="file" id="mc-imp-file" accept="application/json,.json">
          </div>
          <div class="mc-field">
            <label for="mc-imp-text">O pegar el contenido JSON</label>
            <textarea id="mc-imp-text" style="min-height:110px" placeholder='{"schemaVersion":1,"items":[...]}'></textarea>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="mc-btn" id="mc-imp-validate">Validar archivo</button>
          </div>
          <div id="mc-imp-preview" class="mc-imp-preview" hidden></div>
          <div class="mc-dialog-foot">
            <button type="button" class="mc-btn" data-mc-close="mc-import-dialog">Cancelar</button>
            <button type="button" class="mc-btn" id="mc-imp-merge" disabled>Combinar (añadir nuevos)</button>
            <button type="button" class="mc-btn mc-btn-danger" id="mc-imp-replace" disabled>Reemplazar todo</button>
          </div>
        </div>
      </dialog>
    `;
  }

  function findSpeciesMatches(query, limit) {
    const q = norm(query);
    if (!q) return dexRows.slice(0, limit || 12);
    const exact = [];
    const starts = [];
    const contains = [];
    for (const row of dexRows) {
      const sid = norm(row[0]);
      const es = norm(row[1]);
      const en = norm(row[7] || "");
      if (sid === q || es === q || en === q) {
        exact.push(row);
      } else if (es.startsWith(q) || sid.startsWith(q) || en.startsWith(q)) {
        starts.push(row);
      } else if (es.includes(q) || sid.includes(q) || en.includes(q)) {
        contains.push(row);
      }
      if (exact.length + starts.length + contains.length >= (limit || 12) * 3) continue;
    }
    return exact.concat(starts, contains).slice(0, limit || 12);
  }

  function bindAutocomplete(inputEl, listEl, onSelect) {
    function hide() {
      listEl.hidden = true;
      inputEl.setAttribute("aria-expanded", "false");
    }
    function render(query) {
      const matches = findSpeciesMatches(query, 12);
      if (!matches.length) {
        listEl.innerHTML = `<div class="mc-ac-sub" style="padding:8px 10px">Sin coincidencias</div>`;
        listEl.hidden = false;
        inputEl.setAttribute("aria-expanded", "true");
        return;
      }
      listEl.innerHTML = matches
        .map((row) => {
          const types = (row[6] || []).map((t) => TYPES_ES[t] || t).join(" / ");
          return `<button type="button" class="mc-ac-item" role="option" data-sid="${esc(row[0])}"><span>${esc(row[1])}</span><span class="mc-ac-sub">${esc(types)} · ${esc(row[0])}</span></button>`;
        })
        .join("");
      listEl.hidden = false;
      inputEl.setAttribute("aria-expanded", "true");
    }
    inputEl.addEventListener("input", () => {
      onSelect("", null);
      render(inputEl.value);
    });
    inputEl.addEventListener("focus", () => {
      if (inputEl.value.trim()) render(inputEl.value);
    });
    listEl.addEventListener("mousedown", (e) => {
      const btn = e.target.closest(".mc-ac-item");
      if (!btn) return;
      e.preventDefault();
      const sid = btn.getAttribute("data-sid");
      const info = getSpeciesInfo(sid);
      inputEl.value = info.name;
      onSelect(sid, info);
      hide();
    });
    inputEl.addEventListener("blur", () => {
      setTimeout(hide, 120);
    });
    inputEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape") hide();
    });
  }

  function populateMoveSelects(speciesId, selectedFast, selectedCharged) {
    const fastSel = document.getElementById("mc-f-fast");
    const c1Sel = document.getElementById("mc-f-c1");
    const c2Sel = document.getElementById("mc-f-c2");
    if (!fastSel || !c1Sel || !c2Sel) return;

    const info = getSpeciesInfo(speciesId);
    const fastIds = info.fastMoves.slice();
    if (selectedFast && !fastIds.includes(selectedFast)) fastIds.unshift(selectedFast);
    const chargedSet = new Set(info.chargedMoves);
    for (const m of info.legacyMoves) {
      if (!info.fastMoves.includes(m)) chargedSet.add(m);
    }
    const chargedIds = Array.from(chargedSet);
    for (const cm of selectedCharged || []) {
      if (cm && !chargedIds.includes(cm)) chargedIds.unshift(cm);
    }

    const legacySet = new Set(info.legacyMoves);
    const optHtml = (mid) => {
      const star = legacySet.has(mid) ? " *" : "";
      return `<option value="${esc(mid)}">${esc(getMoveLabel(mid) + star)}</option>`;
    };

    fastSel.innerHTML = `<option value="">Sin especificar</option>` + fastIds.map(optHtml).join("");
    c1Sel.innerHTML = `<option value="">Sin especificar</option>` + chargedIds.map(optHtml).join("");
    c2Sel.innerHTML = `<option value="">Sin especificar</option>` + chargedIds.map(optHtml).join("");

    fastSel.value = selectedFast || "";
    c1Sel.value = (selectedCharged && selectedCharged[0]) || "";
    c2Sel.value = (selectedCharged && selectedCharged[1]) || "";
  }

  function updateDialogCpConcordance() {
    const box = document.getElementById("mc-cp-check");
    if (!box || !CpLib) return;
    const sid = resolveSpeciesIdFromText(
      document.getElementById("mc-f-species").value,
      document.getElementById("mc-f-species-id").value
    );
    const info = sid ? getSpeciesInfo(sid) : null;
    if (!info || !info.known || !info.baseStats) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    const aRaw = document.getElementById("mc-f-iv-atk").value;
    const dRaw = document.getElementById("mc-f-iv-def").value;
    const sRaw = document.getElementById("mc-f-iv-sta").value;
    const lvRaw = document.getElementById("mc-f-level").value;
    const cpRaw = document.getElementById("mc-f-cp").value;
    const iv = {
      atk: aRaw === "" ? null : Number(aRaw),
      def: dRaw === "" ? null : Number(dRaw),
      sta: sRaw === "" ? null : Number(sRaw),
    };
    const res = CpLib.checkCpConcordance(info.baseStats, iv, lvRaw === "" ? null : Number(lvRaw), cpRaw === "" ? null : Number(cpRaw), 1);
    if (res.status === "mismatch") {
      box.hidden = false;
      box.innerHTML = `<span>Aviso: con estos IV y nivel base (${esc(lvRaw)}), el PC calculado es <strong>${esc(res.expectedCp)} PC</strong> (introducido: ${esc(cpRaw)} PC).</span> <button type="button" class="mc-btn mc-btn-sm" id="mc-apply-calc-cp" data-cp="${esc(res.expectedCp)}">Corregir PC a ${esc(res.expectedCp)}</button>`;
    } else if (res.status === "missing_cp") {
      box.hidden = false;
      box.innerHTML = `<span>PC calculado para estos IV y nivel base: <strong>${esc(res.expectedCp)} PC</strong>.</span> <button type="button" class="mc-btn mc-btn-sm" id="mc-apply-calc-cp" data-cp="${esc(res.expectedCp)}">Usar ${esc(res.expectedCp)} PC</button>`;
    } else {
      box.hidden = true;
      box.innerHTML = "";
    }
  }

  function updateDialogLevelInference() {
    const box = document.getElementById("mc-level-detect");
    if (!box || !CpLib || typeof CpLib.inferLevelsFromCp !== "function") return;
    box.className = "mc-level-detect";
    box.innerHTML = "";

    const lvEl = document.getElementById("mc-f-level");
    // Regla esencial: si el campo nivel ya tiene contenido, NO inferir ni sobrescribir.
    if (!lvEl || String(lvEl.value).trim() !== "") {
      box.hidden = true;
      return;
    }

    const sid = resolveSpeciesIdFromText(
      document.getElementById("mc-f-species").value,
      document.getElementById("mc-f-species-id").value
    );
    const info = sid ? getSpeciesInfo(sid) : null;
    if (!info || !info.known || !info.baseStats) {
      box.hidden = true;
      return;
    }

    const aRaw = document.getElementById("mc-f-iv-atk").value.trim();
    const dRaw = document.getElementById("mc-f-iv-def").value.trim();
    const sRaw = document.getElementById("mc-f-iv-sta").value.trim();
    const cpRaw = document.getElementById("mc-f-cp").value.trim();
    if (aRaw === "" || dRaw === "" || sRaw === "" || cpRaw === "") {
      box.hidden = true;
      return;
    }

    const ivs = { atk: Number(aRaw), def: Number(dRaw), sta: Number(sRaw) };
    const targetCp = Number(cpRaw);
    const res = CpLib.inferLevelsFromCp(info.baseStats, ivs, targetCp);
    const bbChecked = Boolean(document.getElementById("mc-f-bb") && document.getElementById("mc-f-bb").checked);
    const bbNote = bbChecked ? " (cálculo sobre PC base, sin bonus +1 de Mejor Compañero)" : "";

    if (!res.ok) {
      box.hidden = false;
      box.classList.add("is-err");
      box.textContent = res.error || "Datos inválidos para detectar el nivel.";
      return;
    }

    if (res.exactMatches.length === 1) {
      const m = res.exactMatches[0];
      lvEl.value = String(m.level);
      box.hidden = false;
      box.classList.add("is-ok");
      box.textContent = `Nivel detectado: ${m.level} · Verifica en el juego${bbNote}.`;
      updateDialogCpConcordance();
      return;
    }

    if (res.exactMatches.length >= 2) {
      box.hidden = false;
      box.classList.add("is-warn");
      const msg = document.createElement("span");
      msg.textContent = `Múltiples niveles coinciden con ${targetCp} PC${bbNote}. Elige uno:`;
      box.appendChild(msg);
      for (const m of res.exactMatches) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mc-btn mc-btn-sm";
        btn.setAttribute("data-pick-lvl", String(m.level));
        btn.textContent = `Nv. ${m.level}`;
        box.appendChild(btn);
      }
      return;
    }

    if (res.nearMatches.length > 0) {
      box.hidden = false;
      box.classList.add("is-warn");
      const msg = document.createElement("span");
      msg.textContent = `Sin coincidencia exacta para ${targetCp} PC${bbNote}. Opciones cercanas (±1 PC):`;
      box.appendChild(msg);
      for (const m of res.nearMatches) {
        const diffTxt = m.diff > 0 ? `+${m.diff}` : String(m.diff);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mc-btn mc-btn-sm";
        btn.setAttribute("data-pick-lvl", String(m.level));
        btn.textContent = `Usar Nv. ${m.level} (${m.cp} PC, dif. ${diffTxt})`;
        box.appendChild(btn);
      }
      return;
    }

    box.hidden = false;
    box.classList.add("is-err");
    box.textContent = `Ningún nivel válido (1–51) produce ${targetCp} PC con estos IV${bbNote}.`;
  }

  function openEditDialog(item, prefillNote) {
    const dlg = document.getElementById("mc-edit-dialog");
    const title = document.getElementById("mc-edit-title");
    const errEl = document.getElementById("mc-edit-err");
    const infoEl = document.getElementById("mc-edit-info");
    if (!dlg) return;

    errEl.hidden = true;
    errEl.textContent = "";
    if (infoEl) {
      infoEl.hidden = !prefillNote;
      infoEl.textContent = prefillNote || "";
    }

    const isEdit = Boolean(item && item.instanceId);
    const hasSeed = Boolean(item);
    title.textContent = isEdit ? "Editar ejemplar" : "Añadir Pokémon";
    document.getElementById("mc-f-id").value = isEdit ? item.instanceId : "";
    const info = hasSeed ? getSpeciesInfo(item.speciesId) : null;
    document.getElementById("mc-f-species").value = info ? info.name : "";
    document.getElementById("mc-f-species-id").value = hasSeed ? item.speciesId : "";
    document.getElementById("mc-f-nick").value = hasSeed && item.nickname ? item.nickname : "";
    document.getElementById("mc-f-cp").value = hasSeed && item.cp !== null && item.cp !== undefined ? String(item.cp) : "";
    document.getElementById("mc-f-level").value = hasSeed && item.level !== null && item.level !== undefined ? String(item.level) : "";
    document.getElementById("mc-f-iv-atk").value = hasSeed && item.iv && item.iv.atk !== null && item.iv.atk !== undefined ? String(item.iv.atk) : "";
    document.getElementById("mc-f-iv-def").value = hasSeed && item.iv && item.iv.def !== null && item.iv.def !== undefined ? String(item.iv.def) : "";
    document.getElementById("mc-f-iv-sta").value = hasSeed && item.iv && item.iv.sta !== null && item.iv.sta !== undefined ? String(item.iv.sta) : "";
    populateMoveSelects(
      hasSeed ? item.speciesId : "",
      hasSeed && item.moves ? item.moves.fast : "",
      hasSeed && item.moves && Array.isArray(item.moves.charged) ? item.moves.charged : []
    );
    document.getElementById("mc-f-second").checked = hasSeed ? Boolean(item.secondMoveUnlocked) : false;
    document.getElementById("mc-f-shadow").checked = hasSeed ? Boolean(item.isShadow) : false;
    document.getElementById("mc-f-purified").checked = hasSeed ? Boolean(item.isPurified) : false;
    document.getElementById("mc-f-lucky").checked = hasSeed ? Boolean(item.isLucky) : false;
    document.getElementById("mc-f-bb").checked = hasSeed ? Boolean(item.isBestBuddy) : false;
    document.getElementById("mc-f-fav").checked = hasSeed ? Boolean(item.favorite) : false;
    document.getElementById("mc-f-notes").value = hasSeed && item.notes ? item.notes : "";
    updateDialogCpConcordance();
    updateDialogLevelInference();

    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  }

  function closeDialog(id) {
    const dlg = document.getElementById(id);
    if (!dlg) return;
    if (typeof dlg.close === "function" && dlg.open) dlg.close();
    else dlg.removeAttribute("open");
  }

  function formatIv(iv) {
    if (!iv) return "—";
    const fmt = (v) => (v === null || v === undefined ? "?" : String(v));
    if (iv.atk === null && iv.def === null && iv.sta === null) return "Sin definir";
    return `${fmt(iv.atk)} / ${fmt(iv.def)} / ${fmt(iv.sta)}`;
  }

  function getFilteredItems() {
    const q = norm(uiState.search);
    const items = store.getAll().filter((item) => {
      const info = getSpeciesInfo(item.speciesId);
      if (uiState.favOnly && !item.favorite) return false;
      if (uiState.incompleteOnly && !StoreLib.isIncomplete(item)) return false;
      if (uiState.type && !info.types.includes(uiState.type)) return false;
      if (q) {
        const hay = `${norm(info.name)} ${norm(info.nameEn)} ${norm(item.speciesId)} ${norm(item.nickname)}`;
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    items.sort((a, b) => {
      const infoA = getSpeciesInfo(a.speciesId);
      const infoB = getSpeciesInfo(b.speciesId);
      if (uiState.sort === "name_desc") return infoB.name.localeCompare(infoA.name, "es");
      if (uiState.sort === "cp_desc") {
        const ca = a.cp === null ? -1 : a.cp;
        const cb = b.cp === null ? -1 : b.cp;
        return cb !== ca ? cb - ca : infoA.name.localeCompare(infoB.name, "es");
      }
      if (uiState.sort === "cp_asc") {
        const ca = a.cp === null ? Number.MAX_SAFE_INTEGER : a.cp;
        const cb = b.cp === null ? Number.MAX_SAFE_INTEGER : b.cp;
        return ca !== cb ? ca - cb : infoA.name.localeCompare(infoB.name, "es");
      }
      return infoA.name.localeCompare(infoB.name, "es");
    });
    return items;
  }

  function renderList() {
    const all = store.getAll();
    const meta = store.getMeta();
    const corruptBox = document.getElementById("mc-corrupt-box");
    const corruptDetail = document.getElementById("mc-corrupt-detail");
    if (corruptBox) {
      corruptBox.hidden = !meta.corrupt;
      if (meta.corrupt && corruptDetail) {
        corruptDetail.textContent = meta.corruptError || "Se detectó un formato no válido en localStorage.";
      }
    }

    document.getElementById("mc-stat-total").textContent = String(all.length);
    document.getElementById("mc-stat-fav").textContent = String(store.getFavorites().length);
    document.getElementById("mc-stat-inc").textContent = String(store.getIncomplete().length);

    const listEl = document.getElementById("mc-list");
    const emptyEl = document.getElementById("mc-empty");
    const emptyTitle = document.getElementById("mc-empty-title");
    const emptyDesc = document.getElementById("mc-empty-desc");
    const emptyBtn = document.getElementById("mc-empty-add");

    const filtered = getFilteredItems();
    if (!filtered.length) {
      listEl.innerHTML = "";
      emptyEl.hidden = false;
      if (all.length === 0) {
        emptyTitle.textContent = "Tu caja está vacía";
        emptyDesc.textContent = "Añade tus primeros Pokémon con el registro rápido de arriba o con el formulario completo.";
        emptyBtn.hidden = false;
      } else {
        emptyTitle.textContent = "Sin resultados";
        emptyDesc.textContent = "Ningún ejemplar coincide con la búsqueda o filtros activos.";
        emptyBtn.hidden = true;
      }
      return;
    }

    emptyEl.hidden = true;
    listEl.innerHTML = filtered
      .map((item) => {
        const info = getSpeciesInfo(item.speciesId);
        const missing = StoreLib.getMissingFields(item);
        const typeChips = info.types
          .map((t) => `<span class="mc-type" style="background:${TYPES_COLOR[t] || "#64748b"}">${esc(TYPES_ES[t] || t)}</span>`)
          .join("");
        const badges = [];
        if (item.favorite) badges.push(`<span class="mc-badge is-fav">★ Favorito</span>`);
        if (item.isShadow) badges.push(`<span class="mc-badge is-shadow">Oscuro</span>`);
        if (item.isPurified) badges.push(`<span class="mc-badge is-purified">Purificado</span>`);
        if (item.isLucky) badges.push(`<span class="mc-badge is-lucky">Con suerte</span>`);
        if (item.isBestBuddy) badges.push(`<span class="mc-badge is-bb">Mejor Compañero</span>`);
        if (item.secondMoveUnlocked) badges.push(`<span class="mc-badge">2.º ataque</span>`);
        if (missing.length) badges.push(`<span class="mc-badge is-inc">Incompleto</span>`);

        const legacySet = new Set(info.legacyMoves);
        const fmtMoveWithLegacy = (mid) => {
          const lbl = getMoveLabel(mid);
          return legacySet.has(mid)
            ? `${esc(lbl)} <span class="mc-badge is-legacy">Legacy / MT élite</span>`
            : esc(lbl);
        };
        const fastHtml = item.moves.fast ? fmtMoveWithLegacy(item.moves.fast) : "—";
        const chargedHtml = item.moves.charged.length
          ? item.moves.charged.map(fmtMoveWithLegacy).join(" / ")
          : "—";

        const cpCheck = CpLib && info.baseStats
          ? CpLib.checkCpConcordance(info.baseStats, item.iv, item.level, item.cp, 1)
          : { status: "insufficient" };
        const cpAlertHtml = cpCheck.status === "mismatch"
          ? `<div class="mc-cp-warn">PC no coincide con IV y nivel base (esperado: <strong>${esc(cpCheck.expectedCp)} PC</strong>). <button type="button" class="mc-btn mc-btn-sm" data-action="fix-cp" data-id="${esc(item.instanceId)}" data-cp="${esc(cpCheck.expectedCp)}">Corregir PC</button></div>`
          : cpCheck.status === "missing_cp"
          ? `<div class="mc-cp-warn">PC sin introducir (calculado por IV/nivel base: <strong>${esc(cpCheck.expectedCp)} PC</strong>). <button type="button" class="mc-btn mc-btn-sm" data-action="fix-cp" data-id="${esc(item.instanceId)}" data-cp="${esc(cpCheck.expectedCp)}">Usar ${esc(cpCheck.expectedCp)} PC</button></div>`
          : "";

        return `
          <article class="mc-card${item.favorite ? " is-fav" : ""}" data-id="${esc(item.instanceId)}">
            <div class="mc-card-top">
              <div class="mc-card-title">
                <h3>${esc(info.name)}</h3>
                ${item.nickname ? `<div class="mc-nick">Apodo: ${esc(item.nickname)}</div>` : ""}
              </div>
              <div class="mc-cp">
                <strong>${item.cp !== null ? esc(item.cp) + " PC" : "PC —"}</strong>
                <span>${item.level !== null ? "Nv. " + esc(item.level) : "Nv. —"}</span>
              </div>
            </div>
            <div class="mc-chips">${typeChips}${badges.join("")}</div>
            <div class="mc-data-rows">
              <div><span class="mc-data-lbl">IV (Atq/Def/PS)</span><span class="mc-data-val">${esc(formatIv(item.iv))}</span></div>
              <div class="mc-moves"><span class="mc-data-lbl">Movimientos</span><span class="mc-data-val">${fastHtml} · ${chargedHtml}</span></div>
            </div>
            ${cpAlertHtml}
            ${item.notes ? `<p class="mc-notes">${esc(item.notes)}</p>` : ""}
            ${missing.length ? `<div class="mc-missing">Falta: ${esc(missing.join(", "))}</div>` : ""}
            <div class="mc-card-actions">
              <button type="button" class="mc-btn mc-btn-sm" data-action="edit" data-id="${esc(item.instanceId)}">Editar</button>
              <button type="button" class="mc-btn mc-btn-sm" data-action="dup" data-id="${esc(item.instanceId)}">Duplicar</button>
              <button type="button" class="mc-btn mc-btn-sm" data-action="fav" data-id="${esc(item.instanceId)}">${item.favorite ? "Quitar ★" : "★ Favorito"}</button>
              <button type="button" class="mc-btn mc-btn-sm mc-btn-danger" data-action="del" data-id="${esc(item.instanceId)}">Eliminar</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function resolveSpeciesIdFromText(text, explicitId) {
    if (explicitId && dexById.has(explicitId.toLowerCase())) return explicitId.toLowerCase();
    const q = norm(text);
    if (!q) return "";
    if (dexById.has(q)) return q;
    for (const row of dexRows) {
      if (norm(row[1]) === q || norm(row[7] || "") === q) return row[0];
    }
    return "";
  }

  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderImportValidation(text) {
    const preview = document.getElementById("mc-imp-preview");
    const mergeBtn = document.getElementById("mc-imp-merge");
    const replaceBtn = document.getElementById("mc-imp-replace");
    uiState.pendingImportText = text;
    const res = store.validateImport(text);
    uiState.pendingImportValidation = res;

    preview.hidden = false;
    if (!res.ok) {
      mergeBtn.disabled = true;
      replaceBtn.disabled = true;
      preview.innerHTML = `<strong style="color:var(--red)">Validación fallida (${res.errors.length} error/es)</strong><ul>${res.errors
        .slice(0, 10)
        .map((e) => `<li>${esc(e)}</li>`)
        .join("")}</ul>`;
      return;
    }

    const dupExisting = res.duplicatesWithExisting.length;
    mergeBtn.disabled = false;
    replaceBtn.disabled = false;
    mergeBtn.textContent = dupExisting > 0
      ? `Combinar (omitir ${dupExisting} duplicado/s)`
      : "Combinar (añadir nuevos)";
    preview.innerHTML = `
      <strong style="color:var(--green)">Archivo válido · Esquema v${esc(res.schemaVersion)}</strong>
      <div>Ejemplares en archivo: <b>${esc(res.items.length)}</b> · Duplicados con tu caja actual: <b>${esc(dupExisting)}</b></div>
      <div class="mu">El inventario actual no se modificará hasta que pulses Combinar o Reemplazar todo.</div>
    `;
  }

  function bindEvents() {
    const qSpecies = document.getElementById("mc-q-species");
    const qAc = document.getElementById("mc-q-ac");
    bindAutocomplete(qSpecies, qAc, (sid) => {
      uiState.selectedQuickSpeciesId = sid;
    });

    const fSpecies = document.getElementById("mc-f-species");
    const fSpeciesId = document.getElementById("mc-f-species-id");
    const fAc = document.getElementById("mc-f-ac");
    bindAutocomplete(fSpecies, fAc, (sid) => {
      fSpeciesId.value = sid;
      if (sid) populateMoveSelects(sid, "", []);
      updateDialogCpConcordance();
      updateDialogLevelInference();
    });

    document.getElementById("mc-quick-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const sid = resolveSpeciesIdFromText(qSpecies.value, uiState.selectedQuickSpeciesId);
      if (!sid) {
        showMessage("Selecciona una especie válida de la lista de VivreGO.", "err");
        qSpecies.focus();
        return;
      }
      const nick = document.getElementById("mc-q-nick").value;
      const cpRaw = document.getElementById("mc-q-cp").value;
      const res = store.add({
        speciesId: sid,
        nickname: nick,
        cp: cpRaw === "" ? null : Number(cpRaw),
        level: null,
        iv: { atk: null, def: null, sta: null },
        moves: { fast: null, charged: [] },
        secondMoveUnlocked: false,
        isShadow: false,
        isPurified: false,
        isLucky: false,
        isBestBuddy: false,
        favorite: false,
        notes: "",
      });
      if (!res.ok) {
        showMessage(res.errors.join(" "), "err");
        return;
      }
      const info = getSpeciesInfo(sid);
      qSpecies.value = "";
      uiState.selectedQuickSpeciesId = "";
      document.getElementById("mc-q-nick").value = "";
      document.getElementById("mc-q-cp").value = "";
      showMessage(`Añadido ${info.name} a Mi Caja.`, "ok");
      renderList();
    });

    document.getElementById("mc-btn-new").addEventListener("click", () => openEditDialog(null));
    document.getElementById("mc-empty-add").addEventListener("click", () => openEditDialog(null));

    document.getElementById("mc-edit-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const errEl = document.getElementById("mc-edit-err");
      const id = document.getElementById("mc-f-id").value;
      const sid = resolveSpeciesIdFromText(fSpecies.value, fSpeciesId.value);
      if (!sid) {
        errEl.textContent = "Selecciona una especie válida de VivreGO.";
        errEl.hidden = false;
        return;
      }
      const c1 = document.getElementById("mc-f-c1").value;
      const c2 = document.getElementById("mc-f-c2").value;
      const charged = [];
      if (c1) charged.push(c1);
      if (c2 && c2 !== c1) charged.push(c2);

      const cpVal = document.getElementById("mc-f-cp").value;
      const lvVal = document.getElementById("mc-f-level").value;
      const ivA = document.getElementById("mc-f-iv-atk").value;
      const ivD = document.getElementById("mc-f-iv-def").value;
      const ivS = document.getElementById("mc-f-iv-sta").value;

      const payload = {
        speciesId: sid,
        nickname: document.getElementById("mc-f-nick").value,
        cp: cpVal === "" ? null : Number(cpVal),
        level: lvVal === "" ? null : Number(lvVal),
        iv: {
          atk: ivA === "" ? null : Number(ivA),
          def: ivD === "" ? null : Number(ivD),
          sta: ivS === "" ? null : Number(ivS),
        },
        moves: {
          fast: document.getElementById("mc-f-fast").value || null,
          charged,
        },
        secondMoveUnlocked: document.getElementById("mc-f-second").checked,
        isShadow: document.getElementById("mc-f-shadow").checked,
        isPurified: document.getElementById("mc-f-purified").checked,
        isLucky: document.getElementById("mc-f-lucky").checked,
        isBestBuddy: document.getElementById("mc-f-bb").checked,
        favorite: document.getElementById("mc-f-fav").checked,
        notes: document.getElementById("mc-f-notes").value,
      };

      const res = id ? store.update(id, payload) : store.add(payload);
      if (!res.ok) {
        errEl.textContent = res.errors.join(" ");
        errEl.hidden = false;
        return;
      }
      closeDialog("mc-edit-dialog");
      showMessage(id ? "Ejemplar actualizado correctamente." : "Ejemplar añadido a Mi Caja.", "ok");
      renderList();
    });

    document.getElementById("mc-search").addEventListener("input", (e) => {
      uiState.search = e.target.value;
      renderList();
    });
    document.getElementById("mc-filter-type").addEventListener("change", (e) => {
      uiState.type = e.target.value;
      renderList();
    });
    document.getElementById("mc-sort").addEventListener("change", (e) => {
      uiState.sort = e.target.value;
      renderList();
    });
    document.getElementById("mc-filter-fav").addEventListener("click", (e) => {
      uiState.favOnly = !uiState.favOnly;
      e.currentTarget.setAttribute("aria-pressed", uiState.favOnly ? "true" : "false");
      renderList();
    });
    document.getElementById("mc-filter-inc").addEventListener("click", (e) => {
      uiState.incompleteOnly = !uiState.incompleteOnly;
      e.currentTarget.setAttribute("aria-pressed", uiState.incompleteOnly ? "true" : "false");
      renderList();
    });

    document.getElementById("mc-list").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");
      const id = btn.getAttribute("data-id");
      const item = store.getById(id);
      if (!item) return;
      const info = getSpeciesInfo(item.speciesId);

      if (action === "edit") {
        openEditDialog(item);
      } else if (action === "fix-cp") {
        const expectedCp = Number(btn.getAttribute("data-cp"));
        if (Number.isInteger(expectedCp)) {
          const res = store.update(id, { cp: expectedCp });
          if (res.ok) {
            showMessage(`PC de ${info.name} actualizado a ${expectedCp} PC (nivel base).`, "ok");
            renderList();
          } else {
            showMessage(res.errors.join(" "), "err");
          }
        }
      } else if (action === "dup") {
        const res = store.duplicate(id);
        if (res.ok) {
          showMessage(`Se duplicó ${info.name} como un nuevo ejemplar independiente.`, "ok");
          renderList();
        } else {
          showMessage(res.errors.join(" "), "err");
        }
      } else if (action === "fav") {
        const res = store.update(id, { favorite: !item.favorite });
        if (res.ok) renderList();
      } else if (action === "del") {
        const label = item.nickname ? `${info.name} (${item.nickname})` : info.name;
        if (!window.confirm(`¿Eliminar ${label} de Mi Caja? Esta acción no se puede deshacer.`)) return;
        const res = store.remove(id);
        if (res.ok) {
          showMessage(`Eliminado ${label} de Mi Caja.`, "ok");
          renderList();
        } else {
          showMessage(res.errors.join(" "), "err");
        }
      }
    });

    document.getElementById("mc-btn-export").addEventListener("click", () => {
      const stamp = new Date().toISOString().slice(0, 10);
      downloadText(`vivrego-mi-caja-${stamp}.json`, store.exportBackup(), "application/json;charset=utf-8");
      showMessage(`Copia de seguridad exportada (${store.getAll().length} ejemplares).`, "ok");
    });

    document.getElementById("mc-btn-import").addEventListener("click", () => {
      document.getElementById("mc-imp-file").value = "";
      document.getElementById("mc-imp-text").value = "";
      document.getElementById("mc-imp-preview").hidden = true;
      document.getElementById("mc-imp-merge").disabled = true;
      document.getElementById("mc-imp-replace").disabled = true;
      const dlg = document.getElementById("mc-import-dialog");
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
    });

    document.getElementById("mc-imp-file").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || "");
        document.getElementById("mc-imp-text").value = text;
        renderImportValidation(text);
      };
      reader.readAsText(file, "utf-8");
    });

    document.getElementById("mc-imp-validate").addEventListener("click", () => {
      renderImportValidation(document.getElementById("mc-imp-text").value);
    });

    document.getElementById("mc-imp-merge").addEventListener("click", () => {
      const res = store.importBackup(uiState.pendingImportText, { mode: "merge", skipExisting: true });
      if (!res.ok) {
        showMessage(res.errors.join(" "), "err");
        return;
      }
      closeDialog("mc-import-dialog");
      showMessage(`Importación completada: ${res.importedCount} añadido(s), ${res.skippedCount} omitido(s) por ID duplicado.`, "ok");
      renderList();
    });

    document.getElementById("mc-imp-replace").addEventListener("click", () => {
      if (!window.confirm("¿Reemplazar TODO el inventario actual de Mi Caja con el archivo importado?")) return;
      const res = store.importBackup(uiState.pendingImportText, { mode: "replace" });
      if (!res.ok) {
        showMessage(res.errors.join(" "), "err");
        return;
      }
      closeDialog("mc-import-dialog");
      showMessage(`Inventario reemplazado correctamente (${res.total} ejemplares).`, "ok");
      renderList();
    });

    document.getElementById("mc-btn-dl-raw").addEventListener("click", () => {
      const raw = store.readRaw() || "";
      downloadText("vivrego-caja-bruto.txt", raw, "text/plain;charset=utf-8");
    });
    document.getElementById("mc-btn-reset-corrupt").addEventListener("click", () => {
      if (!window.confirm("¿Reiniciar Mi Caja vacía? Descarga primero el respaldo bruto si deseas conservar los datos.")) return;
      const res = store.clearAndReset();
      if (res.ok) {
        showMessage("Inventario reiniciado correctamente.", "ok");
        renderList();
      } else {
        showMessage(res.error, "err");
      }
    });

    rootEl.addEventListener("click", (e) => {
      const fixBtn = e.target.closest("#mc-apply-calc-cp");
      if (fixBtn) {
        document.getElementById("mc-f-cp").value = fixBtn.getAttribute("data-cp") || "";
        updateDialogCpConcordance();
        return;
      }
      const detectBtn = e.target.closest("#mc-btn-detect-lvl");
      if (detectBtn) {
        updateDialogLevelInference();
        updateDialogCpConcordance();
        return;
      }
      const pickLvlBtn = e.target.closest("[data-pick-lvl]");
      if (pickLvlBtn) {
        const picked = pickLvlBtn.getAttribute("data-pick-lvl");
        if (picked) {
          document.getElementById("mc-f-level").value = picked;
          const box = document.getElementById("mc-level-detect");
          if (box) {
            box.hidden = true;
            box.innerHTML = "";
          }
          updateDialogCpConcordance();
        }
        return;
      }
      const closeBtn = e.target.closest("[data-mc-close]");
      if (closeBtn) closeDialog(closeBtn.getAttribute("data-mc-close"));
    });

    ["mc-f-cp", "mc-f-iv-atk", "mc-f-iv-def", "mc-f-iv-sta"].forEach((fid) => {
      const el = document.getElementById(fid);
      if (el) el.addEventListener("input", () => {
        updateDialogCpConcordance();
        updateDialogLevelInference();
      });
    });
    const lvlInputEl = document.getElementById("mc-f-level");
    if (lvlInputEl) lvlInputEl.addEventListener("input", () => {
      updateDialogCpConcordance();
      if (lvlInputEl.value.trim() !== "") {
        const box = document.getElementById("mc-level-detect");
        if (box) { box.hidden = true; box.innerHTML = ""; }
      }
    });
    const bbChkEl = document.getElementById("mc-f-bb");
    if (bbChkEl) bbChkEl.addEventListener("change", () => {
      updateDialogLevelInference();
    });

    // Mantener excluyentes Oscuro / Purificado en el formulario
    const shChk = document.getElementById("mc-f-shadow");
    const puChk = document.getElementById("mc-f-purified");
    shChk.addEventListener("change", () => { if (shChk.checked) puChk.checked = false; });
    puChk.addEventListener("change", () => { if (puChk.checked) shChk.checked = false; });
  }

  async function init() {
    renderShell();
    try {
      const [dexRes, movesRes] = await Promise.all([
        fetch("../data/dex.json"),
        fetch("../data/moves_meta.json"),
      ]);
      if (!dexRes.ok) throw new Error("No se pudo cargar dex.json");
      dexRows = await dexRes.json();
      if (movesRes.ok) movesMeta = await movesRes.json();
    } catch (err) {
      showMessage(`Aviso: no se pudieron cargar todos los datos de especies (${err.message}).`, "warn");
    }

    dexById = new Map();
    validSpeciesIds = new Set();
    for (const row of dexRows) {
      if (Array.isArray(row) && row[0]) {
        const sid = String(row[0]).toLowerCase();
        dexById.set(sid, row);
        validSpeciesIds.add(sid);
      }
    }

    store = StoreLib.createCajaStore({ validSpeciesIds: validSpeciesIds.size ? validSpeciesIds : null });
    const loaded = store.load();
    window.VivregoMiCaja = store;
    bindEvents();
    renderList();

    if (loaded.corrupt) {
      showMessage("Se detectaron datos corruptos o incompatibles en localStorage. No se sobrescribieron automáticamente.", "err");
    } else if (loaded.warnings && loaded.warnings.length) {
      showMessage(`Algunos registros guardados presentaron avisos: ${loaded.warnings[0]}`, "warn");
    }

    // Procesar ?add=... exclusivamente tras cargar dex.json y preparar el store.
    // Nunca guarda automáticamente; consume una sola vez y limpia solo add/iv/lv/cp/bb.
    if (CpLib && typeof window !== "undefined" && window.location && window.location.search) {
      const parsed = CpLib.parseAddParams(window.location.search, validSpeciesIds.size ? validSpeciesIds : null);
      if (parsed.present) {
        try {
          const url = new URL(window.location.href);
          ["add", "iv", "lv", "cp", "bb"].forEach((k) => url.searchParams.delete(k));
          window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        } catch (_) {
          // Ignorar si history.replaceState no está disponible
        }
        if (parsed.ok && parsed.data) {
          openEditDialog(
            parsed.data,
            "Datos prellenados desde la Calculadora IV (PC calculado por fórmula CPM sobre nivel base). Revísalos antes de guardar."
          );
        } else if (parsed.errors && parsed.errors.length) {
          showMessage(`Parámetros de importación inválidos: ${parsed.errors.join(" ")}`, "err");
        }
      }
    }
  }

  init();
})();
