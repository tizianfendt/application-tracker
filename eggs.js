// Small surprises. Purely decorative: nothing here touches applications, letters or the CV.
// Switched off under "Your details"; movement is skipped when the system asks for reduced motion.
(function () {
  const OFF = 'app-tracker-eggs-off', IDLE = 60000;
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const on = () => get(OFF) !== '1', still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const open = () => !document.documentElement.classList.contains('locked');
  const say = m => window.Eggs.toast?.(m);

  const css = document.createElement('style');
  css.textContent = `
#fx{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:15}
#fx>span{position:absolute;line-height:1;will-change:transform}
#buddy{position:fixed;right:-6px;bottom:150px;z-index:14;display:flex;align-items:center;gap:10px;transform:translateX(110%);visibility:hidden;transition:transform .5s cubic-bezier(.3,1.5,.5,1),visibility .5s}
#buddy.on{transform:none;visibility:visible}
#buddy p{margin:0;max-width:210px;background:var(--ink);color:var(--bg);border-radius:18px;padding:10px 14px;font-size:15px;font-weight:600;line-height:1.3}
#buddy button{width:84px;height:84px;min-height:0;padding:0;border-radius:50% 0 0 50%;background:var(--c-offer);position:relative;flex:none}
#buddy button::after{content:"";position:absolute;left:30px;top:52px;width:20px;height:9px;border:3px solid #111;border-top:0;border-radius:0 0 20px 20px}
#buddy i{position:absolute;top:24px;width:22px;height:22px;border-radius:50%;background:#fff;display:grid;place-items:center}
#buddy i:first-child{left:16px}#buddy i:nth-child(2){left:42px}
#buddy i::after{content:"";width:9px;height:9px;border-radius:50%;background:#111;transform:translate(var(--ex,0),var(--ey,0))}
#buddy.gig button{animation:gig .4s 2}
.egg-no{animation:no .45s}.egg-spin{animation:spin .9s cubic-bezier(.3,1.4,.5,1)}
@keyframes gig{25%{transform:rotate(-9deg)}75%{transform:rotate(9deg)}}
@keyframes no{20%,60%{transform:translateX(-10px)}40%,80%{transform:translateX(10px)}}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){#buddy{transition:none}}`;
  document.head.append(css);
  const fx = Object.assign(document.createElement('div'), { id: 'fx' }); fx.setAttribute('aria-hidden', 'true');
  const buddy = Object.assign(document.createElement('div'), { id: 'buddy', innerHTML: '<p></p><button type="button" tabindex="-1" aria-label="Poke"><i></i><i></i></button>' });
  buddy.setAttribute('aria-hidden', 'true');
  document.body.append(fx, buddy);

  function fly(char, frames, opts, style) {
    const s = document.createElement('span'); s.textContent = char; Object.assign(s.style, style); fx.append(s);
    s.animate(frames, { fill: 'both', ...opts }).finished.finally(() => s.remove());
  }
  function rain(chars, n = 32) {
    if (still()) return;
    for (let i = 0; i < n; i++) fly(pick(chars), [{ transform: 'translateY(-60px)' }, { transform: `translate(${Math.random() * 160 - 80}px,${innerHeight + 80}px) rotate(${Math.random() * 720 - 360}deg)` }],
      { duration: 1800 + Math.random() * 1600, delay: Math.random() * 700, easing: 'cubic-bezier(.3,.1,.7,1)' }, { left: Math.random() * 100 + '%', top: 0, fontSize: 20 + Math.random() * 22 + 'px' });
  }
  function plane() {
    if (still()) return;
    fly('✈️', [{ transform: 'translate(-80px,0) rotate(8deg)' }, { transform: `translate(${innerWidth * .45}px,-${innerHeight * .3}px) rotate(-14deg)`, offset: .5 }, { transform: `translate(${innerWidth + 80}px,-${innerHeight * .75}px) rotate(-4deg)` }], { duration: 2200, easing: 'ease-in-out' }, { left: 0, top: '80%', fontSize: '52px' });
  }

  // ---------- one minute without touching anything ----------
  const NAPS = ['Still there? The cover letter misses you.', 'I counted the bullet points. Twice.', 'Blink if you need a coffee.', 'Don’t mind me. Just guarding your CV.', 'Is it snack time? It feels like snack time.', 'I practised my handshake. I have no hands.', 'Psst. You’re doing great.'];
  const GIGGLES = ['Hihi, that tickles!', 'Hey! I’m working here.', 'Again! Again!', 'Okay, now back to being brilliant.'];
  let timer = null, pokes = 0;
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && document.activeElement.value;
  function nap() { if (on() && open() && !document.hidden && !window.JobHunt?.isOpen()) { pokes = 0; buddy.querySelector('p').textContent = pick(NAPS); buddy.classList.add('on'); } }
  function awake(e) {
    clearTimeout(timer); timer = setTimeout(nap, IDLE);
    if (!buddy.classList.contains('on')) return;
    if (e?.type === 'pointermove') { // it watches the pointer instead of running away
      const r = buddy.querySelector('button').getBoundingClientRect(), a = Math.atan2(e.clientY - r.top - 35, e.clientX - r.left - 40);
      buddy.style.setProperty('--ex', Math.cos(a) * 5 + 'px'); buddy.style.setProperty('--ey', Math.sin(a) * 5 + 'px'); return;
    }
    if (!buddy.contains(e?.target)) buddy.classList.remove('on');
  }
  for (const t of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'wheel']) addEventListener(t, awake, { passive: true, capture: true });
  awake();
  buddy.querySelector('button').onclick = () => {
    buddy.querySelector('p').textContent = GIGGLES[Math.min(pokes++, GIGGLES.length - 1)];
    buddy.classList.remove('gig'); void buddy.offsetWidth; buddy.classList.add('gig');
    if (pokes >= GIGGLES.length) setTimeout(() => buddy.classList.remove('on'), 1600);
  };

  // ---------- leaving the tab ----------
  let title = null;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && on() && open()) { title = document.title; document.title = pick(['Psst… come back!', 'Your dream job is waiting', 'I’ll just wait here then']); }
    else if (title !== null) { document.title = title; title = null; }
  });

  // ---------- secret words, typed anywhere outside a text field ----------
  const WORDS = { coffee: ['☕️', '🥐'], party: ['🪩', '🎉', '💃'], fashion: ['👠', '👜', '🕶️', '💅'], ciao: ['🍝', '🍕', '🤌'] };
  let typed = '';
  addEventListener('keydown', e => {
    if (!on() || !open() || e.key.length !== 1 || e.metaKey || e.ctrlKey || typing()) return;
    typed = (typed + e.key.toLowerCase()).slice(-10);
    if (typed.endsWith('play')) { typed = ''; window.JobHunt?.play(); return; }
    const w = Object.keys(WORDS).find(k => typed.endsWith(k)); if (w) { typed = ''; rain(WORDS[w]); say(pick(['You found one!', 'Shh, that’s a secret.'])); }
  });

  // ---------- the headline ----------
  let taps = 0, tapTimer = null;
  document.querySelector('header h1')?.addEventListener('click', () => {
    if (!on()) return; clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps = 0; }, 1500);
    if (++taps === 5) { taps = 0; say('You caught it! One job, slightly out of breath.'); if (!still()) { const y = innerHeight * .3; fly('💼', [{ transform: 'translateX(-80px)' }, { transform: `translate(${innerWidth * .5}px,-40px) rotate(20deg)` }, { transform: `translateX(${innerWidth + 80}px)` }], { duration: 1800 }, { left: 0, top: y + 'px', fontSize: '46px' }); fly('🕵️‍♀️', [{ transform: 'translateX(-80px)' }, { transform: `translateX(${innerWidth + 80}px)` }], { duration: 2000, delay: 350 }, { left: 0, top: y + 'px', fontSize: '46px' }); } }
  });

  const WAITS = ['Bribing the adjectives…', 'Removing the word “passionate” for the third time…', 'Ironing the paragraphs…', 'Asking the commas to behave…', 'Polishing your best side…', 'Practising a firm digital handshake…', 'Making “synergy” leave the room…', 'Adding just a pinch of charm…'];
  let wrong = 0;
  window.Eggs = {
    toast: null, enabled: on, enable: v => { if (v) { try { localStorage.removeItem(OFF); } catch {} } else { set(OFF, '1'); buddy.classList.remove('on'); window.JobHunt?.close(); } },
    // keeps the real first message for a moment, then jokes; stops as soon as anything else writes to the line
    wait(el) {
      if (!on()) return; let last = el.textContent; const pool = [...WAITS].sort(() => Math.random() - .5); let i = 0;
      const t = setInterval(() => { if (el.textContent !== last || !el.isConnected) { clearInterval(t); return; } last = el.textContent = pool[i++ % pool.length]; }, 5000);
    },
    status(s) {
      if (!on()) return;
      if (s === 'applied') { plane(); say(pick(['And off it goes! Fingers crossed.', 'Sent! Someone’s inbox just got prettier.'])); }
      if (s === 'interview') { rain(['👏', '✨'], 22); say('They want to meet you! Of course they do.'); }
      if (s === 'offer') { rain(['🍾', '🎉', '🥂', '💚'], 60); say('AN OFFER! Everybody dance now!'); }
    },
    score(ring) { if (!on()) return; if (!still()) { ring.classList.add('egg-spin'); rain(['✨', '💚'], 16); } say('Strong application! The ring is doing a little spin for you.'); },
    wrongPass(form) {
      if (!on()) return null; if (!still()) { form.classList.remove('egg-no'); void form.offsetWidth; form.classList.add('egg-no'); }
      return ['Nope, that’s not it.', 'Close! Or not. I can’t tell you.', 'Is this really you? Try once more.', 'Deep breath. Check caps lock.'][Math.min(wrong++, 3)];
    }
  };
  // once per night
  const h = new Date().getHours(), day = new Date().toDateString();
  if (h < 5 && on() && open() && get('app-tracker-night') !== day) { set('app-tracker-night', day); setTimeout(() => say('Recruiters are asleep. You could be too.'), 1500); }
})();
