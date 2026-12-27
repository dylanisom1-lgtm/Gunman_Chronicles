// Lossless Studio project, with an editable representation of each variable-size table.
(function(root){
'use strict';
const node=typeof module!=='undefined',S=node?require('./studio'):root.Studio,B=node?require('./binary'):root.Binary;
const {check,list}=S;
const clean=s=>String(s).replace(/[^\w.-]+/g,'_').slice(0,90)||'model';
const numbered=(index,name)=>String(index).padStart(3,'0')+'-'+clean(name);
const integer=(v,min,max)=>{check(Number.isInteger(v)&&v>=min&&v<=max,'Integer outside range');return v;};
const finite=x=>{check(Number.isFinite(x)&&Math.abs(x)<1e12,'Invalid number');return x;};
const vector=(v,n=3)=>{check(Array.isArray(v)&&v.length===n,'Wrong vector size');return v.map(finite);};
const pack=v=>JSON.stringify(v,(k,x)=>Object.is(x,-0)?'~-zero':x,2).replace(/"~-zero"/g,'-0');
function bmp(t){
  const {w,h,pixels,palette}=t,stride=(w+3)&~3;
  const a=new Uint8Array(1078+stride*h),v=B.view(a);
  const u=(o,n)=>v.setUint32(o,n,true);
  a.set([66,77]);u(2,a.length);u(10,1078);u(14,40);u(18,w);u(22,h);
  v.setUint16(26,1,true);v.setUint16(28,8,true);u(34,stride*h);u(46,256);
  for(let i=0;i<256;i++)for(let j=0;j<3;j++)a[54+4*i+j]=palette[3*i+2-j];
  for(let y=0;y<h;y++)a.set(pixels.subarray(y*w,y*w+w),1078+(h-y-1)*stride);
  return a;
}
function readBMP(t,b){
  const v=B.view(b),i=o=>v.getInt32(o,true),n=i(10),p=14+i(14);
  const {w,h}=t,stride=(w+3)&~3;
  check(b[0]===66&&b[1]===77&&i(14)>=40&&v.getUint16(28,true)===8&&i(30)===0&&n>=p+1024&&n+h*stride<=b.length,
    'Project textures require uncompressed, 8-bit BMPs with a 256-color table');
  check(i(18)===w&&Math.abs(i(22))===h,'Expected a '+w+' × '+h+' bitmap for '+t.name);
  const pixels=new Uint8Array(w*h),palette=new Uint8Array(768);
  for(let k=0;k<256;k++)for(let j=0;j<3;j++)palette[3*k+j]=b[p+4*k+2-j];
  for(let y=0;y<h;y++){
    const at=n+(i(22)>0?h-y-1:y)*stride;
    pixels.set(b.subarray(at,at+w),y*w);
  }
  return {...t,pixels,palette,rgba:null};
}
// Median-cut quantization for images supplied via the texture editor.
function quantize(t,data){
  const hist=new Map(),masked=!!(t.flags&64);
  for(let i=0;i<data.length;i+=4){
    if(masked&&data[i+3]<128)continue;
    const c=(data[i]<<16)|(data[i+1]<<8)|data[i+2];
    hist.set(c,1+(hist.get(c)||0));
  }
  const colors=Array.from(hist,([c,n])=>[c>>>16,(c>>8)&255,c&255,n,c]);
  function bucket(arr){
    let lo=[255,255,255],hi=[0,0,0],weight=0;
    for(const c of arr){weight+=c[3];for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],c[j]);hi[j]=Math.max(hi[j],c[j]);}}
    const range=lo.map((v,j)=>hi[j]-v),width=Math.max(...range);
    return {arr,axis:range.indexOf(width),score:width*Math.sqrt(weight),weight};
  }
  const boxes=colors.length?[bucket(colors)]:[],lut=new Map();
  while(boxes.length<Math.min(masked?255:256,colors.length)){
    boxes.sort((a,b)=>b.score-a.score);
    const {arr,axis,weight}=boxes.shift();arr.sort((a,b)=>a[axis]-b[axis]);
    let n=0,k=0;
    while(k<arr.length-1&&n<weight/2)n+=arr[k++][3];
    boxes.push(bucket(arr.slice(0,k)),bucket(arr.slice(k)));
  }
  const palette=new Uint8Array(768),pixels=new Uint8Array(t.w*t.h);
  if(masked)palette[767]=255;
  boxes.forEach(({arr,weight},idx)=>{
    for(let j=0;j<3;j++)palette[idx*3+j]=Math.round(arr.reduce((n,c)=>n+c[j]*c[3],0)/weight);
    for(const c of arr)lut.set(c[4],idx);
  });
  for(let i=0;i<data.length;i+=4)pixels[i>>2]=masked&&data[i+3]<128?255:lut.get((data[i]<<16)|(data[i+1]<<8)|data[i+2]);
  return {...t,palette,pixels,rgba:null};
}
function writer(b){
  const d=B.view(b);
  return {
    i:(o,x)=>d.setInt32(o,integer(x,-2147483648,2147483647),true),
    h:(o,x)=>d.setInt16(o,integer(x,-32768,32767),true),
    f:(o,x)=>d.setFloat32(o,finite(x),true),
    vec:(o,v,n=3)=>vector(v,n).forEach((x,k)=>d.setFloat32(o+k*4,x,true)),
    str:(o,s,len=32)=>{
      check(typeof s==='string'&&s.length<=len&&/^[\x01-\xff]*$/.test(s),'Invalid Studio string');
      b.fill(0,o,o+len);for(let j=0;j<s.length;j++)b[o+j]=s.charCodeAt(j);
    }
  };
}
function native(model,state,collapse=false,bake=true){
  const main=new Uint8Array(model.r.b),side=model.materials!==model.r?new Uint8Array(model.materials.b):null;
  const w=writer(main),material=side||main;
  for(const [key,t] of Object.entries(state.overrides)){
    const orig=model.textures[key];
    material.set(t.pixels,orig.start);material.set(t.palette,orig.start+orig.w*orig.h);
  }
  if(bake)for(const bone of model.bones)for(let j=0;j<6;j++){
    const delta=(state.adjust[bone.id]||[])[j]||0,control=state.controls[bone.controller[j]]||0;
    if(delta||control)w.f(bone.at+64+j*4,bone.base[j]+delta+control);
  }
  if(collapse){
    check(S.active(model,state).length>0,'Show at least one mesh first');
    for(const part of model.parts){
      const body=part.variants[state.variants[part.id]],at=body.at;
      w.i(part.at+64,1);w.i(part.at+68,1);w.i(part.at+72,at);
      const meshes=body.meshes.filter(m=>!state.hidden.includes(String(part.id))&&!state.hidden.includes(m.id));
      const dest=model.r.i(at+76);
      meshes.forEach((m,j)=>main.set(model.r.b.subarray(m.at,m.at+20),dest+20*j));
      w.i(at+72,meshes.length);
      if(!meshes.length){w.i(at+80,0);w.i(at+92,0);}
    }
    const mw=writer(material);
    mw.i(196,1);mw.i(200,model.materials.i(200)+2*state.skin*model.materials.i(192));
  }
  S.read(main,side);
  return {main,side};
}
function deconstruct(model,state,file,sideName){
  const {main,side}=native(model,state,false,false),mt=side||main;
  const files={},view={...state};delete view.overrides;
  const info={format:'Gunman Studio 1',file,sideName,view,textures:[],geometry:[],animations:[]};
  const {bones,controllers,boxes,attachments}=model;
  files['rig.json']=pack({bones,controllers,boxes,attachments});
  for(const b of bones)main.fill(0,b.at+64,b.at+112);
  for(const a of attachments)main.fill(0,a.at+40,a.at+88);
  for(const x of boxes)main.fill(0,x.at+8,x.at+32);
  for(const c of controllers)main.fill(0,c.at+8,c.at+16);
  files['skins.json']=pack(model.skins);
  const sr=model.materials;
  mt.fill(0,sr.i(200),sr.i(200)+2*sr.i(192)*sr.i(196));
  for(const tex of model.textures){
    const path='textures/'+numbered(tex.id,tex.name.replace(/\.bmp$/i,''))+'.bmp';
    info.textures.push({path,id:tex.id,name:tex.name,flags:tex.flags,w:tex.w,h:tex.h});
    files[path]=bmp(state.overrides[tex.id]||tex);
    mt.fill(0,tex.start,tex.start+tex.w*tex.h+768);
  }
  for(const part of model.parts)for(const v of part.variants){
    function dump(p){main.fill(0,p.at,p.at+12);main[p.weightAt]=0;return [p.bone,...p.xyz];}
    const mesh=v.meshes.map(m=>({material:m.ref,runs:m.runs,corners:m.corners.map(c=>{
      main.fill(0,c.at,c.at+8);return [c.vi,c.ni,c.s,c.t];
    })}));
    const path='meshes/'+numbered(part.id,part.name)+'/'+numbered(v.index,v.name)+'.json';
    info.geometry.push({part:part.id,variant:v.index,path});
    files[path]=JSON.stringify({name:v.name,vertices:v.verts.map(dump),normals:v.norms.map(dump),mesh},(k,x)=>Object.is(x,-0)?'~-zero':x).replace(/"~-zero"/g,'-0');
  }
  for(const seq of model.sequences){
    const {id,name,flags,fps,frames,events,movement,activity,weight,blendType,start,end}=seq;
    const path='animations/'+numbered(id,name)+'.json';
    info.animations.push(path);
    const blends=list(seq.blends,j=>S.channels(model,seq,j).map(t=>t?Array.from(t):null));
    files[path]=JSON.stringify({name,flags,fps,frames,activity,weight,events,movement,blendType,start,end,blends},(k,x)=>Object.is(x,-0)?'~-zero':x).replace(/"~-zero"/g,'-0');
  }
  files['project.json']=pack(info);files['layout.bin']=main;
  if(side)files['texture-layout.bin']=side;
  files['README.txt']=[
    'Gunman Model Studio project','',
    'Edit the JSON files or indexed BMPs, ZIP the folder and use Import to rebuild it.',
    'Keep original file names, table lengths, mesh topology, sequence lengths and texture dimensions.',
    'layout.bin stores offsets, original compressed animation runs and compiler-specific data.',
    'The rig, mesh vectors, material indices, UVs, texture indices and palettes are rebuilt from components.',
    'Each vertex or normal is [bone, x, y, z] in local bone space.',
    'Mesh corners are [vertex, normal, pixel U, pixel V]. Signed run sizes denote strips (+) or fans (-).',
    'Animations contain one or more blends. Each blend has six channels per bone in rig order.',
    'Channels are X Y Z translation and X Y Z rotation (radians), each as int16 samples or null for zero.',
    'Local component = rig base + sample * rig scale. Frame zero is the first sample.',
    'Changed tracks are recompressed when imported. Relative track offsets must fit 16 bits.',
    'View selections in project.json are separate from the data. Rebuilt MDLs can keep or collapse body options.'
  ].join('\r\n');
  return files;
}
// Emit explicit samples in runs of up to 255 frames. Omit all-zero channels.
function encodeTracks(blends,frames){
  const base=new Uint8Array(blends.length*blends[0].length*2),d=B.view(base);
  const result=[base];let pos=base.length;
  for(let j=0;j<blends.length;j++)for(let ch=0;ch<blends[j].length;ch++){
    const track=blends[j][ch];if(!track||!track.some(x=>x))continue;
    const o=(j*blends[j].length+ch)*2,distance=pos-(o-o%12);
    check(distance<=65535,'Edited animation exceeds the MDL channel offset limit');
    d.setUint16(o,distance,true);
    for(let k=0;k<frames;){
      let n=Math.min(255,frames-k),valid=n;
      while(valid>1&&track[k+valid-1]===track[k+valid-2])valid--;
      const run=new Uint8Array(2+2*valid),v=B.view(run);
      run[0]=valid;run[1]=n;
      for(let t=0;t<valid;t++)v.setInt16(2+2*t,track[k+t],true);
      result.push(run);pos+=run.length;k+=n;
    }
  }
  result.push(new Uint8Array((-pos)&3));
  return B.join(result);
}
function reconstruct(files) {
  const get=name=>{check(typeof name==='string'&&Object.prototype.hasOwnProperty.call(files,name),'Missing '+name);return files[name];};
  const json=n=>JSON.parse(B.text(get(n)));
  const info=json('project.json');
  check(info.format==='Gunman Studio 1','Unrecognized project format');
  let main=new Uint8Array(get('layout.bin'));
  const side=info.sideName?new Uint8Array(get('texture-layout.bin')):null,mt=side||main;
  const model=S.read(main,side),w=writer(main),mw=writer(mt);
  const rig=json('rig.json');
  for(const b of model.bones){
    const a=rig.bones[b.id],o=b.at;
    if(a.name!==b.name)w.str(o,a.name);
    w.i(o+32,integer(a.parent,-1,b.id-1));w.i(o+36,a.flags);
    for(let j=0;j<6;j++)w.i(o+40+4*j,a.controller[j]);
    w.vec(o+64,a.base,6);w.vec(o+88,a.scale,6);
  }
  for(const c of model.controllers){
    const a=rig.controllers[c.id],o=c.at;
    w.i(o,a.bone);w.i(o+4,a.type);w.f(o+8,a.start);w.f(o+12,a.end);w.i(o+16,a.rest);w.i(o+20,a.channel);
  }
  for(const b of model.boxes){
    const a=rig.boxes[b.id],o=b.at;
    w.i(o,a.bone);w.i(o+4,a.group);w.vec(o+8,a.min);w.vec(o+20,a.max);
  }
  for(const b of model.attachments){
    const a=rig.attachments[b.id],o=b.at;
    if(a.name!==b.name)w.str(o,a.name);
    w.i(o+32,a.type);w.i(o+36,a.bone);w.vec(o+40,a.origin);w.vec(o+52,a.axes,9);
  }
  const skins=json('skins.json');
  model.skins.forEach((row,j)=>row.forEach((v,k)=>mw.h(model.materials.i(200)+2*(j*row.length+k),skins[j][k])));
  for(const t of model.textures){
    const entry=info.textures[t.id],a=readBMP(t,get(entry.path));
    if(entry.name!==t.name)mw.str(t.at,entry.name,64);
    mw.i(t.at+64,entry.flags);
    mt.set(a.pixels,t.start);mt.set(a.palette,t.start+t.w*t.h);
  }
  let index=0;
  for(const p of model.parts)for(const v of p.variants){
    const entry=info.geometry[index++],a=json(entry.path);
    check(entry.part===p.id&&entry.variant===v.index&&a.mesh.length===v.meshes.length,'Mesh layout changed');
    if(a.name!==v.name)w.str(v.at,a.name,64);
    function writeList(dest,src){
      check(src.length===dest.length,'Vertex count changed');
      dest.forEach((x,k)=>{
        const [bone,...xyz]=src[k];w.vec(x.at,xyz);main[x.weightAt]=integer(bone,0,model.bones.length-1);
      });
    }
    writeList(v.verts,a.vertices);writeList(v.norms,a.normals);
    v.meshes.forEach((m,k)=>{
      const t=a.mesh[k];check(t.corners.length===m.corners.length&&String(t.runs)===String(m.runs),'Topology changed');
      w.i(m.at+8,t.material);
      m.corners.forEach((c,j)=>{for(let h=0;h<4;h++)w.h(c.at+2*h,t.corners[j][h]);});
    });
  }
  const chunks=[main];let pos=main.length;
  for(const seq of model.sequences){
    const a=json(info.animations[seq.id]),o=seq.at;
    check(a.frames===seq.frames&&a.blends.length===seq.blends&&a.events.length===seq.events.length,'Sequence length changed');
    if(a.name!==seq.name)w.str(o,a.name);
    w.f(o+32,a.fps);w.i(o+36,a.flags);w.i(o+40,a.activity);w.i(o+44,a.weight);
    w.vec(o+76,a.movement);
    for(let k=0;k<2;k++)w.i(o+128+4*k,a.blendType[k]);
    w.vec(o+136,a.start,2);w.vec(o+144,a.end,2);
    seq.events.forEach((e,k)=>{
      const s=a.events[k];w.i(e.at,s.frame);w.i(e.at+4,s.event);w.i(e.at+8,s.type);
      if(s.options!==e.options)w.str(e.at+12,s.options,64);
    });
    let dirty=false;
    a.blends.forEach((blend,j)=>{
      const raw=S.channels(model,seq,j);
      check(blend.length===raw.length,'Channel count changed');
      blend.forEach((track,k)=>{
        check(track===null||(Array.isArray(track)&&track.length===a.frames),'Invalid animation track');
        if(!track){if(raw[k])dirty=true;return;}
        for(let f=0;f<a.frames;f++)if(integer(track[f],-32768,32767)!==(raw[k]?raw[k][f]:0))dirty=true;
      });
    });
    if(dirty){
      const chunk=encodeTracks(a.blends,a.frames);
      w.i(o+124,pos);chunks.push(chunk);pos+=chunk.length;
    }
  }
  w.i(72,pos);
  if(chunks.length>1)main=B.join(chunks);
  const result=S.read(main,side);
  for(const seq of result.sequences)for(let k=0;k<seq.blends;k++)S.channels(result,seq,k);
  return {model:result,file:clean(String(info.file).split('/').pop()),sideName:side?clean(info.sideName):null,state:restoreView(result,info.view)};
}
function restoreView(m,v){
  const state=S.defaults(m);
  if(!v)return state;
  state.motion=!!v.motion;
  state.seq=integer(v.seq,-1,m.sequences.length-1);state.skin=integer(v.skin,0,m.skins.length-1);
  state.variants=m.parts.map((p,k)=>integer(v.variants[k],0,p.variants.length-1));
  state.hidden=v.hidden.filter(x=>typeof x==='string'&&/^[0-9.]+$/.test(x));
  state.frame=Math.min(Math.max(0,finite(v.frame)),state.seq<0?0:m.sequences[state.seq].frames-1);
  for(const k of ['blend','blendY','explode'])state[k]=Math.min(1,Math.max(0,finite(v[k])));
  state.controls=m.controllers.map((c,k)=>finite(v.controls[k]||0));
  state.adjust=m.bones.map((b,k)=>v.adjust[k]?vector(v.adjust[k],6):null);
  return state;
}
const api={clean,numbered,bmp,readBMP,quantize,native,deconstruct,reconstruct};
if(node)module.exports=api;else root.Project=api;
})(globalThis);
