/* Assoum Studios: shared behaviour for every page. No trackers, no cookies. */
(() => {
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer:fine)').matches;

/* boot screen (homepage) */
const boot = $('#boot'), hero = $('.hero');
let started = false;
const start = () => {
  if (started) return; started = true;
  if (boot) boot.classList.add('gone');
  if (hero) setTimeout(() => hero.classList.add('on'), boot ? 250 : 0);
};
$$('#h1 .w').forEach((w, i) => w.style.transitionDelay = (.35 + i * .12) + 's');
if (!boot || RM) start();
else { addEventListener('load', () => setTimeout(start, 900)); setTimeout(start, 2600); }

/* nav turns solid on scroll */
const nav = $('.topnav');
const onS = () => nav && nav.classList.toggle('solid', scrollY > 40);
addEventListener('scroll', onS, { passive: true }); onS();

/* reveal on scroll */
if ('IntersectionObserver' in window && !RM) {
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; e.target.classList.add('in'); io.unobserve(e.target);
  }), { threshold: .12 });
  $$('.reveal').forEach(el => io.observe(el));
} else $$('.reveal').forEach(el => el.classList.add('in'));

/* 3D tilt + glare on game cards */
if (fine && !RM) $$('.card').forEach(c => {
  c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    c.style.transform = `perspective(900px) rotateY(${(x - .5) * 14}deg) rotateX(${(.5 - y) * 12}deg) translateY(-6px)`;
    c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%');
  });
  c.addEventListener('pointerleave', () => c.style.transform = '');
});

/* filter tabs */
const tabs = $('#tabs');
if (tabs) tabs.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('button', tabs).forEach(x => x.setAttribute('aria-pressed', x === b));
  const f = b.dataset.f; let shown = 0;
  $$('#grid .card').forEach(c => {
    const show = f === 'all' || c.dataset.s === f;
    c.classList.toggle('hide', !show);
    if (show) {
      c.classList.add('in');
      if (!RM) c.animate([{ opacity: 0, transform: 'scale(.9) translateY(20px)' }, { opacity: 1, transform: 'none' }],
        { duration: 450, delay: shown * 40, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' });
      shown++;
    }
  });
  const live = $('#grid-status'); if (live) live.textContent = shown + (shown === 1 ? ' game shown' : ' games shown');
});

/* confetti: one fixed canvas, drawn only while pieces are flying */
let cv, cx, P = [], fxRunning = false;
const cols = ['#66BF74', '#8b8be0', '#ffd36b', '#e07a8e', '#f29a2e', '#ffffff'];
function ensureCanvas() {
  if (cv) return;
  cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true');
  document.body.appendChild(cv); cx = cv.getContext('2d');
  const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); cv.width = innerWidth * d; cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
}
function burst(x, y, n = 46, power = 1) {
  if (RM) return;
  ensureCanvas();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (4 + Math.random() * 9) * power;
    P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, r: Math.random() * 6.28, vr: (Math.random() - .5) * .4, s: 6 + Math.random() * 9, c: cols[i % cols.length], k: i % 3, l: 1 });
  }
  if (!fxRunning) { fxRunning = true; requestAnimationFrame(stepFx); }
}
function stepFx() {
  cx.clearRect(0, 0, innerWidth, innerHeight);
  P = P.filter(p => p.l > 0 && p.y < innerHeight + 40);
  for (const p of P) {
    p.vy += .28; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr; p.l -= .011;
    cx.save(); cx.globalAlpha = Math.max(p.l, 0); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c;
    if (p.k === 0) { cx.beginPath(); cx.arc(0, 0, p.s / 2, 0, 7); cx.fill(); }
    else if (p.k === 1) cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
    else { cx.beginPath(); cx.moveTo(-p.s / 2, -p.s / 2); cx.lineTo(0, -p.s / 6); cx.lineTo(p.s / 2, -p.s / 2); cx.lineWidth = 3; cx.strokeStyle = p.c; cx.stroke(); }
    cx.restore();
  }
  if (P.length) requestAnimationFrame(stepFx); else { fxRunning = false; cx.clearRect(0, 0, innerWidth, innerHeight); }
}

/* hero: floating tokens with parallax + cursor-tracking 3D logo + click confetti */
if (hero) {
  hero.addEventListener('click', e => { if (e.target.closest('a,button')) return; burst(e.clientX, e.clientY); });
  const toks = $('#toks');
  if (toks && !RM) {
    const shapes = [
      '<svg width="64" height="64" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="14" fill="#66BF74"/><circle cx="22" cy="22" r="5" fill="#17163a"/><circle cx="42" cy="42" r="5" fill="#17163a"/><circle cx="32" cy="32" r="5" fill="#17163a"/></svg>',
      '<svg width="56" height="56" viewBox="0 0 56 56"><circle cx="28" cy="28" r="24" fill="#8b8be0"/></svg>',
      '<svg width="70" height="60" viewBox="0 0 70 60"><path d="M35 4 66 56H4Z" fill="#f29a2e" stroke-linejoin="round"/></svg>',
      '<svg width="80" height="44" viewBox="0 0 80 44"><rect width="80" height="44" rx="22" fill="#e07a8e"/><circle cx="20" cy="22" r="8" fill="#fff"/><circle cx="56" cy="16" r="5" fill="#fff"/><circle cx="64" cy="28" r="5" fill="#fff"/></svg>',
      '<svg width="50" height="50" viewBox="0 0 50 50"><path d="M25 2l6 16h17l-14 10 5 17-14-10-14 10 5-17L2 18h17Z" fill="#ffd36b"/></svg>',
      '<svg width="54" height="54" viewBox="0 0 54 54"><path d="M0 0h20a12 12 0 1 1 22 0h12v54H0Z" fill="#66BF74" opacity=".9" transform="scale(.8) translate(6 10)"/></svg>'];
    const pos = innerWidth > 820
      ? [[50, 14, .6], [94, 40, 1], [46, 12, .4], [88, 16, .8], [93, 72, 1.2], [58, 84, .7], [2, 90, .5], [74, 88, .3]]
      : [[4, 10, .6], [88, 8, 1], [48, 6, .4], [90, 52, .8], [92, 62, 1.2], [80, 96, .7], [2, 96, .5], [60, 98, .3]];
    toks.innerHTML = pos.map(([x, y, z], i) => `<div class="tok" data-z="${z}" style="left:${x}%;top:${y}%;opacity:${.55 + z * .3}">${shapes[i % shapes.length]}</div>`).join('');
    const tokEls = [...toks.children].map((el, i) => ({ el, z: +el.dataset.z, ph: i * 1.3 }));
    let mx = 0, my = 0, tx = 0, ty = 0, visible = true, running = false;
    hero.addEventListener('pointermove', e => { const r = hero.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - .5; my = (e.clientY - r.top) / r.height - .5; });
    hero.addEventListener('pointerleave', () => { mx = 0; my = 0; });
    const mark = $('#mark');
    const loop = t => {
      if (!visible) { running = false; return; }
      tx += (mx - tx) * .07; ty += (my - ty) * .07;
      if (mark) mark.style.transform = `rotateY(${tx * 34}deg) rotateX(${-ty * 28}deg) translate3d(${tx * 26}px,${ty * 20}px,0)`;
      const sc = scrollY;
      tokEls.forEach(o => { o.el.style.transform = `translate3d(${tx * -80 * o.z}px,${ty * -60 * o.z - sc * o.z * .35 + Math.sin(t / 1400 + o.ph) * 12}px,0) rotate(${Math.sin(t / 2200 + o.ph) * 18}deg)`; });
      requestAnimationFrame(loop);
    };
    const go = () => { if (!running) { running = true; requestAnimationFrame(loop); } };
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) go(); }).observe(hero);
    go();
  }
}

/* screenshot gallery + lightbox */
const shots = $('#shots');
if (shots) {
  const btns = $$('.shot', shots);
  const prev = $('.arr[data-d="-1"]'), next = $('.arr[data-d="1"]');
  const by = d => shots.scrollBy({ left: d * shots.clientWidth * .8, behavior: RM ? 'auto' : 'smooth' });
  const ends = () => {
    const max = shots.scrollWidth - shots.clientWidth - 2;
    if (prev) prev.disabled = shots.scrollLeft <= 2;
    if (next) next.disabled = shots.scrollLeft >= max;
  };
  [prev, next].forEach(b => b && b.addEventListener('click', () => by(+b.dataset.d)));
  shots.addEventListener('scroll', ends, { passive: true }); addEventListener('resize', ends); ends();
  shots.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); by(e.key === 'ArrowRight' ? 1 : -1); }
  });

  const lb = $('#lb'), lbImg = $('#lbimg'), lbc = $('#lbc');
  let cur = 0, opener = null;
  const show = k => {
    cur = (k + btns.length) % btns.length;
    const b = btns[cur];
    lbImg.src = b.dataset.full; lbImg.alt = b.querySelector('img').alt;
    lbc.textContent = `${cur + 1} / ${btns.length}`;
  };
  const open = k => {
    opener = btns[k]; show(k); lb.hidden = false; document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => lb.classList.add('on')); $('#lbx').focus();
  };
  const close = () => {
    lb.classList.remove('on'); document.body.style.overflow = '';
    setTimeout(() => { lb.hidden = true; lbImg.removeAttribute('src'); }, RM ? 0 : 250);
    if (opener) opener.focus();
  };
  btns.forEach((b, i) => b.addEventListener('click', () => open(i)));
  $('#lbx').addEventListener('click', close);
  $('#lbp').addEventListener('click', () => show(cur - 1));
  $('#lbn').addEventListener('click', () => show(cur + 1));
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight') show(cur + 1);
    else if (e.key === 'ArrowLeft') show(cur - 1);
    else if (e.key === 'Tab') { // keep focus inside the dialog
      const f = $$('button', lb), i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  let sx = null;
  lb.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => {
    if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1));
  });
}

/* contact form: Web3Forms, sent with fetch (no redirect) */
const cf = $('#cf');
if (cf) {
  const EMAIL = 'assoumstudios@gmail.com';
  const rules = {
    name: v => v.trim() ? '' : 'Please tell us your name.',
    email: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) ? '' : 'Please enter a valid email address.',
    message: v => v.trim().length >= 10 ? '' : 'Please write a little more (at least 10 characters).'
  };
  const check = el => {
    const msg = rules[el.name](el.value);
    el.classList.toggle('bad', !!msg);
    el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    $('#' + el.id + '-err').textContent = msg;
    return !msg;
  };
  Object.keys(rules).forEach(n => {
    const el = cf.elements[n];
    el.addEventListener('blur', () => { if (el.value || el.classList.contains('bad')) check(el); });
    el.addEventListener('input', () => { if (el.classList.contains('bad')) check(el); });
  });
  const send = $('#send'), label = send.innerHTML;
  cf.addEventListener('submit', async e => {
    e.preventDefault();
    const old = $('.ferr', cf); if (old) old.remove();
    let first = null;
    Object.keys(rules).forEach(n => { const el = cf.elements[n]; if (!check(el) && !first) first = el; });
    if (first) { first.focus(); return; }
    if (cf.elements.botcheck.checked) return; // honeypot ticked: silently drop
    send.disabled = true; send.setAttribute('aria-busy', 'true');
    send.innerHTML = '<span class="spin" aria-hidden="true"></span>Sending…';
    const fd = new FormData(cf);
    const data = {
      access_key: fd.get('access_key'),
      subject: 'Website contact: ' + fd.get('topic'),
      from_name: 'Assoum Studios website',
      name: fd.get('name').trim(), email: fd.get('email').trim(),
      topic: fd.get('topic'), message: fd.get('message').trim(),
      botcheck: false
    };
    try {
      const res = await fetch(cf.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || 'HTTP ' + res.status);
      const r = cf.getBoundingClientRect();
      cf.innerHTML = `<div class="done" role="status" tabindex="-1"><div class="ok"><svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" stroke="#17163a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h3>Message sent!</h3><p>Thanks for reaching out. We'll reply to ${data.email.replace(/[<>&"]/g, '')} soon.</p></div>`;
      $('.done', cf).focus({ preventScroll: true });
      burst(r.left + r.width / 2, r.top + Math.min(r.height / 2, 200), 70, 1.1);
    } catch (err) {
      send.disabled = false; send.removeAttribute('aria-busy'); send.innerHTML = label;
      const p = document.createElement('p'); p.className = 'ferr'; p.setAttribute('role', 'alert');
      p.innerHTML = `Your message didn't send. Check your connection and try again, or email us directly at <a href="mailto:${EMAIL}">${EMAIL}</a>.`;
      send.closest('.row').before(p);
    }
  });
}

/* copy email */
const copy = $('#copy');
if (copy) copy.addEventListener('click', async () => {
  const t = $('#toast');
  try { await navigator.clipboard.writeText('assoumstudios@gmail.com'); t.textContent = 'Email copied!'; }
  catch (e) { t.textContent = 'assoumstudios@gmail.com'; }
  t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
});

const yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();
})();
