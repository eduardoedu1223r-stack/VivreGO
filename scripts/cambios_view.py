import html, json

def render_cambios_temporada(cfg_path, ligas_construidas, moves_idx, extra_leagues_meta, out_dist, ts, leer_json, nombre_especie, limpiar_nombre_ataque):
    h = lambda v: html.escape(str(v), quote=True)
    snap_dir = cfg_path.resolve().parent / "snapshots"
    snap_dir.mkdir(parents=True, exist_ok=True)
    snap_path = snap_dir / "season_base.json"
    current_snap = {
        "formatos": {
            lg_k: {item["i"]: idx for idx, item in enumerate(entries, 1) if isinstance(item, dict) and item.get("i")}
            for lg_k, entries in ligas_construidas.items()
            if lg_k in ("super", "ultra", "master") and isinstance(entries, list)
        },
        "movimientos": {
            mid: {
                "p": mv.get("power"),
                "e": mv.get("energy"),
                "g": mv.get("energyGain"),
                "u": max(1, round(float(mv.get("cooldown")) / 500.0)) if isinstance(mv.get("cooldown"), (int, float)) and mv.get("cooldown") > 0 else 1,
            }
            for mid, mv in moves_idx.items()
            if isinstance(mid, str) and isinstance(mv, dict)
        },
    }
    prev_snap = leer_json(snap_path, reportar_error=False) if snap_path.is_file() else None
    if not isinstance(prev_snap, dict) or not isinstance(prev_snap.get("formatos"), dict):
        snap_path.write_text(json.dumps(current_snap, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        prev_snap = current_snap

    def _pk_link(sid):
        nm = h(nombre_especie(sid))
        sl = sid.replace("_", "-")
        if (out_dist / "pokemon" / sl / "index.html").is_file():
            return f'<a href="/pokemon/{h(sl)}/" class="ct-pk-link">{nm}</a>'
        return f'<strong>{nm}</strong>'

    liga_blocks, winners_all, losers_all = [], [], []
    for lg_k in ("super", "ultra", "master"):
        prev_map = prev_snap.get("formatos", {}).get(lg_k, {})
        cur_map = current_snap["formatos"].get(lg_k, {})
        diffs = []
        for sid, cur_rk in cur_map.items():
            if cur_rk > 200:
                continue
            if sid not in prev_map:
                diffs.append((201 - cur_rk, sid, cur_rk, "NUEVO", "ct-adj"))
                winners_all.append((201 - cur_rk, sid, f'Nuevo #{cur_rk}'))
            else:
                delta = int(prev_map[sid]) - int(cur_rk)
                if delta > 0:
                    diffs.append((delta, sid, cur_rk, f'▲ +{delta}', "ct-buff"))
                    winners_all.append((delta, sid, f'+{delta} (#{cur_rk})'))
                elif delta < 0:
                    diffs.append((abs(delta), sid, cur_rk, f'▼ {delta}', "ct-nerf"))
                    losers_all.append((abs(delta), sid, f'{delta} (#{cur_rk})'))
        diffs.sort(key=lambda x: (-x[0], x[2]))
        lg_short = {"super": "Súper", "ultra": "Ultra", "master": "Master"}.get(lg_k, lg_k)
        if diffs:
            items_li = "".join(
                f'<li class="ct-item" data-ct-q="{h((nombre_especie(sid) + " " + lg_short).lower())}">'
                f'• {_pk_link(sid)} <span class="ct-badge {bcls}">{h(lbl)}</span> '
                f'<span class="mu">Puesto #{cur_rk} en Liga {h(lg_short)}</span></li>'
                for _, sid, cur_rk, lbl, bcls in diffs[:8]
            )
            liga_blocks.append(f'<div class="ct-sub-block"><div class="ct-sub-title">Liga {h(lg_short)} (Top 200)</div><ul class="ct-list">{items_li}</ul></div>')

    liga_html = "".join(liga_blocks) if liga_blocks else '<p class="mu">El Top 200 de Liga Súper, Ultra y Master se mantiene estable frente a la línea base actual.</p>'

    move_users = {}
    for lg_k in ("super", "ultra", "master"):
        for ent in ligas_construidas.get(lg_k, [])[:120]:
            if not isinstance(ent, dict):
                continue
            sid = ent.get("i")
            f_mv = ent.get("f", {}).get("n") if isinstance(ent.get("f"), dict) else ""
            c_mvs = [m.get("n") for m in (ent.get("m") or []) if isinstance(m, dict) and m.get("n")]
            for m_nm in ([f_mv] + c_mvs):
                if m_nm:
                    move_users.setdefault(m_nm, [])
                    if sid and sid not in move_users[m_nm] and len(move_users[m_nm]) < 3:
                        move_users[m_nm].append(sid)

    buff_items, nerf_items, adj_items = [], [], []
    prev_mvs = prev_snap.get("movimientos", {}) if isinstance(prev_snap.get("movimientos"), dict) else {}
    for mid, cur_mv in current_snap["movimientos"].items():
        pmv = prev_mvs.get(mid)
        if not isinstance(pmv, dict):
            continue
        dp = (cur_mv.get("p") or 0) - (pmv.get("p") or 0)
        de = (cur_mv.get("e") or 0) - (pmv.get("e") or 0)
        dg = (cur_mv.get("g") or 0) - (pmv.get("g") or 0)
        du = (cur_mv.get("u") or 0) - (pmv.get("u") or 0)
        if dp == 0 and de == 0 and dg == 0 and du == 0:
            continue
        parts = []
        if dp != 0:
            parts.append(f'Daño {"aumentado" if dp > 0 else "reducido"} {pmv.get("p")} → {cur_mv.get("p")} D')
        if de != 0:
            parts.append(f'Energía {"reducida" if de < 0 else "aumentada"} {pmv.get("e")} → {cur_mv.get("e")} E')
        if dg != 0:
            parts.append(f'Generación de energía {"+" if dg > 0 else ""}{dg}')
        if du != 0:
            parts.append(f'Duración {pmv.get("u")} → {cur_mv.get("u")} turnos')
        score = (1 if dp > 0 else (-1 if dp < 0 else 0)) + (1 if de < 0 else (-1 if de > 0 else 0)) + (1 if dg > 0 else (-1 if dg < 0 else 0)) + (1 if du < 0 else (-1 if du > 0 else 0))
        mv_obj = moves_idx.get(mid) or {}
        mv_lbl = limpiar_nombre_ataque(mv_obj.get("name") or mid)
        users = move_users.get(mv_lbl, [])
        users_txt = f' · {"Beneficia a" if score >= 0 else "Afecta a"} {", ".join(nombre_especie(u) for u in users)}' if users else ""
        q_str = h((mv_lbl + " " + " ".join(nombre_especie(u) for u in users)).lower())
        if score > 0:
            buff_items.append(f'<li class="ct-item" data-ct-q="{q_str}">• <strong>{h(mv_lbl)}</strong> <span class="ct-badge ct-buff">BUFF</span> <span>{h(" · ".join(parts))}{h(users_txt)}</span></li>')
        elif score < 0:
            nerf_items.append(f'<li class="ct-item" data-ct-q="{q_str}">• <strong>{h(mv_lbl)}</strong> <span class="ct-badge ct-nerf">NERF</span> <span>{h(" · ".join(parts))}{h(users_txt)}</span></li>')
        else:
            adj_items.append(f'<li class="ct-item" data-ct-q="{q_str}">• <strong>{h(mv_lbl)}</strong> <span class="ct-badge ct-adj">AJUSTE</span> <span>{h(" · ".join(parts))}{h(users_txt)}</span></li>')

    buffs_html = f'<ul class="ct-list">{"".join(buff_items)}</ul>' if buff_items else '<p class="mu">Sin mejoras de daño o energía registradas frente a la línea base actual.</p>'
    nerfs_html = f'<ul class="ct-list">{"".join(nerf_items)}</ul>' if nerf_items else '<p class="mu">Sin reducciones (nerfs) de estadísticas registradas frente a la línea base actual.</p>'
    adj_card = f'<section class="ct-card" data-ct-cat="adj"><h3>Reajustes técnicos de ataques</h3><ul class="ct-list">{"".join(adj_items)}</ul></section>' if adj_items else ""

    active_cups = [meta for sl, meta in extra_leagues_meta.items() if isinstance(meta, dict) and meta.get("active") and not any(k in sl for k in ("euic","laic","naic","worlds","championship"))]
    if active_cups:
        chips = "".join(f'<a href="/{h(c["url"])}" class="ct-cup-chip">{h(c["label"])}</a>' for c in active_cups[:6])
        cups_desc = " · ".join(c["label"] for c in active_cups[:4])
        cups_html = f'<div class="ct-cups">{chips}</div><p class="mu">Rotación activa disponible en rankings y simulador: {h(cups_desc)}. Consulta elegibilidad y mejores equipos en cada copa.</p>'
    else:
        cups_html = '<p class="mu">Actualmente están activas las ligas principales (Súper 1500 PC, Ultra 2500 PC y Master sin límite).</p>'

    winners_all.sort(key=lambda x: -x[0])
    losers_all.sort(key=lambda x: -x[0])
    if winners_all or losers_all:
        win_txt = ", ".join(f'{nombre_especie(sid)} ({tag})' for _, sid, tag in winners_all[:4]) or "Sin subidas destacadas"
        lose_txt = ", ".join(f'{nombre_especie(sid)} ({tag})' for _, sid, tag in losers_all[:4]) or "Sin bajadas destacadas"
        impact_html = f'<ul class="ct-list"><li class="ct-item" data-ct-q="{h(win_txt.lower())}">• <strong>Top ganadores:</strong> <span>{h(win_txt)}</span></li><li class="ct-item" data-ct-q="{h(lose_txt.lower())}">• <strong>Top perdedores:</strong> <span>{h(lose_txt)}</span></li></ul>'
    else:
        top_leaders = [f'{nombre_especie(ligas_construidas[k][0]["i"])} (#1 {lbl})' for k, lbl in (("super", "Súper"), ("ultra", "Ultra"), ("master", "Master")) if ligas_construidas.get(k)]
        leaders_txt = " · ".join(top_leaders) if top_leaders else "Meta sincronizado con PvPoke"
        impact_html = f'<ul class="ct-list"><li class="ct-item" data-ct-q="{h(leaders_txt.lower())}">• <strong>Líderes actuales del meta:</strong> <span>{h(leaders_txt)}</span></li><li class="ct-item" data-ct-q="top 200 seguimiento">• <strong>Estado del seguimiento:</strong> <span>Monitor activo sobre el Top 200 de cada liga y los {len(current_snap["movimientos"])} movimientos PvP.</span></li></ul>'

    cambios_js = '<script>(function(){var r=document.querySelector(".ct-view");if(!r)return;var qE=document.getElementById("ct-q"),eE=document.getElementById("ct-empty"),ps=[].slice.call(r.querySelectorAll("[data-ct-filter]")),cards=[].slice.call(r.querySelectorAll("[data-ct-cat]")),cat="all";function run(){var q=(qE&&qE.value?qE.value:"").trim().toLowerCase(),vis=0;ps.forEach(function(p){p.classList.toggle("is-active",p.getAttribute("data-ct-filter")===cat);});cards.forEach(function(c){var cc=c.getAttribute("data-ct-cat")||"",okCat=(cat==="all"||cc===cat);var items=[].slice.call(c.querySelectorAll("[data-ct-q]"));if(items.length){var anyIt=false;items.forEach(function(it){var t=it.getAttribute("data-ct-q")||"",m=okCat&&(!q||t.indexOf(q)!==-1);it.hidden=!m;if(m)anyIt=true;});c.hidden=!anyIt;if(anyIt)vis++;}else{var txt=(c.textContent||"").toLowerCase(),ok=okCat&&(!q||txt.indexOf(q)!==-1);c.hidden=!ok;if(ok)vis++;}});if(eE)eE.hidden=vis>0;}ps.forEach(function(p){p.addEventListener("click",function(){cat=p.getAttribute("data-ct-filter")||"all";run();});});if(qE)qE.addEventListener("input",run);})();</script>'

    return (
        '<section class="view ct-view"><a href="/" class="back">← Volver al inicio</a><h1>Cambios entre Temporadas en Pokémon GO PvP</h1><p class="sub">Comparativa verificable contra la línea base actual (season_base.json): cambios en ataques, movimiento de posiciones en el Top 200 y rotaciones de ligas.</p>'
        f'<div class="ct-season-pill"><span>Estado del meta:</span> <strong>Sincronizado con PvPoke ({h(ts[:10])})</strong></div>'
        '<div class="ct-bar"><div class="ct-pills" role="group" aria-label="Filtrar cambios de temporada"><button type="button" class="ct-pill is-active" data-ct-filter="all">Todos</button><button type="button" class="ct-pill ct-pill-buff" data-ct-filter="buff">Mejoras (Buffs)</button><button type="button" class="ct-pill ct-pill-nerf" data-ct-filter="nerf">Reducciones (Nerfs)</button><button type="button" class="ct-pill" data-ct-filter="adj">Ajustes</button><button type="button" class="ct-pill" data-ct-filter="meta">Impacto en el Meta</button><button type="button" class="ct-pill" data-ct-filter="ligas">Rotación de Ligas</button></div><input type="search" id="ct-q" class="ct-search" placeholder="Buscar movimiento o Pokémon afectado..." autocomplete="off"></div>'
        '<div class="ct-layout"><div class="ct-col-main"><h2 class="ct-col-h">Cambios en el Meta y Movimientos</h2>'
        + (f'<section class="ct-card" data-ct-cat="buff"><h3>Mejoras de ataques (Buffs)</h3>{buffs_html}</section><section class="ct-card" data-ct-cat="nerf"><h3>Reducciones de ataques (Nerfs)</h3>{nerfs_html}</section>{adj_card}<section class="ct-card" data-ct-cat="meta"><h3>Variaciones por Liga (Top 200)</h3>{liga_html}</section>' if (buff_items or nerf_items or adj_items) else f'<section class="ct-card" data-ct-cat="meta"><h3>Variaciones por Liga (Top 200)</h3>{liga_html}</section><section class="ct-card" data-ct-cat="buff"><h3>Ajustes de ataques (Buffs y Nerfs)</h3><p class="mu">Sin cambios de daño, energía o duración registrados frente a la línea base actual.</p></section>') + '</div>'
        '<aside class="ct-col-side"><h2 class="ct-col-h">Resumen de Temporada</h2><section class="ct-card" data-ct-cat="ligas"><h3>Reinicio de Rango GBL</h3><ul class="ct-list"><li class="ct-item" data-ct-q="liga combates go reinicio rango 1 elo 3000 leyenda">• <strong>Liga Combates GO</strong><br><span class="mu">Reinicio a Rango 1, reajuste de ELO (3.000 Leyenda), recompensas por fin de temporada y acceso a <a href="/calculadora-iv/">Calculadora IV</a>.</span></li></ul></section>'
        f'<section class="ct-card" data-ct-cat="ligas"><h3>Nuevas Copas Temáticas</h3>{cups_html}</section>'
        f'<section class="ct-card" data-ct-cat="meta"><h3>Impacto en el Meta</h3>{impact_html}</section><section class="ct-card" data-ct-cat="meta"><h3>Cómo leer estos cambios</h3><ul class="ct-list"><li class="ct-item" data-ct-q="buff nerf ajuste impacto dpt ept dpe">• <strong>Buff / Nerf / Ajuste:</strong> <span class="mu">Compara daño, energía y turnos frente a <code>season_base.json</code>. Un cambio en rápidos altera presión de escudos (EPT) o daño directo (DPT).</span></li><li class="ct-item" data-ct-q="nuevo subidas bajadas top 200 ranking">• <strong>Posiciones (Top 200):</strong> <span class="mu"><strong>▲ +N</strong> indica cuántos puestos subió, <strong>▼ -N</strong> cuántos bajó y <strong>NUEVO</strong> que entró al Top 200 respecto a la base.</span></li><li class="ct-item" data-ct-q="movimientos guias glosario herramientas">• <strong>Profundizar:</strong> <span class="mu">Consulta métricas exactas en <a href="/movimientos/">Movimientos</a> o repasa DPT, EPT y DPE en <a href="/guias/">Guías PvP</a>.</span></li></ul></section></aside></div>'
        '<p id="ct-empty" class="box mu" hidden style="margin-top:14px">No hay cambios que coincidan con ese filtro o búsqueda. Prueba otra palabra clave o pulsa «Todos».</p>'
        f'{cambios_js}</section>'
    )
