"""Consulta fuentes públicas de Pokémon GO / LeekDuck y genera un borrador para revisión manual.

Nunca sobrescribe `config/eventos.json`. Escribe:
- `config/eventos_borrador.json`
- `config/eventos_borrador_resumen.md`
- `config/eventos_borrador_resumen.json`
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import unicodedata
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
CONFIG_DIR = ROOT / "config"
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from shared_config import (  # noqa: E402
    CAMPOS_BOOL_EVENTO,
    CAMPOS_LISTA_EVENTO_OPCIONALES,
    CAMPOS_OBLIGATORIOS_EVENTO,
    COMMUNITY_HOST_RE,
    ESTADOS_EVENTO_VALIDOS,
    OFFICIAL_HOST_RE,
    TIPOS_EVENTO_VALIDOS,
    clasificar_fuente_evento,
    clasificar_nivel_confianza_evento,
    clasificar_url_fuente_evento,
    es_host_comunitario,
    es_host_oficial,
    validar_metadatos_evento,
    validar_ultima_revision_evento,
    validar_url_fuente_evento,
)

SCRAPEDDUCK_URLS = (
    "https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.min.json",
    "https://raw.githubusercontent.com/bigfoott/ScrapedDuck/data/events.json",
)
LEEKDUCK_EVENTS_URL = "https://leekduck.com/events/"
DEFAULT_TIMEOUT_SEC = 15
USER_AGENT = "VivreGO-EventosBorrador/1.0 (+https://github.com)"

_DATE_ONLY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_DATETIME_RE = re.compile(
    r"^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$",
    re.IGNORECASE,
)
# Alias separados desde shared_config: LeekDuck nunca se clasifica como fuente oficial.
_OFFICIAL_HOST_RE = OFFICIAL_HOST_RE
_COMMUNITY_HOST_RE = COMMUNITY_HOST_RE
_HTML_TAG_RE = re.compile(r"<[^>]+>")

_EVENT_TYPE_MAP = {
    "community-day": "comunidad",
    "community-day-classic": "comunidad",
    "raid-hour": "incursion",
    "raid-day": "incursion",
    "raid-weekend": "incursion",
    "raid-battles": "incursion",
    "shadow-raids": "incursion",
    "elite-raids": "incursion",
    "max-battles": "max",
    "max-monday": "max",
    "gigantamax": "max",
    "dynamax": "max",
    "pokemon-spotlight-hour": "destacada",
    "spotlight-hour": "destacada",
    "season": "temporada",
}

_TOKEN_ALIAS_BILINGUE = {
    "gigamax": "gigantamax",
    "dinamax": "dynamax",
    "alola": "alolan",
    "galar": "galarian",
    "hisui": "hisuian",
    "paldea": "paldean",
    "totem": "therian",
    "clones": "clone",
    "clon": "clone",
    "comunidad": "community",
    "eclosiones": "hatch",
    "invierno": "winter",
    "celebracion": "celebration",
    "diciembre": "december",
}

_STOP_TOKENS = frozenset({
    "de", "del", "la", "el", "los", "las", "y", "and", "the", "of", "in",
    "hora", "destacada", "spotlight", "hour", "incursiones", "incursion", "raid", "raids",
    "lunes", "monday", "combates", "combate", "battle", "battles", "max",
    "dia", "day", "especial", "special", "nuevo", "nueva", "new",
    "temporada", "season", "forma", "forme", "pokemon", "go", "jefe", "sin", "anunciar",
})


def _fetch_text(url: str, timeout: int = DEFAULT_TIMEOUT_SEC) -> tuple[str | None, str | None]:
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json,text/html"})
    try:
        with urlopen(req, timeout=timeout) as resp:
            charset = resp.headers.get_content_charset() or "utf-8"
            return resp.read().decode(charset, errors="replace"), None
    except HTTPError as exc:
        return None, f"HTTP {exc.code} al consultar {url}"
    except URLError as exc:
        return None, f"Error de red al consultar {url}: {exc.reason}"
    except TimeoutError:
        return None, f"Tiempo de espera agotado ({timeout}s) al consultar {url}"
    except OSError as exc:
        return None, f"Error de E/S al consultar {url}: {exc}"


class _LeekDuckEventsParser(HTMLParser):
    """Parser tolerante para tarjetas de eventos de leekduck.com/events/."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.items: list[dict] = []
        self._in_card = False
        self._card_depth = 0
        self._current: dict | None = None
        self._capture_tag: str | None = None
        self._buf: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs if k}
        cls = attr_map.get("class", "")
        if not self._in_card and tag.lower() == "a" and "event-item-link" in cls:
            href = attr_map.get("href", "")
            slug = href.rstrip("/").split("/")[-1] if href else ""
            self._in_card = True
            self._card_depth = 1
            self._current = {
                "eventID": slug,
                "name": "",
                "heading": attr_map.get("data-event-type", ""),
                "eventType": attr_map.get("data-event-type", ""),
                "start": attr_map.get("data-event-start", "") or attr_map.get("data-start", ""),
                "end": attr_map.get("data-event-end", "") or attr_map.get("data-end", ""),
                "link": href,
            }
            return
        if self._in_card:
            self._card_depth += 1
            if tag.lower() in ("h2", "h3", "h4"):
                self._capture_tag = "name"
                self._buf = []
            elif "event-item-heading" in cls or "heading" in cls:
                self._capture_tag = "heading"
                self._buf = []
            elif tag.lower() == "time" and self._current is not None and not self._current.get("start"):
                dt = attr_map.get("datetime", "")
                if dt:
                    self._current["start"] = dt

    def handle_endtag(self, tag: str) -> None:
        if not self._in_card:
            return
        if self._capture_tag and tag.lower() in ("h2", "h3", "h4", "p", "span", "div"):
            txt = " ".join("".join(self._buf).split())
            if txt and self._current is not None and not self._current.get(self._capture_tag):
                self._current[self._capture_tag] = txt
            self._capture_tag = None
            self._buf = []
        self._card_depth -= 1
        if self._card_depth <= 0:
            if self._current and self._current.get("name") and self._current.get("start"):
                self.items.append(self._current)
            self._in_card = False
            self._current = None

    def handle_data(self, data: str) -> None:
        if self._in_card and self._capture_tag:
            self._buf.append(data)


def _parsear_leekduck_html(html_text: str) -> list[dict]:
    parser = _LeekDuckEventsParser()
    parser.feed(html_text)
    parser.close()
    return parser.items


def _norm_key(texto: str) -> str:
    sin_tildes = unicodedata.normalize("NFKD", texto or "")
    ascii_txt = "".join(c for c in sin_tildes if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", ascii_txt.lower()).strip()


def _normalizar_id(raw_id: object, link: object = "") -> str:
    candidato = str(raw_id or "").strip()
    if not candidato and isinstance(link, str) and link.strip():
        candidato = link.strip().rstrip("/").split("/")[-1]
    slug = re.sub(r"[^a-z0-9-]+", "-", _norm_key(candidato).replace(" ", "-")).strip("-")
    return slug


def _tokens_bilingues(ev: dict) -> set[str]:
    partes = [str(ev.get("titulo") or "")]
    if isinstance(ev.get("pokemon"), list):
        partes.extend(str(p) for p in ev["pokemon"])
    if isinstance(ev.get("id"), str):
        partes.append(ev["id"])
    tokens: set[str] = set()
    for tok in _norm_key(" ".join(partes)).split():
        canon = _TOKEN_ALIAS_BILINGUE.get(tok, tok)
        if canon in _STOP_TOKENS or canon.isdigit() or len(canon) <= 1:
            continue
        tokens.add(canon)
    return tokens


def _inferir_tipo(raw: dict) -> str:
    ev_type = str(raw.get("eventType") or "").strip().lower()
    if ev_type in _EVENT_TYPE_MAP:
        return _EVENT_TYPE_MAP[ev_type]
    texto = _norm_key(f"{raw.get('eventType', '')} {raw.get('heading', '')} {raw.get('name', '')}")
    if "community day" in texto or "dia de la comunidad" in texto:
        return "comunidad"
    if "spotlight hour" in texto or "hora destacada" in texto:
        return "destacada"
    if "max battle" in texto or "max monday" in texto or "gigantamax" in texto or "dynamax" in texto or "combates max" in texto:
        return "max"
    if "raid" in texto or "incursion" in texto:
        return "incursion"
    if "season" in texto or "temporada" in texto:
        return "temporada"
    return "evento"


def _parse_fecha_fuente(valor: object) -> tuple[str | None, bool]:
    if not isinstance(valor, str):
        return None, False
    txt = valor.strip()
    if not txt:
        return None, False
    if _DATE_ONLY_RE.match(txt):
        return txt, True
    m = _DATETIME_RE.match(txt)
    if m:
        fecha_d, hhmm, ss, tz = m.group(1), m.group(2), m.group(3) or "00", m.group(4) or ""
        tz_norm = "Z" if tz.upper() == "Z" else tz
        return f"{fecha_d}T{hhmm}:{ss}{tz_norm}", False
    try:
        has_tz = bool(re.search(r"(?:Z|[+-]\d{2}:?\d{2})$", txt, re.IGNORECASE))
        dt = datetime.fromisoformat(txt.replace("Z", "+00:00").replace("z", "+00:00"))
        if has_tz:
            return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), False
        return dt.strftime("%Y-%m-%dT%H:%M:%S"), False
    except ValueError:
        return None, False


def _limpiar_texto_plano(valor: object) -> str:
    txt = _HTML_TAG_RE.sub(" ", str(valor or ""))
    return " ".join(txt.split())


def _dedup_str_list(items: list[object]) -> list[str]:
    vistos: set[str] = set()
    salida: list[str] = []
    for item in items:
        if isinstance(item, dict):
            candidato = item.get("name") or item.get("text") or item.get("title") or item.get("label") or ""
        else:
            candidato = str(item or "")
        limpio = _limpiar_texto_plano(candidato)
        if not limpio:
            continue
        clave = limpio.lower()
        if clave not in vistos:
            vistos.add(clave)
            salida.append(limpio)
    return salida


def _formatear_item_aparicion(item: object, shiny_names: set[str], *, es_jefe: bool = False) -> str:
    if isinstance(item, dict):
        nombre = _limpiar_texto_plano(
            item.get("name") or item.get("species") or item.get("pokemon") or item.get("title") or ""
        )
        can_shiny = bool(item.get("canBeShiny")) or (nombre.lower() in shiny_names)
    else:
        nombre = _limpiar_texto_plano(item)
        can_shiny = nombre.lower() in shiny_names
    if not nombre:
        return ""
    prefijo = "Jefe: " if es_jefe and not nombre.lower().startswith("jefe:") else ""
    sufijo = " (variocolor disponible)" if can_shiny and "variocolor" not in nombre.lower() else ""
    return f"{prefijo}{nombre}{sufijo}"


def _formatear_item_ataque(item: object) -> str:
    if isinstance(item, dict):
        mv = _limpiar_texto_plano(item.get("move") or item.get("name") or item.get("attack") or item.get("text") or "")
        pk = _limpiar_texto_plano(item.get("pokemon") or item.get("species") or "")
        if not mv:
            return ""
        if pk and pk.lower() not in mv.lower():
            return f"{mv} ({pk})"
        return mv
    return _limpiar_texto_plano(item)


def _construir_ventajas_utilidad(
    bonos: list[str],
    ataques: list[str],
    tipo: str,
    variocolor: bool,
) -> list[str]:
    ventajas: list[str] = list(bonos)
    if ataques:
        ventajas.append("Incluye movimiento exclusivo o destacado del evento.")
    if tipo in ("incursion", "max") and variocolor:
        ventajas.append("Jefe o encuentro principal con posibilidad de variocolor.")
    return _dedup_str_list(ventajas)


def _extraer_detalles_extradata(
    raw: dict,
    *,
    tipo: str = "evento",
) -> tuple[list[str], list[str], list[str], list[str], list[str], list[str], bool]:
    extra = raw.get("extraData")
    extra_dict = extra if isinstance(extra, dict) else {}

    pokemon_raw: list[object] = []
    apariciones_raw: list[object] = []
    jefes_raw: list[object] = []
    shiny_items_raw: list[object] = []
    ataques_raw: list[object] = []
    bonos_raw: list[object] = []
    ticket_raw: list[object] = []
    variocolor = bool(extra_dict.get("shinies"))

    for k in ("spawns", "pokemon", "eggs", "hatches", "research"):
        if isinstance(extra_dict.get(k), list):
            pokemon_raw.extend(extra_dict[k])
            apariciones_raw.extend(extra_dict[k])
    if isinstance(extra_dict.get("shinies"), list):
        shiny_items_raw.extend(extra_dict["shinies"])
        pokemon_raw.extend(extra_dict["shinies"])
    for k in ("bosses", "raids"):
        if isinstance(extra_dict.get(k), list):
            jefes_raw.extend(extra_dict[k])
            pokemon_raw.extend(extra_dict[k])
    if isinstance(extra_dict.get("bonuses"), list):
        bonos_raw.extend(extra_dict["bonuses"])

    for sec_key, sec_val in extra_dict.items():
        if not isinstance(sec_val, dict):
            continue
        if sec_val.get("canBeShiny") is True:
            variocolor = True
        if sec_key == "spotlight" and isinstance(sec_val.get("name"), str):
            spotlight_item = {"name": sec_val["name"], "canBeShiny": bool(sec_val.get("canBeShiny"))}
            pokemon_raw.append(sec_val["name"])
            apariciones_raw.append(spotlight_item)
        if isinstance(sec_val.get("bonus"), str):
            bonos_raw.append(sec_val["bonus"])
        for subk in ("spawns", "pokemon", "eggs", "hatches"):
            if isinstance(sec_val.get(subk), list):
                pokemon_raw.extend(sec_val[subk])
                apariciones_raw.extend(sec_val[subk])
        if isinstance(sec_val.get("shinies"), list):
            shiny_items_raw.extend(sec_val["shinies"])
            pokemon_raw.extend(sec_val["shinies"])
        for subk in ("bosses", "raids"):
            if isinstance(sec_val.get(subk), list):
                jefes_raw.extend(sec_val[subk])
                pokemon_raw.extend(sec_val[subk])
        for subk in ("specialattacks", "featuredMoves", "attacks", "moves"):
            if isinstance(sec_val.get(subk), list):
                ataques_raw.extend(sec_val[subk])
        for subk in ("bonuses", "features"):
            if isinstance(sec_val.get(subk), list):
                if any(tok in sec_key.lower() for tok in ("ticket", "paid", "deluxe")):
                    ticket_raw.extend(sec_val[subk])
                else:
                    bonos_raw.extend(sec_val[subk])
        if isinstance(sec_val.get("ticketBonuses"), list):
            ticket_raw.extend(sec_val["ticketBonuses"])

    if isinstance(raw.get("spawns"), list):
        pokemon_raw.extend(raw["spawns"])
        apariciones_raw.extend(raw["spawns"])
    if isinstance(raw.get("bosses"), list):
        jefes_raw.extend(raw["bosses"])
        pokemon_raw.extend(raw["bosses"])
    if isinstance(raw.get("shinies"), list):
        shiny_items_raw.extend(raw["shinies"])
        pokemon_raw.extend(raw["shinies"])
        if raw["shinies"]:
            variocolor = True
    if isinstance(raw.get("specialattacks"), list):
        ataques_raw.extend(raw["specialattacks"])
    if isinstance(raw.get("bonuses"), list):
        bonos_raw.extend(raw["bonuses"])

    shiny_names = {s.lower() for s in _dedup_str_list(shiny_items_raw)}
    if shiny_names:
        variocolor = True

    es_modo_jefe = tipo in ("incursion", "max")
    apariciones_fmt: list[object] = []
    for item in jefes_raw:
        txt = _formatear_item_aparicion(item, shiny_names, es_jefe=es_modo_jefe)
        if txt:
            apariciones_fmt.append(txt)
    for item in apariciones_raw:
        txt = _formatear_item_aparicion(item, shiny_names, es_jefe=False)
        if txt:
            apariciones_fmt.append(txt)
    for item in shiny_items_raw:
        txt = _formatear_item_aparicion(item, shiny_names, es_jefe=False)
        if txt:
            apariciones_fmt.append(txt)

    ataques_limpios = _dedup_str_list([_formatear_item_ataque(a) for a in ataques_raw])
    bonos_limpios = _dedup_str_list(bonos_raw)
    ventajas_limpias = _construir_ventajas_utilidad(bonos_limpios, ataques_limpios, tipo, variocolor)

    return (
        _dedup_str_list(pokemon_raw),
        _dedup_str_list(apariciones_fmt),
        ataques_limpios,
        bonos_limpios,
        ventajas_limpias,
        _dedup_str_list(ticket_raw),
        variocolor,
    )



_HEADINGS_GENERICOS = {
    "", "event", "events", "go battle league", "raid battles",
    "max battles", "spotlight hour", "raid hour", "community day",
}

def _traducir_titulo_es(titulo: str) -> str:
    t = " ".join(str(titulo or "").split())
    reglas = [
        (r"^Dynamax (.+?) during Max Monday$", r"Lunes Max: \1 Dinamax"),
        (r"^(.+?) in 5-star Raid Battles$", r"\1 en incursiones de 5 estrellas"),
        (r"^(.+?) in Mega Raids$", r"\1 en Megaincursiones"),
        (r"^(.+?) in Shadow Raids$", r"\1 en incursiones oscuras"),
        (r"^(.+?) Raid Hour$", r"Hora de incursiones: \1"),
        (r"^(.+?) Spotlight Hour$", r"Hora destacada: \1"),
        (r"^(.+?) Max Battle Day$", r"Día de Combates Max: \1"),
        (r"^(.+?) Super Mega Raid Day$", r"Día de Super Megaincursiones: \1"),
        (r"^(.+?) Raid Day$", r"Día de Incursiones: \1"),
        (r"^(.+?) Community Day Classic$", r"Día de la Comunidad Clásico: \1"),
        (r"^(.+?) Community Day$", r"Día de la Comunidad: \1"),
        (r"^Choose Your Path: (.+)$", r"Elige tu camino: \1"),
    ]
    for pat, repl in reglas:
        nuevo = re.sub(pat, repl, t, flags=re.IGNORECASE)
        if nuevo != t:
            return nuevo
    t = t.replace("Great League: Mega Edition", "Liga Súper: Edición Mega")
    t = t.replace("Ultra League: Mega Edition", "Liga Ultra: Edición Mega")
    t = t.replace("Master League: Mega Edition", "Liga Máster: Edición Mega")
    t = t.replace("Fighting Cup: Great League Edition", "Copa Lucha: Liga Súper")
    t = t.replace("Jungle Cup: Great League Edition", "Copa Jungla: Liga Súper")
    t = t.replace("Love Cup: Great League Edition", "Copa Amor: Liga Súper")
    t = t.replace("Mega Catch Cup: Great League Edition", "Copa Captura Mega: Liga Súper")
    t = t.replace("Master League", "Liga Máster")
    t = t.replace("Shadow ", "Oscuro: ").replace("Gigantamax", "Gigamax").replace("(Therian Formes)", "(Formas Tótem)")
    t = t.replace("[Makeup]", "[Compensación]").replace(" and ", " y ")
    t = t.replace("Día de la Comunidad: February", "Día de la Comunidad de febrero").replace("Día de Incursiones: Super Mega", "Día de Super Megaincursiones")
    if t == "Raid Day":
        t = "Día de Incursiones"
    return t


def _construir_descripcion_es(titulo: str, tipo: str, heading: str, pokemon: list, bonos: list) -> str:
    h_norm = heading.strip().lower()
    if heading and h_norm not in _HEADINGS_GENERICOS:
        return heading
    base_por_tipo = {
        "comunidad": "Día de la Comunidad de Pokémon GO con apariciones aumentadas y bonificaciones especiales.",
        "destacada": "Hora destacada semanal de Pokémon GO durante 1 hora.",
        "incursion": "Rotación o evento especial de incursiones en Pokémon GO.",
        "max": "Evento de Combates Max (Dinamax/Gigamax) en Pokémon GO.",
        "liga": "Rotación de formatos de la Liga Combates GO.",
        "temporada": "Temporada activa de Pokémon GO.",
    }
    base = base_por_tipo.get(tipo, f"Evento de Pokémon GO: {titulo}.")
    if tipo == "evento" and "liga " in titulo.lower():
        base = "Rotación de formatos de la Liga Combates GO."
    partes = [base]
    if pokemon:
        partes.append(f"Destacados: {', '.join(pokemon[:4])}.")
    if bonos:
        partes.append(f"Bonos: {', '.join(bonos[:3])}.")
    return " ".join(partes)


def normalizar_evento_externo(raw: dict) -> dict | None:
    if not isinstance(raw, dict):
        return None
    titulo = _traducir_titulo_es(" ".join(str(raw.get("name") or raw.get("title") or "").split()))
    if not titulo:
        return None

    ini_str, ini_date_only = _parse_fecha_fuente(raw.get("start"))
    if not ini_str:
        return None
    fin_str, fin_date_only = _parse_fecha_fuente(raw.get("end"))
    if not fin_str:
        fin_str, fin_date_only = ini_str, ini_date_only

    todo_el_dia = ini_date_only and fin_date_only
    if todo_el_dia:
        ini_str = ini_str[:10]
        fin_str = fin_str[:10]
    else:
        if len(ini_str) == 10:
            ini_str = f"{ini_str}T00:00:00"
        if len(fin_str) == 10:
            fin_str = f"{fin_str}T23:59:00"

    try:
        dt_ini = datetime.fromisoformat(ini_str.replace("Z", "+00:00").replace("z", "+00:00"))
        dt_fin = datetime.fromisoformat(fin_str.replace("Z", "+00:00").replace("z", "+00:00"))
    except ValueError:
        return None
    if (dt_ini.tzinfo is None) != (dt_fin.tzinfo is None):
        if dt_ini.tzinfo is not None and dt_fin.tzinfo is None and fin_str.endswith(":00"):
            fin_str = f"{fin_str}Z"
            dt_fin = datetime.fromisoformat(fin_str.replace("Z", "+00:00"))
        else:
            ini_str = re.sub(r"(?:Z|[+-]\d{2}:?\d{2})$", "", ini_str, flags=re.IGNORECASE)
            fin_str = re.sub(r"(?:Z|[+-]\d{2}:?\d{2})$", "", fin_str, flags=re.IGNORECASE)
            dt_ini = datetime.fromisoformat(ini_str)
            dt_fin = datetime.fromisoformat(fin_str)
    if dt_fin < dt_ini:
        return None

    tipo = _inferir_tipo(raw)
    if tipo not in TIPOS_EVENTO_VALIDOS:
        tipo = "evento"

    try:
        pokemon, apariciones, ataques, bonos, ventajas, bonos_ticket, variocolor = _extraer_detalles_extradata(
            raw, tipo=tipo
        )
    except Exception:
        pokemon, apariciones, ataques, bonos, ventajas, bonos_ticket, variocolor = (
            [], [], [], [], [], [], False
        )
    heading = _limpiar_texto_plano(raw.get("heading") or "")
    descripcion = _construir_descripcion_es(titulo, tipo, heading, pokemon, bonos)
    destacado = tipo in ("comunidad", "temporada") or "gigamax" in _norm_key(titulo) or "gigantamax" in _norm_key(titulo)
    ev_id = _normalizar_id(raw.get("eventID") or raw.get("id"), raw.get("link") or "")

    raw_link = str(raw.get("link") or "").strip()
    url_ok, _ = validar_url_fuente_evento(raw_link)
    fuente_url = ""
    fuente_secundaria_url = ""
    fuente_nombre = "LeekDuck / ScrapedDuck"
    if raw_link and url_ok:
        host = urlparse(raw_link).hostname or ""
        if es_host_oficial(host):
            fuente_url = raw_link
            fuente_nombre = "Pokémon GO Live"
        elif es_host_comunitario(host):
            # Se conserva en fuente_url por compatibilidad con el esquema actual;
            # su procedencia queda identificada mediante fuente_tipo="comunitaria".
            fuente_url = raw_link
            fuente_nombre = "LeekDuck / ScrapedDuck"
        else:
            fuente_secundaria_url = raw_link

    ev: dict = {}
    if ev_id:
        ev["id"] = ev_id
    ev.update({
        "titulo": titulo,
        "tipo": tipo,
        "inicio": ini_str,
        "fin": fin_str,
        "todo_el_dia": todo_el_dia,
        "destacado": destacado,
        "variocolor": variocolor,
        "descripcion": descripcion,
        "estado": "provisional",
        "fuente": fuente_nombre,
        "fuente_url": fuente_url,
        "fuente_secundaria_url": fuente_secundaria_url,
        "bonos": bonos,
        "apariciones": apariciones,
        "ataques_destacados": ataques,
        "ventajas_utilidad": ventajas,
    })
    if pokemon:
        ev["pokemon"] = pokemon
    if bonos_ticket:
        ev["bonos_ticket"] = bonos_ticket
    ft = clasificar_fuente_evento(ev)
    ev["fuente_tipo"] = ft
    ev["nivel_confianza"] = clasificar_nivel_confianza_evento(ev, fuente_tipo=ft)
    return ev


def validar_evento_esquema(ev: dict) -> list[str]:
    errores: list[str] = []
    if not isinstance(ev, dict):
        return ["Evento no es un objeto JSON."]
    if "id" in ev and (not isinstance(ev["id"], str) or not ev["id"].strip()):
        errores.append("Campo opcional inválido: id")
    for campo in CAMPOS_OBLIGATORIOS_EVENTO:
        if campo not in ev:
            errores.append(f"Falta campo obligatorio: {campo}")
    if ev.get("tipo") not in TIPOS_EVENTO_VALIDOS:
        errores.append(f"Tipo inválido: {ev.get('tipo')!r}")
    for b in CAMPOS_BOOL_EVENTO:
        if not isinstance(ev.get(b), bool):
            errores.append(f"Campo booleano inválido: {b}")
    try:
        dt_i = datetime.fromisoformat(str(ev.get("inicio", "")))
        dt_f = datetime.fromisoformat(str(ev.get("fin", "")))
        if dt_f < dt_i:
            errores.append("fin anterior a inicio")
    except ValueError:
        errores.append("Fechas inválidas")
    if ev.get("estado") not in ESTADOS_EVENTO_VALIDOS:
        errores.append(f"Estado inválido: {ev.get('estado')!r}")
    url_ok, url_msg = validar_url_fuente_evento(ev.get("fuente_url"))
    if not url_ok:
        errores.append(f"fuente_url inválida: {url_msg}")
    elif ev.get("estado") == "confirmado" and not str(ev.get("fuente_url") or "").strip():
        errores.append("Evento confirmado requiere fuente_url no vacía")
    if "fuente_secundaria_url" in ev:
        sec_ok, sec_msg = validar_url_fuente_evento(ev.get("fuente_secundaria_url"))
        if not sec_ok:
            errores.append(f"fuente_secundaria_url inválida: {sec_msg}")
    if "ultima_revision" in ev:
        rev_ok, rev_msg = validar_ultima_revision_evento(ev.get("ultima_revision"))
        if not rev_ok:
            errores.append(f"ultima_revision inválida: {rev_msg}")
    meta_errs, _ = validar_metadatos_evento(ev)
    errores.extend(meta_errs)
    for lc in CAMPOS_LISTA_EVENTO_OPCIONALES:
        if lc in ev:
            val = ev[lc]
            if not isinstance(val, list) or not all(isinstance(x, str) and bool(x.strip()) for x in val):
                errores.append(f"Lista opcional inválida: {lc}")
    return errores


def consultar_fuentes_publicas(
    *,
    offline_json: Path | None = None,
    offline_html: Path | None = None,
    timeout: int = DEFAULT_TIMEOUT_SEC,
) -> tuple[list[dict], list[str], str]:
    notas: list[str] = []
    if offline_json is not None:
        try:
            raw = json.loads(offline_json.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                return raw, notas, f"archivo local JSON ({offline_json})"
            notas.append(f"{offline_json}: el JSON raíz no es una lista.")
        except (OSError, ValueError) as exc:
            notas.append(f"No se pudo leer {offline_json}: {exc}")
        return [], notas, "ninguna"

    if offline_html is not None:
        try:
            html_txt = offline_html.read_text(encoding="utf-8")
            return _parsear_leekduck_html(html_txt), notas, f"archivo local HTML ({offline_html})"
        except OSError as exc:
            notas.append(f"No se pudo leer {offline_html}: {exc}")
        return [], notas, "ninguna"

    for url in SCRAPEDDUCK_URLS:
        txt, err = _fetch_text(url, timeout=timeout)
        if err:
            notas.append(err)
            continue
        try:
            data = json.loads(txt or "")
            if isinstance(data, list) and data:
                return data, notas, url
            notas.append(f"{url}: respuesta JSON vacía o inesperada.")
        except ValueError as exc:
            notas.append(f"{url}: JSON inválido ({exc}).")

    html_txt, err_html = _fetch_text(LEEKDUCK_EVENTS_URL, timeout=timeout)
    if err_html:
        notas.append(err_html)
    elif html_txt:
        items = _parsear_leekduck_html(html_txt)
        if items:
            return items, notas, LEEKDUCK_EVENTS_URL
        notas.append(f"{LEEKDUCK_EVENTS_URL}: no se reconocieron tarjetas de eventos (posible cambio de HTML).")

    return [], notas, "ninguna"


def _buscar_indice_emparejamiento(
    cand: dict,
    borrador: list[dict],
    emparejados: set[int],
) -> int | None:
    cand_id = _normalizar_id(cand.get("id"))
    if cand_id:
        for idx, prev in enumerate(borrador):
            if idx in emparejados:
                continue
            if _normalizar_id(prev.get("id")) == cand_id:
                return idx

    cand_titulo = _norm_key(str(cand.get("titulo") or ""))
    cand_dia = str(cand.get("inicio") or "")[:10]
    for idx, prev in enumerate(borrador):
        if idx in emparejados:
            continue
        if _norm_key(str(prev.get("titulo") or "")) == cand_titulo and str(prev.get("inicio") or "")[:10] == cand_dia:
            return idx

    cand_tipo = str(cand.get("tipo") or "")
    cand_hora = str(cand.get("inicio") or "")[:13]
    cand_tokens = _tokens_bilingues(cand)

    # Respaldo 1: mismo (tipo, inicio[:13]) con tokens compatibles (ej. Hora destacada / Lunes Max / Hora de incursiones).
    misma_hora = [
        idx for idx, prev in enumerate(borrador)
        if idx not in emparejados
        and str(prev.get("tipo") or "") == cand_tipo
        and str(prev.get("inicio") or "")[:13] == cand_hora
        and len(cand_hora) == 13
    ]
    for idx in misma_hora:
        prev_tokens = _tokens_bilingues(borrador[idx])
        if cand_tokens & prev_tokens:
            return idx
    if len(misma_hora) == 1:
        idx_unico = misma_hora[0]
        prev_tokens = _tokens_bilingues(borrador[idx_unico])
        if not prev_tokens or not cand_tokens:
            return idx_unico

    # Respaldo 2: mismo (tipo, fecha inicio[:10]) y al menos un token clave compartido (ej. todo_el_dia vs fecha+hora).
    mejor_idx: int | None = None
    mejor_solape = 0
    for idx, prev in enumerate(borrador):
        if idx in emparejados:
            continue
        if str(prev.get("tipo") or "") != cand_tipo or str(prev.get("inicio") or "")[:10] != cand_dia:
            continue
        prev_tokens = _tokens_bilingues(prev)
        inter = len(cand_tokens & prev_tokens)
        union = len(cand_tokens | prev_tokens)
        if inter >= 2 and union > 0 and (inter / union) >= 0.5 and inter > mejor_solape:
            mejor_solape = inter
            mejor_idx = idx
    if mejor_idx is not None:
        return mejor_idx
    return None


def _fusionar_eventos(actuales: list[dict], candidatos: list[dict]) -> tuple[list[dict], dict]:
    borrador = [dict(ev) for ev in actuales]
    nuevos: list[dict] = []
    modificados: list[dict] = []
    sin_cambios: list[str] = []
    emparejados_actuales: set[int] = set()
    now_rev = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    for cand in candidatos:
        idx = _buscar_indice_emparejamiento(cand, borrador, emparejados_actuales)
        if idx is None:
            fin_cand = str(cand.get("fin") or "")[:10]
            if fin_cand and fin_cand < now_rev:
                continue
            nuevo_ev = dict(cand)
            nuevo_ev["ultima_revision"] = now_rev
            nuevos.append(nuevo_ev)
            continue

        emparejados_actuales.add(idx)
        prev = borrador[idx]
        actualizado = dict(prev)
        cambios_campos: list[str] = []
        es_confirmado = prev.get("estado") == "confirmado"

        cand_id = cand.get("id")
        if isinstance(cand_id, str) and cand_id.strip() and not prev.get("id"):
            actualizado["id"] = cand_id.strip()
            cambios_campos.append("id")

        for campo_url in ("fuente", "fuente_url", "fuente_secundaria_url"):
            prev_url = str(prev.get(campo_url) or "").strip()
            cand_url = str(cand.get(campo_url) or "").strip()
            if not prev_url and cand_url:
                # No sobrescribir una fuente principal oficial verificada con una comunitaria.
                if campo_url == "fuente_url" and clasificar_fuente_evento(prev) == "oficial" and clasificar_url_fuente_evento(cand_url) == "comunitaria":
                    continue
                actualizado[campo_url] = cand_url
                cambios_campos.append(campo_url)

        # No eliminar ni degradar metadatos existentes; solo completar si faltan.
        cand_ft = cand.get("fuente_tipo")
        if cand_ft and not str(prev.get("fuente_tipo") or "").strip():
            prev_ft_cls = clasificar_fuente_evento(prev)
            actualizado["fuente_tipo"] = prev_ft_cls if prev_ft_cls == "oficial" else cand_ft
            cambios_campos.append("fuente_tipo")
        cand_nc = cand.get("nivel_confianza")
        if cand_nc and not str(prev.get("nivel_confianza") or "").strip():
            actualizado["nivel_confianza"] = cand_nc
            cambios_campos.append("nivel_confianza")

        if not es_confirmado:
            for campo in ("inicio", "fin", "todo_el_dia", "variocolor"):
                if cand.get(campo) != prev.get(campo):
                    actualizado[campo] = cand[campo]
                    cambios_campos.append(campo)

        for campo_lista in CAMPOS_LISTA_EVENTO_OPCIONALES:
            cand_lista = cand.get(campo_lista)
            if isinstance(cand_lista, list) and cand_lista:
                prev_lista = prev.get(campo_lista) if isinstance(prev.get(campo_lista), list) else []
                if not prev_lista:
                    actualizado[campo_lista] = cand_lista
                    cambios_campos.append(campo_lista)

        if cambios_campos:
            if any(c in ("inicio", "fin", "todo_el_dia", "titulo") for c in cambios_campos):
                actualizado["ultima_revision"] = now_rev
            borrador[idx] = actualizado
            modificados.append({
                "titulo": prev.get("titulo"),
                "titulo_fuente": cand.get("titulo"),
                "inicio": actualizado.get("inicio"),
                "campos": cambios_campos,
            })
        else:
            sin_cambios.append(str(prev.get("titulo") or ""))

    solo_en_actual = [
        str(ev.get("titulo") or "")
        for idx, ev in enumerate(actuales)
        if idx not in emparejados_actuales
    ]

    borrador.extend(nuevos)
    borrador.sort(key=lambda e: (str(e.get("inicio") or ""), str(e.get("fin") or ""), str(e.get("titulo") or "")))
    resumen = {
        "nuevos": [{"titulo": e["titulo"], "inicio": e["inicio"], "fin": e["fin"], "tipo": e["tipo"]} for e in nuevos],
        "modificados": modificados,
        "sin_cambios": sin_cambios,
        "solo_en_actual": solo_en_actual,
    }
    return borrador, resumen


def _construir_resumen_md(fuente: str, notas: list[str], descartados: int, resumen: dict) -> str:
    lineas = [
        "# Borrador de eventos — Resumen de diferencias",
        "",
        f"- **Fuente utilizada:** `{fuente}`",
        f"- **Eventos nuevos detectados:** {len(resumen['nuevos'])}",
        f"- **Eventos modificados:** {len(resumen['modificados'])}",
        f"- **Eventos sin cambios:** {len(resumen['sin_cambios'])}",
        f"- **Eventos conservados solo de `config/eventos.json`:** {len(resumen['solo_en_actual'])}",
        f"- **Entradas descartadas por validación:** {descartados}",
    ]
    if notas:
        lineas.extend(["", "## Avisos de consulta"])
        lineas.extend(f"- {n}" for n in notas)
    if resumen["nuevos"]:
        lineas.extend(["", "## Eventos nuevos"])
        for ev in resumen["nuevos"]:
            lineas.append(f"- **{ev['titulo']}** (`{ev['tipo']}`, `{ev['inicio']}` → `{ev['fin']}`)")
    if resumen["modificados"]:
        lineas.extend(["", "## Eventos modificados"])
        for mod in resumen["modificados"]:
            ref_fuente = f" ← `{mod['titulo_fuente']}`" if mod.get("titulo_fuente") and mod["titulo_fuente"] != mod["titulo"] else ""
            lineas.append(f"- **{mod['titulo']}**{ref_fuente} (`{mod['inicio']}`): cambios en `{', '.join(mod['campos'])}`")
    if not resumen["nuevos"] and not resumen["modificados"]:
        lineas.extend(["", "Sin diferencias respecto a `config/eventos.json`."])
    lineas.append("")
    return "\n".join(lineas)


def main() -> int:
    parser = argparse.ArgumentParser(description="Genera config/eventos_borrador.json sin sobrescribir config/eventos.json.")
    parser.add_argument("--config-dir", type=Path, default=CONFIG_DIR)
    parser.add_argument("--offline-json", type=Path, default=None)
    parser.add_argument("--offline-html", type=Path, default=None)
    parser.add_argument("--timeout", type=int, default=DEFAULT_TIMEOUT_SEC)
    parser.add_argument("--aplicar", action="store_true", help="Escribe el borrador fusionado en config/eventos.json si hay cambios.")
    args = parser.parse_args()

    ruta_eventos = args.config_dir / "eventos.json"
    ruta_borrador = args.config_dir / "eventos_borrador.json"
    ruta_resumen_md = args.config_dir / "eventos_borrador_resumen.md"
    ruta_resumen_json = args.config_dir / "eventos_borrador_resumen.json"

    actuales: list[dict] = []
    if ruta_eventos.exists():
        try:
            raw_act = json.loads(ruta_eventos.read_text(encoding="utf-8"))
            if isinstance(raw_act, list):
                actuales = [e for e in raw_act if isinstance(e, dict)]
        except (OSError, ValueError) as exc:
            print(f"::warning::No se pudo leer {ruta_eventos}: {exc}")

    crudos, notas, fuente = consultar_fuentes_publicas(
        offline_json=args.offline_json,
        offline_html=args.offline_html,
        timeout=args.timeout,
    )

    candidatos_validos: list[dict] = []
    descartados = 0
    for item in crudos:
        norm = normalizar_evento_externo(item)
        if norm is None or validar_evento_esquema(norm):
            descartados += 1
            continue
        candidatos_validos.append(norm)

    borrador, resumen = _fusionar_eventos(actuales, candidatos_validos)
    resumen_md = _construir_resumen_md(fuente, notas, descartados, resumen)
    resumen_payload = {
        "fuente": fuente,
        "avisos": notas,
        "descartados": descartados,
        **resumen,
    }

    args.config_dir.mkdir(parents=True, exist_ok=True)
    ruta_borrador.write_text(json.dumps(borrador, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    ruta_resumen_md.write_text(resumen_md, encoding="utf-8")
    ruta_resumen_json.write_text(json.dumps(resumen_payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    if args.aplicar and (resumen["nuevos"] or resumen["modificados"]):
        ruta_eventos.write_text(json.dumps(borrador, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Cambios aplicados en {ruta_eventos} ({len(resumen['nuevos'])} nuevos, {len(resumen['modificados'])} modificados).")
    print(resumen_md)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
