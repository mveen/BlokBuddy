import test from 'node:test';
import assert from 'node:assert/strict';
import { stretchGrey, ocrLanguages, linesFromBlocks } from '../js/ocr.js';

test('ocrLanguages', () => {
  assert.equal(ocrLanguages('fr', 'nl'), 'fra+nld');
  assert.equal(ocrLanguages('nl', 'nl'), 'nld');
  assert.equal(ocrLanguages('xx', 'yy'), 'nld');
});

test('stretchGrey makes a dim page black and white', () => {
  const px = [];
  for (let i = 0; i < 1000; i++) { const v = i < 100 ? 60 : 180; px.push(v, v, v, 255); }
  const data = new Uint8ClampedArray(px);
  stretchGrey(data);
  assert.equal(data[0], 0);
  assert.equal(data[4 * 500], 255);
});

test('linesFromBlocks keeps words with a box and drops low confidence', () => {
  const bbox = { x0: 0, x1: 10, y0: 0, y1: 10 };
  const lines = linesFromBlocks([{ paragraphs: [{ lines: [{ text: 'a b', words: [{ text: 'chat', bbox, confidence: 90 }, { text: '~', bbox, confidence: 5 }] }] }] }]);
  assert.deepEqual(lines, [{ text: 'a b', words: [{ text: 'chat', bbox }] }]);
});
