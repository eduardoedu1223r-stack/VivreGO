/* EVENTOS Y NOTICIAS */
const TIPO_META={
  comunidad:{label:"Día de la Comunidad",cls:"ev-type-comunidad"},
  incursion:{label:"Incursiones",cls:"ev-type-incursion"},
  hora_incursion:{label:"Hora de incursiones",cls:"ev-type-incursion"},
  max:{label:"Combates Max",cls:"ev-type-max"},
  destacada:{label:"Hora destacada",cls:"ev-type-destacada"},
  temporada:{label:"Temporada",cls:"ev-type-temporada"},
  liga:{label:"Liga Combates GO",cls:"ev-type-evento"},
  evento:{label:"Evento",cls:"ev-type-evento"}
};
const normTipo=t=>{
  const k=String(t||"").toLowerCase();
  return TIPO_META[k]?k:"evento";
};
const tipoInfo=t=>TIPO_META[normTipo(t)];
const eventEstado=ev=>(ev&&ev.estado==="confirmado")?"confirmado":"provisional";
const VALID_FUENTE_TIPOS=new Set(["oficial","comunitaria","otra","desconocida"]);
const OFFICIAL_EVENT_HOST_RE=/(?:^|\.)(?:pokemongolive\.com|nianticlabs\.com|pokemon\.com|pokemongo\.com)$/i;
const COMMUNITY_EVENT_HOST_RE=/(?:^|\.)(?:leekduck\.com)$/i;
function classifyEventUrlHost(raw){
  if(!isValidHttpsUrl(raw))return"";
  try{
    const h=new URL(raw.trim()).hostname.toLowerCase();
    if(OFFICIAL_EVENT_HOST_RE.test(h))return"oficial";
    if(COMMUNITY_EVENT_HOST_RE.test(h))return"comunitaria";
    return"otra";
  }catch(_){return"";}
}
function eventFuenteTipo(ev){
  if(!ev||typeof ev!=="object")return"desconocida";
  const raw=typeof ev.fuente_tipo==="string"?ev.fuente_tipo.trim().toLowerCase():"";
  if(VALID_FUENTE_TIPOS.has(raw))return raw;
  const p=classifyEventUrlHost(ev.fuente_url);
  const s=classifyEventUrlHost(ev.fuente_secundaria_url);
  if(p==="oficial"||s==="oficial")return"oficial";
  if(p==="comunitaria"||s==="comunitaria")return"comunitaria";
  if(p==="otra"||s==="otra")return"otra";
  const fn=typeof ev.fuente==="string"?ev.fuente.trim():"";
  if(fn){
    if(/pok[eé]mon\s*go\s*live|niantic|oficial/i.test(fn))return"oficial";
    if(/leekduck|scrapedduck/i.test(fn))return"comunitaria";
    return"otra";
  }
  return"desconocida";
}
function eventStatusMeta(ev){
  const est=eventEstado(ev);
  const ft=eventFuenteTipo(ev);
  if(est==="confirmado"&&ft==="oficial"){
    return{label:"✓ Confirmado oficialmente",short:"Confirmado oficial",cls:"ev-status is-confirmed",title:"Evento confirmado por fuente oficial verificable"};
  }
  if(est==="confirmado"&&ft==="comunitaria"){
    return{label:"✓ Confirmado (comunidad)",short:"Confirmado comunitario",cls:"ev-status is-confirmed is-community",title:"Evento confirmado por fuente comunitaria (sin respaldo oficial directo)"};
  }
  if(est==="confirmado"){
    return{label:"✓ Confirmado",short:"Confirmado",cls:"ev-status is-confirmed",title:"Evento confirmado editorialmente"};
  }
  if(ft==="comunitaria"){
    return{label:"Provisional · Comunidad",short:"Información comunitaria provisional",cls:"ev-status is-provisional",title:"Información comunitaria provisional pendiente de confirmación oficial"};
  }
  if(ft==="oficial"){
    return{label:"Provisional · Oficial",short:"Provisional (fuente oficial)",cls:"ev-status is-provisional",title:"Evento con fuente oficial en revisión"};
  }
  return{label:"Pendiente de verificar",short:"Información pendiente de verificar",cls:"ev-status is-provisional",title:"Información pendiente de verificar"};
}
const eventRevMeta=ev=>{
  const raw=ev&&(ev.ultima_revision||ev.revisado_el);
  let days=0,stale=false;
  if(typeof raw==="string"&&/^\d{4}-\d{2}-\d{2}/.test(raw.trim())){
    const ms=Date.parse(raw.trim().slice(0,10)+"T00:00:00Z");
    if(Number.isFinite(ms)){
      days=Math.floor((Date.now()-ms)/86400000);
      stale=eventEstado(ev)!=="confirmado"&&days>7;
    }
  }
  return{raw,days,stale};
};
const eventEstadoBadge=ev=>{
  const meta=eventStatusMeta(ev);
  if(eventEstado(ev)==="confirmado"){
    return`<span class="${esc(meta.cls)}" title="${esc(meta.title)}">${esc(meta.label)}</span>`;
  }
  const rm=eventRevMeta(ev);
  return rm.stale
    ?`<span class="${esc(meta.cls)}" title="${esc(meta.title)} (sin revisar hace ${rm.days} días)">${esc(meta.label)} · ${rm.days}d</span>`
    :`<span class="${esc(meta.cls)}" title="${esc(meta.title)}">${esc(meta.label)}</span>`;
};
function isValidHttpsUrl(raw){
  if(typeof raw!=="string")return false;
  const s=raw.trim();
  if(!s||/\s/.test(s))return false;
  try{
    const u=new URL(s);
    return u.protocol==="https:"&&Boolean(u.hostname);
  }catch(_){
    return false;
  }
}
const isDateOnlyStr=str=>/^\d{4}-\d{2}-\d{2}$/.test(String(str||"").trim());
const hasExplicitTimezoneOffset=str=>/(?:Z|[+-]\d{2}:?\d{2})$/i.test(String(str||"").trim());
const isFullDayEvent=ev=>Boolean(ev&&(ev.todo_el_dia||(isDateOnlyStr(ev.inicio)&&isDateOnlyStr(ev.fin))));
function parseIsoLocal(str,{endOfDay=false}={}){
  const s=String(str||"").trim();
  if(!s)return new Date(NaN);
  if(hasExplicitTimezoneOffset(s))return new Date(s);
  const dateOnly=isDateOnlyStr(s);
  const a=s.split(/[-T: ]/).map(Number);
  if(dateOnly&&endOfDay){
    return new Date(a[0],(a[1]||1)-1,a[2]||1,23,59,59,999);
  }
  return new Date(a[0],(a[1]||1)-1,a[2]||1,a[3]||0,a[4]||0,a[5]||0);
}
function eventBounds(ev){
  const fullDay=isFullDayEvent(ev);
  const s=parseIsoLocal(ev.inicio);
  const endDateOnly=!fullDay&&isDateOnlyStr(ev.fin);
  const en=parseIsoLocal(ev.fin,{endOfDay:endDateOnly});
  if(fullDay){
    s.setHours(0,0,0,0);
    en.setHours(0,0,0,0);
    en.setDate(en.getDate()+1);
  }
  return{s,en};
}
const MESES=["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const DIAS=["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
const f=d=>d.getDate()+" "+MESES[d.getMonth()];
const fYr=(d,refYr)=>f(d)+(d.getFullYear()!==refYr?" "+d.getFullYear():"");
const h12=d=>((d.getHours()%12)||12)+":"+String(d.getMinutes()).padStart(2,"0")+" "+(d.getHours()<12?"a. m.":"p. m.");
function formatEventTime(ev){
  const fullDay=isFullDayEvent(ev);
  const finDateOnly=!fullDay&&isDateOnlyStr(ev.fin);
  const s=parseIsoLocal(ev.inicio),en=parseIsoLocal(ev.fin,{endOfDay:finDateOnly});
  const sameDay=s.getFullYear()===en.getFullYear()&&s.getMonth()===en.getMonth()&&s.getDate()===en.getDate();
  if(fullDay){
    if(sameDay)return `${DIAS[s.getDay()]} ${f(s)} · Todo el día`;
    return `Del ${fYr(s,en.getFullYear())} al ${fYr(en,s.getFullYear())} · Todo el día`;
  }
  const isGlobal=hasExplicitTimezoneOffset(ev.inicio)||hasExplicitTimezoneOffset(ev.fin);
  const tzLabel=isGlobal?"Hora global (tu hora local)":"Hora local";
  if(sameDay){
    if(finDateOnly)return `${DIAS[s.getDay()]} ${f(s)}, desde ${h12(s)} (fin del día) · ${tzLabel}`;
    return `${DIAS[s.getDay()]} ${f(s)}, de ${h12(s)} a ${h12(en)} · ${tzLabel}`;
  }
  const finTxt=finDateOnly?`${f(en)} (fin del día)`:`${f(en)} (${h12(en)})`;
  return `Del ${f(s)} (${h12(s)}) al ${finTxt} · ${tzLabel}`;
}
function formatRevisionDate(raw){
  if(typeof raw!=="string"||!raw.trim())return "";
  const d=parseIsoLocal(raw.trim());
  if(isNaN(d.getTime()))return "";
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}
function eventTemporalStatus(s,en,now){
  if(now>=en)return{key:"done",label:"Finalizado",cls:"tag done"};
  if(now>=s)return{key:"live",label:"En curso",cls:"tag ok"};
  return{key:"next",label:"Próximo",cls:"tag"};
}
let ACTIVE_EVENTS=[];
let SHOW_PAST_EVENTS=false;
let MODAL_PREV_FOCUS=null;
let LAST_EVENTS_STATE_SIG="";
function computeEventsTemporalSignature(now){
  return EVENTS.map(ev=>{
    const{s,en}=eventBounds(ev);
    if(isNaN(s)||isNaN(en))return"invalid";
    return eventTemporalStatus(s,en,now).key;
  }).join(",");
}
function tickEventsLoop(){
  tick();
  const now=new Date();
  const nextSig=computeEventsTemporalSignature(now);
  if(nextSig===LAST_EVENTS_STATE_SIG)return;
  let focusInfo=null;
  const activeEl=typeof document!=="undefined"?document.activeElement:null;
  if(activeEl&&typeof activeEl.closest==="function"){
    const container=activeEl.closest("#evs, #news");
    if(container){
      const evIdx=activeEl.getAttribute("data-ev-idx");
      const icsIdx=activeEl.getAttribute("data-ics-idx");
      if(evIdx!=null)focusInfo={rootId:container.id,attr:"data-ev-idx",val:evIdx};
      else if(icsIdx!=null)focusInfo={rootId:container.id,attr:"data-ics-idx",val:icsIdx};
    }
  }
  render();
  news();
  if(focusInfo){
    const rootEl=$(focusInfo.rootId);
    const target=rootEl&&typeof rootEl.querySelector==="function"
      ?rootEl.querySelector(`[${focusInfo.attr}="${focusInfo.val}"]`)
      :null;
    if(target&&typeof target.focus==="function")target.focus();
  }
}
function sortedActiveEvents(now){
  return EVENTS
    .map((ev,idx)=>({ev,idx,...eventBounds(ev)}))
    .filter(x=>!isNaN(x.s)&&!isNaN(x.en)&&x.en>now)
    .sort((a,b)=>a.s-b.s||a.en-b.en||a.ev.titulo.localeCompare(b.ev.titulo,"es"));
}
function openEventModal(idx){
  const ev=EVENTS[idx];
  if(!ev)return;
  const now=new Date(),{s,en}=eventBounds(ev),ti=tipoInfo(ev.tipo),tStatus=eventTemporalStatus(s,en,now);
  const dlg=$("ev-modal");
  if(document.activeElement instanceof HTMLElement){
    MODAL_PREV_FOCUS=document.activeElement;
  }
  dlg.className="ev-modal "+ti.cls;
  const desc=ev.descripcion?`<p class="evm-desc">${esc(ev.descripcion)}</p>`:"";
  const cleanList=arr=>Array.isArray(arr)?arr.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()):[];
  const pokemonList=cleanList(ev.pokemon);
  const spawnsList=cleanList(ev.apariciones);
  const movesList=cleanList(ev.ataques_destacados);
  const utilityList=cleanList(ev.ventajas_utilidad);
  const resourcesList=cleanList(ev.recursos);
  const priorityList=cleanList(ev.prioridad_actividades);
  const bonosList=cleanList(ev.bonos);
  const ticketList=cleanList(ev.bonos_ticket);
  const pokemonHtml=pokemonList.length
    ?`<div class="evm-sec"><strong class="evm-lbl">Pokémon destacados</strong><div class="evm-chips">${pokemonList.map(p=>`<span class="evm-chip">${esc(p)}</span>`).join("")}</div></div>`
    :"";
  const bonosHtml=bonosList.length
    ?`<div class="evm-sec"><strong class="evm-lbl">Bonificaciones del evento</strong><ul class="evm-bonos">${bonosList.map(b=>`<li>${esc(b)}</li>`).join("")}</ul></div>`
    :"";
  const ticketHtml=ticketList.length
    ?`<div class="evm-ticket"><strong class="evm-lbl"><span class="evm-ticket-badge">Entrada de pago</span> Bonos e investigación exclusiva</strong><ul class="evm-bonos evm-bonos-ticket">${ticketList.map(b=>`<li>${esc(b)}</li>`).join("")}</ul></div>`
    :"";
  const emptyNote=(!desc&&!pokemonList.length&&!spawnsList.length&&!movesList.length&&!utilityList.length&&!resourcesList.length&&!priorityList.length&&!bonosList.length&&!ticketList.length)
    ?'<p class="mu" style="margin:0">Aún no se han publicado bonificaciones detalladas para este evento.</p>'
    :"";
  const rawRev=ev.ultima_revision||ev.revisado_el;
  const revTxt=formatRevisionDate(rawRev);
  let staleNote="";
  if(eventEstado(ev)!=="confirmado"&&typeof rawRev==="string"&&/^\d{4}-\d{2}-\d{2}/.test(rawRev.trim())){
    const revMs=Date.parse(rawRev.trim().slice(0,10)+"T00:00:00Z");
    if(Number.isFinite(revMs)){
      const daysOld=Math.floor((Date.now()-revMs)/86400000);
      if(daysOld>=7)staleNote=` · <strong>Sin revisar hace ${daysOld} días</strong>`;
    }
  }
  const revHtml=revTxt?`<p class="mu evm-rev">Revisado: ${esc(revTxt)}${staleNote}</p>`:"";
  const ft=eventFuenteTipo(ev);
  const stMeta=eventStatusMeta(ev);
  const fuenteNombre=typeof ev.fuente==="string"&&ev.fuente.trim()?ev.fuente.trim():(ft==="oficial"?"Pokémon GO Live":ft==="comunitaria"?"Fuente comunitaria":"Pendiente de verificar");
  const fuenteInfoHtml=(eventEstado(ev)==="confirmado"&&ft==="oficial")
    ?`<p class="mu evm-rev">Fuente oficial: <strong>${esc(fuenteNombre)}</strong></p>`
    :(eventEstado(ev)==="confirmado"&&ft==="comunitaria")
      ?`<p class="mu evm-rev">Fuente comunitaria: <strong>${esc(fuenteNombre)}</strong> · ${esc(stMeta.short)} (sin respaldo oficial directo).</p>`
      :`<p class="mu evm-rev ev-warn-prov">⚠ <strong>${esc(fuenteNombre)}</strong> · ${esc(stMeta.short)} - Los datos y recompensas pueden cambiar hasta el anuncio oficial.</p>`;
  const icsAction=`<div class="evm-actions"><button type="button" class="btn-sm" data-ics-idx="${esc(String(idx))}">Añadir al calendario (.ics)</button></div>`;
  const modalContent=$("evm-content");
  modalContent.innerHTML=`<div class="evm-head"><div><div class="ev-badges"><span class="ev-cat">${esc(ti.label)}</span>${eventEstadoBadge(ev)}${ev.variocolor?'<span class="ev-shiny">✦ Variocolor</span>':""}<span class="${esc(tStatus.cls)}">${esc(tStatus.label)}</span></div><h3 id="evm-title">${esc(ev.titulo)}</h3></div><button type="button" class="evm-close" aria-label="Cerrar">×</button></div><p class="infog-time" style="margin:0"><span>${esc(formatEventTime(ev))}</span></p>${fuenteInfoHtml}${revHtml}${desc}${pokemonHtml}<div id="evm-extra-sections"></div>${bonosHtml}${ticketHtml}${emptyNote}${icsAction}`;
  const extraWrap=modalContent.querySelector("#evm-extra-sections");
  if(extraWrap){
    const buildChipsSection=(title,items,chipClass)=>{
      if(!items.length)return null;
      const sec=document.createElement("div");
      sec.className="evm-sec";
      const lbl=document.createElement("strong");
      lbl.className="evm-lbl";
      lbl.textContent=title;
      const chips=document.createElement("div");
      chips.className="evm-chips";
      items.forEach(item=>{
        const sp=document.createElement("span");
        sp.className=chipClass;
        sp.textContent=item;
        chips.appendChild(sp);
      });
      sec.appendChild(lbl);
      sec.appendChild(chips);
      return sec;
    };
    const buildListSection=(title,items)=>{
      if(!items.length)return null;
      const sec=document.createElement("div");
      sec.className="evm-sec";
      const lbl=document.createElement("strong");
      lbl.className="evm-lbl";
      lbl.textContent=title;
      const ul=document.createElement("ul");
      ul.className="evm-bonos";
      items.forEach(item=>{
        const li=document.createElement("li");
        li.textContent=item;
        ul.appendChild(li);
      });
      sec.appendChild(lbl);
      sec.appendChild(ul);
      return sec;
    };
    const spawnsSec=buildChipsSection("Apariciones",spawnsList,"evm-chip");
    const movesSec=buildChipsSection("Ataques destacados",movesList,"evm-chip is-move");
    const utilitySec=buildListSection("Ventajas y utilidad",utilityList);
    const resourcesSec=buildListSection("Recursos a preparar",resourcesList);
    const prioritySec=buildListSection("Prioridad de actividades",priorityList);
    [spawnsSec,movesSec,utilitySec,resourcesSec,prioritySec].forEach(sec=>{if(sec)extraWrap.appendChild(sec);});
  }
  const actionsEl=modalContent.querySelector(".evm-actions");
  if(actionsEl){
    if(isValidHttpsUrl(ev.fuente_url)){
      const primCls=classifyEventUrlHost(ev.fuente_url);
      const linkEl=document.createElement("a");
      linkEl.className="btn-sm";
      linkEl.href=ev.fuente_url.trim();
      linkEl.target="_blank";
      linkEl.rel="noopener noreferrer";
      linkEl.textContent=primCls==="oficial"?"Ver fuente oficial ↗":primCls==="comunitaria"?"Ver fuente comunitaria ↗":"Ver fuente ↗";
      actionsEl.appendChild(linkEl);
    }else{
      const fallbackLink=document.createElement("a");
      fallbackLink.className="btn-sm";
      fallbackLink.href="https://pokemongolive.com/news";
      fallbackLink.target="_blank";
      fallbackLink.rel="noopener noreferrer";
      fallbackLink.textContent="Consultar noticias oficiales de Pokémon GO ↗";
      actionsEl.appendChild(fallbackLink);
    }
    if(isValidHttpsUrl(ev.fuente_secundaria_url)){
      const secEl=document.createElement("a");
      secEl.className="btn-sm";
      secEl.href=ev.fuente_secundaria_url.trim();
      secEl.target="_blank";
      secEl.rel="noopener noreferrer";
      secEl.textContent="Ver guía / detalles ↗";
      actionsEl.appendChild(secEl);
    }
  }
  dlg.showModal();
  const closeBtn=dlg.querySelector(".evm-close");
  if(closeBtn instanceof HTMLElement){
    requestAnimationFrame(()=>closeBtn.focus());
  }
}
function escapeIcsText(str){
  return String(str==null?"":str)
    .replace(/\\/g,"\\\\")
    .replace(/;/g,"\\;")
    .replace(/,/g,"\\,")
    .replace(/\r?\n/g,"\\n");
}
function formatIcsDateOnly(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,"0");
  const day=String(d.getDate()).padStart(2,"0");
  return `${y}${m}${day}`;
}
function formatIcsLocal(d){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,"0");
  const day=String(d.getDate()).padStart(2,"0");
  const hh=String(d.getHours()).padStart(2,"0");
  const mm=String(d.getMinutes()).padStart(2,"0");
  const ss=String(d.getSeconds()).padStart(2,"0");
  return `${y}${m}${day}T${hh}${mm}${ss}`;
}
function formatIcsUtc(d){
  const y=d.getUTCFullYear();
  const m=String(d.getUTCMonth()+1).padStart(2,"0");
  const day=String(d.getUTCDate()).padStart(2,"0");
  const hh=String(d.getUTCHours()).padStart(2,"0");
  const mm=String(d.getUTCMinutes()).padStart(2,"0");
  const ss=String(d.getUTCSeconds()).padStart(2,"0");
  return `${y}${m}${day}T${hh}${mm}${ss}Z`;
}
function utf8CharBytes(cp){
  if(cp<=0x7f)return 1;
  if(cp<=0x7ff)return 2;
  if(cp>=0xd800&&cp<=0xdfff)return 3;
  return cp<=0xffff?3:4;
}
function foldIcsLine(line){
  const s=String(line??"");
  if(!s)return "";
  const parts=[];
  let cur="",bytes=0,limit=75;
  for(const rawCh of s){
    const cp=rawCh.codePointAt(0);
    const ch=(cp>=0xd800&&cp<=0xdfff)?"\uFFFD":rawCh;
    const b=utf8CharBytes(cp);
    if(bytes+b>limit&&bytes>0){
      parts.push(cur);
      cur=" "+ch;
      bytes=1+b;
      limit=75;
    }else{
      cur+=ch;
      bytes+=b;
    }
  }
  if(cur)parts.push(cur);
  return parts.join("\r\n");
}
function buildEventVeventLines(ev, dtStamp){
  const{s,en}=eventBounds(ev);
  if(isNaN(s)||isNaN(en))return null;
  const ti=tipoInfo(ev.tipo);
  const descParts=[];
  if(ev.descripcion)descParts.push(ev.descripcion);
  const cleanList=arr=>Array.isArray(arr)?arr.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim()):[];
  const pokemonList=cleanList(ev.pokemon);
  const spawnsList=cleanList(ev.apariciones);
  const movesList=cleanList(ev.ataques_destacados);
  const utilityList=cleanList(ev.ventajas_utilidad);
  const resourcesList=cleanList(ev.recursos);
  const priorityList=cleanList(ev.prioridad_actividades);
  const bonosList=cleanList(ev.bonos);
  const ticketList=cleanList(ev.bonos_ticket);
  if(pokemonList.length)descParts.push("Pokémon destacados:\n"+pokemonList.map(p=>"- "+p).join("\n"));
  if(spawnsList.length)descParts.push("Apariciones:\n"+spawnsList.map(p=>"- "+p).join("\n"));
  if(movesList.length)descParts.push("Ataques destacados:\n"+movesList.map(m=>"- "+m).join("\n"));
  if(utilityList.length)descParts.push("Ventajas y utilidad:\n"+utilityList.map(u=>"- "+u).join("\n"));
  if(resourcesList.length)descParts.push("Recursos a preparar:\n"+resourcesList.map(r=>"- "+r).join("\n"));
  if(priorityList.length)descParts.push("Prioridad de actividades:\n"+priorityList.map((p,i)=>`${i+1}. ${p}`).join("\n"));
  if(bonosList.length)descParts.push("Bonificaciones:\n"+bonosList.map(b=>"- "+b).join("\n"));
  if(ticketList.length)descParts.push("Bonos de entrada de pago:\n"+ticketList.map(b=>"- "+b).join("\n"));
  descParts.push("Fuente: VivreGO (Pokémon GO)");
  const slugTitle=norm(ev.titulo).replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")||"evento";
  const uid=`vivrego-${slugTitle}-${formatIcsDateOnly(s)}@vivrego`;
  const fullDay=isFullDayEvent(ev);
  const isGlobal=!fullDay&&(hasExplicitTimezoneOffset(ev.inicio)||hasExplicitTimezoneOffset(ev.fin));
  return{
    slugTitle,
    lines:[
      "BEGIN:VEVENT",
      `UID:${uid}`,
      `DTSTAMP:${dtStamp}`,
      fullDay?`DTSTART;VALUE=DATE:${formatIcsDateOnly(s)}`:(isGlobal?`DTSTART:${formatIcsUtc(s)}`:`DTSTART:${formatIcsLocal(s)}`),
      fullDay?`DTEND;VALUE=DATE:${formatIcsDateOnly(en)}`:(isGlobal?`DTEND:${formatIcsUtc(en)}`:`DTEND:${formatIcsLocal(en)}`),
      `SUMMARY:${escapeIcsText(ev.titulo)}`,
      `CATEGORIES:${escapeIcsText(ti.label)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join("\n\n"))}`,
      "END:VEVENT"
    ]
  };
}
function triggerIcsDownload(veventLines, filename){
  const lines=[
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VivreGO//Calendario Pokemon GO//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...veventLines,
    "END:VCALENDAR"
  ];
  const icsContent=lines.map(foldIcsLine).join("\r\n")+"\r\n";
  const blob=new Blob([icsContent],{type:"text/calendar;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const link=document.createElement("a");
  link.href=url;
  link.download=filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function downloadEventIcs(idx){
  const ev=EVENTS[idx];
  if(!ev)return;
  const built=buildEventVeventLines(ev, formatIcsUtc(new Date()));
  if(!built)return;
  triggerIcsDownload(built.lines, `${built.slugTitle}.ics`);
}
function downloadUpcomingEventsIcs(){
  const now=Date.now();
  const dtStamp=formatIcsUtc(new Date());
  const upcoming=(Array.isArray(EVENTS)?EVENTS:[]).map(ev=>{
    const{s,en}=eventBounds(ev);
    return{ev,s,en};
  }).filter(x=>!isNaN(x.s)&&!isNaN(x.en)&&x.en.getTime()>=now).sort((a,b)=>a.s.getTime()-b.s.getTime());
  if(!upcoming.length)return;
  const veventLines=[];
  upcoming.forEach(x=>{
    const built=buildEventVeventLines(x.ev, dtStamp);
    if(built)veventLines.push(...built.lines);
  });
  if(veventLines.length)triggerIcsDownload(veventLines, "vivrego-proximos-eventos.ics");
}
if(typeof document!=="undefined"&&document.addEventListener){
  document.addEventListener("click",e=>{
    if(e.target&&e.target.closest&&e.target.closest("#cal-download-all-ics"))downloadUpcomingEventsIcs();
  });
}

function news(){
  if(EVENTS_STATE==="loading"){
    $("news").innerHTML='<div class="infog ev-type-evento"><p class="mu" style="margin:0">Cargando eventos...</p></div>';
    return;
  }
  if(EVENTS_STATE==="error"){
    $("news").innerHTML='<div class="err-box" style="grid-column:1/-1"><p>No se pudieron cargar los eventos (<code>data/eventos.json</code>).</p><button type="button" class="btn-sm" data-retry-events="1">Reintentar</button></div>';
    return;
  }
  const now=new Date();
  LAST_EVENTS_STATE_SIG=computeEventsTemporalSignature(now);
  ACTIVE_EVENTS=sortedActiveEvents(now);
  const featured=ACTIVE_EVENTS.filter(x=>Boolean(x.ev.destacado)).slice(0,4);
  if(!featured.length){
    $("news").innerHTML='<div class="infog ev-type-evento"><p class="mu" style="margin:0">No hay eventos destacados vigentes en este momento.</p></div>';
    return;
  }
  const calSvg='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  $("news").innerHTML=featured.map(({ev,idx,s,en})=>{
    const ti=tipoInfo(ev.tipo),tStatus=eventTemporalStatus(s,en,now);
    return `<article class="infog ${esc(ti.cls)}"><div><div class="infog-top"><span class="ev-cat">${esc(ti.label)}</span>${eventEstadoBadge(ev)}${ev.variocolor?'<span class="ev-shiny">✦ Variocolor</span>':""}<span class="${esc(tStatus.cls)}">${esc(tStatus.label)}</span></div><h2 style="margin-top:6px"><button type="button" class="ev-open-btn" data-ev-idx="${esc(String(idx))}">${esc(ev.titulo)}</button></h2></div><div class="infog-foot"><p class="infog-time">${calSvg}<span>${esc(formatEventTime(ev))}${formatRevisionDate(eventRevMeta(ev).raw)?` · Rev: ${esc(formatRevisionDate(eventRevMeta(ev).raw))}`:""}</span></p><button type="button" class="ev-more-btn" data-ev-idx="${esc(String(idx))}">Detalles →</button></div></article>`;
  }).join("");
}
function evCardSnippet(ev){
  if(ev.descripcion&&String(ev.descripcion).trim())return String(ev.descripcion).trim();
  const p=[];
  if(Array.isArray(ev.bonos)&&ev.bonos.length)p.push(String(ev.bonos[0]).trim());
  if(Array.isArray(ev.pokemon)&&ev.pokemon.length)p.push("Destacados: "+ev.pokemon.slice(0,3).join(", "));
  return p.join(" · ");
}
function formatKeyHourSlot(ev){
  const s=parseIsoLocal(ev.inicio);
  if(isNaN(s.getTime()))return "";
  const d=["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];
  return d[s.getDay()]+" "+s.getDate()+" · "+String(s.getHours()).padStart(2,"0")+":"+String(s.getMinutes()).padStart(2,"0");
}
function pickHeroEvent(now){
  const a=sortedActiveEvents(now).filter(x=>eventEstado(x.ev)==="confirmado");
  return a.find(x=>Boolean(x.ev.destacado)&&!isFullDayEvent(x.ev))||a.find(x=>now>=x.s&&Boolean(x.ev.destacado))||a.find(x=>!isFullDayEvent(x.ev))||null;
}
function formatHeroCountdown(sec){
  const d=String(Math.floor(sec/86400)).padStart(2,"0"),h=String(Math.floor(sec%86400/3600)).padStart(2,"0"),m=String(Math.floor(sec%3600/60)).padStart(2,"0"),s=String(sec%60).padStart(2,"0");
  return `${d}d ${h}h ${m}m ${s}s`;
}
function render(){
  if(EVENTS_STATE==="loading"){$("evs").innerHTML='<li class="mu">Cargando eventos...</li>';return;}
  if(EVENTS_STATE==="error"){$("evs").innerHTML='<li class="err-box"><p>No se pudieron cargar los eventos del calendario (<code>data/eventos.json</code>).</p><button type="button" class="btn-sm" data-retry-events="1">Reintentar</button></li>';return;}
  const now=new Date();
  LAST_EVENTS_STATE_SIG=computeEventsTemporalSignature(now);
  const parsed=EVENTS.map((ev,idx)=>({ev,idx,...eventBounds(ev)})).filter(x=>!isNaN(x.s)&&!isNaN(x.en));
  ACTIVE_EVENTS=parsed.filter(x=>x.en>now).sort((a,b)=>a.s-b.s||a.en-b.en||a.ev.titulo.localeCompare(b.ev.titulo,"es"));
  const pastEvents=parsed.filter(x=>x.en<=now).sort((a,b)=>b.en-a.en||b.s-a.s||a.ev.titulo.localeCompare(b.ev.titulo,"es"));
  const pastBtn=$("cal-toggle-past");
  if(pastBtn){pastBtn.hidden=pastEvents.length===0;pastBtn.setAttribute("aria-pressed",SHOW_PAST_EVENTS?"true":"false");pastBtn.textContent=SHOW_PAST_EVENTS?"Ocultar finalizados":`Mostrar finalizados (${pastEvents.length})`;}
  const heroBox=$("cal-hero"),heroItem=pickHeroEvent(now);
  if(heroBox){
    if(heroItem&&!SHOW_PAST_EVENTS&&(CAL_FILTER==="all"||normTipo(heroItem.ev.tipo)===CAL_FILTER)){
      const{ev,idx,s,en}=heroItem,ti=tipoInfo(ev.tipo),on=now>=s,diff=Math.max(0,Math.floor(((on?en:s)-now)/1000)),snip=evCardSnippet(ev);
      heroBox.hidden=false;
      heroBox.innerHTML=`<article class="cal-hero-card ${esc(ti.cls)}"><div class="cal-hero-top"><div class="ev-badges"><span class="ev-cat">${on?"Evento en vivo":esc(ti.label)}</span>${ev.variocolor?'<span class="ev-shiny">✦ Variocolor disponible</span>':""}${eventEstadoBadge(ev)}</div><div class="cal-hero-timer"><span class="cal-live-pill ${on?"":"is-next"}">${on?"● EN VIVO":"PRÓXIMO"}</span><span id="cal-hero-cd">${esc(formatHeroCountdown(diff))}</span></div></div><h2 class="cal-hero-title"><button type="button" class="ev-open-btn" data-ev-idx="${esc(String(idx))}">${esc(ev.titulo)}</button></h2><div class="cal-hero-meta"><span>${esc(formatEventTime(ev))}</span></div>${snip?`<p class="cal-hero-desc">${esc(snip)}</p>`: ""}<div class="cal-hero-foot"><button type="button" class="btn-sm" data-ics-idx="${esc(String(idx))}">Añadir al calendario (.ics)</button><button type="button" class="ev-more-btn" data-ev-idx="${esc(String(idx))}">Ver detalles →</button></div></article>`;
    }else{heroBox.hidden=true;heroBox.innerHTML="";}
  }
  const khBox=$("cal-key-hours");
  if(khBox){
    const keyHours=ACTIVE_EVENTS.filter(x=>["destacada","incursion","hora_incursion","max"].includes(normTipo(x.ev.tipo))&&!isFullDayEvent(x.ev)).slice(0,4);
    if(keyHours.length){
      khBox.hidden=false;
      khBox.innerHTML=`<h2>Próximas Horas Clave</h2><ul class="cal-kh-list">${keyHours.map(({ev,idx})=>`<li class="cal-kh-item"><span class="cal-kh-time">${esc(formatKeyHourSlot(ev))}</span><button type="button" class="ev-open-btn cal-kh-btn" data-ev-idx="${esc(String(idx))}">· ${esc(ev.titulo)}</button></li>`).join("")}</ul>`;
    }else{khBox.hidden=true;khBox.innerHTML="";}
  }
  const omitHeroId=heroItem&&heroBox&&!heroBox.hidden&&!SHOW_PAST_EVENTS&&CAL_FILTER==="all"&&ACTIVE_EVENTS.length>1?heroItem.idx:-1;
  const sourceList=(SHOW_PAST_EVENTS?ACTIVE_EVENTS.concat(pastEvents):ACTIVE_EVENTS).filter(x=>x.idx!==omitHeroId);
  const filtered=CAL_FILTER==="all"?sourceList:sourceList.filter(x=>normTipo(x.ev.tipo)===CAL_FILTER);
  if(!sourceList.length){$("evs").innerHTML='<li class="mu">No hay eventos vigentes ni próximos cargados.</li>';return;}
  if(!filtered.length){const fltLabel=(TIPO_META[CAL_FILTER]&&TIPO_META[CAL_FILTER].label)||CAL_FILTER;$("evs").innerHTML=`<li class="mu">No hay eventos en la categoría «${esc(fltLabel)}».</li>`;return;}
  $("evs").innerHTML=filtered.map(({ev,idx,s,en})=>{
    const ti=tipoInfo(ev.tipo),tStatus=eventTemporalStatus(s,en,now),snip=evCardSnippet(ev);
    const liveBadge=tStatus.key==="live"?'<span class="tag ok">En curso</span>':"";
    return `<li class="ev cal-card ${esc(tStatus.key)} ${esc(ti.cls)}"><div><div class="cal-card-top"><div class="ev-badges"><span class="ev-cat">${esc(ti.label)}</span>${eventEstadoBadge(ev)}${liveBadge}${ev.variocolor?'<span class="ev-shiny">✦ Variocolor</span>':""}</div></div><div class="cal-card-title"><button type="button" class="ev-open-btn" data-ev-idx="${esc(String(idx))}">${esc(ev.titulo)}</button></div><p class="cal-card-snippet">${esc(formatEventTime(ev))}${formatRevisionDate(eventRevMeta(ev).raw)?` · Rev: ${esc(formatRevisionDate(eventRevMeta(ev).raw))}`:""}${snip?` · ${esc(snip)}`: ""}</p></div><div class="cal-card-foot"><button type="button" class="btn-sm" data-ics-idx="${esc(String(idx))}" title="Descargar archivo .ics">+ Calendario (.ics)</button><button type="button" class="ev-more-btn" data-ev-idx="${esc(String(idx))}">Detalles →</button></div></li>`;
  }).join("");
}
function tick(){
  const now=new Date(),n=$("cdnote");
  const dEl=$("d");
  const cdWrap=$("cd")||(dEl&&typeof dEl.closest==="function"?dEl.closest(".cd,.countdown,.timer"):null);
  const set=(a,b,c,d)=>{if(dEl)dEl.textContent=a;if($("h"))$("h").textContent=b;if($("m"))$("m").textContent=c;if($("s"))$("s").textContent=d};
  if(EVENTS_STATE==="loading"){set("-","-","-","-");if(n)n.textContent="Cargando próximo evento...";return}
  if(EVENTS_STATE==="error"){set("-","-","-","-");if(n)n.textContent="Error al cargar los eventos.";return}
  const nx=pickHeroEvent(now);
  if(!nx){set(0,0,0,0);if(cdWrap)cdWrap.hidden=true;if(n)n.textContent="No hay próximos eventos con horario confirmado.";return}
  if(cdWrap)cdWrap.hidden=false;
  const on=now>=nx.s;
  const diff=Math.max(0,Math.floor(((on?nx.en:nx.s)-now)/1000));
  set(Math.floor(diff/86400),Math.floor(diff%86400/3600),Math.floor(diff%3600/60),diff%60);
  const heroCd=$("cal-hero-cd");
  if(heroCd)heroCd.textContent=formatHeroCountdown(diff);
  if(n)n.textContent=(on?"Evento confirmado en curso · Termina en: «":"Próximo evento confirmado: «")+nx.ev.titulo+"»"+(on?".":" ("+formatEventTime(nx.ev)+").");
}
