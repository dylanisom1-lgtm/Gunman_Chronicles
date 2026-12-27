'use strict';
const person=(()=>{
  const {dist,delta,lift}=PlayerHulls,ui=$('personUI'),keys=new Set();
  const button=k=>ui.querySelector('[data-fp="'+k+'"]');
  const audioIcon='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q6 7 0 14"/></svg>';
  button('sound').querySelector('svg').outerHTML=audioIcon;
  const fp={active:false,keys,sound:true,lamp:false};
  let combat=false,game=null,arms=null;
  let cam,sim,j,route,labels,frame,previous,lights,wasHash,scene,sky,skyBox,look,help=false,hidden=false;
  let feed=[],hintUntil=0,radarTime=0,lastStep=-1,paused=false;
  const restoreLights=()=>{for(const [group,value] of lights)group.on=value;};
  const stopAudio=AtlasAudio.stop;
  function playCue(key,voice){if(fp.active&&fp.sound)AtlasAudio.play(key,voice);}
  function setPause(value){
    paused=value;
    if(game){game.held=game.tap=false;game.chargeAt=null;game.charge=0;}
    keys.clear();previous=performance.now();look=null;
    AtlasAudio.pause(value||help);
  }
  function hint(text,seconds=4){
    $('fpHint').textContent=text;hintUntil=(sim?.t||0)+seconds;
  }
  function event(kind,text,e,detail=''){
    if(!fp.active)return;
    const key=kind+' '+text,time=sim.t;
    const match=feed.find(v=>v.key===key&&time-v.time<.7);
    if(match){match.count++;match.time=time;}
    else{
      feed.push({kind,text,detail,e,key,time,count:1});
      if(feed.length>3)feed.shift();
    }
    feedHTML();
  }
  function feedHTML(){
    $('fpEvents').innerHTML=feed.map(v=>{
      const [sym,ico,color]=walkKinds[v.kind]||walkKinds.event;
      return '<div class="fp-line" style="--cue:'+color+'">'+icon(ico)+'<div><small>'+esc(v.detail||sym)+(v.e?' · #'+v.e.id:'')+'</small><div>'+esc(v.text)+(v.count>1?' ×'+v.count:'')+'</div></div></div>';
    }).join('');
  }
  function skyFor(rec){
    sky=document.createElement('div');sky.id='fpSky';skyBox=document.createElement('div');
    // The environment suffixes name sides from outside the cube. The
    // front face meets the right edge of both pole images.
    for(const [key,angle] of Object.entries({ft:'rotateY(0deg)',lf:'rotateY(-90deg)',bk:'rotateY(180deg)',rt:'rotateY(90deg)',up:'rotateX(-90deg) rotateZ(90deg)',dn:'rotateX(90deg) rotateZ(-90deg)'})){
      const side=document.createElement('i');
      side.style.transform=angle+' translateZ(-512px)';
      side.style.backgroundImage="url(views/"+LIBRARY.skyPacks[rec.sky]+")";
      side.style.backgroundSize="600% 100%";
      side.style.backgroundPosition=(skyBox.childElementCount*20)+"% 0";
      skyBox.append(side);
    }
    sky.append(skyBox);viewport.prepend(sky);
  }
  function size(){
    if(!fp.active)return;
    const w=cam.w=viewport.clientWidth,h=cam.h=viewport.clientHeight;
    cam.fov=w<h?84:68;cam.base=cam.focal/64;
    const scale=Math.min(1.5,window.devicePixelRatio||1,1800/Math.max(1,w));
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    sky.style.perspective=cam.focal+'px';
  }
  function setHelp(open){
    help=open;$('fpHelp').hidden=!help||combat;
    $('combatMenu').hidden=!help||!combat;
    if(help&&game)FightHUD.menu(game);
    button('help').setAttribute('aria-expanded',String(help));
    if(help&&document.pointerLockElement)document.exitPointerLock();
    setPause(document.hidden);
  }
  function rewind(step=0,guide=false,carry=null){
    keys.clear();stopAudio();restoreLights();
    feed=[];feedHTML();radarTime=-1;lastStep=-1;
    sim=fp.sim=new ScenePlayback(scene,route,event,playCue);
    j=fp.journey=new Journey(route,sim,step);
    if(combat&&!carry&&game)carry={invincible:game.invincible,difficulty:game.difficulty};
    game=fp.fight=null;
    ui.classList.toggle('fighting',combat);
    $('combatHUD').hidden=!combat;$('playerDown').hidden=true;
    button('combat').querySelector('span').textContent=combat?'Preview':'Combat';
    button('combat').setAttribute('aria-pressed',String(combat));
    $('fpMap').textContent=scene.record.id+(combat?route.kind==='arena'?' · Bot practice':' · Combat':' · Scene preview');
    if(combat){
      if(fp.sound)AtlasAudio.prime();
      game=fp.fight=new AtlasFight(j,carry);
      if(!arms||arms.gl!==renderer.gl){
        arms=fp.arms=new AtlasArms(renderer.gl);
        arms.loaded.catch(e=>{console.error(e);event('event','Weapon models unavailable',null,'Reload the page to retry');});
      }
      if(carry?.continue){game.persist();game.ready=true;if(j.tram||j.scene)guide=true;}
      if(j.scene&&carry?.snapshot){guide=true;}
      if(carry?.snapshot){game.invincibleUntil=sim.t+1.6;game.ready=true;}
      FightHUD.sync(game);
    }
    j.onStop=(s,i)=>{
      const e=scene.entities[s.ids[0]];
      event(s.kind,labels[i],e,walkKinds[s.kind]?.[0]);
      if(game&&s.kind==='save')game.checkpointNow();
    };
    previous=performance.now();j.guide(guide);
    const touch=matchMedia('(pointer:coarse)').matches;
    hint(j.scene||j.tram?'Guide me follows the '+(j.tram?'tram track':'camera route')+' · G to start':
      touch?'Left stick to move · Drag to look · Tap Guide me':
      'WASD to walk  ·  Drag or click to look  ·  E to use  ·  H for controls',8);
    if(j.body.fly&&!j.scene)hint('Free flight at this stop · Space rises · C descends · V to land');
    sync();
  }
  function enter(options={}){
    if(fp.active||state.loading||!state.level)return;
    scene=state.level;
    if(!scene.clips?.size){toast('Movement data is missing. Reload the page to retry.');return;}
    combat=!!options.combat;
    if(combat&&!scene.clips.pointCount){toast('Shot collision data is missing. Reload the page to retry.');return;}
    route=walk.enabled?walk.route:window.WALKTHROUGHS[scene.record.id][0];
    labels=route.stops.map((s,i)=>walkLabel(s,i,route));
    let step=walk.enabled?walk.step:0;
    const selected=state.selected?.entity;
    if(selected!=null){
      const i=route.stops.findIndex(s=>s.ids.includes(selected)||s.links?.includes(selected));
      if(i>=0)step=i;
    }
    stopPlayback();cancelLightFrame();showLighting(false);
    wasHash=location.hash;lights=[...scene.lighting.groups.values()].map(g=>[g,g.on]);
    fp.active=true;paused=false;ui.hidden=false;hidden=false;ui.classList.remove('clean');
    cam=new Engine.Camera(900,600);cam.orient(0,0,true);
    $('fpTitle').textContent=scene.record.name;
    $('fpMap').textContent=scene.record.id+' · Scene preview';
    $('fpSelect').innerHTML=labels.map((s,i)=>'<option value="'+i+'">'+(i+1)+' · '+esc(s)+'</option>').join('');
    document.body.classList.add('first-person');renderer.hideFaces([]);
    skyFor(scene.record);size();setHelp(false);
    rewind(step,false,options.carry);viewport.focus({preventScroll:true});
    frame=requestAnimationFrame(loop);
  }
  function leave(){
    if(!fp.active)return;
    cancelAnimationFrame(frame);fp.active=false;ui.hidden=true;keys.clear();look=null;
    stopAudio();restoreLights();sky.remove();
    if(document.pointerLockElement===viewport)document.exitPointerLock();
    document.body.classList.remove('first-person');
    renderer.hideFaces(state.removed);
    if(/^#\w+\/(person|revisit|combat|combat-return)\//.test(location.hash))setAtlasLink(wasHash||atlasHash());
    game=fp.fight=null;combat=false;
    fp.journey=fp.sim=scene=j=sim=cam=null;
    resize();draw();$('enterPerson').focus({preventScroll:true});
  }
  function sync(){
    const b=j.body;
    if(lastStep!==j.step){
      lastStep=j.step;
      $('fpSelect').value=String(j.step);
      $('fpStop').textContent=labels[j.step];
      $('fpCounter').textContent='Stop '+(j.step+1)+' / '+labels.length+' · '+(walkKinds[route.stops[j.step].kind]?.[0]||'Preview');
      button('prev').disabled=j.step===0;
      button('next').disabled=j.step===route.stops.length-1&&!route.next;
      const again=route.key.endsWith('-return');
      setAtlasLink('#'+scene.record.id+(combat?(again?'/combat-return/':'/combat/'):(again?'/revisit/':'/person/'))+(j.step+1));
    }
    for(const [name,on] of Object.entries({fly:b.fly,lamp:fp.lamp,guide:!!j.guided,sound:fp.sound})){
      if(button(name).getAttribute('aria-pressed')!==String(on))button(name).setAttribute('aria-pressed',String(on));
    }
    const label=game?.bosses.lure||j.guided?'Stop guide':j.finished?'Restart':'Guide me';
    const el=button('guide').querySelector('span');
    if(el.textContent!==label)el.textContent=label;
    const action=actionText();
    $('fpUse').hidden=!action;
    if(action&&$('fpUse').dataset.label!==action){
      $('fpUse').dataset.label=action;$('fpUse').innerHTML='<kbd>E</kbd>'+esc(action);
    }
    if(sim.t>hintUntil){
      let msg=j.guided?'Following the route  ·  Move to take control':b.fly?'Free flight  ·  Space to rise  ·  C to descend  ·  V to land':
        b.ladder?'Ladder  ·  Space to climb  ·  C to descend':document.pointerLockElement?'Esc releases the mouse  ·  R replays  ·  P returns to atlas':
        matchMedia('(pointer:coarse)').matches?'Drag to look  ·  Tap a stop to jump':'Click to look  ·  G for guide  ·  R to replay  ·  P for atlas';
      if(j.finished)msg=route.next?'E to continue to '+mapName(route.next):'End of route  ·  Replay or explore freely';
      if($('fpHint').textContent!==msg)$('fpHint').textContent=msg;
    }
    if(feed.some(v=>sim.t-v.time>4.5)){feed=feed.filter(v=>sim.t-v.time<=4.5);feedHTML();}
    if(sim.t>=radarTime){drawRadar();radarTime=sim.t+.075;
      $('fpProgress').firstElementChild.style.width=100*j.progress/(j.total||1)+'%';}
  }
  function drawRadar(){
    const ctx=$('fpRadar').getContext('2d'),b=j.body,p=b.p;
    ctx.setTransform(2,0,0,2,168,168);
    ctx.clearRect(-84,-84,168,168);ctx.fillStyle='#0a1019dd';ctx.fillRect(-84,-84,168,168);
    ctx.save();ctx.rotate(b.yaw*rad);ctx.scale(.156,-.156);ctx.translate(-p[0],-p[1]);
    ctx.lineWidth=4;ctx.strokeStyle='#6a80935c';ctx.fillStyle='#89a1b41d';
    ctx.beginPath();
    for(const f of scene.faces){
      if(f.hidden||f.owner.volume||f.normal[2]<.65||Math.abs(f.points[0][2]-p[2]+30)>104)continue;
      const a=f.points[0];if(Math.abs(a[0]-p[0])>1600||Math.abs(a[1]-p[1])>1600)continue;
      ctx.moveTo(a[0],a[1]);for(let i=1;i<f.points.length;i++)ctx.lineTo(f.points[i][0],f.points[i][1]);ctx.closePath();
    }
    ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=14;ctx.strokeStyle='#ffab65';
    for(const [i,q] of route.points.entries()){
      if(!i||j.cuts.has(i))ctx.moveTo(q[0],q[1]);else ctx.lineTo(q[0],q[1]);
    }
    ctx.stroke();
    for(const s of route.stops){
      const q=route.points[s.i];if(dist(p,q)>600)continue;
      ctx.fillStyle=walkKinds[s.kind]?.[2]||'#fff';ctx.beginPath();ctx.arc(q[0],q[1],24,0,Math.PI*2);ctx.fill();
    }
    for(const a of sim.actors.values())if(!a.hidden&&a.e.type==='encounter'&&dist(a.pos,p)<525&&Math.abs(a.pos[2]-p[2])<128){
      ctx.beginPath();ctx.fillStyle='#ff776c';ctx.arc(a.pos[0],a.pos[1],17,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle='#fff2';ctx.lineWidth=.7;ctx.beginPath();ctx.arc(0,0,54,0,2*Math.PI);ctx.stroke();
    ctx.fillStyle='#fff2';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,83,-2.35,-.79);ctx.fill();
    ctx.fillStyle='white';ctx.strokeStyle='#111822';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(8,8);ctx.lineTo(0,5);ctx.lineTo(-8,8);ctx.closePath();ctx.stroke();ctx.fill();
    ctx.fillStyle='white';ctx.font='bold 10px Segoe UI';ctx.textAlign='center';
    ctx.fillText('N',Math.sin(b.yaw*rad)*72,-Math.cos(b.yaw*rad)*72+4);
  }
  function actionText(){
    const id=destination();
    if(game?.story.film&&!j.finished)return '';
    if(game&&id)return 'Continue to '+mapName(id);
    if(game&&!j.guided){
      const prompt=game.vehicle.prompt();
      if(game.vehicle.active&&!matchMedia('(pointer:coarse)').matches&&game.vehicle.fuel)return '';
      if(prompt)return prompt;
      if(game.story.plug())return 'Connect Mainframe';
    }
    if(sim.use&&!j.guided)return (sim.use.c==='func_breakable'?'Break surface':/^func_door/.test(sim.use.c)?'Move door':'Use '+sim.use.title.toLowerCase());
    if(id)return 'Continue to '+mapName(id);
    return '';
  }
  function destination(){
    if(game?.bosses.locked||game?.story.film&&!j.finished)return null;
    if(j.finished&&route.next)return route.next;
    const name=BSP.lower(sim.exit?.p.map);
    return name&&!(j.progress<160&&name===route.from)&&window.WALKTHROUGHS[name]?name:null;
  }
  function changeLevel(id){
    if(!id)return;
    const key=id===route.next?route.nextKey:id;
    const visit={key,step:0,person:true,combat,carry:game?{kit:game.kit(),vehicle:game.vehicle.save(),continue:true}:null};
    leave();openLevel(id,null,false,visit);
  }
  function startPlaying(){
    if(!game||game.dead||help)return;
    game.ready=true;game.guidePaused=false;
  }
  function restartFrom(snapshot){
    if(!snapshot)return;
    if(snapshot.route===route.key)rewind(snapshot.step,false,{snapshot});
    else{
      leave();openLevel(snapshot.level,null,false,{key:snapshot.route,step:snapshot.step,person:true,combat:true,carry:{snapshot}});
    }
  }
  function action(k,value){
    if(!fp.active)return;
    if(k==='exit'||k==='quit'){leave();return;}
    if(k==='loadout'||k==='unpause')k='help';
    if(game?.dead&&k!=='respawn'&&k!=='combat')return;
    if(k==='help'){hidden=false;ui.classList.remove('clean');setHelp(!help);return;}
    if(game&&k==='god'){
      game.toggleGod();FightHUD.sync(game);if(help)FightHUD.menu(game);return;
    }
    if(game&&k==='skip'&&game.story.film&&!j.finished&&!help){
      game.story.finish();game.story.interludeEnd=0;game.story.fade=null;game.story.captionEnd=0;game.ready=true;
      if(route.next)changeLevel(route.next);
      return;
    }
    if(game&&k==='custom'){
      setHelp(!help);
      if(help)$('workbench').scrollIntoView({block:'nearest'});
      return;
    }
    if(game&&help&&['config','defaults','gear'].includes(k)){
      if(k==='config'){
        const [row,n]=value.split('-').map(Number);
        Workbench.set(game,game.slot,row,n);
      }else if(k==='defaults')Workbench.defaults[game.slot].forEach((n,row)=>Workbench.set(game,game.slot,row,n));
      else game.equip(+value);
      FightHUD.menu(game);FightHUD.sync(game);return;
    }
    if(game&&k==='difficulty'){
      game.difficulty=Number(value);game.checkpoint.kit.difficulty=game.difficulty;FightHUD.menu(game);return;
    }
    if(help)setHelp(false);
    if(k==='combat'){
      if(!combat&&!scene.clips.pointCount){hint('Reload the page to play');return;}
      combat=!combat;rewind(j.step);return;
    }
    if(game){
      if(k==='respawn'){restartFrom(game.checkpoint);return;}
      if(k==='gear'){game.equip(Number(value));return;}
      if(k==='mode'){game.switchMode();return;}
      if(k==='reload'){game.reload();return;}
      if(k==='save'){game.checkpointNow();return;}
      if(k==='resume'){restartFrom(AtlasFight.saved());return;}
      if(k==='campaign'){const difficulty=game.difficulty,invincible=game.invincible;leave();openLevel(LIBRARY.start,null,false,{key:LIBRARY.start,step:0,person:true,combat:true,carry:{difficulty,invincible}});return;}
      if(k==='fly')return;
      if(k==='guide'||k==='use')startPlaying();
    }
    const b=j.body;
    if(k==='use'){
      if(game&&destination()){changeLevel(destination());return;}
      if(game&&game.vehicle.use())return;
      if(game&&game.story.plug()){sim.fire(game.story.plug());return;}
      if(game&&game.story.film)return;
      if(game&&sim.use?.c==='func_healthcharger'){game.useCharger(sim.use);return;}
      if(sim.use&&!j.guided){
        const e=sim.use;sim.fire(e);event('use',e.title,e,'Interaction');
      }else if(destination()){changeLevel(destination());return;}
      else hint('Move closer to a door, switch or breakable surface',2);
    }
    if(game?.bosses.locked&&k==='next'&&j.step===labels.length-1)return;
    if(k==='next'&&j.step===labels.length-1){changeLevel(route.next);return;}
    if(k==='prev'||k==='next'||k==='replay'){
      const guide=j.guided;
      rewind(clamp(j.step+(k==='next'?1:k==='prev'?-1:0),0,labels.length-1),guide);
    }
    if(k==='guide'){
      if(game&&!j.guided&&game.bosses.guide())return;
      if(game?.vehicle.gun)game.vehicle.exit();
      if(j.finished)rewind(0,true);
      else{
        if(game&&!j.guided)for(const u of game.foes.units)if(u.visible)u.stoppedGuide=true;
        j.guide(!j.guided);keys.clear();hint(j.guided?'Following the estimated route · Move to take control':'Manual control',2);
      }
      if(game)game.ready=true;
    }
    if(k==='lamp')fp.lamp=!fp.lamp;
    if(k==='sound'){fp.sound=!fp.sound;if(!fp.sound)stopAudio();}
    if(k==='fly'){
      j.guide(false);
      if(b.fly){Object.assign(b,{fly:false,vz:0},sim.world.spawn(b.p));if(b.fly)hint('Move nearer a floor to land',3);}
      else {b.fly=true;b.ground=null;hint('Free flight · Space to rise · C to descend · V to land');}
    }
    if(k==='hud'){hidden=!hidden;ui.classList.toggle('clean',hidden);}
    sync();
  }
  function loop(now){
    if(!fp.active)return;
    const dt=clamp((now-previous)/1000,0,.12);previous=now;
    if(!paused&&!help){
      const b=j.body,rot=keys.has('ArrowLeft')-keys.has('ArrowRight'),tilt=keys.has('ArrowDown')-keys.has('ArrowUp');
      if(rot||tilt){b.yaw+=rot*111*dt;b.pitch=clamp(b.pitch+tilt*89*dt,-86,86);j.manual=2.4;}
      const count=Math.max(1,Math.ceil(dt/.016));
      if(!game||game.ready&&!game.dead){
        for(let i=0;i<count;i++){
          j.advance(dt/count,keys);
          if(game){
            game.tick(dt/count,keys);
            if(game.dead){
              if(document.pointerLockElement===viewport)document.exitPointerLock();
              hidden=false;ui.classList.remove('clean');keys.clear();stopAudio();break;
            }
          }
        }
      }
      const height=game?.vehicle.active&&!game.vehicle.gun?81:b.h===3?12:28;
      b.eye=b.eye===undefined?height:b.eye+(height-b.eye)*(1-Math.exp(-dt*17));
      const camera=sim.camera,eye=camera?.point||lift(b.p,b.eye),shake=game?.story.shake;
      const yaw=camera?.yaw??b.yaw,pitch=(camera?.pitch??b.pitch)+(shake&&sim.t<shake.end?shake.strength*Math.sin(sim.t*53):0);
      cam.fov=game?.scoped&&!camera?32-17*(game.charge||0):cam.w<cam.h?84:68;cam.base=cam.focal/64;
      sky.style.perspective=cam.focal+'px';
      cam.orient(yaw,pitch,true);cam.center=shift(eye,cam.back,-64);
      skyBox.style.transform='translateZ('+cam.focal+'px) rotateX('+(-pitch)+'deg) rotateY('+(-yaw)+'deg)';
      renderer.render(cam,{...defaultOpts,poses:sim.poses,feet:sim.contacts(),low:-20000,high:20000,entity:-1,face:-1,lightMode:2,animate:opt.animate,shadows:false,
        strength:.25,fill:.42,ev:opt.ev||0,lamp:fp.lamp?[...eye,490]:game?.flash>.05?[...eye,220*game.flash]:null},false,sim.t*1000);
      if(game){
        arms.render(game,cam);FightHUD.frame(game,cam,arms);FightHUD.sync(game);
      }
      sync();
    }
    frame=requestAnimationFrame(loop);
  }
  const bindings={KeyP:'exit',KeyH:'help',KeyG:'guide',KeyR:'replay',KeyE:'use',KeyV:'fly',KeyF:'lamp',KeyM:'sound',KeyU:'hud',BracketLeft:'prev',BracketRight:'next'};
  const moves=['KeyW','KeyS','KeyA','KeyD','Space','ControlLeft','KeyC'];
  function hold(code){
    if(game)startPlaying();
    if(moves.includes(code)&&j.guided&&!game?.story.film)j.guide(false);
    if(moves.includes(code)&&game)game.bosses.lure=false;
    keys.add(code);
  }
  window.addEventListener('keydown',ev=>{
    if(!fp.active||ev.altKey||ev.metaKey)return;
    if(ev.key==='Escape'){if(help)setHelp(false);else if(hidden)action('hud');return;}
    if(ev.target.id==='fpSelect'&&/^Arrow|^Enter|^Space/.test(ev.code))return;
    if(ev.ctrlKey&&ev.code!=='ControlLeft')return;
    if(ev.code==='KeyK'){ev.preventDefault();if(!ev.repeat)action('combat');return;}
    if(game){
      const code=ev.code;
      if(/^Digit[1-8]$/.test(code)){
        ev.preventDefault();if(!ev.repeat)action('gear',Number(code.slice(-1))-1);return;
      }
      if(code==='KeyZ'){
        ev.preventDefault();if(!help&&!ev.repeat){startPlaying();game.tap=game.held=true;}return;
      }
      const act={KeyR:'reload',KeyQ:'mode',KeyX:'respawn',Tab:'help',KeyB:'custom',KeyI:'god',Enter:'skip'}[code];
      if(act){ev.preventDefault();if(!ev.repeat)action(act);return;}
    }
    const k=bindings[ev.code];
    if(!k&&!moves.includes(ev.code)&&!ev.code.startsWith('Shift')&&!ev.code.startsWith('Arrow'))return;
    ev.preventDefault();
    if(k){if(!ev.repeat)action(k);}
    else if(!help)hold(ev.code);
  });
  window.addEventListener('keyup',ev=>{keys.delete(ev.code);if(game&&ev.code==='KeyZ')game.held=false;});
  document.addEventListener('visibilitychange',()=>{if(fp.active)setPause(document.hidden);});
  window.addEventListener('blur',()=>{if(fp.active)setPause(true);});
  window.addEventListener('focus',()=>{if(fp.active)setPause(false);});
  ui.addEventListener('click',ev=>{
    const item=ev.target.closest('[data-fp]')?.dataset;if(item)action(item.fp,item.slot);
  });
  $('fpSelect').onchange=ev=>{rewind(+ev.target.value,!!j.guided);viewport.focus();};
  function rotateBy(dx,dy){
    const b=j.body;
    if(game?.scoped){dx*=.42;dy*=.42;}
    b.yaw-=dx*.155;b.pitch=clamp(b.pitch+dy*.155,-86,86);j.manual=2.8;
  }
  viewport.addEventListener('pointerdown',ev=>{
    if(game&&!help&&!game.dead&&ev.pointerType==='mouse'){
      if(ev.button===2){ev.preventDefault();game.switchMode();return;}
      if(ev.button===0){
        if(document.pointerLockElement===viewport){
          startPlaying();game.tap=game.held=true;return;
        }
        startPlaying();
      }
    }
    if(!fp.active||help||document.pointerLockElement||ev.button!==0)return;
    setPause(false);viewport.focus();viewport.setPointerCapture(ev.pointerId);
    look={id:ev.pointerId,x:ev.clientX,y:ev.clientY,travel:0};
  });
  viewport.addEventListener('pointermove',ev=>{
    if(!fp.active||!look||look.id!==ev.pointerId||document.pointerLockElement)return;
    const x=ev.clientX-look.x,y=ev.clientY-look.y;
    look.x=ev.clientX;look.y=ev.clientY;look.travel+=Math.hypot(x,y);
    rotateBy(x,y);
  });
  document.addEventListener('mousemove',ev=>{
    if(fp.active&&document.pointerLockElement===viewport)rotateBy(ev.movementX,ev.movementY);
  });
  viewport.addEventListener('pointerup',ev=>{
    if(!fp.active||!look||look.id!==ev.pointerId)return;
    if(look.travel<4&&ev.pointerType==='mouse'&&viewport.requestPointerLock){
      try{viewport.requestPointerLock()?.catch(()=>hint('Drag to look or use the arrow keys'));}catch{hint('Drag to look or use the arrow keys');}
    }
    look=null;
  });
  document.addEventListener('pointerlockchange',()=>{
    if(fp.active){keys.clear();if(game)game.held=false;hint(document.pointerLockElement?'Mouse captured · Esc releases it · P for atlas':'Drag to look or click to capture the mouse',3);}
  });
  window.addEventListener('mouseup',ev=>{if(game&&ev.button===0)game.held=false;});
  viewport.addEventListener('wheel',ev=>{
    if(game&&!help&&!game.dead){ev.preventDefault();game.equip((game.slot+Math.sign(ev.deltaY)+ARSENAL.length)%ARSENAL.length);}
  },{passive:false});
  $('triggerButton').onpointerdown=ev=>{
    if(!game||help||game.dead)return;
    ev.currentTarget.setPointerCapture(ev.pointerId);startPlaying();game.held=game.tap=true;
  };
  $('triggerButton').onlostpointercapture=()=>{if(game)game.held=false;};
  const stick=$('fpStick');
  const releaseStick=()=>{
    for(const k of moves.slice(0,4))keys.delete(k);
    stick.firstChild.style.transform='';
  };
  stick.onpointerdown=ev=>{stick.setPointerCapture(ev.pointerId);stick.onpointermove(ev);};
  stick.onpointermove=ev=>{
    if(!stick.hasPointerCapture(ev.pointerId))return;
    const box=stick.getBoundingClientRect(),x=ev.clientX-box.left-box.width/2,y=ev.clientY-box.top-box.height/2;
    releaseStick();const k=Math.min(1,30/(Math.hypot(x,y)||1));
    stick.firstChild.style.transform='translate('+k*x+'px,'+k*y+'px)';
    if(Math.abs(y)>10)hold(y<0?'KeyW':'KeyS');if(Math.abs(x)>10)hold(x>0?'KeyD':'KeyA');
  };
  stick.onlostpointercapture=releaseStick;
  for(const el of ui.querySelectorAll('[data-hold]')){
    el.onpointerdown=ev=>{el.setPointerCapture(ev.pointerId);hold(el.dataset.hold);};
    el.onlostpointercapture=()=>keys.delete(el.dataset.hold);
  }
  return Object.assign(fp,{enter,leave,resize:size,action,rewind});
})();
