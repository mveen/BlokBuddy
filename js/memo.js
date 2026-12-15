// Rules for an own ezelsbruggetje (card.memo). Pure functions, no DOM.
//
// Owner (2026-12-15): an ezelsbruggetje may not be the answer itself, and may not
// differ from it by only 1 or 2 letters. Otherwise it gives the answer away.
// A card is asked both ways, so both the word and the translation count as answer.
// Case, accents, spaces and the kind of apostrophe do not count as a difference here.

import { normalizeAnswer, stripAccents, acceptedAnswers } from './answer.js';

const MAX_DIFF = 2;

const simple = s => stripAccents(normalizeAnswer(s)).replace(/[\s'"-]/g, '');

// Number of letters to add, remove or change to turn a into b (Levenshtein).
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

// true when the memo is (almost) one of the answers of the card.
export function memoGivesAway(memo, card) {
  const m = simple(memo);
  if (!m) return false;
  const answers = [card?.term, card?.def].flatMap(t => (String(t ?? '').trim() ? acceptedAnswers(t) : []));
  return answers.some(a => {
    const s = simple(a);
    return s && Math.abs([...s].length - [...m].length) <= MAX_DIFF && editDistance(s, m) <= MAX_DIFF;
  });
}

// The memo to show while practising: none when it gives the answer away
// (old memos are kept in the set, but are not shown).
export function usableMemo(card) {
  return card?.memo && !memoGivesAway(card.memo, card) ? card.memo : '';
}

export const MEMO_TOO_CLOSE = 'Dit lijkt te veel op het antwoord zelf. Bedenk iets dat je helpt onthouden, zonder het antwoord te verklappen.';
