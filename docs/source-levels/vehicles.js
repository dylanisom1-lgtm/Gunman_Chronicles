// Bind the three vehicle brushes to their compiled origins. The west6 maps
// have spare geometry outside the level for a tank carried over a landmark.
(function(root){
'use strict';
const {lift,dist,delta,clamp,inBox}=PlayerHulls;
const {compose,transform}=Studio,rad=Math.PI/180;
const place=(origin,p,yaw,pitch=0)=>compose(transform(p,[0,pitch,yaw]),transform(origin.map(x=>-x),[0,0,0]));
const yaw=e=>+(e.p.angles||'0 0 0').split(' ')[1]*rad||0;
const entry={west6a:0,west6b:90,west6c:-90,west6d:0,west6e:90};
class MotorPool{
  constructor(g,carry){
    this.g=g;this.j=g.j;this.s=g.s;
    const list=this.s.all,base=list.find(e=>e.c==='vehicle_tank_body'),id=this.s.scene.record.id;
    this.parts=list.filter(e=>e.c.startsWith('vehicle_tank_'));
    this.controller=list.find(e=>e.c==='vehicle_tank');
    this.flags=+this.controller?.p.spawnflags||0;
    this.triggers=list.filter(e=>/^trigger_tank/.test(e.c));
    this.emplacements=list.filter(e=>e.c==='func_tankcontrols');
    this.turrets=list.filter(e=>e.c==='func_tank'&&!(+e.p.spawnflags&32)).map(e=>({e,on:!!(+e.p.spawnflags&1),next:1}));
    this.active=false;this.speed=0;this.fireAt=0;this.mgAt=0;this.spent=new Set();this.fuel=100;
    if(!base)return;
    this.base=base;
    this.angle=this.controller?yaw(this.controller):entry[id]*rad;
    const b=this.j.body;
    this.p=this.controller?base.origin.slice():b.p.slice();
    this.aim=this.angle;this.pitch=0;
    if(!this.controller)this.fuel=carry?.fuel??100;
    this.place();
    if(!this.controller&&carry?.aboard&&this.j.step===0)this.enter(null,true);
    else if(!this.controller){
      this.pass(false);
      Object.assign(b,this.s.world.spawn(lift(this.p,90)));
    }
  }
  save(){
    return {p:this.p?.slice(),angle:this.angle,aim:this.aim,pitch:this.pitch,aboard:this.active,gun:this.gun?.id,park:this.park?.slice(),
      fuel:this.fuel,mg:this.mg,spent:[...this.spent],turrets:this.turrets.map(x=>x.on)};
  }
  restore(v){
    if(!v)return;
    this.active=false;this.spent=new Set(v.spent);
    this.turrets.forEach((x,i)=>x.on=v.turrets[i]);
    if(v.p&&this.base){
      Object.assign(this,{p:v.p.slice(),angle:v.angle,aim:v.aim,pitch:v.pitch,fuel:v.fuel,mg:v.mg});
      this.place();this.pass(false);
    }
    if(v.aboard)this.enter(this.s.all[v.gun],true);
    if(v.park)this.park=v.park.slice();
  }
  pass(value){
    for(const e of this.parts)this.s.objects.get(e.id).pass=value;
  }
  place(){
    if(!this.base)return;
    for(const e of this.parts){
      const p=lift(this.p,e.origin[2]-this.base.origin[2]);
      this.s.matrix(this.s.objects.get(e.id),place(e.origin,p,e===this.base?this.angle:this.aim,e.c.endsWith('barrel')?this.pitch:0));
    }
  }
  near(){
    const p=this.j.body.p;
    if(this.active)return null;
    if(this.p&&Math.abs(p[2]-this.p[2])<151&&dist(p,this.p)<213){
      const tr=this.s.world.trace(p,lift(this.p,52),0);
      if(!tr.e||this.parts.includes(tr.e))return 'tank';
    }
    for(const e of this.emplacements)if(inBox(p,e.box,55,68)){
      const gun=this.s.named(e.p.target).find(t=>t.model>0&&!this.s.objects.get(t.id).hidden);
      if(gun)return gun;
    }
  }
  prompt(){
    if(this.active)return this.gun?'Leave mounted gun':!this.fuel&&this.g.gas?'Refuel tank':'Exit tank';
    const item=this.near();
    if(item)return item==='tank'?'Enter tank':'Mount gun';
  }
  use(){
    if(this.active){
      if(!this.fuel&&this.g.gas){this.refuel();return true;}
      this.exit();return true;
    }
    const item=this.near();
    if(!item)return false;
    this.enter(item==='tank'?null:item);return true;
  }
  refuel(){
    if(this.fuel||!this.g.gas)return;
    this.g.gas--;this.fuel=100;this.g.say('pickup','Fuel tank filled');
  }
  enter(gun,quiet=false){
    if(this.active||!gun&&!this.base)return;
    const g=this.g,b=this.j.body;
    this.gun=gun;this.active=true;
    this.j.guide(false);this.speed=0;
    g.held=g.tap=false;g.reloadAt=0;g.chargeAt=null;
    if(gun){
      this.park=b.p.slice();this.s.objects.get(gun.id).pass=true;
      b.p=lift(gun.origin,8);
    }else{
      this.pass(true);
      if(!this.s.world.free(this.p,1)){
        const start=this.s.world.spawn(this.p);
        if(!start.fly)this.p=start.p;
      }
      b.p=this.p.slice();this.refuel();this.place();
    }
    Object.assign(b,{h:1,fly:false,ground:null,vz:0,eye:gun?28:81});
    if(!quiet){
      b.yaw=(gun?yaw(gun):this.aim)/rad-90;b.pitch=gun?0:5;
      if(this.controller)this.s.fire(this.controller);
      g.audio('tank/tank-on');
      g.say('use',gun?'Gun mounted':'Tank crewed',gun||this.controller,'Space to dismount');
    }
  }
  exit(){
    if(!this.active)return;
    const b=this.j.body,g=this.g;
    this.j.guide(false);
    if(this.gun){
      this.s.objects.get(this.gun.id).pass=false;
      Object.assign(b,this.s.world.spawn(this.park));this.gun=null;
    }else{
      this.pass(false);
      const q=this.s.world.spawn(lift(this.p,92));
      if(q.fly){this.pass(true);g.say('event','Move to open ground to exit');return;}
      Object.assign(b,q);b.vz=148;b.jumped=true;
    }
    this.active=false;this.speed=0;b.eye=28;g.audio('tank/tank-off');g.draw();
    g.held=g.tap=false;
  }
  alternate(){if(!this.gun&&!(this.flags&3))this.mg=!this.mg;}
  get automatic(){return !!(this.gun||this.mg||this.flags&1);}
  shoot(machine=this.automatic){
    const s=this.s,t=s.t,g=this.g;
    if(machine&&this.flags&2||!machine&&this.flags&1)return;
    if(machine?t<this.mgAt:t<this.fireAt)return;
    const from=g.eye(),dir=g.forward(machine?.018:0);
    g.foes.hear(from,1800);g.flash=1;g.lastFire=t;
    if(machine){
      const gun=this.gun;
      this.mgAt=t+1/(+gun?.p.firerate||13);
      const power=gun?+gun.p.bullet_damage||44:24,hit=g.trace(from,dir,4300);
      g.line(from,hit.p,gun?.c==='func_tanklaserrust'?'#81eaff':'#ffbc63',.075,2,true);
      if(hit.unit)g.foes.hurt(hit.unit,power,hit.head,'turret');
      else if(hit.e)g.wallHit(hit.e,power);
      g.spark(hit.p);s.sound('weapons/hks2.wav');
      if(gun)s.signal(gun);
    }else{
      this.fireAt=t+1.3;
      const shell=g.launch(from,dir,1480,285,205,'#ffb36b');shell.kind='shell';
      g.audio('tank/tank_boom');g.kick=1;
    }
  }
  hit(p){
    for(const e of this.triggers)if(e.c==='trigger_tankshell'&&inBox(p,e.box,132,132)&&!this.spent.has(e.id)){
      this.spent.add(e.id);this.s.fire(e);this.g.say('event','Shell impact',e,BSP.pretty(e.p.target));
    }
  }
  drive(dt,keys){
    const b=this.j.body,w=this.s.world;
    if(keys.has('Space')){this.exit();return;}
    if(this.gun)return;
    const sign=+keys.has('KeyW')-keys.has('KeyS'),turn=+keys.has('KeyA')-keys.has('KeyD');
    const goal=this.fuel?sign*(sign<0?155:keys.has('ShiftLeft')?370:258):0;
    this.speed+=clamp(goal-this.speed,-dt*395,dt*286);
    this.angle+=turn*dt*1.32;
    const c=Math.cos(this.angle),s=Math.sin(this.angle),d=this.speed*dt;
    let blocked=false;
    if(d)for(const width of [-53,0,53]){
      const start=[b.p[0]-s*width,b.p[1]+c*width,b.p[2]+22];
      const end=[start[0]+c*(Math.sign(d)*90+d),start[1]+s*(Math.sign(d)*90+d),start[2]];
      const hit=w.trace(start,end,3);
      if(!hit.e||hit.inside||hit.n?.[2]>.55)continue;
      if(hit.e.c==='func_breakable'&&!(+hit.e.p.spawnflags&1))this.s.fire(hit.e);
      else if(!this.triggers.some(e=>e.c==='trigger_tank'&&inBox(end,e.box,110,88)))blocked=true;
    }
    if(blocked)this.speed=0;
    const intended=b.yaw;
    b.yaw=this.angle/rad-90;
    const controls=new Set();
    if(this.speed)controls.add(this.speed>0?'KeyW':'KeyS');
    const before=b.p;
    w.move(b,controls,dt,Math.abs(this.speed));
    b.yaw=intended;this.p=b.p.slice();
    this.fuel=Math.max(0,this.fuel-dist(before,b.p)*.0015);
    if(this.speed)for(const u of this.g.foes.units){
      if(!u.hp||u.a.hidden||u.r>65||dist(u.a.pos,b.p)>122)continue;
      this.g.foes.hurt(u,Math.abs(this.speed)*dt*2,false,'ram');
    }
  }
  tick(dt,keys){
    const b=this.j.body,s=this.s,g=this.g;
    if(!this.active&&this.controller&&this.j.guided&&this.j.route.stops[this.j.step]?.ids.includes(this.controller.id)&&this.near()){
      this.enter(null);
      g.say('use','Tank boarded',this.controller,'Drive or press G to follow the route');
    }
    for(const x of this.turrets){
      const {e}=x;
      if(!x.on||x.next>s.t||s.objects.get(e.id).hidden)continue;
      x.next=s.t+.15;
      const d=dist(e.origin,b.p),dir=g.direction(e.origin,b.p),theta=Math.atan2(dir[1],dir[0])-yaw(e);
      if(d>(+e.p.maxrange||1700)||d<+e.p.minrange||Math.abs(Math.atan2(Math.sin(theta),Math.cos(theta)))>(+e.p.yawrange||90)*rad)continue;
      const hit=s.world.trace(e.origin,b.p,0,e);
      if(hit.e)continue;
      x.next=s.t+Math.max(.16,2/(+e.p.firerate||6));
      g.line(e.origin,b.p,'#ff8d56',.12,2);s.sound('weapons/hks1.wav',e);
      if(Math.random()<.52)g.damage(+e.p.bullet_damage||12);
    }
    if(!this.active)return;
    if(this.gun){
      const e=this.gun;
      this.s.matrix(this.s.objects.get(e.id),place(e.origin,e.origin,(b.yaw+90)*rad-yaw(e),b.pitch*rad));return;
    }
    if(this.j.guided){
      const v=delta(b.p,this.p);
      if(Math.hypot(v[0],v[1])>.1)this.angle=Math.atan2(v[1],v[0]);
      this.p=b.p.slice();
    }
    this.aim=(b.yaw+90)*rad;this.pitch=clamp(b.pitch*rad,-.58,.38);
    this.place();b.eye=81;
    if(keys.has('KeyC')||keys.has('ControlLeft'))this.shoot(true);
    for(const e of this.triggers)if(!this.spent.has(e.id)&&e.c!=='trigger_tankshell'&&inBox(this.p,e.box,118,80)){
      this.spent.add(e.id);s.fire(e);
      if(e.c==='trigger_tankoutofgas'){
        this.fuel=0;this.refuel();if(!this.fuel)g.say('event','Out of fuel',e,'Space to dismount');
      }
    }
  }
}
root.MotorPool=MotorPool;
})(globalThis);
