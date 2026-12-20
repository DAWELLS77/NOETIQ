// Étape 13 : analyse des erreurs (module pur, sans DOM, sans import).
//
// Entrée : l'historique localStorage (tableau d'évaluations, du plus récent
// au plus ancien comme le reste de l'app, mais l'ordre d'entrée n'est pas
// supposé : le tri chronologique se fait sur `date` quand elle est lisible).
// Chaque évaluation peut porter `details` :
//   { prompt, family, domain, level, category, correct, given, expected,
//     explanation, responseMs, figure,
//     questionId?, subcategory?, errorType? }   // champs récents, optionnels
// et, au niveau évaluation, `difficultyMode?` / `difficultyHistory?`
// (ignorés ici : ils ne changent pas la lecture des erreurs passées).
// Les anciennes entrées sans ces champs sont acceptées telles quelles.
//
// Conventions de sortie :
//   - `percent`  : % de réussite entier 0-100 (comme js/scoring.js) ;
//   - `errorRate` et `share` : fractions 0-1 (arrondies à 4 décimales),
//     avec un équivalent `errorRatePercent` / `sharePercent` entier ;
//   - aucun nombre de type QI, aucune déduction clinique (voir
//     ANALYSIS_DISCLAIMER) : ce sont des indicateurs d'entraînement.

export const ANALYSIS_DISCLAIMER =
  "Analyse d'entraînement : la classification des erreurs est une heuristique " +
  "automatique fondée sur le type d'exercice et le temps de réponse. Elle peut " +
  "se tromper et ne diagnostique rien : elle ne révèle ni trouble neurologique, " +
  "ni trouble psychologique, ni niveau d'intelligence, et ne remplace pas " +
  "l'avis d'un professionnel qualifié. Utilise-la seulement pour choisir quoi " +
  "retravailler.";

export const ERROR_TYPES = [
  {
    id: 'calcul',
    name: 'Erreurs de calcul',
    description:
      "Exercices numériques (calcul mental, problèmes, suites de nombres…) : " +
      "l'erreur vient probablement d'une opération, d'une étape de calcul ou " +
      "d'une règle numérique manquée.",
  },
  {
    id: 'interpretation',
    name: 'Mauvaise interprétation',
    description:
      "Exercices verbaux ou de compréhension : le sens d'un mot, d'une phrase " +
      "ou d'une situation a probablement été compris autrement que prévu.",
  },
  {
    id: 'visuel',
    name: 'Confusion visuelle',
    description:
      "Exercices avec figures, motifs, rotations ou relations spatiales : " +
      "un détail visuel a probablement été confondu ou manqué.",
  },
  {
    id: 'memoire',
    name: 'Erreurs de mémoire',
    description:
      "Exercices de mémorisation (empans, positions, rappels) : une partie " +
      "de l'information à retenir a probablement été perdue en route.",
  },
  {
    id: 'rapide',
    name: 'Réponses trop rapides',
    description:
      "Réponse fausse donnée en moins de 1,2 seconde (hors exercices de " +
      "vitesse) : peut-être un clic précipité plutôt qu'une vraie difficulté.",
  },
  {
    id: 'abstrait',
    name: 'Raisonnement abstrait',
    description:
      "Exercices de logique abstraite (règles cachées, déduction, " +
      "conditionnels…) : la règle ou le raisonnement à appliquer n'a " +
      "probablement pas été repéré.",
  },
  {
    id: 'sans-reponse',
    name: 'Sans réponse',
    description:
      "Question laissée sans réponse (temps écoulé, hésitation ou abandon) : " +
      "à distinguer d'une réponse fausse réfléchie.",
  },
  {
    id: 'autre',
    name: 'Autre',
    description:
      "Erreur que l'heuristique ne sait pas rattacher à un type précis : " +
      "relis l'explication de l'exercice pour comprendre ce qui a coincé.",
  },
];

const ERROR_TYPE_IDS = new Set(ERROR_TYPES.map((t) => t.id));
const ERROR_TYPE_NAME = Object.fromEntries(ERROR_TYPES.map((t) => [t.id, t.name]));

// Noms français des 6 domaines, redéfinis localement (mêmes libellés que
// DOMAINS dans js/scoring.js) pour garder ce module autonome, sans cycle
// d'import possible.
export const DOMAIN_NAMES = {
  logic: 'Raisonnement logique',
  numeric: 'Raisonnement numérique',
  verbal: 'Compréhension verbale',
  memory: 'Mémoire de travail',
  speed: 'Vitesse de traitement',
  spatial: 'Intelligence spatiale',
};

const DOMAIN_IDS = Object.keys(DOMAIN_NAMES);
const FAMILY_IDS = ['reasoning', 'numeric', 'verbal', 'memory', 'speed'];

// Famille -> domaine par défaut (même correspondance que domainOf() dans
// js/scoring.js ; les questions spatiales portent domain:'spatial').
const DOMAIN_OF_FAMILY = {
  reasoning: 'logic',
  numeric: 'numeric',
  verbal: 'verbal',
  memory: 'memory',
  speed: 'speed',
};

// Domaine -> famille de test ciblé existante (routes '#/test/<famille>').
const FAMILY_OF_DOMAIN = {
  logic: 'reasoning',
  spatial: 'reasoning',
  numeric: 'numeric',
  verbal: 'verbal',
  memory: 'memory',
  speed: 'speed',
};

// Seuil « réponse trop rapide » : strictement moins de 1200 ms.
export const RAPID_RESPONSE_MS = 1200;

/* ------------------------------------------------------------------ */
/* Petits utilitaires purs                                             */
/* ------------------------------------------------------------------ */

// Minuscules, sans accents, ponctuation -> espaces : pour comparer les
// libellés de catégories/sous-catégories quelle que soit leur écriture
// (« Rotation mentale », « rotation-mentale », « ROTATION »…).
function normalizeLabel(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function hasKeyword(normalizedText, keywords) {
  if (!normalizedText) return false;
  const padded = ` ${normalizedText} `;
  return keywords.some((k) => padded.includes(` ${k} `) || normalizedText.includes(k));
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function percentOf(correct, total) {
  return total ? Math.round((correct / total) * 100) : 0;
}

function isNoAnswer(given) {
  if (given === null || given === undefined) return true;
  if (Array.isArray(given)) return given.length === 0;
  const text = normalizeLabel(given);
  return text === '' || text === 'sans reponse';
}

function domainOfDetail(detail) {
  if (detail && DOMAIN_IDS.includes(detail.domain)) return detail.domain;
  if (detail && DOMAIN_OF_FAMILY[detail.family]) return DOMAIN_OF_FAMILY[detail.family];
  return null;
}

function familyOfDetail(detail) {
  if (detail && FAMILY_IDS.includes(detail.family)) return detail.family;
  const domain = detail && DOMAIN_IDS.includes(detail.domain) ? detail.domain : null;
  return domain ? FAMILY_OF_DOMAIN[domain] : null;
}

// Date lisible -> timestamp, sinon null (on garde alors l'ordre d'entrée).
function entryTime(entry) {
  const t = entry ? Date.parse(entry.date) : NaN;
  return Number.isFinite(t) ? t : null;
}

// Copie triée de la plus ancienne à la plus récente. Tri stable : à date
// égale ou illisible, l'ordre d'origine est conservé.
function chronological(history) {
  return history
    .map((entry, index) => ({ entry, index, time: entryTime(entry) }))
    .sort((a, b) => {
      if (a.time !== null && b.time !== null && a.time !== b.time) return a.time - b.time;
      return a.index - b.index;
    })
    .map((x) => x.entry);
}

/* ------------------------------------------------------------------ */
/* Classification heuristique d'une erreur                             */
/* ------------------------------------------------------------------ */

// Mots-clés cherchés dans category + subcategory (normalisés, sans accents).
const KEYWORDS = {
  calcul: [
    'calcul', 'probleme', 'arithmetique', 'proportion', 'pourcentage',
    'fraction', 'operation', 'addition', 'soustraction', 'multiplication',
    'division', 'nombre', 'nombres',
  ],
  visuel: [
    'figure', 'figures', 'visuel', 'visuelle', 'spatial', 'spatiale',
    'spatiales', 'rotation', 'matrice', 'matrices', 'motif', 'motifs',
    'transformation', 'transformations', 'intrus', 'completion',
    'difference', 'differences', 'geometrie', 'geometrique',
  ],
  interpretation: [
    'comprehension', 'situation', 'situations', 'definition', 'definitions',
    'similitude', 'similitudes', 'analogie', 'analogies', 'vocabulaire',
    'lecture', 'consigne', 'interpretation', 'semantique', 'mot', 'mots',
    'phrase', 'texte', 'sens',
  ],
  abstrait: [
    'abstrait', 'abstraite', 'inductif', 'induction', 'deductif',
    'deduction', 'conditionnel', 'regle', 'regles', 'logique', 'logiques',
    'raisonnement', 'conceptuel', 'syllogisme', 'inference', 'hypothese',
    'classification', 'suite logique', 'suites logiques',
  ],
};

/**
 * Classe une réponse fausse dans un des ERROR_TYPES.
 *
 * Heuristique (ordre de priorité, le premier critère qui correspond gagne) :
 *   0. `detail.errorType` déjà présent et valide -> respecté tel quel
 *      (les nouvelles entrées peuvent porter une classification plus fine) ;
 *   1. pas de réponse (given vide / « Sans réponse ») -> 'sans-reponse' ;
 *   2. réponse fausse en < 1200 ms, hors famille 'speed' (où aller vite est
 *      le but) -> 'rapide' : probablement un clic précipité ;
 *   3. famille ou domaine 'memory' -> 'memoire' ;
 *   4. famille ou domaine 'numeric', ou catégorie/sous-catégorie de calcul
 *      (calcul, problèmes, proportions…) -> 'calcul' ;
 *   5. domaine 'spatial', présence d'une figure, ou catégorie visuelle
 *      (figures, rotation, matrices, motifs, intrus…) -> 'visuel' ;
 *   6. famille ou domaine 'verbal', ou catégorie de compréhension /
 *      situations / définitions… -> 'interpretation' ;
 *   7. domaine 'logic' ou catégorie de logique abstraite (inductif,
 *      déductif, conditionnel, règles cachées…) -> 'abstrait' ;
 *   8. sinon -> 'autre'.
 *
 * Conséquences assumées de cet ordre : une suite numérique fausse compte en
 * 'calcul' (famille numeric) même si sa règle est abstraite ; une analogie
 * verbale compte en 'interpretation' ; une matrice compte en 'visuel' même
 * si elle demande aussi un raisonnement. C'est une lecture d'entraînement,
 * pas un diagnostic (voir ANALYSIS_DISCLAIMER).
 *
 * Renvoie null si la réponse est correcte (detail.correct === true) ou si
 * `detail` n'est pas un objet : il n'y a pas d'erreur à classer.
 */
export function classifyError(detail) {
  if (!detail || typeof detail !== 'object') return null;
  if (detail.correct === true) return null;

  if (ERROR_TYPE_IDS.has(detail.errorType)) return detail.errorType;

  if (isNoAnswer(detail.given)) return 'sans-reponse';

  const family = FAMILY_IDS.includes(detail.family) ? detail.family : null;
  const domain = domainOfDetail(detail);
  const label = normalizeLabel(`${detail.category ?? ''} ${detail.subcategory ?? ''}`);

  if (
    family !== 'speed' &&
    typeof detail.responseMs === 'number' &&
    Number.isFinite(detail.responseMs) &&
    detail.responseMs < RAPID_RESPONSE_MS
  ) {
    return 'rapide';
  }

  if (family === 'memory' || domain === 'memory') return 'memoire';

  if (family === 'numeric' || domain === 'numeric' || hasKeyword(label, KEYWORDS.calcul)) {
    return 'calcul';
  }

  if (
    domain === 'spatial' ||
    detail.figure ||
    hasKeyword(label, KEYWORDS.visuel)
  ) {
    return 'visuel';
  }

  if (family === 'verbal' || domain === 'verbal' || hasKeyword(label, KEYWORDS.interpretation)) {
    return 'interpretation';
  }

  if (domain === 'logic' || hasKeyword(label, KEYWORDS.abstrait)) return 'abstrait';

  return 'autre';
}

/* ------------------------------------------------------------------ */
/* Agrégation                                                          */
/* ------------------------------------------------------------------ */

// Compteurs d'une évaluation : depuis `details` quand ils existent, sinon
// depuis les totaux de l'entrée (anciennes entrées allégées). Les détails
// font foi quand ils sont présents, même si les totaux stockés diffèrent.
function entryCounts(entry) {
  const details = entry && Array.isArray(entry.details) ? entry.details : null;
  if (details && details.length) {
    const wrong = details.filter((d) => d && d.correct !== true).length;
    return { total: details.length, wrong, correct: details.length - wrong, details };
  }
  const total = entry && Number.isFinite(entry.total) ? Math.max(0, entry.total) : 0;
  let wrong = entry && Number.isFinite(entry.wrong) ? entry.wrong : null;
  if (wrong === null && entry && Number.isFinite(entry.correct)) wrong = total - entry.correct;
  wrong = Math.min(total, Math.max(0, wrong ?? 0));
  return { total, wrong, correct: total - wrong, details: [] };
}

function bump(map, key, correct) {
  let bucket = map.get(key);
  if (!bucket) {
    bucket = { total: 0, correct: 0, wrong: 0 };
    map.set(key, bucket);
  }
  bucket.total += 1;
  if (correct) bucket.correct += 1;
  else bucket.wrong += 1;
  return bucket;
}

// Tri « du plus difficile au plus réussi » : réussite croissante, puis
// plus de questions d'abord (signal plus fiable), puis ordre alphabétique
// pour rester déterministe.
function byDifficulty(a, b) {
  return (
    a.percent - b.percent ||
    b.total - a.total ||
    String(a.category ?? a.name ?? '').localeCompare(String(b.category ?? b.name ?? ''), 'fr')
  );
}

function dominantKey(counts) {
  let best = null;
  let bestCount = 0;
  for (const [key, count] of counts) {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  }
  return best;
}

function buildRecommendations(byCategory, categoryMeta, byDomain) {
  const recommendations = [];
  const usedFamilies = new Set();

  const push = (rec) => {
    if (recommendations.length >= 4) return;
    if (!rec.family || usedFamilies.has(rec.family)) return;
    usedFamilies.add(rec.family);
    recommendations.push({ ...rec, route: `#/test/${rec.family}` });
  };

  // 1) Catégories les plus faibles (au moins 3 questions, au moins une
  //    erreur), de la plus difficile à la moins difficile. Une seule
  //    recommandation par famille de test pour éviter quatre fois la même
  //    route.
  for (const cat of byCategory) {
    if (recommendations.length >= 4) break;
    if (cat.total < 3 || cat.wrong === 0) continue;
    const meta = categoryMeta.get(cat.category) || {};
    const family = dominantKey(meta.families || new Map());
    const domain = dominantKey(meta.domains || new Map());
    if (!family) continue;
    push({
      family,
      domain: domain || DOMAIN_OF_FAMILY[family] || null,
      category: cat.category,
      percent: cat.percent,
      total: cat.total,
      reason:
        `La catégorie « ${cat.category} » est à ${cat.percent} % de réussite ` +
        `sur ${cat.total} questions : un entraînement ciblé peut aider à la ` +
        `consolider, pas à pas. Ce n'est qu'un repère d'entraînement, pas ` +
        `le signe d'une difficulté durable.`,
    });
  }

  // 2) Domaines les plus faibles, pour compléter si les catégories ne
  //    suffisent pas (même seuil de 3 questions).
  for (const dom of byDomain) {
    if (recommendations.length >= 4) break;
    if (dom.total < 3 || dom.wrong === 0) continue;
    push({
      family: FAMILY_OF_DOMAIN[dom.domain],
      domain: dom.domain,
      category: null,
      percent: dom.percent,
      total: dom.total,
      reason:
        `Le domaine « ${dom.name} » est à ${dom.percent} % de réussite sur ` +
        `${dom.total} questions : quelques exercices ciblés peuvent aider à ` +
        `reprendre confiance. Les résultats varient selon le jour, la ` +
        `fatigue et la familiarité avec les exercices.`,
    });
  }

  return recommendations;
}

function buildTrend(orderedEntries) {
  const emptyHalf = () => ({ evaluations: 0, totalQuestions: 0, totalErrors: 0, errorRate: null });
  const trend = {
    firstHalf: emptyHalf(),
    secondHalf: emptyHalf(),
    delta: null,
    direction: 'insuffisant',
    message:
      "Pas encore assez d'évaluations pour comparer un début et une suite : " +
      "continue à t'entraîner, la tendance apparaîtra avec le temps.",
  };
  if (orderedEntries.length < 2) return trend;

  const cut = Math.floor(orderedEntries.length / 2);
  const halves = [orderedEntries.slice(0, cut), orderedEntries.slice(cut)];
  const filled = halves.map((entries) => {
    const half = { evaluations: entries.length, totalQuestions: 0, totalErrors: 0, errorRate: null };
    for (const entry of entries) {
      const counts = entryCounts(entry);
      half.totalQuestions += counts.total;
      half.totalErrors += counts.wrong;
    }
    half.errorRate = half.totalQuestions
      ? round4(half.totalErrors / half.totalQuestions)
      : null;
    return half;
  });
  trend.firstHalf = filled[0];
  trend.secondHalf = filled[1];

  if (filled[0].errorRate === null || filled[1].errorRate === null) return trend;

  // Delta calculé sur les fractions brutes, arrondi seulement à la fin.
  trend.delta = round4(
    filled[1].totalErrors / filled[1].totalQuestions -
      filled[0].totalErrors / filled[0].totalQuestions,
  );
  const points = Math.round(Math.abs(trend.delta) * 100);
  const caution =
    "À lire avec prudence : le nombre d'évaluations reste petit, et la " +
    "difficulté des exercices, la fatigue ou la familiarité avec le format " +
    "influencent ces chiffres autant que l'entraînement.";
  if (Math.abs(trend.delta) < 0.05) {
    trend.direction = 'stable';
    trend.message = `Taux d'erreur à peu près stable entre la première et la seconde moitié de l'historique. ${caution}`;
  } else if (trend.delta < 0) {
    trend.direction = 'baisse';
    trend.message =
      `Le taux d'erreur baisse d'environ ${points} points entre la première ` +
      `et la seconde moitié de l'historique : encourageant. ${caution}`;
  } else {
    trend.direction = 'hausse';
    trend.message =
      `Le taux d'erreur augmente d'environ ${points} points entre la ` +
      `première et la seconde moitié de l'historique : cela peut simplement ` +
      `refléter des exercices plus difficiles ou des journées plus fatigantes. ${caution}`;
  }
  return trend;
}

/**
 * Analyse complète d'un historique d'évaluations (anciennes et nouvelles
 * entrées mélangées, `details` absents tolérés, historique vide toléré).
 *
 * Renvoie :
 *   {
 *     totalEvaluations, totalQuestions, totalErrors, classifiedErrors,
 *     errorRate (0-1), errorRatePercent,
 *     byErrorType: [{ id, name, count, share, sharePercent,
 *                     examples: [{ prompt, given, expected, explanation,
 *                                  category, level, date, title }] }]
 *                  // types présents seulement, triés par count décroissant,
 *                  // exemples : les 3 plus récents
 *     byCategory:  [{ category, total, correct, wrong, percent }]
 *                  // du plus difficile au plus réussi
 *     byDomain:    [{ domain, id, name, total, correct, wrong, percent }]
 *                  // domaines testés seulement, même tri
 *     hardestCategories, easiestCategories,   // jusqu'à 3, sans recouvrement
 *     recentErrors: [ ... 10 dernières erreurs, explications incluses ],
 *     trend: { firstHalf, secondHalf, delta, direction, message },
 *     recommendations: [{ family, domain, category, percent, total,
 *                         reason, route }],  // max 4, route '#/test/<famille>'
 *     disclaimer,
 *   }
 *
 * `share` est rapportée à totalErrors : si certaines évaluations n'ont pas
 * de `details`, leurs erreurs comptent dans totalErrors mais ne peuvent pas
 * être classées, et la somme des shares est alors inférieure à 1.
 */
export function analyzeHistory(history) {
  const entries = Array.isArray(history)
    ? history.filter((e) => e && typeof e === 'object')
    : [];
  const ordered = chronological(entries);

  let totalQuestions = 0;
  let totalErrors = 0;
  let classifiedErrors = 0;

  const errorBuckets = new Map(); // id -> { count, examples[] } (chrono)
  const categoryBuckets = new Map();
  const categoryMeta = new Map(); // category -> { families: Map, domains: Map }
  const domainBuckets = new Map();
  const allErrors = []; // chronologique, pour recentErrors

  for (const entry of ordered) {
    const counts = entryCounts(entry);
    totalQuestions += counts.total;
    totalErrors += counts.wrong;

    for (const detail of counts.details) {
      if (!detail || typeof detail !== 'object') continue;
      const correct = detail.correct === true;
      const category =
        typeof detail.category === 'string' && detail.category.trim()
          ? detail.category
          : 'Sans catégorie';
      const domain = domainOfDetail(detail);
      const family = familyOfDetail(detail);

      bump(categoryBuckets, category, correct);
      let meta = categoryMeta.get(category);
      if (!meta) {
        meta = { families: new Map(), domains: new Map() };
        categoryMeta.set(category, meta);
      }
      if (family) meta.families.set(family, (meta.families.get(family) || 0) + 1);
      if (domain) meta.domains.set(domain, (meta.domains.get(domain) || 0) + 1);
      if (domain) bump(domainBuckets, domain, correct);

      if (correct) continue;
      const errorType = classifyError(detail) || 'autre';
      classifiedErrors += 1;
      const example = {
        prompt: detail.prompt ?? '',
        given: detail.given ?? 'Sans réponse',
        expected: detail.expected ?? '',
        explanation: detail.explanation ?? '',
        category,
        subcategory: detail.subcategory ?? null,
        level: detail.level ?? null,
        family,
        domain,
        errorType,
        date: entry.date ?? null,
        title: entry.title ?? '',
      };
      let bucket = errorBuckets.get(errorType);
      if (!bucket) {
        bucket = { count: 0, examples: [] };
        errorBuckets.set(errorType, bucket);
      }
      bucket.count += 1;
      bucket.examples.push(example);
      allErrors.push(example);
    }
  }

  const byErrorType = [...errorBuckets.entries()]
    .map(([id, bucket]) => ({
      id,
      name: ERROR_TYPE_NAME[id] || id,
      count: bucket.count,
      share: totalErrors ? round4(bucket.count / totalErrors) : 0,
      sharePercent: totalErrors ? Math.round((bucket.count / totalErrors) * 100) : 0,
      // Les 3 exemples les plus récents d'abord.
      examples: bucket.examples.slice(-3).reverse(),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'));

  const byCategory = [...categoryBuckets.entries()]
    .map(([category, b]) => ({ category, ...b, percent: percentOf(b.correct, b.total) }))
    .sort(byDifficulty);

  const byDomain = [...domainBuckets.entries()]
    .map(([domain, b]) => ({
      domain,
      id: domain,
      name: DOMAIN_NAMES[domain] || domain,
      ...b,
      percent: percentOf(b.correct, b.total),
    }))
    .sort(byDifficulty);

  const hardestCategories = byCategory.filter((c) => c.wrong > 0).slice(0, 3);
  const hardestSet = new Set(hardestCategories.map((c) => c.category));
  const easiestCategories = [...byCategory]
    .reverse()
    .filter((c) => c.correct > 0 && !hardestSet.has(c.category))
    .slice(0, 3);

  return {
    totalEvaluations: entries.length,
    totalQuestions,
    totalErrors,
    classifiedErrors,
    errorRate: totalQuestions ? round4(totalErrors / totalQuestions) : 0,
    errorRatePercent: totalQuestions ? Math.round((totalErrors / totalQuestions) * 100) : 0,
    byErrorType,
    byCategory,
    byDomain,
    hardestCategories,
    easiestCategories,
    recentErrors: allErrors.slice(-10).reverse(),
    trend: buildTrend(ordered),
    recommendations: buildRecommendations(byCategory, categoryMeta, byDomain),
    disclaimer: ANALYSIS_DISCLAIMER,
  };
}

/**
 * Même analyse pour une seule évaluation (réutilise analyzeHistory).
 * La tendance y est forcément « insuffisant » : une seule évaluation ne
 * permet aucune comparaison. Entrée absente/invalide -> analyse vide.
 */
export function analyzeEntry(entry) {
  const valid = entry && typeof entry === 'object' ? entry : null;
  const analysis = analyzeHistory(valid ? [valid] : []);
  return {
    ...analysis,
    entry: valid
      ? {
          id: valid.id ?? null,
          date: valid.date ?? null,
          title: valid.title ?? '',
          testId: valid.testId ?? null,
          difficultyMode: valid.difficultyMode ?? null,
        }
      : null,
  };
}
