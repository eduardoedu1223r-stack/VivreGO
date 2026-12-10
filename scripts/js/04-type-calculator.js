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
