// Studio models. Explicit map filenames take precedence over class-based previews.
(function(root){
'use strict';
const hints={};
Object.assign(hints,{monster_trainingbot:'models/rustbit.mdl',monster_endboss:'models/endboss.mdl',monster_tubequeen:'models/tubequeen.mdl',
  demoman_mine:'models/demomine.mdl',ammo_beamgunclip:'models/beamgunammo.mdl'});
for(const [prefix,list] of Object.entries({
  monster:'human_bandit:bandit human_demoman:demolitionman human_gunman:gunmantrooper human_unarmed:gunmantrooper_ng human_chopper:chopper human_scientist:scientist scientist raptor scorpion:scorpion_small largescorpion:scorpion_large sentry sentry_mini:small_sentry beak beakbirther:beakqueen rustbit rustbot tube rustflier:rustflyer rustgunr xenome xenome_embryo:xmbryo rustbit_friendly:rustbit rustbot_friendly:rustbot gunner_friendly:gunner dragonfly maggot critter gator ourano hatchetfish:hatchet aigirl cricket tank microraptor:rheptor',
  decore:'cactus prickle torch baboon gutspile swampplants:swampstuff pteradon pipes ice labstuff cam:camera mushroom mushroom2 asteroid eagle hatgib bodygib',
  item:'healthkit:w_medkit armor:w_armor gascan:gastank',
  ammo:'buckshot:shotgunammo minigunclip:mechammo gaussclip:guassammo chemical:chem_ammo dmlclip:dmlammo dmlsingle:singlerocket',
  weapon:'minigun:w_mechagun shotgun:w_shotgun dml:w_dml gausspistol:w_gauss beamgun:w_beam spchemicalgun:w_chemgun'
}))for(const item of list.split(' ')){
  const [c,name]=item.split(':');
  hints[prefix+'_'+c]='models/'+(name||c)+'.mdl';
}
Object.assign(hints,{cust_2gausspistolsniper:'models/w_snipercase.mdl',cust_2miniguncooled:'models/w_coolers.mdl',
  weapon_aicore:'models/w_aicore.mdl',button_aiwallplug:'models/aiwallplug.mdl',
  hologram_damage:'models/beak.mdl',hologram_beak:'models/beak.mdl',monster_targetrocket:'models/demorocket.mdl'});
const fileFor=e=>String(e.p.model||(/^hologram_/.test(e.c)&&['models/beak.mdl','models/tube.mdl','models/rheptor.mdl'][e.p.creaturetype])||hints[e.c==='monstermaker'?String(e.p.monstertype).toLowerCase():e.c]||'').toLowerCase();
function transform([x,y,z],[rx,ry,rz],s=1){
  const a=Math.cos(rx),b=Math.sin(rx),c=Math.cos(ry),d=Math.sin(ry),e=Math.cos(rz),f=Math.sin(rz);
  return [s*e*c,s*(e*d*b-f*a),s*(e*d*a+f*b),x,s*f*c,s*(f*d*b+e*a),s*(f*d*a-e*b),y,-s*d,s*c*b,s*c*a,z];
}
function apply(m,x,y,z,offset=1){return [m[0]*x+m[1]*y+m[2]*z+m[3]*offset,m[4]*x+m[5]*y+m[6]*z+m[7]*offset,m[8]*x+m[9]*y+m[10]*z+m[11]*offset];}
function compose(a,b){
  const m=[];
  for(let j=0;j<4;j++){
    const xyz=apply(a,b[j],b[j+4],b[j+8],j===3?1:0);
    for(let k=0;k<3;k++)m[4*k+j]=xyz[k];
  }
  return m;
}
function placement(e){
  const angles=(e.p.angles||('0 '+(e.p.angle||0)+' 0')).split(/\s+/).map(a=>+a*Math.PI/180);
  return transform(e.origin,[angles[2],angles[0],angles[1]],Number(e.p.spritescale)||1);
}
// Inverse of a rigid transform with uniform scale.
function inverse(m){
  const a=1/(m[0]**2+m[1]**2+m[2]**2),r=[];
  for(let i=0;i<3;i++)r.push(a*m[i],a*m[i+4],a*m[i+8],-a*(m[i]*m[3]+m[i+4]*m[7]+m[i+8]*m[11]));
  return r;
}
function decode(obj,file,bytes) {
  const sequences=obj.sequences.map(([name,fps,frames,activity,loop,tracks])=>
    ({name,fps,frames,activity,loop:!!loop,duration:Math.max(1,frames-1)/fps,tracks:new Map(tracks)}));
  function poseAt(seq,seconds=0,loop=false){
    const bones=[],end=Math.max(0,(seq?.frames||1)-1),time=Math.max(0,seconds)*(seq?.fps||1);
    const frame=loop&&end?time%end:Math.min(end,time),j=Math.floor(frame),t=frame-j;
    for(const [k,row] of obj.skeleton.entries()){
      const parent=row[0],pose=[];
      for(let n=0;n<6;n++){
        const track=seq?.tracks.get(k*6+n),scale=row[7+n];
        let value=row[1+n];
        if(track){
          value+=track[j]*scale;
          if(t){
            let diff=(track[j+1]-track[j])*scale;
            if(n>=3)diff=Math.atan2(Math.sin(diff),Math.cos(diff));
            value+=diff*t;
          }
        }
        pose.push(value);
      }
      const m=transform(pose,pose.slice(3));
      bones.push(parent===-1?m:compose(bones[parent],m));
    }
    return bones;
  }
  let offset=0;
  const textures=obj.texture.map(([w,h,masked,chrome],k)=>{
    const at=offset;offset+=w*h+768;
    return {key:file+'#'+k,w,h,masked:!!masked,chrome:!!chrome,index:bytes.subarray(at,at+w*h),palette:bytes.subarray(at+w*h,offset)};
  });
  const parts=obj.parts.map(([base,groups])=>({base,variants:groups.map(group=>
    group.map(([start,len,indices,skins])=>({
      verts:obj.points.slice(start,start+len).map(v=>({pos:v.slice(0,3),normal:v.slice(3,6),s:v[6],t:v[7],joint:v[8],normalJoint:v[9]})),
      indices,skins:skins.map(id=>textures[id])
    }))
  )}));
  return {file,parts,textures,sequences,poseAt,attachments:obj.attachments||[],bones:poseAt(sequences[0])};
}
function meshes(model,e){
  const out=[];
  for(const [j,part] of model.parts.entries()){
    const choice=Math.floor((Number(e.p.body)||0)/part.base)||Math.max(0,Number(e.p['cyc_submodel'+(j+1)]||1)-1);
    const variant=part.variants[choice%part.variants.length]||part.variants[0]||[];
    for(const mesh of variant){
      const texture=mesh.skins[Number(e.p.skin||e.p._skin)]||mesh.skins[0];
      if(texture)out.push({mesh,texture});
    }
  }
  return out;
}
const api={hints,fileFor,placement,apply,decode,meshes,transform,compose,inverse};
if(typeof module!=='undefined')module.exports=api;
else root.Studio=api;
})(globalThis);
