'use strict';
const $=id=>document.getElementById(id);
const all=q=>Array.from(document.querySelectorAll(q));
const icon=(name,cls='')=>'<svg aria-hidden="true" class="icon '+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+ICONS[name]+'</svg>';
const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>n.toLocaleString('en-US'),round=n=>+n.toFixed(2),vec=v=>v.map(round).join('  ');
const hex=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255);
const {shift,sub,dot,rad,clamp}=Engine;
const badge=k=>'<span class="badge" style="--color:'+BSP.kinds[k][2]+'">'+icon(BSP.kinds[k][1])+'</span>';
const category=k=>BSP.kinds[k][0];
const lightingDefaults={lightMode:2,ev:0,fill:.57,strength:.63,direction:218,elevation:54,shadows:true,followLight:true,animate:!matchMedia('(prefers-reduced-motion: reduce)').matches};
const defaultOpts={mode:0,style:0,props:true,actors:true,brushes:true,tools:false,volumes:false,...lightingDefaults};
const opt={...defaultOpts,low:-10000,high:10000,entity:-1,face:-1,solo:false};
const options={volumes:'Trigger volumes',brushes:'Brush models',props:'Props',actors:'Actors & items',tools:'Tool surfaces'};
const visible=new Set(['start','encounter','trigger','pickup','exit']);
const state={level:null,cam:null,view:'iso',tab:'layers',selected:null,trace:true,autoFit:true,low:0,high:1,markers:[],history:[],loading:false};
const viewport=$('viewport'),grid=$('grid'),canvas=$('model'),overlay=$('overlay');
let renderer,renderToken,loadToken=0,toastTimer;
for(const el of all('[data-icon]'))el.outerHTML=icon(el.dataset.icon);
function toast(message){
  clearTimeout(toastTimer);$('floatingMessage').textContent=message;$('floatingMessage').hidden=false;
  toastTimer=setTimeout(()=>$('floatingMessage').hidden=true,2300);
}
function gridDraw(cam){
  const ctx=grid.getContext('2d'),w=cam.w,h=cam.h;
  ctx.setTransform(grid.width/w,0,0,grid.height/h,0,0);ctx.clearRect(0,0,w,h);
  const scale=cam.scale,step=2**Math.round(Math.log2(59/scale)),px=step*scale;
  $('scale').querySelector('span').textContent=step+' units';
  $('scale').querySelector('b').style.width=px+'px';
  $('scale').style.visibility=cam.perspective?'hidden':'visible';
  const s=Math.sin(cam.yaw*rad),c=Math.cos(cam.yaw*rad),v=Math.max(.24,Math.sin(cam.pitch*rad));
  const [x,y]=cam.center;
  ctx.save();ctx.translate(w/2,h/2+28);
  const n=Math.ceil((w+h/v)/px/2)+1;
  for(const major of [false,true]){
    ctx.lineWidth=major?1:.8;ctx.strokeStyle=major?'rgba(138,155,171,.175)':'rgba(138,155,171,.115)';
    ctx.beginPath();
    for(let j=-n;j<=n;j++){
      if((j%4===0)!==major)continue;
      const a=px*(j-(x/step)%4),b=px*(j-(y/step)%4),d=n*px*1.8;
      ctx.moveTo(c*a-s*d,(s*a+c*d)*v);ctx.lineTo(c*a+s*d,(s*a-c*d)*v);
      ctx.moveTo(s*b-c*d,(-c*b-s*d)*v);ctx.lineTo(s*b+c*d,(-c*b+s*d)*v);
    }
    ctx.stroke();
  }
  ctx.restore();
}
function resize(){
  if(!state.cam||state.loading)return;
  if(person.active){person.resize();return;}
  const cam=state.cam,w=viewport.clientWidth,h=viewport.clientHeight;
  if(w<10||h<10)return;
  const ratio=Math.min(window.devicePixelRatio||1,2);
  cam.w=w;cam.h=h;
  for(const el of [canvas,grid,overlay]){
    el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);
  }
  if(state.autoFit)fit();else draw();
}
function fit(){
  const cam=state.cam;
  const current=walk.enabled&&window.WALKTHROUGHS?.[state.level.record.id]?.includes(walk.route);
  const frame=current?{extents:state.level.extents.concat(walk.route.points)}:state.level;
  cam.fit(frame,cam.w>780?73:cam.w>550?50:27,cam.h>680?95:82);
  cam.pan(0,2);state.autoFit=true;draw();
}
function draw(){
  if(person.active)return;
  if(!state.level||state.loading||renderToken)return;
  renderToken=requestAnimationFrame(()=>{
    renderToken=null;
    if(state.loading||person.active)return;
    const cam=state.cam;
    renderLightFrame();
    gridDraw(cam);paintOverlay(cam);
    $('zoom').querySelector('span').textContent=Math.round(cam.zoom*100)+'%';
    $('needle').setAttribute('transform','rotate('+cam.yaw+' 42 42)');
    $('north').setAttribute('transform','rotate('+(-cam.yaw)+' 42 6)');
  });
}
function setView(type,reset=false){
  const cam=state.cam;
  const defaults={mayan6:315,west4a:135,west2:138,rebar2e:33,rust1:35};
  const yaw=defaults[state.level.record.id]??35;
  if(type==='top')cam.orient(0,90,false);
  else if(type==='iso')cam.orient(yaw,35.2644,false);
  else cam.orient(cam.pitch>=89?yaw:cam.yaw,cam.pitch>=89?38:cam.pitch,true);
  state.view=type;
  for(const btn of all('[data-view]'))btn.classList.toggle('active',btn.dataset.view===type);
  if(reset||state.autoFit)fit();else draw();
}
function rotate(a){
  const cam=state.cam;
  cam.orient(cam.yaw+a,cam.pitch);
  if(state.autoFit)fit();else draw();
}
function zoom(f,x,y){state.autoFit=false;state.cam.zoomAt(f,x,y);draw();}
function centerOn(p,minSpan=850){
  if(!p)return;
  const cam=state.cam;state.autoFit=false;
  cam.center=p.slice(0,3);
  cam.zoom=clamp(Math.min(cam.w,cam.h)/minSpan/cam.base,1,65);
  draw();
}
function surfaceBands(){
  const areas=new Map();
  for(const f of state.level.faces){
    if(f.normal[2]<.9999||f.hidden||f.owner.volume)continue;
    const points=f.points,h=Math.round(points[0][2]);
    const twice=points.reduce((sum,p,i)=>{
      const q=points[(i+1)%points.length];return sum+p[0]*q[1]-p[1]*q[0];
    },0);
    areas.set(h,(areas.get(h)||0)+Math.abs(twice)/2);
  }
  const bands=[];
  for(const [height,area] of [...areas].sort((a,b)=>b[1]-a[1])){
    if(bands.length>=12||area<4096)break;
    if(bands.every(b=>Math.abs(b.height-height)>=80))bands.push({height,area});
  }
  const max=bands[0]?.area||1;
  $('bands').innerHTML='<div class="section-title"><h3>Surface heights</h3><button class="text-btn" data-action="clearCut">Full height</button></div>'+
    '<p>Choose a flat surface to see 16 units below it and 112 above. Bars show relative area. Roofs and platforms are included.</p><div class="band-list">'+
    bands.sort((a,b)=>b.height-a.height).map(b=>'<button data-band="'+b.height+'" style="--area:'+Math.max(1,b.area*100/max)+'%" title="'+num(Math.round(b.area))+' square units">Z '+b.height+'</button>').join('')+'</div>';
}
function showBands(on){
  $('bands').hidden=!on;
  document.querySelector('.cut-title').setAttribute('aria-expanded',String(on));
}
function setSlice(lo,hi){
  $('low').value=lo;$('high').value=hi;updateCuts();
}
function updateCuts(reset=false){
  const {low,high}=state;
  for(const key of ['low','high']){
    $(key).min=low;$(key).max=high;
    if(reset)$(key).value=state[key];
    opt[key]=+$(key).value;
  }
  const clipped=opt.low>low||opt.high<high;
  $('rangeLabel').textContent=clipped?opt.low+' … '+opt.high:'Full height';
  $('trackFill').style.left=(opt.low-low)*100/(high-low)+'%';
  $('trackFill').style.right=(high-opt.high)*100/(high-low)+'%';
  $('low').style.zIndex=opt.high===high&&opt.low>low?'1':'0';
  $('cut').querySelector('[data-action=clearCut]').disabled=!clipped;
  for(const b of all('[data-band]'))b.classList.toggle('active',opt.low===Math.max(low,+b.dataset.band-16)&&opt.high===Math.min(high,+b.dataset.band+112));
  draw();
}
for(const side of ['low','high'])$(side).oninput=()=>{
  if(side==='low')$('low').value=Math.min(+$('low').value,opt.high-1);
  else $('high').value=Math.max(+$('high').value,opt.low+1);
  updateCuts();
};
function headerPhoto(){
  const scene=state.level,rec=scene.record;
  const cam=new Engine.Camera(720,380);
  const start=scene.groups.start[0];
  const custom={
    mayan6:[-940,200,-195,41,24],
    west4a:[-3075,-1180,236,4,8]
  }[rec.id];
  if(custom||start){
    const [x,y,z,heading,tilt]=custom||[...start.pos.slice(0,2),start.pos[2]+25,Number(start.p.angles?.split(/\s+/)[1]||start.p.angle||0),2];
    cam.fov=58;cam.orient(heading-90,-tilt,true);
    cam.base=cam.focal/350;cam.center=shift([x,y,z],cam.back,-350);
  }else{
    cam.orient(38,35,false);cam.fit(scene,0,0);cam.zoom=2.3;
  }
  canvas.width=cam.w;canvas.height=cam.h;
  renderer.render(cam,{...defaultOpts,shadows:false,animate:false,low:-16000,high:16000,entity:-1,face:-1});
  const img=canvas.toDataURL();
  $('photo').style.backgroundImage='url('+img+'),linear-gradient(#6e8494,#acc5d4)';
}
async function openLevel(id,chosen=null,replace=false,visit=null){
  if(person.active)person.leave();
  stopPlayback();
  cancelLightFrame();showLighting(false);
  const token=++loadToken;
  state.loading=true;$('busy').hidden=false;$('busy').textContent='Reading '+id.toUpperCase()+'…';
  try{
    const {scene,data,models}=await loadLevel(id);
    if(token!==loadToken)return;
    renderer.load(scene,data,models);
    state.level=scene;state.materials=data;state.selected=null;state.history=[];state.cue=null;state.removed=[];
    $('restore').hidden=true;
    state.markers=[];$('pins').replaceChildren();$('hover').hidden=true;
    $('inspector').hidden=true;document.body.classList.remove('inspecting');
    state.autoFit=true;
    Object.assign(opt,{entity:-1,face:-1,solo:false,selectedVolume:false});
    const rec=scene.record;
    state.low=Math.floor(Math.min(scene.models[0].bounds[2],...scene.entities.map(e=>e.box?e.box[2]:e.pos?.[2]??Infinity)));
    state.high=Math.ceil(Math.max(scene.models[0].bounds[5],...scene.entities.map(e=>e.box?e.box[5]:e.pos?.[2]??-Infinity)));
    headerPhoto();
    $('chapter').textContent=(rec.group<6?'Chapter 0'+(rec.group+1)+'  /  ':'')+(rec.group===0?'Headquarters':LIBRARY.groups[rec.group]);
    $('levelName').textContent=rec.name;$('code').textContent=rec.id;
    $('levelName').classList.toggle('long',rec.name.length>15);
    $('faceCount').textContent=num(rec.faces)+' faces';$('entityCount').textContent=num(rec.entities)+' entities';
    document.title=rec.name+' · Gunman Chronicles Level Atlas';
    $('find').value='';
    $('filter').innerHTML='<option value="">All categories</option>'+Object.keys(BSP.kinds).map(k=>'<option value="'+k+'">'+category(k)+' ('+rec.counts[k]+')</option>').join('')+'<option value="alltriggers">All trigger records ('+scene.entities.filter(e=>e.isTrigger).length+')</option>';
    state.loading=false;
    state.cam=new Engine.Camera(viewport.clientWidth,viewport.clientHeight);
    resize();showBands(false);surfaceBands();updateCuts(true);setView(state.view,true);
    renderLayers();renderGuide();mountWalk(visit);showTab(state.tab);loadLightingControls();
    $('busy').hidden=true;
    const hash=atlasHash();
    if(!replace&&location.hash.split('/')[0]!=='#'+rec.id)setAtlasLink(hash,true);
    else setAtlasLink(hash);
    if(chosen!==null&&scene.entities[chosen])selectEntity(+chosen,true);
    if(visit?.person)person.enter(visit);
  }catch(e){
    if(person.active)person.leave();
    if(token!==loadToken)return;
    state.loading=false;$('busy').hidden=false;$('busy').textContent='Cannot open this level. '+e.message;console.error(e);
  }
}
function jumpBy(dir){
  const list=LIBRARY.catalog;
  const n=list.findIndex(m=>m.id===state.level.record.id);
  openLevel(list[(n+dir+list.length)%list.length].id);
}
function route(){
  if(person.active)person.leave();
  const [key,target,n,entity]=location.hash.slice(1).split('/');
  const id=LIBRARY.catalog.some(m=>m.id===key)?key:LIBRARY.catalog.find(m=>m.id==='mayan6')?.id||LIBRARY.start;
  const combat=target==='combat'||target==='combat-return';
  const visit=combat||['walk','return','person','revisit'].includes(target)?{key:id+(['return','revisit','combat-return'].includes(target)?'-return':''),step:(parseInt(n,10)||1)-1,person:combat||['person','revisit'].includes(target),combat}:false;
  const chosen=visit?entity:target;
  if(state.level?.record.id===id&&!state.loading){
    clearSelection();mountWalk(visit);showTab(state.tab);
    setAtlasLink(atlasHash());
    if(chosen&&state.level.entities[+chosen])selectEntity(+chosen,true);
    else clearSelection();
    if(visit?.person)person.enter(visit);
  }else openLevel(id,chosen||null,true,visit);
}
function setSidebar(on){
  if(on&&window.innerWidth<=1050&&state.selected)clearSelection();
  document.body.classList.toggle('closed',!on);
  $('sideToggle').innerHTML=icon('panel-left-'+(on?'close':'open'));
  resize();
}
function toggleSidebar(){setSidebar(document.body.classList.contains('closed'));}
function mobileClose(){if(window.innerWidth<=775)setSidebar(false);}
function showTab(name){
  if(name!=='walk')stopPlayback();
  state.tab=name;
  for(const b of all('[data-tab]'))b.classList.toggle('active',b.dataset.tab===name);
  $('layerPane').hidden=name!=='layers';$('entityPane').hidden=name!=='entities';$('guidePane').hidden=name!=='guide';
  $('walkPane').hidden=name!=='walk';$('toWalk').hidden=!walk.enabled||name==='walk';
  if(name==='walk')revealWalkStep();
  if(name==='entities')renderResults();
}
function renderLayers(){
  const {groups}=state.level;
  $('markers').innerHTML=Object.keys(BSP.kinds).map(k=>'<div class="layer '+(visible.has(k)?'':'off')+'"><button class="label" data-list="'+k+'" title="Browse '+category(k).toLowerCase()+'">'+badge(k)+category(k)+'<b>'+num(groups[k].length)+'</b></button><button class="eye" data-layer="'+k+'" aria-label="Show '+category(k).toLowerCase()+'" title="Toggle '+category(k).toLowerCase()+'" aria-pressed="'+visible.has(k)+'">'+icon(visible.has(k)?'eye':'eye-off')+'</button></div>').join('');
  $('toggleMarkers').textContent=visible.size?'Hide all':'Show all';
  document.querySelector('[data-layer=trigger]').insertAdjacentHTML('beforebegin','<button class="eye volume-eye" aria-label="Draw trigger volumes" aria-pressed="'+opt.volumes+'" title="Draw trigger volumes" data-action="volumes">'+icon('box-select')+'</button>');
  $('options').innerHTML=Object.entries(options).map(([key,label])=>'<label class="switch-row">'+label+'<input type="checkbox" data-opt="'+key+'" '+(opt[key]?'checked':'')+'></label>').join('')+
  '<label class="switch-row">Surfaces<select id="surfaceStyle">'+['Cutaway','Floors only','Both sides'].map((s,i)=>'<option value="'+i+'" '+(i===opt.style?'selected':'')+'>'+s+'</option>').join('')+'</select></label>';
  for(const b of all('[data-mode]'))b.classList.toggle('active',+b.dataset.mode===opt.mode);
  syncLighting();
}
function toggleLayer(k){
  if(visible.has(k))visible.delete(k);else visible.add(k);
  renderLayers();draw();
}
function search(kind=''){
  setSidebar(true);$('filter').value=kind;$('find').value='';showTab('entities');
  $('entityPane').scrollTop=0;if(!kind)$('find').focus();
}
function sublabel(e){return e.p.targetname||e.p.target||e.p.monstertype||e.p.model?.replace('models/','')||e.c;}
function item(e,title,sub,right,extra=''){
  return '<button class="item '+(state.selected?.entity===e.id?'active':'')+'" data-entity="'+e.id+'">'+badge(e.type)+'<span><strong>'+esc(title||e.title)+'</strong><small>'+esc(sub||sublabel(e))+'</small></span>'+(right!==undefined?'<code class="'+extra+'">'+esc(right)+'</code>':icon('chevron-right'))+'</button>';
}
function renderResults(){
  const q=BSP.lower($('find').value),kind=$('filter').value;
  const list=state.level.entities.filter(e=>(!kind||e.type===kind||kind==='alltriggers'&&e.isTrigger)&&(!q||(q.startsWith('#')?e.id===+q.slice(1):BSP.lower(e.title+' '+e.pairs.flat().join(' ')).includes(q))));
  $('results').innerHTML='<div class="section-title"><h3>'+num(list.length)+' '+(list.length===1?'record':'records')+'</h3></div>'+
    (list.map(e=>item(e,null,e.c+(e.p.targetname?' · '+e.p.targetname:e.p.target?' → '+e.p.target:''),'#'+e.id)).join('')||'<p class="empty">No matching entities in this level.</p>');
}
$('find').oninput=$('filter').onchange=()=>{renderResults();$('entityPane').scrollTop=0;};
let catalogGroup=-1;
function browse(){
  catalogGroup=-1;$('levelSearch').value='';$('levelTotal').textContent=LIBRARY.catalog.length+' maps';
  $('browser').showModal();renderCatalog();$('levelSearch').focus();
  $('levelList').querySelector('.chosen')?.scrollIntoView({block:'center'});
}
function renderCatalog(){
  const q=BSP.lower($('levelSearch').value),groups=LIBRARY.groups,levels=LIBRARY.catalog;
  const inGroup=n=>levels.filter(r=>n===-1||r.group===n);
  $('groupList').innerHTML=['All levels',...groups].map((name,i)=>'<button data-group="'+(i-1)+'" class="chapter-link '+(catalogGroup===i-1?'chosen':'')+'">'+esc(name)+'<code>'+inGroup(i-1).length+'</code></button>').join('');
  $('levelList').innerHTML=groups.map((name,n)=>{
    if(catalogGroup!==-1&&n!==catalogGroup)return '';
    const filtered=inGroup(n).filter(r=>BSP.lower(name+' '+r.id+'.bsp '+r.name).includes(q));
    if(!filtered.length)return '';
    return '<h3>'+esc(name)+'</h3>'+filtered.map(r=>{
      const active=r.id===state.level?.record.id;
      return '<button class="map-link '+(active?'chosen':'')+'" data-level="'+r.id+'"><span class="title">'+esc(r.name)+'</span>'+(active?icon('check'):'')+'<code>'+r.id+'</code></button>';
    }).join('');
  }).join('')||'<p class="empty">No levels match that search.</p>';
  $('levelList').scrollTop=0;
}
$('levelSearch').oninput=renderCatalog;
$('levelSearch').onkeydown=e=>{if(e.key==='Enter')$('levelList').querySelector('button')?.click();};

// Reflect the current inspection in the field guide without reloading its chapter.
function setAtlasLink(hash,push=false){
  if(push)history.pushState(null,'',hash);
  else history.replaceState(null,'',hash);
  window.frameElement?.dispatchEvent(new CustomEvent('atlas-selection',{detail:hash.slice(1)}));
}
