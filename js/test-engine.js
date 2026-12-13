// "Toets": a test with a mark (cijfer). Pure functions, no DOM.
import { shuffle, promptAndAnswer, choicesFor, LONG_ANSWER } from './learn-engine.js';
import { checkAnswer } from './answer.js';

export const TEST_TYPES = ['written', 'choice', 'truefalse'];

// options: { count, types: ['written','choice','truefalse'], direction, rnd }
export function buildTest(cards, { count = 20, types = ['written', 'choice'], direction = 'term', rnd = Math.random } = {}) {
  const usable = cards.filter(c => c.term && c.def);
  const kinds = types.filter(t => TEST_TYPES.includes(t));
  if (!usable.length || !kinds.length) return [];
  const picked = shuffle(usable, rnd).slice(0, Math.max(1, Math.min(count, usable.length)));
  return picked.map((card, i) => {
    let type = kinds[i % kinds.length];
    const { prompt, answer, answerSide } = promptAndAnswer(card, direction, rnd);
    if (type !== 'written' && usable.length < 2) type = 'written';
    if (type === 'written' && [...answer].length > LONG_ANSWER) type = usable.length >= 2 ? 'choice' : 'written';
    const q = { n: i + 1, card, prompt, answer, answerSide, type };
    if (type === 'choice') q.choices = choicesFor(card, answerSide, usable, rnd);
    if (type === 'truefalse') {
      const others = usable.filter(c => c.id !== card.id && c[answerSide].trim().toLowerCase() !== answer.trim().toLowerCase());
      const truth = !others.length || rnd() < 0.5;
      q.shown = truth ? answer : others[Math.floor(rnd() * others.length)][answerSide];
      q.truth = truth;
    }
    return q;
  });
}

// answers: { [n]: string | boolean }
export function gradeTest(questions, answers, { caseSensitive = false } = {}) {
  const results = questions.map(q => {
    const given = answers[q.n];
    let correct = false, check = null;
    if (q.type === 'written') {
      check = checkAnswer(given ?? '', q.answer, { caseSensitive });
      correct = check.correct;
    } else if (q.type === 'choice') {
      correct = given === q.answer;
    } else if (q.type === 'truefalse') {
      correct = given === q.truth;
    }
    return { q, given, correct, check };
  });
  const right = results.filter(r => r.correct).length;
  return { results, right, total: questions.length, mark: markFor(right, questions.length) };
}

// The Dutch school mark: 1 + 9 x the part that was right, one decimal.
export function markFor(right, total) {
  if (!total) return 1;
  return Math.round((1 + 9 * (right / total)) * 10) / 10;
}

export function formatMark(mark) {
  return mark.toFixed(1).replace('.', ',');
}
