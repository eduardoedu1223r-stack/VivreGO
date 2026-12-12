import json, os, re, urllib.request
from datetime import datetime, timezone
from pathlib import Path

d = Path('dist')
print('## Resumen de build y meta - VivreGO\n')

# 1. Tamano de bundles y portada
print('### 1. Tamano de bundles y portada')
for pat in ['index.html', 'assets/app.*.css', 'assets/app.*.js']:
    for p in sorted(d.glob(pat)):
        if p.is_file():
            print(f'- `{p.relative_to(d).as_posix()}`: **{p.stat().st_size:,} B** ({p.stat().st_size/1024:.1f} KB)')

# 2. Ligas y copas activas
fmt_p = d / 'data' / 'formatos.json'
copas_activas = []
meta_formatos = {}
if fmt_p.is_file():
    fmts = json.loads(fmt_p.read_text(encoding='utf-8'))
    if isinstance(fmts, dict):
        copas_activas = [str(c) for c in (fmts.get('copas_activas') or [])]
        meta_formatos = fmts.get('formatos') if isinstance(fmts.get('formatos'), dict) else {}
print('\n### 2. Ligas y copas activas en rotacion')
print('- Ligas principales: **Liga Super**, **Liga Ultra**, **Liga Master**')
if copas_activas:
    etiquetas = []
    for cid in copas_activas:
        info_c = meta_formatos.get(cid) if isinstance(meta_formatos.get(cid), dict) else {}
        lbl = info_c.get('label') or info_c.get('nombre') or cid
        tiene_datos = (d / 'data' / f'liga_{cid}.json').is_file()
        etiquetas.append(f'{lbl} (`{cid}`)' if tiene_datos else f'{lbl} (`{cid}`, pendiente de rankings)')
    print('- Copas activas: ' + ', '.join(etiquetas))
else:
    print('- Copas activas: ninguna en rotacion actual')

# 3. Cambios destacados del meta (solo formatos con variaciones)
meta_p = d / 'data' / 'cambios_meta.json'
moveset_alertas = {}
print('\n### 3. Cambios destacados del meta')
if meta_p.is_file():
    meta = json.loads(meta_p.read_text(encoding='utf-8'))
    fm = meta.get('formatos') if isinstance(meta, dict) else {}
    lineas_meta = []
    if isinstance(fm, dict):
        for lg, info in fm.items():
            if not isinstance(info, dict):
                continue
            cambios = sorted(info.get('cambios_rango_5') or [], key=lambda x: abs(int(x.get('delta', 0))), reverse=True)
            suben = [f'{c.get('speciesId')} (+{c.get('delta')})' for c in cambios if int(c.get('delta', 0)) > 0][:3]
            bajan = [f'{c.get('speciesId')} ({c.get('delta')})' for c in cambios if int(c.get('delta', 0)) < 0][:3]
            entradas = [f'{e.get('speciesId')} (#{e.get('rank')})' for e in (info.get('entradas_top100') or [])[:3]]
            movs = [str(m.get('speciesId')) for m in (info.get('cambios_moveset') or []) if m.get('speciesId')]
            if movs:
                moveset_alertas[lg] = set(movs)
            if suben or bajan or entradas or movs:
                partes = []
                if suben:
                    partes.append('suben ' + ', '.join(suben))
                if bajan:
                    partes.append('bajan ' + ', '.join(bajan))
                if entradas:
                    partes.append('entradas Top 100 ' + ', '.join(entradas))
                if movs:
                    partes.append('moveset ' + ', '.join(movs[:3]))
                lineas_meta.append(f'- **{lg}**: ' + f' {bar} '.join(partes))
    if lineas_meta:
        print('\n'.join(lineas_meta))
    else:
        print('- Sin variaciones registradas respecto a la referencia anterior.')

# 4. Vigencia de equipos destacados
eq_p = d / 'data' / 'equipos_destacados.json'
print('\n### 4. Vigencia de equipos destacados')
if eq_p.is_file():
    eqs = json.loads(eq_p.read_text(encoding='utf-8'))
    if isinstance(eqs, list):
        validos = {'super', 'ultra', 'master'} | set(copas_activas)
        cache_ligas = {}
        avisos_eq = []
        for eq in eqs:
            if not isinstance(eq, dict):
                continue
            lg = str(eq.get('liga', ''))
            tit = eq.get('titulo', 'Equipo')
            motivos = []
            if lg not in validos:
                motivos.append(f'copa `{lg}` fuera de rotacion')
            lp = d / 'data' / f'liga_{lg}.json'
            if lp.is_file():
                if lg not in cache_ligas:
                    arr = json.loads(lp.read_text(encoding='utf-8'))
                    cache_ligas[lg] = {row.get('i') for row in arr if isinstance(row, dict)}
                ids_liga = cache_ligas[lg]
                faltan = [p.get('id') for p in (eq.get('pokemon') or []) if isinstance(p, dict) and p.get('id') not in ids_liga]
                if faltan:
                    motivos.append('fuera de ranking activo: ' + ', '.join(str(x) for x in faltan))
            afectados_mv = [p.get('id') for p in (eq.get('pokemon') or []) if isinstance(p, dict) and p.get('id') in moveset_alertas.get(lg, set())]
            if afectados_mv:
                motivos.append('revisar moveset actualizado: ' + ', '.join(str(x) for x in afectados_mv))
            if motivos:
                avisos_eq.append(f'- **{tit}** (`{lg}`): ' + '; '.join(motivos))
        print(f'- Equipos revisados: **{len(eqs)}** ' + chr(124) + f' Con alertas: **{len(avisos_eq)}**')
        for av in avisos_eq:
            print('  ' + av)

# 5. Estado de eventos
ev_p = d / 'data' / 'eventos.json'
if ev_p.is_file():
    evs = json.loads(ev_p.read_text(encoding='utf-8'))
    if isinstance(evs, list):
        hoy = datetime.now(timezone.utc).strftime('%Y-%m-%d')
        prov = [e.get('titulo', 'Evento') for e in evs if isinstance(e, dict) and e.get('estado') == 'provisional']
        sin_fuente = [e.get('titulo', 'Evento') for e in evs if isinstance(e, dict) and e.get('estado') == 'confirmado' and not e.get('fuente') and not e.get('url')]
        vencidos = [e.get('titulo', 'Evento') for e in evs if isinstance(e, dict) and e.get('fin') and str(e.get('fin'))[:10] < hoy]
        print('\n### 5. Estado de eventos')
        print(f'- Total: **{len(evs)}** ' + chr(124) + f' Provisionales: **{len(prov)}** ' + chr(124) + f' Confirmados sin fuente: **{len(sin_fuente)}** ' + chr(124) + f' Finalizados aun listados: **{len(vencidos)}**')
        if vencidos:
            print('  - Finalizados: ' + ', '.join(str(x) for x in vencidos[:5]))

# 6. Cobertura SEO y variacion de sitemap.xml
sm_p = d / 'sitemap.xml'
if sm_p.is_file():
    pat_loc = r'<loc>([^<]+)</loc>'
    locs_nuevas = re.findall(pat_loc, sm_p.read_text(encoding='utf-8'))
    set_nuevas = set(locs_nuevas)
    print('\n### 6. Cobertura SEO (`sitemap.xml`)')
    diff_txt = ''
    site_url = os.environ.get('VIVREGO_SITE_URL', 'https://vivrego.eduardoedu1223r.workers.dev').rstrip('/')
    try:
        req_sm = urllib.request.Request(site_url + '/sitemap.xml', headers={'User-Agent': 'VivreGO-CI/1.0'})
        with urllib.request.urlopen(req_sm, timeout=5) as resp:
            xml_prev = resp.read().decode('utf-8', errors='ignore')
        set_prev = set(re.findall(pat_loc, xml_prev))
        if set_prev:
            altas = sorted(set_nuevas - set_prev)
            bajas = sorted(set_prev - set_nuevas)
            diff_txt = f' (+{len(altas)} nuevas / -{len(bajas)} eliminadas frente a produccion)'
            print(f'- URLs indexables publicadas: **{len(locs_nuevas)}**{diff_txt}')
            if altas:
                print('  - Ejemplos de altas: ' + ', '.join(f'`{u.replace(site_url, str())}`' for u in altas[:5]))
        else:
            print(f'- URLs indexables publicadas: **{len(locs_nuevas)}**')
    except Exception:
        print(f'- URLs indexables publicadas: **{len(locs_nuevas)}** (sin referencia previa accesible)')
