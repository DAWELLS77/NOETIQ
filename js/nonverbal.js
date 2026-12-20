// Étape 44 — Parcours de raisonnement non verbal : figures, matrices,
// analogies visuelles, rotations et symboles, consignes très courtes.
//
// Ce que ce parcours EST : une évaluation d'entraînement qui réduit la
// dépendance aux connaissances linguistiques (pas de définitions, pas
// de compréhension de texte, pas de problèmes verbaux), avec un
// exemple non noté avant chaque type d'exercice.
//
// Ce qu'il N'EST PAS : une mesure « culturellement neutre » ou
// universelle. Voir NONVERBAL_WARNING. Aucun QI, aucun score normé :
// l'analyse est descriptive, par type d'exercice, dans cette session.

import { banks, instantiate, smartSelect } from './questions.js';
import { LEVELS, modeConfig } from './config.js';
import { domainOf } from './scoring.js';
import { esc } from './ui.js';

export const NONVERBAL_WARNING =
  'Non verbal ne veut pas dire culturellement neutre. Ce parcours ' +
  'réduit la place des mots, mais il reste sensible à la culture, à ' +
  'la scolarité et à la familiarité avec les puzzles, les matrices, ' +
  'les figures géométriques, les écrans et les tests chronométrés. ' +
  'Une personne peu habituée à ce type d’exercice peut y réussir ' +
  'moins bien sans que cela dise quoi que ce soit de son ' +
  'intelligence. Ce n’est ni une mesure universelle, ni un QI, ni ' +
  'un diagnostic : seulement une observation, par type d’exercice, ' +
  'dans les conditions de cette session.';

/* ---------- Les 4 types d'exercices ----------
   `shortInstruction` remplace la consigne d'origine (conservée dans
   originalPrompt) : très courte, elle suppose que la figure et les
   choix portent l'information — voir le critère « auto-suffisant »
   de buildNonverbalBattery. `demo` décrit l'exemple montré avant la
   section et dans la page de présentation. */
export const NONVERBAL_TYPES = [
  {
    id: 'matrices',
    name: 'Matrices',
    domain: 'logic',
    shortInstruction: 'Complète la matrice.',
    demo:
      'Une grille de 3×3 figures avec une case « ? » : la même règle ' +
      'relie les cases de chaque ligne. Choisis la figure qui ' +
      'complète la dernière case.',
  },
  {
    id: 'analogies-suites',
    name: 'Analogies et suites de figures',
    domain: 'logic',
    shortInstruction: 'Observe le modèle et complète.',
    demo:
      'Soit une analogie : la première figure devient la deuxième, ' +
      'applique exactement le même changement à la troisième. Soit ' +
      'une suite : les figures changent selon un motif régulier, ' +
      'trouve la suivante.',
  },
  {
    id: 'spatial',
    name: 'Rotation spatiale',
    domain: 'spatial',
    shortInstruction: 'Trouve la même grille tournée.',
    demo:
      'Une grille de formes est tournée dans ta tête : une seule des ' +
      'propositions est cette même grille après rotation. Les autres ' +
      'sont des miroirs ou ont une forme changée.',
  },
  {
    id: 'symboles',
    name: 'Symboles et discrimination visuelle',
    domain: 'speed',
    shortInstruction: 'Observe les symboles et choisis.',
    demo:
      'Symboles à retrouver, à comparer, à compter ou intrus à ' +
      'repérer : l’œil doit discriminer des formes proches, parfois ' +
      'vite.',
  },
];

export function nonverbalTypeById(id) {
  return NONVERBAL_TYPES.find((t) => t.id === id) || null;
}

/* ---------- Critères « non verbal » au niveau définition ----------
   isNonverbalDefinition(def) répond à : cet exercice repose-t-il
   principalement sur des figures/symboles plutôt que sur la langue ?
   INCLUS : matrices (générées ou fixes), analogies visuelles, suites
   de figures, motifs, classement de formes et intrus visuels,
   raisonnement non verbal (analogies, suites, superpositions,
   intrus), transformations et rotations spatiales, relations
   spatiales et puzzles géométriques en figures, exercices de
   symboles de la famille vitesse (recherche, comparaison, code
   symbole-chiffre, comptage, correspondance, intrus rapide), et les
   rotations de grille générées pour ce parcours.
   EXCLUS, même si une figure peut illustrer l'énoncé :
   - tout le verbal (famille/domaine verbal : définitions, analogies
     de mots, compréhension, situations) ;
   - le numérique textuel (famille numérique : suites de nombres,
     problèmes, règles cachées — ce sont des symboles, mais scolaires
     et verbaux dans leur présentation) ;
   - la mémoire (famille/domaine mémoire, y compris mémoire verbale
     et positions : rappeler n'est pas raisonner sur une figure, et
     les listes de mots/prénoms sont linguistiques) ;
   - la logique symbolique et le raisonnement multiple (propositions
     et contraintes rédigées en français) ;
   - le raisonnement inductif et l'identification de structures de la
     banque étendue (majoritairement nombres, mots et texte) ;
   - l'attention sélective/soutenue et la flexibilité (stimuli en
     lettres, mots, prix en gourdes, règles rédigées) ;
   - les réponses textuelles ou numériques libres (types text,
     numeric, sequence, positions, multi) ;
   - les questions personnalisées (custom) : leur contenu n'est pas
     contrôlé par ces critères.
   Attention : « non verbal au niveau définition » ne suffit pas pour
   la batterie. buildNonverbalBattery applique en plus un critère
   d'auto-suffisance visuelle (voir plus bas), car la consigne courte
   ne doit jamais supprimer une information essentielle. */
const NV_CATEGORIES = new Set([
  'Matrices', 'Matrices générées', 'Complétion',
  'Analogies visuelles', 'Suites de figures', 'Motifs',
  'Raisonnement non verbal', 'Classement de formes', 'Intrus',
  'Transformations spatiales', 'Transformations', 'Rotation mentale',
  'Rotation mentale 3D', 'Relations spatiales', 'Puzzles géométriques',
  'Rotation de grille',
]);
const NV_EXCLUDED_CATEGORIES = new Set([
  'Logique symbolique', 'Raisonnement multiple',
  'Raisonnement inductif', 'Identification de structures',
  'Flexibilité cognitive', 'Attention sélective', 'Attention soutenue',
]);
const NV_SYMBOL_GENERATORS = new Set([
  'symbol-search', 'compare', 'symbol-digit', 'count-target',
  'match-pair', 'odd-one-fast',
]);
const NV_PARAMS_KINDS = new Set([
  'analogies-visuelles', 'classement-de-formes', 'puzzles-geometriques',
  'relations-spatiales', 'rotation-mentale-3d',
  'analogy', 'figure-sequence', 'intruder', 'xor',
  'matrix-fixed', 'matrix-gen', 'mental-rotation',
]);

export function isNonverbalDefinition(def) {
  if (!def || typeof def !== 'object' || def.custom) return false;
  if (['verbal', 'numeric', 'memory'].includes(def.family)) return false;
  if (['verbal', 'numeric', 'memory'].includes(domainOf(def))) return false;
  if (['text', 'numeric', 'sequence', 'positions', 'multi'].includes(def.type)) {
    return false;
  }
  if (NV_EXCLUDED_CATEGORIES.has(def.category)) return false;
  if (def.generator === 'matrix' || def.type === 'matrix-gen') return true;
  if (NV_SYMBOL_GENERATORS.has(def.generator)) return true;
  if (NV_CATEGORIES.has(def.category)) return true;
  if (def.params && NV_PARAMS_KINDS.has(def.params.kind)) return true;
  // Figure ou stimulus visuel porté par la définition, réponse par
  // choix de figures : non verbal en principe.
  const hasFigureChoice = Array.isArray(def.choices)
    && def.choices.some((c) => c && c.figure);
  if ((def.type === 'figure' || def.type === 'speed-choice')
      && (def.figure || def.stimulus || hasFigureChoice)) return true;
  return false;
}

/* Type non verbal d'une définition (ou null si non éligible).
   L'ordre compte : une matrice de domaine spatial reste une matrice,
   un intrus du raisonnement non verbal reste un exercice de symboles. */
export function nonverbalTypeOfDefinition(def) {
  if (!isNonverbalDefinition(def)) return null;
  const kind = def.params && def.params.kind;
  if (def.generator === 'matrix' || def.type === 'matrix-gen'
      || kind === 'matrix-fixed' || kind === 'matrix-gen'
      || ['Matrices', 'Matrices générées', 'Complétion'].includes(def.category)) {
    return 'matrices';
  }
  if (kind === 'intruder'
      || ['Intrus', 'Classement de formes'].includes(def.category)
      || NV_SYMBOL_GENERATORS.has(def.generator)) {
    return 'symboles';
  }
  if (kind === 'analogy' || kind === 'figure-sequence' || kind === 'xor'
      || ['Analogies visuelles', 'Suites de figures', 'Motifs',
        'Raisonnement non verbal'].includes(def.category)) {
    return 'analogies-suites';
  }
  if (kind === 'mental-rotation'
      || ['Transformations spatiales', 'Transformations',
        'Rotation mentale', 'Rotation mentale 3D', 'Relations spatiales',
        'Puzzles géométriques', 'Rotation de grille'].includes(def.category)
      || domainOf(def) === 'spatial') {
    return 'spatial';
  }
  return null;
}

/* ---------- Rotation spatiale générée ----------
   Pourquoi générer ce type plutôt que puiser dans la banque ?
   Les exercices spatiaux de la banque portent l'opération essentielle
   dans leur consigne verbale (« miroir vertical », « quart de tour
   dans le sens des aiguilles d'une montre », « faces opposées : … »,
   « l'étoile en haut à droite »). Remplacer cette consigne par une
   instruction courte rendrait l'exercice ambigu, voire impossible :
   ce serait mesurer le hasard, pas la rotation mentale. La section
   spatiale utilise donc des items originaux conçus pour la consigne
   courte : une grille 3×3 de formes distinctes, une seule proposition
   est la même grille tournée, les autres sont des miroirs ou des
   grilles tournées avec une forme changée/échangée. L'arrangement est
   chiral (formes distinctes en positions asymétriques) et le
   générateur vérifie qu'aucun distracteur n'égale la bonne réponse. */
const ROTATION_LEVELS = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];

export function spatialRotationDefinitions() {
  return ROTATION_LEVELS.flatMap((level) => [1, 2].map((k) => ({
    id: `nv-rot-${level === 'Facile' ? 'f' : level === 'Intermédiaire' ? 'i' : level === 'Difficile' ? 'd' : 'e'}${k}`,
    family: 'reasoning',
    domain: 'spatial',
    category: 'Rotation de grille',
    subcategory: 'Rotation de grille',
    type: 'figure',
    generator: 'nonverbal-rotation',
    level,
    prompt: 'Trouve la même grille tournée.',
    explanation:
      'La bonne grille est la grille de départ tournée : chaque forme ' +
      'garde sa place par rapport aux autres. Les autres propositions ' +
      'sont des miroirs (gauche et droite échangées) ou ont une forme ' +
      'changée.',
    params: { kind: 'mental-rotation', level },
  })));
}

const ROT_SHAPES = ['circle', 'square', 'triangle', 'diamond', 'star', 'cross', 'heart', 'pentagon'];
const ROT_FILLS = ['solid', 'outline', 'half'];
const randOf = (rng, n) => Math.floor(rng() * n);

function shuffleWith(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randOf(rng, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Coordonnées (ligne, colonne) 0..2 -> index 0..8, transformations.
const idx = (r, c) => r * 3 + c;
const TRANSFORMS = {
  rot90: (r, c) => idx(c, 2 - r),
  rot180: (r, c) => idx(2 - r, 2 - c),
  rot270: (r, c) => idx(2 - c, r),
  mirrorV: (r, c) => idx(r, 2 - c),
  mirrorH: (r, c) => idx(2 - r, c),
};

function transformMarks(marks, fn) {
  const out = {};
  for (const [key, fig] of Object.entries(marks)) {
    const i = Number(key);
    out[fn(Math.floor(i / 3), i % 3)] = fig;
  }
  return out;
}

const marksKey = (marks) => JSON.stringify(
  Object.entries(marks).sort((a, b) => Number(a[0]) - Number(b[0])));

function instantiateSpatialRotation(def, rng = Math.random) {
  const level = def.level || 'Facile';
  const markCount = level === 'Facile' || level === 'Intermédiaire' ? 3 : 4;
  const rotations = level === 'Facile' ? ['rot90']
    : level === 'Intermédiaire' ? ['rot180', 'rot270']
      : ['rot90', 'rot180', 'rot270'];
  for (let attempt = 0; attempt < 200; attempt++) {
    const positions = shuffleWith(rng, [0, 1, 2, 3, 4, 5, 6, 7, 8])
      .slice(0, markCount);
    const shapes = shuffleWith(rng, ROT_SHAPES).slice(0, markCount);
    const marks = {};
    positions.forEach((pos, i) => {
      marks[pos] = {
        kind: 'shape',
        shape: shapes[i],
        // Facile : remplissage plein, formes très distinctes.
        // Niveaux supérieurs : remplissages variés, discrimination fine.
        fill: level === 'Facile' ? 'solid' : ROT_FILLS[randOf(rng, 3)],
      };
    });
    const rotation = rotations[randOf(rng, rotations.length)];
    const correct = transformMarks(marks, TRANSFORMS[rotation]);
    const correctKey = marksKey(correct);
    // Distracteurs : miroirs de la grille tournée (ou de départ), et
    // grille tournée avec deux formes échangées / un remplissage changé.
    const swapped = { ...correct };
    const keys = Object.keys(swapped);
    if (keys.length >= 2) {
      [swapped[keys[0]], swapped[keys[1]]] = [swapped[keys[1]], swapped[keys[0]]];
    }
    const refilled = { ...correct };
    const first = keys[0];
    refilled[first] = {
      ...refilled[first],
      fill: ROT_FILLS.find((f) => f !== refilled[first].fill) || 'outline',
    };
    const distractors = [
      transformMarks(correct, TRANSFORMS.mirrorV),
      transformMarks(marks, TRANSFORMS.mirrorH),
      level === 'Expert' || level === 'Difficile' ? swapped : refilled,
    ];
    const keysSeen = new Set([correctKey, marksKey(marks)]);
    if (distractors.some((d) => keysSeen.has(marksKey(d)))) continue;
    if (new Set(distractors.map(marksKey)).size !== distractors.length) continue;
    const grid = (m) => ({ kind: 'grid', rows: 3, cols: 3, marks: m });
    const options = shuffleWith(rng, [correct, ...distractors]);
    const degrees = { rot90: 90, rot180: 180, rot270: 270 }[rotation];
    return {
      ...def,
      type: 'figure',
      figure: grid(marks),
      choices: options.map((m) => ({ figure: grid(m) })),
      answer: options.findIndex((m) => marksKey(m) === correctKey),
      explanation:
        `La bonne grille est la grille de départ tournée de ${degrees}° : ` +
        'chaque forme garde sa place par rapport aux autres. Les autres ' +
        'propositions sont des miroirs (gauche et droite échangées) ou ' +
        'ont une forme changée ou échangée.',
      recommendedSec: 60,
      points: LEVELS.indexOf(level) + 1,
      instantiated: true,
    };
  }
  return null;
}

/* ---------- Construction de la batterie ----------
   Critère d'auto-suffisance visuelle (en plus de
   isNonverbalDefinition) : après instanciation, l'exercice doit rester
   jouable avec la seule consigne courte du type. Concrètement :
   - réponse par choix (figure / speed-choice), index valide ;
   - énoncé visuel présent (figure, stimulus ou choix en figures) ;
   - matrices : figure de type matrice ;
   - analogies/suites : rangée de figures modèle (analogie ou suite) ;
     les superpositions XOR sont écartées (la règle d'annulation des
     cases communes n'est pas visible dans la figure) ;
   - spatial : uniquement les rotations de grille générées ci-dessus
     (voir la justification : les consignes spatiales de la banque
     portent l'opération essentielle) ;
   - symboles : exercices de symboles de la vitesse, plus intrus et
     classement dont la consigne d'origine est générique (« intrus »,
     « même famille ») — les variantes à critère verbal (« figure
     ronde sans côté droit », « plus de côtés ») sont écartées après
     instanciation, quand la consigne réelle est connue. */
function isSelfContained(typeId, def, instance) {
  if (!instance) return false;
  if (!['figure', 'speed-choice'].includes(instance.type)) return false;
  if (!Array.isArray(instance.choices) || instance.choices.length < 2) return false;
  if (typeof instance.answer !== 'number'
      || instance.answer < 0 || instance.answer >= instance.choices.length) {
    return false;
  }
  const hasVisual = Boolean(instance.figure || instance.stimulus
    || instance.choices.some((c) => c && c.figure));
  if (!hasVisual) return false;
  const kind = def.params && def.params.kind;
  if (typeId === 'matrices') {
    return Boolean(instance.figure && instance.figure.kind === 'matrix');
  }
  if (typeId === 'analogies-suites') {
    if (kind === 'xor') return false;
    return Boolean(instance.figure && instance.figure.kind === 'row');
  }
  if (typeId === 'spatial') {
    return def.generator === 'nonverbal-rotation';
  }
  if (typeId === 'symboles') {
    if (NV_SYMBOL_GENERATORS.has(def.generator)) return true;
    // Intrus / classement : seulement si la consigne d'origine ne
    // nomme pas le critère à appliquer.
    return /intrus|famille|diffère/i.test(String(instance.prompt || ''));
  }
  return false;
}

function instantiateCandidate(def, rng) {
  if (def.generator === 'nonverbal-rotation') {
    return instantiateSpatialRotation(def, rng);
  }
  return instantiate(def);
}

// Exemples préférés : formats les plus lisibles, niveau Facile.
const PRACTICE_PREFERENCE = {
  matrices: ['rea-05', 'mat-gen-01'],
  'analogies-suites': ['spx-nonverb-01', 'ext-ana-01'],
  spatial: ['nv-rot-f1'],
  symboles: ['spd-05', 'rea-02'],
};

/* Batterie non verbale : pour chaque type, 1 exemple non noté
   (practice:true) puis les exercices notés (adulte 4/type = 16,
   enfant 3/type = 12), niveaux du parcours en progression
   (adulte Facile→Expert, enfant Facile/Intermédiaire/Intermédiaire).
   Consignes remplacées par l'instruction courte du type, consigne
   d'origine conservée dans originalPrompt, type marqué dans
   nonverbalType (repris dans les détails d'historique par le moteur).
   sectionStarts pointe sur l'exemple de chaque section : la
   transition du moteur annonce le type, puis l'exemple le montre. */
export function buildNonverbalBattery(mode = 'adult', { usage = {}, rng = Math.random } = {}) {
  const levels = modeConfig(mode).levels;
  const scoredPerType = mode === 'child' ? 3 : 4;
  const slotLevels = mode === 'child'
    ? ['Facile', 'Intermédiaire', 'Intermédiaire']
    : ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];
  const allDefs = [...Object.values(banks).flat(), ...spatialRotationDefinitions()];
  const usedIds = new Set();
  const questions = [];
  const sectionStarts = [];
  const types = [];

  NONVERBAL_TYPES.forEach((type, sectionIndex) => {
    const candidates = allDefs.filter((def) =>
      levels.includes(def.level)
      && nonverbalTypeOfDefinition(def) === type.id);
    const sectionStart = questions.length;
    sectionStarts.push({
      index: sectionStart,
      domain: type.domain,
      label: type.name,
      nonverbalType: type.id,
      section: sectionIndex,
    });

    const take = (def, practice) => {
      const instance = instantiateCandidate(def, rng);
      if (!isSelfContained(type.id, def, instance)) return null;
      usedIds.add(def.id);
      const question = {
        ...instance,
        originalPrompt: instance.prompt,
        prompt: practice
          ? `${type.shortInstruction} Exemple non noté.`
          : type.shortInstruction,
        nonverbalType: type.id,
        section: sectionIndex,
        ...(practice ? { practice: true, demoDescription: type.demo } : {}),
      };
      questions.push(question);
      return question;
    };

    // 1) Exemple non noté, simple (Facile de préférence).
    let practice = null;
    for (const preferredId of PRACTICE_PREFERENCE[type.id] || []) {
      const def = candidates.find(
        (d) => d.id === preferredId && !usedIds.has(d.id));
      if (def) practice = take(def, true);
      if (practice) break;
    }
    if (!practice) {
      const easy = candidates.filter(
        (d) => d.level === 'Facile' && !usedIds.has(d.id));
      for (const def of smartSelect(easy, easy.length, { usage, rng })) {
        practice = take(def, true);
        if (practice) break;
      }
    }

    // 2) Exercices notés, un par niveau visé (repli niveau proche).
    let scored = 0;
    for (const wanted of slotLevels) {
      const byDistance = [...levels].sort((a, b) =>
        Math.abs(LEVELS.indexOf(a) - LEVELS.indexOf(wanted))
        - Math.abs(LEVELS.indexOf(b) - LEVELS.indexOf(wanted)));
      let placed = false;
      for (const level of byDistance) {
        if (placed) break;
        const pool = candidates.filter(
          (d) => d.level === level && !usedIds.has(d.id));
        for (const def of smartSelect(pool, pool.length, { usage, rng })) {
          if (take(def, false)) {
            placed = true;
            scored += 1;
            break;
          }
        }
      }
    }
    types.push({
      ...type,
      section: sectionIndex,
      startIndex: sectionStart,
      practiceCount: practice ? 1 : 0,
      scoredCount: scored,
    });
  });

  return {
    mode,
    questions,
    practiceCount: questions.filter((q) => q.practice).length,
    scoredCount: questions.filter((q) => !q.practice).length,
    sectionStarts,
    types,
  };
}

/* ---------- Analyse séparée, par type ----------
   Depuis entry.details (nonverbalType marqué par le moteur, sinon
   catégorie reconnue pour les anciennes entrées). Les exemples non
   notés sont exclus. Commentaires prudents : description de cette
   session uniquement, aucun classement de la personne, aucune norme. */
const CATEGORY_TO_TYPE = {
  Matrices: 'matrices',
  'Matrices générées': 'matrices',
  'Complétion': 'matrices',
  'Analogies visuelles': 'analogies-suites',
  'Suites de figures': 'analogies-suites',
  Motifs: 'analogies-suites',
  'Raisonnement non verbal': 'analogies-suites',
  'Transformations spatiales': 'spatial',
  Transformations: 'spatial',
  'Rotation mentale': 'spatial',
  'Rotation mentale 3D': 'spatial',
  'Relations spatiales': 'spatial',
  'Puzzles géométriques': 'spatial',
  'Rotation de grille': 'spatial',
  Intrus: 'symboles',
  'Classement de formes': 'symboles',
  'Recherche de symboles': 'symboles',
  'Comparaison de figures': 'symboles',
  'Association symbole-chiffre': 'symboles',
  'Recherche visuelle': 'symboles',
  'Correspondances rapides': 'symboles',
  'Détection de différences': 'symboles',
};

function detailType(detail) {
  if (detail && nonverbalTypeById(detail.nonverbalType)) {
    return detail.nonverbalType;
  }
  return CATEGORY_TO_TYPE[detail && detail.category] || null;
}

export function analyzeNonverbal(entry) {
  const buckets = new Map(NONVERBAL_TYPES.map((t) => [t.id, {
    id: t.id, name: t.name, correct: 0, total: 0, timedMs: 0, timed: 0,
  }]));
  let unrecognized = 0;
  const details = entry && Array.isArray(entry.details) ? entry.details : [];
  for (const detail of details) {
    if (!detail || detail.practice) continue;
    const typeId = detailType(detail);
    if (!typeId) {
      unrecognized += 1;
      continue;
    }
    const bucket = buckets.get(typeId);
    bucket.total += 1;
    if (detail.correct) bucket.correct += 1;
    if (Number.isFinite(Number(detail.responseMs))
        && detail.responseMs !== null && detail.responseMs !== undefined) {
      bucket.timedMs += Number(detail.responseMs);
      bucket.timed += 1;
    }
  }
  // Repli : analyse déjà stockée dans l'entrée, si aucun détail lisible.
  if (![...buckets.values()].some((b) => b.total)
      && entry && entry.nonverbal && Array.isArray(entry.nonverbal.byType)) {
    for (const stored of entry.nonverbal.byType) {
      const bucket = buckets.get(stored && stored.id);
      if (!bucket) continue;
      bucket.total = Math.max(0, Number(stored.total) || 0);
      bucket.correct = Math.max(
        0, Math.min(bucket.total, Number(stored.correct) || 0));
      if (Number.isFinite(Number(stored.avgMs)) && stored.avgMs !== null
          && bucket.total) {
        bucket.timedMs = Number(stored.avgMs) * bucket.total;
        bucket.timed = bucket.total;
      }
    }
  }
  const byType = [...buckets.values()].map((b) => ({
    id: b.id,
    name: b.name,
    correct: b.correct,
    total: b.total,
    percent: b.total ? Math.round((b.correct / b.total) * 100) : null,
    avgMs: b.timed ? b.timedMs / b.timed : null,
  }));
  const total = byType.reduce((sum, b) => sum + b.total, 0);
  const correct = byType.reduce((sum, b) => sum + b.correct, 0);

  const comments = [];
  if (!total) {
    comments.push(
      'Aucun exercice non verbal noté n’a pu être relu dans cette ' +
      'entrée : aucune analyse par type n’est possible.');
  } else {
    const tested = byType.filter((b) => b.total > 0);
    if (tested.some((b) => b.total < 4)) {
      comments.push(
        'Effectifs faibles par type : un seul exercice réussi ou ' +
        'manqué fait varier fortement les pourcentages. Lire ces ' +
        'chiffres comme des repères de session, pas comme des mesures.');
    }
    if (tested.length >= 2) {
      const sorted = [...tested].sort((a, b) => b.percent - a.percent);
      const best = sorted[0];
      const weakest = sorted[sorted.length - 1];
      if (best.id !== weakest.id && best.percent !== weakest.percent) {
        comments.push(
          `Dans cette session, la réussite a été la plus élevée en ` +
          `« ${best.name} » (${best.correct}/${best.total}) et la plus ` +
          `faible en « ${weakest.name} » (${weakest.correct}/${weakest.total}). ` +
          'C’est une description de cette passation, pas un classement ' +
          'de capacités : la familiarité avec chaque format joue un ' +
          'rôle important.');
      }
    }
    comments.push(
      'Vitesse et précision se lisent séparément : un temps moyen ' +
      'court avec des erreurs, ou long avec des réussites, ne se ' +
      'résume pas en un seul chiffre.');
    if (unrecognized) {
      comments.push(
        `${unrecognized} exercice(s) de l’entrée n’ont pas pu être ` +
        'rattachés à un type non verbal et sont exclus de cette analyse.');
    }
  }
  comments.push(
    'Aucune comparaison à une population n’est faite : il n’existe ' +
    'pas de normes NOETIQ pour ce parcours, et aucun QI n’en est déduit.');

  return {
    byType,
    total,
    correct,
    percent: total ? Math.round((correct / total) * 100) : null,
    comments,
  };
}

/* Rapport spécifique non verbal (HTML échappé, classes existantes).
   Avertissement, tableau par type, commentaires prudents et limites. */
export function nonverbalReportHTML(entry) {
  const analysis = analyzeNonverbal(entry || {});
  const title = entry && entry.title ? String(entry.title) : 'Parcours non verbal';
  const date = entry && entry.date && Number.isFinite(Date.parse(entry.date))
    ? new Date(entry.date).toLocaleString('fr-FR') : null;
  const mode = entry && entry.mode === 'child' ? 'Enfant'
    : entry && entry.mode === 'adult' ? 'Adulte' : null;
  const fmtMs = (ms) => (ms === null || ms === undefined
    ? '—' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
  const rows = analysis.byType.map((b) => `
      <tr>
        <td>${esc(b.name)}</td>
        <td>${b.total ? `${esc(String(b.correct))}/${esc(String(b.total))}` : '—'}</td>
        <td>${b.percent === null ? '—' : `${esc(String(b.percent))} %`}</td>
        <td>${esc(fmtMs(b.avgMs))}</td>
      </tr>`).join('');
  return `
  <section class="card">
    <h2>Analyse non verbale séparée</h2>
    <p class="lead">${esc(title)}${date ? ` · ${esc(date)}` : ''}${mode ? ` · parcours ${esc(mode)}` : ''}</p>
    <div class="notice"><strong>Limites d’interprétation :</strong>
    ${esc(NONVERBAL_WARNING)}</div>
    <p>Réussite globale sur les exercices notés relus :
    <strong>${analysis.total
      ? `${esc(String(analysis.correct))}/${esc(String(analysis.total))} (${esc(String(analysis.percent))} %)`
      : 'non mesurable dans cette entrée'}</strong>.
    Les exemples non notés sont exclus. Ce pourcentage décrit cette
    session ; ce n’est ni un QI ni un score normé.</p>
    <div class="table-wrap"><table>
      <thead><tr>
        <th scope="col">Type d’exercice</th>
        <th scope="col">Réussites</th>
        <th scope="col">Pourcentage</th>
        <th scope="col">Temps moyen</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    <h3>Lecture prudente</h3>
    <ul>
      ${analysis.comments.map((c) => `<li>${esc(c)}</li>`).join('')}
    </ul>
    <h3>Ce que ce rapport ne dit pas</h3>
    <ul>
      <li>Il ne compare pas la personne à une population de référence :
      aucune norme validée n’est utilisée.</li>
      <li>Il ne mesure pas une intelligence « pure » ou culturellement
      neutre : scolarité, familiarité avec les puzzles et les écrans,
      fatigue et conditions de passation influencent les résultats.</li>
      <li>Il ne remplace ni une évaluation verbale et numérique, ni un
      examen psychologique professionnel.</li>
    </ul>
  </section>`;
}
