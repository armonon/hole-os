import { resourceReference } from './aperture-files.js';
// Hole OS Aperture / causal fabric. Local-first, deterministic and deliberately
// independent from agent runtimes or the existing desktop state.
export const APERTURE_VERSION = 1;
export const APERTURE_STORAGE_KEY = 'hole-os-aperture-v1';
export const SEED_KINDS = ['sound', 'visual', 'thought', 'knowledge', 'space', 'person', 'process'];
export const CERTAINTY = ['observed', 'verified', 'inferred', 'imagined', 'disputed', 'unknown'];
export const LENSES = ['space', 'meaning', 'time', 'possibility', 'proof', 'score'];
export const DEFAULT_PACT = Object.freeze({ suggestions: true, drafts: true, externalActions: false, sharing: false });

const uid = prefix => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
const copy = value => JSON.parse(JSON.stringify(value));
const cleanText = (value, limit = 600) => String(value ?? '').trim().slice(0, limit);
const trace = (world, title, detail, type = 'action', at = new Date().toISOString()) => {
  world.traces.unshift({ id: uid('trace'), title, detail, type, at });
  world.traces = world.traces.slice(0, 150);
};

export function createSeed(input = {}) {
  const kind = SEED_KINDS.includes(input.kind) ? input.kind : 'thought';
  const tags = Array.isArray(input.tags) ? input.tags : String(input.tags || '').split(',');
  return {
    id: cleanText(input.id, 90) || uid('seed'),
    title: cleanText(input.title, 100) || 'Untitled seed',
    kind,
    description: cleanText(input.description, 1500),
    tags: [...new Set(tags.map(tag => cleanText(tag, 28).toLowerCase()).filter(Boolean))].slice(0, 12),
    certainty: CERTAINTY.includes(input.certainty) ? input.certainty : 'imagined',
    source: cleanText(input.source, 250),
    x: Number.isFinite(Number(input.x)) ? Math.max(55, Math.min(1240, Number(input.x))) : 120 + Math.random() * 880,
    y: Number.isFinite(Number(input.y)) ? Math.max(55, Math.min(780, Number(input.y))) : 150 + Math.random() * 520,
    anchored: Boolean(input.anchored),
    ...(input.resource ? { resource: resourceReference(input.resource) } : {}),
    parentId: input.parentId || null
  };
}

function baseWorld() {
  return {
    seeds: [], bonds: [], holes: [],
    field: { intent: 'Make the unfamiliar tangible.', focus: 58, novelty: 73, evidence: 44, atmosphere: 'Luminous / speculative' },
    traces: []
  };
}

export function createWorkspace(template = 'studio') {
  const world = baseWorld();
  const fixtures = {
    studio: [
      ['A little headspace', 'sound', 'An unfinished atmospheric composition with aggressive, shifting drums.', ['rhythm', 'emotion', 'music'], 260, 250],
      ['Motion organism', 'visual', 'A responsive luminous sculpture whose surface moves with sound.', ['rhythm', 'motion', 'visual'], 650, 190],
      ['Impossible room', 'space', 'Architecture that slowly reconfigures in response to a score.', ['motion', 'space', 'dream'], 970, 390],
      ['How should it feel?', 'thought', 'Tender, strange, slightly unstable. More discovered than designed.', ['emotion', 'dream'], 480, 540],
      ['ScenePilot process', 'process', 'Procedural video and beat-aware modulation capabilities.', ['visual', 'motion', 'rhythm'], 840, 650]
    ],
    research: [
      ['Research question', 'thought', 'What is the strongest argument on each side?', ['question', 'argument'], 240, 270],
      ['Primary source', 'knowledge', 'An original document awaiting close reading and citations.', ['evidence', 'source'], 590, 160],
      ['Counterargument', 'thought', 'An interpretation that challenges our first assumption.', ['argument', 'uncertainty'], 850, 430],
      ['Open questions', 'knowledge', 'Record what remains unverified before drawing conclusions.', ['uncertainty', 'source'], 470, 570]
    ],
    social: [
      ['Shared song', 'sound', 'A composition available within a temporary collaborative scope.', ['music', 'shared'], 230, 230],
      ['Visual exchange', 'visual', 'A shared reference that can be interpreted in different ways.', ['visual', 'shared'], 700, 210],
      ['Our agreement', 'knowledge', 'Only selected seeds leave this private world.', ['trust', 'shared'], 450, 550]
    ]
  };
  const items = fixtures[template] || [];
  world.seeds = items.map(([title, kind, description, tags, x, y]) => createSeed({ title, kind, description, tags, x, y }));
  if (template === 'studio') {
    world.bonds = [
      { id: uid('bond'), from: world.seeds[0].id, to: world.seeds[1].id, label: 'transients → movement', strength: 75, mode: 'drives' },
      { id: uid('bond'), from: world.seeds[1].id, to: world.seeds[2].id, label: 'form becomes environment', strength: 56, mode: 'inspires' }
    ];
    world.holes = [{ id: uid('hole'), seedId: world.seeds[1].id, question: 'What if the sculpture behaved like a living creature?', createdAt: new Date().toISOString(), status: 'open' }];
  }
  if (template === 'research') world.field = { intent: 'Understand before concluding.', focus: 78, novelty: 40, evidence: 94, atmosphere: 'Quiet / rigorous' };
  if (template === 'social') world.field = { intent: 'Create together without surrendering privacy.', focus: 70, novelty: 70, evidence: 50, atmosphere: 'Open / collaborative' };
  trace(world, 'World awakened', `Started a ${template} field with ${world.seeds.length} seeds.`, 'system');
  return {
    version: APERTURE_VERSION, createdAt: new Date().toISOString(),
    name: template === 'research' ? 'The inquiry' : template === 'social' ? 'Shared atmosphere' : 'The unfinished film',
    activeBranch: 'main', selectedId: world.seeds[0]?.id || null, lens: 'space',
    pacts: copy(DEFAULT_PACT),
    branches: { main: { id: 'main', name: 'Present', parentId: null, status: 'active', createdAt: new Date().toISOString(), world } }
  };
}

export function currentWorld(state) { return state.branches[state.activeBranch]?.world; }
export function selectedSeed(state) { return currentWorld(state)?.seeds.find(seed => seed.id === state.selectedId) || null; }

export function variantIdeas(seed, field = {}) {
  const title = seed?.title || 'this idea';
  const kind = seed?.kind || 'thought';
  const options = {
    sound: ['Turn rhythm into a spatial structure', 'Remove everything except the emotional core', 'Make each transient control an unrelated medium'],
    visual: ['Give the form an unexpected physical behavior', 'Translate every visual attribute into sound', 'Rebuild it using only the elements it currently lacks'],
    knowledge: ['Argue the opposite conclusion', 'Separate verified evidence from interpretations', 'Find the assumption that would change the answer'],
    space: ['Make the architecture respond to time', 'Let relationships determine distance', 'Remove the boundary between room and interface'],
    person: ['Create a temporary shared perspective', 'Discover what only a collaborator could contribute', 'Design a consent-based creative exchange'],
    process: ['Perform the workflow like a musical score', 'Turn every step into a reversible experiment', 'Find a version without application boundaries'],
    thought: ['Reverse the central assumption', 'Combine it with an apparently unrelated idea', 'Imagine its consequences ten years later']
  };
  const ideas = options[kind] || options.thought;
  const rotation = (Math.floor(Number(field.novelty || 0) / 34) + Math.floor(Number(field.evidence || 0) / 50)) % ideas.length;
  return [...ideas.slice(rotation), ...ideas.slice(0, rotation)].map((idea, index) => ({
    title: `${title} · ${['alternate', 'counterforce', 'wildcard'][index]}`,
    direction: idea,
    note: `Speculative draft ${index + 1}. This is a deterministic concept, not an AI-generated asset.`
  }));
}

export function diagnoseWorld(world) {
  const links = new Set(world.bonds.flatMap(bond => [bond.from, bond.to]));
  return {
    unconnected: world.seeds.filter(seed => !links.has(seed.id)),
    unanswered: world.holes.filter(hole => hole.status === 'open'),
    disputed: world.seeds.filter(seed => ['disputed', 'unknown'].includes(seed.certainty)),
    imaginative: world.seeds.filter(seed => seed.certainty === 'imagined'),
    bonds: world.bonds.length
  };
}

export function applyApertureAction(original, action) {
  const state = copy(original);
  const world = currentWorld(state);
  if (!world) throw new Error('The selected branch does not exist.');
  const find = id => world.seeds.find(seed => seed.id === id);
  switch (action.type) {
    case 'select': state.selectedId = find(action.id) ? action.id : null; return state;
    case 'lens': if (!LENSES.includes(action.lens)) throw new Error('Unknown lens.'); state.lens = action.lens; return state;
    case 'name': state.name = cleanText(action.name, 100) || 'Untitled world'; break;
    case 'seed:add': {
      const seed = createSeed(action.seed);
      if (find(seed.id)) throw new Error('A seed with that ID already exists.');
      world.seeds.push(seed); state.selectedId = seed.id;
      trace(world, 'Seed planted', seed.title, 'seed'); break;
    }
    case 'resource:bind': {
      const seed = find(action.id);
      if (!seed) throw new Error('Seed not found.');
      seed.resource = resourceReference(action.resource);
      trace(world, 'Hole file version linked', `${seed.title}: ${cleanText(action.detail, 200)} · ${seed.resource.versionId}`, 'file');
      break;
    }
    case 'seed:update': {
      const seed = find(action.id);
      if (!seed) throw new Error('Seed not found.');
      const updated = createSeed({ ...seed, ...action.changes, id: seed.id });
      Object.assign(seed, updated);
      trace(world, 'Seed transformed', seed.title, 'seed'); break;
    }
    case 'seed:move': {
      const seed = find(action.id);
      if (!seed) throw new Error('Seed not found.');
      if (seed.anchored) throw new Error('This seed is anchored. Release its anchor to move it.');
      seed.x = Math.min(1240, Math.max(55, Number(action.x) || 55));
      seed.y = Math.min(780, Math.max(55, Number(action.y) || 55));
      break;
    }
    case 'seed:anchor': {
      const seed = find(action.id);
      if (!seed) throw new Error('Seed not found.');
      seed.anchored = !seed.anchored;
      trace(world, seed.anchored ? 'Anchor set' : 'Anchor released', seed.title, 'seed'); break;
    }
    case 'seed:peel': {
      const seed = find(action.id);
      if (!seed) throw new Error('Seed not found.');
      const fragments = seed.description.split(/[.;\n]+/).map(value => value.trim()).filter(Boolean).slice(0, 4);
      if (!fragments.length) fragments.push(`A separate facet of ${seed.title}`);
      fragments.forEach((fragment, index) => world.seeds.push(createSeed({
        title: `${seed.title} / ${index + 1}`, description: fragment, kind: seed.kind,
        certainty: seed.certainty, tags: seed.tags, source: seed.source, parentId: seed.id,
        x: seed.x + (index % 2 ? 175 : -175), y: seed.y + 115 + index * 55
      })));
      trace(world, 'Seed peeled', `Created ${fragments.length} editable facets of ${seed.title}.`, 'transform'); break;
    }
    case 'bond:add': {
      if (!find(action.from) || !find(action.to) || action.from === action.to) throw new Error('Choose two different existing seeds.');
      const bond = {
        id: cleanText(action.id, 90) || uid('bond'), from: action.from, to: action.to,
        label: cleanText(action.label, 100) || 'influences',
        strength: Math.max(0, Math.min(100, Number(action.strength) || 50)),
        mode: ['drives', 'inspires', 'disputes', 'depends', 'shares'].includes(action.mode) ? action.mode : 'inspires'
      };
      if (world.bonds.some(item => item.id === bond.id)) throw new Error('Bond already exists.');
      world.bonds.push(bond); trace(world, 'Bond braided', `${find(action.from).title} ${bond.label} ${find(action.to).title}`, 'bond'); break;
    }
    case 'bond:update': {
      const bond = world.bonds.find(item => item.id === action.id);
      if (!bond) throw new Error('Bond not found.');
      if (action.strength !== undefined) bond.strength = Math.max(0, Math.min(100, Number(action.strength) || 0));
      if (action.label !== undefined) bond.label = cleanText(action.label, 100);
      trace(world, 'Bond tuned', bond.label, 'bond'); break;
    }
    case 'hole:open': {
      if (action.seedId && !find(action.seedId)) throw new Error('Cannot open a Hole around an unknown seed.');
      const question = cleanText(action.question, 500);
      if (!question) throw new Error('Give the Hole an opening question.');
      world.holes.push({ id: uid('hole'), seedId: action.seedId || null, question, createdAt: new Date().toISOString(), status: 'open' });
      trace(world, 'Hole opened', question, 'hole'); break;
    }
    case 'hole:resolve': {
      const hole = world.holes.find(item => item.id === action.id);
      if (!hole) throw new Error('Hole not found.');
      hole.status = action.status === 'open' ? 'open' : 'resolved';
      trace(world, hole.status === 'resolved' ? 'Hole resolved' : 'Hole reopened', hole.question, 'hole'); break;
    }
    case 'field:tilt': {
      const updated = action.changes || {};
      for (const key of ['focus', 'novelty', 'evidence']) if (key in updated) world.field[key] = Math.max(0, Math.min(100, Number(updated[key]) || 0));
      for (const key of ['intent', 'atmosphere']) if (key in updated) world.field[key] = cleanText(updated[key], 240);
      trace(world, 'Field tilted', Object.entries(updated).map(([k,v]) => `${k}: ${v}`).join(', '), 'field'); break;
    }
    case 'pact:set': {
      if (!(action.key in DEFAULT_PACT)) throw new Error('Unknown permission boundary.');
      if (action.key === 'externalActions' && action.value) throw new Error('External actions are not available in this local experiment.');
      state.pacts[action.key] = Boolean(action.value);
      trace(world, 'Pact revised', `${action.key}: ${state.pacts[action.key]}`, 'pact'); break;
    }
    case 'branch:create': {
      if (state.pacts.drafts === false) throw new Error('Drafts are disabled by your Pact.');
      const newId = cleanText(action.id, 90) || uid('branch');
      if (state.branches[newId]) throw new Error('Branch already exists.');
      const fork = copy(world);
      trace(fork, 'Reality branched', `Forked from ${state.activeBranch}.`, 'branch');
      if (action.variant) {
        const target = find(action.seedId) || world.seeds[0];
        if (target) {
          const variants = variantIdeas(target, world.field);
          const option = variants[Math.max(0, Math.min(2, Number(action.variantIndex) || 0))];
          const idea = createSeed({ title: option.title, description: option.direction, kind: 'thought', tags: [...target.tags, 'branch'], parentId: target.id, x: target.x + 170, y: target.y + 150 });
          fork.seeds.push(idea);
          trace(fork, 'Possibility rehearsed', option.direction, 'possibility');
          state.selectedId = idea.id;
        }
      }
      state.branches[newId] = { id: newId, name: cleanText(action.name, 100) || 'Untitled possibility', parentId: state.activeBranch, status: 'draft', createdAt: new Date().toISOString(), world: fork };
      state.activeBranch = newId;
      break;
    }
    case 'branch:switch': {
      if (!state.branches[action.id]) throw new Error('Branch not found.');
      state.activeBranch = action.id;
      if (!currentWorld(state).seeds.some(seed => seed.id === state.selectedId)) state.selectedId = currentWorld(state).seeds[0]?.id || null;
      return state;
    }
    case 'branch:commit': {
      if (state.activeBranch === 'main') throw new Error('The present is already active.');
      const source = state.branches[state.activeBranch];
      const nextWorld = copy(source.world);
      trace(nextWorld, 'Possibility committed', `Accepted ${source.name} as the present.`, 'commit');
      state.branches.main.world = nextWorld;
      source.status = 'committed';
      state.activeBranch = 'main';
      break;
    }
    case 'release': {
      if (action.kind === 'bond') {
        const target = world.bonds.find(bond => bond.id === action.id);
        world.bonds = world.bonds.filter(bond => bond.id !== action.id);
        if (target) trace(world, 'Bond released', target.label, 'release');
      } else if (action.kind === 'seed') {
        const target = find(action.id);
        if (!target) throw new Error('Seed not found.');
        world.seeds = world.seeds.filter(seed => seed.id !== action.id);
        world.bonds = world.bonds.filter(bond => bond.from !== action.id && bond.to !== action.id);
        world.holes = world.holes.map(hole => hole.seedId === action.id ? { ...hole, seedId: null } : hole);
        state.selectedId = world.seeds[0]?.id || null;
        trace(world, 'Seed released', target.title, 'release');
      } else throw new Error('Release an existing seed or bond.');
      break;
    }
    case 'privacy:forget': {
      const doomed = find(action.id);
      if (!doomed) throw new Error('Seed not found.');
      for (const branch of Object.values(state.branches)) {
        const contents = branch.world;
        contents.seeds = contents.seeds.filter(seed => seed.id !== doomed.id && seed.parentId !== doomed.id);
        const keep = new Set(contents.seeds.map(seed => seed.id));
        contents.bonds = contents.bonds.filter(bond => keep.has(bond.from) && keep.has(bond.to));
        contents.holes = contents.holes.filter(hole => !hole.seedId || keep.has(hole.seedId));
        contents.traces = contents.traces.filter(item => !`${item.title} ${item.detail}`.includes(doomed.title) && !`${item.title} ${item.detail}`.includes(doomed.id));
      }
      state.selectedId = currentWorld(state).seeds[0]?.id || null;
      // Deliberately do not trace the forgotten name or its ID.
      break;
    }
    default: throw new Error(`Unknown Aperture action: ${action.type}`);
  }
  return state;
}

export function makeSharePack(state, ids) {
  const world = currentWorld(state);
  const include = new Set(ids.filter(id => world.seeds.some(seed => seed.id === id)));
  const pack = {
    format: 'hole-aperture-seeds', version: APERTURE_VERSION, exportedAt: new Date().toISOString(),
    seeds: world.seeds.filter(seed => include.has(seed.id)).map(seed => { const shared = copy(seed); delete shared.resource; return shared; }),
    bonds: world.bonds.filter(bond => include.has(bond.from) && include.has(bond.to)).map(copy)
  };
  // No private Pacts, traces, other branches or ambient environment are exported.
  return pack;
}

export function importSharePack(state, pack) {
  if (!pack || pack.format !== 'hole-aperture-seeds' || !Array.isArray(pack.seeds) || !Array.isArray(pack.bonds) || pack.seeds.length > 80 || pack.bonds.length > 160) throw new Error('Invalid or oversized Aperture share pack.');
  let next = copy(state);
  const world = currentWorld(next);
  const map = new Map();
  for (const input of pack.seeds) {
    if (!input || typeof input !== 'object') throw new Error('Invalid seed in share pack.');
    const seed = createSeed({ ...input, resource: null, id: uid('seed'), x: Number(input.x) + 60, y: Number(input.y) + 45 });
    map.set(input.id, seed.id);
    world.seeds.push(seed);
  }
  for (const input of pack.bonds) {
    if (map.has(input.from) && map.has(input.to) && input.from !== input.to) world.bonds.push({
      id: uid('bond'), from: map.get(input.from), to: map.get(input.to),
      label: cleanText(input.label, 100), mode: ['drives', 'inspires', 'disputes', 'depends', 'shares'].includes(input.mode) ? input.mode : 'shares',
      strength: Math.max(0, Math.min(100, Number(input.strength) || 50))
    });
  }
  trace(world, 'Seeds received', `${map.size} shared seeds were imported locally.`, 'share');
  return next;
}

export function hydrateApertureState(data) {
  if (!data || data.version !== APERTURE_VERSION || !data.branches || typeof data.branches !== 'object' || Array.isArray(data.branches) || !Object.hasOwn(data.branches, 'main') || !Object.hasOwn(data.branches, data.activeBranch)) throw new Error('Unsupported Aperture state.');
  if (Object.keys(data.branches).length > 40) throw new Error('Too many branches.');
  for (const branch of Object.values(data.branches)) {
    if (!branch?.world || !Array.isArray(branch.world.seeds) || !Array.isArray(branch.world.bonds) || !Array.isArray(branch.world.holes) || !Array.isArray(branch.world.traces)) throw new Error('Incomplete branch.');
    // Imports share the Hole origin: reject malformed render values before mounting.
    if (typeof branch.id !== 'string' || typeof branch.name !== 'string' || typeof branch.status !== 'string' || typeof branch.createdAt !== 'string') throw new Error('Invalid branch metadata.');
    const world = branch.world;
    if (!world.field || typeof world.field.intent !== 'string' || typeof world.field.atmosphere !== 'string') throw new Error('Invalid Field.');
    for (const key of ['focus', 'novelty', 'evidence']) if (!Number.isFinite(world.field[key])) throw new Error('Invalid Field value.');
    for (const seed of world.seeds) {
      if (!seed || !SEED_KINDS.includes(seed.kind) || !CERTAINTY.includes(seed.certainty) || !Number.isFinite(seed.x) || !Number.isFinite(seed.y) || typeof seed.anchored !== 'boolean') throw new Error('Invalid Seed.');
      if (seed.resource) resourceReference(seed.resource);
      for (const key of ['id', 'title', 'description', 'source']) if (typeof seed[key] !== 'string') throw new Error('Invalid Seed text.');
      if (!Array.isArray(seed.tags) || seed.tags.some(tag => typeof tag !== 'string')) throw new Error('Invalid Seed tags.');
    }
    for (const bond of world.bonds) {
      if (!bond || !Number.isFinite(bond.strength) || bond.strength < 0 || bond.strength > 100) throw new Error('Invalid Bond strength.');
    }
    for (const hole of world.holes) if (!hole || typeof hole.question !== 'string') throw new Error('Invalid Hole.');
    for (const event of world.traces) if (!event || typeof event.title !== 'string' || typeof event.detail !== 'string') throw new Error('Invalid Trace.');
    if (branch.world.seeds.length > 500 || branch.world.bonds.length > 1500 || branch.world.holes.length > 500) throw new Error('Workspace exceeds local limits.');
  }
  const state = copy(data);
  state.pacts = { ...DEFAULT_PACT, ...state.pacts, externalActions: false };
  if (!LENSES.includes(state.lens)) state.lens = 'space';
  return state;
}
