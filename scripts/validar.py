"""Validaciones previas al build para VivreGO.

Uso:
    python validar.py fuentes
    python validar.py pvpoke [ruta_datos]
    python validar.py proyecto
"""
from datetime import datetime
import json
from pathlib import Path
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


def _descubrir_fuentes_gm(base: Path):
    gm_json = base / "gamemaster.json"
    gm_dir = base / "gamemaster"
    rk_dir = base / "rankings"

    if gm_json.is_file():
        pk_source = ("gamemaster.json[pokemon]", gm_json, "pokemon")
        mv_source = ("gamemaster.json[moves]", gm_json, "moves")
    else:
        pk_source = ("gamemaster/pokemon.json", gm_dir / "pokemon.json", None)
        mv_source = ("gamemaster/moves.json", gm_dir / "moves.json", None)

    php_candidates = [base / "formats.php", gm_dir / "formats.php"]
    php_path = next((p for p in php_candidates if p.is_file()), php_candidates[0])
    php_label = str(php_path.relative_to(base)).replace("\\", "/")

    return gm_json, gm_dir, rk_dir, pk_source, mv_source, php_path, php_label


def _cargar_lista_gm(etiqueta, ruta, clave_json):
    if clave_json is None:
        return leer_json_seguro(ruta, list)

    bundle, err = leer_json_seguro(ruta, dict)
    if err:
        return None, f"{etiqueta}: {err}"
    if clave_json not in bundle:
        return None, f"{etiqueta}: falta la clave «{clave_json}»"
    lista = bundle[clave_json]
    if not isinstance(lista, list):
        return None, f"{etiqueta}: se esperaba list, se obtuvo {type(lista).__name__}"
    return lista, None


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
    base = Path(base_data).resolve()
    gm_json, gm_dir, rk_dir, pk_source, mv_source, php_path, php_label = _descubrir_fuentes_gm(base)

    if not gm_json.is_file() and not gm_dir.is_dir():
        errores.append(f"Falta {gm_json} o directorio {gm_dir}.")
        return

    pk_label, pk_path, pk_key = pk_source
    pk_data, err_pk = _cargar_lista_gm(pk_label, pk_path, pk_key)
    if err_pk:
        errores.append(f"{pk_label}: {err_pk}.")
    else:
        pk_ok = [
            p for p in pk_data
            if isinstance(p, dict)
            and all(k in p for k in ("speciesId", "speciesName", "dex", "types", "baseStats"))
            and isinstance(p.get("baseStats"), dict)
            and all(s in p["baseStats"] for s in ("atk", "def", "hp"))
        ]
        if len(pk_ok) < 500:
            errores.append(f"{pk_label}: solo {len(pk_ok)} Pokémon válidos (mínimo 500).")
        elif len(pk_ok) < len(pk_data):
            avisos.append(f"{pk_label}: {len(pk_data) - len(pk_ok)} registro(s) descartados por esquema.")

    mv_label, mv_path, mv_key = mv_source
    mv_data, err_mv = _cargar_lista_gm(mv_label, mv_path, mv_key)
    if err_mv:
        errores.append(f"{mv_label}: {err_mv}.")
    else:
        mv_ok = [
            m for m in mv_data
            if isinstance(m, dict)
            and all(k in m for k in ("moveId", "name", "type", "power", "energy", "energyGain"))
        ]
        if len(mv_ok) < 200:
            errores.append(f"{mv_label}: solo {len(mv_ok)} movimientos válidos (mínimo 200).")

    if not php_path.is_file():
        errores.append(f"{php_label}: no encontrado.")
        return

    try:
        copas_php = cargar_copas_desde_php(php_path)
    except FormatsPhpError as exc:
        errores.append(f"{php_label}: {exc}")
        return

    if not rk_dir.is_dir():
        errores.append(f"Falta directorio {rk_dir}.")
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
                avisos.append(f"Copa '{clave}' en formats.php sin ranking en {esperado}.")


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
```[cite: 23]

---

### 2. `scripts/build_data.py` (parcheado desde `build_data_3.py`)

```python
import json
import os
import re
import shutil
import sys
from datetime import datetime, timezone
from formats_php import FormatsPhpError, cargar_copas_desde_php

# ==========================================
# CONFIGURACION BASE
# ==========================================
SCRIPT_DIR   = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
DATA_DIR     = os.path.join(PROJECT_ROOT, "src", "data")
DIST_DIR     = os.path.join(PROJECT_ROOT, "dist")
TMP_DIST_DIR = os.path.join(PROJECT_ROOT, ".dist_tmp")
OLD_DIST_DIR = os.path.join(PROJECT_ROOT, ".dist_old")
SITE_URL     = "https://vivrego.eduardoedu1223r.workers.dev"
MAX_RANK_ENTRIES = 250
MAX_SSR_ROWS     = 100

LIGAS_PRINCIPALES = {
    "great":  {"nombre": "Liga Super",  "slug": "super",  "cp": 1500,  "desc": "Meta abierto hasta 1500 PC"},
    "ultra":  {"nombre": "Liga Ultra",  "slug": "ultra",  "cp": 2500,  "desc": "Meta abierto hasta 2500 PC"},
    "master": {"nombre": "Liga Master", "slug": "master", "cp": 10000, "desc": "Sin limite de PC"},
}

ROLES_PVPOKE = [
    ("overall",     "General"),
    ("leads",       "Leads (Apertura)"),
    ("closers",     "Closers (Cierre)"),
    ("switches",    "Cambios Seguros"),
    ("chargers",    "Chargers"),
    ("attackers",   "Atacantes"),
    ("consistency", "Consistencia"),
]

MAPA_ROLES_FRONTEND = {
    "overall":     "general",
    "leads":       "inicios",
    "closers":     "cerradores",
    "switches":    "cambios",
    "chargers":    "cargadores",
    "attackers":   "atacantes",
    "consistency": "consistencia",
}

TC_COLORS = {
    "normal": "#a8a878", "fire": "#f08030", "water": "#6890f0", "electric": "#f8d030",
    "grass": "#78c850", "ice": "#98d8d8", "fighting": "#c03028", "poison": "#a040a0",
    "ground": "#e0c068", "flying": "#a890f0", "psychic": "#f85888", "bug": "#a8b820",
    "rock": "#b8a038", "ghost": "#705898", "dragon": "#7038f8", "dark": "#705848",
    "steel": "#b8b8d0", "fairy": "#ee99ac",
}

TN_NAMES = {
    "normal": "Normal", "fire": "Fuego", "water": "Agua", "electric": "Eléctrico",
    "grass": "Planta", "ice": "Hielo", "fighting": "Lucha", "poison": "Veneno",
    "ground": "Tierra", "flying": "Volador", "psychic": "Psíquico", "bug": "Bicho",
    "rock": "Roca", "ghost": "Fantasma", "dragon": "Dragón", "dark": "Siniestro",
    "steel": "Acero", "fairy": "Hada",
}


# ==========================================
# AUDITORIA Y CONTROL DE ERRORES
# ==========================================
class BuildError(Exception):
    """Error fatal que impide publicar una compilacion integra."""


class DataAuditor:
    def __init__(self):
        self.fatales = []
        self.warnings = []
        self.formatos = {}

    def registrar_fatal(self, archivo, detalle):
        self.fatales.append({"archivo": archivo, "detalle": detalle})
        print(f"  [FATAL] {archivo}: {detalle}")

    def registrar_warn(self, archivo, detalle):
        self.warnings.append({"archivo": archivo, "detalle": detalle})
        print(f"  [WARN]  {archivo}: {detalle}")

    def init_formato(self, fmt_key, nombre, es_principal=False):
        self.formatos[fmt_key] = {
            "nombre": nombre,
            "es_principal": es_principal,
            "roles_ok": {},
            "roles_faltantes": [],
            "roles_invalidos": [],
        }

    def registrar_rol(self, fmt_key, rol_key, estado, count=0, motivo=""):
        info = self.formatos[fmt_key]
        if estado == "ok":
            info["roles_ok"][rol_key] = count
        elif estado == "faltante":
            info["roles_faltantes"].append(rol_key)
        elif estado == "invalido":
            info["roles_invalidos"].append({"rol": rol_key, "motivo": motivo})

    def verificar_umbrales_criticos(self):
        for liga_key, liga_meta in LIGAS_PRINCIPALES.items():
            info = self.formatos.get(liga_key)
            if not info or info["roles_ok"].get("overall", 0) < 20:
                cp = liga_meta["cp"]
                self.registrar_fatal(
                    f"rankings/{liga_key}/overall/rankings-{cp}.json",
                    "Liga principal ausente o con menos de 20 Pokemon validos"
                )
        if self.fatales:
            raise BuildError(f"Compilacion abortada por {len(self.fatales)} error(es) critico(s).")

    def generar_informe(self, total_pokemon, total_movs, total_eventos, output_path):
        formatos_incompletos = {}
        for k, v in self.formatos.items():
            if v["roles_faltantes"] or v["roles_invalidos"]:
                formatos_incompletos[k] = {
                    "nombre": v["nombre"],
                    "roles_faltantes": v["roles_faltantes"],
                    "roles_invalidos": v["roles_invalidos"],
                }

        reporte = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "estado": "OK_CON_ADVERTENCIAS" if (self.warnings or formatos_incompletos) else "OPTIMO",
            "resumen": {
                "pokemon_cargados": total_pokemon,
                "movimientos_cargados": total_movs,
                "eventos_cargados": total_eventos,
                "formatos_totales": len(self.formatos),
                "formatos_incompletos": len(formatos_incompletos),
                "total_warnings": len(self.warnings),
            },
            "formatos_incompletos": formatos_incompletos,
            "warnings": self.warnings,
            "detalle_formatos": self.formatos,
        }

        print("\n" + "=" * 54)
        print("INFORME DE CALIDAD DE DATOS - VIVREGO")
        print("=" * 54)
        print(f"Estado general       : {reporte['estado']}")
        print(f"Base de datos        : {total_pokemon} Pokemon | {total_movs} movimientos | {total_eventos} eventos")
        print(f"Formatos procesados  : {len(self.formatos)} ({len(formatos_incompletos)} incompletos)")
        print(f"Advertencias totales : {len(self.warnings)}")

        if formatos_incompletos:
            print("\nFormatos y roles incompletos:")
            for fmt_key, det in formatos_incompletos.items():
                falt = ", ".join(det["roles_faltantes"]) or "ninguno"
                inv = ", ".join(f"{x['rol']} ({x['motivo']})" for x in det["roles_invalidos"]) or "ninguno"
                print(f"  - {det['nombre']} [{fmt_key}]: faltantes=[{falt}] | invalidos=[{inv}]")

        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(reporte, f, ensure_ascii=False, indent=2)
        print(f"\nReporte guardado en: {output_path}")


# ==========================================
# LECTURA Y VALIDACION DE ESQUEMAS JSON
# ==========================================
def leer_json_estricto(ruta, auditor, obligatorio=True, tipo_esperado=list):
    rel_path = os.path.relpath(ruta, PROJECT_ROOT)
    if not os.path.exists(ruta):
        if obligatorio:
            auditor.registrar_fatal(rel_path, "Archivo esencial no encontrado")
        else:
            auditor.registrar_warn(rel_path, "Archivo opcional no encontrado")
        return None

    try:
        with open(ruta, "r", encoding="utf-8") as f:
            data = json.load(f)
    except json.JSONDecodeError as e:
        msg = f"JSON malformado en linea {e.lineno}, col {e.colno}: {e.msg}"
        (auditor.registrar_fatal if obligatorio else auditor.registrar_warn)(rel_path, msg)
        return None
    except OSError as e:
        msg = f"Error de lectura E/S: {e}"
        (auditor.registrar_fatal if obligatorio else auditor.registrar_warn)(rel_path, msg)
        return None

    if not isinstance(data, tipo_esperado):
        msg = f"Estructura invalida: se esperaba {tipo_esperado.__name__}, se recibio {type(data).__name__}"
        (auditor.registrar_fatal if obligatorio else auditor.registrar_warn)(rel_path, msg)
        return None

    if obligatorio and len(data) == 0:
        auditor.registrar_fatal(rel_path, "El archivo esta vacio (0 registros)")
        return None

    return data


def validar_registro_pokemon(p):
    claves = ("speciesId", "speciesName", "dex", "types", "baseStats")
    if not isinstance(p, dict) or not all(k in p for k in claves):
        return False
    stats = p.get("baseStats")
    return isinstance(stats, dict) and all(s in stats for s in ("atk", "def", "hp"))


def validar_registro_movimiento(m):
    return isinstance(m, dict) and all(k in m for k in ("moveId", "name", "type", "power", "energy", "energyGain"))


def validar_registro_ranking(r):
    if not isinstance(r, dict):
        return False
    if "speciesId" not in r or "score" not in r:
        return False
    score = r["score"]
    return isinstance(score, (int, float)) and not isinstance(score, bool) and score > 0


# ==========================================
# UTILIDADES DE TEXTO Y NOMBRES
# ==========================================
def limpiar_nombre(nombre):
    if not nombre:
        return ""
    reemplazos = {
        "(Shadow)": "(Oscuro)",
        "(Alolan)": "(Alola)",
        "(Galarian)": "(Galar)",
        "(Hisuian)": "(Hisui)",
        "(Paldean)": "(Paldea)",
        "(Origin)": "(Origen)",
        "(Altered)": "(Modificada)",
        "(Therian)": "(Totem)",
        "(Incarnate)": "(Avatar)",
        "(Aria)": "(Lirica)",
        "(Pirouette)": "(Danza)",
        "(Standard)": "(Normal)",
        "(Zen)": "(Daruma)",
        "(Blade)": "(Filo)",
        "(Shield)": "(Escudo)",
        "(Complete)": "(Completo)",
        "(10%)": "(10%)",
        "(50%)": "(50%)",
        "(Apex)": "(Apex)",
        "(Armored)": "(Acorazado)",
        "(Dawn Wings)": "(Alas del Alba)",
        "(Dusk Mane)": "(Melena Crepuscular)",
        "(Crowned Sword)": "(Espada Suprema)",
        "(Crowned Shield)": "(Escudo Supremo)",
        "(Hero of Many Battles)": "(Guerrero)",
        "(Single Strike)": "(Brusco)",
        "(Rapid Strike)": "(Fluido)",
        "(Ice Rider)": "(Jinete Glacial)",
        "(Shadow Rider)": "(Jinete Espectral)",
    }
    for en, es in reemplazos.items():
        nombre = nombre.replace(en, es)
    return nombre.strip()


def normalizar_id(sid):
    return re.sub(r"_(shadow|xl|xs|lucky)$", "", sid)


def esc_html(s):
    return (
        str(s if s is not None else "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#39;")
    )


def cargar_config(auditor):
    candidatos = [
        os.path.join(SCRIPT_DIR, "config.json"),
        os.path.join(PROJECT_ROOT, "config", "config.json"),
    ]
    for ruta in candidatos:
        if os.path.exists(ruta):
            cfg = leer_json_estricto(ruta, auditor, obligatorio=False, tipo_esperado=dict)
            if isinstance(cfg, dict):
                return cfg
    return {"modo_copas": "auto", "copas_activas": [], "copas_ignoradas": []}


def _extraer_lista_desde_gamemaster(gm_json_path, gm_dir, nombre_archivo, clave_json, auditor):
    rel_json = os.path.relpath(gm_json_path, PROJECT_ROOT)
    rel_fallback = os.path.relpath(os.path.join(gm_dir, nombre_archivo), PROJECT_ROOT)

    if os.path.isfile(gm_json_path):
        bundle = leer_json_estricto(gm_json_path, auditor, obligatorio=True, tipo_esperado=dict)
        if bundle is None:
            return None, rel_json
        if clave_json not in bundle or not isinstance(bundle[clave_json], list) or len(bundle[clave_json]) == 0:
            auditor.registrar_fatal(rel_json, f"Clave '{clave_json}' ausente, vacia o no es una lista")
            return None, rel_json
        return bundle[clave_json], rel_json

    fallback_path = os.path.join(gm_dir, nombre_archivo)
    lista = leer_json_estricto(fallback_path, auditor, obligatorio=True, tipo_esperado=list)
    return lista, rel_fallback


# ==========================================
# CARGA DE DATOS PVPOKE CON VALIDACION
# ==========================================
def cargar_pvpoke(auditor, data_dir=DATA_DIR):
    print(f"Leyendo y validando datos crudos de PvPoke desde: {data_dir}")
    base_abs = os.path.abspath(data_dir)
    gm_json_path = os.path.join(base_abs, "gamemaster.json")
    gm_dir = os.path.join(base_abs, "gamemaster")
    rk_dir = os.path.join(base_abs, "rankings")

    raw_pokemon, pk_label = _extraer_lista_desde_gamemaster(
        gm_json_path, gm_dir, "pokemon.json", "pokemon", auditor
    )
    raw_moves, mv_label = _extraer_lista_desde_gamemaster(
        gm_json_path, gm_dir, "moves.json", "moves", auditor
    )

    if auditor.fatales or raw_pokemon is None or raw_moves is None:
        raise BuildError("Faltan archivos esenciales de gamemaster o estan corruptos.")

    pokemon_map = {}
    descartados_pk = 0
    for p in raw_pokemon:
        if not validar_registro_pokemon(p):
            descartados_pk += 1
            continue
        sid = p["speciesId"]
        tipos_limpios = [t.lower() for t in p.get("types", ["normal"]) if t and str(t).lower() != "none"]
        if not tipos_limpios:
            tipos_limpios = ["normal"]
        pokemon_map[sid] = {
            "id": sid,
            "nombre": limpiar_nombre(p.get("speciesName", sid)),
            "dex": p.get("dex", 0),
            "tipos": tipos_limpios,
            "stats": p.get("baseStats", {"atk": 100, "def": 100, "hp": 100}),
            "fast": p.get("fastMoves", []),
            "charged": p.get("chargedMoves", []),
            "elite": p.get("eliteMoves", []) + p.get("legacyMoves", []),
            "shadow": "_shadow" in sid or "Shadow" in p.get("speciesName", ""),
            "tags": p.get("tags", []),
            "thirdMoveCost": p.get("thirdMoveCost"),
        }
    if descartados_pk:
        auditor.registrar_warn(pk_label, f"{descartados_pk} registros omitidos por esquema incompleto")
    if len(pokemon_map) < 500:
        auditor.registrar_fatal(pk_label, f"Solo {len(pokemon_map)} Pokemon validos (minimo esperado: 500)")

    moves_map = {}
    descartados_mv = 0
    for m in raw_moves:
        if not validar_registro_movimiento(m):
            descartados_mv += 1
            continue
        mid = m["moveId"]
        turnos = max(1, round(m.get("cooldown", 500) / 500))
        moves_map[mid] = {
            "id": mid,
            "nombre": m.get("name", mid),
            "tipo": str(m.get("type", "normal")).lower(),
            "power": m.get("power", 0),
            "energy": m.get("energy", 0),
            "energyGain": m.get("energyGain", 0),
            "turnos": turnos,
            "buffs": m.get("buffs"),
            "buffTarget": m.get("buffTarget"),
            "buffChance": m.get("buffApplyChance"),
        }
    if descartados_mv:
        auditor.registrar_warn(mv_label, f"{descartados_mv} movimientos omitidos por esquema incompleto")
    if len(moves_map) < 200:
        auditor.registrar_fatal(mv_label, f"Solo {len(moves_map)} movimientos validos (minimo esperado: 200)")

    if auditor.fatales:
        raise BuildError("Los archivos base de gamemaster no superaron la validacion minima de integridad.")

    cfg = cargar_config(auditor)
    php_candidatos = [
        os.path.join(base_abs, "formats.php"),
        os.path.join(gm_dir, "formats.php"),
    ]
    php_path = next((p for p in php_candidatos if os.path.isfile(p)), php_candidatos[0])
    php_label = os.path.relpath(php_path, PROJECT_ROOT)

    if not os.path.exists(php_path):
        auditor.registrar_fatal(php_label, "Archivo esencial para detectar copas no encontrado")
        raise BuildError("Falta formats.php")

    try:
        copas_php = cargar_copas_desde_php(php_path)
    except FormatsPhpError as exc:
        auditor.registrar_fatal(php_label, str(exc))
        raise BuildError(f"Error en formats.php: {exc}") from exc

    copas_activas = {}
    modo_copas = str(cfg.get("modo_copas") or cfg.get("modo") or "auto").strip().lower()
    ignoradas = set(cfg.get("copas_ignoradas") or cfg.get("ignorar_copas") or [])

    if modo_copas == "manual":
        for c in cfg.get("copas_activas", []):
            if isinstance(c, dict) and c.get("id"):
                cid = c["id"]
                if cid not in ignoradas:
                    copas_activas[cid] = {
                        "nombre": c.get("nombre", cid),
                        "slug": c.get("slug", cid),
                        "cp": c.get("cp", 1500),
                        "desc": c.get("desc", "Copa tematica"),
                    }
            elif isinstance(c, str) and c.strip() and c.strip() not in ignoradas:
                cid = c.strip()
                base_info = copas_php.get(cid, {})
                copas_activas[cid] = {
                    "nombre": base_info.get("nombre", cid),
                    "slug": base_info.get("slug", cid),
                    "cp": base_info.get("cp", 1500),
                    "desc": base_info.get("desc", "Copa tematica"),
                }
    else:
        for cid, info in copas_php.items():
            slug_dir = info.get("slug", cid)
            if cid not in ignoradas and slug_dir not in ignoradas and os.path.isdir(os.path.join(rk_dir, slug_dir)):
                copas_activas[cid] = info

    todos_formatos = {}
    for k, v in LIGAS_PRINCIPALES.items():
        todos_formatos[k] = {**v, "es_principal": True}
    for k, v in copas_activas.items():
        todos_formatos[k] = {**v, "es_principal": False}

    rankings_out = {}
    for fmt_key, fmt_info in todos_formatos.items():
        cp = fmt_info["cp"]
        carpeta_copa = fmt_info.get("slug", fmt_key)
        es_principal = fmt_info["es_principal"]
        auditor.init_formato(fmt_key, fmt_info["nombre"], es_principal=es_principal)
        rankings_out[fmt_key] = {
            "nombre": fmt_info["nombre"],
            "slug": fmt_info.get("slug", fmt_key),
            "cp": cp,
            "desc": fmt_info.get("desc", ""),
            "es_principal": es_principal,
            "roles": {},
        }

        for rol_key, _rol_nombre in ROLES_PVPOKE:
            fpath = os.path.join(rk_dir, carpeta_copa, rol_key, f"rankings-{cp}.json")
            rel_fpath = os.path.relpath(fpath, PROJECT_ROOT)

            if not os.path.exists(fpath):
                auditor.registrar_rol(fmt_key, rol_key, "faltante")
                if rol_key == "overall":
                    auditor.registrar_warn(rel_fpath, f"Falta archivo 'overall' para {fmt_info['nombre']}")
                continue

            raw_rk = leer_json_estricto(fpath, auditor, obligatorio=False, tipo_esperado=list)
            if raw_rk is None:
                auditor.registrar_rol(fmt_key, rol_key, "invalido", motivo="JSON corrupto o estructura incorrecta")
                continue

            if len(raw_rk) > MAX_RANK_ENTRIES:
                auditor.registrar_warn(rel_fpath, f"Truncado de {len(raw_rk)} a {MAX_RANK_ENTRIES} entradas")

            lista_limpia = []
            invalidos_rk = 0
            for idx, r in enumerate(raw_rk[:MAX_RANK_ENTRIES], start=1):
                if not validar_registro_ranking(r):
                    invalidos_rk += 1
                    continue

                sid = r["speciesId"]
                pk_base = pokemon_map.get(sid) or pokemon_map.get(normalizar_id(sid))
                if not pk_base:
                    auditor.registrar_warn(rel_fpath, f"speciesId '{sid}' no existe en pokemon.json")

                moveset = r.get("moveset", [])
                if not isinstance(moveset, list) or len(moveset) == 0:
                    auditor.registrar_warn(rel_fpath, f"'{sid}' sin moveset asignado")

                fast_id = moveset[0] if len(moveset) > 0 else ""
                ch1_id  = moveset[1] if len(moveset) > 1 else ""
                ch2_id  = moveset[2] if len(moveset) > 2 else ""

                frecuencia = {}
                try:
                    c1 = moves_map.get(ch1_id, {})
                    c2 = moves_map.get(ch2_id, {})
                    e1, e2 = c1.get("energy", 0), c2.get("energy", 0)
                    if e1 > 0 and e2 > 0:
                        total_e = e1 + e2
                        frecuencia = {
                            ch1_id: round((e2 / total_e) * 100),
                            ch2_id: round((e1 / total_e) * 100),
                        }
                except (TypeError, ZeroDivisionError) as e:
                    auditor.registrar_warn(rel_fpath, f"Error calculando frecuencia de ataques para '{sid}': {e}")

                stats_obj = r.get("stats") if isinstance(r.get("stats"), dict) else {}
                nivel_opt = stats_obj.get("level")

                lista_limpia.append({
                    "rank": idx,
                    "id": sid,
                    "nombre": limpiar_nombre(r.get("speciesName") or (pk_base["nombre"] if pk_base else sid)),
                    "score": round(r.get("score", 0), 1),
                    "level": nivel_opt,
                    "fast": fast_id,
                    "charged": [c for c in [ch1_id, ch2_id] if c],
                    "frecuencia": frecuencia,
                    "counters": [
                        {"id": c["speciesId"], "rating": c.get("rating", 500)}
                        for c in r.get("counters", [])[:5]
                        if isinstance(c, dict) and "speciesId" in c
                    ],
                    "matchups": [
                        {"id": m["speciesId"], "rating": m.get("rating", 500)}
                        for m in r.get("matchups", [])[:5]
                        if isinstance(m, dict) and "speciesId" in m
                    ],
                })

            if invalidos_rk:
                auditor.registrar_warn(rel_fpath, f"{invalidos_rk} entradas descartadas por esquema invalido")

            if len(lista_limpia) == 0:
                auditor.registrar_rol(fmt_key, rol_key, "invalido", motivo="0 entradas validas tras filtrar esquema")
            else:
                rankings_out[fmt_key]["roles"][rol_key] = lista_limpia
                auditor.registrar_rol(fmt_key, rol_key, "ok", count=len(lista_limpia))

    auditor.verificar_umbrales_criticos()
    return pokemon_map, moves_map, rankings_out, copas_activas


# ==========================================
# CARGA DE EVENTOS Y CONTRATO MODULAR (template-v3)
# ==========================================
def cargar_eventos(auditor):
    candidatos = [
        os.path.join(SCRIPT_DIR, "eventos.json"),
        os.path.join(PROJECT_ROOT, "config", "eventos.json"),
    ]
    ruta = next((r for r in candidatos if os.path.exists(r)), candidatos[0])
    raw = leer_json_estricto(ruta, auditor, obligatorio=True, tipo_esperado=list)
    if raw is None:
        raise BuildError("Falta eventos.json o tiene formato invalido.")

    validos = []
    for i, ev in enumerate(raw):
        if not isinstance(ev, dict) or not all(k in ev for k in ("titulo", "inicio", "fin", "tipo")):
            auditor.registrar_warn("eventos.json", f"Evento en indice {i} omitido por faltar titulo/inicio/fin/tipo")
            continue
        validos.append(ev)

    if not validos:
        auditor.registrar_fatal("eventos.json", "Ningun evento valido tras validar estructura")
        raise BuildError("eventos.json no contiene eventos validos.")
    return validos


def cargar_meta_teams_opcional(auditor, data_dir=DATA_DIR):
    candidatos = [
        os.path.join(data_dir, "meta_teams.json"),
        os.path.join(DATA_DIR, "meta_teams.json"),
        os.path.join(SCRIPT_DIR, "meta_teams.json"),
    ]
    for ruta in candidatos:
        if os.path.exists(ruta):
            data = leer_json_estricto(ruta, auditor, obligatorio=False, tipo_esperado=dict)
            if isinstance(data, dict):
                return data
    return {}


def construir_dex_compacto(pokemon_map):
    dex_list = []
    for p in sorted(pokemon_map.values(), key=lambda x: (x.get("dex", 9999), x["nombre"])):
        if p.get("shadow"):
            continue
        st = p.get("stats") or {}
        dex_list.append([
            p["id"],
            p["nombre"],
            int(st.get("atk", 100)),
            int(st.get("def", 100)),
            int(st.get("hp", 100)),
        ])
    return dex_list


def construir_liga_modular(fmt_info, pokemon_map, moves_map):
    roles_dict = fmt_info.get("roles", {})
    overall = roles_dict.get("overall", [])
    if not overall:
        return []

    scores_por_id = {}
    for pv_role, fe_role in MAPA_ROLES_FRONTEND.items():
        for row in roles_dict.get(pv_role, []):
            scores_por_id.setdefault(row["id"], {})[fe_role] = row["score"]

    cp_limit = fmt_info.get("cp", 1500)
    salida = []
    for item in overall:
        sid = item["id"]
        pk = pokemon_map.get(sid) or pokemon_map.get(normalizar_id(sid))
        base_pk = pokemon_map.get(normalizar_id(sid)) or pk
        tipos = pk["tipos"] if pk else ["normal"]
        elite_set = set((pk.get("elite", []) if pk else []) + (base_pk.get("elite", []) if base_pk else []))

        f_id = item.get("fast", "")
        fm = moves_map.get(f_id, {})
        fast_obj = {
            "n": fm.get("nombre", f_id or "Ataque rápido"),
            "t": fm.get("tipo", "normal"),
            "g": fm.get("energyGain") or 1,
            "u": fm.get("turnos") or 1,
            "x": 1 if f_id in elite_set else 0,
        }

        charged_objs = []
        for c_id in item.get("charged", []):
            cm = moves_map.get(c_id, {})
            charged_objs.append({
                "n": cm.get("nombre", c_id),
                "t": cm.get("tipo", "normal"),
                "p": cm.get("power"),
                "e": cm.get("energy") or 35,
                "x": 1 if c_id in elite_set else 0,
            })

        coste = (pk.get("thirdMoveCost") if pk else None) or (base_pk.get("thirdMoveCost") if base_pk else None)
        if coste is not None and "_shadow" in sid:
            coste = int(round(coste * 1.2))

        nivel = item.get("level")
        if nivel is None:
            nivel = 50 if cp_limit >= 10000 else 40

        salida.append({
            "i": sid,
            "n": item["nombre"],
            "t": tipos,
            "f": fast_obj,
            "m": charged_objs,
            "sc": scores_por_id.get(sid, {"general": item["score"]}),
            "l": nivel,
            "c": coste,
        })
    return salida


def render_ssr_grid_modular(lista_liga, league_slug, league_meta):
    if not lista_liga:
        return '<p class="mu">No hay datos cargados para esta liga todavía.</p>'
    cap_txt = league_meta.get("capTxt", "con su mejor IV")
    filas = []
    for idx, p in enumerate(lista_liga[:MAX_SSR_ROWS], start=1):
        tags = []
        if p["i"].endswith("_shadow"):
            tags.append('<span class="tag red">Oscuro (+20 % coste)</span>')
        if (p.get("l") or 0) > 40:
            tags.append('<span class="tag red">Necesita Caramelos XL</span>')
        tags_html = (" " + " ".join(tags)) if tags else ""

        tpills = "".join(
            f'<span class="pill"><i style="background:{TC_COLORS.get(t, "#888")}"></i>{esc_html(TN_NAMES.get(t, t))}</span>'
            for t in p["t"]
        )
        f = p["f"]
        fpill = f'<span class="pill"><i style="background:{TC_COLORS.get(f["t"], "#888")}"></i>{esc_html(f["n"])}{"*" if f.get("x") else ""}</span>'
        mpills = "".join(
            f'<span class="pill"><i style="background:{TC_COLORS.get(m["t"], "#888")}"></i>{esc_html(m["n"])}{"*" if m.get("x") else ""}</span>'
            for m in p["m"]
        )
        score = p.get("sc", {}).get("general", "–")
        g = max(1, f.get("g") or 1)
        u = max(1, f.get("u") or 1)
        m_items = []
        for m in p["m"]:
            e = m.get("e") or 35
            c_cnt = -(-e // g)
            t_cnt = c_cnt * u
            dmg_txt = f'{m["p"]} de daño, ' if m.get("p") is not None else ""
            sec_txt = str(t_cnt * 0.5).replace(".", ",")
            m_items.append(
                f'<li><strong>{esc_html(m["n"])}</strong> ({esc_html(TN_NAMES.get(m["t"], m["t"]))}), '
                f'{dmg_txt}{e} de energía: {c_cnt} rápidos · {t_cnt} turnos ({sec_txt} s)</li>'
            )
        coste_txt = "sin dato" if p.get("c") is None else f'{p["c"]:,}'.replace(",", ".") + " de polvo estelar"
        filas.append(
            f'<article class="row"><span class="rk">#{idx}</span>'
            f'<div class="mid"><strong>{esc_html(p["n"])}</strong>{tags_html}'
            f'<div class="pills">{tpills}</div>'
            f'<div class="pills"><span class="mu">Rápido</span>{fpill}<span class="mu">Cargados</span>{mpills}</div></div>'
            f'<span class="sc" title="Puntuación en el ranking de PvPoke">{esc_html(str(score))}</span>'
            f'<details class="dt"><summary>Recuentos y coste</summary>'
            f'<p class="mu">{esc_html(f["n"])}: +{g} de energía, {u} {"turno" if u == 1 else "turnos"}.</p>'
            f'<ul>{"".join(m_items)}</ul>'
            f'<p class="mu">Nivel {esc_html(str(p.get("l", 40)))} {esc_html(cap_txt)}. Desbloquear el 2.º cargado: {esc_html(coste_txt)}.</p>'
            f'</details></article>'
        )
    return "".join(filas)


def generar_ssr_top20(rankings_out, pokemon_map, moves_map, auditor):
    great_overall = rankings_out.get("great", {}).get("roles", {}).get("overall", [])
    if not great_overall:
        auditor.registrar_fatal("SSR", "No hay datos de Liga Super 'overall' para generar el bloque SSR")
        raise BuildError("Imposible generar SSR sin Liga Super.")

    filas = []
    for item in great_overall[:20]:
        pk = pokemon_map.get(item["id"]) or pokemon_map.get(normalizar_id(item["id"]))
        if not pk:
            auditor.registrar_warn("SSR", f"Pokemon '{item['id']}' sin ficha en pokemon_map; usando tipo 'normal'")
        tipos = pk["tipos"] if pk else ["normal"]
        fast_name = moves_map.get(item["fast"], {}).get("nombre", item["fast"])
        ch_names = " / ".join(moves_map.get(c, {}).get("nombre", c) for c in item["charged"])
        filas.append(
            f"<tr><td>#{item['rank']}</td><td><strong>{esc_html(item['nombre'])}</strong> ({esc_html('/'.join(tipos))})</td>"
            f"<td>{esc_html(str(item['score']))}</td><td>{esc_html(fast_name)} + {esc_html(ch_names)}</td></tr>"
        )
    return (
        "<section id='ssr-top20' class='sr-only' aria-label='Top 20 Liga Super'>"
        "<h2>Top 20 Liga Super Pokemon GO PvP</h2>"
        "<table><thead><tr><th>Rank</th><th>Pokemon</th><th>Score</th><th>Ataques</th></tr></thead>"
        f"<tbody>{''.join(filas)}</tbody></table></section>"
    )


def generar_sitemap(rutas):
    hoy = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    urls = "".join(
        f"<url><loc>{SITE_URL}{r}</loc><lastmod>{hoy}</lastmod><changefreq>daily</changefreq></url>"
        for r in rutas
    )
    return f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>'


def leer_licencia(data_dir=DATA_DIR):
    for cand in (
        os.path.join(data_dir, "LICENSE"),
        os.path.join(DATA_DIR, "LICENSE"),
        os.path.join(PROJECT_ROOT, "LICENSE"),
        os.path.join(PROJECT_ROOT, "LICENSE.txt"),
        os.path.join(SCRIPT_DIR, "LICENSE"),
    ):
        if os.path.exists(cand):
            with open(cand, "r", encoding="utf-8") as f:
                return esc_html(f.read().strip())
    return "MIT License - PvPoke (https://github.com/pvpoke/pvpoke)"


# ==========================================
# VALIDACION EN DISCO E INTERCAMBIO SEGURO
# ==========================================
def validar_dist_temporal(tmp_dir, modo_modular, ligas_esperadas):
    index_path = os.path.join(tmp_dir, "index.html")
    sitemap_path = os.path.join(tmp_dir, "sitemap.xml")

    if not os.path.exists(index_path) or os.path.getsize(index_path) < 2048:
        raise BuildError("Validacion fallida: index.html ausente o demasiado pequeno en .dist_tmp.")

    with open(index_path, "r", encoding="utf-8") as f:
        html_out = f.read()

    marcadores_pendientes = re.findall(r"__[A-Z0-9_]+__", html_out)
    if marcadores_pendientes:
        raise BuildError(f"Validacion fallida: index.html conserva marcadores sin reemplazar: {sorted(set(marcadores_pendientes))}")

    if not os.path.exists(sitemap_path) or os.path.getsize(sitemap_path) < 100:
        raise BuildError("Validacion fallida: sitemap.xml ausente o vacio en .dist_tmp.")

    if modo_modular:
        data_out_dir = os.path.join(tmp_dir, "data")
        requeridos = [
            ("dex.json", list, 500),
            ("eventos.json", list, 1),
            ("meta_teams.json", dict, 0),
        ]
        for slug in ligas_esperadas:
            min_items = 20 if slug in ("super", "ultra", "master") else 5
            requeridos.append((f"liga_{slug}.json", list, min_items))

        for fname, tipo, min_len in requeridos:
            fpath = os.path.join(data_out_dir, fname)
            if not os.path.exists(fpath):
                raise BuildError(f"Validacion fallida: falta data/{fname} en .dist_tmp.")
            try:
                with open(fpath, "r", encoding="utf-8") as f:
                    parsed = json.load(f)
            except Exception as e:
                raise BuildError(f"Validacion fallida: data/{fname} contiene JSON invalido ({e}).")
            if not isinstance(parsed, tipo) or len(parsed) < min_len:
                raise BuildError(f"Validacion fallida: data/{fname} tiene {len(parsed) if isinstance(parsed, (list, dict)) else 0} registros (minimo {min_len}).")


def limpiar_directorio_si_existe(path):
    if os.path.exists(path):
        shutil.rmtree(path)


def publicar_dist_atomico(tmp_dir, dist_dir, old_dir):
    limpiar_directorio_si_existe(old_dir)
    had_prev = os.path.exists(dist_dir)

    try:
        if had_prev:
            os.rename(dist_dir, old_dir)
    except OSError as e:
        raise BuildError(
            f"No se pudo renombrar dist/ (cierra el servidor local o archivos abiertos en dist/): {e}"
        )

    try:
        os.rename(tmp_dir, dist_dir)
    except OSError as e:
        if had_prev and os.path.exists(old_dir) and not os.path.exists(dist_dir):
            try:
                os.rename(old_dir, dist_dir)
            except OSError:
                pass
        raise BuildError(f"Fallo al promover .dist_tmp/ a dist/ (rollback ejecutado): {e}")

    try:
        limpiar_directorio_si_existe(old_dir)
    except OSError as e:
        print(f"  [WARN]  No se pudo eliminar {old_dir}: {e}")


# ==========================================
# EJECUCION PRINCIPAL
# ==========================================
def main():
    origen_datos = sys.argv[1] if len(sys.argv) > 1 else DATA_DIR
    auditor = DataAuditor()
    try:
        pokemon_map, moves_map, rankings_out, copas_activas = cargar_pvpoke(auditor, data_dir=origen_datos)
        eventos = cargar_eventos(auditor)
        meta_teams = cargar_meta_teams_opcional(auditor, data_dir=origen_datos)

        tpl_path = os.path.join(SCRIPT_DIR, "template.html")
        if not os.path.exists(tpl_path):
            auditor.registrar_fatal("src/template.html", "Plantilla HTML esencial no encontrada")
            raise BuildError("Falta template.html")

        with open(tpl_path, "r", encoding="utf-8") as f:
            tpl_html = f.read()

        limpiar_directorio_si_existe(TMP_DIST_DIR)
        os.makedirs(TMP_DIST_DIR, exist_ok=True)

        ts_humano = datetime.now().strftime("%d/%m/%Y %H:%M")
        modo_modular = "__SSR_GRID__" in tpl_html or "__LEAGUE_META__" in tpl_html
        ligas_modular_slugs = []

        if modo_modular:
            tmp_data_dir = os.path.join(TMP_DIST_DIR, "data")
            os.makedirs(tmp_data_dir, exist_ok=True)

            dex_compacto = construir_dex_compacto(pokemon_map)
            with open(os.path.join(tmp_data_dir, "dex.json"), "w", encoding="utf-8") as f:
                json.dump(dex_compacto, f, ensure_ascii=False, separators=(",", ":"))
            with open(os.path.join(tmp_data_dir, "eventos.json"), "w", encoding="utf-8") as f:
                json.dump(eventos, f, ensure_ascii=False, separators=(",", ":"))
            with open(os.path.join(tmp_data_dir, "meta_teams.json"), "w", encoding="utf-8") as f:
                json.dump(meta_teams, f, ensure_ascii=False, separators=(",", ":"))

            extra_leagues_meta = {}
            ligas_data_map = {}

            for fmt_key, fmt_info in rankings_out.items():
                slug = fmt_info["slug"]
                lista_liga = construir_liga_modular(fmt_info, pokemon_map, moves_map)
                if not lista_liga:
                    continue
                if slug not in ligas_modular_slugs:
                    ligas_modular_slugs.append(slug)
                ligas_data_map[slug] = lista_liga

                with open(os.path.join(tmp_data_dir, f"liga_{slug}.json"), "w", encoding="utf-8") as f:
                    json.dump(lista_liga, f, ensure_ascii=False, separators=(",", ":"))

                cp = fmt_info["cp"]
                es_copa = not fmt_info["es_principal"]
                cap_txt = "para Liga Master" if cp >= 10000 else f"para {cp} PC con su mejor IV"
                extra_leagues_meta[slug] = {
                    "label": fmt_info["nombre"] if cp >= 10000 else f"{fmt_info['nombre']} ({cp} PC)",
                    "short": fmt_info["nombre"].replace("Liga ", ""),
                    "capTxt": cap_txt,
                    "desc": fmt_info.get("desc") or f"Clasificación y ataques recomendados hasta {cp} PC.",
                    "isCup": es_copa,
                    "active": True,
                    "file": f"data/liga_{slug}.json",
                }

            licencia_txt = leer_licencia(data_dir=origen_datos)
            league_meta_json = json.dumps(extra_leagues_meta, ensure_ascii=False, separators=(",", ":"))

            def render_pagina(title, desc, canonical, data_base, init_view, ssr_grid_html):
                out = tpl_html
                reemplazos = {
                    "__PAGE_TITLE__": esc_html(title),
                    "__PAGE_DESC__": esc_html(desc),
                    "__CANONICAL_URL__": esc_html(canonical),
                    "__DATA_BASE__": data_base,
                    "__INIT_VIEW__": init_view,
                    "__SSR_GRID__": ssr_grid_html,
                    "/*__LEAGUE_META__*/{}": league_meta_json,
                    "__LEAGUE_META__": league_meta_json,
                    "__TS__": esc_html(ts_humano),
                    "__LIC__": licencia_txt,
                }
                for marcador, valor in reemplazos.items():
                    out = out.replace(marcador, valor)
                return out

            ssr_super = render_ssr_grid_modular(
                ligas_data_map.get("super", []),
                "super",
                extra_leagues_meta.get("super", {}),
            )
            index_html = render_pagina(
                title="VivreGO — Pokémon GO PvP en español: rankings, calculadora IV y equipos",
                desc="Rankings de Pokémon GO PvP actualizados, calculadora de rango IV, analizador de equipos, tabla de tipos y calendario de eventos en español.",
                canonical=f"{SITE_URL}/",
                data_base="",
                init_view="inicio",
                ssr_grid_html=ssr_super,
            )
            with open(os.path.join(TMP_DIST_DIR, "index.html"), "w", encoding="utf-8") as f:
                f.write(index_html)

            rutas_sitemap = ["/", "/#calendario", "/#iv", "/#equipo", "/#tipos"]
            for slug in ligas_modular_slugs:
                rutas_sitemap.append(f"/#ranking-{slug}")

            with open(os.path.join(TMP_DIST_DIR, "sitemap.xml"), "w", encoding="utf-8") as f:
                f.write(generar_sitemap(rutas_sitemap))

        else:
            html = tpl_html
            reemplazos = {
                "__RANKINGS_DATA__": json.dumps(rankings_out, ensure_ascii=False, separators=(",", ":")),
                "__POKEMON_DATA__":  json.path_dumps if hasattr(json, "path_dumps") else json.dumps(pokemon_map, ensure_ascii=False, separators=(",", ":")),
                "__MOVES_DATA__":    json.dumps(moves_map, ensure_ascii=False, separators=(",", ":")),
                "__EVENTOS_DATA__":  json.dumps(eventos, ensure_ascii=False, separators=(",", ":")),
                "__SSR_CONTENT__":   generar_ssr_top20(rankings_out, pokemon_map, moves_map, auditor),
            }
            for marcador, valor in reemplazos.items():
                if marcador not in html:
                    auditor.registrar_warn("src/template.html", f"Marcador {marcador} no encontrado en la plantilla")
                html = html.replace(marcador, valor)

            with open(os.path.join(TMP_DIST_DIR, "index.html"), "w", encoding="utf-8") as f:
                f.write(html)

            rutas_legacy = ["/", "/?tab=eventos", "/?tab=iv", "/?tab=team", "/?tab=tipos", "/?liga=great", "/?liga=ultra", "/?liga=master"]
            for cid in copas_activas:
                rutas_legacy.append(f"/?liga={cid}")
            with open(os.path.join(TMP_DIST_DIR, "sitemap.xml"), "w", encoding="utf-8") as f:
                f.write(generar_sitemap(rutas_legacy))

        for asset in ("favicon.svg", "robots.txt", "ads.txt"):
            src_asset = os.path.join(SCRIPT_DIR, asset)
            if os.path.exists(src_asset):
                shutil.copy2(src_asset, os.path.join(TMP_DIST_DIR, asset))

        validar_dist_temporal(TMP_DIST_DIR, modo_modular, ligas_modular_slugs)

        auditor.generar_informe(
            total_pokemon=len(pokemon_map),
            total_movs=len(moves_map),
            total_eventos=len(eventos),
            output_path=os.path.join(TMP_DIST_DIR, "build_report.json"),
        )

        publicar_dist_atomico(TMP_DIST_DIR, DIST_DIR, OLD_DIST_DIR)
        print("\nCompilacion segura finalizada correctamente en dist/.")

    except BuildError as e:
        print(f"\n[ABORTADO] {e}", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"\n[ERROR INESPERADO] {e}", file=sys.stderr)
        sys.exit(1)
    finally:
        try:
            limpiar_directorio_si_existe(TMP_DIST_DIR)
        except OSError:
            pass


if __name__ == "__main__":
    main()
```[cite: 24]

---

### Cómo probarlo en CMD

1. Guarda ambos archivos en `scripts\validar.py` y `scripts\build_data.py`[cite: 23, 24].
2. Ejecuta la validación:
   ```cmd
   python scripts/validar.py pvpoke datos_pvpoke