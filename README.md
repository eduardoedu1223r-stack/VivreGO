# VivreGO

Herramienta estática en español para Pokémon GO: calendario de eventos, calculadora de rango IV PvP, analizador de equipo, calculadora de tipos y rankings PvP.

## Arquitectura

- `scripts/template.html`: plantilla autocontenida (HTML, CSS y JS vanilla).
- `scripts/build_data.py`: compila `datos_pvpoke/` y `config/` (`config.json`, `eventos.json`) hacia `dist/` (`index.html`, `copa-*/index.html`, `data/*.json`, `sitemap.xml`, `robots.txt`).
- `scripts/validar.py`: validador de fuentes, datos de PvPoke, metadatos de frescura (`metadatos_pvpoke.json`) y salida `dist/`.
- `scripts/actualizar_eventos_borrador.py`: consulta fuentes públicas de eventos y genera un borrador para revisión manual sin sobrescribir `config/eventos.json`.
- `tests/test_calculadora_iv.mjs`: suite de pruebas de la Calculadora IV usando módulos nativos de Node.js.

## Comandos locales

```bash
python scripts/validar.py proyecto
python scripts/build_data.py
python scripts/validar.py --check-dist
python scripts/actualizar_eventos_borrador.py
npm test
```

## Configuración y despliegue

- `VIVREGO_SITE_URL`: URL base pública usada para `<link rel="canonical">`, `og:url`, `sitemap.xml` y `robots.txt` (por defecto `https://vivrego.eduardoedu1223r.workers.dev`).
- El workflow `.github/workflows/actualizar.yml` descarga y valida los datos de PvPoke, ejecuta las pruebas, compila `dist/` y publica los cambios en la rama principal para su despliegue en Cloudflare Workers/Assets según `wrangler.jsonc`.
