// Leren: rounds of questions, from multiple choice to typing the answer yourself.
import { icon } from './icons.js';
import { esc, speakButton, wireSpeak, saveSoon, accentKeysHtml, wireAccentKeys, directionFieldset } from './ui-common.js';
import {
  createLearnSession, startRound, nextQuestion, answerCurrent, isFinished, roundSummary, masteredCount, familiarCount,
} from './learn-engine.js';
import { checkAnswer, diffExpected } from './answer.js';
import { loadSet } from './ui-set.js';
import { langLabel, cardsForMode } from './sets.js';

export function feedbackHtml(typed, expected, check) {
  const segs = diffExpected(typed, check.closest || expected);
  const diff = segs.map(s => (s.ok ? esc(s.text) : `<mark>${esc(s.text)}</mark>`)).join('');
  const title = check.accentOnly ? 'Bijna! Let op de accenten.' : check.caseOnly ? 'Bijna! Let op de hoofdletters.' : 'Niet goed';
  return `<div class="feedback feedback--bad" role="alert">
    <div class="feedback__title">✗ ${title}</div>
    ${typed.trim() ? `<div class="yourAnswer small">Jij typte: <s>${esc(typed)}</s></div>` : '<div class="small">Je liet het open.</div>'}
    <div class="small" style="margin-top:6px">Goed antwoord:</div>
    <div class="diff">${diff}</div>
  </div>`;
}

export async function render(ctx, { id, typeOnly: typeOnlyRoute = false }) {
  const { set, progress } = await loadSet(ctx, id);
  const prefKey = `learnPrefs:${id}`;
  const prefs = JSON.parse(localStorage.getItem(prefKey) || '{}');
  let session = null;
  let continueHandler = null;
  let saveTimer = null;

  const setKeyHandler = fn => {
    if (continueHandler) document.removeEventListener('keydown', continueHandler);
    continueHandler = fn;
    if (fn) setTimeout(() => { if (continueHandler === fn) document.addEventListener('keydown', fn); }, 0);
  };

  let alive = true;
  let pending = false;
  const flush = () => {
    clearTimeout(saveTimer);
    if (!pending || !session) return;
    pending = false;
    Object.assign(progress.stages, session.stage);
    saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress)).catch(() => {});
  };
  const saveStages = () => {
    pending = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 400);
  };

  // Progress: "gekend" (typed right) in green, "bijna" (multiple choice right, still
  // to type) in light green, so every right answer is visible straight away.
  const header = () => {
    const done = masteredCount(session), half = familiarCount(session), total = session.cards.length;
    const pct = n => (total ? (n / total) * 100 : 0);
    return `<a class="linkBtn" href="#/set/${esc(id)}">← ${esc(set.title)}</a>
      <div class="progress"><div class="bar bar--two" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="${done} gekend, ${half} bijna">
        <span style="width:${pct(done)}%"></span><span class="bar__half" style="width:${pct(half)}%"></span></div>
      <span class="small muted" id="progressText">${half ? `<b class="halfDot">${half} bijna</b> · ` : ''}${done}/${total} gekend</span></div>`;
  };
  const refreshHeader = () => {
    const old = ctx.main.querySelector('.progress');
    if (!old) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = header();
    old.replaceWith(tmp.querySelector('.progress'));
  };

  // ---- Setup -------------------------------------------------------------------
  const drawSetup = () => {
    setKeyHandler(null);
    const hardCount = Object.keys(progress.hard).length;
    const dir = prefs.direction ?? 'term';
    ctx.main.innerHTML = `
      <a class="linkBtn" href="#/set/${esc(id)}">← ${esc(set.title)}</a>
      <h1>${typeOnlyRoute ? 'Typen' : 'Leren'}</h1>
      <div class="panel">
        ${directionFieldset(set, dir)}
        <label class="check"><input type="checkbox" id="typeOnly" ${typeOnlyRoute || prefs.typeOnly ? 'checked' : ''}> Meteen zelf typen (geen meerkeuze)</label>
        ${hardCount ? `<label class="check"><input type="checkbox" id="onlyHard"> Alleen de ${hardCount} lastige kaarten</label>` : ''}
        <p class="muted small">Zonder vinkje kies je eerst uit vier antwoorden en typ je daarna zelf. Een getypt antwoord is alleen goed als het precies klopt, met accenten.</p>
        <div class="row" style="margin-top:12px">
          <button type="button" class="btn" id="start">Start</button>
          ${!typeOnlyRoute && masteredCount(createLearnSession(set.cards, { stages: progress.stages })) ? '<button type="button" class="btn btn--ghost" id="fresh">Opnieuw vanaf het begin</button>' : ''}
        </div>
      </div>`;
    const begin = fresh => {
      const direction = ctx.main.querySelector('input[name="dir"]:checked').value;
      const onlyHard = ctx.main.querySelector('#onlyHard')?.checked ?? false;
      const typeOnly = ctx.main.querySelector('#typeOnly').checked;
      prefs.direction = direction;
      if (!typeOnlyRoute) prefs.typeOnly = typeOnly;
      localStorage.setItem(prefKey, JSON.stringify(prefs));
      if (fresh) { for (const c of set.cards) delete progress.stages[c.id]; }
      session = createLearnSession(cardsForMode(set, progress, onlyHard), { direction, typeOnly, stages: fresh || typeOnlyRoute ? {} : progress.stages });
      if (!session.cards.length) { ctx.main.querySelector('#start').insertAdjacentHTML('afterend', '<p class="error">Deze set heeft nog geen kaarten.</p>'); return; }
      if (isFinished(session)) return drawFinished();
      startRound(session);
      drawQuestion();
    };
    ctx.main.querySelector('#start').addEventListener('click', () => begin(false));
    ctx.main.querySelector('#fresh')?.addEventListener('click', () => begin(true));
  };

  // ---- Questions ---------------------------------------------------------------
  const drawQuestion = () => {
    if (!alive) return;
    const q = nextQuestion(session);
    if (!q) return drawRoundEnd();
    const promptLang = q.answerSide === 'term' ? set.defLang : set.termLang;
    const answerLang = q.answerSide === 'term' ? set.termLang : set.defLang;
    const label = q.type === 'choice' ? 'Kies het goede antwoord' : q.type === 'self' ? 'Weet je het antwoord?' : `Typ het antwoord in het ${langLabel(answerLang)}`;
    ctx.main.innerHTML = `${header()}
      <div class="question">
        <div class="question__label">${esc(label)}</div>
        <div class="question__prompt" lang="${esc(promptLang)}"><span>${esc(q.prompt)}</span>${speakButton(q.prompt, promptLang)}</div>
        <div id="answerArea"></div>
        <div id="feedback"></div>
      </div>`;
    wireSpeak(ctx.main);
    const area = ctx.main.querySelector('#answerArea');
    if (q.type === 'choice') drawChoice(q, area);
    else if (q.type === 'self') drawSelf(q, area);
    else drawWritten(q, area, answerLang);
  };

  const after = (q, correct, feedbackHtmlStr) => {
    const stage = answerCurrent(session, correct);
    saveStages();
    refreshHeader();
    const fb = ctx.main.querySelector('#feedback');
    if (correct) {
      fb.innerHTML = `<div class="feedback feedback--ok" role="status"><div class="feedback__title">✓ Goed zo!</div>${q.type === 'choice' && stage < 2 ? '<div class="small">Straks typ je dit woord zelf; dan telt hij als gekend.</div>' : ''}</div>`;
      const t = setTimeout(drawQuestion, q.type === 'choice' && stage < 2 ? 1500 : 900);
      setKeyHandler(e => { if (e.key === 'Enter') { clearTimeout(t); e.preventDefault(); drawQuestion(); } });
      return;
    }
    fb.innerHTML = `${feedbackHtmlStr}
      <div class="row row--end" style="margin-top:12px"><button type="button" class="btn" id="cont">Verder</button></div>
      <p class="kbdHint">Enter = verder</p>`;
    const cont = ctx.main.querySelector('#cont');
    cont.addEventListener('click', drawQuestion);
    setKeyHandler(e => { if (e.key === 'Enter') { e.preventDefault(); drawQuestion(); } });
    cont.focus({ preventScroll: true });
  };

  const drawChoice = (q, area) => {
    const answerLang = q.answerSide === 'term' ? set.termLang : set.defLang;
    area.innerHTML = `<div class="choices">${q.choices.map((c, i) => `<button type="button" class="choice" data-i="${i}" lang="${esc(answerLang)}"><span class="choice__key">${i + 1}</span><span>${esc(c)}</span></button>`).join('')}</div>
      <p class="kbdHint">Toets 1–${q.choices.length} om te kiezen</p>`;
    const pick = i => {
      const buttons = [...area.querySelectorAll('.choice')];
      buttons.forEach(b => { b.disabled = true; });
      const correct = q.choices[i] === q.answer;
      buttons[i].classList.add(correct ? 'right' : 'wrong');
      buttons.find(b => q.choices[+b.dataset.i] === q.answer)?.classList.add('right');
      after(q, correct, `<div class="feedback feedback--bad" role="alert"><div class="feedback__title">✗ Niet goed</div><div class="small">Goed antwoord: <b>${esc(q.answer)}</b></div></div>`);
    };
    area.querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => pick(+b.dataset.i)));
    setKeyHandler(e => {
      const n = Number(e.key);
      if (n >= 1 && n <= q.choices.length && !area.querySelector('.choice:disabled')) { e.preventDefault(); pick(n - 1); }
    });
  };

  const drawWritten = (q, area, answerLang) => {
    area.innerHTML = `<form id="wForm" autocomplete="off">
        <label class="sr" for="answer">Jouw antwoord</label>
        <input class="input answerInput" id="answer" lang="${esc(answerLang)}" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="Typ je antwoord">
        <div class="accentInline" id="keys">${accentKeysHtml(answerLang)}</div>
        <div class="row" style="margin-top:12px;justify-content:space-between">
          <button type="button" class="linkBtn" id="dontKnow">Weet ik niet</button>
          <button type="submit" class="btn">Controleer</button>
        </div>
      </form>`;
    const input = area.querySelector('#answer');
    wireAccentKeys(area.querySelector('#keys'), () => input);
    setKeyHandler(null);
    const submit = typed => {
      input.disabled = true;
      area.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const check = checkAnswer(typed, q.answer, { caseSensitive: set.caseSensitive });
      after(q, check.correct, feedbackHtml(typed, q.answer, check));
    };
    area.querySelector('#wForm').addEventListener('submit', e => { e.preventDefault(); if (!input.disabled) submit(input.value); });
    area.querySelector('#dontKnow').addEventListener('click', () => submit(''));
    input.focus({ preventScroll: true });
  };

  const drawSelf = (q, area) => {
    area.innerHTML = `<div class="row"><button type="button" class="btn btn--soft" id="show">Toon antwoord</button></div>`;
    setKeyHandler(null);
    area.querySelector('#show').addEventListener('click', () => {
      area.innerHTML = `<div class="panel" style="box-shadow:none;background:var(--soft)">${esc(q.answer)}</div>
        <div class="row" style="margin-top:12px">
          <button type="button" class="btn btn--bad" id="no">Ik wist het niet</button>
          <button type="button" class="btn btn--ok" id="yes">Ik wist het</button>
        </div>`;
      area.querySelector('#yes').addEventListener('click', () => { area.querySelectorAll('button').forEach(b => { b.disabled = true; }); after(q, true); });
      area.querySelector('#no').addEventListener('click', () => { area.querySelectorAll('button').forEach(b => { b.disabled = true; }); after(q, false, ''); });
    });
  };

  // ---- Between rounds ------------------------------------------------------------
  const drawRoundEnd = () => {
    if (isFinished(session)) return drawFinished();
    const s = roundSummary(session);
    ctx.main.innerHTML = `${header()}
      <div class="panel result">
        <h1>Ronde ${s.round} klaar</h1>
        <p class="muted">${s.wrong ? `${s.wrong} ${s.wrong === 1 ? 'kaart ging' : 'kaarten gingen'} eerst fout.` : 'Alles in één keer goed!'}</p>
        <p><b>${s.mastered}</b> van ${s.total} gekend · ${s.familiar} bijna</p>
        <ul class="termList" style="text-align:left;margin:16px 0">${session.roundCards.map(c => `<li class="termRow"><div class="termRow__t">${esc(c.term)}</div><div class="termRow__d">${esc(c.def)}</div><div>${session.stage[c.id] >= 2 ? `<span class="bigIcon--ok" title="Gekend">${icon('check')}</span>` : `<span class="muted" title="Komt terug">${icon('repeat')}</span>`}</div></li>`).join('')}</ul>
        <button type="button" class="btn" id="nextRound">Volgende ronde</button>
        <p class="kbdHint">Enter = volgende ronde</p>
      </div>`;
    const go = () => { startRound(session); drawQuestion(); };
    ctx.main.querySelector('#nextRound').addEventListener('click', go);
    setKeyHandler(e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  };

  const drawFinished = () => {
    setKeyHandler(null);
    ctx.main.innerHTML = `${header()}
      <div class="panel result">
        <p class="bigIcon bigIcon--ok">${icon('trophy', 48)}</p>
        <h1>Je kent ze allemaal!</h1>
        <p class="muted">Alle ${session.cards.length} kaarten heb je goed getypt.</p>
        <div class="row" style="justify-content:center;margin-top:16px">
          <a class="btn" href="#/set/${esc(id)}/toets">Maak de toets</a>
          <button type="button" class="btn btn--ghost" id="again">Nog een keer leren</button>
        </div>
      </div>`;
    ctx.main.querySelector('#again').addEventListener('click', () => {
      for (const c of session.cards) delete progress.stages[c.id];
      saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress)).catch(() => {});
      drawSetup();
    });
  };

  drawSetup();
  return () => { alive = false; setKeyHandler(null); flush(); };
}
