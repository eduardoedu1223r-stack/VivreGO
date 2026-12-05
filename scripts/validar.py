"""Validaciones previas al build. Sale con código 1 y mensajes claros si algo falla.

Uso:
    python scripts/validar.py fuentes            # config/config.json, config/eventos.json, LICENSE.txt, scripts/template.html, scripts/build_data.py
    python scripts/validar.py pvpoke <src/data>  # datos descargados, ANTES de copiarlos a datos_pvpoke/
    python scripts/validar.py proyecto           # fuentes + datos ya copiados en datos_pvpoke/, antes de build_data.py

Por qué valida tanto: build_data.py ignora en silencio los rankings ilegibles
(construir_liga hace `except Exception: continue`), así que un archivo truncado
publicaría datos incompletos sin ningún error.
"""
import importlib.util
import json
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent      # raíz del repositorio
CONFIG_DIR = ROOT / "config"
SCRIPTS_DIR = ROOT / "scripts"
PVPOKE_DIR = ROOT / "datos_pvpoke"

# Deben coincidir con build_data.py (LIMITES_PC_SOPORTADOS y ligas principales)
PC_SOPORTADOS = (500, 1500, 2500, 10000)
LIGAS_PRINCIPALES = {"super", "ultra", "master"}
PC_LIGAS_PRINCIPALES = (1500, 2500, 10000)
MIN_POKEMON_LIGA = 50


def _cargar_modulo_formats_php():
    """Carga `scripts/formats_php.py` con soporte para ejecución directa o aislada."""
    if str(SCRIPTS_DIR) not in sys.path:
        sys.path.insert(0, str(SCRIPTS_DIR))
    try:
        import formats_php as mod  # type: ignore
        return mod
    except ImportError:
        mod_path = SCRIPTS_DIR / "formats_php.py"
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
_parsear_formats_php = parsear_formats_php

errores, avisos = [], []


def cargar_json(ruta, etiqueta):
    try:
        return json.loads(Path(ruta).read_text(encoding="utf-8"))
    except FileNotFoundError:
        errores.append(f"{etiqueta}: no existe ({ruta}).")
    except ValueError as exc:
        errores.append(f"{etiqueta}: JSON mal formado ({exc}).")
    except OSError as exc:
        errores.append(f"{etiqueta}: error de lectura ({exc}).")
    return None


def len_lista(ruta):
    """Longitud de una lista JSON, o None si no existe, está corrupta o no es una lista."""
    try:
        datos = json.loads(Path(ruta).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return len(datos) if isinstance(datos, list) else None


def fecha(valor, etiqueta):
    try:
        return datetime.fromisoformat(valor.strip())
    except (ValueError, AttributeError):
        errores.append(f"{etiqueta}: fecha no válida {valor!r} (usa AAAA-MM-DD o AAAA-MM-DDTHH:MM).")
        return None


def validar_config():
    cfg = cargar_json(CONFIG_DIR / "config.json", "config/config.json")
    if cfg is None:
        return
    if not isinstance(cfg, dict):
        errores.append("config/config.json: debe ser un objeto JSON { ... }.")
        return

    modo = str(cfg.get("modo") or "manual").strip().lower()
    if modo not in ("auto", "manual"):
        errores.append(f'config/config.json: "modo" debe ser "auto" o "manual" (recibido: {modo!r}).')
        return

    if "ignorar_copas" in cfg:
        ignorar = cfg["ignorar_copas"]
        if not isinstance(ignorar, list) or not all(isinstance(c, str) for c in ignorar):
            errores.append('config/config.json: "ignorar_copas" debe ser una lista de textos.')

    if modo == "manual":
        copas = cfg.get("copas_activas")
        if not isinstance(copas, list) or not copas or not all(isinstance(c, str) and c.strip() for c in copas):
            errores.append('config/config.json: "copas_activas" debe ser una lista no vacía de textos cuando modo="manual".')
    elif "copas_activas" in cfg and cfg["copas_activas"] is not None:
        copas = cfg["copas_activas"]
        if not isinstance(copas, list) or not all(isinstance(c, str) for c in copas):
            errores.append('config/config.json: "copas_activas" debe ser una lista de textos.')


def validar_eventos():
    ruta = CONFIG_DIR / "eventos.json"
    if not ruta.exists():
        avisos.append("config/eventos.json no existe: el calendario saldrá vacío.")
        return
    eventos = cargar_json(ruta, "config/eventos.json")
    if eventos is None:
        return
    if not isinstance(eventos, list):
        errores.append("config/eventos.json: debe ser una lista [ ... ].")
        return
    for i, ev in enumerate(eventos, 1):
        et = f"config/eventos.json, evento #{i}"
        if not isinstance(ev, dict):
            errores.append(f"{et}: debe ser un objeto {{ ... }}.")
            continue
        for campo in ("titulo", "inicio", "fin"):
            if not (isinstance(ev.get(campo), str) and ev[campo].strip()):
                errores.append(f"{et} ({ev.get('titulo', '?')}): falta o está vacío «{campo}».")
        ini, fin = fecha(ev.get("inicio"), et), fecha(ev.get("fin"), et)
        if ini and fin:
            if (ini.tzinfo is None) != (fin.tzinfo is None):
                errores.append(f"{et}: inicio y fin mezclan fecha con y sin zona horaria.")
            elif fin < ini:
                errores.append(f"{et} ({ev.get('titulo')}): «fin» es anterior a «inicio».")
        if "bonos" in ev and not (isinstance(ev["bonos"], list) and all(isinstance(b, str) for b in ev["bonos"])):
            errores.append(f"{et}: «bonos» debe ser una lista de textos.")


def _resolver_copas_activas(base, cfg):
    """Determina la lista de copas activas según config.json y formats.php en base."""
    modo = str(cfg.get("modo") or "manual").strip().lower()
    ignorar_raw = cfg.get("ignorar_copas", [])
    ignorar = {_normalizar_slug_copa(x) for x in ignorar_raw if _normalizar_slug_copa(x)}

    if modo == "auto":
        ruta_formats = next(
            (p for p in (base / "formats.php", base / "gamemaster" / "formats.php") if p.exists()),
            None,
        )
        if ruta_formats is None:
            errores.append(f'config/config.json tiene modo="auto" pero no existe formats.php en {base}.')
            return []
        try:
            contenido_php = ruta_formats.read_text(encoding="utf-8")
        except OSError as exc:
            errores.append(f"{ruta_formats.name}: no se pudo leer ({exc}).")
            return []

        formatos = parsear_formats_php(contenido_php)
        if not formatos:
            errores.append(f"{ruta_formats.name}: no se encontraron entradas válidas en $formats.")
            return []
        if len(formatos) < MIN_FORMATOS_PHP:
            errores.append(
                f"{ruta_formats.name}: solo se parsearon {len(formatos)} entrada(s) en $formats "
                f"(mínimo esperado: {MIN_FORMATOS_PHP}; ¿la estructura de formats.php cambió o está truncada?)."
            )
            return []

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

    copas_raw = cfg.get("copas_activas")
    if not isinstance(copas_raw, list):
        return []
    resultado = []
    for c in copas_raw:
        if not isinstance(c, str):
            continue
        limpia = c.strip()
        if limpia and _normalizar_slug_copa(limpia) not in ignorar:
            resultado.append(limpia)
    return resultado


def validar_copas(base):
    """Cada copa activa (manual o detectada por formats.php) debe existir en rankings/,
    con datos legibles, tal como la reconoce build_data.py."""
    try:
        cfg = json.loads((CONFIG_DIR / "config.json").read_text(encoding="utf-8"))
        if not isinstance(cfg, dict):
            return
    except (OSError, ValueError, TypeError):
        return  # el modo 'fuentes' ya informa de un config.json roto

    copas = _resolver_copas_activas(base, cfg)
    raiz = base / "rankings"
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
    for copa in copas:
        slug = _normalizar_slug_copa(copa)
        if slug in LIGAS_PRINCIPALES:
            errores.append(f'config/config.json: "{copa}" es una liga principal (siempre activa); quítala de copas_activas.')
            continue
        candidatos = list(carpetas.get(slug, {}).values())
        if not candidatos:
            m = re.fullmatch(r"(.+)_(\d+)", slug)
            if m:
                ruta = carpetas.get(m.group(1), {}).get(int(m.group(2)))
                candidatos = [ruta] if ruta else []
        if not candidatos:
            errores.append(
                f'Copa activa "{copa}" no existe en rankings/ con un PC soportado '
                f"{PC_SOPORTADOS} (¿typo, falta en ignorar_copas o PvPoke la retiró?). Disponibles: {disponibles}."
            )
        elif not any((len_lista(c) or 0) > 0 for c in candidatos):
            errores.append(f'Copa activa "{copa}" existe en rankings/ pero su ranking está vacío o ilegible.')


def validar_datos(base, ruta_gm):
    base = Path(base)
    gm = cargar_json(ruta_gm, "gamemaster.json")
    if isinstance(gm, dict):
        for clave in ("pokemon", "moves"):
            val = gm.get(clave)
            if not isinstance(val, list) or len(val) < 100:
                errores.append(f'gamemaster.json: «{clave}» ausente o sospechosamente corto (¿descarga truncada?).')
            elif not any(isinstance(x, dict) for x in val):
                errores.append(f'gamemaster.json: «{clave}» no contiene objetos válidos.')
    elif gm is not None:
        errores.append("gamemaster.json: se esperaba un objeto JSON.")

    raiz = base / "rankings"
    if not raiz.is_dir():
        errores.append(f"{raiz}: no existe.")
        return

    for pc in PC_LIGAS_PRINCIPALES:
        ruta = raiz / "all" / "overall" / f"rankings-{pc}.json"
        if not ruta.exists():
            errores.append(f"rankings/all/overall/rankings-{pc}.json: no existe.")
            continue
        n = len_lista(ruta)
        if n is None:
            errores.append(f"rankings/all/overall/rankings-{pc}.json: ilegible o no es una lista.")
        elif n < MIN_POKEMON_LIGA:
            errores.append(f"rankings/all/overall/rankings-{pc}.json: solo {n} entradas (¿descarga truncada?).")

    archivos = sorted(raiz.glob("*/*/rankings-*.json"))
    if len(archivos) < 3:
        errores.append(f"rankings/: solo {len(archivos)} archivos de ranking; se esperaban muchos más.")
    ilegibles = [f for f in archivos if len_lista(f) is None]
    if ilegibles:
        ejemplos = ", ".join(str(f.relative_to(base)) for f in ilegibles[:8])
        resto = f" (y {len(ilegibles) - 8} más)" if len(ilegibles) > 8 else ""
        errores.append(
            f"rankings/: {len(ilegibles)} archivo(s) ilegible(s) o que no son lista "
            f"(¿descarga truncada?): {ejemplos}{resto}."
        )

    validar_copas(base)

    if not (base / "training").is_dir() or not any((base / "training").rglob("*.json")):
        avisos.append("training/ ausente o vacío: el analizador de meta usará lo que haya (es opcional).")


def validar_fuentes():
    validar_config()
    validar_eventos()
    for ruta_req in (ROOT / "LICENSE.txt", SCRIPTS_DIR / "template.html", SCRIPTS_DIR / "build_data.py"):
        if not ruta_req.exists():
            errores.append(f"Falta {ruta_req.relative_to(ROOT).as_posix()}.")


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "fuentes"
    if modo == "fuentes":
        validar_fuentes()
    elif modo == "pvpoke":
        if len(sys.argv) < 3 or not sys.argv[2].strip():
            errores.append("Modo 'pvpoke' requiere la ruta de datos: python scripts/validar.py pvpoke <ruta>")
        else:
            origen = Path(sys.argv[2])
            validar_datos(origen, origen / "gamemaster.json")
    elif modo == "proyecto":
        validar_fuentes()
        validar_datos(PVPOKE_DIR, PVPOKE_DIR / "gamemaster.json")
    else:
        errores.append(f"Modo desconocido: {modo}")

    for a in avisos:
        print(f"::warning::{a}")
    for e in errores:
        print(f"::error::{e}")
    if errores:
        print(f"\nValidación FALLIDA ({len(errores)} error/es). No se publica nada.")
        sys.exit(1)
    print(f"Validación '{modo}' correcta.")


if __name__ == "__main__":
    main()