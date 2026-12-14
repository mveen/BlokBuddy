import test from 'node:test';
import assert from 'node:assert/strict';

// A fake speech engine. 'stuck' swallows speak() without ever starting, like
// Chrome after the page has been quiet for a while.
const engine = { spoken: [], stuck: false, speaking: false, pending: false, paused: false, resumed: 0, cancelled: 0,
  getVoices: () => [], resume() { this.resumed++; this.paused = false; }, cancel() { this.cancelled++; },
  speak(u) { this.spoken.push(u.text); if (!this.stuck) setTimeout(() => { u.onstart?.(); u.onend?.(); }, 5); } };
globalThis.speechSynthesis = engine;
globalThis.SpeechSynthesisUtterance = function (t) { this.text = t; };
const { speak } = await import('../js/ui-common.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const reset = () => Object.assign(engine, { spoken: [], stuck: false, resumed: 0, cancelled: 0 });

test('a working engine says the word exactly once', async () => {
  reset();
  speak('le thé', 'fr', { retryAfter: 50 });
  await wait(150);
  assert.deepEqual(engine.spoken, ['le thé']);
  assert.equal(engine.cancelled, 0, 'no cancel() when nothing plays (gives a tick in Firefox on a Mac)');
  assert.equal(engine.resumed, 0, 'no resume() when not paused (same)');
});

test('a paused engine is woken up first', async () => {
  reset();
  engine.paused = true;
  speak('le thé', 'fr', { retryAfter: 50 });
  await wait(150);
  assert.equal(engine.resumed, 1);
  assert.deepEqual(engine.spoken, ['le thé']);
});

test('a stuck engine is reset and the word is said again', async () => {
  reset();
  engine.stuck = true;
  speak('la sœur', 'fr', { retryAfter: 50 });
  await wait(30);
  engine.stuck = false; // after cancel() the engine works again
  await wait(150);
  assert.deepEqual(engine.spoken, ['la sœur', 'la sœur']);
  assert.ok(engine.cancelled >= 1);
});

test('a new click cancels the retry of the previous word', async () => {
  reset();
  engine.stuck = true;
  speak('être', 'fr', { retryAfter: 50 });
  engine.stuck = false;
  speak('zijn', 'nl', { retryAfter: 50 });
  await wait(200);
  assert.deepEqual(engine.spoken, ['être', 'zijn']);
});
