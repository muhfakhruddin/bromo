import assert from 'node:assert/strict';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright-core';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const axe=readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
const preview=fileURLToPath(new URL('../../services/vector/qa/preview.mjs', import.meta.url));
const sharp=createRequire(preview)('sharp');
const server=spawn(process.execPath,[preview],{env:{...process.env,PREVIEW_PORT:'18667'},stdio:['ignore','pipe','inherit']});
const origin='http://127.0.0.1:18667';
const folder=process.env.VECTOR_SHOTS;
let browser;
try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Preview not available');})]);
  browser=await chromium.launch({channel:'chrome',headless:true});
  const p=await browser.newPage({bypassCSP:false,viewport:{width:1440,height:1000},reducedMotion:'no-preference',serviceWorkers:'block'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  p.setDefaultTimeout(9000);
  const loc=q=>p.locator(q), tap=q=>loc(q).first().click();
  async function shot(file,q='.vw-workspace'){
    if(!folder)return;
    const target=loc(q).first();
    await target.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await p.waitForTimeout(620);
    await target.screenshot({path:join(folder,file+'.png'),animations:'disabled'});
  }
  async function audit(){
    await loc('.vw-workspace').evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await p.waitForTimeout(1100);
    await p.waitForFunction(()=> {
      const el=document.querySelector('.vw-panel');
      for(let node=el;node;node=node.parentElement)if(Number(getComputedStyle(node).opacity)<.999)return false;
      return el.getAnimations({subtree:true}).every(a=>a.playState!=='running');
    });
    await p.evaluate(axe);
    const findings=await p.evaluate(async()=>{
      const result=await window.axe.run(document.querySelector('.vw-workspace'));
      return result.violations.filter(v=>['serious','critical'].includes(v.impact))
        .map(v=>[v.id,v.nodes.map(n=>n.target)]);
    });
    assert.deepEqual(findings,[]);
  }
  async function fits(){
    const overflow=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
      ...Array.from(document.querySelectorAll('.vw-workspace,.vw-panel,.vw-kinds,.vw-bar,.vw-list')).map(e=>e.scrollWidth-e.clientWidth)]);
    assert.ok(overflow.every(n=>n<=1),JSON.stringify(overflow));
  }
  await p.goto(origin+'/bromo/vector-web.html',{waitUntil:'load'});
  await loc('#period-note').filter({hasText:'Updated'}).waitFor();
  await loc('.vw-kinds').waitFor();
  await p.waitForTimeout(500);
  await p.evaluate(()=>document.fonts.ready);
  await shot('desktop');
  await audit();
  for(const width of [320,375,390,768,1024,1280,1440]){
    await p.setViewportSize({width,height:1000});
    await fits();
    if(width===390)await shot('mobile');
  }
  console.log('PASS workspace widths 320 to 1440');
  await loc('#periodFilter').selectOption('30');
  await loc('#period-note').filter({hasText:'Updated'}).waitFor();
  assert.equal(await loc('.vector-stat-value').first().innerText(),'45');
  await loc('#vectorMap').scrollIntoViewIfNeeded();
  await loc('.leaflet-control-zoom-in').waitFor();
  await tap('.leaflet-control-zoom-in');
  await p.waitForTimeout(500);
  const zoom=()=>p.evaluate(()=>map.getZoom());
  const level=await zoom();
  await loc('#periodFilter').selectOption('all');
  await loc('#period-note').filter({hasText:'Updated'}).waitFor();
  assert.equal(await zoom(),level);
  await tap('.reset-view');
  await loc('#period-note').filter({hasText:'Updated'}).waitFor();
  await p.mouse.move(0,0);
  await shot('dashboard','.atlas-workspace');
  await loc('#provinceFilter').selectOption('31');
  await loc('#cityFilter').selectOption('31.75');
  assert.equal(await loc('.vector-stat-value').first().innerText(),'72');
  await p.route('**/vector-api/atlas*',r=>r.abort());
  await tap('.atlas-refresh');
  await loc('#period-note').filter({hasText:'last successful'}).waitFor();
  assert.equal(await loc('.vector-stat-value').first().innerText(),'72');
  await loc('#periodFilter').selectOption('30');
  await loc('#period-note').filter({hasText:'unavailable'}).waitFor();
  assert.equal(await loc('.vector-stat-value').first().innerText(),'—');
  await p.unroute('**/vector-api/atlas*');
  await tap('.atlas-refresh');
  await loc('#period-note').filter({hasText:'Updated'}).waitFor();
  assert.equal(await loc('.vector-stat-value').first().innerText(),'8');
  console.log('PASS map zoom, date filters, scoped fallback and recovery');
  await tap('.vw-kinds label');
  const image=await sharp({create:{width:260,height:200,channels:3,background:'#13605e'}}).png().toBuffer();
  await loc('.vw-photo input').setInputFiles({name:'demo.png',mimeType:'image/png',buffer:image});
  await loc('.vw-photo button').waitFor({state:'visible'});
  await tap('.vw-panel .vw-primary');
  await loc('[name=province]').selectOption('31');
  await loc('[name=city]').selectOption('31.75');
  await loc('[name=notes]').fill('Sample observation in a shaded container.');
  await shot('area');
  await tap('.vw-panel .vw-primary');
  await loc('[name=consent]').check();
  await shot('confirm');
  await tap('.vw-panel .vw-primary');
  await tap('dialog [data-as=reporter]');
  await loc('dialog').waitFor({state:'detached'});
  await tap('.vw-panel .vw-primary');
  await loc('.vw-complete').waitFor();
  const ref=(await loc('.vw-complete p').innerText()).split(' ')[1];
  await tap('.vw-complete button');
  await tap('.vw-list article button');
  await loc('dialog img').waitFor();
  await loc('dialog img').evaluate(e=>e.decode());
  await tap('dialog button');
  await tap('[data-tab=out]');
  await tap('[data-as=reviewer]');
  const card=loc('.vw-list article').filter({hasText:ref});
  await card.locator('summary').click();
  await card.locator('.vw-primary').click();
  await card.getByText('Verify',{exact:true}).waitFor();
  assert.ok((await loc('.vw-list article').first().innerText()).includes(ref));
  await card.locator('summary').click();
  await shot('review');
  await audit();
  await p.setViewportSize({width:375,height:820});
  await p.emulateMedia({reducedMotion:'reduce'});
  await fits();
  await card.getByText('Verify',{exact:true}).click();
  await card.getByText('Confirm verification').click();
  await loc('.vw-alert').filter({hasText:ref+' · verified'}).waitFor();
  await tap('[data-tab=out]');
  await tap('[data-as=reporter]');
  await tap('[data-tab=mine]');
  await loc('.vw-state.verified').waitFor();
  await fits();
  await shot('history');
  assert.deepEqual(errors,[]);
  console.log('PASS photo upload, reporter access, review, verification, mobile history and scoped accessibility');
  await checkPublishedAtlas(browser);
}finally{
  await browser?.close();
  server.kill();
}

async function checkPublishedAtlas(browser) {
  const page = await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  const site = 'https://muhfakhruddin.github.io/bromo/';
  const api = 'https://edzansecbaipcmdstupo.supabase.co/functions/v1/vector-api/atlas';
  const boot = Promise.withResolvers(), atlas = Promise.withResolvers();
  const badge = page.locator('.vector-prototype-badge');
  let state = 'offline';
  page.setDefaultTimeout(10000);
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(api + '?')) {
      await atlas.promise;
      if (state === 'offline') return route.abort();
      const period = new URL(url).searchParams.get('period');
      const rows = state === 'released' && period !== '30'
        ? [{province:'31',city:'31.74',total:5,verified:5,reported:0,pending:0}] : [];
      return route.fulfill({
        headers:{'access-control-allow-origin':new URL(site).origin},
        json:{period,source:'published',rows,withdrawn:state==='withdrawn',hasReleases:['released','withdrawn'].includes(state),
          publishedAt:state === 'released' ? '2026-12-12T04:30:00Z' : null}
      });
    }
    if (!url.startsWith(site)) return route.abort();
    const file = new URL(url).pathname.slice('/bromo/'.length);
    if (file === 'assets/js/vector/live.js') await boot.promise;
    return route.fulfill({path:join(import.meta.dirname,'../..',file)});
  });
  try {
    await page.goto(site+'vector-web.html',{waitUntil:'commit'});
    await page.locator('.report-loading').waitFor();
    assert.equal(await badge.innerText().then(t=>t.toLowerCase()),'checking reports…');
    assert.equal(await page.locator('.vector-form-preview:visible,.period-preview:visible').count(),0);
    assert.equal(await page.locator('#totalReports').innerText(),'—');
    boot.resolve();
    await page.locator('.vw-kinds').waitFor();
    assert.equal(await page.locator('.atlas-refresh:disabled svg path').count(),1);
    assert.equal(await page.locator('#totalReports').innerText(),'—');
    atlas.resolve();
    await badge.filter({hasText:'unavailable'}).waitFor();
    assert.equal(await page.locator('#totalReports').innerText(),'—');
    const demo=page.locator('[data-source=demo]');
    const published=page.locator('[data-source=published]');
    const checkCoverage=async (provinces,cities) => {
      assert.equal(await page.locator('#coverage-provinces').textContent(),provinces+' / 38');
      assert.equal(await page.locator('#coverage-cities').textContent(),cities+' / 514');
    };
    await checkCoverage('—','—');
    state = 'empty';
    await page.locator('.atlas-refresh').click();
    await badge.filter({hasText:'National demo'}).waitFor();
    await checkCoverage(38,514);
    assert.equal(await page.locator('#report-rows tr').count(),514);
    assert.match(await page.locator('#province-link strong').textContent(),/demo reports/);
    state = 'released';
    await page.locator('#periodFilter').selectOption('30');
    await badge.filter({hasText:'Published reports'}).waitFor();
    assert.equal(await page.locator('#totalReports').innerText(),'—');
    assert.equal(await page.locator('[data-vector-demo]').count(),0);
    await checkCoverage(0,0);
    await page.locator('.atlas-empty').waitFor();
    await page.selectOption('#periodFilter','all');
    await page.locator('#period-note').filter({hasText:'Published 12 Dec 2026'}).waitFor();
    await checkCoverage(1,1);
    assert.equal(await page.locator('#report-rows tr').count(),1);
    assert.equal(await page.locator('#totalReports').innerText(),'5');
    assert.equal(await page.locator('#pendingPercent').innerText(),'Not published');
    assert.equal(await page.locator('#reportedOnly').innerText(),'—');
    await page.locator('#vectorMap').scrollIntoViewIfNeeded();
    await page.locator('.province-count').filter({hasText:'DKI Jakarta · 5 reports'}).waitFor();
    assert.ok(await page.locator('.province-count').evaluate(el=>el.clientHeight<50 && el.clientWidth>80));
    await page.selectOption('#cityFilter','31.75');
    await page.locator('.atlas-empty button').click();
    await checkCoverage(38,514);
    assert.equal(await page.locator('#cityFilter').inputValue(),'31.75');
    assert.equal(await demo.getAttribute('aria-pressed'),'true');
    await page.locator('.province-count').waitFor({state:'detached'});
    await page.selectOption('#periodFilter','30');
    await checkCoverage(38,514);
    await published.focus();
    await page.keyboard.press('Enter');
    await page.locator('.atlas-empty').waitFor();
    assert.equal(await page.locator('#periodFilter').inputValue(),'30');
    await checkCoverage(0,0);
    state='withdrawn';
    await page.locator('.reset-view').click();
    await badge.filter({hasText:'Publication on hold'}).waitFor();
    await checkCoverage(0,0);
    assert.equal(await published.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#totalReports').innerText(),'—');
    state='empty';
    await page.locator('.atlas-refresh').click();
    await page.locator('#period-note').filter({hasText:'No reports available'}).waitFor();
    await checkCoverage(0,0);
    assert.equal(await published.getAttribute('aria-pressed'),'true');
    state='offline';
    await page.selectOption('#periodFilter','90');
    await badge.filter({hasText:'unavailable'}).waitFor();
    assert.equal(await page.locator('.atlas-empty').isVisible(),false);
    await demo.click();
    await checkCoverage(38,514);
    for(const width of [320,390,768,981,1024,1440]){
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth ||
        [...document.querySelectorAll('.atlas-choice,.source-switch button,.coverage-measures')].some(e=>e.scrollWidth > e.clientWidth+1)),false);
    }
    await page.evaluate(axe);
    const issues=await page.evaluate(async()=> (await window.axe.run(document.querySelector('.atlas-sources')))
      .violations.filter(v=>['serious','critical'].includes(v.impact)).map(v=>v.id));
    assert.deepEqual(issues,[]);
    console.log('PASS source switching, coverage, first release, empty periods, offline demo, keyboard and layout');
  } finally {
    boot.resolve();
    atlas.resolve();
    await page.close();
  }
}
