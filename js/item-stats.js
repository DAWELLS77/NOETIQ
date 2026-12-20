// Étape 28 — Statistiques d'items (analyse des exercices), module PUR :
// sans DOM, sans localStorage, sans réseau. Il transforme l'historique
// local déjà présent (évaluations, et entraînement si l'appelant le
// fournit) en indicateurs par exercice : difficulté observée, temps,
// abandons, distribution des réponses et discrimination.
//
// Ce que ce module n'est PAS : une validation psychométrique. Les
// effectifs sont ceux d'un seul appareil (souvent une seule personne,
// avec effet d'apprentissage entre passations) ; les signalements sont
// des pistes de relecture pour l'auteur des exercices, pas des verdicts.
// Aucun QI, aucun percentile, aucun score standard n'est produit ici.
//
// Définitions (documentées, stables) :
// - presented : nombre d'occurrences de l'exercice dans les `details`
//   de l'historique fourni (les détails `practice: true`, entraînement
//   non noté intégré à une évaluation, sont exclus sauf option).
// - answered : occurrences avec une réponse donnée (`given` non vide
//   et différent de 'Sans réponse').
// - correct : occurrences réussies.
// - successRate : correct / presented (un abandon compte comme non
//   réussi, comme en analyse d'items classique ; le taux d'abandon est
//   rapporté séparément). null si presented = 0.
// - abandonRate : (presented - answered) / presented.
// - medianMs / meanMs : temps de réponse des occurrences RÉPONDUES
//   dont `responseMs` est un nombre fini ≥ 0 ; null si aucune.
// - distribution : comptage des libellés `given` (y compris
//   'Sans réponse'), triée par effectif décroissant puis libellé,
//   rate = count / presented.
// - discrimination : corrélation point-bisériale (Pearson) entre la
//   réussite à l'item (0/1) et le score du RESTE de la session
//   (proportion de bonnes réponses aux autres exercices de la même
//   entrée d'historique, occurrences du même exercice exclues).
//   null si moins de MIN_N_DISCRIMINATION paires exploitables, ou si
//   l'une des deux variables n'a aucune variance (ex. item toujours
//   réussi : la corrélation est indéfinie, pas nulle).
// ÉTAPE 32 — qualité d'item, distracteurs, âge, DIF, TCT/IRT :
// - difficulté observée = 1 - successRate ; difficulté déclarée =
//   nombre 0..1 fourni par les données (detail.declaredDifficulty ou
//   options.questionMeta[id].declaredDifficulty), jamais déduite du
//   niveau (Facile…Expert reste un libellé) ; écart = observée -
//   déclarée, null + raison si la déclarée est absente.
// - distracteurs : liste des choix si elle est connue (detail.options/
//   choices ou questionMeta[id].options) ; sinon seules les réponses
//   observées sont analysées et « jamais choisi » est inconnu (null),
//   jamais inventé. Trop attractif : choisi plus souvent que la bonne
//   réponse OU part >= DISTRACTOR_THRESHOLDS.tooAttractiveRate.
// - comparaison enfant/adulte (entry.mode, sinon tranche d'âge) :
//   calculée seulement si n >= MIN_N_AGE_GROUP par groupe, sinon
//   statut 'insuffisant' avec les effectifs.
// - DIF (fonctionnement différentiel) : écart de réussite
//   enfant - adulte ajusté par niveau global (strates du score du
//   reste de session : <50 %, 50-80 %, >=80 %, pondération
//   harmonique) + odds ratio commun de Mantel-Haenszel sur les mêmes
//   strates. Exige n >= MIN_N_DIF_GROUP par groupe, sinon null +
//   raison. Un écart signalé est une piste de relecture, pas une
//   preuve de biais (échantillon local, non représentatif).
// - TCT : p (réussite) et discrimination observés. IRT : paramètres
//   {a, b, c} repris tels quels de questionMeta s'ils y sont, sinon
//   null — jamais calibrés ni inventés ici.
// - usage (loadQuestionUsage : {id:{seen,correct,lastSeenAt}}) :
//   compteurs d'utilisation cumulés, rapportés à part (usageSeen,
//   usageCorrect, lastSeenAt) sans jamais être additionnés à
//   l'historique (ils le recouvrent). Un exercice présent uniquement
//   dans l'usage (historique purgé) produit une ligne `source:
//   'usage-only'` avec presented = seen et les champs inconnus à null.

/** Effectif minimal avant tout signalement (sinon : informatif seul). */
export const MIN_PRESENTATIONS = 5;
/** Paires minimales pour calculer une discrimination. */
export const MIN_N_DISCRIMINATION = 10;
/** Effectif minimal par groupe (enfant/adulte) pour comparer les âges. */
export const MIN_N_AGE_GROUP = 20;
/** Effectif minimal par groupe pour calculer un DIF. */
export const MIN_N_DIF_GROUP = 30;
/** Seuils documentés de l'analyse des distracteurs. */
export const DISTRACTOR_THRESHOLDS = Object.freeze({
  tooAttractiveRate: 0.40, // part des présentations >= 40 %
  neverChosenMinPresented: MIN_PRESENTATIONS,
  declaredGapFlag: 0.35, // |observée - déclarée| >= 0,35 (n >= 10)
  declaredGapMinPresented: 10,
});
/** Seuils de signalement DIF (piste de relecture, pas un verdict). */
export const DIF_THRESHOLDS = Object.freeze({
  adjustedDifference: 0.10,
  oddsRatioLow: 0.67,
  oddsRatioHigh: 1.50,
});

export const ITEM_STATS_DISCLAIMER =
  'Analyse automatique des exercices à partir des passations enregistrées ' +
  'sur cet appareil : ce n’est pas une validation psychométrique. Les ' +
  'effectifs locaux sont petits et souvent issus d’une seule personne ' +
  '(avec effet d’apprentissage) : les taux et signalements sont ' +
  'indicatifs, à confirmer sur un échantillon plus large avant de ' +
  'modifier ou retirer un exercice. Aucun QI ni percentile n’est calculé.';

/* Seuils des signalements — une seule source de vérité, documentée.
   Tous exigent presented ≥ MIN_PRESENTATIONS ; ceux fondés sur la
   discrimination exigent en plus une discrimination calculable
   (≥ MIN_N_DISCRIMINATION paires et variances non nulles). */
export const FLAG_THRESHOLDS = Object.freeze({
  tooEasyRate: 0.95, // réussite ≥ 95 %
  tooHardRate: 0.20, // réussite ≤ 20 % (proche/sous le hasard d'un QCM)
  ambiguousRateMin: 0.40, // réussite 40–60 % + discrimination négative
  ambiguousRateMax: 0.60,
  lowDiscriminationAbs: 0.10, // |r| < 0,10
  negativeDiscrimination: -0.20, // r ≤ −0,20
});

export const FLAG_DEFINITIONS = Object.freeze({
  'trop-facile': {
    label: 'Trop facile',
    severity: 'info',
    description: 'Réussite ≥ 95 % : l’exercice ne départage presque personne (peut rester utile en échauffement).',
  },
  'trop-difficile': {
    label: 'Trop difficile',
    severity: 'attention',
    description: 'Réussite ≤ 20 %, proche ou sous le hasard d’un QCM : difficulté excessive, consigne obscure ou erreur possible.',
  },
  'ambiguite-possible': {
    label: 'Ambiguïté possible',
    severity: 'attention',
    description: 'Un distracteur est choisi plus souvent que la bonne réponse, ou réussite de 40 à 60 % avec discrimination négative : énoncé ou choix peut-être ambigus.',
  },
  'peu-discriminante': {
    label: 'Peu discriminante',
    severity: 'info',
    description: 'Discrimination quasi nulle (|r| < 0,10) : réussir cet exercice ne dit presque rien du reste de la session.',
  },
  'erreur-possible': {
    label: 'Erreur possible',
    severity: 'alerte',
    description: 'Discrimination nettement négative (r ≤ −0,20) ou 0 % de réussite : vérifier en priorité la bonne réponse enregistrée et l’énoncé.',
  },
  'distracteur-jamais-choisi': {
    label: 'Distracteur jamais choisi',
    severity: 'info',
    description: 'Un choix proposé n’a jamais été sélectionné : il ne joue aucun rôle (à reformuler ou retirer).',
  },
  'distracteur-trop-attractif': {
    label: 'Distracteur trop attractif',
    severity: 'attention',
    description: 'Un distracteur est choisi plus souvent que la bonne réponse ou par au moins 40 % des passations : ambiguïté ou fausse piste trop séduisante possible.',
  },
  'ecart-difficulte-declaree': {
    label: 'Écart difficulté déclarée',
    severity: 'attention',
    description: 'La difficulté observée s’écarte d’au moins 0,35 de la difficulté déclarée (n ≥ 10) : niveau à revoir.',
  },
  'effectif-insuffisant': {
    label: 'Effectif insuffisant',
    severity: 'info',
    description: `Moins de ${MIN_PRESENTATIONS} présentations : aucun signalement n’est émis, les taux sont trop instables.`,
  },
});

const NO_ANSWER = 'Sans réponse';

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function str(v) {
  return typeof v === 'string' ? v : '';
}

function finiteOrNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function roundTo(v, decimals) {
  if (v === null || v === undefined) return null;
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

function median(sorted) {
  const n = sorted.length;
  if (!n) return null;
  const mid = Math.floor(n / 2);
  return n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Corrélation de Pearson ; null si variance nulle d'un côté ou de l'autre.
function pearson(pairs) {
  const n = pairs.length;
  if (n < 2) return null;
  let sx = 0; let sy = 0;
  for (const [x, y] of pairs) { sx += x; sy += y; }
  const mx = sx / n; const my = sy / n;
  let sxy = 0; let sxx = 0; let syy = 0;
  for (const [x, y] of pairs) {
    const dx = x - mx; const dy = y - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return null;
  const r = sxy / Math.sqrt(sxx * syy);
  // Bornage défensif contre les erreurs d'arrondi flottant.
  return Math.max(-1, Math.min(1, r));
}

function flag(id) {
  const def = FLAG_DEFINITIONS[id];
  return { id, label: def.label, severity: def.severity };
}

function computeFlags(stat, minPresentations) {
  const t = FLAG_THRESHOLDS;
  if (stat.presented < minPresentations) return [flag('effectif-insuffisant')];
  const flags = [];
  const sr = stat.successRate;
  const r = stat.discrimination;
  if (sr !== null && sr >= t.tooEasyRate) flags.push(flag('trop-facile'));
  if (sr !== null && sr <= t.tooHardRate) flags.push(flag('trop-difficile'));
  // Distracteur dominant : un libellé autre que la bonne réponse et
  // autre que l'abandon, choisi plus souvent que la bonne réponse.
  // correct > 0 : à 0 % de réussite, tout distracteur « domine »
  // trivialement ; ce cas relève déjà d'erreur-possible.
  const distractorDominant = stat.expected !== '' && stat.correct > 0
    && stat.distribution.some((d) => d.label !== stat.expected
      && d.label !== NO_ANSWER && d.count > stat.correct);
  const midRateNegative = sr !== null
    && sr >= t.ambiguousRateMin && sr <= t.ambiguousRateMax
    && r !== null && r < 0;
  if (distractorDominant || midRateNegative) flags.push(flag('ambiguite-possible'));
  if (r !== null && Math.abs(r) < t.lowDiscriminationAbs) {
    flags.push(flag('peu-discriminante'));
  }
  if ((r !== null && r <= t.negativeDiscrimination) || sr === 0) {
    flags.push(flag('erreur-possible'));
  }
  const d = stat.distractors;
  if (d && Array.isArray(d.neverChosen) && d.neverChosen.length
      && stat.presented >= DISTRACTOR_THRESHOLDS.neverChosenMinPresented) {
    flags.push(flag('distracteur-jamais-choisi'));
  }
  if (d && Array.isArray(d.tooAttractive) && d.tooAttractive.length) {
    flags.push(flag('distracteur-trop-attractif'));
  }
  if (stat.difficultyGap !== null && stat.difficultyGap !== undefined
      && Math.abs(stat.difficultyGap) >= DISTRACTOR_THRESHOLDS.declaredGapFlag
      && stat.presented >= DISTRACTOR_THRESHOLDS.declaredGapMinPresented) {
    flags.push(flag('ecart-difficulte-declaree'));
  }
  return flags;
}


/* ---------- Étape 32 : groupes, distracteurs, âge, DIF, IRT ---------- */

// Groupe d'âge d'une entrée : mode explicite d'abord, sinon tranche
// d'âge lisible (< 16 ans = enfant), sinon inconnu (jamais deviné).
function ageGroupOf(entry) {
  if (entry.mode === 'child') return 'child';
  if (entry.mode === 'adult') return 'adult';
  if (typeof entry.ageBracket === 'string') {
    const m = entry.ageBracket.match(/(\d+)/);
    if (m) return Number(m[1]) < 16 ? 'child' : 'adult';
  }
  return 'unknown';
}

// Libellés de choix connus (détail ou métadonnées), ou null.
function optionLabelsOf(raw) {
  if (!Array.isArray(raw)) return null;
  const labels = [];
  for (const o of raw) {
    const label = typeof o === 'string' ? o
      : isPlainObject(o) ? str(o.label || o.text || o.value) : '';
    if (label !== '' && !labels.includes(label)) labels.push(label);
  }
  return labels.length ? labels : null;
}

function declaredDifficultyOf(raw) {
  const v = finiteOrNull(raw);
  return v !== null && v >= 0 && v <= 1 ? v : null;
}

// Paramètres IRT repris tels quels s'ils sont fournis et plausibles
// (a > 0, b fini, c dans [0, 1)) ; sinon null, jamais inventés.
function irtParamsOf(meta) {
  const src = isPlainObject(meta) && isPlainObject(meta.irt) ? meta.irt : null;
  const a = src ? finiteOrNull(src.a) : null;
  const b = src ? finiteOrNull(src.b) : null;
  const c = src ? finiteOrNull(src.c) : null;
  return {
    a: a !== null && a > 0 ? a : null,
    b,
    c: c !== null && c >= 0 && c < 1 ? c : null,
    model: src && typeof src.model === 'string' ? src.model : null,
    status: src ? 'fourni (non vérifié par NOETIQ)' : 'non calibré',
  };
}

function groupSummary(occurrences, group) {
  const list = occurrences.filter((o) => o.group === group);
  const correct = list.filter((o) => o.correct).length;
  return {
    n: list.length, correct,
    successRate: list.length ? correct / list.length : null,
  };
}

/** Comparaison enfant/adulte : seuils explicites, sinon insuffisant. */
function ageComparisonOf(occurrences, minPerGroup) {
  const child = groupSummary(occurrences, 'child');
  const adult = groupSummary(occurrences, 'adult');
  const unknown = groupSummary(occurrences, 'unknown');
  const enough = child.n >= minPerGroup && adult.n >= minPerGroup;
  return {
    available: enough,
    status: enough ? 'calculé' : 'insuffisant',
    thresholdPerGroup: minPerGroup,
    groups: { child, adult, unknown },
    difference: enough ? adult.successRate - child.successRate : null,
    reason: enough ? null
      : `Effectif insuffisant pour comparer enfant/adulte : ` +
        `${child.n} enfant(s), ${adult.n} adulte(s) ` +
        `(${minPerGroup} minimum par groupe).`,
    label: 'Réussite observée par groupe d’âge local — échantillon non représentatif.',
  };
}

/**
 * DIF enfant (focal) vs adulte (référence), ajusté par niveau global :
 * strates du score du reste de session (<50 %, 50-80 %, >=80 %),
 * écart moyen pondéré (poids harmonique n_enfant*n_adulte/(somme)) et
 * odds ratio commun de Mantel-Haenszel sur les mêmes strates.
 * null (available:false) + raison sous MIN_N_DIF_GROUP par groupe ou
 * sans strate commune exploitable.
 */
function difOf(occurrences, minPerGroup) {
  const child = groupSummary(occurrences, 'child');
  const adult = groupSummary(occurrences, 'adult');
  const base = {
    method: 'Écart de réussite enfant - adulte ajusté par niveau global ' +
      '(strates du score du reste : <50 %, 50-80 %, ≥80 %) + odds ratio ' +
      'commun de Mantel-Haenszel',
    thresholdPerGroup: minPerGroup,
    groups: { child, adult },
  };
  if (child.n < minPerGroup || adult.n < minPerGroup) {
    return {
      ...base, available: false, adjustedDifference: null,
      commonOddsRatio: null, signal: null,
      reason: `DIF non calculé : ${child.n} enfant(s), ${adult.n} adulte(s) ` +
        `(${minPerGroup} minimum par groupe).`,
    };
  }
  const strata = [[0, 0.5], [0.5, 0.8], [0.8, 1.000001]].map(([lo, hi]) => {
    const inStratum = occurrences.filter((o) => o.rest !== null
      && o.rest >= lo && o.rest < hi);
    return {
      range: lo === 0 ? '<50 %' : lo === 0.5 ? '50-80 %' : '≥80 %',
      child: groupSummary(inStratum, 'child'),
      adult: groupSummary(inStratum, 'adult'),
    };
  });
  let weightSum = 0; let weightedDiff = 0;
  let mhNum = 0; let mhDen = 0;
  for (const st of strata) {
    const { child: c, adult: a } = st;
    if (!c.n || !a.n) continue;
    const w = (c.n * a.n) / (c.n + a.n);
    weightSum += w;
    weightedDiff += w * (c.successRate - a.successRate);
    const total = c.n + a.n;
    mhNum += (c.correct * (a.n - a.correct)) / total;
    mhDen += ((c.n - c.correct) * a.correct) / total;
  }
  if (!weightSum) {
    return {
      ...base, available: false, adjustedDifference: null,
      commonOddsRatio: null, signal: null, strata,
      reason: 'DIF non calculé : aucune strate de niveau global ne contient les deux groupes.',
    };
  }
  const adjustedDifference = weightedDiff / weightSum;
  const commonOddsRatio = mhDen > 0 ? mhNum / mhDen : null;
  const signal = Math.abs(adjustedDifference) >= DIF_THRESHOLDS.adjustedDifference
    || (commonOddsRatio !== null
      && (commonOddsRatio <= DIF_THRESHOLDS.oddsRatioLow
        || commonOddsRatio >= DIF_THRESHOLDS.oddsRatioHigh));
  return {
    ...base, available: true, reason: null, strata,
    rawDifference: child.successRate - adult.successRate,
    adjustedDifference,
    commonOddsRatio,
    signal,
    interpretation: signal
      ? 'Écart ajusté notable entre groupes : piste de relecture (langue, ' +
        'contexte, familiarité), pas une preuve de biais — échantillon local.'
      : 'Pas d’écart ajusté notable au seuil documenté ; cela ne prouve ' +
        'pas l’absence de biais (échantillon local, puissance limitée).',
  };
}

/** Analyse des distracteurs à partir de la distribution observée. */
function distractorsOf(stat, distribution) {
  const known = stat.optionLabels && stat.optionLabels.length
    ? stat.optionLabels : null;
  const counts = new Map(distribution.map((d) => [d.label, d.count]));
  const labels = known || distribution
    .map((d) => d.label).filter((l) => l !== NO_ANSWER);
  const options = labels.map((label) => {
    const count = counts.get(label) || 0;
    const isExpected = stat.expected !== '' && label === stat.expected;
    const rate = stat.presented ? count / stat.presented : null;
    return {
      label, count, rate, isExpected,
      neverChosen: known ? count === 0 : null,
      tooAttractive: !isExpected && stat.correct > 0
        && (count > stat.correct
          || (rate !== null && rate >= DISTRACTOR_THRESHOLDS.tooAttractiveRate)),
    };
  }).sort((a, b) => b.count - a.count
    || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
  const distractorsOnly = options.filter((o) => !o.isExpected);
  return {
    available: labels.length > 0,
    basis: known ? 'options-connues' : 'reponses-observees',
    reason: known ? null
      : 'Liste des choix proposés non enregistrée dans les données : ' +
        '« jamais choisi » est inconnu (null), seuls les choix observés sont analysés.',
    options,
    neverChosen: known
      ? distractorsOnly.filter((o) => o.neverChosen).map((o) => o.label) : null,
    tooAttractive: distractorsOnly.filter((o) => o.tooAttractive).map((o) => o.label),
    dominantDistractor: distractorsOnly.length && distractorsOnly[0].count > 0
      ? distractorsOnly[0] : null,
    thresholds: { ...DISTRACTOR_THRESHOLDS },
  };
}

/**
 * Statistiques par exercice, triées par présentations décroissantes
 * (puis identifiant, pour un ordre stable).
 *
 * @param {Array} history Entrées d'historique (details au format NOETIQ).
 * @param {object} usage Compteurs loadQuestionUsage() (optionnel).
 * @param {object} options { minPresentations, minDiscriminationN,
 *   includePractice, minAgeGroupN, minDifGroupN, questionMeta } —
 *   seuils surchargeables (tests, exploration) ; questionMeta :
 *   {id: {options, declaredDifficulty, questionVersion, bankVersion,
 *   irt: {a, b, c, model}}} repris tels quels, jamais inventés.
 */
export function computeItemStats(history = [], usage = {}, options = {}) {
  const minPresentations = Number.isInteger(options.minPresentations)
    && options.minPresentations > 0 ? options.minPresentations : MIN_PRESENTATIONS;
  const minDiscriminationN = Number.isInteger(options.minDiscriminationN)
    && options.minDiscriminationN > 1 ? options.minDiscriminationN : MIN_N_DISCRIMINATION;
  const includePractice = options.includePractice === true;
  const minAgeGroupN = Number.isInteger(options.minAgeGroupN)
    && options.minAgeGroupN > 0 ? options.minAgeGroupN : MIN_N_AGE_GROUP;
  const minDifGroupN = Number.isInteger(options.minDifGroupN)
    && options.minDifGroupN > 0 ? options.minDifGroupN : MIN_N_DIF_GROUP;
  const questionMeta = isPlainObject(options.questionMeta) ? options.questionMeta : {};

  const byId = new Map();
  const blank = (id) => ({
    id, prompt: '', family: '', domain: '', level: '', category: '',
    subcategory: '', expected: '', presented: 0, answered: 0, correct: 0,
    times: [], labels: new Map(), pairs: [], metaDate: null, seenMeta: false,
    occurrences: [], sessions: new Set(), participants: new Set(),
    unknownParticipantSessions: 0, modes: { child: 0, adult: 0, unknown: 0 },
    ageBrackets: new Map(), optionLabels: null, declaredDifficulty: null,
    questionVersion: null, bankVersions: new Set(),
  });

  const entries = Array.isArray(history) ? history : [];
  for (let entryIndex = 0; entryIndex < entries.length; entryIndex++) {
    const entry = entries[entryIndex];
    if (!isPlainObject(entry) || !Array.isArray(entry.details)) continue;
    const details = entry.details.filter((d) => isPlainObject(d)
      && typeof d.questionId === 'string' && d.questionId !== ''
      && (includePractice || d.practice !== true));
    const entryDate = typeof entry.date === 'string' ? Date.parse(entry.date) : NaN;
    // Totaux de session pour le score « reste de la session ».
    const sessionCorrect = details.reduce((s, d) => s + (d.correct === true ? 1 : 0), 0);
    const perIdInSession = new Map();
    for (const d of details) {
      const agg = perIdInSession.get(d.questionId) || { n: 0, correct: 0 };
      agg.n += 1;
      if (d.correct === true) agg.correct += 1;
      perIdInSession.set(d.questionId, agg);
    }

    for (const d of details) {
      let stat = byId.get(d.questionId);
      if (!stat) { stat = blank(d.questionId); byId.set(d.questionId, stat); }
      stat.presented += 1;
      const given = str(d.given);
      const answered = given !== '' && given !== NO_ANSWER;
      if (answered) stat.answered += 1;
      if (d.correct === true) stat.correct += 1;
      const ms = finiteOrNull(d.responseMs);
      if (answered && ms !== null && ms >= 0) stat.times.push(ms);
      const label = given === '' ? NO_ANSWER : given;
      stat.labels.set(label, (stat.labels.get(label) || 0) + 1);
      // Métadonnées du dernier passage connu (date d'entrée la plus
      // récente ; à dates illisibles, première occurrence rencontrée —
      // l'historique NOETIQ est stocké du plus récent au plus ancien).
      const newer = !stat.seenMeta
        || (Number.isFinite(entryDate)
          && (stat.metaDate === null || entryDate > stat.metaDate));
      // Champ par champ : un détail récent incomplet n'efface pas la
      // dernière valeur connue, et un champ encore vide est rempli par
      // n'importe quelle occurrence (historique non trié toléré).
      for (const field of ['prompt', 'family', 'domain', 'level',
        'category', 'subcategory', 'expected']) {
        if (str(d[field]) !== '' && (newer || stat[field] === '')) {
          stat[field] = str(d[field]);
        }
      }
      if (newer) {
        stat.seenMeta = true;
        stat.metaDate = Number.isFinite(entryDate) ? entryDate : stat.metaDate;
      }
      // Paire (réussite item, score du reste) pour la discrimination.
      const same = perIdInSession.get(d.questionId);
      const restTotal = details.length - same.n;
      const rest = restTotal > 0
        ? (sessionCorrect - same.correct) / restTotal : null;
      if (rest !== null) {
        stat.pairs.push([d.correct === true ? 1 : 0, rest]);
      }
      // Étape 32 : occurrence (groupe d'âge, niveau global), sessions,
      // participants locaux, population, versions, choix connus.
      const group = ageGroupOf(entry);
      stat.occurrences.push({ group, correct: d.correct === true, rest });
      stat.modes[group] += 1;
      if (typeof entry.ageBracket === 'string' && entry.ageBracket !== '') {
        stat.ageBrackets.set(entry.ageBracket,
          (stat.ageBrackets.get(entry.ageBracket) || 0) + 1);
      }
      const sessionKey = typeof entry.id === 'string' && entry.id !== ''
        ? entry.id : `#${entryIndex}`;
      if (!stat.sessions.has(sessionKey)) {
        stat.sessions.add(sessionKey);
        const pseudonym = [entry.participantPseudonym, entry.participant,
          entry.pseudonym].find((v) => typeof v === 'string' && v !== '');
        if (pseudonym) stat.participants.add(pseudonym);
        else stat.unknownParticipantSessions += 1;
      }
      const meta = isPlainObject(questionMeta[d.questionId])
        ? questionMeta[d.questionId] : null;
      const labels = optionLabelsOf(d.options) || optionLabelsOf(d.choices)
        || (meta ? optionLabelsOf(meta.options) : null);
      if (labels) {
        stat.optionLabels = [...new Set([...(stat.optionLabels || []), ...labels])];
      }
      if (stat.declaredDifficulty === null) {
        stat.declaredDifficulty = declaredDifficultyOf(d.declaredDifficulty)
          ?? (meta ? declaredDifficultyOf(meta.declaredDifficulty) : null);
      }
      if (!stat.questionVersion) {
        stat.questionVersion = str(d.questionVersion) || str(d.version)
          || (meta ? str(meta.questionVersion) : '') || null;
      }
      const bankVersion = str(d.bankVersion) || str(d.itemBankVersion)
        || str(entry.itemBankVersion) || str(entry.bankVersion)
        || (meta ? str(meta.bankVersion) : '');
      if (bankVersion) stat.bankVersions.add(bankVersion);
    }
  }

  const usageMap = isPlainObject(usage) ? usage : {};
  const results = [];
  for (const stat of byId.values()) {
    const times = [...stat.times].sort((a, b) => a - b);
    const discrimination = stat.pairs.length >= minDiscriminationN
      ? pearson(stat.pairs) : null;
    const u = isPlainObject(usageMap[stat.id]) ? usageMap[stat.id] : null;
    const out = {
      id: stat.id,
      prompt: stat.prompt,
      family: stat.family,
      domain: stat.domain,
      level: stat.level,
      category: stat.category,
      subcategory: stat.subcategory,
      expected: stat.expected,
      source: 'history',
      presented: stat.presented,
      answered: stat.answered,
      correct: stat.correct,
      successRate: stat.presented ? stat.correct / stat.presented : null,
      medianMs: median(times),
      meanMs: times.length ? times.reduce((s, v) => s + v, 0) / times.length : null,
      abandonRate: stat.presented
        ? (stat.presented - stat.answered) / stat.presented : null,
      distribution: [...stat.labels.entries()]
        .map(([label, count]) => ({
          label, count, rate: stat.presented ? count / stat.presented : null,
        }))
        .sort((a, b) => b.count - a.count
          || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)),
      discrimination,
      discriminationN: stat.pairs.length,
      usageSeen: u && Number.isFinite(u.seen) ? u.seen : null,
      usageCorrect: u && Number.isFinite(u.correct) ? u.correct : null,
      lastSeenAt: u && typeof u.lastSeenAt === 'string' ? u.lastSeenAt : null,
      flags: [],
    };
    // Étape 32 : métadonnées qualité (observé, jamais « validé »).
    const meta = isPlainObject(questionMeta[stat.id]) ? questionMeta[stat.id] : null;
    out.wrong = stat.presented - stat.correct;
    out.answeredWrong = stat.answered - stat.correct;
    out.errorRate = stat.presented ? out.answeredWrong / stat.presented : null;
    out.observedDifficulty = out.successRate === null ? null : 1 - out.successRate;
    out.declaredDifficulty = stat.declaredDifficulty;
    out.declaredLevel = stat.level || null;
    out.difficultyGap = out.observedDifficulty !== null
      && stat.declaredDifficulty !== null
      ? out.observedDifficulty - stat.declaredDifficulty : null;
    out.difficultyGapReason = out.difficultyGap !== null ? null
      : 'Difficulté déclarée numérique absente des données (le niveau ' +
        'Facile…Expert est un libellé, pas une difficulté mesurée) : écart non calculé.';
    out.sessions = stat.sessions.size;
    out.participantsLocal = stat.unknownParticipantSessions === 0
      ? stat.participants.size : null;
    out.participantsKnown = stat.participants.size;
    out.participantsUnknownSessions = stat.unknownParticipantSessions;
    out.population = {
      modes: { ...stat.modes },
      ageBrackets: Object.fromEntries(stat.ageBrackets),
      description: 'Passations locales sur cet appareil ' +
        `(${stat.modes.child} enfant, ${stat.modes.adult} adulte, ` +
        `${stat.modes.unknown} groupe inconnu) — échantillon non représentatif.`,
    };
    out.questionVersion = stat.questionVersion;
    out.bankVersions = [...stat.bankVersions].sort();
    out.distractors = distractorsOf(stat, out.distribution);
    out.ageComparison = ageComparisonOf(stat.occurrences, minAgeGroupN);
    out.dif = difOf(stat.occurrences, minDifGroupN);
    out.itemParameters = {
      tct: {
        p: out.successRate,
        discrimination: out.discrimination,
        discriminationN: out.discriminationN,
        label: 'Théorie classique : valeurs observées localement, non étalonnées.',
      },
      irt: irtParamsOf(meta),
    };
    out.sample = {
      presented: out.presented, answered: out.answered,
      sessions: out.sessions, participantsLocal: out.participantsLocal,
    };
    out.flags = computeFlags(out, minPresentations);
    results.push(out);
  }

  // Exercices connus de l'usage seul (historique purgé ou autre
  // source) : présentations/réussites cumulées, le reste inconnu.
  for (const [id, u] of Object.entries(usageMap)) {
    if (byId.has(id) || !isPlainObject(u)) continue;
    const seen = Number.isFinite(u.seen) ? Math.max(0, Math.round(u.seen)) : 0;
    if (!seen) continue;
    const correct = Number.isFinite(u.correct)
      ? Math.min(seen, Math.max(0, Math.round(u.correct))) : 0;
    const out = {
      id, prompt: '', family: '', domain: '', level: '', category: '',
      subcategory: '', expected: '', source: 'usage-only',
      presented: seen, answered: null, correct,
      successRate: seen ? correct / seen : null,
      medianMs: null, meanMs: null, abandonRate: null,
      distribution: [], discrimination: null, discriminationN: 0,
      usageSeen: seen, usageCorrect: correct,
      lastSeenAt: typeof u.lastSeenAt === 'string' ? u.lastSeenAt : null,
      flags: [],
      // Étape 32 : inconnus explicites (compteurs seuls).
      wrong: seen - correct, answeredWrong: null, errorRate: null,
      observedDifficulty: seen ? 1 - correct / seen : null,
      declaredDifficulty: null, declaredLevel: null, difficultyGap: null,
      difficultyGapReason: 'Exercice connu des seuls compteurs : difficulté déclarée inconnue.',
      sessions: null, participantsLocal: null, participantsKnown: 0,
      participantsUnknownSessions: null,
      population: {
        modes: { child: 0, adult: 0, unknown: 0 }, ageBrackets: {},
        description: 'Population inconnue (compteurs d’utilisation seuls).',
      },
      questionVersion: null, bankVersions: [],
      distractors: {
        available: false, basis: 'inconnue',
        reason: 'Distribution inconnue (compteurs seuls) : distracteurs non analysables.',
        options: [], neverChosen: null, tooAttractive: [],
        dominantDistractor: null, thresholds: { ...DISTRACTOR_THRESHOLDS },
      },
      ageComparison: {
        available: false, status: 'insuffisant',
        thresholdPerGroup: MIN_N_AGE_GROUP,
        groups: {
          child: { n: 0, correct: 0, successRate: null },
          adult: { n: 0, correct: 0, successRate: null },
          unknown: { n: 0, correct: 0, successRate: null },
        },
        difference: null,
        reason: 'Groupes d’âge inconnus (compteurs seuls).',
        label: 'Réussite observée par groupe d’âge local — échantillon non représentatif.',
      },
      dif: {
        available: false, adjustedDifference: null, commonOddsRatio: null,
        signal: null, thresholdPerGroup: MIN_N_DIF_GROUP,
        method: 'Écart ajusté par niveau global + Mantel-Haenszel (voir difOf)',
        groups: {
          child: { n: 0, correct: 0, successRate: null },
          adult: { n: 0, correct: 0, successRate: null },
        },
        reason: 'DIF non calculé : groupes d’âge inconnus (compteurs seuls).',
      },
      itemParameters: {
        tct: { p: seen ? correct / seen : null, discrimination: null,
          discriminationN: 0,
          label: 'Théorie classique : valeurs observées localement, non étalonnées.' },
        irt: irtParamsOf(null),
      },
      sample: { presented: seen, answered: null, sessions: null, participantsLocal: null },
    };
    out.flags = computeFlags(out, minPresentations);
    results.push(out);
  }

  results.sort((a, b) => b.presented - a.presented
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return results;
}

/** Compteurs globaux + listes d'identifiants par signalement/domaine. */
export function summarizeItemStats(stats = []) {
  const list = Array.isArray(stats) ? stats : [];
  const byFlag = {};
  for (const id of Object.keys(FLAG_DEFINITIONS)) byFlag[id] = { count: 0, ids: [] };
  const byDomain = {};
  let presented = 0; let answered = 0; let correct = 0; let flagged = 0;
  for (const s of list) {
    presented += s.presented || 0;
    answered += s.answered || 0;
    correct += s.correct || 0;
    const realFlags = (s.flags || []).filter((f) => f.id !== 'effectif-insuffisant');
    if (realFlags.length) flagged += 1;
    for (const f of s.flags || []) {
      if (!byFlag[f.id]) byFlag[f.id] = { count: 0, ids: [] };
      byFlag[f.id].count += 1;
      byFlag[f.id].ids.push(s.id);
    }
    const domain = s.domain || '(inconnu)';
    byDomain[domain] = byDomain[domain]
      || { items: 0, presented: 0, correct: 0, successRate: null };
    byDomain[domain].items += 1;
    byDomain[domain].presented += s.presented || 0;
    byDomain[domain].correct += s.correct || 0;
  }
  for (const d of Object.values(byDomain)) {
    d.successRate = d.presented ? d.correct / d.presented : null;
  }
  return {
    // Étape 32 : couverture des analyses (effectifs, pas des verdicts).
    distractorAnalysisItems: list.filter((x) => x.distractors?.available).length,
    neverChosenItems: list.filter((x) => x.distractors?.neverChosen?.length).length,
    tooAttractiveItems: list.filter((x) => x.distractors?.tooAttractive?.length).length,
    ageComparisonItems: list.filter((x) => x.ageComparison?.available).length,
    difComputedItems: list.filter((x) => x.dif?.available).length,
    difSignalItems: list.filter((x) => x.dif?.signal === true).length,
    totalItems: list.length,
    totalPresented: presented,
    totalAnswered: answered,
    totalCorrect: correct,
    overallSuccessRate: presented ? correct / presented : null,
    flaggedItems: flagged,
    insufficientItems: byFlag['effectif-insuffisant'].count,
    byFlag,
    byDomain,
  };
}

/* ---------- Export anonymisé (même esprit que js/pilot-export.js) ----------
   Construction par liste blanche, champ par champ. Décisions :
   - prompt EXCLU : l'identifiant d'exercice suffit à retrouver
     l'énoncé dans la banque ; certains énoncés générés embarquent des
     prénoms/contextes, et l'export pilote exclut déjà `prompt`.
   - aucun pseudonyme, aucune date de session, aucune réponse
     individuelle : uniquement des agrégats par exercice.
   - distribution : libellés de choix agrégés, mais un libellé rare
     (count < 3, hors bonne réponse et « Sans réponse ») peut être une
     réponse libre tapée par la personne ; ces libellés sont regroupés
     sous « autres réponses (regroupées) » pour ne pas exporter une
     réponse individuelle déguisée en agrégat.
   - lastSeenAt exclu (date d'activité personnelle) ; generatedAt est
     la date de production du fichier, pas une date de passation. */
const RARE_LABEL_MIN = 3;
const GROUPED_LABEL = 'autres réponses (regroupées)';

function anonymizedDistribution(stat) {
  const out = [];
  let grouped = 0;
  for (const d of stat.distribution || []) {
    const keep = d.count >= RARE_LABEL_MIN
      || d.label === stat.expected || d.label === NO_ANSWER;
    if (keep) out.push({ label: d.label, count: d.count, rate: roundTo(d.rate, 4) });
    else grouped += d.count;
  }
  if (grouped > 0) {
    out.push({
      label: GROUPED_LABEL, count: grouped,
      rate: stat.presented ? roundTo(grouped / stat.presented, 4) : null,
    });
  }
  return out;
}

export function buildAnonymizedStatsExport(stats = []) {
  const list = Array.isArray(stats) ? stats : [];
  return {
    app: 'NOETIQ',
    kind: 'item-statistics',
    version: 1,
    generatedAt: new Date().toISOString(),
    disclaimer: ITEM_STATS_DISCLAIMER,
    thresholds: {
      minPresentations: MIN_PRESENTATIONS,
      minDiscriminationN: MIN_N_DISCRIMINATION,
      minAgeGroupN: MIN_N_AGE_GROUP,
      minDifGroupN: MIN_N_DIF_GROUP,
      distractor: { ...DISTRACTOR_THRESHOLDS },
      dif: { ...DIF_THRESHOLDS },
      ...FLAG_THRESHOLDS,
    },
    summary: summarizeItemStats(list),
    items: list.map((s) => ({
      id: s.id,
      family: s.family || null,
      domain: s.domain || null,
      level: s.level || null,
      category: s.category || null,
      subcategory: s.subcategory || null,
      source: s.source || 'history',
      presented: s.presented,
      answered: s.answered,
      correct: s.correct,
      successRate: roundTo(s.successRate, 4),
      medianMs: s.medianMs === null ? null : Math.round(s.medianMs),
      meanMs: s.meanMs === null ? null : Math.round(s.meanMs),
      abandonRate: roundTo(s.abandonRate, 4),
      distribution: anonymizedDistribution(s),
      discrimination: roundTo(s.discrimination, 4),
      discriminationN: s.discriminationN || 0,
      flags: (s.flags || []).map((f) => f.id),
      // Étape 32, agrégats anonymisés (aucun libellé de distracteur
      // rare, aucun pseudonyme : comptes et taux seulement).
      wrong: s.wrong ?? null,
      errorRate: roundTo(s.errorRate, 4),
      observedDifficulty: roundTo(s.observedDifficulty, 4),
      declaredDifficulty: roundTo(s.declaredDifficulty, 4),
      difficultyGap: roundTo(s.difficultyGap, 4),
      sessions: s.sessions ?? null,
      participantsLocal: s.participantsLocal ?? null,
      populationModes: s.population ? { ...s.population.modes } : null,
      questionVersion: s.questionVersion ?? null,
      bankVersions: s.bankVersions || [],
      distractors: s.distractors ? {
        available: s.distractors.available,
        basis: s.distractors.basis,
        neverChosenCount: s.distractors.neverChosen === null
          ? null : s.distractors.neverChosen.length,
        tooAttractiveCount: s.distractors.tooAttractive.length,
        dominantDistractorRate: s.distractors.dominantDistractor
          ? roundTo(s.distractors.dominantDistractor.rate, 4) : null,
      } : null,
      ageComparison: s.ageComparison ? {
        available: s.ageComparison.available,
        status: s.ageComparison.status,
        thresholdPerGroup: s.ageComparison.thresholdPerGroup,
        childN: s.ageComparison.groups.child.n,
        childSuccessRate: roundTo(s.ageComparison.groups.child.successRate, 4),
        adultN: s.ageComparison.groups.adult.n,
        adultSuccessRate: roundTo(s.ageComparison.groups.adult.successRate, 4),
        difference: roundTo(s.ageComparison.difference, 4),
      } : null,
      dif: s.dif ? {
        available: s.dif.available,
        thresholdPerGroup: s.dif.thresholdPerGroup,
        adjustedDifference: roundTo(s.dif.adjustedDifference, 4),
        commonOddsRatio: roundTo(s.dif.commonOddsRatio, 4),
        signal: s.dif.signal,
      } : null,
      itemParameters: s.itemParameters ? {
        tctP: roundTo(s.itemParameters.tct.p, 4),
        irt: { ...s.itemParameters.irt },
      } : null,
    })),
  };
}

/* CSV anonymisé : mêmes champs que l'export JSON, sans prompt ni
   distribution (les libellés restent dans le JSON agrégé). Séparateur
   ';' (Excel FR) ; l'appelant ajoute le BOM UTF-8 au Blob. Les taux
   sont des proportions 0..1 au point décimal, pour les scripts.
   Anti-injection de formule : préfixe apostrophe si la cellule
   commence (après espaces éventuels) par = + - @, tabulation ou CR. */
function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (/^\s*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function statsToCSV(stats = []) {
  const list = Array.isArray(stats) ? stats : [];
  const header = [
    'id', 'family', 'domain', 'level', 'category', 'subcategory', 'source',
    'presented', 'answered', 'correct', 'success_rate', 'median_ms',
    'mean_ms', 'abandon_rate', 'discrimination', 'discrimination_n', 'flags',
    // Étape 32
    'wrong', 'error_rate', 'observed_difficulty', 'declared_difficulty',
    'difficulty_gap', 'sessions', 'participants_local',
    'age_child_n', 'age_child_rate', 'age_adult_n', 'age_adult_rate',
    'age_difference', 'dif_adjusted_difference', 'dif_common_odds_ratio',
    'dif_signal', 'never_chosen_count', 'too_attractive_count',
    'irt_a', 'irt_b', 'irt_c', 'question_version', 'bank_versions',
  ];
  const lines = [header.join(';')];
  for (const s of list) {
    lines.push([
      s.id, s.family, s.domain, s.level, s.category, s.subcategory,
      s.source || 'history', s.presented, s.answered, s.correct,
      roundTo(s.successRate, 4),
      s.medianMs === null ? null : Math.round(s.medianMs),
      s.meanMs === null ? null : Math.round(s.meanMs),
      roundTo(s.abandonRate, 4),
      roundTo(s.discrimination, 4), s.discriminationN || 0,
      (s.flags || []).map((f) => f.id).join(','),
      s.wrong ?? null, roundTo(s.errorRate, 4),
      roundTo(s.observedDifficulty, 4), roundTo(s.declaredDifficulty, 4),
      roundTo(s.difficultyGap, 4), s.sessions ?? null,
      s.participantsLocal ?? null,
      s.ageComparison?.groups.child.n ?? null,
      roundTo(s.ageComparison?.groups.child.successRate, 4),
      s.ageComparison?.groups.adult.n ?? null,
      roundTo(s.ageComparison?.groups.adult.successRate, 4),
      roundTo(s.ageComparison?.difference, 4),
      roundTo(s.dif?.adjustedDifference, 4),
      roundTo(s.dif?.commonOddsRatio, 4),
      s.dif?.signal === null || s.dif?.signal === undefined
        ? null : (s.dif.signal ? 'oui' : 'non'),
      s.distractors?.neverChosen === null || s.distractors?.neverChosen === undefined
        ? null : s.distractors.neverChosen.length,
      s.distractors ? s.distractors.tooAttractive.length : null,
      s.itemParameters?.irt.a ?? null, s.itemParameters?.irt.b ?? null,
      s.itemParameters?.irt.c ?? null,
      s.questionVersion ?? null, (s.bankVersions || []).join(','),
    ].map(csvCell).join(';'));
  }
  return lines.join('\r\n') + '\r\n';
}
