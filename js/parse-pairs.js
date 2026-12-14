// Turning text into word pairs (term + translation). Pure functions, no DOM.
// Used for pasted text and for the text that the photo recognition (ocr.js) finds.

// Separators, strongest first. The one that splits the most lines wins.
const SEPARATORS = [
  { name: 'tab', re: /\t+/ },
  { name: '=', re: /\s*=\s*/ },
  { name: 'dash', re: /\s+[-–—]\s+/ },
  { name: ':', re: /\s*:\s+/ },
  { name: ';', re: /\s*;\s*/ },
  { name: 'spaces', re: /\s{3,}/ },
  { name: ',', re: /\s*,\s*/ },
];

export function cleanCell(s) {
  return String(s ?? '')
    .normalize('NFC')
    .replace(/[|¦]/g, ' ')          // table lines that OCR reads as |
    .replace(/^[\s•·*·▪►\-–—=:~→⇒]+/, '') // bullets, or a separator ("= bladeren") at the start
    .replace(/\s+[=:~→⇒\-–—]+$/, '')         // a separator at the end ("browse =")
    .replace(/^\d{1,3}[.)]\s+/, '')  // numbering "1." or "12)"
    .replace(/\s+/g, ' ')
    .trim();
}

function splitOnce(line, re) {
  const m = line.match(re);
  if (!m || m.index === 0) return null;
  const a = line.slice(0, m.index);
  const b = line.slice(m.index + m[0].length);
  if (!a.trim() || !b.trim()) return null;
  return [a, b];
}

// The strongest separator that splits at least half of the lines (otherwise it is
// not a list). Strongest first, so "beau, belle = mooi" splits on "=", not on ",".
export function detectSeparator(lines) {
  const need = Math.max(1, Math.ceil(lines.length / 2));
  for (const sep of SEPARATORS) {
    const count = lines.filter(l => splitOnce(l, sep.re)).length;
    if (count >= need) return sep;
  }
  return null;
}

// Text -> [{ term, def, ok }]. ok=false: a line that could not be split (shown
// for checking, not ticked). With no separator at all, the lines are taken as
// pairs: line 1 = term, line 2 = translation, and so on.
export function parseText(text) {
  const lines = String(text ?? '').split(/\r?\n/).map(l => l.replace(/\s+$/, '')).filter(l => l.trim());
  if (!lines.length) return [];
  const sep = detectSeparator(lines);
  if (!sep) {
    const pairs = [];
    for (let i = 0; i < lines.length; i += 2) {
      const term = cleanCell(lines[i]), def = cleanCell(lines[i + 1] ?? '');
      pairs.push({ term, def, ok: Boolean(term && def) });
    }
    return pairs;
  }
  return lines.map(line => {
    const parts = splitOnce(line, sep.re);
    if (!parts) return { term: cleanCell(line), def: '', ok: false };
    return { term: cleanCell(parts[0]), def: cleanCell(parts[1]), ok: true };
  }).filter(p => p.term || p.def);
}

const letterCount = s => (String(s).match(/\p{L}/gu) ?? []).length;
const median = a => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)] ?? 0; };

// Column headers such as "FRANÇAIS | NÉERLANDAIS" are no word pair.
const HEADER_WORDS = new Set(['francais', 'frans', 'neerlandais', 'nederlands', 'anglais', 'engels', 'english',
  'allemand', 'duits', 'deutsch', 'espagnol', 'spaans', 'espanol', 'woord', 'vertaling', 'mot', 'traduction']);
export function looksLikeHeader(pair) {
  const words = `${pair.term} ${pair.def}`.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}+/gu) ?? [];
  return words.length > 0 && words.every(w => HEADER_WORDS.has(w));
}

// Pages with more than two columns:
//  - word | example sentences | translation (a book chapter), or
//  - two (or more) word lists side by side: word | translation | word | translation.
// Each line is cut into segments where there is a wide gap between two words; the
// x where segments start shows the columns. Returns null for a plain two-column list
// (then the simpler way below is used).
export function pairsFromColumns(lines, h) {
  const rows = lines.map(line => {
    const words = [...line.words].sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const segs = [];
    for (const w of words) {
      const last = segs[segs.length - 1];
      if (last && w.bbox.x0 - last.x1 < h * 1.2) { last.words.push(w); last.x1 = Math.max(last.x1, w.bbox.x1); }
      else segs.push({ words: [w], x0: w.bbox.x0, x1: w.bbox.x1 });
    }
    for (const sg of segs) {
      sg.y = Math.min(...sg.words.map(w => w.bbox.y0));
    }
    for (const sg of segs) {
      sg.text = sg.words.map(w => w.text).join(' ');
      // Page numbers, pen marks and smudges: (almost) no letters.
      const chars = sg.text.replace(/\s/g, '').length;
      sg.noise = letterCount(sg.text) < 2 || letterCount(sg.text) < chars * 0.5;
    }
    return { segs, y: Math.min(...words.map(w => w.bbox.y0)) };
  }).sort((a, b) => a.y - b.y);
  if (rows.length < 3) return null;

  // Group the segment starts into columns; keep the ones with enough real words.
  const starts = rows.flatMap(r => r.segs).filter(sg => !sg.noise).sort((a, b) => a.x0 - b.x0);
  const groups = [];
  for (const sg of starts) {
    const g = groups[groups.length - 1];
    if (g && sg.x0 - g.last <= h) { g.segs.push(sg); g.last = sg.x0; } else groups.push({ segs: [sg], last: sg.x0 });
  }
  const need = Math.max(3, Math.ceil(rows.length * 0.2));
  const cols = groups.filter(g => g.segs.length >= need && median(g.segs.map(sg => letterCount(sg.text))) >= 3)
    .map(g => ({ x: Math.min(...g.segs.map(sg => sg.x0)), letters: median(g.segs.map(sg => letterCount(sg.text))) }));
  if (cols.length < 3) return null;

  const pitch = median(rows.slice(1).map((r, i) => r.y - rows[i].y).filter(d => d > h * 0.5)) || h * 2;
  const near = dy => dy <= Math.max(pitch * 1.5, h * 2.5);
  const colIndex = sg => {
    if (sg.noise || sg.x0 < cols[0].x - h) return -1;
    let i = 0;
    while (i + 1 < cols.length && sg.x0 >= cols[i + 1].x - h) i++;
    return i;
  };
  const textIn = (segs, i) => cleanCell(segs.filter(sg => colIndex(sg) === i).map(sg => sg.text).join(' '));
  const colY = (segs, i, rowY) => Math.min(...segs.filter(sg => colIndex(sg) === i).map(sg => sg.y ?? rowY), Infinity);
  const done = list => list.map(p => ({ term: p.term, def: p.def, ok: Boolean(p.term && p.def) }))
    .filter(p => !looksLikeHeader(p));

  // A column of sentences (far more letters than a word) means: word | sentences | translation.
  const sentences = cols.some(c => c.letters >= 20);
  if (sentences) {
    const termCol = cols.findIndex(c => c.letters < 20), defCol = cols.length - 1;
    const out = [];
    let cur = null, lastTermY = -Infinity, lastDefY = -Infinity;
    for (const { segs, y } of rows) {
      const term = textIn(segs, termCol), def = textIn(segs, defCol);
      const ty = colY(segs, termCol, y), dy = colY(segs, defCol, y);
      if (term) {
        // The next line of a long word (no translation yet, right below), or a new entry.
        if (cur && !cur.def && near(ty - lastTermY)) cur.term = cleanCell(cur.term + ' ' + term);
        else { cur = { term, def: '' }; out.push(cur); }
        lastTermY = ty;
      }
      if (def) {
        // In a book the translation is often on the line below the word.
        if (cur && (!cur.def || near(dy - lastDefY))) cur.def = cleanCell(cur.def ? cur.def + ' ' + def : def);
        else { cur = { term: '', def }; out.push(cur); }
        lastDefY = dy;
      }
    }
    return done(out);
  }

  // Lists side by side: columns in pairs (word, translation), each list read top to
  // bottom. A line with only a word or only a translation continues the line above.
  // Here a word may sit close to the next column (a long word), so place each word
  // by where it starts instead of by segment.
  for (const row of rows) {
    row.segs = row.segs.flatMap(sg => sg.noise ? [sg] : sg.words.map(w => ({ text: w.text, x0: w.bbox.x0, y: w.bbox.y0, noise: false })));
  }
  const out = [];
  for (let t = 0; t + 1 < cols.length; t += 2) {
    let cur = null, lastY = -Infinity;
    for (const { segs, y } of rows) {
      const term = textIn(segs, t), def = textIn(segs, t + 1);
      if (!term && !def) continue;
      if (term && def) { cur = { term, def }; out.push(cur); }
      else if (cur && near(y - lastY)) {
        if (term) cur.term = cleanCell(cur.term + ' ' + term); else cur.def = cleanCell(cur.def + ' ' + def);
      } else { cur = { term, def }; out.push(cur); }
      lastY = y;
    }
  }
  return done(out);
}

// OCR lines with word boxes -> pairs. A vocabulary list in a book is two columns:
// on each line, the widest gap between two words is where the translation starts.
// lines: [{ text, words: [{ text, bbox: {x0, x1, y0, y1} }] }]
export function pairsFromOcrLines(lines) {
  const usable = (lines ?? []).filter(l => l && l.words && l.words.length);
  if (!usable.length) return [];
  const heights = usable.flatMap(l => l.words.map(w => w.bbox.y1 - w.bbox.y0)).filter(h => h > 0).sort((a, b) => a - b);
  const h = heights[Math.floor(heights.length / 2)] || 20;
  const threeColumns = pairsFromColumns(usable, h);
  if (threeColumns) return threeColumns;
  // Where does the right column start? Most lines split near the same x.
  const splits = [];
  const perLine = usable.map(line => {
    const words = [...line.words].sort((a, b) => a.bbox.x0 - b.bbox.x0);
    let gapAt = -1, gap = 0;
    for (let i = 1; i < words.length; i++) {
      const g = words[i].bbox.x0 - words[i - 1].bbox.x1;
      if (g > gap) { gap = g; gapAt = i; }
    }
    if (gapAt > 0 && gap >= h * 1.2) splits.push(words[gapAt].bbox.x0);
    return { words, gapAt, gap };
  });
  splits.sort((a, b) => a - b);
  const column = splits.length >= Math.max(2, Math.ceil(usable.length / 3)) ? splits[Math.floor(splits.length / 2)] : null;

  const out = [];
  for (const { words, gapAt, gap } of perLine) {
    const text = words.map(w => w.text).join(' ');
    let cut = -1;
    if (column !== null) {
      // First word that starts in the right column (with some tolerance).
      cut = words.findIndex(w => w.bbox.x0 >= column - h * 1.5);
      if (cut === 0) {
        // A line that only has right-column words: it continues the translation above.
        const prev = out[out.length - 1];
        if (prev && prev.ok) { prev.def = cleanCell(prev.def + ' ' + text); continue; }
        out.push({ term: '', def: cleanCell(text), ok: false });
        continue;
      }
    } else if (gapAt > 0 && gap >= h * 1.2) {
      cut = gapAt;
    }
    if (cut > 0) {
      const term = cleanCell(words.slice(0, cut).map(w => w.text).join(' '));
      const def = cleanCell(words.slice(cut).map(w => w.text).join(' '));
      out.push({ term, def, ok: Boolean(term && def) });
    } else {
      // No column gap: maybe the line has a separator like "=" or " - ".
      const parsed = parseText(text)[0];
      if (parsed && parsed.ok && parsed.def) out.push(parsed);
      else out.push({ term: cleanCell(text), def: '', ok: false });
    }
  }
  return out.filter(p => p.term || p.def);
}

// Drops lines that are clearly no word pair: page numbers, a lone character.
export function looksLikeNoise(pair) {
  const all = `${pair.term} ${pair.def}`.trim();
  if (!all) return true;
  if (/^[\d\s.,:;/()-]+$/.test(all)) return true;
  if ([...all.replace(/\s/g, '')].length < 2) return true;
  return false;
}
