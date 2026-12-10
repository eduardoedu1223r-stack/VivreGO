const __BOOT__=(typeof window!=="undefined"&&window.__VIVREGO_BOOT__)||{};
const DATA_TS=__BOOT__.ts||"__TS__";
const BUILD_HASH=__BOOT__.buildHash||DATA_TS;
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
const SEARCH_INDEX_CACHE=new WeakMap();
function resolvePokemonSheetHref(speciesId){
  const baseId=String(speciesId||"").trim().toLowerCase().replace(/(?:_shadow|-shadow)$/,"");
  return baseId?`/pokemon/${encodeURIComponent(baseId)}/`:"/liga-super/";
}

function getSearchBlob(p){
  if(!p||typeof p!=="object")return"";
  let cached=SEARCH_INDEX_CACHE.get(p);
  if(cached===undefined){
    const parts=[p.n||"",tn(Array.isArray(p.t)?p.t:[])];
    if(p.f&&p.f.n)parts.push(p.f.n);
    if(Array.isArray(p.m))p.m.forEach(m=>{if(m&&m.n)parts.push(m.n);});
    if(Array.isArray(DEX)&&p.i){
      const dRow=DEX.find(x=>Array.isArray(x)&&x[0]===p.i);
      if(dRow&&typeof dRow[7]==="string"&&dRow[7])parts.push(dRow[7]);
    }
    if(typeof MOVES_META==="object"&&MOVES_META){
      const mvVals=Object.values(MOVES_META);
      const addEn=mv=>{
        if(!mv||!mv.n)return;
        const found=mvVals.find(x=>x&&x.n===mv.n&&x.en);
        if(found&&found.en)parts.push(found.en);
      };
      addEn(p.f);
      if(Array.isArray(p.m))p.m.forEach(addEn);
    }
    cached=norm(parts.join(" "));
    SEARCH_INDEX_CACHE.set(p,cached);
  }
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
  if(relUrl==="data/meta_teams.json"){
    return Boolean(data&&typeof data==="object"&&!Array.isArray(data));
  }
  if(!Array.isArray(data))return false;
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
const CUP_LRU_KEY=`vivrego:${BUILD_HASH}:cup_lru`;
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
    const currentPrefix=`vivrego:${DATA_TS}:`;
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
    const current=`vivrego:${DATA_TS}:`;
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
      const currentPrefix=`vivrego:${DATA_TS}:`;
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
      const currentPrefix=`vivrego:${DATA_TS}:`;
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
  const storageKey=`vivrego:${BUILD_HASH}:${relUrl}`;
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
  try{localStorage.removeItem(`vivrego:${BUILD_HASH}:data/dex.json`)}catch(_){}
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

    let needTeamRefresh=false;
    if(mtRes.status==="fulfilled"&&mtRes.value&&typeof mtRes.value==="object"){
      META_TEAMS=mtRes.value;
      needTeamRefresh=true;
    }
    if(mvRes&&mvRes.status==="fulfilled"&&mvRes.value&&typeof mvRes.value==="object"&&!Array.isArray(mvRes.value)){
      MOVES_META=mvRes.value;
      needTeamRefresh=true;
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
  const manual=Array.isArray(boot.copasActivas)?boot.copasActivas.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim().toLowerCase()):[];
  if(manual.length)return new Set(manual);
  if(!Array.isArray(boot.rotacionCopas))return null;
  const active=new Set();
  boot.rotacionCopas.forEach(tramo=>{
    if(!tramo||typeof tramo!=="object")return;
    const ini=Date.parse(tramo.inicio);
    const fin=Date.parse(tramo.fin);
    if(!Number.isFinite(ini)||!Number.isFinite(fin))return;
    if(ini<=nowMs&&nowMs<fin&&Array.isArray(tramo.copas)){
      tramo.copas.forEach(c=>{
        if(typeof c==="string"&&c.trim())active.add(c.trim().toLowerCase());
      });
    }
  });
  return active;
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
    return `<a href="${esc(resolveSiteHref("#ranking-"+k))}" class="card-link"><h3>${esc(info.label)}${badge} →</h3><p>${esc(info.desc)}</p></a>`;
  });
  $("home-rankings").innerHTML=cards.join("");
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
  const target=selectedKey||rfmt.value||"super";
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
  if(!note)return;
  const meta=getFormatMetadata(lg);
  if(meta.isHistorical){
    note.textContent="Formato histórico: esta copa no está activa actualmente en rotación.";
    note.hidden=false;
  }else{
    note.textContent="";
    note.hidden=true;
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
  return `<article class="row"><span class="rk">#${safeNum(rankNum)}</span><div class="mid"><strong>${esc(p.n)}</strong>${tagsHtml(p)}<div class="pills">${types.map(tpill).join("")}</div><div class="pills"><span class="mu">Rápido</span>${pill(fast)}<span class="mu">Cargados</span>${moves.map(pill).join("")}</div></div><span class="sc" title="Puntuación en el ranking de PvPoke">${esc(String(score))}</span><details class="dt"${$("cnt").checked?" open":""}><summary>Recuentos y coste</summary><p class="mu"><strong>Movimiento rápido:</strong> ${esc(mn(fast))}${fastLeg} (+${safeNum(fast.g)} de energía, ${safeNum(fast.u)} ${u===1?"turno":"turnos"}).</p><ul>${chargedItems}</ul><p class="mu">Nivel ${esc(String(p.l!=null?p.l:"–"))} ${esc(capTxt)}. Desbloquear el 2.º cargado: ${p.c==null?"sin dato":fmt(p.c)+" de polvo estelar"}.</p></details></article>`;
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
  const cacheKey=`${lg}|${role}|${q}|${speciesFilter}|${accKey}|${RANKING_VISIBLE_LIMIT}|${fullRanked.length}`;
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

function grid(resetScroll=true){
  const lg=ACTIVE_RANKING_LEAGUE,role=$("rrole").value||"general",q=norm($("q").value.trim());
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

/* ANALIZADOR DE EQUIPO */
let TEAM_SEL=[null,null,null];
const TEAM_AC=[{list:[],idx:-1},{list:[],idx:-1},{list:[],idx:-1}];
let SUG_NO_XL=false;
let SUG_NO_SHADOW=false;
let SUG_STRATEGY="abc";
let SUG_REPLACE_SLOT=null;
let SUG_COMPARE=null;
let TEAM_B_INPUT="";

function domEl(tag,props={},...children){
  const node=document.createElement(tag);
  if(props&&typeof props==="object"){
    Object.entries(props).forEach(([k,v])=>{
      if(v==null||v===false)return;
      if(k==="className")node.className=String(v);
      else if(k==="text")node.textContent=String(v);
      else if(k==="dataset"&&typeof v==="object"){
        Object.entries(v).forEach(([dk,dv])=>{if(dv!=null)node.dataset[dk]=String(dv)});
      }else if(k==="style"&&typeof v==="object"){
        Object.assign(node.style,v);
      }else if(k==="open"||k==="hidden"||k==="disabled"||k==="checked"){
        node[k]=Boolean(v);
      }else{
        node.setAttribute(k,String(v));
      }
    });
  }
  children.flat(Infinity).forEach(ch=>{
    if(ch==null||ch===false)return;
    node.appendChild(typeof ch==="string"||typeof ch==="number"?document.createTextNode(String(ch)):ch);
  });
  return node;
}

function normTeamStr(s){
  return norm(String(s||"")).replace(/[()\-_/]/g," ").replace(/\s+/g," ").trim();
}

function calcMaxCpForLeague(p,lg){
  if(!p)return null;
  const lim=LEAGUES[lg]&&LEAGUES[lg].cpLimit?LEAGUES[lg].cpLimit:1500;
  const dexRow=typeof DEX!=="undefined"&&Array.isArray(DEX)?DEX.find(x=>Array.isArray(x)&&x[0]===p.i):null;
  if(!dexRow||typeof calcCp!=="function"||typeof cpm!=="function")return lim>=10000?null:lim;
  const stats=[dexRow[2],dexRow[3],dexRow[4]];
  const lvl=Number.isFinite(Number(p.l))?Number(p.l):(lim>=10000?50:25);
  return calcCp(stats,[15,15,15],cpm(lvl));
}

function buildFallbackTeamMonFromDex(sid,lg){
  const dexRow=typeof DEX!=="undefined"&&Array.isArray(DEX)?DEX.find(x=>Array.isArray(x)&&x[0]===sid):null;
  if(!dexRow)return null;
  const lim=LEAGUES[lg]&&LEAGUES[lg].cpLimit?LEAGUES[lg].cpLimit:1500;
  let estLvl=lim>=10000?50:25;
  if(typeof league==="function"){
    const r=league([dexRow[2],dexRow[3],dexRow[4]],lim,[0,15,15],50,0);
    if(r&&r.me&&Number.isFinite(r.me.l))estLvl=r.me.l;
  }
  const pool=getSpeciesMovePoolFromDex(sid);
  const f=pool.fast[0]||{n:"Placaje",t:"normal",p:5,g:5,u:1};
  const m=pool.charged.slice(0,2);
  return{
    i:dexRow[0],
    n:dexRow[1],
    t:Array.isArray(dexRow[6])&&dexRow[6].length?dexRow[6]:["normal"],
    f,
    m,
    sc:{},
    l:estLvl,
    c:null,
    fromDex:true
  };
}

function resolveTeamSlotItem(lg,val){
  const list=DATA[lg]||[];
  if(typeof val==="number"&&Number.isInteger(val)&&list[val]){
    return{idx:val,rk:val+1,mon:list[val]};
  }
  if(typeof val==="string"&&val){
    const listIdx=list.findIndex(x=>x&&x.i===val);
    if(listIdx>=0)return{idx:listIdx,rk:listIdx+1,mon:list[listIdx]};
    const fb=buildFallbackTeamMonFromDex(val,lg);
    if(fb)return{idx:val,rk:null,mon:fb};
  }
  return null;
}

function closeTeamDropdown(slot){
  const box=$("tl"+slot),inp=$("t"+slot);
  if(box)box.hidden=true;
  if(inp)inp.setAttribute("aria-expanded","false");
  TEAM_AC[slot].idx=-1;
  const lg=$("tleague").value;
  const resolved=resolveTeamSlotItem(lg,TEAM_SEL[slot]);
  if(resolved&&resolved.mon&&inp){
    inp.value=resolved.mon.n;
  }
}

function closeAllTeamDropdowns(exceptSlot=-1){
  [0,1,2].forEach(i=>{if(i!==exceptSlot)closeTeamDropdown(i)});
}

function updateTeamClearButtons(){
  [0,1,2].forEach(i=>{
    const btn=document.querySelector(`.ac-clear[data-clear="${i}"]`);
    if(btn)btn.hidden=!(TEAM_SEL[i]!=null||$("t"+i).value.trim()!=="");
  });
}

function getTeamCandidates(slot,query){
  const lg=$("tleague").value,list=DATA[lg]||[];
  const usedIds=new Set(TEAM_SEL.map((val,s)=>s!==slot&&val!=null?resolveTeamSlotItem(lg,val):null).filter(Boolean).map(r=>r.mon.i));
  const q=normTeamStr(query);
  const rankedAvailable=list.map((p,idx)=>({p,idx,rk:idx+1,fromDex:false})).filter(item=>!usedIds.has(item.p.i));
  const rankedIds=new Set(list.map(p=>p.i));
  const dexAvailable=(typeof DEX!=="undefined"&&Array.isArray(DEX)?DEX:[])
    .filter(row=>Array.isArray(row)&&row[0]&&!rankedIds.has(row[0])&&!usedIds.has(row[0]))
    .map(row=>({
      p:{i:row[0],n:row[1],en:row[7]||"",t:Array.isArray(row[6])?row[6]:["normal"]},
      idx:row[0],
      rk:null,
      fromDex:true
    }));
  if(!q)return rankedAvailable.concat(dexAvailable.slice(0,40));
  const matchFn=item=>{
    const nEs=normTeamStr(item.p.n);
    const nEn=normTeamStr(item.p.en||"");
    const nId=normTeamStr(item.p.i);
    const blob=typeof getSearchBlob==="function"?normTeamStr(getSearchBlob(item.p)):`${nEs} ${nEn} ${nId}`;
    return nEs.startsWith(q)||nEn.startsWith(q)?2:(nEs.includes(q)||nEn.includes(q)||nId.includes(q)||blob.includes(q)?1:0);
  };
  const rankedHits=rankedAvailable.map(it=>({it,score:matchFn(it)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.it.rk-b.it.rk).map(x=>x.it);
  const dexHits=dexAvailable.map(it=>({it,score:matchFn(it)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.it.p.n.localeCompare(b.it.p.n)).map(x=>x.it);
  return rankedHits.concat(dexHits).slice(0,60);
}

function renderTeamDropdown(slot,showAll=false){
  closeAllTeamDropdowns(slot);
  const inp=$("t"+slot),box=$("tl"+slot),lg=$("tleague").value;
  if(typeof DEX_STATE!=="undefined"&&DEX_STATE==="idle"&&typeof ensureDex==="function"){
    ensureDex().then(()=>{if(!box.hidden&&$("tleague").value===lg)renderTeamDropdown(slot,showAll)}).catch(()=>{});
  }
  if(LEAGUE_STATE[lg]!=="ready"){
    box.innerHTML='<div class="mu" style="padding:8px 12px">Cargando datos de la liga...</div>';
    box.hidden=false;
    inp.setAttribute("aria-expanded","true");
    ensureLeague(lg).then(()=>{
      if(!box.hidden&&$("tleague").value===lg)renderTeamDropdown(slot,showAll);
    }).catch(()=>{
      if(!box.hidden&&$("tleague").value===lg){
        box.innerHTML=`<div style="padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px"><span class="mu" style="margin:0">Error al cargar la liga</span><button type="button" class="btn-sm" data-retry-league="${esc(lg)}">Reintentar</button></div>`;
      }
    });
    return;
  }
  const query=showAll?"":inp.value;
  const items=getTeamCandidates(slot,query);
  TEAM_AC[slot].list=items;
  TEAM_AC[slot].idx=-1;
  if(!items.length){
    box.innerHTML='<div class="mu" style="padding:8px 12px">Sin coincidencias</div>';
  }else{
    box.innerHTML=items.map((item,i)=>`<button type="button" class="ac-item" role="option" aria-selected="false" data-slot="${slot}" data-pos="${i}"><span>${item.rk?`#${item.rk}`:"Dex"} ${esc(item.p.n)}</span><small>${esc(tn(item.p.t))}</small></button>`).join("");
  }
  box.hidden=false;
  inp.setAttribute("aria-expanded","true");
}

function highlightTeamAc(slot,pos){
  const items=$("tl"+slot).querySelectorAll(".ac-item");
  if(!items.length)return;
  const next=(pos+items.length)%items.length;
  TEAM_AC[slot].idx=next;
  items.forEach((el,i)=>{
    const on=i===next;
    el.classList.toggle("active",on);
    el.setAttribute("aria-selected",on?"true":"false");
    if(on)el.scrollIntoView({block:"nearest"});
  });
}

function selectTeamPokemon(slot,item){
  if(!item)return;
  TEAM_SEL[slot]=item.idx;
  SUG_REPLACE_SLOT=null;
  $("t"+slot).value=item.p.n;
  closeTeamDropdown(slot);
  updateTeamClearButtons();
  team();
}

function clearTeamSlot(slot,focusInput=true){
  TEAM_SEL[slot]=null;
  SUG_REPLACE_SLOT=null;
  const inp=$("t"+slot);
  inp.value="";
  closeTeamDropdown(slot);
  updateTeamClearButtons();
  team();
  if(focusInput){
    inp.focus();
    renderTeamDropdown(slot,true);
  }
}

function loadTeamOptions(){
  TEAM_SEL=[null,null,null];
  SUG_REPLACE_SLOT=null;
  SUG_COMPARE=null;
  [0,1,2].forEach(i=>{
    $("t"+i).value="";
    closeTeamDropdown(i);
  });
  updateTeamClearButtons();
  $("res").scrollTop=0;
  const lg=$("tleague").value;
  team();
  ensureLeague(lg)
    .then(()=>{if($("tleague").value===lg)team()})
    .catch(()=>{if($("tleague").value===lg)team()});
}

/* COMPARTIR ENLACES (EQUIPO E IV) Y TARJETA PNG (1200×630) */
const COPY_TIMERS=new WeakMap();
function copyTextToClipboard(text){
  if(navigator.clipboard&&window.isSecureContext){
    return navigator.clipboard.writeText(text).catch(()=>fallbackCopyText(text));
  }
  return fallbackCopyText(text);
}
function fallbackCopyText(text){
  return new Promise((resolve,reject)=>{
    try{
      const ta=document.createElement("textarea");
      ta.value=text;
      ta.setAttribute("readonly","");
      ta.style.position="fixed";
      ta.style.opacity="0";
      document.body.appendChild(ta);
      ta.select();
      const ok=document.execCommand("copy");
      document.body.removeChild(ta);
      ok?resolve():reject(new Error("copy_failed"));
    }catch(err){reject(err)}
  });
}
function handleCopyLink(btn,urlBuilder,defaultLabel="Copiar enlace"){
  if(!btn||typeof urlBuilder!=="function")return;
  const url=urlBuilder();
  if(!url)return;
  const hashIdx=url.indexOf("#");
  if(hashIdx>=0){
    try{history.replaceState(null,"",url.slice(hashIdx))}catch(_){}
  }
  const prevTimer=COPY_TIMERS.get(btn);
  if(prevTimer)clearTimeout(prevTimer);
  copyTextToClipboard(url).then(()=>{
    btn.textContent="¡Enlace copiado!";
    btn.classList.add("ok");
    COPY_TIMERS.set(btn,setTimeout(()=>{
      btn.textContent=defaultLabel;
      btn.classList.remove("ok");
      COPY_TIMERS.delete(btn);
    },2000));
  }).catch(()=>{
    btn.textContent="No se pudo copiar";
    COPY_TIMERS.set(btn,setTimeout(()=>{
      btn.textContent=defaultLabel;
      btn.classList.remove("ok");
      COPY_TIMERS.delete(btn);
    },2000));
  });
}
function buildTeamShareUrl(){
  const lg=$("tleague").value;
  const resolved=TEAM_SEL.map((val,slot)=>val!=null?resolveTeamSlotItem(lg,val):null).filter(Boolean);
  const T=resolved.map((r,slot)=>getTeamMonWithMoves(r.mon,slot)).filter(Boolean);
  if(T.length<3||new Set(T.map(p=>p.i)).size<3)return"";
  const slugs=T.map(p=>p.i).join(",");
  if(typeof location!=="undefined"&&(location.protocol==="http:"||location.protocol==="https:")){
    const origin=location.origin&&location.origin!=="null"?location.origin:"https://vivrego.eduardoedu1223r.workers.dev";
    const lgParam=lg&&lg!=="super"?`&league=${encodeURIComponent(lg)}`:"";
    return `${origin}/analizador-equipos/?team=${slugs}${lgParam}`;
  }
  const baseUrl=location.href.split("#")[0];
  return `${baseUrl}#equipo=${lg}:${slugs}`;
}
function rrect(ctx,x,y,w,h,r){
  const rad=Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+rad,y);
  ctx.arcTo(x+w,y,x+w,y+h,rad);
  ctx.arcTo(x+w,y+h,x,y+h,rad);
  ctx.arcTo(x,y+h,x,y,rad);
  ctx.arcTo(x,y,x+w,y,rad);
  ctx.closePath();
}
function fitText(ctx,text,maxW){
  const clean=String(text==null?"":text).trim();
  if(!clean||maxW<=0)return"";
  if(ctx.measureText(clean).width<=maxW)return clean;
  let s=clean;
  while(s.length>1&&ctx.measureText(s+"…").width>maxW)s=s.slice(0,-1);
  return s+"…";
}
function drawChip(ctx,x,y,text,dotColor,bgColor,borderColor,textColor){
  ctx.font='600 14px "Bricolage Grotesque",system-ui,sans-serif';
  const padX=12,dotR=5,gap=dotColor?8:0;
  const txtW=ctx.measureText(text).width;
  const w=padX*2+(dotColor?dotR*2+gap:0)+txtW;
  const h=28;
  rrect(ctx,x,y,w,h,14);
  ctx.fillStyle=bgColor;
  ctx.fill();
  ctx.strokeStyle=borderColor;
  ctx.lineWidth=1.2;
  ctx.stroke();
  let cx=x+padX;
  if(dotColor){
    ctx.beginPath();
    ctx.arc(cx+dotR,y+h/2,dotR,0,Math.PI*2);
    ctx.fillStyle=dotColor;
    ctx.fill();
    cx+=dotR*2+gap;
  }
  ctx.fillStyle=textColor;
  ctx.textBaseline="middle";
  ctx.fillText(text,cx,y+h/2+0.5);
  return w;
}
async function downloadTeamPng(btn){
  const lg=$("tleague").value,list=DATA[lg]||[];
  const ids=TEAM_SEL.filter(v=>v!=null);
  if(ids.length<3||new Set(ids).size<3)return;
  const T=ids.map((idx,slot)=>list[idx]?getTeamMonWithMoves(list[idx],slot):null).filter(Boolean);
  if(T.length<3)return;

  const prevTxt=btn?btn.textContent:"";
  if(btn){btn.disabled=true;btn.textContent="Generando PNG…"}
  try{
    if(document.fonts&&document.fonts.ready){
      await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,600))]);
    }
    const W=1200,H=630;
    const canvas=document.createElement("canvas");
    canvas.width=W;
    canvas.height=H;
    const ctx=canvas.getContext("2d");

    ctx.fillStyle="#0f1a2e";
    ctx.fillRect(0,0,W,H);
    rrect(ctx,16,16,W-32,H-32,22);
    ctx.strokeStyle="#2a3d5f";
    ctx.lineWidth=2;
    ctx.stroke();

    const logoX=54,logoY=58;
    ctx.strokeStyle="#eaf0fb";
    ctx.lineWidth=2.4;
    ctx.beginPath();ctx.arc(logoX,logoY,14,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.arc(logoX,logoY,7,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle="#ff7b82";
    ctx.lineWidth=2.6;
    ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(logoX,logoY);ctx.lineTo(logoX+10,logoY-10);ctx.stroke();
    ctx.fillStyle="#eaf0fb";
    ctx.beginPath();ctx.arc(logoX,logoY,2.6,0,Math.PI*2);ctx.fill();

    ctx.font='800 30px "Bricolage Grotesque",system-ui,sans-serif';
    ctx.fillStyle="#eaf0fb";
    ctx.textBaseline="middle";
    ctx.fillText("VivreGO",80,logoY+1);

    const leagueLabel=(LEAGUES[lg]&&LEAGUES[lg].label)||lg;
    ctx.font='600 18px "Bricolage Grotesque",system-ui,sans-serif';
    const badgeW=ctx.measureText(leagueLabel).width+34;
    const badgeX=W-40-badgeW,badgeY=40;
    rrect(ctx,badgeX,badgeY,badgeW,38,19);
    ctx.fillStyle="#172742";
    ctx.fill();
    ctx.strokeStyle="#6db2ff";
    ctx.lineWidth=1.5;
    ctx.stroke();
    ctx.fillStyle="#6db2ff";
    ctx.fillText(leagueLabel,badgeX+17,badgeY+20);

    ctx.strokeStyle="#2a3d5f";
    ctx.lineWidth=1.5;
    ctx.beginPath();ctx.moveTo(40,94);ctx.lineTo(W-40,94);ctx.stroke();

    const cardGap=20,cardW=(W-80-cardGap*2)/3,cardH=318,cardY=114;
    T.forEach((p,pos)=>{
      const cx=40+pos*(cardW+cardGap),rk=ids[pos]+1;
      rrect(ctx,cx,cardY,cardW,cardH,16);
      ctx.fillStyle="#172742";
      ctx.fill();
      ctx.strokeStyle="#2a3d5f";
      ctx.lineWidth=1.5;
      ctx.stroke();

      ctx.font='800 18px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#6db2ff";
      ctx.textBaseline="alphabetic";
      ctx.fillText(`#${rk}`,cx+20,cardY+36);

      if(p.sc&&p.sc.general!=null&&Number.isFinite(Number(p.sc.general))){
        const scTxt=String(p.sc.general);
        ctx.font='800 16px "Bricolage Grotesque",system-ui,sans-serif';
        const sw=ctx.measureText(scTxt).width+20;
        rrect(ctx,cx+cardW-20-sw,cardY+16,sw,26,8);
        ctx.fillStyle="#0f1a2e";
        ctx.fill();
        ctx.fillStyle="#eaf0fb";
        ctx.textBaseline="middle";
        ctx.fillText(scTxt,cx+cardW-20-sw+10,cardY+30);
      }

      ctx.font='800 24px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#eaf0fb";
      ctx.textBaseline="alphabetic";
      ctx.fillText(fitText(ctx,p.n,cardW-40),cx+20,cardY+68);

      let tx=cx+20;
      p.t.forEach(t=>{
        const w=drawChip(ctx,tx,cardY+82,TN[t]||t,TC[t]||"#888","#0f1a2e","#2a3d5f","#eaf0fb");
        tx+=w+8;
      });

      ctx.font='600 13px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#a6b4cc";
      ctx.textBaseline="alphabetic";
      ctx.fillText("RÁPIDO",cx+20,cardY+136);
      const fastLabel=fitText(ctx,mn(p.f)+(p.f.x?"*":""),cardW-68);
      drawChip(ctx,cx+20,cardY+144,fastLabel,TC[p.f.t]||"#888","#0f1a2e","#2a3d5f","#eaf0fb");

      ctx.font='600 13px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#a6b4cc";
      ctx.textBaseline="alphabetic";
      ctx.fillText("CARGADOS",cx+20,cardY+198);
      let my=cardY+206;
      p.m.slice(0,2).forEach(m=>{
        const mLabel=fitText(ctx,mn(m)+(m.x?"*":""),cardW-68);
        drawChip(ctx,cx+20,my,mLabel,TC[m.t]||"#888","#0f1a2e","#2a3d5f","#eaf0fb");
        my+=36;
      });
    });

    const allMoves=T.flatMap(p=>[p.f,...p.m]);
    const covAll=TY.filter(t=>allMoves.some(m=>mx(m.t,[t])>1));
    const wk=TY.filter(a=>T.filter(p=>mx(a,p.t)>1).length>=2);
    const rLead=bestRole(T,"inicios"),rSwitch=bestRole(T,"cambios"),rCloser=bestRole(T,"cerradores");
    const hasAnyRole=Boolean(rLead||rSwitch||rCloser);
    const roleSubParts=[];
    if(rSwitch)roleSubParts.push(`Cambio: ${rSwitch.p.n}`);
    if(rCloser)roleSubParts.push(`Cerrador: ${rCloser.p.n}`);

    const sumY=450,sumH=118;
    rrect(ctx,40,sumY,W-80,sumH,16);
    ctx.fillStyle="#172742";
    ctx.fill();
    ctx.strokeStyle="#2a3d5f";
    ctx.lineWidth=1.5;
    ctx.stroke();

    const colW=(W-80)/3;
    const metrics=[
      {
        title:"COBERTURA OFENSIVA",
        main:`${covAll.length} / 18 tipos`,
        sub:covAll.length?`Súper efectivo vs. ${covAll.slice(0,4).map(t=>TN[t]||t).join(", ")}${covAll.length>4?"…":""}`:"Sin cobertura súper efectiva",
        accent:"#5fd18f"
      },
      {
        title:"DEBILIDADES COMPARTIDAS",
        main:wk.length?wk.map(t=>TN[t]||t).join(", "):"Sin debilidades compartidas",
        sub:wk.length?"Golpean fuerte a 2+ miembros":"Ningún tipo amenaza a 2+ miembros",
        accent:wk.length?"#ff7b82":"#5fd18f"
      },
      {
        title:"ROLES RECOMENDADOS",
        main:hasAnyRole?(rLead?`Inicio: ${rLead.p.n}`:"Roles del trío"):"Roles no disponibles en esta liga",
        sub:hasAnyRole?(roleSubParts.length?roleSubParts.join(" · "):"Evaluación global de equipo"):"Sin puntuaciones de rol en este formato",
        accent:"#6db2ff"
      }
    ];

    metrics.forEach((mt,i)=>{
      const mx0=40+i*colW;
      if(i>0){
        ctx.strokeStyle="#2a3d5f";
        ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(mx0,sumY+16);ctx.lineTo(mx0,sumY+sumH-16);ctx.stroke();
      }
      ctx.font='600 13px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#a6b4cc";
      ctx.textBaseline="alphabetic";
      ctx.fillText(mt.title,mx0+22,sumY+32);

      ctx.font='800 21px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle=mt.accent;
      ctx.fillText(fitText(ctx,mt.main,colW-44),mx0+22,sumY+64);

      ctx.font='400 14px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#a6b4cc";
      ctx.fillText(fitText(ctx,mt.sub,colW-44),mx0+22,sumY+92);
    });

    ctx.font='600 14px "Bricolage Grotesque",system-ui,sans-serif';
    ctx.fillStyle="#a6b4cc";
    ctx.textBaseline="middle";
    ctx.fillText("vivrego · Herramientas PvP en español",42,594);
    const tsTxt=`Datos: ${DATA_TS}`;
    const tsW=ctx.measureText(tsTxt).width;
    ctx.fillText(tsTxt,W-42-tsW,594);

    const dataUrl=canvas.toDataURL("image/png");
    const link=document.createElement("a");
    link.download=`equipo-vivrego-${lg}.png`;
    link.href=dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }finally{
    if(btn){btn.disabled=false;btn.textContent=prevTxt||"Descargar tarjeta PNG"}
  }
}

const DUAL_META=[["steel","flying"],["water","ground"],["water","fairy"],["ghost","dark"],["grass","steel"],["fairy","steel"],["water","steel"],["poison","dark"],["normal","ghost"],["dragon","flying"]];
const CURATED_META={
  super:[
    {tag:"Equilibrado clásico",ids:["clodsire","feraligatr","dunsparce"]},
    {tag:"Núcleo Fuego / Agua / Planta",ids:["talonflame","gastrodon","serperior"]},
    {tag:"Defensa y doble cobertura",ids:["azumarill","marowak_alolan","corviknight"]},
    {tag:"Trío histórico del meta",ids:["altaria","stunfisk_galarian","azumarill"]},
    {tag:"Presión ofensiva y volumen",ids:["annihilape","mandibuzz","clodsire"]}
  ],
  ultra:[
    {tag:"Top meta equilibrado",ids:["feraligatr","giratina_altered","clefable"]},
    {tag:"Control y cobertura",ids:["cobalion","cresselia","skeledirge"]},
    {tag:"Núcleo Planta / Fuego / Veneno",ids:["virizion","talonflame","tentacruel"]},
    {tag:"Doble resistencia y cierre",ids:["poliwrath","giratina_altered","registeel"]}
  ],
  master:[
    {tag:"Trío dominante del meta",ids:["palkia_origin","necrozma_dusk_mane","ho_oh"]},
    {tag:"Presión elemental",ids:["rhyperior","kyogre","dialga_origin"]},
    {tag:"Núcleo Tierra / Dragón / Hada",ids:["landorus_therian","dialga_origin","xerneas"]},
    {tag:"Clásico ofensivo",ids:["mewtwo","groudon","dialga_origin"]}
  ]
};
function fmtMx(v){
  if(isDoubleWeak(v))return[DOUBLE_WEAK_LABEL,"mx-dbl-wk"];
  if(v>1)return["×1,6","mx-wk"];
  if(v<0.5)return["×0,39","mx-dbl-res"];
  if(v<1)return["×0,63","mx-res"];
  return["1","mx-neu"];
}
function estimateHeuristicRoles(trio){
  if(!Array.isArray(trio)||trio.length!==3)return null;
  const profiles=trio.map(p=>{
    const st=getBaseStatsForSpecies(p&&p.i);
    if(!st||!(st.a>0&&st.d>0&&st.h>0))return null;
    const isShadow=typeof p.i==="string"&&p.i.endsWith("_shadow");
    const effA=st.a*(isShadow?1.2:1.0);
    const effD=st.d*(isShadow?0.833:1.0);
    const bulk=effD*st.h;
    const atkRatio=effA/Math.sqrt(Math.max(1,bulk));
    const types=Array.isArray(p.t)?p.t:[];
    const resCount=TY.filter(t=>mx(t,types)<1).length;
    const dblWeakCount=TY.filter(t=>isDoubleWeak(mx(t,types))).length;
    const moves=[p.f,...(Array.isArray(p.m)?p.m:[])].filter(Boolean);
    const covCount=TY.filter(t=>moves.some(m=>mx(m.t,[t])>1)).length;
    const fastG=p.f&&Number(p.f.g)||1;
    const fastU=p.f&&Number(p.f.u)||1;
    const ept=fastG/Math.max(1,fastU);
    return{
      lead:atkRatio*18+covCount*1.4+(resCount-dblWeakCount*2)*0.8+ept*0.6,
      sw:Math.log2(Math.max(1,bulk/1000))*5+(resCount-dblWeakCount*2)*1.6+covCount*1.0,
      closer:effA*0.08+Math.log2(Math.max(1,bulk/1000))*3+(isShadow?4:0)+covCount*0.6
    };
  });
  if(profiles.some(x=>!x))return null;
  const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  let bestPerm=perms[0],bestSum=-Infinity;
  perms.forEach(pm=>{
    const total=profiles[pm[0]].lead+profiles[pm[1]].sw+profiles[pm[2]].closer;
    if(total>bestSum){bestSum=total;bestPerm=pm}
  });
  return{lead:trio[bestPerm[0]],sw:trio[bestPerm[1]],closer:trio[bestPerm[2]]};
}
function evaluateMemberEnergyAndRole(mon){
  const fast=mon&&mon.f?mon.f:{};
  const charged=Array.isArray(mon&&mon.m)?mon.m:[];
  const g=Number(fast.g)||0;
  const u=Math.max(1,Number(fast.u)||1);
  const ept=g/u;
  const chargedCosts=charged.map(m=>Number(m&&m.e)||0).filter(e=>e>0);
  const minE=chargedCosts.length?Math.min(...chargedCosts):0;
  const fastNeeded=g>0&&minE>0?Math.ceil(minE/g):0;
  const turnsToFirst=fastNeeded*u;

  let energyLabel="Carga lenta / Alto impacto";
  let energyTone="gold";
  if(ept>=4.0||(turnsToFirst>0&&turnsToFirst<=10)){
    energyLabel="Generación rápida";
    energyTone="ok";
  }else if(ept>=3.0&&(turnsToFirst===0||turnsToFirst<=14)){
    energyLabel="Equilibrado";
    energyTone="";
  }

  const st=getBaseStatsForSpecies(mon&&mon.i);
  const isShadow=typeof (mon&&mon.i)==="string"&&mon.i.endsWith("_shadow");
  const effA=st?st.a*(isShadow?1.2:1.0):140;
  const effD=st?st.d*(isShadow?0.833:1.0):140;
  const effH=st?st.h:140;
  const bulk=effD*effH;
  const bulkScore=Math.min(98,Math.max(55,52+Math.log2(Math.max(1,bulk/8000))*11));

  const sc=mon&&mon.sc?mon.sc:{};
  const leadVal=sc.inicios!=null&&Number.isFinite(Number(sc.inicios))?Number(sc.inicios):Math.min(95,62+(effA/Math.max(1,Math.sqrt(bulk)))*10+ept*2);
  const swVal=sc.cambios!=null&&Number.isFinite(Number(sc.cambios))?Number(sc.cambios):Math.min(95,bulkScore*0.85+ept*2);
  const closerVal=sc.cerradores!=null&&Number.isFinite(Number(sc.cerradores))?Number(sc.cerradores):Math.min(95,60+effA*0.09+bulkScore*0.2);
  const spamVal=ept>=4.0?(86+Math.min(12,(ept-4)*6)):(ept*18+(turnsToFirst>0&&turnsToFirst<=10?12:0));

  const roleScores=[
    {role:"Lead",score:leadVal},
    {role:"Safe Swap",score:swVal},
    {role:"Switch",score:swVal*0.93+ept*1.8},
    {role:"Closer",score:closerVal},
    {role:"Presión (Spammer)",score:spamVal},
    {role:"Defensivo (Tanque)",score:bulkScore}
  ].sort((a,b)=>b.score-a.score);

  return{
    primaryRole:roleScores[0].role,
    secondaryRole:roleScores[1].role,
    energyLabel,
    energyTone,
    ept:Number(ept.toFixed(2)),
    turnsToFirst
  };
}
function getMatchupRating(attMon,defMon){
  if(!attMon||!defMon)return null;
  if(attMon.mu&&typeof attMon.mu[defMon.i]==="number"&&Number.isFinite(attMon.mu[defMon.i])){
    return attMon.mu[defMon.i];
  }
  if(defMon.mu&&typeof defMon.mu[attMon.i]==="number"&&Number.isFinite(defMon.mu[attMon.i])){
    return 1000-defMon.mu[attMon.i];
  }
  return null;
}
function evaluate1v1Outcome(myMon,threatMon){
  const r=getMatchupRating(myMon,threatMon);
  if(r!==null){
    return{rating:r,wins:r>500,loses:r<500,source:"pvpoke"};
  }
  const net=pairScore(myMon,threatMon)-pairScore(threatMon,myMon);
  return{rating:null,net,wins:net>=1.5,loses:net<=-1.5,source:"heuristica"};
}
const TEAM_THREAT_CACHE=new Map();

function analyzeTeamThreats1v1(T,list){
  const listLen=Array.isArray(list)?list.length:0;
  const teamKey=T.map(p=>p&&p.i?p.i:"").join(",");
  const cacheKey=`${teamKey}|${listLen}|${listLen>0&&list[0]?list[0].i:""}`;
  if(TEAM_THREAT_CACHE.has(cacheKey))return TEAM_THREAT_CACHE.get(cacheKey);
  const chosenIds=new Set(T.map(p=>p.i));
  const res=list.slice(0,30)
    .map((p,idx)=>({p,rk:idx+1}))
    .filter(({p})=>!chosenIds.has(p.i))
    .map(({p,rk})=>{
      const typeInfo=analyzeThreat(p,rk,T);
      const outcomes=T.map(myMon=>({myMon,...evaluate1v1Outcome(myMon,p)}));
      const winners=outcomes.filter(o=>o.wins);
      const losers=outcomes.filter(o=>o.loses);
      const unanswered=winners.length===0&&losers.length>0;
      const usedPvpoke=outcomes.some(o=>o.source==="pvpoke");
      return{
        ...typeInfo,
        outcomes,
        winners,
        losers,
        unanswered,
        usedPvpoke
      };
    })
    .filter(item=>item.unanswered||item.losers.length>=2||item.dblHits>=1||(item.threatMoves.length>0&&item.hitMembers.length>=2))
    .sort((a,b)=>(Number(b.unanswered)-Number(a.unanswered))||(b.losers.length-a.losers.length)||(a.winners.length-b.winners.length)||(b.dblHits-a.dblHits)||(a.rk-b.rk));
  if(TEAM_THREAT_CACHE.size>40)TEAM_THREAT_CACHE.clear();
  TEAM_THREAT_CACHE.set(cacheKey,res);
  return res;
}
function evaluateReplacementTradeoff(T,targetSlot,cand,threats1v1){
  const targetMon=T[targetSlot];
  const newTeam=T.map((m,i)=>i===targetSlot?cand:m);
  const oldWk=TY.filter(a=>T.filter(p=>mx(a,p.t)>1).length>=2);
  const newWk=TY.filter(a=>newTeam.filter(p=>mx(a,p.t)>1).length>=2);
  const oldRes=TY.filter(a=>T.filter(p=>mx(a,p.t)<1).length>=2);
  const newRes=TY.filter(a=>newTeam.filter(p=>mx(a,p.t)<1).length>=2);
  const oldCov=TY.filter(t=>T.flatMap(p=>[p.f,...p.m]).some(m=>mx(m.t,[t])>1));
  const newCov=TY.filter(t=>newTeam.flatMap(p=>[p.f,...p.m]).some(m=>mx(m.t,[t])>1));

  const coveredThreats=[];
  const exposedThreats=[];
  threats1v1.forEach(th=>{
    const prevWin=th.winners.length>0;
    const nextWin=newTeam.some(mem=>evaluate1v1Outcome(mem,th.p).wins);
    const candWins=evaluate1v1Outcome(cand,th.p).wins;
    const oldLost=evaluate1v1Outcome(targetMon,th.p).loses;
    if((!prevWin&&nextWin)||(oldLost&&candWins)){
      coveredThreats.push(th.p.n);
    }else if(prevWin&&!nextWin){
      exposedThreats.push(th.p.n);
    }
  });

  const removedWk=oldWk.filter(t=>!newWk.includes(t));
  const addedWk=newWk.filter(t=>!oldWk.includes(t));
  const gainedCov=newCov.filter(t=>!oldCov.includes(t));
  const lostCov=oldCov.filter(t=>!newCov.includes(t));
  const gainedRes=newRes.filter(t=>!oldRes.includes(t));
  const lostRes=oldRes.filter(t=>!newRes.includes(t));

  const gainedTypeNames=[...new Set([...removedWk,...gainedCov,...gainedRes])].map(t=>TN[t]||t);
  const lostTypeNames=[...new Set([...addedWk,...lostCov,...lostRes])].map(t=>TN[t]||t);

  const posParts=[];
  if(coveredThreats.length)posParts.push(`cubre ${coveredThreats.slice(0,2).join(", ")}`);
  if(gainedTypeNames.length)posParts.push(`mejora frente a ${gainedTypeNames.slice(0,2).join(", ")}`);
  const negParts=[];
  if(lostTypeNames.length)negParts.push(`reduce respuesta contra ${lostTypeNames.slice(0,2).join(", ")}`);
  if(exposedThreats.length)negParts.push(`expone frente a ${exposedThreats.slice(0,2).join(", ")}`);

  let justification=`Sustituir a ${targetMon.n} por ${cand.n}`;
  if(posParts.length&&negParts.length){
    justification+=` ${posParts.join(" y ")}, pero ${negParts.join(" y ")}.`;
  }else if(posParts.length){
    justification+=` ${posParts.join(" y ")} sin pérdidas relevantes de cobertura.`;
  }else if(negParts.length){
    justification+=` aporta puntuación individual (#${cand.rk||"–"}), aunque ${negParts.join(" y ")}.`;
  }else{
    justification+=" mantiene un equilibrio similar de tipos y enfrentamientos.";
  }

  return{
    targetMon,
    cand,
    newTeam,
    coveredThreats,
    exposedThreats,
    oldWk,
    newWk,
    oldRes,
    newRes,
    gainedTypeNames,
    lostTypeNames,
    justification
  };
}
function bestRole(teamArr,roleKey){
  if(!Array.isArray(teamArr))return null;
  let best=null,bestVal=-Infinity;
  teamArr.forEach(p=>{
    if(!p||!p.sc||p.sc[roleKey]==null)return;
    const num=Number(p.sc[roleKey]);
    if(!Number.isFinite(num))return;
    if(num>bestVal){bestVal=num;best=p}
  });
  return best?{p:best,val:bestVal}:null;
}
let DEX_STATS_CACHE=null;
let DEX_STATS_LEN=-1;
function getBaseStatsForSpecies(sid){
  if(typeof sid!=="string"||!sid)return null;
  if(DEX_STATS_CACHE===null||DEX_STATS_LEN!==DEX.length){
    DEX_STATS_CACHE=new Map();
    DEX.forEach(row=>{
      if(Array.isArray(row)&&row.length>=5&&typeof row[0]==="string"){
        DEX_STATS_CACHE.set(row[0],{a:Number(row[2])||100,d:Number(row[3])||100,h:Number(row[4])||100});
      }
    });
    DEX_STATS_LEN=DEX.length;
  }
  const cleanId=sid.endsWith("_shadow")?sid.slice(0,-"_shadow".length):sid;
  return DEX_STATS_CACHE.get(sid)||DEX_STATS_CACHE.get(cleanId)||null;
}
function effectiveStatProduct(p){
  if(!p)return 1;
  const isShadow=typeof p.i==="string"&&p.i.endsWith("_shadow");
  const st=getBaseStatsForSpecies(p.i);
  if(!st)return isShadow?1.2*0.833:1;
  const effA=st.a*(isShadow?1.2:1.0);
  const effD=st.d*(isShadow?0.833:1.0);
  return Math.max(1,effA*effD*st.h);
}
function pairScore(att,def){
  let sc=0;
  const attShadow=typeof att.i==="string"&&att.i.endsWith("_shadow");
  const defShadow=typeof def.i==="string"&&def.i.endsWith("_shadow");
  const offScale=attShadow?1.2:1.0;
  const defScale=defShadow?0.833:1.0;

  const fOff=mx(att.f.t,def.t);
  if(fOff>1)sc+=2.2*offScale;else if(fOff<1)sc-=0.8/offScale;
  const mOff=att.m.length?Math.max(...att.m.map(m=>mx(m.t,def.t))):1;
  if(isDoubleWeak(mOff))sc+=3.2*offScale;else if(mOff>1)sc+=2.2*offScale;else if(mOff<1)sc-=1.4/offScale;

  const fDef=mx(def.f.t,att.t);
  if(fDef>1)sc-=2.0*(attShadow?1.2:1.0)/defScale;else if(fDef<1)sc+=1.1*defScale;
  const mDef=def.m.length?Math.max(...def.m.map(m=>mx(m.t,att.t))):1;
  if(isDoubleWeak(mDef))sc-=3.0*(attShadow?1.2:1.0)/defScale;else if(mDef>1)sc-=2.0*(attShadow?1.2:1.0)/defScale;else if(mDef<1)sc+=1.1*defScale;

  const attProd=effectiveStatProduct(att);
  const defProd=effectiveStatProduct(def);
  if(attProd>1&&defProd>1){
    const ratio=Math.max(0.25,Math.min(4,attProd/defProd));
    sc+=Math.log2(ratio)*1.4;
  }
  const attGen=att.sc&&att.sc.general!=null&&Number.isFinite(Number(att.sc.general))?Number(att.sc.general):75;
  const defGen=def.sc&&def.sc.general!=null&&Number.isFinite(Number(def.sc.general))?Number(def.sc.general):75;
  sc+=(attGen-defGen)*0.03;
  return sc;
}
function resolveCuratedPresets(lg,idxMap,list){
  const raw=Object.prototype.hasOwnProperty.call(CURATED_META,lg)?CURATED_META[lg]:null;
  if(!Array.isArray(raw)||!Array.isArray(list))return[];
  const out=[];
  raw.forEach(item=>{
    if(!item||!Array.isArray(item.ids)||item.ids.length!==3||new Set(item.ids).size!==3)return;
    const indices=item.ids.map(id=>typeof id==="string"&&idxMap.has(id)?idxMap.get(id):-1);
    if(indices.some(i=>i<0||!list[i]))return;
    out.push({tag:String(item.tag||"Equipo del meta"),indices,members:indices.map(i=>list[i])});
  });
  return out;
}
function resolveMetaTeams(lg,list){
  const idxMap=new Map(list.map((p,i)=>[p.i,i]));
  const rawTraining=Array.isArray(META_TEAMS[lg])?META_TEAMS[lg]:[];
  const fromTraining=rawTraining.map(item=>{
    const itemIds=Array.isArray(item.ids)?item.ids:[];
    const indices=itemIds.map(id=>idxMap.has(id)?idxMap.get(id):-1);
    if(indices.length!==3||indices.some(i=>i<0))return null;
    const parts=[item.tag||"PvPoke Training"];
    const hasMetricsInTag=/victorias|uso|Puntuación/.test(parts[0]);
    if(!hasMetricsInTag){
      if(item.winrate!=null)parts.push(`${String(item.winrate).replace(".",",")} % victorias`);
      if(item.usage!=null)parts.push(`${String(item.usage).replace(".",",")} % uso`);
      if(item.score!=null)parts.push(`Puntuación ${String(item.score).replace(".",",")}`);
    }
    return{tag:parts.join(" · "),indices,members:indices.map(i=>list[i])};
  }).filter(Boolean);
  if(fromTraining.length)return{source:"training",teams:fromTraining};

  const preset=resolveCuratedPresets(lg,idxMap,list);
  if(preset.length)return{source:"curated",teams:preset};

  const fallback=[];
  const used=new Set();
  for(let start=0;start<Math.min(9,list.length)&&fallback.length<3;start+=3){
    const trio=[start,start+1,start+2].filter(i=>i<list.length&&!used.has(i));
    if(trio.length===3){
      trio.forEach(i=>used.add(i));
      fallback.push({tag:`Combinación Top #${start+1}–#${start+3}`,indices:trio,members:trio.map(i=>list[i])});
    }
  }
  return{source:"ranking",teams:fallback};
}
function renderMetaTeamsBox(metaResult,userTeam,userIds){
  const source=metaResult&&metaResult.source?metaResult.source:"ranking";
  const metaTeams=metaResult&&Array.isArray(metaResult.teams)?metaResult.teams:[];
  if(!metaTeams.length)return"";
  const hasUserTeam=userTeam.length===3;
  const currentSetKey=hasUserTeam?userIds.slice().sort((a,b)=>a-b).join(","):"";
  const metaCards=metaTeams.map(mt=>{
    const isSame=hasUserTeam&&mt.indices.slice().sort((a,b)=>a-b).join(",")===currentSetKey;
    const trioBadges=`<div class="meta-trio">${mt.members.map((m,pos)=>`<span class="meta-mon"><span class="tm-rk">#${mt.indices[pos]+1}</span><strong>${esc(m.n)}</strong><small class="mu" style="margin:0">${esc(tn(m.t))}</small></span>`).join("")}</div>`;

    if(!hasUserTeam){
      return `<div class="meta-card"><div class="meta-head"><div>${trioBadges}<span class="mu" style="display:block;font-size:.82rem;margin-top:4px">${esc(mt.tag)}</span></div><button type="button" class="btn-sm" data-load-meta="${mt.indices.join(",")}">Cargar equipo</button></div></div>`;
    }

    let favCount=0,unfavCount=0;
    const lines=mt.members.map(rMon=>{
      const rankedResp=userTeam.map(myMon=>({myMon,net:pairScore(myMon,rMon)-pairScore(rMon,myMon)}))
        .sort((a,b)=>b.net-a.net);
      const best=rankedResp[0];
      if(best.net>=1.5){
        favCount++;
        return `<li>Contra <strong>${esc(rMon.n)}</strong>: mejor opción <strong>${esc(best.myMon.n)}</strong> <span style="color:var(--green);font-weight:600">(ventaja)</span></li>`;
      }
      if(best.net<=-1.5){
        unfavCount++;
        return `<li>Contra <strong>${esc(rMon.n)}</strong>: <span style="color:var(--red);font-weight:600">sin respuesta favorable</span> (mejor cruce: ${esc(best.myMon.n)})</li>`;
      }
      return `<li>Contra <strong>${esc(rMon.n)}</strong>: duelo parejo con <strong>${esc(best.myMon.n)}</strong></li>`;
    }).join("");

    const dangerList=mt.members.map(rMon=>{
      const beaten=userTeam.filter(myMon=>(pairScore(rMon,myMon)-pairScore(myMon,rMon))>=1.5);
      const totalAdv=userTeam.reduce((sum,myMon)=>sum+(pairScore(rMon,myMon)-pairScore(myMon,rMon)),0);
      return{rMon,beaten,totalAdv};
    }).sort((a,b)=>b.beaten.length-a.beaten.length||b.totalAdv-a.totalAdv);
    const topDanger=dangerList[0];
    const dangerLine=topDanger&&(topDanger.beaten.length>0||topDanger.totalAdv>1)
      ?`Mayor peligro rival: <strong>${esc(topDanger.rMon.n)}</strong>${topDanger.beaten.length?" (presiona a "+topDanger.beaten.map(m=>esc(m.n)).join(" y ")+")":" (mejor balance global contra tu trío)"}.`
      :`Ningún rival del trío tiene ventaja clara sobre tu equipo.`;

    const outlook=favCount>unfavCount
      ?'<span class="tag ok">Favorable</span>'
      :unfavCount>favCount
        ?'<span class="tag red">Exigente</span>'
        :'<span class="tag">Equilibrado</span>';

    return `<div class="meta-card"><div class="meta-head"><div><div class="pills">${trioBadges}${outlook}</div><span class="mu" style="display:block;font-size:.82rem;margin-top:4px">${esc(mt.tag)}</span></div>${isSame?'<span class="tag ok">Equipo actual</span>':`<button type="button" class="btn-sm" data-load-meta="${mt.indices.join(",")}">Cargar equipo</button>`}</div><ul class="meta-matchups">${lines}</ul><p class="mu" style="margin-top:2px">${dangerLine}</p></div>`;
  }).join("");

  const metaLabels={
    training:{
      badge:'<span class="tag ok">PvPoke Training</span>',
      title:hasUserTeam
        ?`Comparativa contra equipos observados en datos de PvP (${metaTeams.length})`
        :`Equipos observados en datos de PvP (PvPoke Training, ${metaTeams.length})`,
      desc:hasUserTeam
        ?"Emparejamiento orientativo frente a tríos reales registrados en los datos de entrenamiento de PvPoke con sus métricas disponibles."
        :"Tríos reales registrados en los datos de entrenamiento de PvPoke (con porcentaje de uso y puntuación cuando están disponibles)."
    },
    curated:{
      badge:'<span class="tag gold">Referencia editorial · VivreGO</span>',
      title:hasUserTeam
        ?`Comparativa contra equipos predefinidos por VivreGO (${metaTeams.length})`
        :`Equipos predefinidos por VivreGO (${metaTeams.length})`,
      desc:hasUserTeam
        ?"Emparejamiento orientativo frente a composiciones de referencia curadas editorialmente por VivreGO (no son estadísticas de uso masivo)."
        :"Composiciones de referencia curadas editorialmente por VivreGO para esta liga (no representan datos de uso masivo)."
    },
    ranking:{
      badge:'<span class="tag">Generado desde el ranking</span>',
      title:hasUserTeam
        ?`Comparativa contra combinaciones sugeridas a partir del ranking (${metaTeams.length})`
        :`Combinaciones sugeridas a partir del ranking (${metaTeams.length})`,
      desc:hasUserTeam
        ?"Emparejamiento orientativo frente a tríos armados desde los mejores puestos individuales del ranking (no son equipos comprobados del meta)."
        :"No hay datos de PvPoke Training ni equipos curados para este formato; estos tríos se arman desde los mejores puestos individuales del ranking para probarlos en el analizador."
    }
  };
  const uiMeta=metaLabels[source]||metaLabels.ranking;
  return `<details class="box" open><summary style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px"><strong>${esc(uiMeta.title)}</strong>${uiMeta.badge}</summary><p class="mu">${esc(uiMeta.desc)}</p><div class="meta-list">${metaCards}</div></details>`;
}

function analyzeThreat(p,rk,members){
  const cMoves=[p.f,...p.m];
  const threatMoves=cMoves.filter(m=>members.some(mem=>mx(m.t,mem.t)>1));
  const hitMembers=members.filter(mem=>cMoves.some(m=>mx(m.t,mem.t)>1));
  const dblHits=members.filter(mem=>cMoves.some(m=>isDoubleWeak(mx(m.t,mem.t)))).length;
  return{p,rk,threatMoves,hitMembers,dblHits};
}
function isCriticalThreat(item){
  return item.threatMoves.length>0&&(item.hitMembers.length>=2||(item.hitMembers.length===1&&item.dblHits>=1));
}
function buildSuggestionsBox(lg,list,slotsFilled,isCompleteTrio,T,wk){
  const L=a=>a.map(t=>esc(TN[t]||t)).join(", ");
  const chosenIds=new Set(slotsFilled.map(s=>s.mon.i));
  const evalMembers=isCompleteTrio?T:slotsFilled.map(s=>s.mon);

  const topThreats=list.slice(0,30)
    .map((p,idx)=>({p,rk:idx+1}))
    .filter(({p})=>!chosenIds.has(p.i))
    .map(({p,rk})=>analyzeThreat(p,rk,evalMembers))
    .filter(isCriticalThreat)
    .sort((a,b)=>(b.hitMembers.length-a.hitMembers.length)||(b.dblHits-a.dblHits)||(a.rk-b.rk));

  let targetSlot=null;
  let targetMon=null;
  let targetReasons=[];
  let baseMembers=slotsFilled.map(s=>s.mon);

  if(isCompleteTrio){
    const slotVulns=T.map((mem,sIdx)=>{
      let pts=0;
      wk.forEach(a=>{const m=mx(a,mem.t);if(m>1)pts+=isDoubleWeak(m)?3.5:2.5});
      topThreats.forEach(th=>{
        const mList=[th.p.f,...th.p.m];
        if(mList.some(m=>isDoubleWeak(mx(m.t,mem.t))))pts+=2.5;
        else if(mList.some(m=>mx(m.t,mem.t)>1))pts+=1;
      });
      const gen=mem.sc&&mem.sc.general!=null&&Number.isFinite(Number(mem.sc.general))?Number(mem.sc.general):0;
      return{sIdx,pts,gen};
    }).sort((a,b)=>b.pts-a.pts||a.gen-b.gen);

    const defaultSlot=slotVulns[0].sIdx;
    targetSlot=(SUG_REPLACE_SLOT!=null&&[0,1,2].includes(SUG_REPLACE_SLOT))?SUG_REPLACE_SLOT:defaultSlot;
    targetMon=T[targetSlot];
    baseMembers=T.filter((_,i)=>i!==targetSlot);

    const targetWk=wk.filter(a=>mx(a,targetMon.t)>1);
    if(targetWk.length)targetReasons.push(`comparte debilidad a <strong>${L(targetWk)}</strong>`);
    const targetThCount=topThreats.filter(th=>[th.p.f,...th.p.m].some(m=>mx(m.t,targetMon.t)>1)).length;
    if(targetThCount)targetReasons.push(`es vulnerable ante <strong>${targetThCount}</strong> ${targetThCount===1?"amenaza":"amenazas"} del Top 30`);
  }

  const baseMoves=baseMembers.flatMap(p=>[p.f,...p.m]);
  const baseCov=TY.filter(t=>baseMoves.some(m=>mx(m.t,[t])>1));
  const baseUncovered=TY.filter(t=>!baseCov.includes(t));
  const baseWeakTypes=TY.filter(a=>baseMembers.some(p=>mx(a,p.t)>1));
  const baseSharedWeak=TY.filter(a=>baseMembers.filter(p=>mx(a,p.t)>1).length>=2);

  const baseTopRole=rKey=>{
    let best=0;
    baseMembers.forEach(p=>{
      const v=p.sc&&p.sc[rKey]!=null&&Number.isFinite(Number(p.sc[rKey]))?Number(p.sc[rKey]):0;
      if(v>best)best=v;
    });
    return best;
  };
  const maxLead=baseTopRole("inicios");
  const maxSwitch=baseTopRole("cambios");
  const maxCloser=baseTopRole("cerradores");

  const critThreats=topThreats.slice(0,6);
  const poolSize=Math.min(list.length,100);
  const metaTop=list.slice(0,poolSize);

  const candidates=metaTop
    .map((cand,idx)=>({cand,idx,rk:idx+1}))
    .filter(({cand})=>{
      if(chosenIds.has(cand.i))return false;
      if(SUG_NO_XL&&cand.l>40)return false;
      if(SUG_NO_SHADOW&&cand.i.endsWith("_shadow"))return false;
      return true;
    })
    .map(({cand,idx,rk})=>{
      const newTeam=baseMembers.concat([cand]);
      const candMoves=[cand.f,...cand.m];
      let score=0;
      const perks=[];

      const resistedBaseWk=[];
      baseWeakTypes.forEach(a=>{
        const m=mx(a,cand.t);
        if(m<1){
          resistedBaseWk.push(esc(TN[a]||a));
          score+=(SUG_STRATEGY==="abc"?4.5:2.0);
        }else if(m===1){
          score+=(SUG_STRATEGY==="abc"?1.5:0.5);
        }
      });

      const newSharedWk=TY.filter(a=>newTeam.filter(p=>mx(a,p.t)>1).length>=2);
      if(SUG_STRATEGY==="abc"){
        score-=newSharedWk.length*3.6;
        if(resistedBaseWk.length)perks.push(`Cubre debilidad a ${resistedBaseWk.slice(0,3).join(", ")}`);
      }else if(baseSharedWeak.length===1){
        const sharedType=baseSharedWeak[0];
        if(mx(sharedType,cand.t)>1){
          score-=10.0;
        }else if(mx(sharedType,cand.t)<1){
          const punishesShared=candMoves.some(m=>mx(m.t,[sharedType])>1);
          if(punishesShared){
            score+=7.5;
            perks.push(`Líder A ideal (resiste y castiga ${esc(TN[sharedType]||sharedType)})`);
          }else{
            score+=5.0;
            perks.push(`Líder A (resiste ${esc(TN[sharedType]||sharedType)})`);
          }
        }
        const extraShared=newSharedWk.filter(a=>a!==sharedType);
        if(extraShared.length)score-=extraShared.length*3.2;
      }else if(baseSharedWeak.length===0){
        if(newSharedWk.length===1){
          const sharedType=newSharedWk[0];
          const hasDoubleWeak=newTeam.some(p=>isDoubleWeak(mx(sharedType,p.t)));
          const anchorCounters=baseMembers.filter(p=>mx(sharedType,p.t)<1);
          if(!hasDoubleWeak&&anchorCounters.length>0){
            const anchorPunishes=anchorCounters.some(p=>[p.f,...p.m].some(m=>mx(m.t,[sharedType])>1));
            if(anchorPunishes){
              score+=6.5;
              perks.push(`Núcleo ABB (debilidad común a ${esc(TN[sharedType]||sharedType)}, cubierta por ${esc(anchorCounters[0].n)})`);
            }else{
              score+=4.5;
              perks.push(`Núcleo ABB (debilidad común a ${esc(TN[sharedType]||sharedType)}, resistida por ${esc(anchorCounters[0].n)})`);
            }
          }else if(hasDoubleWeak){
            score-=3.0;
          }
        }else if(newSharedWk.length>1){
          score-=(newSharedWk.length-1)*3.2;
        }else if(resistedBaseWk.length){
          score+=2.0;
          perks.push(`Resiste ${resistedBaseWk.slice(0,2).join(", ")}`);
        }
      }else{
        score-=newSharedWk.length*3.2;
      }

      const counteredThreats=[];
      if(critThreats.length){
        critThreats.forEach(th=>{
          const thMoves=[th.p.f,...th.p.m];
          const hitsThreat=candMoves.some(m=>mx(m.t,th.p.t)>1);
          const resistsThreat=thMoves.some(m=>mx(m.t,cand.t)<1)&&!thMoves.some(m=>mx(m.t,cand.t)>1);
          if(hitsThreat)score+=2.8;
          if(resistsThreat)score+=2.3;
          if(hitsThreat||resistsThreat)counteredThreats.push(esc(th.p.n));
        });
        if(counteredThreats.length)perks.push(`Frena a ${counteredThreats.slice(0,3).join(", ")}`);
      }

      const newCov=baseUncovered.filter(t=>candMoves.some(m=>mx(m.t,[t])>1));
      score+=newCov.length*1.35;
      if(newCov.length)perks.push(`Añade cobertura vs. ${L(newCov.slice(0,3))}`);

      const cLead=cand.sc&&cand.sc.inicios!=null&&Number.isFinite(Number(cand.sc.inicios))?Number(cand.sc.inicios):0;
      const cSwitch=cand.sc&&cand.sc.cambios!=null&&Number.isFinite(Number(cand.sc.cambios))?Number(cand.sc.cambios):0;
      const cCloser=cand.sc&&cand.sc.cerradores!=null&&Number.isFinite(Number(cand.sc.cerradores))?Number(cand.sc.cerradores):0;
      const roleGains=[
        {lbl:"Inicio",gain:cLead-maxLead,val:cLead},
        {lbl:"Cambio seguro",gain:cSwitch-maxSwitch,val:cSwitch},
        {lbl:"Cerrador",gain:cCloser-maxCloser,val:cCloser}
      ].filter(r=>r.val>=80&&r.gain>1.5).sort((a,b)=>b.gain-a.gain);
      if(roleGains.length){
        score+=Math.min(4.0,roleGains[0].gain*0.35);
        perks.push(`Refuerza rol de ${roleGains[0].lbl}`);
      }

      score+=(metaTop.length-idx)*0.08;
      return{cand,idx,rk,score,perks};
    })
    .sort((a,b)=>b.score-a.score)
    .slice(0,6);

  const replaceSelectHtml=isCompleteTrio
    ?`<label class="fld">Reemplazar a <select id="sug-target" aria-label="Integrante del equipo a reemplazar">${T.map((m,i)=>`<option value="${i}"${i===targetSlot?" selected":""}>Pokémon ${i+1}: ${esc(m.n)}</option>`).join("")}</select></label>`
    :"";

  const controlsHtml=`<div class="sug-ctl">
    ${replaceSelectHtml}
    <label class="fld">Estrategia
      <select id="sug-strat" aria-label="Estrategia de sugerencias">
        <option value="abc"${SUG_STRATEGY==="abc"?" selected":""}>Equilibrado (ABC)</option>
        <option value="abb"${SUG_STRATEGY==="abb"?" selected":""}>Atracción (ABB)</option>
      </select>
    </label>
    <label><input type="checkbox" id="sug-no-xl"${SUG_NO_XL?" checked":""}> Sin Caramelos XL (nv. ≤ 40)</label>
    <label><input type="checkbox" id="sug-no-shadow"${SUG_NO_SHADOW?" checked":""}> Sin Oscuros</label>
  </div>`;

  let strategyDesc="";
  if(SUG_STRATEGY==="abb"){
    if(baseSharedWeak.length===1){
      strategyDesc=`<p class="mu" style="margin-bottom:6px">Modo <strong>ABB (cerrando trío)</strong>: tus dos Pokémon base comparten debilidad a <strong>${esc(TN[baseSharedWeak[0]]||baseSharedWeak[0])}</strong> (pareja B1 + B2); se prioriza un <strong>líder A</strong> que la resista y la castigue, penalizando cualquier tercera debilidad igual.</p>`;
    }else if(baseSharedWeak.length===0){
      strategyDesc=`<p class="mu" style="margin-bottom:6px">Modo <strong>ABB (buscando pareja B2)</strong>: se prioriza un compañero que comparta exactamente 1 debilidad manejable (sin ×2,56) con uno de tus Pokémon mientras el otro la resiste y la castiga.</p>`;
    }
  }else{
    strategyDesc=`<p class="mu" style="margin-bottom:6px">Modo <strong>ABC (equilibrado)</strong>: se priorizan compañeros que cubran las debilidades actuales del equipo sin repetir vulnerabilidades.</p>`;
  }

  const threatHtml=critThreats.length
    ?`<p class="mu" style="margin-bottom:6px">Amenazas críticas del Top 30 evaluadas (golpean fuerte a ≥2 miembros o con ×2,56 a 1 miembro): <strong>${critThreats.slice(0,4).map(th=>esc(th.p.n)).join(", ")}</strong>.</p>`
    :"";

  let introHtml="";
  if(isCompleteTrio){
    const solidBadge=(!wk.length&&!topThreats.length)
      ?'<p style="margin-bottom:6px"><span class="tag ok">Equilibrio defensivo sólido</span> Tu trío actual no presenta debilidades compartidas ni amenazas críticas en el Top 30, pero puedes explorar variantes para el integrante seleccionado:</p>'
      :`<p style="margin-bottom:6px">Analizando alternativas para <strong>${esc(targetMon.n)}</strong>${targetReasons.length?" ("+targetReasons.join(" y ")+")":""} dentro del Top ${metaTop.length} de esta liga:</p>`;
    introHtml=solidBadge+strategyDesc+threatHtml;
  }else{
    const baseNames=baseMembers.map(m=>`<strong>${esc(m.n)}</strong>`).join(" y ");
    const freeSlotNum=TEAM_SEL.findIndex(v=>v==null)+1;
    introHtml=`<p style="margin-bottom:6px">Sugerencias personalizadas del Top ${metaTop.length} para acompañar a ${baseNames} (se añadirá en el hueco <strong>Pokémon ${freeSlotNum}</strong>):</p>`+strategyDesc+threatHtml;
  }

  const threats1v1=isCompleteTrio?analyzeTeamThreats1v1(T,list):[];

  const candHtml=candidates.length
    ?`<div class="sug-list">${candidates.map(c=>{
      const candWithRk=Object.assign({},c.cand,{rk:c.rk});
      const tradeoff=isCompleteTrio?evaluateReplacementTradeoff(T,targetSlot,candWithRk,threats1v1):null;
      const reasonTxt=tradeoff?tradeoff.justification:(c.perks.length?c.perks.join(" · "):"Aporta consistencia general y equilibrio al equipo.");
      const btnsHtml=isCompleteTrio
        ?`<div class="sug-actions"><button type="button" class="btn-sm" data-compare-slot="${targetSlot}" data-compare-idx="${c.idx}">Comparar cambio (Actual vs. Propuesto)</button><button type="button" class="btn-sm" data-replace-slot="${targetSlot}" data-replace-idx="${c.idx}">Aplicar cambio</button></div>`
        :`<button type="button" class="btn-sm" data-add-idx="${c.idx}">Añadir al equipo</button>`;
      return `<div class="sug-item"><div class="sug-info"><div class="pills"><span class="tm-rk">#${c.rk}</span><strong>${esc(c.cand.n)}</strong>${tagsHtml(c.cand)}${c.cand.t.map(tpill).join("")}</div><p class="mu" style="margin-top:4px">${esc(reasonTxt)}</p></div>${btnsHtml}</div>`;
    }).join("")}</div>`
    :`<p class="mu">No se encontraron candidatos disponibles dentro del Top ${metaTop.length} con los filtros activos (prueba desactivar «Sin Caramelos XL» o «Sin Oscuros»).</p>`;

  const boxTitle=isCompleteTrio
    ?`Sugerencias de mejora (${candidates.length})`
    :`Sugerencias de compañeros (${candidates.length})`;

  const heuristicNote=`<p class="mu" style="margin:6px 0 0;font-size:.86rem">Nota: las sugerencias evalúan como máximo los <strong>primeros ${metaTop.length} candidatos</strong> de la clasificación del formato y el requisito de Caramelos XL (nv. &gt; 40) se estima según el build óptimo Rango 1 para el límite de PC del formato (pudiendo variar con otros IV). Este análisis combina métricas estáticas, ritmo de energía (<code>gamemaster</code>) y simulaciones estándar 1v1 de PvPoke (1 escudo); no sustituye simulaciones personalizadas con ventaja de energía o gestión de escudos (<a href="#faq-equipo" data-open-faq="1">ver preguntas frecuentes</a>).</p>`;

  return `<div class="box"><h3>${esc(boxTitle)}</h3>${introHtml}${controlsHtml}<div id="sug-compare-panel" hidden></div>${candHtml}${heuristicNote}</div>`;
}

function renderReplacementComparePanel(slot,candIdx){
  const panel=$("sug-compare-panel");
  if(!panel)return;
  const lg=$("tleague")?$("tleague").value:"super";
  const list=DATA[lg]||[];
  const ids=TEAM_SEL.filter(v=>v!=null);
  if(ids.length<3||!list[candIdx]){
    panel.hidden=true;
    panel.replaceChildren();
    return;
  }
  const T=ids.map((idx,slot)=>list[idx]?getTeamMonWithMoves(list[idx],slot):null).filter(Boolean);
  if(T.length<3||!T[slot]){
    panel.hidden=true;
    panel.replaceChildren();
    return;
  }
  const cand=Object.assign({},list[candIdx],{rk:candIdx+1});
  const threats1v1=analyzeTeamThreats1v1(T,list);
  const diff=evaluateReplacementTradeoff(T,slot,cand,threats1v1);
  const fmtTypeList=arr=>arr.length?arr.map(t=>TN[t]||t).join(", "):"Ninguno";

  const oldRoles=bestRole(T,"inicios")&&bestRole(T,"cambios")&&bestRole(T,"cerradores")
    ?`Inicio: ${bestRole(T,"inicios").p.n} · Cambio: ${bestRole(T,"cambios").p.n} · Cerrador: ${bestRole(T,"cerradores").p.n}`
    :"Estimación por perfil y energía";
  const newRoles=bestRole(diff.newTeam,"inicios")&&bestRole(diff.newTeam,"cambios")&&bestRole(diff.newTeam,"cerradores")
    ?`Inicio: ${bestRole(diff.newTeam,"inicios").p.n} · Cambio: ${bestRole(diff.newTeam,"cambios").p.n} · Cerrador: ${bestRole(diff.newTeam,"cerradores").p.n}`
    :"Estimación por perfil y energía";

  const cardActual=domEl("div",{className:"compare-col"},
    domEl("h4",{text:`Actual (${diff.targetMon.n})`}),
    domEl("p",{className:"mu",text:`Debilidades compartidas: ${fmtTypeList(diff.oldWk)}`}),
    domEl("p",{className:"mu",text:`Resistencias compartidas: ${fmtTypeList(diff.oldRes)}`}),
    domEl("p",{className:"mu",text:`Roles: ${oldRoles}`})
  );
  const cardProp=domEl("div",{className:"compare-col is-proposed"},
    domEl("h4",{text:`Propuesto (${diff.cand.n})`}),
    domEl("p",{className:"mu",text:`Debilidades compartidas: ${fmtTypeList(diff.newWk)}`}),
    domEl("p",{className:"mu",text:`Resistencias compartidas: ${fmtTypeList(diff.newRes)}`}),
    domEl("p",{className:"mu",text:`Roles: ${newRoles}`})
  );

  const head=domEl("div",{className:"compare-head"},
    domEl("strong",{text:`Comparativa: ${diff.targetMon.n} → ${diff.cand.n}`}),
    domEl("div",{className:"sug-actions"},
      domEl("button",{type:"button",className:"btn-sm",dataset:{replaceSlot:slot,replaceIdx:candIdx},text:"Aplicar este cambio"}),
      domEl("button",{type:"button",className:"btn-sm",dataset:{closeCompare:"1"},text:"Cerrar"})
    )
  );
  const summary=domEl("p",{className:"mu",style:{margin:"6px 0"},text:diff.justification});
  const threatsDelta=domEl("p",{className:"mu",style:{margin:"0 0 8px"},text:
    `Amenazas 1v1 resueltas: ${diff.coveredThreats.length?diff.coveredThreats.join(", "):"ninguna nueva"} · Nuevas exposiciones: ${diff.exposedThreats.length?diff.exposedThreats.join(", "):"ninguna"}.`
  });

  panel.replaceChildren(head,summary,threatsDelta,domEl("div",{className:"two"},cardActual,cardProp));
  panel.hidden=false;
}

let TEAM_MOVE_OVERRIDES=[{},{},{}];
function getSpeciesMovePoolFromDex(speciesId){
  if(!Array.isArray(DEX)||!speciesId)return{fast:[],charged:[]};
  const row=DEX.find(r=>Array.isArray(r)&&r[0]===speciesId);
  if(!row||!Array.isArray(row[5]))return{fast:[],charged:[]};
  const mvMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  const toMoveObj=mid=>{
    if(typeof mid!=="string"||!mid)return null;
    const info=mvMap[mid];
    return info?Object.assign({id:mid},info):null;
  };
  const fast=(Array.isArray(row[5][0])?row[5][0]:[]).map(toMoveObj).filter(Boolean);
  const charged=(Array.isArray(row[5][1])?row[5][1]:[]).map(toMoveObj).filter(Boolean);
  return{fast,charged};
}
function getTeamMonWithMoves(mon,slot){
  if(!mon||typeof mon!=="object")return mon;
  const ov=(TEAM_MOVE_OVERRIDES&&TEAM_MOVE_OVERRIDES[slot])||{};
  const pool=getSpeciesMovePoolFromDex(mon.i);
  let fast=mon.f;
  if(ov.f&&pool.fast.length){
    const found=pool.fast.find(m=>m.n===ov.f);
    if(found)fast=found;
  }
  const baseCharged=Array.isArray(mon.m)?mon.m:[];
  const charged=baseCharged.map((m,idx)=>{
    const key=idx===0?"c0":"c1";
    if(ov[key]&&pool.charged.length){
      const found=pool.charged.find(cm=>cm.n===ov[key]);
      if(found)return found;
    }
    return m;
  });
  return Object.assign({},mon,{f:fast,m:charged});
}

function calcFastMovesSequence(gain,cost,turns,throws=2){
  const g=Number(gain),e=Number(cost),u=Math.max(1,Number(turns)||1);
  if(!Number.isFinite(g)||g<=0||!Number.isFinite(e)||e<=0)return[];
  let energy=0;
  const out=[];
  for(let k=0;k<throws;k++){
    let hits=0;
    while(energy<e){
      energy=Math.min(100,energy+g);
      hits++;
    }
    energy-=e;
    out.push({basicos:hits,turnos:hits*u});
  }
  return out;
}

function resolveMoveStats(mv){
  if(!mv||typeof mv!=="object")return{n:"",g:0,u:1,e:0};
  const metaMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  let meta=null;
  if(mv.id&&metaMap[mv.id])meta=metaMap[mv.id];
  else if(mv.n){
    meta=Object.values(metaMap).find(x=>x&&x.n===mv.n)||null;
  }
  return{
    n:mv.n||(meta&&meta.n)||"",
    g:Number(mv.g!=null?mv.g:(meta&&meta.g))||0,
    u:Number(mv.u!=null?mv.u:(meta&&meta.u))||1,
    e:Number(mv.e!=null?mv.e:(meta&&meta.e))||0
  };
}

function renderTeamEnergyPanel(T){
  let fastestMon=null,fastestTurns=Infinity;
  const rows=T.map(p=>{
    const fSt=resolveMoveStats(p.f);
    const mvList=(Array.isArray(p.m)?p.m:[]).map(cm=>{
      const cSt=resolveMoveStats(cm);
      const seq=calcFastMovesSequence(fSt.g,cSt.e,fSt.u,2);
      if(seq.length&&seq[0].turnos<fastestTurns){
        fastestTurns=seq[0].turnos;
        fastestMon=p.n;
      }
      const seqTxt=seq.length?`1.º: ${seq[0].basicos} (${seq[0].turnos}t) · 2.º: ${seq[1].basicos} (${seq[1].turnos}t)`:"sin dato";
      return `<span><strong>${esc(cSt.n)}</strong> (${cSt.e}E): ${seqTxt}</span>`;
    }).join(" · ");
    return `<li><strong>${esc(p.n)}</strong> — ${esc(fSt.n)} (+${fSt.g}E / ${fSt.u}t): ${mvList||"sin cargados"}</li>`;
  }).join("");
  const pressureNote=fastestMon?`<p class="mu" style="margin:6px 0 0"><strong>Mayor presión temprana de escudos:</strong> ${esc(fastestMon)} (primer cargado en ${fastestTurns} turnos / ${(fastestTurns*0.5).toFixed(1).replace(".",",")} s).</p>`:"";
  return `<section class="box" style="margin-top:12px"><h3>Ritmo de energía y conteo de básicos del trío</h3><ul style="margin:6px 0 0;padding-left:18px;display:grid;gap:4px">${rows}</ul>${pressureNote}</section>`;
}

function pickDeterministicSafeSwap(T){
  if(!Array.isArray(T)||!T.length)return null;
  const ranked=T.map(p=>{
    const swScore=p.sc&&p.sc.cambios!=null&&Number.isFinite(Number(p.sc.cambios))
      ?Number(p.sc.cambios)
      :(p.sc&&p.sc.switches!=null&&Number.isFinite(Number(p.sc.switches))?Number(p.sc.switches):0);
    const wkCount=TY.filter(a=>mx(a,p.t)>1).length;
    const fSt=resolveMoveStats(p.f);
    const ept=fSt.u>0?(fSt.g/fSt.u):0;
    return{p,swScore,wkCount,ept};
  }).sort((a,b)=>(b.swScore-a.swScore)||(a.wkCount-b.wkCount)||(b.ept-a.ept));
  return ranked[0];
}

function parseTeamBSlugs(rawInput){
  const raw=String(rawInput||"").trim();
  if(!raw)return[];
  let slugPart=raw;
  const qIdx=raw.indexOf("team=");
  if(qIdx>=0){
    slugPart=raw.slice(qIdx+5).split("&")[0].split("#")[0];
  }
  return decodeURIComponent(slugPart).split(",").map(s=>s.trim().toLowerCase().replace(/-/g,"_")).filter(Boolean).slice(0,3);
}

function compareTeamsSideBySide(lg,teamA,rawBInput,list){
  const slugsB=parseTeamBSlugs(rawBInput);
  if(slugsB.length<3)return{valid:false,msg:"Introduce 3 slugs separados por coma o una URL con ?team=slug1,slug2,slug3."};
  const teamB=slugsB.map(s=>list.find(p=>p&&String(p.i||"").toLowerCase().replace(/-/g,"_")===s)).filter(Boolean);
  if(teamB.length<3)return{valid:false,msg:"Uno o más Pokémon del Trío B no se encontraron en este formato."};
  const statsOf=team=>{
    const cov=TY.filter(t=>team.flatMap(p=>p.m||[]).some(m=>mx(m.t,[t])>1)).length;
    const wkList=TY.filter(a=>team.filter(p=>mx(a,p.t)>1).length>=2);
    const dust=team.reduce((s,p)=>s+(p.c||0),0);
    const xl=team.filter(p=>p.l>40).length;
    const avgRole=k=>{
      const vals=team.map(p=>p.sc&&p.sc[k]!=null?Number(p.sc[k]):null).filter(n=>n!=null&&Number.isFinite(n));
      return vals.length?(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1).replace(".",","):"–";
    };
    return{cov,wkCount:wkList.length,wkNames:wkList.map(t=>TN[t]||t).join(", ")||"Ninguna",dust,xl,lead:avgRole("inicios"),sw:avgRole("cambios"),cl:avgRole("cerradores")};
  };
  return{valid:true,teamB,a:statsOf(teamA),b:statsOf(teamB)};
}

function team(){
  const lg=$("tleague").value,o=$("res");
  if(LEAGUE_STATE[lg]==="loading"){
    o.innerHTML='<p class="mu" style="margin-top:0">Cargando datos de la liga...</p>';
    return;
  }
  if(LEAGUE_STATE[lg]==="error"){
    o.innerHTML=`<div class="err-box"><p>No se pudieron cargar los datos de esta liga (<code>data/liga_${esc(lg)}.json</code>).</p><button type="button" class="btn-sm" data-retry-league="${esc(lg)}">Reintentar</button></div>`;
    return;
  }
  const list=DATA[lg]||[];
  const resolvedSlots=TEAM_SEL.map((val,slot)=>val!=null?resolveTeamSlotItem(lg,val):null);
  const slotsFilled=resolvedSlots.map((r,slot)=>r?{slot,idx:r.idx,rk:r.rk,mon:r.mon}:null).filter(Boolean);
  const metaResult=resolveMetaTeams(lg,list);

  if(slotsFilled.length===0){
    const leagueName=LEAGUES[lg]?LEAGUES[lg].label:"esta liga";
    const metaBox=renderMetaTeamsBox(metaResult,[],[]);
    o.innerHTML=`<p class="mu" style="margin-top:0">Elige hasta tres Pokémon distintos arriba para recibir sugerencias de compañeros y analizar tu equipo${metaBox?` o carga una de las opciones disponibles para <strong>${esc(leagueName)}</strong>`:""}:</p>${metaBox}`;
    return;
  }
  const uniqueIds=new Set(slotsFilled.map(s=>s.mon.i));
  if(uniqueIds.size<slotsFilled.length){o.innerHTML='<p class="mu" style="margin-top:0">No puedes repetir el mismo Pokémon en el equipo.</p>';return}

  const dexErrHtml=typeof DEX_STATE!=="undefined"&&DEX_STATE==="error"
    ?`<div class="err-box" style="margin-bottom:12px"><p>No se pudo cargar la Pokédex (<code>${esc(typeof DEX_ERROR_DETAIL==="string"&&DEX_ERROR_DETAIL?DEX_ERROR_DETAIL:"data/dex.json")}</code>).</p><button type="button" class="btn-sm" data-retry-dex="1">Reintentar</button></div>`
    :"";
  if(slotsFilled.length<3){
    const partialGrid=TEAM_SEL.map((_,slotPos)=>{
      const found=slotsFilled.find(s=>s.slot===slotPos);
      if(!found){
        return `<article class="box eq-trio-card eq-trio-placeholder"><div class="eq-ph-txt">+ Selecciona Pokémon ${slotPos+1}</div></article>`;
      }
      const mon=found.mon,rkLbl=found.rk?`#${found.rk}`:"Dex",cpMax=calcMaxCpForLeague(mon,lg);
      return `<article class="box eq-trio-card">
        <div class="eq-card-z1"><div class="tm-card-head"><span class="tm-rk">${rkLbl}</span><h3>${esc(mon.n)}</h3></div>${cpMax?`<span class="eq-cp-max">${fmt(cpMax)} PC</span>`:""}</div>
        <div class="eq-card-z2"><div class="pills">${mon.t.map(tpill).join("")}</div>${tagsHtml(mon)}</div>
        <div class="eq-card-z4"><div class="tm-move-row"><span class="tm-lbl">Rápido:</span>${pill(mon.f)}</div><div class="tm-move-row"><span class="tm-lbl">Cargados:</span>${mon.m.map(pill).join("")}</div></div>
      </article>`;
    }).join("");
    const partialSuggest=buildSuggestionsBox(lg,list,slotsFilled,false,[],[]);
    const metaBox=renderMetaTeamsBox(metaResult,[],[]);
    o.innerHTML=`${dexErrHtml}<p class="mu" style="margin-top:0">Has seleccionado <strong>${slotsFilled.length} de 3</strong> Pokémon. Añade ${3-slotsFilled.length} más para ver el análisis completo del trío o elige una de las sugerencias:</p><div class="three eq-trio-grid" style="margin-top:10px">${partialGrid}</div>${partialSuggest}${metaBox}`;
    return;
  }

  const T=slotsFilled.map((sItem,slotPos)=>getTeamMonWithMoves(sItem.mon,slotPos)).filter(Boolean);
  const ids=slotsFilled.map(sItem=>sItem.idx);
  if(T.length<3){o.innerHTML=`${dexErrHtml}<p class="mu" style="margin-top:0">Elige tres Pokémon distintos para ver el análisis.</p>`;return}
  if(DEX_STATE==="idle"||DEX_STATE==="loading"){
    ensureDex().then(()=>{if(!$("view-equipo").hidden&&TEAM_SEL.filter(v=>v!=null).length===3)team()}).catch(()=>{});
  }
  const L=a=>a.map(t=>esc(TN[t]||t)).join(", ");

  const shareBarHtml=`<div class="box share-bar"><span class="mu" style="margin:0"><strong>Compartir equipo:</strong> guarda el enlace directo o exporta una tarjeta visual.</span><div class="share-actions"><button type="button" class="btn-sm" data-copy-team="1">Copiar enlace del equipo</button><button type="button" class="btn-sm" data-download-png="1">Descargar tarjeta PNG</button></div></div>`;

  const eqTypeSvg=t=>`<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="${esc(TC[t]||"#888")}"/></svg>`;
  const eqIconDust='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l1.9 5.8L20 10.5l-4.9 3.6L16.9 20 12 16.5 7.1 20l1.8-5.9L4 10.5l6.1-1.7z"/></svg>';
  const eqIconXl='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9 12h6M12 9v6"/></svg>';
  const eqIconShadow='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>';
  const eqIconRole='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>';

  const memberCards=slotsFilled.map((sItem,slotPos)=>{
    const p=T[slotPos],rkLbl=sItem.rk?`#${sItem.rk}`:"Dex";
    const cpMax=calcMaxCpForLeague(p,lg);
    const er=evaluateMemberEnergyAndRole(p);
    const eptTxt=`${er.ept.toFixed(1).replace(".",",")} E/t`+(er.turnsToFirst>0?` · 1.º en ${er.turnsToFirst}t`:"");
    const costBadge=p.l>40?'<span class="tag gold">XL</span>':(p.c!=null&&p.c<=50000?'<span class="tag ok">≤50k</span>':(p.c?'<span class="tag">'+(p.c/1000)+'k</span>':""));
    const pool=getSpeciesMovePoolFromDex(p.i);
    const fastSel=pool.fast.length>1
      ?`<select class="tm-move-sel" data-team-move="${slotPos}" data-move-kind="f" aria-label="Ataque rápido de ${esc(p.n)}">${pool.fast.map(m=>`<option value="${esc(m.n)}"${p.f&&m.n===p.f.n?" selected":""}>${esc(m.n)}</option>`).join("")}</select>`
      :pill(p.f);
    const chargedSel=pool.charged.length>1&&p.m.length
      ?p.m.map((cm,cIdx)=>`<select class="tm-move-sel" data-team-move="${slotPos}" data-move-kind="c${cIdx}" aria-label="Ataque cargado ${cIdx+1} de ${esc(p.n)}">${pool.charged.map(m=>`<option value="${esc(m.n)}"${cm&&m.n===cm.n?" selected":""}>${esc(m.n)}</option>`).join("")}</select>`).join("")
      :p.m.map(pill).join("");
    return `<article class="box eq-trio-card">
      <div class="eq-card-z1">
        <div class="tm-card-head"><span class="tm-rk">${rkLbl}</span><h3>${esc(p.n)}</h3></div>
        ${cpMax?`<span class="eq-cp-max">${fmt(cpMax)} PC</span>`:""}
      </div>
      <div class="eq-card-z2"><div class="pills">${p.t.map(tpill).join("")}</div>${costBadge}${tagsHtml(p)}</div>
      <div class="eq-card-z3"><span class="tag ok">${esc(er.primaryRole)}</span><span class="eq-rhythm">${esc(eptTxt)}</span></div>
      <div class="eq-card-z4">
        <div class="eq-move-line">${p.f?eqTypeSvg(p.f.t):""}<span class="tm-lbl">Rápido:</span>${fastSel}</div>
        <div class="eq-move-line">${p.m[0]?eqTypeSvg(p.m[0].t):""}<span class="tm-lbl">Cargados:</span><div class="eq-charged-wrap">${chargedSel}</div></div>
      </div>
    </article>`;
  }).join("");

  const fastMoves=T.map(p=>p.f).filter(Boolean);
  const mv=T.flatMap(p=>p.m);
  const covFast=TY.filter(t=>fastMoves.some(m=>mx(m.t,[t])>1));
  const covCharged=TY.filter(t=>mv.some(m=>mx(m.t,[t])>1));
  const covTotalSet=new Set([...covFast,...covCharged]);
  const covCount=covTotalSet.size;
  const covGrade=covCount>=15?"Excelente (A)":covCount>=12?"Muy buena (B)":covCount>=9?"Mejorable (C)":"Baja (D)";
  const covPct=Math.round((covCount/18)*100);
  const covGridHtml=`<div class="eq-cov-grid">${TY.map(t=>`<span class="eq-cov-pill ${covTotalSet.has(t)?"is-covered":"is-missing"}">${eqTypeSvg(t)}<span>${esc((TN[t]||t).slice(0,5))}</span></span>`).join("")}</div>`;
  const covBarHtml=`<div class="eq-cov-bar-row"><strong>${covGrade}</strong><span>${covCount}/18</span></div><div class="iv-bar" aria-hidden="true" style="margin:4px 0 8px"><span class="${covCount>=14?"top":""}" style="width:${covPct}%"></span></div>`;
  const resAll=TY.filter(t=>mv.length&&mv.every(m=>mx(m.t,[t])<1));
  const resDual=DUAL_META.filter(d=>!resAll.includes(d[0])&&!resAll.includes(d[1])&&mv.length&&mv.every(m=>mx(m.t,d)<1)).map(d=>esc(tn(d)));

  const wk=TY.filter(a=>T.filter(p=>mx(a,p.t)>1).length>=2);
  const wkPills=wk.map(a=>{
    const maxM=Math.max(...T.map(p=>mx(a,p.t)));
    const mLbl=maxM>=2.5?"×2,56":"×1,6";
    return `<span class="eq-def-pill is-wk">${eqTypeSvg(a)}${esc(TN[a]||a)} <strong>${mLbl}</strong></span>`;
  }).join("");
  const dbl=T.flatMap(p=>TY.filter(a=>isDoubleWeak(mx(a,p.t))).map(a=>`${esc(p.n)} (${DOUBLE_WEAK_LABEL} a ${esc(TN[a]||a)})`));
  const resDef=TY.filter(a=>T.filter(p=>mx(a,p.t)<1).length>=2);
  const resPills=resDef.map(a=>`<span class="eq-def-pill is-res">${eqTypeSvg(a)}${esc(TN[a]||a)}</span>`).join("");

  const rLead=bestRole(T,"inicios"),rSwitch=bestRole(T,"cambios"),rCloser=bestRole(T,"cerradores");
  const hasCompleteRoles=Boolean(rLead&&rSwitch&&rCloser);
  const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  let bestPerm=null,bestPermSum=-Infinity;
  if(hasCompleteRoles){
    perms.forEach(pm=>{
      const s0=T[pm[0]].sc&&T[pm[0]].sc.inicios!=null&&Number.isFinite(Number(T[pm[0]].sc.inicios))?Number(T[pm[0]].sc.inicios):0;
      const s1=T[pm[1]].sc&&T[pm[1]].sc.cambios!=null&&Number.isFinite(Number(T[pm[1]].sc.cambios))?Number(T[pm[1]].sc.cambios):0;
      const s2=T[pm[2]].sc&&T[pm[2]].sc.cerradores!=null&&Number.isFinite(Number(T[pm[2]].sc.cerradores))?Number(T[pm[2]].sc.cerradores):0;
      const sum=s0+s1+s2;
      if(sum>bestPermSum){bestPermSum=sum;bestPerm=pm}
    });
  }
  const hasOverlap=hasCompleteRoles&&new Set([rLead.p.i,rSwitch.p.i,rCloser.p.i]).size<3;
  const safeSwapBest=pickDeterministicSafeSwap(T);
  const structureLbl=wk.length===1?"Sinergia ABB":"Balanceado";
  let rolesBody="";
  if(hasCompleteRoles){
    rolesBody=`<ul class="eq-role-list">
      <li>${eqIconRole}<span><strong>Inicio (Lead):</strong> ${esc(rLead.p.n)} (${esc(String(rLead.val))})</span></li>
      <li class="is-safe-win">${eqIconRole}<span><strong>Cambio seguro (Safe Swap):</strong> ${esc(safeSwapBest?safeSwapBest.p.n:rSwitch.p.n)} (${esc(String(safeSwapBest?safeSwapBest.swScore:rSwitch.val))})</span></li>
      <li>${eqIconRole}<span><strong>Cerrador (Closer):</strong> ${esc(rCloser.p.n)} (${esc(String(rCloser.val))})</span></li>
    </ul>${hasOverlap&&bestPerm?`<p class="mu" style="margin:6px 0 0">Orden sugerido: Inicio <strong>${esc(T[bestPerm[0]].n)}</strong> · Cambio <strong>${esc(T[bestPerm[1]].n)}</strong> · Cerrador <strong>${esc(T[bestPerm[2]].n)}</strong>.</p>`:""}`;
  }else{
    const est=estimateHeuristicRoles(T);
    if(est){
      rolesBody=`<p style="margin-bottom:6px"><span class="tag gold">Estimación heurística</span></p><ul class="eq-role-list"><li>${eqIconRole}<span><strong>Inicio (Lead):</strong> ${esc(est.lead.n)}</span></li><li class="is-safe-win">${eqIconRole}<span><strong>Cambio seguro (Safe Swap):</strong> ${esc(safeSwapBest?safeSwapBest.p.n:est.sw.n)}</span></li><li>${eqIconRole}<span><strong>Cerrador (Closer):</strong> ${esc(est.closer.n)}</span></li></ul>`;
    }else{
      rolesBody='<p class="mu">Roles no disponibles en esta liga.</p>';
    }
  }

  const safeSwapNote=safeSwapBest?`<p class="mu" style="margin-top:6px"><strong>Cambio seguro recomendado:</strong> ${esc(safeSwapBest.p.n)} (Cambios: ${esc(String(safeSwapBest.swScore))}, ${safeSwapBest.wkCount} debilidades, ${safeSwapBest.ept.toFixed(1).replace(".",",")} E/t).</p>`:"";
  const cost=T.reduce((s,p)=>s+(p.c||0),0);
  const noCost=T.some(p=>p.c==null);
  const xlList=T.filter(p=>p.l>40);
  const shList=T.filter(p=>p.i.endsWith("_shadow"));

  const summaryGrid=`<div class="team-summary" style="margin-top:12px">
    <div class="box"><h3>Cobertura ofensiva diferenciada</h3>${covBarHtml}${covGridHtml}<p style="margin-top:8px"><strong>Ataques rápidos:</strong> ${covFast.length}/18 (${L(covFast)||"ninguno"}).</p><p><strong>Ataques cargados:</strong> ${covCharged.length}/18 (${L(covCharged)||"ninguno"}).</p><p>${resAll.length?"Tipos que resisten todos tus cargados: <strong>"+L(resAll)+"</strong>.":"Ningún tipo puro resiste todos tus cargados."}</p>${resDual.length?"<p>Combinaciones dobles: <strong>"+resDual.join(", ")+"</strong>.</p>":""}</div>
    <div class="box"><h3>Perfil defensivo (debilidades y núcleos)</h3><p><strong>Debilidades compartidas:</strong></p><div class="pills" style="margin:6px 0">${wkPills||'<span class="mu">Sin debilidades compartidas.</span>'}</div>${wk.length?`<div class="pills" style="margin:6px 0">${wk.map(t=>`<button type="button" class="btn-sm" data-open-threat-type="${esc(t)}">Analizar amenaza ${esc(TN[t]||t)} →</button>`).join("")}</div>`:""}<p>${dbl.length?"Debilidades dobles: <strong>"+dbl.join(", ")+"</strong>.":"Sin debilidades dobles (×2,56)."}</p><p style="margin-top:6px"><strong>Resistencias compartidas:</strong></p><div class="pills" style="margin:4px 0">${resPills||'<span class="mu">Sin resistencias compartidas.</span>'}</div></div>
    <div class="box"><h3>Roles y cambio seguro <span class="tag">${structureLbl}</span></h3>${rolesBody}${safeSwapNote}</div>
    <div class="box"><h3>Coste de construcción</h3><div class="eq-cost-rows"><div class="eq-cost-row"><span>${eqIconDust} Polvos Estelares</span><strong>${fmt(cost)}${noCost?" *":""}</strong></div><div class="eq-cost-row"><span>${eqIconXl} Pokémon con Caramelos XL</span><strong>${xlList.length} de 3</strong></div><div class="eq-cost-row"><span>${eqIconShadow} Pokémon Oscuros</span><strong>${shList.length} de 3${shList.length?" (+20 %)":" "}</strong></div></div></div>
  </div>`;

  const threats=analyzeTeamThreats1v1(T,list).slice(0,8);
  const unansweredCount=threats.filter(t=>t.unanswered).length;

  const suggestHtml=buildSuggestionsBox(lg,list,slotsFilled,true,T,wk);

  const metaHtml=renderMetaTeamsBox(metaResult,T,ids);

  const typeRows=TY.map(t=>{
    const cells=T.map(p=>{
      const[txt,cls]=fmtMx(mx(t,p.t));
      return `<td><span class="mx-badge ${cls}">${txt}</span></td>`;
    }).join("");
    const wkC=T.filter(p=>mx(t,p.t)>1).length;
    const resC=T.filter(p=>mx(t,p.t)<1).length;
    const bal=[];
    if(resC)bal.push(`${resC} res`);
    if(wkC)bal.push(`${wkC} déb`);
    return `<tr><td>${tpill(t)}</td>${cells}<td class="mu" style="font-size:.82rem">${bal.length?bal.join(" · "):"Neutro"}</td></tr>`;
  }).join("");

  const matrixHtml=`<details class="box"><summary><strong>Ver tabla completa de debilidades y resistencias (18 tipos)</strong></summary><div class="tw"><table class="mx-table"><thead><tr><th>Tipo atacante</th>${T.map(p=>`<th>${esc(p.n)}</th>`).join("")}<th>Balance</th></tr></thead><tbody>${typeRows}</tbody></table></div></details>`;

  const energyPanelHtml=renderTeamEnergyPanel(T);
  const cmpBRes=TEAM_B_INPUT?compareTeamsSideBySide(lg,T,TEAM_B_INPUT,list):null;
  let cmpBBody='<p class="mu">Pega 3 slugs (ej. <code>azumarill,stunfisk_galarian,altaria</code>) o una URL con <code>?team=...</code> para comparar.</p>';
  if(cmpBRes){
    if(!cmpBRes.valid)cmpBBody=`<p class="warn">${esc(cmpBRes.msg)}</p>`;
    else cmpBBody=`<div class="tw"><table><thead><tr><th>Métrica</th><th>Trío A (${T.map(p=>esc(p.n)).join(" / ")})</th><th>Trío B (${cmpBRes.teamB.map(p=>esc(p.n)).join(" / ")})</th></tr></thead><tbody>
      <tr><td>Tipos ofensivos cubiertos</td><td><strong>${cmpBRes.a.cov}/18</strong></td><td><strong>${cmpBRes.b.cov}/18</strong></td></tr>
      <tr><td>Debilidades compartidas</td><td>${cmpBRes.a.wkCount} (${esc(cmpBRes.a.wkNames)})</td><td>${cmpBRes.b.wkCount} (${esc(cmpBRes.b.wkNames)})</td></tr>
      <tr><td>Coste Polvos / XL</td><td>${fmt(cmpBRes.a.dust)} · ${cmpBRes.a.xl}/3 XL</td><td>${fmt(cmpBRes.b.dust)} · ${cmpBRes.b.xl}/3 XL</td></tr>
      <tr><td>Media Inicio / Cambio / Cerrador</td><td>${cmpBRes.a.lead} / ${cmpBRes.a.sw} / ${cmpBRes.a.cl}</td><td>${cmpBRes.b.lead} / ${cmpBRes.b.sw} / ${cmpBRes.b.cl}</td></tr>
    </tbody></table></div>`;
  }
  const teamCompareHtml=`<details class="box" id="team-b-compare"${TEAM_B_INPUT?" open":""}><summary><strong>Comparar contra otro equipo (Trío B)</strong></summary><div class="ctl" style="margin-top:8px"><input type="search" id="team-b-input" value="${esc(TEAM_B_INPUT)}" placeholder="azumarill,stunfisk_galarian,altaria o URL ?team=..." aria-label="Trío B a comparar"><button type="button" class="btn-sm" data-compare-team-b="1">Comparar</button></div>${cmpBBody}</details>`;

  o.innerHTML=`${dexErrHtml}${shareBarHtml}<div class="three eq-trio-grid">${memberCards}</div>${energyPanelHtml}${summaryGrid}<div id="team-threats-mount"></div>${suggestHtml}${metaHtml}${teamCompareHtml}${matrixHtml}`;

  const threatsMount=$("team-threats-mount");
  if(threatsMount){
    const det=domEl("details",{className:"box",open:unansweredCount>0});
    const sum=domEl("summary",{},
      domEl("strong",{text:`Análisis de amenazas 1v1 del Top 30 (${threats.length})`}),
      unansweredCount>0?domEl("span",{className:"tag red",style:{marginLeft:"8px"},text:`${unansweredCount} sin respuesta (0/3)`}):null
    );
    const intro=domEl("p",{className:"mu",text:"Cruce 1v1 frente a amenazas principales del formato usando puntuaciones de PvPoke (rating > 500 = victoria; < 500 = derrota) con respaldo por tipos y movimientos cuando no hay dato precalculado."});
    det.appendChild(sum);
    det.appendChild(intro);
    if(!threats.length){
      det.appendChild(domEl("p",{className:"mu",text:"No se detectaron amenazas críticas sin respuesta dentro del Top 30 de esta liga."}));
    }else{
      const listWrap=domEl("div",{className:"threat-list"});
      threats.forEach(item=>{
        const winNames=item.winners.map(w=>w.rating!=null?`${w.myMon.n} (${w.rating})`:w.myMon.n);
        const loseNames=item.losers.map(l=>l.rating!=null?`${l.myMon.n} (${l.rating})`:l.myMon.n);
        const statusBadge=item.unanswered
          ?domEl("span",{className:"tag red",text:"Sin respuesta (0 respuestas)"})
          :domEl("span",{className:"tag gold",text:`${item.winners.length}/3 le ganan`});
        const itemEl=domEl("div",{className:item.unanswered?"threat-item is-unanswered":"threat-item"},
          domEl("div",{className:"threat-top"},
            domEl("div",{className:"pills"},
              domEl("span",{className:"tm-rk",text:`#${item.rk}`}),
              domEl("strong",{text:item.p.n}),
              domEl("span",{className:"mu",style:{margin:"0"},text:`(${tn(item.p.t)})`})
            ),
            statusBadge
          ),
          domEl("p",{className:"mu",style:{margin:"0"},text:`Le ganan (>500): ${winNames.length?winNames.join(", "):"ninguno"}`}),
          domEl("p",{className:"mu",style:{margin:"0"},text:`Pierden (<500): ${loseNames.length?loseNames.join(", "):"ninguno"}`})
        );
        listWrap.appendChild(itemEl);
      });
      det.appendChild(listWrap);
    }
    threatsMount.replaceChildren(det);
  }
  if(SUG_COMPARE&&SUG_COMPARE.slot!=null&&SUG_COMPARE.idx!=null){
    renderReplacementComparePanel(SUG_COMPARE.slot,SUG_COMPARE.idx);
  }
}

/* CALCULADORA DE TIPOS CONECTADA A RANKINGS */
let TYPES_LEAGUE="super";
let TYPES_MODE="def";
let TYPES_COMPARE_OPEN=false;
let TYPES_SPECIES_CMP=["","",""];
let TYPES_SPECIES_CMP_OPEN=false;
let TYPES_OPEN_LEAGUES_PROMISE=null;

function ensureOpenLeaguesForTypes(){
  if(TYPES_OPEN_LEAGUES_PROMISE)return TYPES_OPEN_LEAGUES_PROMISE;
  const tasks=[];
  if(typeof ensureLeague==="function"){
    ["super","ultra","master"].forEach(k=>{
      if(typeof LEAGUE_STATE!=="undefined"&&LEAGUE_STATE[k]!=="ready"){
        tasks.push(ensureLeague(k).catch(()=>null));
      }
    });
  }
  if(typeof ensureDex==="function"&&typeof DEX_STATE!=="undefined"&&DEX_STATE!=="ready"){
    tasks.push(ensureDex().catch(()=>null));
  }
  TYPES_OPEN_LEAGUES_PROMISE=Promise.all(tasks).then(()=>{
    if(typeof $==="function"&&$("view-tipos")&&!$("view-tipos").hidden){
      renderTypes();
    }
  });
  return TYPES_OPEN_LEAGUES_PROMISE;
}

function hasStaticPokemonPage(sid){
  if(!sid||typeof DEX==="undefined"||!Array.isArray(DEX))return false;
  const baseSid=String(sid).replace(/(?:_shadow|-shadow)$/,"");
  const row=DEX.find(r=>Array.isArray(r)&&(r[0]===sid||r[0]===baseSid));
  return Boolean(row&&row[8]===1);
}

function resolveDexSpeciesForTypes(query){
  const q=String(query||"").trim();
  if(!q||typeof DEX==="undefined"||!Array.isArray(DEX))return null;
  const low=q.toLowerCase();
  const nq=typeof norm==="function"?norm(q):low;
  return DEX.find(r=>Array.isArray(r)&&(String(r[0]).toLowerCase()===low||String(r[1]).toLowerCase()===low))
    ||DEX.find(r=>Array.isArray(r)&&((typeof norm==="function"?norm(r[1]):String(r[1]).toLowerCase()).includes(nq)||String(r[0]).toLowerCase().includes(low)))
    ||null;
}

function getFeaturedPvpByTypes(mode,combo){
  const isAtk=mode==="atk";
  const openLgs=[["super","Super"],["ultra","Ultra"],["master","Master"]];
  const byBase=new Map();
  openLgs.forEach(([lgKey,lgLbl])=>{
    const list=typeof getRankedList==="function"?getRankedList(lgKey,"general"):[];
    list.forEach(({p,rk})=>{
      if(!p||!Array.isArray(p.t))return;
      const matches=isAtk
        ?combo.some(ct=>mx(ct,p.t)<1)
        :(p.t.length===combo.length&&combo.every(ct=>p.t.includes(ct)));
      if(!matches)return;
      const baseId=String(p.i).replace(/(?:_shadow|-shadow)$/,"");
      if(!byBase.has(baseId)){
        byBase.set(baseId,{p,bestRk:rk,bestLg:lgKey,ranks:{}});
      }
      const entry=byBase.get(baseId);
      if(!entry.ranks[lgKey]||rk<entry.ranks[lgKey]){
        entry.ranks[lgKey]={rk,lbl:lgLbl};
      }
      if(rk<entry.bestRk){
        entry.bestRk=rk;
        entry.bestLg=lgKey;
        entry.p=p;
      }
    });
  });
  return Array.from(byBase.values())
    .sort((a,b)=>a.bestRk-b.bestRk)
    .slice(0,8);
}

function compareSpeciesDefense(speciesList){
  const valid=speciesList
    .map(q=>resolveDexSpeciesForTypes(q))
    .filter(Boolean)
    .slice(0,3);
  if(valid.length<2)return null;
  const rows=TY.map(atkType=>({
    atkType,
    cells:valid.map(row=>{
      const types=Array.isArray(row[6])&&row[6].length?row[6]:["normal"];
      const mult=mx(atkType,types);
      return{mult,info:classifyTypeMultiplier(mult)};
    })
  }));
  return{species:valid,rows};
}

function typeDomEl(tag,props={},...children){
  const node=document.createElement(tag);
  if(props&&typeof props==="object"){
    Object.entries(props).forEach(([k,v])=>{
      if(v==null||v===false)return;
      if(k==="className")node.className=String(v);
      else if(k==="text")node.textContent=String(v);
      else if(k==="dataset"&&typeof v==="object"){
        Object.entries(v).forEach(([dk,dv])=>{if(dv!=null)node.dataset[dk]=String(dv)});
      }else if(k==="style"&&typeof v==="object"){
        Object.assign(node.style,v);
      }else if(k==="open"||k==="hidden"||k==="disabled"||k==="checked"){
        node[k]=Boolean(v);
      }else{
        node.setAttribute(k,String(v));
      }
    });
  }
  children.flat(Infinity).forEach(ch=>{
    if(ch==null||ch===false)return;
    node.appendChild(typeof ch==="string"||typeof ch==="number"?document.createTextNode(String(ch)):ch);
  });
  return node;
}

function classifyTypeMultiplier(m){
  if(m>=2.55){
    return{key:"dblWk",multText:"×2,56",label:"Debilidad doble",tagCls:"red",groupCls:"tg-dbl-wk"};
  }
  if(m>1.05){
    return{key:"wk",multText:"×1,60",label:"Debilidad",tagCls:"red",groupCls:"tg-wk"};
  }
  if(m>=0.99){
    return{key:"neu",multText:"×1,00",label:"Neutro",tagCls:"",groupCls:"tg-neu"};
  }
  if(m>=0.5){
    return{key:"res",multText:"×0,625",label:"Resistencia",tagCls:"ok",groupCls:"tg-res"};
  }
  if(m>=0.3){
    return{key:"dblRes",multText:"×0,39",label:"Resistencia doble / Inmunidad en saga principal",tagCls:"ok",groupCls:"tg-dbl-res"};
  }
  return{key:"trpRes",multText:"×0,24",label:"Resistencia triple",tagCls:"ok",groupCls:"tg-trp-res"};
}

function normalizeTypePair(t1,t2){
  const a=TY.includes(t1)?t1:TY[0];
  const b=(t2&&t2!==a&&TY.includes(t2))?t2:"";
  return b?[a,b]:[a];
}

function evaluateTypeProfile(mode,t1,t2){
  const isAtk=mode==="atk";
  const combo=normalizeTypePair(t1,t2);
  const defs=[
    {key:"dblWk",title:"Debilidad doble",multText:"×2,56",label:"Debilidad doble",cls:"tg-dbl-wk",tagCls:"red"},
    {key:"wk",title:isAtk?"Súper efectivo":"Debilidad",multText:"×1,60",label:isAtk?"Súper efectivo":"Debilidad",cls:"tg-wk",tagCls:"red"},
    {key:"neu",title:"Daño neutro",multText:"×1,00",label:"Neutro",cls:"tg-neu",tagCls:""},
    {key:"res",title:"Resistencia",multText:"×0,625",label:"Resistencia",cls:"tg-res",tagCls:"ok"},
    {key:"dblRes",title:"Resistencia doble / Inmunidad en saga principal",multText:"×0,39",label:"Resistencia doble / Inmunidad en saga principal",cls:"tg-dbl-res",tagCls:"ok"},
    {key:"trpRes",title:"Resistencia triple",multText:"×0,24",label:"Resistencia triple",cls:"tg-trp-res",tagCls:"ok"}
  ];
  const groupsByKey=Object.fromEntries(defs.map(d=>[d.key,{...d,types:[]}]));

  const perType={};
  TY.forEach(target=>{
    let m;
    if(isAtk){
      m=combo.length===2?Math.max(mx(combo[0],[target]),mx(combo[1],[target])):mx(combo[0],[target]);
    }else{
      m=mx(target,combo);
    }
    const info=classifyTypeMultiplier(m);
    perType[target]={m,info};
    groupsByKey[info.key].types.push(target);
  });

  const groups=defs
    .filter(d=>{
      if(isAtk&&d.key==="dblWk")return false;
      if(d.key==="trpRes"&&groupsByKey[d.key].types.length===0)return false;
      return true;
    })
    .map(d=>groupsByKey[d.key]);

  const fmtNames=arr=>arr.map(t=>TN[t]||t).join(", ");
  let summaryText="";
  if(isAtk){
    const hitCount=groupsByKey.wk.types.length;
    const resistedAll=[...groupsByKey.res.types,...groupsByKey.dblRes.types,...groupsByKey.trpRes.types];
    summaryText=`Con ${tn(combo)} en ataque golpeas súper efectivo (×1,60) a ${hitCount} de 18 tipos.`
      +(resistedAll.length?` Pierdes eficacia frente a ${fmtNames(resistedAll)}.`:" Ningún tipo resiste esta combinación.");
  }else{
    const parts=[];
    if(groupsByKey.dblWk.types.length){
      parts.push(`sufre debilidad doble (×2,56) ante ${fmtNames(groupsByKey.dblWk.types)}`);
    }else{
      parts.push("no tiene debilidades dobles (×2,56)");
    }
    if(groupsByKey.trpRes.types.length){
      parts.push(`logra resistencia triple (×0,24) ante ${fmtNames(groupsByKey.trpRes.types)}`);
    }
    if(groupsByKey.dblRes.types.length){
      parts.push(`convierte en resistencia doble (×0,39) a ${fmtNames(groupsByKey.dblRes.types)}`);
    }
    const totalRes=groupsByKey.res.types.length+groupsByKey.dblRes.types.length+groupsByKey.trpRes.types.length;
    const totalWk=groupsByKey.wk.types.length+groupsByKey.dblWk.types.length;
    summaryText=`La combinación ${tn(combo)} ${parts.join(" y ")} (balance total: ${totalRes} resistencias frente a ${totalWk} debilidades).`;
  }

  return{mode:isAtk?"atk":"def",combo,groups,perType,summaryText};
}

function compareTypeCombinations(mode,comboA,comboB){
  const profA=evaluateTypeProfile(mode,comboA[0],comboA[1]);
  const profB=evaluateTypeProfile(mode,comboB[0],comboB[1]);
  const diffs=[];
  TY.forEach(t=>{
    const a=profA.perType[t];
    const b=profB.perType[t];
    if(Math.abs(a.m-b.m)>1e-6){
      diffs.push({
        type:t,
        multA:a.m,
        infoA:a.info,
        multB:b.m,
        infoB:b.info
      });
    }
  });
  return{profA,profB,diffs};
}

function buildTypePillNode(t){
  const dot=typeDomEl("i",{style:{background:TC[t]||"#888"}});
  return typeDomEl("span",{className:"pill"},dot,TN[t]||t);
}

function fillTypeSelect(selectEl,items,defaultVal){
  if(!selectEl)return;
  selectEl.replaceChildren(...items.map(item=>typeDomEl("option",{value:item.value,text:item.label})));
  if(defaultVal!==undefined)selectEl.value=defaultVal;
}

function initTypeSelectors(){
  const baseOpts=TY.map(t=>({value:t,label:TN[t]||t}));
  fillTypeSelect($("ty1"),baseOpts,"water");
  syncType2Options();
  if($("ty2"))$("ty2").value="ground";

  fillTypeSelect($("tyb1"),baseOpts,"steel");
  syncCompareType2Options();
  if($("tyb2"))$("tyb2").value="fairy";
}

function syncType2Options(t1Id="ty1",t2Id="ty2"){
  const el1=$(t1Id),el2=$(t2Id);
  if(!el1||!el2)return;
  const t1=el1.value,prev=el2.value;
  const opts=[{value:"",label:"Ninguno (Monotipo)"}]
    .concat(TY.filter(t=>t!==t1).map(t=>({value:t,label:TN[t]||t})));
  fillTypeSelect(el2,opts,prev&&prev!==t1?prev:"");
}

function syncCompareType2Options(){
  syncType2Options("tyb1","tyb2");
}

function renderTypes(){
  const t1=$("ty1")?$("ty1").value:"water";
  const t2=$("ty2")?$("ty2").value:"";
  const isAtk=TYPES_MODE==="atk";
  if($("ty2"))$("ty2").disabled=false;

  const btnDef=$("types-mode-def"),btnAtk=$("types-mode-atk"),btnCmp=$("types-compare-toggle"),cmpCtl=$("types-compare-ctl");
  if(btnDef)btnDef.setAttribute("aria-pressed",!isAtk?"true":"false");
  if(btnAtk)btnAtk.setAttribute("aria-pressed",isAtk?"true":"false");
  if(btnCmp)btnCmp.setAttribute("aria-pressed",TYPES_COMPARE_OPEN?"true":"false");
  if(cmpCtl)cmpCtl.hidden=!TYPES_COMPARE_OPEN;

  const profile=evaluateTypeProfile(TYPES_MODE,t1,t2);
  const combo=profile.combo;

  const resEl=$("types-res");
  if(!resEl)return;
  const nodes=[];

  const hasSavedTeam=TEAM_SEL.some(v=>v!=null);
  const modeActions=typeDomEl("div",{style:{display:"flex",flexWrap:"wrap",gap:"8px",alignItems:"center"}},
    hasSavedTeam?typeDomEl("a",{href:"#equipo",className:"btn-sm",style:{textDecoration:"none"},text:"← Volver al equipo"}):null,
    typeDomEl("button",{type:"button",className:"btn-sm",dataset:{toggleTypesMode:"1"},text:isAtk?"Cambiar a modo Defensa":"Cambiar a modo Ataque"})
  );
  const headerTitle=isAtk
    ?typeDomEl("div",{},typeDomEl("strong",{text:"Modo Ataque (ofensivo): "}),tn(combo)," ",typeDomEl("span",{className:"tag red",text:"Ofensivo"}))
    :typeDomEl("div",{},typeDomEl("strong",{text:"Modo Defensa (defensor): "}),tn(combo));

  nodes.push(typeDomEl("div",{className:"box",style:{margin:"0 0 12px",padding:"12px 16px",display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"8px 14px"}},
    headerTitle,
    typeDomEl("div",{className:"pills",style:{margin:"0"}},combo.map(buildTypePillNode),modeActions)
  ));

  nodes.push(typeDomEl("div",{className:"box type-summary"},
    typeDomEl("p",{style:{margin:"0 0 4px"},text:profile.summaryText}),
    typeDomEl("p",{className:"mu type-note",text:"Nota de Pokémon GO: no existe daño ×0; las inmunidades de la saga principal equivalen a resistencia doble (0,625² ≈ ×0,39)."})
  ));

  const gridChildren=profile.groups.map(g=>{
    const body=g.types.length
      ?typeDomEl("div",{className:"pills"},g.types.map(buildTypePillNode))
      :typeDomEl("p",{className:"mu",style:{margin:"0"},text:"Ningún tipo"});
    return typeDomEl("div",{className:`type-group ${g.cls}`},
      typeDomEl("div",{className:"type-group-head"},
        typeDomEl("h3",{text:`${g.title} (${g.types.length})`}),
        typeDomEl("span",{className:`tag ${g.tagCls}`,text:g.multText})
      ),
      body
    );
  });
  nodes.push(typeDomEl("div",{className:"type-grid"},gridChildren));

  if(TYPES_COMPARE_OPEN){
    const tb1=$("tyb1")?$("tyb1").value:"steel";
    const tb2=$("tyb2")?$("tyb2").value:"";
    const cmp=compareTypeCombinations(TYPES_MODE,combo,[tb1,tb2]);
    const cmpBox=typeDomEl("div",{className:"box type-compare-box"});
    cmpBox.appendChild(typeDomEl("h3",{text:`Comparativa diferencial (${tn(cmp.profA.combo)} vs. ${tn(cmp.profB.combo)})`}));
    if(!cmp.diffs.length){
      cmpBox.appendChild(typeDomEl("p",{className:"mu",text:"Ambas combinaciones tienen exactamente los mismos multiplicadores en los 18 tipos."}));
    }else{
      cmpBox.appendChild(typeDomEl("p",{className:"mu",text:`Se muestran únicamente los ${cmp.diffs.length} tipos cuyo multiplicador cambia entre A y B:`}));
      const tbody=typeDomEl("tbody");
      cmp.diffs.forEach(d=>{
        const cellA=typeDomEl("td",{},
          typeDomEl("span",{className:`tag ${d.infoA.tagCls}`,text:`${d.infoA.multText} · ${d.infoA.label}`})
        );
        const cellB=typeDomEl("td",{},
          typeDomEl("span",{className:`tag ${d.infoB.tagCls}`,text:`${d.infoB.multText} · ${d.infoB.label}`})
        );
        tbody.appendChild(typeDomEl("tr",{},
          typeDomEl("td",{},buildTypePillNode(d.type)),
          cellA,
          cellB
        ));
      });
      const tbl=typeDomEl("table",{className:"type-diff-table"},
        typeDomEl("thead",{},
          typeDomEl("tr",{},
            typeDomEl("th",{text:isAtk?"Tipo defensor":"Tipo atacante"}),
            typeDomEl("th",{text:`A: ${tn(cmp.profA.combo)}`}),
            typeDomEl("th",{text:`B: ${tn(cmp.profB.combo)}`})
          )
        ),
        tbody
      );
      cmpBox.appendChild(typeDomEl("div",{className:"tw"},tbl));
    }
    nodes.push(cmpBox);
  }

  const lg=TYPES_LEAGUE;
  const quickLeagues=[
    {k:"super",label:"Super"},
    {k:"ultra",label:"Ultra"},
    {k:"master",label:"Master"}
  ];
  if(lg&&!quickLeagues.some(item=>item.k===lg)&&LEAGUES[lg]){
    quickLeagues.push({k:lg,label:LEAGUES[lg].short||LEAGUES[lg].label||lg});
  }
  const leagueBtns=quickLeagues.map(item=>typeDomEl("button",{
    type:"button",
    className:"flt-btn",
    dataset:{typeLg:item.k},
    "aria-pressed":lg===item.k?"true":"false",
    text:item.label
  }));

  let topBodyNode;
  if(LEAGUE_STATE[lg]==="loading"){
    topBodyNode=typeDomEl("p",{className:"mu",text:"Cargando ranking de la liga..."});
  }else if(LEAGUE_STATE[lg]==="error"){
    topBodyNode=typeDomEl("div",{className:"err-box"},
      typeDomEl("p",{},"No se pudieron cargar los datos de esta liga (",typeDomEl("code",{text:`data/liga_${lg}.json`}),")."),
      typeDomEl("button",{type:"button",className:"btn-sm",dataset:{retryLeague:lg},text:"Reintentar"})
    );
  }else{
    const featured=getFeaturedPvpByTypes(TYPES_MODE,combo);
    if(featured.length){
      topBodyNode=typeDomEl("div",{className:"type-top-list"},featured.map(({p,bestRk,bestLg,ranks})=>{
        const prof=evaluateTypeProfile("def",p.t[0],p.t[1]||"");
        const dblWks=prof.groups.find(g=>g.key==="dblWk")?.types||[];
        const resList=[
          ...(prof.groups.find(g=>g.key==="trpRes")?.types||[]),
          ...(prof.groups.find(g=>g.key==="dblRes")?.types||[]),
          ...(prof.groups.find(g=>g.key==="res")?.types||[])
        ].slice(0,4);
        const rankBadges=Object.entries(ranks).map(([k,v])=>typeDomEl("span",{className:"tag",text:`${v.lbl} #${v.rk}`}));
        const baseId=String(p.i).replace(/(?:_shadow|-shadow)$/,"");
        const canLinkStatic=hasStaticPokemonPage(baseId);
        const rkHref=resolveSiteHref(`#ranking-${encodeURIComponent(bestLg)}?q=${encodeURIComponent(p.n)}&species=${encodeURIComponent(p.i)}`);
        const actionRow=typeDomEl("div",{className:"tp-item-actions"},
          canLinkStatic?typeDomEl("a",{href:resolveSiteHref(`/pokemon/${encodeURIComponent(baseId)}/`),className:"btn-sm",style:{textDecoration:"none"},text:"Ficha PvP →"}):null,
          typeDomEl("a",{href:rkHref,className:"btn-sm",style:{textDecoration:"none"},text:"Ver en Ranking →"})
        );
        return typeDomEl("div",{className:"type-top-item"},
          typeDomEl("div",{className:"type-top-info"},
            typeDomEl("div",{className:"pills"},
              typeDomEl("span",{className:"tm-rk",text:`#${bestRk}`}),
              typeDomEl("strong",{text:p.n}),
              p.t.map(buildTypePillNode),
              rankBadges
            ),
            typeDomEl("p",{className:"mu",style:{marginTop:"4px"}},
              "Resiste: ",typeDomEl("strong",{text:resList.length?resList.map(t=>TN[t]||t).join(", "):"ninguno"}),
              dblWks.length?` · Débil ×2,56 a ${dblWks.map(t=>TN[t]||t).join(", ")}`:" · Sin debilidad ×2,56"
            )
          ),
          actionRow
        );
      }));
    }else{
      const lgLabel=(LEAGUES[lg]&&LEAGUES[lg].label)||lg;
      topBodyNode=typeDomEl("p",{className:"mu",text:isAtk
        ?`No hay Pokémon en los datos cargados de ${lgLabel} que resistan ataques de ${tn(combo)}.`
        :`No hay Pokémon en los datos cargados de ${lgLabel} con la combinación exacta ${tn(combo)}.`
      });
    }
  }

  const pvpBox=typeDomEl("div",{className:"box",style:{marginTop:"16px"}},
    typeDomEl("div",{style:{display:"flex",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:"10px 16px"}},
      typeDomEl("div",{},
        typeDomEl("h3",{style:{margin:"0"},text:isAtk?`Top 8 Pokémon PvP que resisten ${tn(combo)}`:`Top 8 Pokémon destacados en PvP (${tn(combo)})`}),
        typeDomEl("p",{className:"mu",style:{marginTop:"2px"},text:isAtk?`Mejores opciones entre Liga Super, Ultra y Master que resisten ${tn(combo)}.`:combo.length===1?`Mejores Pokémon monotipo de ${tn(combo)} en Super, Ultra y Master.`:`Mejores Pokémon con ${tn(combo)} en Liga Super, Ultra y Master.`})
      ),
      typeDomEl("div",{className:"cal-filters",style:{margin:"0"},role:"group","aria-label":"Liga para mejores Pokémon por tipo"},leagueBtns)
    ),
    topBodyNode
  );
  nodes.push(pvpBox);

  const datalist=typeDomEl("datalist",{id:"tp-dex-datalist"},
    (typeof DEX!=="undefined"&&Array.isArray(DEX)?DEX.slice(0,1700):[]).map(r=>typeDomEl("option",{value:r[1]}))
  );
  const cmpRes=compareSpeciesDefense(TYPES_SPECIES_CMP);
  const cmpTableNode=cmpRes
    ?typeDomEl("div",{className:"tw",style:{marginTop:"10px"}},
      typeDomEl("table",{className:"mx-table"},
        typeDomEl("thead",{},
          typeDomEl("tr",{},
            typeDomEl("th",{text:"Tipo atacante"}),
            cmpRes.species.map(sp=>typeDomEl("th",{text:sp[1]}))
          )
        ),
        typeDomEl("tbody",{},
          cmpRes.rows.map(rw=>typeDomEl("tr",{},
            typeDomEl("td",{},buildTypePillNode(rw.atkType)),
            rw.cells.map(c=>typeDomEl("td",{},typeDomEl("span",{className:`tag ${c.info.tagCls}`,text:c.info.multText})))
          ))
        )
      )
    )
    :typeDomEl("p",{className:"mu",style:{marginTop:"8px"},text:"Escribe 2 o 3 Pokémon de la Pokédex y pulsa Comparar para enfrentar sus resistencias frente a los 18 tipos."});

  const speciesCmpDetails=typeDomEl("details",{className:"box tp-species-cmp",id:"tp-species-cmp",open:TYPES_SPECIES_CMP_OPEN},
    typeDomEl("summary",{},typeDomEl("strong",{text:"Comparar resistencia defensiva entre especies (hasta 3 Pokémon)"})),
    typeDomEl("div",{className:"tp-cmp-inputs"},
      [0,1,2].map(idx=>typeDomEl("input",{
        type:"search",
        id:`tp-sp-${idx}`,
        list:"tp-dex-datalist",
        value:TYPES_SPECIES_CMP[idx]||"",
        placeholder:`Pokémon ${idx+1}`,
        "aria-label":`Especie ${idx+1} a comparar`
      })),
      typeDomEl("button",{type:"button",className:"btn-sm",dataset:{tpCmpRun:"1"},text:"Comparar"})
    ),
    datalist,
    cmpTableNode
  );
  nodes.push(speciesCmpDetails);

  resEl.replaceChildren(...nodes);
}

/* EVENTOS Y NOTICIAS */
const TIPO_META={
  comunidad:{label:"Día de la Comunidad",cls:"ev-type-comunidad"},
  incursion:{label:"Incursiones",cls:"ev-type-incursion"},
  max:{label:"Combates Max",cls:"ev-type-max"},
  destacada:{label:"Hora destacada",cls:"ev-type-destacada"},
  temporada:{label:"Temporada",cls:"ev-type-temporada"},
  evento:{label:"Evento",cls:"ev-type-evento"}
};
const normTipo=t=>{
  const k=String(t||"").toLowerCase();
  return TIPO_META[k]?k:"evento";
};
const tipoInfo=t=>TIPO_META[normTipo(t)];
const eventEstado=ev=>(ev&&ev.estado==="confirmado")?"confirmado":"provisional";
const eventEstadoBadge=ev=>eventEstado(ev)==="confirmado"
  ?'<span class="ev-status is-confirmed" title="Evento con fuente oficial verificada">✓ Confirmado</span>'
  :'<span class="ev-status is-provisional" title="Evento pendiente de confirmación oficial">Provisional</span>';
function isValidHttpsUrl(raw){
  if(typeof raw!=="string")return false;
  const s=raw.trim();
  if(!s||/\s/.test(s))return false;
  try{
    const u=new URL(s);
    return u.protocol==="https:"&&Boolean(u.hostname);
  }catch(_){
    return false;
  }
}
const isDateOnlyStr=str=>/^\d{4}-\d{2}-\d{2}$/.test(String(str||"").trim());
const hasExplicitTimezoneOffset=str=>/(?:Z|[+-]\d{2}:?\d{2})$/i.test(String(str||"").trim());
const isFullDayEvent=ev=>Boolean(ev&&(ev.todo_el_dia||(isDateOnlyStr(ev.inicio)&&isDateOnlyStr(ev.fin))));
function parseIsoLocal(str,{endOfDay=false}={}){
  const s=String(str||"").trim();
  if(!s)return new Date(NaN);
  if(hasExplicitTimezoneOffset(s))return new Date(s);
  const dateOnly=isDateOnlyStr(s);
  const a=s.split(/[-T: ]/).map(Number);
  if(dateOnly&&endOfDay){
    return new Date(a[0],(a[1]||1)-1,a[2]||1,23,59,59,999);
  }
  return new Date(a[0],(a[1]||1)-1,a[2]||1,a[3]||0,a[4]||0,a[5]||0);
}
function eventBounds(ev){
  const fullDay=isFullDayEvent(ev);
  const s=parseIsoLocal(ev.inicio);
  const endDateOnly=!fullDay&&isDateOnlyStr(ev.fin);
  const en=parseIsoLocal(ev.fin,{endOfDay:endDateOnly});
  if(fullDay){
    s.setHours(0,0,0,0);
    en.setHours(0,0,0,0);
    en.setDate(en.getDate()+1);
  }
  return{s,en};
}
const MESES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const DIAS=["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const f=d=>d.getDate()+" "+MESES[d.getMonth()];
const fYr=(d,refYr)=>f(d)+(d.getFullYear()!==refYr?" "+d.getFullYear():"");
const h12=d=>((d.getHours()%12)||12)+":"+String(d.getMinutes()).padStart(2,"0")+" "+(d.getHours()<12?"a. m.":"p. m.");
function formatEventTime(ev){
  const fullDay=isFullDayEvent(ev);
  const finDateOnly=!fullDay&&isDateOnlyStr(ev.fin);
  const s=parseIsoLocal(ev.inicio),en=parseIsoLocal(ev.fin,{endOfDay:finDateOnly});
  const sameDay=s.getFullYear()===en.getFullYear()&&s.getMonth()===en.getMonth()&&s.getDate()===en.getDate();
  if(fullDay){
    if(sameDay)return `${DIAS[s.getDay()]} ${f(s)} · Todo el día`;
    return `Del ${fYr(s,en.getFullYear())} al ${fYr(en,s.getFullYear())} · Todo el día`;
  }
  const isGlobal=hasExplicitTimezoneOffset(ev.inicio)||hasExplicitTimezoneOffset(ev.fin);
  const tzLabel=isGlobal?"Hora global (tu hora local)":"Hora local";
  if(sameDay){
    if(finDateOnly)return `${DIAS[s.getDay()]} ${f(s)}, desde ${h12(s)} (fin del día) · ${tzLabel}`;
    return `${DIAS[s.getDay()]} ${f(s)}, de ${h12(s)} a ${h12(en)} · ${tzLabel}`;
  }
  const finTxt=finDateOnly?`${f(en)} (fin del día)`:`${f(en)} (${h12(en)})`;
  return `Del ${f(s)} (${h12(s)}) al ${finTxt} · ${tzLabel}`;
}
function formatRevisionDate(raw){
  if(typeof raw!=="string"||!raw.trim())return "";
  const d=parseIsoLocal(raw.trim());
  if(isNaN(d.getTime()))return "";
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}
function eventTemporalStatus(s,en,now){
  if(now>=en)return{key:"done",label:"Finalizado",cls:"tag done"};
  if(now>=s)return{key:"live",label:"En curso",cls:"tag ok"};
  return{key:"next",label:"Próximo",cls:"tag"};
}
let ACTIVE_EVENTS=[];
let SHOW_PAST_EVENTS=false;
let MODAL_PREV_FOCUS=null;
let LAST_EVENTS_STATE_SIG="";
function computeEventsTemporalSignature(now){
  return EVENTS.map(ev=>{
    const{s,en}=eventBounds(ev);
    if(isNaN(s)||isNaN(en))return"invalid";
    return eventTemporalStatus(s,en,now).key;
  }).join(",");
}
function tickEventsLoop(){
  tick();
  const now=new Date();
  const nextSig=computeEventsTemporalSignature(now);
  if(nextSig===LAST_EVENTS_STATE_SIG)return;
  let focusInfo=null;
  const activeEl=typeof document!=="undefined"?document.activeElement:null;
  if(activeEl&&typeof activeEl.closest==="function"){
    const container=activeEl.closest("#evs, #news");
    if(container){
      const evIdx=activeEl.getAttribute("data-ev-idx");
      const icsIdx=activeEl.getAttribute("data-ics-idx");
      if(evIdx!=null)focusInfo={rootId:container.id,attr:"data-ev-idx",val:evIdx};
      else if(icsIdx!=null)focusInfo={rootId:container.id,attr:"data-ics-idx",val:icsIdx};
    }
  }
  render();
  news();
  if(focusInfo){
    const rootEl=$(focusInfo.rootId);
    const target=rootEl&&typeof rootEl.querySelector==="function"
      ?rootEl.querySelector(`[${focusInfo.attr}="${focusInfo.val}"]`)
      :null;
    if(target&&typeof target.focus==="function")target.focus();
  }
}
function sortedActiveEvents(now){
  return EVENTS
    .map((ev,idx)=>({ev,idx,...eventBounds(ev)}))
    .filter(x=>!isNaN(x.s)&&!isNaN(x.en)&&x.en>now)
    .sort((a,b)=>a.s-b.s||a.en-b.en||a.ev.titulo.localeCompare(b.ev.titulo,"es"));
}
function openEventModal(idx){
  const ev=EVENTS[idx];
  if(!ev)return;
  const now=new Date(),{s,en}=eventBounds(ev),ti=tipoInfo(ev.tipo),tStatus=eventTemporalStatus(s,en,now);
  const dlg=$("ev-modal");
  if(document.activeElement instanceof HTMLElement){
    MODAL_PREV_FOCUS=document.activeElement;
  }
  dlg.className="ev-modal "+ti.cls;
  const desc=ev.descripcion?`<p class="evm-desc">${esc(ev.descripcion)}</p>`:"";
  const cleanList=arr=>Array.isArray(arr)?arr.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()):[];
  const pokemonList=cleanList(ev.pokemon);
  const spawnsList=cleanList(ev.apariciones);
  const movesList=cleanList(ev.ataques_destacados);
  const utilityList=cleanList(ev.ventajas_utilidad);
  const bonosList=cleanList(ev.bonos);
  const ticketList=cleanList(ev.bonos_ticket);
  const pokemonHtml=pokemonList.length
    ?`<div class="evm-sec"><strong class="evm-lbl">Pokémon destacados</strong><div class="evm-chips">${pokemonList.map(p=>`<span class="evm-chip">${esc(p)}</span>`).join("")}</div></div>`
    :"";
  const bonosHtml=bonosList.length
    ?`<div class="evm-sec"><strong class="evm-lbl">Bonificaciones del evento</strong><ul class="evm-bonos">${bonosList.map(b=>`<li>${esc(b)}</li>`).join("")}</ul></div>`
    :"";
  const ticketHtml=ticketList.length
    ?`<div class="evm-ticket"><strong class="evm-lbl"><span class="evm-ticket-badge">Entrada de pago</span> Bonos e investigación exclusiva</strong><ul class="evm-bonos evm-bonos-ticket">${ticketList.map(b=>`<li>${esc(b)}</li>`).join("")}</ul></div>`
    :"";
  const emptyNote=(!desc&&!pokemonList.length&&!spawnsList.length&&!movesList.length&&!utilityList.length&&!bonosList.length&&!ticketList.length)
    ?'<p class="mu" style="margin:0">Aún no se han publicado bonificaciones detalladas para este evento.</p>'
    :"";
  const revTxt=formatRevisionDate(ev.ultima_revision);
  const revHtml=revTxt?`<p class="mu evm-rev">Revisado: ${esc(revTxt)}</p>`:"";
  const fuenteNombre=typeof ev.fuente==="string"&&ev.fuente.trim()?ev.fuente.trim():"Pokémon GO Live";
  const fuenteInfoHtml=`<p class="mu evm-rev">Fuente: <strong>${esc(fuenteNombre)}</strong></p>`;
  const icsAction=`<div class="evm-actions"><button type="button" class="btn-sm" data-ics-idx="${esc(String(idx))}">Añadir al calendario (.ics)</button></div>`;
  const modalContent=$("evm-content");
  modalContent.innerHTML=`<div class="evm-head"><div><div class="ev-badges"><span class="ev-cat">${esc(ti.label)}</span>${eventEstadoBadge(ev)}${ev.variocolor?'<span class="ev-shiny">✦ Variocolor</span>':""}<span class="${esc(tStatus.cls)}">${esc(tStatus.label)}</span></div><h3 id="evm-title">${esc(ev.titulo)}</h3></div><button type="button" class="evm-close" aria-label="Cerrar">×</button></div><p class="infog-time" style="margin:0"><span>${esc(formatEventTime(ev))}</span></p>${fuenteInfoHtml}${revHtml}${desc}${pokemonHtml}<div id="evm-extra-sections"></div>${bonosHtml}${ticketHtml}${emptyNote}${icsAction}`;
  const extraWrap=modalContent.querySelector("#evm-extra-sections");
  if(extraWrap){
    const buildChipsSection=(title,items,chipClass)=>{
      if(!items.length)return null;
      const sec=document.createElement("div");
      sec.className="evm-sec";
      const lbl=document.createElement("strong");
      lbl.className="evm-lbl";
      lbl.textContent=title;
      const chips=document.createElement("div");
      chips.className="evm-chips";
      items.forEach(item=>{
        const sp=document.createElement("span");
        sp.className=chipClass;
        sp.textContent=item;
        chips.appendChild(sp);
      });
      sec.appendChild(lbl);
      sec.appendChild(chips);
      return sec;
    };
    const buildListSection=(title,items)=>{
      if(!items.length)return null;
      const sec=document.createElement("div");
      sec.className="evm-sec";
      const lbl=document.createElement("strong");
      lbl.className="evm-lbl";
      lbl.textContent=title;
      const ul=document.createElement("ul");
      ul.className="evm-bonos";
      items.forEach(item=>{
        const li=document.createElement("li");
        li.textContent=item;
        ul.appendChild(li);
      });
      sec.appendChild(lbl);
      sec.appendChild(ul);
      return sec;
    };
    const spawnsSec=buildChipsSection("Apariciones",spawnsList,"evm-chip");
    const movesSec=buildChipsSection("Ataques destacados",movesList,"evm-chip is-move");
    const utilitySec=buildListSection("Ventajas y utilidad",utilityList);
    [spawnsSec,movesSec,utilitySec].forEach(sec=>{if(sec)extraWrap.appendChild(sec);});
  }
  const actionsEl=modalContent.querySelector(".evm-actions");
  if(actionsEl){
    if(isValidHttpsUrl(ev.fuente_url)){
      const linkEl=document.createElement("a");
      linkEl.className="btn-sm";
      linkEl.href=ev.fuente_url.trim();
      linkEl.target="_blank";
      linkEl.rel="noopener noreferrer";
      linkEl.textContent="Ver fuente oficial ↗";
      actionsEl.appendChild(linkEl);
    }else{
      const fallbackLink=document.createElement("a");
      fallbackLink.className="btn-sm";
      fallbackLink.href="https://pokemongolive.com/news";
      fallbackLink.target="_blank";
      fallbackLink.rel="noopener noreferrer";
      fallbackLink.textContent="Consultar noticias oficiales de Pokémon GO ↗";
      actionsEl.appendChild(fallbackLink);
    }
    if(isValidHttpsUrl(ev.fuente_secundaria_url)){
      const secEl=document.createElement("a");
      secEl.className="btn-sm";
      secEl.href=ev.fuente_secundaria_url.trim();
      secEl.target="_blank";
      secEl.rel="noopener noreferrer";
      secEl.textContent="Ver guía / detalles ↗";
      actionsEl.appendChild(secEl);
    }
  }
  dlg.showModal();
  const closeBtn=dlg.querySelector(".evm-close");
  if(closeBtn instanceof HTMLElement){
    requestAnimationFrame(()=>closeBtn.focus());
  }
}
function escapeIcsText(str){
  return String(str==null?"":str)
    .replace(/\\/g,"\\\\")
    .replace(/;/g,"\\;")
    .replace(/,/g,"\\,")
    .replace(/\r?\n/g,"\\n");
}
function formatIcsDateOnly(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,"0");
  const day=String(d.getDate()).padStart(2,"0");
  return `${y}${m}${day}`;
}
function formatIcsLocal(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,"0");
  const day=String(d.getDate()).padStart(2,"0");
  const hh=String(d.getHours()).padStart(2,"0");
  const mm=String(d.getMinutes()).padStart(2,"0");
  const ss=String(d.getSeconds()).padStart(2,"0");
  return `${y}${m}${day}T${hh}${mm}${ss}`;
}
function formatIcsUtc(d){
  const y=d.getUTCFullYear();
  const m=String(d.getUTCMonth()+1).padStart(2,"0");
  const day=String(d.getUTCDate()).padStart(2,"0");
  const hh=String(d.getUTCHours()).padStart(2,"0");
  const mm=String(d.getUTCMinutes()).padStart(2,"0");
  const ss=String(d.getUTCSeconds()).padStart(2,"0");
  return `${y}${m}${day}T${hh}${mm}${ss}Z`;
}
function foldIcsLine(line){
  if(line.length<=73)return line;
  const parts=[];
  let pos=0;
  parts.push(line.slice(0,73));
  pos=73;
  while(pos<line.length){
    parts.push(" "+line.slice(pos,pos+72));
    pos+=72;
  }
  return parts.join("\r\n");
}
function downloadEventIcs(idx){
  const ev=EVENTS[idx];
  if(!ev)return;
  const{s,en}=eventBounds(ev);
  if(isNaN(s)||isNaN(en))return;
  const ti=tipoInfo(ev.tipo);
  const descParts=[];
  if(ev.descripcion)descParts.push(ev.descripcion);
  const cleanList=arr=>Array.isArray(arr)?arr.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()):[];
  const pokemonList=cleanList(ev.pokemon);
  const spawnsList=cleanList(ev.apariciones);
  const movesList=cleanList(ev.ataques_destacados);
  const utilityList=cleanList(ev.ventajas_utilidad);
  const bonosList=cleanList(ev.bonos);
  const ticketList=cleanList(ev.bonos_ticket);
  if(pokemonList.length){
    descParts.push("Pokémon destacados:\n"+pokemonList.map(p=>"- "+p).join("\n"));
  }
  if(spawnsList.length){
    descParts.push("Apariciones:\n"+spawnsList.map(p=>"- "+p).join("\n"));
  }
  if(movesList.length){
    descParts.push("Ataques destacados:\n"+movesList.map(m=>"- "+m).join("\n"));
  }
  if(utilityList.length){
    descParts.push("Ventajas y utilidad:\n"+utilityList.map(u=>"- "+u).join("\n"));
  }
  if(bonosList.length){
    descParts.push("Bonificaciones:\n"+bonosList.map(b=>"- "+b).join("\n"));
  }
  if(ticketList.length){
    descParts.push("Bonos de entrada de pago:\n"+ticketList.map(b=>"- "+b).join("\n"));
  }
  descParts.push("Fuente: VivreGO (Pokémon GO)");
  const slugTitle=norm(ev.titulo).replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")||"evento";
  const uid=`vivrego-${slugTitle}-${formatIcsDateOnly(s)}@vivrego`;
  const fullDay=isFullDayEvent(ev);
  const isGlobal=!fullDay&&(hasExplicitTimezoneOffset(ev.inicio)||hasExplicitTimezoneOffset(ev.fin));
  const lines=[
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VivreGO//Calendario Pokemon GO//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${formatIcsUtc(new Date())}`,
    fullDay?`DTSTART;VALUE=DATE:${formatIcsDateOnly(s)}`:(isGlobal?`DTSTART:${formatIcsUtc(s)}`:`DTSTART:${formatIcsLocal(s)}`),
    fullDay?`DTEND;VALUE=DATE:${formatIcsDateOnly(en)}`:(isGlobal?`DTEND:${formatIcsUtc(en)}`:`DTEND:${formatIcsLocal(en)}`),
    `SUMMARY:${escapeIcsText(ev.titulo)}`,
    `CATEGORIES:${escapeIcsText(ti.label)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join("\n\n"))}`,
    "END:VEVENT",
    "END:VCALENDAR"
  ];
  const icsContent=lines.map(foldIcsLine).join("\r\n")+"\r\n";
  const blob=new Blob([icsContent],{type:"text/calendar;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download=`${slugTitle}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function news(){
  if(EVENTS_STATE==="loading"){
    $("news").innerHTML='<div class="infog ev-type-evento"><p class="mu" style="margin:0">Cargando eventos...</p></div>';
    return;
  }
  if(EVENTS_STATE==="error"){
    $("news").innerHTML='<div class="err-box" style="grid-column:1/-1"><p>No se pudieron cargar los eventos (<code>data/eventos.json</code>).</p><button type="button" class="btn-sm" data-retry-events="1">Reintentar</button></div>';
    return;
  }
  const now=new Date();
  LAST_EVENTS_STATE_SIG=computeEventsTemporalSignature(now);
  ACTIVE_EVENTS=sortedActiveEvents(now);
  const featured=ACTIVE_EVENTS.filter(x=>Boolean(x.ev.destacado)).slice(0,4);
  if(!featured.length){
    $("news").innerHTML='<div class="infog ev-type-evento"><p class="mu" style="margin:0">No hay eventos destacados vigentes en este momento.</p></div>';
    return;
  }
  const calSvg='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  $("news").innerHTML=featured.map(({ev,idx,s,en})=>{
    const ti=tipoInfo(ev.tipo),tStatus=eventTemporalStatus(s,en,now);
    return `<article class="infog ${esc(ti.cls)}"><div><div class="infog-top"><span class="ev-cat">${esc(ti.label)}</span>${eventEstadoBadge(ev)}${ev.variocolor?'<span class="ev-shiny">✦ Variocolor</span>':""}<span class="${esc(tStatus.cls)}">${esc(tStatus.label)}</span></div><h3 style="margin-top:6px"><button type="button" class="ev-open-btn" data-ev-idx="${esc(String(idx))}">${esc(ev.titulo)}</button></h3></div><div class="infog-foot"><p class="infog-time">${calSvg}<span>${esc(formatEventTime(ev))}</span></p><button type="button" class="ev-more-btn" data-ev-idx="${esc(String(idx))}">Detalles →</button></div></article>`;
  }).join("");
}
function render(){
  if(EVENTS_STATE==="loading"){
    $("evs").innerHTML='<li class="mu">Cargando eventos...</li>';
    return;
  }
  if(EVENTS_STATE==="error"){
    $("evs").innerHTML='<li class="err-box"><p>No se pudieron cargar los eventos del calendario (<code>data/eventos.json</code>).</p><button type="button" class="btn-sm" data-retry-events="1">Reintentar</button></li>';
    return;
  }
  const now=new Date();
  LAST_EVENTS_STATE_SIG=computeEventsTemporalSignature(now);
  const parsed=EVENTS
    .map((ev,idx)=>({ev,idx,...eventBounds(ev)}))
    .filter(x=>!isNaN(x.s)&&!isNaN(x.en));
  ACTIVE_EVENTS=parsed
    .filter(x=>x.en>now)
    .sort((a,b)=>a.s-b.s||a.en-b.en||a.ev.titulo.localeCompare(b.ev.titulo,"es"));
  const pastEvents=parsed
    .filter(x=>x.en<=now)
    .sort((a,b)=>b.en-a.en||b.s-a.s||a.ev.titulo.localeCompare(b.ev.titulo,"es"));
  const pastBtn=$("cal-toggle-past");
  if(pastBtn){
    pastBtn.hidden=pastEvents.length===0;
    pastBtn.setAttribute("aria-pressed",SHOW_PAST_EVENTS?"true":"false");
    pastBtn.textContent=SHOW_PAST_EVENTS
      ?"Ocultar finalizados"
      :`Mostrar finalizados (${pastEvents.length})`;
  }
  const sourceList=SHOW_PAST_EVENTS?ACTIVE_EVENTS.concat(pastEvents):ACTIVE_EVENTS;
  const filtered=CAL_FILTER==="all"
    ?sourceList
    :sourceList.filter(x=>normTipo(x.ev.tipo)===CAL_FILTER);
  if(!sourceList.length){
    $("evs").innerHTML='<li class="mu">No hay eventos vigentes ni próximos cargados.</li>';
    return;
  }
  if(!filtered.length){
    const fltLabel=(TIPO_META[CAL_FILTER]&&TIPO_META[CAL_FILTER].label)||CAL_FILTER;
    $("evs").innerHTML=`<li class="mu">No hay eventos en la categoría «${esc(fltLabel)}».</li>`;
    return;
  }
  $("evs").innerHTML=filtered.map(({ev,idx,s,en})=>{
    const ti=tipoInfo(ev.tipo),tStatus=eventTemporalStatus(s,en,now);
    return `<li class="ev ${esc(tStatus.key)} ${esc(ti.cls)}"><div class="ev-main"><div class="ev-badges"><span class="ev-cat">${esc(ti.label)}</span>${eventEstadoBadge(ev)}${ev.variocolor?'<span class="ev-shiny">✦ Variocolor</span>':""}</div><button type="button" class="ev-open-btn" data-ev-idx="${esc(String(idx))}">${esc(ev.titulo)}</button><small>${esc(formatEventTime(ev))}</small></div><div class="ev-side"><button type="button" class="btn-sm" data-ics-idx="${esc(String(idx))}" title="Descargar archivo .ics para tu calendario">Añadir al calendario (.ics)</button><button type="button" class="ev-more-btn" data-ev-idx="${esc(String(idx))}">Detalles →</button><span class="${esc(tStatus.cls)}">${esc(tStatus.label)}</span></div></li>`;
  }).join("");
}
function tick(){
  const now=new Date(),n=$("cdnote");
  const set=(a,b,c,d)=>{$("d").textContent=a;$("h").textContent=b;$("m").textContent=c;$("s").textContent=d};
  if(EVENTS_STATE==="loading"){set("–","–","–","–");n.textContent="Cargando próximo evento...";return}
  if(EVENTS_STATE==="error"){set("–","–","–","–");n.textContent="Error al cargar los eventos.";return}
  const nx=sortedActiveEvents(now).find(x=>Boolean(x.ev.destacado)&&!x.ev.todo_el_dia);
  if(!nx){set(0,0,0,0);n.textContent="No hay más eventos destacados con horario confirmado.";return}
  const on=now>=nx.s;
  const diff=Math.max(0,Math.floor(((on?nx.en:nx.s)-now)/1000));
  set(Math.floor(diff/86400),Math.floor(diff%86400/3600),Math.floor(diff%3600/60),diff%60);
  n.textContent=(on?"Termina en: «":"Falta para «")+nx.ev.titulo+"»"+(on?".":" ("+formatEventTime(nx.ev)+").");
}

/* CALCULADORA DE RANGO PVP (PRECISIÓN FLOAT32) */
const F32=Math.fround;
const CPI=[0.094,0.16639787,0.21573247,0.25572005,0.29024988,0.3210876,0.34921268,0.3752356,0.39956728,0.4225,0.44310755,0.4627984,0.48168495,0.49985844,0.51739395,0.5343543,0.5507927,0.5667545,0.5822789,0.5974,0.6121573,0.6265671,0.64065295,0.65443063,0.667934,0.6811649,0.69414365,0.7068842,0.7193991,0.7317,0.7377695,0.74378943,0.74976104,0.7556855,0.76156384,0.76739717,0.7731865,0.77893275,0.784637,0.7903,0.79530001,0.8003,0.8053,0.81029999,0.81529999,0.82029999,0.82529999,0.83029999,0.83529999,0.84029999,0.84529999].map(F32);
const cpm=l=>{
  const i=Math.floor(l)-1;
  return Number.isInteger(l)?CPI[i]:F32(Math.sqrt(F32(F32(F32(CPI[i]*CPI[i])+F32(CPI[i+1]*CPI[i+1]))/F32(2))));
};
const LV=[];for(let l=1;l<=51;l+=.5)LV.push([l,cpm(l)]);
const calcCp=(s,v,c)=>{
  const cf=F32(c);
  const atk=F32(s[0]+v[0]);
  const sqD=F32(Math.sqrt(F32(s[1]+v[1])));
  const sqH=F32(Math.sqrt(F32(s[2]+v[2])));
  const factor=F32(F32(F32(atk*sqD)*sqH)/F32(10));
  const c2=F32(cf*cf);
  return Math.max(10,Math.floor(F32(factor*c2)));
};
const statProd=(A,D,H,c)=>{
  const cf=F32(c);
  const aR=F32(F32(A)*cf);
  const dR=F32(F32(D)*cf);
  const hR=Math.max(10,Math.floor(F32(F32(H)*cf)));
  return F32(F32(aR*dR)*F32(hR));
};
function league(s,cap,v,top=50,miniv=0){
  const R=[],maxK=Math.round((top-1)*2);
  for(let a=miniv;a<16;a++)for(let d=miniv;d<16;d++)for(let h=miniv;h<16;h++){
    const A=s[0]+a,D=s[1]+d,H=s[2]+h;
    if(cap===Infinity){
      const c=LV[maxK][1],cp=calcCp(s,[a,d,h],c);
      R.push({a,d,h,l:LV[maxK][0],cp,p:statProd(A,D,H,c)});
    }else{
      for(let k=maxK;k>=0;k--){
        const c=LV[k][1],cp=calcCp(s,[a,d,h],c);
        if(cp<=cap){R.push({a,d,h,l:LV[k][0],cp,p:statProd(A,D,H,c)});break}
      }
    }
  }
  if(!R.length)return null;
  R.sort((x,y)=>y.p-x.p||y.cp-x.cp||y.a-x.a);
  let curRank=1;
  R.forEach((row,idx)=>{
    if(idx>0&&row.p<R[idx-1].p)curRank=idx+1;
    row.rank=curRank;
  });
  const i=R.findIndex(r=>r.a===v[0]&&r.d===v[1]&&r.h===v[2]);
  return{n:R.length,rank:i<0?0:R[i].rank,me:R[i],best:R[0],top:R.slice(0,10),all:R};
}

const POWERUP_BRACKETS=[
  [1,2.5,200,1,0],[3,4.5,400,1,0],[5,6.5,600,1,0],[7,8.5,800,1,0],[9,10.5,1000,1,0],
  [11,12.5,1300,2,0],[13,14.5,1600,2,0],[15,16.5,1900,2,0],[17,18.5,2200,2,0],[19,20.5,2500,2,0],
  [21,22.5,3000,3,0],[23,24.5,3500,3,0],[25,25.5,4000,3,0],[26,26.5,4000,4,0],[27,28.5,4500,4,0],
  [29,30.5,5000,4,0],[31,32.5,6000,6,0],[33,34.5,7000,8,0],[35,36.5,8000,10,0],[37,38.5,9000,12,0],
  [39,39.5,10000,15,0],[40,41.5,10000,0,10],[42,43.5,11000,0,12],[44,45.5,12000,0,15],
  [46,47.5,13000,0,17],[48,49.5,14000,0,20]
];
function calcPowerUpCost(fromLvl,toLvl,modifier="normal"){
  const start=Math.max(1,Math.min(50,Number(fromLvl)||1));
  const end=Math.min(50,Number(toLvl)||1);
  if(end<=start)return{dust:0,candy:0,xl:0};
  const mult=modifier==="shadow"?1.2:modifier==="purified"?0.9:1;
  let dust=0,candy=0,xl=0;
  for(let l=start;l<end;l+=0.5){
    const br=POWERUP_BRACKETS.find(b=>l>=b[0]&&l<=b[1]);
    if(!br)continue;
    dust+=Math.ceil(br[2]*mult);
    candy+=Math.ceil(br[3]*mult);
    xl+=Math.ceil(br[4]*mult);
  }
  return{dust,candy,xl};
}

const lv=l=>String(l).replace(".",","),pc=(x,y)=>(x/y*100).toFixed(2).replace(".",",");
const fmt1=n=>n.toFixed(1).replace(".",",");
const fmtProdK=p=>(p/1000).toFixed(1).replace(".",",")+" K";
const fmtD=n=>Math.abs(n)<0.05?"0,0":(n>0?"+":"−")+Math.abs(n).toFixed(1).replace(".",",");
const fmtI=n=>n===0?"0":(n>0?"+":"−")+Math.abs(n);
let SEL_ID=null,AC_LIST=[],AC_IDX=-1;
let IV_MODIFIER="normal",IV_CUR_LVL=20,IV_SUMMARY_OPEN=true,IV_TOP_N=10;
let IV_SORT={col:"rank",dir:"asc"};
let IV_CMP_A=null,IV_CMP_B=null;
let LAST_ACTIVE_IV_LG="super";
const VALID_IV_LGS=["little","super","ultra","master"];
const IV_LEAGUE_DEFS=[
  {key:"super",label:"Liga Super",capLabel:"1500 PC",cap:1500},
  {key:"ultra",label:"Liga Ultra",capLabel:"2500 PC",cap:2500},
  {key:"master",label:"Liga Master",capLabel:"",cap:Infinity},
  {key:"little",label:"Copa Chica",capLabel:"500 PC",cap:500}
];
const IV_SVG_GEAR='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
const IV_SVG_CUP='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>';

function normalizeIvLeague(lg){
  if(!lg)return null;
  const low=String(lg).trim().toLowerCase();
  return VALID_IV_LGS.includes(low)?low:null;
}

function pick(q){
  q=norm(q.trim());
  if(!q)return[];
  const N=x=>norm(x[1]);
  const E=x=>norm(x[7]||"");
  const starts=DEX.filter(x=>N(x).startsWith(q)||(E(x)&&E(x).startsWith(q)));
  const contains=DEX.filter(x=>!N(x).startsWith(q)&&!(E(x)&&E(x).startsWith(q))&&(N(x).includes(q)||(E(x)&&E(x).includes(q))));
  return starts.concat(contains).slice(0,10);
}
function closeDropdown(){
  if($("dres"))$("dres").hidden=true;
  if($("dq"))$("dq").setAttribute("aria-expanded","false");
  AC_IDX=-1;
}
function highlightAc(idx){
  const box=$("dres");
  if(!box)return;
  const items=box.querySelectorAll(".ac-item");
  if(!items.length)return;
  AC_IDX=(idx+items.length)%items.length;
  items.forEach((el,i)=>{
    const on=i===AC_IDX;
    el.classList.toggle("active",on);
    el.setAttribute("aria-selected",on?"true":"false");
    if(on)el.scrollIntoView({block:"nearest"});
  });
}
function selectPokemon(pk){
  if(!pk)return;
  SEL_ID=pk[0];
  $("dq").value=pk[1];
  AC_LIST=[];
  closeDropdown();
  ivcalc();
}
function renderDropdown(q){
  const box=$("dres");
  if(!box)return;
  const trimmed=q.trim();
  if(!trimmed){
    AC_LIST=[];
    closeDropdown();
    return;
  }
  if(DEX_STATE==="loading"||DEX_STATE==="idle"){
    if(typeof ensureDex==="function")ensureDex();
    AC_LIST=[];
    AC_IDX=-1;
    box.innerHTML='<div class="mu" style="padding:8px 12px">Cargando Pokédex...</div>';
    box.hidden=false;
    $("dq").setAttribute("aria-expanded","true");
    return;
  }
  if(DEX_STATE==="error"){
    AC_LIST=[];
    AC_IDX=-1;
    const errTxt=typeof DEX_ERROR_DETAIL==="string"&&DEX_ERROR_DETAIL?esc(DEX_ERROR_DETAIL):"data/dex.json";
    box.innerHTML=`<div class="mu" style="padding:8px 12px">No se pudo cargar la Pokédex (${errTxt}).</div>`;
    box.hidden=false;
    $("dq").setAttribute("aria-expanded","true");
    return;
  }
  const selectedPk=SEL_ID?DEX.find(x=>x[0]===SEL_ID):null;
  const isExactSelectedText=Boolean(selectedPk&&norm(selectedPk[1])===norm(trimmed));
  AC_LIST=isExactSelectedText?DEX.slice(0,10):pick(trimmed);
  AC_IDX=-1;
  if(!AC_LIST.length){
    box.innerHTML='<div class="mu" style="padding:8px 12px">Sin coincidencias</div>';
    box.hidden=false;
    $("dq").setAttribute("aria-expanded","true");
    return;
  }
  box.innerHTML=AC_LIST.map((x,i)=>`<button type="button" class="ac-item" role="option" aria-selected="false" data-idx="${i}"><span>${esc(x[1])}</span></button>`).join("");
  box.hidden=false;
  $("dq").setAttribute("aria-expanded","true");
}

const realStatsAt=(s,ivArr,c)=>{
  const cf=F32(c);
  return{
    a:F32(F32(s[0]+ivArr[0])*cf),
    d:F32(F32(s[1]+ivArr[1])*cf),
    h:Math.max(10,Math.floor(F32(F32(s[2]+ivArr[2])*cf))),
    p:statProd(s[0]+ivArr[0],s[1]+ivArr[1],s[2]+ivArr[2],cf)
  };
};

function syncIvModalFromControls(){
  const modal=$("iv-settings-modal");
  if(!modal||typeof modal.querySelectorAll!=="function")return;
  const miniv=String($("miniv")?$("miniv").value:"0");
  const xlOn=Boolean($("xl")&&$("xl").checked);
  const bbOn=Boolean($("bb")&&$("bb").checked);
  modal.querySelectorAll("[data-iv-min]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.ivMin===miniv?"true":"false"));
  modal.querySelectorAll("[data-iv-xl]").forEach(b=>b.setAttribute("aria-pressed",(b.dataset.ivXl==="1")===xlOn?"true":"false"));
  modal.querySelectorAll("[data-iv-bb]").forEach(b=>b.setAttribute("aria-pressed",bbOn?"true":"false"));
  modal.querySelectorAll("[data-iv-mod]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.ivMod===IV_MODIFIER?"true":"false"));
}

function openIvSettingsModal(){
  const modal=$("iv-settings-modal");
  if(!modal)return;
  syncIvModalFromControls();
  if(typeof modal.showModal==="function"){
    if(!modal.open)modal.showModal();
  }else{
    modal.setAttribute("open","");
  }
}
function closeIvSettingsModal(){
  const modal=$("iv-settings-modal");
  if(!modal)return;
  if(typeof modal.close==="function"&&modal.open)modal.close();
  else modal.removeAttribute("open");
}

function sortIvRows(rows,col,dir,refProd){
  const sign=dir==="desc"?-1:1;
  return rows.slice().sort((x,y)=>{
    let diff=0;
    if(col==="rank")diff=x.rank-y.rank||y.p-x.p;
    else if(col==="iv")diff=(x.a*256+x.d*16+x.h)-(y.a*256+y.d*16+y.h);
    else if(col==="cp")diff=x.cp-y.cp;
    else if(col==="lvl")diff=x.l-y.l;
    else if(col==="pct")diff=(x.p/refProd)-(y.p/refProd);
    if(diff===0)diff=x.rank-y.rank;
    return diff*sign;
  });
}

function renderIvComparator(s,r,refProd){
  const curV=["a","dd","p"].map(i=>Math.min(15,Math.max(0,Math.round(+$(i).value)||0)));
  const aIv=IV_CMP_A||curV;
  const bIv=IV_CMP_B||(r&&r.best?[r.best.a,r.best.d,r.best.h]:[0,15,15]);
  const findRow=iv=>{
    if(!r||!r.all)return null;
    return r.all.find(x=>x.a===iv[0]&&x.d===iv[1]&&x.h===iv[2])||null;
  };
  const rA=findRow(aIv),rB=findRow(bIv);
  const stA=rA?realStatsAt(s,[rA.a,rA.d,rA.h],cpm(rA.l)):null;
  const stB=rB?realStatsAt(s,[rB.a,rB.d,rB.h],cpm(rB.l)):null;
  let body="";
  if(rA&&rB&&stA&&stB){
    const cmpWinner=Math.abs(stA.a-stB.a)<0.001
      ?"Empate de CMP (mismo Ataque real)"
      :stA.a>stB.a?"Gana IV A (mayor Ataque real)":"Gana IV B (mayor Ataque real)";
    const diffPct=((rA.p-rB.p)/rB.p*100);
    const diffTxt=(diffPct>=0?"+":"")+diffPct.toFixed(2).replace(".",",")+" %";
    body=`<div class="tw"><table class="iv-cmp-table"><thead><tr><th>Métrica</th><th>IV A (${aIv.join("/")})</th><th>IV B (${bIv.join("/")})</th></tr></thead><tbody>
      <tr><td>Puesto PvP</td><td>#${fmt(rA.rank)}</td><td>#${fmt(rB.rank)}</td></tr>
      <tr><td>PC final</td><td>${fmt(rA.cp)}</td><td>${fmt(rB.cp)}</td></tr>
      <tr><td>Nivel</td><td>Nv. ${lv(rA.l)}</td><td>Nv. ${lv(rB.l)}</td></tr>
      <tr><td>Ataque real (CMP)</td><td><strong>${fmt1(stA.a)}</strong></td><td><strong>${fmt1(stB.a)}</strong></td></tr>
      <tr><td>Defensa real</td><td>${fmt1(stA.d)}</td><td>${fmt1(stB.d)}</td></tr>
      <tr><td>PS reales</td><td>${stA.h}</td><td>${stB.h}</td></tr>
      <tr><td>Producto (%)</td><td>${pc(rA.p,refProd)} %</td><td>${pc(rB.p,refProd)} %</td></tr>
    </tbody></table></div><p class="mu" style="margin:8px 0 0"><strong>Diferencia A vs. B:</strong> Δ ${diffTxt} · <strong>Desempate CMP:</strong> ${cmpWinner}.</p>`;
  }else{
    body='<p class="mu">Alguna de las combinaciones ingresadas no cumple el piso de IV o supera el límite de PC.</p>';
  }
  return `<details class="box" id="iv-cmp-details"><summary><strong>Comparar dos combinaciones de IV (A vs. B)</strong></summary>
    <div class="iv-cmp-inputs">
      <div class="iv-cmp-group"><strong>IV A:</strong><input type="number" min="0" max="15" value="${aIv[0]}" data-cmp-iv="a0" aria-label="IV A Ataque"><input type="number" min="0" max="15" value="${aIv[1]}" data-cmp-iv="a1" aria-label="IV A Defensa"><input type="number" min="0" max="15" value="${aIv[2]}" data-cmp-iv="a2" aria-label="IV A PS"></div>
      <div class="iv-cmp-group"><strong>IV B:</strong><input type="number" min="0" max="15" value="${bIv[0]}" data-cmp-iv="b0" aria-label="IV B Ataque"><input type="number" min="0" max="15" value="${bIv[1]}" data-cmp-iv="b1" aria-label="IV B Defensa"><input type="number" min="0" max="15" value="${bIv[2]}" data-cmp-iv="b2" aria-label="IV B PS"></div>
    </div>${body}</details>`;
}

function ivcalc(){
  const o=$("ivr"),rawQ=$("dq")?$("dq").value:"";
  if(!o)return;
  if(DEX_STATE==="loading"){
    closeDropdown();
    o.innerHTML='<p class="mu" style="margin-top:0">Cargando Pokédex...</p>';
    return;
  }
  if(DEX_STATE==="error"){
    closeDropdown();
    const detail=typeof DEX_ERROR_DETAIL==="string"&&DEX_ERROR_DETAIL?esc(DEX_ERROR_DETAIL):"data/dex.json";
    o.innerHTML=`<div class="err-box"><p>No se pudo cargar la Pokédex (<code>${detail}</code>).</p><button type="button" class="btn-sm" data-retry-dex="1">Reintentar</button></div>`;
    return;
  }
  const confirmed=SEL_ID?DEX.find(x=>x[0]===SEL_ID):null;
  if(!confirmed){
    o.innerHTML='<p class="mu" style="margin-top:0">'+(rawQ.trim()?(AC_LIST.length?"Selecciona un Pokémon de la lista o pulsa Enter.":"Ningún Pokémon coincide con tu búsqueda."):"Escribe el nombre de un Pokémon (basta con una parte).")+"</p>";
    return;
  }
  syncIvModalFromControls();
  const x=confirmed,v=["a","dd","p"].map(i=>Math.min(15,Math.max(0,Math.round(+$(i).value)||0))),s=[x[2],x[3],x[4]];
  const miniv=Math.min(15,Math.max(0,+$("miniv").value||0));
  const top=($("xl").checked?50:40)+($("bb").checked?1:0);
  const totalCombos=(16-miniv)**3;
  const modLabel=IV_MODIFIER==="shadow"?" · Oscuro (+20 % coste)":IV_MODIFIER==="purified"?" · Purificado (-10 % coste)":"";
  const belowFloor=v.some(n=>n<miniv);
  const warnHtml=belowFloor?`<div class="warn">Aviso: El piso mínimo elegido exige al menos ${miniv} en cada IV (${miniv}/${miniv}/${miniv}), y tus IV ingresados son ${v.join("/")}.</div>`:"";

  const resultsByLg={};
  IV_LEAGUE_DEFS.forEach(def=>{
    resultsByLg[def.key]=league(s,def.cap,v,top,miniv);
  });

  const activeLg=normalizeIvLeague(LAST_ACTIVE_IV_LG)||"super";
  const activeDef=IV_LEAGUE_DEFS.find(d=>d.key===activeLg)||IV_LEAGUE_DEFS[0];
  const rAct=resultsByLg[activeLg];
  const curCp=calcCp(s,v,cpm(IV_CUR_LVL));
  const evalHref=typeof resolveSiteHref==="function"?resolveSiteHref(`/analizador-equipos/?add=${encodeURIComponent(x[0])}`):`/analizador-equipos/?add=${encodeURIComponent(x[0])}`;
  const activePctTxt=rAct&&rAct.me?`${pc(rAct.me.p,rAct.best.p)} %`:"No apto";

  const headerHtml=`<div class="box iv-pk-card">
    <div class="iv-pk-info">
      <span class="iv-pk-kicker">Pokémon seleccionado</span>
      <div class="iv-pk-title">${esc(x[1])}</div>
      <p class="mu" style="margin:3px 0 0"><strong>Estadísticas base:</strong> Ataque: ${safeNum(x[2])} | Defensa: ${safeNum(x[3])} | PS: ${safeNum(x[4])}</p>
      <p class="mu" style="margin:3px 0 0"><strong>Tu IV:</strong> ${v.join("/")} · ${activePctTxt} (${esc(activeDef.label)})</p>
    </div>
    <div class="iv-pk-actions">
      <button type="button" class="btn-sm" data-copy-iv="active">Copiar enlace</button>
      <a class="btn-sm" href="${esc(evalHref)}" style="text-decoration:none">Evaluar en Analizador de Equipos</a>
    </div>
  </div>
  <div class="iv-cfg-bar"><span>${IV_SVG_GEAR} Configuración: <strong>IV mín. ${miniv} · Tope Nv. ${lv(top)}${modLabel}</strong></span><button type="button" class="btn-sm" data-open-iv-modal="1">Cambiar</button></div>`;

  const stripHtml=IV_LEAGUE_DEFS.map(def=>{
    const r=resultsByLg[def.key];
    const isAct=def.key===activeLg;
    const titleTxt=def.capLabel?`${def.label} (${def.capLabel})`:def.label;
    if(!r||!r.me){
      return `<div class="iv-strip-card${isAct?" is-active":""}" data-iv-lg="${def.key}">
        <div class="iv-strip-head">${IV_SVG_CUP}<span>${esc(titleTxt)}</span></div>
        <div class="iv-strip-rank">No apto</div>
        <div class="iv-strip-sub">${r?"Fuera de rango/límite":"No elegible"}</div>
        <div class="iv-strip-foot">Coste: –</div>
      </div>`;
    }
    const m=r.me,b=r.best;
    const pctNum=Math.min(100,Math.max(0,m.p/b.p*100));
    const cost=calcPowerUpCost(IV_CUR_LVL,m.l,IV_MODIFIER);
    const costParts=[`${fmt(cost.dust)} Polvos`,`${cost.candy} Caramelos`];
    if(cost.xl>0)costParts.push(`${cost.xl} XL`);
    return `<div class="iv-strip-card${isAct?" is-active":""}" data-iv-lg="${def.key}">
      <div class="iv-strip-head">${IV_SVG_CUP}<span>${esc(titleTxt)}</span></div>
      <div class="iv-strip-rank">PUESTO #${fmt(r.rank)}</div>
      <div class="iv-strip-sub">PC ${fmt(m.cp)} · Nv. ${lv(m.l)}</div>
      <div class="iv-strip-pct">${pc(m.p,b.p)} %</div>
      <div class="iv-bar" aria-hidden="true"><span class="${pctNum>=99?"top":""}" style="width:${pctNum.toFixed(2)}%"></span></div>
      <div class="iv-strip-foot">Coste: ${costParts.join(" · ")}</div>
    </div>`;
  }).join("");

  let detailPanelHtml="";
  if(rAct&&rAct.me){
    const m=rAct.me,b=rAct.best;
    const mSt=realStatsAt(s,[m.a,m.d,m.h],cpm(m.l));
    const bSt=realStatsAt(s,[b.a,b.d,b.h],cpm(b.l));
    const pctNum=(m.p/b.p*100);
    const prevRow=rAct.rank>1?rAct.all.find(row=>row.rank===rAct.rank-1)||rAct.all[Math.max(0,rAct.all.indexOf(m)-1)]:null;
    const prevCmp=prevRow?realStatsAt(s,[prevRow.a,prevRow.d,prevRow.h],cpm(prevRow.l)):null;
    const cmpVs1=Math.abs(mSt.a-bSt.a)<0.05?"empata CMP":mSt.a>bSt.a?"gana CMP":"pierde CMP";
    const deltaPct1=(pctNum-100).toFixed(2).replace(".",",");
    const gapPrev=prevRow&&prevCmp
      ?` · Frente a #${prevRow.rank} (${prevRow.a}/${prevRow.d}/${prevRow.h}): ${((m.p/prevRow.p-1)*100).toFixed(2).replace(".",",")} %`
      :"";
    detailPanelHtml=`<div class="iv-active-stats">
      <strong>Estadísticas en ${esc(activeDef.label)}:</strong> Ataque: ${fmt1(mSt.a)} · Defensa: ${fmt1(mSt.d)} · PS: ${mSt.h} · Prod: ${fmtProdK(mSt.p)} | <strong>Brecha vs #1 (${b.a}/${b.d}/${b.h}):</strong> Δ ${deltaPct1}% (${cmpVs1})${gapPrev}
    </div>`;
  }

  const summaryBox=`<div class="box iv-summary-card">
    <div class="iv-sum-r1">
      <strong>Resumen de niveles y costes</strong>
      <button type="button" class="iv-link-btn" data-toggle-iv-summary="1">${IV_SUMMARY_OPEN?"Ocultar":"Mostrar"}</button>
    </div>
    ${IV_SUMMARY_OPEN?`
      <div class="iv-sum-r2">
        <label for="iv-cur-lvl">Nivel actual: <strong id="iv-cur-lvl-val">${lv(IV_CUR_LVL)}</strong></label>
        <span>PC: <strong id="iv-cur-cp-val">${fmt(curCp)}</strong></span>
      </div>
      <div class="iv-sum-r3">
        <input type="range" id="iv-cur-lvl" min="1" max="50" step="0.5" value="${IV_CUR_LVL}" aria-label="Nivel actual del Pokémon">
      </div>
      <div class="iv-sum-r4">
        ${[1,15,20,25].map(nl=>`<button type="button" class="flt-btn" data-iv-quick-lvl="${nl}" aria-pressed="${IV_CUR_LVL===nl?"true":"false"}">Nv. ${nl}</button>`).join("")}
      </div>
      <div class="iv-strip">${stripHtml}</div>
      ${detailPanelHtml}
    `:""}
  </div>`;

  const topBtns=[10,25,50,100].map(n=>`<button type="button" class="flt-btn" data-iv-top="${n}" aria-pressed="${IV_TOP_N===n?"true":"false"}">${n}</button>`).join("");
  const leagueTabs=IV_LEAGUE_DEFS.map(def=>{
    const r=resultsByLg[def.key];
    const rkTxt=r&&r.me?`#${fmt(r.rank)} de ${fmt(r.n)}`:`No apto (de ${fmt(totalCombos)})`;
    return `<button type="button" class="iv-tab-btn" data-iv-tab="${def.key}" aria-pressed="${def.key===activeLg?"true":"false"}">${esc(def.label)} (${rkTxt})</button>`;
  }).join("");

  let tableHtml="";
  if(rAct){
    const refProd=rAct.best.p;
    const sortedTop=sortIvRows(rAct.all.slice(0,IV_TOP_N),IV_SORT.col,IV_SORT.dir,refProd);
    const sortArrow=col=>IV_SORT.col===col?(IV_SORT.dir==="asc"?" ▲":" ▼"):"";
    const userRowHtml=rAct.me
      ?`<tr class="iv-user-row"><td>Tu Pokémon: #${fmt(rAct.rank)} de ${fmt(rAct.n)}</td><td>${rAct.me.a}/${rAct.me.d}/${rAct.me.h}</td><td>${fmt(rAct.me.cp)}</td><td>${lv(rAct.me.l)}</td><td>${pc(rAct.me.p,refProd)} %</td></tr>`
      :`<tr class="iv-user-row"><td colspan="5">Tu Pokémon (${v.join("/")}) ${belowFloor?`no cumple el piso mínimo (${miniv})`:`supera el límite de PC`}</td></tr>`;
    const rowsHtml=sortedTop.map(row=>`<tr data-pick-iv="${row.a},${row.d},${row.h}"><td>#${fmt(row.rank)}</td><td>${row.a}/${row.d}/${row.h}</td><td>${fmt(row.cp)}</td><td>${lv(row.l)}</td><td>${pc(row.p,refProd)} %</td></tr>`).join("");
    tableHtml=`<div class="iv-table-wrap">
      <div class="iv-top-ctl">
        <div class="cal-filters" style="margin:0" role="group" aria-label="Cantidad Top a mostrar"><span class="tm-lbl" style="align-self:center">Top:</span>${topBtns}</div>
      </div>
      <div class="iv-tabs-grid" role="group" aria-label="Liga activa en tabla IV">${leagueTabs}</div>
      <div class="box iv-table-box">
        <div class="tw"><table class="iv-table"><thead><tr>
          <th><button type="button" class="iv-sort-btn" data-iv-sort="rank">Puesto${sortArrow("rank")}</button></th>
          <th><button type="button" class="iv-sort-btn" data-iv-sort="iv">IVs${sortArrow("iv")}</button></th>
          <th><button type="button" class="iv-sort-btn" data-iv-sort="cp">PC${sortArrow("cp")}</button></th>
          <th><button type="button" class="iv-sort-btn" data-iv-sort="lvl">Nv.${sortArrow("lvl")}</button></th>
          <th><button type="button" class="iv-sort-btn" data-iv-sort="pct">%${sortArrow("pct")}</button></th>
        </tr></thead><tbody>${userRowHtml}${rowsHtml}</tbody></table></div>
      </div>
    </div>`;
  }else{
    tableHtml='<div class="box"><p class="mu">Este Pokémon no es elegible en esta liga.</p></div>';
  }

  const cmpHtml=renderIvComparator(s,rAct,rAct?rAct.best.p:1);
  o.innerHTML=`${headerHtml}${warnHtml}${summaryBox}${tableHtml}${cmpHtml}`;
  if(typeof document!=="undefined"&&typeof o.appendChild==="function"){
    const guide=document.createElement("details");
    guide.className="box iv-guide";
    const sum=document.createElement("summary");
    sum.textContent="¿Cómo interpretar el Rango IV y la diferencia frente al Meta?";
    const p1=document.createElement("p");
    p1.className="mu";
    p1.textContent="En ligas con tope de PC (500, 1500 o 2500), el Ataque pesa más en la fórmula del PC que la Defensa o los PS. Por eso un 15/15/15 alcanza el tope en menos niveles y suele quedar con menos aguante total que un Pokémon con Ataque bajo y Defensa/PS altos.";
    const p2=document.createElement("p");
    p2.className="mu";
    p2.textContent="El Rango IV solo compara combinaciones dentro de la misma especie, no su fuerza competitiva real (estadísticas base, tipos y ataques). Un #1 de una especie débil seguirá rindiendo por debajo de un Pokémon top del metajuego.";
    const act=document.createElement("p");
    act.style.marginTop="10px";
    const rkLink=document.createElement("a");
    rkLink.id="iv-guide-ranking-link";
    rkLink.className="btn-sm";
    rkLink.href=`#ranking-${activeLg==="little"?"super":activeLg}?species=${encodeURIComponent(x[0])}`;
    rkLink.textContent=`Ver ${x[1]} en Rankings →`;
    act.appendChild(rkLink);
    guide.appendChild(sum);
    guide.appendChild(p1);
    guide.appendChild(p2);
    guide.appendChild(act);
    o.appendChild(guide);
  }
}

function buildIvShareUrl(targetLg=null){
  if(!SEL_ID)return"";
  const v=["a","dd","p"].map(i=>Math.min(15,Math.max(0,Math.round(+$(i).value)||0)));
  const miniv=Math.min(15,Math.max(0,+$("miniv").value||0));
  const xl=$("xl").checked?1:0;
  const bb=$("bb").checked?1:0;
  const extras=[];
  if(miniv>0)extras.push(`min=${miniv}`);
  if(!xl)extras.push("xl=0");
  if(bb)extras.push("bb=1");
  const query=extras.length?"?"+extras.join("&"):"";
  const baseUrl=location.href.split("#")[0];
  const lgSafe=normalizeIvLeague(targetLg)||normalizeIvLeague(LAST_ACTIVE_IV_LG)||"super";
  return `${baseUrl}#iv=${lgSafe}:${encodeURIComponent(SEL_ID)}:${v.join("-")}${query}`;
}
function highlightIvLeagueCard(lgKey,shouldScroll=false){
  const safeLg=normalizeIvLeague(lgKey);
  if(!safeLg)return;
  LAST_ACTIVE_IV_LG=safeLg;
  ivcalc();
  if(shouldScroll&&$("ivr")&&typeof $("ivr").scrollIntoView==="function"){
    requestAnimationFrame(()=>$("ivr").scrollIntoView({behavior:"smooth",block:"nearest"}));
  }
}
function applySharedIvSpec(spec,queryParams){
  const valid=Boolean(
    spec&&
    typeof spec.sid==="string"&&spec.sid.trim()&&
    Array.isArray(spec.ivs)&&spec.ivs.length===3&&
    spec.ivs.every(n=>Number.isInteger(n)&&n>=0&&n<=15)
  );
  if(!valid){
    SEL_ID=null;
    $("dq").value="";
    $("ivr").innerHTML='<div class="err-box"><p>El enlace compartido de Calculadora IV no es válido (usa el formato <code>#iv=super:especie:0-15-15</code>).</p></div>';
    return;
  }
  const normalizedLg=spec.lg?normalizeIvLeague(spec.lg):"super";
  if(spec.lg&&!normalizedLg){
    SEL_ID=null;
    $("dq").value="";
    $("ivr").innerHTML=`<div class="err-box"><p>La liga <code>${esc(spec.lg)}</code> no es compatible con la Calculadora IV (usa <code>little</code>, <code>super</code>, <code>ultra</code> o <code>master</code>).</p></div>`;
    return;
  }
  const found=DEX.find(x=>Array.isArray(x)&&String(x[0]||"").toLowerCase()===spec.sid.trim().toLowerCase());
  if(!found){
    SEL_ID=null;
    $("dq").value="";
    $("ivr").innerHTML=`<div class="err-box"><p>No se encontró la especie <code>${esc(spec.sid)}</code> en la Pokédex. Puedes buscarla manualmente arriba.</p></div>`;
    return;
  }
  SEL_ID=found[0];
  $("dq").value=found[1];
  closeDropdown();
  ["a","dd","p"].forEach((id,idx)=>{$(id).value=String(spec.ivs[idx])});
  if(queryParams&&queryParams.min!=null){
    const parsedMin=parseInt(queryParams.min,10);
    if(!Number.isNaN(parsedMin)){
      const mVal=String(Math.min(15,Math.max(0,parsedMin)));
      if(Array.from($("miniv").options).some(o=>o.value===mVal))$("miniv").value=mVal;
    }
  }
  if(queryParams&&queryParams.xl!=null)$("xl").checked=(queryParams.xl!=="0"&&queryParams.xl!=="false");
  if(queryParams&&queryParams.bb!=null)$("bb").checked=(queryParams.bb==="1"||queryParams.bb==="true");
  LAST_ACTIVE_IV_LG=normalizedLg||"super";
  ivcalc();
}

/* NAVEGACIÓN POR VISTAS (HASH ROUTING Y SOPORTE SSR) */
const VIEWS=["inicio","calendario","iv","equipo","tipos","ranking","copas"];
const PATH_TO_VIEW={
  "/calculadora-iv":{view:"iv",league:null},
  "/analizador-equipos":{view:"equipo",league:null},
  "/calculadora-tipos":{view:"tipos",league:null},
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
    const fromPath=resolveViewFromPathname(typeof location!=="undefined"?location.pathname:"");
    if(fromPath){
      view=fromPath.view;
      if(fromPath.league){
        const match=Object.keys(LEAGUES).find(k=>k.toLowerCase()===fromPath.league.toLowerCase());
        if(match)leagueFromHash=match;
      }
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
          sharedTeamSpec={lg:lgMatch,ids:spIds};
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
        sharedTeamSpec={lg:matchedLg,ids:qIds};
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
        applySharedTeamIds(lg,sharedTeamSpec.ids);
      }else{
        $("res").innerHTML='<p class="mu" style="margin-top:0">Cargando datos de la liga para verificar el equipo compartido...</p>';
        ensureLeague(lg).then(list=>{
          if($("tleague").value!==lg)return;
          applySharedTeamIds(lg,sharedTeamSpec.ids,list);
        }).catch(()=>{
          if($("tleague").value===lg)team();
        });
      }
    }else{
      const searchStr=typeof location!=="undefined"&&location.search?location.search:"";
      const spParams=parseHashParams(searchStr.replace(/^\?/,""));
      const addId=(spParams.add||"").trim().toLowerCase();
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

function applySharedTeamIds(lg,spIds,listArg=null){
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
  inicio:"Rankings PvP de Pokémon GO · VivreGO",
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
bindEl("q","oninput",()=>{
  ACTIVE_SPECIES_FILTER="";
  debouncedGrid();
});
bindEl("grid","onclick",e=>{
  const clrBtn=e.target.closest("[data-clear-rk-q]");
  if(clrBtn){
    debouncedGrid.cancel();
    ACTIVE_SPECIES_FILTER="";
    const qEl=$("q");
    if(qEl)qEl.value="";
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
bindEl("ty1","onchange",()=>{syncType2Options();renderTypes()});
bindEl("ty2","onchange",renderTypes);
bindEl("tyb1","onchange",()=>{syncCompareType2Options();renderTypes()});
bindEl("tyb2","onchange",renderTypes);
bindEl("types-mode-def","onclick",()=>{TYPES_MODE="def";renderTypes()});
bindEl("types-mode-atk","onclick",()=>{TYPES_MODE="atk";renderTypes()});
bindEl("types-compare-toggle","onclick",()=>{TYPES_COMPARE_OPEN=!TYPES_COMPARE_OPEN;renderTypes()});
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
    IV_CUR_LVL=Math.min(50,Math.max(1,Number(t.value)||20));
    ivcalc();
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
renderPvpokeMetaBannerAndFooter();
loadInitialEventsAndMeta();
route();
setInterval(tickEventsLoop,1000);
