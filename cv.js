// CV engine: parses the CV text, checks Claude's suggestions against it, and lays out one A4 page
// measured from a Pages CV template. Produces drawing ops shared by the preview and the PDF export.
(function (root) {
  const W = 595.28, H = 841.89;
  const T = {
    en: { experience: 'PROFESSIONAL EXPERIENCE', education: 'EDUCATION', about: 'ABOUT ME', contact: 'CONTACT', skills: 'SKILLS', languages: 'LANGUAGES', dob: 'Date of birth: ', pob: 'Place of birth: ' },
    de: { experience: 'BERUFSERFAHRUNG', education: 'AUSBILDUNG', about: 'ÜBER MICH', contact: 'KONTAKT', skills: 'KENNTNISSE', languages: 'SPRACHEN', dob: 'Geburtsdatum: ', pob: 'Geburtsort: ' }
  };

  // ---------- parse ----------
  const HEADS = [
    ['experience', /^((professional|work|relevant) )?experience$|^(berufserfahrung|praktische erfahrung|berufliche erfahrung)$/i],
    ['education', /^(education|(aus)?bildung|studium|bildungsweg)$/i],
    ['languages', /^(languages|sprachen|sprachkenntnisse)$/i],
    ['about', /^(about me|about|profile|summary|über mich|profil|kurzprofil)$/i],
    ['skills', /^(skills|kenntnisse|fähigkeiten|skills & tools)$/i],
    ['extra', /^(additional facts|weitere fakten)$/i]
  ];
  const DAY = String.raw`(?:(?:\p{L}{3,9}\.?|\d{1,2}[./])\s*)?(?:19|20)\d{2}`;
  const DATE = new RegExp(String.raw`^(${DAY}(?:\s*[–—-]\s*(?:${DAY}|today|present|now|heute))?)\s*(?::\s*(.*))?$`, 'iu');
  const BULLET = /^[-–•*]\s+/;

  function parse(text) {
    const doc = { about: '', experience: [], education: [], skills: [], languages: [], extra: [], unknown: [] };
    let sec = null, entry = null; const about = [];
    for (const raw of String(text || '').replace(/\r/g, '').split('\n')) {
      const line = raw.trim(); if (!line) continue;
      const bare = line.replace(/:$/, '');
      const head = HEADS.find(h => h[1].test(bare));
      if (head) { sec = head[0]; entry = null; continue; }
      if (!BULLET.test(line) && /\p{Lu}{4}/u.test(bare) && bare === bare.toUpperCase() && !/\d/.test(bare)) { sec = 'unknown'; doc.unknown.push(bare); continue; }
      if (sec === 'about') about.push(line);
      else if (sec === 'skills' || sec === 'languages' || sec === 'extra') {
        const t = line.replace(BULLET, '');
        // "German (native), English (C1)" on one line becomes one item each
        doc[sec].push(...(sec === 'extra' ? [t] : t.split(/,\s*(?![^(]*\))/).filter(Boolean)));
      } else if (sec === 'experience' || sec === 'education') {
        const d = !BULLET.test(line) && line.match(DATE);
        if (d) { entry = { date: d[1], title: d[2] || '', sub: [], bullets: [] }; doc[sec].push(entry); }
        else if (!entry) continue;
        else if (BULLET.test(line)) entry.bullets.push(line.replace(BULLET, ''));
        else if (!entry.title) entry.title = line;
        else if (entry.bullets.length) entry.bullets[entry.bullets.length - 1] += ' ' + line;
        else entry.sub.push(line);
      }
    }
    doc.about = about.join(' ');
    return doc;
  }

  // ---------- changes ----------
  // text change:  {kind:'text', id:'about' | 'x0.b1', from, to}
  // order change: {kind:'order', id:'x0' | 'skills', order:[old indexes]}
  function apply(doc, changes) {
    const d = JSON.parse(JSON.stringify(doc));
    const on = (changes || []).filter(c => c.status !== 'rejected');
    for (const c of on) if (c.kind === 'text') {
      if (c.id === 'about') d.about = c.to;
      else { const [x, b] = c.id.slice(1).split('.b').map(Number); if (d.experience[x]?.bullets[b] !== undefined) d.experience[x].bullets[b] = c.to; }
    }
    for (const c of on) if (c.kind === 'order') {
      if (c.id === 'skills') d.skills = c.order.map(i => d.skills[i]);
      else { const e = d.experience[+c.id.slice(1)]; if (e) e.bullets = c.order.map(i => e.bullets[i]); }
    }
    return d;
  }

  const norm = s => String(s || '').toLowerCase().replace(/[„“”"‘’']/g, '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
  const has = (text, term) => {
    const t = norm(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return !!t && new RegExp(`(?<![\\p{L}\\p{N}])${t}(?![\\p{L}\\p{N}])`, 'u').test(norm(text));
  };
  const numbers = s => String(s).match(/\d+(?:[.,]\d+)*/g) || [];
  const tokens = s => norm(s).match(/[\p{L}\p{N}]+/gu) || [];
  const newWords = (from, to) => { const old = new Set(tokens(from)); return [...new Set(tokens(to).filter(w => w.length > 3 && !old.has(w)))]; };
  const entryText = e => [e.date, e.title, ...e.sub, ...e.bullets].join('\n');
  const start = e => { const m = e.date.match(/(\p{L}{3})?\p{L}*\.?\s*((?:19|20)\d{2})/u); return m ? norm(m[1]) + m[2] : e.date; };
  const isOrder = (o, n) => Array.isArray(o) && o.length === n && new Set(o).size === n && o.every(i => Number.isInteger(i) && i >= 0 && i < n);

  // Keeps only suggestions the CV backs up. Anything else is dropped, whatever Claude claims.
  // facts: every CV facts text the person saved (used as extra evidence).
  function check(doc, facts, r) {
    const fdocs = facts.map(parse), extra = fdocs.flatMap(f => f.extra).join('\n');
    const all = [doc.about, ...doc.experience.map(entryText), ...doc.education.map(entryText), ...doc.skills, ...doc.languages, ...facts].join('\n');
    const missing = (Array.isArray(r.missing) ? r.missing : []).map(m => ({ keyword: String(m?.keyword || '').trim(), why: String(m?.why || '') })).filter(m => m.keyword && !has(all, m.keyword)).slice(0, 10);
    const changes = [], dropped = [];
    for (const c of Array.isArray(r.changes) ? r.changes : []) {
      const id = String(c?.id || ''), to = String(c?.text || '').replace(/\s+/g, ' ').trim();
      const drop = why => dropped.push({ id, to, why });
      let from, source;
      if (id === 'about') { from = doc.about; source = all; }
      else {
        const m = id.match(/^x(\d+)\.b(\d+)$/), e = m && doc.experience[+m[1]]; from = e?.bullets[+m?.[2]];
        // a bullet may only draw on its own job (in the CV or the facts) and on lines the person added
        if (e) source = [entryText(e), ...fdocs.flatMap(f => f.experience).filter(x => start(x) === start(e)).map(entryText), extra].join('\n');
      }
      if (!from || changes.some(x => x.id === id && x.kind === 'text')) { drop('unknown line'); continue; }
      if (!to || norm(to) === norm(from)) continue;
      const quotes = (Array.isArray(c.evidence) ? c.evidence : [c.evidence]).map(q => String(q || '').trim()).filter(Boolean);
      if (!quotes.length || !quotes.every(q => tokens(q).length && norm(source).includes(norm(q).replace(/^- /, '')))) { drop('no matching line in your CV'); continue; }
      const known = new Set(numbers(source));
      if (numbers(to).some(n => !known.has(n))) { drop('new number'); continue; }
      const bad = missing.find(m => has(to, m.keyword));
      if (bad) { drop(`“${bad.keyword}” is not in your CV`); continue; }
      changes.push({ kind: 'text', id, from, to, evidence: quotes, reason: String(c.reason || ''), keywords: (Array.isArray(c.keywords) ? c.keywords : []).map(String).filter(k => has(to, k) && !has(from, k)), status: 'pending' });
    }
    for (const o of Array.isArray(r.order) ? r.order : []) {
      const id = String(o?.id || ''), m = id.match(/^x(\d+)$/);
      const n = id === 'skills' ? doc.skills.length : m ? doc.experience[+m[1]]?.bullets.length || 0 : 0;
      if (n < 2 || !isOrder(o.order, n) || o.order.every((v, i) => v === i) || changes.some(x => x.id === id)) continue;
      changes.push({ kind: 'order', id, order: o.order, reason: String(o.reason || ''), keywords: [], status: 'pending' });
    }
    return { changes, missing, dropped };
  }

  // The CV as Claude sees it: numbered lines it may change, everything else marked as locked.
  function outline(doc) {
    const out = [];
    if (doc.about) out.push(`[about] ${doc.about}`);
    doc.experience.forEach((e, x) => { out.push(`\n[x${x}] LOCKED: ${e.date} | ${e.title.replace(/\s*\|\s*/, ' ')}${e.sub.length ? ' | ' + e.sub.join(' | ') : ''}`); e.bullets.forEach((b, i) => out.push(`  [x${x}.b${i}] ${b}`)); });
    if (doc.skills.length) out.push(`\n[skills] ${doc.skills.map((s, i) => `${i}: ${s}`).join('; ')}`);
    out.push('\nLOCKED EDUCATION:', ...doc.education.map(e => entryText(e).replace(/\n/g, ' | ')), `LOCKED LANGUAGES: ${doc.languages.join('; ')}`);
    return out.join('\n');
  }

  // ---------- layout ----------
  const INK = 0, GREY = .37, RX = 301.64, RW = 236, LX = 60.7, LW = 193, LIMIT = 784;
  // runs: [{text, face}] wrapped together, so a title can change weight mid-line
  function wrapRuns(runs, measure, size, maxW) {
    const ws = runs.flatMap(r => r.text.split(/\s+/).filter(Boolean).map(t => ({ t, f: r.face })));
    const lines = []; let line = [], w = 0;
    for (const x of ws) {
      const gap = line.length ? measure[line[line.length - 1].f](' ', size) : 0, ww = measure[x.f](x.t, size);
      if (line.length && w + gap + ww > maxW) { lines.push(line); line = []; w = 0; }
      x.dx = line.length ? w + gap : 0; w = x.dx + ww; line.push(x);
    }
    if (line.length) lines.push(line);
    return lines.map(l => l.reduce((a, x) => { const p = a[a.length - 1]; if (p && p.face === x.f) p.text += ' ' + x.t; else a.push({ text: x.t, face: x.f, dx: x.dx }); return a; }, []));
  }

  // measure: {serif, sans, semi} -> (text, size) => width in pt
  function layout(doc, profile, lang, measure, hasPhoto) {
    const L = T[lang] || T.en;
    const wrap = (t, w) => wrapRuns([{ text: String(t), face: 'serif' }], measure, 11, w).map(l => l[0].text);

    const right = g => {
      const ops = [], dots = [], rules = [];
      const put = (text, x, y, size = 11, face = 'serif', grey = GREY) => ops.push({ text, x, y, size, face, grey });
      const head = (t, y) => { dots.push([306, y - 3.8, 4.65]); put(t, 314.4, y, 11, 'semi', INK); };
      const entries = (list, y) => {
        list.forEach((e, i) => {
          if (i) y += 28 * g;
          put(e.date, RX, y, 11, 'semi');
          const [main, ...rest] = e.title.split('|');
          for (const l of wrapRuns([{ text: main, face: 'semi' }, { text: rest.join(' '), face: 'sans' }], measure, 11, RW)) { y += 12.6; for (const r of l) put(r.text, RX + r.dx, y, 11, r.face, INK); }
          let step = 14.6;
          for (const s of e.sub) for (const l of wrap(s, RW)) { y += step; step = 13; put(l, RX, y); }
          for (const b of e.bullets) wrap(b, RW - 12).forEach((l, k) => { y += step; step = 13; if (!k) put('-', RX, y - 1.05, 13.2); put(l, RX + 12, y); });
        });
        return y;
      };
      let y = 32;
      if (doc.experience.length) { head(L.experience, 63.15); y = entries(doc.experience, 63.15 + 31.2 * g); }
      if (doc.education.length) {
        let h = 63.15;
        if (doc.experience.length) { h = Math.max(623.95, y + 55 * g); rules.push([297.8, h - 31.7 * g, 538.7, h - 31.7 * g]); }
        head(L.education, h); y = entries(doc.education, h + 31.2 * g);
      }
      return { ops, dots, rules, bottom: y };
    };
    // keep the template's spacing; tighten the gaps only when the content needs it
    let g = 1, r = right(g);
    while (r.bottom > LIMIT && g > .62) r = right(g -= .04);

    const { ops, dots, rules } = r;
    const put = (text, x, y, size = 11, face = 'serif', grey = GREY, underline) => ops.push({ text, x, y, size, face, grey, underline });
    const parts = String(profile.name || '').trim().toUpperCase().split(/\s+/);
    let y = (hasPhoto ? 258.2 : 64) - 18;
    for (const l of parts.length > 1 ? [parts.slice(0, -1).join(' '), parts[parts.length - 1]] : parts) put(l, 66.7, y += 18, 16, 'semi', INK);
    y += 15.25;
    if (profile.birthDate) put(L.dob + profile.birthDate, 66.7, y += 13);
    if (profile.birthPlace) put(L.pob + profile.birthPlace, 66.7, y += 13);
    const nameEnd = y;

    const blocks = [
      [L.about, wrap(doc.about, LW)],
      [L.contact, [profile.phone, profile.email, profile.street, `${profile.postcode || ''} ${profile.city || ''}`.trim()].filter(Boolean)],
      [L.skills, doc.skills.flatMap(s => wrap(s, LW))],
      [L.languages, doc.languages.flatMap(s => wrap(s, LW))]
    ].filter(b => b[1].length);
    // starts where the template does; moves up when there is more text
    const height = blocks.reduce((n, b) => n + 30.2 + 13 * (b[1].length - 1), 0) + 40 * (blocks.length - 1);
    const top = Math.max(nameEnd + 40, Math.min(441.15, 780.75 - height));
    y = top;
    blocks.forEach(([t, lines], i) => {
      if (i) y += 40;
      dots.push([65.4, y - 3.8, 4.65]); put(t, 73.5, y, 11, 'semi', INK); y += 17.2;
      for (const l of lines) put(l, LX, y += 13, 11, 'serif', GREY, l === profile.email);
    });
    rules.push([271.6, 54, 271.6, 785]);
    for (const o of ops) if (o.underline) o.w = measure[o.face](o.text, o.size);
    const over = Math.max(r.bottom, y) - LIMIT;
    return { W, H, ops, dots, rules, photo: hasPhoto ? { x: 67.67, top: 53.7, w: 146.35, h: 170.1 } : null, overflowLines: Math.max(0, Math.ceil(over / 13)) };
  }

  function paint(g, lay, photo) {
    const FACE = { serif: '400 SIZEpx CvSerif', sans: '400 SIZEpx LetterSans', semi: '600 SIZEpx LetterSans' };
    const grey = v => `rgb(${Array(3).fill(Math.round(v * 255))})`;
    g.fillStyle = '#fff'; g.fillRect(0, 0, lay.W, lay.H);
    if (photo && lay.photo) g.drawImage(photo, lay.photo.x, lay.photo.top, lay.photo.w, lay.photo.h);
    g.strokeStyle = grey(.85); g.lineWidth = .8;
    for (const [a, b, c, d] of lay.rules) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
    g.fillStyle = '#000'; for (const [x, y, r] of lay.dots) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.textBaseline = 'alphabetic';
    for (const o of lay.ops) { g.font = FACE[o.face].replace('SIZE', o.size); g.fillStyle = grey(o.grey); g.fillText(o.text, o.x, o.y); if (o.underline) g.fillRect(o.x, o.y + 1.2, o.w, .5); }
  }

  // bytes: {serif, regular, semibold, photo (JPEG) | null}
  async function toPdf(lay, PDFLib, fontkit, bytes) {
    const pdf = await PDFLib.PDFDocument.create(); pdf.registerFontkit(fontkit);
    const fonts = { serif: await pdf.embedFont(bytes.serif, { subset: true }), sans: await pdf.embedFont(bytes.regular, { subset: true }), semi: await pdf.embedFont(bytes.semibold, { subset: true }) };
    const page = pdf.addPage([W, H]), grey = v => PDFLib.rgb(v, v, v);
    if (bytes.photo && lay.photo) page.drawImage(await pdf.embedJpg(bytes.photo), { x: lay.photo.x, y: H - lay.photo.top - lay.photo.h, width: lay.photo.w, height: lay.photo.h });
    for (const [a, b, c, d] of lay.rules) page.drawLine({ start: { x: a, y: H - b }, end: { x: c, y: H - d }, thickness: .8, color: grey(.85) });
    for (const [x, y, r] of lay.dots) page.drawCircle({ x, y: H - y, size: r, color: grey(0) });
    for (const o of lay.ops) {
      if (o.text) page.drawText(o.text, { x: o.x, y: H - o.y, size: o.size, font: fonts[o.face], color: grey(o.grey) });
      if (o.underline) page.drawRectangle({ x: o.x, y: H - o.y - 1.7, width: o.w, height: .5, color: grey(o.grey) });
    }
    pdf.setTitle(lay.title || 'CV'); pdf.setAuthor(lay.author || '');
    return pdf.save();
  }

  root.CV = { parse, apply, check, outline, newWords, has, layout, paint, toPdf };
})(typeof window !== 'undefined' ? window : globalThis);
