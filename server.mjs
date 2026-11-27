import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync, unlinkSync} from 'node:fs';
import {buildPage} from './src/export.mjs';
import {loadSpec} from './src/spec.mjs';
import {referenceSamples} from './reference-samples.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const runtime = path.join(root, '.local');
const runs = path.join(root, 'runs');
for (const folder of [runtime, runs, path.join(runtime, 'uploads'), path.join(runtime, 'jobs')]) mkdirSync(folder, {recursive:true});
const jobs = new Map();
let activeJob = null;
const safeId = value => /^[a-zA-Z0-9_-]+$/.test(value);
const mime = {'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.mp4':'video/mp4'};
const staticFiles = new Set(['/dashboard.mjs','/reference-samples.mjs','/reference-tools.mjs','/reference-tools.css','/src/studio/inter.woff2','/dashboard-demo-thumb.png']);
const sampleFiles = new Map(referenceSamples.map(({id}) => [`/samples/${id}.webp`, path.join(root,'examples','samples',`${id}.webp`)]));
const fail = (status, message) => Object.assign(new Error(message), {status});
const saveJob = job => writeFileSync(path.join(runtime,'jobs',job.id+'.json'),JSON.stringify(job,null,2));
for (const file of readdirSync(path.join(runtime,'jobs')).filter(name=>/^[\da-f-]+\.json$/.test(name))) {
  try {
    const job = JSON.parse(readFileSync(path.join(runtime,'jobs',file),'utf8'));
    if (!safeId(job.id)) continue;
    if (['running','queued'].includes(job.status)) {job.status='failed';job.error='This run was interrupted. You can open its saved scene or try again.';saveJob(job);}
    jobs.set(job.id,job);
  } catch {}
}
const inside = (base, candidate) => {
  const relative = path.relative(realpathSync(base), realpathSync(candidate));
  return relative === '' || !relative.startsWith('..'+path.sep) && relative !== '..' && !path.isAbsolute(relative);
};
function sceneInfo(id) {
  if (!safeId(id)) throw fail(400,'Invalid scene name.');
  const folder = path.join(runs,id);
  if (!existsSync(folder) || !inside(runs,folder)) throw fail(404,'Scene not found.');
  const model = path.join(folder,existsSync(path.join(folder,'model-2.json'))?'model-2.json':'model-1.json');
  let title=id.replace(/-[^-]+$/,'').replaceAll('-',' '), valid=false, error=null;
  if (existsSync(model)) {
    try {const spec=loadSpec(model);title=spec.title;valid=true;} catch {error='This draft has invalid geometry. Rebuild it from its reference image.';}
  }
  return {id,title,valid,error,reference:existsSync(path.join(folder,'reference.png'))?`/runs/${id}/reference.png`:null,
    still:existsSync(path.join(folder,'still-02.png'))?`/runs/${id}/still-02.png`:existsSync(path.join(folder,'still-01.png'))?`/runs/${id}/still-01.png`:null,
    interactive:existsSync(path.join(folder,'interactive.html'))?`/runs/${id}/interactive.html`:null,
    review:existsSync(path.join(folder,'review.html'))?`/runs/${id}/review.html`:null,
    videos:['short.mp4','full.mp4'].filter(file=>existsSync(path.join(folder,file))).map(file=>({name:file==='short.mp4'?'10-second film':'Full film',url:`/runs/${id}/${file}`})),
    modified:statSync(folder).mtime.toISOString()};
}
function selection(url) {
  const format=url.searchParams.get('format')??'landscape',length=url.searchParams.get('length')??'short',quality=url.searchParams.get('quality')??'refined';
  if (!['landscape','vertical'].includes(format)||!['short','both'].includes(length)||!['draft','refined'].includes(quality)) throw fail(400,'Choose a supported format, length and model-pass setting.');
  return {format,length,quality};
}
function startJob(kind,args,settings={},upload=null) {
  if (activeJob) throw fail(409,'A run is already in progress. Wait for it to finish.');
  const job={id:randomUUID(),kind,status:'running',phase:kind==='render'?'Rendering':'Building preview',settings,sceneId:null,logs:[],createdAt:new Date().toISOString()};
  jobs.set(job.id,job);activeJob=job.id;saveJob(job);
  const child=spawn(process.execPath,[path.join(root,'pipeline.mjs'),...args,'--dashboard'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
  let pending='',stderr='';
  const line=value=>{
    if (!value.trim()) return;
    job.logs.push(value.slice(0,600));job.logs=job.logs.slice(-30);
    if (value.startsWith('Run folder: ')) {
      const folder=value.slice(12).trim();
      if (path.dirname(folder)===runs && safeId(path.basename(folder))) job.sceneId=path.basename(folder);
    }
    if (value.includes('scene pass 1'))job.phase='Modelling the reference';
    if (value.includes('scene pass 2'))job.phase='Refining the model';
    if (value.startsWith('Review:'))job.phase='Preparing still review';
    if (/\d+\/\d+ frames/.test(value))job.phase='Rendering · '+value.trim();
    saveJob(job);
  };
  child.stdout.on('data',buffer=>{pending+=buffer.toString();const lines=pending.split(/\r?\n/);pending=lines.pop();lines.forEach(line);});
  child.stderr.on('data',buffer=>{stderr=(stderr+buffer.toString()).slice(-3000);});
  let finished=false;
  const finish=(code,error)=>{
    if(finished)return;finished=true;
    if(pending)line(pending);
    job.status=code===0?'complete':'failed';job.phase=code===0?(kind==='render'?'Export complete':'Ready for still review'):'Needs attention';
    if(code!==0)job.error=error?.message||stderr.split(/\r?\n/).filter(Boolean).findLast(value=>value.startsWith('Cutaway:'))||'The run could not finish. Check your Codex sign-in and the saved run logs.';
    job.completedAt=new Date().toISOString();saveJob(job);activeJob=null;
    if(upload){try{if(inside(runtime,upload))unlinkSync(upload);}catch{}}
  };
  child.on('error',error=>finish(-1,error));child.on('close',code=>finish(code));
  return job;
}
async function imageBody(req) {
  const buffers=[];let size=0;
  for await (const chunk of req){size+=chunk.length;if(size>30*1024*1024)throw fail(413,'Choose an image smaller than 30 MB.');buffers.push(chunk);}
  const body=Buffer.concat(buffers);
  let ext;
  if(body.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))ext='.png';
  else if(body.length>3&&body[0]===255&&body[1]===216&&body[2]===255)ext='.jpg';
  else if(body.toString('ascii',0,4)==='RIFF'&&body.toString('ascii',8,12)==='WEBP')ext='.webp';
  else throw fail(400,'Choose a valid JPG, PNG or WebP image.');
  return {body,ext};
}
function sendFile(req,res,file) {
  if (!existsSync(file)||!statSync(file).isFile()||!inside(root,file))throw fail(404,'File not found.');
  const size=statSync(file).size;res.setHeader('Content-Type',mime[path.extname(file)]??'application/octet-stream');
  res.setHeader('Accept-Ranges','bytes');
  const range=req.headers.range;
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);if(!match)throw fail(416,'Unsupported byte range.');
    const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
    const end=match[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
    if(!Number.isSafeInteger(start)||start<0||start>=size||end<start)throw fail(416,'Unsupported byte range.');
    res.writeHead(206,{'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1});createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res);
  }else{res.writeHead(200,{'Content-Length':size});createReadStream(file).on('error',()=>res.destroy()).pipe(res);}
}

export async function startServer({port=8767}={}) {
  await buildPage(loadSpec(path.join(root,'examples/jellyfish.json')),runtime);
  const server=http.createServer(async(req,res)=>{
    const hosts=new Set([`127.0.0.1:${port}`,`localhost:${port}`]);
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
    try{
      if(!hosts.has(req.headers.host))throw fail(403,'Open the dashboard using its local address.');
      const url=new URL(req.url,`http://${req.headers.host}`);
      if(req.method==='POST'){
        if(req.headers.origin!==url.origin||req.headers['x-cutout-action']!=='1')throw fail(403,'Open this action from the 3d cutout dashboard.');
        if(activeJob)throw fail(409,'A run is already in progress. Wait for it to finish.');
        const settings=selection(url),args=[];
        if(settings.format==='vertical')args.push('--vertical');if(settings.length==='short')args.push('--short');
        if(url.pathname==='/api/preview'){
          const {body,ext}=await imageBody(req);
          let name;
          try{name=decodeURIComponent(req.headers['x-scene-name']??'image');}catch{throw fail(400,'Invalid scene name.');}
          name=name.replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,32)||'image';
          const upload=path.join(runtime,'uploads',name+'-'+randomUUID().slice(0,8)+ext);writeFileSync(upload,body,{flag:'wx'});
          if(settings.quality==='draft')args.push('--draft');
          json(202,startJob('preview',[upload,'--preview',...args],settings,upload));return;
        }
        const route=/^\/api\/scenes\/([a-zA-Z0-9_-]+)\/(preview|render)$/.exec(url.pathname);
        if(route){
          const [,id,operation]=route;
          if(id==='demo'&&operation==='preview'){json(202,startJob('preview',['--demo','--preview',...args],settings));return;}
          const scene=sceneInfo(id);if(!scene.valid)throw fail(422,scene.error||'The scene has no saved model.');
          if(operation==='render'&&!scene.still)throw fail(409,'Build and review a still before rendering.');
          json(202,startJob(operation,['--resume',id,operation==='render'?'--approve':'--preview',...args],settings));return;
        }
        throw fail(404,'Action not found.');
      }
      if(req.method!=='GET'){json(405,{error:'Method not allowed.'});return;}
      if(url.pathname==='/api/health'){json(200,{app:'3d-cutout',ready:true,activeJob});return;}
      if(url.pathname==='/api/scenes'){
        const scenes=readdirSync(runs,{withFileTypes:true}).filter(entry=>entry.isDirectory()&&safeId(entry.name)).map(entry=>{try{return sceneInfo(entry.name);}catch{return null;}}).filter(Boolean).sort((a,b)=>b.modified.localeCompare(a.modified));
        json(200,{scenes,activeJob});return;
      }
      const jobRoute=/^\/api\/jobs\/([\da-f-]+)$/.exec(url.pathname);
      if(jobRoute){const job=jobs.get(jobRoute[1]);if(!job)throw fail(404,'Run not found.');json(200,job);return;}
      if(['/','/index.html','/dashboard-preview.html'].includes(url.pathname)){sendFile(req,res,path.join(root,'index.html'));return;}
      if(url.pathname==='/demo'){sendFile(req,res,path.join(runtime,'interactive.html'));return;}
      if(staticFiles.has(url.pathname)){sendFile(req,res,path.join(root,url.pathname.slice(1)));return;}
      const sampleFile = sampleFiles.get(url.pathname);
      if(sampleFile){sendFile(req,res,sampleFile);return;}
      const runFile=/^\/runs\/([a-zA-Z0-9_-]+)\/(reference\.png|still-0[12]\.png|beat-[1-5]\.png|interactive\.html|review\.html|short\.mp4|full\.mp4)$/.exec(url.pathname);
      if(runFile){sendFile(req,res,path.join(runs,runFile[1],runFile[2]));return;}
      throw fail(404,'Page not found.');
    }catch(error){if(!res.headersSent)json(error.status??500,{error:error.status?error.message:'The dashboard encountered an error. Check its local server log.'});else res.destroy();}
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  console.log(`3d cutout is ready at http://127.0.0.1:${port}`);
  return server;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.CUTOUT_PORT||8767);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Choose a port between 1024 and 65535.');
  try{await startServer({port});}
  catch(error){
    if(error.code!=='EADDRINUSE')throw error;
    let sameApp=false;try{sameApp=(await (await fetch(`http://127.0.0.1:${port}/api/health`)).json()).app==='3d-cutout';}catch{}
    if(!sameApp)throw Error(`Port ${port} is in use by another app. Set CUTOUT_PORT to a free port.`);
    console.log('The dashboard is already running.');
  }
  if(process.argv.includes('--open')){const child=spawn('explorer.exe',[`http://127.0.0.1:${port}`],{detached:true,stdio:'ignore',windowsHide:true});child.on('error',()=>{});child.unref();}
}
