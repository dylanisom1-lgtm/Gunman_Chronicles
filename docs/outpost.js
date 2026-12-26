'use strict';

// Proposed assignments after the reveal. These are authored alternatives,
// separate from the observations and coordinate system in pursuit.json.
const postRoles=['Caller','Scout','Cover','Guard'];
const postStart=[[318,215],[253,319],[177,159],[110,316]];
const postPlans={
  hold:{player:[474,249],men:[null,[369,308],[254,167],null],sight:[1,3]},
  heard:{player:[598,58],men:[null,[515,125],[414,209],null],message:[1,2,3]},
  cut:{player:[598,58],men:[null,null,[254,167],null],cut:true},
  return:{player:[396,312],men:[null,[579,73],[414,209],null],stale:true},
  loss:{player:[598,58],men:[[363,275],[515,125],[333,179],null],down:2,message:[3,1,4]},
  gate:{player:[144,399],men:[[201,264],[579,73],[274,189],null],sight:[4],message:[4,1,3]}
};
const postLink='guide/outpost';
const postCaseLink=id=>postLink+'/handoff/'+id;
const postCheckLink=id=>postLink+'/tests/'+id;
const caseList=c=>c.sections.find(s=>s[3].id==='handoff')[3].cases;
const checkList=c=>c.sections.find(s=>s[3].id==='tests')[3].checks;
function postSelection(c,id){
  const cases=caseList(c);
  return cases.find(r=>r.id===id)||cases.find(r=>r.id==='heard');
}

function postPlan(item){
  const {player,men,sight=[],message=[],cut,down,stale}=postPlans[item.id];
  const pts=men.map((pt,i)=>pt||postStart[i]);
  const [source,...listeners]=message;
  const [px,py]=player;
  return `<svg class="post-plot" viewBox="0 0 690 456" role="img" aria-label="${esc(item.label)}. ${esc(item.response)}">
    <defs>
      <pattern id="op-rock" width="15" height="15" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
        <path d="M0 0V15" stroke="#ae9466" opacity=".17" stroke-width="4"/>
      </pattern>
      <pattern id="op-plank" width="17" height="92" patternUnits="userSpaceOnUse">
        <rect width="17" height="92" fill="#55442e"/><path d="M0 0V92M0 10H17" stroke="#251f18" stroke-width="2"/>
      </pattern>
      <pattern id="op-grid" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M0 38V0H38" stroke="#fff2ce" opacity=".06" stroke-width="2"/></pattern>
      <marker id="op-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0 0L6 3.5 0 7Z" fill="#ffbc64"/></marker>
    </defs>
    <rect width="690" height="456" fill="#191b17"/><rect width="690" height="456" fill="url(#op-rock)"/>
    <path d="M690 18H488L458 70 456 137 394 140 345 83 228 62 98 84 24 148 14 248 57 320 30 390V456H204L213 378 285 353H448L482 311V278H641L691 249" fill="#383326" stroke="#a58a5b" stroke-width="3"/>
    <path d="M3 126L87 62 231 36 362 61 407 116 428 112 434 58 461 4M12 327L2 347M689 281L642 303H505L490 349 446 380 298 377 242 400 231 456" stroke="#796144" stroke-width="3"/>
    <path d="M555 111L634 104 661 151 639 183 566 169 545 141Z" fill="#1f201b" stroke="#9f8563" stroke-width="3"/>
    <path d="M572 121L622 119 642 148 628 164 578 155Z" fill="url(#op-rock)" stroke="#69583b" stroke-width="2"/>
    <path d="M204 263H353V198H482V311L448 353H285L204 379Z" fill="url(#op-plank)" stroke="#a98e62" stroke-width="2"/>
    <path d="M482 277V312L448 353H402M354 353H285" stroke="#ddc08e" stroke-width="6"/>
    <path d="M354 353H402V398Q359 398 354 353" stroke="#ddc08e" stroke-dasharray="5 6" stroke-width="2"/>
    <g stroke="#92744b" stroke-width="3" fill="#211e18">
      <path d="M215 179H239V227H215Z M282 169H302V200H282Z M343 292H355V329H343Z M436 180H452V212H436Z M353 268H433V283H353Z"/>
      <rect x="90" y="224" width="85" height="52" fill="#363d2a" stroke="#91a376"/>
      <path d="M93 227L171 273M171 227L93 273" stroke="#738665"/>
      <path d="M56 262H90V296H56Z M56 262L90 296M56 296L90 262"/>
    </g>
    <rect width="690" height="456" fill="url(#op-grid)"/>
    <g fill="#e3cba1" font-size="22">
      <text x="49" y="42">OUTPOST ONE</text>
      <text x="301" y="116" text-anchor="middle">YARD</text>
      <text x="85" y="205">FREIGHT</text>
      <text x="58" y="428">GATE</text>
      <text x="408" y="63" text-anchor="end">BEND</text>
      <path d="M421 55H478L497 85" fill="none" stroke="#cab18b" stroke-width="2"/>
      <text x="556" y="359">PORCH</text>
      <path d="M547 352L485 328 447 298" fill="none" stroke="#cab18b" stroke-width="2"/>
      <text x="549" y="426" font-size="18" fill="#b3ac99">SCHEMATIC</text>
    </g>
    ${sight.map(i=>`<path d="M${pts[i-1]}L${player}" stroke="#8ce2cc" stroke-width="4"/>`).join('')}
    ${listeners.map(i=>`<path d="M${pts[source-1]}Q${(pts[source-1][0]+pts[i-1][0])/2-12} ${(pts[source-1][1]+pts[i-1][1])/2+(item.id==='heard'&&i===3?72:-46)} ${pts[i-1]}" stroke="#eadac2" stroke-width="3" stroke-dasharray="6 7"/>`).join('')}
    ${cut?`<path d="M306 235L291 258" stroke="#efc3a8" stroke-width="3" stroke-dasharray="5 4"/><path d="M274 257L293 276M274 276L293 257" stroke="#ff9a79" stroke-width="5"/>`:''}
    ${stale?`<circle cx="501" cy="91" r="26" stroke="#ffba63" stroke-dasharray="5 5" stroke-width="3"/><text x="501" y="100" text-anchor="middle" font-size="28" fill="#ffba63">?</text>`:''}
    ${men.map((point,i)=>{
      if(!point||i+1===down)return '';
      const [x,y]=postStart[i];
      const route=i===1&&point[1]<180?[[318,268],[443,248],[500,174],[510,94]].slice(0,point[0]>550?4:3):
        i===2&&point[0]>310?[[272,143],[321,159]]:[];
      const [a,b]=route.at(-1)||[x,y];
      const angle=Math.atan2(point[1]-b,point[0]-a);
      const end=[point[0]-Math.cos(angle)*32,point[1]-Math.sin(angle)*32];
      return `<circle cx="${x}" cy="${y}" r="7" stroke="#edb45f" stroke-width="2"/>
        <polyline points="${[[x,y],...route,end].join(' ')}" stroke="#ffbc64" stroke-width="4" stroke-linejoin="round" marker-end="url(#op-arrow)"/>`;
    }).join('')}
    ${pts.map(([x,y],i)=>`<g transform="translate(${x} ${y})">
      <circle r="23" fill="${down===i+1?'#673127':'#241f17'}" stroke="${down===i+1?'#ff9b78':'#ffc67a'}" stroke-width="3"/>
      <text y="10" font-size="30" text-anchor="middle" fill="#ffe3b1">${down===i+1?'×':i+1}</text></g>`).join('')}
    <g transform="translate(${px} ${py})"><circle r="19" fill="#152e26" stroke="#8de2ca" stroke-width="3"/>
      <path d="M0-12L12 0 0 12-12 0Z" fill="#97ecd5"/></g>
  </svg>`;
}

function caseCopy(item){
  return `<div class="post-copy">
    <h4>${esc(item.title)}</h4>
    <blockquote>${esc(item.voice)}</blockquote>
    <p>${esc(item.setup)}</p>
    <p>${esc(item.response)}</p>
    <dl><dt>What gives it away</dt><dd>${esc(item.cue)}</dd>
    <dt>Your opening</dt><dd>${esc(item.choice)}</dd></dl>
    <a class="study-link" href="#${postCheckLink(item.test)}">See test ${item.test} ↓</a>
  </div>`;
}

function caseView(item){
  return `<figure>
    ${postPlan(item)}
    <figcaption>
      <div class="post-roster">${postRoles.map((role,i)=>`<span><b>${i+1}</b> ${role}</span>`).join('')}</div>
      <div class="post-legend"><span>◆ You</span><span>→ Move</span>
        ${item.id==='cut'?'<span>× Call cut</span>':item.id==='return'?'<span>? Last report</span>':(postPlans[item.id].message?'<span>┄ Report</span>':'')}
        ${postPlans[item.id].sight?'<span>━ Sight</span>':''}${item.id==='loss'?'<span>× Down</span>':''}
      </div>
    </figcaption>
  </figure>${caseCopy(item)}`;
}

function testRow([name,setup,pass],i,cases,selected){
  const id=folio(i),example=cases.find(item=>item.test===id);
  return `<div class="post-test ${selected===id?'chosen':''}" id="case-${id}" tabindex="-1">
    <div class="line"><h4><span>${id}</span> ${esc(name)}</h4>
      <button class="plain-tool" aria-label="Copy link to test ${id}" data-share="${postCheckLink(id)}">${icon('link')}</button></div>
    <div class="post-pair"><div><span class="minor">Set up</span><p>${esc(setup)}</p></div>
      <div><span class="minor">Pass when</span><p>${esc(pass)}</p></div></div>
    ${example?`<a class="back-chapter" href="#${postCaseLink(example.id)}">↑ See the plan · ${esc(example.label)}</a>`:''}
  </div>`;
}

function postSection(c,s,selection,marker){
  const [state,title,body,extra]=s;
  const cases=caseList(c);
  const notes=extra.cases?`<div class="post-options" role="group" aria-label="Choose a situation">
      ${cases.map(t=>`<button data-situation="${t.id}" aria-pressed="${t.id===selection.id}">${esc(t.label)}</button>`).join('')}
    </div>
    <div class="post-compare" aria-live="polite" aria-atomic="true">${caseView(selection)}</div>
    <div class="post-print">${cases.map(caseCopy).join('')}</div>
    <p class="post-note">Each diagram shows a proposed response after the reveal. Numbers identify the men. Arrows show moves. Dotted lines connect a speaker and the listeners who received his report. <a href="#${trialRoute}">Compare the eight measured runs →</a></p>`:
    extra.checks?extra.checks.map((test,i)=>testRow(test,i,cases,marker)).join(''):
    fieldNotes(extra,c.id);
  const link=extra.cases?postCaseLink(selection.id):postLink+'/'+extra.id;
  return `<section class="passage post-section" id="${extra.id}" tabindex="-1">
    <div class="line">${tag(state)}<button class="plain-tool" aria-label="Copy link to ${esc(title)}" data-share="${link}">${icon('link')}</button></div>
    <h3>${esc(title)}</h3><p>${esc(body)}</p>
    ${notes}
    ${extra.id==='evidence'?`<div class="actions">
      <a class="study-link" href="#${ambushRoute}">Check the sightlines →</a>
      <a class="study-link" href="#${trialRoute}">Compare the pursuit runs →</a></div>`:''}
    ${extra.id==='roles'?'<a class="study-link" href="#guide/concepts/bandit">See the bandit concept →</a>':''}
    <a class="back-chapter" href="#${postLink}">↑ Specification index</a>
  </section>`;
}

function outpostView(c,section,marker){
  const selection=postSelection(c,section==='handoff'?marker:null);
  return `<article class="post-spec">
    ${studyHeader(c,'')}
    <div class="post-meta"><span>OP-01 · Encounter specification</span><a href="#guide/architecture/signal-bend">Two-bandit trial →</a></div>
    <p class="post-lead">${esc(c.lead)}</p>
    <div class="jump-list" role="navigation" aria-label="Specification index">
      ${c.sections.map(([,,,extra])=>`<a href="#${postLink}/${extra.id}" ${section===extra.id?'aria-current="location"':''}>${esc(extra.label)}</a>`).join('')}
    </div>
    ${c.sections.map(s=>postSection(c,s,selection,section==='tests'?marker:null)).join('')}
    ${studyEnd(c,['architecture','ai','choreography','play','crossing'])}
  </article>`;
}

function bindOutpost(c){
  const root=$('.post-spec');
  const controls=root.querySelectorAll('[data-situation]');
  for(const button of controls)button.onclick=()=>{
    const item=postSelection(c,button.dataset.situation);
    for(const b of controls)b.setAttribute('aria-pressed',b===button);
    root.querySelector('.post-compare').innerHTML=caseView(item);
    root.querySelector('#handoff button[data-share]').dataset.share=postCaseLink(item.id);
    for(const a of root.querySelectorAll('.jump-list a')){
      if(a.hash==='#'+postLink+'/handoff')a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
    history.replaceState(null,'','#'+postCaseLink(item.id));
  };
}

function outpostSearch(c){
  return [
    ...caseList(c).map(s=>({title:s.title,kind:'OP-01 · '+s.label,
      text:[s.label,s.voice,s.setup,s.response,s.cue,s.choice].join(' '),url:postCaseLink(s.id)})),
    ...checkList(c).map(([title,setup,pass],i)=>({title,kind:'OP-01 · Test '+folio(i),
      text:setup+' '+pass,url:postCheckLink(folio(i))}))
  ];
}
