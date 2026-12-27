// Arc-length route guidance and stop tracking for the first-person camera.
(function(root){
'use strict';
const {dist,lerp,delta,lift,clamp}=PlayerHulls;
const rad=Math.PI/180;
const bearing=(a,b)=>Math.atan2(a[0]-b[0],b[1]-a[1])/rad;
const turn=(a,b,k)=>a+(((b-a)%360+540)%360-180)*k;
class Journey{
  constructor(route,sim,step){
    this.route=route;this.sim=sim;
    const {points,edges,stops,kind}=route;
    this.scene=kind==='scene'||kind==='finale';this.tram=kind==='tram';
    this.cuts=new Set(Object.entries(edges).filter(([,v])=>['cut','teleport','gap'].includes(v)).map(([i])=>+i));
    this.lengths=[0];
    for(let j=1;j<points.length;j++)this.lengths.push(this.lengths[j-1]+(this.cuts.has(j)?68:dist(points[j-1],points[j])));
    this.total=this.lengths.at(-1);this.at=stops.map(s=>this.lengths[s.i]);this.step=step;
    this.next=step;this.hold=0;this.manual=0;this.finished=false;
    const span=step?this.at[step]-this.at[step-1]:0;
    this.progress=this.at[step]-(this.scene||this.tram?0:Math.min(Math.max(0,span-16),180));
    let p=this.sample(this.progress);
    let spawn=this.scene?{p,h:1,fly:true}:sim.world.spawn(p);
    // A return landmark can be inside a lift shaft. Start just beyond it
    // where a player hull fits instead of dropping the camera into a solid.
    if(spawn.fly&&!this.scene&&!this.tram&&step===0){
      for(let i=1;i<Math.min(4,points.length)&&this.lengths[i]<380&&!this.cuts.has(i);i++){
        const candidate=sim.world.spawn(points[i]);
        if(candidate.fly)continue;
        p=points[i];spawn=candidate;this.progress=this.lengths[i];this.next=1;break;
      }
    }
    const at=this.sample(Math.min(this.progress+190,this.total));
    this.body={fly:false,...spawn,vz:0,yaw:bearing(p,at),pitch:6};
    if(this.tram){
      // The second tram map also contains two unrelated display trains.
      this.car=stops[0].ids.map(id=>sim.objects.get(id)).find(o=>o?.e.c==='func_tracktrain'&&o.base);
      if(this.car){
        this.car.riding=true;
        this.carOffset=delta(this.car.place,points[0]);
        // Both cabin decks are 42 units above the brush origin.
        this.rideHeight=this.carOffset[2]+42+36.04;
      }
    }
    if(this.tram||this.scene)this.body.p=this.ridePoint(p);
    this.moveCar();
    this.lookAtStep(1);
  }
  ridePoint(p){return this.scene?lift(p,-28):this.tram?lift(p,this.rideHeight||0):lift(p,5);}
  moveCar(){
    const o=this.car;
    if(!o)return;
    o.place=lift(this.body.p,-this.rideHeight).map((x,i)=>x+this.carOffset[i]);
    this.sim.matrix(o,Studio.transform(delta(o.place,o.base),[0,0,0]));
  }
  segment(progress){
    let i=1;
    while(i<this.lengths.length-1&&this.lengths[i]<progress)i++;
    return i;
  }
  sample(progress){
    const points=this.route.points,i=this.segment(progress),u=this.lengths;
    const f=clamp((progress-u[i-1])/(u[i]-u[i-1]||1),0,1);
    if(this.cuts.has(i))return points[f<1?i-1:i].slice();
    return points[i]?lerp(points[i-1],points[i],f):points[0].slice();
  }
  nearest(){
    const points=this.route.points,p=this.body.p;
    let best=Infinity,progress=0;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],d=delta(points[i],a),r=delta(p,a);
      const t=this.cuts.has(i)?0:clamp((d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(d[0]**2+d[1]**2+d[2]**2||1),0,1);
      const pos=this.lengths[i-1]+t*(this.lengths[i]-this.lengths[i-1]);
      const cost=dist(p,lerp(a,points[i],t))+Math.min(40,.07*Math.abs(pos-this.progress));
      if(cost<best){progress=pos;best=cost;}
    }
    return {progress,best};
  }
  lookAtStep(k){
    const b=this.body,s=this.route.stops[this.step],goal=this.sample(this.progress+170);
    let target=null;
    const actors=(s.links||(['pickup','encounter','use','target'].includes(s.kind)?s.ids:[])).map(j=>this.sim.all[j]).filter(e=>e?.pos);
    if(actors.length&&this.hold>0){
      const centers=actors.map(e=>{
        const a=this.sim.actors.get(e.id),p=a&&!a.hidden?a.pos:e.pos;
        return lift(p,e.type==='encounter'?34:0);
      });
      target=[0,1,2].map(i=>centers.reduce((v,p)=>v+p[i],0)/centers.length);
      if(actors[0].type==='encounter'&&target[2]<b.p[2]-65)target[2]=b.p[2]-35;
    }
    if(s.kind==='camera'){
      const e=this.sim.all[s.ids[0]];
      target=this.sim.named(e?.p.target)[0]?.pos||this.sim.all[s.ids[1]]?.pos;
    }
    // Look through the side windows on the tram, away from its end wall.
    const heading=target||(this.tram?[b.p[0]-7,b.p[1]-100,b.p[2]]:goal);
    const range=Math.hypot(heading[0]-b.p[0],heading[1]-b.p[1]);
    if(range<6)return;
    b.yaw=turn(b.yaw,bearing(b.p,heading),k);
    const pitch=target?clamp(Math.atan2(b.p[2]+26-target[2],range)/rad,-55,55):this.tram?-6:clamp(4+(b.p[2]-goal[2])*.095,-14,22);
    b.pitch+=(pitch-b.pitch)*k;
  }
  guide(enabled){
    if(!enabled&&this.guided){
      if(this.scene||!this.sim.world.free(this.body.p,this.body.h))this.body.fly=true;
      else this.body.fly=false;
    }
    this.guided=enabled;
    if(!enabled)return;
    this.body.ground=null;this.body.vz=0;this.body.fly=false;this.manual=0;
    const {progress,best}=this.nearest();
    if(best>115)this.sim.say('teleport','Back on the route',null,'Nearest point');
    if(!this.scene&&!this.tram&&!this.hold)this.progress=progress;
    if(this.next<this.at.length&&this.progress>this.at[this.next]+90){
      this.next=this.at.findIndex(v=>v>=this.progress-25);
      if(this.next<0)this.next=this.at.length-1;
    }
  }
  arrive(i){
    const s=this.route.stops[i],sim=this.sim;
    this.step=i;this.next=i+1;
    if(this.guided){
      for(const id of s.ids){
        const e=sim.all[id];
        if(!e||sim.fired.has(id)||s.kind==='start')continue;
        if(sim.fight&&(/^trigger_tank/.test(e.c)||e.c==='vehicle_tank'))continue;
        if(s.kind==='encounter'){const a=sim.actors.get(id);if(a&&!a.hidden)sim.react(a);continue;}
        if(['use','track','camera','target','lift','teleport','event','save'].includes(s.kind))sim.fire(e);
      }
      this.hold=({start:.45,save:.35,event:3.4,encounter:2.1,use:1.6,camera:3,track:1.1,lift:.8,end:.6})[s.kind]??.55;
      // A conversation may begin beyond a corner. Continue down the route
      // until the actors come into view before pausing to watch.
      if(s.kind==='event'&&s.links?.length&&!this.scene){
        const actors=s.links.map(id=>sim.actors.get(id)).filter(a=>a&&!a.hidden);
        if(actors.length){
          for(let d=0;d<=384&&this.progress+d<(this.at[i+1]??this.total);d+=32){
            if(this.cuts.has(this.segment(this.progress+d)))break;
            const from=lift(this.sample(this.progress+d),7);
            if(actors.some(a=>!sim.world.trace(from,lift(a.pos,32),3).e)){
              if(d>0){this.watchAt=this.progress+d;this.hold=0;}
              break;
            }
          }
        }
      }
    }
    if(s.kind!=='start')this.onStop?.(s,i);
    if(i===this.at.length-1){this.finished=true;this.guide(false);}
  }
  advance(dt,keys){
    const b=this.body,w=this.sim.world;
    const g=this.sim.fight;
    if(g?.story.film){g.story.run(dt,keys);return;}
    if(g&&this.sim.camera){this.sim.tick(dt,b,false);return;}
    if(g?.bosses.lure){this.sim.tick(dt,b,true);return;}
    this.manual=Math.max(0,this.manual-dt);
    if(this.guided){
      const prev=this.progress;
      if(this.hold>0)this.hold=Math.max(0,this.hold-dt);
      else this.progress=Math.min(this.at[this.next]??this.total,this.progress+dt*(keys.has('ShiftLeft')?292:this.tram?106:142));
      const q=this.ridePoint(this.sample(this.progress));
      const i=this.segment(this.progress);
      if(this.cuts.has(i)&&prev<this.lengths[i]&&this.progress===this.lengths[i])
        this.sim.say('teleport',BSP.pretty(this.route.edges[i]),null,'Route cut');
      if(!this.scene&&!this.tram){
        // Operate obstructions intersecting this stretch of the guided route.
        // Keep named breakables reserved for their actual script signals.
        const ahead=this.sample(this.progress+46);
        if(dist(q,ahead)<80){
          for(const e of this.sim.controls){
            const o=this.sim.objects.get(e.id);
            if(o.hidden||o.open||!/^func_(door|breakable)/.test(e.c))continue;
            if(!w.touches(e,ahead,3))continue;
            if(e.c==='func_breakable'){
              if(!e.p.targetname&&!(+e.p.spawnflags&1))this.sim.fire(e);
            }else this.sim.moveBrush(e,true);
          }
        }
        // Snap to a walkable floor where possible. Cutaways, vents, elevators
        // and authored traversal gaps can require carrying the camera across.
        const top=lift(q,12),floor=w.trace(top,lift(q,-29),1);
        if(floor.n?.[2]>.6)q[2]=floor.p[2];
        const duck=!w.free(q)&&w.free(lift(q,-17.8),3);
        b.h=duck?3:1;if(duck)q[2]-=17.8;
      }
      b.p=q;this.moveCar();
      if(this.watchAt&&this.progress>=this.watchAt){this.hold=2.8;this.watchAt=0;}
      if(this.hold<=0&&this.progress>=this.at[this.next])this.arrive(this.next);
      if(!this.manual)this.lookAtStep(1-Math.exp(-dt*5.3));
    }else if(g?.vehicle.active){
      g.vehicle.drive(dt,keys);
    }else{
      w.move(b,keys,dt);
    }
    this.sim.tick(dt,b,!!this.guided);
    if(!this.guided&&!this.finished){
      const {progress,best}=this.nearest();
      if(best<115)this.progress=progress;
      for(let i=this.next;i<this.at.length;i++){
        const s=this.route.stops[i],touch=s.ids.some(j=>this.sim.contact.has(j));
        const d=dist(b.p,this.route.points[s.i]);
        if(touch||d<40&&Math.abs(this.at[i]-this.progress)<112){this.arrive(i);break;}
      }
    }
  }
}
root.Journey=Journey;
})(globalThis);
