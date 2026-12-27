// The training targets, configtext and cust_* records define the controls.
// Values below are browser tuning, in seconds and map units.
(function(root){
'use strict';
const {dist,delta,lift,clamp}=PlayerHulls;
const levels=['Low','Medium','High','Highest'];
const rows=[
  [['Style','Fists','Knife']],
  [['Fire','Pulse','Sniper','Rapid','Charge']],
  [['Shells','1','2','3','4'],['Spread','Rifle','Shotgun','Riot gun']],
  [['Spin','Automatic','Burst','Pre-spin'],['Cooler','Off','On']],
  [['Lightning','Beam','Chain','Ball'],['Range','Touch tazer','Short tazer','Medium beam','Long beam'],['Power',...levels],['Accuracy',...levels]],
  [['Pressure',...levels],['Acid','None','Low','Medium','High'],['Base','None','Low','Medium','High'],['Neutral','None','Low','Medium','High']],
  [['Launch','When fired','Twin','When targeted'],['Flight path','Guided','Homing','Spiral'],['Detonate','On impact','In proximity','Timed'],['Payload','Explosive','Cluster']],
  [['Detonate','Timed','On impact','When tripped','In proximity'],['Payload','Explosive','Cluster']]
];
const defaults=[[0],[0],[0,1],[0,1],[0,2,1,2],[0,3,0,0],[0,0,0,0],[0,0]];
const tips=[
  'Knife strikes reach farther. Fists alternate with each hit.',
  'Hold fire to zoom with the sniper or build a charge. Release to shoot.',
  'Extra shells fire together. Narrow the spread to concentrate the pellets.',
  'Pre-spin fires fastest. A cooler slows heat buildup. Release fire to cool the barrels.',
  'Chain jumps to nearby targets. Ball launches a burst of energy. Power and range draw more charge.',
  'Mix acid and base for an explosion. Acid burns, base slows, and neutral creates a smoke screen.',
  'Steer guided rockets with the sight. Homing tracks a target. Cluster shells split on detonation.',
  'Trip mines stick to a surface and watch a laser line. Grenades and the launcher share reserve rounds.'
];
function options(g,i=g.slot){
  const b=g.bag[i];
  return rows[i].map((r,j)=>clamp(Math.trunc((j?b.tune?.[j]:b.mode)??defaults[i][j])||0,0,r.length-2));
}
function label(g,i=g.slot){
  const v=options(g,i),name=(j=0)=>rows[i][j][1+v[j]];
  switch(i){
    case 2:return name()+'× '+name(1);
    case 3:return name()+(v[1]?' · Cooled':'');
    case 4:return name()+' · '+name(2);
    case 5:return mixture(v).name+' · '+name();
    case 6:return name(1)+' · '+name(3);
    case 7:return name()+' · '+name(1);
    default:return name();
  }
}
function set(g,i,j,n){
  if(g.dead||!rows[i]?.[j]||!Number.isInteger(n)||!rows[i][j][n+1])return;
  const b=g.bag[i],v=options(g,i);v[j]=n;b.mode=v[0];b.tune=v;
  if(i===g.slot){
    g.held=g.tap=false;g.chargeAt=null;g.charge=0;g.equipAt=g.s.t+.18;
    g.animate(i===0?n?'knifedraw':'knifeholster':i===1?n===1?'sniperdraw':'sniperholster':i===4?'config':i===5?'changemixture':'customize',.34);
  }
}
function mixture([pressure,a,b,n]){
  if(n>Math.max(a,b)||!(a+b))return {name:'Smoke',kind:'smoke',color:'#aecada',damage:23+5*n};
  if(a&&b&&Math.abs(a-b)<=1)return {name:'Explosive',kind:'mix',color:'#ffc176',damage:62+8*(a+b)};
  return a>b?{name:'Acid',kind:'acid',color:'#b3f865',damage:35+10*a}:{name:'Base',kind:'slow',color:'#6fe3ff',damage:36+9*b};
}
function cost(g){
  const [v,r,p]=options(g);
  return [0,[1,4,1,Math.min(5,1+Math.floor((g.charge||0)*4))][v],v+1,v===1?3:1,
    1+Math.floor((p+r)/4)+v*2,1,v===1?2:1,1][g.slot];
}
function aim(g){
  const ray=g.forward(),a=g.eye();let best=.965,target=null;
  for(const u of g.foes.units){
    if(!u.hp||u.a.hidden)continue;
    const q=g.foes.center(u),d=g.direction(a,q),k=d.reduce((s,x,j)=>s+x*ray[j],0);
    if(k>best&&dist(a,q)<4600&&g.foes.clear(a,q)){best=k;target=u;}
  }
  return target;
}
function steer(g,m,dt){
  const age=g.s.t-m.at,dir=m.v.slice(),speed=Math.hypot(...dir)||1;
  if(m.seek===1&&(!m.lock?.hp||m.lock.a.hidden))m.lock=aim(g);
  const target=m.seek===0?g.trace(g.eye(),g.forward(),5400).p:
    m.seek===1&&m.lock?g.foes.center(m.lock):null;
  if(target){
    const d=g.direction(m.p,target);
    m.v=m.v.map((v,i)=>v+(d[i]*speed-v)*Math.min(1,dt*6));
    const k=speed/(Math.hypot(...m.v)||1);m.v=m.v.map(v=>v*k);
  }else if(m.seek===2){
    const d=m.axis,f=Math.sin(age*22)*.29;
    m.v=[d[0]-f*d[1],d[1]+f*d[0],d[2]+.29*Math.cos(age*22)].map(x=>x*980);
  }
}
function burst(g,m){
  if(m.kind==='smoke')g.smoke.push({p:lift(m.p,35),until:g.s.t+6});
  if(m.kind==='shell')g.vehicle?.hit(m.p);
  g.explode(m.p,m.radius,m.power,m.player,m.color,m.owner,m.kind);
  if(m.cluster)for(let i=0;i<6;i++){
    const a=i*Math.PI/3,dir=[Math.cos(a),Math.sin(a),.69];
    const c=g.launch(lift(m.p,2),dir,210,48,102,'#ffb459',true,540);
    c.fuse=.38+.045*i;c.bounce=true;
  }
}
function nearby(g,m,r){
  const end=m.beam||m.p,v=delta(end,m.p),sq=v.reduce((x,y)=>x+y*y,0)||1;
  return g.foes.units.some(u=>{
    if(!u.hp||u.a.hidden)return false;
    const q=g.foes.center(u),d=delta(q,m.p),k=clamp(v.reduce((s,x,i)=>s+x*d[i],0)/sq,0,1);
    const p=m.p.map((x,i)=>x+v[i]*k);
    return dist(q,p)<u.r+r&&g.foes.clear(p,q);
  });
}
function chain(g,u,power){
  const used=new Set([u]);
  for(let i=0;i<3;i++){
    let nearest=330,next;
    const from=g.foes.center(u);
    for(const x of g.foes.units){
      if(used.has(x)||x.a.hidden||!x.hp)continue;
      const q=g.foes.center(x),d=dist(q,from);
      if(d<nearest&&g.foes.clear(from,q)){nearest=d;next=x;}
    }
    if(!next)break;
    used.add(next);g.line(from,g.foes.center(next),'#72dcff',.23,4);power*=.74;
    g.foes.hurt(next,power);u=next;
  }
}
root.Workbench={rows,defaults,tips,options,label,set,mixture,cost,aim,steer,burst,nearby,chain};
})(globalThis);
