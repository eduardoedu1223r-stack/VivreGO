"""Esquemas y reglas de validación compartidas entre validar.py y build_data.py."""
import json
from pathlib import Path

PC_SOPORTADOS = (500, 1500, 2500, 10000)
PC_LIGAS_PRINCIPALES = (1500, 2500, 10000)

LIGAS_PRINCIPALES = {
    "super":  {"pc": 1500,  "nombre": "Liga Super",  "desc": "Meta abierto hasta 1500 PC"},
    "ultra":  {"pc": 2500,  "nombre": "Liga Ultra",  "desc": "Meta abierto hasta 2500 PC"},
    "master": {"pc": 10000, "nombre": "Liga Master", "desc": "Sin límite de PC"},
}

ROLES_PVPOKE = (
    ("overall",     "General"),
    ("leads",       "Leads (Apertura)"),
    ("closers",     "Closers (Cierre)"),
    ("switches",    "Cambios Seguros"),
    ("chargers",    "Chargers"),
    ("attackers",   "Atacantes"),
    ("consistency", "Consistencia"),
)

MIN_POKEMON_GM = 500
MIN_MOVES_GM = 200
MIN_POKEMON_LIGA = 50


def leer_json_validado(ruta, tipo_esperado=None):
    """
    Lee un JSON y verifica su tipo raíz.
    Devuelve (datos, mensaje_error). Si mensaje_error es None, datos es válido.
    """
    p = Path(ruta)
    if not p.exists():
        return None, f"no existe ({p})"
    try:
        datos = json.loads(p.read_text(encoding="utf-8"))
    except ValueError as exc:
        return None, f"JSON mal formado ({exc})"
    except OSError as exc:
        return None, f"error de lectura ({exc})"

    if tipo_esperado is not None and not isinstance(datos, tipo_esperado):
        return None, f"estructura inválida (se esperaba {tipo_esperado.__name__}, se recibió {type(datos).__name__})"
    return datos, None


def validar_item_pokemon(p):
    if not isinstance(p, dict):
        return False
    if not all(k in p for k in ("speciesId", "speciesName", "dex", "types", "baseStats")):
        return False
    stats = p.get("baseStats")
    return isinstance(stats, dict) and all(s in stats for s in ("atk", "def", "hp"))


def validar_item_movimiento(m):
    return isinstance(m, dict) and all(
        k in m for k in ("moveId", "name", "type", "power", "energy", "energyGain")
    )


def validar_item_ranking(r):
    if not isinstance(r, dict):
        return False
    if not isinstance(r.get("speciesId"), str) or not r["speciesId"].strip():
        return False
    score = r.get("score")
    return isinstance(score, (int, float)) and not isinstance(score, bool) and score > 0


def validar_estructura_gamemaster(gm):
    """Valida gamemaster.json (dict con 'pokemon' y 'moves'). Devuelve lista de errores."""
    errores = []
    if not isinstance(gm, dict):
        return ["gamemaster.json: se esperaba un objeto JSON con claves 'pokemon' y 'moves'."]

    pks = gm.get("pokemon")
    if not isinstance(pks, list) or len(pks) < MIN_POKEMON_GM:
        n = len(pks) if isinstance(pks, list) else 0
        errores.append(f"gamemaster.json: «pokemon» ausente o corto ({n} entradas; mínimo {MIN_POKEMON_GM}).")
    else:
        invalidos = sum(1 for p in pks if not validar_item_pokemon(p))
        if invalidos > len(pks) * 0.05:
            errores.append(f"gamemaster.json: {invalidos}/{len(pks)} Pokémon tienen esquema inválido.")

    mvs = gm.get("moves")
    if not isinstance(mvs, list) or len(mvs) < MIN_MOVES_GM:
        n = len(mvs) if isinstance(mvs, list) else 0
        errores.append(f"gamemaster.json: «moves» ausente o corto ({n} entradas; mínimo {MIN_MOVES_GM}).")
    else:
        invalidos = sum(1 for m in mvs if not validar_item_movimiento(m))
        if invalidos > len(mvs) * 0.05:
            errores.append(f"gamemaster.json: {invalidos}/{len(mvs)} movimientos tienen esquema inválido.")

    return errores


def validar_estructura_ranking(lista_rk, min_entradas=1):
    """
    Valida una lista de ranking de PvPoke.
    Devuelve (entradas_validas, entradas_descartadas, mensaje_error_fatal).
    """
    if not isinstance(lista_rk, list):
        return [], 0, "no es una lista JSON"
    validas = [r for r in lista_rk if validar_item_ranking(r)]
    descartadas = len(lista_rk) - len(validas)
    if len(validas) < min_entradas:
        return validas, descartadas, f"solo {len(validas)} entradas válidas (mínimo {min_entradas})"
    return validas, descartadas, None