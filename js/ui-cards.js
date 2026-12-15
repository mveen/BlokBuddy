// Kaarten (flashcards): flip, next/previous, shuffle, which side first, and
// sorting into "ken ik" and "nog lastig" (lastig is saved and can be practised apart).
import { icon } from './icons.js';
import { esc, speakButton, wireSpeak, saveSoon, studyBar } from './ui-common.js';
import { shuffle } from './learn-engine.js';
import { loadSet } from './ui-set.js';
import { langLabel, cardsForMode } from './sets.js';
import { usableMemo } from './memo.js';

export async function render(ctx, { id }) {
  const { set, progress } = await loadSet(ctx, id);
  const prefs = JSON.parse(localStorage.getItem('cardsPrefs') || '{}');
  let front = prefs.front === 'def' ? 'def' : 'term';
  let onlyHard = false;
  let deck = [...set.cards];
  let pos = 0;
  let flipped = false;
  let known = 0, again = 0;

  const draw = () => {
    if (pos >= deck.length) return drawDone();
    const c = deck[pos];
    const back = front === 'term' ? 'def' : 'term';
    const lang = side => (side === 'term' ? set.termLang : set.defLang);
    ctx.main.innerHTML = `${studyBar(set, id, 'kaarten')}
      <div class="row" style="justify-content:space-between">
        <div class="counter" aria-live="polite">${pos + 1} / ${deck.length}</div>
        <div class="row" style="gap:4px">
          <button type="button" class="btn btn--ghost btn--small" id="shuffle" title="Schudden">${icon('shuffle', 16)} Schudden</button>
          <button type="button" class="btn btn--ghost btn--small" id="side" title="Welke kant eerst">${icon('swap', 16)} Voorkant: ${esc(langLabel(set[front === 'term' ? 'termLang' : 'defLang']))}</button>
          ${Object.keys(progress.hard).length ? `<button type="button" class="btn btn--small ${onlyHard ? '' : 'btn--ghost'}" id="onlyHard">★ Alleen lastige</button>` : ''}
        </div>
      </div>
      <div class="bar bar--thin" aria-hidden="true"><span style="width:${(pos / deck.length) * 100}%"></span></div>
      <div class="flash">
        <button type="button" class="flash__card ${flipped ? 'flipped' : ''}" id="card" aria-label="Kaart omdraaien">
          <div class="flash__face"><span class="flash__hint">${esc(langLabel(lang(front)))}</span>${esc(c[front])}</div>
          <div class="flash__face flash__face--back"><span class="flash__hint">${esc(langLabel(lang(back)))}</span>${esc(c[back])}${usableMemo(c) ? `<span class="flash__memo">${icon('bulb', 16)} ${esc(usableMemo(c))}</span>` : ''}</div>
        </button>
      </div>
      <div class="flash__nav">
        <div class="flash__arrows">
          <button type="button" class="iconBtn" id="prev" aria-label="Vorige" ${pos === 0 ? 'disabled' : ''}>◀</button>
          ${speakButton(c[flipped ? back : front], lang(flipped ? back : front))}
          <button type="button" class="iconBtn" id="next" aria-label="Volgende">▶</button>
        </div>
        <div class="flash__marks">
          <button type="button" class="btn btn--bad" id="again">Nog lastig</button>
          <button type="button" class="btn btn--ok" id="know">Ken ik</button>
        </div>
      </div>
      <p class="kbdHint">Spatie = omdraaien · ← → = vorige/volgende · 1 = nog lastig · 2 = ken ik</p>`;
    wireSpeak(ctx.main);
    ctx.main.querySelector('#card').addEventListener('click', flip);
    ctx.main.querySelector('#prev').addEventListener('click', prev);
    ctx.main.querySelector('#next').addEventListener('click', next);
    ctx.main.querySelector('#know').addEventListener('click', () => mark(false));
    ctx.main.querySelector('#again').addEventListener('click', () => mark(true));
    ctx.main.querySelector('#shuffle').addEventListener('click', () => { deck = shuffle(deck); pos = 0; flipped = false; draw(); });
    ctx.main.querySelector('#side').addEventListener('click', () => {
      front = front === 'term' ? 'def' : 'term';
      localStorage.setItem('cardsPrefs', JSON.stringify({ front }));
      flipped = false; draw();
    });
    ctx.main.querySelector('#onlyHard')?.addEventListener('click', () => {
      onlyHard = !onlyHard;
      deck = [...cardsForMode(set, progress, onlyHard)];
      pos = 0; flipped = false; known = 0; again = 0; draw();
    });
    attachSwipe(ctx.main.querySelector('#card'));
  };

  const flip = () => {
    flipped = !flipped;
    const el = ctx.main.querySelector('#card');
    el?.classList.toggle('flipped', flipped);
    // Update the read-aloud button to the visible side.
    const c = deck[pos];
    const side = flipped ? (front === 'term' ? 'def' : 'term') : front;
    const sb = ctx.main.querySelector('[data-speak]');
    if (sb) { sb.dataset.speak = c[side]; sb.dataset.lang = side === 'term' ? set.termLang : set.defLang; }
  };
  const next = () => { if (pos < deck.length) { pos++; flipped = false; draw(); } };
  const prev = () => { if (pos > 0) { pos--; flipped = false; draw(); } };
  const mark = async (hard) => {
    const c = deck[pos];
    if (hard) { again++; progress.hard[c.id] = true; } else { known++; delete progress.hard[c.id]; }
    next();
    await saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress)).catch(() => {});
  };

  const drawDone = () => {
    const hardCards = deck.filter(c => progress.hard[c.id]);
    ctx.main.innerHTML = `${studyBar(set, id, 'kaarten')}
      <div class="panel result">
        <p class="bigIcon">${icon('check', 48)}</p>
        <h1>Alle kaarten gehad!</h1>
        <p class="muted">${known} ken je · ${again} nog lastig</p>
        <div class="row" style="justify-content:center;margin-top:16px">
          ${hardCards.length ? `<button type="button" class="btn" id="hardAgain">Oefen de ${hardCards.length} lastige</button>` : ''}
          <button type="button" class="btn btn--ghost" id="restart">Opnieuw</button>
          <a class="btn btn--soft" href="#/set/${esc(id)}/leren">Verder met Leren</a>
        </div>
      </div>`;
    ctx.main.querySelector('#hardAgain')?.addEventListener('click', () => { deck = shuffle(hardCards); pos = 0; known = 0; again = 0; flipped = false; draw(); });
    ctx.main.querySelector('#restart').addEventListener('click', () => { deck = [...set.cards]; pos = 0; known = 0; again = 0; flipped = false; draw(); });
  };

  const attachSwipe = el => {
    let x0 = null;
    el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 60) { e.preventDefault(); if (dx < 0) next(); else prev(); }
    });
  };

  const onKey = e => {
    if (e.target.closest('input, textarea, select')) return;
    if (pos >= deck.length) return;
    if (e.key === ' ' || e.key === 'Enter') { if (e.target.closest('button, a')) return; e.preventDefault(); flip(); }
    else if (e.key === 'ArrowRight') next();
    else if (e.key === 'ArrowLeft') prev();
    else if (e.key === '1') mark(true);
    else if (e.key === '2') mark(false);
  };
  document.addEventListener('keydown', onKey);
  draw();
  return () => document.removeEventListener('keydown', onKey);
}
