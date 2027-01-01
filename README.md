# VivreGO

Aplicación web estática en español para **Pokémon GO PvP**: rankings, herramientas de preparación, guías editoriales y seguimiento de eventos.

Demo pública: https://vivrego.eduardoedu1223r.workers.dev

## Funcionalidades

- **Rankings PvP:** Liga Súper (1500 PC), Liga Ultra (2500 PC), Liga Master (sin límite) y copas temáticas activas.
- **Calculadora IV y costes:** rango exacto (#1 a #4096), nivel y costes de Polvos, Caramelos y Caramelos XL.
- **Analizador de equipos:** cobertura ofensiva, debilidades compartidas y alternativas para el trío.
- **Calculadora de tipos:** multiplicadores, resistencias y mejores especies PvP por combinación de tipos.
- **Comparador A vs. B:** comparación lado a lado de estadísticas, costes, roles y cruces 1v1.
- **Planificador de inversión:** organización de Pokémon objetivo y priorización de Polvos/Caramelos (`/analizador-equipos/?abrir=eq-invest-planner`).
- **Simulador de energía:** práctica de ataques rápidos, acumulación de energía y conteo de cargados (`/analizador-equipos/?abrir=eq-energy-sim`).
- **Buscador global:** acceso rápido a Pokémon y ataques desde la barra superior.
- **Fichas individuales:** páginas de Pokémon y base/fichas de movimientos (daño, energía, turnos y eficiencia DPT/EPT/DPE).
- **Cambios del meta:** subidas, bajadas y ajustes frente a la referencia anterior.
- **Calendario de eventos:** fechas, horas destacadas, incursiones y eventos confirmados o provisionales.
- **Equipos recomendados:** tríos ABC y ABB por liga y copa (`/equipos/`) con roles, amenazas, costes, alternativas económicas y plan de juego.
- **Guías y glosario PvP:** guías en español (`/guias/`) y glosario interactivo (27 términos en 4 categorías) con búsqueda y filtrado.
- **Mi Caja (`/mi-caja/`):** inventario personal de Pokémon guardado localmente en `localStorage` bajo la clave fija `vivrego_caja_v1` (múltiples ejemplares por especie, validación, importación/exportación JSON).
- **Constructor Inteligente de Equipos (`/constructor/`):** motor determinista que evalúa Mi Caja según liga/copa activa, genera hasta 5 equipos válidos de 3 especies únicas (por número de Pokédex Nacional), incluye sustitución inteligente, **Mis Equipos** (`vivrego_equipos_v1` con snapshots y detección de cambio de meta real sin `BUILD_HASH`), enlaces verificados a Analizador/IV/Planificador y **VivreGO Coach** 100 % determinista (sin APIs externas).

## Arquitectura independiente (`scripts/features/`)

Para respetar estrictamente el presupuesto de los bundles globales (`app.<hash>.js` y `app.<hash>.css`), **Mi Caja**, el **Constructor**, **Mis Equipos** y **VivreGO Coach** viven fuera de `scripts/js/` y `scripts/styles/` y se compilan como assets independientes cargados exclusivamente en sus rutas:

- `/mi-caja/` → `dist/assets/mi-caja.<hash>.{js,css}` (`mi-caja-store.js`, `mi-caja.js`, `mi-caja.css`).
- `/constructor/` → `dist/assets/constructor.<hash>.{js,css}` (`mi-caja-store.js`, `team-builder-engine.js`, `mis-equipos-store.js`, `team-status.js`, `vivrego-coach.js`, `constructor.js`, `constructor.css`).

**Limitaciones conocidas:** los datos de `vivrego_caja_v1` y `vivrego_equipos_v1` son locales al navegador (no se sincronizan entre dispositivos); los enfrentamientos calculados por el Constructor son estimaciones heurísticas/matemáticas con estadísticas reales del ejemplar y no equivalen a simulaciones 3v3 oficiales de PvPoke; no se incluyen todavía exportación PNG, CSV, OCR ni backend de IA.

## Arquitectura

- `scripts/template.html`: plantilla HTML base de la aplicación.
- `scripts/styles/`: módulos CSS compilados con hash en `dist/assets/app.<hash>.css`.
- `scripts/js/`: módulos JS compilados con hash en `dist/assets/app.<hash>.js`.
- `config/`: fuentes editables del sitio:
  - `config.json`: configuración general y ligas.
  - `eventos.json`: calendario de eventos.
  - `guias.json`: contenido de las guías PvP.
  - `glosario.json`: fuente única de los términos del glosario (inyectada automáticamente en `app.<hash>.js` al compilar).
  - `equipos_destacados.json` y `snapshot_meta.json`: referencias de equipos y cambios de meta.
- `scripts/equipos_view.py`: renderiza las fichas editoriales de `/equipos/` desde `config/equipos_destacados.json`.
- `scripts/build_data.py`: compila `datos_pvpoke/` y `config/` hacia `dist/` (HTML estático, `data/*.json`, `assets/app.<hash>.{css,js}`, `sitemap.xml` y `robots.txt`).
- `scripts/validar.py`: valida fuentes, datos de PvPoke, frescura (`metadatos_pvpoke.json`) y salida `dist/`.
- `scripts/actualizar_eventos_borrador.py`: genera un borrador de eventos desde fuentes públicas sin sobrescribir `config/eventos.json`.
- `tests/*.mjs`: suite de pruebas unitarias con `node:test`.
- `e2e/smoke.spec.mjs`: pruebas E2E y auditoría de accesibilidad (Playwright + `@axe-core/playwright`).

## Comandos locales

```bash
python scripts/validar.py proyecto
python scripts/build_data.py
python scripts/validar.py --check-dist
python scripts/actualizar_eventos_borrador.py
npm test          # en Windows CMD: npm.cmd test          # en Windows CMD: npm.cmd test          # en Windows CMD: npm.cmd test
npm run test:e2e
