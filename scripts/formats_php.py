"""Utilidades compartidas para parsear y normalizar `formats.php` de PvPoke."""
from pathlib import Path
import re

MIN_FORMATOS_PHP = 5


class FormatsPhpError(Exception):
    """Error crítico al leer o parsear formats.php de PvPoke."""


def _limpiar_comentarios_php(contenido_php):
    """Elimina comentarios PHP (//, # y /* */) preservando cadenas entrecomilladas."""
    return re.sub(
        r"""('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(?://[^\r\n]*|#[^\r\n]*|/\*[\s\S]*?\*/)""",
        lambda m: m.group(1) if m.group(1) is not None else "",
        contenido_php,
    )


def _encontrar_cierre_delimitador(texto, idx_apertura, char_apertura, char_cierre):
    """Devuelve el índice del delimitador de cierre correspondiente, o -1 si no está balanceado."""
    profundidad = 0
    en_comilla = None
    i = idx_apertura
    n = len(texto)

    while i < n:
        ch = texto[i]
        if en_comilla:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == en_comilla:
                en_comilla = None
            i += 1
            continue

        if ch in ("'", '"'):
            en_comilla = ch
            i += 1
            continue

        if ch == char_apertura:
            profundidad += 1
        elif ch == char_cierre:
            profundidad -= 1
            if profundidad == 0:
                return i
        i += 1

    return -1


def _extraer_cuerpo_formats_php(texto_limpio):
    """Localiza el contenido interno de `$formats = [...]` o `$formats = array(...)`."""
    m_root = re.search(r"\$formats\s*=\s*(?:(?P<br>\[)|array\s*(?P<pa>\())", texto_limpio, re.IGNORECASE)
    if not m_root:
        return None

    if m_root.group("br") is not None:
        idx_apertura = m_root.end("br") - 1
        idx_cierre = _encontrar_cierre_delimitador(texto_limpio, idx_apertura, "[", "]")
    else:
        idx_apertura = m_root.end("pa") - 1
        idx_cierre = _encontrar_cierre_delimitador(texto_limpio, idx_apertura, "(", ")")

    if idx_cierre <= idx_apertura:
        return None
    return texto_limpio[idx_apertura + 1:idx_cierre]


def _extraer_bloques_elemento_php(cuerpo):
    """Extrae los bloques internos de cada entrada de formato dentro del cuerpo de `$formats`."""
    bloques = []
    en_comilla = None
    i = 0
    n = len(cuerpo)

    while i < n:
        ch = cuerpo[i]
        if en_comilla:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == en_comilla:
                en_comilla = None
            i += 1
            continue

        if ch in ("'", '"'):
            en_comilla = ch
            i += 1
            continue

        if ch == "[":
            idx_cierre = _encontrar_cierre_delimitador(cuerpo, i, "[", "]")
            if idx_cierre > i:
                bloques.append(cuerpo[i + 1:idx_cierre])
                i = idx_cierre + 1
                continue
        elif ch == "(":
            j = i - 1
            while j >= 0 and cuerpo[j].isspace():
                j -= 1
            if j >= 4 and cuerpo[j - 4:j + 1].lower() == "array":
                before = j - 5
                if before < 0 or not (cuerpo[before].isalnum() or cuerpo[before] == "_"):
                    idx_cierre = _encontrar_cierre_delimitador(cuerpo, i, "(", ")")
                    if idx_cierre > i:
                        bloques.append(cuerpo[i + 1:idx_cierre])
                        i = idx_cierre + 1
                        continue

        i += 1

    return bloques


def _leer_valor_clave_php(bloque, clave):
    """Lee la expresión asociada a `'clave' => <valor>` respetando anidación y comillas."""
    patron = re.compile(rf"""['"]{re.escape(clave)}['"]\s*=>\s*""", re.IGNORECASE)
    m = patron.search(bloque)
    if not m:
        return None

    inicio = m.end()
    n = len(bloque)
    while inicio < n and bloque[inicio].isspace():
        inicio += 1
    if inicio >= n:
        return None

    prof_cor = 0
    prof_par = 0
    prof_lla = 0
    en_comilla = None
    i = inicio

    while i < n:
        ch = bloque[i]
        if en_comilla:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == en_comilla:
                en_comilla = None
            i += 1
            continue

        if ch in ("'", '"'):
            en_comilla = ch
            i += 1
            continue

        if ch == "[":
            prof_cor += 1
        elif ch == "]":
            if prof_cor > 0:
                prof_cor -= 1
        elif ch == "(":
            prof_par += 1
        elif ch == ")":
            if prof_par > 0:
                prof_par -= 1
        elif ch == "{":
            prof_lla += 1
        elif ch == "}":
            if prof_lla > 0:
                prof_lla -= 1
        elif ch == "," and prof_cor == 0 and prof_par == 0 and prof_lla == 0:
            break

        i += 1

    valor = bloque[inicio:i].strip()
    return valor if valor else None


def _quitar_parentesis_externos(expr):
    """Elimina un par de paréntesis externos solo si envuelven toda la expresión."""
    texto = expr.strip()
    while len(texto) >= 2 and texto.startswith("(") and texto.endswith(")"):
        cierre = _encontrar_cierre_delimitador(texto, 0, "(", ")")
        if cierre == len(texto) - 1:
            texto = texto[1:-1].strip()
        else:
            break
    return texto


def _separar_operadores_logicos_nivel_cero(expr, operador):
    """Divide `expr` por `&&` o `||` únicamente cuando están fuera de paréntesis y comillas."""
    partes = []
    prof_par = 0
    prof_cor = 0
    prof_lla = 0
    en_comilla = None
    inicio = 0
    i = 0
    n = len(expr)
    op_len = len(operador)

    while i < n:
        ch = expr[i]
        if en_comilla:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == en_comilla:
                en_comilla = None
            i += 1
            continue

        if ch in ("'", '"'):
            en_comilla = ch
            i += 1
            continue

        if ch == "(":
            prof_par += 1
        elif ch == ")":
            if prof_par > 0:
                prof_par -= 1
        elif ch == "[":
            prof_cor += 1
        elif ch == "]":
            if prof_cor > 0:
                prof_cor -= 1
        elif ch == "{":
            prof_lla += 1
        elif ch == "}":
            if prof_lla > 0:
                prof_lla -= 1
        elif prof_par == 0 and prof_cor == 0 and prof_lla == 0 and expr[i:i + op_len] == operador:
            partes.append(expr[inicio:i].strip())
            i += op_len
            inicio = i
            continue

        i += 1

    partes.append(expr[inicio:].strip())
    return partes if len(partes) > 1 else None


def _interpretar_booleano_php(expresion):
    """Interpreta booleanos o expresiones booleanas simples en PHP; devuelve `None` si no es resoluble."""
    if not expresion:
        return None
    limpia = _quitar_parentesis_externos(expresion.strip().rstrip(";").strip())
    if not limpia:
        return None

    if limpia.startswith("!"):
        tras_bang = limpia[1:].strip()
        if len(tras_bang) >= 2 and tras_bang.startswith("("):
            sub_val = _interpretar_booleano_php(_quitar_parentesis_externos(tras_bang))
            if sub_val is not None:
                return not sub_val

    ramas_or = _separar_operadores_logicos_nivel_cero(limpia, "||")
    if ramas_or is not None:
        valores_or = [_interpretar_booleano_php(sub) for sub in ramas_or]
        if any(v is None for v in valores_or):
            return None
        return any(valores_or)

    ramas_and = _separar_operadores_logicos_nivel_cero(limpia, "&&")
    if ramas_and is not None:
        valores_and = [_interpretar_booleano_php(sub) for sub in ramas_and]
        if any(v is None for v in valores_and):
            return None
        return all(valores_and)

    baja = limpia.lower()
    if baja == "true":
        return True
    if baja == "false":
        return False

    if re.fullmatch(r"!\s*empty\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE):
        return True
    if re.fullmatch(r"empty\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE):
        return False
    if re.fullmatch(r"!\s*isset\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE):
        return False
    if re.fullmatch(r"isset\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE):
        return True
    if baja in ("null", "0", "''", '""'):
        return False

    return None


def _normalizar_slug_copa(valor):
    """Normaliza un identificador de copa a minúsculas sin espacios internos."""
    return re.sub(r"\s+", "", str(valor or "").strip().lower())


def _extraer_texto_cadena_php(expr):
    if not expr:
        return None
    limpia = expr.strip()
    m = re.fullmatch(r"""['"](.*)['"]""", limpia, re.DOTALL)
    if not m:
        return None
    raw = m.group(1)
    if limpia.startswith("'"):
        return raw.replace("\\\\", "\\").replace("\\'", "'").strip()
    return raw.replace("\\\\", "\\").replace('\\"', '"').replace("\\n", "\n").strip()


def parsear_formats_php(contenido_php):
    """Extrae los bloques de formato desde el array PHP de PvPoke (formats.php)."""
    texto_limpio = _limpiar_comentarios_php(contenido_php)
    cuerpo = _extraer_cuerpo_formats_php(texto_limpio)
    if not cuerpo:
        return []

    bloques = _extraer_bloques_elemento_php(cuerpo)
    formatos = []

    for bloque in bloques:
        raw_cup = _leer_valor_clave_php(bloque, "cup")
        cup_val = _extraer_texto_cadena_php(raw_cup)
        if not cup_val:
            continue

        raw_cp = _leer_valor_clave_php(bloque, "cp")
        cp_val = int(raw_cp) if raw_cp and re.fullmatch(r"\d+", raw_cp) else None

        raw_show = _leer_valor_clave_php(bloque, "showCup")
        raw_hide = _leer_valor_clave_php(bloque, "hideRankings")
        raw_title = _leer_valor_clave_php(bloque, "title") or _leer_valor_clave_php(bloque, "name")
        title_val = _extraer_texto_cadena_php(raw_title)

        formatos.append({
            "cup": cup_val,
            "cp": cp_val,
            "showCup": _interpretar_booleano_php(raw_show),
            "hideRankings": _interpretar_booleano_php(raw_hide),
            "title": title_val,
        })

    return formatos


def cargar_y_validar_formats_php(contenido_o_ruta, min_formatos=MIN_FORMATOS_PHP):
    """
    Lee (si es Path/str de ruta) y parsea formats.php exigiendo un mínimo de entradas.
    Lanza FormatsPhpError si la sintaxis cambió, está vacío o truncado.
    """
    if isinstance(contenido_o_ruta, Path) or (
        isinstance(contenido_o_ruta, str) and "\n" not in contenido_o_ruta and len(contenido_o_ruta) < 512
    ):
        ruta = Path(contenido_o_ruta)
        if not ruta.exists():
            raise FormatsPhpError(f"No existe el archivo {ruta}.")
        try:
            contenido_php = ruta.read_text(encoding="utf-8")
        except OSError as exc:
            raise FormatsPhpError(f"Error de lectura en {ruta.name}: {exc}") from exc
    else:
        contenido_php = str(contenido_o_ruta)

    formatos = parsear_formats_php(contenido_php)
    if not formatos:
        raise FormatsPhpError(
            "No se encontraron entradas válidas en $formats (¿PvPoke cambió la estructura de formats.php?)."
        )
    if len(formatos) < min_formatos:
        raise FormatsPhpError(
            f"Solo se parsearon {len(formatos)} entrada(s) en $formats "
            f"(mínimo esperado: {min_formatos}; archivo truncado o sintaxis modificada)."
        )
    return formatos


def cargar_copas_desde_php(ruta_o_contenido, min_formatos=MIN_FORMATOS_PHP):
    """
    Devuelve `{clave_copa: {"nombre": ..., "cp": ..., "slug": ..., "desc": ...}}`.
    Usa `cup` si es único o `cup_cp` si el mismo `cup` aparece con distintos PCs.
    """
    formatos = cargar_y_validar_formats_php(ruta_o_contenido, min_formatos=min_formatos)
    candidatos = []
    conteo_slug = {}

    for item in formatos:
        slug = _normalizar_slug_copa(item.get("cup"))
        if not slug or slug in ("all", "great", "ultra", "master"):
            continue
        if item.get("showCup") is not True or item.get("hideRankings") is True:
            continue
        cp = item.get("cp")
        cp_int = cp if isinstance(cp, int) and not isinstance(cp, bool) else 1500
        nombre = item.get("title") or item.get("cup") or slug
        candidatos.append((slug, cp_int, nombre))
        conteo_slug[slug] = conteo_slug.get(slug, 0) + 1

    copas = {}
    for slug, cp_int, nombre in candidatos:
        clave = f"{slug}_{cp_int}" if conteo_slug.get(slug, 0) > 1 else slug
        sufijo_cp = f" ({cp_int} PC)" if conteo_slug.get(slug, 0) > 1 and f"{cp_int}" not in nombre else ""
        copas[clave] = {
            "nombre": f"{nombre}{sufijo_cp}",
            "slug": slug,
            "cp": cp_int,
            "desc": f"Copa temática hasta {cp_int} PC",
        }
    return copas