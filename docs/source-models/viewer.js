(function(root){
'use strict';
const R=Scene,S=Studio,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function renderer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl){
    const ctx=canvas.getContext('2d');
    return {draw(scene,cam,mode,selected){
      const prev=cam.w;
      ctx.putImageData(new ImageData(R.raster(scene,cam,mode,selected),prev,cam.h),0,0);
    },reset(){},gl:false};
  }
  const vs=[
    '#version 300 es','layout(location=0) in vec4 point;','layout(location=1) in vec3 stl;',
    'uniform vec3 size;','out vec3 uvLight;','void main(){',
    'float d = point.w;',
    'gl_Position=vec4((2.*point.x/size.x-1.)*d, (1.-2.*point.y/size.y)*d, d*.95-.12*size.z, d);',
    'uvLight=stl;}'
  ].join('\n');
  const fs=[
    '#version 300 es','precision highp float;','in vec3 uvLight;','uniform sampler2D pixels;',
    'uniform int mode;','uniform float selectMix;','out vec4 color;','void main(){',
    'vec4 t=texture(pixels,uvLight.xy);if(t.a<.5)discard;',
    'vec3 c=mode==0?t.rgb:vec3(.73,.738,.74);',
    'c*=uvLight.z; if(mode==2)c=vec3(.18,.195,.21);',
    'color=vec4(mix(c,vec3(1.,.391,.09),selectMix),1.);}'
  ].join('\n');
  const prog=gl.createProgram();
  for(const [type,code] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const shader=gl.createShader(type);gl.shaderSource(shader,code);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(prog,shader);
  }
  gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  const vb=gl.createBuffer(),ib=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
  gl.enableVertexAttribArray(0);gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(0,4,gl.FLOAT,false,28,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,28,16);
  const uniform=k=>gl.getUniformLocation(prog,k),size=uniform('size'),style=uniform('mode'),selected=uniform('selectMix');
  const cache=new Map();
  function tex(t){
    if(!cache.has(t)){
      const a=gl.createTexture();cache.set(t,a);gl.bindTexture(gl.TEXTURE_2D,a);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,t.w,t.h,0,gl.RGBA,gl.UNSIGNED_BYTE,R.rgba(t));
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    }else gl.bindTexture(gl.TEXTURE_2D,cache.get(t));
  }
  return {gl:true,reset(){for(const t of cache.values())gl.deleteTexture(t);cache.clear();},
    draw(scene,cam,mode,active){
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(size,cam.w,cam.h,cam.dist);
      for(const piece of scene.pieces){
        tex(piece.texture);
        const vertices=R.project(piece,cam),data=new Float32Array(vertices.length*7);
        for(let j=0;j<vertices.length;j++)for(let k=0;k<7;k++)data[7*j+k]=vertices[j][k];
        gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
        const ids=piece.indices;
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(ids),gl.STREAM_DRAW);
        gl.uniform1i(style,mode==='textured'?0:1);
        gl.uniform1f(selected,active===piece.mesh.id||active==='t'+piece.id||active==='p'+piece.part.id ? .36:0);
        if(mode==='wire'){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);}
        gl.drawElements(gl.TRIANGLES,ids.length,gl.UNSIGNED_INT,0);
        if(mode==='wire'){
          gl.disable(gl.POLYGON_OFFSET_FILL);
          const lines=new Uint32Array(ids.length*2);
          for(let j=0;j<ids.length;j++) {lines[j*2]=ids[j];lines[j*2+1]=ids[j%3===2?j-2:j+1];}
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,lines,gl.STREAM_DRAW);
          gl.uniform1i(style,2);gl.drawElements(gl.LINES,lines.length,gl.UNSIGNED_INT,0);
        }
      }
    }};
}
function floorGrid(ctx,c){
  if(Math.abs(c.pitch)<.4)return;
  const {w,h}=c,step=c.unit/7,span=step*50;
  const anchor=c.project([c.center[0],c.center[1],c.base]);
  const gradient=ctx.createRadialGradient(anchor[0],anchor[1],10,anchor[0],anchor[1],Math.max(w,h)*.93);
  gradient.addColorStop(0,'#6c767947');gradient.addColorStop(.58,'#747b7e23');gradient.addColorStop(1,'#868b8d00');
  ctx.save();ctx.strokeStyle=gradient;ctx.lineWidth=.8;
  function line(a,b){
    const na=c.project(a)[3],nb=c.project(b)[3],near=c.dist*.09;
    if(na<near&&nb<near)return;
    if(na<near)a=R.add(a,R.mul(R.sub(b,a),(near-na)/(nb-na)));
    if(nb<near)b=R.add(b,R.mul(R.sub(a,b),(near-nb)/(na-nb)));
    const p=c.project(a),q=c.project(b);
    ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);
  }
  ctx.beginPath();
  for(let j=-50;j<=50;j++){
    const a=c.center[0]-(c.center[0]-c.home.center[0])%step,b=c.center[1]-(c.center[1]-c.home.center[1])%step,z=c.base;
    line([a+j*step,b-span,z],[a+j*step,b+span,z]);
    line([a-span,b+j*step,z],[a+span,b+j*step,z]);
  }
  ctx.stroke();
  // Fade the far end into the seamless studio background.
  ctx.globalCompositeOperation='destination-in';
  const horizon=c.cy-c.factor*c.dist*Math.tan(c.pitch*Math.PI/180);
  const fade=ctx.createLinearGradient(0,anchor[1],0,horizon||.001);
  fade.addColorStop(0,'#000');fade.addColorStop(.33,'#0009');fade.addColorStop(.74,'#0000');
  ctx.fillStyle=fade;ctx.fillRect(0,0,w,h);ctx.restore();
}
function shadow(ctx,off,c,scene){
  if(c.pitch<=0||!scene.pieces.length)return;
  const sc=.38,w=Math.ceil(c.w*sc),h=Math.ceil(c.h*sc);
  if(off.width!==w||off.height!==h){off.width=w;off.height=h;}
  const d=off.getContext('2d');d.setTransform(sc,0,0,sc,0,0);d.clearRect(0,0,c.w,c.h);d.fillStyle='#27221e';
  const size=c.unit*c.factor;
  for(const near of [false,true]){
    d.clearRect(0,0,c.w,c.h);
    for(const piece of scene.pieces){
      const pos=piece.verts.map(p=>{
        const z=Math.max(0,p[2]-c.base);
        const v=c.project([p[0]-.16*z,p[1]+.23*z,c.base]);
        v[2]=z;return v;
      });
      const indices=piece.indices;
      d.beginPath();
      for(let j=0;j<indices.length;j+=3){
        const a=pos[indices[j]],b=pos[indices[j+1]],e=pos[indices[j+2]];
        if(Math.min(a[3],b[3],e[3])<=0||near&&Math.min(a[2],b[2],e[2])>.08*c.unit)continue;
        if((b[0]-a[0])*(e[1]-a[1])<(b[1]-a[1])*(e[0]-a[0]))continue;
        d.moveTo(a[0],a[1]);d.lineTo(b[0],b[1]);d.lineTo(e[0],e[1]);d.closePath();
      }
      d.fill('nonzero');
    }
    ctx.save();ctx.globalAlpha=near?.37:.24;
    ctx.filter='blur('+clamp(size*(near?.009:.024),2,36)+'px)';ctx.drawImage(off,0,0,c.w,c.h);ctx.restore();
  }
}
function line(ctx,a,b,col,width=1){
  ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
}
function circle(ctx,p,r,color,stroke){
  ctx.beginPath();ctx.arc(p[0],p[1],r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  if(stroke){ctx.lineWidth=1.2;ctx.strokeStyle=stroke;ctx.stroke();}
}
function guides(ctx,c,model,scene,opts){
  const bones=scene.bones;
  const proj=(j,v)=>c.project(S.apply(bones[j],v));
  const points=bones.map((m,j)=>proj(j,[0,0,0]));
  if(opts.boxes)for(const box of model.boxes){
    const p=S.list(8,i=>proj(box.bone,box.min.map((x,j)=>i&(1<<j)?box.max[j]:x)));
    for(let i=0;i<8;i++)for(let k=1;k<=4;k*=2)if(i&k)line(ctx,p[i],p[i-k],box.bone===opts.bone?'#fb5600':'#00a17fbb',1.35);
  }
  if(opts.attach)for(const a of model.attachments){
    const p=proj(a.bone,a.origin);circle(ctx,p,5,'#ffd853','#523300');
    ctx.fillStyle='#383125';ctx.font='bold 12px Segoe UI';ctx.fillText('A'+a.id,p[0]+7,p[1]);
  }
  if(opts.rig){
    for(const b of model.bones)if(b.parent>=0){
      const a=points[b.parent],p=points[b.id],hot=b.id===opts.bone;
      line(ctx,a,p,'#22313ac9',hot?6:4);line(ctx,a,p,hot?'#ff6417':'#8ff4fc',hot?3.5:1.9);
    }
    points.forEach((p,j)=>circle(ctx,p,j===opts.bone?6:3.4,j===opts.bone?'#ff6512':'#ddffff','#243941'));
  }
  return points;
}
function axes(canvas,cam){
  const ctx=canvas.getContext('2d');ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,84,84);
  const center=[42,42],items=[];
  for(let j=0;j<3;j++){
    const dx=cam.right[j]*28,dy=-cam.up[j]*28;
    items.push({j,p:[42+dx,42+dy],depth:cam.eye[j],color:['#d05445','#37926b','#4379c9'][j]});
    if(j!==2)line(ctx,center,[42-dx*.7,42-dy*.7],'#73798076',1.4);
  }
  items.sort((a,b)=>a.depth-b.depth);
  // Spread labels where nearly parallel axes would cover each other.
  for(let k=0;k<3;k++)for(let j=0;j<k;j++){
    const a=items[k].p,b=items[j].p;
    if(Math.hypot(a[0]-b[0],a[1]-b[1])<19){
      if(Math.abs(a[0]-b[0])<15){
        const dy=a[1]<b[1]?-9:9;
        a[1]=clamp(a[1]+dy,9,75);b[1]=clamp(b[1]-dy,9,75);
      }else a[0]+=a[0]<b[0]?-5:5;
    }
  }
  for(const {p,color} of items)line(ctx,center,p,color,2);
  circle(ctx,center,3,'#535b60');
  for(const {p,color,j} of items){
    circle(ctx,p,8,color);ctx.fillStyle='white';ctx.font='bold 10px Segoe UI';
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('XYZ'[j],p[0],p[1]+.3);
  }
  return items;
}
function pickMesh(scene,c,x,y){
  let hit=null,best=-Infinity;
  for(const piece of scene.pieces){
    const v=piece.verts.map(p=>c.project(p)),idx=piece.indices;
    for(let k=0;k<idx.length;k+=3){
      const a=v[idx[k]],b=v[idx[k+1]],d=v[idx[k+2]];
      const area=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1]);
      if(Math.abs(area)<.00001)continue;
      const u=((b[1]-d[1])*(x-d[0])+(d[0]-b[0])*(y-d[1]))/area;
      const t=((d[1]-a[1])*(x-d[0])+(a[0]-d[0])*(y-d[1]))/area;
      if(u<0||t<0||u+t>1)continue;
      const z=u*a[2]+t*b[2]+(1-u-t)*d[2];
      if(z>best){best=z;hit=piece;}
    }
  }
  return hit;
}
class Viewer{
  constructor(container,pick){
    this.cam=new R.Camera();this.el=container;this.pick=pick;
    const get=s=>container.querySelector(s);
    this.bg=get('#floor');this.canvas=get('#surface');this.fg=get('#overlay');this.axes=get('#axes');
    this.shadow=document.createElement('canvas');
    this.render=renderer(this.canvas);
    this.opts={mode:'textured',grid:true,follow:true,rig:false,boxes:false,attach:false,bone:-1,selected:null};
    new ResizeObserver(()=>this.resize()).observe(container);
    this.interactions();
  }
  load(model,state,item){
    this.model=model;this.state=state;this.item=item;
    this.render.reset();this.opts.selected=null;this.opts.bone=-1;
    this.cam=new R.Camera(...R.angles(item));this.resize();
  }
  resize(){
    if(!this.model)return;
    const w=this.el.clientWidth,h=this.el.clientHeight;
    if(!w||!h)return;
    this.ratio=Math.min(2,window.devicePixelRatio||1);
    for(const canvas of [this.bg,this.canvas,this.fg]){
      const r=canvas===this.canvas&&!this.render.gl?1:this.ratio;
      canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
    }
    this.fit();
  }
  fit(reset=false){
    if(!this.model)return;
    if(reset)[this.cam.yaw,this.cam.pitch]=R.angles(this.item);
    const w=this.el.clientWidth,h=this.el.clientHeight;
    if(!w||!h)return;
    this.scene=R.pose(this.model,this.state);
    const mobile=w<510,margin=Math.min(.84,Math.max(.58,1-(mobile?128:104)/h));
    this.cam.fit(this.scene,w,h,margin,mobile?.045:.022);
    this.draw(false);
  }
  draw(repose=true){
    if(!this.model||!this.cam.corr)return;
    if(repose){
      this.scene=R.pose(this.model,this.state);
      this.cam.track(this.scene,this.opts.follow);
    }
    const {scene,cam:c,opts:o}=this;c.update();
    const ctx=canvas=>{
      const a=canvas.getContext('2d');a.setTransform(this.ratio,0,0,this.ratio,0,0);a.clearRect(0,0,c.w,c.h);return a;
    };
    const bg=ctx(this.bg);
    if(o.grid)floorGrid(bg,c);
    shadow(bg,this.shadow,c,scene);
    this.render.draw(scene,c,o.mode,o.selected);
    const fg=ctx(this.fg);
    this.bonePoints=guides(fg,c,this.model,scene,o);
    this.axisPoints=axes(this.axes,c);
    this.el.classList.toggle('nothing',scene.pieces.length===0);
  }
  interactions(){
    const el=this.canvas,active=new Map();let moved=false,start,pinch=0;
    const dist=()=>{const [a,b]=[...active.values()];return Math.hypot(a[0]-b[0],a[1]-b[1]);};
    el.oncontextmenu=e=>e.preventDefault();
    el.onpointerdown=e=>{
      el.setPointerCapture(e.pointerId);active.set(e.pointerId,[e.clientX,e.clientY]);
      if(active.size===1){start=[e.clientX,e.clientY];moved=false;}
      if(active.size===2){pinch=dist();moved=true;}
    };
    el.onpointermove=e=>{
      if(!active.has(e.pointerId))return;
      const c=this.cam,[x,y]=active.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y;
      active.set(e.pointerId,[e.clientX,e.clientY]);
      if(Math.hypot(e.clientX-start[0],e.clientY-start[1])>3)moved=true;
      if(active.size>=2){
        const d=dist();c.zoom=clamp(c.zoom*d/(pinch||d||1),.12,12);pinch=d;
        c.pan[0]+=dx*.5;c.pan[1]+=dy*.5;
      }else if(e.buttons!==1||e.shiftKey){c.pan[0]+=dx;c.pan[1]+=dy;}
      else{c.yaw-=dx*.48;c.pitch=clamp(c.pitch+dy*.38,-89.9,89.9);}
      this.draw(false);
    };
    el.onpointercancel=e=>active.delete(e.pointerId);
    el.onpointerup=e=>{
      active.delete(e.pointerId);
      if(!this.scene||moved||e.button!==0)return;
      const rect=el.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
      if(this.opts.rig){
        let best=15,found=-1;
        this.bonePoints.forEach((p,k)=>{const d=Math.hypot(x-p[0],y-p[1]);if(d<best){found=k;best=d;}});
        if(found>=0){this.pick('bone',found);return;}
      }
      this.pick('mesh',pickMesh(this.scene,this.cam,x,y));
    };
    el.addEventListener('wheel',e=>{
      e.preventDefault();
      const c=this.cam,prev=c.zoom;
      c.zoom=clamp(prev*Math.exp(-e.deltaY*.0014),.12,12);
      const r=el.getBoundingClientRect(),ratio=c.zoom/prev;
      c.pan[0]+=(1-ratio)*(e.clientX-r.left-c.w/2-c.pan[0]);
      c.pan[1]+=(1-ratio)*(e.clientY-r.top-c.h*(.5+c.shift)-c.pan[1]);
      this.draw(false);
    },{passive:false});
    el.ondblclick=()=>{this.pick('mesh',null);this.fit(true);};
    this.axes.onclick=e=>{
      const r=this.axes.getBoundingClientRect(),x=(e.clientX-r.left)*84/r.width,y=(e.clientY-r.top)*84/r.height;
      const p=this.axisPoints.find(a=>Math.hypot(a.p[0]-x,a.p[1]-y)<12);
      if(p){this.cam.yaw=[0,90,0][p.j];this.cam.pitch=p.j===2?89.9:0;this.fit();}else this.fit(true);
    };
  }
}
root.Viewer=Viewer;
})(window);
