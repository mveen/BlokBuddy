import test from 'node:test';
import assert from 'node:assert/strict';
import { parseText, pairsFromOcrLines, looksLikeNoise, cleanCell, detectSeparator } from '../js/parse-pairs.js';

test('dash separated list', () => {
  const p = parseText('le chien - de hond\nla maison - het huis\n');
  assert.deepEqual(p, [
    { term: 'le chien', def: 'de hond', ok: true },
    { term: 'la maison', def: 'het huis', ok: true },
  ]);
});

test('hyphen inside a word is not a separator', () => {
  const p = parseText("l'arc-en-ciel = de regenboog\nle grand-père = de opa");
  assert.equal(p[0].term, "l'arc-en-ciel");
  assert.equal(p[1].def, 'de opa');
});

test('tab separated (copied from a spreadsheet)', () => {
  const p = parseText('house\thuis\ntree\tboom');
  assert.deepEqual(p.map(x => [x.term, x.def]), [['house', 'huis'], ['tree', 'boom']]);
});

test('= wins over comma', () => {
  const p = parseText('beau, belle = mooi\nnouveau, nouvelle = nieuw');
  assert.deepEqual(p.map(x => [x.term, x.def]), [['beau, belle', 'mooi'], ['nouveau, nouvelle', 'nieuw']]);
});

test('lines without separator become pairs of two lines', () => {
  const p = parseText('the cat\nde kat\nthe dog\nde hond');
  assert.deepEqual(p.map(x => [x.term, x.def, x.ok]), [['the cat', 'de kat', true], ['the dog', 'de hond', true]]);
});

test('a line that does not split is kept but not ok', () => {
  const p = parseText('le chien - de hond\nla maison - het huis\nUnité 3');
  assert.equal(p[2].ok, false);
  assert.equal(p[2].term, 'Unité 3');
});

test('numbering and bullets are removed', () => {
  assert.equal(cleanCell('12. le chien'), 'le chien');
  assert.equal(cleanCell('• la maison'), 'la maison');
});

test('colon separator', () => {
  const p = parseText('delta: een gebied bij een riviermonding\npolder: drooggelegd land');
  assert.equal(p[0].term, 'delta');
  assert.equal(p[1].def, 'drooggelegd land');
});

test('detectSeparator needs half of the lines', () => {
  assert.equal(detectSeparator(['a = b', 'c', 'd', 'e']), null);
});

function word(text, x0, x1, y = 0) { return { text, bbox: { x0, x1, y0: y, y1: y + 20 } }; }

test('OCR lines: split at the column', () => {
  const lines = [
    { words: [word('le', 10, 30), word('chien', 36, 90), word('de', 300, 320), word('hond', 326, 370)] },
    { words: [word('la', 10, 28), word('maison', 34, 110), word('het', 300, 330), word('huis', 336, 380)] },
    { words: [word('aller', 10, 60), word('gaan', 300, 345)] },
  ];
  assert.deepEqual(pairsFromOcrLines(lines).map(p => [p.term, p.def, p.ok]), [
    ['le chien', 'de hond', true],
    ['la maison', 'het huis', true],
    ['aller', 'gaan', true],
  ]);
});

test('OCR lines: a line in the right column only continues the translation', () => {
  const lines = [
    { words: [word('le', 10, 30), word('chien', 36, 90), word('de', 300, 320), word('hond', 326, 370)] },
    { words: [word('(huisdier)', 300, 400)] },
    { words: [word('aller', 10, 60), word('gaan', 300, 345)] },
  ];
  const p = pairsFromOcrLines(lines);
  assert.equal(p.length, 2);
  assert.equal(p[0].def, 'de hond (huisdier)');
});

test('OCR lines: a heading over the full width is not a pair', () => {
  const lines = [
    { words: [word('Vocabulaire', 10, 150), word('unité', 156, 210), word('3', 216, 226)] },
    { words: [word('le', 10, 30), word('chien', 36, 90), word('de', 300, 320), word('hond', 326, 370)] },
    { words: [word('aller', 10, 60), word('gaan', 300, 345)] },
  ];
  const p = pairsFromOcrLines(lines);
  assert.equal(p[0].ok, false);
  assert.equal(p[1].ok, true);
});

test('OCR lines with "=" and no column', () => {
  const lines = [{ words: [word('chat', 10, 50), word('=', 56, 62), word('kat', 68, 100)] }];
  assert.deepEqual(pairsFromOcrLines(lines).map(p => [p.term, p.def]), [['chat', 'kat']]);
});

test('noise', () => {
  assert.equal(looksLikeNoise({ term: '12', def: '' }), true);
  assert.equal(looksLikeNoise({ term: 'a', def: '' }), true);
  assert.equal(looksLikeNoise({ term: 'oui', def: 'ja' }), false);
});

test('a separator at the start or end of a cell is removed', () => {
  assert.equal(cleanCell('= bladeren'), 'bladeren');
  assert.equal(cleanCell(': aanvang / begin'), 'aanvang / begin');
  assert.equal(cleanCell('browse ='), 'browse');
  assert.equal(cleanCell('deep-fry'), 'deep-fry');
  assert.equal(cleanCell('aanvang / begin'), 'aanvang / begin');
});

test('OCR lines: "=" in its own column between word and translation', () => {
  const rows = [['browse', 'bladeren'], ['certify', 'officieel verklaren'], ['commencement', 'aanvang / begin'], ['deep-fry', 'frituren']];
  for (const sep of ['=', ':', '-']) {
    const lines = rows.map(([t, d], i) => {
      const y = i * 50, tw = t.length * 12;
      const dWords = d.split(' ');
      let x = 435;
      const defWords = dWords.map(w => { const wd = word(w, x, x + w.length * 12, y); x += w.length * 12 + 8; return wd; });
      return { words: [word(t, 268 - tw, 268, y), word(sep, 345, 357, y), ...defWords] };
    });
    assert.deepEqual(pairsFromOcrLines(lines).filter(p => p.ok).map(p => [p.term, p.def]), rows, `separator ${sep}`);
  }
});
