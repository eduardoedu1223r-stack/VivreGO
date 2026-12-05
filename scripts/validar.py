"""Validaciones previas al build para VivreGO.

Uso:
    python validar.py fuentes
    python validar.py pvpoke [ruta_datos]
    python validar.py proyecto
"""
from datetime import datetime
import json
from pathlib import Path
import re
import sys

SCRIPTS_DIR = Path(__file__).resolve().parent
ROOT = SCRIPTS_DIR.parent
DEFAULT_DATA_DIR = ROOT / "src" / "data"

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from formats_php import (  # noqa: E402
    FormatsPhpError,
    _normalizar_slug_copa,
    cargar_copas_desde_php,
)

LIGAS_PRINCIPALES = {
    "great": 1500,
    "ultra": 2500,
    "master": 10000,
}
MIN_POKEMON_LIGA = 20

errores, avisos = [], []


def leer_json_seguro(ruta, tipo_esperado):
    if not ruta.exists():
        return None, f"no existe ({ruta.name})"
    try:
        data = json.loads(ruta.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        return None, f"JSON inválido en línea {exc.lineno}: {exc.msg}"
    except OSError as exc:
        return None, f"error de lectura: {exc}"
    if not isinstance(data, tipo_esperado):
        return None, f"se esperaba {tipo_esperado.__name__}, se obtuvo {type(data).__name__}"
    return data, None


def _fecha_valida(valor, etiqueta):
    if not isinstance(valor, str) or not valor.strip():
        errores.append(f"{etiqueta}: fecha vacía o no textual.")
        return None
    try:
        return datetime.fromisoformat(valor.strip())
    except ValueError:
        errores.append(f"{etiqueta}: fecha no válida {valor!r} (usa AAAA-MM-DD o ISO-8601).")
        return None


def _ruta_config():
    for cand in (SCRIPTS_DIR / "config.json", ROOT / "config" / "config.json"):
        if cand.exists():
            return cand
    return None


def _ruta_eventos():
    for cand in (SCRIPTS_DIR / "eventos.json", ROOT / "config" / "eventos.json"):
        if cand.exists():
            return cand
    return None


def validar_config():
    ruta = _ruta_config()
    if ruta is None:
        avisos.append("config.json no encontrado: se usará modo_copas='auto' por defecto.")
        return

    cfg, err = leer_json_seguro(ruta, dict)
    if err:
        errores.append(f"{ruta.name}: {err}.")
        return

    modo = str(cfg.get("modo_copas") or cfg.get("modo") or "auto").strip().lower()
    if modo not in ("auto", "manual"):
        errores.append(f'{ruta.name}: modo inválido {modo!r} (usa "auto" o "manual").')
        return

    ignoradas = cfg.get("copas_ignoradas") if "copas_ignoradas" in cfg else cfg.get("ignorar_copas")
    if ignoradas is not None and (not isinstance(ignoradas, list) or not all(isinstance(x, str) for x in ignoradas)):
        errores.append(f"{ruta.name}: lista de copas ignoradas inválida.")

    copas = cfg.get("copas_activas")
    if modo == "manual":
        if not isinstance(copas, list) or len(copas) == 0:
            errores.append(f'{ruta.name}: "copas_activas" debe ser una lista no vacía cuando el modo es "manual".')
    elif copas is not None and not isinstance(copas, list):
        errores.append(f'{ruta.name}: "copas_activas" debe ser una lista.')


def validar_eventos():
    ruta = _ruta_eventos()
    if ruta is None:
        errores.append("eventos.json no encontrado.")
        return

    eventos, err = leer_json_seguro(ruta, list)
    if err:
        errores.append(f"{ruta.name}: {err}.")
        return
    if len(eventos) == 0:
        errores.append(f"{ruta.name}: está vacío (0 eventos).")
        return

    for idx, ev in enumerate(eventos, 1):
        et = f"{ruta.name} evento #{idx}"
        if not isinstance(ev, dict):
            errores.append(f"{et}: debe ser un objeto JSON.")
            continue
        for campo in ("titulo", "inicio", "fin", "tipo"):
            if not (isinstance(ev.get(campo), str) and ev[campo].strip()):
                errores.append(f"{et}: falta o está vacío «{campo}».")
        ini = _fecha_valida(ev.get("inicio"), et)
        fin = _fecha_valida(ev.get("fin"), et)
        if ini and fin:
            if (ini.tzinfo is None) != (fin.tzinfo is None):
                errores.append(f"{et}: «inicio» y «fin» mezclan zona horaria y sin zona horaria.")
            elif fin < ini:
                errores.append(f"{et} ({ev.get('titulo')}): «fin» es anterior a «inicio».")


def validar_datos(base_data):
    base = Path(base_data)
    gm_dir = base / "gamemaster"
    rk_dir = base / "rankings"

    if not gm_dir.is_dir():
        errores.append(f"Falta directorio {gm_dir.relative_to(ROOT)}.")
        return

    pk_data, err_pk = leer_json_seguro(gm_dir / "pokemon.json", list)
    if err_pk:
        errores.append(f"gamemaster/pokemon.json: {err_pk}.")
    else:
        pk_ok = [
            p for p in pk_data
            if isinstance(p, dict)
            and all(k in p for k in ("speciesId", "speciesName", "dex", "types", "baseStats"))
            and isinstance(p.get("baseStats"), dict)
            and all(s in p["baseStats"] for s in ("atk", "def", "hp"))
        ]
        if len(pk_ok) < 500:
            errores.append(f"gamemaster/pokemon.json: solo {len(pk_ok)} Pokémon válidos (mínimo 500).")
        elif len(pk_ok) < len(pk_data):
            avisos.append(f"gamemaster/pokemon.json: {len(pk_data) - len(pk_ok)} registro(s) descartados por esquema.")

    mv_data, err_mv = leer_json_seguro(gm_dir / "moves.json", list)
    if err_mv:
        errores.append(f"gamemaster/moves.json: {err_mv}.")
    else:
        mv_ok = [
            m for m in mv_data
            if isinstance(m, dict)
            and all(k in m for k in ("moveId", "name", "type", "power", "energy", "energyGain"))
        ]
        if len(mv_ok) < 200:
            errores.append(f"gamemaster/moves.json: solo {len(mv_ok)} movimientos válidos (mínimo 200).")

    php_path = gm_dir / "formats.php"
    if not php_path.exists():
        errores.append("gamemaster/formats.php: no encontrado.")
        return

    try:
        copas_php = cargar_copas_desde_php(php_path)
    except FormatsPhpError as exc:
        errores.append(f"gamemaster/formats.php: {exc}")
        return

    if not rk_dir.is_dir():
        errores.append(f"Falta directorio {rk_dir.relative_to(ROOT)}.")
        return

    for liga_key, cp in LIGAS_PRINCIPALES.items():
        ruta_rk = rk_dir / liga_key / "overall" / f"rankings-{cp}.json"
        raw_rk, err_rk = leer_json_seguro(ruta_rk, list)
        if err_rk:
            errores.append(f"rankings/{liga_key}/overall/rankings-{cp}.json: {err_rk}.")
            continue
        validos = [
            r for r in raw_rk
            if isinstance(r, dict)
            and "speciesId" in r
            and isinstance(r.get("score"), (int, float))
            and not isinstance(r.get("score"), bool)
            and r["score"] > 0
        ]
        if len(validos) < MIN_POKEMON_LIGA:
            errores.append(
                f"rankings/{liga_key}/overall/rankings-{cp}.json: solo {len(validos)} entradas válidas (mínimo {MIN_POKEMON_LIGA})."
            )

    cfg_ruta = _ruta_config()
    cfg = {}
    if cfg_ruta:
        cfg_leido, _ = leer_json_seguro(cfg_ruta, dict)
        if isinstance(cfg_leido, dict):
            cfg = cfg_leido

    modo = str(cfg.get("modo_copas") or cfg.get("modo") or "auto").strip().lower()
    ignoradas = {_normalizar_slug_copa(x) for x in (cfg.get("copas_ignoradas") or cfg.get("ignorar_copas") or [])}

    if modo == "auto":
        for clave, info in copas_php.items():
            slug_dir = _normalizar_slug_copa(info.get("slug", clave))
            if clave in ignoradas or slug_dir in ignoradas:
                continue
            cp = info.get("cp", 1500)
            esperado = rk_dir / slug_dir / "overall" / f"rankings-{cp}.json"
            if not esperado.exists():
                avisos.append(f"Copa '{clave}' en formats.php sin ranking en {esperado.relative_to(ROOT)}.")


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "fuentes"
    if modo == "fuentes":
        validar_config()
        validar_eventos()
        for req in (SCRIPTS_DIR / "template.html", SCRIPTS_DIR / "build_data.py", SCRIPTS_DIR / "formats_php.py"):
            if not req.exists():
                errores.append(f"Falta {req.name} en {SCRIPTS_DIR}.")
    elif modo == "pvpoke":
        origen = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_DATA_DIR
        validar_datos(origen)
    elif modo == "proyecto":
        validar_config()
        validar_eventos()
        validar_datos(DEFAULT_DATA_DIR)
    else:
        errores.append(f"Modo desconocido: {modo!r}. Usa 'fuentes', 'pvpoke' o 'proyecto'.")

    for a in avisos:
        print(f"::warning::{a}")
    for e in errores:
        print(f"::error::{e}")

    if errores:
        print(f"\nValidación FALLIDA ({len(errores)} error/es).")
        sys.exit(1)
    print(f"Validación '{modo}' correcta.")


if __name__ == "__main__":
    main()