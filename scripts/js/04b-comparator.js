/* COMPARADOR A VS B */
(function(){
  const CMP_LEAGUES = [
    {key:"super", label:"Liga Súper (1500 PC)", cap:1500},
    {key:"ultra", label:"Liga Ultra (2500 PC)", cap:2500},
    {key:"master", label:"Liga Master (Sin límite)", cap:0}
  ];
  const CMP_TYPES_ES = {
    normal:"Normal", fire:"Fuego", water:"Agua", electric:"Eléctrico", grass:"Planta",
    ice:"Hielo", fighting:"Lucha", poison:"Veneno", ground:"Tierra", flying:"Volador",
    psychic:"Psíquico", bug:"Bicho", rock:"Roca", ghost:"Fantasma", dragon:"Dragón",
    dark:"Siniestro", steel:"Acero", fairy:"Hada"
  };
  const CMP_TYPE_COL = {
    normal:"#94a3b8", fire:"#ef4444", water:"#1d4ed8", electric:"#eab308", grass:"#22c55e",
    ice:"#06b6d4", fighting:"#c2410c", poison:"#9333ea", ground:"#b45309", flying:"#6366f1",
    psychic:"#ec4899", bug:"#65a30d", rock:"#a16207", ghost:"#5b21b6", dragon:"#4f46e5",
    dark:"#334155", steel:"#64748b", fairy:"#be185d"
  };

  let CMP_LOADING=false;
  const CMP_SEL_MOVES={
    a:{key:"", f:"", c1:"", c2:""},
    b:{key:"", f:"", c1:"", c2:""}
  };

  function cmpEsc(s){
    return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function cmpFmtNum(n){
    const v=Number(n);
    return Number.isFinite(v)?v.toLocaleString("es-PE"):"—";
  }
  function cmpTypeEs(t){
    const k=String(t||"").toLowerCase();
    return CMP_TYPES_ES[k] || String(t||"");
  }
  function cmpTypeCol(t){
    return CMP_TYPE_COL[String(t||"").toLowerCase()] || "#475569";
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
  function cmpMoveInfo(id){
    const map=(typeof MOVES_META==="object" && MOVES_META)?MOVES_META:{};
    const m=map[id];
    if(m && typeof m==="object") return m;
    return {n:String(id||"").replace(/_/g," ").replace(/\b\w/g,c=>c.toUpperCase()), en:id, t:"", p:0, e:0, g:0, u:0};
  }
  function cmpFindMoveIdByName(name, pool){
    const target=String(name||"").trim().toLowerCase();
    if(!target) return "";
    for(const id of pool){
      const m=cmpMoveInfo(id);
      if(String(m.n||"").toLowerCase()===target || String(m.en||"").toLowerCase()===target || String(id).toLowerCase()===target) return id;
    }
    return "";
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
      if(!id||seen.has(name.toLowerCase())) return;
      seen.add(name.toLowerCase());
      opts.push(`<option value="${cmpEsc(name)}">Meta #${opts.length+1}</option>`);
    });
    if(typeof DEX!=="undefined" && Array.isArray(DEX)){
      DEX.slice(0,600).forEach(r=>{
        const name=String(r[1]||r[0]||"");
        if(!name||seen.has(name.toLowerCase())) return;
        seen.add(name.toLowerCase());
        opts.push(`<option value="${cmpEsc(name)}">Solo Pokédex</option>`);
      });
    }
    dl.innerHTML=opts.join("");
  }
  function cmpCalcBest(dexRow, cap){
    if(!dexRow || dexRow[2]==null || dexRow[3]==null || dexRow[4]==null || typeof league!=="function") return null;
    try{
      const stats=[Number(dexRow[2]), Number(dexRow[3]), Number(dexRow[4])];
      const res=league(stats, cap||10000, [15,15,15], 50, 0);
      if(res && res.best) return res.best;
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
  function cmpRoleScore(entry, key){
    if(entry.mon && entry.mon.sc && entry.mon.sc[key]!=null){
      const n=Number(entry.mon.sc[key]);
      return Number.isFinite(n)?n:null;
    }
    return null;
  }
  function cmpGetMoveState(side, entry, lg){
    const poolFast=(entry.dex && Array.isArray(entry.dex[5]) && Array.isArray(entry.dex[5][0]))?entry.dex[5][0]:[];
    const poolCh=(entry.dex && Array.isArray(entry.dex[5]) && Array.isArray(entry.dex[5][1]))?entry.dex[5][1]:[];
    const eliteSet=new Set((entry.dex && Array.isArray(entry.dex[5]) && Array.isArray(entry.dex[5][2]))?entry.dex[5][2]:[]);

    let recF="", recC1="", recC2="";
    if(entry.mon){
      if(entry.mon.f && entry.mon.f.n){
        recF=cmpFindMoveIdByName(entry.mon.f.n, poolFast);
        if(entry.mon.f.x && recF) eliteSet.add(recF);
      }
      if(Array.isArray(entry.mon.m)){
        if(entry.mon.m[0] && entry.mon.m[0].n){
          recC1=cmpFindMoveIdByName(entry.mon.m[0].n, poolCh);
          if(entry.mon.m[0].x && recC1) eliteSet.add(recC1);
        }
        if(entry.mon.m[1] && entry.mon.m[1].n){
          recC2=cmpFindMoveIdByName(entry.mon.m[1].n, poolCh);
          if(entry.mon.m[1].x && recC2) eliteSet.add(recC2);
        }
      }
    }
    if(!recF && poolFast.length) recF=poolFast[0];
    if(!recC1 && poolCh.length) recC1=poolCh[0];
    if(!recC2 && poolCh.length>1) recC2=poolCh[1];

    const key=`${lg}:${entry.id}`;
    const st=CMP_SEL_MOVES[side];
    if(st.key!==key){
      st.key=key; st.f=recF; st.c1=recC1; st.c2=recC2;
    }
    const isCustom=Boolean(entry.mon && (
      (recF && st.f!==recF) ||
      (recC1 && st.c1!==recC1) ||
      (recC2 && st.c2!==recC2)
    ));
    return {poolFast, poolCh, eliteSet, f:st.f, c1:st.c1, c2:st.c2, isCustom};
  }
  function cmpMoveOptLabel(id, isFast, eliteSet){
    const m=cmpMoveInfo(id);
    const meta=isFast?`${m.u||"?"}t`:`${m.e||"?"}e`;
    const tag=eliteSet.has(id)?" · Élite ★":"";
    return `${m.n||id} (${meta})${tag}`;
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

  function cmpEnsureData(lg){
    const tasks=[];
    if(typeof ensureDex==="function" && (typeof DEX_STATE==="undefined" || DEX_STATE!=="ready")){
      tasks.push(ensureDex().catch(()=>[]));
    }
    if(typeof ensureLeague==="function" && (typeof LEAGUE_STATE==="undefined" || LEAGUE_STATE[lg]!=="ready")){
      tasks.push(ensureLeague(lg).catch(()=>[]));
    }
    const hasMoves=(typeof MOVES_META==="object" && MOVES_META && Object.keys(MOVES_META).length>0);
    if(!hasMoves && typeof fetchJson==="function"){
      tasks.push(
        fetchJson("data/moves_meta.json")
          .then(d=>{ if(d && typeof d==="object" && !Array.isArray(d)) MOVES_META=d; })
          .catch(()=>null)
      );
    }
    if(!tasks.length) return Promise.resolve();
    CMP_LOADING=true;
    return Promise.all(tasks).finally(()=>{ CMP_LOADING=false; });
  }

  function cmpRenderCard(side, name, entry, best, lvl, prod, cost, mv){
    const typesArr=cmpTypes(entry);
    const col=typesArr.length?cmpTypeCol(typesArr[0]):"#475569";
    const init=String(name||"?").slice(0,2);
    const typesHtml=typesArr.map(t=>`<span class="cmp-chip cmp-type" style="background:${cmpTypeCol(t)}">${cmpEsc(cmpTypeEs(t))}</span>`).join("") || '<span class="mu">—</span>';
    const badge=entry.inMeta?`<span class="cmp-badge">Ranking #${cmpEsc(entry.rank!=null?entry.rank:"—")}</span>`:'<span class="cmp-badge cmp-badge-mu">Solo Pokédex</span>';
    const ivText=(best && best.a!=null && best.d!=null && best.h!=null)?` · <span class="cmp-chip">IV ${best.a}/${best.d}/${best.h}</span>`:"";
    const spText=prod>0?cmpFmtNum(Math.round(prod/1000)):"—";

    let movesHtml='<p class="mu cmp-meta">Sin lista de movimientos disponible.</p>';
    if(mv.poolFast.length || mv.poolCh.length){
      const fOpts=mv.poolFast.map(id=>`<option value="${cmpEsc(id)}" ${id===mv.f?"selected":""}>${cmpEsc(cmpMoveOptLabel(id,true,mv.eliteSet))}</option>`).join("");
      const c1Opts=mv.poolCh.map(id=>`<option value="${cmpEsc(id)}" ${id===mv.c1?"selected":""}>${cmpEsc(cmpMoveOptLabel(id,false,mv.eliteSet))}</option>`).join("");
      const c2Opts=`<option value="" ${!mv.c2?"selected":""}>— Ninguno —</option>`+mv.poolCh.map(id=>`<option value="${cmpEsc(id)}" ${id===mv.c2?"selected":""}>${cmpEsc(cmpMoveOptLabel(id,false,mv.eliteSet))}</option>`).join("");
      const chips=[];
      [ [mv.f,true], [mv.c1,false], [mv.c2,false] ].forEach(([id,isF])=>{
        if(!id) return;
        const isLegacy=mv.eliteSet.has(id);
        chips.push(`<span class="cmp-chip ${isLegacy?"cmp-legacy":""}">${cmpEsc(cmpMoveOptLabel(id,isF,mv.eliteSet))}</span>`);
      });
      movesHtml=`
        <div class="cmp-moves-sel">
          <div class="cmp-mv-row"><label for="cmp-${side}-f">Rápido</label><select id="cmp-${side}-f" data-cmp-side="${side}" data-cmp-slot="f">${fOpts}</select></div>
          <div class="cmp-mv-row"><label for="cmp-${side}-c1">Cargado 1</label><select id="cmp-${side}-c1" data-cmp-side="${side}" data-cmp-slot="c1">${c1Opts}</select></div>
          <div class="cmp-mv-row"><label for="cmp-${side}-c2">Cargado 2</label><select id="cmp-${side}-c2" data-cmp-side="${side}" data-cmp-slot="c2">${c2Opts}</select></div>
        </div>
        <div class="cmp-chips">${chips.join("")}</div>
      `;
    }

    return `
      <div class="box cmp-card">
        <div class="cmp-card-head">
          <div class="cmp-mon-id">
            <div class="cmp-avatar" style="background:${col}" aria-hidden="true">${cmpEsc(init)}</div>
            <div><h2 style="margin:0;font-size:19px;line-height:1.15;letter-spacing:normal">${cmpEsc(name)}</h2></div>
          </div>
          ${badge}
        </div>
        <div class="cmp-chips">${typesHtml}</div>
        <p class="mu cmp-meta">Rango 1 PC/Nv.: ${best?`<strong>${cmpEsc(best.cp||"—")} PC</strong> · `:"—"}Nv. ${cmpEsc(lvl!=null?lvl:"—")}${ivText}</p>
        <p class="mu cmp-meta">Coste Nv. 15 → Óptimo: ${cost?`${cmpFmtNum(cost.dust)} polvos · ${cmpFmtNum(cost.candy)} car. · ${cmpFmtNum(cost.xl)} XL`:"—"}</p>
        <p class="mu cmp-meta">Desbloquear 2.º ataque: ${cost&&cost.m2?`${cmpFmtNum(cost.m2)} polvos`:"—"}</p>
        ${movesHtml}
        <div class="cmp-sp"><span>Stat Product (aprox.)</span><strong>${spText}</strong></div>
      </div>
    `;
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
    const movesReady=(typeof MOVES_META==="object" && MOVES_META && Object.keys(MOVES_META).length>0);
    if((!listReady || !dexReady || !movesReady) && !CMP_LOADING){
      out.innerHTML='<p class="mu">Cargando datos del formato, Pokédex y movimientos…</p>';
      cmpEnsureData(lg).then(()=>cmpRender());
      return;
    }

    cmpBuildDatalist(lg);

    const aQ=aInp.value.trim();
    const bQ=bInp.value.trim();
    if(!aQ || !bQ){
      out.innerHTML='<p class="mu">Elige dos Pokémon arriba (por nombre o ID) para comparar stats, costes, roles y veredicto objetivo.</p>';
      return;
    }

    const dexMap=cmpGetDexMap();
    const a=cmpFindMon(aQ, lg);
    const b=cmpFindMon(bQ, lg);
    if(!a || !b){
      out.innerHTML=`<p class="mu">No se encontró ${!a?`«${cmpEsc(aQ)}»`:""}${!a&&!b?" ni ":""}${!b?`«${cmpEsc(bQ)}»`:""}. Prueba con un nombre o ID (ej. <code>Clodsire</code>, <code>Quagsire</code>).</p>`;
      return;
    }

    a.dex=a.dex || dexMap[a.id.toLowerCase()] || null;
    b.dex=b.dex || dexMap[b.id.toLowerCase()] || null;
    const aName=(a.mon && a.mon.n) || cmpDexName(a.id, a.dex);
    const bName=(b.mon && b.mon.n) || cmpDexName(b.id, b.dex);
    aInp.value=aName;
    bInp.value=bName;

    cmpUpdateUrl(a.id, b.id, lg);

    const aBest=cmpCalcBest(a.dex, lgObj.cap);
    const bBest=cmpCalcBest(b.dex, lgObj.cap);
    const aLvl=(a.mon && a.mon.l!=null)?a.mon.l:(aBest?(aBest.l||aBest.lvl):null);
    const bLvl=(b.mon && b.mon.l!=null)?b.mon.l:(bBest?(bBest.l||bBest.lvl):null);
    const aProd=aBest?Number(aBest.p||aBest.sp||aBest.statProd||0):0;
    const bProd=bBest?Number(bBest.p||bBest.sp||bBest.statProd||0):0;

    const aCost=cmpCostFor(aLvl, a.id.endsWith("_shadow"), a.mon&&a.mon.c);
    const bCost=cmpCostFor(bLvl, b.id.endsWith("_shadow"), b.mon&&b.mon.c);

    const aMv=cmpGetMoveState("a", a, lg);
    const bMv=cmpGetMoveState("b", b, lg);
    const anyCustom=aMv.isCustom || bMv.isCustom;
    const customNote=anyCustom
      ?'<p class="cmp-custom-note" role="status">Has personalizado los ataques. Los puntajes por rol y los enfrentamientos directos de PvPoke mostrados siguen correspondiendo al <strong>conjunto recomendado</strong> de este formato; no se han recalculado con tus ataques personalizados.</p>'
      :"";

    const rolesArr=(typeof ROLES!=="undefined" && Array.isArray(ROLES))?ROLES:[
      {key:"general",label:"General"},{key:"inicios",label:"Inicios"},
      {key:"cerradores",label:"Cerradores"},{key:"cambios",label:"Cambios"},
      {key:"cargadores",label:"Cargadores"},{key:"atacantes",label:"Atacantes"},
      {key:"consistencia",label:"Consistencia"}
    ];
    let rolesRows="";
    const tags=[];
    let bestRoleDiff={label:null,diff:0,winner:null};
    let h2hWinner=null;

    rolesArr.forEach(r=>{
      const sa=cmpRoleScore(a, r.key);
      const sb=cmpRoleScore(b, r.key);
      const aWin=sa!=null&&sb!=null&&sa>sb;
      const bWin=sa!=null&&sb!=null&&sb>sa;
      const diffTxt=(sa!=null&&sb!=null)?`+${Math.abs(sa-sb).toFixed(1)}`:"—";
      if(sa!=null&&sb!=null){
        const d=Math.abs(sa-sb);
        if(d>bestRoleDiff.diff) bestRoleDiff={label:r.label, diff:d, winner:sa>sb?aName:bName};
      }
      const wa=sa!=null?Math.max(5,Math.min(100,sa)):0;
      const wb=sb!=null?Math.max(5,Math.min(100,sb)):0;
      rolesRows+=`
        <div class="cmp-role-row">
          <div>${cmpEsc(r.label)}</div>
          <div class="cmp-bar-side a">
            <div class="cmp-bar-track a"><div class="cmp-bar-fill ${aWin?"win":""}" style="width:${wa}%"></div></div>
            <span class="cmp-score ${aWin?"win":""}">${sa!=null?sa.toFixed(1):"—"}</span>
          </div>
          <div class="cmp-diff">${diffTxt}</div>
          <div class="cmp-bar-side b">
            <span class="cmp-score ${bWin?"win":""}">${sb!=null?sb.toFixed(1):"—"}</span>
            <div class="cmp-bar-track"><div class="cmp-bar-fill ${bWin?"win":""}" style="width:${wb}%"></div></div>
          </div>
        </div>
      `;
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
      tags.push(`<li><strong>Más barato subir (desde Nv. 15, sin 2.º ataque):</strong> ${cmpEsc(hi)} (−${cmpFmtNum(diffD)} polvos${diffXL?` / ${cmpFmtNum(diffXL)} XL`:""})</li>`);
    }
    if(bestRoleDiff.winner && bestRoleDiff.diff>=1){
      tags.push(`<li><strong>Mayor ventaja en rol:</strong> ${cmpEsc(bestRoleDiff.winner)} en ${cmpEsc(bestRoleDiff.label)} (+${bestRoleDiff.diff.toFixed(1)} pts)</li>`);
    }
    if(a.inMeta && b.inMeta && a.mon.mu && a.mon.mu[b.id]!=null){
      const rating=Number(a.mon.mu[b.id]);
      h2hWinner=rating>500?aName:(rating<500?bName:"Empate");
      tags.push(`<li><strong>1v1 directo (PvPoke):</strong> ${cmpEsc(h2hWinner)} (rating ${rating} para ${cmpEsc(aName)})${anyCustom?" — <em>set recomendado</em>":""}</li>`);
    }else if(a.inMeta && b.inMeta && b.mon.mu && b.mon.mu[a.id]!=null){
      const rating=Number(b.mon.mu[a.id]);
      h2hWinner=rating>500?bName:(rating<500?aName:"Empate");
      tags.push(`<li><strong>1v1 directo (PvPoke):</strong> ${cmpEsc(h2hWinner)} (rating ${rating} para ${cmpEsc(bName)})${anyCustom?" — <em>set recomendado</em>":""}</li>`);
    }

    const verdictParts=[];
    if(aProd>0 && bProd>0 && aProd!==bProd) verdictParts.push(`${aProd>bProd?aName:bName} aporta más aguante`);
    if(aCost && bCost && aCost.dust!==bCost.dust) verdictParts.push(`${aCost.dust<bCost.dust?aName:bName} requiere menos polvos desde Nv. 15`);
    if(h2hWinner && h2hWinner!=="Empate") verdictParts.push(`${h2hWinner} gana el 1v1 directo según PvPoke`);
    const verdictHtml=verdictParts.length?`<div class="cmp-verdict"><strong>Síntesis por datos:</strong> ${cmpEsc(verdictParts.join(", "))}.</div>`:"";

    out.innerHTML=`
      <div class="cmp-grid">
        ${cmpRenderCard("a", aName, a, aBest, aLvl, aProd, aCost, aMv)}
        ${cmpRenderCard("b", bName, b, bBest, bLvl, bProd, bCost, bMv)}
      </div>
      ${customNote}
      <div class="box cmp-block">
        <h2 style="margin:0 0 12px;font-size:16px;letter-spacing:normal">Comparativa por roles (${cmpEsc(lgObj.label)})</h2>
        <div class="cmp-roles-head">
          <div>Rol</div>
          <div class="cmp-rh-a">${cmpEsc(aName)}</div>
          <div class="cmp-rh-d">Dif.</div>
          <div>${cmpEsc(bName)}</div>
        </div>
        ${rolesRows}
      </div>
      <div class="box cmp-block">
        <h2 style="margin:0 0 12px;font-size:16px;letter-spacing:normal">Resumen objetivo</h2>
        ${tags.length?`<ul class="cmp-tags">${tags.join("")}</ul>`:'<p class="mu">Sin diferencias numéricas destacadas con los datos cargados para este formato.</p>'}
        ${verdictHtml}
      </div>
    `;

    out.querySelectorAll("select[data-cmp-side]").forEach(sel=>{
      sel.addEventListener("change", ()=>{
        const side=sel.dataset.cmpSide;
        const slot=sel.dataset.cmpSlot;
        CMP_SEL_MOVES[side][slot]=sel.value;
        cmpRender();
      });
    });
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
      const t=aInp.value; aInp.value=bInp.value; bInp.value=t;
      const tm={...CMP_SEL_MOVES.a};
      CMP_SEL_MOVES.a={...CMP_SEL_MOVES.b};
      CMP_SEL_MOVES.b=tm;
      cmpRender();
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