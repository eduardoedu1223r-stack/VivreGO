"""Validaciones previas y posteriores al build. Sale con código 1 y mensajes claros si algo falla.

Uso:
    python scripts/validar.py fuentes [--check-dist]            # config/config.json, config/eventos.json, LICENSE.txt, plantilla y build_data
    python scripts/validar.py pvpoke <src/data> [--check-dist]  # datos descargados, ANTES de copiarlos a datos_pvpoke/
    python scripts/validar.py proyecto [--check-dist]           # datos ya copiados en datos_pvpoke/, antes de build_data.py
    python scripts/validar.py --check-dist                      # solo verificación post-build sobre dist/

Por qué valida tanto: build_data.py ignora en silencio los rankings ilegibles
(construir_liga hace `except Exception: continue`), así que un archivo truncado
publicaría datos incompletos sin ningún error.

Importar este módulo no ejecuta nada: la validación corre solo desde main() (`python scripts/validar.py ...`).
"""
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent  # raíz del repositorio
CONFIG_DIR = ROOT / "config"
SCRIPTS_DIR = ROOT / "scripts"
PVPOKE_DIR = ROOT / "datos_pvpoke"
DIST_DIR = ROOT / "dist"
TEST_CALCULADORA_IV = ROOT / "tests" / "test_calculadora_iv.mjs"

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

# Única fuente de verdad compartida con build_data.py (constantes, plantillas, mapas de tipos, formats_php).
import shared_config  # noqa: E402
from shared_config import (  # noqa: E402
    ASSET_CSS_MARKER,
    ASSET_JS_MARKER,
    CAMPOS_BOOL_EVENTO,
    CAMPOS_LISTA_EVENTO_OPCIONALES,
    CAMPOS_OBLIGATORIOS_EVENTO,
    ESTADOS_EVENTO_VALIDOS,
    ESTADOS_METADATOS_PVPOKE,
    LIGAS_PRINCIPALES,
    MARCADORES_JSON_OPCIONALES,
    MARCADORES_PLANTILLA_REQUERIDOS,
    MAX_DIAS_RESPALDO_PVPOKE,
    METADATOS_PVPOKE_ARCHIVO,
    MIN_FORMATOS_VALIDOS_PVPOKE,
    MIN_POKEMON_LIGA,
    ORIGENES_FORMATOS_PVPOKE,
    PC_LIGAS_PRINCIPALES,
    PC_SOPORTADOS,
    TEMPLATE_CANDIDATES,
    TIPOS_COLOR,
    TIPOS_ES,
    TIPOS_EVENTO_VALIDOS,
    leer_modulos_frontend,
    limite_ranking_desde_config,
    validar_metadatos_evento,
    validar_ultima_revision_evento,
    validar_url_fuente_evento,
)

# Orden canónico de rutas relativas para localizar formats.php si shared_config no expone una propia.
_DEFAULT_FORMATS_PHP_REL_CANDIDATES = (
    Path("formats.php"),
    Path("gamemaster") / "formats.php",
)


def _obtener_rutas_relativas_formats_php():
    candidatas_compartidas = getattr(shared_config, "FORMATS_PHP_REL_CANDIDATES", None)
    if isinstance(candidatas_compartidas, (list, tuple)) and candidatas_compartidas:
        return tuple(Path(c) for c in candidatas_compartidas)
    return _DEFAULT_FORMATS_PHP_REL_CANDIDATES


def _resolver_ruta_formats_php_fallback(base_dir):
    base = Path(base_dir)
    for rel in _obtener_rutas_relativas_formats_php():
        candidata = base / rel
        if candidata.is_file():
            return candidata
    return None


resolver_ruta_formats_php = getattr(shared_config, "resolver_ruta_formats_php", None) or _resolver_ruta_formats_php_fallback

_MOD_FORMATS_PHP = shared_config.cargar_modulo_formats_php(SCRIPTS_DIR)
MIN_FORMATOS_PHP = _MOD_FORMATS_PHP.MIN_FORMATOS_PHP
normalizar_slug_copa = _MOD_FORMATS_PHP.normalizar_slug_copa
_normalizar_slug_copa = normalizar_slug_copa
parsear_formats_php = _MOD_FORMATS_PHP.parsear_formats_php
parsear_formats_php_con_avisos = _MOD_FORMATS_PHP.parsear_formats_php_con_avisos
resolver_copas_activas_desde_config = _MOD_FORMATS_PHP.resolver_copas_activas_desde_config
resolver_copas_activas_detallado = _MOD_FORMATS_PHP.resolver_copas_activas_detallado

# Nombres aceptados para el script de build.
BUILD_SCRIPT_CANDIDATES = ("build_data.py",)

_ISO_FECHA_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$"
)
_FECHA_SOLO_DIA_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_FECHA_CON_HORA_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?$"
)
_CONFLICTO_GIT_LINEA_RE = re.compile(r"^(?:<{7}(?:[ \t].*)?|={7}|>{7}(?:[ \t].*)?)$")
_SCRIPT_TAG_RE = re.compile(r"<script\b[^>]*>.*?</script>", re.S | re.I)
_MARCADOR_LLAVES_RE = re.compile(r"\{\{[A-Z0-9_]+\}\}")
_MARCADORES_HTML_RESIDUALES = (
    "__PAGE_TITLE__",
    "__PAGE_DESC__",
    "__PAGE_H1__",
    "__CANONICAL_URL__",
    "__OG_IMAGE__",
    "__SSR_GRID__",
    "__BOOT_JSON__",
    "__ASSETS_BASE__",
    "__TS__",
    "__LIC__",
)
_DIST_EXTENSIONES_TEXTO = frozenset({".json", ".html", ".js", ".css"})
_INELEGIBLE_POR_PC = {
    1500: "greatLeagueIneligible",
    2500: "ultraLeagueIneligible",
    10000: "masterLeagueIneligible",
}

# Listas globales conservadas por compatibilidad con llamadas sin buffers explícitos.
errores, avisos = [], []
_PK_IDX, _MV_IDX = None, None


def _resolver_destino_listas(lista_errores=None, lista_avisos=None):
    return (
        errores if lista_errores is None else lista_errores,
        avisos if lista_avisos is None else lista_avisos,
    )


def _reiniciar_estado_validacion(lista_errores=None, lista_avisos=None):
    global _PK_IDX, _MV_IDX
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    errs.clear()
    avs.clear()
    if lista_errores is None and lista_avisos is None:
        _PK_IDX, _MV_IDX = None, None
    return errs, avs


def cargar_json(ruta, etiqueta, encoding="utf-8", lista_errores=None):
    errs, _ = _resolver_destino_listas(lista_errores, None)
    try:
        return json.loads(Path(ruta).read_text(encoding=encoding))
    except FileNotFoundError:
        errs.append(f"{etiqueta}: no existe ({ruta}).")
    except OSError as exc:
        errs.append(f"{etiqueta}: no se pudo leer ({exc}).")
    except ValueError as exc:
        errs.append(f"{etiqueta}: JSON mal formado ({exc}).")
    return None


def len_lista(ruta):
    """Longitud de una lista JSON, o None si no existe, está corrupta o no es una lista."""
    try:
        datos = json.loads(Path(ruta).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return len(datos) if isinstance(datos, list) else None


def fecha(valor, etiqueta, lista_errores=None):
    errs, _ = _resolver_destino_listas(lista_errores, None)
    if not isinstance(valor, str):
        errs.append(f"{etiqueta}: fecha no válida {valor!r} (usa AAAA-MM-DD o AAAA-MM-DDTHH:MM).")
        return None
    texto = valor.strip()
    if not _ISO_FECHA_RE.match(texto):
        errs.append(f"{etiqueta}: fecha no válida {valor!r} (usa AAAA-MM-DD o AAAA-MM-DDTHH:MM).")
        return None
    try:
        return datetime.fromisoformat(texto)
    except ValueError:
        errs.append(f"{etiqueta}: fecha no válida {valor!r} (usa AAAA-MM-DD o AAAA-MM-DDTHH:MM).")
        return None


def validar_config(config_dir=CONFIG_DIR, lista_errores=None):
    errs, _ = _resolver_destino_listas(lista_errores, None)
    cfg_ruta = Path(config_dir) / "config.json"
    cfg = cargar_json(cfg_ruta, "config/config.json", encoding="utf-8-sig", lista_errores=errs)
    if cfg is None:
        return
    if not isinstance(cfg, dict):
        errs.append("config/config.json: debe ser un objeto JSON { ... }.")
        return

    if "modo" not in cfg:
        modo = "manual"
    else:
        modo_raw = cfg["modo"]
        if not isinstance(modo_raw, str):
            errs.append(f'config/config.json: "modo" debe ser "auto" o "manual" (recibido: {modo_raw!r}).')
            modo = None
        else:
            modo = modo_raw.strip().lower()
            if modo not in ("auto", "manual"):
                errs.append(f'config/config.json: "modo" debe ser "auto" o "manual" (recibido: {modo_raw!r}).')
                modo = None

    if "formats_php_estricto" in cfg and not isinstance(cfg["formats_php_estricto"], bool):
        errs.append('config/config.json: "formats_php_estricto" debe ser true o false.')
    try:
        limite_ranking_desde_config(cfg)
    except (ValueError, TypeError) as exc:
        errs.append(f"config/config.json: {exc}.")

    if "ignorar_copas" in cfg:
        ignorar = cfg["ignorar_copas"]
        if not isinstance(ignorar, list) or not all(isinstance(c, str) for c in ignorar):
            errs.append('config/config.json: "ignorar_copas" debe ser una lista de textos.')

    copas = cfg.get("copas_activas")
    if modo == "manual":
        if not isinstance(copas, list) or not copas or not all(isinstance(c, str) and c.strip() for c in copas):
            errs.append('config/config.json: "copas_activas" debe ser una lista no vacía de textos cuando modo="manual".')
    elif "copas_activas" in cfg and copas is not None:
        if not isinstance(copas, list) or not all(isinstance(c, str) and c.strip() for c in copas):
            errs.append('config/config.json: "copas_activas" debe ser una lista de textos no vacíos.')

    if isinstance(copas, list):
        for copa in copas:
            if isinstance(copa, str) and _normalizar_slug_copa(copa) in LIGAS_PRINCIPALES:
                errs.append(
                    f'config/config.json: "{copa}" es una liga principal (siempre activa); quítala de copas_activas.'
                )

    rotacion = cfg.get("rotacion_copas")
    if "rotacion_copas" in cfg and rotacion is not None:
        if not isinstance(rotacion, list):
            errs.append('config/config.json: "rotacion_copas" debe ser una lista [ ... ].')
        else:
            marcadores_prov = ("id_real_", "placeholder", "todo")
            for idx_rot, tramo in enumerate(rotacion, 1):
                if not isinstance(tramo, dict):
                    errs.append(f'config/config.json: rotacion_copas[{idx_rot}] debe ser un objeto JSON.')
                    continue
                ini_raw = tramo.get("inicio")
                fin_raw = tramo.get("fin")
                ini_dt = _parsear_fecha_utc_iso(ini_raw) if isinstance(ini_raw, str) else None
                fin_dt = _parsear_fecha_utc_iso(fin_raw) if isinstance(fin_raw, str) else None
                if ini_dt is None:
                    errs.append(f'config/config.json: rotacion_copas[{idx_rot}].inicio no es una fecha ISO válida ({ini_raw!r}).')
                if fin_dt is None:
                    errs.append(f'config/config.json: rotacion_copas[{idx_rot}].fin no es una fecha ISO válida ({fin_raw!r}).')
                if ini_dt is not None and fin_dt is not None and ini_dt >= fin_dt:
                    errs.append(f'config/config.json: rotacion_copas[{idx_rot}] tiene inicio >= fin ({ini_raw!r} >= {fin_raw!r}).')

                copas_tramo = tramo.get("copas")
                if not isinstance(copas_tramo, list) or not copas_tramo or not all(isinstance(c, str) and c.strip() for c in copas_tramo):
                    errs.append(f'config/config.json: rotacion_copas[{idx_rot}].copas debe ser una lista no vacía de textos.')
                    continue
                for copa_raw in copas_tramo:
                    copa_low = copa_raw.strip().lower()
                    if any(mk in copa_low for mk in marcadores_prov):
                        errs.append(f'config/config.json: rotacion_copas[{idx_rot}].copas contiene un marcador provisional ({copa_raw!r}).')
                    elif _normalizar_slug_copa(copa_raw) in LIGAS_PRINCIPALES:
                        errs.append(f'config/config.json: "{copa_raw}" en rotacion_copas[{idx_rot}] es una liga principal.')


def _validar_lista_eventos(eventos, etiqueta_archivo, lista_errores=None, lista_avisos=None, *, ahora_utc=None):
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    if not isinstance(eventos, list):
        errs.append(f"{etiqueta_archivo}: debe ser una lista [ ... ].")
        return
    ref_fecha = (ahora_utc or datetime.now(timezone.utc)).date()
    estricto_ev = globals().get('_STRICT_EVENTS', False)
    provisionales = 0
    ids_vistos = {}
    for i, ev in enumerate(eventos, 1):
        et = f"{etiqueta_archivo}, evento #{i}"
        if not isinstance(ev, dict):
            errs.append(f"{et}: debe ser un objeto {{ ... }}.")
            continue

        titulo_ref = ev.get("titulo") if isinstance(ev.get("titulo"), str) and ev["titulo"].strip() else "?"
        if "id" in ev:
            if not isinstance(ev["id"], str) or not ev["id"].strip():
                errs.append(f"{et} ({titulo_ref}): «id» debe ser un texto no vacío.")
            else:
                ev_id = ev["id"].strip()
                if ev_id in ids_vistos:
                    errs.append(
                        f"{et} ({titulo_ref}): «id» duplicado ({ev_id!r}, ya usado en evento #{ids_vistos[ev_id]})."
                    )
                else:
                    ids_vistos[ev_id] = i

        for campo in CAMPOS_OBLIGATORIOS_EVENTO:
            if campo not in ev:
                errs.append(f"{et} ({titulo_ref}): falta el campo obligatorio «{campo}».")

        for campo_texto in ("titulo", "descripcion"):
            if campo_texto in ev and (not isinstance(ev[campo_texto], str) or not ev[campo_texto].strip()):
                errs.append(f"{et} ({titulo_ref}): «{campo_texto}» debe ser un texto no vacío.")

        if "tipo" in ev:
            tipo_val = ev["tipo"]
            if not isinstance(tipo_val, str) or tipo_val != tipo_val.strip() or tipo_val not in TIPOS_EVENTO_VALIDOS:
                errs.append(
                    f"{et} ({titulo_ref}): «tipo» no válido {tipo_val!r} "
                    f"(permitidos: {', '.join(TIPOS_EVENTO_VALIDOS)})."
                )

        for campo in CAMPOS_BOOL_EVENTO:
            if campo in ev and not isinstance(ev[campo], bool):
                errs.append(
                    f"{et} ({titulo_ref}): «{campo}» debe ser el booleano true o false "
                    f"(sin comillas), recibido {ev[campo]!r}."
                )

        inicio_ok = isinstance(ev.get("inicio"), str) and bool(ev["inicio"].strip())
        fin_ok = isinstance(ev.get("fin"), str) and bool(ev["fin"].strip())
        for campo_fecha, ok in (("inicio", inicio_ok), ("fin", fin_ok)):
            if campo_fecha in ev and not ok:
                errs.append(f"{et} ({titulo_ref}): «{campo_fecha}» debe ser un texto de fecha no vacío.")

        ini = fecha(ev["inicio"], et, lista_errores=errs) if inicio_ok else None
        fin = fecha(ev["fin"], et, lista_errores=errs) if fin_ok else None
        if ini and fin:
            if (ini.tzinfo is None) != (fin.tzinfo is None):
                errs.append(f"{et} ({titulo_ref}): inicio y fin mezclan fecha con y sin zona horaria.")
            elif fin < ini:
                errs.append(f"{et} ({titulo_ref}): «fin» es anterior a «inicio».")

        todo_el_dia = ev.get("todo_el_dia")
        if isinstance(todo_el_dia, bool):
            patron_esperado = _FECHA_SOLO_DIA_RE if todo_el_dia else _FECHA_CON_HORA_RE
            formato_msg = "AAAA-MM-DD (solo fecha)" if todo_el_dia else "AAAA-MM-DDTHH:MM (fecha con hora)"
            if inicio_ok and not patron_esperado.match(ev["inicio"].strip()):
                errs.append(
                    f"{et} ({titulo_ref}): «inicio» ({ev['inicio']!r}) no coincide con todo_el_dia={todo_el_dia!r}; "
                    f"usa {formato_msg}."
                )
            if fin_ok and not patron_esperado.match(ev["fin"].strip()):
                errs.append(
                    f"{et} ({titulo_ref}): «fin» ({ev['fin']!r}) no coincide con todo_el_dia={todo_el_dia!r}; "
                    f"usa {formato_msg}."
                )

        for campo_lista in CAMPOS_LISTA_EVENTO_OPCIONALES:
            if campo_lista in ev:
                val_lista = ev[campo_lista]
                if not isinstance(val_lista, list) or not all(isinstance(x, str) and bool(x.strip()) for x in val_lista):
                    errs.append(f"{et} ({titulo_ref}): «{campo_lista}» debe ser una lista de textos no vacíos.")

        if "estado" in ev:
            est_val = ev["estado"]
            if not isinstance(est_val, str) or est_val not in ESTADOS_EVENTO_VALIDOS:
                errs.append(
                    f"{etiqueta_archivo if False else et} ({titulo_ref}): «estado» no válido {est_val!r} "
                    f"(permitidos: {', '.join(ESTADOS_EVENTO_VALIDOS)})."
                )
            elif est_val == "provisional":
                provisionales += 1

        if "fuente_url" in ev:
            url_ok, url_msg = validar_url_fuente_evento(ev["fuente_url"])
            if not url_ok:
                errs.append(f"{et} ({titulo_ref}): «fuente_url» no válida ({url_msg}).")
        if ev.get("estado") == "confirmado" and not str(ev.get("fuente_url") or "").strip():
            errs.append(f"{et} ({titulo_ref}): un evento con estado 'confirmado' requiere «fuente_url» no vacía.")
        elif ev.get("estado") == "provisional" and not str(ev.get("fuente_url") or "").strip() and not str(ev.get("fuente_secundaria_url") or "").strip():
            avs.append(f"{et} ({titulo_ref}): evento provisional sin «fuente_url» ni «fuente_secundaria_url».")

        if "fuente_secundaria_url" in ev:
            sec_ok, sec_msg = validar_url_fuente_evento(ev["fuente_secundaria_url"])
            if not sec_ok:
                errs.append(f"{et} ({titulo_ref}): «fuente_secundaria_url» no válida ({sec_msg}).")

        meta_errs, meta_avs = validar_metadatos_evento(ev)
        for msg in meta_errs:
            errs.append(f"{et} ({titulo_ref}): {msg}")
        for msg in meta_avs:
            avs.append(f"{et} ({titulo_ref}): {msg}")

        if "ultima_revision" in ev:
            rev_ok, rev_msg = validar_ultima_revision_evento(ev["ultima_revision"])
            if not rev_ok:
                errs.append(f"{et} ({titulo_ref}): «ultima_revision» no válida ({rev_msg}).")
        if ev.get("estado") == "confirmado" and not str(ev.get("ultima_revision") or "").strip():
            errs.append(f"{et} ({titulo_ref}): un evento con estado 'confirmado' requiere «ultima_revision» no vacía.")
        if ev.get("estado") == "provisional" and "revisado_el" in ev:
            rev_el = str(ev.get("revisado_el") or "").strip()
            rev_el_ok, rev_el_msg = validar_ultima_revision_evento(rev_el)
            if not rev_el_ok:
                errs.append(f"{et} ({titulo_ref}): «revisado_el» no válida ({rev_el_msg}).")
            elif rev_el:
                try:
                    dt_rev_el = datetime.strptime(rev_el, "%Y-%m-%d").date()
                    dias_rev = (ref_fecha - dt_rev_el).days
                    if dias_rev > 7:
                        exc_rev = str(ev.get("excepcion_revision") or "").strip()
                        evento_pasado = fin is not None and fin.date() < ref_fecha
                        dest = errs if (estricto_ev and not exc_rev and not evento_pasado) else avs
                        nota_exc = f" [Excepción: {exc_rev}]" if exc_rev else ""
                        nota_pasado = " [Evento pasado: no bloquea]" if evento_pasado else ""
                        rango_txt = f"{ev.get('inicio', '?')} → {ev.get('fin', '?')}"
                        dest.append(
                            f"{et} ({titulo_ref}, {rango_txt}): evento provisional tiene {dias_rev} días desde «revisado_el» ({rev_el}, > 7 días).{nota_exc}{nota_pasado}"
                        )
                except ValueError:
                    pass

    if provisionales > 0:
        avs.append(
            f"{etiqueta_archivo}: {provisionales} evento(s) con estado 'provisional' pendientes de confirmación."
        )


def validar_eventos(config_dir=CONFIG_DIR, lista_errores=None, lista_avisos=None):
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    ruta = Path(config_dir) / "eventos.json"
    if not ruta.exists():
        avs.append("config/eventos.json no existe: el calendario saldrá vacío.")
    else:
        eventos = cargar_json(ruta, "config/eventos.json", lista_errores=errs)
        if eventos is not None:
            _validar_lista_eventos(eventos, "config/eventos.json", lista_errores=errs, lista_avisos=avs)

    ruta_borrador = Path(config_dir) / "eventos_borrador.json"
    if ruta_borrador.exists():
        borrador = cargar_json(ruta_borrador, "config/eventos_borrador.json", lista_errores=errs)
        if borrador is not None:
            _validar_lista_eventos(borrador, "config/eventos_borrador.json", lista_errores=errs, lista_avisos=avs)


def validar_guias(config_dir=CONFIG_DIR, lista_errores=None, lista_avisos=None):
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    ruta = Path(config_dir) / "guias.json"
    if not ruta.is_file():
        errs.append("config/guias.json: no existe.")
        return []
    guias = cargar_json(ruta, "config/guias.json", lista_errores=errs)
    if guias is None:
        return []
    if not isinstance(guias, list) or not guias:
        errs.append("config/guias.json: debe ser una lista no vacía de guías.")
        return []
    slugs_vistos = set()
    for idx, g in enumerate(guias, 1):
        et = f"config/guias.json guía #{idx}"
        if not isinstance(g, dict):
            errs.append(f"{et}: debe ser un objeto JSON.")
            continue
        slug = g.get("slug")
        if not isinstance(slug, str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            errs.append(f"{et}: «slug» inválido ({slug!r}).")
        elif slug in slugs_vistos:
            errs.append(f"{et}: «slug» duplicado ({slug!r}).")
        else:
            slugs_vistos.add(slug)
        for campo in ("titulo", "descripcion", "resumen"):
            if not isinstance(g.get(campo), str) or not g[campo].strip():
                errs.append(f"{et}: falta o está vacío el campo «{campo}».")
        secciones = g.get("secciones")
        if not isinstance(secciones, list) or not secciones:
            errs.append(f"{et}: «secciones» debe ser una lista no vacía.")
        enlaces = g.get("enlaces")
        if not isinstance(enlaces, list) or not enlaces:
            errs.append(f"{et}: «enlaces» debe ser una lista no vacía.")
        f_pub = g.get("fecha_publicacion")
        f_act = g.get("fecha_actualizacion")
        for k, v in (("fecha_publicacion", f_pub), ("fecha_actualizacion", f_act)):
            if not isinstance(v, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v):
                errs.append(f"{et}: «{k}» inválida o faltante ({v!r}, usa YYYY-MM-DD).")
        if isinstance(f_pub, str) and isinstance(f_act, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", f_pub) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", f_act) and f_act < f_pub:
            errs.append(f"{et}: «fecha_actualizacion» ({f_act}) no puede ser anterior a «fecha_publicacion» ({f_pub}).")
    return guias


def validar_equipos_destacados(
    config_dir=CONFIG_DIR,
    pvpoke_dir=PVPOKE_DIR,
    lista_errores=None,
    lista_avisos=None,
    *,
    ahora_utc=None,
    strict_editorial=None,
):
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    estricto_ed = globals().get("_STRICT_EDITORIAL", False) if strict_editorial is None else bool(strict_editorial)
    ref_fecha = (ahora_utc or datetime.now(timezone.utc)).date()
    ruta = Path(config_dir) / "equipos_destacados.json"
    if not ruta.is_file():
        errs.append("config/equipos_destacados.json: no existe.")
        return []
    equipos = cargar_json(ruta, "config/equipos_destacados.json", lista_errores=errs)
    if equipos is None:
        return []
    if not isinstance(equipos, list) or not equipos:
        errs.append("config/equipos_destacados.json: debe ser una lista no vacía.")
        return []

    gm_path = Path(pvpoke_dir) / "gamemaster.json"
    pk_idx, mv_idx = None, None
    if gm_path.is_file():
        gm_obj = cargar_json(gm_path, str(gm_path), lista_errores=[])
        pk_idx, mv_idx = _construir_indice_jugables(gm_obj)

    cfg_p = Path(config_dir) / "config.json"
    cfg_o = cargar_json(cfg_p, str(cfg_p), lista_errores=[]) if cfg_p.is_file() else {}
    copas_ok = {c for c in ((cfg_o or {}).get("copas_activas") or []) if isinstance(c, str) and c.strip()}
    for tramo in ((cfg_o or {}).get("rotacion_copas") or []):
        if isinstance(tramo, dict):
            copas_ok.update(c for c in (tramo.get("copas") or []) if isinstance(c, str) and c.strip())
    ligas_ok = {"super", "ultra", "master"} | copas_ok
    for idx, eq in enumerate(equipos, 1):
        titulo_eq = eq.get("titulo") if isinstance(eq, dict) and isinstance(eq.get("titulo"), str) and eq.get("titulo").strip() else "?"
        et = f"config/equipos_destacados.json equipo #{idx} ({titulo_eq})"
        if not isinstance(eq, dict):
            errs.append(f"config/equipos_destacados.json equipo #{idx}: debe ser un objeto JSON.")
            continue
        lg = eq.get("liga")
        if lg not in ligas_ok:
            errs.append(f"{et}: «liga» inválida ({lg!r}); permitidas: {', '.join(sorted(ligas_ok))}.")
        for campo in ("titulo", "descripcion", "coste_estimado", "fecha_actualizacion"):
            if not isinstance(eq.get(campo), str) or not eq[campo].strip():
                errs.append(f"{et}: falta o está vacío el campo «{campo}».")
        f_act_raw = eq.get("fecha_actualizacion")
        if isinstance(f_act_raw, str) and f_act_raw.strip():
            try:
                dt_act = datetime.strptime(f_act_raw.strip()[:10], "%Y-%m-%d").date()
                dias_eq = (ref_fecha - dt_act).days
                if dias_eq > 7:
                    dest_ed = errs if estricto_ed else avs
                    dest_ed.append(
                        f"{et}: «fecha_actualizacion» ({f_act_raw.strip()}) tiene {dias_eq} días (> 7 días) y requiere revisión editorial."
                    )
            except ValueError:
                errs.append(f"{et}: «fecha_actualizacion» inválida ({f_act_raw!r}); usa formato AAAA-MM-DD.")
        pks = eq.get("pokemon")
        if not isinstance(pks, list) or len(pks) != 3:
            errs.append(f"{et}: «pokemon» debe tener exactamente 3 especies.")
            continue
        for p_idx, mon in enumerate(pks, 1):
            if not isinstance(mon, dict):
                errs.append(f"{et} Pokémon #{p_idx}: debe ser un objeto JSON.")
                continue
            sid = mon.get("id")
            pk_entry = None
            if not isinstance(sid, str) or not sid.strip():
                errs.append(f"{et} Pokémon #{p_idx}: falta «id».")
            elif pk_idx is not None:
                if sid not in pk_idx:
                    errs.append(f"{et} Pokémon #{p_idx}: especie «{sid}» no existe en gamemaster.json.")
                else:
                    pk_entry = pk_idx[sid]
            if not isinstance(mon.get("rol"), str) or not mon["rol"].strip():
                errs.append(f"{et} Pokémon #{p_idx}: falta «rol».")
            extras_mv = set()
            if isinstance(pk_entry, dict):
                extras_mv.update(m for m in (pk_entry.get("eliteMoves") or []) if isinstance(m, str))
                extras_mv.update(m for m in (pk_entry.get("legacyMoves") or []) if isinstance(m, str))
            fast_legales = (
                {m for m in (pk_entry.get("fastMoves") or []) if isinstance(m, str)} | extras_mv
                if isinstance(pk_entry, dict) else None
            )
            charged_legales = (
                {m for m in (pk_entry.get("chargedMoves") or []) if isinstance(m, str)} | extras_mv
                if isinstance(pk_entry, dict) else None
            )
            fm = mon.get("fastMove")
            if not isinstance(fm, str) or not fm.strip():
                errs.append(f"{et} Pokémon #{p_idx}: falta «fastMove».")
            elif mv_idx is not None and fm not in mv_idx:
                errs.append(f"{et} Pokémon #{p_idx}: fastMove «{fm}» no existe en gamemaster.json.")
            elif fast_legales is not None and fm not in fast_legales:
                errs.append(f"{et} Pokémon #{p_idx}: fastMove «{fm}» no es compatible con «{sid}» según gamemaster.json.")
            cm_list = mon.get("chargedMoves")
            if not isinstance(cm_list, list) or not (1 <= len(cm_list) <= 2):
                errs.append(f"{et} Pokémon #{p_idx}: «chargedMoves» debe tener 1 o 2 movimientos.")
            elif mv_idx is not None:
                for cm in cm_list:
                    if cm not in mv_idx:
                        errs.append(f"{et} Pokémon #{p_idx}: chargedMove «{cm}» no existe en gamemaster.json.")
                    elif charged_legales is not None and cm not in charged_legales:
                        errs.append(f"{et} Pokémon #{p_idx}: chargedMove «{cm}» no es compatible con «{sid}» según gamemaster.json.")
    return equipos


def _resolver_copas_activas(base, cfg, lista_errores=None, lista_avisos=None):
    """Determina la lista de copas activas con la misma resolución y política que build_data.py."""
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    r = _MOD_FORMATS_PHP.leer_y_resolver_copas_activas(cfg, base, root_dir=ROOT)
    if r["error_fatal"]:
        errs.append(r["error_fatal"])
    else:
        avs.extend(r["advertencias_cli"])
    return r["copas"]


def _parsear_fecha_utc_iso(valor):
    if not isinstance(valor, str) or not valor.strip():
        return None
    texto = valor.strip()
    if texto.endswith("Z"):
        texto = texto[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(texto)
    except ValueError:
        return None
    if dt.tzinfo is None:
        return None
    return dt.astimezone(timezone.utc)


def validar_metadatos_pvpoke(
    pvpoke_dir=PVPOKE_DIR,
    *,
    estricto=False,
    lista_errores=None,
    lista_avisos=None,
    ahora_utc=None,
):
    """Valida esquema, cantidad mínima de formatos y antigüedad máxima de `metadatos_pvpoke.json`."""
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    ruta = Path(pvpoke_dir) / METADATOS_PVPOKE_ARCHIVO
    etiqueta = f"{Path(pvpoke_dir).name}/{METADATOS_PVPOKE_ARCHIVO}"
    if not ruta.exists():
        msg = f"{etiqueta}: no existe todavía."
        if estricto:
            errs.append(f"{msg} Se requieren metadatos válidos de PvPoke antes de compilar.")
        else:
            avs.append(f"{msg} (Aviso informativo local; en CI se exige trazabilidad de PvPoke).")
        return None

    meta = cargar_json(ruta, etiqueta, encoding="utf-8-sig", lista_errores=errs)
    if meta is None:
        return None
    if not isinstance(meta, dict):
        errs.append(f"{etiqueta}: debe ser un objeto JSON {{ ... }}.")
        return None

    requeridos = ("fecha_descarga_utc", "commit_sha", "estado", "formatos_validos", "origen_formatos")
    for campo in requeridos:
        if campo not in meta:
            errs.append(f"{etiqueta}: falta el campo obligatorio «{campo}».")

    if "fecha_descarga_utc" in meta:
        dt_descarga = _parsear_fecha_utc_iso(meta["fecha_descarga_utc"])
        if dt_descarga is None:
            errs.append(f"{etiqueta}: «fecha_descarga_utc» debe ser ISO-8601 con zona horaria UTC.")
        else:
            ref_utc = ahora_utc or datetime.now(timezone.utc)
            dias = (ref_utc - dt_descarga).total_seconds() / 86400.0
            if dias < -0.05:
                errs.append(f"{etiqueta}: «fecha_descarga_utc» ({meta['fecha_descarga_utc']}) está en el futuro.")
            elif dias > MAX_DIAS_RESPALDO_PVPOKE:
                avs.append(
                    f"{etiqueta}: los datos de PvPoke tienen {dias:.1f} días de antigüedad "
                    f"(umbral: {MAX_DIAS_RESPALDO_PVPOKE} días; descarga: {meta['fecha_descarga_utc']})."
                )

    if "commit_sha" in meta:
        sha = meta["commit_sha"]
        if not isinstance(sha, str) or not sha.strip() or (
            sha.strip() != "desconocido" and not re.fullmatch(r"[0-9a-fA-F]{7,40}", sha.strip())
        ):
            errs.append(f"{etiqueta}: «commit_sha» inválido ({sha!r}).")

    if "estado" in meta and meta["estado"] not in ESTADOS_METADATOS_PVPOKE:
        errs.append(
            f"{etiqueta}: «estado» inválido ({meta['estado']!r}); permitidos: {', '.join(ESTADOS_METADATOS_PVPOKE)}."
        )

    fv = meta.get("formatos_validos")
    if "formatos_validos" in meta:
        if isinstance(fv, bool) or not isinstance(fv, int) or fv < MIN_FORMATOS_VALIDOS_PVPOKE:
            errs.append(
                f"{etiqueta}: «formatos_validos» debe ser un entero >= {MIN_FORMATOS_VALIDOS_PVPOKE} (recibido: {fv!r})."
            )

    if "origen_formatos" in meta and meta["origen_formatos"] not in ORIGENES_FORMATOS_PVPOKE:
        errs.append(
            f"{etiqueta}: «origen_formatos» inválido ({meta['origen_formatos']!r}); "
            f"permitidos: {', '.join(ORIGENES_FORMATOS_PVPOKE)}."
        )

    if meta.get("estado") == "cache_respaldo":
        avs.append(
            f"{etiqueta}: usando respaldo en caché de PvPoke (descarga: {meta.get('fecha_descarga_utc')}, "
            f"commit: {meta.get('commit_sha')})."
        )
    if meta.get("origen_formatos") and meta.get("origen_formatos") != "formats.php":
        avs.append(
            f"{etiqueta}: origen de formatos es «{meta.get('origen_formatos')}» en lugar de «formats.php»."
        )
    return meta


def _consultar_commit_pvpoke_api(timeout=10):
    """Consulta el último commit de pvpoke/pvpoke usando GITHUB_TOKEN si está disponible."""
    url = "https://api.github.com/repos/pvpoke/pvpoke/commits?per_page=1"
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "VivreGO-Build/1.0",
    }
    token = (os.environ.get("GITHUB_TOKEN") or "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = Request(url, headers=headers)
    try:
        with urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if isinstance(data, list) and data and isinstance(data[0], dict):
            sha = data[0].get("sha")
            if isinstance(sha, str) and re.fullmatch(r"[0-9a-fA-F]{7,40}", sha.strip()):
                return sha.strip()
    except (HTTPError, URLError, TimeoutError, OSError, ValueError):
        pass
    return "desconocido"


def _diagnosticar_formatos_en_dir(base_dir, config_dir=CONFIG_DIR):
    cfg = cargar_json(Path(config_dir) / "config.json", "config/config.json", encoding="utf-8-sig", lista_errores=[])
    if not isinstance(cfg, dict):
        cfg = {}
    cfg_diag = {**cfg, "modo": "auto"}
    r = _MOD_FORMATS_PHP.leer_y_resolver_copas_activas(cfg_diag, base_dir, root_dir=ROOT)
    n_formatos = len(r.get("formatos") or [])
    origen = "copas_activas" if r.get("uso_respaldo") else "formats.php"
    return n_formatos, origen, r


def escribir_metadatos_pvpoke(estado, pvpoke_dir=PVPOKE_DIR, config_dir=CONFIG_DIR):
    """Genera o actualiza `datos_pvpoke/metadatos_pvpoke.json` preservando fecha/commit en `cache_respaldo`."""
    if estado not in ESTADOS_METADATOS_PVPOKE:
        raise ValueError(f"Estado inválido: {estado!r}")
    pvpoke_dir = Path(pvpoke_dir)
    ruta_meta = pvpoke_dir / METADATOS_PVPOKE_ARCHIVO
    n_formatos, origen, _ = _diagnosticar_formatos_en_dir(pvpoke_dir, config_dir=config_dir)

    if estado == "descarga_directa":
        payload = {
            "fecha_descarga_utc": datetime.now(timezone.utc).isoformat(),
            "commit_sha": _consultar_commit_pvpoke_api(),
            "estado": "descarga_directa",
            "formatos_validos": n_formatos,
            "origen_formatos": origen,
        }
    else:
        errs_prev = []
        prev = cargar_json(ruta_meta, str(ruta_meta), encoding="utf-8-sig", lista_errores=errs_prev)
        if not isinstance(prev, dict) or errs_prev:
            raise RuntimeError(
                "No existe `datos_pvpoke/metadatos_pvpoke.json` válido en la caché para usar respaldo."
            )
        # Regla crítica: en cache_respaldo nunca se reinician fecha_descarga_utc ni commit_sha.
        payload = {
            "fecha_descarga_utc": prev.get("fecha_descarga_utc"),
            "commit_sha": prev.get("commit_sha") or "desconocido",
            "estado": "cache_respaldo",
            "formatos_validos": n_formatos,
            "origen_formatos": origen,
        }

    pvpoke_dir.mkdir(parents=True, exist_ok=True)
    ruta_meta.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return payload


def _construir_indice_jugables(gm_obj):
    if not isinstance(gm_obj, dict):
        return None, None
    raw_pk = gm_obj.get("pokemon")
    raw_mv = gm_obj.get("moves")
    if not isinstance(raw_pk, list) or not isinstance(raw_mv, list):
        return None, None
    pk = {p.get("speciesId"): p for p in raw_pk if isinstance(p, dict) and p.get("speciesId")}
    mv = {m.get("moveId") for m in raw_mv if isinstance(m, dict) and m.get("moveId")}
    return pk, mv


def _contar_jugables(ruta_rk, pk, mv, inelegibles=frozenset()):
    if pk is None or mv is None:
        n = len_lista(ruta_rk)
        return n if n is not None else 0
    try:
        arr = json.loads(Path(ruta_rk).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return 0
    if not isinstance(arr, list):
        return 0
    ok = 0
    for r in arr:
        if not isinstance(r, dict):
            continue
        sid = r.get("speciesId")
        p = pk.get(sid)
        if not p or sid in inelegibles or p.get("released") is False:
            continue
        ms = r.get("moveset", [])
        if not isinstance(ms, list) or not ms or ms[0] not in mv:
            continue
        ok += 1
    return ok


def validar_copas(base, pk_idx=None, mv_idx=None, config_dir=CONFIG_DIR, lista_errores=None, lista_avisos=None):
    """Cada copa activa (manual o detectada por formats.php) debe existir en rankings/,
    con datos legibles, tal como la reconoce build_data.py."""
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    idx_pk = _PK_IDX if pk_idx is None else pk_idx
    idx_mv = _MV_IDX if mv_idx is None else mv_idx
    try:
        cfg = json.loads((Path(config_dir) / "config.json").read_text(encoding="utf-8-sig"))
        if not isinstance(cfg, dict):
            return
    except (OSError, ValueError, TypeError):
        return

    copas = _resolver_copas_activas(base, cfg, lista_errores=errs, lista_avisos=avs)
    raiz = Path(base) / "rankings"
    if not raiz.is_dir():
        return
    carpetas = {}
    for d in raiz.iterdir():
        if d.is_dir() and d.name != "all":
            carpetas[_normalizar_slug_copa(d.name)] = {
                pc: d / "overall" / f"rankings-{pc}.json"
                for pc in PC_SOPORTADOS
                if (d / "overall" / f"rankings-{pc}.json").exists()
            }
    disponibles = ", ".join(sorted(k for k, v in carpetas.items() if v)) or "ninguna"
    copas_rotacion = []
    for tramo in (cfg.get("rotacion_copas") or []):
        if isinstance(tramo, dict) and isinstance(tramo.get("copas"), list):
            for c_rot in tramo["copas"]:
                if isinstance(c_rot, str) and c_rot.strip() and c_rot.strip() not in copas_rotacion:
                    copas_rotacion.append(c_rot.strip())

    for copa in list(copas) + [c for c in copas_rotacion if c not in copas]:
        slug = _normalizar_slug_copa(copa)
        if slug in LIGAS_PRINCIPALES:
            errs.append(f'config/config.json: "{copa}" es una liga principal (siempre activa); quítala de copas_activas.')
            continue
        candidatos = list(carpetas.get(slug, {}).values())
        if not candidatos:
            m = re.fullmatch(r"(.+)_(\d+)", slug)
            if m:
                ruta = carpetas.get(m.group(1), {}).get(int(m.group(2)))
                candidatos = [ruta] if ruta else []
        if not candidatos:
            errs.append(
                f'Copa activa "{copa}" no existe en rankings/ con un PC soportado '
                f"{PC_SOPORTADOS} (¿typo, falta en ignorar_copas o PvPoke la retiró?). Disponibles: {disponibles}."
            )
        elif not any(_contar_jugables(c, idx_pk, idx_mv) > 0 for c in candidatos):
            errs.append(f'Copa activa "{copa}" existe en rankings/ pero su ranking está vacío o ilegible.')


def validar_datos(base, ruta_gm, config_dir=CONFIG_DIR, lista_errores=None, lista_avisos=None):
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    base = Path(base)
    gm = cargar_json(ruta_gm, "gamemaster.json", encoding="utf-8-sig", lista_errores=errs)
    pk_idx, mv_idx = _construir_indice_jugables(gm)
    if lista_errores is None and lista_avisos is None:
        global _PK_IDX, _MV_IDX
        _PK_IDX, _MV_IDX = pk_idx, mv_idx

    if isinstance(gm, dict):
        for clave in ("pokemon", "moves"):
            if not isinstance(gm.get(clave), list) or len(gm[clave]) < 100:
                errs.append(f'gamemaster.json: «{clave}» ausente o sospechosamente corto (¿descarga truncada?).')
    elif gm is not None:
        errs.append("gamemaster.json: se esperaba un objeto JSON.")

    raiz = base / "rankings"
    if not raiz.is_dir():
        errs.append(f"{raiz}: no existe.")
        return

    for pc in PC_LIGAS_PRINCIPALES:
        ruta = raiz / "all" / "overall" / f"rankings-{pc}.json"
        if not ruta.exists():
            errs.append(f"rankings/all/overall/rankings-{pc}.json: no existe.")
            continue
        n = len_lista(ruta)
        if n is None:
            errs.append(f"rankings/all/overall/rankings-{pc}.json: ilegible o no es una lista.")
        elif n < MIN_POKEMON_LIGA:
            errs.append(f"rankings/all/overall/rankings-{pc}.json: solo {n} entradas (¿descarga truncada?).")
        elif isinstance(gm, dict):
            inelig_key = _INELEGIBLE_POR_PC.get(pc)
            inelig_raw = gm.get(inelig_key, []) if inelig_key else []
            inelig = set(inelig_raw) if isinstance(inelig_raw, list) else frozenset()
            if _contar_jugables(ruta, pk_idx, mv_idx, inelig) == 0:
                errs.append(f"rankings/all/overall/rankings-{pc}.json: no tiene especies jugables frente a gamemaster.json.")

    archivos = sorted(raiz.glob("*/*/rankings-*.json"))
    if len(archivos) < 3:
        errs.append(f"rankings/: solo {len(archivos)} archivos de ranking; se esperaban muchos más.")
    ilegibles = [f for f in archivos if len_lista(f) is None]
    if ilegibles:
        ejemplos = ", ".join(str(f.relative_to(base)) for f in ilegibles[:8])
        resto = f" (y {len(ilegibles) - 8} más)" if len(ilegibles) > 8 else ""
        errs.append(
            f"rankings/: {len(ilegibles)} archivo(s) ilegible(s) o que no son lista "
            f"(¿descarga truncada?): {ejemplos}{resto}."
        )

    validar_copas(base, pk_idx=pk_idx, mv_idx=mv_idx, config_dir=config_dir, lista_errores=errs, lista_avisos=avs)

    cfg_check = cargar_json(Path(config_dir) / "config.json", "config/config.json", encoding="utf-8-sig", lista_errores=[])
    if isinstance(cfg_check, dict) and str(cfg_check.get("modo") or "manual").strip().lower() == "auto":
        n_formatos, origen_fmt, res_fmt = _diagnosticar_formatos_en_dir(base, config_dir=config_dir)
        if n_formatos < MIN_FORMATOS_VALIDOS_PVPOKE or origen_fmt != "formats.php":
            motivo = res_fmt.get("motivo") or f"solo {n_formatos} formatos válidos"
            errs.append(
                f"{base.name}/formats.php: solo contiene {n_formatos} formatos válidos "
                f"(mínimo requerido: {MIN_FORMATOS_VALIDOS_PVPOKE}; motivo: {motivo})."
            )

    if not (base / "training").is_dir() or not any((base / "training").rglob("*.json")):
        avs.append("training/ ausente o vacío: el analizador de meta usará lo que haya (es opcional).")


def validar_calculadora_iv(lista_errores=None, lista_avisos=None):
    """Ejecuta `node --test tests/test_calculadora_iv.mjs` cuando Node.js está disponible (obligatorio en CI)."""
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    if not TEST_CALCULADORA_IV.is_file():
        errs.append(f"Falta la suite de pruebas de la Calculadora IV ({TEST_CALCULADORA_IV}).")
        return
    node_bin = shutil.which("node")
    en_ci = os.environ.get("CI") == "true" or os.environ.get("GITHUB_ACTIONS") == "true"
    if not node_bin:
        msg = "No se encontró Node.js (`node`) para ejecutar tests/test_calculadora_iv.mjs."
        if en_ci:
            errs.append(msg)
        else:
            avs.append(f"{msg} (En local es opcional si no tienes Node.js instalado; en CI es obligatorio).")
        return
    try:
        res = subprocess.run(
            [node_bin, "--test", str(TEST_CALCULADORA_IV)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=120,
        )
    except OSError as exc:
        errs.append(f"No se pudo ejecutar `node --test tests/test_calculadora_iv.mjs`: {exc}.")
        return
    except subprocess.TimeoutExpired:
        errs.append("Tiempo de espera agotado al ejecutar `node --test tests/test_calculadora_iv.mjs`.")
        return
    if res.returncode != 0:
        detalle = (res.stderr or res.stdout or "").strip()
        errs.append(f"Fallaron las pruebas de la Calculadora IV (`node --test tests/test_calculadora_iv.mjs`):\n{detalle}")


def _validar_plantilla(tpl_path, lista_errores=None, lista_avisos=None):
    """Marcadores obligatorios, módulos CSS/JS fuente y alineación de mapas de tipos."""
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    try:
        txt = tpl_path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as exc:
        errs.append(f"{tpl_path.name}: no se pudo leer ({exc}).")
        return

    for mk_asset in (ASSET_CSS_MARKER, ASSET_JS_MARKER):
        if mk_asset not in txt:
            errs.append(f"{tpl_path.name}: falta el marcador de asset modular {mk_asset}.")
    if "<style>" in txt:
        errs.append(f"{tpl_path.name}: conserva un bloque <style> inline en lugar de usar scripts/styles/.")

    modulos = leer_modulos_frontend(tpl_path.parent)
    if not modulos["css_files"]:
        errs.append(f"No se encontraron módulos CSS en {modulos['styles_dir']}.")
    else:
        for css_file in modulos["css_files"]:
            if css_file.stat().st_size == 0:
                errs.append(f"El módulo CSS {css_file} está vacío.")
    if not modulos["js_files"]:
        errs.append(f"No se encontraron módulos JS en {modulos['js_dir']}.")
    else:
        for js_file in modulos["js_files"]:
            if js_file.stat().st_size == 0:
                errs.append(f"El módulo JS {js_file} está vacío.")
    if not (modulos["js_dir"] / "06-iv-calculator.js").is_file():
        errs.append("Falta el módulo fuente scripts/js/06-iv-calculator.js requerido por tests/test_calculadora_iv.mjs.")

    fuente_completa = txt + "\n" + modulos["js_txt"]
    for mk in MARCADORES_PLANTILLA_REQUERIDOS:
        if mk not in fuente_completa:
            errs.append(f"{tpl_path.name}/js: falta el marcador obligatorio {mk}.")
    for mk in MARCADORES_JSON_OPCIONALES:
        if mk not in fuente_completa:
            avs.append(f"{tpl_path.name}/js: no contiene {mk}; usará solo sus valores por defecto internos.")
    for nombre_js, esperado, etiqueta in (("TN", TIPOS_ES, "traducciones de tipos"), ("TC", TIPOS_COLOR, "colores de tipos")):
        m = re.search(rf"const\s+{nombre_js}\s*=\s*(?:Object\.assign\s*\(\s*)?\{{(.*?)\}}", fuente_completa, re.S)
        if not m:
            avs.append(f"{tpl_path.name}/js: no se encontró el mapa {nombre_js} para comparar las {etiqueta}.")
            continue
        en_plantilla = {
            (k1 or k2): val
            for k1, k2, val in re.findall(r"""(?:['"](\w+)['"]|(\w+))\s*:\s*['"]([^'"]*)['"]""", m.group(1))
        }
        if en_plantilla != esperado:
            difs = sorted(k for k in set(en_plantilla) | set(esperado) if en_plantilla.get(k) != esperado.get(k))
            errs.append(
                f"{tpl_path.name}/js: el mapa {nombre_js} no coincide con shared_config ({etiqueta}); "
                f"revisa: {', '.join(difs)}."
            )


class _GridSSRParser(HTMLParser):
    """Extrae el contenido interno exacto de `<div id="grid">` respetando divs anidados."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.found = False
        self._depth = 0
        self._chunks = []

    def handle_starttag(self, tag, attrs):
        t = tag.lower()
        if self._depth > 0:
            if t == "div":
                self._depth += 1
            self._chunks.append(self.get_starttag_text() or f"<{tag}>")
        elif t == "div":
            attr_map = {k.lower(): v for k, v in attrs if k}
            if attr_map.get("id") == "grid":
                self.found = True
                self._depth = 1

    def handle_startendtag(self, tag, attrs):
        if self._depth > 0:
            self._chunks.append(self.get_starttag_text() or f"<{tag}/>")

    def handle_endtag(self, tag):
        if self._depth > 0:
            if tag.lower() == "div":
                self._depth -= 1
                if self._depth == 0:
                    return
            self._chunks.append(f"</{tag}>")

    def handle_data(self, data):
        if self._depth > 0:
            self._chunks.append(data)

    def handle_entityref(self, name):
        if self._depth > 0:
            self._chunks.append(f"&{name};")

    def handle_charref(self, name):
        if self._depth > 0:
            self._chunks.append(f"&#{name};")

    @property
    def inner_html(self):
        return "".join(self._chunks)


def _carpeta_copa_esperada(lg_key, meta):
    """Alinea la carpeta esperada `dist/copa-<slug>/` con la convención de `build_data`."""
    if isinstance(meta, dict):
        url_meta = meta.get("url")
        if isinstance(url_meta, str) and url_meta.strip():
            limpio_url = url_meta.strip().strip("/")
            if limpio_url.startswith("copa-"):
                slug_url = _normalizar_slug_copa(limpio_url[len("copa-"):])
                if slug_url:
                    return f"copa-{slug_url}"
    slug_limpio = _normalizar_slug_copa(str(lg_key))
    return f"copa-{slug_limpio}" if slug_limpio else ""


def _extraer_extra_leagues_desde_html(html_txt):
    m_boot = re.search(r"\bwindow\.__VIVREGO_BOOT__\s*=\s*", html_txt)
    if m_boot:
        boot_obj, _ = json.JSONDecoder().raw_decode(html_txt, m_boot.end())
        if isinstance(boot_obj, dict) and isinstance(boot_obj.get("extraLeagues"), dict):
            return boot_obj["extraLeagues"]
        raise ValueError("window.__VIVREGO_BOOT__.extraLeagues no es un objeto JSON.")
    m_extra = re.search(r"\bconst\s+EXTRA_LEAGUES\s*=\s*", html_txt)
    if not m_extra:
        raise ValueError("No se encontró `window.__VIVREGO_BOOT__` ni `const EXTRA_LEAGUES`.")
    pos = m_extra.end()
    if "/*__LEAGUE_META__*/" in html_txt or html_txt[pos:].lstrip().startswith("/*__LEAGUE_META__*/"):
        raise ValueError("El marcador /*__LEAGUE_META__*/{} quedó sin sustituir.")
    extra_leagues, _ = json.JSONDecoder().raw_decode(html_txt, pos)
    if not isinstance(extra_leagues, dict):
        raise ValueError("EXTRA_LEAGUES no es un objeto JSON.")
    return extra_leagues


def _validar_assets_html(html_txt, etiqueta, prefijo_esperado, dist_dir, errs):
    if "/* CALCULADORA DE RANGO PVP" in html_txt or "const CPI=" in html_txt:
        errs.append(f"{etiqueta}: conserva el bloque <script> monolítico inline.")
    m_css = re.search(r'<link\s+rel=["\']stylesheet["\']\s+href=["\']([^"\']+)["\']', html_txt, re.I)
    m_js = re.search(r'<script\s+defer\s+src=["\']([^"\']+)["\']', html_txt, re.I)
    for m, ext in ((m_css, ".css"), (m_js, ".js")):
        if not m:
            errs.append(f"{etiqueta}: falta referencia externa a app.<hash>{ext}.")
            continue
        href = m.group(1).strip()
        if not href.startswith(prefijo_esperado):
            errs.append(f"{etiqueta}: ruta inesperada para {ext}: {href!r} (se esperaba {prefijo_esperado}...).")
            continue
        nombre = href[len(prefijo_esperado):]
        if not re.fullmatch(rf"app\.[0-9a-f]{{8}}{re.escape(ext)}", nombre):
            errs.append(f"{etiqueta}: nombre de asset inesperado para {ext}: {nombre!r} (se esperaba app.<8hex>{ext}).")
            continue
        ruta_asset = Path(dist_dir) / "assets" / nombre
        if not ruta_asset.is_file() or ruta_asset.stat().st_size == 0:
            errs.append(f"{etiqueta}: falta o está vacío el asset referenciado {ruta_asset}.")


def _validar_seo_urls_html(html_txt, etiqueta, errs):
    canonical_url = None
    for pat, nombre in (
        (r'<link\s+rel=["\']canonical["\']\s+href=["\']([^"\']*)["\']', "canonical"),
        (r'<meta\s+property=["\']og:url["\']\s+content=["\']([^"\']*)["\']', "og:url"),
    ):
        m = re.search(pat, html_txt, re.I)
        if not m:
            errs.append(f"{etiqueta}: falta etiqueta {nombre}.")
            continue
        url = m.group(1).strip()
        if not url.startswith("https://") or "//" in url[len("https://"):]:
            errs.append(f"{etiqueta}: {nombre} debe ser URL absoluta https:// sin dobles barras (recibido: {url!r}).")
        elif nombre == "canonical":
            canonical_url = url

    m_tw = re.search(r'<meta\s+name=["\']twitter:card["\']\s+content=["\']([^"\']*)["\']', html_txt, re.I)
    if not m_tw or m_tw.group(1).strip() != "summary_large_image":
        errs.append(f"{etiqueta}: falta meta twitter:card='summary_large_image'.")

    for pat, nombre in (
        (r'<meta\s+property=["\']og:image["\']\s+content=["\']([^"\']*)["\']', "og:image"),
        (r'<meta\s+name=["\']twitter:image["\']\s+content=["\']([^"\']*)["\']', "twitter:image"),
    ):
        m_img = re.search(pat, html_txt, re.I)
        if not m_img:
            errs.append(f"{etiqueta}: falta etiqueta {nombre}.")
            continue
        img_url = m_img.group(1).strip()
        if not img_url.startswith("https://") or not img_url.endswith("/assets/og-vivrego.png"):
            errs.append(f"{etiqueta}: {nombre} debe apuntar a https://.../assets/og-vivrego.png (recibido: {img_url!r}).")

    m_title = re.search(r"<title>(.*?)</title>", html_txt, re.S | re.I)
    if not m_title or not m_title.group(1).strip():
        errs.append(f"{etiqueta}: falta <title> no vacío.")

    h1_matches = re.findall(r"<h1(?:\s[^>]*)?>(.*?)</h1>", html_txt, re.S | re.I)
    if len(h1_matches) != 1 or not re.sub(r"<[^>]+>", "", h1_matches[0]).strip():
        errs.append(f"{etiqueta}: debe contener exactamente un <h1> no vacío (encontrados: {len(h1_matches)}).")
    elif "Pokémon GO en español: eventos, IV y rankings." in h1_matches[0]:
        errs.append(f"{etiqueta}: conserva el <h1> genérico antiguo.")

    jsonld_blocks = re.findall(
        r'<script\s+type=["\']application/ld\+json["\']\s*>(.*?)</script>',
        html_txt,
        re.S | re.I,
    )
    if not jsonld_blocks:
        errs.append(f"{etiqueta}: falta bloque <script type=\"application/ld+json\">.")
        return canonical_url

    tipos_encontrados = set()
    for idx_ld, raw_ld in enumerate(jsonld_blocks, 1):
        try:
            parsed_ld = json.loads(raw_ld)
        except ValueError as exc:
            errs.append(f"{etiqueta}: bloque JSON-LD #{idx_ld} inválido ({exc}).")
            continue
        if isinstance(parsed_ld, dict):
            if isinstance(parsed_ld.get("@type"), str):
                tipos_encontrados.add(parsed_ld["@type"])
            if isinstance(parsed_ld.get("@graph"), list):
                for item_ld in parsed_ld["@graph"]:
                    if isinstance(item_ld, dict) and isinstance(item_ld.get("@type"), str):
                        tipos_encontrados.add(item_ld["@type"])

    if etiqueta == "dist/index.html":
        for req_type in ("WebSite", "WebApplication"):
            if req_type not in tipos_encontrados:
                errs.append(f"{etiqueta}: JSON-LD debe incluir el tipo '{req_type}'.")
    elif etiqueta == "dist/guias/index.html":
        for req_type in ("CollectionPage", "BreadcrumbList"):
            if req_type not in tipos_encontrados:
                errs.append(f"{etiqueta}: JSON-LD debe incluir el tipo '{req_type}'.")
    elif etiqueta.startswith("dist/guias/"):
        for req_type in ("Article", "BreadcrumbList"):
            if req_type not in tipos_encontrados:
                errs.append(f"{etiqueta}: JSON-LD debe incluir el tipo '{req_type}'.")
    elif etiqueta.startswith(("dist/copa-", "dist/liga-", "dist/pokemon/", "dist/cambios-temporada/", "dist/movimientos/")):
        if "BreadcrumbList" not in tipos_encontrados:
            errs.append(f"{etiqueta}: JSON-LD debe incluir el tipo 'BreadcrumbList'.")
    elif etiqueta.startswith("dist/") and etiqueta.endswith("/index.html"):
        for req_type in ("WebApplication", "BreadcrumbList"):
            if req_type not in tipos_encontrados:
                errs.append(f"{etiqueta}: JSON-LD debe incluir el tipo '{req_type}'.")
    return canonical_url


def _validar_enlaces_profundidad2(html_txt, etiqueta, page_dir, dist_dir, errs):
    """Comprueba que todos los href/src internos en rutas de profundidad 2 existan en dist/."""
    for attr_val in re.findall(r'(?:href|src)=["\']([^"\']+)["\']', html_txt, re.I):
        val = attr_val.strip()
        if not val or val.startswith(("#", "http://", "https://", "mailto:", "data:", "javascript:")):
            continue
        clean = val.split("#", 1)[0].split("?", 1)[0]
        if not clean:
            continue
        if clean.startswith("/"):
            rel = clean.lstrip("/")
            if not rel:
                target = dist_dir / "index.html"
            elif rel.endswith("/"):
                target = dist_dir / rel / "index.html"
            else:
                target = dist_dir / rel
                if not target.is_file():
                    target = dist_dir / rel / "index.html"
            if not target.is_file():
                errs.append(f"{etiqueta}: enlace interno roto ({val!r}).")
        else:
            target = (page_dir / clean).resolve()
            if not target.is_file():
                errs.append(f"{etiqueta}: recurso relativo inexistente ({val!r}).")


def validar_dist(dist_dir=DIST_DIR, lista_errores=None, lista_avisos=None):
    """Verificación post-build sobre dist/:
    1. La cantidad (y claves) de dist/data/liga_*.json coincide con EXTRA_LEAGUES en dist/index.html.
    2. Ningún archivo dist/copa-*/index.html tiene el contenedor <div id="grid"></div> vacío.
    """
    errs, avs = _resolver_destino_listas(lista_errores, lista_avisos)
    dist_dir = Path(dist_dir)
    if not dist_dir.is_dir():
        errs.append(f"dist/: no existe la carpeta de salida ({dist_dir}). Ejecuta build_data.py primero.")
        return

    index_html_path = dist_dir / "index.html"
    data_dir = dist_dir / "data"

    if not index_html_path.is_file():
        errs.append(f"dist/index.html: no existe ({index_html_path}).")
        return
    if not data_dir.is_dir():
        errs.append(f"dist/data/: no existe ({data_dir}).")
        return

    try:
        index_html = index_html_path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError) as exc:
        errs.append(f"dist/index.html: no se pudo leer ({exc}).")
        return

    extra_leagues = None
    try:
        extra_leagues = _extraer_extra_leagues_desde_html(index_html)
    except ValueError as exc:
        errs.append(f"dist/index.html: {exc}")
    else:
        archivos_liga = sorted(data_dir.glob("liga_*.json"))
        claves_esperadas = set(LIGAS_PRINCIPALES) | set(extra_leagues.keys())
        claves_archivos = {f.stem[len("liga_"):] for f in archivos_liga}

        if len(archivos_liga) != len(claves_esperadas):
            errs.append(
                f"dist/: discrepancia de ligas/copas — hay {len(archivos_liga)} archivo(s) "
                f"dist/data/liga_*.json pero {len(claves_esperadas)} esperada(s) "
                f"({len(LIGAS_PRINCIPALES)} principales + {len(extra_leagues)} en EXTRA_LEAGUES)."
            )
        faltan_json = sorted(claves_esperadas - claves_archivos)
        sobran_json = sorted(claves_archivos - claves_esperadas)
        if faltan_json:
            errs.append(
                f"dist/data/: faltan archivos liga_*.json esperados: {', '.join(faltan_json)}."
            )
        if sobran_json:
            errs.append(
                f"dist/data/: archivos liga_*.json residuales no referenciados: {', '.join(sobran_json)}."
            )
        for f_liga in archivos_liga:
            items_liga = cargar_json(f_liga, f"dist/data/{f_liga.name}", lista_errores=errs)
            if not isinstance(items_liga, list) or not items_liga:
                errs.append(f"dist/data/{f_liga.name}: JSON inválido, no es una lista o está vacío.")
                continue
            for idx_mon, mon in enumerate(items_liga, 1):
                lvl_val = mon.get("l") if isinstance(mon, dict) else None
                if isinstance(lvl_val, bool) or not isinstance(lvl_val, (int, float)) or not (1 <= float(lvl_val) <= 51):
                    errs.append(
                        f"dist/data/{f_liga.name} entrada #{idx_mon} ({mon.get('i') if isinstance(mon, dict) else '?'}): "
                        f"«l» debe ser numérico entre 1 y 51 (recibido: {lvl_val!r})."
                    )

    assets_dir = dist_dir / "assets"
    css_assets = [p for p in assets_dir.glob("app.*.css") if p.is_file() and p.stat().st_size > 0] if assets_dir.is_dir() else []
    js_assets = [p for p in assets_dir.glob("app.*.js") if p.is_file() and p.stat().st_size > 0] if assets_dir.is_dir() else []
    if not css_assets:
        errs.append("dist/assets/: falta archivo no vacío app.<hash>.css.")
    if not js_assets:
        errs.append("dist/assets/: falta archivo no vacío app.<hash>.js.")
    og_dist = assets_dir / "og-vivrego.png"
    if not og_dist.is_file() or og_dist.stat().st_size == 0:
        errs.append("dist/assets/og-vivrego.png: no existe o está vacío.")

    eventos_dist_path = data_dir / "eventos.json"
    if not eventos_dist_path.is_file():
        errs.append("dist/data/eventos.json: no existe.")
    else:
        eventos_dist = cargar_json(eventos_dist_path, "dist/data/eventos.json", lista_errores=errs)
        if eventos_dist is not None:
            _validar_lista_eventos(eventos_dist, "dist/data/eventos.json", lista_errores=errs)

    if "/*__PVPOKE_META__*/" in index_html:
        errs.append("dist/index.html: el marcador /*__PVPOKE_META__*/{} quedó sin reemplazar.")
    _validar_assets_html(index_html, "dist/index.html", "./assets/", dist_dir, errs)
    canonicals_vistos = {}
    idx_canon = _validar_seo_urls_html(index_html, "dist/index.html", errs)
    if idx_canon:
        canonicals_vistos[idx_canon] = "dist/index.html"
    ruta_meta_dist = data_dir / METADATOS_PVPOKE_ARCHIVO
    if not ruta_meta_dist.is_file():
        errs.append(f"dist/data/{METADATOS_PVPOKE_ARCHIVO}: no existe.")
    else:
        meta_dist = cargar_json(ruta_meta_dist, f"dist/data/{METADATOS_PVPOKE_ARCHIVO}", lista_errores=errs)
        if meta_dist is not None and not isinstance(meta_dist, dict):
            errs.append(f"dist/data/{METADATOS_PVPOKE_ARCHIVO}: debe ser un objeto JSON.")

    ruta_dex_dist = data_dir / "dex.json"
    dex_ids = set()
    dex_dist = None
    if ruta_dex_dist.is_file():
        dex_dist = cargar_json(ruta_dex_dist, "dist/data/dex.json", lista_errores=errs)
        if isinstance(dex_dist, list):
            dex_ids = {row[0] for row in dex_dist if isinstance(row, list) and row and isinstance(row[0], str)}
            incompletas = []
            for idx_fila, row in enumerate(dex_dist, 1):
                if not isinstance(row, list) or len(row) < 7:
                    incompletas.append((f"#{idx_fila}", ["estructura"]))
                    continue
                sid = row[0] if isinstance(row[0], str) and row[0].strip() else f"#{idx_fila}"
                faltan = []
                tipos = row[6]
                if not isinstance(tipos, list) or not [t for t in tipos if isinstance(t, str) and t.strip()]:
                    faltan.append("tipo")
                stats = row[2:5]
                if not all(isinstance(x, (int, float)) and not isinstance(x, bool) and x > 0 for x in stats):
                    faltan.append("stats")
                ataques = row[5] if len(row) > 5 and isinstance(row[5], list) else []
                fast_ok = len(ataques) > 0 and isinstance(ataques[0], list) and any(ataques[0])
                charged_ok = len(ataques) > 1 and isinstance(ataques[1], list) and any(ataques[1])
                if not (fast_ok or charged_ok):
                    faltan.append("ataques")
                if faltan:
                    incompletas.append((sid, faltan))
            if incompletas:
                muestra = ", ".join(f"{sid} ({'/'.join(f)})" for sid, f in incompletas[:10])
                extra = f" (+{len(incompletas) - 10} más)" if len(incompletas) > 10 else ""
                avs.append(f"dist/data/dex.json: {len(incompletas)} ficha(s) incompleta(s): {muestra}{extra}.")

    ruta_moves_meta_dist = data_dir / "moves_meta.json"
    moves_meta_ids = set()
    moves_meta_names = set()
    if not ruta_moves_meta_dist.is_file():
        errs.append("dist/data/moves_meta.json: no existe.")
    else:
        mm_dist = cargar_json(ruta_moves_meta_dist, "dist/data/moves_meta.json", lista_errores=errs)
        if isinstance(mm_dist, dict):
            moves_meta_ids = set(mm_dist.keys())
            moves_meta_names = {
                mv.get("n")
                for mv in mm_dist.values()
                if isinstance(mv, dict) and isinstance(mv.get("n"), str) and mv.get("n").strip()
            }
        elif mm_dist is not None:
            errs.append("dist/data/moves_meta.json: debe ser un objeto JSON { ... }.")

    if isinstance(dex_dist, list) and moves_meta_ids:
        for idx_dex, row in enumerate(dex_dist, 1):
            if not isinstance(row, list) or len(row) < 6 or not isinstance(row[5], list) or len(row[5]) != 2:
                continue
            sid_dex = row[0] if row else f"#{idx_dex}"
            for mid in list(row[5][0] or []) + list(row[5][1] or []):
                if mid not in moves_meta_ids:
                    errs.append(f"dist/data/dex.json ({sid_dex}): movimiento {mid!r} no existe en moves_meta.json.")

    if isinstance(extra_leagues, dict):
        for f_liga in sorted(data_dir.glob("liga_*.json")):
            slug_l = f_liga.stem[len("liga_"):]
            items_l = cargar_json(f_liga, f"dist/data/{f_liga.name}", lista_errores=[])
            if not isinstance(items_l, list):
                continue
            if slug_l in ("super", "ultra", "master", "1500", "2500", "10000"):
                if len(items_l) < 100:
                    errs.append(
                        f"dist/data/{f_liga.name}: solo tiene {len(items_l)} especies (mínimo requerido para liga abierta: 100)."
                    )
            elif extra_leagues.get(slug_l, {}).get("active"):
                if len(items_l) < 20:
                    errs.append(
                        f"dist/data/{f_liga.name}: copa activa con solo {len(items_l)} especies (mínimo requerido: 20)."
                    )
            if moves_meta_names:
                for idx_m, mon in enumerate(items_l, 1):
                    if not isinstance(mon, dict):
                        continue
                    f_mv = mon.get("f")
                    if isinstance(f_mv, dict) and isinstance(f_mv.get("n"), str) and f_mv["n"] not in moves_meta_names:
                        errs.append(
                            f"dist/data/{f_liga.name} entrada #{idx_m} ({mon.get('i', '?')}): movimiento rápido {f_mv['n']!r} no existe en moves_meta.json."
                        )
                    for cmv in mon.get("m") or []:
                        if isinstance(cmv, dict) and isinstance(cmv.get("n"), str) and cmv["n"] not in moves_meta_names:
                            errs.append(
                                f"dist/data/{f_liga.name} entrada #{idx_m} ({mon.get('i', '?')}): movimiento cargado {cmv['n']!r} no existe en moves_meta.json."
                            )

    ruta_meta_teams_dist = data_dir / "meta_teams.json"
    if not ruta_meta_teams_dist.is_file():
        errs.append("dist/data/meta_teams.json: no existe.")
    else:
        mt_dist = cargar_json(ruta_meta_teams_dist, "dist/data/meta_teams.json", lista_errores=errs)
        if mt_dist is not None and not isinstance(mt_dist, dict):
            errs.append("dist/data/meta_teams.json: debe ser un objeto JSON { ... }.")
        elif isinstance(mt_dist, dict):
            for lg_key, equipos in mt_dist.items():
                if not isinstance(equipos, list):
                    errs.append(f"dist/data/meta_teams.json[{lg_key!r}]: debe ser una lista de equipos.")
                    continue
                for idx_eq, eq in enumerate(equipos, 1):
                    ids_eq = eq.get("ids") if isinstance(eq, dict) else None
                    if (
                        not isinstance(ids_eq, list)
                        or len(ids_eq) != 3
                        or len(set(ids_eq)) != 3
                        or not all(isinstance(sid, str) and bool(sid.strip()) for sid in ids_eq)
                    ):
                        errs.append(
                            f"dist/data/meta_teams.json[{lg_key!r}] equipo #{idx_eq}: «ids» debe tener 3 speciesId distintos."
                        )
                    elif dex_ids and not all(sid in dex_ids for sid in ids_eq):
                        faltantes = [sid for sid in ids_eq if sid not in dex_ids]
                        errs.append(
                            f"dist/data/meta_teams.json[{lg_key!r}] equipo #{idx_eq}: speciesId inexistente(s) en dex.json: {', '.join(faltantes)}."
                        )

    carpetas_copa = sorted(d for d in dist_dir.glob("copa-*") if d.is_dir())
    if isinstance(extra_leagues, dict):
        for lg_key, meta in extra_leagues.items():
            if not isinstance(meta, dict):
                errs.append(f"dist/index.html: metadatos inválidos para '{lg_key}' en extraLeagues.")
                continue
            cp_lim = meta.get("cpLimit")
            if isinstance(cp_lim, bool) or not isinstance(cp_lim, int) or cp_lim <= 0:
                errs.append(f"dist/index.html: '{lg_key}' debe incluir cpLimit entero positivo.")
            if meta.get("status") not in ("activa", "historica"):
                errs.append(f"dist/index.html: '{lg_key}' debe tener status 'activa' o 'historica'.")
            if meta.get("source") != "PvPoke":
                errs.append(f"dist/index.html: '{lg_key}' debe tener source 'PvPoke'.")
            if not isinstance(meta.get("updatedAt"), str) or not meta["updatedAt"].strip():
                errs.append(f"dist/index.html: '{lg_key}' debe incluir updatedAt no vacío.")
            if not isinstance(meta.get("versionRef"), str) or not meta["versionRef"].strip():
                errs.append(f"dist/index.html: '{lg_key}' debe incluir versionRef no vacío.")
            if meta.get("isCup") and meta.get("active"):
                carpeta_esp = _carpeta_copa_esperada(lg_key, meta)
                if carpeta_esp and not (dist_dir / carpeta_esp).is_dir():
                    errs.append(f"dist/{carpeta_esp}/: falta carpeta estática para copa activa '{lg_key}'.")

    for copa_dir in carpetas_copa:
        copa_index = copa_dir / "index.html"
        if not copa_index.is_file():
            errs.append(f"dist/{copa_dir.name}/: falta index.html.")
            continue
        try:
            copa_html = copa_index.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as exc:
            errs.append(f"dist/{copa_dir.name}/index.html: no se pudo leer ({exc}).")
            continue

        if "__SSR_GRID__" in copa_html:
            errs.append(f"dist/{copa_dir.name}/index.html: el marcador __SSR_GRID__ quedó sin reemplazar.")
            continue
        if "/*__LEAGUE_META__*/" in copa_html:
            errs.append(f"dist/{copa_dir.name}/index.html: el marcador /*__LEAGUE_META__*/{{}} quedó sin reemplazar.")
            continue
        if "/*__TYPE_MAPS__*/" in copa_html:
            errs.append(f"dist/{copa_dir.name}/index.html: el marcador /*__TYPE_MAPS__*/{{}} quedó sin reemplazar.")
            continue
        if "/*__PVPOKE_META__*/" in copa_html:
            errs.append(f"dist/{copa_dir.name}/index.html: el marcador /*__PVPOKE_META__*/{{}} quedó sin reemplazar.")
            continue
        _validar_assets_html(copa_html, f"dist/{copa_dir.name}/index.html", "../assets/", dist_dir, errs)
        copa_canon = _validar_seo_urls_html(copa_html, f"dist/{copa_dir.name}/index.html", errs)
        if copa_canon:
            canonicals_vistos[copa_canon] = f"dist/{copa_dir.name}/index.html"

        parser = _GridSSRParser()
        parser.feed(copa_html)
        parser.close()
        if not parser.found:
            errs.append(f'dist/{copa_dir.name}/index.html: no se encontró el contenedor <div id="grid">.')
        elif not parser.inner_html.strip():
            errs.append(f'dist/{copa_dir.name}/index.html: el contenedor <div id="grid"></div> está vacío (sin SSR).')

    for lg_main in ("super", "ultra", "master"):
        lg_path = dist_dir / f"liga-{lg_main}" / "index.html"
        et_lg = f"dist/liga-{lg_main}/index.html"
        if not lg_path.is_file():
            errs.append(f"{et_lg}: falta página estática de liga principal.")
            continue
        lg_html = lg_path.read_text(encoding="utf-8")
        _validar_assets_html(lg_html, et_lg, "../assets/", dist_dir, errs)
        c_url = _validar_seo_urls_html(lg_html, et_lg, errs)
        if c_url:
            if c_url in canonicals_vistos:
                errs.append(f"{et_lg}: canonical duplicado con {canonicals_vistos[c_url]} ({c_url}).")
            else:
                canonicals_vistos[c_url] = et_lg

    for tool_slug in ("calculadora-iv", "analizador-equipos", "calculadora-tipos", "calendario-eventos"):
        tool_path = dist_dir / tool_slug / "index.html"
        et_tool = f"dist/{tool_slug}/index.html"
        if not tool_path.is_file():
            errs.append(f"{et_tool}: falta página estática de herramienta.")
            continue
        tool_html = tool_path.read_text(encoding="utf-8")
        _validar_assets_html(tool_html, et_tool, "../assets/", dist_dir, errs)
        c_url = _validar_seo_urls_html(tool_html, et_tool, errs)
        if c_url:
            if c_url in canonicals_vistos:
                errs.append(f"{et_tool}: canonical duplicado con {canonicals_vistos[c_url]} ({c_url}).")
            else:
                canonicals_vistos[c_url] = et_tool
        if '<article class="row">' in tool_html:
            errs.append(f"{et_tool}: no debe duplicar filas SSR de rankings de la portada.")

    guias_cfg = validar_guias(CONFIG_DIR, lista_errores=errs)
    guias_dir = dist_dir / "guias"
    guias_idx = guias_dir / "index.html"
    if not guias_idx.is_file():
        errs.append("dist/guias/index.html: falta índice estático de guías.")
    else:
        g_html = guias_idx.read_text(encoding="utf-8")
        if "window.__VIVREGO_BOOT__" in g_html or '<section id="view-iv"' in g_html:
            errs.append("dist/guias/index.html: debe usar plantilla ligera sin paneles SPA ni __VIVREGO_BOOT__.")
        c_url = _validar_seo_urls_html(g_html, "dist/guias/index.html", errs)
        if c_url:
            if c_url in canonicals_vistos:
                errs.append(f"dist/guias/index.html: canonical duplicado con {canonicals_vistos[c_url]} ({c_url}).")
            else:
                canonicals_vistos[c_url] = "dist/guias/index.html"

    for g in guias_cfg:
        slug_g = g.get("slug") if isinstance(g, dict) else None
        if not isinstance(slug_g, str) or not slug_g:
            continue
        art_path = guias_dir / slug_g / "index.html"
        et_art = f"dist/guias/{slug_g}/index.html"
        if not art_path.is_file():
            errs.append(f"{et_art}: falta artículo estático de guía.")
            continue
        art_html = art_path.read_text(encoding="utf-8")
        if "window.__VIVREGO_BOOT__" in art_html or '<section id="view-iv"' in art_html:
            errs.append(f"{et_art}: debe usar plantilla ligera sin paneles SPA ni __VIVREGO_BOOT__.")
        _validar_enlaces_profundidad2(art_html, et_art, art_path.parent, dist_dir, errs)
        c_url = _validar_seo_urls_html(art_html, et_art, errs)
        if c_url:
            if c_url in canonicals_vistos:
                errs.append(f"{et_art}: canonical duplicado con {canonicals_vistos[c_url]} ({c_url}).")
            else:
                canonicals_vistos[c_url] = et_art

    pk_dir = dist_dir / "pokemon"
    if not pk_dir.is_dir():
        errs.append("dist/pokemon/: no existe la carpeta de fichas estáticas de Pokémon.")
    else:
        pk_pages = sorted(pk_dir.glob("*/index.html"))
        if not pk_pages:
            errs.append("dist/pokemon/: no se generó ninguna ficha estática.")
        for pk_page in pk_pages:
            et_pk = f"dist/pokemon/{pk_page.parent.name}/index.html"
            if pk_page.parent.name.endswith(("_shadow", "-shadow")):
                errs.append(f"{et_pk}: variante Oscura no debe tener URL separada.")
            pk_html = pk_page.read_text(encoding="utf-8")
            _validar_enlaces_profundidad2(pk_html, et_pk, pk_page.parent, dist_dir, errs)
            c_url = _validar_seo_urls_html(pk_html, et_pk, errs)
            if c_url:
                if c_url in canonicals_vistos:
                    errs.append(f"{et_pk}: canonical duplicado con {canonicals_vistos[c_url]} ({c_url}).")
                else:
                    canonicals_vistos[c_url] = et_pk

    cambios_path = dist_dir / "cambios-temporada" / "index.html"
    if not cambios_path.is_file():
        errs.append("dist/cambios-temporada/index.html: falta página estática de cambios de temporada.")
    else:
        c_url = _validar_seo_urls_html(cambios_path.read_text(encoding="utf-8"), "dist/cambios-temporada/index.html", errs)
        if c_url:
            if c_url in canonicals_vistos:
                errs.append(f"dist/cambios-temporada/index.html: canonical duplicado con {canonicals_vistos[c_url]} ({c_url}).")
            else:
                canonicals_vistos[c_url] = "dist/cambios-temporada/index.html"

    for extra_json in ("equipos_destacados.json", "cambios_meta.json"):
        ej_path = data_dir / extra_json
        if not ej_path.is_file():
            errs.append(f"dist/data/{extra_json}: no existe.")

    mov_dir = dist_dir / "movimientos"
    mov_idx_path = mov_dir / "index.html"
    if not mov_idx_path.is_file():
        errs.append("dist/movimientos/index.html: falta índice estático de movimientos.")
    else:
        mov_titles = {}
        mov_descs = {}
        mov_pages = [mov_idx_path] + sorted(mov_dir.glob("*/index.html"))
        if len(mov_pages) <= 1:
            errs.append("dist/movimientos/: no se generó ninguna ficha de movimiento.")
        for mp in mov_pages:
            rel_mp = f"dist/{mp.relative_to(dist_dir).as_posix()}"
            mp_html = mp.read_text(encoding="utf-8")
            m_t = re.search(r"<title>(.*?)</title>", mp_html, re.S | re.I)
            m_d = re.search(r'<meta\s+name=["\']description["\']\s+content=["\']([^"\']+)["\']', mp_html, re.I)
            if m_t and m_t.group(1).strip():
                t_val = m_t.group(1).strip()
                if t_val in mov_titles:
                    errs.append(f"{rel_mp}: <title> duplicado con {mov_titles[t_val]} ({t_val}).")
                else:
                    mov_titles[t_val] = rel_mp
            if m_d and m_d.group(1).strip():
                d_val = m_d.group(1).strip()
                if d_val in mov_descs:
                    errs.append(f"{rel_mp}: <meta description> duplicada con {mov_descs[d_val]}.")
                else:
                    mov_descs[d_val] = rel_mp
            c_url = _validar_seo_urls_html(mp_html, rel_mp, errs)
            es_noindex = bool(re.search(r'<meta\s+name=["\']robots["\']\s+content=["\'][^"\']*noindex', mp_html, re.I))
            if c_url and not es_noindex:
                if c_url in canonicals_vistos:
                    errs.append(f"{rel_mp}: canonical duplicado con {canonicals_vistos[c_url]} ({c_url}).")
                else:
                    canonicals_vistos[c_url] = rel_mp

    sitemap_path = dist_dir / "sitemap.xml"
    if not sitemap_path.is_file():
        errs.append("dist/sitemap.xml: no existe.")
    else:
        sm_txt = sitemap_path.read_text(encoding="utf-8")
        locs = re.findall(r"<loc>([^<]+)</loc>", sm_txt)
        if len(locs) != len(set(locs)):
            errs.append("dist/sitemap.xml: contiene URLs duplicadas.")
        locs_set = set(locs)
        for c_url, origin in canonicals_vistos.items():
            if c_url not in locs_set:
                errs.append(f"dist/sitemap.xml: falta URL canónica de {origin} ({c_url}).")

    presupuestos = [("index.html", 120_000), ("assets/app.*.css", 100_000), ("assets/app.*.js", 450_000)]
    for patron_p, max_bytes in presupuestos:
        for p_item in dist_dir.glob(patron_p):
            if p_item.is_file() and p_item.stat().st_size > max_bytes:
                rel_p = p_item.relative_to(dist_dir).as_posix()
                errs.append(f"dist/{rel_p}: supera presupuesto de tamano ({p_item.stat().st_size} B > {max_bytes} B).")

    enlaces_vistos = {}
    for html_f in sorted(dist_dir.rglob("*.html")):
        rel_h = html_f.relative_to(dist_dir).as_posix()
        txt_h = html_f.read_text(encoding="utf-8")
        for href_m in re.findall('\\bhref=["\'](/[^"\'#?]*)(?:[?#][^"\']*)?["\']', txt_h, re.I):
            if href_m.startswith("//"):
                continue
            enlaces_vistos.setdefault(href_m, rel_h)
    for href_ruta, origen_h in sorted(enlaces_vistos.items()):
        sub = href_ruta.lstrip("/")
        if not sub:
            ok_dest = (dist_dir / "index.html").is_file()
        else:
            cand = dist_dir / sub
            ok_dest = cand.is_file() or (cand / "index.html").is_file()
        if not ok_dest:
            errs.append(f"dist/{origen_h}: enlace interno roto '{href_ruta}'.")

    for archivo_dist in sorted(dist_dir.rglob("*")):
        if not archivo_dist.is_file():
            continue
        ext = archivo_dist.suffix.lower()
        rel = archivo_dist.relative_to(dist_dir).as_posix()
        if ext == ".json":
            try:
                with archivo_dist.open("r", encoding="utf-8") as fh:
                    json.load(fh)
            except (OSError, UnicodeDecodeError, ValueError) as exc:
                errs.append(f"dist/{rel}: JSON inválido ({exc}).")
        if ext in _DIST_EXTENSIONES_TEXTO:
            try:
                contenido = archivo_dist.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError) as exc:
                errs.append(f"dist/{rel}: no se pudo leer para revisar marcadores de conflicto ({exc}).")
                continue
            for num_linea, linea in enumerate(contenido.splitlines(), 1):
                if _CONFLICTO_GIT_LINEA_RE.match(linea.rstrip("\r")):
                    errs.append(f"dist/{rel}:{num_linea}: contiene marcador de conflicto de Git ({linea!r}).")
                    break
        if ext == ".html":
            sin_scripts = _SCRIPT_TAG_RE.sub("", contenido)
            m_llaves = _MARCADOR_LLAVES_RE.search(sin_scripts)
            if m_llaves:
                errs.append(f"dist/{rel}: contiene marcador de plantilla sin sustituir ({m_llaves.group(0)}).")
            for mk_html in _MARCADORES_HTML_RESIDUALES:
                if mk_html in sin_scripts:
                    errs.append(f"dist/{rel}: contiene marcador de plantilla sin sustituir ({mk_html}).")
            m_t = re.search(r"<title>(.*?)</title>", contenido, re.S | re.I)
            if not m_t or not m_t.group(1).strip():
                errs.append(f"dist/{rel}: falta <title> no vacío.")
            m_c = re.search(r'<link\s+rel=["\']canonical["\']\s+href=["\']([^"\']+)["\']', contenido, re.I)
            if not m_c or not m_c.group(1).strip().startswith("https://"):
                errs.append(f"dist/{rel}: falta <link rel=\"canonical\"> válido.")


def main():
    errs, avs = _reiniciar_estado_validacion()
    args = sys.argv[1:]
    check_dist = "--check-dist" in args
    strict_pvpoke = "--strict-pvpoke" in args
    strict_events = "--strict-events" in args
    strict_editorial = "--strict-editorial" in args
    globals()["_STRICT_EVENTS"] = strict_events
    globals()["_STRICT_EDITORIAL"] = strict_editorial
    pos_args = [a for a in args if a not in ("--check-dist", "--strict-pvpoke", "--strict-events", "--strict-editorial")]

    if not pos_args and check_dist:
        modo = "dist"
        validar_dist(DIST_DIR, lista_errores=errs, lista_avisos=avs)
    else:
        modo = pos_args[0] if pos_args else "fuentes"
        if modo == "escribir-metadatos":
            if len(pos_args) < 2:
                errs.append("Uso: validar.py escribir-metadatos <descarga_directa|cache_respaldo>")
            else:
                try:
                    info = escribir_metadatos_pvpoke(pos_args[1], pvpoke_dir=PVPOKE_DIR, config_dir=CONFIG_DIR)
                    print(json.dumps(info, ensure_ascii=False))
                    validar_metadatos_pvpoke(PVPOKE_DIR, estricto=True, lista_errores=errs, lista_avisos=avs)
                except (ValueError, RuntimeError) as exc:
                    errs.append(str(exc))
            for a in avs:
                print(f"::warning::{a}", file=sys.stderr)
            for e in errs:
                print(f"::error::{e}", file=sys.stderr)
            if errs:
                sys.exit(1)
            return
        if modo == "fuentes":
            validar_config(CONFIG_DIR, lista_errores=errs)
            validar_eventos(CONFIG_DIR, lista_errores=errs, lista_avisos=avs)
            validar_guias(CONFIG_DIR, lista_errores=errs, lista_avisos=avs)
            validar_equipos_destacados(CONFIG_DIR, PVPOKE_DIR, lista_errores=errs, lista_avisos=avs)
            validar_metadatos_pvpoke(PVPOKE_DIR, estricto=strict_pvpoke, lista_errores=errs, lista_avisos=avs)
            if not (ROOT / "LICENSE.txt").is_file():
                errs.append("Falta LICENSE.txt.")
            if not any((SCRIPTS_DIR / n).is_file() for n in BUILD_SCRIPT_CANDIDATES):
                errs.append(f"Falta el script de build (scripts/{' o scripts/'.join(BUILD_SCRIPT_CANDIDATES)}).")
            tpl_path = next((SCRIPTS_DIR / n for n in TEMPLATE_CANDIDATES if (SCRIPTS_DIR / n).is_file()), None)
            if tpl_path is None:
                errs.append(f"Falta plantilla HTML en scripts/ (probadas: {', '.join(TEMPLATE_CANDIDATES)}).")
            else:
                _validar_plantilla(tpl_path, lista_errores=errs, lista_avisos=avs)
        elif modo == "pvpoke":
            if len(pos_args) < 2:
                errs.append("Uso: validar.py pvpoke <carpeta_datos> [--check-dist]")
            else:
                origen = Path(pos_args[1])
                validar_datos(origen, origen / "gamemaster.json", config_dir=CONFIG_DIR, lista_errores=errs, lista_avisos=avs)
        elif modo == "proyecto":
            validar_eventos(CONFIG_DIR, lista_errores=errs, lista_avisos=avs)
            validar_guias(CONFIG_DIR, lista_errores=errs, lista_avisos=avs)
            validar_equipos_destacados(CONFIG_DIR, PVPOKE_DIR, lista_errores=errs, lista_avisos=avs)
            validar_datos(PVPOKE_DIR, PVPOKE_DIR / "gamemaster.json", config_dir=CONFIG_DIR, lista_errores=errs, lista_avisos=avs)
            validar_metadatos_pvpoke(PVPOKE_DIR, estricto=strict_pvpoke, lista_errores=errs, lista_avisos=avs)
            tpl_path = next((SCRIPTS_DIR / n for n in TEMPLATE_CANDIDATES if (SCRIPTS_DIR / n).is_file()), None)
            if tpl_path is None:
                errs.append(f"Falta plantilla HTML en scripts/ (probadas: {', '.join(TEMPLATE_CANDIDATES)}).")
            else:
                _validar_plantilla(tpl_path, lista_errores=errs, lista_avisos=avs)
            validar_calculadora_iv(lista_errores=errs, lista_avisos=avs)
        else:
            errs.append(f"Modo desconocido: {modo}")

        if check_dist:
            validar_dist(DIST_DIR, lista_errores=errs, lista_avisos=avs)

    for a in avs:
        print(f"::warning::{a}")
    for e in errs:
        print(f"::error::{e}")
    if errs:
        print(f"\nValidación FALLIDA ({len(errs)} error/es). No se publica nada.")
        sys.exit(1)
    etiqueta_ok = f"{modo} + --check-dist" if (check_dist and modo != "dist") else modo
    print(f"Validación '{etiqueta_ok}' correcta.")


if __name__ == "__main__":
    main()
