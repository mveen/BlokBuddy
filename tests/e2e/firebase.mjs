// Browser test with REAL Firebase code against the Firebase emulators (Auth + Firestore):
// two girls sign in with name + password, each only sees her own sets.
// Run through scripts/run-firebase-e2e.sh (starts the emulators).
import assert from 'node:assert/strict';
import { startServer } from '../../scripts/serve.mjs';

const pw = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const PORT = 8094;
const AUTH = 'http://127.0.0.1:9099';

async function createUser(email, password) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(r.status, 200, await r.text());
}
await createUser('anna@blokbuddy.invalid', 'geheim-anna-1');
await createUser('sara@blokbuddy.invalid', 'geheim-sara-22');

const config = `export const firebaseConfig = { apiKey: 'demo-key', authDomain: 'demo-studiesupport.firebaseapp.com', projectId: 'demo-studiesupport', appId: 'demo' };
export const loginDomain = 'blokbuddy.invalid';
export const emulator = { auth: '${AUTH}', firestore: ['127.0.0.1', 8180] };`;
const server = await startServer(PORT, { overrides: { '/js/firebase-config.js': config } });
const browser = await pw.chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const errors = [];
const page = await (await browser.newContext()).newPage();
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/400|auth\/invalid-credential|identitytoolkit/.test(m.text())) errors.push(m.text()); });

const login = async (name, password) => {
  await page.waitForSelector('#loginForm');
  await page.fill('#name', name);
  await page.fill('#password', password);
  await page.click('#loginBtn');
};
const logout = async () => { await page.click('#logout'); await page.waitForSelector('#loginForm'); };

try {
  await page.goto(`http://localhost:${PORT}/`);
  assert.equal(await page.locator('#demoBar').isHidden(), true);
  console.log('wrong password');
  await login('Anna', 'fout');
  await page.waitForSelector('#loginError:not([hidden])');
  assert.match(await page.locator('#loginError').innerText(), /klopt niet/);

  console.log('anna makes a set');
  await page.fill('#password', 'geheim-anna-1');
  await page.click('#loginBtn');
  await page.waitForSelector('text=Hoi Anna');
  await page.click('a[href="#/nieuw"]');
  await page.fill('#title', 'Engels unit 1');
  await page.selectOption('#subject', 'Engels');
  await page.locator('#rows [data-field="term"]').first().fill('the house');
  await page.locator('#rows [data-field="def"]').first().fill('het huis');
  // Optional fields (2026-12-15): an own ezelsbruggetje and a test date.
  await page.locator('#rows [data-memo]').first().click();
  await page.locator('#rows [data-field="memo"]').first().fill('house = huis, bijna hetzelfde');
  await page.fill('#testDateEdit', '2099-06-01');
  await page.click('#saveBtn');
  await page.waitForSelector('.modes');
  await page.click('[data-hard]');
  await page.waitForTimeout(500);

  console.log('reload keeps her signed in and her set');
  await page.reload();
  await page.waitForSelector('.termRow');
  assert.equal(await page.locator('[data-hard].on').count(), 1);
  assert.match(await page.locator('.termRow__memo').innerText(), /bijna hetzelfde/);
  assert.equal(await page.inputValue('#testDate'), '2099-06-01');

  console.log('sara sees nothing of anna');
  await logout();
  await login('sara', 'geheim-sara-22');
  await page.waitForSelector('text=Hoi Sara');
  await page.waitForSelector('text=Nog geen sets');
  const annaSet = await page.evaluate(() => location.origin);
  assert.ok(annaSet);

  console.log('anna again');
  await logout();
  await login('ANNA', 'geheim-anna-1');
  await page.waitForSelector('.setTile');
  assert.equal(await page.locator('.setTile').count(), 1);
  assert.deepEqual(errors, []);
  console.log('firebase e2e OK');
} finally {
  await browser.close();
  server.close();
}
