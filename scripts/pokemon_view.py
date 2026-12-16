import html, math

CHART_DEF = {
    "normal": {"fighting": 1.6, "ghost": 0.390625},
    "fire": {"fire": 0.625, "water": 1.6, "grass": 0.625, "ice": 0.625, "ground": 1.6, "bug": 0.625, "rock": 1.6, "steel": 0.625, "fairy": 0.625},
    "water": {"fire": 0.625, "water": 0.625, "electric": 1.6, "grass": 1.6, "ice": 0.625, "steel": 0.625},
    "electric": {"electric": 0.625, "ground": 1.6, "flying": 0.625, "steel": 0.625},
    "grass": {"fire": 1.6, "water": 0.625, "electric": 0.625, "grass": 0.625, "ice": 1.6, "poison": 1.6, "ground": 0.625, "flying": 1.6, "bug": 1.6},
    "ice": {"fire": 1.6, "ice": 0.625, "fighting": 1.6, "rock": 1.6, "steel": 1.6},
    "fighting": {"flying": 1.6, "psychic": 1.6, "bug": 0.625, "rock": 0.625, "dark": 0.625, "fairy": 1.6},
    "poison": {"grass": 0.625, "fighting": 0.625, "poison": 0.625, "ground": 1.6, "psychic": 1.6, "bug": 0.625, "fairy": 0.625},
    "ground": {"water": 1.6, "electric": 0.390625, "grass": 1.6, "ice": 1.6, "poison": 0.625, "rock": 0.625},
    "flying": {"electric": 1.6, "grass": 0.625, "ice": 1.6, "fighting": 0.625, "ground": 0.390625, "bug": 0.625, "rock": 1.6},
    "psychic": {"fighting": 0.625, "psychic": 0.625, "bug": 1.6, "ghost": 1.6, "dark": 1.6},
    "bug": {"fire": 1.6, "grass": 0.625, "fighting": 0.625, "ground": 0.625, "flying": 1.6, "rock": 1.6},
    "rock": {"normal": 0.625, "fire": 0.625, "water": 1.6, "grass": 1.6, "fighting": 1.6, "poison": 0.625, "ground": 1.6, "flying": 0.625, "steel": 1.6},
    "ghost": {"normal": 0.390625, "fighting": 0.390625, "poison": 0.625, "bug": 0.625, "ghost": 1.6, "dark": 1.6},
    "dragon": {"fire": 0.625, "water": 0.625, "electric": 0.625, "grass": 0.625, "ice": 1.6, "dragon": 1.6, "fairy": 1.6},
    "dark": {"fighting": 1.6, "psychic": 0.390625, "bug": 1.6, "ghost": 0.625, "dark": 0.625, "fairy": 1.6},
    "steel": {"normal": 0.625, "fire": 1.6, "grass": 0.625, "ice": 0.625, "fighting": 1.6, "poison": 0.390625, "ground": 1.6, "flying": 0.625, "psychic": 0.625, "bug": 0.625, "rock": 0.625, "dragon": 0.625, "steel": 0.625, "fairy": 0.625},
    "fairy": {"fighting": 0.625, "poison": 1.6, "bug": 0.625, "dragon": 0.390625, "dark": 0.625, "steel": 1.6},
}

def _calc_def(tipos_pk):
    weak, res = [], []
    for atk_t in CHART_DEF:
        m = 1.0
        for def_t in tipos_pk:
            m *= CHART_DEF.get(def_t, {}).get(atk_t, 1.0)
        if m > 1.05:
            weak.append((m, atk_t))
        elif m < 0.95:
            res.append((m, atk_t))
    weak.sort(key=lambda x: (-x[0], x[1]))
    res.sort(key=lambda x: (x[0], x[1]))
    return weak, res

def render_ficha_pokemon(sid, pk_gm, nombre_es, tipos_pk, ba, bd, bh, coste_txt, ap_list, shadow_list, moves_idx, extra_leagues_meta, TIPOS_ES, TIPOS_COLOR, FORMATOS_ES, nombre_especie, limpiar_nombre_ataque, _calcular_rango1_completo, slugs_validos=None):
    h = lambda v: html.escape(str(v), quote=True)
    dex = int(pk_gm.get("dex") or 0)
    dex_txt = f'#{dex:04d}' if dex > 0 else "#0000"
    c1 = TIPOS_COLOR.get(tipos_pk[0], "#3b82f6") if tipos_pk else "#3b82f6"
    c2 = TIPOS_COLOR.get(tipos_pk[1], c1) if len(tipos_pk) > 1 else c1
    tipo_desc = " / ".join(TIPOS_ES.get(t, t.title()) for t in tipos_pk) or "Normal"
    tipos_pills = "".join(f'<span class="pk-tchip" style="--tc:{h(TIPOS_COLOR.get(t, "#888"))}"><i aria-hidden="true"></i>{h(TIPOS_ES.get(t, t))}</span>' for t in tipos_pk)

    all_ap = sorted(ap_list, key=lambda x: (x[1], x[0]))
    sh_sorted = sorted(shadow_list, key=lambda x: (x[2], x[1]))
    sh_sid = sh_sorted[0][0] if sh_sorted else ""
    top_badges = []
    for lg_k, rk, it in all_ap[:2]:
        lg_n = FORMATOS_ES.get(lg_k) or extra_leagues_meta.get(lg_k, {}).get("label") or lg_k
        sc_g = (it.get("sc") or {}).get("general")
        sc_s = f' ({str(sc_g).replace(".", ",")})' if sc_g is not None else ""
        top_badges.append(f'<span class="pk-rank-chip">★ Top #{rk} en {h(lg_n.split(" (")[0])}{h(sc_s)}</span>')
    if not top_badges and sh_sorted:
        _, lg_k, rk, it = sh_sorted[0]
        lg_n = FORMATOS_ES.get(lg_k) or extra_leagues_meta.get(lg_k, {}).get("label") or lg_k
        top_badges.append(f'<span class="pk-rank-chip">★ Top #{rk} Oscuro en {h(lg_n.split(" (")[0])}</span>')

    iv_rows = []
    for cap_lbl, sub_lbl, cap_val in (("Copa Chica", "500 PC", 500), ("Liga Súper", "1500 PC", 1500), ("Liga Ultra", "2500 PC", 2500), ("Liga Master", "Nivel 50", 10000)):
        r1 = _calcular_rango1_completo((ba, bd, bh), cap_val, top=50, min_iv=0)
        if r1:
            lvl_s = str(r1["l"]).replace(".", ",")
            iv_rows.append(f'<div class="pk-iv-row"><div><strong>{h(cap_lbl)}</strong><br><span class="mu">{h(sub_lbl)}</span></div><div style="text-align:right"><strong>#1 IV: {r1["a"]} / {r1["d"]} / {r1["h"]}</strong><br><span class="mu">Nivel {h(lvl_s)} · {r1["cp"]} PC</span></div></div>')
    iv_html = "".join(iv_rows)

    elite_set = {str(m).strip() for m in list(pk_gm.get("eliteMoves") or []) + list(pk_gm.get("legacyMoves") or []) if m}
    fast_pool = [moves_idx[m] for m in (pk_gm.get("fastMoves") or []) if m in moves_idx]
    charged_pool = [moves_idx[m] for m in (pk_gm.get("chargedMoves") or []) if m in moves_idx]

    def _build_moves_col(entries_list):
        rec_f, rec_c = "", set()
        if entries_list:
            top_it = entries_list[0][2] if len(entries_list[0]) == 3 else entries_list[0][3]
            rec_f = (top_it.get("f") or {}).get("n", "")
            rec_c = {m.get("n", "") for m in (top_it.get("m") or []) if isinstance(m, dict)}
        f_out = []
        for fm in sorted(fast_pool, key=lambda m: (0 if limpiar_nombre_ataque(m.get("name") or m.get("moveId", "")) == rec_f else 1)):
            mid = fm.get("moveId", "")
            mnm = limpiar_nombre_ataque(fm.get("name") or mid)
            mt = str(fm.get("type") or "normal").lower()
            u = max(1, round(float(fm.get("cooldown") or 500) / 500.0))
            dpt = f'{(fm.get("power") or 0) / u:.1f}'.replace(".", ",")
            ept = f'{(fm.get("energyGain") or 0) / u:.1f}'.replace(".", ",")
            is_r = (mnm == rec_f)
            leg = ' <span class="pill-legacy">Élite / Legacy</span>' if mid in elite_set else ""
            rec_b = '<span class="pk-tag-rec">Recomendado</span>' if is_r else ""
            f_out.append(f'<div class="pk-mv-item"><div class="pk-mv-top"><div class="pk-mv-main"><strong>{h(mnm)}</strong> <span class="pk-tchip" style="--tc:{h(TIPOS_COLOR.get(mt, "#888"))}"><i aria-hidden="true"></i>{h(TIPOS_ES.get(mt, mt))}</span>{leg}</div>{rec_b}</div><div class="pk-mv-meta">{dpt} DPT · {ept} EPT · {u} {"turno" if u == 1 else "turnos"}</div></div>')
        c_out = []
        for cm in sorted(charged_pool, key=lambda m: (0 if limpiar_nombre_ataque(m.get("name") or m.get("moveId", "")) in rec_c else 1)):
            mid = cm.get("moveId", "")
            mnm = limpiar_nombre_ataque(cm.get("name") or mid)
            mt = str(cm.get("type") or "normal").lower()
            pw = cm.get("power") or 0
            en = cm.get("energy") or 1
            dpe = f'{pw / max(1, en):.2f}'.replace(".", ",")
            is_r = (mnm in rec_c)
            leg = ' <span class="pill-legacy">Ataque de Legado / Élite</span>' if mid in elite_set else ""
            rec_b = '<span class="pk-tag-rec">Recomendado</span>' if is_r else ""
            c_out.append(f'<div class="pk-mv-item"><div class="pk-mv-top"><div class="pk-mv-main"><strong>{h(mnm)}</strong> <span class="pk-tchip" style="--tc:{h(TIPOS_COLOR.get(mt, "#888"))}"><i aria-hidden="true"></i>{h(TIPOS_ES.get(mt, mt))}</span>{leg}</div>{rec_b}</div><div class="pk-mv-meta">{pw} Daño · {en} Energía · {dpe} DPE</div></div>')
        return f'<h3 class="pk-h3">Ataque Rápido</h3>{"".join(f_out) or "<p class=mu>Sin datos</p>"}<div class="pk-div"></div><h3 class="pk-h3">Ataques Cargados</h3>{"".join(c_out) or "<p class=mu>Sin datos</p>"}'

    def _build_roles_col(entries_list):
        rows = []
        for ent in entries_list[:4]:
            lg_k = ent[0] if len(ent) == 3 else ent[1]
            rk = ent[1] if len(ent) == 3 else ent[2]
            it = ent[2] if len(ent) == 3 else ent[3]
            lg_n = FORMATOS_ES.get(lg_k) or extra_leagues_meta.get(lg_k, {}).get("label") or lg_k
            sc = it.get("sc") or {}
            parts = [f'#{rk} General ({str(sc.get("general", "-")).replace(".", ",")})']
            if sc.get("closer") is not None:
                parts.append(f'Cerrador ({str(sc["closer"]).replace(".", ",")})')
            if sc.get("lead") is not None:
                parts.append(f'Lead ({str(sc["lead"]).replace(".", ",")})')
            rows.append(f'<div class="pk-lg-item"><strong>{h(lg_n)}</strong><br><span class="mu">{h(" · ".join(parts))}</span></div>')
        return "".join(rows) or '<p class="mu">Sin clasificaciones activas en esta variante.</p>'

    weak, res = _calc_def(tipos_pk)
    res_chips = "".join(f'<span class="pk-tchip" style="--tc:{h(TIPOS_COLOR.get(t, "#888"))}"><i aria-hidden="true"></i>{h(TIPOS_ES.get(t, t))} (×{f"{m:.2f}".replace(".", ",")})</span>' for m, t in res)
    weak_chips = "".join(f'<span class="pk-tchip" style="--tc:{h(TIPOS_COLOR.get(t, "#888"))}"><i aria-hidden="true"></i>{h(TIPOS_ES.get(t, t))} (×{f"{m:.2f}".replace(".", ",")})</span>' for m, t in weak)
    def_html = f'<h3 class="pk-h3">Fortalezas y Debilidades</h3><div class="mu" style="font-size:.8rem">Resistencias</div><div class="pk-type-chips">{res_chips or "<span class=mu>Ninguna</span>"}</div><div class="mu" style="font-size:.8rem">Debilidades</div><div class="pk-type-chips">{weak_chips or "<span class=mu>Ninguna</span>"}</div>'

    def _build_mu_section(entries_list):
        for ent in entries_list:
            lg_k = ent[0] if len(ent) == 3 else ent[1]
            it = ent[2] if len(ent) == 3 else ent[3]
            mu_map = it.get("mu") if isinstance(it, dict) else None
            if isinstance(mu_map, dict) and mu_map:
                lg_n = FORMATOS_ES.get(lg_k) or extra_leagues_meta.get(lg_k, {}).get("label") or lg_k
                wins = sorted(((o, int(r)) for o, r in mu_map.items() if isinstance(r, (int, float)) and int(r) > 500), key=lambda x: -x[1])[:5]
                losses = sorted(((o, int(r)) for o, r in mu_map.items() if isinstance(r, (int, float)) and int(r) < 500), key=lambda x: x[1])[:5]
                w_li = "".join((f'<li class="pk-mu-li"><a href="/pokemon/{h(o.removesuffix("_shadow").removesuffix("-shadow"))}/" style="text-decoration:none;font-weight:700;color:var(--ink)">{h(nombre_especie(o, o))}</a>' if (slugs_validos is None or o.removesuffix("_shadow").removesuffix("-shadow") in slugs_validos) else f'<li class="pk-mu-li"><strong>{h(nombre_especie(o, o))}</strong>') + f'<span class="pk-tag-rec">1v1: {r}</span></li>' for o, r in wins) or '<li class="pk-mu-li"><span class="mu">Sin victorias destacadas en muestra</span></li>'
                l_li = "".join((f'<li class="pk-mu-li"><a href="/pokemon/{h(o.removesuffix("_shadow").removesuffix("-shadow"))}/" style="text-decoration:none;font-weight:700;color:var(--ink)">{h(nombre_especie(o, o))}</a>' if (slugs_validos is None or o.removesuffix("_shadow").removesuffix("-shadow") in slugs_validos) else f'<li class="pk-mu-li"><strong>{h(nombre_especie(o, o))}</strong>') + f'<span class="ct-badge ct-nerf">1v1: {r}</span></li>' for o, r in losses) or '<li class="pk-mu-li"><span class="mu">Sin derrotas destacadas en muestra</span></li>'
                return f'<section class="pk-card" style="margin-top:16px"><h2>Counters y Emparejamientos Clave ({h(lg_n)})</h2><p class="card-sub">Simulaciones 1v1 con escudos parejos registradas en los rankings de PvPoke.</p><div class="pk-mu-grid"><div><h3 class="pk-h3">Gana contra</h3><ul class="pk-mu-list">{w_li}</ul></div><div><h3 class="pk-h3">Pierde contra</h3><ul class="pk-mu-list">{l_li}</ul></div></div></section>'
        return ""

    count_rows = []
    for fm in fast_pool[:4]:
        g = fm.get("energyGain") or 0
        u = max(1, round(float(fm.get("cooldown") or 500) / 500.0))
        if g <= 0:
            continue
        fm_nom = limpiar_nombre_ataque(fm.get("name") or fm.get("moveId", ""))
        fm_leg = ' <span class="pill-legacy">Élite / Legacy</span>' if fm.get("moveId") in elite_set else ""
        for cm in charged_pool:
            e = cm.get("energy") or 0
            if e <= 0:
                continue
            cm_nom = limpiar_nombre_ataque(cm.get("name") or cm.get("moveId", ""))
            cm_leg = ' <span class="pill-legacy">Élite / Legacy</span>' if cm.get("moveId") in elite_set else ""
            cur_e, cells = 0, []
            for _ in range(3):
                n_f = math.ceil(max(0, e - cur_e) / g)
                cur_e = min(100, cur_e + n_f * g) - e
                cells.append(f'<td>{n_f} ({n_f * u}t)</td>')
            base_rec_f = (all_ap[0][2].get("f") or {}).get("n", "") if all_ap else ""
            base_rec_c = {m.get("n", "") for m in (all_ap[0][2].get("m") or []) if isinstance(m, dict)} if all_ap else set()
            tr_cls = ' class="pk-rec-row"' if (fm_nom == base_rec_f and cm_nom in base_rec_c) else ""
            count_rows.append(f'<tr{tr_cls}><td>{h(fm_nom)}{fm_leg} (+{g}E, {u}t)</td><td>{h(cm_nom)}{cm_leg} ({e}E)</td>{"".join(cells)}</tr>')

    has_sh = bool(sh_sorted)
    sh_btn = f'<button type="button" class="pk-seg-btn" data-pk-toggle="shadow">Oscuro</button>' if has_sh else '<button type="button" class="pk-seg-btn" disabled title="Sin variante Oscura en rankings activos">Oscuro</button>'
    sh_panel = ""
    if has_sh:
        sh_ba, sh_bd = round(ba * 1.2), round(bd * 0.8)
        sh_panel = f'<div data-pk-panel="shadow" hidden><div class="pk-grid-3"><section class="pk-card"><h2>Estadísticas Oscuras (+20 % / −20 %)</h2><p class="card-sub">Ataque efectivo: {sh_ba} · Defensa efectiva: {sh_bd} · PS: {bh}</p><div class="pk-stat-row"><span>Ataque</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(sh_ba / 3))}%"></div></div><strong>{sh_ba}</strong></div><div class="pk-stat-row"><span>Defensa</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(sh_bd / 3))}%"></div></div><strong>{sh_bd}</strong></div><div class="pk-stat-row"><span>PS</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(bh / 4))}%"></div></div><strong>{bh}</strong></div><div class="pk-div"></div><h3 class="pk-h3">IV Óptimos para PvP</h3>{iv_html}</section><section class="pk-card"><h2>Mejores Ataques PvP (Oscuro)</h2><p class="card-sub">Set de Movimientos Recomendado</p>{_build_moves_col(sh_sorted)}</section><section class="pk-card"><h2>Desempeño y Roles (Oscuro)</h2><p class="card-sub">Desempeño por Liga</p>{_build_roles_col(sh_sorted)}<div class="pk-div"></div>{def_html}</section></div>{_build_mu_section(sh_sorted)}</div>'
    pk_js = f'<script>(function(){{var r=document.querySelector(".pk-view");if(!r)return;var bs=[].slice.call(r.querySelectorAll("[data-pk-toggle]")),ps=[].slice.call(r.querySelectorAll("[data-pk-panel]")),ivA=document.getElementById("pk-iv-lnk"),tmA=document.getElementById("pk-tm-lnk");bs.forEach(function(b){{b.addEventListener("click",function(){{var m=b.getAttribute("data-pk-toggle");bs.forEach(function(x){{x.classList.toggle("is-active",x.getAttribute("data-pk-toggle")===m);}});ps.forEach(function(p){{p.hidden=p.getAttribute("data-pk-panel")!==m;}});var id=(m==="shadow"&&"{h(sh_sid)}")?"{h(sh_sid)}":"{h(sid)}";if(ivA)ivA.href="/calculadora-iv/?pokemon="+id;if(tmA)tmA.href="/analizador-equipos/?add="+id;}});}});}})();</script>'
    svg_ball = '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3"/></svg>'
    return (
        f'<article class="view pk-view"><a href="/liga-super/" class="back">← Volver al Ranking</a>'
        f'<header class="pk-hero" style="--t1:{h(c1)};--t2:{h(c2)}"><div class="pk-emblem">{svg_ball}<span class="pk-dex">{h(dex_txt)}</span></div><div><h1>{h(nombre_es)}</h1><p class="pk-sub">{h(dex_txt)} · Tipo {h(tipo_desc)} · 2.º cargado: {h(coste_txt)}</p><div class="pk-meta-row">{tipos_pills}{"".join(top_badges)}</div><div class="pk-actions"><div class="pk-seg" role="group" aria-label="Variante de Pokémon"><button type="button" class="pk-seg-btn is-active" data-pk-toggle="normal">Normal</button>{sh_btn}</div><a id="pk-iv-lnk" href="/calculadora-iv/?pokemon={h(sid)}" class="btn-sm" style="text-decoration:none">Calcular IV →</a><a id="pk-tm-lnk" href="/analizador-equipos/?add={h(sid)}" class="btn-sm" style="text-decoration:none">Añadir al Analizador →</a></div></div></header>'
        f'<div data-pk-panel="normal"><div class="pk-grid-3"><section class="pk-card"><h2>Estadísticas Base y Atributos</h2><p class="card-sub">Ataque: {ba} · Defensa: {bd} · PS: {bh} · Estadísticas Base</p><div class="pk-stat-row"><span>Ataque</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(ba / 3))}%"></div></div><strong>{ba}</strong></div><div class="pk-stat-row"><span>Defensa</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(bd / 3))}%"></div></div><strong>{bd}</strong></div><div class="pk-stat-row"><span>PS</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(bh / 4))}%"></div></div><strong>{bh}</strong></div><div class="pk-div"></div><h3 class="pk-h3">IV Óptimos para PvP</h3>{iv_html}</section><section class="pk-card"><h2>Mejores Ataques PvP</h2><p class="card-sub">Set de Movimientos Recomendado</p>{_build_moves_col(all_ap)}</section><section class="pk-card"><h2>Desempeño y Roles</h2><p class="card-sub">Desempeño por Liga</p>{_build_roles_col(all_ap)}<div class="pk-div"></div>{def_html}</section></div>{_build_mu_section(all_ap)}</div>{sh_panel}'
        + (f'<section class="pk-card" style="margin-top:16px"><h2>Conteo de básicos (tope 100 de energía)</h2><p class="card-sub">Básicos necesarios y turnos para el 1.º, 2.º y 3.º lanzamiento arrastrando energía sobrante.</p><div class="tw" tabindex="0"><table><thead><tr><th>Rápido</th><th>Cargado</th><th>1.º</th><th>2.º</th><th>3.º</th></tr></thead><tbody>{"".join(count_rows)}</tbody></table></div></section>' if count_rows else "")
        + '<section class="pk-card" style="margin-top:16px"><h2>Guías relacionadas</h2><p class="card-sub">Aprende cómo interpretar los IV Rango #1, gestionar escudos y armar equipos competitivos en PvP.</p><div class="pills"><a href="/guias/" class="btn-sm" style="text-decoration:none">Explorar Guías PvP →</a></div></section>'
        + pk_js + '</article>'
    )
