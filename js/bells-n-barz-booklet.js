/* Training booklet: the member's whole history as an e-book (.epub) that
   opens in Google Play Books, Apple Books and other e-book apps. A title
   page with the totals, the personal bests, then one chapter a month,
   oldest first, each session with its prep, sets and notes. The same book
   as the Android app's Booklet.kt.

   An .epub is a zip of small web pages. This file writes the zip itself
   (stored, not compressed: the pages are small), so nothing extra loads.

   window.BNB_BOOKLET.epub(history, owner, brand) → Blob
   window.BNB_BOOKLET.fileName(history) → "Training log 2026-03-01 to 2026-12-09.epub"
   history rows: { dateIso, day, mode, bw, notes, exercises, prep, startTime } */
(function(){
  'use strict';

  const DAYS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const dateOf = iso => { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); };
  const dayLabel = iso => { const d = dateOf(iso); return WD[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getFullYear(); };
  const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : null; };
  const kilos = v => (Math.round(v * 10) / 10).toLocaleString('en');
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  function totals(list){
    let sets = 0, reps = 0, kg = 0;
    list.forEach(h => (h.exercises || []).forEach(e => (e.sets || []).forEach(s => {
      if (!s || !s.done || s.type === 'w') return;
      sets++;
      const r = num(s.reps) || 0, w = num(s.wt) || 0;
      reps += r; kg += w * r;
    })));
    return { sets, reps: Math.round(reps), kg };
  }

  function setsText(e){
    if (window.BNB_PREP && window.BNB_PREP.setsText) return window.BNB_PREP.setsText(e);
    return (e.sets || []).filter(s => s && (s.done || String(s.wt || '').trim() || String(s.reps || '').trim()))
      .map(s => (s.type === 'w' ? 'W ' : '') + ([s.wt, s.reps].filter(x => String(x || '').trim()).join('×') || '✓ done')).join(' · ');
  }

  function titlePage(list, owner, brand){
    const t = totals(list);
    const span = list.length ? dayLabel(list[0].dateIso) + ' – ' + dayLabel(list[list.length - 1].dateIso) : 'No sessions yet';
    const today = new Date(), made = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    return '<section class="cover"><p class="brand">' + esc(brand) + '</p><h1>Training log</h1>' +
      (owner ? '<p class="who">' + esc(owner) + '</p>' : '') + '<p class="span">' + esc(span) + '</p>' +
      '<table class="totals"><tr><th>Sessions</th><td>' + list.length + '</td></tr><tr><th>Sets</th><td>' + t.sets + '</td></tr>' +
      '<tr><th>Reps</th><td>' + t.reps + '</td></tr><tr><th>Kilos moved</th><td>' + kilos(t.kg) + '</td></tr></table>' +
      '<p class="made">Made ' + esc(dayLabel(made)) + '</p></section>';
  }

  // The heaviest working set of each exercise, with when it was done.
  function bestsPage(list){
    const best = {};
    list.forEach(h => (h.exercises || []).forEach(e => {
      const name = String(e.name || '').trim(); if (!name) return;
      (e.sets || []).forEach(s => {
        if (!s || !s.done || s.type === 'w') return;
        const wt = num(s.wt), reps = parseInt(s.reps, 10);
        if (wt == null || !reps) return;
        const k = name.toLowerCase(), b = best[k];
        if (!b || wt > b.wt || (wt === b.wt && reps > b.reps)) best[k] = { name, wt, reps, iso: h.dateIso };
      });
    }));
    const rows = Object.values(best).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    if (!rows.length) return '<h1>Personal bests</h1><p>No weighted sets logged yet.</p>';
    return '<h1>Personal bests</h1><table class="bests"><tr><th>Exercise</th><th>Heaviest set</th><th>Date</th></tr>' +
      rows.map(b => '<tr><td>' + esc(b.name) + '</td><td>' + kilos(b.wt) + ' kg × ' + b.reps + '</td><td>' + esc(dayLabel(b.iso)) + '</td></tr>').join('') + '</table>';
  }

  function monthPage(title, list){
    const t = totals(list);
    let h = '<h1>' + esc(title) + '</h1><p class="sum">' + plural(list.length, 'session') + ' · ' + t.sets + ' sets · ' + kilos(t.kg) + ' kg</p>';
    list.forEach(s => {
      const mode = s.mode === 'coach' ? 'With coach' : s.mode === 'freeform' ? 'Freeform' : DAYS[s.day] ? DAYS[s.day] + "'s program" : (s.day || '');
      const bw = String(s.bw || '').trim();
      const bits = [mode, s.startTime ? 'started ' + s.startTime : '', bw ? 'bodyweight ' + bw + (/[a-z]/i.test(bw) ? '' : ' kg') : ''].filter(Boolean);
      h += '<section class="session"><h2>' + esc(dayLabel(s.dateIso)) + '</h2>';
      if (bits.length) h += '<p class="meta">' + esc(bits.join(' · ')) + '</p>';
      const prep = window.BNB_PREP && window.BNB_PREP.lines ? window.BNB_PREP.lines(s.prep) : [];
      if (prep.length) h += '<h3>Prep</h3><ul>' + prep.map(([l, v]) => '<li><b>' + esc(l) + '</b> ' + esc(v) + '</li>').join('') + '</ul>';
      const ex = (s.exercises || []).filter(e => String(e.name || '').trim() && (e.sets || []).some(x => x && (x.done || String(x.wt || '').trim() || String(x.reps || '').trim())));
      if (ex.length) h += '<h3>Lifts</h3><ul>' + ex.map(e => '<li><b>' + esc(e.name) + '</b> ' + esc(setsText(e)) + '</li>').join('') + '</ul>';
      if (s.notes) h += '<p class="notes">' + esc(s.notes) + '</p>';
      h += '</section>';
    });
    return h;
  }

  const page = (title, body) => '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n' +
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">\n' +
    '<head><meta charset="UTF-8"/><title>' + esc(title) + '</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n<body>' + body + '</body>\n</html>';

  const CSS = 'body{font-family:serif;line-height:1.45;margin:0 4%;}\n' +
    'h1{font-family:sans-serif;text-transform:uppercase;letter-spacing:.04em;font-size:1.5em;margin:1em 0 .3em;}\n' +
    'h2{font-family:sans-serif;font-size:1.1em;margin:1.4em 0 .1em;border-bottom:1px solid #999;padding-bottom:.15em;}\n' +
    'h3{font-family:sans-serif;font-size:.8em;text-transform:uppercase;letter-spacing:.08em;color:#666;margin:.8em 0 .2em;}\n' +
    'ul{margin:0;padding-left:1.1em;} li{margin:.15em 0;}\n.meta,.sum,.made,.span{color:#666;font-size:.9em;margin:.2em 0;}\n' +
    '.notes{font-style:italic;margin:.4em 0;}\n.cover{text-align:center;margin-top:20%;}\n.cover h1{font-size:2.4em;margin:.2em 0;}\n' +
    '.brand{font-family:sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#a07a10;}\n.who{font-size:1.3em;margin:.3em 0;}\n' +
    'table{border-collapse:collapse;margin:1em auto;}\nth,td{padding:.25em .6em;text-align:left;border-bottom:1px solid #ccc;}\n' +
    '.totals td{text-align:right;font-family:monospace;}\n.bests{width:100%;font-size:.9em;}';

  /* ---- a stored (uncompressed) zip ---- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files){   // [[path, text]], in order
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    const u16 = v => [v & 0xFF, (v >>> 8) & 0xFF], u32 = v => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
    files.forEach(([path, text]) => {
      const name = enc.encode(path), data = enc.encode(text), crc = crc32(data);
      // Version 2.0, flag 0x0800 (UTF-8 names), stored, no date.
      const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
      const local = new Uint8Array([...u32(0x04034b50), ...common]);
      parts.push(local, name, data);
      central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
      offset += local.length + name.length + data.length;
    });
    const cdSize = central.reduce((n, p) => n + p.length, 0);
    const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
    return new Blob([...parts, ...central, end], { type: 'application/epub+zip' });
  }

  function epub(history, owner, brand){
    const list = (history || []).filter(h => h && h.dateIso).slice()
      .sort((a, b) => a.dateIso < b.dateIso ? -1 : a.dateIso > b.dateIso ? 1 : String(a.startTime || '').localeCompare(String(b.startTime || '')));
    const months = {};
    list.forEach(h => (months[h.dateIso.slice(0, 7)] = months[h.dateIso.slice(0, 7)] || []).push(h));
    const chapters = [['title.xhtml', 'Title page', titlePage(list, owner, brand)], ['bests.xhtml', 'Personal bests', bestsPage(list)]];
    Object.keys(months).sort().forEach(m => {
      const title = MONTHS[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4);
      chapters.push(['m-' + m + '.xhtml', title, monthPage(title, months[m])]);
    });
    const title = 'Training log' + (owner ? ' · ' + owner : '');
    const id = 'urn:uuid:' + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
    const modified = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const files = [
      ['mimetype', 'application/epub+zip'],   // first and uncompressed, so readers know the file
      ['META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n</container>'],
      ['OEBPS/style.css', CSS],
      ...chapters.map(([f, t, body]) => ['OEBPS/' + f, page(t, body)]),
      ['OEBPS/nav.xhtml', page('Contents', '<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>' + chapters.map(([f, t]) => '<li><a href="' + f + '">' + esc(t) + '</a></li>').join('') + '</ol></nav>')],
      ['OEBPS/toc.ncx', '<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="' + id + '"/></head>' +
        '<docTitle><text>' + esc(title) + '</text></docTitle><navMap>' +
        chapters.map(([f, t], i) => '<navPoint id="n' + i + '" playOrder="' + (i + 1) + '"><navLabel><text>' + esc(t) + '</text></navLabel><content src="' + f + '"/></navPoint>').join('') + '</navMap></ncx>'],
      ['OEBPS/content.opf', '<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">\n' +
        '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n<dc:identifier id="bookid">' + id + '</dc:identifier>\n<dc:title>' + esc(title) + '</dc:title>\n<dc:language>en</dc:language>\n' +
        (owner ? '<dc:creator>' + esc(owner) + '</dc:creator>\n' : '') + '<dc:publisher>' + esc(brand) + '</dc:publisher>\n<meta property="dcterms:modified">' + modified + '</meta>\n</metadata>\n<manifest>\n' +
        '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>\n<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>\n<item id="css" href="style.css" media-type="text/css"/>\n' +
        chapters.map(([f], i) => '<item id="c' + i + '" href="' + f + '" media-type="application/xhtml+xml"/>').join('\n') +
        '\n</manifest>\n<spine toc="ncx">\n' + chapters.map((c, i) => '<itemref idref="c' + i + '"/>').join('\n') + '\n</spine>\n</package>']
    ];
    return zip(files);
  }

  function fileName(history){
    const d = (history || []).map(h => h && h.dateIso).filter(Boolean).sort();
    return d.length ? 'Training log ' + d[0] + ' to ' + d[d.length - 1] + '.epub' : 'Training log.epub';
  }

  window.BNB_BOOKLET = { epub, fileName };
})();
