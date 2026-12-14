// Stemmen: which voices this browser offers, and which one the site uses per
// language. Helps to find out why a word sounds wrong (for example Firefox on a Mac).
import { esc, canSpeak, speak, pickVoice, voiceList, preferredVoiceURI, setPreferredVoice } from './ui-common.js';
import { LANGUAGES } from './sets.js';

const SAMPLE = { fr: 'Bonjour, je suis la voix française.', en: 'Hello, I am the English voice.', de: 'Guten Tag, ich bin die deutsche Stimme.', es: 'Hola, soy la voz española.', nl: 'Hallo, ik ben de Nederlandse stem.' };

export async function render(ctx) {
  const draw = () => {
    const voices = voiceList();
    const rows = Object.entries(LANGUAGES).map(([key, l]) => {
      const v = pickVoice(l.speech, voices);
      const own = preferredVoiceURI(l.speech);
      const options = voices.filter(x => String(x.lang).replace('_', '-').toLowerCase().startsWith(key))
        .sort((a, b) => a.name.localeCompare(b.name));
      return `<tr><td>${esc(l.label)}</td>
        <td>${v ? `${esc(v.name)} <span class="muted small">(${esc(v.lang)}${v.localService ? '' : ', online'})</span>` : '<b>geen stem gevonden</b> <span class="muted small">(de browser kiest zelf)</span>'}
          ${options.length > 1 ? `<br><label class="small">Andere stem: <select data-choose="${esc(l.speech)}">
            <option value="">Automatisch</option>
            ${options.map(x => `<option value="${esc(x.voiceURI)}" ${own === x.voiceURI ? 'selected' : ''}>${esc(x.name)} (${esc(x.lang)})</option>`).join('')}
          </select></label>` : ''}</td>
        <td><button type="button" class="btn btn--small btn--soft" data-try="${esc(key)}">Probeer</button></td></tr>`;
    }).join('');
    ctx.main.innerHTML = `
      <a class="linkBtn" href="#/">← Mijn sets</a>
      <div class="panel">
        <h1>Stemmen</h1>
        ${canSpeak() ? '' : '<p><b>Deze browser kan niet voorlezen.</b></p>'}
        <p class="muted small">Browser: ${esc(navigator.userAgent)}</p>
        <h2>Welke stem de site gebruikt</h2>
        <table class="voices"><tbody>${rows}</tbody></table>
        <p class="muted small">Staat er bij een taal "geen stem gevonden", dan heeft deze browser geen stem voor die taal en leest hij met de standaardstem voor (vaak Nederlands). Klinkt een stem raar (bijvoorbeeld Frans met een Nederlandse uitspraak)? Kies dan een andere stem en druk op Probeer. Je keuze geldt alleen op dit apparaat. Een stem toevoegen op een Mac: open Systeeminstellingen → Toegankelijkheid → Lezen en spreken. Kies bij ‘Taal systeemspraak’ de taal, bijvoorbeeld Frans. Bij ‘Systeemstem’ zie je dan de stemmen voor die taal. Een stem die er nog niet op staat, download je via de ⓘ-knop naast ‘Systeemstem’. Zet daarna ‘Taal systeemspraak’ terug op ‘Gebruik systeemtaal’. Firefox ziet een nieuwe stem pas na het herstarten van de Mac.</p>
        <h2>Alle stemmen in deze browser (${voices.length})</h2>
        <table class="voices"><thead><tr><th>Naam</th><th>Taal</th><th>Op dit apparaat</th></tr></thead><tbody>
          ${voices.map(v => `<tr><td>${esc(v.name)}${v.default ? ' <span class="muted small">(standaard)</span>' : ''}</td><td>${esc(v.lang)}</td><td>${v.localService ? 'ja' : 'nee, online'}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Nog geen stemmen geladen…</td></tr>'}
        </tbody></table>
      </div>`;
    ctx.main.querySelectorAll('[data-choose]').forEach(sel => sel.addEventListener('change', () => {
      setPreferredVoice(sel.dataset.choose, sel.value);
      draw();
    }));
    ctx.main.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', () => speak(SAMPLE[b.dataset.try] ?? 'Test', b.dataset.try)));
  };
  draw();
  const again = () => draw();
  if (canSpeak()) speechSynthesis.addEventListener?.('voiceschanged', again);
  const t = setTimeout(draw, 800); // Firefox and Chrome load the list a moment later
  return () => { clearTimeout(t); if (canSpeak()) speechSynthesis.removeEventListener?.('voiceschanged', again); };
}
