// Make or change a set: title, subject, languages, the cards, and import
// (from a photo of the book, or from pasted text). Imported rows are shown for
// checking first; only ticked rows are added.
import { icon } from './icons.js';
import { esc, toast, saveSoon } from './ui-common.js';
import { SUBJECTS, LANGUAGES, SUBJECT_LANG, newSet, newCard, cleanSet, langLabel, normalizeProgress } from './sets.js';
import { parseText, looksLikeNoise } from './parse-pairs.js';
import { memoGivesAway, MEMO_TOO_CLOSE } from './memo.js';

export async function render(ctx, { id, isNew, openImport }) {
  let set;
  if (isNew) {
    set = newSet(sessionStorage.getItem('lastSubject') || 'Frans');
    set.cards = [newCard()];
  } else {
    set = await ctx.store.getSet(ctx.user.uid, id);
    if (!set) throw new Error('Deze set bestaat niet (meer).');
    set = JSON.parse(JSON.stringify(set));
    set.cards.push(newCard());
  }
  let dirty = false;
  let review = []; // imported rows waiting to be checked
  const markHard = new Set(); // ids of imported cards the pupil marked as lastig
  let photos = [];  // [{ file, url, rotation }]
  let onPaste = null;
  const pasteListener = e => onPaste?.(e);
  document.addEventListener('paste', pasteListener);

  const langOptions = sel => Object.entries(LANGUAGES).map(([code, l]) => `<option value="${code}" ${code === sel ? 'selected' : ''}>${esc(l.label)}</option>`).join('');

  ctx.main.innerHTML = `
    <a class="linkBtn" href="${isNew ? '#/' : `#/set/${esc(set.id)}`}">← ${isNew ? 'Mijn sets' : 'Terug'}</a>
    <h1>${isNew ? 'Nieuwe set' : 'Set bewerken'}</h1>
    <form id="editForm" novalidate>
      <div class="panel">
        <div class="field">
          <label for="title">Titel</label>
          <input class="input" id="title" maxlength="120" placeholder="Bijv. Frans hoofdstuk 3" value="${esc(set.title)}" required>
        </div>
        <div class="grid2">
          <div class="field">
            <label for="subject">Vak</label>
            <select class="input" id="subject">${SUBJECTS.map(s => `<option ${s === set.subject ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
          </div>
          <div class="field">
            <label for="caseSensitive">Hoofdletters</label>
            <select class="input" id="caseSensitive">
              <option value="0" ${set.caseSensitive ? '' : 'selected'}>Maakt niet uit</option>
              <option value="1" ${set.caseSensitive ? 'selected' : ''}>Moeten kloppen</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label for="testDateEdit">Toetsdatum <span class="muted small">(mag leeg)</span></label>
          <input type="date" class="input input--date" id="testDateEdit" value="${esc(set.testDate ?? '')}">
        </div>
        <div class="grid2">
          <div class="field">
            <label for="termLang">Taal van het woord</label>
            <select class="input" id="termLang">${langOptions(set.termLang)}</select>
          </div>
          <div class="field">
            <label for="defLang">Taal van de vertaling</label>
            <select class="input" id="defLang">${langOptions(set.defLang)}</select>
          </div>
        </div>
      </div>

      <div class="row" style="margin:20px 0 8px">
        <h2 class="grow" style="margin:0">Kaarten <span class="muted small" id="cardCount"></span></h2>
        <button type="button" class="btn btn--soft btn--small" data-import="photo">${icon('camera', 16)} Foto</button>
        <button type="button" class="btn btn--soft btn--small" data-import="text">${icon('paste', 16)} Tekst plakken</button>
      </div>

      <section class="panel" id="importPanel" hidden></section>

      <div class="editRows" id="rows"></div>
      <button type="button" class="btn btn--ghost btn--block" id="addRow" style="margin-top:10px">${icon('plus', 18)} Kaart toevoegen</button>
      <p class="muted small">Meer goede antwoorden? Scheid ze met <b>;</b>, <b>,</b> of <b>/</b>, bijvoorbeeld <i>mooi, knap</i>. Wat tussen haakjes staat, hoeft niet getypt te worden.</p>

      <div class="stickyActions">
        <button type="submit" class="btn" id="saveBtn">Opslaan</button>
      </div>
    </form>`;

  const form = ctx.main.querySelector('#editForm');
  const rowsEl = ctx.main.querySelector('#rows');
  const importPanel = ctx.main.querySelector('#importPanel');

  const rowHtml = (c, i) => `<div class="editRow" data-id="${esc(c.id)}">
      <span class="editRow__n">${i + 1}</span>
      <input class="input" data-field="term" data-lang="${esc(set.termLang)}" value="${esc(c.term)}" placeholder="${esc(langLabel(set.termLang))}" aria-label="Woord ${i + 1}" autocapitalize="none" spellcheck="false" lang="${esc(set.termLang)}">
      <input class="input" data-field="def" data-lang="${esc(set.defLang)}" value="${esc(c.def)}" placeholder="${esc(langLabel(set.defLang))}" aria-label="Vertaling ${i + 1}" autocapitalize="none" spellcheck="false" lang="${esc(set.defLang)}">
      <span class="editRow__acts">
        <button type="button" class="iconBtn ${c.memo ? 'on' : ''}" data-memo aria-label="Ezelsbruggetje bij kaart ${i + 1}" title="Ezelsbruggetje">${icon('bulb', 18)}</button>
        <button type="button" class="iconBtn editRow__del" data-del aria-label="Kaart ${i + 1} verwijderen" title="Verwijderen">✕</button>
      </span>
      <input class="input editRow__memo" data-field="memo" value="${esc(c.memo ?? '')}" maxlength="200" placeholder="Ezelsbruggetje of eigen woorden" aria-label="Ezelsbruggetje bij kaart ${i + 1}" ${c.memo ? '' : 'hidden'}>
    </div>`;
  const drawRows = () => {
    rowsEl.innerHTML = set.cards.map(rowHtml).join('');
    updateCount();
  };
  const updateCount = () => {
    const n = set.cards.filter(c => c.term.trim() && c.def.trim()).length;
    ctx.main.querySelector('#cardCount').textContent = `(${n})`;
  };
  drawRows();

  rowsEl.addEventListener('input', e => {
    const input = e.target.closest('[data-field]');
    if (!input) return;
    const card = set.cards.find(c => c.id === input.closest('.editRow').dataset.id);
    card[input.dataset.field] = input.value;
    dirty = true;
    updateCount();
  });
  rowsEl.addEventListener('click', e => {
    const memoBtn = e.target.closest('[data-memo]');
    if (memoBtn) {
      const memo = memoBtn.closest('.editRow').querySelector('[data-field="memo"]');
      memo.hidden = false;
      memo.focus();
      return;
    }
    if (!e.target.closest('[data-del]')) return;
    const id = e.target.closest('.editRow').dataset.id;
    set.cards = set.cards.filter(c => c.id !== id);
    if (!set.cards.length) set.cards.push(newCard());
    dirty = true;
    drawRows();
  });
  // Enter in the last translation field adds a new row (fast typing on a laptop).
  rowsEl.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const input = e.target.closest('[data-field]');
    if (!input) return;
    const row = input.closest('.editRow');
    if (input.dataset.field === 'term') { row.querySelector('[data-field="def"]').focus(); return; }
    const next = row.nextElementSibling;
    if (next) { next.querySelector('[data-field="term"]').focus(); return; }
    addRow();
  });
  const addRow = () => {
    set.cards.push(newCard());
    drawRows();
    rowsEl.lastElementChild.querySelector('[data-field="term"]').focus();
  };
  ctx.main.querySelector('#addRow').addEventListener('click', addRow);

  form.title.addEventListener('input', () => { set.title = form.title.value; dirty = true; });
  form.subject.addEventListener('change', () => {
    set.subject = form.subject.value;
    // A language subject sets the language of the word, if it was not chosen yet.
    const lang = SUBJECT_LANG[set.subject];
    if (lang && !set.cards.some(c => c.term.trim())) {
      set.termLang = lang; form.termLang.value = lang;
      set.caseSensitive = lang === 'de'; form.caseSensitive.value = set.caseSensitive ? '1' : '0';
      drawRows();
    } else if (!lang && !set.cards.some(c => c.term.trim())) {
      set.termLang = 'nl'; form.termLang.value = 'nl';
      drawRows();
    }
    dirty = true;
  });
  form.termLang.addEventListener('change', () => { set.termLang = form.termLang.value; dirty = true; drawRows(); });
  form.defLang.addEventListener('change', () => { set.defLang = form.defLang.value; dirty = true; drawRows(); });
  form.testDateEdit.addEventListener('change', () => {
    if (form.testDateEdit.value) set.testDate = form.testDateEdit.value; else delete set.testDate;
    dirty = true;
  });
  form.caseSensitive.addEventListener('change', () => { set.caseSensitive = form.caseSensitive.value === '1'; dirty = true; });

  // ---- Import ----------------------------------------------------------------
  const showImport = kind => {
    importPanel.hidden = false;
    if (kind === 'text') {
      importPanel.innerHTML = `
        <h2 style="margin-top:0">Tekst plakken</h2>
        <p class="muted small">Eén woord per regel, met het woord en de vertaling gescheiden door bijvoorbeeld <b>-</b>, <b>=</b>, <b>:</b> of een tab. Zonder scheidingsteken: om en om een regel woord en een regel vertaling.</p>
        <textarea class="input" id="pasteText" placeholder="le chien - de hond&#10;la maison - het huis"></textarea>
        <div class="row row--end" style="margin-top:10px">
          <button type="button" class="btn btn--ghost" data-close>Sluiten</button>
          <button type="button" class="btn" id="parseBtn">Lezen</button>
        </div>
        <div id="reviewBox"></div>`;
      importPanel.querySelector('#parseBtn').addEventListener('click', () => {
        review = parseText(importPanel.querySelector('#pasteText').value).filter(p => !looksLikeNoise(p));
        drawReview();
      });
    } else {
      photos.forEach(p => URL.revokeObjectURL(p.url));
      photos = [];
      importPanel.innerHTML = `
        <h2 style="margin-top:0">Set van een foto</h2>
        <p class="muted small">Maak een foto van de woordenlijst, recht van boven en goed belicht. De site leest de woorden en de vertaling; jij controleert ze daarna. De foto blijft op dit apparaat.</p>
        <p class="muted small">Talen: <b>${esc(langLabel(set.termLang))}</b> en <b>${esc(langLabel(set.defLang))}</b> (kies ze hierboven goed, dan leest de herkenning beter).</p>
        <div class="dropzone">
          <label class="btn" for="photoInput" style="display:inline-flex;margin:0">${icon('camera', 18)} Foto kiezen of maken</label>
          <input type="file" id="photoInput" accept="image/*" multiple class="sr">
          <p class="muted small" style="margin:10px 0 0">of sleep een foto hierheen, of plak een schermafbeelding (${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'})</p>
          <div class="thumbs" id="thumbs"></div>
        </div>
        <div class="row row--end" style="margin-top:10px">
          <button type="button" class="btn btn--ghost" data-close>Sluiten</button>
          <button type="button" class="btn" id="ocrBtn" disabled>Woorden lezen</button>
        </div>
        <div class="ocrStatus" id="ocrStatus" aria-live="polite"></div>
        <div id="reviewBox"></div>`;
      const input = importPanel.querySelector('#photoInput');
      const thumbs = importPanel.querySelector('#thumbs');
      const ocrBtn = importPanel.querySelector('#ocrBtn');
      const drawThumbs = () => {
        thumbs.innerHTML = photos.map((p, i) => `<figure style="margin:0;text-align:center">
          <img src="${p.url}" alt="Foto ${i + 1}" style="transform:rotate(${p.rotation}deg)">
          <figcaption class="row" style="justify-content:center;gap:0">
            <button type="button" class="iconBtn" data-rotate="${i}" aria-label="Foto ${i + 1} draaien" title="Draaien">↻</button>
            <button type="button" class="iconBtn" data-remove="${i}" aria-label="Foto ${i + 1} weghalen" title="Weghalen">✕</button>
          </figcaption></figure>`).join('');
        ocrBtn.disabled = !photos.length;
      };
      const addFiles = files => {
        let added = 0;
        for (const file of files) {
          if (!file || !String(file.type).startsWith('image/')) continue;
          photos.push({ file, url: URL.createObjectURL(file), rotation: 0 });
          added++;
        }
        if (added) drawThumbs();
        return added;
      };
      input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
      // Paste a screenshot (Cmd+V / Ctrl+V) while this panel is open.
      onPaste = e => {
        if (importPanel.hidden || !importPanel.querySelector('#photoInput')) return;
        const files = [...(e.clipboardData?.items ?? [])].filter(i => i.kind === 'file').map(i => i.getAsFile());
        if (addFiles(files)) { e.preventDefault(); toast('Afbeelding geplakt'); }
      };
      // Drag and drop a photo onto the box.
      const zone = importPanel.querySelector('.dropzone');
      zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dropzone--over'); });
      zone.addEventListener('dragleave', () => zone.classList.remove('dropzone--over'));
      zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('dropzone--over'); addFiles(e.dataTransfer?.files ?? []); });
      thumbs.addEventListener('click', e => {
        const r = e.target.closest('[data-rotate]'), x = e.target.closest('[data-remove]');
        if (r) { const p = photos[+r.dataset.rotate]; p.rotation = (p.rotation + 90) % 360; drawThumbs(); }
        if (x) { const [p] = photos.splice(+x.dataset.remove, 1); URL.revokeObjectURL(p.url); drawThumbs(); }
      });
      ocrBtn.addEventListener('click', async () => {
        const status = importPanel.querySelector('#ocrStatus');
        ocrBtn.disabled = true;
        try {
          const { recognizePhotos } = await import('./ocr.js');
          const result = await recognizePhotos(photos, {
            termLang: set.termLang, defLang: set.defLang,
            onProgress: (text, f) => { status.innerHTML = `<span class="spinner"></span> ${esc(text)} ${f ? Math.round(f * 100) + '%' : ''}`; },
          });
          review = result.pairs;
          // Show photos the way they were read (a photo on its side is turned automatically).
          if (photos.some(p => p.autoRotation)) { for (const p of photos) if (p.autoRotation) { p.rotation = p.autoRotation; delete p.autoRotation; } drawThumbs(); }
          status.innerHTML = review.length
            ? `<p class="muted small">${review.filter(r => r.ok).length} woordparen gevonden. Controleer ze goed: de herkenning maakt soms fouten, vooral bij accenten.</p>`
            : '<p class="error">Er zijn geen woorden gevonden. Probeer een scherpere foto, recht van boven, of draai de foto.</p>';
          drawReview();
        } catch (err) {
          console.error(err);
          status.innerHTML = `<p class="error">${esc(err.message || 'Het lezen van de foto lukte niet.')}</p>`;
        } finally {
          ocrBtn.disabled = !photos.length;
        }
      });
    }
    importPanel.querySelector('[data-close]').addEventListener('click', () => { importPanel.hidden = true; importPanel.innerHTML = ''; });
    importPanel.scrollIntoView({ block: 'start' });
  };

  const drawReview = () => {
    const box = importPanel.querySelector('#reviewBox');
    if (!review.length) { box.innerHTML = ''; return; }
    box.innerHTML = `
      <h2>Controleren <span class="muted small">(${review.length} regels)</span></h2>
      <p class="muted small">Loop elk woord na: klopt het, ook de accenten? Verbeter wat niet klopt. Alleen aangevinkte regels worden toegevoegd.</p>
      <p class="muted small">Tik op ☆ bij woorden die je lastig vindt. Die kun je daarna apart oefenen.</p>
      <div class="row" style="margin-bottom:8px">
        <button type="button" class="btn btn--ghost btn--small" id="swapAll">⇄ Woord en vertaling wisselen</button>
      </div>
      <div class="editRows" id="reviewRows">${review.map((r, i) => `
        <div class="editRow editRow--review ${r.ok ? '' : 'unchecked'}" data-i="${i}">
          <input type="checkbox" data-check ${r.ok ? 'checked' : ''} aria-label="Regel ${i + 1} toevoegen" style="width:22px;height:22px">
          <input class="input" data-rf="term" data-lang="${esc(set.termLang)}" value="${esc(r.term)}" aria-label="Woord" autocapitalize="none" spellcheck="false">
          <input class="input" data-rf="def" data-lang="${esc(set.defLang)}" value="${esc(r.def)}" aria-label="Vertaling" autocapitalize="none" spellcheck="false">
          <button type="button" class="iconBtn ${r.hard ? 'on' : ''}" data-star aria-pressed="${r.hard ? 'true' : 'false'}" aria-label="Regel ${i + 1} lastig" title="Lastig">${r.hard ? '★' : '☆'}</button>
        </div>`).join('')}
      </div>
      <div class="row row--end" style="margin-top:10px">
        <button type="button" class="btn" id="addReviewed">Aangevinkte toevoegen</button>
      </div>`;
    const rows = box.querySelector('#reviewRows');
    rows.addEventListener('input', e => {
      const row = e.target.closest('.editRow');
      const r = review[+row.dataset.i];
      if (e.target.dataset.rf) {
        r[e.target.dataset.rf] = e.target.value;
        // Filling in both sides ticks the row.
        if (r.term.trim() && r.def.trim() && !r.touched) { r.ok = true; row.querySelector('[data-check]').checked = true; row.classList.remove('unchecked'); }
      }
    });
    rows.addEventListener('change', e => {
      if (!e.target.matches('[data-check]')) return;
      const row = e.target.closest('.editRow');
      const r = review[+row.dataset.i];
      r.ok = e.target.checked; r.touched = true;
      row.classList.toggle('unchecked', !r.ok);
    });
    rows.addEventListener('click', e => {
      const b = e.target.closest('[data-star]');
      if (!b) return;
      const r = review[+b.closest('.editRow').dataset.i];
      r.hard = !r.hard;
      b.classList.toggle('on', r.hard);
      b.textContent = r.hard ? '★' : '☆';
      b.setAttribute('aria-pressed', r.hard ? 'true' : 'false');
    });
    box.querySelector('#swapAll').addEventListener('click', () => {
      review = review.map(r => ({ ...r, term: r.def, def: r.term }));
      drawReview();
    });
    box.querySelector('#addReviewed').addEventListener('click', () => {
      const chosen = review.filter(r => r.ok && r.term.trim() && r.def.trim());
      if (!chosen.length) { toast('Vink eerst regels aan met een woord en een vertaling.', { bad: true }); return; }
      set.cards = set.cards.filter(c => c.term.trim() || c.def.trim());
      const added = chosen.map(r => { const c = newCard(r.term.trim(), r.def.trim()); if (r.hard) markHard.add(c.id); return c; });
      set.cards.push(...added, newCard());
      dirty = true;
      drawRows();
      importPanel.hidden = true;
      importPanel.innerHTML = '';
      review = [];
      toast(`${chosen.length} kaarten toegevoegd. Vergeet niet op te slaan.`);
      rowsEl.scrollIntoView({ block: 'start' });
    });
  };

  ctx.main.querySelectorAll('[data-import]').forEach(b => b.addEventListener('click', () => showImport(b.dataset.import)));
  if (openImport) showImport(openImport);

  // ---- Save ------------------------------------------------------------------
  form.addEventListener('submit', async e => {
    e.preventDefault();
    set.title = form.title.value;
    if (!set.title.trim()) { toast('Geef de set eerst een titel.', { bad: true }); form.title.focus(); return; }
    const { set: clean, dropped } = cleanSet(set);
    if (!clean.cards.length) { toast('Vul minstens één kaart in, met woord én vertaling.', { bad: true }); return; }
    // An ezelsbruggetje may not give the answer away (owner, 2026-12-15).
    const badMemo = set.cards.findIndex(c => c.memo?.trim() && c.term.trim() && c.def.trim() && memoGivesAway(c.memo, c));
    if (badMemo >= 0) {
      toast(`Ezelsbruggetje bij kaart ${badMemo + 1}: ${MEMO_TOO_CLOSE}`, { bad: true, ms: 7000 });
      const memoInput = rowsEl.children[badMemo]?.querySelector('[data-field="memo"]');
      if (memoInput) { memoInput.hidden = false; memoInput.focus(); }
      return;
    }
    const btn = ctx.main.querySelector('#saveBtn');
    btn.disabled = true;
    try {
      const r = await saveSoon(ctx.store.saveSet(ctx.user.uid, clean));
      dirty = false;
      // Imported words marked as lastig: into the progress of this set.
      const hardIds = clean.cards.map(c => c.id).filter(cid => markHard.has(cid));
      if (hardIds.length) {
        const progress = normalizeProgress(await ctx.store.getProgress(ctx.user.uid, clean.id).catch(() => null), clean);
        for (const cid of hardIds) progress.hard[cid] = true;
        await saveSoon(ctx.store.saveProgress(ctx.user.uid, clean.id, progress));
        markHard.clear();
      }
      sessionStorage.setItem('lastSubject', clean.subject);
      toast(dropped ? `Opgeslagen. ${dropped} kaart(en) zonder vertaling zijn weggelaten.` : (r === 'later' ? 'Opgeslagen op dit apparaat; wordt verstuurd zodra er internet is.' : 'Opgeslagen'));
      ctx.go(`#/set/${clean.id}`);
    } catch (err) {
      console.error(err);
      toast('Opslaan lukte niet. Probeer het nog een keer.', { bad: true });
    } finally {
      btn.disabled = false;
    }
  });

  const beforeUnload = e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('beforeunload', beforeUnload);
  return () => {
    window.removeEventListener('beforeunload', beforeUnload);
    document.removeEventListener('paste', pasteListener);
    photos.forEach(p => URL.revokeObjectURL(p.url));
  };
}
