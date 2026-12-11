import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const runtime=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(runtime ? pathToFileURL(path.resolve(runtime)).href : 'playwright');
const base=process.env.GEOLAB_URL || 'http://127.0.0.1:48135';
const artifacts=new URL('../artifacts/material-upgrade/',import.meta.url);
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const reports=[];
try {
  const page=await browser.newPage({viewport:{width:1600,height:1000}});
  await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
  let errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
  const cases=[
    ['facilities','material-finish.html?shot=close'],
    ['specimens','material-finish.html'],
    ['terrain','terrain-material.html?shot=close'],
    ['river','river-reconstruction.html'],
    ['underground','volume-regression.html'],
    ['coast','volume-regression.html?water']
  ];
  for(const [name,url] of cases){
    errors=[];
    await page.goto(`${base}/tests/fixtures/${url}`);
    await page.waitForFunction(()=>globalThis.reviewReady || globalThis.riverReview,{},{timeout:60000});
    if(name==='coast')await page.evaluate(()=>{
      const {model,terrain,volume,params}=review;
      model.sizeKm=0.16;model.cellSizeKm=0.01;
      model.height=model.height.map(h=>(h-1200)*0.02);
      params.subsurfaceDisplayScale=1;
      terrain.buildTerrainMesh();volume.rebuild(model,params,terrain.terrainTiles,'landscape');
    });
    const audit=await page.evaluate(()=>{
      if(globalThis.riverReview)return riverReview.audit();
      if(review.audit)return review.audit();
      if(review.frame)return location.search.includes('water')
        ?review.frame([0.12,0.022,0.12],[0,0,0]):review.frame([18,2,18],[0,-0.5,0]);
      const {renderer,scene,camera}=review;
      renderer.render(scene,camera);
      const gl=renderer.getContext(),pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      const tones=new Set();for(let i=0;i<pixels.length;i+=32)tones.add(`${pixels[i]>>3},${pixels[i+1]>>3},${pixels[i+2]>>3}`);
      return {colors:tones.size,calls:renderer.info.render.calls};
    });
    assert.ok((audit.tones??audit.colors)>20,`${name} must contain rendered detail`);
    assert.deepEqual(errors,[],`${name} shader/runtime errors`);
    await page.screenshot({path:path.join(fileURLToPath(artifacts),`${name}.png`)});
    // Rotating the inspection view exercises projection axes and derivative filtering.
    await page.evaluate(()=>{
      const r=globalThis.review??globalThis.riverReview;
      if(r.controls){r.camera.position.x+=r.camera.position.z*0.2;r.controls.update();}
      if(r.setTime)r.setTime(2);
    });
    await page.waitForTimeout(150);
    assert.deepEqual(errors,[],`${name} after orbit`);
    reports.push({name,colors:audit.tones??audit.colors,errors:errors.length});
  }
  errors=[];
  await page.goto(base);
  await page.waitForFunction(()=>globalThis.__geoLabStartupStats?.completed,{},{timeout:120000});
  await page.screenshot({path:path.join(fileURLToPath(artifacts),'application.png')});
  const application=await page.evaluate(()=>({status:document.querySelector('#status')?.textContent,
    startup:globalThis.__geoLabStartupStats,canvases:document.querySelectorAll('canvas').length}));
  assert.ok(application.canvases>0);
  assert.deepEqual(errors,[],'original application runtime errors');
  reports.push({name:'application',status:application.status,readyMs:application.startup.totalReadyMs,errors:0});
  console.log(JSON.stringify(reports,null,2));
} finally {await browser.close();}
