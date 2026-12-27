// Orthographic inspection and perspective projection share the BSP's native XYZ axes.
(function(root){
'use strict';
const rad=Math.PI/180;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const shift=(a,b,n)=>a.map((v,i)=>v+b[i]*n);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
class Camera {
  constructor(w,h){
    this.w=w;this.h=h;this.center=[0,0,0];this.zoom=1;this.base=1;this.fov=50;
    this.orient(35,40,false);
  }
  orient(yaw,pitch,perspective=this.perspective){
    this.yaw=(yaw+360)%360;this.pitch=pitch;this.perspective=perspective;
    const c=Math.cos(yaw*rad),s=Math.sin(yaw*rad),v=Math.sin(pitch*rad),h=Math.cos(pitch*rad);
    this.right=[c,s,0]; this.up=[-s*v,c*v,h];this.back=[s*h,-c*h,v];
  }
  get scale(){return this.base*this.zoom;}
  get distance(){return this.focal/this.scale;}
  get focal(){return this.h/(2*Math.tan(this.fov*rad*.5));}
  fit(scene,padx=42,pady=77){
    const points=scene.extents;
    let l=Infinity,r=-Infinity,t=-Infinity,b=Infinity,front=-Infinity,far=Infinity;
    for(const p of points){
      const x=dot(p,this.right),y=dot(p,this.up),d=dot(p,this.back);
      l=Math.min(x,l);r=Math.max(x,r);t=Math.max(y,t);b=Math.min(b,y);front=Math.max(front,d);far=Math.min(far,d);
    }
    const mins=(r+l)/2,mids=(b+t)/2,depth=(front+far)/2;
    this.center=this.right.map((v,j)=>v*mins+this.up[j]*mids+this.back[j]*depth);
    const width=Math.max(this.w-2*padx,this.w*.58),height=Math.max(this.h-2*pady,this.h*.52);
    this.base=Math.min(width/(r-l||1),height/(t-b||1));this.zoom=1;
    if(this.perspective){
      let distance=0;
      for(const p of points){
        const x=Math.abs(dot(p,this.right)-mins),y=Math.abs(dot(p,this.up)-mids);
        distance=Math.max(distance,dot(p,this.back)-depth+2*this.focal*Math.max(x/width,y/height));
      }
      this.base=this.focal/distance;
    }
  }
  project(p) {
    const v=sub(p,this.center),z=dot(v,this.back),ratio=this.perspective?this.focal/(this.distance-z):this.scale;
    return [this.w/2+dot(v,this.right)*ratio,this.h/2-dot(v,this.up)*ratio,ratio];
  }
  pan(dx,dy){this.center=shift(shift(this.center,this.right,-dx/this.scale),this.up,dy/this.scale);}
  zoomAt(f,x=this.w*.5,y=this.h*.5){
    const prev=this.zoom;
    this.zoom=clamp(this.zoom*f,.15,80);
    this.pan((x-this.w*.5)*(1-this.zoom/prev),(y-this.h*.5)*(1-this.zoom/prev));
  }
  ray(x,y){
    const offset=shift(shift([0,0,0],this.right,(x-this.w/2)/this.scale),this.up,(this.h/2-y)/this.scale);
    if(this.perspective)return [shift(this.center,this.back,this.distance),shift(offset,this.back,-this.distance)];
    return [shift(this.center,offset,1),this.back];
  }
  intersect(x,y,p,normal){
    const [origin,dir]=this.ray(x,y),div=dot(normal,dir);
    if(Math.abs(div)<1e-7)return null;
    return shift(origin,dir,dot(normal,sub(p,origin))/div);
  }
}
// Pack indexed WAD and studio textures into one filtered atlas with wrapped gutters.
function allocate(items,padding,limit=4096){
  const align=padding>=4?8:1;
  const round=x=>Math.ceil(x/align)*align;
  const area=items.reduce((a,t)=>a+round(t.w+padding*2)*round(t.h+padding*2),0);
  const width=Math.min(limit,2**Math.ceil(Math.log2(Math.max(256,Math.sqrt(area)*1.05,...items.map(t=>t.w+padding*2)))));
  let x=0,y=0,bottom=0;
  for(const t of [...items].sort((a,b)=>b.h-a.h)){
    const w=round(t.w+padding*2),h=round(t.h+padding*2);
    if(x+w>width){x=0;y=bottom;}
    t.x=x+padding;t.y=y+padding;bottom=Math.max(bottom,y+h);x+=w;
  }
  const height=round(Math.max(8,bottom));
  return {width,height,data:new Uint8Array(width*height*4)};
}
function atlasFor(scene,materials,models){
  const table=new Map();
  for(const key of scene.textures){
    const record=LIBRARY.materials[key];
    if(!record)continue;
    const [w,h,o]=record;
    table.set(key,{key,w,h,masked:key.startsWith('{'),index:materials.subarray(o,o+w*h),palette:materials.subarray(o+w*h,o+w*h+768)});
  }
  for(const model of models.values())for(const t of model.textures)table.set(t.key,t);
  const pad=4,atlas=allocate([...table.values()],pad);
  const dest=atlas.data;
  for(const t of table.values()){
    const {w,h,index,palette,masked,x,y}=t;
    for(let v=-pad;v<h+pad;v++){
      let write=((v+y)*atlas.width+x-pad)*4;
      const row=((v+h)%h)*w;
      for(let u=-pad;u<w+pad;u++){
        const id=index[row+(u+w)%w],a=id*3,alpha=masked&&id===255?0:255;
        dest[write++]=alpha?palette[a]:0;dest[write++]=alpha?palette[a+1]:0;dest[write++]=alpha?palette[a+2]:0;dest[write++]=alpha;
      }
    }
  }
  return {atlas,table};
}
const stride=24;
const slots=style=>[style?.[0]??63,style?.[1]??63,style?.[2]??63,style?.[3]??63];
function buffersFor(scene,table,models){
  const vertices=[],indices=[],lines=[];
  const ranges={};
  function segment(name,make){
    const start=indices.length,line=lines.length;
    make();
    ranges[name]={start,count:indices.length-start,line,edges:lines.length-line};
  }
  scene.extents=[];
  function face(f){
    const {normal,owner,points,light}=f;
    const mat=table.get(f.tex)||{w:1,h:1,x:0,y:0},base=vertices.length/stride;
    const alpha=+owner.p.rendermode===2||+owner.p.rendermode===5?Math.max(.15,Number(owner.p.renderamt||160)/255):1;
    for(let j=0;j<points.length;j++){
      const p=points[j],s=p[3],t=p[4];
      const ls=light?light.x+.5+s/16-light.s0:-1,lt=light?light.y+.5+t/16-light.t0:-1;
      vertices.push(p[0],p[1],p[2],s/mat.w,t/mat.h,mat.x,mat.y,mat.w,mat.h,ls,lt,...normal,owner.id,f.id,alpha,0,...slots(light?.style),owner.id,owner.id);
      if(j>=2)indices.push(base,base+j-1,base+j);
      lines.push(base+j,base+(j+1)%points.length);
      if(!f.model&&!f.hidden)scene.extents.push(p);
    }
  }
  const group=f=>f.owner.volume?(f.owner.isTrigger?'volumes':'utility'):f.hidden?'tools':!f.model?'world':+f.owner.p.rendermode===2||+f.owner.p.rendermode===5?'glass':'brushes';
  for(const name of ['world','brushes','glass','tools','volumes','utility']){
    segment(name,()=>{
      for(const f of scene.faces)if(group(f)===name)face(f);
    });
  }
  if(!scene.extents.length)scene.extents=scene.vertices;
  const sample=AtlasLighting.groundSampler(scene);
  scene.joints=scene.entities.length;
  scene.rigs=[];
  for(const type of ['props','actors','spawns']){
    segment(type,()=>{
      for(const e of type==='spawns'?scene.entities.concat(scene.practice||[]):scene.entities){
        const model=models.get(Studio.fileFor(e));
        const kata=e.c==='monster_endboss'&&type==='spawns';
        if(!model||!e.pos||!kata&&type!==(e.c==='monstermaker'||e.practice?'spawns':['encounter','pickup'].includes(e.type)?'actors':'props'))continue;
        const m=Studio.placement(e),ground=sample(e.pos),styles=slots(ground?.style);
        e.groundLight=ground;
        if(type!=='spawns')e.preview=model.file;
        const slot=scene.joints;
        scene.joints+=model.bones.length;
        // The second torso includes the Kata pod. Only the live combat
        // pass draws it and only until the tank has disabled the cannon.
        if(kata)scene.rigs.find(r=>r.e===e).podSlot=slot;
        else scene.rigs.push({e,slot,model,bind:model.bones.map(b=>Studio.inverse(Studio.compose(m,b)))});
        for(const {mesh,texture:t} of Studio.meshes(model,kata?{p:{...e.p,body:1}}:e)){
          const base=vertices.length/stride;
          for(const v of mesh.verts){
            const p=Studio.apply(m,...v.pos),n=Studio.apply(m,...v.normal,0);
            vertices.push(...p,v.s/t.w,v.t/t.h,t.x,t.y,t.w,t.h,ground?.x??-1,ground?.y??-1,...n,e.id,-1,1,1,...styles,slot+v.joint,slot+v.normalJoint);
          }
          for(let j=0;j<mesh.indices.length;j+=3){
            const a=base+mesh.indices[j],b=base+mesh.indices[j+1],c=base+mesh.indices[j+2];
            indices.push(a,b,c);lines.push(a,b,b,c,c,a);
          }
        }
      }
    });
  }
  return {ranges,vertices:new Float32Array(vertices),indices:new Uint32Array(indices),lines:new Uint32Array(lines)};
}
// Keep varyings smooth. Flat interpolation can produce incorrect indexed lines
// on the D3D11 backend. A polygon's record and atlas rectangle are constant.
const vs=`
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec2 uv;
layout(location=2) in vec4 tile;
layout(location=3) in vec2 luxel;
layout(location=4) in vec3 normal;
layout(location=5) in vec4 info;
layout(location=6) in vec4 styleIDs;
layout(location=7) in vec2 joints;
uniform highp sampler2D poses;
uniform int playback;
vec3 deformed(vec3 p,float joint,float w){
  int k=int(joint);
  ivec2 a=ivec2(3*(k&127),k>>7);
  vec4 v=vec4(p,w);
  return vec3(dot(texelFetch(poses,a,0),v),dot(texelFetch(poses,a+ivec2(1,0),0),v),dot(texelFetch(poses,a+ivec2(2,0),0),v));
}
uniform vec3 rightV,upV,backV,center;
uniform vec4 view;
uniform mat4 lightVP;
uniform float weights[64];
out vec3 vPos,vNorm;
out vec2 vUV,vLuxel;
out vec4 vTile,vInfo,vWeights;
void main(){
  vec3 point=pos,n=normal;
  if(playback!=0&&joints.x>0.){
    point=deformed(pos,joints.x,1.);
    n=deformed(normal,joints.y,0.);
  }
#ifdef CAST
  gl_Position=lightVP*vec4(point,1.);
#else
  vec3 d=point-center;
  float z=dot(d,backV),dist=view.z-z;
  vec2 xy=vec2(dot(d,rightV),dot(d,upV))*view.xy;
  if(view.w>0.)gl_Position=vec4(xy,dist*1.00001-2.,dist);
  else gl_Position=vec4(xy,-z/40000.,1.);
  ivec4 k=ivec4(styleIDs);
  vWeights=vec4(weights[k.x],weights[k.y],weights[k.z],weights[k.w]);
#endif
  vPos=point;vUV=uv;vLuxel=luxel;vTile=tile;vNorm=n;vInfo=info;
}
`;
const fs=`
precision highp float;
precision highp int;
in vec3 vPos,vNorm;
in vec2 vUV,vLuxel;
in vec4 vTile,vInfo,vWeights;
out vec4 color;
uniform vec3 backV,center,tint;
uniform vec4 view;
uniform vec2 cut,picked;
uniform sampler2D materials;
uniform highp sampler2D removed;
uniform int mode,pass,style,focus,solo;
#ifndef CAST
uniform highp sampler2DArray lights;
uniform highp sampler2DShadow sunlight;
uniform mat4 lightVP;
uniform vec3 sun;
uniform float shadowBias,exposure,fill,keyStrength;
uniform int lighting,shadows;
uniform vec4 lamp;
uniform int footCount;
uniform vec4 feet[10];

vec3 lightmap(){
  if(vLuxel.x<0.)return vec3(.28);
  vec2 st=vLuxel/vec2(textureSize(lights,0).xy);
  vec3 value=textureLod(lights,vec3(st,0.),0.).rgb*vWeights.x;
  if(vWeights.y>0.)value+=textureLod(lights,vec3(st,1.),0.).rgb*vWeights.y;
  if(vWeights.z>0.)value+=textureLod(lights,vec3(st,2.),0.).rgb*vWeights.z;
  if(vWeights.w>0.)value+=textureLod(lights,vec3(st,3.),0.).rgb*vWeights.w;
  return max(value,vec3(0.));
}

float visibility(float nl){
  if(shadows==0)return 1.;
  vec3 p=(lightVP*vec4(vPos,1.)).xyz*.5+.5;
  if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.))))return 1.;
  p.z-=shadowBias*(.38+min(3.,1.1*(1.-nl)/max(.08,nl)));
  vec2 d=vec2(.68)/vec2(textureSize(sunlight,0));
  return .25*(texture(sunlight,p+vec3( d.x, d.y,0.))+
              texture(sunlight,p+vec3(-d.x, d.y,0.))+
              texture(sunlight,p+vec3( d.x,-d.y,0.))+
              texture(sunlight,p+vec3(-d.x,-d.y,0.)));
}

vec3 illumination(vec3 n,vec3 v){
  if(lighting==0)return vec3(1.);
  vec3 authored=pow(lightmap(),vec3(.66));
  bool studio=vInfo.w>.5;
  if(studio)authored=mix(authored,vec3(.36),.20);
  float up=max(0.,n.z);
  float modelShade=studio?.76+.16*up+.19*max(0.,dot(n,v)):1.;
  if(lighting==1)return (.12+1.85*authored)*modelShade;
  float facing=clamp(dot(n,sun),0.,1.);
  float key=facing>.001?keyStrength*facing*visibility(facing):0.;
  float peak=max(authored.r,max(authored.g,authored.b));
  vec3 base=1.52*authored*modelShade/(1.+.20*peak);
  // The map already contains direct light. Leave more of the dynamic
  // lighting budget to the surfaces that actually need it.
  float headroom=1.-.56*min(1.,peak);
  // Neutral, slightly cool fill keeps shadow detail in deep cutaways.
  base+=vec3(.94,.99,1.06)*fill*(.74+.20*up+.15*max(0.,dot(n,v)))*headroom;
  base+=vec3(1.,.97,.91)*key*headroom;
  if(lamp.w>0.){
    vec3 toLight=lamp.xyz-vPos;
    float r2=dot(toLight,toLight);
    float fade=max(0.,1.-r2/(lamp.w*lamp.w));
    float diffuse=max(0.,dot(n,toLight)*inversesqrt(max(1.,r2)));
    base+=vec3(1.,.94,.81)*fade*fade*(.13+.90*diffuse)*headroom/(1.+4.*r2/(lamp.w*lamp.w));
  }
  // Short-range contact shade follows actors over the actual BSP floors.
  if(!studio&&n.z>.55&&footCount>0){
    float contact=0.;
    for(int i=0;i<10;i++){
      if(i>=footCount)break;
      vec3 d=vPos-feet[i].xyz;
      d.z*=2.1;
      float falloff=max(0.,1.-dot(d,d)*feet[i].w);
      contact=max(contact,falloff*falloff);
    }
    base*=1.-.55*contact;
  }
  return base;
}
#endif

void main(){
  vec3 v=view.w>0.?normalize(center+backV*view.z-vPos):backV;
  vec3 n=vNorm*inversesqrt(max(dot(vNorm,vNorm),.00001));
  bool chosen=(picked.x>=0.&&abs(vInfo.x-picked.x)<.25)||(picked.y>=0.&&abs(vInfo.y-picked.y)<.25);
  int idx=int(round(vInfo.y));
  if(idx>=0&&texelFetch(removed,ivec2(idx&255,idx>>8),0).r>.5&&!chosen)discard;
  if(solo==1&&!chosen)discard;
  if(vPos.z<cut.x||vPos.z>cut.y)discard;
#ifndef CAST
  if(pass==3||pass==4){
    if(!chosen&&focus==1)discard;
    if(pass==4){color=vec4(chosen?tint:vec3(.75,.51,1.),chosen?.92:.55);return;}
    color=vec4(chosen?tint:vec3(.58,.32,.99),chosen?.18:.085);return;
  }
  if(pass==5){if(!chosen)discard;color=vec4(tint,.93);return;}
  if(pass==6){color=vec4(.38,.76,.85,.42);return;}
#endif
  // The shadow pass observes the same visibility rules as the cutaway.
  if(style==1&&vInfo.w<.5&&n.z<.40)discard;
  if(style!=2&&vInfo.w<.5&&dot(n,v)<=0.)discard;
  vec2 size=vec2(textureSize(materials,0)),span=vTile.zw/size;
  vec2 uv=vTile.xy/size+fract(vUV)*span;
  vec4 tex=textureGrad(materials,uv,dFdx(vUV)*span,dFdy(vUV)*span);
  if(tex.a<.34&&mode==0)discard;
#ifdef CAST
  color=vec4(1.);
#else
  if(pass==2){
    int key=int(round(vInfo.y<0.?65536.+vInfo.x:vInfo.y+1.));
    color=vec4(float(key&255),float((key>>8)&255),float((key>>16)&255),255.)/255.;return;
  }
  if(pass==1){color=vec4(chosen?tint:vec3(.45,.79,.86),chosen?1.:.74);return;}
  if(style==2&&dot(n,v)<0.)n=-n;
  vec3 albedo=mode==1?vec3(.59,.64,.68):tex.rgb/max(.3,tex.a);
  vec3 result=albedo*illumination(n,v)*exposure;
  if(lighting!=0)result=mix(result,vec3(.57)+.43*(1.-exp(-max(result-.57,vec3(0.))/.43)),step(.57,result));
  if(mode==2)result=vec3(.068,.098,.115)*(.8+.4*dot(n,vec3(-.38,.48,.79)));
  if(chosen)result=mix(result,tint,.43);
  color=vec4(result,vInfo.z);
#endif
}
`;
function makeProgram(gl,casting){
  const program=gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,'#version 300 es\n'+(casting?'#define CAST\n':'')+src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u={};
  for(const key of ['center','view','upV','rightV','backV','cut','mode','pass','style','focus','picked','tint','solo','exposure',
    'lights','materials','removed','lightVP','sunlight','sun','fill','keyStrength','lighting','shadows','shadowBias','lamp','poses','playback']){
    u[key]=gl.getUniformLocation(program,key);
  }
  u.weights=gl.getUniformLocation(program,'weights[0]');
  u.feet=gl.getUniformLocation(program,'feet[0]');u.footCount=gl.getUniformLocation(program,'footCount');
  gl.uniform1i(u.poses,4);
  gl.uniform1i(u.materials,0);gl.uniform1i(u.lights,1);gl.uniform1i(u.removed,2);gl.uniform1i(u.sunlight,3);
  return {program,u};
}
class Renderer {
  constructor(canvas){
    this.canvas=canvas;
    const gl=this.gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(!gl)throw Error('WebGL 2 is unavailable. Try a current version of Edge or Chrome with graphics acceleration enabled.');
    this.caster=makeProgram(gl,true);this.main=makeProgram(gl,false);
    this.removed=gl.createTexture();
    this.poses=gl.createTexture();
    this.shadowMap=gl.createTexture();this.shadowBuffer=gl.createFramebuffer();
    this.shadowSize=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE));
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.shadowMap);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,this.shadowSize,this.shadowSize,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.shadowMap,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    this.hasShadowMap=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    this.vb=gl.createBuffer();this.tri=gl.createBuffer();this.wire=gl.createBuffer();
    this.textures=[gl.createTexture(),gl.createTexture()];
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vb);let next=0;
    [3,2,4,2,3,4,4,2].forEach((n,j)=>{
      gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,n,gl.FLOAT,false,stride*4,next*4);next+=n;
    });
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);gl.disable(gl.DITHER);
  }
  load(scene,materials,models){
    const gl=this.gl;
    const {atlas,table}=atlasFor(scene,materials,models);
    // Assign every chart's location BEFORE writing the vertex coordinates.
    const maps=AtlasLighting.atlasFor(scene,allocate);
    const data=buffersFor(scene,table,models);
    this.scene=scene;this.sunKey=null;
    this.ranges=data.ranges;
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.poses);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,384,Math.ceil(scene.joints/128),0,gl.RGBA,gl.FLOAT,null);
    this.mask=new Uint8Array(Math.ceil(scene.faces.length/256)*256);
    this.hideFaces([]);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.textures[0]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,atlas.width,atlas.height,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas.data);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,3);gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.textures[1]);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,maps.width,maps.height,maps.depth,0,gl.RGBA,gl.UNSIGNED_BYTE,maps.data);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vb);gl.bufferData(gl.ARRAY_BUFFER,data.vertices,gl.STATIC_DRAW);
    for(const [buf,arr] of [[this.tri,data.indices],[this.wire,data.lines]]){
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buf);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,arr,gl.STATIC_DRAW);
    }
    const error=gl.getError();
    if(error)throw Error('Geometry upload failed ('+error+').');
  }
  hideFaces(operations){
    const gl=this.gl;
    this.shadowKey=null;
    this.mask.fill(0);
    for(const ids of operations)for(const id of ids)this.mask[id]=255;
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,this.removed);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,this.mask.length/256,0,gl.RED,gl.UNSIGNED_BYTE,this.mask);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  }
  setView(cam,o,shader){
    const gl=this.gl,u=shader.u;
    gl.useProgram(shader.program);
    gl.uniform1i(u.playback,o.poses?1:0);
    gl.uniform3fv(u.center,cam.center);gl.uniform3fv(u.rightV,cam.right);gl.uniform3fv(u.upV,cam.up);gl.uniform3fv(u.backV,cam.back);
    const k=(cam.perspective?cam.focal:cam.scale)*2;
    gl.uniform4f(u.view,k/cam.w,k/cam.h,cam.distance,cam.perspective?1:0);
    gl.uniform2f(u.cut,o.low,o.high);gl.uniform1i(u.mode,o.mode);gl.uniform1i(u.style,o.style);
    gl.uniform2f(u.picked,o.entity,o.face);gl.uniform3fv(u.tint,o.tint||[1,.6,.25]);
    gl.uniform1i(u.focus,o.volumes?0:1);gl.uniform1i(u.solo,o.solo?1:0);
    gl.uniformMatrix4fv(u.lightVP,false,this.frame.matrix);
  }
  cast(cam,o,opaque){
    // Reuse the shadow buffer for animation ticks, panning and lighting
    // adjustments that do not affect which surfaces block the key light.
    const key=[this.sunKey,cam.yaw,cam.pitch,cam.perspective?cam.center.join(',')+','+cam.distance:'ortho',
      o.low,o.high,o.style,o.mode,o.brushes,o.props,o.actors,o.solo,o.entity,o.face].join('/');
    if(key===this.shadowKey)return;
    const gl=this.gl;this.setView(cam,o,this.caster);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowBuffer);
    gl.viewport(0,0,this.shadowSize,this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.tri);
    for(const kind of opaque){
      const a=this.ranges[kind];if(a.count)gl.drawElements(gl.TRIANGLES,a.count,gl.UNSIGNED_INT,4*a.start);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    this.shadowKey=key;
  }
  render(cam,o,picking=false,now=performance.now()){
    const gl=this.gl,u=this.main.u;
    const opaque=['world',...['brushes','props','actors'].filter(key=>o[key])];
    if(o.poses){
      opaque.push('spawns');
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.poses);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,384,o.poses.length/1536,gl.RGBA,gl.FLOAT,o.poses);
    }
    const angle=o.direction??218,height=o.elevation??54,sunKey=angle+','+height;
    if(this.sunKey!==sunKey){
      this.sunKey=sunKey;
      this.frame=AtlasLighting.sunFrame(this.scene.extents,angle,height,this.shadowSize);
    }
    gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
    const shadows=!picking&&o.mode!==2&&o.lightMode===2&&o.shadows&&o.strength>0&&this.hasShadowMap;
    if(shadows)this.cast(cam,o,opaque);
    gl.viewport(0,0,this.canvas.width,this.canvas.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    this.setView(cam,o,this.main);
    gl.uniform1fv(u.weights,AtlasLighting.weightsFor(this.scene.lighting,o.animate,now/1000));
    gl.uniform1i(u.lighting,o.lightMode);
    gl.uniform1f(u.exposure,2**(o.ev??0));
    gl.uniform1f(u.fill,o.fill??.48);
    gl.uniform1f(u.keyStrength,o.strength??.65);
    gl.uniform3fv(u.sun,this.frame.sun);
    gl.uniform1i(u.shadows,shadows?1:0);gl.uniform1f(u.shadowBias,this.frame.bias);
    gl.uniform4fv(u.lamp,o.lamp||[0,0,0,0]);
    gl.uniform1i(u.footCount,o.feet?.length/4||0);
    if(o.feet?.length)gl.uniform4fv(u.feet,o.feet);
    const draw=(kind,pass,line=false)=>{
      const a=this.ranges[kind];if(!a.count)return;
      gl.uniform1i(u.pass,pass);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,line?this.wire:this.tri);
      gl.drawElements(line?gl.LINES:gl.TRIANGLES,line?a.edges:a.count,gl.UNSIGNED_INT,4*(line?a.line:a.start));
    };
    const glass=o.brushes&&this.ranges.glass.count;
    for(const key of opaque)draw(key,picking?2:0);
    if(!picking)gl.enable(gl.BLEND);
    if(glass)draw('glass',picking?2:0);
    if(picking)return;
    if(o.mode===2){
      for(const key of opaque)draw(key,1,true);
      if(glass)draw('glass',1,true);
    }
    gl.disable(gl.DEPTH_TEST);
    if(o.tools){draw('tools',6,true);draw('utility',6,true);}
    if(o.volumes||o.selectedVolume){draw('volumes',3);draw('volumes',4,true);}
    if(o.entity>=0||o.face>=0){
      if(o.selectedVolume)draw('utility',5,true);
      if(!o.selectedVolume){
        if(o.face>=0)draw('world',5,true);
        draw('brushes',5,true);draw('tools',5,true);
      }
      if(glass)draw('glass',5,true);
    }
  }
  pick(cam,o,x,y){
    const gl=this.gl,pixel=new Uint8Array(4);
    const ix=Math.floor(x*this.canvas.width/cam.w),iy=this.canvas.height-1-Math.floor(y*this.canvas.height/cam.h);
    gl.enable(gl.SCISSOR_TEST);gl.scissor(ix,iy,1,1);this.render(cam,o,true);
    gl.readPixels(ix,iy,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);gl.disable(gl.SCISSOR_TEST);
    if(pixel[3]<254)return null;
    const key=pixel[0]+256*pixel[1]+65536*pixel[2];
    return key>=65536?{entity:key-65536}:key?{face:key-1}:null;
  }
}
root.Engine={Camera,Renderer,shift,sub,clamp,dot,rad};
})(globalThis);
