import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { prepareSite } from './site.mjs';

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const menu = ['Home', 'Research Products', 'Vector-Web', 'Publications', 'About'];
const destinations = ['index.html', 'products.html', 'vector-web.html', 'publications.html', 'about.html'];
const regressionDemo = 'products/regression-demo.html';
const regressionOrigin = 'https://azharhf-bromo-models.hf.space';
const required = [...destinations, regressionDemo, 'products/pneumonia/index.html',
  ...['index', 'host-vector', 'temporal', 'intermittent', 'spatiotemporal']
    .map(name => 'products/dengue/' + name + '.html')];
const report = [];
function log(message) {
  console.log(message);
  report.push(message);
}

async function checkReadingPosition(page, base) {
  await page.goto(base + 'index.html');
  await page.evaluate(() => document.fonts.ready);
  for (const id of ['vector-web', 'publications']) {
    const card = page.locator('#' + id + ' .model-placeholder');
    const drift = await card.evaluate(async el => {
      const label = el.querySelector('.model-placeholder-label');
      const edge = el.getBoundingClientRect().top + scrollY - innerHeight;
      const positions = [];
      const sample = () => positions.push(label.getBoundingClientRect().top + scrollY);
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      for (const offset of [0, 42, 47, 42, 47]) {
        scrollTo(0, edge + offset);
        for (let i = 0; i < 5; i++) {
          await frame();
          sample();
        }
      }
      return Math.max(...positions) - Math.min(...positions);
    });
    assert(drift < 1, id + ' label moved at the viewport edge');
  }
}

async function checkScrollReplay(page, base) {
  const image = base + 'assets/images/library.svg';
  let finish;
  const pending = new Promise(resolve => { finish = resolve; });
  await page.route(image, async route => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto(base + 'publications.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      scrollTo(0, document.scrollingElement.scrollHeight);
    });
    await page.mouse.move(460, 640);
    const bottom = await page.evaluate(() => scrollY);
    for (let i = 0; i < 24; i++) await page.mouse.wheel(0, 42);
    assert.equal(await page.evaluate(() => scrollY), bottom);
    assert.equal(await page.evaluate(() => document.readyState), 'interactive');
    await page.mouse.wheel(0, -96);
    await page.waitForFunction(y => scrollY < y - 50, bottom);
    assert(Math.abs(bottom - await page.evaluate(() => scrollY) - 96) <= 2, 'Unexpected reverse scroll');
    finish();
    await page.waitForLoadState('load');
    await page.waitForTimeout(250);
    assert(Math.abs(bottom - await page.evaluate(() => scrollY) - 96) <= 2, 'Position changed after load');
    assert.equal(await page.locator('.loading-view').count(), 0);
  } finally {
    finish();
    await page.unroute(image);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(base + 'about.html');
  const card = page.locator('.focus-area').first();
  for (let visit = 0; visit < 2; visit++) {
    await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await page.waitForFunction(() => {
      const icon = document.querySelector('.focus-area .about-icon');
      return gsap.isTweening(icon) && gsap.getProperty(icon, 'y') > 0;
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction(() => !gsap.isTweening(document.querySelector('.focus-area .about-icon')));
  }
  log('PASS reverse scroll and repeated icon animation');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
  assert(await page.locator('h1').evaluate(el =>
    getComputedStyle(el).clipPath === 'none' && !el.getAnimations().length), 'Heading still masked');
  await card.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert(await card.evaluate(el =>
    !gsap.isTweening(el.querySelector('.about-icon')) && !el.getAnimations({ subtree: true }).length),
  'Unexpected motion with reduced motion enabled');
  await page.emulateMedia({ reducedMotion: null });
}

async function checkAbout(page, base) {
  await page.goto(base + 'about.html');
  const options = page.locator('.focus-area');
  const topic = page.locator('.focus-entry.active');
  await page.locator('.landscape-points a[href="#focus-data"]').click();
  assert.equal(await topic.locator('h3').innerText(), 'Data-Driven Modeling');
  for (const option of await options.all()) {
    await option.press('Enter');
    assert.equal(await option.getAttribute('aria-pressed'), 'true');
    assert.equal(await topic.count(), 1);
    assert(await topic.isVisible());
    assert(await page.locator('.focus-plot path').count() > 0);
  }
  const input = page.locator('#team-filter');
  const members = page.locator('.team-members li:visible');
  const total = await members.count();
  await input.fill('uii');
  const institution = page.locator('.team-institutions > li:visible h3');
  assert.equal(await institution.textContent(), 'Universitas Islam Indonesia');
  assert(await members.count() > 0);
  const name = await members.first().textContent();
  await input.fill(name);
  assert.equal(await members.first().textContent(), name);
  await input.fill('no-matching-institution');
  assert.equal(await members.count(), 0);
  await input.clear();
  assert.equal(await members.count(), total);
}

async function checkTerrain(page, base) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(base + 'index.html');
  const summit = page.locator('canvas.summit');
  await summit.waitFor({ state: 'visible' });
  assert(await summit.isVisible(), 'Mountain did not load');
  const changeFromStart = () => summit.evaluate(async canvas => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const initial = canvas.initialPixels ??= pixels;
    let error = 0;
    for (let i = 0; i < pixels.length; i++) error += Math.abs(pixels[i] - initial[i]);
    return error / pixels.length;
  });
  await changeFromStart();
  await page.getByRole('button', { name: 'Rotate right' }).click();
  assert(await changeFromStart() > 5, 'Mountain did not rotate');
  await summit.press('Home');
  // Allow subpixel rasterization differences when drawing the same view again.
  assert(await changeFromStart() < 0.01, 'Mountain did not reset');
  const plates = page.locator('.model-section-grid canvas');
  assert.equal(await plates.count(), 3);
  for (const canvas of await plates.all()) {
    await canvas.scrollIntoViewIfNeeded();
    await page.waitForFunction(el =>
      el.getContext('2d').getImageData(0, 0, el.width, el.height).data.some(value => value),
    await canvas.elementHandle());
  }
  await page.emulateMedia({ reducedMotion: null });
}

async function checkPreview(page, file) {
  const base = 'https://muhfakhruddin.github.io/bromo/';
  const meta = await page.locator('meta[property^="og:"]').evaluateAll(tags =>
    Object.fromEntries(tags.map(tag => [tag.getAttribute('property').slice(3), tag.content])));
  assert.equal(meta.title, await page.title(), file + ': preview title');
  assert.equal(meta.description, await page.locator('meta[name="description"]').getAttribute('content'));
  assert.equal(meta.url, base + file.replace(/(^|\/)index\.html$/, '$1'));
  assert.equal(meta.image, base + 'assets/images/bromo-share.jpg');
  if (file !== 'index.html') return;
  const image = await page.evaluate(async src => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  }, meta.image.slice(base.length));
  assert.deepEqual(image, [Number(meta['image:width']), Number(meta['image:height'])]);
}

async function checkBreadcrumb(page, base, file) {
  const trail = page.getByRole('navigation', { name: 'Breadcrumb' });
  if (file === 'index.html') {
    assert.equal(await trail.count(), 0);
    return;
  }
  const parents = ['index.html'];
  if (file.startsWith('products/')) parents.push('products.html');
  if (file.startsWith('products/dengue/') && !file.endsWith('/index.html')) {
    parents.push('products/dengue/index.html');
  }
  if (file === regressionDemo) parents.push('products/dengue/index.html');
  if (file === regressionDemo || file.endsWith('/host-vector.html')) parents.push('products/dengue/temporal.html');
  const urls = await trail.getByRole('link').evaluateAll(list => list.map(a => a.href));
  assert.deepEqual(urls, parents.map(path => base + path), file + ': breadcrumb destinations');
  assert(await trail.locator('li:last-child[aria-current="page"]').isVisible(), file + ': current page');
  assert.equal(await trail.locator('[aria-current] a').count(), 0);
  assert(await trail.locator('a').evaluateAll(links =>
    links.every(link => getComputedStyle(link).textDecorationLine === 'none')));
}

async function checkPage(page, base, file, links, ids, warnings) {
  // Exercise the same directory URLs used on GitHub Pages.
  const url = base + file.replace(/\/index\.html$/, '/');
  const response = await page.goto(url);
  assert.equal(response.status(), 200, file);
  assert((await page.title()).trim(), file + ': empty title');
  assert.equal(await page.locator('h1').count(), 1, file + ': expected one H1');
  assert(await page.locator('h1').isVisible(), file + ': invisible H1');
  assert.equal(await page.getByRole('main').count(), 1, file + ': main landmark');
  await checkBreadcrumb(page, base, file);
  await checkPreview(page, file);
  const faces = await page.evaluate(async () => {
    const requested = ['700 48px "IBM Plex Sans"', '470 36px Newsreader'];
    return Promise.all(requested.map(async font => (await document.fonts.load(font)).length));
  });
  assert.deepEqual(faces, [1, 1], file + ': local fonts');
  assert.equal(await page.evaluate(() => window.gsap?.version), '3.15.1', file + ': local GSAP');
  await page.keyboard.press('Tab');
  assert(await page.locator('.skip-link').evaluate(a => a === document.activeElement));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement === document.querySelector('main'));
  assert(await page.evaluate(() => [...document.styleSheets].some(s =>
    s.href?.endsWith('/assets/css/style.css') && s.cssRules.length > 0)), file + ': missing stylesheet');

  const copyright = page.locator('footer .footer-copyright');
  const backgrounds = await page.evaluate(() =>
    ['main > section:last-of-type', 'footer'].map(selector =>
      getComputedStyle(document.querySelector(selector)).backgroundColor));
  assert.notEqual(backgrounds[0], backgrounds[1], file + ': footer needs a distinct background');
  const year = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Jakarta', year: 'numeric' }).format();
  const years = Number(year) > 2026 ? '2026–' + year : '2026';
  assert.equal(await copyright.innerText(), '© ' + years + ' BROMO. All rights reserved.', file + ': copyright');
  assert(await copyright.isVisible(), file + ': hidden copyright');

  const nav = page.locator('nav.nav-links a');
  const current = page.locator('nav a[aria-current]');
  assert.equal(await current.evaluate(a => a.href), base + (file.startsWith('products/') ? 'products.html' : file));
  assert.deepEqual((await nav.allTextContents()).map(t => t.trim()), menu, file + ': menu labels');
  const hrefs = await nav.evaluateAll(list => list.map(a => a.href));
  assert.deepEqual(hrefs, destinations.map(d => base + d), file + ': global menu destinations');
  assert.equal(await page.locator('a.brand').evaluate(a => a.href), base + 'index.html', file + ': logo');
  const logo = page.locator('a.brand img');
  const footerLogo = page.locator('a.footer-brand img');
  assert.equal(await footerLogo.evaluate(el => el.src), await logo.evaluate(el => el.src), file + ': footer logo');
  assert.equal(await logo.evaluate(el => el.currentSrc), base + 'assets/images/bromo-180.webp',
    file + ': standard density logo');
  assert.equal(await footerLogo.evaluate(el => el.currentSrc), await logo.evaluate(el => el.currentSrc),
    file + ': reuse the header image');
  assert(await footerLogo.evaluate(el => el.naturalWidth && el.alt === 'BROMO'), file + ': footer identity');
  assert.equal(await page.locator('a.footer-brand').evaluate(el => el.href), base + 'index.html');
  assert(await logo.evaluate(img => img.naturalWidth > 0 && img.alt.includes('BROMO')), file + ': missing logo');
  assert.equal(await page.locator('link[rel="icon"]').evaluate(el => el.href),
    base + 'assets/images/fav.ico', file + ': favicon');
  const data = await page.evaluate(() => ({
    ids: [...document.querySelectorAll('[id]')].map(e => e.id),
    refs: [...document.querySelectorAll('a[href],link[href],script[src],img[src]')]
      .map(e => ({ href: e.href || e.src, blank: e.target === '_blank',
        protected: e.relList?.contains('noopener') || e.relList?.contains('noreferrer') }))
  }));
  ids.set(file, new Set(data.ids));
  assert.equal(ids.get(file).size, data.ids.length, file + ': repeated ID');
  for (const ref of data.refs) {
    if (ref.blank) assert(ref.protected, file + ': unsafe new tab ' + ref.href);
    const u = new URL(ref.href);
    if (u.origin !== new URL(base).origin) {
      assert(['https:', 'mailto:', 'tel:', 'data:'].includes(u.protocol), file + ': check protocol ' + ref.href);
      continue;
    }
    assert(ref.href.startsWith(base), file + ': link outside project ' + ref.href);
    const target = decodeURIComponent(u.pathname.slice('/bromo/'.length)) +
      (u.pathname.endsWith('/') ? 'index.html' : '');
    links.push({ file, target, hash: decodeURIComponent(u.hash.slice(1)) });
  }

  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  for (const rule of ["default-src 'none'", "base-uri 'none'", "form-action 'none'"]) {
    assert(policy.split('; ').includes(rule), file + ': missing ' + rule);
  }
  assert.equal(policy.includes("https://static.cloudflareinsights.com/beacon.min.js"),file!=='vector-web.html');
  const intakeOrigin = 'https://bromo-cms.vercel.app';
  if (file === 'vector-web.html') {
    const intake = page.locator('meta[name="vector-intake"]');
    assert.equal(await intake.count(), intakeOrigin ? 1 : 0);
    if (intakeOrigin) {
      assert.equal(await intake.getAttribute('content'), intakeOrigin + '/api/report');
      assert.match(await intake.getAttribute('data-sitekey'), /^0x[\w-]{15,80}$/);
      assert(policy.includes('frame-src https://challenges.cloudflare.com;'));
      assert(policy.includes("script-src 'self' https://challenges.cloudflare.com "));
    }
  }
  const connectPolicy = file==='vector-web.html' ? 'connect-src ' + (intakeOrigin ? intakeOrigin + '/api/report ' : '') + 'https://edzansecbaipcmdstupo.supabase.co/functions/v1/vector-api/' : 'connect-src ' + ([regressionDemo, 'products/dengue/intermittent.html'].includes(file) ? "'self' " : '') + 'https://cloudflareinsights.com' +
    (file === regressionDemo ? ' ' + regressionOrigin + ' http://127.0.0.1:7860' :
      file === 'products/dengue/intermittent.html' ? ' ' + regressionOrigin + ' http://127.0.0.1:17865' : '');
  if (file === regressionDemo) {
    assert.equal(await page.locator('#regression-form').getAttribute('data-api'), regressionOrigin);
  }
  assert(policy.split('; ').includes(connectPolicy), file + ': unexpected connect policy');
  assert.equal(await page.locator('script[data-cf-beacon]').count(), 0, file + ': analytics on localhost');
  assert(!policy.includes('unsafe-'), file + ': unsafe CSP');
  assert.equal(await page.locator('meta[name="referrer"]').getAttribute('content'),
    'strict-origin-when-cross-origin');
  assert.deepEqual(await page.evaluate(() => window.policyErrors), [], file + ': policy violation');
  // Run the audit through the browser test API without relaxing the page policy.
  await page.evaluate(axeSource + '\n;void 0;');
  const toggle = page.getByRole('button', { name: 'Menu', exact: true, includeHidden: true });
  for (const width of [1440, 1024, 901, 801, 800, 768, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert(await page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth),
      file + ': horizontal overflow at ' + width);
    if (width === 1440 || width === 390) {
      const edges = await page.evaluate(async () => {
        await document.fonts.ready;
        const root = document.scrollingElement;
        const style = getComputedStyle(root);
        const header = document.querySelector('.site-header');
        const footer = document.querySelector('.site-footer');
        window.scrollTo(root.scrollWidth, root.scrollHeight);
        const atBottom = scrollX === 0 && Math.abs(header.getBoundingClientRect().top) <= 1 &&
          Math.abs(footer.getBoundingClientRect().bottom - root.clientHeight) <= 1;
        window.scrollTo(0, 0);
        return atBottom && scrollY === 0 && style.overscrollBehaviorX === 'none' &&
          style.overscrollBehaviorY === 'none';
      });
      assert(edges, file + ': unexpected scroll boundaries at ' + width);
    }
    if (width === 320) {
      const fits = await page.evaluate(() => {
        const sizes = [...document.querySelectorAll('main h1, main h2, main h3, main p')]
          .map(el => [el, el.style.fontSize, parseFloat(getComputedStyle(el).fontSize)]);
        try {
          for (const [el, , size] of sizes) el.style.fontSize = size * 1.25 + 'px';
          return document.documentElement.scrollWidth <= innerWidth &&
            sizes.every(([el]) => el.scrollWidth <= el.clientWidth + 1);
        } finally {
          for (const [el, original] of sizes) el.style.fontSize = original;
        }
      });
      assert(fits, file + ': enlarged text overflow at ' + width);
    }
    assert(await logo.evaluate(img => {
      const box = img.getBoundingClientRect();
      const header = img.closest('header').getBoundingClientRect();
      const menu = document.querySelector(innerWidth > 800 ? '.nav-links' : '.nav-toggle');
      return box.width > 0 && box.top >= header.top && box.bottom <= header.bottom &&
        box.right + 8 <= menu.getBoundingClientRect().left &&
        Math.abs(box.width * img.naturalHeight / img.naturalWidth - box.height) < 1;
    }), file + ': logo size or menu overlap at ' + width);
    if (file === 'index.html' && width <= 390) {
      assert(await page.locator('.hero-title').evaluate(el => {
        const text = document.createRange();
        text.selectNodeContents(el);
        const box = text.getBoundingClientRect();
        return box.left >= 0 && box.right <= innerWidth;
      }), 'Home title clipped at ' + width);
    }
    if (width > 800) {
      assert(await toggle.isHidden(), file + ': unexpected desktop toggle');
      assert(await nav.first().isVisible(), file + ': missing desktop menu');
    } else {
      assert(await nav.first().isHidden(), file + ': mobile menu should start closed');
      await toggle.press('Enter');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      for (const link of await nav.all()) assert(await link.isVisible(), file + ': hidden mobile link');
      await page.keyboard.press('Tab');
      // The menu must stay open after pending breakpoint events have fired.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())));
      assert(await nav.first().evaluate(a => a === document.activeElement), file + ': menu focus');
      await page.keyboard.press('Escape');
      assert(await toggle.evaluate(b => b === document.activeElement), file + ': focus after Escape');
      assert(await nav.first().isHidden(), file + ': Escape did not close menu');
      await toggle.click();
      await page.mouse.click(2, 2);
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    }
    if (width !== 1440 && width !== 390) continue;
    const issues = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }
      });
      return result.violations.flatMap(v => v.nodes.map(n => ({
        id: v.id, impact: v.impact, selector: n.target.join(' ')
      })));
    });
    for (const issue of issues) {
      const description = file + ' ' + width + ': ' + issue.id + ' ' + issue.selector;
      if (['critical', 'serious'].includes(issue.impact)) {
        assert.fail(description);
      } else warnings.add(description);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkPublications(page, base) {
  await page.goto(base + 'index.html#publications');
  await page.locator('#publications').getByRole('link', { name: 'View publications' }).click();
  assert.equal(page.url(), base + 'publications.html');
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const id of ['P01', 'P02', 'P03', 'P04', 'P05']) {
      await page.goto(base + 'publications.html#' + id);
      const card = page.locator('#' + id);
      const title = (await card.locator('h3').innerText()).replace(/\s+/g, ' ').trim();
      assert(await card.getByRole('link', { name: 'View Publication ' + title, exact: true }).isVisible(),
        id + ': publication link needs its title');
      assert(await card.locator('.model-placeholder-label').evaluate(label => {
        const header = document.querySelector('.site-header').getBoundingClientRect();
        const box = label.getBoundingClientRect();
        return box.top >= Math.max(header.bottom, 0) && box.bottom <= innerHeight;
      }), id + ': fragment hidden at ' + width);
    }
  }
}

async function checkStudy(page, base, dir) {
  const directory = key => JSON.parse(readFileSync(join(dir, 'assets/regions/' + key + '.json'), 'utf8'));
  const provinces = Object.keys(directory('index'));
  const counts = [provinces.length, 0, 0, 0];
  for (const province of provinces) {
    const areas = directory(province);
    for (const [id, name] of Object.entries(areas)) {
      const parts = id.split('.');
      assert(parts[0] === province && name.trim() && (parts.length === 2 || areas[parts.slice(0, -1).join('.')]));
      counts[parts.length - 1]++;
    }
  }
  assert.deepEqual(counts, [38, 514, 7285, 83762]);
  await page.goto(base + 'products/dengue/intermittent.html#workspace');
  await page.locator('#study-village option[value="31.75.01.1003"]').waitFor({ state: 'attached' });
  await page.selectOption('#study-province', '34');
  await page.selectOption('#study-city', '34.04');
  await page.selectOption('#study-district', '34.04.07');
  await page.selectOption('#study-village', '34.04.07.2001');
  assert.match(await page.locator('#study-place').innerText(), /Sleman.*Depok.*Caturtunggal/);
  await page.selectOption('#study-village', '');
  assert.equal(await page.locator('#study-place').innerText().then(s => s.endsWith('34.04.07')), true);
  await page.setInputFiles('#study-file', { name:'bad.csv', mimeType:'text/csv', buffer:Buffer.from('invalid') });
  await page.getByText(/Match the sample headers/).waitFor();
  assert(await page.locator('[data-method="BIIM"]').isDisabled());
  await page.click('#study-reset');
  assert(await page.locator('[data-method="BIIM"]').isEnabled());
}

async function checkPublicationFilters(page, base) {
  await page.goto(base + 'publications.html');
  const search = page.getByRole('searchbox');
  const results = page.locator('.paper:visible');
  await search.fill('gotz');
  assert(await page.locator('#P01').isVisible() && await page.locator('#P03').isVisible());
  await search.fill('10.1016/j.ecocom.2019.100768');
  await page.getByRole('button', { name: 'Pneumonia', exact: true }).click();
  assert.equal(await results.count(), 0);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await results.count(), await page.locator('.paper').count());
  await search.fill('Fawaz working paper');
  assert.equal(await results.count(), 1);
  assert.equal(await results.first().getAttribute('id'), 'WP01');
  assert.equal(await results.locator('time, a[href*="doi.org"]').count(), 0);
  await results.locator('.publisher').click();
  await page.locator('#research-basis a[href="../../publications.html#WP01"]').click();
  await page.waitForURL(base + 'publications.html#WP01');
  await search.fill('P05');
  assert.equal(await results.first().getAttribute('id'), 'P05');
  await page.locator('.reference-index a[href="#P01"]').click();
  assert(await page.locator('#P01').evaluate(el => el.getBoundingClientRect().top < innerHeight && !el.hidden));
}

const leafletUrl = 'assets/vendor/leaflet/leaflet.';
const cors = { 'access-control-allow-origin': '*' };

async function checkMapFallback(page, base) {
  for (const ext of ['css', 'js']) {
    const url = base + leafletUrl + ext;
    for (const failure of ['modified', 'offline']) {
      await page.route(url, route => {
        if (failure === 'offline') return route.abort();
        const asset = readFileSync(require.resolve('leaflet/dist/leaflet.' + ext), 'utf8');
        return route.fulfill({
          headers: cors, contentType: ext === 'css' ? 'text/css' : 'text/javascript',
          body: asset + '\n/* modified */'
        });
      });
      try {
        await page.goto(base + 'vector-web.html');
        await page.locator('#vectorMap').evaluate(el => el.scrollIntoView());
        await page.locator('#map-unavailable').waitFor({ state: 'visible' });
        assert(await page.locator('#map-unavailable').isVisible(), ext + ': ' + failure);
        assert(await page.locator('#vectorMap').isHidden());
        assert(await page.locator('#report-rows').isVisible());
        assert.equal(await page.locator('#report-rows tr').count(), 9);
        await page.locator('#provinceFilter').selectOption('31');
        assert.equal(await page.locator('#report-rows tr').count(), 2);
        assert.equal(await page.locator('#totalReports').innerText(), '172');
      } finally {
        await page.unroute(url);
      }
    }
  }
}

async function checkMap(page, base) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + 'vector-web.html');
  await page.waitForFunction(() => document.querySelector('#provinceFilter').options.length === 39);
  assert.equal(await page.locator('script[src$="/leaflet.js"]').count(), 0, 'Defer Leaflet below the fold');
  await page.setViewportSize({ width: 1440, height: 900 });
  const mapFiles = () => page.locator('script[src*="assets/maps/"]').evaluateAll(scripts =>
    scripts.map(script => script.src.split('/').pop()));
  assert.deepEqual(await mapFiles(), ['indonesia.js'], 'Load provincial boundaries on demand');
  const fields = page.locator('.vector-form-preview :is(select,input,textarea)');
  assert.equal(await fields.count(), 6);
  assert(await fields.evaluateAll(list => list.every(f => f.disabled && f.labels.length === 1)));
  assert(await page.getByRole('combobox', { name: 'Observation Type' }).isDisabled());
  const totals = async () => page.evaluate(() =>
    ['totalReports', 'verifiedReports', 'pendingReports', 'reportedOnly']
      .map(id => Number(document.getElementById(id).textContent.trim())));
  assert.deepEqual(await totals(), [549, 291, 159, 99], 'National demo summary');
  const counts = page.locator('.status-count');
  assert.deepEqual(await counts.allTextContents(), ['99 reports', '159 reports', '291 reports']);
  const examples = page.locator('.sample-link');
  assert.equal(await examples.count(), 3);
  for (const [i, total] of [28, 67, 100].entries()) {
    await examples.nth(i).click();
    assert.equal((await totals())[0], total);
    assert.equal(await page.locator('#cityFilter').inputValue(), await examples.nth(i).getAttribute('data-example'));
  }
  assert.deepEqual(await counts.allTextContents(), ['13 reports', '25 reports', '62 reports']);
  await page.locator('.reset-view').click();
  const period = page.getByRole('combobox', { name: /Observation Period/ });
  assert.deepEqual(await period.locator('option').allTextContents(),
    ['All Time', 'Last 30 Days', 'Last 3 Months', 'Last 12 Months']);
  for (const value of ['30', '90', '365']) {
    await period.selectOption(value);
    assert.match(await page.locator('#period-note').innerText(), /Preview only/);
    assert.deepEqual(await totals(), [549, 291, 159, 99], 'Undated samples must not change');
  }
  const polygons = page.locator('#vectorMap path.leaflet-interactive');
  const map = page.locator('#vectorMap');
  await map.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await polygons.nth(37).waitFor({ state: 'attached' });
  assert.equal(await page.locator('script[src$="/leaflet.js"]').count(), 1);
  assert.equal(await polygons.count(), 38);
  const before = await page.evaluate(() => window.scrollY);
  await map.hover();
  await page.mouse.wheel(0, -300);
  await page.waitForFunction(y => window.scrollY < y - 100, before);
  assert(await page.locator('#vectorMap .leaflet-control-zoom-in').isVisible());
  assert.equal(await page.locator('#vectorMap path[role="button"][tabindex="0"][aria-label]').count(), 38);
  assert.equal(await page.locator('#provinceFilter option').count(), 39);
  assert.equal(await page.locator('#cityFilter option').count(), 515);
  await page.getByRole('button', { name: 'DKI Jakarta, 172 reports' }).press('Enter');
  const marker = page.getByRole('button', { name: 'Kota Jakarta Timur, 100 reports' });
  await marker.waitFor({ state: 'attached' });
  assert.equal(await polygons.count(), 6);
  assert.equal(await page.locator('#provinceFilter').inputValue(), '31');
  const south = page.locator('.area-count').filter({ hasText: 'Jakarta Selatan' });
  assert.equal(await south.locator('strong').innerText(), '72 reports');
  assert(await south.isVisible());
  const width = async () => marker.evaluate(el => el.getBoundingClientRect().width);
  assert.equal(await period.inputValue(), '365');
  const closeUp = await width();
  await page.getByRole('button', { name: 'Include Kepulauan Seribu' }).click();
  assert(await width() < closeUp);
  await page.getByRole('button', { name: 'Mainland' }).click();
  await marker.press('Enter');
  assert(await page.locator('.leaflet-popup-content').isVisible());
  assert.equal(await page.locator('#cityFilter').inputValue(), '31.75');
  assert.equal(await polygons.count(), 1);
  await marker.press('Escape');
  assert.equal(await marker.getAttribute('aria-expanded'), 'false');
  await page.locator('.leaflet-popup-content').waitFor({ state: 'hidden' });
  await marker.press('Space');
  assert.equal(await marker.getAttribute('aria-expanded'), 'true');
  await marker.press('Escape');
  await page.locator('.leaflet-popup-content').waitFor({ state: 'hidden' });
  await page.locator('.reset-view').click();
  assert.equal(await period.inputValue(), 'all');
  assert.match(await page.locator('#period-note').innerText(), /Period preview only/);
  await page.locator('.report-details summary').press('Enter');
  const rows = page.locator('#report-rows tr');
  assert.equal(await rows.count(), 9);
  assert(await rows.first().isVisible());
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.locator('.report-table').evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('#provinceFilter').selectOption('31');
  assert.equal((await mapFiles()).filter(name => name === '31.js').length, 1, 'Reuse Jakarta boundaries');
  assert.equal(await rows.count(), 2);
  assert.deepEqual(await totals(), [172, 101, 46, 25], 'DKI demo summary');
  await page.locator('#cityFilter').selectOption('31.75');
  assert.deepEqual(await rows.locator('th,td').allTextContents(), ['Kota Jakarta Timur', '100', '62', '25', '13']);
  assert.deepEqual(await totals(), [100, 62, 25, 13], 'East Jakarta demo summary');
  await page.locator('#cityFilter').selectOption('31.71');
  assert.match(await rows.innerText(), /No demonstration reports/);
  assert.deepEqual(await page.locator('.vector-stat-value').allTextContents(), ['—', '—', '—', '—']);
  assert.equal(await polygons.count(), 1);
  await page.locator('#provinceFilter').selectOption('all');
  assert.equal(await page.locator('#cityFilter').inputValue(), 'all');
  assert.equal(await rows.count(), 9);
  assert.equal(await polygons.count(), 38);
  assert.deepEqual(await totals(), [549, 291, 159, 99], 'Reset demo summary');
  const codes = await page.locator('#provinceFilter option').evaluateAll(options =>
    options.map(o => o.value).filter(v => v !== 'all'));
  const seen = new Set();
  for (const code of codes) {
    await page.locator('#provinceFilter').selectOption(code);
    await page.locator('#boundary-status').waitFor({ state: 'hidden' });
    const cities = await page.locator('#cityFilter optgroup option').evaluateAll(list => list.map(o => o.value));
    assert.equal(await polygons.count(), cities.length, 'Missing boundaries for ' + code);
    for (const city of cities) {
      assert(city.startsWith(code + '.') && !seen.has(city), 'Invalid area ' + city);
      seen.add(city);
    }
  }
  assert.equal(seen.size, 514);
  await page.locator('.reset-view').click();
}

function climateFixture(input, lags, horizon, selected = 'None') {
  const python = process.env.GITHUB_ACTIONS === 'true'
    ? join(process.env.RUNNER_TEMP, 'climate-qa/bin/python') : 'python';
  const code = "import sys,json,climate; fit=climate.fit_weekly(sys.stdin.buffer.read(), " +
    selected + ", lags='" + lags + "', horizon=" + horizon +
    ", target_week=True); print(json.dumps(dict(fit, lag_reference='target_week')))";
  return execFileSync(python, ['-B','-c',code],
    {cwd:join(import.meta.dirname, '../../space/regression'), input, encoding:'utf8'});
}

async function checkProjections(page, sample, endpoint, download) {
  const body = climateFixture(sample, '8,9,10,16', 8);
  const result = JSON.parse(body);
  await page.route(endpoint + '**', route => {
    const request = route.request();
    const params = new URL(request.url()).searchParams;
    if (params.get('lags') !== '8,9,10,16' || params.get('horizon') !== '8' ||
        params.get('predictors') !== result.predictors.join(',') || request.postData() !== sample) return route.abort();
    return route.fulfill({json:result, headers:{'Access-Control-Allow-Origin':new URL(page.url()).origin}});
  });
  await page.locator('#dataset-file').setInputFiles({
    name:'climate.csv', mimeType:'text/csv', buffer:Buffer.from(sample)
  });
  await page.waitForFunction(() => document.querySelectorAll('#lag-heat button').length === 64);
  assert(await page.locator('#lag-heat button').evaluateAll(buttons => buttons.every(btn => {
    const range = document.createRange();
    range.selectNodeContents(btn);
    return range.getClientRects().length === 1 && btn.scrollWidth <= btn.clientWidth;
  })), 'Each correlation must fit on one line');
  const matrix = (await download('#lag-export')).trim().split('\n');
  assert.equal(matrix.length, 65);
  assert(matrix.slice(1).every(line => Number(line.split(',')[1]) > 0));
  assert.equal(await page.locator('#lag-temperature').inputValue(), '15');
  const auto = page.locator('#mode-auto'), custom = page.locator('#mode-custom');
  const temp = page.locator('#lag-temperature');
  assert(await auto.isChecked());
  assert(await page.locator('#reset-lags').isHidden());
  assert(await temp.isHidden());
  assert.equal(await page.locator('#suggested-temperature').innerText(), '15 weeks');
  await custom.check();
  assert(await page.locator('#reset-lags').isHidden());
  await temp.selectOption('3');
  assert(await page.locator('#reset-lags').isVisible());
  await auto.check();
  assert.equal(await temp.inputValue(), '15');
  assert(await page.locator('#reset-lags').isHidden());
  await auto.press('ArrowRight');
  assert(await custom.isChecked());
  assert.equal(await temp.inputValue(), '3');
  await page.locator('#horizon').selectOption('8');
  assert.equal(await temp.inputValue(), '');
  assert(await page.locator('#regression-form button[type=submit]').isDisabled());
  assert.match(await page.locator('#regression-status').innerText(), /Temperature/);
  await page.locator('#horizon').selectOption('2');
  assert.equal(await temp.inputValue(), '3');
  await page.locator('#reset-lags').click();
  assert.equal(await temp.inputValue(), '15');
  await auto.check();
  await page.locator('#horizon').selectOption('8');
  assert(await page.locator('#lag-temperature option[value="7"]').isDisabled());
  await page.locator('#lag-bars button').first().click();
  assert(await page.locator('#lag-choice').isDisabled());
  await page.locator('#lag-heat button[data-key=rainfall][data-lag="9"]').click();
  assert.equal(await page.locator('#lag-choice').innerText(), 'Use in Custom');
  await page.locator('#lag-choice').click();
  assert(await custom.isChecked());
  assert.equal(await page.locator('#lag-rainfall').inputValue(), '9');
  for (const key of result.predictors) {
    await page.locator('input[value=' + key + ']').check();
    await page.locator('#lag-' + key).selectOption(String(result.lags[key]));
  }
  await page.locator('#regression-form button[type=submit]').click();
  await page.locator('#projections').waitFor({timeout:8000});
  assert.equal(await page.locator('#projections tbody tr').count(), 8);
  await page.locator('#forecast-step').press('End');
  assert.match(await page.locator('#step-week').innerText(), /2026-W08/);
  await page.locator('#projections tbody button').nth(2).click();
  assert.match(await page.locator('#step-equation').innerText(), /rainfall\(t − 9\)/);
  assert.equal(await page.locator('#forecast-step').inputValue(), '3');
  const csv = (await download('#download-forecast')).trim().split('\n');
  assert.equal(csv.length, 9);
  for (const [i, line] of csv.slice(1).entries()) {
    const row = line.split(','), f = result.forecast[i];
    assert.equal(row[1], f.week);
    assert.equal(row[10], f.source_weeks.temperature);
    assert.deepEqual(row.slice(2, 7).map(Number), [i + 1, f.estimate, f.lower, f.upper, f.rows]);
  }
  const pending = page.waitForEvent('download');
  await page.locator('#download-chart').click();
  const png = readFileSync(await (await pending).path());
  assert.equal(png.readUInt32BE(16), 2160);
  assert.equal(png.readUInt32BE(20), 1040);
  await page.setViewportSize({width:320, height:720});
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#horizon').selectOption('0');
  assert(await page.locator('#projections').isHidden());
  assert(await page.locator('#see-projections').isHidden());
}

async function checkRegression(browser, base) {
  const site = 'https://muhfakhruddin.github.io/bromo/';
  const endpoint = regressionOrigin + '/api/v2/climate';
  const live = process.env.BROMO_TEST_SPACE === '1';
  const page = await browser.newPage({ serviceWorkers: 'block', acceptDownloads: true });
  const sample = readFileSync(join(import.meta.dirname, '../../assets/data/climate-sample.csv'), 'utf8').replaceAll('\r', '');
  const fixture = [
    'week,temperature,rainfall,humidity,sunshine,cases',
    '2024-W01,,,,1,2', '2024-W02,,,,2,4', '2024-W03,,,,3,3',
    '2024-W04,,,,4,6', '2024-W05,,,,5,5'
  ];
  const input = live ? sample : fixture.join('\n');
  const lags = live ? '15,7,7,7' : '1';
  const fit = JSON.parse(climateFixture(input, lags, 0, live ? 'None' : "['sunshine']"));
  const download = async id => {
    const pending = page.waitForEvent('download');
    await page.locator(id).click();
    const file = await pending;
    return readFileSync(await file.path(), 'utf8').replaceAll('\r', '');
  };
  try {
    await page.route('**/*', async route => {
      const request = route.request();
      const url = request.url();
      if (url.startsWith(site)) {
        const response = await route.fetch({ url: base + url.slice(site.length) });
        return route.fulfill({ response });
      }
      const expected = live ? 'temperature,rainfall,humidity,sunshine' : 'sunshine';
      if (url !== endpoint + '?predictors=' + encodeURIComponent(expected) + '&lags=' + encodeURIComponent(lags) ||
          request.method() !== 'POST' || request.headers()['content-type'] !== 'text/csv' ||
          request.postData().replaceAll('\r', '') !== input) return route.abort();
      if (live) return route.continue();
      return route.fulfill({headers:{'Access-Control-Allow-Origin':new URL(site).origin}, json:fit});
    });
    await page.goto(site + 'products/dengue/temporal.html');
    await page.locator('a[href="../regression-demo.html"]').click();
    await page.locator('#chart polyline').waitFor({state:'attached'});
    assert.match(await page.locator('#point-info').innerText(), /33 cases/);
    assert.equal(await download('#download-sample'), sample);
    await page.locator('[value=upload]').check();
    const sunshine = page.locator('input[value=sunshine]');
    await page.locator('#dataset-file').setInputFiles({
      name: 'legacy.csv', mimeType: 'text/csv', buffer: Buffer.from(
        sample.trim().split('\n').map(line => line.split(',').filter((_, i) => i !== 4).join(',')).join('\n'))
    });
    await page.waitForFunction(() => document.querySelectorAll('#lag-heat button').length === 48);
    assert(await sunshine.isDisabled());
    assert(!await sunshine.isChecked());
    assert(await page.locator('#lag-sunshine').isDisabled());
    await page.locator('#dataset-file').setInputFiles({
      name: 'sample.csv', mimeType: 'text/csv', buffer: Buffer.from(input)
    });
    await page.waitForFunction(() => !document.querySelector('input[value=sunshine]').disabled);
    const response = page.waitForResponse(r => r.url().startsWith(endpoint));
    await page.locator('#regression-form button[type="submit"]').click();
    assert.equal((await response).status(), 200);
    await page.locator('#regression-results').waitFor();
    const rows = live ? 89 : 4;
    assert.equal(await page.locator('.demo-metrics dd').first().textContent(), fit.metrics.r2.toFixed(3));
    assert.equal(await page.locator('#chart polyline').count(), 2);
    await page.locator('[data-view=scatter]').click();
    await page.locator('#scatter-variable').selectOption('sunshine');
    assert.match(await page.locator('#point-info').innerText(), /Sunshine \(h\/day\)/);
    assert.equal(await page.locator('#chart circle').count(), rows + 1);
    await page.locator('[data-view=residual]').click();
    await page.locator('#week').press('End');
    assert.match(await page.locator('#point-info').innerText(), live ? /2025-W52/ : /2024-W05/);
    const csv = (await download('#download-results')).trim().split('\n');
    assert.equal(csv.length, rows + 1);
    assert.equal(csv[0], fit.csv.split('\r\n')[0]);
    for (const line of csv.slice(1)) {
      const [,,,, sunshineHours, actual, fitted, residual] = line.split(',').map(Number);
      assert(sunshineHours >= 0 && sunshineHours <= 24);
      assert(Math.abs(actual - fitted - residual) < 1e-9);
    }
    const stats = (await download('#download-model')).trim().split('\n');
    assert.equal(stats.length, live ? 6 : 3);
    assert.equal(stats.at(-1).split(',')[0], 'sunshine');
    assert(Math.abs(Number(stats.at(-1).split(',')[1]) - fit.terms.at(-1).estimate) < 1e-8);
    assert.match(await page.locator('#equation').innerText(), /sunshine\(t − (1|7)\)/);
    await page.locator('#mode-custom').check();
    assert(await page.locator('#regression-results').isHidden());
    await page.locator('#lag-sunshine').selectOption(live ? '2' : '1');
    await page.locator('#lag-sunshine').dispatchEvent('change');
    assert(await page.locator('#statistics').isHidden());
    await sunshine.uncheck();
    assert(await page.locator('#regression-results').isHidden());
    if (!live) await checkProjections(page, sample, endpoint, download);
  } finally {
    await page.context().close();
  }
}

async function checkAnalytics(browser, base) {
  const site = 'https://muhfakhruddin.github.io/bromo/';
  const beacon = 'https://static.cloudflareinsights.com/beacon.min.js';
  const endpoint = 'https://cloudflareinsights.com/cdn-cgi/rum';
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  let scripts = 0, posts = 0;
  try {
    await page.route('**/*', async route => {
      const url = route.request().url();
      if (url.startsWith(site)) {
        const response = await route.fetch({ url: base + url.slice(site.length) });
        return route.fulfill({ response });
      }
      if (url === beacon) {
        scripts++;
        if (scripts > 1) return route.abort();
        return route.fulfill({ contentType: 'text/javascript', body: `navigator.sendBeacon('${endpoint}', 'test')` });
      }
      if (url === endpoint && route.request().method() === 'POST') {
        posts++;
        return route.fulfill({ status: 204 });
      }
      return route.abort();
    });
    await page.goto(site + 'about.html');
    await page.waitForLoadState('networkidle');
    assert.equal(scripts, 1);
    assert.equal(posts, 1);
    const config = await page.locator('script[data-cf-beacon]').getAttribute('data-cf-beacon');
    assert.match(JSON.parse(config).token, /^[0-9a-f]{32}$/);
    await page.goto(site + 'products/dengue/temporal.html');
    assert.equal(scripts, 2);
    assert(await page.locator('main h1').isVisible(), 'Blocked analytics must not hide content');
    await page.locator('nav a').first().click();
    await page.waitForURL(site + 'index.html');
  } finally {
    await page.goto('about:blank');
    await page.unrouteAll({ behavior: 'wait' });
    await page.context().close();
  }
}

async function run() {
  const { base, files, server, dir } = await prepareSite();
  let browser, page, keep = false;
  let stage = 'site preparation';
  try {
    for (const name of required) assert(files.has(name), 'Missing page: ' + name);
    const html = [...files].filter(f => f.endsWith('.html') && f !== '404.html');
    const ids = new Map(), links = [], warnings = new Set(), errors = [];
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(8000);
    await page.addInitScript(() => {
      window.policyErrors = [];
      document.addEventListener('securitypolicyviolation', e => window.policyErrors.push(e.effectiveDirective));
    });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {
      if (r.url().startsWith(base) && r.status() >= 400) errors.push(r.status() + ' ' + r.url());
    });
    // Keep map tile requests offline in CI.
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(base)) return route.continue();
      if (!/^https:\/\/tile\.openstreetmap\.org\//.test(url)) errors.push('Unexpected resource ' + url);
      return route.abort();
    });
    log('Chrome ' + browser.version() + ' | site files: ' + files.size);
    stage = 'analytics';
    await checkAnalytics(browser, base);
    log('PASS analytics origin, CSP and blocked script fallback');
    stage = 'regression demo';
    await checkRegression(browser, base);
    log('PASS regression upload and CSV download (' +
      (process.env.BROMO_TEST_SPACE === '1' ? 'live Space' : 'offline fixture') + ')');
    stage = 'recovery pages';
    const recovery = await browser.newPage();
    try {
      const missing = await recovery.goto(base + 'products/missing/page.html');
      assert.equal(missing.status(), 404);
      assert.equal(await recovery.locator('h1').innerText(), 'Page not found');
      assert.equal(await recovery.locator('html').evaluate(el => getComputedStyle(el).overscrollBehavior), 'none');
      assert(await recovery.locator('img').evaluate(image => image.naturalWidth > 0));
      await recovery.getByRole('link', { name: 'Back to home' }).click();
      assert.equal(recovery.url(), base);
      await recovery.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10000 });
      await recovery.context().setOffline(true);
      await recovery.goto(base + 'about.html');
      assert.equal(await recovery.locator('h1').innerText(), 'You’re offline');
      assert.equal(await recovery.locator('html').evaluate(el => getComputedStyle(el).overscrollBehavior), 'none');
      await recovery.context().setOffline(false);
      await recovery.getByRole('link', { name: 'Try again' }).click();
      await recovery.locator('h1.about-title, h1').first().waitFor();
      assert.equal((await recovery.locator('h1').innerText()).trim(), 'About BROMO');
    } finally {
      await recovery.context().close();
    }
    log('PASS nested 404, offline fallback and retry');
    for (const file of html) {
      stage = 'page checks for ' + file;
      await checkPage(page, base, file, links, ids, warnings);
      log('PASS ' + file);
    }
    for (const { file, target, hash } of links) {
      stage = 'internal links in ' + file;
      assert(files.has(target), file + ': missing ' + target);
      if (hash) assert(ids.get(target)?.has(hash), file + ': missing ' + target + '#' + hash);
    }
    log('PASS ' + links.length + ' local references | ' + html.length * menu.length + ' navigation targets');
    for (const file of required.filter(f => f.startsWith('products/'))) {
      for (const [index, dest] of destinations.entries()) {
        stage = 'navigation from ' + file + ' to ' + dest;
        await page.goto(base + file.replace(/\/index\.html$/, '/'));
        await page.locator('nav.nav-links a').nth(index).click();
        await page.waitForURL(base + dest);
        assert(await page.locator('h1').isVisible(), file + ' -> ' + dest);
      }
    }
    log('PASS product menu clicks');
    stage = 'About navigation and search';
    await checkAbout(page, base);
    log('PASS About research topics and team search');
    stage = 'interactive mountain';
    await checkTerrain(page, base);
    log('PASS mountain rotation and keyboard reset');
    stage = 'native page transitions';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(base + 'products.html');
    await page.locator('a.product-card').last().click();
    await page.waitForURL(base + 'products/pneumonia/');
    assert.equal(await page.locator('main.arriving').count(), 0);
    await page.goBack();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('a.product-card').first().click();
    await page.waitForURL(base + 'products/dengue/');
    await page.locator('h1').waitFor();
    assert.equal(await page.locator('.loading-view').count(), 0);
    await page.goBack();
    assert.equal(await page.locator('main.arriving').count(), 0);
    log('PASS product navigation, back and reduced motion');
    stage = 'reading position';
    await checkReadingPosition(page, base);
    log('PASS stable labels at the viewport edge');
    stage = 'scroll replay';
    await checkScrollReplay(page, base);
    log('PASS scroll replay and reduced motion');
    stage = 'mobile navigation';
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [index, dest] of destinations.entries()) {
      await page.goto(base + 'products/dengue/');
      await page.locator('.nav-toggle').click();
      await page.locator('nav.nav-links a').nth(index).click();
      await page.waitForURL(base + dest);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    log('PASS mobile navigation and keyboard controls');
    stage = 'publication links';
    await checkPublications(page, base);
    await checkStudy(page, base, dir);
    log('PASS administrative directory, cascading filters and input reset');
    await checkPublicationFilters(page, base);
    const fallback = await browser.newPage({ javaScriptEnabled: false });
    try {
      await checkPublications(fallback, base);
    } finally {
      await fallback.close();
    }
    log('PASS publication fragments and link names with and without JavaScript');
    await page.setViewportSize({ width: 1440, height: 900 });
    stage = 'Vector-Web and browser errors';
    await checkMap(page, base);
    assert.deepEqual(await page.evaluate(() => window.policyErrors), [], 'Map policy violation');
    log('PASS page policies and map resources');
    stage = 'Leaflet integrity and offline handling';
    await checkMapFallback(page, base);
    log('PASS Leaflet integrity and map fallback');
    assert.deepEqual(errors, [], 'Page and network errors: ' + errors.join(', '));
    log('PASS Vector-Web demo, filters and reset');
    for (const message of warnings) log('KNOWN / REVIEW: ' + message);
    log('PASS mandatory checks. External services and scientific validity are outside this test.');
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, 'site=' + dir + '\n');
      keep = true;
    }
  } catch (error) {
    const artifacts = join(import.meta.dirname, 'artifacts');
    mkdirSync(artifacts, { recursive: true });
    // A public runner should not copy page data or screenshots into diagnostics.
    const publicRun = process.env.GITHUB_ACTIONS === 'true';
    log('FAIL ' + (publicRun ? stage + '. Reproduce locally for details.' : error.message));
    writeFileSync(join(artifacts, 'failure.txt'), report.join('\n'));
    if (publicRun) {
      process.exitCode = 1;
      return;
    }
    if (page) await page.screenshot({ path: join(artifacts, 'failure.png') }).catch(() => {});
    throw error;
  } finally {
    server.close();
    await browser?.close();
    // Only remove the private directory created by mkdtemp for this run.
    if (!keep) rmSync(dir, { recursive: true, force: true });
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        '### Website QA\n\n' + report.map(s => '    ' + s).join('\n') + '\n');
    }
  }
}

await run();
