// One set: the three ways to study, the list of cards, edit and delete.
import { icon } from './icons.js';
import { esc, speakButton, wireSpeak, twoStep, toast, saveSoon, canSpeak } from './ui-common.js';
import { dueCards, testStatus, daysText, dayOf } from './review.js';
import { normalizeProgress, progressSummary, langLabel, cleanSet } from './sets.js';
import { formatMark } from './test-engine.js';

export async function loadSet(ctx, id) {
  const set = await ctx.store.getSet(ctx.user.uid, id);
  if (!set) throw new Error('Deze set bestaat niet (meer).');
  const progress = normalizeProgress(await ctx.store.getProgress(ctx.user.uid, id).catch(() => null), set);
  return { set, progress };
}

export async function render(ctx, { id }) {
  const { set, progress } = await loadSet(ctx, id);
  const { total, mastered, hard } = progressSummary(set, progress);
  const last = progress.lastTest;
  const due = dueCards(set, progress).length;
  const hideDefs = sessionStorage.getItem('hideDefs') === '1';
  const test = testStatus(set, progress);
  const testText = !set.testDate ? 'Vul in wanneer de toets is; dan komen de woorden vaker terug.'
    : !test ? 'Deze toets is geweest.'
      : `Toets ${daysText(test.daysLeft)}. ${test.toLearn ? `Nog ${test.toLearn} ${test.toLearn === 1 ? 'woord' : 'woorden'} leren.` : 'Alles geleerd, blijf herhalen.'}`;
  ctx.main.innerHTML = `
    <a class="linkBtn" href="#/">← Mijn sets</a>
    <h1>${esc(set.title)}</h1>
    <p class="muted small"><span class="tag">${esc(set.subject)}</span> ${total} kaarten · ${esc(langLabel(set.termLang))} – ${esc(langLabel(set.defLang))}${last ? ` · laatste toets: ${esc(formatMark(last.mark))}` : ''}</p>
    <div class="testDate">
      <label for="testDate"><b>Toetsdatum</b></label>
      <input type="date" class="input input--date" id="testDate" value="${esc(set.testDate ?? '')}" min="${esc(dayOf())}">
      ${set.testDate ? '<button type="button" class="linkBtn" id="clearTest">Wissen</button>' : ''}
      <span class="small muted testDate__text" id="testText">${esc(testText)}</span>
    </div>
    ${total ? `<div class="setProgress">
      <div class="row" style="justify-content:space-between"><span class="small"><b>${mastered} van ${total} bekend</b></span><span class="small muted">${total ? Math.round((mastered / total) * 100) : 0}%</span></div>
      <div class="bar bar--big"><span style="width:${total ? (mastered / total) * 100 : 0}%"></span></div>
      <div class="row" style="margin-top:12px">
        ${due ? `<a class="btn" id="reviewBtn" href="#/set/${esc(id)}/herhalen">${icon('calendar', 18)} Herhaal ${due} ${due === 1 ? 'woord' : 'woorden'} van vandaag</a>` : ''}
        <a class="btn ${due ? 'btn--soft' : ''}" id="goOn" href="#/set/${esc(id)}/leren">${mastered && mastered < total ? 'Verder leren' : mastered === total ? 'Nog een keer leren' : 'Begin met leren'}</a>
      </div>
    </div>` : ''}
    <nav class="modes" aria-label="Oefenen">
      <a class="mode" href="#/set/${esc(id)}/kaarten"><span class="mode__icon">${icon('cards', 28)}</span>Kaarten</a>
      ${total ? '' : `<a class="mode" href="#/set/${esc(id)}/leren"><span class="mode__icon">${icon('target', 28)}</span>Leren</a>`}
      <a class="mode" href="#/set/${esc(id)}/typen"><span class="mode__icon">${icon('keyboard', 28)}</span>Typen</a>
      ${canSpeak() ? `<a class="mode" href="#/set/${esc(id)}/luisteren"><span class="mode__icon">${icon('ear', 28)}</span>Luisteren</a>` : ''}
      <a class="mode" href="#/set/${esc(id)}/toets"><span class="mode__icon">${icon('test', 28)}</span>Toets</a>
    </nav>
    <div class="row" style="margin:16px 0 8px">
      <h2 class="grow" style="margin:0">Kaarten${hard ? ` <span class="tag tag--warn">${hard} lastig</span>` : ''}</h2>
      <button type="button" class="btn btn--ghost btn--small" id="hideDefs" aria-pressed="${hideDefs}">${icon('eye', 16)} ${hideDefs ? 'Vertalingen tonen' : 'Vertalingen verbergen'}</button>
      <a class="btn btn--ghost btn--small" href="#/set/${esc(id)}/bewerken">${icon('pencil', 16)} Bewerken</a>
    </div>
    ${hideDefs ? '<p class="muted small" style="margin:0 0 8px">Tik op een vertaling om te spieken.</p>' : ''}
    <ul class="termList${hideDefs ? ' termList--hidden' : ''}">
      ${set.cards.map(c => `<li class="termRow">
        <div class="termRow__t">${esc(c.term)}${c.memo ? `<div class="termRow__memo small muted">${icon('bulb', 14)} ${esc(c.memo)}</div>` : ''}</div>
        <div class="termRow__d" ${hideDefs ? 'tabindex="0" role="button" aria-label="Toon vertaling"' : ''}>${esc(c.def)}</div>
        <div class="termRow__actions row" style="flex-wrap:nowrap;gap:0">
          ${speakButton(c.term, set.termLang)}
          <button type="button" class="iconBtn ${progress.hard[c.id] ? 'on' : ''}" data-hard="${esc(c.id)}" aria-pressed="${progress.hard[c.id] ? 'true' : 'false'}" title="Lastig: apart oefenen" aria-label="Markeer als lastig">${progress.hard[c.id] ? '★' : '☆'}</button>
        </div>
      </li>`).join('')}
    </ul>
    <div class="row" style="margin-top:24px">
      <button type="button" class="btn btn--danger btn--small" id="delSet">Set verwijderen</button>
      ${mastered || hard ? '<button type="button" class="btn btn--ghost btn--small" id="resetProgress">Voortgang wissen</button>' : ''}
    </div>`;
  wireSpeak(ctx.main);
  // The test date is saved at once (an optional field of the set).
  const saveTestDate = async value => {
    const copy = JSON.parse(JSON.stringify(set));
    if (value) copy.testDate = value; else delete copy.testDate;
    await saveSoon(ctx.store.saveSet(ctx.user.uid, cleanSet(copy).set));
    toast(value ? 'Toetsdatum opgeslagen' : 'Toetsdatum gewist');
    render(ctx, { id });
  };
  const dateInput = ctx.main.querySelector('#testDate');
  dateInput.addEventListener('change', () => {
    if (dateInput.value && !/^\d{4}-\d{2}-\d{2}$/.test(dateInput.value)) return;
    if ((dateInput.value || '') !== (set.testDate ?? '')) saveTestDate(dateInput.value);
  });
  ctx.main.querySelector('#clearTest')?.addEventListener('click', () => saveTestDate(''));
  ctx.main.querySelector('#hideDefs').addEventListener('click', () => {
    sessionStorage.setItem('hideDefs', hideDefs ? '0' : '1');
    render(ctx, { id });
  });
  if (hideDefs) {
    const reveal = el => { el.classList.add('shown'); el.removeAttribute('role'); el.setAttribute('aria-label', el.textContent); };
    ctx.main.querySelectorAll('.termList--hidden .termRow__d').forEach(el => {
      el.addEventListener('click', () => reveal(el));
      el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reveal(el); } });
    });
  }
  ctx.main.querySelectorAll('[data-hard]').forEach(b => b.addEventListener('click', async () => {
    const cid = b.dataset.hard;
    if (progress.hard[cid]) delete progress.hard[cid]; else progress.hard[cid] = true;
    b.classList.toggle('on', Boolean(progress.hard[cid]));
    b.textContent = progress.hard[cid] ? '★' : '☆';
    b.setAttribute('aria-pressed', progress.hard[cid] ? 'true' : 'false');
    await saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress));
  }));
  twoStep(ctx.main.querySelector('#delSet'), async () => {
    await saveSoon(ctx.store.deleteSet(ctx.user.uid, id));
    toast('Set verwijderd');
    ctx.go('#/');
  });
  const reset = ctx.main.querySelector('#resetProgress');
  if (reset) twoStep(reset, async () => {
    await saveSoon(ctx.store.saveProgress(ctx.user.uid, id, { stages: {}, hard: {}, lastTest: null, review: {} }));
    toast('Voortgang gewist');
    render(ctx, { id });
  });
}
