// Générateur des exercices étendus (étape 14) — fichier autonome, aucun import.
// instantiateExtended(question) prend une définition de js/data/extended.js
// ({ generator:'extended', params:{ kind, variant }, level, … }) et renvoie
// une instance concrète complète, générée aléatoirement à chaque passage :
//   type 'mcq'       : choices [{label}] + answer (index)
//   type 'figure'    : figure (stimulus, optionnel) + choices [{figure}] + answer
//   type 'numeric'   : answer (nombre), unit optionnelle
//   type 'text'      : accepted [réponses acceptées]
//   type 'sequence'  : mémoire, stimulusText + showMs + showPhase, answer (texte)
//   type 'positions' : mémoire, stimulusGrid {grid, lit} + showMs + showPhase,
//                      answer = lit trié
// Figures : mêmes formats que figureSVG() (shape/row/matrix/grid), plus
// { kind:'cube', top:'#hex', left:'#hex', right:'#hex', label? } pour la 3D.
//
// Garanties de construction (vérifiées par script sur 100 tirages/définition) :
// réponse toujours présente et unique, choix sans doublon, distracteurs
// distincts de la bonne réponse, calculs exacts. La difficulté croît avec
// le niveau (taille des nombres, longueur des séquences, nombre d’étapes,
// subtilité des distracteurs) ; Facile/Intermédiaire restent accessibles
// aux enfants : petits nombres, vocabulaire simple, consignes courtes.
// Tous les exercices sont originaux, générés depuis des règles simples.

/* ---------- Utilitaires ---------- */

const rand = (n) => Math.floor(Math.random() * n);
const ri = (min, max) => min + rand(max - min + 1); // entier inclusif
const pick = (arr) => arr[rand(arr.length)];
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const sample = (arr, n) => shuffle(arr).slice(0, n);
const LEVELS = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];
const levelIdx = (q) => Math.max(0, LEVELS.indexOf(q.level));
const fr = (n) => String(n).replace('.', ','); // nombre à la française

const F = (shape, opts = {}) => ({ kind: 'shape', shape, ...opts });
const ROW = (items) => ({ kind: 'row', items });
const MAT = (cells) => ({ kind: 'matrix', cells });
const GRID = (marks, rows = 3, cols = 3) => ({ kind: 'grid', rows, cols, marks });
const CUBE = (top, left, right) => ({ kind: 'cube', top, left, right });

const SHAPE_NAMES = {
  circle: 'cercle', square: 'carré', triangle: 'triangle', diamond: 'losange',
  pentagon: 'pentagone', hexagon: 'hexagone', star: 'étoile', cross: 'croix',
  heart: 'cœur', arrow: 'flèche', bar: 'barre',
};
const SIDES = { triangle: 3, square: 4, diamond: 4, pentagon: 5, hexagon: 6 };
const FILLS = ['solid', 'outline', 'half'];
const FILL_NAMES = { solid: 'plein', outline: 'en contour', half: 'semi-transparent' };
const COLORS = [
  { name: 'rouge', hex: '#e53935' }, { name: 'bleu', hex: '#1e88e5' },
  { name: 'jaune', hex: '#f9a825' }, { name: 'vert', hex: '#43a047' },
  { name: 'orange', hex: '#fb8c00' }, { name: 'violet', hex: '#8e24aa' },
  { name: 'rose', hex: '#ec407a' }, { name: 'turquoise', hex: '#00acc1' },
  { name: 'marron', hex: '#6d4c41' }, { name: 'gris', hex: '#757575' },
];
// Prénoms courants en Haïti, filles et garçons équilibrés (adaptation
// culturelle du 2026-12-20, voir AUDIT.md §7).
const NAMES = ['Naïka', 'Widson', 'Ketia', 'Jean', 'Darline', 'Stanley', 'Lovely', 'Emmanuel',
  'Wideline', 'Junior', 'Stéphanie', 'Samuel', 'Rose', 'Pierre', 'Fabiola', 'David', 'Mélissa', 'Christophe'];
// Accord strict prénom → pronom : « il » pour un prénom de garçon,
// « elle » pour un prénom de fille (règle du propriétaire, 2026-12-20).
const GIRL_NAMES = new Set(['Naïka', 'Ketia', 'Darline', 'Lovely', 'Wideline',
  'Stéphanie', 'Rose', 'Fabiola', 'Mélissa']);
const isGirl = (name) => GIRL_NAMES.has(name);
const pron = (name) => (isGirl(name) ? 'elle' : 'il'); // il / elle
const Pron = (name) => (isGirl(name) ? 'Elle' : 'Il');
const luiElle = (name) => (isGirl(name) ? 'elle' : 'lui'); // devant lui / elle
const deLuiElle = (name) => (isGirl(name) ? 'd’elle' : 'de lui');
const adj = (name, masc, fem) => (isGirl(name) ? fem : masc); // grand/grande…

/* ---------- Fabriques d’instances ---------- */

function base(q) {
  return {
    id: q.id, family: q.family, domain: q.domain,
    subcategory: q.subcategory, category: q.category, level: q.level,
    generator: 'extended', params: q.params, instantiated: true,
  };
}

// Choix texte : distracteurs filtrés (distincts et ≠ bonne réponse), mélangés.
function mcq(q, prompt, correct, distractors, explanation, extra = {}) {
  const good = String(correct);
  const labels = [good];
  for (const d of distractors) {
    const s = String(d);
    if (s !== good && !labels.includes(s)) labels.push(s);
  }
  const choices = shuffle(labels).map((label) => ({ label }));
  return {
    ...base(q), type: 'mcq', prompt, choices,
    answer: choices.findIndex((c) => c.label === good), explanation, ...extra,
  };
}

// Choix figures : même garantie, comparées en JSON.
function figQ(q, prompt, correct, distractors, explanation, extra = {}) {
  const key = (f) => JSON.stringify(f);
  const figures = [correct];
  for (const d of distractors) {
    if (!figures.some((f) => key(f) === key(d))) figures.push(d);
  }
  const choices = shuffle(figures).map((figure) => ({ figure }));
  return {
    ...base(q), type: 'figure', prompt, choices,
    answer: choices.findIndex((c) => key(c.figure) === key(correct)),
    explanation, ...extra,
  };
}

function numQ(q, prompt, answer, explanation, extra = {}) {
  return { ...base(q), type: 'numeric', prompt, answer, explanation, ...extra };
}

function textQ(q, prompt, accepted, explanation, extra = {}) {
  return { ...base(q), type: 'text', prompt, accepted, answer: accepted[0], explanation, ...extra };
}

// QCM numérique : distracteurs plausibles autour de la bonne réponse.
function mcqNum(q, prompt, correct, explanation, extra = {}) {
  const step = Math.max(1, Math.round(Math.abs(correct) / 10));
  const candidates = shuffle([step, -step, 2 * step, -2 * step, 1, -1, 10, -10, 3, -3]);
  const distractors = [];
  for (const d of candidates) {
    const v = correct + d;
    if (v !== correct && v >= 0 && !distractors.includes(v)) distractors.push(v);
    if (distractors.length === 3) break;
  }
  return mcq(q, prompt, correct, distractors, explanation, extra);
}

// Encouragement court aux niveaux servis aux enfants.
const cheer = (q) => (levelIdx(q) <= 1 ? 'À toi de jouer ! ' : '');

/* ---------- 1. Analogies visuelles ---------- */
// A devient B ; appliquer la même transformation à C.
function genAnalogies(q, v) {
  const shapes = ['circle', 'square', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'heart'];
  const [s1, s2, s3] = sample(shapes, 3);
  const [c1, c2, c3] = sample(COLORS, 3);
  const prompt = `${cheer(q)}Regarde bien : la première figure devient la deuxième. `
    + 'Applique exactement le même changement à la troisième figure. Laquelle obtiens-tu ?';
  const done = (a, b, c, correct, distractors, rule) =>
    figQ(q, prompt, correct, distractors, `Le changement est : ${rule}.`, { figure: ROW([a, b, c]) });

  if (v === 0) { // changement de couleur
    return done(F(s1, { color: c1.hex }), F(s1, { color: c2.hex }), F(s2, { color: c1.hex }),
      F(s2, { color: c2.hex }),
      [F(s2, { color: c1.hex }), F(s2, { color: c3.hex }), F(s3, { color: c2.hex })],
      `la figure passe du ${c1.name} au ${c2.name}, sans changer de forme`);
  }
  if (v === 1) { // agrandissement
    return done(F(s1, { size: 0.55, color: c1.hex }), F(s1, { size: 1, color: c1.hex }),
      F(s2, { size: 0.55, color: c1.hex }), F(s2, { size: 1, color: c1.hex }),
      [F(s2, { size: 0.55, color: c1.hex }), F(s2, { size: 0.78, color: c1.hex }), F(s3, { size: 1, color: c1.hex })],
      'la figure devient grande, sans changer de forme ni de couleur');
  }
  if (v === 2) { // remplissage plein -> contour
    return done(F(s1), F(s1, { fill: 'outline' }), F(s2), F(s2, { fill: 'outline' }),
      [F(s2), F(s2, { fill: 'half' }), F(s3, { fill: 'outline' })],
      'la figure pleine devient une figure en contour');
  }
  if (v === 3) { // rotation +90°
    const shape = pick(['arrow', 'triangle']);
    const r = pick([0, 45, 90, 135]);
    const s = pick([0, 45, 90, 135, 180, 225].filter((x) => x !== r));
    const rot = (x) => (x + 360) % 360;
    return done(F(shape, { rotation: r }), F(shape, { rotation: rot(r + 90) }), F(shape, { rotation: s }),
      F(shape, { rotation: rot(s + 90) }),
      [F(shape, { rotation: s }), F(shape, { rotation: rot(s + 180) }), F(shape, { rotation: rot(s + 270) })],
      'la figure pivote d’un quart de tour (90°) dans le sens des aiguilles d’une montre');
  }
  if (v === 4) { // nombre doublé
    const n = ri(1, 2);
    const m = ri(2, 3);
    return done(F(s1, { count: n }), F(s1, { count: 2 * n }), F(s2, { count: m }),
      F(s2, { count: 2 * m }),
      [F(s2, { count: m }), F(s2, { count: 2 * m + 1 }), F(s2, { count: 2 * m - 1 })],
      `le nombre de figures double (${m} devient ${2 * m})`);
  }
  if (v === 5) { // un côté de plus
    const seq = ['triangle', 'square', 'pentagon', 'hexagon'];
    const i = ri(0, 1);
    const j = pick([0, 1, 2].filter((x) => x !== i));
    const other = j < 2 ? seq[j + 2] : seq[j - 1];
    return done(F(seq[i]), F(seq[i + 1]), F(seq[j]), F(seq[j + 1]),
      [F(seq[j]), F(other), F('star')],
      `la forme gagne un côté (${SHAPE_NAMES[seq[j]]} devient ${SHAPE_NAMES[seq[j + 1]]})`);
  }
  if (v === 6) { // rotation +90° ET remplissage suivant
    const fi = ri(0, 2);
    const f = FILLS[fi];
    const next = FILLS[(fi + 1) % 3];
    const r = pick([0, 45, 90]);
    const s = pick([0, 45, 90, 135, 180].filter((x) => x !== r));
    const rot = (x) => (x + 360) % 360;
    return done(F('arrow', { rotation: r, fill: f }), F('arrow', { rotation: rot(r + 90), fill: next }),
      F('arrow', { rotation: s, fill: f }), F('arrow', { rotation: rot(s + 90), fill: next }),
      [F('arrow', { rotation: rot(s + 90), fill: f }), F('arrow', { rotation: s, fill: next }),
       F('arrow', { rotation: rot(s + 180), fill: next })],
      `deux changements à la fois : pivoter de 90° et passer du remplissage ${FILL_NAMES[f]} au remplissage ${FILL_NAMES[next]}`);
  }
  if (v === 7) { // +2 figures ET changement de couleur
    const n = ri(1, 3);
    const m = ri(1, 3);
    return done(F(s1, { count: n, color: c1.hex }), F(s1, { count: n + 2, color: c2.hex }),
      F(s2, { count: m, color: c1.hex }), F(s2, { count: m + 2, color: c2.hex }),
      [F(s2, { count: m + 2, color: c1.hex }), F(s2, { count: m, color: c2.hex }),
       F(s2, { count: m + 1, color: c2.hex })],
      `on ajoute 2 figures et la couleur passe du ${c1.name} au ${c2.name}`);
  }
  if (v === 8) { // miroir vertical ET remplissage suivant
    const fi = ri(0, 2);
    const f = FILLS[fi];
    const next = FILLS[(fi + 1) % 3];
    const mirror = (x) => (180 - x + 360) % 360;
    const r = pick([0, 45, 135, 180]);
    const s = pick([0, 135, 180, 315].filter((x) => x !== r));
    return done(F('arrow', { rotation: r, fill: f }), F('arrow', { rotation: mirror(r), fill: next }),
      F('arrow', { rotation: s, fill: f }), F('arrow', { rotation: mirror(s), fill: next }),
      [F('arrow', { rotation: mirror(s), fill: f }), F('arrow', { rotation: s, fill: next }),
       F('arrow', { rotation: (s + 90) % 360, fill: next })],
      `la flèche est retournée comme dans un miroir vertical (gauche et droite s’échangent) et son remplissage passe de ${FILL_NAMES[f]} à ${FILL_NAMES[next]}`);
  }
  // v === 9 : forme suivante du cycle ET une figure de moins
  const cycle = ['circle', 'square', 'triangle', 'diamond', 'pentagon', 'hexagon'];
  const i = ri(0, 5);
  const j = pick([0, 1, 2, 3, 4, 5].filter((x) => x !== i));
  const at = (k) => cycle[(k + 6) % 6];
  const n = ri(3, 4);
  const m = ri(3, 4);
  return done(F(at(i), { count: n }), F(at(i + 1), { count: n - 1 }), F(at(j), { count: m }),
    F(at(j + 1), { count: m - 1 }),
    [F(at(j + 1), { count: m }), F(at(j), { count: m - 1 }), F(at(j + 2), { count: m - 1 })],
    `la forme avance d’un cran dans le cycle (ici ${SHAPE_NAMES[at(j)]} devient ${SHAPE_NAMES[at(j + 1)]}) et le nombre de figures diminue de 1 (${m} devient ${m - 1})`);
}

/* ---------- 2. Puzzles géométriques ---------- */
function genPuzzles(q, v) {
  if (v === 0) { // compter les côtés
    const shape = pick(Object.keys(SIDES));
    return mcq(q, `${cheer(q)}Combien de côtés a cette figure ?`, SIDES[shape],
      [SIDES[shape] + 1, SIDES[shape] - 1, SIDES[shape] + 2],
      `C’est un ${SHAPE_NAMES[shape]} : il a ${SIDES[shape]} côtés.`,
      { figure: F(shape) });
  }
  if (v === 1) { // compter les figures d’une rangée
    const shape = pick(['circle', 'star', 'heart', 'triangle', 'square']);
    const n = ri(3, 6);
    return mcqNum(q, `${cheer(q)}Combien de figures vois-tu dans cette rangée ?`, n,
      `On compte une à une : il y a ${n} figures.`,
      { figure: ROW(Array.from({ length: n }, () => F(shape))) });
  }
  if (v === 2) { // quelle figure a X côtés ?
    const target = pick([3, 5, 6]);
    const correct = Object.keys(SIDES).find((s) => SIDES[s] === target);
    const distractors = sample(Object.keys(SIDES).filter((s) => SIDES[s] !== target), 3)
      .map((s) => F(s));
    return figQ(q, `${cheer(q)}Quelle figure a exactement ${target} côtés ?`, F(correct), distractors,
      `Le ${SHAPE_NAMES[correct]} a ${target} côtés ; les autres figures proposées en ont un nombre différent.`);
  }
  if (v === 3) { // périmètre d’un rectangle
    const L = ri(4, 9);
    const W = pick([3, 4, 5, 6, 7].filter((x) => x !== L));
    return numQ(q,
      `Un petit jardin rectangulaire mesure ${L} m de long et ${W} m de large. `
      + 'Quelle longueur de clôture faut-il pour en faire tout le tour ?',
      2 * (L + W),
      `Le périmètre vaut 2 × (${L} + ${W}) = 2 × ${L + W} = ${2 * (L + W)} m.`,
      { unit: 'm' });
  }
  if (v === 4) { // aire d’un rectangle
    const L = ri(4, 9);
    const W = ri(3, 8);
    return numQ(q,
      `Une affiche rectangulaire mesure ${L} cm de long et ${W} cm de large. Quelle est son aire ?`,
      L * W,
      `Aire d’un rectangle = longueur × largeur = ${L} × ${W} = ${L * W} cm².`,
      { unit: 'cm²' });
  }
  if (v === 5) { // troisième angle d’un triangle
    const a = pick([30, 40, 50, 60, 70]);
    const b = pick([30, 40, 50, 60].filter((x) => a + x <= 140));
    const c = 180 - a - b;
    return numQ(q,
      `Dans un triangle, deux angles mesurent ${a}° et ${b}°. Combien mesure le troisième angle ?`,
      c,
      `La somme des angles d’un triangle vaut 180° : 180 − ${a} − ${b} = ${c}°.`,
      { unit: 'degrés' });
  }
  if (v === 6) { // matrice forme × remplissage
    const shapes = sample(['circle', 'square', 'triangle', 'diamond', 'pentagon', 'hexagon'], 3);
    const fills = shuffle(FILLS);
    const cells = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        cells.push(r === 2 && c === 2 ? null : F(shapes[r], { fill: fills[c] }));
      }
    }
    return figQ(q, 'Quelle figure complète la matrice ?',
      F(shapes[2], { fill: fills[2] }),
      [F(shapes[2], { fill: fills[0] }), F(shapes[0], { fill: fills[2] }), F(shapes[1], { fill: fills[2] })],
      `Chaque ligne garde la même forme (ici des ${SHAPE_NAMES[shapes[2]]}s) et chaque colonne le même remplissage (ici ${FILL_NAMES[fills[2]]}).`,
      { figure: MAT(cells) });
  }
  if (v === 7) { // compter les carrés dans une grille
    const positions = sample([0, 1, 2, 3, 4, 5, 6, 7, 8], ri(7, 9));
    const k = ri(3, Math.min(6, positions.length - 1));
    const others = sample(['circle', 'triangle', 'star'], 2);
    const marks = {};
    positions.forEach((pos, i) => {
      marks[pos] = i < k ? F('square') : F(others[i % others.length]);
    });
    return mcqNum(q, 'Combien de carrés y a-t-il dans cette grille ?', k,
      `En comptant case par case, on trouve ${k} carrés ; les autres cases contiennent des ${SHAPE_NAMES[others[0]]}s ou des ${SHAPE_NAMES[others[1]]}s.`,
      { figure: GRID(marks) });
  }
  if (v === 8) { // aire composée : rectangle moins un carré
    const L = ri(9, 14);
    const W = ri(6, 9);
    const s = ri(2, W - 2);
    return numQ(q,
      `Un panneau rectangulaire de ${L} cm sur ${W} cm comporte une fenêtre carrée de ${s} cm de côté. `
      + 'Quelle est l’aire du panneau sans la fenêtre ?',
      L * W - s * s,
      `Aire du rectangle : ${L} × ${W} = ${L * W} cm². Aire de la fenêtre : ${s} × ${s} = ${s * s} cm². `
      + `Reste ${L * W} − ${s * s} = ${L * W - s * s} cm².`,
      { unit: 'cm²' });
  }
  // v === 9 : somme des angles intérieurs d’un polygone
  const n = pick([5, 6, 7, 8]);
  const names = { 5: 'pentagone', 6: 'hexagone', 7: 'heptagone', 8: 'octogone' };
  return mcq(q,
    `Quelle est la somme des angles intérieurs d’un ${names[n]} (${n} côtés) ?`,
    (n - 2) * 180,
    [(n - 1) * 180, (n - 3) * 180, n * 180],
    `On peut découper un polygone à ${n} côtés en ${n - 2} triangles : (${n} − 2) × 180° = ${(n - 2) * 180}°.`);
}

/* ---------- 3. Rotation mentale 3D ---------- */
// Modèle du cube : 6 faces colorées, 3 paires de faces opposées.
// État : U (dessus), D (dessous), L (face visible de gauche),
// oL (opposée de L, cachée), R (face visible de droite), oR (opposée de R).
// Les rotations ci-dessous sont de vraies rotations du cube (permutations
// cohérentes des 6 faces) ; les distracteurs sont des arrangements
// impossibles (miroir, face opposée visible en même temps, permutation
// cyclique des trois faces visibles) qui ne correspondent à aucune des
// rotations demandées. Les paires opposées sont données dans la consigne,
// donc la réponse est toujours déductible sans deviner une face cachée.
function cubeSetup() {
  const [U, D, L, oL, R, oR] = sample(COLORS, 6);
  const state = { U, D, L, oL, R, oR };
  const pairs = `Faces opposées : ${U.name} ↔ ${D.name}, ${L.name} ↔ ${oL.name}, ${R.name} ↔ ${oR.name}.`;
  const figure = (st) => CUBE(st.U.hex, st.L.hex, st.R.hex);
  // Distracteurs impossibles à partir de l’état correct.
  const impossible = (st) => [
    CUBE(st.U.hex, st.R.hex, st.L.hex), // miroir gauche/droite
    CUBE(st.D.hex, st.L.hex, st.R.hex), // dessus remplacé par sa face opposée
    CUBE(st.L.hex, st.R.hex, st.U.hex), // permutation cyclique des faces visibles
  ];
  return { state, pairs, figure, impossible };
}
// Quart de tour vu du dessus, sens horaire : la droite passe à gauche.
const yawCW = (s) => ({ U: s.U, D: s.D, L: s.R, oL: s.oR, R: s.oL, oR: s.L });
// Quart de tour vu du dessus, sens antihoraire : la gauche passe à droite.
const yawCCW = (s) => ({ U: s.U, D: s.D, L: s.oR, oL: s.R, R: s.L, oR: s.oL });
// Bascule : le dessus passe à gauche, la gauche passe dessous, la droite reste.
const roll = (s) => ({ U: s.oL, D: s.L, L: s.U, oL: s.D, R: s.R, oR: s.oR });
// Bascule : la gauche reste, la droite passe dessus, le dessous passe à droite.
const pitch = (s) => ({ U: s.R, D: s.oR, L: s.L, oL: s.oL, R: s.D, oR: s.U });

function genRotation3D(q, v) {
  const { state, pairs, figure, impossible } = cubeSetup();
  if (v === 0) {
    return mcq(q, `${cheer(q)}Regarde ce cube : de quelle couleur est sa face du dessus ?`,
      state.U.name, [state.L.name, state.R.name, state.D.name],
      `La face du dessus est la face ${state.U.name} ; à gauche on voit le ${state.L.name}, à droite le ${state.R.name}.`,
      { figure: figure(state) });
  }
  if (v === 1) {
    return mcq(q, `${cheer(q)}Regarde ce cube : de quelle couleur est sa face de gauche ?`,
      state.L.name, [state.U.name, state.R.name, state.oL.name],
      `La face visible de gauche est ${state.L.name} ; le dessus est ${state.U.name} et la face de droite ${state.R.name}.`,
      { figure: figure(state) });
  }
  if (v === 2) {
    return mcq(q,
      `${cheer(q)}${pairs} Sur ce cube, quelle couleur est cachée juste sous le cube, `
      + `à l’opposé de la face du dessus (${state.U.name}) ?`,
      state.D.name, [state.U.name, state.L.name, state.R.name],
      `La face opposée au ${state.U.name} est le ${state.D.name} : c’est elle qui est dessous.`,
      { figure: figure(state) });
  }
  if (v === 3 || v === 4) {
    const cw = v === 3;
    const after = cw ? yawCW(state) : yawCCW(state);
    const move = cw
      ? 'on le tourne d’un quart de tour vers la droite (vu du dessus) : le dessus ne change pas et la face de droite passe à gauche'
      : 'on le tourne d’un quart de tour vers la gauche (vu du dessus) : le dessus ne change pas et la face de gauche passe à droite';
    return figQ(q,
      `${pairs} Imagine qu’${move}. Quel cube obtient-on ?`,
      figure(after), impossible(after),
      `Après le quart de tour : dessus ${after.U.name} (inchangé), gauche ${after.L.name}, `
      + `droite ${after.R.name} (c’est la face opposée à l’ancienne face ${cw ? 'de gauche' : 'de droite'}, `
      + `donc le ${after.R.name}). Les autres cubes montrent des arrangements impossibles pour ce cube.`,
      { figure: figure(state) });
  }
  if (v === 5) { // compter des cubes empilés (tours décrites)
    const heights = [ri(2, 5), ri(2, 5), ri(2, 5)];
    const total = heights.reduce((a, b) => a + b, 0);
    return numQ(q,
      `Trois tours de cubes sont côte à côte : la première a ${heights[0]} cubes de haut, `
      + `la deuxième ${heights[1]} et la troisième ${heights[2]}. Combien de cubes en tout ?`,
      total,
      `${heights[0]} + ${heights[1]} + ${heights[2]} = ${total} cubes.`,
      { unit: 'cubes' });
  }
  if (v === 6) {
    const after = roll(state);
    return figQ(q,
      `${pairs} On fait basculer le cube de sorte que la face du dessus passe à gauche, `
      + 'la face de gauche passe dessous, et la face de droite reste à droite. Quel cube obtient-on ?',
      figure(after), impossible(after),
      `La face de droite reste ${after.R.name}. À gauche arrive l’ancien dessus (${after.L.name}). `
      + `Le nouveau dessus est la face opposée à l’ancienne face de gauche (${state.L.name}), donc le ${after.U.name}.`,
      { figure: figure(state) });
  }
  if (v === 7) {
    const after = pitch(state);
    return figQ(q,
      `${pairs} On fait basculer le cube de sorte que la face de gauche ne bouge pas, `
      + 'la face de droite passe dessus, et la face du dessous passe à droite. Quel cube obtient-on ?',
      figure(after), impossible(after),
      `À gauche reste le ${after.L.name}. Le dessus devient l’ancienne face de droite (${after.U.name}). `
      + `À droite arrive l’ancien dessous, opposé au ${state.U.name}, donc le ${after.R.name}.`,
      { figure: figure(state) });
  }
  if (v === 8) { // deux rotations enchaînées
    const after = roll(yawCW(state));
    return figQ(q,
      `${pairs} On tourne d’abord le cube d’un quart de tour vers la droite (vu du dessus : `
      + 'le dessus ne change pas, la face de droite passe à gauche). Puis on le fait basculer : '
      + 'la face du dessus passe à gauche, la face de gauche passe dessous, la face de droite reste à droite. '
      + 'Quel cube obtient-on au final ?',
      figure(after), impossible(after),
      `Étape 1 (quart de tour) : dessus ${state.U.name}, gauche ${state.R.name}, droite ${state.oL.name}. `
      + `Étape 2 (bascule) : la droite reste ${after.R.name}, l’ancien dessus (${after.L.name}) passe à gauche, `
      + `et le nouveau dessus est l’opposé de la face qui était à gauche, donc le ${after.U.name}.`,
      { figure: figure(state) });
  }
  // v === 9 : pile en couches (cubes cachés sous les autres inclus)
  const a = ri(3, 4);
  const b = ri(3, 4);
  const c = ri(2, a);
  const d = ri(2, b);
  const e = ri(1, 3);
  const total = a * b + c * d + e;
  return numQ(q,
    `On empile des cubes en couches pleines : la couche du bas fait ${a} cubes sur ${b}, `
    + `la couche du milieu fait ${c} cubes sur ${d}, et on pose encore ${e} cube(s) tout en haut. `
    + 'Combien de cubes y a-t-il en tout, y compris ceux qu’on ne voit pas ?',
    total,
    `Bas : ${a} × ${b} = ${a * b}. Milieu : ${c} × ${d} = ${c * d}. Haut : ${e}. `
    + `Total : ${a * b} + ${c * d} + ${e} = ${total} cubes.`,
    { unit: 'cubes' });
}

/* ---------- 4. Raisonnement déductif ---------- */
// Appariement personnes/objets : les indices sont ajoutés jusqu’à ce que la
// solution soit UNIQUE (vérifié par énumération complète des permutations).
function permutations(arr) {
  if (arr.length <= 1) return [arr];
  const out = [];
  arr.forEach((x, i) => {
    for (const rest of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) {
      out.push([x, ...rest]);
    }
  });
  return out;
}
function matchingClues(persons, items, solution) {
  // solution[i] = index de l’objet de persons[i]. Indices négatifs d’abord.
  const negatives = [];
  const positives = [];
  persons.forEach((p, i) => {
    items.forEach((item, j) => {
      const clue = { i, j, positive: solution[i] === j };
      (clue.positive ? positives : negatives).push(clue);
    });
  });
  const candidates = [...shuffle(negatives), ...shuffle(positives)];
  const clues = [];
  const countSolutions = () => permutations(items.map((_, j) => j))
    .filter((perm) => clues.every((c) => (perm[c.i] === c.j) === c.positive)).length;
  for (const cand of candidates) {
    const before = countSolutions();
    if (before === 1) break;
    clues.push(cand);
    // Ne garder que les indices qui réduisent vraiment le nombre de
    // solutions : un indice redondant le resterait avec les suivants.
    if (countSolutions() >= before) clues.pop();
  }
  return clues;
}

function genDeductive(q, v) {
  const names = sample(NAMES, 5);
  if (v === 0) { // tous les X sont des Y
    const cases = [
      { x: 'chien', xs: 'chiens', y: 'mammifère', other: 'oiseau', pet: 'Rex' },
      { x: 'chat', xs: 'chats', y: 'mammifère', other: 'poisson', pet: 'Misty' },
      { x: 'aigle', xs: 'aigles', y: 'oiseau', other: 'mammifère', pet: 'Vent' },
      { x: 'truite', xs: 'truites', y: 'poisson', other: 'oiseau', pet: 'la truite du bassin' },
      { x: 'chêne', xs: 'chênes', y: 'arbre', other: 'fleur', pet: 'le grand chêne du parc' },
      { x: 'rose', xs: 'roses', y: 'fleur', other: 'arbre', pet: 'la rose du jardin' },
    ];
    const c = pick(cases);
    const who = c.pet.startsWith('le ') || c.pet.startsWith('la ') ? c.pet : c.pet;
    return mcq(q,
      `${cheer(q)}Tous les ${c.xs} sont des ${c.y}s. ${who[0].toUpperCase() + who.slice(1)} est un ${c.x}. Que peut-on dire à coup sûr ?`,
      `C’est ${c.y === 'fleur' ? 'une' : 'un'} ${c.y}`,
      [`C’est un ${c.other}`, `Ce n’est pas ${c.y === 'fleur' ? 'une' : 'un'} ${c.y}`, 'On ne peut rien savoir'],
      `Puisque tous les ${c.xs} sont des ${c.y}s, c’est forcément ${c.y === 'fleur' ? 'une' : 'un'} ${c.y}.`);
  }
  if (v === 1) { // ordre de 3 tailles
    const [a, b, c] = names;
    const askSmall = Math.random() < 0.5;
    return mcq(q,
      `${cheer(q)}${a} est plus ${adj(a, 'grand', 'grande')} que ${b}. ${b} est plus ${adj(b, 'grand', 'grande')} que ${c}. `
      + `Qui est ${askSmall ? 'le plus petit ou la plus petite' : 'le plus grand ou la plus grande'} des trois ?`,
      askSmall ? c : a,
      [askSmall ? a : c, b, 'On ne peut pas savoir'],
      `L’ordre est ${a} > ${b} > ${c} : ${askSmall ? adj(c, 'le plus petit', 'la plus petite') + ' est donc ' + c : adj(a, 'le plus grand', 'la plus grande') + ' est donc ' + a}.`);
  }
  if (v === 2) { // élimination dans 3 boîtes
    const cols = sample(COLORS, 3);
    const object = pick(['une clé', 'une bille', 'un autocollant', 'une pièce']);
    return mcq(q,
      `${cheer(q)}${object[0].toUpperCase() + object.slice(1)} est caché(e) dans une des trois boîtes : `
      + `${cols[0].name}, ${cols[1].name} ou ${cols[2].name}. Elle n’est pas dans la boîte ${cols[0].name}, `
      + `ni dans la boîte ${cols[1].name}. Où est-elle ?`,
      `Dans la boîte ${cols[2].name}`,
      [`Dans la boîte ${cols[0].name}`, `Dans la boîte ${cols[1].name}`, 'On ne peut pas savoir'],
      `Par élimination : ni ${cols[0].name}, ni ${cols[1].name}, donc forcément la boîte ${cols[2].name}.`);
  }
  if (v === 3) { // ordre d’arrivée de 4 coureurs
    const [a, b, c, d] = names;
    const statements = shuffle([
      `${a} arrive avant ${b}`, `${b} arrive avant ${c}`, `${c} arrive avant ${d}`,
    ]);
    return mcq(q,
      `Quatre coureurs terminent une course. ${statements.join('. ')}. Qui arrive en deuxième position ?`,
      b, [a, c, d],
      `L’ordre complet est ${a}, ${b}, ${c}, ${d} : la deuxième place est pour ${b}.`);
  }
  if (v === 4) { // aucun X n’est Y
    const [col] = sample(COLORS, 1);
    const shape = pick(['circle', 'square', 'triangle', 'star']);
    return mcq(q,
      `Aucun jeton ${col.name} n’est un ${SHAPE_NAMES[shape]}. Ce jeton-ci est ${col.name}. Que peut-on dire à coup sûr ?`,
      `Ce n’est pas un ${SHAPE_NAMES[shape]}`,
      [`C’est un ${SHAPE_NAMES[shape]}`, 'Il est d’une autre couleur', 'On ne peut rien conclure'],
      `La règle exclut tous les jetons ${col.name}s des ${SHAPE_NAMES[shape]}s, donc celui-ci n’en est pas un.`);
  }
  if (v === 5 || v === 8) { // appariement (3 puis 4 personnes), solution unique vérifiée
    const n = v === 5 ? 3 : 4;
    const persons = names.slice(0, n);
    const items = v === 5
      ? sample(['un chat', 'un chien', 'un lapin', 'un poisson rouge'], n)
      : sample(['un livre', 'un ballon', 'une guitare', 'un vélo', 'un appareil photo'], n);
    const solution = shuffle(items.map((_, j) => j));
    const clues = matchingClues(persons, items, solution);
    const clueText = clues.map((c) => (c.positive
      ? `${persons[c.i]} a ${items[c.j]}`
      : `${persons[c.i]} n’a pas ${items[c.j]}`)).join('. ');
    const givenAway = new Set(clues.filter((c) => c.positive).map((c) => c.i));
    const askable = persons.map((_, i) => i).filter((i) => !givenAway.has(i));
    const who = askable.length ? pick(askable) : ri(0, n - 1);
    const correct = items[solution[who]];
    const distractors = items.filter((_, j) => j !== solution[who]);
    if (distractors.length < 3) distractors.push('On ne peut pas savoir');
    return mcq(q,
      `${persons.join(', ')} ont chacun ${v === 5 ? 'un animal différent' : 'un objet différent'} : `
      + `${items.join(', ')}. Indices : ${clueText}. Qu’a ${persons[who]} ?`,
      correct, distractors,
      `En croisant les indices et en éliminant les possibilités une à une, il ne reste qu’une `
      + `répartition possible : ${persons.map((p, i) => `${p} a ${items[solution[i]]}`).join(', ')}. `
      + `Donc ${persons[who]} a ${correct}.`);
  }
  if (v === 6) { // ordre de 5, position demandée
    const order = names;
    const statements = shuffle(order.slice(0, 4).map((p, i) => `${p} est plus ${adj(p, 'grand', 'grande')} que ${order[i + 1]}`));
    const pos = ri(1, 3); // 2e, 3e ou 4e
    return mcq(q,
      `Cinq amis comparent leurs tailles. ${statements.join('. ')}. `
      + `Qui occupe la ${pos + 1}e place en taille ?`,
      order[pos],
      sample(order.filter((_, i) => i !== pos), 3),
      `En chaînant les comparaisons : ${order.join(' > ')}. La place n°${pos + 1} est pour ${order[pos]}.`);
  }
  if (v === 7) { // chaîne de catégories
    const [col] = sample(COLORS, 1);
    const shape = pick(['circle', 'square', 'triangle']);
    const material = pick(['en bois', 'en métal', 'en plastique']);
    return mcq(q,
      `Tous les jetons ${col.name}s sont des ${SHAPE_NAMES[shape]}s. Tous les ${SHAPE_NAMES[shape]}s sont ${material}. `
      + `Ce jeton-ci est ${col.name}. Que peut-on conclure à coup sûr ?`,
      `Il est ${material}`,
      [`Il n’est pas ${material}`, `Tous les jetons ${material} sont ${col.name}s`, 'On ne peut rien conclure'],
      `Chaîne de déduction : ${col.name} → ${SHAPE_NAMES[shape]} → ${material}. Le jeton est donc ${material}. `
      + 'En revanche, la réciproque (« tous les jetons ' + material + ' sont ' + col.name + 's ») n’est pas garantie.');
  }
  // v === 9 : un seul dit la vérité (unicité vérifiée par énumération)
  const persons = names.slice(0, 3);
  const object = pick(['le dernier gâteau', 'la clé du jardin', 'le ballon de la classe']);
  for (let attempt = 0; attempt < 300; attempt++) {
    const statements = persons.map((p, i) => {
      const accuse = Math.random() < 0.6;
      const target = accuse
        ? pick([0, 1, 2].filter((j) => j !== i))
        : ri(0, 2);
      return { i, accuse, target };
    });
    const solutions = [0, 1, 2].filter((culprit) => {
      const trueCount = statements.filter((s) =>
        (s.accuse ? culprit === s.target : culprit !== s.target)).length;
      return trueCount === 1;
    });
    if (solutions.length !== 1) continue;
    const culprit = solutions[0];
    const text = statements.map((s) => (s.accuse
      ? `${persons[s.i]} dit : « C’est ${persons[s.target]} qui a pris ${object}. »`
      : `${persons[s.i]} dit : « Ce n’est pas ${persons[s.target]} qui a pris ${object}. »`)).join(' ');
    return mcq(q,
      `Quelqu’un a pris ${object}. ${text} On sait qu’un seul des trois dit la vérité. Qui a pris ${object} ?`,
      persons[culprit],
      [...persons.filter((_, i) => i !== culprit), 'On ne peut pas savoir'],
      `On essaie chaque coupable possible et on compte les phrases vraies : seul le cas « c’est ${persons[culprit]} » `
      + 'donne exactement une phrase vraie. C’est donc ' + persons[culprit] + '.');
  }
  // Repli (pratiquement jamais atteint) : appariement simple à solution unique.
  return genDeductive(q, 5);
}

/* ---------- 5. Raisonnement inductif ---------- */
function genInductive(q, v) {
  if (v === 0) { // parité
    const even = Math.random() < 0.5;
    const start = ri(2, 9) * 2 + (even ? 0 : 1);
    const seq = [start, start + 2, start + 4, start + 6];
    const correct = start + 8;
    const wrong = [correct + 1, correct + 3, correct - 1];
    return mcq(q,
      `${cheer(q)}Ces nombres suivent une règle : ${seq.join(', ')}. Lequel peut continuer la série ?`,
      correct, wrong,
      `Ce sont tous des nombres ${even ? 'pairs' : 'impairs'} : ${correct} est ${even ? 'pair' : 'impair'}, les autres propositions non.`);
  }
  if (v === 1) { // même lettre de départ
    const pools = {
      p: ['pomme', 'poire', 'pain', 'poisson', 'papillon'],
      b: ['banane', 'bateau', 'ballon', 'bouteille', 'biscuit'],
      c: ['chat', 'citron', 'cahier', 'carotte', 'chaise'],
      m: ['maison', 'mouton', 'montagne', 'musique', 'melon'],
    };
    const letters = Object.keys(pools);
    const letter = pick(letters);
    const words = shuffle(pools[letter]);
    const examples = words.slice(0, 3);
    const correct = words[3];
    const distractors = sample(letters.filter((l) => l !== letter), 3)
      .map((l) => pick(pools[l]));
    return mcq(q,
      `${cheer(q)}Ces mots vont ensemble : ${examples.join(', ')}. Lequel va avec eux ?`,
      correct, distractors,
      `Ils commencent tous par la lettre « ${letter} », comme « ${correct} ».`);
  }
  if (v === 2) { // nombre de figures croissant
    const shape = pick(['circle', 'star', 'triangle', 'heart']);
    const n = ri(1, 3);
    return figQ(q,
      `${cheer(q)}Regarde la rangée : le nombre de figures augmente à chaque fois. Quelle figure vient ensuite ?`,
      F(shape, { count: n + 3 }),
      [F(shape, { count: n + 2 }), F(shape, { count: n + 4 }), F(shape, { count: n + 1 })],
      `On passe de ${n} à ${n + 1}, puis ${n + 2} figures : la suivante en compte ${n + 3}.`,
      { figure: ROW([F(shape, { count: n }), F(shape, { count: n + 1 }), F(shape, { count: n + 2 })]) });
  }
  if (v === 3) { // multiples
    const k = ri(3, 6);
    const examples = [k, 2 * k, 3 * k, 4 * k];
    const correct = 6 * k;
    const wrong = [correct + 1, correct - 1, correct + k - 1].filter((x) => x % k !== 0);
    return mcq(q,
      `Ces nombres suivent une règle : ${examples.join(', ')}. Lequel suit la même règle ?`,
      correct, wrong,
      `Ce sont les multiples de ${k} : ${correct} = 6 × ${k} en est un, les autres propositions non.`);
  }
  if (v === 4) { // lettre double
    const doubles = ['balle', 'pomme', 'terre', 'verre', 'fille', 'gomme', 'salle'];
    const singles = ['table', 'chaise', 'livre', 'porte', 'nuage', 'citron', 'jardin'];
    const words = shuffle(doubles);
    return mcq(q,
      `Ces mots vont ensemble : ${words.slice(0, 3).join(', ')}. Lequel va avec eux ?`,
      words[3], sample(singles, 3),
      `Ils contiennent tous une lettre double (deux fois la même lettre côte à côte), comme « ${words[3]} ».`);
  }
  if (v === 5) { // carrés parfaits
    const base = ri(2, 4);
    const examples = [0, 1, 2, 3].map((i) => (base + i) ** 2);
    const correct = (base + 4) ** 2;
    const wrong = [correct - 1, correct + 2, correct + 10]
      .filter((x) => !Number.isInteger(Math.sqrt(x)));
    return mcq(q,
      `Ces nombres suivent une règle : ${examples.join(', ')}. Lequel suit la même règle ?`,
      correct, wrong,
      `Ce sont des carrés : ${base}², ${base + 1}², ${base + 2}², ${base + 3}²… Le suivant est ${base + 4}² = ${correct}.`);
  }
  if (v === 6) { // fonction affine déduite d’exemples
    const a = ri(2, 4);
    const b = ri(1, 9);
    const f = (x) => a * x + b;
    const x = ri(5, 8);
    return numQ(q,
      `Une machine transforme les nombres ainsi : 1 → ${f(1)}, 2 → ${f(2)}, 3 → ${f(3)}. `
      + `Que donne-t-elle pour ${x} ?`,
      f(x),
      `À chaque fois, on multiplie par ${a} puis on ajoute ${b} : ${a} × ${x} + ${b} = ${f(x)}.`);
  }
  if (v === 7) { // nombre de lettres d’un mot
    const words = ['chat', 'soleil', 'maison', 'papillon', 'train', 'jardin', 'orange', 'ballon', 'rivière', 'montagne'];
    const chosen = sample(words, 4);
    const examples = chosen.slice(0, 3).map((w) => `${w} → ${w.length}`).join(', ');
    const target = chosen[3];
    return numQ(q,
      `On associe à chaque mot un nombre : ${examples}. Quel nombre correspond à « ${target} » ?`,
      target.length,
      `Le nombre est celui des lettres du mot : « ${target} » en compte ${target.length}.`);
  }
  if (v === 8) { // fonction quadratique
    const b = ri(1, 9);
    const f = (x) => x * x + b;
    const x = ri(5, 7);
    return numQ(q,
      `Une machine transforme les nombres ainsi : 2 → ${f(2)}, 3 → ${f(3)}, 4 → ${f(4)}. `
      + `Que donne-t-elle pour ${x} ?`,
      f(x),
      `La machine élève au carré puis ajoute ${b} : ${x}² + ${b} = ${x * x} + ${b} = ${f(x)}.`);
  }
  // v === 9 : multiples impairs de k (k, 3k, 5k, 7k, …)
  const k = ri(3, 6);
  const examples = [k, 3 * k, 5 * k, 7 * k];
  const correct = 9 * k;
  return mcq(q,
    `Ces nombres suivent une règle : ${examples.join(', ')}. Lequel suit la même règle ?`,
    correct, [8 * k, correct + 1, correct - 2],
    `Ce sont les multiples de ${k} obtenus avec un multiplicateur impair : 1×${k}, 3×${k}, 5×${k}, 7×${k}, `
    + `donc ensuite 9×${k} = ${correct}. ${8 * k} est un multiple de ${k} mais avec un multiplicateur pair.`);
}

/* ---------- 6. Raisonnement séquentiel ---------- */
function genSequential(q, v) {
  if (v === 0) { // +k
    const k = ri(2, 5);
    const start = ri(2, 12);
    const seq = [0, 1, 2, 3].map((i) => start + i * k);
    return numQ(q,
      `${cheer(q)}Complète la suite : ${seq.join(', ')}, …`,
      start + 4 * k,
      `On ajoute ${k} à chaque fois : ${seq[3]} + ${k} = ${start + 4 * k}.`);
  }
  if (v === 1) { // −k
    const k = ri(2, 4);
    const start = ri(14, 24);
    const seq = [0, 1, 2, 3].map((i) => start - i * k);
    return numQ(q,
      `${cheer(q)}Complète la suite : ${seq.join(', ')}, …`,
      start - 4 * k,
      `On retire ${k} à chaque fois : ${seq[3]} − ${k} = ${start - 4 * k}.`);
  }
  if (v === 2) { // lettres, une sur deux
    const start = ri(0, 12);
    const letters = [0, 1, 2, 3].map((i) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[start + 2 * i]);
    const next = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[start + 8];
    return textQ(q,
      `${cheer(q)}Complète la suite de lettres : ${letters.join(', ')}, … (une seule lettre)`,
      [next, next.toLowerCase()],
      `On avance de deux lettres dans l’alphabet à chaque fois (on en saute une) : après ${letters[3]} vient ${next}.`);
  }
  if (v === 3) { // ×k
    const k = pick([2, 3]);
    const start = ri(2, 5);
    const seq = [0, 1, 2, 3].map((i) => start * k ** i);
    return numQ(q,
      `Complète la suite : ${seq.join(', ')}, …`,
      start * k ** 4,
      `On multiplie par ${k} à chaque fois : ${seq[3]} × ${k} = ${start * k ** 4}.`);
  }
  if (v === 4) { // +a, −b en alternance
    const a = ri(5, 9);
    const b = ri(2, a - 2);
    const start = ri(3, 12);
    const seq = [start, start + a, start + a - b, start + 2 * a - b, start + 2 * a - 2 * b];
    return numQ(q,
      `Complète la suite : ${seq.join(', ')}, …`,
      seq[4] + a,
      `On alterne +${a} puis −${b}. La dernière opération était −${b}, donc on ajoute ${a} : ${seq[4]} + ${a} = ${seq[4] + a}.`);
  }
  if (v === 5) { // jours de la semaine, un sur deux
    const days = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
    const start = ri(0, 6);
    const seq = [0, 1, 2, 3].map((i) => days[(start + 2 * i) % 7]);
    const next = days[(start + 8) % 7];
    return mcq(q,
      `Complète la suite de jours : ${seq.join(', ')}, …`,
      next,
      sample(days.filter((d) => d !== next), 3),
      `On avance de deux jours à chaque fois (on en saute un) : après ${seq[3]} vient ${next}.`);
  }
  if (v === 6) { // écarts croissants
    const start = ri(1, 8);
    const d = ri(2, 4);
    const seq = [start];
    for (let i = 0; i < 4; i++) seq.push(seq[i] + d + i);
    const next = seq[4] + d + 4;
    return numQ(q,
      `Complète la suite : ${seq.join(', ')}, …`,
      next,
      `Les écarts augmentent de 1 à chaque fois : +${d}, +${d + 1}, +${d + 2}, +${d + 3}, donc ensuite +${d + 4} : ${seq[4]} + ${d + 4} = ${next}.`);
  }
  if (v === 7) { // deux suites entrelacées
    const a0 = ri(2, 9);
    const b0 = ri(20, 40);
    const da = ri(2, 4);
    const db = ri(3, 6);
    const seq = [a0, b0, a0 + da, b0 + db, a0 + 2 * da, b0 + 2 * db];
    return numQ(q,
      `Complète la suite : ${seq.join(', ')}, …`,
      a0 + 3 * da,
      `Deux suites sont entrelacées : aux places impaires ${a0}, ${a0 + da}, ${a0 + 2 * da} (+${da} à chaque fois), `
      + `aux places paires ${b0}, ${b0 + db}, ${b0 + 2 * db}. La place suivante est impaire : ${a0 + 2 * da} + ${da} = ${a0 + 3 * da}.`);
  }
  if (v === 8) { // ×2 + 1, ×2 + 2, ×2 + 3…
    const start = ri(1, 4);
    const seq = [start];
    for (let i = 1; i <= 3; i++) seq.push(seq[i - 1] * 2 + i);
    const next = seq[3] * 2 + 4;
    return numQ(q,
      `Complète la suite : ${seq.join(', ')}, …`,
      next,
      `Chaque terme vaut le double du précédent plus un nombre qui grandit : ×2+1, ×2+2, ×2+3, `
      + `donc ensuite ×2+4 : ${seq[3]} × 2 + 4 = ${next}.`);
  }
  // v === 9 : couples lettre-nombre
  const startL = ri(0, 10);
  const startN = ri(1, 6);
  const pairs = [0, 1, 2, 3].map((i) =>
    `${'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[startL + 2 * i]}${startN + 2 * i}`);
  const nextLetter = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[startL + 8];
  const nextNum = startN + 8;
  return textQ(q,
    `Complète la suite : ${pairs.join(', ')}, … (une lettre suivie d’un nombre, ex. : K7)`,
    [`${nextLetter}${nextNum}`, `${nextLetter} ${nextNum}`, `${nextLetter.toLowerCase()}${nextNum}`],
    `La lettre avance de deux dans l’alphabet et le nombre augmente de 2 à chaque fois : `
    + `après ${pairs[3]} vient ${nextLetter}${nextNum}.`);
}

/* ---------- 7. Classement de formes ---------- */
function genClassification(q, v) {
  const shapes = ['circle', 'square', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'heart', 'cross'];
  if (v === 0) { // intrus : 3 fois la même forme, 1 autre
    const [main, odd] = sample(shapes, 2);
    return figQ(q, `${cheer(q)}Quelle figure est l’intrus ?`,
      F(odd),
      FILLS.map((f) => F(main, { fill: f })),
      `Trois figures sont des ${SHAPE_NAMES[main]}s (plein, contour, semi-transparent) ; le ${SHAPE_NAMES[odd]} est l’intrus.`);
  }
  if (v === 1) { // forme ronde
    const distractors = sample(['square', 'triangle', 'pentagon', 'hexagon', 'diamond'], 3)
      .map((s) => F(s));
    return figQ(q, `${cheer(q)}Quelle figure est ronde, sans aucun côté droit ?`,
      F('circle'), distractors,
      'Seul le cercle est entièrement rond ; les autres figures ont des côtés droits.');
  }
  if (v === 2) { // le plus de côtés
    const chosen = sample(Object.keys(SIDES), 4);
    // Garantir des nombres de côtés tous différents (square/diamond = 4).
    const bySides = {};
    for (const s of chosen) bySides[SIDES[s]] = s;
    const uniq = Object.values(bySides);
    const correct = uniq.reduce((a, b) => (SIDES[a] > SIDES[b] ? a : b));
    const distractors = uniq.filter((s) => s !== correct).map((s) => F(s));
    while (distractors.length < 3) {
      const extra = pick(Object.keys(SIDES).filter((s) =>
        s !== correct && SIDES[s] < SIDES[correct]
        && !distractors.some((d) => d.shape === s)));
      distractors.push(F(extra));
    }
    return figQ(q, `${cheer(q)}Quelle figure a le plus de côtés ?`,
      F(correct), distractors,
      `Le ${SHAPE_NAMES[correct]} a ${SIDES[correct]} côtés, plus que les autres figures proposées.`);
  }
  if (v === 3) { // intrus de remplissage
    const chosen = sample(shapes, 4);
    return figQ(q, 'Quelle figure est l’intrus ?',
      F(chosen[0]),
      chosen.slice(1).map((s) => F(s, { fill: 'outline' })),
      `Trois figures sont en contour ; le ${SHAPE_NAMES[chosen[0]]} plein est l’intrus.`);
  }
  if (v === 4) { // intrus de parité du nombre
    const shape = pick(['circle', 'star', 'triangle', 'square']);
    const oddGroup = Math.random() < 0.5;
    const groupCounts = sample(oddGroup ? [1, 3, 5] : [2, 4, 6], 3);
    const oddCount = pick(oddGroup ? [2, 4, 6] : [1, 3, 5]);
    return figQ(q, 'Quelle figure est l’intrus ?',
      F(shape, { count: oddCount }),
      groupCounts.map((n) => F(shape, { count: n })),
      `Trois figures comptent un nombre ${oddGroup ? 'impair' : 'pair'} de ${SHAPE_NAMES[shape]}s ; `
      + `celle qui en compte ${oddCount} (nombre ${oddGroup ? 'pair' : 'impair'}) est l’intrus.`);
  }
  if (v === 5) { // appartient au groupe montré
    const [main, d1, d2, d3] = sample(shapes, 4);
    const fills = shuffle(FILLS);
    return figQ(q,
      'Les trois figures de la rangée forment une famille. Laquelle des propositions appartient à la même famille ?',
      F(main, { fill: fills[0], rotation: 45 }),
      [F(d1), F(d2, { fill: 'outline' }), F(d3, { fill: 'half' })],
      `La famille est celle des ${SHAPE_NAMES[main]}s, quel que soit le remplissage ou l’orientation.`,
      { figure: ROW(fills.map((f) => F(main, { fill: f }))) });
  }
  if (v === 6) { // intrus de parité des côtés
    const oddSides = ['triangle', 'pentagon', 'star']; // 3, 5, 5 branches
    const evenSides = ['square', 'hexagon', 'diamond']; // 4, 6, 4
    const oddGroup = Math.random() < 0.5;
    const group = oddGroup ? oddSides : evenSides;
    const odd = pick(oddGroup ? evenSides : oddSides);
    return figQ(q, 'Quelle figure est l’intrus ?',
      F(odd), group.map((s) => F(s)),
      oddGroup
        ? 'Le triangle (3 côtés), le pentagone (5) et l’étoile (5 branches) ont un nombre impair de côtés/branches ; l’intrus en a un nombre pair.'
        : 'Le carré (4 côtés), l’hexagone (6) et le losange (4) ont un nombre pair de côtés ; l’intrus en a un nombre impair.');
  }
  if (v === 7) { // deux critères : couleur ET forme
    const [c1, c2] = sample(COLORS, 2);
    const [main, other] = sample(['triangle', 'square', 'circle', 'diamond', 'pentagon'], 2);
    return figQ(q,
      'Les trois figures de la rangée forment une famille. Laquelle des propositions appartient à la même famille ?',
      F(main, { color: c1.hex, fill: 'half' }),
      [F(other, { color: c1.hex }), F(main, { color: c2.hex }), F(other, { color: c2.hex })],
      `La famille réunit deux critères : être un ${SHAPE_NAMES[main]} ET être ${c1.name}. `
      + 'Chaque autre proposition ne respecte qu’un critère, ou aucun.',
      { figure: ROW(FILLS.map((f) => F(main, { color: c1.hex, fill: f }))) });
  }
  if (v === 8) { // intrus d’orientation
    const group = sample([0, 90, 180, 270], 3);
    const odd = pick([45, 135, 225, 315]);
    return figQ(q, 'Quelle flèche est l’intrus ?',
      F('arrow', { rotation: odd }),
      group.map((r) => F('arrow', { rotation: r })),
      'Trois flèches pointent vers un côté (droite, bas, gauche ou haut : rotations de 0°, 90°, 180° ou 270°) ; '
      + 'l’intrus pointe en diagonale.');
  }
  // v === 9 : deux critères, nombre pair ET contour
  const chosen = sample(shapes, 7);
  const examples = [F(chosen[0], { count: 2, fill: 'outline' }),
    F(chosen[1], { count: 4, fill: 'outline' }), F(chosen[2], { count: 6, fill: 'outline' })];
  return figQ(q,
    'Les trois figures de la rangée forment une famille. Laquelle des propositions appartient à la même famille ?',
    F(chosen[3], { count: pick([2, 4, 6]), fill: 'outline' }),
    [F(chosen[4], { count: 4 }), F(chosen[5], { count: 3, fill: 'outline' }),
     F(chosen[6], { count: 5 })],
    'La famille réunit deux critères : un nombre pair de figures ET un remplissage en contour. '
    + 'Chaque autre proposition ne respecte qu’un critère, ou aucun.',
    { figure: ROW(examples) });
}

/* ---------- 8. Mémoire visuelle ---------- */
// Positions sur grille ou suite de formes/couleurs nommées (mots sans
// accent, pour que la restitution tapée au clavier soit sans ambiguïté).
const SHAPE_WORDS = ['cercle', 'triangle', 'losange', 'croix', 'pentagone',
  'hexagone', 'ovale', 'rectangle', 'spirale', 'lune'];
const COLOR_WORDS = ['rouge', 'bleu', 'vert', 'jaune', 'orange', 'violet',
  'rose', 'noir', 'blanc', 'gris', 'marron', 'turquoise'];

function positionsInstance(q, grid, count) {
  const lit = sample(Array.from({ length: grid * grid }, (_, i) => i), count)
    .sort((a, b) => a - b);
  return {
    ...base(q), type: 'positions',
    prompt: `${cheer(q)}Mémorise les cases allumées, puis clique sur les mêmes cases.`,
    stimulusGrid: { grid, lit },
    showMs: 650 * count + 2000, showPhase: true,
    answer: lit,
    explanation: `Il fallait retrouver les ${count} cases allumées sur la grille ${grid}×${grid}.`,
  };
}
function sequenceInstance(q, tokens, { reverse = false, what = 'éléments', group = 0 } = {}) {
  const shown = group > 0
    ? tokens.reduce((acc, t, i) => {
      if (i % group === 0) acc.push([]);
      acc[acc.length - 1].push(t);
      return acc;
    }, []).map((g) => g.join(' · ')).join('   —   ')
    : tokens.join('  ·  ');
  const answerTokens = reverse ? [...tokens].reverse() : tokens;
  return {
    ...base(q), type: 'sequence',
    prompt: reverse
      ? `Mémorise cette suite de ${what}, puis réécris-la À L’ENVERS (du dernier au premier), séparée par des espaces.`
      : `${cheer(q)}Mémorise cette suite de ${what}, puis réécris-la dans le même ordre, séparée par des espaces.`,
    stimulusText: shown,
    showMs: 800 * tokens.length + 1800, showPhase: true,
    answer: answerTokens.join(' '),
    explanation: `Suite présentée : ${tokens.join(', ')}. Réponse attendue : ${answerTokens.join(' ')}.`,
  };
}

function genVisualMemory(q, v) {
  switch (v) {
    case 0: return positionsInstance(q, 3, 3);
    case 1: return sequenceInstance(q, sample(SHAPE_WORDS, 3), { what: 'formes' });
    case 2: return sequenceInstance(q, sample(COLOR_WORDS, 3), { what: 'couleurs' });
    case 3: return positionsInstance(q, 3, 4);
    case 4: return sequenceInstance(q, sample(SHAPE_WORDS, 4), { what: 'formes' });
    case 5: return sequenceInstance(q, sample(SHAPE_WORDS, 4), { what: 'formes', reverse: true });
    case 6: return positionsInstance(q, 4, 5);
    case 7: return sequenceInstance(q, sample(SHAPE_WORDS, 6), { what: 'formes' });
    case 8: return positionsInstance(q, 5, 6);
    default: { // formes et couleurs alternées, restitution à l’envers
      const shapeWords = sample(SHAPE_WORDS, 3);
      const colorWords = sample(COLOR_WORDS, 3);
      const tokens = [];
      for (let i = 0; i < 3; i++) tokens.push(shapeWords[i], colorWords[i]);
      return sequenceInstance(q, tokens, { what: 'formes et couleurs en alternance', reverse: true });
    }
  }
}

/* ---------- 9. Mémoire auditive simulée ---------- */
// Suites rythmées affichées par groupes, à lire « à voix haute dans sa tête »
// comme si on les entendait, puis à restituer dans l’ordre.
const SYLLABLES = ['ba', 'lo', 'mi', 'tu', 'ra', 'se', 'ko', 'pi', 'du', 'fa',
  'ne', 'vo', 'zu', 'ga', 'ri', 'mo', 'ta', 'lu', 'be', 'ki'];
const CONFUSABLE = ['ba', 'pa', 'da', 'ta', 'ga', 'ka', 'ma', 'na'];
const PLAIN_WORDS = ['chat', 'pomme', 'train', 'livre', 'porte', 'fleur',
  'table', 'lune', 'soleil', 'jardin', 'bateau', 'ballon', 'cahier', 'crayon',
  'maison', 'poisson', 'lapin', 'orange', 'banane', 'citron', 'nuage', 'sable'];

function rhythmicInstance(q, tokens, { reverse = false, what = 'syllabes', group = 2, sep = '-' } = {}) {
  const shown = tokens.reduce((acc, t, i) => {
    if (i % group === 0) acc.push([]);
    acc[acc.length - 1].push(t);
    return acc;
  }, []).map((g) => g.join(sep)).join('   —   ');
  const answerTokens = reverse ? [...tokens].reverse() : tokens;
  return {
    ...base(q), type: 'sequence',
    prompt: reverse
      ? `Lis cette suite de ${what} à voix haute dans ta tête, groupe par groupe comme un rythme. `
        + 'Ensuite, réécris-la À L’ENVERS (du dernier élément au premier), séparée par des espaces.'
      : `${cheer(q)}Lis cette suite de ${what} à voix haute dans ta tête, groupe par groupe comme un rythme. `
        + 'Ensuite, réécris-la dans le même ordre, séparée par des espaces.',
    stimulusText: shown,
    showMs: 750 * tokens.length + 2000, showPhase: true,
    answer: answerTokens.join(' '),
    explanation: `Suite présentée : ${tokens.join(', ')}. Réponse attendue : ${answerTokens.join(' ')}.`,
  };
}

function genAuditoryMemory(q, v) {
  switch (v) {
    case 0: return rhythmicInstance(q, sample(SYLLABLES, 3), { group: 3 });
    case 1: return rhythmicInstance(q, sample(SYLLABLES, 4), { group: 2 });
    case 2: return rhythmicInstance(q, sample(PLAIN_WORDS, 3), { what: 'mots', group: 3, sep: ' · ' });
    case 3: return rhythmicInstance(q, sample(SYLLABLES, 6), { group: 3 });
    case 4: return rhythmicInstance(q, sample(PLAIN_WORDS, 5), { what: 'mots', group: 3, sep: ' · ' });
    case 5: return rhythmicInstance(q, sample(CONFUSABLE, 6), { group: 2 });
    case 6: return rhythmicInstance(q, sample(SYLLABLES, 8), { group: 2 });
    case 7: return rhythmicInstance(q, sample(PLAIN_WORDS, 7), { what: 'mots', group: 4, sep: ' · ' });
    case 8: return rhythmicInstance(q, sample(SYLLABLES, 10), { group: 2 });
    default: return rhythmicInstance(q, sample(SYLLABLES, 8), { group: 2, reverse: true });
  }
}

/* ---------- 10. Compréhension de situations ---------- */
function genSituations(q, v) {
  const [name, friend] = sample(NAMES, 2);
  if (v === 0) { // objet perdu d’un ami
    const object = pick([
      { text: 'le crayon préféré', pron: 'le' }, { text: 'la gomme', pron: 'la' },
      { text: 'le bonnet', pron: 'le' }, { text: 'la casquette', pron: 'la' },
    ]);
    return mcq(q,
      `${cheer(q)}Dans la cour, ${name} trouve ${object.text} de ${friend}, qui ${object.pron} cherchait partout. Que devrait faire ${name} ?`,
      `${object.pron === 'le' ? 'Le' : 'La'} rendre à ${friend}`,
      ['Le garder pour soi', 'Le cacher pour rigoler', 'Le jeter à la poubelle'],
      `L’objet appartient à ${friend} : le lui rendre est à la fois honnête et gentil.`);
  }
  if (v === 1) { // cause simple
    const cases = [
      { s: `${name} rentre à la maison avec les chaussures pleines de boue. Il a plu toute la journée et le chemin traverse un champ.`,
        ask: 'Pourquoi ses chaussures sont-elles pleines de boue ?',
        good: 'Parce qu’il a marché dans la boue du champ mouillé par la pluie',
        wrong: ['Parce qu’il a couru très vite', 'Parce que ses chaussures sont neuves', 'Parce qu’il faisait nuit'],
        why: 'La pluie a transformé la terre du champ en boue, qui s’est collée aux chaussures.' },
      { s: `${name} met un gros manteau, une écharpe et des gants avant de sortir. Dehors, l’herbe est blanche de givre.`,
        ask: `Pourquoi s’habille-t-${pron(name)} si chaudement ?`,
        good: 'Parce qu’il fait très froid dehors',
        wrong: ['Parce qu’il va à la piscine', 'Parce que c’est l’été', 'Parce qu’il veut se déguiser'],
        why: 'Le givre montre qu’il gèle : manteau, écharpe et gants protègent du froid.' },
      { s: `Le ventre de ${name} gargouille pendant le cours du matin. Ce matin, ${pron(name)} est ${adj(name, 'parti', 'partie')} sans prendre de petit-déjeuner.`,
        ask: 'Pourquoi son ventre gargouille-t-il ?',
        good: `Parce qu’${pron(name)} a faim, n’ayant pas mangé le matin`,
        wrong: [`Parce qu’${pron(name)} a trop mangé`, `Parce qu’${pron(name)} a sommeil`, 'Parce que la classe est bruyante'],
        why: 'Sans petit-déjeuner, l’estomac vide gargouille : c’est un signe de faim.' },
    ];
    const c = pick(cases);
    return mcq(q, `${cheer(q)}${c.s} ${c.ask}`, c.good, c.wrong, c.why);
  }
  if (v === 2) { // partager
    const food = pick(['des biscuits', 'des morceaux de pomme', 'des raisins', 'des crackers']);
    return mcq(q,
      `${cheer(q)}À la récréation, ${name} a ${food} pour le goûter. ${friend}, à côté, n’a rien à manger et regarde ${food} avec envie. Que peut faire ${name} de gentil ?`,
      `Partager son goûter avec ${friend}`,
      [`Tout manger très vite devant ${luiElle(friend)}`, 'Cacher son goûter', `Se moquer ${deLuiElle(friend)}`],
      'Partager quand on a assez et que l’autre n’a rien, c’est être attentif aux autres.');
  }
  if (v === 3) { // bus manqué
    const minutes = pick([5, 10, 15]);
    return mcq(q,
      `${name} arrive à l’arrêt de tap-tap à 8 h ${minutes === 5 ? '05' : minutes}, mais le tap-tap de 8 h 00 est déjà parti. `
      + `${Pron(name)} doit être à l’école à 8 h 30. Quelle est la meilleure chose à faire ?`,
      'Attendre le prochain tap-tap et prévenir l’école si besoin',
      ['Attendre sans rien faire en espérant que le tap-tap revienne en arrière',
       'Rentrer à la maison et abandonner la journée',
       'Courir après le tap-tap sur la route'],
      'Le bus parti ne reviendra pas : vérifier le prochain passage et prévenir permet de limiter le retard, en sécurité.');
  }
  if (v === 4) { // ami triste
    return mcq(q,
      `${friend} est ${adj(friend, 'assis seul', 'assise seule')} dans un coin de la cour, la tête baissée. Hier, son équipe a perdu le match qu’elle préparait depuis des semaines. `
      + `Que peut faire ${name} pour l’aider ?`,
      `Aller s’asseoir près ${deLuiElle(friend)}, l’écouter et lui montrer qu’${pron(friend)} n’est pas ${adj(friend, 'seul', 'seule')}`,
      ['Lui dire que ce n’est pas grave et changer de sujet',
       'Raconter sa propre victoire de la veille',
       `${adj(friend, 'Le laisser', 'La laisser')} complètement ${adj(friend, 'seul', 'seule')} sans rien dire`],
      'Écouter et reconnaître la déception aide plus que minimiser ou comparer : la présence compte d’abord.');
  }
  if (v === 5) { // sécurité
    const cases = [
      { s: `${name} veut traverser une rue où les voitures passent vite. Le passage piéton est à une vingtaine de mètres.`,
        good: 'Marcher jusqu’au passage piéton, regarder des deux côtés, puis traverser',
        wrong: [`Traverser en courant là où ${pron(name)} est`, 'Traverser en regardant son téléphone', 'Traverser les yeux fermés pour aller vite'],
        why: 'Le passage piéton et le coup d’œil des deux côtés réduisent le risque : les conducteurs s’y attendent à voir des piétons.' },
      { s: `${name} part faire du vélo avec des amis. Son casque est resté à la maison.`,
        good: 'Prendre le temps de mettre son casque avant de partir',
        wrong: ['Partir sans casque pour ne pas faire attendre les amis', 'Mettre le casque sur le guidon', 'Rouler très lentement pour compenser'],
        why: 'Le casque protège la tête en cas de chute, même à petite vitesse : quelques secondes valent la peine.' },
    ];
    const c = pick(cases);
    return mcq(q, `${c.s} Quelle est la conduite la plus sûre ?`, c.good, c.wrong, c.why);
  }
  if (v === 6) { // conflit dans un travail de groupe
    return mcq(q,
      `Dans un travail de groupe, ${name} et ${friend} veulent tous les deux présenter le résultat à la classe, et la discussion commence à s’énerver. `
      + 'Quelle solution est la plus constructive ?',
      'Se répartir la présentation en deux parties, ou tirer au sort qui présente cette fois-ci',
      ['Crier plus fort que l’autre pour imposer son choix',
       'Abandonner le travail de groupe',
       'Demander aux autres de choisir un camp'],
      'Partager la tâche ou décider par un moyen neutre (tirage au sort) règle le conflit sans perdant humilié.');
  }
  if (v === 7) { // informations contradictoires
    const place = pick(['la bibliothèque', 'la librairie', 'l’école']);
    return mcq(q,
      `${name} veut aller à ${place} samedi. Un ami lui dit qu’elle/il ouvre à 9 h, un autre affirme que c’est fermé le samedi. `
      + 'Que devrait faire ' + name + ' pour être sûr(e) ?',
      `Vérifier l’horaire sur l’affiche officielle ou le site de ${place}`,
      ['Croire l’ami qui parle le plus fort',
       'Y aller au hasard en espérant que ce soit ouvert',
       'Renoncer définitivement à y aller'],
      'Quand deux informations se contredisent, on tranche en consultant la source officielle plutôt qu’en devinant.');
  }
  if (v === 8) { // erreur de facturation
    const amount = pick([500, 750, 1000, 1500]);
    return mcq(q,
      `${name} travaille dans une petite boutique et s’aperçoit qu’un client a été facturé ${amount} gourdes de trop à cause d’une erreur de caisse. `
      + 'Le client est déjà parti, mais son numéro est sur la facture. Quelle est la conduite la plus appropriée ?',
      'Signaler l’erreur à son responsable et contacter le client pour le rembourser',
      ['Ne rien dire : tant pis pour le client',
       'Garder la différence pour soi',
       'Attendre de voir si le client s’en aperçoit un jour'],
      'L’honnêteté impose de corriger l’erreur et de rembourser, même si le client ne s’en est pas aperçu : '
      + 'c’est aussi ce qui préserve la confiance dans la boutique.');
  }
  // v === 9 : ressource commune limitée
  return mcq(q,
    `Plusieurs familles partagent un jardin et un seul robinet. En plein été, l’eau commence à manquer et tout le monde veut arroser le soir. `
    + 'Quelle solution est la plus juste et la plus efficace ?',
    'Convenir ensemble d’horaires d’arrosage à tour de rôle et limiter la quantité par famille',
    ['Que le premier arrivé prenne toute l’eau dont il a envie',
     'Interdire le jardin à tout le monde',
     'Laisser chacun se débrouiller sans aucune règle'],
    'Une ressource commune limitée se gère par des règles acceptées par tous : tours de rôle et quantités raisonnables '
    + 'évitent à la fois le gaspillage et les disputes.');
}

/* ---------- 11. Relations spatiales ---------- */
function genSpatial(q, v) {
  if (v === 0) { // coin d’une grille
    const corners = [
      { idx: 0, label: 'en haut à gauche' }, { idx: 2, label: 'en haut à droite' },
      { idx: 6, label: 'en bas à gauche' }, { idx: 8, label: 'en bas à droite' },
    ];
    const target = pick(corners);
    return figQ(q,
      `${cheer(q)}Dans quelle grille l’étoile est-elle ${target.label} ?`,
      GRID({ [target.idx]: F('star') }),
      corners.filter((c) => c.idx !== target.idx).map((c) => GRID({ [c.idx]: F('star') })),
      `Le coin ${target.label} est la case située ${target.label} de la grille.`);
  }
  if (v === 1) { // relation immédiate dans une grille
    const [a, b] = sample(['circle', 'square', 'triangle', 'star', 'heart'], 2);
    const above = Math.random() < 0.5;
    // Grille 3×3, indices 0..8 ; b est au centre (4).
    const correct = above ? { 1: F(a), 4: F(b) } : { 3: F(a), 4: F(b) };
    const distractors = above
      ? [{ 7: F(a), 4: F(b) }, { 3: F(a), 4: F(b) }, { 0: F(a), 4: F(b) }]
      : [{ 5: F(a), 4: F(b) }, { 1: F(a), 4: F(b) }, { 0: F(a), 4: F(b) }];
    return figQ(q,
      `${cheer(q)}Dans quelle grille le ${SHAPE_NAMES[a]} est-il immédiatement ${above ? 'au-dessus' : 'à gauche'} du ${SHAPE_NAMES[b]} ?`,
      GRID(correct), distractors.map((m) => GRID(m)),
      `Il faut le ${SHAPE_NAMES[a]} dans la case juste ${above ? 'au-dessus' : 'à gauche'} de celle du ${SHAPE_NAMES[b]}, `
      + 'pas en diagonale ni de l’autre côté.');
  }
  if (v === 2 || v === 3) { // rangée : à gauche de / entre
    const chosen = sample(['circle', 'square', 'triangle', 'star', 'heart', 'diamond', 'cross'], 5);
    const i = ri(1, 3);
    if (v === 2) {
      return mcq(q,
        `${cheer(q)}Regarde la rangée de figures. Quelle figure est juste à gauche du ${SHAPE_NAMES[chosen[i]]} ?`,
        SHAPE_NAMES[chosen[i - 1]],
        sample(chosen.filter((_, j) => j !== i - 1), 3).map((s) => SHAPE_NAMES[s]),
        `En lisant la rangée de gauche à droite, juste avant le ${SHAPE_NAMES[chosen[i]]} se trouve le ${SHAPE_NAMES[chosen[i - 1]]}.`,
        { figure: ROW(chosen.map((s) => F(s))) });
    }
    return mcq(q,
      `Regarde la rangée de figures. Quelle figure est entre le ${SHAPE_NAMES[chosen[i - 1]]} et le ${SHAPE_NAMES[chosen[i + 1]]} ?`,
      SHAPE_NAMES[chosen[i]],
      sample(chosen.filter((_, j) => j !== i), 3).map((s) => SHAPE_NAMES[s]),
      `Le ${SHAPE_NAMES[chosen[i]]} est encadré par le ${SHAPE_NAMES[chosen[i - 1]]} à gauche et le ${SHAPE_NAMES[chosen[i + 1]]} à droite.`,
      { figure: ROW(chosen.map((s) => F(s))) });
  }
  if (v === 4) { // coordonnées ligne/colonne
    let r = ri(0, 2);
    let c = ri(0, 2);
    if (r === c) c = (c + 1) % 3;
    const shape = pick(['star', 'circle', 'heart', 'triangle']);
    const label = (rr, cc) => `ligne ${rr + 1}, colonne ${cc + 1}`;
    const candidates = shuffle([[c, r], [(r + 1) % 3, c], [r, (c + 1) % 3], [(r + 2) % 3, (c + 2) % 3]])
      .map(([rr, cc]) => label(rr, cc))
      .filter((s, idx, arr) => s !== label(r, c) && arr.indexOf(s) === idx)
      .slice(0, 3);
    return mcq(q,
      `Dans cette grille, les lignes se comptent de haut en bas et les colonnes de gauche à droite. `
      + `Où se trouve le ${SHAPE_NAMES[shape]} ?`,
      label(r, c), candidates,
      `Le ${SHAPE_NAMES[shape]} est sur la ligne ${r + 1} (en comptant depuis le haut) et la colonne ${c + 1} (depuis la gauche).`,
      { figure: GRID({ [r * 3 + c]: F(shape) }) });
  }
  if (v === 5 || v === 6) { // directions cardinales et tours
    const dirs = ['nord', 'est', 'sud', 'ouest'];
    const start = ri(0, 3);
    const turns = v === 5
      ? [pick([{ label: 'tourne à droite', delta: 1 }, { label: 'tourne à gauche', delta: 3 },
              { label: 'fait demi-tour', delta: 2 }])]
      : sample([{ label: 'tourne à droite', delta: 1 }, { label: 'tourne à gauche', delta: 3 },
                { label: 'fait demi-tour', delta: 2 }], 2);
    const end = (start + turns.reduce((s, t) => s + t.delta, 0)) % 4;
    const [name] = sample(NAMES, 1);
    return mcq(q,
      `${name} marche vers le ${dirs[start]}. Puis ${pron(name)} ${turns.map((t) => t.label).join(', puis ')}. `
      + `Vers quelle direction marche-t-${pron(name)} maintenant ?`,
      `Vers le ${dirs[end]}`,
      dirs.filter((_, i) => i !== end).map((d) => `Vers le ${d}`),
      `En tournant dans l’ordre nord → est → sud → ouest (à droite) ou l’inverse (à gauche), `
      + `on part du ${dirs[start]} et on finit vers le ${dirs[end]}.`);
  }
  if (v === 7) { // déplacement dans une grille 5×5
    const r0 = ri(0, 2);
    const c0 = ri(0, 2);
    const right = ri(1, 4 - c0);
    const down = ri(1, 4 - r0);
    const r1 = r0 + down;
    const c1 = c0 + right;
    const label = (r, c) => `ligne ${r + 1}, colonne ${c + 1}`;
    const near = [[c1, r1], [r1, Math.min(4, c1 + 1)], [Math.max(0, r1 - 1), c1], [r1, Math.max(0, c1 - 1)]]
      .map(([r, c]) => label(r, c));
    const allLabels = [];
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) allLabels.push(label(r, c));
    const candidates = [...near, ...shuffle(allLabels)]
      .filter((s, idx, arr) => s !== label(r1, c1) && arr.indexOf(s) === idx);
    return mcq(q,
      `Un pion est sur la case ligne ${r0 + 1}, colonne ${c0 + 1} d’une grille (lignes de haut en bas, colonnes de gauche à droite). `
      + `Il avance de ${right} case(s) vers la droite, puis de ${down} case(s) vers le bas. Où arrive-t-il ?`,
      label(r1, c1), candidates.slice(0, 3),
      `Vers la droite, la colonne augmente : ${c0 + 1} + ${right} = ${c1 + 1}. Vers le bas, la ligne augmente : `
      + `${r0 + 1} + ${down} = ${r1 + 1}. Arrivée : ${label(r1, c1)}.`);
  }
  if (v === 8) { // rotation de grille à 180°
    const [a, b] = sample(['star', 'circle', 'square', 'triangle', 'heart'], 2);
    const transform = (marks, fn) => {
      const out = {};
      for (const [idx, fig] of Object.entries(marks)) {
        const i = Number(idx);
        const r = Math.floor(i / 3);
        const c = i % 3;
        const [nr, nc] = fn(r, c);
        out[nr * 3 + nc] = fig;
      }
      return out;
    };
    let marks;
    let variants;
    do {
      const positions = sample([0, 1, 2, 3, 5, 6, 7, 8], 2);
      marks = { [positions[0]]: F(a), [positions[1]]: F(b) };
      variants = [
        transform(marks, (r, c) => [2 - r, 2 - c]), // rotation 180°
        transform(marks, (r, c) => [r, 2 - c]), // miroir vertical
        transform(marks, (r, c) => [2 - r, c]), // miroir horizontal
        marks, // inchangée
      ];
    } while (new Set(variants.map((m) => JSON.stringify(m))).size < 4);
    return figQ(q,
      'On fait pivoter toute la grille d’un demi-tour (180°). Quelle grille obtient-on ?',
      GRID(variants[0]), variants.slice(1).map((m) => GRID(m)),
      'Un demi-tour échange le haut et le bas ainsi que la gauche et la droite : chaque figure se retrouve '
      + 'dans le coin opposé. Les autres propositions sont des miroirs ou la grille inchangée.',
      { figure: GRID(marks) });
  }
  // v === 9 : positions relatives de trois villes
  const towns = sample(['Alba', 'Brio', 'Cella', 'Dune', 'Elva', 'Faro'], 3);
  const vertical = pick(['nord', 'sud']);
  const horizontal = pick(['est', 'ouest']);
  const correct = `Au ${vertical}-${horizontal}`;
  const others = ['nord-est', 'nord-ouest', 'sud-est', 'sud-ouest']
    .filter((d) => d !== `${vertical}-${horizontal}`)
    .map((d) => `Au ${d}`);
  return mcq(q,
    `${towns[0]} est au ${vertical} de ${towns[1]}. ${towns[2]} est à l’${horizontal} de ${towns[0]}. `
    + `Où se trouve ${towns[2]} par rapport à ${towns[1]} ?`,
    correct, others,
    `Depuis ${towns[1]}, on va d’abord vers le ${vertical} jusqu’à ${towns[0]}, puis vers l’${horizontal} jusqu’à ${towns[2]} : `
    + `${towns[2]} est donc au ${vertical}-${horizontal} de ${towns[1]}.`);
}

/* ---------- 12. Détection de règles cachées ---------- */
function genHiddenRules(q, v) {
  const symbol = pick(['⊕', '★', '◆', '⊗']);
  if (v === 0) { // x -> x + k
    const k = ri(3, 9);
    const xs = sample([2, 3, 4, 5, 6, 7, 8], 3);
    const x = ri(9, 15);
    return numQ(q,
      `${cheer(q)}Une machine transforme les nombres : ${xs.map((n) => `${n} → ${n + k}`).join(', ')}. `
      + `Que donne-t-elle pour ${x} ? (Indice : c’est une addition.)`,
      x + k,
      `La machine ajoute ${k} à chaque fois : ${x} + ${k} = ${x + k}.`);
  }
  if (v === 1) { // x -> x × k
    const k = ri(3, 6);
    const xs = sample([2, 3, 4, 5], 3);
    const x = ri(6, 9);
    return numQ(q,
      `${cheer(q)}Une machine transforme les nombres : ${xs.map((n) => `${n} → ${n * k}`).join(', ')}. `
      + `Que donne-t-elle pour ${x} ? (Indice : c’est une multiplication.)`,
      x * k,
      `La machine multiplie par ${k} : ${x} × ${k} = ${x * k}.`);
  }
  if (v === 2) { // a ⊕ b = a + b
    const pairs = [[ri(2, 9), ri(2, 9)], [ri(3, 12), ri(2, 8)], [ri(4, 15), ri(3, 9)]];
    const [a, b] = [ri(6, 18), ri(4, 12)];
    return numQ(q,
      `${cheer(q)}Si ${pairs.map(([x, y]) => `${x} ${symbol} ${y} = ${x + y}`).join(' et ')}, `
      + `que vaut ${a} ${symbol} ${b} ?`,
      a + b,
      `Le symbole ${symbol} cache une simple addition : ${a} + ${b} = ${a + b}.`);
  }
  if (v === 3) { // a ⊕ b = a×b ± a/b
    const forms = [
      { f: (a, b) => a * b + a, text: (a, b) => `${a} × ${b} + ${a}` },
      { f: (a, b) => a * b - b, text: (a, b) => `${a} × ${b} − ${b}` },
      { f: (a, b) => a * b + b, text: (a, b) => `${a} × ${b} + ${b}` },
    ];
    const form = pick(forms);
    const pairs = [[ri(2, 6), ri(3, 7)], [ri(3, 8), ri(2, 6)], [ri(4, 9), ri(3, 8)]];
    const [a, b] = [ri(5, 9), ri(4, 8)];
    return numQ(q,
      `Si ${pairs.map(([x, y]) => `${x} ${symbol} ${y} = ${form.f(x, y)}`).join(', ')}, `
      + `que vaut ${a} ${symbol} ${b} ?`,
      form.f(a, b),
      `La règle est ${form.text('a', 'b')} : par exemple ${form.text(pairs[0][0], pairs[0][1])} = ${form.f(pairs[0][0], pairs[0][1])}. `
      + `Donc ${a} ${symbol} ${b} = ${form.text(a, b)} = ${form.f(a, b)}.`);
  }
  if (v === 4) { // x -> a·x + b
    const a = ri(2, 4);
    const b = ri(2, 9);
    const f = (x) => a * x + b;
    const x = ri(7, 12);
    return numQ(q,
      `Une machine transforme les nombres : 2 → ${f(2)}, 3 → ${f(3)}, 5 → ${f(5)}. Que donne-t-elle pour ${x} ?`,
      f(x),
      `On multiplie par ${a} puis on ajoute ${b} : ${a} × ${x} + ${b} = ${f(x)}.`);
  }
  if (v === 5) { // a ⊕ b = (a + b) × k
    const k = ri(2, 3);
    const pairs = [[ri(2, 7), ri(3, 8)], [ri(4, 9), ri(2, 6)], [ri(3, 8), ri(5, 9)]];
    const [a, b] = [ri(6, 12), ri(5, 11)];
    return numQ(q,
      `Si ${pairs.map(([x, y]) => `${x} ${symbol} ${y} = ${(x + y) * k}`).join(', ')}, `
      + `que vaut ${a} ${symbol} ${b} ?`,
      (a + b) * k,
      `On additionne les deux nombres puis on multiplie par ${k} : (${a} + ${b}) × ${k} = ${a + b} × ${k} = ${(a + b) * k}.`);
  }
  if (v === 6) { // a ⊕ b = a² + b
    const pairs = [[ri(2, 5), ri(1, 9)], [ri(3, 6), ri(2, 8)], [ri(2, 7), ri(3, 9)]];
    const [a, b] = [ri(5, 9), ri(2, 12)];
    return numQ(q,
      `Si ${pairs.map(([x, y]) => `${x} ${symbol} ${y} = ${x * x + y}`).join(', ')}, `
      + `que vaut ${a} ${symbol} ${b} ? (Indice : pense aux carrés.)`,
      a * a + b,
      `On élève le premier nombre au carré puis on ajoute le second : ${a}² + ${b} = ${a * a} + ${b} = ${a * a + b}.`);
  }
  if (v === 7) { // décalage de lettres
    const k = ri(2, 5);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const starts = sample([0, 1, 2, 3, 4, 5, 6, 7], 3);
    const x = ri(8, 18);
    return textQ(q,
      `Un code secret transforme les lettres : ${starts.map((i) => `${alphabet[i]} → ${alphabet[i + k]}`).join(', ')}. `
      + `En quelle lettre se transforme ${alphabet[x]} ? (une seule lettre)`,
      [alphabet[x + k], alphabet[x + k].toLowerCase()],
      `Chaque lettre avance de ${k} places dans l’alphabet : ${alphabet[x]} devient ${alphabet[x + k]}.`);
  }
  if (v === 8) { // a ⊕ b = a×b + a + b
    const pairs = [[ri(2, 6), ri(3, 7)], [ri(3, 8), ri(2, 5)], [ri(4, 7), ri(3, 6)]];
    const f = (a, b) => a * b + a + b;
    const [a, b] = [ri(6, 11), ri(5, 9)];
    return numQ(q,
      `Si ${pairs.map(([x, y]) => `${x} ${symbol} ${y} = ${f(x, y)}`).join(', ')}, `
      + `que vaut ${a} ${symbol} ${b} ?`,
      f(a, b),
      `La règle additionne le produit et les deux nombres : a × b + a + b. `
      + `Donc ${a} × ${b} + ${a} + ${b} = ${a * b} + ${a + b} = ${f(a, b)}.`);
  }
  // v === 9 : x -> x² − k·x + c
  const k = ri(2, 4);
  const c = ri(1, 6);
  const f = (x) => x * x - k * x + c;
  const x = ri(6, 9);
  return numQ(q,
    `Une machine transforme les nombres : 3 → ${f(3)}, 4 → ${f(4)}, 5 → ${f(5)}. Que donne-t-elle pour ${x} ?`,
    f(x),
    `La machine calcule x² − ${k}x + ${c} : pour ${x}, cela donne ${x * x} − ${k * x} + ${c} = ${f(x)}. `
    + `Vérification avec 5 : 25 − ${5 * k} + ${c} = ${f(5)}.`);
}

/* ---------- 13. Raisonnement conditionnel ---------- */
function genConditional(q, v) {
  const [name] = sample(NAMES, 1);
  const [col] = sample(COLORS, 1);
  const shape = pick(['circle', 'square', 'triangle', 'star']);
  if (v === 0) { // modus ponens, vie quotidienne
    const reward = pick(['jouer dehors', 'regarder un dessin animé', 'aller au parc', 'lire sa bande dessinée']);
    return mcq(q,
      `${cheer(q)}Règle à la maison : si tu finis tes devoirs, alors tu pourras ${reward}. `
      + 'Tu as fini tes devoirs. Que peut-on dire ?',
      `Tu peux ${reward}`,
      [`Tu ne peux pas ${reward}`, 'Il faut refaire tes devoirs', 'On ne peut rien savoir'],
      `La condition est remplie (devoirs finis), donc la conséquence s’applique : tu peux ${reward}.`);
  }
  if (v === 1) { // modus ponens, météo
    return mcq(q,
      `${cheer(q)}${name} se dit : « S’il pleut, je prendrai mon parapluie. » Ce matin, il pleut. Que va faire ${name} ?`,
      'Prendre son parapluie',
      ['Laisser son parapluie à la maison', 'Mettre des lunettes de soleil', 'On ne peut pas le savoir'],
      'La condition « il pleut » est vraie, donc la décision annoncée s’applique : prendre le parapluie.');
  }
  if (v === 2) { // contraposée concrète
    const cases = [
      { rule: 'Si un animal est un chien, alors il a quatre pattes',
        fact: 'Cet animal n’a pas quatre pattes', good: 'Ce n’est pas un chien',
        wrong: ['C’est un chien', 'C’est un chat', 'On ne peut rien conclure'],
        why: 'Si c’était un chien, il aurait quatre pattes. Comme ce n’est pas le cas, ce n’est pas un chien.' },
      { rule: 'Si un fruit est une banane, alors il est jaune',
        fact: 'Ce fruit n’est pas jaune', good: 'Ce n’est pas une banane',
        wrong: ['C’est une banane', 'C’est une pomme', 'On ne peut rien conclure'],
        why: 'Si c’était une banane, elle serait jaune. Comme ce fruit ne l’est pas, ce n’est pas une banane.' },
      { rule: 'Si un véhicule est un vélo, alors il a deux roues',
        fact: 'Ce véhicule n’a pas deux roues', good: 'Ce n’est pas un vélo',
        wrong: ['C’est un vélo', 'C’est une voiture', 'On ne peut rien conclure'],
        why: 'Si c’était un vélo, il aurait deux roues. Comme ce n’est pas le cas, ce n’est pas un vélo.' },
    ];
    const c = pick(cases);
    return mcq(q, `${cheer(q)}${c.rule}. ${c.fact}. Que peut-on conclure à coup sûr ?`,
      c.good, c.wrong, c.why);
  }
  if (v === 3) { // modus tollens avec jetons
    return mcq(q,
      `Règle du jeu : si un jeton est ${col.name}, alors c’est un ${SHAPE_NAMES[shape]}. `
      + `Ce jeton-ci n’est pas un ${SHAPE_NAMES[shape]}. Que peut-on conclure à coup sûr ?`,
      `Il n’est pas ${col.name}`,
      [`Il est ${col.name}`, 'Il est d’une couleur précise qu’on peut deviner', 'On ne peut rien conclure'],
      `Si le jeton était ${col.name}, ce serait un ${SHAPE_NAMES[shape]}. Comme ce n’en est pas un, il ne peut pas être ${col.name}.`);
  }
  if (v === 4) { // erreur de la réciproque
    return mcq(q,
      `Règle du jeu : si un jeton est ${col.name}, alors c’est un ${SHAPE_NAMES[shape]}. `
      + `Ce jeton-ci est un ${SHAPE_NAMES[shape]}. Que peut-on conclure à coup sûr sur sa couleur ?`,
      'On ne peut pas conclure : il peut être ' + col.name + ' ou d’une autre couleur',
      [`Il est forcément ${col.name}`, `Il n’est forcément pas ${col.name}`, 'Il est forcément blanc'],
      `La règle dit ce qui arrive aux jetons ${col.name}s, mais d’autres couleurs peuvent aussi donner des ${SHAPE_NAMES[shape]}s. `
      + 'La réciproque n’est pas garantie.');
  }
  if (v === 5) { // erreur de l’inverse
    return mcq(q,
      `Règle du jeu : si un jeton est ${col.name}, alors c’est un ${SHAPE_NAMES[shape]}. `
      + `Ce jeton-ci n’est pas ${col.name}. Que peut-on conclure à coup sûr sur sa forme ?`,
      `On ne peut pas conclure : il peut quand même être un ${SHAPE_NAMES[shape]}`,
      [`Ce n’est forcément pas un ${SHAPE_NAMES[shape]}`, `C’est forcément un ${SHAPE_NAMES[shape]}`, 'Il est forcément rond'],
      `La règle ne parle que des jetons ${col.name}s. Un jeton d’une autre couleur peut très bien être un ${SHAPE_NAMES[shape]} aussi.`);
  }
  if (v === 6 || v === 7) { // chaîne de conditions
    const material = pick(['en bois', 'en métal', 'en plastique']);
    if (v === 6) {
      return mcq(q,
        `Règles du jeu : si un jeton est ${col.name}, alors c’est un ${SHAPE_NAMES[shape]}. `
        + `Si c’est un ${SHAPE_NAMES[shape]}, alors il est ${material}. Ce jeton-ci est ${col.name}. `
        + 'Que peut-on conclure à coup sûr ?',
        `Il est ${material}`,
        [`Il n’est pas ${material}`, 'On ne peut rien conclure', 'Il est forcément blanc'],
        `Chaîne : ${col.name} → ${SHAPE_NAMES[shape]} → ${material}. Le jeton est donc ${material}.`);
    }
    return mcq(q,
      `Règles du jeu : si un jeton est ${col.name}, alors c’est un ${SHAPE_NAMES[shape]}. `
      + `Si c’est un ${SHAPE_NAMES[shape]}, alors il est ${material}. Ce jeton-ci n’est pas ${material}. `
      + 'Que peut-on conclure à coup sûr ?',
      `Il n’est pas ${col.name}`,
      [`Il est ${col.name}`, 'On ne peut rien conclure', `C’est forcément un ${SHAPE_NAMES[shape]}`],
      `Si le jeton était ${col.name}, il serait un ${SHAPE_NAMES[shape]}, donc ${material}. `
      + `Comme il ne l’est pas, il ne peut pas être ${col.name} : on remonte la chaîne à l’envers.`);
  }
  if (v === 8) { // condition nécessaire ≠ suffisante
    const place = pick(['au concert', 'au musée', 'au stade', 'au théâtre']);
    return mcq(q,
      `Pour entrer ${place}, il faut obligatoirement un billet. ${name} a un billet. `
      + 'Peut-on être certain(e) que ' + name + ' entrera ?',
      'Non : le billet est nécessaire, mais il peut y avoir d’autres conditions (heure, place disponible…)',
      ['Oui, c’est certain', 'Non, ' + name + ' n’entrera sûrement pas', 'Oui, si le billet est gratuit'],
      '« Il faut un billet » signifie que sans billet c’est impossible, mais pas que le billet suffit à garantir l’entrée : '
      + 'condition nécessaire ne veut pas dire condition suffisante.');
  }
  // v === 9 : conditions combinées (ET / OU), valeurs tirées au hasard
  const hasBadge = Math.random() < 0.5;
  const knowsCode = Math.random() < 0.5;
  const accompanied = Math.random() < 0.5;
  const allowed = (hasBadge && knowsCode) || accompanied;
  const facts = [
    hasBadge ? `${pron(name)} a un badge` : `${pron(name)} n’a pas de badge`,
    knowsCode ? `${pron(name)} connaît le code` : `${pron(name)} ne connaît pas le code`,
    accompanied ? `${pron(name)} est ${adj(name, 'accompagné', 'accompagnée')} par un responsable` : `${pron(name)} n’est pas ${adj(name, 'accompagné', 'accompagnée')}`,
  ].join(', ');
  return mcq(q,
    `Règle d’accès à l’atelier : on peut entrer si on a un badge ET qu’on connaît le code, `
    + `OU si on est accompagné par un responsable. ${name} se présente : ${facts}. Peut-${pron(name)} entrer ?`,
    allowed ? `Oui, ${pron(name)} peut entrer` : `Non, ${pron(name)} ne peut pas entrer`,
    [allowed ? `Non, ${pron(name)} ne peut pas entrer` : `Oui, ${pron(name)} peut entrer`,
     'On ne peut pas savoir', 'Oui, mais seulement le matin'],
    accompanied
      ? 'Être accompagné par un responsable suffit à lui seul (le « ou » de la règle), donc l’accès est autorisé.'
      : hasBadge && knowsCode
        ? 'Badge et code sont réunis : la première partie de la règle (« badge ET code ») est remplie, donc l’accès est autorisé.'
        : `La règle demande (badge ET code) ou un accompagnement. Ici : badge ${hasBadge ? 'oui' : 'non'}, `
          + `code ${knowsCode ? 'oui' : 'non'}, accompagnement non. Aucune des deux possibilités n’est remplie, donc l’accès est refusé.`);
}

/* ---------- 14. Problèmes à plusieurs étapes ---------- */
// Tous les problèmes sont construits à partir de la solution, donc les
// résultats sont toujours entiers (ou des montants exacts en gourdes).
// Convention monnaie (2026-12-20) : « gourdes » en toutes lettres dans
// les énoncés et les unités, montants réalistes pour Haïti.
function genMultiStep(q, v) {
  const [name, friend] = sample(NAMES, 2);
  if (v === 0) { // achat + monnaie
    const qty = ri(2, 4);
    const price = pick([50, 75, 100, 125, 150, 200]);
    const total = qty * price;
    const bill = [250, 500, 1000, 2000].find((b) => b > total);
    const item = pick(['cahiers', 'stylos', 'mangues', 'oranges']);
    return numQ(q,
      `${cheer(q)}${name} achète ${qty} ${item} à ${price} gourdes pièce au marché. ${Pron(name)} paie avec un billet de ${bill} gourdes. `
      + 'Combien de gourdes lui rend-on ?',
      bill - total,
      `Étape 1 : ${qty} × ${price} gourdes = ${total} gourdes. Étape 2 : ${bill} − ${total} = ${bill - total} gourdes de monnaie.`,
      { unit: 'gourdes' });
  }
  if (v === 1) { // paquets puis don
    const packs = ri(3, 5);
    const per = ri(4, 8);
    const given = ri(3, packs * per - 5);
    const item = pick(['billes', 'autocollants', 'cartes', 'bonbons']);
    return numQ(q,
      `${cheer(q)}${name} a ${packs} paquets de ${per} ${item}. ${Pron(name)} en donne ${given} à ${friend}. `
      + `Combien de ${item} lui reste-t-il ?`,
      packs * per - given,
      `Étape 1 : ${packs} × ${per} = ${packs * per} ${item}. Étape 2 : ${packs * per} − ${given} = ${packs * per - given} ${item} restants.`,
      { unit: item });
  }
  if (v === 2) { // somme puis partage égal
    const people = ri(3, 5);
    const each = ri(3, 9);
    const total = people * each;
    const a = ri(2, total - 2);
    const b = total - a;
    return numQ(q,
      `${cheer(q)}${name} ramasse ${a} coquillages le matin et ${b} l’après-midi. `
      + `Le soir, ${pron(name)} les partage en parts égales entre ${people} enfants (${luiElle(name)} ${adj(name, 'compris', 'comprise')}). `
      + 'Combien de coquillages reçoit chaque enfant ?',
      each,
      `Étape 1 : ${a} + ${b} = ${total} coquillages. Étape 2 : ${total} ÷ ${people} = ${each} par enfant.`,
      { unit: 'coquillages' });
  }
  if (v === 3) { // remise puis livraison
    const price = pick([2000, 2500, 3000, 4000, 5000]);
    const rate = pick([10, 20, 25]);
    const delivery = pick([150, 200, 250, 300]);
    const after = price * (1 - rate / 100);
    return numQ(q,
      `Un ballon de football coûte ${price} gourdes. Pendant une promotion, il bénéficie d’une remise de ${rate} %, `
      + `mais le transport jusqu’à la maison coûte ${delivery} gourdes. Combien paie-t-on en tout ?`,
      after + delivery,
      `Étape 1 : remise de ${rate} % sur ${price} gourdes = ${fr(price * rate / 100)} gourdes, prix après remise ${fr(after)} gourdes. `
      + `Étape 2 : ${fr(after)} + ${delivery} = ${fr(after + delivery)} gourdes avec le transport.`,
      { unit: 'gourdes' });
  }
  if (v === 4) { // recette proportionnelle + réserve
    const perPerson = pick([50, 60, 75, 80]);
    const guests = pick([6, 8, 10]);
    const extra = pick([50, 100, 150]);
    const base = perPerson * 4;
    const needed = perPerson * guests;
    return numQ(q,
      `Une recette pour 4 personnes demande ${base} g de farine. ${name} cuisine pour ${guests} personnes `
      + `et veut garder ${extra} g de farine en réserve. Combien de grammes de farine doit-${pron(name)} avoir en tout ?`,
      needed + extra,
      `Étape 1 : par personne, ${base} ÷ 4 = ${perPerson} g. Étape 2 : pour ${guests} personnes, ${perPerson} × ${guests} = ${needed} g. `
      + `Étape 3 : avec la réserve, ${needed} + ${extra} = ${needed + extra} g.`,
      { unit: 'g' });
  }
  if (v === 5) { // somme des âges plus tard
    const ageA = ri(8, 15);
    const ageB = ri(5, 12);
    const years = ri(3, 10);
    return numQ(q,
      `${name} a ${ageA} ans et ${friend} a ${ageB} ans. Quelle sera la somme de leurs âges dans ${years} ans ?`,
      ageA + ageB + 2 * years,
      `Dans ${years} ans, ${name} aura ${ageA + years} ans et ${friend} ${ageB + years} ans. `
      + `Somme : ${ageA + years} + ${ageB + years} = ${ageA + ageB + 2 * years} ans. `
      + `(Chacun vieillit de ${years} ans, donc la somme augmente de ${2 * years} ans.)`,
      { unit: 'ans' });
  }
  if (v === 6) { // hausse puis baisse en %
    const price = pick([2000, 2500, 4000, 5000, 10000]);
    const up = pick([10, 20, 25, 50]);
    const down = pick([10, 20, 25]);
    const afterUp = price * (1 + up / 100);
    const final = afterUp * (1 - down / 100);
    return numQ(q,
      `Un article coûte ${price} gourdes. Son prix augmente d’abord de ${up} %, puis baisse de ${down} %. `
      + 'Quel est son prix final ?',
      final,
      `Étape 1 : ${price} gourdes + ${up} % = ${fr(afterUp)} gourdes. Étape 2 : ${fr(afterUp)} gourdes − ${down} % `
      + `(soit −${fr(afterUp * down / 100)} gourdes) = ${fr(final)} gourdes. `
      + 'Attention : les deux pourcentages ne s’annulent pas, car ils ne portent pas sur la même base.',
      { unit: 'gourdes' });
  }
  if (v === 7) { // remplissage avec fuite
    const inflow = ri(8, 15);
    const leak = ri(2, inflow - 4);
    const net = inflow - leak;
    const hours = ri(3, 8);
    const capacity = net * hours;
    return numQ(q,
      `Un réservoir de ${capacity} litres se remplit avec un tuyau qui apporte ${inflow} litres par heure, `
      + `mais une fuite laisse échapper ${leak} litres par heure. En combien d’heures le réservoir, vide au départ, sera-t-il plein ?`,
      hours,
      `Étape 1 : débit net = ${inflow} − ${leak} = ${net} litres par heure. `
      + `Étape 2 : ${capacity} ÷ ${net} = ${hours} heures.`,
      { unit: 'heures' });
  }
  if (v === 8) { // note nécessaire pour atteindre une moyenne
    const target = ri(12, 16);
    let notes;
    let needed;
    do {
      notes = [ri(8, 18), ri(8, 18), ri(8, 18)];
      needed = 4 * target - notes.reduce((a, b) => a + b, 0);
    } while (needed < 0 || needed > 20);
    return numQ(q,
      `${name} a obtenu ${notes.join(', ')} sur 20 à trois contrôles. Il y aura un quatrième contrôle, `
      + `et ${name} veut une moyenne d’au moins ${target} sur 20. Quelle note minimale doit-${pron(name)} obtenir au quatrième contrôle ?`,
      needed,
      `Pour une moyenne de ${target} sur 4 contrôles, il faut un total de 4 × ${target} = ${4 * target} points. `
      + `Les trois premiers donnent ${notes.join(' + ')} = ${notes.reduce((a, b) => a + b, 0)}. `
      + `Il manque donc ${4 * target} − ${notes.reduce((a, b) => a + b, 0)} = ${needed} points.`,
      { unit: '/20' });
  }
  // v === 9 : système billets adultes/enfants (construit depuis la solution)
  const priceAdult = pick([500, 600, 750]);
  const priceChild = pick([250, 300, 400].filter((p) => p < priceAdult));
  const adults = ri(3, 9);
  const children = ri(4, 12);
  const people = adults + children;
  const total = adults * priceAdult + children * priceChild;
  return numQ(q,
    `À l’entrée d’un match de football, le billet adulte coûte ${priceAdult} gourdes et le billet enfant ${priceChild} gourdes. `
    + `Un groupe de ${people} personnes paie ${total} gourdes en tout. Combien y a-t-il d’adultes dans le groupe ?`,
    adults,
    `Si les ${people} personnes étaient toutes des enfants, cela coûterait ${people} × ${priceChild} = ${people * priceChild} gourdes. `
    + `La différence avec le total payé est ${total} − ${people * priceChild} = ${total - people * priceChild} gourdes. `
    + `Chaque adulte à la place d’un enfant ajoute ${priceAdult} − ${priceChild} = ${priceAdult - priceChild} gourdes. `
    + `Nombre d’adultes : ${total - people * priceChild} ÷ ${priceAdult - priceChild} = ${adults}. `
    + `Vérification : ${adults} adultes et ${children} enfants, ${adults} × ${priceAdult} + ${children} × ${priceChild} = ${total} gourdes.`,
    { unit: 'adultes' });
}

/* ---------- 15. Identification de structures ---------- */
function genStructures(q, v) {
  if (v === 0) { // motif répété ABAB
    const [a, b, c] = sample(['circle', 'square', 'triangle', 'star', 'heart', 'diamond'], 3);
    const row = [a, b, a, b, a, b].map((s) => F(s));
    return mcq(q,
      `${cheer(q)}Regarde cette rangée de figures : un petit motif s’y répète. Lequel ?`,
      `${SHAPE_NAMES[a]} puis ${SHAPE_NAMES[b]}`,
      [`${SHAPE_NAMES[b]} puis ${SHAPE_NAMES[a]}`,
       `${SHAPE_NAMES[a]} puis ${SHAPE_NAMES[a]}`,
       `${SHAPE_NAMES[a]} puis ${SHAPE_NAMES[c]}`],
      `La rangée alterne ${SHAPE_NAMES[a]}, ${SHAPE_NAMES[b]}, ${SHAPE_NAMES[a]}, ${SHAPE_NAMES[b]}… : `
      + `le motif répété est « ${SHAPE_NAMES[a]} puis ${SHAPE_NAMES[b]} ».`,
      { figure: ROW(row) });
  }
  if (v === 1) { // groupes de même couleur
    const groups = ri(2, 4);
    const size = ri(2, 3);
    const cols = sample(COLORS, groups);
    const shape = pick(['circle', 'square', 'triangle']);
    const row = [];
    for (const col of cols) {
      for (let i = 0; i < size; i++) row.push(F(shape, { color: col.hex }));
    }
    return numQ(q,
      `${cheer(q)}Les figures de cette rangée sont rangées par groupes de même couleur. Combien y a-t-il de groupes ?`,
      groups,
      `Chaque couleur forme un groupe de ${size} figures : ${cols.map((c) => c.name).join(', ')} — soit ${groups} groupes.`,
      { figure: ROW(row), unit: 'groupes' });
  }
  if (v === 2) { // symétrie verticale mais pas horizontale
    const correct = pick(['heart', 'triangle']);
    return figQ(q,
      `${cheer(q)}Quelle figure a un axe de symétrie vertical (gauche = droite), mais pas d’axe de symétrie horizontal (haut ≠ bas) ?`,
      F(correct),
      [F('circle'), F('square'), F('arrow')],
      correct === 'heart'
        ? 'Le cœur est symétrique de gauche à droite, mais son haut (deux bosses) diffère de son bas (une pointe). '
          + 'Le cercle et le carré sont symétriques dans les deux sens, et la flèche seulement de haut en bas.'
        : 'Le triangle pointe en haut : symétrique de gauche à droite, mais pas de haut en bas. '
          + 'Le cercle et le carré sont symétriques dans les deux sens, et la flèche seulement de haut en bas.');
  }
  if (v === 3) { // longueur de la période
    const period = ri(3, 4);
    const letters = sample('ABCDEFGH'.split(''), period);
    const length = ri(9, 11);
    const seq = Array.from({ length }, (_, i) => letters[i % period]).join(' ');
    return mcq(q,
      `Cette suite de lettres est construite en répétant un motif : ${seq}. Combien de lettres contient le motif répété ?`,
      period, [period - 1, period + 1, period + 2],
      `Le motif « ${letters.join(' ')} » (${period} lettres) se répète en boucle pour former toute la suite.`);
  }
  if (v === 4) { // hiérarchie de catégories
    const chains = [
      ['être vivant', 'animal', 'mammifère', 'chien'],
      ['objet', 'véhicule', 'voiture', 'voiture électrique'],
      ['plante', 'arbre', 'arbre fruitier', 'pommier'],
      ['instrument de musique', 'instrument à cordes', 'guitare', 'guitare électrique'],
    ];
    const chain = pick(chains);
    const i = ri(1, 3);
    return mcq(q,
      `Voici une classification, du plus général au plus précis : ${chain.join(' → ')}. `
      + `Quelle catégorie se trouve juste au-dessus de « ${chain[i]} » (juste plus générale) ?`,
      chain[i - 1],
      [...chain.filter((_, j) => j !== i - 1 && j !== i),
       pick(chains.filter((c) => c !== chain))[ri(0, 3)]],
      `Dans la chaîne, « ${chain[i]} » est une sorte de « ${chain[i - 1]} » : c’est la catégorie immédiatement plus générale.`);
  }
  if (v === 5) { // division binaire
    const steps = ri(3, 5);
    return numQ(q,
      `Une cellule se divise en 2 cellules identiques. À l’étape suivante, chacune de ces cellules se divise encore en 2, et ainsi de suite. `
      + `En partant d’une seule cellule, combien y en a-t-il après ${steps} divisions ?`,
      2 ** steps,
      `Le nombre double à chaque division : ${Array.from({ length: steps + 1 }, (_, i) => 2 ** i).join(' → ')}. `
      + `Après ${steps} divisions : ${2 ** steps} cellules.`,
      { unit: 'cellules' });
  }
  if (v === 6) { // profondeur d’emboîtement
    const depth = ri(3, 5);
    let expr = String(ri(2, 9));
    for (let i = 0; i < depth; i++) {
      expr = i % 2 === 0 ? `(${expr} + ${ri(2, 9)})` : `(${ri(2, 9)} × ${expr})`;
    }
    return mcqNum(q,
      `Dans cette expression, des parenthèses sont emboîtées les unes dans les autres : ${expr}. `
      + 'Quelle est la profondeur maximale d’emboîtement (le plus grand nombre de parenthèses ouvertes en même temps) ?',
      depth,
      `En lisant de gauche à droite, on ouvre jusqu’à ${depth} parenthèses avant de commencer à les refermer : `
      + `la profondeur maximale est ${depth}.`);
  }
  if (v === 7) { // réseau en étoile + anneau
    const leaves = ri(5, 8);
    return numQ(q,
      `Un réseau relie ${leaves + 1} ordinateurs : un ordinateur central est relié à chacun des ${leaves} autres, `
      + `et en plus, ces ${leaves} ordinateurs sont reliés entre eux en anneau (chacun est relié à ses deux voisins de l’anneau). `
      + 'Combien de câbles y a-t-il en tout ?',
      2 * leaves,
      `Câbles vers le centre : ${leaves}. Câbles de l’anneau : ${leaves} (un par ordinateur, en comptant chaque câble une fois). `
      + `Total : ${leaves} + ${leaves} = ${2 * leaves} câbles.`,
      { unit: 'câbles' });
  }
  if (v === 8) { // subdivision récursive
    const steps = ri(2, 3);
    return numQ(q,
      `On dessine un grand carré, puis on le divise en 4 carrés égaux. Ensuite, on divise chacun de ces carrés en 4, et ainsi de suite. `
      + `Après ${steps} divisions de ce type, combien y a-t-il de plus petits carrés ?`,
      4 ** steps,
      `À chaque division, le nombre de plus petits carrés est multiplié par 4 : `
      + `${Array.from({ length: steps + 1 }, (_, i) => 4 ** i).join(' → ')}. Après ${steps} divisions : ${4 ** steps} carrés.`,
      { unit: 'carrés' });
  }
  // v === 9 : même structure de répétitions (isomorphisme de motif)
  const patterns = [[0, 1, 1, 0], [0, 1, 0, 2], [0, 0, 1, 2], [0, 1, 2, 1], [0, 1, 2, 0]];
  const pattern = pick(patterns);
  const canonical = (seq) => {
    const map = new Map();
    return seq.map((x) => {
      if (!map.has(x)) map.set(x, map.size);
      return map.get(x);
    }).join('-');
  };
  const render = (pat, letters) => pat.map((i) => letters[i]).join(' ');
  const model = render(pattern, ['A', 'B', 'C']);
  const correct = render(pattern, sample(['X', 'Y', 'Z', 'P', 'Q', 'R'], 3));
  const distractors = [];
  let guard = 0;
  while (distractors.length < 3 && guard++ < 200) {
    const pat = Array.from({ length: 4 }, () => ri(0, 2));
    if (canonical(pat) === canonical(pattern)) continue;
    const text = render(pat, ['M', 'N', 'O']);
    if (text !== correct && !distractors.includes(text)) distractors.push(text);
  }
  return mcq(q,
    `Deux suites ont la même structure si les répétitions de lettres sont aux mêmes places. `
    + `Laquelle de ces suites a la même structure que « ${model} » ?`,
    correct, distractors,
    `Dans « ${model} », les positions identiques sont celles du motif ${pattern.map((i) => 'ABC'[i]).join('')}. `
    + `Seule « ${correct} » répète ses lettres exactement aux mêmes places ; les autres suites ont des répétitions différentes.`);
}

/* ---------- Aiguillage ---------- */

const GENERATORS = {
  'analogies-visuelles': genAnalogies,
  'puzzles-geometriques': genPuzzles,
  'rotation-mentale-3d': genRotation3D,
  'raisonnement-deductif': genDeductive,
  'raisonnement-inductif': genInductive,
  'raisonnement-sequentiel': genSequential,
  'classement-de-formes': genClassification,
  'memoire-visuelle': genVisualMemory,
  'memoire-auditive-simulee': genAuditoryMemory,
  'comprehension-de-situations': genSituations,
  'relations-spatiales': genSpatial,
  'detection-de-regles-cachees': genHiddenRules,
  'raisonnement-conditionnel': genConditional,
  'problemes-a-plusieurs-etapes': genMultiStep,
  'identification-de-structures': genStructures,
};

export function instantiateExtended(question) {
  const params = question.params || {};
  const generate = GENERATORS[params.kind];
  if (!generate) {
    throw new Error(`Catégorie étendue inconnue : ${params.kind}`);
  }
  const variant = Number.isInteger(params.variant) ? params.variant : 0;
  return generate(question, Math.min(9, Math.max(0, variant)));
}
