// A depth-isolated, camera-space pass for the local V models. The level renderer
// retains its texture bindings, vertex array and original animation palette.
(function(root){
'use strict';
const vertex=`#version 300 es
precision highp float;
layout(location=0)in vec3 p;
layout(location=1)in vec3 n;
layout(location=2)in vec2 st;
layout(location=3)in vec2 joints;
uniform vec4 pose[192];
uniform vec4 framing;
uniform vec3 drift;
out vec2 uv;
out vec3 normal,eye;
vec3 moveVertex(vec3 v,float j,float weight){
  int k=int(j)*3;
  vec4 a=vec4(v,weight);
  return vec3(dot(a,pose[k]),dot(a,pose[k+1]),dot(a,pose[k+2]));
}
void main(){
  vec3 q=moveVertex(p,joints.x,1.)+drift;
  uv=st;
  normal=moveVertex(n,joints.y,0.);
  eye=-q;
  gl_Position=vec4(-q.y*framing.x+q.x*framing.z,q.z*framing.y+q.x*framing.w,q.x*.998-.9,q.x);
}`;
const fragment=`#version 300 es
precision highp float;
uniform sampler2D skin;
uniform bool chrome;
uniform vec3 glow;
uniform float brightness;
in vec3 normal,eye;
in vec2 uv;
out vec4 color;
void main(){
  vec3 n=normalize(normal),v=normalize(eye);
  vec2 coordinates=chrome?vec2(.5)+.48*reflect(-v,n).yz:uv;
  vec4 paint=texture(skin,coordinates);
  if(paint.a<.48)discard;
  float edge=pow(1.-abs(dot(n,v)),3.);
  float diffuse=.67+.45*max(0.,dot(n,normalize(vec3(-.2,.3,1.))))+.14*max(0.,dot(n,v));
  vec3 albedo=paint.rgb*(diffuse*brightness+glow*(.42+.8*max(0.,n.x)));
  color=vec4(albedo+vec3(.075,.09,.115)*edge,1.);
}`;
function setup(gl){
  const program=gl.createProgram();
  for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const sh=gl.createShader(kind);gl.shaderSource(sh,source);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);gl.deleteShader(sh);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const uniforms={};
  for(const k of ['pose[0]','framing','drift','skin','brightness','glow','chrome'])uniforms[k]=gl.getUniformLocation(program,k);
  return {program,uniforms};
}
function meshData(gl,model,body,cache){
  const draws=[];
  for(const {mesh,texture:t} of Studio.meshes(model,{p:{body}})){
    if(!cache.has(t)){
      const tex=gl.createTexture(),data=new Uint8Array(t.w*t.h*4);
      for(let i=0;i<t.index.length;i++){
        const id=t.index[i],k=i*4;
        data[k]=t.palette[id*3];data[k+1]=t.palette[id*3+1];data[k+2]=t.palette[id*3+2];data[k+3]=t.masked&&id===255?0:255;
      }
      gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,t.w,t.h,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
      gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      cache.set(t,tex);
    }
    const vao=gl.createVertexArray(),vbo=gl.createBuffer(),ibo=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo);
    const data=new Float32Array(mesh.verts.length*10);
    mesh.verts.forEach((v,j)=>data.set([...v.pos,...v.normal,v.s/t.w,v.t/t.h,v.joint,v.normalJoint],10*j));
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(mesh.indices),gl.STATIC_DRAW);
    let offset=0;
    [3,3,2,2].forEach((size,j)=>{
      gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,size,gl.FLOAT,false,40,offset);offset+=size*4;
    });
    draws.push({vao,tex:cache.get(t),chrome:t.chrome,count:mesh.indices.length});
  }
  gl.bindVertexArray(null);
  return draws;
}
const tip=[[38,-1,-20],[25,-6,-6],[75,-10,-12],[75,-22,-12],[71,-14,-12],[57,-16,-13],[60,-9,-12],[43,-12,-18]];
class Arms{
  constructor(gl){
    this.gl=gl;this.items=new Map();this.cache=new Map();Object.assign(this,setup(gl));
    this.muzzle=[.6,.65];this.skinning=new Float32Array(64*12);
    this.loaded=Promise.all(ARSENAL.map(async (w,i)=>{
      const model=await loadHeldModel(w.file);
      if(model.bones.length>64)throw Error('Too many joints for '+w.name);
      this.items.set(i,{model,reverse:model.bones.map(Studio.inverse),bodies:new Map()});
    }));
  }
  render(game,cam){
    const item=this.items.get(game.slot);
    if(!item||game.dead||game.scoped||game.vehicle.active||game.s.camera||game.j.scene&&!game.story.interludeEnd)return;
    const {model,bodies,reverse}=item,gl=this.gl,u=this.uniforms,time=game.s.t;
    const alt=game.mode,slot=game.slot,age=time-game.seqAt,playing=game.ready&&age<game.seqSpan;
    const idle=slot===0&&alt?'idleknife':slot===4?'idlesubduel':'idle';
    const action=playing&&model.sequences.find(a=>a.name===game.sequence);
    const seq=action||model.sequences.find(a=>a.name===idle)||model.sequences[0];
    const bones=model.poseAt(seq,action?age/game.seqSpan*seq.duration:time,!action);
    for(let i=0;i<bones.length;i++)this.skinning.set(Studio.compose(bones[i],reverse[i]),i*12);
    const body=slot===0?alt:slot===1?+(alt===1):slot===3?Workbench.options(game)[1]:
      slot===6?2*Workbench.options(game)[1]+Number(!game.cell.rounds):
      slot===7?!game.cell.rounds?2:Number(alt===2):0;
    gl.activeTexture(gl.TEXTURE5);
    if(!bodies.has(body))bodies.set(body,meshData(gl,model,body,this.cache));
    gl.useProgram(this.program);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND);
    gl.uniform1i(u.skin,5);gl.uniform4fv(u['pose[0]'],this.skinning);
    const ratio=cam.w/cam.h,y=slot===0?1.17:1.42,x=y/Math.max(1.25,ratio);
    const dip=game.reloadAt&&!action?Math.sin(Math.PI*(game.reloadAt-time)/game.w.load)*.6:0;
    const drift=[-game.kick*1.2,Math.sin(game.walkCycle)*game.motion*.37,.11*Math.sin(time*2.5)+Math.cos(game.walkCycle*2)*game.motion*.25];
    const shiftX=(slot===0?0:.115)*Math.min(ratio,1),shiftY=-.09+game.kick*.057-dip;
    const attachment=model.attachments[slot===3?game.cell.rounds%2:0];
    const end=attachment&&bones[attachment.bone]?Studio.apply(bones[attachment.bone],...attachment.point):tip[slot];
    const [dx,dy,dz]=end[0]>6?end:tip[slot];
    this.muzzle=[.5+.5*(shiftX-(dy+drift[1])*x/(dx+drift[0])),.5-.5*(shiftY+(dz+drift[2])*y/(dx+drift[0]))];
    gl.uniform4f(u.framing,x,y,shiftX,shiftY);gl.uniform3fv(u.drift,drift);
    const rgb=[1,3,5].map(k=>parseInt(game.w.color.slice(k,k+2),16)/255);
    gl.uniform3fv(u.glow,rgb.map(v=>v*game.flash*.9));
    gl.uniform1f(u.brightness,1.09);
    for(const obj of bodies.get(body)){
      gl.uniform1i(u.chrome,+obj.chrome);
      gl.bindVertexArray(obj.vao);gl.bindTexture(gl.TEXTURE_2D,obj.tex);
      gl.drawElements(gl.TRIANGLES,obj.count,gl.UNSIGNED_INT,0);
    }
    gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,renderer.vb);gl.activeTexture(gl.TEXTURE0);
  }
}
root.AtlasArms=Arms;
})(globalThis);
