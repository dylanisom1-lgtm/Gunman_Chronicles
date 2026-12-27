// GoldSrc Studio version 10. Kept independent of the DOM for the indexer and tests.
(function (root) {
'use strict';
const list=(n,fn)=>Array.from({length:n},(_,k)=>fn(k));
function check(test,message){ if(!test) throw new Error(message); }
function reader(bytes) {
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
  const v=new DataView(b.buffer,b.byteOffset,b.length);
  const i=o=>v.getInt32(o,true), h=o=>v.getInt16(o,true), u=o=>v.getUint16(o,true);
  const f=o=>{const x=v.getFloat32(o,true);check(Number.isFinite(x),'Non-finite model data');return x;};
  const vec=(o,n=3)=>list(n,k=>f(o+4*k));
  const str=(o,len=32)=>{
    let s='';
    for(let k=o;k<o+len&&b[k];k++) s+=String.fromCharCode(b[k]);
    return s;
  };
  function bounds(off,n){check(off>=0&&n>=0&&off+n<=b.length,'Data outside the file at '+off);}
  function table(count,at,size,max,fn){
    check(count>=0&&count<=max,'Invalid table length '+count);
    if(count)bounds(at,size*count);
    return list(count,k=>fn(at+k*size,k));
  }
  check(b.length>=244&&str(0,4)==='IDST'&&i(4)===10,'Expected a GoldSrc Studio v10 MDL');
  check(i(72)===b.length,'Incorrect MDL length');
  return {b,v,i,h,u,f,vec,str,bounds,table};
}
function materialTable(r) {
  const {b,i,h,str,table,bounds}=r;
  const textures=table(i(180),i(184),80,512,(at,id)=>{
    const w=i(at+68),h=i(at+72),start=i(at+76),end=start+w*h;
    check(w>0&&h>0&&w*h<=16777216,'Invalid texture dimensions');
    bounds(start,w*h+768);
    return {id,at,name:str(at,64),flags:i(at+64),w,h,start,
      pixels:b.subarray(start,end),palette:b.subarray(end,end+768)};
  });
  const skins=table(i(196),i(200),2*i(192),256,at=>table(i(192),at,2,512,o=>{
    const t=h(o);check(t>=0&&t<textures.length,'Invalid skin index');return t;
  }));
  return {textures,skins};
}
function read(bytes,sidecar) {
  const r=reader(bytes),{b,i,f,u,h,vec,str,table,bounds}=r;
  const materials=i(180)||!sidecar?r:reader(sidecar);
  const {textures,skins}=materialTable(materials);
  const bones=table(i(140),i(144),112,256,(at,id)=>{
    const parent=i(at+32);
    check(parent>=-1&&parent<id,'Invalid bone parent');
    return {at,id,name:str(at),parent,flags:i(at+36),controller:list(6,k=>i(at+40+4*k)),base:vec(at+64,6),scale:vec(at+88,6)};
  });
  const controllers=table(i(148),i(152),24,128,(at,id)=>({at,id,bone:i(at),type:i(at+4),start:f(at+8),end:f(at+12),rest:i(at+16),channel:i(at+20)}));
  const boxes=table(i(156),i(160),32,1024,(at,id)=>({at,id,bone:i(at),group:i(at+4),min:vec(at+8),max:vec(at+20)}));
  const attachments=table(i(212),i(216),88,128,(at,id)=>({at,id,name:str(at),type:i(at+32),bone:i(at+36),origin:vec(at+40),axes:vec(at+52,9)}));
  for(const x of boxes.concat(attachments)) check(bones[x.bone],'Invalid attachment or hitbox bone');
  let samples=0,commands=0;
  const sequences=table(i(164),i(168),176,2048,(at,id)=>{
    check(i(at+156)===0,'External animation groups are not supported');
    const frames=i(at+56),blends=i(at+120),offset=i(at+124),fps=f(at+32);
    check(frames>0&&frames<65536&&[1,2,4].includes(blends)&&fps>=0&&fps<=4096,'Invalid sequence');
    samples+=frames*blends*bones.length;
    check(samples<=4000000,'Animation data is too large');
    bounds(offset,12*bones.length*blends);
    const events=table(i(at+48),i(at+52),76,4096,o=>({at:o,frame:i(o),event:i(o+4),type:i(o+8),options:str(o+12,64)}));
    return {id,at,name:str(at),fps,flags:i(at+36),activity:i(at+40),weight:i(at+44),events,frames,
      motionType:i(at+68),motionBone:i(at+72),movement:vec(at+76),min:vec(at+96),max:vec(at+108),
      blends,offset,blendType:[i(at+128),i(at+132)],start:vec(at+136,2),end:vec(at+144,2),cache:[]};
  });
  const parts=table(i(204),i(208),76,128,(at,id)=>{
    const variants=table(i(at+64),i(at+72),112,512,(o,index)=>{
      function vectors(k) {
        const n=i(o+k),weights=i(o+k+4),data=i(o+k+8);
        if(n) bounds(weights,n);
        return table(n,data,12,65536,(p,j)=>{
          const bone=b[weights+j];
          check(bones[bone],'Invalid vertex bone');
          return {at:p,weightAt:weights+j,bone,xyz:vec(p)};
        });
      }
      const verts=vectors(80),norms=vectors(92);
      const meshes=table(i(o+72),i(o+76),20,1024,(m,slot)=>{
        const ref=i(m+8),corners=[],indices=[],runs=[];
        check(skins.length&&skins[0][ref]!==undefined,'Missing texture table. Include the companion T.mdl if needed.');
        let p=i(m+4);
        for(;;) {
          const cmd=h(p);p+=2;
          if(!cmd)break;
          const start=corners.length;
          check(Math.abs(cmd)>=3,'Invalid primitive');
          runs.push(cmd);
          for(let j=0;j<Math.abs(cmd);j++,p+=8) {
            const vi=u(p),ni=u(p+2),end=start+j;
            check(++commands<=2000000&&verts[vi]&&norms[ni],'Invalid mesh data');
            corners.push({at:p,vi,ni,s:h(p+4),t:h(p+6)});
            if(j<2)continue;
            if(cmd<0) indices.push(start,end-1,end);
            else if(j&1) indices.push(end-1,end-2,end);
            else indices.push(end-2,end-1,end);
          }
        }
        check(indices.length===i(m)*3,'Triangle count mismatch');
        return {id:id+'.'+index+'.'+slot,at:m,ref,corners,indices,runs,slot};
      });
      return {at:o,index,name:str(o,64),verts,norms,meshes};
    });
    return {at,id,name:str(at,64),base:i(at+68),variants};
  });
  return {r,materials,internal:str(8,64),textures,skins,bones,controllers,boxes,attachments,sequences,parts};
}
// A run stores 'valid' explicit int16 values and then repeats its last sample until 'total'.
function channels(model,seq,blend=0){
  if(seq.cache[blend])return seq.cache[blend];
  check(blend>=0&&blend<seq.blends,'Invalid blend');
  const {b,h,u,bounds}=model.r;
  const tracks=list(model.bones.length*6,ch=>{
    const a=seq.offset+12*(blend*model.bones.length+Math.floor(ch/6)),d=u(a+2*(ch%6));
    if(!d)return null;
    const track=new Int16Array(seq.frames);
    let p=a+d,k=0;
    while(k<seq.frames){
      const valid=b[p],total=b[p+1];
      check(valid>0&&valid<=total,'Invalid compressed channel in '+seq.name);
      bounds(p,2*(valid+1));
      for(let j=0;j<total&&k<seq.frames;j++)track[k++]=h(p+2+2*Math.min(valid-1,j));
      p+=2*(valid+1);
    }
    return track;
  });
  seq.cache[blend]=tracks;
  return tracks;
}
const mix=(a,b,t)=>a+(b-a)*t;
function quat(x,y,z){
  const a=Math.cos(x*.5),b=Math.sin(x*.5),c=Math.cos(y*.5),d=Math.sin(y*.5),e=Math.cos(z*.5),f=Math.sin(z*.5);
  return [b*c*e-a*d*f,a*d*e+b*c*f,a*c*f-b*d*e,a*c*e+b*d*f];
}
function slerp(a,b,t){
  if(!t)return a;
  let d=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3],sign=1;
  if(d<0){d=-d;sign=-1;}
  let u=1-t,v=t;
  if(d<0.99999){
    const theta=Math.acos(d),s=Math.sin(theta);
    u=Math.sin((1-t)*theta)/s;v=Math.sin(t*theta)/s;
  }
  const q=a.map((x,j)=>u*x+sign*v*b[j]),n=Math.hypot(...q);
  return q.map(x=>x/n);
}
function matrix(p,[x,y,z,w]){
  return [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),p[0],
          2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),p[1],
          2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y),p[2]];
}
function apply(m,[x,y,z],w=1){
  return [m[0]*x+m[1]*y+m[2]*z+w*m[3],m[4]*x+m[5]*y+m[6]*z+w*m[7],m[8]*x+m[9]*y+m[10]*z+w*m[11]];
}
function concat(a,b) {
  const m=[];
  for(let k=0;k<12;k+=4) for(let j=0;j<4;j++)
    m[k+j]=a[k]*b[j]+a[k+1]*b[4+j]+a[k+2]*b[8+j]+(j===3?a[k+3]:0);
  return m;
}
function sample(model,seq,frame,blend=0,controls=[],overrides=[],motion=false) {
  const tracks=seq&&channels(model,seq,blend);
  const f=seq?Math.max(0,Math.min(frame,seq.frames-1)):0,first=Math.floor(f),t=f-first;
  return model.bones.map(bone=>{
    const n=bone.id*6,adjust=overrides[bone.id];
    function value(j,k) {
      const channel=tracks&&tracks[n+j];
      const setting=controls[bone.controller[j]]||0;
      if(seq&&j<3&&seq.motionBone===bone.id&&(seq.motionType&(1<<j)))return 0;
      return bone.base[j]+(channel?channel[k]*bone.scale[j]:0)+setting+(adjust?adjust[j]:0);
    }
    const p=list(3,j=>t?mix(value(j,first),value(j,first+1),t):value(j,first));
    if(motion&&seq&&seq.frames>1&&bone.id===seq.motionBone)
      for(let j=0;j<3;j++)p[j]+=seq.movement[j]*f/(seq.frames-1);
    const rot=k=>quat(value(3,k),value(4,k),value(5,k));
    return {p,q:t?slerp(rot(first),rot(first+1),t):rot(first)};
  });
}
function combine(a,b,t){
  return a.map((v,i)=>({p:v.p.map((x,j)=>mix(x,b[i].p[j],t)),q:slerp(v.q,b[i].q,t)}));
}
function localPose(model,state) {
  const seq=model.sequences[state.seq],frame=state.frame||0;
  const get=k=>sample(model,seq,frame,k,state.controls,state.adjust,state.motion);
  let pose=get(0);
  if(seq&&seq.blends>1)pose=combine(pose,get(1),state.blend||0);
  if(seq&&seq.blends===4)pose=combine(pose,combine(get(2),get(3),state.blend||0),state.blendY||0);
  return pose;
}
function world(model,pose){
  const out=[];
  for(const b of model.bones){
    const {p,q}=pose[b.id],m=matrix(p,q);
    out.push(b.parent<0?m:concat(out[b.parent],m));
  }
  return out;
}
function defaults(model){
  let seq=model.sequences.findIndex(s=>/^(idle(normal)?|shotgunidle|look_idle)$/i.test(s.name)&&s.frames>1);
  if(seq<0)seq=0;
  const variants=model.parts.map(p=>{
    const n=p.variants.findIndex(v=>v.meshes.length);
    return p.variants[0]&&/^blank$/i.test(p.variants[0].name)&&model.parts.length>1?0:Math.max(0,n);
  });
  return {seq,frame:0,blend:0,blendY:0,motion:false,controls:[],adjust:[],variants,skin:0,hidden:[],explode:0,overrides:{}};
}
function active(model,state,all=false){
  const result=[];
  model.parts.forEach((part,j)=>{
    const body=part.variants[state.variants[j]];
    if(!body)return;
    for(const mesh of body.meshes){
      if(!all&&(state.hidden.includes(String(j))||state.hidden.includes(mesh.id)))continue;
      const id=model.skins[state.skin][mesh.ref];
      result.push({part,body,mesh,texture:state.overrides[id]||model.textures[id],id});
    }
  });
  return result;
}
const api={check,list,reader,materialTable,read,channels,quat,slerp,matrix,apply,concat,sample,localPose,world,defaults,active};
if(typeof module!=='undefined')module.exports=api;else root.Studio=api;
})(globalThis);
