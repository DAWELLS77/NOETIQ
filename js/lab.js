// Étape 43 — Laboratoire cognitif : exploration libre, STRICTEMENT
// séparée des évaluations.
//
// Règles non négociables appliquées ici :
// - Le laboratoire est un espace d'entraînement/exploration : il ne
//   produit aucun score psychométrique, aucun indice expérimental et
//   aucun QI. On y lit seulement des réussites, des temps et des
//   explications, exercice par exercice.
// - Son historique vit sous la clé 'labHistory' (storage.js :
//   loadLabHistory / addLabEntry), jamais mélangé à l'historique
//   d'évaluations ni à celui de l'entraînement guidé, et jamais lu
//   par le scoring, le profil cognitif ou les rapports d'évaluation.
// - Les exercices viennent de la banque existante (js/questions.js),
//   sélectionnés par domaine/catégorie/générateur selon le
//   laboratoire. Deux défis génèrent leurs stimuli (séquences mémoire
//   de longueur croissante, correspondances de symboles) parce que la
//   banque ne contient pas assez de définitions de ces formats précis
//   pour une série complète sans doublon d'identifiant.
// - Contexte haïtien quand il est verbal (marché, gourdes, prénoms),
//   comme le reste de la banque ; les stimuli purement visuels ou
//   numériques restent neutres.

import { banks, instantiate, smartSelect } from './questions.js';
import { LEVELS, modeConfig } from './config.js';
import { domainOf } from './scoring.js';
import { matrixDefinitions } from './matrix-generator.js';

export const LAB_WARNING =
  'Le laboratoire est un espace d’exploration et d’entraînement, ' +
  'strictement séparé des évaluations : il ne produit aucun score ' +
  'psychométrique, aucun indice et aucun QI, et ses résultats ' +
  'n’entrent ni dans ton profil cognitif ni dans tes rapports. ' +
  'Tu y observes seulement tes réussites, tes temps et les ' +
  'explications, pour travailler un type d’exercice à ton rythme.';

/* ---------- Les 6 laboratoires ----------
   Sélection (labPool) : une définition de la banque appartient au
   laboratoire si AU MOINS UN critère correspond :
   - son domaine cognitif (domainOf) est dans `domains` ;
   - sa catégorie est dans `categories` ;
   - son générateur est dans `generators` ;
   - son module d'attention est dans `attentionModules`.
   Les laboratoires sont des angles d'exploration, pas des domaines
   psychométriques : un même exercice peut donc apparaître dans deux
   laboratoires (par exemple une matrice en Logique et en Perception).
   Correspondances principales :
   - logique   = domaine 'logic' (matrices et motifs de la famille
     raisonnement, logique symbolique, règles cachées numériques,
     raisonnement conditionnel/déductif, flexibilité) ;
   - memoire   = domaine 'memory' ;
   - spatial   = domaine 'spatial' ;
   - vitesse   = domaine 'speed' (symboles rapides, attention
     sélective et soutenue) ;
   - numerique = domaine 'numeric' (les règles cachées numériques,
     de domaine 'logic', vivent dans le laboratoire de logique) ;
   - perception = attention sélective + exercices de symboles de la
     famille vitesse + raisonnement visuel (analogies, classement de
     formes, intrus, matrices, suites de figures, motifs,
     raisonnement non verbal). */
export const LABS = [
  {
    id: 'logique',
    name: 'Laboratoire de logique',
    icon: 'grid',
    presentation:
      'Trouver la règle qui relie les cases, les nombres ou les ' +
      'propositions : matrices, motifs, logique symbolique, règles ' +
      'cachées et raisonnement déductif. Comme au marché de Delmas, ' +
      'où l’on devine la logique des prix affichés avant de négocier.',
    domains: ['logic'],
    families: ['reasoning', 'numeric', 'verbal', 'speed'],
    categories: [],
    generators: [],
    attentionModules: [],
  },
  {
    id: 'memoire',
    name: 'Laboratoire de mémoire',
    icon: 'brain',
    presentation:
      'Retenir puis retrouver : empans de chiffres et de lettres, ' +
      'positions, listes de courses du marché, rappels différés et ' +
      'manipulations mentales. La séquence s’affiche, disparaît, et ' +
      'c’est à toi de la reconstruire.',
    domains: ['memory'],
    families: ['memory'],
    categories: [],
    generators: [],
    attentionModules: [],
  },
  {
    id: 'perception',
    name: 'Laboratoire de perception',
    icon: 'target',
    presentation:
      'Repérer vite et juste : attention sélective, recherche de ' +
      'symboles, intrus, analogies et suites de figures. L’exercice ' +
      'de l’œil qui retrouve le bon prix sur un panneau chargé ou le ' +
      'motif qui se répète dans un tissu.',
    domains: [],
    families: ['speed', 'reasoning'],
    categories: [
      'Attention sélective',
      'Analogies visuelles',
      'Classement de formes',
      'Intrus',
      'Matrices',
      'Suites de figures',
      'Motifs',
      'Raisonnement non verbal',
    ],
    generators: [
      'symbol-search', 'compare', 'symbol-digit', 'count-target',
      'match-pair', 'odd-one-fast',
    ],
    attentionModules: ['selective'],
  },
  {
    id: 'spatial',
    name: 'Laboratoire spatial',
    icon: 'puzzle',
    presentation:
      'Tourner, plier, déplacer en imagination : rotations mentales, ' +
      'transformations, relations spatiales, cubes et puzzles ' +
      'géométriques. Comme se représenter un trajet dans ' +
      'Port-au-Prince avant de le parcourir.',
    domains: ['spatial'],
    families: ['reasoning'],
    categories: [],
    generators: [],
    attentionModules: [],
  },
  {
    id: 'vitesse',
    name: 'Laboratoire de vitesse',
    icon: 'bolt',
    presentation:
      'Répondre vite sans perdre en précision : correspondances de ' +
      'symboles, comparaisons, recherche visuelle et attention ' +
      'soutenue. La vitesse et la justesse se lisent séparément : ' +
      'aller vite en se trompant n’est pas un progrès.',
    domains: ['speed'],
    families: ['speed'],
    categories: [],
    generators: [],
    attentionModules: [],
  },
  {
    id: 'numerique',
    name: 'Laboratoire numérique',
    icon: 'sigma',
    presentation:
      'Suites, calcul mental, proportions et problèmes en plusieurs ' +
      'étapes, souvent en gourdes : monnaie à rendre, partages, ' +
      'recettes à adapter. Le raisonnement compte autant que le ' +
      'résultat.',
    domains: ['numeric'],
    families: ['numeric'],
    categories: [],
    generators: [],
    attentionModules: [],
  },
];

export function labById(id) {
  return LABS.find((lab) => lab.id === id) || null;
}

function allDefinitions() {
  return Object.values(banks).flat();
}

function matchesLab(lab, def) {
  if (!def || def.custom) return false;
  if (lab.domains.includes(domainOf(def))) return true;
  if (lab.categories.includes(def.category)) return true;
  if (def.generator && lab.generators.includes(def.generator)) return true;
  if (def.attentionModule && lab.attentionModules.includes(def.attentionModule)) {
    return true;
  }
  return false;
}

/* Définitions (non instanciées) du laboratoire, filtrées aux niveaux
   du parcours (adulte : Facile→Expert ; enfant : Facile/Intermédiaire)
   et, si `level` est fourni, à ce seul niveau. Un niveau hors parcours
   (par exemple Expert en mode enfant) donne un pool vide : honnête,
   jamais de niveau supérieur servi à un enfant. Doublons d'id écartés. */
export function labPool(labId, mode = 'adult', level = null) {
  const lab = labById(labId);
  if (!lab) return [];
  const levels = modeConfig(mode).levels;
  if (level !== null && level !== undefined && !levels.includes(level)) return [];
  const seen = new Set();
  return allDefinitions().filter((def) => {
    if (!def.id || seen.has(def.id)) return false;
    if (!levels.includes(def.level)) return false;
    if (level && def.level !== level) return false;
    if (!matchesLab(lab, def)) return false;
    seen.add(def.id);
    return true;
  });
}

function sortByLevel(questions) {
  return [...questions].sort(
    (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
}

/* Série de laboratoire : sélection intelligente (smartSelect :
   pondération par historique d'utilisation, diversité des
   sous-catégories, tirage sans remise donc aucun doublon d'id),
   présentée du plus facile au plus difficile, puis instanciée.
   `level` restreint la série à un niveau ; sans niveau, la sélection
   vise le milieu du parcours pour rester progressive. */
export function buildLabSeries(labId, {
  mode = 'adult', level = null, count = 6, usage = {}, rng = Math.random,
} = {}) {
  const pool = labPool(labId, mode, level);
  if (!pool.length) return [];
  const n = Math.max(1, Math.min(Math.round(count) || 6, pool.length));
  const levels = modeConfig(mode).levels;
  const targetLevel = level
    ? LEVELS.indexOf(level)
    : LEVELS.indexOf(levels[Math.floor(levels.length / 2)]);
  const picked = smartSelect(pool, n, { usage, targetLevel, rng });
  return sortByLevel(picked).map((def) => ({ ...instantiate(def), labId }));
}

/* ---------- Défis spéciaux du laboratoire ----------
   Séries à format imposé, toujours en entraînement séparé.
   `recommendedMin` sert de limite indicative en mode chronométré. */
export const LAB_CHALLENGES = [
  {
    id: 'defi-matrices-5',
    name: '5 matrices successives',
    labId: 'logique',
    description:
      'Cinq matrices 3×3 générées, de difficulté croissante : à chaque ' +
      'fois, trouve la règle qui relie les lignes et complète la case ' +
      'manquante.',
    recommendedMin: 10,
  },
  {
    id: 'defi-memoire-croissante',
    name: 'Séquence mémoire de plus en plus longue',
    labId: 'memoire',
    description:
      'Cinq suites de chiffres à mémoriser puis à réécrire dans le ' +
      'même ordre, de 3 à 7 chiffres : jusqu’où tiens-tu sans erreur ?',
    recommendedMin: 5,
  },
  {
    id: 'defi-trouver-regle',
    name: 'Trouver la règle',
    labId: 'logique',
    description:
      'Règles cachées de machines à nombres et logique symbolique : ' +
      'six exercices où la règle n’est jamais donnée, seulement à ' +
      'découvrir.',
    recommendedMin: 12,
  },
  {
    id: 'defi-reconstruire-figure',
    name: 'Reconstruire mentalement une figure',
    labId: 'spatial',
    description:
      'Rotations, miroirs, pliages et déplacements : imagine la ' +
      'transformation avant de choisir la figure obtenue.',
    recommendedMin: 12,
  },
  {
    id: 'defi-correspondances-rapides',
    name: 'Correspondances rapides',
    labId: 'vitesse',
    description:
      'Huit modèles de symboles : retrouve à chaque fois la figure ' +
      'strictement identique (forme, remplissage, orientation), de ' +
      'plus en plus vite.',
    recommendedMin: 3,
  },
  {
    id: 'defi-perception-eclair',
    name: 'Perception éclair',
    labId: 'perception',
    description:
      'Attention sélective et recherche de symboles : repérer la ' +
      'cible, compter, comparer, sans te laisser distraire.',
    recommendedMin: 6,
  },
];

export function labChallengeById(id) {
  return LAB_CHALLENGES.find((c) => c.id === id) || null;
}

const randOf = (rng, n) => Math.floor(rng() * n);

function shuffleWith(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randOf(rng, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* Niveaux visés, dans l'ordre, pour une série de `count` exercices :
   progression régulière bornée aux niveaux du parcours (un enfant ne
   reçoit jamais de Difficile/Expert). */
function levelLadder(mode, count) {
  const levels = modeConfig(mode).levels;
  if (count <= 1) return [levels[0]];
  return Array.from({ length: count }, (_, i) =>
    levels[Math.round((i / (count - 1)) * (levels.length - 1))]);
}

/* Sélection étagée : un exercice par niveau visé (repli sur le niveau
   le plus proche encore disponible), sans doublon d'id. */
function pickLadder(pool, mode, count, { usage = {}, rng = Math.random } = {}) {
  const usedIds = new Set();
  const picked = [];
  for (const wanted of levelLadder(mode, count)) {
    const byDistance = [...modeConfig(mode).levels]
      .sort((a, b) => Math.abs(LEVELS.indexOf(a) - LEVELS.indexOf(wanted))
        - Math.abs(LEVELS.indexOf(b) - LEVELS.indexOf(wanted)));
    let chosen = null;
    for (const level of byDistance) {
      const candidates = pool.filter(
        (q) => q.level === level && !usedIds.has(q.id));
      if (candidates.length) {
        [chosen] = smartSelect(candidates, 1, { usage, rng, excludeIds: usedIds });
        if (chosen) break;
      }
    }
    if (chosen) {
      usedIds.add(chosen.id);
      picked.push(chosen);
    }
  }
  return picked;
}

function tagChallenge(questions, challenge) {
  return questions.map((q) => ({
    ...q, labId: challenge.labId, labChallengeId: challenge.id,
  }));
}

/* Défi matrices : définitions générées (matrixDefinitions, 3 par
   niveau), une par niveau visé, instanciées par le générateur
   existant (unicité de la solution validée côté générateur). */
function buildMatrixChallenge(challenge, mode, options) {
  const levels = modeConfig(mode).levels;
  const pool = matrixDefinitions().filter((d) => levels.includes(d.level));
  const picked = pickLadder(pool, mode, 5, options);
  return tagChallenge(picked.map(instantiate), challenge);
}

/* Défi mémoire : suites de chiffres générées, longueurs strictement
   croissantes 3→7. Format moteur : phase d'affichage (showPhase +
   stimulusText + showMs) puis saisie en type 'sequence'. */
function buildMemoryChallenge(challenge, mode, { rng = Math.random } = {}) {
  const lengths = [3, 4, 5, 6, 7];
  const levels = levelLadder(mode, lengths.length);
  const questions = lengths.map((length, i) => {
    let digits = Array.from({ length }, () => String(randOf(rng, 10)));
    if (new Set(digits).size === 1) digits[length - 1] = String((Number(digits[0]) + 1) % 10);
    const shown = digits.join('');
    return {
      id: `lab-defi-memoire-${length}`,
      family: 'memory',
      domain: 'memory',
      category: 'Empan de chiffres',
      subcategory: 'Empan de chiffres',
      level: levels[i],
      type: 'sequence',
      prompt: 'Mémorise la suite de chiffres, puis réécris-la dans le même ordre.',
      stimulusText: digits.join('  '),
      showPhase: true,
      showMs: 900 * length + 1200,
      answer: shown,
      explanation:
        `Séquence présentée : ${shown}. ` +
        'Regrouper les chiffres par deux ou trois aide à les retenir.',
      recommendedSec: 30,
      points: LEVELS.indexOf(levels[i]) + 1,
      instantiated: true,
    };
  });
  return tagChallenge(questions, challenge);
}

/* Défi règle : moitié règles cachées (famille numérique, domaine
   logique), moitié logique symbolique (spatial expert C). */
function buildRuleChallenge(challenge, mode, options) {
  const levels = modeConfig(mode).levels;
  const all = allDefinitions();
  const hidden = all.filter((q) =>
    q.category === 'Détection de règles cachées' && levels.includes(q.level));
  const symbolic = all.filter((q) =>
    q.category === 'Logique symbolique' && levels.includes(q.level));
  const picked = [
    ...pickLadder(hidden, mode, 3, options),
    ...pickLadder(symbolic, mode, 3, options),
  ];
  const seen = new Set();
  const unique = picked.filter((q) => !seen.has(q.id) && seen.add(q.id));
  return tagChallenge(sortByLevel(unique).map(instantiate), challenge);
}

/* Défi figure : transformations spatiales (spatial expert B) +
   rotations/transformations de la banque raisonnement de base. */
function buildFigureChallenge(challenge, mode, options) {
  const levels = modeConfig(mode).levels;
  const pool = allDefinitions().filter((q) =>
    ['Transformations spatiales', 'Transformations', 'Rotation mentale']
      .includes(q.category) && levels.includes(q.level));
  const picked = pickLadder(pool, mode, 6, options);
  return tagChallenge(picked.map(instantiate), challenge);
}

const MATCH_SHAPES = [
  'circle', 'square', 'triangle', 'diamond', 'pentagon',
  'hexagon', 'star', 'cross', 'heart', 'arrow',
];
const MATCH_FILLS = ['solid', 'outline', 'half'];

function randomSymbol(rng) {
  return {
    kind: 'shape',
    shape: MATCH_SHAPES[randOf(rng, MATCH_SHAPES.length)],
    fill: MATCH_FILLS[randOf(rng, MATCH_FILLS.length)],
    rotation: [0, 0, 45, 90, 135, 180][randOf(rng, 6)],
  };
}

function mutateSymbol(rng, fig) {
  const copy = { ...fig };
  const what = ['fill', 'rotation', 'shape'][randOf(rng, 3)];
  if (what === 'fill') {
    copy.fill = MATCH_FILLS.filter((f) => f !== fig.fill)[randOf(rng, 2)];
  } else if (what === 'rotation') {
    copy.rotation = ((fig.rotation || 0) + [45, 90, 180][randOf(rng, 3)]) % 360;
  } else {
    const others = MATCH_SHAPES.filter((s) => s !== fig.shape);
    copy.shape = others[randOf(rng, others.length)];
  }
  return copy;
}

/* Défi correspondances : format 'match-pair' de la famille vitesse
   (modèle + figures, une seule identique), généré ici car la banque
   ne contient que 2 définitions match-pair — insuffisant pour 8
   exercices sans doublon d'id. Nombre d'options croissant. */
function buildMatchChallenge(challenge, mode, { rng = Math.random } = {}) {
  const count = mode === 'child' ? 6 : 8;
  const levels = levelLadder(mode, count);
  const questions = Array.from({ length: count }, (_, i) => {
    const model = randomSymbol(rng);
    const optionsCount = 4 + Math.floor(i / 3); // 4, 4, 4, 5, 5, 5, 6, 6
    const seen = new Set([JSON.stringify(model)]);
    const distractors = [];
    let guard = 0;
    while (distractors.length < optionsCount - 1 && guard++ < 200) {
      const d = mutateSymbol(rng, model);
      const key = JSON.stringify(d);
      if (!seen.has(key)) {
        seen.add(key);
        distractors.push(d);
      }
    }
    const options = shuffleWith(rng, [model, ...distractors]);
    return {
      id: `lab-defi-correspondance-${i + 1}`,
      family: 'speed',
      domain: 'speed',
      category: 'Correspondances rapides',
      subcategory: 'Correspondances rapides',
      level: levels[i],
      type: 'speed-choice',
      prompt: 'Choisis la figure strictement identique au modèle (forme, remplissage, orientation).',
      stimulus: { kind: 'model', model },
      choices: options.map((figure) => ({ figure })),
      answer: options.findIndex(
        (f) => JSON.stringify(f) === JSON.stringify(model)),
      explanation:
        'La bonne figure est la copie exacte du modèle : même forme, ' +
        'même remplissage, même orientation. Les autres diffèrent par ' +
        'un seul détail.',
      recommendedSec: 12,
      points: LEVELS.indexOf(levels[i]) + 1,
      instantiated: true,
    };
  });
  return tagChallenge(questions, challenge);
}

/* Défi perception : attention sélective + recherche/comptage de
   symboles, niveaux croissants. */
function buildPerceptionChallenge(challenge, mode, options) {
  const levels = modeConfig(mode).levels;
  const pool = allDefinitions().filter((q) =>
    levels.includes(q.level)
    && (q.attentionModule === 'selective'
      || ['symbol-search', 'count-target', 'compare'].includes(q.generator)));
  const picked = pickLadder(pool, mode, 6, options);
  return tagChallenge(picked.map(instantiate), challenge);
}

const CHALLENGE_BUILDERS = {
  'defi-matrices-5': buildMatrixChallenge,
  'defi-memoire-croissante': buildMemoryChallenge,
  'defi-trouver-regle': buildRuleChallenge,
  'defi-reconstruire-figure': buildFigureChallenge,
  'defi-correspondances-rapides': buildMatchChallenge,
  'defi-perception-eclair': buildPerceptionChallenge,
};

/* Questions instanciées et jouables d'un défi (prompt, type,
   answer/choices valides pour checkAnswer, explanation), niveaux du
   parcours, sans doublon d'id. Défi inconnu : tableau vide. */
export function buildChallenge(challengeId, mode = 'adult', options = {}) {
  const challenge = labChallengeById(challengeId);
  if (!challenge) return [];
  const builder = CHALLENGE_BUILDERS[challengeId];
  if (!builder) return [];
  const questions = builder(challenge, mode, options);
  const seen = new Set();
  return questions.filter((q) => q && q.id && !seen.has(q.id) && seen.add(q.id));
}

/* ---------- Statistiques personnelles du laboratoire ----------
   Calculées uniquement depuis les entrées de laboratoire (labId
   présent) : une entrée d'évaluation ou d'entraînement glissée dans
   le tableau est ignorée. `percent` et `avgMs` valent null quand ils
   ne sont pas mesurables (aucun exercice / aucun temps), jamais un
   faux zéro présenté comme un résultat. `byLab` couvre tous les
   laboratoires présents dans l'historique, même quand `labId`
   restreint les compteurs principaux. */
function entryAvgMs(entry) {
  if (Number.isFinite(Number(entry.avgMs)) && entry.avgMs !== null
      && entry.avgMs !== undefined) return Number(entry.avgMs);
  const total = Number(entry.total) || 0;
  if (total > 0 && Number.isFinite(Number(entry.totalMs)) && entry.totalMs) {
    return Number(entry.totalMs) / total;
  }
  return null;
}

function aggregateLabEntries(entries) {
  let total = 0;
  let correct = 0;
  let weightedMs = 0;
  let timedTotal = 0;
  let lastDate = null;
  for (const entry of entries) {
    const t = Math.max(0, Number(entry.total) || 0);
    const c = Math.max(0, Math.min(t, Number(entry.correct) || 0));
    total += t;
    correct += c;
    const avg = entryAvgMs(entry);
    if (avg !== null && t > 0) {
      weightedMs += avg * t;
      timedTotal += t;
    }
    const date = typeof entry.date === 'string' ? entry.date : null;
    if (date && Number.isFinite(Date.parse(date))
        && (!lastDate || Date.parse(date) > Date.parse(lastDate))) {
      lastDate = date;
    }
  }
  return {
    sessions: entries.length,
    total,
    correct,
    percent: total ? Math.round((correct / total) * 100) : null,
    avgMs: timedTotal ? weightedMs / timedTotal : null,
    lastDate,
  };
}

export function labStats(history, labId = null) {
  const entries = (Array.isArray(history) ? history : [])
    .filter((e) => e && typeof e.labId === 'string' && e.labId);
  const byLab = {};
  for (const lab of LABS) {
    const labEntries = entries.filter((e) => e.labId === lab.id);
    if (labEntries.length) byLab[lab.id] = aggregateLabEntries(labEntries);
  }
  // Laboratoires inconnus d'une ancienne version : comptés aussi,
  // sous leur identifiant, plutôt que silencieusement perdus.
  for (const entry of entries) {
    if (!byLab[entry.labId]) {
      byLab[entry.labId] = aggregateLabEntries(
        entries.filter((e) => e.labId === entry.labId));
    }
  }
  const scoped = labId ? entries.filter((e) => e.labId === labId) : entries;
  return { ...aggregateLabEntries(scoped), byLab };
}
