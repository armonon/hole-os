import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import '../src/core.js';
import {createFileAdapter} from '../src/aperture-files.js';
import {createWorkspace, applyApertureAction as act, currentWorld, makeSharePack, importSharePack, hydrateApertureState} from '../src/aperture-model.js';
const fixture=()=>{const core=globalThis.HoleCoreFactory.create({indexedDB:new IDBFactory(),localStorage:null,broadcast:false});return {core,adapter:createFileAdapter(core)};};
test('Seed to Hole text editing retains identity, real bytes, provenance and rollback history',async()=>{
 const {core,adapter}=fixture();try{
  const project=await core.put('projects',{id:'p',name:'Writing',assetIds:[]});
  const created=await core.importAsset({name:'Notes.md',blob:new Blob(['Original'],{type:'text/markdown'}),projectId:project.id});
  const listed=await adapter.list();assert.equal(listed.length,1);
  let state=act(createWorkspace('blank'),{type:'seed:add',seed:{title:'Writing',resource:listed[0].resource}});
  const seedId=state.selectedId,edited=await adapter.save(currentWorld(state).seeds[0].resource,'Changed',seedId);
  state=act(state,{type:'resource:bind',id:seedId,resource:edited.resource,detail:'Saved'});
  assert.equal(edited.asset.id,created.asset.id);assert.equal(edited.asset.projectId,project.id);
  assert.equal((await core.get('projects','p')).assetIds.length,1);
  assert.equal(await (await core.readAsset(created.asset.id)).blob.text(),'Changed');
  assert.equal(await (await core.readAsset(created.asset.id,created.version.id)).blob.text(),'Original');
  assert.equal(edited.version.provenance.app,'Aperture');assert.equal(edited.version.provenance.seedId,seedId);
  assert.equal(hydrateApertureState(JSON.parse(JSON.stringify(state))).branches.main.world.seeds[0].resource.versionId,edited.version.id);
  assert.equal(currentWorld(state).traces[0].type,'file');
  const restored=await adapter.restore(edited.resource,created.version.id,seedId);
  assert.equal(await (await core.readAsset(created.asset.id)).blob.text(),'Original');
  assert.equal((await core.list('versions')).length,3);
  assert.deepEqual(restored.version.parentVersionIds,[edited.version.id]);
  assert.equal(restored.version.parameters.restoredVersionId,created.version.id);
 }finally{core.close();}
});
test('stale saves and stale restores cannot overwrite newer Hole edits',async()=>{
 const {core,adapter}=fixture();try{
  const original=await adapter.create('Note.txt','One');
  const latest=await adapter.save(original.resource,'Two','seed');
  await assert.rejects(adapter.save(original.resource,'Stale','seed'),e=>e.code==='CONFLICT');
  await assert.rejects(adapter.restore(original.resource,original.version.id,'seed'),e=>e.code==='CONFLICT');
  assert.equal((await adapter.open(latest.resource)).text,'Two');assert.equal((await core.list('versions')).length,2);
 }finally{core.close();}
});
test('file access rejects Trash, binary data, invalid UTF8, oversized text and cross-asset restores',async()=>{
 const {core,adapter}=fixture();try{
  const original=await adapter.create('Note.txt','One'),other=await adapter.create('Other.txt','Other');
  await assert.rejects(adapter.restore(original.resource,other.version.id,'seed'),e=>e.code==='NOT_FOUND');
  await assert.rejects(adapter.save(original.resource,'x'.repeat(262145),'seed'),/256 KB/);
  for(const blob of [new Blob(['image'],{type:'image/png'}),new Blob([new Uint8Array([255])],{type:'text/plain'}),new Blob(['x'.repeat(262145)],{type:'text/plain'})]){
   const result=await core.importAsset({name:'Bad',blob});await assert.rejects(adapter.open({schema:'hole.aperture-resource/1',assetId:result.asset.id,versionId:result.version.id}));
  }
  await core.trashAsset(original.asset.id);await assert.rejects(adapter.open(original.resource),/Trash/);
  assert.ok(!(await adapter.list()).some(x=>x.asset.id===original.asset.id));
 }finally{core.close();}
});
test('Offer packs exclude local file references and incoming packs cannot inject them',()=>{
 const resource={schema:'hole.aperture-resource/1',assetId:'local-secret',versionId:'v1'};
 const state=act(createWorkspace('blank'),{type:'seed:add',seed:{title:'Note',resource}});
 const pack=makeSharePack(state,[state.selectedId]);assert.equal(pack.seeds[0].resource,undefined);
 pack.seeds[0].resource=resource;
 const imported=importSharePack(createWorkspace('blank'),pack);assert.equal(currentWorld(imported).seeds[0].resource,undefined);
});
test('storage failure never reports a successful file save or moves the pinned reference',async()=>{
 const {core,adapter}=fixture();try{
  const original=await adapter.create('Note.txt','One');
  const failing=createFileAdapter({...core,commitAsset:async()=>{throw new Error('Storage interrupted');}});
  await assert.rejects(failing.save(original.resource,'Two','seed'),/interrupted/);
  assert.equal((await adapter.open(original.resource)).text,'One');assert.equal((await core.list('versions')).length,1);
 }finally{core.close();}
});
