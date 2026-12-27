// Pose, disassembly, framing and a small depth-buffered rasterizer shared with the thumbnail builder.
(function(root){
'use strict';
const S=typeof module!=='undefined'?require('./studio'):root.Studio;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>mul(a,1/(Math.hypot(...a)||1));
const mid=(a,b)=>mul(add(a,b),.5);
function bounds(points) {
  if(!points.length)return {center:[0,0,0],size:1,min:[0,0,0],max:[0,0,0]};
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
  for(const p of points)for(let j=0;j<3;j++){
    if(p[j]<min[j])min[j]=p[j];if(p[j]>max[j])max[j]=p[j];
  }
  return {min,max,center:mid(min,max),size:Math.max(.01,...sub(max,min))};
}
// Keep material boundaries intact. Single-material models split along their rigid bone assignments.
function pose(model,state) {
  const bones=S.world(model,S.localPose(model,state)),bodies=new Map(),all=[],visible=[],pieces=[];
  const use=S.active(model,state,true),single=use.length===1;
  for(const item of use){
    const {mesh,body}=item;
    if(!bodies.has(body))bodies.set(body,{
      points:body.verts.map(v=>S.apply(bones[v.bone],v.xyz)),
      normals:body.norms.map(v=>S.apply(bones[v.bone],v.xyz,0))
    });
    const {points,normals}=bodies.get(body);
    const verts=mesh.corners.map(v=>points[v.vi]);
    for(const p of verts)all.push(p);
    const hide=state.hidden.includes(String(item.part.id))||state.hidden.includes(mesh.id);
    const normal=mesh.corners.map(v=>normals[v.ni]);
    if(single&&state.explode>0){
      const byBone=new Map(),idx=mesh.indices;
      for(let i=0;i<idx.length;i+=3){
        const ids=idx.slice(i,i+3),bs=ids.map(k=>body.verts[mesh.corners[k].vi].bone);
        const group=bs[1]===bs[2]?bs[1]:bs[0];
        if(!byBone.has(group))byBone.set(group,[]);
        byBone.get(group).push(...ids);
      }
      for(const indices of byBone.values())pieces.push({...item,verts,normal,indices,hide});
    }else pieces.push({...item,verts,normal,indices:mesh.indices,hide});
  }
  const ext=bounds(all);
  const offsets=state.explode&&pieces.length>1?separate(pieces,ext):null;
  for(let j=0;j<pieces.length;j++){
    const piece=pieces[j];
    piece.offset=offsets?mul(offsets[j],state.explode):[0,0,0];
    if(piece.hide)continue;
    if(offsets)piece.verts=piece.verts.map(p=>add(p,piece.offset));
    visible.push(piece);
  }
  return {bones,pieces:visible,ext,all};
}
// Separate overlapping material sections in a fixed model-space plane. Offsets
// stay in world coordinates as the user orbits around the opened assembly.
function separate(pieces,ext){
  const axis=[.53,.848,0],up=[0,0,1],gap=ext.size*.038;
  const boxes=pieces.map((piece,j)=>{
    const pts=piece.indices.map(k=>piece.verts[k]);
    const d=sub(bounds(pts).center,ext.center),a=2.39996*j;
    const spread=mul([Math.cos(a),Math.sin(a),.24*Math.sin(2*a)],ext.size*.15);
    const offset=add(mul(norm(add(d,spread)),ext.size*.166),mul(d,.27));
    const b=bounds(pts.map(p=>[dot(p,axis),p[2],0]));
    return {offset,center:add(b.center,[dot(offset,axis),offset[2],0]),half:mul(sub(b.max,b.min),.5)};
  });
  if(boxes.length<90)for(let iter=0;iter<10;iter++)for(let i=0;i<boxes.length;i++)for(let k=0;k<i;k++){
    const a=boxes[i],b=boxes[k],d=sub(a.center,b.center);
    const dx=a.half[0]+b.half[0]+gap-Math.abs(d[0]),dy=a.half[1]+b.half[1]+gap-Math.abs(d[1]);
    if(dx<=0||dy<=0)continue;
    const j=dx<dy?0:1,step=(d[j]<0?-1:1)*Math.min(dx,dy)*.51,move=mul(j?up:axis,step);
    a.offset=add(a.offset,move);b.offset=sub(b.offset,move);
    a.center[j]+=step;b.center[j]-=step;
  }
  return boxes.map(b=>b.offset);
}
function angles(item){
  if(item.key.startsWith('v_'))return [-66,19];
  if(item.type==='Character')return [-31,7];
  if(item.type==='Creature')return [-54,12];
  if(item.type==='Weapon')return [-65,19];
  return [-42,19];
}
class Camera {
  constructor(yaw=-32,pitch=10){
    this.yaw=yaw;this.pitch=pitch;this.zoom=1;this.pan=[0,0];
    this.w=this.h=1;this.center=[0,0,0];this.unit=this.scale=1;this.base=0;
    this.basis();
  }
  basis(){
    const t=this.yaw*Math.PI/180,e=this.pitch*Math.PI/180,c=Math.cos(t),s=Math.sin(t),u=Math.sin(e),v=Math.cos(e);
    this.right=[-s,c,0];this.up=[-c*u,-s*u,v];this.eye=[c*v,s*v,u];
  }
  relative(p){const d=sub(p,this.center);return [dot(this.right,d),dot(this.up,d),dot(this.eye,d)];}
  fit(scene,w,h,margin=.79,vertical=0){
    this.w=w;this.h=h;this.zoom=1;this.pan=[0,0];this.shift=vertical;this.basis();
    let points=scene.all;
    if(scene.pieces.length)points=scene.pieces.flatMap(p=>p.indices.map(i=>p.verts[i]));
    const box=bounds(points);
    this.center=box.center;this.base=box.min[2];this.unit=box.size;
    this.dist=this.unit*3.9;
    const limits=bounds(points.map(p=>{
      const [x,y,z]=this.relative(p),k=this.dist/(this.dist-z);
      return [x*k,y*k,z];
    }));
    const size=sub(limits.max,limits.min);
    this.scale=margin*Math.min(w/Math.max(size[0],.03),h/Math.max(size[1],.03));
    this.corr=limits.center;
    this.home={center:this.center,base:this.base,scale:this.scale,dist:this.dist};
    this.update();
  }
  track(scene,enabled){
    const h=this.home;
    this.center=h.center;this.base=h.base;this.scale=h.scale;this.dist=h.dist;
    if(!enabled||!scene.pieces.length)return;
    const pts=scene.pieces.flatMap(p=>p.indices.map(k=>p.verts[k]));
    const box=bounds(pts),delta=sub(box.center,h.center);
    // Ignore small movements, including breathing and recoil.
    const offset=mul(delta,Math.max(0,1-this.unit*.055/(Math.hypot(...delta)||.00001)));
    this.center=add(h.center,offset);this.base+=offset[2];
    this.dist=Math.max(this.unit,box.size)*3.9;
    let scale=h.scale;
    for(const p of pts){
      const [x,y,z]=this.relative(p),r=this.dist/(this.dist-z);
      scale=Math.min(scale,this.w*.47/Math.abs(x*r-this.corr[0]),this.h*.447/Math.abs(y*r-this.corr[1]));
    }
    this.scale=scale;
  }
  update(){
    this.basis();
    this.factor=this.scale*this.zoom;
    this.cx=this.w/2+this.pan[0]-this.corr[0]*this.factor;
    this.cy=this.h*(.5+this.shift)+this.pan[1]+this.corr[1]*this.factor;
  }
  project(p) {
    const [x,y,z]=this.relative(p),d=this.dist-z,k=this.factor*this.dist/Math.max(d,.01);
    return [this.cx+x*k,this.cy-y*k,z,d];
  }
}
function rgba(tex){
  if(tex.rgba)return tex.rgba;
  const data=new Uint8Array(tex.w*tex.h*4);
  for(let j=0;j<tex.pixels.length;j++){
    const c=tex.pixels[j]*3;
    data[4*j]=tex.palette[c];data[4*j+1]=tex.palette[c+1];data[4*j+2]=tex.palette[c+2];
    data[4*j+3]=(tex.flags&64)&&c===765?0:255;
  }
  return tex.rgba=data;
}
function project(piece,cam){
  const {texture:t,mesh}=piece;
  const key=norm(add(add(mul(cam.right,-.54),mul(cam.eye,.62)),[0,0,.85]));
  const fill=norm(add(mul(cam.right,.84),[0,0,.45]));
  return piece.verts.map((p,i)=>{
    const v=mesh.corners[i],n=piece.normal[i],s=cam.project(p);
    const rim=Math.pow(1-Math.min(1,Math.abs(dot(n,cam.eye))),3);
    const light=t.flags&4?1:.78+.37*Math.max(0,dot(n,key))+.13*Math.max(0,dot(n,fill))+.08*n[2]+.17*rim;
    const uv=t.flags&2?[.5+.48*dot(n,cam.right),.5-.48*dot(n,cam.up)]:[(v.s+.5)/t.w,(v.t+.5)/t.h];
    return [s[0],s[1],s[2],s[3],uv[0],uv[1],light,v.vi];
  });
}
function raster(scene,cam,mode='textured',selected=null) {
  const w=cam.w,h=cam.h,pixels=new Uint8ClampedArray(w*h*4),depth=new Float32Array(w*h).fill(-Infinity);
  for(const piece of scene.pieces){
    const t=piece.texture,tex=rgba(t),verts=project(piece,cam),idx=piece.indices;
    const highlight=selected===piece.mesh.id;
    for(let j=0;j<idx.length;j+=3){
      const a=verts[idx[j]],b=verts[idx[j+1]],c=verts[idx[j+2]];
      if(a[3]<=0||b[3]<=0||c[3]<=0)continue;
      const area=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
      if(Math.abs(area)<1e-6)continue;
      const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      const dx=(b[1]-c[1])/area,dy=(c[0]-b[0])/area,ex=(c[1]-a[1])/area,ey=(a[0]-c[0])/area;
      for(let y=y0;y<=y1;y++){
        let l=dx*(x0+.5-c[0])+dy*(y+.5-c[1]),m=ex*(x0+.5-c[0])+ey*(y+.5-c[1]);
        for(let x=x0,i=w*y+x0;x<=x1;x++,i++,l+=dx,m+=ex){
          const n=1-l-m;if(l<0||m<0||n<0)continue;
          const z=l*a[2]+m*b[2]+n*c[2];if(z<=depth[i])continue;
          const u=(l*a[4]+m*b[4]+n*c[4]),v=(l*a[5]+m*b[5]+n*c[5]);
          const k=4*(Math.floor((v-Math.floor(v))*t.h)*t.w+Math.floor((u-Math.floor(u))*t.w));
          if(!tex[k+3])continue;
          depth[i]=z;
          const lum=l*a[6]+m*b[6]+n*c[6],edge=mode==='wire'&&Math.min(l,m,n)<.04;
          for(let ch=0;ch<3;ch++){
            const value=edge?46:mode==='textured'?tex[k+ch]:177;
            pixels[4*i+ch]=value*lum*(highlight?.68:1)+(highlight?[88,42,13][ch]:0);
          }
          pixels[4*i+3]=255;
        }
      }
    }
  }
  return pixels;
}
const api={add,sub,mul,dot,norm,bounds,pose,angles,Camera,rgba,project,raster};
if(typeof module!=='undefined')module.exports=api;else root.Scene=api;
})(globalThis);
