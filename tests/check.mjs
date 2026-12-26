import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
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
for (const u of updates) {
  assert(steps.has(u.milestone) && (!u.chapter || topics.has(u.chapter)));
  assert(u.type && u.title && u.detail && /^\d{4}-\d{2}-\d{2}$/.test(u.date));
  assert.equal(new Date(u.date).toISOString().slice(0,10),u.date);
}
new Script(read('manual.js'));
for (const file of ['manual.css','index.html','assets/title.svg','assets/badge.svg','assets/frontier.webp']) assert(existsSync(path(file)),file);
console.log(phases.length+' phases, '+chapters.length+' chapters, '+milestones.length+' milestones and '+updates.length+' updates checked.');
