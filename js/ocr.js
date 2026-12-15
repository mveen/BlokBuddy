// Photo -> text, in the browser, with Tesseract.js (open source, Apache-2.0).
// The photo never leaves the device. All files are served by this site itself
// (vendor/tesseract, vendor/tesseract-core, vendor/tessdata), nothing from a CDN.
import { LANGUAGES } from './sets.js';
import { pairsFromOcrLines, looksLikeNoise, looksLikeHeader } from './parse-pairs.js';

const BASE = new URL('../vendor/', import.meta.url).href;
const MAX_SIDE = 2400;
// A small picture (a screenshot, a cut-out) is made bigger first: Tesseract reads
// letters best when they are about 30 pixels high, and thin double letters (ll, tt)
// melt together when they are small.
const MAX_UP = 3;
// Below this (Tesseract's own 0-100 score) a photo may be lying on its side.
const LOW_CONFIDENCE = 65;

let loading = null;
function loadTesseract() {
  if (globalThis.Tesseract) return Promise.resolve(globalThis.Tesseract);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = BASE + 'tesseract/tesseract.min.js';
    s.onload = () => resolve(globalThis.Tesseract);
    s.onerror = () => { loading = null; reject(new Error('De tekstherkenning kon niet laden. Is er internet?')); };
    document.head.appendChild(s);
  });
  return loading;
}

export function ocrLanguages(termLang, defLang) {
  const codes = [termLang, defLang].map(l => LANGUAGES[l]?.ocr).filter(Boolean);
  return [...new Set(codes.length ? codes : ['nld'])].join('+');
}

// File -> canvas, turned `rotation` degrees (0/90/180/270), at most MAX_SIDE pixels.
export async function fileToCanvas(file, rotation = 0, stretch = false) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const scale = Math.min(MAX_UP, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
  const turned = rotation % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = turned ? h : w;
  canvas.height = turned ? w : h;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.translate(canvas.width / 2, canvas.height / 2);
  g.rotate((rotation * Math.PI) / 180);
  g.drawImage(bitmap, -w / 2, -h / 2, w, h);
  bitmap.close?.();
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (stretch) {
    const img = g.getImageData(0, 0, canvas.width, canvas.height);
    stretchGrey(img.data);
    g.putImageData(img, 0, 0);
  }
  return canvas;
}

// Grey, with the contrast stretched: the darkest 0.5% becomes black and the lightest
// 0.5% white, but never further than grey 160 / 100 (a page with little text).
// Helps with a dim, yellowish or slightly blurred photo; chosen by measuring several
// variants on test pages (tests/e2e/smoke.mjs reads a page in the browser).
export function stretchGrey(data, [cutPct, loMax, hiMin] = [0.005, 160, 100]) {
  const hist = new Uint32Array(256);
  const grey = new Uint8ClampedArray(data.length / 4);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    grey[j] = (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
    hist[grey[j]]++;
  }
  const cut = grey.length * cutPct;
  let lo = 0, hi = 255, acc = 0;
  while (lo < 255 && (acc += hist[lo]) < cut) lo++;
  acc = 0;
  while (hi > 0 && (acc += hist[hi]) < cut) hi--;
  lo = Math.min(lo, loMax); hi = Math.max(hi, hiMin);
  const range = Math.max(1, hi - lo);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) data[i] = data[i + 1] = data[i + 2] = ((grey[j] - lo) * 255) / range;
}

// Flattens Tesseract's blocks -> paragraphs -> lines into [{ text, words }].
export function linesFromBlocks(blocks) {
  const lines = [];
  for (const b of blocks ?? []) for (const p of b.paragraphs ?? []) for (const l of p.lines ?? []) {
    const words = (l.words ?? []).filter(w => w.text && w.text.trim() && (w.confidence ?? 100) > 20)
      .map(w => ({ text: w.text.trim(), bbox: w.bbox }));
    if (words.length) lines.push({ text: l.text, words });
  }
  return lines;
}

// photos: [{ file, rotation }]. onProgress(text, fraction 0..1).
// Returns { pairs: [{ term, def, ok }], text }.
export async function recognizePhotos(photos, { termLang, defLang, onProgress = () => {} } = {}) {
  onProgress('Tekstherkenning laden…', 0);
  const Tesseract = await loadTesseract();
  let current = 0;
  let pass = 0;
  let passes = 2;
  const worker = await Tesseract.createWorker(ocrLanguages(termLang, defLang), 1, {
    workerPath: BASE + 'tesseract/worker.min.js',
    corePath: BASE + 'tesseract-core/',
    langPath: BASE + 'tessdata',
    gzip: true,
    logger: m => {
      if (m.status === 'recognizing text') onProgress(`Foto ${current + 1} van ${photos.length} lezen…`, (current + Math.min(1, (pass + (m.progress ?? 0)) / passes)) / photos.length);
      else if (m.status) onProgress('Tekstherkenning voorbereiden…', 0);
    },
  });
  try {
    // Keep spaces between words, so the column gap survives.
    await worker.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: '6' });
    const pairs = [];
    const texts = [];
    const allLines = [];
    for (current = 0; current < photos.length; current++) {
      const photo = photos[current];
      const read = async (rotation, stretch) => {
        const canvas = await fileToCanvas(photo.file, rotation, stretch);
        const r = (await worker.recognize(canvas, {}, { text: true, blocks: true })).data;
        pass++;
        return r;
      };
      pass = 0;
      passes = 2;
      let rotation = photo.rotation ?? 0;
      let data = await read(rotation, false);
      // A photo on its side (a page shot in landscape) reads as nonsense. If the user
      // did not turn it and Tesseract is unsure, try it a quarter turn both ways and
      // keep the way it reads best.
      if (!photo.rotation && (data.confidence ?? 0) < LOW_CONFIDENCE) {
        passes = 4;
        for (const r of [90, 270]) {
          const d = await read(r, false);
          if ((d.confidence ?? 0) > (data.confidence ?? 0) + 10) { data = d; rotation = r; }
        }
        photo.autoRotation = rotation;
      }
      // Also read it with stronger contrast; keep the reading that Tesseract itself
      // is most sure of (each helps with different photos).
      const stretched = await read(rotation, true);
      if ((stretched.confidence ?? 0) > (data.confidence ?? 0)) data = stretched;
      texts.push(data.text ?? '');
      const lines = linesFromBlocks(data.blocks);
      allLines.push(lines);
      pairs.push(...pairsFromOcrLines(lines).filter(p => !looksLikeNoise(p) && !looksLikeHeader(p)));
    }
    onProgress('Klaar', 1);
    return { pairs, text: texts.join('\n'), lines: allLines };
  } finally {
    await worker.terminate();
  }
}
