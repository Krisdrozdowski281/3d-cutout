import {test} from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {startServer} from '../server.mjs';
import {withBrowser,openPage,filmFrame} from '../src/export.mjs';
import {referenceSamples,referencePrompt} from '../reference-samples.mjs';

test('local 3D workspace', {timeout:180000}, async t=>{
  const server=await startServer({port:8768});
  const base='http://127.0.0.1:8768';
  const post={'Origin':base,'X-Cutout-Action':'1'};
  try{
    await t.test('serves only approved files and rejects cross-site writes',async()=>{
      assert.equal((await fetch(base+'/api/health')).status,200);
      for(const url of ['/.git/config','/AGENTS.md','/server.mjs','/runs/Immortal-Car-PUsmiv/codex-1.log','/runs/Immortal-Car-PUsmiv/model-1.json'])assert.equal((await fetch(base+url)).status,404);
      assert.equal((await fetch(base+'/api/preview',{method:'POST',body:'invalid'})).status,403);
      assert.equal((await fetch(base+'/api/preview',{method:'POST',headers:post,body:'invalid'})).status,400);
    });
    await t.test('all bundled references are served as local WebP images',async()=>{
      assert.equal(referenceSamples.length,21);
      assert.equal(new Set(referenceSamples.map(({id})=>id)).size,referenceSamples.length);
      for (const {id} of referenceSamples) {
        const response=await fetch(`${base}/samples/${id}.webp`);
        assert.equal(response.status,200,id);
        assert.equal(response.headers.get('content-type'),'image/webp');
        const image=Buffer.from(await response.arrayBuffer());
        assert.equal(image.toString('ascii',0,4),'RIFF');
        assert.equal(image.toString('ascii',8,12),'WEBP');
      }
      assert.equal((await fetch(base+'/samples/unlisted.webp')).status,404);
    });
    await withBrowser(async browser=>{
      const page=await browser.newPage({viewport:{width:1440,height:1000}});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      await page.goto(base);
      await page.waitForFunction(()=>Boolean(document.querySelector('#model-frame').contentWindow.cutaway?.getState));
      await t.test('picking a sample fills the reference slot without starting a job',async()=>{
        const writes=[];
        const track=request=>{if(request.method()==='POST')writes.push(request.url());};
        page.on('request',track);
        try {
          await page.getByRole('button',{name:'Try a sample'}).click();
          assert.equal(await page.locator('.sample-card').count(),referenceSamples.length);
          await page.getByLabel('Category').selectOption('How it works');
          assert.equal(await page.locator('.sample-card').count(),8);
          await page.getByRole('button',{name:'Use Inside a torch'}).click();
          await page.locator('#sample-dialog').waitFor({state:'hidden'});
          assert.equal(await page.locator('#scene-name').inputValue(),'Inside a torch');
          await page.waitForFunction(()=>document.querySelector('#reference-image').naturalWidth>0);
          await page.getByRole('button',{name:'Image prompt'}).click();
          assert.equal(await page.getByLabel('Image generation prompt template').inputValue(),referencePrompt);
          await page.getByRole('button',{name:'Copy prompt'}).click();
          await page.waitForFunction(()=>document.querySelector('#copy-status').textContent.length>0);
          await page.getByRole('dialog',{name:'Make a reference image'}).getByRole('button',{name:'Close'}).click();
          assert.deepEqual(writes,[]);
        } finally {
          page.off('request',track);
        }
      });
      const state=()=>page.evaluate(()=>document.querySelector('#model-frame').contentWindow.cutaway.getState());
      const rect=await page.locator('#model-frame').boundingBox();
      const centre={x:rect.x+rect.width*.5,y:rect.y+rect.height*.5};
      await t.test('hover moves the camera and dragging rotates real geometry',async()=>{
        await page.mouse.move(rect.x+rect.width*.8,rect.y+rect.height*.7);
        await page.waitForFunction(()=>document.querySelector('#model-frame').contentWindow.cutaway.getState().parallaxX>.01);
        const before=await state();
        await page.mouse.move(centre.x,centre.y);await page.mouse.down();await page.mouse.move(centre.x+100,centre.y+35,{steps:10});await page.mouse.up();
        const after=await state();
        assert.ok(Math.abs(after.yaw-before.yaw)>.3);assert.ok(after.pitch-before.pitch>.08);
        await page.waitForFunction(old=>document.querySelector('#model-frame').contentWindow.cutaway.getState().cameraPosition.some((v,i)=>Math.abs(v-old[i])>.1),before.cameraPosition);
      });
      await t.test('wheel zoom is bounded; reset restores the camera',async()=>{
        await page.mouse.move(centre.x,centre.y);await page.mouse.wheel(0,400);
        await page.waitForFunction(()=>document.querySelector('#model-frame').contentWindow.cutaway.getState().zoom>1.2);
        for(let i=0;i<4;i++)await page.mouse.wheel(0,2000);
        await page.waitForFunction(()=>document.querySelector('#model-frame').contentWindow.cutaway.getState().zoom===2.4);
        await page.locator('#reset-view').click();const reset=await state();
        assert.equal(reset.yaw,0);assert.equal(reset.pitch,0);assert.equal(reset.zoom,1);assert.equal(reset.part,0);
      });
      await t.test('clicking a mesh selects its assembly; buttons inspect and separate parts',async()=>{
        const targets=await page.evaluate(()=>document.querySelector('#model-frame').contentWindow.cutaway.getPickTargets());
        let selected=false;
        for(const target of targets.slice(1)){
          if(!target.point||target.point.some(v=>v<=0||v>=1))continue;
          await page.mouse.click(rect.x+rect.width*target.point[0],rect.y+rect.height*target.point[1]);
          if((await state()).part>0){selected=true;break;}
        }
        assert.equal(selected,true,'a visible assembly must be selectable by raycasting');
        await page.locator('[data-part="6"]').click();assert.equal((await state()).part,6);
        await page.locator('[data-part="1"]').click();assert.equal((await state()).part,1);
        assert.equal(await page.locator('[data-part="1"]').getAttribute('aria-pressed'),'true');
      });
      await t.test('keyboard controls and responsive layout work',async()=>{
        await page.locator('#reset-view').click();
        const canvas=page.frameLocator('#model-frame').locator('canvas');await canvas.focus();await canvas.press('ArrowRight');await canvas.press('+');
        const keyboard=await state();assert.ok(keyboard.yaw>0);assert.ok(keyboard.zoom<1);
        await page.locator('#reset-view').click();
        await page.screenshot({path:'.local/3d-cutout-desktop.png',fullPage:true});
        await page.setViewportSize({width:390,height:844});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        await page.screenshot({path:'.local/3d-cutout-mobile.png',fullPage:true});
      });
      await t.test('capture pages ignore all interactive camera controls',async()=>{
        const capture=await openPage(browser,path.resolve('.local/interactive.html'),960,540);
        assert.equal(await capture.evaluate(()=>window.cutaway.capture),true);
        assert.equal(await capture.evaluate(()=>typeof window.cutaway.getState),'undefined');
        await filmFrame(capture,3.45,'full');await filmFrame(capture,3.45,'full');
        const first=await capture.evaluate(()=>window.cutaway.getCameraState());
        await capture.mouse.move(500,200);await capture.mouse.wheel(0,500);await filmFrame(capture,3.45,'full');
        const second=await capture.evaluate(()=>window.cutaway.getCameraState());
        assert.deepEqual(first,second);
        await capture.close();
      });
      await t.test('reduced motion suppresses hover parallax',async()=>{
        const context=await browser.newContext({viewport:{width:1000,height:800},reducedMotion:'reduce'});
        const reduced=await context.newPage();await reduced.goto(base+'/demo?viewer=1');
        await reduced.waitForFunction(()=>Boolean(window.cutaway?.getState));await reduced.mouse.move(800,600);
        const reducedState=await reduced.evaluate(()=>window.cutaway.getState());assert.equal(reducedState.parallaxX,0);assert.equal(reducedState.parallaxY,0);assert.equal(reducedState.playing,false);
        await context.close();
      });
      await t.test('a local demo builds through the job queue without a Codex call',async()=>{
        const response=await fetch(base+'/api/scenes/demo/preview',{method:'POST',headers:post});assert.equal(response.status,202);
        const started=await response.json();let job=started;
        const deadline=Date.now()+60000;
        while(job.status==='running'&&Date.now()<deadline){await new Promise(resolve=>setTimeout(resolve,500));job=await(await fetch(base+'/api/jobs/'+job.id)).json();}
        assert.equal(job.status,'complete',job.error);assert.ok(job.sceneId);
        const data=await(await fetch(base+'/api/scenes')).json();const scene=data.scenes.find(item=>item.id===job.sceneId);assert.ok(scene.still);assert.ok(scene.interactive);assert.equal(scene.valid,true);
        assert.equal(job.logs.some(line=>line.includes('Codex scene pass')),false);
        await page.setViewportSize({width:1440,height:1000});await page.goto(base);
        await page.locator('.recent-card').filter({hasText:'Still ready for review'}).first().click();
        await page.waitForFunction(()=>!document.querySelector('#review-panel').hidden);
        assert.equal(await page.locator('#render-scene').isVisible(),true);
      });
      assert.deepEqual(errors,[]);
    });
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
