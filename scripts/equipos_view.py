import html

def _h(v):
    return html.escape(str(v or ""), quote=True)

def _base_sid(sid):
    return str(sid or "").removesuffix("_shadow").removesuffix("-shadow")

def _league_label(lg_k, formatos_es, extra_leagues_meta):
    raw = formatos_es.get(lg_k) or (extra_leagues_meta or {}).get(lg_k, {}).get("label") or lg_k
    return str(raw).split(" (")[0]

def _render_curated_card(eq, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque):
    lg_k = str(eq.get("liga") or "super")
    lg_l = _league_label(lg_k, formatos_es, extra_leagues_meta)
    titulo = eq.get("titulo") or "Equipo recomendado"
    estructura = eq.get("estructura") or ""
    perfil = eq.get("perfil") or ""
    desc = eq.get("descripcion") or ""
    coste = eq.get("coste_estimado") or ""
    debilidades = eq.get("debilidades") or ""
    como = eq.get("como_jugarlo") or ""
    no_usar = eq.get("cuando_no_usarlo") or ""
    fecha = eq.get("fecha_actualizacion") or ""
    sustitutos = [str(x) for x in (eq.get("sustitutos") or []) if x]
    amenazas = [str(x) for x in (eq.get("amenazas") or []) if x]
    pokes = [p for p in (eq.get("pokemon") or []) if isinstance(p, dict) and p.get("id")]
    team_ids = [str(p["id"]) for p in pokes]

    badges = [f'<span class="pk-tag-rec">{_h(lg_l)}</span>']
    if estructura:
        badges.append(f'<span class="pk-tchip">{_h(estructura)}</span>')
    if perfil:
        badges.append(f'<span class="pk-tchip">{_h(perfil)}</span>')

    pk_rows = []
    for p in pokes:
        pid = str(p["id"])
        bsid = _base_sid(pid)
        pname = nombre_especie(pid, pid)
        rol = p.get("rol") or ""
        fm = limpiar_nombre_ataque(p["fastMove"]) if p.get("fastMove") else ""
        cms = [limpiar_nombre_ataque(m) for m in (p.get("chargedMoves") or []) if m]
        mv_txt = " / ".join([x for x in ([fm] + cms) if x])
        pk_rows.append(
            f'<div class="pk-cost-item">'
            f'<div class="pk-mv-top"><a href="/pokemon/{_h(bsid)}/" style="text-decoration:none"><strong>{_h(pname)}</strong></a>'
            f'<span class="mu" style="font-size:.78rem">{_h(rol)}</span></div>'
            + (f'<div class="mu" style="font-size:.8rem;margin-top:2px">{_h(mv_txt)}</div>' if mv_txt else "")
            + '</div>'
        )

    extras = []
    if coste:
        extras.append(f'<p style="margin:6px 0 0;font-size:.84rem"><strong>Coste estimado:</strong> {_h(coste)}</p>')
    if sustitutos:
        extras.append(f'<p style="margin:6px 0 0;font-size:.84rem"><strong>Alternativas:</strong> {_h(" · ".join(sustitutos))}</p>')
    if como:
        extras.append(f'<p style="margin:6px 0 0;font-size:.84rem"><strong>Cómo jugarlo:</strong> {_h(como)}</p>')
    if no_usar:
        extras.append(f'<p style="margin:6px 0 0;font-size:.84rem"><strong>Cuándo evitarlo:</strong> {_h(no_usar)}</p>')
    if debilidades or amenazas:
        am_txt = f'Amenazas clave: {", ".join(amenazas)}. ' if amenazas else ""
        extras.append(f'<p class="mu" style="margin:6px 0 0;font-size:.82rem">{_h(am_txt + debilidades)}</p>')

    fecha_html = f'<span class="mu" style="font-size:.76rem">Revisado: {_h(fecha)}</span>' if fecha else ""
    cta = f'<a href="/analizador-equipos/?league={_h(lg_k)}&amp;team={_h(",".join(team_ids))}" class="btn-sm" style="text-decoration:none">Ver amenazas en el Analizador →</a>'

    return (
        f'<article class="pk-team-card" data-eq-league="{_h(lg_k)}">'
        f'<div class="pk-mv-top" style="flex-wrap:wrap;gap:6px"><strong>{_h(titulo)}</strong>'
        f'<div style="display:flex;gap:6px;flex-wrap:wrap">{"".join(badges)}</div></div>'
        + (f'<p class="mu" style="font-size:.84rem;margin:6px 0 10px">{_h(desc)}</p>' if desc else "")
        + f'<div class="pk-cost-grid">{"".join(pk_rows)}</div>'
        + "".join(extras)
        + f'<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:12px">{cta}{fecha_html}</div>'
        + '</article>'
    )

def render_equipos_page(equipos_dest, meta_teams, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque, ts=""):
    curados = [e for e in (equipos_dest or []) if isinstance(e, dict) and len(e.get("pokemon") or []) == 3]
    principales = [e for e in curados if str(e.get("liga") or "") in ("super", "ultra", "master")]
    copas = [e for e in curados if str(e.get("liga") or "") not in ("super", "ultra", "master")]

    main_cards = "".join(_render_curated_card(e, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque) for e in principales)
    cup_cards = "".join(_render_curated_card(e, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque) for e in copas)

    meta_cards = []
    if isinstance(meta_teams, dict):
        for lg_k, lst in meta_teams.items():
            lg_l = _league_label(lg_k, formatos_es, extra_leagues_meta)
            for tm in (lst or [])[:3]:
                ids = [str(x).strip() for x in (tm.get("ids") or []) if x] if isinstance(tm, dict) else []
                if len(ids) != 3:
                    continue
                chips = "".join(
                    f'<a href="/pokemon/{_h(_base_sid(i))}/" class="pk-tchip" style="text-decoration:none">{_h(nombre_especie(i, i))}</a>'
                    for i in ids
                )
                meta_cards.append(
                    f'<div class="pk-team-card"><div class="pk-mv-top"><strong>Trío del meta</strong><span class="pk-tag-rec">{_h(lg_l)}</span></div>'
                    f'<div class="pk-type-chips" style="margin:8px 0">{chips}</div>'
                    f'<a href="/analizador-equipos/?league={_h(lg_k)}&amp;team={_h(",".join(ids))}" class="btn-sm" style="text-decoration:none">Probar en el Analizador →</a></div>'
                )

    sec_principales = (
        f'<section class="pk-card" style="margin-bottom:16px">'
        f'<h2>Ligas principales (Súper, Ultra y Master)</h2>'
        f'<p class="card-sub">Tríos editoriales con roles (Lead, cambio seguro y cerrador), costes estimados y alternativas económicas. Ábrelos en el Analizador para ver las amenazas con los rankings actuales.</p>'
        f'<div class="pk-team-grid">{main_cards}</div></section>'
    ) if main_cards else ""

    sec_copas = (
        f'<section class="pk-card" style="margin-bottom:16px">'
        f'<h2>Copas temáticas y rotativas</h2>'
        f'<p class="card-sub">Configuraciones de referencia para formatos temporales. Revisa siempre la fecha de actualización y la rotación vigente del calendario.</p>'
        f'<div class="pk-team-grid">{cup_cards}</div></section>'
    ) if cup_cards else ""

    sec_meta = (
        f'<section class="pk-card">'
        f'<h2>Tríos recientes del meta (PvPoke)</h2>'
        f'<p class="card-sub">Combinaciones detectadas automáticamente en batallas de entrenamiento de PvPoke.</p>'
        f'<div class="pk-team-grid">{"".join(meta_cards)}</div></section>'
    ) if meta_cards else ""

    fec_txt = f' · Actualizado: <strong>{_h(ts)}</strong>' if ts else ""
    return (
        f'<article class="view pk-view"><a href="/analizador-equipos/" class="back">← Ir al Analizador de Equipos</a>'
        f'<header class="pk-card" style="margin-bottom:16px">'
        f'<h1>Equipos PvP recomendados</h1>'
        f'<p class="card-sub" style="margin-bottom:0">Selección de tríos ABC y ABB para Pokémon GO PvP con explicación de roles, alternativas económicas y enlace directo al Analizador de Equipos{fec_txt}.</p>'
        f'</header>'
        + sec_principales + sec_copas + sec_meta +
        f'</article>'
    )