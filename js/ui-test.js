// Toets: every question on its own card ("3 van 10"), hand in, a mark (cijfer),
// the time it took and what went wrong.
import { esc, saveSoon, toast, directionFieldset, studyBar, switchHtml, ringHtml, formatDuration, playSound, soundsOn, setSounds } from './ui-common.js';
import { buildTest, gradeTest, formatMark } from './test-engine.js';
import { loadSet } from './ui-set.js';
import { langLabel, cardsForMode } from './sets.js';
import { feedbackHtml } from './ui-learn.js';

const TYPE_LABELS = [
  ['written', 'Zelf typen'],
  ['choice', 'Meerkeuze'],
  ['truefalse', 'Waar of niet waar'],
  ['match', 'Koppelen'],
];

export async function render(ctx, { id }) {
  const { set, progress } = await loadSet(ctx, id);
  const prefKey = `testPrefs:${id}`;
  const prefs = { count: 20, types: ['written', 'choice'], direction: 'term', ...JSON.parse(localStorage.getItem(prefKey) || '{}') };
  let questions = [];
  let onlyCards = null; // after a test: practise only the wrong ones
  let startedAt = 0;

  // auto: start right away with the saved settings when a test was made on this set before.
  const drawSetup = opts => {
    const auto = opts?.auto === true && localStorage.getItem(prefKey) !== null;
    const pool = onlyCards ?? set.cards;
    const hardCount = Object.keys(progress.hard).length;
    ctx.main.innerHTML = `${studyBar(set, id, 'toets')}
      <h1>Toets</h1>
      <form class="panel" id="setup">
        <div class="field">
          <label for="count">Aantal vragen (max ${pool.length})</label>
          <input class="input input--num" id="count" type="number" min="1" max="${pool.length}" value="${Math.min(prefs.count, pool.length)}" inputmode="numeric">
        </div>
        <fieldset class="switches">
          <legend>Soort vragen</legend>
          ${TYPE_LABELS.map(([v, label]) => `<label class="switch"><input type="checkbox" role="switch" name="type" value="${v}" ${prefs.types.includes(v) ? 'checked' : ''}><span class="switch__track" aria-hidden="true"></span><span class="switch__label">${label}</span></label>`).join('')}
        </fieldset>
        ${directionFieldset(set, prefs.direction)}
        <div class="switches">
          ${!onlyCards && hardCount ? switchHtml('onlyHard', `Alleen de ${hardCount} lastige kaarten`, false) : ''}
          ${switchHtml('sounds', 'Geluidjes bij de uitslag', soundsOn())}
        </div>
        ${onlyCards ? `<p class="muted small">Alleen de ${onlyCards.length} woorden die fout gingen.</p>` : ''}
        <button class="btn" type="submit" style="margin-top:12px">Start de toets</button>
      </form>`;
    ctx.main.querySelector('#setup').addEventListener('submit', e => {
      e.preventDefault();
      const f = e.currentTarget;
      const types = [...f.querySelectorAll('input[name="type"]:checked')].map(i => i.value);
      if (!types.length) { toast('Kies minstens één soort vraag.', { bad: true }); return; }
      prefs.count = Math.max(1, Number(f.count.value) || 20);
      prefs.types = types;
      prefs.direction = f.querySelector('input[name="dir"]:checked').value;
      setSounds(f.querySelector('#sounds').checked);
      localStorage.setItem(prefKey, JSON.stringify(prefs));
      const cards = onlyCards ?? cardsForMode(set, progress, f.querySelector('#onlyHard')?.checked);
      questions = buildTest(cards, prefs);
      if (!questions.length) { toast('Deze set heeft nog geen kaarten.', { bad: true }); return; }
      drawTest();
    });
    if (auto) ctx.main.querySelector('#setup').requestSubmit();
  };

  const langOf = side => (side === 'term' ? set.termLang : set.defLang);
  const totalPoints = () => questions.reduce((a, q) => a + (q.points ?? 1), 0);
  const numLabel = q => (q.type === 'match' ? `${q.n}–${q.last} van ${totalPoints()}` : `${q.n} van ${totalPoints()}`);

  const drawTest = () => {
    window.scrollTo(0, 0);
    startedAt = Date.now();
    ctx.main.innerHTML = `${studyBar(set, id, 'toets', { settings: true, extra: ` <span class="studyBar__count" id="answered">0 / ${totalPoints()}</span>` })}
      <div class="bar bar--thin testBar" aria-hidden="true"><span id="answeredBar" style="width:0%"></span></div>
      <form id="testForm" novalidate>
        <ol class="qList">${questions.map(questionHtml).join('')}</ol>
        <div class="testEnd panel">
          <p><b>Klaar? Lever je toets in.</b></p>
          <button class="btn" type="submit">Inleveren</button>
        </div>
      </form>`;
    const form = ctx.main.querySelector('#testForm');
    ctx.main.querySelector('#settingsBtn').addEventListener('click', drawSetup);
    // Go to the next question: scroll it into view and put the cursor in it.
    const goNext = li => {
      const next = li.nextElementSibling ?? form.querySelector('.testEnd');
      next.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      const field = next.querySelector('input, select');
      if (field && !('ontouchstart' in window)) setTimeout(() => field.focus({ preventScroll: true }), 300);
    };
    // Choice buttons behave like radio buttons; after a pick the next question comes.
    ctx.main.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      const li = b.closest('li');
      const first = li.dataset.value === undefined;
      li.querySelectorAll('[data-pick]').forEach(x => { x.classList.remove('picked'); x.setAttribute('aria-pressed', 'false'); });
      b.classList.add('picked');
      b.setAttribute('aria-pressed', 'true');
      li.dataset.value = b.dataset.pick;
      updateCount();
      if (first) setTimeout(() => goNext(li), 250);
    }));
    form.addEventListener('input', updateCount);
    form.addEventListener('change', e => {
      updateCount();
      const li = e.target.closest('li');
      if (e.target.matches('select') && li && [...li.querySelectorAll('select')].every(s => s.value)) goNext(li);
    });
    // Enter in a typed answer goes to the next question instead of handing in.
    form.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.matches('input')) return;
      e.preventDefault();
      const inputs = [...ctx.main.querySelectorAll('.qList input')];
      const next = inputs[inputs.indexOf(e.target) + 1];
      if (next) { next.focus({ preventScroll: true }); next.closest('li').scrollIntoView({ block: 'center' }); } else { e.target.blur(); goNext(e.target.closest('li')); }
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const answers = collect();
      const open = totalPoints() - answeredCount(answers);
      const btn = e.submitter ?? form.querySelector('[type="submit"]');
      if (open && !btn.dataset.sure) {
        btn.dataset.sure = '1';
        btn.textContent = `${open} ${open === 1 ? 'vraag' : 'vragen'} nog open. Toch inleveren?`;
        btn.classList.add('btn--bad');
        return;
      }
      drawResult(gradeTest(questions, answers, { caseSensitive: set.caseSensitive }), Date.now() - startedAt);
    });
  };

  const collect = () => {
    const answers = {};
    for (const q of questions) {
      const li = ctx.main.querySelector(`li[data-n="${q.n}"]`);
      if (q.type === 'written') answers[q.n] = li.querySelector('input').value;
      else if (q.type === 'choice') answers[q.n] = li.dataset.value !== undefined ? q.choices[+li.dataset.value] : undefined;
      else if (q.type === 'truefalse') answers[q.n] = li.dataset.value === undefined ? undefined : li.dataset.value === 'true';
      else if (q.type === 'match') answers[q.n] = [...li.querySelectorAll('select')].map(s => (s.value === '' ? undefined : q.options[+s.value]));
    }
    return answers;
  };
  const answeredCount = answers => questions.reduce((a, q) => {
    const v = answers[q.n];
    if (q.type === 'match') return a + (v ?? []).filter(x => x !== undefined).length;
    return a + (v === undefined || v === '' ? 0 : 1);
  }, 0);
  const updateCount = () => {
    const n = answeredCount(collect()), total = totalPoints();
    const el = ctx.main.querySelector('#answered');
    if (el) el.textContent = `${n} / ${total}`;
    const b = ctx.main.querySelector('#answeredBar');
    if (b) b.style.width = `${(n / total) * 100}%`;
  };

  const questionHtml = q => {
    const answerLang = langOf(q.answerSide);
    if (q.type === 'match') {
      const promptLang = q.answerSide === 'term' ? set.defLang : set.termLang;
      return `<li data-n="${q.n}"><div class="question">
        <div class="question__label"><span>Koppelen: kies bij elk woord het goede antwoord</span><span class="qCount">${esc(numLabel(q))}</span></div>
        <div class="matchList">${q.items.map((it, i) => `<div class="matchRow">
          <label class="matchRow__prompt" for="m${q.n}_${i}" lang="${esc(promptLang)}">${esc(it.prompt)}</label>
          <select class="input matchRow__select" id="m${q.n}_${i}" lang="${esc(answerLang)}"><option value="">Kies…</option>${q.options.map((o, k) => `<option value="${k}">${esc(o)}</option>`).join('')}</select>
        </div>`).join('')}</div>
      </div></li>`;
    }
    const promptLang = q.answerSide === 'term' ? set.defLang : set.termLang;
    let body = '';
    if (q.type === 'written') {
      body = `<label class="sr" for="a${q.n}">Antwoord ${q.n}</label>
        <input class="input answerInput" id="a${q.n}" lang="${esc(answerLang)}" data-lang="${esc(answerLang)}" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" placeholder="Typ in het ${esc(langLabel(answerLang))}">
`;
    } else if (q.type === 'choice') {
      body = `<div class="choices">${q.choices.map((c, i) => `<button type="button" class="choice" data-pick="${i}" aria-pressed="false" lang="${esc(answerLang)}"><span class="choice__key">${'ABCD'[i]}</span><span>${esc(c)}</span></button>`).join('')}</div>`;
    } else {
      body = `<div class="small muted">Klopt deze vertaling?</div>
        <div class="tfShown" lang="${esc(answerLang)}">${esc(q.shown)}</div>
        <div class="tf"><button type="button" class="choice" data-pick="true" aria-pressed="false">✓ Waar</button><button type="button" class="choice" data-pick="false" aria-pressed="false">✗ Niet waar</button></div>`;
    }
    const label = q.type === 'written' ? `Typ in het ${langLabel(answerLang)}` : q.type === 'choice' ? 'Kies het goede antwoord' : 'Waar of niet waar';
    return `<li data-n="${q.n}"><div class="question">
      <div class="question__label"><span>${esc(label)}</span><span class="qCount">${esc(numLabel(q))}</span></div>
      <div class="question__prompt" lang="${esc(promptLang)}"><span>${esc(q.prompt)}</span></div>
      ${body}
    </div></li>`;
  };

  const drawResult = async (graded, ms) => {
    window.scrollTo(0, 0);
    const wrong = graded.results.filter(r => !r.correct);
    const wrongCards = wrong.flatMap(r => (r.q.type === 'match' ? r.q.items.filter((_, i) => !r.itemsOk[i]).map(it => it.card) : [r.q.card]));
    progress.lastTest = { mark: graded.mark, right: graded.right, total: graded.total, at: Date.now() };
    for (const c of wrongCards) progress.hard[c.id] = true;
    saveSoon(ctx.store.saveProgress(ctx.user.uid, id, progress)).catch(() => {});
    const good = graded.mark >= 5.5;
    playSound(good ? 'good' : 'bad');
    const title = graded.right === graded.total ? 'Alles goed, geweldig!' : good ? 'Goed bezig! Blijf oefenen.' : 'Niet opgeven, oefen de foute nog een keer.';
    ctx.main.innerHTML = `${studyBar(set, id, 'toets')}
      <div class="panel result">
        <h1>${esc(title)}</h1>
        <div class="scoreRow">
          ${ringHtml((graded.right / graded.total) * 100)}
          <div class="scoreRow__mark"><div class="small muted">Cijfer</div><div class="big" aria-label="Cijfer">${esc(formatMark(graded.mark))}</div></div>
          <div class="scoreRow__facts">
            <div><span class="pill pill--ok">${graded.right}</span> goed</div>
            <div><span class="pill pill--oops">${graded.total - graded.right}</span> fout</div>
            <div class="small muted">Jouw tijd: ${esc(formatDuration(ms))}</div>
          </div>
        </div>
        <div class="row" style="justify-content:center;margin-top:16px">
          ${wrongCards.length ? `<button type="button" class="btn" id="retryWrong">Oefen de ${wrongCards.length} foute</button>` : ''}
          <button type="button" class="btn btn--ghost" id="newTest">Nieuwe toets</button>
        </div>
      </div>
      <div class="row" style="margin-top:20px">
        <h2 class="grow" style="margin:0">Alle vragen</h2>
        ${wrong.length && wrong.length < graded.results.length ? '<label class="switch small"><input type="checkbox" role="switch" id="onlyWrong"><span class="switch__track" aria-hidden="true"></span><span class="switch__label">Alleen de foute</span></label>' : ''}
      </div>
      <ol class="qList" id="resultList">${graded.results.map(r => resultHtml(r)).join('')}</ol>
      ${wrongCards.length ? '<p class="muted small">Foute woorden zijn gemarkeerd als lastig (★), zodat je ze apart kunt oefenen.</p>' : ''}`;
    ctx.main.querySelector('#retryWrong')?.addEventListener('click', () => { onlyCards = wrongCards; drawSetup(); });
    ctx.main.querySelector('#newTest').addEventListener('click', () => { onlyCards = null; drawSetup(); });
    ctx.main.querySelector('#onlyWrong')?.addEventListener('change', e => {
      ctx.main.querySelectorAll('#resultList > li.isRight').forEach(li => { li.hidden = e.target.checked; });
    });
  };

  // One question in the result: green with ✓ when right, orange with ✗ when wrong.
  const resultHtml = r => {
    const { q, given, correct, check } = r;
    const box = (ok, inner) => `<div class="feedback ${ok ? 'feedback--ok' : 'feedback--bad'}">${inner}</div>`;
    const title = ok => `<div class="feedback__title">${ok ? '✓ Goed' : '✗ Niet goed'}</div>`;
    let detail, prompt;
    if (q.type === 'match') {
      prompt = 'Koppelen';
      detail = box(correct, `${title(correct)}<ul class="matchResult">${q.items.map((it, i) => `<li class="${r.itemsOk[i] ? 'ok' : 'bad'}">
        <b>${esc(it.prompt)}</b> → ${r.itemsOk[i] ? esc(it.answer) : `${given[i] === undefined ? '<i>niets gekozen</i>' : `<s>${esc(given[i])}</s>`} · goed: <b>${esc(it.answer)}</b>`}</li>`).join('')}</ul>`);
    } else if (q.type === 'written') {
      prompt = q.prompt;
      detail = correct
        ? box(true, `${title(true)}<div class="small">Jij typte: <b>${esc(given)}</b></div>`)
        : feedbackHtml(given ?? '', q.answer, check, { title: '✗ Niet goed' });
    } else if (q.type === 'choice') {
      prompt = q.prompt;
      detail = correct
        ? box(true, `${title(true)}<div class="small">Jij koos: <b>${esc(given)}</b></div>`)
        : box(false, `${title(false)}<div class="small">${given === undefined ? 'Niet ingevuld.' : `Jij koos: <s>${esc(given)}</s>`}</div><div class="small">Goed antwoord: <b>${esc(q.answer)}</b></div>`);
    } else {
      prompt = q.prompt;
      const said = given === undefined ? 'niets ingevuld' : given ? '"Waar"' : '"Niet waar"';
      const truth = q.truth
        ? `"${esc(q.shown)}" is de goede vertaling, dus het antwoord was <b>Waar</b>.`
        : `"${esc(q.shown)}" is niet de goede vertaling (dat is <b>${esc(q.answer)}</b>), dus het antwoord was <b>Niet waar</b>.`;
      detail = box(correct, `${title(correct)}<div class="small">Jij zei: ${said}.</div><div class="small">${truth}</div>`);
    }
    return `<li class="${correct ? 'isRight' : 'isWrong'}"><div class="question"><div class="question__label"><span class="qCount">${esc(numLabel(q))}</span></div><div class="question__prompt"><span>${esc(prompt)}</span></div>${detail}</div></li>`;
  };

  drawSetup({ auto: true });
}

