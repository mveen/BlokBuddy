// Firestore rules test, against the Firestore emulator (see scripts/run-rules-tests.sh).
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-studiesupport',
  firestore: { rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8') },
});
const set = (id, extra = {}) => ({ id, title: 'Frans H1', subject: 'Frans', cards: [{ id: 'c1', term: 'le thé', def: 'de thee' }], ...extra });

const anna = env.authenticatedContext('anna').firestore();
const sara = env.authenticatedContext('sara').firestore();
const anon = env.unauthenticatedContext().firestore();
let n = 0;
const t = async (name, fn) => { await fn(); n++; console.log('ok', name); };

await t('owner writes and reads own set', async () => {
  await assertSucceeds(setDoc(doc(anna, 'users/anna/sets/s1'), set('s1')));
  await assertSucceeds(getDoc(doc(anna, 'users/anna/sets/s1')));
  await assertSucceeds(getDocs(collection(anna, 'users/anna/sets')));
});
await t('sister cannot read, list, write or delete', async () => {
  await assertFails(getDoc(doc(sara, 'users/anna/sets/s1')));
  await assertFails(getDocs(collection(sara, 'users/anna/sets')));
  await assertFails(setDoc(doc(sara, 'users/anna/sets/s2'), set('s2')));
  await assertFails(deleteDoc(doc(sara, 'users/anna/sets/s1')));
  await assertFails(getDoc(doc(sara, 'users/anna/progress/s1')));
});
await t('not signed in: nothing', async () => {
  await assertFails(getDoc(doc(anon, 'users/anna/sets/s1')));
  await assertFails(setDoc(doc(anon, 'users/x/sets/s1'), set('s1')));
});
await t('set id must match, title and size limits', async () => {
  await assertFails(setDoc(doc(anna, 'users/anna/sets/s3'), set('other')));
  await assertFails(setDoc(doc(anna, 'users/anna/sets/s4'), set('s4', { title: 'x'.repeat(121) })));
  await assertFails(setDoc(doc(anna, 'users/anna/sets/s5'), set('s5', { cards: Array.from({ length: 501 }, (_, i) => ({ id: 'c' + i, term: 'a', def: 'b' })) })));
});
await t('progress: own only', async () => {
  await assertSucceeds(setDoc(doc(anna, 'users/anna/progress/s1'), { stages: { c1: 2 }, hard: {}, lastTest: null }));
  await assertFails(setDoc(doc(sara, 'users/anna/progress/s1'), { stages: {} }));
});
await t('owner deletes own set', async () => {
  await assertSucceeds(deleteDoc(doc(anna, 'users/anna/sets/s1')));
});
await t('other collections closed', async () => {
  await assertFails(setDoc(doc(anna, 'other/x'), { a: 1 }));
  await assertFails(setDoc(doc(anna, 'users/anna'), { a: 1 }));
});
await env.cleanup();
assert.equal(n, 7);
console.log('rules: all ok');
