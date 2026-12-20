/* ANALIZADOR DE EQUIPO */
let TEAM_SEL=[null,null,null];
const TEAM_AC=[{list:[],idx:-1},{list:[],idx:-1},{list:[],idx:-1}];
let SUG_NO_XL=false;
let SUG_NO_SHADOW=false;
let SUG_STRATEGY="abc";
let SUG_OPEN=false;
if(typeof document!=="undefined"&&typeof document.addEventListener==="function"){
  document.addEventListener("toggle",e=>{
    if(e.target&&e.target.id==="eq-sug-details")SUG_OPEN=Boolean(e.target.open);
  },true);
}
let SUG_REPLACE_SLOT=null;
let SUG_COMPARE=null;
let TEAM_B_INPUT="";
let EQ_FEATURED_OPEN=null;
let EQ_FEATURED_LAST_KEY="";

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
  const topLvl=Number(p.l)>50?51:50;
  if(lim<10000&&typeof league==="function"){
    const r=league(stats,lim,[0,15,15],topLvl,0);
    if(r&&r.best&&Number.isFinite(r.best.cp))return r.best.cp;
  }
  const lvl=Number.isFinite(Number(p.l))?Number(p.l):topLvl;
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
  if(TEAM_MOVE_OVERRIDES&&TEAM_MOVE_OVERRIDES[slot])TEAM_MOVE_OVERRIDES[slot]={};
  SUG_REPLACE_SLOT=null;
  $("t"+slot).value=item.p.n;
  closeTeamDropdown(slot);
  updateTeamClearButtons();
  team();
}

function clearTeamSlot(slot,focusInput=true){
  TEAM_SEL[slot]=null;
  if(TEAM_MOVE_OVERRIDES&&TEAM_MOVE_OVERRIDES[slot])TEAM_MOVE_OVERRIDES[slot]={};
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
  TEAM_MOVE_OVERRIDES=[{},{},{}];
  SUG_REPLACE_SLOT=null;
  SUG_COMPARE=null;
  EQ_FEATURED_OPEN=null;
  EQ_FEATURED_LAST_KEY="";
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
function resolveStableMoveId(mv){
  if(!mv)return"";
  if(typeof mv==="string"){
    const clean=mv.trim();
    const mvMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
    if(mvMap[clean])return clean;
    const hit=Object.entries(mvMap).find(([,v])=>v&&v.n===clean);
    return hit?hit[0]:"";
  }
  if(typeof mv==="object"){
    if(typeof mv.id==="string"&&mv.id.trim())return mv.id.trim();
    if(typeof mv.n==="string"&&mv.n.trim())return resolveStableMoveId(mv.n);
  }
  return"";
}
function encodeTeamMovesParam(T){
  if(!Array.isArray(T)||T.length!==3||!T.some(p=>p&&p._customMoves))return"";
  const slots=T.map(p=>{
    const fId=resolveStableMoveId(p.f);
    const c0Id=Array.isArray(p.m)&&p.m[0]?resolveStableMoveId(p.m[0]):"";
    const c1Id=Array.isArray(p.m)&&p.m[1]?resolveStableMoveId(p.m[1]):"";
    return `${fId}.${c0Id}.${c1Id}`;
  });
  return slots.some(s=>s!=="..")?`v1:${slots.join(",")}`:"";
}
function parseAndApplySharedMoves(spIds,movesParam){
  TEAM_MOVE_OVERRIDES=[{},{},{}];
  if(typeof movesParam!=="string"||!movesParam.trim()||!Array.isArray(spIds)||spIds.length!==3)return;
  const parts=movesParam.trim().replace(/^v1:/i,"").split(",");
  if(parts.length!==3)return;
  const mvMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  parts.forEach((slotStr,slot)=>{
    const sid=typeof normSpeciesId==="function"?normSpeciesId(spIds[slot]):String(spIds[slot]||"").trim().toLowerCase();
    const pool=getSpeciesMovePoolFromDex(sid);
    const [fRaw="",c0Raw="",c1Raw=""]=slotStr.split(".");
    const ov={};
    const validMv=(id,list)=>{
      const k=String(id||"").trim().toUpperCase();
      if(!k)return"";
      if(list.length)return list.some(m=>m.id===k)?k:"";
      return mvMap[k]?k:"";
    };
    const fOk=validMv(fRaw,pool.fast),c0Ok=validMv(c0Raw,pool.charged),c1Ok=validMv(c1Raw,pool.charged);
    if(fOk)ov.f=fOk;
    if(c0Ok)ov.c0=c0Ok;
    if(c1Ok)ov.c1=c1Ok;
    TEAM_MOVE_OVERRIDES[slot]=ov;
  });
}
function buildTeamShareUrl(){
  const lg=$("tleague").value;
  const resolved=TEAM_SEL.map((val,slot)=>val!=null?resolveTeamSlotItem(lg,val):null).filter(Boolean);
  const T=resolved.map((r,slot)=>getTeamMonWithMoves(r.mon,slot)).filter(Boolean);
  if(T.length<3||new Set(T.map(p=>p.i)).size<3)return"";
  const slugs=T.map(p=>p.i).join(",");
  const movesEncoded=encodeTeamMovesParam(T);
  const movesParam=movesEncoded?`&moves=${encodeURIComponent(movesEncoded)}`:"";
  if(typeof location!=="undefined"&&(location.protocol==="http:"||location.protocol==="https:")){
    const origin=location.origin&&location.origin!=="null"?location.origin:"https://vivrego.eduardoedu1223r.workers.dev";
    const lgParam=lg&&lg!=="super"?`&league=${encodeURIComponent(lg)}`:"";
    return `${origin}/analizador-equipos/?team=${slugs}${lgParam}${movesParam}`;
  }
  const baseUrl=location.href.split("#")[0];
  const hashMoves=movesEncoded?`?moves=${encodeURIComponent(movesEncoded)}`:"";
  return `${baseUrl}#equipo=${lg}:${slugs}${hashMoves}`;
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
  const lg=$("tleague").value;
  const resolved=TEAM_SEL.map((val,slot)=>val!=null?resolveTeamSlotItem(lg,val):null).filter(Boolean);
  if(resolved.length<3||new Set(resolved.map(r=>r.mon.i)).size<3)return;
  const T=resolved.map((r,slot)=>getTeamMonWithMoves(r.mon,slot)).filter(Boolean);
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

    const allMoves=T.flatMap(p=>[p.f,...p.m]);
    const covAll=TY.filter(t=>allMoves.some(m=>mx(m.t,[t])>1));
    const wk=TY.filter(a=>T.filter(p=>mx(a,p.t)>1).length>=2);
    const rLead=bestRole(T,"inicios"),rSwitch=bestRole(T,"cambios"),rCloser=bestRole(T,"cerradores");
    const hasAnyRole=Boolean(rLead||rSwitch||rCloser);
    const roleSubParts=[];
    if(rSwitch)roleSubParts.push(`Cambio seguro: ${rSwitch.p.n}`);
    if(rCloser)roleSubParts.push(`Cerrador: ${rCloser.p.n}`);

    const cardGap=20,cardW=(W-80-cardGap*2)/3,cardH=318,cardY=114;
    T.forEach((p,pos)=>{
      const cx=40+pos*(cardW+cardGap),rkLbl=resolved[pos].rk?`#${resolved[pos].rk}`:"Dex";
      rrect(ctx,cx,cardY,cardW,cardH,16);
      ctx.fillStyle="#172742";
      ctx.fill();
      ctx.strokeStyle="#2a3d5f";
      ctx.lineWidth=1.5;
      ctx.stroke();

      ctx.font='800 18px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#6db2ff";
      ctx.textBaseline="alphabetic";
      ctx.fillText(rkLbl,cx+20,cardY+36);

      const roleTag=rLead&&rLead.p.i===p.i?"Lead":rSwitch&&rSwitch.p.i===p.i?"Cambio seguro":rCloser&&rCloser.p.i===p.i?"Cerrador":evaluateMemberEnergyAndRole(p).primaryRole;
      if(roleTag){
        drawChip(ctx,cx+74,cardY+16,fitText(ctx,roleTag,135),null,"#0f1a2e","#6db2ff","#eaf0fb");
      }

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
      ctx.fillStyle="#c7d4ea";
      ctx.textBaseline="alphabetic";
      ctx.fillText("RÁPIDO",cx+20,cardY+136);
      const fastLabel=fitText(ctx,mn(p.f)+(p.f.x?"*":""),cardW-68);
      drawChip(ctx,cx+20,cardY+144,fastLabel,TC[p.f.t]||"#888","#0f1a2e","#2a3d5f","#eaf0fb");

      ctx.font='600 13px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#c7d4ea";
      ctx.textBaseline="alphabetic";
      ctx.fillText("CARGADOS",cx+20,cardY+198);
      let my=cardY+206;
      p.m.slice(0,2).forEach(m=>{
        const mLabel=fitText(ctx,mn(m)+(m.x?"*":""),cardW-68);
        drawChip(ctx,cx+20,my,mLabel,TC[m.t]||"#888","#0f1a2e","#2a3d5f","#eaf0fb");
        my+=36;
      });
    });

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
        main:hasAnyRole?(rLead?`Lead: ${rLead.p.n}`:"Roles del trío"):"Roles no disponibles en esta liga",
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
      ctx.fillStyle="#c7d4ea";
      ctx.textBaseline="alphabetic";
      ctx.fillText(mt.title,mx0+22,sumY+32);

      ctx.font='800 21px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle=mt.accent;
      ctx.fillText(fitText(ctx,mt.main,colW-44),mx0+22,sumY+64);

      ctx.font='400 14px "Bricolage Grotesque",system-ui,sans-serif';
      ctx.fillStyle="#c7d4ea";
      ctx.fillText(fitText(ctx,mt.sub,colW-44),mx0+22,sumY+92);
    });

    ctx.font='600 14px "Bricolage Grotesque",system-ui,sans-serif';
    ctx.fillStyle="#dbe6f7";
    ctx.textBaseline="middle";
    ctx.fillText("VivreGO · Herramientas PvP en español",42,594);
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
  if(!attMon||!defMon||attMon._customMoves||defMon._customMoves)return null;
  if(attMon.mu&&typeof attMon.mu[defMon.i]==="number"&&Number.isFinite(attMon.mu[defMon.i])){
    return attMon.mu[defMon.i];
  }
  if(defMon.mu&&typeof defMon.mu[attMon.i]==="number"&&Number.isFinite(defMon.mu[attMon.i])){
    return 1000-defMon.mu[attMon.i];
  }
  return null;
}
const LEAGUE_SIM_STATS_CACHE=new Map();
const SIM_1V1_CACHE=new Map();
function resolveLeagueSimStats(mon,lg){
  if(!mon)return null;
  const sid=String(mon.i||"");
  const isShadow=sid.endsWith("_shadow");
  const lim=typeof LEAGUES!=="undefined"&&LEAGUES[lg]&&LEAGUES[lg].cpLimit?LEAGUES[lg].cpLimit:1500;
  const topLvl=Number(mon.l)>50?51:50;
  const cacheKey=`${sid}|${lim}|${topLvl}|${DEX_STATS_LEN}`;
  if(LEAGUE_SIM_STATS_CACHE.has(cacheKey))return LEAGUE_SIM_STATS_CACHE.get(cacheKey);
  const st=getBaseStatsForSpecies(sid);
  if(!st){LEAGUE_SIM_STATS_CACHE.set(cacheKey,null);return null;}
  let ivA=4,ivD=14,ivH=14,mult=null;
  if(lim>=10000){
    ivA=15;ivD=15;ivH=15;
    const lvl=Number.isFinite(Number(mon.l))?Number(mon.l):topLvl;
    mult=typeof cpm==="function"?cpm(lvl):(lvl>=51?0.8453:0.84029999);
  }else if(typeof league==="function"&&typeof cpm==="function"){
    const r=league([st.a,st.d,st.h],lim,[0,15,15],topLvl,0);
    if(r&&r.best&&Array.isArray(r.best.iv)&&Number.isFinite(r.best.l)){[ivA,ivD,ivH]=r.best.iv;mult=cpm(r.best.l);}
  }
  if(!Number.isFinite(mult)||mult<=0){
    const denom=Math.max(1,(st.a+ivA)*Math.sqrt(Math.max(1,(st.d+ivD)*(st.h+ivH))));
    mult=Math.max(0.094,Math.min(0.84029999,Math.sqrt((lim*10)/denom)));
  }
  const res={atk:(st.a+ivA)*mult*(isShadow?1.2:1.0),def:(st.d+ivD)*mult*(isShadow?0.8333333:1.0),hp:Math.max(10,Math.floor((st.h+ivH)*mult))};
  LEAGUE_SIM_STATS_CACHE.set(cacheKey,res);
  return res;
}
function calcGoMoveDamage(move,attMon,defMon,attStats,defStats){
  const pow=Number(move&&move.p);
  if(!Number.isFinite(pow)||pow<=0)return 1;
  const mType=move&&move.t?move.t:"normal";
  const stab=Array.isArray(attMon&&attMon.t)&&attMon.t.includes(mType)?1.2:1.0;
  const eff=typeof mx==="function"?mx(mType,(defMon&&defMon.t)||[]):1.0;
  return Math.floor(0.5*pow*(attStats.atk/Math.max(1,defStats.def))*stab*eff)+1;
}
function simMonSig(m){
  if(!m)return "";
  const f=m.f?`${m.f.n||m.f.i||m.f.t}:${m.f.p||0}:${m.f.g||0}:${m.f.u||0}`:"";
  const ch=Array.isArray(m.m)?m.m.map(c=>`${c.n||c.i||c.t}:${c.p||0}:${c.e||0}`).join(","):"";
  return `${m.i||m.n}|${m.l||0}|${f}|${ch}`;
}
function simulate1v1Matchup(attMon,defMon,lg){
  const activeLg=lg||(typeof $==="function"&&$("tleague")?$("tleague").value:"super");
  const simKey=`${activeLg}|${DEX_STATS_LEN}|${simMonSig(attMon)}|${simMonSig(defMon)}`;
  if(SIM_1V1_CACHE.has(simKey))return SIM_1V1_CACHE.get(simKey);
  const stA=resolveLeagueSimStats(attMon,activeLg),stB=resolveLeagueSimStats(defMon,activeLg);
  const fA=attMon&&attMon.f?attMon.f:null,fB=defMon&&defMon.f?defMon.f:null;
  if(!(stA&&stB&&fA&&fB&&Number.isFinite(Number(fA.p))&&Number.isFinite(Number(fB.p)))){
    const net=pairScore(attMon,defMon)-pairScore(defMon,attMon);
    const out={rating:Math.max(0,Math.min(1000,Math.round(500+net*55))),net,usedPhysics:false};
    if(SIM_1V1_CACHE.size>4000)SIM_1V1_CACHE.clear();
    SIM_1V1_CACHE.set(simKey,out);
    return out;
  }
  const prep=(mon,opp,s1,s2)=>{
    const f=mon.f,fTurns=Math.max(1,Math.round(Number(f.u)||1)),fEnergy=Math.max(1,Number(f.g)||1),fDmg=calcGoMoveDamage(f,mon,opp,s1,s2);
    const ch=(Array.isArray(mon.m)?mon.m:[]).filter(c=>c&&Number.isFinite(Number(c.e))&&Number(c.e)>0).map(c=>{const e=Number(c.e),d=calcGoMoveDamage(c,mon,opp,s1,s2);return{energy:e,dmg:d,dpe:d/e};});
    return{fTurns,fEnergy,fDmg,bestCharged:[...ch].sort((x,y)=>y.dpe-x.dpe||x.energy-y.energy)[0]||null,baitCharged:[...ch].sort((x,y)=>x.energy-y.energy||y.dpe-x.dpe)[0]||null};
  };
  const mA=prep(attMon,defMon,stA,stB),mB=prep(defMon,attMon,stB,stA);
  let hpA=stA.hp,hpB=stB.hp,enA=0,enB=0,shA=1,shB=1,cdA=0,cdB=0;
  const pick=(m,en,sh)=>!m.bestCharged?null:(sh>0&&m.baitCharged&&en>=m.baitCharged.energy&&(en<m.bestCharged.energy||m.baitCharged.energy<m.bestCharged.energy)?m.baitCharged:(en>=m.bestCharged.energy?m.bestCharged:(m.baitCharged&&en>=m.baitCharged.energy?m.baitCharged:null)));
  for(let t=0;t<360&&hpA>0&&hpB>0;t++){
    const aR=cdA===0,bR=cdB===0,cA=aR?pick(mA,enA,shB):null,cB=bR?pick(mB,enB,shA):null;
    if(cA||cB){
      const a1=cA&&(!cB||stA.atk>=stB.atk);
      const go=isA=>{if(isA&&cA&&hpA>0&&hpB>0){enA-=cA.energy;if(shB>0){shB--;hpB-=1;}else hpB-=cA.dmg;cdA=1;}else if(!isA&&cB&&hpA>0&&hpB>0){enB-=cB.energy;if(shA>0){shA--;hpA-=1;}else hpA-=cB.dmg;cdB=1;}};
      if(a1){go(true);go(false);}else{go(false);go(true);}
      if(aR&&!cA){hpB-=mA.fDmg;enA=Math.min(100,enA+mA.fEnergy);cdA=mA.fTurns;}
      if(bR&&!cB){hpA-=mB.fDmg;enB=Math.min(100,enB+mB.fEnergy);cdB=mB.fTurns;}
    }else{
      if(aR){hpB-=mA.fDmg;enA=Math.min(100,enA+mA.fEnergy);cdA=mA.fTurns;}
      if(bR){hpA-=mB.fDmg;enB=Math.min(100,enB+mB.fEnergy);cdB=mB.fTurns;}
    }
    if(cdA>0)cdA--;if(cdB>0)cdB--;
  }
  hpA=Math.max(0,hpA);hpB=Math.max(0,hpB);let rating=500;
  if(hpA>0&&hpB<=0)rating=Math.min(1000,Math.max(501,500+Math.round((hpA/stA.hp)*500)));
  else if(hpB>0&&hpA<=0)rating=Math.max(0,Math.min(499,500-Math.round((hpB/stB.hp)*500)));
  else if(hpA!==hpB)rating=Math.max(0,Math.min(1000,Math.round(500+((hpA/stA.hp)-(hpB/stB.hp))*500)));
  const out={rating,net:(rating-500)/55,usedPhysics:true};
  if(SIM_1V1_CACHE.size>4000)SIM_1V1_CACHE.clear();
  SIM_1V1_CACHE.set(simKey,out);
  return out;
}
function evaluate1v1Outcome(myMon,threatMon,lg){
  const r=getMatchupRating(myMon,threatMon);
  if(r!==null)return{rating:r,wins:r>500,loses:r<500,source:"pvpoke",isHeuristic:false,customMoves:false};
  const sim=simulate1v1Matchup(myMon,threatMon,lg),customMoves=Boolean(myMon&&myMon._customMoves);
  return{rating:sim.rating,net:sim.net,wins:sim.rating>500,loses:sim.rating<500,source:customMoves?"heuristica_custom":"heuristica",isHeuristic:true,customMoves,usedPhysics:sim.usedPhysics};
}
const TEAM_THREAT_TOP_N=30;
const TEAM_SUGGEST_TOP_M=100;
function analyzeTeamThreats1v1(T,list,lg){
  if(!Array.isArray(T)||!Array.isArray(list))return[];
  const chosenIds=new Set(T.map(p=>p.i));
  const res=list.slice(0,TEAM_THREAT_TOP_N).map((p,idx)=>({p,rk:idx+1})).filter(({p})=>!chosenIds.has(p.i)).map(({p,rk})=>{
    const typeInfo=analyzeThreat(p,rk,T),outcomes=T.map(myMon=>({myMon,...evaluate1v1Outcome(myMon,p,lg)}));
    const winners=outcomes.filter(o=>o.wins),losers=outcomes.filter(o=>o.loses),unanswered=winners.length===0&&losers.length>0;
    const usedPvpoke=outcomes.some(o=>o.source==="pvpoke"),hasHeuristic=outcomes.some(o=>o.isHeuristic);
    return{...typeInfo,outcomes,winners,losers,unanswered,usedPvpoke,hasHeuristic,isMixed:usedPvpoke&&hasHeuristic};
  })
    .filter(item=>item.unanswered||item.losers.length>=2||item.dblHits>=1||(item.threatMoves.length>0&&item.hitMembers.length>=2))
    .sort((a,b)=>(Number(b.unanswered)-Number(a.unanswered))||(b.losers.length-a.losers.length)||(a.winners.length-b.winners.length)||(b.dblHits-a.dblHits)||(a.rk-b.rk));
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
  return `<details class="box"><summary style="display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px"><strong>${esc(uiMeta.title)}</strong>${uiMeta.badge}</summary><p class="mu">${esc(uiMeta.desc)}</p><div class="meta-list">${metaCards}</div></details>`;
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
  const poolSize=Math.min(list.length,TEAM_SUGGEST_TOP_M);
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
        <option value="aba"${SUG_STRATEGY==="aba"?" selected":""}>Protegido (ABA)</option>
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
  }else if(SUG_STRATEGY==="aba"){
    if(baseSharedWeak.length===1){
      strategyDesc=`<p class="mu" style="margin-bottom:6px">Modo <strong>ABA (cerrando trío)</strong>: tus Pokémon A1 (Inicio) y A2 (Cerrador) comparten debilidad a <strong>${esc(TN[baseSharedWeak[0]]||baseSharedWeak[0])}</strong>; se prioriza un <strong>cambio seguro B</strong> que la resista y proteja al núcleo.</p>`;
    }else{
      strategyDesc=`<p class="mu" style="margin-bottom:6px">Modo <strong>ABA (protegido)</strong>: busca cubrir la debilidad compartida entre Inicio y Cerrador con un cambio seguro B resistente.</p>`;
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

  const threats1v1=isCompleteTrio?analyzeTeamThreats1v1(T,list,lg):[];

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

  const sugOpen=(SUG_OPEN||!isCompleteTrio||SUG_NO_XL||SUG_NO_SHADOW||SUG_STRATEGY!=="abc"||SUG_REPLACE_SLOT!=null)?" open":"";return `<details class="box" id="eq-sug-details"${sugOpen}><summary><strong>${esc(boxTitle)}</strong></summary>${introHtml}${controlsHtml}<div id="sug-compare-panel" hidden></div>${candHtml}${heuristicNote}</details>`;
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
  const threats1v1=analyzeTeamThreats1v1(T,list,lg);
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
  const legacySet=new Set(Array.isArray(row[5][2])?row[5][2]:[]);
  const toMoveObj=mid=>{
    if(typeof mid!=="string"||!mid)return null;
    const info=mvMap[mid];
    if(!info)return null;
    const isLeg=Boolean(info.x||info.legacy||info.lg||legacySet.has(mid));
    return Object.assign({id:mid,x:isLeg},info);
  };
  const fast=(Array.isArray(row[5][0])?row[5][0]:[]).map(toMoveObj).filter(Boolean);
  const charged=(Array.isArray(row[5][1])?row[5][1]:[]).map(toMoveObj).filter(Boolean);
  return{fast,charged};
}
function getTeamMonWithMoves(mon,slot){
  if(!mon||typeof mon!=="object")return mon;
  const ov=(TEAM_MOVE_OVERRIDES&&TEAM_MOVE_OVERRIDES[slot])||{};
  const pool=getSpeciesMovePoolFromDex(mon.i);
  const mvMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  const resolveByKey=key=>{
    if(!key)return null;
    if(mvMap[key])return Object.assign({id:key},mvMap[key]);
    const entry=Object.entries(mvMap).find(([,v])=>v&&v.n===key);
    return entry?Object.assign({id:entry[0]},entry[1]):null;
  };
  let fast=mon.f;
  if(ov.f){
    const found=pool.fast.find(m=>m.n===ov.f||m.id===ov.f)||resolveByKey(ov.f);
    if(found)fast=found;
  }
  const baseCharged=Array.isArray(mon.m)?mon.m:[];
  const slotCount=Math.max(baseCharged.length,(ov.c0?1:0)+(ov.c1?1:0));
  const charged=[];
  for(let idx=0;idx<slotCount;idx++){
    const key=idx===0?"c0":"c1";
    const ovVal=ov[key];
    if(ovVal){
      const found=pool.charged.find(cm=>cm.n===ovVal||cm.id===ovVal)||resolveByKey(ovVal);
      if(found){charged.push(found);continue;}
    }
    if(baseCharged[idx])charged.push(baseCharged[idx]);
  }
  const fastChanged=Boolean(fast&&mon.f&&fast.n!==mon.f.n);
  const chargedChanged=charged.length!==baseCharged.length||charged.some((cm,idx)=>!baseCharged[idx]||cm.n!==baseCharged[idx].n);
  const customMoves=Boolean(mon._customMoves||fastChanged||chargedChanged);
  return Object.assign({},mon,{f:fast,m:charged,_customMoves:customMoves,mu:customMoves?null:mon.mu});
}

let FEATURED_TEAMS_CACHE=null;
let FEATURED_TEAMS_PROMISE=null;

async function loadFeaturedTeams(){
  if(FEATURED_TEAMS_CACHE)return FEATURED_TEAMS_CACHE;
  if(FEATURED_TEAMS_PROMISE)return FEATURED_TEAMS_PROMISE;
  FEATURED_TEAMS_PROMISE=(async()=>{
    try{
      if(typeof fetchJson!=="function")return[];
      const data=await fetchJson("data/equipos_destacados.json");
      if(Array.isArray(data)){
        FEATURED_TEAMS_CACHE=data;
        return data;
      }
    }catch(_){}
    return[];
  })().finally(()=>{
    FEATURED_TEAMS_PROMISE=null;
  });
  return FEATURED_TEAMS_PROMISE;
}

function resolveFeaturedSpeciesName(sid,lg){
  const list=Array.isArray(DATA[lg])?DATA[lg]:[];
  const hit=list.find(p=>p&&p.i===sid);
  if(hit&&hit.n)return hit.n;
  if(typeof DEX!=="undefined"&&Array.isArray(DEX)){
    const dRow=DEX.find(x=>Array.isArray(x)&&x[0]===sid);
    if(dRow&&dRow[1])return dRow[1];
  }
  return String(sid||"");
}

function resolveFeaturedMoveName(mid){
  if(!mid)return"";
  const mvMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  return(mvMap[mid]&&mvMap[mid].n)?mvMap[mid].n:String(mid);
}

function applyFeaturedTeam(lg,teamObj){
  if(!teamObj||!Array.isArray(teamObj.pokemon)||teamObj.pokemon.length!==3)return;
  const list=Array.isArray(DATA[lg])?DATA[lg]:[];
  SUG_REPLACE_SLOT=null;
  SUG_COMPARE=null;
  EQ_FEATURED_OPEN=false;
  TEAM_MOVE_OVERRIDES=[{},{},{}];
  teamObj.pokemon.forEach((spec,slot)=>{
    const sid=String(spec&&spec.id?spec.id:"").trim();
    const listIdx=list.findIndex(x=>x&&x.i===sid);
    TEAM_SEL[slot]=listIdx>=0?listIdx:sid;
    const inp=$("t"+slot);
    if(inp)inp.value=resolveFeaturedSpeciesName(sid,lg);
    closeTeamDropdown(slot);
    const ov={};
    if(spec&&spec.fastMove)ov.f=resolveFeaturedMoveName(spec.fastMove);
    if(spec&&Array.isArray(spec.chargedMoves)){
      if(spec.chargedMoves[0])ov.c0=resolveFeaturedMoveName(spec.chargedMoves[0]);
      if(spec.chargedMoves[1])ov.c1=resolveFeaturedMoveName(spec.chargedMoves[1]);
    }
    TEAM_MOVE_OVERRIDES[slot]=ov;
  });
  updateTeamClearButtons();
  const resEl=$("res");
  if(resEl)resEl.scrollTop=0;
  team();
}

async function renderFeaturedTeams(lg){
  const mount=$("eq-featured-mount");
  if(!mount)return;
  const shouldOpen=Boolean(EQ_FEATURED_OPEN);
  const renderKey=`${lg}|${shouldOpen?1:0}`;
  if(EQ_FEATURED_LAST_KEY===renderKey&&!mount.hidden)return;
  const teams=await loadFeaturedTeams();
  const curLg=$("tleague")?$("tleague").value:lg;
  if(curLg!==lg)return;
  const normLg=String(lg||"").trim().toLowerCase();
  const matched=teams.filter(t=>t&&typeof t.liga==="string"&&t.liga.trim().toLowerCase()===normLg&&Array.isArray(t.pokemon)&&t.pokemon.length===3);
  if(!matched.length){
    EQ_FEATURED_LAST_KEY=renderKey;
    mount.hidden=true;
    mount.replaceChildren();
    return;
  }
  const mkList=(arr)=>domEl("ul",{className:"eq-featured-ul"},arr.map(x=>domEl("li",{text:String(x)})));
  const cards=matched.map(t=>{
    const memberNodes=t.pokemon.map(spec=>{
      const name=resolveFeaturedSpeciesName(spec.id,lg);
      const fTxt=resolveFeaturedMoveName(spec.fastMove);
      const cTxt=(Array.isArray(spec.chargedMoves)?spec.chargedMoves:[]).map(resolveFeaturedMoveName).filter(Boolean).join(" / ");
      return domEl("div",{className:"eq-featured-member"},
        domEl("strong",{text:`${name}${spec.rol?" · "+spec.rol:""}`}),
        domEl("span",{className:"mu",style:{margin:"0"},text:`${fTxt}${cTxt?" + "+cTxt:""}`})
      );
    });
    const badges=[];
    if(t.estructura)badges.push(domEl("span",{className:"tag",text:`Estructura ${t.estructura}`}));
    if(t.perfil)badges.push(domEl("span",{className:"tag",text:t.perfil}));
    const loadBtn=domEl("button",{type:"button",className:"btn-sm","data-testid":"featured-team-load-btn",text:"Cargar en el analizador"});
    loadBtn.onclick=()=>applyFeaturedTeam(lg,t);
    const guideRows=[];
    if(t.como_jugarlo)guideRows.push(domEl("p",{className:"eq-featured-note"},domEl("strong",{text:"Cómo jugarlo: "}),t.como_jugarlo));
    if(t.cuando_no_usarlo)guideRows.push(domEl("p",{className:"eq-featured-note"},domEl("strong",{text:"Cuándo evitarlo: "}),t.cuando_no_usarlo));
    if(t.debilidades)guideRows.push(domEl("p",{className:"eq-featured-note"},domEl("strong",{text:"Debilidades clave: "}),t.debilidades));
    if(Array.isArray(t.amenazas)&&t.amenazas.length)guideRows.push(domEl("p",{className:"eq-featured-note"},domEl("strong",{text:"Amenazas principales: "}),t.amenazas.join(", ")));
    if(Array.isArray(t.sustitutos)&&t.sustitutos.length)guideRows.push(domEl("div",{className:"eq-featured-subs"},domEl("strong",{text:"Sustitutos viables:"}),mkList(t.sustitutos)));
    const guideBox=guideRows.length?domEl("details",{className:"eq-featured-guide"},
      domEl("summary",{text:"Ver plan de juego, sustitutos y amenazas"}),
      domEl("div",{className:"eq-featured-guide-body"},guideRows)
    ):null;
    return domEl("article",{className:"eq-featured-card","data-testid":"featured-team-card"},
      domEl("div",{className:"eq-featured-head"},
        domEl("div",{},
          badges.length?domEl("div",{className:"pills",style:{marginBottom:"4px"}},badges):null,
          domEl("strong",{"data-testid":"featured-team-title",text:t.titulo||"Equipo destacado"}),
          t.descripcion?domEl("p",{className:"mu","data-testid":"featured-team-desc",style:{margin:"3px 0 0"},text:t.descripcion}):null
        ),
        loadBtn
      ),
      domEl("div",{className:"eq-featured-members","data-testid":"featured-team-members"},memberNodes),
      t.coste_estimado?domEl("p",{className:"eq-featured-cost","data-testid":"featured-team-cost",text:`Coste estimado: ${t.coste_estimado}`}):null,
      guideBox
    );
  });
  const box=domEl("details",{className:"box eq-featured-box",open:shouldOpen},
    domEl("summary",{className:"eq-featured-sum"},
      domEl("h2",{className:"eq-featured-title",text:"Equipos destacados"}),
      domEl("span",{className:"tag",text:`${cards.length} ${cards.length===1?"equipo":"equipos"}`})
    ),
    domEl("div",{className:"eq-featured-grid"},cards)
  );
  if(typeof box.addEventListener==="function"){
    box.addEventListener("toggle",()=>{
      EQ_FEATURED_OPEN=box.open;
      EQ_FEATURED_LAST_KEY=`${lg}|${box.open?1:0}`;
    });
  }
  EQ_FEATURED_LAST_KEY=renderKey;
  mount.replaceChildren(box);
  mount.hidden=false;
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
  return `<section class="box eq-energy-box"><h2>Ritmo de energía y conteo de básicos del trío</h2><ul class="eq-energy-list">${rows}</ul>${pressureNote}</section>`;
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
  if($("eq-featured-mount"))renderFeaturedTeams(lg);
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
        <div class="eq-card-z1"><div class="tm-card-head"><span class="tm-rk">${rkLbl}</span><h2>${esc(mon.n)}</h2></div>${cpMax?`<span class="eq-cp-max">${fmt(cpMax)} PC</span>`:""}</div>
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
    const costBadge=(p.c!=null&&p.c>50000)?'<span class="tag">'+(p.c/1000)+'k</span>':"";
    const pool=getSpeciesMovePoolFromDex(p.i);
    const baseLegacyNames=new Set([p.f,...p.m].filter(m=>m&&(m.x||m.lg)).map(m=>m.n));const isLegacyOpt=m=>Boolean(m&&(m.x||m.lg||baseLegacyNames.has(m.n)));const fastSel=pool.fast.length>1
      ?`<select class="tm-move-sel" data-team-move="${slotPos}" data-move-kind="f" aria-label="Ataque rápido de ${esc(p.n)}">${pool.fast.map(m=>`<option value="${esc(m.n)}"${p.f&&m.n===p.f.n?" selected":""}>${esc(m.n)}${isLegacyOpt(m)?" *":""}</option>`).join("")}</select>`
      :pill(p.f);
    const chargedSel=pool.charged.length>1&&p.m.length
      ?p.m.map((cm,cIdx)=>`<select class="tm-move-sel" data-team-move="${slotPos}" data-move-kind="c${cIdx}" aria-label="Ataque cargado ${cIdx+1} de ${esc(p.n)}">${pool.charged.map(m=>`<option value="${esc(m.n)}"${cm&&m.n===cm.n?" selected":""}>${esc(m.n)}${isLegacyOpt(m)?" *":""}</option>`).join("")}</select>`).join("")
      :p.m.map(pill).join("");
    return `<article class="box eq-trio-card">
      <div class="eq-card-z1">
        <div class="tm-card-head"><span class="tm-rk">${rkLbl}</span><h2>${esc(p.n)}</h2></div>
        ${cpMax?`<span class="eq-cp-max">${fmt(cpMax)} PC</span>`:""}
      </div>
      <div class="eq-card-z2"><div class="pills">${p.t.map(tpill).join("")}${costBadge}${tagsHtml(p)}</div><span class="tag ok">${esc(er.primaryRole)}</span></div>
      <div class="eq-card-z4">
        <div class="eq-move-line"><span class="eq-move-head">${p.f?eqTypeSvg(p.f.t):""}<span class="tm-lbl">Rápido:</span></span>${fastSel}</div>
        <div class="eq-move-line"><span class="eq-move-head">${p.m[0]?eqTypeSvg(p.m[0].t):""}<span class="tm-lbl">Cargados:</span></span><div class="eq-charged-wrap">${chargedSel}</div></div>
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
  const covGridHtml=`<div class="eq-cov-grid">${TY.map(t=>`<span class="eq-cov-pill ${covTotalSet.has(t)?"is-covered":"is-missing"}">${eqTypeSvg(t)}<span class="eq-cov-name">${esc(TN[t]||t)}</span></span>`).join("")}</div>`;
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
  let structureLbl="ABC (Equilibrado)";
  let structureTag='<span class="tag ok">ABC · Sinergia Sólida</span>';
  let synergyExplain="Ningún tipo golpea súper eficaz a 2 o más miembros a la vez: cada Pokémon cubre huecos defensivos sin compartir debilidad crítica.";
  if(T.length===3&&wk.length===1){
    const wt=wk[0];
    const wName=TN[wt]||wt;
    const idxs=[0,1,2].filter(i=>mx(wt,T[i].t)>1);
    const key=idxs.join(",");
    const resist=i=>mx(wt,T[i].t)<1;
    if(idxs.length===3){
      structureLbl="Triple debilidad";
      structureTag='<span class="tag gold">Alerta · Triple debilidad</span>';
      synergyExplain=`Los 3 miembros son débiles a ${wName}. Conviene reemplazar al menos uno por un Pokémon que lo resista.`;
    }else if(key==="1,2"){
      const ok=resist(0);
      structureLbl="ABB (Atracción)";
      structureTag=ok?'<span class="tag ok">ABB · Válida</span>':'<span class="tag gold">ABB · Sin cobertura clara</span>';
      synergyExplain=ok
        ?`${T[1].n} y ${T[2].n} comparten debilidad a ${wName}, pero tu Inicio (${T[0].n}) la resiste para limpiar el camino.`
        :`${T[1].n} y ${T[2].n} comparten debilidad a ${wName}, pero ${T[0].n} no la resiste: un rival de tipo ${wName} complica todo el trío.`;
    }else if(key==="0,2"){
      const ok=resist(1);
      structureLbl="ABA (Protegido)";
      structureTag=ok?'<span class="tag ok">ABA · Válida</span>':'<span class="tag gold">ABA · Cambio expuesto</span>';
      synergyExplain=ok
        ?`${T[0].n} (Inicio) y ${T[2].n} (Cerrador) comparten debilidad a ${wName}, cubiertos por tu cambio seguro (${T[1].n}), que la resiste.`
        :`${T[0].n} y ${T[2].n} comparten debilidad a ${wName}, y ${T[1].n} no la resiste: queda difícil responder si pierdes el inicio.`;
    }else if(key==="0,1"){
      const ok=resist(2);
      structureLbl="AAB (Revisar orden)";
      structureTag='<span class="tag gold">AAB · Inicio expuesto</span>';
      synergyExplain=`${T[0].n} y ${T[1].n} comparten debilidad a ${wName}${ok?`, aunque ${T[2].n} la resiste`:""}. Si pierdes el inicio, tu cambio seguro sufre el mismo counter; prueba mover a ${T[2].n} al primer slot.`;
    }
  }else if(wk.length>=2){
    structureLbl="Revisar núcleo";
    structureTag='<span class="tag gold">Revisar núcleo</span>';
    synergyExplain=`El equipo comparte ${wk.length} debilidades (${wk.map(t=>TN[t]||t).join(", ")}). Reemplaza al miembro con más coincidencias para equilibrar el trío.`;
  }
  let rolesBody="";
  if(hasCompleteRoles){
    const leadMon=bestPerm?T[bestPerm[0]]:rLead.p;
    const switchMon=bestPerm?T[bestPerm[1]]:(safeSwapBest?safeSwapBest.p:rSwitch.p);
    const closerMon=bestPerm?T[bestPerm[2]]:rCloser.p;
    const leadVal=leadMon&&leadMon.sc&&leadMon.sc.inicios!=null?leadMon.sc.inicios:rLead.val;
    const switchVal=switchMon&&switchMon.sc&&switchMon.sc.cambios!=null?switchMon.sc.cambios:(safeSwapBest?safeSwapBest.swScore:rSwitch.val);
    const closerVal=closerMon&&closerMon.sc&&closerMon.sc.cerradores!=null?closerMon.sc.cerradores:rCloser.val;
    rolesBody=`<ul class="eq-role-list">
      <li>${eqIconRole}<span><strong>Inicio (Lead):</strong> ${esc(leadMon.n)} (${esc(String(leadVal))})</span></li>
      <li class="is-safe-win">${eqIconRole}<span><strong>Cambio seguro (Safe Swap):</strong> ${esc(switchMon.n)} (${esc(String(switchVal))})</span></li>
      <li>${eqIconRole}<span><strong>Cerrador (Closer):</strong> ${esc(closerMon.n)} (${esc(String(closerVal))})</span></li>
    </ul>`;
  }else{
    const est=estimateHeuristicRoles(T);
    if(est){
      rolesBody=`<p style="margin-bottom:6px"><span class="tag gold">Estimación heurística</span></p><ul class="eq-role-list"><li>${eqIconRole}<span><strong>Inicio (Lead):</strong> ${esc(est.lead.n)}</span></li><li class="is-safe-win">${eqIconRole}<span><strong>Cambio seguro (Safe Swap):</strong> ${esc(safeSwapBest?safeSwapBest.p.n:est.sw.n)}</span></li><li>${eqIconRole}<span><strong>Cerrador (Closer):</strong> ${esc(est.closer.n)}</span></li></ul>`;
    }else{
      rolesBody='<p class="mu">Roles no disponibles en esta liga.</p>';
    }
  }

  const safeSwapNote=(safeSwapBest?`<p class="mu" style="margin-top:6px"><strong>Cambio seguro recomendado:</strong> ${esc(safeSwapBest.p.n)} (Cambios: ${esc(String(safeSwapBest.swScore))}, ${safeSwapBest.wkCount} debilidades, ${safeSwapBest.ept.toFixed(1).replace(".",",")} E/t).</p>`:"")+`<p class="mu" style="margin-top:6px"><strong>Sinergia ${esc(structureLbl)}:</strong> ${esc(synergyExplain)}</p>`;
  const cost=T.reduce((s,p)=>s+(p.c||0),0);
  const noCost=T.some(p=>p.c==null);
  const xlList=T.filter(p=>p.l>40);
  const shList=T.filter(p=>p.i.endsWith("_shadow"));

  const energyPanelHtml=renderTeamEnergyPanel(T);
  const legList=T.flatMap(p=>[p.f,...p.m].filter(m=>m&&(m.x||m.lg)).map(m=>m.n));
  const eqIconLegacy='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
  const synTag=structureTag;
  const wkBtns=wk.map(t=>'<button type="button" class="btn-sm" data-open-threat-type="'+esc(t)+'">Analizar amenaza '+esc(TN[t]||t)+' →</button>').join('');
  const legSub=legList.length?'<span class="eq-cost-sub">('+esc(legList.slice(0,2).join(', '))+(legList.length>2?'…':'')+')</span>':'';
  const summaryGrid='<div class="team-summary eq-bento eq-bento-a"><div class="box eq-cov-box"><h2>Cobertura ofensiva diferenciada</h2><p style="margin:0 0 6px"><strong>'+covGrade+'</strong> · '+covCount+' / 18 tipos cubiertos</p><div class="iv-bar" aria-hidden="true" style="margin:4px 0 8px"><span class="'+(covCount>=14?'top':'')+'" style="width:'+covPct+'%"></span></div>'+covGridHtml+'<p style="margin-top:8px"><strong>Ataques rápidos:</strong> '+covFast.length+'/18 ('+(L(covFast)||'ninguno')+') · <strong>Ataques cargados:</strong> '+covCharged.length+'/18 ('+(L(covCharged)||'ninguno')+').</p><p>'+(resAll.length?'Tipos que resisten todos tus cargados: <strong>'+L(resAll)+'</strong>.':'Ningún tipo puro resiste todos tus cargados.')+(resDual.length?' Combinaciones dobles: <strong>'+resDual.join(', ')+'</strong>.':'')+'</p></div><div class="box eq-def-box"><h3>Perfil defensivo (debilidades y núcleos)</h3><p style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><strong>Debilidades compartidas:</strong> '+(wk.length?'':'<span class="mu">Ninguna</span>')+synTag+'</p>'+(wk.length?'<div class="pills" style="margin:6px 0">'+wkPills+wkBtns+'</div>':'')+'<p style="margin-top:8px"><strong>Resistencias compartidas:</strong> '+(resDef.length?L(resDef):'<span class="mu">Ninguna</span>')+'</p><p style="margin-top:8px">'+(dbl.length?'<strong>Debilidades dobles:</strong> '+dbl.join(', ')+'.':'Sin debilidades dobles (×2,56).')+'</p></div></div><div class="team-summary eq-bento eq-bento-b"><div class="box eq-roles-box"><h3>Roles y cambio seguro <span class="tag">'+structureLbl+'</span></h3>'+rolesBody+safeSwapNote+'</div><div class="box eq-cost-box"><h3>Coste de construcción</h3><div class="eq-cost-rows"><div class="eq-cost-row"><span class="eq-cost-ico">'+eqIconDust+'</span><span class="eq-cost-lbl">Polvos Estelares</span><strong class="eq-cost-val">'+fmt(cost)+(noCost?' *':'')+'</strong></div><div class="eq-cost-row"><span class="eq-cost-ico">'+eqIconXl+'</span><span class="eq-cost-lbl">Caramelos XL</span><strong class="eq-cost-val">'+xlList.length+' de 3</strong></div><div class="eq-cost-row"><span class="eq-cost-ico">'+eqIconShadow+'</span><span class="eq-cost-lbl">Pokémon Oscuros</span><strong class="eq-cost-val">'+shList.length+' de 3</strong>'+(shList.length?'<span class="eq-cost-sub">+20 %</span>':'')+'</div><div class="eq-cost-row"><span class="eq-cost-ico">'+eqIconLegacy+'</span><span class="eq-cost-lbl">Ataques de legado (*)</span><strong class="eq-cost-val">'+legList.length+'</strong>'+legSub+'</div></div></div></div><div class="eq-energy-box">'+energyPanelHtml+'</div>';

  const threats=analyzeTeamThreats1v1(T,list,lg).slice(0,8);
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

  const matrixHtml=`<details class="box"><summary><strong>Ver tabla completa de debilidades y resistencias (18 tipos)</strong></summary><div class="tw" tabindex="0"><table class="mx-table"><thead><tr><th>Tipo atacante</th>${T.map(p=>`<th>${esc(p.n)}</th>`).join("")}<th>Balance</th></tr></thead><tbody>${typeRows}</tbody></table></div></details>`;

  const cmpBRes=TEAM_B_INPUT?compareTeamsSideBySide(lg,T,TEAM_B_INPUT,list):null;
  let cmpBBody='<p class="mu">Pega 3 slugs (ej. <code>azumarill,stunfisk_galarian,altaria</code>) o una URL con <code>?team=...</code> para comparar.</p>';
  if(cmpBRes){
    if(!cmpBRes.valid)cmpBBody=`<p class="warn">${esc(cmpBRes.msg)}</p>`;
    else cmpBBody=`<div class="tw" tabindex="0"><table><thead><tr><th>Métrica</th><th>Trío A (${T.map(p=>esc(p.n)).join(" / ")})</th><th>Trío B (${cmpBRes.teamB.map(p=>esc(p.n)).join(" / ")})</th></tr></thead><tbody>
      <tr><td>Tipos ofensivos cubiertos</td><td><strong>${cmpBRes.a.cov}/18</strong></td><td><strong>${cmpBRes.b.cov}/18</strong></td></tr>
      <tr><td>Debilidades compartidas</td><td>${cmpBRes.a.wkCount} (${esc(cmpBRes.a.wkNames)})</td><td>${cmpBRes.b.wkCount} (${esc(cmpBRes.b.wkNames)})</td></tr>
      <tr><td>Coste Polvos / XL</td><td>${fmt(cmpBRes.a.dust)} · ${cmpBRes.a.xl}/3 XL</td><td>${fmt(cmpBRes.b.dust)} · ${cmpBRes.b.xl}/3 XL</td></tr>
      <tr><td>Media Inicio / Cambio / Cerrador</td><td>${cmpBRes.a.lead} / ${cmpBRes.a.sw} / ${cmpBRes.a.cl}</td><td>${cmpBRes.b.lead} / ${cmpBRes.b.sw} / ${cmpBRes.b.cl}</td></tr>
    </tbody></table></div>`;
  }
  const teamCompareHtml=`<details class="box" id="team-b-compare"${TEAM_B_INPUT?" open":""}><summary><strong>Comparar contra otro equipo (Trío B)</strong></summary><div class="ctl" style="margin-top:8px"><input type="search" id="team-b-input" value="${esc(TEAM_B_INPUT)}" placeholder="azumarill,stunfisk_galarian,altaria o URL ?team=..." aria-label="Trío B a comparar"><button type="button" class="btn-sm" data-compare-team-b="1">Comparar</button></div>${cmpBBody}</details>`;

  o.innerHTML=`${dexErrHtml}<div class="three eq-trio-grid">${memberCards}</div>${shareBarHtml}${summaryGrid}<div id="team-threats-mount"></div>${suggestHtml}${metaHtml}${teamCompareHtml}${matrixHtml}`;

  const threatsMount=$("team-threats-mount");
  if(threatsMount){
    const det=domEl("details",{className:"box",open:unansweredCount>0});
    const sum=domEl("summary",{},
      domEl("strong",{text:`Análisis de amenazas 1v1 del Top ${TEAM_THREAT_TOP_N} (${threats.length})`}),
      unansweredCount>0?domEl("span",{className:"tag red",style:{marginLeft:"8px"},text:`${unansweredCount} sin respuesta (0/3)`}):null
    );
    const intro=domEl("p",{className:"mu","data-testid":"team-scope-note",text:`Análisis de amenazas evaluado sobre el Top ${TEAM_THREAT_TOP_N} del formato; sugerencias de reemplazo calculadas hasta el Top ${TEAM_SUGGEST_TOP_M}. Los cruces con datos de PvPoke (>500 victoria / <500 derrota) se marcan como «Simulación PvPoke»; al editar ataques se recalcula un duelo 1-1 por estadísticas y daño («Set modificado (simulación aprox.)» o «Mixto: PvPoke + set editado» cuando conviven ambos).`});
    det.appendChild(sum);
    det.appendChild(intro);
    if(!threats.length){
      det.appendChild(domEl("p",{className:"mu",text:`No se detectaron amenazas críticas sin respuesta dentro del Top ${TEAM_THREAT_TOP_N} de esta liga.`}));
    }else{
      const listWrap=domEl("div",{className:"threat-list"});
      threats.forEach(item=>{
        const isMixed=Boolean(item.isMixed||(item.usedPvpoke&&item.hasHeuristic));
        const isPurePvp=Boolean(item.usedPvpoke&&!isMixed);
        const hasCustom=Array.isArray(item.outcomes)&&item.outcomes.some(o=>o.customMoves);
        const fmtOutcome=o=>o.source==="pvpoke"?(isPurePvp?`${o.myMon.n} (${o.rating})`:`${o.myMon.n} (${o.rating} PvPoke)`):`${o.myMon.n} (~${o.rating} aprox.)`;
        const winNames=item.winners.map(fmtOutcome),loseNames=item.losers.map(fmtOutcome);
        const sourceBadge=domEl("span",{className:isPurePvp?"tag ok":"tag gold","data-testid":"threat-source-badge",text:isMixed?"Mixto: PvPoke + set editado":(isPurePvp?"Simulación PvPoke":(hasCustom?"Set modificado (simulación aprox.)":"Estimación heurística"))});
        const statusBadge=item.unanswered?domEl("span",{className:"tag red",text:isPurePvp?"Sin respuesta (0 respuestas)":"Sin respuesta estimada (0/3)"}):domEl("span",{className:"tag gold",text:isPurePvp?`${item.winners.length}/3 le ganan`:`Ventaja estimada (${item.winners.length}/3)`});
        const itemEl=domEl("div",{className:item.unanswered?"threat-item is-unanswered":"threat-item","data-testid":"threat-item","data-source":isMixed?"mixto":(isPurePvp?"pvpoke":"heuristica")},domEl("div",{className:"threat-top"},domEl("div",{className:"pills"},domEl("span",{className:"tm-rk",text:`#${item.rk}`}),domEl("strong",{text:item.p.n}),domEl("span",{className:"mu",style:{margin:"0"},text:`(${tn(item.p.t)})`}),sourceBadge),statusBadge),domEl("p",{className:"mu",style:{margin:"0"},text:`${isPurePvp?"Le ganan (>500)":"Le ganan"}: ${winNames.length?winNames.join(", "):"ninguno"}`}),domEl("p",{className:"mu",style:{margin:"0"},text:`${isPurePvp?"Pierden (<500)":"Pierden"}: ${loseNames.length?loseNames.join(", "):"ninguno"}`}));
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
/* === Planificador de inversión PvP (Opción A vs. Opción B) === */
const INV_STORAGE_KEY="vivrego_inv_planner_v1";
let INV_MODE="compare";
let INV_RESERVE={dust:"",xl:""};
let INV_MSG="";
let INV_STATE={
  A:[{id:"",from:20,to:40,mod:"normal",m2:true}],
  B:[{id:"",from:20,to:40,mod:"normal",m2:true}]
};
function loadInvSaved(){
  try{
    if(typeof localStorage==="undefined")return;
    const raw=localStorage.getItem(INV_STORAGE_KEY);
    if(!raw)return;
    const parsed=JSON.parse(raw);
    if(parsed&&Array.isArray(parsed.A)&&Array.isArray(parsed.B)){
      INV_STATE={A:parsed.A.slice(0,3),B:parsed.B.slice(0,3)};
      if(parsed.reserve)INV_RESERVE={dust:String(parsed.reserve.dust||""),xl:String(parsed.reserve.xl||"")};
    }
  }catch(_){}
}
function getInvLeagueList(){
  const lg=(typeof ACTIVE_TEAM_LEAGUE!=="undefined"&&DATA[ACTIVE_TEAM_LEAGUE])?ACTIVE_TEAM_LEAGUE:Object.keys(DATA).find(k=>Array.isArray(DATA[k])&&DATA[k].length);
  return lg?DATA[lg]:[];
}
function getInvCurrentTeamIds(){
  return ["t1","t2","t3"].map(id=>{const el=document.getElementById(id);return el?el.value.trim():"";}).filter(Boolean);
}
function findInvMon(raw,list){
  if(!raw)return null;
  const q=raw.toLowerCase();
  return list.find(p=>p.i===raw||p.n.toLowerCase()===q)||null;
}
function calcInvRow(row,list){
  const p=findInvMon(row.id,list);
  if(!p)return{p:null,dustLvl:0,dustM2:0,dust:0,candy:0,xl:0,missingM2:false};
  const c=(typeof calcPowerUpCost==="function")?calcPowerUpCost(row.from,row.to,row.mod):{dust:0,candy:0,xl:0};
  let dustM2=0,missingM2=false;
  if(row.m2){
    if(p.c==null){missingM2=true;}
    else{
      const m2Mult=row.mod==="shadow"?1.2:row.mod==="purified"?0.8:1;
      dustM2=Math.ceil(Number(p.c)*m2Mult);
    }
  }
  return{p,dustLvl:c.dust,dustM2,dust:c.dust+dustM2,candy:c.candy,xl:c.xl,missingM2};
}
function calcInvSide(side,list){
  let dustLvl=0,dustM2=0,candy=0,xl=0,missingM2=false,count=0,m2Count=0,shadows=0;
  for(const row of INV_STATE[side]){
    const r=calcInvRow(row,list);
    if(!r.p)continue;
    count++;
    if(row.m2)m2Count++;
    if(row.mod==="shadow")shadows++;
    dustLvl+=r.dustLvl; dustM2+=r.dustM2; candy+=r.candy; xl+=r.xl;
    if(r.missingM2)missingM2=true;
  }
  return{dustLvl,dustM2,dust:dustLvl+dustM2,candy,xl,missingM2,count,m2Count,shadows};
}
function fmtInvNum(n){
  return (typeof fmt==="function")?fmt(n):String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,".");
}
function fmtInvLvl(l){
  return String(l).replace(".",",");
}
function invModBadge(mod){
  if(mod==="shadow")return '<span class="tag red">Oscuro (+20 % coste)</span>';
  if(mod==="purified")return '<span class="tag ok">Purificado (−10 % / −20 % 2.º)</span>';
  if(mod==="lucky")return '<span class="tag gold">Con suerte (−50 % polvo)</span>';
  return '<span class="tag">Normal</span>';
}
function renderInvestPlanner(){
  const root=document.getElementById("eq-inv-root");
  if(!root)return;
  const list=getInvLeagueList();
  const dlOpts=list.slice(0,250).map(p=>`<option value="${esc(p.n)}">`).join("");
  const a=calcInvSide("A",list), b=calcInvSide("B",list);
  const resDust=Number(INV_RESERVE.dust)||0, resXl=Number(INV_RESERVE.xl)||0;
  const hasRes=INV_RESERVE.dust!==""||INV_RESERVE.xl!=="";

  const topBar=`
    <div class="eq-inv-topbar">
      <div class="eq-inv-tabs" role="tablist">
        <button type="button" class="eq-inv-tab${INV_MODE==="compare"?" is-active":""}" data-inv-mode="compare">Comparar dos opciones (A vs. B)</button>
        <button type="button" class="eq-inv-tab${INV_MODE==="single"?" is-active":""}" data-inv-mode="single">Calcular un solo equipo</button>
      </div>
      <div class="eq-inv-reserve">
        <span>Tu reserva (opcional):</span>
        <input type="number" min="0" step="1000" data-inv-res="dust" value="${esc(INV_RESERVE.dust)}" placeholder="Polvo" aria-label="Reserva de polvo">
        <input type="number" min="0" step="1" data-inv-res="xl" value="${esc(INV_RESERVE.xl)}" placeholder="XL" aria-label="Reserva de Caramelos XL">
      </div>
    </div>`;

  let banner="";
  if(INV_MODE==="compare"&&a.count>0&&b.count>0){
    const dDust=b.dust-a.dust;
    const pct=Math.max(a.dust,b.dust)>0?Math.round(Math.abs(dDust)/Math.max(a.dust,b.dust)*100):0;
    let title="", sub="";
    if(dDust===0){
      title="Empate en Polvos Estelares";
      sub=`Ambas opciones requieren ${fmtInvNum(a.dust)} Polvo Estelar.`;
    }else if(dDust>0){
      title="Comparación rápida: Opción A es más económica";
      sub=`La Opción A requiere −${fmtInvNum(dDust)} Polvo Estelar (−${pct}%) frente a la Opción B.`;
    }else{
      title="Comparación rápida: Opción B es más económica";
      sub=`La Opción B requiere −${fmtInvNum(-dDust)} Polvo Estelar (−${pct}%) frente a la Opción A.`;
    }
    const extra=[];
    if(a.shadows>0||b.shadows>0)extra.push(`Oscuros: A=${a.shadows}, B=${b.shadows}`);
    if(a.xl!==b.xl)extra.push(`XL: A=${fmtInvNum(a.xl)}, B=${fmtInvNum(b.xl)}`);
    banner=`<div class="eq-inv-banner"><strong>★ ${title}</strong><p>${sub}${extra.length?" · "+extra.join(" · "):""}</p></div>`;
  }

  const sideHtml=side=>{
    const tot=side==="A"?a:b;
    const other=side==="A"?b:a;
    const saves=(INV_MODE==="compare"&&a.count>0&&b.count>0&&tot.dust<other.dust)?other.dust-tot.dust:0;
    const dustDiff=(hasRes&&INV_RESERVE.dust!=="")?(resDust-tot.dust):null;
    const xlDiff=(hasRes&&INV_RESERVE.xl!=="")?(resXl-tot.xl):null;

    const cards=INV_STATE[side].map((r,i)=>{
      const info=calcInvRow(r,list);
      const rankNum=info.p?list.indexOf(info.p)+1:0;
      const headTitle=info.p?`#${rankNum} ${esc(info.p.n)}`:`Slot #${i+1}`;
      const costLine=info.p
        ?`Coste: <strong>${fmtInvNum(info.dustLvl)}</strong> Polvo · <strong>${fmtInvNum(info.candy)}</strong> Caramelos · <strong>${fmtInvNum(info.xl)}</strong> XL${r.m2?` · 2.º ataque: ${info.missingM2?"sin dato":fmtInvNum(info.dustM2)+" Polvo"}`:""}`
        :"Escribe un Pokémon para calcular su gasto exacto de subida de nivel.";
      return `
      <div class="eq-inv-card">
        <div class="eq-inv-card-top">
          <div class="eq-inv-card-title">
            <strong>${headTitle}</strong>
            ${invModBadge(r.mod)}
            <span class="tag">Nivel ${fmtInvLvl(r.from)} → ${fmtInvLvl(r.to)}</span>
          </div>
          ${INV_STATE[side].length>1?`<button type="button" class="eq-inv-del" data-inv-del="${side}:${i}" aria-label="Quitar slot">×</button>`:""}
        </div>
        <div class="eq-inv-controls">
          <input type="text" list="eq-inv-dl" class="eq-inv-mon" data-inv-side="${side}" data-inv-idx="${i}" data-inv-field="id" value="${esc(r.id)}" placeholder="Buscar Pokémon #${i+1}">
          <select data-inv-side="${side}" data-inv-idx="${i}" data-inv-field="mod" aria-label="Estado">
            <option value="normal"${r.mod==="normal"?" selected":""}>Normal</option>
            <option value="shadow"${r.mod==="shadow"?" selected":""}>Oscuro (+20%)</option>
            <option value="purified"${r.mod==="purified"?" selected":""}>Purificado (−10% / −20% 2.º)</option>
            <option value="lucky"${r.mod==="lucky"?" selected":""}>Con suerte (−50% polvo)</option>
          </select>
          <label class="eq-inv-chk"><input type="checkbox" data-inv-side="${side}" data-inv-idx="${i}" data-inv-field="m2"${r.m2?" checked":""}> 2.º ataque</label>
        </div>
        <div class="eq-inv-sliders">
          <label><span>Nv. inicial: <strong>${fmtInvLvl(r.from)}</strong></span><input type="range" min="1" max="50" step="0.5" data-inv-side="${side}" data-inv-idx="${i}" data-inv-field="from" value="${r.from}"></label>
          <label><span>Nv. final: <strong>${fmtInvLvl(r.to)}</strong></span><input type="range" min="1" max="50" step="0.5" data-inv-side="${side}" data-inv-idx="${i}" data-inv-field="to" value="${r.to}"></label>
        </div>
        <div class="eq-inv-costline">${costLine}</div>
      </div>`;
    }).join("");

    const addBtn=INV_STATE[side].length<3
      ?`<button type="button" class="eq-inv-add" data-inv-add="${side}">+ Añadir Pokémon a Opción ${side}</button>`
      :"";

    return `
      <div class="eq-inv-col eq-inv-col-${side.toLowerCase()}" data-inv-col="${side}">
        <div class="eq-inv-head">
          <span class="eq-inv-pill eq-inv-pill-${side.toLowerCase()}">OPCIÓN ${side}</span>
          <div class="eq-inv-actions">
            <button type="button" class="btn-sm" data-inv-load="${side}">Cargar equipo</button>
            <button type="button" class="btn-sm" data-inv-clear="${side}">Limpiar</button>
          </div>
        </div>
        <div class="eq-inv-totals-top">
          <div class="eq-inv-tot-main">
            <span>Total Polvos Estelares: <strong>${fmtInvNum(tot.dust)}${tot.missingM2?" *":""}</strong></span>
            ${saves>0?`<span class="tag ok">¡Ahorras ${fmtInvNum(saves)}!</span>`:""}
          </div>
          <div class="eq-inv-tot-sub">
            <span>Total Caramelos (nivel): <strong>${fmtInvNum(tot.candy)}</strong></span>
            <span>Total Caramelos XL: <strong>${fmtInvNum(tot.xl)}</strong></span>
          </div>
          <div class="eq-inv-tot-sub mu">
            <span>2.º ataque: ${tot.m2Count} de ${tot.count} desbloqueados</span>
            ${dustDiff!==null?`<span class="${dustDiff>=0?"eq-ok":"eq-bad"}">Polvo restante: ${dustDiff>=0?"+":""}${fmtInvNum(dustDiff)}</span>`:""}
            ${xlDiff!==null?`<span class="${xlDiff>=0?"eq-ok":"eq-bad"}">XL restante: ${xlDiff>=0?"+":""}${fmtInvNum(xlDiff)}</span>`:""}
          </div>
        </div>
        <div class="eq-inv-list">${cards}</div>
        ${addBtn}
      </div>`;
  };

  const grid=INV_MODE==="compare"
    ?`<div class="eq-inv-grid">${sideHtml("A")}${sideHtml("B")}</div>`
    :`<div class="eq-inv-grid is-single">${sideHtml("A")}</div>`;

  const footer=`
    <div class="eq-inv-footer">
      <button type="button" class="btn-sm" data-inv-save="1">Guardar comparación</button>
      <button type="button" class="btn-sm" data-inv-copy="1">Copiar resumen</button>
      ${INV_MSG?`<span class="eq-inv-msg">${esc(INV_MSG)}</span>`:""}
    </div>
    <p class="mu" style="margin:8px 0 0;font-size:.8rem">Los Caramelos del 2.º ataque no están en los datos base, así que Caramelos y XL reflejan solo la subida de nivel.</p>`;

  root.innerHTML=`<datalist id="eq-inv-dl">${dlOpts}</datalist>${topBar}${banner}${grid}${footer}`;
}
function initInvestPlanner(){
  if(typeof document==="undefined"||typeof document.getElementById!=="function")return;
  const det=document.getElementById("eq-invest-planner");
  if(!det||det.dataset.invBound==="1")return;
  det.dataset.invBound="1";
  loadInvSaved();
  det.addEventListener("toggle",()=>{if(det.open)renderInvestPlanner();});
  det.addEventListener("input",e=>{
    const el=e.target;
    if(el.dataset.invRes){
      INV_RESERVE[el.dataset.invRes]=el.value;
      INV_MSG="";
      return;
    }
    const side=el.dataset.invSide, idx=Number(el.dataset.invIdx), f=el.dataset.invField;
    if(!side||!f||Number.isNaN(idx))return;
    if(f==="from"||f==="to"){
      INV_STATE[side][idx][f]=Number(el.value);
      const lbl=el.parentElement&&el.parentElement.querySelector("strong");
      if(lbl)lbl.textContent=fmtInvLvl(el.value);
    }else if(f==="id"){
      INV_STATE[side][idx].id=el.value;
      const p=findInvMon(el.value,getInvLeagueList());
      if(p&&p.l)INV_STATE[side][idx].to=p.l;
      if(p&&p.i&&p.i.endsWith("_shadow"))INV_STATE[side][idx].mod="shadow";
    }
  });
  det.addEventListener("change",e=>{
    const el=e.target;
    if(el.dataset.invRes){
      INV_RESERVE[el.dataset.invRes]=el.value;
      renderInvestPlanner();
      return;
    }
    const side=el.dataset.invSide, idx=Number(el.dataset.invIdx), f=el.dataset.invField;
    if(!side||!f||Number.isNaN(idx))return;
    INV_STATE[side][idx][f]=el.type==="checkbox"?el.checked:(f==="from"||f==="to")?Number(el.value):el.value;
    INV_MSG="";
    renderInvestPlanner();
  });
  det.addEventListener("click",e=>{
    const mode=e.target.dataset.invMode;
    const loadSide=e.target.dataset.invLoad;
    const clearSide=e.target.dataset.invClear;
    const addSide=e.target.dataset.invAdd;
    const delSpec=e.target.dataset.invDel;
    if(mode){
      INV_MODE=mode; INV_MSG=""; renderInvestPlanner();
    }else if(loadSide){
      const list=getInvLeagueList(), ids=getInvCurrentTeamIds();
      const loaded=ids.map(raw=>{
        const p=findInvMon(raw,list);
        if(!p)return null;
        return{id:p.n,from:20,to:p.l||40,mod:(p.i&&p.i.endsWith("_shadow"))?"shadow":"normal",m2:true};
      }).filter(Boolean);
      INV_STATE[loadSide]=loaded.length?loaded:[{id:"",from:20,to:40,mod:"normal",m2:true}];
      INV_MSG=loaded.length?`Equipo cargado en Opción ${loadSide}.`:"No se detectaron Pokémon activos en los slots.";
      renderInvestPlanner();
    }else if(clearSide){
      INV_STATE[clearSide]=[{id:"",from:20,to:40,mod:"normal",m2:true}];
      INV_MSG=""; renderInvestPlanner();
    }else if(addSide&&INV_STATE[addSide].length<3){
      INV_STATE[addSide].push({id:"",from:20,to:40,mod:"normal",m2:true});
      renderInvestPlanner();
    }else if(delSpec){
      const [s,idx]=delSpec.split(":");
      if(INV_STATE[s]&&INV_STATE[s].length>1){INV_STATE[s].splice(Number(idx),1);renderInvestPlanner();}
    }else if(e.target.dataset.invSave){
      try{
        localStorage.setItem(INV_STORAGE_KEY,JSON.stringify({A:INV_STATE.A,B:INV_STATE.B,reserve:INV_RESERVE}));
        INV_MSG="Comparación guardada en este navegador.";
      }catch(_){INV_MSG="No se pudo guardar en este navegador.";}
      renderInvestPlanner();
    }else if(e.target.dataset.invCopy){
      const list=getInvLeagueList(), a=calcInvSide("A",list), b=calcInvSide("B",list);
      const txt=`VivreGO Planificador PvP\nOpción A: ${fmtInvNum(a.dust)} Polvo · ${fmtInvNum(a.candy)} Caramelos · ${fmtInvNum(a.xl)} XL\nOpción B: ${fmtInvNum(b.dust)} Polvo · ${fmtInvNum(b.candy)} Caramelos · ${fmtInvNum(b.xl)} XL`;
      if(navigator.clipboard&&navigator.clipboard.writeText){
        navigator.clipboard.writeText(txt).then(()=>{INV_MSG="Resumen copiado.";renderInvestPlanner();}).catch(()=>{INV_MSG="No se pudo copiar.";renderInvestPlanner();});
      }else{
        INV_MSG="Portapapeles no disponible."; renderInvestPlanner();
      }
    }
  });
}
if(typeof document!=="undefined"&&typeof document.getElementById==="function"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initInvestPlanner);
  else initInvestPlanner();
}
/* === Simulador de energía y conteo de ataques === */
let ESIM_STATE={mon:"",fastKey:"",c1Key:"",c2Key:"",oppTurns:2,energy:0,turns:0,fasts:0,wasted:0,generated:0,auto:false,events:[]};
let ESIM_TIMER=null;
let ESIM_LOADING=false;
function ensureEsimData(){
  const hasDex=(typeof DEX!=="undefined"&&Array.isArray(DEX)&&DEX.length>0);
  const hasMoves=(typeof MOVES_META==="object"&&MOVES_META&&Object.keys(MOVES_META).length>0);
  if(hasDex&&hasMoves)return;
  if(ESIM_LOADING||typeof fetchJson!=="function")return;
  ESIM_LOADING=true;
  const tasks=[];
  if(!hasDex){
    tasks.push(
      fetchJson("data/dex.json")
        .then(d=>{if(Array.isArray(d)&&d.length){DEX=d;if(typeof invalidateSearchCaches==="function")invalidateSearchCaches();}})
        .catch(()=>{})
    );
  }
  if(!hasMoves){
    tasks.push(
      fetchJson("data/moves_meta.json")
        .then(d=>{if(d&&typeof d==="object"&&!Array.isArray(d)){MOVES_META=d;if(typeof invalidateSearchCaches==="function")invalidateSearchCaches();}})
        .catch(()=>{})
    );
  }
  Promise.all(tasks).finally(()=>{
    ESIM_LOADING=false;
    const det=document.getElementById("eq-energy-sim");
    if(det&&det.open)renderEnergySim();
  });
}
function stopEsimAuto(){
  if(ESIM_TIMER){clearInterval(ESIM_TIMER);ESIM_TIMER=null;}
  ESIM_STATE.auto=false;
}
function getEsimList(){
  const lg=(typeof ACTIVE_TEAM_LEAGUE!=="undefined"&&DATA[ACTIVE_TEAM_LEAGUE])?ACTIVE_TEAM_LEAGUE:Object.keys(DATA).find(k=>Array.isArray(DATA[k])&&DATA[k].length);
  return lg?DATA[lg]:[];
}
function findEsimMon(raw,list){
  if(!raw)return list[0]||null;
  const q=String(raw).toLowerCase();
  return list.find(p=>p.i===raw||p.n.toLowerCase()===q)||null;
}
function resolveEsimMoveId(id){
  const metaMap=(typeof MOVES_META==="object"&&MOVES_META)?MOVES_META:{};
  const m=metaMap[id];
  if(!m)return null;
  return{id,n:m.n||id,g:Number(m.g)||0,u:Number(m.u)||1,e:Number(m.e)||0};
}
function getEsimPool(p){
  const fasts=[], charged=[];
  const seenF=new Set(), seenC=new Set();
  const markF=new Map(), markC=new Map();
  const addF=m=>{if(!m||!m.n||m.g<=0)return;if(seenF.has(m.n)){if(m.leg)markF.get(m.n).leg=true;return;}seenF.add(m.n);markF.set(m.n,m);fasts.push(m);};
  const addC=m=>{if(!m||!m.n||m.e<=0)return;if(seenC.has(m.n)){if(m.leg)markC.get(m.n).leg=true;return;}seenC.add(m.n);markC.set(m.n,m);charged.push(m);};
  if(p){
    const defF=resolveMoveStats(p.f);
    if(defF.n&&defF.g>0)addF({id:p.f&&p.f.id||defF.n,...defF,leg:Boolean(p.f&&p.f.x)});
    (Array.isArray(p.m)?p.m:[]).forEach(cm=>{
      const r=resolveMoveStats(cm);
      if(r.n&&r.e>0)addC({id:cm&&cm.id||r.n,...r,leg:Boolean(cm&&cm.x)});
    });
    const dexList=(typeof DEX!=="undefined"&&Array.isArray(DEX))?DEX:[];
    const baseId=typeof p.i==="string"?p.i.replace(/_shadow$/,""):"";
    const dexRow=dexList.find(d=>Array.isArray(d)&&(d[0]===p.i||d[0]===baseId));
    if(dexRow&&Array.isArray(dexRow[5])){
      const [fIds=[],cIds=[],xIds=[]]=dexRow[5];
      const legSet=new Set(Array.isArray(xIds)?xIds:[]);
      fIds.forEach(id=>{const m=resolveEsimMoveId(id);if(m)addF({...m,leg:legSet.has(id)});});
      cIds.forEach(id=>{const m=resolveEsimMoveId(id);if(m)addC({...m,leg:legSet.has(id)});});
      (Array.isArray(xIds)?xIds:[]).forEach(id=>{
        const m=resolveEsimMoveId(id);
        if(!m)return;
        if(m.g>0)addF({...m,leg:true});
        else if(m.e>0)addC({...m,leg:true});
      });
    }
  }
  return{fasts,charged};
}
function getEsimSelectedMoves(p){
  const pool=getEsimPool(p);
  const f=pool.fasts.find(x=>x.id===ESIM_STATE.fastKey||x.n===ESIM_STATE.fastKey)||pool.fasts[0]||{id:"",n:"",g:0,u:1,e:0};
  const c1=pool.charged.find(x=>x.id===ESIM_STATE.c1Key||x.n===ESIM_STATE.c1Key)||pool.charged[0]||null;
  const c2Default=pool.charged.find(x=>!c1||x.n!==c1.n)||null;
  const c2Picked=pool.charged.find(x=>x.id===ESIM_STATE.c2Key||x.n===ESIM_STATE.c2Key)||null;
  const c2=ESIM_STATE.c2Key==="__none__"
    ?null
    :((c2Picked&&(!c1||c2Picked.n!==c1.n))?c2Picked:c2Default);
  if(f.n)ESIM_STATE.fastKey=f.id||f.n;
  if(c1)ESIM_STATE.c1Key=c1.id||c1.n;
  if(ESIM_STATE.c2Key!=="__none__"&&c2)ESIM_STATE.c2Key=c2.id||c2.n;
  const c=[c1,c2].filter(Boolean);
  return{pool,f,c1,c2,c};
}
function isOptimalTiming(myTurns,oppTurns){
  const u=Math.max(1,Number(oppTurns)||1);
  if(u<=1)return{ok:false,txt:"Rival de 1 turno: siempre regalas 1 turno al lanzar."};
  const rem=myTurns%u;
  if(rem===u-1)return{ok:true,txt:`Timing óptimo: lanzas 1 turno antes del fin del básico rival (${rem}/${u}).`};
  return{ok:false,txt:`Timing no óptimo (${rem}/${u} turnos del ciclo rival): podrías regalar energía.`};
}
function stepEsimFast(f){
  if(!f||f.g<=0)return;
  const startT=ESIM_STATE.turns+1;
  const raw=ESIM_STATE.energy+f.g;
  const waste=Math.max(0,raw-100);
  ESIM_STATE.energy=Math.min(100,raw);
  ESIM_STATE.turns+=f.u;
  ESIM_STATE.fasts+=1;
  ESIM_STATE.wasted+=waste;
  ESIM_STATE.generated+=f.g;
  const endT=ESIM_STATE.turns;
  ESIM_STATE.events.push({
    kind:"fast",
    turnLbl:f.u>1?`T${startT}–${endT}`:`T${startT}`,
    name:f.n,
    detail:`${ESIM_STATE.energy} E${waste?` (+${waste} perd.)`:""}`,
    waste
  });
}
function stepEsimCharge(cm){
  if(!cm||ESIM_STATE.energy<cm.e)return;
  const t=isOptimalTiming(ESIM_STATE.turns,ESIM_STATE.oppTurns);
  ESIM_STATE.energy-=cm.e;
  ESIM_STATE.events.push({
    kind:"charge",
    turnLbl:`T${ESIM_STATE.turns}`,
    name:cm.n,
    detail:`−${cm.e}E → ${ESIM_STATE.energy}E`,
    ok:t.ok
  });
}
function resetEsimRun(){
  stopEsimAuto();
  ESIM_STATE.energy=0;
  ESIM_STATE.turns=0;
  ESIM_STATE.fasts=0;
  ESIM_STATE.wasted=0;
  ESIM_STATE.generated=0;
  ESIM_STATE.events=[];
}
function renderEnergySim(){
  const root=document.getElementById("eq-esim-root");
  if(!root)return;
  ensureEsimData();
  const list=getEsimList();
  const p=findEsimMon(ESIM_STATE.mon,list);
  if(p&&!ESIM_STATE.mon)ESIM_STATE.mon=p.n;
  const dlOpts=list.slice(0,250).map(x=>`<option value="${esc(x.n)}">`).join("");
  const {pool,f,c1,c2,c}=getEsimSelectedMoves(p);
  const oppU=ESIM_STATE.oppTurns;
  const pct=Math.min(100,Math.max(0,ESIM_STATE.energy));
  const overPct=Math.min(100,Math.max(0,ESIM_STATE.wasted));
  const r=36, circ=2*Math.PI*r, dashOff=circ*(1-pct/100);
  const eff=ESIM_STATE.generated>0?Math.round((1-ESIM_STATE.wasted/ESIM_STATE.generated)*100):100;
  const rankNum=p?list.indexOf(p)+1:0;

  const readyMoves=c.filter(cm=>ESIM_STATE.energy>=cm.e).map(cm=>cm.n);
  const nearCap=ESIM_STATE.energy+f.g>100&&f.g>0;
  const timing=ESIM_STATE.turns>0?isOptimalTiming(ESIM_STATE.turns,oppU):null;

  const fastOpts=pool.fasts.map(m=>`<option value="${esc(m.id||m.n)}"${(m.id||m.n)===(f.id||f.n)?" selected":""}>${esc(m.n)}${m.leg?"*":""} (+${m.g}E · ${m.u}t)</option>`).join("");
  const c1Opts=pool.charged.map(m=>`<option value="${esc(m.id||m.n)}"${c1&&(m.id||m.n)===(c1.id||c1.n)?" selected":""}>${esc(m.n)}${m.leg?"*":""} (${m.e}E)</option>`).join("");
  const c2Opts=`<option value="__none__"${ESIM_STATE.c2Key==="__none__"?" selected":""}>Ninguno</option>`+
    pool.charged.map(m=>`<option value="${esc(m.id||m.n)}"${c2&&ESIM_STATE.c2Key!=="__none__"&&(m.id||m.n)===(c2.id||c2.n)?" selected":""}>${esc(m.n)}${m.leg?"*":""} (${m.e}E)</option>`).join("");

  const chargeCards=c.map((cm,i)=>{
    const isReady=ESIM_STATE.energy>=cm.e;
    const fill=Math.min(100,Math.round(ESIM_STATE.energy/cm.e*100));
    return `
      <button type="button" class="eq-esim-mcard${isReady?" is-ready":""}${i===1?" is-alt":""}" data-esim-act="c${i}"${isReady?"":" disabled"}>
        <div class="eq-esim-mcard-top">
          <strong>${esc(cm.n)}${cm.leg?' <span class="tag" style="font-size:.66rem;padding:1px 5px">MT Élite</span>':""}</strong>
          <span>${isReady?`LISTO (${ESIM_STATE.energy}/${cm.e})`:`${ESIM_STATE.energy}/${cm.e} E`}</span>
        </div>
        <div class="eq-esim-mcard-bar"><span style="width:${fill}%"></span></div>
        <small>${isReady?"Pulsa para lanzar":`Faltan ${cm.e-ESIM_STATE.energy} E`}</small>
      </button>`;
  }).join("");

  const chargeBtns=c.map((cm,i)=>{
    const dis=ESIM_STATE.energy<cm.e?" disabled":"";
    return `<button type="button" class="btn-sm" data-esim-act="c${i}"${dis}>Lanzar ${esc(cm.n)} (−${cm.e}E)</button>`;
  }).join("");

  const guideItems=c.map(cm=>{
    const seq=calcFastMovesSequence(f.g,cm.e,f.u,3);
    const seqStr=seq.length?seq.map((s,i)=>`${i+1}.º: ${s.basicos} (${s.turnos}t)`).join(" · "):"sin dato";
    return `<li><strong>${esc(cm.n)}</strong> (${cm.e}E): ${seqStr}</li>`;
  }).join("");

  const timelineHtml=ESIM_STATE.events.length
    ?ESIM_STATE.events.slice(-8).map(ev=>`
      <div class="eq-esim-step is-${ev.kind}${ev.waste?" is-waste":""}">
        <span class="eq-esim-dot">${ev.kind==="charge"?"⚡":"•"}</span>
        <span class="eq-esim-pill">${esc(ev.turnLbl)}</span>
        <strong class="eq-esim-step-n">${esc(ev.name)}</strong>
        <small>${esc(ev.detail)}</small>
      </div>`).join("")
    :`<p class="mu" style="margin:4px 0 0;font-size:.82rem">Pulsa «+1 ${esc(f.n||"Básico")}» o «Autoreproducir» para construir la secuencia.</p>`;

  const ringColor=pct>=100?"#ef4444":readyMoves.length?"#38bdf8":"#60a5fa";

  root.innerHTML=`
    <datalist id="eq-esim-dl">${dlOpts}</datalist>
    <div class="eq-esim-header">
      <div class="eq-esim-id">
        <div class="eq-esim-title">
          <strong>${p?`#${rankNum} ${esc(p.n)}`:"Selecciona un Pokémon"}</strong>
          ${p?`<span class="tag">${esc(f.n)}: +${f.g}E / ${f.u}t (${(f.u*0.5).toFixed(1).replace(".",",")} s)</span>`:""}
        </div>
        <div class="eq-esim-inputs">
          <label>Pokémon
            <input type="text" list="eq-esim-dl" data-esim-mon="1" value="${esc(ESIM_STATE.mon)}" placeholder="Buscar Pokémon">
          </label>
          <label>Ataque rápido
            <select data-esim-mv="fastKey"${pool.fasts.length?"":" disabled"}>${fastOpts}</select>
          </label>
          <label>Cargado 1
            <select data-esim-mv="c1Key"${pool.charged.length?"":" disabled"}>${c1Opts}</select>
          </label>
          <label>Cargado 2
            <select data-esim-mv="c2Key"${pool.charged.length?"":" disabled"}>${c2Opts}</select>
          </label>
          <label>Rápido rival (turnos)
            <select data-esim-opp="1">
              ${[1,2,3,4,5].map(t=>`<option value="${t}"${oppU===t?" selected":""}>${t} turno${t>1?"s":""} (${(t*0.5).toFixed(1).replace(".",",")} s)</option>`).join("")}
            </select>
          </label>
        </div>
      </div>
      <div class="eq-esim-mode-box">
        <span class="mu" style="font-size:.78rem">Modo educativo: Práctica paso a paso</span>
        <div class="eq-esim-head-btns">
          <button type="button" class="btn-sm" data-esim-act="reset">Reiniciar</button>
          <button type="button" class="btn-sm${ESIM_STATE.auto?" is-playing":""}" data-esim-act="auto">${ESIM_STATE.auto?"Pausar":"Autoreproducir"}</button>
        </div>
      </div>
    </div>

    <div class="eq-esim-layout">
      <div class="eq-esim-main">
        <div class="eq-esim-gauge-row">
          <div class="eq-esim-ring" aria-label="Energía ${pct} de 100">
            <svg width="92" height="92" viewBox="0 0 92 92">
              <circle cx="46" cy="46" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="10"/>
              <circle cx="46" cy="46" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round"
                stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOff.toFixed(1)}" transform="rotate(-90 46 46)"/>
            </svg>
            <div class="eq-esim-ring-txt"><strong>${ESIM_STATE.energy}</strong><span>/100</span></div>
          </div>
          <div class="eq-esim-bars">
            <div class="eq-esim-bar-lbl"><strong>Energía actual: ${ESIM_STATE.energy} / 100</strong></div>
            <div class="iv-bar" aria-hidden="true"><span class="${pct>=100?"top":""}" style="width:${pct}%"></span></div>
            <div class="eq-esim-bar-lbl mu" style="margin-top:6px"><span>Sobrellenado (Overfarm perdido): <strong class="${ESIM_STATE.wasted>0?"eq-bad":""}">${ESIM_STATE.wasted} / 100</strong></span></div>
            <div class="eq-esim-overbar" aria-hidden="true"><span style="width:${overPct}%"></span></div>
          </div>
        </div>

        ${chargeCards?`<div class="eq-esim-mcards">${chargeCards}</div>`:""}

        <div class="eq-esim-actions">
          <button type="button" class="btn-sm eq-esim-primary" data-esim-act="fast"${f.g<=0?" disabled":""}>+1 ${esc(f.n||"Básico")} (+${f.g}E · ${f.u}t)</button>
          ${chargeBtns}
        </div>

        <div class="eq-esim-timeline-box">
          <div class="eq-esim-subhead">Secuencia de combate — Registro de turnos</div>
          <div class="eq-esim-timeline">${timelineHtml}</div>
        </div>
      </div>

      <aside class="eq-esim-side">
        <div class="eq-esim-scard">
          <h3>Estado de Energía y Alertas</h3>
          <p class="mu" style="margin:0 0 6px;font-size:.82rem">Básicos: <strong>${ESIM_STATE.fasts}</strong> · Turnos: <strong>${ESIM_STATE.turns}</strong> (${(ESIM_STATE.turns*0.5).toFixed(1).replace(".",",")} s)</p>
          <div class="eq-esim-alert"><strong>⚡ ${ESIM_STATE.energy} Energía</strong><small>${readyMoves.length?`Suficiente para ${esc(readyMoves.join(" y "))}`:"Sigue cargando básicos."}</small></div>
          ${nearCap?`<div class="eq-esim-alert is-warn"><strong>⚠ ¡Cuidado con el tope de 100!</strong><small>El próximo básico desperdiciará ${ESIM_STATE.energy+f.g-100} E.</small></div>`:""}
          ${timing?`<div class="eq-esim-alert ${timing.ok?"is-ok":"is-warn"}"><strong>${timing.ok?"✓ Buen timing":"! Timing mejorable"}</strong><small>${esc(timing.txt)}</small></div>`:""}
        </div>

        <div class="eq-esim-scard">
          <h3>Guía de Conteo y Timing óptimo</h3>
          <ul class="eq-esim-guide">
            ${guideItems||"<li>Sin ataques cargados disponibles.</li>"}
            <li>vs. Rival de ${oppU} turno${oppU>1?"s":""}: lanza en turnos ${oppU===1?"(siempre cedes 1t)":`múltiplos de ${oppU} − 1 (ej. ${oppU-1}, ${2*oppU-1}, ${3*oppU-1})`}.</li>
          </ul>
        </div>

        <div class="eq-esim-scard">
          <h3>Métricas de la Secuencia</h3>
          <div class="eq-esim-metric"><span>Energía generada</span><strong>${ESIM_STATE.generated} E</strong></div>
          <div class="eq-esim-metric"><span>Energía desperdiciada</span><strong class="${ESIM_STATE.wasted>0?"eq-bad":""}">${ESIM_STATE.wasted} E</strong></div>
          <div class="eq-esim-metric"><span>Eficiencia energética</span><strong class="${eff>=90?"eq-ok":"eq-bad"}">${eff}%</strong></div>
        </div>
      </aside>
    </div>
    <p class="mu" style="margin:8px 0 0;font-size:.78rem">* Movimiento de legado / evento (suele requerir MT Élite). Herramienta educativa de conteo y energía (tope 100). No simula CMP, escudos ni cambios de estadísticas.</p>`;
}
function initEnergySim(){
  if(typeof document==="undefined"||typeof document.getElementById!=="function")return;
  const det=document.getElementById("eq-energy-sim");
  if(!det||det.dataset.esimBound==="1")return;
  det.dataset.esimBound="1";
  det.addEventListener("toggle",()=>{if(det.open){ensureEsimData();renderEnergySim();}else stopEsimAuto();});
  det.addEventListener("change",e=>{
    const el=e.target;
    if(el.dataset.esimMon){
      ESIM_STATE.mon=el.value;
      ESIM_STATE.fastKey="";
      ESIM_STATE.c1Key="";
      ESIM_STATE.c2Key="";
      resetEsimRun();
      renderEnergySim();
    }else if(el.dataset.esimMv){
      ESIM_STATE[el.dataset.esimMv]=el.value;
      resetEsimRun();
      renderEnergySim();
    }else if(el.dataset.esimOpp){
      ESIM_STATE.oppTurns=Number(el.value)||2;
      renderEnergySim();
    }
  });
  det.addEventListener("click",e=>{
    const btn=e.target.closest?e.target.closest("[data-esim-act]"):e.target;
    const act=btn&&btn.dataset?btn.dataset.esimAct:"";
    if(!act)return;
    const p=findEsimMon(ESIM_STATE.mon,getEsimList());
    const {f,c}=getEsimSelectedMoves(p);
    if(act==="reset"){
      resetEsimRun();
    }else if(act==="auto"){
      if(ESIM_STATE.auto){stopEsimAuto();}
      else if(f.g>0){
        ESIM_STATE.auto=true;
        ESIM_TIMER=setInterval(()=>{
          const curP=findEsimMon(ESIM_STATE.mon,getEsimList());
          const curM=getEsimSelectedMoves(curP);
          if(!curM.f.g||ESIM_STATE.energy>=100){stopEsimAuto();renderEnergySim();return;}
          stepEsimFast(curM.f);
          renderEnergySim();
        },650);
      }
    }else if(act==="fast"){
      stopEsimAuto();
      stepEsimFast(f);
    }else if(act.startsWith("c")){
      stopEsimAuto();
      stepEsimCharge(c[Number(act.slice(1))]);
    }
    renderEnergySim();
  });
}
if(typeof document!=="undefined"&&typeof document.getElementById==="function"){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initEnergySim);
  else initEnergySim();
}
