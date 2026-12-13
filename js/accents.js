// The special letters per language, for the accent buttons above the keyboard.
export const ACCENTS = {
  fr: ['é', 'è', 'ê', 'ë', 'à', 'â', 'ç', 'î', 'ï', 'ô', 'œ', 'ù', 'û', 'ü', 'ÿ', 'æ', '«', '»'],
  de: ['ä', 'ö', 'ü', 'ß', 'é'],
  es: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'],
  nl: ['é', 'ë', 'ï', 'ö', 'ü', 'è', 'á'],
  en: ['é', '’'],
};

export function accentsFor(lang) { return ACCENTS[lang] ?? ACCENTS.nl; }

// Puts `text` in an input/textarea at the cursor (replacing a selection) and
// fires an input event, so the page reacts as if it was typed.
export function insertAtCursor(el, text) {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, start) + text + el.value.slice(end);
  const pos = start + text.length;
  try { el.setSelectionRange(pos, pos); } catch { /* not a text input */ }
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

export function upper(ch) {
  if (ch === 'ß') return 'ẞ';
  return ch.toLocaleUpperCase('fr');
}
