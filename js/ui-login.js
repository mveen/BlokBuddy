// Sign in. Real mode: name (or e-mail) + password. Demo mode: pick or type a name.
import { esc } from './ui-common.js';

const MESSAGES = {
  'auth/invalid-credential': 'Naam of wachtwoord klopt niet.',
  'auth/wrong-password': 'Naam of wachtwoord klopt niet.',
  'auth/user-not-found': 'Naam of wachtwoord klopt niet.',
  'auth/invalid-email': 'Die naam ken ik niet. Typ je naam of je e-mailadres.',
  'auth/missing-name': 'Typ eerst je naam.',
  'auth/missing-password': 'Typ je wachtwoord.',
  'auth/too-many-requests': 'Te vaak geprobeerd. Wacht een paar minuten.',
  'auth/network-request-failed': 'Geen internet. Probeer het zo nog eens.',
  'auth/user-disabled': 'Dit account staat uit.',
};

export function loginError(err) {
  return MESSAGES[err?.code] ?? 'Inloggen lukte niet. Probeer het nog een keer.';
}

export async function render(ctx) {
  const demo = ctx.store.mode === 'demo';
  const profiles = demo ? ctx.store.profiles() : [];
  ctx.main.innerHTML = `
    <div class="login">
      <div class="panel">
        <div class="login__logo" aria-hidden="true">B</div>
        <h1 style="text-align:center">Inloggen</h1>
        ${demo ? `<p class="muted small" style="text-align:center">Demo: typ je naam. Alles blijft op dit apparaat.</p>` : ''}
        ${profiles.length ? `<div class="row" style="justify-content:center;margin-bottom:12px">${profiles.map(p => `<button type="button" class="btn btn--soft" data-profile="${esc(p.name)}">${esc(p.name)}</button>`).join('')}</div>` : ''}
        <form id="loginForm" novalidate>
          <div class="field">
            <label for="name">Naam</label>
            <input class="input" id="name" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required>
          </div>
          ${demo ? '' : `<div class="field">
            <label for="password">Wachtwoord</label>
            <input class="input" id="password" name="password" type="password" autocomplete="current-password" required>
          </div>`}
          <button class="btn btn--block" type="submit" id="loginBtn">Inloggen</button>
          <p class="error" id="loginError" role="alert" hidden></p>
        </form>
      </div>
    </div>`;
  const form = ctx.main.querySelector('#loginForm');
  const errorEl = ctx.main.querySelector('#loginError');
  const btn = ctx.main.querySelector('#loginBtn');
  const doLogin = async (name, password) => {
    errorEl.hidden = true;
    if (!name.trim()) { errorEl.textContent = loginError({ code: 'auth/missing-name' }); errorEl.hidden = false; return; }
    if (!demo && !password) { errorEl.textContent = loginError({ code: 'auth/missing-password' }); errorEl.hidden = false; return; }
    btn.disabled = true;
    try {
      await ctx.store.signIn(name, password);
    } catch (err) {
      console.warn(err);
      errorEl.textContent = loginError(err);
      errorEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
  form.addEventListener('submit', e => {
    e.preventDefault();
    doLogin(form.username.value, form.password?.value ?? '');
  });
  ctx.main.querySelectorAll('[data-profile]').forEach(b => b.addEventListener('click', () => doLogin(b.dataset.profile, '')));
  form.username.focus();
}
