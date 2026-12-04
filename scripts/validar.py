"""Validaciones previas al build. Sale con código 1 y mensajes claros si algo falla.

Uso:
    python scripts/validar.py fuentes            # config.json, eventos.json, LICENSE.txt, template.html
    python scripts/validar.py pvpoke <src/data>  # datos descargados, ANTES de copiarlos al proyecto
    python scripts/validar.py proyecto           # datos ya copiados, antes de build_data.py

Por qué valida tanto: build_data.py ignora en silencio los rankings ilegibles
(construir_liga hace `except Exception: continue`), así que un archivo truncado
publicaría datos incompletos sin ningún error.
"""
import json
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# Deben coincidir con build_data.py (LIMITES_PC_SOPORTADOS y ligas principales)
PC_SOPORTADOS = (500, 1500, 2500, 10000)
LIGAS_PRINCIPALES = {"super", "ultra", "master"}
PC_LIGAS_PRINCIPALES = (1500, 2500, 10000)
MIN_POKEMON_LIGA = 50

errores, avisos = [], []


def cargar_json(ruta, etiqueta):
    try:
        return json.loads(Path(ruta).read_text(encoding="utf-8"))
    except FileNotFoundError:
        errores.append(f"{etiqueta}: no existe ({ruta}).")
    except ValueError as exc:
        errores.append(f"{etiqueta}: JSON mal formado ({exc}).")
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
    cfg = cargar_json(ROOT / "config.json", "config.json")
    if cfg is None:
        return
    copas = cfg.get("copas_activas") if isinstance(cfg, dict) else None
    if not isinstance(copas, list) or not copas or not all(isinstance(c, str) and c.strip() for c in copas):
        errores.append('config.json: "copas_activas" debe ser una lista no vacía de textos.')


def validar_eventos():
    ruta = ROOT / "eventos.json"
    if not ruta.exists():
        avisos.append("eventos.json no existe: el calendario saldrá vacío.")
        return
    eventos = cargar_json(ruta, "eventos.json")
    if eventos is None:
        return
    if not isinstance(eventos, list):
        errores.append("eventos.json: debe ser una lista [ ... ].")
        return
    for i, ev in enumerate(eventos, 1):
        et = f"eventos.json, evento #{i}"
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


def validar_copas(base):
    """Cada copa de config.json debe existir, con datos legibles, tal como la reconoce
    build_data.py: carpeta (o clave carpeta_PC) en minúsculas, con ranking overall de un PC soportado."""
    try:
        copas = json.loads((ROOT / "config.json").read_text(encoding="utf-8"))["copas_activas"]
    except (OSError, ValueError, KeyError, TypeError):
        return  # el modo 'fuentes' ya informa de un config.json roto
    raiz = base / "rankings"
    if not raiz.is_dir():
        return
    carpetas = {}
    for d in raiz.iterdir():
        if d.is_dir() and d.name != "all":
            carpetas[d.name.lower()] = {
                pc: d / "overall" / f"rankings-{pc}.json"
                for pc in PC_SOPORTADOS
                if (d / "overall" / f"rankings-{pc}.json").exists()
            }
    disponibles = ", ".join(sorted(k for k, v in carpetas.items() if v)) or "ninguna"
    for copa in copas:
        slug = str(copa).strip().lower()
        if slug in LIGAS_PRINCIPALES:
            errores.append(f'config.json: "{copa}" es una liga principal (siempre activa); quítala de copas_activas.')
            continue
        candidatos = list(carpetas.get(slug, {}).values())
        if not candidatos:
            m = re.fullmatch(r"(.+)_(\d+)", slug)
            if m:
                ruta = carpetas.get(m.group(1), {}).get(int(m.group(2)))
                candidatos = [ruta] if ruta else []
        if not candidatos:
            errores.append(
                f'config.json: la copa "{copa}" no existe en rankings/ con un PC soportado '
                f"{PC_SOPORTADOS} (¿typo o PvPoke la retiró?). Disponibles: {disponibles}."
            )
        elif not any((len_lista(c) or 0) > 0 for c in candidatos):
            errores.append(f'config.json: la copa "{copa}" existe pero su ranking está vacío o ilegible.')


def validar_datos(base, ruta_gm):
    base = Path(base)
    gm = cargar_json(ruta_gm, "gamemaster.json")
    if isinstance(gm, dict):
        for clave in ("pokemon", "moves"):
            if not isinstance(gm.get(clave), list) or len(gm[clave]) < 100:
                errores.append(f'gamemaster.json: «{clave}» ausente o sospechosamente corto (¿descarga truncada?).')
    elif gm is not None:
        errores.append("gamemaster.json: se esperaba un objeto JSON.")

    raiz = base / "rankings"
    if not raiz.is_dir():
        errores.append(f"{raiz}: no existe.")
        return

    # Ligas principales: build_data las lee de rankings/all/overall/. Si faltan o están cortas,
    # la liga sale vacía o ausente sin avisar.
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

    # Todos los rankings (cualquier rol): build_data ignora en silencio los ilegibles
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


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "fuentes"
    if modo == "fuentes":
        validar_config()
        validar_eventos()
        for f in ("LICENSE.txt", "template.html", "build_data.py"):
            if not (ROOT / f).exists():
                errores.append(f"Falta {f} en la raíz del proyecto.")
    elif modo == "pvpoke":
        origen = Path(sys.argv[2])
        validar_datos(origen, origen / "gamemaster.json")
    elif modo == "proyecto":
        validar_datos(ROOT, ROOT / "gamemaster.json")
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


main()
