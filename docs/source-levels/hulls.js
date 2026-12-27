// First-person collision against the compiled player hulls. World Z is up.
(function(root){
'use strict';
const delta=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const lerp=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*k);
const lift=(p,z)=>[p[0],p[1],p[2]+z];
const dist=(a,b)=>Math.hypot(...delta(a,b));
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
const solid=k=>k===-2||k===-6;
const inBox=(p,b,w=16,h=36)=>p[0]>=b[0]-w&&p[0]<=b[3]+w&&p[1]>=b[1]-w&&p[1]<=b[4]+w&&p[2]>=b[2]-h&&p[2]<=b[5]+h;
class World {
  constructor(scene,objects){
    this.nodes=scene.clips.nodes;
    this.scene=scene;this.objects=objects;
    this.brushes=scene.entities.filter(e=>e.model>0&&!e.volume&&!/^(func_(illusionary|water|tankcontrols|monsterclip)|trigger_)/.test(e.c));
    this.ladders=scene.entities.filter(e=>e.c==='func_ladder'&&e.box);
    this.water=scene.entities.filter(e=>e.c==='func_water'&&e.box);
  }
  local(e,p){
    const inv=this.objects.get(e.id)?.inv;
    return delta(inv?Studio.apply(inv,...p):p,e.origin);
  }

  contents(p,h=1,m=0){
    let k=this.scene.models[m].heads[h];
    while(k>=0){
      const n=this.nodes[k];
      k=n[n[0]*p[0]+n[1]*p[1]+n[2]*p[2]>=n[3]?4:5];
    }
    return k;
  }
  touches(e,p,h=1){
    if(!e.box||!inBox(p,e.box,16,h===1?36:18))return false;
    const head=this.scene.models[e.model].heads[h];
    return head<0||solid(this.contents(this.local(e,p),h,e.model));
  }
  trace(a,b,h=1,exclude=null){
    let hit=1,normal=null,entity=null,inside=false;
    const ns=h===0?this.scene.clips.points:this.nodes,objects=this.objects;
    const test=(e,start,end)=>{
      const d=delta(end,start);
      function visit(k,l,r,plane,sign){
        if(l>=hit)return;
        if(k<0){
          if(!solid(k))return;
          hit=l;entity=e;inside=!plane;
          normal=plane?[plane[0]*sign,plane[1]*sign,plane[2]*sign]:[0,0,0];
          const mat=objects.get(e.id)?.mat;
          if(mat)normal=Studio.apply(mat,...normal,0);
          return;
        }
        const n=ns[k],x=n[0]*start[0]+n[1]*start[1]+n[2]*start[2]-n[3],v=n[0]*d[0]+n[1]*d[1]+n[2]*d[2];
        const side=x+l*v>=0?4:5,other=x+r*v>=0?4:5;
        if(side===other){visit(n[side],l,r,plane,sign);return;}
        const t=clamp(-x/v,l,r);
        visit(n[side],l,t,plane,sign);
        visit(n[other],t,r,n,side===4?1:-1);
      }
      visit(this.scene.models[e.model].heads[h],0,1,null,0);
    };
    test(this.scene.entities[0],a,b);
    const w=17+Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1])),hh=(h===1?37:19)+Math.abs(a[2]-b[2]);
    for(const e of this.brushes){
      if(e===exclude||h===0&&/^(func_ladder|func_monsterclip)$/.test(e.c))continue;
      const state=objects.get(e.id);
      if(state?.hidden||state?.pass||!state?.mat&&!inBox(a,e.box,w,hh))continue;
      test(e,this.local(e,a),this.local(e,b));
    }
    return {p:entity?lerp(a,b,Math.max(0,hit-.04/Math.max(.01,dist(a,b)))):b,t:hit,n:normal,e:entity,inside};
  }
  free(p,h=1){return !this.trace(p,p,h).inside;}
  spawn(at){
    // The survey follows floor+32. Lift the player's center clear of the
    // floor and settle it. Try a crouch or a nearby ledge in cramped areas.
    for(const r of [0,16,32,64,96,144]){
      for(const h of [1,3])for(const dz of [6,16,32,56,90,-12,-30,-60]){
        for(let j=0;j<(r?8:1);j++){
          const q=[at[0]+r*Math.cos(j*Math.PI/4),at[1]+r*Math.sin(j*Math.PI/4),at[2]+dz];
          if(!this.free(q,h))continue;
          const ground=this.trace(q,lift(q,-116),h);
          if(ground.n?.[2]>.55)return {p:ground.p,h};
        }
      }
    }
    return {p:lift(at,4),h:1,fly:true};
  }
  move(body,keys,dt,driveSpeed){
    const yaw=body.yaw*Math.PI/180,pitch=body.pitch*Math.PI/180;
    const f=+keys.has('KeyW')-keys.has('KeyS'),s=+keys.has('KeyD')-keys.has('KeyA');
    const crouch=keys.has('KeyC')||keys.has('ControlLeft'),jump=keys.has('Space');
    const speed=(driveSpeed??(keys.has('ShiftLeft')||keys.has('ShiftRight')?320:172))*dt/Math.max(1,Math.hypot(f,s));
    const fw=body.fly?f*Math.cos(pitch):f;
    let dx=(s*Math.cos(yaw)-fw*Math.sin(yaw))*speed,dy=(fw*Math.cos(yaw)+s*Math.sin(yaw))*speed;
    if(body.fly){
      body.p=[body.p[0]+dx,body.p[1]+dy,body.p[2]+(jump-crouch-f*Math.sin(pitch))*speed];return;
    }
    if(crouch&&body.h===1){body.h=3;body.p=lift(body.p,-17.95);}
    if(!crouch&&body.h===3&&this.free(lift(body.p,18),1)){body.h=1;body.p=lift(body.p,18);}
    const h=body.h;
    if(h===3){dx*=.53;dy*=.53;}
    const ladder=this.ladders.find(e=>inBox(body.p,e.box,24,h===1?32:16));
    const water=[-3,-4,-5].includes(this.contents(body.p,h))||this.water.some(e=>inBox(body.p,e.box,0,0));
    body.ladder=!!ladder;
    const floor=this.trace(body.p,lift(body.p,-2),h);
    const grounded=floor.n?.[2]>.6&&body.vz<=0;
    body.ground=grounded?floor.e:null;
    if(ladder&&(f||jump||crouch))body.vz=jump?165:crouch?-130:f*(body.pitch>45?-135:135);
    else if(water)body.vz=jump?125:crouch?-100:-f*Math.sin(pitch)*120-15;
    else if(grounded&&jump&&!body.jumped)body.vz=268;
    else body.vz=grounded?0:Math.max(-780,body.vz-800*(body.gravity||1)*dt);
    body.jumped=jump;
    if(dx||dy){
      let a=body.p,b=[a[0]+dx,a[1]+dy,a[2]],m=this.trace(a,b,h);
      if(m.e&&grounded&&body.vz<=0){
        const up=this.trace(a,lift(a,18.2),h).p;
        const over=this.trace(up,[b[0],b[1],up[2]],h);
        const down=this.trace(over.p,lift(over.p,-19),h);
        if(over.t>m.t&&down.n?.[2]>.6)m={...down,t:1,e:null};
      }
      if(m.e&&!m.inside){
        const rem=delta(b,m.p),k=rem[0]*m.n[0]+rem[1]*m.n[1];
        m=this.trace(m.p,rem.map((v,i)=>m.p[i]+v-m.n[i]*k),h);
      }
      body.p=m.p;
    }
    const down=grounded&&body.vz===0&&(dx||dy)?-18:body.vz*dt;
    if(down){
      const vertical=this.trace(body.p,lift(body.p,down),h);
      if(vertical.e||body.vz!==0)body.p=vertical.p;
      if(vertical.e)body.vz=0;
    }
  }
}
root.PlayerHulls={World,dist,lerp,lift,inBox,clamp,delta};
})(globalThis);
