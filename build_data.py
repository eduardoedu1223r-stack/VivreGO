"""Genera los archivos JSON en data/, index.html y ataques_sin_traducir.txt a partir de PvPoke.

Uso (en la carpeta raíz VibreGO con gamemaster.json, LICENSE.txt, template.html, eventos.json opcional y las subcarpetas rankings/ y training/):
    py build_data.py

Nota importante sobre ejecución local:
    Debido a que index.html carga los datos mediante fetch() desde data/*.json,
    debes abrirlo a través de un servidor HTTP local (por ejemplo: `py -m http.server`)
    y no directamente con el protocolo `file://` (doble clic sobre el archivo), ya que
    los navegadores bloquean las peticiones fetch() locales por seguridad (CORS).

Estructura esperada dentro de VibreGO/rankings:
    - rankings/all/<rol>/rankings-1500.json   (Liga Super)
    - rankings/all/<rol>/rankings-2500.json   (Liga Ultra, opcional)
    - rankings/all/<rol>/rankings-10000.json  (Liga Master, opcional)
    - rankings/<copa>/<rol>/rankings-<pc>.json (Copas temáticas detectadas automáticamente)

Estructura opcional dentro de VibreGO/training:
    - training/analysis/<formato>/<pc>.json   (Análisis de equipos del meta)
    - training/teams/<formato>/<pc>.json      (Equipos de entrenamiento por liga/copa)

Archivos generados en VibreGO/data:
    - data/dex.json
    - data/eventos.json
    - data/meta_teams.json
    - data/liga_<id>.json (uno por cada liga o copa activa)

Datos de PvPoke (MIT, Copyright (c) 2019 pvpoke). Conserva el aviso de licencia.
"""
from datetime import datetime
import json
import math
import re
import struct
import sys
from pathlib import Path

# Asegurar salida UTF-8 en consolas de Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
RANKINGS_DIR = BASE_DIR / "rankings"
TRAINING_DIR = BASE_DIR / "training"
GAMEMASTER = BASE_DIR / "gamemaster.json"
RANKING_SUPER = RANKINGS_DIR / "all" / "overall" / "rankings-1500.json"
EVENTOS_JSON = BASE_DIR / "eventos.json"
TEMPLATE_HTML = (
    BASE_DIR / "template.html"
    if (BASE_DIR / "template.html").exists()
    else (
        BASE_DIR / "template_7.html"
        if (BASE_DIR / "template_7.html").exists()
        else BASE_DIR / "template_6.html"
    )
)
OUTPUT_HTML = BASE_DIR / "index.html"
TOP = 200
MAX_META_TEAMS = 6

# Diccionario de traducción al español para carpetas de copas temáticas en rankings/
NOMBRES_COPAS = {
    "mega": "Liga Super: Edición Mega",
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
    "PLAY_ROUGH": "Juego Duro",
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
    "FEINT_ATTACK": "Finta",
    "FIRE_FANG": "Colmillo Ígneo",
    "FIRE_PUNCH": "Puño Fuego",
    "FIRE_SPIN": "Giro Fuego",
    "FLAME_CHARGE": "Nitrocarga",
    "FLAME_WHEEL": "Rueda Fuego",
    "FLYING_PRESS": "Plancha Voladora",
    "FOCUS_BLAST": "Onda Certera",
    "FORCE_PALM": "Palmeo",
    "FREEZE_SHOCK": "Rayo Gélido",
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
    "HIDDEN_POWER_ICE": "Poder Oculto (Hielo)",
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
    "LICK": "Lengüetazo",
    "LIQUIDATION": "Hidroariete",
    "LOCK_ON": "Fijar Blanco",
    "LUNGE": "Plancha",
    "LUSTER_PURGE": "Resplandor",
    "MAGICAL_LEAF": "Hoja Mágica",
    "MAGMA_STORM": "Lluvia Ígnea",
    "MAGNET_BOMB": "Bomba Imán",
    "MEGAHORN": "Megacuerno",
    "METEOR_BEAM": "Rayo Meteórico",
    "METEOR_MASH": "Puño Meteoro",
    "MIND_BLOWN": "Cabeza Sorpresa",
    "MIST_BALL": "Bola Neblina",
    "MOONBLAST_PLUS": "Fuerza Lunar+",
    "MOONGEIST_BEAM": "Rayo Umbrío",
    "NATURES_MADNESS": "Furia Natural",
    "NIGHT_SHADE_PLUS": "Tinieblas+",
    "OBLIVION_WING": "Ala Mortífera",
    "OBSTRUCT": "Obstrucción",
    "ORIGIN_PULSE": "Pulso Primigenio",
    "OVERHEAT": "Sofoco",
    "PARABOLIC_CHARGE": "Carga Parábola",
    "PAYBACK": "Vendetta",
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
    "UPPER_HAND": "Palma Rauda",
    "VICE_GRIP": "Agarre",
    "VOLT_TACKLE": "Placaje Eléctrico",
    "VOLT_TACKLE_PLUS": "Placaje Eléctrico+",
    "V_CREATE": "V de Fuego",
    "WATER_SHURIKEN": "Shuriken de Agua",
    "WRAP": "Constricción",
    "ZAP_CANNON": "Electrocañón",
    "AURORA_BEAM": "Rayo Aurora",
    "BULLET_PUNCH": "Puño Bala",
    "CRABHAMMER": "Martillazo",
    "DARK_PULSE_PLUS": "Pulso Umbrío+",
    "FELL_STINGER": "Aguijón Letal",
    "FUTURE_SIGHT": "Premonición",
    "FUTURE_SIGHT_PLUS": "Premonición+",
    "GUNK_SHOT": "Lanza Mugre",
    "HIDDEN_POWER_PSYCHIC": "Poder Oculto (Psíquico)",
    "HIGH_JUMP_KICK": "Patada Salto Alta",
    "HYPER_FANG": "Hipercolmillo",
    "ICE_SHARD": "Canto Helado",
    "LIQUIDATION_PLUS": "Hidroariete+",
    "OMINOUS_WIND": "Viento Aciago",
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

for req in (GAMEMASTER, RANKING_SUPER, TEMPLATE_HTML, BASE_DIR / "LICENSE.txt"):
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
    return {
        "id": mid,
        "n": ATAQUES_ES.get(mid, m["name"]),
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
    top_especies = []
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
        with fpath.open(encoding="utf-8") as f:
            lista_rol = json.load(f)

        conteo_rol = 0
        for r in lista_rol:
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

            if conteo_rol < TOP:
                conteo_rol += 1
                if sid not in vistas:
                    vistas.add(sid)
                    top_especies.append(sid)

    salida = []
    for sid in top_especies:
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


datos_ligas = {}
meta_ligas = {}
meta_teams = {}
for cfg in LIGAS_CFG:
    res_liga = construir_liga(cfg)
    if res_liga is not None:
        datos_ligas[cfg["key"]] = res_liga
        meta_ligas[cfg["key"]] = {
            "label": cfg["label"],
            "short": cfg["label"].split(" (")[0],
            "capTxt": "para Liga Master" if cfg["level_mode"] == "master50" else f"para {cfg['pc']} PC con su mejor IV",
            "desc": f"Los mejores Pokémon y ataques recomendados en {cfg['label']}.",
            "file": f"data/liga_{cfg['key']}.json",
            "isCup": bool(cfg["is_cup"]),
        }
        especies_validas = {d["i"] for d in res_liga}
        equipos_liga = extraer_equipos_meta(cfg, especies_validas)
        if equipos_liga:
            meta_teams[cfg["key"]] = equipos_liga

# Detectar ataques usados sin traducción centralizada en ATAQUES_ES
usados = set()
for lista in datos_ligas.values():
    for d in lista:
        usados.add(d["f"]["id"])
        for m in d["m"]:
            usados.add(m["id"])

faltantes = sorted((mid, moves[mid]["name"]) for mid in usados if mid not in ATAQUES_ES)
with (BASE_DIR / "ataques_sin_traducir.txt").open("w", encoding="utf-8") as f_out:
    for mid, mname in faltantes:
        f_out.write(f'{mid}:"{mname}",\n')

dex = construir_dex(gm.get("pokemon", []))
eventos = cargar_eventos()

# Exportar datos externos a la carpeta data/
DATA_DIR.mkdir(parents=True, exist_ok=True)
guardar_json(DATA_DIR / "dex.json", dex)
guardar_json(DATA_DIR / "eventos.json", eventos)
guardar_json(DATA_DIR / "meta_teams.json", meta_teams)
for liga_id, lista_liga in datos_ligas.items():
    guardar_json(DATA_DIR / f"liga_{liga_id}.json", lista_liga)

# Generar index.html inyectando __TS__ (caché y pie de página), __LEAGUE_META__ y __LIC__
with TEMPLATE_HTML.open(encoding="utf-8") as f:
    html = f.read()

league_meta_json = json.dumps(meta_ligas, ensure_ascii=False, separators=(",", ":"))
if "/*__LEAGUE_META__*/{}" in html:
    html = html.replace("/*__LEAGUE_META__*/{}", league_meta_json)
else:
    html = html.replace("__LEAGUE_META__", league_meta_json)

ts_actualizacion = str(gm.get("timestamp") or datetime.now().strftime("%Y-%m-%d %H:%M")).replace('"', "").strip()
html = html.replace("__TS__", ts_actualizacion)

with (BASE_DIR / "LICENSE.txt").open(encoding="utf-8") as f:
    lic = f.read().replace("&", "&amp;").replace("<", "&lt;")
html = html.replace("__LIC__", lic)

with OUTPUT_HTML.open("w", encoding="utf-8") as f:
    f.write(html)

ligas_principales = [k for k, m in meta_ligas.items() if not m["isCup"]]
copas_detectadas = [k for k, m in meta_ligas.items() if m["isCup"]]
resumen_ligas = ", ".join(f"{k}: {len(v)}" for k, v in datos_ligas.items())
resumen_meta = ", ".join(f"{k}: {len(v)}" for k, v in meta_teams.items()) or "sin datos en training/"
print(f"Generados JSON en {DATA_DIR.name}/ ({resumen_ligas}; dex: {len(dex)}).")
print(f"Ligas principales ({len(ligas_principales)}): {', '.join(ligas_principales) or 'ninguna'}.")
print(f"Copas temáticas ({len(copas_detectadas)}): {', '.join(copas_detectadas) or 'ninguna'}.")
print(f"Generado {OUTPUT_HTML.name} (actualización: {ts_actualizacion}).")
print(f"Equipos del meta ({resumen_meta}).")
print(f"Eventos cargados: {len(eventos)}.")
print(f"Ataques sin traducir ({len(faltantes)}/{len(usados)}) guardados en ataques_sin_traducir.txt:")
for mid, mname in faltantes:
    print(f"  {mid}: {mname}")