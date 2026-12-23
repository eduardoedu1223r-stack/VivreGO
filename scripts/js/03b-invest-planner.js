/* === Planificador de inversión PvP (Opción A vs. B + Proyectos y equipos) === */
const INV_STORAGE_KEY="vivrego_inv_planner_v1";
let INV_MODE="compare";
let INV_RESERVE={dust:"",xl:""};
let INV_MSG="";
let INV_PROJ_SORT="prio";
let INV_PROJ_M2=true;
let INV_PROJECTS=[];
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
      if(Array.isArray(parsed.projects))INV_PROJECTS=parsed.projects;
      if(parsed.projSort)INV_PROJ_SORT=String(parsed.projSort);
      if(typeof parsed.projM2==="boolean")INV_PROJ_M2=parsed.projM2;
    }
  }catch(_){}
}
function saveInvData(){
  try{
    if(typeof localStorage==="undefined")return false;
    localStorage.setItem(INV_STORAGE_KEY,JSON.stringify({
      A:INV_STATE.A,
      B:INV_STATE.B,
      reserve:INV_RESERVE,
      projects:INV_PROJECTS,
      projSort:INV_PROJ_SORT,
      projM2:INV_PROJ_M2
    }));
    return true;
  }catch(_){return false;}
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
function invPrioOrder(pr){
  return pr==="alta"?0:pr==="media"?1:2;
}
function renderProjectsView(list){
  const resDust=Number(INV_RESERVE.dust)||0;
  const rows=INV_PROJECTS.map((r,idx)=>{
    const effRow={id:r.id,from:r.from,to:r.to,mod:r.mod||"normal",m2:INV_PROJ_M2&&Boolean(r.m2!==false)};
    const info=calcInvRow(effRow,list);
    const rankNum=info.p?list.indexOf(info.p)+1:9999;
    return {r,idx,info,rankNum};
  });

  // Ordenamiento comparativo
  rows.sort((x,y)=>{
    if(Boolean(x.r.done)!==Boolean(y.r.done))return x.r.done?1:-1;
    if(INV_PROJ_SORT==="dust")return x.info.dust-y.info.dust;
    if(INV_PROJ_SORT==="xl")return x.info.xl-y.info.xl;
    if(INV_PROJ_SORT==="rank")return x.rankNum-y.rankNum;
    const dp=invPrioOrder(x.r.prio)-invPrioOrder(y.r.prio);
    return dp!==0?dp:(x.info.dust-y.info.dust);
  });

  let pendingDust=0,pendingCount=0,doneCount=0,missingM2=false;
  for(const x of rows){
    if(!x.info.p)continue;
    if(x.r.done){doneCount++;continue;}
    pendingCount++;
    pendingDust+=x.info.dust;
    if(x.info.missingM2)missingM2=true;
  }

  const pct=pendingDust>0?Math.min(100,Math.round((resDust/pendingDust)*100)):(pendingCount===0&&doneCount>0?100:0);
  const diffDust=INV_RESERVE.dust!==""?(resDust-pendingDust):null;

  const summary=`
    <div class="eq-inv-banner" style="display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px">
        <strong>Presupuesto de Polvos Estelares (pendientes: ${pendingCount} · listos: ${doneCount})</strong>
        <span style="font-size:.9rem"><strong>${fmtInvNum(pendingDust)}${missingM2?" *":""}</strong> Polvo necesario</span>
      </div>
      <div style="height:10px;border-radius:999px;background:rgba(148,163,184,.2);overflow:hidden">
        <div style="height:100%;width:${pct}%;background:${pct>=100?"#22c55e":"#38bdf8"};border-radius:999px;transition:width .2s"></div>
      </div>
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:.82rem" class="mu">
        <span>Progreso en polvos: <strong>${pct}%</strong>${INV_RESERVE.dust===""?" (ingresa tu reserva de Polvo arriba)":""}</span>
        ${diffDust!==null?`<span class="${diffDust>=0?"eq-ok":"eq-bad"}">${diffDust>=0?"Te sobran +"+fmtInvNum(diffDust):"Te faltan "+fmtInvNum(-diffDust)} Polvos</span>`:""}
      </div>
    </div>`;

  const toolbar=`
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:10px 0 12px">
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
        <button type="button" class="btn-sm" data-proj-import="1">+ Importar equipo actual</button>
        <button type="button" class="btn-sm" data-proj-add="1">+ Añadir Pokémon</button>
        <label class="eq-inv-chk" style="margin-left:4px"><input type="checkbox" data-proj-m2-global="1"${INV_PROJ_M2?" checked":""}> Incluir 2.º ataque</label>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <label for="eq-proj-sort" class="mu" style="font-size:.82rem">Ordenar:</label>
        <select id="eq-proj-sort" data-proj-sort="1" style="min-height:32px;font-size:.82rem">
          <option value="prio"${INV_PROJ_SORT==="prio"?" selected":""}>Prioridad</option>
          <option value="dust"${INV_PROJ_SORT==="dust"?" selected":""}>Más barato (Polvo)</option>
          <option value="xl"${INV_PROJ_SORT==="xl"?" selected":""}>Menos Caramelos XL</option>
          <option value="rank"${INV_PROJ_SORT==="rank"?" selected":""}>Ranking PvPoke</option>
        </select>
        ${INV_PROJECTS.length?`<button type="button" class="btn-sm" data-proj-clear="1">Vaciar lista</button>`:""}
      </div>
    </div>`;

  const cards=rows.length?rows.map(({r,idx,info,rankNum})=>{
    const head=info.p?`#${rankNum} ${esc(info.p.n)}`:"Pokémon sin definir";
    const costLine=info.p
      ?`<strong>${fmtInvNum(info.dust)}</strong> Polvo · <strong>${fmtInvNum(info.candy)}</strong> Caramelos · <strong>${fmtInvNum(info.xl)}</strong> XL${(INV_PROJ_M2&&r.m2!==false)?` (2.º ataque: ${info.missingM2?"sin dato":fmtInvNum(info.dustM2)})`:""}`
      :"Elige un Pokémon para calcular sus recursos individuales.";
    return `
      <div class="eq-inv-card" style="${r.done?"opacity:.6":""}">
        <div class="eq-inv-card-top">
          <div class="eq-inv-card-title">
            <label class="eq-inv-chk" style="margin:0"><input type="checkbox" data-proj-idx="${idx}" data-proj-field="done"${r.done?" checked":""}> Listo</label>
            <strong>${head}</strong>
            ${invModBadge(r.mod||"normal")}
            <span class="tag">Nv. ${fmtInvLvl(r.from)} → ${fmtInvLvl(r.to)}</span>
          </div>
          <button type="button" class="eq-inv-del" data-proj-del="${idx}" aria-label="Quitar proyecto">×</button>
        </div>
        <div class="eq-inv-controls">
          <input type="text" list="eq-inv-dl" class="eq-inv-mon" data-proj-idx="${idx}" data-proj-field="id" value="${esc(r.id)}" placeholder="Buscar Pokémon">
          <select data-proj-idx="${idx}" data-proj-field="mod" aria-label="Estado">
            <option value="normal"${(r.mod||"normal")==="normal"?" selected":""}>Normal</option>
            <option value="shadow"${r.mod==="shadow"?" selected":""}>Oscuro (+20%)</option>
            <option value="purified"${r.mod==="purified"?" selected":""}>Purificado (−10% / −20% 2.º)</option>
            <option value="lucky"${r.mod==="lucky"?" selected":""}>Con suerte (−50% polvo)</option>
          </select>
          <select data-proj-idx="${idx}" data-proj-field="prio" aria-label="Prioridad">
            <option value="alta"${(r.prio||"media")==="alta"?" selected":""}>Prioridad: Alta</option>
            <option value="media"${(r.prio||"media")==="media"?" selected":""}>Prioridad: Media</option>
            <option value="baja"${r.prio==="baja"?" selected":""}>Prioridad: Baja</option>
          </select>
          <label class="eq-inv-chk"><input type="checkbox" data-proj-idx="${idx}" data-proj-field="m2"${r.m2!==false?" checked":""}> 2.º</label>
        </div>
        <div class="eq-inv-sliders">
          <label><span>Nv. inicial: <strong>${fmtInvLvl(r.from)}</strong></span><input type="range" min="1" max="50" step="0.5" data-proj-idx="${idx}" data-proj-field="from" value="${r.from}"></label>
          <label><span>Nv. final: <strong>${fmtInvLvl(r.to)}</strong></span><input type="range" min="1" max="50" step="0.5" data-proj-idx="${idx}" data-proj-field="to" value="${r.to}"></label>
        </div>
        <div class="eq-inv-costline">${costLine}</div>
      </div>`;
  }).join(""):`<p class="mu" style="margin:8px 0">No tienes Pokémon en tu lista de proyectos. Usa <strong>+ Importar equipo actual</strong> (puedes importar varios equipos y se deduplicarán automáticamente) o <strong>+ Añadir Pokémon</strong>.</p>`;

  return `${summary}${toolbar}<div class="eq-inv-list">${cards}</div>`;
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
        <button type="button" class="eq-inv-tab${INV_MODE==="compare"?" is-active":""}" data-inv-mode="compare">Comparar (A vs. B)</button>
        <button type="button" class="eq-inv-tab${INV_MODE==="single"?" is-active":""}" data-inv-mode="single">Un solo equipo</button>
        <button type="button" class="eq-inv-tab${INV_MODE==="projects"?" is-active":""}" data-inv-mode="projects">Proyectos y equipos${INV_PROJECTS.length?` (${INV_PROJECTS.length})`:""}</button>
      </div>
      <div class="eq-inv-reserve">
        <span>Tu reserva (opcional):</span>
        <input type="number" min="0" step="1000" data-inv-res="dust" value="${esc(INV_RESERVE.dust)}" placeholder="Polvo" aria-label="Reserva de polvo">
        ${INV_MODE==="projects"?"":`<input type="number" min="0" step="1" data-inv-res="xl" value="${esc(INV_RESERVE.xl)}" placeholder="XL" aria-label="Reserva de Caramelos XL">`}
      </div>
    </div>`;

  let bodyHtml="";
  if(INV_MODE==="projects"){
    bodyHtml=renderProjectsView(list);
  }else{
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
          ?`Coste: <strong>${fmtInvNum(info.dustLvl)}</strong> Polvo · <strong>${fmtInvNum(info.candy)}</strong> Caramelos · <strong>${fmtInvNum(info.xl)}</strong> XL${r.m2?` · 2.º ataque: ${info.missingM2?"sin dato":fmtInvNum(info.dustM2)+" Polvo (Total: "+fmtInvNum(info.dust)+" Polvo)"}`:""}`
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
    bodyHtml=`${banner}${grid}`;
  }

  const footer=`
    <div class="eq-inv-footer">
      <button type="button" class="btn-sm" data-inv-save="1">Guardar datos</button>
      <button type="button" class="btn-sm" data-inv-copy="1">Copiar resumen</button>
      ${INV_MSG?`<span class="eq-inv-msg">${esc(INV_MSG)}</span>`:""}
    </div>
    <p class="mu" style="margin:8px 0 0;font-size:.8rem">Los Polvos Estelares se suman en una bolsa global. En la pestaña Proyectos, los Caramelos y XL se muestran por especie para no mezclar familias evolutivas.</p>`;

  root.innerHTML=`<datalist id="eq-inv-dl">${dlOpts}</datalist>${topBar}${bodyHtml}${footer}`;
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
    if(el.dataset.projIdx!=null){
      const idx=Number(el.dataset.projIdx), f=el.dataset.projField;
      if(!INV_PROJECTS[idx]||!f)return;
      if(f==="from"||f==="to"){
        INV_PROJECTS[idx][f]=Number(el.value);
        const lbl=el.parentElement&&el.parentElement.querySelector("strong");
        if(lbl)lbl.textContent=fmtInvLvl(el.value);
      }else if(f==="id"){
        INV_PROJECTS[idx].id=el.value;
        const p=findInvMon(el.value,getInvLeagueList());
        if(p&&p.l)INV_PROJECTS[idx].to=p.l;
        if(p&&p.i&&p.i.endsWith("_shadow"))INV_PROJECTS[idx].mod="shadow";
      }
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
    if(el.dataset.projM2Global){
      INV_PROJ_M2=el.checked;
      saveInvData(); renderInvestPlanner();
      return;
    }
    if(el.dataset.projSort){
      INV_PROJ_SORT=el.value;
      saveInvData(); renderInvestPlanner();
      return;
    }
    if(el.dataset.projIdx!=null){
      const idx=Number(el.dataset.projIdx), f=el.dataset.projField;
      if(!INV_PROJECTS[idx]||!f)return;
      INV_PROJECTS[idx][f]=el.type==="checkbox"?el.checked:(f==="from"||f==="to")?Number(el.value):el.value;
      INV_MSG="";
      saveInvData(); renderInvestPlanner();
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
    }else if(e.target.dataset.projImport){
      const list=getInvLeagueList(), ids=getInvCurrentTeamIds();
      if(!ids.length){
        INV_MSG="No se detectaron Pokémon activos en los slots del equipo.";
        renderInvestPlanner(); return;
      }
      let added=0, skipped=0;
      const existing=new Set(INV_PROJECTS.map(r=>`${String(r.id||"").toLowerCase()}|${r.mod||"normal"}`));
      ids.forEach(raw=>{
        const p=findInvMon(raw,list);
        if(!p)return;
        const mod=(p.i&&p.i.endsWith("_shadow"))?"shadow":"normal";
        const key=`${p.n.toLowerCase()}|${mod}`;
        if(existing.has(key)){skipped++;return;}
        existing.add(key);
        INV_PROJECTS.push({id:p.n,from:20,to:p.l||40,mod,m2:true,prio:"media",done:false});
        added++;
      });
      INV_MSG=`Importados: ${added}${skipped?` · ${skipped} ya estaban en la lista (deduplicados)`:""}.`;
      saveInvData(); renderInvestPlanner();
    }else if(e.target.dataset.projAdd){
      INV_PROJECTS.push({id:"",from:20,to:40,mod:"normal",m2:true,prio:"media",done:false});
      INV_MSG=""; saveInvData(); renderInvestPlanner();
    }else if(e.target.dataset.projDel!=null){
      INV_PROJECTS.splice(Number(e.target.dataset.projDel),1);
      INV_MSG=""; saveInvData(); renderInvestPlanner();
    }else if(e.target.dataset.projClear){
      INV_PROJECTS=[];
      INV_MSG="Lista de proyectos vaciada."; saveInvData(); renderInvestPlanner();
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
      INV_MSG=saveInvData()?"Datos guardados en este navegador.":"No se pudo guardar en este navegador.";
      renderInvestPlanner();
    }else if(e.target.dataset.invCopy){
      const list=getInvLeagueList();
      let txt="";
      if(INV_MODE==="projects"){
        const pending=INV_PROJECTS.filter(r=>!r.done).map(r=>{
          const info=calcInvRow({id:r.id,from:r.from,to:r.to,mod:r.mod||"normal",m2:INV_PROJ_M2&&r.m2!==false},list);
          return info.p?`- ${info.p.n} (${r.prio||"media"}): ${fmtInvNum(info.dust)} Polvo · ${fmtInvNum(info.candy)} car. · ${fmtInvNum(info.xl)} XL`:null;
        }).filter(Boolean);
        txt=`VivreGO Proyectos PvP\n${pending.length?pending.join("\n"):"Sin Pokémon pendientes."}`;
      }else{
        const a=calcInvSide("A",list), b=calcInvSide("B",list);
        txt=`VivreGO Planificador PvP\nOpción A: ${fmtInvNum(a.dust)} Polvo · ${fmtInvNum(a.candy)} Caramelos · ${fmtInvNum(a.xl)} XL\nOpción B: ${fmtInvNum(b.dust)} Polvo · ${fmtInvNum(b.candy)} Caramelos · ${fmtInvNum(b.xl)} XL`;
      }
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