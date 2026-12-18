// Cover-letter layout engine: one A4 page, measured from a Pages cover-letter template.
// Produces positioned text ops shared by the HTML preview and the PDF export.
(function (root) {
  const W = 595.28, H = 841.89;
  const BODY_X = 182.3, BODY_W = 347, LEAD = 13, PARA = 23, BASE10 = 7.51, BASE8 = 6.0;
  const SIG = { x: 178.3, w: 65.5, h: 27.4, gap: 15.4 }; // signature top = name-line top + gap
  const PAGE_LIMIT = 815; // lowest point the signature may reach
  const T = {
    en: { label: 'Cover Letter:', contact: 'Contact', email: 'Email', phone: 'Phone', closing: 'Yours sincerely,',
      months: ['January','February','March','April','May','June','July','August','September','October','November','December'],
      date: (d, m) => `${d.getDate()} ${m[d.getMonth()]} ${d.getFullYear()},` },
    de: { label: 'Anschreiben:', contact: 'Kontakt', email: 'E-Mail', phone: 'Telefon', closing: 'Mit freundlichen Grüßen',
      months: ['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],
      date: (d, m) => `${d.getDate()}. ${m[d.getMonth()]} ${d.getFullYear()},` }
  };

  function wrap(text, measure, size, maxW) {
    const out = [];
    for (const hard of String(text).split('\n')) {
      const words = hard.split(/\s+/).filter(Boolean);
      let line = '';
      for (const w of words) {
        const t = line ? line + ' ' + w : w;
        if (!line || measure(t, size) <= maxW) line = t;
        else { out.push(line); line = w; }
      }
      out.push(line);
    }
    return out;
  }

  // letter: {lang, date (Date|string YYYY-MM-DD), salutation, paragraphs[], closing?}
  // profile: {name, street, postcode, city, email, phone}
  // measure(text, size) -> width in pt using the regular face
  function layout(letter, profile, measure) {
    const L = T[letter.lang] || T.en;
    const ops = [];
    const put = (text, x, top, size = 10, bold = false) => ops.push({ text, x, y: top + (size === 10 ? BASE10 : BASE8), top, size, bold });
    let d = letter.date;
    if (typeof d === 'string') { const [y, m, dd] = d.split('-').map(Number); d = new Date(y, m - 1, dd); }
    if (!(d instanceof Date) || isNaN(d)) d = new Date();

    put(L.label, 178.0, 22.4); put(profile.name, 178.0, 35.4);
    put(profile.street, 320.1, 22.4); put(`${profile.postcode}  ${profile.city}`, 320.1, 35.4);
    put(L.date(d, L.months), 23.1, 129.8); put(profile.city, 23.1, 142.8);
    put(L.contact, 23.1, 668.4);
    put(L.email, 23.1, 690.4, 8, true); put(profile.email, 23.1, 700.4, 8);
    put(L.phone, 23.1, 720.4, 8, true); put(profile.phone, 23.1, 730.4, 8);

    let top = 129.8; // top of the last line written
    put(letter.salutation || '', BODY_X, top);
    for (const p of letter.paragraphs || []) {
      if (!String(p).trim()) continue;
      wrap(p.trim(), measure, 10, BODY_W).forEach((ln, i) => { top += i === 0 ? PARA : LEAD; put(ln, BODY_X, top); });
    }
    const closingTop = top + PARA;
    put(letter.closing || L.closing, BODY_X, closingTop);
    put(profile.name, BODY_X, closingTop + LEAD);
    const sigTop = closingTop + LEAD + SIG.gap;
    const bottom = sigTop + SIG.h;
    const overflowLines = Math.max(0, Math.ceil((bottom - PAGE_LIMIT) / LEAD));
    const spareLines = Math.max(0, Math.floor((PAGE_LIMIT - bottom) / LEAD));
    return { ops, sig: { x: SIG.x, top: sigTop, w: SIG.w, h: SIG.h }, rules: [[165.5, 15.4, 165.5, 811.6], [14, 644, 156, 644]], overflowLines, spareLines, W, H };
  }

  async function toPdf(lay, PDFLib, fontkit, bytes) {
    const doc = await PDFLib.PDFDocument.create();
    doc.registerFontkit(fontkit);
    const reg = await doc.embedFont(bytes.regular, { subset: true });
    const bold = await doc.embedFont(bytes.semibold, { subset: true });
    const page = doc.addPage([W, H]);
    const ink = PDFLib.rgb(0, 0, 0);
    for (const [x1, y1, x2, y2] of lay.rules)
      page.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, thickness: 0.4, color: PDFLib.rgb(0.78, 0.78, 0.78) });
    for (const o of lay.ops) if (o.text) page.drawText(o.text, { x: o.x, y: H - o.y, size: o.size, font: o.bold ? bold : reg, color: ink });
    if (bytes.signature) {
      const img = await doc.embedPng(bytes.signature);
      page.drawImage(img, { x: lay.sig.x, y: H - lay.sig.top - lay.sig.h, width: lay.sig.w, height: lay.sig.h });
    }
    doc.setTitle(lay.title || 'Cover Letter'); doc.setAuthor(lay.author || '');
    return doc.save();
  }

  root.LetterLayout = { layout, toPdf, wrap, T };
})(typeof window !== 'undefined' ? window : globalThis);
