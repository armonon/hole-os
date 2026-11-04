import test from 'node:test';
import assert from 'node:assert/strict';

// Run supplied contracts against the built, namespaced browser module.
const model = await import('../public/aperture/assets/aperture-model.js');
const { createWorkspace, createSeed, currentWorld, applyApertureAction, makeSharePack, importSharePack, hydrateApertureState, LENSES } = model;

test('initial workspace exposes all six lenses and a valid starter graph', () => {
  const state = createWorkspace('studio');
  assert.deepEqual(LENSES, ['space', 'meaning', 'time', 'possibility', 'proof', 'score']);
  assert.equal(state.activeBranch, 'main');
  assert.equal(currentWorld(state).seeds.length, 5);
  assert.equal(currentWorld(state).bonds.length, 2);
  assert.equal(currentWorld(state).holes.length, 1);
});

test('seed inputs are normalized and restricted to known kinds and certainty', () => {
  const seed = createSeed({ title: '  Test  ', kind: 'unknown', tags: ['Music', 'MUSIC', ' Visual '], certainty: 'certain', x: -10, y: 9999 });
  assert.equal(seed.title, 'Test');
  assert.equal(seed.kind, 'thought');
  assert.equal(seed.certainty, 'imagined');
  assert.deepEqual(seed.tags, ['music', 'visual']);
  assert.equal(seed.x, 55);
  assert.equal(seed.y, 780);
});

test('Seed, Bond and Hole actions preserve references', () => {
  let state = createWorkspace('research');
  const originalId = currentWorld(state).seeds[0].id;
  state = applyApertureAction(state, { type: 'seed:add', seed: { title: 'New proof', kind: 'knowledge' } });
  const newId = state.selectedId;
  state = applyApertureAction(state, { type: 'bond:add', from: originalId, to: newId, label: 'supports' });
  state = applyApertureAction(state, { type: 'hole:open', seedId: newId, question: 'What evidence is missing?' });
  assert.equal(currentWorld(state).bonds.at(-1).label, 'supports');
  assert.equal(currentWorld(state).holes.at(-1).seedId, newId);
  const holeId = currentWorld(state).holes.at(-1).id;
  state = applyApertureAction(state, { type: 'hole:resolve', id: holeId, status: 'resolved' });
  assert.equal(currentWorld(state).holes.at(-1).status, 'resolved');
});

test('an anchored Seed cannot be dragged until released', () => {
  let state = createWorkspace();
  const id = state.selectedId;
  state = applyApertureAction(state, { type: 'seed:anchor', id });
  assert.throws(() => applyApertureAction(state, { type: 'seed:move', id, x: 400, y: 400 }), /anchored/);
  state = applyApertureAction(state, { type: 'seed:anchor', id });
  state = applyApertureAction(state, { type: 'seed:move', id, x: 400, y: 400 });
  assert.equal(currentWorld(state).seeds.find(seed => seed.id === id).x, 400);
});

test('a Branch is isolated until committed to Present', () => {
  let state = createWorkspace();
  const original = currentWorld(state).seeds.length;
  state = applyApertureAction(state, { type: 'branch:create', id: 'alternate', name: 'Alternate' });
  state = applyApertureAction(state, { type: 'seed:add', seed: { title: 'Alternate concept' } });
  assert.equal(currentWorld(state).seeds.length, original + 1);
  state = applyApertureAction(state, { type: 'branch:switch', id: 'main' });
  assert.equal(currentWorld(state).seeds.length, original);
  state = applyApertureAction(state, { type: 'branch:switch', id: 'alternate' });
  state = applyApertureAction(state, { type: 'branch:commit' });
  assert.equal(state.activeBranch, 'main');
  assert.equal(currentWorld(state).seeds.length, original + 1);
});

test('Pacts prohibit enabling external actions', () => {
  const state = createWorkspace();
  assert.equal(state.pacts.externalActions, false);
  assert.throws(() => applyApertureAction(state, { type: 'pact:set', key: 'externalActions', value: true }), /not available/);
  const next = applyApertureAction(state, { type: 'pact:set', key: 'suggestions', value: false });
  assert.equal(next.pacts.suggestions, false);
  assert.equal(state.pacts.suggestions, true);
});

test('Forget removes a Seed from Present and all Branches', () => {
  let state = createWorkspace();
  const doomed = state.selectedId;
  state = applyApertureAction(state, { type: 'branch:create', id: 'testfork' });
  state = applyApertureAction(state, { type: 'privacy:forget', id: doomed });
  for (const branch of Object.values(state.branches)) {
    assert.ok(!branch.world.seeds.some(seed => seed.id === doomed));
    assert.ok(!branch.world.bonds.some(bond => bond.from === doomed || bond.to === doomed));
  }
});

test('share pack includes only selected Seeds and internal Bonds', () => {
  const sourceState = createWorkspace();
  const ids = currentWorld(sourceState).seeds.slice(0, 2).map(seed => seed.id);
  const pack = makeSharePack(sourceState, ids);
  assert.equal(pack.seeds.length, 2);
  assert.equal(pack.bonds.length, 1);
  assert.ok(!('pacts' in pack));
  assert.ok(!('branches' in pack));
  const receiver = createWorkspace('research');
  const result = importSharePack(receiver, pack);
  assert.equal(currentWorld(result).seeds.length, currentWorld(receiver).seeds.length + 2);
  assert.throws(() => importSharePack(receiver, { format: 'wrong', seeds: [], bonds: [] }), /Invalid/);
});

test('state hydration restores a saved world while enforcing security defaults', () => {
  const state = createWorkspace();
  const serialized = JSON.parse(JSON.stringify(state));
  serialized.pacts.externalActions = true;
  const loaded = hydrateApertureState(serialized);
  assert.equal(loaded.pacts.externalActions, false);
  assert.equal(currentWorld(loaded).seeds.length, currentWorld(state).seeds.length);
  assert.throws(() => hydrateApertureState({ version: 999 }), /Unsupported/);
});
