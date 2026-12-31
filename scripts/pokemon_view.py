from pogo_calc import calcular_coste_mejora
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

_CAP_LIGA = {"little": 500, "super": 1500, "ultra": 2500, "master": 10000}

def _fmt_num(v):
    return f"{int(v):,}".replace(",", ".")

def _deducir_rol_pvp(sc):
    if not isinstance(sc, dict):
        return "Versátil"
    cands = [(float(sc[k]), lbl) for k, lbl in (("lead", "Inicio (Lead)"), ("closer", "Cerrador (Closer)"), ("switch", "Cambio seguro (Safe Swap)"), ("charger", "Presión de escudos (Charger)")) if isinstance(sc.get(k), (int, float))]
    return max(cands, key=lambda x: x[0])[1] if cands else "Equilibrado"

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

def render_ficha_pokemon(sid, pk_gm, nombre_es, tipos_pk, ba, bd, bh, coste_txt, ap_list, shadow_list, moves_idx, extra_leagues_meta, TIPOS_ES, TIPOS_COLOR, FORMATOS_ES, nombre_especie, limpiar_nombre_ataque, _calcular_rango1_completo, slugs_validos=None, *, equipos_dest=None, meta_teams=None, ts="", pvpoke_meta=None, movimientos_slugs=None):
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
    sh_by_lg = {}
    for _, sh_lg, sh_rk, sh_it in sh_sorted:
        if sh_lg not in sh_by_lg or sh_rk < sh_by_lg[sh_lg][0]:
            sh_by_lg[sh_lg] = (sh_rk, sh_it)
    top_badges, shown_lgs = [], set()
    for lg_k, rk, it in all_ap[:2]:
        shown_lgs.add(lg_k)
        lg_n = FORMATOS_ES.get(lg_k) or extra_leagues_meta.get(lg_k, {}).get("label") or lg_k
        sc_g = (it.get("sc") or {}).get("general")
        sc_s = f' ({str(sc_g).replace(".", ",")})' if sc_g is not None else ""
        sh_s = f' · Osc. #{sh_by_lg[lg_k][0]}' if lg_k in sh_by_lg else ""
        top_badges.append(f'<span class="pk-rank-chip">★ Top #{rk}{sh_s} en {h(lg_n.split(" (")[0])}{h(sc_s)}</span>')
    if sh_sorted and sh_sorted[0][1] not in shown_lgs:
        _, lg_k, rk, it = sh_sorted[0]
        lg_n = FORMATOS_ES.get(lg_k) or extra_leagues_meta.get(lg_k, {}).get("label") or lg_k
        sc_g = (it.get("sc") or {}).get("general")
        sc_s = f' ({str(sc_g).replace(".", ",")})' if sc_g is not None else ""
        top_badges.append(f'<span class="pk-rank-chip">★ Top #{rk} Oscuro en {h(lg_n.split(" (")[0])}{h(sc_s)}</span>')

    iv_rows = []
    for cap_lbl, sub_lbl, cap_val in (("Copa Chica", "500 PC", 500), ("Liga Súper", "1500 PC", 1500), ("Liga Ultra", "2500 PC", 2500), ("Liga Master", "Nivel 50", 10000)):
        r1 = _calcular_rango1_completo((ba, bd, bh), cap_val, top=50, min_iv=0)
        if r1:
            lvl_s = str(r1["l"]).replace(".", ",")
            iv_rows.append(f'<div class="pk-iv-row"><div><strong>{h(cap_lbl)}</strong><br><span class="mu">{h(sub_lbl)}</span></div><div style="text-align:right"><strong>#1 IV: {r1["a"]} / {r1["d"]} / {r1["h"]}</strong><br><span class="mu">Nivel {h(lvl_s)} · {r1["cp"]} PC</span></div></div>')
    iv_html = "".join(iv_rows)
    _cands_best = [(0 if k in ("super", "ultra", "master", "little") else 1, int(rk), k, it, "Normal") for k, rk, it in all_ap] + [(0 if k in ("super", "ultra", "master", "little") else 1, int(rk), k, it, "Oscuro") for _, k, rk, it in sh_sorted]; _cands_best.sort(key=lambda x: (x[0], x[1])); best_lg_k, best_rk, best_it, best_var = (_cands_best[0][2], _cands_best[0][1], _cands_best[0][3], _cands_best[0][4]) if _cands_best else ("super", None, {}, "Normal")
    best_lg_lbl = (FORMATOS_ES.get(best_lg_k) or extra_leagues_meta.get(best_lg_k, {}).get("label") or best_lg_k).split(" (")[0]
    best_cap = _CAP_LIGA.get(best_lg_k) or int((extra_leagues_meta.get(best_lg_k) or {}).get("cp") or 1500)
    r1_best = _calcular_rango1_completo((ba, bd, bh), best_cap, top=50, min_iv=0)
    def _cost_box(mod="normal"):
        if not r1_best: return ""
        tl = float(r1_best["l"]); lt = str(r1_best["l"]).replace(".", ",")
        c20, c1 = calcular_coste_mejora(20, tl, mod), calcular_coste_mejora(1, tl, mod)
        x20 = f' + <strong>{c20["xl"]} XL</strong>' if c20["xl"] > 0 else ""
        x1 = f' + <strong>{c1["xl"]} XL</strong>' if c1["xl"] > 0 else ""
        why = "En Liga Master no hay tope de PC, por lo que <strong>15 / 15 / 15</strong> maximiza el ataque, la defensa y los PS totales." if best_cap >= 10000 else f'Bajo el límite de <strong>{best_cap} PC</strong>, un IV de Ataque bajo ({r1_best["a"]}/{r1_best["d"]}/{r1_best["h"]}) permite alcanzar el <strong>Nivel {h(lt)}</strong> y maximizar el producto de estadísticas (Defensa × PS).'
        return f'<div class="pk-div"></div><h3 class="pk-h3">Por qué estos IV y coste de subida</h3><p class="pk-card-sub" style="margin-bottom:8px">{why}</p><div class="pk-cost-grid"><div class="pk-cost-item"><span class="mu">Desde Nv. 20 → Nv. {h(lt)} ({h(best_lg_lbl)})</span><div><strong>{_fmt_num(c20["dust"])}</strong> polvos · <strong>{_fmt_num(c20["candy"])}</strong> caramelos{x20}</div></div><div class="pk-cost-item"><span class="mu">Desde Nv. 1 (salvaje) → Nv. {h(lt)}</span><div><strong>{_fmt_num(c1["dust"])}</strong> polvos · <strong>{_fmt_num(c1["candy"])}</strong> caramelos{x1}</div></div><div class="pk-cost-item"><span class="mu">2.º ataque cargado</span><div><strong>{h(coste_txt)}</strong></div></div></div>'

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
            f_out.append(f'<div class="pk-mv-item"><div class="pk-mv-top"><div class="pk-mv-main">{f'<a href="/movimientos/{h(mid.lower().replace("_", "-"))}/" class="pk-mv-link">{h(mnm)}</a>' if (mid and (movimientos_slugs is None or mid.lower().replace("_", "-") in movimientos_slugs)) else f'<strong>{h(mnm)}</strong>'} <span class="pk-tchip" style="--tc:{h(TIPOS_COLOR.get(mt, "#888"))}"><i aria-hidden="true"></i>{h(TIPOS_ES.get(mt, mt))}</span>{leg}</div>{rec_b}</div><div class="pk-mv-meta">{dpt} DPT · {ept} EPT · {u} {"turno" if u == 1 else "turnos"}</div></div>')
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
            c_out.append(f'<div class="pk-mv-item"><div class="pk-mv-top"><div class="pk-mv-main">{f'<a href="/movimientos/{h(mid.lower().replace("_", "-"))}/" class="pk-mv-link">{h(mnm)}</a>' if (mid and (movimientos_slugs is None or mid.lower().replace("_", "-") in movimientos_slugs)) else f'<strong>{h(mnm)}</strong>'} <span class="pk-tchip" style="--tc:{h(TIPOS_COLOR.get(mt, "#888"))}"><i aria-hidden="true"></i>{h(TIPOS_ES.get(mt, mt))}</span>{leg}</div>{rec_b}</div><div class="pk-mv-meta">{pw} Daño · {en} Energía · {dpe} DPE</div></div>')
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
        sh_panel = f'<div data-pk-panel="shadow" hidden><div class="pk-grid-3"><section class="pk-card"><h2>Estadísticas Oscuras (+20 % / −20 %)</h2><p class="card-sub">Ataque efectivo: {sh_ba} · Defensa efectiva: {sh_bd} · PS: {bh}</p><div class="pk-stat-row"><span>Ataque</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(sh_ba / 3))}%"></div></div><strong>{sh_ba}</strong></div><div class="pk-stat-row"><span>Defensa</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(sh_bd / 3))}%"></div></div><strong>{sh_bd}</strong></div><div class="pk-stat-row"><span>PS</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(bh / 4))}%"></div></div><strong>{bh}</strong></div><div class="pk-div"></div><h3 class="pk-h3">IV Óptimos para PvP</h3>{iv_html}{_cost_box("shadow")}</section><section class="pk-card"><h2>Mejores Ataques PvP (Oscuro)</h2><p class="card-sub">Set de Movimientos Recomendado</p>{_build_moves_col(sh_sorted)}</section><section class="pk-card"><h2>Desempeño y Roles (Oscuro)</h2><p class="card-sub">Desempeño por Liga</p>{_build_roles_col(sh_sorted)}<div class="pk-div"></div>{def_html}</section></div>{_build_mu_section(sh_sorted)}</div>'
    pk_js = f'<script>(function(){{var r=document.querySelector(".pk-view");if(!r)return;var bs=[].slice.call(r.querySelectorAll("[data-pk-toggle]")),ps=[].slice.call(r.querySelectorAll("[data-pk-panel]")),ivA=document.getElementById("pk-iv-lnk"),tmA=document.getElementById("pk-tm-lnk");bs.forEach(function(b){{b.addEventListener("click",function(){{var m=b.getAttribute("data-pk-toggle");bs.forEach(function(x){{x.classList.toggle("is-active",x.getAttribute("data-pk-toggle")===m);}});ps.forEach(function(p){{p.hidden=p.getAttribute("data-pk-panel")!==m;}});var id=(m==="shadow"&&"{h(sh_sid)}")?"{h(sh_sid)}":"{h(sid)}";if(ivA)ivA.href="/calculadora-iv/?pokemon="+id;if(tmA)tmA.href="/analizador-equipos/?add="+id;}});}});}})();</script>'
    svg_ball = '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h6m6 0h6"/><circle cx="12" cy="12" r="3"/></svg>'

    rol_pvp = _deducir_rol_pvp((best_it or {}).get("sc"))
    rec_f_txt = ((best_it or {}).get("f") or {}).get("n", "")
    rec_c_txt = " / ".join(m.get("n", "") for m in ((best_it or {}).get("m") or []) if isinstance(m, dict) and m.get("n"))
    set_txt = f"{rec_f_txt} + {rec_c_txt}" if rec_f_txt and rec_c_txt else "según cobertura de equipo"
    rk_frase = f'ocupa el puesto <strong>#{best_rk}</strong> ({best_var}) en <strong>{h(best_lg_lbl)}</strong>' if best_rk is not None else f'compite principalmente en <strong>{h(best_lg_lbl)}</strong>'
    req_xl = bool(r1_best and float(r1_best["l"]) > 40)
    xl_frase = f'Requiere inversión de <strong>Caramelos XL</strong> para alcanzar su nivel óptimo ({str(r1_best["l"]).replace(".", ",")}).' if req_xl else "No requiere Caramelos XL para alcanzar su configuración óptima de combate."
    ligas_reutil = len({(ent[0] if len(ent) == 3 else ent[1]) for ent in list(all_ap or []) + list(shadow_list or []) if isinstance(ent, (tuple, list)) and len(ent) >= 3}) or (1 if best_lg_lbl else 0)
    c_num = coste_txt.lower()
    if "10.000" in c_num or "10000" in c_num:
        coste_lvl = "Bajo"
    elif ("100.000" in c_num or "100000" in c_num or "75.000" in c_num or "75000" in c_num) or req_xl:
        coste_lvl = "Alto"
    else:
        coste_lvl = "Medio"
    pts_inv = (2 if (best_rk is not None and best_rk <= 25) else (1 if (best_rk is not None and best_rk <= 75) else 0)) + (1 if coste_lvl == "Bajo" else (-1 if coste_lvl == "Alto" else 0)) + (1 if ligas_reutil >= 3 else 0)
    if pts_inv >= 2:
        inv_veredicto, inv_razon = "Prioridad alta", "Rendimiento alto en ranking con buena relación coste/uso."
    elif pts_inv >= 0:
        inv_veredicto, inv_razon = "Inversión recomendable", "Sólido en su formato; valora el gasto de recursos según tu equipo."
    else:
        inv_veredicto, inv_razon = "Situacional / de copa", "Coste elevado o puesto específico; priorízalo solo si te falta ese rol."
    sh_cmp_html = ''
    if has_sh:
        def _best_lbl(entries, is_sh):
            if not entries:
                return 'sin ranking activo'
            e0 = entries[0]
            lg_k, rk_v = (e0[1], e0[2]) if is_sh else (e0[0], e0[1])
            raw_lbl = FORMATOS_ES.get(lg_k) or extra_leagues_meta.get(lg_k, {}).get('label') or lg_k
            return f'#{rk_v} en {raw_lbl.split(" (")[0]}'
        norm_s = sorted(all_ap, key=lambda x: (0 if x[0] in ('super', 'ultra', 'master', 'little') else 1, x[1]))
        sh_cmp_html = (
            '<div class="pk-div"></div><p class="pk-card-sub" style="margin:0">'
            '<strong>Normal vs. Oscuro:</strong> mejor puesto Normal: '
            f'<strong>{h(_best_lbl(norm_s, False))}</strong> · mejor puesto Oscuro: '
            f'<strong>{h(_best_lbl(sh_sorted, True))}</strong>.</p>'
        )
    tactic_html = f'<section class="pk-card" style="margin-bottom:16px"><h2>Análisis táctico de {h(nombre_es)} en PvP</h2><p class="pk-sub" style="margin-bottom:10px;color:var(--ink)"><strong>{h(nombre_es)}</strong> ({h(tipo_desc)}) {rk_frase}, donde destaca como <strong>{h(rol_pvp)}</strong> con la combinación <strong>{h(set_txt)}</strong>. {xl_frase}</p><div class="pk-tactic-grid"><div class="pk-cost-item"><span class="mu">Mejor liga y puesto</span><div><strong>{h(best_lg_lbl)}</strong>{f" · Top #{best_rk}" if best_rk else ""}</div></div><div class="pk-cost-item"><span class="mu">Rol recomendado</span><div><strong>{h(rol_pvp)}</strong></div></div><div class="pk-cost-item"><span class="mu">Inversión 2.º cargado</span><div><strong>{h(coste_txt)}</strong></div></div></div>{sh_cmp_html}<div class="pk-div"></div><h3 class="pk-h3">¿Merece la pena invertir?</h3><p class="pk-card-sub" style="margin-bottom:8px"><strong>{inv_veredicto}:</strong> {inv_razon} (Coste: <strong>{coste_lvl}{" + XL" if req_xl else ""}</strong> · Presencia: <strong>{ligas_reutil} {"formato" if ligas_reutil == 1 else "formatos"}</strong>).</p></section>' 
    t_ids = {sid}.union({sh_sid} if sh_sid else set())
    t_found, seen_t = [], set()
    for eq in (equipos_dest or []):
        ids = [str(x.get("id") or "").strip() for x in (eq.get("pokemon") or []) if isinstance(x, dict) and x.get("id")] if isinstance(eq, dict) else []
        if len(ids) == 3 and any(i in t_ids for i in ids) and tuple(sorted(ids)) not in seen_t:
            seen_t.add(tuple(sorted(ids))); t_found.append({"liga": str(eq.get("liga") or "super"), "titulo": str(eq.get("titulo") or "Equipo curado"), "desc": str(eq.get("descripcion") or ""), "ids": ids})
    for lg_e, lst_e in (meta_teams.items() if isinstance(meta_teams, dict) else []):
        for eq in (lst_e if isinstance(lst_e, list) else []):
            ids = [str(x).strip() for x in (eq.get("ids") or []) if x] if isinstance(eq, dict) else []
            if len(ids) == 3 and any(i in t_ids for i in ids) and tuple(sorted(ids)) not in seen_t and len(t_found) < 3:
                seen_t.add(tuple(sorted(ids))); lg_n = (FORMATOS_ES.get(lg_e) or extra_leagues_meta.get(lg_e, {}).get("label") or lg_e).split(" (")[0]; t_found.append({"liga": str(lg_e), "titulo": f"Trío competitivo ({lg_n})", "desc": "Combinación registrada en batallas de entrenamiento de PvPoke.", "ids": ids})
    t_cards = []
    for tm in t_found[:3]:
        lg_l = (FORMATOS_ES.get(tm["liga"]) or extra_leagues_meta.get(tm["liga"], {}).get("label") or tm["liga"]).split(" (")[0]
        mates = "".join(f'<a href="/pokemon/{h(i.removesuffix("_shadow").removesuffix("-shadow"))}/" class="pk-tchip" style="text-decoration:none">{h(nombre_especie(i, i))}</a>' if (slugs_validos is None or i.removesuffix("_shadow").removesuffix("-shadow") in slugs_validos) else f'<span class="pk-tchip">{h(nombre_especie(i, i))}</span>' for i in tm["ids"])
        dsc = f'<p class="mu" style="font-size:.82rem;margin:0 0 10px">{h(tm["desc"])}</p>' if tm["desc"] else ""
        t_cards.append(f'<div class="pk-team-card"><div class="pk-mv-top"><strong>{h(tm["titulo"])}</strong><span class="pk-tag-rec">{h(lg_l)}</span></div><div class="pk-type-chips" style="margin:8px 0">{mates}</div>{dsc}<a href="/analizador-equipos/?league={h(tm["liga"])}&team={h(",".join(tm["ids"]))}" class="btn-sm" style="text-decoration:none">Probar trío en el Analizador →</a></div>')
    teams_html = f'<section class="pk-card" style="margin-top:16px"><h2>Equipos recomendados con {h(nombre_es)}</h2><p class="card-sub">Tríos verificados donde encaja {h(nombre_es)}. Ábrelos directamente en el Analizador de Equipos para simular coberturas y amenazas.</p><div class="pk-team-grid">{"".join(t_cards)}</div></section>' if t_cards else ""
    sha_t = f' (PvPoke #{str(pvpoke_meta["commit_sha"])[:7]})' if (isinstance(pvpoke_meta, dict) and pvpoke_meta.get("commit_sha") and pvpoke_meta.get("commit_sha") != "desconocido") else ""
    fec_t = f' · Actualizado: <strong>{h(ts)}</strong>' if ts else ""
    source_html = f'<section class="pk-card" style="margin-top:16px"><h2>Herramientas y fuente de datos</h2><p class="card-sub">Conecta esta ficha con el resto de herramientas de VivreGO o revisa las guías de estrategia PvP.</p><div class="pills"><a href="/calculadora-iv/?pokemon={h(sid)}" class="btn-sm" style="text-decoration:none">Calculadora IV de {h(nombre_es)}</a><a href="/analizador-equipos/?add={h(sid)}" class="btn-sm" style="text-decoration:none">Simular en Analizador</a><a href="/comparador/" class="btn-sm" style="text-decoration:none">Comparador A vs B</a><a href="/movimientos/" class="btn-sm" style="text-decoration:none">Catálogo de Movimientos</a><a href="/guias/" class="btn-sm" style="text-decoration:none">Guías PvP</a></div><p class="pk-source-note">Fuente: simulaciones y rankings de PvPoke{h(sha_t)} + estadísticas base de Game Master{fec_t}. Disponibilidad en juego (spawns salvajes, huevos, incursiones o eventos activos) no incluida por falta de feed público oficial.</p></section>'
    return (
        f'<article class="view pk-view"><a href="/liga-super/" class="back">← Volver al Ranking</a>'
        f'<header class="pk-hero" style="--t1:{h(c1)};--t2:{h(c2)}"><div class="pk-emblem">{svg_ball}<span class="pk-dex">{h(dex_txt)}</span></div><div><h1>{h(nombre_es)}</h1><p class="pk-sub">{h(dex_txt)} · Tipo {h(tipo_desc)} · 2.º cargado: {h(coste_txt)}</p><div class="pk-meta-row">{tipos_pills}{"".join(top_badges)}</div><div class="pk-actions"><div class="pk-seg" role="group" aria-label="Variante de Pokémon"><button type="button" class="pk-seg-btn is-active" data-pk-toggle="normal">Normal</button>{sh_btn}</div><a id="pk-iv-lnk" href="/calculadora-iv/?pokemon={h(sid)}" class="btn-sm" style="text-decoration:none">Calcular IV →</a><a id="pk-tm-lnk" href="/analizador-equipos/?add={h(sid)}" class="btn-sm" style="text-decoration:none">Añadir al Analizador →</a></div></div></header>'
        + tactic_html +
        f'<div data-pk-panel="normal"><div class="pk-grid-3"><section class="pk-card"><h2>Estadísticas Base y Atributos</h2><p class="card-sub">Ataque: {ba} · Defensa: {bd} · PS: {bh} · Estadísticas Base</p><div class="pk-stat-row"><span>Ataque</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(ba / 3))}%"></div></div><strong>{ba}</strong></div><div class="pk-stat-row"><span>Defensa</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(bd / 3))}%"></div></div><strong>{bd}</strong></div><div class="pk-stat-row"><span>PS</span><div class="pk-bar-track"><div class="pk-bar-fill" style="width:{min(100, round(bh / 4))}%"></div></div><strong>{bh}</strong></div><div class="pk-div"></div><h3 class="pk-h3">IV Óptimos para PvP</h3>{iv_html}{_cost_box("normal")}</section><section class="pk-card"><h2>Mejores Ataques PvP</h2><p class="card-sub">Set de Movimientos Recomendado</p>{_build_moves_col(all_ap)}</section><section class="pk-card"><h2>Desempeño y Roles</h2><p class="card-sub">Desempeño por Liga</p>{_build_roles_col(all_ap)}<div class="pk-div"></div>{def_html}</section></div>{_build_mu_section(all_ap)}</div>{sh_panel}'
        + (f'<section class="pk-card" style="margin-top:16px"><h2>Conteo de básicos (tope 100 de energía)</h2><p class="card-sub">Básicos necesarios y turnos para el 1.º, 2.º y 3.º lanzamiento arrastrando energía sobrante.</p><div class="tw" tabindex="0"><table><thead><tr><th>Rápido</th><th>Cargado</th><th>1.º</th><th>2.º</th><th>3.º</th></tr></thead><tbody>{"".join(count_rows)}</tbody></table></div></section>' if count_rows else "")
        + teams_html
        + source_html
        + pk_js + '</article>'
    )
