// Pages with more than two columns (photo recognition). The lines are built by hand
// with word boxes, the way Tesseract reports them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pairsFromOcrLines, looksLikeHeader } from '../js/parse-pairs.js';

const H = 16, CHAR = 8;
// A line: [[x, 'text'], ...] at height y. Words in a text are 1 space apart.
function line(y, parts) {
  const words = [];
  for (const [x, text] of parts) {
    let cx = x;
    for (const t of text.split(' ')) {
      words.push({ text: t, bbox: { x0: cx, x1: cx + t.length * CHAR, y0: y, y1: y + H } });
      cx += (t.length + 1) * CHAR;
    }
  }
  return { text: words.map(w => w.text).join(' '), words };
}
const ok = pairs => pairs.filter(p => p.ok).map(p => [p.term, p.def]);

test('word | example sentences | translation, translation on the line below', () => {
  const T = 200, S = 360, D = 860;
  const lines = [
    line(100, [[T, 'le vote'], [S, 'Le droit de vote existe dans toutes les démocraties.']]),
    line(128, [[S, 'Het stemrecht bestaat in alle democratieën.'], [D, 'de stem']]),
    line(170, [[T, 'le conseil des'], [S, 'Le conseil des ministres se réunit une fois par semaine.']]),
    line(198, [[T, 'ministres'], [S, 'De ministerraad komt een keer per week bijeen.'], [D, 'de ministerraad']]),
    line(240, [[T, "l'Assemblée"], [S, "Il n'y avait pas de majorité pour cet amendement dans"]]),
    line(268, [[T, 'nationale (f)'], [S, "l'Assemblée nationale."]]),
    line(296, [[S, 'Er was voor dit amendement geen meerderheid in de'], [D, 'de nationale']]),
    line(324, [[S, 'vergadering.'], [D, 'vergadering (Tweede']]),
    line(352, [[D, 'Kamer)']]),
    line(394, [[60, 'Q'], [T, 'la chute'], [S, 'Maintenant on prévoit la chute du gouvernement.']]),
    line(422, [[S, 'Nu voorziet men de val van de regering.'], [D, 'de val']]),
    line(470, [[D, '111']]),
  ];
  assert.deepEqual(ok(pairsFromOcrLines(lines)), [
    ['le vote', 'de stem'],
    ['le conseil des ministres', 'de ministerraad'],
    ["l'Assemblée nationale (f)", 'de nationale vergadering (Tweede Kamer)'],
    ['la chute', 'de val'],
  ]);
});

test('two word lists side by side, with a header and lines that continue', () => {
  const A = 60, B = 370, C = 770, D = 1070;
  const lines = [
    line(40, [[A, 'FRANÇAIS'], [B, 'NÉERLANDAIS'], [C, 'FRANÇAIS'], [D, 'NÉERLANDAIS']]),
    line(80, [[A, '30 degrés (m.)'], [B, '30 graden'], [C, 'assez'], [D, 'genoeg']]),
    line(116, [[A, 'à côté'], [B, 'naast'], [C, 'associer'], [D, 'combinaties maken /']]),
    line(145, [[D + 15, 'koppelen']]),
    line(181, [[A, 'à deux'], [B, 'in tweetallen'], [C, 'au début de'], [D, 'aan het begin van']]),
    line(217, [[A, "l'adolescent (m.) ,"], [B, 'de jongere'], [C, 'au moins'], [D, 'op zijn minst']]),
    line(246, [[A + 15, "l'adolescente (v.)"]]),
    // A long word that almost touches the translation column.
    line(282, [[A, 'aider'], [B, 'helpen'], [C, "l'auberge de jeunesse (m.)"], [D, 'de jeugdherberg']]),
    line(318, [[A, 'aller'], [B, 'gaan'], [C, 'aucun'], [D, 'geen enkele']]),
  ];
  assert.deepEqual(ok(pairsFromOcrLines(lines)), [
    ['30 degrés (m.)', '30 graden'],
    ['à côté', 'naast'],
    ['à deux', 'in tweetallen'],
    ["l'adolescent (m.) , l'adolescente (v.)", 'de jongere'],
    ['aider', 'helpen'],
    ['aller', 'gaan'],
    ['assez', 'genoeg'],
    ['associer', 'combinaties maken / koppelen'],
    ['au début de', 'aan het begin van'],
    ['au moins', 'op zijn minst'],
    ["l'auberge de jeunesse (m.)", 'de jeugdherberg'],
    ['aucun', 'geen enkele'],
  ]);
});

test('column headers are no word pair', () => {
  assert.equal(looksLikeHeader({ term: 'FRANÇAIS', def: 'NÉERLANDAIS' }), true);
  assert.equal(looksLikeHeader({ term: 'Frans', def: 'Nederlands' }), true);
  assert.equal(looksLikeHeader({ term: 'le français', def: 'het Frans' }), false);
});
