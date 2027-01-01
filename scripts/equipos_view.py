from datetime import datetime, timezone
import html

def _h(v):
    return html.escape(str(v or ""), quote=True)

def _is_stale_review(fecha_str, ahora_utc=None, max_days=7):
    txt = str(fecha_str or "").strip()
    if not txt:
        return False, None
    try:
        dt = datetime.strptime(txt[:10], "%Y-%m-%d").date()
        ref = (ahora_utc or datetime.now(timezone.utc)).date()
        days = (ref - dt).days
        return days > max_days, days
    except ValueError:
        return False, None

def _base_sid(sid):
    return str(sid or "").removesuffix("_shadow").removesuffix("-shadow")

def _league_label(lg_k, formatos_es, extra_leagues_meta):
    raw = formatos_es.get(lg_k) or (extra_leagues_meta or {}).get(lg_k, {}).get("label") or lg_k
    return str(raw).split(" (")[0]

def _render_curated_card(eq, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque, valid_slugs=None):
    lg_k = str(eq.get("liga") or "super")
    lg_group = lg_k if lg_k in ("super", "ultra", "master") else "copas"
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
    search_tokens = " ".join([titulo, lg_l, estructura, perfil] + [nombre_especie(p["id"], p["id"]) for p in pokes]).lower()

    badges = [f'<span class="pk-tag-rec">{_h(lg_l)}</span>']
    if estructura:
        badges.append(f'<span class="pk-tchip">{_h(estructura)}</span>')
    if perfil:
        badges.append(f'<span class="pk-tchip">{_h(perfil)}</span>')

    pk_cols = []
    for p in pokes:
        pid = str(p["id"])
        bsid = _base_sid(pid)
        pname = nombre_especie(pid, pid)
        rol = p.get("rol") or ""
        fm = limpiar_nombre_ataque(p["fastMove"]) if p.get("fastMove") else ""
        cms = [limpiar_nombre_ataque(m) for m in (p.get("chargedMoves") or []) if m]
        mv_txt = " · ".join([x for x in ([fm] + cms) if x])
        pk_cols.append(
            f'<div class="eq-slot">'
            f'<div class="eq-role">{_h(rol)}</div>'
            + (f'<a href="/pokemon/{_h(bsid)}/" class="eq-pname">{_h(pname)}</a>' if (valid_slugs is None or bsid in valid_slugs) else f'<span class="eq-pname">{_h(pname)}</span>')
            + (f'<div class="eq-moves">{_h(mv_txt)}</div>' if mv_txt else "")
            + '</div>'
        )

    meta_lines = []
    if amenazas or debilidades:
        am_txt = f'<strong>Amenazas críticas:</strong> {_h(", ".join(amenazas))}. ' if amenazas else ""
        meta_lines.append(f'<p class="eq-note">{am_txt}{_h(debilidades)}</p>')
    if sustitutos:
        meta_lines.append(f'<p class="eq-note"><strong>Alternativas económicas:</strong> {_h(" · ".join(sustitutos))}</p>')
    if coste:
        meta_lines.append(f'<p class="eq-note"><strong>Coste estimado:</strong> {_h(coste)}</p>')

    plan_parts = []
    if como:
        plan_parts.append(f'<p class="eq-note"><strong>Cómo jugarlo:</strong> {_h(como)}</p>')
    if no_usar:
        plan_parts.append(f'<p class="eq-note"><strong>Cuándo evitarlo:</strong> {_h(no_usar)}</p>')
    details_html = (
        f'<details class="eq-details"><summary>Ver plan de juego y cuándo evitarlo</summary>{"".join(plan_parts)}</details>'
        if plan_parts else ""
    )

    stale, dias_rev = _is_stale_review(fecha)
    stale_badge = (
        f' <span class="pk-tchip" style="border-color:#92400e;color:#92400e">Revisión pendiente ({dias_rev} días)</span>'
        if stale else ""
    )
    fecha_html = f'<span class="mu" style="font-size:.76rem">Revisado: {_h(fecha)}{stale_badge}</span>' if fecha else ""
    cta = f'<a href="/analizador-equipos/?league={_h(lg_k)}&amp;team={_h(",".join(team_ids))}" class="btn-sm" style="text-decoration:none">Cargar en el Analizador →</a>'

    return (
        f'<article class="pk-card eq-card" data-eq-group="{_h(lg_group)}" data-eq-q="{_h(search_tokens)}">'
        f'<div class="eq-head">'
        f'<div><h2 class="eq-title">{_h(titulo)}</h2>'
        + (f'<p class="mu eq-desc">{_h(desc)}</p>' if desc else "")
        + f'</div><div class="eq-badges">{"".join(badges)}</div></div>'
        f'<div class="eq-slots">{"".join(pk_cols)}</div>'
        + (f'<div class="eq-notes">{"".join(meta_lines)}</div>' if meta_lines else "")
        + details_html
        + f'<div class="eq-foot">{cta}{fecha_html}</div>'
        + '</article>'
    )

def render_equipos_page(equipos_dest, meta_teams, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque, ts="", valid_slugs=None):
    curados = [e for e in (equipos_dest or []) if isinstance(e, dict) and len(e.get("pokemon") or []) == 3]
    principales = [e for e in curados if str(e.get("liga") or "") in ("super", "ultra", "master")]
    copas = [e for e in curados if str(e.get("liga") or "") not in ("super", "ultra", "master")]

    valid_set = set(valid_slugs) if valid_slugs is not None else None
    main_cards = "".join(_render_curated_card(e, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque, valid_set) for e in principales)
    cup_cards = "".join(_render_curated_card(e, formatos_es, extra_leagues_meta, nombre_especie, limpiar_nombre_ataque, valid_set) for e in copas)

    meta_cards = []
    if isinstance(meta_teams, dict):
        for lg_k, lst in meta_teams.items():
            lg_l = _league_label(lg_k, formatos_es, extra_leagues_meta)
            for tm in (lst or [])[:3]:
                ids = [str(x).strip() for x in (tm.get("ids") or []) if x] if isinstance(tm, dict) else []
                if len(ids) != 3:
                    continue
                chips = "".join(
                    (f'<a href="/pokemon/{_h(_base_sid(i))}/" class="pk-tchip" style="text-decoration:none">{_h(nombre_especie(i, i))}</a>' if (valid_set is None or _base_sid(i) in valid_set) else f'<span class="pk-tchip">{_h(nombre_especie(i, i))}</span>')
                    for i in ids
                )
                meta_cards.append(
                    f'<div class="pk-team-card"><div class="pk-mv-top"><strong>Trío del meta</strong><span class="pk-tag-rec">{_h(lg_l)}</span></div>'
                    f'<div class="pk-type-chips" style="margin:8px 0">{chips}</div>'
                    f'<a href="/analizador-equipos/?league={_h(lg_k)}&amp;team={_h(",".join(ids))}" class="btn-sm" style="text-decoration:none">Probar en el Analizador →</a></div>'
                )

    style_and_js = """
<style>
.eq-toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin:14px 0 18px}
.eq-tabs{display:flex;flex-wrap:wrap;gap:6px}
.eq-tab{border:1px solid var(--line,#2c3e58);background:transparent;color:inherit;padding:7px 12px;border-radius:999px;font-size:.84rem;font-weight:600;cursor:pointer}
.eq-tab.is-active{background:#1d4ed8;border-color:#1d4ed8;color:#fff}
.eq-search{min-width:210px;padding:7px 12px;border-radius:999px;border:1px solid var(--line,#2c3e58);background:var(--bg2,rgba(255,255,255,.04));color:inherit;font-size:.85rem}
.eq-list{display:grid;gap:14px}
.eq-card{margin:0;padding:18px}
.eq-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.eq-title{margin:0;font-size:1.1rem}
.eq-desc{margin:4px 0 0;font-size:.86rem}
.eq-badges{display:flex;gap:6px;flex-wrap:wrap}
.eq-slots{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px}
.eq-slot{padding:10px 12px;border:1px solid var(--line,#2c3e58);border-radius:10px;background:rgba(255,255,255,.02)}
.eq-role{font-size:.72rem;text-transform:uppercase;letter-spacing:.04em;opacity:.72;margin-bottom:3px}
.eq-pname{font-weight:700;font-size:.98rem;text-decoration:none;color:inherit}
.eq-pname:hover{text-decoration:underline}
.eq-moves{font-size:.8rem;opacity:.82;margin-top:4px}
.eq-notes{border-top:1px solid var(--line,#2c3e58);padding-top:10px;display:grid;gap:4px}
.eq-note{margin:0;font-size:.84rem;line-height:1.45}
.eq-details{margin-top:10px}
.eq-details summary{cursor:pointer;font-size:.84rem;font-weight:600;opacity:.9}
.eq-details[open] summary{margin-bottom:6px}
.eq-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:14px;padding-top:10px;border-top:1px solid var(--line,#2c3e58)}
.eq-empty{display:none;padding:18px;text-align:center}
@media(max-width:780px){.eq-slots{grid-template-columns:1fr}.eq-search{width:100%;min-width:0}}
</style>
<script>
(()=>{
  const tabs=[...document.querySelectorAll('.eq-tab')];
  const input=document.getElementById('eq-search');
  const cards=[...document.querySelectorAll('.eq-card')];
  const empty=document.getElementById('eq-empty');
  let active='all';
  const apply=()=>{
    const q=(input?input.value:'').trim().toLowerCase();
    let vis=0;
    cards.forEach(c=>{
      const okG=active==='all'||c.dataset.eqGroup===active;
      const okQ=!q||(c.dataset.eqQ||'').includes(q);
      const show=okG&&okQ;
      c.style.display=show?'':'none';
      if(show)vis++;
    });
    if(empty)empty.style.display=vis===0?'block':'none';
  };
  tabs.forEach(t=>t.addEventListener('click',()=>{
    active=t.dataset.eqTab||'all';
    tabs.forEach(x=>x.classList.toggle('is-active',x===t));
    apply();
  }));
  if(input)input.addEventListener('input',apply);
})();
</script>
"""

    sec_meta = (
        f'<section class="pk-card" style="margin-top:16px">'
        f'<details><summary style="cursor:pointer;font-weight:700;font-size:1.05rem">Tríos recientes del meta (PvPoke)</summary>'
        f'<p class="card-sub" style="margin:8px 0 12px">Combinaciones detectadas automáticamente en batallas de entrenamiento de PvPoke.</p>'
        f'<div class="pk-team-grid">{"".join(meta_cards)}</div></details></section>'
    ) if meta_cards else ""

    fec_txt = f' · Actualizado: <strong>{_h(ts)}</strong>' if ts else ""
    return (
        style_and_js
        + f'<article class="view pk-view"><a href="/analizador-equipos/" class="back">← Ir al Analizador de Equipos</a>'
        f'<header class="pk-card" style="margin-bottom:14px">'
        f'<h1>Equipos PvP recomendados</h1>'
        f'<p class="card-sub" style="margin-bottom:0">Tríos ABC y ABB para Liga Súper, Ultra, Master y copas temáticas con roles (Lead, cambio seguro y cerrador), alternativas económicas y enlace directo al Analizador{fec_txt}.</p>'
        f'</header>'
        f'<div class="eq-toolbar">'
        f'<div class="eq-tabs" role="group" aria-label="Filtrar equipos por liga">'
        f'<button type="button" class="eq-tab is-active" data-eq-tab="all">Todas</button>'
        f'<button type="button" class="eq-tab" data-eq-tab="super">Liga Súper</button>'
        f'<button type="button" class="eq-tab" data-eq-tab="ultra">Liga Ultra</button>'
        f'<button type="button" class="eq-tab" data-eq-tab="master">Liga Master</button>'
        f'<button type="button" class="eq-tab" data-eq-tab="copas">Copas</button>'
        f'</div>'
        f'<input id="eq-search" class="eq-search" type="search" placeholder="Filtrar por Pokémon..." aria-label="Filtrar equipos por Pokémon">'
        f'</div>'
        f'<div class="eq-list">{main_cards}{cup_cards}</div>'
        f'<p id="eq-empty" class="pk-card eq-empty mu">No hay equipos que coincidan con ese filtro.</p>'
        + sec_meta +
        f'</article>'
    )