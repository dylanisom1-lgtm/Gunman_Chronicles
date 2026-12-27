// Check the deployed file format and the same loader the chapter uses.
// Requires Node 22+ for raw DEFLATE streams. No game installation is needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import Binary from '../docs/source-models/binary.js';
import Studio from '../docs/source-models/studio.js';
import Project from '../docs/source-models/project.js';
import Scene from '../docs/source-models/scene.js';

const read=file=>readFileSync(new URL('../docs/source-models/'+file,import.meta.url));
const window={};
let requests=0;
async function fetch(path,options){
  assert.match(path,/^\.\/projects\/[a-z0-9_-]+\.zip$/);
  assert.equal(options.mode,'same-origin');
  assert.equal(options.credentials,'omit');
  requests++;
  return new Response(read(path));
}
for(const file of ['catalog.js','sources.js']){
  runInNewContext(read(file).toString(),{window,Binary,Studio,Project,fetch,Uint8Array});
}
const library=window.Sources.guide();
assert.equal(library.models.length,299);
await assert.rejects(library.getModel('../fake'),/Unknown model/);
assert.equal(requests,0);
let sequences=0,animated=0,tracks=0,sheets=0,extra=0;
for(const entry of library.models){
  const model=await library.getModel(entry.id);
  const state=Studio.defaults(model);
  const scene=Scene.pose(model,state);
  assert(scene.pieces.length&&scene.all.length&&Number.isFinite(scene.ext.size),entry.file);
  for(const piece of scene.pieces)assert(piece.texture.pixels.length,entry.file);
  const camera=new Scene.Camera(...Scene.angles(entry));
  camera.fit(scene,128,128,.91);
  assert(Scene.raster(scene,camera).some((v,i)=>i%4===3&&v),entry.file);
  assert.equal(model.internal,entry.file);
  assert.equal(model.materials!==model.r,!!entry.side);
  animated+=Number(model.sequences.some(q=>q.frames>1));
  sheets+=model.textures.length;
  if(library.banks.has(entry.id)){
    assert(model.extraTextures.length>0);
    extra+=model.extraTextures.length;
  }
  for(const seq of model.sequences){
    sequences++;
    for(let blend=0;blend<seq.blends;blend++){
      tracks++;
      const pose=Studio.sample(model,seq,(seq.frames-1)/2,blend);
      assert.equal(pose.length,entry.bones);
      for(const {p,q} of pose)assert(p.every(Number.isFinite)&&q.every(Number.isFinite),entry.file);
    }
  }
}
assert.deepEqual({requests,sequences,animated,tracks,sheets,extra},
  {requests:299,sequences:1651,animated:155,tracks:1930,sheets:893,extra:36});
console.log('Verified 299 visible models, 1,651 sequences, 1,930 tracks, 893 textures and 36 alternate sheets.');
