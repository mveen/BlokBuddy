import test from 'node:test';
import assert from 'node:assert/strict';
import { memoGivesAway, usableMemo } from '../js/memo.js';

const card = { term: 'delude', def: 'wijsmaken' };

test('memo equal to the answer gives it away (both sides of the card)', () => {
  assert.equal(memoGivesAway('delude', card), true);
  assert.equal(memoGivesAway('wijsmaken', card), true);
  assert.equal(memoGivesAway(' Delude ', card), true);
});

test('memo 1 or 2 letters off gives it away', () => {
  assert.equal(memoGivesAway('delud', card), true);
  assert.equal(memoGivesAway('delute', card), true);
  assert.equal(memoGivesAway('deluded', card), true);
  assert.equal(memoGivesAway('dilute', card), true);
  assert.equal(memoGivesAway('wijs maken', card), true);
});

test('memo 3 or more letters off, or a real ezelsbruggetje, is fine', () => {
  assert.equal(memoGivesAway('de-luuude: iemand iets op de mouw spelden', card), false);
  assert.equal(memoGivesAway('delusion', card), false);
  assert.equal(memoGivesAway('denk aan "illusie"', card), false);
});

test('accents and parts of the answer count', () => {
  const c = { term: "l'élève (m/v)", def: 'de leerling; de scholier' };
  assert.equal(memoGivesAway('een kind in de klas', c), false);
  assert.equal(memoGivesAway('leve', c), true); // l'élève minus 2 letters
  assert.equal(memoGivesAway('eleve', c), true);
  assert.equal(memoGivesAway('scholier', c), true);
  assert.equal(memoGivesAway('de leerlingen', c), true);
});

test('usableMemo hides a memo that gives the answer away, keeps a good one', () => {
  assert.equal(usableMemo({ ...card, memo: 'delude' }), '');
  assert.equal(usableMemo({ ...card, memo: 'illusie' }), 'illusie');
  assert.equal(usableMemo(card), '');
});
