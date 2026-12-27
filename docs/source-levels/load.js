// Load only the selected level and its shared material and figure sets.
(function(root){
'use strict';
const loadedPaint=new Set(),pending=new Map();
let materials;
async function unpack(names,folder='views'){
  const pieces=await Promise.all(names.map(async file=>{
    const response=await fetch('./'+folder+'/'+file);
    if(!response.ok)throw Error('Missing '+file+' ('+response.status+'). Refresh the page to retry.');
    return response.blob();
  }));
  const stream=new Blob(pieces).stream().pipeThrough(new DecompressionStream('gzip'));
  const buffer=await new Response(stream).arrayBuffer();
  const length=new DataView(buffer).getUint32(0,true);
  const metadata=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  return [metadata,new Uint8Array(buffer,4+length)];
}
async function paint(files){
  const key=files[0];
  if(loadedPaint.has(key))return;
  if(!pending.has(key)){
    pending.set(key,unpack(files).then(([items,bytes])=>{
      let at=0;
      for(const [name,,length] of items){
        materials.set(bytes.subarray(at,at+length),LIBRARY.materials[name][2]);
        at+=length;
      }
      loadedPaint.add(key);
    }).finally(()=>pending.delete(key)));
  }
  return pending.get(key);
}
const motion=new Map(),held=new Map();
function memo(table,key,task){
  if(!table.has(key))table.set(key,task().catch(err=>{table.delete(key);throw err;}));
  return table.get(key);
}
async function extraClips(wanted){
  const groups=new Map();
  for(const file of wanted){
    const names=ATLAS_GAME.motion[file];
    if(names)groups.set(names[0],names);
  }
  const sets=await Promise.all([...groups].map(([key,files])=>
    memo(motion,key,async()=>new Map((await unpack(files,'play'))[0].map(([name,order,clips])=>[name,{order,clips}])))));
  return new Map(sets.flatMap(m=>[...m]));
}
root.loadHeldModel=name=>memo(held,name,async()=>{
  const [obj,bytes]=await unpack(ATLAS_GAME.armory[name],'play');
  return Studio.decode(obj,'models/v_'+name+'.mdl',bytes);
});
// The point hull is separate from the standing and crouching hulls. It
// traces bullets, weapon splash, enemy sight lines and vehicle contacts.
function addPointHull(scene,id,[rows,bytes]){
  let start=0;
  for(const [map,heads,len] of rows){
    if(id!==map){start+=len;continue;}
    const dv=new DataView(bytes.buffer,bytes.byteOffset+start,len);
    const points=Array.from({length:len/20},(_,j)=>{
      const p=20*j;
      return [dv.getFloat32(p,true),dv.getFloat32(p+4,true),dv.getFloat32(p+8,true),
        dv.getFloat32(p+12,true),dv.getInt16(p+16,true),dv.getInt16(p+18,true)];
    });
    heads.forEach((head,i)=>scene.models[i].heads[0]=head);
    Object.assign(scene.clips,{points,pointCount:points.length});
    return;
  }
  throw Error('Missing shot collision data for '+id);
}
LIBRARY.titles=ATLAS_GAME.titles;
root.loadLevel=async id=>{
  const record=LIBRARY.catalog.find(m=>m.id===id);
  if(!record)throw Error('Unknown level');
  if(!root.DecompressionStream)throw Error('Use a current browser with gzip support.');
  if(!materials)materials=new Uint8Array(Math.max(...Object.values(LIBRARY.materials).map(([w,h,o])=>o+w*h+768)));
  const groups=new Map((record.figures||[]).map(files=>[files[0],files]));
  if(record.group===7)for(const files of ATLAS_GAME.bots)groups.set(files[0],files);
  const [scene,figures,trace]=await Promise.all([
    unpack(record.views).then(([obj,light])=>BSP.parse(obj,light)),
    Promise.all([...groups.values()].map(files=>unpack(files))),
    unpack(ATLAS_GAME.points[id],'play'),
    Promise.all((record.paint||[]).map(paint))
  ]);
  addPointHull(scene,id,trace);
  // Multiplayer BSPs have spawn points but no opponents. Keep practice bots
  // separate from authored entities, so survey counts and links remain exact.
  scene.practice=[];
  if(record.group===7){
    const route=root.WALKTHROUGHS?.[id]?.[0];
    if(route){
      const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
      const candidates=scene.groups.start.filter(e=>e.c==='info_player_deathmatch'&&e.pos&&distance(e.pos,route.points[0])>400)
        .map(e=>({e,near:Math.min(...route.points.map(q=>distance(e.pos,q)))})).sort((a,b)=>a.near-b.near);
      for(const {e} of candidates){
        if(scene.practice.some(x=>distance(x.origin,e.pos)<370))continue;
        const n=scene.practice.length,c=['monster_human_bandit','monster_raptor','monster_rustbit'][n%3];
        const pos=e.pos.slice();pos[2]-=36;
        scene.practice.push({id:scene.entities.length+n,c,p:{angles:e.p.angles||'0 0 0'},pos,origin:pos,
          type:'encounter',title:'Practice bot',outputs:[],practice:true,source:e.id});
        if(scene.practice.length===6)break;
      }
    }
  }
  const wanted=new Set([...scene.entities,...scene.practice].map(e=>Studio.fileFor(e))),models=new Map();
  const extras=await extraClips(wanted);
  for(const [items,bytes] of figures){
    let at=0;
    for(const [file,obj,length] of items){
      if(wanted.has(file)){
        const extra=extras.get(file);
        if(extra)obj.sequences=extra.order.map(n=>n>=0?obj.sequences[n]:extra.clips[-1-n]);
        models.set(file,Studio.decode(obj,file,bytes.subarray(at,at+length)));
      }
      at+=length;
    }
  }
  scene.record=record;
  return {scene,data:materials,models};
};
})(globalThis);
