'use strict';

// The full-width illustrations share chapter data, search, print and deep links with the reader.
const letter=i=>String.fromCharCode(97+i);
const folio=i=>String(i+1).padStart(2,'0');
const conceptPath=(id,original=false)=>'./assets/studies/'+id+(original?'-original.jpg':'-concept.webp');
const thumbPath=id=>'./assets/studies/'+id+'-thumb.webp';
function studyLinks(id){
  const links={
    icnus:['choreography','outpost','alliance','concepts'],frontier:['concepts'],ai:['architecture','outpost','alliance'],
    alliance:['architecture','outpost'],production:['architecture'],
    original:['choreography','alliance'],scope:['concepts']
  }[id]||[];
  if(!links.length)return '';
  return `<div class="related">${links.map(getChapter).map(c=>`<a href="#guide/${c.id}">${icon(c.icon)}${esc(c.title)} →</a>`).join('')}</div>`;
}
function studyHeader(c,kicker){
  return `<div class="pagehead study-head"><div>
    <a class="kicker" href="#guide">Design guide</a><h1>${esc(c.title)}</h1></div>
    <div class="study-tools"><span class="minor">${esc(kicker)}</span>${tools()}</div></div>`;
}
function studyEnd(c,links){
  return `<div class="related">${links.map(getChapter).map(ch=>`<a href="#guide/${ch.id}">${icon(ch.icon)}${esc(ch.title)}</a>`).join('')}
    ${phaseLink(getTask(c.milestone))}</div>
    <div class="article-foot"><a class="action" href="#milestones/${c.milestone}">${icon('flag')}${esc(getTask(c.milestone).title)}</a>${discussion(c.title,'guide/'+c.id)}</div>`;
}

function comparison(section,value){
  const [,title,,{id,alt,detail}]=section;
  return `<div class="wipe" style="--split:${value}%">
      <img src="${conceptPath(id)}" width="1232" height="928" fetchpriority="high" alt="Concept art. ${esc(alt)}. ${esc(detail)}">
      <img class="before" src="${conceptPath(id,true)}" fetchpriority="high" alt="Original screenshot. ${esc(alt)}.">
      <div class="wipe-labels" aria-hidden="true"><span>Original</span><span>Concept art</span></div>
      <span class="split-rule" aria-hidden="true"><b>‹ ›</b></span>
      <input type="range" min="0" max="100" step="1" value="${value}" aria-label="Share of original screenshot for ${esc(title)}">
    </div>
    <div class="wipe-bar">
      <div role="group" aria-label="Comparison position">
        <button data-split="100">Original</button><button data-split="50">Split</button><button data-split="0">Concept</button>
      </div>
      <button class="enlarge action" aria-haspopup="dialog" aria-label="Enlarge comparison" title="Enlarge comparison"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3H3v6M15 3h6v6M3 15v6h6m6 0h6v-6"/></svg><span>Enlarge</span></button>
    </div>`;
}
function bindComparison(root,section){
  const input=root.querySelector('input');
  const update=v=>{
    input.value=v;
    const pct=Number(input.value);
    input.setAttribute('aria-valuetext',pct+'% original, '+(100-pct)+'% concept art');
    root.querySelector('.wipe').style.setProperty('--split',pct+'%');
    root.querySelector('.split-rule').hidden=pct===100||pct===0;
    root.querySelector('.wipe-labels span:first-child').hidden=pct<30;
    root.querySelector('.wipe-labels span:last-child').hidden=pct>67;
    for(const b of root.querySelectorAll('[data-split]'))b.setAttribute('aria-pressed',b.dataset.split===input.value);
  };
  input.oninput=()=>update(input.value);
  for(const b of root.querySelectorAll('[data-split]'))b.onclick=()=>update(b.dataset.split);
  update(input.value);
  const zoom=root.querySelector('.enlarge');
  if(root.tagName==='DIALOG'){
    zoom.innerHTML=`${icon('close')}Close`;
    zoom.setAttribute('aria-label','Close comparison');
    zoom.title='Close comparison';
    zoom.removeAttribute('aria-haspopup');
    zoom.onclick=()=>root.close();
  }else zoom.onclick=()=>{
    const dialog=document.createElement('dialog');
    dialog.className='light-table';
    dialog.setAttribute('aria-label',section[1]+' comparison');
    dialog.innerHTML=comparison(section,input.value);
    document.body.append(dialog);
    bindComparison(dialog,section);
    dialog.onclose=()=>{
      update(dialog.querySelector('input').value);
      dialog.remove();
    };
    dialog.showModal();
  };
}
function conceptsView(c,key){
  const n=Math.max(0,c.sections.findIndex(s=>s[3].id===key));
  return studyHeader(c,'Six visual studies')+`
    <article class="art-book" data-initial="${n}">
      <div class="art-frame"></div>
      <div class="art-notes">
        <div class="line"><span class="minor">Choose a scene</span><span class="art-count"></span></div>
        <div class="plates">${c.sections.map((s,i)=>`<button data-plate="${i}" aria-label="${esc(s[1])}">
          <img src="${thumbPath(s[3].id)}" width="300" height="226" alt="" fetchpriority="low">
          <span>${esc(s[3].label)}</span></button>`).join('')}</div>
        <div id="art-caption" aria-live="polite"></div>
      </div>
      <p class="wipe-hint">Drag the divider or use the arrow keys to compare. Each pair shows an original game screenshot and AI-generated concept art. Framing and poses vary.</p>
    </article>
    <section class="study-note">${tag('Confirmed')}<h2>The toybox silhouette</h2>
      <p>${esc(getChapter('frontier').sections.find(s=>sectionId(s)==='what-to-sharpen')[2])}</p></section>`+
    studyEnd(c,['frontier','choreography','icnus']);
}
function bindConcepts(){
  const sections=getChapter('concepts').sections;
  const frame=$('.art-frame');
  function choose(i,change){
    const section=sections[i], [,title,body,extra]=section;
    if(change)history.replaceState(null,'','#guide/concepts/'+extra.id);
    document.title=title+' · Concept art · Gunman Chronicles';
    for(const b of $$('[data-plate]'))b.setAttribute('aria-pressed',Number(b.dataset.plate)===i);
    $('.art-count').textContent=folio(i)+' / '+String(sections.length).padStart(2,'0');
    frame.innerHTML=comparison(section,50);
    bindComparison(frame,section);
    $('#art-caption').innerHTML=`<h2>${esc(title)}</h2><p>${esc(body)}</p>
      ${extra.study?`<a href="#guide/choreography/${extra.study}" class="back-chapter">${icon('map')}${esc(extra.link)} →</a>`:''}`;
  }
  for(const b of $$('[data-plate]'))b.onclick=()=>choose(Number(b.dataset.plate),true);
  choose(Number($('.art-book').dataset.initial),false);
}

// A marker is the center of an input or subject. Leader lines displace labels for legibility.
const move=point=>`translate(${point.join(' ')})`;
function surveyPlot(plan,index){
  const scene=plan.events[index];
  const n=atlas.indexOf(plan);
  const leader=(at,pin)=>String(at)===String(pin)?'':`<path d="M${at}L${pin}" stroke="#160f0a" stroke-width="4"/><path d="M${at}L${pin}" stroke="#fce1af" stroke-width="1.6"/><circle cx="${at[0]}" cy="${at[1]}" r="4" fill="#ffe7c0" stroke="#120f0b"/>`;
  const flight=scene.track;
  const ink=['#32291f','#62432d','#875936','#b2804e'];
  const rims=['#725238','#bd8751','#d5a26a','#efc68b'];
  return `<svg class="survey-plot" viewBox="0 0 660 522" role="img" aria-label="${esc(plan.name)} overhead survey. ${esc(scene.title)} selected. Use the named buttons to choose another scene.">
    <defs>
      <pattern id="grid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M0 44V0H44" stroke="#efd8ae" stroke-opacity=".17" stroke-width="1"/></pattern>
      <pattern id="hatch" width="8" height="8" patternTransform="rotate(38)" patternUnits="userSpaceOnUse"><path d="M0 0V8" stroke="#231809" stroke-width="2" opacity=".24"/></pattern>
      <marker id="course" orient="auto" markerWidth="5" markerHeight="5" refX="3" refY="2.5"><path d="M0 0L5 2.5 0 5Z" fill="#82f9eb"/></marker>
    </defs>
    <rect width="660" height="522" fill="#151916"/>
    ${plan.bands.map((d,i)=>`<path d="${d}" fill-rule="evenodd" fill="${ink[i]}" stroke="${rims[i]}" stroke-width="1.6"/>${i===3?`<path d="${d}" fill-rule="evenodd" fill="url(#hatch)"/>`:''}`).join('')}
    <rect width="660" height="522" fill="url(#grid)"/>
    <path d="M16 32V16H32M628 16H644V32M16 490V506H32M628 506H644V490" stroke="#c7b292" opacity=".65"/>
    ${plan.portals.map(({at,label},i)=>`<g>${leader(at,label)}<g transform="${move(label)}">
      <rect x="-18" y="-18" width="36" height="36" rx="5" fill="#181d17" stroke="#fcf4d9" stroke-width="2"/>
      <path d="${i?'M-7 11V-11L9-6 -7 0':'M-10 0H10M2-8L10 0 2 8'}" stroke="#fcf4d9" stroke-width="3"/></g></g>`).join('')}
    ${scene.targets.map(t=>`<path d="M${scene.at}L${t}" stroke="#93e3dd" stroke-dasharray="3 6" stroke-width="1.8"/>`).join('')}
    ${flight.length?`<polyline points="${flight.join(' ')}" stroke="#101814" stroke-width="6"/>
      <polyline points="${flight.join(' ')}" stroke="#82f9eb" stroke-dasharray="7 5" stroke-width="3" marker-end="url(#course)"/>
      ${flight.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i?3:6}" stroke="#192221" fill="#9efdf2"/>`).join('')}`:''}
    ${plan.events.map(({at,pin,title},i)=>`<g data-scene="${i}" class="survey-pin">
      <title>${esc(title)}</title>${leader(at,pin)}
      <g transform="${move(pin)}">
        <circle r="24" fill="#221c13" stroke="#1c1713" stroke-width="2"/>
        <circle r="21" fill="${i===index?'#ffbb64':'#181c18'}" stroke="${i===index?'#ffdfa2':'#fad8a1'}" stroke-width="2"/>
        <text y="8.5" text-anchor="middle" fill="${i===index?'#251709':'#ffe7bd'}">${letter(i).toUpperCase()}</text>
      </g></g>`).join('')}
    ${scene.targets.map(t=>`<path d="M0-8L8 0 0 8-8 0Z" transform="${move(t)}" stroke="#122920" fill="#8cf8e5" stroke-width="2"/>`).join('')}
    </svg>
    <figcaption class="chart-key"><span>→ From ${esc(atlas[n-1]?.name||'cinematic')}</span><span>⚐ To ${esc(atlas[n+1]?.name||'facility')}</span>${scene.targets.length?`<span class="teal">◆ ${esc(scene.targetsLabel)}</span>`:''}
    ${flight.length?'<span class="teal">┄ Scripted path</span>':''}</figcaption>`;
}

// Use tenths for the ambush. Two signals share one instant, so sort the union of their offsets.
function trapBeats(trap){
  const at=new Map();
  for(const [field,name] of [['door','Door'],['actor','Bandit']]){
    for(const gate of trap.gates){
      const t=gate[field];
      if(!at.has(t))at.set(t,[]);
      at.get(t).push(name+' '+gate.id);
    }
  }
  return [...at].sort(([a],[b])=>a-b).map(([t,names])=>[(t/10).toFixed(1)+' s',names.join(' + '),t]);
}
function yardPlot({strip,gates},t){
  const [x,y,w,h]=strip;
  const outline=([a,b,c,d])=>`x="${a}" y="${b}" width="${c}" height="${d}"`;
  const active=t>=0;
  return `<svg class="deck-plot" viewBox="-35 0 600 580" role="img" aria-label="Outpost One trap layout. ${active?gates.filter(g=>g.door<=t).length+' door cues, '+gates.filter(g=>g.actor<=t).length+' bandit cues.':'Before crossing.'}">
    <defs>
      <pattern id="yard-sand" width="79" height="71" patternUnits="userSpaceOnUse">
        <path d="M7 16h2m41 8h1M44 46l2 -1M9 58h1M68 60h2" stroke="#c2aa85" opacity=".2" stroke-width="2"/>
        <path d="M24 5l4 1M22 33h2M60 11h2M35 57h3" stroke="#0e0e0c" opacity=".4" stroke-width="2"/>
      </pattern>
      <pattern id="stripe" width="14" height="14" patternTransform="rotate(45)" patternUnits="userSpaceOnUse"><path d="M0 0V14" stroke="#f4ab5b" stroke-width="10"/></pattern>
    </defs>
    <rect x="-35" width="600" height="580" fill="#302a21"/>
    <rect x="-35" width="600" height="580" fill="url(#yard-sand)"/>
    <path d="M-13 47V22H12M518 22H543V47M-13 533V558H12M518 558H543V533" stroke="#b59e7c" opacity=".7"/>
    <rect ${outline(strip)} fill="url(#stripe)" opacity="${active ? .83 : .3}" stroke="#ffbc74"/>
    <path d="M${x+w+5} ${y+19}h34" stroke="#f4ab5b" stroke-width="2"/>
    <text x="${x+w+46}" y="${y+26}" fill="#ffbc74">TRIGGER</text>
    <text x="10" y="63" fill="#d9c4a2">YARD PLAN</text>
    <text x="10" y="97" class="deck-time" fill="#ffce87">${active?(t/10).toFixed(1)+' s':'Before'}</text>
    ${gates.map(({id,door,actor,box,start,end})=>{
      const hit=door<=t, sent=actor<=t;
      const now=door===t||actor===t;
      const [bx,by,bw,bh]=box, [sx,sy]=start,[ex,ey]=end;
      const right=id===4, tx=right?bx+bw+16:bx-14;
      const shade=sent?'#8af0db':hit?'#ffbd70':'#c4bba8';
      return `<g>
        ${now?`<rect x="${bx-7}" y="${by-7}" width="${bw+14}" height="${bh+14}" fill="none" stroke="${shade}" stroke-width="2"/>`:''}
        <rect ${outline(box)} fill="${hit?'#141916':'#564a37'}" stroke="${hit?'#ffbc6b':'#aaa18c'}" stroke-width="3" rx="1"/>
        ${hit?'':`<path d="M${bx+5} ${by+6}l${bw-10} ${bh-12}M${bx+5} ${by+bh-6}l${bw-10} -${bh-12}" stroke="#b9af93" stroke-width="3"/>`}
        <text x="${tx}" y="${by+bh/2+8}" fill="${shade}" text-anchor="${right?'start':'end'}">DOOR ${id}</text>
        <g opacity="${sent?1:.38}">
          <path d="M${start}L${end}" stroke="#8af0db" stroke-dasharray="4 6" stroke-width="3"/>
          <circle cx="${sx}" cy="${sy}" r="8" fill="${sent?'#8af0db':'#2c3630'}" stroke="#8af0db" stroke-width="3"/>
          <path transform="translate(${ex} ${ey}) scale(1 ${ey>sy?-1:1})" d="M0-9L9 8 0 4-9 8Z" stroke="#8af0db" fill="${sent?'#8af0db':'#141916'}"/>
        </g>
      </g>`;
    }).join('')}
    <g transform="translate(381 ${y+h-31})"><path d="M90 0H-63M-48-12L-63 0 -48 12M75-12L90 0 75 12" stroke="#ffc274" stroke-width="3"/>
      <text x="0" y="-18" fill="#ffce87">CROSSING</text></g>
    </svg>`;
}
function trapStudy(){
  return `<div id="detail">
    <div id="deck"></div>
    <div class="chart-key"><span class="brass">□ Door cue</span><span class="teal">● Bandit cue</span><span>▲ Next mark</span></div>
    <div class="scrub">
      <div><button class="action" data-step="-1" aria-label="Previous cue">←</button>
      <input id="trap-time" type="range" min="-1" max="9" value="4" step="1" aria-label="Tenths of a second after crossing the trigger">
      <button class="action" data-step="1" aria-label="Next cue">→</button></div>
      <output for="trap-time" aria-live="polite"></output>
    </div>
  </div>`;
}
function startClock(scene){
  const slider=$('#trap-time'),times=trapBeats(scene.trap);
  const steps=[-1,...times.map(row=>row[2])];
  const setTime=t=>{
    slider.value=t;
    const tick=times.find(row=>row[2]===t);
    const text=t<0?'Before crossing the trigger':(t/10).toFixed(1)+' s · '+(tick?tick[1]:'No new cue');
    slider.setAttribute('aria-valuetext',text);
    $('#deck').innerHTML=yardPlot(scene.trap,t);
    $('.scrub output').textContent=text;
    for(const b of $$('[data-time]')){
      b.classList.toggle('sent',Number(b.dataset.time)<=t);
      b.setAttribute('aria-pressed',Number(b.dataset.time)===t);
    }
    for(const b of $$('[data-step]')){
      const d=Number(b.dataset.step);
      const next=(d>0?steps:steps.slice().reverse()).find(n=>d*(n-t)>0);
      b.disabled=next===undefined;
      b.onclick=()=>setTime(next);
    }
  };
  slider.oninput=()=>setTime(Number(slider.value));
  for(const b of $$('[data-time]'))b.onclick=()=>setTime(Number(b.dataset.time));
  setTime(Number(slider.value));
}
function choreographyView(c,section,marker){
  const plan=atlas.find(p=>p.id===section)||atlas.find(p=>p.id==='west4a');
  const n=atlas.indexOf(plan),title=folio(n)+' · '+plan.name;
  const i=plan.events.findIndex((_,j)=>letter(j)===marker);
  const turn=d=>{
    const other=atlas[n+d];
    return other?`<a class="action" aria-label="${d<0?'Previous':'Next'} map, ${esc(other.name)}" title="${esc(other.name)}" href="#guide/choreography/${other.id}">${d<0?'←':'→'}</a>`:
      `<button class="action" disabled aria-label="${d<0?'First map':'Last map'}">${d<0?'←':'→'}</button>`;
  };
  return studyHeader(c,atlas.length+' maps  /  '+atlas.reduce((sum,p)=>sum+p.events.length,0)+' sequences')+`
    <article class="atlas" data-plan="${n}" data-initial="${i<0?plan.focus:i}">
      <div class="location-line">
        <div class="turn">${turn(-1)}
          <label class="selector"><span class="sr">Icnus map</span>
            <select id="choose-map">${options(atlas.map((p,j)=>[p.id,folio(j)+' · '+p.name]),plan.id)}</select>${icon('more')}
          </label>${turn(1)}
        </div>
        <p>${esc(plan.question)}</p>
        <a class="back-chapter" href="#guide/icnus/${plan.id}">${icon('book')}Field notes</a>
      </div>
      <div class="scene-list" role="group" aria-label="${esc(title)} sequences">${plan.events.map((e,j)=>`<button data-place="${j}"><b>${letter(j).toUpperCase()}</b>${esc(e.title)}</button>`).join('')}</div>
      <div class="stage">
        <figure id="map-sheet"></figure>
        <section id="scene-notes" aria-live="polite"></section>
      </div>
      <div id="ambush-study"></div>
    </article>
    <section class="methodology">${c.sections.map(s=>`<details class="study-note" id="${sectionId(s)}" ${section===sectionId(s)?'open':''}><summary>${esc(s[1])}</summary>${tag(s[0])}<p>${esc(s[2])}</p></details>`).join('')}</section>`+
    studyEnd(c,['icnus','concepts','ai']);
}
function scriptNotes(plan,i){
  const e=plan.events[i], isTrap=!!e.trap;
  const beats=isTrap?trapBeats(e.trap):e.beats;
  const art=getChapter('concepts').sections.find(s=>s[3].id===plan.art);
  return `<div class="line"><span class="minor">${esc(plan.id)} / ${letter(i).toUpperCase()}</span>${tag('Evidence')}</div>
    <h2>${esc(e.title)}</h2><p>${esc(e.summary)}</p>
    ${isTrap?`<div class="actions"><a class="back-chapter" href="#${ambushRoute}">Try the sightlines ↓</a>
    <a class="back-chapter" href="#${trialRoute}">Compare eight runs ↓</a></div>
    <div class="timesteps" role="group" aria-label="Jump to a scheduled cue">
      <button data-time="-1"><span>Before</span>Approach the strip</button>
      ${beats.map(([time,what,t])=>`<button data-time="${t}"><span>${time}</span>${esc(what)}</button>`).join('')}
    </div><p class="study-small">Each arrow joins a pit to the bandit’s next scripted position. The clock shows when the script sends each cue. The pursuit study below follows the squad after the climb.</p>`:
    `<ol class="sequence">${beats.map(([time,what])=>`<li><strong>${esc(time)}</strong><p>${esc(what)}</p></li>`).join('')}</ol>`}
    <div class="test-box"><strong>Check in play</strong><p>${esc(e.test)}</p></div>
    ${art?`<a class="study-art" href="#guide/concepts/${art[3].id}"><img loading="lazy" width="72" height="54" alt="" src="${thumbPath(art[3].id)}">
      <span><small class="minor">Related concept art</small>${esc(art[1])} →</span></a>`:''}`;
}
function bindChoreography(){
  const root=$('.atlas'),plan=atlas[Number(root.dataset.plan)];
  $('#choose-map').onchange=e=>location.hash='guide/choreography/'+e.target.value;
  function choose(i,change){
    const scene=plan.events[i];
    if(change)history.replaceState(null,'','#guide/choreography/'+plan.id+'/'+letter(i));
    document.title=scene.title+' · '+plan.name+' · Icnus';
    for(const b of $$('[data-place]'))b.setAttribute('aria-pressed',Number(b.dataset.place)===i);
    $('#map-sheet').innerHTML=`<div class="plate-head"><span class="minor">${esc(plan.name)}</span>
        ${scene.trap?`<div class="display-tabs" role="group" aria-label="Diagram">
        <button data-layer="survey">Map</button><button data-layer="detail">Trapdoors</button></div>`:'<span class="minor">Overhead</span>'}</div>
      <div id="survey">${surveyPlot(plan,i)}
      <p class="study-small">Choose a letter to explore a scene. Pale contours show higher surfaces. The order of play depends on how you approach each location.</p></div>
      ${scene.trap?trapStudy():''}`;
    $('#scene-notes').innerHTML=scriptNotes(plan,i);
    $('#ambush-study').replaceChildren();
    for(const pin of $$('[data-scene]'))pin.onclick=()=>choose(Number(pin.dataset.scene),true);
    if(scene.trap){
      startClock(scene);
      mountAmbush($('#ambush-study'),scene.trap);
      const layer=name=>{
        $('#survey').hidden=name!=='survey';
        $('#detail').hidden=name!=='detail';
        for(const b of $$('[data-layer]'))b.setAttribute('aria-pressed',b.dataset.layer===name);
      };
      for(const b of $$('[data-layer]'))b.onclick=()=>layer(b.dataset.layer);
      for(const b of $$('[data-time]'))b.addEventListener('click',()=>layer('detail'));
      layer('detail');
    }
  }
  for(const b of $$('[data-place]'))b.onclick=()=>choose(Number(b.dataset.place),true);
  choose(Number(root.dataset.initial),false);
}
