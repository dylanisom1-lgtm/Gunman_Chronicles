// Bounded, local preview of entity signals. No game DLLs or save files are used.
(function(root){
'use strict';
const {dist,delta,lerp,clamp,lift,inBox,World}=PlayerHulls;
const {compose,apply,transform,inverse}=Studio;
const rad=Math.PI/180,zero=[0,0,0],identity=transform(zero,zero),lower=BSP.lower;
const flags=e=>Number(e.p.spawnflags)||0;
const angles=e=>(e.p.angles||('0 '+(e.p.angle||0)+' 0')).split(/\s+/).map(v=>Number(v)*rad);
const seq=(a,name)=>name&&a.model.sequences.find(s=>s.name===lower(name));
const byAct=(a,id)=>a.model.sequences.find(s=>s.activity===id);
const nearest=(p,b)=>p.map((v,j)=>clamp(v,b[j],b[j+3]));
const interact=/^func_(button|rot_button|door|door_rotating|breakable|tankcontrols|healthcharger)$/;
const door=/^func_door/;
const oneShot=/^(trigger_(once|autosave)|func_breakable)$/;
function about(origin,rotation){
  return compose(transform(origin,rotation),transform(origin.map(x=>-x),zero));
}
function motion(e){
  const p=e.p,f=flags(e),rot=/rotating|rot_button/.test(e.c),button=/button/.test(e.c);
  const speed=Math.abs(+p.speed)||100;
  let length,at;
  if(rot){
    length=+p.distance||(+p.movedistance)||90;
    const axis=f&64?0:f&128?1:2;
    at=k=>{
      const r=[0,0,0];r[axis]=length*rad*k*(f&2?-1:1);
      return about(e.origin,r);
    };
  }else{
    const [pitch,yaw]=angles(e),d=+p.angle===-1?[0,0,1]:+p.angle===-2?[0,0,-1]:
      [Math.cos(yaw)*Math.cos(pitch),Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch)];
    length=button&&(f&1)?0:Math.max(0,d.reduce((a,v,j)=>a+Math.abs(v)*(e.box[j+3]-e.box[j]-2),0)-(+p.lip||0));
    at=k=>transform(d.map(x=>x*k*length),zero);
  }
  const start=door.test(e.c)&&!!(f&1);
  return {at:k=>at(start?1-k:k),duration:Math.max(.04,Math.abs(length)/speed)};
}
class Playback {
  constructor(scene,route,notify=()=>{},audio=()=>{}){
    this.scene=scene;this.route=route;this.notify=notify;this.audio=audio;
    const all=this.all=scene.entities;
    this.poses=new Float32Array(Math.ceil(scene.joints/128)*1536);
    for(let i=0;i<scene.joints;i++)this.poses.set(identity,12*i);
    this.t=0;this.queue=[];this.redirect=new Map();this.fired=new Map();this.disabled=new Set();this.contact=new Set();
    this.objects=new Map();this.actors=new Map();this.moving=new Set();this.soundAt=new Map();
    this.world=new World(scene,this.objects);
    this.zones=all.filter(e=>e.model>0&&/^(trigger_(once|multiple|autosave|teleport|changelevel|hurt|push|tank|gravity)|random_trigger)$/.test(e.c));
    this.controls=all.filter(e=>e.box&&interact.test(e.c));
    this.scripted=new Set();this.routeCues=new Set(route.stops.flatMap(s=>s.ids));
    this.byName=new Map();
    for(const e of all){
      const name=lower(e.p.targetname);
      if(name){if(!this.byName.has(name))this.byName.set(name,[]);this.byName.get(name).push(e);}
      if(e.model<=0)continue;
      const o={e,hidden:e.c==='func_wall_toggle'&&!!(flags(e)&1),pass:e.c==='func_rotating'&&!!(flags(e)&64)};
      this.objects.set(e.id,o);
      if(o.hidden)this.hide(e,true);
      if(door.test(e.c)&&flags(e)&1){o.motion=motion(e);this.matrix(o,o.motion.at(0));}
      if(e.c==='func_rotating'&&flags(e)&1){o.spin=true;this.moving.add(o);}
    }
    for(const rig of scene.rigs){
      const {e,model}=rig,maker=e.c==='monstermaker',a={...rig,hidden:maker,pos:e.origin.slice(),angles:angles(e),start:0};
      a.idle=seq(a,e.p.sequence)||byAct(a,1)||model.sequences[0];
      a.seq=a.idle;a.loop=true;
      a.react=byAct(a,28)||byAct(a,30)||byAct(a,31)||seq(a,'roarangry')||seq(a,'hiss')||byAct(a,62);
      a.run=byAct(a,4)||byAct(a,3);
      this.actors.set(e.id,a);
      if(a.podSlot!=null)this.poses.fill(0,a.podSlot*12,(a.podSlot+a.bind.length)*12);
      if(maker||e.practice||/^hologram_/.test(e.c))this.hide(e,true);
    }
    for(const e of all)if(/scripted_sequence/.test(e.c)){
      const a=this.actorFor(e);if(!a)continue;
      this.scripted.add(a.e.id);
      const idle=seq(a,e.p.m_iszidle);
      if(idle)a.seq=a.idle=idle;
      if(!e.p.targetname&&e.p.m_iszplay)this.schedule(.1,()=>this.fire(e));
    }
    // Some maps use both an auto trigger and a later manager for the same
    // ambush. Reserve those sequences for their in-room activation.
    const reserved=new Set(all.filter(e=>e.c==='multi_manager').flatMap(e=>e.outputs.map(edge=>edge.to)));
    for(const e of all)if(e.c==='trigger_auto'){
      this.signal(e,0,['Target','Remove'],reserved);
    }
    for(const o of this.objects.values())if(/^func_(track)?train$/.test(o.e.c)){
      const start=this.named(o.e.p.target)[0];
      if(start?.pos){
        o.node=start;
        const origin=o.e.c==='func_tracktrain'?o.e.origin:o.e.pos;
        o.base=origin;o.place=lift(start.pos,+o.e.p.height||0);
        this.matrix(o,transform(delta(o.place,origin),zero));
        if(!o.e.p.targetname&&o.e.c==='func_train')this.train(o);
      }
    }
  }
  named(name){return this.byName.get(lower(name))||[];}
  actorFor(e){
    const key=lower(e.p.m_iszentity||e.p.entity);
    if(!key)return null;
    const candidates=[...this.actors.values()].filter(a=>lower(a.e.p.targetname)===key||a.e.c===key||
      a.e.c==='monstermaker'&&(lower(a.e.p.netname)===key||lower(a.e.p.monstertype)===key));
    const rank=a=>dist(a.pos,e.origin)+(a.hidden?20000:0)+(a.combat?.hp===0?40000:0);
    return candidates.sort((a,b)=>rank(a)-rank(b))[0];
  }
  say(kind,text,e,extra=''){this.notify(kind,text,e,extra);}
  sound(key,e,voice=false){
    if(!key||this.t<(this.soundAt.get(key)??-1)+.22)return;
    if(!voice&&this.body&&e?.pos&&dist(e.pos,this.body.p)>1200)return;
    this.soundAt.set(key,this.t);this.audio(lower(key),voice);
  }
  schedule(delay,fn,edge){
    if(this.queue.length>=2048)return;
    const at=this.t+Math.max(0,Number(delay)||0);
    let i=this.queue.length;
    while(i&&this.queue[i-1].at>at)i--;
    this.queue.splice(i,0,{at,fn,edge});
  }
  target(e){return this.redirect.has(e.id)?this.redirect.get(e.id):e.p.target;}
  send(edge,delay){
    this.schedule(delay,()=>{
      const to=this.all[edge.to],from=this.all[edge.from];
      if(!to||!from)return;
      if(edge.via==='Remove'){this.hide(to,true);this.disabled.add(to.id);}
      else this.fire(to,from);
    },edge);
  }
  signal(e,after=0,via=['Target','Cue','Remove'],skip=null){
    const channel=new Set();
    if(this.redirect.has(e.id)&&via.includes('Target')){
      for(const dest of this.named(this.target(e)))this.send({from:e.id,to:dest.id,via:'Target'},after+(+e.p.delay||0));
    }
    for(const edge of e.outputs){
      if(edge.via==='Target'&&this.redirect.has(e.id))continue;
      if(!via.includes(edge.via)||skip?.has(edge.to))continue;
      const to=this.all[edge.to],k=to.p.style;
      if(/^light/.test(to.c)&&k>=32){if(channel.has(k))continue;channel.add(k);}
      this.send(edge,after+(edge.delay||0));
    }
  }
  matrix(o,m){
    o.mat=m;o.inv=inverse(m);
    if(!o.hidden)this.poses.set(m,12*o.e.id);
  }
  hide(e,hidden){
    const a=this.actors.get(e.id),o=this.objects.get(e.id);
    if(a){
      a.hidden=hidden;
      if(hidden&&a.podSlot!=null)this.poses.fill(0,a.podSlot*12,(a.podSlot+a.bind.length)*12);
      if(hidden)this.poses.fill(0,a.slot*12,(a.slot+a.bind.length)*12);
      else {a.last=-1;this.pose(a);}
    }
    if(o){
      o.hidden=hidden;
      if(hidden)this.poses.fill(0,e.id*12,(e.id+1)*12);
      else this.poses.set(o.mat||identity,e.id*12);
    }
  }
  pose(a){
    const bones=a.model.poseAt(a.seq,this.t-a.start,a.loop),[pitch,yaw,roll]=a.angles;
    const position=transform(a.pos,[roll,pitch,yaw],+a.e.p.spritescale||1);
    const slot=a.podSlot!=null&&this.fight?.bosses?.phase==='cannon'?a.podSlot:a.slot;
    if(a.podSlot!=null){
      const other=slot===a.slot?a.podSlot:a.slot;
      this.poses.fill(0,12*other,12*(other+bones.length));
    }
    for(let j=0;j<bones.length;j++)this.poses.set(compose(compose(position,bones[j]),a.bind[j]),12*(slot+j));
    a.last=this.t;
  }
  play(a,clip,loop=false){
    a.seq=clip||a.idle;a.start=this.t;a.loop=loop;a.last=-1;
  }
  script(e){
    const p=e.p,a=this.actorFor(e);
    if(!a||a.combat?.hp===0){this.signal(e,.5);return;}
    const clip=seq(a,p.m_iszplay),idle=seq(a,p.m_iszidle);
    if(idle)a.idle=idle;
    if(!p.m_iszplay&&!+p.m_fmoveto){this.play(a,a.idle,true);this.signal(e);return;}
    const mode=+p.m_fmoveto,walking=[1,2,6,7].includes(mode),run=mode===2||mode===7;
    const travel=walking?Math.min(15,dist(a.pos,e.origin)/(run?190:90)):0;
    const token=a.script=e.id;
    if(walking){
      a.travel={from:a.pos,to:e.origin,start:this.t,duration:travel};
      this.play(a,byAct(a,run?4:3)||a.run,true);
    }
    const begin=()=>{
      if(a.script!==token)return;
      if(walking||mode===4)a.pos=e.origin.slice();
      if(mode>=6&&this.body)a.angles[1]=Math.atan2(this.body.p[1]-a.pos[1],this.body.p[0]-a.pos[0]);
      else if(mode===5&&!p.angles)a.angles[1]=Math.atan2(e.origin[1]-a.pos[1],e.origin[0]-a.pos[0]);
      else if(mode&&p.angles)a.angles=angles(e);
      if(a.combat&&this.fight)this.fight.bosses.script(a.combat,clip,e);
      a.travel=null;
      this.play(a,clip||idle||a.idle,!clip);
      this.signal(e,0,['On begin','On animation']);
      if(p.m_iszplay&&(!this.body||dist(a.pos,this.body.p)<1550))
        this.say('event',a.e.title+' · '+BSP.pretty(p.m_iszplay),e,clip?'Studio animation':'Sequence cue only');
      this.schedule(clip?.duration||.15,()=>{
        if(a.script!==token)return;
        a.script=null;
        if(clip&&!/die|death|dead/.test(clip.name))this.play(a,a.idle,true);
        if(clip?.name==='trap')a.emerged=true;
        else if(a.emerged&&!clip){a.emerged=false;this.react(a,true);}
        this.signal(e,0,['Target','On end','Remove']);
      });
    };
    if(travel)this.schedule(travel,begin);else begin();
  }
  train(o){
    if(!o.node||o.to||o.riding)return;
    const node=this.named(this.target(o.node))[0];
    if(!node?.pos)return;
    o.from=o.place;o.to=lift(node.pos,+o.e.p.height||0);o.node=node;
    o.started=this.t;o.duration=Math.max(.05,dist(o.from,o.to)/Math.max(1,Math.abs(+node.p.speed||+o.e.p.speed)||100));
    this.moving.add(o);
  }
  moveBrush(e,open){
    const o=this.objects.get(e.id);
    if(!o||o.hidden)return;
    if(!o.motion)o.motion=motion(e);
    if(open===undefined)open=!o.open;
    if(!!o.open===open)return;
    o.open=open;o.start=this.t;o.from=o.f||0;
    this.moving.add(o);
    this.sound(door.test(e.c)?'doors/doormove1.wav':'buttons/button3.wav',e);
  }
  advanceObjects(){
    for(const o of this.moving){
      const e=o.e,p=e.p;
      const before=o.mat;
      if(o.spin){
        const r=[0,0,0],f=flags(e);
        r[f&4?0:f&8?1:2]=this.t*(+p.speed||50)*rad*(f&2?-1:1);
        this.matrix(o,about(e.origin,r));
      }else if(o.to){
        const k=clamp((this.t-o.started)/o.duration,0,1);
        o.place=lerp(o.from,o.to,k);
        this.matrix(o,transform(delta(o.place,o.base),zero));
        if(k===1){
          this.moving.delete(o);o.to=null;
          this.signal(o.node,0,['On pass']);
          if(+o.node.p.wait!==-1)this.schedule(+o.node.p.wait||.01,()=>this.train(o));
        }
      }else if(o.motion){
        const k=clamp((this.t-o.start)/o.motion.duration,0,1);
        o.f=clamp(o.from+(o.open?1:-1)*k,0,1);
        this.matrix(o,o.motion.at(o.f));
        if(o.f===+o.open){
          this.moving.delete(o);
          if(o.open){
            this.signal(e);
            if(+p.wait!==-1&&!(flags(e)&32)){
              const now=o.start;
              this.schedule(+p.wait||3,()=>{if(o.start===now)this.moveBrush(e,false);});
            }
          }
        }
      }
      if(this.body?.ground===e&&o.mat&&!this.body.fly){
        const local=apply(inverse(before||identity),...this.body.p);
        this.body.p=apply(o.mat,...local);
      }
    }
  }
  fire(e,source=null){
    if(!e||this.disabled.has(e.id)&&!(source&&this.fight&&/^trigger_(push|hurt)$/.test(e.c))||this.fight&&!this.fight.story.enabled(e))return;
    const {p,c,id}=e,prev=this.fired.get(id),o=this.objects.get(id),a=this.actors.get(id);
    if(prev!==undefined&&c!=='trigger_counter'&&c!=='multisource'&&(oneShot.test(c)||this.t-prev<Math.max(.06,c==='trigger_multiple'?+p.wait||.2:.06)))return;
    this.fired.set(id,this.t);
    if(this.fight?.story.fire(e,source))return;
    if(c==='trigger_relay'&&flags(e)&1)this.disabled.add(id);
    if(c==='multi_manager'||c==='trigger_relay'){this.signal(e);return;}
    if(c==='monstermaker'){
      if(a){
        if(a.combat?.hp&&!a.hidden&&this.fight)return;
        a.pos=e.origin.slice();
        const feet=lift(a.pos,22),ground=/chopper|flier/.test(p.monstertype)?{}:this.world.trace(feet,lift(feet,-520),3);
        if(ground.e&&!ground.inside&&ground.n[2]>.5)a.pos=lift(ground.p,-18);
        this.hide(e,false);a.spawn=this.t;
        if(a.combat)this.fight.foes.reset(a);
        this.react(a,true);
      }
      this.say('encounter',BSP.pretty(p.monstertype)+' appears',e,a?'Spawner activated':'Spawner cue only');
      this.signal(e);return;
    }
    if(/scripted_sequence/.test(c)){this.script(e);return;}
    if(/scripted_sentence|player_speaker|targ_speaker/.test(c)){
      const key=p.sentence||p.sentencegroup||p.tsnoise||p.message;
      const actor=this.actorFor(e),talk=actor&&(seq(actor,'talk')||seq(actor,'talk2'));
      if(talk&&!actor.script){
        this.play(actor,talk,true);
        this.schedule(+p.duration||+p.sentencelength||3,()=>{if(actor.seq===talk)this.play(actor,actor.idle,true);});
      }
      if(key){this.say('event',actor?.e.title||'Dialogue',e,key.replace(/^!/,''));this.sound(key,e,true);}
      this.signal(e,c==='scripted_sentence'?+p.duration||0:0);return;
    }
    if(c==='ambient_generic'||c==='env_sound'||c==='random_speaker'){this.sound(p.message||p.rsnoise,e);return;}
    if(c==='func_wall_toggle'){this.hide(e,!o.hidden);return;}
    if(c==='func_breakable'){
      this.hide(e,true);
      const type=({0:'glass',1:'crate',2:'metal',3:'metal'})[p.material]||'concrete';
      this.sound('debris/bust'+type+'1.wav',e);
      this.say('event',p.targetname?BSP.pretty(p.targetname.replace(/(\D)(\d+)/g,'$1 $2'))+' breaks':'Passage opened',e,'Breakable brush');
      this.signal(e);return;
    }
    if(door.test(c)||/^func_(rot_)?button$/.test(c)){this.moveBrush(e);return;}
    if(c==='func_train'||c==='func_tracktrain'){this.train(o);return;}
    if(c==='func_rotating'){o.spin=!o.spin;if(o.spin)this.moving.add(o);else this.moving.delete(o);return;}
    if(/^light/.test(c)){
      const group=this.scene.lighting?.groups.get(+p.style);
      if(group)group.on=source?.c==='trigger_relay'&&+source.p.triggerstate<2?!!+source.p.triggerstate:!group.on;
      return;
    }
    if(c==='env_render'){
      for(const t of this.named(p.target))this.hide(t,+p.renderamt===0);
      return;
    }
    if(c==='trigger_teleport'){
      const to=this.named(p.target).find(v=>v.pos);
      if(to&&this.body&&!this.guided){
        Object.assign(this.body,this.world.spawn(to.pos),{vz:0,yaw:angles(to)[1]/rad-90});
        this.say('teleport','Transferred',e,p.target);
      }
      return;
    }
    if(c==='trigger_changelevel'||c==='trigger_transition')return;
    if(c==='trigger_camera'){this.say('camera',BSP.pretty(p.targetname||'Camera cue'),e,p.target);this.signal(e,+p.wait||0);return;}
    if(/^path_/.test(c)){this.signal(e,0,['On pass']);return;}
    if(c==='env_explosion'||c==='env_shake'||c==='env_fade'||c==='env_message'){
      this.say('event',c==='env_message'?BSP.pretty(p.message):e.title,e,p.targetname);this.signal(e);return;
    }
    if(a&&e.type==='encounter'){
      if(a.combat&&this.fight)this.fight.bosses.trigger(a.combat,source);
      this.react(a,true);return;
    }
    if(e.isTrigger||c==='multisource'||c==='env_global'||c==='func_tankcontrols')this.signal(e);
  }
  react(a,force=false){
    if(a.combat)return;
    if(a.e.type!=='encounter'||a.hidden||a.script||!force&&(a.alert!==undefined||this.scripted.has(a.e.id)))return;
    a.alert=this.t;
    const c=lower(a.e.p.monstertype||a.e.c);
    if(/raptor/.test(c))this.sound(c.includes('micro')?'rheptor/seeplayer1.wav':'raptor/raptor_seeplayer.wav',a.e);
    if(!/friendly|scientist|human_gunman|human_unarmed|aigirl/.test(c)){
      a.chase=!!a.run&&/raptor|scorpion|rustbit|beak|maggot|critter|xenome/.test(c);
      a.turn=true;
      if(a.react)this.play(a,a.react,true);
    }
  }
  approach(a,yaw,pace){
    // Try a direct stride, then short sidesteps around props. Reuse the
    // crouching hull to keep feet on the floor and avoid cutting corners.
    const from=lift(a.pos,20),side=a.e.id%2?1:-1;
    for(const offset of [0,side*.77,-side*.77,side*1.43,-side*1.43]){
      const theta=yaw+offset,dx=Math.cos(theta),dy=Math.sin(theta);
      const probe=[from[0]+dx*Math.max(6,pace),from[1]+dy*Math.max(6,pace),from[2]];
      const clear=this.world.trace(from,probe,3);
      if(clear.inside)return false;
      if(clear.e&&clear.n?.[2]<.58)continue;
      const q=[from[0]+dx*pace,from[1]+dy*pace,from[2]+6],ground=this.world.trace(q,lift(q,-41),3);
      if(ground.n?.[2]>.6){
        a.pos=lift(ground.p,-18);return true;
      }
    }
    return false;
  }
  contacts(){
    return [...this.actors.values()].filter(a=>!a.hidden&&a.e.type==='encounter'&&dist(a.pos,this.body.p)<800)
      .sort((a,b)=>dist(a.pos,this.body.p)-dist(b.pos,this.body.p)).slice(0,10)
      .flatMap(a=>[...a.pos,1/((/microraptor|critter/.test(a.e.p.monstertype||a.e.c)?23:34)**2)]);
  }
  advanceActors(dt){
    for(const a of this.actors.values()){
      if(a.hidden)continue;
      if(a.travel)a.pos=lerp(a.travel.from,a.travel.to,clamp((this.t-a.travel.start)/a.travel.duration,0,1));
      const b=this.body,d=dist(a.pos,this.camera?.point||b.p);
      if(d>1900)continue;
      if(a.combat){
        if(a.last===undefined||a.last<0||this.t-a.last>(d<850?.024:.07))this.pose(a);
        continue;
      }
      if(a.alert===undefined&&!a.script&&a.e.type==='encounter'&&d<460&&!this.scripted.has(a.e.id)){
        const ray=this.world.trace(lift(a.pos,28),b.p,3);
        if(!ray.e){this.react(a);this.say('encounter',a.e.title,a.e,'Nearby encounter');}
      }
      if(a.turn&&!a.script&&this.t-a.alert<12){
        const v=delta(b.p,a.pos),yaw=Math.atan2(v[1],v[0]),f=Math.min(1,dt*7);
        a.angles[1]+=Math.atan2(Math.sin(yaw-a.angles[1]),Math.cos(yaw-a.angles[1]))*f;
        let running=false;
        if(a.chase&&Math.hypot(v[0],v[1])>94){
          running=this.approach(a,yaw,Math.min(12,dt*147));
        }
        const clip=running?a.run:a.react||a.idle;
        if(a.seq!==clip)this.play(a,clip,true);
      }else if(a.turn&&!a.script){a.turn=false;this.play(a,a.idle,true);}
      if(a.last===undefined||a.last<0||this.t-a.last>(d<760?.027:.095))this.pose(a);
    }
  }
  touch(){
    const body=this.body,p=body.p;
    this.use=null;this.exit=null;
    const seen=new Set();
    for(const e of this.zones){
      if(this.disabled.has(e.id)||!this.world.touches(e,p,body.h)||this.fight&&!this.fight.story.enabled(e))continue;
      if(this.fight&&e.c==='trigger_tank')continue;
      if(e.c==='trigger_gravity'){body.gravity=+e.p.gravity||1;continue;}
      seen.add(e.id);
      if(e.c==='trigger_changelevel'){this.exit=e;continue;}
      if(this.contact.has(e.id)||flags(e)&2&&e.c==='trigger_teleport')continue;
      if(e.c==='trigger_hurt'){this.say('event','Hazard zone',e,this.fight?'Leave the area':'No player damage');continue;}
      if(e.c==='trigger_push'){this.say('event','Push zone',e);continue;}
      if(e.c==='trigger_tank')this.say('event','Tank trigger',e,'Vehicle cue');
      if(this.fired.has(e.id)&&oneShot.test(e.c))continue;
      if(!this.routeCues.has(e.id))this.say(e.c==='trigger_autosave'?'save':'event',BSP.pretty(e.p.target||e.p.killtarget||e.title),e,'Trigger crossed');
      this.fire(e);
    }
    this.contact=seen;
    let score=Infinity;
    for(const e of this.controls){
      const o=this.objects.get(e.id);
      if(o?.hidden)continue;
      const local=o.inv?apply(o.inv,...p):p,q=nearest(local,e.box),d=dist(local,q);
      if(d>104)continue;
      if(door.test(e.c)&&!e.p.targetname&&!e.p.master&&!(flags(e)&256)&&!o.open&&d<30){
        this.moveBrush(e,true);continue;
      }
      const v=delta(o.mat?apply(o.mat,...e.pos):e.pos,p);
      const ahead=(Math.cos(body.yaw*rad)*v[1]-Math.sin(body.yaw*rad)*v[0])/(Math.hypot(v[0],v[1])||1);
      if(ahead<-.34&&d>20)continue;
      const rank=d-ahead*27-(/button/.test(e.c)?45:0);
      if(rank<score){score=rank;this.use=e;}
    }
  }
  tick(dt,body,guided=false){
    this.body=body;this.guided=guided;this.t+=dt;
    this.advanceObjects();if(!this.fight?.story.film)this.touch();
    let budget=192;
    while(budget--&&this.queue.length&&this.queue[0].at<=this.t)this.queue.shift().fn();
    this.advanceActors(dt);
  }
}
root.ScenePlayback=Playback;
})(globalThis);
