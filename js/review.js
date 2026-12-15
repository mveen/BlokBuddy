// "Herhalen": a card you know comes back after a few days, so you keep knowing it.
// Pure functions, no DOM.
//
// When a card comes back is planned with FSRS (the open-source planner that Anki
// uses, vendor/ts-fsrs, MIT): it estimates per card how well you still know it and
// picks the day on which you are about to forget it. Right on the first try = the
// wait grows, right with a hint = it grows a little, wrong = tomorrow again.
//
// With a test date on the set (set.testDate), cards come back more often before the
// test: the wait is at most 40% of the days that are left (Cepeda e.a. 2008), and the
// last time is at the latest the day before the test.
//
// progress.review = { cardId: { box: 1..5, due: 'YYYY-MM-DD',          (since 2026-12-14)
//                               last?, s?, d?, reps?, lapses? } }     (optional, 2026-12-15)
//   last = day of the last time right, s = stability in days, d = difficulty 1..10.
//   box is still kept up to date (1 = just learned or forgotten, 5 = known well).
import { fsrs, generatorParameters, createEmptyCard, Rating, State } from '../vendor/ts-fsrs/ts-fsrs.js';

export const WAIT_DAYS = [1, 2, 4, 7, 14]; // the old boxes; used to start FSRS from an old plan
export const MAX_BOX = WAIT_DAYS.length;
export const TEST_GAP = 0.4; // before a test: wait at most this part of the days that are left

const planner = fsrs(generatorParameters({ enable_short_term: false, enable_fuzz: false, maximum_interval: 180 }));

// The local calendar day of a moment, as 'YYYY-MM-DD' (no time zones in the data).
export function dayOf(now = Date.now()) {
  const d = new Date(now);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return dayOf(new Date(y, m - 1, d + n, 12).getTime());
}

const noonOf = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12); };

// Whole days from day a to day b ('2026-12-14' -> '2026-12-16' = 2).
export function daysBetween(a, b) { return Math.round((noonOf(b) - noonOf(a)) / 86400000); }

const VALID_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = v => VALID_DAY.test(String(v ?? '')) && !Number.isNaN(noonOf(String(v)).getTime());
const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : null);

export function cleanEntry(e) {
  if (!e || !isDay(e.due)) return null;
  const box = Math.max(1, Math.min(MAX_BOX, Math.round(Number(e.box) || 1)));
  const out = { box, due: e.due };
  if (isDay(e.last)) out.last = e.last;
  const s = num(e.s, 0.001, 36500), d = num(e.d, 1, 10);
  if (s !== null && d !== null) {
    out.s = s; out.d = d;
    out.reps = Math.round(num(e.reps, 0, 1e6) ?? 1);
    out.lapses = Math.round(num(e.lapses, 0, 1e6) ?? 0);
  }
  return out;
}

// A card was just learned (typed right in Leren): from now on it comes back, tomorrow.
// Cards that are already planned keep their plan.
export function planLearned(review, cardIds, now = Date.now()) {
  const today = dayOf(now);
  for (const id of cardIds) {
    if (!review[id]) review[id] = { box: 1, due: addDays(today, WAIT_DAYS[0]), last: today };
  }
  return review;
}

// The latest day a card may come back when there is a test: from the day it was last
// repeated, at most 40% of the days that were left; never later than the day before
// the test. No test, the test is past, or repeated the day before: no limit.
export function testLimit(last, testDate) {
  if (!isDay(testDate) || !isDay(last)) return null;
  const left = daysBetween(last, testDate);
  if (left < 2) return null;
  const gap = Math.min(left - 1, Math.max(1, Math.round(left * TEST_GAP)));
  return addDays(last, gap);
}

const lastOf = e => e.last ?? addDays(e.due, -WAIT_DAYS[(e.box ?? 1) - 1]);

// The day a card comes back, with the test taken into account.
export function effectiveDue(entry, testDate) {
  const limit = testLimit(lastOf(entry), testDate);
  return limit && limit < entry.due ? limit : entry.due;
}

// The cards of a set that should be repeated today (or were forgotten earlier).
export function dueCards(set, progress, now = Date.now()) {
  const today = dayOf(now);
  const r = progress?.review ?? {};
  return set.cards.filter(c => r[c.id] && effectiveDue(r[c.id], set.testDate) <= today);
}

// The first day after today on which cards of this set come back (or null).
export function nextDueDay(set, progress, now = Date.now()) {
  const today = dayOf(now);
  const ids = new Set(set.cards.map(c => c.id));
  const days = Object.entries(progress?.review ?? {}).filter(([id]) => ids.has(id))
    .map(([, e]) => effectiveDue(e, set.testDate)).filter(d => d > today).sort();
  return days[0] ?? null;
}

// The FSRS card for a stored entry. An entry from the old plan (only box and due)
// starts with the wait of its box as stability.
function toCard(e) {
  const last = lastOf(e);
  const box = e.box ?? 1;
  return {
    ...createEmptyCard(noonOf(last)),
    due: noonOf(e.due),
    stability: e.s ?? WAIT_DAYS[box - 1],
    difficulty: e.d ?? 5,
    reps: e.reps ?? box,
    lapses: e.lapses ?? 0,
    state: State.Review,
    last_review: noonOf(last),
  };
}

// After repeating one card. result: 'good' (right on the first try; true also works),
// 'hard' (right, but with a hint) or 'again' (wrong; false also works).
// A card that was never planned starts as a new FSRS card.
export function applyReview(entry, result, now = Date.now()) {
  const grade = result === true || result === 'good' ? Rating.Good : result === 'hard' ? Rating.Hard : Rating.Again;
  const today = dayOf(now);
  const card = entry && isDay(entry.due) ? toCard(entry) : createEmptyCard(noonOf(today));
  const next = planner.next(card, noonOf(today), grade).card;
  let due = dayOf(next.due.getTime());
  if (grade === Rating.Again || due <= today) due = addDays(today, 1);
  const box = grade === Rating.Again ? 1 : Math.min(MAX_BOX, (entry?.box ?? 0) + 1);
  return {
    box, due, last: today,
    s: Math.round(next.stability * 1000) / 1000,
    d: Math.round(next.difficulty * 1000) / 1000,
    reps: next.reps, lapses: next.lapses,
  };
}

// For the home screen and the set page: how a set stands for its test.
//   null when there is no test date, or the test is past.
export function testStatus(set, progress, now = Date.now()) {
  if (!isDay(set.testDate)) return null;
  const today = dayOf(now);
  const daysLeft = daysBetween(today, set.testDate);
  if (daysLeft < 0) return null;
  const toLearn = set.cards.filter(c => (progress?.stages?.[c.id] ?? 0) < 2).length;
  return { testDate: set.testDate, daysLeft, toLearn, due: dueCards(set, progress, now).length, total: set.cards.length };
}

// 0 -> 'vandaag', 1 -> 'morgen', 2 -> 'overmorgen', else 'over 5 dagen'.
export function daysText(n) {
  return n === 0 ? 'vandaag' : n === 1 ? 'morgen' : n === 2 ? 'overmorgen' : `over ${n} dagen`;
}

// '2026-12-16' -> 'woensdag 16 december'
export function formatDay(day) {
  return noonOf(day).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
}
