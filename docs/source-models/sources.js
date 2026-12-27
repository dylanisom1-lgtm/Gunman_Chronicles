// The guide requests only published project IDs. The separate file picker
// reads a local folder in this tab and never uploads its contents.
(function(root){
'use strict';
const {models,maps}=root.Library;
const extras={player:'playert.mdl',w_gauss:'w_gausst.mdl',w_grenade:'w_grenadet.mdl'};
function guide(){
  const byId=new Map(models.map(x=>[x.id,x]));
  return {
    hosted:true,models,banks:new Map(Object.entries(extras)),
    async getModel(id,signal){
      const entry=byId.get(id);
      if(!entry)throw Error('Unknown model.');
      const response=await fetch('./projects/'+encodeURIComponent(id)+'.zip',{
        mode:'same-origin',credentials:'omit',redirect:'error',signal
      });
      if(!response.ok)throw Error('Model download failed ('+response.status+').');
      const bytes=new Uint8Array(await response.arrayBuffer());
      if(signal?.aborted)throw signal.reason;
      const files=await Binary.unzip(bytes);
      if(signal?.aborted)throw signal.reason;
      const {model}=Project.reconstruct(files);
      if(model.internal!==entry.file||model.sequences.length!==entry.seqs||
         model.textures.length!==entry.textures||model.bones.length!==entry.bones)
        throw Error('Model data differs from the catalog. Refresh the guide.');
      if(files['bank.json']){
        const list=JSON.parse(Binary.text(files['bank.json']));
        model.extraTextures=list.map(t=>Project.readBMP(t,files['bank/'+t.id+'.bmp']));
      }
      return model;
    }
  };
}
const known=new Set([...models.flatMap(x=>[x.file,x.side]),...Object.values(extras)].filter(Boolean).map(n=>n.toLowerCase()));
const subdirs=new Set();
for(const path of known){
  const parts=path.split('/');
  while(parts.length>1){parts.pop();subdirs.add(parts.join('/'));}
}
function fromFiles(files){
  const entries=new Map();
  for(const file of files){
    // webkitRelativePath includes the name of the chosen folder.
    const path=(file.webkitRelativePath||file.name).toLowerCase().replace(/\\/g,'/');
    const rel=path.includes('/')?path.slice(path.indexOf('/')+1):path;
    const key=rel.replace(/^(?:rewolf\/)?models\//,'');
    if(known.has(key))entries.set(key,file);
  }
  return library(entries);
}
async function fromDirectory(handle){
  // Look only in the installation's model tree, including nested player folders.
  for(const name of ['rewolf','models']){
    try{handle=await handle.getDirectoryHandle(name);}
    catch(err){if(err.name!=='NotFoundError')throw err;}
  }
  const entries=new Map();
  async function visit(dir,prefix){
    for await(const child of dir.values()){
      const key=prefix+child.name.toLowerCase();
      if(child.kind==='file'&&known.has(key))entries.set(key,child);
      if(child.kind==='directory'&&subdirs.has(key))await visit(child,key+'/');
    }
  }
  await visit(handle,'');
  return library(entries);
}
function library(entries){
  const has=name=>entries.has(name.toLowerCase());
  const included=models.filter(x=>has(x.file)&&(!x.side||has(x.side)));
  const missing=models.find(x=>has(x.file)&&x.side&&!has(x.side));
  if(!included.length)throw Error(missing?'Include '+missing.side+' alongside '+missing.file+'.':'No matching models. Choose the rewolf/models folder or import a single MDL.');
  const byId=new Map(included.map(x=>[x.id,x]));
  const banks=new Map(Object.entries(extras).filter(([,name])=>has(name)));
  async function read(name){
    const entry=entries.get(name.toLowerCase());
    const file=entry.getFile?await entry.getFile():entry;
    if(file.size>64*1024*1024)throw Error(name+' exceeds the 64 MB file limit.');
    return new Uint8Array(await file.arrayBuffer());
  }
  function getBytes(id){
    const item=byId.get(id);
    if(!item)throw Error('Model unavailable in this folder.');
    return Promise.all([read(item.file),item.side?read(item.side):null]);
  }
  return {
    hosted:false,models:included,banks,missing,getBytes,
    readBank:id=>read(banks.get(id)),
    getModel:async id=>Studio.read(...await getBytes(id))
  };
}
function references(){
  const rows=[['Model','Map','Level','Match','Entity class','Field','Spawner','Count']];
  for(const model of models)for(const map of maps)for(const r of model.levels[map.id]||[]){
    rows.push([model.file,map.id,map.name,r.field?'Direct':'Inferred',r.kind,r.field||'',r.maker?'Yes':'No',r.n]);
  }
  return rows.map(row=>row.map(s=>'"'+String(s).replace(/"/g,'""')+'"').join(',')).join('\r\n')+'\r\n';
}
root.Sources={guide,fromFiles,fromDirectory,references};
})(window);
