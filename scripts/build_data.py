"""Genera dist/ a partir de datos_pvpoke/ y config/."""
from datetime import datetime, timezone
import hashlib
from html import escape as h
import json
import math
import os
from pathlib import Path
import re
import shutil
import struct
import sys
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent  # raíz del repositorio
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import shared_config  # noqa: E402
from shared_config import (  # noqa: E402
    ASSET_CSS_MARKER,
    ASSET_JS_MARKER,
    DEFAULT_RANKING_VISIBLE_LIMIT,
    LIGAS_PRINCIPALES,
    MARCADORES_JSON_OPCIONALES,
    MARCADORES_PLANTILLA_REQUERIDOS,
    METADATOS_PVPOKE_ARCHIVO,
    MAX_META_TEAMS,
    MAX_POKEMON_LIGA,
    PC_LIGAS_PRINCIPALES,
    PC_SOPORTADOS,
    TEMPLATE_CANDIDATES,
    TIPOS_COLOR,
    TIPOS_ES,
    cargar_modulo_formats_php,
    leer_modulos_frontend,
    limite_ranking_desde_config,
)

_MOD_FORMATS_PHP = cargar_modulo_formats_php(SCRIPTS_DIR)
_normalizar_slug_copa = _MOD_FORMATS_PHP.normalizar_slug_copa
parsear_formats_php = _MOD_FORMATS_PHP.parsear_formats_php
parsear_formats_php_con_avisos = _MOD_FORMATS_PHP.parsear_formats_php_con_avisos
resolver_copas_activas_desde_config = _MOD_FORMATS_PHP.resolver_copas_activas_desde_config
resolver_copas_activas_detallado = _MOD_FORMATS_PHP.resolver_copas_activas_detallado

CFG = ROOT / "config" / "config.json"
SRC = ROOT / "datos_pvpoke"
DIST = ROOT / "dist"
TOP = MAX_POKEMON_LIGA
DEFAULT_SITE_URL = "https://vivrego.eduardoedu1223r.workers.dev"


def obtener_site_url():
    """Devuelve la URL base pública normalizada sin barra final duplicada."""
    raw = (os.environ.get("VIVREGO_SITE_URL") or "").strip()
    base = raw if raw else DEFAULT_SITE_URL
    return base.rstrip("/")

# Nombre visible en español para cada liga principal de PvPoke.
FORMATOS_ES = {
    "super": "Liga Súper (1500 PC)",
    "ultra": "Liga Ultra (2500 PC)",
    "master": "Liga Master (Sin límite)",
}

# Descripción corta para cada liga principal.
FORMATOS_DESC = {
    "super": "Los mejores Pokémon y ataques del meta abierto a 1500 PC.",
    "ultra": "Clasificación y movimientos recomendados hasta 2500 PC.",
    "master": "Clasificación a nivel 50 sin límite de PC.",
}

# Títulos y resúmenes en español para copas y formatos temáticos.
FORMATOS_META = {
    "mega": {"titulo": "Liga Mega", "resumen": "Permite Pokémon Megaevolucionados en combate."},
    "color_mega": {"titulo": "Copa Color Mega", "resumen": "Solo tipos Fuego, Agua, Planta y Eléctrico; permite Megaevoluciones."},
    "halloween_mega": {"titulo": "Copa Halloween Mega", "resumen": "Solo tipos Veneno, Bicho, Fantasma, Siniestro y Hada; permite Megaevoluciones."},
    "battlefrontier": {"titulo": "Copa Battle Frontier", "resumen": "Formato competitivo de circuito con lista de especies permitidas y baneos específicos."},
    "battlefrontier_master": {"titulo": "Liga Master Battle Frontier", "resumen": "Formato sin límite de PC con reglas y restricciones competitivas de Battle Frontier."},
    "copadiluvio": {"titulo": "Copa Diluvio", "resumen": "Formato temático centrado en tipos Agua, Eléctrico, Planta y Bicho con restricciones específicas."},
    "coupedusillage": {"titulo": "Coupe du Sillage", "resumen": "Copa temática de circuito europeo con restricciones de tipos y especies seleccionadas."},
    "gym_breakers": {"titulo": "Copa Rompegimnasios", "resumen": "Solo se permiten Pokémon de tipo Lucha, Roca, Tierra, Acero y Siniestro."},
    "laic_2027": {"titulo": "Copa LAIC 2027", "resumen": "Formato competitivo del Campeonato Internacional de Latinoamérica 2027."},
    "laic_2027_gbl": {"titulo": "Copa LAIC 2027 GBL", "resumen": "Versión de Liga Combates GO con las reglas y restricciones del LAIC 2027."},
    "liga_ultra": {"titulo": "Liga Ultra", "resumen": "Clasificación y movimientos recomendados hasta 2500 PC."},
    "trail": {"titulo": "Copa Sendero", "resumen": "Solo se permiten Pokémon de tipo Planta, Tierra, Roca, Bicho y Volador."},
    "tsuki": {"titulo": "Copa Tsuki", "resumen": "Copa temática nocturna con restricciones de tipos y especies seleccionadas."},
    "spectral": {"titulo": "Copa Espectral", "resumen": "Solo se permiten Pokémon de tipo Fantasma, Siniestro, Psíquico y Hada."},
    "fable": {"titulo": "Copa Fábula", "resumen": "Solo se permiten Pokémon de tipo Hada, Dragón, Psíquico y Siniestro."},
    "fantasy": {"titulo": "Copa Fantasía", "resumen": "Solo se permiten Pokémon de tipo Dragón, Hada y Acero."},
    "spring": {"titulo": "Copa Primavera", "resumen": "Solo se permiten Pokémon de tipo Agua, Planta y Hada."},
    "summer": {"titulo": "Copa Verano", "resumen": "Solo se permiten Pokémon de tipo Normal, Fuego, Agua, Planta, Eléctrico y Bicho."},
    "holiday": {"titulo": "Copa Festiva", "resumen": "Solo se permiten Pokémon de tipo Normal, Planta, Eléctrico, Hielo, Volador y Fantasma."},
    "halloween": {"titulo": "Copa Halloween", "resumen": "Solo se permiten Pokémon de tipo Veneno, Bicho, Fantasma, Siniestro y Hada."},
    "love": {"titulo": "Copa Amor", "resumen": "Solo se permiten Pokémon de color rojo o rosa."},
    "catch": {"titulo": "Copa Captura", "resumen": "Solo se permiten Pokémon capturados durante la temporada vigente."},
    "element": {"titulo": "Copa Elemento", "resumen": "Solo se permiten Pokémon de tipo Fuego, Agua y Planta en su primera etapa evolutiva."},
    "little": {"titulo": "Copa Chica", "resumen": "Formato para Pokémon en su primera etapa evolutiva."},
    "jungle": {"titulo": "Copa Jungla", "resumen": "Solo se permiten Pokémon de tipo Normal, Planta, Eléctrico, Veneno, Tierra, Volador, Bicho y Siniestro."},
    "littlejungle": {"titulo": "Copa Jungla Chica", "resumen": "Solo se permiten Pokémon de tipo Normal, Planta, Eléctrico, Veneno, Tierra, Volador, Bicho y Siniestro."},
    "fossil": {"titulo": "Copa Fósil", "resumen": "Solo se permiten Pokémon de tipo Agua, Roca y Acero."},
    "electric": {"titulo": "Copa Eléctrica", "resumen": "Solo se permiten Pokémon de tipo Eléctrico."},
    "psychic": {"titulo": "Copa Psíquica", "resumen": "Solo se permiten Pokémon de tipo Psíquico."},
    "fighting": {"titulo": "Copa Lucha", "resumen": "Solo se permiten Pokémon de tipo Lucha."},
    "flying": {"titulo": "Copa Voladora", "resumen": "Solo se permiten Pokémon de tipo Volador."},
    "sunshine": {"titulo": "Copa Luz Solar", "resumen": "Solo se permiten Pokémon de tipo Normal, Fuego, Planta y Tierra."},
    "color": {"titulo": "Copa Color", "resumen": "Solo se permiten Pokémon de tipo Fuego, Agua, Planta y Eléctrico."},
    "evolution": {"titulo": "Copa Evolución", "resumen": "Solo se permiten Pokémon que ya han evolucionado al menos una vez y aún pueden evolucionar."},
    "willpower": {"titulo": "Copa Voluntad", "resumen": "Solo se permiten Pokémon de tipo Lucha, Psíquico y Siniestro."},
    "retro": {"titulo": "Copa Retro", "resumen": "Solo se permiten los 15 tipos clásicos (sin Acero, Siniestro ni Hada)."},
    "kanto": {"titulo": "Copa Kanto", "resumen": "Solo se permiten Pokémon descubiertos en la región de Kanto (#1–#151)."},
    "johto": {"titulo": "Copa Johto", "resumen": "Solo se permiten Pokémon descubiertos en la región de Johto (#152–#251)."},
    "hoenn": {"titulo": "Copa Hoenn", "resumen": "Solo se permiten Pokémon descubiertos en la región de Hoenn (#252–#386)."},
    "sinnoh": {"titulo": "Copa Sinnoh", "resumen": "Solo se permiten Pokémon descubiertos en la región de Sinnoh (#387–#493)."},
    "hisui": {"titulo": "Copa Hisui", "resumen": "Limitada a Pokémon de Sinnoh y formas descubiertas en Hisui."},
    "galar": {"titulo": "Copa Galar", "resumen": "Solo se permiten Pokémon descubiertos en la región de Galar."},
    "alola": {"titulo": "Copa Alola", "resumen": "Solo se permiten Pokémon descubiertos en la región de Alola."},
    "paldea": {"titulo": "Copa Paldea", "resumen": "Solo se permiten Pokémon descubiertos en la región de Paldea."},
    "premier": {"titulo": "Copa Premier", "resumen": "Formato abierto sin Pokémon Legendarios, Singulares ni Ultraentes."},
    "master_premier": {"titulo": "Liga Master Premier", "resumen": "Sin Pokémon Legendarios, Singulares ni Ultraentes."},
    "ultra_premier": {"titulo": "Liga Ultra Premier", "resumen": "Sin Pokémon Legendarios, Singulares ni Ultraentes."},
    "remix": {"titulo": "Copa Remix", "resumen": "Meta alternativo con los Pokémon más usados vetados."},
    "great_remix": {"titulo": "Liga Súper Remix", "resumen": "Meta alternativo con los Pokémon más usados vetados."},
    "ultra_remix": {"titulo": "Liga Ultra Remix", "resumen": "Meta alternativo con los Pokémon más usados vetados."},
    "classic": {"titulo": "Formato Clásico", "resumen": "Solo se permiten Pokémon hasta nivel 40 (sin Caramelos XL)."},
    "master_classic": {"titulo": "Liga Master Clásica", "resumen": "Solo se permiten Pokémon hasta nivel 40 (sin Caramelos XL)."},
    "scroll": {"titulo": "Copa Pergamino", "resumen": "Solo se permiten Pokémon de tipo Agua, Lucha y Siniestro."},
    "archipelago": {"titulo": "Copa Archipiélago", "resumen": "Solo se permiten Pokémon de tipo Agua, Eléctrico, Volador y Dragón."},
    "mountain": {"titulo": "Copa Montaña", "resumen": "Solo se permiten Pokémon de tipo Hielo, Tierra, Roca y Acero."},
    "weather": {"titulo": "Copa Clima", "resumen": "Solo se permiten Pokémon de tipo Fuego, Agua, Hielo y Roca."},
}

TAGS_FORMATO_ES = {
    "mega": "Megaevoluciones",
    "shadow": "Pokémon Oscuros",
    "legendary": "Legendarios",
    "mythical": "Singulares",
    "ultrabeast": "Ultraentes",
    "regional": "formas regionales",
    "starter": "iniciales",
    "baby": "Pokémon bebé",
    "galarian": "formas de Galar",
    "alolan": "formas de Alola",
    "hisuian": "formas de Hisui",
    "paldean": "formas de Paldea",
    "firstevolution": "primera etapa evolutiva",
    "unevolved": "Pokémon sin evolucionar",
}

# Mapeo de los nombres en inglés de los roles de PvPoke a nuestras claves en español.
ROLES_PVPOKE = {
    "overall": "general",
    "leads": "inicios",
    "closers": "cerradores",
    "switches": "cambios",
    "chargers": "cargadores",
    "attackers": "atacantes",
    "consistency": "consistencia",
}

# Nombres canónicos del juego para las combinaciones de tipos duales (en cualquier orden).
TIPOS_DUALES_CANONICOS = {
    frozenset(("normal", "flying")): "Normal / Volador",
    frozenset(("fire", "flying")): "Fuego / Volador",
    frozenset(("water", "flying")): "Agua / Volador",
    frozenset(("electric", "flying")): "Eléctrico / Volador",
    frozenset(("grass", "flying")): "Planta / Volador",
    frozenset(("ice", "flying")): "Hielo / Volador",
    frozenset(("fighting", "flying")): "Lucha / Volador",
    frozenset(("poison", "flying")): "Veneno / Volador",
    frozenset(("ground", "flying")): "Tierra / Volador",
    frozenset(("psychic", "flying")): "Psíquico / Volador",
    frozenset(("bug", "flying")): "Bicho / Volador",
    frozenset(("rock", "flying")): "Roca / Volador",
    frozenset(("ghost", "flying")): "Fantasma / Volador",
    frozenset(("dragon", "flying")): "Dragón / Volador",
    frozenset(("dark", "flying")): "Siniestro / Volador",
    frozenset(("steel", "flying")): "Acero / Volador",
    frozenset(("fairy", "flying")): "Hada / Volador",
}

# Sufijos en inglés de formas en speciesId de PvPoke -> español (más largo primero).
SUFIJOS_FORMA = [
    ("_galarian", "de Galar"),
    ("_alolan", "de Alola"),
    ("_hisuian", "de Hisui"),
    ("_paldean", "de Paldea"),
    ("_origin", "Origen"),
    ("_therian", "Tótem"),
    ("_incarnate", "Avatar"),
    ("_altered", "Modificada"),
    ("_sky", "Cielo"),
    ("_crowned_sword", "Espada Suprema"),
    ("_crowned_shield", "Escudo Supremo"),
    ("_dusk_mane", "Melena Crepuscular"),
    ("_dawn_wings", "Alas del Alba"),
    ("_ultra", "Ultra"),
    ("_mega", "Mega"),
    ("_shadow", "Oscuro"),
]

# Excepciones de nombres de especies de PvPoke donde el título no coincide con el nombre en español.
NOMBRES_ESPECIE = {
    "nidoran_female": "Nidoran ♀",
    "nidoran_male": "Nidoran ♂",
    "mr_mime": "Mr. Mime",
    "mime_jr": "Mime Jr.",
    "mr_rime": "Mr. Rime",
    "farfetchd": "Farfetch'd",
    "sirfetchd": "Sirfetch'd",
    "ho_oh": "Ho-Oh",
    "porygon2": "Porygon2",
    "porygon_z": "Porygon-Z",
    "jangmo_o": "Jangmo-o",
    "hakamo_o": "Hakamo-o",
    "kommo_o": "Kommo-o",
    "type_null": "Código Cero",
    "tapu_koko": "Tapu Koko",
    "tapu_lele": "Tapu Lele",
    "tapu_bulu": "Tapu Bulu",
    "tapu_fini": "Tapu Fini",
    "wo_chien": "Wo-Chien",
    "chien_pao": "Chien-Pao",
    "ting_lu": "Ting-Lu",
    "chi_yu": "Chi-Yu",
    "deoxys_normal": "Deoxys (Normal)",
    "deoxys_attack": "Deoxys (Ataque)",
    "deoxys_defense": "Deoxys (Defensa)",
    "deoxys_speed": "Deoxys (Velocidad)",
    "wormadam_plant": "Wormadam (Planta)",
    "wormadam_sandy": "Wormadam (Arena)",
    "wormadam_trash": "Wormadam (Basura)",
    "rotom_heat": "Rotom Calor",
    "rotom_wash": "Rotom Lavado",
    "rotom_frost": "Rotom Frío",
    "rotom_fan": "Rotom Ventilador",
    "rotom_mow": "Rotom Corte",
    "giratina_altered": "Giratina (Modificada)",
    "giratina_origin": "Giratina (Origen)",
    "shaymin_land": "Shaymin (Tierra)",
    "shaymin_sky": "Shaymin (Cielo)",
    "basculin_red_striped": "Basculin (Raya Roja)",
    "basculin_blue_striped": "Basculin (Raya Azul)",
    "basculin_white_striped": "Basculin (Raya Blanca)",
    "darmanitan_standard": "Darmanitan",
    "darmanitan_galarian_standard": "Darmanitan de Galar",
    "tornadus_incarnate": "Tornadus (Avatar)",
    "tornadus_therian": "Tornadus (Tótem)",
    "thundurus_incarnate": "Thundurus (Avatar)",
    "thundurus_therian": "Thundurus (Tótem)",
    "landorus_incarnate": "Landorus (Avatar)",
    "landorus_therian": "Landorus (Tótem)",
    "keldeo_ordinary": "Keldeo",
    "keldeo_resolute": "Keldeo (Brío)",
    "meloetta_aria": "Meloetta (Lírica)",
    "meloetta_pirouette": "Meloetta (Danza)",
    "meowstic_male": "Meowstic ♂",
    "meowstic_female": "Meowstic ♀",
    "aegislash_shield": "Aegislash (Escudo)",
    "pumpkaboo_small": "Pumpkaboo (Pequeño)",
    "pumpkaboo_average": "Pumpkaboo (Normal)",
    "pumpkaboo_large": "Pumpkaboo (Grande)",
    "pumpkaboo_super": "Pumpkaboo (Extragrande)",
    "gourgeist_small": "Gourgeist (Pequeño)",
    "gourgeist_average": "Gourgeist (Normal)",
    "gourgeist_large": "Gourgeist (Grande)",
    "gourgeist_super": "Gourgeist (Extragrande)",
    "zygarde_10": "Zygarde (10%)",
    "zygarde_50": "Zygarde (50%)",
    "zygarde_complete": "Zygarde (Completa)",
    "oricorio_baile": "Oricorio (Apasionado)",
    "oricorio_pom_pom": "Oricorio (Animado)",
    "oricorio_pau": "Oricorio (Plácido)",
    "oricorio_sensu": "Oricorio (Refinado)",
    "lycanroc_midday": "Lycanroc (Diurno)",
    "lycanroc_midnight": "Lycanroc (Nocturno)",
    "lycanroc_dusk": "Lycanroc (Crepuscular)",
    "wishiwashi_solo": "Wishiwashi (Individual)",
    "wishiwashi_school": "Wishiwashi (Banco)",
    "minior_red": "Minior",
    "toxtricity_amped": "Toxtricity (Aguda)",
    "toxtricity_low_key": "Toxtricity (Grave)",
    "eiscue_ice": "Eiscue (Cara Helada)",
    "eiscue_noice": "Eiscue (Cara Deshielo)",
    "indeedee_male": "Indeedee ♂",
    "indeedee_female": "Indeedee ♀",
    "urshifu_single_strike": "Urshifu (Golpe Brusco)",
    "urshifu_rapid_strike": "Urshifu (Golpe Fluido)",
    "basculegion_male": "Basculegion ♂",
    "basculegion_female": "Basculegion ♀",
    "oinkologne_male": "Oinkologne ♂",
    "oinkologne_female": "Oinkologne ♀",
    "maushold_family_of_four": "Maushold (Familia de Cuatro)",
    "maushold_family_of_three": "Maushold (Familia de Tres)",
    "squawkabilly_green": "Squawkabilly (Plumaje Verde)",
    "squawkabilly_blue": "Squawkabilly (Plumaje Azul)",
    "squawkabilly_yellow": "Squawkabilly (Plumaje Amarillo)",
    "squawkabilly_white": "Squawkabilly (Plumaje Blanco)",
    "palafin_zero": "Palafin (Ingenua)",
    "palafin_hero": "Palafin (Heroica)",
    "tatsugiri_curly": "Tatsugiri (Curvo)",
    "tatsugiri_droopy": "Tatsugiri (Lánguido)",
    "tatsugiri_stretchy": "Tatsugiri (Recto)",
    "dudunsparce_two_segment": "Dudunsparce (Doble)",
    "dudunsparce_three_segment": "Dudunsparce (Triple)",
    "necrozma_dusk_mane": "Necrozma Melena Crepuscular",
    "necrozma_dawn_wings": "Necrozma Alas del Alba",
    "zacian_crowned_sword": "Zacian Espada Suprema",
    "zamazenta_crowned_shield": "Zamazenta Escudo Supremo",
    "kyurem_black": "Kyurem Negro",
    "kyurem_white": "Kyurem Blanco",
}

# Traducciones de ataques rápidos y cargados de PvPoke (en inglés -> español).
ATAQUES_ES = {
    # --- Ataques rápidos ---
    "Acid": "Ácido",
    "Air Slash": "Tajo Aéreo",
    "Astonish": "Impresionar",
    "Bite": "Mordisco",
    "Bubble": "Burbuja",
    "Bug Bite": "Picadura",
    "Bullet Punch": "Puño Bala",
    "Bullet Seed": "Semilladora",
    "Charm": "Encanto",
    "Confusion": "Confusión",
    "Counter": "Contraataque",
    "Cut": "Corte",
    "Dragon Breath": "Dragoaliento",
    "Dragon Tail": "Cola Dragón",
    "Ember": "Ascuas",
    "Extrasensory": "Paranormal",
    "Fairy Wind": "Viento Feérico",
    "Feint Attack": "Finta",
    "Fire Fang": "Colmillo Ígneo",
    "Fire Spin": "Giro Fuego",
    "Frost Breath": "Aliento Helado",
    "Fury Cutter": "Corte Furia",
    "Gust": "Tornado",
    "Hex": "Infortunio",
    "Hidden Power": "Poder Oculto",
    "Ice Fang": "Colmillo Hielo",
    "Ice Shard": "Canto Helado",
    "Incinerate": "Calcinación",
    "Infestation": "Estoicismo",
    "Karate Chop": "Golpe Kárate",
    "Leaf Tornado": "Ciclón de Hojas",
    "Lick": "Lengüetazo",
    "Low Kick": "Patada Baja",
    "Magical Leaf": "Hoja Mágica",
    "Metal Claw": "Garra Metal",
    "Mud Shot": "Disparo Lodo",
    "Mud-Slap": "Bofetón Lodo",
    "Peck": "Picotazo",
    "Poison Jab": "Puya Nociva",
    "Poison Sting": "Picotazo Veneno",
    "Pound": "Destructor",
    "Powder Snow": "Nieve Polvo",
    "Psycho Cut": "Psicocorte",
    "Quick Attack": "Ataque Rápido",
    "Razor Leaf": "Hoja Afilada",
    "Rock Smash": "Golpe Roca",
    "Rock Throw": "Lanzarrocas",
    "Rollout": "Desenrollar",
    "Sand Attack": "Ataque Arena",
    "Scratch": "Arañazo",
    "Shadow Claw": "Garra Umbría",
    "Smack Down": "Antiaéreo",
    "Snarl": "Alarido",
    "Spark": "Chispa",
    "Splash": "Salpicadura",
    "Steel Wing": "Ala de Acero",
    "Sucker Punch": "Golpe Bajo",
    "Tackle": "Placaje",
    "Take Down": "Derribo",
    "Thunder Fang": "Colmillo Rayo",
    "Thunder Shock": "Impactrueno",
    "Transform": "Transformación",
    "Vine Whip": "Látigo Cepa",
    "Volt Switch": "Voltiocambio",
    "Water Gun": "Pistola Agua",
    "Waterfall": "Cascada",
    "Wing Attack": "Ataque Ala",
    "Yawn": "Bostezo",
    "Zen Headbutt": "Cabezazo Zen",
    "Double Kick": "Doble Patada",
    "Rollout (Shadow)": "Desenrollar",
    "Fury Cutter (Shadow)": "Corte Furia",
    "Sand Tomb": "Bucle Arena",
    # --- Ataques cargados ---
    "Aerial Ace": "Golpe Aéreo",
    "Air Cutter": "Aire Afilado",
    "Ancient Power": "Poder Pasado",
    "Aqua Jet": "Acua Jet",
    "Aqua Tail": "Acua Cola",
    "Aura Sphere": "Esfera Aural",
    "Avalanche": "Alud",
    "Blast Burn": "Anillo Ígneo",
    "Blaze Kick": "Patada Ígnea",
    "Blizzard": "Ventisca",
    "Body Slam": "Golpe Cuerpo",
    "Bone Club": "Hueso Palo",
    "Brave Bird": "Pájaro Osado",
    "Brick Break": "Demolición",
    "Brine": "Salmuera",
    "Brutal Swing": "Tajo Brutal",
    "Bubble Beam": "Rayo Burbuja",
    "Bug Buzz": "Zumbido",
    "Bulldoze": "Terratemblor",
    "Close Combat": "A Bocajarro",
    "Crabhammer": "Martillazo",
    "Cross Chop": "Tajo Cruzado",
    "Cross Poison": "Veneno X",
    "Crunch": "Triturar",
    "Dark Pulse": "Pulso Umbrío",
    "Dazzling Gleam": "Brillo Mágico",
    "Dig": "Excavar",
    "Disarming Voice": "Voz Cautivadora",
    "Discharge": "Chispazo",
    "Doom Desire": "Deseo Oculto",
    "Draco Meteor": "Cometa Draco",
    "Dragon Claw": "Garra Dragón",
    "Dragon Pulse": "Pulso Dragón",
    "Drain Punch": "Puño Drenaje",
    "Draining Kiss": "Beso Drenaje",
    "Drill Peck": "Pico Taladro",
    "Drill Run": "Taladradora",
    "Dynamic Punch": "Puño Dinámico",
    "Earth Power": "Tierra Viva",
    "Earthquake": "Terremoto",
    "Energy Ball": "Energibola",
    "Feather Dance": "Danza Pluma",
    "Fell Stinger": "Aguijón Letal",
    "Flame Charge": "Nitrocarga",
    "Flamethrower": "Lanzallamas",
    "Flash Cannon": "Foco Resplandor",
    "Fly": "Vuelo",
    "Focus Blast": "Onda Certera",
    "Foul Play": "Juego Sucio",
    "Freeze Shock": "Rayo Gélido",
    "Freeze-Dry": "Liofilización",
    "Frenzy Plant": "Planta Feroz",
    "Frustration": "Frustración",
    "Future Sight": "Premonición",
    "Giga Impact": "Gigaimpacto",
    "Grass Knot": "Hierba Lazo",
    "Gunk Shot": "Lanza Mugre",
    "Gyro Ball": "Giro Bola",
    "Heat Wave": "Onda Ígnea",
    "Heavy Slam": "Cuerpo Pesado",
    "High Horsepower": "Fuerza Equina",
    "Hurricane": "Vendaval",
    "Hydro Cannon": "Hidrocañón",
    "Hydro Pump": "Hidrobomba",
    "Hyper Beam": "Hiperrayo",
    "Hyper Fang": "Hipercolmillo",
    "Ice Beam": "Rayo Hielo",
    "Ice Punch": "Puño Hielo",
    "Icy Wind": "Viento Hielo",
    "Iron Head": "Cabeza de Hierro",
    "Leaf Blade": "Hoja Aguda",
    "Leaf Storm": "Lluevehojas",
    "Liquidation": "Hidroariete",
    "Low Sweep": "Puntapié",
    "Lunge": "Plancha",
    "Mach Punch": "Ultrapuño",
    "Magnet Bomb": "Bomba Imán",
    "Megahorn": "Megacuerno",
    "Meteor Beam": "Rayo Meteoro",
    "Meteor Mash": "Puño Meteoro",
    "Mirror Shot": "Disparo Espejo",
    "Moonblast": "Fuerza Lunar",
    "Mud Bomb": "Bomba Fango",
    "Muddy Water": "Agua Lodosa",
    "Night Shade": "Tinieblas",
    "Night Slash": "Tajo Umbrío",
    "Oblivion Wing": "Ala Mortífera",
    "Ominous Wind": "Viento Aciago",
    "Outrage": "Enfado",
    "Overheat": "Sofoco",
    "Parabolic Charge": "Carga Parábola",
    "Payback": "Vendetta",
    "Petal Blizzard": "Tormenta Floral",
    "Play Rough": "Carantoña",
    "Poison Fang": "Colmillo Veneno",
    "Power Gem": "Joya de Luz",
    "Power Whip": "Latigazo",
    "Power-Up Punch": "Puño Incremento",
    "Psybeam": "Psicorrayo",
    "Psychic": "Psíquico",
    "Psychic Fangs": "Psicocolmillo",
    "Psystrike": "Onda Mental",
    "Razor Shell": "Concha Filo",
    "Return": "Retroceso",
    "Rock Blast": "Pedrada",
    "Rock Slide": "Avalancha",
    "Rock Tomb": "Tumba Rocas",
    "Rock Wrecker": "Derribarrocas",
    "Sacred Fire": "Fuego Sagrado",
    "Sacred Sword": "Espada Santa",
    "Scald": "Escaldar",
    "Seed Bomb": "Bomba Germen",
    "Shadow Ball": "Bola Sombra",
    "Shadow Bone": "Hueso Sombrío",
    "Shadow Punch": "Puño Sombra",
    "Shadow Sneak": "Sombra Vil",
    "Signal Beam": "Doble Rayo",
    "Silver Wind": "Viento Plata",
    "Sky Attack": "Ataque Aéreo",
    "Sludge": "Residuos",
    "Sludge Bomb": "Bomba Lodo",
    "Sludge Wave": "Onda Tóxica",
    "Solar Beam": "Rayo Solar",
    "Spacial Rend": "Corte Vacío",
    "Sparkling Aria": "Aria Burbuja",
    "Stomp": "Pisotón",
    "Stone Edge": "Roca Afilada",
    "Struggle": "Combate",
    "Submission": "Sumisión",
    "Superpower": "Fuerza Bruta",
    "Surf": "Surf",
    "Swift": "Rapidez",
    "Synchronoise": "Sincrorruido",
    "Thunder": "Trueno",
    "Thunder Punch": "Puño Trueno",
    "Thunderbolt": "Rayo",
    "Trailblaze": "Alborada",
    "Tri Attack": "Triataque",
    "Twister": "Ciclón",
    "Vice Grip": "Agarre",
    "Wild Charge": "Voltio Cruel",
    "X-Scissor": "Tijera X",
    "Zap Cannon": "Electrocañón",
    "Scorching Sands": "Arenas Ardientes",
    "Mystical Fire": "Llama Embrujada",
    "Poltergeist": "Poltergeist",
    "Aqua Cutter": "Acua Tajo",
    "Bitter Blade": "Espada Lamento",
    "Armor Cannon": "Cañón Armadura",
    "Chilling Water": "Agua Fría",
    "Triple Axel": "Triple Axel",
    "Roar of Time": "Distorsión",
    "Ice Burn": "Llama Gélida",
    "V-create": "V de Fuego",
    "V-Create": "V de Fuego",
    "Fusion Bolt": "Rayo Fusión",
    "Fusion Flare": "Llama Fusión",
    "Heart Stamp": "Corazón",
    "Horn Leech": "Asta Drenaje",
    "Icicle Spear": "Carámbano",
    "Pin Missile": "Pin Misil",
    "Rolling Kick": "Patada Giro",
    "Psyshock": "Psicocarga",
    "Precipice Blades": "Filo del Abismo",
    "Origin Pulse": "Pulso Primigenio",
    "Moongeist Beam": "Rayo Umbrío",
    "Sunsteel Strike": "Meteoimpacto",
    "Glaciate": "Mundo Gélido",
    "Dragon Ascent": "Ascenso Draco",
    "Acid Spray": "Bomba Ácida",
    "Acrobatics": "Acróbata",
    "Aeroblast": "Aerochorro",
    "Aqua Step": "Danza Acuática",
    "Aura Wheel": "Rueda Aural",
    "Aurora Beam": "Rayo Aurora",
    "Beak Blast": "Pico Cañón",
    "Behemoth Bash": "Embate Supremo",
    "Behemoth Blade": "Tajo Supremo",
    "Bleakwind Storm": "Vendaval Gélido",
    "Boomburst": "Estruendo",
    "Breaking Swipe": "Vasto Impacto",
    "Charge Beam": "Rayo Carga",
    "Clanging Scales": "Fragor Escamas",
    "Crush Grip": "Agarrón",
    "Darkest Lariat": "Lariat Oscuro",
    "Dive": "Buceo",
    "Double Iron Bash": "Ferropuño Doble",
    "Dragon Energy": "Dracoenergía",
    "Drum Beating": "Batería Asalto",
    "Dynamax Cannon": "Cañón Dinamax",
    "Fire Blast": "Llamarada",
    "Fire Punch": "Puño Fuego",
    "Flame Burst": "Pirotecnia",
    "Flame Wheel": "Rueda Fuego",
    "Flower Trick": "Truco Floral",
    "Flying Press": "Plancha Voladora",
    "Force Palm": "Palmeo",
    "Geomancy": "Geocontrol",
    "Giga Drain": "Gigadrenado",
    "Gigaton Hammer": "Martillo Colosal",
    "Glaive Rush": "Asalto Espadón",
    "High Jump Kick": "Patada Salto Alta",
    "Horn Attack": "Cornada",
    "Iron Tail": "Cola Férrea",
    "Kowtow Cleave": "Genuflexión",
    "Last Resort": "Última Baza",
    "Leafage": "Follaje",
    "Lock On": "Fijar Blanco",
    "Luster Purge": "Resplandor",
    "Magma Storm": "Lluvia Ígnea",
    "Mega Drain": "Megaagotar",
    "Metal Sound": "Eco Metálico",
    "Mind Blown": "Cabeza Sorpresa",
    "Mirror Coat": "Manto Espejo",
    "Mist Ball": "Bola Neblina",
    "Mud Slap": "Bofetón Lodo",
    "Nature's Madness": "Furia Natural",
    "Obstruct": "Obstrucción",
    "Octazooka": "Pulpocañón",
    "Plasma Fists": "Puños Plasma",
    "Poltergeist": "Poltergeist",
    "Present": "Presente",
    "Psycho Boost": "Psicoataque",
    "Psywave": "Psicoonda",
    "Pyro Ball": "Balón Ígneo",
    "Rage Fist": "Puño Furia",
    "Rest": "Descanso",
    "Sandsear Storm": "Simún de Arena",
    "Secret Sword": "Sable Místico",
    "Seed Flare": "Fogonazo",
    "Shadow Force": "Golpe Umbrío",
    "Skull Bash": "Cabezazo",
    "Snipe Shot": "Disparo Certero",
    "Soak": "Anegar",
    "Spirit Shackle": "Puntada Sombría",
    "Struggle Bug": "Estoicismo",
    "Surf": "Surf",
    "Thunder Cage": "Electrojaula",
    "Torch Song": "Canto Ardiente",
    "Triple Axel": "Triple Axel",
    "Upper Hand": "Palma Rauda",
    "Vise Grip": "Agarre",
    "Volt Tackle": "Placaje Eléctrico",
    "Water Pulse": "Hidropulso",
    "Water Shuriken": "Shuriken de Agua",
    "Wildbolt Storm": "Electrotorm.",
    "Wrap": "Constricción",
}


def limpiar_nombre_ataque(nombre):
    """Limpia etiquetas de PvPoke como '(Shadow)' y traduce al español si existe."""
    if not nombre:
        return ""
    limpio = re.sub(r"\s*\([^)]*\)\s*$", "", nombre).strip()
    if limpio in ATAQUES_ES:
        return ATAQUES_ES[limpio]
    if limpio.endswith("+") and limpio[:-1].strip() in ATAQUES_ES:
        return ATAQUES_ES[limpio[:-1].strip()] + "+"
    if "_" in limpio or ((limpio.islower() or limpio.isupper()) and len(limpio) > 2):
        partes = re.sub(r"[_\-]+", " ", limpio).split()
        candidato = " ".join(p.capitalize() for p in partes)
        if candidato in ATAQUES_ES:
            return ATAQUES_ES[candidato]
        return candidato
    return limpio


def traducir_tipo_o_combinacion(tipo_str):
    """Traduce un tipo o combinación de PvPoke ('water', 'water_ground', 'ground_flying') al español."""
    if not tipo_str:
        return ""
    partes = [p.strip().lower() for p in re.split(r"[/ _\s]+", str(tipo_str).strip()) if p.strip()]
    if not partes:
        return ""
    if len(partes) == 1:
        return TIPOS_ES.get(partes[0], partes[0].capitalize())
    canon = TIPOS_DUALES_CANONICOS.get(frozenset(partes))
    if canon:
        return canon
    return " / ".join(TIPOS_ES.get(p, p.capitalize()) for p in partes)


def nombre_especie(species_id, fallback=""):
    """Devuelve el nombre en español de una especie a partir de su speciesId de PvPoke."""
    sid = (species_id or "").strip().lower()
    if sid in NOMBRES_ESPECIE:
        return NOMBRES_ESPECIE[sid]

    for sufijo, etiqueta in SUFIJOS_FORMA:
        if sid.endswith(sufijo):
            base_id = sid[: -len(sufijo)]
            base_nombre = NOMBRES_ESPECIE.get(base_id)
            if not base_nombre:
                partes = [p for p in base_id.split("_") if p]
                base_nombre = " ".join(p.capitalize() for p in partes)
            return f"{base_nombre} {etiqueta}".strip()

    if fallback and not fallback.islower():
        return fallback.strip()

    partes = [p for p in (fallback or sid).replace("-", "_").split("_") if p]
    return " ".join(p.capitalize() for p in partes)


def cargar_config(ruta_cfg=CFG):
    """Carga config.json; si no existe o falla su lectura/JSON, registra aviso y devuelve {}."""
    ruta = Path(ruta_cfg)
    if not ruta.exists():
        return {}
    try:
        data = json.loads(ruta.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeDecodeError) as exc:
        print(f"Aviso: error de E/S al leer {ruta}: {exc}. Se usarán valores por defecto.")
        return {}
    except json.JSONDecodeError as exc:
        print(f"Aviso: JSON corrupto en {ruta} (línea {exc.lineno}, col {exc.colno}): {exc.msg}. Se usarán valores por defecto.")
        return {}
    if not isinstance(data, dict):
        print(f"Aviso: {ruta} no contiene un objeto JSON raíz; se usarán valores por defecto.")
        return {}
    return data


def leer_json(ruta, *, reportar_error=True):
    """Lee un JSON devolviendo el objeto parseado, o None si falta o tiene error de E/S o JSON."""
    p = Path(ruta)
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeDecodeError) as exc:
        if reportar_error:
            print(f"Aviso: error de E/S al leer {p}: {exc}")
        return None
    except json.JSONDecodeError as exc:
        if reportar_error:
            print(f"Aviso: JSON corrupto en {p} (línea {exc.lineno}, col {exc.colno}): {exc.msg}")
        return None


def _unir_lista_es(items):
    limpios = [str(x).strip() for x in items if str(x).strip()]
    if not limpios:
        return ""
    if len(limpios) == 1:
        return limpios[0]
    return ", ".join(limpios[:-1]) + " y " + limpios[-1]


def _etiqueta_pc(pc):
    if pc is None:
        return ""
    return "Sin límite" if int(pc) >= 10000 else f"{int(pc)} PC"


def formatear_titulo_formato(slug, pc_copa=None):
    if slug in FORMATOS_ES:
        return FORMATOS_ES[slug]

    m = re.match(r"^(.+?)_(\d+)$", slug)
    if m:
        base, pc_str = m.group(1), m.group(2)
        pc_num = int(pc_str)
    else:
        base, pc_num = slug, pc_copa

    meta = FORMATOS_META.get(slug) or FORMATOS_META.get(base)
    if meta and meta.get("titulo"):
        base_titulo = meta["titulo"]
    else:
        palabras = [w.capitalize() for w in base.split("_") if w]
        base_titulo = " ".join(palabras) if palabras else slug

    if pc_num is not None:
        return f"{base_titulo} ({_etiqueta_pc(pc_num)})"
    return base_titulo


def _traducir_filtros_formato(filtros, es_exclusion=False):
    frases = []
    for flt in filtros or []:
        if not isinstance(flt, dict):
            continue
        ftype = str(flt.get("filterType") or "").lower()
        vals = flt.get("values") or []
        if not vals:
            continue

        if ftype == "type":
            tipos_es = [TIPOS_ES.get(str(v).lower(), str(v).capitalize()) for v in vals]
            lista = _unir_lista_es(tipos_es)
            if es_exclusion:
                frases.append(f"Excluye Pokémon de tipo {lista}.")
            else:
                frases.append(f"Solo se permiten Pokémon de tipo {lista}.")

        elif ftype == "tag":
            etiquetas = [TAGS_FORMATO_ES.get(str(v).lower(), str(v)) for v in vals]
            lista = _unir_lista_es(etiquetas)
            if es_exclusion:
                frases.append(f"No permite {lista}.")
            else:
                frases.append(f"Permite {lista}.")

        elif ftype in ("generation", "gen"):
            gens = [f"Gen {v}" if str(v).isdigit() else str(v).capitalize() for v in vals]
            lista = _unir_lista_es(gens)
            if es_exclusion:
                frases.append(f"Excluye Pokémon de {lista}.")
            else:
                frases.append(f"Limitado a {lista}.")

        elif ftype == "dex":
            rangos = [str(v) for v in vals]
            if es_exclusion:
                frases.append(f"Excluye rango de Pokédex {', '.join(rangos)}.")
            else:
                frases.append(f"Rango de Pokédex {', '.join(rangos)}.")

        elif ftype == "id" and es_exclusion:
            if len(vals) <= 6:
                nombres = [nombre_especie(str(v)) for v in vals]
                frases.append(f"Baneados: {_unir_lista_es(nombres)}.")
            else:
                frases.append("Incluye lista de Pokémon más usados baneados.")

    return frases


def _traducir_reglas_texto_en(rules):
    frases = []
    for r in rules or []:
        txt = str(r or "").strip()
        if not txt:
            continue
        low = txt.lower()
        if "cp limit" in low or "no cp limit" in low or "at or below" in low:
            continue
        if "mega pokémon are allowed" in low or "mega pokemon are allowed" in low:
            frases.append("Permite Megaevoluciones.")
        elif "mega pokémon are not allowed" in low or "mega pokemon are not allowed" in low:
            frases.append("No permite Megaevoluciones.")
        elif "shadow pokémon are not allowed" in low or "shadow pokemon are not allowed" in low:
            frases.append("No permite Pokémon Oscuros.")
        elif "shadow pokémon are allowed" in low or "shadow pokemon are allowed" in low:
            frases.append("Permite Pokémon Oscuros.")
        elif "legendary, mythical, and mega" in low and "not allowed" in low:
            frases.append("No permite Legendarios, Singulares ni Megaevoluciones.")
        elif "legendary and mythical" in low and "not allowed" in low:
            frases.append("No permite Legendarios ni Singulares.")
        elif m := re.search(r"only\s+(.+?)-type\s+pok[eé]mon\s+are\s+eligible", low):
            raw_types = re.split(r",|\band\b", m.group(1))
            tipos_es = []
            for t in raw_types:
                t_clean = re.sub(r"^-+|-+$", "", t.strip())
                if t_clean:
                    tipos_es.append(TIPOS_ES.get(t_clean, t_clean.capitalize()))
            if tipos_es:
                frases.append(f"Solo se permiten Pokémon de tipo {_unir_lista_es(tipos_es)}.")
    return frases


def construir_textos_formato(slug, pc_copa=None, *, es_copa=False, activa=True, info_formato=None):
    if slug in FORMATOS_ES and slug in FORMATOS_DESC:
        return FORMATOS_ES[slug], FORMATOS_DESC[slug]

    titulo = formatear_titulo_formato(slug, pc_copa=pc_copa)
    base_slug = re.sub(r"_\d+$", "", slug)
    meta = FORMATOS_META.get(slug) or FORMATOS_META.get(base_slug) or {}
    info = info_formato or {}

    partes = []
    pc_efectivo = pc_copa if pc_copa is not None else info.get("cp")
    if pc_efectivo is not None:
        if int(pc_efectivo) >= 10000:
            partes.append("Formato sin límite de PC.")
        else:
            partes.append(f"Formato hasta {int(pc_efectivo)} PC.")

    if info.get("allowMegas") is True:
        partes.append("Permite Megaevoluciones.")
    elif info.get("allowMegas") is False:
        partes.append("No permite Megaevoluciones.")

    if info.get("allowShadows") is False:
        partes.append("No permite Pokémon Oscuros.")

    if info.get("levelCap"):
        partes.append(f"Nivel máximo {int(info['levelCap'])}.")

    reglas_filtros = []
    reglas_filtros.extend(_traducir_filtros_formato(info.get("include"), es_exclusion=False))
    reglas_filtros.extend(_traducir_filtros_formato(info.get("exclude"), es_exclusion=True))
    if not reglas_filtros:
        reglas_filtros.extend(_traducir_reglas_texto_en(info.get("rules")))

    if reglas_filtros:
        partes.extend(reglas_filtros)
    elif meta.get("resumen"):
        partes.append(meta["resumen"])
    else:
        partes.append(f"Clasificación PvP de {titulo}: mejores Pokémon, ataques recomendados y opciones del meta.")

    if not activa:
        partes.append(f"{titulo} (formato de temporada anterior).")

    vistas = set()
    finales = []
    for p in partes:
        if p and p not in vistas:
            vistas.add(p)
            finales.append(p)

    return titulo, " ".join(finales)


def _clave_orden_general(entrada):
    """Devuelve una clave numérica segura para ordenar por `sc["general"]`."""
    if not isinstance(entrada, dict):
        return -math.inf
    sc = entrada.get("sc")
    if not isinstance(sc, dict):
        return -math.inf
    val = sc.get("general")
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        return -math.inf
    num = float(val)
    return num if math.isfinite(num) else -math.inf


from pogo_calc import (  # noqa: E402
    _CPI_F32,
    _LV_C2_F32,
    _LV_F32,
    _calc_cp_f32,
    _calcular_rango1_completo,
    _cpm_f32,
    _f32,
    _stat_prod_f32,
    calcular_conteo_basicos,
    calcular_nivel_rango1,
)


def construir_liga(ruta_ranking, ruta_top_roles, pokemon_idx, moves_idx, inelegibles=frozenset(), top_n=None, *, cp_limit=1500, obligatorio=False):
    """Construye la lista de entradas de ranking para un archivo rankings-<pc>.json."""
    ruta_rk = Path(ruta_ranking)
    if not ruta_rk.exists():
        if obligatorio:
            raise FileNotFoundError(f"Falta archivo de ranking obligatorio: {ruta_rk}")
        return []

    try:
        datos = json.loads(ruta_rk.read_text(encoding="utf-8-sig"))
    except (OSError, UnicodeDecodeError) as exc:
        msg = f"Error de E/S al leer ranking {ruta_rk}: {exc}"
        if obligatorio:
            raise ValueError(msg) from exc
        print(f"Aviso: {msg}; se omite el formato.")
        return []
    except json.JSONDecodeError as exc:
        msg = f"JSON corrupto en ranking {ruta_rk} (línea {exc.lineno}, col {exc.colno}): {exc.msg}"
        if obligatorio:
            raise ValueError(msg) from exc
        print(f"Aviso: {msg}; se omite el formato.")
        return []

    if not isinstance(datos, list):
        msg = f"Estructura JSON inválida en ranking {ruta_rk}: se esperaba una lista."
        if obligatorio:
            raise ValueError(msg)
        print(f"Aviso: {msg}; se omite el formato.")
        return []

    roles_data = None
    if ruta_top_roles and Path(ruta_top_roles).exists():
        roles_data = leer_json(ruta_top_roles, reportar_error=True)

    roles_por_especie = {}
    if isinstance(roles_data, list):
        for entrada_rol in roles_data:
            if not isinstance(entrada_rol, dict):
                continue
            sid = entrada_rol.get("speciesId")
            if not sid:
                continue
            mapa_rol = {}
            for clave_pp, clave_es in ROLES_PVPOKE.items():
                if clave_pp in entrada_rol and entrada_rol[clave_pp] is not None:
                    try:
                        val_rol = float(entrada_rol[clave_pp])
                        if math.isfinite(val_rol):
                            mapa_rol[clave_es] = round(val_rol, 1)
                    except (TypeError, ValueError):
                        pass
            if mapa_rol:
                roles_por_especie[sid] = mapa_rol

    # Respaldo moderno de PvPoke: directorios hermanos leads/, closers/, switches/, chargers/, attackers/, consistency/.
    formato_dir = ruta_rk.parent.parent
    nombre_rk = ruta_rk.name
    for clave_pp, clave_es in ROLES_PVPOKE.items():
        if clave_pp == "overall":
            continue
        ruta_rol_cat = formato_dir / clave_pp / nombre_rk
        if not ruta_rol_cat.is_file():
            continue
        rol_lista = leer_json(ruta_rol_cat, reportar_error=False)
        if not isinstance(rol_lista, list):
            continue
        for entrada_rol in rol_lista:
            if not isinstance(entrada_rol, dict):
                continue
            sid = entrada_rol.get("speciesId")
            raw_sc = entrada_rol.get("score")
            if not sid or raw_sc is None or isinstance(raw_sc, bool):
                continue
            try:
                val_rol = float(raw_sc)
                if math.isfinite(val_rol):
                    roles_por_especie.setdefault(sid, {})[clave_es] = round(val_rol, 1)
            except (TypeError, ValueError):
                continue

    resultado = []
    for item in datos:
        if not isinstance(item, dict):
            continue
        sid = item.get("speciesId")
        if not sid or sid in inelegibles:
            continue
        pk = pokemon_idx.get(sid)
        if not pk:
            continue
        if pk.get("released") is False:
            continue

        moveset = item.get("moveset")
        if not isinstance(moveset, list) or not moveset:
            continue

        fast_id = moveset[0]
        fast_mv = moves_idx.get(fast_id)
        if not fast_mv:
            continue

        elite_moves_pk = {
            str(m).strip()
            for m in list(pk.get("eliteMoves") or []) + list(pk.get("legacyMoves") or [])
            if m
        }

        charged_ids = [m for m in moveset[1:] if m in moves_idx]
        cargados = []
        for mid in charged_ids[:2]:
            mv = moves_idx[mid]
            cargados.append({
                "n": limpiar_nombre_ataque(mv.get("name") or mid),
                "t": (mv.get("type") or "normal").lower(),
                "p": mv.get("power"),
                "e": mv.get("energy"),
                "x": bool(mv.get("legacy")) or (mid in elite_moves_pk),
            })

        sc = dict(roles_por_especie.get(sid, {}))
        if "general" not in sc:
            raw_score = item.get("score")
            if raw_score is not None and not isinstance(raw_score, bool):
                try:
                    val_sc = float(raw_score)
                    sc["general"] = round(val_sc, 1) if math.isfinite(val_sc) else 0.0
                except (TypeError, ValueError):
                    sc["general"] = 0.0
            else:
                sc["general"] = 0.0

        nivel = item.get("level")
        if nivel is None and isinstance(item.get("ivs"), list) and len(item["ivs"]) >= 4:
            nivel = item["ivs"][3]
        if isinstance(nivel, bool) or not isinstance(nivel, (int, float)) or not (1 <= float(nivel) <= 51):
            bs = pk.get("baseStats") if isinstance(pk.get("baseStats"), dict) else {}
            b_atk = bs.get("atk")
            b_def = bs.get("def")
            b_sta = bs.get("hp")
            if all(isinstance(x, (int, float)) and not isinstance(x, bool) and x > 0 for x in (b_atk, b_def, b_sta)):
                nivel = calcular_nivel_rango1((int(b_atk), int(b_def), int(b_sta)), cp_limit, top=50, min_iv=0)
            else:
                nivel = 50 if cp_limit >= 10000 else 1

        coste = pk.get("thirdMoveCost")
        if coste is None and isinstance(pk.get("family"), dict):
            coste = pk["family"].get("thirdMoveCost")

        tipos_raw = pk.get("types") or []
        tipos = [t.lower() for t in tipos_raw if isinstance(t, str) and t.lower() != "none"]

        turns = max(1, round((fast_mv.get("cooldown") or 500) / 500))
        rapido = {
            "n": limpiar_nombre_ataque(fast_mv.get("name") or fast_id),
            "t": (fast_mv.get("type") or "normal").lower(),
            "p": fast_mv.get("power") if fast_mv.get("power") is not None else 0,
            "g": fast_mv.get("energyGain") if fast_mv.get("energyGain") is not None else 0,
            "u": turns,
            "x": bool(fast_mv.get("legacy")) or (fast_id in elite_moves_pk),
        }

        mu_compact = {}
        for m_entry in list(item.get("matchups") or []) + list(item.get("counters") or []):
            if not isinstance(m_entry, dict):
                continue
            opp = m_entry.get("opponent")
            rating = m_entry.get("rating")
            if isinstance(opp, str) and opp.strip() and rating is not None and not isinstance(rating, bool):
                try:
                    val_r = float(rating)
                    if math.isfinite(val_r):
                        mu_compact[opp.strip()] = int(round(val_r))
                except (TypeError, ValueError):
                    continue

        entry = {
            "i": sid,
            "n": nombre_especie(sid, pk.get("speciesName") or item.get("speciesName") or sid),
            "t": tipos,
            "f": rapido,
            "m": cargados,
            "sc": sc,
            "l": nivel,
            "c": coste,
        }
        if mu_compact:
            entry["mu"] = mu_compact
        resultado.append(entry)

    resultado.sort(key=_clave_orden_general, reverse=True)
    return resultado[:top_n] if top_n else resultado


def construir_dex(gamemaster):
    """Construye la lista [[speciesId, nombre_es, atk, def, sta], ...] para la calculadora de IV."""
    pokemon_list = gamemaster.get("pokemon") if isinstance(gamemaster, dict) else None
    if not isinstance(pokemon_list, list):
        return []

    dex = []
    vistos = set()
    for pk in pokemon_list:
        if not isinstance(pk, dict):
            continue
        sid = pk.get("speciesId")
        if not sid or sid in vistos:
            continue
        if pk.get("released") is False:
            continue
        tipos_pk = pk.get("types")
        if not isinstance(tipos_pk, list) or not any(
            isinstance(t, str) and t.strip() and t.strip().lower() != "none" for t in tipos_pk
        ):
            continue
        base_stats = pk.get("baseStats")
        if not isinstance(base_stats, dict):
            continue
        atk = base_stats.get("atk")
        defense = base_stats.get("def")
        sta = base_stats.get("hp")
        if not (
            isinstance(atk, (int, float)) and atk > 0
            and isinstance(defense, (int, float)) and defense > 0
            and isinstance(sta, (int, float)) and sta > 0
        ):
            continue

        vistos.add(sid)
        fast_pool = [m for m in (pk.get("fastMoves") or []) if isinstance(m, str) and m.strip()]
        charged_pool = [m for m in (pk.get("chargedMoves") or []) if isinstance(m, str) and m.strip()]
        legacy_pool = sorted({str(m).strip() for m in list(pk.get("eliteMoves") or []) + list(pk.get("legacyMoves") or []) if isinstance(m, str) and m.strip()})
        tipos_norm = [
            t.strip().lower()
            for t in tipos_pk
            if isinstance(t, str) and t.strip() and t.strip().lower() != "none"
        ]
        nombre_en = str(pk.get("speciesName") or sid).strip()
        nombre_es = nombre_especie(sid, nombre_en)
        dex.append([
            sid,
            nombre_es,
            int(atk),
            int(defense),
            int(sta),
            [fast_pool, charged_pool, legacy_pool],
            tipos_norm,
            nombre_en,
        ])

    dex.sort(key=lambda x: x[1].lower())
    return dex


def _extraer_ids_equipo(entrada):
    """Extrae una lista de hasta 3 speciesId desde distintas estructuras posibles en training/."""
    if isinstance(entrada, list):
        ids = []
        for x in entrada:
            if isinstance(x, str) and x.strip():
                ids.append(x.strip())
            elif isinstance(x, dict):
                sid = x.get("speciesId") or x.get("id") or x.get("species")
                if isinstance(sid, str) and sid.strip():
                    ids.append(sid.strip())
        return ids[:3]

    if not isinstance(entrada, dict):
        return []

    for clave in ("team", "ids", "speciesIds", "pokemon", "members", "lineup"):
        val = entrada.get(clave)
        if isinstance(val, str) and "|" in val:
            ids = []
            for seg in val.split("|"):
                tok = seg.strip().split()[0] if seg.strip() else ""
                if tok:
                    ids.append(tok)
            if len(ids) >= 3:
                return ids[:3]
        if isinstance(val, list) and val:
            ids = []
            for x in val:
                if isinstance(x, str) and x.strip():
                    ids.append(x.strip())
                elif isinstance(x, dict):
                    sid = x.get("speciesId") or x.get("id") or x.get("species")
                    if isinstance(sid, str) and sid.strip():
                        ids.append(sid.strip())
            if len(ids) >= 3:
                return ids[:3]

    for grupo in (("lead", "switch", "closer"), ("p1", "p2", "p3"), ("slot1", "slot2", "slot3")):
        ids = []
        for k in grupo:
            v = entrada.get(k)
            if isinstance(v, str) and v.strip():
                ids.append(v.strip())
            elif isinstance(v, dict):
                sid = v.get("speciesId") or v.get("id")
                if isinstance(v.get("speciesId"), str) and v.get("speciesId").strip():
                    ids.append(v["speciesId"].strip())
                elif isinstance(sid, str) and sid.strip():
                    ids.append(sid.strip())
        if len(ids) == 3:
            return ids

    return []


def _parsear_metrica_numerica(valor):
    if valor is None or isinstance(valor, bool):
        return None
    if isinstance(valor, (int, float)):
        return round(float(valor), 1) if math.isfinite(float(valor)) else None
    if isinstance(valor, str):
        limpio = valor.strip().rstrip("%").replace(",", ".")
        try:
            num = float(limpio)
            return round(num, 1) if math.isfinite(num) else None
        except ValueError:
            return None
    return None


def _normalizar_entrada_meta_team(entrada, orden_fallback=0, total_teams=None):
    """Normaliza una entrada de equipo de training/ al formato esperado por el frontend."""
    ids = _extraer_ids_equipo(entrada)
    if len(ids) != 3 or len(set(ids)) != 3:
        return None

    winrate = None
    usage = None
    score = None
    tag_texto = ""

    if isinstance(entrada, dict):
        for k in ("winrate", "winRate", "win_rate", "wins", "winPct"):
            if k in entrada and winrate is None:
                winrate = _parsear_metrica_numerica(entrada.get(k))
        for k in ("usage", "usageRate", "usage_rate", "freq", "frequency"):
            if k in entrada and usage is None:
                usage = _parsear_metrica_numerica(entrada.get(k))
        if usage is None and total_teams and total_teams > 0:
            games_val = _parsear_metrica_numerica(entrada.get("games") or entrada.get("count"))
            if games_val is not None and games_val > 0:
                usage = round(games_val / float(total_teams) * 100.0, 1)
        for k in ("score", "teamScore", "rating", "points", "avgScore"):
            if k in entrada and score is None:
                score = _parsear_metrica_numerica(entrada.get(k))
        for k in ("tag", "name", "title", "label", "archetype", "style", "notes"):
            v = entrada.get(k)
            if isinstance(v, str) and v.strip():
                tag_texto = v.strip()
                break
        if not tag_texto:
            games_raw = _parsear_metrica_numerica(entrada.get("games") or entrada.get("count"))
            if games_raw is not None:
                tag_texto = f"PvPoke Training ({int(games_raw)} partidas)"

    if not tag_texto:
        tag_texto = f"PvPoke Training #{orden_fallback + 1}"

    sort_key = (
        -(winrate if winrate is not None else -1.0),
        -(usage if usage is not None else -1.0),
        -(score if score is not None else -1.0),
        orden_fallback,
    )

    out = {
        "ids": ids,
        "tag": tag_texto,
    }
    if winrate is not None:
        out["winrate"] = winrate
    if usage is not None:
        out["usage"] = usage
    if score is not None:
        out["score"] = score

    return sort_key, out


def _extraer_lista_equipos_de_json(datos):
    """Extrae la lista cruda de equipos desde distintos formatos de JSON en training/."""
    if isinstance(datos, list):
        return datos
    if isinstance(datos, dict):
        for clave in ("teams", "metaTeams", "topTeams", "data", "results", "lineups", "entries"):
            val = datos.get(clave)
            if isinstance(val, list):
                return val
    return []


def _resolver_claves_liga_training(ruta, base_dir, datos, ligas_validas_por_slug):
    """Resuelve las claves de liga/copa para un JSON de training/ o train/."""
    claves = []
    if isinstance(datos, dict):
        for campo_liga in ("cup", "format", "league", "slug"):
            val_liga = datos.get(campo_liga)
            if isinstance(val_liga, str) and val_liga.strip():
                slug_l = _normalizar_slug_copa(val_liga.strip())
                if slug_l in ligas_validas_por_slug:
                    claves.append(ligas_validas_por_slug[slug_l])
    if claves:
        return claves

    rel_partes = list(ruta.relative_to(base_dir).with_suffix("").parts)
    if len(rel_partes) >= 2 and rel_partes[-1].isdigit():
        pc_num = int(rel_partes[-1])
        cup_slug = _normalizar_slug_copa(rel_partes[-2])
        if cup_slug in ("all", "great", "ultra", "master"):
            pc_map = {1500: "super", 2500: "ultra", 10000: "master"}
            if pc_num in pc_map:
                return [pc_map[pc_num]]
        for cand_slug in (f"{cup_slug}_{pc_num}", cup_slug):
            if cand_slug in ligas_validas_por_slug:
                return [ligas_validas_por_slug[cand_slug]]

    for parte in reversed(rel_partes):
        limpio = re.sub(r"^(?:teams?|meta[-_]?teams?|lineups?)[-_]?", "", parte, flags=re.IGNORECASE)
        limpio = re.sub(r"[-_](?:teams?|meta[-_]?teams?|lineups?)$", "", limpio, flags=re.IGNORECASE)
        if limpio:
            cand_slug = _normalizar_slug_copa(limpio)
            if cand_slug in ligas_validas_por_slug:
                return [ligas_validas_por_slug[cand_slug]]
    return []


def construir_meta_teams(src_dir, ligas_validas_por_slug, valid_species_ids=None, league_species_map=None):
    """Lee datos_pvpoke/training/*.json (o train/*.json) y genera {clave_liga: [equipo, ...]}."""
    archivos = []
    for sub in ("training", "train"):
        sub_dir = Path(src_dir) / sub
        if sub_dir.is_dir():
            for p in sorted(sub_dir.rglob("*.json")):
                if p.is_file():
                    archivos.append((sub_dir, p))
    if not archivos:
        print(f"Aviso: no se encontraron archivos de equipos de entrenamiento en {src_dir}; meta_teams.json quedará vacío ({{}}).")
        return {}

    candidatos_por_liga = {}
    for base_dir, ruta in archivos:
        datos = leer_json(ruta, reportar_error=True)
        if datos is None:
            continue
        crudos = _extraer_lista_equipos_de_json(datos)
        if not crudos:
            continue

        claves_archivo = _resolver_claves_liga_training(ruta, base_dir, datos, ligas_validas_por_slug)
        if not claves_archivo:
            continue

        total_teams = None
        if isinstance(datos, dict) and isinstance(datos.get("properties"), dict):
            total_teams = _parsear_metrica_numerica(datos["properties"].get("totalTeams"))

        for idx_item, entrada in enumerate(crudos):
            norm_item = _normalizar_entrada_meta_team(entrada, idx_item, total_teams=total_teams)
            if not norm_item:
                continue
            _, eq_obj = norm_item
            if valid_species_ids is not None and not all(sid in valid_species_ids for sid in eq_obj["ids"]):
                continue
            for lg_key in claves_archivo:
                if league_species_map and lg_key in league_species_map:
                    if not all(sid in league_species_map[lg_key] for sid in eq_obj["ids"]):
                        continue
                candidatos_por_liga.setdefault(lg_key, []).append(norm_item)

    if not candidatos_por_liga:
        print(f"Aviso: sin tríos válidos en {src_dir}/training o train; meta_teams.json quedará vacío ({{}}).")
        return {}

    resultado = {}
    for lg_key, items in candidatos_por_liga.items():
        items_ordenados = sorted(items, key=lambda par: par[0])
        vistos_trio = set()
        limpios = []
        for _, eq in items_ordenados:
            huella = tuple(sorted(eq["ids"]))
            if huella in vistos_trio:
                continue
            vistos_trio.add(huella)
            limpios.append(eq)
            if len(limpios) >= MAX_META_TEAMS:
                break
        if limpios:
            resultado[lg_key] = limpios

    return resultado


def _validar_marcadores_plantilla(html, ruta_plantilla):
    """Verifica que la plantilla contenga todos los marcadores requeridos antes de inyectar."""
    faltantes = [mk for mk in MARCADORES_PLANTILLA_REQUERIDOS if mk not in html]
    if faltantes:
        raise RuntimeError(
            f"La plantilla {ruta_plantilla} no contiene los marcadores requeridos: {', '.join(faltantes)}"
        )
    for mk in MARCADORES_JSON_OPCIONALES:
        if mk not in html:
            print(f"Aviso: {ruta_plantilla.name} no contiene {mk}; se omitirá su inyección.")


def _inyectar_json_en_marcador(html, marcador_comentario, valor_json):
    """Reemplaza /*__MARCADOR__*/{} por el JSON serializado de forma segura para <script>."""
    payload = json.dumps(valor_json, ensure_ascii=False, separators=(",", ":"))
    payload = payload.replace("</", r"<\/")
    patron = re.compile(re.escape(marcador_comentario) + r"\s*\{\s*\}")
    if not patron.search(html):
        raise RuntimeError(f"No se encontró el patrón {marcador_comentario}{{}} en la plantilla.")
    return patron.sub(lambda _: payload, html, count=1)


def _limpiar_copas_huerfanas(dist_dir, slugs_validos):
    """Elimina carpetas dist/copa-<slug> que ya no correspondan a ninguna copa conocida."""
    if not dist_dir.exists():
        return
    for entrada in dist_dir.iterdir():
        if entrada.is_dir() and entrada.name.startswith("copa-"):
            slug_dir = entrada.name[len("copa-"):]
            if slug_dir not in slugs_validos:
                shutil.rmtree(entrada)


def _limpiar_liga_json_residuales(data_dir, nombres_esperados):
    """Elimina archivos `dist/data/liga_*.json` residuales que no pertenezcan al build actual."""
    if not data_dir.exists():
        return []
    eliminados = []
    for archivo in sorted(data_dir.glob("liga_*.json")):
        if archivo.is_file() and archivo.name not in nombres_esperados:
            archivo.unlink()
            eliminados.append(archivo.name)
    return eliminados


def _render_ssr_grid(entradas_liga, liga_key, cap_txt, max_filas=200):
    """Genera HTML inicial (SSR) de las filas del ranking para inyectar en <div id="grid">."""
    if not entradas_liga:
        return '<p class="mu">No hay datos cargados para esta liga todavía.</p>'

    filas = []
    for idx, p in enumerate(entradas_liga[:max_filas], 1):
        sid = p.get("i") or ""
        nombre = h(str(p.get("n") or ""))
        tipos = p.get("t") if isinstance(p.get("t"), list) else []
        rapido = p.get("f") if isinstance(p.get("f"), dict) else {}
        cargados = p.get("m") if isinstance(p.get("m"), list) else []
        sc = p.get("sc") if isinstance(p.get("sc"), dict) else {}
        nivel = p.get("l")
        coste = p.get("c")

        etiquetas = []
        if isinstance(sid, str) and sid.endswith("_shadow"):
            etiquetas.append('<span class="tag red">Oscuro (+20 % coste)</span>')
        if isinstance(nivel, (int, float)) and nivel > 40:
            etiquetas.append('<span class="tag red">Necesita Caramelos XL</span>')
        etiquetas_html = (" " + " ".join(etiquetas)) if etiquetas else ""

        def _pill_tipo(t):
            color = h(TIPOS_COLOR.get(t, "#888"))
            etq = h(TIPOS_ES.get(t, t))
            return f'<span class="pill"><i style="background:{color}"></i>{etq}</span>'

        def _pill_ataque(m):
            color = h(TIPOS_COLOR.get(m.get("t") or "normal", "#888"))
            mn_txt = h(str(m.get("n") or ""))
            leg_txt = '<span class="pill-legacy" title="Ataque Legacy o de MT élite">Legacy</span>' if m.get("x") else ""
            return f'<span class="pill"><i style="background:{color}"></i>{mn_txt}{leg_txt}</span>'

        g_raw = rapido.get("g")
        g = g_raw if isinstance(g_raw, (int, float)) and g_raw != 0 else 1
        u_raw = rapido.get("u")
        u = int(u_raw) if isinstance(u_raw, (int, float)) and int(u_raw) > 0 else 1
        score_val = sc.get("general")
        score_txt = h(str(score_val)) if score_val is not None else "–"

        items_cargados = []
        for m_idx, m in enumerate(cargados, 1):
            e_raw = m.get("e")
            e_val = e_raw if isinstance(e_raw, (int, float)) else 0
            c_hits = max(1, math.ceil(e_val / g)) if e_val > 0 else 0
            turnos_tot = c_hits * u
            segs_txt = f"{turnos_tot * 0.5:g}".replace(".", ",")
            danio_html = f"{h(str(m.get('p')))} de daño, " if m.get("p") is not None else ""
            m_nom = h(str(m.get("n") or ""))
            m_tipo = h(TIPOS_ES.get(m.get("t") or "", m.get("t") or ""))
            leg_det = ' <span class="pill-legacy" title="Ataque Legacy o de MT élite">Legacy</span>' if m.get("x") else ""
            items_cargados.append(
                f"<li><strong>{m_idx}.º cargado — {m_nom}</strong> ({m_tipo}){leg_det}: "
                f"{danio_html}{h(str(e_val))} de energía · <strong>{c_hits} rápidos necesarios</strong> · {turnos_tot} turnos ({segs_txt} s)</li>"
            )

        nivel_txt = h(str(nivel)) if nivel is not None else "–"
        coste_txt = "sin dato" if coste is None else f"{int(coste):,}".replace(",", ".") + " de polvo estelar"
        turnos_lbl = "turno" if u == 1 else "turnos"
        rapido_nom = h(str(rapido.get("n") or ""))
        rapido_g = h(str(rapido.get("g") if rapido.get("g") is not None else 0))
        rapido_leg = ' <span class="pill-legacy" title="Ataque Legacy o de MT élite">Legacy</span>' if rapido.get("x") else ""

        detalle_html = (
            f'<details class="dt"><summary>Recuentos y coste</summary>'
            f'<p class="mu"><strong>Movimiento rápido:</strong> {rapido_nom}{rapido_leg} (+{rapido_g} de energía, {u} {turnos_lbl}).</p>'
            f'<ul>{"".join(items_cargados)}</ul>'
            f'<p class="mu">Nivel {nivel_txt} {h(cap_txt)}. Desbloquear el 2.º cargado: {h(coste_txt)}.</p>'
            f'</details>'
        )

        fila = (
            f'<article class="row"><span class="rk">#{idx}</span>'
            f'<div class="mid"><strong>{nombre}</strong>{etiquetas_html}'
            f'<div class="pills">{"".join(_pill_tipo(t) for t in tipos)}</div>'
            f'<div class="pills"><span class="mu">Rápido</span>{_pill_ataque(rapido)}'
            f'<span class="mu">Cargados</span>{"".join(_pill_ataque(m) for m in cargados)}</div></div>'
            f'<span class="sc" title="Puntuación en el ranking de PvPoke">{score_txt}</span>'
            f'{detalle_html}</article>'
        )
        filas.append(fila)

    return "\n".join(filas)


def _extraer_y_versionar_assets(plantilla_html, dist_dir, scripts_dir=SCRIPTS_DIR):
    """Ensambla los módulos CSS/JS en dist/assets/app.<hash>.{css,js}, limpia huérfanos e inyecta referencias."""
    if ASSET_CSS_MARKER not in plantilla_html:
        raise RuntimeError(f"No se encontró el marcador {ASSET_CSS_MARKER} en la plantilla.")
    if ASSET_JS_MARKER not in plantilla_html:
        raise RuntimeError(f"No se encontró el marcador {ASSET_JS_MARKER} en la plantilla.")

    modulos = leer_modulos_frontend(scripts_dir)
    if not modulos["css_files"] or not modulos["css_txt"]:
        raise RuntimeError(f"No se encontraron módulos CSS válidos en {modulos['styles_dir']}.")
    if not modulos["js_files"] or not modulos["js_txt"]:
        raise RuntimeError(f"No se encontraron módulos JS válidos en {modulos['js_dir']}.")

    css_txt = modulos["css_txt"]
    js_txt = modulos["js_txt"]
    glosario_marker = "/*__GLOSARIO_PVP__*/[]"
    if glosario_marker in js_txt:
        glosario_path = ROOT / "config" / "glosario.json"
        if not glosario_path.is_file():
            raise RuntimeError(f"No se encontró {glosario_path} para inyectar el glosario PvP.")
        glosario_data = json.loads(glosario_path.read_text(encoding="utf-8"))
        if not isinstance(glosario_data, list):
            raise RuntimeError("config/glosario.json debe ser una lista JSON de términos.")
        glosario_json = json.dumps(glosario_data, ensure_ascii=False, separators=(",", ":")).replace("</", r"<\/")
        js_txt = js_txt.replace(glosario_marker, glosario_json, 1)

    css_hash = hashlib.sha256(css_txt.encode("utf-8")).hexdigest()[:8]
    js_hash = hashlib.sha256(js_txt.encode("utf-8")).hexdigest()[:8]
    css_name = f"app.{css_hash}.css"
    js_name = f"app.{js_hash}.js"

    assets_dir = Path(dist_dir) / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    for viejo in assets_dir.iterdir():
        if not viejo.is_file():
            continue
        if (viejo.name.startswith("app.") and viejo.suffix == ".css" and viejo.name != css_name) or (
            viejo.name.startswith("app.") and viejo.suffix == ".js" and viejo.name != js_name
        ):
            viejo.unlink()

    (assets_dir / css_name).write_text(css_txt + "\n", encoding="utf-8")
    (assets_dir / js_name).write_text(js_txt + "\n", encoding="utf-8")

    og_src = Path(scripts_dir).parent / "assets" / "og-vivrego.png"
    if not og_src.is_file() or og_src.stat().st_size == 0:
        raise FileNotFoundError(f"No se encontró la imagen social en {og_src}")
    shutil.copy2(og_src, assets_dir / "og-vivrego.png")

    shell = plantilla_html.replace(
        ASSET_CSS_MARKER,
        f'<link rel="stylesheet" href="__ASSETS_BASE__{css_name}">',
        1,
    )
    shell = shell.replace(
        ASSET_JS_MARKER,
        f'<script>window.__VIVREGO_BOOT__=__BOOT_JSON__;</script>\n<script defer src="__ASSETS_BASE__{js_name}"></script>',
        1,
    )
    return shell, css_name, js_name


def _compilar_assets_inicio(dist_dir, scripts_dir=SCRIPTS_DIR):
    """Genera asset independiente dist/assets/inicio.<hash>.css sin tocar app.<hash>.{css,js}."""
    css_source = Path(scripts_dir) / "features" / "inicio.css"
    if not css_source.is_file():
        raise FileNotFoundError(f"No se encontró el archivo de estilos de portada: {css_source}")
    css_txt = css_source.read_text(encoding="utf-8").strip()
    css_hash = hashlib.sha256(css_txt.encode("utf-8")).hexdigest()[:8]
    css_name = f"inicio.{css_hash}.css"
    assets_dir = Path(dist_dir) / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    for viejo in assets_dir.iterdir():
        if viejo.is_file() and viejo.name.startswith("inicio.") and viejo.suffix == ".css" and viejo.name != css_name:
            viejo.unlink()
    (assets_dir / css_name).write_text(css_txt + "\n", encoding="utf-8")
    return css_name


def _compilar_assets_mi_caja(dist_dir, scripts_dir=SCRIPTS_DIR):
    """Genera assets independientes dist/assets/mi-caja.<hash>.{css,js} sin tocar app.<hash>.{css,js}."""
    features_dir = Path(scripts_dir) / "features"
    js_sources = (
        features_dir / "mi-caja-store.js",
        features_dir / "mi-caja-cp.js",
        features_dir / "mi-caja.js",
    )
    css_source = features_dir / "mi-caja.css"
    for src_path in (*js_sources, css_source):
        if not src_path.is_file():
            raise FileNotFoundError(f"No se encontró el archivo de Mi Caja: {src_path}")

    js_txt = "\n\n".join(p.read_text(encoding="utf-8").strip() for p in js_sources).strip()
    css_txt = css_source.read_text(encoding="utf-8").strip()
    js_hash = hashlib.sha256(js_txt.encode("utf-8")).hexdigest()[:8]
    css_hash = hashlib.sha256(css_txt.encode("utf-8")).hexdigest()[:8]
    js_name = f"mi-caja.{js_hash}.js"
    css_name = f"mi-caja.{css_hash}.css"

    assets_dir = Path(dist_dir) / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    for viejo in assets_dir.iterdir():
        if not viejo.is_file():
            continue
        if (viejo.name.startswith("mi-caja.") and viejo.suffix == ".js" and viejo.name != js_name) or (
            viejo.name.startswith("mi-caja.") and viejo.suffix == ".css" and viejo.name != css_name
        ):
            viejo.unlink()

    (assets_dir / js_name).write_text(js_txt + "\n", encoding="utf-8")
    (assets_dir / css_name).write_text(css_txt + "\n", encoding="utf-8")
    return css_name, js_name


def _compilar_assets_constructor(dist_dir, scripts_dir=SCRIPTS_DIR):
    """Genera assets independientes dist/assets/constructor.<hash>.{css,js} sin tocar app.<hash>.{css,js}."""
    features_dir = Path(scripts_dir) / "features"
    js_sources = (
        features_dir / "mi-caja-store.js",
        features_dir / "team-builder-engine.js",
        features_dir / "mis-equipos-store.js",
        features_dir / "team-status.js",
        features_dir / "vivrego-coach.js",
        features_dir / "constructor.js",
    )
    css_source = features_dir / "constructor.css"
    for src_path in (*js_sources, css_source):
        if not src_path.is_file():
            raise FileNotFoundError(f"No se encontró el archivo del Constructor: {src_path}")

    js_txt = "\n\n".join(p.read_text(encoding="utf-8").strip() for p in js_sources).strip()
    css_txt = css_source.read_text(encoding="utf-8").strip()
    js_hash = hashlib.sha256(js_txt.encode("utf-8")).hexdigest()[:8]
    css_hash = hashlib.sha256(css_txt.encode("utf-8")).hexdigest()[:8]
    js_name = f"constructor.{js_hash}.js"
    css_name = f"constructor.{css_hash}.css"

    assets_dir = Path(dist_dir) / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)
    for viejo in assets_dir.iterdir():
        if not viejo.is_file():
            continue
        if (viejo.name.startswith("constructor.") and viejo.suffix == ".js" and viejo.name != js_name) or (
            viejo.name.startswith("constructor.") and viejo.suffix == ".css" and viejo.name != css_name
        ):
            viejo.unlink()

    (assets_dir / js_name).write_text(js_txt + "\n", encoding="utf-8")
    (assets_dir / css_name).write_text(css_txt + "\n", encoding="utf-8")
    return css_name, js_name


def _serializar_boot_json(boot_dict):
    payload = json.dumps(boot_dict, ensure_ascii=False, separators=(",", ":"))
    return payload.replace("</", r"<\/")


def _json_ld_script(payload_dict):
    payload = json.dumps(payload_dict, ensure_ascii=False, separators=(",", ":")).replace("</", r"<\/")
    return f'<script type="application/ld+json">{payload}</script>'


def _compactar_html(html_txt):
    """Elimina indentación y líneas vacías redundantes fuera de <pre> y <script>."""
    bloques = re.split(r"(<pre\b.*?</pre>|<script\b.*?</script>)", html_txt, flags=re.S | re.I)
    out = []
    for idx, bloque in enumerate(bloques):
        if idx % 2 == 1:
            out.append(bloque)
            continue
        lineas = [ln.strip() for ln in bloque.splitlines() if ln.strip()]
        out.append("\n".join(lineas))
    return "\n".join(part for part in out if part) + "\n"


def _escribir_pagina_liga(
    shell_html,
    dist_dir,
    clave_liga,
    titulo_formato,
    desc_formato,
    ts,
    licencia,
    ranking_limit,
    entradas_liga,
    cap_txt,
    extra_leagues_meta,
    pvpoke_meta,
    site_url=DEFAULT_SITE_URL,
    dex_ver="",
    build_hash="",
    rotacion_copas=None,
    copas_activas=None,
):
    """Genera dist/liga-<super|ultra|master>/index.html preconfigurada y con ranking SSR."""
    carpeta_liga = dist_dir / f"liga-{clave_liga}"
    carpeta_liga.mkdir(parents=True, exist_ok=True)

    page_title = f"{titulo_formato} — Ranking PvP · VivreGO"
    page_h1 = f"Ranking de {titulo_formato}"
    canonical_url = f"{site_url.rstrip('/')}/liga-{clave_liga}/"
    base_url = f"{site_url.rstrip('/')}/"
    og_image_url = f"{site_url.rstrip('/')}/assets/og-vivrego.png"
    ssr_html = _render_ssr_grid(entradas_liga, clave_liga, cap_txt)
    json_ld_html = _json_ld_script({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url},
            {"@type": "ListItem", "position": 2, "name": "Rankings PvP", "item": f"{base_url}#ranking"},
            {"@type": "ListItem", "position": 3, "name": titulo_formato, "item": canonical_url},
        ],
    })
    boot_json = _serializar_boot_json({
        "ts": ts,
        "buildHash": build_hash,
        "dataBase": "../",
        "initView": f"ranking-{clave_liga}",
        "rankingLimit": ranking_limit,
        "dexVer": dex_ver,
        "rotacionCopas": rotacion_copas or [],
        "copasActivas": copas_activas or [],
        "extraLeagues": extra_leagues_meta,
        "typeMaps": {"es": TIPOS_ES, "color": TIPOS_COLOR},
        "pvpokeMeta": pvpoke_meta,
    })

    html_liga = _compactar_html(
        shell_html
        .replace("__TS__", h(ts))
        .replace("__LIC__", h(licencia))
        .replace("__ASSETS_BASE__", "../assets/")
        .replace("__BOOT_JSON__", boot_json)
        .replace("<!--__JSON_LD__-->", json_ld_html)
        .replace("__PAGE_TITLE__", h(page_title))
        .replace("__PAGE_DESC__", h(desc_formato))
        .replace("__PAGE_H1__", h(page_h1))
        .replace("__OG_IMAGE__", h(og_image_url))
        .replace("__CANONICAL_URL__", h(canonical_url))
        .replace("__SSR_GRID__", ssr_html)
    )
    (carpeta_liga / "index.html").write_text(html_liga, encoding="utf-8")


def _escribir_paginas_pokemon(
    dist_dir,
    gamemaster,
    ligas_construidas,
    moves_idx,
    css_name,
    ts,
    licencia,
    extra_leagues_meta,
    site_url=DEFAULT_SITE_URL,
    rotacion_copas=None,
    copas_activas=None,
    equipos_dest=None,
    meta_teams=None,
    pvpoke_meta=None,
):
    """Genera dist/pokemon/<slug>/index.html (Top 120 principales o copas en rotación, consolidando Oscuros)."""
    pokemon_dir = dist_dir / "pokemon"
    if pokemon_dir.exists():
        shutil.rmtree(pokemon_dir)
    pokemon_dir.mkdir(parents=True, exist_ok=True)

    copas_programadas = set()
    for c in (copas_activas or []):
        if isinstance(c, str) and c.strip():
            copas_programadas.add(_normalizar_slug_copa(c))
    for tramo in (rotacion_copas or []):
        if isinstance(tramo, dict):
            for c in (tramo.get("copas") or []):
                if isinstance(c, str) and c.strip():
                    copas_programadas.add(_normalizar_slug_copa(c))

    # Indexar apariciones por especie base (consolidando variantes _shadow / -shadow)
    apariciones_base = {}
    apariciones_shadow = {}
    for lg_key, entries in ligas_construidas.items():
        if not isinstance(entries, list):
            continue
        es_principal = lg_key in LIGAS_PRINCIPALES
        lg_norm = _normalizar_slug_copa(lg_key)
        meta_lg = extra_leagues_meta.get(lg_key) or {}
        es_copa_programada = (
            lg_norm in copas_programadas
            or bool(meta_lg.get("active"))
        )
        if not es_principal and not es_copa_programada:
            continue

        limite_rk = 120 if es_principal else len(entries)
        for rk, item in enumerate(entries[:limite_rk], 1):
            if not isinstance(item, dict) or not item.get("i"):
                continue
            sid = str(item["i"])
            base_sid = re.sub(r"(?:_shadow|-shadow)$", "", sid)
            if base_sid != sid:
                apariciones_shadow.setdefault(base_sid, []).append((sid, lg_key, rk, item))
                apariciones_base.setdefault(base_sid, [])
            else:
                apariciones_base.setdefault(base_sid, []).append((lg_key, rk, item))

    gm_by_id = {}
    for pk in (gamemaster.get("pokemon") if isinstance(gamemaster, dict) else []) or []:
        if isinstance(pk, dict) and pk.get("speciesId") and pk["speciesId"] not in gm_by_id:
            gm_by_id[pk["speciesId"]] = pk

    base_url = f"{site_url.rstrip('/')}/"
    slugs_generados = []

    FORMAS_DIFERENCIADAS = (
        "alolan", "galarian", "hisuian", "paldean", "mega", "primal", "shadow",
        "origin", "therian", "altered", "sky", "land", "crowned", "dusk", "dawn",
        "zen", "unbound", "black", "white", "resolute", "ordinary", "aria",
        "pirouette", "blade", "shield", "sunny", "rainy", "snowy", "libre",
        "flying", "pop_star", "rock_star", "10", "50", "complete", "hero",
        "ice", "burn", "chill", "douse", "shock",
    )

    def _tiene_forma_diferenciada(sp_id, pk_obj):
        partes = set(re.split(r"[_-]+", str(sp_id).lower()))
        if any(f in partes for f in FORMAS_DIFERENCIADAS):
            return True
        tags = {str(t).lower() for t in (pk_obj.get("tags") or []) if isinstance(t, str)}
        if tags & {"mega", "shadow", "alolan", "galarian", "hisuian", "paldean"}:
            return True
        return False

    candidatos_canonicos = []
    for sid, ap_list in sorted(apariciones_base.items()):
        pk_gm = gm_by_id.get(sid)
        if not pk_gm:
            continue
        base_stats_dict = pk_gm.get("baseStats") or {}
        ba = int(base_stats_dict.get("atk") or 0)
        bd = int(base_stats_dict.get("def") or 0)
        bh = int(base_stats_dict.get("hp") or 0)
        if not (ba > 0 and bd > 0 and bh > 0):
            continue
        tipos_pk = [t.strip().lower() for t in (pk_gm.get("types") or []) if isinstance(t, str) and t.strip() and t.strip().lower() != "none"]
        dex_num = pk_gm.get("dex")
        huella = (dex_num, tuple(sorted(tipos_pk)), ba, bd, bh)
        candidatos_canonicos.append((len(sid), sid, pk_gm, ap_list, tipos_pk, ba, bd, bh, huella))

    # Ordenar de más corto a más largo para que el slug canónico (ej. 'swalot') gane sobre alias internos (ej. 'swalotm')
    candidatos_canonicos.sort(key=lambda c: (c[0], c[1]))
    huellas_vistas = set()
    candidatos_filtrados = []
    for cand in candidatos_canonicos:
        _, sid, pk_gm, ap_list, tipos_pk, ba, bd, bh, huella = cand
        if not _tiene_forma_diferenciada(sid, pk_gm):
            if huella in huellas_vistas:
                continue
            huellas_vistas.add(huella)
        candidatos_filtrados.append(cand)
    slugs_validos = {c[1] for c in candidatos_filtrados}

    for _, sid, pk_gm, ap_list, tipos_pk, ba, bd, bh, huella in candidatos_filtrados:
        nombre_es = nombre_especie(sid, pk_gm.get("speciesName") or sid)
        coste_2 = pk_gm.get("thirdMoveCost")
        candy_2 = pk_gm.get("thirdMoveCandy")
        if candy_2 is None and isinstance(coste_2, (int, float)):
            candy_2 = {10000: 25, 50000: 50, 75000: 75, 100000: 100}.get(int(coste_2))
        if isinstance(coste_2, (int, float)):
            polvo_fmt = f"{int(coste_2):,}".replace(",", ".")
            coste_txt = f"{polvo_fmt} de polvo estelar" + (f" · {int(candy_2)} caramelos" if isinstance(candy_2, (int, float)) else "")
        else:
            coste_txt = "No disponible"

        from pokemon_view import render_ficha_pokemon
        art_dir = pokemon_dir / sid
        art_dir.mkdir(parents=True, exist_ok=True)
        canonical_url = f"{base_url}pokemon/{sid}/"
        desc_pk = f"Ficha PvP de {nombre_es} en Pokémon GO: IV óptimos Rango 1, mejores ataques por liga y conteo exacto de básicos."
        movs_validos = {m.lower().replace("_", "-") for m in moves_idx if m not in _MOVIMIENTOS_EXCLUIDOS and not m.startswith("AEGISLASH_CHARGE_") and (not m.startswith("HIDDEN_POWER_") or m == "HIDDEN_POWER_NORMAL")}
        body_html = render_ficha_pokemon(sid, pk_gm, nombre_es, tipos_pk, ba, bd, bh, coste_txt, ap_list, apariciones_shadow.get(sid, []), moves_idx, extra_leagues_meta, TIPOS_ES, TIPOS_COLOR, FORMATOS_ES, nombre_especie, limpiar_nombre_ataque, _calcular_rango1_completo, slugs_validos, equipos_dest=equipos_dest, meta_teams=meta_teams, ts=ts, pvpoke_meta=pvpoke_meta, movimientos_slugs=movs_validos)
        pk_ld = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url},
                {"@type": "ListItem", "position": 2, "name": "Rankings PvP", "item": f"{base_url}liga-super/"},
                {"@type": "ListItem", "position": 3, "name": nombre_es, "item": canonical_url},
            ],
        }
        (art_dir / "index.html").write_text(
            _render_editorial_shell(
                title=f"{nombre_es} PvP IV, Ataques y Conteo de Básicos — VivreGO",
                desc=desc_pk,
                canonical_url=canonical_url,
                css_href=f"../../assets/{css_name}",
                json_ld_dict=pk_ld,
                body_html=body_html,
                ts=ts,
                licencia=licencia,
                site_url=site_url,
            ),
            encoding="utf-8",
        )
        slugs_generados.append(sid)
    return slugs_generados


_MOVIMIENTOS_EXCLUIDOS = frozenset({
    "STRUGGLE",
    "WRAP_GREEN",
    "WRAP_PINK",
    "TRANSFORM",
    "HYDRO_PUMP_BLASTOISE",
    "WATER_GUN_FAST_BLASTOISE",
    "SCALD_BLASTOISE",
})


def _formatear_buffs_es(mv):
    buffs = mv.get("buffs")
    if not isinstance(buffs, list) or len(buffs) < 2 or not any(buffs):
        return "Sin efectos de estado"
    atk_d, def_d = int(buffs[0] or 0), int(buffs[1] or 0)
    target = "al usuario" if str(mv.get("buffTarget") or "").lower() == "self" else "al rival"
    try:
        prob = round(float(mv.get("buffApplyChance") or 1) * 100)
    except (TypeError, ValueError):
        prob = 100
    partes = []
    if atk_d:
        partes.append(f"{'+' if atk_d > 0 else ''}{atk_d} Ataque")
    if def_d:
        partes.append(f"{'+' if def_d > 0 else ''}{def_d} Defensa")
    return f"{prob} % prob.: {', '.join(partes)} {target}"


def _escribir_paginas_movimientos(
    dist_dir,
    gamemaster,
    moves_idx,
    ligas_construidas,
    pokemon_slugs_set,
    css_name,
    ts,
    licencia,
    *,
    site_url=DEFAULT_SITE_URL,
):
    """Genera dist/movimientos/index.html y dist/movimientos/<slug>/index.html solo para movimientos PvP reales."""
    mov_dir = dist_dir / "movimientos"
    if mov_dir.exists():
        shutil.rmtree(mov_dir)
    mov_dir.mkdir(parents=True, exist_ok=True)

    aprendidos = set()
    legacy_movs = set()
    for pk in (gamemaster.get("pokemon") if isinstance(gamemaster, dict) else []) or []:
        if not isinstance(pk, dict):
            continue
        for field in ("fastMoves", "chargedMoves", "eliteMoves", "legacyMoves"):
            for mid in (pk.get(field) or []):
                if isinstance(mid, str) and mid.strip():
                    mid_c = mid.strip()
                    aprendidos.add(mid_c)
                    if field in ("eliteMoves", "legacyMoves"):
                        legacy_movs.add(mid_c)

    # Indexar Pokémon que usan cada movimiento en ligas principales
    usos_por_mov_id = {}
    for lg_key in ("super", "ultra", "master"):
        entries = ligas_construidas.get(lg_key) or []
        for rk, item in enumerate(entries[:150], 1):
            if not isinstance(item, dict) or not item.get("i"):
                continue
            sid = str(item["i"])
            base_sid = re.sub(r"(?:_shadow|-shadow)$", "", sid)
            nombre_pk = str(item.get("n") or sid)
            f_mv = item.get("f") or {}
            if isinstance(f_mv, dict) and f_mv.get("n"):
                usos_por_mov_id.setdefault(f_mv["n"], []).append((lg_key, rk, sid, base_sid, nombre_pk))
            for cm in (item.get("m") or []):
                if isinstance(cm, dict) and cm.get("n"):
                    usos_por_mov_id.setdefault(cm["n"], []).append((lg_key, rk, sid, base_sid, nombre_pk))

    base_url = f"{site_url.rstrip('/')}/"
    movs_url = f"{base_url}movimientos/"
    slugs_generados = []
    q = chr(34)
    filas_indice_rapidos = []
    filas_indice_cargados = []
    stats_rapidos = []
    stats_cargados = []
    movs_filtrados = []
    conteo_nombres = {}
    for mid, mv in sorted(moves_idx.items()):
        if not isinstance(mid, str) or not isinstance(mv, dict): continue
        if mid not in aprendidos: continue
        if mid in _MOVIMIENTOS_EXCLUIDOS or (mid.startswith("AEGISLASH_CHARGE_") or (mid.startswith("HIDDEN_POWER_") and mid != "HIDDEN_POWER_NORMAL")): continue
        nom_en = str(mv.get("name") or mid)
        nom_es = limpiar_nombre_ataque(nom_en)
        energy_gain = int(mv.get("energyGain") or 0)
        energy_cost = int(mv.get("energy") or 0)
        es_rapido = energy_gain > 0 and energy_cost == 0
        clave_nom = (nom_es, es_rapido)
        conteo_nombres[clave_nom] = conteo_nombres.get(clave_nom, 0) + 1
        movs_filtrados.append((mid, mv, nom_en, nom_es, es_rapido))
    # Precalculo de alternativas por (tipo, es_rapido) usando metricas reales
    _alt_pool = {}
    for _mid, _mv, _nen, _nes, _rap in movs_filtrados:
        _tp = str(_mv.get("type") or "normal").lower()
        _pw = int(_mv.get("power") or 0)
        _eg = int(_mv.get("energyGain") or 0)
        _ec = int(_mv.get("energy") or 0)
        _cd = _mv.get("cooldown")
        _tr = max(1, round(float(_cd) / 500.0)) if isinstance(_cd, (int, float)) and _cd > 0 else 1
        _sl = _mid.lower().replace("_", "-")
        if _rap:
            _sc = round((_pw / _tr) + (_eg / _tr), 2)
            _met = f"DPT {_pw/_tr:.2f} · EPT {_eg/_tr:.2f}".replace(".", ",")
        else:
            _dpe = (_pw / _ec) if _ec > 0 else 0
            _sc = round(_dpe, 2)
            _met = f"{_pw} D · {_ec} E · DPE {_dpe:.2f}".replace(".", ",")
        _alt_pool.setdefault((_tp, _rap), []).append((_sc, _mid, _sl, _nes, _met))
    for _k in _alt_pool:
        _alt_pool[_k].sort(key=lambda x: (-x[0], x[3]))

    for mid, mv, nom_en, nom_es, es_rapido in movs_filtrados:
        slug = mid.lower().replace("_", "-")
        tipo = str(mv.get("type") or "normal").lower()
        tipo_es = TIPOS_ES.get(tipo, tipo)
        tipo_clr = TIPOS_COLOR.get(tipo, "#888")
        power = int(mv.get("power") or 0)
        energy_gain = int(mv.get("energyGain") or 0)
        energy_cost = int(mv.get("energy") or 0)
        cd = mv.get("cooldown")
        turns = max(1, round(float(cd) / 500.0)) if isinstance(cd, (int, float)) and cd > 0 else 1
        cat_label = "Ataque rápido" if es_rapido else "Ataque cargado"
        buff_txt = _formatear_buffs_es(mv)
        duplicado_nombre = conteo_nombres.get((nom_es, es_rapido), 0) > 1
        nom_es_unq = f"{nom_es} [{tipo_es}]" if duplicado_nombre else nom_es
        es_legacy = bool(mv.get("legacy")) or (mid in legacy_movs)
        leg_attr = "1" if es_legacy else "0"
        leg_badge = f' <span class={q}tag{q}>Legacy / Élite</span>' if es_legacy else ""
        usos_raw = sorted(usos_por_mov_id.get(nom_es, []), key=lambda x: (x[1], x[0]))
        top_pks, vistos_pk = [], set()
        for _, _, _, base_sid, nombre_pk in usos_raw:
            if base_sid not in vistos_pk:
                vistos_pk.add(base_sid)
                top_pks.append(nombre_pk)
            if len(top_pks) >= 3: break
        usos_resumen = ", ".join(top_pks) if top_pks else "Uso situacional / copas"
        q_attr = h(f"{nom_es_unq} {nom_en} {tipo_es} {usos_resumen}".lower())
        if es_rapido:
            ept = round(energy_gain / turns, 2)
            dpt = round(power / turns, 2)
            metrica_extra = f"DPT: <strong>{dpt}</strong> · EPT: <strong>{ept}</strong>"
            energia_txt = f"+{energy_gain} energía"
            stats_rapidos.append((nom_es_unq, dpt, ept))
            nota_rap = "Generación rápida" if ept >= 4.0 else ("Alto daño por turno" if dpt >= 3.5 else "Balanceado")
            dpt_txt = f"{dpt:.2f}".replace(".", ",")
            ept_txt = f"{ept:.2f}".replace(".", ",")
            filas_indice_rapidos.append(f'<tr data-type={q}{h(tipo)}{q} data-legacy={q}{leg_attr}{q} data-q={q}{q_attr}{q} data-name={q}{h(nom_es_unq.lower())}{q} data-ept={q}{ept}{q} data-dpt={q}{dpt}{q} data-dmg={q}{power}{q} data-eng={q}{energy_gain}{q} data-turns={q}{turns}{q}><td><a href={q}/movimientos/{h(slug)}/{q}><strong>{h(nom_es_unq)}</strong></a> <span class={q}mu{q}>({h(nom_en)})</span>{leg_badge}</td><td><span class={q}pill{q}><i style={q}background:{h(tipo_clr)}{q}></i>{h(tipo_es)}</span></td><td class={q}num{q}>{turns} t</td><td class={q}num{q}>{power} D</td><td class={q}num{q}>{energy_gain} E</td><td class={q}num{q}>{dpt_txt}</td><td class={q}num{q}><strong>{ept_txt}</strong></td><td class={q}mv-users{q}>{h(usos_resumen)} · {h(nota_rap)}</td></tr>')
        else:
            dpe = round(power / energy_cost, 2) if energy_cost > 0 else 0
            metrica_extra = f"DPE (daño/energía): <strong>{dpe}</strong>"
            energia_txt = f"{energy_cost} energía"
            stats_cargados.append((nom_es_unq, dpe, energy_cost))
            efecto_corto = buff_txt if buff_txt != "Sin efectos secundarios" else usos_resumen
            dpe_txt = f"{dpe:.2f}".replace(".", ",")
            filas_indice_cargados.append(f'<tr data-type={q}{h(tipo)}{q} data-legacy={q}{leg_attr}{q} data-q={q}{q_attr}{q} data-name={q}{h(nom_es_unq.lower())}{q} data-dpe={q}{dpe}{q} data-dmg={q}{power}{q} data-eng={q}{energy_cost}{q}><td><a href={q}/movimientos/{h(slug)}/{q}><strong>{h(nom_es_unq)}</strong></a> <span class={q}mu{q}>({h(nom_en)})</span>{leg_badge}</td><td><span class={q}pill{q}><i style={q}background:{h(tipo_clr)}{q}></i>{h(tipo_es)}</span></td><td class={q}num{q}>{power} D</td><td class={q}num{q}>{energy_cost} E</td><td class={q}num{q}><strong>{dpe_txt}</strong></td><td class={q}mv-users{q}>{h(efecto_corto)}</td></tr>')
        usos_rows = [f'<tr><td>{h(FORMATOS_ES.get(lg_k, lg_k))}</td><td>#{rk}</td><td>' + (f'<a href={q}/pokemon/{h(base_sid)}/{q}>{h(nombre_pk)}</a>' if base_sid in pokemon_slugs_set else h(nombre_pk)) + '</td></tr>' for lg_k, rk, sid, base_sid, nombre_pk in usos_raw[:12]]
        canonical_url = f"{movs_url}{slug}/"
        title_mv = f"{nom_es_unq} ({nom_en}) - {cat_label} PvP · VivreGO"
        desc_mv = f"{nom_es_unq} ({nom_en}) en Pokémon GO PvP: tipo {tipo_es}, {power} de daño, {energia_txt}, {turns} turno(s) y mejores Pokémon que lo usan."
        _alts = [a for a in _alt_pool.get((tipo, es_rapido), []) if a[1] != mid][:3]
        _alts_html = (f'<section class={q}box{q} style={q}margin-top:14px{q}><h2>Mejores alternativas de tipo {h(tipo_es)}</h2><div class={q}tw{q} tabindex={q}0{q}><table><thead><tr><th>Movimiento</th><th>Rendimiento</th></tr></thead><tbody>' + ''.join(f'<tr><td><a href={q}/movimientos/{h(_asl)}/{q}>{h(_anes)}</a></td><td>{h(_amet)}</td></tr>' for _, _, _asl, _anes, _amet in _alts) + '</tbody></table></div></section>') if _alts else ''
        body_mv = f'<article class={q}view{q}><a href={q}/movimientos/{q} class={q}back{q}>← Todos los movimientos PvP</a><h1>{h(nom_es_unq)} ({h(nom_en)})</h1><div class={q}pills{q} style={q}margin-bottom:12px{q}><span class={q}pill{q}><i style={q}background:{h(tipo_clr)}{q}></i>{h(tipo_es)}</span><span class={q}tag{q}>{h(cat_label)}</span>{leg_badge}</div><section class={q}box{q}><h2>Estadísticas en PvP</h2><p>Daño base: <strong>{power}</strong> · Energía: <strong>{h(energia_txt)}</strong> · Duración: <strong>{turns}</strong> turno(s) ({turns * 0.5:g} s)</p><p>{metrica_extra}</p><p class={q}mu{q}>Efectos de estado: <strong>{h(buff_txt)}</strong>.</p></section>' + (f'<section class={q}box{q} style={q}margin-top:14px{q}><h2>Principales Pokémon que lo usan en PvP</h2><div class={q}tw{q} tabindex={q}0{q}><table><thead><tr><th>Liga</th><th>Puesto</th><th>Pokémon</th></tr></thead><tbody>{''.join(usos_rows)}</tbody></table></div></section>' if usos_rows else f'<section class={q}box{q} style={q}margin-top:14px{q}><h2>Uso en el meta</h2><p class={q}mu{q}>Sin presencia destacada en el Top 150 de las ligas principales actuales. Compara sus números con las alternativas de su mismo tipo abajo.</p></section>') + _alts_html + '</article>'
        mv_ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url}, {"@type": "ListItem", "position": 2, "name": "Movimientos PvP", "item": movs_url}, {"@type": "ListItem", "position": 3, "name": nom_es, "item": canonical_url}]}
        art_dir = mov_dir / slug
        art_dir.mkdir(parents=True, exist_ok=True)
        _html_mv = _render_editorial_shell(title=title_mv, desc=desc_mv, canonical_url=canonical_url, css_href=f"../../assets/{css_name}", json_ld_dict=mv_ld, body_html=body_mv, ts=ts, licencia=licencia, site_url=site_url)
        if not usos_rows:
            _html_mv = _html_mv.replace("</head>", '<meta name="robots" content="noindex, follow"></head>', 1)
        (art_dir / "index.html").write_text(_html_mv, encoding="utf-8")
        if usos_rows:
            slugs_generados.append(slug)
    top_dpt = ", ".join([n for n, d, _ in sorted(stats_rapidos, key=lambda x: (-x[1], x[0])) if d >= 4.0][:5]) or "Dragoaliento, Contraataque"
    top_ept = ", ".join([n for n, _, e in sorted(stats_rapidos, key=lambda x: (-x[2], x[0])) if e >= 4.5][:5]) or "Disparo Lodo, Picotazo Veneno"
    top_dpe = ", ".join([n for n, dpe, _ in sorted(stats_cargados, key=lambda x: (-x[1], x[0])) if dpe >= 2.0][:5]) or "Hidrocañón, Planta Feroz"
    avg_dpt_txt = f"{(sum(x[1] for x in stats_rapidos) / len(stats_rapidos)) if stats_rapidos else 0.0:.1f}".replace(".", ",")
    avg_ept_txt = f"{(sum(x[2] for x in stats_rapidos) / len(stats_rapidos)) if stats_rapidos else 0.0:.1f}".replace(".", ",")
    opts_tipos = ''.join(f'<option value={q}{h(tk)}{q}>{h(TIPOS_ES.get(tk, tk))}</option>' for tk in sorted(TIPOS_ES, key=lambda k: TIPOS_ES[k]))
    chips_tipos = f'<button type={q}button{q} class={q}mv-chip is-active{q} data-mv-chip={q}{q}>Todos</button>' + ''.join(f'<button type={q}button{q} class={q}mv-chip{q} data-mv-chip={q}{h(tk)}{q}>{h(TIPOS_ES.get(tk, tk))}</button>' for tk in sorted(TIPOS_ES, key=lambda k: TIPOS_ES[k]))
    mv_script = '<script>(()=>{const qEl=document.getElementById("mv-q"),lEl=document.getElementById("mv-legacy"),sEl=document.getElementById("mv-sort"),pFast=document.getElementById("mv-panel-fast"),pChg=document.getElementById("mv-panel-charged"),cFast=document.getElementById("mv-count-fast"),cChg=document.getElementById("mv-count-charged");if(!sEl||!pFast||!pChg)return;const tabs=[...document.querySelectorAll("[data-mv-tab]")],chips=[...document.querySelectorAll("[data-mv-chip]")];let tab="fast",tp="";const sortOpts={fast:["ept:EPT (Energía por turno)","dpt:DPT (Daño por turno)","dmg:Daño (D)","eng:Energía (E)","turns:Turnos (menor primero)","name:Nombre (A-Z)"],charged:["dpe:DPE (Daño por energía)","dmg:Daño (D)","eng:Energía (E) (menor primero)","name:Nombre (A-Z)"]};function fillSort(){const cur=sEl.value;sEl.innerHTML="";sortOpts[tab].forEach(item=>{const idx=item.indexOf(":"),v=item.slice(0,idx),l=item.slice(idx+1),o=document.createElement("option");o.value=v;o.textContent=l;sEl.appendChild(o);});if(sortOpts[tab].some(item=>item.startsWith(cur+":")))sEl.value=cur;}function apply(){const qv=((qEl&&qEl.value)||"").trim().toLowerCase(),sk=sEl.value;chips.forEach(c=>c.classList.toggle("is-active",c.dataset.mvChip===tp));const panels=[{k:"fast",panel:pFast,cntEl:cFast},{k:"charged",panel:pChg,cntEl:cChg}];panels.forEach(({k,panel,cntEl})=>{const tb=panel.querySelector("tbody"),rows=[...tb.querySelectorAll("tr")];let vis=0;rows.forEach(r=>{const ok=(!tp||r.dataset.type===tp)&&(!lEl||!lEl.checked||r.dataset.legacy==="1")&&(!qv||(r.dataset.q||"").includes(qv));r.hidden=!ok;if(ok)vis++;});rows.sort((a,b)=>{if(sk==="name")return (a.dataset.name||"").localeCompare(b.dataset.name||"");if(sk==="turns"||(k==="charged"&&sk==="eng"))return Number(a.dataset[sk]||0)-Number(b.dataset[sk]||0);return Number(b.dataset[sk]||0)-Number(a.dataset[sk]||0);});rows.forEach(r=>tb.appendChild(r));if(cntEl)cntEl.textContent=vis+" movimientos";});}tabs.forEach(b=>b.addEventListener("click",()=>{tab=b.dataset.mvTab;tabs.forEach(x=>{x.classList.toggle("is-active",x===b);x.setAttribute("aria-selected",String(x===b));});pFast.hidden=tab!=="fast";pChg.hidden=tab!=="charged";fillSort();apply();}));chips.forEach(c=>c.addEventListener("click",()=>{tp=c.dataset.mvChip||"";apply();}));if(qEl)qEl.addEventListener("input",apply);if(lEl)lEl.addEventListener("change",apply);sEl.addEventListener("change",apply);fillSort();apply();})();</script>'
    idx_body = (
        f"<section class={q}view mv-view{q}><a href={q}/{q} class={q}back{q}>← Volver al inicio</a><h1>Movimientos PvP - Pokémon GO</h1>"
        f"<p class={q}sub{q}>Consulta estadísticas detalladas de {len(slugs_generados)} ataques rápidos y cargados en combates de Entrenador: daño, energía, turnos, DPT, EPT, DPE y efectos secundarios.</p>"
        f"<div class={q}mv-tabs{q} role={q}tablist{q} aria-label={q}Categoría de movimiento{q}>"
        f"<button type={q}button{q} class={q}mv-tab is-active{q} role={q}tab{q} aria-selected={q}true{q} aria-controls={q}mv-panel-fast{q} data-mv-tab={q}fast{q}><strong>Ataques Rápidos</strong><span id={q}mv-count-fast{q}>{len(filas_indice_rapidos)} movimientos</span></button>"
        f"<button type={q}button{q} class={q}mv-tab{q} role={q}tab{q} aria-selected={q}false{q} aria-controls={q}mv-panel-charged{q} data-mv-tab={q}charged{q}><strong>Ataques Cargados</strong><span id={q}mv-count-charged{q}>{len(filas_indice_cargados)} movimientos</span></button></div>"
        f"<div class={q}mv-controls{q}><div class={q}mv-ctrl-row{q}><label class={q}mv-fld{q}>Buscar movimiento<input type={q}search{q} id={q}mv-q{q} placeholder={q}Filtrar por nombre (ej. Garra Umbría, Hidrocañón)...{q} autocomplete={q}off{q}></label>"
        f"<label class={q}mv-fld{q}>Ordenar por<select id={q}mv-sort{q}><option value={q}ept{q}>EPT (Energía por turno)</option><option value={q}dpt{q}>DPT (Daño por turno)</option><option value={q}dmg{q}>Daño (D)</option><option value={q}eng{q}>Energía (E)</option><option value={q}turns{q}>Turnos (menor primero)</option><option value={q}name{q}>Nombre (A-Z)</option></select></label></div>"
        f"<div class={q}mv-chips{q}>{chips_tipos}</div><label style={q}display:inline-flex;align-items:center;gap:6px;margin-top:8px;font-size:.9rem;cursor:pointer{q}><input type={q}checkbox{q} id={q}mv-legacy{q}> Solo Legacy / Élite</label></div>"
        f"<div class={q}mv-layout{q}><div class={q}mv-main{q}><section id={q}mv-panel-fast{q} role={q}tabpanel{q} class={q}box mv-table-box{q}><div class={q}tw{q} tabindex={q}0{q}><table class={q}mv-table{q}><thead><tr><th>Movimiento</th><th>Tipo</th><th class={q}num{q}>Turnos</th><th class={q}num{q}>Daño (D)</th><th class={q}num{q}>Energía (E)</th><th class={q}num{q}>DPT (Daño/t)</th><th class={q}num{q}>EPT (Energía/t)</th><th>Usuarios clave / Notas</th></tr></thead><tbody>{''.join(filas_indice_rapidos)}</tbody></table></div></section>"
        f"<section id={q}mv-panel-charged{q} role={q}tabpanel{q} class={q}box mv-table-box{q} hidden><div class={q}tw{q} tabindex={q}0{q}><table class={q}mv-table{q}><thead><tr><th>Movimiento</th><th>Tipo</th><th class={q}num{q}>Daño (D)</th><th class={q}num{q}>Energía (E)</th><th class={q}num{q}>DPE (Daño/E)</th><th>Efecto / Usuarios clave</th></tr></thead><tbody>{''.join(filas_indice_cargados)}</tbody></table></div></section>"
        f"<details class={q}box{q} style={q}margin-top:14px{q}><summary><strong>Explicación de términos (DPT, EPT, DPE, Turnos)</strong></summary><ul><li><strong>Turnos (t):</strong> Cada turno en combates PvP dura <code>0,5 segundos</code>. Un ataque de 2 turnos dura 1,0 s.</li><li><strong>DPT (Daño por turno):</strong> Daño base dividido entre los turnos del ataque rápido.</li><li><strong>EPT (Energía por turno):</strong> Energía generada por turno; valores ≥ 4,0 EPT cargan movimientos rápidamente.</li><li><strong>DPE (Daño por energía):</strong> Eficiencia de un ataque cargado (daño dividido entre su coste de energía).</li></ul></details></div>"
        f"<aside class={q}box mv-aside{q}><h2>Resumen de Métricas PvP</h2><h3>Valores óptimos</h3><ul><li><strong>Alto daño (DPT ≥ 4,0):</strong> {h(top_dpt)}</li><li><strong>Alta energía (EPT ≥ 4,5):</strong> {h(top_ept)}</li><li><strong>Alta eficiencia (DPE ≥ 2,0):</strong> {h(top_dpe)}</li><li><strong>Promedio rápidos:</strong> {avg_dpt_txt} DPT / {avg_ept_txt} EPT</li></ul></aside></div>{mv_script}</section>"
    )
    idx_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url},
            {"@type": "ListItem", "position": 2, "name": "Movimientos PvP", "item": movs_url},
        ],
    }
    (mov_dir / "index.html").write_text(
        _render_editorial_shell(
            title="Movimientos PvP de Pokémon GO: Daño, Energía, DPE y EPT — VivreGO",
            desc="Consulta estadísticas PvP completas de ataques rápidos y cargados en Pokémon GO: daño, energía, turnos, DPE, EPT, buffs y Pokémon usuarios.",
            canonical_url=movs_url,
            css_href=f"../assets/{css_name}",
            json_ld_dict=idx_ld,
            body_html=idx_body,
            ts=ts,
            licencia=licencia,
            site_url=site_url,
        ),
        encoding="utf-8",
    )
    return slugs_generados




def _escribir_pagina_copa(
    shell_html,
    dist_dir,
    slug_copa,
    clave_liga,
    titulo_formato,
    desc_formato,
    ts,
    licencia,
    ranking_limit,
    entradas_liga,
    cap_txt,
    extra_leagues_meta,
    pvpoke_meta,
    site_url=DEFAULT_SITE_URL,
    dex_ver="",
    build_hash="",
    rotacion_copas=None,
    copas_activas=None,
):
    """Genera dist/copa-<slug>/index.html preconfigurada para esa copa y con su ranking SSR."""
    carpeta_copa = dist_dir / f"copa-{slug_copa}"
    carpeta_copa.mkdir(parents=True, exist_ok=True)

    page_title = f"{titulo_formato} — Ranking PvP · VivreGO"
    page_h1 = f"Ranking de {titulo_formato}"
    canonical_url = f"{site_url.rstrip('/')}/copa-{slug_copa}/"
    og_image_url = f"{site_url.rstrip('/')}/assets/og-vivrego.png"
    base_url = f"{site_url.rstrip('/')}/"
    ssr_html = _render_ssr_grid(entradas_liga, clave_liga, cap_txt)
    json_ld_html = _json_ld_script({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url},
            {"@type": "ListItem", "position": 2, "name": "Rankings PvP", "item": f"{base_url}#ranking"},
            {"@type": "ListItem", "position": 3, "name": titulo_formato, "item": canonical_url},
        ],
    })
    boot_json = _serializar_boot_json({
        "ts": ts,
        "buildHash": build_hash,
        "dataBase": "../",
        "initView": f"ranking-{clave_liga}",
        "rankingLimit": ranking_limit,
        "dexVer": dex_ver,
        "rotacionCopas": rotacion_copas or [],
        "copasActivas": copas_activas or [],
        "extraLeagues": extra_leagues_meta,
        "typeMaps": {"es": TIPOS_ES, "color": TIPOS_COLOR},
        "pvpokeMeta": pvpoke_meta,
    })

    html_copa = _compactar_html(
        shell_html
        .replace("__TS__", h(ts))
        .replace("__LIC__", h(licencia))
        .replace("__ASSETS_BASE__", "../assets/")
        .replace("__BOOT_JSON__", boot_json)
        .replace("<!--__JSON_LD__-->", json_ld_html)
        .replace("__PAGE_TITLE__", h(page_title))
        .replace("__PAGE_DESC__", h(desc_formato))
        .replace("__PAGE_H1__", h(page_h1))
        .replace("__OG_IMAGE__", h(og_image_url))
        .replace("__CANONICAL_URL__", h(canonical_url))
        .replace("__SSR_GRID__", ssr_html)
    )
    (carpeta_copa / "index.html").write_text(html_copa, encoding="utf-8")


PAGINAS_HERRAMIENTAS = (
    {
        "slug": "calculadora-iv",
        "initView": "iv",
        "sectionId": "view-iv",
        "breadcrumb": "Calculadora de Rango IV",
        "h1": "Calculadora de IV PvP de Pokémon GO (Rango 1)",
        "title": "Calculadora de Rango IV PvP para Pokémon GO — VivreGO",
        "desc": "Calcula el puesto exacto (#1 a #4096), nivel, PC y producto de estadísticas en Liga Súper, Ultra y Master para Pokémon GO.",
        "intro": "Herramienta especializada para calcular el rango IV (#1 a #4096) con precisión float32 oficial de Pokémon GO, incluyendo pisos de IV, Caramelos XL (nivel 50) y Mejor Compañero (nivel 51).",
    },
    {
        "slug": "analizador-equipos",
        "initView": "equipo",
        "sectionId": "view-equipo",
        "breadcrumb": "Analizador de Equipos",
        "h1": "Analizador de equipos PvP de Pokémon GO",
        "title": "Analizador de Equipos PvP para Pokémon GO — VivreGO",
        "desc": "Evalúa cobertura de ataques rápidos y cargados, debilidades compartidas, amenazas 1v1 del meta y sugerencias de reemplazo.",
        "intro": "Analiza la sinergia de tu trío en Liga Súper, Ultra, Master o Copas temáticas: ritmo de energía, amenazas sin respuesta y comparativa directa de cambios.",
    },
    {
        "slug": "calculadora-tipos",
        "initView": "tipos",
        "sectionId": "view-tipos",
        "breadcrumb": "Calculadora de Tipos",
        "h1": "Calculadora de tipos y efectividad · Pokémon GO",
        "title": "Calculadora de Tipos y Debilidades en Pokémon GO — VivreGO",
        "desc": "Consulta multiplicadores defensivos y ofensivos exactos (×2,56, ×1,60, ×0,625, ×0,39, ×0,24) y compara combinaciones de tipos.",
        "intro": "Comprueba resistencias dobles e inmunidades convertidas en ×0,39 en Pokémon GO, evalúa cobertura ofensiva dual y compara combinaciones de tipos lado a lado.",
    },
    {
        "slug": "comparador",
        "initView": "comparador",
        "sectionId": "view-comparador",
        "breadcrumb": "Comparador A vs. B",
        "h1": "Comparador de Pokémon GO PvP (A vs. B)",
        "title": "Comparador de Pokémon PvP A vs. B — VivreGO",
        "desc": "Compara dos Pokémon lado a lado: estadísticas, tipos, coste de Polvos y XL, roles PvP y resumen objetivo.",
        "intro": "Elige un formato y dos Pokémon para comparar su aguante, coste de inversión desde nivel 15, puntajes por rol y 1v1 directo con datos reales.",
    },
    {
        "slug": "calendario-eventos",
        "initView": "calendario",
        "sectionId": "view-calendario",
        "breadcrumb": "Calendario de Eventos",
        "h1": "Calendario de eventos y horarios de Pokémon GO",
        "title": "Calendario de Eventos de Pokémon GO — VivreGO",
        "desc": "Consulta fechas, horarios locales o globales, bonificaciones, ataques destacados y exporta eventos .ics para Pokémon GO.",
        "intro": "Sigue los próximos Días de la Comunidad, Horas Destacadas, Combates Max e Incursiones con su estado de confirmación, fuente y descarga directa a tu calendario (.ics).",
    },
)


def _escribir_pagina_herramienta(
    shell_html,
    dist_dir,
    tool_info,
    ts,
    licencia,
    ranking_limit,
    extra_leagues_meta,
    pvpoke_meta,
    site_url=DEFAULT_SITE_URL,
    dex_ver="",
    build_hash="",
    rotacion_copas=None,
    copas_activas=None,
):
    """Genera dist/<slug>/index.html para una herramienta principal con SEO propio y sin duplicar SSR de portada."""
    slug = tool_info["slug"]
    carpeta = dist_dir / slug
    carpeta.mkdir(parents=True, exist_ok=True)

    base_url = f"{site_url.rstrip('/')}/"
    canonical_url = f"{base_url}{slug}/"
    og_image_url = f"{base_url}assets/og-vivrego.png"
    json_ld_html = _json_ld_script({
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebApplication",
                "name": tool_info["title"],
                "url": canonical_url,
                "description": tool_info["desc"],
                "applicationCategory": "GameApplication",
                "operatingSystem": "All",
                "inLanguage": "es",
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url},
                    {"@type": "ListItem", "position": 2, "name": tool_info["breadcrumb"], "item": canonical_url},
                ],
            },
        ],
    })
    boot_json = _serializar_boot_json({
        "ts": ts,
        "buildHash": build_hash,
        "dataBase": "../",
        "initView": tool_info["initView"],
        "rankingLimit": ranking_limit,
        "dexVer": dex_ver,
        "rotacionCopas": rotacion_copas or [],
        "copasActivas": copas_activas or [],
        "extraLeagues": extra_leagues_meta,
        "typeMaps": {"es": TIPOS_ES, "color": TIPOS_COLOR},
        "pvpokeMeta": pvpoke_meta,
    })

    html_tool = (
        shell_html
        .replace("__TS__", h(ts))
        .replace("__LIC__", h(licencia))
        .replace("__ASSETS_BASE__", "../assets/")
        .replace("__BOOT_JSON__", boot_json)
        .replace("<!--__JSON_LD__-->", json_ld_html)
        .replace("__PAGE_TITLE__", h(tool_info["title"]))
        .replace("__PAGE_DESC__", h(tool_info["desc"]))
        .replace("__PAGE_H1__", h(tool_info["h1"]))
        .replace("__OG_IMAGE__", h(og_image_url))
        .replace("__CANONICAL_URL__", h(canonical_url))
        .replace("__SSR_GRID__", '<p class="mu">Selecciona una liga para cargar el ranking.</p>')
    )
    # Oculta #view-inicio y muestra directamente la sección de la herramienta en el HTML estático.
    html_tool = html_tool.replace('<section id="view-inicio" class="view">', '<section id="view-inicio" class="view" hidden>', 1)
    sec_id = tool_info["sectionId"]
    intro_box = f'<div class="box" style="margin:0 0 14px;padding:10px 14px"><p class="mu" style="margin:0">{h(tool_info["intro"])}</p></div>'
    html_tool = html_tool.replace(
        f'<section id="{sec_id}" class="view" hidden>',
        f'<section id="{sec_id}" class="view">\n    {intro_box}',
        1,
    )
    (carpeta / "index.html").write_text(_compactar_html(html_tool), encoding="utf-8")


def _render_editorial_shell(
    *,
    title,
    desc,
    canonical_url,
    css_href,
    json_ld_dict,
    body_html,
    ts,
    licencia,
    site_url=DEFAULT_SITE_URL,
    extra_head_html="",
    extra_script_html="",
):
    """Plantilla editorial ligera para /guias/ sin paneles SPA ocultos ni window.__VIVREGO_BOOT__."""
    nav_mov = ' aria-current="page"' if '/movimientos/' in canonical_url else ''
    nav_guias = ' aria-current="page"' if '/guias/' in canonical_url else ''
    nav_caja = ' aria-current="page"' if '/mi-caja/' in canonical_url else ''
    nav_constructor = ' aria-current="page"' if '/constructor/' in canonical_url else ''
    json_ld_html = _json_ld_script(json_ld_dict)
    og_image_url = f"{site_url.rstrip('/')}/assets/og-vivrego.png"
    raw_html = f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="{h(desc)}">
<meta name="theme-color" content="#eef3ef" id="meta-theme-color">
<link rel="canonical" href="{h(canonical_url)}">
<meta property="og:title" content="{h(title)}">
<meta property="og:description" content="{h(desc)}">
<meta property="og:url" content="{h(canonical_url)}">
<meta property="og:type" content="article">
<meta property="og:image" content="{h(og_image_url)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{h(title)}">
<meta name="twitter:description" content="{h(desc)}">
<meta name="twitter:image" content="{h(og_image_url)}">
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='10' fill='%23eef3ef' stroke='%2314213d' stroke-width='2'/%3E%3Ccircle cx='12' cy='12' r='5' fill='none' stroke='%2314213d' stroke-width='2'/%3E%3Cpath d='M12 12L19 5' stroke='%23c8323b' stroke-width='2.2' stroke-linecap='round'/%3E%3Ccircle cx='12' cy='12' r='1.9' fill='%2314213d'/%3E%3C/svg%3E">
<title>{h(title)}</title>
<script>
(()=>{{
  try{{
    const saved=localStorage.getItem("vivrego:theme");
    if(saved==="dark"||saved==="light"){{
      document.documentElement.dataset.theme=saved;
      const meta=document.getElementById("meta-theme-color");
      if(meta)meta.content=saved==="dark"?"#0f1a2e":"#eef3ef";
    }}else if(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches){{
      const meta=document.getElementById("meta-theme-color");
      if(meta)meta.content="#0f1a2e";
    }}
  }}catch(_){{}}
}})();
</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{h(css_href)}">
{extra_head_html}
{json_ld_html}
</head>
<body>
<header class="wrap top">
  <a href="/" class="logo"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:-5px;margin-right:6px"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 12L19 5" stroke="var(--red)" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/></svg>VivreGO</a>
  <div class="top-right">
    <nav aria-label="Secciones">
      <a href="/calendario-eventos/">Calendario</a>
      <a href="/calculadora-iv/">Calculadora IV</a>
      <a href="/analizador-equipos/">Analizador</a>
      <a href="/equipos/">Equipos</a>
      <a href="/calculadora-tipos/">Tipos</a>
      <a href="/#ranking">Ranking</a>
      <details class="nav-more">
        <summary>Más ▾</summary>
        <div class="nav-more-menu">
          <a href="/mi-caja/"{nav_caja}>Mi Caja</a>
          <a href="/constructor/"{nav_constructor}>Constructor</a>
          <a href="/movimientos/"{nav_mov}>Movimientos</a>
          <a href="/guias/"{nav_guias}>Guías</a>
        </div>
      </details>
    </nav>
    <button type="button" id="theme-toggle" class="theme-btn" aria-label="Cambiar entre tema claro y oscuro"></button>
  </div>
</header>
<main class="wrap">
{body_html}
</main>
<footer><div class="wrap">VivreGO es un proyecto independiente creado por un fan, sin fines de lucro. No está afiliada ni respaldada por Niantic, Nintendo ni The Pokémon Company. Pokémon y Pokémon GO son marcas de sus dueños. <a href="/movimientos/">Movimientos PvP</a> · <a href="/guias/">Guías</a> · <span>Datos actualizados el {h(ts)}.</span>
<details><summary>Licencia de PvPoke (MIT)</summary><pre>{h(licencia)}</pre></details></div></footer>
<script>
(()=>{{
  const KEY="vivrego:theme";
  const btn=document.getElementById("theme-toggle");
  const isDark=()=>{{
    const ex=document.documentElement.dataset.theme;
    if(ex==="dark"||ex==="light")return ex==="dark";
    return Boolean(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches);
  }};
  const sync=()=>{{
    if(!btn)return;
    const d=isDark();
    btn.textContent=d?"☀ Claro":"☾ Oscuro";
    btn.setAttribute("aria-pressed",d?"true":"false");
    const m=document.getElementById("meta-theme-color");
    if(m)m.content=d?"#0f1a2e":"#eef3ef";
  }};
  sync();
  if(btn)btn.addEventListener("click",()=>{{
    const next=isDark()?"light":"dark";
    document.documentElement.dataset.theme=next;
    try{{localStorage.setItem(KEY,next)}}catch(_){{}}
    sync();
  }});
}})();
</script>
{extra_script_html}
</body>
</html>"""
    return _compactar_html(raw_html)


def _escribir_paginas_guias(dist_dir, guias, css_name, ts, licencia, site_url=DEFAULT_SITE_URL, meta_teams=None):
    """Compila /guias/index.html y cada /guias/<slug>/index.html con plantilla editorial ligera."""
    guias_dir = dist_dir / "guias"
    guias_dir.mkdir(parents=True, exist_ok=True)
    slugs_validos = {g["slug"] for g in guias if isinstance(g, dict) and g.get("slug")}

    for sub in guias_dir.iterdir():
        if sub.is_dir() and sub.name not in slugs_validos:
            shutil.rmtree(sub, ignore_errors=True)

    base_url = f"{site_url.rstrip('/')}/"
    guias_url = f"{base_url}guias/"

    def _calc_mins(guia):
        words = len((guia.get("resumen", "") + " " + " ".join(sec.get("subtitulo", "") + " " + " ".join(sec.get("parrafos", [])) for sec in guia.get("secciones", []))).split())
        return max(3, round(words / 180))
    meta_guias = {
        "como-interpretar-ivs-y-producto-estadisticas": {"cat": "fundamentos", "cat_lbl": "Fundamentos", "nivel": "PRINCIPIANTES", "tone": "blue", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="8" y="14" width="48" height="36" rx="8" fill="currentColor" fill-opacity=".1"/><text x="15" y="26" font-size="8" font-weight="700" fill="currentColor">0</text><rect x="25" y="20" width="24" height="5" rx="2.5" fill="currentColor" fill-opacity=".2"/><text x="13" y="36" font-size="8" font-weight="700" fill="currentColor">15</text><rect x="25" y="30" width="24" height="5" rx="2.5" fill="currentColor"/><text x="13" y="46" font-size="8" font-weight="700" fill="currentColor">15</text><rect x="25" y="40" width="24" height="5" rx="2.5" fill="currentColor"/></svg>'},
        "roles-equipo-lead-cambio-seguro-cerrador": {"cat": "combate", "cat_lbl": "Construcción de Equipos", "nivel": "ESTRATEGIA", "tone": "green", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="16" r="7" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="45" r="7" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><circle cx="47" cy="45" r="7" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><path d="M28 22L20 38M36 22L44 38M25 45H39" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'},
        "gestion-escudos-ventaja-cambio-atrapadas": {"cat": "combate", "cat_lbl": "Mecánicas Avanzadas", "nivel": "AVANZADO", "tone": "gold", "svg": '<svg viewBox="0 0 120 96" aria-hidden="true"><circle cx="28" cy="24" r="10" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2"/><path d="M41 24H72" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/><path d="M68 19L75 24L68 29" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M92 14L104 19V30C104 38 98 44 92 47C86 44 80 38 80 30V19L92 14Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><rect x="18" y="58" width="34" height="18" rx="6" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="2"/><path d="M26 67H44" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M56 67H76" stroke="currentColor" stroke-width="2"/><path d="M72 62L79 67L72 72" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="92" cy="67" r="11" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><circle cx="92" cy="67" r="4" fill="currentColor"/></svg>'},
        "prepararse-copa-tematica-sin-malgastar-polvos": {"cat": "recursos", "cat_lbl": "Copas y Recursos", "nivel": "INTERMEDIO", "tone": "purple", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M22 16H42V27C42 33 37.5 38 32 38C26.5 38 22 33 22 27V16Z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><path d="M22 20H15C15 26 18 29 22 29M42 20H49C49 26 46 29 42 29M32 38V46M24 46H40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'},
        "pvp-desde-cero-turnos-energia-combate": {"cat": "fundamentos", "cat_lbl": "Fundamentos", "nivel": "PRINCIPIANTES", "tone": "blue", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="20" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="2"/><path d="M32 20V32L40 37" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>'},
        "como-interpretar-rankings-pvp": {"cat": "fundamentos", "cat_lbl": "Fundamentos", "nivel": "INTERMEDIO", "tone": "purple", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="14" y="34" width="8" height="16" rx="2" fill="currentColor" fill-opacity=".35"/><rect x="28" y="22" width="8" height="28" rx="2" fill="currentColor"/><rect x="42" y="28" width="8" height="22" rx="2" fill="currentColor" fill-opacity=".6"/></svg>'},
        "cmp-breakpoints-bulkpoints-pvp": {"cat": "combate", "cat_lbl": "Mecánicas Avanzadas", "nivel": "AVANZADO", "tone": "gold", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M16 42L28 24L38 34L48 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="48" cy="18" r="3.5" fill="currentColor"/></svg>'},
        "manual-practico-herramientas-vivrego": {"cat": "recursos", "cat_lbl": "Herramientas VivreGO", "nivel": "PRÁCTICO", "tone": "blue", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="12" y="14" width="16" height="16" rx="4" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><rect x="36" y="14" width="16" height="16" rx="4" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><rect x="24" y="36" width="16" height="16" rx="4" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2"/><path d="M28 22H36M20 30L28 36M44 30L36 36" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'},
        "como-conseguir-polvos-caramelos-y-caramelos-xl-pvp": {"cat": "recursos", "cat_lbl": "Recursos", "nivel": "INTERMEDIO", "tone": "purple", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="18" fill="currentColor" fill-opacity=".16" stroke="currentColor" stroke-width="2"/><path d="M32 18L36 28L46 32L36 36L32 46L28 36L18 32L28 28Z" fill="currentColor"/></svg>'},
        "cuando-usar-pokemon-oscuro-normal-purificado-pvp": {"cat": "fundamentos", "cat_lbl": "Fundamentos", "nivel": "INTERMEDIO", "tone": "purple", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 12L48 20V34C48 44 41 50 32 54C23 50 16 44 16 34V20L32 12Z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2"/><path d="M32 18V48" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/></svg>'},
        "movimientos-legacy-mt-elite-eventos-pvp": {"cat": "recursos", "cat_lbl": "Recursos", "nivel": "INTERMEDIO", "tone": "gold", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="18" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="2"/><circle cx="32" cy="32" r="6" fill="currentColor"/><path d="M14 32H26M38 32H50" stroke="currentColor" stroke-width="2"/></svg>'},
        "como-construir-equipo-equilibrado-vivrego": {"cat": "combate", "cat_lbl": "Construcción de Equipos", "nivel": "PRINCIPIANTES", "tone": "green", "svg": '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="12" y="18" width="12" height="28" rx="4" fill="currentColor" fill-opacity=".3"/><rect x="26" y="12" width="12" height="34" rx="4" fill="currentColor" fill-opacity=".65"/><rect x="40" y="22" width="12" height="24" rx="4" fill="currentColor"/></svg>'},
    }
    featured_g = next((g for g in guias if g.get("slug") == "gestion-escudos-ventaja-cambio-atrapadas"), guias[0] if guias else None)
    grid_guias = [g for g in guias if g is not featured_g]
    hero_html = ""
    if featured_g:
        fm = meta_guias.get(featured_g["slug"], {"cat": "combate", "cat_lbl": "Avanzado", "nivel": "AVANZADO", "tone": "gold", "svg": ""})
        fmins = _calc_mins(featured_g)
        fq = h((featured_g["titulo"] + " " + featured_g["resumen"] + " " + fm["cat_lbl"]).lower())
        hero_html = f'<article class="guia-hero" data-guia-cat="{h(fm["cat"])}" data-guia-q="{fq}"><div class="guia-hero-body"><div class="guia-meta"><span class="guia-badge-dest">DESTACADO</span><span>·</span><span>{h(fm["cat_lbl"])}</span><span>·</span><span>{fmins} min de lectura</span></div><h2><a href="/guias/{h(featured_g["slug"])}/">{h(featured_g["titulo"])}</a></h2><p>{h(featured_g["resumen"])}</p><div class="guia-hero-foot"><span class="mu">Por VivreGO · Actualizado para el meta actual</span><a href="/guias/{h(featured_g["slug"])}/" class="guia-cta">Leer guía completa →</a></div></div><div class="guia-hero-art tone-{h(fm["tone"])}">{fm["svg"]}</div></article>'
    cards_list = []
    for g in grid_guias:
        gm = meta_guias.get(g["slug"], {"cat": "fundamentos", "cat_lbl": "Guía PvP", "nivel": "GUÍA", "tone": "blue", "svg": ""})
        gmins = _calc_mins(g)
        gq = h((g["titulo"] + " " + g["resumen"] + " " + gm["cat_lbl"]).lower())
        cards_list.append(f'<a href="/guias/{h(g["slug"])}/" class="guia-card" data-guia-cat="{h(gm["cat"])}" data-guia-q="{gq}"><div class="guia-art tone-{h(gm["tone"])}">{gm["svg"]}</div><div class="guia-card-body"><div class="guia-card-top"><span>{h(gm["cat_lbl"])}</span><span>{h(gm["nivel"])} · {gmins} min</span></div><h3>{h(g["titulo"])}</h3><p>{h(g["resumen"])}</p><span class="guia-more">Leer guía →</span></div></a>')
    guias_js = '<script>(function(){var r=document.querySelector(".guias-view");if(!r)return;var qE=document.getElementById("guia-q"),eE=document.getElementById("guia-empty"),ps=[].slice.call(r.querySelectorAll("[data-gcat]")),it=[].slice.call(r.querySelectorAll("[data-guia-cat]")),cat="all";function run(){var q=(qE&&qE.value?qE.value:"").trim().toLowerCase(),v=0;ps.forEach(function(p){p.classList.toggle("is-active",p.getAttribute("data-gcat")===cat);});it.forEach(function(el){var c=el.getAttribute("data-guia-cat")||"",t=el.getAttribute("data-guia-q")||"",ok=(cat==="all"||c===cat)&&(!q||t.indexOf(q)!==-1);el.hidden=!ok;if(ok)v++;});if(eE)eE.hidden=v>0;}ps.forEach(function(p){p.addEventListener("click",function(){cat=p.getAttribute("data-gcat")||"all";run();});});if(qE)qE.addEventListener("input",run);})();</script>'
    index_body = f'<section class="view guias-view"><a href="/" class="back">← Volver al inicio</a><h1>Guías y Estrategias de Pokémon GO PvP</h1><p class="sub">Aprende conceptos clave, mecánicas avanzadas, construcción de equipos, gestión de escudos y cómo mejorar en la Liga Combates GO.</p><div class="guias-bar"><div class="guias-pills" role="group" aria-label="Filtrar guías por categoría"><button type="button" class="guia-pill is-active" data-gcat="all">Todas</button><button type="button" class="guia-pill" data-gcat="fundamentos">Fundamentos</button><button type="button" class="guia-pill" data-gcat="combate">Combate y Equipos</button><button type="button" class="guia-pill" data-gcat="recursos">Copas y Herramientas</button></div><input type="search" id="guia-q" class="guia-search" placeholder="Buscar guías por palabra clave..." autocomplete="off"></div>{hero_html}<div class="guias-grid">{"".join(cards_list)}</div><p id="guia-empty" class="box mu" hidden style="margin-top:14px">No hay guías que coincidan con ese filtro. Prueba otra palabra clave o pulsa «Todas».</p><div class="box" style="margin-top:22px"><h3>Herramientas recomendadas</h3><p class="mu">Pon en práctica estas guías directamente con tus Pokémon:</p><div class="pills" style="margin-top:8px"><a href="/calculadora-iv/" class="btn-sm" style="text-decoration:none">Calculadora de Rango IV →</a><a href="/analizador-equipos/" class="btn-sm" style="text-decoration:none">Analizador de Equipos →</a><a href="/calculadora-tipos/" class="btn-sm" style="text-decoration:none">Calculadora de Tipos →</a></div></div>{guias_js}</section>'
    index_ld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "name": "Guías de Pokémon GO PvP — VivreGO",
                "url": guias_url,
                "description": "Guías educativas en español sobre IV, Rango 1, ligas, Caramelos XL, energía y movimientos en Pokémon GO PvP.",
                "inLanguage": "es",
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url},
                    {"@type": "ListItem", "position": 2, "name": "Guías PvP", "item": guias_url},
                ],
            },
        ],
    }
    (guias_dir / "index.html").write_text(
        _render_editorial_shell(
            title="Guías de Pokémon GO PvP — VivreGO",
            desc="Guías educativas en español sobre IV, Rango 1, ligas, Caramelos XL, turnos de energía y movimientos en Pokémon GO PvP.",
            canonical_url=guias_url,
            css_href=f"../assets/{css_name}",
            json_ld_dict=index_ld,
            body_html=index_body,
            ts=ts,
            licencia=licencia,
            site_url=site_url,
        ),
        encoding="utf-8",
    )

    super_teams = []
    if isinstance(meta_teams, dict):
        for lg_k in ("super", "ultra", "master"):
            for tm in (meta_teams.get(lg_k) or []):
                if isinstance(tm, dict) and isinstance(tm.get("ids"), list) and len(tm["ids"]) == 3:
                    super_teams.append((lg_k, tm))

    for idx_g, g in enumerate(guias):
        slug = g["slug"]
        art_dir = guias_dir / slug
        art_dir.mkdir(parents=True, exist_ok=True)
        art_url = f"{guias_url}{slug}/"

        secciones_list = g.get("secciones", [])
        palabras = sum(len(str(x).split()) for sec in secciones_list for x in [sec.get("subtitulo", "")] + list(sec.get("parrafos", [])))
        min_lectura = max(3, round(palabras / 180))
        fecha_act = h(str(g.get("fecha_actualizacion") or g.get("fecha_publicacion") or ""))
        toc_html = "".join(
            f'<li><a href="#sec-{i}">{h(sec["subtitulo"])}</a></li>'
            for i, sec in enumerate(secciones_list, 1)
        )
        otras_html = "".join(
            f'<li><a href="/guias/{h(og["slug"])}/">{h(og["titulo"])}</a></li>'
            for og in guias if og.get("slug") and og.get("slug") != slug
        )
        secciones_parts = []
        for i, sec in enumerate(secciones_list, 1):
            sub_txt = str(sec.get("subtitulo", ""))
            cls_extra = " guia-sec-warn" if ("error" in sub_txt.lower() or "frecuente" in sub_txt.lower()) else ""
            pars = "".join(f"<p>{h(pr)}</p>" for pr in sec.get("parrafos", []))
            lista_items = sec.get("lista") or []
            if lista_items:
                pars += "<ul class=\"guia-list\">" + "".join(f"<li>{h(it)}</li>" for it in lista_items) + "</ul>"
            tabla_cfg = sec.get("tabla")
            if isinstance(tabla_cfg, dict) and tabla_cfg.get("headers") and tabla_cfg.get("rows"):
                th_html = "".join(f"<th>{h(th)}</th>" for th in tabla_cfg["headers"])
                tr_html = "".join("<tr>" + "".join(f"<td>{h(td)}</td>" for td in row) + "</tr>" for row in tabla_cfg["rows"])
                pars += f'<div class="tw" tabindex="0"><table><thead><tr>{th_html}</tr></thead><tbody>{tr_html}</tbody></table></div>'
            secciones_parts.append(
                f'<section id="sec-{i}" class="box guia-sec{cls_extra}">'
                f'<h2><span class="guia-sec-num">{i}.</span> {h(sub_txt)}</h2>'
                f'{pars}</section>'
            )
        secciones_html = "".join(secciones_parts)
        ejemplos_html = ""
        if super_teams:
            picked = []
            for off in range(min(2, len(super_teams))):
                picked.append(super_teams[(idx_g * 2 + off) % len(super_teams)])
            cards_eq = []
            for lg_k, tm in picked:
                team_ids = ",".join(str(x) for x in tm["ids"])
                names_txt = " / ".join(nombre_especie(str(x)) for x in tm["ids"])
                lg_param = f"&league={h(lg_k)}" if lg_k != "super" else ""
                href_team = f"/analizador-equipos/?team={h(team_ids)}{lg_param}"
                lbl_tm = h(str(tm.get("label") or f"Equipo {lg_k}"))
                cards_eq.append(
                    f'<div class="card-link" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">'
                    f'<div><strong>{h(names_txt)}</strong><p class="mu" style="margin:2px 0 0">{lbl_tm}</p></div>'
                    f'<a href="{href_team}" class="btn-sm" style="text-decoration:none">Abrir en Analizador →</a></div>'
                )
            ejemplos_html = (
                '<section class="box" style="margin-top:14px"><h2>Ejemplos reales de equipos del meta</h2>'
                f'<div class="cards" style="margin-top:8px">{"".join(cards_eq)}</div></section>'
            )

        enlaces_html = "".join(
            f'<a href="{h(lnk["href"])}" class="guia-tool-link">{h(lnk["texto"])} <span>→</span></a>'
            for lnk in g.get("enlaces", [])
        )
        guia_css = (
            '<style>'
            '.guia-article{max-width:1120px;margin:0 auto}'
            '.guia-head{padding-bottom:14px;border-bottom:1px solid var(--bd,rgba(148,163,184,.22));margin-bottom:18px}'
            '.guia-kicker{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:.82rem;color:var(--mu,#94a3b8);margin:8px 0 6px}'
            '.guia-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:.72rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;background:rgba(56,189,248,.14);color:#7dd3fc;border:1px solid rgba(56,189,248,.3)}'
            '.guia-head h1{font-size:clamp(1.55rem,2.6vw,2.25rem);line-height:1.2;letter-spacing:-.02em;margin:4px 0 10px;max-width:900px}'
            '.guia-head .sub{font-size:1rem;line-height:1.55;max-width:820px;margin:0}'
            '.guia-layout{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:18px;align-items:start}'
            '.guia-main{display:grid;gap:14px;min-width:0}'
            '.guia-sec{margin:0;padding:18px 20px;scroll-margin-top:80px}'
            '.guia-sec h2{font-size:1.18rem;line-height:1.3;margin:0 0 10px;display:flex;gap:6px;align-items:baseline}'
            '.guia-sec-num{color:#7dd3fc;font-weight:700}'
            '.guia-sec p{line-height:1.65;margin:0 0 10px;font-size:.96rem}'
            '.guia-sec p:last-child{margin-bottom:0}'
            '.guia-sec-warn{border-left:3px solid #f59e0b}'
            '.guia-list{margin:8px 0 10px 18px;padding:0;display:grid;gap:6px;font-size:.94rem;line-height:1.55}'
            '.guia-sec .tw{margin-top:10px}'
            '.guia-side{display:grid;gap:14px;position:static;overflow:visible;max-height:none}'
            '.guia-side-box{padding:15px 16px;margin:0;overflow:visible;max-height:none}'
            '.guia-side-box h3{font-size:.92rem;margin:0 0 10px;letter-spacing:.01em}'
            '.guia-tools{display:grid;gap:8px}'
            '.guia-tool-link{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 11px;border-radius:8px;border:1px solid var(--bd,rgba(148,163,184,.28));background:rgba(56,189,248,.06);color:inherit;text-decoration:none;font-size:.88rem;font-weight:500}'
            '.guia-tool-link:hover{border-color:#7dd3fc;background:rgba(56,189,248,.13)}'
            '.guia-side-list{list-style:none;margin:0;padding:0;display:grid;gap:7px;font-size:.86rem;line-height:1.35}'
            '.guia-side-list a{text-decoration:none;color:var(--mu,#cbd5e1)}'
            '.guia-side-list a:hover{color:#7dd3fc;text-decoration:underline}'
            '@media (max-width:860px){.guia-layout{grid-template-columns:1fr}.guia-side{position:static}}'
            '</style>'
        )
        toc_box = f'<div class="box guia-side-box"><h3>En esta guía</h3><ul class="guia-side-list">{toc_html}</ul></div>' if toc_html else ""
        otras_box = f'<div class="box guia-side-box"><h3>Otras guías PvP</h3><ul class="guia-side-list">{otras_html}</ul></div>' if otras_html else ""
        tools_box = f'<div class="box guia-side-box"><h3>Herramientas relacionadas</h3><div class="guia-tools">{enlaces_html}</div></div>' if enlaces_html else ""
        art_body = (
            f'{guia_css}'
            '<article class="view guia-article">'
            '<header class="guia-head">'
            '<a href="/guias/" class="back">← Todas las guías</a>'
            f'<div class="guia-kicker"><span class="guia-badge">Guía PvP</span><span>{min_lectura} min de lectura</span>'
            + (f'<span>· Actualizado {fecha_act}</span>' if fecha_act else '')
            + '</div>'
            f'<h1>{h(g["titulo"])}</h1>'
            f'<p class="sub">{h(g["resumen"])}</p>'
            '</header>'
            '<div class="guia-layout">'
            f'<div class="guia-main">{secciones_html}{ejemplos_html}</div>'
            f'<aside class="guia-side">{tools_box}{toc_box}{otras_box}</aside>'
            '</div>'
            '</article>'
        )
        art_ld = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "Article",
                    "headline": g["titulo"],
                    "description": g["descripcion"],
                    "inLanguage": "es",
                    "datePublished": g["fecha_publicacion"],
                    "dateModified": g["fecha_actualizacion"],
                    "mainEntityOfPage": art_url,
                    "author": {"@type": "Organization", "name": "VivreGO"},
                    "publisher": {"@type": "Organization", "name": "VivreGO"},
                },
                {
                    "@type": "BreadcrumbList",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "Inicio", "item": base_url},
                        {"@type": "ListItem", "position": 2, "name": "Guías PvP", "item": guias_url},
                        {"@type": "ListItem", "position": 3, "name": g["titulo"], "item": art_url},
                    ],
                },
            ],
        }
        (art_dir / "index.html").write_text(
            _render_editorial_shell(
                title=f'{g["titulo"]} — Guías VivreGO',
                desc=g["descripcion"],
                canonical_url=art_url,
                css_href=f"../../assets/{css_name}",
                json_ld_dict=art_ld,
                body_html=art_body,
                ts=ts,
                licencia=licencia,
                site_url=site_url,
            ),
            encoding="utf-8",
        )


def _verificar_regresion_liga_abierta(ruta_prev, nueva_lista, liga_key, force=False):
    """Detiene el build si una liga abierta cae > 25 % respecto al archivo previo en dist/data/."""
    if force or not ruta_prev.is_file():
        return
    prev_lista = leer_json(ruta_prev, reportar_error=False)
    if not isinstance(prev_lista, list) or not prev_lista:
        return
    prev_n = len(prev_lista)
    cur_n = len(nueva_lista)
    if cur_n < prev_n * 0.75:
        caida_pct = ((prev_n - cur_n) / prev_n) * 100.0
        raise RuntimeError(
            f"Regresión detectada en liga_{liga_key}.json: bajó de {prev_n} a {cur_n} especies "
            f"(-{caida_pct:.1f} %, límite permitido: 25 %). Usa --force para sobrescribir."
        )


def _firma_rapido(mv):
    if not isinstance(mv, dict):
        return ""
    return f"{mv.get('t') or ''}:{mv.get('p') or 0}:{mv.get('g') or 0}:{mv.get('u') or 0}"


def _firma_cargado(mv):
    if not isinstance(mv, dict):
        return ""
    return f"{mv.get('t') or ''}:{mv.get('p') or 0}:{mv.get('e') or 0}"


def construir_snapshot_meta(ligas_construidas, top_n=150):
    """Construye instantánea compacta (Top 150) para detectar cambios del meta entre compilaciones."""
    formatos = {}
    for lg_key, entries in sorted(ligas_construidas.items()):
        if not isinstance(entries, list):
            continue
        filas = []
        for rk, it in enumerate(entries[:top_n], 1):
            if not isinstance(it, dict) or not it.get("i"):
                continue
            f_mv = it.get("f") or {}
            m_list = it.get("m") or []
            sc_gen = (it.get("sc") or {}).get("general", 0)
            filas.append({
                "rank": rk,
                "speciesId": it["i"],
                "score": sc_gen,
                "fastMove": f_mv.get("n") or "",
                "chargedMoves": [cm.get("n") or "" for cm in m_list[:2]],
                "fastSig": _firma_rapido(f_mv),
                "chargedSigs": sorted(_firma_cargado(cm) for cm in m_list[:2]),
            })
        formatos[lg_key] = filas
    return {
        "generado_utc": datetime.now(timezone.utc).isoformat(),
        "formatos": formatos,
    }


def comparar_snapshot_meta(prev_snap, ligas_construidas, *, fuente_snapshot=""):
    """Compara snapshot previo contra ligas_construidas y devuelve cambios_meta."""
    prev_fmts = (prev_snap.get("formatos") if isinstance(prev_snap, dict) else None) or {}
    cur_keys = set(ligas_construidas.keys())
    prev_keys = set(prev_fmts.keys())
    copas_nuevas = sorted(k for k in (cur_keys - prev_keys) if k not in LIGAS_PRINCIPALES)
    copas_retiradas = sorted(k for k in (prev_keys - cur_keys) if k not in LIGAS_PRINCIPALES)

    cambios_fmts = {}
    for lg_key in sorted(cur_keys & prev_keys):
        prev_list = prev_fmts.get(lg_key) or []
        prev_by_id = {
            row["speciesId"]: row
            for row in prev_list
            if isinstance(row, dict) and row.get("speciesId")
        }
        cur_list = ligas_construidas.get(lg_key) or []
        cur_by_id = {}
        for rk, it in enumerate(cur_list[:150], 1):
            if not isinstance(it, dict) or not it.get("i"):
                continue
            f_mv = it.get("f") or {}
            m_list = it.get("m") or []
            cur_by_id[it["i"]] = {
                "rank": rk,
                "speciesId": it["i"],
                "fastMove": f_mv.get("n") or "",
                "chargedMoves": [cm.get("n") or "" for cm in m_list[:2]],
                "fastSig": _firma_rapido(f_mv),
                "chargedSigs": sorted(_firma_cargado(cm) for cm in m_list[:2]),
            }

        entradas_top100 = []
        cambios_rango_5 = []
        cambios_moveset = []
        for sid, cur_row in cur_by_id.items():
            prev_row = prev_by_id.get(sid)
            if cur_row["rank"] <= 100 and (not prev_row or int(prev_row.get("rank") or 999) > 100):
                entradas_top100.append({
                    "speciesId": sid,
                    "rank": cur_row["rank"],
                    "prevRank": prev_row.get("rank") if prev_row else None,
                })
            if prev_row and isinstance(prev_row.get("rank"), int):
                delta = prev_row["rank"] - cur_row["rank"]
                if abs(delta) >= 5:
                    cambios_rango_5.append({
                        "speciesId": sid,
                        "prevRank": prev_row["rank"],
                        "rank": cur_row["rank"],
                        "delta": delta,
                    })
                if "fastSig" in prev_row and "chargedSigs" in prev_row:
                    cambio_mv = (
                        prev_row.get("fastSig") != cur_row["fastSig"]
                        or sorted(prev_row.get("chargedSigs") or []) != cur_row["chargedSigs"]
                    )
                else:
                    cambio_mv = (
                        prev_row.get("fastMove") != cur_row["fastMove"]
                        or sorted(prev_row.get("chargedMoves") or []) != sorted(cur_row["chargedMoves"])
                    )
                if cambio_mv:
                    cambios_moveset.append({
                        "speciesId": sid,
                        "rank": cur_row["rank"],
                        "antes": {"fastMove": prev_row.get("fastMove"), "chargedMoves": prev_row.get("chargedMoves")},
                        "ahora": {"fastMove": cur_row["fastMove"], "chargedMoves": cur_row["chargedMoves"]},
                    })

        salidas_top100 = [
            {
                "speciesId": sid,
                "prevRank": prev_row["rank"],
                "rank": cur_by_id[sid]["rank"] if sid in cur_by_id else None,
            }
            for sid, prev_row in prev_by_id.items()
            if isinstance(prev_row.get("rank"), int)
            and prev_row["rank"] <= 100
            and (sid not in cur_by_id or cur_by_id[sid]["rank"] > 100)
        ]

        cambios_fmts[lg_key] = {
            "entradas_top100": sorted(entradas_top100, key=lambda x: x["rank"]),
            "salidas_top100": sorted(salidas_top100, key=lambda x: x["prevRank"]),
            "cambios_rango_5": sorted(cambios_rango_5, key=lambda x: abs(x["delta"]), reverse=True),
            "cambios_moveset": sorted(cambios_moveset, key=lambda x: x["rank"]),
        }

    return {
        "generado_utc": datetime.now(timezone.utc).isoformat(),
        "fuente_snapshot": fuente_snapshot or "inicial",
        "copas_nuevas": copas_nuevas,
        "copas_retiradas": copas_retiradas,
        "formatos": cambios_fmts,
    }


def _main(cfg_path=CFG, src_dir=SRC, dist_dir=DIST, *, force=False, actualizar_snapshot=False, rotar_cache_snapshot=False):
    cfg = cargar_config(cfg_path)
    ranking_limit = limite_ranking_desde_config(cfg, DEFAULT_RANKING_VISIBLE_LIMIT)
    gamemaster = leer_json(Path(src_dir) / "gamemaster.json", reportar_error=True) or {}
    pokemon_list = gamemaster.get("pokemon") if isinstance(gamemaster, dict) else []
    moves_list = gamemaster.get("moves") if isinstance(gamemaster, dict) else []

    pokemon_idx = {
        p["speciesId"]: p
        for p in (pokemon_list or [])
        if isinstance(p, dict) and p.get("speciesId")
    }
    moves_idx = {
        m["moveId"]: m
        for m in (moves_list or [])
        if isinstance(m, dict) and m.get("moveId")
    }

    inelegibles_por_pc = {
        1500: set(gamemaster.get("greatLeagueIneligible") or []) if isinstance(gamemaster, dict) else set(),
        2500: set(gamemaster.get("ultraLeagueIneligible") or []) if isinstance(gamemaster, dict) else set(),
        10000: set(gamemaster.get("masterLeagueIneligible") or []) if isinstance(gamemaster, dict) else set(),
    }

    out_dist = Path(dist_dir)
    out_dist.mkdir(parents=True, exist_ok=True)
    data_dir = out_dist / "data"
    data_dir.mkdir(parents=True, exist_ok=True)

    # 1. Construir y guardar las 3 ligas principales.
    ligas_construidas = {}
    for pc in PC_LIGAS_PRINCIPALES:
        liga_key = {1500: "super", 2500: "ultra", 10000: "master"}[pc]
        ruta_rk = Path(src_dir) / "rankings" / "all" / "overall" / f"rankings-{pc}.json"
        ruta_tr = Path(src_dir) / "rankings" / "all" / "top-roles" / f"top-roles-{pc}.json"
        lista = construir_liga(
            ruta_rk,
            ruta_tr,
            pokemon_idx,
            moves_idx,
            inelegibles_por_pc.get(pc, set()),
            top_n=None,
            cp_limit=pc,
            obligatorio=True,
        )
        liga_out_path = data_dir / f"liga_{liga_key}.json"
        _verificar_regresion_liga_abierta(liga_out_path, lista, liga_key, force=force)
        ligas_construidas[liga_key] = lista
        liga_out_path.write_text(
            json.dumps(lista, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    # 2. Resolver copas activas y descubrir todas las carpetas y límites de PC en datos_pvpoke/rankings/.
    res_copas = _MOD_FORMATS_PHP.leer_y_resolver_copas_activas(cfg, src_dir, root_dir=ROOT)
    for adv in res_copas.get("advertencias_cli") or []:
        print(f"Aviso: {adv}")
    if res_copas.get("error_fatal"):
        raise RuntimeError(res_copas["error_fatal"])

    # Indexar metadatos de formatos desde formats.php y gamemaster.json -> formats.
    info_formatos_php = {}
    for fmt_item in res_copas.get("formatos") or []:
        if not isinstance(fmt_item, dict):
            continue
        s_pc = fmt_item.get("slug_pc")
        c_base = fmt_item.get("cup")
        if s_pc:
            info_formatos_php[s_pc] = fmt_item
        if c_base and c_base not in info_formatos_php:
            info_formatos_php[c_base] = fmt_item

    for gm_fmt in (gamemaster.get("formats") if isinstance(gamemaster, dict) else None) or []:
        if not isinstance(gm_fmt, dict):
            continue
        c_base = _normalizar_slug_copa(gm_fmt.get("cup") or "")
        cp_gm = gm_fmt.get("cp")
        if not c_base:
            continue
        s_pc = f"{c_base}_{int(cp_gm)}" if isinstance(cp_gm, int) else c_base
        prev = dict(info_formatos_php.get(s_pc) or info_formatos_php.get(c_base) or {})
        for k_merge in ("include", "exclude", "rules", "allowShadows", "allowMegas", "levelCap", "cp"):
            if gm_fmt.get(k_merge) and not prev.get(k_merge):
                prev[k_merge] = gm_fmt[k_merge]
        info_formatos_php[s_pc] = prev
        if c_base not in info_formatos_php:
            info_formatos_php[c_base] = prev

    copas_activas_norm = {_normalizar_slug_copa(c) for c in (res_copas.get("copas") or []) if c}
    ignorar_copas_norm = {
        _normalizar_slug_copa(c)
        for c in (cfg.get("ignorar_copas") if isinstance(cfg.get("ignorar_copas"), list) else [])
        if isinstance(c, str) and c.strip()
    }

    rankings_root = Path(src_dir) / "rankings"
    copas_en_disco = {}  # clave_copa -> (carpeta, pc_copa, ruta_rk, ruta_tr, es_activa, slug_base)
    if rankings_root.is_dir():
        for carpeta in sorted(rankings_root.iterdir()):
            if not carpeta.is_dir() or carpeta.name == "all":
                continue
            slug_limpio = _normalizar_slug_copa(carpeta.name)
            if not slug_limpio or slug_limpio in LIGAS_PRINCIPALES or slug_limpio in ignorar_copas_norm:
                continue

            disponibles = []
            for pc in PC_SOPORTADOS:
                cand_rk = carpeta / "overall" / f"rankings-{pc}.json"
                if cand_rk.is_file():
                    cand_tr = carpeta / "top-roles" / f"top-roles-{pc}.json"
                    disponibles.append((pc, cand_rk, cand_tr if cand_tr.is_file() else None))

            if not disponibles:
                continue

            pcs_en_formats = {
                f.get("cp")
                for f in (res_copas.get("formatos") or [])
                if f.get("cup") == slug_limpio and f.get("cp") is not None
            }
            tiene_multi_pc = len(disponibles) > 1 or len(pcs_en_formats) > 1
            tiene_activas_con_pc = any(f"{slug_limpio}_{pc_x}" in copas_activas_norm for pc_x in PC_SOPORTADOS)

            for pc_copa, ruta_rk, ruta_tr in disponibles:
                slug_pc = slug_limpio if slug_limpio.endswith(f"_{pc_copa}") else f"{slug_limpio}_{pc_copa}"
                clave_copa = slug_pc if tiene_multi_pc else slug_limpio
                if slug_pc in ignorar_copas_norm or clave_copa in ignorar_copas_norm:
                    continue

                if clave_copa in copas_activas_norm or slug_pc in copas_activas_norm:
                    es_activa = True
                elif not tiene_multi_pc and slug_limpio in copas_activas_norm:
                    es_activa = True
                else:
                    es_activa = False

                copas_en_disco[clave_copa] = (carpeta, pc_copa, ruta_rk, ruta_tr, es_activa, slug_limpio)

    # Construir JSON de cada copa encontrada en disco y registrar metadatos para EXTRA_LEAGUES.
    extra_leagues_meta = {}
    ligas_validas_por_slug = {
        "super": "super",
        "ultra": "ultra",
        "master": "master",
        "great": "super",
        "ultracap": "ultra",
        "mastercap": "master",
    }

    for slug, (_, pc_copa, ruta_rk_copa, ruta_tr_copa, es_activa, slug_base) in sorted(
        copas_en_disco.items(),
        key=lambda item: (item[1][5], item[1][1], item[0]),
    ):
        if slug in LIGAS_PRINCIPALES or slug == "all":
            continue

        lista_copa = construir_liga(
            ruta_rk_copa,
            ruta_tr_copa,
            pokemon_idx,
            moves_idx,
            inelegibles_por_pc.get(pc_copa, set()),
            top_n=None,
            cp_limit=pc_copa,
            obligatorio=False,
        )
        ligas_construidas[slug] = lista_copa
        ligas_validas_por_slug[slug] = slug
        if slug_base not in ligas_validas_por_slug:
            ligas_validas_por_slug[slug_base] = slug

        (data_dir / f"liga_{slug}.json").write_text(
            json.dumps(lista_copa, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        slug_pc = slug if slug.endswith(f"_{pc_copa}") else f"{slug}_{pc_copa}"
        info_fmt = info_formatos_php.get(slug_pc) or info_formatos_php.get(slug) or info_formatos_php.get(slug_base)
        titulo_copa, desc_copa = construir_textos_formato(
            slug, pc_copa, es_copa=True, activa=es_activa, info_formato=info_fmt
        )
        cap_txt = f"para {pc_copa} PC con su mejor IV" if pc_copa < 10000 else "sin límite de PC"

        extra_leagues_meta[slug] = {
            "label": titulo_copa,
            "short": titulo_copa,
            "capTxt": cap_txt,
            "desc": desc_copa,
            "isCup": True,
            "active": es_activa,
            "cpLimit": pc_copa,
            "status": "activa" if es_activa else "historica",
            "source": "PvPoke",
            "file": f"data/liga_{slug}.json",
            "url": f"copa-{slug}/",
        }

    # Limpiar carpetas estáticas de copas que ya no existan en rankings/.
    _limpiar_copas_huerfanas(out_dist, set(extra_leagues_meta.keys()))

    archivos_liga_esperados = {f"liga_{k}.json" for k in set(LIGAS_PRINCIPALES) | set(extra_leagues_meta.keys())}
    residuales_eliminados = _limpiar_liga_json_residuales(data_dir, archivos_liga_esperados)
    if residuales_eliminados:
        print(
            f"Limpieza en {data_dir}: {len(residuales_eliminados)} archivo(s) residual(es) eliminado(s): "
            f"{', '.join(residuales_eliminados)}."
        )

    # 3. Construir y guardar dex.json, eventos.json y meta_teams.json.
    rotacion_copas_cfg = cfg.get("rotacion_copas") if isinstance(cfg.get("rotacion_copas"), list) else []
    copas_activas_manual = [
        _normalizar_slug_copa(c)
        for c in (cfg.get("copas_activas") if isinstance(cfg.get("copas_activas"), list) else [])
        if isinstance(c, str) and _normalizar_slug_copa(c)
    ]
    if str(cfg.get("modo") or "manual").strip().lower() == "auto" and not res_copas.get("uso_respaldo"):
        res_vistas = []
        for c in (res_copas.get("copas") or []):
            slug_c = _normalizar_slug_copa(c)
            if not slug_c:
                continue
            if slug_c in extra_leagues_meta:
                clave_real = slug_c
            else:
                base_c = slug_c.rsplit("_", 1)[0]
                clave_real = base_c if base_c in extra_leagues_meta else ""
            if clave_real and clave_real not in res_vistas:
                res_vistas.append(clave_real)
        copas_activas_cfg = res_vistas if res_vistas else copas_activas_manual
    else:
        copas_activas_cfg = copas_activas_manual
    copas_prog_slugs = set(copas_activas_cfg)
    for tramo in rotacion_copas_cfg:
        if isinstance(tramo, dict):
            for c in (tramo.get("copas") or []):
                if isinstance(c, str) and c.strip():
                    copas_prog_slugs.add(_normalizar_slug_copa(c))
    especies_con_ficha = set()
    for lg_k, entries in ligas_construidas.items():
        if not isinstance(entries, list):
            continue
        es_princ = lg_k in LIGAS_PRINCIPALES
        meta_lg = extra_leagues_meta.get(lg_k) or {}
        if not es_princ and _normalizar_slug_copa(lg_k) not in copas_prog_slugs and not meta_lg.get("active"):
            continue
        lim_rk = 120 if es_princ else len(entries)
        for item in entries[:lim_rk]:
            if isinstance(item, dict) and item.get("i"):
                base_sid = re.sub(r"(?:_shadow|-shadow)$", "", str(item["i"]))
                if base_sid in pokemon_idx:
                    especies_con_ficha.add(base_sid)

    dex = construir_dex(gamemaster)
    for row in dex:
        base_sid = re.sub(r"(?:_shadow|-shadow)$", "", str(row[0]))
        row.append(1 if base_sid in especies_con_ficha else 0)
    dex_json_txt = json.dumps(dex, ensure_ascii=False, separators=(",", ":"))
    dex_ver = hashlib.sha256(dex_json_txt.encode("utf-8")).hexdigest()[:8]
    (data_dir / "dex.json").write_text(dex_json_txt, encoding="utf-8")

    species_dex_map = {}
    for pk in (gamemaster.get("pokemon") if isinstance(gamemaster, dict) else None) or []:
        if not isinstance(pk, dict):
            continue
        sid_dm = pk.get("speciesId")
        dnum = pk.get("dex")
        if sid_dm and isinstance(dnum, int) and not isinstance(dnum, bool) and dnum > 0:
            species_dex_map[str(sid_dm).strip().lower()] = dnum
    (data_dir / "species_dex_map.json").write_text(
        json.dumps(species_dex_map, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    equipos_dest_path = Path(cfg_path).resolve().parent / "equipos_destacados.json"
    equipos_dest = leer_json(equipos_dest_path, reportar_error=False)
    if not isinstance(equipos_dest, list):
        equipos_dest = []
    (data_dir / "equipos_destacados.json").write_text(
        json.dumps(equipos_dest, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # Comparar snapshot compacto (prioridad: datos_pvpoke/.snapshot_anterior.json -> config/snapshot_meta.json solo lectura)
    snap_cache_path = Path(src_dir) / ".snapshot_anterior.json"
    snap_cfg_path = Path(cfg_path).resolve().parent / "snapshot_meta.json"
    prev_snap = None
    fuente_snap = "inicial"
    if snap_cache_path.is_file():
        prev_snap = leer_json(snap_cache_path, reportar_error=False)
        if isinstance(prev_snap, dict):
            fuente_snap = "datos_pvpoke/.snapshot_anterior.json"
    if not isinstance(prev_snap, dict) and snap_cfg_path.is_file():
        prev_snap = leer_json(snap_cfg_path, reportar_error=False)
        if isinstance(prev_snap, dict):
            fuente_snap = "config/snapshot_meta.json"
    cambios_meta = comparar_snapshot_meta(prev_snap, ligas_construidas, fuente_snapshot=fuente_snap)
    (data_dir / "cambios_meta.json").write_text(
        json.dumps(cambios_meta, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    moves_meta = {}
    for mid, m in moves_idx.items():
        if not isinstance(mid, str) or not isinstance(m, dict):
            continue
        cd = m.get("cooldown")
        turns = max(1, round(float(cd) / 500.0)) if isinstance(cd, (int, float)) and cd > 0 else 1
        moves_meta[mid] = {
            "n": limpiar_nombre_ataque(m.get("name") or mid),
            "en": str(m.get("name") or mid),
            "t": str(m.get("type") or "normal").lower(),
            "p": m.get("power"),
            "e": m.get("energy"),
            "g": m.get("energyGain"),
            "u": turns,
        }
    (data_dir / "moves_meta.json").write_text(
        json.dumps(moves_meta, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    ruta_eventos = Path(cfg_path).resolve().parent / "eventos.json"
    eventos_raw = leer_json(ruta_eventos, reportar_error=True) if ruta_eventos.exists() else []
    if not isinstance(eventos_raw, list):
        eventos_raw = []
    eventos = []
    for ev in eventos_raw:
        if not isinstance(ev, dict):
            continue
        ev_out = dict(ev)
        if ev_out.get("estado") not in ("confirmado", "provisional"):
            ev_out["estado"] = "provisional"
        if not isinstance(ev_out.get("fuente"), str) or not ev_out["fuente"].strip():
            ev_out["fuente"] = None
        if ev_out.get("fuente_url") is not None and not isinstance(ev_out.get("fuente_url"), str):
            ev_out["fuente_url"] = None
        elif "fuente_url" not in ev_out:
            ev_out["fuente_url"] = None
        if ev_out.get("ultima_revision") is not None and not isinstance(ev_out.get("ultima_revision"), str):
            ev_out["ultima_revision"] = None
        elif "ultima_revision" not in ev_out:
            ev_out["ultima_revision"] = None
        if ev_out.get("fuente_secundaria_url") is not None and not isinstance(ev_out.get("fuente_secundaria_url"), str):
            ev_out["fuente_secundaria_url"] = None
        elif "fuente_secundaria_url" not in ev_out:
            ev_out["fuente_secundaria_url"] = None
        ft_res, nc_res = shared_config.resolver_metadatos_evento(ev_out)
        ev_out["fuente_tipo"] = ft_res
        ev_out["nivel_confianza"] = nc_res
        for campo_opc in ("apariciones", "ataques_destacados", "ventajas_utilidad", "recursos", "prioridad_actividades"):
            if not isinstance(ev_out.get(campo_opc), list):
                ev_out[campo_opc] = []
        eventos.append(ev_out)
    (data_dir / "eventos.json").write_text(
        json.dumps(eventos, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    valid_species_ids = {row[0] for row in dex if isinstance(row, list) and row}
    league_species_map = {
        lg_key: {item["i"] for item in items if isinstance(item, dict) and item.get("i")}
        for lg_key, items in ligas_construidas.items()
    }
    meta_teams = construir_meta_teams(
        src_dir,
        ligas_validas_por_slug,
        valid_species_ids=valid_species_ids,
        league_species_map=league_species_map,
    )
    (data_dir / "meta_teams.json").write_text(
        json.dumps(meta_teams, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    ruta_meta_pvpoke = Path(src_dir) / METADATOS_PVPOKE_ARCHIVO
    meta_pvpoke_raw = leer_json(ruta_meta_pvpoke, reportar_error=False) if ruta_meta_pvpoke.exists() else None
    origen_fmt_real = "copas_activas" if res_copas.get("uso_respaldo") or str(cfg.get("modo") or "manual").strip().lower() != "auto" else "formats.php"
    n_fmt_real = len(res_copas.get("formatos") or [])
    if isinstance(meta_pvpoke_raw, dict):
        pvpoke_meta = {
            "fecha_descarga_utc": meta_pvpoke_raw.get("fecha_descarga_utc"),
            "commit_sha": meta_pvpoke_raw.get("commit_sha") or "desconocido",
            "estado": meta_pvpoke_raw.get("estado") or "descarga_directa",
            "formatos_validos": meta_pvpoke_raw.get("formatos_validos") if isinstance(meta_pvpoke_raw.get("formatos_validos"), int) else n_fmt_real,
            "origen_formatos": meta_pvpoke_raw.get("origen_formatos") or origen_fmt_real,
        }
    else:
        pvpoke_meta = {
            "fecha_descarga_utc": None,
            "commit_sha": "desconocido",
            "estado": "sin_metadatos",
            "formatos_validos": n_fmt_real,
            "origen_formatos": origen_fmt_real,
        }
    (data_dir / METADATOS_PVPOKE_ARCHIVO).write_text(
        json.dumps(pvpoke_meta, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # 4. Cargar plantilla, validar marcadores y generar dist/index.html + páginas estáticas de copas.
    ruta_plantilla = next(
        (SCRIPTS_DIR / nombre for nombre in TEMPLATE_CANDIDATES if (SCRIPTS_DIR / nombre).is_file()),
        None,
    )
    if ruta_plantilla is None:
        raise FileNotFoundError(
            f"No se encontró ninguna plantilla HTML en {SCRIPTS_DIR} (" + ", ".join(TEMPLATE_CANDIDATES) + ")"
        )

    plantilla_base = ruta_plantilla.read_text(encoding="utf-8")
    modulos_frontend = leer_modulos_frontend(SCRIPTS_DIR)
    _validar_marcadores_plantilla(plantilla_base + "\n" + modulos_frontend["js_txt"], ruta_plantilla)

    shell_html, css_name, js_name = _extraer_y_versionar_assets(plantilla_base, out_dist, scripts_dir=SCRIPTS_DIR)
    inicio_css_name = _compilar_assets_inicio(out_dist, scripts_dir=SCRIPTS_DIR)
    shell_html = shell_html.replace(
        "<!--__INICIO_CSS__-->",
        f'<link rel="stylesheet" href="__ASSETS_BASE__{inicio_css_name}">',
        1,
    )
    mi_caja_css_name, mi_caja_js_name = _compilar_assets_mi_caja(out_dist, scripts_dir=SCRIPTS_DIR)
    constructor_css_name, constructor_js_name = _compilar_assets_constructor(out_dist, scripts_dir=SCRIPTS_DIR)

    ruta_lic = ROOT / "LICENSE.txt"
    licencia = ruta_lic.read_text(encoding="utf-8").strip() if ruta_lic.exists() else "Licencia MIT."

    tz_local = datetime.now().astimezone().tzinfo or ZoneInfo("UTC")
    ts = datetime.now(tz_local).strftime("%d/%m/%Y %H:%M")
    site_url = obtener_site_url()

    sha_meta = str(pvpoke_meta.get("commit_sha") or "").strip()
    version_ref = sha_meta[:7] if sha_meta and sha_meta != "desconocido" else f"local ({ts})"
    updated_at_fmt = str(pvpoke_meta.get("fecha_descarga_utc") or "").strip() or ts
    for meta_copa in extra_leagues_meta.values():
        meta_copa["updatedAt"] = updated_at_fmt
        meta_copa["versionRef"] = version_ref

    formatos_payload = {
        "copas_activas": copas_activas_cfg,
        "rotacion_copas": rotacion_copas_cfg,
        "formatos": extra_leagues_meta,
    }
    formatos_json_txt = json.dumps(formatos_payload, ensure_ascii=False, separators=(",", ":"))
    (data_dir / "formatos.json").write_text(formatos_json_txt, encoding="utf-8")
    build_hash = hashlib.sha256(
        f"{css_name}:{js_name}:{dex_ver}:{formatos_json_txt}:{ts}".encode("utf-8")
    ).hexdigest()[:8]

    boot_index_json = _serializar_boot_json({
        "ts": ts,
        "buildHash": build_hash,
        "dataBase": "",
        "initView": "inicio",
        "rankingLimit": ranking_limit,
        "dexVer": dex_ver,
        "rotacionCopas": rotacion_copas_cfg,
        "copasActivas": copas_activas_cfg,
        "extraLeagues": extra_leagues_meta,
        "typeMaps": {"es": TIPOS_ES, "color": TIPOS_COLOR},
        "pvpokeMeta": pvpoke_meta,
    })

    super_cap_txt = "para 1500 PC con su mejor IV"
    home_title = "VivreGO — Eventos, IV y Rankings PvP de Pokémon GO"
    home_h1 = "VivreGO: herramientas y rankings PvP de Pokémon GO"
    home_desc = "Herramientas en español para Pokémon GO PvP: rankings, calculadora IV, analizador de equipo, simulador de energía, planificador, fichas, tipos y eventos."
    home_url = f"{site_url}/"
    home_og_image = f"{site_url}/assets/og-vivrego.png"
    home_json_ld = _json_ld_script({
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebSite",
                "name": "VivreGO",
                "url": home_url,
                "inLanguage": "es",
            },
            {
                "@type": "WebApplication",
                "name": home_title,
                "url": home_url,
                "description": home_desc,
                "applicationCategory": "GameApplication",
                "operatingSystem": "All",
                "inLanguage": "es",
            },
        ],
    })
    index_html = _compactar_html(
        shell_html
        .replace("__TS__", h(ts))
        .replace("__LIC__", h(licencia))
        .replace("__ASSETS_BASE__", "./assets/")
        .replace("__BOOT_JSON__", boot_index_json)
        .replace("<!--__JSON_LD__-->", home_json_ld)
        .replace("__PAGE_TITLE__", home_title)
        .replace("__PAGE_DESC__", home_desc)
        .replace("__PAGE_H1__", home_h1)
        .replace("__OG_IMAGE__", h(home_og_image))
        .replace("__CANONICAL_URL__", h(home_url))
        .replace("__SSR_GRID__", '<p class="mu">Selecciona una liga para cargar el ranking.</p>')
    )
    _rg=Path(cfg_path).resolve().parent/"guias.json"
    _gs=leer_json(_rg,reportar_error=False) if _rg.exists() else []
    index_html=index_html.replace("__GUIAS_COUNT__", str(len(_gs) if isinstance(_gs,list) else 0))
    (out_dist / "index.html").write_text(index_html, encoding="utf-8")

    for tool_info in PAGINAS_HERRAMIENTAS:
        _escribir_pagina_herramienta(
            shell_html,
            out_dist,
            tool_info,
            ts,
            licencia,
            ranking_limit,
            extra_leagues_meta,
            pvpoke_meta,
            site_url=site_url,
            dex_ver=dex_ver,
            build_hash=build_hash,
            rotacion_copas=rotacion_copas_cfg,
            copas_activas=copas_activas_cfg,
        )

    ruta_guias = Path(cfg_path).resolve().parent / "guias.json"
    guias = leer_json(ruta_guias, reportar_error=True) if ruta_guias.exists() else []
    if not isinstance(guias, list):
        guias = []
    _escribir_paginas_guias(out_dist, guias, css_name, ts, licencia, site_url=site_url, meta_teams=meta_teams)

    equipos_dir = out_dist / "equipos"


    cambios_dir = out_dist / "cambios-temporada"
    cambios_dir.mkdir(parents=True, exist_ok=True)
    from cambios_view import render_cambios_temporada
    cambios_body = render_cambios_temporada(Path(cfg_path), ligas_construidas, moves_idx, extra_leagues_meta, out_dist, ts, leer_json, nombre_especie, limpiar_nombre_ataque)
    cambios_url = f"{site_url}/cambios-temporada/"
    cambios_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": f"{site_url}/"},
            {"@type": "ListItem", "position": 2, "name": "Cambios de Temporada", "item": cambios_url},
        ],
    }
    (cambios_dir / "index.html").write_text(
        _render_editorial_shell(
            title="Cambios entre Temporadas en Pokémon GO PvP — VivreGO",
            desc="Comparativa automática de subidas, bajadas y ajustes de movimientos entre temporadas de Pokémon GO PvP.",
            canonical_url=cambios_url,
            css_href=f"../assets/{css_name}",
            json_ld_dict=cambios_ld,
            body_html=cambios_body,
            ts=ts,
            licencia=licencia,
            site_url=site_url,
        ),
        encoding="utf-8",
    )

    mi_caja_dir = out_dist / "mi-caja"
    mi_caja_dir.mkdir(parents=True, exist_ok=True)
    mi_caja_url = f"{site_url}/mi-caja/"
    mi_caja_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": f"{site_url}/"},
            {"@type": "ListItem", "position": 2, "name": "Mi Caja", "item": mi_caja_url},
        ],
    }
    mi_caja_body = (
        '<div id="mi-caja-app">'
        '<div class="mc-page">'
        '<h1>Mi Caja</h1>'
        '<p class="sub">Cargando inventario personal de Pokémon…</p>'
        '</div>'
        '</div>'
        '<noscript><p class="warn">Activa JavaScript para administrar tu inventario personal en Mi Caja.</p></noscript>'
    )
    (mi_caja_dir / "index.html").write_text(
        _render_editorial_shell(
            title="Mi Caja — Inventario Personal de Pokémon GO — VivreGO",
            desc="Registra, consulta y administra los Pokémon que posees en Pokémon GO con guardado local y copias de seguridad JSON.",
            canonical_url=mi_caja_url,
            css_href=f"../assets/{css_name}",
            json_ld_dict=mi_caja_ld,
            body_html=mi_caja_body,
            ts=ts,
            licencia=licencia,
            site_url=site_url,
            extra_head_html=f'<link rel="stylesheet" href="../assets/{mi_caja_css_name}">',
            extra_script_html=f'<script defer src="../assets/{mi_caja_js_name}"></script>',
        ),
        encoding="utf-8",
    )

    constructor_dir = out_dist / "constructor"
    constructor_dir.mkdir(parents=True, exist_ok=True)
    constructor_url = f"{site_url}/constructor/"
    constructor_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": f"{site_url}/"},
            {"@type": "ListItem", "position": 2, "name": "Constructor de Equipos", "item": constructor_url},
        ],
    }
    constructor_body = (
        '<div id="constructor-app">'
        '<div class="cb-page">'
        '<h1>Constructor de Equipos PvP</h1>'
        '<p class="sub">Cargando motor determinista de equipos…</p>'
        '</div>'
        '</div>'
        '<noscript><p class="warn">Activa JavaScript para utilizar el Constructor de Equipos PvP.</p></noscript>'
    )
    (constructor_dir / "index.html").write_text(
        _render_editorial_shell(
            title="Constructor de Equipos PvP — VivreGO",
            desc="Genera los mejores equipos de 3 Pokémon usando tu inventario de Mi Caja, respetando reglas de liga, especies únicas y estadísticas reales.",
            canonical_url=constructor_url,
            css_href=f"../assets/{css_name}",
            json_ld_dict=constructor_ld,
            body_html=constructor_body,
            ts=ts,
            licencia=licencia,
            site_url=site_url,
            extra_head_html=f'<link rel="stylesheet" href="../assets/{constructor_css_name}">',
            extra_script_html=f'<script defer src="../assets/{constructor_js_name}"></script>',
        ),
        encoding="utf-8",
    )

    for lg_main, cap_txt_main in (
        ("super", "para 1500 PC con su mejor IV"),
        ("ultra", "para 2500 PC con su mejor IV"),
        ("master", "para Liga Master"),
    ):
        _escribir_pagina_liga(
            shell_html,
            out_dist,
            lg_main,
            FORMATOS_ES[lg_main],
            FORMATOS_DESC[lg_main],
            ts,
            licencia,
            ranking_limit,
            ligas_construidas.get(lg_main, []),
            cap_txt_main,
            extra_leagues_meta,
            pvpoke_meta,
            site_url=site_url,
            dex_ver=dex_ver,
            build_hash=build_hash,
            rotacion_copas=rotacion_copas_cfg,
            copas_activas=copas_activas_cfg,
        )

    pokemon_slugs = _escribir_paginas_pokemon(
        out_dist,
        gamemaster,
        ligas_construidas,
        moves_idx,
        css_name,
        ts,
        licencia,
        extra_leagues_meta,
        site_url=site_url,
        rotacion_copas=rotacion_copas_cfg,
        copas_activas=copas_activas_cfg,
        equipos_dest=equipos_dest,
        meta_teams=meta_teams,
        pvpoke_meta=locals().get('pvpoke_meta'),
    )

    equipos_dir.mkdir(parents=True, exist_ok=True)
    from equipos_view import render_equipos_page
    _eq_cfg = Path(cfg_path).resolve().parent / "equipos_destacados.json"
    _eq_list = leer_json(_eq_cfg, reportar_error=True) if _eq_cfg.exists() else []
    equipos_body = render_equipos_page(
        _eq_list if isinstance(_eq_list, list) else [],
        meta_teams,
        FORMATOS_ES,
        extra_leagues_meta,
        nombre_especie,
        limpiar_nombre_ataque,
        ts=ts,
        valid_slugs=set(pokemon_slugs),
    )
    equipos_url = f"{site_url}/equipos/"
    equipos_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Inicio", "item": f"{site_url}/"},
            {"@type": "ListItem", "position": 2, "name": "Equipos recomendados", "item": equipos_url},
        ],
    }
    (equipos_dir / "index.html").write_text(
        _render_editorial_shell(
            title="Equipos PvP recomendados en Pokémon GO — VivreGO",
            desc="Tríos ABC y ABB recomendados para Liga Súper, Ultra, Master y copas temáticas con roles, costes y alternativas económicas.",
            canonical_url=equipos_url,
            css_href=f"../assets/{css_name}",
            json_ld_dict=equipos_ld,
            body_html=equipos_body,
            ts=ts,
            licencia=licencia,
            site_url=site_url,
        ),
        encoding="utf-8",
    )

    movimientos_slugs = _escribir_paginas_movimientos(
        out_dist,
        gamemaster,
        moves_idx,
        ligas_construidas,
        set(pokemon_slugs),
        css_name,
        ts,
        licencia,
        site_url=site_url,
    )

    for slug, meta in extra_leagues_meta.items():
        _escribir_pagina_copa(
            shell_html,
            out_dist,
            slug,
            slug,
            meta["label"],
            meta["desc"],
            ts,
            licencia,
            ranking_limit,
            ligas_construidas.get(slug, []),
            meta["capTxt"],
            extra_leagues_meta,
            pvpoke_meta,
            site_url=site_url,
            dex_ver=dex_ver,
            build_hash=build_hash,
            rotacion_copas=rotacion_copas_cfg,
            copas_activas=copas_activas_cfg,
        )

    urls_sitemap = (
        [f"{site_url}/"]
        + [f"{site_url}/liga-{lg_m}/" for lg_m in ("super", "ultra", "master")]
        + [f"{site_url}/{t['slug']}/" for t in PAGINAS_HERRAMIENTAS]
        + [f"{site_url}/guias/"]
        + [f"{site_url}/movimientos/"]
        + [f"{site_url}/cambios-temporada/"]
        + [f"{site_url}/mi-caja/"]
        + [f"{site_url}/constructor/"]
        + [f"{site_url}/equipos/"]
        + [f"{site_url}/guias/{g['slug']}/" for g in guias if isinstance(g, dict) and g.get("slug")]
        + [f"{site_url}/copa-{slug}/" for slug in extra_leagues_meta]
        + [f"{site_url}/pokemon/{sid}/" for sid in pokemon_slugs]
        + [f"{site_url}/movimientos/{mslug}/" for mslug in movimientos_slugs]
    )
    sitemap_lastmods = {}
    guias_dates = []
    for g in guias:
        if not isinstance(g, dict) or not g.get("slug"):
            continue
        lm = str(g.get("fecha_actualizacion") or g.get("fecha_publicacion") or "").strip()[:10]
        if len(lm) == 10 and lm[4] == "-" and lm[7] == "-":
            sitemap_lastmods[f"{site_url}/guias/{g['slug']}/"] = lm
            guias_dates.append(lm)
    if guias_dates:
        sitemap_lastmods[f"{site_url}/guias/"] = max(guias_dates)

    def _sitemap_entry(u: str) -> str:
        lm = sitemap_lastmods.get(u)
        if lm:
            return f"  <url><loc>{h(u)}</loc><lastmod>{h(lm)}</lastmod></url>\n"
        return f"  <url><loc>{h(u)}</loc></url>\n"

    sitemap_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(_sitemap_entry(u) for u in urls_sitemap)
        + "</urlset>\n"
    )
    (out_dist / "sitemap.xml").write_text(sitemap_xml, encoding="utf-8")
    (out_dist / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\nSitemap: {site_url}/sitemap.xml\n",
        encoding="utf-8",
    )
    headers_txt = (
        "/*.html\n"
        "  Cache-Control: public, max-age=0, must-revalidate\n"
        "/\n"
        "  Cache-Control: public, max-age=0, must-revalidate\n"
        "/*/\n"
        "  Cache-Control: public, max-age=0, must-revalidate\n"
        "/data/dex.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/data/eventos.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/data/liga_*.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/data/meta_teams.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/data/formatos.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/data/moves_meta.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/data/equipos_destacados.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/data/cambios_meta.json\n"
        "  Cache-Control: public, max-age=300, must-revalidate\n"
        "/assets/*\n"
        "  Cache-Control: public, max-age=31536000, immutable\n"
    )
    sec_headers = "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Frame-Options: DENY\n\n"
    (out_dist / "_headers").write_text(sec_headers + headers_txt, encoding="utf-8")

    if actualizar_snapshot or rotar_cache_snapshot:
        snap_payload = construir_snapshot_meta(ligas_construidas, top_n=150)
        snap_txt = json.dumps(snap_payload, ensure_ascii=False, separators=(",", ":"))
        if actualizar_snapshot:
            snap_cfg_path.parent.mkdir(parents=True, exist_ok=True)
            snap_cfg_path.write_text(snap_txt, encoding="utf-8")
        if rotar_cache_snapshot:
            snap_cache_path.parent.mkdir(parents=True, exist_ok=True)
            snap_cache_path.write_text(snap_txt, encoding="utf-8")

    print(
        f"Build completado en {out_dist}: "
        f"{len(ligas_construidas)} formatos ({len(extra_leagues_meta)} copas), "
        f"{len(dex)} especies en dex.json, {len(eventos)} eventos."
    )


def main():
    args = sys.argv[1:]
    force = "--force" in args
    actualizar_snapshot = "--actualizar-snapshot" in args
    rotar_cache_snapshot = "--rotar-cache-snapshot" in args
    try:
        _main(
            CFG,
            SRC,
            DIST,
            force=force,
            actualizar_snapshot=actualizar_snapshot,
            rotar_cache_snapshot=rotar_cache_snapshot,
        )
    except RuntimeError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
