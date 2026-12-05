"""Validaciones previas al build. Sale con código 1 y mensajes claros si algo falla.

Uso:
    python scripts/validar.py fuentes            # config/config.json, config/eventos.json, LICENSE.txt, scripts/template.html, scripts/build_data.py
    python scripts/validar.py pvpoke <src/data>  # datos descargados, ANTES de copiarlos a datos_pvpoke/
    python scripts/validar.py proyecto           # datos ya copiados en datos_pvpoke/, antes de build_data.py
"""
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG_DIR = ROOT / "config"
SCRIPTS_DIR = ROOT / "scripts"
PVPOKE_DIR = ROOT / "datos_pvpoke"

if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from formats_php import (  # noqa: E402
    FormatsPhpError,
    _normalizar_slug_copa,
    cargar_y_validar_formats_php,
)
from esquemas_pvpoke import (  # noqa: E402
    LIGAS_PRINCIPALES,
    MIN_POKEMON_LIGA,
    PC_LIGAS_PRINCIPALES,
    PC_SOPORTADOS,
    leer_json_validado,
    validar_estructura_gamemaster,
    validar_estructura_ranking,
)

errores, avisos = [], []


def fecha(valor, etiqueta):
    try:
        return datetime.fromisoformat(valor.strip())
    except (ValueError, AttributeError):
        errores.append(f"{etiqueta}: fecha no válida {valor!r} (usa AAAA-MM-DD o AAAA-MM-DDTHH:MM).")
        return None


def validar_config():
    cfg, err = leer_json_validado(CONFIG_DIR / "config.json", tipo_esperado=dict)
    if err:
        errores.append(f"config/config.json: {err}.")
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
    eventos, err = leer_json_validado(ruta, tipo_esperado=list)
    if err:
        errores.append(f"config/eventos.json: {err}.")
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
            formatos = cargar_y_validar_formats_php(ruta_formats)
        except FormatsPhpError as exc:
            errores.append(f"{ruta_formats.name}: {exc}")
            return []

        detectadas = set()
        for item in formatos:
            cup = _normalizar_slug_copa(item.get("cup"))
            if not cup or cup == "all":
                continue
            if item.get("showCup") is not True or item.get("hideRankings") is True:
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
    return [
        c.strip()
        for c in copas_raw
        if isinstance(c, str) and c.strip() and _normalizar_slug_copa(c.strip()) not in ignorar
    ]


def validar_copas(base):
    cfg, err = leer_json_validado(CONFIG_DIR / "config.json", tipo_esperado=dict)
    if err:
        return  # 'fuentes' ya informa de config.json roto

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
            continue

        alguna_valida = False
        for c in candidatos:
            raw, err_rk = leer_json_validado(c, tipo_esperado=list)
            if not err_rk:
                _, _, err_esq = validar_estructura_ranking(raw, min_entradas=1)
                if not err_esq:
                    alguna_valida = True
                    break
        if not alguna_valida:
            errores.append(f'Copa activa "{copa}" existe en rankings/ pero su ranking está vacío, corrupto o sin esquema válido.')


def validar_datos(base, ruta_gm):
    base = Path(base)
    gm, err_gm = leer_json_validado(ruta_gm, tipo_esperado=dict)
    if err_gm:
        errores.append(f"gamemaster.json: {err_gm}.")
    else:
        errores.extend(validar_estructura_gamemaster(gm))

    raiz = base / "rankings"
    if not raiz.is_dir():
        errores.append(f"{raiz}: no existe.")
        return

    # Ligas principales: rankings/all/overall/rankings-{1500,2500,10000}.json
    for pc in PC_LIGAS_PRINCIPALES:
        ruta = raiz / "all" / "overall" / f"rankings-{pc}.json"
        raw, err_rk = leer_json_validado(ruta, tipo_esperado=list)
        if err_rk:
            errores.append(f"rankings/all/overall/rankings-{pc}.json: {err_rk}.")
            continue
        _, descartadas, err_esq = validar_estructura_ranking(raw, min_entradas=MIN_POKEMON_LIGA)
        if err_esq:
            errores.append(f"rankings/all/overall/rankings-{pc}.json: {err_esq}.")
        elif descartadas:
            avisos.append(f"rankings/all/overall/rankings-{pc}.json: {descartadas} entrada(s) con esquema inválido.")

    # Todos los rankings (cualquier rol)
    archivos = sorted(raiz.glob("*/*/rankings-*.json"))
    if len(archivos) < 3:
        errores.append(f"rankings/: solo {len(archivos)} archivos de ranking; se esperaban muchos más.")

    invalidos = []
    for f in archivos:
        raw, err_rk = leer_json_validado(f, tipo_esperado=list)
        if err_rk:
            invalidos.append(f"{f.relative_to(base)} ({err_rk})")
            continue
        _, _, err_esq = validar_estructura_ranking(raw, min_entradas=1)
        if err_esq:
            invalidos.append(f"{f.relative_to(base)} ({err_esq})")

    if invalidos:
        ejemplos = ", ".join(invalidos[:6])
        resto = f" (y {len(invalidos) - 6} más)" if len(invalidos) > 6 else ""
        errores.append(f"rankings/: {len(invalidos)} archivo(s) corrupto(s) o con esquema inválido: {ejemplos}{resto}.")

    validar_copas(base)

    if not (base / "training").is_dir() or not any((base / "training").rglob("*.json")):
        avisos.append("training/ ausente o vacío: el analizador de meta usará lo que haya (es opcional).")


def main():
    modo = sys.argv[1] if len(sys.argv) > 1 else "fuentes"
    if modo == "fuentes":
        validar_config()
        validar_eventos()
        for ruta_req in (
            ROOT / "LICENSE.txt",
            SCRIPTS_DIR / "template.html",
            SCRIPTS_DIR / "build_data.py",
            SCRIPTS_DIR / "formats_php.py",
            SCRIPTS_DIR / "esquemas_pvpoke.py",
        ):
            if not ruta_req.exists():
                errores.append(f"Falta {ruta_req.relative_to(ROOT).as_posix()}.")
    elif modo == "pvpoke":
        if len(sys.argv) < 3:
            errores.append("Uso: python scripts/validar.py pvpoke <ruta_datos>")
        else:
            origen = Path(sys.argv[2])
            validar_datos(origen, origen / "gamemaster.json")
    elif modo == "proyecto":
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