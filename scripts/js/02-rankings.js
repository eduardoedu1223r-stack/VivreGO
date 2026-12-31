/* METADATOS DE LIGAS Y ROLES */
const LEAGUES=Object.assign({
  super:{label:"Liga Super (1500 PC)",short:"Super",capTxt:"para 1500 PC con su mejor IV",desc:"Los mejores Pokémon y ataques del meta abierto a 1500 PC.",isCup:false,active:true,cpLimit:1500,status:"activa",source:"PvPoke"},
  ultra:{label:"Liga Ultra (2500 PC)",short:"Ultra",capTxt:"para 2500 PC con su mejor IV",desc:"Clasificación y movimientos recomendados hasta 2500 PC.",isCup:false,active:true,cpLimit:2500,status:"activa",source:"PvPoke"},
  master:{label:"Liga Master (Sin límite)",short:"Master",capTxt:"para Liga Master",desc:"Clasificación a nivel 50 sin límite de PC.",isCup:false,active:true,cpLimit:10000,status:"activa",source:"PvPoke"}
},EXTRA_LEAGUES);
const ROLES=[
  {key:"general",label:"General"},
  {key:"inicios",label:"Inicios"},
  {key:"cerradores",label:"Cerradores"},
  {key:"cambios",label:"Cambios"},
  {key:"cargadores",label:"Cargadores"},
  {key:"atacantes",label:"Atacantes"},
  {key:"consistencia",label:"Consistencia"}
];
let ACTIVE_RANKING_LEAGUE="super";
let ACTIVE_SPECIES_FILTER="";
const RANKING_PAGE_SIZE=(()=>{const raw=__BOOT__.rankingLimit!=null?__BOOT__.rankingLimit:"__RANKING_LIMIT__";const n=parseInt(raw,10);return Number.isFinite(n)&&n>0?n:200})();
let RANKING_VISIBLE_LIMIT=RANKING_PAGE_SIZE;

function getLeagueKeys(){
  const base=["super","ultra","master"];
  const cmpCup=(a,b)=>{
    const ma=a.match(/^(.+?)_(\d+)$/),mb=b.match(/^(.+?)_(\d+)$/);
    const ba=ma?ma[1]:a,bb=mb?mb[1]:b;
    if(ba!==bb)return ba.localeCompare(bb,"es");
    const pa=ma?Number(ma[2]):0,pb=mb?Number(mb[2]):0;
    return pa!==pb?pa-pb:a.localeCompare(b,"es");
  };
  const extraKeys=Object.keys(EXTRA_LEAGUES).filter(k=>!base.includes(k)).sort(cmpCup);
  if(extraKeys.length)return base.concat(extraKeys);
  const extras=Object.keys(DATA).filter(k=>!base.includes(k)&&DATA[k]&&DATA[k].length).sort(cmpCup);
  return base.concat(extras);
}

function getActiveCupsSet(nowMs=Date.now()){
  const boot=typeof __BOOT__==="object"&&__BOOT__?__BOOT__:{};
  const knownKeys=typeof LEAGUES==="object"&&LEAGUES?new Set(Object.keys(LEAGUES).map(k=>k.toLowerCase())):null;
  const manual=Array.isArray(boot.copasActivas)?boot.copasActivas.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim().toLowerCase()).filter(x=>!knownKeys||knownKeys.has(x)):[];
  if(manual.length)return new Set(manual);
  if(!Array.isArray(boot.rotacionCopas))return null;
  const active=new Set();
  boot.rotacionCopas.forEach(tramo=>{
    if(!tramo||typeof tramo!=="object")return;
    const ini=Date.parse(tramo.inicio);
    const fin=Date.parse(tramo.fin);
    if(!Number.isFinite(ini)||!Number.isFinite(fin)||ini>=fin)return;
    if(!Array.isArray(tramo.copas)||!tramo.copas.length)return;
    if(ini<=nowMs&&nowMs<fin){
      tramo.copas.forEach(c=>{
        const slug=typeof c==="string"?c.trim().toLowerCase():"";
        if(!slug)return;
        if(knownKeys&&!knownKeys.has(slug))return;
        active.add(slug);
      });
    }
  });
  return active;
}

function resolveSafeLeagueKey(lg){
  if(typeof lg==="string"&&lg&&typeof LEAGUES==="object"&&LEAGUES&&Object.prototype.hasOwnProperty.call(LEAGUES,lg)){
    return lg;
  }
  return "super";
}

function syncDynamicCupRotation(nowMs=Date.now()){
  const activeSet=getActiveCupsSet(nowMs);
  if(!activeSet)return;
  Object.entries(LEAGUES).forEach(([k,info])=>{
    if(!info||!info.isCup)return;
    const isAct=activeSet.has(String(k).toLowerCase());
    info.active=isAct;
    info.status=isAct?"activa":"historica";
  });
}

function getGroupedLeagueKeys(nowMs=Date.now()){
  syncDynamicCupRotation(nowMs);
  const keys=getLeagueKeys();
  const main=keys.filter(k=>!(LEAGUES[k]&&LEAGUES[k].isCup));
  const activeCups=keys.filter(k=>Boolean(LEAGUES[k]&&LEAGUES[k].isCup&&LEAGUES[k].active));
  const inactiveCups=keys.filter(k=>Boolean(LEAGUES[k]&&LEAGUES[k].isCup&&!LEAGUES[k].active));
  return{main,activeCups,inactiveCups};
}

function renderHomeRankings(){
  const{main,activeCups}=getGroupedLeagueKeys();
  const keys=main.concat(activeCups);
  const cards=keys.map(k=>{
    const info=LEAGUES[k]||{label:k,desc:"Clasificación y ataques recomendados."};
    const badge=info.isCup?' <span class="tag ok" style="font-size:.75rem;vertical-align:middle">Copa activa</span>':"";
    const href=k==="super"?"/liga-super/":k==="ultra"?"/liga-ultra/":k==="master"?"/liga-master/":`#ranking-${k}`;
    return `<a href="${esc(resolveSiteHref(href))}" class="card-link"><h3>${esc(info.label)} →</h3>${badge?`<div style="margin:2px 0 6px">${badge.trim()}</div>`:""}<p>${esc(info.desc)}</p></a>`;
  });
  $("home-rankings").innerHTML=cards.join("");
  if($("home-summary"))renderHomeSummary();
}

async function renderHomeSummary(){
  const root=$("home-summary");
  if(!root)return;
  if(!$("home-gbl-week")&&typeof document!=="undefined"&&typeof document.createElement==="function"&&typeof root.appendChild==="function"){
    const {main,activeCups}=getGroupedLeagueKeys();
    const focusLg=activeCups[0]||main[0]||"super";
    const fInfo=LEAGUES[focusLg]||{label:focusLg};
    const fHref=focusLg==="super"?"/liga-super/":focusLg==="ultra"?"/liga-ultra/":focusLg==="master"?"/liga-master/":`/copa-${focusLg}/`;
    const det=document.createElement("details");
    det.id="home-gbl-week";
    det.className="box";
    det.style.marginTop="12px";
    det.innerHTML=`<summary><strong>Esta semana en GBL: ${esc(fInfo.label)}</strong></summary><div id="home-gbl-week-body" style="margin-top:10px"><p class="mu" style="margin:0">Abre para cargar Top 5, opciones sin XL, equipos destacados y atajos contra el Top 3.</p></div>`;
    let loaded=false;
    det.addEventListener("toggle",async()=>{
      if(!det.open||loaded)return;
      loaded=true;
      const body=$("home-gbl-week-body");
      if(!body)return;
      body.innerHTML='<p class="mu" style="margin:0">Cargando datos de la copa…</p>';
      try{
        await ensureLeague(focusLg);
      }catch(_){
        body.innerHTML=`<p class="mu" style="margin:0">No se pudieron cargar los datos de ${esc(fInfo.label)}. <a href="${esc(resolveSiteHref(fHref))}">Ir a Rankings →</a></p>`;
        return;
      }
      const list=Array.isArray(DATA[focusLg])?DATA[focusLg]:[];
      const top5=list.slice(0,5);
      const noXl=list.filter(p=>!Number.isFinite(Number(p.l))||Number(p.l)<=40).slice(0,5);
      const mkLink=(p)=>{
        const url=p&&p.i?resolveSiteHref(`/pokemon/${encodeURIComponent(p.i)}/`):resolveSiteHref(fHref);
        return `<li><a href="${esc(url)}">${esc(p.n||p.i)}</a></li>`;
      };
      const top3=list.slice(0,3);
      const rivalLinks=top3.map(p=>{
        const u=resolveSiteHref(`/analizador-equipos/?rival=${encodeURIComponent(p.n||p.i)}`);
        return `<a class="btn-sm" href="${esc(u)}">vs. ${esc(p.n||p.i)}</a>`;
      }).join(" ");
      let featHtml=`<p class="mu" style="margin:6px 0 0">Sin equipos curados para ${esc(fInfo.label)}. <a href="${esc(resolveSiteHref(fHref))}">Explorar Rankings →</a></p>`;
      try{
        const ft=await fetchJson("data/equipos_destacados.json");
        const arr=ft&&Array.isArray(ft[focusLg])?ft[focusLg].slice(0,3):[];
        if(arr.length){
          featHtml=`<ul class="home-sum-list">${arr.map(t=>{
            const ids=Array.isArray(t.equipo)?t.equipo.map(x=>typeof x==="string"?x:(x&&x.id||"")).filter(Boolean):[];
            const href=ids.length?resolveSiteHref(`/analizador-equipos/?team=${encodeURIComponent(ids.join(","))}`):resolveSiteHref("/analizador-equipos/");
            return `<li><a href="${esc(href)}">${esc(t.titulo||"Equipo destacado")}</a></li>`;
          }).join("")}</ul>`;
        }
      }catch(_){}
      body.innerHTML=`<div style="display:grid;gap:12px">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px">
          <div><strong>Top 5 general</strong><ul class="home-sum-list">${top5.map(mkLink).join("")}</ul></div>
          <div><strong>Top 5 sin Caramelos XL (Nv. ≤ 40)</strong><ul class="home-sum-list">${noXl.map(mkLink).join("")}</ul></div>
        </div>
        <div><strong>Equipos destacados</strong>${featHtml}</div>
        <div><strong>Probar mi equipo contra el Top 3</strong><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${rivalLinks}</div></div><div><a class="btn-sm" href="${esc(resolveSiteHref("/analizador-equipos/?abrir=eq-invest-planner"))}">Planificar inversión del equipo →</a></div>
      </div>`;
    });
    root.appendChild(det);
  }

  const evBody=$("home-sum-events-body");
  if(evBody){
    try{
      const evs=await fetchJson("data/eventos.json");
      if(Array.isArray(evs)&&evs.length){
        const ahora=Date.now();
        const parseTs=v=>{
          if(!v) return NaN;
          const d=new Date(String(v).length===10 ? `${v}T23:59:59` : v);
          return d.getTime();
        };
        const vigentes=evs.filter(ev=>{
          const fin=parseTs(ev.fin||ev.end||ev.inicio||ev.start);
          return Number.isNaN(fin) || fin>=ahora;
        }).sort((a,b)=>{
          const ia=parseTs(a.inicio||a.start), ib=parseTs(b.inicio||b.start);
          const enCursoA=!Number.isNaN(ia)&&ia<=ahora;
          const enCursoB=!Number.isNaN(ib)&&ib<=ahora;
          if(enCursoA!==enCursoB) return enCursoA?-1:1;
          if(Number.isNaN(ia)&&Number.isNaN(ib)) return 0;
          if(Number.isNaN(ia)) return 1;
          if(Number.isNaN(ib)) return -1;
          return ia-ib;
        });
        const items=vigentes.slice(0,4).map(ev=>{
          const t=ev.titulo||ev.nombre||ev.title||"Evento";
          const tag=(ev.estado==="provisional"||(!ev.fuente_url&&!ev.fuente_secundaria_url))?' <span class="tag">Provisional</span>':'';
          return `<li>${esc(t)}${tag}</li>`;
        }).join("");
        evBody.innerHTML=`<ul class="home-sum-list">${items}</ul><p class="mu" style="margin:8px 0 0"><a href="${esc(resolveSiteHref("/calendario-eventos/"))}">Ver calendario completo →</a></p>`;
      }else{
        evBody.innerHTML=`<p class="mu" style="margin:0">Sin eventos cargados. <a href="${esc(resolveSiteHref("/calendario-eventos/"))}">Abrir calendario →</a></p>`;
      }
    }catch(_){
      evBody.innerHTML=`<p class="mu" style="margin:0">No se pudieron cargar los eventos. <a href="${esc(resolveSiteHref("/calendario-eventos/"))}">Abrir calendario →</a></p>`;
    }
  }
  const metaBody=$("home-sum-meta-body");
  if(metaBody){
    const data=await loadMetaChanges();
    if(!data||typeof data!=="object"||!data.formatos){
      metaBody.innerHTML='<p class="mu" style="margin:0">Consulta el historial de variaciones en <a href="/cambios-temporada/">Cambios de temporada</a>.</p>';
      return;
    }
    let fechaHtml="";
    if(data.generado_utc){
      const dObj=new Date(data.generado_utc);
      if(!Number.isNaN(dObj.getTime())){
        const fTxt=dObj.toLocaleDateString("es-ES",{day:"numeric",month:"short",year:"numeric"});
        fechaHtml=`<p class="mu" style="margin:0 0 8px;font-size:.82rem">Actualizado el ${esc(fTxt)}</p>`;
      }
    }
    const highlights=[];
    ["super","ultra","master"].forEach(k=>{
      const f=data.formatos[k];
      if(!f)return;
      const lbl=k==="super"?"Súper":k==="ultra"?"Ultra":"Master";
      (f.cambios_moveset||[]).slice(0,1).forEach(it=>{
        const sp=esc(resolveMetaSpeciesName(it.speciesId,k));
        const antesM=[it.antes&&it.antes.fastMove,...((it.antes&&it.antes.chargedMoves)||[])].filter(Boolean);
        const ahoraM=[it.ahora&&it.ahora.fastMove,...((it.ahora&&it.ahora.chargedMoves)||[])].filter(Boolean);
        const quit=antesM.filter(m=>!ahoraM.includes(m));
        const nuevo=ahoraM.filter(m=>!antesM.includes(m));
        const det=(quit.length&&nuevo.length)?` (${esc(quit[0])} → ${esc(nuevo[0])})`:"";
        highlights.push(`${lbl}: <strong>${sp}</strong> cambia su set recomendado${det} — revisa sus ataques antes de invertir.`);
      });
      (f.entradas_top100||[]).slice(0,1).forEach(it=>{
        highlights.push(`${lbl}: <strong>${esc(resolveMetaSpeciesName(it.speciesId,k))}</strong> entra al #${safeNum(it.rank)} — nueva opción relevante en el Top 100.`);
      });
      (f.cambios_rango_5||[]).slice(0,1).forEach(it=>{
        const d=Number(it.delta)||0;
        const exp=d>0?"gana prioridad en el meta actual.":"pierde prioridad frente al meta actual.";
        highlights.push(`${lbl}: <strong>${esc(resolveMetaSpeciesName(it.speciesId,k))}</strong> (${d>0?"+":""}${d} puestos) — ${exp}`);
      });
    });
    if(highlights.length){
      metaBody.innerHTML=`${fechaHtml}<ul class="home-sum-list">${highlights.slice(0,3).map(h=>`<li>${h}</li>`).join("")}</ul><p class="mu" style="margin:8px 0 0"><a href="/cambios-temporada/">Ver detalle completo →</a></p>`;
    }else{
      metaBody.innerHTML=`${fechaHtml}<p class="mu" style="margin:0">Sin cambios grandes en ligas principales frente a la referencia anterior. <a href="/cambios-temporada/">Ver detalle →</a></p>`;
    }
  }
}

function renderAllCupsDirectory(){
  const container=$("copas-list");
  if(!container)return;
  const q=norm(($("cup-q")?$("cup-q").value:"").trim());
  const{main,activeCups,inactiveCups}=getGroupedLeagueKeys();
  const matches=k=>{
    if(!q)return true;
    const info=LEAGUES[k]||{label:k,desc:""};
    return norm(k+" "+(info.label||"")+" "+(info.desc||"")).includes(q);
  };
  const renderSection=(title,subtitle,keys,variant)=>{
    const filtered=keys.filter(matches);
    if(!filtered.length)return"";
    const items=filtered.map(k=>{
      const info=LEAGUES[k]||{label:k,desc:"Clasificación y ataques recomendados."};
      const cls=variant==="active"?"is-active":variant==="main"?"is-main":"";
      const badge=variant==="active"
        ?'<span class="tag ok">Activa</span>'
        :variant==="main"
          ?'<span class="tag">Principal</span>'
          :'<span class="tag gold">Archivo</span>';
      return `<a href="${esc(resolveSiteHref("#ranking-"+k))}" class="cup-btn ${cls}"><div class="cup-btn-info"><span class="cup-btn-title">${esc(info.label)}</span><span class="cup-btn-desc">${esc(info.desc||"")}</span></div><div class="cup-btn-side">${badge}<span>→</span></div></a>`;
    }).join("");
    return `<section class="cups-sec"><div class="cups-sec-head"><h3>${esc(title)} (${filtered.length})</h3><span class="mu" style="margin:0">${esc(subtitle)}</span></div><div class="cups-grid">${items}</div></section>`;
  };
  const html=[
    renderSection("Copas activas","Disponibles actualmente en rotación",activeCups,"active"),
    renderSection("Ligas principales","Formatos competitivos abiertos",main,"main"),
    renderSection("Copas inactivas / archivo","Formatos temáticos de temporadas anteriores",inactiveCups,"inactive")
  ].filter(Boolean).join("");
  container.innerHTML=html||'<p class="mu">Ninguna copa o liga coincide con tu filtro.</p>';
}

function buildGroupedLeagueOptionsHtml({useShortLabel=false,includeInactive=false,tempInactiveKey=null}={}){
  const{main,activeCups,inactiveCups}=getGroupedLeagueKeys();
  const renderOpts=keys=>keys.map(k=>{
    const info=LEAGUES[k]||{label:k,short:k};
    const txt=useShortLabel&&!(info.isCup)?(info.short||info.label):info.label;
    return `<option value="${esc(k)}">${esc(txt)}</option>`;
  }).join("");
  const groups=[];
  if(main.length)groups.push(`<optgroup label="Ligas principales">${renderOpts(main)}</optgroup>`);
  if(activeCups.length)groups.push(`<optgroup label="Copas activas">${renderOpts(activeCups)}</optgroup>`);
  if(includeInactive&&inactiveCups.length){
    groups.push(`<optgroup label="Formatos históricos">${renderOpts(inactiveCups)}</optgroup>`);
  }else if(tempInactiveKey&&inactiveCups.includes(tempInactiveKey)){
    groups.push(`<optgroup label="Formato histórico (vista actual)">${renderOpts([tempInactiveKey])}</optgroup>`);
  }
  return groups.join("");
}

function syncRankingSelector(selectedKey=null){
  const rfmt=$("rfmt");
  if(!rfmt)return;
  const target=resolveSafeLeagueKey(selectedKey||rfmt.value||"super");
  const isInactive=Boolean(LEAGUES[target]&&LEAGUES[target].isCup&&!LEAGUES[target].active);
  rfmt.innerHTML=buildGroupedLeagueOptionsHtml({
    useShortLabel:false,
    includeInactive:false,
    tempInactiveKey:isInactive?target:null
  });
  if(Array.from(rfmt.options).some(o=>o.value===target)){
    rfmt.value=target;
  }
}

function syncTeamSelector(selectedKey=null){
  const tleague=$("tleague");
  if(!tleague)return;
  const target=selectedKey||tleague.value||"super";
  const isInactive=Boolean(LEAGUES[target]&&LEAGUES[target].isCup&&!LEAGUES[target].active);
  tleague.innerHTML=buildGroupedLeagueOptionsHtml({
    useShortLabel:true,
    includeInactive:false,
    tempInactiveKey:isInactive?target:null
  });
  if(Array.from(tleague.options).some(o=>o.value===target)){
    tleague.value=target;
  }
}

function initSelectors(){
  syncRankingSelector("super");
  syncTeamSelector("super");
}

const ROLE_DESCS={
  general:"General: promedio global simulado frente al meta abierto de la liga.",
  inicios:"Inicio: desempeño al abrir el combate con 2 escudos disponibles por bando.",
  cambios:"Cambio: respuesta al entrar tras perder el cruce inicial con ventaja de energía.",
  cerradores:"Cerrador: potencia y resistencia al cierre del combate sin escudos.",
  cargadores:"Cargadores: presión ofensiva y velocidad de ataques cargados con escudos.",
  atacantes:"Atacantes: rendimiento en duelos con desventaja de escudos.",
  consistencia:"Consistencia: estabilidad frente a cebos y distintos escenarios de escudos."
};
function syncRoleDesc(){
  const el=$("rk-role-desc"),rSel=$("rrole");
  if(!el||!rSel)return;
  const key=rSel.value||"general";
  el.textContent=ROLE_DESCS[key]||ROLE_DESCS.general;
}
function syncRoleOptions(){
  const lg=ACTIVE_RANKING_LEAGUE,list=DATA[lg],prev=$("rrole").value;
  const notice=$("rk-role-notice");
  const avail=list?ROLES.filter(r=>list.some(p=>p.sc&&p.sc[r.key]!=null&&Number.isFinite(Number(p.sc[r.key])))):ROLES;
  const opts=avail.length?avail:[ROLES[0]];
  $("rrole").innerHTML=opts.map(r=>`<option value="${esc(r.key)}">${esc(r.label)}</option>`).join("");
  if(opts.some(r=>r.key===prev))$("rrole").value=prev;
  if(notice){
    if(list&&list.length&&avail.length===1&&avail[0].key==="general"){
      notice.textContent="Este formato solo dispone de clasificación general.";
      notice.hidden=false;
    }else{
      notice.textContent="";
      notice.hidden=true;
    }
  }
  syncRoleDesc();
}

function tagsHtml(p){
  const out=[];
  if(typeof p.i==="string"&&p.i.endsWith("_shadow"))out.push('<span class="tag red">Oscuro (+20 % coste)</span>');
  if(Number(p.l)>40)out.push('<span class="tag red">Necesita Caramelos XL</span>');
  if(p.c!=null&&Number(p.c)<=50000)out.push('<span class="tag ok">Bajo coste (≤50k)</span>');
  return out.length?" "+out.join(" "):"";
}

function calcFastMovesNeeded(energyCost,energyGain){
  const cost=Number(energyCost);
  const gain=Number(energyGain);
  if(!Number.isFinite(cost)||cost<=0)return 0;
  const safeGain=Number.isFinite(gain)&&gain>0?gain:1;
  return Math.max(1,Math.ceil(cost/safeGain));
}

function formatMetaDateLabel(rawDate){
  const txt=typeof rawDate==="string"?rawDate.trim():"";
  if(!txt)return typeof DATA_TS==="string"&&DATA_TS&&DATA_TS!=="__TS__"?DATA_TS:"Actualizado localmente";
  const d=new Date(txt);
  if(!isNaN(d.getTime())&&/^\d{4}-\d{2}-\d{2}/.test(txt)){
    return d.toLocaleString("es",{dateStyle:"medium",timeStyle:"short"});
  }
  return txt;
}

function getFormatMetadata(lgKey){
  const info=LEAGUES[lgKey]||{};
  const cpRaw=Number(info.cpLimit);
  const cpLimit=Number.isFinite(cpRaw)&&cpRaw>0?cpRaw:(lgKey==="ultra"?2500:lgKey==="master"?10000:1500);
  const cpLabel=cpLimit>=10000?"Sin límite de PC":`${fmt(cpLimit)} PC`;
  const isCup=Boolean(info.isCup);
  const isActive=info.status==="activa"||Boolean(info.active);
  const status=isCup?(isActive?"activa":"historica"):"activa";
  const statusLabel=isCup?(isActive?"Copa activa":"Formato histórico"):"Liga principal · Activa";
  const source=typeof info.source==="string"&&info.source.trim()?info.source.trim():"PvPoke";
  const rawUpdated=info.updatedAt||(typeof PVPOKE_META==="object"&&PVPOKE_META&&PVPOKE_META.fecha_descarga_utc)||DATA_TS;
  const updatedAt=formatMetaDateLabel(rawUpdated);
  const sha=typeof PVPOKE_META==="object"&&PVPOKE_META&&typeof PVPOKE_META.commit_sha==="string"?PVPOKE_META.commit_sha.trim():"";
  const fallbackVer=sha&&sha!=="desconocido"?sha.slice(0,7):(typeof DATA_TS==="string"&&DATA_TS&&DATA_TS!=="__TS__"?`local (${DATA_TS})`:"local");
  const versionRef=typeof info.versionRef==="string"&&info.versionRef.trim()?info.versionRef.trim():fallbackVer;
  return{
    key:lgKey,
    name:info.label||lgKey,
    cpLimit,
    cpLabel,
    isCup,
    isHistorical:isCup&&status==="historica",
    status,
    statusLabel,
    source,
    updatedAt,
    versionRef
  };
}

function rkDomEl(tag,props={},...children){
  const node=document.createElement(tag);
  if(props&&typeof props==="object"){
    Object.entries(props).forEach(([k,v])=>{
      if(v==null||v===false)return;
      if(k==="className")node.className=String(v);
      else if(k==="text")node.textContent=String(v);
      else if(k==="href")node.setAttribute("href",String(v));
      else node.setAttribute(k,String(v));
    });
  }
  children.flat(Infinity).forEach(ch=>{
    if(ch==null||ch===false)return;
    node.appendChild(typeof ch==="string"||typeof ch==="number"?document.createTextNode(String(ch)):ch);
  });
  return node;
}

function renderRankingFormatHeader(lg){
  const note=$("rk-hist-note");
  const meta=getFormatMetadata(lg);
  if(note){
    if(meta.isHistorical){
      note.textContent="Formato histórico: esta copa no está activa actualmente en rotación.";
      note.hidden=false;
    }else{
      note.textContent="";
      note.hidden=true;
    }
  }
  let metaNote=$("rk-meta-note");
  if(!metaNote&&note&&note.parentNode&&typeof document!=="undefined"&&typeof document.createElement==="function"){
    metaNote=document.createElement("p");
    metaNote.id="rk-meta-note";
    metaNote.className="mu";
    metaNote.style.cssText="margin:0 0 8px;font-size:.82rem";
    note.parentNode.insertBefore(metaNote,note.nextSibling);
  }
  if(metaNote){
    const upd=meta.updatedAt?`Actualizado: ${meta.updatedAt}`:"Actualizado recientemente";
    metaNote.textContent=`${upd} · Clasificación simulada de ${meta.source} (no equivale a uso real en GBL).`;
  }
}

function renderRankingQuickNav(){
  return;
}

function card(p,rankNum,roleKey,leagueKey){
  const fast=p.f||{};
  const moves=Array.isArray(p.m)?p.m:[];
  const types=Array.isArray(p.t)?p.t:[];
  const g=Number(fast.g)||1,u=Number(fast.u)||1,score=p.sc&&p.sc[roleKey]!=null&&Number.isFinite(Number(p.sc[roleKey]))?p.sc[roleKey]:"–";
  const capTxt=LEAGUES[leagueKey]?LEAGUES[leagueKey].capTxt:"con su mejor IV";
  const chargedItems=moves.map((m,idx)=>{
    const c=calcFastMovesNeeded(m.e,g),t=c*u;
    const legBadge=m.x?' <span class="pill-legacy" title="Ataque Legacy o de MT élite">Legacy</span>':"";
    return `<li><strong>${idx+1}.º cargado — ${esc(mn(m))}</strong> (${esc(TN[m.t]||m.t)})${legBadge}: ${m.p!=null?safeNum(m.p)+" de daño, ":""}${safeNum(m.e)} de energía · <strong>${c} rápidos necesarios</strong> · ${t} turnos (${(t*0.5).toLocaleString("es")} s)</li>`;
  }).join("");
  const fastLeg=fast.x?' <span class="pill-legacy" title="Ataque Legacy o de MT élite">Legacy</span>':"";
  const roleLabels={inicios:"Inicios",cerradores:"Cerradores",cambios:"Cambios",cargadores:"Cargadores",atacantes:"Atacantes"};
  let roleLine="";
  if(p.sc&&typeof p.sc==="object"){
    const bestRole=Object.entries(roleLabels).map(([k,lbl])=>({lbl,v:Number(p.sc[k])})).filter(x=>Number.isFinite(x.v)).sort((a,b)=>b.v-a.v)[0];
    const cons=Number(p.sc.consistencia);
    const parts=[];
    if(bestRole)parts.push(`<strong>Mejor rol:</strong> ${bestRole.lbl} (${bestRole.v})`);
    if(Number.isFinite(cons))parts.push(`<strong>Consistencia:</strong> ${cons}`);
    if(parts.length)roleLine=`<p class="mu" style="margin:6px 0 4px">${parts.join(" · ")}</p>`;
  }
  let muHtml="";
  let cmpOpp="";
  if(p.mu&&typeof p.mu==="object"){
    const entries=Object.entries(p.mu).map(([id,val])=>({id,val:Number(val)})).filter(x=>Number.isFinite(x.val));
    const wins=entries.filter(x=>x.val>500).sort((a,b)=>b.val-a.val).slice(0,3);
    const losses=entries.filter(x=>x.val<500).sort((a,b)=>a.val-b.val).slice(0,3);
    if(losses.length)cmpOpp=losses[0].id;
    else if(wins.length)cmpOpp=wins[0].id;
    const fmtList=arr=>arr.map(x=>`${esc(typeof resolveMetaSpeciesName==="function"?resolveMetaSpeciesName(x.id,leagueKey):x.id)} (${safeNum(x.val)})`).join(", ");
    if(wins.length||losses.length){
      muHtml=`${wins.length?`<p class="mu" style="margin:4px 0"><strong>Gana a:</strong> ${fmtList(wins)}</p>`:""}${losses.length?`<p class="mu" style="margin:4px 0"><strong>Pierde ante:</strong> ${fmtList(losses)}</p>`:""}`;
    }
  }
  const cmpQs=[];
  if(p.i)cmpQs.push(`a=${encodeURIComponent(p.i)}`);
  if(cmpOpp)cmpQs.push(`b=${encodeURIComponent(cmpOpp)}`);
  if(leagueKey&&leagueKey!=="super")cmpQs.push(`league=${encodeURIComponent(leagueKey)}`);
  const cmpPath=cmpQs.length?`/comparador/?${cmpQs.join("&")}`:"/comparador/";
  const cmpHref=typeof resolveSiteHref==="function"?resolveSiteHref(cmpPath):cmpPath;
  const cmpLink=p.i?`<p class="mu" style="margin:6px 0 0"><a href="${esc(cmpHref)}">Comparar ${esc(p.n)}${cmpOpp?` vs. ${esc(typeof resolveMetaSpeciesName==="function"?resolveMetaSpeciesName(cmpOpp,leagueKey):cmpOpp)}`:""} →</a></p>`:"";
  return `<article class="row"><span class="rk">#${safeNum(rankNum)}</span><div class="mid"><strong>${esc(p.n)}</strong>${tagsHtml(p)}<div class="pills">${types.map(tpill).join("")}</div><div class="pills"><span class="mu">Rápido</span>${pill(fast)}<span class="mu">Cargados</span>${moves.map(pill).join("")}</div></div><span class="sc" title="Puntuación en el ranking de PvPoke">${esc(String(score))}</span><details class="dt"${$("cnt").checked?" open":""}><summary>Recuentos, matchups y coste</summary><p class="mu"><strong>Movimiento rápido:</strong> ${esc(mn(fast))}${fastLeg} (+${safeNum(fast.g)} de energía, ${safeNum(fast.u)} ${u===1?"turno":"turnos"}).</p><ul>${chargedItems}</ul><p class="mu">Nivel ${esc(String(p.l!=null?p.l:"–"))} ${esc(capTxt)}. Desbloquear el 2.º cargado: ${p.c==null?"sin dato":fmt(p.c)+" de polvo estelar"}.</p>${roleLine}${muHtml}${cmpLink}</details></article>`;
}

const RANKING_FILTER_CACHE=new Map();

function getAccessibleFilterFlags(){
  return{
    noXl:Boolean($("rk-no-xl")&&$("rk-no-xl").checked),
    lowCost:Boolean($("rk-low-cost")&&$("rk-low-cost").checked),
    noLegacy:Boolean($("rk-no-legacy")&&$("rk-no-legacy").checked)
  };
}

function getFilteredRankedSlice(lg,role,q,speciesFilter){
  const fullRanked=getRankedList(lg,role);
  const topSlice=fullRanked.slice(0,RANKING_VISIBLE_LIMIT);
  const acc=getAccessibleFilterFlags();
  const accKey=`${acc.noXl?1:0}${acc.lowCost?1:0}${acc.noLegacy?1:0}`;
  const dexLen=(typeof DEX!=="undefined"&&Array.isArray(DEX))?DEX.length:0;
  const movesLen=(typeof MOVES_META==="object"&&MOVES_META)?Object.keys(MOVES_META).length:0;
  const cacheKey=`${lg}|${role}|${q}|${speciesFilter}|${accKey}|${RANKING_VISIBLE_LIMIT}|${fullRanked.length}|${dexLen}|${movesLen}`;
  if(RANKING_FILTER_CACHE.has(cacheKey))return RANKING_FILTER_CACHE.get(cacheKey);
  const matchesAccessible=p=>{
    if(acc.noXl&&Number(p.l)>40)return false;
    if(acc.lowCost&&(p.c==null||Number(p.c)>50000))return false;
    if(acc.noLegacy&&((p.f&&p.f.x)||(Array.isArray(p.m)&&p.m.some(m=>m&&m.x))))return false;
    return true;
  };
  const matchesQuery=item=>{
    if(!matchesAccessible(item.p))return false;
    if(speciesFilter)return String(item.p.i||"").toLowerCase()===speciesFilter;
    return !q||getSearchBlob(item.p).includes(q);
  };
  const hasFilter=Boolean(q||speciesFilter||acc.noXl||acc.lowCost||acc.noLegacy);
  const filtered=hasFilter?topSlice.filter(matchesQuery):topSlice;
  const belowTopMatches=(q||speciesFilter)&&!filtered.length
    ?fullRanked.slice(RANKING_VISIBLE_LIMIT).filter(matchesQuery)
    :[];
  const res={fullRanked,filtered,belowTopMatches};
  if(RANKING_FILTER_CACHE.size>60)RANKING_FILTER_CACHE.clear();
  RANKING_FILTER_CACHE.set(cacheKey,res);
  return res;
}

function normRkStr(s){
  return String(s||"")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"")
    .replace(/[()_-]+/g," ")
    .replace(/\s+/g," ")
    .trim();
}

let RK_AC={list:[],idx:-1};

function getRankingAcCandidates(query){
  const lg=ACTIVE_RANKING_LEAGUE||"super";
  const list=Array.isArray(DATA[lg])?DATA[lg]:[];
  const q=normRkStr(query);
  if(!q)return[];
  const rankedIds=new Set();
  const rankedHits=[];
  list.forEach((p,idx)=>{
    if(!p||!p.i)return;
    rankedIds.add(p.i);
    const nEs=normRkStr(p.n);
    const nId=normRkStr(p.i);
    const dexRow=typeof DEX!=="undefined"&&Array.isArray(DEX)?DEX.find(x=>Array.isArray(x)&&x[0]===p.i):null;
    const nEn=dexRow&&dexRow[7]?normRkStr(dexRow[7]):"";
    const blob=typeof getSearchBlob==="function"?normRkStr(getSearchBlob(p)):`${nEs} ${nEn} ${nId}`;
    const score=(nEs.startsWith(q)||nEn.startsWith(q))?2:((nEs.includes(q)||nEn.includes(q)||nId.includes(q)||blob.includes(q))?1:0);
    if(score>0){
      rankedHits.push({id:p.i,name:p.n,en:dexRow&&dexRow[7]?dexRow[7]:"",types:Array.isArray(p.t)?p.t:[],rk:idx+1,fromDex:false,score});
    }
  });
  rankedHits.sort((a,b)=>b.score-a.score||a.rk-b.rk);

  const dexHits=[];
  if(typeof DEX!=="undefined"&&Array.isArray(DEX)){
    DEX.forEach(row=>{
      if(!Array.isArray(row)||!row[0]||rankedIds.has(row[0]))return;
      const nEs=normRkStr(row[1]);
      const nEn=normRkStr(row[7]||"");
      const nId=normRkStr(row[0]);
      const score=(nEs.startsWith(q)||nEn.startsWith(q))?2:((nEs.includes(q)||nEn.includes(q)||nId.includes(q))?1:0);
      if(score>0){
        dexHits.push({id:row[0],name:row[1],en:row[7]||"",types:Array.isArray(row[6])?row[6]:["normal"],rk:null,fromDex:true,score});
      }
    });
    dexHits.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,"es"));
  }
  return rankedHits.concat(dexHits).slice(0,40);
}

function closeRankingDropdown(){
  const box=$("rk-ac"),inp=$("q");
  if(box)box.hidden=true;
  if(inp)inp.setAttribute("aria-expanded","false");
  RK_AC.idx=-1;
}

function highlightRankingAc(idx){
  const box=$("rk-ac");
  if(!box||box.hidden||!RK_AC.list.length)return;
  const max=RK_AC.list.length-1;
  RK_AC.idx=idx<0?max:(idx>max?0:idx);
  const items=box.querySelectorAll(".ac-item");
  items.forEach((el,i)=>{
    const act=i===RK_AC.idx;
    el.setAttribute("aria-selected",act?"true":"false");
    if(act&&typeof el.scrollIntoView==="function")el.scrollIntoView({block:"nearest"});
  });
}

function renderRankingDropdown(query){
  const box=$("rk-ac"),inp=$("q");
  if(!box||!inp)return;
  const q=String(query||"").trim();
  if(!q){
    RK_AC.list=[];
    closeRankingDropdown();
    return;
  }
  if(typeof DEX_STATE!=="undefined"&&DEX_STATE!=="ready"&&typeof ensureDex==="function"){
    ensureDex().then(()=>{if($("q")&&$("q").value.trim()&&box&&!box.hidden)renderRankingDropdown($("q").value)}).catch(()=>{});
  }
  const cands=getRankingAcCandidates(q);
  RK_AC.list=cands;
  RK_AC.idx=-1;
  if(!cands.length){
    closeRankingDropdown();
    return;
  }
  box.innerHTML=cands.map((it,pos)=>{
    const tLabel=it.types.map(t=>TN[t]||t).join(" / ");
    const rkTag=it.fromDex?"Fuera del Top":`#${it.rk}`;
    const enPart=it.en&&normRkStr(it.en)!==normRkStr(it.name)?` (${esc(it.en)})`:"";
    return `<button type="button" class="ac-item" role="option" data-rk-pos="${pos}" aria-selected="false"><span class="rk-ac-meta"><span><strong>${esc(it.name)}</strong>${enPart} · ${esc(tLabel)}</span><span class="rk-ac-sub">${esc(rkTag)}</span></span></button>`;
  }).join("");
  box.hidden=false;
  inp.setAttribute("aria-expanded","true");
}

function selectRankingAc(item){
  if(!item)return;
  const inp=$("q");
  if(inp)inp.value=item.name;
  ACTIVE_SPECIES_FILTER=item.id;
  closeRankingDropdown();
  grid(true);
}

function findDexFallbackMatches(query,speciesFilter,lg){
  if(typeof DEX==="undefined"||!Array.isArray(DEX)||!DEX.length)return[];
  const list=Array.isArray(DATA[lg])?DATA[lg]:[];
  const rankedIds=new Set(list.map(p=>p&&p.i).filter(Boolean));
  const q=normRkStr(query);
  const sp=normRkStr(speciesFilter);
  const info=LEAGUES[lg]||{cpLimit:1500,label:lg};
  const cpLimit=Number.isFinite(Number(info.cpLimit))&&Number(info.cpLimit)>0?Number(info.cpLimit):1500;
  const hits=[];
  DEX.forEach(row=>{
    if(!Array.isArray(row)||!row[0]||rankedIds.has(row[0]))return;
    const id=String(row[0]);
    const name=String(row[1]||id);
    const en=String(row[7]||"");
    const nEs=normRkStr(name);
    const nEn=normRkStr(en);
    const nId=normRkStr(id);
    let score=0;
    if(sp){
      score=(nId===sp||id.toLowerCase()===speciesFilter.toLowerCase())?3:0;
    }else if(q){
      score=(nEs.startsWith(q)||nEn.startsWith(q)||nId===q)?2:((nEs.includes(q)||nEn.includes(q)||nId.includes(q))?1:0);
    }
    if(!score)return;
    const stats=[Number(row[2])||0,Number(row[3])||0,Number(row[4])||0];
    let bestIv=null;
    if(typeof league==="function"){
      const r=league(stats,cpLimit,[0,15,15],50,0);
      if(!r||!r.best)return;
      bestIv=r.best;
    }else{
      bestIv={a:0,d:15,h:15,cp:cpLimit>=10000?4000:cpLimit,l:cpLimit>=10000?50:25};
    }
    hits.push({row,bestIv,score});
  });
  hits.sort((a,b)=>b.score-a.score||String(a.row[1]).localeCompare(String(b.row[1]),"es"));
  return hits.slice(0,5);
}

function renderDexFallbackCard(hit,lg,totalRanked){
  const row=hit.row,best=hit.bestIv;
  const sid=String(row[0]);
  const name=String(row[1]||sid);
  const types=Array.isArray(row[6])&&row[6].length?row[6]:["normal"];
  const baseSid=sid.replace(/(?:_shadow|-shadow)$/,"");
  const hasStaticPage=row[8]===1;
  const info=LEAGUES[lg]||{label:lg,cpLimit:1500};
  const lgLabel=info.label||lg;
  const titleHtml=hasStaticPage
    ?`<a href="${esc(resolveSiteHref("/pokemon/"+baseSid+"/"))}">${esc(name)}</a>`
    :`<strong>${esc(name)}</strong>`;

  const movesMeta=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  const rawMoves=Array.isArray(row[5])?row[5]:[[],[]];
  const fastIds=Array.isArray(rawMoves[0])?rawMoves[0]:[];
  const chargedIds=Array.isArray(rawMoves[1])?rawMoves[1]:[];
  const fastObj=fastIds.length?(movesMeta[fastIds[0]]||{n:fastIds[0],t:"normal",g:5,u:1}):null;
  const fastHtml=fastObj
    ?`<span>${esc(fastObj.n||fastIds[0])} (+${safeNum(fastObj.g)}E / ${safeNum(fastObj.u)}t)</span>`
    :`<span class="mu">Sin datos de movimiento rápido</span>`;
  const g=fastObj&&Number(fastObj.g)>0?Number(fastObj.g):5;
  const chargedHtml=chargedIds.length
    ?chargedIds.slice(0,3).map(mid=>{
      const cm=movesMeta[mid]||{n:mid,t:"normal",e:50};
      const cCount=cm.e?calcFastMovesNeeded(cm.e,g):"–";
      return `<span><strong>${esc(cm.n||mid)}</strong> (${safeNum(cm.e)}E · ${cCount} rápidos)</span>`;
    }).join(" · ")
    :`<span class="mu">Sin datos de cargados</span>`;

  const ivUrl=resolveSiteHref("/calculadora-iv/?pokemon="+encodeURIComponent(sid));
  const eqUrl=resolveSiteHref("/analizador-equipos/?add="+encodeURIComponent(sid));

  return `<article class="rk-fb-card">
    <div class="rk-fb-head">
      <div class="rk-fb-title"><span class="tag gold">Fuera del Top ${fmt(totalRanked)} en ${esc(lgLabel)}</span>${titleHtml}</div>
      <div class="pills">${types.map(tpill).join("")}</div>
    </div>
    <div class="rk-fb-stats">
      <span><strong>Mejor IV:</strong> ${best.a}/${best.d}/${best.h}</span>
      <span><strong>PC máx.:</strong> ${fmt(best.cp)} PC (Nv. ${esc(String(best.l))})</span>
      <span><strong>Base:</strong> ${safeNum(row[2])} Atq · ${safeNum(row[3])} Def · ${safeNum(row[4])} PS</span>
    </div>
    <div class="rk-fb-moves">
      <div><strong>Rápido:</strong> ${fastHtml}</div>
      <div><strong>Cargados:</strong> ${chargedHtml}</div>
    </div>
    <div class="rk-fb-actions">
      <a class="btn-sm" href="${esc(ivUrl)}">Ver IVs</a>
      <a class="btn-sm" href="${esc(eqUrl)}">Añadir a Equipo</a>
    </div>
  </article>`;
}

let META_CHANGES_CACHE=null;
let META_CHANGES_PROMISE=null;

async function loadMetaChanges(){
  if(META_CHANGES_CACHE)return META_CHANGES_CACHE;
  if(META_CHANGES_PROMISE)return META_CHANGES_PROMISE;
  META_CHANGES_PROMISE=(async()=>{
    try{
      if(typeof fetchJson!=="function")return null;
      const data=await fetchJson("data/cambios_meta.json");
      if(data&&typeof data==="object"&&!Array.isArray(data)){
        META_CHANGES_CACHE=data;
        return data;
      }
    }catch(_){}
    return null;
  })().finally(()=>{
    META_CHANGES_PROMISE=null;
  });
  return META_CHANGES_PROMISE;
}

function resolveMetaSpeciesName(sid,lg){
  const list=Array.isArray(DATA[lg])?DATA[lg]:[];
  const hit=list.find(p=>p&&p.i===sid);
  if(hit&&hit.n)return hit.n;
  if(typeof DEX!=="undefined"&&Array.isArray(DEX)){
    const dRow=DEX.find(x=>Array.isArray(x)&&x[0]===sid);
    if(dRow&&dRow[1])return dRow[1];
  }
  return String(sid||"");
}

function resolveMetaMoveName(mid){
  if(!mid)return"";
  const mvMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  return (mvMap[mid]&&mvMap[mid].n)?mvMap[mid].n:String(mid);
}

async function renderMetaChangesPanel(lg){
  const box=$("rk-meta-changes"),badge=$("rk-meta-changes-badge"),body=$("rk-meta-changes-body");
  if(!box||!body)return;
  const data=await loadMetaChanges();
  if(ACTIVE_RANKING_LEAGUE!==lg)return;
  if(!data||typeof data!=="object"){
    box.hidden=true;
    return;
  }
  const fmts=data.formatos&&typeof data.formatos==="object"?data.formatos:{};
  const fmtData=fmts[lg]&&typeof fmts[lg]==="object"?fmts[lg]:null;
  const entradas=fmtData&&Array.isArray(fmtData.entradas_top100)?fmtData.entradas_top100:[];
  const salidas=fmtData&&Array.isArray(fmtData.salidas_top100)?fmtData.salidas_top100:[];
  const rango5=fmtData&&Array.isArray(fmtData.cambios_rango_5)?fmtData.cambios_rango_5:[];
  const moveset=fmtData&&Array.isArray(fmtData.cambios_moveset)?fmtData.cambios_moveset:[];
  const total=entradas.length+salidas.length+rango5.length+moveset.length;
  box.hidden=false;
  if(total===0){
    if(badge){badge.textContent="Sin cambios";badge.className="tag";}
    body.innerHTML='<p class="mu" data-testid="meta-changes-empty" style="margin:0">El meta de este formato se mantiene estable sin variaciones recientes frente a la referencia anterior.</p>';
    return;
  }
  if(badge){badge.textContent=`${total} ${total===1?"cambio":"cambios"}`;badge.className="tag ok";}
  const sections=[];
  if(entradas.length){
    const items=entradas.slice(0,10).map(it=>`<li data-testid="meta-changes-item"><strong>${esc(resolveMetaSpeciesName(it.speciesId,lg))}</strong> entra al #${safeNum(it.rank)}${it.prevRank?` (antes #${safeNum(it.prevRank)})`:""}</li>`).join("");
    sections.push(`<div class="rk-meta-cat"><h4>Entradas al Top 100 (${entradas.length})</h4><ul class="rk-meta-list" data-testid="meta-changes-list">${items}</ul></div>`);
  }
  if(salidas.length){
    const items=salidas.slice(0,10).map(it=>`<li data-testid="meta-changes-item"><strong>${esc(resolveMetaSpeciesName(it.speciesId,lg))}</strong> sale del Top 100 (antes #${safeNum(it.prevRank)}${it.rank?`, ahora #${safeNum(it.rank)}`:""})</li>`).join("");
    sections.push(`<div class="rk-meta-cat"><h4>Salidas del Top 100 (${salidas.length})</h4><ul class="rk-meta-list" data-testid="meta-changes-list">${items}</ul></div>`);
  }
  if(rango5.length){
    const items=rango5.slice(0,10).map(it=>{
      const d=Number(it.delta)||0;
      const sign=d>0?`+${d}`:String(d);
      const cls=d>0?"ok":"red";
      return `<li data-testid="meta-changes-item"><strong>${esc(resolveMetaSpeciesName(it.speciesId,lg))}</strong> <span class="tag ${cls}">${esc(sign)}</span> (#${safeNum(it.prevRank)} → #${safeNum(it.rank)})</li>`;
    }).join("");
    sections.push(`<div class="rk-meta-cat"><h4>Movimientos de ≥5 puestos (${rango5.length})</h4><ul class="rk-meta-list" data-testid="meta-changes-list">${items}</ul></div>`);
  }
  if(moveset.length){
    const items=moveset.slice(0,10).map(it=>{
      const ah=it.ahora||{};
      const fName=resolveMetaMoveName(ah.fastMove);
      const cNames=(Array.isArray(ah.chargedMoves)?ah.chargedMoves:[]).map(resolveMetaMoveName).filter(Boolean).join(" / ");
      return `<li data-testid="meta-changes-item"><strong>${esc(resolveMetaSpeciesName(it.speciesId,lg))}</strong> (#${safeNum(it.rank)}): ${esc(fName)}${cNames?" + "+esc(cNames):""}</li>`;
    }).join("");
    sections.push(`<div class="rk-meta-cat"><h4>Cambios de ataques recomendados (${moveset.length})</h4><ul class="rk-meta-list" data-testid="meta-changes-list">${items}</ul></div>`);
  }
  body.innerHTML=sections.join("");
}

function renderCupSummaryPanel(lg){
  const box=$("rk-cup-summary");
  if(!box)return;
  const info=LEAGUES[lg];
  const raw=Array.isArray(DATA[lg])?DATA[lg]:[];
  if(!info||!raw.length){
    box.hidden=true;
    box.innerHTML="";
    return;
  }
  const MAIN_GUIDE={
    super:"Meta más amplio (hasta 1500 PC). Prioriza IV de bajo Ataque y bajo coste en polvos, salvo especies XL.",
    ultra:"Tope de 2500 PC con mayor peso de resistencia (bulk) y Caramelos XL. Conviene planificar polvos antes de subir.",
    master:"Sin límite de PC: prioriza IV cercanos a 15/15/15, nivel 50 y alto coste en Caramelos XL de legendarios."
  };
  if(!info.isCup&&!MAIN_GUIDE[lg]){
    box.hidden=true;
    box.innerHTML="";
    return;
  }
  const T_ES={normal:"Normal",fire:"Fuego",water:"Agua",electric:"Eléctrico",grass:"Planta",ice:"Hielo",fighting:"Lucha",poison:"Veneno",ground:"Tierra",flying:"Volador",psychic:"Psíquico",bug:"Bicho",rock:"Roca",ghost:"Fantasma",dragon:"Dragón",dark:"Siniestro",steel:"Acero",fairy:"Hada"};
  const top5=raw.slice(0,5).map(p=>`<strong>${esc(p.n||"")}</strong>`).join(", ");
  const econ=raw.filter(p=>p&&p.i&&!String(p.i).endsWith("_shadow")&&(typeof p.l!=="number"||p.l<=40)&&!(Array.isArray(p.m)&&p.m.some(m=>m&&m.x))&&!(p.f&&p.f.x)&&(typeof p.c!=="number"||p.c<=50000)).slice(0,5).map(p=>`<strong>${esc(p.n||"")}</strong>`).join(", ");
  const cnt={};
  raw.slice(0,30).forEach(p=>{(Array.isArray(p.t)?p.t:[]).forEach(t=>{cnt[t]=(cnt[t]||0)+1;});});
  const topTipos=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>`${esc(T_ES[k]||k)} (${v})`).join(", ");
  if(!info.isCup){
    box.innerHTML=`<h2 style="margin:0 0 6px;font-size:1.05rem">Guía rápida: ${esc(info.label||lg)}</h2><p class="mu" style="margin:0 0 6px">${esc(MAIN_GUIDE[lg])}</p><p class="mu" style="margin:0 0 6px"><strong>Amenazas Top 5:</strong> ${top5||"\u2014"}</p><p class="mu" style="margin:0 0 10px"><strong>Tipos más frecuentes (Top 30):</strong> ${topTipos||"\u2014"}</p><div style="display:flex;flex-wrap:wrap;gap:6px"><a href="/equipos/" class="btn-sm" style="text-decoration:none">Equipos recomendados \u2192</a><a href="/analizador-equipos/?league=${esc(lg)}" class="btn-sm" style="text-decoration:none">Analizar equipo \u2192</a><a href="/calculadora-iv/" class="btn-sm" style="text-decoration:none">Calculadora IV \u2192</a><a href="/guias/roles-equipo-lead-cambio-seguro-cerrador/" class="btn-sm" style="text-decoration:none">Roles de equipo \u2192</a><a href="/guias/como-construir-equipo-equilibrado-vivrego/" class="btn-sm" style="text-decoration:none">Cómo armar un equipo \u2192</a></div>`;
    box.hidden=false;
    return;
  }
  const topTypeKeys=Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k])=>k);const top5Ids=new Set(raw.slice(0,5).map(p=>p&&p.i).filter(Boolean));const alts=[];const altSeen=new Set();for(const p of raw.slice(5,60)){if(!p||!p.i||top5Ids.has(p.i)||altSeen.has(p.i))continue;const pt=Array.isArray(p.t)?p.t:[];if(pt.some(t=>topTypeKeys.includes(t))){altSeen.add(p.i);alts.push(`<strong>${esc(p.n||"")}</strong>`);if(alts.length>=5)break;}}const reglasTxt=info.desc?esc(info.desc):(info.cpLimit?`Formato hasta ${esc(info.cpLimit)} PC.`:"Formato temático.");box.innerHTML=`<h2 style="margin:0 0 6px;font-size:1.05rem">Guía de preparación: ${esc(info.label||lg)}</h2><p class="mu" style="margin:0 0 6px"><strong>Reglas:</strong> ${reglasTxt}</p><p class="mu" style="margin:0 0 6px"><strong>Mejores elecciones (Top 5):</strong> ${top5||"—"}</p><p class="mu" style="margin:0 0 6px"><strong>Amenazas y tipos (Top 30):</strong> ${topTipos||"—"}</p><p class="mu" style="margin:0 0 6px"><strong>Opciones económicas (sin XL ni Legacy):</strong> ${econ||"—"}</p><p class="mu" style="margin:0 0 6px"><strong>Alternativas (Top 60):</strong> ${alts.join(", ")||"—"}</p><p class="mu" style="margin:0 0 10px;font-size:.82rem"><strong>Disponibilidad:</strong> datos simulados de PvPoke; no incluye spawns salvajes, huevos ni rotación de eventos en curso.</p><div style="display:flex;flex-wrap:wrap;gap:6px"><a href="/analizador-equipos/?league=${esc(lg)}" class="btn-sm" style="text-decoration:none">Armar equipo en ${esc(info.label||lg)} →</a><a href="/equipos/" class="btn-sm" style="text-decoration:none">Equipos recomendados →</a></div>`;
  box.hidden=false;
}

function grid(resetScroll=true){
  const lg=resolveSafeLeagueKey(ACTIVE_RANKING_LEAGUE),role=$("rrole").value||"general",q=norm($("q").value.trim());
  ACTIVE_RANKING_LEAGUE=lg;
  const speciesFilter=ACTIVE_SPECIES_FILTER?ACTIVE_SPECIES_FILTER.toLowerCase():"";
  const info=LEAGUES[lg];
  const rkTitle=$("rk-title");
  if(rkTitle)rkTitle.textContent="Ranking de "+(info?info.label:"PvP");
  const pageH1=$("page-h1");
  if(pageH1&&typeof ACTIVE_VIEW!=="undefined"&&ACTIVE_VIEW==="ranking"){
    pageH1.textContent="Ranking de "+(info?info.label:"PvP");
  }
  $("rk-desc").textContent=(info&&info.desc)?info.desc:"Los mejores Pokémon y ataques de este formato competitivo.";
  renderRankingFormatHeader(lg);
  if($("rk-meta-changes"))renderMetaChangesPanel(lg);
  renderCupSummaryPanel(lg);
  const accNote=$("rk-accessible-note");
  if(accNote){
    const acc=getAccessibleFilterFlags();
    if(acc.noXl||acc.lowCost||acc.noLegacy){
      accNote.textContent="Filtro de Meta Accesible activo: prioriza accesibilidad de recursos sobre el rendimiento teórico máximo.";
      accNote.hidden=false;
    }else{
      accNote.textContent="";
      accNote.hidden=true;
    }
  }
  if(LEAGUE_STATE[lg]==="loading"){
    const hasSsr=$("grid").children.length>0&&Boolean($("grid").querySelector(".row"));
    if(!hasSsr){
      $("grid").innerHTML='<p class="mu">Cargando datos de la liga...</p>';
      if(resetScroll)$("grid").scrollTop=0;
    }
    return;
  }
  if(LEAGUE_STATE[lg]==="error"){
    $("grid").innerHTML=`<div class="err-box"><p>No se pudieron cargar los datos de esta liga (<code>data/liga_${esc(lg)}.json</code>).</p><button type="button" class="btn-sm" data-retry-league="${esc(lg)}">Reintentar</button></div>`;
    if(resetScroll)$("grid").scrollTop=0;
    return;
  }
  const raw=Array.isArray(DATA[lg])?DATA[lg]:[];
  if(!raw.length){
    $("grid").innerHTML='<p class="mu">No hay datos cargados para esta liga todavía. Añade su archivo de ranking de PvPoke en la carpeta y vuelve a ejecutar <code>build_data.py</code>.</p>';
    if(resetScroll)$("grid").scrollTop=0;
    return;
  }
  const{fullRanked,filtered,belowTopMatches}=getFilteredRankedSlice(lg,role,q,speciesFilter);

  if(filtered.length){
    let html=filtered.map(({p,rk})=>card(p,rk,role,lg)).join("");
    if(!q&&!speciesFilter&&fullRanked.length>RANKING_VISIBLE_LIMIT){
      const nextStep=Math.min(fullRanked.length,RANKING_VISIBLE_LIMIT+RANKING_PAGE_SIZE);
      html+=`<div class="rk-more-bar"><span class="mu" style="margin:0">Mostrando <strong>Top ${RANKING_VISIBLE_LIMIT}</strong> de <strong>${fullRanked.length}</strong> Pokémon clasificados.</span><button type="button" class="btn-sm" data-rk-more="1">Mostrar hasta #${nextStep}</button></div>`;
    }
    $("grid").innerHTML=html;
    if(resetScroll)$("grid").scrollTop=0;
    return;
  }

  if(q||speciesFilter){
    if(belowTopMatches.length){
      const shownMatches=belowTopMatches.slice(0,5);
      const roleObj=ROLES.find(r=>r.key===role);
      const roleLabel=roleObj?roleObj.label:role;
      const cardsHtml=shownMatches.map(({p,rk})=>card(p,rk,role,lg)).join("");
      const extraCount=belowTopMatches.length-shownMatches.length;
      const extraNote=extraCount>0?`<p class="mu" style="margin:0">Se muestran las 5 primeras coincidencias de ${belowTopMatches.length} encontradas fuera del Top ${RANKING_VISIBLE_LIMIT}.</p>`:"";
      $("grid").innerHTML=`<div class="below-top-box"><div class="below-top-head"><p style="margin:0">El ranking muestra el <strong>Top ${RANKING_VISIBLE_LIMIT}</strong> por defecto para el rol <strong>${esc(roleLabel)}</strong>, pero encontramos coincidencias fuera de ese corte con su ficha completa y puesto real:</p><button type="button" class="btn-sm" data-clear-rk-q="1">Limpiar búsqueda</button></div><div class="grid">${cardsHtml}</div>${extraNote}</div>`;
      if(resetScroll)$("grid").scrollTop=0;
      return;
    }
    const accCheck=getAccessibleFilterFlags();
    const hasAccCheck=accCheck.noXl||accCheck.lowCost||accCheck.noLegacy;
    if(!hasAccCheck){
      if(typeof DEX_STATE!=="undefined"&&DEX_STATE!=="ready"&&typeof ensureDex==="function"){
        ensureDex().then(()=>{if(typeof ACTIVE_VIEW==="undefined"||ACTIVE_VIEW==="ranking")grid(false)}).catch(()=>{});
      }
      const dexHits=findDexFallbackMatches(q,speciesFilter,lg);
      if(dexHits.length){
        const cardsHtml=dexHits.map(hit=>renderDexFallbackCard(hit,lg,fullRanked.length)).join("");
        $("grid").innerHTML=`<div class="below-top-box"><div class="below-top-head"><p style="margin:0"><strong>${esc(dexHits.length===1?"1 especie encontrada":"Especies encontradas")}</strong> en la Pokédex fuera del Top ${fmt(fullRanked.length)} cargado para este formato:</p><button type="button" class="btn-sm" data-clear-rk-q="1">Limpiar búsqueda</button></div><div class="grid">${cardsHtml}</div></div>`;
        if(resetScroll)$("grid").scrollTop=0;
        return;
      }
    }
  }

  const acc=getAccessibleFilterFlags();
  const hasAcc=acc.noXl||acc.lowCost||acc.noLegacy;
  const emptyMsg=(q||speciesFilter)&&hasAcc
    ?"Ningún Pokémon coincide con tu búsqueda y los filtros de Meta Accesible activos."
    :hasAcc
      ?"Ningún Pokémon del Top cumple todos los filtros de Meta Accesible activos."
      :"Ningún Pokémon coincide o no está incluido en los datos cargados de este formato.";
  $("grid").innerHTML=`<p class="mu">${emptyMsg}</p>`;
  if(resetScroll)$("grid").scrollTop=0;
}
