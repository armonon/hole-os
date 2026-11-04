import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorkspace, currentWorld, applyApertureAction as act, hydrateApertureState, makeSharePack, importSharePack, LENSES} from '../src/aperture-model.js';

test('Aperture edits and persisted reload keep Seeds, Bonds and Holes together',()=>{
 let s=createWorkspace('blank');
 s=act(s,{type:'seed:add',seed:{id:'a',title:'Sound'}});
 s=act(s,{type:'seed:add',seed:{id:'b',title:'Sculpture'}});
 s=act(s,{type:'bond:add',from:'a',to:'b'});
 s=act(s,{type:'hole:open',seedId:'a',question:'What moves?'});
 const restored=hydrateApertureState(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(restored,s);
 assert.equal(currentWorld(restored).bonds.length,1);
 assert.equal(currentWorld(restored).holes[0].seedId,'a');
});
test('six lenses share one world without altering its material',()=>{
 let s=createWorkspace();const world=structuredClone(currentWorld(s));
 for(const lens of LENSES){s=act(s,{type:'lens',lens});assert.deepEqual(currentWorld(s),world);}
 assert.equal(LENSES.length,6);
});
test('branch changes leave Present intact until commit',()=>{
 let s=createWorkspace();const original=structuredClone(currentWorld(s));
 s=act(s,{type:'branch:create',id:'trial'});
 s=act(s,{type:'seed:add',seed:{title:'Alternate'}});
 assert.deepEqual(s.branches.main.world,original);
 s=act(s,{type:'branch:commit'});
 assert.equal(s.activeBranch,'main');
 assert.equal(currentWorld(s).seeds.length,original.seeds.length+1);
});
test('sharing exports only selected materials and internal Bonds',()=>{
 const s=createWorkspace();const id=currentWorld(s).seeds[0].id;
 const pack=makeSharePack(s,[id]);
 assert.equal(pack.seeds.length,1);assert.equal(pack.bonds.length,0);
 assert.equal(pack.traces,undefined);assert.equal(pack.pacts,undefined);
 const imported=importSharePack(createWorkspace('blank'),pack);
 assert.equal(currentWorld(imported).seeds.length,1);
 assert.notEqual(currentWorld(imported).seeds[0].id,id);
});
test('external action permissions cannot be enabled by edits or imported workspace',()=>{
 const s=createWorkspace();assert.throws(()=>act(s,{type:'pact:set',key:'externalActions',value:true}));
 s.pacts.externalActions=true;assert.equal(hydrateApertureState(s).pacts.externalActions,false);
});
test('build emits a separate navigable Aperture world with local assets and offline coverage',async()=>{
 const html=await readFile(new URL('../public/aperture/index.html',import.meta.url),'utf8');
 assert.match(html,/href="\.\.\/"/);assert.match(html,/\.\/assets\/aperture-ui.js/);
 for(const name of ['aperture-ui.js','aperture-model.js','aperture-os.css']){
  assert.ok((await readFile(new URL('../public/aperture/assets/'+name,import.meta.url))).length>0);
 }
 const sw=await readFile(new URL('../public/service-worker.js',import.meta.url),'utf8');
 assert.ok(sw.includes('/aperture/index.html'));
 assert.doesNotMatch(html,/uco-bridge.js/);
});

test('workspace imports reject malformed render values before reaching the shared Hole origin',()=>{
 for(const mutate of [s=>s.branches=null,s=>s.branches.main.world.seeds[0].kind='thought" style="position:fixed',s=>s.branches.main.world.seeds[0].x='0;position:fixed',s=>s.branches.main.world.bonds[0].strength='100%"><img src=x>',s=>s.branches.main.world.field=null]){
  const s=createWorkspace();mutate(s);assert.throws(()=>hydrateApertureState(s));
 }
});
