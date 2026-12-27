// Load only the selected level and its shared material and figure sets.
(function(root){
'use strict';
const loadedPaint=new Set(),pending=new Map();
let materials;
async function unpack(names){
  const pieces=await Promise.all(names.map(async file=>{
    const response=await fetch('./views/'+file);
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
root.loadLevel=async id=>{
  const record=LIBRARY.catalog.find(m=>m.id===id);
  if(!record)throw Error('Unknown level');
  if(!root.DecompressionStream)throw Error('Use a current browser with gzip support.');
  if(!materials)materials=new Uint8Array(Math.max(...Object.values(LIBRARY.materials).map(([w,h,o])=>o+w*h+768)));
  const [scene,figures]=await Promise.all([
    unpack(record.views).then(([obj,light])=>BSP.parse(obj,light)),
    Promise.all((record.figures||[]).map(unpack)),
    Promise.all((record.paint||[]).map(paint))
  ]);
  const wanted=new Set(scene.entities.map(e=>Studio.fileFor(e))),models=new Map();
  for(const [items,bytes] of figures){
    let at=0;
    for(const [file,obj,length] of items){
      if(wanted.has(file))models.set(file,Studio.decode(obj,file,bytes.subarray(at,at+length)));
      at+=length;
    }
  }
  scene.record=record;
  return {scene,data:materials,models};
};
})(globalThis);
