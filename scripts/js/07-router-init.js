/* NAVEGACIÓN POR VISTAS (HASH ROUTING Y SOPORTE SSR) */
const VIEWS=["inicio","calendario","iv","equipo","tipos","comparador","ranking","copas"];
const PATH_TO_VIEW={
  "/calculadora-iv":{view:"iv",league:null},
  "/analizador-equipos":{view:"equipo",league:null},
  "/calculadora-tipos":{view:"tipos",league:null},
  "/comparador":{view:"comparador",league:null},
  "/calendario-eventos":{view:"calendario",league:null},
  "/liga-super":{view:"ranking",league:"super"},
  "/liga-ultra":{view:"ranking",league:"ultra"},
  "/liga-master":{view:"ranking",league:"master"}
};
const VIEW_TO_PATH={
  inicio:"/",
  iv:"/calculadora-iv/",
  equipo:"/analizador-equipos/",
  tipos:"/calculadora-tipos/",
  comparador:"/comparador/",
  calendario:"/calendario-eventos/"
};
function resolveViewFromPathname(pathname){
  const clean=String(pathname||"").replace(/\/+$/,"").toLowerCase()||"/";
  if(Object.prototype.hasOwnProperty.call(PATH_TO_VIEW,clean)){
    return PATH_TO_VIEW[clean];
  }
  if(clean.startsWith("/copa-")){
    const slug=clean.slice("/copa-".length);
    if(slug)return{view:"ranking",league:slug};
  }
  return null;
}
function getCanonicalPathnameForView(view){
  return Object.prototype.hasOwnProperty.call(VIEW_TO_PATH,view)?VIEW_TO_PATH[view]:null;
}
function parseHashParams(qStr){
  const out={};
  if(!qStr)return out;
  qStr.split("&").forEach(pair=>{
    const eq=pair.indexOf("=");
    if(eq<0)return;
    const k=decodeURIComponent(pair.slice(0,eq));
    const v=decodeURIComponent(pair.slice(eq+1).replace(/\+/g," "));
    out[k]=v;
  });
  return out;
}
function normSpeciesId(id){
  return String(id||"").trim().toLowerCase().replace(/-/g,"_");
}
function route(){
  const rawFull=(location.hash||"").replace(/^#/,"");
  if(!rawFull&&typeof location!=="undefined"&&(location.pathname.startsWith("/pokemon/")||location.pathname.startsWith("/guias/")||location.pathname.startsWith("/cambios-temporada/"))){
    return;
  }
  const qMark=rawFull.indexOf("?");
  const rawPath=(qMark>=0?rawFull.slice(0,qMark):rawFull);
  const queryParams=parseHashParams(qMark>=0?rawFull.slice(qMark+1):"");
  const rawLower=rawPath.toLowerCase();

  let view="inicio",leagueFromHash=null,sharedTeamSpec=null,invalidSharedLink=false,sharedIvSpec=null,invalidIvLink=false;
  if(!rawPath){
    const curPath=typeof location!=="undefined"?location.pathname:"";
    const cleanPath=String(curPath||"").replace(/\/+$/,"").toLowerCase()||"/";
    const fromPath=resolveViewFromPathname(curPath);
    if(fromPath){
      view=fromPath.view;
      if(fromPath.league){
        const match=Object.keys(LEAGUES).find(k=>k.toLowerCase()===fromPath.league.toLowerCase());
        if(match)leagueFromHash=match;
      }
    }else if(cleanPath==="/"){
      view="inicio";
    }else if(INIT_VIEW&&INIT_VIEW!=="__INIT_VIEW__"){
      if(INIT_VIEW.startsWith("ranking-")){
        view="ranking";
        const sub=INIT_VIEW.slice("ranking-".length);
        const match=Object.keys(LEAGUES).find(k=>k.toLowerCase()===sub.toLowerCase());
        if(match)leagueFromHash=match;
      }else if(VIEWS.includes(INIT_VIEW)){
        view=INIT_VIEW;
      }
    }
  }else if(rawLower.startsWith("iv")){
    view="iv";
    if(rawLower.startsWith("iv=")){
      const spec=rawPath.slice("iv=".length);
      const parts=spec.split(":");
      let sidRaw="",ivsRaw="",lgMatched=null;
      if(parts.length===3){
        const lgRaw=parts[0].trim().toLowerCase();
        lgMatched=Object.keys(LEAGUES).find(k=>k.toLowerCase()===lgRaw)||null;
        if(!lgMatched)invalidIvLink=true;
        sidRaw=parts[1].trim().toLowerCase();
        ivsRaw=parts[2].trim();
      }else if(parts.length===2){
        sidRaw=parts[0].trim().toLowerCase();
        ivsRaw=parts[1].trim();
      }
      const ivNums=ivsRaw.split(/[-/,]/).map(n=>parseInt(n,10));
      if(!invalidIvLink&&sidRaw&&ivNums.length===3&&ivNums.every(n=>Number.isInteger(n)&&n>=0&&n<=15)){
        sharedIvSpec={lg:lgMatched,sid:sidRaw,ivs:ivNums};
      }else{
        invalidIvLink=true;
      }
    }else if(rawLower!=="iv"){
      invalidIvLink=true;
    }
  }else if(rawLower.startsWith("equipo")){
    view="equipo";
    if(rawLower.startsWith("equipo=")){
      const spec=rawPath.slice("equipo=".length);
      const colon=spec.indexOf(":");
      if(colon>0){
        const lgRaw=spec.slice(0,colon).trim().toLowerCase();
        const lgMatch=Object.keys(LEAGUES).find(k=>k.toLowerCase()===lgRaw);
        const spIds=spec.slice(colon+1).split(",").map(s=>s.trim().toLowerCase()).filter(Boolean);
        if(lgMatch&&spIds.length===3){
          sharedTeamSpec={lg:lgMatch,ids:spIds,moves:queryParams.moves||""};
        }else{
          invalidSharedLink=true;
        }
      }else{
        invalidSharedLink=true;
      }
    }else if(rawLower!=="equipo"){
      invalidSharedLink=true;
    }
  }else if(rawLower==="ranking"||rawLower.startsWith("ranking-")){
    view="ranking";
    const sub=rawLower.slice("ranking-".length);
    if(sub){
      const match=Object.keys(LEAGUES).find(k=>k.toLowerCase()===sub);
      if(match)leagueFromHash=match;
    }
  }else if(VIEWS.includes(rawLower)){
    view=rawLower;
  }

  VIEWS.forEach(v=>{
    const el=$("view-"+v);
    if(el)el.hidden=(v!==view);
  });
  ACTIVE_VIEW=view;
  syncPageHeading(view,leagueFromHash||ACTIVE_RANKING_LEAGUE);
  syncPageSeoMeta(view,leagueFromHash||ACTIVE_RANKING_LEAGUE);
  const navTarget=view==="copas"?"ranking":view;
  document.querySelectorAll("nav a[data-nav]").forEach(a=>{
    if(a.dataset.nav===navTarget)a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  });

  if(view==="ranking"){
    const lg=leagueFromHash||$("rfmt").value||"super";
    if(ACTIVE_RANKING_LEAGUE!==lg)RANKING_VISIBLE_LIMIT=RANKING_PAGE_SIZE;
    ACTIVE_RANKING_LEAGUE=lg;
    ACTIVE_SPECIES_FILTER=typeof queryParams.species==="string"?queryParams.species.trim():"";
    syncRankingSelector(lg);
    if(typeof queryParams.q==="string"){
      $("q").value=queryParams.q;
    }
    if(LEAGUE_STATE[lg]==="ready"&&Array.isArray(DATA[lg])){
      syncRoleOptions();
      grid(true);
    }else{
      const req=ensureLeague(lg);
      grid(true);
      req
        .then(()=>{if(ACTIVE_RANKING_LEAGUE===lg){syncRoleOptions();grid(true)}})
        .catch(()=>{if(ACTIVE_RANKING_LEAGUE===lg)grid(true)});
    }
  }else if(view==="copas"){
    renderAllCupsDirectory();
  }else if(view==="equipo"){
    const searchStr=typeof location!=="undefined"&&location.search?location.search:"";
    const spParams=parseHashParams(searchStr.replace(/^\?/,""));
    if(!sharedTeamSpec&&!invalidSharedLink&&typeof spParams.team==="string"&&spParams.team.trim()){
      const qIds=spParams.team.split(",").map(s=>s.trim().toLowerCase()).filter(Boolean);
      const qLg=String(spParams.league||"super").trim().toLowerCase();
      if(qIds.length===3&&new Set(qIds).size===3){
        const matchedLg=Object.keys(LEAGUES).find(k=>k.toLowerCase()===qLg)||"super";
        sharedTeamSpec={lg:matchedLg,ids:qIds,moves:spParams.moves||""};
      }else{
        invalidSharedLink=true;
      }
    }
    if(invalidSharedLink){
      TEAM_SEL=[null,null,null];
      [0,1,2].forEach(i=>{$("t"+i).value="";closeTeamDropdown(i)});
      updateTeamClearButtons();
      $("res").innerHTML='<div class="err-box"><p>El enlace compartido de equipo no es válido (usa el formato <code>#equipo=liga:id1,id2,id3</code> con tres Pokémon distintos).</p></div>';
    }else if(sharedTeamSpec){
      TEAM_SEL=[null,null,null];
      [0,1,2].forEach(i=>{$("t"+i).value="";closeTeamDropdown(i)});
      updateTeamClearButtons();
      const lg=sharedTeamSpec.lg;
      syncTeamSelector(lg);
      if(LEAGUE_STATE[lg]==="ready"&&Array.isArray(DATA[lg])){
        applySharedTeamIds(lg,sharedTeamSpec.ids,null,sharedTeamSpec.moves);
      }else{
        $("res").innerHTML='<p class="mu" style="margin-top:0">Cargando datos de la liga para verificar el equipo compartido...</p>';
        ensureLeague(lg).then(list=>{
          if($("tleague").value!==lg)return;
          applySharedTeamIds(lg,sharedTeamSpec.ids,list,sharedTeamSpec.moves);
        }).catch(()=>{
          if($("tleague").value===lg)team();
        });
      }
    }else{
      const searchStr=typeof location!=="undefined"&&location.search?location.search:"";
      const spParams=parseHashParams(searchStr.replace(/^\?/,""));
      const addId=(spParams.add||"").trim().toLowerCase();
      const rivalParam=(spParams.rival||"").trim();
      if(rivalParam&&typeof TEAM_RIVAL_INPUT!=="undefined")TEAM_RIVAL_INPUT=rivalParam;
      const lg=$("tleague").value;
      [0,1,2].forEach(i=>{
        const idx=TEAM_SEL[i];
        const list=DATA[lg]||[];
        if(idx!=null&&list[idx]){
          $("t"+i).value=list[idx].n;
        }else if(idx!=null&&LEAGUE_STATE[lg]==="ready"){
          TEAM_SEL[i]=null;
          $("t"+i).value="";
        }
        closeTeamDropdown(i);
      });
      updateTeamClearButtons();
      team();
      ensureLeague(lg)
        .then(()=>{
          if($("tleague").value!==lg)return;
          const list=DATA[lg]||[];
          if(addId){
            const addNorm=normSpeciesId(addId);
            const addIdx=list.findIndex(p=>p&&p.i&&normSpeciesId(p.i)===addNorm);
            if(addIdx>=0&&!TEAM_SEL.includes(addIdx)){
              const freeSlot=TEAM_SEL.findIndex(v=>v==null);
              const dst=freeSlot>=0?freeSlot:0;
              TEAM_SEL[dst]=addIdx;
            }
          }
          [0,1,2].forEach(i=>{
            const idx=TEAM_SEL[i];
            if(idx!=null&&list[idx])$("t"+i).value=list[idx].n;
          });
          updateTeamClearButtons();
          team();
        })
        .catch(()=>{if($("tleague").value===lg)team()});
    }
  }else if(view==="tipos"){
    renderTypes();
    if(typeof ensureOpenLeaguesForTypes==="function")ensureOpenLeaguesForTypes();
    ensureLeague(TYPES_LEAGUE)
      .then(()=>{if(!$("view-tipos").hidden)renderTypes()})
      .catch(()=>{if(!$("view-tipos").hidden)renderTypes()});
  }else if(view==="iv"){
    if(invalidIvLink){
      SEL_ID=null;
      $("dq").value="";
      $("ivr").innerHTML='<div class="err-box"><p>El enlace compartido de Calculadora IV no es válido (usa el formato <code>#iv=super:especie:0-15-15</code>).</p></div>';
    }else if(sharedIvSpec){
      if(DEX_STATE==="ready"){
        applySharedIvSpec(sharedIvSpec,queryParams);
      }else{
        $("ivr").innerHTML='<p class="mu" style="margin-top:0">Cargando Pokédex para abrir el cálculo compartido...</p>';
        ensureDex()
          .then(()=>{if(!$("view-iv").hidden)applySharedIvSpec(sharedIvSpec,queryParams)})
          .catch(()=>{});
      }
    }else{
      const searchStr=typeof location!=="undefined"&&location.search?location.search:"";
      const spParams=parseHashParams(searchStr.replace(/^\?/,""));
      const pkQuery=(spParams.pokemon||"").trim().toLowerCase();
      if(DEX_STATE==="ready"){
        if(pkQuery){
          const pkNorm=normSpeciesId(pkQuery);
          const match=DEX.find(x=>normSpeciesId(x[0])===pkNorm);
          if(match){SEL_ID=match[0];$("dq").value=match[1];}
        }
        ivcalc();
      }else{
        ivcalc();
        ensureDex().then(()=>{
          if(pkQuery){
            const pkNorm=normSpeciesId(pkQuery);
            const match=DEX.find(x=>normSpeciesId(x[0])===pkNorm);
            if(match){SEL_ID=match[0];$("dq").value=match[1];}
          }
          if(!$("view-iv").hidden)ivcalc();
        }).catch(()=>{});
      }
    }
  }else if(view==="inicio"){
    renderHomeRankings();
  }
  window.scrollTo(0,0);
}

function applySharedTeamIds(lg,spIds,listArg=null,movesSpec=""){
  if(typeof parseAndApplySharedMoves==="function")parseAndApplySharedMoves(spIds,movesSpec);
  if(movesSpec&&typeof ensureGlobalSearchData==="function"&&((typeof MOVES_META!=="object"||!MOVES_META||!Object.keys(MOVES_META).length)||(typeof DEX_STATE!=="undefined"&&DEX_STATE!=="ready"))){
    ensureGlobalSearchData().then(()=>{if($("tleague")&&$("tleague").value===lg&&typeof parseAndApplySharedMoves==="function"){parseAndApplySharedMoves(spIds,movesSpec);team();}}).catch(()=>{});
  }
  const list=Array.isArray(listArg)?listArg:(DATA[lg]||[]);
  const leagueName=(LEAGUES[lg]&&LEAGUES[lg].label)||lg;
  const matchedIndices=[];
  const missingIds=[];

  spIds.forEach(sid=>{
    const sidNorm=normSpeciesId(sid);
    const idx=list.findIndex(p=>p&&normSpeciesId(p.i)===sidNorm);
    if(idx>=0){
      matchedIndices.push({idx,mon:list[idx]});
    }else{
      missingIds.push(sid);
    }
  });

  const hasDupes=matchedIndices.length>1&&new Set(matchedIndices.map(x=>x.idx)).size<matchedIndices.length;

  if(!missingIds.length&&!hasDupes&&matchedIndices.length===3){
    const foundIndices=matchedIndices.map(x=>x.idx);
    TEAM_SEL=foundIndices;
    [0,1,2].forEach(i=>{
      $("t"+i).value=list[foundIndices[i]].n;
      closeTeamDropdown(i);
    });
    updateTeamClearButtons();
    team();
    return;
  }

  const uniqueValid=[];
  const seenIdx=new Set();
  matchedIndices.forEach(item=>{
    if(!seenIdx.has(item.idx)&&uniqueValid.length<3){
      seenIdx.add(item.idx);
      uniqueValid.push(item);
    }
  });
  TEAM_SEL=[null,null,null];
  [0,1,2].forEach(i=>{
    if(uniqueValid[i]){
      TEAM_SEL[i]=uniqueValid[i].idx;
      $("t"+i).value=uniqueValid[i].mon.n;
    }else{
      $("t"+i).value="";
    }
    closeTeamDropdown(i);
  });
  updateTeamClearButtons();

  const reasons=[];
  if(missingIds.length){
    reasons.push(`no están disponibles en <strong>${esc(leagueName)}</strong>: <code>${esc(missingIds.join(", "))}</code>`);
  }
  if(hasDupes){
    reasons.push("contiene Pokémon repetidos");
  }
  const detailText=reasons.length?reasons.join(" y "):"uno o más Pokémon del enlace no son válidos en esta liga";
  $("res").innerHTML=`<div class="err-box"><p>No se pudo cargar el equipo completo del enlace porque ${detailText}. Puedes completar o ajustar el trío manualmente en los selectores de arriba.</p></div>`;
}

const VIEW_H1={
  inicio:"VivreGO: herramientas y rankings PvP de Pokémon GO",
  iv:"Calculadora de IV PvP de Pokémon GO (Rango 1)",
  equipo:"Analizador de equipos PvP de Pokémon GO",
  tipos:"Calculadora de tipos y efectividad · Pokémon GO",
  calendario:"Calendario de eventos y horarios de Pokémon GO",
  copas:"Clasificaciones en todas las Copas y Ligas"
};
let ACTIVE_VIEW="inicio";
function syncPageHeading(view,lg){
  const h1=$("page-h1");
  if(!h1)return;
  if(view==="ranking"){
    const info=LEAGUES[lg||ACTIVE_RANKING_LEAGUE];
    h1.textContent="Ranking de "+(info?info.label:"PvP");
    return;
  }
  if(VIEW_H1[view])h1.textContent=VIEW_H1[view];
}

const VIEW_SEO={
  inicio:{
    title:"VivreGO — Eventos, IV y Rankings PvP de Pokémon GO",
    desc:"Herramientas en español para Pokémon GO: calendario de eventos, calculadora de rango IV PvP, analizador de equipo, calculadora de tipos y rankings."
  },
  iv:{
    title:"Calculadora de Rango IV PvP para Pokémon GO — VivreGO",
    desc:"Calcula el puesto exacto (#1 a #4096), nivel, PC y producto de estadísticas en Liga Súper, Ultra y Master para Pokémon GO."
  },
  equipo:{
    title:"Analizador de Equipos PvP para Pokémon GO — VivreGO",
    desc:"Evalúa cobertura de ataques rápidos y cargados, debilidades compartidas, amenazas 1v1 del meta y sugerencias de reemplazo."
  },
  tipos:{
    title:"Calculadora de Tipos y Debilidades en Pokémon GO — VivreGO",
    desc:"Consulta multiplicadores defensivos y ofensivos exactos (×2,56, ×1,60, ×0,625, ×0,39, ×0,24) y compara combinaciones de tipos."
  },
  calendario:{
    title:"Calendario de Eventos de Pokémon GO — VivreGO",
    desc:"Consulta fechas, horarios locales o globales, bonificaciones, ataques destacados y exporta eventos .ics para Pokémon GO."
  },
  copas:{
    title:"Copas y Ligas PvP de Pokémon GO — VivreGO",
    desc:"Directorio de ligas principales, copas activas y formatos históricos de Pokémon GO PvP."
  }
};
function syncPageSeoMeta(view,lg){
  if(typeof document==="undefined")return;
  let title="",desc="",pathRel="/";
  if(view==="ranking"){
    const key=lg||ACTIVE_RANKING_LEAGUE||"super";
    const info=LEAGUES[key];
    title=`${info?info.label:"Ranking PvP"} — Ranking PvP · VivreGO`;
    desc=(info&&info.desc)?info.desc:"Los mejores Pokémon y ataques de este formato competitivo.";
    pathRel=(info&&info.isCup)?`/copa-${key}/`:(["super","ultra","master"].includes(key)?`/liga-${key}/`:`/#ranking-${key}`);
  }else{
    const meta=VIEW_SEO[view]||VIEW_SEO.inicio;
    title=meta.title;
    desc=meta.desc;
    pathRel=getCanonicalPathnameForView(view)||(view==="copas"?"/#copas":"/");
  }
  if(title)document.title=title;
  const setMeta=(sel,val)=>{
    const el=document.querySelector(sel);
    if(el&&val)el.setAttribute(el.tagName==="LINK"?"href":"content",val);
  };
  const origin=(typeof location!=="undefined"&&location.origin&&location.origin!=="null")?location.origin:"https://vivrego.eduardoedu1223r.workers.dev";
  const absUrl=origin+pathRel;
  setMeta('link[rel="canonical"]',absUrl);
  setMeta('meta[name="description"]',desc);
  setMeta('meta[property="og:title"]',title);
  setMeta('meta[property="og:description"]',desc);
  setMeta('meta[property="og:url"]',absUrl);
  setMeta('meta[name="twitter:title"]',title);
  setMeta('meta[name="twitter:description"]',desc);
}

function resolveSiteHref(rawHref){
  const base=(DATA_BASE&&DATA_BASE!=="__DATA_BASE__")?String(DATA_BASE).trim():"";
  if(!base)return rawHref;
  const normalizedBase=base.endsWith("/")?base:base+"/";
  if(!rawHref||rawHref.startsWith("#")){
    return normalizedBase+(rawHref||"#inicio");
  }
  if(/^(?:[a-z]+:|\/)/i.test(rawHref))return rawHref;
  return normalizedBase+rawHref.replace(/^\.\//,"");
}

function bindEl(id,prop,fn){
  const el=$(id);
  if(el)el[prop]=fn;
}
syncThemeButton();
bindEl("theme-toggle","onclick",toggleTheme);
renderHomeRankings();
initSelectors();
initTypeSelectors();
if(DATA_BASE&&DATA_BASE!=="__DATA_BASE__"){
  document.querySelectorAll("header .logo, .view .back, .btn-cups, nav[aria-label=\"Secciones\"] a").forEach(a=>{
    const cur=a.getAttribute("href");
    if(cur)a.setAttribute("href",resolveSiteHref(cur));
  });
}
const debouncedGrid=debounce(()=>grid(true),120);
const debouncedCups=debounce(renderAllCupsDirectory,120);
["rk-no-xl","rk-low-cost","rk-no-legacy"].forEach(id=>bindEl(id,"onchange",()=>grid(true)));
bindEl("cup-q","oninput",debouncedCups);
bindEl("rfmt","onchange",()=>{
  const rfmtEl=$("rfmt");
  if(!rfmtEl)return;
  const lg=rfmtEl.value;
  ACTIVE_RANKING_LEAGUE=lg;
  RANKING_VISIBLE_LIMIT=RANKING_PAGE_SIZE;
  syncRankingSelector(lg);
  if(LEAGUE_STATE[lg]==="ready"&&Array.isArray(DATA[lg])){
    syncRoleOptions();
    grid(true);
  }else{
    const req=ensureLeague(lg);
    grid(true);
    req
      .then(()=>{if(ACTIVE_RANKING_LEAGUE===lg){syncRoleOptions();grid(true)}})
      .catch(()=>{if(ACTIVE_RANKING_LEAGUE===lg)grid(true)});
  }
  try{const targetUrl=(!DATA_BASE||DATA_BASE==="__DATA_BASE__")?("#ranking-"+lg):resolveSiteHref("#ranking-"+lg);history.replaceState(null,"",targetUrl)}catch(_){}
});
bindEl("rrole","onchange",()=>{
  RANKING_VISIBLE_LIMIT=RANKING_PAGE_SIZE;
  syncRoleDesc();
  grid(true);
});
bindEl("q","onfocus",()=>{
  const qEl=$("q");
  if(qEl&&qEl.value.trim())renderRankingDropdown(qEl.value);
});
bindEl("q","oninput",()=>{
  ACTIVE_SPECIES_FILTER="";
  const qEl=$("q");
  if(qEl)renderRankingDropdown(qEl.value);
  debouncedGrid();
});
bindEl("q","onkeydown",e=>{
  const box=$("rk-ac"),qEl=$("q");
  if(!box||!qEl)return;
  if(e.key==="ArrowDown"){
    e.preventDefault();
    if(box.hidden&&qEl.value.trim())renderRankingDropdown(qEl.value);
    highlightRankingAc(RK_AC.idx+1);
  }else if(e.key==="ArrowUp"){
    e.preventDefault();
    if(box.hidden&&qEl.value.trim())renderRankingDropdown(qEl.value);
    highlightRankingAc(RK_AC.idx-1);
  }else if(e.key==="Enter"){
    if(!box.hidden&&RK_AC.list.length){
      e.preventDefault();
      selectRankingAc(RK_AC.list[RK_AC.idx>=0?RK_AC.idx:0]);
    }
  }else if(e.key==="Escape"){
    closeRankingDropdown();
  }
});
bindEl("rk-ac","onmousedown",e=>{
  const item=e.target.closest(".ac-item");
  if(item){
    e.preventDefault();
    selectRankingAc(RK_AC.list[Number(item.dataset.rkPos)]);
  }
});
bindEl("grid","onclick",e=>{
  const clrBtn=e.target.closest("[data-clear-rk-q]");
  if(clrBtn){
    debouncedGrid.cancel();
    ACTIVE_SPECIES_FILTER="";
    const qEl=$("q");
    if(qEl)qEl.value="";
    closeRankingDropdown();
    grid(true);
    if(qEl)qEl.focus();
    return;
  }
  const moreBtn=e.target.closest("[data-rk-more]");
  if(moreBtn){
    RANKING_VISIBLE_LIMIT+=RANKING_PAGE_SIZE;
    grid(false);
  }
});
bindEl("cnt","onchange",()=>{
  const cntEl=$("cnt");
  if(!cntEl)return;
  document.querySelectorAll("#grid details").forEach(x=>{x.open=cntEl.checked});
});
bindEl("tleague","onchange",()=>{
  const tl=$("tleague");
  if(tl)syncTeamSelector(tl.value);
  loadTeamOptions();
});
bindEl("ty1","onchange",()=>{TYPES_SELECTED_SPECIES=null;syncType2Options();renderTypes()});
bindEl("ty2","onchange",()=>{TYPES_SELECTED_SPECIES=null;renderTypes()});
bindEl("tyb1","onchange",()=>{syncCompareType2Options();renderTypes()});
bindEl("tyb2","onchange",renderTypes);
bindEl("types-mode-def","onclick",()=>{TYPES_MODE="def";renderTypes()});
bindEl("types-mode-atk","onclick",()=>{TYPES_MODE="atk";renderTypes()});
bindEl("types-go-toggle","onchange",()=>{TYPES_GO_MODE=Boolean($("types-go-toggle")&&$("types-go-toggle").checked);renderTypes()});
bindEl("types-compare-toggle","onclick",()=>{TYPES_COMPARE_OPEN=!TYPES_COMPARE_OPEN;renderTypes()});
(()=>{
  const tpInp=$("tp-pokemon-q"),tpAc=$("tp-pokemon-ac");
  if(!tpInp||!tpAc)return;
  let tpHits=[];
  const closeTpAc=()=>{tpAc.hidden=true;tpInp.setAttribute("aria-expanded","false");};
  const renderTpAc=()=>{
    const q=norm(tpInp.value.trim());
    if(!q){tpHits=[];closeTpAc();return;}
    if(typeof DEX==="undefined"||!Array.isArray(DEX)||!DEX.length){
      tpAc.innerHTML='<div class="mu" style="padding:8px 12px">Cargando Pokédex…</div>';
      tpAc.hidden=false;
      return;
    }
    tpHits=DEX.filter(r=>Array.isArray(r)&&r[0]&&(norm(r[1]).includes(q)||norm(r[7]||"").includes(q)||norm(r[0]).includes(q))).slice(0,20);
    if(!tpHits.length){tpAc.innerHTML='<div class="mu" style="padding:8px 12px">Sin coincidencias</div>';tpAc.hidden=false;return;}
    tpAc.innerHTML=tpHits.map((r,i)=>`<button type="button" class="ac-item" role="option" data-tp-pk="${i}"><span>${esc(r[1])}</span><small>${esc(tn(Array.isArray(r[6])?r[6]:["normal"]))}</small></button>`).join("");
    tpAc.hidden=false;
    tpInp.setAttribute("aria-expanded","true");
  };
  const pickTp=(idx)=>{
    const r=tpHits[idx];
    if(!r)return;
    const types=Array.isArray(r[6])&&r[6].length?r[6]:["normal"];
    TYPES_SELECTED_SPECIES={id:r[0],name:r[1],types,dexNum:r[9]||""};
    if($("ty1"))$("ty1").value=types[0];
    syncType2Options();
    if($("ty2"))$("ty2").value=types[1]||"";
    tpInp.value=r[1];
    closeTpAc();
    renderTypes();
  };
  tpInp.onfocus=()=>{
    if(typeof ensureDex==="function"&&typeof DEX_STATE!=="undefined"&&DEX_STATE!=="ready"){
      ensureDex().then(()=>{if(tpInp.value.trim())renderTpAc();}).catch(()=>{});
    }
    if(tpInp.value.trim())renderTpAc();
  };
  tpInp.oninput=()=>{
    if(typeof ensureDex==="function"&&typeof DEX_STATE!=="undefined"&&DEX_STATE!=="ready"){
      ensureDex().then(()=>{if(tpInp.value.trim())renderTpAc();}).catch(()=>{});
    }
    renderTpAc();
  };
  tpInp.onkeydown=e=>{
    if(e.key==="Escape")closeTpAc();
    else if(e.key==="Enter"&&tpHits.length){e.preventDefault();pickTp(0);}
  };
  tpAc.onclick=e=>{
    const btn=e.target.closest("[data-tp-pk]");
    if(btn)pickTp(Number(btn.dataset.tpPk));
  };
})();
bindEl("types-res","onclick",e=>{
  const lgBtn=e.target.closest("[data-type-lg]");
  if(lgBtn){
    TYPES_LEAGUE=lgBtn.dataset.typeLg||"super";
    renderTypes();
    ensureLeague(TYPES_LEAGUE)
      .then(()=>{if(!$("view-tipos").hidden)renderTypes()})
      .catch(()=>{if(!$("view-tipos").hidden)renderTypes()});
    return;
  }
  const tpRun=e.target.closest("[data-tp-cmp-run]");
  if(tpRun){
    TYPES_SPECIES_CMP=[0,1,2].map(i=>($(`tp-sp-${i}`)&&$(`tp-sp-${i}`).value)||"");
    TYPES_SPECIES_CMP_OPEN=true;
    if(typeof ensureOpenLeaguesForTypes==="function")ensureOpenLeaguesForTypes();
    renderTypes();
    return;
  }
  const sumEl=e.target.closest("#tp-species-cmp > summary");
  if(sumEl){
    const det=sumEl.parentElement;
    if(det)TYPES_SPECIES_CMP_OPEN=!det.open;
    if(typeof ensureOpenLeaguesForTypes==="function")ensureOpenLeaguesForTypes();
  }
});
bindEl("cal-filters","onclick",e=>{
  const btn=e.target.closest("[data-cal-filter]");
  if(!btn)return;
  CAL_FILTER=btn.dataset.calFilter||"all";
  const fltBox=$("cal-filters");
  if(fltBox){
    fltBox.querySelectorAll(".flt-btn").forEach(b=>{
      b.setAttribute("aria-pressed",b===btn?"true":"false");
    });
  }
  const evsEl=$("evs");
  if(evsEl)evsEl.scrollTop=0;
  render();
});
bindEl("cal-toggle-past","onclick",()=>{
  SHOW_PAST_EVENTS=!SHOW_PAST_EVENTS;
  const evsEl=$("evs");
  if(evsEl)evsEl.scrollTop=0;
  render();
});
bindEl("res","onclick",e=>{
  const copyBtn=e.target.closest("[data-copy-team]");
  if(copyBtn){
    handleCopyLink(copyBtn,buildTeamShareUrl);
    return;
  }
  const pngBtn=e.target.closest("[data-download-png]");
  if(pngBtn){
    downloadTeamPng(pngBtn);
    return;
  }
  const addBtn=e.target.closest("[data-add-idx]");
  if(addBtn){
    const newIdx=Number(addBtn.dataset.addIdx);
    const freeSlot=TEAM_SEL.findIndex(v=>v==null);
    const tlEl=$("tleague"),lg=tlEl?tlEl.value:"super",list=DATA[lg]||[];
    if(freeSlot>=0&&list[newIdx]&&!TEAM_SEL.includes(newIdx)){
      TEAM_SEL[freeSlot]=newIdx;
      SUG_REPLACE_SLOT=null;
      const tInp=$("t"+freeSlot);
      if(tInp)tInp.value=list[newIdx].n;
      closeTeamDropdown(freeSlot);
      updateTeamClearButtons();
      team();
    }
    return;
  }
  const cmpTeamBtn=e.target.closest("[data-compare-team-b]");
  if(cmpTeamBtn){
    const inp=$("team-b-input");
    TEAM_B_INPUT=inp?inp.value.trim():"";
    team();
    return;
  }
  const cmpBtn=e.target.closest("[data-compare-slot]");
  if(cmpBtn){
    const slot=Number(cmpBtn.dataset.compareSlot);
    const idx=Number(cmpBtn.dataset.compareIdx);
    SUG_COMPARE={slot,idx};
    renderReplacementComparePanel(slot,idx);
    return;
  }
  const closeCmpBtn=e.target.closest("[data-close-compare]");
  if(closeCmpBtn){
    SUG_COMPARE=null;
    const panel=$("sug-compare-panel");
    if(panel){panel.hidden=true;panel.replaceChildren();}
    return;
  }
  const repBtn=e.target.closest("[data-replace-slot]");
  if(repBtn){
    const slot=Number(repBtn.dataset.replaceSlot);
    const newIdx=Number(repBtn.dataset.replaceIdx);
    const tlEl=$("tleague"),lg=tlEl?tlEl.value:"super",list=DATA[lg]||[];
    if(list[newIdx]){
      TEAM_SEL[slot]=newIdx;
      SUG_REPLACE_SLOT=slot;
      SUG_COMPARE=null;
      const tInp=$("t"+slot);
      if(tInp)tInp.value=list[newIdx].n;
      closeTeamDropdown(slot);
      updateTeamClearButtons();
      team();
    }
    return;
  }
  const loadBtn=e.target.closest("[data-load-meta]");
  if(loadBtn){
    const indices=loadBtn.dataset.loadMeta.split(",").map(Number);
    const tlEl=$("tleague"),lg=tlEl?tlEl.value:"super",list=DATA[lg]||[];
    if(indices.length===3&&indices.every(idx=>list[idx])){
      TEAM_SEL=indices;
      SUG_REPLACE_SLOT=null;
      [0,1,2].forEach(s=>{
        const tInp=$("t"+s);
        if(tInp)tInp.value=list[indices[s]].n;
        closeTeamDropdown(s);
      });
      updateTeamClearButtons();
      const resEl=$("res");
      if(resEl)resEl.scrollTop=0;
      team();
      const eqView=$("view-equipo");
      if(eqView){
        requestAnimationFrame(()=>{
          const topY=eqView.getBoundingClientRect().top+window.scrollY-12;
          window.scrollTo({top:Math.max(0,topY),behavior:"smooth"});
        });
      }
    }
  }
});
bindEl("res","onchange",e=>{
  const t=e.target;
  if(!t)return;
  const mvSel=t.closest?t.closest("[data-team-move]"):null;
  if(mvSel){
    const slot=Number(mvSel.dataset.teamMove),kind=mvSel.dataset.moveKind;
    if(Number.isInteger(slot)&&slot>=0&&slot<3&&kind){
      if(!TEAM_MOVE_OVERRIDES[slot])TEAM_MOVE_OVERRIDES[slot]={};
      TEAM_MOVE_OVERRIDES[slot][kind]=mvSel.value;
      team();
    }
    return;
  }
  if(t.id==="sug-target"){
    SUG_REPLACE_SLOT=Number(t.value);
    team();
  }else if(t.id==="sug-strat"){
    SUG_STRATEGY=t.value==="abb"?"abb":"abc";
    team();
  }else if(t.id==="sug-no-xl"){
    SUG_NO_XL=Boolean(t.checked);
    team();
  }else if(t.id==="sug-no-shadow"){
    SUG_NO_SHADOW=Boolean(t.checked);
    team();
  }
});
[0,1,2].forEach(slot=>{
  const inp=$("t"+slot),box=$("tl"+slot);
  if(!inp||!box)return;
  inp.onfocus=()=>renderTeamDropdown(slot,true);
  inp.onclick=()=>{if(box.hidden)renderTeamDropdown(slot,true)};
  inp.oninput=()=>{
    TEAM_SEL[slot]=null;
    SUG_REPLACE_SLOT=null;
    updateTeamClearButtons();
    team();
    renderTeamDropdown(slot,false);
  };
  inp.onkeydown=e=>{
    const st=TEAM_AC[slot];
    if(e.key==="ArrowDown"){
      e.preventDefault();
      if(box.hidden)renderTeamDropdown(slot,TEAM_SEL[slot]!=null);
      highlightTeamAc(slot,st.idx+1);
    }else if(e.key==="ArrowUp"){
      e.preventDefault();
      if(box.hidden)renderTeamDropdown(slot,TEAM_SEL[slot]!=null);
      highlightTeamAc(slot,st.idx-1);
    }else if(e.key==="Enter"){
      if(!box.hidden){
        e.preventDefault();
        const chosen=st.list[st.idx>=0?st.idx:0];
        if(chosen)selectTeamPokemon(slot,chosen);
      }
    }else if(e.key==="Escape"){
      closeTeamDropdown(slot);
    }
  };
  box.onmousedown=e=>{
    const item=e.target.closest(".ac-item");
    if(item){
      e.preventDefault();
      const chosen=TEAM_AC[slot].list[Number(item.dataset.pos)];
      if(chosen)selectTeamPokemon(slot,chosen);
    }
  };
});
document.querySelectorAll(".ac-clear[data-clear]").forEach(btn=>{
  btn.onclick=e=>{
    e.preventDefault();
    e.stopPropagation();
    clearTeamSlot(Number(btn.dataset.clear),true);
  };
});
bindEl("dq","onfocus",()=>{
  ensureDex().catch(()=>{});
  const dqEl=$("dq");
  if(dqEl&&dqEl.value.trim())renderDropdown(dqEl.value);
});
bindEl("dq","oninput",()=>{
  ensureDex().catch(()=>{});
  const dqEl=$("dq");
  if(!dqEl)return;
  const val=dqEl.value;
  if(SEL_ID){
    const cur=DEX.find(x=>x[0]===SEL_ID);
    if(!cur||norm(cur[1])!==norm(val.trim())){
      SEL_ID=null;
    }
  }
  renderDropdown(val);
  ivcalc();
});
bindEl("dq","onkeydown",e=>{
  const dresEl=$("dres"),dqEl=$("dq");
  if(!dresEl||!dqEl)return;
  if(e.key==="ArrowDown"){
    e.preventDefault();
    if(dresEl.hidden&&dqEl.value.trim())renderDropdown(dqEl.value);
    highlightAc(AC_IDX+1);
  }else if(e.key==="ArrowUp"){
    e.preventDefault();
    if(dresEl.hidden&&dqEl.value.trim())renderDropdown(dqEl.value);
    highlightAc(AC_IDX-1);
  }else if(e.key==="Enter"){
    if(!dresEl.hidden&&AC_LIST.length){
      e.preventDefault();
      selectPokemon(AC_LIST[AC_IDX>=0?AC_IDX:0]);
    }else if(!SEL_ID&&dqEl.value.trim()){
      e.preventDefault();
      const matches=pick(dqEl.value);
      if(matches.length){
        AC_LIST=matches;
        selectPokemon(matches[0]);
      }else{
        ivcalc();
      }
    }
  }else if(e.key==="Escape"){
    closeDropdown();
  }
});
bindEl("dres","onmousedown",e=>{
  const item=e.target.closest(".ac-item");
  if(item){
    e.preventDefault();
    selectPokemon(AC_LIST[Number(item.dataset.idx)]);
  }
});
document.addEventListener("click",e=>{
  const threatTypeBtn=e.target.closest("[data-open-threat-type]");
  if(threatTypeBtn){
    const atkType=threatTypeBtn.dataset.openThreatType;
    if(atkType&&TY.includes(atkType)){
      TYPES_MODE="atk";
      $("ty1").value=atkType;
      syncType2Options();
      $("ty2").value="";
      const curLg=$("tleague").value;
      if(curLg&&LEAGUES[curLg])TYPES_LEAGUE=curLg;
      location.hash="#tipos";
    }
    return;
  }
  const toggleTypesModeBtn=e.target.closest("[data-toggle-types-mode]");
  if(toggleTypesModeBtn){
    TYPES_MODE=TYPES_MODE==="atk"?"def":"atk";
    renderTypes();
    return;
  }
  const faqLink=e.target.closest("[data-open-faq]");
  if(faqLink){
    e.preventDefault();
    const faqEl=$("faq-equipo");
    if(faqEl){
      faqEl.open=true;
      faqEl.scrollIntoView({behavior:"smooth",block:"nearest"});
    }
    return;
  }
  const retryLg=e.target.closest("[data-retry-league]");
  if(retryLg){
    retryLeague(retryLg.dataset.retryLeague);
    return;
  }
  if(e.target.closest("[data-retry-dex]")){
    retryDex();
    return;
  }
  if(e.target.closest("[data-retry-events]")){
    loadInitialEventsAndMeta();
    return;
  }
  const navLink=e.target.closest("a[href]");
  if(navLink&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&navLink.target!=="_blank"){
    const rawHref=navLink.getAttribute("href")||"";
    const hashPos=rawHref.indexOf("#");
    if(hashPos>=0&&(rawHref.startsWith("#")||rawHref.startsWith("../#")||rawHref.startsWith("/#"))){
      const frag=rawHref.slice(hashPos+1);
      const fragLow=frag.toLowerCase();
      const canPush=(location.protocol==="http:"||location.protocol==="https:")&&typeof history!=="undefined"&&typeof history.pushState==="function";
      if(canPush){
        const canonicalPath=getCanonicalPathnameForView(fragLow);
        if(canonicalPath){
          e.preventDefault();
          if(location.pathname!==canonicalPath||location.hash){
            history.pushState({view:fragLow},"",canonicalPath);
          }
          route();
          return;
        }
        if(fragLow==="ranking"||fragLow.startsWith("ranking-")||fragLow==="copas"){
          e.preventDefault();
          const targetUrl="/#"+frag;
          if(location.pathname!=="/"||location.hash!=="#"+frag){
            history.pushState(null,"",targetUrl);
          }
          route();
          return;
        }
      }
    }
  }
  const acWrap=$("dq")?$("dq").closest(".ac-wrap"):null;
  if(acWrap&&!acWrap.contains(e.target))closeDropdown();
  const rkWrap=$("q")?$("q").closest(".ac-wrap"):null;
  if(rkWrap&&!rkWrap.contains(e.target))closeRankingDropdown();
  if(!e.target.closest(".team-slot"))closeAllTeamDropdowns(-1);
});
["a","dd","p"].forEach(i=>bindEl(i,"oninput",ivcalc));
bindEl("miniv","onchange",ivcalc);
bindEl("xl","onchange",ivcalc);
bindEl("bb","onchange",ivcalc);
bindEl("ivr","onclick",e=>{
  const openModalBtn=e.target.closest("[data-open-iv-modal]");
  if(openModalBtn){
    openIvSettingsModal();
    return;
  }
  const toggleSumBtn=e.target.closest("[data-toggle-iv-summary]");
  if(toggleSumBtn){
    IV_SUMMARY_OPEN=!IV_SUMMARY_OPEN;
    ivcalc();
    return;
  }
  const qLvlBtn=e.target.closest("[data-iv-quick-lvl]");
  if(qLvlBtn){
    IV_CUR_LVL=Number(qLvlBtn.dataset.ivQuickLvl)||20;
    ivcalc();
    return;
  }
  const topBtn=e.target.closest("[data-iv-top]");
  if(topBtn){
    IV_TOP_N=Number(topBtn.dataset.ivTop)||10;
    ivcalc();
    return;
  }
  const tabBtn=e.target.closest("[data-iv-tab]");
  if(tabBtn){
    const safeLg=normalizeIvLeague(tabBtn.dataset.ivTab);
    if(safeLg){LAST_ACTIVE_IV_LG=safeLg;ivcalc();}
    return;
  }
  const sortBtn=e.target.closest("[data-iv-sort]");
  if(sortBtn){
    const col=sortBtn.dataset.ivSort;
    if(IV_SORT.col===col)IV_SORT.dir=(IV_SORT.dir==="asc"?"desc":"asc");
    else{IV_SORT.col=col;IV_SORT.dir=(col==="pct"||col==="cp"||col==="lvl")?"desc":"asc";}
    ivcalc();
    return;
  }
  const pickRow=e.target.closest("tr[data-pick-iv]");
  if(pickRow){
    const parts=String(pickRow.dataset.pickIv||"").split(",").map(n=>parseInt(n,10));
    if(parts.length===3&&parts.every(n=>Number.isInteger(n)&&n>=0&&n<=15)){
      ["a","dd","p"].forEach((id,i)=>{if($(id))$(id).value=String(parts[i])});
      ivcalc();
    }
    return;
  }
  const copyIvBtn=e.target.closest("[data-copy-iv]");
  if(copyIvBtn){
    const rawTarget=copyIvBtn.dataset.copyIv;
    const targetLg=rawTarget==="active"?LAST_ACTIVE_IV_LG:normalizeIvLeague(rawTarget);
    handleCopyLink(copyIvBtn,()=>buildIvShareUrl(targetLg));
    return;
  }
  const cardEl=e.target.closest("[data-iv-lg]");
  if(cardEl&&cardEl.dataset.ivLg){
    highlightIvLeagueCard(cardEl.dataset.ivLg,false);
  }
});
bindEl("ivr","oninput",e=>{
  const t=e.target;
  if(!t)return;
  if(t.id==="iv-cur-lvl"){
    const raw=Math.min(50,Math.max(1,Number(t.value)||20));
    const snapped=Math.round(raw*2)/2;
    t.style.setProperty("--pct",((raw-1)/49*100).toFixed(2)+"%");
    const sp=SEL_ID?DEX.find(p=>p[0]===SEL_ID):null;
    const v=["a","dd","p"].map(i=>Math.min(15,Math.max(0,Math.round(+$(i).value)||0)));
    if(sp){
      const lvEl=$("iv-cur-lvl-val"),cpEl=$("iv-cur-cp-val");
      if(lvEl)lvEl.textContent=lv(snapped);
      if(cpEl)cpEl.textContent=fmt(calcCp([sp[2],sp[3],sp[4]],v,cpm(snapped)));
    }
    if(snapped!==IV_CUR_LVL){
      IV_CUR_LVL=snapped;
      if(sp){
        const miniv=Math.min(15,Math.max(0,+$("miniv").value||0));
        const top=($("xl").checked?50:40)+($("bb").checked?1:0);
        IV_LEAGUE_DEFS.filter(d=>d.key!=="little").forEach(def=>{
          const cel=document.querySelector("[data-iv-cost="+def.key+"]");
          if(!cel)return;
          const r=league([sp[2],sp[3],sp[4]],def.cap,v,top,miniv);
          if(r&&r.me){
            const c=calcPowerUpCost(IV_CUR_LVL,r.me.l,IV_MODIFIER);
            cel.textContent=`${fmt(c.dust)} Polvos · ${c.candy} Caramelos · ${c.xl} XL`;
          }
        });
      }
    }
    return;
  }
  if(t.dataset&&t.dataset.cmpIv){
    const kind=t.dataset.cmpIv[0],idx=Number(t.dataset.cmpIv[1]);
    const val=Math.min(15,Math.max(0,Math.round(Number(t.value)||0)));
    if(kind==="a"){
      if(!IV_CMP_A)IV_CMP_A=["a","dd","p"].map(i=>Math.min(15,Math.max(0,Math.round(+$(i).value)||0)));
      IV_CMP_A[idx]=val;
    }else if(kind==="b"){
      if(!IV_CMP_B)IV_CMP_B=[0,15,15];
      IV_CMP_B[idx]=val;
    }
    ivcalc();
  }
});
const ivView=$("view-iv");if(ivView)ivView.addEventListener("click",e=>{if(e.target.closest("[data-open-iv-modal]")){openIvSettingsModal();return;}const sb=e.target.closest("[data-iv-step]");if(!sb)return;const[id,d]=sb.dataset.ivStep.split(":"),el=$(id);if(!el)return;el.value=String(Math.min(15,Math.max(0,(Math.round(+el.value)||0)+Number(d))));ivcalc();});
bindEl("ivr","onchange",e=>{const t=e.target;if(t&&t.id==="iv-cur-lvl"){const snapped=Math.min(50,Math.max(1,Math.round((Number(t.value)||20)*2)/2));IV_CUR_LVL=snapped;t.value=String(snapped);t.style.setProperty("--pct",((snapped-1)/49*100).toFixed(2)+"%");ivcalc();}});
const ivModal=$("iv-settings-modal");
if(ivModal){
  ivModal.addEventListener("click",e=>{
    if(e.target===ivModal){closeIvSettingsModal();return;}
    if(e.target.closest("#iv-settings-close,#iv-settings-x")){closeIvSettingsModal();return;}
    const minBtn=e.target.closest("[data-iv-min]");
    if(minBtn&&$("miniv")){$("miniv").value=minBtn.dataset.ivMin;ivcalc();return;}
    const xlBtn=e.target.closest("[data-iv-xl]");
    if(xlBtn&&$("xl")){$("xl").checked=(xlBtn.dataset.ivXl==="1");ivcalc();return;}
    const bbBtn=e.target.closest("[data-iv-bb]");
    if(bbBtn&&$("bb")){$("bb").checked=!$("bb").checked;ivcalc();return;}
    const modBtn=e.target.closest("[data-iv-mod]");
    if(modBtn){IV_MODIFIER=modBtn.dataset.ivMod||"normal";ivcalc();return;}
  });
}
function handleEventActivate(e){
  const icsBtn=e.target.closest("[data-ics-idx]");
  if(icsBtn){
    if(e.type==="keydown"&&e.key!=="Enter"&&e.key!==" ")return;
    e.preventDefault();
    e.stopPropagation();
    downloadEventIcs(Number(icsBtn.dataset.icsIdx));
    return;
  }
  const card=e.target.closest("[data-ev-idx]");
  if(!card)return;
  if(e.type==="keydown"&&e.key!=="Enter"&&e.key!==" ")return;
  if(e.type==="keydown")e.preventDefault();
  openEventModal(Number(card.dataset.evIdx));
}
bindEl("evs","onclick",handleEventActivate);
bindEl("evs","onkeydown",handleEventActivate);
bindEl("news","onclick",handleEventActivate);
bindEl("news","onkeydown",handleEventActivate);
bindEl("cal-hero","onclick",handleEventActivate);
bindEl("cal-hero","onkeydown",handleEventActivate);
bindEl("cal-key-hours","onclick",handleEventActivate);
bindEl("cal-key-hours","onkeydown",handleEventActivate);
const evModal=$("ev-modal");
if(evModal){
  evModal.addEventListener("click",e=>{
    const icsBtn=e.target.closest("[data-ics-idx]");
    if(icsBtn){
      downloadEventIcs(Number(icsBtn.dataset.icsIdx));
      return;
    }
    if(e.target===evModal||e.target.closest(".evm-close"))evModal.close();
  });
  evModal.addEventListener("close",()=>{
    const prev=MODAL_PREV_FOCUS;
    MODAL_PREV_FOCUS=null;
    if(prev&&prev.isConnected){
      requestAnimationFrame(()=>prev.focus());
    }
  });
}
window.addEventListener("hashchange",route);
window.addEventListener("popstate",route);

/* BUSCADOR GLOBAL BAJO DEMANDA */
const GLOBAL_STATIC_ENTRIES=[
  {label:"Liga Súper (1500 PC)",sub:"Formato principal",href:"/liga-super/"},
  {label:"Liga Ultra (2500 PC)",sub:"Formato principal",href:"/liga-ultra/"},
  {label:"Liga Master (Sin límite)",sub:"Formato principal",href:"/liga-master/"},
  {label:"Calculadora de IV PvP",sub:"Herramienta",href:"/calculadora-iv/"},
  {label:"Analizador de Equipos",sub:"Herramienta",href:"/analizador-equipos/"},
  {label:"Calculadora de Tipos",sub:"Herramienta",href:"/calculadora-tipos/"},
  {label:"Calendario de Eventos",sub:"Herramienta",href:"/calendario-eventos/"},
  {label:"Movimientos PvP",sub:"Catálogo",href:"/movimientos/"},
  {label:"Cambios de Temporada",sub:"Monitor del meta",href:"/cambios-temporada/"},
  {label:"Guía: Cómo interpretar IVs en PvP",sub:"Guía",href:"/guias/interpretar-ivs-pvp/"},
  {label:"Guía: Roles de equipo (ABC y ABB)",sub:"Guía",href:"/guias/roles-equipo-abc-abb/"},
  {label:"Guía: Gestión de escudos y catches",sub:"Guía",href:"/guias/gestion-escudos-catches/"},
  {label:"Guía: Copas temáticas sin gastar polvo",sub:"Guía",href:"/guias/copas-tematicas-sin-gastar-polvo/"},
  {label:"Guía: Manual de herramientas VivreGO",sub:"Guía",href:"/guias/manual-herramientas-vivrego/"}
];
let GLOBAL_SEARCH_LIST=[];
let GLOBAL_SEARCH_IDX=-1;
let GLOBAL_SEARCH_PROMISE=null;

function ensureGlobalSearchIndexes(){
  if(GLOBAL_SEARCH_PROMISE)return GLOBAL_SEARCH_PROMISE;
  const tasks=[];
  if(typeof DEX_STATE==="undefined"||DEX_STATE!=="ready"){
    if(typeof ensureDex==="function")tasks.push(ensureDex().catch(()=>[]));
  }
  if((typeof MOVES_META!=="object"||!MOVES_META||!Object.keys(MOVES_META).length)&&typeof fetchJson==="function"){
    tasks.push(
      fetchJson("data/moves_meta.json")
        .then(d=>{if(d&&typeof d==="object"&&!Array.isArray(d)){MOVES_META=d;if(typeof invalidateSearchCaches==="function")invalidateSearchCaches();}return d;})
        .catch(()=>({}))
    );
  }
  if(!tasks.length)return Promise.resolve();
  GLOBAL_SEARCH_PROMISE=Promise.allSettled(tasks).finally(()=>{GLOBAL_SEARCH_PROMISE=null;});
  return GLOBAL_SEARCH_PROMISE;
}

function getGlobalSearchMatches(rawQuery){
  const q=norm(String(rawQuery||"").trim());
  if(!q)return[];
  const out=[];
  GLOBAL_STATIC_ENTRIES.forEach(item=>{
    const txt=norm(item.label+" "+item.sub);
    if(txt.includes(q))out.push({label:item.label,sub:item.sub,href:item.href,score:norm(item.label).startsWith(q)?3:2});
  });
  if(typeof LEAGUES==="object"&&LEAGUES){
    Object.entries(LEAGUES).forEach(([k,info])=>{
      if(!info||!info.isCup)return;
      const lbl=info.label||k;
      if(norm(lbl+" "+k).includes(q)){
        out.push({label:lbl,sub:info.active?"Copa activa":"Copa",href:`/copa-${k}/`,score:2});
      }
    });
  }
  if(typeof DEX!=="undefined"&&Array.isArray(DEX)){
    DEX.forEach(row=>{
      if(!Array.isArray(row)||!row[0])return;
      const sid=String(row[0]);
      const nEs=String(row[1]||sid),nEn=String(row[7]||"");
      const blob=norm(`${nEs} ${nEn} ${sid}`);
      if(!blob.includes(q))return;
      const baseSid=sid.replace(/(?:_shadow|-shadow)$/,"");
      const href=row[8]===1?`/pokemon/${baseSid}/`:`/calculadora-iv/?pokemon=${encodeURIComponent(sid)}`;
      const score=(norm(nEs).startsWith(q)||norm(nEn).startsWith(q))?3:1;
      out.push({label:nEs,sub:nEn&&norm(nEn)!==norm(nEs)?`Pokémon (${nEn})`:"Pokémon",href,score});
    });
  }
  if(typeof MOVES_META==="object"&&MOVES_META){
    Object.entries(MOVES_META).forEach(([mid,mv])=>{
      if(!mv||!mv.n)return;
      const nEs=String(mv.n),nEn=String(mv.en||"");
      if(!norm(`${nEs} ${nEn} ${mid}`).includes(q))return;
      const slug=mid.toLowerCase().replace(/_/g,"-");
      const score=(norm(nEs).startsWith(q)||norm(nEn).startsWith(q))?3:1;
      out.push({label:nEs,sub:nEn?`Movimiento (${nEn})`:"Movimiento",href:`/movimientos/${slug}/`,score});
    });
  }
  return out.sort((a,b)=>b.score-a.score||a.label.localeCompare(b.label,"es")).slice(0,15);
}

function closeGlobalSearch(){
  const inp=$("global-search"),box=$("global-search-list");
  if(box)box.hidden=true;
  if(inp)inp.setAttribute("aria-expanded","false");
  GLOBAL_SEARCH_IDX=-1;
}

function navigateGlobalSearch(item){
  if(!item||!item.href)return;
  closeGlobalSearch();
  const target=typeof resolveSiteHref==="function"?resolveSiteHref(item.href):item.href;
  if(typeof window!=="undefined"&&window.location&&typeof window.location.assign==="function"){
    window.location.assign(target);
  }
}

function renderGlobalSearch(rawQuery){
  const inp=$("global-search"),box=$("global-search-list");
  if(!inp||!box)return;
  const q=String(rawQuery||"").trim();
  if(!q){
    GLOBAL_SEARCH_LIST=[];
    closeGlobalSearch();
    return;
  }
  const hits=getGlobalSearchMatches(q);
  GLOBAL_SEARCH_LIST=hits;
  GLOBAL_SEARCH_IDX=-1;
  if(!hits.length){
    box.innerHTML='<div class="mu" style="padding:8px 12px">Sin resultados</div>';
  }else{
    box.innerHTML=hits.map((it,idx)=>`<button type="button" class="ac-item" role="option" data-gs-idx="${idx}" aria-selected="false"><span>${esc(it.label)}</span><small>${esc(it.sub)}</small></button>`).join("");
  }
  box.hidden=false;
  inp.setAttribute("aria-expanded","true");
}

function initGlobalSearch(){
  const inp=$("global-search"),box=$("global-search-list");
  if(!inp||!box)return;
  const triggerLoad=()=>{
    ensureGlobalSearchIndexes().then(()=>{
      if(inp.value.trim()&&!box.hidden)renderGlobalSearch(inp.value);
    });
  };
  inp.onfocus=()=>{
    triggerLoad();
    if(inp.value.trim())renderGlobalSearch(inp.value);
  };
  inp.oninput=()=>{
    triggerLoad();
    renderGlobalSearch(inp.value);
  };
  inp.onkeydown=e=>{
    if(e.key==="Escape"){closeGlobalSearch();return;}
    if(e.key==="ArrowDown"&&GLOBAL_SEARCH_LIST.length){
      e.preventDefault();
      GLOBAL_SEARCH_IDX=(GLOBAL_SEARCH_IDX+1)%GLOBAL_SEARCH_LIST.length;
      box.querySelectorAll(".ac-item").forEach((el,i)=>el.setAttribute("aria-selected",i===GLOBAL_SEARCH_IDX?"true":"false"));
      return;
    }
    if(e.key==="ArrowUp"&&GLOBAL_SEARCH_LIST.length){
      e.preventDefault();
      GLOBAL_SEARCH_IDX=(GLOBAL_SEARCH_IDX-1+GLOBAL_SEARCH_LIST.length)%GLOBAL_SEARCH_LIST.length;
      box.querySelectorAll(".ac-item").forEach((el,i)=>el.setAttribute("aria-selected",i===GLOBAL_SEARCH_IDX?"true":"false"));
      return;
    }
    if(e.key==="Enter"&&GLOBAL_SEARCH_LIST.length){
      e.preventDefault();
      const chosen=GLOBAL_SEARCH_LIST[GLOBAL_SEARCH_IDX>=0?GLOBAL_SEARCH_IDX:0];
      navigateGlobalSearch(chosen);
    }
  };
  box.onclick=e=>{
    const btn=e.target.closest("[data-gs-idx]");
    if(!btn)return;
    const item=GLOBAL_SEARCH_LIST[Number(btn.dataset.gsIdx)];
    navigateGlobalSearch(item);
  };
  if(typeof document.addEventListener==="function"){
    document.addEventListener("click",e=>{
      const wrap=typeof inp.closest==="function"?inp.closest(".gsearch-wrap"):null;
      if(wrap&&!wrap.contains(e.target))closeGlobalSearch();
    });
  }
}

initGlobalSearch();
renderPvpokeMetaBannerAndFooter();
loadInitialEventsAndMeta();
route();
setInterval(tickEventsLoop,1000);



/* __VIVREGO_GLOSARIO_PVP__ */
(function(){
  if(typeof document==="undefined"||typeof document.createElement!=="function"||typeof document.addEventListener!=="function")return;
  const TERMS=[{"id": "lead", "termino": "Lead", "alias_es": "Inicio", "categoria": "roles", "resumen": "Pokémon que abre el combate en el primer turno.", "explicacion": "Define si empiezas con ventaja, empate o desventaja de alineación. Un buen Lead presiona escudos rápido, obliga a cambiar al rival o tiene salidas claras ante sus peores cruces.", "ejemplo": "Si tu Lead pierde claramente el primer duelo, cambia pronto al Safe Swap antes de regalar energía al rival.", "herramienta_href": "#equipo", "herramienta_label": "Analizar roles en Equipo"}, {"id": "safe-swap", "termino": "Safe Swap", "alias_es": "Cambio seguro", "categoria": "roles", "resumen": "Pokémon pensado para responder cuando pierdes el Lead.", "explicacion": "Debe tener pocas derrotas aplastantes y buena capacidad para forzar escudos o recuperar la ventaja de cambio aunque entre ante una respuesta rival.", "ejemplo": "En estructuras ABB, el Safe Swap sirve para atraer al counter principal del rival y dejar libre al tercer Pokémon.", "herramienta_href": "#equipo", "herramienta_label": "Probar cambio seguro"}, {"id": "closer", "termino": "Closer", "alias_es": "Cerrador", "categoria": "roles", "resumen": "Pokémon que remata la partida cuando ya casi no quedan escudos.", "explicacion": "Suele destacar por ataques cargados de alto daño o gran aguante. Funciona mejor con ventaja de escudos o con el rival ya desgastado.", "ejemplo": "Guarda tus escudos durante el mid-game si tu Closer necesita sobrevivir a un ataque cargado para cerrar.", "herramienta_href": "#equipo", "herramienta_label": "Analizar estructura en Equipo"}, {"id": "core", "termino": "Core", "alias_es": "Núcleo", "categoria": "roles", "resumen": "Pareja de Pokémon que cubre mutuamente sus debilidades.", "explicacion": "Es la base de la mayoría de equipos competitivos: lo que derrota al primero suele ser contenido por el segundo, facilitando recuperar el control del duelo.", "ejemplo": "Un Core típico combina un Pokémon débil a Planta con otro que resista Planta y presione a esos rivales.", "herramienta_href": "#equipo", "herramienta_label": "Revisar cobertura del equipo"}, {"id": "core-breaker", "termino": "Core Breaker", "alias_es": "Rompenúcleos", "categoria": "roles", "resumen": "Pokémon capaz de derrotar a los dos pilares de un Core rival.", "explicacion": "Es una amenaza crítica porque elimina tu plan defensivo principal y suele obligarte a gastar ambos escudos o improvisar una alineación distinta.", "ejemplo": "Al revisar tus amenazas en el Analizador, identifica qué especies vencen a dos o tres miembros de tu equipo.", "herramienta_href": "#equipo", "herramienta_label": "Detectar amenazas del equipo"}, {"id": "abb", "termino": "ABB", "alias_es": "Estructura de doble debilidad", "categoria": "roles", "resumen": "Equipo donde el segundo y tercer Pokémon comparten tipo o debilidades.", "explicacion": "La idea es usar al primer Pokémon (B) como cebo para sacar al counter rival; el Lead (A) lo elimina y así el segundo B queda libre para cerrar la partida.", "ejemplo": "Si pierdes el Lead con A, cambia al primer B de inmediato para forzar la salida del counter antes de que sea tarde.", "herramienta_href": "#equipo", "herramienta_label": "Evaluar estructura ABB"}, {"id": "abc", "termino": "ABC", "alias_es": "Equipo equilibrado", "categoria": "roles", "resumen": "Tres Pokémon con coberturas distintas que buscan no repetir debilidades.", "explicacion": "Depende más de ganar la alineación desde el inicio que de sacrificar un cebo. Ofrece respuestas variadas, aunque es más frágil si pierdes el control del cambio.", "ejemplo": "Úsalo cuando quieras tener una respuesta directa contra la mayoría del meta sin forzar un sacrificio en el mid-game.", "herramienta_href": "#equipo", "herramienta_label": "Evaluar estructura ABC"}, {"id": "alignment", "termino": "Alignment", "alias_es": "Alineación", "categoria": "combate", "resumen": "Emparejamiento favorable entre tus Pokémon y los del rival.", "explicacion": "Controlar quién entra contra quién suele decidir partidas enteras. A veces conviene perder el primer duelo para asegurar una alineación dominante después.", "ejemplo": "No siempre es mejor ganar el cambio si eso permite que el rival farmee energía gratis con un counter directo.", "herramienta_href": "#equipo", "herramienta_label": "Ver cruces en Equipo"}, {"id": "switch-advantage", "termino": "Switch Advantage", "alias_es": "Ventaja de cambio", "categoria": "combate", "resumen": "Derecho a responder al último cambio del rival para elegir el cruce final.", "explicacion": "Quien mantiene el reloj de cambio a su favor decide cómo se alinean los últimos Pokémon, lo que en muchos cierres pesa más que tener un escudo extra.", "ejemplo": "Invertir un escudo en el Safe Swap solo vale la pena si asegurar la alineación te garantiza ganar el cierre.", "herramienta_href": "#equipo", "herramienta_label": "Analizar respuestas de cambio"}, {"id": "shield-advantage", "termino": "Shield Advantage", "alias_es": "Ventaja de escudos", "categoria": "combate", "resumen": "Tener más escudos disponibles que el rival en el mid-game o cierre.", "explicacion": "Un escudo extra permite absorber un ataque cargado letal, sobrevivir con energía guardada o forzar al oponente a jugar a la defensiva.", "ejemplo": "A veces conviene dejar caer el Lead sin escudar si con dos escudos tu Closer barre al resto del equipo rival.", "herramienta_href": "#comparador", "herramienta_label": "Simular escudos en Comparador"}, {"id": "catch", "termino": "Catch", "alias_es": "Intercepción / Captura de cargado", "categoria": "combate", "resumen": "Cambiar justo en el turno en que el rival lanza un cargado para absorberlo con otro Pokémon.", "explicacion": "Requiere contar los ataques básicos del rival y anticipar cuándo va a disparar. Si sale bien, desperdicias la energía del rival y ahorras un escudo.", "ejemplo": "Cambiar a un Pokémon que resiste el tipo del cargado justo al completar el conteo puede voltear una partida perdida.", "herramienta_href": "#equipo", "herramienta_label": "Practicar conteo en Equipo"}, {"id": "matchup", "termino": "Matchup", "alias_es": "Cruce / Enfrentamiento", "categoria": "combate", "resumen": "Resultado esperado en un duelo directo 1v1 entre dos Pokémon.", "explicacion": "Varía según la cantidad de escudos, la energía inicial, los IVs y los ataques seleccionados. Un mal matchup con ventaja de energía puede invertirse.", "ejemplo": "Revisa el cruce en escenarios 0-0, 1-1 y 2-2 antes de decidir si te quedas o cambias.", "herramienta_href": "#comparador", "herramienta_label": "Comparar 1v1 en Comparador"}, {"id": "win-condition", "termino": "Win Condition", "alias_es": "Condición de victoria", "categoria": "combate", "resumen": "Plan concreto que necesitas cumplir para ganar la partida.", "explicacion": "Identificar pronto qué Pokémon o escudo define el cierre te ayuda a decidir si debes sacrificar al Lead, farmear energía o forzar un escudo rival.", "ejemplo": "Si tu win condition es llegar con energía guardada al cierre, prioriza no malgastar escudos en duelos secundarios.", "herramienta_href": "#equipo", "herramienta_label": "Revisar plan en Equipo"}, {"id": "hard-counter", "termino": "Hard Counter", "alias_es": "Counter duro", "categoria": "combate", "resumen": "Pokémon que domina a otro por tipos y daño casi sin depender de escudos.", "explicacion": "Suele resistir sus ataques y responder con daño súper eficaz, ganando incluso en desventaja de energía o escudos.", "ejemplo": "Ante un Hard Counter, rara vez conviene invertir dos escudos: suele ser mejor cambiar pronto o ceder el cruce.", "herramienta_href": "#tipos", "herramienta_label": "Ver debilidades en Tipos"}, {"id": "soft-counter", "termino": "Soft Counter", "alias_es": "Counter blando", "categoria": "combate", "resumen": "Pokémon con ventaja moderada que aún puede perder si le ganan escudos o energía.", "explicacion": "A diferencia del Hard Counter, aquí sí importa el ritmo de cargados, los amagos y el conteo de turnos para asegurar la victoria.", "ejemplo": "Un Soft Counter puede caer si entra con retraso o si recibe un ataque cargado de cobertura sin escudo.", "herramienta_href": "#comparador", "herramienta_label": "Comprobar margen en Comparador"}, {"id": "resistance", "termino": "Resistance", "alias_es": "Resistencia", "categoria": "combate", "resumen": "Reducción de daño recibido por afinidad de tipos (×0.625 o ×0.390625).", "explicacion": "En Pokémon GO la resistencia simple multiplica el daño por 0.625 y la doble por 0.390625 (incluida la inmunidad clásica). Acumular resistencias clave define qué tan seguro es un cambio.", "ejemplo": "Verifica si tu equipo resiste los ataques básicos más comunes de la copa antes de cerrar los tres slots.", "herramienta_href": "#tipos", "herramienta_label": "Abrir Calculadora de Tipos"}, {"id": "energy-advantage", "termino": "Energy Advantage", "alias_es": "Ventaja de energía", "categoria": "energia", "resumen": "Tener más energía acumulada que el rival al entrar o salir de un cruce.", "explicacion": "Permite lanzar un ataque cargado antes que el oponente, forzar escudos o rematar sin recibir daño adicional. Incluso uno o dos básicos de ventaja pueden voltear un duelo.", "ejemplo": "Si un rival entra con poca vida, debilitarlo solo con ataques rápidos te permite salir cargado para el siguiente Pokémon.", "herramienta_href": "#equipo", "herramienta_label": "Ir al simulador de energía"}, {"id": "energy-management", "termino": "Energy Management", "alias_es": "Gestión de energía", "categoria": "energia", "resumen": "Administrar cuándo cargar, guardar o gastar energía durante todo el combate.", "explicacion": "Incluye no desperdiciar energía por encima del tope de 100, evitar lanzar cargados innecesarios y optimizar la alineación de turnos según la duración de tu ataque rápido.", "ejemplo": "Si te enfrentas a un rival con básico lento, colar básicos antes de lanzar tu cargado evita regalarle turnos gratis.", "herramienta_href": "#equipo", "herramienta_label": "Simular turnos y energía"}, {"id": "farming", "termino": "Farming", "alias_es": "Farmeo de energía", "categoria": "energia", "resumen": "Debilitar al rival solo con ataques básicos para acumular energía.", "explicacion": "Se usa cuando el rival tiene poca vida o hace daño muy reducido. Así conviertes una ventaja segura en un ataque cargado listo para el próximo Pokémon.", "ejemplo": "No lances un cargado sobre un rival al que le quedan dos básicos si puedes sobrevivir y farmearlo.", "herramienta_href": "#equipo", "herramienta_label": "Ver generación en Simulador"}, {"id": "overfarm", "termino": "Overfarm", "alias_es": "Sobrecarga intencional", "categoria": "energia", "resumen": "Seguir usando ataques básicos después de tener listo un ataque cargado.", "explicacion": "Sirve para llegar al siguiente cargado con energía guardada, simular un movimiento más caro o esperar el momento óptimo para disparar sin perder el control del duelo.", "ejemplo": "A diferencia del Farming simple, en el Overfarm sí tienes energía para rematar ya, pero decides seguir cargando antes de lanzar.", "herramienta_href": "#equipo", "herramienta_label": "Contar energía en Simulador"}, {"id": "bait", "termino": "Bait", "alias_es": "Amago / Engaño de escudo", "categoria": "energia", "resumen": "Lanzar un ataque cargado barato para gastar un escudo rival.", "explicacion": "Consiste en cargar energía suficiente para simular un ataque fuerte y disparar el barato primero. Si el rival escuda, ganas ventaja para rematar después con el movimiento caro.", "ejemplo": "Cargar hasta el coste del ataque más fuerte antes de lanzar el barato aumenta la probabilidad de que el rival use escudo.", "herramienta_href": "#equipo", "herramienta_label": "Ir al simulador de energía"}, {"id": "move-counting", "termino": "Move Counting", "alias_es": "Conteo de ataques", "categoria": "energia", "resumen": "Llevar la cuenta de los básicos del rival para saber qué cargados tiene listos.", "explicacion": "Te permite anticipar si un cargado es un amago o un golpe fuerte, cuándo te conviene escudar y en qué turno intentar un Catch.", "ejemplo": "Compara cuántos básicos necesita cada cargado del rival antes de jugar la copa.", "herramienta_href": "#comparador", "herramienta_label": "Ver conteos en Comparador"}, {"id": "cmp", "termino": "CMP", "alias_es": "Prioridad de Ataque Cargado", "categoria": "energia", "resumen": "Desempate cuando ambos Pokémon lanzan un cargado en el mismo turno.", "explicacion": "El juego decide quién ataca primero comparando el estadístico real de Ataque (no solo los IVs). A mayor Ataque real, mayor prioridad en el empate.", "ejemplo": "En espejos (misma especie), un IV con más Ataque puede ganar el CMP aunque tenga peor rango general de stat product.", "herramienta_href": "#iv", "herramienta_label": "Comparar Ataque en IV"}, {"id": "fast-move-denial", "termino": "Fast Move Denial", "alias_es": "Denegación de ataque rápido", "categoria": "energia", "resumen": "Término histórico para evitar que el rival cuele un básico al lanzar tu cargado.", "explicacion": "El comportamiento de los turnos al lanzar un ataque cargado ha cambiado varias veces por ajustes de Niantic. No conviene depender de ello como una mecánica garantizada; prioriza el conteo y la alineación de turnos.", "ejemplo": "Úsalo solo como referencia histórica al leer guías antiguas, no como base de tu estrategia actual.", "herramienta_href": "#equipo", "herramienta_label": "Ver turnos en Simulador"}, {"id": "bulk", "termino": "Bulk", "alias_es": "Aguante", "categoria": "estadisticas", "resumen": "Capacidad total de resistencia de un Pokémon (Defensa × PS).", "explicacion": "Un Pokémon con buen Bulk suele tener duelos más consistentes, menos derrotas aplastantes y mejor capacidad para absorber cargados sin gastar escudos.", "ejemplo": "En ligas con límite de PC (Súper y Ultra), los IVs con poco Ataque y alta Defensa/PS maximizan el aguante.", "herramienta_href": "#iv", "herramienta_label": "Maximizar aguante en IV"}, {"id": "breakpoint", "termino": "Breakpoint", "alias_es": "Punto de corte ofensivo", "categoria": "estadisticas", "resumen": "Umbral de Ataque en el que tu ataque rápido hace +1 punto de daño.", "explicacion": "Como el daño en Pokémon GO se redondea a enteros, subir ligeramente tu Ataque real puede incrementar el daño por cada golpe básico frente a un rival concreto.", "ejemplo": "En duelos largos con ataques rápidos de 1 o 2 turnos, ganar +1 de daño por golpe cambia por completo el resultado.", "herramienta_href": "#iv", "herramienta_label": "Revisar stats en IV"}, {"id": "bulkpoint", "termino": "Bulkpoint", "alias_es": "Punto de corte defensivo", "categoria": "estadisticas", "resumen": "Umbral de Defensa en el que recibes -1 punto de daño por golpe rápido.", "explicacion": "Es el equivalente defensivo del Breakpoint: alcanzar cierta Defensa real reduce en 1 el daño de cada ataque básico del rival y alarga la supervivencia.", "ejemplo": "Priorizar Defensa y PS en IVs de Liga Súper/Ultra busca asegurar Bulkpoints contra rivales frecuentes.", "herramienta_href": "#iv", "herramienta_label": "Revisar Defensa en IV"}];
  const CATS=[
    ["todos","Todos"],
    ["roles","Roles y estructura"],
    ["combate","Combate y ventajas"],
    ["energia","Energía y mecánicas"],
    ["estadisticas","Estadísticas"]
  ];
  let activeCat="todos";
  let query="";
  let modalEl=null;

  function escHtml(s){
    return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }

  function ensureStyles(){
    if(document.getElementById("vivrego-glosario-style"))return;
    const st=document.createElement("style");
    st.id="vivrego-glosario-style";
    st.textContent=[
      "#glosario-fab{background:transparent;border:1px solid var(--bd,rgba(148,163,184,.32));color:inherit;border-radius:8px;padding:5px 10px;font:600 13px/1.2 inherit;cursor:pointer;white-space:nowrap}",
      "#glosario-fab:hover{border-color:var(--ac,#38bdf8)}",
      "#glosario-backdrop{position:fixed;inset:0;z-index:120;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:16px}",
      "#glosario-backdrop[hidden]{display:none}",
      "#glosario-panel{width:min(760px,100%);max-height:85vh;display:flex;flex-direction:column;background:var(--bg2,#0f172a);color:var(--fg,#f8fafc);border:1px solid var(--bd,rgba(148,163,184,.28));border-radius:14px;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.45)}",
      "#glosario-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px}",
      "#glosario-head h2{margin:0;font-size:18px}",
      "#glosario-close{background:transparent;border:1px solid var(--bd,rgba(148,163,184,.35));color:inherit;border-radius:8px;width:32px;height:32px;font-size:18px;cursor:pointer}",
      "#glosario-controls{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}",
      "#glosario-q{flex:1 1 220px;padding:8px 10px;border-radius:8px;border:1px solid var(--bd,rgba(148,163,184,.35));background:var(--bg,#020617);color:inherit;font:inherit}",
      ".glo-chip{padding:6px 10px;border-radius:999px;border:1px solid var(--bd,rgba(148,163,184,.35));background:transparent;color:inherit;font:500 12px/1.2 inherit;cursor:pointer}",
      ".glo-chip.is-active{background:var(--ac,#38bdf8);color:#020617;border-color:transparent}",
      "#glosario-list{overflow-y:auto;display:grid;gap:10px;padding-right:4px}",
      ".glo-card{border:1px solid var(--bd,rgba(148,163,184,.22));border-radius:10px;padding:12px;background:rgba(148,163,184,.05)}",
      ".glo-card-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:6px;margin-bottom:4px}",
      ".glo-card p{margin:4px 0;font-size:13px;line-height:1.45}",
      ".glo-link{display:inline-block;margin-top:6px;font-size:12px;font-weight:600;color:var(--ac,#38bdf8);text-decoration:none}"
    ].join("");
    document.head.appendChild(st);
  }

  function renderList(){
    if(!modalEl)return;
    const list=modalEl.querySelector("#glosario-list");
    const q=query.trim().toLowerCase();
    const filtered=TERMS.filter(t=>{
      if(activeCat!=="todos"&&t.categoria!==activeCat)return false;
      if(!q)return true;
      const blob=(t.termino+" "+t.alias_es+" "+t.resumen+" "+t.explicacion+" "+t.ejemplo).toLowerCase();
      return blob.indexOf(q)!==-1;
    });
    if(!filtered.length){
      list.innerHTML='<p style="opacity:.75;font-size:13px;margin:8px 0">No hay términos que coincidan con tu búsqueda.</p>';
      return;
    }
    list.innerHTML=filtered.map(t=>
      '<article class="glo-card">'+
        '<div class="glo-card-top"><strong>'+escHtml(t.termino)+'</strong><span style="font-size:12px;opacity:.75">'+escHtml(t.alias_es)+'</span></div>'+
        '<p><strong>Resumen:</strong> '+escHtml(t.resumen)+'</p>'+
        '<p>'+escHtml(t.explicacion)+'</p>'+
        '<p style="opacity:.9"><strong>Ejemplo:</strong> '+escHtml(t.ejemplo)+'</p>'+
        '<a class="glo-link" href="'+escHtml(t.herramienta_href)+'" data-glo-nav="1">'+escHtml(t.herramienta_label)+' →</a>'+
      '</article>'
    ).join("");
  }

  function ensureModal(){
    if(modalEl)return modalEl;
    ensureStyles();
    const bd=document.createElement("div");
    bd.id="glosario-backdrop";
    bd.hidden=true;
    bd.innerHTML=
      '<div id="glosario-panel" role="dialog" aria-modal="true" aria-labelledby="glosario-title">'+
        '<div id="glosario-head"><h2 id="glosario-title">Glosario PvP</h2><button type="button" id="glosario-close" aria-label="Cerrar glosario">×</button></div>'+
        '<div id="glosario-controls">'+
          '<input id="glosario-q" type="search" placeholder="Buscar término (ej. CMP, bait, lead)..." aria-label="Buscar en glosario PvP">'+
          CATS.map(([id,lbl])=>'<button type="button" class="glo-chip'+(id==="todos"?" is-active":"")+'" data-glo-cat="'+id+'">'+lbl+'</button>').join("")+
        '</div>'+
        '<div id="glosario-list"></div>'+
      '</div>';
    document.body.appendChild(bd);
    modalEl=bd;

    bd.addEventListener("click",e=>{
      if(e.target===bd||e.target.id==="glosario-close"){closeGlossary(true);return;}
      const catBtn=e.target.closest&&e.target.closest("[data-glo-cat]");
      if(catBtn){
        activeCat=catBtn.getAttribute("data-glo-cat")||"todos";
        bd.querySelectorAll("[data-glo-cat]").forEach(b=>b.classList.toggle("is-active",b===catBtn));
        renderList();
        return;
      }
      const navLink=e.target.closest&&e.target.closest("[data-glo-nav]");
      if(navLink){closeGlossary(false);}
    });
    const input=bd.querySelector("#glosario-q");
    if(input)input.addEventListener("input",e=>{query=e.target.value||"";renderList();});
    document.addEventListener("keydown",e=>{
      if(!modalEl||modalEl.hidden)return;
      if(e.key==="Escape"){e.preventDefault();closeGlossary(true);return;}
      if(e.key==="Tab"){
        const panel=modalEl.querySelector("#glosario-panel");
        if(!panel)return;
        const focusables=[...panel.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
          .filter(el=>!el.hidden&&el.offsetParent!==null);
        if(!focusables.length)return;
        const first=focusables[0],last=focusables[focusables.length-1];
        if(e.shiftKey&&(document.activeElement===first||!panel.contains(document.activeElement))){
          e.preventDefault();last.focus();
        }else if(!e.shiftKey&&(document.activeElement===last||!panel.contains(document.activeElement))){
          e.preventDefault();first.focus();
        }
      }
    });
    renderList();
    return bd;
  }

  let lastGlosarioTrigger=null;
  function closeGlossary(restoreFocus){
    if(!modalEl||modalEl.hidden)return;
    modalEl.hidden=true;
    if(restoreFocus&&lastGlosarioTrigger&&typeof lastGlosarioTrigger.focus==="function"){
      lastGlosarioTrigger.focus();
    }
  }
  function openGlossary(){
    lastGlosarioTrigger=document.activeElement||document.getElementById("glosario-fab");
    const m=ensureModal();
    m.hidden=false;
    const inp=m.querySelector("#glosario-q");
    if(inp)inp.focus();
  }

  function mountFab(){
    if(!document.body||document.getElementById("glosario-fab"))return;
    ensureStyles();
    const btn=document.createElement("button");
    btn.type="button";
    btn.id="glosario-fab";
    btn.textContent="Glosario";
    btn.setAttribute("aria-label","Abrir glosario PvP interactivo");
    btn.addEventListener("click",openGlossary);
    const ref=document.querySelector('a[data-nav="ranking"]');
    const nav=ref?ref.parentElement:document.querySelector("header nav, nav");
    if(nav)nav.appendChild(btn);
    else document.body.appendChild(btn);
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mountFab);
  else mountFab();
})();

/* __VIVREGO_ABRIR_DETALLE__ */
(function(){
  const ALLOWED = new Set(["eq-invest-planner", "eq-energy-sim"]);
  function openTarget(id){
    if(!id || !ALLOWED.has(id)) return;
    setTimeout(function(){
      const el = document.getElementById(id);
      if(el && el.tagName === "DETAILS"){
        el.open = true;
        if(typeof el.scrollIntoView === "function"){
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    }, 120);
  }
  function checkUrl(){
    try {
      const p = new URLSearchParams(window.location.search).get("abrir");
      if(p) openTarget(p);
    } catch(_e) {}
  }
  if(document.readyState === "loading"){
    document.addEventListener("DOMContentLoaded", checkUrl);
  } else {
    checkUrl();
  }
  document.addEventListener("click", function(e){
    const a = e.target && e.target.closest ? e.target.closest('a[href*="abrir="]') : null;
    if(!a) return;
    try {
      const u = new URL(a.href, window.location.origin);
      const id = u.searchParams.get("abrir");
      if(id && ALLOWED.has(id)) openTarget(id);
    } catch(_e) {}
  });
})();
