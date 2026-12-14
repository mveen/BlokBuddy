// Shared screen helpers: escaping, toast, two-tap confirm, read aloud, accent bar.
import { accentsFor, insertAtCursor, upper } from './accents.js';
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
export function accentKeysHtml(lang) {
  const keys = accentsFor(lang).map(ch => `<button type="button" class="accentKey" data-ch="${esc(ch)}" tabindex="-1" aria-label="${esc(ch)}">${esc(ch)}</button>`).join('');
  return `<button type="button" class="accentKey accentKey--shift" data-shift tabindex="-1" aria-label="Hoofdletter" title="Hoofdletter">⇧</button>${keys}`;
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
