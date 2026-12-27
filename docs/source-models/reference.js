// Single-model layout based on the supplied Gunman trooper reference.
(function(root){
'use strict';
const node=typeof module!=='undefined';
const S=node?require('./studio'):root.Studio,R=node?require('./scene'):root.Scene;
const B=node?require('./binary'):root.Binary,G=node?require('./glb'):root.exportGLB;
const metres=p=>p.map(x=>x*.0254);
const identity={p:[0,0,0],q:[0,0,0,1]};
// The reference uses an identity root joint. Its bind geometry is (X,Z,-Y).
// The clip faces +Z, so only top-level animated joints get the extra yaw.
// Child transforms and joint-local vertex offsets retain the source axes.
const bindAxes=([x,y,z])=>[x,z,-y];
function local({p,q},parent,animated){
  if(parent>=0)return {p:metres(p),q};
  const [x,y,z,w]=q,r=Math.SQRT1_2;
  if(animated)return {p:metres([p[1],p[2],p[0]]),
    q:[x-z+y-w,y-w-x+z,z-w-y+x,w+x+y+z].map(n=>n*.5)};
  return {p:metres(bindAxes(p)),q:[(x-w)*r,(y+z)*r,(z-y)*r,(w+x)*r]};
}
function orient(q,prior){
  // Use a stable first quaternion and keep consecutive samples on one hemisphere.
  const i=Math.abs(q[3])>.5?3:[0,1,2].reduce((a,b)=>Math.abs(q[a])>=Math.abs(q[b])?a:b);
  const sign=prior.length?q.reduce((d,x,k)=>d+x*prior[prior.length-4+k],0):q[i];
  return sign<0?q.map(x=>-x):q;
}
function inverse(m){
  const [a,b,c,x,d,e,f,y,g,h,i,z]=m;
  return [a,b,c,0,d,e,f,0,g,h,i,0,-a*x-d*y-g*z,-b*x-e*y-h*z,-c*x-f*y-i*z,1];
}
const safe=s=>s.replace(/[^a-zA-Z0-9_]+/g,'_').replace(/_+/g,'_').replace(/^_|_$/g,'');
const label=s=>s.slice(0,1).toUpperCase()+s.slice(1).toLowerCase();
function unique(s,used,fallback){
  const base=safe(s)||fallback;
  let name=base,k=2;
  while(used.has(name.toLowerCase()))name=base+'_'+(k++);
  used.add(name.toLowerCase());return name;
}
function names(item,seq){
  const model=label(safe(item.name)||'Model'),clip=seq?label(safe(seq.name)||'Sequence_'+seq.id):'Bind_pose';
  const stem=model+'_'+clip;
  return {model,clip,file:'SK_'+stem+'.glb',archive:stem+'_GLB.zip'};
}
function png(t){
  const pixels=R.rgba(t);
  if(node)return B.png(t.w,t.h,pixels,require('zlib').deflateSync);
  const c=document.createElement('canvas');c.width=t.w;c.height=t.h;
  const ctx=c.getContext('2d');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer,pixels.byteOffset,pixels.length),t.w,t.h),0,0);
  const raw=atob(c.toDataURL('image/png').split(',')[1]),bytes=new Uint8Array(raw.length);
  for(let k=0;k<bytes.length;k++)bytes[k]=raw.charCodeAt(k);
  return bytes;
}
function build(model,state,item){
  const pieces=S.active(model,state).filter(x=>x.mesh.indices.length);
  S.check(pieces.length,'Show at least one mesh before exporting.');
  const seq=model.sequences[state.seq],info=names(item,seq);
  const {doc,bufferView,accessor,addClip,finish}=G.createWriter();
  const scene={nodes:[0]},used=new Set(['root']),materials=new Map(),matNames=new Set(),groups=new Map();
  doc.scenes.push(scene);
  const pose=S.sample(model,null,0).map((v,j)=>local(v,model.bones[j].parent,false));
  const bind=S.world(model,pose);
  doc.nodes.push({name:'root',translation:identity.p,rotation:identity.q});
  for(const b of model.bones){
    const {p,q}=pose[b.id];
    doc.nodes.push({name:unique(b.name,used,'Bone_'+b.id),translation:p,rotation:orient(q,[])});
    const parent=doc.nodes[b.parent+1];
    (parent.children||(parent.children=[])).push(b.id+1);
  }
  const joints=S.list(doc.nodes.length,j=>j),rest=[S.matrix(identity.p,identity.q),...bind];
  doc.skins.push({joints,skeleton:0,inverseBindMatrices:accessor(rest.flatMap(inverse),'MAT4')});
  for(const piece of pieces){
    const {id,body,texture:t}=piece;
    if(!groups.has(body))groups.set(body,[]);
    groups.get(body).push(piece);
    if(materials.has(id))continue;
    const name=unique(t.name.replace(/\.bmp$/i,''),matNames,'Material_'+id);
    const source=doc.images.push({name:name+'.png',mimeType:'image/png',bufferView:bufferView(png(t))})-1;
    const index=doc.textures.push({source})-1;
    const material={name,doubleSided:true,pbrMetallicRoughness:{
      baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.8,baseColorTexture:{index}
    }};
    if(t.flags&64)material.alphaMode='MASK';
    materials.set(id,doc.materials.push(material)-1);
  }
  // Keep a single vertex table per visible submodel. Split vertices at UV,
  // normal and material seams, and keep one index list for each material.
  for(const [body,meshes] of groups){
    const pos=[],norms=[],uv=[],bones=[],weights=[],faces=[];
    for(const {mesh,id,texture:t} of meshes){
      const lookup=new Map();
      const vertex=mesh.corners.map(c=>{
        const key=[c.vi,c.ni,c.s,c.t].join(',');
        if(lookup.has(key))return lookup.get(key);
        const index=pos.length/3;lookup.set(key,index);
        const v=body.verts[c.vi],n=body.norms[c.ni];
        pos.push(...S.apply(bind[v.bone],metres(v.xyz)));
        const dir=R.norm(S.apply(bind[n.bone],n.xyz,0));
        norms.push(...(Math.hypot(...dir)>.1?dir:[0,1,0]));
        if(t.flags&2)uv.push(.5-.48*dir[2],.5-.48*dir[1]);
        else uv.push((c.s+.5)/t.w,(c.t+.5)/t.h);
        bones.push(v.bone+1,0,0,0);weights.push(1,0,0,0);
        return index;
      });
      const ids=mesh.indices,indices=[];
      for(let j=0;j<ids.length;j+=3)indices.push(vertex[ids[j]],vertex[ids[j+2]],vertex[ids[j+1]]);
      faces.push({indices,material:materials.get(id)});
    }
    const attributes={
      POSITION:accessor(pos,'VEC3',true,34962),NORMAL:accessor(norms,'VEC3',false,34962),
      TEXCOORD_0:accessor(uv,'VEC2',false,34962),JOINTS_0:accessor(bones,'VEC4',false,34962,5123),
      WEIGHTS_0:accessor(weights,'VEC4',false,34962)
    };
    const primitives=faces.map(face=>({attributes,indices:accessor(face.indices,'SCALAR',false,34963,5125),material:face.material}));
    const name=unique(body.name,used,'Mesh_'+doc.meshes.length);
    const mesh=doc.meshes.push({name,primitives})-1;
    scene.nodes.push(doc.nodes.push({name,mesh,skin:0})-1);
  }
  if(seq){
    const input=accessor(S.list(seq.frames,k=>k/(seq.fps||1)),'SCALAR',true);
    const tracks=joints.map(()=>({translation:[],rotation:[]}));
    for(let frame=0;frame<seq.frames;frame++){
      const samples=S.localPose(model,{...state,frame});
      for(const j of joints){
        const {p,q}=j===0?identity:local(samples[j-1],model.bones[j-1].parent,true);
        tracks[j].translation.push(...p);tracks[j].rotation.push(...orient(q,tracks[j].rotation));
      }
    }
    addClip({name:info.clip,channels:[],samplers:[]},input,tracks);
  }
  const travel=!!(seq&&seq.movement.some(x=>x)&&state.motion);
  const notes=[
    info.model.replace(/_/g,' ')+' - Gunman Model Studio',
    'Scale is 2.54 cm per original unit.','','Files','  '+info.file,'',
    'Source model    '+item.file,'Skin            '+(state.skin+1),
    'Assembly        '+[...groups.keys()].map(x=>x.name).join(', '),
    ...(seq?['Sequence        '+seq.name+' (#'+seq.id+')',
      'Frames          '+seq.frames+(seq.fps?' at '+seq.fps+' FPS':''),
      ...(seq.blends>1?['Blend           '+Math.round(state.blend*100)+'%']:[]),
      ...(seq.movement.some(x=>x)?['Linear travel   '+(travel?'Included':'In place')]:[])]:['Pose            Bind pose, no animation']),
    '','Unreal Engine 5 import','  1. Extract the ZIP into a folder.',
    '  2. Drag the GLB into the Content Drawer.',
    '  3. Include the skeletal mesh, skeleton, materials and textures in the import.',
    ...(seq?['  4. Enable animation import and preview '+info.clip+' on the imported skeleton.']:[]),''
  ].join('\r\n');
  return {...info,glb:finish(),readme:B.utf8(notes)};
}
async function archive(model,state,item){
  const pkg=build(model,state,item),zip=new B.ZipWriter();
  await zip.addCompressed(pkg.file,pkg.glb);
  await zip.addCompressed('README.txt',pkg.readme);
  return {name:pkg.archive,blob:zip.finish(true)};
}
const api={names,build,archive};
if(node)module.exports=api;else root.Reference=api;
})(globalThis);
