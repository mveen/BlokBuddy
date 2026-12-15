// Sets (a list of cards) and progress. Pure functions, no DOM.
import { cleanEntry, isDay } from './review.js';

export const SUBJECTS = ['Frans', 'Engels', 'Duits', 'Spaans', 'Nederlands', 'Aardrijkskunde', 'Geschiedenis', 'Biologie', 'Overig'];

// Languages a side of a card can be in: for read-aloud, the accent buttons and the
// photo recognition (Tesseract language code).
export const LANGUAGES = {
  fr: { label: 'Frans', speech: 'fr-FR', ocr: 'fra' },
  en: { label: 'Engels', speech: 'en-GB', ocr: 'eng' },
  de: { label: 'Duits', speech: 'de-DE', ocr: 'deu' },
  es: { label: 'Spaans', speech: 'es-ES', ocr: 'spa' },
  nl: { label: 'Nederlands', speech: 'nl-NL', ocr: 'nld' },
};

export const SUBJECT_LANG = { Frans: 'fr', Engels: 'en', Duits: 'de', Spaans: 'es' };

export const MAX_CARDS = 500;
export const MAX_TEXT = 500;

export function newId(prefix = '') {
  const rnd = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return prefix + rnd.replace(/-/g, '').slice(0, 16);
}

export function newSet(subject = 'Frans') {
  const termLang = SUBJECT_LANG[subject] ?? 'nl';
  const now = Date.now();
  return {
    id: newId('s'),
    title: '',
    subject,
    termLang,
    defLang: 'nl',
    caseSensitive: termLang === 'de',
    cards: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function newCard(term = '', def = '') {
  return { id: newId('c'), term, def };
}

function clip(s) { return String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT); }

// Cleans a set before saving: trims, drops empty rows, keeps known fields only.
// Optional fields (2026-12-15): set.testDate 'YYYY-MM-DD' (the day of the test) and
// card.memo (an own ezelsbruggetje or the answer in own words).
// Returns { set, dropped } where dropped = rows that had only one side filled in.
export function cleanSet(set) {
  let dropped = 0;
  const cards = [];
  for (const c of set.cards ?? []) {
    const term = clip(c.term), def = clip(c.def);
    if (!term && !def) continue;
    if (!term || !def) { dropped++; continue; }
    const memo = clip(c.memo);
    cards.push(memo ? { id: c.id || newId('c'), term, def, memo } : { id: c.id || newId('c'), term, def });
  }
  return {
    set: {
      id: set.id,
      title: clip(set.title).slice(0, 120) || 'Naamloze set',
      subject: SUBJECTS.includes(set.subject) ? set.subject : 'Overig',
      termLang: LANGUAGES[set.termLang] ? set.termLang : 'nl',
      defLang: LANGUAGES[set.defLang] ? set.defLang : 'nl',
      caseSensitive: Boolean(set.caseSensitive),
      cards: cards.slice(0, MAX_CARDS),
      ...(isDay(set.testDate) ? { testDate: set.testDate } : {}),
      createdAt: set.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    },
    dropped,
  };
}

// Progress of one set for one user:
//   { stages: { cardId: 0|1|2 }, hard: { cardId: true }, lastTest: { mark, right, total, at },
//     review: { cardId: { box, due } } }   (review: optional, added 2026-12-14, see review.js)
export function emptyProgress() { return { stages: {}, hard: {}, lastTest: null, review: {} }; }

export function normalizeProgress(p, set) {
  const ids = new Set((set?.cards ?? []).map(c => c.id));
  const out = emptyProgress();
  for (const [id, v] of Object.entries(p?.stages ?? {})) if (ids.has(id)) out.stages[id] = Math.max(0, Math.min(2, Number(v) || 0));
  for (const [id, v] of Object.entries(p?.hard ?? {})) if (ids.has(id) && v) out.hard[id] = true;
  if (p?.lastTest) out.lastTest = p.lastTest;
  for (const [id, v] of Object.entries(p?.review ?? {})) { const e = cleanEntry(v); if (ids.has(id) && e) out.review[id] = e; }
  return out;
}

export function progressSummary(set, progress) {
  const total = set.cards.length;
  const mastered = set.cards.filter(c => (progress?.stages?.[c.id] ?? 0) >= 2).length;
  const hard = set.cards.filter(c => progress?.hard?.[c.id]).length;
  return { total, mastered, hard };
}

export function cardsForMode(set, progress, onlyHard) {
  if (!onlyHard) return set.cards;
  const hard = set.cards.filter(c => progress?.hard?.[c.id]);
  return hard.length ? hard : set.cards;
}

export function langLabel(code) { return LANGUAGES[code]?.label ?? code; }
