"""Genera dist/ a partir de datos_pvpoke/ y config/."""
from datetime import datetime
from html import escape as h
import json
import math
from pathlib import Path
import re
import shutil
import sys
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent  # raíz del repositorio
SCRIPTS_DIR = ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import shared_config  # noqa: E402
from shared_config import (  # noqa: E402
    DEFAULT_RANKING_VISIBLE_LIMIT,
    LIGAS_PRINCIPALES,
    MARCADORES_JSON_OPCIONALES,
    MARCADORES_PLANTILLA_REQUERIDOS,
    MAX_META_TEAMS,
    MAX_POKEMON_LIGA,
    PC_LIGAS_PRINCIPALES,
    PC_SOPORTADOS,
    TEMPLATE_CANDIDATES,
    TIPOS_COLOR,
    TIPOS_ES,
    cargar_modulo_formats_php,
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

# Nombre visible en español para cada formato de PvPoke. Si falta una copa o liga,
# se genera un nombre legible automáticamente a partir de su slug.
FORMATOS_ES = {
    "super": "Liga Super (1500 PC)",
    "ultra": "Liga Ultra (2500 PC)",
    "master": "Liga Master (Sin límite)",
}

# Descripción corta para cada formato (usada en la tarjeta de Inicio y en el ranking).
FORMATOS_DESC = {
    "super": "Los mejores Pokémon y ataques del meta abierto a 1500 PC.",
    "ultra": "Clasificación y movimientos recomendados hasta 2500 PC.",
    "master": "Clasificación a nivel 50 sin límite de PC.",
}

FORMATOS_META = {
    "super": {
        "short": "Meta abierto hasta 1500 PC.",
        "desc": (
            "Los mejores Pokémon y ataques del meta abierto a 1500 PC. "
            "Ideal para aprender conteos de energía, cambios seguros y núcleos equilibrados."
        ),
    },
    "ultra": {
        "short": "Clasificación y ataques hasta 2500 PC.",
        "desc": (
            "Clasificación y movimientos recomendados hasta 2500 PC. "
            "Suele exigir mayor inversión en polvo estelar o Caramelos XL."
        ),
    },
    "master": {
        "short": "Nivel 50 sin límite de PC.",
        "desc": (
            "Clasificación a nivel 50 sin límite de PC. "
            "Predominan especies legendarias, singulares y estadísticas base altas."
        ),
    },
}


def construir_textos_formato(slug, titulo, es_copa=False, activa=True):
    limpio = _normalizar_slug_copa(slug or "")
    base_slug = re.sub(r"_\d+$", "", limpio)
    meta = FORMATOS_META.get(limpio) or FORMATOS_META.get(base_slug)
    if meta:
        return meta["short"], meta["desc"]
    if es_copa and activa:
        return (
            f"Copa activa ({titulo}).",
            f"Clasificación y movimientos recomendados para {titulo}. Revisa las restricciones vigentes antes de armar tu equipo.",
        )
    if es_copa and not activa:
        return (
            f"Archivo: {titulo}.",
            f"Formato temático o de temporada anterior ({titulo}). Se mantiene como referencia histórica.",
        )
    return (
        f"Formato PvP: {titulo}.",
        f"Clasificación y movimientos recomendados para {titulo}.",
    )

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

# Nombres canónicos del juego para las 18 combinaciones de tipos duales (en cualquier orden).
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
# Si un ataque no está aquí, se formatea en Title Case como respaldo.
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
    "Feint Attack": "Finta",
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
    "Leaf Tornado": "Ciclón de Hojas",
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
    "Mud Bomb": "Bomba Lodo",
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
    "Sand Tomb": "Bucle Arena",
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
    "Smack Down": "Antiaéreo",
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
    "Take Down": "Derribo",
    "Thunder": "Trueno",
    "Thunder Punch": "Puño Trueno",
    "Thunderbolt": "Rayo",
    "Trailblaze": "Alborada",
    "Tri Attack": "Triataque",
    "Twister": "Ciclón",
    "Vice Grip": "Agarre",
    "Wild Charge": "Voltio Cruel",
    "Wing Attack": "Ataque Ala",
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
    "Freeze Shock": "Rayo Gélido",
    "Ice Burn": "Llama Gélida",
    "V-create": "V de Fuego",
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
    " Brutal Swing": "Tajo Brutal",
    "Palpitoad": "Palpitoad",
    "Dragon Ascent": "Ascenso Draco",
    "Gale Wings": "Vendaval",
}


def limpiar_nombre_ataque(nombre):
    """Limpia etiquetas de PvPoke como '(Shadow)' y traduce al español si existe."""
    if not nombre:
        return ""
    limpio = re.sub(r"\s*\([^)]*\)\s*$", "", nombre).strip()
    if limpio in ATAQUES_ES:
        return ATAQUES_ES[limpio]
    # Si viene en formato 'camelCase' o 'snake_case', convertir a palabras legibles.
    if "_" in limpio or (limpio.islower() and len(limpio) > 2):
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
    partes = [p.strip().lower() for p in re.split(r"[/_\s]+", str(tipo_str).strip()) if p.strip()]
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

    # Manejar formas con sufijos conocidos.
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


def formatear_titulo_formato(slug):
    limpio_slug = _normalizar_slug_copa(slug or "")
    if limpio_slug in FORMATOS_ES:
        return FORMATOS_ES[limpio_slug]
    m = re.match(r"^(.+?)_(\d+)$", limpio_slug)
    if m:
        base_raw, pc = m.group(1), m.group(2)
        partes = _MOD_FORMATS_PHP.partir_palabras_slug(base_raw)
        base_limpio = " ".join(w.capitalize() for w in partes if w)
        return f"{base_limpio} ({pc} PC)" if base_limpio else f"{pc} PC"
    partes = _MOD_FORMATS_PHP.partir_palabras_slug(limpio_slug)
    return " ".join(w.capitalize() for w in partes if w) if partes else slug


def formatear_desc_formato(slug, titulo, es_copa=False, activa=True):
    if slug in FORMATOS_DESC:
        return FORMATOS_DESC[slug]
    if es_copa:
        if activa:
            return f"Clasificación y movimientos recomendados para {titulo}."
        return f"Formato temático o de archivo: {titulo}."
    return f"Clasificación y movimientos recomendados para {titulo}."


def _clave_orden_general(entrada):
    """Devuelve una clave numérica segura para ordenar por `sc["general"]`.

    Regla y valor por defecto:
    - Si `sc["general"]` es un número finito (`int`/`float`, excluyendo `bool`), se usa su valor `float`.
    - Si falta `"general"`, es `None`, no es numérico o no es finito (`NaN`/`inf`), se asigna `-math.inf`
      para enviarlo al final en orden descendente (`reverse=True`) sin lanzar `TypeError`.
    - Los empates en puntuación general conservan el orden relativo original de `resultado`
      (garantía de `list.sort` estable en Python).
    """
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


def construir_liga(ruta_ranking, ruta_top_roles, pokemon_idx, moves_idx, inelegibles=frozenset(), top_n=TOP, *, obligatorio=False):
    """Construye la lista de entradas de ranking para un archivo rankings-<pc>.json.

    Política ante JSON corruptos / errores de E/S:
    - Si `obligatorio=True` (ligas principales) y el archivo de ranking existe pero es ilegible o tiene
      JSON corrupto, lanza `ValueError` para detener el build antes de publicar datos incompletos.
    - Si `obligatorio=False` (copas secundarias) o falla `top-roles` (opcional), se registra el
      aviso explícito con la ruta y el motivo, y se devuelve `[]` (o se omite `top-roles`) sin
      silenciar el error.
    """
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

    # roles_por_especie[speciesId][rol_es] = puntuación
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
        # Excluir especies no liberadas en el juego si el dato está presente.
        if pk.get("released") is False:
            continue

        moveset = item.get("moveset")
        if not isinstance(moveset, list) or not moveset:
            continue

        fast_id = moveset[0]
        fast_mv = moves_idx.get(fast_id)
        if not fast_mv:
            continue

        charged_ids = [m for m in moveset[1:] if m in moves_idx]
        cargados = []
        for mid in charged_ids[:2]:
            mv = moves_idx[mid]
            cargados.append({
                "n": limpiar_nombre_ataque(mv.get("name") or mid),
                "t": (mv.get("type") or "normal").lower(),
                "p": mv.get("power"),
                "e": mv.get("energy"),
                "x": bool(mv.get("legacy")),
            })

        # Puntuaciones por rol: usar top-roles si existe; si no, caer al 'score' del ranking general.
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

        # Nivel y coste de segundo ataque cargado desde el objeto del ranking o gamemaster.
        nivel = item.get("level")
        if nivel is None and isinstance(item.get("ivs"), list) and len(item["ivs"]) >= 4:
            nivel = item["ivs"][3]

        coste = pk.get("thirdMoveCost")
        if coste is None and isinstance(pk.get("family"), dict):
            coste = pk["family"].get("thirdMoveCost")

        tipos_raw = pk.get("types") or []
        tipos = [t.lower() for t in tipos_raw if isinstance(t, str) and t.lower() != "none"]

        turns = max(1, int((fast_mv.get("cooldown") or 500) // 500))
        rapido = {
            "n": limpiar_nombre_ataque(fast_mv.get("name") or fast_id),
            "t": (fast_mv.get("type") or "normal").lower(),
            "g": fast_mv.get("energyGain") if fast_mv.get("energyGain") is not None else 0,
            "u": turns,
            "x": bool(fast_mv.get("legacy")),
        }

        resultado.append({
            "i": sid,
            "n": nombre_especie(sid, pk.get("speciesName") or item.get("speciesName") or sid),
            "t": tipos,
            "f": rapido,
            "m": cargados,
            "sc": sc,
            "l": nivel,
            "c": coste,
        })

    # Ordenar por puntuación general descendente de forma segura y limitar a top_n.
    resultado.sort(key=_clave_orden_general, reverse=True)
    return resultado[:top_n]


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
        # Omitir formas de Mega o clones/especiales sin estadísticas base válidas.
        if "_mega" in sid:
            continue
        base_stats = pk.get("baseStats")
        if not isinstance(base_stats, dict):
            continue
        atk = base_stats.get("atk")
        defense = base_stats.get("def")
        sta = base_stats.get("hp")
        if not (isinstance(atk, (int, float)) and isinstance(defense, (int, float)) and isinstance(sta, (int, float))):
            continue

        vistos.add(sid)
        dex.append([
            sid,
            nombre_especie(sid, pk.get("speciesName") or sid),
            int(atk),
            int(defense),
            int(sta),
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

    # A veces los miembros vienen en claves individuales como lead / switch / closer o p1 / p2 / p3.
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


def _normalizar_entrada_meta_team(entrada, orden_fallback=0):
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
        for k in ("usage", "usageRate", "usage_rate", "freq", "frequency", "count", "games"):
            if k in entrada and usage is None:
                usage = _parsear_metrica_numerica(entrada.get(k))
        for k in ("score", "rating", "points", "avgScore"):
            if k in entrada and score is None:
                score = _parsear_metrica_numerica(entrada.get(k))
        for k in ("tag", "name", "title", "label", "archetype", "style", "notes"):
            v = entrada.get(k)
            if isinstance(v, str) and v.strip():
                tag_texto = v.strip()
                break

    if not tag_texto:
        tag_texto = f"Equipo meta #{orden_fallback + 1}"

    # Clave de ordenación: priorizar winrate, luego usage, luego score, y al final el orden original.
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


def construir_meta_teams(src_dir, ligas_validas_por_slug):
    """Lee datos_pvpoke/training/*.json y genera un mapa {clave_liga: [equipo, ...]} con hasta MAX_META_TEAMS por liga.

    Política ante JSON corruptos / errores de E/S en training/:
    `training/` es opcional en el pipeline, por lo que un archivo corrupto o ilegible registra
    un aviso explícito con su ruta y causa, y el build continúa usando los demás archivos válidos.
    """
    training_dir = Path(src_dir) / "training"
    if not training_dir.is_dir():
        return {}

    archivos = sorted(
        p for p in training_dir.rglob("*.json")
        if p.is_file()
    )
    if not archivos:
        return {}

    # Agrupar candidatos por clave de liga normalizada.
    candidatos_por_liga = {}
    for ruta in archivos:
        datos = leer_json(ruta, reportar_error=True)
        if datos is None:
            continue
        crudos = _extraer_lista_equipos_de_json(datos)
        if not crudos:
            continue

        # Determinar a qué liga(s) pertenece este archivo.
        claves_archivo = []
        if isinstance(datos, dict):
            for campo_liga in ("cup", "format", "league", "slug"):
                val_liga = datos.get(campo_liga)
                if isinstance(val_liga, str) and val_liga.strip():
                    slug_l = _normalizar_slug_copa(val_liga.strip())
                    if slug_l in ligas_validas_por_slug:
                        claves_archivo.append(ligas_validas_por_slug[slug_l])

        if not claves_archivo:
            # Inferir desde el nombre del archivo o carpeta (ej. training/great/teams.json o training/teams-great.json).
            rel_partes = list(ruta.relative_to(training_dir).with_suffix("").parts)
            candidatos_nombre = []
            for parte in reversed(rel_partes):
                limpio = re.sub(r"^(?:teams?|meta[-_]?teams?|lineups?)[-_]?", "", parte, flags=re.IGNORECASE)
                limpio = re.sub(r"[-_](?:teams?|meta[-_]?teams?|lineups?)$", "", limpio, flags=re.IGNORECASE)
                if limpio:
                    candidatos_nombre.append(_normalizar_slug_copa(limpio))
            for cand_slug in candidatos_nombre:
                if cand_slug in ligas_validas_por_slug:
                    claves_archivo.append(ligas_validas_por_slug[cand_slug])
                    break

        if not claves_archivo:
            continue

        for idx_item, entrada in enumerate(crudos):
            norm_item = _normalizar_entrada_meta_team(entrada, idx_item)
            if not norm_item:
                continue
            for lg_key in claves_archivo:
                candidatos_por_liga.setdefault(lg_key, []).append(norm_item)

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
    # Evitar que '</script>' dentro de cadenas JSON cierre prematuramente la etiqueta <script>.
    payload = payload.replace("</", "<\\/")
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


def _render_ssr_grid(entradas_liga, liga_key, cap_txt):
    """Genera HTML inicial (SSR) de las filas del ranking para inyectar en <div id="grid">."""
    if not entradas_liga:
        return '<p class="mu">No hay datos cargados para esta liga todavía.</p>'

    filas = []
    for idx, p in enumerate(entradas_liga, 1):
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
            leg_txt = "*" if m.get("x") else ""
            return f'<span class="pill"><i style="background:{color}"></i>{mn_txt}{leg_txt}</span>'

        g_raw = rapido.get("g")
        g = g_raw if isinstance(g_raw, (int, float)) and g_raw != 0 else 1
        u_raw = rapido.get("u")
        u = int(u_raw) if isinstance(u_raw, (int, float)) and int(u_raw) > 0 else 1
        score_val = sc.get("general")
        score_txt = h(str(score_val)) if score_val is not None else "–"

        items_cargados = []
        for m in cargados:
            e_raw = m.get("e")
            e_val = e_raw if isinstance(e_raw, (int, float)) else 0
            c_hits = max(1, int((e_val + g - 1) // g)) if e_val > 0 else 0
            turnos_tot = c_hits * u
            segs_txt = f"{turnos_tot * 0.5:g}".replace(".", ",")
            danio_html = f"{h(str(m.get('p')))} de daño, " if m.get("p") is not None else ""
            m_nom = h(str(m.get("n") or ""))
            m_tipo = h(TIPOS_ES.get(m.get("t") or "", m.get("t") or ""))
            items_cargados.append(
                f"<li><strong>{m_nom}</strong> ({m_tipo}), {danio_html}{h(str(e_val))} de energía: "
                f"{c_hits} rápidos · {turnos_tot} turnos ({segs_txt} s)</li>"
            )

        nivel_txt = h(str(nivel)) if nivel is not None else "–"
        coste_txt = "sin dato" if coste is None else f"{int(coste):,}".replace(",", ".") + " de polvo estelar"
        turnos_lbl = "turno" if u == 1 else "turnos"
        rapido_nom = h(str(rapido.get("n") or ""))
        rapido_g = h(str(rapido.get("g") if rapido.get("g") is not None else 0))

        detalle_html = (
            f'<details class="dt"><summary>Recuentos y coste</summary>'
            f'<p class="mu">{rapido_nom}: +{rapido_g} de energía, {u} {turnos_lbl}.</p>'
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


def _escribir_pagina_copa(
    plantilla_html,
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
):
    """Genera dist/copa-<slug>/index.html preconfigurada para esa copa y con su ranking SSR."""
    carpeta_copa = dist_dir / f"copa-{slug_copa}"
    carpeta_copa.mkdir(parents=True, exist_ok=True)

    page_title = f"{titulo_formato} — Ranking PvP · VivreGO"
    canonical_url = f"copa-{slug_copa}/"
    ssr_html = _render_ssr_grid(entradas_liga, clave_liga, cap_txt)

    html_copa = (
        plantilla_html
        .replace("__TS__", h(ts))
        .replace("__LIC__", h(licencia))
        .replace("__DATA_BASE__", "../")
        .replace("__INIT_VIEW__", f"ranking-{clave_liga}")
        .replace("__PAGE_TITLE__", h(page_title))
        .replace("__PAGE_DESC__", h(desc_formato))
        .replace("__CANONICAL_URL__", h(canonical_url))
        .replace("__RANKING_LIMIT__", str(ranking_limit))
        .replace("__SSR_GRID__", ssr_html)
    )
    (carpeta_copa / "index.html").write_text(html_copa, encoding="utf-8")


def _main(cfg_path=CFG, src_dir=SRC, dist_dir=DIST):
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
            top_n=TOP,
            obligatorio=True,
        )
        ligas_construidas[liga_key] = lista
        (data_dir / f"liga_{liga_key}.json").write_text(
            json.dumps(lista, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    # 2. Resolver copas activas y descubrir todas las carpetas de copas en datos_pvpoke/rankings/.
    res_copas = _MOD_FORMATS_PHP.leer_y_resolver_copas_activas(cfg, src_dir, root_dir=ROOT)
    for adv in res_copas.get("advertencias_cli") or []:
        print(f"Aviso: {adv}")
    if res_copas.get("error_fatal"):
        raise RuntimeError(res_copas["error_fatal"])

    copas_activas_norm = {_normalizar_slug_copa(c) for c in (res_copas.get("copas") or []) if c}

    rankings_root = Path(src_dir) / "rankings"
    copas_en_disco = {}  # slug_limpio -> (carpeta_path, pc_elegido, ruta_ranking, ruta_top_roles)
    if rankings_root.is_dir():
        for carpeta in sorted(rankings_root.iterdir()):
            if not carpeta.is_dir() or carpeta.name == "all":
                continue
            slug_limpio = _normalizar_slug_copa(carpeta.name)
            if not slug_limpio or slug_limpio in LIGAS_PRINCIPALES:
                continue

            # Buscar archivo rankings-<pc>.json en overall/ según PC_SOPORTADOS.
            elegido = None
            for pc in PC_SOPORTADOS:
                cand_rk = carpeta / "overall" / f"rankings-{pc}.json"
                if cand_rk.is_file():
                    cand_tr = carpeta / "top-roles" / f"top-roles-{pc}.json"
                    elegido = (pc, cand_rk, cand_tr if cand_tr.is_file() else None)
                    break

            if elegido:
                copas_en_disco[slug_limpio] = (carpeta, elegido[0], elegido[1], elegido[2])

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

    for slug_limpio, (_, pc_copa, ruta_rk_copa, ruta_tr_copa) in sorted(copas_en_disco.items()):
        es_activa = slug_limpio in copas_activas_norm
        lista_copa = construir_liga(
            ruta_rk_copa,
            ruta_tr_copa,
            pokemon_idx,
            moves_idx,
            inelegibles_por_pc.get(pc_copa, set()),
            top_n=TOP,
            obligatorio=False,
        )
        ligas_construidas[slug_limpio] = lista_copa
        ligas_validas_por_slug[slug_limpio] = slug_limpio

        (data_dir / f"liga_{slug_limpio}.json").write_text(
            json.dumps(lista_copa, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        titulo_copa = formatear_titulo_formato(slug_limpio)
        short_copa, desc_copa = construir_textos_formato(slug_limpio, titulo_copa, es_copa=True, activa=es_activa)
        cap_txt = f"para {pc_copa} PC con su mejor IV" if pc_copa < 10000 else "sin límite de PC"

        extra_leagues_meta[slug_limpio] = {
            "label": titulo_copa,
            "short": short_copa,
            "capTxt": cap_txt,
            "desc": desc_copa,
            "isCup": True,
            "active": es_activa,
            "file": f"data/liga_{slug_limpio}.json",
            "url": f"copa-{slug_limpio}/",
        }

    # Limpiar carpetas estáticas de copas que ya no existan en rankings/.
    _limpiar_copas_huerfanas(out_dist, set(copas_en_disco.keys()))

    # 3. Construir y guardar dex.json, eventos.json y meta_teams.json.
    dex = construir_dex(gamemaster)
    (data_dir / "dex.json").write_text(
        json.dumps(dex, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    ruta_eventos = Path(cfg_path).resolve().parent / "eventos.json"
    eventos = leer_json(ruta_eventos, reportar_error=True) if ruta_eventos.exists() else []
    if not isinstance(eventos, list):
        eventos = []
    (data_dir / "eventos.json").write_text(
        json.dumps(eventos, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    meta_teams = construir_meta_teams(src_dir, ligas_validas_por_slug)
    (data_dir / "meta_teams.json").write_text(
        json.dumps(meta_teams, ensure_ascii=False, separators=(",", ":")),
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
    _validar_marcadores_plantilla(plantilla_base, ruta_plantilla)

    plantilla_con_json = _inyectar_json_en_marcador(plantilla_base, "/*__LEAGUE_META__*/", extra_leagues_meta)
    plantilla_con_json = _inyectar_json_en_marcador(
        plantilla_con_json,
        "/*__TYPE_MAPS__*/",
        {"es": TIPOS_ES, "color": TIPOS_COLOR},
    )

    ruta_lic = ROOT / "LICENSE.txt"
    licencia = ruta_lic.read_text(encoding="utf-8").strip() if ruta_lic.exists() else "Licencia MIT."

    tz_local = datetime.now().astimezone().tzinfo or ZoneInfo("UTC")
    ts = datetime.now(tz_local).strftime("%d/%m/%Y %H:%M")

    # Página principal (dist/index.html).
    super_cap_txt = "para 1500 PC con su mejor IV"
    index_html = (
        plantilla_con_json
        .replace("__TS__", h(ts))
        .replace("__LIC__", h(licencia))
        .replace("__DATA_BASE__", "")
        .replace("__INIT_VIEW__", "inicio")
        .replace("__PAGE_TITLE__", "VivreGO — Eventos, IV y Rankings PvP de Pokémon GO")
        .replace("__PAGE_DESC__", "Herramientas en español para Pokémon GO: calendario de eventos, calculadora de rango IV PvP, analizador de equipo, calculadora de tipos y rankings.")
        .replace("__CANONICAL_URL__", "./")
        .replace("__RANKING_LIMIT__", str(ranking_limit))
        .replace("__SSR_GRID__", _render_ssr_grid(ligas_construidas.get("super", []), "super", super_cap_txt))
    )
    (out_dist / "index.html").write_text(index_html, encoding="utf-8")

    # Páginas estáticas por copa (dist/copa-<slug>/index.html).
    for slug_limpio, meta in extra_leagues_meta.items():
        _escribir_pagina_copa(
            plantilla_con_json,
            out_dist,
            slug_limpio,
            slug_limpio,
            meta["label"],
            meta["desc"],
            ts,
            licencia,
            ranking_limit,
            ligas_construidas.get(slug_limpio, []),
            meta["capTxt"],
        )

    print(
        f"Build completado en {out_dist}: "
        f"{len(ligas_construidas)} formatos ({len(extra_leagues_meta)} copas), "
        f"{len(dex)} especies en dex.json, {len(eventos)} eventos."
    )


def main():
    _main(CFG, SRC, DIST)


if __name__ == "__main__":
    main()
