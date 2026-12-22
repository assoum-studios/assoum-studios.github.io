#!/usr/bin/env node
/*
 * Assoum Studios website builder.
 *
 *   node build.js
 *
 * Reads data/games.json and writes:
 *   index.html, games/<slug>/index.html, privacy/index.html, 404.html,
 *   sitemap.xml, robots.txt, site.webmanifest
 * and optimised images in assets/games/<slug>/web/ (needs `npm install` once, for sharp).
 *
 * Never touches app-ads.txt or the existing /<gamename>/privacy pages.
 */

// The ONE place the site address lives. To move to your own domain:
// change this, run `node build.js`, add a CNAME file, set up DNS.
const SITE_URL = "https://assoumstudios.com";

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const STUDIO_EMAIL = 'info@assoumstudios.com';
const PLAY_DEV_URL = 'https://play.google.com/store/apps/dev?id=8708767063075841590';
const GITHUB_URL = 'https://github.com/assoum-studios';
const WEB3FORMS_KEY = '66e92680-6b27-439b-aaa9-e719e214fff3'; // public by design (Web3Forms)

const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/games.json'), 'utf8'));
const GAMES = data.games;

/* ---------- helpers ---------- */
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = p => SITE_URL.replace(/\/$/, '') + '/' + p.replace(/^\//, '');
const write = (rel, content) => {
  const f = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content);
  console.log('  wrote', rel);
};
const hashOf = rel => crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex').slice(0, 8);
const V = { css: hashOf('assets/css/site.css'), js: hashOf('assets/js/site.js') };
// privacyUrl may be a full URL or a path on this site ("/kanso/privacy-policy.html")
const link = (url, base) => /^https?:\/\//.test(url) ? url : base + url.replace(/^\//, '');
const statusLabel = { live: 'Live on Google Play', soon: 'Coming soon' };
const today = new Date().toISOString().slice(0, 10);

/* ---------- validation ---------- */
const REQUIRED = ['slug', 'name', 'genre', 'status', 'color', 'short', 'description', 'features', 'icon', 'screenshots', 'playUrl', 'privacyUrl'];
for (const g of GAMES) {
  for (const k of REQUIRED) if (!(k in g)) throw new Error(`games.json: "${g.slug || g.name}" is missing "${k}"`);
  if (!/^[a-z0-9-]+$/.test(g.slug)) throw new Error(`games.json: bad slug "${g.slug}" (use lowercase letters, numbers, dashes)`);
  if (!['live', 'soon'].includes(g.status)) throw new Error(`games.json: "${g.slug}" status must be "live" or "soon"`);
  if (g.status === 'live' && !g.playUrl) throw new Error(`games.json: "${g.slug}" is live but has no playUrl`);
  if (g.features.length < 1 || g.features.length > 5) console.warn(`  note: "${g.slug}" has ${g.features.length} features (3-5 recommended)`);
  for (const f of [g.icon, ...g.screenshots, g.feature].filter(Boolean))
    if (!fs.existsSync(path.join(ROOT, f))) throw new Error(`games.json: "${g.slug}" file not found: ${f}`);
}

/* ---------- images ---------- */
async function images() {
  let sharp;
  try { sharp = require('sharp'); } catch (e) { sharp = null; }
  for (const g of GAMES) {
    const out = `assets/games/${g.slug}/web`;
    const outAbs = path.join(ROOT, out);
    fs.mkdirSync(outAbs, { recursive: true });
    const manifestFile = path.join(outAbs, 'images.json');
    const sources = [g.icon, ...g.screenshots, g.feature || ''].join('|');
    const srcTime = Math.max(...[g.icon, ...g.screenshots, g.feature].filter(Boolean).map(f => fs.statSync(path.join(ROOT, f)).mtimeMs));
    let man = null;
    if (fs.existsSync(manifestFile)) {
      man = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
      if (man.sources !== sources || fs.statSync(manifestFile).mtimeMs < srcTime) man = null;
    }
    if (!man) {
      if (!sharp) throw new Error('Images for "' + g.slug + '" need (re)building. Run `npm install` once, then `node build.js` again.');
      console.log('  optimising images for', g.slug);
      man = { sources, icon: {}, shots: [] };
      for (const s of [128, 256, 512]) {
        await sharp(path.join(ROOT, g.icon)).resize(s, s, { fit: 'cover' }).webp({ quality: 86 }).toFile(path.join(outAbs, `icon-${s}.webp`));
        man.icon[s] = `${out}/icon-${s}.webp`;
      }
      await sharp(path.join(ROOT, g.icon)).resize(512, 512).png().toFile(path.join(outAbs, 'icon-512.png'));
      let i = 1;
      for (const s of g.screenshots) {
        const meta = await sharp(path.join(ROOT, s)).metadata();
        const n = String(i).padStart(2, '0');
        const small = `${out}/shot-${n}-480.webp`, full = `${out}/shot-${n}-full.webp`;
        await sharp(path.join(ROOT, s)).resize({ width: 480 }).webp({ quality: 80 }).toFile(path.join(ROOT, small));
        await sharp(path.join(ROOT, s)).resize({ width: Math.min(meta.width, 1080), withoutEnlargement: true }).webp({ quality: 82 }).toFile(path.join(ROOT, full));
        man.shots.push({ small, full, w: meta.width, h: meta.height, sh: Math.round(480 * meta.height / meta.width) });
        i++;
      }
      // 1200x630 share image: the store feature graphic if there is one, otherwise the icon on the game colour
      const og = path.join(outAbs, 'og.jpg');
      if (g.feature) {
        await sharp(path.join(ROOT, g.feature)).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 84, mozjpeg: true }).toFile(og);
      } else {
        const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><radialGradient id="r" cx="35%" cy="35%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="630" fill="${g.color}"/><rect width="1200" height="630" fill="url(#r)"/><circle cx="1110" cy="610" r="220" fill="#fff" fill-opacity=".08"/></svg>`);
        const mask = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" rx="92" fill="#fff"/></svg>');
        const icon = await sharp(path.join(ROOT, g.icon)).resize(400, 400).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
        await sharp(bg).composite([{ input: icon, left: 400, top: 115 }]).jpeg({ quality: 86, mozjpeg: true }).toFile(og);
      }
      man.og = `${out}/og.jpg`;
      fs.writeFileSync(manifestFile, JSON.stringify(man, null, 2));
    }
    g.img = man;
    const first = man.shots[0];
    g.ar = first ? `${first.w}/${first.h}` : '9/16';
  }
}

/* ---------- small SVG libraries ---------- */
const PLAY_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 2.5 14.2 12 4 21.5c-.4-.2-.7-.7-.7-1.2V3.7c0-.5.3-1 .7-1.2Zm11.3 10.6 2.5 2.4-11 6.2 8.5-8.6Zm0-2.2L6.8 2.3l11 6.2-2.5 2.4Zm3.8-1.6 2.6 1.5c.8.5.8 1.9 0 2.4l-2.6 1.5-2.7-2.7 2.7-2.7Z"/></svg>';
const GH_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.7.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5Z"/></svg>';

// feature icons: 24x24, drawn with currentColor
const FI = {
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/><circle cx="12" cy="15" r="1.6" fill="currentColor" stroke="none"/>',
  transfer: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 20h8M10 17h4"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/>',
  mask: '<path d="M3 8c3-1.5 6-1.5 9 0 3-1.5 6-1.5 9 0 0 5-2 8-5 8-2 0-3-2-4-2s-2 2-4 2c-3 0-5-3-5-8Z"/><path d="M7 11h2M15 11h2"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 13V9M9 2h6M19 5l-1.5 1.5"/>',
  cards: '<rect x="3" y="6" width="10" height="14" rx="2" transform="rotate(-10 8 13)"/><rect x="11" y="4" width="10" height="14" rx="2" transform="rotate(8 16 11)"/>',
  people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.3c3 .2 5.5 2.5 5.5 5.7"/>',
  coin: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
  hammer: '<path d="M14 4l6 6-3 3-6-6Z"/><path d="M12.5 8.5 4 17l3 3 8.5-8.5"/>',
  grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><path d="M17.25 14v6.5M14 17.25h6.5"/>',
  leaf: '<path d="M5 19C5 10 10 5 20 4c-1 10-6 15-15 15Z"/><path d="M5 19l8-8"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"/><path d="M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7Z"/>',
  star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7Z"/>'
};
const featIcon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FI[n] || FI.star}</svg>`;

const PROMISES = [
  ['Free to play', 'Every game is free to download and free to play.', '<circle cx="38" cy="38" r="32" fill="#66BF74"/><path d="M24 39l10 10 19-21" stroke="#17163a" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'],
  ['Fair ads', 'Ads never get in the way, and one small purchase removes them for good.', '<rect x="8" y="14" width="60" height="44" rx="12" fill="#8b8be0"/><path d="M26 48l8-22h4l8 22M29 40h14" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="58" cy="58" r="14" fill="#ffd36b"/><path d="M52 58h12" stroke="#17163a" stroke-width="4" stroke-linecap="round"/>'],
  ['Smooth on any phone', 'Built to run beautifully on budget phones too.', '<rect x="18" y="4" width="40" height="68" rx="10" fill="#f29a2e"/><rect x="23" y="12" width="30" height="48" rx="4" fill="#17163a"/><path d="M28 44l7-8 6 5 7-10" stroke="#66BF74" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'],
  ['Always improving', 'We listen to players and keep updating our games.', '<path d="M38 8a30 30 0 1 1-28 19" stroke="#e07a8e" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M4 12l8 18 17-8" fill="#e07a8e"/><path d="M38 24v15l10 6" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>']];
const STEPS = [
  ['Spark', 'We study what players love right now and pick an idea with a twist worth sharing.', '<circle cx="36" cy="30" r="20" fill="#ffd36b"/><rect x="28" y="52" width="16" height="10" rx="3" fill="#5555A6"/><path d="M36 2v6M10 30H4M68 30h-6M16 10l4 4M56 10l-4 4" stroke="#ffd36b" stroke-width="4" stroke-linecap="round"/>'],
  ['Brand', 'A name, a logo and a colour world, so every game feels like its own product.', '<rect x="6" y="6" width="28" height="28" rx="8" fill="#66BF74"/><circle cx="52" cy="20" r="14" fill="#5555A6"/><path d="M20 66 36 40l16 26Z" fill="#e07a8e"/>'],
  ['Build', 'Our team adds premium animation, an animated intro, a tutorial and smooth play on budget phones.', '<rect x="16" y="4" width="40" height="64" rx="9" fill="#17163a"/><rect x="21" y="12" width="30" height="44" rx="4" fill="#66BF74"/><path d="M30 26l12 8-12 8Z" fill="#fff"/>'],
  ['Play', 'Our testers put every game through its paces, we polish it, and it ships to Google Play.', '<circle cx="36" cy="36" r="30" fill="#5555A6"/><path d="M28 22l20 14-20 14Z" fill="#fff"/><circle cx="60" cy="12" r="7" fill="#66BF74"/>']];

/* ---------- shared page parts ---------- */
function head({ base, title, desc, canonical, ogImage, ogW = 1200, ogH = 630, ogAlt, type = 'website', noindex = false, jsonld = null, preload = '' }) {
  return `<!DOCTYPE html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta name="theme-color" content="#17163a">
<meta name="color-scheme" content="light dark">
<script>document.documentElement.className='js'</script>
<link rel="preload" href="${base}assets/fonts/unbounded-latin-900-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${base}assets/fonts/lexend-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
${preload}<link rel="stylesheet" href="${base}assets/css/site.css?v=${V.css}">
<link rel="icon" href="${base}favicon.ico" sizes="48x48">
<link rel="icon" href="${base}favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="${base}favicon-48.png" type="image/png" sizes="48x48">
<link rel="icon" href="${base}favicon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="${base}apple-touch-icon.png">
<link rel="manifest" href="${base}site.webmanifest">
<meta property="og:type" content="${type}">
<meta property="og:site_name" content="Assoum Studios">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
${canonical ? `<meta property="og:url" content="${canonical}">\n` : ''}<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="${ogW}">
<meta property="og:image:height" content="${ogH}">
<meta property="og:image:alt" content="${esc(ogAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${ogImage}">
<meta name="twitter:image:alt" content="${esc(ogAlt)}">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>\n` : ''}</head>`;
}

function topnav(home) {
  // home: prefix to reach homepage sections ('' on the homepage itself)
  return `<a class="skip" href="#main">Skip to content</a>
<nav class="topnav" aria-label="Main">
  <a class="brand" href="${home || './'}${home ? '' : '#top'}"><img src="${home}assets/brand/logo-mark.webp" width="73" height="26" alt="Assoum Studios home"><span>Assoum Studios</span></a>
  <ul><li><a href="${home}#games">Games</a></li><li><a href="${home}#why">Why play</a></li><li><a href="${home}#how">How we build</a></li><li><a class="cta" href="${home}#contact">Say hello</a></li></ul>
</nav>`;
}

function footer(base, home) {
  return `<footer class="foot">
  <div class="wrap">
    <img class="flogo" src="${base}assets/brand/logo-light.webp" width="180" height="126" alt="Assoum Studios" loading="lazy">
    <nav aria-label="Footer"><ul><li><a href="${home}#games">Games</a></li><li><a href="${home}#why">Why play</a></li><li><a href="${home}#how">How we build</a></li><li><a href="${home}#contact">Contact</a></li><li><a href="${base}privacy/">Privacy policies</a></li><li><a href="${base}app-ads.txt">app-ads.txt</a></li><li><a href="${PLAY_DEV_URL}">Google Play</a></li></ul></nav>
  </div>
  <small>© <span id="yr">${new Date().getFullYear()}</span> Assoum Studios · Made in Lebanon</small>
</footer>`;
}

const scripts = base => `<script src="${base}assets/js/site.js?v=${V.js}" defer></script>`;

function card(g, base, hrefBase) {
  const shot = g.img.shots[0];
  return `<a class="card reveal" href="${hrefBase}${g.slug}/" data-s="${g.status}" style="--c:${g.color};--ar:${g.ar}">
  <span class="tag ${g.status}">${statusLabel[g.status]}</span>
  <div class="art" aria-hidden="true"><div class="art-in">
    <img class="art-icon" src="${base}${g.img.icon[256]}" width="256" height="256" alt="" loading="lazy" decoding="async">
    ${shot ? `<div class="art-shot"><img src="${base}${shot.small}" width="480" height="${shot.sh}" alt="" loading="lazy" decoding="async"></div>` : ''}
  </div></div>
  <div class="body"><div class="genre">${esc(g.genre)}</div><h3>${esc(g.name)}</h3><p>${esc(g.short)}</p><span class="more">View game →</span></div>
  <div class="glare"></div>
</a>`;
}

/* ---------- homepage ---------- */
function homePage() {
  const base = '';
  const desc = 'Assoum Studios is an independent mobile game studio from Lebanon. We make bright, snackable games for Android: sports sims, party games, cozy puzzles and tycoons.';
  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': abs('#org'), name: 'Assoum Studios', url: abs('/'), logo: abs('assets/brand/icon-512.png'), email: STUDIO_EMAIL,
        address: { '@type': 'PostalAddress', addressCountry: 'LB' }, sameAs: [PLAY_DEV_URL, GITHUB_URL] },
      { '@type': 'WebSite', '@id': abs('#website'), name: 'Assoum Studios', alternateName: ['Assoum'], url: abs('/'), publisher: { '@id': abs('#org') } }
    ]
  };
  const names = GAMES.map(g => `<span>${esc(g.name)}</span>`).join('');
  return `${head({ base, title: 'Assoum Studios | Mobile games made to be played', desc, canonical: abs('/'), ogImage: abs('assets/brand/og-image.png'), ogAlt: 'Assoum Studios logo on a deep indigo background', jsonld,
    preload: `<link rel="preload" href="assets/brand/logo-mark.webp" as="image" type="image/webp" fetchpriority="high">\n` })}
<body>
<div class="boot" id="boot" aria-hidden="true"><div style="display:grid;justify-items:center"><img src="assets/brand/logo-mark.webp" width="560" height="200" alt="" fetchpriority="high"><div class="bar"><i></i></div></div></div>
${topnav('')}
<main id="main">

<header class="hero" id="top">
  <div id="toks" aria-hidden="true"></div>
  <div class="wrap">
    <div>
      <h1 id="h1"><span class="w">Made</span> <span class="w">to</span> <span class="w">be</span><br><span class="w g">played.</span></h1>
      <p>Assoum Studios is an independent mobile game studio from Lebanon. We make bright, snackable games for Android: sports sims, party games, cozy puzzles and tycoons.</p>
      <div class="btns"><a class="btn b1" href="#games">See our games →</a><a class="btn b2" href="#contact">Work with us</a></div>
    </div>
    <div class="stage" aria-hidden="true">
      <div class="ring"></div><div class="ring r2"></div>
      <div class="mark" id="mark"><img src="assets/brand/logo-mark.webp" width="560" height="200" alt=""><div class="shadow"></div></div>
    </div>
  </div>
  <div class="hint" aria-hidden="true"><i></i>Click anywhere for confetti · scroll to play</div>
</header>

<div class="marq-wrap" aria-hidden="true"><div class="marq"><div class="t">${names}${names}${names}${names}</div></div></div>

<section class="band games" id="games" aria-labelledby="games-h">
  <div class="wrap">
    <div class="ghead reveal">
      <div><h2 id="games-h">Our games</h2><p>Every Assoum game is built to feel premium and run smoothly on any phone, from the first animated logo to the last level.</p></div>
      <div class="tabs" role="group" aria-label="Filter games" id="tabs">
        <button type="button" aria-pressed="true" data-f="all">All</button><button type="button" aria-pressed="false" data-f="live">Live</button><button type="button" aria-pressed="false" data-f="soon">Coming soon</button>
      </div>
    </div>
    <p class="sr-only" id="grid-status" aria-live="polite"></p>
    <div class="grid" id="grid">
${GAMES.map(g => card(g, base, 'games/')).join('\n')}
    </div>
  </div>
</section>

<section class="band why" id="why" aria-labelledby="why-h">
  <div class="wrap">
    <div class="top reveal"><h2 id="why-h">Why play our games</h2><p>Four promises we keep in every game we ship.</p></div>
    <div class="prom">
${PROMISES.map(([h, p, s], i) => `      <div class="pc reveal" style="transition-delay:${(i * .08).toFixed(2)}s"><svg viewBox="0 0 76 76" aria-hidden="true">${s}</svg><h3>${h}</h3><p>${p}</p></div>`).join('\n')}
    </div>
    <div class="certs reveal" aria-label="Certifications">
      <span class="ct">Certified</span>
      <a class="cert" href="https://skillshop.credential.net/d732c1ff-04c6-4750-a4a0-7d1c8857954b" target="_blank" rel="noopener"><img src="assets/brand/certs/google-ads-apps.webp" width="56" height="56" alt="" loading="lazy"><span><b>Google Ads Apps</b><small>Google Skillshop · 2026</small></span></a>
      <!-- TODO: add when the credential link arrives:
      <a class="cert" href="CREDENTIAL_URL" target="_blank" rel="noopener"><img src="assets/brand/certs/google-play-store-listing.webp" width="56" height="56" alt="" loading="lazy"><span><b>Google Play Store Listing</b><small>Google Play Academy · 2026</small></span></a>
      -->
    </div>
  </div>
</section>

<section class="band how" id="how" aria-labelledby="how-h">
  <div class="wrap">
    <h2 class="reveal" id="how-h">How a game is born</h2>
    <p class="sub reveal">From a spark to the Play Store, every game we make follows the same four beats.</p>
    <ol class="steps">
${STEPS.map(([h, p, s], i) => `      <li class="step reveal" style="transition-delay:${(i * .08).toFixed(2)}s"><svg viewBox="0 0 72 72" aria-hidden="true">${s}</svg><h3>${h}</h3><p>${p}</p></li>`).join('\n')}
    </ol>
  </div>
</section>

<section class="band contact" id="contact" aria-labelledby="contact-h">
  <div class="orb" style="width:360px;height:360px;background:var(--p);left:-80px;top:10%" aria-hidden="true"></div>
  <div class="orb" style="width:300px;height:300px;background:var(--gd);right:-60px;bottom:0;animation-delay:-6s" aria-hidden="true"></div>
  <div class="wrap" style="position:relative">
    <h2 class="reveal" id="contact-h">Let's make<br><span class="g">something fun.</span></h2>
    <p class="lead reveal">Publishers, partners, players with feedback, or anyone with a game idea: our inbox is open.</p>
    <form class="cform reveal" id="cf" action="https://api.web3forms.com/submit" method="POST" novalidate>
      <input type="hidden" name="access_key" value="${WEB3FORMS_KEY}">
      <div><label for="f-name">Name</label><input id="f-name" name="name" autocomplete="name" required aria-describedby="f-name-err"><div class="err" id="f-name-err"></div></div>
      <div><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required aria-describedby="f-email-err"><div class="err" id="f-email-err"></div></div>
      <div class="full"><label for="f-topic">Topic</label><select id="f-topic" name="topic"><option>Publishing</option><option>Partnership</option><option>Player feedback</option><option>Other</option></select></div>
      <div class="full"><label for="f-msg">Message</label><textarea id="f-msg" name="message" required minlength="10" aria-describedby="f-msg-err"></textarea><div class="err" id="f-msg-err"></div></div>
      <div class="hp" aria-hidden="true"><label>Leave this box empty <input type="checkbox" name="botcheck" tabindex="-1" autocomplete="off"></label></div>
      <div class="full row"><p class="note">Messages go straight to our inbox.</p><button class="btn b1" type="submit" id="send">Send message</button></div>
    </form>
    <div class="mail reveal"><a href="mailto:${STUDIO_EMAIL}">${STUDIO_EMAIL}</a><button class="btn b1" id="copy" type="button" style="min-height:46px">Copy</button></div>
    <div class="links reveal">
      <a href="${PLAY_DEV_URL}">${PLAY_SVG}Google Play</a>
      <a href="${GITHUB_URL}">${GH_SVG}GitHub</a>
    </div>
  </div>
</section>

</main>
${footer(base, '')}
<div class="toast" id="toast" role="status" aria-live="polite">Email copied!</div>
${scripts(base)}
</body>
</html>
`;
}

/* ---------- game page ---------- */
function gamePage(g) {
  const base = '../../', home = '../../';
  const others = GAMES.filter(o => o.slug !== g.slug);
  const url = abs(`games/${g.slug}/`);
  const n = g.img.shots.length;
  const title = `${g.name}: ${g.genre.replace(' · ', ' ')} game for Android | Assoum Studios`;
  const desc = `${g.short} ${g.status === 'live' ? 'Free on Google Play.' : 'Coming soon to Google Play.'} By Assoum Studios.`;
  const app = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: g.name, applicationCategory: 'GameApplication',
    operatingSystem: 'Android', description: g.description, url, image: abs(g.img.icon[512].replace('.webp', '.png')),
    screenshot: g.img.shots.map(s => abs(s.full)), author: { '@type': 'Organization', name: 'Assoum Studios', url: abs('/') }
  };
  if (g.status === 'live') { app.downloadUrl = g.playUrl; app.offers = { '@type': 'Offer', price: '0', priceCurrency: 'USD' }; }
  const cta = g.status === 'live'
    ? `<a class="play" href="${esc(g.playUrl)}">${PLAY_SVG}<span><small>Get it on</small>Google Play</span></a>`
    : `<span class="soonpill">Coming soon to Google Play</span>`;
  const priv = g.privacyUrl ? `<a class="plink" href="${esc(link(g.privacyUrl, base))}">Privacy policy</a>` : `<span class="plink">Privacy policy coming soon</span>`;
  return `${head({ base, title, desc, canonical: url, ogImage: abs(g.img.og), ogAlt: `${g.name} by Assoum Studios`, jsonld: app,
    preload: `<link rel="preload" href="${base}${g.img.icon[512]}" as="image" type="image/webp" fetchpriority="high">\n` })}
<body>
${topnav(home)}
<main id="main" style="--c:${g.color};--ar:${g.ar}">
<section class="gp-hero" aria-labelledby="game-h">
  <div class="wrap gp-in">
    <div class="gp-icon"><img src="${base}${g.img.icon[512]}" width="250" height="250" alt="${esc(g.name)} app icon" fetchpriority="high"></div>
    <div>
      <a class="back" href="${home}#games">← All games</a>
      <div class="gp-tags"><span class="tag ${g.status}">${statusLabel[g.status]}</span><span class="gtag">${esc(g.genre)}</span></div>
      <h1 id="game-h">${esc(g.name)}</h1>
      <p>${esc(g.description)}</p>
      <div class="gp-cta">${cta}
      ${priv}</div>
    </div>
  </div>
</section>
${n ? `
<section class="band gp-shots" aria-labelledby="shots-h">
  <div class="wrap">
    <div class="sh-head reveal"><h2 id="shots-h">Screenshots</h2><div class="sh-nav"><button class="arr" type="button" data-d="-1" aria-controls="shots" aria-label="Previous screenshots">←</button><button class="arr" type="button" data-d="1" aria-controls="shots" aria-label="Next screenshots">→</button></div></div>
    <ul class="shots" id="shots" tabindex="0" aria-label="${esc(g.name)} screenshots. Scroll sideways or use the arrow keys.">
${g.img.shots.map((s, i) => `      <li><button class="shot" type="button" data-full="${base}${s.full}"><img src="${base}${s.small}" width="480" height="${s.sh}" alt="${esc(g.name)} screenshot ${i + 1} of ${n}" loading="lazy" decoding="async"></button></li>`).join('\n')}
    </ul>
  </div>
</section>` : ''}

<section class="band gp-feat" aria-labelledby="feat-h">
  <div class="wrap">
    <h2 class="reveal" id="feat-h">Features</h2>
    <ul class="feats">
${g.features.map((f, i) => `      <li class="ft reveal" style="transition-delay:${(i * .07).toFixed(2)}s"><span class="fi">${featIcon(f.icon)}</span><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p></li>`).join('\n')}
    </ul>
  </div>
</section>

<section class="band gp-more" aria-labelledby="more-h">
  <div class="wrap">
    <div class="ghead reveal"><h2 id="more-h">More from Assoum</h2><a class="btn b2 dark" href="${home}#games">All games</a></div>
    <div class="grid">
${others.map(o => card(o, base, '../')).join('\n')}
    </div>
  </div>
</section>
</main>
${footer(base, home)}
<div class="lb" id="lb" hidden role="dialog" aria-modal="true" aria-label="${esc(g.name)} screenshot viewer"><figure class="lbs" style="--ar:${g.ar}"><img id="lbimg" alt=""></figure><p class="lbc" id="lbc" aria-live="polite"></p><button class="lbb" id="lbx" type="button" aria-label="Close">✕</button><button class="lbb" id="lbp" type="button" aria-label="Previous screenshot">←</button><button class="lbb" id="lbn" type="button" aria-label="Next screenshot">→</button></div>
${scripts(base)}
</body>
</html>
`;
}

/* ---------- privacy list ---------- */
function privacyPage() {
  const base = '../', home = '../';
  const desc = 'Privacy policies for every Assoum Studios game: FootLife, The Missing Piece, Groupoly, Wedding Hall Tycoon and Kanso.'
    .replace('FootLife, The Missing Piece, Groupoly, Wedding Hall Tycoon and Kanso', GAMES.map(g => g.name).join(', ').replace(/, ([^,]*)$/, ' and $1'));
  return `${head({ base, title: 'Privacy policies | Assoum Studios', desc, canonical: abs('privacy/'), ogImage: abs('assets/brand/og-image.png'), ogAlt: 'Assoum Studios logo on a deep indigo background' })}
<body>
${topnav(home)}
<main id="main">
<section class="gp-hero pv-hero" aria-labelledby="pv-h"><div class="wrap"><a class="back" href="${home}">← Home</a><h1 id="pv-h">Privacy policies</h1><p>Every Assoum game has its own privacy policy. Pick a game to read how it handles your data.</p></div></section>
<section class="band"><div class="wrap">
  <ul class="pv-list">
${GAMES.map((g, i) => g.privacyUrl
    ? `    <li class="reveal" style="transition-delay:${(i * .05).toFixed(2)}s"><a class="pv" style="--c:${g.color}" href="${esc(link(g.privacyUrl, base))}"><span class="pv-i"><img src="${base}${g.img.icon[128]}" width="72" height="72" alt="" loading="lazy"></span><span><b>${esc(g.name)}</b><small>${esc(g.genre)}</small></span><span class="pv-go" aria-hidden="true">Read policy →</span></a></li>`
    : `    <li class="reveal"><div class="pv" style="--c:${g.color}"><span class="pv-i"><img src="${base}${g.img.icon[128]}" width="72" height="72" alt="" loading="lazy"></span><span><b>${esc(g.name)}</b><small>Privacy policy coming soon</small></span></div></li>`).join('\n')}
  </ul>
  <p class="pv-note">Questions about your data? Email us at <a href="mailto:${STUDIO_EMAIL}">${STUDIO_EMAIL}</a>.</p>
</div></section>
</main>
${footer(base, home)}
${scripts(base)}
</body>
</html>
`;
}

/* ---------- 404 (served at any depth, so it uses root-relative paths) ---------- */
function notFoundPage() {
  const base = '/', home = '/';
  return `${head({ base, title: 'Page not found | Assoum Studios', desc: 'This page does not exist. Head back to the Assoum Studios homepage to see our games.', canonical: '', ogImage: abs('assets/brand/og-image.png'), ogAlt: 'Assoum Studios logo', noindex: true })}
<body>
${topnav(home)}
<main id="main">
<section class="nf" aria-labelledby="nf-h">
  <div>
    <img class="piece" src="/assets/brand/logo-mark.webp" width="150" height="54" alt="">
    <p class="code" aria-hidden="true">404</p>
    <h1 id="nf-h">This level doesn't exist.</h1>
    <p>The link may be old or mistyped. Our games are one click away.</p>
    <div class="btns"><a class="btn b1" href="/">Go to the homepage</a><a class="btn b2" href="/#games">See our games</a></div>
  </div>
</section>
</main>
${footer(base, home)}
${scripts(base)}
</body>
</html>
`;
}

/* ---------- sitemap, robots, manifest ---------- */
const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...GAMES.map(g => `games/${g.slug}/`), 'privacy/'].map(p => `  <url><loc>${abs(p)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`;
const robots = () => `User-agent: *
Allow: /

Sitemap: ${abs('sitemap.xml')}
`;
const manifest = () => JSON.stringify({
  name: 'Assoum Studios', short_name: 'Assoum', start_url: '/', display: 'browser', background_color: '#17163a', theme_color: '#17163a',
  icons: [{ src: '/assets/brand/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/assets/brand/icon-512.png', sizes: '512x512', type: 'image/png' }]
}, null, 2) + '\n';

/* ---------- run ---------- */
(async () => {
  console.log('Building Assoum Studios site for', SITE_URL);
  await images();
  write('index.html', homePage());
  for (const g of GAMES) write(`games/${g.slug}/index.html`, gamePage(g));
  write('privacy/index.html', privacyPage());
  write('404.html', notFoundPage());
  write('sitemap.xml', sitemap());
  write('robots.txt', robots());
  write('site.webmanifest', manifest());
  console.log('Done.');
})().catch(e => { console.error('\nBuild failed:', e.message); process.exit(1); });
