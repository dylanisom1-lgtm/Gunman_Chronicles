// Reconstruct the inspector from indexed polygons and entity records. World Z is up.
(function (root) {
'use strict';
const v3 = value => (value || '0 0 0').trim().split(/\s+/).map(Number);
const pretty = text => String(text || '').replace(/^(monster_|info_|func_|item_|trigger_|weapon_|ammo_|decore_|env_|human_)+/i,'').replace(/_/g,' ').replace(/\b\w/g, c=>c.toUpperCase());
const lower = s => String(s || '').trim().toLowerCase();
const kinds = {
  start:['Player starts','flag','#51dca1'],
  encounter:['Encounters','skull','#ff6862'],
  trigger:['Trigger zones','zap','#b591ff'],
  pickup:['Pickups','package','#ffc258'],
  exit:['Transitions','door-open','#54cbff'],
  use:['Interactives','hand','#7d9dff'],
  script:['Logic & paths','route','#f68dcc'],
  light:['Lights & effects','sun','#ffb27b'],
  other:['Other entities','box','#adbccc']
};
function kind(c,p) {
  if(c.startsWith('info_player_')) return 'start';
  if(c==='trigger_changelevel')return 'exit';
  if(c==='monstermaker')return kind(lower(p.monstertype)||'unknown',{});
  if(c==='monster_furniture')return 'other';
  if(/^(monster_|demoman_mine|func_tank$)/.test(c))return 'encounter';
  if(/^(ammo_|weapon_|item_|cust_|func_healthcharger)/.test(c))return 'pickup';
  if(/^(trigger_|random_trigger)/.test(c))return (p.model||'').startsWith('*')?'trigger':'script';
  if(/^(func_(door|button|rot_button|breakable|pushable|ladder|train|tracktrain|tankcontrols)|button_|vehicle_|momentary_)/.test(c))return 'use';
  if(/^(.*scripted_|multi_|multisource|path_|info_target|info_landmark|targ_speaker|player_speaker|random_speaker|info_teleport)/.test(c))return 'script';
  if(/^(light|env_|ambient_|infodecal)/.test(c))return 'light';
  return 'other';
}
function label(c,p) {
  if(c==='trigger_changelevel')return 'To '+(p.map||'?').toUpperCase();
  if(c==='monstermaker')return pretty(p.monstertype)+' spawner';
  if(c==='trigger_once')return 'One-shot trigger';
  if(c==='trigger_multiple')return 'Repeatable trigger';
  if(c==='monster_generic' && p.model)return pretty(p.model.split('/').pop().split('.')[0]);
  if(c==='multi_manager')return 'Event sequence';
  if(c==='trigger_autosave')return 'Autosave';
  if(c==='trigger_relay')return 'Relay';
  if(c==='trigger_auto')return 'Auto trigger';
  if(c==='info_player_deathmatch')return 'Deathmatch start';
  if(c==='func_door_rotating')return 'Rotating door';
  if(c==='worldspawn')return 'World geometry';
  if(c.startsWith('ammo_'))return pretty(c)+' ammo';
  return pretty(c);
}
function parseEntities(source, models) {
  const entities=[];
  for(const pairs of source){
    const p=Object.fromEntries(pairs),c=lower(p.classname), id=entities.length;
    if(!c)throw Error('Missing classname on entity '+id);
    const model = id===0 ? 0 : /^\*\d+$/.test(p.model) ? Number(p.model.slice(1)) : -1;
    const origin = v3(p.origin);
    const b = models[model], box=b?b.bounds.map((v,i)=>v+origin[i%3]):null;
    const pos=box?box.slice(0,3).map((v,i)=>(v+box[i+3])/2):p.origin?origin:null;
    const type=kind(c,p),title=label(c,p);
    const isTrigger = c.startsWith('trigger_') || c==='random_trigger';
    const volume=!!b && (isTrigger || /^(func_(monsterclip|tankcontrols|ladder)|env_bubbles)$/.test(c));
    const e={id,c,p,pairs,title,type,origin,pos,model,box,volume,isTrigger,inputs:[],outputs:[],missing:[]};
    if(b)b.entity=e;
    entities.push(e);
  }
  return entities;
}
const signals={
  target:'Target', killtarget:'Remove', triggertarget:'Condition', master:'Requires', m_iszentity:'Actor',
  entity:'Speaker', listener:'Listener', moveto:'Move to', targetfail:'On failure', targetent:'Target',
  laserentity:'Laser', triggerondeath:'On death', deathpath:'Death path', altpath:'Branch',
  m_isznewtarget:'Redirect', m_iszlistener:'Listener', path:'Path', landmark:'Landmark',
  changetarget:'On transition', netname:'Reference', lightningstart:'Beam start', lightningend:'Beam end',
  lasertarget:'Laser target', fireonpass:'On pass', message:'On pass', deathtarget:'Death',
  m_iszfireontrigger:'On trigger', m_iszfireonbegin:'On begin', m_iszfireonend:'On end',
  m_iszfireonanim:'On animation', m_iszfireonbreak:'On break', m_iszpath:'Route', train:'Train'
};
function connect(entities) {
  const named=new Map();
  for(const e of entities)if(e.p.targetname){
    const name=lower(e.p.targetname);
    if(!named.has(name))named.set(name,[]);
    named.get(name).push(e);
  }
  for(const e of entities){
    const {p,c}=e;
    for(const [key,value] of e.pairs) {
      let name=value, via=signals[key], delay=null;
      if (c==='multi_manager') {
        if(/^(classname|targetname|origin|spawnflags|angles|wait|master|rendercolor|angle)$/.test(key)||!isFinite(+value))continue;
        name=key.split('#')[0];via='Cue';delay=Number(value);
      } else {
        if(!via||!name||(key==='message'&&!c.startsWith('path_'))||(key==='netname'&&!['path_track','trigger_teleport','func_door'].includes(c)))continue;
        if(key==='netname' && c==='path_track')via='On dead end';
        if(key==='target' && c.startsWith('path_'))via='Next stop';
        if(key==='target' && p.delay && c!=='monstermaker' && isFinite(+p.delay))delay=+p.delay;
      }
      const to=named.get(lower(name));
      if(!to){e.missing.push({name,via,delay});continue;}
      for(const dest of to){
        const edge={from:e.id,to:dest.id,via,delay,name};
        e.outputs.push(edge);dest.inputs.push(edge);
      }
    }
    e.outputs.sort((a,b)=>a.delay-b.delay);
  }
}
function parse(obj,light){
  const models=obj.boxes.map(([bounds,first,count,a,b],index)=>({bounds,first,count,heads:[-1,a,-1,b],index}));
  const entities=parseEntities(obj.pairs,models);
  connect(entities);
  const faces=obj.polygons.map(([model,axis,normal,hidden,l,indices],id)=>{
    const [tex,...uv]=obj.projection[axis],owner=models[model].entity||entities[0];
    const points=indices.map(i=>{
      const [x,y,z]=obj.vertices[i],a=owner.origin;
      const project=k=>(x-a[0])*uv[k]+(y-a[1])*uv[k+1]+(z-a[2])*uv[k+2]+uv[k+3];
      return [x,y,z,project(0),project(4)];
    });
    return {id,model,owner,normal,tex,uv,hidden:!!hidden,points,
      light:l?{offset:l[0],w:l[1],h:l[2],s0:l[3],t0:l[4],style:l.slice(5)}:null};
  });
  const groups=Object.fromEntries(Object.keys(kinds).map(k=>[k,entities.filter(e=>e.type===k)]));
  const clips={nodes:obj.nodes,size:obj.nodes.length};
  return {entities,models,faces,vertices:obj.vertices,textures:obj.texture,light,groups,clips};
}
const api={kinds,lower,pretty,parse};
if(typeof module!=='undefined')module.exports=api;
else root.BSP=api;
})(globalThis);
