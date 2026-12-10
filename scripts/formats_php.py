"""Utilidades compartidas para localizar, parsear `formats.php` de PvPoke y resolver copas activas.

Semántica y limitaciones del parseo estático (sin ejecutar PHP):
- Cadenas literales: en `_interpretar_booleano_php`, una cadena entre comillas simples o dobles
  se evalúa como `False` únicamente si su contenido tras decodificar escapes es `""` o `"0"`,
  y como `True` en cualquier otro literal de cadena no vacío/distinto de `"0"` (incluido `"false"`,
  que en PHP es una cadena no vacía y por tanto truthy).
- Expresiones soportadas: literales (`true`, `false`, `null`, `0`, `1`, cadenas), operadores
  lógicos (`!`, `&&`, `||`, `and`, `or`), paréntesis `()`, comparaciones literales seguras
  (`==`, `===`, `!=`, `!==`, `<`, `<=`, `>`, `>=`) y ternarios estáticos (`cond ? expr_true : expr_false`)
  cuando todas las ramas involucradas sean estáticamente evaluables.
- Expresiones no estáticas / dinámicas: variables (`$var`), llamadas a funciones (`time()`, `strtotime(...)`),
  constantes no literales o expresiones ambiguas/truncadas devuelven `None` en `_interpretar_booleano_php`.
  Cuando `showCup` o `hideRankings` devuelve `None` (y estaba presente), el formato se marca con
  `"dinamico": True` y `"activa": False`, excluyéndose de la detección automática y reportándose
  en `avisos` y `dinamicas`.
- Metadatos y reglas de elegibilidad: además de `cup`, `cp`, `title`, `showCup` y `hideRankings`,
  extrae `rules`, `include`, `exclude`, `meta`, `allowShadows`, `allowMegas` y `levelCap` cuando
  están definidos como literales o arrays PHP estáticos.
"""
from datetime import datetime, timezone
from pathlib import Path
import re

MIN_FORMATOS_PHP = 5
_LIGAS_PRINCIPALES = frozenset({"all", "super", "ultra", "master"})

# Orden unificado de rutas relativas candidatas respecto a `pvpoke_dir`.
FORMATS_PHP_REL_CANDIDATES = (
    Path("formats.php"),
    Path("gamemaster") / "formats.php",
)

_OPERADORES_COMPARACION = ("===", "!==", "==", "!=", "<=", ">=", "<", ">")


def normalizar_slug_copa(slug):
    """Normaliza un identificador de copa/liga (minúsculas y separadores `_`)."""
    if not isinstance(slug, str):
        return ""
    limpio = re.sub(r"[^a-z0-9_]+", "_", slug.strip().lower())
    return limpio.strip("_")


def resolver_ruta_formats_php(pvpoke_dir, override_path=None, default_path=None):
    """Resuelve la ruta de `formats.php` siguiendo `FORMATS_PHP_REL_CANDIDATES`."""
    if override_path is not None:
        override = Path(override_path)
        if default_path is None or override != Path(default_path):
            return override

    base = Path(pvpoke_dir)
    for rel in FORMATS_PHP_REL_CANDIDATES:
        candidata = base / rel
        if candidata.is_file():
            return candidata
    return None


def _etiqueta_ruta_formats(ruta, root_dir=None, pvpoke_dir=None):
    if ruta is None:
        base_txt = str(pvpoke_dir) if pvpoke_dir is not None else "datos_pvpoke"
        return f"{base_txt}/(gamemaster/)formats.php"
    p = Path(ruta)
    if root_dir is not None:
        try:
            return str(p.relative_to(root_dir))
        except ValueError:
            pass
    return p.name


def leer_y_resolver_copas_activas(cfg, pvpoke_dir, override_path=None, default_path=None, root_dir=None):
    """Localiza, lee y resuelve `formats.php` devolviendo un resultado unificado."""
    if not isinstance(cfg, dict):
        raise TypeError("`cfg` debe ser un diccionario.")

    modo = str(cfg.get("modo") or "manual").strip().lower()
    estricto = cfg.get("formats_php_estricto") is True
    ruta = resolver_ruta_formats_php(pvpoke_dir, override_path=override_path, default_path=default_path)
    etiqueta = _etiqueta_ruta_formats(ruta, root_dir=root_dir, pvpoke_dir=pvpoke_dir)

    contenido_php = None
    error_io = None
    if modo == "auto":
        if ruta is None:
            error_io = "no se encontró formats.php ni gamemaster/formats.php"
        elif not ruta.is_file():
            error_io = f"no existe ({etiqueta})"
        else:
            try:
                contenido_php = ruta.read_text(encoding="utf-8-sig")
            except (OSError, UnicodeDecodeError) as exc:
                error_io = f"no se pudo leer ({exc})"

    r = resolver_copas_activas_detallado(cfg, contenido_php=contenido_php)
    advertencias_cli = []
    error_fatal = None

    if modo == "auto":
        if error_io is not None:
            r["uso_respaldo"] = True
            r["motivo"] = error_io

        if r["uso_respaldo"]:
            causa = error_io or r["motivo"]
            if estricto:
                error_fatal = (
                    f"{etiqueta}: {causa} "
                    "(formats_php_estricto=true no permite usar 'copas_activas' de respaldo)."
                )
            elif r["respaldo_disponible"]:
                advertencias_cli.append(
                    f"{etiqueta}: {causa}; se usan las {len(r['copas'])} copas de 'copas_activas' como respaldo."
                )
            else:
                advertencias_cli.append(
                    f"{etiqueta}: {causa} y no hay 'copas_activas' de respaldo en config.json; "
                    "solo se publicarán las ligas principales."
                )

        if r["dinamicas"] and error_fatal is None:
            lista_din = ", ".join(r["dinamicas"])
            if estricto:
                error_fatal = (
                    f"{etiqueta}: showCup/hideRankings dinámicos (no evaluables) en: {lista_din} "
                    "(formats_php_estricto=true rechaza reglas dinámicas)."
                )
            else:
                advertencias_cli.append(
                    f"{etiqueta}: showCup/hideRankings dinámicos (no evaluables) en: {lista_din}; "
                    "esas copas no se detectan automáticamente, añádelas a 'copas_activas' si deben publicarse."
                )

    r.update({
        "ruta": ruta,
        "etiqueta": etiqueta,
        "estricto": estricto,
        "error_fatal": error_fatal,
        "advertencias_cli": advertencias_cli,
    })
    return r


# --- Limpieza y parseo estático de formats.php ------------------------------------------------

def _limpiar_comentarios_php(codigo):
    """Elimina comentarios PHP (`//`, `#`, `/* ... */`) respetando literales de cadena."""
    out = []
    i = 0
    n = len(codigo)
    in_str = None
    while i < n:
        ch = codigo[i]
        if in_str is not None:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(codigo[i + 1])
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue

        if ch in ("'", '"'):
            in_str = ch
            out.append(ch)
            i += 1
        elif codigo[i:i + 2] == "//":
            nl = codigo.find("\n", i)
            i = n if nl == -1 else nl
        elif ch == "#":
            nl = codigo.find("\n", i)
            i = n if nl == -1 else nl
        elif codigo[i:i + 2] == "/*":
            end = codigo.find("*/", i + 2)
            if end == -1:
                break
            saltos = codigo[i:end + 2].count("\n")
            out.append("\n" * saltos)
            i = end + 2
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def _extraer_bloque_balanceado(texto, inicio_apertura, abre, cierra):
    """Extrae el contenido interior entre `abre` (en `inicio_apertura`) y su `cierra` balanceado."""
    prof = 0
    i = inicio_apertura
    n = len(texto)
    in_str = None
    while i < n:
        ch = texto[i]
        if in_str is not None:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch in ("'", '"'):
            in_str = ch
        elif ch == abre:
            prof += 1
        elif ch == cierra:
            prof -= 1
            if prof == 0:
                return texto[inicio_apertura + 1:i], i
        i += 1
    return None, -1


def _dividir_elementos_nivel_superior(texto):
    """Divide una lista PHP separada por comas en el nivel superior (ignorando comas internas)."""
    elementos = []
    actual = []
    prof_cor = 0
    prof_par = 0
    in_str = None
    i = 0
    n = len(texto)
    while i < n:
        ch = texto[i]
        if in_str is not None:
            actual.append(ch)
            if ch == "\\" and i + 1 < n:
                actual.append(texto[i + 1])
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch in ("'", '"'):
            in_str = ch
            actual.append(ch)
        elif ch == "[":
            prof_cor += 1
            actual.append(ch)
        elif ch == "]":
            prof_cor = max(0, prof_cor - 1)
            actual.append(ch)
        elif ch == "(":
            prof_par += 1
            actual.append(ch)
        elif ch == ")":
            prof_par = max(0, prof_par - 1)
            actual.append(ch)
        elif ch == "," and prof_cor == 0 and prof_par == 0:
            trozo = "".join(actual).strip()
            if trozo:
                elementos.append(trozo)
            actual = []
        else:
            actual.append(ch)
        i += 1
    trozo = "".join(actual).strip()
    if trozo:
        elementos.append(trozo)
    return elementos


def _dividir_ternario_nivel_superior(expr):
    """Separa `cond ? rama_true : rama_false` en nivel superior si existe un ternario válido."""
    prof_cor = prof_par = 0
    in_str = None
    idx_q = -1
    idx_colon = -1
    i = 0
    n = len(expr)
    while i < n:
        ch = expr[i]
        if in_str is not None:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch in ("'", '"'):
            in_str = ch
        elif ch == "[":
            prof_cor += 1
        elif ch == "]":
            prof_cor = max(0, prof_cor - 1)
        elif ch == "(":
            prof_par += 1
        elif ch == ")":
            prof_par = max(0, prof_par - 1)
        elif prof_cor == 0 and prof_par == 0:
            if ch == "?" and expr[i:i + 2] != "??" and idx_q == -1:
                idx_q = i
            elif ch == ":" and idx_q != -1 and idx_colon == -1:
                idx_colon = i
                break
        i += 1

    if idx_q == -1 or idx_colon == -1:
        return None
    cond = expr[:idx_q].strip()
    rama_true = expr[idx_q + 1:idx_colon].strip()
    rama_false = expr[idx_colon + 1:].strip()
    if not cond or not rama_true or not rama_false:
        return None
    return cond, rama_true, rama_false


def _valor_literal_php(tok_expr):
    """Devuelve `(True, valor_python)` para literales escalares PHP simples, o `None`."""
    s = tok_expr.strip()
    if not s:
        return None
    if len(s) >= 2 and s[0] == s[-1] and s[0] in ("'", '"'):
        q = s[0]
        j = 1
        chars = []
        n = len(s)
        while j < n - 1:
            if s[j] == "\\" and j + 1 < n - 1:
                chars.append(s[j + 1])
                j += 2
                continue
            if s[j] == q:
                return None
            chars.append(s[j])
            j += 1
        val_str = "".join(chars)
        return (True, val_str)
    low = s.lower()
    if low == "true":
        return (True, True)
    if low == "false":
        return (True, False)
    if low == "null":
        return (True, None)
    if re.fullmatch(r"[+-]?\d+", s):
        return (True, int(s))
    return None


def _evaluar_comparacion_literal(expr):
    """Evalúa comparaciones simples entre literales escalares (`==`, `===`, `!=`, `!==`, `<`, `<=`, `>`, `>=`)."""
    for op in _OPERADORES_COMPARACION:
        prof_cor = prof_par = 0
        in_str = None
        i = 0
        n = len(expr)
        while i < n:
            ch = expr[i]
            if in_str is not None:
                if ch == "\\" and i + 1 < n:
                    i += 2
                    continue
                if ch == in_str:
                    in_str = None
                i += 1
                continue
            if ch in ("'", '"'):
                in_str = ch
            elif ch == "[":
                prof_cor += 1
            elif ch == "]":
                prof_cor = max(0, prof_cor - 1)
            elif ch == "(":
                prof_par += 1
            elif ch == ")":
                prof_par = max(0, prof_par - 1)
            elif prof_cor == 0 and prof_par == 0 and expr[i:i + len(op)] == op:
                if op in ("==", "!=") and i + len(op) < n and expr[i + len(op)] == "=":
                    i += 1
                    continue
                izq = _valor_literal_php(expr[:i])
                der = _valor_literal_php(expr[i + len(op):])
                if izq is None or der is None:
                    return None
                _, v1 = izq
                _, v2 = der
                if op == "===":
                    return type(v1) is type(v2) and v1 == v2
                if op == "!==":
                    return not (type(v1) is type(v2) and v1 == v2)
                if op == "==":
                    if isinstance(v1, bool) or isinstance(v2, bool):
                        return bool(v1) == bool(v2)
                    if v1 is None or v2 is None:
                        return v1 is None and v2 is None
                    if isinstance(v1, int) and isinstance(v2, str):
                        try:
                            return v1 == int(v2)
                        except ValueError:
                            return False
                    if isinstance(v1, str) and isinstance(v2, int):
                        try:
                            return int(v1) == v2
                        except ValueError:
                            return False
                    return v1 == v2
                if op == "!=":
                    eq = _evaluar_comparacion_literal(f"{expr[:i]} == {expr[i + len(op):]}")
                    return None if eq is None else (not eq)
                if isinstance(v1, int) and isinstance(v2, int):
                    if op == "<":
                        return v1 < v2
                    if op == "<=":
                        return v1 <= v2
                    if op == ">":
                        return v1 > v2
                    if op == ">=":
                        return v1 >= v2
                return None
            i += 1
    return None


def _interpretar_booleano_php(expr):
    """Evalúa expresiones PHP estáticas y devuelve `True`, `False`, o `None` si son dinámicas."""
    if expr is None:
        return None
    s = expr.strip()
    if not s:
        return None

    ternario = _dividir_ternario_nivel_superior(s)
    if ternario is not None:
        cond_expr, t_expr, f_expr = ternario
        cond_val = _interpretar_booleano_php(cond_expr)
        if cond_val is None:
            return None
        return _interpretar_booleano_php(t_expr if cond_val else f_expr)

    if s.startswith("(") and s.endswith(")"):
        interior, fin_idx = _extraer_bloque_balanceado(s, 0, "(", ")")
        if fin_idx == len(s) - 1 and interior is not None:
            return _interpretar_booleano_php(interior)

    comp = _evaluar_comparacion_literal(s)
    if comp is not None:
        return comp

    tokens = []
    i = 0
    n = len(s)
    while i < n:
        if s[i].isspace():
            i += 1
            continue
        if s[i:i + 2] in ("&&", "||"):
            tokens.append(s[i:i + 2])
            i += 2
            continue
        if s[i] in ("!", "(", ")"):
            tokens.append(s[i])
            i += 1
            continue
        if s[i] in ("'", '"'):
            q = s[i]
            j = i + 1
            chars = []
            while j < n:
                if s[j] == "\\" and j + 1 < n:
                    chars.append(s[j + 1])
                    j += 2
                    continue
                if s[j] == q:
                    break
                chars.append(s[j])
                j += 1
            if j >= n or s[j] != q:
                return None
            val_str = "".join(chars)
            tokens.append(False if val_str in ("", "0") else True)
            i = j + 1
            continue
        m = re.match(r"[A-Za-z0-9_]+", s[i:])
        if not m:
            return None
        lit = m.group(0).lower()
        if lit == "true":
            tokens.append(True)
        elif lit in ("false", "null", "0"):
            tokens.append(False)
        elif lit == "1":
            tokens.append(True)
        elif lit == "and":
            tokens.append("&&")
        elif lit == "or":
            tokens.append("||")
        else:
            return None
        i += len(m.group(0))

    pos = 0

    def parse_or():
        nonlocal pos
        val = parse_and()
        if val is None:
            return None
        while pos < len(tokens) and tokens[pos] == "||":
            pos += 1
            rhs = parse_and()
            if rhs is None:
                return None
            val = val or rhs
        return val

    def parse_and():
        nonlocal pos
        val = parse_not()
        if val is None:
            return None
        while pos < len(tokens) and tokens[pos] == "&&":
            pos += 1
            rhs = parse_not()
            if rhs is None:
                return None
            val = val and rhs
        return val

    def parse_not():
        nonlocal pos
        if pos < len(tokens) and tokens[pos] == "!":
            pos += 1
            sub = parse_not()
            return None if sub is None else (not sub)
        return parse_atom()

    def parse_atom():
        nonlocal pos
        if pos >= len(tokens):
            return None
        tok = tokens[pos]
        if isinstance(tok, bool):
            pos += 1
            return tok
        if tok == "(":
            pos += 1
            sub = parse_or()
            if sub is None or pos >= len(tokens) or tokens[pos] != ")":
                return None
            pos += 1
            return sub
        return None

    res = parse_or()
    if res is None or pos != len(tokens):
        return None
    return res


def _extraer_literal_cadena_php(expr):
    if not isinstance(expr, str):
        return None
    lit = _valor_literal_php(expr)
    if lit is not None and isinstance(lit[1], str):
        return lit[1]
    return None


def _extraer_entero_php(expr):
    if not isinstance(expr, str):
        return None
    s = expr.strip()
    if re.fullmatch(r"\d+", s):
        return int(s)
    return None


def _quitar_clave_php_prefijo(texto):
    """Si `texto` comienza con `clave => valor` en nivel superior, devuelve solo `valor`."""
    s = texto.strip()
    prof_cor = prof_par = 0
    in_str = None
    i = 0
    n = len(s)
    while i < n:
        ch = s[i]
        if in_str is not None:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == in_str:
                in_str = None
            i += 1
            continue
        if ch in ("'", '"'):
            in_str = ch
        elif ch == "[":
            prof_cor += 1
        elif ch == "]":
            prof_cor = max(0, prof_cor - 1)
        elif ch == "(":
            prof_par += 1
        elif ch == ")":
            prof_par = max(0, prof_par - 1)
        elif s[i:i + 2] == "=>" and prof_cor == 0 and prof_par == 0:
            clave = s[:i].strip()
            if re.fullmatch(r"[+-]?\d+", clave) or _extraer_literal_cadena_php(clave) is not None:
                return s[i + 2:].strip()
            return s
        i += 1
    return s


def _parsear_asociativo_php(cuerpo):
    campos = {}
    for item in _dividir_elementos_nivel_superior(cuerpo):
        prof_cor = prof_par = 0
        in_str = None
        sep = -1
        i = 0
        n = len(item)
        while i < n:
            ch = item[i]
            if in_str is not None:
                if ch == "\\" and i + 1 < n:
                    i += 2
                    continue
                if ch == in_str:
                    in_str = None
                i += 1
                continue
            if ch in ("'", '"'):
                in_str = ch
            elif ch == "[":
                prof_cor += 1
            elif ch == "]":
                prof_cor = max(0, prof_cor - 1)
            elif ch == "(":
                prof_par += 1
            elif ch == ")":
                prof_par = max(0, prof_par - 1)
            elif item[i:i + 2] == "=>" and prof_cor == 0 and prof_par == 0:
                sep = i
                break
            i += 1
        if sep == -1:
            continue
        k = _extraer_literal_cadena_php(item[:sep])
        if k is not None:
            campos[k] = item[sep + 2:].strip()
    return campos


def _parsear_valor_php(expr):
    """Convierte un valor PHP estático (escalar o array `[...]` / `array(...)`) a tipos Python."""
    if not isinstance(expr, str):
        return None
    s = expr.strip()
    if not s:
        return None

    lit = _valor_literal_php(s)
    if lit is not None:
        return lit[1]

    interior = None
    if s.startswith("[") and s.endswith("]"):
        bloque, fin = _extraer_bloque_balanceado(s, 0, "[", "]")
        if fin == len(s) - 1:
            interior = bloque
    elif re.match(r"^array\s*\(", s) and s.endswith(")"):
        idx_ap = s.find("(")
        bloque, fin = _extraer_bloque_balanceado(s, idx_ap, "(", ")")
        if fin == len(s) - 1:
            interior = bloque

    if interior is None:
        return None

    elementos = _dividir_elementos_nivel_superior(interior)
    if not elementos:
        return []

    asoc = _parsear_asociativo_php(interior)
    if asoc:
        return {k: _parsear_valor_php(v) for k, v in asoc.items()}

    return [_parsear_valor_php(_quitar_clave_php_prefijo(el)) for el in elementos]


def _normalizar_filtros_php(expr):
    """Normaliza bloques PHP `include` / `exclude` en una lista de dicts `{filterType, values, name}`."""
    parsed = _parsear_valor_php(expr)
    if not isinstance(parsed, list):
        return []
    filtros = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        ftype_raw = item.get("filterType") or item.get("type")
        if not isinstance(ftype_raw, str) or not ftype_raw.strip():
            continue
        vals_raw = item.get("values")
        if isinstance(vals_raw, list):
            vals = [v for v in vals_raw if v is not None]
        elif vals_raw is not None:
            vals = [vals_raw]
        else:
            vals = []
        filtro = {
            "filterType": ftype_raw.strip().lower(),
            "values": vals,
        }
        if isinstance(item.get("name"), str) and item["name"].strip():
            filtro["name"] = item["name"].strip()
        filtros.append(filtro)
    return filtros


def _normalizar_reglas_texto_php(expr):
    """Extrae una lista de cadenas limpias desde `'rules' => [...]`."""
    parsed = _parsear_valor_php(expr)
    if not isinstance(parsed, list):
        return []
    reglas = []
    for item in parsed:
        if isinstance(item, str) and item.strip():
            reglas.append(item.strip())
    return reglas


def parsear_formats_php(contenido_php):
    """Parsea `$formats = [ ... ];` de PvPoke y devuelve la lista de formatos normalizados."""
    return parsear_formats_php_con_avisos(contenido_php)["formatos"]


def parsear_formats_php_con_avisos(contenido_php):
    """Parsea `formats.php` y devuelve formatos, copas activas detectadas, dinámicas y avisos."""
    if not isinstance(contenido_php, str) or not contenido_php.strip():
        return {
            "formatos": [],
            "copas_activas": [],
            "dinamicas": [],
            "avisos": ["formats.php está vacío o no es texto."],
            "valido": False,
        }

    limpio = _limpiar_comentarios_php(contenido_php)
    m = re.search(r"\$formats\s*=\s*(?:\[|array\s*\()", limpio)
    if not m:
        return {
            "formatos": [],
            "copas_activas": [],
            "dinamicas": [],
            "avisos": ["No se encontró la definición `$formats = [...]` en formats.php."],
            "valido": False,
        }

    idx_apertura = m.end() - 1
    abre = limpio[idx_apertura]
    cierra = "]" if abre == "[" else ")"
    bloque_formats, _ = _extraer_bloque_balanceado(limpio, idx_apertura, abre, cierra)
    if bloque_formats is None:
        return {
            "formatos": [],
            "copas_activas": [],
            "dinamicas": [],
            "avisos": ["No se pudo cerrar el bloque `$formats` en formats.php (sintaxis truncada)."],
            "valido": False,
        }

    formatos = []
    copas_activas = []
    vistas = set()
    dinamicas = []
    dinamicas_vistas = set()
    avisos = []

    for elem in _dividir_elementos_nivel_superior(bloque_formats):
        elem_s = _quitar_clave_php_prefijo(elem).strip()
        if elem_s.startswith("[") and elem_s.endswith("]"):
            interior = elem_s[1:-1]
        elif re.match(r"^array\s*\(", elem_s) and elem_s.endswith(")"):
            interior = elem_s[elem_s.find("(") + 1:-1]
        else:
            continue

        campos = _parsear_asociativo_php(interior)
        cup_raw = _extraer_literal_cadena_php(campos.get("cup", ""))
        if not cup_raw:
            continue
        cup_norm = normalizar_slug_copa(cup_raw)
        if not cup_norm:
            continue

        cp_val = _extraer_entero_php(campos.get("cp", ""))
        title_val = _extraer_literal_cadena_php(campos.get("title", "")) or cup_raw
        meta_val = _extraer_literal_cadena_php(campos.get("meta", ""))
        level_cap = _extraer_entero_php(campos.get("levelCap", ""))

        allow_shadows = (
            _interpretar_booleano_php(campos["allowShadows"])
            if "allowShadows" in campos else None
        )
        allow_megas = (
            _interpretar_booleano_php(campos["allowMegas"])
            if "allowMegas" in campos else None
        )

        rules_list = _normalizar_reglas_texto_php(campos["rules"]) if "rules" in campos else []
        include_list = _normalizar_filtros_php(campos["include"]) if "include" in campos else []
        exclude_list = _normalizar_filtros_php(campos["exclude"]) if "exclude" in campos else []

        show_expr = campos.get("showCup")
        hide_expr = campos.get("hideRankings")
        show_val = True if show_expr is None else _interpretar_booleano_php(show_expr)
        hide_val = False if hide_expr is None else _interpretar_booleano_php(hide_expr)

        es_dinamico = (show_expr is not None and show_val is None) or (hide_expr is not None and hide_val is None)
        slug_pc = f"{cup_norm}_{cp_val}" if cp_val is not None else cup_norm

        if es_dinamico:
            activa = False
            if cup_norm not in _LIGAS_PRINCIPALES and slug_pc not in dinamicas_vistas:
                dinamicas_vistas.add(slug_pc)
                dinamicas.append(slug_pc)
                avisos.append(
                    f"Copa '{slug_pc}' tiene showCup/hideRankings dinámico y no se detecta automáticamente."
                )
        else:
            activa = bool(show_val) and not bool(hide_val)

        formato_info = {
            "cup": cup_norm,
            "cp": cp_val,
            "slug_pc": slug_pc,
            "title": title_val,
            "meta": meta_val,
            "rules": rules_list,
            "include": include_list,
            "exclude": exclude_list,
            "allowShadows": allow_shadows,
            "allowMegas": allow_megas,
            "levelCap": level_cap,
            "showCup": show_val,
            "hideRankings": hide_val,
            "dinamico": es_dinamico,
            "activa": activa,
        }
        formatos.append(formato_info)

        if activa and cup_norm not in _LIGAS_PRINCIPALES and slug_pc not in vistas:
            vistas.add(slug_pc)
            copas_activas.append(slug_pc)

    valido = len(formatos) >= MIN_FORMATOS_PHP
    if not valido:
        avisos.append(
            f"formats.php solo contiene {len(formatos)} formatos válidos (mínimo esperado: {MIN_FORMATOS_PHP})."
        )

    return {
        "formatos": formatos,
        "copas_activas": copas_activas,
        "dinamicas": dinamicas,
        "avisos": avisos,
        "valido": valido,
    }


def resolver_copas_por_rotacion(cfg, ahora_utc=None):
    """Resuelve copas activas desde `copas_activas` (si no está vacía) o `rotacion_copas`."""
    if not isinstance(cfg, dict):
        return []
    manual = cfg.get("copas_activas")
    if isinstance(manual, list) and any(isinstance(x, str) and x.strip() for x in manual):
        return [normalizar_slug_copa(x) for x in manual if isinstance(x, str) and normalizar_slug_copa(x)]

    rotacion = cfg.get("rotacion_copas")
    if not isinstance(rotacion, list) or not rotacion:
        return []

    if ahora_utc is None:
        ahora_utc = datetime.now(timezone.utc)
    elif ahora_utc.tzinfo is None:
        ahora_utc = ahora_utc.replace(tzinfo=timezone.utc)
    else:
        ahora_utc = ahora_utc.astimezone(timezone.utc)

    activas = []
    vistas = set()
    for tramo in rotacion:
        if not isinstance(tramo, dict):
            continue
        ini_raw = str(tramo.get("inicio") or "").strip()
        fin_raw = str(tramo.get("fin") or "").strip()
        if not ini_raw or not fin_raw:
            continue
        try:
            ini_dt = datetime.fromisoformat(ini_raw.replace("Z", "+00:00"))
            fin_dt = datetime.fromisoformat(fin_raw.replace("Z", "+00:00"))
        except ValueError:
            continue
        if ini_dt.tzinfo is None:
            ini_dt = ini_dt.replace(tzinfo=timezone.utc)
        if fin_dt.tzinfo is None:
            fin_dt = fin_dt.replace(tzinfo=timezone.utc)
        if ini_dt.astimezone(timezone.utc) <= ahora_utc < fin_dt.astimezone(timezone.utc):
            for c in (tramo.get("copas") or []):
                if not isinstance(c, str):
                    continue
                slug = normalizar_slug_copa(c)
                if slug and slug not in vistas:
                    vistas.add(slug)
                    activas.append(slug)
    return activas


def _extraer_copas_respaldo(cfg, ignorar_norm, ahora_utc=None):
    raw = resolver_copas_por_rotacion(cfg, ahora_utc=ahora_utc)
    res = []
    vistas = set()
    for slug in raw:
        if not slug or slug in _LIGAS_PRINCIPALES or slug in ignorar_norm or slug in vistas:
            continue
        vistas.add(slug)
        res.append(slug)
    return res, len(res) > 0


def resolver_copas_activas_detallado(cfg, contenido_php=None):
    """Resuelve la lista final de copas activas y metadatos diagnósticos desde `cfg` y `contenido_php`."""
    if not isinstance(cfg, dict):
        raise TypeError("`cfg` debe ser un diccionario.")

    modo = str(cfg.get("modo") or "manual").strip().lower()
    ignorar_raw = cfg.get("ignorar_copas") if isinstance(cfg.get("ignorar_copas"), list) else []
    ignorar_norm = {normalizar_slug_copa(x) for x in ignorar_raw if isinstance(x, str)}

    respaldo, respaldo_disponible = _extraer_copas_respaldo(cfg, ignorar_norm)

    if modo != "auto":
        return {
            "copas": respaldo,
            "formatos": [],
            "uso_respaldo": False,
            "motivo": "modo manual",
            "respaldo_disponible": respaldo_disponible,
            "dinamicas": [],
            "avisos": [],
            "fuente": "manual",
        }

    if not isinstance(contenido_php, str) or not contenido_php.strip():
        return {
            "copas": respaldo,
            "formatos": [],
            "uso_respaldo": True,
            "motivo": "no se proporcionó contenido de formats.php",
            "respaldo_disponible": respaldo_disponible,
            "dinamicas": [],
            "avisos": [],
            "fuente": "respaldo" if respaldo_disponible else "ninguna",
        }

    parsed = parsear_formats_php_con_avisos(contenido_php)
    if not parsed["valido"]:
        motivo = parsed["avisos"][0] if parsed["avisos"] else "formats.php no es válido"
        return {
            "copas": respaldo,
            "formatos": parsed.get("formatos") or [],
            "uso_respaldo": True,
            "motivo": motivo,
            "respaldo_disponible": respaldo_disponible,
            "dinamicas": parsed["dinamicas"],
            "avisos": parsed["avisos"],
            "fuente": "respaldo" if respaldo_disponible else "ninguna",
        }

    copas = []
    vistas = set()
    for c in parsed["copas_activas"]:
        slug = normalizar_slug_copa(c)
        base_cup = re.sub(r"_\d+$", "", slug)
        if not slug or slug in _LIGAS_PRINCIPALES or slug in ignorar_norm or base_cup in ignorar_norm or slug in vistas:
            continue
        vistas.add(slug)
        copas.append(slug)

    dinamicas_filtradas = [
        d for d in parsed["dinamicas"]
        if d not in ignorar_norm and re.sub(r"_\d+$", "", d) not in ignorar_norm
    ]

    return {
        "copas": copas,
        "formatos": parsed["formatos"],
        "uso_respaldo": False,
        "motivo": "ok",
        "respaldo_disponible": respaldo_disponible,
        "dinamicas": dinamicas_filtradas,
        "avisos": parsed["avisos"],
        "fuente": "formats.php",
    }


def resolver_copas_activas_desde_config(cfg, contenido_php=None):
    """Atajo que devuelve únicamente la lista de copas activas resueltas."""
    return resolver_copas_activas_detallado(cfg, contenido_php=contenido_php)["copas"]
