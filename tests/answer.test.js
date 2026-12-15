import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAnswer, checkAnswer, acceptedAnswers, diffExpected, stripAccents, partIndex } from '../js/answer.js';

test('exact answer is right', () => {
  assert.equal(checkAnswer('le chien', 'le chien').correct, true);
});

test('missing accent is wrong, and recognised as an accent mistake', () => {
  const r = checkAnswer('le the', 'le thé');
  assert.equal(r.correct, false);
  assert.equal(r.accentOnly, true);
});

test('wrong accent direction (è vs é) is wrong', () => {
  assert.equal(checkAnswer('élève', 'élève').correct, true);
  assert.equal(checkAnswer('éléve', 'élève').correct, false);
  assert.equal(checkAnswer('éléve', 'élève').accentOnly, true);
});

test('cedille and oe ligature are strict', () => {
  assert.equal(checkAnswer('garcon', 'garçon').correct, false);
  assert.equal(checkAnswer('garçon', 'garçon').correct, true);
  assert.equal(checkAnswer('soeur', 'sœur').correct, false);
  assert.equal(checkAnswer('soeur', 'sœur').accentOnly, true);
});

test('decomposed unicode (e + combining accent) equals é', () => {
  assert.equal(checkAnswer('café', 'café').correct, true);
});

test('phone apostrophe equals straight apostrophe', () => {
  assert.equal(checkAnswer('l’homme', "l'homme").correct, true);
  assert.equal(checkAnswer("l' homme", "l'homme").correct, true);
  assert.equal(checkAnswer('aujourd’hui', "aujourd'hui").correct, true);
});

test('spaces at the ends and double spaces are forgiven', () => {
  assert.equal(checkAnswer('  le   chat ', 'le chat').correct, true);
});

test('case is forgiven by default, strict when the set says so', () => {
  assert.equal(checkAnswer('Le Chat', 'le chat').correct, true);
  const r = checkAnswer('hund', 'Hund', { caseSensitive: true });
  assert.equal(r.correct, false);
  assert.equal(r.caseOnly, true);
  assert.equal(checkAnswer('Hund', 'Hund', { caseSensitive: true }).correct, true);
});

test('article is required when the card has it', () => {
  assert.equal(checkAnswer('chien', 'le chien').correct, false);
});

test('alternatives with / and ;', () => {
  assert.deepEqual(acceptedAnswers('son / sa'), ['son / sa', 'son', 'sa']);
  assert.equal(checkAnswer('sa', 'son/sa').correct, true);
  assert.equal(checkAnswer('mooi', 'mooi; knap').correct, true);
  assert.equal(checkAnswer('knap', 'mooi; knap').correct, true);
  assert.equal(checkAnswer('mooi; knap', 'mooi; knap').correct, true);
});

test('alternatives with a comma (2026-12-14)', () => {
  assert.deepEqual(acceptedAnswers('ander, andere'), ['ander, andere', 'ander', 'andere']);
  assert.equal(checkAnswer('ander', 'ander, andere').correct, true);
  assert.equal(checkAnswer('andere', 'ander, andere').correct, true);
  assert.equal(checkAnswer('ander, andere', 'ander, andere').correct, true);
  assert.equal(checkAnswer('de tocht', 'de wandeling, de tocht').correct, true);
  assert.equal(checkAnswer('blesse', 'blessé, blessée').correct, false, 'accents still count');
  assert.equal(checkAnswer('omtrent', 'rondom, ongeveer / omtrent').correct, true);
});

test('text between brackets is optional (2026-12-14)', () => {
  assert.equal(checkAnswer("l'échange", "l'échange (m)").correct, true);
  assert.equal(checkAnswer("l'échange (m)", "l'échange (m)").correct, true);
  assert.equal(checkAnswer("l'echange", "l'échange (m)").correct, false, 'accents still count');
  assert.equal(checkAnswer('door', 'door(heen)').correct, true);
  assert.equal(checkAnswer('doorheen', 'door(heen)').correct, true);
  assert.equal(checkAnswer('accro', 'accro (à)').correct, true);
  assert.equal(checkAnswer('accro à', 'accro (à)').correct, true);
  assert.equal(checkAnswer('verslaafd', 'verslaafd (aan), afhankelijk').correct, true);
  assert.equal(checkAnswer('la bande dessinée', 'la bande dessinée (BD)').correct, true);
});

test('1,5 is one answer, not 1 or 5', () => {
  assert.deepEqual(acceptedAnswers('1,5'), ['1,5']);
  assert.equal(checkAnswer('5', '1,5').correct, false);
});

test('km/h is one answer, not km or h', () => {
  assert.deepEqual(acceptedAnswers('km/h'), ['km/h']);
  assert.equal(checkAnswer('km', 'km/h').correct, false);
});

test('empty answer is wrong', () => {
  assert.equal(checkAnswer('', 'oui').correct, false);
  assert.equal(checkAnswer('   ', 'oui').correct, false);
});

test('punctuation is strict', () => {
  assert.equal(checkAnswer('Ça va', 'Ça va?').correct, false);
});

test('normalizeAnswer folds quotes and dashes', () => {
  assert.equal(normalizeAnswer('“Oui” – non'), '"oui" - non');
});

test('stripAccents', () => {
  assert.equal(stripAccents('Ça été œuvre straße'), 'Ca ete oeuvre strasse');
});

test('diffExpected marks the wrong accent', () => {
  const segs = diffExpected('le the', 'le thé');
  assert.deepEqual(segs, [{ text: 'le th', ok: true }, { text: 'é', ok: false }]);
});

test('diffExpected marks a missing letter', () => {
  const segs = diffExpected('maison', 'maisons');
  assert.deepEqual(segs, [{ text: 'maison', ok: true }, { text: 's', ok: false }]);
});

test('closest alternative is shown', () => {
  assert.equal(checkAnswer('sa ', 'son / sa').correct, true);
  assert.equal(checkAnswer('sá', 'son / sa').closest, 'sa');
});

test('slash: one of the answers is enough, exact spelling still counts (2026-12-15)', () => {
  assert.equal(checkAnswer('trilling', 'trilling / schok').correct, true);
  assert.equal(checkAnswer('schok', 'trilling / schok').correct, true);
  assert.equal(checkAnswer('trilling', 'triling / schok').correct, false);
  // The part that was meant is shown, not the whole text.
  assert.equal(checkAnswer('trilling', 'triling / schok').closest, 'triling');
  assert.equal(checkAnswer('schokk', 'triling / schok').closest, 'schok');
  assert.equal(checkAnswer('trilling, schok', 'trilling, schok').correct, true);
});

test('partIndex finds an alternative as a separate part', () => {
  assert.equal(partIndex('triling / schok', 'triling'), 0);
  assert.equal(partIndex('triling / schok', 'schok'), 10);
  assert.equal(partIndex('ander / an', 'an'), 8);
  assert.equal(partIndex('ander', 'an'), -1);
});
