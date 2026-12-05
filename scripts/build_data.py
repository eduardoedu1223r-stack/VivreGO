"""Genera el sitio público de VivreGO en dist/ a partir de los datos de PvPoke.

Uso (desde cualquier carpeta; las rutas se calculan respecto al repositorio):
    python scripts/build_data.py

Entradas (ninguna se publica):
    - config/config.json        copas activas ("modo": "auto"|"manual", "ignorar_copas", "copas_activas")
    - config/eventos.json       calendario de eventos (opcional)
    - scripts/template.html     plantilla de las páginas
    - LICENSE.txt               aviso de licencia (raíz del repositorio)
    - datos_pvpoke/gamemaster.json
    - datos_pvpoke/formats.php  (opcional, usado en modo "auto")
    - datos_pvpoke/rankings/    rankings/all/<rol>/rankings-<pc>.json y rankings/<copa>/<rol>/rankings-<pc>.json
    - datos_pvpoke/training/    (opcional) analysis/ y teams/ por formato y PC

Salida pública (solo esto se despliega en Cloudflare, ver wrangler.jsonc):
    - dist/index.html
    - dist/sitemap.xml
    - dist/data/dex.json, eventos.json, meta_teams.json, liga_<id>.json
    - dist/liga-super/, dist/liga-ultra/, dist/liga-master/, dist/copa-*/ (SEO estático Top 20)
    - Se eliminan en dist/ las carpetas liga-*/copa-* y los liga_*.json que ya no correspondan.

Informe local (no público): datos_pvpoke/ataques_sin_traducir.txt, solo si hay ataques sin traducir.

Nota sobre ejecución local: index.html carga los datos con fetch() desde data/*.json,
así que sírvelo por HTTP (por ejemplo: `python -m http.server -d dist`) y no con file://.

Datos de PvPoke (MIT, Copyright (c) 2019 pvpoke). Conserva el aviso de licencia.
"""
from datetime import datetime, timezone
from html import escape as html_escape
import importlib.util
import json
import math
import os
import re
import shutil
import struct
import sys
from pathlib import Path

# Asegurar salida UTF-8 en consolas de Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent                 # raíz del repositorio
CONFIG_DIR = ROOT_DIR / "config"
PVPOKE_DIR = ROOT_DIR / "datos_pvpoke"       # datos crudos de PvPoke (ignorados por Git)
DIST_DIR = ROOT_DIR / "dist"                 # salida pública: lo único que se despliega

CONFIG_JSON = CONFIG_DIR / "config.json"
EVENTOS_JSON = CONFIG_DIR / "eventos.json"
TEMPLATE_HTML = next(
    (
        SCRIPT_DIR / name
        for name in ("template.html", "template_12.html", "template_11.html", "template_8.html", "template_7.html", "template_6.html", "template_5.html")
        if (SCRIPT_DIR / name).exists()
    ),
    SCRIPT_DIR / "template.html",
)
LICENSE_TXT = ROOT_DIR / "LICENSE.txt"

GAMEMASTER = PVPOKE_DIR / "gamemaster.json"
FORMATS_PHP = PVPOKE_DIR / "formats.php"
RANKINGS_DIR = PVPOKE_DIR / "rankings"
TRAINING_DIR = PVPOKE_DIR / "training"
RANKING_SUPER = RANKINGS_DIR / "all" / "overall" / "rankings-1500.json"

DATA_DIR = DIST_DIR / "data"
OUTPUT_HTML = DIST_DIR / "index.html"
SITEMAP_XML = DIST_DIR / "sitemap.xml"
ATAQUES_TXT = PVPOKE_DIR / "ataques_sin_traducir.txt"   # informe local, no público
TOP = 200
MAX_META_TEAMS = 6

# Ajusta aquí (o vía variable de entorno SITE_URL / VIVREGO_SITE_URL) el dominio final de despliegue
# antes de generar sitemap.xml y las etiquetas canonical para producción.
SITE_BASE_URL = (
    os.getenv("SITE_URL")
    or os.getenv("VIVREGO_SITE_URL")
    or "https://vivrego.eduardoedu1223r.workers.dev"
).strip().rstrip("/")


def _cargar_modulo_formats_php():
    """Carga `scripts/formats_php.py` con soporte para ejecución directa o aislada."""
    if str(SCRIPT_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPT_DIR))
    try:
        import formats_php as mod  # type: ignore
        return mod
    except ImportError:
        mod_path = SCRIPT_DIR / "formats_php.py"
        spec = importlib.util.spec_from_file_location("formats_php", mod_path)
        if spec is None or spec.loader is None:
            raise
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod


_MOD_FORMATS_PHP = _cargar_modulo_formats_php()
MIN_FORMATOS_PHP = _MOD_FORMATS_PHP.MIN_FORMATOS_PHP
_limpiar_comentarios_php = _MOD_FORMATS_PHP._limpiar_comentarios_php
_encontrar_cierre_delimitador = _MOD_FORMATS_PHP._encontrar_cierre_delimitador
_extraer_cuerpo_formats_php = _MOD_FORMATS_PHP._extraer_cuerpo_formats_php
_extraer_bloques_elemento_php = _MOD_FORMATS_PHP._extraer_bloques_elemento_php
_leer_valor_clave_php = _MOD_FORMATS_PHP._leer_valor_clave_php
_interpretar_booleano_php = _MOD_FORMATS_PHP._interpretar_booleano_php
_normalizar_slug_copa = _MOD_FORMATS_PHP._normalizar_slug_copa
parsear_formats_php = _MOD_FORMATS_PHP.parsear_formats_php


def obtener_copas_activas():
    """Resuelve la lista de copas activas desde config/config.json y datos_pvpoke/formats.php."""
    try:
        cfg = json.loads(CONFIG_JSON.read_text(encoding="utf-8"))
        if not isinstance(cfg, dict):
            raise ValueError("config.json debe contener un objeto JSON")
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Error en {CONFIG_JSON}: {exc}")

    modo = str(cfg.get("modo") or "manual").strip().lower()
    if modo not in ("auto", "manual"):
        raise SystemExit(f'Error en {CONFIG_JSON}: "modo" debe ser "auto" o "manual" (recibido: {modo!r})')

    ignorar_raw = cfg.get("ignorar_copas", [])
    if not isinstance(ignorar_raw, list) or not all(isinstance(x, str) for x in ignorar_raw):
        raise SystemExit(f'Error en {CONFIG_JSON}: "ignorar_copas" debe ser una lista de textos')
    ignorar = {_normalizar_slug_copa(x) for x in ignorar_raw if _normalizar_slug_copa(x)}

    if modo == "auto":
        if not FORMATS_PHP.exists():
            print(f"Aviso: {FORMATS_PHP.name} no encontrado; usando 'copas_activas' de respaldo.")
        else:
            try:
                contenido_php = FORMATS_PHP.read_text(encoding="utf-8")
                formatos = parsear_formats_php(contenido_php)
                if len(formatos) < MIN_FORMATOS_PHP:
                    raise ValueError(
                        f"se parsearon solo {len(formatos)} entradas en $formats (estructura de formats.php alterada o truncada)"
                    )

                detectadas = set()
                for item in formatos:
                    cup = _normalizar_slug_copa(item.get("cup"))
                    if not cup or cup == "all":
                        continue
                    if item.get("showCup") is not True:
                        continue
                    if item.get("hideRankings") is True:
                        continue

                    cp = item.get("cp")
                    cp_int = cp if isinstance(cp, int) and not isinstance(cp, bool) else None
                    clave = f"{cup}_{cp_int}" if cp_int is not None else cup

                    if cup in ignorar or clave in ignorar:
                        continue
                    detectadas.add(clave)

                return sorted(
                    detectadas,
                    key=lambda s: (
                        (s.rsplit("_", 1)[0], int(s.rsplit("_", 1)[1]))
                        if "_" in s and s.rsplit("_", 1)[1].isdigit()
                        else (s, 0)
                    ),
                )
            except (OSError, ValueError) as exc:
                print(f"Aviso: No se pudo leer {FORMATS_PHP.name} ({exc}). Usando 'copas_activas' de respaldo.")

    copas_respaldo = cfg.get("copas_activas")
    if not isinstance(copas_respaldo, list) or not all(isinstance(c, str) for c in copas_respaldo):
        raise SystemExit(f'Error en {CONFIG_JSON}: "copas_activas" debe ser una lista de textos')

    vistas = set()
    resultado = []
    for c in copas_respaldo:
        slug = c.strip()
        slug_norm = _normalizar_slug_copa(slug)
        if slug and slug_norm not in ignorar and slug_norm not in vistas:
            vistas.add(slug_norm)
            resultado.append(slug)
    return resultado


COPAS_ACTIVAS_ACTUALES = obtener_copas_activas()

# Diccionario de traducción al español para carpetas de copas temáticas en rankings/
NOMBRES_COPAS = {
    "mega": "Edición Mega",
    "little": "Copa Chica",
    "catch": "Copa Captura",
    "fantasy": "Copa Fantasía",
    "retro": "Copa Retro",
    "remix": "Copa Remix",
    "premier": "Copa Premier",
    "willpower": "Copa Voluntad",
    "battlefrontiermaster": "Frente Batalla (Master)",
    "classic": "Copa Clásica",
    "colormega": "Copa Color: Edición Mega",
    "copadiluvio": "Copa Diluvio",
    "coupedusillage": "Copa Estela",
    "fable": "Copa Fábula",
    "gymbreakers": "Copa Rompegimnasios",
    "halloweenmega": "Copa Halloween: Edición Mega",
    "laic2027": "LAIC 2027",
    "laic2027gbl": "LAIC 2027 (GBL)",
    "ligaultra": "Liga Ultra Especial",
    "spectral": "Copa Espectral",
    "trail": "Copa Sendero",
    "tsuki": "Copa Tsuki",
    "halloween": "Copa Halloween",
    "holiday": "Copa Festividades",
    "love": "Copa Amor",
    "sunshine": "Copa Sol",
    "electric": "Copa Eléctrica",
    "psychic": "Copa Psíquica",
    "fighting": "Copa Lucha",
    "flying": "Copa Voladora",
    "mountain": "Copa Montaña",
    "spring": "Copa Primavera",
    "summer": "Copa Verano",
    "autumn": "Copa Otoño",
    "winter": "Copa Invierno",
    "fossil": "Copa Fósil",
    "element": "Copa Elemental",
    "jungle": "Copa Jungla",
    "kanto": "Copa Kanto",
    "johto": "Copa Johto",
    "hoenn": "Copa Hoenn",
    "sinnoh": "Copa Sinnoh",
    "unova": "Copa Teselia",
    "kalos": "Copa Kalos",
    "alola": "Copa Alola",
    "galar": "Copa Galar",
    "hisui": "Copa Hisui",
    "paldea": "Copa Paldea",
    "evolution": "Copa Evolución",
    "hisuian": "Copa Hisui",
    "greatremix": "Liga Super Remix",
    "ultraremix": "Liga Ultra Remix",
    "masterpremier": "Copa Premier Master",
    "ultrapremier": "Copa Premier Ultra",
}

# Descripciones breves de reglas y tipos permitidos por copa temática
# Usa {limite} para adaptar automáticamente el tope de PC ("hasta 1500 PC", "hasta 2500 PC" o "sin límite de PC")
DESC_COPAS = {
    "mega": "Formato competitivo permitiendo Megaevoluciones {limite}.",
    "little": "Pokémon de primera etapa evolutiva {limite}.",
    "catch": "Solo Pokémon atrapados durante la temporada actual {limite}.",
    "fantasy": "Solo tipos Dragón, Hada y Acero {limite}.",
    "retro": "Sin tipos Siniestro, Acero ni Hada {limite}.",
    "remix": "Veta a los Pokémon más usados de la liga {limite}.",
    "premier": "Formato competitivo sin Pokémon Legendarios ni Singulares {limite}.",
    "willpower": "Solo tipos Lucha, Psíquico y Siniestro {limite}.",
    "battlefrontiermaster": "Formato Master competitivo con reglas de torneo.",
    "classic": "Combates sin Pokémon potenciados con Caramelos XL {limite}.",
    "colormega": "Solo tipos Agua, Planta, Fuego y Eléctrico permitiendo Megaevoluciones {limite}.",
    "copadiluvio": "Formato temático centrado en tipos Agua, Eléctrico y Bicho {limite}.",
    "coupedusillage": "Copa temática con selección especial de tipos y especies {limite}.",
    "fable": "Formato temático de criaturas míticas y tipos seleccionados {limite}.",
    "gymbreakers": "Copa temática inspirada en atacantes de gimnasios {limite}.",
    "halloweenmega": "Tipos Fantasma, Siniestro, Bicho, Veneno y Hada con Megaevoluciones {limite}.",
    "laic2027": "Meta oficial del Campeonato Internacional de Latinoamérica 2027.",
    "laic2027gbl": "Formato especial GBL del Internacional de Latinoamérica 2027.",
    "ligaultra": "Formato temático especial con límite de 2500 PC.",
    "spectral": "Copa temática centrada en tipos Fantasma y afines {limite}.",
    "trail": "Copa temática de exploración con tipos seleccionados {limite}.",
    "tsuki": "Copa temática lunar con restricciones especiales de tipos {limite}.",
    "halloween": "Solo tipos Fantasma, Siniestro, Bicho, Veneno y Hada {limite}.",
    "holiday": "Solo tipos Normal, Planta, Eléctrico, Hielo, Volador y Fantasma {limite}.",
    "love": "Solo Pokémon de color rojo o rosa {limite}.",
    "sunshine": "Solo tipos Normal, Fuego, Planta y Tierra {limite}.",
    "electric": "Solo Pokémon de tipo Eléctrico {limite}.",
    "psychic": "Solo Pokémon de tipo Psíquico {limite}.",
    "fighting": "Solo Pokémon de tipo Lucha {limite}.",
    "flying": "Solo Pokémon de tipo Volador {limite}.",
    "mountain": "Solo tipos Hielo, Tierra, Roca y Acero {limite}.",
    "spring": "Solo tipos Agua, Planta y Hada {limite}.",
    "summer": "Solo tipos Normal, Fuego, Agua, Planta, Eléctrico y Bicho {limite}.",
    "autumn": "Copa temática otoñal con tipos seleccionados {limite}.",
    "winter": "Copa temática invernal centrada en Hielo y tipos afines {limite}.",
    "fossil": "Solo tipos Agua, Roca y Acero {limite}.",
    "element": "Solo primera etapa evolutiva de tipos Fuego, Agua y Planta {limite}.",
    "jungle": "Solo tipos Normal, Planta, Eléctrico, Veneno, Tierra, Volador, Bicho y Siniestro {limite}.",
    "kanto": "Solo Pokémon descubiertos originalmente en la región de Kanto {limite}.",
    "johto": "Solo Pokémon descubiertos originalmente en la región de Johto {limite}.",
    "hoenn": "Solo Pokémon descubiertos originalmente en la región de Hoenn {limite}.",
    "sinnoh": "Solo Pokémon descubiertos originalmente en la región de Sinnoh {limite}.",
    "unova": "Solo Pokémon descubiertos originalmente en la región de Teselia {limite}.",
    "kalos": "Solo Pokémon descubiertos originalmente en la región de Kalos {limite}.",
    "alola": "Solo Pokémon descubiertos originalmente en la región de Alola {limite}.",
    "galar": "Solo Pokémon descubiertos originalmente en la región de Galar {limite}.",
    "hisui": "Solo Pokémon descubiertos originalmente en la región de Hisui {limite}.",
    "paldea": "Solo Pokémon descubiertos originalmente en la región de Paldea {limite}.",
    "evolution": "Solo Pokémon que han evolucionado al menos una vez y aún pueden volver a hacerlo {limite}.",
    "hisuian": "Solo Pokémon descubiertos originalmente en la región de Hisui {limite}.",
    "greatremix": "Liga Super vetando a los Pokémon más populares del meta abierto.",
    "ultraremix": "Liga Ultra vetando a los Pokémon más populares del meta abierto.",
    "masterpremier": "Liga Master sin Pokémon Legendarios, Singulares ni Ultraentes.",
    "ultrapremier": "Liga Ultra sin Pokémon Legendarios, Singulares ni Ultraentes.",
}

LIMITES_PC_SOPORTADOS = [500, 1500, 2500, 10000]

ROLES_MAP = {
    "overall": "general",
    "leads": "inicios",
    "closers": "cerradores",
    "switches": "cambios",
    "chargers": "cargadores",
    "attackers": "atacantes",
    "consistency": "consistencia",
}

TIPOS_ES = {
    "normal": "Normal",
    "fire": "Fuego",
    "water": "Agua",
    "electric": "Eléctrico",
    "grass": "Planta",
    "ice": "Hielo",
    "fighting": "Lucha",
    "poison": "Veneno",
    "ground": "Tierra",
    "flying": "Volador",
    "psychic": "Psíquico",
    "bug": "Bicho",
    "rock": "Roca",
    "ghost": "Fantasma",
    "dragon": "Dragón",
    "dark": "Siniestro",
    "steel": "Acero",
    "fairy": "Hada",
}

TIPOS_COLOR = {
    "normal": "#a8a878",
    "fire": "#f08030",
    "water": "#6890f0",
    "electric": "#f8d030",
    "grass": "#78c850",
    "ice": "#98d8d8",
    "fighting": "#c03028",
    "poison": "#a040a0",
    "ground": "#e0c068",
    "flying": "#a890f0",
    "psychic": "#f85888",
    "bug": "#a8b820",
    "rock": "#b8a038",
    "ghost": "#705898",
    "dragon": "#7038f8",
    "dark": "#705848",
    "steel": "#b8b8d0",
    "fairy": "#ee99ac",
}

# Traducción de sufijos de formas (ordenados de más específicos a más generales)
NOMBRES = {
    " (Galarian Standard)": " (Galar Estándar)",
    " (Galarian Zen)": " (Galar Daruma)",
    " (Paldean Combat)": " (Paldea Combatiente)",
    " (Paldean Blaze)": " (Paldea Ardiente)",
    " (Paldean Aqua)": " (Paldea Acuática)",
    " (Hero of Many Battles)": " (Guerrero)",
    " (Crowned Sword)": " (Espada Suprema)",
    " (Crowned Shield)": " (Escudo Supremo)",
    " (Single Strike)": " (Brusco)",
    " (Rapid Strike)": " (Fluido)",
    " (Full Belly)": " (Voraz)",
    " (Hangry)": " (Voraz / Hangry)",
    " (Dusk Mane)": " (Melena Crepuscular)",
    " (Dawn Wings)": " (Alas del Alba)",
    " (Ice Rider)": " (Jinete Glacial)",
    " (Shadow Rider)": " (Jinete Espectral)",
    " (Eternal Flower)": " (Flor Eterna)",
    " (Three-Segment)": " (Trinodular)",
    " (Two-Segment)": " (Binodular)",
    " (Family of Three)": " (Familia de Tres)",
    " (Family of Four)": " (Familia de Cuatro)",
    " (Complete Forme)": " (Forma Completa)",
    " (10% Forme)": " (Forma 10 %)",
    " (50% Forme)": " (Forma 50 %)",
    " (White Striped)": " (Raya Blanca)",
    " (Red-Striped)": " (Raya Roja)",
    " (Blue-Striped)": " (Raya Azul)",
    " (5th Anniversary)": " (5.º Aniversario)",
    " (Shadow)": " (Oscuro)",
    " (Galarian)": " (Galar)",
    " (Alolan)": " (Alola)",
    " (Hisuian)": " (Hisui)",
    " (Paldean)": " (Paldea)",
    " (Armored)": " (Acorazado)",
    " (Bloodmoon)": " (Luna Carmesí)",
    " (Libre)": " (Enmascarada)",
    " (Rock Star)": " (Roquera)",
    " (Pop Star)": " (Superestrella)",
    " (Ph. D.)": " (Erudita)",
    " (Belle)": " (Aristócrata)",
    " (Burn)": " (PiroROM)",
    " (Chill)": " (CrioROM)",
    " (Douse)": " (HidroROM)",
    " (Shock)": " (FulgoROM)",
    " (Defense)": " (Defensa)",
    " (Attack)": " (Ataque)",
    " (Speed)": " (Velocidad)",
    " (Shield)": " (Escudo)",
    " (Blade)": " (Filo)",
    " (Super)": " (Extragrande)",
    " (Large)": " (Grande)",
    " (Average)": " (Normal)",
    " (Small)": " (Pequeño)",
    " (Altered)": " (Modificada)",
    " (Origin)": " (Origen)",
    " (Incarnate)": " (Avatar)",
    " (Therian)": " (Tótem)",
    " (Complete)": " (Completo)",
    " (10%)": " (10 %)",
    " (50%)": " (50 %)",
    " (Black)": " (Negro)",
    " (White)": " (Blanco)",
    " (Aria)": " (Lírica)",
    " (Pirouette)": " (Danza)",
    " (Ordinary)": " (Habitual)",
    " (Resolute)": " (Brío)",
    " (Land)": " (Tierra)",
    " (Sky)": " (Cielo)",
    " (Confined)": " (Contenido)",
    " (Unbound)": " (Desatado)",
    " (Midday)": " (Diurno)",
    " (Midnight)": " (Nocturno)",
    " (Dusk)": " (Crepuscular)",
    " (Amped)": " (Aguda)",
    " (Low Key)": " (Grave)",
    " (Baile)": " (Apasionado)",
    " (Pom-Pom)": " (Animado)",
    " (Pa'u)": " (Plácido)",
    " (Sensu)": " (Refinado)",
    " (Sunny)": " (Sol)",
    " (Rainy)": " (Lluvia)",
    " (Snowy)": " (Nieve)",
    " (Overcast)": " (Encapotado)",
    " (Sunshine)": " (Soleado)",
    " (Standard)": " (Estándar)",
    " (Zen)": " (Daruma)",
    " (Zero)": " (Ingenua)",
    " (Hero)": " (Heroica)",
    " (Solo)": " (Individual)",
    " (School)": " (Banco)",
    " (Noice)": " (Cara Deshielo)",
    " (Curly)": " (Curvada)",
    " (Droopy)": " (Lánguida)",
    " (Stretchy)": " (Recta)",
    " (Apex)": " (Alfa)",
    " (Ultra)": " (Ultra)",
    " (Primal)": " (Primigenio)",
    " (Mega X)": " (Mega X)",
    " (Mega Y)": " (Mega Y)",
    " (Mega)": " (Mega)",
    " (Trash)": " (Basura)",
    " (Sandy)": " (Arena)",
    " (Plant)": " (Planta)",
    " (East)": " (Este)",
    " (West)": " (Oeste)",
    " (Wash)": " (Lavado)",
    " (Heat)": " (Calor)",
    " (Mow)": " (Corte)",
    " (Frost)": " (Frío)",
    " (Fan)": " (Ventilador)",
    " (Female)": " (Hembra)",
    " (Male)": " (Macho)",
    " (Bug)": " (Bicho)",
    " (Dark)": " (Siniestro)",
    " (Dragon)": " (Dragón)",
    " (Electric)": " (Eléctrico)",
    " (Fairy)": " (Hada)",
    " (Fighting)": " (Lucha)",
    " (Fire)": " (Fuego)",
    " (Flying)": " (Volador)",
    " (Ghost)": " (Fantasma)",
    " (Grass)": " (Planta)",
    " (Ground)": " (Tierra)",
    " (Ice)": " (Hielo)",
    " (Normal)": " (Normal)",
    " (Poison)": " (Veneno)",
    " (Psychic)": " (Psíquico)",
    " (Rock)": " (Roca)",
    " (Steel)": " (Acero)",
    " (Water)": " (Agua)",
}

# Diccionario centralizado de traducción de movimientos (rápidos y cargados)
ATAQUES_ES = {
    "SHADOW_CLAW": "Garra Umbría",
    "HEX": "Maleficio",
    "COUNTER": "Contraataque",
    "MUD_SHOT": "Disparo Lodo",
    "DRAGON_TAIL": "Cola Dragón",
    "CHARM": "Encanto",
    "STEEL_WING": "Ala de Acero",
    "WATER_GUN": "Pistola Agua",
    "THUNDER_SHOCK": "Impactrueno",
    "ASTONISH": "Impresionar",
    "TACKLE": "Placaje",
    "VINE_WHIP": "Látigo Cepa",
    "PECK": "Picotazo",
    "BITE": "Mordisco",
    "EMBER": "Ascuas",
    "QUICK_ATTACK": "Ataque Rápido",
    "METAL_CLAW": "Garra Metal",
    "MUD_SLAP": "Bofetón Lodo",
    "WING_ATTACK": "Ataque Ala",
    "POWDER_SNOW": "Nieve Polvo",
    "DRAGON_BREATH": "Dragoaliento",
    "FAIRY_WIND": "Viento Feérico",
    "ROLLOUT": "Rodar",
    "SAND_ATTACK": "Ataque Arena",
    "SCRATCH": "Arañazo",
    "POISON_STING": "Picotazo Veneno",
    "SUCKER_PUNCH": "Golpe Bajo",
    "BUBBLE": "Burbuja",
    "SNARL": "Alarido",
    "INFESTATION": "Acoso",
    "LOW_KICK": "Patada Baja",
    "VOLT_SWITCH": "Voltiocambio",
    "KARATE_CHOP": "Golpe Karate",
    "METAL_SOUND": "Eco Metálico",
    "PSYWAVE": "Psicoonda",
    "WATERFALL": "Cascada",
    "PSYCHO_CUT": "Psicocorte",
    "SHADOW_BALL": "Bola Sombra",
    "PLAY_ROUGH": "Carantoña",
    "PLAY_ROUGH_PLUS": "Carantoña+",
    "PRESENT": "Presente",
    "THUNDER_CAGE": "Electrojaula",
    "THUNDER": "Trueno",
    "SHADOW_SNEAK": "Sombra Vil",
    "DARK_PULSE": "Pulso Umbrío",
    "PSYCHIC": "Psíquico",
    "DYNAMIC_PUNCH": "Puño Dinámico",
    "SHADOW_PUNCH": "Puño Sombra",
    "ROCK_SLIDE": "Avalancha",
    "FLASH_CANNON": "Foco Resplandor",
    "HYPER_BEAM": "Hiperrayo",
    "SUPER_POWER": "Fuerza Bruta",
    "THUNDERBOLT": "Rayo",
    "SURF": "Surf",
    "HYDRO_PUMP": "Hidrobomba",
    "FLY": "Vuelo",
    "DIVE": "Buceo",
    "DAZZLING_GLEAM": "Brillo Mágico",
    "MOONBLAST": "Fuerza Lunar",
    "ICY_WIND": "Viento Helado",
    "ICE_BEAM": "Rayo Hielo",
    "BODY_SLAM": "Golpe Cuerpo",
    "EARTHQUAKE": "Terremoto",
    "OUTRAGE": "Enfado",
    "FOUL_PLAY": "Juego Sucio",
    "SEED_BOMB": "Bomba Germen",
    "POWER_WHIP": "Latigazo",
    "SLUDGE_BOMB": "Bomba Lodo",
    "MUD_BOMB": "Bomba Fango",
    "AERIAL_ACE": "Golpe Aéreo",
    "BRAVE_BIRD": "Pájaro Osado",
    "FLAMETHROWER": "Lanzallamas",
    "FIRE_BLAST": "Llamarada",
    "CLOSE_COMBAT": "A Bocajarro",
    "STONE_EDGE": "Roca Afilada",
    "ROCK_TOMB": "Tumba Rocas",
    "IRON_HEAD": "Cabeza de Hierro",
    "CRUNCH": "Triturar",
    "WILD_CHARGE": "Voltio Cruel",
    "DOUBLE_IRON_BASH": "Ferropuño Doble",
    "CHILLING_WATER": "Agua Fría",
    "DRILL_RUN": "Taladradora",
    "NIGHT_SHADE": "Tinieblas",
    "POWER_GEM": "Joya de Luz",
    "AIR_CUTTER": "Aire Afilado",
    "AQUA_TAIL": "Acua Cola",
    "BRICK_BREAK": "Demolición",
    "BRICK_BREAK_PLUS": "Demolición+",
    "BRUTAL_SWING": "Giro Vil",
    "WEATHER_BALL_FIRE": "Meteorobola (Fuego)",
    "WEATHER_BALL_ROCK": "Meteorobola (Roca)",
    "WEATHER_BALL_ICE": "Meteorobola (Hielo)",
    "WEATHER_BALL_WATER": "Meteorobola (Agua)",
    "WEATHER_BALL_NORMAL": "Meteorobola (Normal)",
    "ENERGY_BALL": "Bola de Energía",
    "BONE_CLUB": "Hueso Palo",
    "GIGATON_HAMMER": "Martillo Colosal",
    "BULLDOZE": "Terratemblor",
    "MYSTICAL_FIRE": "Llama Embrujada",
    "MYSTICAL_FIRE_PLUS": "Llama Embrujada+",
    "DRAIN_PUNCH": "Puño Drenaje",
    "DISCHARGE": "Chispazo",
    "NIGHT_SLASH": "Tajo Umbrío",
    "DRUM_BEATING": "Batería Asalto",
    "EARTH_POWER": "Poder Terrestre",
    "LAST_RESORT": "Última Baza",
    "WATER_PULSE": "Hidropulso",
    "MIRROR_COAT": "Manto Espejo",
    "RAGE_FIST": "Puño Furia",
    "ICE_PUNCH": "Puño Hielo",
    "X_SCISSOR": "Tijera X",
    "CROSS_CHOP": "Tajo Cruzado",
    "PSYCHO_BOOST": "Psicoataque",
    "HYDRO_CANNON": "Hidrocañón",
    "DRILL_PECK": "Pico Taladro",
    "DRILL_PECK_PLUS": "Pico Taladro+",
    "DYNAMIC_PUNCH_PLUS": "Puño Dinámico+",
    "GRASS_KNOT": "Hierba Lazo",
    "SWIFT": "Rapidez",
    "TWISTER": "Ciclón",
    "SPARKLING_ARIA": "Aria Burbuja",
    "TRIPLE_AXEL": "Triple Áxel",
    "SOAK": "Anegar",
    "FRENZY_PLANT": "Planta Feroz",
    "BLAST_BURN": "Anillo Ígneo",
    "LEAF_BLADE": "Hoja Aguda",
    "SKY_ATTACK": "Ataque Aéreo",
    "ACID_SPRAY": "Bomba Ácida",
    "ACID_SPRAY_PLUS": "Bomba Ácida+",
    "POISON_FANG": "Colmillo Veneno",
    "TRAILBLAZE": "Abrecaminos",
    "SCORCHING_SANDS": "Arenas Ardientes",
    "ACID": "Ácido",
    "ACROBATICS": "Acróbata",
    "AEGISLASH_CHARGE_PSYCHO_CUT": "Psicocorte",
    "AEROBLAST": "Aerochorro",
    "AIR_SLASH": "Tajo Aéreo",
    "ANCIENT_POWER": "Poder Pasado",
    "AQUA_JET": "Acua Jet",
    "AURA_SPHERE": "Esfera Aural",
    "AURA_WHEEL_ELECTRIC": "Rueda Aural",
    "AURA_WHEEL_DARK": "Rueda Aural",
    "AVALANCHE": "Alud",
    "BEAK_BLAST": "Pico Cañón",
    "BEHEMOTH_BASH": "Embate Supremo",
    "BEHEMOTH_BLADE": "Tajo Supremo",
    "BLAZE_KICK": "Patada Ígnea",
    "BLEAKWIND_STORM": "Vendaval Gélido",
    "BLIZZARD": "Ventisca",
    "BRAVE_BIRD_PLUS": "Pájaro Osado+",
    "BREAKING_SWIPE": "Vasto Impacto",
    "BRINE": "Salmuera",
    "BUBBLE_BEAM": "Rayo Burbuja",
    "BUG_BITE": "Picadura",
    "BUG_BUZZ": "Zumbido",
    "BULLET_SEED": "Semilladora",
    "CHARGE_BEAM": "Rayo Carga",
    "CLANGING_SCALES": "Fragor Escamas",
    "CONFUSION": "Confusión",
    "CROSS_POISON": "Veneno X",
    "CRUSH_GRIP": "Agarrón",
    "DARKEST_LARIAT": "Lariat Oscuro",
    "DIG": "Excavar",
    "DISARMING_VOICE": "Voz Cautivadora",
    "DOOM_DESIRE": "Deseo Oculto",
    "DOUBLE_KICK": "Doble Patada",
    "DRACO_METEOR": "Cometa Draco",
    "DRAGON_ASCENT": "Ascenso Draco",
    "DRAGON_CLAW": "Garra Dragón",
    "DRAGON_ENERGY": "Dracoenergía",
    "DRAGON_PULSE": "Pulso Dragón",
    "DRAINING_KISS": "Beso Drenaje",
    "DYNAMAX_CANNON": "Cañón Dinamax",
    "EXTRASENSORY": "Paranormal",
    "FEATHER_DANCE": "Danza Pluma",
    "FEINT_ATTACK": "Finta",
    "FIRE_FANG": "Colmillo Ígneo",
    "FIRE_PUNCH": "Puño Fuego",
    "FIRE_SPIN": "Giro Fuego",
    "FLAME_BURST": "Pirotecnia",
    "FLAME_CHARGE": "Nitrocarga",
    "FLAME_WHEEL": "Rueda Fuego",
    "FLYING_PRESS": "Plancha Voladora",
    "FOCUS_BLAST": "Onda Certera",
    "FORCE_PALM": "Palmeo",
    "FREEZE_SHOCK": "Rayo Gélido",
    "FROST_BREATH": "Vaho Gélido",
    "FRUSTRATION": "Frustración",
    "FURY_CUTTER": "Corte Furia",
    "FUSION_BOLT": "Rayo Fusión",
    "FUSION_FLARE": "Llama Fusión",
    "GEOMANCY": "Geocontrol",
    "GLACIATE": "Mundo Gélido",
    "GLAIVE_RUSH": "Asalto Espadón",
    "GUST": "Tornado",
    "GYRO_BALL": "Giro Bola",
    "HEAT_WAVE": "Onda Ígnea",
    "HEAVY_SLAM": "Cuerpo Pesado",
    "HIDDEN_POWER_FIGHTING": "Poder Oculto (Lucha)",
    "HIDDEN_POWER_FLYING": "Poder Oculto (Volador)",
    "HIDDEN_POWER_GRASS": "Poder Oculto (Planta)",
    "HIDDEN_POWER_GROUND": "Poder Oculto (Tierra)",
    "HIDDEN_POWER_ICE": "Poder Oculto (Hielo)",
    "HIDDEN_POWER_ROCK": "Poder Oculto (Roca)",
    "HIGH_HORSEPOWER": "Fuerza Equina",
    "HORN_ATTACK": "Cornada",
    "HURRICANE": "Vendaval",
    "ICE_BURN": "Llama Gélida",
    "ICE_FANG": "Colmillo Hielo",
    "ICICLE_SPEAR": "Carámbano",
    "INCINERATE": "Calcinación",
    "KOWTOW_CLEAVE": "Genuflexión",
    "LEAFAGE": "Follaje",
    "LEAF_STORM": "Lluevehojas",
    "LEAF_TORNADO": "Ciclón de Hojas",
    "LICK": "Lengüetazo",
    "LIQUIDATION": "Hidroariete",
    "LOCK_ON": "Fijar Blanco",
    "LOW_SWEEP": "Puntapié",
    "LUNGE": "Plancha",
    "LUSTER_PURGE": "Resplandor",
    "MAGICAL_LEAF": "Hoja Mágica",
    "MAGMA_STORM": "Lluvia Ígnea",
    "MAGNET_BOMB": "Bomba Imán",
    "MEGAHORN": "Megacuerno",
    "METEOR_BEAM": "Rayo Meteórico",
    "METEOR_MASH": "Puño Meteoro",
    "MIND_BLOWN": "Cabeza Sorpresa",
    "MIRROR_SHOT": "Disparo Espejo",
    "MIST_BALL": "Bola Neblina",
    "MOONBLAST_PLUS": "Fuerza Lunar+",
    "MOONGEIST_BEAM": "Rayo Umbrío",
    "MUDDY_WATER": "Agua Lodosa",
    "NATURES_MADNESS": "Furia Natural",
    "NIGHT_SHADE_PLUS": "Tinieblas+",
    "OBLIVION_WING": "Ala Mortífera",
    "OBSTRUCT": "Obstrucción",
    "OCTAZOOKA": "Pulpocañón",
    "ORIGIN_PULSE": "Pulso Primigenio",
    "OVERHEAT": "Sofoco",
    "PARABOLIC_CHARGE": "Carga Parábola",
    "PAYBACK": "Vendetta",
    "PETAL_BLIZZARD": "Tormenta Floral",
    "POISON_JAB": "Puya Nociva",
    "PRECIPICE_BLADES": "Filo del Abismo",
    "PSYBEAM_PLUS": "Psicorrayo+",
    "PSYCHIC_FANGS": "Psicocolmillo",
    "PSYSHOCK": "Psicocarga",
    "PSYSTRIKE": "Onda Mental",
    "RETURN": "Retribución",
    "ROAR_OF_TIME": "Distorsión",
    "ROCK_BLAST": "Pedrada",
    "ROCK_THROW": "Lanzarrocas",
    "ROCK_WRECKER": "Romperrocas",
    "SACRED_FIRE": "Fuego Sagrado",
    "SACRED_SWORD": "Espada Santa",
    "SANDSEAR_STORM": "Simún de Arena",
    "SAND_TOMB": "Bucle Arena",
    "SCALD": "Escaldar",
    "SECRET_SWORD": "Sable Místico",
    "SHADOW_BONE": "Hueso Sombrío",
    "SHADOW_FORCE": "Golpe Umbrío",
    "SIGNAL_BEAM": "Doble Rayo",
    "SILVER_WIND": "Viento Plata",
    "SKULL_BASH": "Cabezazo",
    "SLUDGE": "Residuos",
    "SLUDGE_WAVE": "Onda Tóxica",
    "SMACK_DOWN": "Antiaéreo",
    "SNIPE_SHOT": "Disparo Certero",
    "SPACIAL_REND": "Corte Vacío",
    "STOMP": "Pisotón",
    "STRUGGLE": "Combate",
    "SUNSTEEL_STRIKE": "Meteoimpacto",
    "SURF_PLUS": "Surf+",
    "SYNCHRONOISE": "Sincrorruido",
    "TAKE_DOWN": "Derribo",
    "TECHNO_BLAST_CHILL": "Tecno Shock (Frío)",
    "TECHNO_BLAST_SHOCK": "Tecno Shock (Fulgo)",
    "THUNDER_FANG": "Colmillo Rayo",
    "THUNDER_PUNCH": "Puño Trueno",
    "TORCH_SONG": "Canto Ardiente",
    "TRI_ATTACK": "Triataque",
    "UPPER_HAND": "Palma Rauda",
    "VICE_GRIP": "Agarre",
    "VOLT_TACKLE": "Placaje Eléctrico",
    "VOLT_TACKLE_PLUS": "Placaje Eléctrico+",
    "V_CREATE": "V de Fuego",
    "WATER_SHURIKEN": "Shuriken de Agua",
    "WRAP": "Constricción",
    "YAWN": "Bostezo",
    "ZAP_CANNON": "Electrocañón",
    "AURORA_BEAM": "Rayo Aurora",
    "BULLET_PUNCH": "Puño Bala",
    "CRABHAMMER": "Martillazo",
    "DARK_PULSE_PLUS": "Pulso Umbrío+",
    "FELL_STINGER": "Aguijón Letal",
    "FELL_STINGER_PLUS": "Aguijón Letal+",
    "FUTURE_SIGHT": "Premonición",
    "FUTURE_SIGHT_PLUS": "Premonición+",
    "GUNK_SHOT": "Lanza Mugre",
    "HIDDEN_POWER_PSYCHIC": "Poder Oculto (Psíquico)",
    "HIGH_JUMP_KICK": "Patada Salto Alta",
    "HYPER_FANG": "Hipercolmillo",
    "ICE_SHARD": "Canto Helado",
    "LIQUIDATION_PLUS": "Hidroariete+",
    "OMINOUS_WIND": "Viento Aciago",
    "OMINOUS_WIND_PLUS": "Viento Aciago+",
    "OUTRAGE_PLUS": "Enfado+",
    "PLASMA_FISTS": "Puños Plasma",
    "POUND": "Destructor",
    "POWER_UP_PUNCH": "Puño Incremento",
    "PSYBEAM": "Psicorrayo",
    "PYRO_BALL": "Balón Ígneo",
    "RAZOR_LEAF": "Hoja Afilada",
    "RAZOR_SHELL": "Concha Filo",
    "ROCK_SMASH": "Golpe Roca",
    "SEED_BOMB_PLUS": "Bomba Germen+",
    "SEED_FLARE": "Fogonazo",
    "SOLAR_BEAM": "Rayo Solar",
    "SPARK": "Chispa",
    "SPIRIT_SHACKLE": "Puntada Sombría",
    "SPLASH": "Salpicadura",
    "STRUGGLE_BUG": "Estoicismo",
    "TECHNO_BLAST_BURN": "Tecno Shock (Llama)",
    "TECHNO_BLAST_DOUSE": "Tecno Shock (Hidro)",
    "TECHNO_BLAST_NORMAL": "Tecno Shock (Normal)",
    "WILDBOLT_STORM": "Electrotormenta",
    "ZAP_CANNON_PLUS": "Electrocañón+",
    "ZEN_HEADBUTT": "Cabezazo Zen",
}

# Tabla oficial de multiplicadores por nivel (1.0 a 50.0 en pasos de 0.5)
CPM_TABLE = [
    0.094, 0.135137432, 0.16639787, 0.192650919, 0.21573247, 0.236572661,
    0.25572005, 0.273530381, 0.29024988, 0.306057377, 0.3210876, 0.335445036,
    0.34921268, 0.362457751, 0.37523559, 0.387592406, 0.39956728, 0.411193551,
    0.4225, 0.432926419, 0.44310755, 0.453059958, 0.46279839, 0.472336083,
    0.48168495, 0.4908558, 0.49985844, 0.508701765, 0.51739395, 0.525942511,
    0.53435433, 0.542635767, 0.55079269, 0.558830576, 0.56675452, 0.574569153,
    0.58227891, 0.589887917, 0.5974, 0.604818814, 0.61215729, 0.619399365,
    0.62656713, 0.633644533, 0.64065295, 0.647576426, 0.65443063, 0.661214806,
    0.667934, 0.674577537, 0.68116492, 0.687680648, 0.69414365, 0.700538673,
    0.70688421, 0.713164996, 0.71939909, 0.725571552, 0.7317, 0.734741009,
    0.73776948, 0.740785574, 0.74378943, 0.746781211, 0.74976104, 0.752729087,
    0.75568551, 0.758630378, 0.76156384, 0.764486065, 0.76739717, 0.770297266,
    0.7731865, 0.776064962, 0.77893275, 0.781790055, 0.78463697, 0.787473578,
    0.7903, 0.792803968, 0.79530001, 0.797800015, 0.8003, 0.802799995,
    0.8053, 0.8078, 0.81029999, 0.812799985, 0.81529999, 0.81779999,
    0.82029999, 0.82279999, 0.82529999, 0.82779999, 0.83029999, 0.83279999,
    0.83529999, 0.83779999, 0.84029999,
]


def _nombre_legible_carpeta(folder_name):
    """Devuelve la traducción en NOMBRES_COPAS o un fallback legible en español."""
    clave = folder_name.strip().lower()
    if clave in NOMBRES_COPAS:
        return NOMBRES_COPAS[clave]
    limpio = re.sub(r"[_-]+", " ", folder_name).strip()
    limpio = re.sub(r"(?<=[a-z])(?=[A-Z0-9])", " ", limpio)
    palabras = [p.capitalize() if not p.isupper() else p for p in limpio.split()]
    titulo = " ".join(palabras) if palabras else folder_name
    if not titulo.lower().startswith(("copa ", "liga ", "frente ", "laic")):
        return f"Copa {titulo}"
    return titulo


def _etiqueta_pc_copa(pc):
    return "Sin límite" if pc == 10000 else f"{pc} PC"


def descubrir_ligas_y_copas():
    """Construye LIGAS_CFG con las 3 ligas principales y todas las copas detectadas en rankings/."""
    cfg_list = [
        {
            "key": "super",
            "folder": "all",
            "pc": 1500,
            "label": "Liga Super (1500 PC)",
            "ineligible_key": "greatLeagueIneligible",
            "level_mode": "cp1500",
            "is_cup": False,
        },
        {
            "key": "ultra",
            "folder": "all",
            "pc": 2500,
            "label": "Liga Ultra (2500 PC)",
            "ineligible_key": "ultraLeagueIneligible",
            "level_mode": "cp2500",
            "is_cup": False,
        },
        {
            "key": "master",
            "folder": "all",
            "pc": 10000,
            "label": "Liga Master (Sin límite)",
            "ineligible_key": "masterLeagueIneligible",
            "level_mode": "master50",
            "is_cup": False,
        },
    ]

    if not RANKINGS_DIR.exists():
        return cfg_list

    claves_usadas = {item["key"] for item in cfg_list}
    subcarpetas = sorted(
        (d for d in RANKINGS_DIR.iterdir() if d.is_dir() and d.name != "all"),
        key=lambda d: d.name.lower(),
    )

    for sub in subcarpetas:
        overall_dir = sub / "overall"
        if not overall_dir.is_dir():
            continue

        pcs_encontrados = [
            pc for pc in LIMITES_PC_SOPORTADOS
            if (overall_dir / f"rankings-{pc}.json").exists()
        ]
        if not pcs_encontrados:
            continue

        nombre_base = _nombre_legible_carpeta(sub.name)
        multiples_pcs = len(pcs_encontrados) > 1

        for pc in pcs_encontrados:
            if multiples_pcs:
                key_candidata = f"{sub.name}_{pc}"
                label_copa = f"{nombre_base} ({_etiqueta_pc_copa(pc)})"
            else:
                key_candidata = sub.name
                if f"({pc}" in nombre_base or (pc == 10000 and ("master" in nombre_base.lower() or "sin límite" in nombre_base.lower())):
                    label_copa = nombre_base
                else:
                    label_copa = f"{nombre_base} ({_etiqueta_pc_copa(pc)})"

            if key_candidata in claves_usadas:
                key_candidata = f"{sub.name}_{pc}"
            claves_usadas.add(key_candidata)

            cfg_list.append({
                "key": key_candidata,
                "folder": sub.name,
                "pc": pc,
                "label": label_copa,
                "ineligible_key": None,
                "level_mode": "master50" if pc == 10000 else f"cp{pc}",
                "is_cup": True,
            })

    return cfg_list


LIGAS_CFG = descubrir_ligas_y_copas()

for req in (GAMEMASTER, RANKING_SUPER, TEMPLATE_HTML, LICENSE_TXT):
    if not req.exists():
        raise FileNotFoundError(f"Falta el archivo requerido: {req}")

with GAMEMASTER.open(encoding="utf-8") as f:
    gm = json.load(f)

pokemon = {p["speciesId"]: p for p in gm.get("pokemon", [])}
moves = {m["moveId"]: m for m in gm.get("moves", [])}


def f32(x):
    """Convierte un número a coma flotante IEEE-754 de 32 bits (float32)."""
    return struct.unpack("f", struct.pack("f", float(x)))[0]


def nombre(s):
    for en, es in NOMBRES.items():
        s = s.replace(en, es)
    return s


def mov(m):
    """Construye el diccionario compacto de un movimiento con su nombre pretraducido al español."""
    mid = m["moveId"]
    if mid in ATAQUES_ES:
        nombre_es = ATAQUES_ES[mid]
    elif mid.endswith("_PLUS") and mid[:-5] in ATAQUES_ES:
        nombre_es = f"{ATAQUES_ES[mid[:-5]]}+"
    else:
        nombre_es = m["name"]
    return {
        "id": mid,
        "n": nombre_es,
        "t": m["type"],
        "p": m.get("power", 0),
        "e": m.get("energy", 0),
        "g": m.get("energyGain", 0),
        "u": m.get("turns", 1),
    }


def calcular_nivel_optimo(p, pc_cap):
    """Calcula el nivel con mayor producto de estadísticas bajo pc_cap usando precisión float32."""
    bs = p.get("baseStats", {})
    ba, bd, bh = bs.get("atk", 10), bs.get("def", 10), bs.get("hp", 10)
    mejor_sp = f32(-1.0)
    mejor_nivel = 40.0
    ten_f32 = f32(10.0)
    cpm_f32 = [f32(c) for c in CPM_TABLE]

    for a in range(16):
        atk_sum = f32(ba + a)
        for d in range(16):
            def_sum = f32(bd + d)
            sqrt_d = f32(math.sqrt(def_sum))
            for h in range(16):
                hp_sum = f32(bh + h)
                sqrt_h = f32(math.sqrt(hp_sum))
                factor = f32(f32(f32(atk_sum * sqrt_d) * sqrt_h) / ten_f32)
                lo, hi, best_idx = 0, len(cpm_f32) - 1, 0
                while lo <= hi:
                    mid = (lo + hi) // 2
                    c = cpm_f32[mid]
                    c2 = f32(c * c)
                    prod_cp = f32(factor * c2)
                    cp = max(10, int(prod_cp))
                    if cp <= pc_cap:
                        best_idx = mid
                        lo = mid + 1
                    else:
                        hi = mid - 1
                c = cpm_f32[best_idx]
                atk_real = f32(atk_sum * c)
                def_real = f32(def_sum * c)
                hp_real = max(10, int(f32(hp_sum * c)))
                sp = f32(f32(atk_real * def_real) * f32(hp_real))
                if sp > mejor_sp:
                    mejor_sp = sp
                    mejor_nivel = 1.0 + best_idx * 0.5
    return int(mejor_nivel) if mejor_nivel.is_integer() else mejor_nivel


def nivel_liga(p, level_mode, pc_cap):
    if level_mode == "master50":
        return 50
    default_ivs = p.get("defaultIVs", {}).get(level_mode)
    if default_ivs:
        return default_ivs[0]
    return calcular_nivel_optimo(p, pc_cap)


def construir_liga(cfg):
    formato_dir = RANKINGS_DIR / cfg["folder"]
    pc_filename = f"rankings-{cfg['pc']}.json"
    general_path = formato_dir / "overall" / pc_filename
    if not general_path.exists():
        return None

    no_elegibles = set(gm.get(cfg["ineligible_key"], [])) if cfg["ineligible_key"] else set()
    scores_por_especie = {}
    moveset_por_especie = {}
    especies_en_liga = []
    vistas = set()

    roles_a_cargar = []
    for raw_role, es_role in ROLES_MAP.items():
        fpath = formato_dir / raw_role / pc_filename
        if fpath.exists():
            roles_a_cargar.append((es_role, fpath))

    if formato_dir.exists():
        for sub in sorted(formato_dir.iterdir()):
            if sub.is_dir() and sub.name not in ROLES_MAP:
                fpath = sub / pc_filename
                if fpath.exists():
                    roles_a_cargar.append((sub.name, fpath))

    for rol_es, fpath in roles_a_cargar:
        try:
            with fpath.open(encoding="utf-8") as f:
                lista_rol = json.load(f)
        except Exception:
            continue

        if not isinstance(lista_rol, list):
            continue

        for r in lista_rol:
            if not isinstance(r, dict):
                continue
            sid = r.get("speciesId")
            p = pokemon.get(sid)
            if not p or sid in no_elegibles or p.get("released") is False:
                continue
            ms = r.get("moveset", [])
            if not ms or ms[0] not in moves:
                continue

            scores_por_especie.setdefault(sid, {})[rol_es] = r.get("score")
            if sid not in moveset_por_especie or rol_es == "general":
                moveset_por_especie[sid] = ms

            if sid not in vistas:
                vistas.add(sid)
                especies_en_liga.append(sid)

    salida = []
    for sid in especies_en_liga:
        p = pokemon[sid]
        ms = moveset_por_especie[sid]
        rapido = mov(moves[ms[0]])
        cargados = [mov(moves[m]) for m in ms[1:] if m != "none" and m in moves]
        bs = p.get("baseStats", {})
        elite = set(p.get("eliteMoves", []))
        salida.append({
            "i": sid,
            "sc": scores_por_especie.get(sid, {}),
            "n": nombre(p["speciesName"]),
            "t": [t for t in p.get("types", []) if t != "none"],
            "s": [bs.get("atk", 0), bs.get("def", 0), bs.get("hp", 0)],
            "l": nivel_liga(p, cfg["level_mode"], cfg["pc"]),
            "c": p.get("thirdMoveCost"),
            "f": {
                "id": rapido["id"],
                "n": rapido["n"],
                "t": rapido["t"],
                "g": rapido["g"],
                "u": rapido["u"],
                "x": 1 if rapido["id"] in elite else 0,
            },
            "m": [
                {
                    "id": c["id"],
                    "n": c["n"],
                    "t": c["t"],
                    "p": c["p"],
                    "e": c["e"],
                    "x": 1 if c["id"] in elite else 0,
                }
                for c in cargados
            ],
        })

    salida.sort(key=lambda d: d["sc"].get("general", -1), reverse=True)
    return salida


def construir_dex(gm_pokemon):
    """Construye dex.json conservando formas legítimas sin filtrar por repetición de estadísticas base."""
    dex_list = []
    sids_vistos = set()
    nombres_vistos = set()

    for p in gm_pokemon:
        sid = p.get("speciesId", "")
        bs = p.get("baseStats")
        if not sid or not bs or p.get("released") is False or sid.endswith("_shadow"):
            continue

        tags = set(p.get("tags", []))
        if "duplicate" in tags and not ({"mega", "primal"} & tags):
            continue

        if sid in sids_vistos:
            continue
        sids_vistos.add(sid)

        nom = nombre(p["speciesName"]).strip()
        if nom in nombres_vistos:
            nom = f"{nom} ({sid})"
        nombres_vistos.add(nom)

        dex_list.append([sid, nom, bs["atk"], bs["def"], bs["hp"]])

    return dex_list


def _to_float(val):
    if val is None or isinstance(val, bool):
        return None
    try:
        num = float(val)
        return num if math.isfinite(num) else None
    except (TypeError, ValueError):
        return None


def _parse_team_ids(entry):
    if not isinstance(entry, dict):
        return []
    raw = entry.get("team")
    if raw is None:
        raw = entry.get("pokemon") or entry.get("species") or entry.get("members")

    ids = []
    if isinstance(raw, str):
        sep = "|" if "|" in raw else ","
        for part in raw.split(sep):
            sid = part.split(",")[0].strip()
            if sid:
                ids.append(sid)
    elif isinstance(raw, list):
        for item in raw:
            if isinstance(item, str):
                sid = item.split(",")[0].strip()
                if sid:
                    ids.append(sid)
            elif isinstance(item, dict):
                sid = (item.get("speciesId") or item.get("id") or "").strip()
                if sid:
                    ids.append(sid)
    return ids


def _extract_team_metrics(entry):
    games_raw = _to_float(entry.get("games") if "games" in entry else (entry.get("matches") or entry.get("count")))
    wins_raw = _to_float(entry.get("wins"))

    winrate_raw = _to_float(entry.get("winrate") if "winrate" in entry else entry.get("winRate"))
    if winrate_raw is None and wins_raw is not None and games_raw and games_raw > 0:
        winrate_raw = wins_raw / games_raw
    winrate_pct = None
    if winrate_raw is not None:
        winrate_pct = round(winrate_raw * 100, 1) if 0 <= winrate_raw <= 1.0 else round(winrate_raw, 1)

    usage_raw = _to_float(entry.get("usage") if "usage" in entry else (entry.get("usageRate") or entry.get("pickRate")))
    usage_pct = None
    if usage_raw is not None:
        usage_pct = round(usage_raw * 100, 1) if 0 <= usage_raw <= 1.0 else round(usage_raw, 1)

    score_raw = _to_float(entry.get("score") if "score" in entry else (entry.get("rating") or entry.get("weight")))
    score_val = None
    if score_raw is not None:
        score_val = int(score_raw) if score_raw.is_integer() else round(score_raw, 1)

    games_val = int(games_raw) if games_raw is not None and games_raw > 0 else None
    return {
        "score": score_val,
        "winrate": winrate_pct,
        "usage": usage_pct,
        "games": games_val,
    }


def extraer_equipos_meta(cfg, especies_validas):
    if not TRAINING_DIR.exists() or not especies_validas:
        return []

    folder = cfg["folder"]
    pc = cfg["pc"]
    candidatos_archivos = [
        TRAINING_DIR / "analysis" / folder / f"{pc}.json",
        TRAINING_DIR / "analysis" / f"{folder}-{pc}.json",
        TRAINING_DIR / "teams" / folder / f"{pc}.json",
        TRAINING_DIR / "teams" / f"{folder}-{pc}.json",
    ]
    if folder == "all":
        candidatos_archivos.extend([
            TRAINING_DIR / "analysis" / f"{pc}.json",
            TRAINING_DIR / "teams" / f"{pc}.json",
        ])

    por_trio = {}
    for fpath in candidatos_archivos:
        if not fpath.exists():
            continue
        try:
            with fpath.open(encoding="utf-8-sig") as f:
                payload = json.load(f)
        except Exception:
            continue

        if isinstance(payload, dict):
            lista = payload.get("teams")
            if not isinstance(lista, list):
                lista = payload.get("data") if isinstance(payload.get("data"), list) else []
        elif isinstance(payload, list):
            lista = payload
        else:
            lista = []

        for entry in lista:
            ids = _parse_team_ids(entry)
            if len(ids) != 3 or len(set(ids)) != 3:
                continue
            if not all(sid in especies_validas for sid in ids):
                continue

            metrics = _extract_team_metrics(entry)
            clave = tuple(sorted(ids))
            if clave not in por_trio:
                por_trio[clave] = {
                    "ids": ids,
                    **metrics,
                }
            else:
                existente = por_trio[clave]
                for k, v in metrics.items():
                    if existente.get(k) is None and v is not None:
                        existente[k] = v

    if not por_trio:
        return []

    ordenados = sorted(
        por_trio.values(),
        key=lambda t: (
            t["score"] if t["score"] is not None else -1.0,
            t["winrate"] if t["winrate"] is not None else -1.0,
            t["usage"] if t["usage"] is not None else -1.0,
            t["games"] if t["games"] is not None else -1,
        ),
        reverse=True,
    )[:MAX_META_TEAMS]

    salida = []
    for t in ordenados:
        partes_tag = ["Meta PvPoke"]
        if t["winrate"] is not None:
            partes_tag.append(f"{str(t['winrate']).replace('.', ',')} % victorias")
        if t["usage"] is not None:
            partes_tag.append(f"{str(t['usage']).replace('.', ',')} % uso")
        if t["score"] is not None and t["winrate"] is None and t["usage"] is None:
            partes_tag.append(f"Puntuación {str(t['score']).replace('.', ',')}")

        item = {
            "ids": t["ids"],
            "tag": " · ".join(partes_tag),
        }
        for k in ("score", "winrate", "usage", "games"):
            if t[k] is not None:
                item[k] = t[k]
        salida.append(item)

    return salida


def cargar_eventos():
    """Lee eventos.json si existe y valida que sea una lista de objetos con titulo, inicio y fin."""
    if not EVENTOS_JSON.exists():
        return []
    try:
        with EVENTOS_JSON.open(encoding="utf-8") as f:
            raw = json.load(f)
    except Exception as exc:
        print(f"Aviso: No se pudo leer {EVENTOS_JSON.name} ({exc}). Se usará [].")
        return []

    if not isinstance(raw, list):
        print(f"Aviso: {EVENTOS_JSON.name} debe contener una lista JSON. Se usará [].")
        return []

    validos = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        titulo = item.get("titulo")
        inicio = item.get("inicio")
        fin = item.get("fin")
        if not (
            isinstance(titulo, str) and titulo.strip()
            and isinstance(inicio, str) and inicio.strip()
            and isinstance(fin, str) and fin.strip()
        ):
            continue

        inicio_clean = inicio.strip()
        fin_clean = fin.strip()
        todo_el_dia = (
            bool(item["todo_el_dia"])
            if "todo_el_dia" in item
            else ("T" not in inicio_clean and "T" not in fin_clean)
        )
        tipo = item.get("tipo")
        tipo_clean = tipo.strip().lower() if isinstance(tipo, str) and tipo.strip() else "evento"
        desc_raw = item.get("descripcion")
        descripcion = desc_raw.strip() if isinstance(desc_raw, str) else ""
        bonos_raw = item.get("bonos")
        bonos = (
            [b.strip() for b in bonos_raw if isinstance(b, str) and b.strip()]
            if isinstance(bonos_raw, list)
            else []
        )

        validos.append({
            "titulo": titulo.strip(),
            "tipo": tipo_clean,
            "inicio": inicio_clean,
            "fin": fin_clean,
            "todo_el_dia": todo_el_dia,
            "destacado": bool(item.get("destacado", False)),
            "variocolor": bool(item.get("variocolor", False)),
            "descripcion": descripcion,
            "bonos": bonos,
        })

    return validos


def guardar_json(ruta, contenido):
    """Escribe un objeto Python como JSON compacto en UTF-8."""
    with ruta.open("w", encoding="utf-8") as f:
        json.dump(contenido, f, ensure_ascii=False, separators=(",", ":"))


def _formatear_limite_desc(plantilla, limite_txt):
    """Inyecta el límite de PC dinámico en la descripción de la copa."""
    if "{limite}" in plantilla:
        return plantilla.format(limite=limite_txt)
    if re.search(r"(?:hasta\s+\d+\s+PC|sin límite de PC)", plantilla):
        return re.sub(r"(?:hasta\s+\d+\s+PC|sin límite de PC)", limite_txt, plantilla, count=1)
    if plantilla.endswith("."):
        return f"{plantilla[:-1]} {limite_txt}."
    return f"{plantilla} {limite_txt}."


def descripcion_liga(cfg):
    """Devuelve la descripción específica de la copa adaptando dinámicamente su límite de PC."""
    if not cfg["is_cup"]:
        if cfg["key"] == "super":
            return "Los mejores Pokémon y ataques del meta abierto a 1500 PC."
        if cfg["key"] == "ultra":
            return "Clasificación y movimientos recomendados hasta 2500 PC."
        if cfg["key"] == "master":
            return "Clasificación a nivel 50 sin límite de PC."
    limite_txt = "sin límite de PC" if cfg["pc"] == 10000 else f"hasta {cfg['pc']} PC"
    clave_copa = cfg["key"].lower()
    folder_copa = cfg["folder"].lower()
    if clave_copa in DESC_COPAS:
        return _formatear_limite_desc(DESC_COPAS[clave_copa], limite_txt)
    if folder_copa in DESC_COPAS:
        return _formatear_limite_desc(DESC_COPAS[folder_copa], limite_txt)
    return f"Formato temático con restricciones especiales {limite_txt}."


def _ssr_tpill(t):
    color = TIPOS_COLOR.get(t, "#888888")
    label = TIPOS_ES.get(t, t.capitalize())
    return f'<span class="pill"><i style="background:{color}"></i>{html_escape(label)}</span>'


def _ssr_mpill(m):
    color = TIPOS_COLOR.get(m["t"], "#888888")
    star = "*" if m.get("x") else ""
    return f'<span class="pill"><i style="background:{color}"></i>{html_escape(m["n"])}{star}</span>'


def render_ssr_top20(lista_liga):
    """Pre-renderiza en HTML estático el Top 20 de una liga para indexación SEO sin JS."""
    if not lista_liga:
        return ""
    filas = []
    for idx, p in enumerate(lista_liga[:20], start=1):
        tags = []
        if p["i"].endswith("_shadow"):
            tags.append('<span class="tag red">Oscuro (+20 % coste)</span>')
        if p["l"] > 40:
            tags.append('<span class="tag red">Necesita Caramelos XL</span>')
        tags_str = (" " + " ".join(tags)) if tags else ""
        tipos_html = "".join(_ssr_tpill(t) for t in p.get("t", []))
        rapido_html = _ssr_mpill(p["f"])
        cargados_html = "".join(_ssr_mpill(m) for m in p.get("m", []))
        score = p.get("sc", {}).get("general", "–")
        filas.append(
            f'<article class="row"><span class="rk">#{idx}</span>'
            f'<div class="mid"><strong>{html_escape(p["n"])}</strong>{tags_str}'
            f'<div class="pills">{tipos_html}</div>'
            f'<div class="pills"><span class="mu">Rápido</span>{rapido_html}'
            f'<span class="mu">Cargados</span>{cargados_html}</div></div>'
            f'<span class="sc" title="Puntuación en el ranking de PvPoke">{html_escape(str(score))}</span></article>'
        )
    return "".join(filas)


def render_html_page(
    template_str,
    league_meta_json,
    ts_actualizacion,
    lic_html,
    page_title,
    page_desc,
    canonical_url="",
    data_base="",
    init_view="inicio",
    ssr_grid_html="",
):
    """Construye una página HTML completa reemplazando los placeholders de plantilla."""
    html = template_str
    if "/*__LEAGUE_META__*/{}" in html:
        html = html.replace("/*__LEAGUE_META__*/{}", league_meta_json)
    else:
        html = html.replace("__LEAGUE_META__", league_meta_json)

    html = html.replace("__PAGE_TITLE__", html_escape(page_title, quote=True))
    html = html.replace("__PAGE_DESC__", html_escape(page_desc, quote=True))
    html = html.replace("__CANONICAL_URL__", html_escape(canonical_url, quote=True))
    html = html.replace("__DATA_BASE__", data_base)
    html = html.replace("__INIT_VIEW__", init_view)
    html = html.replace("__SSR_GRID__", ssr_grid_html)
    html = html.replace("__TS__", ts_actualizacion)
    html = html.replace("__LIC__", lic_html)

    if init_view != "inicio":
        html = html.replace('<section id="view-inicio" class="view">', '<section id="view-inicio" class="view" hidden>', 1)
        html = html.replace('<section id="view-ranking" class="view" hidden>', '<section id="view-ranking" class="view">', 1)

    return html


copas_activas_norm = {_normalizar_slug_copa(c) for c in COPAS_ACTIVAS_ACTUALES}
copas_orden_lista = [_normalizar_slug_copa(c) for c in COPAS_ACTIVAS_ACTUALES]
datos_ligas = {}
meta_ligas = {}
meta_teams = {}
copas_omitidas = []

ligas_principales_cfg = [c for c in LIGAS_CFG if not c["is_cup"]]
copas_cfg = [c for c in LIGAS_CFG if c["is_cup"]]


def _orden_copa(cfg):
    k = _normalizar_slug_copa(cfg["key"])
    f = _normalizar_slug_copa(cfg["folder"])
    es_activa = k in copas_activas_norm or f in copas_activas_norm
    if es_activa:
        pos = min(
            (copas_orden_lista.index(x) for x in (k, f) if x in copas_orden_lista),
            default=999,
        )
        return (0, pos, cfg["label"].lower(), cfg["pc"])
    return (1, 999, cfg["label"].lower(), cfg["pc"])


copas_cfg_ordenadas = sorted(copas_cfg, key=_orden_copa)

for cfg in ligas_principales_cfg + copas_cfg_ordenadas:
    res_liga = construir_liga(cfg)
    if res_liga:
        is_cup = bool(cfg["is_cup"])
        es_activa = True if not is_cup else (
            _normalizar_slug_copa(cfg["key"]) in copas_activas_norm
            or _normalizar_slug_copa(cfg["folder"]) in copas_activas_norm
        )
        datos_ligas[cfg["key"]] = res_liga
        meta_ligas[cfg["key"]] = {
            "label": cfg["label"],
            "short": cfg["label"].split(" (")[0],
            "capTxt": "para Liga Master" if cfg["level_mode"] == "master50" else f"para {cfg['pc']} PC con su mejor IV",
            "desc": descripcion_liga(cfg),
            "file": f"data/liga_{cfg['key']}.json",
            "isCup": is_cup,
            "active": es_activa,
        }
        especies_validas = {d["i"] for d in res_liga}
        equipos_liga = extraer_equipos_meta(cfg, especies_validas)
        if equipos_liga:
            meta_teams[cfg["key"]] = equipos_liga
    elif cfg["is_cup"]:
        copas_omitidas.append(cfg["key"])

# Detectar ataques usados sin traducción centralizada en ATAQUES_ES (excluyendo variantes _PLUS cuya base ya esté traducida)
usados = set()
for lista in datos_ligas.values():
    for d in lista:
        usados.add(d["f"]["id"])
        for m in d["m"]:
            usados.add(m["id"])

faltantes = sorted(
    (mid, moves[mid]["name"])
    for mid in usados
    if mid not in ATAQUES_ES
    and not (mid.endswith("_PLUS") and mid[:-5] in ATAQUES_ES)
)
ataques_txt = ATAQUES_TXT
if faltantes:
    with ataques_txt.open("w", encoding="utf-8") as f_out:
        for mid, mname in faltantes:
            f_out.write(f'{mid}:"{mname}",\n')
elif ataques_txt.exists():
    ataques_txt.unlink()

dex = construir_dex(gm.get("pokemon", []))
eventos = cargar_eventos()

# Exportar datos externos a dist/data/ eliminando JSON huérfanos anteriores
DATA_DIR.mkdir(parents=True, exist_ok=True)
archivos_liga_validos = {f"liga_{liga_id}.json" for liga_id in datos_ligas}
archivos_huerfanos_eliminados = []
for viejo_json in DATA_DIR.glob("liga_*.json"):
    if viejo_json.name not in archivos_liga_validos:
        try:
            viejo_json.unlink()
            archivos_huerfanos_eliminados.append(viejo_json.name)
        except Exception as exc:
            print(f"Aviso: No se pudo eliminar el archivo huérfano {viejo_json.name} ({exc}).")

guardar_json(DATA_DIR / "dex.json", dex)
guardar_json(DATA_DIR / "eventos.json", eventos)
guardar_json(DATA_DIR / "meta_teams.json", meta_teams)
for liga_id, lista_liga in datos_ligas.items():
    guardar_json(DATA_DIR / f"liga_{liga_id}.json", lista_liga)

# Preparar valores comunes para las plantillas HTML
with TEMPLATE_HTML.open(encoding="utf-8") as f:
    template_src = f.read()

league_meta_json = json.dumps(meta_ligas, ensure_ascii=False, separators=(",", ":"))
raw_ts = str(gm.get("timestamp") or "").replace('"', "").strip()
if raw_ts:
    ts_base = raw_ts.replace("T", " ").replace("Z", "").strip()
    if len(ts_base) == 16:  # YYYY-MM-DD HH:MM sin segundos
        ts_base += ":00"
    ts_actualizacion = ts_base if "(UTC)" in ts_base else f"{ts_base} (UTC)"
else:
    ts_actualizacion = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S (UTC)")

with LICENSE_TXT.open(encoding="utf-8") as f:
    lic = f.read().replace("&", "&amp;").replace("<", "&lt;")

base_url_clean = SITE_BASE_URL.rstrip("/")

# 1. Generar dist/index.html
home_html = render_html_page(
    template_str=template_src,
    league_meta_json=league_meta_json,
    ts_actualizacion=ts_actualizacion,
    lic_html=lic,
    page_title="VivreGO · Herramientas y rankings de Pokémon GO en español",
    page_desc="Rankings PvP de Pokémon GO en español, calculadora de IV y rango para Liga Super, Ultra y Master, analizador de equipos, calculadora de tipos y calendario de eventos.",
    canonical_url=f"{base_url_clean}/",
    data_base="",
    init_view="inicio",
    ssr_grid_html="",
)
with OUTPUT_HTML.open("w", encoding="utf-8") as f:
    f.write(home_html)

# 2. Generar subpáginas estáticas indexables con Top 20 pre-renderizado (ligas principales + copas activas)
PAGINAS_ESTATICAS = [
    {
        "slug": "liga-super",
        "league": "super",
        "title": "Ranking Liga Super (1500 PC) · Pokémon GO PvP en español | VivreGO",
        "desc": "Mejores Pokémon, ataques recomendados, recuentos de energía y puntuaciones para Liga Super (1500 PC) en Pokémon GO.",
        "priority": "0.9",
    },
    {
        "slug": "liga-ultra",
        "league": "ultra",
        "title": "Ranking Liga Ultra (2500 PC) · Pokémon GO PvP en español | VivreGO",
        "desc": "Mejores Pokémon, ataques recomendados, recuentos de energía y puntuaciones para Liga Ultra (2500 PC) en Pokémon GO.",
        "priority": "0.9",
    },
    {
        "slug": "liga-master",
        "league": "master",
        "title": "Ranking Liga Master (Sin límite) · Pokémon GO PvP en español | VivreGO",
        "desc": "Mejores Pokémon a nivel 50, ataques recomendados y puntuaciones para Liga Master en Pokémon GO.",
        "priority": "0.9",
    },
]

for lg_key, m_info in meta_ligas.items():
    if m_info.get("isCup") and m_info.get("active") and lg_key in datos_ligas:
        slug_limpio = re.sub(r"[^a-z0-9-]+", "-", lg_key.lower()).strip("-")
        if not slug_limpio:
            continue
        PAGINAS_ESTATICAS.append({
            "slug": f"copa-{slug_limpio}",
            "league": lg_key,
            "title": f"Ranking {m_info['label']} · Pokémon GO PvP en español | VivreGO",
            "desc": f"{m_info['desc']} Mejores Pokémon y ataques recomendados en español.",
            "priority": "0.8",
        })

# 2b. Limpiar en dist/ las carpetas liga-*/copa-* huérfanas (ligas o copas que ya no se generan)
slugs_validos = {pg["slug"] for pg in PAGINAS_ESTATICAS if pg["league"] in datos_ligas}
carpetas_huerfanas_eliminadas = []
for patron in ("liga-*", "copa-*"):
    for carpeta in DIST_DIR.glob(patron):
        if carpeta.is_dir() and carpeta.name not in slugs_validos:
            shutil.rmtree(carpeta)
            carpetas_huerfanas_eliminadas.append(carpeta.name)

paginas_generadas = []
for pg in PAGINAS_ESTATICAS:
    lg_key = pg["league"]
    if lg_key not in datos_ligas:
        continue
    sub_dir = DIST_DIR / pg["slug"]
    sub_dir.mkdir(parents=True, exist_ok=True)
    ssr_html = render_ssr_top20(datos_ligas[lg_key])
    sub_html = render_html_page(
        template_str=template_src,
        league_meta_json=league_meta_json,
        ts_actualizacion=ts_actualizacion,
        lic_html=lic,
        page_title=pg["title"],
        page_desc=pg["desc"],
        canonical_url=f"{base_url_clean}/{pg['slug']}/",
        data_base="../",
        init_view=f"ranking-{lg_key}",
        ssr_grid_html=ssr_html,
    )
    with (sub_dir / "index.html").open("w", encoding="utf-8") as f:
        f.write(sub_html)
    paginas_generadas.append(f"{pg['slug']}/index.html")

# 3. Generar dist/sitemap.xml con las rutas estáticas generadas
fecha_sitemap = datetime.now(timezone.utc).strftime("%Y-%m-%d")
rutas_sitemap = [(f"{base_url_clean}/", "1.0", "daily")]
for pg in PAGINAS_ESTATICAS:
    if pg["league"] in datos_ligas:
        rutas_sitemap.append((f"{base_url_clean}/{pg['slug']}/", pg.get("priority", "0.8"), "daily"))

sitemap_entries = "\n".join(
    f"  <url>\n"
    f"    <loc>{loc}</loc>\n"
    f"    <lastmod>{fecha_sitemap}</lastmod>\n"
    f"    <changefreq>{freq}</changefreq>\n"
    f"    <priority>{prio}</priority>\n"
    f"  </url>"
    for loc, prio, freq in rutas_sitemap
)
sitemap_xml = (
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    f"{sitemap_entries}\n"
    "</urlset>\n"
)
with SITEMAP_XML.open("w", encoding="utf-8") as f:
    f.write(sitemap_xml)

ligas_principales = [k for k, m in meta_ligas.items() if not m["isCup"]]
copas_activas = [k for k, m in meta_ligas.items() if m["isCup"] and m["active"]]
copas_inactivas = [k for k, m in meta_ligas.items() if m["isCup"] and not m["active"]]
resumen_ligas = ", ".join(f"{k}: {len(v)}" for k, v in datos_ligas.items())
resumen_meta = ", ".join(f"{k}: {len(v)}" for k, v in meta_teams.items()) or "sin datos en training/"
print(f"Generados JSON en {DATA_DIR.relative_to(ROOT_DIR)}/ ({resumen_ligas}; dex: {len(dex)}).")
print(f"Ligas principales ({len(ligas_principales)}): {', '.join(ligas_principales) or 'ninguna'}.")
print(f"Copas activas ({len(copas_activas)}): {', '.join(copas_activas) or 'ninguna'}.")
print(f"Copas inactivas ({len(copas_inactivas)}): {', '.join(copas_inactivas) or 'ninguna'}.")
if archivos_huerfanos_eliminados:
    print(f"Archivos liga_*.json huérfanos eliminados ({len(archivos_huerfanos_eliminados)}): {', '.join(sorted(archivos_huerfanos_eliminados))}.")
if carpetas_huerfanas_eliminadas:
    print(f"Carpetas huérfanas eliminadas de dist/ ({len(carpetas_huerfanas_eliminadas)}): {', '.join(sorted(carpetas_huerfanas_eliminadas))}.")
if copas_omitidas:
    print(f"Copas omitidas por estar vacías o sin datos válidos ({len(copas_omitidas)}): {', '.join(copas_omitidas)}.")
print(f"Generado {OUTPUT_HTML.relative_to(ROOT_DIR)} (actualización: {ts_actualizacion}).")
if paginas_generadas:
    print(f"Páginas estáticas SEO generadas: {', '.join(paginas_generadas)} y sitemap.xml.")
print(f"Equipos del meta ({resumen_meta}).")
print(f"Eventos cargados: {len(eventos)}.")
if faltantes:
    print(f"Ataques sin traducir ({len(faltantes)}/{len(usados)}) guardados en {ATAQUES_TXT.relative_to(ROOT_DIR)}:")
    for mid, mname in faltantes:
        print(f"  {mid}: {mname}")
else:
    print(f"Todos los ataques ({len(usados)}/{len(usados)}) están traducidos; ataques_sin_traducir.txt no fue necesario.")