#!/usr/bin/env node
/*
 * Full browser test of the site (Playwright + Chromium).
 *   node tools/test.js                      -> tests a local server it starts on :8080
 *   node tools/test.js https://assoum-studios.github.io   -> tests the live site
 * Screenshots go to $SHOTS_DIR (default: ./.test-shots, git-ignored).
 * Contact form requests are intercepted, so no email is sent.
 */
const { chromium, devices } = require('playwright');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LIVE = process.argv[2];
const BASE = (LIVE || 'http://127.0.0.1:8080').replace(/\/$/, '');
const SHOTS = process.env.SHOTS_DIR || path.join(ROOT, '.test-shots');
const WIDTHS = [360, 390, 768, 1280, 1920];
const games = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/games.json'), 'utf8')).games;
const PAGES = ['/', ...games.map(g => `/games/${g.slug}/`), '/privacy/', '/404.html'];
const PROTECTED = ['/app-ads.txt', '/hueway/privacy.html', '/kanso/privacy-policy.html', '/northpass/privacy.html', '/professor-ludus/privacy.html', '/shooly/privacy/', '/thekiosk/privacy.html'];

let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) { passes++; } else { fails++; console.log('  FAIL', msg); } };
fs.mkdirSync(SHOTS, { recursive: true });

function curlStatus(url) {
  try {
    return execFileSync('curl', ['-sS', '-o', '/dev/null', '-w', '%{http_code}', '-L', '--max-time', '25', '-A', 'Mozilla/5.0 (site link check)', url], { encoding: 'utf8' }).trim();
  } catch (e) { return 'ERR'; }
}

(async () => {
  let server;
  if (!LIVE) {
    server = spawn('python3', ['-m', 'http.server', '8080', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
    await new Promise(r => setTimeout(r, 800));
  }
  const browser = await chromium.launch();
  const links = new Map(); // href -> page it was found on

  /* 1. every page at every width: console errors, failed requests, no sideways scroll, screenshot */
  console.log('1. Pages x widths');
  for (const p of PAGES) for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w < 800 ? 844 : 900 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    pg.on('pageerror', e => errs.push(e.message));
    pg.on('requestfailed', r => errs.push('request failed ' + r.url()));
    pg.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE) && !r.url().endsWith('/404.html')) errs.push(r.status() + ' ' + r.url()); });
    const res = await pg.goto(BASE + p, { waitUntil: 'networkidle' });
    ok(res.status() === 200 || p === '/404.html', `${p} status ${res.status()}`);
    await pg.waitForTimeout(p === '/' ? 3000 : 600);
    await pg.evaluate(async () => { document.documentElement.style.scrollBehavior = 'auto'; for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } });
    await pg.waitForTimeout(900);
    const over = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    ok(over <= 0, `${p} @${w}px scrolls sideways by ${over}px`);
    const broken = await pg.evaluate(() => [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map(i => i.src));
    ok(!broken.length, `${p} @${w}px broken images ${broken}`);
    const hidden = await pg.evaluate(() => [...document.querySelectorAll('.reveal')].filter(e => e.offsetParent && getComputedStyle(e).opacity === '0').length);
    ok(!hidden, `${p} @${w}px ${hidden} reveal blocks still invisible after scrolling`);
    ok(!errs.length, `${p} @${w}px console/network errors: ${errs.join(' | ')}`);
    await pg.evaluate(() => scrollTo(0, 0)); await pg.waitForTimeout(300);
    await pg.screenshot({ path: path.join(SHOTS, `${p.replace(/\W+/g, '_') || 'home'}${w}.png`), fullPage: true });
    if (w === 1280) {
      for (const h of await pg.$$eval('a[href]', as => as.map(a => a.href))) if (!links.has(h)) links.set(h, p);
      const meta = await pg.evaluate(() => ({ t: document.title, d: document.querySelector('meta[name=description]')?.content, og: document.querySelector('meta[property="og:image"]')?.content, alts: [...document.images].filter(i => !i.hasAttribute('alt')).length, h1: document.querySelectorAll('h1').length }));
      ok(meta.t && meta.d && meta.og, `${p} missing title/description/og:image`);
      ok(meta.alts === 0, `${p} has ${meta.alts} images without alt`);
      ok(meta.h1 === 1, `${p} has ${meta.h1} h1 elements`);
    }
    await ctx.close();
  }
  const titles = new Set();
  for (const p of PAGES) { const ctx = await browser.newContext(); const pg = await ctx.newPage(); await pg.goto(BASE + p); titles.add(await pg.title()); await ctx.close(); }
  ok(titles.size === PAGES.length, 'page titles are not unique');

  /* 2. homepage interactions */
  console.log('2. Homepage: filters, cards, copy, hero, keyboard');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const pg = await ctx.newPage();
    await pg.goto(BASE + '/', { waitUntil: 'networkidle' }); await pg.waitForTimeout(3000);
    const count = () => pg.$$eval('#grid .card', cs => cs.filter(c => getComputedStyle(c).display !== 'none').length);
    ok(await count() === games.length, 'All tab should show every game');
    await pg.click('#tabs [data-f=live]'); ok(await count() === games.filter(g => g.status === 'live').length, 'Live tab count');
    ok(await pg.getAttribute('#tabs [data-f=live]', 'aria-pressed') === 'true', 'Live tab pressed state');
    await pg.click('#tabs [data-f=soon]'); ok(await count() === games.filter(g => g.status === 'soon').length, 'Coming soon tab count');
    await pg.click('#tabs [data-f=all]'); ok(await count() === games.length, 'back to All');
    for (const g of games) {
      await pg.goto(BASE + '/', { waitUntil: 'networkidle' }); await pg.waitForTimeout(2800);
      await pg.locator(`#grid .card[href="games/${g.slug}/"]`).click();
      await pg.waitForLoadState('networkidle');
      ok(pg.url() === `${BASE}/games/${g.slug}/`, `card ${g.slug} goes to ${pg.url()}`);
      ok((await pg.textContent('h1')).trim() === g.name, `card ${g.slug} page h1`);
    }
    await pg.goto(BASE + '/', { waitUntil: 'networkidle' }); await pg.waitForTimeout(2800);
    await pg.click('#copy'); await pg.waitForTimeout(500);
    ok(await pg.$eval('#toast', t => t.classList.contains('show')), 'copy shows toast');
    ok((await pg.evaluate(() => navigator.clipboard.readText())) === 'assoumstudios@gmail.com', 'copy puts email on clipboard');
    await pg.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); }); await pg.waitForTimeout(300);
    await pg.waitForTimeout(2600); await pg.mouse.click(200, 700); await pg.waitForTimeout(200);
    ok(await pg.$('#fx') !== null, 'hero click creates confetti canvas');
    await pg.goto(BASE + '/?k=1', { waitUntil: 'networkidle' }); await pg.waitForTimeout(2800);
    await pg.keyboard.press('Tab');
    ok(await pg.evaluate(() => document.activeElement.className) === 'skip', 'first Tab focuses skip link');
    for (const id of ['games', 'why', 'how', 'contact']) {
      await pg.click(`.topnav a[href="#${id}"]`); await pg.waitForTimeout(900);
      const top = await pg.$eval('#' + id, e => e.getBoundingClientRect().top);
      ok(Math.abs(top - 72) < 30, `nav link #${id} scrolls to section (top=${Math.round(top)})`);
    }
    await ctx.close();
  }

  /* 3. game page: gallery arrows, keys, swipe, lightbox */
  console.log('3. Game pages: gallery + lightbox');
  for (const g of games) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const pg = await ctx.newPage();
    await pg.goto(`${BASE}/games/${g.slug}/`, { waitUntil: 'networkidle' });
    const n = g.screenshots.length;
    ok(await pg.$$eval('#shots .shot', s => s.length) === n, `${g.slug} has ${n} screenshots`);
    const sl = () => pg.$eval('#shots', s => s.scrollLeft);
    ok(await pg.$eval('.arr[data-d="-1"]', b => b.disabled), `${g.slug} prev disabled at start`);
    await pg.click('.arr[data-d="1"]'); await pg.waitForTimeout(700);
    const a1 = await sl(); ok(a1 > 0, `${g.slug} next arrow scrolls`);
    await pg.click('.arr[data-d="-1"]'); await pg.waitForTimeout(700);
    ok(await sl() < a1, `${g.slug} prev arrow scrolls back`);
    await pg.focus('#shots'); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(700);
    ok(await sl() > 0, `${g.slug} ArrowRight scrolls gallery`);
    await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(700);
    await pg.locator('#shots .shot').nth(1).click(); await pg.waitForTimeout(400);
    ok(await pg.$eval('#lb', l => !l.hidden && l.classList.contains('on')), `${g.slug} lightbox opens`);
    ok((await pg.textContent('#lbc')) === `2 / ${n}`, `${g.slug} lightbox counter`);
    await pg.waitForFunction(() => document.querySelector('#lbimg').complete && document.querySelector('#lbimg').naturalWidth > 0);
    ok(await pg.$eval('#lbimg', i => i.naturalWidth >= 900), `${g.slug} lightbox shows full-size image`);
    ok(await pg.evaluate(() => document.activeElement.id) === 'lbx', `${g.slug} focus moves to close button`);
    await pg.click('#lbn'); ok((await pg.textContent('#lbc')) === `3 / ${n}`, `${g.slug} lightbox next`);
    await pg.keyboard.press('ArrowLeft'); ok((await pg.textContent('#lbc')) === `2 / ${n}`, `${g.slug} lightbox ArrowLeft`);
    await pg.click('#lbp'); await pg.click('#lbp'); ok((await pg.textContent('#lbc')) === `${n} / ${n}`, `${g.slug} lightbox wraps around`);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
    ok(await pg.$eval('#lb', l => l.hidden), `${g.slug} Esc closes lightbox`);
    ok(await pg.evaluate(() => document.activeElement.classList.contains('shot')), `${g.slug} focus returns to screenshot`);
    await pg.locator('#shots .shot').first().click(); await pg.waitForTimeout(300);
    await pg.click('#lbx'); await pg.waitForTimeout(400);
    ok(await pg.$eval('#lb', l => l.hidden), `${g.slug} close button closes lightbox`);
    await pg.locator('#shots .shot').first().click(); await pg.waitForTimeout(300);
    await pg.mouse.click(640, 18); await pg.waitForTimeout(400);
    ok(await pg.$eval('#lb', l => l.hidden), `${g.slug} backdrop click closes lightbox`);
    const play = await pg.$('a.play');
    if (g.status === 'live') ok(play && (await play.getAttribute('href')) === g.playUrl, `${g.slug} Google Play button`);
    else ok(!play && await pg.$('.soonpill'), `${g.slug} coming-soon pill`);
    ok(await pg.$$eval('.gp-more .card', c => c.length) === games.length - 1, `${g.slug} more games cards`);
    await ctx.close();
  }
  { // swipe the gallery on a touch phone
    const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    const pg = await ctx.newPage();
    await pg.goto(`${BASE}/games/${games[0].slug}/`, { waitUntil: 'networkidle' });
    await pg.$eval('#shots', s => s.scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300);
    const box = await pg.$eval('#shots', s => { const r = s.getBoundingClientRect(); return { x: r.left + r.width * .8, y: r.top + r.height / 2 }; });
    const cdp = await ctx.newCDPSession(pg);
    const ty = Math.round(box.y), tx = Math.round(box.x);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: tx, y: ty }] });
    for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx - i * 22, y: ty }] }); await pg.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pg.waitForTimeout(1200);
    ok(await pg.$eval('#shots', s => s.scrollLeft) > 50, 'touch swipe scrolls the gallery');
    await pg.locator('#shots .shot').first().tap(); await pg.waitForTimeout(400);
    await pg.evaluate(() => { // swipe left inside the lightbox
      const lb = document.querySelector('#lb'), T = (x) => new Touch({ identifier: 1, target: lb, clientX: x, clientY: 400 });
      lb.dispatchEvent(new TouchEvent('touchstart', { touches: [T(300)], changedTouches: [T(300)], bubbles: true }));
      lb.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [T(120)], bubbles: true }));
    });
    ok((await pg.textContent('#lbc')).startsWith('2 /'), 'swipe in lightbox goes to next screenshot');
    await ctx.close();
  }

  /* 4. contact form (requests intercepted: nothing is sent) */
  console.log('4. Contact form');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    let payload = null, mode = 'ok';
    await pg.route('https://api.web3forms.com/**', async r => {
      payload = JSON.parse(r.request().postData());
      await new Promise(x => setTimeout(x, 400));
      if (mode === 'ok') r.fulfill({ status: 200, contentType: 'application/json', body: '{"success":true,"message":"Email sent successfully!"}' });
      else r.fulfill({ status: 500, contentType: 'application/json', body: '{"success":false,"message":"Server error"}' });
    });
    const load = async () => { await pg.goto(BASE + '/?t=' + Date.now() + '#contact', { waitUntil: 'networkidle' }); await pg.waitForTimeout(2800); };
    await load();
    await pg.click('#send');
    ok(await pg.$$eval('.cform .err', e => e.filter(x => x.textContent).length) === 3, 'empty submit shows 3 errors');
    ok(await pg.evaluate(() => document.activeElement.id) === 'f-name', 'focus moves to first invalid field');
    ok(await pg.getAttribute('#f-email', 'aria-invalid') === 'true', 'aria-invalid set');
    ok(payload === null, 'invalid form is not sent');
    await pg.fill('#f-name', 'Test Person'); await pg.fill('#f-email', 'not-an-email'); await pg.fill('#f-msg', 'Hello there, this is a test.');
    await pg.click('#send');
    ok((await pg.textContent('#f-email-err')).includes('valid email'), 'bad email error');
    ok((await pg.textContent('#f-name-err')) === '', 'name error cleared');
    await pg.fill('#f-email', 'test@example.com');
    ok((await pg.textContent('#f-email-err')) === '', 'email error clears while typing');
    const sizes = await pg.$$eval('.cform input:not([type=hidden]):not([type=checkbox]), .cform select, .cform textarea, #send', es => es.map(e => e.getBoundingClientRect().height));
    ok(sizes.every(h => h >= 44), 'form controls are at least 44px tall');
    await pg.selectOption('#f-topic', 'Partnership');
    await pg.click('#send');
    await pg.waitForTimeout(100);
    ok((await pg.textContent('#send')).includes('Sending'), 'button shows loading state');
    ok(await pg.$eval('#send', b => b.disabled), 'button disabled while sending');
    await pg.waitForSelector('.done');
    ok((await pg.textContent('.done h3')) === 'Message sent!', 'success message');
    ok(payload && payload.access_key === 'f3f3724a-c8e8-4ad6-83e0-f17bdefb09cb' && payload.email === 'test@example.com' && payload.topic === 'Partnership' && payload.subject.includes('Partnership'), 'payload contents');
    await load(); mode = 'fail'; payload = null;
    await pg.fill('#f-name', 'Test Person'); await pg.fill('#f-email', 'test@example.com'); await pg.fill('#f-msg', 'Hello there, this is a test.');
    await pg.click('#send'); await pg.waitForSelector('.ferr');
    ok((await pg.textContent('.ferr')).includes('assoumstudios@gmail.com'), 'error message offers the email address');
    ok(!(await pg.$eval('#send', b => b.disabled)), 'button re-enabled after error');
    await load(); payload = null; mode = 'ok';
    await pg.fill('#f-name', 'Bot'); await pg.fill('#f-email', 'bot@example.com'); await pg.fill('#f-msg', 'Buy cheap stuff now please');
    await pg.$eval('input[name=botcheck]', c => c.checked = true);
    await pg.click('#send'); await pg.waitForTimeout(800);
    ok(payload === null, 'honeypot blocks the send');
    await ctx.close();
  }

  /* 5. reduced motion */
  console.log('5. Reduced motion');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto(BASE + '/', { waitUntil: 'networkidle' }); await pg.waitForTimeout(400);
    ok(await pg.$eval('#boot', b => b.classList.contains('gone')), 'boot screen skipped');
    ok(await pg.$eval('#h1 .w', w => getComputedStyle(w).opacity === '1'), 'headline visible immediately');
    ok(await pg.$eval('#mark', m => m.style.transform === ''), '3D logo does not track cursor');
    ok(await pg.$$eval('#toks .tok', t => t.length) === 0, 'floating shapes off');
    ok(!errs.length, 'no errors with reduced motion');
    await ctx.close();
  }

  /* 6. links */
  console.log('6. Links (' + links.size + ')');
  for (const [href, from] of links) {
    const u = new URL(href);
    if (u.protocol === 'mailto:') { ok(u.pathname === 'assoumstudios@gmail.com', 'mailto ' + href); continue; }
    let target = href.split('#')[0];
    if (!LIVE && target.startsWith(BASE + '/wedding-hall-tycoon/')) target = target.replace(BASE, 'https://assoum-studios.github.io'); // lives in another repo
    const st = curlStatus(target);
    const okStatus = st === '200' || (st === '403' && /play\.google|github\.com/.test(target)); // some sites refuse bots
    ok(okStatus, `link ${href} (on ${from}) -> ${st}`);
    if (u.hash && u.hash.length > 1 && target.startsWith(BASE)) {
      const ctx = await browser.newContext(); const pg = await ctx.newPage();
      await pg.goto(target); ok(await pg.$(u.hash) !== null, `anchor ${href} exists`); await ctx.close();
    }
  }

  /* 7. protected files still served */
  console.log('7. Protected files');
  for (const p of PROTECTED) ok(curlStatus(BASE + p) === '200', `protected ${p} loads`);
  const ads = execFileSync('curl', ['-sS', BASE + '/app-ads.txt'], { encoding: 'utf8' });
  ok(ads.includes('google.com, pub-9264992960554966, DIRECT, f08c47fec0942fa0'), 'app-ads.txt line present');
  for (const f of ['/sitemap.xml', '/robots.txt', '/favicon.ico', '/apple-touch-icon.png', '/assets/brand/og-image.png', '/site.webmanifest'])
    ok(curlStatus(BASE + f) === '200', `${f} loads`);
  if (LIVE) ok(curlStatus(BASE + '/no-such-page-xyz') === '404', 'unknown URL returns 404');

  await browser.close();
  if (server) server.kill();
  console.log(`\n${passes} passed, ${fails} failed. Screenshots in ${SHOTS}`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
