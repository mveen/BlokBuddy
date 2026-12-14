// Mijn sets: the list of sets of the signed-in user, grouped by subject.
import { icon } from './icons.js';
import { esc } from './ui-common.js';
import { progressSummary, SUBJECTS } from './sets.js';

export async function render(ctx) {
  const uid = ctx.user.uid;
  const sets = await ctx.store.listSets(uid);
  const progress = await Promise.all(sets.map(s => ctx.store.getProgress(uid, s.id).catch(() => null)));
  const subjects = [...new Set(sets.map(s => s.subject))].sort((a, b) => SUBJECTS.indexOf(a) - SUBJECTS.indexOf(b));
  const filter = sessionStorage.getItem('homeFilter') || '';
  const shown = sets.map((s, i) => ({ s, p: progress[i] })).filter(x => !filter || x.s.subject === filter);

  ctx.main.innerHTML = `
    <div class="row">
      <h1 class="grow">Hoi ${esc(ctx.user.name)}!</h1>
    </div>
    <div class="row" style="margin-bottom:16px">
      <a class="btn" href="#/nieuw">${icon('plus', 18)} Nieuwe set</a>
      <a class="btn btn--soft" href="#/nieuw/foto">${icon('camera', 18)} Set van een foto</a>
    </div>
    ${subjects.length > 1 ? `<div class="row" style="margin-bottom:12px" role="group" aria-label="Filter op vak">
      <button type="button" class="btn btn--small ${filter ? 'btn--ghost' : ''}" data-filter="">Alles</button>
      ${subjects.map(s => `<button type="button" class="btn btn--small ${filter === s ? '' : 'btn--ghost'}" data-filter="${esc(s)}">${esc(s)}</button>`).join('')}
    </div>` : ''}
    ${sets.length ? `<div class="setList">${shown.map(({ s, p }) => tile(s, p)).join('')}</div>` : `
      <div class="panel empty">
        <p class="bigIcon">${icon('book', 44)}</p>
        <h2>Nog geen sets</h2>
        <p class="muted">Maak een set met woordjes, of maak een foto van de woordenlijst in je boek.</p>
      </div>`}
    <p class="muted small" style="margin-top:24px">Klinkt het voorlezen raar? <a href="#/stemmen">Bekijk de stemmen</a></p>
  `;
  ctx.main.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.filter) sessionStorage.setItem('homeFilter', b.dataset.filter); else sessionStorage.removeItem('homeFilter');
    render(ctx);
  }));
}

function tile(set, progress) {
  const { total, mastered } = progressSummary(set, progress);
  const pct = total ? Math.round((mastered / total) * 100) : 0;
  return `<a class="setTile" href="#/set/${esc(set.id)}" data-set="${esc(set.id)}">
    <span class="tag">${esc(set.subject)}</span>
    <div class="setTile__title">${esc(set.title)}</div>
    <div class="muted small">${total} ${total === 1 ? 'kaart' : 'kaarten'}${mastered ? ` · ${mastered} gekend` : ''}</div>
    <div class="bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
  </a>`;
}
