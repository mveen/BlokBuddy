// Leren, Typen, Luisteren and Herhalen: rounds of questions, from multiple choice to
// typing the answer yourself. One screen, four ways in:
//   leren      multiple choice first, then typing (stage 0 -> 1 -> 2)
//   typen      only typing
//   luisteren  the voice says the word, you type it (dictation)
//   herhalen   the cards that are due today (see review.js), typed
import { icon } from './icons.js';
import {
  esc, speak, canSpeak, speakButton, wireSpeak, saveSoon, accentKeysHtml, wireAccentKeys, directionFieldset,
  studyBar, praise, comfort, playSound, soundsOn, setSounds, switchHtml,
} from './ui-common.js';
import {
  createLearnSession, startRound, nextQuestion, answerCurrent, isFinished, roundSummary, masteredCount, familiarCount, hintText,
} from './learn-engine.js';
import { checkAnswer, diffExpected, partIndex } from './answer.js';
import { loadSet } from './ui-set.js';
import { langLabel, cardsForMode, cleanSet, normalizeProgress } from './sets.js';
import { planLearned, dueCards, applyReview, nextDueDay, testStatus, daysText, formatDay } from './review.js';
import { memoGivesAway, usableMemo, MEMO_TOO_CLOSE } from './memo.js';

export { formatDay };

// What went wrong in a typed answer. Only the letters that differ are marked; when
// nothing was typed, or nothing matches at all, the right answer is shown plainly
// (a whole word in red looked like a punishment).
export function feedbackHtml(typed, expected, check, { title } = {}) {
  const target = check.closest || expected;
  const segs = diffExpected(typed, target);
  // Mark letters only when the answer was close (at least half of the letters right).
  const letters = segs.reduce((a, s) => a + [...s.text.replace(/\s/g, '')].length, 0);
  const okLetters = segs.filter(s => s.ok).reduce((a, s) => a + [...s.text.replace(/\s/g, '')].length, 0);
  const close = letters > 0 && okLetters / letters >= 0.5;
  const marked = typed.trim() && close;
  let diff = marked
    ? segs.map(s => (s.ok ? esc(s.text) : `<mark>${esc(s.text)}</mark>`)).join('')
    : esc(target);
  // Several right answers ("triling / schok"): show them all, but mark only the one
  // that was meant. The other answers were not wrong (owner, 2026-12-15).
  const whole = String(expected ?? '');
  const at = target !== whole ? partIndex(whole, target) : -1;
  if (at >= 0) diff = esc(whole.slice(0, at)) + diff + esc(whole.slice(at + target.length));
  // Letters typed too many ("trilling" for "triling") are marked in what you typed.
  const yours = marked
    ? diffExpected(target, typed).map(s => (s.ok ? esc(s.text) : `<mark>${esc(s.text)}</mark>`)).join('')
    : esc(typed);
  const head = check.accentOnly ? 'Bijna! Let op de accenten.' : check.caseOnly ? 'Bijna! Let op de hoofdletters.' : (title ?? 'Niet goed');
  return `<div class="feedback feedback--bad" role="alert">
    <div class="feedback__title">${esc(head)}</div>
    ${typed.trim() ? `<div class="yourAnswer small">Jij typte: <s>${yours}</s></div>` : '<div class="small">Je liet het open.</div>'}
    <div class="small" style="margin-top:6px">Goed antwoord:</div>
    <div class="diff">${diff}</div>
  </div>`;
}

const TITLES = { leren: 'Leren', typen: 'Typen', luisteren: 'Luisteren', herhalen: 'Herhalen' };

// An own ezelsbruggetje (card.memo) after a mistake, or a button to think of one.
// A memo that gives the answer away is not shown (owner, 2026-12-15).
export function memoHtml(card) {
  const memo = usableMemo(card);
  return memo
    ? `<div class="memo" id="memo">${icon('bulb', 16)} <span><span class="small muted">Jouw ezelsbruggetje:</span> ${esc(memo)}</span></div>`
    : `<div class="memo memo--add" id="memo"><button type="button" class="linkBtn" id="addMemo">${icon('bulb', 16)} Bedenk een ezelsbruggetje</button></div>`;
}

// all: "Alles herhalen" – after this set the next set with words to repeat follows.
export async function render(ctx, { id, typeOnly: typeOnlyRoute = false, listen = false, review = false, all = false }) {
  const { set, progress } = await loadSet(ctx, id);
  const mode = review ? 'herhalen' : listen ? 'luisteren' : typeOnlyRoute ? 'typen' : 'leren';
  const prefKey = `learnPrefs:${id}`;
  const prefs = JSON.parse(localStorage.getItem(prefKey) || '{}');
  const retypeOn = () => prefs.retype !== false; // standard: on
  let session = null;
  let continueHandler = null;
  let saveTimer = null;
  let hintedIds = new Set(); // review: a hint means "not right on the first try"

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
    if (!review) Object.assign(progress.stages, session.stage);
    saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress)).catch(() => {});
  };
  const saveSoonish = () => {
    pending = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 400);
  };

  // ---- Progress ------------------------------------------------------------------
  // A thick bar with a bubble that moves along: green = gekend, light green = bijna
  // (multiple choice right, still to type). After a mistake the bubble turns orange.
  const header = () => {
    const done = masteredCount(session), half = familiarCount(session), total = session.cards.length;
    const pct = n => (total ? (n / total) * 100 : 0);
    const text = review ? `${done}/${total} herhaald` : `${half ? `<b class="halfDot">${half} deels</b> · ` : ''}${done}/${total} bekend`;
    return `<div class="progress">
      <div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}" aria-label="${done} van ${total} ${review ? 'herhaald' : 'bekend'}${half ? `, ${half} deels` : ''}">
        <div class="bar bar--two"><span style="width:${pct(done)}%"></span><span class="bar__half" style="width:${pct(half)}%"></span></div>
        <span class="track__bubble" style="left:${pct(done)}%">${done}</span>
        <span class="track__end">${total}</span>
      </div>
      <span class="small muted progress__text" id="progressText">${text}</span></div>`;
  };
  const refreshHeader = (oops = false) => {
    const old = ctx.main.querySelector('.progress');
    if (!old) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = header();
    const neu = tmp.querySelector('.progress');
    if (oops) neu.classList.add('progress--oops');
    old.replaceWith(neu);
  };
  const bar = (settings = true) => studyBar(set, id, mode, { settings });

  // ---- Setup -------------------------------------------------------------------
  // auto: start right away with the saved settings when this way of practising was
  // used before on this set (the gear brings the settings back).
  const drawSetup = opts => {
    const auto = opts?.auto === true && ((prefs.started ?? []).includes(mode) || (all && review));
    setKeyHandler(null);
    flush();
    session = null;
    const hardCount = Object.keys(progress.hard).length;
    const dir = prefs.direction ?? 'term';
    const due = review ? dueCards(set, progress) : [];
    const intro = {
      leren: 'Eerst kies je uit vier antwoorden, daarna typ je het zelf. Wat fout gaat, komt terug.',
      typen: 'Je typt elk antwoord zelf. Het is alleen goed als het precies klopt, met accenten.',
      luisteren: 'Je hoort het woord en typt wat je hoort. Zet het geluid aan.',
      herhalen: 'Woorden die je al kende komen terug net voordat je ze zou vergeten. Zo blijven ze zitten.',
    }[mode];
    const test = review ? testStatus(set, progress) : null;
    let body;
    if (listen && !canSpeak()) {
      body = '<p>Deze browser kan niet voorlezen. Probeer Typen.</p>';
    } else if (review && !due.length) {
      const next = nextDueDay(set, progress);
      body = `<p><b>Niets te herhalen vandaag.</b></p>
        <p class="muted small">${next ? `De volgende woorden komen terug op ${esc(formatDay(next))}.` : 'Woorden die je in Leren of Typen goed typt, komen na een dag terug.'}</p>
        <a class="btn" href="#/set/${esc(id)}/leren">Naar Leren</a>`;
    } else {
      body = `
        ${review ? `<p><b>${due.length} ${due.length === 1 ? 'woord' : 'woorden'} om te herhalen vandaag.</b></p>` : ''}
        ${test ? `<p class="muted small">De toets is ${esc(daysText(test.daysLeft))}. Tot dan komen de woorden vaker terug.</p>` : ''}
        ${listen ? '' : directionFieldset(set, dir)}
        <div class="switches">
          ${review || listen || typeOnlyRoute ? '' : switchHtml('typeOnly', 'Meteen zelf typen (geen meerkeuze)', prefs.typeOnly)}
          ${mode === 'leren' ? switchHtml('warmup', 'Meerkeuze andersom: eerst herkennen, daarna zelf schrijven', prefs.warmup !== false) : ''}
          ${hardCount && !review ? switchHtml('onlyHard', `Alleen de ${hardCount} lastige kaarten`, false) : ''}
          ${switchHtml('retype', 'Na een fout het goede antwoord overtypen', retypeOn())}
          ${switchHtml('sounds', 'Geluidjes bij goed en fout', soundsOn())}
        </div>
        <div class="row" style="margin-top:16px">
          <button type="button" class="btn" id="start">Start</button>
          ${mode === 'leren' && masteredCount(createLearnSession(set.cards, { stages: progress.stages })) ? '<button type="button" class="btn btn--ghost" id="fresh">Opnieuw vanaf het begin</button>' : ''}
        </div>`;
    }
    ctx.main.innerHTML = `${bar(false)}
      <h1>${TITLES[mode]}</h1>
      <p class="muted">${esc(intro)}</p>
      <div class="panel">${body}</div>`;
    const begin = fresh => {
      const direction = listen ? 'term' : ctx.main.querySelector('input[name="dir"]:checked').value;
      const onlyHard = ctx.main.querySelector('#onlyHard')?.checked ?? false;
      const typeOnly = typeOnlyRoute || (ctx.main.querySelector('#typeOnly')?.checked ?? false);
      if (!listen) prefs.direction = direction;
      const warmup = mode === 'leren' && (ctx.main.querySelector('#warmup')?.checked ?? true);
      if (mode === 'leren') { prefs.typeOnly = typeOnly; prefs.warmup = warmup; }
      if (!(prefs.started ?? []).includes(mode)) prefs.started = [...(prefs.started ?? []), mode];
      prefs.retype = ctx.main.querySelector('#retype').checked;
      setSounds(ctx.main.querySelector('#sounds').checked);
      localStorage.setItem(prefKey, JSON.stringify(prefs));
      if (fresh) { for (const c of set.cards) delete progress.stages[c.id]; }
      const cards = review ? dueCards(set, progress) : cardsForMode(set, progress, onlyHard);
      session = createLearnSession(cards, { direction, typeOnly, warmup, stages: fresh || typeOnlyRoute ? {} : progress.stages });
      hintedIds = new Set();
      if (!session.cards.length) { ctx.main.querySelector('#start').insertAdjacentHTML('afterend', '<p class="error">Deze set heeft nog geen kaarten.</p>'); return; }
      if (isFinished(session)) return drawFinished();
      startRound(session);
      drawQuestion();
    };
    ctx.main.querySelector('#start')?.addEventListener('click', () => begin(false));
    ctx.main.querySelector('#fresh')?.addEventListener('click', () => begin(true));
    if (auto && ctx.main.querySelector('#start')) begin(false);
  };

  // ---- Questions ---------------------------------------------------------------
  const drawQuestion = () => {
    if (!alive) return;
    const q = nextQuestion(session);
    if (!q) return drawRoundEnd();
    const promptLang = q.answerSide === 'term' ? set.defLang : set.termLang;
    const answerLang = q.answerSide === 'term' ? set.termLang : set.defLang;
    const listening = listen && q.type !== 'self';
    const label = listening ? 'Luister en typ wat je hoort'
      : q.type === 'choice' ? 'Kies het goede antwoord' : q.type === 'self' ? 'Weet je het antwoord?' : `Typ het antwoord in het ${langLabel(answerLang)}`;
    const prompt = listening
      ? `<div class="question__prompt question__prompt--listen">
          <button type="button" class="listenBtn" id="replay" aria-label="Nog een keer luisteren">${icon('speaker', 34)}</button>
          <span class="muted small" lang="${esc(promptLang)}">Betekenis: ${esc(q.prompt)}</span></div>`
      : `<div class="question__prompt" lang="${esc(promptLang)}"><span>${esc(q.prompt)}</span>${speakButton(q.prompt, promptLang)}</div>`;
    ctx.main.innerHTML = `${bar()}${header()}
      <div class="question">
        <div class="question__label">${esc(label)}</div>
        ${prompt}
        <div id="answerArea"></div>
        <div id="feedback"></div>
      </div>
      <div class="nextBar" id="nextBar" hidden></div>`;
    wireSpeak(ctx.main);
    ctx.main.querySelector('#settingsBtn')?.addEventListener('click', drawSetup);
    if (listening) {
      const say = () => speak(q.answer, answerLang);
      ctx.main.querySelector('#replay').addEventListener('click', () => { say(); ctx.main.querySelector('#answer')?.focus(); });
      say();
    }
    const area = ctx.main.querySelector('#answerArea');
    if (q.type === 'choice') drawChoice(q, area);
    else if (q.type === 'self') drawSelf(q, area);
    else drawWritten(q, area, answerLang);
  };

  // A bar at the bottom of the screen with what happens next (like Quizlet).
  const showNext = ({ text = '', ready = true, label = 'Doorgaan' } = {}) => {
    const nb = ctx.main.querySelector('#nextBar');
    nb.hidden = false;
    nb.innerHTML = `<div class="nextBar__in"><span class="nextBar__text">${esc(text)}</span>
      <button type="button" class="btn" id="cont" ${ready ? '' : 'disabled'}>${esc(label)}</button></div>`;
    const cont = nb.querySelector('#cont');
    cont.addEventListener('click', drawQuestion);
    return cont;
  };

  const after = (q, correct, feedbackHtmlStr, { hinted = false } = {}) => {
    const before = session.stage[q.card.id];
    const stage = answerCurrent(session, correct, { hinted });
    if (hinted) hintedIds.add(q.card.id);
    // Typed right (gekend) for the first time: from now on it comes back to repeat.
    if (!review && stage === 2 && before < 2) planLearned(progress.review, [q.card.id]);
    saveSoonish();
    refreshHeader(!correct);
    playSound(correct ? 'good' : 'bad');
    const fb = ctx.main.querySelector('#feedback');
    if (correct) {
      const note = hinted ? 'Met een hint: deze komt nog een keer terug.'
        : q.type === 'choice' && stage < 2 ? 'Straks typ je dit woord zelf; dan telt hij als bekend.' : '';
      fb.innerHTML = `<div class="feedback feedback--ok" role="status"><div class="feedback__title">✓ ${esc(praise())}</div>${note ? `<div class="small">${esc(note)}</div>` : ''}</div>`;
      const t = setTimeout(drawQuestion, note ? 1500 : 900);
      setKeyHandler(e => { if (e.key === 'Enter') { clearTimeout(t); e.preventDefault(); drawQuestion(); } });
      return;
    }
    fb.innerHTML = feedbackHtmlStr ?? '';
    // The ezelsbruggetje comes last: overtypen and Doorgaan always come first.
    const addMemo = () => { fb.insertAdjacentHTML('beforeend', memoHtml(q.card)); wireMemo(q.card); };
    // Typed wrong: first type the right answer over (when switched on).
    if (q.type === 'written' && retypeOn()) { askRetype(q); addMemo(); return; }
    addMemo();
    const cont = showNext({ text: q.type === 'choice' ? comfort() : 'Deze komt straks terug.' });
    setKeyHandler(e => {
      if (e.target.closest?.('#memoForm')) return;
      if (e.key === 'Enter' || (q.type === 'choice' && /^[1-9]$/.test(e.key))) { e.preventDefault(); drawQuestion(); }
    });
    cont.focus({ preventScroll: true });
  };

  // Think of an own ezelsbruggetje: saved with the card in the set.
  // An ezelsbruggetje is optional: "Laat maar", Escape, an empty Bewaar or clicking
  // somewhere else with an empty field closes it again.
  const wireMemo = card => {
    const btn = ctx.main.querySelector('#addMemo');
    if (!btn) return;
    const backToPractice = () => ctx.main.querySelector('#retype:not(.input--ok), #cont:not([disabled])')?.focus({ preventScroll: true });
    btn.addEventListener('click', () => {
      const box = ctx.main.querySelector('#memo');
      box.innerHTML = `<form id="memoForm" class="memoForm" autocomplete="off">
        <label for="memoInput" class="small">Jouw ezelsbruggetje, of het antwoord in je eigen woorden (mag leeg)</label>
        <div class="row" style="flex-wrap:nowrap">
          <input class="input" id="memoInput" maxlength="200" placeholder="Bijv. le chou: 'sjoe', een kool die niest">
          <button type="submit" class="btn btn--soft btn--small">Bewaar</button>
          <button type="button" class="linkBtn" id="memoCancel">Laat maar</button>
        </div>
        <div class="error small" id="memoMsg" role="alert" hidden></div></form>`;
      const form = box.querySelector('#memoForm');
      const input = form.querySelector('#memoInput');
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        const fresh = document.createElement('div');
        fresh.innerHTML = memoHtml(card);
        box.replaceWith(fresh.firstElementChild);
        wireMemo(card);
      };
      input.focus();
      input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); backToPractice(); } });
      form.querySelector('#memoCancel').addEventListener('click', () => { close(); backToPractice(); });
      // Clicked somewhere else without typing anything: close quietly.
      form.addEventListener('focusout', () => setTimeout(() => {
        if (!closed && !form.contains(document.activeElement) && !input.value.trim()) close();
      }, 0));
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) { close(); backToPractice(); return; }
        if (memoGivesAway(text, card)) {
          const msg = form.querySelector('#memoMsg');
          msg.textContent = MEMO_TOO_CLOSE;
          msg.hidden = false;
          input.focus();
          return;
        }
        closed = true;
        const target = set.cards.find(c => c.id === card.id);
        if (target) target.memo = text;
        card.memo = text;
        box.outerHTML = memoHtml(card);
        backToPractice();
        try { await saveSoon(ctx.store.saveSet(ctx.user.uid, cleanSet(set).set)); } catch { /* the toast of saveSoon tells */ }
      });
    });
  };

  const askRetype = q => {
    const answerLang = q.answerSide === 'term' ? set.termLang : set.defLang;
    const fb = ctx.main.querySelector('#feedback');
    fb.insertAdjacentHTML('beforeend', `<form class="retype" id="retypeForm" autocomplete="off">
      <label for="retype">Typ het goede antwoord over</label>
      <input class="input answerInput" id="retype" lang="${esc(answerLang)}" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false">
      <div class="accentInline" id="retypeKeys">${accentKeysHtml(answerLang)}</div>
      <div class="small retype__msg" id="retypeMsg" aria-live="polite"></div>
    </form>`);
    const input = fb.querySelector('#retype');
    wireAccentKeys(fb.querySelector('#retypeKeys'), () => input);
    const cont = showNext({ text: 'Typ eerst het goede antwoord over.', ready: false });
    setKeyHandler(null);
    let ok = false;
    const test = () => checkAnswer(input.value, q.answer, { caseSensitive: set.caseSensitive }).correct;
    input.addEventListener('input', () => {
      ok = test();
      cont.disabled = !ok;
      input.classList.toggle('input--ok', ok);
      ctx.main.querySelector('.nextBar__text').textContent = ok ? 'Goed overgetypt!' : 'Typ eerst het goede antwoord over.';
    });
    fb.querySelector('#retypeForm').addEventListener('submit', e => {
      e.preventDefault();
      if (test()) { drawQuestion(); return; }
      const msg = fb.querySelector('#retypeMsg');
      msg.textContent = 'Nog niet precies hetzelfde. Kijk naar de letters hierboven.';
      input.classList.remove('shake'); void input.offsetWidth; input.classList.add('shake');
    });
    input.focus({ preventScroll: true });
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
      buttons.find(b => q.choices[+b.dataset.i] === q.answer)?.classList.add('right', correct ? 'x' : 'shouldBe');
      buttons.forEach(b => { if (!b.classList.contains('right') && !b.classList.contains('wrong')) b.classList.add('dim'); });
      after(q, correct, '');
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
        <div class="hint" id="hint" hidden aria-live="polite"></div>
        <div class="row" style="margin-top:12px;justify-content:space-between">
          <div class="row" style="gap:4px">
            <button type="button" class="btn btn--soft btn--small" id="hintBtn">${icon('bulb', 16)} Hint</button>
            <button type="button" class="linkBtn" id="dontKnow">Weet ik niet</button>
          </div>
          <button type="submit" class="btn">Controleer</button>
        </div>
      </form>`;
    const input = area.querySelector('#answer');
    wireAccentKeys(area.querySelector('#keys'), () => input);
    setKeyHandler(null);
    let hintLevel = 0;
    const answerLetters = Math.max(...String(q.answer).split(/\s+/).map(w => [...w].length));
    area.querySelector('#hintBtn').addEventListener('click', () => {
      hintLevel++;
      const h = area.querySelector('#hint');
      h.hidden = false;
      h.innerHTML = `<span class="small muted">Hint:</span> <span class="hint__text" lang="${esc(answerLang)}">${esc(hintText(q.answer, hintLevel))}</span>${usableMemo(q.card) ? `<div class="small">${icon('bulb', 14)} ${esc(usableMemo(q.card))}</div>` : ''}`;
      if (hintLevel >= answerLetters - 1) area.querySelector('#hintBtn').disabled = true;
      input.focus();
    });
    const submit = typed => {
      input.disabled = true;
      area.querySelectorAll('button').forEach(b => { b.disabled = true; });
      const check = checkAnswer(typed, q.answer, { caseSensitive: set.caseSensitive });
      after(q, check.correct, feedbackHtml(typed, q.answer, check, { title: typed.trim() ? comfort() : 'Geen probleem, zo leer je hem.' }), { hinted: hintLevel > 0 });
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
  const finishReviewRound = () => {
    if (!review) return;
    for (const c of session.roundCards) {
      if (session.stage[c.id] < 2) continue; // not done yet: stays due
      // Right on the first try = good; right with a hint = hard; wrong first = again.
      const grade = session.roundWrong.has(c.id) ? 'again' : hintedIds.has(c.id) ? 'hard' : 'good';
      progress.review[c.id] = applyReview(progress.review[c.id], grade);
    }
    saveSoonish();
  };

  const drawRoundEnd = () => {
    finishReviewRound();
    if (isFinished(session)) return drawFinished();
    const s = roundSummary(session);
    const pct = Math.round((s.mastered / s.total) * 100);
    const pctHalf = (s.familiar / s.total) * 100;
    // Only recognised (multiple choice), nothing typed yet: say what comes next.
    const typedNone = !review && session.roundCards.every(c => session.stage[c.id] < 2);
    const title = typedNone && !s.wrong ? 'Goed gekozen! Volgende ronde typ je ze zelf.'
      : !s.wrong ? 'Geweldig, alles in één keer goed!' : s.wrong <= 2 ? 'Goed bezig, je gaat vooruit!' : 'Lekker geoefend, de lastige komen terug.';
    const mark = c => (session.stage[c.id] >= 2
      ? `<span class="okDot" title="Bekend">${icon('check', 18)}</span>`
      : session.stage[c.id] === 1 && !review
        ? `<span class="halfDot halfDot--icon" title="Deels: straks zelf typen">${icon('eye', 18)}</span>`
        : `<span class="againDot" title="Komt terug">${icon('repeat', 18)}</span>`);
    ctx.main.innerHTML = `${bar()}
      <div class="panel result">
        <p class="eyebrow">Ronde ${s.round} klaar</p>
        <h1>${esc(title)}</h1>
        <div class="totalProgress"><div class="row" style="justify-content:space-between"><span class="small"><b>Totale voortgang</b></span><span class="small"><b>${pct}%</b> · ${s.mastered} van ${s.total} ${review ? 'herhaald' : 'bekend'}${s.familiar && !review ? ` · <b class="halfDot">${s.familiar} deels</b>` : ''}</span></div>
          <div class="bar bar--big bar--two"><span style="width:${pct}%"></span>${review ? '' : `<span class="bar__half" style="width:${pctHalf}%"></span>`}</div>
          ${review ? '' : `<p class="small muted legend">${icon('eye', 14)} <b>Deels</b> = goed gekozen bij meerkeuze. ${icon('check', 14)} <b>Bekend</b> = zelf goed getypt. Een woord telt pas als bekend als je het zelf typt.</p>`}</div>
        <h2 class="small muted" style="text-align:left;margin:18px 0 8px">Woorden van deze ronde</h2>
        <ul class="termList" style="text-align:left;margin:0 0 16px">${session.roundCards.map(c => `<li class="termRow">
          <div class="termRow__t">${mark(c)} ${esc(c.term)}</div>
          <div class="termRow__d">${esc(c.def)}</div>
          <div class="termRow__actions row" style="flex-wrap:nowrap;gap:0">${speakButton(c.term, set.termLang)}${starButton(c.id)}</div></li>`).join('')}</ul>
        ${s.wrong ? `<p class="effort small">${s.wrong === 1 ? 'Eén woord wist je nog niet' : `${s.wrong} woorden wist je nog niet`}. Geeft niks: juist de woorden waar je moeite voor doet, blijven beter hangen.</p>` : ''}
        <button type="button" class="btn" id="nextRound">Volgende ronde</button>
        <p class="kbdHint">Enter = volgende ronde</p>
      </div>`;
    ctx.main.querySelector('#settingsBtn')?.addEventListener('click', drawSetup);
    wireStars();
    const go = () => { startRound(session); drawQuestion(); };
    ctx.main.querySelector('#nextRound').addEventListener('click', go);
    setKeyHandler(e => { if (e.key === 'Enter' && !e.target.closest('button[data-hard]')) { e.preventDefault(); go(); } });
  };

  const starButton = cid => `<button type="button" class="iconBtn ${progress.hard[cid] ? 'on' : ''}" data-hard="${esc(cid)}" aria-pressed="${progress.hard[cid] ? 'true' : 'false'}" title="Lastig: apart oefenen" aria-label="Markeer als lastig">${progress.hard[cid] ? '★' : '☆'}</button>`;
  const wireStars = () => {
    ctx.main.querySelectorAll('[data-hard]').forEach(b => b.addEventListener('click', () => {
      const cid = b.dataset.hard;
      if (progress.hard[cid]) delete progress.hard[cid]; else progress.hard[cid] = true;
      b.classList.toggle('on', Boolean(progress.hard[cid]));
      b.textContent = progress.hard[cid] ? '★' : '☆';
      b.setAttribute('aria-pressed', progress.hard[cid] ? 'true' : 'false');
      saveSoonish();
    }));
  };

  const drawFinished = async () => {
    setKeyHandler(null);
    flush();
    if (review) {
      const next = nextDueDay(set, progress);
      ctx.main.innerHTML = `${bar(false)}
        <div class="panel result">
          <p class="bigIcon bigIcon--ok">${icon('calendar', 48)}</p>
          <h1>Klaar met herhalen voor vandaag!</h1>
          <p class="muted">${next ? `De volgende woorden komen terug op ${esc(formatDay(next))}.` : ''}</p>
          <div class="row" style="justify-content:center;margin-top:16px" id="finishedActions"><a class="btn ${all ? 'btn--ghost' : ''}" href="#/set/${esc(id)}">Terug naar de set</a></div>
        </div>`;
      if (all) {
        // "Alles herhalen": on to the next set with words for today.
        const nextSet = await nextSetToReview(ctx, id).catch(() => null);
        if (!alive) return;
        const actions = ctx.main.querySelector('#finishedActions');
        if (nextSet) {
          actions.insertAdjacentHTML('afterbegin', `<a class="btn" id="nextSet" href="#/set/${esc(nextSet.set.id)}/herhalen/alles">Verder: ${esc(nextSet.set.title)} (${nextSet.due})</a>`);
          ctx.main.querySelector('#nextSet').focus({ preventScroll: true });
        } else {
          ctx.main.querySelector('h1').textContent = 'Alles herhaald voor vandaag!';
          actions.insertAdjacentHTML('afterbegin', '<a class="btn" href="#/">Naar mijn sets</a>');
        }
      }
      return;
    }
    ctx.main.innerHTML = `${bar(false)}
      <div class="panel result">
        <p class="bigIcon bigIcon--ok">${icon('trophy', 48)}</p>
        <h1>Je kent ze allemaal!</h1>
        <p class="muted">Alle ${session.cards.length} kaarten heb je goed getypt. Morgen komen ze terug bij Herhalen.</p>
        <p class="effort small">Even herhalen op een paar verschillende dagen werkt veel beter dan alles in één keer. Dan ken je ze bij de toets nog steeds.</p>
        <div class="row" style="justify-content:center;margin-top:16px">
          <a class="btn" href="#/set/${esc(id)}/toets">Maak de toets</a>
          <button type="button" class="btn btn--ghost" id="again">Nog een keer ${mode === 'leren' ? 'leren' : mode}</button>
        </div>
      </div>`;
    ctx.main.querySelector('#again').addEventListener('click', () => {
      if (mode === 'leren') {
        for (const c of session.cards) delete progress.stages[c.id];
        saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress)).catch(() => {});
      }
      drawSetup();
    });
  };

  drawSetup({ auto: true });
  return () => { alive = false; setKeyHandler(null); flush(); };
}

// For "Alles herhalen": the set with words to repeat today that comes first. A set
// with a test soon goes first; then the set with the most words. except: the set
// that was just done.
export async function nextSetToReview(ctx, except = null) {
  const uid = ctx.user.uid;
  const sets = (await ctx.store.listSets(uid)).filter(s => s.id !== except);
  const progress = await Promise.all(sets.map(s => ctx.store.getProgress(uid, s.id).catch(() => null)));
  const list = sets.map((set, i) => {
    const p = normalizeProgress(progress[i], set);
    return { set, due: dueCards(set, p).length, test: testStatus(set, p)?.daysLeft ?? Infinity };
  }).filter(x => x.due > 0);
  list.sort((a, b) => a.test - b.test || b.due - a.due);
  return list[0] ?? null;
}

