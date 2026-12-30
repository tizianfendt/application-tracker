// "Job Hunt": a tiny flappy game. Collect money, avoid everything from the current employer.
// The employer's name comes from the CV saved in this browser (see app.js), never from this file.
// An invite slides in after 30 seconds in the tool, once per visit. Also opens by typing "play".
(function () {
  const BEST = 'app-tracker-hunt-best', SEEN = 'app-tracker-hunt-seen', AFTER = 30, W = 340, H = 240, X = 70, R = 16;
  const BLING = ['box', 'box', 'bangle', 'bangle', '💍', '⌚️', '🐆'];
  const OUCH = ['Too shiny!', 'Not again!', 'Bling!', 'Ugh, sparkles!'];
  const VERDICTS = [[0, 'Warming up. Your wallet believes in you.'], [5, 'Nice hunting! That’s a raise already.'], [12, 'Wow. You negotiate like a pro.'], [25, 'Legendary. Put this on your CV. (Don’t.)']];
  const NAME = 'app-tracker-hunt-name', escape = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const store = (s, k, v) => { try { return v === undefined ? s().getItem(k) : s().setItem(k, v); } catch { return null; } };
  const local = () => localStorage, session = () => sessionStorage;

  const css = document.createElement('style');
  css.textContent = `
#hunt{position:fixed;right:16px;bottom:16px;z-index:16;width:min(372px,calc(100vw - 32px));background:var(--ink);color:var(--bg);border-radius:28px;padding:16px;box-shadow:0 16px 44px rgba(0,0,0,.35);transform:translate(110%,40%) rotate(8deg);visibility:hidden;transition:transform .55s cubic-bezier(.3,1.35,.5,1),visibility .55s}
#hunt.on{transform:none;visibility:visible}
#hunt .top2{display:flex;align-items:center;gap:12px}
#hunt h2{margin:0;font-size:20px;line-height:1.15;margin-inline-end:auto}
#hunt p{margin:4px 0 0;font-size:15px}
#hunt button{min-height:44px;font-size:15px;padding:8px 18px;background:var(--c-offer);color:var(--tile-ink)}
#hunt button.quiet{background:transparent;color:inherit;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--bg) 30%,transparent)}
#hunt button.x{width:44px;padding:0;flex:none;font-size:20px}
#hunt .rules{list-style:none;margin:12px 0 0;padding:0;display:grid;gap:6px;font-size:15px;font-weight:500}
#hunt .rules li{border-radius:14px;padding:8px 12px;background:var(--c-offer);color:var(--tile-ink)}
#hunt .rules li+li{background:var(--c-interview)}
#hunt{max-height:calc(100dvh - 32px);overflow-y:auto}
#hunt.done .rules{display:none}
#hunt .board{list-style:none;margin:12px 0 0;padding:0;font-size:15px;font-weight:500}
#hunt .board li{display:flex;gap:10px;padding:7px 12px;border-radius:12px}
#hunt .board li.me{background:color-mix(in srgb,var(--bg) 14%,transparent);font-weight:700}
#hunt .board li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-inline-end:auto}
#hunt form{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
#hunt form label{flex-basis:100%;margin:0;color:inherit}
#hunt form input{flex:1 1 140px;min-height:44px;padding:8px 14px;background:var(--bg);color:var(--ink)}
#hunt button.link{background:none;box-shadow:none;color:inherit;opacity:.7;padding:0 12px;font-size:13px;font-weight:500;text-decoration:underline}
#hunt .acts{display:flex;gap:8px;margin-top:14px}
#hunt canvas{display:block;width:100%;aspect-ratio:${W}/${H};margin-top:12px;border-radius:18px;background:#6f9dff;touch-action:none;cursor:pointer}
@media(max-width:1000px){#hunt{bottom:104px;max-height:calc(100dvh - 120px)}}
@media(max-height:760px){#hunt.done canvas{display:none}}
@media(prefers-reduced-motion:reduce){#hunt{transition:none}}`;
  document.head.append(css);
  const box = document.createElement('section'); box.id = 'hunt'; box.setAttribute('aria-label', 'Mini game: Job Hunt');
  document.body.append(box);

  // Extra obstacles for one particular employer: [text, look]. Encrypted with that employer's name,
  // so this public file does not reveal it; only a browser whose saved CV names it can read the list.
  const SEALED = '4V5jqJhY/cNLuu6kU6b6PjR6Erp3sbkhhefQrciRWtVncIlCV286ECTSQn4Ichbv2BurP3QLEm9MwuKIymXI20cBII5fZWEJ0xGVkwFDQeEUkXh7dC6ayGkebd224V4syFnC9NkoftfVDibNlmSQDenvhm/KEiV4xZ6JkBf1YtDmrh2uEoUILLPJqD5z2Z51xjhFU1u0QQ3+idZFa7ybqIvFx3LmewhO2ZwA+NoWGITkMybjK6rx47virWT5';
  let names = [], tried = '';
  async function unseal() {
    const key = boss().toLowerCase(); if (key === tried) return; tried = key; names = []; if (!key) return;
    try {
      const raw = Uint8Array.from(atob(SEALED), c => c.charCodeAt(0));
      const k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hunt:' + key)), 'AES-GCM', false, ['decrypt']);
      names = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, k, raw.slice(12))));
    } catch {} // another employer: the emoji obstacles are enough
  }
  const RULES = '<ul class="rules"><li><b>Collect</b> money 💶 💰</li><li><b>Avoid</b> <span></span> 💍 ⌚️ 🐆</li></ul>';
  const boss = () => { try { return String(window.JobHunt.employer?.() || '').slice(0, 24); } catch { return ''; } };
  const name = () => { box.querySelector('.rules span').textContent = boss() ? `everything ${boss()}` : 'everything shiny'; };
  let g = null, raf = 0, rounds = 0, back = null;
  const best = () => +store(local, BEST) || 0;
  // ---------- scoreboard ----------
  const player = () => store(local, NAME) || '', same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const fetchScores = entry => Promise.resolve(window.JobHunt.scores?.(entry) ?? null).catch(() => null);
  function tease(list) {
    const me = player(), mine = list.find(s => same(s.name, me)), rival = list.find(s => !same(s.name, me)); if (!rival) return '';
    if (!mine) return `${rival.name} has collected ${rival.score}. Can you beat that?`;
    const d = rival.score - mine.score;
    return d > 0 ? `${rival.name} is ${d} ahead of you. Going to let that slide?` : d < 0 ? `You’re ${-d} ahead of ${rival.name}. Keep it that way!` : `You and ${rival.name} are tied. Awkward.`;
  }
  // el: where the board goes; asks for a name first, once per browser
  async function showScores(el) {
    const me = player();
    if (!me) {
      el.innerHTML = '<form><label for="huntName">Who’s playing? Your name goes on the scoreboard.</label><input id="huntName" maxlength="20" autocomplete="off" required><button>Save</button></form>';
      return;
    }
    // always sends the best score, so one that could not be sent earlier is made up for
    const list = await fetchScores(best() ? { name: me, score: best() } : {});
    if (!el.isConnected) return;
    if (!list) { el.innerHTML = '<p>The scoreboard is out of reach right now. Your best score is saved here.</p>'; return; }
    const at = list.findIndex(s => same(s.name, me)), rows = list.map((s, i) => ({ ...s, i })).filter(s => s.i < 5 || s.i === at);
    el.innerHTML = `<ol class="board">${rows.map(s => `<li${s.i === at ? ' class="me"' : ''}>${s.i === 0 ? '👑' : s.i + 1 + '.'} <span>${escape(s.name)}</span> ${+s.score}</li>`).join('')}</ol>${list.length > 1 ? `<p>${escape(tease(list))}</p>` : ''}<button type="button" class="link" data-g="rename">Not ${escape(me)}?</button>`;
  }
  function invite() {
    store(session, SEEN, '1'); document.getElementById('buddy')?.classList.remove('on');
    box.innerHTML = '<div class="top2"><h2>Quick job hunt?</h2></div>' + RULES + '<div class="acts"><button type="button" data-g="play">Play</button><button type="button" class="quiet" data-g="close">Not now</button></div>';
    box.classList.remove('done'); name(); box.classList.add('on');
    const h = box.querySelector('h2');
    fetchScores({}).then(l => { const t = l && tease(l); if (t && h.isConnected) { const p = document.createElement('p'); p.textContent = t; box.querySelector('.top2').after(p); } });
  }
  function play() {
    if (!box.contains(document.activeElement)) back = document.activeElement;
    box.innerHTML = '<div class="top2"><h2>Job Hunt</h2><button type="button" class="quiet x" data-g="close" aria-label="Close game">×</button></div>' + RULES + '<canvas tabindex="0" aria-label="Game. Press space or tap to fly."></canvas>';
    box.classList.remove('done'); name(); unseal(); box.classList.add('on');
    const c = box.querySelector('canvas'), d = window.devicePixelRatio || 1; c.width = W * d; c.height = H * d;
    const ctx = c.getContext('2d'); ctx.scale(d, d);
    // waits for the first tap, so nobody loses a heart while looking for the button
    g = { ctx, on: false, over: false, y: H / 2, v: 0, t: 0, next: .4, score: 0, lives: 3, safe: 0, things: [], pops: [] };
    c.focus({ preventScroll: true }); cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(frame);
  }
  function close() {
    cancelAnimationFrame(raf); g = null; box.classList.remove('on');
    if (back?.isConnected) back.focus({ preventScroll: true }); back = null;
  }
  function flap() { if (!g) return; if (g.over) { if (g.t > g.end + .6) play(); return; } g.on = true; g.v = -255; }

  function step(dt) {
    g.t += dt; g.v += 760 * dt; g.y += g.v * dt;
    if (g.y > H - R) { g.y = H - R; g.v = -190; } if (g.y < R) { g.y = R; g.v = 0; }
    const speed = 115 + Math.min(110, g.t * 2.2);
    if ((g.next -= dt) <= 0) {
      const job = Math.random() < .55, named = !job && names.length && Math.random() < .6 ? pick(names) : null;
      const text = job ? (Math.random() < .15 ? '💰' : '💶') : named ? named[0] : pick(BLING);
      g.things.push({ job, text, look: named?.[1], w: job ? 26 : named ? plateWidth(g.ctx, ...named) : 34, x: W + 20, y: 26 + Math.random() * (H - 52) });
      g.next = Math.max(.55, 1.05 - g.t * .008);
    }
    for (const o of g.things) {
      o.x -= speed * dt; if (o.gone) continue;
      const dx = Math.max(o.x - X, 0, X - (o.x + o.w)), dy = Math.max(Math.abs(o.y - g.y) - 13, 0);
      if (dx * dx + dy * dy > (R - 3) ** 2) continue;
      if (o.job) { o.gone = true; const n = o.text === '💶' ? 1 : 3; g.score += n; g.pops.push({ text: '+' + n, x: o.x, y: o.y, t: 0 }); }
      else if (g.t > g.safe) { g.lives--; g.safe = g.t + 1.3; g.pops.push({ text: pick(OUCH), x: X, y: g.y - 20, t: 0 }); if (!g.lives) return finish(); }
    }
    g.things = g.things.filter(o => !o.gone && o.x + o.w > -10);
    for (const p of g.pops) p.t += dt; g.pops = g.pops.filter(p => p.t < .8);
  }
  function finish() {
    g.over = true; g.end = g.t; rounds++; g.record = g.score > best(); if (g.record) store(local, BEST, String(g.score));
    const v = VERDICTS.filter(x => g.score >= x[0]).pop()[1];
    const p = document.createElement('div'); p.setAttribute('role', 'status');
    p.innerHTML = `<p><strong>${g.score} collected${g.record ? ', new record!' : ` · best ${best()}`}</strong><br>${rounds % 3 ? v : 'Deal: one more application, then another round?'}</p><div class="scores"></div><div class="acts"><button type="button" data-g="play">Again</button><button type="button" class="quiet" data-g="close">Back to the real hunt</button></div>`;
    box.append(p); box.classList.add('done'); showScores(p.querySelector('.scores'));
  }
  // name plates: [font, text colour, background, corner radius, space left, space right]
  const LOOKS = {
    spots: ['italic 700 16px Georgia,serif', '#111', '#e9b44c', 14, 14, 14], dial: ['600 14px Georgia,serif', '#1b2a4a', '#fbf6e6', 3, 16, 16],
    nail: ['700 12px "Instrument Sans",sans-serif', '#4a3200', '#f0c75e', 5, 14, 20], screws: ['800 14px "Instrument Sans",sans-serif', '#4a3200', '#f0c75e', 14, 28, 28],
    trio: ['italic 600 16px Georgia,serif', '#111', '#f0c75e', 14, 14, 14], steel: ['700 13px "Instrument Sans",sans-serif', '#1c2430', '#cfd6dd', 6, 18, 18],
    blue: ['600 13px Georgia,serif', '#fff', '#12306b', 14, 14, 30], studs: ['800 13px "Instrument Sans",sans-serif', '#fff', '#a65a4a', 2, 14, 14]
  };
  function plateWidth(ctx, text, look) { const l = LOOKS[look]; ctx.font = l[0]; return ctx.measureText(text).width + l[4] + l[5]; }
  function plate(ctx, o) {
    const [font, ink, bg, r, left] = LOOKS[o.look], { x, w } = o, y = o.y, t = y - 14;
    const dot = (cx, cy, rad, f) => { ctx.fillStyle = f; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.fill(); };
    const line = (a, b, c, d, f, lw) => { ctx.strokeStyle = f; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); };
    if (o.look === 'studs') for (let i = x + 7; i < x + w - 3; i += 11) for (const s of [-1, 1]) { ctx.fillStyle = '#e8b7a5'; ctx.beginPath(); ctx.moveTo(i - 5, y + s * 13); ctx.lineTo(i, y + s * 20); ctx.lineTo(i + 5, y + s * 13); ctx.fill(); }
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, t, w, 28, r); ctx.fillStyle = bg; ctx.fill(); ctx.clip();
    if (o.look === 'spots') for (let i = 0; i < w / 9; i++) dot(x + 4 + i * 9, y + (i % 2 ? -10 : 10) + (i % 3), 2.6, 'rgba(60,30,0,.75)');
    if (o.look === 'trio') { ctx.fillStyle = '#f4f4f4'; ctx.fillRect(x, t, w, 9); ctx.fillStyle = '#eeb09a'; ctx.fillRect(x, t + 19, w, 9); }
    if (o.look === 'steel') for (const cx of [x + 6, x + w - 6]) for (const cy of [y - 8, y + 8]) dot(cx, cy, 2.2, '#77828e');
    ctx.restore();
    if (o.look === 'dial') { ctx.strokeStyle = '#1b2a4a'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 3, t + 3, w - 6, 22); for (let i = x + 10; i < x + w - 6; i += 9) { line(i, t + 3, i, t + 6, '#1b2a4a', 1); line(i, t + 22, i, t + 25, '#1b2a4a', 1); } dot(x + w + 2, y, 3.5, '#c9a13b'); }
    if (o.look === 'nail') { ctx.fillStyle = '#c9962c'; ctx.beginPath(); ctx.roundRect(x - 5, y - 17, 8, 34, 3); ctx.fill(); ctx.fillStyle = '#f0c75e'; ctx.beginPath(); ctx.moveTo(x + w - 3, y - 13); ctx.lineTo(x + w + 13, y); ctx.lineTo(x + w - 3, y + 13); ctx.fill(); }
    if (o.look === 'screws') for (const cx of [x + 14, x + w - 14]) { dot(cx, y, 7, '#c9962c'); line(cx - 4, y - 4, cx + 4, y + 4, '#4a3200', 2); }
    if (o.look === 'blue') { dot(x + w - 14, y, 8, '#5fa0ff'); dot(x + w - 16.5, y - 3, 2.5, '#fff'); }
    ctx.font = font; ctx.fillStyle = ink; ctx.fillText(o.text, x + left, y + 1);
  }
  function bling(ctx, o) {
    const cx = o.x + 17, y = o.y + Math.sin(g.t * 4 + o.w) * 2; ctx.fillStyle = '#111';
    if (o.text === 'box') { // red jewellery box with a gold edge
      ctx.fillStyle = '#b3122b'; ctx.beginPath(); ctx.roundRect(o.x, y - 13, 34, 27, 5); ctx.fill();
      ctx.strokeStyle = '#f0c75e'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(o.x + 3, y - 10, 28, 21, 3); ctx.moveTo(o.x + 3, y - 2); ctx.lineTo(o.x + 31, y - 2); ctx.stroke();
      ctx.fillStyle = '#f0c75e'; ctx.beginPath(); ctx.arc(cx, y - 2, 3, 0, 7); ctx.fill();
    } else if (o.text === 'bangle') {
      ctx.strokeStyle = '#a87716'; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(cx, y, 13, 11, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#f0c75e'; ctx.lineWidth = 5.5; ctx.stroke();
    } else { ctx.font = '28px sans-serif'; ctx.fillText(o.text, o.x, y); }
    const s = (g.t * 1.6 + o.w / 9) % 1; ctx.fillStyle = `rgba(255,255,255,${1 - s})`; ctx.font = `${8 + s * 8}px sans-serif`; ctx.fillText('✦', o.x + 26, y - 12);
  }
  function draw() {
    const { ctx } = g; ctx.fillStyle = '#6f9dff'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.28)'; // skyline drifting by
    for (let i = 0; i < 9; i++) { const x = ((i * 52 - g.t * 22) % 468 + 468) % 468 - 60, h = 34 + (i * 37) % 58; ctx.fillRect(x, H - h, 40, h); }
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    for (const o of g.things) {
      if (o.job) { ctx.font = '24px sans-serif'; ctx.fillStyle = '#111'; ctx.fillText(o.text, o.x, o.y); continue; }
      if (o.look) plate(ctx, o); else bling(ctx, o);
    }
    ctx.save(); ctx.translate(X, g.y); ctx.rotate(Math.max(-.4, Math.min(.5, g.v / 700)));
    ctx.globalAlpha = g.t < g.safe && !g.over && Math.floor(g.t * 10) % 2 ? .4 : 1;
    const dot = (x, y, r, f) => { ctx.fillStyle = f; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    dot(0, 0, R, '#c3f86b'); for (const x of [-3, 8]) { dot(x, -4, 5, '#fff'); dot(x + 1.5, -4, 2.2, '#111'); }
    ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); if (g.over) ctx.arc(3, 9, 4, Math.PI, 0); else ctx.arc(3, 4, 5, .2, Math.PI - .2); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#111'; ctx.font = '700 15px "Instrument Sans",sans-serif';
    for (const p of g.pops) ctx.fillText(p.text, p.x, p.y - p.t * 30);
    ctx.fillText(`💶 ${g.score}`, 12, 18); ctx.textAlign = 'right'; ctx.fillText('💚'.repeat(g.lives), W - 10, 18);
    if (!g.on) { ctx.textAlign = 'center'; ctx.font = '700 18px "Instrument Sans",sans-serif'; ctx.fillText('Tap or press space to fly', W / 2 + 20, H / 2 - 36); }
  }
  let last = 0;
  function frame(now) {
    if (!g) return; const dt = Math.min(.04, last ? (now - last) / 1000 : 0); last = now;
    if (g.over) g.t += dt; else if (g.on && !document.hidden) step(dt);
    draw(); raf = requestAnimationFrame(frame);
  }

  box.addEventListener('click', e => { const a = e.target.closest('[data-g]')?.dataset.g; if (a === 'play') play(); if (a === 'close') close();
    // a new name starts with the round just played, not with the other player's best
    if (a === 'rename') { store(local, NAME, ''); store(local, BEST, String(g?.score || 0)); showScores(e.target.closest('.scores')); box.querySelector('#huntName').focus(); } });
  box.addEventListener('submit', e => { e.preventDefault(); const n = box.querySelector('#huntName').value.replace(/\s+/g, ' ').trim().slice(0, 20).trim(); if (n) { store(local, NAME, n); showScores(e.target.closest('.scores')); } });
  box.addEventListener('pointerdown', e => { if (e.target.tagName === 'CANVAS') { e.preventDefault(); e.target.focus({ preventScroll: true }); flap(); } });
  box.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); return; }
    if (e.target.tagName === 'CANVAS' && (e.key === ' ' || e.key === 'ArrowUp')) { e.preventDefault(); if (!e.repeat) flap(); }
  });

  const allowed = () => window.Eggs?.enabled() && !document.documentElement.classList.contains('locked') && !document.hidden;
  const busy = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  let seconds = 0;
  const clock = setInterval(() => {
    if (store(session, SEEN)) { clearInterval(clock); return; }
    if (allowed() && ++seconds >= AFTER && !busy() && !box.classList.contains('on')) { clearInterval(clock); invite(); }
  }, 1000);
  window.JobHunt = { employer: null, scores: null, play: () => { if (allowed()) play(); }, isOpen: () => box.classList.contains('on'), close, state: () => g };
})();
