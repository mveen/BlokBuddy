import test from 'node:test';
import assert from 'node:assert/strict';
import { pickVoice, setPreferredVoice } from '../js/ui-common.js';

const v = (name, lang, localService, voiceURI, def = false) => ({ name, lang, localService, voiceURI, default: def });
const MAC_CHROME = [
  v('Google français', 'fr-FR', false, 'Google français'),
  v('Albert', 'en-US', true, 'com.apple.speech.synthesis.voice.Albert'),
  v('Jacques', 'fr-FR', true, 'com.apple.eloquence.fr-FR.Jacques'),
  v('Thomas', 'fr-FR', true, 'com.apple.voice.compact.fr-FR.Thomas'),
  v('Amélie', 'fr-CA', true, 'com.apple.voice.compact.fr-CA.Amelie'),
  v('Xander', 'nl-NL', true, 'com.apple.voice.compact.nl-NL.Xander'),
  v('Daniel', 'en-GB', true, 'com.apple.voice.compact.en-GB.Daniel'),
];

test('picks a local standard voice, never the online Google voice', () => {
  assert.equal(pickVoice('fr-FR', MAC_CHROME).name, 'Thomas');
  assert.equal(pickVoice('nl-NL', MAC_CHROME).name, 'Xander');
  assert.equal(pickVoice('en-GB', MAC_CHROME).name, 'Daniel');
});
test('no novelty voices', () => {
  assert.equal(pickVoice('en-US', MAC_CHROME).name, 'Daniel');
  assert.equal(pickVoice('en-US', MAC_CHROME.filter(x => x.name !== 'Daniel')), null);
});
test('falls back to the same language in another country', () => {
  assert.equal(pickVoice('fr-FR', MAC_CHROME.filter(x => x.name !== 'Thomas')).name, 'Amélie');
});
test('prefers an enhanced voice', () => {
  const list = [...MAC_CHROME, v('Thomas (verbeterd)', 'fr-FR', true, 'com.apple.voice.enhanced.fr-FR.Thomas')];
  assert.equal(pickVoice('fr-FR', list).name, 'Thomas (verbeterd)');
});
test('no voices yet: let the browser choose', () => {
  assert.equal(pickVoice('de-DE', []), null);
});

// Firefox on a Mac: every voice has an old-style voiceURI, also the real ones.
const MAC_FIREFOX = [
  v('Xander', 'nl-NL', true, 'urn:moz-tts:osx:com.apple.speech.synthesis.voice.xander', true),
  v('Albert', 'en-US', true, 'urn:moz-tts:osx:com.apple.speech.synthesis.voice.Albert'),
  v('Thomas', 'fr-FR', true, 'urn:moz-tts:osx:com.apple.speech.synthesis.voice.thomas'),
  v('Jacques', 'fr-FR', true, 'urn:moz-tts:osx:com.apple.eloquence.fr-FR.Jacques'),
  v('Grandma (Frans (Frankrijk))', 'fr-FR', true, 'urn:moz-tts:osx:com.apple.eloquence.fr-FR.Grandma'),
];
test('Firefox on a Mac: a French word gets a French voice, not the Dutch default', () => {
  assert.equal(pickVoice('fr-FR', MAC_FIREFOX).name, 'Thomas');
  assert.equal(pickVoice('nl-NL', MAC_FIREFOX).name, 'Xander');
  assert.equal(pickVoice('en-GB', MAC_FIREFOX), null, 'only Albert speaks English here: rather no choice than a novelty voice');
});
test('Firefox on a Mac: Amélie and Samantha instead of Thomas and Daniel (they sound Dutch there)', () => {
  const list = [...MAC_FIREFOX,
    v('Amélie', 'fr-CA', true, 'urn:moz-tts:osx:com.apple.voice.compact.fr-CA.Amelie'),
    v('Daniel', 'en-GB', true, 'urn:moz-tts:osx:com.apple.voice.compact.en-GB.Daniel'),
    v('Samantha', 'en-US', true, 'urn:moz-tts:osx:com.apple.voice.compact.en-US.Samantha')];
  assert.equal(pickVoice('fr-FR', list, true).name, 'Amélie');
  assert.equal(pickVoice('en-GB', list, true).name, 'Samantha');
  assert.equal(pickVoice('fr-FR', list, false).name, 'Thomas', 'other browsers keep Thomas');
  assert.equal(pickVoice('en-GB', list, false).name, 'Daniel');
  assert.equal(pickVoice('fr-FR', MAC_FIREFOX, true).name, 'Jacques', 'robotic but French beats a Dutch accent');
});
test('a robotic Eloquence voice only when there is nothing better', () => {
  assert.equal(pickVoice('fr-FR', MAC_FIREFOX.filter(x => x.name !== 'Thomas')).name, 'Jacques');
});

test('a voice chosen on the Stemmen screen wins', () => {
  const store = {};
  globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
  try {
    setPreferredVoice('fr-FR', 'urn:moz-tts:osx:com.apple.eloquence.fr-FR.Jacques');
    assert.equal(pickVoice('fr-FR', MAC_FIREFOX).name, 'Jacques');
    setPreferredVoice('fr-FR', '');
    assert.equal(pickVoice('fr-FR', MAC_FIREFOX).name, 'Thomas');
    setPreferredVoice('fr-FR', 'gone');
    assert.equal(pickVoice('fr-FR', MAC_FIREFOX).name, 'Thomas', 'a chosen voice that is gone: back to automatic');
  } finally { delete globalThis.localStorage; }
});
