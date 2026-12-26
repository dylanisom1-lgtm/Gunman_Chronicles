'use strict';

// AI-01. Worked examples of the design rules, independent of the gameplay observations.
const aiRoute='guide/architecture';
const aiExamples=c=>c.sections.find(s=>s[3].examples)[3].examples;
const aiChecks=c=>c.sections.find(s=>s[3].specTests)[3].specTests;
const aiTraceLink=(item,bits)=>aiRoute+'/trace/'+item.id+'-'+bits;
function aiLinkedTest(item,bits){
  return item.id==='bridge'&&bits[2]==='1'?'reload':item.test;
}
function aiExampleState(c,marker){
  const examples=aiExamples(c);
  const item=examples.find(e=>marker===e.id||marker?.startsWith(e.id+'-'))||examples[0];
  const suffix=marker?.slice(item.id.length+1);
  const bits=marker===item.id+'-'+suffix && /^[01]{3}$/.test(suffix)?suffix:item.initial;
  return {item,bits};
}

// Each result includes an observable cue and a checkable outcome for the selected inputs.
function aiBridge(granted,cut,reloaded){
  const committed=granted&&!cut;
  const status=!granted?'Declined':cut?'Canceled':'Completed';
  const restore=reloaded?(granted?'Restore the same request with 3 s left.':'Restore the refusal. There is no pending read.'):'The session continues without a reload.';
  return {title:status+' · '+(committed?'one record':'no record'),committed,
    steps:[
      ['0 s',granted?'You authorize one read of this panel. Its six-second timer starts.':'You refuse. She closes the request without starting a timer.'],
      ['3 s',restore],
      ['6 s',cut?(granted?'Disconnect wins the tie. Discard the partial result and invalidate the grant.':'The panel disconnects. There was no grant to spend.'):committed?'The same panel is still connected. Save the record and consume the grant together.':'The link remains live. She has no authority to read the record.']
    ],
    cue:committed?'One confirmation tone. Later she recognizes the freight code and offers a shortcut, giving away her interest in the shipment.':granted?'The lamp goes dark. You can still cross. Without a fresh read she needs you to check the manifest at the fortress.':'“Then we move.” She still warns you of danger. Later she needs you to inspect the manifest because she never learned the freight code.'};
}
function aiIncident(aimed,delivered,peace){
  const defensive=aimed&&!peace, restricted=aimed&&delivered;
  return {title:(defensive?'Local defense':peace?'Stand-down':'Warning')+' · '+(restricted?'favors paused':'help available'),defensive,restricted,
    steps:[
      ['Unit',aimed?'It sees fresh aim and a second strike after its warning. Only this Rustbit may defend itself.':'It takes cover and warns. A single hit leaves intent uncertain.'],
      ['Core',!delivered?'No report reaches her. She cannot react to the incident.':restricted?'She receives evidence of the second attack. Optional help pauses until a peaceful reconnection.':'She hears about the graze. She has no evidence of a second attack.'],
      ['After',peace?'It saw the weapon lower. Four quiet seconds later it stands down. The core has not reconnected.':defensive?'With a visible threat and a clear lane the struck unit can return fire.':'It stays wary. No new evidence permits retaliation.']
    ],
    cue:(peace?'A steady lamp signals local recovery.':defensive?'One weapon comes up.':'The machine backs away.')+' The repair drone continues its work. Urgent warnings remain available.'};
}
function aiCall(audible,cut,supported){
  const received=audible&&!cut, dispatched=received&&supported;
  return {title:dispatched?'One scout checks the bend':received?'Report heard · scout holds':'No landmark · scout holds',received,dispatched,
    steps:[
      ['0 s','The caller freezes his last sighting. He starts the warning. The scout cannot see the turn.'],
      ['0.8 s',!audible?'The scout was outside voice range. He receives nothing.':cut?'The caller flinched at 0.5 s. The scout heard a fragment without a destination.':'The scout learns the bend, direction and original observation time. He still cannot aim at you.'],
      ['1.8 s',dispatched?'The scout answers within one second and claims the search. His twelve-second limit starts at dispatch.':received?'The scout lacks support. He keeps cover despite knowing the location.':'There is no search request to accept. The caller can check from cover.']
    ],
    cue:dispatched?'A reply from the post, then one set of boots. The guard keeps his angle. Double back quietly to exploit the old sighting.':'No answering footsteps. The guard stays at the gate. Any later pursuit requires another cue or a valid retry.'};
}
function aiCrossfire(robot,player,hit){
  const target=player&&(hit||!robot)?'player':robot?'rustbit':'none';
  return {title:{player:'Turn toward the player',rustbit:'Keep pursuing the Rustbit',none:'Investigate the vent'}[target],target,
    steps:[
      ['Cue',hit?'A shot comes from the vent and the creature takes damage.':'A report echoes from the vent. The sound gives an area to investigate.'],
      ['Sight',player?(robot?'Both opponents are visible.':'Only the player is visible.')+(hit?' It sees who wounded it.':' It cannot attribute a hit.'):robot?'Only the Rustbit is visible. A hidden shooter has no live position.':'Neither opponent is in sight. The vent gives it an area to check.'],
      ['Choice',target==='player'?(hit?'A confirmed attacker poses an immediate threat.':'The previous target disappeared. The player is the only visible, reachable threat.'):target==='rustbit'?'No higher-priority threat is confirmed. It keeps its existing target.':'Release the live target. Check the reachable vent area once, then resume hunting.']
    ],
    cue:target==='rustbit'?'The creature turns its head toward the sound, then closes on the machine. The rest of the room decides independently.':target==='player'?'The creature pivots toward you. Break sight to stop live tracking. No pack-wide alert follows automatically.':'It checks where the noise came from. Moving silently leaves it searching the wrong place.'};
}
function aiDecision(id,bits){
  const decide={bridge:aiBridge,hit:aiIncident,call:aiCall,hall:aiCrossfire}[id];
  return decide(...Array.from(bits,b=>b==='1'));
}
function aiTraceOutput(item,bits){
  const out=aiDecision(item.id,bits);
  return `<div class="ai-verdict"><div class="minor">Expected decision</div><h4>${esc(out.title)}</h4></div>
    <ol class="ai-steps">${out.steps.map(([label,text])=>`<li><span>${esc(label)}</span><div>${esc(text)}</div></li>`).join('')}</ol>
    <div class="ai-cue"><b>What gives it away</b> ${esc(out.cue)}</div>`;
}
function aiTracePanel(item,bits){
  return `<div class="ai-choices">
    <h4>${esc(item.title)}</h4><p>${esc(item.setup)}</p>
    <fieldset><legend class="sr">Change the conditions</legend>
      ${item.options.map((o,i)=>`<label><input type="checkbox" data-ai-flag="${i}" ${bits[i]==='1'?'checked':''}><span>${esc(o)}</span></label>`).join('')}
    </fieldset>
    <div class="ai-local"><button type="button" data-ai-reset>Reset example</button>
      <button type="button" data-share="${aiTraceLink(item,bits)}">${icon('link')}Copy this case</button></div>
  </div>
  <div class="ai-result" role="status" aria-atomic="true">${aiTraceOutput(item,bits)}</div>
  <div class="ai-local ai-trace-links"><a data-ai-check href="#${aiRoute}/tests/${aiLinkedTest(item,bits)}">Check the acceptance test →</a><a href="#guide/${item.ref[1]}">${esc(item.ref[0])} →</a></div>`;
}
function aiExplorer(c,selected){
  return `<div class="ai-explorer">
    <div class="ai-scenes" role="group" aria-label="Choose an example">${aiExamples(c).map(e=>`<button type="button" aria-pressed="${e===selected.item}" data-ai-example="${e.id}">${esc(e.label)}</button>`).join('')}</div>
    <div class="ai-example">${aiTracePanel(selected.item,selected.bits)}</div>
  </div>`;
}
function bindArchitecture(c){
  const root=$('.ai-spec'), explorer=root.querySelector('.ai-explorer');
  const buttons=[...explorer.querySelectorAll('[data-ai-example]')];
  let item=aiExamples(c).find(e=>e.id===buttons.find(b=>b.getAttribute('aria-pressed')==='true').dataset.aiExample);
  function select(bits){
    const path=aiTraceLink(item,bits);
    explorer.querySelector('[data-ai-check]').href='#'+aiRoute+'/tests/'+aiLinkedTest(item,bits);
    for(const b of root.querySelectorAll('#trace [data-share]'))b.dataset.share=path;
    history.replaceState(null,'','#'+path);
    for(const a of root.querySelectorAll('.ai-index a')){
      if(a.hash==='#'+aiRoute+'/trace')a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  for(const b of buttons)b.onclick=()=>{
    const next=aiExamples(c).find(e=>e.id===b.dataset.aiExample);
    if(next===item)return;
    item=next;
    for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn===b));
    explorer.querySelector('.ai-example').innerHTML=aiTracePanel(item,item.initial);
    select(item.initial);
  };
  function update(reset){
    const flags=[...explorer.querySelectorAll('[data-ai-flag]')];
    if(reset)flags.forEach((box,i)=>box.checked=item.initial[i]==='1');
    const bits=flags.map(box=>Number(box.checked)).join('');
    explorer.querySelector('.ai-result').innerHTML=aiTraceOutput(item,bits);
    select(bits);
  }
  explorer.addEventListener('change',e=>{if(e.target.hasAttribute('data-ai-flag'))update(false);});
  explorer.addEventListener('click',e=>{if(e.target.closest('[data-ai-reset]'))update(true);});
}

function aiFlow(){
  const node=(id,title,note)=>`<a href="#${aiRoute}/${id}"><strong>${title}</strong><span>${note}</span></a>`;
  return `<figure class="ai-flow" aria-label="From evidence to action">
    <div class="ai-branches">
      ${node('memory','Senses','Sight or sound')}
      ${node('team','Message','Heard or seen')}
      ${node('mainframe','Device','Live reading')}
    </div>
    <div class="ai-join" aria-hidden="true"></div>
    <div class="ai-spine">
      ${node('events','Private memory','What did this actor learn, and when?')}
      <i aria-hidden="true">↓</i>
      ${node('factions','Local decision','Which goal can I act on now?')}
    </div>
    <div class="ai-join ai-fork" aria-hidden="true"></div>
    <div class="ai-branches">
      ${node('team','Take a job','Claim free?')}
      ${node('memory','Fire','Clear lane?')}
      ${node('trust','Use a device','Grant valid?')}
    </div>
    <figcaption>Open any step for its rules. Check the chosen action again before it takes effect. A result becomes new evidence only for an actor who observes it or receives a report.</figcaption>
  </figure>`;
}
function aiTable([cols,...rows],title){
  return `<table class="ai-table"><caption class="sr">${esc(title)}</caption>
    <thead><tr>${cols.map(s=>`<th scope="col">${esc(s)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([name,...cells])=>`<tr><th scope="row">${esc(name)}</th>
      ${cells.map((s,i)=>`<td><b aria-hidden="true">${esc(cols[i+1])}</b>${esc(s)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table>`;
}
function aiTest([id,title,setup,pass,marker],i,current){
  const path=aiRoute+'/tests/'+id;
  return `<article id="ai-test-${id}" class="ai-test ${id===current?'ai-highlight':''}" tabindex="-1">
    <div class="line"><h4><span>${String(i+1).padStart(2,'0')}</span> ${esc(title)}</h4>
    <button type="button" class="plain-tool" data-share="${path}" aria-label="Copy test link for ${esc(title)}">${icon('link')}</button></div>
    <p>${esc(setup)}</p><p><b>Pass when</b> ${esc(pass)}</p>
    ${marker?`<a class="study-link" href="#${aiRoute}/trace/${marker}">Inspect a decision →</a>`:''}</article>`;
}
function aiSection(c,[status,title,body,extra],selected,chosen){
  const {id,examples,matrix,points,specTests,links,refs}=extra;
  const path=examples?aiTraceLink(selected.item,selected.bits):aiRoute+'/'+id;
  return `<section id="${id}" tabindex="-1" class="passage ai-section">
    <div class="line">${tag(status)}
    <button type="button" class="plain-tool" data-share="${path}" aria-label="Copy link to ${esc(title)}">${icon('link')}</button></div>
    <h3>${esc(title)}</h3><p>${esc(body)}</p>
    ${examples?aiExplorer(c,selected):''}
    ${id==='owners'?aiFlow():''}
    ${matrix?aiTable(matrix,title):''}
    ${points?fieldNotes({points},c.id):''}
    ${specTests?specTests.map((t,i)=>aiTest(t,i,chosen)).join(''):''}
    ${links?`<div class="ai-local ai-links">${links.map(([label,path])=>`<a href="#guide/${esc(path)}">${esc(label)} →</a>`).join('')}</div>`:''}
    ${refs?`<div class="ai-local ai-links"><span>Epic documentation</span>${refs.map(([label,path])=>`<a href="https://dev.epicgames.com/documentation/en-us/unreal-engine/${esc(path)}" target="_blank" rel="noopener">${esc(label)} ↗</a>`).join('')}</div>`:''}
    <a class="back-chapter" href="#${aiRoute}">↑ Specification index</a>
  </section>`;
}
function architectureView(c,section,marker){
  const selected=aiExampleState(c,section==='trace'?marker:null);
  const links=c.sections.map(([,,,{id,label}],i)=>`<a href="#${aiRoute}/${id}" ${(section||'trace')===id?'aria-current="location"':''}><span>${String(i+1).padStart(2,'0')}</span>${esc(label)}</a>`).join('');
  return `<article class="ai-spec">
    ${studyHeader(c,'')}
    <div class="ai-deck">
      <div><span class="minor">AI-01 · Architecture specification · v0.1</span>
      <p class="post-lead">${esc(c.lead)}</p></div>
      <a class="ai-pending" href="#guide/architecture/signal-bend">Build 01 · Signal Bend →</a>
    </div>
    <div class="ai-layout">
      <div class="ai-sidebar">
        <div class="ai-index" role="navigation" aria-label="Architecture index">${links}</div>
        <details><summary>Specification index <span>${c.sections.length} sections</span></summary><div class="ai-index" role="navigation" aria-label="Architecture sections">${links}</div></details>
      </div>
      <div class="ai-body">${c.sections.map(s=>aiSection(c,s,selected,section==='tests'?marker:null)).join('')}</div>
    </div>
    ${studyEnd(c,['outpost','alliance','ai','production'])}
  </article>`;
}
function architectureSearch(c){
  return [
    ...aiExamples(c).map(e=>({title:e.title,kind:'AI-01 · Example',text:[e.label,e.setup,...e.options].join(' '),url:aiTraceLink(e,e.initial)})),
    ...aiChecks(c).map(([id,title,setup,pass],i)=>({title,kind:'AI-01 · Test '+(i+1),text:setup+' '+pass,url:aiRoute+'/tests/'+id}))
  ];
}
