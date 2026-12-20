// Configuration centrale : familles de tests et parcours.
// Ajouter une famille = une entrée ici + une banque dans js/data/ enregistrée dans js/data/index.js.

export const LEVELS = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];

export const FAMILIES = [
  {
    id: 'reasoning',
    name: 'Raisonnement logique & visuel',
    short: 'Logique & visuel',
    icon: 'grid',
    description: 'Matrices 3×3 à case manquante, motifs, suites de figures, rotations mentales, intrus et transformations géométriques.',
    timeLimitMin: 35,
    allowBack: true,
  },
  {
    id: 'numeric',
    name: 'Raisonnement numérique',
    short: 'Numérique',
    icon: 'sigma',
    description: 'Suites de nombres, calcul mental, problèmes, proportions et règles cachées.',
    timeLimitMin: 40,
    allowBack: true,
  },
  {
    id: 'verbal',
    name: 'Raisonnement verbal',
    short: 'Verbal',
    icon: 'book',
    description: 'Similitudes, définitions, analogies, compréhension et classification de mots.',
    timeLimitMin: 30,
    allowBack: true,
  },
  {
    id: 'memory',
    name: 'Mémoire de travail',
    short: 'Mémoire',
    icon: 'brain',
    description: 'Empans de chiffres et de lettres, positions à retenir, rappels et manipulations mentales.',
    timeLimitMin: 20,
    allowBack: false,
  },
  {
    id: 'speed',
    name: 'Vitesse de traitement',
    short: 'Vitesse',
    icon: 'bolt',
    description: 'Recherche de symboles, correspondances rapides et comparaisons. Vitesse et précision mesurées séparément.',
    timeLimitMin: 10,
    allowBack: false,
  },
];

export const PARCOURS = [
  {
    id: 'decouverte',
    name: 'Découverte',
    description: 'Un aperçu de chaque famille : 2 exercices par domaine pour découvrir la plateforme.',
    icon: 'compass',
    timeLimitMin: 15,
    allowBack: true,
    plan: { reasoning: 2, numeric: 2, verbal: 2, memory: 2, speed: 2 },
  },
  {
    id: 'complete',
    name: 'Évaluation complète',
    description: 'Le parcours le plus complet : 8 exercices par famille, du plus facile au plus difficile.',
    icon: 'target',
    timeLimitMin: 60,
    allowBack: true,
    plan: { reasoning: 8, numeric: 8, verbal: 8, memory: 8, speed: 8 },
  },
  {
    id: 'raisonnement',
    name: 'Raisonnement',
    description: 'Logique & visuel, numérique et verbal : le cœur du raisonnement, 8 exercices par famille.',
    icon: 'puzzle',
    timeLimitMin: 45,
    allowBack: true,
    plan: { reasoning: 8, numeric: 8, verbal: 8 },
  },
  {
    id: 'express',
    name: 'Express',
    description: 'Court et intense : mémoire, vitesse et quelques questions de raisonnement.',
    icon: 'bolt',
    timeLimitMin: 8,
    allowBack: false,
    plan: { memory: 4, speed: 6, reasoning: 2, numeric: 2 },
  },
];

export function familyById(id) {
  return FAMILIES.find((f) => f.id === id) || null;
}

export function parcoursById(id) {
  return PARCOURS.find((p) => p.id === id) || null;
}

/* ---------- Étape 9 : parcours adulte / enfant ----------
   Inspirés des DOMAINES des batteries type WAIS (adulte) et WISC (enfant),
   jamais de leurs questions ni de leurs normes. Le mode ajuste les niveaux
   servis, les durées, le ton des consignes et le thème visuel. */
export const MODES = {
  adult: {
    id: 'adult',
    name: 'Adulte',
    inspiration: 'Domaines inspirés des batteries pour adultes (type WAIS-IV/V)',
    levels: ['Facile', 'Intermédiaire', 'Difficile', 'Expert'],
    timeFactor: 1,
    questionScale: 1,
    ageBrackets: ['16-17 ans', '18-24 ans', '25-34 ans', '35-44 ans', '45-54 ans', '55-64 ans', '65 ans et +'],
  },
  child: {
    id: 'child',
    name: 'Enfant',
    inspiration: 'Domaines inspirés des batteries pour enfants (type WISC-V)',
    levels: ['Facile', 'Intermédiaire'],
    timeFactor: 1.5,
    questionScale: 0.7,
    ageBrackets: ['6-7 ans', '8-9 ans', '10-11 ans', '12-13 ans', '14-15 ans'],
  },
};

export function modeConfig(mode) {
  return MODES[mode] || MODES.adult;
}

/* ---------- Étape 12 : modes de difficulté ----------
   Standard : difficulté prédéfinie, progression douce du facile au difficile.
   Adaptatif : la difficulté évolue par domaine selon les réponses
   (changements graduels, un niveau à la fois). Expert : uniquement les
   niveaux les plus élevés accessibles au mode (adulte : Difficile/Expert ;
   enfant : Intermédiaire, le plus haut niveau adapté à l'âge).
   Les scores adaptatifs sont expérimentaux : aucun modèle psychométrique
   validé ne les sous-tend, ce ne sont pas des QI standardisés. */
export const DIFFICULTY_MODES = {
  standard: {
    id: 'standard',
    name: 'Standard',
    description: 'Difficulté prédéfinie, progression régulière du niveau Facile vers les niveaux supérieurs.',
  },
  adaptive: {
    id: 'adaptive',
    name: 'Adaptatif',
    description: 'La difficulté évolue par domaine selon tes réponses : elle monte après des réussites répétées, redescend après des erreurs répétées, toujours graduellement.',
  },
  expert: {
    id: 'expert',
    name: 'Expert',
    description: 'Uniquement les questions les plus difficiles accessibles à ton parcours. Pour les profils confirmés.',
  },
};

export function difficultyModeConfig(id) {
  return DIFFICULTY_MODES[id] || DIFFICULTY_MODES.standard;
}

// Niveaux servis selon le parcours (adulte/enfant) et le mode de difficulté.
export function servedLevels(mode, difficultyMode) {
  const levels = modeConfig(mode).levels;
  if (difficultyMode === 'expert') {
    return mode === 'child' ? ['Intermédiaire'] : ['Difficile', 'Expert'];
  }
  return levels;
}

/* ---------- Étape 15 : évaluations approfondies ----------
   Batterie complète répartie sur les six domaines cognitifs, avec phase
   d'accueil, exercices d'entraînement non notés, transitions et pauses
   facultatives entre domaines, phase finale et rapport complet.
   Ce n'est PAS une administration officielle WAIS ou WISC : domaines
   inspirés, exercices originaux, scores expérimentaux. */
export const EVALUATIONS = [
  {
    id: 'eval-courte',
    name: 'Évaluation courte',
    description: 'Batterie express couvrant les six domaines : entraînement, puis 2 exercices par domaine avec transitions guidées.',
    icon: 'compass',
    timeLimitMin: 18,
    estimatedMin: 15,
    allowBack: true,
    practice: 2,
    // Sections par domaine (ordre anti-fatigue : alternance verbal/visuel/mémoire).
    sections: [
      { domain: 'logic', family: 'reasoning', count: 2 },
      { domain: 'verbal', family: 'verbal', count: 2 },
      { domain: 'spatial', family: 'reasoning', count: 2 },
      { domain: 'numeric', family: 'numeric', count: 2 },
      { domain: 'memory', family: 'memory', count: 2 },
      { domain: 'speed', family: 'speed', count: 2 },
    ],
  },
  {
    id: 'eval-standard',
    name: 'Évaluation standard',
    description: 'Batterie équilibrée sur les six domaines : entraînement, 4 exercices par domaine, pauses facultatives entre domaines.',
    icon: 'target',
    timeLimitMin: 40,
    estimatedMin: 35,
    allowBack: true,
    practice: 2,
    sections: [
      { domain: 'logic', family: 'reasoning', count: 4 },
      { domain: 'verbal', family: 'verbal', count: 4 },
      { domain: 'memory', family: 'memory', count: 4 },
      { domain: 'spatial', family: 'reasoning', count: 4 },
      { domain: 'numeric', family: 'numeric', count: 4 },
      { domain: 'speed', family: 'speed', count: 4 },
    ],
  },
  {
    id: 'eval-approfondie',
    name: 'Évaluation approfondie',
    description: 'Batterie complète et détaillée : entraînement, 7 exercices par domaine, pauses guidées, rapport complet avec analyse des erreurs.',
    icon: 'brain',
    timeLimitMin: 75,
    estimatedMin: 65,
    allowBack: true,
    practice: 3,
    sections: [
      { domain: 'logic', family: 'reasoning', count: 7 },
      { domain: 'verbal', family: 'verbal', count: 7 },
      { domain: 'spatial', family: 'reasoning', count: 7 },
      { domain: 'memory', family: 'memory', count: 7 },
      { domain: 'numeric', family: 'numeric', count: 7 },
      { domain: 'speed', family: 'speed', count: 7 },
    ],
  },
];

export function evaluationById(id) {
  return EVALUATIONS.find((e) => e.id === id) || null;
}

export function evaluationQuestionCount(evaluation, mode = 'adult') {
  const scale = modeConfig(mode).questionScale;
  return evaluation.sections.reduce(
    (sum, s) => sum + Math.max(1, Math.round(s.count * scale)), 0);
}
