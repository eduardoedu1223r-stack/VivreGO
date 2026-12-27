/* CALCULADORA DE TIPOS CONECTADA A RANKINGS */
let TYPES_LEAGUE="super";
let TYPES_MODE="def";
let TYPES_GO_MODE=true;
let TYPES_SELECTED_SPECIES=null;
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

function typeIconSvg(t){
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  svg.setAttribute("width","14");
  svg.setAttribute("height","14");
  svg.setAttribute("viewBox","0 0 14 14");
  svg.setAttribute("aria-hidden","true");
  const c=document.createElementNS(ns,"circle");
  c.setAttribute("cx","7");
  c.setAttribute("cy","7");
  c.setAttribute("r","6");
  c.setAttribute("fill",TC[t]||"#888");
  svg.appendChild(c);
  return svg;
}

function buildTypePillNode(t){
  if(typeof document!=="undefined"&&typeof document.createElementNS==="function"){
    return typeDomEl("span",{className:"pill"},typeIconSvg(t),TN[t]||t);
  }
  const dot=typeDomEl("i",{style:{background:TC[t]||"#888"}});
  return typeDomEl("span",{className:"pill"},dot,TN[t]||t);
}

function calcPairMultiplier(atk,defTypes,goMode=true){
  const eff=goMode?1.6:2.0;
  const res=goMode?0.625:0.5;
  const imm=goMode?0.390625:0.0;
  let mult=1;
  let hasMainImmunity=false;
  defTypes.forEach(d=>{
    if(CH[atk][0].includes(d))mult*=eff;
    else if(CH[atk][1].includes(d))mult*=res;
    else if(CH[atk][2].includes(d)){mult*=imm;hasMainImmunity=true;}
  });
  return{mult,hasMainImmunity};
}

function evaluateBentoTypeProfile(mode,t1,t2,goMode=true){
  const isAtk=mode==="atk";
  const combo=normalizeTypePair(t1,t2);
  if(isAtk){
    const atkType=combo[0];
    const groups=[
      {key:"sup",title:"Súper Efectivo",multText:goMode?"×1,60":"×2",tagCls:"red",types:[]},
      {key:"neu",title:"Daño Normal",multText:goMode?"×1,00":"×1",tagCls:"",types:[]},
      {key:"res",title:"Poco Efectivo",multText:goMode?"×0,625":"×0,5",tagCls:"ok",types:[]},
      {key:"imm",title:goMode?"Doble resistencia (inmunidad clásica)":"Inmunidad (Sin efecto)",multText:goMode?"×0,39":"×0",tagCls:"ok",types:[]}
    ];
    const byKey=Object.fromEntries(groups.map(g=>[g.key,g]));
    TY.forEach(def=>{
      const{mult,hasMainImmunity}=calcPairMultiplier(atkType,[def],goMode);
      if(hasMainImmunity)byKey.imm.types.push(def);
      else if(mult>1.05)byKey.sup.types.push(def);
      else if(mult<0.95)byKey.res.types.push(def);
      else byKey.neu.types.push(def);
    });
    return{mode:"atk",goMode,combo:[atkType],groups};
  }
  const groups=[
    {key:"dblWk",title:"Doble Debilidad",multText:goMode?"×2,56":"×4",tagCls:"red",types:[]},
    {key:"wk",title:"Debilidad",multText:goMode?"×1,60":"×2",tagCls:"red",types:[]},
    {key:"neu",title:"Daño Normal",multText:goMode?"×1,00":"×1",tagCls:"",types:[]},
    {key:"res",title:"Resistencia",multText:goMode?"×0,625":"×0,5",tagCls:"ok",types:[]},
    {key:"dblRes",title:"Doble Resistencia",multText:goMode?"×0,39":"×0,25",tagCls:"ok",types:[]},
    {key:"imm",title:goMode?"Doble resistencia (inmunidad clásica)":"Inmunidad",multText:goMode?"×0,39":"×0",tagCls:"ok",types:[]}
  ];
  const byKey=Object.fromEntries(groups.map(g=>[g.key,g]));
  TY.forEach(atk=>{
    const{mult,hasMainImmunity}=calcPairMultiplier(atk,combo,goMode);
    if(hasMainImmunity&&(!goMode||mult<0.55)){
      byKey.imm.types.push(atk);
    }else if(mult>=2.55){
      byKey.dblWk.types.push(atk);
    }else if(mult>1.05){
      byKey.wk.types.push(atk);
    }else if(mult>=0.95){
      byKey.neu.types.push(atk);
    }else if(mult>=0.5){
      byKey.res.types.push(atk);
    }else{
      byKey.dblRes.types.push(atk);
    }
  });
  return{mode:"def",goMode,combo,groups};
}

function getRecommendedCountersForTypes(combo,lg="super"){
  const list=Array.isArray(DATA[lg])&&DATA[lg].length?DATA[lg]:(Array.isArray(DATA.super)?DATA.super:[]);
  const seenBase=new Set();
  const hits=[];
  list.forEach((p,idx)=>{
    if(!p||!p.i||!Array.isArray(p.t))return;
    const baseId=String(p.i).replace(/(?:_shadow|-shadow)$/,"");
    if(seenBase.has(baseId))return;
    const moves=[p.f,...(Array.isArray(p.m)?p.m:[])].filter(Boolean);
    const bestAtk=moves.reduce((best,m)=>Math.max(best,mx(m.t,combo)),1);
    const resistsDef=combo.some(ct=>mx(ct,p.t)<1);
    if(bestAtk<=1.05&&!resistsDef)return;
    seenBase.add(baseId);
    const score=(bestAtk>=2.5?5:bestAtk>1.05?3:0)+(resistsDef?1.5:0)-(idx*0.01);
    hits.push({p,rk:idx+1,lg,baseId,bestAtk,score});
  });
  return hits.sort((a,b)=>b.score-a.score).slice(0,5);
}

function buildTacticalTip(combo,goMode){
  const bentoDef=evaluateBentoTypeProfile("def",combo[0],combo[1]||"",goMode);
  const dblWk=bentoDef.groups.find(g=>g.key==="dblWk")?.types||[];
  const wk=bentoDef.groups.find(g=>g.key==="wk")?.types||[];
  const imm=bentoDef.groups.find(g=>g.key==="imm")?.types||[];
  if(dblWk.length){
    return `Cuidado con ${dblWk.map(t=>TN[t]||t).join(", ")}: ${tn(combo)} recibe daño doble (${goMode?"×2,56":"×4"}). Acompáñalo con un compañero que resista ese tipo y guarde escudos para sus cargados.`;
  }
  if(imm.length&&goMode){
    return `En Pokémon GO, ${tn(combo)} convierte las inmunidades a ${imm.map(t=>TN[t]||t).join(", ")} en resistencia doble (×0,39), ideal para absorber energía sin gastar escudo.`;
  }
  if(wk.length){
    return `${tn(combo)} solo tiene debilidades simples frente a ${wk.map(t=>TN[t]||t).join(", ")}. Un cambio seguro que castigue esos tipos equilibrará el trío.`;
  }
  return `${tn(combo)} presenta un perfil defensivo muy sólido sin debilidades explotables fácilmente.`;
}

function renderBentoMatrix(goMode){
  const wrap=$("tp-matrix-wrap");
  if(!wrap)return;
  const eff=goMode?1.6:2.0,res=goMode?0.625:0.5,imm=goMode?0.390625:0;
  const fmtCell=v=>{
    if(v>=1.5)return[goMode?"1,6":"2","tp-mx-wk"];
    if(v===0)return["0","tp-mx-imm"];
    if(v<0.45)return[goMode?"0,39":"0","tp-mx-imm"];
    if(v<0.9)return[goMode?"0,63":"0,5","tp-mx-res"];
    return["1",""];
  };
  const headRow=typeDomEl("tr",{},
    typeDomEl("th",{text:"Atq \\ Def"}),
    TY.map((def,cIdx)=>typeDomEl("th",{title:TN[def]||def,dataset:{mxCol:cIdx}},typeIconSvg(def)))
  );
  const bodyRows=TY.map((atk,rIdx)=>typeDomEl("tr",{dataset:{mxRow:rIdx}},
    typeDomEl("th",{title:TN[atk]||atk,dataset:{mxRowHead:rIdx}},typeIconSvg(atk)," ",(TN[atk]||atk).slice(0,4)),
    TY.map((def,cIdx)=>{
      const{mult,hasMainImmunity}=calcPairMultiplier(atk,[def],goMode);
      const val=hasMainImmunity?imm:(mult>1?eff:(mult<1?res:1));
      const[txt,cls]=fmtCell(val);
      return typeDomEl("td",{className:cls,dataset:{mxRow:rIdx,mxCol:cIdx},title:`${TN[atk]||atk} → ${TN[def]||def}: ×${txt}`,text:txt});
    })
  ));
  const tbl=typeDomEl("table",{className:"tp-mx"},
    typeDomEl("thead",{},headRow),
    typeDomEl("tbody",{},bodyRows)
  );
  const clearHl=()=>tbl.querySelectorAll(".tp-mx-hl").forEach(el=>el.classList.remove("tp-mx-hl"));
  const applyHl=(r,c)=>{
    clearHl();
    if(r!=null)tbl.querySelectorAll(`[data-mx-row="${r}"]`).forEach(el=>el.classList.add("tp-mx-hl"));
    if(c!=null)tbl.querySelectorAll(`[data-mx-col="${c}"]`).forEach(el=>el.classList.add("tp-mx-hl"));
  };
  tbl.onmouseover=e=>{
    const cell=e.target.closest("[data-mx-col],[data-mx-row]");
    if(!cell)return;
    applyHl(cell.dataset.mxRow??null,cell.dataset.mxCol??null);
  };
  tbl.onmouseleave=clearHl;
  tbl.onclick=e=>{
    const cell=e.target.closest("[data-mx-col],[data-mx-row]");
    if(!cell)return;
    applyHl(cell.dataset.mxRow??null,cell.dataset.mxCol??null);
  };

  wrap.replaceChildren(
    typeDomEl("div",{style:{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:"8px"}},
      typeDomEl("h3",{style:{margin:"0"},text:`Tabla Interactiva de Relación de Tipos (18×18 · ${goMode?"Pokémon GO":"Saga principal"})`}),
      typeDomEl("span",{className:"mu",style:{margin:"0"},text:"Pasa el cursor o toca una celda para resaltar fila y columna"})
    ),
    typeDomEl("div",{className:"tp-matrix-scroll",tabIndex:0,tabindex:"0",role:"region","aria-label":"Matriz de efectividad de tipos"},tbl)
  );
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

function syncBentoSlotPositions(){
  if(typeof document==="undefined"||typeof document.querySelector!=="function")return;
  const bento=document.querySelector(".tp-bento");
  if(!bento)return;
  const leftCol=bento.querySelector(".tp-bento-col");
  const tipBox=$("tp-tip");
  const cntBox=$("tp-counters");
  if(leftCol&&tipBox&&tipBox.parentElement!==leftCol){
    leftCol.appendChild(tipBox);
  }
  if(cntBox&&cntBox.parentElement===bento.querySelector(".tp-bento-right")&&typeof bento.insertAdjacentElement==="function"){
    bento.insertAdjacentElement("afterend",cntBox);
  }
}

function renderTypes(){
  syncBentoSlotPositions();

  const t1=$("ty1")?$("ty1").value:"water";
  const t2=$("ty2")?$("ty2").value:"";
  const isAtk=TYPES_MODE==="atk";
  const goToggle=$("types-go-toggle");
  const goMode=goToggle?Boolean(goToggle.checked):TYPES_GO_MODE;
  TYPES_GO_MODE=goMode;
  if($("ty2"))$("ty2").disabled=false;

  const btnDef=$("types-mode-def"),btnAtk=$("types-mode-atk"),btnCmp=$("types-compare-toggle"),cmpCtl=$("types-compare-ctl");
  if(btnDef)btnDef.setAttribute("aria-pressed",!isAtk?"true":"false");
  if(btnAtk)btnAtk.setAttribute("aria-pressed",isAtk?"true":"false");
  if(btnCmp)btnCmp.setAttribute("aria-pressed",TYPES_COMPARE_OPEN?"true":"false");
  if(cmpCtl)cmpCtl.hidden=!TYPES_COMPARE_OPEN;

  const profile=evaluateTypeProfile(TYPES_MODE,t1,t2);
  const combo=profile.combo;
  const bentoProf=evaluateBentoTypeProfile(TYPES_MODE,t1,t2,goMode);

  // Columna izquierda 1: ficha tipográfica compacta (sin imágenes)
  const sumCard=$("tp-summary-card");
  if(sumCard){
    const sp=TYPES_SELECTED_SPECIES;
    const spLabel=sp?`#${sp.dexNum||"–"} · ${sp.name}`:tn(combo);
    sumCard.replaceChildren(
      typeDomEl("div",{style:{display:"flex",justifyContent:"space-between",alignItems:"center",gap:"8px"}},
        typeDomEl("strong",{text:spLabel}),
        typeDomEl("span",{className:"tag",text:goMode?"Pokémon GO":"Saga principal"})
      ),
      typeDomEl("div",{className:"pills",style:{margin:"0"}},combo.map(buildTypePillNode))
    );
  }

  // Columna izquierda 2 (recuadro rojo): Consejo de Combate
  const tipBox=$("tp-tip");
  if(tipBox){
    tipBox.replaceChildren(
      typeDomEl("h3",{text:"Consejo de Combate"}),
      typeDomEl("p",{className:"mu",style:{margin:"0"},text:buildTacticalTip(combo,goMode)})
    );
  }

  // Columna central: Análisis de Efectividad (6 tarjetas en Defensor, 4 en Atacante)
  const centerCol=$("tp-center-col");
  if(centerCol){
    const cards=bentoProf.groups.map(g=>{
      const isDblHighlight=g.key==="dblWk"&&g.types.length>0;
      const body=g.types.length
        ?typeDomEl("div",{className:"pills"},g.types.map(buildTypePillNode))
        :typeDomEl("p",{className:"mu",style:{margin:"0"},text:"Ningún tipo"});
      return typeDomEl("div",{className:`type-group${isDblHighlight?" tp-card-dbl":""}`},
        typeDomEl("div",{className:"type-group-head"},
          typeDomEl("h4",{style:{margin:"0",fontSize:".86rem"},text:`${g.title} (${g.types.length})`}),
          typeDomEl("span",{className:`tag ${g.tagCls}`,text:g.multText})
        ),
        body
      );
    });
    centerCol.replaceChildren(
      typeDomEl("div",{style:{display:"flex",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:"8px"}},
        typeDomEl("h3",{style:{margin:"0"},text:isAtk?`Análisis de Efectividad (${TN[combo[0]]||combo[0]} atacando)`:`Análisis de Efectividad (${tn(combo)} defendiendo)`}),
        typeDomEl("span",{className:"mu",style:{margin:"0"},text:goMode?"Multiplicadores GO":"Multiplicadores clásicos"})
      ),
      typeDomEl("div",{className:"tp-cards-grid"},cards)
    );
  }

  // Columna derecha (recuadro verde): Efectividad Ofensiva
  const offBox=$("tp-offense-box");
  if(offBox){
    const offProf=evaluateTypeProfile("atk",combo[0],combo[1]||"");
    const supTypes=offProf.groups.find(g=>g.key==="wk")?.types||[];
    const resTypes=[
      ...(offProf.groups.find(g=>g.key==="res")?.types||[]),
      ...(offProf.groups.find(g=>g.key==="dblRes")?.types||[]),
      ...(offProf.groups.find(g=>g.key==="trpRes")?.types||[])
    ];
    offBox.replaceChildren(
      typeDomEl("h3",{text:"Efectividad Ofensiva (Ataque)"}),
      typeDomEl("p",{className:"mu",style:{margin:"0"},text:`Golpea ${goMode?"×1,60":"×2"} a (${supTypes.length}):`}),
      supTypes.length?typeDomEl("div",{className:"pills"},supTypes.map(buildTypePillNode)):typeDomEl("p",{className:"mu",style:{margin:"0"},text:"Ninguno"}),
      typeDomEl("p",{className:"mu",style:{margin:"4px 0 0"},text:`Poco eficaz ${goMode?"×0,625":"×0,5"} ante (${resTypes.length}):`}),
      resTypes.length?typeDomEl("div",{className:"pills"},resTypes.map(buildTypePillNode)):typeDomEl("p",{className:"mu",style:{margin:"0"},text:"Ninguno"})
    );
  }

  // Fila horizontal inferior (recuadro amarillo): Counters Recomendados
  const cntBox=$("tp-counters");
  if(cntBox){
    const lg=TYPES_LEAGUE||"super";
    const cands=getRecommendedCountersForTypes(combo,lg);
    const lgLbl=(LEAGUES[lg]&&LEAGUES[lg].short)||lg;
    const body=cands.length
      ?typeDomEl("div",{className:"tp-counters-grid"},cands.map(({p,rk,baseId})=>{
        const nameNode=hasStaticPokemonPage(baseId)
          ?typeDomEl("a",{href:resolveSiteHref(`/pokemon/${encodeURIComponent(baseId)}/`),text:p.n})
          :typeDomEl("strong",{text:p.n});
        const movesTxt=[p.f&&p.f.n,...(Array.isArray(p.m)?p.m.map(m=>m&&m.n):[])].filter(Boolean).join(" · ");
        return typeDomEl("div",{className:"tp-counter-item"},
          typeDomEl("div",{className:"pills"},
            typeDomEl("span",{className:"tm-rk",text:`${lgLbl} #${rk}`}),
            nameNode
          ),
          typeDomEl("div",{className:"pills"},(p.t||[]).map(buildTypePillNode)),
          movesTxt?typeDomEl("span",{className:"mu",style:{margin:"0"},text:movesTxt}):null
        );
      }))
      :typeDomEl("p",{className:"mu",style:{margin:"0"},text:LEAGUE_STATE[lg]==="loading"?"Cargando counters del ranking…":"Sin counters cargados para esta liga."});
    cntBox.replaceChildren(
      typeDomEl("div",{className:"tp-counters-head"},
        typeDomEl("h3",{style:{margin:"0"},text:`Counters Recomendados (${lgLbl})`}),
        typeDomEl("span",{className:"mu",style:{margin:"0"},text:`Mejores opciones frente a ${tn(combo)}`})
      ),
      body
    );
  }

  // Matriz inferior 18x18
  if($("tp-matrix-wrap"))renderBentoMatrix(goMode);

  const resEl=$("types-res");
  if(!resEl)return;
  const nodes=[];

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
      cmpBox.appendChild(typeDomEl("div",{className:"tw",tabIndex:0},tbl));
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
    ?typeDomEl("div",{className:"tw",tabIndex:0,style:{marginTop:"10px"}},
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