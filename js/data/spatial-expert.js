// Banque Spatiale experte (étape 36) — 75 exercices originaux, 5 sous-catégories
// × 15 : A rotation mentale 3D, B transformations spatiales, C logique
// symbolique, D raisonnement multiple, E raisonnement non verbal.
// Aucun item repris d'une batterie existante (ni Raven, ni WAIS/WISC) :
// règles génériques, contextes français neutres ou haïtiens quand c'est verbal.
//
// FORMAT : définitions concrètes au format de la banque existante
// (family 'reasoning' ; domain 'spatial' pour A/B/E, 'logic' pour C/D —
// radar 6 axes inchangé). Types 'mcq' (choices [{label}]) et 'figure'
// (figure stimulus optionnelle + choices [{figure}]), corrigés par index
// via checkAnswer() comme le reste de la banque. instantiate() actuel les
// sert tels quels (copie profonde) ; instantiateSpatialExpert() ci-dessous
// mélange en plus les choix (remappage de answer ET de params.check.options
// quand il est parallèle aux choix) et délègue les 2 définitions matrices
// (type 'matrix-gen', generator 'matrix') au générateur existant
// js/matrix-generator.js, déjà branché dans instantiate().
//
// INTÉGRATION (coordinateur) : ajouter spatialExpertBank aux banques
// 'reasoning' dans js/questions.js, brancher generator 'spatial-expert'
// sur instantiateSpatialExpert() si le mélange est souhaité, et
// incrémenter ITEM_BANK_VERSION. Niveaux : 3 Facile, 4 Intermédiaire,
// 4 Difficile, 4 Expert par sous-catégorie ; l'enfant ne sert que
// Facile/Intermédiaire (7 items par sous-catégorie, vocabulaire simple).
//
// VÉRIFIABILITÉ : chaque définition porte params.check, une description
// machine de la règle (état du cube + mouvements, transformation, AST
// logique, indices d'appariement…) permettant à js/spatial-expert.js de
// RE-DÉRIVER les choix satisfaisants indépendamment de answer, et de
// prouver qu'il y en a exactement un. Les réponses ci-dessous sont
// calculées par les builders depuis ces mêmes paramètres, jamais tapées
// à la main sans calcul.

import { instantiateMatrix } from '../matrix-generator.js';

export const SPATIAL_SUBCATEGORIES = [
  { id: 'A', code: 'rot3d', label: 'Rotation mentale 3D', domain: 'spatial',
    description: 'Cube coloré tourné/basculé dans l’espace, faces opposées, patrons et cubes empilés.' },
  { id: 'B', code: 'transfo', label: 'Transformations spatiales', domain: 'spatial',
    description: 'Rotations, miroirs, translations, pliages et symétries appliqués à des figures et des grilles.' },
  { id: 'C', code: 'symb', label: 'Logique symbolique', domain: 'logic',
    description: 'Propositions et connecteurs, implications, syllogismes, codes et ensembles.' },
  { id: 'D', code: 'multi', label: 'Raisonnement multiple', domain: 'logic',
    description: 'Contraintes combinées : appariements, ordres, problèmes en plusieurs étapes, suites mixtes.' },
  { id: 'E', code: 'nonverb', label: 'Raisonnement non verbal', domain: 'spatial',
    description: 'Matrices, analogies de figures, suites visuelles, superpositions et structures.' },
];

const SUB = Object.fromEntries(SPATIAL_SUBCATEGORIES.map((s) => [s.id, s]));
const LEVELS15 = [
  'Facile', 'Facile', 'Facile',
  'Intermédiaire', 'Intermédiaire', 'Intermédiaire', 'Intermédiaire',
  'Difficile', 'Difficile', 'Difficile', 'Difficile',
  'Expert', 'Expert', 'Expert', 'Expert',
];
const SECONDS = { Facile: 45, 'Intermédiaire': 60, Difficile: 90, Expert: 120 };

const F = (shape, opts = {}) => ({ kind: 'shape', shape, ...opts });
const ROW = (items) => ({ kind: 'row', items });
const MAT = (cells) => ({ kind: 'matrix', cells });
const GRID = (marks, rows = 3, cols = 3) => ({ kind: 'grid', rows, cols, marks });
const CUBE = (top, left, right) => ({ kind: 'cube', top, left, right });
const COMP = (items) => ({ kind: 'composite', items });
const slotFig = (shape, slot, opts = {}) => ({ kind: 'shape', shape, slot, ...opts });
const L = (label) => ({ label });
const FG = (figure) => ({ figure });

// Position de la bonne réponse : rotation déterministe équilibrée
// (chaque position ~1/4 des items, décalée par sous-catégorie).
const POS = [1, 3, 0, 2];
function assemble(subId, index, type, prompt, correct, distractors, explanation, check, extra = {}) {
  const sub = SUB[subId];
  const level = LEVELS15[index];
  const pos = POS[(index + 'ABCDE'.indexOf(subId)) % 4];
  const choices = [...distractors];
  choices.splice(pos, 0, correct);
  // params.check.options (logique symbolique) est parallèle aux choix :
  // le builder le fournit dans l'ordre [correct, ...distracteurs], on le
  // permute ici comme les choix.
  const checkCopy = JSON.parse(JSON.stringify(check));
  if (Array.isArray(checkCopy.options)) {
    const opts = [...checkCopy.options.slice(1)];
    opts.splice(pos, 0, checkCopy.options[0]);
    checkCopy.options = opts;
  }
  return {
    id: `spx-${sub.code}-${String(index + 1).padStart(2, '0')}`,
    family: 'reasoning', domain: sub.domain, type, level,
    category: sub.label, subcategory: sub.label,
    spatialModule: subId, generator: 'spatial-expert',
    prompt, choices, answer: pos, explanation,
    recommendedSec: SECONDS[level],
    params: { kind: check.kind, check: checkCopy },
    ...extra,
  };
}

/* ================= A. Rotation mentale 3D =================
   Même modèle que js/generators-extended.js : état {U,D,L,oL,R,oR}
   (dessus, dessous, gauche visible, opposée cachée, droite visible,
   opposée cachée), rotations = permutations cohérentes des 6 faces.
   Les paires opposées sont données dans la consigne quand une face
   cachée doit être déduite : la réponse est toujours déterminée. */
const COLORS = [
  { name: 'rouge', hex: '#e53935' }, { name: 'bleu', hex: '#1e88e5' },
  { name: 'jaune', hex: '#f9a825' }, { name: 'vert', hex: '#43a047' },
  { name: 'orange', hex: '#fb8c00' }, { name: 'violet', hex: '#8e24aa' },
  { name: 'rose', hex: '#ec407a' }, { name: 'turquoise', hex: '#00acc1' },
  { name: 'marron', hex: '#6d4c41' }, { name: 'gris', hex: '#757575' },
];
// 6 couleurs distinctes, décalage déterministe par item.
function cubeState(offset) {
  const c = Array.from({ length: 6 }, (_, i) => COLORS[(offset + i) % COLORS.length]);
  return { U: c[0], D: c[1], L: c[2], oL: c[3], R: c[4], oR: c[5] };
}
const MOVES = {
  // Quart de tour vu du dessus, sens horaire : la droite passe à gauche.
  yawCW: (s) => ({ U: s.U, D: s.D, L: s.R, oL: s.oR, R: s.oL, oR: s.L }),
  yawCCW: (s) => ({ U: s.U, D: s.D, L: s.oR, oL: s.R, R: s.L, oR: s.oL }),
  // Bascule : dessus → gauche, gauche → dessous, droite inchangée.
  roll: (s) => ({ U: s.oL, D: s.L, L: s.U, oL: s.D, R: s.R, oR: s.oR }),
  // Bascule : gauche inchangée, droite → dessus, dessous → droite.
  pitch: (s) => ({ U: s.R, D: s.oR, L: s.L, oL: s.oL, R: s.D, oR: s.U }),
};
const MOVE_TEXT = {
  yawCW: 'on le tourne d’un quart de tour vers la droite, vu du dessus (le dessus ne change pas, la face de droite passe à gauche)',
  yawCCW: 'on le tourne d’un quart de tour vers la gauche, vu du dessus (le dessus ne change pas, la face de gauche passe à droite)',
  roll: 'on le fait basculer : la face du dessus passe à gauche, la face de gauche passe dessous, la face de droite reste à droite',
  pitch: 'on le fait basculer : la face de gauche ne bouge pas, la face de droite passe dessus, la face du dessous passe à droite',
};
const applyMoves = (state, moves) => moves.reduce((s, m) => MOVES[m](s), state);
const cubeFig = (s) => CUBE(s.U.hex, s.L.hex, s.R.hex);
const pairsText = (s) =>
  `Faces opposées : ${s.U.name} ↔ ${s.D.name}, ${s.L.name} ↔ ${s.oL.name}, ${s.R.name} ↔ ${s.oR.name}.`;
const stateCheck = (s) => Object.fromEntries(
  Object.entries(s).map(([k, v]) => [k, { name: v.name, hex: v.hex }]));

// Distracteurs cube impossibles / non obtenus : miroir gauche-droite,
// dessus remplacé par sa face opposée, échange dessus-gauche.
const cubeDistractors = (s) => [
  FG(CUBE(s.U.hex, s.R.hex, s.L.hex)),
  FG(CUBE(s.D.hex, s.L.hex, s.R.hex)),
  FG(CUBE(s.L.hex, s.U.hex, s.R.hex)),
];

function cubeMovesItem(index, offset, moves, intro) {
  const state = cubeState(offset);
  const after = applyMoves(state, moves);
  const steps = moves.map((m, i) => `${i + 1}. ${MOVE_TEXT[m]}`).join(' ; ');
  return assemble('A', index, 'figure',
    `${intro} ${pairsText(state)}\nMouvements : ${steps}.\nQuel cube obtient-on à la fin ?`,
    FG(cubeFig(after)), cubeDistractors(after),
    `En suivant les mouvements un par un, on arrive à : dessus ${after.U.name}, `
    + `gauche ${after.L.name}, droite ${after.R.name}. Les autres cubes sont des `
    + 'arrangements impossibles pour ce cube (miroir ou face opposée visible au mauvais endroit).',
    { kind: 'cube-moves', state: stateCheck(state), moves },
    { figure: cubeFig(state) });
}

function cubeFaceItem(index, offset, moves, face, prompt, explanation) {
  const state = cubeState(offset);
  const after = applyMoves(state, moves);
  const others = [state.U, state.L, state.R, state.D, state.oL, state.oR]
    .filter((c) => c.name !== after[face].name).slice(0, 3);
  return assemble('A', index, 'mcq', prompt(state),
    L(after[face].name), others.map((c) => L(c.name)),
    explanation(state, after),
    { kind: 'cube-face', state: stateCheck(state), moves, face },
    { figure: cubeFig(state) });
}

// Patron de cube : positions "ligne,colonne" -> couleur. La face opposée
// est calculée par pliage (repères 3D propagés de case en case).
function netOpposite(net, queryName) {
  const cells = Object.entries(net).map(([k, name]) => {
    const [r, c] = k.split(',').map(Number);
    return { r, c, name };
  });
  const byPos = new Map(cells.map((c) => [`${c.r},${c.c}`, c]));
  const neg = (v) => v.map((x) => -x);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const frames = new Map();
  const start = cells[0];
  frames.set(`${start.r},${start.c}`, { n: [0, 0, 1], up: [0, 1, 0] });
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    const { n, up } = frames.get(`${cur.r},${cur.c}`);
    const right = cross(up, n);
    const neigh = [
      { dr: -1, dc: 0, n: up, up: neg(n) },
      { dr: 1, dc: 0, n: neg(up), up: n },
      { dr: 0, dc: 1, n: right, up },
      { dr: 0, dc: -1, n: neg(right), up },
    ];
    for (const nb of neigh) {
      const key = `${cur.r + nb.dr},${cur.c + nb.dc}`;
      if (byPos.has(key) && !frames.has(key)) {
        frames.set(key, { n: nb.n, up: nb.up });
        queue.push(byPos.get(key));
      }
    }
  }
  const q = cells.find((c) => c.name === queryName);
  const qn = frames.get(`${q.r},${q.c}`).n;
  const opp = cells.find((c) => {
    const cn = frames.get(`${c.r},${c.c}`).n;
    return cn[0] === -qn[0] && cn[1] === -qn[1] && cn[2] === -qn[2];
  });
  return opp.name;
}

function netItem(index, net, query, explanation) {
  const answerName = netOpposite(net, query);
  const others = Object.values(net).filter((n) => n !== query && n !== answerName).slice(0, 3);
  const rows = Math.max(...Object.keys(net).map((k) => Number(k.split(',')[0]))) + 1;
  const cols = Math.max(...Object.keys(net).map((k) => Number(k.split(',')[1]))) + 1;
  const marks = {};
  for (const [k, name] of Object.entries(net)) {
    const [r, c] = k.split(',').map(Number);
    const color = COLORS.find((x) => x.name === name);
    marks[r * cols + c] = F('square', { color: color.hex, size: 1.2 });
  }
  return assemble('A', index, 'mcq',
    `Voici le patron d’un cube coloré, dessiné à plat (chaque case est une face ; `
    + `de gauche à droite et de haut en bas : ${Object.entries(net)
      .sort(([a], [b]) => a.localeCompare(b)).map(([, n]) => n).join(', ')}). `
    + `Une fois le cube plié, quelle face se retrouve à l’opposé de la face ${query} ?`,
    L(answerName), others.map(L), explanation,
    { kind: 'net-opposite', net, query },
    { figure: GRID(marks, rows, cols) });
}

const A_ITEMS = [
  cubeFaceItem(0, 0, [], 'U',
    () => 'Regarde ce cube coloré : de quelle couleur est sa face du dessus ?',
    (s) => `La face du dessus est ${s.U.name} ; à gauche on voit le ${s.L.name}, à droite le ${s.R.name}.`),
  cubeFaceItem(1, 2, [], 'R',
    () => 'Regarde ce cube coloré : de quelle couleur est sa face de droite ?',
    (s) => `La face visible de droite est ${s.R.name} ; le dessus est ${s.U.name}, la gauche ${s.L.name}.`),
  cubeMovesItem(2, 4, ['yawCW'], 'Imagine ce cube sur une table.'),
  cubeMovesItem(3, 1, ['yawCCW'], 'Imagine ce cube sur une table.'),
  cubeFaceItem(4, 3, ['roll'], 'U',
    (s) => `${pairsText(s)} On fait basculer le cube : la face du dessus passe à gauche, `
      + 'la face de gauche passe dessous, la face de droite reste à droite. '
      + 'Quelle couleur se retrouve sur le dessus ?',
    (s, a) => `Le nouveau dessus est la face opposée à l’ancienne face de gauche (${s.L.name}), donc le ${a.U.name}.`),
  netItem(5,
    { '0,1': 'rouge', '1,0': 'bleu', '1,1': 'jaune', '1,2': 'vert', '2,1': 'orange', '3,1': 'violet' },
    'jaune',
    'Dans ce patron en croix, la face jaune est au centre : en pliant, la face violette, '
    + 'deux cases plus bas, vient se placer en face d’elle.'),
  cubeMovesItem(6, 5, ['pitch'], 'Imagine ce cube sur une table.'),
  cubeMovesItem(7, 6, ['yawCW', 'roll'], 'Deux mouvements enchaînés, sans remettre le cube en place entre les deux.'),
  // Cube possible ou impossible (chiralité) : un seul choix est une vraie
  // rotation du cube de départ.
  (() => {
    const state = cubeState(7);
    const rotated = applyMoves(state, ['roll', 'yawCW']);
    return assemble('A', 8, 'figure',
      `${pairsText(state)}\nOn a tourné ce cube dans tous les sens, sans le démonter. `
      + 'Un seul des quatre cubes ci-dessous peut être le même cube après rotation. Lequel ?',
      FG(cubeFig(rotated)), cubeDistractors(rotated),
      `Le bon cube garde les mêmes paires opposées et la même orientation relative des faces `
      + `(dessus ${rotated.U.name}, gauche ${rotated.L.name}, droite ${rotated.R.name}). `
      + 'Les autres sont des images en miroir ou montrent une face opposée au mauvais endroit : '
      + 'aucune rotation ne peut les produire.',
      { kind: 'cube-reachable', state: stateCheck(state) },
      { figure: cubeFig(state) });
  })(),
  netItem(9,
    { '0,0': 'turquoise', '0,1': 'rouge', '1,1': 'bleu', '2,1': 'jaune', '2,2': 'vert', '3,2': 'rose' },
    'bleu',
    'En pliant ce patron en escalier, la face bleue se retrouve en face de la face rose : '
    + 'les deux faces sont séparées par un « coude » du patron.'),
  cubeMovesItem(10, 8, ['roll', 'pitch'], 'Deux bascules enchaînées.'),
  cubeMovesItem(11, 9, ['yawCW', 'roll', 'yawCCW'], 'Trois mouvements enchaînés : suis chaque face pas à pas.'),
  (() => {
    const state = cubeState(3);
    const rotated = applyMoves(state, ['pitch', 'pitch', 'roll']);
    return assemble('A', 12, 'figure',
      `${pairsText(state)}\nUn seul des quatre cubes ci-dessous est ce même cube après une `
      + 'rotation dans l’espace. Lequel ? (Attention aux images en miroir.)',
      FG(cubeFig(rotated)), cubeDistractors(rotated),
      `Seul le cube dessus ${rotated.U.name}, gauche ${rotated.L.name}, droite ${rotated.R.name} `
      + 'respecte à la fois les paires opposées et le sens de rotation des trois faces visibles.',
      { kind: 'cube-reachable', state: stateCheck(state) },
      { figure: cubeFig(state) });
  })(),
  cubeMovesItem(13, 2, ['pitch', 'roll', 'yawCW', 'pitch'],
    'Quatre mouvements enchaînés : note la position des trois faces visibles après chaque étape.'),
  assemble('A', 14, 'mcq',
    'On empile des cubes en couches pleines, comme des caisses au marché : la couche du bas '
    + 'fait 4 cubes sur 3, la couche du milieu 3 cubes sur 2, et on pose encore 2 cubes tout '
    + 'en haut. Combien de cubes y a-t-il en tout, y compris ceux qu’on ne voit pas ?',
    L('20 cubes'), [L('18 cubes'), L('22 cubes'), L('16 cubes')],
    'Bas : 4 × 3 = 12. Milieu : 3 × 2 = 6. Haut : 2. Total : 12 + 6 + 2 = 20 cubes.',
    { kind: 'arith', expr: ['+', ['*', 4, 3], ['*', 3, 2], 2] }),
];

/* ================= B. Transformations spatiales =================
   check 'shape-transform' : base + ops appliquées dans l’ordre.
   ops : {rotate:degrés} {mirror:'vertical'|'horizontal'} {fill:'solid'|…}
         {countDelta:n} {size:valeur}
   check 'grid-marks' : objets {shape, fill?, start:[r,c], ops} sur grille
   carrée ; ops : ['move',dr,dc] ['mirrorV'] ['mirrorH'] ['rot90cw']
   ['transpose'] (réflexion sur la diagonale principale).
   check 'fold' : trous percés dans une feuille pliée, dépliée ensuite. */
function transformShape(base, ops) {
  const fig = { ...base };
  for (const op of ops) {
    if (op.rotate) fig.rotation = ((fig.rotation || 0) + op.rotate) % 360;
    if (op.mirror === 'vertical') fig.rotation = (180 - (fig.rotation || 0) + 360) % 360;
    if (op.mirror === 'horizontal') fig.rotation = (-(fig.rotation || 0) + 360) % 360;
    if (op.fill) fig.fill = op.fill;
    if (op.countDelta) fig.count = (fig.count || 1) + op.countDelta;
    if (op.size) fig.size = op.size;
  }
  if (!fig.rotation) delete fig.rotation;
  if (fig.count === 1) delete fig.count;
  return fig;
}
function shapeTransformItem(index, base, ops, prompt, distractors, explanation) {
  const correct = transformShape(base, ops);
  return assemble('B', index, 'figure', prompt,
    FG(correct), distractors.map(FG), explanation,
    { kind: 'shape-transform', base, ops },
    { figure: base });
}

function gridMarksFigure(objects, rows, cols) {
  const marks = {};
  for (const o of objects) {
    marks[o.at[0] * cols + o.at[1]] = F(o.shape, o.fill ? { fill: o.fill } : {});
  }
  return GRID(marks, rows, cols);
}
function applyGridOps(start, ops, rows, cols) {
  let [r, c] = start;
  for (const op of ops) {
    if (op[0] === 'move') { r += op[1]; c += op[2]; }
    else if (op[0] === 'mirrorV') c = cols - 1 - c;
    else if (op[0] === 'mirrorH') r = rows - 1 - r;
    else if (op[0] === 'rot90cw') { const t = r; r = c; c = rows - 1 - t; }
    else if (op[0] === 'transpose') { const t = r; r = c; c = t; }
  }
  return [r, c];
}
function gridMarksItem(index, rows, cols, objects, prompt, distractorAt, explanation) {
  const startObjs = objects.map((o) => ({ ...o, at: o.start }));
  const endObjs = objects.map((o) => ({ ...o, at: applyGridOps(o.start, o.ops, rows, cols) }));
  const distractors = distractorAt.map((ats) =>
    FG(gridMarksFigure(objects.map((o, i) => ({ ...o, at: ats[i] })), rows, cols)));
  return assemble('B', index, 'figure', prompt,
    FG(gridMarksFigure(endObjs, rows, cols)), distractors, explanation,
    { kind: 'grid-marks', rows, cols, objects },
    { figure: gridMarksFigure(startObjs, rows, cols) });
}

function foldItem(index, rows, cols, holes, fold, prompt, distractorSets, explanation) {
  const reflect = ([r, c]) => {
    if (fold === 'vertical') return [r, cols - 1 - c];
    if (fold === 'horizontal') return [rows - 1 - r, c];
    if (fold === 'both') return [rows - 1 - r, cols - 1 - c];
    return [c, r]; // diagonal
  };
  const all = new Set();
  for (const h of holes) {
    all.add(h.join(','));
    const m = reflect(h);
    all.add(m.join(','));
    if (fold === 'both') {
      all.add([h[0], cols - 1 - h[1]].join(','));
      all.add([rows - 1 - h[0], h[1]].join(','));
    }
  }
  const figOf = (set) => {
    const marks = {};
    for (const k of set) {
      const [r, c] = k.split(',').map(Number);
      marks[r * cols + c] = F('circle', { size: 0.7 });
    }
    return GRID(marks, rows, cols);
  };
  return assemble('B', index, 'figure', prompt,
    FG(figOf(all)), distractorSets.map((s) => FG(figOf(new Set(s.map((p) => p.join(',')))))),
    explanation,
    { kind: 'fold', rows, cols, holes, fold });
}

const B_ITEMS = [
  shapeTransformItem(0, F('arrow'), [{ rotate: 90 }],
    'La flèche tourne d’un quart de tour dans le sens des aiguilles d’une montre. Quelle figure obtient-on ?',
    [F('arrow'), F('arrow', { rotation: 180 }), F('arrow', { rotation: 270 })],
    'Un quart de tour dans le sens des aiguilles d’une montre : la flèche qui pointait à droite pointe maintenant en bas.'),
  gridMarksItem(1, 3, 3,
    [{ shape: 'star', start: [1, 0], ops: [['move', 0, 2]] }],
    'L’étoile avance de 2 cases vers la droite, sur la même ligne. Où arrive-t-elle ?',
    [[[1, 1]], [[0, 2]], [[2, 2]]],
    'L’étoile part du milieu de la colonne de gauche et avance de 2 cases : elle arrive au milieu de la colonne de droite.'),
  shapeTransformItem(2, F('arrow'), [{ mirror: 'vertical' }],
    'On place un miroir vertical à droite de la flèche. Quelle est son image dans le miroir ?',
    [F('arrow'), F('arrow', { rotation: 90 }), F('arrow', { rotation: 270 })],
    'Un miroir vertical inverse la gauche et la droite : la flèche qui pointait à droite pointe maintenant à gauche.'),
  shapeTransformItem(3, F('arrow', { rotation: 45 }), [{ mirror: 'vertical' }],
    'La flèche pointe en bas à droite (45°). On la reflète dans un miroir vertical. Où pointe son image ?',
    [F('arrow', { rotation: 45 }), F('arrow', { rotation: 225 }), F('arrow', { rotation: 315 })],
    'Le miroir vertical échange gauche et droite sans changer le haut/bas : 45° devient 180° − 45° = 135°, en bas à gauche.'),
  gridMarksItem(4, 4, 4,
    [{ shape: 'circle', start: [0, 0], ops: [['move', 2, 1]] },
     { shape: 'square', fill: 'outline', start: [3, 3], ops: [['move', -2, -1]] }],
    'Le cercle descend de 2 cases et avance de 1 case à droite. Le carré monte de 2 cases et recule de 1 case à gauche. Quelle grille obtient-on ?',
    [[[3, 1], [1, 2]], [[1, 1], [1, 2]], [[2, 1], [2, 2]]],
    'Cercle : (ligne 1, colonne 1) → (ligne 3, colonne 2). Carré : (ligne 4, colonne 4) → (ligne 2, colonne 3).'),
  foldItem(5, 4, 4, [[1, 0]], 'vertical',
    'On plie une feuille carrée en deux, bord gauche sur bord droit, puis on perce un trou '
    + 'à travers les deux épaisseurs, sur la deuxième ligne en partant du haut, tout à gauche '
    + 'de la feuille pliée. On déplie : où sont les trous ? (La grille montre la feuille dépliée, 4 lignes × 4 colonnes.)',
    [[[1, 0]], [[1, 0], [2, 0]], [[1, 0], [1, 2]]],
    'Le trou perce les deux épaisseurs : une fois dépliée, la feuille a deux trous symétriques '
    + 'par rapport au pli vertical, sur la deuxième ligne, aux deux extrémités.'),
  shapeTransformItem(6, F('triangle', { fill: 'outline' }),
    [{ rotate: 180 }, { fill: 'solid' }],
    'Le triangle en contour pivote d’un demi-tour, puis on le remplit entièrement. Quelle figure obtient-on ?',
    [F('triangle', { fill: 'outline', rotation: 180 }), F('triangle'),
     F('triangle', { fill: 'half', rotation: 180 })],
    'Demi-tour : la pointe passe en bas. Remplissage : le triangle devient plein. Les deux changements doivent être présents.'),
  gridMarksItem(7, 4, 4,
    [{ shape: 'diamond', start: [0, 1], ops: [['rot90cw']] }],
    'On fait pivoter toute la grille d’un quart de tour dans le sens des aiguilles d’une montre, '
    + 'comme une photo qu’on tourne. Où se retrouve le losange ?',
    [[[1, 0]], [[2, 3]], [[3, 2]]],
    'Le losange est sur la première ligne, deuxième colonne. Après un quart de tour horaire, '
    + 'le haut devient la droite : il arrive sur la deuxième ligne, dernière colonne.'),
  foldItem(8, 4, 4, [[0, 1]], 'both',
    'On plie une feuille carrée en quatre (d’abord bord gauche sur bord droit, puis bord du '
    + 'haut sur bord du bas), puis on perce un trou à travers les quatre épaisseurs, près du '
    + 'coin où se croisent les plis mais décalé d’une case. On déplie complètement : où sont les trous ? '
    + '(Grille 4 × 4 : le trou percé correspond, une fois déplié, à la première ligne, deuxième colonne.)',
    [[[0, 1], [0, 2]], [[0, 1], [3, 1]], [[0, 1], [0, 2], [3, 2]]],
    'Quatre épaisseurs percées = quatre trous, symétriques par rapport aux deux plis : '
    + 'première et dernière lignes, deuxième et troisième colonnes.'),
  shapeTransformItem(9, F('arrow', { rotation: 45 }),
    [{ mirror: 'vertical' }, { rotate: 90 }],
    'La flèche pointe en bas à droite (45°). D’abord on la reflète dans un miroir vertical, '
    + 'puis on la fait pivoter d’un quart de tour dans le sens des aiguilles d’une montre. Où pointe-t-elle à la fin ?',
    [F('arrow', { rotation: 135 }), F('arrow', { rotation: 45 }), F('arrow', { rotation: 315 })],
    'Miroir vertical : 45° → 135° (bas-gauche). Quart de tour horaire : 135° + 90° = 225° (haut-gauche).'),
  gridMarksItem(10, 4, 4,
    [{ shape: 'star', start: [0, 2], ops: [['transpose']] },
     { shape: 'heart', fill: 'outline', start: [3, 1], ops: [['transpose']] }],
    'On reflète la grille dans sa diagonale principale (de haut-gauche à bas-droite), comme '
    + 'si on la pliait le long de cette diagonale. Où arrivent l’étoile et le cœur ?',
    [[[2, 0], [1, 2]], [[0, 1], [2, 3]], [[2, 3], [0, 1]]],
    'La réflexion diagonale échange lignes et colonnes : étoile (ligne 1, colonne 3) → (ligne 3, colonne 1) ; '
    + 'cœur (ligne 4, colonne 2) → (ligne 2, colonne 4).'),
  // Composite pivoté puis reflété (slots 2×2).
  (() => {
    const items = [slotFig('circle', 0), slotFig('triangle', 1, { fill: 'outline' }),
      slotFig('square', 3, { fill: 'half' })];
    const rot90 = (slot) => [1, 3, 0, 2][slot];
    const mirV = (slot) => [1, 0, 3, 2][slot];
    const apply = (list, fn) => list.map((it) => ({ ...it, slot: fn(it.slot) }));
    const correct = COMP(apply(apply(items, rot90), mirV));
    const distractors = [
      COMP(apply(items, rot90)),
      COMP(apply(items, mirV)),
      COMP(items),
    ];
    return assemble('B', 11, 'figure',
      'La figure composée pivote d’un quart de tour dans le sens des aiguilles d’une montre, '
      + 'puis on la reflète dans un miroir vertical. Quelle figure obtient-on ?',
      FG(correct), distractors.map(FG),
      'Suis chaque élément : le cercle plein part en haut à gauche, la rotation l’envoie en haut '
      + 'à droite, puis le miroir le ramène en haut à gauche ; le triangle et le carré échangent '
      + 'leurs coins en bas. Seule une figure respecte les deux étapes.',
      { kind: 'composite-transform', items, ops: ['rot90cw', 'mirrorV'] },
      { figure: COMP(items) });
  })(),
  gridMarksItem(12, 4, 4,
    [{ shape: 'circle', start: [0, 3], ops: [['mirrorH']] },
     { shape: 'square', fill: 'outline', start: [1, 0], ops: [['move', 1, 2]] },
     { shape: 'star', start: [3, 3], ops: [['rot90cw']] }],
    'Trois objets, trois règles : le cercle se reflète dans un miroir horizontal (haut ↔ bas), '
    + 'le carré descend de 1 case et avance de 2 cases à droite, et l’étoile suit la rotation '
    + 'd’un quart de tour horaire de toute la grille. Quelle grille obtient-on ?',
    [[[3, 3], [2, 2], [0, 0]], [[3, 0], [2, 2], [0, 3]], [[0, 0], [2, 2], [3, 0]]],
    'Cercle (ligne 1, colonne 4) → miroir horizontal → (ligne 4, colonne 4). '
    + 'Carré (ligne 2, colonne 1) → (ligne 3, colonne 3). '
    + 'Étoile (ligne 4, colonne 4) → quart de tour horaire → (ligne 4, colonne 1).'),
  foldItem(13, 4, 4, [[0, 2], [1, 3]], 'diagonal',
    'On plie une feuille carrée le long de sa diagonale (coin haut-gauche sur coin bas-droite), '
    + 'puis on perce deux trous à travers les deux épaisseurs. Une fois dépliée, les trous '
    + 'percés correspondent aux positions première ligne/troisième colonne et deuxième ligne/'
    + 'quatrième colonne. Où sont tous les trous de la feuille dépliée ?',
    [[[0, 2], [1, 3]], [[0, 2], [1, 3], [3, 0], [2, 1]], [[0, 2], [1, 3], [2, 0]]],
    'Chaque trou a son symétrique par rapport à la diagonale (lignes et colonnes échangées) : '
    + '(1,3) ↔ (3,1) et (2,4) ↔ (4,2), soit quatre trous en tout.'),
  shapeTransformItem(14, F('triangle', { count: 2, fill: 'outline' }),
    [{ rotate: 180 }, { fill: 'half' }, { countDelta: 2 }],
    'On transforme la figure en trois temps : demi-tour, remplissage semi-transparent, '
    + 'et on double le nombre de triangles. Quelle figure obtient-on ?',
    [F('triangle', { count: 4, fill: 'half' }),
     F('triangle', { count: 2, fill: 'half', rotation: 180 }),
     F('triangle', { count: 4, fill: 'solid', rotation: 180 })],
    'Il faut les trois changements ensemble : 4 triangles, semi-transparents, pointe en bas. '
    + 'Chaque autre figure en oublie ou en déforme un.'),
];

/* ================= C. Logique symbolique =================
   AST de propositions : ['var','P'] ['not',x] ['and',x,y] ['or',x,y]
   ['imp',x,y] ['iff',x,y]. check 'formula' : évaluer chaque option sous
   vars (ou mode 'tautology' : vraie sous toutes les affectations).
   check 'entailment' : prémisses + options ; une option est satisfaisante
   si elle est vraie dans tous les modèles des prémisses ; l'option
   {unknown: ast} l'est si ast n'est ni forcée vraie ni forcée fausse.
   check 'syllogism' : prémisses/conclusions {type:'all'|'none'|'some',a,b}
   sur 3 ensembles, vérifiées par énumération des régions de Venn
   (sémantique moderne : « tous les A sont B » n'affirme pas que A existe).
   Dans les trois cas, params.check.options est parallèle aux choix. */
const V = (n) => ['var', n];
const NOT = (x) => ['not', x];
const AND = (x, y) => ['and', x, y];
const OR = (x, y) => ['or', x, y];
const IMP = (x, y) => ['imp', x, y];

function formulaItem(index, prompt, labels, options, check, explanation) {
  return assemble('C', index, 'mcq', prompt,
    L(labels[0]), labels.slice(1).map(L), explanation,
    { kind: 'formula', ...check, options });
}
function entailmentItem(index, prompt, labels, premises, options, explanation) {
  return assemble('C', index, 'mcq', prompt,
    L(labels[0]), labels.slice(1).map(L), explanation,
    { kind: 'entailment', premises, options });
}

const C_ITEMS = [
  formulaItem(0,
    'P est vraie et Q est fausse. Une seule des propositions suivantes est vraie. Laquelle ?\n'
    + '(∧ = « et », ∨ = « ou », ¬ = « non », → = « si… alors… »)',
    ['P ∨ Q', 'P ∧ Q', '¬P', 'P → Q'],
    [OR(V('P'), V('Q')), AND(V('P'), V('Q')), NOT(V('P')), IMP(V('P'), V('Q'))],
    { vars: { P: true, Q: false } },
    'P ∨ Q est vraie dès qu’une des deux est vraie, et P l’est. P ∧ Q exigerait Q vraie, '
    + '¬P est fausse, et P → Q est fausse quand P est vraie mais Q fausse.'),
  assemble('C', 1, 'mcq',
    'Dans un code secret, chaque lettre est remplacée par un symbole : A = ●, B = ▲, '
    + 'C = ■, E = ★, L = ◆, O = ♥, R = ✚, S = ☾, T = ✿.\nQue signifie le message ★ ◆ ● ✿ ?',
    L('ELAT'), [L('ALET'), L('ELTA'), L('OLAT')],
    '★ = E, ◆ = L, ● = A, ✿ = T : le message se lit ELAT, lettre par lettre, dans l’ordre.',
    { kind: 'code', map: { A: '●', B: '▲', C: '■', E: '★', L: '◆', O: '♥', R: '✚', S: '☾', T: '✿' },
      code: '★◆●✿' }),
  assemble('C', 2, 'mcq',
    'Au marché, dans un groupe de 20 enfants, 12 aiment les mangues, 9 aiment les oranges, '
    + 'et 4 aiment les deux fruits. Combien d’enfants aiment au moins un des deux fruits ?',
    L('17 enfants'), [L('21 enfants'), L('13 enfants'), L('16 enfants')],
    '12 + 9 = 21, mais les 4 enfants qui aiment les deux fruits ont été comptés deux fois : '
    + '21 − 4 = 17 enfants aiment au moins un des deux fruits.',
    { kind: 'set-count', ask: 'union', a: 12, b: 9, both: 4 }),
  entailmentItem(3,
    'Règle du club de lecture : si Naika vient (P), alors Widson vient aussi (Q). '
    + 'Aujourd’hui, Widson n’est pas venu. Que peut-on conclure à coup sûr ?',
    ['Naika n’est pas venue non plus',
     'Naika est venue quand même',
     'On ne peut rien conclure sur Naika',
     'Widson viendra demain'],
    [IMP(V('P'), V('Q')), NOT(V('Q'))],
    [NOT(V('P')), V('P'), { unknown: V('P') }, V('R')],
    'Si Naika était venue, Widson serait venu aussi. Comme Widson n’est pas venu, '
    + 'Naika n’a pas pu venir : c’est le raisonnement par contraposée.'),
  assemble('C', 4, 'mcq',
    'On sait deux choses : tous les chiens sont des mammifères, et tous les mammifères '
    + 'sont des animaux. Quelle conclusion est certaine ?',
    L('Tous les chiens sont des animaux'),
    [L('Tous les animaux sont des chiens'),
     L('Tous les mammifères sont des chiens'),
     L('Aucun chien n’est un animal')],
    'Les chiens sont dans l’ensemble des mammifères, lui-même dans celui des animaux : '
    + 'tout chien est donc un animal. Les conclusions inverses ne sont pas forcées.',
    { kind: 'syllogism', sets: ['chiens', 'mammifères', 'animaux'],
      premises: [{ type: 'all', a: 'chiens', b: 'mammifères' },
                 { type: 'all', a: 'mammifères', b: 'animaux' }],
      options: [{ type: 'all', a: 'chiens', b: 'animaux' },
                { type: 'all', a: 'animaux', b: 'chiens' },
                { type: 'all', a: 'mammifères', b: 'chiens' },
                { type: 'none', a: 'chiens', b: 'animaux' }] }),
  formulaItem(5,
    'P est vraie, Q est vraie et R est fausse. Une seule proposition est vraie. Laquelle ?',
    ['(P ∧ Q) → ¬R', '(P ∧ R) ∨ ¬Q', '¬(P ∨ Q)', 'Q → R'],
    [IMP(AND(V('P'), V('Q')), NOT(V('R'))),
     OR(AND(V('P'), V('R')), NOT(V('Q'))),
     NOT(OR(V('P'), V('Q'))),
     IMP(V('Q'), V('R'))],
    { vars: { P: true, Q: true, R: false } },
    'P ∧ Q est vraie et ¬R aussi, donc l’implication (P ∧ Q) → ¬R est vraie. '
    + 'Les autres contiennent toutes un morceau faux qui les rend fausses.'),
  assemble('C', 6, 'mcq',
    'Ketia est plus grande que Darline. Darline est plus grande que Widson. '
    + 'Naika est plus petite que Widson. Qui est la plus grande des quatre ?',
    L('Ketia'), [L('Darline'), L('Widson'), L('Naika')],
    'L’ordre complet est forcé : Ketia > Darline > Widson > Naika. La plus grande est Ketia.',
    { kind: 'ordering', people: ['Ketia', 'Darline', 'Widson', 'Naika'],
      clues: [{ type: 'before', a: 'Ketia', b: 'Darline' },
              { type: 'before', a: 'Darline', b: 'Widson' },
              { type: 'before', a: 'Widson', b: 'Naika' }],
      query: { position: 1 } }),
  entailmentItem(7,
    'Règle de l’école : si un élève finit son devoir (P), alors il peut jouer dans la cour (Q). '
    + 'Aujourd’hui, Jean-Marc joue dans la cour. Que peut-on conclure à coup sûr ?',
    ['On ne peut pas savoir s’il a fini son devoir',
     'Il a forcément fini son devoir',
     'Il n’a pas fini son devoir',
     'Il finira son devoir demain'],
    [IMP(V('P'), V('Q')), V('Q')],
    [{ unknown: V('P') }, V('P'), NOT(V('P')), V('R')],
    'La règle dit ce qui se passe quand le devoir est fini, pas l’inverse : Jean-Marc peut '
    + 'jouer pour une autre raison. Conclure qu’il a fini son devoir serait affirmer la conséquence.'),
  assemble('C', 8, 'mcq',
    'Code secret : A = ●, E = ★, I = ▲, L = ◆, M = ■, N = ♥, O = ☾, R = ✚, S = ✿, T = ✚… '
    + 'attention, dans ce code R et T partagent le même symbole ✚, mais le message n’utilise '
    + 'que des lettres sans ambiguïté : ■ ● ♥ ★ ◆ ☾ ♥.\nQue signifie ce message ?',
    L('MANELON'), [L('MANELOM'), L('MENALON'), L('MANOLEN')],
    '■ = M, ● = A, ♥ = N, ★ = E, ◆ = L, ☾ = O, ♥ = N : MANELON. '
    + 'Le symbole répété ♥ donne la même lettre N aux deux endroits.',
    { kind: 'code', map: { A: '●', E: '★', I: '▲', L: '◆', M: '■', N: '♥', O: '☾', S: '✿' },
      code: '■●♥★◆☾♥' }),
  assemble('C', 9, 'mcq',
    'Dans une classe de 30 élèves, 18 parlent créole à la maison, 15 parlent français à la '
    + 'maison, et chaque élève parle au moins une des deux langues à la maison. '
    + 'Combien d’élèves parlent les deux langues à la maison ?',
    L('3 élèves'), [L('0 élève'), L('7 élèves'), L('12 élèves')],
    '18 + 15 = 33 mentions pour 30 élèves : les 3 mentions en trop sont les élèves comptés '
    + 'deux fois, donc 3 élèves parlent les deux langues.',
    { kind: 'set-count', ask: 'both-from-union', a: 18, b: 15, union: 30 }),
  entailmentItem(10,
    'Trois règles en chaîne : si P alors Q ; si Q alors R ; et aujourd’hui R est fausse. '
    + 'Que peut-on conclure à coup sûr ?',
    ['P est fausse', 'P est vraie', 'Q est vraie', 'On ne peut rien conclure sur P'],
    [IMP(V('P'), V('Q')), IMP(V('Q'), V('R')), NOT(V('R'))],
    [NOT(V('P')), V('P'), V('Q'), { unknown: V('P') }],
    'R fausse force Q fausse (sinon R serait vraie), et Q fausse force P fausse de la même façon. '
    + 'La chaîne se remonte par contraposées.'),
  formulaItem(11,
    'Une seule de ces propositions est toujours vraie, quelles que soient les valeurs de P et Q. Laquelle ?',
    ['P ∨ ¬P', 'P ∧ ¬P', 'P → Q', '(P ∨ Q) ∧ ¬P'],
    [OR(V('P'), NOT(V('P'))), AND(V('P'), NOT(V('P'))),
     IMP(V('P'), V('Q')), AND(OR(V('P'), V('Q')), NOT(V('P')))],
    { mode: 'tautology' },
    'P ∨ ¬P est toujours vraie : P est soit vraie, soit fausse, il n’y a pas de troisième cas. '
    + 'Chacune des autres peut être fausse selon les valeurs choisies.'),
  assemble('C', 12, 'mcq',
    'On sait deux choses : aucun chat n’est un chien, et tous les chatons sont des chats. '
    + 'Quelle conclusion est certaine ?',
    L('Aucun chaton n’est un chien'),
    [L('Tous les chiens sont des chatons'),
     L('Certains chatons sont des chiens'),
     L('Certains chiens sont des chatons')],
    'Les chatons sont des chats, et aucun chat n’est un chien : aucun chaton ne peut donc '
    + 'être un chien, et aucun chien ne peut être un chaton.',
    { kind: 'syllogism', sets: ['chatons', 'chats', 'chiens'],
      premises: [{ type: 'none', a: 'chats', b: 'chiens' },
                 { type: 'all', a: 'chatons', b: 'chats' }],
      options: [{ type: 'none', a: 'chatons', b: 'chiens' },
                { type: 'all', a: 'chiens', b: 'chatons' },
                { type: 'some', a: 'chatons', b: 'chiens' },
                { type: 'some', a: 'chiens', b: 'chatons' }] }),
  entailmentItem(13,
    'Pour la fête de l’école, on sait que Naika chantera (P) ou Widson chantera (Q) — '
    + 'peut-être les deux. Finalement, Naika ne chante pas. Que peut-on conclure à coup sûr ?',
    ['Widson chante', 'Widson ne chante pas non plus',
     'On ne peut rien conclure sur Widson', 'Naika et Widson chantent ensemble'],
    [OR(V('P'), V('Q')), NOT(V('P'))],
    [V('Q'), NOT(V('Q')), { unknown: V('Q') }, AND(V('P'), V('Q'))],
    'Au moins un des deux chante ; ce n’est pas Naika, donc c’est forcément Widson. '
    + 'C’est le syllogisme disjonctif.'),
  assemble('C', 14, 'mcq',
    'Dans un groupe, 20 enfants jouent au football, 15 jouent au basket, 10 jouent aux '
    + 'échecs. 6 jouent au football et au basket, 4 au football et aux échecs, 3 au basket '
    + 'et aux échecs, et 2 jouent aux trois activités. Combien d’enfants jouent à au moins '
    + 'une des trois activités ?',
    L('34 enfants'), [L('45 enfants'), L('32 enfants'), L('38 enfants')],
    '20 + 15 + 10 = 45, moins les doubles comptes (6 + 4 + 3 = 13) : 32, plus les 2 enfants '
    + 'des trois activités, retirés une fois de trop : 34 enfants.',
    { kind: 'set-count', ask: 'union3', a: 20, b: 15, c: 10, ab: 6, ac: 4, bc: 3, abc: 2 }),
];

/* ================= D. Raisonnement multiple =================
   check 'assignment' : appariement personnes/objets, indices is/isNot,
   vérifié par énumération des permutations (valeur forcée unique).
   check 'ordering' : ordre total, indices before/immediatelyBefore/
   position/notPosition, même énumération.
   check 'arith' : expression ['+',a,b,…] ['*',…] ['-',a,b] ['/',a,b].
   check 'sequence-next' : règle explicite, série donnée à vérifier.
   check 'clock-angle' / 'day-offset' : calcul direct. */
function assignmentItem(index, prompt, people, items, clues, queryPerson, correctItem,
  distractors, explanation) {
  return assemble('D', index, 'mcq', prompt,
    L(correctItem), distractors.map(L), explanation,
    { kind: 'assignment', people, items, clues, query: { person: queryPerson } });
}
function orderingItem(index, prompt, people, clues, position, correct, distractors, explanation) {
  return assemble('D', index, 'mcq', prompt,
    L(correct), distractors.map(L), explanation,
    { kind: 'ordering', people, clues, query: { position } });
}

const D_ITEMS = [
  assemble('D', 0, 'mcq',
    'Au marché, Ketia achète 3 mangues à 50 gourdes chacune et 2 oranges à 25 gourdes '
    + 'chacune. Elle paie avec un billet de 500 gourdes. Combien de gourdes lui rend-on ?',
    L('300 gourdes'), [L('200 gourdes'), L('350 gourdes'), L('250 gourdes')],
    'Mangues : 3 × 50 = 150. Oranges : 2 × 25 = 50. Total 200 gourdes ; '
    + 'on lui rend 500 − 200 = 300 gourdes.',
    { kind: 'arith', expr: ['-', 500, ['+', ['*', 3, 50], ['*', 2, 25]]] }),
  orderingItem(1,
    'Trois coureurs finissent une course : Widson arrive avant Darline, et Naika arrive '
    + 'après Darline. Qui arrive en deuxième position ?',
    ['Widson', 'Darline', 'Naika'],
    [{ type: 'before', a: 'Widson', b: 'Darline' },
     { type: 'before', a: 'Darline', b: 'Naika' }],
    2, 'Darline', ['Widson', 'Naika', 'On ne peut pas savoir'],
    'L’ordre est forcé : Widson, puis Darline, puis Naika. La deuxième est Darline.'),
  assemble('D', 2, 'mcq',
    'Aujourd’hui, nous sommes mercredi. Quel jour serons-nous dans 10 jours ?',
    L('Samedi'), [L('Vendredi'), L('Dimanche'), L('Jeudi')],
    '10 jours = 1 semaine + 3 jours : mercredi + 3 jours = samedi.',
    { kind: 'day-offset', start: 2, offset: 10 }),
  assignmentItem(3,
    'Naika, Widson et Ketia ont chacun un fruit préféré différent : mangue, banane ou orange. '
    + 'Naika n’aime pas la banane. Widson aime l’orange. Ketia n’aime pas la mangue. '
    + 'Quel est le fruit préféré de Naika ?',
    ['Naika', 'Widson', 'Ketia'], ['mangue', 'banane', 'orange'],
    [{ type: 'isNot', person: 'Naika', item: 'banane' },
     { type: 'is', person: 'Widson', item: 'orange' },
     { type: 'isNot', person: 'Ketia', item: 'mangue' }],
    'Naika', 'mangue', ['banane', 'orange', 'On ne peut pas savoir'],
    'Widson prend l’orange ; il reste mangue et banane. Ketia refuse la mangue, donc Ketia '
    + 'prend la banane et Naika la mangue.'),
  assemble('D', 4, 'mcq',
    'Un tap-tap peut transporter 12 passagers par trajet. Il fait 5 trajets le matin, '
    + 'plein à chaque fois, puis 3 trajets l’après-midi avec seulement 8 passagers à chaque '
    + 'fois. Combien de passagers a-t-il transportés en tout ?',
    L('84 passagers'), [L('96 passagers'), L('72 passagers'), L('60 passagers')],
    'Matin : 5 × 12 = 60. Après-midi : 3 × 8 = 24. Total : 60 + 24 = 84 passagers.',
    { kind: 'arith', expr: ['+', ['*', 5, 12], ['*', 3, 8]] }),
  assemble('D', 5, 'mcq',
    'Quelle est la suite logique ?\n2, A, 4, B, 6, C, 8, D, …',
    L('10'), [L('E'), L('9'), L('12')],
    'Deux suites alternent : les nombres pairs 2, 4, 6, 8, 10… et les lettres A, B, C, D… '
    + 'Après D, c’est au tour des nombres : 10.',
    { kind: 'sequence-next', series: ['2', 'A', '4', 'B', '6', 'C', '8', 'D'],
      rule: { type: 'alt-num-letter', numStart: 2, numStep: 2, letterStart: 'A', letterStep: 1 } }),
  assemble('D', 6, 'mcq',
    'Sur une horloge, quel angle forment la petite aiguille (heures) et la grande aiguille '
    + '(minutes) à 4 h 00 exactement ?',
    L('120°'), [L('90°'), L('150°'), L('60°')],
    'À 4 h 00, la grande aiguille est sur le 12 et la petite sur le 4 : 4 × 30° = 120°.',
    { kind: 'clock-angle', h: 4, m: 0 }),
  assignmentItem(7,
    'Quatre élèves — Naika, Widson, Ketia et Darline — ont chacun une matière préférée '
    + 'différente : maths, français, sciences ou histoire. Naika déteste l’histoire. '
    + 'Widson adore les sciences. Ketia n’aime ni les maths ni le français. '
    + 'Darline n’aime pas les maths. Quelle est la matière préférée de Darline ?',
    ['Naika', 'Widson', 'Ketia', 'Darline'],
    ['maths', 'français', 'sciences', 'histoire'],
    [{ type: 'isNot', person: 'Naika', item: 'histoire' },
     { type: 'is', person: 'Widson', item: 'sciences' },
     { type: 'isNot', person: 'Ketia', item: 'maths' },
     { type: 'isNot', person: 'Ketia', item: 'français' },
     { type: 'isNot', person: 'Darline', item: 'maths' }],
    'Darline', 'français', ['maths', 'sciences', 'histoire'],
    'Widson prend les sciences. Ketia refuse maths et français, donc Ketia prend l’histoire. '
    + 'Il reste maths et français pour Naika et Darline ; Darline refuse les maths, '
    + 'donc Darline prend le français et Naika les maths.'),
  orderingItem(8,
    'Quatre enfants font la queue à la fontaine : Naika, Widson, Ketia et Darline. '
    + 'Ketia est juste devant Widson. Darline est derrière Widson. Naika n’est ni première '
    + 'ni dernière. Qui est en première position ?',
    ['Naika', 'Widson', 'Ketia', 'Darline'],
    [{ type: 'immediatelyBefore', a: 'Ketia', b: 'Widson' },
     { type: 'before', a: 'Widson', b: 'Darline' },
     { type: 'notPosition', person: 'Naika', position: 1 },
     { type: 'notPosition', person: 'Naika', position: 4 }],
    1, 'Ketia', ['Naika', 'Widson', 'Darline'],
    'Ketia et Widson forment un bloc, avec Darline derrière Widson. Si le bloc ne commençait '
    + 'pas la file, Naika serait première ou dernière, ce qui est exclu. Le seul ordre '
    + 'possible est Ketia, Widson, Naika, Darline.'),
  assemble('D', 9, 'mcq',
    'Un cahier coûte 250 gourdes. La librairie fait une réduction de 20 % sur les cahiers, '
    + 'et Ketia en achète 4. Combien paie-t-elle en tout ?',
    L('800 gourdes'), [L('1000 gourdes'), L('200 gourdes'), L('750 gourdes')],
    'Réduction : 20 % de 250 = 50 gourdes, donc 200 gourdes par cahier. '
    + 'Pour 4 cahiers : 4 × 200 = 800 gourdes.',
    { kind: 'arith', expr: ['*', 4, ['-', 250, ['*', 250, ['/', 20, 100]]]] }),
  assemble('D', 10, 'mcq',
    'Quelle est la suite logique ?\n3, 10, 6, 9, 12, 8, 24, 7, …',
    L('48'), [L('6'), L('36'), L('14')],
    'Deux suites entrelacées : aux positions impaires, 3, 6, 12, 24, … (× 2 à chaque fois) ; '
    + 'aux positions paires, 10, 9, 8, 7, … (− 1). Le terme suivant est impair : 24 × 2 = 48.',
    { kind: 'sequence-next', series: ['3', '10', '6', '9', '12', '8', '24', '7'],
      rule: { type: 'interleaved', aStart: 3, aMul: 2, bStart: 10, bStep: -1 } }),
  assignmentItem(11,
    'Quatre marchandes — Manouchka, Roseline, Guerline et Fabiola — vendent chacune un '
    + 'produit différent au marché : riz, haricots, maïs ou café. Manouchka ne vend ni riz '
    + 'ni café. Roseline ne vend pas de maïs. Guerline vend le café. Fabiola ne vend ni '
    + 'haricots ni maïs. Que vend Manouchka ?',
    ['Manouchka', 'Roseline', 'Guerline', 'Fabiola'],
    ['riz', 'haricots', 'maïs', 'café'],
    [{ type: 'isNot', person: 'Manouchka', item: 'riz' },
     { type: 'isNot', person: 'Manouchka', item: 'café' },
     { type: 'isNot', person: 'Roseline', item: 'maïs' },
     { type: 'is', person: 'Guerline', item: 'café' },
     { type: 'isNot', person: 'Fabiola', item: 'haricots' },
     { type: 'isNot', person: 'Fabiola', item: 'maïs' }],
    'Manouchka', 'maïs', ['riz', 'haricots', 'café'],
    'Guerline prend le café. Fabiola refuse haricots et maïs, donc Fabiola prend le riz. '
    + 'Il reste haricots et maïs pour Manouchka et Roseline ; Roseline refuse le maïs, '
    + 'donc Roseline prend les haricots et Manouchka vend le maïs.'),
  orderingItem(12,
    'Cinq élèves présentent leur exposé dans un ordre précis : Naika, Widson, Ketia, '
    + 'Darline et Jean-Marc. Jean-Marc passe juste après Ketia. Darline passe avant Ketia. '
    + 'Naika passe en dernier. Widson passe avant Darline. Qui passe en deuxième position ?',
    ['Naika', 'Widson', 'Ketia', 'Darline', 'Jean-Marc'],
    [{ type: 'immediatelyBefore', a: 'Ketia', b: 'Jean-Marc' },
     { type: 'before', a: 'Darline', b: 'Ketia' },
     { type: 'position', person: 'Naika', position: 5 },
     { type: 'before', a: 'Widson', b: 'Darline' }],
    2, 'Darline', ['Widson', 'Ketia', 'Jean-Marc'],
    'Widson < Darline < Ketia < Jean-Marc (bloc Ketia–Jean-Marc), et Naika ferme la marche : '
    + 'Widson, Darline, Ketia, Jean-Marc, Naika. La deuxième est Darline.'),
  assemble('D', 13, 'mcq',
    'Un bus parcourt 180 km en 3 heures le matin, puis 120 km en 2 heures l’après-midi. '
    + 'Quelle est sa vitesse moyenne sur l’ensemble du trajet ?',
    L('60 km/h'), [L('62,5 km/h'), L('50 km/h'), L('75 km/h')],
    'Distance totale : 180 + 120 = 300 km. Temps total : 3 + 2 = 5 h. '
    + 'Vitesse moyenne : 300 ÷ 5 = 60 km/h (on ne fait pas la moyenne des deux vitesses).',
    { kind: 'arith', expr: ['/', ['+', 180, 120], ['+', 3, 2]] }),
  assemble('D', 14, 'mcq',
    'Sur une horloge, quel est le plus petit angle entre la petite aiguille (heures) et la '
    + 'grande aiguille (minutes) à 7 h 20 exactement ?',
    L('100°'), [L('90°'), L('110°'), L('80°')],
    'Grande aiguille à 20 minutes : 20 × 6° = 120° depuis le 12. Petite aiguille : '
    + '7 × 30° + 20 × 0,5° = 220°. Écart : 220° − 120° = 100°.',
    { kind: 'clock-angle', h: 7, m: 20 }),
];

/* ================= E. Raisonnement non verbal =================
   check 'analogy' : a devient b (rotation, remplissage, nombre), appliquer
   le même changement à c. check 'figure-sequence' : règle de suite
   (cycle de formes, pas de rotation, cycle de remplissage, pas de nombre),
   cohérence des items donnés vérifiée aussi. check 'intruder' : propriété
   dont une seule figure s'écarte. check 'xor' : superposition avec
   annulation des cases communes (slots 2×2). check 'matrix-fixed' :
   distribution des attributs par ligne et colonne. Deux définitions
   'matrix-gen' délèguent au générateur de matrices existant (unicité
   prouvée par validateMatrix à chaque instance). */
function analogyApply(a, b, c) {
  const out = { ...c };
  const rotDelta = ((b.rotation || 0) - (a.rotation || 0) + 360) % 360;
  if (rotDelta) out.rotation = ((c.rotation || 0) + rotDelta) % 360;
  if ((b.fill || 'solid') !== (a.fill || 'solid')) out.fill = b.fill || 'solid';
  const countDelta = (b.count || 1) - (a.count || 1);
  if (countDelta) out.count = (c.count || 1) + countDelta;
  if (!out.rotation) delete out.rotation;
  if (out.count === 1) delete out.count;
  return out;
}
function analogyItem(index, a, b, c, distractors, explanation) {
  return assemble('E', index, 'figure',
    'La première figure devient la deuxième. Applique exactement le même changement '
    + 'à la troisième figure : que devient-elle ?',
    FG(analogyApply(a, b, c)), distractors.map(FG), explanation,
    { kind: 'analogy', a, b, c },
    { figure: ROW([a, b, c]) });
}
function sequenceItem(index, items, rule, distractors, explanation) {
  // Le terme suivant est calculé par la même règle que le vérificateur.
  const last = items[items.length - 1];
  const next = { ...last };
  if (rule.shapeCycle) {
    const i = rule.shapeCycle.indexOf(last.shape);
    next.shape = rule.shapeCycle[(i + 1) % rule.shapeCycle.length];
  }
  if (rule.rotStep) next.rotation = ((last.rotation || 0) + rule.rotStep) % 360;
  if (rule.fillCycle) {
    const i = rule.fillCycle.indexOf(last.fill || 'solid');
    next.fill = rule.fillCycle[(i + 1) % rule.fillCycle.length];
  }
  if (rule.countStep) next.count = (last.count || 1) + rule.countStep;
  if (!next.rotation) delete next.rotation;
  return assemble('E', index, 'figure',
    'Quelle figure complète la suite ?',
    FG(next), distractors.map(FG), explanation,
    { kind: 'figure-sequence', items, rule },
    { figure: ROW(items) });
}
function xorItem(index, shape, fill, aSlots, bSlots, distractorSlots, explanation) {
  const compOf = (slots) => COMP(slots.map((s) => slotFig(shape, s, fill ? { fill } : {})));
  const expected = [...aSlots.filter((s) => !bSlots.includes(s)),
    ...bSlots.filter((s) => !aSlots.includes(s))].sort((x, y) => x - y);
  return assemble('E', index, 'figure',
    'On superpose les deux figures : les cases occupées dans une seule figure restent, '
    + 'les cases occupées dans les deux s’annulent et disparaissent. '
    + 'Quelle figure obtient-on ?',
    FG(compOf(expected)), distractorSlots.map((s) => FG(compOf(s))), explanation,
    { kind: 'xor', shape, fill: fill || 'solid', a: aSlots, b: bSlots },
    { stimulus: { kind: 'pair', a: compOf(aSlots), b: compOf(bSlots) } });
}
function matrixFixedItem(index, cells8, attrs, correct, distractors, explanation) {
  return assemble('E', index, 'figure',
    'Chaque ligne et chaque colonne de la matrice contient les mêmes formes, chacune une '
    + 'fois' + (attrs.includes('fill') ? ', et les mêmes remplissages, chacun une fois' : '')
    + '. Quelle figure complète la case manquante ?',
    FG(correct), distractors.map(FG), explanation,
    { kind: 'matrix-fixed', cells: cells8, attrs },
    { figure: MAT([...cells8, null]) });
}
function matrixGenItem(index, level, prompt) {
  const sub = SUB.E;
  return {
    id: `spx-${sub.code}-${String(index + 1).padStart(2, '0')}`,
    family: 'reasoning', domain: sub.domain, type: 'matrix-gen', level,
    category: sub.label, subcategory: sub.label,
    spatialModule: 'E', generator: 'matrix',
    prompt,
    explanation: 'Matrice générée : chaque ligne suit les mêmes règles (formes, couleurs, '
      + 'quantités, positions, rotations ou superpositions). La correction détaillée '
      + 'décrit les règles de l’instance présentée, dont l’unicité est validée '
      + 'par le générateur.',
    recommendedSec: SECONDS[level],
    params: { level, check: { kind: 'matrix-gen', level } },
  };
}

const E_ITEMS = [
  analogyItem(0, F('arrow'), F('arrow', { rotation: 90 }), F('triangle'),
    [F('triangle'), F('triangle', { rotation: 180 }), F('triangle', { rotation: 270 })],
    'La flèche pivote d’un quart de tour dans le sens des aiguilles d’une montre ; '
    + 'le triangle doit pivoter de la même façon, pointe vers la droite.'),
  sequenceItem(1,
    [F('circle'), F('square'), F('triangle'), F('circle'), F('square')],
    { shapeCycle: ['circle', 'square', 'triangle'] },
    [F('circle'), F('square'), F('diamond')],
    'Le motif cercle → carré → triangle se répète ; après le carré vient le triangle.'),
  assemble('E', 2, 'figure',
    'Une figure n’a pas le même remplissage que les trois autres. Laquelle est l’intrus ?',
    FG(F('star', { fill: 'outline' })),
    [FG(F('circle')), FG(F('square')), FG(F('triangle'))],
    'Le cercle, le carré et le triangle sont pleins ; seule l’étoile est en contour.',
    { kind: 'intruder', property: 'fill' }),
  analogyItem(3,
    F('circle'), F('circle', { fill: 'outline', count: 2 }), F('square'),
    [F('square', { count: 2 }), F('square', { fill: 'outline' }),
     F('square', { fill: 'half', count: 2 })],
    'Le changement combine deux choses : remplissage plein → contour, et 1 forme → 2 formes. '
    + 'Le carré devient donc deux carrés en contour.'),
  xorItem(4, 'circle', null, [0, 1], [1, 3],
    [[0, 1, 3], [1], [0, 1]],
    'La case en haut à droite est occupée dans les deux figures : elle s’annule. '
    + 'Il reste les cases haut-gauche et bas-droite.'),
  matrixGenItem(5, 'Intermédiaire',
    'Trouve la figure qui complète la matrice 3×3 : deux règles se combinent, observe chaque ligne.'),
  sequenceItem(6,
    [F('triangle'), F('triangle', { rotation: 45, fill: 'outline' }),
     F('triangle', { rotation: 90, fill: 'half' }),
     F('triangle', { rotation: 135 })],
    { rotStep: 45, fillCycle: ['solid', 'outline', 'half'] },
    [F('triangle', { rotation: 180 }),
     F('triangle', { rotation: 135, fill: 'outline' }),
     F('triangle', { rotation: 180, fill: 'half' })],
    'Deux règles ensemble : rotation de 45° à chaque pas (135° → 180°) et remplissage '
    + 'plein → contour → semi-transparent → plein → contour.'),
  analogyItem(7,
    F('triangle', { fill: 'outline' }),
    F('triangle', { fill: 'solid', rotation: 90, count: 2 }),
    F('diamond', { fill: 'half', rotation: 45 }),
    [F('diamond', { fill: 'solid', rotation: 45, count: 2 }),
     F('diamond', { fill: 'half', rotation: 135, count: 2 }),
     F('diamond', { fill: 'solid', rotation: 135 })],
    'Trois changements à la fois : contour → plein, rotation de 90° (45° → 135°) et '
    + '1 forme → 2 formes. Chaque autre figure en oublie un.'),
  xorItem(8, 'triangle', 'outline', [0, 1, 2], [1, 2, 3],
    [[0, 1, 2, 3], [1, 2], [0, 2, 3]],
    'Les cases haut-droite et bas-gauche sont communes aux deux figures : elles s’annulent. '
    + 'Il reste haut-gauche et bas-droite.'),
  assemble('E', 9, 'figure',
    'Une figure n’a pas le même nombre de côtés que les trois autres. Laquelle est l’intrus ?',
    FG(F('pentagon')),
    [FG(F('square')), FG(F('diamond')), FG(F('bar'))],
    'Le carré, le losange et la barre (un rectangle) ont 4 côtés ; le pentagone en a 5.',
    { kind: 'intruder', property: 'sides' }),
  matrixFixedItem(10,
    [F('circle'), F('square'), F('triangle'),
     F('square'), F('triangle'), F('circle'),
     F('triangle'), F('circle')],
    ['shape'], F('square'),
    [F('circle'), F('triangle'), F('diamond')],
    'La dernière ligne contient déjà un triangle et un cercle ; il manque le carré, '
    + 'comme dans la dernière colonne.'),
  matrixGenItem(11, 'Expert',
    'Trouve la figure qui complète la matrice 3×3 : plusieurs règles se combinent, '
    + 'dont une superposition ou une rotation.'),
  analogyItem(12,
    F('arrow', { count: 2 }), F('arrow', { fill: 'half', rotation: 135, count: 3 }),
    F('bar', { fill: 'outline', rotation: 90 }),
    [F('bar', { fill: 'half', rotation: 90, count: 2 }),
     F('bar', { fill: 'outline', rotation: 225, count: 2 }),
     F('bar', { fill: 'half', rotation: 225, count: 3 })],
    'Changements : plein → semi-transparent, rotation de 135° (90° → 225°) et '
    + '2 formes → 3 formes, donc 1 barre → 2 barres. Il faut les trois ensemble.'),
  sequenceItem(13,
    [F('diamond'), F('star', { count: 2 }), F('diamond', { count: 3 }),
     F('star', { count: 4 }), F('diamond', { count: 5 })],
    { shapeCycle: ['diamond', 'star'], countStep: 1 },
    [F('star', { count: 5 }), F('diamond', { count: 6 }), F('star', { count: 7 })],
    'Les formes alternent losange/étoile et le nombre augmente de 1 à chaque pas : '
    + 'après 5 losanges viennent 6 étoiles.'),
  matrixFixedItem(14,
    [F('circle'), F('square', { fill: 'outline' }), F('triangle', { fill: 'half' }),
     F('square', { fill: 'half' }), F('triangle'), F('circle', { fill: 'outline' }),
     F('triangle', { fill: 'outline' }), F('circle', { fill: 'half' })],
    ['shape', 'fill'], F('square'),
    [F('square', { fill: 'outline' }), F('circle'), F('square', { fill: 'half' })],
    'Formes : la dernière ligne et la dernière colonne contiennent déjà triangle et cercle, '
    + 'il manque le carré. Remplissages : il manque le plein dans les deux cas. '
    + 'Réponse : un carré plein.'),
];

export const spatialExpertBank = [...A_ITEMS, ...B_ITEMS, ...C_ITEMS, ...D_ITEMS, ...E_ITEMS];

/* Instanciation : copie profonde + mélange des choix avec remappage de
   answer ET de params.check.options (parallèle aux choix, logique
   symbolique). Les définitions matrices délèguent au générateur existant
   (instance type 'figure', unicité validée par validateMatrix).
   options : { rng, shuffleChoices }. */
export function instantiateSpatialExpert(definition, options = {}) {
  const rng = options.rng || Math.random;
  if (definition.type === 'matrix-gen' || definition.generator === 'matrix') {
    const instance = instantiateMatrix(definition, { rng });
    return {
      ...instance,
      category: definition.category, subcategory: definition.subcategory,
      spatialModule: definition.spatialModule,
      recommendedSec: definition.recommendedSec,
      params: definition.params,
    };
  }
  const instance = JSON.parse(JSON.stringify(definition));
  if (options.shuffleChoices !== false
      && Array.isArray(instance.choices) && instance.choices.length > 1) {
    const order = instance.choices.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    instance.choices = order.map((i) => instance.choices[i]);
    if (typeof instance.answer === 'number') instance.answer = order.indexOf(instance.answer);
    const check = instance.params && instance.params.check;
    if (check && Array.isArray(check.options)) {
      check.options = order.map((i) => check.options[i]);
    }
  }
  instance.instantiated = true;
  return instance;
}
