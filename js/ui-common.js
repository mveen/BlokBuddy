// Shared screen helpers: escaping, toast, two-tap confirm, read aloud, accent bar.
import { accentsFor, commonCount, insertAtCursor, upper } from './accents.js';
import { icon } from './icons.js';
import { LANGUAGES } from './sets.js';

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

let toastTimer;
export function toast(message, { bad = false, ms = 3200 } = {}) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.className = 'toast' + (bad ? ' toast--bad' : '');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// A destructive button needs a second tap within 4 seconds.
export function twoStep(button, action, confirmText = 'Zeker weten? Tik nog een keer') {
  const original = button.textContent;
  let armed = false, timer;
  button.addEventListener('click', async () => {
    if (!armed) {
      armed = true;
      button.classList.add('confirming');
      button.textContent = confirmText;
      timer = setTimeout(() => { armed = false; button.classList.remove('confirming'); button.textContent = original; }, 4000);
      return;
    }
    clearTimeout(timer);
    await action();
  });
}

// Read aloud with the browser's own voice (no internet service involved).
export function canSpeak() { return 'speechSynthesis' in globalThis; }
// Voices load late in Chrome; keep the list up to date.
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices() || []; } catch { voices = []; } }
if (canSpeak()) {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}
// Novelty voices on a Mac (Albert, Bells, Zarvox...), recognised by name: their
// voiceURI is no help, because Firefox gives every Mac voice an old-style
// "com.apple.speech.synthesis.voice.*" name, the real ones too.
const NOVELTY = new Set(['albert', 'bad news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'deranged',
  'good news', 'hysterical', 'jester', 'organ', 'pipe organ', 'superstar', 'trinoids', 'whisper', 'wobble',
  'zarvox', 'junior', 'ralph', 'fred', 'kathy', 'princess', 'agnes', 'bruce', 'vicki', 'victoria']);
const ODD = new Set(['jacques', 'eddy', 'flo', 'grandma', 'grandpa', 'reed', 'rocko', 'sandy', 'shelley']); // Eloquence: robotic
const baseName = v => String(v.name || '').toLowerCase().replace(/\s*\(.*\)\s*$/, '').trim();
// All voices the browser offers (for the Stemmen screen).
export function voiceList() { if (!voices.length) loadVoices(); return voices; }
// A voice chosen by hand on the Stemmen screen, per language, on this device only.
// (Firefox on a Mac lists voices that are not installed and then speaks with the
// Dutch default voice; then you pick one that works.)
const PREF = 'blokbuddy.voice.';
export function preferredVoiceURI(langTag) { try { return localStorage.getItem(PREF + langTag.slice(0, 2).toLowerCase()); } catch { return null; } }
export function setPreferredVoice(langTag, voiceURI) {
  try { if (voiceURI) localStorage.setItem(PREF + langTag.slice(0, 2).toLowerCase(), voiceURI); else localStorage.removeItem(PREF + langTag.slice(0, 2).toLowerCase()); } catch { /* private mode */ }
}
// Firefox on a Mac: these voices speak with the Dutch default voice instead
// (seen by the owner, 2026-12-14). Only used when there is nothing else.
const FIREFOX_MAC_SILENT = new Set(['thomas', 'daniel']);
const isFirefoxMac = () => /firefox/i.test(globalThis.navigator?.userAgent || '') && /mac/i.test(globalThis.navigator?.userAgent || '');
export function pickVoice(langTag, list = voices, firefoxMac = isFirefoxMac()) {
  const wanted = preferredVoiceURI(langTag);
  const own = wanted && list.find(v => v.voiceURI === wanted);
  if (own) return own;
  const tag = langTag.toLowerCase(), base = tag.slice(0, 2);
  const langOf = v => String(v.lang || '').replace('_', '-').toLowerCase();
  const usable = list.filter(v => langOf(v).startsWith(base) && !NOVELTY.has(baseName(v)));
  if (!usable.length) return null;
  const score = v => (v.localService ? 16 : 0) + (ODD.has(baseName(v)) ? 0 : 8) + (langOf(v) === tag ? 4 : 0)
    + (/premium|enhanced|verbeterd|erweitert|améliorée/i.test(`${v.voiceURI} ${v.name}`) ? 2 : 0) + (v.default ? 1 : 0)
    - (firefoxMac && FIREFOX_MAC_SILENT.has(baseName(v)) ? 20 : 0);
  return usable.slice().sort((a, b) => score(b) - score(a))[0];
}
// Chrome stops speaking after the page has been quiet for a while, or when an
// utterance object is cleaned up too early: speak() then does nothing until a
// refresh. So: keep the utterance alive, wake the engine first, and if the voice
// has not started after a moment, reset the engine and try once more.
let current = null;
let watchdog = null;
function makeUtterance(text, lang) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANGUAGES[lang]?.speech ?? 'nl-NL';
  // Use a voice of the computer itself. Without a choice Chrome takes its online
  // "Google" voice: that sends the word to Google and ends with a tick.
  if (!voices.length) loadVoices();
  const v = pickVoice(u.lang);
  if (v) u.voice = v;
  u.rate = 0.9;
  return u;
}
export function speak(text, lang, { retryAfter = 900 } = {}) {
  if (!canSpeak() || !text) return;
  const ss = speechSynthesis;
  clearTimeout(watchdog);
  let started = false;
  const u = makeUtterance(text, lang);
  u.onstart = () => { started = true; };
  u.onend = u.onerror = () => { if (current === u) current = null; };
  current = u; // a reference, so the browser does not throw it away mid-speech
  const busy = ss.speaking || ss.pending;
  if (busy) ss.cancel();
  // Wake an engine that fell asleep (paused) while the page was idle. Only then:
  // on a Mac, Firefox restarts its audio for every cancel()/resume(), which you
  // hear as a tick (Mozilla bug 2076248).
  if (ss.paused) ss.resume?.();
  // Chrome drops a speak() that comes right after cancel(): then wait a moment.
  if (busy) setTimeout(() => ss.speak(u), 60); else ss.speak(u);
  // Nothing started? The engine is stuck: reset it and say the word once more.
  watchdog = setTimeout(() => {
    if (started || current !== u) return;
    ss.cancel();
    ss.resume?.();
    const again = makeUtterance(text, lang);
    again.onend = again.onerror = () => { if (current === again) current = null; };
    current = again;
    setTimeout(() => ss.speak(again), 60);
  }, retryAfter);
}
export function speakButton(text, lang, label = 'Voorlezen') {
  if (!canSpeak()) return '';
  return `<button type="button" class="iconBtn" data-speak="${esc(text)}" data-lang="${esc(lang)}" aria-label="${esc(label)}" title="${esc(label)}">${icon('speaker')}</button>`;
}
// One listener for every read-aloud button, on the whole page, installed once.
// (Screens used to add their own listener to <main> on every visit; after a few
// screens one click started and cancelled the voice several times.)
let speakWired = false;
export function wireSpeak() {
  if (speakWired) return;
  speakWired = true;
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-speak]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    speak(b.dataset.speak, b.dataset.lang);
  });
}

// Accent buttons: a row of keys that types the special letters of a language into
// the field that has focus. Pressing a key keeps the focus in the field (mousedown
// is cancelled), so the phone keyboard stays open. ⇧ makes the next letter a capital.
// Only the most used letters show; "…" opens the rest (and closes them again).
export function accentKeysHtml(lang) {
  const shown = commonCount(lang);
  const all = accentsFor(lang);
  const keys = all.map((ch, i) => `<button type="button" class="accentKey${i >= shown ? ' accentKey--more' : ''}" data-ch="${esc(ch)}" tabindex="-1" aria-label="${esc(ch)}">${esc(ch)}</button>`).join('');
  const more = all.length > shown ? '<button type="button" class="accentKey accentKey--toggle" data-more tabindex="-1" aria-expanded="false" aria-label="Meer letters" title="Meer letters">…</button>' : '';
  return `<button type="button" class="accentKey accentKey--shift" data-shift tabindex="-1" aria-label="Hoofdletter" title="Hoofdletter">⇧</button>${keys}${more}`;
}

export function wireAccentKeys(container, getTarget) {
  let shift = false;
  const refresh = () => {
    container.querySelector('[data-shift]')?.classList.toggle('on', shift);
    container.querySelectorAll('[data-ch]').forEach(b => { b.textContent = shift ? upper(b.dataset.ch) : b.dataset.ch; });
  };
  container.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  container.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const target = getTarget();
    if (b.hasAttribute('data-shift')) { shift = !shift; refresh(); target?.focus(); return; }
    if (b.hasAttribute('data-more')) {
      const open = container.classList.toggle('showMore');
      b.setAttribute('aria-expanded', String(open));
      b.textContent = open ? '‹' : '…';
      target?.focus();
      return;
    }
    if (!target) return;
    insertAtCursor(target, shift ? upper(b.dataset.ch) : b.dataset.ch);
    target.focus();
    if (shift) { shift = false; refresh(); }
  });
}

// A floating accent bar that shows while a field with data-lang has focus.
let bar;
let barTarget = null;
export function installAccentBar() {
  if (bar) return;
  bar = document.createElement('div');
  bar.className = 'accentBar';
  bar.hidden = true;
  bar.innerHTML = '<div class="accentBar__in"></div>';
  document.body.appendChild(bar);
  const inner = bar.firstElementChild;
  wireAccentKeys(inner, () => barTarget);
  // Keep the bar just above the on-screen keyboard of a phone (the visual viewport).
  const vv = globalThis.visualViewport;
  const place = () => {
    if (!vv || bar.hidden) return;
    const top = vv.offsetTop + vv.height - bar.offsetHeight;
    bar.style.top = `${Math.max(0, top)}px`;
    bar.style.bottom = 'auto';
  };
  vv?.addEventListener('resize', place);
  vv?.addEventListener('scroll', place);
  bar.place = place;
  document.addEventListener('focusin', e => {
    const el = e.target;
    if (el.matches?.('input[data-lang], textarea[data-lang]')) {
      barTarget = el;
      const lang = el.dataset.lang;
      if (inner.dataset.lang !== lang) { inner.innerHTML = accentKeysHtml(lang); inner.dataset.lang = lang; }
      bar.hidden = false;
      bar.place();
    }
  });
  document.addEventListener('focusout', () => {
    setTimeout(() => {
      const a = document.activeElement;
      if (!a || !a.matches?.('input[data-lang], textarea[data-lang]')) { bar.hidden = true; barTarget = null; }
    }, 150);
  });
}

// Called on every screen change: a field that was removed does not always send focusout.
export function hideAccentBar() { if (bar) { bar.hidden = true; barTarget = null; } }

// Saving to Firestore waits for the server; without internet it keeps the change
// in the offline copy and sends it later. Do not let the screen wait for that.
export async function saveSoon(promise, ms = 4000) {
  let timer;
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve('later'), ms); });
  try { return await Promise.race([promise.then(() => 'saved'), timeout]); }
  finally { clearTimeout(timer); }
}

// The direction choice for Leren, Typen and Toets: three big options with an arrow,
// so it is clear what you see and what you type. Values: 'term' (you type the word,
// e.g. Nederlands -> Frans), 'def' (you type the translation), 'mixed'.
export function directionLabels(set) {
  const same = set.termLang === set.defLang;
  const t = same ? 'Begrip' : langLabelOf(set.termLang);
  const d = same ? 'Uitleg' : langLabelOf(set.defLang);
  return {
    term: { title: `${d} → ${t}`, sub: same ? 'je ziet de uitleg, je geeft het begrip' : `je ziet ${d}, je antwoordt in het ${t}` },
    def: { title: `${t} → ${d}`, sub: same ? 'je ziet het begrip, je geeft de uitleg' : `je ziet ${t}, je antwoordt in het ${d}` },
    mixed: { title: 'Door elkaar', sub: 'allebei de richtingen' },
  };
}
function langLabelOf(code) { return LANGUAGES[code]?.label ?? code; }

export function directionFieldset(set, current = 'term') {
  const labels = directionLabels(set);
  return `<fieldset class="dirPick">
    <legend>Richting</legend>
    ${['term', 'def', 'mixed'].map(v => `<label class="dirPick__opt">
      <input type="radio" name="dir" value="${v}" ${current === v ? 'checked' : ''}>
      <span><b>${esc(labels[v].title)}</b><small>${esc(labels[v].sub)}</small></span>
    </label>`).join('')}
  </fieldset>`;
}

// ---- Study screens (Kaarten, Leren, Typen, Luisteren, Herhalen, Toets) ----------
// Focus mode: the site header is hidden; a slim bar with the mode (and a menu to
// switch), the set title, an optional settings button and ✕ back to the set.
export const MODES = [
  ['kaarten', 'Kaarten', 'cards'],
  ['leren', 'Leren', 'target'],
  ['typen', 'Typen', 'keyboard'],
  ['luisteren', 'Luisteren', 'ear'],
  ['toets', 'Toets', 'test'],
];
export function studyBar(set, id, mode, { settings = false, extra = '' } = {}) {
  document.body.classList.add('focus');
  const cur = MODES.find(m => m[0] === mode) ?? ['herhalen', 'Herhalen', 'repeat'];
  const items = MODES.filter(m => m[0] !== 'luisteren' || canSpeak())
    .map(([k, label, ic]) => `<a class="modeMenu__item${k === mode ? ' on' : ''}" href="#/set/${esc(id)}/${k}">${icon(ic, 18)} ${label}</a>`).join('');
  return `<div class="studyBar">
    <details class="modeMenu">
      <summary class="modeMenu__btn" aria-label="Kies een andere manier van oefenen">${icon(cur[2], 20)}<span>${cur[1]}</span><span class="modeMenu__caret" aria-hidden="true">▾</span></summary>
      <div class="modeMenu__list">${items}</div>
    </details>
    <div class="studyBar__title">${esc(set.title)}${extra}</div>
    ${settings ? `<button type="button" class="iconBtn" id="settingsBtn" aria-label="Instellingen" title="Instellingen">${icon('gear')}</button>` : '<span class="studyBar__gap"></span>'}
    <a class="iconBtn" id="closeStudy" href="#/set/${esc(id)}" aria-label="Stoppen en terug naar de set" title="Stoppen">${icon('close')}</a>
  </div>`;
}
export function leaveFocus() { document.body.classList.remove('focus'); }

// Friendly words, a different one each time (Quizlet does this too).
const PRAISE = ['Goed zo!', 'Geweldig!', 'Super!', 'Uitstekend!', 'Top!', 'Knap gedaan!', 'Helemaal goed!'];
const COMFORT = ['Nog niet helemaal, je leert het nog!', 'Bijna! Kijk nog even goed.', 'Geen probleem, deze komt terug.'];
let lastPraise = -1;
export function praise(rnd = Math.random) {
  let i = Math.floor(rnd() * PRAISE.length);
  if (i === lastPraise) i = (i + 1) % PRAISE.length;
  lastPraise = i;
  return PRAISE[i];
}
export function comfort(rnd = Math.random) { return COMFORT[Math.floor(rnd() * COMFORT.length)]; }

// Short sounds for right and wrong, made by the browser itself (no sound files).
// Off unless switched on (Leren/Toets settings); the choice is kept on this device.
const SOUND_KEY = 'blokbuddy.sounds';
export function soundsOn() { try { return localStorage.getItem(SOUND_KEY) === '1'; } catch { return false; } }
export function setSounds(on) { try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch { /* private mode */ } }
let audioCtx = null;
export function playSound(kind) {
  if (!soundsOn()) return;
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  try {
    audioCtx ??= new AC();
    const notes = kind === 'good' ? [[660, 0], [880, 0.09]] : [[300, 0], [220, 0.12]];
    for (const [freq, at] of notes) {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const t = audioCtx.currentTime + at;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g).connect(audioCtx.destination);
      o.start(t);
      o.stop(t + 0.2);
    }
  } catch { /* no sound then */ }
}

// A ring with a percentage in the middle (test result).
export function ringHtml(pct, label = '') {
  const r = 34, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, Math.round(pct)));
  return `<div class="ring" role="img" aria-label="${p}% goed${label ? `, ${esc(label)}` : ''}">
    <svg viewBox="0 0 80 80" width="96" height="96" aria-hidden="true">
      <circle cx="40" cy="40" r="${r}" fill="none" stroke="var(--oops)" stroke-width="9"${p === 100 ? ' opacity="0"' : ''}/>
      <circle cx="40" cy="40" r="${r}" fill="none" stroke="var(--ok)" stroke-width="9" stroke-linecap="${p > 0 && p < 100 ? 'round' : 'butt'}"
        stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 40 40)"${p === 0 ? ' opacity="0"' : ''}/>
    </svg><span class="ring__pct">${p}%</span></div>`;
}

// "1 min 20 s" / "45 s"
export function formatDuration(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`;
}

// A switch (looks like a toggle, is a checkbox underneath). The real check box lies
// invisibly on top of the drawn track, so it is what you click (also in tests);
// Firefox draws nothing for ::before on a check box, hence a separate track element.
export function switchHtml(id, label, checked, attrs = '') {
  return `<label class="switch"><input type="checkbox" role="switch" id="${esc(id)}" ${checked ? 'checked' : ''} ${attrs}><span class="switch__track" aria-hidden="true"></span><span class="switch__label">${label}</span></label>`;
}
