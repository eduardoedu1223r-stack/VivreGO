"""Utilidades compartidas para parsear y normalizar `formats.php` de PvPoke."""
import re

MIN_FORMATOS_PHP = 5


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

    # Evaluar primero `||` (menor precedencia que `&&` en PHP) a nivel superior
    ramas_or = _separar_operadores_logicos_nivel_cero(limpia, "||")
    if ramas_or is not None:
        valores_or = [_interpretar_booleano_php(sub) for sub in ramas_or]
        if any(v is None for v in valores_or):
            return None
        return any(valores_or)

    # Evaluar `&&` a nivel superior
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

    m_not_empty = re.fullmatch(r"!\s*empty\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE)
    if m_not_empty:
        return True

    m_empty = re.fullmatch(r"empty\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE)
    if m_empty:
        return False

    m_not_isset = re.fullmatch(r"!\s*isset\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE)
    if m_not_isset:
        return False

    m_isset = re.fullmatch(r"isset\s*\(\s*\$[a-zA-Z_][a-zA-Z0-9_]*\s*\)", limpia, re.IGNORECASE)
    if m_isset:
        return True

    if baja in ("null", "0", "''", '""'):
        return False

    return None


def _normalizar_slug_copa(valor):
    """Normaliza un identificador de copa a minúsculas sin espacios internos."""
    return re.sub(r"\s+", "", str(valor or "").strip().lower())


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
        if not raw_cup:
            continue
        m_cup = re.fullmatch(r"""['"]([^'"]+)['"]""", raw_cup)
        if not m_cup:
            continue

        raw_cp = _leer_valor_clave_php(bloque, "cp")
        cp_val = int(raw_cp) if raw_cp and re.fullmatch(r"\d+", raw_cp) else None

        raw_show = _leer_valor_clave_php(bloque, "showCup")
        raw_hide = _leer_valor_clave_php(bloque, "hideRankings")

        formatos.append({
            "cup": m_cup.group(1).strip(),
            "cp": cp_val,
            "showCup": _interpretar_booleano_php(raw_show),
            "hideRankings": _interpretar_booleano_php(raw_hide),
        })

    return formatos