// Lighting shared by the inspector and WebGL renderer. All lightmaps retain
// their original RGB samples. An array slice is a face-local style slot.
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function atlasFor(scene,allocate){
  const charts=scene.faces.filter(f=>f.light).map(f=>f.light);
  const atlas=allocate(charts,1),pixels=atlas.width*atlas.height;
  const channels=new Set(),source=scene.light;
  let depth=1;
  for(const l of charts){
    depth=Math.max(depth,l.style.length);
    for(const s of l.style)channels.add(s);
  }
  if(depth>1)atlas.data=new Uint8Array(pixels*depth*4);
  atlas.depth=depth;
  for(const {w,h,x,y,offset,style} of charts){
    for(let k=0;k<style.length;k++){
      const start=offset+3*k*w*h;
      for(let v=-1;v<=h;v++){
        let write=(k*pixels+(v+y)*atlas.width+x-1)*4;
        const row=clamp(v,0,h-1)*w;
        for(let u=-1;u<=w;u++){
          let p=start+3*(row+clamp(u,0,w-1));
          atlas.data[write++]=source[p++];atlas.data[write++]=source[p++];atlas.data[write++]=source[p++];
          atlas.data[write++]=255;
        }
      }
    }
  }
  const lamps=scene.entities.filter(e=>/^light(_spot|_environment)?$/.test(e.c));
  const groups=new Map();
  for(const e of lamps){
    const id=Number(e.p.style);
    if(!(id>=32&&id<63&&channels.has(id)))continue;
    if(!groups.has(id))groups.set(id,{id,name:e.p.targetname||'Style '+id,lamps:[]});
    const group=groups.get(id);
    group.lamps.push(e.id);
    // Several lights can share one switch. The last initialization of
    // the shared channel determines its initial state.
    group.initial=group.on=!(Number(e.p.spawnflags)&1);
  }
  scene.lighting={
    count:lamps.length,channels,groups,depth,
    animated:[...channels].filter(s=>s>=1&&s<=11),
    weights:new Float32Array(64),width:atlas.width,height:atlas.height
  };
  return atlas;
}
// Styles 1–11 use restrained, smoothly interpolated versions of the engine's
// flicker, candle, fluorescent and pulse effects. No rapid on/off flashes.
const flickers={
  1:[1,1.08,1,1.16,1.07,1.1,1.3,1.03],
  3:[1,.92,.41,.5,.94,.54,.39,.57,.72],
  6:[1.14,1.05,1.3,1.17,1,1.12,1,1.19],
  7:[.98,.67,.4,.5,.73,1,.85,.52,.91,.8],
  8:[1,.5,.86,.66,1,.44,.7,.77,.48],
  10:[.98,1,.63,.95,1,.8,.97,.75,.54,1]
};
function intensity(k,t){
  if(flickers[k]){
    const series=flickers[k],u=t*(k===3?2.5:5.2),i=Math.floor(u),a=u-i;
    return series[i%series.length]*(1-a)+series[(i+1)%series.length]*a;
  }
  const pulse=period=>Math.cos(2*Math.PI*t/period);
  if(k===2)return 1-.94*pulse(5.2);
  if(k===4)return .73+.23*pulse(.8);
  if(k===5)return 1.35-.58*pulse(3.4);
  if(k===9)return .83-.66*pulse(1.6);
  if(k===11)return .82-.61*pulse(3.6);
  return 1;
}
function weightsFor(data,animate,time){
  const a=data.weights;
  a.fill(1);a[63]=0;
  if(animate)for(const id of data.animated)a[id]=intensity(id,time);
  for(const group of data.groups.values())a[group.id]=group.on?1:0;
  return a;
}
// Project a studio model down onto the nearest lit floor. Sampling a single
// luxel position per instance lets a model inherit its room's animated styles.
function groundSampler(scene){
  const tiles=new Map(),coord=v=>Math.floor(v/256),key=(x,y)=>x+4096*y;
  for(const face of scene.faces){
    if(face.hidden||!face.light||face.normal[2]<.33||face.owner.volume)continue;
    const xs=face.points.map(p=>p[0]),ys=face.points.map(p=>p[1]);
    const right=coord(Math.max(...xs)),top=coord(Math.max(...ys));
    for(let x=coord(Math.min(...xs));x<=right;x++)for(let y=coord(Math.min(...ys));y<=top;y++){
      const k=key(x,y);
      if(!tiles.has(k))tiles.set(k,[]);
      tiles.get(k).push(face);
    }
  }
  return ([x,y,z])=>{
    let high=-Infinity,hit;
    for(const f of tiles.get(key(coord(x),coord(y)))||[]){
      const ps=f.points,n=f.normal,a=ps[0];
      const h=a[2]-(n[0]*(x-a[0])+n[1]*(y-a[1]))/n[2];
      if(h<=high||h>z+24||h<z-540)continue;
      let side=0,inside=true;
      for(let j=0;j<ps.length;j++){
        const b=ps[j],c=ps[(j+1)%ps.length];
        const d=(x-b[0])*(c[1]-b[1])-(y-b[1])*(c[0]-b[0]);
        if(Math.abs(d)<.01)continue;
        if(side*d<0){inside=false;break;}
        side=Math.sign(d);
      }
      if(inside){high=h;hit=f;}
    }
    if(!hit)return null;
    const {light:l,uv}=hit,o=hit.owner.origin;
    const s=k=>((x-o[0])*uv[k]+(y-o[1])*uv[k+1]+(high-o[2])*uv[k+2]+uv[k+3])/16;
    return {x:l.x+.5+clamp(s(0)-l.s0,0,l.w-1),y:l.y+.5+clamp(s(4)-l.t0,0,l.h-1),style:l.style};
  };
}
// Orthographic shadow projection in GoldSrc's Z-up coordinates. Snap the
// projected center to texel boundaries so orbiting the map is stable.
function sunFrame(points,angle,height,resolution){
  const a=angle*Math.PI/180,h=height*Math.PI/180;
  const right=[Math.cos(a),-Math.sin(a),0];
  const up=[-Math.sin(a)*Math.sin(h),-Math.cos(a)*Math.sin(h),Math.cos(h)];
  const sun=[Math.sin(a)*Math.cos(h),Math.cos(a)*Math.cos(h),Math.sin(h)];
  const matrix=new Float32Array(16);matrix[15]=1;
  let texel=0,depth=0;
  [right,up,sun].forEach((axis,i)=>{
    const [x,y,z]=axis;
    let lo=Infinity,hi=-Infinity;
    for(const p of points){
      const d=p[0]*x+p[1]*y+p[2]*z;
      lo=Math.min(lo,d);hi=Math.max(hi,d);
    }
    const size=hi-lo+(i===2?1600:128);
    const pitch=size/resolution;
    const mid=Math.round((lo+hi)*.5/pitch)*pitch;
    const scale=(i===2?-2:2)/size;
    if(i===2)depth=size;else texel=Math.max(texel,pitch);
    matrix[i]=x*scale;matrix[i+4]=y*scale;matrix[i+8]=z*scale;matrix[i+12]=-mid*scale;
  });
  return {matrix,sun,bias:texel/depth};
}
root.AtlasLighting={atlasFor,groundSampler,weightsFor,sunFrame};
})(globalThis);
