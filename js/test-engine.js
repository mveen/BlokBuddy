// "Toets": a test with a mark (cijfer). Pure functions, no DOM.
import { shuffle, promptAndAnswer, choicesFor, LONG_ANSWER } from './learn-engine.js';
import { checkAnswer } from './answer.js';

export const TEST_TYPES = ['written', 'choice', 'truefalse', 'match'];
export const MATCH_SIZE = 4; // 4 words in one "koppelen" block (5 when one card is left over)

// options: { count, types: ['written','choice','truefalse','match'], direction, rnd }
// A "match" question (koppelen) holds 2 to 4 cards: every card counts as one point.
// Questions are numbered per card, so a block can be "6–8".
export function buildTest(cards, { count = 20, types = ['written', 'choice'], direction = 'term', rnd = Math.random } = {}) {
  const usable = cards.filter(c => c.term && c.def);
  const kinds = types.filter(t => TEST_TYPES.includes(t));
  if (!usable.length || !kinds.length) return [];
  const picked = shuffle(usable, rnd).slice(0, Math.max(1, Math.min(count, usable.length)));
  // Which type each card gets, in turns. Cards for "match" are collected in blocks.
  const plan = picked.map((card, i) => ({ card, type: kinds[i % kinds.length] }));
  const matchCards = plan.filter(p => p.type === 'match').map(p => p.card);
  // A block needs at least 2 cards; a single left-over card becomes a typed question.
  const blocks = [];
  for (let i = 0; i < matchCards.length; i += MATCH_SIZE) blocks.push(matchCards.slice(i, i + MATCH_SIZE));
  if (blocks.length && blocks[blocks.length - 1].length < 2) {
    const [lone] = blocks.pop();
    if (blocks.length) blocks[blocks.length - 1].push(lone);
    else plan.find(p => p.card === lone).type = kinds.find(k => k !== 'match') ?? 'written';
  }
  const blockOf = new Map(blocks.flatMap(b => b.map(c => [c, b])));
  const out = [];
  let n = 1;
  const single = (card, type) => {
    const { prompt, answer, answerSide } = promptAndAnswer(card, direction, rnd);
    if (type !== 'written' && usable.length < 2) type = 'written';
    if (type === 'written' && [...answer].length > LONG_ANSWER) type = usable.length >= 2 ? 'choice' : 'written';
    const q = { n: n++, card, prompt, answer, answerSide, type, points: 1 };
    if (type === 'choice') q.choices = choicesFor(card, answerSide, usable, rnd);
    if (type === 'truefalse') {
      const others = usable.filter(c => c.id !== card.id && c[answerSide].trim().toLowerCase() !== answer.trim().toLowerCase());
      const truth = !others.length || rnd() < 0.5;
      q.shown = truth ? answer : others[Math.floor(rnd() * others.length)][answerSide];
      q.truth = truth;
    }
    return q;
  };
  // Order: the types in the same order as chosen, a block where its first card was.
  const done = new Set();
  for (const p of plan) {
    if (p.type !== 'match' || !blockOf.has(p.card)) { out.push(single(p.card, p.type === 'match' ? 'written' : p.type)); continue; }
    const block = blockOf.get(p.card);
    if (done.has(block)) continue;
    done.add(block);
    // One direction per block, so all prompts are in the same language.
    const dir = direction === 'mixed' ? (rnd() < 0.5 ? 'term' : 'def') : direction;
    const items = block.map(card => ({ card, ...promptAndAnswer(card, dir, rnd) }));
    const first = n;
    n += items.length;
    out.push({ n: first, last: n - 1, type: 'match', items, options: shuffle(items.map(it => it.answer), rnd), answerSide: items[0].answerSide, points: items.length });
  }
  return out;
}

// answers: { [n]: string | boolean | string[] (match: the chosen answer per item) }
export function gradeTest(questions, answers, { caseSensitive = false } = {}) {
  const results = questions.map(q => {
    const given = answers[q.n];
    let correct = false, check = null, right = 0;
    if (q.type === 'match') {
      const picks = Array.isArray(given) ? given : [];
      const ok = q.items.map((it, i) => picks[i] === it.answer);
      right = ok.filter(Boolean).length;
      return { q, given: picks, correct: right === q.items.length, itemsOk: ok, right };
    }
    if (q.type === 'written') {
      check = checkAnswer(given ?? '', q.answer, { caseSensitive });
      correct = check.correct;
    } else if (q.type === 'choice') {
      correct = given === q.answer;
    } else if (q.type === 'truefalse') {
      correct = given === q.truth;
    }
    return { q, given, correct, check, right: correct ? 1 : 0 };
  });
  const right = results.reduce((a, r) => a + r.right, 0);
  const total = questions.reduce((a, q) => a + (q.points ?? 1), 0);
  return { results, right, total, mark: markFor(right, total) };
}

// The Dutch school mark: 1 + 9 x the part that was right, one decimal.
export function markFor(right, total) {
  if (!total) return 1;
  return Math.round((1 + 9 * (right / total)) * 10) / 10;
}

export function formatMark(mark) {
  return mark.toFixed(1).replace('.', ',');
}
