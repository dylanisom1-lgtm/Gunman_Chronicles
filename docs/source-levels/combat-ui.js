// Heads-up display and transient impacts. Damage and AI are independent of the frame rate.
(function(root){
'use strict';
const put=(id,value)=>{const el=$(id);if(el.textContent!==String(value))el.textContent=value;};
function menu(g){
  $('armory').innerHTML=ARSENAL.map((w,i)=>{
    const b=g.bag[i];
    return '<button data-fp="gear" data-slot="'+i+'" class="'+(g.slot===i?'chosen':'')+'"><kbd>'+(i+1)+'</kbd><span><b>'+esc(w.name)+'</b><em>'+esc(Workbench.label(g,i))+'</em></span><code>'+(i?b.rounds+' + '+g.bag[i===7?6:i].stock:'∞')+'</code></button>';
  }).join('');
  const settings=Workbench.options(g);
  put('benchName',g.w.name);
  put('weaponTips',Workbench.tips[g.slot]);
  $('configRows').innerHTML=Workbench.rows[g.slot].map(([label,...opts],j)=>
    '<div role="group" aria-label="'+esc(label)+'"><span>'+esc(label)+'</span><div>'+opts.map((s,k)=>
      '<button data-fp="config" data-slot="'+j+'-'+k+'" aria-pressed="'+(settings[j]===k)+'">'+esc(s)+'</button>').join('')+'</div></div>').join('');
  $('godMode').setAttribute('aria-pressed',String(g.invincible));
  put('runStats',g.s.scene.record.id+' · '+g.kills+' defeated · '+g.score+' pts');
  for(const b of $('combatDifficulty').querySelectorAll('[data-fp=difficulty]'))b.setAttribute('aria-pressed',String(Number(b.dataset.slot)===g.difficulty));
  const save=AtlasFight.saved();
  $('savedRun').hidden=!save;
  if(save)put('savedRun','Load '+save.level.toUpperCase()+' · '+(save.step+1));
}
function sync(g){
  put('hitPoints',g.hp);put('armorPoints',g.armor);
  $('healthBar').style.width=g.hp+'%';$('armorBar').style.width=g.armor+'%';
  $('healthPanel').classList.toggle('low',g.hp<=30);
  const v=g.vehicle,s=g.s,t=s.t,vehicle=v.active,boss=g.bosses.focus,story=g.story,film=story.film;
  const movie=!!(s.camera||film&&!story.interludeEnd);
  $('personUI').classList.toggle('movieDone',!!film&&g.j.finished);
  $('personUI').classList.toggle('movie',movie);
  $('filmSkip').hidden=!film||g.j.finished||!g.ready;
  $('protection').hidden=!g.invincible;
  $('storyCaption').hidden=!(story.captionEnd>t);
  if(story.captionEnd>t)put('storyCaption',story.caption);
  $('objective').hidden=movie||!boss&&!g.bosses.locked;
  if(!$('objective').hidden){
    const k=boss?.k,final=g.bosses.general&&g.bosses.locked,phase=g.bosses.phase;
    const cannon=final&&phase==='cannon',drone=final&&phase==='defend';
    put('bossTitle',cannon?'Kata-cannon':drone?'General’s war drone  ·  Ally '+Math.ceil(g.bosses.droneHP/4)+'%':boss?.boss||'Final encounter');
    $('bossTrack').hidden=k==='renesaur';
    $('bossTrack').firstElementChild.style.width=100*(cannon?g.bosses.cannon/650:boss?boss.hp/boss.max:0)+'%';
    put('bossGoal',final?g.bosses.goal:k==='renesaur'?'Evade the bites and cross the temple':k==='tubequeen'?'Stay clear of the claws':k==='beakbirther'?'Watch for hatchlings':'');
  }
  put('weaponName',vehicle?v.gun?'Mounted gun':'Battle tank':g.w.name);
  put('fireMode',vehicle?v.automatic?'Machine gun':t<v.fireAt?'Cycling shell':'Main cannon':g.reloadAt?'Reloading':g.slot===3&&g.overheated?'Overheated':(g.slot+1)+' / '+Workbench.label(g));
  put('rounds',vehicle?v.gun?'∞':Math.ceil(v.fuel):g.slot?g.cell.rounds:'∞');
  put('reserve',vehicle?v.gun?'':'% fuel':g.slot?'/ '+g.reserve.stock:'');
  const meter=vehicle?clamp((v.fireAt-t)/1.3,0,1):g.reloadAt?1-(g.reloadAt-t)/g.w.load:g.slot===3?g.heat:g.charge||0;
  $('loadProgress').style.transform='scaleX('+meter+')';
  $('ammoPanel').classList.toggle('empty',!vehicle&&(!g.cell.rounds&&!!g.slot||g.slot===3&&!!g.overheated));
  $('playerDown').hidden=!g.dead;
  if(g.dead)put('cause',g.cause+' · '+g.kills+' defeated · '+g.score+' points');
  const text=!g.ready?(g.j.scene||g.j.tram?'G  ·  Follow the route  ·  Tab for controls':g.j.route.kind==='arena'?'Bot practice  ·  Follow the route and survive':'WASD to move  ·  B to customize  ·  I for invincibility'):
    g.j.finished&&!g.bosses.locked?g.j.route.next?'E  ·  Continue to '+mapName(g.j.route.next):(film?'Campaign complete':'Route complete')+'  ·  '+g.kills+' defeated  ·  '+g.score+' pts':
    story.interludeEnd?'Hold the landing zone · '+Math.max(0,Math.ceil(story.interludeEnd-story.elapsed))+' s':
    film?g.j.guided?'':'G  ·  Resume scene':
    g.j.tram?g.j.guided?'Tram in motion  ·  Look around with the mouse':'G  ·  Ride the tram':
    vehicle?v.gun?'Fire  ·  Space to dismount':!v.fuel?'Out of fuel  ·  Space to exit  ·  Find a fuel can':'W/S drive  ·  A/D turn  ·  C guns  ·  Space to exit':
    g.slot&&!g.cell.rounds&&!g.reserve.stock?'Out of ammo  ·  1–8 to switch':
    g.guidePaused?'Enemy contact  ·  G to resume the route':
    g.j.guided?'Guiding to next encounter  ·  WASD to take over':
    g.slot===1&&[1,3].includes(g.mode)?'Hold fire to '+(g.mode===1?'zoom':'charge')+'  ·  Release to shoot':
    !document.pointerLockElement&&!matchMedia('(pointer:coarse)').matches?'Click to aim  ·  Z to fire  ·  B to customize':'';
  put('combatPrompt',text);$('combatPrompt').hidden=!text;
}
function frame(g,cam,arms){
  const c=$('fireFX'),w=cam.w,h=cam.h,cx=w/2,cy=h/2,ctx=c.getContext('2d');
  if(c.width!==canvas.width||c.height!==canvas.height){c.width=canvas.width;c.height=canvas.height;}
  ctx.setTransform(c.width/w,0,0,c.height/h,0,0);ctx.clearRect(0,0,w,h);
  const p=g.vehicle.active?[.5,.81]:arms?.muzzle||[.61,.67],m=[p[0]*w,p[1]*h],t=g.s.t;
  const line=(a,b,color,width=1)=>{
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
  };
  const glow=(p,r,color,bright)=>{
    if(!Number.isFinite(r)||r<.5)return;
    const grad=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],r);
    grad.addColorStop(0,'#fffde8');grad.addColorStop(.24,color);grad.addColorStop(1,color+'00');
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=bright;ctx.fillStyle=grad;
    ctx.fillRect(p[0]-r,p[1]-r,2*r,2*r);ctx.restore();
  };
  const project=p=>{
    const q=cam.project(p);return q[2]>0&&q[2]<cam.focal*.6?q:null;
  };
  for(const fx of g.effects){
    const age=(t-fx.at)/fx.life;
    if(age>=1)continue;
    const q=project(fx.p);
    ctx.globalAlpha=Math.max(0,1-age);
    if(fx.type==='line'){
      const a=fx.player?g.scoped?[cx,cy]:m:q,b=project(fx.q);
      if(!a||!b)continue;
      line(a,b,fx.color,fx.width);
      if(fx.width>=2)line(a,b,'#f6fbff',1);
    }else if(q){
      const size=clamp(q[2]*fx.radius,4,h*.47);
      glow(q,size*(.5+age),fx.color,.7*(1-age));
      for(let i=0;i<8;i++){
        const angle=fx.seed+Math.PI*i*.25,r=size*(age+.2)*(i%2?.76:1.26);
        const a=[Math.sin(angle)*r,Math.cos(angle)*r+age*age*size*.65];
        line([q[0]+a[0]*.67,q[1]+a[1]*.67],[q[0]+a[0],q[1]+a[1]],fx.color,1.5);
      }
    }
  }
  ctx.globalAlpha=1;
  for(const ball of g.missiles){
    const q=project(ball.p);
    if(q&&g.foes.clear(g.eye(),ball.p))glow(q,clamp(q[2]*11,5,62),ball.color,1);
  }
  for(const cloud of g.smoke){
    const q=project(cloud.p);
    if(!q||!g.foes.clear(g.eye(),cloud.p))continue;
    const r=clamp(q[2]*181,8,w*.86),f=ctx.createRadialGradient(q[0],q[1],0,q[0],q[1],r);
    f.addColorStop(0,'#a2b2bfd9');f.addColorStop(1,'#71849000');ctx.fillStyle=f;
    ctx.globalAlpha=clamp(cloud.until-t,0,1);ctx.fillRect(q[0]-r,q[1]-r,2*r,2*r);ctx.globalAlpha=1;
  }
  const fade=g.story.fade;
  if(fade){
    const a=t-fade.at,d=fade.duration;
    const k=fade.reverse?1-clamp((a-fade.hold)/d,0,1):clamp(a/d,0,1)*clamp(1-(a-d-fade.hold)/.45,0,1);
    if(k>0){ctx.globalAlpha=k*fade.opacity;ctx.fillStyle='rgb('+fade.rgb.join(',')+')';ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;}
  }
  if(g.s.camera||g.j.scene&&!g.story.interludeEnd)return;
  if(g.flash>0&&!g.scoped){
    const radius=(g.slot===4?29:46)*Math.min(1,h/700);
    glow(m,radius,g.w.color,g.flash);
  }
  if(g.scoped){
    const r=.42*Math.min(h,w);
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.arc(cx,cy,r,0,Math.PI*2,true);ctx.fillStyle='#030811ed';ctx.fill('evenodd');
    ctx.strokeStyle='#9cd7eb';ctx.lineWidth=2;ctx.beginPath();ctx.arc(cx,cy,r-3,0,Math.PI*2);ctx.stroke();
    line([cx-r,cy],[cx+r,cy],'#02080cce');line([cx,cy-r],[cx,cy+r],'#02080cce');
    for(let i=-5;i<=5;i++)if(i)line([cx+i*r*.13,cy-5],[cx+i*r*.13,cy+5],'#02080cce');
  }
  if(g.pain>.02){
    ctx.globalAlpha=g.pain;
    const mask=ctx.createRadialGradient(cx,cy,0,cx,cy,w*.66);
    mask.addColorStop(.25,'#ed2c1400');mask.addColorStop(1,'#f0340f');
    ctx.fillStyle=mask;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
    const theta=g.damageYaw+g.j.body.yaw*Math.PI/180-Math.PI/2;
    ctx.strokeStyle='#ff6041';ctx.lineWidth=4;ctx.beginPath();ctx.arc(cx,cy,67,theta-.34,theta+.34);ctx.stroke();
  }
  if(g.dead)return;
  if(g.vehicle.active){
    const a=g.vehicle.angle-(g.j.body.yaw+90)*Math.PI/180;
    for(const f of [-1,1]){
      const x=cx+f*70;
      line([x,cy-26],[x,cy+26],'#98ffe0',1.5);
      for(let i=-2;i<=2;i++)line([x,cy+i*12],[x-f*(i===0?14:6),cy+i*12],'#98ffe0',1.4);
    }
    if(!g.vehicle.gun){
      const y=cy+102;ctx.save();ctx.translate(cx,y);ctx.rotate(-a);
      ctx.lineWidth=2;ctx.strokeStyle='#b2ffe9';ctx.strokeRect(-9,-14,18,28);
      line([0,-22],[-6,-16],'#b2ffe9',2);line([0,-22],[6,-16],'#b2ffe9',2);ctx.restore();
      line([cx,y],[cx,y-28],'#fff',3);
    }
  }
  const target=g.trace(g.eye(),g.forward(),3500).unit;
  if(target&&!target.boss){
    const width=116;
    ctx.textAlign='center';ctx.font='bold 12px Segoe UI';ctx.shadowBlur=3;ctx.shadowColor='#000';
    ctx.fillStyle='#fff';ctx.fillText(BSP.pretty(target.k),cx,cy-46);ctx.shadowBlur=0;
    ctx.fillStyle='#0b0d11d9';ctx.fillRect(cx-width/2-1,cy-39,width+2,6);
    ctx.fillStyle='#ff8060';ctx.fillRect(cx-width/2,cy-38,width*target.hp/target.max,4);
  }
  const color=target?'#ff7d61':'#ffffff';
  ctx.fillStyle=color;ctx.fillRect(cx-1.5,cy-1.5,3,3);
  for(let i=0;i<4;i++){
    const a=i*Math.PI/2,inner=(g.slot===2?12:6)+g.kick*6;
    const pt=(r,angle=a)=>[cx+Math.cos(angle)*r,cy+Math.sin(angle)*r];
    if(!g.scoped){line(pt(inner),pt(inner+6),'#0008',3);line(pt(inner),pt(inner+6),color,1.45);}
    if(g.hitUntil>t)line(pt(11,a+.7854),pt(19,a+.7854),g.hitColor,2.4);
  }
}
root.FightHUD={frame,sync,menu};
})(globalThis);
