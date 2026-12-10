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
  const i=R.findIndex(r=>r.a===v[0]&&r.d===v[1]&&r.h===v[2]);
  return{n:R.length,rank:i<0?0:R.filter(r=>r.p>R[i].p).length+1,me:R[i],best:R[0],top:R.slice(0,10)};
}
const lv=l=>String(l).replace(".",","),pc=(x,y)=>(x/y*100).toFixed(2).replace(".",",");
const fmt1=n=>n.toFixed(1).replace(".",",");
const fmtProdK=p=>(p/1000).toFixed(1).replace(".",",")+" K";
const fmtD=n=>Math.abs(n)<0.05?"0,0":(n>0?"+":"−")+Math.abs(n).toFixed(1).replace(".",",");
const fmtI=n=>n===0?"0":(n>0?"+":"−")+Math.abs(n);
let SEL_ID=null,AC_LIST=[],AC_IDX=-1;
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
  $("dres").hidden=true;
  $("dq").setAttribute("aria-expanded","false");
  AC_IDX=-1;
}
function highlightAc(idx){
  const items=$("dres").querySelectorAll(".ac-item");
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
function topTableHtml(rows,refProd,extraHtml=""){
  return `<details><summary>Ver las 10 mejores combinaciones</summary>${extraHtml}<div class="tw"><table><thead><tr><th>#</th><th>IV</th><th>Nivel</th><th>PC</th><th>%</th></tr></thead><tbody>${rows.map((y,i)=>`<tr><td>${i+1}</td><td>${y.a}/${y.d}/${y.h}</td><td>${lv(y.l)}</td><td>${fmt(y.cp)}</td><td>${pc(y.p,refProd)}</td></tr>`).join("")}</tbody></table></div></details>`;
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
function masterBox(s,v,top,miniv){
  const r=league(s,Infinity,v,top,miniv);
  const cp40=calcCp(s,v,cpm(40)),cp50=calcCp(s,v,cpm(50)),cp51=calcCp(s,v,cpm(51));
  const cTop=cpm(top),cpActive=calcCp(s,v,cTop);
  const hundoEntry=r&&r.me&&r.me.a===15&&r.me.d===15&&r.me.h===15?r.me:null;
  const pStats=hundoEntry?{a:F32(F32(s[0]+15)*cTop),d:F32(F32(s[1]+15)*cTop),h:Math.max(10,Math.floor(F32(F32(s[2]+15)*cTop))),p:hundoEntry.p}:realStatsAt(s,[15,15,15],cTop);
  const mStats=r&&r.me?{a:F32(F32(s[0]+r.me.a)*cTop),d:F32(F32(s[1]+r.me.d)*cTop),h:Math.max(10,Math.floor(F32(F32(s[2]+r.me.h)*cTop))),p:r.me.p}:realStatsAt(s,v,cTop);
  const dA=mStats.a-pStats.a,dD=mStats.d-pStats.d,dH=mStats.h-pStats.h;
  const pctNum=Math.min(100,Math.max(0,mStats.p/pStats.p*100));
  const isTop=pctNum>=99;
  const fHundo=Math.abs(dA)<0.05&&Math.abs(dD)<0.05&&dH===0?" (100 % funcional)":"";
  const explainText=r&&r.me
    ?(r.rank===1
      ?`Rango #1 de ${fmt(r.n)} combinaciones: mejor producto de estadísticas posible bajo este criterio (100 % del óptimo).`
      :`Rango #${fmt(r.rank)} de ${fmt(r.n)}: existen ${fmt(r.rank-1)} combinaciones con mayor producto de estadísticas. Tu ${pc(mStats.p,pStats.p)} % mide cuánto se acerca al máximo posible (15/15/15).`)
    :"";
  const rankBlock=r&&r.me
    ?`<div class="lg-rank-row"><span class="lg-rank">#${fmt(r.rank)} <small>de ${fmt(r.n)}</small></span><span class="lg-pct${isTop?" top":""}">${pc(mStats.p,pStats.p)} %</span></div><div class="iv-bar" aria-hidden="true"><span class="${isTop?"top":""}" style="width:${pctNum.toFixed(2)}%"></span></div><p class="iv-explain">${explainText}</p>`
    :`<p class="mu" style="margin-bottom:10px">No cumple el piso mínimo de IV (${miniv}/${miniv}/${miniv}).</p>`;
  const statsTrio=`<div class="stat-trio"><div class="stat-cell"><span>Ataque</span><b>${fmt1(mStats.a)}</b></div><div class="stat-cell"><span>Defensa</span><b>${fmt1(mStats.d)}</b></div><div class="stat-cell"><span>PS</span><b>${mStats.h}</b></div></div>`;
  const pcBreakdown=`<p class="lg-meta" style="margin-top:8px">PC por nivel: nv. 40: <strong>${fmt(cp40)}</strong> · nv. 50: <strong>${fmt(cp50)}</strong> · nv. 51: <strong>${fmt(cp51)}</strong></p>`;
  const topRows=r&&r.top?r.top:[];
  return `<div class="box" data-iv-lg="master"><div class="lg-head"><h3>Liga Master</h3><span class="lg-cap">Nv. ${lv(top)} · ${fmt(cpActive)} PC</span></div>${rankBlock}${statsTrio}<p class="lg-meta">Producto de estadísticas: <strong>${fmtProdK(mStats.p)}</strong> (15/15/15: ${fmtProdK(pStats.p)})</p><p class="lg-meta">Vs. 15/15/15: ${fmtD(dA)} Atq · ${fmtD(dD)} Def · ${fmtI(dH)} PS${fHundo}.</p>${topTableHtml(topRows,pStats.p,pcBreakdown)}</div>`;
}
function ivcalc(){
  const o=$("ivr"),rawQ=$("dq").value;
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
  const confirmed=SEL_ID?DEX.find(x=>x[0]===SEL_ID):null;
  if(!confirmed){
    o.innerHTML='<p class="mu" style="margin-top:0">'+(rawQ.trim()?(AC_LIST.length?"Selecciona un Pokémon de la lista o pulsa Enter.":"Ningún Pokémon coincide con tu búsqueda."):"Escribe el nombre de un Pokémon (basta con una parte).")+"</p>";
    return;
  }
  const x=confirmed,v=["a","dd","p"].map(i=>Math.min(15,Math.max(0,Math.round(+$(i).value)||0))),s=[x[2],x[3],x[4]],raw=Math.round((v[0]+v[1]+v[2])/45*100);
  const miniv=Math.min(15,Math.max(0,+$("miniv").value||0));
  const top=($("xl").checked?50:40)+($("bb").checked?1:0);
  const belowFloor=v.some(n=>n<miniv);
  const warnHtml=belowFloor?`<div class="warn">Aviso: El piso mínimo elegido exige al menos ${miniv} en cada IV (${miniv}/${miniv}/${miniv}), y tus IV ingresados son ${v.join("/")}.</div>`:"";
  const evalHref=typeof resolveSiteHref==="function"?resolveSiteHref(`/analizador-equipos/?add=${encodeURIComponent(x[0])}`):`/analizador-equipos/?add=${encodeURIComponent(x[0])}`;
  const summaryHtml=`<div class="box iv-summary"><span class="iv-summary-name">${esc(x[1])}</span><div class="iv-badges"><span class="iv-chip">Base: <strong>${safeNum(x[2])} / ${safeNum(x[3])} / ${safeNum(x[4])}</strong></span><span class="iv-chip">IV: <strong>${v.join("/")} · ${raw} %</strong></span><span class="iv-chip">Tope: <strong>Nv. ${lv(top)}</strong>${miniv>0?` · Mín. ${miniv}`:""}</span><button type="button" class="btn-sm" data-copy-iv="active">Copiar enlace</button><a class="btn-sm" href="${esc(evalHref)}" style="text-decoration:none">Evaluar en Analizador de Equipos</a></div></div>`;
  const box=(t,cap,lgKey)=>{
    const r=league(s,cap,v,top,miniv);
    if(!r)return `<div class="box" data-iv-lg="${esc(lgKey)}"><div class="lg-head"><h3>${esc(t)}</h3></div><p class="mu">Este Pokémon no es elegible en esta liga.</p></div>`;
    const b=r.best;
    if(!r.me){
      const msg=belowFloor?`No cumple el piso mínimo de IV (${miniv}/${miniv}/${miniv}).`:"Con esos IV supera el límite de PC incluso a nivel 1.";
      const bestLine=belowFloor?`<p class="lg-meta">#1 (mín. ${miniv}): <strong>${b.a}/${b.d}/${b.h}</strong> · Nv. ${lv(b.l)} · ${fmt(b.cp)} PC</p>${topTableHtml(r.top,b.p)}`:"";
      return `<div class="box" data-iv-lg="${esc(lgKey)}"><div class="lg-head"><h3>${esc(t)}</h3></div><p class="mu">${msg}</p>${bestLine}</div>`;
    }
    const m=r.me;
    const cm=cpm(m.l),mA=F32(F32(s[0]+m.a)*cm),mD=F32(F32(s[1]+m.d)*cm),mH=Math.max(10,Math.floor(F32(F32(s[2]+m.h)*cm)));
    const cb=cpm(b.l),bA=F32(F32(s[0]+b.a)*cb),bD=F32(F32(s[1]+b.d)*cb),bH=Math.max(10,Math.floor(F32(F32(s[2]+b.h)*cb)));
    const pctNum=Math.min(100,Math.max(0,m.p/b.p*100));
    const isTop=pctNum>=99;
    const lvlExtra=m.l>50?" · MC":m.l>40?" · XL":"";
    const pctTxt=pc(m.p,b.p);
    const explainLine=r.rank===1
      ?`Rango #1 de ${fmt(r.n)} combinaciones: mejor producto de estadísticas posible bajo este criterio (100 % del óptimo).`
      :`Rango #${fmt(r.rank)} de ${fmt(r.n)}: existen ${fmt(r.rank-1)} combinaciones con mayor producto de estadísticas. Tu ${pctTxt} % mide cuánto se acerca al óptimo (#1).`;
    const diffLine=r.rank===1
      ?`Mejor combinación posible${miniv>0?` (mín. ${miniv})`:""}: <strong>${b.a}/${b.d}/${b.h}</strong> (Nv. ${lv(b.l)}, ${fmt(b.cp)} PC).`
      :`#1${miniv>0?` (mín. ${miniv})`:""}: <strong>${b.a}/${b.d}/${b.h}</strong> · Nv. ${lv(b.l)} · ${fmt(b.cp)} PC (${fmtD(mA-bA)} Atq · ${fmtD(mD-bD)} Def · ${fmtI(mH-bH)} PS)`;
    return `<div class="box" data-iv-lg="${esc(lgKey)}"><div class="lg-head"><h3>${esc(t)}</h3><span class="lg-cap">Nv. ${lv(m.l)} · ${fmt(m.cp)} PC${lvlExtra}</span></div><div class="lg-rank-row"><span class="lg-rank">#${fmt(r.rank)} <small>de ${fmt(r.n)}</small></span><span class="lg-pct${isTop?" top":""}">${pctTxt} %</span></div><div class="iv-bar" aria-hidden="true"><span class="${isTop?"top":""}" style="width:${pctNum.toFixed(2)}%"></span></div><p class="iv-explain">${explainLine}</p><div class="stat-trio"><div class="stat-cell"><span>Ataque</span><b>${fmt1(mA)}</b></div><div class="stat-cell"><span>Defensa</span><b>${fmt1(mD)}</b></div><div class="stat-cell"><span>PS</span><b>${mH}</b></div></div><p class="lg-meta">Producto de estadísticas: <strong>${fmtProdK(m.p)}</strong> (#1: ${fmtProdK(b.p)})</p><p class="lg-meta">${diffLine}</p><p class="lg-meta"><button type="button" class="btn-sm" data-copy-iv="${esc(lgKey)}">Copiar enlace (${esc(lgKey[0].toUpperCase()+lgKey.slice(1))})</button></p>${topTableHtml(r.top,b.p)}</div>`;
  };
  o.innerHTML=`${summaryHtml}${warnHtml}<div class="two">${box("Copa Chica (500 PC)",500,"little")}${box("Liga Super (1500 PC)",1500,"super")}${box("Liga Ultra (2500 PC)",2500,"ultra")}${masterBox(s,v,top,miniv)}</div>`;
  if(typeof document!=="undefined"&&typeof o.appendChild==="function"){
    const guide=document.createElement("details");
    guide.className="box iv-guide";
    const sum=document.createElement("summary");
    sum.textContent="¿Cómo interpretar el Rango IV y la diferencia frente al Meta?";
    const p1=document.createElement("p");
    p1.className="mu";
    p1.textContent="En ligas con tope de PC (1500 o 2500), el Ataque pesa más en la fórmula del PC que la Defensa o los PS. Por eso un 15/15/15 alcanza el tope en menos niveles y suele quedar con menos aguante total que un Pokémon con Ataque bajo y Defensa/PS altos.";
    const p2=document.createElement("p");
    p2.className="mu";
    p2.textContent="El Rango IV solo compara combinaciones dentro de la misma especie, no su fuerza competitiva real (estadísticas base, tipos y ataques). Un #1 de una especie débil seguirá rindiendo por debajo de un Pokémon top del metajuego.";
    const act=document.createElement("p");
    act.style.marginTop="10px";
    const rkLink=document.createElement("a");
    rkLink.id="iv-guide-ranking-link";
    rkLink.className="btn-sm";
    const activeLg=normalizeIvLeague(LAST_ACTIVE_IV_LG)||"super";
    rkLink.href=`#ranking-${activeLg}?species=${encodeURIComponent(x[0])}`;
    rkLink.textContent=`Ver ${x[1]} en Rankings →`;
    act.appendChild(rkLink);
    guide.appendChild(sum);
    guide.appendChild(p1);
    guide.appendChild(p2);
    guide.appendChild(act);
    o.appendChild(guide);
  }
  highlightIvLeagueCard(LAST_ACTIVE_IV_LG,false);
}
let LAST_ACTIVE_IV_LG="super";
const VALID_IV_LGS=["little","super","ultra","master"];
function normalizeIvLeague(lg){
  if(!lg)return null;
  const low=String(lg).trim().toLowerCase();
  return VALID_IV_LGS.includes(low)?low:null;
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
  const gridEl=$("ivr")&&$("ivr").querySelector(".three");
  if(!gridEl)return;
  const cards=Array.from(gridEl.querySelectorAll("[data-iv-lg]"));
  const targetCard=cards.find(el=>el.dataset.ivLg===safeLg);
  if(!targetCard)return;
  if(gridEl.firstElementChild!==targetCard){
    gridEl.prepend(targetCard);
  }
  cards.forEach(el=>{
    const isSel=el===targetCard;
    el.style.borderColor=isSel?"var(--blue)":"";
    el.style.boxShadow=isSel?"0 0 0 1px var(--blue)":"";
  });
  if(shouldScroll){
    requestAnimationFrame(()=>targetCard.scrollIntoView({behavior:"smooth",block:"nearest"}));
  }
  const rkLink=$("iv-guide-ranking-link");
  if(rkLink&&SEL_ID){
    rkLink.href=`#ranking-${safeLg}?species=${encodeURIComponent(SEL_ID)}`;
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
    $("ivr").innerHTML=`<div class="err-box"><p>La liga <code>${esc(spec.lg)}</code> no es compatible con la Calculadora IV (usa <code>super</code>, <code>ultra</code> o <code>master</code>).</p></div>`;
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
  highlightIvLeagueCard(LAST_ACTIVE_IV_LG,Boolean(spec.lg));
}
