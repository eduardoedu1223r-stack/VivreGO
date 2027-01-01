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
  const dustMult=modifier==="shadow"?1.2:modifier==="purified"?0.9:modifier==="lucky"?0.5:1;
  const candyMult=modifier==="shadow"?1.2:modifier==="purified"?0.9:1;
  let dust=0,candy=0,xl=0;
  for(let l=start;l<end;l+=0.5){
    const br=POWERUP_BRACKETS.find(b=>l>=b[0]&&l<=b[1]);
    if(!br)continue;
    dust+=Math.ceil(br[2]*dustMult);
    candy+=Math.ceil(br[3]*candyMult);
    xl+=Math.ceil(br[4]*candyMult);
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
    const fmtDelta=(v,dec=1)=>(v>0?"+":"")+(dec?v.toFixed(dec).replace(".",","):String(v));
    const cmpTradeoff=(rA.p<rB.p&&stA.a>stB.a)
      ?`<p class="mu" style="margin:6px 0 0"><strong>Nota CMP:</strong> IV A tiene menos producto (${diffTxt}), pero gana <strong>${fmtDelta(stA.a-stB.a)} Ataque</strong> (ventaja en empate CMP) a cambio de ${fmtDelta(stA.d-stB.d)} Defensa y ${fmtDelta(stA.h-stB.h,0)} PS.</p>`
      :"";
    const shadowNote='<p class="mu" style="margin:6px 0 0"><strong>Normal vs. Oscuro:</strong> la versión Oscura cuesta <strong>×1,20</strong> en Polvos y Caramelos y aplica +20 % de daño infligido y +20 % de daño recibido (el rendimiento real depende de cada <em>matchup</em>, no solo del %).</p>';
    body=`<div class="tw" tabindex="0"><table class="iv-cmp-table"><thead><tr><th>Métrica</th><th>IV A (${aIv.join("/")})</th><th>IV B (${bIv.join("/")})</th></tr></thead><tbody>
      <tr><td>Puesto PvP</td><td>#${fmt(rA.rank)}</td><td>#${fmt(rB.rank)}</td></tr>
      <tr><td>PC final</td><td>${fmt(rA.cp)}</td><td>${fmt(rB.cp)}</td></tr>
      <tr><td>Nivel</td><td>Nv. ${lv(rA.l)}</td><td>Nv. ${lv(rB.l)}</td></tr>
      <tr><td>Ataque real (CMP)</td><td><strong>${fmt1(stA.a)}</strong></td><td><strong>${fmt1(stB.a)}</strong></td></tr>
      <tr><td>Defensa real</td><td>${fmt1(stA.d)}</td><td>${fmt1(stB.d)}</td></tr>
      <tr><td>PS reales</td><td>${stA.h}</td><td>${stB.h}</td></tr>
      <tr><td>Producto (%)</td><td>${pc(rA.p,refProd)} %</td><td>${pc(rB.p,refProd)} %</td></tr>
    </tbody></table></div><p class="mu" style="margin:8px 0 0"><strong>Diferencia A vs. B:</strong> Δ ${diffTxt} · <strong>Desempate CMP:</strong> ${cmpWinner}.</p>${cmpTradeoff}${shadowNote}`;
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
  const cfgSlot=$("iv-cfg-slot");
  if(cfgSlot){
    const cfgMiniv=Math.min(15,Math.max(0,+($("miniv")?$("miniv").value:0)||0));
    const cfgTop=($("xl")&&$("xl").checked?50:40)+($("bb")&&$("bb").checked?1:0);
    const cfgMod=IV_MODIFIER==="shadow"?" · Oscuro (+20 % coste)":IV_MODIFIER==="purified"?" · Purificado (-10 % coste)":"";
    cfgSlot.innerHTML=`<div class="iv-cfg-bar"><span>${IV_SVG_GEAR} Configuración: <strong>IV mín. ${cfgMiniv} · Tope Nv. ${lv(cfgTop)}${cfgMod}</strong></span><button type="button" class="btn-sm" data-open-iv-modal="1">Cambiar</button></div>`;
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
  const cajaHref=`/mi-caja/?add=${encodeURIComponent(x[0])}&iv=${v.join("-")}&lv=${IV_CUR_LVL}&cp=${curCp}${$("bb").checked?"&bb=1":""}`;
  const activePctTxt=rAct&&rAct.me?`${pc(rAct.me.p,rAct.best.p)} %`:"No apto";

  const dexBadge=(x[9]?`#${x[9]}`:"")+(Array.isArray(x[6])&&x[6].length?(x[9]?" · ":"")+(typeof tn==="function"?tn(x[6]):x[6].join(" / ")):"");
  const headerHtml=`<div class="box iv-pk-card"><div class="iv-pk-info"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="iv-pk-title">${esc(x[1])}</span>${dexBadge?`<span class="iv-pk-types">${esc(dexBadge)}</span>`:""}</div><p class="mu" style="margin:4px 0 0"><strong>Estadísticas base:</strong> Ataque: ${safeNum(x[2])} | Defensa: ${safeNum(x[3])} | PS: ${safeNum(x[4])} · <strong>Tu IV:</strong> ${v.join("/")}</p></div><div class="iv-pk-actions"><button type="button" class="btn-sm" data-copy-iv="active">Copiar enlace</button><a class="btn-sm" href="${esc(cajaHref)}" style="text-decoration:none">Añadir a Mi Caja</a><a class="btn-sm" href="${esc(evalHref)}" style="text-decoration:none">Evaluar en Analizador</a></div></div>`;
  const mainDefs=IV_LEAGUE_DEFS.filter(d=>d.key!=="little");
  const cardsHtml=mainDefs.map(def=>{
    const r=resultsByLg[def.key],isAct=def.key===activeLg,capTxt=def.capLabel?`Máx. ${def.capLabel}`:"Sin límite de PC";
    if(!r||!r.me)return `<article class="iv-lg-card${isAct?" is-active":""}" data-iv-lg="${def.key}"><div class="iv-lg-top"><span class="iv-lg-name">${IV_SVG_CUP}${esc(def.label)}</span><span class="iv-lg-cap">${esc(capTxt)}</span></div><div class="iv-lg-hero"><div class="iv-lg-rank is-low">No apto</div><div class="iv-lg-qual is-low">${r?"Fuera de rango/límite":"No elegible"}</div></div></article>`;
    const m=r.me,b=r.best,pctNum=Math.min(100,Math.max(0,m.p/b.p*100)),mSt=realStatsAt(s,[m.a,m.d,m.h],cpm(m.l));
    const qCls=pctNum>=99?"":pctNum>=95?" is-mid":" is-low",qLbl=pctNum>=99?"Excelente (Rango PvP)":pctNum>=96?"Muy bueno (Rango PvP)":pctNum>=92?"Aceptable (Rango PvP)":"No óptimo";
    const cost=calcPowerUpCost(IV_CUR_LVL,m.l,IV_MODIFIER),costTxt=`${fmt(cost.dust)} Polvos · ${cost.candy} Caramelos · ${cost.xl} XL`;
    const footTxt=r.rank===1?"Combinación #1 óptima para esta liga":`En ${def.label} conviene ${b.a}/${b.d}/${b.h} (#1)`;
    return `<article class="iv-lg-card${isAct?" is-active":""}" data-iv-lg="${def.key}"><div class="iv-lg-top"><span class="iv-lg-name">${IV_SVG_CUP}${esc(def.label)}</span><span class="iv-lg-cap">${esc(capTxt)}</span></div><div class="iv-lg-hero"><div class="iv-lg-rank${qCls}">#${fmt(r.rank)} de ${fmt(r.n)}</div><div class="iv-lg-qual${qCls}">${pc(m.p,b.p)} % · ${qLbl}</div></div><div class="iv-bar" aria-hidden="true"><span class="${pctNum>=99?"top":""}" style="width:${pctNum.toFixed(2)}%"></span></div><div class="iv-lg-rows"><div class="iv-lg-row"><span>PC</span><strong>${fmt(m.cp)} PC</strong></div><div class="iv-lg-row"><span>Nivel</span><strong>${lv(m.l)}</strong></div><div class="iv-lg-row"><span>Stats</span><strong>Ataque: ${fmt1(mSt.a)} · Defensa: ${fmt1(mSt.d)} · PS: ${mSt.h}</strong></div><div class="iv-lg-row"><span>Producto de estadística</span><strong>${fmt(Math.round(mSt.p))}</strong></div><div class="iv-lg-row"><span>Coste</span><strong data-iv-cost="${def.key}">${costTxt}</strong></div></div><div class="iv-lg-foot">${esc(footTxt)}</div></article>`;
  }).join("");
  const summaryBox=`<div class="box iv-lvl-bar"><label for="iv-cur-lvl">Nivel actual: <strong id="iv-cur-lvl-val">${lv(IV_CUR_LVL)}</strong> (PC <strong id="iv-cur-cp-val">${fmt(curCp)}</strong>)</label><input type="range" id="iv-cur-lvl" min="1" max="50" step="0.5" value="${IV_CUR_LVL}" style="--pct:${((IV_CUR_LVL-1)/49*100).toFixed(2)}%" aria-label="Nivel actual del Pokémon"><div class="iv-sum-r4">${[1,15,20,25].map(nl=>`<button type="button" class="flt-btn" data-iv-quick-lvl="${nl}" aria-pressed="${IV_CUR_LVL===nl?"true":"false"}">Nv. ${nl}</button>`).join("")}</div></div><div class="iv-league-grid">${cardsHtml}</div>`;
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
        <div class="tw" tabindex="0"><table class="iv-table"><thead><tr>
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

  let ctxHtml="";
  if(rAct&&rAct.me){
    const spPctNum=(rAct.me.p/rAct.best.p)*100;
    const spGap=(100-spPctNum).toFixed(2).replace(".",",");
    const needsXl=rAct.me.l>40;
    const lgArr=(typeof DATA!=="undefined"&&activeLg!=="little"&&Array.isArray(DATA[activeLg]))?DATA[activeLg]:null;
    const rkIdx=lgArr?lgArr.findIndex(r=>r&&(r.i===x[0]||r[0]===x[0])):-1;
    const metaTxt=rkIdx>=0?`#${rkIdx+1} en el ranking cargado`:(lgArr?`Fuera del Top ${lgArr.length} cargado`:`Sin ranking cargado en esta vista`);
    ctxHtml=`<section class="box iv-context" id="iv-context" aria-label="Contexto de inversión">
      <p class="mu" style="margin:0 0 6px"><strong>Contexto objetivo para tu ${x[1]} (${rAct.me.a}/${rAct.me.d}/${rAct.me.h}):</strong></p>
      <ul style="margin:0;padding-left:18px;display:grid;gap:4px">
        <li><strong>Stat Product:</strong> ${pc(rAct.me.p,rAct.best.p)} % del #1${spPctNum<99.99?` (−${spGap} %)`:""} · Puesto #${fmt(rAct.rank)} de ${fmt(rAct.n)}.</li>
        <li><strong>Caramelos XL:</strong> ${needsXl?`Sí requiere XL (sube hasta Nv. ${lv(rAct.me.l)}).`:`No requiere XL (tope Nv. ${lv(rAct.me.l)}).`}</li>
        <li><strong>Meta de la liga:</strong> ${metaTxt}.</li>
      </ul>
    </section>`;
  }
  const prevCmp=(typeof document!=="undefined"&&typeof document.getElementById==="function")?document.getElementById("iv-cmp-details"):null;
  const keepCmpOpen=Boolean(prevCmp&&prevCmp.open);
  const cmpHtml=renderIvComparator(s,rAct,rAct?rAct.best.p:1);
  o.innerHTML=`${headerHtml}${warnHtml}${summaryBox}${tableHtml}${ctxHtml}${cmpHtml}`;
  if(keepCmpOpen&&typeof document!=="undefined"&&typeof document.getElementById==="function"){
    const nextCmp=document.getElementById("iv-cmp-details");
    if(nextCmp)nextCmp.open=true;
  }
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
