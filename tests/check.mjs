import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {readFileSync, existsSync, readdirSync} from 'node:fs';
import {Script} from 'node:vm';
const path = name => new URL('../docs/'+name, import.meta.url);
const read = name => readFileSync(path(name),'utf8');
const chapters=JSON.parse(read('chapters.json'));
const {phase,milestones,updates}=JSON.parse(read('progress.json'));
function unique(values) {
  assert(values.length && new Set(values).size===values.length);
  for (const id of values) assert.match(id,/^[a-z][a-z0-9-]*$/);
  return new Set(values);
}
const topics=unique(chapters.map(c=>c.id));
const steps=unique(milestones.map(m=>m.id));
const phases=JSON.parse(read('phases.json'));
unique(phases.map(p=>p.id));
assert.deepEqual(phases.map(p=>p.id),['original','art','infrastructure','prototype']);
assert.deepEqual(phases.flatMap(p=>p.milestones),milestones.map(m=>m.id));
for(const p of phases){
  assert(p.title && p.label && p.question && p.deliverable && p.exit && p.focus.length && p.milestones.length);
  for(const [title,body] of p.focus)assert(title && body);
  assert(p.chapters.length && p.chapters.every(id=>topics.has(id)));
}
unique(updates.map(u=>u.id));
assert(phase.length);
for (const m of milestones) {
  assert(['Complete','In progress','Planned','Blocked'].includes(m.status));
  assert(m.tasks.length && m.goal && m.test && m.title);
  for (const [text,done] of m.tasks) assert(text.length && typeof done==='boolean');
  assert.equal(m.status==='Complete',m.tasks.every(t=>t[1]),m.id);
  if(m.status==='Planned') assert(!m.tasks.some(t=>t[1]));
}
for (const c of chapters) {
  assert(steps.has(c.milestone) && c.title && c.lead && c.sections.length);
  unique(c.sections.flatMap(s=>[s[3]?.id||s[1].toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-+$/,''),...(s[3]?.route||[]).map(r=>r.id)]));
  for(const [state,title,body,extra] of c.sections){
    assert(['Confirmed','Evidence','Memory','Open','Proposed'].includes(state) && title && body);
    if(!extra)continue;
    assert(extra.label && extra.id);
    for(const [heading,text] of extra.points||[])assert(heading && text);
    for(const [name,material,rgb] of extra.palette||[]){
      assert(name && material && extra.caption);
      assert.match(rgb,/^#[0-9a-f]{6}$/);
    }
    for(const [door,from,to] of extra.timing||[]){
      assert(door>0 && from>=0 && from<to && to<=10 && extra.note && extra.compare);
    }
    for(const r of extra.route||[]){
      assert(r.name && r.evidence && r.reading && r.test);
      assert(r.counts.length===3 && r.counts.every(n=>Number.isInteger(n) && n>=0));
    }
  }
}
const study=chapters.find(c=>c.id==='icnus');
assert(study && study.milestone==='assessment' && phases[0].chapters.includes(study.id));
const route=study.sections.find(s=>s[3]?.route)[3].route;
assert.deepEqual(route.map(r=>r.id),'west1 west2 west3a west3b west4a west4b west5b west6a west6b west6c west6d west6e'.split(' '));
assert.deepEqual([0,1,2].map(i=>route.reduce((sum,r)=>sum+r.counts[i],0)),[66,50,16]);
assert.deepEqual(study.sections.find(s=>s[3]?.timing)[3].timing,[[1,0,4],[4,3,5],[3,4,8],[2,6,9]]);
const atlas=JSON.parse(read('choreography.json'));
const art=chapters.find(c=>c.id==='concepts').sections;
const plates=unique(art.map(s=>s[3].id));
assert.equal(plates.size,6);
assert(phases[0].chapters.includes('choreography') && phases[1].chapters.includes('concepts'));
assert.deepEqual(atlas.map(p=>[p.id,p.name]),route.map(r=>[r.id,r.name]));
const sceneIDs=new Set();
const point=([x,y])=>assert(Number.isInteger(x)&&x>=0&&x<=660&&Number.isInteger(y)&&y>=0&&y<=522);
for(const plan of atlas){
  assert(plan.question && plan.events[plan.focus] && (!plan.art || plates.has(plan.art)));
  assert.equal(plan.portals.length,2);
  for(const {at,label} of plan.portals){point(at);point(label);}
  assert.equal(plan.bands.length,4);
  for(const d of plan.bands)assert.match(d,/^(M[\d ]+Z)+$/);
  for(const [i,event] of plan.events.entries()){
    sceneIDs.add(plan.id+'/'+String.fromCharCode(97+i));
    assert(event.title && event.summary && event.test && (event.trap || event.beats.length));
    if(event.targets.length)assert(event.targetsLabel);
    for(const p of [event.pin,event.at,...event.targets,...event.track])point(p);
    for(const [offset,body] of event.beats||[])assert(offset && body);
    for(const other of plan.events.slice(0,i)){
      assert(Math.hypot(...event.pin.map((v,j)=>v-other.pin[j]))>=48,'Overlapping pins on '+plan.id);
    }
  }
}
assert.equal(sceneIDs.size,47);
const trap=atlas.find(p=>p.id==='west4a').events[4].trap;
assert.deepEqual(trap.gates.map(g=>[g.id,g.door,g.actor]).sort((a,b)=>a[1]-b[1]),study.sections.find(s=>s[3]?.timing)[3].timing);
const studies=new Script(read('studies.js'));
const scope={};
studies.runInNewContext(scope);
const timeline=scope.trapBeats(trap);
const controls={'#deck':{},'#trap-time':{value:4,setAttribute(){}},'.scrub output':{}};
scope.$=selector=>controls[selector];
scope.$$=()=>[];
scope.startClock({trap});
assert.match(controls['#deck'].innerHTML,/YARD PLAN/);
assert.equal(controls['.scrub output'].textContent,'0.4 s · Door 3 + Bandit 1');
assert.deepEqual(Array.from(timeline,row=>row[2]),[0,3,4,5,6,8,9]);
assert.equal(timeline[2][1],'Door 3 + Bandit 1');
assert(read('index.html').includes('ambush.css')&&read('ambush.css').length);
assert(read('index.html').indexOf('ambush.js')>=0 && read('index.html').indexOf('ambush.js')<read('index.html').indexOf('studies.js'));
new Script(read('ambush.js')).runInNewContext(scope);
const bearings=station=>Array.from(scope.sightData(station,0),m=>m.bearing);
const frame=(station,turn)=>Array.from(scope.sightData(station,turn),m=>m.state);
assert.deepEqual(bearings(0),[1,-25,13,40]);
assert.deepEqual(bearings(1),[3,-42,23,92]);
assert.deepEqual(bearings(2),[13,-54,45,117]);
assert.deepEqual(frame(0,0),['In view','Blocked','In view','In view']);
assert.deepEqual(frame(1,0),['In view','In view','In view','Right']);
assert.deepEqual(frame(1,92),['Left','Left','Left','In view']);
assert.deepEqual(frame(2,0),['In view','Left','In view','Right']);
assert.equal(frame(2,-140)[3],'Left');
const pair=i=>scope.firstPair(scope.sightData(i,0));
assert.deepEqual([0,1,2].map(i=>[pair(i).aim,pair(i).gap]),[[21,39],[48,89],[65,103]]);
assert.deepEqual(frame(1,pair(1).aim),['In view','Left','In view','In view']);
assert.deepEqual(frame(2,pair(2).aim),['Left','Left','In view','Right']);
for(let i=0;i<3;i++){
  for(let turn=-140;turn<=140;turn++){
    const marks=scope.sightData(i,turn);
    assert(marks.some(m=>m.state!=='In view'));
    assert(!scope.sightPlot(trap,i,turn,marks).match(/NaN|undefined/));
  }
}
assert.deepEqual(JSON.parse(new Script('JSON.stringify(yardMarks.map(yardPoint))').runInNewContext(scope)),trap.gates.map(g=>g.end));
assert.deepEqual(Array.from(scope.banditMotion(trap),m=>[m.id,m.cue,m.head.toFixed(2),m.end.toFixed(2)]),[
  [1,.4,'0.71','1.71'],[4,.5,'0.81','1.81'],[3,.8,'1.11','2.11'],[2,.9,'1.21','2.21']
]);
const outpost=updates.find(u=>u.id==='outpost-sightlines');
assert.equal('guide/'+outpost.chapter+'/'+outpost.section,new Script('ambushRoute').runInNewContext(scope));
console.log('Three viewpoints, 843 view angles, four climb projections and the Outpost One link checked.');
assert(read('index.html').includes('pursuit.js'));
new Script(read('pursuit.js')).runInNewContext(scope);
const runs=JSON.parse(read('pursuit.json'));
const trials=updates.find(u=>u.id==='outpost-trials');
const studyPath='guide/'+trials.chapter+'/'+trials.section;
assert.equal(studyPath,new Script('trialRoute').runInNewContext(scope));
assert.equal(scope.isTrialLink('#'+studyPath+'bad'),false);
assert.deepEqual(runs.map(r=>r.condition+r.run),['walk1','walk2','wait1','wait2','fire1','fire2','deep1','deep2']);
const seconds=runs[0].frames.map(f=>f[0]);
assert(seconds.every((t,i)=>!i||seconds[i-1]<t));
assert.equal(seconds[0],2.6);
assert.equal(seconds.at(-1),20);
for(const t of [3.1,6.6,8.4,12,13.8,18.4])assert(seconds.includes(t));
const fallback=scope.trialSelection(runs,'#'+studyPath+'/bogus/4/180/0');
assert.deepEqual([fallback.record.condition,fallback.record.run,seconds[fallback.index],fallback.focus],['deep',1,12,2]);
let samples=0;
for(const r of runs){
  assert.deepEqual(r.frames.map(f=>f[0]),seconds);
  for(const events of [r.firstShot,r.porch,r.bend]){
    assert.equal(events.length,4);
    assert(events.every(t=>t===null||seconds.includes(t)));
  }
  assert.equal(r.firstShot[0],3.1);
  assert.equal(r.firstShot[3],null);
  assert.equal(r.porch[1],6.6);
  assert.deepEqual(r.bend,r.condition==='deep'?[18.4,8.4,13.8,null]:[null,null,null,null]);
  assert(r.frames.at(-1)[1]<r.frames[seconds.indexOf(6.6)][1]);
  assert.equal(scope.trialRows(r).match(/data-trace=/g).length,4);
  for(const [i,[t,hp,...points]] of r.frames.entries()){
    assert(hp>0&&hp<=100&&points.length===5);
    assert(points.every(([x,y])=>x>=0&&x<=836&&y>=-64&&y<=626));
    for(let actor=1;actor<=4;actor++){
      const state=scope.trialSelection(runs,['#'+studyPath,r.condition,r.run,t,actor].join('/'));
      assert(state.record===r&&state.index===i&&state.focus===actor);
      const plot=scope.pursuitPlan(r.frames,i,actor);
      assert(!/NaN|undefined/.test(plot));
      const labels=scope.badgeSites(points,actor);
      for(const {id,x,y,a,b} of labels){
        assert.deepEqual([x,y],points[id]);
        assert(labels.every(p=>p.id===id||Math.hypot(a-p.a,b-p.b)>=52));
      }
      samples++;
    }
  }
}
console.log(runs.length+' pursuit trials and '+samples+' shareable views checked.');
const spec=chapters.find(c=>c.id==='outpost');
assert(spec&&spec.milestone==='assessment');
assert(phases[0].chapters.includes(spec.id)&&phases[3].chapters.includes(spec.id));
assert(updates.some(u=>u.id==='outpost-spec'&&u.chapter===spec.id));
assert(read('index.html').includes('outpost.js')&&read('index.html').includes('outpost.css')&&read('outpost.css').length);
new Script(read('outpost.js')).runInNewContext(scope);
const situations=new Script('caseList').runInNewContext(scope)(spec);
const checks=new Script('checkList').runInNewContext(scope)(spec);
const plans=new Script('postPlans').runInNewContext(scope);
assert.deepEqual([...unique(situations.map(t=>t.id))],Object.keys(plans));
assert.deepEqual(situations.map(t=>t.test),['03','04','05','06','08','09']);
assert.equal(checks.length,12);
assert.equal(scope.postSelection(spec,'invalid').id,'heard');
scope.esc=s=>s;
scope.icon=scope.studyHeader=scope.studyEnd=scope.tag=scope.fieldNotes=()=>'';
const specPaths=new Set(scope.outpostSearch(spec).map(s=>s.url));
assert.equal(specPaths.size,checks.length+situations.length);
for(const s of situations){
  assert(s.label&&s.title&&s.voice&&s.setup&&s.response&&s.choice&&s.cue);
  const plan=plans[s.id];
  assert.equal(plan.men.length,4);
  for(const pos of [plan.player,...plan.men.filter(Boolean)]){
    assert(pos[0]>=23&&pos[0]<=667&&pos[1]>=23&&pos[1]<=433);
  }
  const test='guide/outpost/tests/'+s.test;
  const link='guide/outpost/handoff/'+s.id;
  const page=scope.outpostView(spec,'handoff',s.id);
  assert(!/NaN|undefined/.test(page));
  assert(page.includes('data-situation="'+s.id+'" aria-pressed="true"'));
  assert(page.includes('data-share="'+link+'"'));
  assert(scope.caseView(s).includes('href="#'+test+'"'));
  assert(specPaths.has(test)&&specPaths.has(link));
}
for(const [i,check] of checks.entries()){
  assert(check.length===3&&check.every(Boolean));
  const num=String(i+1).padStart(2,'0');
  assert(specPaths.has('guide/outpost/tests/'+num));
  const row=scope.testRow(check,i,situations,num);
  assert(row.includes('chosen')&&row.includes('id="case-'+num+'"'));
}
assert.deepEqual(Array.from(plans.heard.player),Array.from(plans.cut.player));
assert(!plans.cut.message&&plans.heard.message.includes(2));
console.log('Outpost One specification, six diagrams, twelve test descriptions and eighteen links checked.');
const alliance=chapters.find(c=>c.id==='alliance');
assert(alliance&&phases[0].chapters.includes(alliance.id)&&phases[3].chapters.includes(alliance.id));
assert(updates.some(u=>u.id==='ferrin-alliance'&&u.chapter===alliance.id));
assert(read('index.html').includes('ferrin.js')&&read('index.html').includes('ferrin.css')&&read('ferrin.css').length);
const ferrin=JSON.parse(read('ferrin.json'));
new Script(read('ferrin.js')).runInNewContext(scope);
assert.deepEqual(ferrin.map(r=>r.id),['quiet','ceiling','grate']);
const metrics=new Script('ferrinMetrics').runInNewContext(scope);
for(const r of ferrin){
  assert.equal(r.runs.length,2);
  for(const [rep,series] of r.runs.entries()){
    assert.equal(series.length,101);
    for(const [i,frame] of series.entries()){
      const [time,robots,xenomes,tubes,xr,rx,rt,player,distinct,shots,open]=frame;
      assert.equal(time,i/5);
      assert.equal(frame.length,11);
      assert(frame.slice(1).every(n=>Number.isInteger(n)&&n>=0));
      assert(robots<=7&&xenomes<=5&&tubes<=2);
      assert(xr<=xenomes&&rx+rt<=robots&&distinct<=Math.min(xr,robots));
      assert.equal(distinct===0,xr===0);
      assert(!rx||xenomes>0);
      assert(!rt||tubes>0);
      assert.equal(player,0);
      assert.equal(shots,Number(r.id!=='quiet'&&time>=2.2));
      assert.equal(open,Number(r.id==='grate'&&time>=2.2));
    }
    assert.equal(series.find(s=>s[4]&&s[5])[0],1.4);
    assert.deepEqual(series[10].slice(1,6),[7,5,2,1,1]);
    assert.equal(series[20][4],r.id==='quiet'?1:5);
    assert(r.id==='quiet'?series[20][8]===1:[3,4].includes(series[20][8]));
    for(const [m,[,index,max]] of metrics.entries()){
      assert(series.every(s=>s[index]<=max));
      const row=scope.ferrinRow(r,rep,m,20);
      assert(!row.match(/undefined|NaN|Infinity/));
      assert(row.includes('left:20%')&&row.includes('>'+series[20][index]+'<span'));
    }
  }
}
assert.deepEqual(ferrin[2].runs.map(s=>s.at(-1).slice(1,3)),[[5,0],[4,3]]);
for(const id of ['clash','friendly-fire','core','mainframe','method']){
  assert(alliance.sections.some(s=>s[3].id===id));
  assert(scope.ferrinPanel(id,ferrin).includes('<'));
}
for(const link of ['carried','panel','lost']){
  for(const stage of ['search','found','down']){
    const [source,line,why]=scope.bridgeReply(link,stage);
    assert(source&&why);
    assert.equal(!line,stage==='found'||(stage==='down'&&link!=='panel'));
  }
}
assert.match(scope.bridgeReply('panel','down','no')[2],/No read starts/);
assert.match(scope.bridgeReply('panel','down','yes')[2],/disconnect early/);
console.log('Ferrin Moon study, 606 samples, eight comparisons and drawbridge decisions checked.');
const design=chapters.find(c=>c.id==='architecture');
assert(design&&design.milestone==='assessment');
assert(updates.some(u=>u.id==='ai-architecture'&&u.chapter===design.id));
assert(['original','infrastructure','prototype'].every(id=>phases.find(p=>p.id===id).chapters.includes(design.id)));
assert(!milestones.find(m=>m.id==='encounter').tasks.find(([task])=>task.includes('AI-01'))[1]);
assert(read('index.html').includes('architecture.js')&&read('index.html').includes('architecture.css')&&read('architecture.css').length);
new Script(read('architecture.js')).runInNewContext(scope);
const {aiExamples,aiChecks,aiTraceLink}=new Script('({aiExamples,aiChecks,aiTraceLink})').runInNewContext(scope);
const examples=aiExamples(design),specTests=aiChecks(design);
assert.deepEqual(examples.map(x=>x.id),['bridge','hit','call','hall']);
const testIDs=unique(specTests.map(t=>t[0]));
assert.equal(testIDs.size,10);
const pathsAI=new Set(scope.architectureSearch(design).map(e=>e.url));
const aiRendered=scope.architectureView(design);
assert(aiRendered.includes('href="#guide/architecture/signal-bend"'));
assert(aiRendered.includes('href="#guide/architecture/autonomy"') && aiRendered.includes('id="autonomy"'));
assert(aiRendered.includes('64 automated checks passed') && aiRendered.includes('Search handoff'));
assert(updates.some(u=>u.id==='autonomous-pair' && u.milestone==='encounter'));
assert(aiRendered.includes('id="signal-bend"') && aiRendered.includes('10.15 s'));
assert(updates.some(u=>u.id==='signal-bend' && u.milestone==='encounter'));
assert(!milestones.find(m=>m.id==='encounter').tasks.find(([task])=>task.includes('memory panel hidden'))[1]);
assert(!aiRendered.includes('undefined'));
const flowLinks=Array.from(scope.aiFlow().matchAll(/href="#guide\/architecture\/([a-z-]+)"/g),m=>m[1]);
assert.equal(flowLinks.length,8);
assert(flowLinks.every(id=>design.sections.some(s=>s[3].id===id)));
for(const [,,,extra] of design.sections){
  assert(aiRendered.includes('id="'+extra.id+'"'));
  if(extra.matrix)assert(extra.matrix.every(r=>r.length===3&&r.every(Boolean)));
  for(const [,path] of [...(extra.links||[]),...(extra.examples||[]).map(e=>e.ref)]){
    const [id,slug,marker]=path.split('/');
    const chapter=chapters.find(c=>c.id===id);
    assert(chapter,path);
    if(!slug)continue;
    if(id==='choreography'){assert.equal(path,studyPath.slice(6));continue;}
    assert(chapter.sections.some(s=>s[3]?.id===slug),path);
    if(id==='outpost'&&marker)assert(specPaths.has('guide/'+path));
    if(id==='architecture'&&marker){
      const {item,bits}=scope.aiExampleState(design,marker);
      assert.equal(aiTraceLink(item,bits),'guide/'+path);
    }
  }
}
for(const [id,title,setup,pass,example] of specTests){
  assert(title&&setup&&pass&&pathsAI.has('guide/architecture/tests/'+id));
  assert(scope.architectureView(design,'tests',id).includes('id="ai-test-'+id+'" class="ai-test ai-highlight"'));
  if(example){
    const {item,bits}=scope.aiExampleState(design,example);
    assert.equal(item.id+'-'+bits,example);
    assert.equal(scope.aiLinkedTest(item,bits),id);
  }
}
for(const item of examples){
  assert.equal(item.options.length,3);
  assert(testIDs.has(item.test)&&pathsAI.has(aiTraceLink(item,item.initial)));
  for(let i=0;i<8;i++){
    const bits=i.toString(2).padStart(3,'0');
    const marker=item.id+'-'+bits;
    const result=scope.aiDecision(item.id,bits);
    assert(result.title&&result.cue&&result.steps.length===3);
    const selected=scope.aiExampleState(design,marker);
    assert.equal(selected.item.id,item.id);
    assert.equal(selected.bits,bits);
    const page=scope.architectureView(design,'trace',marker);
    assert(page.includes('data-share="guide/architecture/trace/'+marker+'"')&&page.includes(result.title));
    assert(page.includes('data-ai-check href="#guide/architecture/tests/'+scope.aiLinkedTest(item,bits)+'"'));
    assert.equal((page.match(/<input\b[^>]*\schecked\b/g)||[]).length,[...bits].filter(b=>b==='1').length);
    if(item.id==='bridge')assert.equal(result.committed,[4,5].includes(i));
    if(item.id==='hit'){
      assert.equal(result.defensive,[4,6].includes(i));
      assert.equal(result.restricted,[6,7].includes(i));
    }
    if(item.id==='call'){
      assert.equal(result.dispatched,i===5);
      assert.equal(result.received,[4,5].includes(i));
    }
    if(item.id==='hall')assert.equal(result.target,['none','none','player','player','rustbit','rustbit','rustbit','player'][i]);
  }
}
for(const bad of ['bridge-0101','hit-','hall-2','other-000','call-<b>']){
  const {item,bits}=scope.aiExampleState(design,bad);
  assert.equal(bits,item.initial);
}
console.log('AI-01 design examples, all 32 combinations, ten future test descriptions and their links checked.');
for(const [,,,extra] of art){
  assert(extra.alt && extra.detail && (!extra.study || (extra.link && sceneIDs.has(extra.study))));
  for(const suffix of ['original.jpg','concept.webp','thumb.webp']){
    const data=readFileSync(path('assets/studies/'+extra.id+'-'+suffix));
    if(suffix.endsWith('jpg'))assert.equal(data.readUInt16BE(),0xffd8);
    else assert.equal(data.toString('ascii',8,12),'WEBP');
  }
}
assert(read('index.html').includes('studies.js')&&read('index.html').includes('studies.css')&&read('studies.css').length);
console.log(atlas.length+' maps, '+sceneIDs.size+' scenes, '+timeline.length+' ambush instants and '+plates.size+' comparison pairs checked.');
for (const u of updates) {
  assert(steps.has(u.milestone) && (!u.chapter || topics.has(u.chapter)));
  assert(u.type && u.title && u.detail && /^\d{4}-\d{2}-\d{2}$/.test(u.date));
  assert.equal(new Date(u.date).toISOString().slice(0,10),u.date);
}
new Script(read('manual.js'));
const source=chapters.find(c=>c.id==='source-models');
assert.equal(source.title,'Source Models');
assert(phases[0].chapters.includes(source.id)&&phases[1].chapters.includes(source.id));
assert(updates.some(u=>u.chapter===source.id));
const viewer=read('source-models/index.html');
assert.match(read('manual.js'),/src="\.\/source-models\//);
assert(viewer.includes("connect-src 'self'")&&viewer.includes('webkitdirectory'));
for(const [,url] of viewer.matchAll(/(?:src|href)="([^"]+)"/g)){
  const asset=url.split('?')[0];
  assert.match(asset,/^[\w.-]+$/);
  assert(existsSync(path('source-models/'+asset)),asset);
  if(asset.endsWith('.js'))new Script(read('source-models/'+asset));
}
for(const name of readdirSync(path('source-models/')))assert.match(name,/^projects$|\.(js|html|css|svg|txt)$/);
const studio={window:{}};
for(const file of ['catalog','sources'])new Script(read('source-models/'+file+'.js')).runInNewContext(studio);
const {Library,Sources}=studio.window;
assert.deepEqual(Object.keys(Library),['models','maps']);
const {models,maps}=Library;
assert.equal(new Set(models.map(m=>m.id)).size,299);
assert.equal(new Set(models.map(m=>m.file.toLowerCase())).size,299);
assert.equal(models.reduce((count,m)=>count+m.seqs,0),1651);
assert.equal(models.reduce((count,m)=>count+m.textures,0),893);
assert.equal(maps.length,72);
for(const m of models){
  assert.match(m.file,/^[\w/-]+\.mdl$/i);
  assert(m.name&&m.type&&m.bones>0);
  for(const [key,refs] of Object.entries(m.levels)){
    assert(maps.some(map=>map.id===key));
    assert(refs.every(r=>r.kind&&Number.isInteger(r.n)&&r.n>0));
  }
}
const mockFile=name=>({webkitRelativePath:'Gunman/rewolf/models/'+name,arrayBuffer:async()=>new ArrayBuffer(8)});
const folder=Sources.fromFiles(models.flatMap(m=>[m.file,m.side].filter(Boolean).map(mockFile)));
assert.equal(folder.models.length,299);
const [mainFile,companion]=await folder.getBytes('w_crowbar');
assert(mainFile.length===8&&companion.length===8);
assert.throws(()=>Sources.fromFiles([mockFile('w_crowbar.mdl')]),/w_crowbart\.mdl/);
assert.throws(()=>Sources.fromFiles([mockFile('other/bandit.mdl')]),/No matching models/);
assert.equal(Sources.fromFiles([mockFile('BANDIT.MDL')]).models.length,1);
assert.match(Sources.references(),/gunmantrooper\.mdl/);
const published=readdirSync(path('source-models/projects/'));
const packages=Array.from(models,m=>m.id+'.zip');
const sheets=Array.from({length:Math.ceil(models.length/25)},(_,i)=>'preview-'+i+'.webp');
assert.deepEqual(published.sort(),[...packages,...sheets].sort());
console.log('Source Models catalog, viewer files and folder selection checked.');
for (const file of ['manual.css','index.html','assets/title.svg','assets/badge.svg','assets/frontier.webp']) assert(existsSync(path(file)),file);
console.log(phases.length+' phases, '+chapters.length+' chapters, '+milestones.length+' milestones and '+updates.length+' updates checked.');

{
  // Exercise the same indexed geometry, links and route records used in WebGL.
  const atlasEnv={window:{}};
  const asset=name=>'source-levels/'+name;
  const levelPage=read(asset('index.html'));
  assert(chapters.find(c=>c.id==='source-levels' && c.title==='Source Levels'));
  assert.match(read('manual.js'),/src="\.\/source-levels\//);
  for(const [,file] of levelPage.matchAll(/(?:src|href)="([\w.-]+)(?:\?v=\d+)?"/g)){
    assert(existsSync(path(asset(file))),file);
    if(file.endsWith('.js'))new Script(read(asset(file)));
  }
  for(const file of ['catalog','routes','data','models','equipment','sounds'])new Script(read(asset(file+'.js'))).runInNewContext(atlasEnv);
  const {LIBRARY,WALKTHROUGHS}=atlasEnv.window;
  const {ATLAS_GAME:game,ATLAS_SOUND:sound}=atlasEnv.window;
  const playFiles=new Set(),checkedMaps=new Set();
  function bundle(names){
    return Buffer.concat(names.map(name=>{
      assert.match(name,/^(?:hands|impact|motion|sound)\d+(?:-\d+)?\.atlas$/);
      playFiles.add(name);
      return readFileSync(path(asset('play/'+name)));
    }));
  }
  function record(files){
    const bytes=gunzipSync(bundle(files)),end=bytes.readUInt32LE(0)+4;
    return [JSON.parse(bytes.toString('utf8',4,end)),bytes.subarray(end)];
  }
  assert.equal(Object.keys(game.armory).length,8);
  for(const [name,files] of Object.entries(game.armory)){
    const [obj,bytes]=record(files);
    const held=atlasEnv.Studio.decode(obj,name,bytes);
    assert(held.textures.length && held.sequences.length && held.parts.length);
    for(const seq of held.sequences)assert(held.poseAt(seq,seq.duration*.55).flat().every(Number.isFinite));
  }
  for(const files of Object.values(game.motion)){
    if(playFiles.has(files[0]))continue;
    const [rows,bytes]=record(files);
    assert.equal(bytes.length,0);
    for(const [name,order,clips] of rows){
      assert.deepEqual(game.motion[name],files);
      assert(order.every(n=>n>=0||clips[-1-n]));
    }
  }
  for(const files of Object.values(game.points)){
    if(playFiles.has(files[0]))continue;
    const [rows,bytes]=record(files);
    let length=0;
    for(const [name,heads,size] of rows){
      assert.deepEqual(game.points[name],files);checkedMaps.add(name);
      assert.equal(size%20,0);assert(heads.every(x=>x<size/20));
      length+=size;
    }
    assert.equal(bytes.length,length);
  }
  const banks=sound.banks.map(bundle),ends=banks.map(()=>0);
  assert.equal(sound.index.length,833);
  for(const [k,at,n,hz,bits] of sound.index){
    assert.equal(at,ends[k]);ends[k]+=n;
    assert([8,16].includes(bits)&&[11025,22050,44100].includes(hz));
    const pcm=gunzipSync(banks[k].subarray(at,at+n));
    assert(pcm.length>0 && (pcm.length*8)%bits===0);
  }
  assert(banks.every((b,k)=>b.length===ends[k]));
  assert(Object.values(sound.cues).flat().every(id=>sound.index[id]));
  assert.deepEqual([...playFiles].sort(),readdirSync(path(asset('play/'))).sort());
  console.log('Checked 8 weapon models, combat animation, hit detection and '+sound.index.length+' audio clips.');
  const resources=new Set();
  function resource(file){
    assert.match(file,/^[\w-]+\.(atlas|webp)$/);
    resources.add(file);
    return readFileSync(path(asset('views/'+file)));
  }
  function unpack(files){
    const bytes=gunzipSync(Buffer.concat(files.map(resource)));
    const end=4+bytes.readUInt32LE(0);
    const json=bytes.toString('utf8',4,end);
    assert.doesNotMatch(json,/[a-z]:[\\\/]|[\\\/]users[\\\/]/i);
    return [JSON.parse(json),bytes.subarray(end)];
  }
  const checked=new Set();
  let stops=0,visits=0,faces=0,entities=0;
  assert.equal(LIBRARY.catalog.length,72);
  for(const map of LIBRARY.catalog){
    assert(checkedMaps.has(map.id),map.id);
    const scene=atlasEnv.BSP.parse(...unpack(map.views));
    assert.equal(scene.entities.length,map.entities,map.id);
    assert.equal(scene.faces.length,map.faces,map.id);
    assert(scene.clips.size>0);
    assert(scene.faces.every(f=>f.points.length>=3 && f.points.every(p=>p.every(Number.isFinite))));
    assert.equal(scene.entities.reduce((n,e)=>n+e.outputs.length,0),map.edges,map.id);
    faces+=map.faces;entities+=map.entities;
    const routes=WALKTHROUGHS[map.id];
    assert(routes?.length,map.id);
    for(const route of routes){
      assert(route.points.length && route.stops.length,map.id);
      if(route.next)assert(WALKTHROUGHS[route.next],map.id);
      for(const stop of route.stops){
        assert(route.points[stop.i],map.id);
        assert(stop.ids.every(id=>scene.entities[id]),map.id);
      }
      visits++;stops+=route.stops.length;
    }
    for(const files of [...map.paint||[],...map.figures||[]]){
      if(checked.has(files[0]))continue;
      const [items,bytes]=unpack(files);
      assert.equal(bytes.length,items.reduce((n,x)=>n+x[2],0));
      checked.add(files[0]);
    }
    const sky=LIBRARY.skyPacks[map.sky];
    if(!resources.has(sky))assert.equal(resource(sky).toString('ascii',8,12),'WEBP');
  }
  assert.deepEqual([...resources].sort(),readdirSync(path(asset('views/'))).sort());
  console.log('Source Levels checked '+faces+' faces, '+entities+' entities, '+visits+' routes and '+stops+' stops.');
}
