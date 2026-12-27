// Encounter controllers. The General's cannon, friendly gunner and win relay
// are separate objectives. Only a tank shell can break the cannon.
(function(root){
'use strict';
const {lift,delta,dist,lerp,clamp}=PlayerHulls;
const names={endboss:'General’s war drone',tubequeen:'Tube Queen',beakbirther:'Beak Birther',renesaur:'Renesaur',human_chopper:'Attack helicopter'};
const clip=(a,name)=>a.model.sequences.find(x=>x.name===name);
const rad=Math.PI/180;
class BossDirector{
  constructor(g){
    this.g=g;this.s=g.s;this.j=g.j;
    this.bosses=g.foes.units.filter(u=>names[u.k]);
    this.general=this.bosses.find(u=>u.k==='endboss');
    this.drone=this.s.actors.get(121);
    this.phase='cannon';this.cannon=650;this.droneHP=400;this.shot=0;this.wave=0;this.nextWave=0;
    this.used=false;this.focus=null;this.lure=false;this.gunLine=0;this.warnAt=0;
    for(const u of this.bosses){
      u.boss=names[u.k];u.cycle=0;u.home=u.a.pos.slice();
      if(u.k==='tubequeen')u.death=clip(u.a,'falling');
      if(u.k==='human_chopper'){
        u.death=clip(u.a,'missle#crashing');
        u.node=this.corner(u.a.e.p.target);
      }
    }
  }
  get locked(){return !!this.general&&this.phase!=='won';}
  get goal(){
    if(!this.general)return '';
    if(this.phase==='won')return 'War drone destroyed · E to continue';
    if(this.phase==='defend')return 'Protect the heavy drone from the Beaks';
    if(this.phase==='lure')return 'Lead the General north to the heavy drone · G for guidance';
    return this.g.vehicle.active?'Hit the Kata-cannon with tank shells':'Reach the tank in the south garage · E to board';
  }
  save(){
    return {phase:this.phase,cannon:this.cannon,droneHP:this.droneHP,wave:this.wave,used:this.used,
      patrols:this.bosses.filter(u=>u.node).map(u=>[u.id,u.node.id]),
      nextWave:this.nextWave-this.s.t,shot:this.shot-this.s.t,watch:this.watch,wonAt:(this.wonAt||0)-this.s.t};
  }
  restore(v){
    if(!v)return;
    Object.assign(this,v);this.nextWave+=this.s.t;this.shot+=this.s.t;this.wonAt+=this.s.t;
    for(const [id,node] of v.patrols||[])this.g.foes.ids.get(id).node=this.s.all[node];
    if(this.general&&this.phase!=='cannon')this.stageDrone();
  }
  face(q){
    const b=this.j.body,v=delta(q,this.g.eye());
    b.yaw=Math.atan2(-v[0],v[1])/rad;b.pitch=clamp(Math.atan2(-v[2],Math.hypot(v[0],v[1]))/rad,-78,78);
    this.j.manual=1;
  }
  script(u,anim,e){
    if(u.k==='human_chopper'){
      u.node=this.corner(this.s.target(e))||u.node;
      return;
    }
    if(u.k!=='renesaur'||!anim)return;
    if(anim.name==='liftroar')this.s.sound('renesaur/ren_roar1.wav',e);
    if(!/bit/.test(anim.name))return;
    u.windup=this.s.t+Math.min(1.2,anim.duration*.55);
    this.s.schedule(u.windup-this.s.t,()=>{
      u.windup=0;
      if(dist(this.j.body.p,e.pos)<278)this.g.damage(41,u);
      this.g.spark(e.pos,'#ffca78',.37,65);
    });
  }
  trigger(u,source){
    if(u.k==='tubequeen'&&u.hp&&source?.p.targetname?.startsWith('claw')){
      const offset=source.p.targetname.slice(4);
      this.s.play(u.a,clip(u.a,'clawattack'+(offset==='center'?'':offset)));
      u.attackEnd=this.s.t+.82;
      this.s.schedule(.42,()=>{if(u.hp&&dist(this.j.body.p,source.pos)<185)this.g.damage(30,u);});
    }
  }
  corner(name){return this.s.named(name).find(e=>e.c==='path_corner');}
  fly(u,dt){
    const n=u.node;if(!n?.pos)return;
    const a=u.a,d=dist(a.pos,n.pos),v=delta(n.pos,a.pos);
    const k=Math.min(1,dt*(+n.p.speed||285)/Math.max(.01,d));
    a.pos=lerp(a.pos,n.pos,k);
    if(!u.visible&&Math.hypot(v[0],v[1])>5){
      const turn=Math.atan2(v[1],v[0])-a.angles[1];
      a.angles[1]+=clamp(Math.atan2(Math.sin(turn),Math.cos(turn)),-dt*2,dt*2);
    }
    if(k>=1){this.s.signal(n,0,['On pass']);u.node=this.corner(this.s.target(n));}
  }
  // Some queens hang through the ceiling. Trace to the exposed underside
  // so the attack starts on the visible surface of the creature.
  mouth(u,eye){
    const g=this.g;
    for(const h of [.48,.24,.12,.7]){
      const dir=g.direction(eye,g.foes.center(u,h)),hit=g.trace(eye,dir,u.range);
      if(hit.unit===u)return hit.p.map((x,i)=>x-dir[i]*2);
    }
    return null;
  }
  attack(u,src,aim){
    const g=this.g,s=this.s;
    if(u.k==='human_chopper'&&u.cycle++%2===0){
      for(const x of [-50,0,50])g.launch(src,g.direction(src,[aim[0]+x,aim[1],aim[2]]),460,23,99,'#ff9143',false,0,u);
      s.sound('weapons/dml_fire.wav',u.a.e);return true;
    }
    if(!['tubequeen','beakbirther'].includes(u.k))return false;
    const enraged=u.hp<u.max*.5;
    u.cycle++;
    const count=enraged?5:3;
    if(u.k==='beakbirther'){
      this.s.play(u.a,clip(u.a,'roar'));
      const maker=s.all.find(e=>e.c==='monstermaker'&&e.p.monstertype==='monster_beak'&&dist(e.pos,u.a.pos)<340);
      if(maker&&s.actors.get(maker.id)?.hidden&&u.cycle%2===1)s.fire(maker);
    }else if(dist(this.j.body.p,u.a.pos)<280){
      this.s.play(u.a,clip(u.a,'clawattack'));g.damage(29,u);return true;
    }
    for(let i=0;i<count;i++){
      const theta=(i-(count-1)/2)*.142,[x,y,z]=g.direction(src,aim);
      g.launch(src,[x*Math.cos(theta)-y*Math.sin(theta),x*Math.sin(theta)+y*Math.cos(theta),z],enraged?498:369,u.power,52,'#c3f760',false,0,u);
    }
    u.delay=enraged?1.17:2.08;return true;
  }
  allow(u,damage,kind){
    const {g,s}=this;
    if(u.k==='renesaur')return false;
    if(u.k.startsWith('hologram')){
      const e=u.a.e;
      if(e.c==='hologram_damage'){
        const code=g.slot===1?[0,3,2,1][g.mode]:kind==='mix'?7:kind==='acid'?5:kind==='slow'?6:kind==='smoke'?8:4;
        if(+e.p.damagetype!==code){s.signal(e,0,['On failure']);return false;}
      }
      return true;
    }
    if(u!==this.general||kind==='drone')return true;
    if(this.phase==='cannon'&&kind==='shell'){
      this.cannon=Math.max(0,this.cannon-Math.round(damage));
      g.hitUntil=s.t+.22;g.hitColor='#ffd066';
      this.g.spark(g.foes.center(u,.7),'#ff934f',.4,125);
      if(!this.cannon){
        this.phase='lure';this.used=false;s.signal(u.a.e,0,['Target']);
        g.say('encounter','Kata-cannon destroyed',u.a.e,'Phase 2');
        this.stageDrone();this.j.guide(false);this.watch=false;
        g.checkpointNow();
      }
    }else if(s.t>this.warnAt){
      g.say('event',this.goal,null,'Armored target');this.warnAt=s.t+3;
    }
    return false;
  }
  stageDrone(){
    const s=this.s,a=this.drone;
    if(!a)return;
    a.script=a.travel=null;
    a.pos=s.all[400].pos.slice();a.angles[1]=0;s.hide(a.e,false);
    s.play(a,clip(a,'powerup')||a.idle);
    for(const i of [397,398,400])s.disabled.add(i);
  }
  victory(){
    this.phase='won';this.wonAt=this.s.t;
    this.g.say('end','The General’s war drone fell',null,'Extraction ready');
    this.j.guide(false);
  }
  // Keep the finale on the arena side of its remote exit until the drone wins.
  guide(){
    if(!this.locked)return false;
    const v=this.g.vehicle,j=this.j;
    if(this.phase!=='cannon'){this.lure=!this.lure;return true;}
    if(!v.active&&j.step>=11){
      if(v.near()){v.use();return true;}
      const w=this.s.world,q=w.spawn(lift(v.p,82));
      Object.assign(j.body,q);this.face(v.p);return true;
    }
    if(v.active&&this.watch){
      this.face(this.g.foes.center(this.general,.62));return true;
    }
    return false;
  }
  finale(dt){
    const u=this.general,g=this.g,s=this.s,t=s.t,v=g.vehicle,b=this.j.body,a=u.a,friend=this.drone;
    if(!u.hp||this.phase==='won'){
      if(t-this.wonAt>=8&&!this.j.finished)g.story.finish();
      return;
    }
    const eye=g.eye(),mid=g.foes.center(u,.62);
    if(this.j.guided&&this.phase==='cannon'){
      if(!v.active&&this.j.step>=11&&v.near()){
        v.use();g.say('use','Tank boarded',null,'G to reach firing position');return;
      }
      if(this.j.progress>=this.j.lengths[108]){
        this.j.guide(false);
        if(v.active){
          this.j.step=this.j.route.stops.findIndex(x=>x.ids.includes(u.id));
          this.j.next=this.j.step+1;
          this.watch=true;this.face(mid);
          g.say('encounter','Kata-cannon in range',null,'Fire the main gun');
        }else this.guide();
      }
    }
    if(this.j.finished&&this.locked){
      this.j.finished=false;this.j.step=15;this.j.next=16;this.j.progress=this.j.lengths[108];
      this.guide();
    }
    const to=delta(b.p,a.pos),d=dist(eye,mid);
    const seen=d<2200&&g.foes.clear(mid,eye);
    u.visible=seen;
    if(seen||this.phase!=='cannon'){
      a.angles[1]=Math.atan2(to[1],to[0]);
      if(t>=u.attackEnd&&a.seq!==a.idle)s.play(a,a.idle,true);
    }
    if(this.phase==='cannon'){
      if(seen&&t>=this.shot&&d>185){
        this.shot=t+3.5;u.attackEnd=t+1.6;
        s.play(a,clip(a,'katacannon'));
        const end=eye.slice();g.line(mid,end,'#ff7b44',.72,2);
        s.schedule(.8,()=>{
          if(!u.hp||this.phase!=='cannon')return;
          s.sound('endboss/kata_cannon1.wav',a.e);
          g.launch(mid,g.direction(mid,end),510,58,155,'#ff9165',false,0,u);
        });
      }
      return;
    }
    if(this.phase==='lure'){
      const waypoint=[320,-470,-158];
      if(this.lure){
        const q=[324,-487,-122],here=b.p;
        const route=here[1]<-2020&&here[0]<170?[290,-2200,-122]:q;
        b.p=lerp(here,route,Math.min(1,dt*242/Math.max(1,dist(here,route))));
        if(v.active){v.p=b.p.slice();v.angle=Math.PI/2;}
        this.face(mid);
        if(dist(b.p,q)<10)this.lure=false;
      }
      if(b.p[1]>a.pos[1]-90&&b.p[0]>-530&&dist(a.pos,waypoint)>12){
        a.pos=lerp(a.pos,waypoint,Math.min(1,dt*139/dist(a.pos,waypoint)));
        g.foes.animate(u,clip(a,'walk'));a.angles[1]=Math.PI/2;
      }
      if(a.pos[1]>-640&&b.p[1]>-920){
        this.phase='defend';this.lure=false;this.shot=t+2;this.nextWave=t;
        this.face(lift(friend.pos,85));g.say('encounter','Defend the heavy drone',friend.e,'Phase 3');
      }
      return;
    }
    const src=lift(friend.pos,105);
    if(t>=this.nextWave&&this.wave<5){
      const e=s.all[[285,291,299,484,492][this.wave++]];
      s.fire(e);this.nextWave=t+2.65;
    }
    for(const x of g.foes.units)if(x.k==='beak'&&x.hp&&!x.a.hidden){
      const d=dist(x.a.pos,friend.pos);
      if(d>92){
        x.a.pos=lerp(x.a.pos,friend.pos,Math.min(1,dt*106/d));
        const v=delta(friend.pos,x.a.pos);x.a.angles[1]=Math.atan2(v[1],v[0]);
        g.foes.animate(x,x.a.run);
      }else if(t>=(x.raid||0)){
        x.raid=t+1.1;s.play(x.a,x.strike);
        this.droneHP=Math.max(0,this.droneHP-21);g.spark(src,'#ff8833',.22,34);
      }
    }
    if(!this.droneHP){
      if(g.invincible){this.droneHP=400;g.say('pickup','Heavy drone restored');}
      else{
        s.signal(friend.e,0,['Condition']);g.invincibleUntil=0;g.damage(9999);g.cause='Heavy drone destroyed';return;
      }
    }
    if(t>=this.shot){
      this.shot=t+2.35;s.play(friend,clip(friend,'firegunright'));
      g.line(src,mid,'#65eaff',.52,9);s.sound('weapons/electro4.wav',friend.e);
      g.spark(mid,'#ffa454',.5,87);g.foes.hurt(u,154,false,'drone');
      if(u.hp){s.play(a,clip(a,'rockets'));u.attackEnd=t+1;
        if(seen)g.launch(mid,g.direction(mid,eye),385,28,100,'#ff7146',false,0,u);}
    }
  }
  tick(dt){
    const g=this.g,s=this.s;
    if(this.general)this.finale(dt);
    this.focus=null;
    for(const u of this.bosses){
      if(!u.hp||u.a.hidden)continue;
      if(u.k==='human_chopper'&&!u.a.script)this.fly(u,dt);
      if(u===this.general||u.visible||u.k==='renesaur'&&dist(u.a.pos,this.j.body.p)<920)this.focus=u;
    }
  }
}
root.BossDirector=BossDirector;
})(globalThis);
