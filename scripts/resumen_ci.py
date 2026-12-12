import json, re
from datetime import datetime, timezone
from pathlib import Path

d = Path('dist')
print('## Resumen de build y meta - VivreGO\n')
print('### 1. Tamano de bundles y portada')
for pat in ['index.html', 'assets/app.*.css', 'assets/app.*.js']:
    for p in sorted(d.glob(pat)):
        if p.is_file():
            print(f'- `{p.relative_to(d).as_posix()}`: **{p.stat().st_size:,} B** ({p.stat().st_size/1024:.1f} KB)')
fmt_p = d / 'data' / 'formatos.json'
if fmt_p.is_file():
    fmts = json.loads(fmt_p.read_text(encoding='utf-8'))
    items = fmts.values() if isinstance(fmts, dict) else (fmts if isinstance(fmts, list) else [])
    activas = [f.get('label') or f.get('nombre') or f.get('id') for f in items if isinstance(f, dict) and f.get('active')]
    print('\n### 2. Formatos activos en rotacion')
    print('- ' + (', '.join(str(x) for x in activas) if activas else 'Sin formatos activos detectados'))
meta_p = d / 'data' / 'cambios_meta.json'
if meta_p.is_file():
    meta = json.loads(meta_p.read_text(encoding='utf-8'))
    fm = meta.get('formatos') if isinstance(meta, dict) else {}
    print('\n### 3. Cambios destacados del meta')
    if isinstance(fm, dict) and fm:
        for lg, info in fm.items():
            if not isinstance(info, dict):
                continue
            cambios = sorted(info.get('cambios_rango_5') or [], key=lambda x: abs(int(x.get('delta', 0))), reverse=True)
            suben = [str(c.get('speciesId')) + ' (+' + str(c.get('delta')) + ')' for c in cambios if int(c.get('delta', 0)) > 0][:3]
            bajan = [str(c.get('speciesId')) + ' (' + str(c.get('delta')) + ')' for c in cambios if int(c.get('delta', 0)) < 0][:3]
            entradas = [str(e.get('speciesId')) + ' (#' + str(e.get('rank')) + ')' for e in (info.get('entradas_top100') or [])[:3]]
            movs = [str(m.get('speciesId')) for m in (info.get('cambios_moveset') or [])[:3]]
            print(f'- **{lg}**: suben {chr(44).join(suben) or 'ninguno'} | bajan {chr(44).join(bajan) or 'ninguno'} | entradas Top 100 {chr(44).join(entradas) or 'ninguna'} | moveset {chr(44).join(movs) or 'sin cambios'}')
    else:
        print('- Sin variaciones registradas respecto a la referencia anterior.')
ev_p = d / 'data' / 'eventos.json'
if ev_p.is_file():
    evs = json.loads(ev_p.read_text(encoding='utf-8'))
    if isinstance(evs, list):
        hoy = datetime.now(timezone.utc).strftime('%Y-%m-%d')
        prov = [e.get('titulo', 'Evento') for e in evs if isinstance(e, dict) and e.get('estado') == 'provisional']
        sin_fuente = [e.get('titulo', 'Evento') for e in evs if isinstance(e, dict) and e.get('estado') == 'confirmado' and not e.get('fuente') and not e.get('url')]
        vencidos = [e.get('titulo', 'Evento') for e in evs if isinstance(e, dict) and e.get('fin') and str(e.get('fin'))[:10] < hoy]
        print('\n### 4. Estado de eventos')
        print(f'- Total: **{len(evs)}** | Provisionales: **{len(prov)}** | Confirmados sin fuente: **{len(sin_fuente)}** | Finalizados aun listados: **{len(vencidos)}**')
sm_p = d / 'sitemap.xml'
if sm_p.is_file():
    locs = re.findall(r'<loc>([^<]+)</loc>', sm_p.read_text(encoding='utf-8'))
    print('\n### 5. Cobertura SEO (`sitemap.xml`)')
    print(f'- URLs indexables publicadas: **{len(locs)}**')
