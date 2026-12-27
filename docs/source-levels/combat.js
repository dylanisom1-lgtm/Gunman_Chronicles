// Atlas combat runs use their own damage, timing, team and inventory rules.
(function(root){
'use strict';
const {dist,lift,lerp,delta,clamp}=PlayerHulls;
const rad=Math.PI/180;
const add=(p,d,k)=>[p[0]+k*d[0],p[1]+k*d[1],p[2]+k*d[2]];
const unit=d=>{const n=Math.hypot(...d)||1;return d.map(x=>x/n);};
const weapons=[
  {name:'Hands',file:'hands',size:0,stock:0,load:0,draw:'ready',color:'#ffdc95'},
  {name:'Gauss pistol',file:'guasspistol',size:18,stock:90,load:1.05,draw:'draw',color:'#89d9ff'},
  {name:'Shotgun',file:'shotgun',size:8,stock:32,load:1.48,draw:'draw',color:'#ffbb68'},
  {name:'Mecha gun',file:'mechagun',size:65,stock:195,load:1.9,draw:'arming',color:'#ffbf67'},
  {name:'Beam gun',file:'beam',size:55,stock:165,load:1.42,draw:'arm',color:'#64e5fd'},
  {name:'Chemical gun',file:'chemgun',size:10,stock:30,load:1.5,draw:'draw',color:'#b3f865'},
  {name:'DML',file:'dml',size:2,stock:12,load:1.65,draw:'draw',color:'#ff9659'},
  {name:'Grenade',file:'grenade',size:1,stock:6,load:.82,draw:'takeout',color:'#ffba69'}
];
weapons.forEach((w,i)=>{w.modes=Workbench.rows[i][0].slice(1);});
const ammo={ammo_gaussclip:1,ammo_buckshot:2,ammo_minigunclip:3,ammo_beamgunclip:4,ammo_chemical:5,ammo_dmlclip:6,ammo_dmlsingle:6,
  weapon_gausspistol:1,weapon_shotgun:2,weapon_minigun:3,weapon_beamgun:4,weapon_spchemicalgun:5,weapon_dml:6};
const storage='gunman.atlas.run.v1';
const initial=()=>({hp:100,armor:50,kills:0,score:0,slot:1,difficulty:1,invincible:false,gas:0,bag:weapons.map(w=>({rounds:w.size,stock:w.stock,mode:0}))});
class Fight {
  constructor(j,carry=null){
    this.j=j;this.s=j.sim;this.s.fight=this;this.s.body=j.body;
    this.taken=new Set();this.effects=[];this.missiles=[];this.wallHealth=new Map();
    this.init=carry?.kit||initial();Object.assign(this,structuredClone(this.init));
    if(carry?.difficulty!=null)this.difficulty=carry.difficulty;
    this.foes=new Opposition(this);
    this.invincible=!!(carry?.invincible??this.invincible);
    this.smoke=[];this.heat=0;this.chargeAt=null;
    this.vehicle=new MotorPool(this,carry?.vehicle);
    this.bosses=new BossDirector(this);
    this.story=new CampaignDirector(this);
    this.lastFire=-10;this.nextFire=0;this.reloadAt=0;this.equipAt=0;this.kick=0;this.flash=0;
    this.pain=0;this.damageYaw=0;this.hitUntil=0;this.walkCycle=0;this.motion=0;
    this.held=false;this.tap=false;this.dead=false;this.ready=false;this.hazardAt=0;this.inventoryAt=0;
    this.guidePaused=false;this.sequence='';this.seqAt=0;
    this.pickups=this.s.all.filter(e=>e.type==='pickup'&&e.pos&&!e.box);
    this.checkpoint=carry?.snapshot||this.snapshot();
    if(carry?.snapshot)this.restore(carry.snapshot);
    this.draw();
  }
  get w(){return weapons[this.slot];}
  get cell(){return this.bag[this.slot];}
  get mode(){return this.cell.mode;}
  get scoped(){return !this.vehicle.active&&this.slot===1&&this.mode===1&&!this.reloadAt;}
  get reserve(){return this.bag[this.slot===7?6:this.slot];}
  toggleGod(){
    this.invincible=!this.invincible;
    this.checkpoint.kit.invincible=this.invincible;
    this.pain=0;
    this.say('pickup',this.invincible?'Invincibility on':'Invincibility off',null,'Player protection');
  }
  say(...args){this.s.say(...args);}
  audio(name){this.s.audio(name.includes('/')?name+'.wav':'weapons/'+name+'.wav',false);}
  eye(){const b=this.j.body;return lift(b.p,b.eye??(b.h===3?12:28));}
  direction(a,b){return unit(delta(b,a));}
  forward(spread=0){
    const b=this.j.body,y=b.yaw*rad+(Math.random()-.5)*spread,p=b.pitch*rad+(Math.random()-.5)*spread;
    return [-Math.sin(y)*Math.cos(p),Math.cos(y)*Math.cos(p),-Math.sin(p)];
  }
  kit(){return structuredClone({bag:this.bag,slot:this.slot,hp:this.hp,armor:this.armor,kills:this.kills,score:this.score,difficulty:this.difficulty,invincible:this.invincible,gas:this.gas,globals:this.globals});}
  snapshot(){
    const s=this.s,b=this.j.body,objects=[],actors=[];
    for(const o of s.objects.values())if(o.hidden||o.open||o.e.c==='func_wall_toggle')objects.push([o.e.id,!!o.hidden,!!o.open]);
    for(const u of this.foes.units)if(!u.hp||!u.a.hidden)actors.push([u.id,u.hp,u.a.pos.slice(),u.a.angles.slice(),u.lives]);
    return {version:1,level:s.scene.record.id,done:this.j.finished,route:this.j.route.key,step:this.j.step,progress:this.j.progress,next:this.j.next,
      kit:this.kit(),vehicle:this.vehicle.save(),story:this.story.save(),bosses:this.bosses.save(),
      walls:[...this.wallHealth],p:b.p.slice(),yaw:b.yaw,pitch:b.pitch,h:b.h,fly:b.fly,objects,actors,taken:[...this.taken],
      fired:[...s.fired.keys()].filter(id=>/^trigger_(once|autosave)$|^func_breakable$/.test(s.all[id].c)),
      lights:[...s.scene.lighting.groups].map(([key,g])=>[key,g.on])};
  }
  persist(){
    try{localStorage.setItem(storage,JSON.stringify(this.checkpoint));return true;}catch{return false;}
  }
  static saved(){
    try{
      const v=JSON.parse(localStorage.getItem(storage));
      if(v?.version===1&&Number.isInteger(v.step)&&v.kit?.bag?.length===weapons.length&&v.p?.length===3&&v.p.every(Number.isFinite)
        &&window.WALKTHROUGHS[v.level]?.some(r=>r.key===v.route&&r.stops[v.step]))return v;
    }catch{}
    return null;
  }
  checkpointNow(){
    if(this.dead)return;
    this.checkpoint=this.snapshot();
    this.say('save',this.persist()?'Checkpoint saved':'Checkpoint in memory',null,this.j.route.key);
  }
  restore(v){
    const s=this.s,j=this.j;
    Object.assign(this,structuredClone(v.kit));
    this.taken=new Set(v.taken);
    for(const id of this.taken)s.hide(s.all[id],true);
    for(const [id,hide,open] of v.objects){
      const o=s.objects.get(id);if(!o)continue;
      s.hide(o.e,hide);
      if(open&&/^func_(door|rot_button|button)/.test(o.e.c)){
        s.moveBrush(o.e,true);o.f=1;s.moving.delete(o);s.matrix(o,o.motion.at(1));
      }
    }
    for(const [id,hp,pos,angles,lives] of v.actors){
      const u=this.foes.ids.get(id);if(!u)continue;
      u.hp=hp;u.lives=lives;u.a.pos=pos.slice();u.a.angles=angles.slice();
      s.hide(u.a.e,!hp);
    }
    for(const id of v.fired)s.fired.set(id,-1);
    for(const [id,on] of v.lights){const group=s.scene.lighting.groups.get(id);if(group)group.on=on;}
    Object.assign(j.body,{p:v.p.slice(),yaw:v.yaw,pitch:v.pitch,h:v.h,fly:v.fly,vz:0});
    if(!v.vehicle?.aboard&&!j.body.fly&&!j.scene&&!j.tram&&!s.world.free(j.body.p,j.body.h))Object.assign(j.body,s.world.spawn(j.body.p));
    j.progress=v.progress;j.next=v.next;j.step=v.step;
    j.finished=j.next>=j.at.length;
    if(v.story?.started&&j.scene&&!v.done)j.finished=false;
    this.wallHealth=new Map(v.walls||[]);
    this.vehicle.restore(v.vehicle);this.bosses.restore(v.bosses);this.story.restore(v.story);
    j.moveCar();
  }
  animate(seq,span=.4){
    this.sequence=seq;this.seqAt=this.s.t;this.seqSpan=span;
  }
  draw(){
    this.equipAt=this.s.t+.33;
    this.animate(this.slot===0&&this.mode?'knifedraw':this.slot===1&&this.mode===1?'sniperdraw':this.w.draw,.33);
  }
  equip(n){
    if(this.dead||this.vehicle.active||!Number.isInteger(n)||!weapons[n]||this.slot===n)return;
    this.slot=n;this.chargeAt=null;this.charge=0;this.reloadAt=0;this.kick=0;this.held=this.tap=false;this.nextFire=this.s.t;this.draw();
  }
  switchMode(){
    if(this.dead||this.reloadAt)return;
    if(this.vehicle.active){this.vehicle.alternate();return;}
    Workbench.set(this,this.slot,0,(this.mode+1)%(Workbench.rows[this.slot][0].length-1));
    this.say('pickup',Workbench.label(this),null,this.w.name);
    this.audio('357_cock1');
  }
  reload(){
    if(this.dead||this.vehicle.active||this.reloadAt||!this.w.size||!this.reserve.stock||this.cell.rounds===this.w.size)return;
    this.chargeAt=null;
    this.reloadAt=this.s.t+this.w.load;
    this.animate(this.slot===6?'reloadboth':this.slot===7?'takeout':'reload',this.w.load);
    this.audio(this.slot===6?'dml_dualreload':this.slot===2?'shotgun_cock_heavy':'items/clipinsert1');
  }
  line(a,b,color,life=.1,width=1,player=false){
    this.effects.push({type:'line',p:a,q:b,color,life,at:this.s.t,width,player});
  }
  spark(p,color='#ffb065',life=.2,radius=10){
    this.effects.push({type:'spark',p,color,life,radius,at:this.s.t,seed:Math.random()*6});
  }
  trace(start,dir,range,extra=0){
    const wall=this.s.world.trace(start,add(start,dir,range),0),cap=range*wall.t;
    const hit=this.foes.trace(start,dir,cap,extra);
    if(hit.unit)return {...hit,p:add(start,dir,hit.distance)};
    return {p:wall.p,e:wall.e,n:wall.n,distance:cap};
  }
  damage(power,u=null){
    if(this.invincible||this.dead||this.s.t<this.invincibleUntil||this.j.scene&&!this.story.interludeEnd||this.j.tram)return;
    power=Math.max(1,Math.round(power*(this.vehicle.active?.26:1)*([.45,1,1.4][this.difficulty]||1)));
    const armor=Math.min(this.armor,Math.ceil(power*.6));
    this.armor-=armor;this.hp=Math.max(0,this.hp-(power-armor));
    if(this.pain<.16)this.audio('player/pl_pain2');
    this.pain=Math.min(.62,this.pain+.28);
    if(u){const v=delta(u.a.pos,this.j.body.p);this.damageYaw=Math.atan2(v[0],v[1]);}
    if(!this.hp){
      this.dead=true;this.held=this.tap=false;this.audio('player/pl_fallpain3');this.cause=u?BSP.pretty(u.k):'Environmental damage';
    }
  }
  wallHit(e,power){
    if(!e)return;
    if(e.c==='func_breakable'&&!(+e.p.spawnflags&1)){
      const left=(this.wallHealth.get(e.id)??(+e.p.health||14))-power;
      this.wallHealth.set(e.id,left);if(left<=0)this.s.fire(e);
    }else if(/^func_(button|rot_button)$/.test(e.c)&&+e.p.health>0)this.s.fire(e);
    else if(e.c==='func_tank'){
      const left=(this.wallHealth.get(e.id)??100)-power;
      this.wallHealth.set(e.id,left);
      if(left<=0){this.s.hide(e,true);this.s.signal(e);this.spark(e.pos,'#ffbc77',.6,60);}
    }
  }
  bullet(damage,range,spread,color,width=1,extra=0){
    const from=this.eye(),hit=this.trace(from,this.forward(spread),range,extra);
    this.story.bullet(from,hit.p);
    if(this.slot)this.line(from,hit.p,color,.074,width,true);
    if(hit.unit){
      this.foes.hurt(hit.unit,damage,hit.head);
      this.spark(hit.p,'#ffbb76',.19,8);
      if(this.slot===4&&this.mode===1)hit.unit.slow=this.s.t+1.2;
    }else if(hit.e){
      this.spark(hit.p,color,.16,6);this.wallHit(hit.e,damage);
    }
    return hit;
  }
  launch(p,dir,speed,power,radius,color,player=true,gravity=0,owner=null){
    const m={p:p.slice(),v:dir.map(x=>x*speed),power,radius,color,player,owner,gravity,at:this.s.t};
    this.missiles.push(m);return m;
  }
  explode(p,radius,power,player,color,source=null,kind=''){
    this.spark(p,color,.39,radius*.63);
    if(radius>=65)this.audio(['mix','smoke','slow','acid'].includes(kind)?'cg-fire':'explode1');
    const d=dist(p,this.j.body.p);
    if(radius>0&&d<radius+16&&this.foes.clear(p,this.j.body.p))
      this.damage(Math.max(1,Math.round(power*(1-d/(radius+16))*(player?.34:1))),source);
    if(!player)return;
    for(const u of this.foes.units){
      if(!u.hp||u.a.hidden)continue;
      const target=this.foes.center(u),d=Math.max(0,dist(p,target)-u.r);
      if(d>=radius||!this.foes.clear(p,target))continue;
      this.foes.hurt(u,Math.max(1,power*(1-.79*d/radius)),false,kind);
      if(kind==='acid')u.burn=this.s.t+3;
      if(kind==='slow')u.slow=this.s.t+4;
    }
    for(const e of this.s.controls)if(e.c==='func_breakable'&&!this.s.objects.get(e.id).hidden){
      const q=p.map((v,i)=>clamp(v,e.box[i],e.box[i+3]));
      if(dist(p,q)<radius){const tr=this.s.world.trace(p,q,0);if(!tr.e||tr.e===e)this.wallHit(e,power);}
    }
  }
  projectiles(dt){
    const active=this.missiles;this.missiles=[];
    for(const m of active)if(this.fly(m,dt))this.missiles.push(m);
  }
  fly(m,dt){
      const age=this.s.t-m.at;
      if(m.fuse&&age>=m.fuse||m.proximity&&age>.16&&Workbench.nearby(this,m,74)||m.beam&&age>.5&&Workbench.nearby(this,m,22)){
        Workbench.burst(this,m);return false;
      }
      if(age>(m.trip?90:7))return false;
      if(m.beam){this.line(m.p,m.beam,'#ff6941',.034,1);return true;}
      if(m.seek!=null)Workbench.steer(this,m,dt);
      const end=add(m.p,m.v,dt),length=dist(m.p,end);
      m.v[2]-=m.gravity*dt;
      const dir=this.direction(m.p,end);
      const h=m.player?this.trace(m.p,dir,length):this.s.world.trace(m.p,end,0);
      const next=h.p;
      const body=this.j.body;
      let playerHit=false;
      if(!m.player){
        const q=delta(body.p,m.p),t=clamp(q[0]*dir[0]+q[1]*dir[1]+q[2]*dir[2],0,dist(m.p,next));
        const r=delta(body.p,add(m.p,dir,t));
        playerHit=Math.hypot(r[0],r[1])<=18&&Math.abs(r[2])<(body.h===3?20:36);
      }
      this.line(m.p,next,m.color,.105,m.player?3:2);
      if(h.e&&m.trip&&h.n){
        m.p=add(next,h.n,2);m.beam=this.s.world.trace(m.p,add(m.p,h.n,780),0).p;
        this.audio('357_cock1');return true;
      }
      if(h.e&&m.bounce&&h.n&&Math.hypot(...h.n)>.5){
        const k=h.n.reduce((s,v,i)=>s+v*m.v[i],0);
        m.v=m.v.map((v,i)=>(v-2*k*h.n[i])*.58);m.p=add(next,h.n,.3);
        if(k<-90)this.s.sound('weapons/grenade_hit1.wav');return true;
      }
      m.p=next;
      if(h.unit||h.e||playerHit){
        if(!m.player&&playerHit){this.damage(m.power,m.owner);m.radius=0;}
        Workbench.burst(this,m);
        return false;
      }
      return true;
  }
  fire(){
    const t=this.s.t,w=this.w,m=this.mode,c=this.cell;
    if(this.dead||this.j.scene&&!this.story.interludeEnd||this.s.camera||this.reloadAt||t<this.equipAt||t<this.nextFire)return;
    if(this.vehicle.active){this.vehicle.shoot();return;}
    const v=Workbench.options(this),cost=Workbench.cost(this);
    if(this.slot&&c.rounds<cost){
      if(this.reserve.stock&&c.rounds<w.size){this.reload();return;}
      this.audio('dryfire');this.nextFire=t+.35;this.say('pickup',c.rounds?'Switch firing mode':'Out of ammunition',null,w.name);return;
    }
    if(this.slot===3&&this.overheated)return;
    if(this.slot===6&&m===2&&!Workbench.aim(this)){
      this.say('target','Center the sight on an enemy',null,'Target lock required');this.nextFire=t+.36;return;
    }
    if(this.slot)c.rounds-=cost;
    const color=w.color,from=this.eye(),dir=this.forward();
    this.foes.hear(from,this.slot?960:115);
    this.lastFire=t;this.flash=this.slot&&this.slot!==7?1:0;
    let delay=.25,recoil=.42,clip='fire',sound;
    switch(this.slot){
      case 0:{
        this.left=!this.left;delay=m?.43:.32;recoil=.1;
        clip=m?this.left?'knifeattack1':'knifeattack2':this.left?'leftpunch':'rightpunch';
        sound=clip;this.bullet(m?49:30,m?98:84,0,color,0,8);break;
      }
      case 1:{
        const charge=this.charge||0;
        delay=[.22,.71,.081,.46][m];recoil=[.35,.86,.18,.42+charge][m];
        clip=['singleshot','snipershoot','rapidfire','chargefire'][m];sound=['gauss_fire1','gsnipe_bang','gauss_fire2','gauss_fire3'][m];
        this.bullet([31,121,16,38+charge*165][m],6400,[.005,0,.033,0][m],color,[1.7,3,1,5][m]);break;
      }
      case 2:{
        delay=.55+cost*.12;recoil=.6+cost*.32;clip='shoot'+(cost===1?'':cost);sound='sbarrel1';
        for(let i=0;i<cost*8;i++)this.bullet(12,1550,i?[.042,.128,.254][v[1]]:0,color,1);break;
      }
      case 3:
        delay=[.081,.25,.055][m];recoil=m===1?.31:.22;clip=m===1?'firenormal':'fireloop';sound='hks1';
        this.heat=Math.min(1,this.heat+cost*(v[1]?.024:.045));
        if(this.heat>=1){this.overheated=true;this.say('event','Barrel overheated',null,'Cooling down');}
        for(let i=0;i<cost;i++)this.bullet(13,2450,m===1?.019:.054,color,1.1);break;
      case 4:{
        delay=[.09,.37,.62][m];recoil=m?.33:.035;clip=m?'shootsingle':'fire';
        if(m||t>=(this.beamAt||0)){sound='electro4';this.beamAt=t+.32;}
        const damage=(11+v[2]*7)*(1.45-.18*v[1]),range=[112,480,1620,3450][v[1]],spread=[.094,.045,.009,0][v[3]];
        if(m===2){
          const ball=this.launch(from,this.forward(spread),840,damage*5,127,color);
          ball.fuse=range/840;
        }else{
          const hit=this.bullet(damage*(m?3:1),range,spread,color,m?6:3.4);
          if(m&&hit.unit)Workbench.chain(this,hit.unit,damage*3);
        }break;
      }
      case 5:{
        delay=.55;recoil=.48;clip='shoot';sound='cg-fire';
        const mix=Workbench.mixture(v);
        const ball=this.launch(from,dir,630+v[0]*225,mix.damage,94+v[3]*8,mix.color,true,294);
        ball.kind=mix.kind;ball.v[2]+=42;break;
      }
      case 6:{
        delay=1;recoil=1.1;clip='fire';sound='dml_fire';
        const lock=Workbench.aim(this);
        for(let i=0;i<cost;i++){
          const axis=this.forward(cost>1?.054:0),ball=this.launch(from,axis,1070,v[3]?104:164,154,color);
          Object.assign(ball,{axis,lock,seek:v[1],cluster:!!v[3],proximity:v[2]===1,fuse:v[2]===2?1.35:0,bounce:v[2]===2});
        }break;
      }
      case 7:{
        delay=.51;recoil=.2;clip=m===2?'tripmine':'throw';sound='grenade_hit1';
        const ball=this.launch(from,dir,m===2?840:630,145,156,color,true,m===2?0:680);
        Object.assign(ball,{cluster:!!v[1],trip:m===2,proximity:m===3,bounce:m===0||m===3,fuse:m===0?1.56:m===3?5:0});
        if(m!==2)ball.v[2]+=130;break;
      }
    }
    if(sound)this.audio(sound);
    this.animate(clip,delay);this.kick=Math.min(1.5,this.kick+recoil);this.nextFire=t+delay;
    this.j.body.pitch=clamp(this.j.body.pitch-recoil*.95,-85,85);
  }
  useCharger(e){
    if(this.taken.has(e.id)){this.say('pickup','Charger empty',e);return;}
    if(this.hp===100)return;
    this.hp=Math.min(100,this.hp+48);this.taken.add(e.id);this.audio('items/smallmedkit1');this.say('pickup','Health restored',e);
  }
  collect(){
    const b=this.j.body;
    for(const e of this.pickups){
      const a=this.s.actors.get(e.id);
      if(this.taken.has(e.id)||a?.hidden||e.c==='monstermaker'&&!a||dist(a?.pos||e.pos,b.p)>67)continue;
      const p=a?.pos||e.pos;
      if(!this.foes.clear(b.p,lerp(p,b.p,.14)))continue;
      const c=BSP.lower(e.p.monstertype||e.c);
      let msg=e.title,snd='items/ammopickup1';
      if(c==='item_gascan'){this.gas++;msg='Fuel can collected';}
      else if(c==='cust_2gausspistolsniper'){msg='Sniper kit fitted';Workbench.set(this,1,0,1);}
      else if(c==='cust_2miniguncooled'){msg='Mecha cooler fitted';Workbench.set(this,3,1,1);}
      else if(c==='weapon_aicore'){msg='Mainframe core acquired';this.globals.core=true;}
      else if(c==='item_healthkit'){
        if(this.hp>=100)continue;
        msg='Health +'+Math.min(32,100-this.hp);this.hp=Math.min(100,this.hp+32);snd='items/smallmedkit1';
      }else if(c==='item_armor'){
        if(this.armor>=100)continue;
        msg='Armor +'+Math.min(40,100-this.armor);this.armor=Math.min(100,this.armor+40);snd='items/suitchargeok1';
      }else if(ammo[c]){
        const k=ammo[c],w=weapons[k],cell=this.bag[k];
        if(cell.stock>=w.stock*2)continue;
        const amount=Math.min(w.stock*2-cell.stock,c==='ammo_dmlsingle'?1:w.size);
        cell.stock+=amount;msg=w.name+' +'+amount;if(c.startsWith('weapon'))snd='items/gunpickup1';
      }else continue;
      this.taken.add(e.id);this.s.hide(e,true);this.audio(snd);this.s.signal(e);this.say('pickup',msg,e);
    }
  }
  tick(dt,keys){
    const t=this.s.t;
    if(this.dead)return;
    if(this.story.film&&(!this.j.guided||this.j.finished)){
      if(this.j.finished&&!this.complete){this.complete=true;this.say('end',this.j.route.next?'Scene complete':'Campaign complete');}
      this.held=this.tap=false;return;
    }
    this.kick*=Math.exp(-dt*11);this.flash=Math.max(0,this.flash-dt*11);this.pain*=Math.exp(-dt*4.5);
    const moving=this.j.guided||['KeyW','KeyS','KeyD','KeyA'].some(k=>keys.has(k));
    this.motion+=((moving?1:0)-this.motion)*Math.min(1,dt*9);
    this.walkCycle+=this.motion*dt*(keys.has('ShiftLeft')?12:8);
    if(this.reloadAt&&t>=this.reloadAt){
      const n=Math.min(this.w.size-this.cell.rounds,this.reserve.stock);
      this.cell.rounds+=n;this.reserve.stock-=n;this.reloadAt=0;
    }
    this.effects=this.effects.filter(f=>t-f.at<f.life);
    this.smoke=this.smoke.filter(x=>x.until>t);
    this.story.tick(dt);this.vehicle.tick(dt,keys);
    this.heat=Math.max(0,this.heat-dt*(t-this.lastFire>.23||this.overheated?.36:.04));
    if(this.heat<.25)this.overheated=false;
    const holdCharge=this.slot===1&&(this.mode===1||this.mode===3)&&!this.vehicle.active&&!this.s.camera&&(!this.j.scene||this.story.interludeEnd);
    if(holdCharge&&this.held&&this.cell.rounds&&!this.reloadAt&&t>=this.nextFire){
      if(this.chargeAt==null){this.chargeAt=t;if(this.mode===3)this.audio('gauss_charge');}
      this.charge=clamp((t-this.chargeAt)/1.2,0,1);
      if(this.mode===3)this.charge=Math.min(this.charge,(this.cell.rounds-1)/4);
    }else{
      if(this.held||this.tap||holdCharge&&this.chargeAt!=null){this.fire();if(t>=this.equipAt)this.tap=false;}
      this.chargeAt=null;this.charge=0;
    }
    if(this.w.size&&!this.cell.rounds&&this.reserve.stock&&t>=this.nextFire)this.reload();
    this.projectiles(dt);this.foes.update(dt);this.bosses.tick(dt);
    if(t>=this.inventoryAt){this.collect();this.inventoryAt=t+.09;}
    if(t>=this.hazardAt)for(const id of this.s.contact){
      const e=this.s.all[id];
      if(e.c==='trigger_hurt'&&+e.p.dmg>0){this.damage(clamp(Math.ceil(+e.p.dmg/2),2,22));this.hazardAt=t+.7;break;}
    }
    if(this.j.guided&&!this.j.scene&&!this.j.tram&&!this.s.camera){
      const threats=this.foes.units.filter(u=>u.hp&&u.visible&&!u.a.hidden&&u.state!=='script');
      if(threats.some(u=>!u.stoppedGuide&&u.k!=='endboss')){
        this.j.guide(false);this.guidePaused=true;
        for(const u of threats)u.stoppedGuide=true;
        if(this.j.body.fly){
          const found=this.s.world.spawn(this.j.body.p);
          if(!found.fly)Object.assign(this.j.body,{fly:false},found);
        }
      }
    }
    if(this.j.finished&&!this.bosses.locked&&!this.complete&&!this.dead){this.complete=true;this.say('end','Route complete',null,this.kills+' defeated');}
  }
}
root.AtlasFight=Fight;
root.ARSENAL=weapons;
})(globalThis);
