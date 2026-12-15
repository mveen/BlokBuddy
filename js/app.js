// Start-up and navigation. Every screen is a module with render(ctx, params) that
// fills <main> and may return a clean-up function.
import { firebaseConfig, loginDomain, emulator } from './firebase-config.js';
import { createLocalStore } from './store-local.js';
import { esc, installAccentBar, hideAccentBar, toast, leaveFocus } from './ui-common.js';
import * as login from './ui-login.js';
import * as home from './ui-home.js';
import * as setView from './ui-set.js';
import * as edit from './ui-edit.js';
import * as cardsView from './ui-cards.js';
import * as learnView from './ui-learn.js';
import * as testView from './ui-test.js';
import * as voicesView from './ui-voices.js';
import { VERSION } from './version.js';
import { icon } from './icons.js';

export const APP_VERSION = '1.0.0';

// "Alles herhalen": go to the first set with words to repeat today.
const reviewAll = {
  async render(ctx) {
    const next = await learnView.nextSetToReview(ctx);
    if (next) { location.replace(`#/set/${next.set.id}/herhalen/alles`); return; }
    ctx.main.innerHTML = `<div class="panel result"><h1>Niets te herhalen vandaag</h1>
      <p class="muted">Alles is herhaald. Morgen komen er weer woorden terug.</p>
      <a class="btn" href="#/">Naar mijn sets</a></div>`;
  },
};

const routes = [
  [/^#?\/?$/, home],
  [/^#\/nieuw$/, edit, () => ({ isNew: true })],
  [/^#\/stemmen$/, voicesView],
  [/^#\/herhalen$/, reviewAll],
  [/^#\/nieuw\/foto$/, edit, () => ({ isNew: true, openImport: 'photo' })],
  [/^#\/set\/([\w-]+)$/, setView, m => ({ id: m[1] })],
  [/^#\/set\/([\w-]+)\/bewerken$/, edit, m => ({ id: m[1] })],
  [/^#\/set\/([\w-]+)\/kaarten$/, cardsView, m => ({ id: m[1] })],
  [/^#\/set\/([\w-]+)\/leren$/, learnView, m => ({ id: m[1] })],
  [/^#\/set\/([\w-]+)\/typen$/, learnView, m => ({ id: m[1], typeOnly: true })],
  [/^#\/set\/([\w-]+)\/luisteren$/, learnView, m => ({ id: m[1], typeOnly: true, listen: true })],
  [/^#\/set\/([\w-]+)\/herhalen$/, learnView, m => ({ id: m[1], typeOnly: true, review: true })],
  [/^#\/set\/([\w-]+)\/herhalen\/alles$/, learnView, m => ({ id: m[1], typeOnly: true, review: true, all: true })],
  [/^#\/set\/([\w-]+)\/toets$/, testView, m => ({ id: m[1] })],
];

async function createStore() {
  if (firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).includes('VUL-IN')) {
    const { createFirebaseStore } = await import('./store-firebase.js');
    return createFirebaseStore(firebaseConfig, loginDomain, emulator ?? null);
  }
  return createLocalStore();
}

let cleanup = null;
let renderToken = 0;

async function render(ctx) {
  const token = ++renderToken;
  if (typeof cleanup === 'function') { try { cleanup(); } catch { /* ignore */ } }
  cleanup = null;
  const main = ctx.main;
  hideAccentBar();
  leaveFocus();
  window.scrollTo(0, 0);
  if (!ctx.user) {
    cleanup = await login.render(ctx);
    return;
  }
  const hash = location.hash || '#/';
  for (const [re, mod, params] of routes) {
    const m = hash.match(re);
    if (m) {
      main.innerHTML = '<p class="muted"><span class="spinner"></span> Laden…</p>';
      try {
        const c = await mod.render(ctx, params ? params(m) : {});
        if (token === renderToken) cleanup = c; else if (typeof c === 'function') c();
      } catch (err) {
        console.error(err);
        if (token === renderToken) main.innerHTML = `<div class="panel"><h1>Er ging iets mis</h1><p class="muted">${esc(err.message || err)}</p><a class="btn" href="#/">Terug naar mijn sets</a></div>`;
      }
      return;
    }
  }
  location.hash = '#/';
}

function renderHeader(ctx) {
  const u = ctx.user;
  // Laptop: name + button. Phone: a round button with the first letter and a menu.
  const initial = u ? ([...String(u.name).trim()][0] ?? '?').toLocaleUpperCase('nl') : '';
  document.getElementById('topUser').innerHTML = u
    ? `<span class="top__user">${esc(u.name)}</span><button type="button" class="btn btn--ghost btn--small top__logout" id="logout">Uitloggen</button>
      <details class="userMenu"><summary class="userMenu__btn" aria-label="Menu van ${esc(u.name)}">${esc(initial)}</summary>
        <div class="userMenu__list"><div class="userMenu__name">${esc(u.name)}</div>
          <a href="#/stemmen" class="userMenu__item">Stemmen</a>
          <button type="button" class="userMenu__item" id="logoutMenu">Uitloggen</button></div></details>`
    : '';
  const out = async () => { await ctx.store.signOut(); location.hash = '#/'; };
  document.getElementById('logout')?.addEventListener('click', out);
  document.getElementById('logoutMenu')?.addEventListener('click', out);
  const menu = document.querySelector('.userMenu');
  menu?.addEventListener('click', e => { if (e.target.closest('a')) menu.open = false; });
  document.getElementById('demoBar').hidden = ctx.store.mode !== 'demo';
}

// Sun/moon in the top bar: switch between light and dark. The choice is kept on this
// device; without a choice the site follows the device setting.
function installThemeButton() {
  const btn = document.getElementById('themeBtn');
  if (!btn) return;
  btn.innerHTML = icon('sun').replace('class="icon"', 'class="icon icon--sun"') + icon('moon').replace('class="icon"', 'class="icon icon--moon"');
  const isDark = () => (document.documentElement.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  const label = () => btn.setAttribute('aria-label', isDark() ? 'Licht maken' : 'Donker maken');
  label();
  btn.addEventListener('click', () => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
    label();
  });
}

export async function start() {
  const main = document.getElementById('main');
  const v = document.getElementById('version');
  if (v) { v.textContent = VERSION; v.title = 'Versie van de site'; }
  installAccentBar();
  installThemeButton();
  let store;
  try {
    store = await createStore();
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="panel"><h1>De site kon niet starten</h1><p class="muted">${esc(err.message || err)}</p></div>`;
    return;
  }
  const ctx = {
    store,
    user: null,
    main,
    go(hash) { if (location.hash === hash) render(ctx); else location.hash = hash; },
  };
  let first = true;
  store.onUser(user => {
    const changed = (user?.uid ?? null) !== (ctx.user?.uid ?? null);
    ctx.user = user;
    renderHeader(ctx);
    if (changed || first) { first = false; render(ctx); }
  });
  window.addEventListener('hashchange', () => render(ctx));
  // An open menu (mode switch, user menu) closes when you tap somewhere else.
  document.addEventListener('click', e => {
    document.querySelectorAll('details.modeMenu[open], details.userMenu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
  });
  window.addEventListener('unhandledrejection', e => {
    console.error(e.reason);
    toast('Er ging iets mis. Probeer het nog een keer.', { bad: true });
  });
}
