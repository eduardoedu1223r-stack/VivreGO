"""Punto único de verdad compartido por build_data y validar.

Centraliza: carga del módulo `formats_php`, resolución de rutas de `formats.php`, constantes de PC,
límite visible del ranking, plantillas HTML candidatas y marcadores obligatorios, mapas de tipos
(ES/colores) y la normalización estricta de booleanos de eventos.

Se importa con `import shared_config` o `import shared_config_5` (los scripts viven en scripts/,
que ya está en sys.path cuando se ejecuta el build o el validador). No tiene efectos secundarios
al importarse.
"""
from datetime import datetime
import importlib.util
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

SCRIPTS_DIR = Path(__file__).resolve().parent

# --- Carga de formats_php ---------------------------------------------------------------------
# Nombres de archivo aceptados (el primero que exista gana).
FORMATS_PHP_CANDIDATES = ("formats_php.py",)

# Orden canónico único para resolver `formats.php` en el directorio base de datos de PvPoke.
FORMATS_PHP_REL_CANDIDATES = (
    Path("formats.php"),
    Path("gamemaster") / "formats.php",
)


def rutas_candidatas_formats_php(base_dir):
    """Devuelve las rutas candidatas de `formats.php` bajo `base_dir` en orden de prioridad."""
    base = Path(base_dir)
    return tuple(base / rel for rel in FORMATS_PHP_REL_CANDIDATES)


def resolver_ruta_formats_php(base_dir):
    """Devuelve la primera ruta existente de `formats.php` bajo `base_dir`, o `None` si no existe."""
    for candidato in rutas_candidatas_formats_php(base_dir):
        if candidato.exists():
            return candidato
    return None


def cargar_modulo_formats_php(scripts_dir=SCRIPTS_DIR):
    """Importa `formats_php` (módulo normal) o lo carga desde un archivo de `scripts/`."""
    try:
        import formats_php as mod  # type: ignore
        return mod
    except ImportError:
        pass
    for nombre in FORMATS_PHP_CANDIDATES:
        ruta = Path(scripts_dir) / nombre
        if not ruta.exists():
            continue
        spec = importlib.util.spec_from_file_location("formats_php", ruta)
        if spec is None or spec.loader is None:
            continue
        mod = importlib.util.module_from_spec(spec)
        sys.modules["formats_php"] = mod
        spec.loader.exec_module(mod)
        return mod
    raise ImportError(
        f"No se encontró formats_php en {scripts_dir} (probados: {', '.join(FORMATS_PHP_CANDIDATES)})."
    )


# --- Constantes de PC / ligas -----------------------------------------------------------------
PC_SOPORTADOS = (500, 1500, 2500, 10000)
LIMITES_PC_SOPORTADOS = list(PC_SOPORTADOS)      # alias histórico de build_data
LIGAS_PRINCIPALES = frozenset({"super", "ultra", "master"})
PC_LIGAS_PRINCIPALES = (1500, 2500, 10000)
MIN_POKEMON_LIGA = 50
MAX_POKEMON_LIGA = 200
MAX_META_TEAMS = 12
MAX_DIAS_RESPALDO_PVPOKE = 7
MIN_FORMATOS_VALIDOS_PVPOKE = 5
METADATOS_PVPOKE_ARCHIVO = "metadatos_pvpoke.json"
ESTADOS_METADATOS_PVPOKE = ("descarga_directa", "cache_respaldo")
ORIGENES_FORMATOS_PVPOKE = ("formats.php", "copas_activas")

# --- Límite visible del ranking (backend -> frontend) -----------------------------------------
# El build lo inyecta en la plantilla mediante el marcador __RANKING_LIMIT__.
RANKING_VISIBLE_LIMIT_DEFECTO = 200
DEFAULT_RANKING_VISIBLE_LIMIT = RANKING_VISIBLE_LIMIT_DEFECTO
RANKING_LIMIT_MIN, RANKING_LIMIT_MAX = 10, 2000


def limite_ranking_desde_config(cfg, defecto=RANKING_VISIBLE_LIMIT_DEFECTO):
    """Lee `ranking_visible_limit` de config.json (opcional). Lanza ValueError si no es válido."""
    if not isinstance(cfg, dict) or cfg.get("ranking_visible_limit") is None:
        return defecto
    valor = cfg["ranking_visible_limit"]
    if isinstance(valor, bool) or not isinstance(valor, int) or not (RANKING_LIMIT_MIN <= valor <= RANKING_LIMIT_MAX):
        raise ValueError(
            f'"ranking_visible_limit" debe ser un entero entre {RANKING_LIMIT_MIN} y {RANKING_LIMIT_MAX} (recibido: {valor!r})'
        )
    return valor


# --- Plantilla HTML ---------------------------------------------------------------------------
# Prioriza las versiones más recientes primero y mantiene compatibilidad con anteriores.
TEMPLATE_CANDIDATES = ("template.html",)
ASSET_CSS_MARKER = "<!--__APP_CSS__-->"
ASSET_JS_MARKER = "<!--__APP_JS__-->"
STYLES_SUBDIR = "styles"
JS_SUBDIR = "js"
MARCADORES_PLANTILLA_REQUERIDOS = (
    "__PAGE_TITLE__",
    "__PAGE_DESC__",
    "__PAGE_H1__",
    "__OG_IMAGE__",
    "__CANONICAL_URL__",
    "__DATA_BASE__",
    "__INIT_VIEW__",
    "__SSR_GRID__",
    "__TS__",
    "__LIC__",
    "__RANKING_LIMIT__",
    "/*__LEAGUE_META__*/{}",
)
# Marcadores opcionales: la plantilla funciona sin ellos (usa valores por defecto internos).
MARCADORES_JSON_OPCIONALES = ("/*__TYPE_MAPS__*/{}", "/*__PVPOKE_META__*/{}")


def resolver_plantilla_html(scripts_dir=SCRIPTS_DIR):
    for nombre in TEMPLATE_CANDIDATES:
        p = Path(scripts_dir) / nombre
        if p.exists():
            return p
    return Path(scripts_dir) / TEMPLATE_CANDIDATES[0]


def leer_modulos_frontend(scripts_dir=SCRIPTS_DIR):
    """Lee y concatena los módulos CSS (`scripts/styles/*.css`) y JS (`scripts/js/*.js`) en orden."""
    base = Path(scripts_dir)
    styles_dir = base / STYLES_SUBDIR
    js_dir = base / JS_SUBDIR
    css_files = sorted(p for p in styles_dir.glob("*.css") if p.is_file()) if styles_dir.is_dir() else []
    js_files = sorted(p for p in js_dir.glob("*.js") if p.is_file()) if js_dir.is_dir() else []
    css_txt = "\n\n".join(p.read_text(encoding="utf-8").strip() for p in css_files).strip()
    js_txt = "\n\n".join(p.read_text(encoding="utf-8").strip() for p in js_files).strip()
    return {
        "styles_dir": styles_dir,
        "js_dir": js_dir,
        "css_files": css_files,
        "js_files": js_files,
        "css_txt": css_txt,
        "js_txt": js_txt,
    }


# --- Mapas de tipos (fuente canónica; el build inyecta /*__TYPE_MAPS__*/{} y el SSR los usa) ---
TIPOS_ES = {
    "normal": "Normal", "fire": "Fuego", "water": "Agua", "electric": "Eléctrico",
    "grass": "Planta", "ice": "Hielo", "fighting": "Lucha", "poison": "Veneno",
    "ground": "Tierra", "flying": "Volador", "psychic": "Psíquico", "bug": "Bicho",
    "rock": "Roca", "ghost": "Fantasma", "dragon": "Dragón", "dark": "Siniestro",
    "steel": "Acero", "fairy": "Hada",
}
TIPOS_COLOR = {
    "normal": "#a8a878", "fire": "#f08030", "water": "#6890f0", "electric": "#f8d030",
    "grass": "#78c850", "ice": "#98d8d8", "fighting": "#c03028", "poison": "#a040a0",
    "ground": "#e0c068", "flying": "#a890f0", "psychic": "#f85888", "bug": "#a8b820",
    "rock": "#b8a038", "ghost": "#705898", "dragon": "#7038f8", "dark": "#705848",
    "steel": "#b8b8d0", "fairy": "#ee99ac",
}

# --- Eventos: booleanos estrictos -------------------------------------------------------------
TIPOS_EVENTO_VALIDOS = (
    "comunidad",
    "incursion",
    "max",
    "destacada",
    "temporada",
    "evento",
    "liga",
    "hora_incursion",
)
CAMPOS_OBLIGATORIOS_EVENTO = (
    "titulo",
    "tipo",
    "inicio",
    "fin",
    "todo_el_dia",
    "destacado",
    "variocolor",
    "descripcion",
    "estado",
    "fuente_url",
)
ESTADOS_EVENTO_VALIDOS = ("confirmado", "provisional")
CAMPOS_BOOL_EVENTO = ("todo_el_dia", "destacado", "variocolor")
CAMPOS_LISTA_EVENTO_OPCIONALES = (
    "bonos",
    "pokemon",
    "apariciones",
    "ataques_destacados",
    "ventajas_utilidad",
    "recursos",
    "prioridad_actividades",
    "bonos_ticket",
)
_BOOL_TEXTO = {"true": True, "false": False}


_ISO_REV_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$"
)


def validar_ultima_revision_evento(valor):
    """Valida `ultima_revision`: None, cadena vacía o fecha/hora ISO 8601 válida."""
    if valor is None or valor == "":
        return True, ""
    if not isinstance(valor, str):
        return False, "debe ser una cadena de texto o null"
    texto = valor.strip()
    if texto != valor or not _ISO_REV_RE.match(texto):
        return False, "debe ser una fecha/hora ISO 8601 válida (YYYY-MM-DD o YYYY-MM-DDTHH:MM:SSZ)"
    if texto.endswith(("Z", "z")):
        texto = texto[:-1] + "+00:00"
    try:
        datetime.fromisoformat(texto)
    except ValueError:
        return False, "fecha/hora ISO 8601 inválida"
    return True, ""


def validar_url_fuente_evento(valor):
    """Valida `fuente_url` de un evento: None, cadena vacía o URL https:// válida sin espacios."""
    if valor is None or valor == "":
        return True, ""
    if not isinstance(valor, str):
        return False, "debe ser una cadena de texto o null"
    if valor != valor.strip() or any(ch.isspace() for ch in valor):
        return False, "no debe contener espacios"
    parsed = urlparse(valor)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        return False, "debe usar esquema https:// con un dominio válido"
    host = parsed.hostname or ""
    if not host or "." not in host:
        return False, "debe incluir un dominio válido"
    return True, ""


def normalizar_booleano_estricto(valor):
    """Devuelve `(bool|None, fue_normalizado)`.

    - `bool` real -> (valor, False).
    - Los textos exactos "true"/"false" (sin distinguir mayúsculas) se normalizan -> (bool, True).
    - Cualquier otra cosa ("si", "no", 1, "0", "", None...) es ambigua -> (None, False).
    Evita que `bool("false")` evalúe a True.
    """
    if isinstance(valor, bool):
        return valor, False
    if isinstance(valor, str) and valor.strip().lower() in _BOOL_TEXTO:
        return _BOOL_TEXTO[valor.strip().lower()], True
    return None, False