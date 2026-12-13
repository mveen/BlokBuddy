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
    .replace(/^[\s•·*·▪►\-–—]+/, '') // bullets at the start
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

// OCR lines with word boxes -> pairs. A vocabulary list in a book is two columns:
// on each line, the widest gap between two words is where the translation starts.
// lines: [{ text, words: [{ text, bbox: {x0, x1, y0, y1} }] }]
export function pairsFromOcrLines(lines) {
  const usable = (lines ?? []).filter(l => l && l.words && l.words.length);
  if (!usable.length) return [];
  const heights = usable.flatMap(l => l.words.map(w => w.bbox.y1 - w.bbox.y0)).filter(h => h > 0).sort((a, b) => a - b);
  const h = heights[Math.floor(heights.length / 2)] || 20;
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
