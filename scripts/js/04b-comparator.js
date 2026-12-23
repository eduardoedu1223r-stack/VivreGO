/* COMPARADOR A VS B (MVP DE DATOS REALES) */
(function(){
  const CMP_LEAGUES = [
    {key:"super", label:"Liga Súper (1500 PC)", cap:1500},
    {key:"ultra", label:"Liga Ultra (2500 PC)", cap:2500},
    {key:"master", label:"Liga Master (Sin límite)", cap:0}
  ];

  function cmpEsc(s){
    return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function cmpFmtNum(n){
    const v=Number(n);
    return Number.isFinite(v)?v.toLocaleString("es-PE"):"—";
  }
  function cmpGetDexMap(){
    const m={};
    if(typeof DEX!=="undefined" && Array.isArray(DEX)){
      DEX.forEach(r=>{ if(r&&r[0]) m[String(r[0]).toLowerCase()]=r; });
    }
    return m;
  }
  function cmpGetRankingList(lg){
    if(typeof DATA!=="undefined" && DATA && Array.isArray(DATA[lg])) return DATA[lg];
    return [];
  }
  function cmpDexName(id, row){
    if(row && row[1]) return String(row[1]);
    return String(id||"").replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase());
  }
  function cmpFindMon(query, lg){
    const q=String(query||"").trim().toLowerCase();
    if(!q) return null;
    const norm=q.replace(/-/g,"_");
    const list=cmpGetRankingList(lg);
    const idx=list.findIndex(m=>String(m.i||"").toLowerCase()===norm || String(m.n||"").toLowerCase()===q);
    if(idx>=0){
      const mon=list[idx];
      return {id:String(mon.i), rank:idx+1, mon:mon, inMeta:true};
    }
    if(typeof resolveRivalForTeam==="function" && list.length){
      try{
        const r=resolveRivalForTeam(q, list, lg);
        if(r && r.mon && r.mon.i){
          const ri=list.findIndex(m=>m.i===r.mon.i);
          return {id:String(r.mon.i), rank:ri>=0?ri+1:null, mon:r.mon, inMeta:true};
        }
      }catch(_e){}
    }
    const dexMap=cmpGetDexMap();
    const dexHit=dexMap[norm] || Object.values(dexMap).find(r=>String(r[1]||"").toLowerCase()===q);
    if(dexHit) return {id:String(dexHit[0]), rank:null, mon:null, dex:dexHit, inMeta:false};
    return null;
  }
  function cmpBuildDatalist(lg){
    const dl=document.getElementById("cmp-species-list");
    if(!dl) return;
    const seen=new Set();
    const opts=[];
    cmpGetRankingList(lg).slice(0,250).forEach(m=>{
      const id=String(m.i||"");
      const name=String(m.n||id);
      if(!id||seen.has(id)) return;
      seen.add(id);
      opts.push(`<option value="${cmpEsc(id)}">${cmpEsc(name)} (Meta)</option>`);
    });
    if(typeof DEX!=="undefined" && Array.isArray(DEX)){
      DEX.slice(0,600).forEach(r=>{
        const id=String(r[0]||"");
        if(!id||seen.has(id)) return;
        seen.add(id);
        opts.push(`<option value="${cmpEsc(id)}">${cmpEsc(r[1]||id)} (Solo Pokédex)</option>`);
      });
    }
    dl.innerHTML=opts.join("");
  }
  function cmpCalcBest(dexRow, cap){
    if(!dexRow || dexRow[2]==null || dexRow[3]==null || dexRow[4]==null || typeof league!=="function") return null;
    try{
      const stats=[Number(dexRow[2]), Number(dexRow[3]), Number(dexRow[4])];
      const res=league(stats, cap||10000, 1, 1, 0);
      if(res && res.best) return res.best;
      if(Array.isArray(res) && res[0]) return res[0];
    }catch(_e){}
    return null;
  }
  function cmpCostFor(lvl, isShadow, secondMoveCost){
    if(typeof calcPowerUpCost!=="function") return null;
    const toLvl=Number(lvl||0);
    if(!toLvl) return null;
    const mod=isShadow?"shadow":"normal";
    const c=calcPowerUpCost(15, toLvl, mod);
    const m2=Number(secondMoveCost||0);
    return {dust:c.dust, candy:c.candy, xl:c.xl, m2:Number.isFinite(m2)?m2:0};
  }
  function cmpTypes(entry){
    if(entry.mon && Array.isArray(entry.mon.t)) return entry.mon.t;
    if(entry.dex && Array.isArray(entry.dex[6])) return entry.dex[6];
    return [];
  }
  function cmpMoves(entry){
    if(!entry.mon) return [];
    const out=[];
    if(entry.mon.f && entry.mon.f.n) out.push(`${entry.mon.f.n} (${entry.mon.f.u||"?"}t)`);
    if(Array.isArray(entry.mon.m)){
      entry.mon.m.forEach(mv=>{ if(mv&&mv.n) out.push(`${mv.n} (${mv.e||"?"}e)`); });
    }
    return out;
  }
  function cmpRoleScore(entry, key){
    if(entry.mon && entry.mon.sc && entry.mon.sc[key]!=null){
      const n=Number(entry.mon.sc[key]);
      return Number.isFinite(n)?n:null;
    }
    return null;
  }
  function cmpUpdateUrl(aId, bId, lg){
    try{
      const u=new URL(window.location.href);
      if(u.pathname.replace(/\/+$/,"").toLowerCase()!=="/comparador") return;
      if(aId) u.searchParams.set("a", aId); else u.searchParams.delete("a");
      if(bId) u.searchParams.set("b", bId); else u.searchParams.delete("b");
      if(lg && lg!=="super") u.searchParams.set("league", lg); else u.searchParams.delete("league");
      window.history.replaceState(null, "", u.pathname + u.search);
    }catch(_e){}
  }

  let CMP_LOADING=false;
  function cmpEnsureData(lg){
    const tasks=[];
    if(typeof ensureDex==="function" && (typeof DEX_STATE==="undefined" || DEX_STATE!=="ready")){
      tasks.push(ensureDex().catch(()=>[]));
    }
    if(typeof ensureLeague==="function" && (typeof LEAGUE_STATE==="undefined" || LEAGUE_STATE[lg]!=="ready")){
      tasks.push(ensureLeague(lg).catch(()=>[]));
    }
    if(!tasks.length) return Promise.resolve();
    CMP_LOADING=true;
    return Promise.all(tasks).finally(()=>{ CMP_LOADING=false; });
  }

  function cmpRender(){
    const root=document.getElementById("view-comparador");
    const out=document.getElementById("cmp-result");
    const lgSel=document.getElementById("cmp-league");
    const aInp=document.getElementById("cmp-a");
    const bInp=document.getElementById("cmp-b");
    if(!root || root.hidden || !out || !lgSel || !aInp || !bInp) return;

    const lg=lgSel.value||"super";
    const lgObj=CMP_LEAGUES.find(x=>x.key===lg)||CMP_LEAGUES[0];

    const listReady=(typeof DATA!=="undefined" && Array.isArray(DATA[lg]) && DATA[lg].length>0);
    const dexReady=(typeof DEX!=="undefined" && Array.isArray(DEX) && DEX.length>0);
    if((!listReady || !dexReady) && !CMP_LOADING){
      out.innerHTML='<p class="mu">Cargando datos del formato y Pokédex…</p>';
      cmpEnsureData(lg).then(()=>cmpRender());
      return;
    }

    cmpBuildDatalist(lg);

    const aQ=aInp.value.trim();
    const bQ=bInp.value.trim();
    if(!aQ || !bQ){
      out.innerHTML='<p class="mu">Elige dos Pokémon arriba (por nombre o ID) para comparar stats, costes, roles y etiquetas objetivas.</p>';
      return;
    }

    const dexMap=cmpGetDexMap();
    const a=cmpFindMon(aQ, lg);
    const b=cmpFindMon(bQ, lg);
    if(!a || !b){
      out.innerHTML=`<p class="mu">No se encontró ${!a?`«${cmpEsc(aQ)}»`:""}${!a&&!b?" ni ":""}${!b?`«${cmpEsc(bQ)}»`:""}. Prueba con un ID (ej. <code>clodsire</code>, <code>quagsire</code>).</p>`;
      return;
    }

    a.dex=a.dex || dexMap[a.id.toLowerCase()] || null;
    b.dex=b.dex || dexMap[b.id.toLowerCase()] || null;
    const aName=(a.mon && a.mon.n) || cmpDexName(a.id, a.dex);
    const bName=(b.mon && b.mon.n) || cmpDexName(b.id, b.dex);

    cmpUpdateUrl(a.id, b.id, lg);

    const aBest=cmpCalcBest(a.dex, lgObj.cap);
    const bBest=cmpCalcBest(b.dex, lgObj.cap);
    const aLvl=(a.mon && a.mon.l!=null)?a.mon.l:(aBest?(aBest.l||aBest.lvl):null);
    const bLvl=(b.mon && b.mon.l!=null)?b.mon.l:(bBest?(bBest.l||bBest.lvl):null);
    const aProd=aBest?Number(aBest.p||aBest.sp||aBest.statProd||0):0;
    const bProd=bBest?Number(bBest.p||bBest.sp||bBest.statProd||0):0;

    const aCost=cmpCostFor(aLvl, a.id.endsWith("_shadow"), a.mon&&a.mon.c);
    const bCost=cmpCostFor(bLvl, b.id.endsWith("_shadow"), b.mon&&b.mon.c);

    const aTypes=cmpTypes(a).map(t=>`<span class="cmp-chip">${cmpEsc(t)}</span>`).join("") || '<span class="mu">—</span>';
    const bTypes=cmpTypes(b).map(t=>`<span class="cmp-chip">${cmpEsc(t)}</span>`).join("") || '<span class="mu">—</span>';

    const aBadge=a.inMeta?`<span class="cmp-badge">Ranking #${cmpEsc(a.rank!=null?a.rank:"—")}</span>`:'<span class="cmp-badge cmp-badge-mu">Solo Pokédex</span>';
    const bBadge=b.inMeta?`<span class="cmp-badge">Ranking #${cmpEsc(b.rank!=null?b.rank:"—")}</span>`:'<span class="cmp-badge cmp-badge-mu">Solo Pokédex</span>';

    const rolesArr=(typeof ROLES!=="undefined" && Array.isArray(ROLES))?ROLES:[
      {key:"general",label:"General"},{key:"inicios",label:"Inicios"},
      {key:"cerradores",label:"Cerradores"},{key:"cambios",label:"Cambios"},
      {key:"cargadores",label:"Cargadores"},{key:"atacantes",label:"Atacantes"},
      {key:"consistencia",label:"Consistencia"}
    ];
    let rolesRows="";
    const tags=[];
    let bestRoleDiff={label:null,diff:0,winner:null};

    rolesArr.forEach(r=>{
      const sa=cmpRoleScore(a, r.key);
      const sb=cmpRoleScore(b, r.key);
      const aWin=sa!=null&&sb!=null&&sa>sb;
      const bWin=sa!=null&&sb!=null&&sb>sa;
      if(sa!=null&&sb!=null){
        const d=Math.abs(sa-sb);
        if(d>bestRoleDiff.diff) bestRoleDiff={label:r.label, diff:d, winner:sa>sb?aName:bName};
      }
      rolesRows+=`<tr><td>${cmpEsc(r.label)}</td><td class="${aWin?"cmp-win":""}">${sa!=null?sa.toFixed(1):"—"}</td><td class="${bWin?"cmp-win":""}">${sb!=null?sb.toFixed(1):"—"}</td></tr>`;
    });

    if(aProd>0 && bProd>0 && aProd!==bProd){
      const hi=aProd>bProd?aName:bName;
      const lo=aProd>bProd?bProd:aProd;
      const pct=(((Math.max(aProd,bProd)-lo)/lo)*100).toFixed(1);
      tags.push(`<li><strong>Más aguante (stat product):</strong> ${cmpEsc(hi)} (+${pct}%)</li>`);
    }
    if(aCost && bCost && aCost.dust!==bCost.dust){
      const hi=aCost.dust<bCost.dust?aName:bName;
      const diffD=Math.abs(aCost.dust-bCost.dust);
      const diffXL=Math.abs((aCost.xl||0)-(bCost.xl||0));
      tags.push(`<li><strong>Más barato subir (desde Nv. 15):</strong> ${cmpEsc(hi)} (−${cmpFmtNum(diffD)} polvos${diffXL?` / ${cmpFmtNum(diffXL)} XL`:""})</li>`);
    }
    if(bestRoleDiff.winner && bestRoleDiff.diff>=1){
      tags.push(`<li><strong>Mayor ventaja en rol:</strong> ${cmpEsc(bestRoleDiff.winner)} en ${cmpEsc(bestRoleDiff.label)} (+${bestRoleDiff.diff.toFixed(1)} pts)</li>`);
    }
    if(a.inMeta && b.inMeta && a.mon.mu && a.mon.mu[b.id]!=null){
      const rating=Number(a.mon.mu[b.id]);
      const winner=rating>500?aName:(rating<500?bName:"Empate");
      tags.push(`<li><strong>1v1 directo (PvPoke):</strong> ${cmpEsc(winner)} (rating ${rating} para ${cmpEsc(aName)})</li>`);
    }else if(a.inMeta && b.inMeta && b.mon.mu && b.mon.mu[a.id]!=null){
      const rating=Number(b.mon.mu[a.id]);
      const winner=rating>500?bName:(rating<500?aName:"Empate");
      tags.push(`<li><strong>1v1 directo (PvPoke):</strong> ${cmpEsc(winner)} (rating ${rating} para ${cmpEsc(bName)})</li>`);
    }

    const aMoves=cmpMoves(a).map(m=>`<span class="cmp-chip">${cmpEsc(m)}</span>`).join(" ") || '<span class="mu">Sin datos de formato</span>';
    const bMoves=cmpMoves(b).map(m=>`<span class="cmp-chip">${cmpEsc(m)}</span>`).join(" ") || '<span class="mu">Sin datos de formato</span>';

    out.innerHTML=`
      <div class="cmp-grid">
        <div class="box cmp-card">
          <div class="cmp-card-head"><h3>${cmpEsc(aName)}</h3>${aBadge}</div>
          <div class="cmp-chips">${aTypes}</div>
          <p class="mu cmp-meta">Rango 1 PC/Nv.: ${aBest?`${cmpEsc(aBest.cp||"—")} PC · `:"—"}Nv. ${cmpEsc(aLvl!=null?aLvl:"—")}</p>
          <p class="mu cmp-meta">Coste Nv. 15 → Óptimo: ${aCost?`${cmpFmtNum(aCost.dust)} polvos · ${cmpFmtNum(aCost.candy)} car. · ${cmpFmtNum(aCost.xl)} XL`:"—"}${aCost&&aCost.m2?` (+${cmpFmtNum(aCost.m2)} 2.º cargado)`:""}</p>
          <div class="cmp-chips">${aMoves}</div>
        </div>
        <div class="box cmp-card">
          <div class="cmp-card-head"><h3>${cmpEsc(bName)}</h3>${bBadge}</div>
          <div class="cmp-chips">${bTypes}</div>
          <p class="mu cmp-meta">Rango 1 PC/Nv.: ${bBest?`${cmpEsc(bBest.cp||"—")} PC · `:"—"}Nv. ${cmpEsc(bLvl!=null?bLvl:"—")}</p>
          <p class="mu cmp-meta">Coste Nv. 15 → Óptimo: ${bCost?`${cmpFmtNum(bCost.dust)} polvos · ${cmpFmtNum(bCost.candy)} car. · ${cmpFmtNum(bCost.xl)} XL`:"—"}${bCost&&bCost.m2?` (+${cmpFmtNum(bCost.m2)} 2.º cargado)`:""}</p>
          <div class="cmp-chips">${bMoves}</div>
        </div>
      </div>
      <div class="box cmp-block">
        <h3>Comparativa por roles (${cmpEsc(lgObj.label)})</h3>
        <div class="cmp-table-wrap"><table class="cmp-table"><thead><tr><th>Rol</th><th>${cmpEsc(aName)}</th><th>${cmpEsc(bName)}</th></tr></thead><tbody>${rolesRows}</tbody></table></div>
      </div>
      <div class="box cmp-block">
        <h3>Resumen objetivo</h3>
        ${tags.length?`<ul class="cmp-tags">${tags.join("")}</ul>`:'<p class="mu">Sin diferencias numéricas destacadas con los datos cargados para este formato.</p>'}
      </div>
    `;
  }

  function cmpInit(){
    const root=document.getElementById("view-comparador");
    if(!root || root.dataset.cmpInit) return;
    root.dataset.cmpInit="1";

    const lgSel=document.getElementById("cmp-league");
    const aInp=document.getElementById("cmp-a");
    const bInp=document.getElementById("cmp-b");
    const btnGo=document.getElementById("cmp-go");
    const btnSwap=document.getElementById("cmp-swap");
    const btnCopy=document.getElementById("cmp-copy");

    try{
      const p=new URLSearchParams(window.location.search);
      if(p.get("league") && lgSel) lgSel.value=p.get("league");
      if(p.get("a") && aInp) aInp.value=p.get("a");
      if(p.get("b") && bInp) bInp.value=p.get("b");
    }catch(_e){}

    if(btnGo) btnGo.addEventListener("click", cmpRender);
    if(lgSel) lgSel.addEventListener("change", cmpRender);
    if(btnSwap) btnSwap.addEventListener("click", ()=>{
      const t=aInp.value; aInp.value=bInp.value; bInp.value=t; cmpRender();
    });
    if(btnCopy) btnCopy.addEventListener("click", ()=>{
      const url=window.location.href;
      if(navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(url).then(()=>{ btnCopy.textContent="Copiado"; setTimeout(()=>btnCopy.textContent="Copiar enlace",1400); }).catch(()=>{});
      }
    });
    [aInp, bInp].forEach(inp=>{
      if(inp) inp.addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); cmpRender(); } });
    });

    cmpRender();
  }

  window.cmpRender=cmpRender;
  window.cmpInit=cmpInit;
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", cmpInit);
  else setTimeout(cmpInit, 0);
})();