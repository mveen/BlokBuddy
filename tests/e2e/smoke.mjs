// Browser test of the whole site in demo mode: sign in, make a set, flashcards,
// learn, test, photo recognition. Runs headless Chromium (and WebKit when installed),
// on a laptop screen and a phone screen. Fails on any console error.
//   node tests/e2e/smoke.mjs            (needs: npm i -g playwright, or PLAYWRIGHT_MODULE)
import assert from 'node:assert/strict';
import { startServer } from '../../scripts/serve.mjs';

const pwPath = process.env.PLAYWRIGHT_MODULE ?? 'playwright';
const pw = await import(pwPath);
const PORT = 8091;
const BASE = `http://localhost:${PORT}/`;

const WORDS = [
  ['le thé', 'de thee'],
  ['le garçon', 'de jongen'],
  ["aujourd'hui", 'vandaag'],
  ['la sœur', 'de zus'],
  ['être', 'zijn'],
];
const byDef = Object.fromEntries(WORDS.map(([t, d]) => [d, t]));
const byTerm = Object.fromEntries(WORDS);

async function run(browserType, name, viewport, opts = {}) {
  const launch = opts.executablePath ? { executablePath: opts.executablePath } : {};
  const browser = await browserType.launch(launch);
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, locale: 'nl-NL' });
  // Record read-aloud calls instead of speaking (headless browsers have no voice).
  await context.addInitScript(() => {
    window.__spoken = [];
    const fake = { speaking: false, pending: false, cancel() {}, getVoices: () => [], speak(u) { window.__spoken.push([u.text, u.lang]); setTimeout(() => u.onstart?.(), 10); } };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    if (!window.SpeechSynthesisUtterance) window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  const step = msg => console.log(`  [${name}] ${msg}`);

  await page.goto(BASE);
  await page.waitForSelector('#loginForm');
  step('login');
  await page.click('#loginBtn');
  await page.waitForSelector('#loginError:not([hidden])');
  await page.fill('#name', 'Anna');
  await page.click('#loginBtn');
  await page.waitForSelector('text=Hoi Anna');

  step('new set');
  await page.click('a[href="#/nieuw"]');
  await page.waitForSelector('#editForm');
  await page.fill('#title', 'Frans hoofdstuk 1');
  // Type the first two rows by hand, with the accent buttons for é and ç.
  const rows = page.locator('#rows .editRow');
  await rows.nth(0).locator('[data-field="term"]').fill('le th');
  await rows.nth(0).locator('[data-field="term"]').focus();
  await page.waitForSelector('.accentBar:not([hidden])');
  await page.click('.accentBar [data-ch="é"]');
  assert.equal(await rows.nth(0).locator('[data-field="term"]').inputValue(), 'le thé');
  await rows.nth(0).locator('[data-field="def"]').fill('de thee');
  await rows.nth(1).locator('[data-field="term"]').fill('le gar');
  await rows.nth(1).locator('[data-field="term"]').focus();
  await page.click('.accentBar [data-ch="ç"]');
  await rows.nth(1).locator('[data-field="term"]').press('End');
  await rows.nth(1).locator('[data-field="term"]').pressSequentially('on');
  assert.equal(await rows.nth(1).locator('[data-field="term"]').inputValue(), 'le garçon');
  await rows.nth(1).locator('[data-field="def"]').fill('de jongen');

  step('paste import');
  await page.click('[data-import="text"]');
  await page.fill('#pasteText', WORDS.slice(2).map(([t, d]) => `${t} - ${d}`).join('\n') + '\nUnité 1');
  await page.click('#parseBtn');
  await page.waitForSelector('#reviewRows');
  assert.equal(await page.locator('#reviewRows .editRow').count(), 4);
  assert.equal(await page.locator('#reviewRows [data-check]:checked').count(), 3);
  await page.click('#addReviewed');
  await page.click('#saveBtn');
  await page.waitForSelector('.modes');
  assert.equal(await page.locator('.termRow').count(), 5);
  const setUrl = page.url();

  step('flashcards');
  await page.click('a.mode[href$="/kaarten"]');
  await page.waitForSelector('#card');
  assert.match(await page.locator('.counter').innerText(), /1 \/ 5/);
  await page.click('#card');
  await page.waitForSelector('#card.flipped');
  await page.click('#again');   // card 1 -> lastig
  for (let i = 0; i < 4; i++) await page.click('#know');
  await page.waitForSelector('text=Alle kaarten gehad');
  await page.click('#hardAgain');
  assert.match(await page.locator('.counter').innerText(), /1 \/ 1/);
  await page.goto(setUrl);
  await page.waitForSelector('.tag--warn');
  step('read aloud on the set page, after visiting other screens: exactly one call');
  await page.evaluate(() => { window.__spoken = []; });
  await page.locator('.termRow [data-speak]').first().click();
  await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(() => window.__spoken), [['le thé', 'fr-FR']]);

  step('learn');
  await page.click('a.mode[href$="/leren"]');
  await page.click('#start');
  let sawAccentFeedback = false, guard = 0;
  while (guard++ < 80) {
    await page.waitForSelector('.question, .result');
    if (await page.locator('text=Je kent ze allemaal').count()) break;
    if (await page.locator('#nextRound').count()) { await page.click('#nextRound'); continue; }
    const prompt = (await page.locator('.question__prompt span').first().innerText()).trim();
    const answer = byDef[prompt];
    assert.ok(answer, `unknown prompt ${prompt}`);
    if (await page.locator('.choice').count()) {
      await page.locator('.choice', { hasText: answer }).first().click();
      await page.waitForSelector('.feedback--ok');
      // A right multiple choice answer shows at once in the progress ("bijna").
      assert.match(await page.locator('#progressText').innerText(), /\d+ bijna/);
    } else {
      if (!sawAccentFeedback && /[éçœê]/.test(answer)) {
        // First a wrong accent: must be wrong, with the accent hint.
        await page.fill('#answer', answer.normalize('NFD').replace(/[̀-ͯ]/g, '').replace('œ', 'oe'));
        await page.press('#answer', 'Enter');
        await page.waitForSelector('.feedback--bad');
        assert.match(await page.locator('.feedback__title').innerText(), /accenten/);
        assert.ok(await page.locator('.diff mark').count() > 0);
        sawAccentFeedback = true;
        await page.click('#cont');
        continue;
      }
      await page.fill('#answer', answer.replace("'", '’')); // a phone apostrophe is fine
      await page.press('#answer', 'Enter');
      await page.waitForSelector('.feedback--ok');
    }
    await page.waitForSelector('.feedback--ok', { state: 'detached' });
  }
  assert.ok(sawAccentFeedback, 'accent feedback was shown');
  await page.waitForSelector('text=Je kent ze allemaal');

  step('typen: Frans -> Nederlands, no multiple choice');
  await page.goto(setUrl + '/typen');
  await page.waitForSelector('#typeOnly:checked', { state: 'attached' });
  await page.click('.dirPick__opt:has(input[value="def"])');
  await page.click('#start');
  for (let i = 0; i < WORDS.length; i++) {
    await page.waitForSelector('#answer');
    assert.equal(await page.locator('.choice').count(), 0);
    const prompt = (await page.locator('.question__prompt span').first().innerText()).trim();
    assert.ok(byTerm[prompt], `prompt should be French: ${prompt}`);
    await page.fill('#answer', byTerm[prompt]);
    await page.press('#answer', 'Enter');
    await page.waitForSelector('.feedback--ok');
    await page.waitForSelector('.feedback--ok', { state: 'detached' });
  }
  await page.waitForSelector('.result');
  await page.goto(setUrl);
  await page.waitForSelector('.modes');

  step('test');
  await page.click('a.mode[href$="/toets"]');
  await page.waitForSelector('#setup');
  await page.check('input[name="type"][value="truefalse"]');
  await page.click('#setup button[type="submit"]');
  await page.waitForSelector('#testForm');
  const items = page.locator('.qList > li');
  const n = await items.count();
  assert.equal(n, 5);
  let wrongOnPurpose = false;
  for (let i = 0; i < n; i++) {
    const li = items.nth(i);
    const prompt = (await li.locator('.question__prompt').innerText()).replace(/^\d+\.\s*/, '').trim();
    const answer = byDef[prompt] ?? byTerm[prompt];
    if (await li.locator('input').count()) {
      if (!wrongOnPurpose) { await li.locator('input').fill('xyz'); wrongOnPurpose = true; }
      else await li.locator('input').fill(answer);
    } else if (await li.locator('[data-pick="true"]').count()) {
      const shown = (await li.locator('div[lang]').last().innerText()).trim();
      await li.locator(`[data-pick="${shown === answer}"]`).click();
    } else {
      await li.locator('.choice', { hasText: answer }).first().click();
    }
  }
  await page.click('#testForm button[type="submit"]');
  await page.waitForSelector('.big');
  const mark = await page.locator('.big').innerText();
  assert.equal(mark, wrongOnPurpose ? '8,2' : '10,0');
  step(`mark ${mark}`);
  // Every question is listed: right ones green, the wrong one red.
  assert.equal(await page.locator('#resultList > li').count(), 5);
  assert.equal(await page.locator('#resultList .feedback--ok').count(), 4);
  assert.equal(await page.locator('#resultList .feedback--bad').count(), 1);
  await page.check('#onlyWrong');
  assert.equal(await page.locator('#resultList > li:visible').count(), 1);

  if (opts.ocr) {
    step('photo recognition');
    // Make a "book page" picture, then let the site read it.
    const pic = await context.newPage();
    await pic.setViewportSize({ width: 900, height: 420 });
    await pic.setContent(`<html><body style="margin:40px;font:28px Georgia,serif;background:#fff;color:#111">
      <table style="border-collapse:collapse">${WORDS.map(([t, d]) => `<tr><td style="padding:8px 120px 8px 0">${t}</td><td>${d}</td></tr>`).join('')}</table></body></html>`);
    const png = await pic.screenshot({ type: 'png' });
    await pic.close();
    await page.goto(BASE + '#/nieuw/foto');
    await page.waitForSelector('#photoInput', { state: 'attached' });
    // Paste a screenshot from the clipboard (Cmd+V), like on a Mac.
    await page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], 'schermafbeelding.png', { type: 'image/png' }));
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
    }, png.toString('base64'));
    await page.waitForSelector('#thumbs img');
    await page.click('#ocrBtn');
    await page.waitForSelector('#reviewRows, #ocrStatus .error', { timeout: 120000 });
    if (await page.locator('#ocrStatus .error').count()) throw new Error('OCR: ' + await page.locator('#ocrStatus').innerText() + ' ' + errors.join(' / '));
    const found = await page.locator('#reviewRows .editRow').evaluateAll(rs => rs.map(r => [r.querySelector('[data-rf="term"]').value, r.querySelector('[data-rf="def"]').value]));
    step('found ' + JSON.stringify(found));
    const exact = found.filter(([t, d]) => byTerm[t] === d).length;
    assert.ok(exact >= 4, `at least 4 of 5 pairs read exactly, got ${exact}`);
  }

  await page.screenshot({ path: `/tmp/e2e-${name}.png`, fullPage: true });
  assert.equal(await page.innerText('#version'), 'ontwikkelversie');
  step('stemmen screen');
  await page.evaluate(() => { location.hash = '#/stemmen'; });
  await page.waitForSelector('table.voices');
  assert.match(await page.innerText('main'), /Frans/);
  assert.deepEqual(errors, [], 'no console errors');
  await browser.close();
}

// Always demo mode here, whatever js/firebase-config.js says (the real project is not touched).
const DEMO_CONFIG = "export const firebaseConfig = { apiKey: 'VUL-IN' };\nexport const loginDomain = 'blokbuddy.invalid';\nexport const emulator = null;\n";
const server = await startServer(PORT, { overrides: { '/js/firebase-config.js': DEMO_CONFIG } });
try {
  const chromePath = process.env.CHROME_PATH;
  // ONLY=chromium, ONLY=webkit or ONLY=firefox runs one browser (CI runs them side by side).
  const only = process.env.ONLY;
  if (!only || only === 'chromium') {
    console.log('chromium laptop');
    await run(pw.chromium, 'chromium-laptop', { width: 1280, height: 800 }, { executablePath: chromePath, ocr: true });
    console.log('chromium phone');
    await run(pw.chromium, 'chromium-phone', { width: 390, height: 844 }, { executablePath: chromePath });
  }
  if (only === 'firefox' || (!only && process.env.FIREFOX === '1')) {
    console.log('firefox laptop');
    await run(pw.firefox, 'firefox-laptop', { width: 1280, height: 800 });
  }
  if (only !== 'chromium' && only !== 'firefox' && (process.env.WEBKIT === '1' || only === 'webkit')) {
    console.log('webkit phone');
    await run(pw.webkit, 'webkit-phone', { width: 390, height: 844 });
  }
  console.log('OK');
} finally {
  server.close();
}
