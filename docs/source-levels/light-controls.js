'use strict';
const lightModeLabels=['Unlit','Map only','Dynamic'];
let lightTimer=0,lightTick=0,travelLight=null,lastLightFrame=0;
function showLighting(open){
  $('lightingPanel').hidden=!open;
  document.body.classList.toggle('lighting-open',open);
  $('lightingToggle').setAttribute('aria-expanded',String(open));
  if(open){
    if(innerWidth<=775&&!state.selected)mobileClose();
    syncLighting();$('lightingPanel').scrollTop=0;
  }
}
function switchControl(group,detail=false){
  const label='Switch '+group.name;
  return '<label class="switch-row">'+(detail?'<span>'+esc(group.name)+'</span>':'')+
    '<input type="checkbox" data-light-group="'+group.id+'" aria-label="'+esc(label)+'" '+(group.on?'checked':'')+'></label>';
}
function lightInspector(ids){
  const groups=(ids||[]).map(id=>state.level.lighting.groups.get(id)).filter(Boolean);
  if(!groups.length)return '';
  return '<div class="light-inspect"><small>Map light '+(groups.length===1?'switch':'switches')+'</small>'+
    groups.map(group=>switchControl(group,true)).join('')+'</div>';
}
function loadLightingControls(){
  travelLight=null;
  const {count,groups,animated}=state.level.lighting;
  $('lightCount').textContent=num(count)+' '+(count===1?'source':'sources');
  $('lightGroups').hidden=!groups.size;
  $('lightGroups').open=false;
  $('lightGroups').querySelector('code').textContent=groups.size;
  $('fixedLightNote').hidden=!!(groups.size||animated.length);
  $('animateRow').hidden=!animated.length;
  $('lightSwitches').innerHTML=[...groups.values()].map(g=>{
    const first=state.level.entities[g.lamps[0]];
    const rgb=first.p._light?.trim().split(/\s+/).slice(0,3).map(Number);
    const swatch=rgb?.length===3&&rgb.every(Number.isFinite)?'rgb('+rgb.join(',')+')':'#fff';
    return '<div class="light-switch"><button data-entity="'+first.id+'" title="Inspect '+esc(g.name)+' · Style '+g.id+'">'+
      '<i class="swatch" style="--bulb:'+swatch+'"></i><span>'+esc(g.name)+'</span><code>×'+g.lamps.length+'</code>'+
      icon('arrow-up-right')+'</button>'+switchControl(g)+'</div>';
  }).join('');
  syncLighting();
}
function readSlider(input){
  const k=input.dataset.light,n=+input.value;
  if(k==='direction')$('lightDial').style.transform='rotate('+n+'deg)';
  input.nextElementSibling.textContent=k==='ev'?(n>0?'+':'')+n.toFixed(2)+' EV':
    k==='direction'||k==='elevation'?n+'°':Math.round(n*100)+'%';
  input.style.setProperty('--at',(n-input.min)/(input.max-input.min)*100+'%');
}
function syncLighting(){
  if(!state.level)return;
  const wire=opt.mode===2,mode=opt.lightMode;
  $('lightStatus').textContent=wire?'Wireframe':lightModeLabels[mode];
  for(const b of all('[data-light-mode]')){
    const active=mode===+b.dataset.lightMode;
    b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
  }
  $('lightingNote').textContent=wire?'Wireframe uses fixed colors. Choose a lighting mode to return to textures.':[
    'View the surface colors without shading.',
    'See the original lighting layers without the atlas lights.',
    'Map lighting with an adjustable directional light. Direction runs clockwise from north.'
  ][mode];
  $('lightControls').hidden=wire||mode===0;
  $('dynamicControls').hidden=mode!==2;
  for(const input of all('[data-light]')){
    const k=input.dataset.light;
    if(input.type==='range'){input.value=opt[k];readSlider(input);}
    else input.checked=opt[k];
    if(k==='shadows'){
      input.disabled=!renderer.hasShadowMap;
      if(input.disabled)input.checked=false;
    }
  }
  for(const el of all('[data-light-group]'))el.checked=!!state.level.lighting.groups.get(+el.dataset.lightGroup)?.on;
}
function resetLighting(){
  Object.assign(opt,lightingDefaults);
  for(const g of state.level.lighting.groups.values())g.on=g.initial;
  syncLighting();draw();
}
$('resetLight').onclick=resetLighting;
$('lightingPanel').addEventListener('click',ev=>{
  const btn=ev.target.closest('[data-light-mode]');
  if(btn){
    opt.lightMode=+btn.dataset.lightMode;
    if(opt.mode===2){opt.mode=0;renderLayers();}
    syncLighting();draw();
  }
  if(ev.target.closest('[data-entity]'))showLighting(false);
});
$('lightingPanel').addEventListener('input',ev=>{
  const el=ev.target,k=el.dataset.light;
  if(!k)return;
  if(el.type==='range'){opt[k]=+el.value;readSlider(el);}
  else opt[k]=el.checked;
  draw();
});
document.addEventListener('change',ev=>{
  const id=ev.target.dataset.lightGroup;
  if(!id||!state.level)return;
  const group=state.level.lighting.groups.get(+id);
  if(!group)return;
  group.on=ev.target.checked;
  if(!opt.lightMode)opt.lightMode=1;
  if(opt.mode===2){opt.mode=0;renderLayers();}
  syncLighting();draw();
});
document.addEventListener('pointerdown',ev=>{
  if(innerWidth>=1180&&ev.target.closest('#stage'))return;
  if(!$('lightingPanel').hidden&&!ev.target.closest('#lightingPanel,[data-action="lighting"]'))showLighting(false);
});
new ResizeObserver(()=>{
  if(!$('lightingPanel').hidden)document.body.style.setProperty('--panelHeight',$('lightingPanel').offsetHeight+'px');
}).observe($('lightingPanel'));
function updateLamp(){
  opt.lamp=null;
  if(opt.lightMode!==2||!opt.followLight||opt.mode===2)return;
  let p,normal;
  if(state.selected){
    p=selectedPosition();
    normal=state.level.faces[state.selected.face]?.normal;
  }else if(walk.enabled){
    p=travelLight||walk.route.points[walk.route.stops[walk.step].i];
  }
  if(!p||p[2]<opt.low||p[2]>opt.high)return;
  const dir=normal||[0,0,1],height=normal?90:76;
  opt.lamp=[p[0]+dir[0]*height,p[1]+dir[1]*height,p[2]+dir[2]*height,390];
}
function lightOnRoute(p){
  if(!p&&!travelLight)return;
  travelLight=p;
  if(opt.followLight&&opt.lightMode===2&&opt.mode!==2&&(!p||performance.now()-lastLightFrame>=50))requestLightFrame();
}
function cancelLightFrame(){
  clearTimeout(lightTimer);cancelAnimationFrame(lightTick);lightTimer=lightTick=0;
}
function requestLightFrame(){
  if(lightTick||renderToken||state.loading||!state.cam||document.hidden)return;
  lightTick=requestAnimationFrame(()=>{
    lightTick=0;
    if(renderToken||state.loading||document.hidden||renderer.gl.isContextLost())return;
    renderLightFrame();
  });
}
function renderLightFrame(){
  if(person.active)return;
  // Only the WebGL scene needs updating for a style tick. Leave the pin
  // layout, grid, timeline and UI alone when the camera hasn't moved.
  cancelLightFrame();updateLamp();lastLightFrame=performance.now();
  renderer.render(state.cam,opt);
  if(opt.animate&&opt.lightMode&&opt.mode!==2&&state.level.lighting.animated.length&&!document.hidden){
    lightTimer=setTimeout(requestLightFrame,100);
  }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelLightFrame();else draw();});
