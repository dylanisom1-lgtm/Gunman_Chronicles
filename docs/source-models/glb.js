(function(root){
'use strict';
const node=typeof module!=='undefined',S=node?require('./studio'):root.Studio,B=node?require('./binary'):root.Binary,R=node?require('./scene'):root.Scene;
// Cyclic basis change (Y, Z, X). One game unit is treated as one inch.
const axis=p=>[p[1],p[2],p[0]],point=p=>R.mul(axis(p),.0254),rot=q=>[q[1],q[2],q[0],q[3]];
function inverseBind(m){
  const cols=[[m[0],m[4],m[8]],[m[1],m[5],m[9]],[m[2],m[6],m[10]]];
  const trans=point([m[3],m[7],m[11]]);
  const [a,b,c]=[1,2,0].map(i=>axis(cols[i]));
  return [a[0],b[0],c[0],0, a[1],b[1],c[1],0, a[2],b[2],c[2],0,
    -R.dot(a,trans),-R.dot(b,trans),-R.dot(c,trans),1];
}
// Scene zero is the normal assembly. Pick one alternative at a time per body
// group, so every mesh is available without generating a Cartesian product.
function assemblies(model,state,name,includeAlternates){
  const sets=[{variants:state.variants,label:name}];
  if(includeAlternates)for(const part of model.parts)for(const body of part.variants){
    if(body.index===state.variants[part.id]||!body.meshes.length)continue;
    const variants=state.variants.slice();variants[part.id]=body.index;
    const label=name+' · '+part.name+' '+(body.index+1)+' · '+body.name;
    sets.push({variants,label});
  }
  const skins=[state.skin];
  if(includeAlternates)model.skins.forEach((row,i)=>{if(i!==state.skin)skins.push(i);});
  const scenes=[];
  for(const {variants,label} of sets)for(const skin of skins){
    const pieces=S.active(model,{...state,variants,skin}).filter(x=>x.mesh.indices.length);
    if(pieces.length)scenes.push({name:label+(skin===state.skin?'':' · Skin '+(skin+1)),variants,skin,pieces});
  }
  return scenes;
}
// Both export layouts use the same aligned binary and animation writers.
function createWriter(){
  const doc={asset:{version:'2.0',generator:'Gunman Model Studio'},scene:0,scenes:[],
    nodes:[],meshes:[],skins:[],materials:[],images:[],textures:[],accessors:[],bufferViews:[],animations:[]};
  const parts=[];let size=0;
  function bufferView(b,target){
    const bytes=new Uint8Array(b.buffer,b.byteOffset,b.byteLength),pad=(-bytes.length)&3;
    const id=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:bytes.length,target})-1;
    parts.push(bytes,new Uint8Array(pad));size+=bytes.length+pad;
    return id;
  }
  function accessor(values,type,range=false,target,code=5126){
    const Type=code===5126?Float32Array:code===5125?Uint32Array:Uint16Array;
    const bytes=new Type(values);
    const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type];
    const a={bufferView:bufferView(bytes,target),componentType:code,count:bytes.length/n,type};
    if(range){
      a.min=Array(n).fill(Infinity);a.max=Array(n).fill(-Infinity);
      bytes.forEach((v,k)=>{const j=k%n;a.min[j]=Math.min(a.min[j],v);a.max[j]=Math.max(a.max[j],v);});
    }
    return doc.accessors.push(a)-1;
  }
  function addClip(anim,input,tracks){
    tracks.forEach((track,j)=>{
      for(const path of ['translation','rotation']){
        const output=accessor(track[path],path==='rotation'?'VEC4':'VEC3');
        const sampler=anim.samplers.push({input,output,interpolation:'LINEAR'})-1;
        anim.channels.push({sampler,target:{node:j,path}});
      }
    });
    doc.animations.push(anim);
  }
  function finish(){
    if(!doc.animations.length)delete doc.animations;
    doc.buffers=[{byteLength:size}];
    const text=B.utf8(JSON.stringify(doc)),pad=new Uint8Array((-text.length)&3).fill(32);
    const head=new Uint32Array([0x46546c67,2,28+text.length+pad.length+size,text.length+pad.length,0x4e4f534a]);
    const binary=new Uint32Array([size,0x004e4942]);
    return B.join([new Uint8Array(head.buffer),text,pad,new Uint8Array(binary.buffer),...parts]);
  }
  return {doc,bufferView,accessor,addClip,finish};
}
function exportGLB(model,state,name,scope='all',{alternates=false}={}){
  const scenes=assemblies(model,state,name,alternates);
  S.check(scenes.length,'Show at least one mesh before exporting');
  const {doc,bufferView,accessor,addClip,finish}=createWriter();
  const bind=S.world(model,S.sample(model,null,0)),pose=S.localPose(model,state);
  const roots=[];
  for(const b of model.bones){
    const {p,q}=pose[b.id];
    const item={name:b.name,translation:point(p),rotation:rot(q)};
    doc.nodes.push(item);
    if(b.parent<0)roots.push(b.id);
    else{
      const parent=doc.nodes[b.parent];
      (parent.children||(parent.children=[])).push(b.id);
    }
  }
  const arm=doc.nodes.push({name:name+' rig',children:roots,
    extras:{studioControllers:model.controllers,studioHitboxes:model.boxes,studioAttachments:model.attachments}})-1;
  doc.skins.push({name:name+' skin',joints:model.bones.map(b=>b.id),skeleton:arm,
    inverseBindMatrices:accessor(bind.flatMap(inverseBind),'MAT4')});
  const materials=new Map(),nodes=new Map(),geometry=new Map();
  function meshNode({part,mesh,body,texture:t,id}){
    const key=mesh.id+'/'+id;
    if(nodes.has(key))return nodes.get(key);
    if(!materials.has(id)){
      const data=B.png(t.w,t.h,R.rgba(t));
      const image=doc.images.push({name:t.name,mimeType:'image/png',bufferView:bufferView(data)})-1;
      const index=doc.textures.push({source:image})-1;
      const material={name:t.name,doubleSided:true,alphaMode:t.flags&64?'MASK':'OPAQUE',
        pbrMetallicRoughness:{baseColorTexture:{index},metallicFactor:0,roughnessFactor:1},extras:{studioFlags:t.flags}};
      materials.set(id,doc.materials.push(material)-1);
    }
    const geometryKey=mesh.id+'/'+t.w+'/'+t.h+'/'+(t.flags&2);
    if(!geometry.has(geometryKey))geometry.set(geometryKey,makeGeometry(mesh,body,t));
    const primitive={...geometry.get(geometryKey),material:materials.get(id)};
    const label=part.name+' / '+body.name+' / '+t.name.replace(/\.bmp$/i,'');
    const idx=doc.meshes.push({name:label,primitives:[primitive]})-1;
    const node=doc.nodes.push({name:label,mesh:idx,skin:0})-1;
    nodes.set(key,node);
    return node;
  }
  function makeGeometry(mesh,body,t){
    const pos=[],normal=[],uv=[],joints=[],weights=[],indices=[];
    for(const corner of mesh.corners){
      const v=body.verts[corner.vi],n=body.norms[corner.ni];
      pos.push(...point(S.apply(bind[v.bone],v.xyz)));
      const dir=R.norm(S.apply(bind[n.bone],n.xyz,0));
      normal.push(...(Math.hypot(...dir)>.1?axis(dir):[0,1,0]));
      if(t.flags&2)uv.push(.5+.48*dir[1],.5-.48*dir[2]);
      else uv.push((corner.s+.5)/t.w,(corner.t+.5)/t.h);
      joints.push(v.bone,0,0,0);weights.push(1,0,0,0);
    }
    for(let j=0;j<mesh.indices.length;j+=3)indices.push(mesh.indices[j],mesh.indices[j+2],mesh.indices[j+1]);
    return {attributes:{
      POSITION:accessor(pos,'VEC3',true,34962),NORMAL:accessor(normal,'VEC3',false,34962),
      TEXCOORD_0:accessor(uv,'VEC2',false,34962),JOINTS_0:accessor(joints,'VEC4',false,34962,5123),
      WEIGHTS_0:accessor(weights,'VEC4',false,34962)
    },indices:accessor(indices,'SCALAR',false,34963,5123)};
  }
  for(const scene of scenes){
    doc.scenes.push({name:scene.name,nodes:[arm,...scene.pieces.map(meshNode)],
      extras:{studioBodygroups:scene.variants,studioSkin:scene.skin}});
  }
  // Preserve static one-frame sequences, event annotations and both source blends.
  const seen=new Set();
  for(const seq of model.sequences){
    if(scope==='pose'||(scope==='current'&&state.seq!==seq.id))continue;
    const input=accessor(S.list(seq.frames,j=>j/(seq.fps||1)),'SCALAR',true);
    for(let k=0;k<(scope==='current'?1:seq.blends);k++){
      let title=seq.name+(seq.blends>1&&scope!=='current'?' ['+(k+1)+']':'');
      if(seen.has(title))title+=' #'+seq.id;
      seen.add(title);
      const anim={name:title,channels:[],samplers:[],extras:{studioIndex:seq.id,events:seq.events,
        fps:seq.fps,loop:!!(seq.flags&1),linearMovement:seq.movement,blend:scope==='current'?state.blend:k}};
      const tracks=model.bones.map(()=>({translation:[],rotation:[]}));
      for(let f=0;f<seq.frames;f++){
        const local=scope==='current'?S.localPose(model,{...state,frame:f}):S.sample(model,seq,f,k,state.controls,state.adjust,state.motion);
        local.forEach(({p,q},j)=>{
          const track=tracks[j];track.translation.push(...point(p));
          let v=rot(q);
          if(f>0&&v.reduce((a,x,i)=>a+x*track.rotation[4*f-4+i],0)<0)v=v.map(x=>-x);
          track.rotation.push(...v);
        });
      }
      addClip(anim,input,tracks);
    }
  }
  return finish();
}
exportGLB.createWriter=createWriter;
if(node)module.exports=exportGLB;else root.exportGLB=exportGLB;
})(globalThis);
