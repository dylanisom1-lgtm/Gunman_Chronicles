'use strict';
// An annotation is tied to a named target, never inferred by sorting file offsets.
const notes={
  mayan6:{
    last_attack_multi:['Scorpion ambush','The trigger targets a controller with five scorpion sequences. Each sequence points to an individual actor.'],
    forest_mm:['Forest wall & microraptors','The controller addresses the wall in stages. One cue reaches five makers named mini_monsters.'],
    gator_release_mm:['Gator release','Follow the release line to a spoken cue and the two doors sharing the name gator_door.'],
    make_raptor1:['Raptor spawn','The one-shot volume addresses a raptor maker in a separate passage. Compare the two positions.'],
    bandit_talk1_mm:['Courtyard conversation','The controller cues two bandit lines. The nearby hanging raptor belongs to a separate setup.'],
    radio_mm:['Radio message','The first screen and speech cues share the same start time. The screen gets a second cue four seconds later.']
  },
  west4a:{
    trapdoors_mm:['Trapdoor ambush','A narrow strip across the yard addresses four rotating doors and four bandit sequences. The first door is cued immediately. The last actor cue is at 0.9 seconds.'],
    demo_mine_mm:['Demolition sequence','Follow the controller into demo1_ss1 and use the actor links to find the demolition man.'],
    gunman1_sent:['Wounded gunman','This volume targets the gunman’s scripted line. Inspect the speaker and the nearby doorway.']
  }
};
function brief(e){return notes[state.level.record.id]?.[e.p.target];}
function describe(e){
  const {p,c}=e;
  if(brief(e))return brief(e)[1];
  if(c==='monstermaker')return 'Spawns '+BSP.pretty(p.monstertype).toLowerCase()+'. '+(p.monstercount==='-1'?'The count is set to unlimited.':p.monstercount?'Configured count: '+p.monstercount+'.':'')+(p.m_imaxlivechildren?' Up to '+p.m_imaxlivechildren+' active at a time.':'')+' Actual spawns depend on activation and space.';
  if(c==='trigger_changelevel')return 'Connects to '+(p.map||'a neighboring map')+(p.landmark?' through the landmark '+p.landmark:'')+'.';
  if(c==='multi_manager')return 'Schedules named targets after activation. Delays are local to this controller. Several entities can share a single target name.';
  if(c==='trigger_once')return 'A single-use trigger volume.'+(p.target?' It addresses '+p.target+'.':'');
  if(c==='trigger_multiple')return 'A repeatable trigger volume.'+(p.wait?' Wait setting: '+p.wait+' s.':'');
  if(c==='trigger_hurt')return 'A damage volume.'+(p.dmg?' The damage setting is '+p.dmg+'.':'');
  if(c==='trigger_relay')return 'A point controller that relays a signal to another named entity.';
  if(c==='trigger_auto')return 'Automatic trigger logic. Its position marks the controller, not a touch zone.';
  if(c==='trigger_changetarget')return 'Redirects the target of '+p.target+' to '+p.m_isznewtarget+'.';
  if(c==='trigger_autosave')return 'A volume for triggering an automatic save.';
  if(c==='trigger_transition')return 'A transition boundary used with a change of level.';
  if(c==='scripted_sequence'||c==='aiscripted_sequence')return 'Script position for '+(p.m_iszentity||'an actor')+(p.m_iszplay?' using the '+p.m_iszplay+' animation':'')+'. The actor may start elsewhere.';
  if(c==='scripted_sentence')return 'A scripted speech cue'+(p.sentence?' for '+p.sentence:'')+'.';
  if(c==='path_corner'||c==='path_track')return 'A waypoint. Follow its target to trace the authored route.';
  if(e.type==='start')return 'A player start stored in the map. Returning from an adjacent level can place the player relative to a transition landmark.';
  if(e.type==='encounter')return 'Placed directly in the map.'+(p.netname?' Group name: '+p.netname+'.':'')+' Placement alone does not establish hostility or when the actor becomes active.';
  if(e.type==='pickup')return 'An item or supply placed directly in the level.';
  if(e.model>0)return 'A brush entity built from '+num(state.level.models[e.model].count)+' compiled faces. Coordinates show the center of its world-space bounds.';
  return e.pos?'The marker uses the entity’s original map coordinates.':'This record has no position in the level.';
}
function eventName(e){
  const n=brief(e);if(n)return n[0];
  const label=e.p.target||e.p.killtarget;
  if(!label)return e.title;
  return BSP.pretty(label.replace(/(_mm|_multi|_ss)$/i,''));
}
function renderGuide(){
  const {record:r,groups:g,entities}=state.level;
  const controllers=entities.filter(e=>e.c==='multi_manager');
  const makers=g.encounter.filter(e=>e.c==='monstermaker');
  const events=g.trigger.filter(e=>e.volume&&(e.p.target||e.p.killtarget)&&!['trigger_transition','trigger_changelevel'].includes(e.c));
  const actions=g.use.filter(e=>e.p.target&&e.outputs.length);
  const title=r.group===7?'Multiplayer map':r.group===6?'Cinematic map':'Level overview';
  const blocks=(label,list,format=item)=>list.length?'<div class="guide-section"><div class="section-title"><h3>'+label+'</h3><span class="count">'+list.length+'</span></div>'+list.map(e=>format(e)).join('')+'</div>':'';
  const overview='<div class="section-title"><h3>'+title+'</h3></div><p class="guide-intro">'+(g.encounter.length-makers.length)+' placed actors or hazards and '+makers.length+' encounter spawners. '+g.trigger.length+' trigger zones and '+controllers.length+' timed controllers. Select an entry to inspect its links.</p>';
  $('guidePane').innerHTML='<button class="walk-link" data-action="walkList">'+icon('route')+'<span>Open walkthrough</span>'+icon('chevron-right')+'</button>'+overview+
    blocks('Starts & transitions',[...g.start,...g.exit],e=>item(e,e.type==='exit'?'To '+(LIBRARY.catalog.find(r=>r.id===BSP.lower(e.p.map))?.name||e.p.map):e.title,e.type==='exit'?e.p.map+' · '+(e.p.landmark||'changelevel'):vec(e.pos)))+
    blocks('Triggered events',events,e=>item(e,eventName(e),e.c+' → '+(e.p.target||e.p.killtarget)))+
    blocks('Interactive events',actions,e=>item(e,eventName(e),e.c+' → '+e.p.target))+
    blocks('Timed sequences',controllers,e=>item(e,e.p.targetname||e.title,e.outputs.length+' linked records'))+
    blocks('Encounter spawners',makers,e=>item(e))+
    (g.encounter.length?'<div class="guide-section"><div class="section-title"><h3>Encounter roster</h3></div>'+[...new Set(g.encounter.map(e=>e.c==='monstermaker'?e.p.monstertype:e.c))].map(c=>'<button class="item" data-roster="'+esc(c)+'">'+badge('encounter')+'<span>'+esc(BSP.pretty(c))+'</span><code>'+g.encounter.filter(e=>(e.p.monstertype||e.c)===c).length+'</code>'+icon('chevron-right')+'</button>').join('')+'</div>':'')+
    '<p class="guide-intro">The lists describe placements and named links. Their order does not imply a playthrough sequence.</p>';
}
function attrs(pairs){return '<dl class="stats">'+pairs.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';}
function selectionEdges(e,filter=true){
  if(!e)return [];
  const edges=[...e.inputs,...e.outputs];
  if(e.c!=='multi_manager')for(const out of e.outputs){
    const target=state.level.entities[out.to];
    if(target.c==='multi_manager')edges.push(...target.outputs);
  }
  if(!filter||!state.cue)return edges;
  const {id,time}=state.cue;
  const chosen=edges.filter(a=>a.to===id||a.from===id&&a.delay===time);
  for(const a of chosen.slice()){
    if(a.from===id)chosen.push(...state.level.entities[a.to].outputs.filter(b=>['Actor','Speaker','Listener'].includes(b.via)));
  }
  return chosen;
}
function timeline(controller){
  const times=[...new Set(controller.outputs.map(a=>a.delay))];
  if(times.length<2)return '';
  return '<div class="timeline" data-controller="'+controller.id+'"><div class="section-title"><h3>Cue timing</h3><button class="text-btn" data-cue="-1">Show all</button></div>'+
    '<div class="cue-track">'+times.map((s,j)=>'<button data-cue="'+j+'">+'+s+' s</button>').join('')+'</div>'+
    '<div class="cue-info">Choose a time to highlight its targets. Times start when the controller fires.</div></div>';
}
function chooseCue(button){
  const row=button.closest('.timeline'),id=+row.dataset.controller;
  const controller=state.level.entities[id],index=+button.dataset.cue;
  const times=[...new Set(controller.outputs.map(a=>a.delay))],time=times[index];
  const wasActive=!!state.cue;
  state.cue=index<0?null:{id,time};
  for(const el of all('[data-cue]'))el.classList.toggle('active',index>=0&&el===button);
  for(const el of all('.cue-info'))el.textContent='Choose a time to highlight its targets. Times start when the controller fires.';
  if(state.cue){
    row.querySelector('.cue-info').textContent='+'+time+' s · '+[...new Set(controller.outputs.filter(a=>a.delay===time).map(a=>a.name))].join(', ');
    if(opt.solo)runAction('solo');
    if(!wasActive)frameLinks();
    state.trace=true;$('trace').checked=true;
  }
  for(const el of all('.cue-link'))el.classList.toggle('current-cue',!!state.cue&&Number(el.dataset.from)===id&&Number(el.dataset.time)===time);
  draw();
}
function linked(edges,incoming=false){
  return edges.map(edge=>{
    const dest=state.level.entities[incoming?edge.from:edge.to];
    const link=item(dest,dest.p.targetname||dest.title,edge.via+' · '+dest.c,edge.delay!==null?'+'+edge.delay+' s':'#'+dest.id,edge.delay!==null?'time':'');
    return edge.via==='Cue'?'<div class="cue-link" data-from="'+edge.from+'" data-time="'+edge.delay+'">'+link+'</div>':link;
  }).join('');
}
function panelHead(label){
  return '<div class="detail-head">'+(state.history.length?'<button class="square" data-action="back" title="Previous selection" aria-label="Previous selection">'+icon('arrow-left')+'</button>':'')+'<h3>'+esc(label)+'</h3><button data-action="clear" class="square" title="Clear selection (Esc)" aria-label="Clear selection">'+icon('x')+'</button></div>';
}
function panelBlock(heading,content){
  if(!content)return '';
  return '<div class="detail-block">'+(heading?'<h3>'+heading+'</h3>':'')+content+'</div>';
}
function focusButtons(solo=true){
  return '<div class="actionbar"><button data-action="focus">'+icon('focus')+'Focus</button><button data-action="slice">'+icon('slice')+'Slice</button>'+(solo?'<button data-action="solo" class="'+(opt.solo?'active':'')+'">'+icon('box')+(opt.solo?'Show all':'Isolate')+'</button>':'')+'</div>';
}
function peelButtons(face,model){
  return '<div class="actionbar peel">'+
    (face?'<button data-action="hideFace">'+icon('eye-off')+'Hide face</button><button data-action="hideMaterial" title="Hide all BSP faces with this texture">Hide matching texture</button>':'')+
    (model>0?'<button data-action="hideBrush">'+icon('eye-off')+'Hide brush model</button>':'')+'</div>';
}
function editVisibility(action){
  const {entities,faces,models}=state.level;
  if(action==='undo')state.removed.pop();
  else if(action==='restore')state.removed=[];
  else{
    const {entity,face}=state.selected;
    const f=faces[face];
    const model=models[f?f.model:entities[entity].model];
    if(action==='hideFace')state.removed.push([face]);
    if(action==='hideMaterial')state.removed.push(faces.filter(other=>other.tex===f.tex).map(other=>other.id));
    if(action==='hideBrush'&&model.index>0)state.removed.push(Array.from({length:model.count},(_,j)=>model.first+j));
    clearSelection();
  }
  renderer.hideFaces(state.removed);
  const n=new Set(state.removed.flat()).size;
  $('restore').hidden=!n;
  $('restore').querySelector('span').textContent=num(n)+(n===1?' face hidden':' faces hidden');
  draw();
}
function entityPanel(e){
  const links=e.outputs.length+e.inputs.length;
  const props=[['Record','#'+e.id]];
  if(e.pos)props.push([e.box?'Center':'Origin',vec(e.pos)]);
  if(e.box){
    props.push(['Bounds min',vec(e.box.slice(0,3))],['Bounds max',vec(e.box.slice(3))],['Faces',num(state.level.models[e.model].count)]);
  }
  if(e.preview)props.push([e.p.model?'Studio model':'Inferred model',e.preview.split('/').pop()]);
  const map=LIBRARY.catalog.find(r=>r.id===BSP.lower(e.p.map));
  const controllers=[...new Set(e.outputs.map(a=>state.level.entities[a.to]).filter(d=>d.c==='multi_manager'&&d!==e))];
  const top='<div class="hstack">'+badge(e.type)+'<h2>'+esc(e.title)+'</h2></div><code class="subtitle" style="--color:'+BSP.kinds[e.type][2]+'">'+esc(e.c)+(e.p.targetname?' <span>· '+esc(e.p.targetname)+'</span>':'')+'</code><p class="explain">'+esc(describe(e))+'</p>'+
      attrs(props)+(/^light(_spot|_environment)?$/.test(e.c)?lightInspector([+e.p.style]):'')+(e.pos?focusButtons(e.id!==0&&(e.model>0||!!e.preview)):'')+
    (e.model>0&&!e.volume?peelButtons(null,e.model):'')+
    (map?'<button class="destination" data-level="'+map.id+'">Open '+esc(map.name)+icon('arrow-right')+'</button>':'')+
    (links?'<label class="detail-check"><input type="checkbox" id="trace" '+(state.trace?'checked':'')+'>Show connections on map</label><div class="actionbar"><button data-action="frameLinks">'+icon('waypoints')+'Frame connections</button></div>':'');
  const missing=e.missing.length?'<details><summary>Unresolved names ('+e.missing.length+')</summary><div class="missing">'+e.missing.map(m=>esc(m.via+' · '+m.name)).join('<br>')+'</div></details>':'';
  const timing=(e.c==='multi_manager'?[e]:controllers).map(timeline).join('');
  return panelHead('Entity inspector')+'<div class="scroll">'+panelBlock('',top+timing)+
    panelBlock((e.c==='multi_manager'?'Scheduled cues':'Outgoing')+' · '+e.outputs.length,linked(e.outputs))+
    controllers.map(c=>panelBlock('Cues from '+esc(c.p.targetname),linked(c.outputs))).join('')+
    panelBlock('Incoming · '+e.inputs.length,linked(e.inputs,true))+
    panelBlock('',missing+'<details '+(!links?'open':'')+'><summary>All properties ('+e.pairs.length+')</summary>'+attrs(e.pairs)+'</details>')+'</div>';
}
function facePanel(f,point){
  const p=f.points,t=LIBRARY.materials[f.tex];
  const top='<canvas class="texture-swatch" id="swatch"></canvas><h2>Face #'+f.id+'</h2><code class="subtitle" style="--color:var(--orange)">'+esc(f.tex)+'</code>'+
  attrs([['Hit XYZ',vec(point)],['Plane normal',vec(f.normal)],['Model',f.model?'*'+f.model:'World'],['Vertices',p.length],['Texture',t?t[0]+' × '+t[1]:'Unresolved'],['Lightmap',f.light?f.light.w+' × '+f.light.h:'Unlit'],['Light styles',f.light?.style.join(', ')||'—']])+focusButtons();
  return panelHead('Surface inspector')+'<div class="scroll">'+panelBlock('',top+lightInspector(f.light?.style)+peelButtons(f,f.model))+
    (f.model?panelBlock('Brush entity',item(f.owner)):'')+
    panelBlock('World vertices',attrs(p.map((v,i)=>['V'+i,vec(v.slice(0,3))])))+
    panelBlock('Local texture axes',attrs([['S',vec(f.uv.slice(0,4))],['T',vec(f.uv.slice(4))]]))+
    panelBlock('Texture coordinates',attrs(p.map((v,i)=>['V'+i,vec(v.slice(3))])))+'</div>';
}
function swatch(name){
  const t=LIBRARY.materials[name];if(!t)return;
  const [w,h,o]=t,el=$('swatch');el.width=w;el.height=h;
  const ctx=el.getContext('2d'),d=ctx.createImageData(w,h),a=state.materials;
  for(let j=0;j<w*h;j++){
    const n=a[o+j],u=o+w*h+n*3;
    d.data.set([a[u],a[u+1],a[u+2],name.startsWith('{')&&n===255?0:255],j*4);
  }
  ctx.putImageData(d,0,0);
}
function changeSelection(sel,focus=false,back=false){
  stopPlayback();
  if(!$('lightingPanel').hidden)showLighting(false);
  const {entities,faces,record}=state.level;
  if(state.selected&&!back&&JSON.stringify(state.selected)!==JSON.stringify(sel))state.history.push(state.selected);
  state.selected=sel;opt.solo=false;state.cue=null;
  const entity=entities[sel.entity],face=faces[sel.face];
  opt.entity=entity?.id??-1;opt.face=face?.id??-1;opt.selectedVolume=entity?.volume||false;
  opt.tint=entity?hex(BSP.kinds[entity.type][2]):[1,.58,.2];
  if(entity){
    if(entity.model>0&&!entity.volume)opt.brushes=true;
    if(entity.preview)opt[['pickup','encounter'].includes(entity.type)?'actors':'props']=true;
    renderLayers();
  }
  mobileClose();
  const inspector=$('inspector');
  inspector.hidden=false;document.body.classList.add('inspecting');
  if(entity)inspector.innerHTML=entityPanel(entity);
  else if(face){inspector.innerHTML=facePanel(face,sel.point);swatch(face.tex);}
  else{
    const list=sel.ids.map(i=>entities[i]);
    inspector.innerHTML=panelHead('Marker group')+'<div class="scroll">'+panelBlock('','<h2>'+list.length+' nearby records</h2><div class="actionbar"><button data-action="focus">'+icon('focus')+'Zoom to group</button></div>')+panelBlock('Select an entity',list.map(e=>item(e,null,sublabel(e),'#'+e.id)).join(''))+'</div>';
  }
  setAtlasLink(atlasHash(entity?.id));
  for(const b of all('.item[data-entity]'))b.classList.toggle('active',+b.dataset.entity===sel.entity);
  $('hover').hidden=true;
  resize();
  const point=entity?.pos||sel.point;
  if(point&&(point[2]<opt.low||point[2]>opt.high))updateCuts(true);
  if(focus&&point)focusSelection();
  else if(point){
    const [x,y]=state.cam.project(point);
    if(x<30||x>state.cam.w-30||y<60||y>state.cam.h-60){
      state.cam.center=point.slice(0,3);state.autoFit=false;
    }
  }
  draw();
}
function selectEntity(id,focus=false){changeSelection({entity:id},focus);}
function clearSelection(){
  if(!state.selected)return;
  state.selected=null;state.cue=null;state.history=[];opt.entity=-1;opt.face=-1;opt.solo=false;opt.selectedVolume=false;
  $('inspector').hidden=true;document.body.classList.remove('inspecting');
  for(const b of all('.item.active'))b.classList.remove('active');
  setAtlasLink(atlasHash());resize();draw();
}
function selectedPosition(){
  const sel=state.selected;
  if(sel.ids)return sel.ids.map(i=>state.level.entities[i].pos).reduce((a,p)=>shift(a,p,1/sel.ids.length),[0,0,0]);
  return sel.point||state.level.entities[sel.entity]?.pos;
}
function framePoints(points,minSpan=400){
  if(!points.length)return;
  const lo=[0,1,2].map(i=>Math.min(...points.map(p=>p[i])));
  const hi=[0,1,2].map(i=>Math.max(...points.map(p=>p[i])));
  const size=Math.hypot(...sub(hi,lo));
  centerOn(shift(lo,sub(hi,lo),.5),Math.max(minSpan,size*1.32));
}
function focusSelection(){
  const sel=state.selected,entity=state.level.entities[sel.entity],face=state.level.faces[sel.face];
  if(sel.ids)return framePoints(sel.ids.map(i=>state.level.entities[i].pos),280);
  if(face)return framePoints(face.points,220);
  if(entity?.box)return framePoints([entity.box.slice(0,3),entity.box.slice(3)],550);
  centerOn(selectedPosition(),620);
}
function frameLinks(){
  state.trace=true;$('trace').checked=true;
  const e=state.level.entities[state.selected.entity];
  const edges=selectionEdges(e,false);
  const points=[e.pos,...edges.flatMap(a=>[state.level.entities[a.from].pos,state.level.entities[a.to].pos])].filter(Boolean);
  for(const a of edges){
    const dst=state.level.entities[a.to];
    if(dst.box)points.push(dst.box.slice(0,3),dst.box.slice(3));
    for(const b of dst.outputs)if(['Actor','Speaker','Listener'].includes(b.via)&&state.level.entities[b.to].pos)points.push(state.level.entities[b.to].pos);
  }
  if(e.box)points.push(e.box.slice(0,3),e.box.slice(3));
  const linkedEntities=[e,...edges.map(a=>state.level.entities[a.to]),...edges.map(a=>state.level.entities[a.from])];
  if(linkedEntities.some(t=>t.pos&&!activeInSlice(t)))updateCuts(true);
  framePoints(points,420);
}
function sliceSelection(){
  const sel=state.selected,p=selectedPosition(),e=state.level.entities[sel.entity];
  if(!p)return;
  if(e?.p.target==='trapdoors_mm'&&state.level.record.id==='west4a'){
    setSlice(56,460);
    if(state.view==='iso')state.cam.orient(135,51);
    centerOn([-2620,-1190,252],1450);
    return;
  }
  setSlice(Math.floor((e?.box?.[2]??p[2])-100),Math.ceil((e?.box?.[5]??p[2])+100));
  focusSelection();
}
