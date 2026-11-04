import { createFileDialogs } from './aperture-files.js';
import {
  APERTURE_STORAGE_KEY, SEED_KINDS, CERTAINTY, LENSES, createWorkspace,
  currentWorld, selectedSeed, variantIdeas, diagnoseWorld, applyApertureAction,
  makeSharePack, importSharePack, hydrateApertureState
} from './aperture-model.js';

const $ = id => document.getElementById(id);
const html = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const prettify = value => value.charAt(0).toUpperCase() + value.slice(1);
const icons = { sound: '♫', visual: '◈', thought: '✧', knowledge: '▤', space: '⬡', person: '♧', process: '⌘' };
const lensMeta = {
  space: ['SPATIAL LENS', 'A field of possibilities', 'Drag a Seed. Drag the empty field to explore. Scroll or pinch to zoom.'],
  meaning: ['SEMANTIC LENS', 'Connections before coordinates', 'Group and focus Seeds by meaning, not storage location.'],
  time: ['TEMPORAL LENS', 'The causal record', 'Every meaningful transformation leaves a Trace. Undo is available.'],
  possibility: ['POSSIBILITY LENS', 'Uncommitted futures', 'Rehearse an alternative. Switch Branches or commit an experiment.'],
  proof: ['EPISTEMIC LENS', 'What do we actually know?', 'Distinguish observation from inference, imagination and uncertainty.'],
  score: ['PERFORMANCE LENS', 'Relationships as instruments', 'Tune Bonds as signals. These are live conceptual modulation controls.']
};

let state;
try { state = hydrateApertureState(JSON.parse(localStorage.getItem(APERTURE_STORAGE_KEY))); }
catch { state = createWorkspace('studio'); }
let past = [];
let future = [];
let camera = { x: 0, y: 0, scale: .75, initialized: false };
let pointerState = null;
let activePointers = new Map();
let pinch = null;
let toastTimer;
let dialogSubmit = null;
const companion = window.HoleOperatorBridge?.create();
let pairedModels = [];
const holeFiles = createFileDialogs({ core: window.HoleCore, dispatch, getState: () => currentWorld(state), toast });
window.HoleApertureLifecycle = Object.freeze({ beforeLeave: () => save() });

function save() {
  try { localStorage.setItem(APERTURE_STORAGE_KEY, JSON.stringify(state)); return true; }
  catch { toast('Storage is full or disabled. Export your world to preserve it.'); return false; }
}
function toast(message) {
  const element = $('ap-toast');
  element.textContent = message; element.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { element.hidden = true; }, 4100);
}
function dispatch(action, { history = true } = {}) {
  try {
    const next = applyApertureAction(state, action);
    if (history) { past.push(state); if (past.length > 45) past.shift(); future = []; }
    state = next; save(); render();
    return true;
  } catch (error) { toast(error.message); return false; }
}
function undo() {
  if (!past.length) { toast('Nothing to undo.'); return; }
  future.push(state); state = past.pop(); save(); render(); toast('Previous state restored.');
}
function redo() {
  if (!future.length) { toast('Nothing to redo.'); return; }
  past.push(state); state = future.pop(); save(); render(); toast('Change restored.');
}
function centerCamera(force = false) {
  if (camera.initialized && !force) return;
  const rect = $('ap-stage').getBoundingClientRect();
  camera = { x: rect.width / 2 - 650 * .76, y: rect.height / 2 - 420 * .76, scale: .76, initialized: true };
}
function applyCamera() {
  const world = $('ap-canvas-world');
  if (world) world.style.transform = `translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`;
}
function zoom(factor, point) {
  const rect = $('ap-stage').getBoundingClientRect();
  const x = point?.x ?? rect.width / 2, y = point?.y ?? rect.height / 2;
  const scale = Math.max(.35, Math.min(2, camera.scale * factor));
  const amount = scale / camera.scale;
  camera.x = x - (x - camera.x) * amount;
  camera.y = y - (y - camera.y) * amount;
  camera.scale = scale; applyCamera();
}
function renderLenses() {
  $('ap-lenses').innerHTML = LENSES.map(lens => `<button type="button" role="tab" data-act="lens" data-lens="${lens}" aria-selected="${lens === state.lens}">${prettify(lens)}</button>`).join('');
}
function renderField() {
  const field = currentWorld(state).field;
  $('ap-world-name').textContent = state.name;
  $('ap-world-subtitle').textContent = field.atmosphere;
  $('ap-intent').value = field.intent;
  $('ap-sliders').innerHTML = ['focus', 'novelty', 'evidence'].map(key => `<div class="ap-slider-row"><div><label for="ap-field-${key}">${prettify(key)}</label><output id="ap-out-${key}">${field[key]}</output></div><input type="range" id="ap-field-${key}" min="0" max="100" step="1" value="${field[key]}"></div>`).join('');
  $('ap-pacts').innerHTML = [
    ['suggestions', 'Concept suggestions', 'Local deterministic proposals'],
    ['drafts', 'Reversible experiments', 'Permit Branch creation'],
    ['sharing', 'Export selected Seeds', 'Only through an explicit action'],
    ['externalActions', 'External actions', 'Disabled in this prototype']
  ].map(([key, label, description]) => `<label class="ap-pact"><span>${label}<small>${description}</small></span><input type="checkbox" data-pact="${key}" ${state.pacts[key] ? 'checked' : ''} ${key === 'externalActions' ? 'disabled' : ''}></label>`).join('');
}
function renderStage() {
  const world = currentWorld(state);
  const meta = lensMeta[state.lens];
  $('ap-lens-kicker').textContent = meta[0]; $('ap-stage-title').textContent = meta[1]; $('ap-stage-hint').textContent = meta[2];
  $('ap-stage').style.touchAction = state.lens === 'space' ? 'none' : 'pan-y';
  $('ap-branch-indicator').textContent = `${state.activeBranch === 'main' ? '◉' : '◇'} ${state.branches[state.activeBranch].name.toUpperCase()}`;
  const diagnostics = diagnoseWorld(world);
  $('ap-world-stats').textContent = `${world.seeds.length} SEEDS · ${world.bonds.length} BONDS · ${diagnostics.unanswered.length} OPEN HOLES`;
  for (const button of document.querySelectorAll('.ap-spatial-control')) button.hidden = state.lens !== 'space';
  if (state.lens === 'space') renderSpace(world);
  else if (state.lens === 'meaning') renderMeaning(world);
  else if (state.lens === 'time') renderTime(world);
  else if (state.lens === 'possibility') renderPossibility();
  else if (state.lens === 'proof') renderProof(world);
  else if (state.lens === 'score') renderScore(world);
}
function bondPath(from, to) {
  const dx = to.x - from.x;
  return `M ${from.x} ${from.y} C ${from.x + dx * .48} ${from.y},${to.x - dx * .48} ${to.y},${to.x} ${to.y}`;
}
function renderSpace(world) {
  centerCamera();
  const points = new Map(world.seeds.map(seed => [seed.id, seed]));
  const bonds = world.bonds.map(bond => {
    const from = points.get(bond.from), to = points.get(bond.to);
    if (!from || !to) return '';
    return `<g><path d="${bondPath(from,to)}" fill="none" stroke="${bond.mode === 'disputes' ? '#dfac96' : '#92c4bf'}" stroke-opacity="${.2 + bond.strength / 170}" stroke-width="${1 + bond.strength / 28}" stroke-linecap="round"/><circle cx="${(from.x + to.x)/2}" cy="${(from.y + to.y)/2}" r="${3 + bond.strength/40}" fill="#b6d5d0" opacity=".7"/></g>`;
  }).join('');
  const seeds = world.seeds.map(seed => `<button type="button" class="ap-node" data-seed="${html(seed.id)}" data-kind="${seed.kind}" data-anchored="${seed.anchored}" style="left:${seed.x}px;top:${seed.y}px" aria-pressed="${state.selectedId === seed.id}" aria-label="Select ${html(seed.title)}"><div class="ap-node-head"><span class="ap-node-icon">${icons[seed.kind]}</span><span class="ap-node-eyebrow">${html(seed.kind)} ${seed.certainty === 'disputed' ? '<span class="ap-node-note">?</span>' : ''}</span></div><h3>${html(seed.title)}</h3><p>${html(seed.description || 'An unfinished possibility.')}</p></button>`).join('');
  const holes = world.holes.filter(hole => hole.status === 'open' && points.has(hole.seedId)).map(hole => {
    const seed = points.get(hole.seedId);
    return `<button type="button" class="ap-hole-orb" style="left:${seed.x + 108}px;top:${seed.y - 50}px" data-act="hole" data-hole="${html(hole.id)}" title="${html(hole.question)}" aria-label="Explore Hole: ${html(hole.question)}">◌</button>`;
  }).join('');
  $('ap-stage').innerHTML = `<div class="ap-canvas-world" id="ap-canvas-world"><svg class="ap-bonds" viewBox="0 0 1340 860" aria-hidden="true">${bonds}</svg>${seeds}${holes}</div>`;
  applyCamera();
}
function renderMeaning(world) {
  const tagMap = new Map();
  for (const seed of world.seeds) for (const tag of seed.tags.length ? seed.tags : ['unclassified']) {
    if (!tagMap.has(tag)) tagMap.set(tag, []);
    tagMap.get(tag).push(seed);
  }
  const groups = [...tagMap].sort((a,b)=> b[1].length - a[1].length);
  $('ap-stage').innerHTML = `<div class="ap-list-stage"><p class="ap-list-title">Each Seed may inhabit multiple meanings. Select it to see its Bonds and editable properties.</p><div class="ap-stage-grid">${groups.map(([tag, seeds])=>`<div class="ap-evidence"><div><small>${html(tag.toUpperCase())} · ${seeds.length} SEEDS</small>${seeds.map(seed=>`<button type="button" data-seed="${html(seed.id)}" class="ap-semantic-card ${state.selectedId === seed.id ? 'is-selected' : ''}"><h3>${html(seed.title)}</h3><p>${html(seed.description)}</p></button>`).join('')}</div></div>`).join('')}</div></div>`;
}
function renderTime(world) {
  $('ap-stage').innerHTML = `<div class="ap-list-stage"><p class="ap-list-title">An inspectable record of changes in this Branch. Use Undo or Branches to explore alternatives.</p>${world.traces.map(event=>`<article class="ap-timeline-item"><time>${html(new Date(event.at).toLocaleString())}</time><div><h3>${html(event.title)}</h3><p>${html(event.detail)}</p></div></article>`).join('')}</div>`;
}
function renderPossibility() {
  const entries = Object.values(state.branches).sort((a,b)=>a.createdAt.localeCompare(b.createdAt));
  const selected = selectedSeed(state);
  const options = variantIdeas(selected, currentWorld(state).field);
  $('ap-stage').innerHTML = `<div class="ap-list-stage"><p class="ap-list-title">Branch the current reality. Nothing changes in the Present until you deliberately Commit.</p><div class="ap-stage-grid">${entries.map(branch=>`<button type="button" data-act="switch-branch" data-branch="${html(branch.id)}" class="ap-semantic-card ${branch.id === state.activeBranch ? 'is-selected' : ''}"><small>${branch.id === 'main' ? '◉ PRESENT' : '◇ '+html(branch.status.toUpperCase())}</small><h3>${html(branch.name)}</h3><p>${branch.world.seeds.length} Seeds · ${branch.world.bonds.length} Bonds · forked from ${html(branch.parentId || 'origin')}</p></button>`).join('')}</div><p class="ap-list-title" style="margin-top:25px">THREE COUNTERFACTUAL DIRECTIONS · ${html(selected?.title || 'YOUR FIELD')}</p><div class="ap-stage-grid">${options.map((option,i)=>`<button class="ap-semantic-card" data-act="variant" data-index="${i}"><small>REHEARSE ${i + 1}</small><h3>${html(option.title)}</h3><p>${html(option.direction)}</p></button>`).join('')}</div>${state.activeBranch !== 'main' ? '<button class="ap-new-seed" data-act="commit">Commit this Branch as the Present</button>' : ''}</div>`;
}
function renderProof(world) {
  const counts = Object.fromEntries(CERTAINTY.map(key=>[key,world.seeds.filter(seed=>seed.certainty===key).length]));
  $('ap-stage').innerHTML = `<div class="ap-list-stage"><p class="ap-list-title">Know the difference between what is proven and what is being imagined. Source fields are user-authored metadata, not automatic verification.</p><div class="ap-stage-grid">${CERTAINTY.map(key=>`<div class="ap-evidence"><div><small>${html(key.toUpperCase())} · ${counts[key]}</small>${world.seeds.filter(seed=>seed.certainty===key).map(seed=>`<button class="ap-semantic-card ${state.selectedId===seed.id?'is-selected':''}" data-seed="${html(seed.id)}"><h3>${html(seed.title)}</h3><p>${html(seed.source || 'No source attached.')}</p></button>`).join('') || '<p>Nothing classified here yet.</p>'}</div></div>`).join('')}</div></div>`;
}
function renderScore(world) {
  const points = new Map(world.seeds.map(seed=>[seed.id,seed]));
  $('ap-stage').innerHTML = `<div class="ap-list-stage"><p class="ap-list-title">Each Bond is a tunable relationship. Click Tune to change its strength, or Braid to add a new signal.</p>${world.bonds.map(bond=>`<div class="ap-score-row"><span>${html(points.get(bond.from)?.title || '?')}<small>${html(bond.mode)} → ${html(points.get(bond.to)?.title || '?')}</small></span><div class="ap-score-meter"><span style="width:${bond.strength}%"></span></div><button data-act="tune" data-bond="${html(bond.id)}">${bond.strength}% ✎</button></div>`).join('') || '<p>No Bonds yet. Braid two Seeds to begin.</p>'}<button class="ap-new-seed" data-act="braid">＋ Braid a new relationship</button></div>`;
}
function renderBottom() {
  const world = currentWorld(state), diagnostics = diagnoseWorld(world), seed = selectedSeed(state);
  const cards = [
    ...diagnostics.unanswered.slice(0,3).map(hole=>({ title: hole.question, subtitle:'OPEN HOLE', act:'hole', id:hole.id })),
    ...diagnostics.unconnected.slice(0,3).map(item=>({ title:item.title, subtitle:'UNCONNECTED SEED', act:'choose', id:item.id })),
    ...variantIdeas(seed,world.field).slice(0,2).map((item,index)=>({ title:item.direction, subtitle:'COUNTERFORCE / REHEARSE', act:'variant', index }))
  ];
  $('ap-bottom-panel').innerHTML = `<div class="ap-bottom-header"><span>◌ THE UNRESOLVED</span><span>${diagnostics.unconnected.length} UNCONNECTED · ${diagnostics.unanswered.length} QUESTIONS</span></div><div class="ap-bottom-cards">${cards.map(item=>`<button class="ap-bottom-card" data-act="${item.act}" ${item.id ? `data-id="${html(item.id)}"` : ''} ${item.index !== undefined ? `data-index="${item.index}"` : ''}>${html(item.title)}<small>${item.subtitle}</small></button>`).join('') || '<span class="ap-muted">Everything has a relationship. Open a new Hole to explore more.</span>'}</div>`;
}
function renderInspector() {
  const world = currentWorld(state), seed = selectedSeed(state);
  if (!seed) {
    $('ap-inspector-content').innerHTML = `<span class="ap-eyebrow">THE OBSERVER</span><h3>Nothing selected.</h3><p>Select a Seed to inspect and transform it. Or plant something new.</p><button class="ap-full" data-act="add">Plant a Seed ＋</button><div class="ap-inspector-section"><strong>THE FABRIC</strong><p>${world.seeds.length} Seeds · ${world.bonds.length} Bonds · ${world.holes.length} Holes</p><button data-act="menu">Open workspace menu</button></div>`;
    return;
  }
  const bonds = world.bonds.filter(bond=>bond.from===seed.id || bond.to===seed.id);
  const related = bonds.map(bond=>({ bond, other:world.seeds.find(item=>item.id===(bond.from===seed.id?bond.to:bond.from)) }));
  const holes = world.holes.filter(hole=>hole.seedId===seed.id);
  $('ap-inspector-content').innerHTML = `<span class="ap-eyebrow">SEED / INSPECTOR</span><h3>${html(seed.title)}</h3><span class="ap-type ${['unknown','disputed'].includes(seed.certainty)?'is-uncertain':''}">${html(seed.kind)}</span><p>${html(seed.description || 'An unfinished thought waiting to become something.')}</p><div class="ap-chips">${seed.tags.map(tag=>`<span class="ap-chip">#${html(tag)}</span>`).join('')}</div>
    <div class="ap-inspector-section"><strong>EDIT THE MATERIAL</strong><label for="ap-edit-title">Name</label><input id="ap-edit-title" data-inspect="title" value="${html(seed.title)}" maxlength="100"><label for="ap-edit-description">Description</label><textarea id="ap-edit-description" data-inspect="description">${html(seed.description)}</textarea><label for="ap-edit-tags">Meaning tags (comma-separated)</label><input id="ap-edit-tags" data-inspect="tags" value="${html(seed.tags.join(', '))}"><label for="ap-edit-certainty">Epistemic state</label><select id="ap-edit-certainty" data-inspect="certainty">${CERTAINTY.map(key=>`<option value="${key}" ${seed.certainty===key?'selected':''}>${prettify(key)}</option>`).join('')}</select><label for="ap-edit-source">Source / provenance (user-entered)</label><input id="ap-edit-source" data-inspect="source" value="${html(seed.source)}" placeholder="Reference or original source"><button class="ap-full" data-act="anchor">${seed.anchored?'Release anchor':'Anchor this Seed'} ⌖</button></div>
    <div class="ap-inspector-section"><strong>BONDS · ${related.length}</strong><div class="ap-link-list">${related.map(({bond,other})=>`<div class="ap-link"><div><span>${html(other?.title || 'Unknown')}</span><button class="ap-mini" data-act="release-bond" data-bond="${html(bond.id)}" aria-label="Release Bond">×</button></div><small>${html(bond.label)} · ${bond.strength}%</small></div>`).join('')||'<p>No Bonds. Connect this Seed to another.</p>'}</div><button class="ap-full" data-act="braid">Braid another connection ↗</button></div><div class="ap-inspector-section"><strong>HOLES · ${holes.length}</strong>${holes.map(hole=>`<button class="ap-full" data-act="hole" data-hole="${html(hole.id)}">${hole.status==='resolved'?'✓':'◌'} ${html(hole.question)}</button>`).join('')}<button class="ap-full" data-act="open">Open a Hole ◌</button><button class="ap-full" data-act="forget">Forget across all Branches</button></div>`;
}
function render() { renderLenses(); renderField(); renderStage(); renderBottom(); renderInspector();
  const seed=selectedSeed(state);
  if(seed?.resource){
    const button=document.createElement('button');button.className='ap-full';button.textContent='Open Hole text file ↗';button.dataset.act='file-open';
    $('ap-inspector-content').append(button);
  }
}

function showDialog(kicker, title, body, submitLabel, onSubmit) {
  $('ap-dialog-kicker').textContent = kicker;
  $('ap-dialog-title').textContent = title;
  $('ap-dialog-body').innerHTML = body;
  $('ap-dialog-submit').textContent = submitLabel;
  $('ap-dialog-submit').hidden = !onSubmit;
  dialogSubmit = onSubmit || null;
  if ($('ap-dialog').open) $('ap-dialog').close();
  $('ap-dialog').showModal();
}
function closeDialog() { $('ap-dialog').close(); dialogSubmit = null; }
function optionSeeds(selected) {
  return currentWorld(state).seeds.map(seed=>`<option value="${html(seed.id)}" ${selected === seed.id ? 'selected':''}>${html(seed.title)}</option>`).join('');
}
function openCreateSeed() {
  showDialog('NEW MATERIAL','Plant a Seed',`<p>Anything can begin as a Seed: a sound, idea, source, image, person, place, or process.</p><label>Name</label><input name="title" required maxlength="100" autofocus placeholder="An unfinished possibility"><label>Kind</label><select name="kind">${SEED_KINDS.map(kind=>`<option value="${kind}">${prettify(kind)}</option>`).join('')}</select><label>Description</label><textarea name="description" placeholder="What is it? What might it become?"></textarea><label>Meaning tags</label><input name="tags" placeholder="rhythm, atmosphere, research">`,'Plant Seed',values=>dispatch({type:'seed:add',seed:values}));
}
function openHole(holeId) {
  const hole = currentWorld(state).holes.find(item=>item.id===holeId);
  if (hole) {
    const seed = currentWorld(state).seeds.find(item=>item.id===hole.seedId);
    const variants = variantIdeas(seed,currentWorld(state).field);
    showDialog('UNRESOLVED POSSIBILITY','Inside the Hole',`<p>${html(hole.question)}</p><p>Connected Seed: ${html(seed?.title || 'The entire field')}</p><div class="ap-evidence">${variants.map((idea,index)=>`<div><small>SPECULATIVE DIRECTION ${index+1}</small><p>${html(idea.direction)}</p><button type="button" class="ap-inline-button" data-act="variant" data-index="${index}">Rehearse this ↗</button></div>`).join('')}</div>`,hole.status==='resolved'?'Reopen Hole':'Mark resolved',()=>dispatch({type:'hole:resolve',id:hole.id,status:hole.status==='resolved'?'open':'resolved'}));
  } else showDialog('NEW POSSIBILITY','Open a Hole',`<p>Begin with an uncertainty rather than a command.</p><label>What's unresolved?</label><textarea name="question" required placeholder="What if this could become something else?"></textarea><label>Attach it to</label><select name="seedId"><option value="">The entire Field</option>${optionSeeds(state.selectedId)}</select>`,'Open Hole',values=>dispatch({type:'hole:open',question:values.question,seedId:values.seedId}));
}
function openBraid() {
  const seed = selectedSeed(state);
  if (currentWorld(state).seeds.length < 2) { toast('Plant at least two Seeds before braiding them.'); return; }
  showDialog('RELATIONSHIP','Braid two Seeds',`<p>Make a relationship explicit. Every Bond can later be tuned in the Score Lens.</p><label>From</label><select name="from">${optionSeeds(seed?.id)}</select><label>To</label><select name="to">${optionSeeds(currentWorld(state).seeds.find(item=>item.id!==seed?.id)?.id)}</select><label>Nature of the relationship</label><select name="mode"><option value="drives">Drives</option><option value="inspires">Inspires</option><option value="disputes">Disputes</option><option value="depends">Depends on</option><option value="shares">Shares with</option></select><label>Describe the relationship</label><input name="label" value="influences" maxlength="100"><label>Strength</label><input name="strength" type="range" value="60" min="0" max="100">`,'Braid Bond',values=>dispatch({type:'bond:add',...values}));
}
function openBranch(variantIndex = null) {
  const seed = selectedSeed(state);
  const idea = variantIndex === null ? null : variantIdeas(seed,currentWorld(state).field)[Number(variantIndex)];
  showDialog('COUNTERFACTUAL','Rehearse a future',`<p>Fork your current reality. The Present is preserved until you deliberately Commit.</p>${idea?`<p><strong>Direction:</strong> ${html(idea.direction)}</p>`:''}<label>Branch name</label><input name="name" required value="${html(idea?.title || `What if ${seed?.title || 'everything'} changed?`)}" maxlength="100">`,'Create reversible Branch',values=>dispatch({type:'branch:create',name:values.name,seedId:seed?.id,variant:Boolean(idea),variantIndex:Number(variantIndex)||0}));
}
function offer() {
  if (!state.pacts.sharing) { toast('Enable “Export selected Seeds” in your Pact first.'); return; }
  showDialog('SCOPED EXCHANGE','Offer a fragment of your world',`<p>Only checked Seeds and Bonds entirely between them will be included. No private Pacts, hidden Branches, or Traces are included. This creates a local JSON file; it sends nothing.</p>${currentWorld(state).seeds.map(seed=>`<label class="ap-dialog-option"><input type="checkbox" name="seed" value="${html(seed.id)}" ${seed.id===state.selectedId?'checked':''}> ${html(seed.title)} <small>· ${html(seed.kind)}</small></label>`).join('')}`,'Download selected Seeds',(_values,form)=>{
    const ids = [...form.querySelectorAll('input[name=seed]:checked')].map(input=>input.value);
    if (!ids.length) { toast('Choose at least one Seed.'); return false; }
    downloadJSON('aperture-offer.json',makeSharePack(state,ids)); toast('Your scoped share pack was downloaded locally.');
  });
}
function confirmCommit() {
  if (state.activeBranch==='main') { toast('You are already in the Present.'); return; }
  const branch = state.branches[state.activeBranch];
  showDialog('IRREVERSIBLE DECISION?','Commit this possibility',`<p>Make <strong>${html(branch.name)}</strong> the new Present. The old Present remains recoverable through Undo in this session. Export a full backup if you want lasting historical checkpoints.</p>`,'Commit to Present',()=>dispatch({type:'branch:commit'}));
}
function release() {
  const seed=selectedSeed(state);
  if (!seed) { toast('Select a Seed to release.'); return; }
  showDialog('RELEASE','Remove this Seed?',`<p>This removes <strong>${html(seed.title)}</strong> from the current Branch, releases its Bonds, and detaches its Holes. Undo is available during this session.</p>`,'Release Seed',()=>dispatch({type:'release',kind:'seed',id:seed.id}));
}
function forget() {
  const seed=selectedSeed(state);
  if (!seed)return;
  showDialog('PRIVACY / ERASURE','Forget this Seed everywhere?',`<p>Erase <strong>${html(seed.title)}</strong> from every Branch, remove connected relationships and relevant Traces, and clear the in-session Undo history. This cannot delete exported backups or files shared elsewhere.</p><p>This is deliberately different from a reversible Release.</p>`,'Forget permanently in this world',()=>{
    try {const next=applyApertureAction(state,{type:'privacy:forget',id:seed.id});state=next;past=[];future=[];save();render();toast('This Seed was forgotten from the local workspace.');return true;}
    catch(error){toast(error.message);return false;}
  });
}
function menu() {
  showDialog('YOUR WORLD','Aperture controls',`<p>Your world is stored separately. Explicit Hole file edits create real versions in the shared file library.</p><div class="ap-evidence"><div><button data-act="template" data-template="studio" class="ap-inline-button">New creative world ↗</button><button data-act="template" data-template="research" class="ap-inline-button">New research world ↗</button><button data-act="template" data-template="social" class="ap-inline-button">New collaboration world ↗</button><button data-act="template" data-template="blank" class="ap-inline-button">New empty world ↗</button></div><div><button data-act="backup" class="ap-inline-button">Export entire workspace as JSON ↗</button><button data-act="import" class="ap-inline-button">Import a local JSON world or Offer ↗</button><button data-act="intelligence" class="ap-inline-button">Connect an actual local model ↗</button></div><div><strong>Talk Bar examples</strong><p>“seed a floating city” · “open what if memory had a shape?” · “lens proof” · “rehearse” · “what is missing?” · “braid song with sculpture”</p></div></div>`,'',null);
}
function intelligence() {
  if (!companion) { toast('Local model intelligence needs a companion service, which is not included in this Hole build.'); return; }
  if (!companion.paired) {
    showDialog('OPTIONAL LOCAL INFERENCE','Pair your local model',`<p>Start a compatible Hole UCO companion on your own Mac, then paste its pairing code. The code stays in this browser tab's memory and is never stored with your world. Only the selected Seed and your explicitly submitted prompt will be sent to the fixed local companion at 127.0.0.1:8790.</p><label>Companion pairing code</label><input type="password" name="token" autocomplete="off" spellcheck="false" minlength="32" required>`,'Pair locally',async values=>{
      try { await companion.pair(values.token); const listing=await companion.models(); pairedModels=listing.models||[]; toast(`Connected to local companion. ${pairedModels.length} installed models found.`); return true; }
      catch(error){toast(error.message);return false;}
    });
    return;
  }
  if (!state.pacts.suggestions) { toast('Allow concept suggestions in your Pact first.'); return; }
  if (!pairedModels.length) { toast('The companion is paired but no Ollama or LM Studio models were found.'); return; }
  const seed=selectedSeed(state),world=currentWorld(state);
  showDialog('LOCAL INFERENCE','Ask a thinking partner',`<p>Actual on-device inference through your paired companion. Nothing is sent until you submit. The answer will remain unverified until you inspect it.</p><label>Local model</label><select name="model">${pairedModels.map(model=>`<option value="${html(model.name)}">${html(model.name)} · ${html(model.provider)}</option>`).join('')}</select><label>Question or challenge</label><textarea name="question" required maxlength="2000">Challenge my assumptions about ${html(seed?.title || world.field.intent)} and suggest three unexpected but actionable directions.</textarea>`,'Ask local model',async values=>{
    const context = { world:state.name, intention:world.field.intent, selectedSeed:seed ? {title:seed.title,kind:seed.kind,description:seed.description,tags:seed.tags,certainty:seed.certainty}:null };
    try {
      const answer=await companion.chat({model:values.model,prompt:`Context: ${JSON.stringify(context)}\n\nRequest: ${values.question}`,system:'You are an experimental creative thinking partner inside Hole OS Aperture. Be imaginative but precise. Clearly distinguish speculative ideas from verified facts. Do not claim to execute actions. Give a concise response.'});
      showDialog('UNVERIFIED LOCAL OUTPUT','A possible direction',`<p>This response came from your selected on-device model. Inspect it before making it part of your world.</p><textarea readonly rows="10">${html(answer)}</textarea><p>No changes have been made yet.</p>`,'Plant response as a Seed',()=>dispatch({type:'seed:add',seed:{title:`Model thought · ${values.question.slice(0,55)}`,kind:'thought',description:answer,certainty:'inferred',source:`Local model: ${values.model}`,tags:['model','speculation']}}));
      return false;
    }catch(error){toast(`Local model error: ${error.message}`);return false;}
  });
}
function downloadJSON(filename,data) {
  const blob = new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download=filename; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function action(name,button) {
  const seed=selectedSeed(state);
  if ($('ap-dialog').open && !['hole','variant'].includes(name)) closeDialog();
  switch(name) {
    case 'toggle-field': {
      const expanded=$('ap-app').classList.toggle('field-open');
      $('ap-scrim').hidden=!expanded;
      document.querySelector('.ap-mobile-fields').setAttribute('aria-expanded',String(expanded));
      break;
    }
    case 'toggle-inspector': {
      const expanded=$('ap-app').classList.toggle('inspector-open');
      button.setAttribute('aria-expanded',String(expanded));
      button.textContent=expanded?'Close inspector ↙':'Inspect ↗';
      break;
    }
    case 'files': holeFiles.picker().catch(error=>toast(error.message)); break;
    case 'file-open': holeFiles.editor(seed.id).catch(error=>toast(error.message)); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'lens': dispatch({type:'lens',lens:button.dataset.lens},{history:false}); break;
    case 'add': openCreateSeed(); break;
    case 'open': openHole(); break;
    case 'hole': openHole(button.dataset.hole||button.dataset.id); break;
    case 'braid': openBraid(); break;
    case 'peel': if(seed&&dispatch({type:'seed:peel',id:seed.id}))toast('The Seed has been peeled into editable facets.'); else if(!seed)toast('Select a Seed first.'); break;
    case 'anchor': if(seed)dispatch({type:'seed:anchor',id:seed.id}); else toast('Select a Seed first.'); break;
    case 'rehearse': openBranch(0); break;
    case 'variant': openBranch(button.dataset.index); break;
    case 'new-branch': openBranch(); break;
    case 'switch-branch': dispatch({type:'branch:switch',id:button.dataset.branch},{history:false}); break;
    case 'commit': confirmCommit(); break;
    case 'witness': dispatch({type:'lens',lens:'time'},{history:false}); break;
    case 'choose': dispatch({type:'select',id:button.dataset.id},{history:false}); break;
    case 'offer': offer(); break;
    case 'intelligence': intelligence(); break;
    case 'release': release(); break;
    case 'forget': forget(); break;
    case 'release-bond': showDialog('RELEASE','Unbraid this Bond?',`<p>The relationship will be removed from this Branch. Neither Seed is deleted.</p>`,'Release Bond',()=>dispatch({type:'release',kind:'bond',id:button.dataset.bond})); break;
    case 'rename': showDialog('IDENTITY','Rename this world',`<label>World name</label><input name="name" required maxlength="100" value="${html(state.name)}">`,'Rename',values=>dispatch({type:'name',name:values.name})); break;
    case 'tune': {
      const bond=currentWorld(state).bonds.find(bond=>bond.id===button.dataset.bond);
      if(bond)showDialog('MODULATION','Tune a Bond',`<p>${html(bond.label)}</p><label>Signal strength</label><input type="range" name="strength" min="0" max="100" value="${bond.strength}"><label>Relationship</label><input name="label" value="${html(bond.label)}" maxlength="100">`,'Apply modulation',values=>dispatch({type:'bond:update',id:bond.id,...values}));
      break;
    }
    case 'tilt': dispatch({type:'field:tilt',changes:{intent:$('ap-intent').value,focus:$('ap-field-focus').value,novelty:$('ap-field-novelty').value,evidence:$('ap-field-evidence').value}}); toast('The Field has been tilted.'); break;
    case 'zoom-in': zoom(1.18); break;
    case 'zoom-out': zoom(1/1.18); break;
    case 'zoom-reset': centerCamera(true); applyCamera(); break;
    case 'menu': menu(); break;
    case 'backup': downloadJSON('aperture-world.json',state); toast('Full world backup downloaded locally.'); break;
    case 'import': $('ap-import-file').click(); break;
    case 'template': {
      const template=button.dataset.template;
      if (!confirm('Replace your current experimental world? Export a backup first if you want to keep it.')) break;
      past.push(state);future=[];state=createWorkspace(template);camera.initialized=false;save();render();toast('A new world has begun.');break;
    }
    default: toast('That transformation is not available yet.');
  }
}

function talk(text) {
  const phrase=text.trim(); if(!phrase)return;
  const lower=phrase.toLowerCase();
  if (/^(?:lens|view)\s+/.test(lower)) {
    const lens=lower.replace(/^(?:lens|view)\s+/,'').trim();
    if(LENSES.includes(lens))dispatch({type:'lens',lens},{history:false});else toast('Available Lenses: '+LENSES.join(', '));return;
  }
  if (/^(?:seed|plant|add)\s+/.test(lower)) {
    dispatch({type:'seed:add',seed:{title:phrase.replace(/^(?:seed|plant|add)\s+/i,''),kind:'thought',description:'A Seed planted through the Talk Bar.'}});return;
  }
  if (/^(?:braid|connect)\s+/.test(lower)) {
    const match=phrase.match(/^(?:braid|connect)\s+(.+?)\s+(?:with|to)\s+(.+)$/i);
    if(match){const find=value=>currentWorld(state).seeds.find(s=>s.title.toLowerCase().includes(value.toLowerCase()));const from=find(match[1]),to=find(match[2]);if(from&&to){dispatch({type:'bond:add',from:from.id,to:to.id,label:'influences',mode:'inspires',strength:65});return;}}
    openBraid();return;
  }
  if (/^(?:rehearse|imagine alternatives|what if we branched)/.test(lower)){openBranch(0);return;}
  if (/^(?:what is missing|show gaps|find missing)/.test(lower)){dispatch({type:'lens',lens:'meaning'},{history:false});toast('The unresolved strip shows unconnected Seeds and open Holes.');return;}
  if (/^(?:offer|share)/.test(lower)){offer();return;}
  if (/^(?:ask model|local model|ask ai)/.test(lower)){intelligence();return;}
  if (/^(?:witness|history|trace)/.test(lower)){dispatch({type:'lens',lens:'time'},{history:false});return;}
  const question=phrase.replace(/^(?:open|question|ask)\s+/i,'').trim();
  if(dispatch({type:'hole:open',question,seedId:state.selectedId}))toast('A new Hole opened around your selected Seed.');
}

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-act]');
  if(button){event.preventDefault();action(button.dataset.act,button);return;}
  const seed=event.target.closest('[data-seed]');
  if(seed && !pointerState?.moved)dispatch({type:'select',id:seed.dataset.seed},{history:false});
});
document.addEventListener('change',event=>{
  const pact=event.target.closest('[data-pact]');
  if(pact){dispatch({type:'pact:set',key:pact.dataset.pact,value:pact.checked});return;}
  const inspector=event.target.closest('[data-inspect]');
  if(inspector && state.selectedId)dispatch({type:'seed:update',id:state.selectedId,changes:{[inspector.dataset.inspect]:inspector.value}});
});
document.addEventListener('input',event=>{
  const match=event.target.id?.match(/^ap-field-(focus|novelty|evidence)$/);
  if(match)$(`ap-out-${match[1]}`).textContent=event.target.value;
});
$('ap-dialog-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!dialogSubmit)return;
  const form=event.currentTarget,values=Object.fromEntries(new FormData(form));
  const callback=dialogSubmit;
  const button=$('ap-dialog-submit');button.disabled=true;
  try {const result=await callback(values,form);if(result!==false && $('ap-dialog').open)closeDialog();}
  catch(error){toast(error.message);}
  finally{button.disabled=false;}
});
$('ap-dialog-close').addEventListener('click',closeDialog);
$('ap-dialog-cancel').addEventListener('click',closeDialog);
$('ap-talk-form').addEventListener('submit',event=>{event.preventDefault();const value=$('ap-talk').value;$('ap-talk').value='';talk(value);});
document.addEventListener('keydown',event=>{
  const target=event.target;
  const editing=target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
  if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='z'&&!editing){event.preventDefault();if(event.shiftKey)redo();else undo();}
  if(event.key==='/'&&!editing&&!$('ap-dialog').open){event.preventDefault();$('ap-talk').focus();}
  if(event.key==='Escape'&&document.activeElement===$('ap-talk'))$('ap-talk').blur();
  if(event.key==='Escape'&&$('ap-app').classList.contains('field-open'))action('toggle-field',document.querySelector('.ap-mobile-fields'));
});

const stage=$('ap-stage');
stage.addEventListener('pointerdown',event=>{
  if(state.lens!=='space'||event.button!==0)return;
  // A Hole orb is an actual button; let its native click fire without pointer capture.
  if(event.target.closest('.ap-hole-orb'))return;
  activePointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  const target=event.target.closest('.ap-node');
  pointerState={id:event.pointerId,kind:target?'node':'pan',seedId:target?.dataset.seed||null,x:event.clientX,y:event.clientY,startX:camera.x,startY:camera.y,moved:false};
  if(target){const seed=currentWorld(state).seeds.find(item=>item.id===target.dataset.seed);pointerState.nodeX=seed?.x;pointerState.nodeY=seed?.y;}
  stage.setPointerCapture(event.pointerId);
});
stage.addEventListener('pointermove',event=>{
  if(!activePointers.has(event.pointerId))return;
  activePointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
  if(activePointers.size===2){
    const [a,b]=[...activePointers.values()];const distance=Math.hypot(a.x-b.x,a.y-b.y);
    if(!pinch)pinch={distance,scale:camera.scale};
    if(distance&&pinch.distance)zoom((pinch.scale*distance/pinch.distance)/camera.scale,{x:(a.x+b.x)/2-stage.getBoundingClientRect().left,y:(a.y+b.y)/2-stage.getBoundingClientRect().top});
    return;
  }
  if(!pointerState||pointerState.id!==event.pointerId)return;
  const dx=event.clientX-pointerState.x,dy=event.clientY-pointerState.y;
  if(Math.abs(dx)+Math.abs(dy)>5)pointerState.moved=true;
  if(!pointerState.moved)return;
  if(pointerState.kind==='pan'){
    camera.x=pointerState.startX+dx;camera.y=pointerState.startY+dy;applyCamera();
  }else if(pointerState.kind==='node'){
    const seed=currentWorld(state).seeds.find(item=>item.id===pointerState.seedId);
    if(seed?.anchored)return;
    const node=stage.querySelector('.ap-node[data-seed="'+CSS.escape(pointerState.seedId)+'"]');
    if(node){node.style.left=`${Math.max(55,Math.min(1240,pointerState.nodeX+dx/camera.scale))}px`;node.style.top=`${Math.max(55,Math.min(780,pointerState.nodeY+dy/camera.scale))}px`;}
  }
});
function pointerEnd(event){
  if(pointerState?.id===event.pointerId){
    if(pointerState.kind==='node'){
      const seed=currentWorld(state).seeds.find(item=>item.id===pointerState.seedId);
      if(pointerState.moved&&!seed?.anchored)dispatch({type:'seed:move',id:seed.id,x:seed.x+(event.clientX-pointerState.x)/camera.scale,y:seed.y+(event.clientY-pointerState.y)/camera.scale});
      else if(!pointerState.moved)dispatch({type:'select',id:pointerState.seedId},{history:false});
    }
    pointerState=null;
  }
  activePointers.delete(event.pointerId);if(activePointers.size<2)pinch=null;
  if(stage.hasPointerCapture(event.pointerId))stage.releasePointerCapture(event.pointerId);
}
stage.addEventListener('pointerup',pointerEnd);stage.addEventListener('pointercancel',pointerEnd);
stage.addEventListener('wheel',event=>{
  if(state.lens!=='space')return;
  event.preventDefault();
  const rect=stage.getBoundingClientRect();zoom(event.deltaY<0?1.09:1/1.09,{x:event.clientX-rect.left,y:event.clientY-rect.top});
},{passive:false});

$('ap-import-file').addEventListener('change',async event=>{
  const file=event.target.files?.[0];event.target.value='';if(!file)return;
  if(file.size>2_000_000){toast('Choose a JSON file smaller than 2 MB.');return;}
  try{
    const data=JSON.parse(await file.text());
    if(data.format==='hole-aperture-seeds'){
      if(!confirm(`Import ${data.seeds?.length || 0} shared Seeds into your current Branch?`))return;
      const next=importSharePack(state,data);past.push(state);future=[];state=next;
    }else{
      if(!confirm('Replace this experimental workspace with the imported backup?'))return;
      const next=hydrateApertureState(data);past.push(state);future=[];state=next;
    }
    camera.initialized=false;save();render();toast('Local JSON imported successfully.');
  }catch(error){toast('Import failed: '+error.message);}
});

const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
if(SpeechRecognition){
  const voice=$('ap-voice');voice.hidden=false;
  voice.addEventListener('click',()=>{
    const recognition=new SpeechRecognition();recognition.lang=document.documentElement.lang||'en-US';recognition.interimResults=false;
    recognition.addEventListener('result',event=>{$('ap-talk').value=event.results[0][0].transcript;$('ap-talk').focus();});
    recognition.addEventListener('error',()=>toast('Voice capture unavailable. You can type instead.'));
    recognition.start();
  });
}
window.addEventListener('resize',()=>{if(state.lens==='space'&&!camera.initialized){centerCamera(true);applyCamera();}});
render();
