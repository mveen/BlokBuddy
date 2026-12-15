import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dayOf, addDays, daysBetween, planLearned, dueCards, applyReview, cleanEntry, WAIT_DAYS, testLimit, effectiveDue, nextDueDay, testStatus, daysText, formatDay,
} from '../js/review.js';
import { normalizeProgress, cleanSet } from '../js/sets.js';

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
  assert.deepEqual(r.a, { box: 1, due: '2026-12-15', last: '2026-12-14' });
  assert.deepEqual(r.b, { box: 3, due: '2026-12-20' });
});

test('dueCards: today and earlier, not later, not unplanned', () => {
  const set = { cards: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] };
  const progress = { review: { a: { box: 1, due: '2026-12-14' }, b: { box: 2, due: '2026-12-01' }, c: { box: 1, due: '2026-12-15' } } };
  assert.deepEqual(dueCards(set, progress, NOON).map(c => c.id), ['a', 'b']);
  assert.deepEqual(dueCards(set, null, NOON), []);
});

test('applyReview (FSRS): right = longer wait each time, hint = shorter, wrong = tomorrow and box 1', () => {
  const day = (n) => new Date(2026, 11, 14 + n, 12).getTime();
  const first = applyReview(undefined, 'good', day(0));
  assert.equal(first.box, 1);
  assert.equal(first.last, '2026-12-14');
  assert.ok(first.due > '2026-12-15', 'a new card that was right waits more than a day');
  // Right again on its day: the wait grows.
  const second = applyReview(first, true, new Date(first.due.replace(/-/g, '/') + ' 12:00').getTime());
  assert.equal(second.box, 2);
  assert.ok(daysBetween(first.last, first.due) < daysBetween(second.last, second.due), 'wait grows');
  // With a hint (hard) the wait is shorter than right on the first try.
  const now = new Date(first.due.replace(/-/g, '/') + ' 12:00').getTime();
  const hard = applyReview(first, 'hard', now);
  assert.ok(hard.due < second.due);
  // Wrong: tomorrow, box 1, one lapse more.
  const wrong = applyReview(second, false, day(20));
  assert.equal(wrong.box, 1);
  assert.equal(wrong.due, addDays(dayOf(day(20)), 1));
  assert.equal(wrong.lapses, 1);
  assert.equal(applyReview(second, 'again', day(20)).due, wrong.due);
});

test('applyReview: a card from the old plan (only box and due) goes on from its box', () => {
  // Box 3 = waited 4 days. Right again: it waits longer than that now.
  const next = applyReview({ box: 3, due: '2026-12-14' }, 'good', NOON);
  assert.equal(next.box, 4);
  assert.ok(daysBetween('2026-12-14', next.due) > WAIT_DAYS[2], `waits ${daysBetween('2026-12-14', next.due)} days`);
  assert.ok(next.s > 0 && next.d >= 1 && next.d <= 10);
});

test('testLimit: before a test the wait is at most 40% of the days left, the last time the day before', () => {
  assert.equal(testLimit('2026-12-14', '2026-12-21'), '2026-12-17'); // 7 left -> 3 days
  assert.equal(testLimit('2026-12-17', '2026-12-21'), '2026-12-19'); // 4 left -> 2 days
  assert.equal(testLimit('2026-12-19', '2026-12-21'), '2026-12-20'); // 2 left -> the day before
  assert.equal(testLimit('2026-12-20', '2026-12-21'), null);         // repeated the day before: done
  assert.equal(testLimit('2026-12-22', '2026-12-21'), null);         // test is past
  assert.equal(testLimit('2026-12-14', undefined), null);
  assert.equal(testLimit('2026-12-14', '2027-01-13'), '2026-12-26'); // 30 left -> 12 days
});

test('a test date brings cards back sooner, also cards planned before the date was set', () => {
  const entry = { box: 5, due: '2026-12-30', last: '2026-12-14' };
  assert.equal(effectiveDue(entry, undefined), '2026-12-30');
  assert.equal(effectiveDue(entry, '2026-12-21'), '2026-12-17');
  // An old entry without "last": last = due minus the wait of its box.
  assert.equal(effectiveDue({ box: 5, due: '2026-12-28' }, '2026-12-21'), '2026-12-17');
  // A card that comes back sooner anyway keeps its own day.
  assert.equal(effectiveDue({ box: 1, due: '2026-12-15', last: '2026-12-14' }, '2026-12-21'), '2026-12-15');
  const set = { testDate: '2026-12-21', cards: [{ id: 'a' }, { id: 'b' }] };
  const progress = { stages: { a: 2 }, review: { a: entry } };
  const at17 = new Date(2026, 11, 17, 12).getTime();
  assert.deepEqual(dueCards(set, progress, NOON).map(c => c.id), []);
  assert.deepEqual(dueCards(set, progress, at17).map(c => c.id), ['a']);
  assert.deepEqual(dueCards({ ...set, testDate: undefined }, progress, at17), []);
  assert.equal(nextDueDay(set, progress, NOON), '2026-12-17');
  assert.equal(nextDueDay({ ...set, testDate: undefined }, progress, NOON), '2026-12-30');
});

test('testStatus: days left, words still to learn, words due; nothing after the test', () => {
  const set = { testDate: '2026-12-17', cards: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  const progress = { stages: { a: 2, b: 1 }, review: { a: { box: 1, due: '2026-12-14', last: '2026-12-13' } } };
  assert.deepEqual(testStatus(set, progress, NOON), { testDate: '2026-12-17', daysLeft: 3, toLearn: 2, due: 1, total: 3 });
  assert.equal(testStatus(set, progress, new Date(2026, 11, 17, 9).getTime()).daysLeft, 0);
  assert.equal(testStatus(set, progress, new Date(2026, 11, 18, 9).getTime()), null);
  assert.equal(testStatus({ cards: [] }, progress, NOON), null);
  assert.deepEqual([0, 1, 2, 5].map(daysText), ['vandaag', 'morgen', 'overmorgen', 'over 5 dagen']);
  assert.match(formatDay('2026-12-16'), /woensdag 16 december/);
});

test('cleanSet keeps a good test date and an own ezelsbruggetje (optional fields)', () => {
  const base = { id: 's1', title: 'Frans', subject: 'Frans', termLang: 'fr', defLang: 'nl', cards: [
    { id: 'a', term: 'le chou', def: 'de kool', memo: '  sjoe, een kool  ' }, { id: 'b', term: 'le chat', def: 'de kat', memo: '' }] };
  const { set } = cleanSet({ ...base, testDate: '2026-12-21' });
  assert.equal(set.testDate, '2026-12-21');
  assert.equal(set.cards[0].memo, 'sjoe, een kool');
  assert.equal('memo' in set.cards[1], false);
  assert.equal('testDate' in cleanSet({ ...base, testDate: 'volgende week' }).set, false);
  assert.equal('testDate' in cleanSet(base).set, false);
});

test('cleanEntry and normalizeProgress keep only good review entries of cards in the set', () => {
  assert.equal(cleanEntry({ box: 2, due: 'gisteren' }), null);
  assert.deepEqual(cleanEntry({ box: 9, due: '2026-12-20' }), { box: 5, due: '2026-12-20' });
  assert.deepEqual(cleanEntry({ box: 2, due: '2026-12-20', last: '2026-12-14', s: 6.1, d: 4.2, reps: 3, lapses: 1 }),
    { box: 2, due: '2026-12-20', last: '2026-12-14', s: 6.1, d: 4.2, reps: 3, lapses: 1 });
  // Broken FSRS numbers are dropped; the plan itself stays.
  assert.deepEqual(cleanEntry({ box: 2, due: '2026-12-20', last: 'x', s: 'veel', d: 99 }), { box: 2, due: '2026-12-20' });
  const set = { cards: [{ id: 'a' }, { id: 'b' }] };
  const p = normalizeProgress({ stages: {}, hard: {}, review: { a: { box: 2, due: '2026-12-20' }, b: { due: 'x' }, gone: { box: 1, due: '2026-12-20' } } }, set);
  assert.deepEqual(p.review, { a: { box: 2, due: '2026-12-20' } });
  // Old progress without review still works.
  assert.deepEqual(normalizeProgress({ stages: {}, hard: {} }, set).review, {});
});
