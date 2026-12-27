// Run cinematic manager chains against simulation time. Entry volumes identify
// the intended chain, regardless of the map's extra developer start points.
(function(root){
'use strict';
const {lift,dist,delta,lerp,clamp}=PlayerHulls;
const rad=Math.PI/180;
const films={cinematic1:[79,130.5],cinematic2:[97,35.5],rust4c:[196,29],cinematic3:[77,18.1],cinematic4:[9,43],end2:[200,173]};
class CampaignDirector{
  constructor(g){
    this.g=g;this.s=g.s;this.j=g.j;this.id=this.s.scene.record.id;
    this.film=films[this.id];this.elapsed=0;this.started=false;this.counters=new Map();this.sources=new Map();
    g.globals??={};g.gas??=0;
    this.plugs=this.s.all.filter(e=>e.c==='button_aiwallplug');
    this.conditions=new Set();this.nextSight=0;
    this.watchers=[...this.s.actors.values()].filter(a=>[1,10].includes(+a.e.p.triggercondition));
    this.shootable=[...this.s.actors.values()].filter(a=>!a.combat&&+a.e.p.triggercondition===2);
    this.timers=new Set();this.savedRight=false;
    for(const e of this.s.all){
      if((e.c==='trigger_hurt'||e.c==='trigger_push')&&(+e.p.spawnflags&2))this.s.disabled.add(e.id);
      if(e.c==='env_global'&&e.p.globalstate&&g.globals[e.p.globalstate]==null)g.globals[e.p.globalstate]=+e.p.initialstate||0;
      if(e.c==='random_trigger'&&+e.p.start_state||e.c==='random_speaker'&&!e.p.targetname)this.timer(e,true);
      if(e.c==='monstermaker'&&(+e.p.spawnflags&1)&&!e.p.targetname)this.s.schedule(.2,()=>this.s.fire(e));
    }
  }
  save(){
    const s=this.s;
    return {counters:[...this.counters],sources:[...this.sources].map(([k,v])=>[k,[...v]]),redirect:[...s.redirect],
      disabled:[...s.disabled],timers:[...this.timers],elapsed:this.elapsed,started:this.started,conditions:[...this.conditions],
      interludeEnd:this.interludeEnd,caption:this.caption,captionTime:(this.captionEnd||0)-s.t,
      pending:s.queue.filter(x=>x.edge).map(x=>[x.at-s.t,x.edge]),
      steps:[...s.actors.values()].filter(a=>!a.combat&&a.e.type!=='pickup'&&(a.script!=null||a.hidden||dist(a.pos,a.e.origin)>1))
        .map(a=>[a.e.id,a.pos.slice(),a.angles.slice(),a.hidden,a.script,a.seq.name,s.t-a.start]),
      trains:[...s.objects.values()].filter(o=>o.node&&!o.riding).map(o=>[o.e.id,o.place.slice(),o.node.id,!!o.to]),
      paused:this.s.camera?.e.id};
  }
  restore(v){
    if(!v)return;
    const s=this.s;
    this.counters=new Map(v.counters);this.sources=new Map(v.sources.map(([id,vals])=>[id,new Set(vals)]));
    s.redirect=new Map(v.redirect);s.disabled=new Set(v.disabled);
    this.elapsed=v.elapsed;this.started=v.started;this.conditions=new Set(v.conditions);
    this.interludeEnd=v.interludeEnd;this.caption=v.caption;this.captionEnd=s.t+(v.captionTime||0);
    s.queue=[];
    this.timers.clear();for(const id of v.timers)this.timer(s.all[id],true);
    for(const [delay,edge] of v.pending)s.send(edge,delay);
    for(const [id,p,rotation,hidden,script,name,age] of v.steps){
      const a=s.actors.get(id);if(!a)continue;
      a.pos=p.slice();a.angles=rotation.slice();s.hide(a.e,hidden);
      if(script!=null&&s.all[script])s.script(s.all[script]);
      else{const clip=a.model.sequences.find(c=>c.name===name);if(clip){s.play(a,clip,clip.loop);a.start-=age;}}
    }
    for(const [id,p,node,moving] of v.trains){
      const o=s.objects.get(id);o.node=s.all[node];o.place=p.slice();o.to=null;s.moving.delete(o);
      s.matrix(o,Studio.transform(delta(o.place,o.base),[0,0,0]));
      if(moving){o.from=o.place;o.to=lift(o.node.pos,+o.e.p.height||0);o.started=s.t;o.duration=dist(o.to,o.from)/Math.max(1,+o.e.p.speed||100);s.moving.add(o);}
    }
    if(v.paused!=null)this.camera(s.all[v.paused]);
  }
  timer(e,on){
    if(!on){this.timers.delete(e.id);return;}
    if(this.timers.has(e.id))return;
    this.timers.add(e.id);
    const s=this.s,p=e.p;
    const run=()=>{
      if(!this.timers.has(e.id))return;
      const min=+p.random_min||+p.wait||2,max=+p.random_max||min+(+p.random||0);
      s.schedule(clamp(min+Math.random()*(max-min),.5,300),()=>{
        if(!this.timers.has(e.id))return;
        if(p.rsnoise)s.sound(p.rsnoise,e);else s.signal(e);
        run();
      });
    };run();
  }
  plug(){return this.plugs.find(e=>!this.s.fired.has(e.id)&&dist(e.pos,this.j.body.p)<96);}
  condition(e){
    if(this.conditions.has(e.id))return;
    this.s.signal(e,0,['Condition']);this.conditions.add(e.id);
  }
  bullet(from,to){
    const dir=delta(to,from),len=dir.reduce((s,x)=>s+x*x,0)||1;
    for(const a of this.shootable){
      if(a.hidden||this.conditions.has(a.e.id))continue;
      const p=lift(a.pos,28),q=delta(p,from),k=clamp(q.reduce((s,x,i)=>s+x*dir[i],0)/len,0,1);
      if(dist(p,lerp(from,to,k))<34)this.condition(a.e);
    }
  }
  enabled(e){
    if(!e.p.master)return true;
    const master=this.s.named(e.p.master).find(m=>m.c==='multisource');
    if(!master)return true;
    const v=this.sources.get(master.id);
    return !!v&&master.inputs.filter(a=>['Target','Cue'].includes(a.via)).every(a=>v.has(a.from));
  }
  fire(e,src){
    const s=this.s,g=this.g,p=e.p,id=e.id,b=this.j.body;
    switch(e.c){
      case 'trigger_changetarget':
        for(const x of s.named(p.target))s.redirect.set(x.id,p.m_isznewtarget||'');
        return true;
      case 'trigger_hurt':case 'trigger_push':
        if(src){
          if(s.disabled.has(id))s.disabled.delete(id);else s.disabled.add(id);
        }else s.signal(e);
        return true;
      case 'trigger_counter':{
        const n=(this.counters.get(id)||0)+1;
        this.counters.set(id,n);
        if(n>=(+p.count||2)){s.signal(e);s.disabled.add(id);}
        return true;
      }
      case 'multisource':{
        if(!src)return true;
        let v=this.sources.get(id);if(!v)this.sources.set(id,v=new Set());
        if(v.has(src.id))v.delete(src.id);else v.add(src.id);
        const inputs=e.inputs.filter(a=>['Target','Cue'].includes(a.via));
        if(inputs.every(a=>v.has(a.from))&&(!p.globalstate||g.globals[p.globalstate]))s.signal(e);
        return true;
      }
      case 'env_global':
        if(p.globalstate)g.globals[p.globalstate]=+p.triggermode===3?+!g.globals[p.globalstate]:+p.triggermode||0;
        s.signal(e);return true;
      case 'button_aiwallplug':g.globals.core=true;s.signal(e);s.say('use','Mainframe linked',e);return true;
      case 'entity_digitgod':s.signal(e);return true;
      case 'random_trigger':case 'random_speaker':this.timer(e,!this.timers.has(id));return true;
      case 'trigger_kill':
        for(const q of s.named(p.target)){s.hide(q,true);s.disabled.add(q.id);s.signal(q,0,['Condition','On death','Death']);}
        return true;
      case 'trigger_gunmanteleport':{
        if(this.film){
          if(this.id==='end2'&&id===326)s.fire(s.all[327]);
          if(this.id==='end2'&&id===351)this.interlude();
          return true;
        }
        if(e.pos&&!this.j.guided){
          if(g.vehicle.active)g.vehicle.exit();
          Object.assign(b,s.world.spawn(e.pos),{vz:0});
        }
        if(this.id==='end1'&&id===516)this.finish();
        s.signal(e);return true;
      }
      case 'trigger_changelevel':
        if(src&&BSP.lower(p.map)===this.j.route.next&&!g.bosses.locked)this.finish();
        return true;
      case 'trigger_camera':this.camera(e);return true;
      case 'env_fade':
        this.fade={at:s.t,duration:Math.max(.08,+p.duration||.6),hold:Math.min(5,+p.holdtime||0),
          rgb:(p.rendercolor||'0 0 0').split(' ').map(Number).slice(0,3),opacity:clamp((+p.renderamt||255)/255,0,1),reverse:!!(+p.spawnflags&1)};
        s.signal(e);return true;
      case 'env_shake':
        if(!e.pos||dist(e.pos,b.p)<(+p.radius||1600))this.shake={end:s.t+(+p.duration||1),strength:Math.min(1.5,(+p.amplitude||5)*.084)};
        s.signal(e);return true;
      case 'env_message':{
        const title=LIBRARY.titles?.[BSP.lower(p.message)]||BSP.pretty(p.message);
        if(title){
          this.caption=title.replace(/\s+/g,' ').trim();this.captionEnd=s.t+clamp(title.length/16,3,9);
          if(!this.film&&/^teach|^range|^tank|^rocket/i.test(p.message))
            this.caption=this.caption.replace(/YOUR WEAPON CUSTOMIZATION KEY/gi,'B').replace(/YOUR NEXT OR PREVIOUS WEAPON KEYS/gi,'THE SETTING BUTTONS');
        }
        s.signal(e);return true;
      }
      case 'env_explosion':case 'sphere_explosion':case 'env_clusterexplosion':
        if(e.pos){
          const power=clamp(+p.imagnitude||60,8,210);
          g.spark(e.pos,'#ffb368',.65,power*1.5);s.sound('weapons/explode2.wav',e);
          if(!(+p.spawnflags&1)&&dist(e.pos,b.p)<power*1.5&&g.foes.clear(e.pos,b.p))g.damage(power*.36);
        }
        s.signal(e);return true;
      case 'func_tank':{
        const x=g.vehicle.turrets.find(x=>x.e===e);if(x)x.on=!x.on;
        return true;
      }
      case 'player_loadsaved':
        if(!g.invincible&&!this.film&&!g.dead){
          g.invincibleUntil=0;g.damage(9999);g.cause='Mission failed';
        }else if(!this.film)s.say('save','Mission reset prevented',e,'Invincible');
        return true;
      case 'player_giveitems':
        for(const [i,w] of ARSENAL.entries())g.bag[i].stock=Math.max(g.bag[i].stock,w.stock);
        s.signal(e);return true;
      case 'hologram_damage':case 'hologram_beak':{
        const u=g.foes.ids.get(id);
        if(u&&u.hp&&u.a.hidden){s.hide(e,false);g.foes.reset(u.a);u.untilTest=s.t+12;}
        return true;
      }
    }
    return false;
  }
  interlude(){
    const j=this.j,s=this.s;
    s.camera=null;
    Object.assign(j.body,s.world.spawn(s.all[351].pos),{yaw:-90,pitch:4,eye:28});
    this.interludeEnd=this.elapsed+30;
    s.say('encounter','Hold the landing zone',null,'Extraction in 30 seconds');
  }
  camera(e){
    const s=this.s,j=this.j,p=e.p;
    s.camera={e,at:s.t,point:e.origin.slice(),node:s.named(p.moveto)[0],speed:+p.speed||72};
    if(this.film){
      const k=j.route.stops.findIndex(x=>x.ids.includes(e.id));
      if(k>=0){j.step=k;j.next=k+1;}
      this.interludeEnd=0;
    }
    s.say('camera',BSP.pretty(p.targetname||'Camera'),e,p.target);
    if(!this.film)s.schedule(clamp(+p.wait||3,.1,40),()=>{if(s.camera?.e===e)s.camera=null;});
  }
  position(e){
    if(!e)return;
    const s=this.s,a=s.actors.get(e.id),o=s.objects.get(e.id);
    if(a)return lift(a.pos,e.type==='encounter'?35:0);
    return o?.mat?Studio.apply(o.mat,...e.pos):e.pos;
  }
  view(dt){
    const s=this.s,c=s.camera;
    if(!c)return;
    if(c.node?.pos&&(!c.wait||s.t>=c.wait)){
      const d=dist(c.point,c.node.pos),k=Math.min(1,c.speed*dt/Math.max(d,.001));
      c.point=lerp(c.point,c.node.pos,k);
      if(k>=1||d<.01){
        s.signal(c.node,0,['On pass']);c.speed=+c.node.p.speed||c.speed;
        c.wait=s.t+(+c.node.p.wait||0);c.node=s.named(s.target(c.node))[0];
      }
    }
    const a=this.position(s.named(s.target(c.e))[0]),b=this.j.body;
    if(a){
      const d=delta(a,c.point);
      c.yaw=Math.atan2(-d[0],d[1])/rad;c.pitch=Math.atan2(-d[2],Math.hypot(d[0],d[1]))/rad;
    }else{c.yaw=b.yaw;c.pitch=b.pitch;}
    if(this.film){b.p=lift(c.point,-28);b.yaw=c.yaw;b.pitch=c.pitch;}
  }
  finish(){
    const j=this.j;
    j.finished=true;j.guided=false;j.next=j.at.length;j.step=j.next-1;j.progress=j.total;
  }
  run(dt,keys){
    const s=this.s,j=this.j;
    if(j.finished||!j.guided)return;
    if(!this.started){
      this.started=true;
      if(j.step===0)s.fire(s.all[this.film[0]]);
      else{
        const next=j.route.stops[j.step],e=s.all[next.ids[0]];
        if(e.c==='trigger_camera'){
          s.fire(s.all[next.ids[1]]);s.fire(e);
        }else s.fire(e);
        this.elapsed=this.film[1]*j.step/(j.at.length-1);
      }
    }
    this.elapsed+=dt;
    if(this.interludeEnd) s.world.move(j.body,keys,dt);
    s.tick(dt,j.body,true);
    j.progress=j.total*clamp(this.elapsed/this.film[1],0,1);
    if(this.elapsed>=this.film[1]||s.all.some(e=>e.p.targetname==='endlevel'&&s.fired.has(e.id)))this.finish();
  }
  tick(dt){
    const s=this.s,b=this.j.body;
    this.view(dt);
    if(this.film)return;
    if(this.nextSight<=s.t){
      this.nextSight=s.t+.18;
      for(const a of this.watchers){
        if(a.hidden||this.conditions.has(a.e.id)||dist(b.p,a.pos)>1080)continue;
        const v=delta(b.p,a.pos),dot=v[0]*Math.cos(a.angles[1])+v[1]*Math.sin(a.angles[1]);
        if(dot>=0&&this.g.foes.clear(lift(a.pos,40),this.g.eye()))this.condition(a.e);
      }
    }
    for(const id of s.contact){
      const e=s.all[id];if(e.c!=='trigger_push'||this.j.guided)continue;
      const [pitch,yaw]=(e.p.angles||'0 0 0').split(' ').map(x=>x*rad),v=(+e.p.speed||120);
      b.p=s.world.trace(b.p,[b.p[0]+Math.cos(yaw)*Math.cos(pitch)*v*dt,b.p[1]+Math.sin(yaw)*Math.cos(pitch)*v*dt,b.p[2]],b.h).p;
      if(Math.abs(pitch)>.1)b.vz=-Math.sin(pitch)*v;
    }
  }
}
root.CampaignDirector=CampaignDirector;
})(globalThis);
