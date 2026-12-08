/* CALCULADORA DE TIPOS CONECTADA A RANKINGS */
let TYPES_LEAGUE="super";
let TYPES_MODE="def";
let TYPES_COMPARE_OPEN=false;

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
    const generalRanked=getRankedList(lg,"general");
    const matches=generalRanked
      .filter(({p})=>isAtk?combo.some(ct=>mx(ct,p.t)<1):(p.t.length===combo.length&&combo.every(ct=>p.t.includes(ct))))
      .slice(0,5);
    if(matches.length){
      topBodyNode=typeDomEl("div",{className:"type-top-list"},matches.map(({p,rk})=>{
        const gen=p.sc&&p.sc.general!=null?String(p.sc.general):"–";
        const ini=p.sc&&p.sc.inicios!=null?String(p.sc.inicios):"–";
        const cer=p.sc&&p.sc.cerradores!=null?String(p.sc.cerradores):"–";
        const href=resolveSiteHref(`#ranking-${encodeURIComponent(lg)}?q=${encodeURIComponent(p.n)}&species=${encodeURIComponent(p.i)}`);
        const beyondBadge=rk>RANKING_PAGE_SIZE?typeDomEl("span",{className:"tag",text:`Fuera del Top ${RANKING_PAGE_SIZE}`}):null;
        return typeDomEl("div",{className:"type-top-item"},
          typeDomEl("div",{className:"type-top-info"},
            typeDomEl("div",{className:"pills"},
              typeDomEl("span",{className:"tm-rk",text:`#${rk}`}),
              typeDomEl("strong",{text:p.n}),
              beyondBadge,
              p.t.map(buildTypePillNode)
            ),
            typeDomEl("p",{className:"mu",style:{marginTop:"4px"}},
              "General: ",typeDomEl("strong",{text:gen}),
              " · Inicio: ",typeDomEl("strong",{text:ini}),
              " · Cerrador: ",typeDomEl("strong",{text:cer})
            )
          ),
          typeDomEl("a",{href,className:"btn-sm",style:{textDecoration:"none"},text:"Ver en Ranking →"})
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
        typeDomEl("h3",{style:{margin:"0"},text:isAtk?`Mejores Pokémon que resisten ${tn(combo)}`:"Mejores Pokémon con esta combinación en PvP"}),
        typeDomEl("p",{className:"mu",style:{marginTop:"2px"},text:isAtk?`Top 5 del meta que resisten ataques de ${tn(combo)} para cubrir tu equipo.`:combo.length===1?`Top 5 del meta monotipo para ${tn(combo)} (solo Pokémon de un tipo).`:`Top 5 del meta para ${tn(combo)}.`})
      ),
      typeDomEl("div",{className:"cal-filters",style:{margin:"0"},role:"group","aria-label":"Liga para mejores Pokémon por tipo"},leagueBtns)
    ),
    topBodyNode
  );
  nodes.push(pvpBox);

  resEl.replaceChildren(...nodes);
}
