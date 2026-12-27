'use strict';
const walk={enabled:false,route:null,step:0,oldTab:'layers',labels:[],pins:[]};
// Playback advances between stops using distance along the polyline. The
// moving dot is independent of WebGL, so pausing leaves the camera intact.
let playback=null;
function playButton(playing){
  const b=$('walkPlay');
  b.title=playing?'Pause route':'Play route';b.setAttribute('aria-label',b.title);
  b.innerHTML='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">'+
    (playing?'<path d="M5 4h5v16H5zm9 0h5v16h-5z"/>':'<path d="M5 3.5v17a1 1 0 0 0 1.56.82l13.2-8.5a1 1 0 0 0 0-1.64L6.56 2.68A1 1 0 0 0 5 3.5Z"/>')+'</svg>';
}
function stopPlayback(pause=false){
  if(!playback)return;
  cancelAnimationFrame(playback.frame);playback.frame=0;
  playButton(false);$('traveler').hidden=true;
  lightOnRoute(null);
  if(!pause)playback=null;
}
function startLeg(){
  const r=walk.route,a=r.stops[walk.step],b=r.stops[walk.step+1];
  if(!b){stopPlayback();return;}
  const pieces=[];let length=0;
  for(let i=a.i+1;i<=b.i;i++){
    const start=r.points[i-1],end=r.points[i],tag=r.edges[i];
    const move=!['gap','cut','teleport'].includes(tag);
    const span=move?Math.hypot(...sub(end,start)):230;
    if(span>0)pieces.push({start,end,move,span,at:length});
    length+=span;
  }
  playback={pieces,length,elapsed:0,last:performance.now(),travel:clamp(length*1.65,460,4100),
    hold:walk.step===0?700:['event','camera','encounter','use','target'].includes(a.kind)?2450:1450};
}
function playFrame(now){
  const t=playback;
  t.elapsed+=Math.max(0,Math.min(125,now-t.last));t.last=now;
  const f=(t.elapsed-t.hold)/t.travel,dot=$('traveler');
  dot.hidden=true;
  if(f>=1){
    lightOnRoute(null);
    walk.step++;renderWalk();draw();setAtlasLink(atlasHash());startLeg();
  }else if(f>0&&t.length){
    const offset=f*t.length,piece=t.pieces.find(p=>offset<p.at+p.span);
    if(piece?.move){
      const k=(offset-piece.at)/piece.span;
      const p=piece.start.map((v,j)=>v+k*(piece.end[j]-v));
      lightOnRoute(p);
      const [x,y,z]=state.cam.project(p);
      if(z>0&&p[2]>=opt.low&&p[2]<=opt.high){
        dot.hidden=false;dot.style.transform='translate('+(x-7.5)+'px,'+(y-7.5)+'px)';
      }
    }else lightOnRoute(null);
  }
  if(playback)playback.frame=requestAnimationFrame(playFrame);
}
function togglePlayback(){
  if(playback?.frame){stopPlayback(true);return;}
  if(!playback){
    if(walk.step===walk.route.stops.length-1){
      walk.step=0;renderWalk();setAtlasLink(atlasHash());
    }
    showTab('walk');mobileClose();walkOverview();startLeg();
  }
  if(!playback)return;
  playback.last=performance.now();playButton(true);
  playback.frame=requestAnimationFrame(playFrame);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPlayback(true);});
playButton(false);
const walkKinds={
  start:['Entry','flag','#5bdeb2'],end:['Exit','door-open','#5acfff'],
  event:['Scripted event','zap','#bf9bff'],track:['Track cue','route','#bf9bff'],
  camera:['Camera','camera','#f69dc6'],encounter:['Encounter','skull','#ff7974'],
  save:['Autosave','flag','#8fdace'],use:['Interaction','hand','#97b5ff'],
  pickup:['Supply','package','#ffcb73'],teleport:['Transfer','arrow-right-left','#74ceff'],
  target:['Tank shell target','target','#f8c978'],
  ladder:['Ladder','arrow-up','#d2dbe6'],lift:['Lift','move','#d2dbe6']
};
const mapName=id=>LIBRARY.catalog.find(m=>m.id===id)?.name||id;
const walkTitles={
  city1a:{mover:'Tram departure',intalk1:'First tram announcement',intalk2:'Second tram announcement',salute:'Guard salute',expo2:'Exhibition cue',start1:'Opening sequence',room2train:'Second room'},
  city1b:{mover:'Tram departure',intalk1:'First tram announcement',intalk2:'Second tram announcement',mouseship1_mm:'Ship flyby',sky1:'Sky sequence I',sky2:'Sky sequence II',multim:'Arrival sequence'},
  city2a:{eventor:'Arrival sequence',walkdude:'Follow the guard',event1:'Briefing',nopass2:'Access checkpoint',kill_gunman0:'Exit corridor'},
  city2b:{changerer:'Training entrance',flyby:'Flyby',push:'Push trigger',eventer2:'Training sequence'},
  city3a:{nowayback:'One-way passage',shotgunmulti:'Shotgun training',mechagunmulti:'Mecha gun training',flashlightmulti:'Flashlight training',flashlight2multi:'Second flashlight cue',killsparks:'Disable sparks',tanksecure:'Tank controls',endlevelmulti:'Elevator departure'},
  city3b:{doortalk:'Door conversation',platemanager:'Step onto the platform',armortalk:'Armor briefing',changedoorx:'Armor room door',closeupmulti:'Departure sequence'},
  mayan0a:{teleport_start:'Arrival transfer',amb1:'Arrival ambience',mission_senteces_mm:'Mission briefing',gunman4_sent2:'Gunman dialogue',gunman6_sent1:'Gunman dialogue',gunman5_talk_mm:'Gunman conversation',changer:'Redirect the exit trigger',dummy:'Return to the exit zone'},
  mayan0b:{attack0:'Opening attack',crusher:'Crusher',wave3:'Third wave',tipship2:'Ship movement',fallover:'Collapse',fire1a:'Fire sequence'},
  mayan1:{lookout2:'Lookout warning',crasherg:'Crash sequence',landerscr:'Lander sequence',littleguys2:'Small creatures',missle2:'Missile launch'},
  mayan3a:{trapper6multi:'Trapper sequence',tailmulti:'Tail sequence',talk4:'Conversation',uhohscorpion:'Scorpion warning',multi_footmaster:'Footsteps',monster_mm:'Monster sequence'},
  mayan4:{wakerenesaur:'Wake the Renesaur',movinonup:'Ascent',sbitehandfront:'Bite sequence',lavapool:'Lava pool'},
  mayan6:{bandit_maker1:'Bandit spawner'},
  mayan8:{gen_loudspeaker:'General on loudspeaker',multispeech:'Conversation',highguys:'Upper ledge',runoutthere:'Run-out cue',cinimamulti:'Cinematic transition'},
  rust1:{dino:'Dinosaur cue',scared_scien_mm:'Frightened scientist',landingvoice:'Landing message',generalmulti:'The General'},
  rust2a:{makecritter:'Critter spawner'},rust2b:{hurtguy:'Wounded guard',bigbay:'Bay entrance',beak_fight:'Beak fight',safedrones:'Drone sequence'},
  rust3a:{torturedbeak:'Captive Beak',start_tele1:'Teleporter startup',teleport_to_4a:'Use the teleporter switch'},
  rust4a:{elevatorrelay:'Call the elevator',multimama:'Creature sequence'},rust4b:{elevatormulti:'Elevator arrival',bubblabmulti:'Laboratory sequence',cam2multi:'Camera sequence II',cam3multi:'Camera sequence III'},
  rust5a:{bigmoan:'Sound cue',fall_on_grate_mm:'Drop onto the grate'},
  rust6c:{fishy:'Exit door sequence',makebeaks:'Beak spawners'},rust6d:{tubequeen:'Tube Queen',change_fade:'Fade during descent',change_to_7a:'Shaft transition'},
  rust7a:{stop_player:'Arrival sequence',activategunrtrap:'Activate the trap',beakies:'Beak encounter',activate_sci_mm:'Scientist sequence'},
  rust7e:{multiarmagedon:'Destruction sequence',makemaggots:'Maggot spawners'},
  rust7b:{speechmulti:'Dialogue',katabust:'Kata sequence',close_7c_hatch:'Hatch closure'},rust7c:{coolbattle:'Battle sequence',ventalation:'Ventilation'},
  rust9a:{opendoor:'Open the door'},west2:{comp_sent_chopper:'Chopper warning',tnt_mm:'TNT sequence'},
  west3a:{comp_energy_sent:'Energy message',bombrun_mm:'Bombing run'},
  west4a:{talk_1:'Camp dialogue',rocksbrk1:'Rock collapse'},west4b:{turret_start_snd:'Turret startup'},
  west5b:{sentry_comp_sent:'Sentry warning',tank_mm:'Tank sequence',rap_ss1:'Raptor sequence'},
  west6a:{comp_bridge_sent:'Bridge message'},west6b:{spawn_demo1:'Demolition spawn',bridge_mm:'Bridge sequence',house1_mm:'House sequence'},
  west6c:{choppermaker:'Chopper spawn'},west6e:{gen_office_door:'Office door',generals_office_exit:'Leave the office',general2_ss1:'The General',rebar_aicore_sent:'AI core message',general_mm:'Office sequence'},
  rebar0b:{elev2:'Elevator controls',levato:'Shaft trigger',levatooo:'Final descent'},rebar2e:{shielddoor:'Shield door control'},
  rebar2h:{openme:'Door control',gonow1:'Return sequence',rebar2k:'Return to the elevator'},
  rebar2i:{dropdown:'Drop into the facility',securityman:'Security guard',explos:'Explosion',scriptedgen:'General sequence',openme:'Door control',changer:'Exit relay'},
  rebar2f:{freezeroff:'Freezer shutdown'},rebar3d:{end1:'Final elevator sequence'},
  end1:{coremulti:'Core sequence',genmulti:'The General',changeboss:'Boss phase change',makebeaks:'Timed Beak waves',warnaboutkata:'Tank & Kata warning',end1:'Arena entrance'},
  end2:{teleport:'Arena transfer',cam_multi:'Opening camera sequence',startfight:'Fight begins'}
};
const shotTitles={
  cinematic1:['Crate','Mayan departure','Cockpit I','Cockpit II','Cockpit III','Kata','Spaceflight','Moon flyover','Landing'],
  cinematic2:['Landing','Debris field','Crate','Drop'],
  cinematic3:['Opening shot','Second shot'],cinematic4:['Opening shot','Second shot','Third shot','Crash'],
  rust4c:['Train departure','Train crash','Tower fall'],end2:['The General','Core dialogue','Departure','Arena sequence','Closing salute','Final shot']
};
function actorNames(ids){
  const counts=new Map();
  for(const id of ids){
    const e=state.level.entities[id],name=e.c==='monstermaker'?BSP.pretty(e.p.monstertype)+' spawner':e.title;
    counts.set(name,(counts.get(name)||0)+1);
  }
  return [...counts].map(([name,n])=>name+(n>1?' ×'+n:'')).join(' · ');
}
function walkLabel(a,n,routeOverride=null){
  const r=routeOverride?.points?routeOverride:walk.route,id=state.level.record.id,e=state.level.entities[a.ids[0]];
  const number=kind=>r.stops.slice(0,n+1).filter(s=>s.kind===kind).length;
  if(a.kind==='start')return r.kind==='arena'?'Deathmatch spawn':r.kind==='tram'?'Board the tram':r.from?'From '+mapName(r.from):'Player start';
  if(a.kind==='end')return r.next?'To '+mapName(r.next):r.kind==='arena'?'Return to spawn':'Final shot';
  if(a.kind==='save')return 'Checkpoint '+number('save');
  if(a.kind==='encounter'||a.kind==='pickup')return actorNames(a.ids);
  if(a.kind==='camera')return shotTitles[id]?.[number('camera')-1]||BSP.pretty(e.p.targetname);
  if(a.kind==='ladder'||a.kind==='lift'){
    const up=r.points[a.i+1]?.[2]>r.points[a.i][2];
    return a.kind==='ladder'?'Climb '+(up?'up':'down'):'Take the lift '+(up?'up':'down');
  }
  if(a.kind==='teleport')return e.p.targetname==='startfight'?'Fight begins':'Teleport';
  if(e.c==='vehicle_tank')return 'Reach the tank';
  if(e.c==='func_rot_button'&&e.p.target==='block_mm')return 'Operate the chain switch';
  if(e.c==='func_rot_button'&&e.p.target==='gen_mm')return 'Generator switch';
  if(e.c==='func_rot_button'&&e.p.target==='xenodoor')return 'Underwater door switch';
  if(e.c==='func_wall_toggle'&&e.p.targetname==='xenodoor')return 'Swim through the opening';
  if(e.c==='func_rot_button'&&e.p.target==='multihatch')return 'Open the hatch';
  const t=e.c==='path_track'?e.p.message:e.p.target||e.p.killtarget;
  if(brief(e))return brief(e)[0];
  if(walkTitles[id]?.[t])return walkTitles[id][t];
  if(id==='city2b'&&/^(teach|good)\d+$/.test(t))return 'Lesson '+t.match(/\d+/)[0]+(t.startsWith('good')?' complete':'');
  if(/^mf_talk|^ge_talk/i.test(t))return 'Conversation';
  if(/^elev/.test(t))return 'Elevator sequence';
  if(/^colddoor/.test(t))return 'Cold room door '+t.slice(-1);
  if(/^forcefield/.test(t))return 'Force field'+(t.slice(10)?' '+t.slice(10):'');
  if(a.kind==='track')return 'Track cue '+number('track');
  if(/^func_(rot_)?button$/.test(e.c))return 'Switch · '+eventName(e);
  if(!t||t==='dummy'||t==='null')return e.title;
  const pretty=BSP.pretty(t.replace(/^multi_/i,'').replace(/_?(?:mm|multi|ss|scr|sent)$/i,'').replace(/(\D)(\d+)/g,'$1 $2'));
  return pretty||eventName(e);
}
function walkNote(a,n){
  const r=walk.route,id=state.level.record.id,e=state.level.entities[a.ids[0]];
  if(a.kind==='start'){
    if(r.kind==='arena')return 'Try a circuit through four supply points. This arena has no campaign route.';
    if(r.kind==='scene'||r.kind==='finale')return 'Follow the camera cues in sequence. Dotted lines connect separate shots.';
    if(r.kind==='tram')return 'Follow the tram’s track nodes. Stops mark player triggers and track cues.';
    return 'Follow the orange arrows. Select any numbered stop to explore its events.';
  }
  if(a.kind==='end'){
    if(!r.next)return r.kind==='arena'?'The sample circuit ends at the starting spawn.':'The campaign ends with this camera cue.';
    return r.remote?'This action fires a remote level change. Inspect the exit record for its destination.':describe(e);
  }
  if(a.kind==='save')return a.near?'This autosave is near the estimated route.':'The route crosses an autosave volume.';
  if(a.kind==='camera')return 'Camera '+e.p.targetname+(e.p.target?' looks toward '+e.p.target:'')+'.'+(e.p.wait?' Its wait setting is '+e.p.wait+' s.':'');
  if(a.kind==='track')return 'Passing '+e.p.targetname+' sends the signal '+e.p.message+'.';
  if(a.kind==='ladder'||a.kind==='lift')return 'Change elevation from Z '+r.points[a.i][2]+' toward Z '+r.points[a.i+1][2]+'.';
  if(a.kind==='teleport')return 'The map transfers the player between separate areas.';
  if(a.kind==='pickup')return 'Collect this supply and follow the arrows to the next stop.';
  if(a.kind==='encounter'){
    if(!a.near)return describe(e);
    return 'Nearby placement'+(a.ids.length>1?'s':'')+'. Activation and movement depend on play.';
  }
  if(brief(e))return brief(e)[1];
  if(id==='mayan0a'&&e.id===530)return 'This redirects the earlier zone named multipl. Double back to it to change levels.';
  if(id==='mayan0a'&&e.id===527)return 'After the redirect, this zone targets the transition to Mayan 0B.';
  if(id==='mayan6'&&e.id===398)return 'This switch starts the chain sounds and operates three brushes named blockchain. Continue down the ladder toward the exit.';
  if(id==='rebar3d'&&e.id===220)return 'The switch operates the submerged barrier named xenodoor. Swim back toward the opening.';
  if(id==='west6b'&&e.id===254)return 'The generator controller queues changes to the crusher and power console after one second.';
  if(a.kind==='target')return 'A possible firing position. A shell impact at the target can activate '+e.p.target+'. Inspect the target to see its actual position.';
  if(/^func_(rot_)?button$/.test(e.c))return (a.near?'Nearby switch':'Use the switch')+(e.p.target?' linked to '+e.p.target:'')+'.';
  if(e.c==='vehicle_tank')return id==='end1'?'The next section estimates the tank route through the crate triggers.':'The vehicle is placed here. The orange line estimates the route through this area.';
  if(a.kind==='use')return describe(e);
  const targets=a.ids.map(id=>state.level.entities[id].p.target||state.level.entities[id].p.killtarget).filter(Boolean);
  const who=a.near?'Nearby zone':e.c==='trigger_multiple'?'Repeatable zone':e.c==='trigger_tank'?'Tank trigger':'Trigger';
  return targets.length?who+(targets.length>1?'s address ':' addresses ')+targets.join(', ')+'.'+(+e.p.delay?' Delay of '+e.p.delay+' s.':''):describe(e);
}
function atlasHash(entity){
  const part=walk.enabled?'/'+(walk.route.key.endsWith('-return')?'return':'walk')+'/'+(walk.step+1):'';
  return '#'+state.level.record.id+part+(entity!=null?'/'+entity:'');
}
function mountWalk(visit=null){
  stopPlayback();
  const id=state.level.record.id,routes=window.WALKTHROUGHS?.[id];
  const enabled=!!(routes?.length&&(visit===null?walk.enabled:visit));
  if(enabled&&!walk.enabled)walk.oldTab=state.tab;
  walk.enabled=enabled;walk.route=enabled?routes.find(r=>r.key===visit?.key)||routes[0]:null;
  document.body.classList.toggle('walking',enabled);
  $('walkToggle').setAttribute('aria-pressed',String(enabled));
  $('walkBar').hidden=$('walkLayers').hidden=!enabled;
  $('walkPins').replaceChildren();$('hover').hidden=true;
  $('cut').hidden=enabled;showBands(false);
  document.querySelector('[data-action=walkSlice]').setAttribute('aria-expanded','false');
  if(!enabled){
    if(state.tab==='walk')state.tab=walk.oldTab;
    draw();return;
  }
  const r=walk.route;
  state.tab='walk';
  walk.step=clamp(visit?.step||0,0,r.stops.length-1);
  walk.labels=r.stops.map(walkLabel);
  const types={tram:'Tram track',walk:'Estimated route',arena:'Sample supply run',scene:'Camera sequence',finale:'Finale sequence'};
  const edges=Object.values(r.edges);
  $('walkMeta').innerHTML='<div><i></i>'+types[r.kind]+'<b>'+r.stops.length+' stops</b></div>'+
    (edges.includes('gap')?'<div class="dash"><i></i>Uncertain passage</div>':'')+
    (edges.includes('teleport')?'<div class="transfer"><i></i>Teleport</div>':'')+
    (edges.includes('cut')?'<div class="shot"><i></i>Scene cut</div>':'');
  $('walkVisit').hidden=routes.length<2;
  $('walkVisit').innerHTML=routes.map((v,i)=>'<option value="'+esc(v.key)+'">'+(i?'Return':'First visit')+' · '+esc(v.from)+' → '+esc(v.next)+'</option>').join('');
  $('walkVisit').value=r.key;
  renderWalk();fit();
}
function walkDetails(a,n){
  const ids=[...new Set([...a.ids,...(a.links||[])])];
  const link=id=>{
    const e=state.level.entities[id];
    return '<button data-entity="'+id+'" title="Inspect '+esc(e.c)+' #'+id+'">'+(id===a.ids[0]?'Inspect ':esc(e.title)+' ')+'#'+id+'</button>';
  };
  const prev=walk.route.stops[n-1]?.i||0;
  const gap=Object.entries(walk.route.edges).some(([i,k])=>k==='gap'&&i>prev&&i<=a.i);
  const linked=a.links?.length?'<p class="walk-cast">'+icon('skull')+esc(actorNames(a.links))+'</p>':'';
  return '<div class="walk-details"><p>'+esc(walkNote(a,n))+'</p>'+
    linked+
    (gap?'<p class="uncertain">The approach includes a dashed, uncertain passage.</p>':'')+
    '<div class="walk-refs">'+link(ids[0])+(ids.length>1?'<details><summary>'+ (a.links?'Linked records':'More records')+' ('+(ids.length-1)+')</summary>'+ids.slice(1).map(link).join('')+'</details>':'')+'</div>'+
    (a.kind==='start'&&state.level.record.id!==LIBRARY.start?'<button class="walk-start" data-level="'+esc(LIBRARY.start)+'">Start campaign from Tram Part 1 '+icon('arrow-right')+'</button>':'')+
    (a.kind==='end'&&walk.route.next?'<button class="walk-continue" data-action="walkNext">Continue to '+esc(walk.route.next)+icon('arrow-right')+'</button>':'')+'</div>';
}
function renderWalk(){
  const r=walk.route,i=walk.step,last=i===r.stops.length-1;
  const num=n=>String(n).padStart(2,'0');
  $('walkSteps').innerHTML=r.stops.map((a,n)=>{
    const active=n===i,[type,glyph,color]=walkKinds[a.kind];
    return '<div class="walk-step'+(active?' current':'')+'" style="--tone:'+color+'">'+
      '<button class="step-heading" data-step="'+n+'" aria-current="'+(active?'step':'false')+'" title="'+esc(walk.labels[n])+'">'+
      '<b>'+num(n+1)+'</b><span><strong>'+esc(walk.labels[n])+'</strong><small>'+icon(glyph)+(r.kind==='finale'&&a.kind==='end'?'Closing scene':type)+
      (a.links?.length?' · '+a.links.length+' linked':a.near?' · Nearby':'')+'</small></span>'+icon('chevron-right')+'</button>'+
      (active?walkDetails(a,n):'')+'</div>';
  }).join('');
  $('walkCurrent').innerHTML='<span><code>'+num(i+1)+' / '+num(r.stops.length)+'</code><strong>'+esc(walk.labels[i])+'</strong></span><i style="--progress:'+((i+1)/r.stops.length*100)+'%"></i>';
  const prev=document.querySelector('[data-action=walkPrev]'),next=$('walkBar').querySelector('[data-action=walkNext]');
  prev.disabled=i===0;
  next.disabled=last&&!r.next;next.innerHTML=icon(last&&r.next?'arrow-right':'chevron-right');
  next.title=last&&r.next?'Continue to '+r.next+' (])':'Next stop (])';next.setAttribute('aria-label',last&&r.next?'Continue to '+r.next:'Next stop');
  revealWalkStep();
}
function revealWalkStep(){
  const list=$('walkSteps'),row=list.querySelector('.current');
  if(!row||!list.clientHeight)return;
  const y=row.getBoundingClientRect().top-list.getBoundingClientRect().top;
  if(!walk.step)list.scrollTop=0;
  else if(y<0||y+row.offsetHeight>list.clientHeight)list.scrollTop+=y-Math.min(60,Math.max(4,(list.clientHeight-row.offsetHeight)/2));
}
function walkOverview(){
  clearSelection();updateCuts(true);fit();
}
function goToStop(n){
  if(!walk.enabled||state.loading)return;
  stopPlayback();
  const r=walk.route;
  if(n>=r.stops.length&&r.next){mobileClose();openLevel(r.next,null,false,{key:r.nextKey,step:0});return;}
  if(!r.stops[n])return;
  clearSelection();$('hover').hidden=true;
  walk.step=n;
  showTab('walk');mobileClose();renderWalk();
  const stop=r.stops[n],p=r.points[stop.i];
  if(p[2]<opt.low||p[2]>opt.high)updateCuts(true);
  centerOn(p,r.kind==='tram'||stop.kind==='camera'?1450:1100);
  setAtlasLink(atlasHash());
}
function walkAction(action){
  if(action==='walk'||action==='walkList'&&!walk.enabled){
    if(!window.WALKTHROUGHS?.[state.level.record.id]){toast('Route data is unavailable. Refresh the page to try again.');return;}
    clearSelection();
    const on=!walk.enabled;
    mountWalk(on?{}:false);showTab(state.tab);
    if(on&&innerWidth>775)setSidebar(true);
    if(on&&innerWidth<=775&&action==='walk')mobileClose();
    walkOverview();setAtlasLink(atlasHash());return;
  }
  if(!walk.enabled)return;
  switch(action){
    case 'walkPlay':togglePlayback();break;
    case 'walkList':setSidebar(true);showTab('walk');break;
    case 'walkNext':goToStop(walk.step+1);break;
    case 'walkPrev':goToStop(walk.step-1);break;
    case 'walkFocus':goToStop(walk.step);break;
    case 'walkFit':mobileClose();walkOverview();break;
    case 'walkSlice':{
      $('cut').hidden=!$('cut').hidden;showBands(false);
      document.querySelector('[data-action=walkSlice]').setAttribute('aria-expanded',String(!$('cut').hidden));draw();break;
    }
  }
}
$('walkVisit').onchange=ev=>{
  clearSelection();mountWalk({key:ev.target.value});showTab('walk');walkOverview();setAtlasLink(atlasHash());
};
// Draw in the same projected coordinates as the geometry. The canvas includes
// the numbers for PNG export. Transparent buttons provide keyboard access.
function paintWalk(ctx,cam){
  const r=walk.route,root=$('walkPins'),w=cam.w,h=cam.h;
  if(opt.solo||!r){root.replaceChildren();return;}
  const here=r.stops[walk.step].i,next=r.stops[walk.step+1]?.i??here;
  const lines=[],arrows=[],projected=r.points.map(p=>cam.project(p));
  let toArrow=52;
  for(let i=1;i<r.points.length;i++){
    const a=r.points[i-1],b=r.points[i];
    if(a[2]<opt.low&&b[2]<opt.low||a[2]>opt.high&&b[2]>opt.high)continue;
    const cut=(p,q,sample)=>{
      if(p[2]>=opt.low&&p[2]<=opt.high)return sample;
      const t=(clamp(p[2],opt.low,opt.high)-p[2])/(q[2]-p[2]);
      return cam.project(p.map((x,j)=>x+t*(q[j]-x)));
    };
    const [x,y,z]=cut(a,b,projected[i-1]),[u,v,d]=cut(b,a,projected[i]);
    if(z<=0||d<=0||x<0&&u<0||y<0&&v<0||x>w&&u>w||y>h&&v>h)continue;
    const tag=r.edges[i],active=i>here&&i<=next;
    const style=tag==='cut'?['#f5a4d3',[2,8]]:tag==='teleport'?['#6ccfff',[9,7]]:
      tag==='gap'?['#ffd083',[5,7]]:[active?'#fff0b0':i<=here?'#e6995f':'#ff963f',[]];
    const [color,dash]=style;
    lines.push({x,y,u,v,color,dash,active});
    const len=Math.hypot(u-x,v-y);
    if(!dash.length&&len>0&&len<30000){
      while(toArrow<len){
        const f=toArrow/len;
        arrows.push([x+(u-x)*f,y+(v-y)*f,Math.atan2(v-y,u-x)]);
        toArrow+=84;
      }
      toArrow-=len;
    }
  }
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  if(state.selected)ctx.globalAlpha=.52;
  for(const outline of [true,false]){
    for(const {x,y,u,v,color,dash,active} of lines){
      ctx.setLineDash(dash);ctx.lineWidth=(active?4.5:3)+(outline?3.6:0);
      ctx.strokeStyle=outline?'#10131be0':color;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  for(const [x,y,turn] of arrows){
    ctx.save();ctx.translate(x,y);ctx.rotate(turn);
    ctx.beginPath();ctx.moveTo(-4,-5);ctx.lineTo(3,0);ctx.lineTo(-4,5);
    ctx.strokeStyle='#321c10';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle='#fff2c8';ctx.lineWidth=2.4;ctx.stroke();ctx.restore();
  }
  const placed=[],compact=w<600||h<485;
  const order=r.stops.map((s,i)=>i).sort((a,b)=>Math.abs(a-walk.step)-Math.abs(b-walk.step));
  const margin=$('cut').hidden?91:148;
  for(const n of order){
    const a=r.stops[n],p=r.points[a.i],[x,y,q]=projected[a.i],current=n===walk.step;
    if(p[2]<opt.low||p[2]>opt.high||q<=0||x<0||x>w||y<0||y>h)continue;
    const radius=(compact?10:12)+(current?3:0),color=walkKinds[a.kind][2];
    let best=Infinity,px,py;
    function test(u,v,cost){
      if(u<radius+4||u>w-radius-4||v<radius+4||v>h-radius-4)return;
      if(v<78&&(Math.abs(u-w/2)<200||u<70||u>w-100)||u>w-100&&v<108||
        v>h-margin&&Math.abs(u-w/2)<245||u>w-72&&v>h-320)cost+=140;
      for(const m of placed){
        const overlap=radius+m.radius+4-Math.hypot(m.px-u,m.py-v);
        if(overlap>0)cost+=overlap*overlap*4;
      }
      if(cost<best){best=cost;px=u;py=v;}
    }
    test(x,y,0);
    for(let dist=24;dist<90&&best>dist;dist+=10){
      for(let j=0;j<18;j++){
        const angle=(j%2?1:-1)*Math.ceil(j/2)*Math.PI/9;
        test(x+Math.sin(angle)*dist,y-Math.cos(angle)*dist,dist+j*.1);
      }
    }
    if(!Number.isFinite(best))continue;
    placed.push({n,x,y,px,py,current,radius,color});
  }
  for(const {x,y,px,py,color} of placed){
    if(x===px&&y===py)continue;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,py);ctx.lineWidth=3.2;ctx.strokeStyle='#0c1015';ctx.stroke();
    ctx.strokeStyle=color;ctx.lineWidth=1.45;ctx.stroke();
    ctx.beginPath();ctx.arc(x,y,2.8,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  }
  const buttons=new Map([...root.children].map(el=>[+el.dataset.step,el]));
  walk.pins=placed;
  for(const {n,px,py,current,radius,color} of placed.slice().reverse()){
    ctx.beginPath();ctx.arc(px,py,radius,0,Math.PI*2);
    ctx.lineWidth=current?7:5.5;ctx.strokeStyle='#0c1118ed';ctx.stroke();
    ctx.fillStyle=current?'#ff9d52':'#161c24';ctx.fill();
    ctx.strokeStyle=current?'#fff0c8':color;ctx.lineWidth=current?2.5:2;ctx.stroke();
    ctx.fillStyle=current?'#19130f':'#fff';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold '+(current?14:compact?11:12)+'px "Segoe UI", Arial';
    ctx.fillText(String(n+1),px,py+.6);
    let el=buttons.get(n);
    if(!el){
      el=document.createElement('button');el.dataset.step=n;
      const label=(n+1)+'. '+walk.labels[n];
      el.setAttribute('aria-label',label);
      el.onpointerenter=()=>{
        const m=walk.pins.find(t=>t.n===n);
        if(!m||drag)return;
        const tip=$('hover');tip.innerHTML='<b>'+esc(label)+'</b><code>'+walkKinds[r.stops[n].kind][0]+' · Step '+(n+1)+' of '+r.stops.length+'</code>';
        tip.hidden=false;tip.style.left=clamp(m.px-tip.offsetWidth/2,6,w-tip.offsetWidth-6)+'px';
        tip.style.top=(m.py<tip.offsetHeight+28?m.py+22:m.py-tip.offsetHeight-22)+'px';
      };
      el.onpointerleave=()=>$('hover').hidden=true;
      root.appendChild(el);
    }
    buttons.delete(n);
    el.style.left=px+'px';el.style.top=py+'px';
    el.style.width=el.style.height=(2*radius+4)+'px';
    el.setAttribute('aria-current',current?'step':'false');
  }
  for(const el of buttons.values())el.remove();
  ctx.restore();
}
