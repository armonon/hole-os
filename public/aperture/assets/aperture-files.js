// Explicit same-origin file access. Seeds pin immutable versions; file bytes stay in Core.
export const MAX_TEXT_BYTES = 262144;
const textTypes = new Set(['text/plain', 'text/markdown']);
export function resourceReference(value) {
  if (!value || value.schema !== 'hole.aperture-resource/1' || ['assetId','versionId'].some(key => typeof value[key] !== 'string' || !value[key] || value[key].length > 240)) throw new Error('Invalid Hole file reference.');
  return { schema: value.schema, assetId: value.assetId, versionId: value.versionId, ...(typeof value.previousVersionId === 'string' ? { previousVersionId: value.previousVersionId } : {}) };
}
export function createFileAdapter(core) {
  if (!core) throw new Error('Hole file storage is unavailable.');
  const reference = (result, previousVersionId) => ({schema:'hole.aperture-resource/1',assetId:result.asset.id,versionId:result.version.id,...(previousVersionId?{previousVersionId}:{})});
  const check = result => {
    if (result.asset.state !== 'active') throw new Error('Restore this file from Hole Trash before opening it.');
    if (!textTypes.has(result.version.mime) || result.blob.size > MAX_TEXT_BYTES) throw new Error('Choose text or Markdown up to 256 KB.');
    return result;
  };
  async function open(value) {
    const ref=resourceReference(value), result=check(await core.readAsset(ref.assetId,ref.versionId));
    let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await result.blob.arrayBuffer());}catch{throw new Error('This file is not valid UTF-8 text.');}
    return {...result,text,resource:ref};
  }
  async function list() {
    await core.ready;
    const assets=(await core.list('assets')).filter(a=>a.state==='active'&&textTypes.has(a.mime));
    const results=await Promise.all(assets.map(async asset=>{const version=await core.get('versions',asset.headVersionId);return version&&version.size<=MAX_TEXT_BYTES?{asset,version,resource:reference({asset,version})}:null;}));
    return results.filter(Boolean).sort((a,b)=>a.asset.name.localeCompare(b.asset.name));
  }
  async function create(name, text='') {
    if(typeof text!=='string'||new Blob([text]).size>MAX_TEXT_BYTES)throw new Error('Keep text at or below 256 KB.');
    const result=await core.importAsset({name:name||'Aperture note.txt',blob:new Blob([text],{type:/\.md$/i.test(name)?'text/markdown':'text/plain'}),operation:'aperture-create',provenance:{app:'Aperture'}});
    return {...result,resource:reference(result)};
  }
  async function save(value,text,seedId) {
    if(typeof text!=='string'||new Blob([text]).size>MAX_TEXT_BYTES)throw new Error('Keep text at or below 256 KB.');
    const source=await open(value);
    const result=await core.commitAsset({assetId:source.asset.id,baseVersionId:source.version.id,blob:new Blob([text],{type:source.version.mime}),operation:'aperture-text-edit',provenance:{app:'Aperture',seedId},parameters:{sourceVersionId:source.version.id}});
    return {...result,resource:reference(result,source.version.id)};
  }
  async function restore(value,versionId,seedId) {
    const current=await open(value), source=await open({...value,versionId});
    const result=await core.commitAsset({assetId:current.asset.id,baseVersionId:current.version.id,blob:source.blob,operation:'aperture-restore',provenance:{app:'Aperture',seedId},parameters:{restoredVersionId:source.version.id}});
    return {...result,resource:reference(result,current.version.id)};
  }
  return Object.freeze({list,open,create,save,restore});
}

export function createFileDialogs({core,dispatch,getState,toast}) {
  const adapter=createFileAdapter(core);
  const dialog=document.createElement('dialog');dialog.className='ap-dialog';dialog.setAttribute('aria-labelledby','ap-file-title');
  const form=document.createElement('form'),title=document.createElement('h2'),body=document.createElement('div'),actions=document.createElement('div');
  title.id='ap-file-title';title.style.cssText='margin:24px 26px 12px;font-size:24px';body.className='ap-dialog-body';actions.className='ap-dialog-actions';form.append(title,body,actions);dialog.append(form);document.body.append(dialog);
  let dirty=false,busy=false,onSubmit;
  const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const label=(text,field)=>{const n=node('label',text);n.append(field);body.append(n);return field;};
  function close(){if(busy)return;if(dirty&&!confirm('Discard your unsaved text? The saved Hole file is unchanged.'))return;dirty=false;dialog.close();}
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  window.addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
  form.addEventListener('submit',async event=>{event.preventDefault();if(busy||!onSubmit)return;busy=true;const controls=[...form.querySelectorAll('button,input,textarea,select')],disabled=controls.map(n=>n.disabled);controls.forEach(n=>n.disabled=true);try{await onSubmit();}catch(error){toast(error.message);}finally{busy=false;controls.forEach((n,i)=>n.disabled=disabled[i]);}});
  function show(heading,description,submit,callback){
    dirty=false;title.textContent=heading;body.replaceChildren(node('p',description));actions.replaceChildren();
    const cancel=node('button','Close');cancel.type='button';cancel.onclick=close;actions.append(cancel);
    if(submit){const button=node('button',submit);button.type='submit';actions.append(button);}
    onSubmit=callback;if(!dialog.open)dialog.showModal();
  }
  function bind(seedId,result,detail){
    // File commit is already durable. This trace/reference is separate local workspace state.
    dispatch({type:'resource:bind',id:seedId,resource:result.resource,detail});
  }
  function plant(result){dispatch({type:'seed:add',seed:{title:result.asset.name,kind:'knowledge',description:'Linked Hole text file. Open it to edit its pinned version.',certainty:'observed',resource:result.resource,tags:['hole-file']}});}
  async function picker(){
    const files=await adapter.list();
    show('Hole files','Choose a text or Markdown file from this browser’s Hole library. Seeds keep version references; no file bytes are copied into the world.','Link file',async()=>{
      const item=files.find(item=>item.asset.id===select.value);if(!item)throw new Error('Choose a file or create a new one.');
      await adapter.open(item.resource);plant(item);dialog.close();toast('Hole file linked as a Seed.');
    });
    const select=node('select');select.name='file';select.setAttribute('aria-label','Hole text file');
    for(const item of files){const option=node('option',item.asset.name);option.value=item.asset.id;select.append(option);}label('Hole text file',select);
    if(!files.length)body.append(node('p','No text files yet. Create one here or save a note from the Hole desktop.'));
    const createButton=node('button','Create a Hole text file');createButton.type='button';createButton.onclick=()=>{
      show('New Hole text file','This creates a real file in Hole and links it to a new Seed.','Create and link',async()=>{
        const result=await adapter.create(name.value,text.value);plant(result);dialog.close();toast('Created in Hole Files and linked to a Seed.');
      });
      const name=label('File name',node('input'));name.value='Aperture note.txt';name.required=true;name.maxLength=190;
      const text=label('Text',node('textarea'));text.rows=8;
      text.addEventListener('input',()=>dirty=true);
    };body.append(createButton);
  }
  async function editor(seedId){
    const world=getState(),seed=world.seeds.find(seed=>seed.id===seedId);if(!seed?.resource)throw new Error('This Seed has no linked file.');
    const source=await adapter.open(seed.resource);
    show(source.asset.name,'Editing the pinned Hole file version. Save creates a new immutable version in Hole Files and a Trace here. Aperture Undo changes the world only; use Restore previous file version to reverse a file edit.','Save new version',async()=>{
      const result=await adapter.save(source.resource,text.value,seedId);bind(seedId,result,'Saved a new Hole text version');dirty=false;dialog.close();toast('Saved a new version in Hole Files. Original retained.');
    });
    const text=label('File text',node('textarea'));text.rows=12;text.value=source.text;text.addEventListener('input',()=>dirty=text.value!==source.text);
    if(source.asset.headVersionId!==source.version.id){
      body.append(node('p','A newer file version exists. Your pinned version is readable; saving will be refused until you open the latest version.'));
      const latest=node('button','Open latest version');latest.type='button';latest.onclick=async()=>{
        if(dirty&&!confirm('Discard unsaved text and open the latest saved version?'))return;
        const updated={...source,resource:{schema:'hole.aperture-resource/1',assetId:source.asset.id,versionId:source.asset.headVersionId}};
        bind(seedId,updated,'Selected the latest Hole file version');dirty=false;dialog.close();editor(seedId).catch(error=>toast(error.message));
      };body.append(latest);
    }
    if(source.resource.previousVersionId){
      const restore=node('button','Restore previous file version');restore.type='button';restore.onclick=async()=>{
        if(busy)return;
        if(!confirm('Restore the previous file content as a new Hole version? Current saved versions remain in History. Unsaved text in this editor will be discarded.'))return;
        busy=true;restore.disabled=true;
        try{const result=await adapter.restore(source.resource,source.resource.previousVersionId,seedId);bind(seedId,result,'Restored previous Hole text as a new version');dirty=false;dialog.close();toast('Previous content restored as a new Hole version.');}catch(error){toast(error.message);}finally{busy=false;restore.disabled=false;}
      };body.append(restore);
    }
  }
  return {picker,editor};
}
