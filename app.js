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
let C = null, tries = 0, busy = false;
// Teasing replies for wrong guesses. Nothing here reveals the password.
const NOPE = [
  'Nope! 🙈 Are you sure you are my wife?',
  'Wrong! 😤 I am telling your mom.',
  'Hmm… should I call your best friend for help? 📞',
  'Pratiksha… I am disappointed. (But still in love.) 💔➡️❤️',
  'Not even close! Did you forget me already? 🥲',
  'Wrong again! The page is laughing at you. 😂',
  'Okay okay, I will stop teasing. Read the hint 👇',
  'Still no! Do you need a cup of chai first? ☕',
  'This is getting embarrassing for both of us. 🫣',
  'I believe in you! (Barely.) 💪'
];
const HINTS = [
  [2, 'Hint #1: It is 8 digits. Only numbers. 🔢'],
  [4, 'Hint #2: It is a date, written as DD MM YYYY. 📅'],
  [6, 'Hint #3: A very special date, and no, it is not our anniversary 😉'],
  [9, 'Hint #4: It starts with 01… 👀']
];
const pwIn = $('#pw');
pwIn.addEventListener('input', () => {
  pwIn.value = pwIn.value.replace(/\D/g, '').slice(0, 8);
  $('.lock-card').classList.remove('nope');
  if (pwIn.value.length === 8) $('#lock-form').requestSubmit();
});
$('#lock-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  const pw = pwIn.value, btn = $('#unlock-btn'), msg = $('#lock-msg'), card = $('.lock-card');
  if (pw.length < 8) { msg.textContent = 'Psst… it needs 8 digits. 🤫'; return; }
  busy = true; btn.disabled = true; msg.textContent = 'Checking… 🤔';
  try {
    const key = await deriveKey(pw);
    C = JSON.parse(new TextDecoder().decode(await open('data/content.bin', key)));
    KEY = key;
    const r = btn.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 30);
    $('#lock').classList.add('gone');
    setTimeout(() => { $('#lock').remove(); greet(); }, 600);
  } catch {
    tries++;
    msg.textContent = pw === '18032019' ? 'Aww, our anniversary! 🥹 So sweet… but nope 😄' : NOPE[(tries - 1) % NOPE.length];
    $('#lock-hint').innerHTML = '';
    HINTS.filter(([n]) => tries >= n).forEach(([, h]) => $('#lock-hint').appendChild(text('div', '', h)));
    $('#lock-tries').textContent = `Wrong guesses: ${tries} ${'😅'.repeat(Math.min(tries, 5))}`;
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake', 'nope');
    btn.disabled = false; busy = false; pwIn.value = ''; pwIn.focus();
  }
});

/* Celebration after the right guess */
function greet() {
  const g = $('#greet'); g.hidden = false;
  $('#greet-title').textContent = tries === 0 ? `First try?! 😍 Of course, ${C.her}!` : `YOU GOT IT, ${C.her.toUpperCase()}! 🎉`;
  const checks = [
    ['🔐', 'Password: correct'],
    ['😍', 'Cuteness level: off the charts'],
    ['🧠', 'Smart: obviously'],
    ['💍', 'My wife: CONFIRMED'],
    ['❤️', 'Access granted to my whole heart'],
    ['💗', 'Love You Forever Wifey']
  ];
  if (tries >= 3) checks.splice(1, 0, ['😅', `Took ${tries + 1} tries… we'll pretend it was 1`]);
  const ul = $('#greet-checks');
  checks.forEach(([e, t], i) => {
    const li = el('li'); li.append(text('span', '', e), document.createTextNode(t)); ul.appendChild(li);
    setTimeout(() => { li.classList.add('in'); }, 500 + i * 550);
  });
  for (let i = 0; i < 8; i++) setTimeout(() => burst(Math.random() * innerWidth, Math.random() * innerHeight * .7, 14), i * 220);
  setTimeout(() => { $('#greet-go').hidden = false; $('#greet-go').focus(); }, 700 + checks.length * 550);
  $('#greet-go').onclick = () => { g.remove(); build(); scrollTo(0, 0); };
}

/* ---------------- Build the page ---------------- */
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function text(tag, cls, t) { const e = el(tag, cls); e.textContent = t; return e; }
const gallery = []; // order for lightbox
const LOVE = 'Love You Forever Wifey 💗';

/* Her answers and scores, kept on her phone so the report card can show everything */
const R = (() => { try { return JSON.parse(localStorage.getItem('love-results') || '{}'); } catch { return {}; } })();
const reportHooks = [];
function save(k, v) { R[k] = v; try { localStorage.setItem('love-results', JSON.stringify(R)); } catch {} reportHooks.forEach(f => f()); }
const stamp = () => new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/* A reward ticket she screenshots and sends to claim */
function claimCard(title, lines, reward) {
  const c = el('div', 'claim');
  c.append(text('div', 'claim-top', '🎟️ REWARD TICKET'), text('h4', '', title));
  if (lines?.length) { const ul = el('ul'); lines.forEach(l => ul.appendChild(text('li', '', l))); c.appendChild(ul); }
  if (reward) { const rw = el('div', 'claim-reward'); rw.append(text('small', '', 'You won'), text('b', '', reward)); c.appendChild(rw); }
  c.append(text('p', 'claim-shot', `📸 Screenshot this & send it to ${C.him} to claim your reward!`),
    text('div', 'claim-foot', `${LOVE} · ${stamp()}`));
  return c;
}

/* Scrolling ribbon between sections */
function ribbon(app) {
  const r = el('div', 'ribbon'); r.setAttribute('aria-hidden', 'true');
  const t = el('div', 'ribbon-track'); t.textContent = `${LOVE}  ✦  `.repeat(12); r.appendChild(t); app.appendChild(r);
}

function build() {
  const app = $('#app'); app.hidden = false;
  document.title = `${LOVE} — ${C.her}`;
  addEventListener('click', e => { if (!e.target.closest('button, a, input, .polaroid, .g-item')) burst(e.clientX, e.clientY, 6); });

  /* Hero */
  const hero = el('section', 'hero');
  const inner = el('div');
  const hp = el('div', 'hero-photo'); hp.appendChild(photo(C.heroPhoto, { eager: true, alt: `${C.her} and ${C.him}` })); hp.firstChild.style.height = '100%';
  inner.append(hp, text('p', 'for', 'For my beautiful wife'), text('h1', '', C.her), text('p', 'forever', LOVE), el('p', 'typed'));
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
  ribbon(app);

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
      game.appendChild(text('p', 'game-done', `My heart is full — of you, ${C.her}. ${LOVE}`));
      game.appendChild(claimCard('Heart filled! ❤️', [`${NEED} kisses sent`], '25 real kisses, delivered in person 😘'));
      save('heart', true);
    }
  });
  game.append(bh, status); gs.appendChild(game); app.appendChild(gs);

  ribbon(app);
  buildQuiz(app); buildPop(app); buildWheel(app);
  ribbon(app);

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

  buildScratch(app); buildCoupons(app); buildAngry(app);
  buildReport(app);
  ribbon(app);

  /* Letter */
  const ls = el('section', 'block');
  ls.append(text('p', 'eyebrow', 'Something I wrote'), el('h2', 'title reveal', 'A letter for <span class="s">you</span>'));
  const wrap = el('div', 'envelope-wrap reveal');
  const env = el('button', 'envelope', `<div class="env-back"></div><div class="env-card">${C.her}</div><div class="env-front"></div><div class="env-flap"></div><div class="env-seal">💌</div>`);
  env.setAttribute('aria-label', 'Open the letter');
  const hint = text('p', 'env-hint', 'Tap the envelope to open it');
  const letter = el('div', 'letter'); letter.hidden = true;
  C.letter.forEach(p => letter.appendChild(text('p', '', p))); letter.appendChild(text('p', 'sig', C.him));
  letter.appendChild(text('p', 'ps', `P.S. ${LOVE}`));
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
    yesMsg.textContent = `${C.finaleYes} ${LOVE}`; no.remove(); save('forever', dodges);
    fin.appendChild(claimCard('She said YES! 💍', [dodges ? `Tried to press "No" ${dodges} time${dodges > 1 ? 's' : ''} 😏` : 'Pressed "Yes" straight away 😍'], 'Me. Forever. No returns, no refunds. 💞'));
    const shower = () => burst(Math.random() * innerWidth, Math.random() * innerHeight * .8, 14);
    for (let i = 0; i < 16; i++) setTimeout(shower, i * 140);
  });
  fin.append(fp, text('h2', '', C.finaleQuestion), choices, yesMsg); fs.appendChild(fin); app.appendChild(fs);

  const ft = el('footer', '', `<div class="ft-love"></div>Made with all my love, for you — <b></b>`);
  $('b', ft).textContent = C.him; $('.ft-love', ft).textContent = LOVE; app.after(ft);

  /* Scroll reveals */
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(n => io.observe(n));
}

/* ---------------- Fun sections ---------------- */
function section(app, eyebrow, titleHTML, lede) {
  const s = el('section', 'block');
  s.append(text('p', 'eyebrow', eyebrow), el('h2', 'title reveal', titleHTML));
  if (lede) s.appendChild(text('p', 'lede reveal', lede));
  app.appendChild(s); return s;
}

/* Rigged quiz: every answer gets a cheeky reply, and the score is always 100% */
function buildQuiz(app) {
  const s = section(app, 'Pop quiz', 'How well do you know <span class="s">us?</span>', 'Answer honestly. (I will judge you either way.) At the end you get a reward ticket — screenshot it and send it to me to claim! 😏');
  const box = el('div', 'quiz reveal'); s.appendChild(box);
  let i = 0, answers = [];
  const render = () => {
    box.innerHTML = '';
    if (i >= C.quiz.length) {
      save('quiz', answers);
      box.append(text('p', 'q-score', 'Score: 100%'), text('p', 'q-reply', `${C.quizEnd} ${LOVE}`),
        claimCard('Quiz completed — 100%! 🏆', answers.map(a => `${a.q} → ${a.a}`), 'One tight hug + a forehead kiss 🤗'));
      const again = text('button', 'btn', 'Play again'); again.onclick = () => { i = 0; answers = []; render(); }; box.appendChild(again);
      const r = box.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + 60, 24); return;
    }
    const q = C.quiz[i];
    box.append(text('div', 'q-num', `Question ${i + 1} of ${C.quiz.length}`), text('h3', '', q.q));
    const opts = el('div', 'q-opts'), reply = el('p', 'q-reply');
    q.opts.forEach(o => {
      const b = text('button', 'q-opt', o.t);
      b.onclick = e => {
        opts.querySelectorAll('button').forEach(x => x.disabled = true); b.classList.add('picked');
        reply.textContent = o.r; burst(e.clientX, e.clientY, 8); answers[i] = { q: q.q, a: o.t };
        const next = text('button', 'btn', i + 1 < C.quiz.length ? 'Next question →' : 'See my score');
        next.onclick = () => { i++; render(); }; box.appendChild(next);
      };
      opts.appendChild(b);
    });
    box.append(opts, reply);
  };
  render();
}

/* Pop the kisses: tap the good stuff, avoid the bad stuff */
function buildPop(app) {
  const s = section(app, 'Mini game', 'Catch my <span class="s">kisses</span>', 'Tap the kisses and hearts before they float away. Avoid the fights, the phone and… broccoli. 20 seconds. Go!');
  const arena = el('div', 'pop-arena reveal'); s.appendChild(arena);
  const slot = el('div', 'claim-slot'); s.appendChild(slot);
  const hud = el('div', 'pop-hud', '<span>💋 <b class="sc">0</b></span><span>⏱ <b class="tm">20</b>s</span>'); arena.appendChild(hud);
  const ITEMS = [
    ['💋', 1, '+1 kiss'], ['❤️', 1, '+1'], ['😘', 2, '+2 mwah!'], ['💖', 1, '+1'], ['🥰', 2, '+2'],
    ['💍', 5, '+5 forever!'], ['😤', -3, '−3 fight!'], ['📱', -2, '−2 phone on a date?!'], ['🥦', -1, '−1 broccoli?!']
  ];
  const weights = [5, 5, 3, 4, 3, 1, 2, 2, 2];
  const pick = () => { let r = Math.random() * weights.reduce((a, b) => a + b); for (let k = 0; k < ITEMS.length; k++) { r -= weights[k]; if (r < 0) return ITEMS[k]; } return ITEMS[0]; };
  let score = 0, left = 20, items = [], timers = [], playing = false, raf;
  const overlay = (title, sub, label) => {
    const o = el('div', 'pop-overlay'); const d = el('div');
    d.append(text('h3', '', title), text('p', '', sub)); const b = text('button', 'btn', label); b.onclick = () => { o.remove(); start(); };
    d.appendChild(b); o.appendChild(d); arena.appendChild(o);
  };
  const float = (x, y, t, good) => { const f = text('span', 'pop-float', t); f.style.left = x + 'px'; f.style.top = y + 'px'; f.style.color = good ? '#ffb3c8' : '#ffd36b'; arena.appendChild(f); setTimeout(() => f.remove(), 900); };
  function spawn() {
    const [e, pts, label] = pick();
    const b = text('button', 'pop-item', e); b.setAttribute('aria-label', 'pop');
    const w = arena.clientWidth; const it = { b, x: 10 + Math.random() * (w - 70), y: arena.clientHeight + 10, v: 1.6 + Math.random() * 1.8 + (20 - left) * .06, drift: Math.random() * 2 - 1 };
    b.style.left = it.x + 'px';
    b.addEventListener('pointerdown', ev => {
      ev.preventDefault(); if (!playing) return;
      score = Math.max(0, score + pts); hud.querySelector('.sc').textContent = score;
      float(it.x, it.y, label, pts > 0); if (pts > 0) burst(ev.clientX, ev.clientY, 5);
      b.remove(); items = items.filter(z => z !== it);
    });
    arena.appendChild(b); items.push(it);
  }
  function loop() {
    for (const it of items) { it.y -= it.v; it.x += it.drift * .4; it.b.style.transform = `translate(0, ${it.y - arena.clientHeight}px)`; it.b.style.left = it.x + 'px'; }
    items = items.filter(it => { if (it.y < -70) { it.b.remove(); return false; } return true; });
    if (playing) raf = requestAnimationFrame(loop);
  }
  function start() {
    score = 0; left = 20; playing = true; hud.querySelector('.sc').textContent = 0; hud.querySelector('.tm').textContent = 20;
    timers.push(setInterval(spawn, 420));
    timers.push(setInterval(() => { left--; hud.querySelector('.tm').textContent = left; if (left <= 0) end(); }, 1000));
    loop();
  }
  function end() {
    playing = false; timers.forEach(clearInterval); timers = []; cancelAnimationFrame(raf);
    items.forEach(it => it.b.remove()); items = [];
    const verdict = score >= 40 ? 'Kiss champion of the universe! 👑 You owe me zero kisses today. (Just kidding, you owe me more.)'
      : score >= 25 ? 'Impressive! You clearly have experience catching my kisses. 😏'
      : score >= 12 ? 'Not bad! But I expected more from my wife. Practice tonight? 😘'
      : 'Wow. Did you even try? 😂 I am keeping all those kisses for myself then.';
    overlay(`${score} kisses caught!`, verdict, 'Play again');
    const best = Math.max(score, R.kissBest || 0); save('kissBest', best); save('kissPlays', (R.kissPlays || 0) + 1);
    const prize = score >= 40 ? 'Dinner at a place of your choice 🍽️' : score >= 25 ? 'An ice cream date 🍦' : score >= 12 ? 'Your favourite chocolate 🍫' : 'One forehead kiss (consolation prize) 😘';
    slot.replaceChildren(claimCard(`Kiss game: ${score} caught! 💋`, [`Best score so far: ${best}`, verdict], prize));
  }
  overlay('Ready? 💋', 'Tap the good stuff. Avoid 😤 📱 🥦', 'Start!');
}

/* Spin the wheel for date night */
function buildWheel(app) {
  const s = section(app, 'Can\'t decide?', 'Spin for <span class="s">date night</span>', 'Whatever it lands on, we do it. No arguing. (Rules made by me, just now.)');
  const wrap = el('div', 'wheel-wrap reveal'); s.appendChild(wrap);
  const box = el('div', 'wheel-box'); const cvs = el('canvas'); cvs.id = 'wheel'; cvs.width = cvs.height = 720; box.appendChild(cvs);
  const result = el('p', 'wheel-result'); const spin = text('button', 'btn', 'Spin it! 🎡');
  const slot = el('div', 'claim-slot');
  wrap.append(box, spin, result, slot);
  const opts = C.wheel, n = opts.length, g = cvs.getContext('2d'), colors = ['#e8577e', '#5a1e3a', '#f7b6c8', '#7a2a4f', '#f3c98b', '#3f1530'];
  for (let k = 0; k < n; k++) {
    const a0 = -Math.PI / 2 + k * 2 * Math.PI / n, a1 = a0 + 2 * Math.PI / n;
    g.beginPath(); g.moveTo(360, 360); g.arc(360, 360, 356, a0, a1); g.closePath(); g.fillStyle = colors[k % colors.length]; g.fill();
    g.save(); g.translate(360, 360); g.rotate((a0 + a1) / 2); g.textAlign = 'right'; g.textBaseline = 'middle';
    const light = [2, 4].includes(k % colors.length); g.fillStyle = light ? '#4a1631' : '#fff4ec';
    g.font = '600 30px Nunito, sans-serif'; g.fillText(opts[k], 330, 0); g.restore();
  }
  g.beginPath(); g.arc(360, 360, 40, 0, Math.PI * 2); g.fillStyle = '#fff4ec'; g.fill(); g.font = '40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('💗', 360, 362);
  let turn = 0, spinning = false;
  spin.onclick = () => {
    if (spinning) return; spinning = true; result.textContent = 'Spinning… 🤞';
    const k = Math.floor(Math.random() * n), seg = 360 / n;
    const target = 360 - (k * seg + seg / 2) + (Math.random() - .5) * seg * .6;
    turn += 360 * 6 + ((target - turn % 360) + 360) % 360;
    cvs.style.transform = `rotate(${turn}deg)`;
    setTimeout(() => {
      spinning = false; result.textContent = `Tonight: ${opts[k]}! 🎉`;
      const spins = (R.wheel || []).concat(opts[k]).slice(-5); save('wheel', spins);
      slot.replaceChildren(claimCard('Date night decided! 🎡', spins.length > 1 ? [`Earlier spins: ${spins.slice(0, -1).join(', ')}`] : [], opts[k]));
      const r = box.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 20);
    }, reduced ? 50 : 5100);
  };
}

/* Scratch card with a surprise underneath */
function buildScratch(app) {
  const s = section(app, 'Scratch card', 'A little <span class="s">surprise</span>', 'Scratch the gold with your finger (or mouse) to see what is underneath.');
  const card = el('div', 'scratch reveal'); s.appendChild(card);
  const ph = photo(C.scratch.photo); card.appendChild(ph); card.appendChild(text('div', 'msg', C.scratch.text));
  const cvs = el('canvas'); card.appendChild(cvs);
  let g, done = false, down = false;
  const paint = () => {
    const r = card.getBoundingClientRect(); cvs.width = r.width * devicePixelRatio; cvs.height = r.height * devicePixelRatio;
    g = cvs.getContext('2d'); const gr = g.createLinearGradient(0, 0, cvs.width, cvs.height);
    gr.addColorStop(0, '#f3c98b'); gr.addColorStop(.5, '#ffe7b8'); gr.addColorStop(1, '#d9a35f'); g.fillStyle = gr; g.fillRect(0, 0, cvs.width, cvs.height);
    g.fillStyle = '#7a4a1f'; g.textAlign = 'center'; g.font = `700 ${26 * devicePixelRatio}px Nunito, sans-serif`;
    g.fillText('Scratch me! 🪙', cvs.width / 2, cvs.height / 2); g.font = `${16 * devicePixelRatio}px Nunito, sans-serif`;
    g.fillText('something is hiding here…', cvs.width / 2, cvs.height / 2 + 34 * devicePixelRatio);
    g.globalCompositeOperation = 'destination-out';
  };
  new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { paint(); o.disconnect(); } }).observe(card);
  const scratch = e => {
    if (!down || done || !g) return; const r = cvs.getBoundingClientRect();
    g.beginPath(); g.arc((e.clientX - r.left) * devicePixelRatio, (e.clientY - r.top) * devicePixelRatio, 26 * devicePixelRatio, 0, Math.PI * 2); g.fill();
  };
  const check = () => {
    if (done || !g) return; const d = g.getImageData(0, 0, cvs.width, cvs.height).data; let clear = 0;
    for (let k = 3; k < d.length; k += 64) if (d[k] === 0) clear++;
    if (clear / (d.length / 64) > .5) { done = true; cvs.style.opacity = 0; setTimeout(() => cvs.remove(), 800);
      const r = card.getBoundingClientRect(); for (let k = 0; k < 4; k++) setTimeout(() => burst(r.left + r.width / 2, r.top + r.height / 2, 18), k * 200);
      save('scratch', true); s.appendChild(claimCard('Scratch card winner! 🪙', [], C.scratch.text)); }
  };
  cvs.addEventListener('pointerdown', e => { down = true; cvs.setPointerCapture(e.pointerId); scratch(e); });
  cvs.addEventListener('pointermove', scratch);
  cvs.addEventListener('pointerup', () => { down = false; check(); });
  cvs.addEventListener('pointercancel', () => { down = false; });
}

/* Love coupons she can redeem (remembered on her phone) */
function buildCoupons(app) {
  const s = section(app, 'Valid forever', 'Love <span class="s">coupons</span>', 'Tap a coupon to redeem it, then show it to me. I am legally (emotionally) bound to honour it.');
  const grid = el('div', 'coupons'); s.appendChild(grid); s.appendChild(text('p', 'swipe-hint', 'Swipe for more coupons →'));
  const KEYS = 'love-coupons-used'; let used = [];
  try { used = JSON.parse(localStorage.getItem(KEYS) || '[]'); } catch {}
  const msg = el('p', 'q-reply center'); msg.style.textAlign = 'center';
  C.coupons.forEach((c, i) => {
    const b = el('button', 'coupon reveal' + (used.includes(i) ? ' used' : ''));
    b.append(text('div', 'c-emoji', c.e), text('b', '', c.t), text('small', '', c.s), text('span', 'stamp', 'REDEEMED'));
    b.onclick = e => {
      if (b.classList.contains('used')) { msg.textContent = 'Already used! Nice try 😏 (…okay, ask me nicely and I might do it again.)'; return; }
      b.classList.add('used'); used.push(i); try { localStorage.setItem(KEYS, JSON.stringify(used)); } catch {}
      save('coupons', used.map(j => C.coupons[j].t));
      msg.textContent = `Redeemed: “${c.t}” ✅ ${LOVE}`; burst(e.clientX, e.clientY, 14);
      slot.replaceChildren(claimCard(`Coupon redeemed ${c.e}`, [c.s], c.t));
    };
    grid.appendChild(b);
  });
  const slot = el('div', 'claim-slot');
  s.append(msg, slot);
}

/* "Are you angry with me?" apology machine */
function buildAngry(app) {
  const s = section(app, 'Emergency button', 'Are you <span class="s">angry</span> with me?', 'Press this whenever I mess up. It has a 100% success rate. (Probably.)');
  const box = el('div', 'angry reveal'); s.appendChild(box);
  const face = text('span', 'angry-face', '😠'); const reply = el('p', 'angry-reply');
  const row = el('div', 'row'); const yes = text('button', 'btn', 'Yes, I am angry 😤'); const no = text('button', 'btn-ghost', 'No, I love you 🥰');
  row.append(yes, no); box.append(face, reply, row);
  const faces = ['😠', '😤', '😒', '😑', '🙂', '😊'];
  let k = 0;
  yes.onclick = e => {
    reply.textContent = C.apologies[k % C.apologies.length]; k++;
    face.textContent = faces[Math.min(k, faces.length - 1)]; face.style.transform = `scale(${1 + Math.min(k, 6) * .05})`;
    yes.textContent = k < 3 ? 'Still angry 😤' : k < 6 ? 'Hmm… still a little 🤏' : 'Okay fine, one more 😏';
    burst(e.clientX, e.clientY, 6); save('angryTaps', (R.angryTaps || 0) + 1);
  };
  const slot = el('div', 'claim-slot'); box.appendChild(slot);
  no.onclick = e => {
    face.textContent = '🥰'; face.style.transform = 'scale(1.2)'; reply.textContent = `Phew! Best news of my day. I love you too — more. ${LOVE}`;
    const taps = R.angryTaps || 0;
    if (taps) slot.replaceChildren(claimCard('Peace treaty signed 🕊️', [`Pressed "angry" ${taps} time${taps > 1 ? 's' : ''} before forgiving me`], 'An apology hug + your favourite snack 🍫'));
    save('forgiven', true);
    yes.textContent = 'Yes, I am angry 😤'; k = 0; const r = face.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 22);
  };
}

/* Report card: everything she answered and won, in one screenshot */
function buildReport(app) {
  const s = section(app, 'Your results', 'Your report <span class="s">card</span>', 'Everything you answered and won on this page, all in one place. Screenshot it and send it to me to claim ALL your rewards! 📸');
  const box = el('div', 'report reveal'); s.appendChild(box);
  const render = () => {
    const rows = [];
    rows.push(['🔐 Password', tries ? `Guessed after ${tries + 1} tries` : 'Guessed on the first try! 😍']);
    rows.push(['❤️ Fill my heart', R.heart ? 'Filled! 25 kisses owed 😘' : 'Not played yet']);
    rows.push(['📝 Quiz', R.quiz?.length ? '100% (rigged, obviously)' : 'Not played yet']);
    (R.quiz || []).forEach(a => rows.push(['   ' + a.q, a.a]));
    rows.push(['💋 Kiss game', R.kissBest != null ? `Best: ${R.kissBest} kisses (${R.kissPlays} game${R.kissPlays > 1 ? 's' : ''})` : 'Not played yet']);
    rows.push(['🎡 Date night', R.wheel?.length ? R.wheel.at(-1) : 'Not spun yet']);
    rows.push(['🪙 Scratch card', R.scratch ? 'Won a dinner date!' : 'Not scratched yet']);
    rows.push(['🎟️ Coupons', R.coupons?.length ? R.coupons.join(', ') : 'None redeemed yet']);
    rows.push(['😠 Angry button', R.angryTaps ? `Pressed ${R.angryTaps}× ${R.forgiven ? '— forgiven me ✅' : '— still deciding 😬'}` : 'Never angry 😇']);
    rows.push(['💍 Forever?', R.forever != null ? `YES! ${R.forever ? `(after dodging "No" ${R.forever}×)` : '(instantly)'}` : 'Still to answer… scroll down 👇']);
    box.replaceChildren(claimCard(`${C.her}'s Report Card 📋`, rows.map(([a, b]) => `${a.trim().startsWith('Who') || a.startsWith('   ') ? '   • ' + a.trim() : a}: ${b}`), 'All of the above + me, forever 💞'));
  };
  render(); reportHooks.push(render);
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
