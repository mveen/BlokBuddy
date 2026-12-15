// "Leren": the learning path, like Quizlet's Learn. Pure functions, no DOM.
//
// Every card climbs two steps:
//   stage 0 (new)       -> a multiple choice question
//   stage 1 (familiar)  -> type the answer yourself (or, for a long answer, say if you knew it)
//   stage 2 (mastered)  -> done
// A round has at most ROUND_SIZE cards. A wrong answer goes to the back of the round
// and comes again until it is right; a wrong typed answer also drops the card back to
// stage 1 (it was not mastered). After the round a summary, then the next round.

export const ROUND_SIZE = 7;
export const LONG_ANSWER = 60; // characters; longer answers are not typed but self-checked

export function shuffle(list, rnd = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// direction: 'term' = the pupil answers with the term (e.g. types the French word),
//            'def'  = answers with the translation, 'mixed' = both, chosen per card.
export function promptAndAnswer(card, direction, rnd = Math.random) {
  const dir = direction === 'mixed' ? (rnd() < 0.5 ? 'term' : 'def') : direction;
  return dir === 'term'
    ? { prompt: card.def, answer: card.term, answerSide: 'term' }
    : { prompt: card.term, answer: card.def, answerSide: 'def' };
}

export function choicesFor(card, answerSide, cards, rnd = Math.random, count = 4) {
  const right = card[answerSide];
  const seen = new Set([right.trim().toLowerCase()]);
  const others = [];
  for (const c of shuffle(cards, rnd)) {
    const v = c[answerSide];
    const key = v.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    others.push(v);
    if (others.length >= count - 1) break;
  }
  return shuffle([right, ...others], rnd);
}

// typeOnly: no multiple choice, every question is typed ("Typen" on the set page).
// warmup: the multiple choice questions go the other way round (recognise the French
//   word first, then write it yourself). Not with direction 'mixed'.
export function createLearnSession(cards, { direction = 'term', stages = {}, typeOnly = false, warmup = false, rnd = Math.random } = {}) {
  const usable = cards.filter(c => c.term && c.def);
  const state = {
    direction,
    typeOnly,
    warmup: warmup && direction !== 'mixed',
    cards: usable,
    stage: Object.fromEntries(usable.map(c => [c.id, Math.min(2, stages[c.id] ?? 0)])),
    queue: [],
    roundCards: [],
    roundCorrectFirstTry: 0,
    roundAnswered: new Set(),
    roundWrong: new Set(),
    round: 0,
    current: null,
    rnd,
  };
  return state;
}

export function masteredCount(s) { return s.cards.filter(c => s.stage[c.id] >= 2).length; }
export function familiarCount(s) { return s.cards.filter(c => s.stage[c.id] === 1).length; }
export function isFinished(s) { return s.cards.length > 0 && masteredCount(s) === s.cards.length; }

export function startRound(s) {
  // Cards that were recognised (multiple choice right, stage 1) come first, so they get
  // typed and become "gekend"; then new cards. In a big set random picking kept
  // bringing new cards, and almost nothing became "gekend".
  const half = shuffle(s.cards.filter(c => s.stage[c.id] === 1), s.rnd);
  const fresh = shuffle(s.cards.filter(c => s.stage[c.id] === 0), s.rnd);
  const pick = [...half, ...fresh].slice(0, ROUND_SIZE);
  s.round += 1;
  s.roundCards = pick;
  s.queue = [...pick];
  s.roundAnswered = new Set();
  s.roundWrong = new Set();
  s.current = null;
  return pick.length;
}

export function questionType(s, card, answer) {
  const stage = s.stage[card.id];
  const enoughForChoice = s.cards.length >= 2;
  if (stage === 0 && enoughForChoice && !s.typeOnly) return 'choice';
  if ([...answer].length > LONG_ANSWER) return 'self';
  return 'written';
}

// The next question, or null when the round is over.
export function nextQuestion(s) {
  if (!s.queue.length) { s.current = null; return null; }
  const card = s.queue[0];
  let { prompt, answer, answerSide } = promptAndAnswer(card, s.direction, s.rnd);
  const type = questionType(s, card, answer);
  if (type === 'choice' && s.warmup) ({ prompt, answer, answerSide } = promptAndAnswer(card, s.direction === 'term' ? 'def' : 'term', s.rnd));
  const q = { card, prompt, answer, answerSide, type };
  if (type === 'choice') q.choices = choicesFor(card, answerSide, s.cards, s.rnd);
  s.current = q;
  return q;
}

// Records the answer to the current question. Returns the new stage of the card.
// hinted: a hint was used; a right typed answer then does not count as "gekend" yet
// (the card stays at stage 1 and comes back in a later round).
export function answerCurrent(s, correct, { hinted = false } = {}) {
  const q = s.current;
  if (!q) throw new Error('no question');
  const id = q.card.id;
  s.queue.shift();
  if (correct) {
    // Multiple choice right: one step up. Typed (or self-checked) right: mastered.
    s.stage[id] = q.type === 'choice' ? Math.min(2, s.stage[id] + 1) : hinted ? Math.max(1, Math.min(s.stage[id], 1)) : 2;
  } else {
    if (q.type !== 'choice') s.stage[id] = Math.min(s.stage[id], 1);
    s.roundWrong.add(id);
    s.queue.push(q.card);
  }
  s.roundAnswered.add(id);
  s.current = null;
  return s.stage[id];
}

export function roundSummary(s) {
  return {
    round: s.round,
    cards: s.roundCards.length,
    wrong: s.roundWrong.size,
    mastered: masteredCount(s),
    familiar: familiarCount(s),
    total: s.cards.length,
  };
}

// A hint for a typed answer: the first `level` letters of every word, the rest as
// underscores ("le ch_____"). Spaces, apostrophes and hyphens stay visible. When a
// card has several right answers ("het raam / het venster") the first one is used;
// text between brackets is left out (it is optional anyway).
export function hintText(answer, level = 1) {
  const first = String(answer ?? '').split(/[;/]/)[0].replace(/\s*\([^()]*\)\s*/g, ' ').trim() || String(answer ?? '');
  return first.split(/(\s+|['’\-])/).map(part => {
    if (!part || /^(\s+|['’\-])$/.test(part)) return part;
    const letters = [...part];
    return letters.map((ch, i) => (i < level ? ch : '_')).join('');
  }).join('');
}
