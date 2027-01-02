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
FUENTES_TIPO_VALIDAS = ("oficial", "comunitaria", "otra", "desconocida")
NIVELES_CONFIANZA_VALIDOS = ("alto", "medio", "bajo", "desconocido")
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

# Dominios separados estrictamente: LeekDuck nunca es fuente oficial.
OFFICIAL_HOST_RE = re.compile(
    r"(?:^|\.)(?:pokemongolive\.com|nianticlabs\.com|pokemon\.com|pokemongo\.com)$",
    re.IGNORECASE,
)
COMMUNITY_HOST_RE = re.compile(
    r"(?:^|\.)(?:leekduck\.com)$",
    re.IGNORECASE,
)
_OFFICIAL_FUENTE_TEXTO_RE = re.compile(
    r"\b(?:pok[eé]mon\s*go\s*live|niantic|pok[eé]mon\s*go\s*oficial|official)\b",
    re.IGNORECASE,
)
_COMMUNITY_FUENTE_TEXTO_RE = re.compile(
    r"\b(?:leekduck|scrapedduck)\b",
    re.IGNORECASE,
)
_DESCRIPCIONES_GENERICAS_EVENTO = frozenset({
    "event",
    "events",
    "raid day",
    "raid battles",
    "max battles",
    "max mondays",
    "spotlight hour",
    "pokemon spotlight hour",
    "pokémon spotlight hour",
    "choose your path",
    "go battle league",
    "pokémon go tour",
    "pokemon go tour",
    "community day",
})


def extraer_host_url_https(valor):
    """Devuelve el hostname en minúsculas si `valor` es una URL https:// válida; si no, ''."""
    ok, _ = validar_url_fuente_evento(valor)
    if not ok or not isinstance(valor, str) or not valor.strip():
        return ""
    return (urlparse(valor.strip()).hostname or "").lower()


def es_host_oficial(host):
    """Indica si el host pertenece a dominios oficiales verificables de Pokémon GO / Niantic."""
    return bool(host and OFFICIAL_HOST_RE.search(host))


def es_host_comunitario(host):
    """Indica si el host pertenece a dominios comunitarios conocidos (ej. leekduck.com)."""
    return bool(host and COMMUNITY_HOST_RE.search(host))


def clasificar_url_fuente_evento(valor):
    """Clasifica una URL https:// como 'oficial', 'comunitaria', 'otra' o None si falta/es inválida."""
    host = extraer_host_url_https(valor)
    if not host:
        return None
    if es_host_oficial(host):
        return "oficial"
    if es_host_comunitario(host):
        return "comunitaria"
    return "otra"


def clasificar_fuente_evento(ev):
    """Clasifica la procedencia del evento considerando `fuente_url`, `fuente_secundaria_url` y `fuente`."""
    if not isinstance(ev, dict):
        return "desconocida"
    cls_prim = clasificar_url_fuente_evento(ev.get("fuente_url"))
    cls_sec = clasificar_url_fuente_evento(ev.get("fuente_secundaria_url"))

    if cls_prim == "oficial":
        return "oficial"
    if cls_prim == "comunitaria":
        return "oficial" if cls_sec == "oficial" else "comunitaria"
    if cls_prim == "otra":
        return "oficial" if cls_sec == "oficial" else "otra"

    if cls_sec in ("oficial", "comunitaria", "otra"):
        return cls_sec

    fuente_txt = str(ev.get("fuente") or "").strip()
    if fuente_txt:
        if _OFFICIAL_FUENTE_TEXTO_RE.search(fuente_txt):
            return "oficial"
        if _COMMUNITY_FUENTE_TEXTO_RE.search(fuente_txt):
            return "comunitaria"
        return "otra"
    return "desconocida"


def _evento_tiene_evidencia_minima(ev):
    titulo = str(ev.get("titulo") or "").strip()
    inicio = str(ev.get("inicio") or "").strip()
    fin = str(ev.get("fin") or "").strip()
    return bool(titulo and inicio and fin)


def _evento_tiene_detalles_contrastables(ev):
    desc = str(ev.get("descripcion") or "").strip()
    desc_low = desc.lower()
    desc_util = (
        len(desc) >= 40
        and desc_low not in _DESCRIPCIONES_GENERICAS_EVENTO
        and not desc_low.startswith("evento de pokémon go:")
    )
    tiene_bonos = isinstance(ev.get("bonos"), list) and any(str(x).strip() for x in ev["bonos"])
    tiene_ap = isinstance(ev.get("apariciones"), list) and any(str(x).strip() for x in ev["apariciones"])
    tiene_at = isinstance(ev.get("ataques_destacados"), list) and any(str(x).strip() for x in ev["ataques_destacados"])
    return bool(desc_util or tiene_bonos or tiene_ap or tiene_at)


def clasificar_nivel_confianza_evento(ev, fuente_tipo=None):
    """Determina `nivel_confianza` según la solidez de la evidencia disponible (nunca solo por `estado` o URL)."""
    if not isinstance(ev, dict):
        return "desconocido"
    ft = fuente_tipo if fuente_tipo in FUENTES_TIPO_VALIDAS else clasificar_fuente_evento(ev)
    if ft == "desconocida":
        return "desconocido"

    cls_prim = clasificar_url_fuente_evento(ev.get("fuente_url"))
    cls_sec = clasificar_url_fuente_evento(ev.get("fuente_secundaria_url"))
    tiene_url_oficial = (cls_prim == "oficial") or (cls_sec == "oficial")
    tiene_url_comunitaria = (cls_prim == "comunitaria") or (cls_sec == "comunitaria")
    tiene_url_otra = (cls_prim == "otra") or (cls_sec == "otra")
    evidencia_min = _evento_tiene_evidencia_minima(ev)
    detalles_ok = _evento_tiene_detalles_contrastables(ev)
    confirmado = ev.get("estado") == "confirmado"

    if ft == "oficial":
        if tiene_url_oficial and evidencia_min and confirmado:
            return "alto"
        if tiene_url_oficial and evidencia_min:
            return "medio"
        return "bajo"

    if ft == "comunitaria":
        if tiene_url_comunitaria and evidencia_min and (detalles_ok or confirmado):
            return "medio"
        return "bajo"

    if ft == "otra":
        return "bajo" if (tiene_url_otra or str(ev.get("fuente") or "").strip()) else "desconocido"

    return "desconocido"


def resolver_metadatos_evento(ev):
    """Resuelve `(fuente_tipo, nivel_confianza)` respetando valores válidos existentes y completando heredados."""
    if not isinstance(ev, dict):
        return "desconocida", "desconocido"
    ft_raw = ev.get("fuente_tipo")
    if isinstance(ft_raw, str) and ft_raw in FUENTES_TIPO_VALIDAS:
        ft = ft_raw
    else:
        ft = clasificar_fuente_evento(ev)

    nc_raw = ev.get("nivel_confianza")
    if isinstance(nc_raw, str) and nc_raw in NIVELES_CONFIANZA_VALIDOS:
        nc = nc_raw
    else:
        nc = clasificar_nivel_confianza_evento(ev, fuente_tipo=ft)
    return ft, nc


def validar_metadatos_evento(ev):
    """Valida `fuente_tipo` y `nivel_confianza` si están presentes.

    Devuelve `(errores, avisos)` diferenciando errores críticos (enums inválidos,
    tipos incorrectos o contradicciones como LeekDuck marcado como oficial) de avisos
    (campos heredados ausentes o fuente/confianza desconocida).
    """
    errs = []
    avs = []
    if not isinstance(ev, dict):
        return ["Evento no es un objeto JSON."], avs

    tiene_ft = "fuente_tipo" in ev
    tiene_nc = "nivel_confianza" in ev
    ft_inferida = clasificar_fuente_evento(ev)
    ft_efectiva = ft_inferida

    if tiene_ft:
        ft_val = ev.get("fuente_tipo")
        if not isinstance(ft_val, str) or ft_val not in FUENTES_TIPO_VALIDAS:
            errs.append(
                f"«fuente_tipo» no válido {ft_val!r} (permitidos: {', '.join(FUENTES_TIPO_VALIDAS)})."
            )
        else:
            ft_efectiva = ft_val
            cls_prim = clasificar_url_fuente_evento(ev.get("fuente_url"))
            cls_sec = clasificar_url_fuente_evento(ev.get("fuente_secundaria_url"))
            if ft_val == "oficial" and cls_prim == "comunitaria" and cls_sec != "oficial":
                errs.append(
                    "«fuente_tipo» no puede ser 'oficial' cuando la fuente es comunitaria (ej. LeekDuck) sin respaldo oficial."
                )
            elif ft_val == "oficial" and not (cls_prim == "oficial" or cls_sec == "oficial"):
                avs.append(
                    "«fuente_tipo» es 'oficial' pero no incluye una URL oficial verificable en fuente_url/fuente_secundaria_url."
                )
            elif ft_val == "comunitaria" and cls_prim == "oficial":
                avs.append(
                    "«fuente_tipo» es 'comunitaria' pero la fuente principal parece oficial."
                )
            elif ft_val == "desconocida":
                avs.append("«fuente_tipo» es 'desconocida' y requiere revisión de fuente.")
    else:
        if ft_inferida == "desconocida":
            avs.append("falta «fuente_tipo» (resuelto como 'desconocida'; requiere revisión).")

    if tiene_nc:
        nc_val = ev.get("nivel_confianza")
        if not isinstance(nc_val, str) or nc_val not in NIVELES_CONFIANZA_VALIDOS:
            errs.append(
                f"«nivel_confianza» no válido {nc_val!r} (permitidos: {', '.join(NIVELES_CONFIANZA_VALIDOS)})."
            )
        else:
            cls_prim = clasificar_url_fuente_evento(ev.get("fuente_url"))
            cls_sec = clasificar_url_fuente_evento(ev.get("fuente_secundaria_url"))
            tiene_url_oficial = (cls_prim == "oficial") or (cls_sec == "oficial")
            if nc_val == "alto" and ft_efectiva != "oficial":
                errs.append(
                    f"«nivel_confianza» 'alto' contradice «fuente_tipo» {ft_efectiva!r}; solo una fuente oficial verificable admite 'alto'."
                )
            elif nc_val == "alto" and not tiene_url_oficial:
                errs.append(
                    "«nivel_confianza» 'alto' requiere una URL oficial verificable en fuente_url o fuente_secundaria_url."
                )
            elif nc_val == "desconocido":
                avs.append("«nivel_confianza» es 'desconocido' y requiere revisión.")
    else:
        nc_inferida = clasificar_nivel_confianza_evento(ev, fuente_tipo=ft_efectiva)
        if nc_inferida == "desconocido":
            avs.append("falta «nivel_confianza» (resuelto como 'desconocido'; requiere revisión).")

    return errs, avs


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