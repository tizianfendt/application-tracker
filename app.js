{
const $ = id => document.getElementById(id);
const STATUSES = [
  ['interested', 'Interested'], ['preparing', 'Preparing'], ['applied', 'Applied'],
  ['interview', 'Interview'], ['offer', 'Offer'], ['closed', 'Closed']
];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const parseDay = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const daysFrom = s => { const d = parseDay(s); if (!d) return null; const t = parseDay(today()); return Math.round((d - t) / 864e5); };
const uid = () => 'job-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const words = t => (String(t).match(/\S+/g) || []).length;

// ---------- state ----------
const state = { jobs: {}, profile: null, openId: null, loaded: false };
const profile = () => ({ ...window.DEFAULT_PROFILE, ...(state.profile || {}) });

// ---------- storage (this browser only) ----------
const LS = 'app-tracker-v1', PASS = 'app-tracker-passcode';
function lsRead() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } }
function lsWrite() {
  try { localStorage.setItem(LS, JSON.stringify({ jobs: state.jobs, profile: state.profile })); banner(''); }
  catch { banner('Could not save in this browser (storage full or blocked) — download a backup under “Your details”.'); }
}
let saveTimer = null;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(lsWrite, 300); }
addEventListener('pagehide', () => { if (saveTimer) { clearTimeout(saveTimer); lsWrite(); } });
function banner(msg) { const b = $('banner'); b.textContent = msg; b.hidden = !msg; }

function initStorage() {
  const s = lsRead(); state.jobs = s.jobs || {}; state.profile = s.profile || null; state.loaded = true;
}

// ---------- board ----------
const LABEL = Object.fromEntries(STATUSES);
function renderStats() {
  const all = Object.values(state.jobs);
  const n = k => all.filter(j => j.status === k).length;
  const active = all.filter(j => j.status !== 'closed').length;
  const bits = [active ? `${active} active` : 'Nothing tracked yet'];
  if (n('interview')) bits.push(`${n('interview')} interview${n('interview') > 1 ? 's' : ''}`);
  if (n('offer')) bits.push(`${n('offer')} offer${n('offer') > 1 ? 's' : ''}`);
  $('hSub').textContent = bits.join(' · ');
  // Up next: deadlines within 7 days and follow-ups due
  const todo = [];
  for (const j of all) {
    if (['interested', 'preparing'].includes(j.status) && j.deadline) { const d = daysFrom(j.deadline); if (d !== null && d <= 7) todo.push({ j, d, t: d < 0 ? 'Deadline passed' : d === 0 ? 'Due today' : `Due in ${d} d`, c: d <= 2 ? 'interview' : 'applied' }); }
    if (j.status === 'applied' && j.applied) { const d = -daysFrom(j.applied); if (d >= 14) todo.push({ j, d: 100 - d, t: 'Follow up', c: 'preparing' }); }
  }
  todo.sort((x, y) => x.d - y.d);
  $('upnext').hidden = !todo.length || !!state.openId || location.hash === '#profile';
  $('upnext').innerHTML = todo.slice(0, 8).map(x => `<button data-id="${esc(x.j.id)}"><b style="background:var(--c-${x.c})">${esc(x.t)}</b>${esc(x.j.company || 'Untitled')}</button>`).join('');
}
$('upnext').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) openJob(b.dataset.id); });
function renderSetup() {
  const p = profile(); let pass = ''; try { pass = localStorage.getItem(PASS) || ''; } catch {}
  const steps = [['Your name', !!p.name.trim()], ['CV facts', !!(p.cv_en || p.cv_de).trim()], ['Passcode', !!pass], ['Base letter (optional)', !!(p.base_en || p.base_de).trim()]];
  const done = steps.slice(0, 3).every(s => s[1]);
  $('setup').hidden = done;
  if (!done) $('setup').innerHTML = `<div><h2>Set up in two minutes</h2><div style="opacity:.75">Claude needs a few things before it can write your letters.</div><ul>${steps.map(([l, ok]) => `<li class="${ok ? 'ok' : ''}">${ok ? '✓ ' : ''}${esc(l)}</li>`).join('')}</ul></div><button data-setup="1">Add your details</button>`;
}
$('setup').addEventListener('click', e => { if (e.target.closest('[data-setup]')) location.hash = 'profile'; });
function cardHtml(j) {
  const chips = [];
  if (j.letter?.lang) chips.push(`<span class="chip">${j.letter.lang === 'de' ? 'DE' : 'EN'}</span>`);
  if (j.letter?.exported) chips.push('<span class="chip done">PDF ready</span>');
  if (['interested', 'preparing'].includes(j.status) && j.deadline) {
    const d = daysFrom(j.deadline);
    chips.push(`<span class="chip${d !== null && d <= 3 ? ' hot' : ''}">${d < 0 ? 'Deadline passed' : d === 0 ? 'Due today' : 'Due in ' + d + ' d'}</span>`);
  }
  if (j.status === 'applied' && j.applied) {
    const d = -daysFrom(j.applied);
    chips.push(`<span class="chip${d >= 14 ? ' hot' : ''}">${d === 0 ? 'Sent today' : d + ' d ago'}${d >= 14 ? ' · follow up' : ''}</span>`);
  }
  return `<button class="job" draggable="true" data-id="${esc(j.id)}"><div class="co">${esc(j.company || 'Untitled')}</div><div class="ro">${esc(j.role || '')}</div>${chips.length ? `<div class="meta">${chips.join('')}</div>` : ''}</button>`;
}
function renderBoard() {
  renderStats();
  const all = Object.values(state.jobs).sort((a, b) => (b.updated || 0) - (a.updated || 0));
  renderSetup();
  $('board').innerHTML = STATUSES.map(([k, label]) => {
    const list = all.filter(j => j.status === k);
    return `<section class="col${list.length || k === 'interested' ? '' : ' none'}" data-status="${k}" style="--c:var(--c-${k})"><div class="head"><b>${list.length}</b><span>${label}</span></div>${list.map(cardHtml).join('') || (k === 'interested' ? '' : '<div class="empty">Drag a card here</div>')}${k === 'interested' ? '<button class="add" data-add="1">+ Add a job</button>' : ''}</section>`;
  }).join('');
}
$('board').addEventListener('click', e => {
  const c = e.target.closest('.job'); if (c) return openJob(c.dataset.id);
  if (e.target.closest('[data-add]')) newJob();
});
$('board').addEventListener('dragstart', e => { const c = e.target.closest('.job'); if (c) e.dataTransfer.setData('text/plain', c.dataset.id); });
$('board').addEventListener('dragover', e => { const c = e.target.closest('.col'); if (c) { e.preventDefault(); c.classList.add('over'); } });
$('board').addEventListener('dragleave', e => { const c = e.target.closest('.col'); if (c && !c.contains(e.relatedTarget)) c.classList.remove('over'); });
$('board').addEventListener('drop', e => {
  const c = e.target.closest('.col'); if (!c) return; e.preventDefault();
  const j = state.jobs[e.dataTransfer.getData('text/plain')]; if (!j) return;
  setStatus(j, c.dataset.status); renderBoard();
});
function setStatus(j, s) {
  j.status = s;
  if (s === 'applied' && !j.applied) j.applied = today();
  touch(j);
}
function touch(j) { j.updated = Date.now(); save(); }

function newJob() {
  const j = { kind: 'job', id: uid(), status: 'interested', company: '', role: '', created: Date.now(), updated: Date.now(), letter: { lang: 'en', date: today(), text: '' } };
  state.jobs[j.id] = j; touch(j); openJob(j.id);
  setTimeout(() => $('fUrl').focus(), 50);
}
$('btnNew').onclick = newJob;

// ---------- routing ----------
function show(view) {
  $('home').hidden = view !== 'board'; $('detail').hidden = view !== 'detail'; $('profile').hidden = view !== 'profile';
  document.querySelector('header').hidden = view !== 'board'; renderStats();
  window.scrollTo(0, 0);
}
function openJob(id) { location.hash = id; }
function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'profile') { state.openId = null; fillProfile(); show('profile'); return; }
  if (h && state.jobs[h]) { state.openId = h; fillDetail(state.jobs[h]); show('detail'); return; }
  if (h && !state.loaded) return; // wait for data
  state.openId = null; show('board'); renderBoard();
}
addEventListener('hashchange', route);
$('btnBack').onclick = $('btnBack2').onclick = () => { location.hash = ''; };
$('btnProfile').onclick = () => { location.hash = 'profile'; };

// ---------- detail ----------
$('dStatus').innerHTML = STATUSES.map(([k, l]) => `<button type="button" data-s="${k}" style="--c:var(--c-${k})" aria-pressed="false">${l}</button>`).join('');
function statusUI(s) { for (const b of $('dStatus').children) b.setAttribute('aria-pressed', String(b.dataset.s === s)); }
const J = () => state.jobs[state.openId];
const FIELDS = { fCompany: 'company', fRole: 'role', fLocation: 'location', fContact: 'contact', fDeadline: 'deadline', fApplied: 'applied', fUrl: 'url', jd: 'jd', fNotes: 'notes' };
function fillDetail(j) {
  for (const [el, k] of Object.entries(FIELDS)) $(el).value = j[k] || '';
  statusUI(j.status);
  j.letter = j.letter || { lang: 'en', date: today(), text: '' };
  $('lLang').value = j.letter.lang || 'en';
  $('lDate').value = j.letter.date || today();
  $('lText').value = j.letter.text || '';
  $('eSubject').value = j.email?.subject || '';
  $('eBody').value = j.email?.body || '';
  $('btnUndo').disabled = !(j.history || []).length;
  ['anState', 'wrState', 'pdfState', 'cpState'].forEach(i => $(i).textContent = '');
  renderTitle(); renderAnalysis(); renderChanges(); renderKeywords(); updateUrl(); drawPreview();
}
function renderTitle() {
  const j = J(); const t = $('dTitle');
  t.textContent = j.company || 'New application';
  const s = document.createElement('small'); s.textContent = [j.role, j.location].filter(Boolean).join(' · ') || 'Paste the link and the ad text to start'; t.append(s);
}
function updateUrl() { const u = $('fUrl').value.trim(); const a = $('openUrl'); a.hidden = !/^https:\/\//i.test(u); if (!a.hidden) a.href = u; }
for (const [el, k] of Object.entries(FIELDS)) $(el).addEventListener('input', () => {
  const j = J(); if (!j) return; j[k] = $(el).value; touch(j);
  if (el === 'fCompany' || el === 'fRole' || el === 'fLocation') renderTitle();
  if (el === 'fUrl') updateUrl();
});
$('dStatus').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const j = J(); setStatus(j, b.dataset.s); statusUI(b.dataset.s); $('fApplied').value = j.applied || ''; };
$('btnDelete').onclick = () => {
  const b = $('btnDelete');
  if (b.dataset.armed) { const id = state.openId; delete state.jobs[id]; lsWrite(); location.hash = ''; b.textContent = 'Delete'; delete b.dataset.armed; return; }
  b.dataset.armed = 1; b.textContent = 'Tap again to delete'; setTimeout(() => { b.textContent = 'Delete'; delete b.dataset.armed; }, 3000);
};

// ---------- Claude ----------
// Claude runs through the owner's proxy (see /worker); the API key never reaches this page.
function parseJson(text) {
  const t = String(text || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  try { return JSON.parse(t); } catch {}
  const i = t.indexOf('{'), k = t.lastIndexOf('}');
  if (i >= 0 && k > i) { try { return JSON.parse(t.slice(i, k + 1)); } catch {} }
  throw { message: 'Claude returned no usable answer — try again.' };
}
async function ask(prompt, { modelTier = 'default', webSearch = false } = {}) {
  const url = window.TRACKER_CONFIG?.proxyUrl;
  if (!url) throw { message: 'Claude is not set up for this site yet (no proxy address in config.js).' };
  let pass = ''; try { pass = localStorage.getItem(PASS) || ''; } catch {}
  if (!pass) throw { code: 'passcode', message: 'Enter your passcode under “Your details” first.' };
  let r;
  try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Passcode': pass }, body: JSON.stringify({ prompt, tier: modelTier, webSearch }) }); }
  catch { throw { message: 'Could not reach Claude — check your internet connection.' }; }
  let body = null; try { body = await r.json(); } catch {}
  if (!r.ok) throw { code: body?.error?.code, message: body?.error?.message || 'Claude error ' + r.status + ' — try again.' };
  return parseJson(body?.text);
}
const claudeApi = { json: ask, limits: async () => ({ webSearch: true }) };
async function getSample() { return claudeApi; }
function busy(btn, on, label) {
  const t = [...btn.childNodes].reverse().find(n => n.nodeType === 3 && n.textContent.trim()); btn.disabled = on;
  if (!t) return;
  if (on) { btn.dataset.l = t.textContent; t.textContent = label; } else if (btn.dataset.l) t.textContent = btn.dataset.l;
}
function errText(e) { return e?.message || 'Something went wrong.'; }
// Status lines: say(id, msg, true) shows an error in red; any later plain update clears the red.
function say(id, msg, err) { const el = $(id); el.dataset.err = err ? '1' : '0'; el.classList.toggle('err', !!err); el.textContent = msg; }
for (const id of ['anState', 'wrState', 'pdfState', 'cpState', 'pState']) new MutationObserver(() => { const el = $(id); if (el.dataset.err === '1') el.dataset.err = '0'; else el.classList.remove('err'); }).observe($(id), { childList: true, characterData: true, subtree: true });

function renderAnalysis() {
  const a = J().analysis; const o = $('anOut');
  if (!a) { o.innerHTML = ''; return; }
  const src = (a.sources || []).filter(s => /^https:\/\//i.test(s.url || ''));
  o.innerHTML = `<div class="summary">${a.summary ? `<div>${esc(a.summary)}</div>` : ''}${(a.requirements || []).length ? `<ul class="reqs">${a.requirements.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}${src.length ? `<div class="note" style="margin-top:8px">Found via web search — check it matches the posting: ${src.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title || s.url)}</a>`).join(' · ')}</div>` : ''}</div>`;
}
const ANALYSE_FORMAT = `Return JSON only, with these keys:
{"company": string, "role": string (job title as written), "location": string, "language": "en" or "de" (the language the posting itself is written in), "contact_person": string (full name with Ms./Mr. or Frau/Herr if the ad names a person to address the application to, else ""), "deadline": "YYYY-MM-DD" or "", "summary": string (two sentences in English: what the role is and what the company does), "requirements": [up to 8 short strings in English: the most important requirements and keywords], "keywords": [up to 15 objects {"term": string, "cv": true, false or null}: the skills, tools, methods, qualifications and job-specific terms the posting stresses most, each "term" copied word for word from the posting (its language, spelling and wording; 1–4 words; no generic filler like "team" or "motivated"). "cv": true if the candidate's CV facts below clearly show it (the same thing in other words or in another language counts), false if they do not, null if no CV facts are given], "company_angle": string (one sentence in English on what makes this company/role distinctive, only from the ad)}`;

async function analyse(btn) {
  const j = J(); const text = $('jd').value.trim();
  if (text.length < 80) { say('anState', 'Paste the ad text first (or use “Find it online”).', true); return false; }
  busy(btn, true, 'Reading…'); $('anState').textContent = '';
  try {
    const s = await getSample();
    const r = await s.json(`You extract structured facts from a job posting. Use only what the posting says.\n${ANALYSE_FORMAT}\n\nJob posting${j.url ? ' (from ' + j.url + ')' : ''}:\n"""\n${text.slice(0, 20000)}\n"""${cvCheckBlock()}`, { modelTier: 'quick' });
    applyAnalysis(j, r);
    $('anState').textContent = 'Got it — details filled in below.';
    busy(btn, false); return true;
  } catch (e) { say('anState', errText(e), true); }
  busy(btn, false); return false;
}
$('btnAnalyse').onclick = () => analyse($('btnAnalyse'));
$('btnGo').onclick = async () => {
  const btn = $('btnGo'); btn.disabled = true;
  try {
    if (!(await analyse(btn))) return;
    await writeLetter();
    if ($('lText').value.trim()) $('lText').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  } finally { btn.disabled = false; }
};
$('btnSearch').onclick = async () => {
  const j = J(); const btn = $('btnSearch');
  const q = [$('fUrl').value.trim(), $('fCompany').value.trim(), $('fRole').value.trim()].filter(Boolean).join(' — ');
  if (!q) { say('anState', 'Enter the link, or the company and role, first.', true); return; }
  busy(btn, true, 'Searching…'); $('anState').textContent = 'This can take a minute.';
  try {
    const s = await getSample();
    const lim = await s.limits?.().catch(() => ({})) || {};
    if (!lim.webSearch) throw { message: 'Web search is not available here — please paste the ad text instead.' };
    const r = await s.json(`Find this job posting on the web: ${q}\nSearch for it (the company's career page, LinkedIn, StepStone, Indeed and similar). You cannot open the link directly, so search for the company and role. If you cannot find this exact posting, set "found": false and leave the other fields empty — never guess.\n${ANALYSE_FORMAT.replace('{', '{"found": boolean, "description": string (the posting text as completely as you found it, in its original language; tasks, requirements, what they offer, about the company), "sources": [{"url": string, "title": string}],')}${cvCheckBlock()}`, { webSearch: true, modelTier: 'default' });
    if (!r || r.found === false) { say('anState', 'Could not find that posting online — please paste the ad text.', true); }
    else {
      if (r.description && !$('jd').value.trim()) { $('jd').value = r.description; j.jd = r.description; }
      applyAnalysis(j, r);
      $('anState').textContent = 'Found — compare it with the original posting before you write.';
    }
  } catch (e) { say('anState', errText(e), true); }
  busy(btn, false);
};
function applyAnalysis(j, r) {
  if (!r || typeof r !== 'object') throw { message: 'Claude returned no usable answer — try again.' };
  const set = (k, v, el) => { if (v && !j[k]) { j[k] = String(v); $(el).value = j[k]; } };
  set('company', r.company, 'fCompany'); set('role', r.role, 'fRole'); set('location', r.location, 'fLocation');
  set('contact', r.contact_person, 'fContact');
  if (/^\d{4}-\d{2}-\d{2}$/.test(r.deadline || '')) set('deadline', r.deadline, 'fDeadline');
  if (r.language === 'de' || r.language === 'en') { j.letter.lang = r.language; $('lLang').value = r.language; }
  j.analysis = { summary: r.summary || '', requirements: (r.requirements || []).slice(0, 8).map(String), angle: r.company_angle || '', sources: Array.isArray(r.sources) ? r.sources.slice(0, 5) : [], title: r.role ? String(r.role) : '', keywords: cleanKeywords(r.keywords) };
  if (j.status === 'interested') { j.status = 'preparing'; statusUI('preparing'); }
  touch(j); renderTitle(); renderAnalysis(); renderKeywords(); drawPreview(); $('moreJob').open = true;
}
// CV facts go along with "Read the ad", so the same cheap call decides once which keywords the CV supports.
function cvCheckBlock() {
  const p = profile(); const cv = [p.cv_en, p.cv_de].filter(x => (x || '').trim()).join('\n\n').slice(0, 12000);
  return cv ? `\n\nCandidate's CV facts (use them only to set each keyword's "cv" field):\n"""\n${cv}\n"""` : '\n\nNo CV facts are given: set every keyword\'s "cv" to null.';
}
function cleanKeywords(list) {
  const seen = new Set(), out = [];
  for (const k of Array.isArray(list) ? list : []) {
    const term = String((typeof k === 'string' ? k : k?.term) || '').replace(/\s+/g, ' ').trim();
    const key = term.toLowerCase();
    if (!term || term.length > 60 || seen.has(key)) continue;
    seen.add(key); out.push({ term, cv: k?.cv === true ? true : k?.cv === false ? false : null });
  }
  return out.slice(0, 15);
}

// ---------- keyword check (local, live) ----------
// Case-insensitive; tolerant of plural/inflection endings, hyphens and German compounds ("Stakeholder-Management", "Stakeholdermanagement").
const kwRe = new Map();
function keywordRe(term) {
  if (kwRe.has(term)) return kwRe.get(term);
  const toks = term.toLowerCase().normalize('NFC').split(/[\s\-\u2010-\u2014/]+/).filter(Boolean);
  const stem = t => t.length > 5 ? t.replace(/(ing|ed|es|en|er|e|s|n)$/u, '') : t;
  const quote = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = toks.map(t => quote(stem(t)) + (/\p{L}$/u.test(t) ? (t.length > 3 ? '\\p{L}{0,4}' : 's?') : '')).join('[\\s\\-\\u2010-\\u2014/]*');
  const re = toks.length ? new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'iu') : null;
  kwRe.set(term, re); return re;
}
const hasKeyword = (text, term) => { const re = keywordRe(term); return !!re && re.test(text.normalize('NFC')); };
function keywordGroups(j, text) {
  const g = { covered: [], missing: [], absent: [] };
  for (const k of j.analysis?.keywords || []) {
    if (hasKeyword(text, k.term)) g.covered.push(k); else if (k.cv === false) g.absent.push(k); else g.missing.push(k);
  }
  return g;
}
function renderKeywords() {
  const j = J(); const o = $('kw'); const list = j?.analysis?.keywords || [];
  if (!list.length) { o.hidden = true; o.innerHTML = ''; return; }
  const text = $('lText').value; const g = keywordGroups(j, text);
  const chip = (k, cls, title) => `<li class="${cls}"${title ? ` title="${esc(title)}"` : ''}>${esc(k.term)}</li>`;
  const add = g.missing.filter(k => k.cv === true);
  const unchecked = g.missing.filter(k => k.cv !== true);
  const pct = Math.round(100 * g.covered.length / list.length);
  o.hidden = false;
  o.innerHTML = `<div class="kwhead"><b>${g.covered.length} of ${list.length} keywords covered</b>${add.length > 1 && text.trim() ? `<button type="button" class="pri" data-kw-all="1">Add all ${add.length}</button>` : ''}</div>
<div class="kwbar" role="presentation"><i style="width:${pct}%"></i></div>
${g.covered.length ? `<div class="kwg"><span>In the letter</span><ul>${g.covered.map(k => k.cv === false ? chip(k, 'ok flag', 'In the letter, but not found in your CV — check it is true') : chip(k, 'ok')).join('')}</ul></div>` : ''}
${add.length ? `<div class="kwg"><span>Missing — your CV supports ${add.length > 1 ? 'these' : 'this'}</span><ul>${add.map(k => `<li><button type="button" data-kw="${esc(k.term)}" ${text.trim() ? '' : 'disabled'} aria-label="Work “${esc(k.term)}” into the letter">+ ${esc(k.term)}</button></li>`).join('')}</ul></div>` : ''}
${unchecked.length ? `<div class="kwg"><span>Missing — not checked against your CV (read the ad again after adding it)</span><ul>${unchecked.map(k => chip(k, 'un')).join('')}</ul></div>` : ''}
${g.absent.length ? `<div class="kwg"><span>Not in your CV — never added for you</span><ul>${g.absent.map(k => chip(k, 'no')).join('')}</ul></div>` : ''}`;
}
let kwTimer = null;
function scheduleKeywords() { clearTimeout(kwTimer); kwTimer = setTimeout(renderKeywords, 150); }
$('kw').addEventListener('click', e => {
  const j = J(); const b = e.target.closest('[data-kw],[data-kw-all]'); if (!b || b.disabled) return;
  const terms = b.dataset.kwAll ? keywordGroups(j, $('lText').value).missing.filter(k => k.cv === true).map(k => k.term) : [b.dataset.kw];
  if (!terms.length) return;
  reviseLetter(`Work ${terms.length > 1 ? 'these exact phrases' : 'this exact phrase'} from the posting into the letter: ${terms.map(t => `"${t}"`).join(', ')}. Use each phrase word for word as the posting writes it (only adjust grammar such as case or plural to fit the sentence), placed where the CV facts truthfully support it, ideally replacing your own paraphrase of the same thing. Keep the letter the same length: tighten elsewhere so it still fits one page. If a phrase cannot be used honestly, leave it out and say so in "changes".`, b, 'Adding…');
});

// ---------- letter ----------
function splitLetter(text) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  return { salutation: blocks[0] || '', paragraphs: blocks.slice(1) };
}
const joinLetter = (sal, paras) => [sal, ...paras].join('\n\n');
function letterObj() { const j = J(); const { salutation, paragraphs } = splitLetter($('lText').value); return { lang: $('lLang').value, date: $('lDate').value || today(), salutation, paragraphs }; }

function renderChanges() {
  const c = J().changes; const o = $('changes');
  if (!c || !(c.changes?.length || c.warnings?.length)) { o.innerHTML = ''; return; }
  o.innerHTML = `<ul>${(c.changes || []).map(x => `<li>${esc(x)}</li>`).join('')}${(c.warnings || []).map(x => `<li class="warn">${esc(x)}</li>`).join('')}</ul>`;
}
function pushHistory(j) {
  if (!j.letter.text) return;
  j.history = [{ text: j.letter.text, at: Date.now() }, ...(j.history || [])].slice(0, 5);
  $('btnUndo').disabled = false;
}
$('btnUndo').onclick = () => {
  const j = J(); const h = (j.history || []).shift(); if (!h) return;
  j.letter.text = h.text; $('lText').value = h.text; $('btnUndo').disabled = !j.history.length;
  touch(j); renderKeywords(); drawPreview();
};
$('lText').addEventListener('input', () => { const j = J(); j.letter.text = $('lText').value; j.letter.exported = false; touch(j); schedulePreview(); scheduleKeywords(); });
$('lLang').onchange = () => { const j = J(); j.letter.lang = $('lLang').value; touch(j); drawPreview(); };
$('lDate').onchange = () => { const j = J(); j.letter.date = $('lDate').value; touch(j); drawPreview(); };
for (const [el, k] of [['eSubject', 'subject'], ['eBody', 'body']]) $(el).addEventListener('input', () => { const j = J(); j.email = j.email || {}; j.email[k] = $(el).value; touch(j); });

function keywordBlock(j) {
  const k = j.analysis?.keywords || []; if (!k.length) return '';
  const yes = k.filter(x => x.cv !== false).map(x => x.term), no = k.filter(x => x.cv === false).map(x => x.term);
  return `POSTING KEYWORDS (the posting's exact wording)${yes.length ? `\nUse word for word where the CV facts support them: ${yes.join('; ')}` : ''}${no.length ? `\nNot shown in the CV — never claim these: ${no.join('; ')}` : ''}`;
}
function contextBlock(j, lang) {
  const p = profile();
  return `CANDIDATE: ${p.name}, based in ${p.city}.

CV FACTS (the ONLY facts about the candidate you may use):
"""
${cvFacts(lang)}
"""

${baseLetter(lang) ? `BASE COVER LETTER (the candidate's own voice, structure and approximate length — follow it closely; it was written for a different company, so its company-specific sentences do not apply here):
"""
${baseLetter(lang)}
"""` : 'BASE COVER LETTER: none given — write a clear, warm, professional letter in a standard structure.'}

TARGET JOB
Company: ${j.company || '(see posting)'}
Role: ${j.role || '(see posting)'}
Location: ${j.location || ''}
Contact person: ${j.contact || 'none named'}
Job title exactly as written in the posting: ${j.analysis?.title || j.role || '(see posting)'}
${j.analysis ? 'Key requirements: ' + (j.analysis.requirements || []).join('; ') + '\nWhat stands out: ' + (j.analysis.angle || '') : ''}
${keywordBlock(j)}
Posting text:
"""
${(j.jd || '').slice(0, 15000) || '(no posting text provided — tailor only to company and role)'}
"""`;
}
const RULES = lang => `RULES
- Write in ${lang === 'de' ? 'German (formal "Sie", natural native German, German typographic quotes „…“)' : 'English (natural, professional)'}.
- Moderate tailoring: keep the candidate's voice and the base letter's structure and order (if there is none: opening with current role → most relevant experience → wider experience → education and awards → strengths → why this company → closing). The first sentence names the job title exactly as the posting writes it (same language, spelling and gender form) and the company. Re-weight and reorder the experience so what matches the posting comes first and gets more words; compress what matters less. Rewrite the "why this company" paragraph entirely from what the posting says. Use the posting's own words for skills and keywords wherever the CV facts truthfully support them: if the posting says "stakeholder management", write "stakeholder management", not "working with partners"; keep German terms German and English terms English as the posting has them. Never use a keyword to suggest a skill or experience the CV facts do not show.
- NEVER invent anything: no experience, tools, skills, numbers, languages or achievements beyond the CV facts and base letter; no claims about the company that the posting does not support; no personal anecdotes (such as having visited their showroom) unless the user's instruction gives them.
- Greeting: if a contact person is named, address them (${lang === 'de' ? '"Sehr geehrte Frau X," / "Sehr geehrter Herr X,"' : '"Dear Ms. X," / "Dear Mr. X,"'}); otherwise ${lang === 'de' ? '"Sehr geehrte Damen und Herren,"' : '"Dear Sir or Madam,"'}.
- Do not include the closing formula or the candidate's name — they are added automatically.
- LENGTH IS STRICT: the letter must fit one A4 page. Body (all paragraphs) at most WORDS words, 6–7 paragraphs.`;

async function runLetter(prompt, btn, label) {
  const j = J(); busy(btn, true, label); $('wrState').textContent = 'Claude is writing — about 20 seconds.';
  try {
    const s = await getSample();
    const r = await s.json(prompt, { modelTier: 'complex' });
    if (!r || !Array.isArray(r.paragraphs) || !r.paragraphs.length) throw { message: 'Claude returned no letter — try again.' };
    pushHistory(j);
    j.letter.text = joinLetter(String(r.salutation || ''), r.paragraphs.map(String));
    j.letter.exported = false;
    if (r.email?.subject || r.email?.body) { j.email = { subject: String(r.email.subject || ''), body: String(r.email.body || '') }; $('eSubject').value = j.email.subject; $('eBody').value = j.email.body; }
    if (r.changes || r.warnings) j.changes = { changes: (r.changes || []).map(String), warnings: (r.warnings || []).map(String) };
    $('lText').value = j.letter.text; touch(j); renderChanges();
    const lay = await drawPreview();
    if (lay && lay.overflowLines > 0) { $('wrState').textContent = 'Shortening to fit one page…'; await shorten(lay.overflowLines, true); }
    $('wrState').textContent = 'Done — read it through and edit anything.';
    busy(btn, false); renderKeywords(); return true;
  } catch (e) { say('wrState', errText(e), true); }
  busy(btn, false); renderKeywords(); return false;
}
const baseLetter = lang => { const p = profile(); return (lang === 'de' ? p.base_de : p.base_en) || ''; };
const cvFacts = lang => { const p = profile(); return lang === 'de' && p.cv_de ? p.cv_de + (p.cv_en ? '\n\n(English version for reference)\n' + p.cv_en : '') : (p.cv_en || p.cv_de); };
const budget = lang => Math.min(Math.max(words(baseLetter(lang)) || 400, 250), 450);

$('btnWrite').onclick = () => writeLetter();
function writeLetter() {
  const j = J(); const lang = $('lLang').value;
  if (!(j.jd || '').trim() && !j.company) { say('wrState', 'Add the company and paste the job ad first.', true); return; }
  if (!profile().name || !cvFacts(lang).trim()) { say('wrState', 'Add your name and CV facts under “Your details” first.', true); return; }
  j.letter.lang = lang; j.letter.date = $('lDate').value || today(); $('lDate').value = j.letter.date;
  const prompt = `You tailor ${profile().name || 'the candidate'}'s cover letter to a specific job.

${contextBlock(j, lang)}

${RULES(lang).replace('WORDS', budget(lang) - 10)}

Also write a short email to send with the attached cover letter and CV (same language, 4–6 sentences, mention the role, sign with the candidate's name, no placeholders).

Return JSON only:
{"salutation": string, "paragraphs": [string], "email": {"subject": string, "body": string}, "changes": [3–5 short bullets in English saying what you tailored and why], "warnings": [short bullets in English naming important requirements from the posting that the CV does not show — empty if none]}`;
  return runLetter(prompt, $('btnWrite'), 'Writing…');
}
$('btnAsk').onclick = () => {
  const req = $('lAsk').value.trim();
  if (!req) { $('lAsk').focus(); return; }
  reviseLetter(req, $('btnAsk'), 'Applying…').then(ok => { if (ok) $('lAsk').value = ''; });
};
async function reviseLetter(req, btn, label) {
  const j = J(); const lang = $('lLang').value;
  if (!$('lText').value.trim()) { say('wrState', 'Write the letter first.', true); return false; }
  const prompt = `You revise ${profile().name || 'the candidate'}'s cover letter following their request. Change only what the request needs; keep everything else as it is.

${contextBlock(j, lang)}

CURRENT LETTER:
"""
${$('lText').value}
"""

THEIR REQUEST: ${req}

${RULES(lang).replace('WORDS', budget(lang) - 10)}

Return JSON only: {"salutation": string, "paragraphs": [string], "changes": [1–3 short bullets in English on what you changed]}`;
  return runLetter(prompt, btn, label);
}
async function shorten(lines, auto) {
  const j = J(); const btn = $('btnShorten');
  if (!auto) busy(btn, true, 'Shortening…');
  try {
    const s = await getSample();
    const cut = Math.ceil(lines * 11 + 8);
    const r = await s.json(`Shorten this cover letter so it fits one page: remove at least ${cut} words in total (about ${lines} line${lines > 1 ? 's' : ''}). Cut the least relevant details for the target role (${j.role || ''} at ${j.company || ''}); keep the greeting, the tailored parts, all facts exactly as they are, the language and the voice.${(() => { const c = keywordGroups(j, $('lText').value).covered.map(k => k.term); return c.length ? ` Keep these phrases from the posting word for word: ${c.join('; ')}.` : ''; })()} Do not add anything.

LETTER:
"""
${$('lText').value}
"""

Return JSON only: {"salutation": string, "paragraphs": [string]}`, { modelTier: 'edit' });
    if (!r || !Array.isArray(r.paragraphs)) throw { message: 'Could not shorten — trim a sentence by hand.' };
    pushHistory(j);
    j.letter.text = joinLetter(String(r.salutation || ''), r.paragraphs.map(String));
    $('lText').value = j.letter.text; touch(j); renderKeywords(); await drawPreview();
  } catch (e) { say('wrState', errText(e), true); }
  if (!auto) busy(btn, false);
}
$('btnShorten').onclick = () => { const l = lastLay?.overflowLines; if (l) shorten(l, false); };

// ---------- fonts, preview, PDF ----------
let assets = null;
async function loadAssets() {
  if (assets) return assets;
  const get = async p => new Uint8Array(await (await fetch(p)).arrayBuffer());
  const [regular, semibold] = await Promise.all([get('fonts/InstrumentSans-400.ttf'), get('fonts/InstrumentSans-600.ttf')]);
  const tmp = await PDFLib.PDFDocument.create(); tmp.registerFontkit(fontkit);
  const f = await tmp.embedFont(regular);
  const faces = [new FontFace('LetterSans', regular.slice(0).buffer, { weight: '400' }), new FontFace('LetterSans', semibold.slice(0).buffer, { weight: '600' })];
  await Promise.all(faces.map(x => x.load().then(ff => document.fonts.add(ff))));
  assets = { regular, semibold, measure: (t, s) => f.widthOfTextAtSize(t, s) };
  return assets;
}
let sigCache = { src: null, img: null, bytes: null };
async function signatureAsset() {
  const src = profile().signatureData || '';
  if (!src) return null;
  if (sigCache.src !== src) {
    const img = new Image(); img.src = src; await img.decode().catch(() => {});
    const bytes = new Uint8Array(await (await fetch(src)).arrayBuffer());
    sigCache = { src, img, bytes };
  }
  return sigCache;
}
let lastLay = null, pvTimer = null;
function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(drawPreview, 250); }
async function drawPreview() {
  if (!J()) return null;
  let a; try { a = await loadAssets(); } catch { $('fit').textContent = 'Preview could not load.'; return null; }
  const lay = LetterLayout.layout(letterObj(), profile(), a.measure); lastLay = lay;
  const cv = $('preview'); const w = cv.clientWidth || 500; const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr * lay.H / lay.W);
  const g = cv.getContext('2d'); const k = cv.width / lay.W;
  g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, lay.W, lay.H);
  g.strokeStyle = '#c7c7c7'; g.lineWidth = .4;
  for (const [x1, y1, x2, y2] of lay.rules) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  g.fillStyle = '#000'; g.textBaseline = 'alphabetic';
  for (const o of lay.ops) { g.font = `${o.bold ? 600 : 400} ${o.size}px LetterSans`; g.fillText(o.text, o.x, o.y); }
  const sig = profile().signature ? await signatureAsset().catch(() => null) : null;
  if (sig?.img?.naturalWidth) g.drawImage(sig.img, lay.sig.x, lay.sig.top, lay.sig.w, lay.sig.h);
  const fit = $('fit');
  const hasText = letterObj().paragraphs.length;
  fit.className = 'fit ' + (lay.overflowLines ? 'bad' : hasText ? 'good' : '');
  fit.textContent = !hasText ? 'Write or paste the letter to see it on the page.' : lay.overflowLines ? `${lay.overflowLines} line${lay.overflowLines > 1 ? 's' : ''} too long for one page` : `Fits on one page${lay.spareLines ? ` · ${lay.spareLines} line${lay.spareLines > 1 ? 's' : ''} spare` : ''}`;
  $('btnShorten').hidden = !lay.overflowLines;
  return lay;
}
new ResizeObserver(() => { if (!$('detail').hidden) schedulePreview(); }).observe($('preview'));

$('btnPdf').onclick = async () => {
  const j = J(); const st = $('pdfState');
  const L = letterObj();
  if (!L.paragraphs.length) { st.textContent = 'Write the letter first.'; return; }
  const lay = await drawPreview();
  if (lay.overflowLines) { st.textContent = 'The letter is too long for one page — shorten it first.'; return; }
  try {
    const a = await loadAssets(); const p = profile();
    const sig = p.signature ? await signatureAsset().catch(() => null) : null;
    lay.title = `${L.lang === 'de' ? 'Anschreiben' : 'Cover Letter'} – ${j.company || ''}`; lay.author = p.name;
    const bytes = await LetterLayout.toPdf(lay, PDFLib, fontkit, { regular: a.regular, semibold: a.semibold, signature: sig?.bytes || null });
    const name = 'Application_' + ((j.company || 'Company').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_') || 'Company') + '.pdf';
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), name);
    j.letter.exported = true; if (j.status === 'interested') { j.status = 'preparing'; statusUI('preparing'); }
    touch(j); st.textContent = `Saved ${name}.`;
  } catch (e) { say('pdfState', 'Could not save the PDF: ' + errText(e), true); }
};
$('btnCopy').onclick = async () => {
  try { await navigator.clipboard.writeText(`${$('eSubject').value}\n\n${$('eBody').value}`); $('cpState').textContent = 'Copied.'; }
  catch { say('cpState', 'Copy blocked — select the text and copy it by hand.', true); }
};
$('btnApplied').onclick = () => { const j = J(); setStatus(j, 'applied'); statusUI('applied'); $('fApplied').value = j.applied; $('cpState').textContent = 'Moved to Applied.'; };

function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- profile ----------
const PF = { pName: 'name', pStreet: 'street', pPost: 'postcode', pCity: 'city', pEmail: 'email', pPhone: 'phone', pCvEn: 'cv_en', pCvDe: 'cv_de', pBaseEn: 'base_en', pBaseDe: 'base_de' };
function fillProfile() {
  const p = profile(); for (const [el, k] of Object.entries(PF)) $(el).value = p[k] || '';
  $('pSig').checked = !!p.signature; $('pState').textContent = '';
  try { $('pPass').value = localStorage.getItem(PASS) || ''; } catch {}
  showSig();
}
function showSig() { const d = profile().signatureData; $('pSigImg').hidden = $('btnSigRemove').hidden = !d; if (d) $('pSigImg').src = d; else $('pSigImg').removeAttribute('src'); }
function saveProfile() {
  const p = { signatureData: profile().signatureData || '' }; for (const [el, k] of Object.entries(PF)) p[k] = $(el).value; p.signature = $('pSig').checked;
  state.profile = p; save(); $('pState').textContent = 'Saved.';
}
for (const el of Object.keys(PF)) $(el).addEventListener('input', saveProfile);
$('pSig').addEventListener('change', saveProfile);
$('pPass').addEventListener('input', () => { try { localStorage.setItem(PASS, $('pPass').value.trim()); } catch {} });
$('pSigFile').addEventListener('change', () => {
  const f = $('pSigFile').files[0]; $('pSigFile').value = '';
  if (!f) return;
  if (f.type !== 'image/png' || f.size > 500000) { say('pState', 'Use a PNG image under 500 KB.', true); return; }
  const r = new FileReader();
  r.onload = () => { state.profile = { ...profile(), signatureData: r.result, signature: true }; $('pSig').checked = true; save(); showSig(); $('pState').textContent = 'Signature saved.'; };
  r.readAsDataURL(f);
});
$('btnSigRemove').onclick = () => { state.profile = { ...profile(), signatureData: '', signature: false }; $('pSig').checked = false; save(); showSig(); };
$('btnBackup').onclick = () => {
  const data = JSON.stringify({ app: 'application-tracker', version: 1, saved: new Date().toISOString(), jobs: state.jobs, profile: state.profile }, null, 2);
  downloadBlob(new Blob([data], { type: 'application/json' }), `application-tracker-backup-${today()}.json`);
};
$('fRestore').addEventListener('change', async () => {
  const f = $('fRestore').files[0]; $('fRestore').value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d?.app !== 'application-tracker' || typeof d.jobs !== 'object') throw 0;
    const jobs = {}; for (const [id, j] of Object.entries(d.jobs || {})) if (j && j.kind === 'job') jobs[id] = { ...j, id };
    state.jobs = jobs; state.profile = d.profile && typeof d.profile === 'object' ? d.profile : null;
    lsWrite(); fillProfile(); $('pState').textContent = `Restored ${Object.keys(jobs).length} applications.`;
  } catch { say('pState', 'That file is not a backup from this tool.', true); }
});

// ---------- export rows ----------
addEventListener('claude:export', e => e.detail.setRows('#board', Object.values(state.jobs).map(j => ({ Company: j.company || '', Role: j.role || '', Status: (STATUSES.find(s => s[0] === j.status) || [, ''])[1], Location: j.location || '', Link: j.url || '', Deadline: j.deadline || '', Applied: j.applied || '', Notes: j.notes || '' }))));

initStorage();
route();
loadAssets().catch(() => {});
}
