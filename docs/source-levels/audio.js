// Original mono samples, losslessly packed in small banks. An action in the
// iframe unlocks Web Audio. A restart cancels even cues still being fetched.
(function(root){
'use strict';
const {cues,index,banks}=ATLAS_SOUND;
let context,paused=false,warning=false;
const buffers=new Map(),active=new Set(),packs=new Map();
function memo(table,key,limit,task){
  if(table.has(key)){
    const item=table.get(key);table.delete(key);table.set(key,item);return item;
  }
  const item=task().catch(e=>{if(table.get(key)===item)table.delete(key);throw e;});
  table.set(key,item);
  if(table.size>limit)table.delete(table.keys().next().value);
  return item;
}
function read(bank){
  return memo(packs,bank,9,async()=>{
    const parts=await Promise.all(banks[bank].map(async name=>{
      const r=await fetch('./play/'+name);
      if(!r.ok)throw Error('Sound bank unavailable ('+r.status+')');
      return r.blob();
    }));
    return new Blob(parts);
  });
}
function decode(id){
  return memo(buffers,id,42,async()=>{
    const [bank,offset,len,hz,bits]=index[id];
    const bytes=(await read(bank)).slice(offset,offset+len);
    const data=await new Response(bytes.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const buffer=context.createBuffer(1,data.byteLength*8/bits,hz),out=buffer.getChannelData(0);
    if(bits===8){
      const deltas=new Uint8Array(data);
      for(let i=0,s=0;i<out.length;i++){s=(s+deltas[i])&255;out[i]=(s-128)/128;}
    }else{
      const dv=new DataView(data);
      for(let i=0;i<out.length;i++)out[i]=dv.getInt16(i*2,true)/32768;
    }
    return buffer;
  });
}
function warn(e){
  if(!warning){warning=true;console.warn(e);toast('Audio unavailable. Check your browser sound settings and connection.');}
}
function unlock(){
  try{
    context??=new AudioContext();
    if(!paused&&context.state!=='running')context.resume().catch(warn);
  }catch(e){warn(e);}
}
function enable(event){
  if(document.body.classList.contains('first-person')||event.code==='KeyK'||event.code==='KeyP'||event.target.closest?.('#playLevel,#enterPerson'))unlock();
}
for(const type of ['keydown','pointerdown','click'])document.addEventListener(type,enable,true);
function pause(value){
  paused=!!value;
  if(context)(paused?context.suspend():context.resume()).catch(warn);
}
function stop(){
  for(const cue of active){
    if(cue.node){cue.node.onended=null;cue.node.stop();cue.node.disconnect();}
    cue.gain?.disconnect();
  }
  active.clear();
}
function play(key,voice){
  const files=cues[key];
  if(!files?.length||active.size>=10)return;
  if(!context)unlock();
  if(!context)return;
  const item={gain:context.createGain()};
  item.gain.gain.value=voice ? .84 : .32;
  item.gain.connect(context.destination);
  active.add(item);
  let at=0;
  function finish(){active.delete(item);item.gain.disconnect();}
  async function next(){
    if(at===files.length){finish();return;}
    try{
      const buffer=await decode(files[at++]);
      if(!active.has(item))return;
      const node=item.node=context.createBufferSource();
      node.buffer=buffer;node.connect(item.gain);
      node.onended=()=>{node.disconnect();item.node=null;if(active.has(item))next();};
      node.start();
    }catch(e){finish();warn(e);}
  }
  next();
}
function prime(){
  for(const id of [0,1])read(id).catch(()=>{});
}
root.AtlasAudio={play,stop,pause,prime};
})(globalThis);
