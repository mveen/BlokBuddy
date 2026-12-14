// "Herhalen": a card you know comes back after a few days, so you keep knowing it.
// Pure functions, no DOM. Simple boxes (Leitner): every time you type a card right
// on its day it moves one box up and waits longer; a mistake sends it back to box 1.
//
// progress.review = { cardId: { box: 1..5, due: 'YYYY-MM-DD' } }  (optional field)

export const WAIT_DAYS = [1, 2, 4, 7, 14]; // box 1 -> 1 day, box 5 -> 14 days
export const MAX_BOX = WAIT_DAYS.length;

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

const VALID_DAY = /^\d{4}-\d{2}-\d{2}$/;
export function cleanEntry(e) {
  if (!e || !VALID_DAY.test(String(e.due))) return null;
  const box = Math.max(1, Math.min(MAX_BOX, Math.round(Number(e.box) || 1)));
  return { box, due: e.due };
}

// A card was just learned (typed right in Leren): from now on it comes back.
// Cards that are already planned keep their plan.
export function planLearned(review, cardIds, now = Date.now()) {
  const today = dayOf(now);
  for (const id of cardIds) {
    if (!review[id]) review[id] = { box: 1, due: addDays(today, WAIT_DAYS[0]) };
  }
  return review;
}

// The cards of a set that should be repeated today (or were forgotten earlier).
export function dueCards(set, progress, now = Date.now()) {
  const today = dayOf(now);
  const r = progress?.review ?? {};
  return set.cards.filter(c => r[c.id] && r[c.id].due <= today);
}

// After repeating one card: right on the first try = one box up, wrong = box 1.
// Either way the card waits again (a wrong card comes back tomorrow).
export function applyReview(entry, rightFirstTry, now = Date.now()) {
  const today = dayOf(now);
  const box = rightFirstTry ? Math.min(MAX_BOX, (entry?.box ?? 1) + 1) : 1;
  const wait = rightFirstTry ? WAIT_DAYS[box - 1] : WAIT_DAYS[0];
  return { box, due: addDays(today, wait) };
}
