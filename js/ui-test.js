// Toets: all questions on one page, hand in, a mark (cijfer) and what went wrong.
import { icon } from './icons.js';
import { esc, saveSoon, toast, directionFieldset } from './ui-common.js';
import { buildTest, gradeTest, formatMark } from './test-engine.js';
import { loadSet } from './ui-set.js';
import { langLabel, cardsForMode } from './sets.js';
import { feedbackHtml } from './ui-learn.js';

export async function render(ctx, { id }) {
  const { set, progress } = await loadSet(ctx, id);
  const prefKey = `testPrefs:${id}`;
  const prefs = { count: 20, types: ['written', 'choice'], direction: 'term', ...JSON.parse(localStorage.getItem(prefKey) || '{}') };
  let questions = [];
  let onlyCards = null; // after a test: practise only the wrong ones

  const drawSetup = () => {
    const pool = onlyCards ?? set.cards;
    const hardCount = Object.keys(progress.hard).length;
    ctx.main.innerHTML = `
      <a class="linkBtn" href="#/set/${esc(id)}">← ${esc(set.title)}</a>
      <h1>Toets</h1>
      <form class="panel" id="setup">
        <div class="field">
          <label for="count">Aantal vragen (max ${pool.length})</label>
          <input class="input" id="count" type="number" min="1" max="${pool.length}" value="${Math.min(prefs.count, pool.length)}" inputmode="numeric">
        </div>
        <fieldset style="border:0;padding:0;margin:0 0 8px">
          <legend style="font-weight:700;margin-bottom:6px">Soort vragen</legend>
          <label class="check"><input type="checkbox" name="type" value="written" ${prefs.types.includes('written') ? 'checked' : ''}> Zelf typen</label>
          <label class="check"><input type="checkbox" name="type" value="choice" ${prefs.types.includes('choice') ? 'checked' : ''}> Meerkeuze</label>
          <label class="check"><input type="checkbox" name="type" value="truefalse" ${prefs.types.includes('truefalse') ? 'checked' : ''}> Waar of niet waar</label>
        </fieldset>
        ${directionFieldset(set, prefs.direction)}
        ${!onlyCards && hardCount ? `<label class="check"><input type="checkbox" id="onlyHard"> Alleen de ${hardCount} lastige kaarten</label>` : ''}
        ${onlyCards ? `<p class="muted small">Alleen de ${onlyCards.length} woorden die fout gingen.</p>` : ''}
        <button class="btn" type="submit" style="margin-top:8px">Start de toets</button>
      </form>`;
    ctx.main.querySelector('#setup').addEventListener('submit', e => {
      e.preventDefault();
      const f = e.currentTarget;
      const types = [...f.querySelectorAll('input[name="type"]:checked')].map(i => i.value);
      if (!types.length) { toast('Kies minstens één soort vraag.', { bad: true }); return; }
      prefs.count = Math.max(1, Number(f.count.value) || 20);
      prefs.types = types;
      prefs.direction = f.querySelector('input[name="dir"]:checked').value;
      localStorage.setItem(prefKey, JSON.stringify(prefs));
      const cards = onlyCards ?? cardsForMode(set, progress, f.querySelector('#onlyHard')?.checked);
      questions = buildTest(cards, prefs);
      if (!questions.length) { toast('Deze set heeft nog geen kaarten.', { bad: true }); return; }
      drawTest();
    });
  };

  const langOf = side => (side === 'term' ? set.termLang : set.defLang);

  const drawTest = () => {
    window.scrollTo(0, 0);
    ctx.main.innerHTML = `
      <a class="linkBtn" href="#/set/${esc(id)}">← ${esc(set.title)}</a>
      <h1>Toets <span class="muted small">${questions.length} vragen</span></h1>
      <form id="testForm" novalidate>
        <ol class="qList">${questions.map(questionHtml).join('')}</ol>
        <div class="stickyActions"><button class="btn" type="submit">Inleveren</button></div>
      </form>`;
    // Choice buttons behave like radio buttons.
    ctx.main.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      const li = b.closest('li');
      li.querySelectorAll('[data-pick]').forEach(x => { x.classList.remove('picked'); x.setAttribute('aria-pressed', 'false'); });
      b.classList.add('picked');
      b.setAttribute('aria-pressed', 'true');
      li.dataset.value = b.dataset.pick;
    }));
    // Enter in a typed answer goes to the next question instead of handing in.
    ctx.main.querySelector('#testForm').addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.matches('input')) return;
      e.preventDefault();
      const inputs = [...ctx.main.querySelectorAll('.qList input')];
      const next = inputs[inputs.indexOf(e.target) + 1];
      if (next) next.focus(); else e.target.blur();
    });
    ctx.main.querySelector('#testForm').addEventListener('submit', e => {
      e.preventDefault();
      const answers = {};
      for (const q of questions) {
        const li = ctx.main.querySelector(`li[data-n="${q.n}"]`);
        if (q.type === 'written') answers[q.n] = li.querySelector('input').value;
        else if (q.type === 'choice') answers[q.n] = li.dataset.value !== undefined ? q.choices[+li.dataset.value] : undefined;
        else if (q.type === 'truefalse') answers[q.n] = li.dataset.value === undefined ? undefined : li.dataset.value === 'true';
      }
      const open = questions.filter(q => answers[q.n] === undefined || answers[q.n] === '').length;
      const btn = e.submitter ?? ctx.main.querySelector('#testForm [type="submit"]');
      if (open && !btn.dataset.sure) {
        btn.dataset.sure = '1';
        btn.textContent = `${open} ${open === 1 ? 'vraag' : 'vragen'} nog open. Toch inleveren?`;
        btn.classList.add('btn--bad');
        return;
      }
      drawResult(gradeTest(questions, answers, { caseSensitive: set.caseSensitive }));
    });
  };

  const questionHtml = q => {
    const promptLang = q.answerSide === 'term' ? set.defLang : set.termLang;
    const answerLang = langOf(q.answerSide);
    let body = '';
    if (q.type === 'written') {
      body = `<label class="sr" for="a${q.n}">Antwoord ${q.n}</label>
        <input class="input answerInput" id="a${q.n}" lang="${esc(answerLang)}" data-lang="${esc(answerLang)}" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="Typ in het ${esc(langLabel(answerLang))}">
`;
    } else if (q.type === 'choice') {
      body = `<div class="choices">${q.choices.map((c, i) => `<button type="button" class="choice" data-pick="${i}" aria-pressed="false" lang="${esc(answerLang)}"><span class="choice__key">${'ABCD'[i]}</span><span>${esc(c)}</span></button>`).join('')}</div>`;
    } else {
      body = `<div class="small muted">Klopt deze vertaling?</div>
        <div style="font-size:1.2rem;font-weight:600;margin:6px 0 10px" lang="${esc(answerLang)}">${esc(q.shown)}</div>
        <div class="tf"><button type="button" class="choice" data-pick="true" aria-pressed="false">✓ Waar</button><button type="button" class="choice" data-pick="false" aria-pressed="false">✗ Niet waar</button></div>`;
    }
    return `<li data-n="${q.n}"><div class="question">
      <div class="question__prompt" lang="${esc(promptLang)}"><span><span class="qNum">${q.n}.</span>${esc(q.prompt)}</span></div>
      ${body}
    </div></li>`;
  };

  const drawResult = async (graded) => {
    window.scrollTo(0, 0);
    const wrong = graded.results.filter(r => !r.correct);
    progress.lastTest = { mark: graded.mark, right: graded.right, total: graded.total, at: Date.now() };
    for (const r of wrong) progress.hard[r.q.card.id] = true;
    saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress)).catch(() => {});
    const emoji = `<span class="bigIcon ${graded.mark >= 5.5 ? 'bigIcon--ok' : ''}">${icon(graded.mark >= 5.5 ? 'trophy' : 'repeat', 44)}</span>`;
    ctx.main.innerHTML = `
      <a class="linkBtn" href="#/set/${esc(id)}">← ${esc(set.title)}</a>
      <div class="panel result">
        <p style="font-size:2.5rem;margin:0">${emoji}</p>
        <div class="big" aria-label="Cijfer">${esc(formatMark(graded.mark))}</div>
        <p class="muted">${graded.right} van ${graded.total} goed</p>
        <div class="row" style="justify-content:center;margin-top:12px">
          ${wrong.length ? `<button type="button" class="btn" id="retryWrong">Oefen de ${wrong.length} foute</button>` : ''}
          <button type="button" class="btn btn--ghost" id="newTest">Nieuwe toets</button>
        </div>
      </div>
      <div class="row" style="margin-top:20px">
        <h2 class="grow" style="margin:0">Alle vragen</h2>
        ${wrong.length && wrong.length < graded.total ? '<label class="check small"><input type="checkbox" id="onlyWrong"> Alleen de foute</label>' : ''}
      </div>
      <ol class="qList" id="resultList">${graded.results.map(r => resultHtml(r)).join('')}</ol>
      ${wrong.length ? '<p class="muted small">Foute woorden zijn gemarkeerd als lastig (★), zodat je ze apart kunt oefenen.</p>' : ''}`;
    ctx.main.querySelector('#retryWrong')?.addEventListener('click', () => { onlyCards = wrong.map(r => r.q.card); drawSetup(); });
    ctx.main.querySelector('#newTest').addEventListener('click', () => { onlyCards = null; drawSetup(); });
    ctx.main.querySelector('#onlyWrong')?.addEventListener('change', e => {
      ctx.main.querySelectorAll('#resultList > li.isRight').forEach(li => { li.hidden = e.target.checked; });
    });
  };

  // One question in the result: green with ✓ when right, red with ✗ when wrong.
  const resultHtml = ({ q, given, correct, check }) => {
    const box = (ok, inner) => `<div class="feedback ${ok ? 'feedback--ok' : 'feedback--bad'}">${inner}</div>`;
    const title = ok => `<div class="feedback__title">${ok ? '✓ Goed' : '✗ Niet goed'}</div>`;
    let detail;
    if (q.type === 'written') {
      detail = correct
        ? box(true, `${title(true)}<div class="small">Jij typte: <b>${esc(given)}</b></div>`)
        : feedbackHtml(given ?? '', q.answer, check);
    } else if (q.type === 'choice') {
      detail = correct
        ? box(true, `${title(true)}<div class="small">Jij koos: <b>${esc(given)}</b></div>`)
        : box(false, `${title(false)}<div class="small">${given === undefined ? 'Niet ingevuld.' : `Jij koos: <s>${esc(given)}</s>`}</div><div class="small">Goed antwoord: <b>${esc(q.answer)}</b></div>`);
    } else {
      const said = given === undefined ? 'niets ingevuld' : given ? '"Waar"' : '"Niet waar"';
      const truth = q.truth
        ? `"${esc(q.shown)}" is de goede vertaling, dus het antwoord was <b>Waar</b>.`
        : `"${esc(q.shown)}" is niet de goede vertaling (dat is <b>${esc(q.answer)}</b>), dus het antwoord was <b>Niet waar</b>.`;
      detail = box(correct, `${title(correct)}<div class="small">Jij zei: ${said}.</div><div class="small">${truth}</div>`);
    }
    return `<li class="${correct ? 'isRight' : 'isWrong'}"><div class="question"><div class="question__prompt"><span><span class="qNum">${q.n}.</span>${esc(q.prompt)}</span></div>${detail}</div></li>`;
  };

  drawSetup();
}
