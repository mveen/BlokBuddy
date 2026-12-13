import test from 'node:test';
import assert from 'node:assert/strict';
import { newSet, newCard, cleanSet, normalizeProgress, progressSummary, cardsForMode, MAX_CARDS } from '../js/sets.js';
import { createLocalStore } from '../js/store-local.js';
import { loginEmail, displayName } from '../js/login-name.js';

test('new set: German makes case count', () => {
  assert.equal(newSet('Duits').caseSensitive, true);
  assert.equal(newSet('Frans').caseSensitive, false);
  assert.equal(newSet('Geschiedenis').termLang, 'nl');
});

test('cleanSet drops empty rows, counts half rows, trims', () => {
  const s = newSet();
  s.title = '  H1 ';
  s.cards = [newCard(' le chat ', 'de kat'), newCard('', ''), newCard('le chien', ''), newCard('café', 'koffie')];
  const { set, dropped } = cleanSet(s);
  assert.equal(set.title, 'H1');
  assert.equal(dropped, 1);
  assert.deepEqual(set.cards.map(c => c.term), ['le chat', 'café']);
});

test('cleanSet: no title gets a name, max cards', () => {
  const s = newSet();
  s.cards = Array.from({ length: MAX_CARDS + 5 }, () => newCard('a', 'b'));
  const { set } = cleanSet(s);
  assert.equal(set.title, 'Naamloze set');
  assert.equal(set.cards.length, MAX_CARDS);
});

test('progress is limited to cards of the set', () => {
  const s = newSet();
  s.cards = [newCard('a', 'b'), newCard('c', 'd')];
  const p = normalizeProgress({ stages: { [s.cards[0].id]: 5, gone: 2 }, hard: { [s.cards[1].id]: true, gone: true } }, s);
  assert.deepEqual(p.stages, { [s.cards[0].id]: 2 });
  assert.deepEqual(progressSummary(s, p), { total: 2, mastered: 1, hard: 1 });
  assert.equal(cardsForMode(s, p, true).length, 1);
  assert.equal(cardsForMode(s, { hard: {} }, true).length, 2);
});

function memStorage() { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; }

test('local store: two profiles keep their own sets', async () => {
  const store = createLocalStore(memStorage());
  await store.signIn('Anna');
  const a = store.currentUser();
  const s = newSet(); s.title = 'x'; s.cards = [newCard('a', 'b')];
  await store.saveSet(a.uid, s);
  await store.saveProgress(a.uid, s.id, { stages: {}, hard: {} });
  await store.signIn('Sara');
  const b = store.currentUser();
  assert.notEqual(a.uid, b.uid);
  assert.deepEqual(await store.listSets(b.uid), []);
  assert.equal((await store.listSets(a.uid)).length, 1);
  await store.deleteSet(a.uid, s.id);
  assert.equal(await store.getProgress(a.uid, s.id), null);
  await store.signOut();
  assert.equal(store.currentUser(), null);
  await assert.rejects(store.signIn('  '));
});

test('login name -> e-mail', () => {
  assert.equal(loginEmail(' Anna ', 'blokbuddy.invalid'), 'anna@blokbuddy.invalid');
  assert.equal(loginEmail('Mama@Example.nl', 'x'), 'mama@example.nl');
  assert.equal(loginEmail('', 'x'), '');
  assert.equal(displayName({ email: 'anna@blokbuddy.invalid' }), 'Anna');
  assert.equal(displayName({ displayName: 'Sara', email: 'x@y' }), 'Sara');
});
