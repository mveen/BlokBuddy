// Checking a typed answer. Pure functions, no DOM.
//
// The rule (owner, 2026-12-13): an answer is only right when it is 100% exact,
// accents (diacritics) included. Only these differences are forgiven, because they
// are not visible or not typed on purpose:
//   - spaces at the start/end and double spaces;
//   - the kind of apostrophe or quote (phones type ’ instead of ');
//   - the Unicode form of a letter (é as one character or as e + accent);
//   - upper/lower case, unless the set says case counts (German nouns).
// Several correct answers can be given in the card, separated by ";", "," or "/".
// Text between brackets is optional: it may be typed, but does not have to be.

const APOSTROPHES = /[‘’‚‛ʼ`´′]/g;
const QUOTES = /[“”„‟«»″]/g;
const DASHES = /[‐‑‒–—−]/g;

export function normalizeAnswer(s, { caseSensitive = false } = {}) {
  let out = String(s ?? '').normalize('NFC')
    .replace(APOSTROPHES, "'")
    .replace(QUOTES, '"')
    .replace(DASHES, '-')
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*'\s*/g, "'")   // "l' homme" and "l'homme" are the same answer
    .trim();
  if (!caseSensitive) out = out.toLocaleLowerCase('fr');
  return out;
}

export function stripAccents(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe').replace(/Œ/g, 'OE').replace(/æ/g, 'ae').replace(/Æ/g, 'AE').replace(/ß/g, 'ss');
}

// The answers that count as right for a card text: the whole text, and every part
// between ";", "," or "/" (asked by the girls, 2026-12-14: "ander, andere" accepts
// "ander" too). Parts that are empty are ignored.
export function acceptedAnswers(expected) {
  const whole = String(expected ?? '').trim();
  const parts = [];
  // "son/sa" means either; "km/h" and "1,5" are one answer (a part of one letter is no answer).
  const split = (piece, sep) => {
    const p = piece.split(sep).map(x => x.trim());
    return p.length > 1 && p.every(x => [...x].length >= 2) ? p : [piece];
  };
  for (const piece of whole.split(';').map(p => p.trim()).filter(Boolean)) {
    const commaParts = split(piece, ',');
    if (commaParts.length > 1) parts.push(piece);
    for (const c of commaParts) parts.push(...split(c, '/'));
  }
  // Text between brackets may be typed, but does not have to be (owner, 2026-12-14):
  // "l'échange (m)" also accepts "l'échange"; "door(heen)" accepts "door" and "doorheen".
  const withOptional = [whole, ...parts].flatMap(a => {
    if (!/\(.*?\)/.test(a)) return [a];
    const without = a.replace(/\s*\([^()]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    const unbracketed = a.replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
    return [a, without, unbracketed];
  });
  return [...new Set(withOptional)].filter(Boolean);
}

// Result: { correct, accentOnly, caseOnly, closest }
//   accentOnly: wrong, but only the accents differ (the feedback says so)
//   caseOnly:   wrong only because case counts in this set
//   closest:    the accepted answer closest to what was typed (to show the difference)
export function checkAnswer(typed, expected, { caseSensitive = false } = {}) {
  const t = normalizeAnswer(typed, { caseSensitive });
  const options = acceptedAnswers(expected);
  const result = { correct: false, accentOnly: false, caseOnly: false, closest: options[0] ?? '' };
  if (!t) return result;
  for (const opt of options) {
    if (normalizeAnswer(opt, { caseSensitive }) === t) return { ...result, correct: true, closest: opt };
  }
  for (const opt of options) {
    const o = normalizeAnswer(opt, { caseSensitive });
    if (caseSensitive && normalizeAnswer(opt) === normalizeAnswer(typed)) return { ...result, caseOnly: true, closest: opt };
    if (stripAccents(o) === stripAccents(t)) return { ...result, accentOnly: true, closest: opt };
  }
  // The fewest letters to change: "trilling" is closest to "triling" in "triling / schok",
  // not to the whole text (owner, 2026-12-15: only the part you meant is marked).
  let best = options[0] ?? '', bestScore = Infinity;
  for (const opt of options) {
    const score = editDistance(normalizeAnswer(opt, { caseSensitive }), t);
    if (score < bestScore) { best = opt; bestScore = score; }
  }
  return { ...result, closest: best };
}

function editDistance(a, b) {
  const A = [...a], B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[B.length];
}

// Where one alternative stands in the whole card text, as a separate part (not inside
// another word): "sa" in "son / sa" is at 6. -1 when it is not there as such.
export function partIndex(whole, part) {
  const sep = ch => ch === undefined || /[\s;,/()]/.test(ch);
  for (let i = whole.indexOf(part); i >= 0; i = whole.indexOf(part, i + 1)) {
    if (sep(whole[i - 1]) && sep(whole[i + part.length])) return i;
  }
  return -1;
}

// Marks the letters of `expected` that the pupil got wrong or left out, so the
// feedback can show exactly where the mistake is (an accent, a letter).
// Returns [{ text, ok }] segments of the expected answer.
export function diffExpected(typed, expected) {
  const A = [...String(expected)];
  const B = [...normalizeAnswer(typed, { caseSensitive: true })];
  const eq = (x, y) => x === y || x.toLocaleLowerCase('fr') === y.toLocaleLowerCase('fr');
  const n = A.length, m = B.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = eq(A[i], B[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const marks = [];
  let i = 0, j = 0;
  while (i < n) {
    if (j < m && eq(A[i], B[j])) { marks.push(true); i++; j++; }
    else if (j < m && dp[i][j + 1] >= dp[i + 1][j]) { j++; }
    else { marks.push(false); i++; }
  }
  const segs = [];
  A.forEach((ch, k) => {
    const ok = marks[k] || /\s/.test(ch);
    const last = segs[segs.length - 1];
    if (last && last.ok === ok) last.text += ch; else segs.push({ text: ch, ok });
  });
  return segs;
}
