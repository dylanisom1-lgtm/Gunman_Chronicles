// Original encounter behavior for the atlas. All distances use the BSP coordinate system.
(function(root){
'use strict';
const {dist,delta,lift,clamp}=PlayerHulls;
const tau=2*Math.PI;
const types={
  // health, radius, height, speed, attack, strength, delay, sight
  human_bandit:[74,17,69,92,'burst',6,1.84,1050],
  trainingbot:[44,24,46,95,'pulse',4,2,650],
  human_demoman:[125,21,77,84,'rocket',24,2.6,1180],
  sentry:[115,27,79,0,'burst',5,1.3,950],
  sentry_mini:[68,19,37,0,'burst',5,1.35,860],
  rustbit:[70,25,46,115,'pulse',12,1.55,830],
  rustbot:[175,34,78,71,'pulse',20,2.0,1080],
  rustgunr:[170,40,104,68,'burst',9,1.9,1200],
  xenome:[110,24,73,94,'spit',14,1.6,805],
  tube:[78,27,64,0,'spit',15,1.9,910],
  tubequeen:[600,135,280,0,'spit',23,1.35,1450],
  endboss:[980,130,295,0,'rocket',31,1.4,2100],
  renesaur:[900,90,245,0,'bite',42,4,1000],
  hologram_beak:[400,31,80,0,'dummy',0,1,50],
  hologram_damage:[1,36,84,0,'dummy',0,1,50],
  targetrocket:[45,23,40,0,'pulse',3,2,900],
  beakbirther:[460,105,280,0,'spit',21,1.6,1170],
  critter:[56,24,36,105,'spit',11,1.9,685],
  human_chopper:[380,79,102,0,'rocket',20,2.3,1550],
  raptor:[72,22,43,194,'bite',14,.98,810],
  microraptor:[42,20,58,180,'bite',8,1.22,850],
  scorpion:[27,13,18,134,'bite',7,1.1,585],
  largescorpion:[108,32,47,133,'bite',17,1.23,775],
  beak:[48,18,40,157,'bite',9,1,680],
  maggot:[21,11,15,94,'bite',5,1.3,460],
  gator:[132,33,33,122,'bite',19,1.3,660],
  hatchetfish:[21,10,16,112,'bite',5,1.4,390],
  demoman_mine:[18,13,16,0,'mine',29,1,105]
};
const key=e=>BSP.lower(e.p.monstertype||e.c).replace(/^monster_/,'');
const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const clip=(a,pattern)=>a.model.sequences.find(x=>pattern.test(x.name));
class Opposition{
  constructor(fight){
    this.game=fight;this.s=fight.s;this.units=[];this.ids=new Map();
    for(const a of this.s.actors.values()){
      const k=key(a.e),stats=types[k];
      if(!stats||a.e.type!=='encounter'&&!k.startsWith('hologram')||fight.j.scene&&fight.j.route.kind!=='finale')continue;
      let [max,r,h,speed,attack,power,delay,range]=stats;
      if(k==='hologram_beak')max=+this.s.named(a.e.p.target)[0]?.p.maxdamage||400;
      if(a.e.practice){
        const placed=this.s.world.spawn(lift(a.pos,32));
        if(placed.fly)continue;
        a.pos=lift(placed.p,placed.h===3?-18:-36);
        this.s.hide(a.e,false);
      }
      const u={a,k,max,r,h,speed,attack,power,delay,range,id:a.e.id,offset:k==='human_chopper'?-54:k==='beakbirther'?115:0,
        death:a.model.sequences.find(v=>v.activity===36)||clip(a,/^(die|death)/),
        hurt:clip(a,/smallflinch|sflinch|^flinch/),
        strike:attack==='bite'?clip(a,/^bite|^attack|^claw|^jump|^gattack/):clip(a,/^shoot|^fire|^launch|^rocket|^beamfire|^attack/),
        lives:0};
      a.combat=u;this.units.push(u);this.ids.set(u.id,u);this.reset(a);
    }
  }
  reset(a){
    const u=a.combat;if(!u)return;
    Object.assign(u,{hp:u.max,state:'idle',visible:false,until:0,sense:0,shotAt:0,lastSeen:-100,
      goal:null,burn:0,burnTick:0,slow:0,windup:0,stun:0,attackEnd:0,deadAt:0,stoppedGuide:false,flank:u.id%2?1:-1});
    if(!a.hidden)u.lives++;
    a.turn=a.chase=false;a.alert=undefined;
  }
  center(u,k=.5){return lift(u.a.pos,u.offset+u.h*k);}
  clear(p,q){return !this.s.world.trace(p,q,0).e;}
  alert(u,p,seen){
    const now=this.s.t;
    if(!u.goal){
      u.shotAt=now+.52+(u.id%5)*.079;
      if(/raptor/.test(u.k))this.s.sound(u.k==='raptor'?'raptor/raptor_seeplayer.wav':'rheptor/seeplayer1.wav',u.a.e);
    }
    u.goal=p.slice();u.until=now+(seen?4.6:2.6);
    if(seen)u.lastSeen=now;
  }
  hear(p,radius){
    for(const u of this.units){
      if(u.a.hidden||!u.hp||u.a.script||dist(p,u.a.pos)>radius)continue;
      if(this.clear(p,this.center(u))||dist(p,u.a.pos)<radius*.34)this.alert(u,p,false);
    }
  }
  animate(u,seq,loop=true,force=false){
    const a=u.a,anim=seq||a.idle;
    if(force||anim!==a.seq||loop!==a.loop)this.s.play(a,anim,loop);
  }
  hurt(u,damage,head=false,kind=''){
    const {game:g,s}=this,a=u.a,t=s.t;
    if(!u.hp||a.hidden)return;
    if(!g.bosses.allow(u,damage,kind))return;
    if(+a.e.p.triggercondition===2)g.story.condition(a.e);
    u.hp=Math.max(0,u.hp-Math.round(damage*(head?1.75:1)));
    if(!a.script)this.alert(u,g.eye(),true);
    g.hitUntil=t+.2;g.hitColor=!u.hp?'#ff6954':head?'#ffb437':'#ffffff';
    if(u.hp){
      if(!a.script&&u.hurt&&damage>=24&&t>=u.stun+.65){
        u.stun=t+.19;u.windup=0;this.animate(u,u.hurt,false,true);
      }
      return;
    }
    u.state='down';u.deadAt=t;u.windup=0;a.script=a.travel=null;
    if(u.k.startsWith('hologram')){
      s.hide(a.e,true);s.signal(a.e);g.say('target','Target cleared',a.e);return;
    }
    if(u.k==='endboss')g.bosses.victory();
    g.kills++;g.score+=u.max+(head?20:0);
    g.say('encounter',BSP.pretty(u.k)+' down',a.e.practice?null:a.e,a.e.practice?'Practice bot':head?'Critical hit':'Eliminated');
    if(u.death)this.animate(u,u.death,false,true);else s.hide(a.e,true);
    const e=a.e;
    s.signal(e,0,['Death','On death','Death path']);
    if(e.c!=='monstermaker'){
      if(e.p.triggertarget){
        if(!+e.p.triggercondition||+e.p.triggercondition===4)g.story.condition(e);
        s.signal(e,0,['Remove']);
      }else s.signal(e,0,['Target','Remove']);
    }else{
      const children=+e.p.monstercount;
      if(u.lives<(children===-1?3:Math.min(3,children||1))){
        s.schedule(Math.max(2.4,+e.p.delay||3),()=>{if(!u.hp)s.fire(e);});
      }
    }
  }
  // Test the nearest body volume along a ray, capped by the nearest brush hit.
  trace(start,dir,distance,extra=0){
    let best=distance,unit=null,head=false;
    for(const u of this.units){
      if(u.a.hidden||!u.hp||u.k==='renesaur')continue;
      const c=this.center(u),x=start[0]-c[0],y=start[1]-c[1],z=start[2]-c[2];
      const r=1/(u.r+extra)**2,h=1/(u.h*.56+extra)**2;
      const a=(dir[0]**2+dir[1]**2)*r+dir[2]**2*h;
      const b=(x*dir[0]+y*dir[1])*r+z*dir[2]*h;
      const q=(x*x+y*y)*r+z*z*h-1,d=b*b-a*q;
      if(d<0||q>0&&b>=0)continue;
      const t=Math.max(0,(-b-Math.sqrt(d))/a);
      if(t>=best)continue;
      best=t;unit=u;head=u.h>40&&z+dir[2]*t>u.h*.255;
    }
    return {unit,distance:best,head};
  }
  // Walk an 18-unit step, probe the floor beyond it and reject a cliff.
  // The local steering bias persists briefly to prevent left/right oscillation.
  walk(u,theta,pace){
    const s=this.s,a=u.a,from=lift(a.pos,18.15),p=s.body.p;
    if(u.k==='hatchetfish'){
      const next=lift(a.pos,clamp(p[2]-a.pos[2],-pace,pace));
      next[0]+=Math.cos(theta)*pace;next[1]+=Math.sin(theta)*pace;
      if(this.clear(a.pos,next)){a.pos=next;return true;}
      return false;
    }
    for(const off of [0,.76*u.flank,-.76*u.flank,1.38*u.flank,-1.38*u.flank]){
      const x=Math.cos(theta+off),y=Math.sin(theta+off);
      const q=[from[0]+x*pace,from[1]+y*pace,from[2]];
      if(Math.abs(q[2]-p[2])<50&&Math.hypot(q[0]-p[0],q[1]-p[1])<u.r+17)continue;
      let block=false;
      for(const b of this.units){
        if(b===u||b.a.hidden||!b.hp||Math.abs(b.a.pos[2]-a.pos[2])>38)continue;
        const dx=a.pos[0]-b.a.pos[0],dy=a.pos[1]-b.a.pos[1];
        if(dx*dx+dy*dy<(.8*(u.r+b.r))**2&&dx*x+dy*y<0){block=true;break;}
      }
      if(block)continue;
      const step=s.world.trace(from,q,3);
      if(step.e){
        const above=lift(from,16);
        if(s.world.trace(above,lift(q,16),3).e)continue;
        q[2]+=16;
      }
      const floor=s.world.trace(q,lift(q,-42),3);
      if(floor.n?.[2]>.59){
        const position=lift(floor.p,-18);
        if(!this.clear(this.center(u),lift(position,u.h*.5)))continue;
        a.pos=position;if(off)u.flank=Math.sign(off);return true;
      }
    }
    return false;
  }
  attack(u){
    const g=this.game,s=this.s,src=u.mouth||this.center(u,.73),eye=g.eye(),aim=lift(eye,-11);
    if(!u.hp||u.a.hidden||!this.clear(src,aim))return;
    const range=dist(src,aim);
    if(u.boss&&g.bosses.attack(u,src,aim))return;
    if(u.attack==='mine'){
      this.hurt(u,u.hp);g.explode(src,125,u.power,false,'#ffab53');return;
    }
    if(u.attack==='bite'){
      if(range<96+u.r)g.damage(u.power,u);
      return;
    }
    if(u.attack==='burst'){
      for(let i=0;i<2;i++)s.schedule(i*.115,()=>{
        if(!u.hp||u.a.hidden||g.dead)return;
        const endpoint=aim.map((v,k)=>v+(Math.random()-.5)*(.039*range+7)*(k===2?.6:1));
        const tr=s.world.trace(src,endpoint,0);
        g.line(src,tr.p,'#ffa85d',.11,1.5);
        s.sound('weapons/hks2.wav',u.a.e);
        if(!tr.e&&dist(lift(g.eye(),-11),endpoint)<21)g.damage(u.power,u);
      });
    }else{
      const rocket=u.attack==='rocket';
      g.launch(src,g.direction(src,aim),rocket?408:u.attack==='spit'?342:600,u.power,
        rocket?104:32,rocket?'#ff9852':u.attack==='spit'?'#c0f35a':'#65d8ff',false,0,u);
    }
  }
  update(dt){
    const {s,game:g}=this,t=s.t,eye=g.eye(),player=s.body.p;
    for(const u of this.units){
      const a=u.a;
      if(a.hidden)continue;
      const d=dist(a.pos,player);
      if(!u.hp){
        if(t-u.deadAt>7)s.hide(a.e,true);
        continue;
      }
      if(u.attack==='dummy'){
        if(t>=u.untilTest){u.hp=u.max;u.untilTest=t+12;s.signal(a.e,0,['On failure']);}
        continue;
      }
      if(u.k==='endboss'||u.k==='renesaur'||u.k==='beak'&&g.bosses.phase==='defend')continue;
      if(u.burn>t&&t>=u.burnTick){u.burnTick=t+.38;this.hurt(u,6);if(!u.hp)continue;}
      if(a.script!=null||a.travel){u.windup=0;u.state='script';continue;}
      if(d>Math.max(1650,u.range+120)){u.visible=false;u.windup=0;continue;}
      const src=this.center(u,.72),v=delta(eye,src),yaw=Math.atan2(v[1],v[0]);
      if(t>=u.sense){
        u.sense=t+.105+(u.id%4)*.013;
        const looking=d<310||t<u.until||Math.abs(angleDiff(yaw,a.angles[1]))<1.53||u.speed===0;
        const smoke=g.smoke.some(x=>dist(x.p,player)<164||dist(x.p,src)<164);
        if(u.k==='beakbirther')u.mouth=g.bosses.mouth(u,eye);
        u.visible=looking&&d<u.range&&(!smoke||d<125)&&(u.mouth?this.clear(u.mouth,eye):this.clear(src,eye));
        if(u.visible)this.alert(u,eye,true);
      }
      if(!u.goal&&u.state==='idle')continue;
      if(t<u.stun)continue;
      if(u.windup&&t>=u.windup){
        u.windup=0;this.attack(u);u.attackEnd=t+.26;
        if(!u.hp)continue;
      }
      if(!u.goal||t>=u.until){
        u.state='idle';u.goal=null;this.animate(u,a.idle);continue;
      }
      const dir=Math.atan2(u.goal[1]-a.pos[1],u.goal[0]-a.pos[0]);
      a.angles[1]+=clamp(angleDiff(dir,a.angles[1]),-dt*6,dt*6);
      if(u.windup||u.attackEnd>t)continue;
      const bite=u.attack==='bite',canHit=u.visible&&(!bite||d<66+u.r)&&Math.abs(angleDiff(dir,a.angles[1]))<.5;
      if(t>=u.shotAt&&canHit){
        u.state='attack';u.windup=t+(bite?.28:u.attack==='rocket'?.63:.38);u.shotAt=t+u.delay;
        this.animate(u,u.strike||a.react,false,true);continue;
      }
      let walk=false;
      if(u.speed&&a.run){
        let moveAngle=dir;
        if(u.visible&&!bite&&d<345)moveAngle+=d<139?Math.PI:u.flank*1.41;
        const needMove=u.visible?(bite?d>u.r+48:d>345||d<139||t>u.shotAt-.39):dist(u.goal,a.pos)>62;
        if(needMove)walk=this.walk(u,moveAngle,Math.min(.05,dt)*u.speed*(u.slow>t?.36:1));
      }
      u.state=walk?u.visible?'pursue':'search':'watch';
      this.animate(u,walk?a.run:a.idle);
    }
  }
}
root.Opposition=Opposition;
})(globalThis);
