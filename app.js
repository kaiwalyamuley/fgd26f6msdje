(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HEART = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4 6.4 4c2.3 0 3.9 1.3 5.6 3.3C13.7 5.3 15.3 4 17.6 4 21.7 4 23.6 8.4 22 11.7 19.5 16.4 12 21 12 21z"/></svg>';

/* ---------------- Floating hearts background ---------------- */
const cv = $('#hearts-bg'), cx = cv.getContext('2d');
let hearts = [];
function sizeCanvas() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
function newHeart(y) {
  return { x: Math.random() * cv.width, y: y ?? cv.height + 40, s: (6 + Math.random() * 14) * devicePixelRatio,
    v: (.2 + Math.random() * .6) * devicePixelRatio, w: Math.random() * Math.PI * 2, a: .08 + Math.random() * .22 };
}
function drawHeart(h) {
  cx.save(); cx.translate(h.x + Math.sin(h.w) * 14, h.y); cx.scale(h.s / 24, h.s / 24);
  cx.fillStyle = `rgba(247,140,170,${h.a})`; cx.beginPath();
  cx.moveTo(12, 21); cx.bezierCurveTo(4, 16, 0, 11, 2, 7); cx.bezierCurveTo(4, 2, 10, 3, 12, 7);
  cx.bezierCurveTo(14, 3, 20, 2, 22, 7); cx.bezierCurveTo(24, 11, 20, 16, 12, 21); cx.fill(); cx.restore();
}
function tick() {
  cx.clearRect(0, 0, cv.width, cv.height);
  for (const h of hearts) { h.y -= h.v; h.w += .01; if (h.y < -40) Object.assign(h, newHeart()); drawHeart(h); }
  requestAnimationFrame(tick);
}
sizeCanvas(); addEventListener('resize', sizeCanvas);
hearts = Array.from({ length: innerWidth < 700 ? 22 : 40 }, () => newHeart(Math.random() * cv.height));
if (!reduced) tick(); else hearts.forEach(drawHeart);

/* Heart burst wherever she taps */
function burst(x, y, n = 10) {
  if (reduced) return;
  const glyphs = ['💗', '💕', '💖', '❤️', '💘'];
  for (let i = 0; i < n; i++) {
    const el = document.createElement('span'); el.className = 'burst'; el.textContent = glyphs[i % glyphs.length];
    const a = Math.random() * Math.PI * 2, d = 50 + Math.random() * 90;
    el.style.left = x - 9 + 'px'; el.style.top = y - 9 + 'px';
    el.style.setProperty('--dx', Math.cos(a) * d + 'px'); el.style.setProperty('--dy', Math.sin(a) * d - 40 + 'px');
    el.style.setProperty('--r', (Math.random() * 80 - 40) + 'deg');
    document.body.appendChild(el); setTimeout(() => el.remove(), 1000);
  }
}

/* ---------------- Crypto ---------------- */
let KEY = null, VER = '';
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pw) {
  const { salt, iter, v } = await (await fetch('data/salt.json', { cache: 'no-store' })).json();
  VER = v || String(Date.now()); // each build gets a new version so stale cached files are never mixed with a new key
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(salt), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}
async function open(url, key = KEY) {
  const buf = new Uint8Array(await (await fetch(`${url}?v=${VER}`)).arrayBuffer());
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12));
}

/* Photo loading: decrypt on demand, max 4 at a time */
const urls = new Map(), waiting = []; let active = 0;
function photoURL(id) {
  if (urls.has(id)) return urls.get(id);
  const p = new Promise(res => waiting.push({ id, res })); urls.set(id, p); pump(); return p;
}
function pump() {
  while (active < 4 && waiting.length) {
    const { id, res } = waiting.shift(); active++;
    open(`data/p/${id}.bin`).then(b => res(URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }))))
      .catch(() => res('')).finally(() => { active--; pump(); });
  }
}
const lazy = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; lazy.unobserve(e.target); fill(e.target);
}), { rootMargin: '400px' });
async function fill(ph) {
  const u = await photoURL(ph.dataset.id); if (!u) return;
  const img = ph.querySelector('img'); img.onload = () => ph.classList.add('ready'); img.src = u;
}
function photo(id, opts = {}) {
  const ph = document.createElement('div'); ph.className = 'ph'; ph.dataset.id = id;
  const d = C.dims[id]; if (opts.natural && d) ph.style.aspectRatio = `${d[0]} / ${d[1]}`;
  const img = document.createElement('img'); img.alt = opts.alt || 'Us'; img.decoding = 'async'; ph.appendChild(img);
  if (opts.eager) fill(ph); else lazy.observe(ph);
  return ph;
}

/* ---------------- Unlock ---------------- */
let C = null;
$('#lock-form').addEventListener('submit', async e => {
  e.preventDefault();
  const pw = $('#pw').value, btn = $('#unlock-btn'), msg = $('#lock-msg');
  btn.disabled = true; msg.textContent = 'Unlocking…';
  try {
    const key = await deriveKey(pw);
    C = JSON.parse(new TextDecoder().decode(await open('data/content.bin', key)));
    KEY = key;
    const r = btn.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 24);
    $('#lock').classList.add('gone');
    setTimeout(() => { $('#lock').remove(); build(); }, 700);
  } catch {
    msg.textContent = "That's not quite it — try again ♥";
    const card = $('.lock-card'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    btn.disabled = false; $('#pw').select();
  }
});

/* ---------------- Build the page ---------------- */
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function text(tag, cls, t) { const e = el(tag, cls); e.textContent = t; return e; }
const gallery = []; // order for lightbox

function build() {
  const app = $('#app'); app.hidden = false;
  document.title = `For ${C.her} ♥`;
  addEventListener('click', e => { if (!e.target.closest('button, a, input, .polaroid, .g-item')) burst(e.clientX, e.clientY, 6); });

  /* Hero */
  const hero = el('section', 'hero');
  const inner = el('div');
  const hp = el('div', 'hero-photo'); hp.appendChild(photo(C.heroPhoto, { eager: true, alt: `${C.her} and ${C.him}` })); hp.firstChild.style.height = '100%';
  inner.append(hp, text('p', 'for', 'For my beautiful wife'), text('h1', '', C.her), el('p', 'typed'));
  const cue = el('a', 'scroll-cue', '<span></span>Scroll'); cue.href = '#counter'; inner.appendChild(cue);
  hero.appendChild(inner); app.appendChild(hero);
  typeLoop($('.typed', hero), C.heroLines);

  /* Counter */
  const cs = el('section', 'block'); cs.id = 'counter';
  cs.append(text('p', 'eyebrow', 'Every second counts'), el('h2', 'title reveal', 'Loving you for'));
  const ctr = el('div', 'counter reveal');
  const parts = ['Days', 'Hours', 'Minutes', 'Seconds'].map(l => { const c = el('div', 'count', `<b>0</b><small>${l}</small>`); ctr.appendChild(c); return $('b', c); });
  cs.append(ctr, text('p', 'since reveal', `…and counting, ${C.togetherSinceLabel}.`));
  app.appendChild(cs);
  const start = new Date(C.togetherSince + 'T00:00:00');
  const upd = () => { let s = Math.max(0, Math.floor((Date.now() - start) / 1000));
    const v = [Math.floor(s / 86400), Math.floor(s % 86400 / 3600), Math.floor(s % 3600 / 60), s % 60];
    v.forEach((n, i) => parts[i].textContent = i ? String(n).padStart(2, '0') : n.toLocaleString()); };
  upd(); setInterval(upd, 1000);

  /* Timeline */
  const ts = el('section', 'block');
  ts.append(text('p', 'eyebrow', 'Our story'), el('h2', 'title reveal', 'Chapters of <span class="s">us</span>'),
    text('p', 'lede reveal', 'A few of my favourite pages from our story so far. Tap any photo to see it bigger.'));
  const tl = el('div', 'timeline'); const tlHeart = el('div', 'tl-heart', HEART); tl.appendChild(tlHeart);
  for (const ch of C.chapters) {
    const row = el('article', 'chapter');
    const t = el('div', 'ch-text reveal'); t.append(text('span', 'ch-date', ch.date), text('h3', '', ch.title), text('p', '', ch.text));
    const ps = el('div', 'ch-photos reveal');
    for (const id of ch.photos) {
      const pol = el('div', 'polaroid'); pol.appendChild(photo(id, { alt: ch.title }));
      const idx = gallery.push(id) - 1; pol.addEventListener('click', () => openLB(idx)); ps.appendChild(pol);
    }
    row.append(t, ps); tl.appendChild(row);
  }
  ts.appendChild(tl); app.appendChild(ts);
  const moveHeart = () => { const r = tl.getBoundingClientRect(); const p = Math.min(1, Math.max(0, (innerHeight * .5 - r.top) / r.height)); tlHeart.style.top = p * r.height + 'px'; };
  addEventListener('scroll', moveHeart, { passive: true }); moveHeart();

  /* Reasons */
  const rs = el('section', 'block');
  rs.append(text('p', 'eyebrow', 'Tap a card'), el('h2', 'title reveal', 'Reasons I <span class="s">love</span> you'),
    text('p', 'lede reveal', "There are far more than these, but I had to start somewhere."));
  const grid = el('div', 'reasons reveal');
  const shuffled = [...C.reasons].sort(() => Math.random() - .5);
  shuffled.forEach((r, i) => {
    const b = el('button', 'reason'); b.setAttribute('aria-label', `Reason ${i + 1}`);
    b.append(el('div', 'r-front', `<span><b>#${i + 1}</b><small>tap to open</small></span>`), text('div', 'r-back', r));
    b.addEventListener('click', e => { b.classList.toggle('flipped'); burst(e.clientX, e.clientY, 8); });
    grid.appendChild(b);
  });
  const allBtn = text('button', 'btn', 'Open them all'); allBtn.addEventListener('click', () => {
    const cards = [...grid.children]; const open = cards.some(c => !c.classList.contains('flipped'));
    cards.forEach((c, i) => setTimeout(() => c.classList.toggle('flipped', open), i * 90)); allBtn.textContent = open ? 'Close them' : 'Open them all';
  });
  const ctr2 = el('div', 'center'); ctr2.appendChild(allBtn); rs.append(grid, ctr2); app.appendChild(rs);

  /* Heart game */
  const gs = el('section', 'block');
  gs.append(text('p', 'eyebrow', 'A little game'), el('h2', 'title reveal', 'Fill my <span class="s">heart</span>'),
    text('p', 'lede reveal', "Tap the heart. Every tap is a kiss. Let's see how long it takes to fill it up."));
  const game = el('div', 'game reveal');
  const NEED = 25; let taps = 0;
  const bh = el('button', 'big-heart'); bh.setAttribute('aria-label', 'Tap to send a kiss');
  bh.innerHTML = `<svg viewBox="0 0 24 24"><defs><linearGradient id="heartGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7ea3"/><stop offset="1" stop-color="#c2346a"/></linearGradient>
    <clipPath id="hc"><path d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4 6.4 4c2.3 0 3.9 1.3 5.6 3.3C13.7 5.3 15.3 4 17.6 4 21.7 4 23.6 8.4 22 11.7 19.5 16.4 12 21 12 21z"/></clipPath></defs>
    <path class="outline" d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4 6.4 4c2.3 0 3.9 1.3 5.6 3.3C13.7 5.3 15.3 4 17.6 4 21.7 4 23.6 8.4 22 11.7 19.5 16.4 12 21 12 21z"/>
    <rect class="fill" clip-path="url(#hc)" x="0" y="21" width="24" height="0"/></svg>`;
  const status = text('p', 'game-status', '0 kisses so far');
  const rect = $('rect', bh);
  bh.addEventListener('click', e => {
    if (taps >= NEED) { burst(e.clientX, e.clientY, 14); return; }
    taps++; const h = 17 * taps / NEED; rect.setAttribute('y', 21 - h); rect.setAttribute('height', h);
    burst(e.clientX, e.clientY, 8);
    const lines = ['Mwah!', 'Another one!', 'Keep going…', 'Almost there!', 'So much love!'];
    status.textContent = taps < NEED ? `${taps} kiss${taps > 1 ? 'es' : ''} — ${lines[Math.min(4, Math.floor(taps / NEED * 5))]}` : '';
    if (taps === NEED) {
      const r = bh.getBoundingClientRect(); for (let i = 0; i < 4; i++) setTimeout(() => burst(r.left + r.width / 2, r.top + r.height / 2, 20), i * 180);
      game.appendChild(text('p', 'game-done', `My heart is full — of you, ${C.her}.`));
    }
  });
  game.append(bh, status); gs.appendChild(game); app.appendChild(gs);

  /* Gallery */
  const gls = el('section', 'block');
  gls.append(text('p', 'eyebrow', 'All our moments'), el('h2', 'title reveal', 'Our little <span class="s">album</span>'),
    text('p', 'lede reveal', 'Silly faces, sunny days, festival nights. Every one of them a favourite.'));
  const gal = el('div', 'gallery');
  for (const id of C.gallery) {
    const b = el('button', 'g-item reveal'); b.setAttribute('aria-label', 'Open photo'); b.appendChild(photo(id, { natural: true }));
    const idx = gallery.push(id) - 1; b.addEventListener('click', () => openLB(idx)); gal.appendChild(b);
  }
  gls.appendChild(gal); app.appendChild(gls);

  /* Letter */
  const ls = el('section', 'block');
  ls.append(text('p', 'eyebrow', 'Something I wrote'), el('h2', 'title reveal', 'A letter for <span class="s">you</span>'));
  const wrap = el('div', 'envelope-wrap reveal');
  const env = el('button', 'envelope', `<div class="env-back"></div><div class="env-card">${C.her}</div><div class="env-front"></div><div class="env-flap"></div><div class="env-seal">💌</div>`);
  env.setAttribute('aria-label', 'Open the letter');
  const hint = text('p', 'env-hint', 'Tap the envelope to open it');
  const letter = el('div', 'letter'); letter.hidden = true;
  C.letter.forEach(p => letter.appendChild(text('p', '', p))); letter.appendChild(text('p', 'sig', C.him));
  env.addEventListener('click', e => {
    if (env.classList.contains('open')) return;
    env.classList.add('open'); burst(e.clientX, e.clientY, 16); hint.textContent = '';
    setTimeout(() => { letter.hidden = false; letter.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      [...letter.children].forEach((p, i) => setTimeout(() => p.classList.add('in'), 400 + i * 650)); }, 1300);
  });
  wrap.append(env, hint); ls.append(wrap, letter); app.appendChild(ls);

  /* Finale */
  const fs = el('section', 'block finale');
  const fin = el('div', 'reveal');
  const fp = el('div', 'finale-photo'); const fph = photo(C.finalePhoto && C.dims[C.finalePhoto] ? C.finalePhoto : C.heroPhoto); fph.style.height = '100%'; fp.appendChild(fph);
  const yes = text('button', 'btn', 'Yes, forever ♥'); const no = text('button', 'btn-no', 'No');
  const choices = el('div', 'choices'); choices.append(yes, no);
  const yesMsg = el('p', 'yes-msg');
  let dodges = 0;
  const dodge = () => {
    dodges++; const max = Math.min(160, innerWidth / 2 - 60);
    no.style.transform = `translate(${(Math.random() * 2 - 1) * max}px, ${(Math.random() * 2 - 1) * 70}px) scale(${Math.max(.4, 1 - dodges * .1)})`;
    const lines = ['Nope ♥', 'Try again', 'Wrong button', 'Not an option', 'Really?', 'Ha!'];
    no.textContent = lines[dodges % lines.length];
    yes.style.transform = `scale(${Math.min(1.6, 1 + dodges * .08)})`;
  };
  no.addEventListener('mouseenter', dodge); no.addEventListener('touchstart', e => { e.preventDefault(); dodge(); }, { passive: false }); no.addEventListener('click', dodge);
  yes.addEventListener('click', () => {
    yesMsg.textContent = C.finaleYes; no.remove();
    const shower = () => burst(Math.random() * innerWidth, Math.random() * innerHeight * .8, 14);
    for (let i = 0; i < 16; i++) setTimeout(shower, i * 140);
  });
  fin.append(fp, text('h2', '', C.finaleQuestion), choices, yesMsg); fs.appendChild(fin); app.appendChild(fs);

  const ft = el('footer', '', `Made with all my love, for you — <b></b>`); $('b', ft).textContent = C.him; app.after(ft);

  /* Scroll reveals */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(n => io.observe(n));
}

function typeLoop(node, lines) {
  if (reduced) { node.textContent = lines[0]; return; }
  let li = 0, ci = 0, del = false;
  (function step() {
    const l = lines[li]; node.textContent = l.slice(0, ci);
    if (!del && ci < l.length) { ci++; setTimeout(step, 45); }
    else if (!del) { del = true; setTimeout(step, 2600); }
    else if (ci > 0) { ci--; setTimeout(step, 18); }
    else { del = false; li = (li + 1) % lines.length; setTimeout(step, 400); }
  })();
}

/* ---------------- Lightbox ---------------- */
const lb = $('#lightbox'), lbImg = $('img', lb); let cur = 0;
async function show(i) {
  cur = (i + gallery.length) % gallery.length; lbImg.style.opacity = .3;
  $('.lb-count', lb).textContent = `${cur + 1} / ${gallery.length}`;
  const u = await photoURL(gallery[cur]); lbImg.src = u; lbImg.onload = () => lbImg.style.opacity = 1;
}
function openLB(i) { lb.hidden = false; document.body.style.overflow = 'hidden'; show(i); $('.lb-close', lb).focus(); }
function closeLB() { lb.hidden = true; document.body.style.overflow = ''; }
$('.lb-close', lb).onclick = closeLB; $('.lb-prev', lb).onclick = () => show(cur - 1); $('.lb-next', lb).onclick = () => show(cur + 1);
lb.addEventListener('click', e => { if (e.target === lb) closeLB(); });
addEventListener('keydown', e => { if (lb.hidden) return; if (e.key === 'Escape') closeLB(); if (e.key === 'ArrowLeft') show(cur - 1); if (e.key === 'ArrowRight') show(cur + 1); });
let sx = null; lb.addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true });
lb.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1)); sx = null; });
})();
