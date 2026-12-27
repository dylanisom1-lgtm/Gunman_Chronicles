(function(){
'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s));
const S=Studio,B=Binary,R=Scene,P=Project;
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const title=s=>s.replace(/^(ref[-_])/i,'').replace(/[_#-]/g,' ').replace(/\b\w/g,x=>x.toUpperCase());
const fmt=x=>x.toLocaleString('en-US'),selector=(list,sel)=>list.map(([k,v])=>`<option value="${esc(k)}" ${String(k)===String(sel)?'selected':''}>${esc(v)}</option>`).join('');
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name]||''}</svg>`;
const btn=(symbol,text,attrs='',cls='')=>`<button class="icon ${cls}" title="${esc(text)}" aria-label="${esc(text)}" ${attrs}>${icon(symbol)}</button>`;
const head=(name,extra='')=>`<div class="sectionhead"><h3>${esc(name)}</h3><span class="spacer"></span>${extra}</div>`;
const select=(name,list,value,attrs)=>`<div class="select"><select aria-label="${esc(name)}" ${attrs}>${selector(list,value)}</select><i>${icon('ChevronDown')}</i></div>`;
const toggle=(name,key,on)=>`<label class="switchrow">${name}<input type="checkbox" data-opt="${key}" ${on?'checked':''}></label>`;
for(const e of $$('[data-i]')){
  e.insertAdjacentHTML('afterbegin',icon(e.dataset.i));
  if(e.title)e.setAttribute('aria-label',e.title);
}
const {models:catalog,maps}=Library;
let models=catalog,source=Sources.guide(),loading;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const typeIcons={Character:'UserRound',Creature:'Bone',Weapon:'Crosshair',Machine:'Settings',Vehicle:'Orbit',Item:'Package',Prop:'Box',Debris:'Shapes'};
const panel=$('#panel'),results=$('#results'),modal=$('#dialog');
const viewer=new Viewer($('#stage'),pick);
const types=['Character','Creature','Weapon','Machine','Vehicle','Item','Prop','Debris'];
let item,m,s,tab='parts',chosen=null,requested=0,play=false,last=0,loop=true,starsOnly=false,grid=false,toastTimer,selectedBone=0;
let expanded=new Set(),stars=new Set(),texURLs=new Map(),uploads=[],original=null,thumbCache=new Map(),snapshot=new Map();
try{stars=new Set(JSON.parse(localStorage.getItem('gunman.stars')||'[]'));}catch{}
function typeOptions(){
  const validTypes=types.filter(t=>models.some(x=>x.type===t));
  $('#types').innerHTML=selector([['','All types'],...validTypes.map(t=>[t,t==='Debris'?t:t==='Character'?'Characters':t+'s'])],'');
}
typeOptions();
$('#levels').innerHTML=selector([['','All levels']],'')+[...new Set(maps.map(x=>x.group))].map(group=>
  `<optgroup label="${esc(group)}">${selector(maps.filter(x=>x.group===group).map(x=>[x.id,x.id+' · '+x.name]),'')}</optgroup>`).join('');
function notice(text,delay=2600){
  const box=$('#notice');box.textContent=text;box.hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>box.hidden=true,delay);
}
function fail(e){
  const msg=e.message||String(e);
  if(modal.open)$('#error').textContent=msg;else notice(msg,5500);
}
function press(id,on){const el=$(id);el.classList.toggle('on',on);el.setAttribute('aria-pressed',String(on));}
function setIcon(id,symbol,label){
  const el=$(id);el.innerHTML=icon(symbol);if(label){el.title=label;el.setAttribute('aria-label',label);}
}
function syncButtons(){
  press('#grid',viewer.opts.grid);press('#skeleton',viewer.opts.rig);press('#loop',loop);
  press('#stars',starsOnly);press('#layout',grid);press('#follow',viewer.opts.follow);
  setIcon('#layout',grid?'List':'LayoutGrid',grid?'Switch to list':'Switch to grid');
  const expanded=document.body.classList.contains('expanded');
  setIcon('#expand',expanded?'Minimize':'Maximize',expanded?'Restore workspace (M)':'Expand workspace (M)');
}
function closeDrawer(){document.body.classList.remove('lib-open','ins-open');}
$('#showLibrary').onclick=()=>document.body.classList.add('lib-open');
$('#showInspector').onclick=()=>document.body.classList.add('ins-open');
for(const e of $$('[data-close],#scrim'))e.onclick=closeDrawer;
function resetFilters(){
  $('#types').value=$('#levels').value=$('#query').value='';starsOnly=false;syncButtons();library(true);
}
function library(top=false){
  previews.disconnect();
  const words=$('#query').value.toLowerCase().trim().split(/\s+/),type=$('#types').value,level=$('#levels').value;
  const list=[...uploads,...models].filter(x=>!((type&&type!==x.type)||(level&&!x.levels[level])||(starsOnly&&!stars.has(x.id)))&&
    words.every(w=>(x.name+' '+x.file+' '+x.type+' '+Object.keys(x.levels).join(' ')).toLowerCase().includes(w)));
  $('#modelCount').textContent=list.length;
  results.classList.toggle('tiles',grid);
  results.innerHTML=list.map(x=>{
    const fav=stars.has(x.id);
    const info=x.levels[level],match=info?(info.some(v=>v.field)?' · Direct':' · Inferred'):'';
    return `<div class="asset${x===item?' active':''}" data-id="${esc(x.id)}">
      <button class="open" title="${esc(x.file)}" aria-pressed="${x===item}">${x.thumbnail?`<img alt="" src="${esc(x.thumbnail)}">`:`<span class="glyph thumb">${icon(typeIcons[x.type]||'Box')}</span>`}
        <span class="label"><b>${esc(x.name)}</b><small>${esc(x.type+match)}</small></span></button>
      ${btn('Star',fav?'Remove from favorites':'Add to favorites','',`star${fav?' filled':''}`)}</div>`;
  }).join('')||`<div class="blank">${starsOnly?'No favorites match.':'No matching models.'}<br><button class="link" id="clear">Clear filters</button></div>`;
  if(top)results.scrollTop=0;
  if(source)for(const el of $$('#results .glyph'))previews.observe(el);
}
for(const id of ['#query','#types','#levels'])$(id).oninput=()=>library(true);
function revealSelection(){
  const row=$('.asset.active');
  if(!row||!results.clientHeight)return;
  const offset=row.getBoundingClientRect().top-results.getBoundingClientRect().top;
  results.scrollTop+=offset-(results.clientHeight-row.clientHeight)/2;
}
$('#layout').onclick=()=>{grid=!grid;syncButtons();library();revealSelection();};
$('#stars').onclick=()=>{starsOnly=!starsOnly;syncButtons();library(true);};
results.onclick=e=>{
  if(e.target.closest('#clear')){resetFilters();return;}
  const row=e.target.closest('.asset');if(!row)return;
  const id=row.dataset.id,obj=[...uploads,...models].find(x=>x.id===id);
  if(e.target.closest('.star')){
    if(stars.has(id))stars.delete(id);else stars.add(id);
    try{localStorage.setItem('gunman.stars',JSON.stringify([...stars].filter(x=>!x.startsWith('import-'))));}catch{}
    library();return;
  }
  closeDrawer();load(obj);
};
function thumbnail(model,obj){
  const scene=R.pose(model,S.defaults(model)),camera=new R.Camera(...R.angles(obj));
  camera.fit(scene,160,160,.88);
  return URL.createObjectURL(new Blob([B.png(160,160,R.raster(scene,camera))],{type:'image/png'}));
}
// Load a small preview sheet for nearby rows. The project's mesh and
// animation data are fetched only when the model is opened or exported.
const previews=new IntersectionObserver(entries=>{
  for(const {isIntersecting,target} of entries){
    if(!isIntersecting||!target.isConnected)continue;
    previews.unobserve(target);
    const row=target.closest('.asset'),obj=models.find(x=>x.id===row.dataset.id);
    if(obj)preview(target,obj,source);
  }
},{root:results,rootMargin:'120px'});
async function preview(el,obj,folder){
  try{
    if(folder.hosted){
      const index=catalog.indexOf(obj),tile=document.createElement('i');
      tile.style.backgroundImage='url("projects/preview-'+Math.floor(index/25)+'.webp")';
      tile.style.backgroundPosition=(index%5)*25+'% '+(Math.floor(index/5)%5)*25+'%';
      el.className='thumb sheet';el.replaceChildren(tile);return;
    }
    const model=await folder.getModel(obj.id);
    if(!el.isConnected||source!==folder)return;
    obj.thumbnail=thumbnail(model,obj);
    const img=new Image();img.alt='';img.src=obj.thumbnail;el.replaceWith(img);
  }catch{
    // Keep the category icon. Opening the model reports the specific error.
  }
}
function record(obj){
  item=obj;m=null;s=null;
  viewer.model=null;
  clearURLs();closeDrawer();document.body.classList.remove('expanded');
  document.body.classList.add('catalog');
  $('#notice').hidden=true;
  $('#retry').hidden=true;
  $('#loadingModel').textContent='Loading 3D model…';
  $('#export').disabled=true;
  $('#recordType').textContent=obj.type+'  /  '+(catalog.indexOf(obj)+1).toString().padStart(3,'0');
  $('#recordName').textContent=obj.name;
  $('#recordFile').textContent=obj.file+(obj.side?' + '+obj.side:'');
  $('#recordStats').innerHTML=[['Bones',obj.bones],['Textures',obj.textures],['Sequences',obj.seqs]]
    .map(([label,n])=>`<div><dt>${label}</dt><dd>${n}</dd></div>`).join('');
  $('#panelTitle').textContent='Level index';
  panel.innerHTML=levels();panel.scrollTop=0;
  document.title=obj.name+' · Source Models';
  selectRow();
}
function selectRow(){
  window.frameElement?.dispatchEvent(new CustomEvent('catalog-selection',{detail:item.model?'':item.id}));
  if(!item.model){
    try{history.replaceState(null,'','#'+item.id);}catch{}
  }
  for(const row of $$('.asset')){
    const active=row.dataset.id===item.id;
    row.classList.toggle('active',active);row.querySelector('.open').setAttribute('aria-pressed',String(active));
  }
}
async function mount(folder){
  const target=folder.models.find(x=>x.id===item?.id)||folder.models[0];
  for(const obj of catalog){
    if(obj.thumbnail)URL.revokeObjectURL(obj.thumbnail);
    delete obj.thumbnail;snapshot.delete(obj.id);
  }
  source=folder;models=folder.models;
  $('#sourceStatus').textContent=folder.hosted?'Field guide':models.length+' local models';
  $('#returnGuide').hidden=folder.hosted;
  typeOptions();resetFilters();closeDrawer();playing(false);
  item=m=s=null;
  await load(target);
  revealSelection();
  if(!m||folder.hosted)return;
  const suffix=folder.missing?' Missing '+folder.missing.side+'.':'';
  notice(models.length+' of '+catalog.length+' models available.'+suffix);
}
async function chooseFolder(){
  if(batchController)return;
  if(!window.showDirectoryPicker){$('#directory').click();return;}
  try{
    const handle=await window.showDirectoryPicker({mode:'read',id:'gunman-models'});
    await mount(await Sources.fromDirectory(handle));
  }catch(err){
    if(err.name==='SecurityError')$('#directory').click();
    else if(err.name!=='AbortError')fail(err);
  }
}
$('#returnGuide').onclick=()=>mount(Sources.guide());
$('#retry').onclick=()=>load(item);
$('#directory').onchange=async e=>{
  const input=e.target;
  try{if(input.files.length)await mount(Sources.fromFiles(input.files));}
  catch(err){fail(err);}
  finally{input.value='';}
};
document.addEventListener('click',e=>{
  if(e.target.closest('[data-references]'))save('Gunman-level-references.csv',Sources.references(),'text/csv;charset=utf-8');
});
function clearURLs(){
  for(const url of texURLs.values())URL.revokeObjectURL(url);
  texURLs.clear();thumbCache.clear();
}
function copyState(state){
  return {...state,controls:[...state.controls],variants:[...state.variants],hidden:[...state.hidden],adjust:state.adjust.map(a=>a&&[...a]),overrides:{...state.overrides}};
}
async function load(obj,reset=false){
  if(!obj||(!reset&&item===obj&&m))return;
  const transaction=++requested;playing(false);
  loading?.abort();
  loading=new AbortController();
  try{
    if(item&&s&&!reset)snapshot.set(item.id,copyState(s));
    const current=obj.model||(obj===item&&m);
    if(!current)record(obj);
    const model=current||await source.getModel(obj.id,loading.signal);
    if(transaction!==requested)return;
    const initial=obj.state||S.defaults(model);
    if(!initial.variants.length||!model.bones.length||!model.skins.length)throw Error('This file contains no drawable geometry');
    if(reset)snapshot.delete(obj.id);
    clearURLs();item=obj;m=model;original=initial;
    s=copyState(snapshot.get(obj.id)||original);
    const startMotion=source.hosted&&!obj.model&&!reset&&!snapshot.has(obj.id)&&!reducedMotion.matches;
    if(startMotion&&m.sequences[s.seq]?.frames===1){
      const first=m.sequences.findIndex(q=>q.frames>1&&/^idle/i.test(q.name));
      const moving=first>=0?first:m.sequences.findIndex(q=>q.frames>1);
      if(moving>=0)s.seq=moving;
    }
    document.body.classList.remove('catalog');
    $('#export').disabled=false;
    $('#panelTitle').textContent='Inspector';
    expanded=new Set();chosen=null;selectedBone=0;tab='parts';
    Object.assign(viewer.opts,{rig:false,boxes:false,attach:false,bone:-1,selected:null});
    if(reset){viewer.opts.grid=true;$('#mode').value='textured';setMode();}
    $('#title').textContent=item.name;$('#filename').textContent=item.file;
    document.title=item.name+' · Gunman Model Studio';
    $('#identity').title=item.file;
    selectRow();
    viewer.load(m,s,item);syncButtons();updateSequences();inspect(true);
    $('#notice').hidden=true;
    if(startMotion)playing(true);
    if(reset)notice('Model and view reset');
  }catch(e){
    if(transaction!==requested)return;
    if(!obj.model){
      record(obj);
      $('#loadingModel').textContent=source.hosted?'Could not open this model. Check your connection and try again.':e.message;
      $('#retry').hidden=false;
    }else fail(e);
  }
}
function setMode(){
  const mode=$('#mode').value;viewer.opts.mode=mode;
  $('#modeIcon').innerHTML=icon(mode==='wire'?'Shapes':mode==='solid'?'Cuboid':'Box');
  $('#modeText').textContent=title(mode);viewer.draw(false);
}
$('#mode').onchange=setMode;
$('#fit').onclick=()=>viewer.fit(true);
$('#grid').onclick=()=>{viewer.opts.grid=!viewer.opts.grid;syncButtons();viewer.draw(false);};
$('#skeleton').onclick=()=>{viewer.opts.rig=!viewer.opts.rig;syncButtons();viewer.draw(false);if(tab==='rig')inspect();};
$('#expand').onclick=()=>{document.body.classList.toggle('expanded');syncButtons();};
$('#reset').onclick=()=>{if(m)load(item,true);};
let pendingFrame;
function playing(on){
  cancelAnimationFrame(pendingFrame);
  play=!!(on&&s&&m.sequences[s.seq]&&m.sequences[s.seq].frames>1);
  setIcon('#play',play?'Pause':'Play',play?'Pause (Space)':'Play (Space)');
  $('#play').classList.toggle('playing',play);
  if(play){last=performance.now();pendingFrame=requestAnimationFrame(tick);}
}
function tick(t){
  if(!play||!m)return;
  const seq=m.sequences[s.seq],end=seq.frames-1;
  s.frame+=Math.min(.2,Math.max(0,(t-last)/1000))*(seq.fps||1)*Number($('#speed').value);last=t;
  if(s.frame>=end){
    if(loop)s.frame%=end;
    else{s.frame=end;playing(false);}
  }
  progress();viewer.draw();
  if(play)pendingFrame=requestAnimationFrame(tick);
}
function progress(){
  const seq=m.sequences[s.seq],end=seq?seq.frames-1:0,frame=Math.round(s.frame);
  $('#frame').value=s.frame;
  const pct=(end?s.frame/end*100:0)+'%';
  $('#needle').style.left=pct;$('#elapsed').style.width=pct;
  $('#count').textContent=seq?frame+' / '+end:'Bind pose';
  const rate=end?seq.fps+' FPS':'Static';
  if($('#fps').textContent!==rate)$('#fps').innerHTML=icon('Info')+rate;
}
function ruler(){
  if(!m)return;
  const canvas=$('#ruler'),w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  canvas.width=w*2;canvas.height=h*2;
  const c=canvas.getContext('2d');c.scale(2,2);
  const end=(m.sequences[s.seq]?.frames||1)-1;
  const step=[1,2,5,10,15,20,25,50,100,200,500,1000,5000].find(n=>end/n<w/42)||10000;
  c.fillStyle='#777c81';c.font='11px "Cascadia Mono", Consolas, monospace';c.textBaseline='top';
  for(let j=0;j<=end;j+=Math.max(1,Math.floor(step/5))){
    const x=w*j/(end||1),major=j%step===0;
    c.fillStyle=major?'#aaadb2':'#cdd0d3';c.fillRect(Math.min(w-1,Math.floor(x)),major?18:23,1,major?11:6);
  }
  for(let j=0;j<=end;j+=step){
    const x=w*j/(end||1);
    if(j&&j!==end&&x>w-28)continue;
    c.fillStyle='#767b80';c.textAlign=j===0?'left':j===end?'right':'center';c.fillText(String(j),x,0);
  }
  if(end%step){c.textAlign='right';c.fillText(String(end),w,0);}
  const events=m.sequences[s.seq]?.events||[];
  c.fillStyle='#ec7d42';
  for(const e of events)if(end&&e.frame<=end)c.fillRect(w*e.frame/end-1.5,25,3,4);
  $('#track').title=events.map(e=>'Frame '+e.frame+' · Event '+e.event+' '+e.options).join('\n');
}
new ResizeObserver(ruler).observe($('#track'));
function updateSequences(){
  const dup=new Set(),options=m.sequences.map((seq,j)=>{
    const name=title(seq.name),label=dup.has(name)?name+' · '+j:name;
    dup.add(name);return [j,label];
  });
  $('#sequence').innerHTML=selector([...options,[-1,'Bind pose']],s.seq);
  const seq=m.sequences[s.seq],end=seq?seq.frames-1:0;
  $('#frame').max=end;$('#frame').step='any';
  for(const el of $$('#prev,#play,#next,#frame'))el.disabled=!end;
  const bar=$('#blendBar');bar.hidden=!seq||seq.blends<2;
  bar.innerHTML=bar.hidden?'':`<span>Blend</span><input aria-label="Sequence blend" type="range" min="0" max="100" value="${Math.round(s.blend*100)}" id="blend"><span id="blendPct"></span>`;
  if(!bar.hidden){
    const slide=$('#blend');
    const sync=()=>{$('#blendPct').textContent=slide.value+'%';fill(slide);};
    slide.oninput=()=>{s.blend=+slide.value/100;sync();viewer.draw();};sync();
  }
  progress();ruler();
}
$('#sequence').onchange=e=>{
  const resume=play;playing(false);s.seq=+e.target.value;s.frame=0;s.blend=0;
  updateSequences();viewer.fit();if(resume)playing(true);
};
$('#play').onclick=()=>{if(!play&&s.frame>=m.sequences[s.seq].frames-1)s.frame=0;playing(!play);};
$('#loop').onclick=()=>{loop=!loop;syncButtons();};
$('#follow').onclick=()=>{
  viewer.opts.follow=!viewer.opts.follow;syncButtons();viewer.draw();
  notice(viewer.opts.follow?'Camera tracking on':'Camera tracking off',1200);
};
function seek(n){
  const seq=m.sequences[s.seq];if(!seq)return;
  playing(false);s.frame=Math.max(0,Math.min(seq.frames-1,Math.round(n)));progress();viewer.draw();
}
$('#prev').onclick=()=>seek(s.frame-1);$('#next').onclick=()=>seek(s.frame+1);
$('#frame').oninput=e=>seek(+e.target.value);
$('#frame').onkeydown=e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();seek(s.frame+(e.key==='ArrowRight'?1:-1));}
};
const fill=e=>e.style.setProperty('--fill',100*(+e.value-e.min)/(e.max-e.min||1)+'%');
function pick(kind,hit){
  if(!m)return;
  if(kind==='bone'){
    tab='rig';selectedBone=hit;viewer.opts.bone=hit;chosen=null;
  }else{
    chosen=hit&&hit.mesh.id===chosen?null:hit?.mesh.id||null;
    if(chosen){tab='parts';expanded.add(hit.part.id);}
  }
  viewer.opts.selected=chosen;viewer.draw(false);inspect();
  panel.querySelector('.selected')?.scrollIntoView({block:'nearest'});
}
function partsPreview(id){
  const key=id+'/'+s.variants[id]+'/'+s.skin;
  if(thumbCache.has(key))return thumbCache.get(key);
  const st=S.defaults(m);st.variants=s.variants;st.overrides=s.overrides;st.skin=s.skin;
  st.hidden=m.parts.filter(p=>p.id!==id).map(p=>String(p.id));
  const scene=R.pose(m,st);
  if(!scene.pieces.length)return icon('CircleOff');
  const cam=new R.Camera(...R.angles(item));cam.fit(scene,128,128,.8);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  canvas.getContext('2d').putImageData(new ImageData(R.raster(scene,cam),128,128),0,0);
  const html=`<img src="${canvas.toDataURL()}" alt="">`;thumbCache.set(key,html);return html;
}
function texture(id){return s.overrides[id]||m.textures[id];}
function imageURL(id){
  if(!texURLs.has(id)){
    const t=texture(id);
    texURLs.set(id,URL.createObjectURL(new Blob([B.png(t.w,t.h,R.rgba(t))],{type:'image/png'})));
  }
  return texURLs.get(id);
}
function skinRow(){
  if(m.skins.length<=1)return '';
  return `<div class="row skin"><h3>Skin</h3>${select('Skin family',m.skins.map((r,j)=>[j,'Skin '+(j+1)]),s.skin,'id="skin"')}</div>`;
}
function eye(key,off,label){return btn(off?'EyeOff':'Eye',(off?'Show ':'Hide ')+label,`data-eye="${key}"`,'eye');}
const variantTitle=v=>/^blank$/i.test(v.name)?'None':title(v.name)||'Default';
function parts(){
  const active=S.active(m,s),unique=new Set();
  let triangles=0;
  for(const a of active){
    triangles+=a.mesh.indices.length/3;
    for(const c of a.mesh.corners)unique.add(a.part.id+'-'+c.vi);
  }
  const single=S.active(m,s,true),canExplode=single.length>1||single.some(x=>new Set(x.body.verts.map(v=>v.bone)).size>1);
  const percent=Math.round(s.explode*100);
  const stats=[['Waypoints','Vertices',unique.size],['Triangle','Triangles',triangles],['Bone','Bones',m.bones.length],['Clapperboard','Sequences',m.sequences.length]];
  return `<div class="block">
    ${head('Exploded view',`<span id="pct" class="value">${percent}%</span>`)}
    <div class="slide">${icon('Box')}<input id="explode" type="range" min="0" max="100" aria-label="Exploded view" value="${percent}" ${canExplode?'':'disabled'}>${icon('Boxes')}</div>
    ${canExplode?'':'<div class="meta">Single rigid mesh</div>'}
    <button class="link" id="assemble" style="margin-top:10px" ${s.hidden.length||s.explode?'':'hidden'}>${icon('FoldHorizontal')}Reassemble</button>
    </div><div class="block groups">
    ${head('Body groups',`<span class="value">${m.parts.length}</span>`)}
    ${m.parts.map(part=>{
      const id=part.id,open=expanded.has(id),body=part.variants[s.variants[id]],hide=s.hidden.includes(String(id));
      const label=title(part.name)||'Group '+(id+1);
      const meshHtml=body.meshes.map(mesh=>{
        const t=texture(m.skins[s.skin][mesh.ref]),off=s.hidden.includes(mesh.id);
        return `<div class="meshline${hide||off?' off':''}${chosen===mesh.id?' selected':''}">
          <button class="link" data-highlight="${mesh.id}" title="${esc(t.name)} · ${mesh.indices.length/3} triangles"><img class="thumb" alt="" src="${imageURL(t.id)}"><span class="cut">${esc(t.name)}</span></button>
          ${btn('Focus','Isolate mesh',`data-isolate="${mesh.id}"`)}${eye(mesh.id,off,t.name)}</div>`;
      }).join('');
      return `<div class="part"><div class="partline${hide?' off':''}">
        <button class="thumb" data-part="${id}" title="Inspect ${esc(label)}">${partsPreview(id)}</button>
        <div class="partname"><button data-part="${id}" aria-expanded="${open}"><span class="cut">${esc(label)}</span>${icon(open?'ChevronDown':'ChevronRight')}</button>
        <div class="variant"><span class="cut">${part.variants.length>1?esc(variantTitle(body)):body.meshes.length+(body.meshes.length===1?' mesh':' meshes')}</span>
          ${part.variants.length>1?`${icon('ChevronDown')}<select data-variant="${id}" aria-label="${esc(label)} variant">${selector(part.variants.map(v=>[v.index,variantTitle(v)]),body.index)}</select>`:''}
        </div></div>${eye(id,hide,label)}</div>
        ${open?`<div class="meshes">${meshHtml||'<span class="meta">No mesh in this variant</span>'}</div>`:''}
        </div>`;
    }).join('')}${skinRow()}</div>
    <div class="block">${head('Model statistics')}<div class="stats">${stats.map(([sym,text,n])=>`<div class="stat">${icon(sym)}<div><b>${fmt(n)}</b><small>${text}</small></div></div>`).join('')}</div></div>`;
}
function reassemble(all=false){
  s.explode=0;s.hidden=[];chosen=viewer.opts.selected=null;
  if(all)s.variants=S.defaults(m).variants;
  viewer.fit();inspect();
}
$('#showAll').onclick=()=>reassemble(true);
function textures(){
  const bank=source?.banks.get(item.id);
  return `<div class="block">${head('Texture sheets',`<span class="value">${m.textures.length}</span>`)}
    <div class="texture-grid">${m.textures.map(t=>`<button class="texture${s.overrides[t.id]?' edit':''}" data-texture="${t.id}">
    <img alt="" src="${imageURL(t.id)}"><b class="cut">${esc(t.name)}</b><small>${t.w} × ${t.h}${s.overrides[t.id]?' · Edited':''}</small></button>`).join('')}</div>
    ${skinRow()}</div><div class="block"><button class="button" id="pack">${icon('Download')}Texture pack</button></div>
    ${bank?`<div class="block">${head('Separate texture bank')}<p class="meta">This model uses its embedded textures. You can also inspect the separate set.</p>
    <button class="link" style="margin-top:8px" id="bank">${icon('Images')}Browse ${esc(bank)}</button></div>`:''}`;
}
function rig(){
  const b=m.bones[selectedBone],adj=s.adjust[selectedBone]||[0,0,0,0,0,0];
  const count=m.boxes.length,attachments=m.attachments.length;
  const depth=[];
  return `<div class="block">
    ${toggle('Skeleton','rig',viewer.opts.rig)}
    ${count?toggle('Hitboxes · '+count,'boxes',viewer.opts.boxes):''}
    ${attachments?toggle('Attachments · '+attachments,'attach',viewer.opts.attach):''}</div>
    <div class="block">${head(b.name,btn('RotateCcw','Reset offsets','id="clearBone"'))}
    <div class="meta">Parent &nbsp; ${esc(m.bones[b.parent]?.name||'Root')}<br>Local rotation offset in degrees</div>
    <div class="axes-values">${[0,1,2].map(j=>`<label>${'XYZ'[j]}<input type="number" min="-360" max="360" step="1" data-angle="${j+3}" value="${+(adj[j+3]*180/Math.PI).toFixed(2)}"></label>`).join('')}</div></div>
    ${m.controllers.length?`<div class="block">${head('Bone controllers',btn('RotateCcw','Reset controllers','id="clearControls"'))}
      ${m.controllers.map(c=>{
        const deg=(s.controls[c.id]||0)*180/Math.PI,lo=Math.min(c.start,c.end,0),hi=Math.max(c.start,c.end,0);
        return `<div class="tune"><label for="ctrl${c.id}">${esc(m.bones[c.bone]?.name||'Controller '+c.id)} · ${c.type&8?'X':c.type&16?'Y':'Z'}</label><div class="slide"><input id="ctrl${c.id}" data-control="${c.id}" type="range" min="${lo}" max="${hi}" step=".1" value="${deg}"><output>${+deg.toFixed(1)}°</output></div></div>`;
      }).join('')}</div>`:''}
    <div class="block">${head('Bone hierarchy',`<span class="value">${m.bones.length}</span>`)}
      ${m.bones.map(bone=>{
        depth[bone.id]=bone.parent<0?0:depth[bone.parent]+1;
        return `<button class="boneitem${bone.id===selectedBone?' selected':''}" data-bone="${bone.id}" style="padding-left:${4+Math.min(depth[bone.id],12)*8}px" title="${esc(bone.name)}">${icon(bone.parent<0?'Network':'Bone')}<span class="cut">${esc(bone.name)}</span></button>`;
      }).join('')}</div>`;
}
function levels(){
  const list=maps.filter(x=>item.levels[x.id]);
  return `<div class="block">${head('Level references',`<span class="value">${list.length} / ${maps.length}</span>`)}
    <p class="meta">${item.model?'Imported models have no level index.':list.length?'Direct matches use filenames. Inferred matches use entity classes and can vary in game.':'No matches in the map records. Models can also load through game code.'}</p>
    ${list.map(map=>{
      const refs=item.levels[map.id],total=refs.reduce((n,r)=>n+r.n,0),n=refs.reduce((n,r)=>r.field?n+r.n:n,0);
      return `<details class="level"><summary><span class="badge">${total}</span>${esc(map.name)}</summary>
        <div class="meta">${esc(map.id)} · ${n} direct · ${total-n} inferred</div>
        <button class="link" data-level="${esc(map.id)}">Filter library ${icon('ArrowRight')}</button>
        ${refs.map(r=>`<div class="ref${r.field?' direct':''}">${r.n} × ${esc(r.kind)}${r.maker?' (spawner)':''}
          <div class="meta">${r.field?'Direct · '+esc(r.field):'Inferred'}</div></div>`).join('')}</details>`;
    }).join('')}</div>
    <div class="block"><button class="link" data-references>${icon('Download')} All level references · CSV</button></div>`;
}
function inspect(top=false){
  if(!m)return;
  for(const el of $$('[data-tab]'))el.classList.toggle('active',el.dataset.tab===tab);
  const scroll=panel.scrollTop;
  panel.innerHTML=({parts,textures,rig,maps:levels})[tab]();
  panel.scrollTop=top?0:scroll;
  for(const e of $$('#panel input[type="range"]'))fill(e);
}
$('#tabs').onclick=e=>{
  const el=e.target.closest('[data-tab]');if(!el)return;
  tab=el.dataset.tab;chosen=viewer.opts.selected=null;
  if(tab==='rig'){viewer.opts.rig=true;viewer.opts.bone=selectedBone;}
  syncButtons();viewer.draw(false);inspect(true);
};
panel.oninput=e=>{
  const el=e.target,d=el.dataset;
  if(el.id==='explode'){
    s.explode=+el.value/100;fill(el);$('#pct').textContent=el.value+'%';
    $('#assemble').hidden=!s.explode&&!s.hidden.length;
    viewer.fit();
  }else if(d.control!=null){
    s.controls[d.control]=+el.value*Math.PI/180;el.nextElementSibling.textContent=el.value+'°';fill(el);viewer.draw();
  }else if(d.angle!=null){
    const adj=s.adjust[selectedBone]||(s.adjust[selectedBone]=[0,0,0,0,0,0]);
    adj[+d.angle]=Math.max(-360,Math.min(360,+el.value))*Math.PI/180;viewer.draw();
  }
};
panel.onchange=e=>{
  const el=e.target,d=el.dataset;
  if(d.variant!=null){
    s.variants[d.variant]=+el.value;s.hidden=s.hidden.filter(k=>k!==d.variant&&!k.startsWith(d.variant+'.'));
    chosen=viewer.opts.selected=null;viewer.fit();
  }else if(el.id==='skin'){s.skin=+el.value;viewer.draw();}
  else if(d.opt){viewer.opts[d.opt]=el.checked;syncButtons();viewer.draw(false);return;}
  else return;
  inspect();
};
panel.onclick=e=>{
  const el=e.target.closest('button');if(!el)return;
  const d=el.dataset;
  if(d.eye!=null){
    const key=d.eye;
    if(s.hidden.includes(key))s.hidden=s.hidden.filter(v=>v!==key);else s.hidden.push(key);
    if(key.includes('.'))s.hidden=s.hidden.filter(x=>x!==key.split('.')[0]);
    chosen=viewer.opts.selected=null;
  }else if(d.part!=null){
    const id=+d.part;if(expanded.has(id))expanded.delete(id);else expanded.add(id);
    chosen=viewer.opts.selected=null;
  }else if(d.highlight){
    chosen=chosen===d.highlight?null:d.highlight;viewer.opts.selected=chosen;
  }else if(d.isolate){
    s.hidden=S.active(m,s,true).map(x=>x.mesh.id).filter(x=>x!==d.isolate);
    chosen=viewer.opts.selected=null;viewer.fit();
  }else if(el.id==='assemble'){reassemble();return;}
  else if(d.texture!=null){textureDialog(+d.texture);return;}
  else if(d.level){
    resetFilters();$('#levels').value=d.level;library(true);
    if(innerWidth<=990){closeDrawer();document.body.classList.add('lib-open');}
    return;
  }else if(d.bone!=null){
    selectedBone=+d.bone;viewer.opts.rig=true;viewer.opts.bone=selectedBone;syncButtons();panel.scrollTop=0;
  }else if(el.id==='clearBone'){s.adjust[selectedBone]=null;}
  else if(el.id==='clearControls'){s.controls=[];}
  else if(el.id==='pack'){texturePack();return;}
  else if(el.id==='bank'){bankDialog().catch(fail);return;}
  else return;
  inspect();viewer.draw();
};
function dialog(name,body){
  $('#dialogBody').innerHTML=btn('X','Close','id="dismiss"')+`<h2>${esc(name)}</h2>${body}<p id="error" class="warning" role="alert"></p>`;
  $('#dismiss').onclick=closeDialog;
  modal.scrollTop=0;
  if(!modal.open)modal.showModal();
}
modal.onclose=()=>{
  if(viewer.opts.selected?.startsWith('t')){viewer.opts.selected=null;viewer.draw(false);}
  if(!modal.open)$('#dialogBody').replaceChildren();
};
modal.onclick=e=>{if(e.target===modal)closeDialog();};
function save(name,bytes,type='application/octet-stream'){
  const a=document.createElement('a'),url=URL.createObjectURL(bytes instanceof Blob?bytes:new Blob([bytes],{type}));
  a.href=url;a.download=P.clean(name);document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
const baseName=()=>item.file.split('/').pop().replace(/\.mdl$/i,'');
function texturePack(set=m.textures.map(t=>texture(t.id)),name=baseName()){
  const files={};
  for(const t of set){
    const key=P.numbered(t.id,t.name.replace(/\.bmp$/i,''));
    files['png/'+key+'.png']=B.png(t.w,t.h,R.rgba(t));files['indexed/'+key+'.bmp']=P.bmp(t);
  }
  save(name+'-textures.zip',B.zip(files),'application/zip');
}
async function bankDialog(){
  const id=item.id,bank=source.banks.get(id);
  const tex=m.extraTextures||S.materialTable(S.reader(await source.readBank(id))).textures;
  if(item?.id!==id)return;
  const url=t=>{
    const key='bank'+t.id;
    if(!texURLs.has(key))texURLs.set(key,URL.createObjectURL(new Blob([B.png(t.w,t.h,R.rgba(t))],{type:'image/png'})));
    return texURLs.get(key);
  };
  dialog(bank,`<p>${tex.length} sheets in this separate texture bank. Choose an image to save it as a PNG.</p>
    <div class="texture-grid bankgrid">${tex.map(t=>`<button class="texture" data-bank="${t.id}"><img alt="" src="${url(t)}"><b class="cut">${esc(t.name)}</b><small>${t.w} × ${t.h}</small></button>`).join('')}</div>
    <div class="row"><button class="button orange" id="bankPack">${icon('Download')}Download all</button></div>`);
  $('#bankPack').onclick=()=>texturePack(tex,bank.replace(/\.mdl$/i,''));
  for(const el of $$('[data-bank]'))el.onclick=()=>{
    const t=tex[+el.dataset.bank];
    save(t.name.replace(/\.bmp$/i,'')+'.png',B.png(t.w,t.h,R.rgba(t)),'image/png');
  };
}
$('#details').onclick=()=>{
  const seq=m.sequences[s.seq];
  if(!seq){dialog('Bind pose','<p>Each bone is at its base translation and rotation. Choose a sequence for playback.</p>');return;}
  playing(false);
  const distance=seq.movement.map(x=>+x.toFixed(2)).join(', ');
  const linear=m.sequences.some(q=>q.movement.some(x=>x));
  dialog(seq.name,`<p>Sequence #${seq.id} · ${seq.frames} frames · ${seq.fps} FPS · ${((seq.frames-1)/(seq.fps||1)).toFixed(2)} s<br>
    ${seq.blends} ${seq.blends===1?'track':'blend tracks'} · ${seq.flags&1?'Loops in game':'One shot'} · Activity ${seq.activity}</p>
    ${linear?`${toggle('Apply linear movement', 'motion',s.motion)}<p>XYZ travel in game units &nbsp; ${distance}<br>Applies to playback and GLB export for this model. The MDL stores travel separately.</p>`:''}
    <h3>Events &nbsp; ${seq.events.length}</h3>
    ${seq.events.length?'<p>Choose an event to jump to its frame.</p>':'<p>No events in this sequence.</p>'}
    ${seq.events.map(q=>`<button class="event" data-jump="${q.frame}"><span>Frame ${q.frame}</span><span>Event ${q.event} <code>${esc(q.options)}</code></span></button>`).join('')}`);
  if(linear)$('[data-opt="motion"]').onchange=e=>{s.motion=e.target.checked;viewer.draw();};
  for(const el of $$('[data-jump]'))el.onclick=()=>{seek(+el.dataset.jump);modal.close();};
};
function textureDialog(id){
  const t=texture(id);
  viewer.opts.selected='t'+id;viewer.draw(false);
  const flags=[t.flags&1?'Flat shading':'',t.flags&2?'Chrome':'',t.flags&64?'Masked':''].filter(Boolean);
  dialog(t.name,`<p>${t.w} × ${t.h} pixels · 256 colors${flags.length?' · '+flags.join(' · '):''}</p>
    <img id="texLarge" alt="${esc(t.name)}" src="${imageURL(id)}">
    <div class="row"><button class="button" id="png">${icon('Download')}PNG</button><button class="button" id="bmp">BMP</button><span class="spacer"></span><button id="substitute" class="button orange">${icon('Replace')}Replace</button></div>
    <p>Use a ${t.w} × ${t.h} image. Indexed BMP preserves the palette. Other images are converted to 256 colors.${t.flags&64?' Transparent pixels use index 255.':' Transparency is ignored.'}</p>
    ${s.overrides[id]?'<button class="link" id="original">Restore original texture</button>':''}`);
  $('#png').onclick=()=>save(t.name.replace(/\.bmp$/i,'')+'.png',B.png(t.w,t.h,R.rgba(t)),'image/png');
  $('#bmp').onclick=()=>save(t.name,P.bmp(t),'image/bmp');
  $('#substitute').onclick=()=>{$('#replace').dataset.id=id;$('#replace').click();};
  if($('#original'))$('#original').onclick=()=>replace(id,null);
}
function replace(id,t){
  if(t)s.overrides[id]=t;else delete s.overrides[id];
  clearURLs();viewer.render.reset();modal.close();viewer.opts.selected=null;viewer.draw();inspect();
  notice(t?'Texture replaced':'Original texture restored');
}
$('#replace').onchange=async e=>{
  const f=e.target.files[0],id=+e.target.dataset.id,t=texture(id);e.target.value='';
  if(!f)return;
  try{
    if(f.size>16777216)throw Error('Image too large');
    const b=new Uint8Array(await f.arrayBuffer());
    if(b[0]===66&&b[1]===77&&B.view(b).getUint16(28,true)===8){replace(id,P.readBMP(t,b));return;}
    const image=await createImageBitmap(f);
    if(image.width!==t.w||image.height!==t.h){image.close();throw Error('Use an image of exactly '+t.w+' × '+t.h+' pixels');}
    const c=document.createElement('canvas');c.width=t.w;c.height=t.h;
    const ctx=c.getContext('2d');ctx.drawImage(image,0,0);image.close();
    replace(id,P.quantize(t,ctx.getImageData(0,0,t.w,t.h).data));
  }catch(err){fail(err);}
};
const choice=(key,sym,label,detail)=>`<button class="choice" data-choice="${key}">${icon(sym)}<span><b>${label}</b><small>${detail}</small></span></button>`;
const batchName='Gunman-Chronicles-GLBs.zip',mb=bytes=>(bytes/1048576).toFixed(1)+' MiB';
let batchController=null;
function cancelBatch(){
  if(!batchController)return;
  batchController.abort();
  const button=$('#cancelBatch');
  if(button){button.textContent='Stopping…';button.disabled=true;}
}
modal.oncancel=e=>{if(batchController){e.preventDefault();cancelBatch();}};
function closeDialog(){if(batchController)cancelBatch();else modal.close();}
function batchPage(){
  const picker=typeof window.showDirectoryPicker==='function';
  return `<section id="batchPage" hidden>
    <h3 class="batch-title">${icon('Boxes')}Export ${models.length} ${source.hosted?'guide':'local'} model${models.length===1?'':'s'}</h3>
    <p>Each GLB includes the model’s textures, skeleton and all animation tracks. The batch ignores filters, imports and edits. ${source.hosted?'The full collection downloads about 28 MB of source data.':''}</p>
    <div class="batch-settings">${toggle('Include alternate parts and skins','alternates',true)}
    <small>Additional scenes share the same rig. Turn this off for editors that display all scenes at once.</small>
    ${toggle('Apply linear movement','travel',false)}
    <small>Include the travel distance stored with walk and run cycles.</small></div>
    <div class="batch-actions">
      <button class="button orange" id="batchZip">${icon('Download')}Download ZIP</button>
      ${picker?`<button class="button" id="batchFolder">${icon('FolderOpen')}Save to folder</button>`:''}
    </div>
    <p class="batch-hint">${picker?'Folder export creates a new subfolder and keeps previous exports.':'Extract the ZIP to get the individual GLB files.'}</p></section>`;
}
function batchResult(heading,message,blob){
  dialog(heading,`<p>${esc(message)}</p>
    <div class="row">${blob?`<button class="button" id="again">${icon('Download')}Download again</button>`:''}
    <span class="spacer"></span><button class="button orange" id="done">Done</button></div>`);
  if(blob)$('#again').onclick=()=>save(batchName,blob);
  $('#done').onclick=closeDialog;
}
async function startBatch(toFolder){
  if(batchController||!source)return;
  const controller=new AbortController();
  batchController=controller;
  const alternates=$('[data-opt="alternates"]').checked,motion=$('[data-opt="travel"]').checked;
  const count=models.length;
  let folder=null,completed=0;
  try{
    if(toFolder){
      const parent=await window.showDirectoryPicker({id:'gunman-glbs',mode:'readwrite'});
      if(controller.signal.aborted)return;
      folder=await Batch.newFolder(parent);
    }
    dialog('Exporting models',`<div class="batch-progress">
      <div class="row"><strong id="batchCount" aria-live="polite"></strong><span class="spacer"></span><span id="batchPercent"></span></div>
      <progress id="batchBar" max="${count}" value="0" aria-label="Models exported"></progress>
      <div class="row"><span id="batchFile" class="cut"></span><span class="spacer"></span><span id="batchSize"></span></div>
      </div><p>${folder?'Saving individual GLBs in '+esc(folder.name)+'. Stopping keeps completed files.':'Preparing one ZIP on this device. Keep this tab open until the download starts.'}</p>
      <div class="row"><span class="spacer"></span><button class="button" id="cancelBatch">Cancel</button></div>`);
    $('#cancelBatch').onclick=cancelBatch;
    const result=await Batch.run({models,getModel:source.getModel,folder,alternates,motion,signal:controller.signal,progress({done,name,size}){
      completed=done;
      $('#batchCount').textContent=done+' of '+count+' models';
      $('#batchBar').value=done;$('#batchPercent').textContent=Math.floor(100*done/count)+'%';
      $('#batchFile').textContent=name||'Finishing…';$('#batchSize').textContent=mb(size);
    }});
    if(result.cancelled){
      batchResult('Export cancelled',folder?`${result.done} of ${count} files saved in ${folder.name}.`:'The unfinished ZIP was discarded.');
    }else if(result.blob){
      save(batchName,result.blob);
      batchResult('ZIP ready',`Your download contains ${result.done} individual GLBs. Extract ${batchName} (${mb(result.blob.size)}) to use them.`,result.blob);
    }else{
      batchResult('Export complete',`Saved ${result.done} individual GLBs (${mb(result.size)}) in ${folder.name}.`);
    }
  }catch(err){
    if(!folder&&toFolder&&err.name==='AbortError')return;
    const suffix=folder?` ${completed} files completed in ${folder.name}.`:toFolder?' Try Download ZIP instead.':' No partial ZIP was downloaded.';
    batchResult('Export stopped',err.message+suffix);
  }finally{batchController=null;}
}
function referencePage(){
  const list=m.sequences.map(q=>[q.id,title(q.name)+' · #'+q.id]);
  return `<section id="referencePage" hidden>
    <p>Save the visible parts, current skin and rig in one skeletal GLB with embedded textures. The ZIP includes a short Unreal Engine 5 import guide.</p>
    <div class="ref-clip">
      <label for="refSequence">Animation</label>
      ${select('Reference animation',[...list,[-1,'Bind pose · no animation']],s.seq,'id="refSequence"')}
      <div class="meta" id="refTiming"></div>
      <div id="refBlendRow" class="tune" hidden>
        <label for="refBlend">Blend</label>
        <div class="slide"><input id="refBlend" type="range" min="0" max="100" value="0"><output id="refBlendValue"></output></div>
      </div>
      <div id="refTravel" hidden>${toggle('Include linear movement','refMotion',true)}<small class="meta" id="refDistance"></small></div>
    </div>
    <div class="ref-files">
      <div>${icon('FileBox')}<span id="refFilename"></span></div>
      <div>${icon('FileJson')}README.txt</div>
    </div>
    <div class="row ref-foot"><span class="meta">1 unit = 2.54 cm</span><span class="spacer"></span>
    <button class="button orange" id="saveReference">${icon('Download')}Download ZIP</button></div>
  </section>`;
}
function setupReference(){
  const choice=$('#refSequence'),blend=$('#refBlend'),motion=$('[data-opt="refMotion"]');
  const button=$('#saveReference'),visible=S.active(m,s).some(x=>x.mesh.indices.length);
  const refresh=()=>{
    const q=m.sequences[+choice.value];
    $('#refFilename').textContent=Reference.names(item,q).file;
    $('#refTiming').textContent=!q?'Base skeleton and mesh only':q.frames===1?'Single-frame sequence':
      `${q.frames} frames · ${q.fps} FPS · ${((q.frames-1)/(q.fps||1)).toFixed(2)} s`;
    $('#refBlendRow').hidden=!q||q.blends<2;
    blend.value=+choice.value===s.seq?Math.round(s.blend*100):0;blend.oninput();
    const distance=q?Math.hypot(...q.movement)*.0254:0;
    $('#refTravel').hidden=!distance;
    $('#refDistance').textContent=`Adds ${distance.toFixed(2)} m of travel. Turn off for in-place playback.`;
    button.disabled=!visible;
    if(!visible)$('#refTiming').textContent='Show at least one mesh in Parts to export.';
  };
  blend.oninput=()=>{$('#refBlendValue').textContent=blend.value+'%';fill(blend);};
  choice.onchange=refresh;refresh();
  button.onclick=async()=>{
    const seq=+choice.value;
    const state={...s,seq,frame:0,blend:+blend.value/100,motion:motion.checked};
    button.disabled=true;$('#error').textContent='';
    try{
      const result=await Reference.archive(m,state,item);
      if(!modal.open||!button.isConnected)return;
      save(result.name,result.blob);modal.close();notice('Reference ZIP prepared');
    }catch(error){fail(error);}
    finally{button.disabled=false;}
  };
}
$('#export').onclick=()=>{
  if(!m)return;
  playing(false);
  dialog('Export '+item.name,
    `<div id="exportScope">
     <button id="currentExport" aria-pressed="true">${icon('Box')}Current model</button>
     <button id="referenceExport" aria-pressed="false">${icon('FileArchive')}Reference ZIP</button>
     <button id="batchExport" aria-pressed="false">${icon('Boxes')}Batch export</button></div>
     <section id="currentPage"><p>Exports use assembled geometry. Projects remember your exploded view.</p>
     ${choice('glb','FileBox','Animated model · GLB','Visible meshes, skin, bone offsets and embedded textures for 3D editors.')}
     ${choice('project','PackageOpen','Editable project · ZIP','Deconstruct every variant, animation, rig and indexed texture. Import this ZIP to rebuild the model.')}
     ${choice('mdl','Box','Rebuilt Studio model · MDL','Native model with your texture and bone edits. Original files stay untouched.')}
     ${choice('textures','Images','Texture pack · ZIP','All texture sheets as PNGs and indexed BMPs.')}
     <div id="exportOptions"></div><div class="row"><span class="spacer"></span><button id="save" class="button orange">${icon('Download')}Download</button></div></section>${referencePage()}${batchPage()}`);
  function switchScope(scope){
    for(const k of ['current','reference','batch']){
      $('#'+k+'Export').setAttribute('aria-pressed',String(k===scope));
      $('#'+k+'Page').hidden=k!==scope;
    }
    $('#dialogBody h2').textContent=scope==='batch'?'Export library':'Export '+item.name;
    $('#error').textContent='';modal.scrollTop=0;
  }
  $('#currentExport').onclick=()=>switchScope('current');
  $('#referenceExport').onclick=()=>switchScope('reference');
  $('#batchExport').onclick=()=>switchScope('batch');
  setupReference();
  $('#batchZip').onclick=()=>startBatch(false);
  if($('#batchFolder'))$('#batchFolder').onclick=()=>startBatch(true);
  let choiceKey;
  for(const el of $$('[data-choice]'))el.onclick=()=>{
    choiceKey=el.dataset.choice;
    for(const b of $$('[data-choice]'))b.classList.toggle('chosen',el===b);
    $('#exportOptions').innerHTML=choiceKey==='glb'?`<div class="row">
      ${select('Animation export',[['all','All sequences and blends'],...(s.seq>=0?[['current','Current sequence and blend']]:[]),['pose','Current pose only']],'all','id="scope"')}</div>`:
      choiceKey==='mdl'?toggle('Keep only visible variants, meshes and skin','collapse',false)+`<p>${item.side?'The MDL and companion texture file download together in a ZIP. ':''}Bone offsets apply to every sequence. Collapsing variants can affect game scripts.</p>`:'';
    $('#error').textContent='';
  };
  $('[data-choice="glb"]').click();
  $('#save').onclick=()=>{
    try{
      const name=baseName();
      if(choiceKey==='glb')save(name+'.glb',exportGLB(m,s,item.name,$('#scope').value),'model/gltf-binary');
      if(choiceKey==='project')save(name+'-project.zip',B.zip(P.deconstruct(m,s,item.file,item.side)),'application/zip');
      if(choiceKey==='mdl'){
        const {main,side}=P.native(m,s,$('[data-opt="collapse"]').checked);
        if(side)save(name+'-mdl.zip',B.zip({[name+'.mdl']:main,[item.side]:side}),'application/zip');
        else save(name+'.mdl',main);
      }
      if(choiceKey==='textures')texturePack();
      modal.close();notice('Export prepared');
    }catch(e){fail(e);}
  };
};
function importDialog(){
  dialog('Import model',`<p>The guide includes all 299 models. You can also open your own files on this device.</p>
    ${choice('zip','FileArchive','Reconstruct project','Choose an exported project ZIP, including any edits.')}
    ${choice('mdl','FileBox','Open Studio MDL','Select a version 10 MDL. Include the T.mdl file if textures are stored separately.')}
    ${choice('folder','FolderOpen','Open local folder','Switch to models from your own installation. Choose Guide models to return. Save edits before switching.')}
    <p>You can also drop files into the workspace. Imports stay in this tab until you reload.</p>`);
  for(const el of $$('[data-choice]'))el.onclick=()=>{
    if(el.dataset.choice==='folder'){modal.close();chooseFolder();return;}
    const input=$('#file');input.accept='.'+el.dataset.choice;input.multiple=el.dataset.choice==='mdl';input.click();
  };
}
$('#import').onclick=importDialog;
async function importFiles(input){
  if(!input.length)return;
  try{
    const files=[...input];let data;
    if(files.length>2||files.some(f=>f.size>64*1024*1024))throw Error('Choose a single project or a model and its texture file, up to 64 MB each.');
    if(files.length===1&&/\.zip$/i.test(files[0].name)){
      const entries=await B.unzip(new Uint8Array(await files[0].arrayBuffer()));
      if(entries['project.json'])data=P.reconstruct(entries);
      else{
        const mdls=Object.keys(entries).filter(n=>/\.mdl$/i.test(n));
        if(mdls.length!==2)throw Error('No project.json in this ZIP');
        data=openRaw(mdls.map(n=>[n.split('/').pop(),entries[n]]));
      }
    }else data=openRaw(await Promise.all(files.map(async f=>[f.name,new Uint8Array(await f.arrayBuffer())])));
    const {model,state,file,sideName}=data;
    const obj={id:'import-'+(uploads.length+1),key:file.toLowerCase(),type:'Imported',name:title(file.replace(/\.mdl$/i,'')),file,side:sideName,levels:{},model,state};
    obj.thumbnail=thumbnail(model,obj);
    uploads.unshift(obj);resetFilters();modal.close();closeDrawer();await load(obj);notice('Imported '+file);
  }catch(err){fail(err);}
}
function openRaw(names){
  const main=names.filter(([n,b])=>S.reader(b).i(140)>0);
  if(main.length!==1)throw Error('Select one drawable model and its optional texture companion.');
  const [file,bytes]=main[0],aux=names.find(v=>v!==main[0]);
  if(aux&&S.reader(bytes).i(180))throw Error('The main model already contains textures. Select only its MDL.');
  const model=S.read(bytes,aux?.[1]);
  if(!model.parts.length||!model.sequences.length||!model.skins.length||model.parts.some(p=>!p.variants.length))throw Error('Incomplete model');
  for(const seq of model.sequences)for(let k=0;k<seq.blends;k++)S.channels(model,seq,k);
  return {model,file,sideName:aux?.[0]||null,state:S.defaults(model)};
}
$('#file').onchange=e=>{importFiles(Array.from(e.target.files));e.target.value='';};
window.addEventListener('dragover',e=>e.preventDefault());
window.addEventListener('drop',e=>{e.preventDefault();if(!batchController)importFiles(e.dataTransfer.files);});
$('#help').onclick=()=>dialog('Model Studio',`<p>Select any of the ${catalog.length} models to open it here. Use the animation menu below the model to choose a sequence. Single-frame poses have no playback. Import lets you open your own MDL, project ZIP or folder on this device. Save edits before leaving the chapter.</p>
  <h3>Take a model apart</h3><p>Use the exploded view slider, or click a part to reveal its meshes. Use the eye to hide a mesh or the focus icon to isolate it. Reassemble restores visibility. A part’s second line selects its variant.</p>
  <h3>Rebuild and export</h3><p>Choose Export and Editable project. Edit the components described in the ZIP, then import the ZIP. Download a rebuilt MDL or a rigged GLB. Changes stay in memory until you reload.</p>
  <h3>Reference ZIP</h3><p>Choose Export → Reference ZIP for a single model and animation. Select the clip by its sequence number. The package contains a rigged SK_ GLB and an Unreal Engine 5 import guide.</p>
  <h3>Batch export</h3><p>Choose Export → Batch export to save all models in the active library as individual GLBs. Download one ZIP or choose a folder where supported. Scene zero is the default assembly.</p>
  <h3>Controls</h3><div class="keys">
  ${[['Drag / Shift + drag','Orbit / pan'],['Wheel / pinch','Zoom'],['Space','Play or pause'],['← / →','Step one frame'],['B / G','Skeleton / grid'],['F / M','Frame / expand'],['L / T','Loop / camera tracking'],['/','Find a model'],['Esc','Close or clear selection']].map(([a,b])=>`<b>${a}</b><span>${b}</span>`).join('')}</div>
  <h3>Level analysis</h3><p>All ${maps.length} maps are indexed by direct filename and inferred class matches. A spawner counts as one record. Some models are loaded dynamically and have no match.</p>
  <button class="link" data-references>Download reference table</button>`);
window.onkeydown=e=>{
  if(modal.open||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Escape'){
    closeDrawer();if(document.body.classList.contains('expanded'))$('#expand').click();
    if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur();
    if(m)pick('mesh',null);return;
  }
  if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  if(e.key==='/'){
    e.preventDefault();closeDrawer();if(innerWidth<=990)document.body.classList.add('lib-open');
    else if(document.body.classList.contains('expanded'))$('#expand').click();
    $('#query').focus();$('#query').select();return;
  }
  const key=e.key.toLowerCase();
  const id=({' ':'play',arrowleft:'prev',arrowright:'next',g:'grid',b:'skeleton',f:'fit',m:'expand',l:'loop',t:'follow','?':'help'})[key];
  if(id&&(m||id==='help')&&!(e.key===' '&&e.target.closest('button'))){e.preventDefault();$('#'+id).click();}
};
syncButtons();library();
const target=models.find(x=>x.id===location.hash.slice(1))||models.find(x=>x.id==='tubequeen')||models[0];
load(target).then(revealSelection);
window.onhashchange=()=>{const target=models.find(x=>x.id===location.hash.slice(1));if(target)load(target);};
})();
