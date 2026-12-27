// One independent GLB per installed model. Only the completed ZIP entries
// or the current folder write are retained between models.
(function(root){
'use strict';
function paths(models){
  const used=new Set();
  return models.map(item=>{
    const stem=item.file.replace(/\.mdl$/i,'').replace(/[\\/]/g,'-').replace(/[^\w.-]/g,'_');
    let name=stem+'.glb',n=2;
    while(used.has(name.toLowerCase()))name=stem+'-'+(n++)+'.glb';
    used.add(name.toLowerCase());
    return name;
  });
}
async function newFolder(parent){
  // Never reuse an existing export directory.
  const used=new Set();
  for await(const name of parent.keys())used.add(name.toLowerCase());
  const base='Gunman GLBs';
  let name=base,n=2;
  while(used.has(name.toLowerCase()))name=base+' ('+(n++)+')';
  return parent.getDirectoryHandle(name,{create:true});
}
async function writeFile(dir,name,bytes){
  const file=await dir.getFileHandle(name,{create:true});
  const stream=await file.createWritable();
  try{
    await stream.write(bytes);await stream.close();
  }catch(err){
    await stream.abort().catch(()=>{});throw err;
  }
}
async function run({models,getBytes,folder=null,alternates=true,motion=false,signal,progress}){
  const names=paths(models),zip=folder?null:new Binary.ZipWriter();
  let size=0,done=0;
  for(const [i,item] of models.entries()){
    if(signal.aborted)break;
    progress({done,name:names[i],size});
    try{
      const source=await getBytes(item.id);
      if(signal.aborted)break;
      const model=Studio.read(...source),state=Studio.defaults(model);
      state.motion=motion;
      const bytes=exportGLB(model,state,item.name,'all',{alternates});
      if(folder)await writeFile(folder,names[i],bytes);
      else await zip.addCompressed(names[i],bytes);
      size+=bytes.length;done++;
    }catch(e){
      throw Error('Could not export '+item.file+'. '+e.message);
    }
  }
  if(signal.aborted)return {done,size,cancelled:true};
  progress({done,name:'',size});
  return {done,size,blob:zip?zip.finish(true):null};
}
root.Batch={paths,newFolder,run};
})(window);
