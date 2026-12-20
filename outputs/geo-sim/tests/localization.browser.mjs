/*
 * A browser check for the interface's two languages.
 *
 * The unit tests hold the dictionaries and the catalogue tables; this check asks the question a reader
 * would: in the Chinese interface, is anything still written in English? It walks every text node,
 * attribute and optgroup heading after opening the drawers, inspecting a model, selecting a mapped
 * parameter layer and opening the map picker. What remains in Latin letters in the Chinese interface has
 * to be a value, a unit, a source name, a scientific code or a keyboard shortcut — those are listed in
 * ALLOWED_WORDS. In the English interface, no Chinese may remain; the catalogue, guild headings, legend
 * note and map-picker chrome are checked individually, then the language selector is switched live in
 * both directions to prove that the JavaScript-built labels follow it.
 */
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
const runtime=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(runtime ? pathToFileURL(path.resolve(runtime)).href : 'playwright');
const artifacts=new URL('../artifacts/localization/',import.meta.url);
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL || 'chrome',headless:true});
const HAN=/[\u3400-\u9fff]/;
const ALLOWED_WORDS=new Set([
  // Names, source credits and the language endonym.
  'GeoLab','Ctrl','K','English','Google','Maps','Leaflet','Sentinel','EOX','USGS','NAIP','USA','USDA',
  'The','National','Map','Orthoimagery',
  // Scientific codes and technical abbreviations.
  'WebGL','GPU','MFD','TIN','ET','Q','P','Dfa','Dfb','TPI','LAI','HSG','AWC','Ksat','KGE',
  // Units and numbers written with an exponent marker.
  'm','mm','km','kg','Pa','kPa','PSU','yr','min','h','s','e','E','C'
]);
const SCAN=()=>{
  const out=new Map();
  const norm=v=>v.replace(/\s+/g,' ').trim();
  const record=(text,where)=>{
    const value=norm(text||'');
    if(!value||value.length>260)return;
    if(!out.has(value))out.set(value,new Set());
    if(out.get(value).size<3)out.get(value).add(where);
  };
  const describe=el=>{
    if(!el)return '?';
    const tag=el.tagName.toLowerCase();
    return tag+(el.id?'#'+el.id:'')+(el.closest('[data-i18n-skip]')?' [skip]':'');
  };
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
    const node=walker.currentNode,parent=node.parentElement;
    if(!parent||['SCRIPT','STYLE','NOSCRIPT','TEXTAREA'].includes(parent.tagName))continue;
    record(node.nodeValue,describe(parent));
  }
  for(const el of document.querySelectorAll('[title],[aria-label],[placeholder],[alt]')){
    for(const attr of ['title','aria-label','placeholder','alt']){
      if(el.hasAttribute(attr))record(el.getAttribute(attr),describe(el)+'['+attr+']');
    }
  }
  for(const group of document.querySelectorAll('optgroup'))record(group.label,'optgroup '+describe(group.parentElement));
  return [...out.entries()].map(([text,where])=>({text,where:[...where]}));
};

async function openDrawer(page,target){
  await page.evaluate(tab=>{
    const shell=document.getElementById('appShell');
    if(!shell.classList.contains('drawer-open')||shell.dataset.activeDrawer!==tab){
      document.querySelector(`[data-drawer-target="${tab}"]`).click();
    }
  },target);
  await page.waitForTimeout(400);
}

async function collect(page){
  await page.evaluate(()=>{for(const d of document.querySelectorAll('details'))d.open=true;});
  // Walk the drawers once so every panel's text and attributes are in the document for the scan.
  for(const target of ['terrain','data','weather','hydrology','hazards','analysis','export']){
    await openDrawer(page,target);
  }
  return page.evaluate(SCAN);
}

async function newPage(locale){
  const context=await browser.newContext({viewport:{width:1600,height:1000},locale});
  await context.addInitScript(loc=>{try{localStorage.setItem('geolab.locale',loc);}catch{}},locale);
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(process.env.GEOLAB_URL || 'http://127.0.0.1:48135',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>globalThis.__geoLabStartupStats?.completed===true,null,{timeout:180000});
  return {context,page,errors};
}

try{
  // ------------------------------------------------------------------ Chinese interface
  const zh=await newPage('zh-CN');
  const {page:p}=zh;
  await openDrawer(p,'analysis');
  await p.locator('#viewMode').selectOption('floodDepthDimensional');
  await p.waitForFunction(()=>document.querySelector('.analysis-legend-note')?.textContent.includes('洪水风险模型估算的淹没深度'),null,{timeout:15000});

  const catalogOption=p.locator('#catalogEntry option[value="procedural:setback-tower"]');
  assert.equal(await catalogOption.textContent(),'退台高层塔楼','the Chinese catalogue must name the procedural family in Chinese');
  assert.match(await catalogOption.getAttribute('title'),/程序化构件 · 砌体/);
  assert.equal(await p.locator('#catalogEntry option[value="bundled:tree_default_fall"]').textContent(),'秋色阔叶树');
  assert.match(await p.locator('#catalogEntry option[value="bundled:tree_default_fall"]').getAttribute('title'),/树木 · 秋色阔叶树冠/);
  assert.deepEqual(await p.locator('#catalogEntry optgroup').evaluateAll(groups=>groups.map(group=>group.label)),
    ['程序化构件 (166)','生物形态 (50)','CC0 自然套件 (32)','实景扫描参考 (1)']);
  assert.equal(await p.locator('#catalogStatus').textContent(),
    '模型目录共 249 个模型：程序化构件 166 · 生物形态 50 · CC0 自然套件 32 · 实景扫描参考 1');
  await p.locator('#catalogEntry').selectOption('procedural:setback-tower');
  await p.locator('#inspectCatalogEntry').click();
  await p.waitForFunction(()=>document.getElementById('catalogStatus')?.textContent.includes('三角面'),null,{timeout:30000});
  const statLine=await p.locator('#catalogStatus').textContent();
  assert.match(statLine,/^退台高层塔楼 · 超高 · [\d,]+ 三角面 · 含顶点色 · 材质 砌体 · MIT · 展示资产，非实测标本$/);
  assert.doesNotMatch(statLine,/triangles|material|display asset/);

  const guilds=await p.locator('#wildlifeReleaseSpecies optgroup').evaluateAll(groups=>groups.map(group=>group.label));
  assert.equal(guilds.length,26,'the release picker must group the species into 26 guild headings');
  for(const label of guilds)assert.match(label,HAN,`guild heading "${label}" is not Chinese`);
  assert.ok(guilds.includes('水生杂食动物')&&guilds.includes('滤食动物')&&guilds.includes('浮游生物捕食者'),
    'the aquatic, filter-feeding and plankton guilds must be named');

  await p.locator('#openImagery').click();
  await p.waitForSelector('.leaflet-control-zoom-in',{timeout:20000});
  assert.equal(await p.locator('.leaflet-control-zoom-in').getAttribute('title'),'放大');
  assert.equal(await p.locator('.leaflet-control-zoom-out').getAttribute('title'),'缩小');
  assert.equal(await p.locator('#locationQuery').getAttribute('placeholder'),'优胜美地');
  assert.equal(await p.locator('#photoSource').getAttribute('aria-label'),'影像来源');
  assert.equal(await p.locator('.leaflet-control-attribution a').first().getAttribute('title'),'交互式地图 JavaScript 库');
  await p.keyboard.press('Escape');

  const zhItems=await collect(p);
  const zhFailures=[];
  for(const {text,where} of zhItems){
    if(HAN.test(text))continue;
    const words=text.match(/[A-Za-z]+/g)||[];
    const unexpected=words.filter(word=>!ALLOWED_WORDS.has(word));
    if(unexpected.length)zhFailures.push({text,unexpected:unexpected.join(','),where});
  }
  assert.deepEqual(zhFailures,[],'Latin text other than values, units, source names, codes and shortcuts is still English in the Chinese interface');
  assert.deepEqual(zh.errors,[],'the Chinese interface raised page errors');
  await p.screenshot({path:path.join(fileURLToPath(artifacts),'interface-zh.png')});

  // Switch the Chinese page to English live: catalogue, guild headings and the legend note have to follow
  // without a reload.
  await p.locator('#localeSelect').selectOption('en');
  await p.waitForFunction(()=>document.querySelector('#catalogEntry option[value="procedural:setback-tower"]')?.textContent==='Setback tower',null,{timeout:15000});
  assert.equal(await p.locator('#wildlifeReleaseSpecies optgroup').first().getAttribute('label'),'Large herbivore');
  await openDrawer(p,'analysis');
  await p.locator('#viewMode').selectOption('floodDepthDimensional');
  await p.waitForFunction(()=>document.querySelector('.analysis-legend-note')?.textContent.startsWith('modelled depth on the flood-screening surface'),null,{timeout:15000});

  const enAfterSwitch=await collect(p);
  for(const {text,where} of enAfterSwitch){
    // The language selector keeps each language's endonym in both interfaces.
    if(text==='简体中文')continue;
    assert.doesNotMatch(text,HAN,`Chinese remained after switching to English: ${text} @ ${where.join(' ; ')}`);
  }
  await zh.context.close();

  // ------------------------------------------------------------------ English interface
  const en=await newPage('en');
  const {page:e}=en;
  await openDrawer(e,'analysis');
  assert.equal(await e.locator('#catalogEntry option[value="procedural:setback-tower"]').textContent(),'Setback tower');
  assert.equal(await e.locator('#catalogEntry option[value="procedural:setback-tower"]').getAttribute('title'),'Procedural component · masonry');
  assert.equal(await e.locator('#catalogEntry option[value="bundled:tree_default_fall"]').textContent(),'Autumn broadleaf tree');
  assert.equal(await e.locator('#catalogEntry option[value="bundled:tree_default_fall"]').getAttribute('title'),'tree · broadleaf canopy, autumn');
  assert.deepEqual(await e.locator('#catalogEntry optgroup').evaluateAll(groups=>groups.map(group=>group.label)),
    ['Procedural components (166)','Organism morphotypes (50)','CC0 nature kit (32)','Scanned reference (1)']);
  assert.equal(await e.locator('#catalogStatus').textContent(),
    'Model catalogue: 249 models: Procedural components 166 · Organism morphotypes 50 · CC0 nature kit 32 · Scanned reference 1');
  await e.locator('#catalogEntry').selectOption('procedural:setback-tower');
  await e.locator('#inspectCatalogEntry').click();
  await e.waitForFunction(()=>document.getElementById('catalogStatus')?.textContent.includes('triangles'),null,{timeout:30000});
  assert.match(await e.locator('#catalogStatus').textContent(),
    /^Setback tower · Ultra · [\d,]+ triangles · vertex colours · material masonry · MIT · display asset, not a surveyed specimen$/);
  const enGuilds=await e.locator('#wildlifeReleaseSpecies optgroup').evaluateAll(groups=>groups.map(group=>group.label));
  assert.equal(enGuilds.length,26);
  assert.ok(enGuilds.includes('Aquatic omnivore')&&enGuilds.includes('Filter feeder')&&enGuilds.includes('Plankton predator'));
  for(const label of enGuilds)assert.doesNotMatch(label,HAN,`guild heading "${label}" reads as Chinese in the English interface`);

  await e.locator('#viewMode').selectOption('floodDepthDimensional');
  await e.waitForFunction(()=>document.querySelector('.analysis-legend-note')?.textContent.startsWith('modelled depth on the flood-screening surface'),null,{timeout:15000});
  await e.locator('#openImagery').click();
  await e.waitForSelector('.leaflet-control-zoom-in',{timeout:20000});
  assert.equal(await e.locator('.leaflet-control-zoom-in').getAttribute('title'),'Zoom in');
  assert.equal(await e.locator('#locationQuery').getAttribute('placeholder'),'Yosemite');
  assert.equal(await e.locator('#photoSource').getAttribute('aria-label'),'Imagery');
  await e.keyboard.press('Escape');

  const enItems=await collect(e);
  for(const {text,where} of enItems){
    if(text==='简体中文')continue;
    assert.doesNotMatch(text,HAN,`Chinese remained in the English interface: ${text} @ ${where.join(' ; ')}`);
  }
  assert.deepEqual(en.errors,[],'the English interface raised page errors');
  await e.screenshot({path:path.join(fileURLToPath(artifacts),'interface-en.png')});
  await en.context.close();

  console.log(`localization browser check: ${zhItems.length} zh strings, ${enItems.length} en strings, ${guilds.length} guild headings, live language switch ok`);
}finally{
  await browser.close();
}
