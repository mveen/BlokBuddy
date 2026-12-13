// One set: the three ways to study, the list of cards, edit and delete.
import { icon } from './icons.js';
import { esc, speakButton, wireSpeak, twoStep, toast, saveSoon } from './ui-common.js';
import { normalizeProgress, progressSummary, langLabel } from './sets.js';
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
  ctx.main.innerHTML = `
    <a class="linkBtn" href="#/">← Mijn sets</a>
    <span class="tag">${esc(set.subject)}</span>
    <h1>${esc(set.title)}</h1>
    <p class="muted small">${total} kaarten · ${esc(langLabel(set.termLang))} – ${esc(langLabel(set.defLang))}${mastered ? ` · ${mastered} van ${total} gekend` : ''}${last ? ` · laatste toets: ${esc(formatMark(last.mark))}` : ''}</p>
    <nav class="modes" aria-label="Oefenen">
      <a class="mode" href="#/set/${esc(id)}/kaarten"><span class="mode__icon">${icon('cards', 28)}</span>Kaarten</a>
      <a class="mode" href="#/set/${esc(id)}/leren"><span class="mode__icon">${icon('target', 28)}</span>Leren</a>
      <a class="mode" href="#/set/${esc(id)}/typen"><span class="mode__icon">${icon('keyboard', 28)}</span>Typen</a>
      <a class="mode" href="#/set/${esc(id)}/toets"><span class="mode__icon">${icon('test', 28)}</span>Toets</a>
    </nav>
    <div class="row" style="margin:16px 0 8px">
      <h2 class="grow" style="margin:0">Kaarten${hard ? ` <span class="tag tag--warn">${hard} lastig</span>` : ''}</h2>
      <a class="btn btn--ghost btn--small" href="#/set/${esc(id)}/bewerken">${icon('pencil', 16)} Bewerken</a>
    </div>
    <ul class="termList">
      ${set.cards.map(c => `<li class="termRow">
        <div class="termRow__t">${esc(c.term)}</div>
        <div class="termRow__d">${esc(c.def)}</div>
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
    await saveSoon(ctx.store.saveProgress(ctx.user.uid, id, { stages: {}, hard: {}, lastTest: null }));
    toast('Voortgang gewist');
    render(ctx, { id });
  });
}
