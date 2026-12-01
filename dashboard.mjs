import {connectReferenceTools} from './reference-tools.mjs';

const $ = selector => document.querySelector(selector);
const frame = $('#model-frame');
const settings = {format:'landscape',length:'short',quality:'refined'};
let jobScrolledTo=null, showAllScenes=false;
let selectedFile=null, imageUrl=null, selectedScene=null, viewer=null, busy=false, toastTimer, pollTimer, referenceRequest=0;
const params = () => new URLSearchParams(settings).toString();

function notify(message) {
  $('#toast').textContent=message;$('#toast').classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),5500);
}
async function api(url,options={}) {
  const response=await fetch(url,{...options,headers:{...(options.method==='POST'?{'X-Cutout-Action':'1'}:{}),...options.headers}});
  const data=await response.json();if(!response.ok)throw Error(data.error||'The request could not finish.');return data;
}
function setBusy(value) {
  busy=value;
  for(const element of document.querySelectorAll('.controls button,.controls input,#render-scene,.recent-card'))element.disabled=value;
}
function setStep(index) {
  document.querySelectorAll('.flow-step').forEach((step,i)=>step.classList.toggle('current',i===index));
}
function showError(message) {
  $('#job-panel').hidden=false;$('#job-panel').classList.add('error');
  $('#job-title').textContent='Needs attention';$('#job-message').textContent=message;$('#job-progress').hidden=true;
}
async function imageSelection(file, sceneName) {
  const error=$('#file-error');error.textContent='';if(busy)return false;
  const request=++referenceRequest;
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)){error.textContent='Choose a JPG, PNG, or WebP image.';return false;}
  if(file.size>30*1024*1024){error.textContent='Choose an image smaller than 30 MB.';return false;}
  const nextUrl=URL.createObjectURL(file);
  const pendingImage=new Image();
  pendingImage.src=nextUrl;
  try {
    await pendingImage.decode();
  } catch {
    URL.revokeObjectURL(nextUrl);
    if(request===referenceRequest)error.textContent='That file could not be read as an image.';
    return false;
  }
  if(busy||request!==referenceRequest){URL.revokeObjectURL(nextUrl);return false;}
  if(imageUrl)URL.revokeObjectURL(imageUrl);
  imageUrl=nextUrl;
  const image=$('#reference-image');
  image.src=imageUrl;
  selectedFile=file;selectedScene=null;$('#dropzone').classList.add('has-image');$('#file-label').textContent=file.name;
  $('#scene-name').value=sceneName||file.name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ');
  $('#review-panel').hidden=true;$('#job-panel').hidden=true;setStep(0);
  notify('Reference selected. Click Build preview when you’re ready.');
  return true;
}
connectReferenceTools({onSelect:imageSelection});
$('#dropzone').addEventListener('click',()=>$('#image-input').click());
$('#image-input').addEventListener('change',event=>{imageSelection(event.target.files[0]);event.target.value='';});
for(const name of ['dragenter','dragover'])$('#dropzone').addEventListener(name,event=>{event.preventDefault();if(!busy)$('#dropzone').classList.add('dragover');});
for(const name of ['dragleave','drop'])$('#dropzone').addEventListener(name,event=>{event.preventDefault();$('#dropzone').classList.remove('dragover');});
$('#dropzone').addEventListener('drop',event=>{if(event.dataTransfer.files.length!==1){$('#file-error').textContent='Drop one image at a time.';return;}imageSelection(event.dataTransfer.files[0]);});
window.addEventListener('dragover',event=>event.preventDefault());window.addEventListener('drop',event=>event.preventDefault());

document.querySelectorAll('[data-group]').forEach(button=>button.addEventListener('click',()=>{
  settings[button.dataset.group]=button.dataset.value;
  document.querySelectorAll(`[data-group="${button.dataset.group}"]`).forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
  $('#format-badge').textContent=settings.format==='vertical'?'1080 × 1920 / 60 fps':'1920 × 1080 / 60 fps';
}));
function syncPart({part,playing,name}) {
  document.querySelectorAll('[data-part]').forEach(button=>button.setAttribute('aria-pressed',String(playing?button.dataset.part==='play':button.dataset.part===String(part))));
  $('#stage-status').textContent=playing?'Playing the cutaway sequence':part?`${name} · Drag to look around`:'Drag to rotate · Ctrl/⌘ + scroll to zoom · Click a part';
}
function connectViewer() {
  viewer=frame.contentWindow?.cutaway;
  if(!viewer?.getState){$('#stage-status').textContent='The 3D view could not start. Reload the page.';return;}
  $('.model-caption h2').textContent=viewer.title;
  $('.model-caption p').textContent=selectedScene?'Your generated 3D model':'Mechanical jellyfish';
  const parts=$('#part-controls');parts.replaceChildren();
  for(const [key,label] of [['play','Auto play'],...viewer.groups.slice(1).map(group=>[String(group.index),group.name]),['6','Teardown']]){
    const button=document.createElement('button');button.dataset.part=key;button.setAttribute('aria-pressed','false');
    const dot=document.createElement('i');dot.className='pill-dot';dot.setAttribute('aria-hidden','true');button.append(dot,document.createTextNode(label));
    button.addEventListener('click',()=>key==='play'?viewer.play():viewer.inspect(Number(key)));parts.append(button);
  }
  frame.contentWindow.addEventListener('cutaway:selection',event=>syncPart(event.detail));
  const state=viewer.getState();syncPart({...state,name:state.part===6?'Teardown':viewer.groups[state.part]?.name});
}
frame.addEventListener('load',connectViewer);
if(frame.contentWindow?.cutaway)connectViewer();
$('#reset-view').addEventListener('click',()=>viewer?.resetView());
// The title strip sits outside the iframe: forward Ctrl/Cmd+scroll to the model instead of zooming the browser page.
$('.viewport').addEventListener('wheel',event=>{
  if(!(event.ctrlKey||event.metaKey))return;
  const canvas=frame.contentDocument?.querySelector('canvas');if(!canvas)return;
  event.preventDefault();
  canvas.dispatchEvent(new frame.contentWindow.WheelEvent('wheel',{deltaX:event.deltaX,deltaY:event.deltaY,deltaMode:event.deltaMode,ctrlKey:true,bubbles:true,cancelable:true}));
},{passive:false});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('#info-dialog').open)viewer?.resetView();});
$('#fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('#stage').requestFullscreen();}catch{notify('Full screen is unavailable in this browser.');}});
$('#library-nav').addEventListener('click',()=>$('#recent-scenes').scrollIntoView({behavior:'smooth',block:'center'}));
$('#studio-nav').addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'}));
const showInfo=()=>$('#info-dialog').showModal();$('#how-it-works').addEventListener('click',showInfo);$('#preview-info').addEventListener('click',showInfo);$('#close-dialog').addEventListener('click',()=>$('#info-dialog').close());

function showReview(scene) {
  const panel=$('#review-panel');panel.hidden=!scene.still;if(!scene.still)return;
  const images=$('#review-images');images.replaceChildren();
  for(const [label,src] of [['Reference',scene.reference],['Latest still',scene.still]]){
    if(!src)continue;const figure=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption');
    image.src=src+'?t='+encodeURIComponent(scene.modified);image.alt=label;caption.textContent=label;figure.append(image,caption);images.append(figure);
  }
  $('#review-link').hidden=!scene.review;if(scene.review)$('#review-link').href=scene.review;
  const downloads=$('#downloads');downloads.replaceChildren();
  for(const video of scene.videos){const link=document.createElement('a');link.href=video.url;link.download='';link.textContent='Download '+video.name;downloads.append(link);}
}
async function openScene(scene,{buildMissing=true,focus=false}={}) {
  referenceRequest++;
  selectedScene=scene;selectedFile=null;
  if(imageUrl){URL.revokeObjectURL(imageUrl);imageUrl=null;}
  $('#scene-name').value=scene.title;$('#file-error').textContent='';
  if(scene.reference){$('#reference-image').src=scene.reference;$('#reference-image').onload=null;$('#dropzone').classList.add('has-image');$('#file-label').textContent=scene.title+' · Saved reference';}
  else{$('#dropzone').classList.remove('has-image');$('#file-label').textContent='or click to browse · JPG, PNG, WebP';}
  if(!scene.valid){showError(scene.error||'This scene needs a new model.');$('#review-panel').hidden=true;return;}
  if(scene.interactive){frame.src=scene.interactive+'?viewer=1&t='+encodeURIComponent(scene.modified);$('#scene-kind').textContent='Your scene';showReview(scene);setStep(scene.videos.length?3:2);if(focus)$('#stage').scrollIntoView({behavior:'smooth',block:'start'});}
  else if(buildMissing){await launch(`/api/scenes/${scene.id}/preview?${params()}`);}
}
async function refreshScenes() {
  const data=await api('/api/scenes'),list=$('#recent-list');list.replaceChildren();
  const card=(title,subtitle,status,image,click)=>{
    const button=document.createElement('button');button.className='recent-card';button.disabled=busy;
    const thumb=document.createElement('img');thumb.className='recent-image';thumb.src=image||'/dashboard-demo-thumb.png';thumb.alt=title;
    const copy=document.createElement('span');copy.className='recent-copy';const strong=document.createElement('strong'),small=document.createElement('p');strong.textContent=title;small.textContent=subtitle;copy.append(strong,small);
    const badge=document.createElement('span');badge.className='recent-status';badge.textContent=status;button.append(thumb,copy,badge);button.addEventListener('click',()=>Promise.resolve(click()).catch(error=>showError(error.message)));list.append(button);return button;
  };
  card('Pelagia J4','Mechanical jellyfish · Interactive scene','Demo','/dashboard-demo-thumb.png',()=>{
    selectedScene=null;$('#review-panel').hidden=true;$('#job-panel').hidden=true;$('#scene-kind').textContent='Built-in demo';frame.src='/demo?viewer=1';$('#stage').scrollIntoView({behavior:'smooth',block:'center'});
  }).id='jellyfish-demo';
  const stamp=value=>{const date=new Date(value);return Number.isNaN(date.getTime())?'':' · '+date.toLocaleString([],{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});};
  for(const scene of showAllScenes?data.scenes:data.scenes.slice(0,8))card(scene.title,(scene.error?'Draft needs rebuilding':scene.videos.length?'Films ready':scene.still?'Still ready for review':'Saved model')+stamp(scene.modified),scene.error?'Needs attention':scene.videos.length?'Exported':scene.still?'Review':'Draft',scene.still||scene.reference,()=>openScene(scene,{focus:true}));
  if(data.scenes.length>8){const more=document.createElement('button');more.className='recent-more';more.textContent=showAllScenes?'Show fewer scenes':`Show all ${data.scenes.length} scenes`;more.addEventListener('click',()=>{showAllScenes=!showAllScenes;refreshScenes();});list.append(more);}
  return data;
}
async function pollJob(id) {
  clearTimeout(pollTimer);
  try{
    const job=await api('/api/jobs/'+id);
    $('#job-panel').hidden=false;$('#job-panel').classList.toggle('error',job.status==='failed');
    $('#job-title').textContent=job.phase;const working=['running','queued'].includes(job.status);
    $('#job-message').textContent=job.status==='failed'?job.error:working?(job.kind==='render'?'Keep this PC awake while the film renders.':'Your scene is saved locally as it progresses.'):job.kind==='render'?'Your films are ready to download below.':'Review the still below, then approve it to render.';
    const frames=/(\d+)\/(\d+) frames/.exec(job.phase||''),bar=$('#job-progress');bar.classList.toggle('determinate',Boolean(frames));if(frames)bar.style.setProperty('--pct',Math.min(100,Math.round(frames[1]/frames[2]*100))+'%');
    if(working&&jobScrolledTo!==id){jobScrolledTo=id;$('#job-panel').scrollIntoView({behavior:'smooth',block:'center'});}
    $('#job-progress').hidden=!['running','queued'].includes(job.status);
    if(['running','queued'].includes(job.status)){setBusy(true);setStep(job.kind==='render'?3:1);pollTimer=setTimeout(()=>pollJob(id),1500);return;}
    setBusy(false);const {scenes}=await refreshScenes();const scene=scenes.find(item=>item.id===job.sceneId);
    if(job.status==='complete'&&scene){await openScene(scene,{buildMissing:false});notify(job.kind==='render'?'Your films are ready to download.':'Preview ready. Review the still before rendering.');}
  }catch(error){setBusy(false);showError(error.message);}
}
async function launch(url,body,headers) {
  if(busy)return;setBusy(true);
  try{const job=await api(url,{method:'POST',body,headers});await pollJob(job.id);}
  catch(error){setBusy(false);showError(error.message);}
}
$('#build-preview').addEventListener('click',async()=>{
  if(!selectedFile&&selectedScene?.reference){
    try{const response=await fetch(selectedScene.reference);if(!response.ok)throw Error();selectedFile=new File([await response.blob()],selectedScene.title+'.png',{type:'image/png'});}catch{showError('Choose the reference image again to rebuild this scene.');return;}
  }
  if(!selectedFile){$('#file-error').textContent='Choose your reference image first.';$('#dropzone').focus();return;}
  $('#review-panel').hidden=true;
  await launch('/api/preview?'+params(),selectedFile,{'Content-Type':selectedFile.type,'X-Scene-Name':encodeURIComponent($('#scene-name').value||selectedFile.name)});
});
$('#render-scene').addEventListener('click',()=>{if(selectedScene)launch(`/api/scenes/${selectedScene.id}/render?${params()}`);});
window.addEventListener('pagehide',()=>{clearTimeout(pollTimer);if(imageUrl)URL.revokeObjectURL(imageUrl);});
refreshScenes().then(data=>{if(data.activeJob)pollJob(data.activeJob);}).catch(()=>showError('The local server is unavailable. Open Start Studio.bat to restart it.'));
