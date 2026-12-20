// Banque Vitesse de traitement — renfort (chantier « domaine Vitesse »).
// 32 définitions originales supplémentaires (spd-21 à spd-52), 8 types
// d'exercices × 4 niveaux (8 définitions par niveau, répartition
// équilibrée Facile → Expert ; l'enfant ne sert que Facile/Intermédiaire,
// soit 16 nouvelles définitions enfant). Aucun item repris d'une batterie
// existante : règles génériques, contextes haïtiens (marché, gourdes)
// quand l'exercice est verbal/numérique. Aucun faux QI, aucun diagnostic :
// vitesse et précision restent rapportées séparément, comme le reste du
// domaine.
//
// Types (params.kind) :
//   symbol-search-row  recherche d'un symbole cible dans une rangée ;
//   count-in-grid      vigilance visuelle : compter la cible dans une
//                      grille parmi des distracteurs proches ;
//   compare-config     comparaison rapide de deux configurations ;
//   intruder-position  détection d'intrus (position de la figure différente) ;
//   match-model        appariement : figure strictement identique au modèle ;
//   code-operation     code symbole-chiffre : opération sur deux symboles ;
//   mental-math        calcul mental rapide (prix et monnaie en gourdes) ;
//   fast-sequence      suite rapide : terme suivant.
//
// FORMAT : définitions génératrices au format de js/data/speed.js
// (family/domain 'speed', type 'speed', generator 'speed-extended').
// instantiateSpeedExtended() produit une instance 'speed-choice' qui
// n'utilise que les rendus déjà supportés par le moteur (stimulus
// target-row / pair / count-grid / model, figure 'row', choix {label} ou
// {figure}, consigne textuelle) : aucun changement d'UI requis. Le mélange
// des choix est fait par le générateur, answer est remappé en conséquence.
// Le RNG par défaut est Math.random (compatibilité avec l'instanciation
// ensemencée des formes parallèles, qui substitue Math.random) ; un RNG
// peut être injecté via options.rng pour les tests.
//
// VÉRIFIABILITÉ : chaque instance porte params.check, la description
// machine de ce qui permet de RE-DÉRIVER la bonne réponse sans faire
// confiance à answer (présence réelle de la cible, compte réel, position
// réelle de l'intrus, opérandes et opération, règle de suite…). Pour les
// types figuratifs, la vérité se relit aussi directement dans le stimulus
// affiché ; pour les types textuels, les opérandes figurent dans la
// consigne. verifySpeedExtendedInstance() ci-dessous re-dérive les index
// corrects et prouve qu'il y en a exactement un ; tools/verify-speed.mjs
// le contrôle sur des milliers d'instances avec une re-dérivation
// indépendante et un parse des SVG générés (géométrie dans le viewBox).
//
// Difficulté : progressive par construction (taille des rangées/grilles,
// proximité des distracteurs — mutations d'un seul attribut : forme,
// remplissage, couleur ou orientation visible —, ampleur des calculs).
// Non calibrée sur population, comme le reste de la banque.

export const SPEED_EXTENDED_KINDS = [
  { kind: 'symbol-search-row', label: 'Recherche de symboles' },
  { kind: 'count-in-grid', label: 'Vigilance visuelle' },
  { kind: 'compare-config', label: 'Comparaison de configurations' },
  { kind: 'intruder-position', label: 'Détection d’intrus' },
  { kind: 'match-model', label: 'Appariement rapide' },
  { kind: 'code-operation', label: 'Code symbole-chiffre' },
  { kind: 'mental-math', label: 'Calcul mental rapide' },
  { kind: 'fast-sequence', label: 'Suites rapides' },
];
const LABEL = Object.fromEntries(SPEED_EXTENDED_KINDS.map((k) => [k.kind, k.label]));

// Temps recommandé (secondes) : cible de rapidité indicative, alignée sur
// les définitions vitesse existantes (12 s par défaut dans questions.js).
const SECONDS = { Facile: 10, 'Intermédiaire': 12, Difficile: 15, Expert: 18 };

const X = (id, level, kind, params, prompt, explanation) => ({
  id, family: 'speed', domain: 'speed', type: 'speed', level,
  category: LABEL[kind], subcategory: LABEL[kind],
  generator: 'speed-extended', params: { kind, ...params },
  prompt, explanation, recommendedSec: SECONDS[level],
});

/* Paramètres par niveau : la difficulté croît par la taille du champ de
   recherche, la proximité des distracteurs (nearRatio = part de
   distracteurs obtenus par mutation d'un seul attribut de la cible) et
   l'ampleur des opérations. */
const SPECS = {
  Facile: {
    'symbol-search-row': { row: 5, nearRatio: 0 },
    'count-in-grid': { cols: 3, minCount: 2, maxCount: 4, nearRatio: 0 },
    'compare-config': { items: 2, subtle: false },
    'intruder-position': { options: 5, subtle: false },
    'match-model': { options: 4, subtle: false },
    'code-operation': { pairs: 4, operation: 'sum' },
    'mental-math': { operation: 'add' },
    'fast-sequence': { rule: 'add' },
  },
  'Intermédiaire': {
    'symbol-search-row': { row: 7, nearRatio: 0.4 },
    'count-in-grid': { cols: 4, minCount: 3, maxCount: 6, nearRatio: 0.4 },
    'compare-config': { items: 3, subtle: false },
    'intruder-position': { options: 6, subtle: false },
    'match-model': { options: 4, subtle: true },
    'code-operation': { pairs: 6, operation: 'sum' },
    'mental-math': { operation: 'change' },
    'fast-sequence': { rule: 'mul-or-sub' },
  },
  Difficile: {
    'symbol-search-row': { row: 9, nearRatio: 0.7 },
    'count-in-grid': { cols: 5, minCount: 4, maxCount: 8, nearRatio: 0.7 },
    'compare-config': { items: 4, subtle: true },
    'intruder-position': { options: 8, subtle: true },
    'match-model': { options: 6, subtle: true },
    'code-operation': { pairs: 8, operation: 'diff' },
    'mental-math': { operation: 'mul' },
    'fast-sequence': { rule: 'alternate' },
  },
  Expert: {
    'symbol-search-row': { row: 12, nearRatio: 1 },
    'count-in-grid': { cols: 6, minCount: 5, maxCount: 10, nearRatio: 1 },
    'compare-config': { items: 5, subtle: true },
    'intruder-position': { options: 10, subtle: true },
    'match-model': { options: 6, subtle: true },
    'code-operation': { pairs: 9, operation: 'product' },
    'mental-math': { operation: 'two-step' },
    'fast-sequence': { rule: 'affine-or-growing' },
  },
};

const PROMPTS = {
  'symbol-search-row': 'Le symbole cible est-il présent dans la rangée ? Réponds le plus vite possible.',
  'count-in-grid': 'Combien de fois le symbole cible apparaît-il exactement dans la grille ? Les figures presque pareilles ne comptent pas.',
  'compare-config': 'Les deux rangées de figures sont-elles strictement identiques, dans le même ordre ? Réponds le plus vite possible.',
  'intruder-position': 'Une figure diffère de toutes les autres. À quelle position se trouve-t-elle, en comptant de gauche à droite à partir de 1 ?',
  'match-model': 'Choisis la figure strictement identique au modèle (forme, remplissage, couleur et orientation).',
  'code-operation': 'À l’aide du code affiché, calcule vite le résultat demandé.',
  'mental-math': 'Calcul mental rapide : réponds sans poser l’opération.',
  'fast-sequence': 'Suite rapide : quel nombre vient ensuite ? Réponds le plus vite possible.',
};

const EXPLANATIONS = {
  'symbol-search-row': 'Recherche visuelle d’une cible parmi des distracteurs de plus en plus proches.',
  'count-in-grid': 'Vigilance visuelle : seuls les exemplaires strictement identiques à la cible comptent.',
  'compare-config': 'Comparaison rapide de configurations : un seul détail différent suffit à rendre les rangées différentes.',
  'intruder-position': 'Détection d’intrus : une seule figure diffère des autres par un détail.',
  'match-model': 'Appariement visuel rapide : une seule figure est strictement identique au modèle.',
  'code-operation': 'Appariement symbole-chiffre suivi d’une petite opération, sous pression temporelle.',
  'mental-math': 'Calcul mental rapide en contexte de marché (gourdes).',
  'fast-sequence': 'Reconnaissance rapide de la règle d’une suite de nombres.',
};

const LEVELS_ORDER = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];
// ids spd-21..spd-52 : suite directe des définitions spd-01..spd-20,
// 8 par niveau dans l'ordre des types ci-dessus. Ne jamais réutiliser.
export const speedExtendedBank = LEVELS_ORDER.flatMap((level, li) =>
  SPEED_EXTENDED_KINDS.map(({ kind }, ki) => X(
    `spd-${21 + li * SPEED_EXTENDED_KINDS.length + ki}`,
    level, kind, SPECS[level][kind], PROMPTS[kind], EXPLANATIONS[kind],
  )));

/* ---------- Génération d'instances ---------- */

const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'pentagon',
  'hexagon', 'star', 'cross', 'heart', 'arrow', 'bar'];
const FILLS = ['solid', 'outline', 'half', 'dots'];
const COLORS = ['#1b3a63', '#c62828', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f'];
// Rotations VISIBLES seulement : une rotation de cercle, ou de 90° d'un
// carré/croix, serait invisible et créerait deux réponses indiscernables.
const ROTATABLE = {
  triangle: [90, 180], diamond: [90], pentagon: [45, 90], star: [45, 90],
  heart: [90, 180], arrow: [90, 180], bar: [90], square: [45],
  hexagon: [30], cross: [45],
};

export const figureKey = (fig) => JSON.stringify({
  shape: fig.shape, fill: fig.fill || 'solid',
  color: fig.color || '#1b3a63', rotation: fig.rotation || 0,
});

function makeHelpers(rng) {
  const rand = (n) => Math.floor(rng() * n);
  const pick = (arr) => arr[rand(arr.length)];
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const between = (min, max) => min + rand(max - min + 1);
  return { rand, pick, shuffle, between };
}

function randomFigure(h, { withColor = false } = {}) {
  const shape = h.pick(SHAPES);
  const fig = { kind: 'shape', shape, fill: h.pick(FILLS) };
  if (withColor) fig.color = h.pick(COLORS);
  // Orientation de départ seulement si elle est visible pour cette forme.
  if (ROTATABLE[shape] && h.rand(3) === 0) fig.rotation = h.pick(ROTATABLE[shape]);
  return fig;
}

// Mutation d'UN seul attribut, toujours visible à l'écran. subtle = on
// évite le changement de forme (le plus facile à repérer).
function mutate(h, fig, subtle = false) {
  const options = ['fill'];
  if (!subtle) options.push('shape', 'shape');
  if (fig.color) options.push('color');
  if (ROTATABLE[fig.shape]) options.push('rotation');
  const what = h.pick(options);
  const copy = { ...fig };
  if (what === 'fill') {
    copy.fill = h.pick(FILLS.filter((f) => f !== (fig.fill || 'solid')));
  } else if (what === 'color') {
    copy.color = h.pick(COLORS.filter((c) => c !== fig.color));
  } else if (what === 'shape') {
    copy.shape = h.pick(SHAPES.filter((s) => s !== fig.shape));
    if (!ROTATABLE[copy.shape]) delete copy.rotation;
    else if (copy.rotation && !ROTATABLE[copy.shape].includes(copy.rotation)) {
      copy.rotation = ROTATABLE[copy.shape][0];
    }
  } else {
    const angles = ROTATABLE[fig.shape].filter((a) => a !== (fig.rotation || 0));
    copy.rotation = angles.length ? h.pick(angles) : ROTATABLE[fig.shape][0];
    if (copy.rotation === (fig.rotation || 0)) delete copy.rotation;
  }
  // Filet de sécurité : une mutation ne doit jamais retomber sur l'original.
  if (figureKey(copy) === figureKey(fig)) {
    copy.fill = h.pick(FILLS.filter((f) => f !== (fig.fill || 'solid')));
  }
  return copy;
}

// n figures distinctes et différentes de `exclude` ; une part nearRatio
// est obtenue par mutation de la cible (distracteurs proches).
function distractors(h, target, n, { nearRatio = 0, subtle = false, withColor = false } = {}) {
  const out = [];
  const seen = new Set([figureKey(target)]);
  let guard = 0;
  while (out.length < n && guard++ < 1000) {
    const near = h.rand(100) < Math.round(nearRatio * 100);
    const cand = near ? mutate(h, target, subtle) : randomFigure(h, { withColor });
    const key = figureKey(cand);
    if (!seen.has(key)) { seen.add(key); out.push(cand); }
  }
  return out;
}

function numericChoices(h, expected, offsets) {
  const values = new Set([expected]);
  for (const off of h.shuffle(offsets)) {
    if (values.size >= 4) break;
    const v = expected + off;
    if (v >= 0 && !values.has(v)) values.add(v);
  }
  let extra = 1;
  while (values.size < 4) { values.add(expected + extra * 7); extra += 1; }
  const options = h.shuffle([...values]);
  return {
    choices: options.map((v) => ({ label: String(v) })),
    answer: options.indexOf(expected),
  };
}

const ARTICLES = [
  ['un cahier', 'un crayon'], ['des mangues', 'des bananes'],
  ['du riz', 'de l’huile'], ['un savon', 'une bougie'],
  ['des oranges', 'des citrons'], ['un pain', 'du fromage'],
  ['des haricots', 'du maïs'], ['une boisson', 'un jus'],
];

function genMentalMath(h, p) {
  let prompt; let expected; let check; let detail;
  if (p.operation === 'add') {
    const [a1, a2] = h.pick(ARTICLES);
    const a = 5 * h.between(3, 19); const b = 5 * h.between(2, 17);
    expected = a + b;
    prompt = `Au marché : ${a1}, ${a} gourdes ; ${a2}, ${b} gourdes. Combien paies-tu en tout ?`;
    check = { operation: 'add', operands: [a, b], expected };
    detail = `${a} + ${b} = ${expected} gourdes.`;
  } else if (p.operation === 'change') {
    const bill = h.pick([100, 250, 500]);
    const price = 5 * h.between(3, bill / 5 - 2);
    expected = bill - price;
    const [article] = h.pick(ARTICLES);
    prompt = `Tu paies ${article} à ${price} gourdes avec un billet de ${bill} gourdes. Combien te rend-on ?`;
    check = { operation: 'change', operands: [bill, price], expected };
    detail = `${bill} − ${price} = ${expected} gourdes rendues.`;
  } else if (p.operation === 'mul') {
    const qty = h.between(3, 9); const unit = 5 * h.between(3, 19);
    expected = qty * unit;
    const [article] = h.pick(ARTICLES);
    prompt = `Au marché, prix à l’unité : ${unit} gourdes pour ${article}. Combien coûtent ${qty} unités ?`;
    check = { operation: 'mul', operands: [qty, unit], expected };
    detail = `${qty} × ${unit} = ${expected} gourdes.`;
  } else { // two-step : billet − (a + b) ou (qty × unit) + extra
    if (h.rand(2) === 0) {
      const bill = h.pick([500, 1000]);
      const a = 5 * h.between(8, 40); const b = 5 * h.between(6, 30);
      expected = bill - a - b;
      const [a1, a2] = h.pick(ARTICLES);
      prompt = `Tu achètes ${a1} à ${a} gourdes et ${a2} à ${b} gourdes, et tu paies avec un billet de ${bill} gourdes. Combien te rend-on ?`;
      check = { operation: 'two-step-change', operands: [bill, a, b], expected };
      detail = `${bill} − (${a} + ${b}) = ${expected} gourdes rendues.`;
    } else {
      const qty = h.between(3, 8); const unit = 5 * h.between(4, 18);
      const extra = 5 * h.between(2, 12);
      expected = qty * unit + extra;
      const [a1, a2] = h.pick(ARTICLES);
      prompt = `Tu prends ${qty} fois ${a1} à ${unit} gourdes l’unité, plus ${a2} à ${extra} gourdes. Combien paies-tu en tout ?`;
      check = { operation: 'two-step-total', operands: [qty, unit, extra], expected };
      detail = `${qty} × ${unit} + ${extra} = ${expected} gourdes.`;
    }
  }
  const step = expected >= 200 ? 25 : expected >= 60 ? 10 : 5;
  const { choices, answer } = numericChoices(h, expected,
    [step, -step, 2 * step, -2 * step, step / 5 || 1, -(step / 5 || 1), 3 * step]);
  return { prompt, choices, answer, check, detail };
}

function genSequence(h, p) {
  let terms; let expected; let check; let detail;
  if (p.rule === 'add') {
    const start = h.between(2, 30); const d = h.between(2, 9);
    terms = Array.from({ length: 5 }, (_, i) => start + i * d);
    expected = start + 5 * d;
    check = { rule: 'add', start, step: d, terms, expected };
    detail = `On ajoute ${d} à chaque fois : le terme suivant est ${expected}.`;
  } else if (p.rule === 'mul-or-sub') {
    if (h.rand(2) === 0) {
      const start = h.between(2, 6); const m = h.pick([2, 3]);
      terms = Array.from({ length: 5 }, (_, i) => start * m ** i);
      expected = start * m ** 5;
      check = { rule: 'mul', start, factor: m, terms, expected };
      detail = `On multiplie par ${m} à chaque fois : le terme suivant est ${expected}.`;
    } else {
      const d = h.between(3, 12); const start = d * 6 + h.between(1, 20);
      terms = Array.from({ length: 5 }, (_, i) => start - i * d);
      expected = start - 5 * d;
      check = { rule: 'sub', start, step: d, terms, expected };
      detail = `On retire ${d} à chaque fois : le terme suivant est ${expected}.`;
    }
  } else if (p.rule === 'alternate') {
    if (h.rand(2) === 0) {
      const start = h.between(3, 25);
      let a = h.between(2, 9); let b = h.between(2, 9);
      if (a === b) b += 3;
      terms = [start];
      for (let i = 0; i < 5; i++) terms.push(terms[i] + (i % 2 === 0 ? a : b));
      expected = terms[5] + b; // écarts a,b,a,b,a affichés : le suivant est +b
      check = { rule: 'alternate-add', start, steps: [a, b], terms, expected };
      detail = `On ajoute en alternance ${a} puis ${b} : le terme suivant est ${expected}.`;
    } else {
      const start = h.between(2, 9); const c = h.pick([-1, 1, 2]);
      terms = [start];
      for (let i = 0; i < 4; i++) terms.push(terms[i] * 2 + c);
      expected = terms[4] * 2 + c;
      check = { rule: 'double-plus', start, constant: c, terms, expected };
      detail = `On double puis ${c >= 0 ? `on ajoute ${c}` : 'on retire 1'} : le terme suivant est ${expected}.`;
    }
  } else if (h.rand(2) === 0) { // affine : ×m + c
    const start = h.between(1, 8); const m = h.pick([2, 3]);
    const c = h.pick([-2, -1, 1, 2, 3]);
    terms = [start];
    for (let i = 0; i < 4; i++) terms.push(terms[i] * m + c);
    expected = terms[4] * m + c;
    check = { rule: 'affine', start, factor: m, constant: c, terms, expected };
    detail = `On multiplie par ${m} puis ${c >= 0 ? `on ajoute ${c}` : `on retire ${-c}`} : le terme suivant est ${expected}.`;
  } else { // écarts croissants : +d, +(d+1), +(d+2)…
    const start = h.between(2, 20); const d = h.between(1, 5);
    terms = [start];
    for (let i = 0; i < 5; i++) terms.push(terms[i] + d + i);
    expected = terms[5] + d + 5;
    check = { rule: 'growing-gaps', start, firstGap: d, terms, expected };
    detail = `L’écart grandit de 1 à chaque fois (${d}, ${d + 1}, ${d + 2}…) : le terme suivant est ${expected}.`;
  }
  const gap = Math.max(1, Math.round(Math.abs(expected) / 10));
  const { choices, answer } = numericChoices(h, expected,
    [gap, -gap, 2 * gap, -2 * gap, 1, -1, 3 * gap, 10, -10]);
  return {
    prompt: `${PROMPTS['fast-sequence']}\n${terms.join('  ·  ')}  ·  ?`,
    choices, answer, check, detail,
  };
}

const CODE_SYMBOLS = ['★', '●', '▲', '■', '◆', '♥', '✚', '☀', '☾', '♣'];

function genCodeOperation(h, p) {
  const symbols = h.shuffle(CODE_SYMBOLS).slice(0, p.pairs);
  const digits = h.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, p.pairs);
  const code = symbols.map((symbol, i) => ({ symbol, digit: digits[i] }));
  const [first, second] = h.shuffle(code).slice(0, 2);
  let expected; let ask; let detail;
  if (p.operation === 'sum') {
    expected = first.digit + second.digit;
    ask = `Combien font ${first.symbol} + ${second.symbol} ?`;
    detail = `${first.symbol} = ${first.digit} et ${second.symbol} = ${second.digit}, donc ${first.digit} + ${second.digit} = ${expected}.`;
  } else if (p.operation === 'diff') {
    const [big, small] = first.digit >= second.digit ? [first, second] : [second, first];
    expected = big.digit - small.digit;
    ask = `Combien font ${big.symbol} − ${small.symbol} ?`;
    detail = `${big.symbol} = ${big.digit} et ${small.symbol} = ${small.digit}, donc ${big.digit} − ${small.digit} = ${expected}.`;
    return finishCode(h, p, code, [big, small], expected, ask, detail);
  } else {
    expected = first.digit * second.digit;
    ask = `Combien font ${first.symbol} × ${second.symbol} ?`;
    detail = `${first.symbol} = ${first.digit} et ${second.symbol} = ${second.digit}, donc ${first.digit} × ${second.digit} = ${expected}.`;
  }
  return finishCode(h, p, code, [first, second], expected, ask, detail);
}

function finishCode(h, p, code, asked, expected, ask, detail) {
  const codeText = code.map((c) => `${c.symbol} = ${c.digit}`).join('   ·   ');
  const { choices, answer } = numericChoices(h, expected, [1, -1, 2, -2, 3, -3, 10, -10]);
  return {
    prompt: `Code : ${codeText}\n${ask} Réponds le plus vite possible.`,
    choices, answer, detail,
    check: {
      operation: p.operation, code,
      asked: asked.map((c) => c.symbol), expected,
    },
  };
}

export function instantiateSpeedExtended(definition, options = {}) {
  const rng = options.rng || Math.random;
  const h = makeHelpers(rng);
  const p = definition.params || {};
  const base = { ...definition, type: 'speed-choice' };
  const withColor = definition.level === 'Difficile' || definition.level === 'Expert';
  let out;

  if (p.kind === 'symbol-search-row') {
    const target = randomFigure(h, { withColor });
    const present = rng() < 0.5;
    const others = distractors(h, target, p.row, { nearRatio: p.nearRatio, subtle: withColor, withColor });
    const row = h.shuffle(present ? [target, ...others.slice(0, p.row - 1)] : others.slice(0, p.row));
    out = {
      stimulus: { kind: 'target-row', target, row },
      choices: [{ label: 'Oui, il est présent' }, { label: 'Non, il est absent' }],
      answer: present ? 0 : 1,
      check: { present },
      detail: `Le symbole cible ${present ? 'était bien présent' : 'était absent'} dans la rangée.`,
    };
  } else if (p.kind === 'count-in-grid') {
    const target = randomFigure(h, { withColor });
    const cellsTotal = p.cols * p.cols;
    const count = h.between(p.minCount, p.maxCount);
    const others = distractors(h, target, 8, { nearRatio: p.nearRatio, subtle: withColor, withColor });
    const cells = h.shuffle([
      ...Array.from({ length: count }, () => ({ ...target })),
      ...Array.from({ length: cellsTotal - count }, () => ({ ...h.pick(others) })),
    ]);
    const { choices, answer } = numericChoices(h, count, [1, -1, 2, -2, 3]);
    out = {
      stimulus: { kind: 'count-grid', target, cells, cols: p.cols },
      choices, answer,
      check: { count },
      detail: `Le symbole cible apparaissait exactement ${count} fois.`,
    };
  } else if (p.kind === 'compare-config') {
    const items = [];
    const seen = new Set();
    let guard = 0;
    while (items.length < p.items && guard++ < 500) {
      const fig = randomFigure(h, { withColor });
      if (!seen.has(figureKey(fig))) { seen.add(figureKey(fig)); items.push(fig); }
    }
    const same = rng() < 0.5;
    const bItems = items.map((f) => ({ ...f }));
    let changedIndex = null;
    if (!same) {
      changedIndex = h.rand(p.items);
      let mutated = mutate(h, bItems[changedIndex], p.subtle);
      let tries = 0;
      // La figure mutée ne doit pas dupliquer une autre figure de la rangée
      // (sinon l'écart deviendrait ambigu à décrire, même si la réponse
      // « différentes » resterait unique).
      while (bItems.some((f, i) => i !== changedIndex && figureKey(f) === figureKey(mutated)) && tries++ < 50) {
        mutated = mutate(h, bItems[changedIndex], p.subtle);
      }
      bItems[changedIndex] = mutated;
    }
    out = {
      stimulus: {
        kind: 'pair',
        a: { kind: 'row', items },
        b: { kind: 'row', items: bItems },
      },
      choices: [{ label: 'Identiques' }, { label: 'Différentes' }],
      answer: same ? 0 : 1,
      check: { identical: same, changedIndex },
      detail: same
        ? 'Les deux rangées étaient strictement identiques.'
        : `Les rangées différaient à la position ${changedIndex + 1}.`,
    };
  } else if (p.kind === 'intruder-position') {
    const common = randomFigure(h, { withColor });
    const odd = mutate(h, common, p.subtle);
    const position = h.rand(p.options); // index 0-based
    const items = Array.from({ length: p.options }, (_, i) =>
      (i === position ? { ...odd } : { ...common }));
    const wrongPositions = h.shuffle(
      Array.from({ length: p.options }, (_, i) => i + 1).filter((n) => n !== position + 1),
    ).slice(0, 3);
    const positions = [position + 1, ...wrongPositions].sort((a, b) => a - b);
    out = {
      figure: { kind: 'row', items },
      choices: positions.map((n) => ({ label: `Position ${n}` })),
      answer: positions.indexOf(position + 1),
      check: { position: position + 1, options: p.options },
      detail: `La figure différente était à la position ${position + 1}.`,
    };
  } else if (p.kind === 'match-model') {
    const model = randomFigure(h, { withColor });
    const wrong = distractors(h, model, p.options - 1,
      { nearRatio: 1, subtle: p.subtle, withColor });
    const figures = h.shuffle([model, ...wrong]);
    out = {
      stimulus: { kind: 'model', model },
      choices: figures.map((figure) => ({ figure })),
      answer: figures.findIndex((f) => figureKey(f) === figureKey(model)),
      check: { modelKey: figureKey(model) },
      detail: 'Une seule figure reprenait exactement la forme, le remplissage'
        + `${withColor ? ', la couleur' : ''} et l’orientation du modèle.`,
    };
  } else if (p.kind === 'code-operation') {
    out = genCodeOperation(h, p);
  } else if (p.kind === 'mental-math') {
    out = genMentalMath(h, p);
  } else if (p.kind === 'fast-sequence') {
    out = genSequence(h, p);
  } else {
    return { ...base, instantiated: true };
  }

  const { check, detail, ...rest } = out;
  return {
    ...base,
    ...rest,
    prompt: rest.prompt || definition.prompt,
    params: { ...p, check: { kind: p.kind, ...check } },
    explanation: `${definition.explanation} ${detail}`,
    instantiated: true,
  };
}

/* ---------- Vérificateur pur : re-dérivation indépendante ----------
   Relit le stimulus/les choix affichés (et, pour les types textuels, les
   opérandes de params.check, présents dans la consigne) pour déterminer
   quels index de choix sont corrects, sans utiliser instance.answer.
   Retourne { ok, errors, correctIndexes }. */
export function verifySpeedExtendedInstance(instance) {
  const errors = [];
  const check = (instance.params && instance.params.check) || {};
  const kind = check.kind || (instance.params && instance.params.kind);
  const choices = instance.choices || [];
  let correctIndexes = [];
  const labelValues = choices.map((c) => Number.parseInt(c.label, 10));

  if (kind === 'symbol-search-row') {
    const { target, row } = instance.stimulus || {};
    const present = (row || []).some((f) => figureKey(f) === figureKey(target));
    if (present !== check.present) errors.push('check.present incohérent avec la rangée');
    correctIndexes = [present ? 0 : 1];
  } else if (kind === 'count-in-grid') {
    const { target, cells } = instance.stimulus || {};
    const count = (cells || []).filter((f) => figureKey(f) === figureKey(target)).length;
    if (count !== check.count) errors.push('check.count incohérent avec la grille');
    correctIndexes = labelValues.flatMap((v, i) => (v === count ? [i] : []));
  } else if (kind === 'compare-config') {
    const { a, b } = instance.stimulus || {};
    const identical = JSON.stringify((a.items || []).map(figureKey))
      === JSON.stringify((b.items || []).map(figureKey));
    if (identical !== check.identical) errors.push('check.identical incohérent avec les rangées');
    correctIndexes = [identical ? 0 : 1];
  } else if (kind === 'intruder-position') {
    const items = (instance.figure && instance.figure.items) || [];
    const keys = items.map(figureKey);
    const counts = {};
    keys.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
    const oddIndexes = keys.flatMap((k, i) => (counts[k] === 1 ? [i] : []));
    if (oddIndexes.length !== 1) errors.push(`intrus non unique (${oddIndexes.length})`);
    else if (oddIndexes[0] + 1 !== check.position) errors.push('check.position incohérente avec la rangée');
    const pos = oddIndexes.length === 1 ? oddIndexes[0] + 1 : -1;
    correctIndexes = choices.flatMap((c, i) =>
      (Number.parseInt(String(c.label).replace(/\D/g, ''), 10) === pos ? [i] : []));
  } else if (kind === 'match-model') {
    const model = instance.stimulus && instance.stimulus.model;
    correctIndexes = choices.flatMap((c, i) =>
      (c.figure && figureKey(c.figure) === figureKey(model) ? [i] : []));
  } else if (kind === 'code-operation') {
    const digitOf = Object.fromEntries((check.code || []).map((c) => [c.symbol, c.digit]));
    const [x, y] = (check.asked || []).map((s) => digitOf[s]);
    const expected = check.operation === 'sum' ? x + y
      : check.operation === 'diff' ? x - y : x * y;
    if (expected !== check.expected) errors.push('check.expected incohérent avec le code');
    for (const c of check.code || []) {
      if (!instance.prompt.includes(`${c.symbol} = ${c.digit}`)) {
        errors.push(`code ${c.symbol} absent de la consigne`);
      }
    }
    correctIndexes = labelValues.flatMap((v, i) => (v === expected ? [i] : []));
  } else if (kind === 'mental-math') {
    const o = check.operands || [];
    const expected = {
      add: () => o[0] + o[1],
      change: () => o[0] - o[1],
      mul: () => o[0] * o[1],
      'two-step-change': () => o[0] - o[1] - o[2],
      'two-step-total': () => o[0] * o[1] + o[2],
    }[check.operation]?.();
    if (expected !== check.expected) errors.push('check.expected incohérent avec les opérandes');
    for (const v of o) {
      if (!new RegExp(`\\b${v}\\b`).test(instance.prompt)) {
        errors.push(`opérande ${v} absent de la consigne`);
      }
    }
    correctIndexes = labelValues.flatMap((v, i) => (v === expected ? [i] : []));
  } else if (kind === 'fast-sequence') {
    const next = {
      add: () => check.terms.at(-1) + check.step,
      sub: () => check.terms.at(-1) - check.step,
      mul: () => check.terms.at(-1) * check.factor,
      'alternate-add': () => check.terms.at(-1)
        + check.steps[(check.terms.length - 1) % 2],
      'double-plus': () => check.terms.at(-1) * 2 + check.constant,
      affine: () => check.terms.at(-1) * check.factor + check.constant,
      'growing-gaps': () => check.terms.at(-1) + check.firstGap + check.terms.length - 1,
    }[check.rule]?.();
    if (next !== check.expected) errors.push('check.expected incohérent avec la règle de suite');
    // Les termes affichés doivent suivre la règle depuis le départ.
    const rebuilt = [check.start];
    for (let i = 1; i < check.terms.length; i++) {
      const prev = rebuilt[i - 1];
      rebuilt.push({
        add: () => prev + check.step,
        sub: () => prev - check.step,
        mul: () => prev * check.factor,
        'alternate-add': () => prev + check.steps[(i - 1) % 2],
        'double-plus': () => prev * 2 + check.constant,
        affine: () => prev * check.factor + check.constant,
        'growing-gaps': () => prev + check.firstGap + i - 1,
      }[check.rule]());
    }
    if (JSON.stringify(rebuilt) !== JSON.stringify(check.terms)) {
      errors.push('termes de la suite incohérents avec la règle');
    }
    if (!instance.prompt.includes(check.terms.join('  ·  '))) {
      errors.push('suite affichée différente de check.terms');
    }
    correctIndexes = labelValues.flatMap((v, i) => (v === next ? [i] : []));
  } else {
    errors.push(`type inconnu : ${kind}`);
  }

  if (correctIndexes.length !== 1) {
    errors.push(`exactement une bonne réponse attendue, ${correctIndexes.length} trouvée(s)`);
  } else if (correctIndexes[0] !== instance.answer) {
    errors.push(`answer=${instance.answer} mais re-dérivation=${correctIndexes[0]}`);
  }
  // Choix deux à deux distincts (libellés ou figures).
  const choiceKeys = choices.map((c) => (c.figure ? figureKey(c.figure) : `label:${c.label}`));
  if (new Set(choiceKeys).size !== choiceKeys.length) errors.push('choix en double');
  return { ok: errors.length === 0, errors, correctIndexes };
}
