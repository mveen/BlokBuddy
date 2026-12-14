import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, addDays, planLearned, dueCards, applyReview, cleanEntry, WAIT_DAYS } from '../js/review.js';
import { normalizeProgress } from '../js/sets.js';

const NOON = new Date(2026, 11, 14, 12).getTime(); // 14 Dec 2026, local time

test('dayOf and addDays use the local calendar day, also over a month and year end', () => {
  assert.equal(dayOf(NOON), '2026-12-14');
  assert.equal(addDays('2026-12-14', 1), '2026-12-15');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29'); // summer time starts in between
});

test('a learned card comes back tomorrow; a planned card keeps its plan', () => {
  const r = { b: { box: 3, due: '2026-12-20' } };
  planLearned(r, ['a', 'b'], NOON);
  assert.deepEqual(r.a, { box: 1, due: '2026-12-15' });
  assert.deepEqual(r.b, { box: 3, due: '2026-12-20' });
});

test('dueCards: today and earlier, not later, not unplanned', () => {
  const set = { cards: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] };
  const progress = { review: { a: { box: 1, due: '2026-12-14' }, b: { box: 2, due: '2026-12-01' }, c: { box: 1, due: '2026-12-15' } } };
  assert.deepEqual(dueCards(set, progress, NOON).map(c => c.id), ['a', 'b']);
  assert.deepEqual(dueCards(set, null, NOON), []);
});

test('applyReview: right = one box up and longer wait; wrong = box 1, tomorrow', () => {
  assert.deepEqual(applyReview({ box: 1 }, true, NOON), { box: 2, due: addDays('2026-12-14', WAIT_DAYS[1]) });
  assert.deepEqual(applyReview({ box: 5 }, true, NOON), { box: 5, due: addDays('2026-12-14', 14) });
  assert.deepEqual(applyReview({ box: 4 }, false, NOON), { box: 1, due: '2026-12-15' });
});

test('cleanEntry and normalizeProgress keep only good review entries of cards in the set', () => {
  assert.equal(cleanEntry({ box: 2, due: 'gisteren' }), null);
  assert.deepEqual(cleanEntry({ box: 9, due: '2026-12-20' }), { box: 5, due: '2026-12-20' });
  const set = { cards: [{ id: 'a' }, { id: 'b' }] };
  const p = normalizeProgress({ stages: {}, hard: {}, review: { a: { box: 2, due: '2026-12-20' }, b: { due: 'x' }, gone: { box: 1, due: '2026-12-20' } } }, set);
  assert.deepEqual(p.review, { a: { box: 2, due: '2026-12-20' } });
  // Old progress without review still works.
  assert.deepEqual(normalizeProgress({ stages: {}, hard: {} }, set).review, {});
});
