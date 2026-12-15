import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createLearnSession, startRound, nextQuestion, answerCurrent, isFinished, roundSummary,
  choicesFor, promptAndAnswer, ROUND_SIZE, shuffle,
} from '../js/learn-engine.js';
import { buildTest, gradeTest, markFor, formatMark } from '../js/test-engine.js';

function seeded(seed = 1) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}
const cards = Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, term: `mot${i}`, def: `woord${i}` }));

test('shuffle keeps all items', () => {
  assert.deepEqual(shuffle([1, 2, 3, 4], seeded()).sort(), [1, 2, 3, 4]);
});

test('promptAndAnswer directions', () => {
  assert.deepEqual(promptAndAnswer(cards[0], 'term'), { prompt: 'woord0', answer: 'mot0', answerSide: 'term' });
  assert.deepEqual(promptAndAnswer(cards[0], 'def'), { prompt: 'mot0', answer: 'woord0', answerSide: 'def' });
});

test('choices contain the right answer once and no duplicates', () => {
  const c = choicesFor(cards[3], 'term', cards, seeded(3));
  assert.equal(c.length, 4);
  assert.equal(c.filter(x => x === 'mot3').length, 1);
  assert.equal(new Set(c).size, 4);
});

test('learn: all correct -> finished after choice + written for every card', () => {
  const s = createLearnSession(cards, { rnd: seeded(5) });
  let asked = 0, types = new Set();
  while (!isFinished(s)) {
    assert.ok(startRound(s) > 0);
    let q;
    while ((q = nextQuestion(s))) { types.add(q.type); answerCurrent(s, true); asked++; }
  }
  assert.equal(asked, cards.length * 2);
  assert.deepEqual([...types].sort(), ['choice', 'written']);
});

test('learn: round has at most ROUND_SIZE cards', () => {
  const s = createLearnSession(cards, { rnd: seeded(2) });
  assert.equal(startRound(s), ROUND_SIZE);
});

test('learn: a wrong answer comes back in the same round', () => {
  const s = createLearnSession(cards.slice(0, 3), { rnd: seeded(7) });
  startRound(s);
  const first = nextQuestion(s);
  answerCurrent(s, false);
  const ids = [];
  let q;
  while ((q = nextQuestion(s))) { ids.push(q.card.id); answerCurrent(s, true); }
  assert.equal(ids[ids.length - 1], first.card.id);
  assert.equal(roundSummary(s).wrong, 1);
});

test('learn: wrong typed answer keeps the card from being mastered', () => {
  const s = createLearnSession(cards.slice(0, 2), { stages: { c0: 1, c1: 2 }, rnd: seeded(1) });
  startRound(s);
  const q = nextQuestion(s);
  assert.equal(q.card.id, 'c0');
  assert.equal(q.type, 'written');
  assert.equal(answerCurrent(s, false), 1);
  assert.equal(isFinished(s), false);
  nextQuestion(s);
  assert.equal(answerCurrent(s, true), 2);
  assert.equal(isFinished(s), true);
});

test('learn: long answers are self-checked, not typed', () => {
  const long = [{ id: 'a', term: 'delta', def: 'x'.repeat(80) }, { id: 'b', term: 'polder', def: 'y'.repeat(80) }];
  const s = createLearnSession(long, { direction: 'def', stages: { a: 1, b: 1 } });
  startRound(s);
  assert.equal(nextQuestion(s).type, 'self');
});

test('learn: a set of one card skips multiple choice', () => {
  const s = createLearnSession([cards[0]]);
  startRound(s);
  assert.equal(nextQuestion(s).type, 'written');
});

test('learn: cards with an empty side are left out', () => {
  const s = createLearnSession([...cards.slice(0, 2), { id: 'x', term: 'a', def: '' }]);
  assert.equal(s.cards.length, 2);
});

test('test: builds the asked number of questions with mixed types', () => {
  const qs = buildTest(cards, { count: 6, types: ['written', 'choice', 'truefalse'], rnd: seeded(4) });
  assert.equal(qs.length, 6);
  assert.deepEqual([...new Set(qs.map(q => q.type))].sort(), ['choice', 'truefalse', 'written']);
  assert.equal(new Set(qs.map(q => q.card.id)).size, 6);
});

test('test: count larger than the set uses every card once', () => {
  assert.equal(buildTest(cards, { count: 50 }).length, cards.length);
});

test('test: grading with the strict accent rule', () => {
  const set = [{ id: '1', term: 'thé', def: 'thee' }, { id: '2', term: 'café', def: 'koffie' }];
  const qs = buildTest(set, { types: ['written'], direction: 'term', rnd: seeded(9) });
  const answers = {};
  for (const q of qs) answers[q.n] = q.answer === 'thé' ? 'the' : 'café';
  const g = gradeTest(qs, answers);
  assert.equal(g.right, 1);
  assert.equal(g.total, 2);
  assert.equal(g.mark, 5.5);
  const wrong = g.results.find(r => !r.correct);
  assert.equal(wrong.check.accentOnly, true);
});

test('test: true/false grading', () => {
  const qs = buildTest(cards, { count: 4, types: ['truefalse'], rnd: seeded(11) });
  const answers = Object.fromEntries(qs.map(q => [q.n, q.truth]));
  assert.equal(gradeTest(qs, answers).mark, 10);
  for (const q of qs) assert.equal(q.truth, q.shown === q.answer);
});

test('test: choice grading and unanswered', () => {
  const qs = buildTest(cards, { count: 2, types: ['choice'], rnd: seeded(12) });
  const g = gradeTest(qs, { 1: qs[0].answer });
  assert.equal(g.right, 1);
});

test('mark', () => {
  assert.equal(markFor(0, 10), 1);
  assert.equal(markFor(10, 10), 10);
  assert.equal(markFor(7, 10), 7.3);
  assert.equal(formatMark(7.3), '7,3');
  assert.equal(formatMark(10), '10,0');
});

test('learn typeOnly: no multiple choice, one typed answer masters a card', () => {
  const s = createLearnSession(cards.slice(0, 4), { typeOnly: true, rnd: seeded(3) });
  startRound(s);
  let q, n = 0;
  while ((q = nextQuestion(s))) { assert.equal(q.type, 'written'); answerCurrent(s, true); n++; }
  assert.equal(n, 4);
  assert.equal(isFinished(s), true);
});

import { hintText } from '../js/learn-engine.js';

test('hint: first letters of every word, punctuation stays, first of several answers', () => {
  assert.equal(hintText('le château'), 'l_ c______');
  assert.equal(hintText("l'élève", 2), "l'él___");
  assert.equal(hintText('het raam / het venster'), 'h__ r___');
  assert.equal(hintText('vingt-deux'), 'v____-d___');
  assert.equal(hintText("l'échange (m)"), "l'é______");
});

test('learn: a right typed answer with a hint is not "gekend" yet', () => {
  const s = createLearnSession(cards.slice(0, 3), { typeOnly: true, rnd: seeded(2) });
  startRound(s);
  const q = nextQuestion(s);
  assert.equal(q.type, 'written');
  assert.equal(answerCurrent(s, true, { hinted: true }), 1);
  const q2 = nextQuestion(s);
  assert.equal(answerCurrent(s, true), 2);
  assert.notEqual(q2.card.id, q.card.id);
});

test('test: match blocks of 2-4 cards, each card one point, numbered per card', () => {
  const qs = buildTest(cards, { count: 10, types: ['match'], rnd: seeded(4) });
  const blocks = qs.filter(q => q.type === 'match');
  assert.ok(blocks.length >= 2);
  assert.equal(blocks.reduce((a, b) => a + b.items.length, 0), 10);
  for (const b of blocks) {
    assert.ok(b.items.length >= 2 && b.items.length <= 5);
    assert.equal(b.last - b.n + 1, b.items.length);
    assert.deepEqual([...b.options].sort(), b.items.map(i => i.answer).sort());
  }
  // All right except one item: 9 of 10.
  const answers = Object.fromEntries(blocks.map(b => [b.n, b.items.map(i => i.answer)]));
  const b0 = blocks[0];
  answers[b0.n] = [...answers[b0.n]];
  [answers[b0.n][0], answers[b0.n][1]] = [answers[b0.n][1], answers[b0.n][0]];
  const g = gradeTest(qs, answers);
  assert.equal(g.total, 10);
  assert.equal(g.right, 8);
  assert.equal(g.mark, markFor(8, 10));
});

test('test: one card left for match becomes a typed question', () => {
  const qs = buildTest(cards.slice(0, 1), { count: 1, types: ['match'], rnd: seeded(1) });
  assert.equal(qs.length, 1);
  assert.equal(qs[0].type, 'written');
  const mixed = buildTest(cards, { count: 5, types: ['written', 'match'], rnd: seeded(9) });
  const total = mixed.reduce((a, q) => a + (q.type === 'match' ? q.items.length : 1), 0);
  assert.equal(total, 5);
});

test('learn warmup: multiple choice the other way round (recognise), then typed the asked way', () => {
  const s = createLearnSession(cards, { direction: 'term', warmup: true, rnd: seeded(7) });
  startRound(s);
  const q1 = nextQuestion(s);
  assert.equal(q1.type, 'choice');
  assert.equal(q1.answerSide, 'def', 'pick the Dutch meaning of the French word');
  assert.ok(q1.prompt.startsWith('mot'));
  assert.ok(q1.choices.includes(q1.answer) && q1.choices.every(c => c.startsWith('woord')));
  answerCurrent(s, true);
  // Later in the session the same card is typed in the asked direction (French).
  let typed = null;
  for (let guard = 0; guard < 50 && !typed; guard++) {
    const q = nextQuestion(s);
    if (!q) { startRound(s); continue; }
    if (q.type === 'written') typed = q; else answerCurrent(s, true);
  }
  assert.equal(typed.answerSide, 'term');
  // No warmup with "door elkaar", and not without the option.
  assert.equal(createLearnSession(cards, { direction: 'mixed', warmup: true }).warmup, false);
  const plain = createLearnSession(cards, { direction: 'term', rnd: seeded(7) });
  startRound(plain);
  assert.equal(nextQuestion(plain).answerSide, 'term');
});

test('learn: a new round starts with the recognised cards (stage 1), then new ones', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ id: `m${i}`, term: `mot${i}`, def: `woord${i}` }));
  const stages = Object.fromEntries(many.slice(30).map(c => [c.id, 1])); // 10 recognised
  const s = createLearnSession(many, { stages, rnd: seeded(11) });
  startRound(s);
  assert.equal(s.roundCards.length, ROUND_SIZE);
  assert.ok(s.roundCards.every(c => s.stage[c.id] === 1), 'all 7 are recognised cards');
  // Fewer recognised than a round: the rest is new.
  const s2 = createLearnSession(many, { stages: { m0: 1, m1: 2 }, rnd: seeded(3) });
  startRound(s2);
  assert.equal(s2.roundCards[0].id, 'm0');
  assert.ok(!s2.roundCards.some(c => c.id === 'm1'), 'gekend cards are not asked');
});
