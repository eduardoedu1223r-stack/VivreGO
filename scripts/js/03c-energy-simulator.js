/* === Simulador de energía y conteo de ataques === */
let ESIM_STATE={mon:"",fastKey:"",c1Key:"",c2Key:"",oppTurns:2,energy:0,turns:0,fasts:0,wasted:0,generated:0,auto:false,events:[]};
let ESIM_TIMER=null;
let ESIM_LOADING=false;
function ensureEsimData(){
  const hasDex=(typeof DEX!=="undefined"&&Array.isArray(DEX)&&DEX.length>0);
  const hasMoves=(typeof MOVES_META==="object"&&MOVES_META&&Object.keys(MOVES_META).length>0);
  const hasStats=(typeof DEX_STATS_LEN!=="undefined"?DEX_STATS_LEN>0:hasDex);
  if(hasDex&&hasStats&&hasMoves)return;
  if(ESIM_LOADING||typeof fetchJson!=="function")return;
  ESIM_LOADING=true;
  const tasks=[];
  if(!hasDex||!(typeof DEX_STATS_LEN!=="undefined"&&DEX_STATS_LEN>0)){
    tasks.push(
      (typeof ensureDex==="function"
        ? Promise.resolve(ensureDex())
        : fetchJson("data/dex.json").then(d=>{if(Array.isArray(d)&&d.length){DEX=d;if(typeof invalidateSearchCaches==="function")invalidateSearchCaches();}}))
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
const ESIM_MU_STATE={mode:"1v1",opp:"",shA:1,shB:1,enA:0,enB:0};
function buildEsimMuHtml(p,f,c,list){
  if(!p||typeof simulate1v1Matchup!=="function")return "";
  const lg=(typeof $==="function"&&$("tleague")?$("tleague").value:"super");
  const normMv=(mv,orig)=>{if(!mv)return orig||null;if(orig&&(orig.id===mv.id||orig.n===mv.n))return Object.assign({},orig,mv);return (mv.t&&Number.isFinite(Number(mv.p)))?mv:(orig?Object.assign({},mv,{t:orig.t,p:orig.p}):mv);};
  const fFull=normMv(f,p.f);
  const cFull=(c||[]).map((cm,i)=>normMv(cm,(p.m||[])[i])).filter(Boolean);
  const att=Object.assign({},p,{f:fFull&&fFull.t?fFull:p.f,m:cFull.length&&cFull.every(x=>x.t)?cFull:(p.m||[])});
  const opts={shA:ESIM_MU_STATE.shA,shB:ESIM_MU_STATE.shB,enA:ESIM_MU_STATE.enA,enB:ESIM_MU_STATE.enB};
  const badge=r=>r>=550?`<strong class="eq-ok">Gana (${r})</strong>`:(r<=450?`<strong class="eq-bad">Pierde (${r})</strong>`:`<strong>Ajustado (${r})</strong>`);
  const shOpts=v=>[0,1,2].map(n=>`<option value="${n}"${v===n?" selected":""}>${n} escudo${n===1?"":"s"}</option>`).join("");
  let body="";
  if(ESIM_MU_STATE.mode==="top10"){
    const rows=list.filter(x=>x!==p).slice(0,10).map((opp,i)=>{
      const res=simulate1v1Matchup(att,opp,lg,opts);
      const r=Math.round(Number(res&&res.rating)||500);
      return `<div class="eq-esim-metric"><span>#${i+1} ${esc(opp.n)}</span>${badge(r)}</div>`;
    }).join("");
    body=rows||`<p class="mu" style="margin:6px 0 0;font-size:.82rem">Sin rivales suficientes en esta liga.</p>`;
  }else{
    const opp=(ESIM_MU_STATE.opp?findEsimMon(ESIM_MU_STATE.opp,list):null)||list.find(x=>x!==p)||null;
    if(opp&&!ESIM_MU_STATE.opp)ESIM_MU_STATE.opp=opp.n;
    if(opp){
      const res=simulate1v1Matchup(att,opp,lg,opts);
      const r=Math.round(Number(res&&res.rating)||500);
      const tagTxt=res&&res.usedPhysics?"Simulación por turnos":"Estimación por puntuación base";
      body=`<div class="eq-esim-metric"><span>${esc(p.n)} vs. ${esc(opp.n)}</span>${badge(r)}</div>`+
        `<p class="mu" style="margin:4px 0 0;font-size:.78rem">${tagTxt} · Escudos ${opts.shA}-${opts.shB} · Energía inicial ${opts.enA}/${opts.enB}E.</p>`;
    }
  }
  return `<div class="eq-esim-scard" style="margin-top:10px">
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px">
      <h3 style="margin:0">Comparador 1 vs. 1 / Top 10</h3>
      <span class="tag">Estimación (sin baiting exacto)</span>
    </div>
    <div class="eq-esim-inputs" style="margin:8px 0">
      <label>Modo
        <select data-esim-mu="mode">
          <option value="1v1"${ESIM_MU_STATE.mode==="1v1"?" selected":""}>1 vs. 1</option>
          <option value="top10"${ESIM_MU_STATE.mode==="top10"?" selected":""}>1 vs. Top 10</option>
        </select>
      </label>
      ${ESIM_MU_STATE.mode==="1v1"?`<label>Rival<input type="text" list="eq-esim-dl" data-esim-mu="opp" value="${esc(ESIM_MU_STATE.opp)}" placeholder="Buscar rival"></label>`:""}
      <label>Tus escudos<select data-esim-mu="shA">${shOpts(ESIM_MU_STATE.shA)}</select></label>
      <label>Escudos rival<select data-esim-mu="shB">${shOpts(ESIM_MU_STATE.shB)}</select></label>
      <label>Tu energía ini.<input type="number" min="0" max="100" step="1" data-esim-mu="enA" value="${ESIM_MU_STATE.enA}" style="min-width:84px;max-width:100px"></label>
      <label>Energía rival<input type="number" min="0" max="100" step="1" data-esim-mu="enB" value="${ESIM_MU_STATE.enB}" style="min-width:84px;max-width:100px"></label>
    </div>
    ${body}
  </div>`;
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
    ${buildEsimMuHtml(p,f,c,list)}
    <p class="mu" style="margin:8px 0 0;font-size:.78rem">* Movimiento de legado / evento (suele requerir MT Élite). El contador superior es educativo (energía, tope 100). El comparador inferior estima escudos y energía inicial, sin baiting exacto ni cambios de estadísticas.</p>`;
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
    }else if(el.dataset.esimMu){
      const k=el.dataset.esimMu;
      ESIM_MU_STATE[k]=(k==="mode"||k==="opp")?el.value:Math.max(0,Math.min(k.startsWith("sh")?2:100,Number(el.value)||0));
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
