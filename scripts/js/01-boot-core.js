const __BOOT__=(typeof window!=="undefined"&&window.__VIVREGO_BOOT__)||{};
const DATA_TS=__BOOT__.ts||"__TS__";
const BUILD_HASH=__BOOT__.buildHash||DATA_TS;
const CACHE_PREFIX=`vivrego:${BUILD_HASH}:`;
const DATA_BASE=__BOOT__.dataBase!==undefined?__BOOT__.dataBase:"__DATA_BASE__";
const INIT_VIEW=__BOOT__.initView||"__INIT_VIEW__";
const DATA={};
const EXTRA_LEAGUES=__BOOT__.extraLeagues||/*__LEAGUE_META__*/{};
const PVPOKE_META=__BOOT__.pvpokeMeta||/*__PVPOKE_META__*/{};
let META_TEAMS={};
let MOVES_META={};
let EVENTS=[];
let DEX=[];

/* UTILIDADES DE RENDIMIENTO (DEBOUNCE + WEAKMAP) */
function debounce(fn,wait=140){
  let timer=null;
  const debounced=(...args)=>{
    if(timer)clearTimeout(timer);
    timer=setTimeout(()=>{timer=null;fn(...args)},wait);
  };
  debounced.cancel=()=>{if(timer){clearTimeout(timer);timer=null}};
  return debounced;
}
let SEARCH_INDEX_CACHE=new WeakMap();
function invalidateSearchCaches(){
  SEARCH_INDEX_CACHE=new WeakMap();
  if(typeof RANKING_FILTER_CACHE!=="undefined"&&RANKING_FILTER_CACHE&&typeof RANKING_FILTER_CACHE.clear==="function"){
    RANKING_FILTER_CACHE.clear();
  }
}
function resolvePokemonSheetHref(speciesId){
  const baseId=String(speciesId||"").trim().toLowerCase().replace(/(?:_shadow|-shadow)$/,"");
  return baseId?`/pokemon/${encodeURIComponent(baseId)}/`:"/liga-super/";
}

function getSearchBlob(p){
  if(!p||typeof p!=="object")return"";
  const dexLen=Array.isArray(DEX)?DEX.length:0;
  const movesLen=(typeof MOVES_META==="object"&&MOVES_META)?Object.keys(MOVES_META).length:0;
  const sig=`${dexLen}:${movesLen}`;
  const entry=SEARCH_INDEX_CACHE.get(p);
  if(entry&&entry.sig===sig)return entry.val;
  const parts=[p.n||"",tn(Array.isArray(p.t)?p.t:[])];
  if(p.f&&p.f.n)parts.push(p.f.n);
  if(Array.isArray(p.m))p.m.forEach(m=>{if(m&&m.n)parts.push(m.n);});
  if(dexLen&&p.i){
    const dRow=DEX.find(x=>Array.isArray(x)&&x[0]===p.i);
    if(dRow&&typeof dRow[7]==="string"&&dRow[7])parts.push(dRow[7]);
  }
  if(movesLen){
    const mvVals=Object.values(MOVES_META);
    const addEn=mv=>{
      if(!mv||!mv.n)return;
      const found=mvVals.find(x=>x&&x.n===mv.n&&x.en);
      if(found&&found.en)parts.push(found.en);
    };
    addEn(p.f);
    if(Array.isArray(p.m))p.m.forEach(addEn);
  }
  const cached=norm(parts.join(" "));
  SEARCH_INDEX_CACHE.set(p,{sig,val:cached});
  return cached;
}

/* GESTIÓN DE TEMA CLARO / OSCURO */
const THEME_KEY="vivrego:theme";
function getEffectiveTheme(){
  const explicit=document.documentElement.dataset.theme;
  if(explicit==="dark"||explicit==="light")return explicit;
  return window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";
}
function syncThemeButton(){
  const btn=$("theme-toggle");
  if(!btn)return;
  const isDark=getEffectiveTheme()==="dark";
  btn.textContent=isDark?"☀ Claro":"☾ Oscuro";
  btn.setAttribute("aria-pressed",isDark?"true":"false");
  btn.title=isDark?"Cambiar a tema claro":"Cambiar a tema oscuro";
  const meta=$("meta-theme-color");
  if(meta)meta.content=isDark?"#0f1a2e":"#eef3ef";
}
function toggleTheme(){
  const next=getEffectiveTheme()==="dark"?"light":"dark";
  document.documentElement.dataset.theme=next;
  try{localStorage.setItem(THEME_KEY,next)}catch(_){}
  syncThemeButton();
}

/* CACHÉ EN MEMORIA, LOCALSTORAGE Y CARGA ASÍNCRONA */
const FETCH_CACHE=new Map();
const LEAGUE_PROMISES=new Map();
const LEAGUE_STATE={};
const LEAGUE_RANK_CACHE=new Map();
let DEX_STATE="idle";
let DEX_PROMISE=null;
let DEX_ERROR_DETAIL="";
function resolveDataRoot(){
  const raw=(DATA_BASE&&DATA_BASE!=="__DATA_BASE__")?String(DATA_BASE).trim():"";
  if(typeof window!=="undefined"&&window.location&&(window.location.protocol==="http:"||window.location.protocol==="https:")){
    if(!raw||raw==="./"||raw==="../")return "/";
    return raw.endsWith("/")?raw:raw+"/";
  }
  return raw;
}
let EVENTS_STATE="idle";
let EVENTS_LOAD_SEQ=0;
let CAL_FILTER="all";

function invalidateLeagueRankCache(lg){
  if(!lg){LEAGUE_RANK_CACHE.clear();return}
  LEAGUE_RANK_CACHE.delete(lg);
}

function getRankedList(lg,role){
  const raw=Array.isArray(DATA[lg])?DATA[lg]:[];
  let byRole=LEAGUE_RANK_CACHE.get(lg);
  if(!byRole){
    byRole=new Map();
    LEAGUE_RANK_CACHE.set(lg,byRole);
  }
  if(!byRole.has(role)){
    const ranked=raw
      .filter(p=>p&&p.sc&&p.sc[role]!=null&&Number.isFinite(Number(p.sc[role])))
      .slice()
      .sort((a,b)=>Number(b.sc[role])-Number(a.sc[role]))
      .map((p,idx)=>({p,rk:idx+1}));
    byRole.set(role,ranked);
  }
  return byRole.get(role);
}

function isExpectedDataShape(relUrl,data){
  if(relUrl==="data/meta_teams.json"||relUrl==="data/cambios_meta.json"||relUrl==="data/moves_meta.json"){
    return Boolean(data&&typeof data==="object"&&!Array.isArray(data));
  }
  if(!Array.isArray(data))return false;
  if(relUrl==="data/equipos_destacados.json"){
    return data.every(e=>e&&typeof e==="object"&&typeof e.liga==="string"&&Array.isArray(e.pokemon));
  }
  if(relUrl==="data/dex.json"){
    return data.every(x=>Array.isArray(x)&&x.length>=5&&typeof x[0]==="string"&&typeof x[1]==="string");
  }
  if(relUrl.startsWith("data/liga_")){
    return data.every(p=>p&&typeof p==="object"&&typeof p.i==="string"&&typeof p.n==="string"&&Array.isArray(p.t)&&p.f&&typeof p.f==="object"&&Array.isArray(p.m));
  }
  return true;
}

/* Persistencia: recursos base + 3 ligas principales siempre persistentes,
   más caché LRU con las últimas 3 copas temáticas visitadas. */
const BASE_PERSIST_REL_URLS=new Set(["data/dex.json","data/eventos.json","data/meta_teams.json","data/liga_super.json","data/liga_ultra.json","data/liga_master.json"]);
const MAX_CACHED_CUPS=3;
const CUP_LRU_KEY=`${CACHE_PREFIX}cup_lru`;
const isCupRelUrl=relUrl=>typeof relUrl==="string"&&/^data\/liga_[A-Za-z0-9_-]+\.json$/.test(relUrl)&&!BASE_PERSIST_REL_URLS.has(relUrl);
const isPersistable=relUrl=>BASE_PERSIST_REL_URLS.has(relUrl)||isCupRelUrl(relUrl);
function isQuotaError(err){
  return Boolean(err)&&(err.name==="QuotaExceededError"||err.name==="NS_ERROR_DOM_QUOTA_REACHED"||err.code===22||err.code===1014);
}
function readCupLru(){
  try{
    const raw=localStorage.getItem(CUP_LRU_KEY);
    if(!raw)return[];
    const arr=JSON.parse(raw);
    if(!Array.isArray(arr))return[];
    const seen=new Set();
    const out=[];
    arr.forEach(item=>{
      if(isCupRelUrl(item)&&!seen.has(item)){
        seen.add(item);
        out.push(item);
      }
    });
    return out;
  }catch(_){
    return[];
  }
}
function writeCupLru(list){
  try{
    localStorage.setItem(CUP_LRU_KEY,JSON.stringify(list));
  }catch(_){}
}
function touchCupLru(relUrl){
  if(!isCupRelUrl(relUrl))return;
  try{
    const currentPrefix=CACHE_PREFIX;
    const lru=readCupLru().filter(u=>u!==relUrl);
    lru.push(relUrl);
    while(lru.length>MAX_CACHED_CUPS){
      const oldest=lru.shift();
      if(oldest){
        try{localStorage.removeItem(currentPrefix+oldest)}catch(_){}
      }
    }
    writeCupLru(lru);
  }catch(_){}
}
function pruneStorage(){
  try{
    const current=CACHE_PREFIX;
    const rawLru=readCupLru();
    const validLru=[];
    rawLru.forEach(rel=>{
      if(localStorage.getItem(current+rel)!==null)validLru.push(rel);
    });
    while(validLru.length>MAX_CACHED_CUPS){
      const oldest=validLru.shift();
      if(oldest)localStorage.removeItem(current+oldest);
    }
    const allowedCups=new Set(validLru);
    const dead=[];
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);
      if(!k||!k.startsWith("vivrego:")||k===THEME_KEY||k===CUP_LRU_KEY)continue;
      const at=k.indexOf(":data/");
      if(at<0||!k.startsWith(current)){
        dead.push(k);
        continue;
      }
      const rel=k.slice(at+1);
      if(!isPersistable(rel)||(isCupRelUrl(rel)&&!allowedCups.has(rel))){
        dead.push(k);
      }
    }
    dead.forEach(k=>localStorage.removeItem(k));
    if(validLru.length){
      writeCupLru(validLru);
    }else{
      localStorage.removeItem(CUP_LRU_KEY);
    }
  }catch(_){}
}
function saveToStorage(storageKey,data,relUrl=""){
  if(!isPersistable(relUrl))return false;
  let json;
  try{json=JSON.stringify(data)}catch(_){return false}
  const isCup=isCupRelUrl(relUrl);
  if(isCup){
    try{
      const currentPrefix=CACHE_PREFIX;
      const preLru=readCupLru().filter(u=>u!==relUrl);
      while(preLru.length>=MAX_CACHED_CUPS){
        const oldest=preLru.shift();
        if(oldest)localStorage.removeItem(currentPrefix+oldest);
      }
      writeCupLru(preLru);
    }catch(_){}
  }
  try{
    localStorage.setItem(storageKey,json);
    if(isCup)touchCupLru(relUrl);
    return true;
  }catch(err){
    if(!isQuotaError(err))return false;
    try{
      const currentPrefix=CACHE_PREFIX;
      const lru=readCupLru().filter(u=>u!==relUrl);
      while(lru.length){
        const oldest=lru.shift();
        if(oldest)localStorage.removeItem(currentPrefix+oldest);
        writeCupLru(lru);
        try{
          localStorage.setItem(storageKey,json);
          if(isCup)touchCupLru(relUrl);
          return true;
        }catch(_){}
      }
      const victims=[];
      for(let i=0;i<localStorage.length;i++){
        const k=localStorage.key(i);
        if(k&&k.startsWith("vivrego:")&&k!==THEME_KEY&&k!==storageKey)victims.push(k);
      }
      victims.forEach(k=>localStorage.removeItem(k));
      localStorage.setItem(storageKey,json);
      if(isCup)touchCupLru(relUrl);
      return true;
    }catch(_){
      try{localStorage.removeItem(storageKey)}catch(__){}
      return false;
    }
  }
}
pruneStorage();

function fetchJson(relUrl,opts={}){
  const forceReload=Boolean(opts&&opts.forceReload);
  const dexVer=relUrl==="data/dex.json"&&typeof __BOOT__.dexVer==="string"&&__BOOT__.dexVer?__BOOT__.dexVer:"";
  const qs=relUrl==="data/dex.json"
    ?(forceReload?`?v=${encodeURIComponent(dexVer||"r")}&cb=${Date.now()}`:(dexVer?`?v=${encodeURIComponent(dexVer)}`:""))
    :"";
  const url=resolveDataRoot()+relUrl+qs;
  const storageKey=`${CACHE_PREFIX}${relUrl}`;
  if(forceReload){
    FETCH_CACHE.delete(url);
    try{localStorage.removeItem(storageKey)}catch(_){}
  }else if(FETCH_CACHE.has(url)){
    return FETCH_CACHE.get(url);
  }else{
    try{
      const cached=isPersistable(relUrl)?localStorage.getItem(storageKey):null;
      if(cached!==null){
        const parsed=JSON.parse(cached);
        if(isExpectedDataShape(relUrl,parsed)){
          if(isCupRelUrl(relUrl))touchCupLru(relUrl);
          const hit=Promise.resolve(parsed);
          FETCH_CACHE.set(url,hit);
          return hit;
        }
        localStorage.removeItem(storageKey);
      }
    }catch(_){
      try{localStorage.removeItem(storageKey)}catch(__){}
    }
  }
  const fetchOpts=forceReload
    ?{cache:"no-store"}
    :(relUrl==="data/dex.json"&&!dexVer?{cache:"no-cache"}:undefined);
  const req=(fetchOpts?fetch(url,fetchOpts):fetch(url))
    .then(r=>{
      if(!r.ok)throw new Error(`HTTP ${r.status} (${url})`);
      return r.json();
    })
    .then(data=>{
      if(!isExpectedDataShape(relUrl,data)){
        throw new Error(`Formato JSON inesperado (${url})`);
      }
      saveToStorage(storageKey,data,relUrl);
      return data;
    })
    .catch(err=>{
      FETCH_CACHE.delete(url);
      const msg=err&&err.message?String(err.message):String(err||"Error de red");
      if(msg.includes(url))throw err instanceof Error?err:new Error(msg);
      throw new Error(`${msg} (${url})`);
    });
  FETCH_CACHE.set(url,req);
  return req;
}

function ensureLeague(lg){
  if(!lg)return Promise.resolve([]);
  if(!isSafeLeagueKey(lg))return Promise.reject(new Error("Clave de liga no válida"));
  if(LEAGUE_STATE[lg]==="ready"&&Array.isArray(DATA[lg])){
    return Promise.resolve(DATA[lg]);
  }
  if(LEAGUE_PROMISES.has(lg))return LEAGUE_PROMISES.get(lg);
  const relUrl=(LEAGUES[lg]&&LEAGUES[lg].file)||`data/liga_${lg}.json`;
  LEAGUE_STATE[lg]="loading";
  const p=fetchJson(relUrl)
    .then(list=>{
      invalidateLeagueRankCache(lg);
      DATA[lg]=Array.isArray(list)?list:[];
      LEAGUE_STATE[lg]="ready";
      return DATA[lg];
    })
    .catch(err=>{
      LEAGUE_STATE[lg]="error";
      LEAGUE_PROMISES.delete(lg);
      throw err;
    });
  LEAGUE_PROMISES.set(lg,p);
  return p;
}

function retryLeague(lg){
  if(!lg)return;
  LEAGUE_PROMISES.delete(lg);
  invalidateLeagueRankCache(lg);
  LEAGUE_STATE[lg]="loading";
  if(!$("view-ranking").hidden&&ACTIVE_RANKING_LEAGUE===lg)grid(true);
  if(!$("view-equipo").hidden&&$("tleague").value===lg)team();
  if(!$("view-tipos").hidden&&TYPES_LEAGUE===lg)renderTypes();
  ensureLeague(lg)
    .then(()=>{
      if(!$("view-ranking").hidden&&ACTIVE_RANKING_LEAGUE===lg){syncRoleOptions();grid(true)}
      if(!$("view-equipo").hidden&&$("tleague").value===lg)team();
      if(!$("view-tipos").hidden&&TYPES_LEAGUE===lg)renderTypes();
    })
    .catch(()=>{
      if(!$("view-ranking").hidden&&ACTIVE_RANKING_LEAGUE===lg)grid(true);
      if(!$("view-equipo").hidden&&$("tleague").value===lg)team();
      if(!$("view-tipos").hidden&&TYPES_LEAGUE===lg)renderTypes();
    });
}

function refreshDexDependentViews(){
  if($("dq")&&$("dq").value.trim()&&!SEL_ID&&typeof renderDropdown==="function"&&$("dres")&&!$("dres").hidden){
    renderDropdown($("dq").value);
  }
  if($("view-iv")&&(!$("view-iv").hidden||($("dq")&&$("dq").value.trim()))&&typeof ivcalc==="function"){
    ivcalc();
  }
  if($("view-equipo")&&!$("view-equipo").hidden&&typeof team==="function"){
    team();
  }
  if($("view-ranking")&&!$("view-ranking").hidden&&typeof grid==="function"&&$("q")&&$("q").value.trim()){
    grid(false);
  }
}

function ensureDex(opts={}){
  const forceReload=Boolean(opts&&opts.forceReload);
  if(DEX_STATE==="ready"&&!forceReload)return Promise.resolve(DEX);
  if(DEX_PROMISE&&!forceReload){
    if($("view-iv")&&!$("view-iv").hidden&&typeof ivcalc==="function")ivcalc();
    return DEX_PROMISE;
  }
  DEX_STATE="loading";
  DEX_ERROR_DETAIL="";
  if($("view-iv")&&!$("view-iv").hidden&&typeof ivcalc==="function")ivcalc();
  DEX_PROMISE=fetchJson("data/dex.json",{forceReload})
    .then(list=>{
      DEX=Array.isArray(list)?list:[];
      DEX_STATE="ready";
      DEX_ERROR_DETAIL="";
      invalidateSearchCaches();
      refreshDexDependentViews();
      return DEX;
    })
    .catch(err=>{
      DEX_STATE="error";
      DEX_PROMISE=null;
      DEX_ERROR_DETAIL=(err&&err.message)?String(err.message):`Error al cargar ${resolveDataRoot()}data/dex.json`;
      refreshDexDependentViews();
      throw err;
    });
  return DEX_PROMISE;
}

function retryDex(){
  DEX_PROMISE=null;
  DEX_STATE="loading";
  DEX_ERROR_DETAIL="";
  for(const k of Array.from(FETCH_CACHE.keys())){
    if(k.includes("data/dex.json"))FETCH_CACHE.delete(k);
  }
  try{localStorage.removeItem(`${CACHE_PREFIX}data/dex.json`)}catch(_){}
  refreshDexDependentViews();
  ensureDex({forceReload:true}).catch(()=>{});
}

function loadInitialEventsAndMeta(){
  const seq=++EVENTS_LOAD_SEQ;
  EVENTS_STATE="loading";
  render();news();tick();
  Promise.allSettled([
    fetchJson("data/eventos.json"),
    fetchJson("data/meta_teams.json"),
    fetchJson("data/moves_meta.json")
  ]).then(([evRes,mtRes,mvRes])=>{
    if(seq!==EVENTS_LOAD_SEQ)return;
    if(evRes.status==="fulfilled"&&Array.isArray(evRes.value)){
      EVENTS=evRes.value;
      EVENTS_STATE="ready";
    }else{
      EVENTS_STATE="error";
    }
    render();news();tick();
    if(typeof renderHomeSummary==="function")renderHomeSummary();

    let needTeamRefresh=false;
    if(mtRes.status==="fulfilled"&&mtRes.value&&typeof mtRes.value==="object"){
      META_TEAMS=mtRes.value;
      needTeamRefresh=true;
    }
    if(mvRes&&mvRes.status==="fulfilled"&&mvRes.value&&typeof mvRes.value==="object"&&!Array.isArray(mvRes.value)){
      MOVES_META=mvRes.value;
      invalidateSearchCaches();
      needTeamRefresh=true;
      if($("view-ranking")&&!$("view-ranking").hidden&&typeof grid==="function"&&$("q")&&$("q").value.trim())grid(false);
    }
    if(needTeamRefresh&&$("view-equipo")&&!$("view-equipo").hidden&&typeof team==="function")team();
  });
}

function renderPvpokeMetaBannerAndFooter(){
  const meta=PVPOKE_META&&typeof PVPOKE_META==="object"?PVPOKE_META:{};
  let fechaTxt=DATA_TS;
  if(typeof meta.fecha_descarga_utc==="string"&&meta.fecha_descarga_utc.trim()){
    const d=new Date(meta.fecha_descarga_utc);
    if(!isNaN(d)){
      fechaTxt=d.toLocaleString("es",{dateStyle:"medium",timeStyle:"short"});
    }
  }
  const shaFull=typeof meta.commit_sha==="string"&&meta.commit_sha.trim()?meta.commit_sha.trim():"desconocido";
  const shaShort=shaFull==="desconocido"?"desconocido":shaFull.slice(0,7);
  const infoEl=$("pvpoke-meta-info");
  if(infoEl){
    infoEl.textContent="";
    infoEl.append("Última actualización de PvPoke: ");
    const bFecha=document.createElement("strong");
    bFecha.textContent=fechaTxt;
    infoEl.append(bFecha,".");
  }
  const techEl=$("pvpoke-tech-meta");
  if(techEl){
    techEl.textContent="";
    techEl.append("Compilación: commit ");
    const codeSha=document.createElement("code");
    codeSha.title=shaFull;
    codeSha.textContent=shaShort;
    techEl.append(codeSha,` · Sitio generado el ${DATA_TS}.`);
  }
  const banner=$("pvpoke-warn-banner");
  if(banner){
    const esCache=meta.estado==="cache_respaldo";
    const esRespaldoFmt=typeof meta.origen_formatos==="string"&&meta.origen_formatos!=="formats.php";
    if(esCache||esRespaldoFmt){
      const partes=[];
      if(esCache)partes.push("se están mostrando datos de PvPoke desde respaldo en caché");
      if(esRespaldoFmt)partes.push(`las copas activas usaron respaldo (${String(meta.origen_formatos)})`);
      banner.textContent="";
      const bTitle=document.createElement("strong");
      bTitle.textContent="Aviso de datos:";
      const bDate=document.createElement("strong");
      bDate.textContent=fechaTxt;
      banner.append(bTitle," ",`${partes.join(" y ")}. Fecha real de los datos de PvPoke: `,bDate,".");
      banner.hidden=false;
    }else{
      banner.hidden=true;
    }
  }
}

const TY=["normal","fire","water","electric","grass","ice","fighting","poison","ground","flying","psychic","bug","rock","ghost","dragon","dark","steel","fairy"];
const TYPE_MAPS=__BOOT__.typeMaps||/*__TYPE_MAPS__*/{};
const TN=Object.assign({normal:"Normal",fire:"Fuego",water:"Agua",electric:"Eléctrico",grass:"Planta",ice:"Hielo",fighting:"Lucha",poison:"Veneno",ground:"Tierra",flying:"Volador",psychic:"Psíquico",bug:"Bicho",rock:"Roca",ghost:"Fantasma",dragon:"Dragón",dark:"Siniestro",steel:"Acero",fairy:"Hada"},TYPE_MAPS.es||{});
const CH=Object.fromEntries(Object.entries({normal:"|rock steel|ghost",fire:"grass ice bug steel|fire water rock dragon|",water:"fire ground rock|water grass dragon|",electric:"water flying|electric grass dragon|ground",grass:"water ground rock|fire grass poison flying bug dragon steel|",ice:"grass ground flying dragon|fire water ice steel|",fighting:"normal ice rock dark steel|poison flying psychic bug fairy|ghost",poison:"grass fairy|poison ground rock ghost|steel",ground:"fire electric poison rock steel|grass bug|flying",flying:"grass fighting bug|electric rock steel|",psychic:"fighting poison|psychic steel|dark",bug:"grass psychic dark|fire fighting poison flying ghost steel fairy|",rock:"fire ice flying bug|fighting ground steel|",ghost:"psychic ghost|dark|normal",dragon:"dragon|steel|fairy",dark:"psychic ghost|fighting dark fairy|",steel:"ice rock fairy|fire water electric steel|",fairy:"fighting dragon dark|fire poison steel|"}).map(([k,v])=>[k,v.split("|").map(x=>x.split(" ").filter(Boolean))]));
const $=i=>document.getElementById(i),fmt=n=>n.toLocaleString("es"),mn=m=>m.n,tn=a=>a.map(t=>TN[t]||t).join(" / ");
const mx=(a,d)=>d.reduce((m,x)=>CH[a][0].includes(x)?m*1.6:CH[a][1].includes(x)?m*.625:CH[a][2].includes(x)?m*.390625:m,1);
const DOUBLE_WEAK_MIN=2.55;
const DOUBLE_WEAK_LABEL="×2,56";
const isDoubleWeak=v=>v>=DOUBLE_WEAK_MIN;
const TC=Object.assign({normal:"#a8a878",fire:"#f08030",water:"#6890f0",electric:"#f8d030",grass:"#78c850",ice:"#98d8d8",fighting:"#c03028",poison:"#a040a0",ground:"#e0c068",flying:"#a890f0",psychic:"#f85888",bug:"#a8b820",rock:"#b8a038",ghost:"#705898",dragon:"#7038f8",dark:"#705848",steel:"#b8b8d0",fairy:"#ee99ac"},TYPE_MAPS.color||{});
const esc=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeNum=v=>{const n=Number(v);return v!==null&&v!==""&&Number.isFinite(n)?String(n):"–"};
const isSafeLeagueKey=k=>typeof k==="string"&&/^[A-Za-z0-9_-]{1,60}$/.test(k);
const norm=s=>String(s==null?"":s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const pill=m=>`<span class="pill"><i style="background:${esc(TC[m.t]||"#888")}"></i>${esc(mn(m))}${m.x?'<span class="pill-legacy" title="Ataque Legacy o de MT élite">Legacy</span>':""}</span>`;
const tpill=t=>`<span class="pill"><i style="background:${esc(TC[t]||"#888")}"></i>${esc(TN[t]||t)}</span>`;
