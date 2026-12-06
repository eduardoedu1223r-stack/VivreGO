# ==============================================================================
# BLOQUE 1: Reemplazar FORMATOS_ES, FORMATOS_DESC, formatear_titulo_formato
# y construir_textos_formato en build_data.py
# ==============================================================================

FORMATOS_ES = {
    "super": "Liga Super (1500 PC)",
    "ultra": "Liga Ultra (2500 PC)",
    "master": "Liga Master (Sin límite)",
}

FORMATOS_DESC = {
    "super": "Los mejores Pokémon y ataques del meta abierto a 1500 PC.",
    "ultra": "Clasificación y movimientos recomendados hasta 2500 PC.",
    "master": "Clasificación a nivel 50 sin límite de PC.",
}

FORMATOS_META = {
    "mega": {"titulo": "Liga Mega", "resumen": "Permite Pokémon Megaevolucionados en combate."},
    "fantasy": {"titulo": "Copa Fantasía", "resumen": "Solo se permiten Pokémon de tipo Dragón, Hada y Acero."},
    "spring": {"titulo": "Copa Primavera", "resumen": "Solo se permiten Pokémon de tipo Agua, Planta y Hada."},
    "summer": {"titulo": "Copa Verano", "resumen": "Solo se permiten Pokémon de tipo Normal, Fuego, Agua, Planta, Eléctrico y Bicho."},
    "holiday": {"titulo": "Copa Festiva", "resumen": "Solo se permiten Pokémon de tipo Normal, Planta, Eléctrico, Hielo, Volador y Fantasma."},
    "halloween": {"titulo": "Copa Halloween", "resumen": "Solo se permiten Pokémon de tipo Veneno, Bicho, Fantasma, Siniestro y Hada."},
    "love": {"titulo": "Copa Amor", "resumen": "Solo se permiten Pokémon de color rojo o rosa."},
    "catch": {"titulo": "Copa Captura", "resumen": "Solo se permiten Pokémon capturados durante la temporada vigente."},
    "element": {"titulo": "Copa Elemento", "resumen": "Solo se permiten Pokémon de tipo Fuego, Agua y Planta en su primera etapa evolutiva."},
    "little": {"titulo": "Copa Chica", "resumen": "Formato para Pokémon en su primera etapa evolutiva."},
    "jungle": {"titulo": "Copa Jungla", "resumen": "Solo se permiten Pokémon de tipo Normal, Planta, Eléctrico, Veneno, Tierra, Volador, Bicho y Siniestro."},
    "littlejungle": {"titulo": "Copa Jungla Chica", "resumen": "Solo se permiten Pokémon de tipo Normal, Planta, Eléctrico, Veneno, Tierra, Volador, Bicho y Siniestro."},
    "fossil": {"titulo": "Copa Fósil", "resumen": "Solo se permiten Pokémon de tipo Agua, Roca y Acero."},
    "electric": {"titulo": "Copa Eléctrica", "resumen": "Solo se permiten Pokémon de tipo Eléctrico."},
    "psychic": {"titulo": "Copa Psíquica", "resumen": "Solo se permiten Pokémon de tipo Psíquico."},
    "fighting": {"titulo": "Copa Lucha", "resumen": "Solo se permiten Pokémon de tipo Lucha."},
    "flying": {"titulo": "Copa Voladora", "resumen": "Solo se permiten Pokémon de tipo Volador."},
    "sunshine": {"titulo": "Copa Luz Solar", "resumen": "Solo se permiten Pokémon de tipo Normal, Fuego, Planta y Tierra."},
    "color": {"titulo": "Copa Color", "resumen": "Solo se permiten Pokémon de tipo Fuego, Agua, Planta y Eléctrico."},
    "evolution": {"titulo": "Copa Evolución", "resumen": "Solo se permiten Pokémon que ya han evolucionado al menos una vez y aún pueden evolucionar."},
    "willpower": {"titulo": "Copa Voluntad", "resumen": "Solo se permiten Pokémon de tipo Lucha, Psíquico y Siniestro."},
    "retro": {"titulo": "Copa Retro", "resumen": "Solo se permiten los 15 tipos clásicos (sin Acero, Siniestro ni Hada)."},
    "kanto": {"titulo": "Copa Kanto", "resumen": "Solo se permiten Pokémon descubiertos en la región de Kanto (#1–#151)."},
    "johto": {"titulo": "Copa Johto", "resumen": "Solo se permiten Pokémon descubiertos en la región de Johto (#152–#251)."},
    "hoenn": {"titulo": "Copa Hoenn", "resumen": "Solo se permiten Pokémon descubiertos en la región de Hoenn (#252–#386)."},
    "sinnoh": {"titulo": "Copa Sinnoh", "resumen": "Solo se permiten Pokémon descubiertos en la región de Sinnoh (#387–#493)."},
    "hisui": {"titulo": "Copa Hisui", "resumen": "Limitada a Pokémon de Sinnoh y formas descubiertas en Hisui."},
    "galar": {"titulo": "Copa Galar", "resumen": "Solo se permiten Pokémon descubiertos en la región de Galar."},
    "alola": {"titulo": "Copa Alola", "resumen": "Solo se permiten Pokémon descubiertos en la región de Alola."},
    "paldea": {"titulo": "Copa Paldea", "resumen": "Solo se permiten Pokémon descubiertos en la región de Paldea."},
    "premier": {"titulo": "Copa Premier", "resumen": "Formato abierto sin Pokémon Legendarios, Singulares ni Ultraentes."},
    "master_premier": {"titulo": "Liga Master Premier", "resumen": "Sin Pokémon Legendarios, Singulares ni Ultraentes."},
    "ultra_premier": {"titulo": "Liga Ultra Premier", "resumen": "Sin Pokémon Legendarios, Singulares ni Ultraentes."},
    "remix": {"titulo": "Copa Remix", "resumen": "Meta alternativo con los Pokémon más usados vetados."},
    "great_remix": {"titulo": "Liga Super Remix", "resumen": "Meta alternativo con los Pokémon más usados vetados."},
    "ultra_remix": {"titulo": "Liga Ultra Remix", "resumen": "Meta alternativo con los Pokémon más usados vetados."},
    "classic": {"titulo": "Formato Clásico", "resumen": "Solo se permiten Pokémon hasta nivel 40 (sin Caramelos XL)."},
    "master_classic": {"titulo": "Liga Master Clásica", "resumen": "Solo se permiten Pokémon hasta nivel 40 (sin Caramelos XL)."},
    "scroll": {"titulo": "Copa Pergamino", "resumen": "Solo se permiten Pokémon de tipo Agua, Lucha y Siniestro."},
    "archipelago": {"titulo": "Copa Archipiélago", "resumen": "Solo se permiten Pokémon de tipo Agua, Eléctrico, Volador y Dragón."},
    "mountain": {"titulo": "Copa Montaña", "resumen": "Solo se permiten Pokémon de tipo Hielo, Tierra, Roca y Acero."},
    "weather": {"titulo": "Copa Clima", "resumen": "Solo se permiten Pokémon de tipo Fuego, Agua, Hielo y Roca."},
}

TAGS_FORMATO_ES = {
    "mega": "Megaevoluciones",
    "shadow": "Pokémon Oscuros",
    "legendary": "Legendarios",
    "mythical": "Singulares",
    "ultrabeast": "Ultraentes",
    "regional": "formas regionales",
    "starter": "iniciales",
    "baby": "Pokémon bebé",
    "galarian": "formas de Galar",
    "alolan": "formas de Alola",
    "hisuian": "formas de Hisui",
    "paldean": "formas de Paldea",
    "firstevolution": "primera etapa evolutiva",
    "unevolved": "Pokémon sin evolucionar",
}


def _unir_lista_es(items):
    limpios = [str(x).strip() for x in items if str(x).strip()]
    if not limpios:
        return ""
    if len(limpios) == 1:
        return limpios[0]
    return ", ".join(limpios[:-1]) + " y " + limpios[-1]


def _etiqueta_pc(pc):
    if pc is None:
        return ""
    return "Sin límite" if int(pc) >= 10000 else f"{int(pc)} PC"


def formatear_titulo_formato(slug, pc_copa=None):
    if slug in FORMATOS_ES:
        return FORMATOS_ES[slug]

    m = re.match(r"^(.+?)_(\d+)$", slug)
    if m:
        base, pc_str = m.group(1), m.group(2)
        pc_num = int(pc_str)
    else:
        base, pc_num = slug, pc_copa

    meta = FORMATOS_META.get(slug) or FORMATOS_META.get(base)
    if meta and meta.get("titulo"):
        base_titulo = meta["titulo"]
    else:
        palabras = [w.capitalize() for w in base.split("_") if w]
        base_titulo = " ".join(palabras) if palabras else slug

    if pc_num is not None:
        return f"{base_titulo} ({_etiqueta_pc(pc_num)})"
    return base_titulo


def _traducir_filtros_formato(filtros, es_exclusion=False):
    frases = []
    for flt in filtros or []:
        if not isinstance(flt, dict):
            continue
        ftype = str(flt.get("filterType") or "").lower()
        vals = flt.get("values") or []
        if not vals:
            continue

        if ftype == "type":
            tipos_es = [TIPOS_ES.get(str(v).lower(), str(v).capitalize()) for v in vals]
            lista = _unir_lista_es(tipos_es)
            if es_exclusion:
                frases.append(f"Excluye Pokémon de tipo {lista}.")
            else:
                frases.append(f"Solo se permiten Pokémon de tipo {lista}.")

        elif ftype == "tag":
            etiquetas = [TAGS_FORMATO_ES.get(str(v).lower(), str(v)) for v in vals]
            lista = _unir_lista_es(etiquetas)
            if es_exclusion:
                frases.append(f"No permite {lista}.")
            else:
                frases.append(f"Permite {lista}.")

        elif ftype in ("generation", "gen"):
            gens = [f"Gen {v}" if str(v).isdigit() else str(v).capitalize() for v in vals]
            lista = _unir_lista_es(gens)
            if es_exclusion:
                frases.append(f"Excluye Pokémon de {lista}.")
            else:
                frases.append(f"Limitado a {lista}.")

        elif ftype == "dex":
            rangos = [str(v) for v in vals]
            if es_exclusion:
                frases.append(f"Excluye rango de Pokédex {', '.join(rangos)}.")
            else:
                frases.append(f"Rango de Pokédex {', '.join(rangos)}.")

        elif ftype == "id" and es_exclusion:
            if len(vals) <= 6:
                nombres = [nombre_especie(str(v)) for v in vals]
                frases.append(f"Baneados: {_unir_lista_es(nombres)}.")
            else:
                frases.append("Incluye lista de Pokémon más usados baneados.")

    return frases


def _traducir_reglas_texto_en(rules):
    frases = []
    for r in rules or []:
        txt = str(r or "").strip()
        if not txt:
            continue
        low = txt.lower()
        if "cp limit" in low or "no cp limit" in low or "at or below" in low:
            continue
        if "mega pokémon are allowed" in low or "mega pokemon are allowed" in low:
            frases.append("Permite Megaevoluciones.")
        elif "mega pokémon are not allowed" in low or "mega pokemon are not allowed" in low:
            frases.append("No permite Megaevoluciones.")
        elif "shadow pokémon are not allowed" in low or "shadow pokemon are not allowed" in low:
            frases.append("No permite Pokémon Oscuros.")
        elif "shadow pokémon are allowed" in low or "shadow pokemon are allowed" in low:
            frases.append("Permite Pokémon Oscuros.")
        elif "legendary, mythical, and mega" in low and "not allowed" in low:
            frases.append("No permite Legendarios, Singulares ni Megaevoluciones.")
        elif "legendary and mythical" in low and "not allowed" in low:
            frases.append("No permite Legendarios ni Singulares.")
        elif m := re.search(r"only\s+(.+?)-type\s+pok[eé]mon\s+are\s+eligible", low):
            raw_types = re.split(r",|\band\b", m.group(1))
            tipos_es = [TIPOS_ES.get(t.strip(), t.strip().capitalize()) for t in raw_types if t.strip()]
            if tipos_es:
                frases.append(f"Solo se permiten Pokémon de tipo {_unir_lista_es(tipos_es)}.")
    return frases


def construir_textos_formato(slug, pc_copa=None, *, es_copa=False, activa=True, info_formato=None):
    if slug in FORMATOS_ES and slug in FORMATOS_DESC:
        return FORMATOS_ES[slug], FORMATOS_DESC[slug]

    titulo = formatear_titulo_formato(slug, pc_copa=pc_copa)
    base_slug = re.sub(r"_\d+$", "", slug)
    meta = FORMATOS_META.get(slug) or FORMATOS_META.get(base_slug) or {}
    info = info_formato or {}

    partes = []
    pc_efectivo = pc_copa if pc_copa is not None else info.get("cp")
    if pc_efectivo is not None:
        if int(pc_efectivo) >= 10000:
            partes.append("Formato sin límite de PC.")
        else:
            partes.append(f"Formato hasta {int(pc_efectivo)} PC.")

    if info.get("allowMegas") is True:
        partes.append("Permite Megaevoluciones.")
    elif info.get("allowMegas") is False:
        partes.append("No permite Megaevoluciones.")

    if info.get("allowShadows") is False:
        partes.append("No permite Pokémon Oscuros.")

    if info.get("levelCap"):
        partes.append(f"Nivel máximo {int(info['levelCap'])}.")

    reglas_filtros = []
    reglas_filtros.extend(_traducir_filtros_formato(info.get("include"), es_exclusion=False))
    reglas_filtros.extend(_traducir_filtros_formato(info.get("exclude"), es_exclusion=True))
    if not reglas_filtros:
        reglas_filtros.extend(_traducir_reglas_texto_en(info.get("rules")))

    if reglas_filtros:
        partes.extend(reglas_filtros)
    elif meta.get("resumen"):
        partes.append(meta["resumen"])
    else:
        partes.append("Restricciones según reglas oficiales de PvPoke.")

    if not activa:
        partes.append("Formato de temporada anterior.")

    # Eliminar frases duplicadas manteniendo el orden
    vistas = set()
    finales = []
    for p in partes:
        if p and p not in vistas:
            vistas.add(p)
            finales.append(p)

    return titulo, " ".join(finales)


# ==============================================================================
# BLOQUE 2: Dentro de build(), reemplazar descubrimiento de rankings_root
# ==============================================================================

    # Indexar metadatos de formatos desde formats.php y gamemaster.json -> formats
    info_formatos_php = {}
    for fmt_item in res_copas.get("formatos") or []:
        if not isinstance(fmt_item, dict):
            continue
        s_pc = fmt_item.get("slug_pc")
        c_base = fmt_item.get("cup")
        if s_pc:
            info_formatos_php[s_pc] = fmt_item
        if c_base and c_base not in info_formatos_php:
            info_formatos_php[c_base] = fmt_item

    for gm_fmt in gm.get("formats") or []:
        if not isinstance(gm_fmt, dict):
            continue
        c_base = _normalizar_slug_copa(gm_fmt.get("cup") or "")
        cp_gm = gm_fmt.get("cp")
        if not c_base:
            continue
        s_pc = f"{c_base}_{int(cp_gm)}" if isinstance(cp_gm, int) else c_base
        prev = dict(info_formatos_php.get(s_pc) or info_formatos_php.get(c_base) or {})
        for k_merge in ("include", "exclude", "rules", "allowShadows", "allowMegas", "levelCap", "cp"):
            if gm_fmt.get(k_merge) and not prev.get(k_merge):
                prev[k_merge] = gm_fmt[k_merge]
        info_formatos_php[s_pc] = prev
        if c_base not in info_formatos_php:
            info_formatos_php[c_base] = prev

    copas_activas_norm = {_normalizar_slug_copa(c) for c in (res_copas.get("copas") or []) if c}

    rankings_root = Path(src_dir) / "rankings"
    copas_en_disco = {}  # clave_copa -> (carpeta, pc_copa, ruta_rk, ruta_tr, es_activa, slug_base)
    if rankings_root.is_dir():
        for carpeta in sorted(rankings_root.iterdir()):
            if not carpeta.is_dir() or carpeta.name == "all":
                continue
            slug_limpio = _normalizar_slug_copa(carpeta.name)
            if not slug_limpio or slug_limpio in LIGAS_PRINCIPALES:
                continue

            disponibles = []
            for pc in PC_SOPORTADOS:
                cand_rk = carpeta / "overall" / f"rankings-{pc}.json"
                if cand_rk.is_file():
                    cand_tr = carpeta / "top-roles" / f"top-roles-{pc}.json"
                    disponibles.append((pc, cand_rk, cand_tr if cand_tr.is_file() else None))

            if not disponibles:
                continue

            pcs_en_formats = {
                f.get("cp")
                for f in (res_copas.get("formatos") or [])
                if f.get("cup") == slug_limpio and f.get("cp") is not None
            }
            tiene_multi_pc = len(disponibles) > 1 or len(pcs_en_formats) > 1
            tiene_activas_con_pc = any(f"{slug_limpio}_{pc_x}" in copas_activas_norm for pc_x in PC_SOPORTADOS)

            for pc_copa, ruta_rk, ruta_tr in disponibles:
                slug_pc = slug_limpio if slug_limpio.endswith(f"_{pc_copa}") else f"{slug_limpio}_{pc_copa}"
                clave_copa = slug_pc if tiene_multi_pc else slug_limpio

                if slug_pc in copas_activas_norm:
                    es_activa = True
                elif slug_limpio in copas_activas_norm and not tiene_activas_con_pc:
                    # Respaldo en config.json sin sufijo de PC (ej. "mega")
                    es_activa = True
                else:
                    es_activa = False

                copas_en_disco[clave_copa] = (carpeta, pc_copa, ruta_rk, ruta_tr, es_activa, slug_limpio)


# ==============================================================================
# BLOQUE 3: Al construir extra_leagues_meta (copas activas e inactivas)
# ==============================================================================

    info_fmt = info_formatos_php.get(slug_pc) or info_formatos_php.get(slug) or info_formatos_php.get(slug_base)
    titulo_copa, desc_copa = construir_textos_formato(
        slug, pc_copa, es_copa=True, activa=es_activa, info_formato=info_fmt
    )
