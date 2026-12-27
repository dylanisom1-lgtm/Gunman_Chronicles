'use strict';
function runAction(action){
  if(action==='lighting'){
    if(state.level&&!state.loading)showLighting($('lightingPanel').hidden);
    return;
  }
  if(!['walkPlay','fullscreen'].includes(action))stopPlayback();
  if(action==='closeDialog'){document.querySelector('dialog[open]')?.close();return;}
  if(action==='controls'){$('help').showModal();return;}
  if(action==='fullscreen'){
    const change=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
    change.catch(()=>toast('Full screen is unavailable in this browser.'));return;
  }
  if(state.loading||!state.level)return;
  if(action==='combat'){person.enter({combat:true});return;}
  if(action==='person'){person.enter();return;}
  if(action.startsWith('walk')){walkAction(action);return;}
  switch(action){
    case 'sidebar':toggleSidebar();break;
    case 'hideMaterial':case 'hideFace':case 'hideBrush':case 'undo':case 'restore':editVisibility(action);break;
    case 'search':search();break;
    case 'levels':browse();break;
    case 'prev':jumpBy(-1);break;
    case 'next':jumpBy(1);break;
    case 'fit':fit();break;
    case 'rotateLeft':rotate(-45);break;
    case 'rotateRight':rotate(45);break;
    case 'north':rotate(-state.cam.yaw);break;
    case 'zoomIn':zoom(1.32);break;
    case 'zoomOut':zoom(1/1.32);break;
    case 'snapshot':saveImage().catch(e=>toast('Could not save image. '+e.message));break;
    case 'clearCut':showBands(false);updateCuts(true);break;
    case 'bands':showBands($('bands').hidden);break;
    case 'volumes':opt.volumes=!opt.volumes;renderLayers();draw();break;
    case 'resetStyles':Object.assign(opt,defaultOpts);resetLighting();renderLayers();draw();break;
    case 'toggleMarkers':
      if(visible.size)visible.clear();else for(const k in BSP.kinds)visible.add(k);
      renderLayers();draw();break;
    case 'back':changeSelection(state.history.pop(),true,true);break;
    case 'focus':focusSelection();break;
    case 'frameLinks':frameLinks();break;
    case 'slice':sliceSelection();break;
    case 'solo':{
      opt.solo=!opt.solo;
      const btn=document.querySelector('[data-action=solo]');
      btn.classList.toggle('active',opt.solo);btn.innerHTML=icon('box')+(opt.solo?'Show all':'Isolate');
      if(opt.solo)focusSelection();
      draw();break;
    }
    case 'clear':clearSelection();break;
  }
}
document.addEventListener('click',ev=>{
  if(!ev.target.closest('#bands,.cut-title'))showBands(false);
  const target=ev.target.closest('button');
  if(!target)return;
  const a=target.dataset;
  if(a.action)runAction(a.action);
  if(a.group!==undefined){catalogGroup=Number(a.group);renderCatalog();}
  if(a.level){
    const next=walk.enabled&&walk.route.next===a.level&&target.closest('#inspector')?{key:walk.route.nextKey}:null;
    $('browser').close();mobileClose();openLevel(a.level,null,false,next);return;
  }
  if(state.loading||!state.level)return;
  if(a.tab)showTab(a.tab);
  if(a.step!==undefined)goToStop(+a.step);
  if(a.view)setView(a.view);
  if(a.mode!==undefined){opt.mode=+a.mode;renderLayers();draw();}
  if(a.list)search(a.list);
  if(a.layer)toggleLayer(a.layer);
  if(a.cue!==undefined)chooseCue(target);
  if(a.band!==undefined){const z=+a.band;setSlice(z-16,z+112);showBands(false);}
  if(a.roster){search('encounter');$('find').value=a.roster;renderResults();}
  if(a.entity!==undefined){
    selectEntity(+a.entity,true);
    if(target.closest('#guidePane')&&state.level.entities[+a.entity].p.target==='trapdoors_mm'&&state.level.record.id==='west4a')sliceSelection();
  }
  if(a.pin!==undefined){
    const m=state.markers[+a.pin];if(!m)return;
    if(m.ids.length>1)changeSelection({ids:m.ids});else selectEntity(m.ids[0]);
  }
});
document.addEventListener('change',ev=>{
  const {id,dataset,checked,value}=ev.target;
  if(dataset.opt){
    opt[dataset.opt]=checked;
    if(dataset.opt==='volumes')document.querySelector('.volume-eye').setAttribute('aria-pressed',String(checked));
    if(!checked&&opt.solo)runAction('solo');
  }
  if(id==='surfaceStyle')opt.style=+value;
  if(id==='trace')state.trace=checked;
  draw();
});
document.addEventListener('fullscreenchange',()=>{
  const b=document.querySelector('[data-action=fullscreen]');
  b.innerHTML=icon(document.fullscreenElement?'minimize':'maximize');b.title=document.fullscreenElement?'Exit full screen':'Full screen';
});
for(const dialog of all('dialog'))dialog.addEventListener('click',ev=>{
  if(ev.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close();
});
const pointers=new Map();
let drag=null,gesture=null,lastPick=null;
const xy=ev=>{const rect=viewport.getBoundingClientRect();return [ev.clientX-rect.left,ev.clientY-rect.top];};
function getGesture(){
  const [[x1,y1],[x2,y2]]=pointers.values();
  return {d:Math.hypot(x1-x2,y1-y2),x:(x1+x2)/2,y:(y1+y2)/2};
}
function pickAt(x,y,dbl=false){
  const result=renderer.pick(state.cam,opt,x,y);
  if(result?.entity!==undefined&&state.level.entities[result.entity])selectEntity(result.entity,dbl);
  else if(result?.face!==undefined&&state.level.faces[result.face]){
    const f=state.level.faces[result.face],point=state.cam.intersect(x,y,f.points[0],f.normal)||f.points[0].slice(0,3);
    changeSelection({face:result.face,point},dbl);
  }else clearSelection();
  draw();
}
viewport.addEventListener('pointerdown',ev=>{
  if(person.active)return;
  if(state.loading||!state.level||ev.target.closest('button'))return;
  if(window.innerWidth<=775&&(!document.body.classList.contains('closed')||state.selected&&window.innerHeight<window.innerWidth)){
    if(state.selected)clearSelection();else mobileClose();
    return;
  }
  const [x,y]=xy(ev);
  viewport.setPointerCapture(ev.pointerId);pointers.set(ev.pointerId,[x,y]);
  $('hover').hidden=true;
  if(pointers.size===2){gesture=getGesture();drag=null;return;}
  drag={x,y,ox:x,oy:y,orbit:ev.button===2||ev.shiftKey,move:false,btn:ev.button};
});
viewport.addEventListener('pointermove',ev=>{
  if(person.active)return;
  if(!pointers.has(ev.pointerId)||!state.cam)return;
  const [x,y]=xy(ev);pointers.set(ev.pointerId,[x,y]);
  const cam=state.cam;
  if(gesture&&pointers.size>=2){
    const next=getGesture();cam.pan(next.x-gesture.x,next.y-gesture.y);zoom(next.d/Math.max(1,gesture.d),next.x,next.y);gesture=next;return;
  }
  if(!drag)return;
  if(!drag.move&&Math.hypot(x-drag.ox,y-drag.oy)<3)return;
  drag.move=true;viewport.classList.add('dragging');state.autoFit=false;
  const dx=x-drag.x,dy=y-drag.y;
  if(drag.orbit){
    cam.orient(cam.yaw-dx*.32,clamp(cam.pitch+dy*.25,-85,90));
    if(state.view==='top'&&cam.pitch<89.99){
      state.view='iso';for(const b of all('[data-view]'))b.classList.toggle('active',b.dataset.view==='iso');
    }
  }else cam.pan(dx,dy);
  drag.x=x;drag.y=y;draw();
});
function endDrag(ev){
  if(person.active)return;
  pointers.delete(ev.pointerId);gesture=null;
  viewport.classList.remove('dragging');
  if(drag&&!drag.move&&!drag.orbit&&!drag.btn&&ev.type==='pointerup'){
    const now=performance.now();
    if(lastPick&&lastPick.sel===state.selected&&state.selected&&now-lastPick.at<420&&Math.hypot(ev.clientX-lastPick.x,ev.clientY-lastPick.y)<6){
      focusSelection();lastPick=null;
    }else{
      pickAt(...xy(ev));
      lastPick={at:now,x:ev.clientX,y:ev.clientY,sel:state.selected};
    }
  }
  drag=null;
}
viewport.addEventListener('pointerup',endDrag);
viewport.addEventListener('pointercancel',endDrag);
viewport.addEventListener('contextmenu',ev=>ev.preventDefault());
viewport.addEventListener('wheel',ev=>{
  ev.preventDefault();if(!state.cam||person.active)return;
  $('hover').hidden=true;
  zoom(Math.exp(-clamp(ev.deltaY*(ev.deltaMode===1?16:1),-240,240)*.0019),...xy(ev));
},{passive:false});
window.addEventListener('keydown',ev=>{
  if(person.active||ev.defaultPrevented)return;
  if(document.querySelector('dialog[open]')||ev.altKey||ev.ctrlKey||ev.metaKey||!state.cam)return;
  if(!$('lightingPanel').hidden&&(ev.key==='Escape'||ev.key.toLowerCase()==='d')){
    ev.preventDefault();showLighting(false);$('lightingToggle').focus({preventScroll:true});return;
  }
  if(['INPUT','SELECT'].includes(ev.target.tagName)){
    if(ev.key==='Escape'){ev.target.blur();if(ev.target.id==='find'){ev.target.value='';renderResults();}}
    return;
  }
  const key=ev.key.toLowerCase();
  if(key==='p'){ev.preventDefault();if(!ev.repeat)runAction('person');return;}
  if(key==='d'){ev.preventDefault();if(!ev.repeat)runAction('lighting');return;}
  if(key==='w'||walk.enabled&&['[',']'].includes(key)){
    ev.preventDefault();if(!ev.repeat||key!=='w')runAction(key==='w'?'walk':key==='['?'walkPrev':'walkNext');return;
  }
  if(key==='k'){ev.preventDefault();if(!ev.repeat)runAction('combat');return;}
  if(key==='escape'&&!$('bands').hidden){showBands(false);return;}
  const action={'/':'search','?':'controls',b:'sidebar',f:'fit',l:'levels',q:'rotateLeft',e:'rotateRight','+':'zoomIn','=':'zoomIn','-':'zoomOut',escape:'clear'}[key];
  if(action){ev.preventDefault();runAction(action);return;}
  if(['1','2','3'].includes(key))setView(['iso','top','perspective'][Number(key)-1]);
  const direction={arrowup:[0,42],arrowdown:[0,-42],arrowleft:[42,0],arrowright:[-42,0]}[key];
  if(direction){ev.preventDefault();state.autoFit=false;state.cam.pan(...direction);draw();}
});
try{
  renderer=new Engine.Renderer(canvas);
  if(!window.LIBRARY)throw Error('The map catalog could not load. Refresh the page to try again.');
  mobileClose();
  new ResizeObserver(resize).observe(viewport);
  window.addEventListener('hashchange',route);
  canvas.addEventListener('webglcontextlost',ev=>{ev.preventDefault();if(person.active)person.leave();cancelLightFrame();$('busy').hidden=false;$('busy').textContent='Restoring graphics…';});
  canvas.addEventListener('webglcontextrestored',()=>{renderer=new Engine.Renderer(canvas);routeAfterRestore();});
  route();
}catch(e){$('busy').textContent=e.message;console.error(e);}
function routeAfterRestore(){openLevel(state.level?.record.id||LIBRARY.start,null,true,walk.enabled?{key:walk.route.key,step:walk.step}:false);}
