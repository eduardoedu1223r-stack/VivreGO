/* CALCULADORA DE TIPOS CONECTADA A RANKINGS */
let TYPES_LEAGUE="super";
let TYPES_MODE="def";
function initTypeSelectors(){
  $("ty1").innerHTML=TY.map(t=>`<option value="${t}">${esc(TN[t]||t)}</option>`).join("");
  $("ty1").value="water";
  syncType2Options();
  $("ty2").value="ground";
}
function syncType2Options(){
  const t1=$("ty1").value,prev=$("ty2").value;
  const opts=['<option value="">Ninguno (Monotipo)</option>']
    .concat(TY.filter(t=>t!==t1).map(t=>`<option value="${t}">${esc(TN[t]||t)}</option>`));
  $("ty2").innerHTML=opts.join("");
  if(prev&&prev!==t1)$("ty2").value=prev;
  else $("ty2").value="";
}
function renderTypes(){
  const t1=$("ty1").value,t2=$("ty2").value;
  const isAtk=TYPES_MODE==="atk";
  if($("ty2"))$("ty2").disabled=isAtk;
  const combo=isAtk?[t1]:(t2&&t2!==t1?[t1,t2]:[t1]);
  const groups=isAtk?[
    {key:"wk",title:"Golpea súper efectivo a",badge:"×1,6",cls:"tg-wk",tagCls:"red",types:[]},
    {key:"neu",title:"Daño neutro contra",badge:"×1",cls:"tg-neu",tagCls:"",types:[]},
    {key:"res",title:"Resistido por",badge:"×0,63",cls:"tg-res",tagCls:"ok",types:[]},
    {key:"dblRes",title:"Doble resistencia",badge:"×0,39",cls:"tg-dbl-res",tagCls:"ok",types:[]}
  ]:[
    {key:"dblWk",title:"Debilidad doble",badge:DOUBLE_WEAK_LABEL,cls:"tg-dbl-wk",tagCls:"red",types:[]},
    {key:"wk",title:"Debilidad",badge:"×1,6",cls:"tg-wk",tagCls:"red",types:[]},
    {key:"neu",title:"Daño neutro",badge:"×1",cls:"tg-neu",tagCls:"",types:[]},
    {key:"res",title:"Resistencia",badge:"×0,63",cls:"tg-res",tagCls:"ok",types:[]},
    {key:"dblRes",title:"Resistencia doble",badge:"×0,39",cls:"tg-dbl-res",tagCls:"ok",types:[]}
  ];
  if(isAtk){
    TY.forEach(defType=>{
      const m=mx(t1,[defType]);
      if(m>1)groups[0].types.push(defType);
      else if(m<0.5)groups[3].types.push(defType);
      else if(m<1)groups[2].types.push(defType);
      else groups[1].types.push(defType);
    });
  }else{
    TY.forEach(atk=>{
      const m=mx(atk,combo);
      if(isDoubleWeak(m))groups[0].types.push(atk);
      else if(m>1)groups[1].types.push(atk);
      else if(m<0.5)groups[4].types.push(atk);
      else if(m<1)groups[3].types.push(atk);
      else groups[2].types.push(atk);
    });
  }

  const defCards=groups.map(g=>{
    const pills=g.types.length
      ?`<div class="pills">${g.types.map(tpill).join("")}</div>`
      :'<p class="mu" style="margin:0">Ningún tipo</p>';
    return `<div class="type-group ${esc(g.cls)}"><div class="type-group-head"><h3>${esc(g.title)} (${g.types.length})</h3><span class="tag ${esc(g.tagCls)}">${esc(g.badge)}</span></div>${pills}</div>`;
  }).join("");

  const lg=TYPES_LEAGUE;
  const quickLeagues=[
    {k:"super",label:"Super"},
    {k:"ultra",label:"Ultra"},
    {k:"master",label:"Master"}
  ];
  if(lg&&!quickLeagues.some(item=>item.k===lg)&&LEAGUES[lg]){
    quickLeagues.push({k:lg,label:LEAGUES[lg].short||LEAGUES[lg].label||lg});
  }
  const leagueBtns=quickLeagues.map(item=>`<button type="button" class="flt-btn" data-type-lg="${esc(item.k)}" aria-pressed="${lg===item.k?"true":"false"}">${esc(item.label)}</button>`).join("");

  let topBody="";
  if(LEAGUE_STATE[lg]==="loading"){
    topBody='<p class="mu">Cargando ranking de la liga...</p>';
  }else if(LEAGUE_STATE[lg]==="error"){
    topBody=`<div class="err-box"><p>No se pudieron cargar los datos de esta liga (<code>data/liga_${esc(lg)}.json</code>).</p><button type="button" class="btn-sm" data-retry-league="${esc(lg)}">Reintentar</button></div>`;
  }else{
    const generalRanked=getRankedList(lg,"general");
    const matches=generalRanked
      .filter(({p})=>isAtk?mx(t1,p.t)<1:(p.t.length===combo.length&&combo.every(ct=>p.t.includes(ct))))
      .slice(0,5);
    if(matches.length){
      topBody=`<div class="type-top-list">${matches.map(({p,rk})=>{
        const gen=p.sc&&p.sc.general!=null?esc(String(p.sc.general)):"–";
        const ini=p.sc&&p.sc.inicios!=null?esc(String(p.sc.inicios)):"–";
        const cer=p.sc&&p.sc.cerradores!=null?esc(String(p.sc.cerradores)):"–";
        const href=resolveSiteHref(`#ranking-${encodeURIComponent(lg)}?q=${encodeURIComponent(p.n)}&species=${encodeURIComponent(p.i)}`);
        const beyondBadge=rk>RANKING_PAGE_SIZE?` <span class="tag">Fuera del Top ${esc(String(RANKING_PAGE_SIZE))}</span>`:"";
        return `<div class="type-top-item"><div class="type-top-info"><div class="pills"><span class="tm-rk">#${rk}</span><strong>${esc(p.n)}</strong>${beyondBadge}${p.t.map(tpill).join("")}</div><p class="mu" style="margin-top:4px">General: <strong>${gen}</strong> · Inicio: <strong>${ini}</strong> · Cerrador: <strong>${cer}</strong></p></div><a href="${esc(href)}" class="btn-sm" style="text-decoration:none">Ver en Ranking →</a></div>`;
      }).join("")}</div>`;
    }else{
      const lgLabel=(LEAGUES[lg]&&LEAGUES[lg].label)||lg;
      topBody=isAtk
        ?`<p class="mu">No hay Pokémon en los datos cargados de ${esc(lgLabel)} que resistan ataques de tipo <strong>${esc(TN[t1]||t1)}</strong>.</p>`
        :`<p class="mu">No hay Pokémon en los datos cargados de ${esc(lgLabel)} con la combinación exacta <strong>${esc(tn(combo))}</strong>.</p>`;
    }
  }

  const hasSavedTeam=TEAM_SEL.some(v=>v!=null);
  const modeActions=`<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">${hasSavedTeam?'<a href="#equipo" class="btn-sm" style="text-decoration:none">← Volver al equipo</a>':""}<button type="button" class="btn-sm" data-toggle-types-mode="1">${isAtk?"Cambiar a modo defensor":"Ver como atacante / amenaza"}</button></div>`;
  const headerTitle=isAtk
    ?`<strong>Modo atacante / amenaza:</strong> ${esc(TN[t1]||t1)} <span class="tag red" style="margin-left:6px">Amenaza</span>`
    :`<strong>Combinación seleccionada (defensor):</strong> ${esc(tn(combo))}`;
  const headerPills=`<div class="box" style="margin:0 0 12px;padding:12px 16px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 14px"><div>${headerTitle}</div><div class="pills" style="margin:0">${combo.map(tpill).join("")}${modeActions}</div></div>`;
  const pvpHeadTitle=isAtk?`Mejores Pokémon que resisten ${esc(TN[t1]||t1)}`:`Mejores Pokémon con esta combinación en PvP`;
  const pvpHeadSub=isAtk?`Top 5 del meta que resisten ataques de tipo <strong>${esc(TN[t1]||t1)}</strong> para cubrir tu equipo.`:`Top 5 del meta para <strong>${esc(tn(combo))}</strong>.`;
  const pvpBox=`<div class="box" style="margin-top:16px"><div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px"><div><h3 style="margin:0">${pvpHeadTitle}</h3><p class="mu" style="margin-top:2px">${pvpHeadSub}</p></div><div class="cal-filters" style="margin:0" role="group" aria-label="Liga para mejores Pokémon por tipo">${leagueBtns}</div></div>${topBody}</div>`;

  $("types-res").innerHTML=`${headerPills}<div class="type-grid">${defCards}</div>${pvpBox}`;
}
