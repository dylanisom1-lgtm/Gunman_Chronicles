'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const repo = $('#repo').href;
const paths = {
  cube:'M12 2 2 7v10l10 5 10-5V7L12 2ZM2 7l10 5 10-5M12 12v10M7 4.5l10 5',
  book:'M12 6C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2v15',
  flag:'M5 22V3m0 1c5-5 9 4 15 0v10c-6 4-10-5-15 0',
  log:'M5 5h16M5 12h16M5 19h16M2 5h.2M2 12h.2M2 19h.2',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  edit:'m16 4 2-2 4 4-2 2M16 4 4 16l-1 5 5-1L20 8M16 4l4 4',
  link:'M9 15l6-6M6 12l-2 2a4.25 4.25 0 0 0 6 6l3-3M18 12l2-2a4.25 4.25 0 0 0-6-6l-3 3',
  print:'M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6zM17 12h1',
  close:'M5 5l14 14M19 5 5 19',
  check:'m4 12 5 5 11-11',
  more:'m7 10 5 5 5-5',
  chat:'M21 11c0 5-4 8-9 8-1 0-3 0-4-1l-6 3 2-6a9 9 0 1 1 17-4Z',
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 7l-2.5 6.5L7 16l3-6z',
  sun:'M2 16h20M5 19h14M8 22h8M6 16a6 6 0 0 1 12 0M12 2v4M3.6 6.5l2 2M20.4 6.5l-2 2M1 12h2M21 12h2',
  target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v7M12 16v7M1 12h7m8 0h7M12 12h.1',
  signal:'M9 8a5 5 0 0 0 0 8m6-8a5 5 0 0 1 0 8M6 5a9 9 0 0 0 0 14M18 5a9 9 0 0 1 0 14M12 11a1 1 0 1 1 0 2 1 1 0 0 1 0-2',
  map:'m2 6 6-3 8 3 6-3v15l-6 3-8-3-6 3zM8 3v15M16 6v15',
  tools:'M15 3a6 6 0 0 0-6 8l-7 7 4 4 7-7a6 6 0 0 0 8-7l-4 4-4-1-1-4 4-4z',
  monitor:'M2 4h20v13H2zM12 17v4M7 21h10',
  copy:'M8 8h13v13H8zM4 15H3V3h12v1'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
const esc = x=>String(x).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const date = d => new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
const tag = x => `<span class="tag ${esc(x.toLowerCase().replaceAll(' ','-'))}">${esc(x)}</span>`;
let manual, chapters, tasks, updates, active, results, timer, phases, currentPhase, atlas, pursuitRuns, ferrinRuns;
const getTask = id=>tasks.find(t=>t.id===id);
const getChapter = id=>chapters.find(c=>c.id===id);
const closed = m=>m.tasks.filter(t=>t[1]).length;
const totalDone = ()=>tasks.filter(m=>m.status==='Complete').length;
const discussion = (title,ref) => {
  const text = `Field manual · ${title}\n${location.href.split('#')[0]}#${ref}\n\nObservation or proposed change\n\n\nHow would we test it?\n`;
  return `<a class="action" href="${repo}/issues/new?title=${encodeURIComponent('[Guide] '+title+' — ')}&amp;body=${encodeURIComponent(text)}" target="_blank" rel="noopener" title="Open a public GitHub issue">${icon('chat')}Discuss on GitHub</a>`;
};
const tools = ()=>`<div class="actions"><button class="action" data-share>${icon('link')}Copy link</button><button class="action hide-phone" data-print>${icon('print')}Print</button></div>`;
const header=(title,desc,actions=tools())=>`<div class="pagehead"><div><span class="kicker">Gunman Chronicles</span><h1>${esc(title)}</h1><p>${esc(desc)}</p></div>${actions}</div>`;
function subhead(name,label,url,ico){
  return `<div class="subhead"><h2>${icon(ico)}${name}</h2><a href="#${url}">${label}</a></div>`;
}
function meter(m){
  const n=closed(m), count=m.tasks.length;
  return `<div class="meter"><progress value="${n}" max="${count}" aria-label="Milestone checklist"></progress><span>${n} of ${count} done</span></div>`;
}
function listTasks(m){
  return `<ul class="checks">${m.tasks.map(([text,done])=>`<li class="${done?'checked':''}"><span class="tick">${done?icon('check'):''}</span><span class="sr">${done?'Done':'Pending'}. </span>${esc(text)}</li>`).join('')}</ul>`;
}
function logPreview(){
  return `<div class="log-preview">${updates.slice(0,3).map((u,i)=>`<a href="#updates/${u.id}" class="event"><div class="line"><span class="category">${esc(u.type)}</span><time>${date(u.date)}</time></div><h3>${esc(u.title)}</h3><p>${esc(u.detail)}</p></a>`).join('')}</div>`;
}
const groupTasks = phase => phase.milestones.map(getTask);
const phaseFor = task => phases.find(p=>p.milestones.includes(task.id));
const phaseNo = phase => phases.indexOf(phase)+1;
const phaseDone = phase => groupTasks(phase).every(t=>t.status==='Complete');
const phaseStatus = p => phaseDone(p)?'Complete':groupTasks(p).some(t=>t.status==='Blocked')?'Blocked':
  p===currentPhase?'Current':groupTasks(p).some(t=>t.status==='In progress')?'Started':'Planned';
const phaseLink = m => {
  const p=phaseFor(m);
  return `<a href="#phases/${p.id}">${icon('map')}Phase ${phaseNo(p)} · ${esc(p.label)}</a>`;
};
function phaseStrip(selected){
  return `<ol class="phase-strip" aria-label="Project phases">${phases.map((p,i)=>`<li>
    <a href="#phases/${p.id}" class="${p===currentPhase?'now ':''}${p===selected?'viewing':''}" ${p===selected?'aria-current="page"':''}>
      <span class="phase-index">Phase ${i+1}${p===currentPhase?'<span>Current</span>':phaseDone(p)?'<span>Done</span>':''}</span>
      <strong>${esc(p.label)}</strong>
    </a></li>`).join('')}</ol>`;
}
function phaseView(id){
  const p=phases.find(x=>x.id===id)||currentPhase||phases.at(-1);
  const related=groupTasks(p);
  const entries=updates.filter(u=>p.milestones.includes(u.milestone));
  return header('Project phases','Select a phase to see its goals, milestones and completion test.',`<button class="action" data-share="phases/${p.id}">${icon('link')}Copy phase link</button>`)+
    phaseStrip(p)+`<div class="phase-layout">
    <article class="phase-brief">
      <div class="phase-heading"><span class="kicker">Phase ${phaseNo(p)} of ${phases.length}</span>${tag(phaseStatus(p))}</div>
      <h2>${esc(p.title)}</h2><p class="question">${esc(p.question)}</p>
      ${p.focus.map(([title,body])=>`<section class="phase-work"><h3>${esc(title)}</h3><p>${esc(body)}</p></section>`).join('')}
      <section class="phase-exit"><h3>Deliverable</h3><p>${esc(p.deliverable)}</p>
        <h3>Completion test</h3><p>${esc(p.exit)}</p></section>
      <div class="article-foot">${discussion('Phase '+phaseNo(p)+' · '+p.title,'phases/'+p.id)}
        <button class="action hide-phone" data-print>${icon('print')}Print phase</button></div>
    </article>
    <div class="phase-references">
      <section><h2>${icon('flag')}Milestones</h2>
        ${related.map(m=>`<a class="phase-step" href="#milestones/${m.id}"><strong>${esc(m.title)}</strong>
          <span class="line">${tag(m.status)}<span>${closed(m)} of ${m.tasks.length} tasks</span></span></a>`).join('')}
      </section>
      <section><h2>${icon('book')}Design guide</h2>${p.chapters.map(getChapter).map(c=>`<a class="reference-link" href="#guide/${c.id}">${icon(c.icon)}${esc(c.title)}</a>`).join('')}</section>
      ${entries.length?`<section><h2>${icon('clock')}Related updates</h2>${entries.map(u=>`<a class="phase-note" href="#updates/${u.id}"><time>${date(u.date)}</time>${esc(u.title)}</a>`).join('')}</section>`:''}
    </div></div>`;
}
function overview(){
  const m=active;
  const study=chapters.find(c=>c.milestone===m.id && c.sections.some(s=>s[3]?.route));
  return `<section class="hero" aria-label="Project overview">
    <div class="hero-content"><div class="hero-label">Game design document</div>
      <h1><img src="./assets/title.svg" alt="Gunman Chronicles" width="462" height="131"></h1>
      <div class="meta"><span class="phase">${esc(manual.phase)}</span><span>Unreal Engine 5.9</span><span>PC · Single-player</span></div>
    </div></section>
    ${phaseStrip()}
    <div class="study-start">
      <a href="#guide/architecture">${icon('compass')} AI architecture</a>
      <a href="#guide/alliance">${icon('chat')} Factions &amp; the Mainframe</a>
      <a href="#guide/outpost">${icon('signal')} Outpost One specification</a>
      <a href="#guide/choreography/west4a/e">${icon('target')} Explore Icnus choreography</a>
      <a href="#guide/concepts">${icon('sun')} Compare concept art</a>
    </div>
    <div class="columns">
      <section>${subhead(totalDone()===tasks.length?'Final milestone':'Current milestone','All milestones','milestones','flag')}
        <div class="focus">
          <div class="line"><span class="minor">Milestone ${tasks.indexOf(m)+1} of ${tasks.length}</span>${tag(m.status)}</div>
          <h3><a href="#milestones/${m.id}">${esc(m.title)}</a></h3>
          <p>${esc(m.goal)}</p>${meter(m)}${listTasks(m)}
          ${study?`<a class="study-link" href="#guide/${study.id}">${icon(study.icon)}Read the ${esc(study.title)}</a>`:''}
          <div class="focus-end"><a class="cta" href="#milestones/${m.id}">View milestone</a><button class="text-btn" data-edit="${m.id}">${icon('edit')}Update progress</button></div>
        </div>
      </section>
      <section>${subhead('Latest updates','View all','updates','clock')}${logPreview()}</section>
    </div>
    <section class="directory">${subhead('Design guide','Open guide','guide','book')}
    <div class="tiles">${chapters.map(c=>`<a class="tile" href="#guide/${c.id}">${icon(c.icon)}<div><h3>${esc(c.title)}</h3><p>${esc(c.lead)}</p></div></a>`).join('')}</div></section>`;
}
const sectionId=s=>s[3]?.id||s[1].toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-+$/,'');
const sectionShare=(chapter,id,title)=>`<button class="plain-tool" data-share="guide/${esc(chapter)}/${esc(id)}" title="Copy section link" aria-label="Copy link to ${esc(title)}">${icon('link')}</button>`;
function timingStudy({timing,note,compare}){
  const time=t=>(t/10).toFixed(1)+' s';
  return `<figure class="timing evidence-box" aria-label="Scheduled delays after the trigger">
    <div class="cue-row cue-head"><span>Door</span><span>Start</span><span></span><span>Bandit</span></div>
    ${timing.map(([door,start,end])=>`<div class="cue-row">
      <strong>${door}</strong><span>${time(start)}</span>
      <span class="cue-track" aria-hidden="true"><i style="left:${start*10}%;width:${(end-start)*10}%"></i></span>
      <span>${time(end)}</span></div>`).join('')}
    <figcaption>${esc(note)}</figcaption>
    </figure><div class="actions"><a class="study-link" href="#guide/choreography/west4a/e">${icon('clock')}Step through the ambush</a>
      <a class="study-link" href="#${ambushRoute}">${icon('target')}Try the sightlines</a>
      <a class="study-link" href="#${trialRoute}">${icon('map')}Compare the retreats</a></div><p>${esc(compare)}</p>`;
}
function surveyRoute(route,chapter){
  const groups=['Fighters','Fauna','Sentries'];
  const totals=groups.map((_,i)=>route.reduce((n,r)=>n+r.counts[i],0));
  const peak=Math.max(...route.map(r=>r.counts.reduce((a,b)=>a+b,0)));
  return `<div class="survey">
    <div class="survey-key">${groups.map((name,i)=>`<span class="group-${i}"><b>${totals[i]}</b> ${name}</span>`).join('')}</div>
    <p class="method">Fighters include bandits and demolition specialists. Fauna covers raptors and scorpions of all sizes. Counts include direct placements only. Spawns, aircraft and other actors are excluded.</p>
    <div class="survey-control"><span>Open a location for notes</span><button type="button" data-expand class="action">Expand all</button></div>
    <div class="survey-list">
      ${route.map((r,i)=>`<details id="${esc(r.id)}" class="place">
        <summary>
          <span class="num">${String(i+1).padStart(2,'0')}</span><strong>${esc(r.name)}</strong>
          <span class="place-bar" aria-hidden="true">${r.counts.map((n,j)=>`<i class="group-${j}" style="width:${100*n/peak}%"></i>`).join('')}</span>
          <span class="place-counts">${r.counts.map((n,j)=>`<span class="group-${j}">${n}<span class="sr"> ${groups[j]}</span></span>`).join('')}</span>
          ${icon('more')}
        </summary>
        <div class="place-note">
          <div class="line"><span class="minor">Map · ${esc(r.id)}</span>${sectionShare(chapter,r.id,r.name)}</div>
          <h4>In the files</h4><p>${esc(r.evidence)}</p>
          <h4>Design reading</h4><p>${esc(r.reading)}</p>
          <h4>Check in play</h4><p>${esc(r.test)}</p>
          <a class="study-link" href="#guide/choreography/${r.id}">${icon('map')}Explore this map</a>
        </div>
      </details>`).join('')}
    </div>
  </div>`;
}
function fieldNotes(extra,chapter){
  if(!extra)return '';
  if(extra.route)return surveyRoute(extra.route,chapter);
  if(extra.timing)return timingStudy(extra);
  const samples=extra.palette?`<figure class="samples evidence-box"><div>
    ${extra.palette.map(([label,name,rgb])=>`<div title="${esc(name)}"><i style="background:${esc(rgb)}"></i>${esc(label)}<code>${esc(rgb)}</code></div>`).join('')}
    </div><figcaption>${esc(extra.caption)}</figcaption></figure>`:'';
  const notes=extra.points?`<dl class="field-notes">${extra.points.map(([label,text])=>`<div><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>`).join('')}</dl>`:'';
  const trials=extra.id==='playtest'||extra.id==='pursuit'?`<div class="actions"><a class="study-link" href="#${trialRoute}">${icon('map')}Compare the eight Outpost One runs</a>
    <a class="study-link" href="#guide/outpost">${icon('signal')}Read the encounter specification</a></div>`:'';
  const study=chapter==='alliance'?ferrinPanel(extra.id,ferrinRuns):'';
  const more=chapter==='icnus'&&['factions','mainframe'].includes(extra.id)
    ?`<a class="study-link" href="#guide/alliance/${extra.id==='factions'?'clash':'truce'}">${icon('chat')}Explore the Ferrin Moon tests</a>`:'';
  return study+trials+samples+notes+more;
}
function sourceModelsView(c,section,marker){
  const selected=section==='view'&&marker&&/^[\w-]+$/.test(marker)?'#'+marker:'';
  return `<article class="source-models">
    ${studyHeader(c,'')}
    <div class="model-tools">
      <p>Choose any of 299 models. Drag to orbit, scroll to zoom and press <strong>Space</strong> to pause or play.</p>
      <div class="actions">
        ${document.fullscreenEnabled?'<button class="text-btn" data-model-fullscreen>'+icon('monitor')+'Full screen</button>':''}
        <a class="text-btn" data-model-tab href="./source-models/?v=2${selected}" target="_blank" rel="noopener">Open in new tab ↗</a>
      </div>
    </div>
    <iframe id="model-studio" title="Source Models · Model Studio" src="./source-models/?v=2${selected}" allowfullscreen></iframe>
    <div class="model-notes">${c.sections.map(s=>`<section id="${sectionId(s)}" class="passage">
      <div class="line">${tag(s[0])}${sectionShare(c.id,sectionId(s),s[1])}</div>
      <h3>${esc(s[1])}</h3><p>${esc(s[2])}</p></section>`).join('')}</div>
    ${studyEnd(c,['original','concepts','play'])}
  </article>`;
}
function sourceLevelsView(c,section,marker){
  const selected=section==='view' && /^[\w-]+(?:~(?:walk|return|person|revisit|combat|combat-return)~\d+)?(?:~\d+)?$/.test(marker||'')
    ? '#'+marker.replaceAll('~','/') : '';
  return `<article class="source-models source-levels">
    ${studyHeader(c,'')}
    <div class="model-tools">
      <p>Choose <strong>Play</strong> for this map. Press <strong>I</strong> for invincibility or <strong>Tab</strong> for your loadout.</p>
      <div class="actions">
        <a class="cta start-game" href="#guide/source-levels/view/city1a~combat~1">Start campaign</a>
        ${document.fullscreenEnabled?'<button class="text-btn" data-level-fullscreen>'+icon('monitor')+'Full screen</button>':''}
        <a class="text-btn" data-level-tab href="./source-levels/?v=2${selected}" target="_blank" rel="noopener">Open in new tab ↗</a>
      </div>
    </div>
    <iframe id="level-atlas" title="Source Levels · Gunman Chronicles Level Atlas" src="./source-levels/?v=2${selected}" allow="autoplay" allowfullscreen></iframe>
    <nav class="game-links" aria-label="Play a scene">
      <strong>Jump into combat</strong>
      <a href="#guide/source-levels/view/west4a~combat~16">Outpost ambush</a>
      <a href="#guide/source-levels/view/city3a~combat~20">Training tank</a>
      <a href="#guide/source-levels/view/rust6d~combat~3">Tube Queen</a>
      <a href="#guide/source-levels/view/end1~combat~12">Final battle</a>
    </nav>
    <div class="play-notes">
      <p>Click inside the game to aim and enable sound. Press <strong>G</strong> to ride the opening tram or follow the route, <strong>E</strong> to use a switch, board a tank or continue at an exit, and <strong>M</strong> to mute. Press <strong>P</strong> for the atlas.</p>
      <p>This browser simulation uses original audio and animations. Combat, vehicle physics and scripted timing can differ from the original game. Each new checkpoint replaces the previous one in this browser.</p>
    </div>
    <div class="model-notes">${c.sections.map(s=>`<section id="${sectionId(s)}" class="passage">
      <div class="line">${tag(s[0])}${sectionShare(c.id,sectionId(s),s[1])}</div>
      <h3>${esc(s[1])}</h3><p>${esc(s[2])}</p></section>`).join('')}</div>
    ${studyEnd(c,['source-models','choreography','icnus'])}
  </article>`;
}
function guide(id,section,marker){
  const c=getChapter(id)||chapters[0], m=getTask(c.milestone);
  if(c.id==='source-levels')return sourceLevelsView(c,section,marker);
  if(c.id==='source-models')return sourceModelsView(c,section,marker);
  if(c.id==='choreography')return choreographyView(c,section,marker);
  if(c.id==='concepts')return conceptsView(c,section);
  if(c.id==='outpost')return outpostView(c,section,marker);
  if(c.id==='architecture')return architectureView(c,section,marker);
  const links=c.sections.filter(s=>s[3]?.label);
  return `<div class="pagehead guide-head"><div><span class="kicker">Gunman Chronicles</span><h1>Design guide</h1></div>${tools()}</div>
  <div class="reader">
    <aside><div class="minor">Chapters</div>${chapters.map(ch=>`<a href="#guide/${ch.id}" ${ch===c?'aria-current="page"':''}>${icon(ch.icon)}${esc(ch.title)}</a>`).join('')}
      <label class="selector"><span class="sr">Chapter</span><select id="choose-chapter">${chapters.map(ch=>`<option value="${ch.id}" ${ch===c?'selected':''}>${esc(ch.title)}</option>`).join('')}</select>${icon('more')}</label>
    </aside>
    <article>
      <div class="chapter"><span class="chapter-mark">${icon(c.icon)}</span><h2>${esc(c.title)}</h2><p>${esc(c.lead)}</p></div>
      ${studyLinks(c.id)}
      ${links.length?`<div role="navigation" class="jump-list" aria-label="In this chapter">${links.map(s=>
        `<a href="#guide/${c.id}/${sectionId(s)}" ${sectionId(s)===section?'aria-current="location"':''}>${esc(s[3].label)}</a>`).join('')}</div>`:''}
      ${c.sections.map(s=>`<section id="${sectionId(s)}" class="passage"><div class="line">${tag(s[0])}${sectionShare(c.id,sectionId(s),s[1])}</div><h3>${esc(s[1])}</h3><p>${esc(s[2])}</p>${fieldNotes(s[3],c.id)}
        ${links.length?`<a class="back-chapter" href="#guide/${c.id}">↑ Chapter index</a>`:''}</section>`).join('')}
      <div class="related">${phases.filter(p=>p.chapters.includes(c.id)).map(p=>`<a href="#phases/${p.id}">${icon('map')}Phase ${phaseNo(p)} · ${esc(p.label)}</a>`).join('')}</div>
      <div class="article-foot"><a class="action" href="#milestones/${m.id}">${icon('flag')}${esc(m.title)}</a>${discussion(c.title,'guide/'+c.id)}</div>
    </article>
  </div>`;
}
function milestoneRow(m,idx,open){
  const linked=chapters.filter(c=>c.milestone===m.id);
  return `<details class="milestone" id="m-${m.id}" data-status="${m.status}" ${open?'open':''}>
    <summary><span class="num">${String(idx+1).padStart(2,'0')}</span><span class="ms-name">${esc(m.title)}</span>${tag(m.status)}
    <span class="ms-count">${closed(m)}/${m.tasks.length} tasks</span>${icon('more')}</summary>
    <div class="ms-detail">
      <p>${esc(m.goal)}</p>${meter(m)}${listTasks(m)}
      <div class="test"><strong>Completion test</strong><p>${esc(m.test)}</p></div>
      <div class="related">${phaseLink(m)}${linked.map(c=>`<a href="#guide/${c.id}">${icon('book')}${esc(c.title)}</a>`).join('')}</div>
      <div class="article-foot"><button class="cta" data-edit="${m.id}">${icon('edit')}Update progress</button>${discussion(m.title,'milestones/'+m.id)}<button class="action" data-share="milestones/${m.id}">${icon('link')}Copy link</button></div>
    </div></details>`;
}
const filters=values=>`<div class="filters" role="group" aria-label="Filter results">${['All',...new Set(values)].map(v=>`<button type="button" data-filter="${esc(v)}" aria-pressed="${v==='All'}">${esc(v)}</button>`).join('')}</div>`;
function milestones(id){
  const current=getTask(id)||active;
  return header('Milestones',`${totalDone()} of ${tasks.length} milestones complete. Each milestone has its own checklist and completion test.`)+
    filters(tasks.map(x=>x.status))+`<div class="road">${tasks.map((m,i)=>milestoneRow(m,i,current===m)).join('')}</div>`;
}
function logView(){
  return header('Updates','Decisions, research and completed work, newest first.',`<button class="cta" data-edit="${active.id}">${icon('edit')}Log an update</button>`)+
  filters(updates.map(x=>x.type))+`<div class="journal">${updates.map((u,i)=>`<article id="u-${i}" class="log-row" data-status="${esc(u.type)}">
    <time datetime="${u.date}">${date(u.date)}</time><div><div class="line"><span class="category">${esc(u.type)}</span><button class="plain-tool" data-share="updates/${esc(u.id)}" aria-label="Copy link to update">${icon('link')}</button></div>
      <h2>${esc(u.title)}</h2><p>${esc(u.detail)}</p><div class="related"><a href="#milestones/${u.milestone}">${icon('flag')}${esc(getTask(u.milestone).title)}</a>${getChapter(u.chapter)?`<a href="#guide/${u.chapter}${u.section?'/'+esc(u.section):''}">${icon('book')}${esc(getChapter(u.chapter).title)}</a>`:''}</div>
    </div></article>`).join('')}</div>`;
}
function render(){
  if(location.hash==='#content'){$('#content').focus();return;}
  const [page,key,section,marker]=location.hash.slice(1).split('/');
  const views={overview,phases:phaseView,guide,milestones,updates:logView};
  const view=Object.hasOwn(views,page)?page:'overview';
  const main=$('#content');
  main.innerHTML = views[view](key,section,marker);
  for(const a of $$('nav a')){
    if(a.hash==='#'+view){
      a.setAttribute('aria-current','page');
      const title=view==='guide'?(getChapter(key)||chapters[0]).title:view==='phases'?$('.phase-brief h2').textContent:a.textContent;
      document.title=`${title} · Gunman Chronicles`;
    }else a.removeAttribute('aria-current');
  }
  if(view==='guide'&&key==='choreography')bindChoreography();
  if(view==='guide'&&key==='concepts')bindConcepts();
  if(view==='guide'&&key==='outpost')bindOutpost(getChapter(key));
  if(view==='guide'&&key==='alliance')bindFerrin(ferrinRuns);
  if(view==='guide'&&key==='architecture')bindArchitecture(getChapter(key));
  const fullscreen=$('[data-model-fullscreen]');
  if(fullscreen)fullscreen.onclick=()=>$('#model-studio').requestFullscreen().catch(()=>message('Full screen is unavailable. Try opening the viewer in a new tab.'));
  $('#model-studio')?.addEventListener('catalog-selection',({detail:id})=>{
    // Share a public catalog ID only. Imported files and edits stay in the frame.
    $('[data-model-tab]').hash=id;
    $('.source-models .study-head [data-share]').dataset.share='guide/source-models'+(id?'/view/'+id:'');
  });
  const atlas=$('#level-atlas');
  if(atlas){
    const expand=$('[data-level-fullscreen]');
    if(expand)expand.onclick=()=>atlas.requestFullscreen().catch(()=>message('Full screen is unavailable. Try opening the viewer in a new tab.'));
    atlas.addEventListener('atlas-selection',({detail})=>{
      if(!/^[\w/-]+$/.test(detail))return;
      $('[data-level-tab]').hash=detail;
      $('.source-levels .study-head [data-share]').dataset.share='guide/source-levels/view/'+detail.replaceAll('/','~');
    });
  }
  const select=$('#choose-chapter');
  if(select)select.onchange=()=>location.hash='guide/'+select.value;
  main.focus({preventScroll:true});
  window.scrollTo(0,0);
  const dest = view==='updates' && key ? document.getElementById('u-'+updates.findIndex(x=>x.id===key)) :
    view==='milestones' && key ? document.getElementById('m-'+key) :
    isTrialLink(location.hash) ? $('#trials') :
    location.hash==='#'+ambushRoute ? $('#sightlines') :
    view==='guide'&&key==='outpost'&&section==='tests'&&marker ? document.getElementById('case-'+marker)||$('#tests') :
    view==='guide'&&key==='architecture'&&section==='tests'&&marker ? document.getElementById('ai-test-'+marker)||$('#tests') :
    view==='guide' && section ? $$('.passage,.place,.methodology details').find(x=>x.id===section) : null;
  if(dest?.matches('.place'))dest.open=true;
  if(dest?.matches('#sightlines,#trials,.post-section,.post-test,.ai-section,.ai-test'))dest.focus({preventScroll:true});
  if(dest)dest.scrollIntoView({block:'start'});
}
function filterList(button){
  const filter=button.dataset.filter;
  $$('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  $$('[data-status]').forEach(n=>n.hidden=filter!=='All'&&n.dataset.status!==filter);
}
function buildSearch(){
  results=[];
  phases.forEach((p,i)=>results.push({title:p.title,kind:`Phase ${i+1} · ${phaseStatus(p)}`,
    text:[p.question,p.label,...p.focus.flat(),p.deliverable,p.exit,...groupTasks(p).map(t=>t.title)].join(' '),url:'phases/'+p.id}));
  chapters.forEach(c=>{
    results.push({title:c.title,text:c.lead,kind:'Chapter',url:'guide/'+c.id});
    c.sections.forEach(s=>{
      const [state,title,body,extra]=s;
        const text=[body,extra?.note,extra?.compare,extra?.caption,extra?.alt,extra?.detail,...(extra?.points||[]).flat(),...(extra?.palette||[]).flat(),...(extra?.matrix||[]).flat()].filter(Boolean).join(' ');
      results.push({title,text,kind:c.title+' · '+state,url:'guide/'+c.id+'/'+sectionId(s)});
      for(const r of extra?.route||[])results.push({title:r.name,text:[r.evidence,r.reading,r.test].join(' '),kind:c.title+' · '+r.id,url:'guide/'+c.id+'/'+r.id});
    });
  });
  results.push({title:'Outpost One sightlines',kind:'Icnus · Encounter study',
    text:'Trapdoor ambush, camouflaged pits, bandit timing, flank, retreat, canyon',url:ambushRoute});
  results.push({title:'Outpost One pursuit trials',kind:'Icnus · Playtest',
    text:'Eight Xash3D runs. Bandit 2, follow-up AI, early shot, waiting, porch, deeper retreat, flank, canyon bend, search and guard.',url:trialRoute});
  results.push(...outpostSearch(getChapter('outpost')));
  results.push(...architectureSearch(getChapter('architecture')));
  for(const p of atlas)for(const [i,e] of p.events.entries()){
    results.push({title:e.title,kind:'Icnus · '+p.name+' · '+p.id,
      text:[e.summary,e.test,e.targetsLabel,...(e.beats||trapBeats(e.trap)).flat()].join(' '),
      url:'guide/choreography/'+p.id+'/'+letter(i)});
  }
  tasks.forEach(m=>results.push({title:m.title,text:[m.goal,m.test,...m.tasks.map(x=>x[0])].join(' '),kind:'Milestone · '+m.status,url:'milestones/'+m.id}));
  updates.forEach(u=>results.push({title:u.title,text:u.detail,kind:'Update · '+u.type,url:'updates/'+u.id}));
}
function search(){
  const words=$('#query').value.toLowerCase().trim().split(/\s+/);
  const matches=words[0]?results.filter(r=>words.every(w=>(r.title+' '+r.text+' '+r.kind).toLowerCase().includes(w))):results.filter(r=>r.kind==='Chapter');
  $('#result-count').textContent=!words[0]?'Browse chapters':matches.length===1?'1 result':matches.length+' results';
  $('#results').innerHTML=matches.map(r=>`<a href="#${r.url}"><span>${esc(r.kind)}</span><strong>${esc(r.title)}</strong><p>${esc(r.text)}</p></a>`).join('')||'<p>No matches. Try a shorter phrase or search for “patrol”.</p>';
}
function openSearch(){
  $('#finder').showModal();
  $('#query').value='';
  search();
  $('#query').focus();
}
function message(t){
  const el=$('#toast');el.textContent=t;el.classList.add('on');
  clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('on'),2400);
}
async function copyLink(ref){
  const link=ref?location.href.split('#')[0]+'#'+ref:location.href;
  try{await navigator.clipboard.writeText(link);message('Link copied');}
  catch{window.prompt('Copy link',link);}
}
async function readJSON(path){
  const res=await fetch('./'+path,{cache:'no-cache'});
  if(!res.ok)throw Error(path+' unavailable');
  return res.json();
}
const editor=$('#editor');
const options=(values,current)=>values.map(([k,label])=>`<option value="${esc(k)}" ${k===current?'selected':''}>${esc(label)}</option>`).join('');
const choice=(id,values,current)=>`<div class="selector"><select id="${id}">${options(values,current)}</select>${icon('more')}</div>`;
function openEditor(id){
  editor.innerHTML=`<div class="dialog-head"><h2 id="editor-title">Record progress</h2><button class="close" data-close aria-label="Close editor">${icon('close')}</button></div>
    <p>Draft an update here. It becomes public after a maintainer saves it on GitHub.</p>
    <form id="draft">
      <label>Milestone${choice('milestone-choice',tasks.map(m=>[m.id,m.title]),id)}</label>
      <div id="update-checks"></div>
      <div class="edit-line"><label>Entry type${choice('change-type',['Progress','Decision','Playtest','Research','Setup','Blocker'].map(s=>[s,s]),'Progress')}</label>
      <label>Related chapter${choice('change-chapter',[['','None'],...chapters.map(c=>[c.id,c.title])],chapters.find(c=>c.milestone===id)?.id||'')}</label></div>
      <label>Headline<input id="change-title" placeholder="What changed?" maxlength="84" required pattern=".*\\S.*"></label>
      <label>Update<textarea id="change-note" rows="3" placeholder="What did we learn? What should happen next?" maxlength="1200" required></textarea></label>
      <div id="edit-error" role="alert"></div>
      <div class="edit-foot"><button type="submit" class="cta">Review update</button><button type="button" class="action" data-close>Cancel</button></div>
    </form><div id="review" hidden></div>`;
  const draft=$('#draft');
  const showChecks=()=>{
    const m=getTask($('#milestone-choice').value);
    $('#update-checks').innerHTML=`<fieldset><legend>Completed tasks</legend>${m.tasks.map(([t,done])=>`<label><input type="checkbox" ${done?'checked':''}>${esc(t)}</label>`).join('')}</fieldset>
      <label>Status${choice('change-state',['Planned','In progress','Blocked','Complete'].map(x=>[x,x]),m.status)}</label>`;
    $('#change-chapter').value=chapters.find(c=>c.milestone===m.id)?.id||'';
    $('#update-checks fieldset').onchange=()=>{
      const xs=$$('#update-checks input');
      const select=$('#change-state');
      if(xs.every(x=>x.checked))select.value='Complete';
      else if(select.value!=='Blocked')select.value='In progress';
    };
  };
  $('#milestone-choice').onchange=showChecks;
  showChecks();
  draft.onsubmit=async e=>{
    e.preventDefault();
    const error=$('#edit-error');error.textContent='';
    const data=structuredClone(manual);
    const m=data.milestones.find(x=>x.id===$('#milestone-choice').value);
    m.status=$('#change-state').value;
    $$('#update-checks input').forEach((x,i)=>m.tasks[i][1]=x.checked);
    if((m.status==='Complete')!==(closed(m)===m.tasks.length)){
      error.textContent='Choose Complete exactly when all tasks are checked.';return;
    }
    if(m.status==='Planned'&&closed(m)){
      error.textContent='Choose In progress or Blocked for a milestone with completed tasks.';return;
    }
    const title=$('#change-title').value.trim(),detail=$('#change-note').value.trim();
    if(!title||!detail){error.textContent='Add a headline and an update.';return;}
    const now=new Date(), day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const entry={id:'log-'+Date.now().toString(36),date:day,type:$('#change-type').value,title,detail,milestone:m.id,chapter:$('#change-chapter').value};
    data.updates.unshift(entry);
    try{
      if(JSON.stringify(await readJSON('progress.json'))!==JSON.stringify(manual)){
        error.textContent='A newer record is online. Save your note, refresh the page and reapply it before publishing.';return;
      }
    }catch{error.textContent='The latest published record could not be checked. Reconnect and try again.';return;}
    draft.hidden=true;
    const preview=$('#review');
    preview.hidden=false;
    const issue=repo+'/issues/new?title='+encodeURIComponent('['+entry.type+'] '+title)+'&body='+encodeURIComponent(`${m.title} · ${m.status}\n\n${detail}\n\n${m.tasks.map(([label,done])=>`- [${done?'x':' '}] ${label}`).join('\n')}`);
    preview.innerHTML=`<div class="line">${tag(m.status)}<time>${date(day)}</time></div><h3>${esc(title)}</h3><p>${esc(detail)}</p>${meter(m)}
      <h4>Publish as a maintainer</h4><ol><li>Copy the complete record below.</li><li>Open the GitHub editor. Replace all of <code>progress.json</code> with the copied text.</li><li>Review the diff and commit to <code>main</code>. Pages will rebuild for every device.</li></ol>
      <div class="edit-foot"><button class="cta" id="copy-record">${icon('copy')}Copy record</button><a href="${repo}/edit/main/docs/progress.json" target="_blank" rel="noopener" class="action">Open GitHub editor</a></div>
      <details><summary>View complete record</summary><textarea aria-label="Complete progress record" rows="6" readonly></textarea></details>
      <div class="edit-foot"><button class="action" id="edit-again">Keep editing</button><a class="action" target="_blank" rel="noopener" href="${esc(issue)}">Suggest as a public issue</a></div>`;
    const area=$('#review textarea');area.value=JSON.stringify(data,null,2)+'\n';
    $('#copy-record').onclick=async()=>{
      try{await navigator.clipboard.writeText(area.value);$('#copy-record').textContent='Record copied';}
      catch{$('#review details').open=true;area.focus();area.select();$('#copy-record').textContent='Copy selected text';}
    };
    $('#edit-again').onclick=()=>{preview.hidden=true;draft.hidden=false;editor.scrollTop=0;};
    $('#copy-record').focus({preventScroll:true});
    editor.scrollTop=0;
  };
  editor.showModal();
  editor.scrollTop=0;
}
function bind(){
  const locations=()=>$$('.survey-list .place');
  const expandLabel=()=>{
    const button=$('[data-expand]');
    if(button)button.textContent=locations().every(node=>node.open)?'Collapse all':'Expand all';
  };
  document.addEventListener('toggle',e=>{if(e.target.matches('.place'))expandLabel();},true);
  let folded=[];
  window.addEventListener('beforeprint',()=>{
    folded=locations().filter(node=>!node.open);
    folded.forEach(node=>node.open=true);
  });
  window.addEventListener('afterprint',()=>folded.forEach(node=>node.open=false));
  $('#search').onclick=openSearch;
  $('#query').oninput=search;
  $('#query').onkeydown=e=>{
    if(e.key==='Enter'||e.key==='ArrowDown'){
      e.preventDefault();
      const first=$('#results a');
      if(first)e.key==='Enter'?first.click():first.focus();
    }
  };
  $('#finder .close').innerHTML=icon('close');
  document.addEventListener('keydown',e=>{
    if($('dialog[open]')||e.isComposing)return;
    if(e.key==='/'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();openSearch();}
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('button,a');if(!b)return;
    if(b.hasAttribute('data-close'))b.closest('dialog').close();
    if(b.hasAttribute('data-filter'))filterList(b);
    if(b.hasAttribute('data-expand')){
      const places=locations(), expand=places.some(node=>!node.open);
      places.forEach(node=>node.open=expand);
      expandLabel();
    }
    if(b.hasAttribute('data-edit'))openEditor(b.dataset.edit);
    if(b.hasAttribute('data-share'))copyLink(b.dataset.share);
    if(b.hasAttribute('data-print'))window.print();
    if(b.matches('a[href^="#"]')&&!b.classList.contains('skip')){
      if($('#finder').open)$('#finder').close();
      if(location.hash===b.hash){e.preventDefault();render();}
    }
  });
  window.addEventListener('hashchange',render);
}
async function boot(){
  [manual,chapters,phases,atlas,pursuitRuns,ferrinRuns]=await Promise.all(['progress','chapters','phases','choreography','pursuit','ferrin'].map(name=>readJSON(name+'.json')));
  tasks=manual.milestones;updates=manual.updates;
  currentPhase=phases.find(p=>!phaseDone(p));
  active=currentPhase?groupTasks(currentPhase).find(t=>t.status!=='Complete'):tasks.at(-1);
  $('#edition').textContent='Updated '+date(updates[0].date);
  buildSearch();bind();render();
}
boot().catch(err=>{
  $('#content').innerHTML=`<h1>Field manual unavailable</h1><p>Open the guide on GitHub Pages or use a local web server, then refresh.</p><a class="action" href="${repo}/tree/main/docs">Open the guide files</a>`;
  console.error(err);
});
