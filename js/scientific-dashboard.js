// Étape 50 — Tableau de bord scientifique (infrastructure de
// validation), données + vue.
//
// Ce que ce module EST : un état des lieux local et descriptif des
// données déjà présentes sur cet appareil (historique d'évaluations),
// pour préparer une future validation scientifique : taille
// d'échantillon, données manquantes, distribution des scores,
// analyse d'items, fidélité descriptive, distracteurs, groupes,
// biais/DIF, test-retest, statut de validation par test et état des
// normes.
//
// Ce que ce module N'EST PAS : une validation acquise. Rien ici ne
// valide NOETIQ, aucun exercice, aucun domaine et aucune norme.
// Aucun QI, aucun percentile, aucun score standardisé et aucun
// diagnostic n'est produit. Chaque indicateur est soit calculé à
// partir de valeurs réelles de l'historique fourni, soit explicitement
// « Non calculable » avec la raison ; aucune valeur n'est inventée,
// imputée ou reconstruite (la tranche d'âge du profil actuel, par
// exemple, n'est jamais réappliquée rétroactivement aux sessions).
//
// Pureté : computeScientificDashboard(history, options) ne lit ni le
// DOM, ni localStorage, ni le réseau, et ne modifie pas l'historique.
// Tout ce qui vient de l'extérieur (profil, compteurs d'usage, état
// des normes importées, date de référence) est injecté via `options`
// par l'appelant. Seule viewScientificDashboard() lit le stockage
// local (loadHistory/loadProfile, calibrationStatus/describeNormStatus)
// quand le contexte ne fournit pas déjà ces données. Aucune donnée
// n'est envoyée nulle part par cette page.
//
// Réutilisation de l'existant (aucun recalcul parallèle) :
// - js/item-stats.js : computeItemStats + summarizeItemStats
//   (difficulté, discrimination, signalements, distracteurs,
//   comparaison d'âge, DIF) et ses seuils documentés ;
// - js/psychometrics.js : reliabilityEstimate (split-half descriptif),
//   itemAnalysis (contrôle croisé des réponses), calibrationStatus et
//   describeNormStatus (injectés par la vue) ;
// - js/pilot-export.js : l'export pilote anonymisé et consenti reste
//   exposé dans « Gestion des données » (#/donnees) ; cette page y
//   renvoie sans dupliquer le mécanisme de consentement ;
// - js/scoring.js : DOMAINS ; js/config.js : tranches d'âge connues ;
// - js/ui.js : esc() pour tout texte dynamique, onglets nommés.
//
// Population analysée par défaut : les ÉVALUATIONS seulement. Les
// entrées d'entraînement (kind 'training') sont exclues sauf option
// includeTraining ; la double tâche et le non verbal (kind
// 'dual-task' / 'nonverbal', rapports séparés) sont toujours exclus
// et comptés à part, comme dans js/psychometrics.js.

import { esc, tabsHTML, bindTabs } from './ui.js';
import { DOMAINS } from './scoring.js';
import { MODES } from './config.js';
import { loadHistory, loadProfile } from './storage.js';
import {
  computeItemStats, summarizeItemStats, FLAG_DEFINITIONS,
  ITEM_STATS_DISCLAIMER,
  MIN_PRESENTATIONS, MIN_N_DISCRIMINATION, MIN_N_AGE_GROUP,
  MIN_N_DIF_GROUP,
} from './item-stats.js';
import {
  reliabilityEstimate, itemAnalysis,
  calibrationStatus, describeNormStatus,
  PSYCHOMETRICS_DISCLAIMER,
} from './psychometrics.js';

export const SCIENTIFIC_DASHBOARD_DISCLAIMER =
  'Tableau de bord scientifique local : il décrit les données ' +
  'enregistrées sur cet appareil pour préparer une future validation. ' +
  'Ce n’est pas une validation acquise : aucun test, aucun exercice ' +
  'et aucune norme de NOETIQ ne sont validés à ce jour. Les ' +
  'indicateurs sont descriptifs, l’échantillon est volontaire et non ' +
  'représentatif, et aucun QI, percentile ou score standardisé n’est ' +
  'calculé ici.';

export const VALIDATION_STATUS_LABEL = 'Expérimental — non validé';

const NOT_COMPUTABLE = 'Non calculable';
const INFRA_READY_LABEL =
  'Infrastructure prête, données insuffisantes';
const DESCRIPTIVE_LABEL =
  'Descriptif local uniquement — non validé';

/* Tranches d'âge connues (js/config.js), dans l'ordre enfant puis
   adulte. Toute autre chaîne enregistrée est regroupée comme tranche
   non reconnue, sans être reproduite telle quelle. */
const KNOWN_AGE_BRACKETS = [
  ...MODES.child.ageBrackets,
  ...MODES.adult.ageBrackets,
];
const KNOWN_AGE_SET = new Set(KNOWN_AGE_BRACKETS);
const DOMAIN_NAMES = Object.fromEntries(DOMAINS.map((d) => [d.id, d.name]));
const DOMAIN_IDS = new Set(DOMAINS.map((d) => d.id));

/* Paires test-retest minimales avant de tenter une corrélation
   descriptive (même prudence que le split-half de
   reliabilityEstimate, qui exige 4 sessions). */
const MIN_TEST_RETEST_PAIRS = 4;

/* ------------------------------------------------------------------ */
/* Petits utilitaires purs                                             */
/* ------------------------------------------------------------------ */

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function finiteOrNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function nonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

function roundTo(v, decimals) {
  if (v === null || v === undefined) return null;
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

function median(sortedValues) {
  const n = sortedValues.length;
  if (!n) return null;
  const mid = Math.floor(n / 2);
  return n % 2
    ? sortedValues[mid]
    : (sortedValues[mid - 1] + sortedValues[mid]) / 2;
}

/* Résumé min/médiane/max/moyenne d'une liste de nombres réels.
   Liste vide : available false, aucune valeur fabriquée. */
function summarizeValues(values, reason) {
  const clean = (Array.isArray(values) ? values : [])
    .filter((v) => finiteOrNull(v) !== null)
    .sort((a, b) => a - b);
  if (!clean.length) {
    return {
      available: false, n: 0, min: null, median: null, max: null,
      mean: null, reason: reason || 'Aucune valeur réelle disponible.',
    };
  }
  return {
    available: true,
    n: clean.length,
    min: roundTo(clean[0], 4),
    median: roundTo(median(clean), 4),
    max: roundTo(clean[clean.length - 1], 4),
    mean: roundTo(clean.reduce((s, v) => s + v, 0) / clean.length, 4),
    reason: null,
  };
}

function pearson(pairs) {
  const n = pairs.length;
  if (n < 2) return null;
  const mx = pairs.reduce((s, p) => s + p[0], 0) / n;
  const my = pairs.reduce((s, p) => s + p[1], 0) / n;
  let sxy = 0; let sxx = 0; let syy = 0;
  for (const [x, y] of pairs) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
}

/* Détails notés d'une entrée : objets, hors entraînement intégré
   (practice: true), comme dans js/item-stats.js et
   js/psychometrics.js. */
function scoredDetails(entry) {
  if (!Array.isArray(entry.details)) return [];
  return entry.details.filter((d) => isPlainObject(d) && d.practice !== true);
}

/* Date exploitable : chaîne lisible, pas l'époque 1970 utilisée par
   js/storage.js comme repli pour les dates illisibles, et pas
   antérieure à 2000 (aucune passation NOETIQ plausible avant).
   Renvoie un timestamp ou null. */
function validTimestamp(entry) {
  if (typeof entry.date !== 'string') return null;
  const t = Date.parse(entry.date);
  if (!Number.isFinite(t)) return null;
  if (new Date(t).getUTCFullYear() < 2000) return null;
  return t;
}

function monthOfTimestamp(t) {
  return t === null ? null : new Date(t).toISOString().slice(0, 7);
}

/* % de réussite d'une session, uniquement depuis des valeurs réelles :
   1. percent enregistré (0-100), sauf session sans aucune question
      (total 0 et aucun détail : le 0 % serait un repli, pas un score) ;
   2. sinon correct/total enregistrés ;
   3. sinon réussite recalculée sur les détails notés.
   Renvoie { value, source } ou null. */
function sessionPercent(entry) {
  const details = scoredDetails(entry);
  const total = finiteOrNull(entry.total);
  const correct = finiteOrNull(entry.correct);
  const percent = finiteOrNull(entry.percent);
  const hasQuestions = (total !== null && total > 0) || details.length > 0;
  if (percent !== null && percent >= 0 && percent <= 100
    && (hasQuestions || total === null)) {
    return { value: percent, source: 'enregistre' };
  }
  if (total !== null && total > 0 && correct !== null
    && correct >= 0 && correct <= total) {
    return { value: (correct / total) * 100, source: 'recalcule-total' };
  }
  if (details.length > 0) {
    const ok = details.filter((d) => d.correct === true).length;
    return { value: (ok / details.length) * 100, source: 'recalcule-details' };
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Calcul principal                                                    */
/* ------------------------------------------------------------------ */

/**
 * État scientifique descriptif de l'historique fourni. Fonction pure
 * et défensive : entrées invalides comptées puis ignorées, jamais
 * d'exception sur des données anciennes ou partielles.
 *
 * @param {Array} history Entrées d'historique (format NOETIQ, actuel
 *   ou ancien). Toute autre valeur est traitée comme historique vide.
 * @param {object} [options]
 * @param {boolean} [options.includeTraining] Inclure kind 'training'
 *   (exclu par défaut ; double tâche et non verbal restent exclus).
 * @param {object} [options.profile] Profil local injecté ; seul
 *   `mode` est lu (parcours actuel, pour le rappel mode enfant). Sa
 *   tranche d'âge n'est JAMAIS appliquée aux sessions passées.
 * @param {object} [options.usage] Compteurs loadQuestionUsage()
 *   injectés, transmis tels quels à computeItemStats (absent par
 *   défaut : l'analyse porte alors sur le seul historique fourni).
 * @param {object} [options.itemStatsOptions] Options transmises à
 *   computeItemStats (seuils, questionMeta…).
 * @param {object} [options.calibration] Résultat de
 *   calibrationStatus() injecté par la vue (lecture du stockage hors
 *   de ce calcul pur). Absent : statut des normes importées non
 *   vérifié ici, et aucune norme validée n'est de toute façon
 *   intégrée à NOETIQ.
 * @param {object} [options.normStatus] Résultat de
 *   describeNormStatus() injecté par la vue.
 * @param {string|number} [options.now] Date de référence injectée
 *   pour signaler d'éventuelles dates de session futures.
 * @returns {object} Indicateurs { available, reason, … } par section :
 *   sample, age, missing, scores, domains, items, reliability,
 *   internalConsistency, distractors, groups, bias, testRetest,
 *   tests, norms, ethics, warnings.
 */
export function computeScientificDashboard(history = [], options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const includeTraining = opts.includeTraining === true;
  const entries = Array.isArray(history) ? history : [];
  const profileMode = isPlainObject(opts.profile)
    && (opts.profile.mode === 'child' || opts.profile.mode === 'adult')
    ? opts.profile.mode : null;
  const nowTs = opts.now === undefined || opts.now === null
    ? null
    : (typeof opts.now === 'number' ? opts.now : Date.parse(opts.now));
  const referenceTs = Number.isFinite(nowTs) ? nowTs : null;

  /* --- Tri de la population analysée ------------------------------ */
  const included = [];
  const excluded = { training: 0, dualTask: 0, nonverbal: 0, invalid: 0 };
  for (const entry of entries) {
    if (!isPlainObject(entry)) { excluded.invalid += 1; continue; }
    if (entry.kind === 'training' && !includeTraining) {
      excluded.training += 1; continue;
    }
    if (entry.kind === 'dual-task') { excluded.dualTask += 1; continue; }
    if (entry.kind === 'nonverbal') { excluded.nonverbal += 1; continue; }
    included.push(entry);
  }

  /* --- Comptages de base + données manquantes --------------------- */
  const ageCounts = new Map();
  let ageUnknownBracket = 0;
  let ageMissing = 0;
  const modeCounts = { child: 0, adult: 0, unknown: 0 };
  const kinds = new Map();
  const missing = {
    sessionsWithoutAge: 0,
    sessionsWithoutDetails: 0,
    sessionsWithoutPercent: 0,
    sessionsWithoutValidDate: 0,
    sessionsWithFutureDate: 0,
    sessionsWithoutTitle: 0,
    sessionsWithoutTestId: 0,
    sessionsWithoutKind: 0,
    sessionsWithoutMode: 0,
    sessionsWithoutDuration: 0,
    sessionsWithoutDomainBreakdown: 0,
    detailsWithoutQuestionId: 0,
    detailsWithoutResponseTime: 0,
    detailsWithoutAnswer: 0,
    detailsWithoutDomain: 0,
    detailsWithoutCorrectFlag: 0,
  };
  let questionsObserved = 0;   // détails notés présents
  let questionsDeclared = 0;   // somme des total enregistrés valides
  let sessionsWithDeclaredTotal = 0;
  let answersCorrect = 0;
  const uniqueQuestionIds = new Set();
  const timestamps = [];
  const pseudonyms = new Set();
  let sessionsWithPseudonym = 0;
  const percents = [];
  const percentSources = { enregistre: 0, 'recalcule-total': 0, 'recalcule-details': 0 };
  const domainAgg = new Map(DOMAINS.map((d) => [d.id, {
    id: d.id, name: d.name, presented: 0, correct: 0, sessions: new Set(),
  }]));
  let detailsUnknownDomain = 0;

  included.forEach((entry, entryIndex) => {
    const bracket = nonEmptyString(entry.ageBracket);
    if (!bracket) { ageMissing += 1; missing.sessionsWithoutAge += 1; }
    else if (KNOWN_AGE_SET.has(bracket)) {
      ageCounts.set(bracket, (ageCounts.get(bracket) || 0) + 1);
    } else ageUnknownBracket += 1;

    if (entry.mode === 'child' || entry.mode === 'adult') {
      modeCounts[entry.mode] += 1;
    } else { modeCounts.unknown += 1; missing.sessionsWithoutMode += 1; }

    const kind = nonEmptyString(entry.kind);
    if (kind) kinds.set(kind, (kinds.get(kind) || 0) + 1);
    else missing.sessionsWithoutKind += 1;
    if (!nonEmptyString(entry.title)) missing.sessionsWithoutTitle += 1;
    if (!nonEmptyString(entry.testId)) missing.sessionsWithoutTestId += 1;
    if (finiteOrNull(entry.durationMs) === null
      && finiteOrNull(entry.totalMs) === null) {
      missing.sessionsWithoutDuration += 1;
    }
    if (!isPlainObject(entry.byDomain)
      || Object.keys(entry.byDomain).length === 0) {
      missing.sessionsWithoutDomainBreakdown += 1;
    }

    const t = validTimestamp(entry);
    if (t === null) missing.sessionsWithoutValidDate += 1;
    else {
      timestamps.push(t);
      if (referenceTs !== null && t > referenceTs) {
        missing.sessionsWithFutureDate += 1;
      }
    }

    const pseudonym = [entry.participantPseudonym, entry.participant,
      entry.pseudonym].find((v) => nonEmptyString(v));
    if (pseudonym) { sessionsWithPseudonym += 1; pseudonyms.add(pseudonym.trim()); }

    const total = finiteOrNull(entry.total);
    if (total !== null && total >= 0) {
      questionsDeclared += total;
      sessionsWithDeclaredTotal += 1;
    }

    const pct = sessionPercent(entry);
    if (pct === null) missing.sessionsWithoutPercent += 1;
    else { percents.push(pct.value); percentSources[pct.source] += 1; }

    const details = scoredDetails(entry);
    if (!details.length) missing.sessionsWithoutDetails += 1;
    for (const detail of details) {
      questionsObserved += 1;
      if (detail.correct === true) answersCorrect += 1;
      if (typeof detail.correct !== 'boolean') {
        missing.detailsWithoutCorrectFlag += 1;
      }
      if (nonEmptyString(detail.questionId)) {
        uniqueQuestionIds.add(detail.questionId.trim());
      } else missing.detailsWithoutQuestionId += 1;
      const ms = finiteOrNull(detail.responseMs);
      if (ms === null || ms < 0) missing.detailsWithoutResponseTime += 1;
      const given = typeof detail.given === 'string' ? detail.given.trim() : '';
      if (given === '' || given === 'Sans réponse') {
        missing.detailsWithoutAnswer += 1;
      }
      if (DOMAIN_IDS.has(detail.domain)) {
        const agg = domainAgg.get(detail.domain);
        agg.presented += 1;
        if (detail.correct === true) agg.correct += 1;
        agg.sessions.add(entryIndex);
      } else {
        detailsUnknownDomain += 1;
        missing.detailsWithoutDomain += 1;
      }
    }
  });

  const sessions = included.length;
  const rate = (count, denominator) => (denominator > 0
    ? roundTo(count / denominator, 4) : null);
  const missingRow = (id, label, count, denominator) => ({
    id, label, count, denominator, rate: rate(count, denominator),
  });

  const sample = {
    available: sessions > 0,
    reason: sessions > 0 ? null
      : 'Aucune session d’évaluation dans l’historique fourni : ' +
        'tous les indicateurs de cet appareil sont non calculables.',
    sessionsTotal: entries.length,
    sessionsIncluded: sessions,
    sessionsExcluded: { ...excluded },
    includeTraining,
    kinds: [...kinds.entries()]
      .map(([kind, count]) => ({ kind, sessions: count }))
      .sort((a, b) => b.sessions - a.sessions || a.kind.localeCompare(b.kind)),
    questionsObserved,
    questionsDeclared,
    sessionsWithDeclaredTotal,
    answersCorrect,
    overallSuccessRate: rate(answersCorrect, questionsObserved),
    uniqueQuestions: uniqueQuestionIds.size,
    period: timestamps.length ? {
      fromMonth: monthOfTimestamp(Math.min(...timestamps)),
      toMonth: monthOfTimestamp(Math.max(...timestamps)),
      sessionsWithValidDate: timestamps.length,
    } : null,
    /* Sessions ≠ participants : sans identifiant participant sur
       toutes les sessions, le nombre de personnes est inconnu et
       n'est jamais déduit. Seuls des compteurs sont exposés, aucun
       pseudonyme n'est reproduit. */
    participants: {
      available: sessions > 0 && sessionsWithPseudonym === sessions,
      knownDistinct: pseudonyms.size,
      sessionsWithPseudonym,
      sessionsWithoutPseudonym: sessions - sessionsWithPseudonym,
      reason: sessions > 0 && sessionsWithPseudonym === sessions ? null
        : 'Nombre de participants non calculable : toutes les sessions ' +
          'ne portent pas d’identifiant participant (pseudonyme ' +
          'examinateur). Des sessions répétées d’une même personne ne ' +
          'valent pas un échantillon de personnes distinctes.',
    },
    label: 'Échantillon local volontaire, non représentatif : ' +
      'souvent une seule personne, avec effet d’apprentissage entre ' +
      'passations. Ce n’est pas une population normative.',
  };

  /* --- Répartition par tranche d'âge (entrées uniquement) --------- */
  const ageKnown = [...ageCounts.values()].reduce((s, n) => s + n, 0);
  const age = {
    available: ageKnown > 0,
    reason: ageKnown > 0 ? null
      : 'Non calculable : aucune session incluse ne porte de tranche ' +
        'd’âge reconnue. La tranche du profil actuel n’est pas ' +
        'réappliquée aux sessions passées.',
    distribution: KNOWN_AGE_BRACKETS
      .filter((bracket) => ageCounts.has(bracket))
      .map((bracket) => ({
        ageBracket: bracket,
        sessions: ageCounts.get(bracket),
        rate: rate(ageCounts.get(bracket), sessions),
      })),
    sessionsWithKnownBracket: ageKnown,
    sessionsWithUnknownBracket: ageUnknownBracket,
    sessionsWithoutBracket: ageMissing,
    modes: { ...modeCounts },
  };

  const missingData = {
    available: sessions > 0,
    reason: sessions > 0 ? null
      : 'Aucune session incluse : rien à auditer.',
    rows: [
      missingRow('sans-age', 'Sessions sans tranche d’âge',
        missing.sessionsWithoutAge, sessions),
      missingRow('sans-details', 'Sessions sans détail de réponses',
        missing.sessionsWithoutDetails, sessions),
      missingRow('sans-score', 'Sessions sans % de réussite calculable',
        missing.sessionsWithoutPercent, sessions),
      missingRow('sans-date', 'Sessions sans date exploitable',
        missing.sessionsWithoutValidDate, sessions),
      ...(referenceTs !== null
        ? [missingRow('date-future', 'Sessions datées dans le futur',
          missing.sessionsWithFutureDate, sessions)]
        : []),
      missingRow('sans-titre', 'Sessions sans titre',
        missing.sessionsWithoutTitle, sessions),
      missingRow('sans-test-id', 'Sessions sans identifiant de test',
        missing.sessionsWithoutTestId, sessions),
      missingRow('sans-type', 'Sessions sans type (kind)',
        missing.sessionsWithoutKind, sessions),
      missingRow('sans-mode', 'Sessions sans parcours enfant/adulte',
        missing.sessionsWithoutMode, sessions),
      missingRow('sans-duree', 'Sessions sans durée enregistrée',
        missing.sessionsWithoutDuration, sessions),
      missingRow('sans-domaines', 'Sessions sans répartition par domaine',
        missing.sessionsWithoutDomainBreakdown, sessions),
      missingRow('detail-sans-id', 'Réponses sans identifiant d’exercice',
        missing.detailsWithoutQuestionId, questionsObserved),
      missingRow('detail-sans-temps', 'Réponses sans temps de réponse',
        missing.detailsWithoutResponseTime, questionsObserved),
      missingRow('detail-sans-reponse', 'Réponses absentes ou « Sans réponse »',
        missing.detailsWithoutAnswer, questionsObserved),
      missingRow('detail-sans-domaine', 'Réponses sans domaine reconnu',
        missing.detailsWithoutDomain, questionsObserved),
      missingRow('detail-sans-correct', 'Réponses sans indicateur correct/incorrect',
        missing.detailsWithoutCorrectFlag, questionsObserved),
    ],
  };

  /* --- Distribution des scores (% de réussite par session) -------- */
  const scoreSummary = summarizeValues(percents,
    'Non calculable : aucune session incluse n’a de % de réussite ' +
    'enregistré ni recalculable depuis ses compteurs ou ses détails.');
  const histogram = Array.from({ length: 10 }, (_, i) => {
    const min = i * 10;
    const max = i === 9 ? 100 : min + 9;
    const count = percents.filter((p) => (i === 9
      ? p >= 90 && p <= 100
      : p >= min && p < min + 10)).length;
    return {
      label: `${min}-${max}`, min, max, count,
      rate: rate(count, percents.length),
    };
  });
  const scores = {
    ...scoreSummary,
    unit: '% de réussite par session',
    histogram,
    sources: { ...percentSources },
    label: 'Distribution observée des % de réussite des sessions ' +
      'incluses, tous tests et difficultés confondus. Ce n’est ni une ' +
      'distribution normative, ni un percentile : une session à 80 % ' +
      'ne dit pas où se situe une personne par rapport à une population.',
  };

  /* --- Couverture par domaine (détails uniquement) ----------------- */
  const domains = {
    available: questionsObserved > 0,
    reason: questionsObserved > 0 ? null
      : 'Non calculable : aucun détail de réponse dans les sessions incluses.',
    rows: [...domainAgg.values()].map((agg) => ({
      id: agg.id,
      name: agg.name,
      presented: agg.presented,
      correct: agg.correct,
      successRate: rate(agg.correct, agg.presented),
      sessions: agg.sessions.size,
    })),
    detailsUnknownDomain,
    label: 'Couverture observée par domaine, à partir des seuls ' +
      'détails de réponses. Les domaines ne sont pas des sous-tests ' +
      'étalonnés et leur validité de construit n’est pas établie.',
  };

  /* --- Items : difficulté, discrimination, signalements ----------- */
  let itemStats = [];
  let itemSummary = null;
  let itemError = null;
  try {
    itemStats = computeItemStats(
      included,
      isPlainObject(opts.usage) ? opts.usage : {},
      isPlainObject(opts.itemStatsOptions) ? opts.itemStatsOptions : {},
    );
    itemSummary = summarizeItemStats(itemStats);
  } catch (err) {
    itemError = err && err.message ? String(err.message) : 'erreur inconnue';
  }
  let itemAnalysisSummary = null;
  try {
    itemAnalysisSummary = itemAnalysis(included).summary;
  } catch { itemAnalysisSummary = null; }

  const itemsWithEnough = itemStats
    .filter((s) => (s.presented || 0) >= MIN_PRESENTATIONS);
  const successRates = itemsWithEnough
    .map((s) => finiteOrNull(s.successRate)).filter((v) => v !== null);
  const difficulties = itemsWithEnough
    .map((s) => finiteOrNull(s.observedDifficulty)).filter((v) => v !== null);
  const discriminations = itemStats
    .map((s) => finiteOrNull(s.discrimination)).filter((v) => v !== null);
  const items = {
    available: itemStats.length > 0,
    reason: itemStats.length > 0 ? null
      : (itemError
        ? `Non calculable : l’analyse d’items a échoué (${itemError}).`
        : 'Non calculable : aucun exercice identifiable dans les ' +
          'détails des sessions incluses.'),
    itemsAnalyzed: itemStats.length,
    itemsWithMinPresentations: itemsWithEnough.length,
    minPresentations: MIN_PRESENTATIONS,
    minDiscriminationN: MIN_N_DISCRIMINATION,
    flaggedItems: itemSummary ? itemSummary.flaggedItems : null,
    insufficientItems: itemSummary ? itemSummary.insufficientItems : null,
    totalPresented: itemSummary ? itemSummary.totalPresented : null,
    totalAnswered: itemSummary ? itemSummary.totalAnswered : null,
    totalCorrect: itemSummary ? itemSummary.totalCorrect : null,
    overallSuccessRate: itemSummary ? itemSummary.overallSuccessRate : null,
    difficulty: {
      ...summarizeValues(difficulties,
        `Non calculable : aucun exercice n’atteint ${MIN_PRESENTATIONS} ` +
        'présentations, seuil minimal avant de résumer une difficulté observée.'),
      successRate: summarizeValues(successRates,
        `Non calculable : aucun exercice n’atteint ${MIN_PRESENTATIONS} présentations.`),
      label: 'Difficulté observée = 1 − taux de réussite local, ' +
        `résumée sur les exercices présentés au moins ${MIN_PRESENTATIONS} fois. ` +
        'Valeur descriptive locale, non calibrée.',
    },
    discrimination: {
      ...summarizeValues(discriminations,
        `Non calculable : aucun exercice n’a de discrimination calculable ` +
        `(il faut au moins ${MIN_N_DISCRIMINATION} paires exploitables et ` +
        'une variance non nulle, voir js/item-stats.js).'),
      itemsCalculable: discriminations.length,
      label: 'Corrélation point-bisériale entre la réussite à ' +
        'l’exercice et le score du reste de la session, quand elle est ' +
        'calculable. Descriptive locale, non validée.',
    },
    byFlag: itemSummary
      ? Object.entries(itemSummary.byFlag)
        .filter(([id, f]) => id !== 'effectif-insuffisant' && f.count > 0)
        .map(([id, f]) => ({
          id,
          label: FLAG_DEFINITIONS[id] ? FLAG_DEFINITIONS[id].label : id,
          severity: FLAG_DEFINITIONS[id] ? FLAG_DEFINITIONS[id].severity : null,
          count: f.count,
        }))
        .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
      : [],
    byDomain: itemSummary
      ? Object.entries(itemSummary.byDomain).map(([domain, d]) => ({
        domain,
        name: DOMAIN_NAMES[domain] || domain,
        items: d.items,
        presented: d.presented,
        correct: d.correct,
        successRate: d.successRate,
      })).sort((a, b) => b.presented - a.presented)
      : [],
    crossCheck: itemAnalysisSummary ? {
      totalResponses: itemAnalysisSummary.totalResponses,
      uniqueQuestions: itemAnalysisSummary.uniqueQuestions,
      ignoredDetails: itemAnalysisSummary.ignoredDetails,
    } : null,
    disclaimer: ITEM_STATS_DISCLAIMER,
  };

  /* --- Fidélité + cohérence interne (même source, pas deux preuves) */
  let reliabilityRaw = null;
  try {
    reliabilityRaw = reliabilityEstimate(included);
  } catch { reliabilityRaw = null; }
  const reliabilityValue = reliabilityRaw
    ? finiteOrNull(reliabilityRaw.estimate)
      ?? finiteOrNull(reliabilityRaw.spearmanBrown)
    : null;
  const reliabilityAvailable = Boolean(reliabilityRaw
    && reliabilityRaw.available === true && reliabilityValue !== null);
  const reliabilityReason = reliabilityAvailable ? null
    : (reliabilityRaw && reliabilityRaw.reason
      ? reliabilityRaw.reason
      : 'Non calculable : estimation de fidélité indisponible sur cet historique.');
  const reliability = {
    available: reliabilityAvailable,
    reason: reliabilityReason,
    value: reliabilityAvailable ? reliabilityValue : null,
    correlation: reliabilityAvailable
      ? finiteOrNull(reliabilityRaw.correlation) : null,
    sessions: reliabilityRaw ? reliabilityRaw.sessions : null,
    method: reliabilityRaw ? reliabilityRaw.method
      : 'split-half (items pairs/impairs) + correction de Spearman-Brown, descriptif local',
    interpretation: reliabilityAvailable
      ? (reliabilityRaw.interpretation || null) : null,
    label: 'Fidélité descriptive non validée : estimation locale ' +
      'indicative, jamais une fidélité psychométrique validée. Elle ne ' +
      'doit servir ni à un intervalle de confiance ni à une décision.',
    disclaimer: reliabilityRaw ? reliabilityRaw.disclaimer : null,
  };
  const internalConsistency = {
    available: reliabilityAvailable,
    reason: reliabilityReason,
    value: reliabilityAvailable ? reliabilityValue : null,
    method: reliability.method,
    /* Aucune fonction existante ne calcule un alpha de Cronbach (les
       sessions locales ne partagent ni les mêmes items ni un plan
       d’administration commun) : il reste non calculable plutôt
       qu’estimé en silence. */
    cronbachAlpha: null,
    cronbachAlphaReason:
      'Non calculable : aucune fonction existante ne fournit d’alpha ' +
      'de Cronbach, et les sessions locales (items, difficultés et ' +
      'conditions variables) ne forment pas la matrice items × ' +
      'participants qu’un tel coefficient exige.',
    label: 'Cohérence interne descriptive non validée, issue de la ' +
      'même estimation split-half que la fidélité ci-dessus : ce ' +
      'n’est pas une seconde preuve indépendante.',
  };

  /* --- Distracteurs, groupes, biais/DIF ---------------------------- */
  const distractorBasis = { optionsConnues: 0, reponsesObservees: 0 };
  for (const s of itemStats) {
    if (s.distractors && s.distractors.available) {
      if (s.distractors.basis === 'options-connues') {
        distractorBasis.optionsConnues += 1;
      } else distractorBasis.reponsesObservees += 1;
    }
  }
  const distractorItems = itemSummary ? itemSummary.distractorAnalysisItems : 0;
  const distractors = {
    available: distractorItems > 0,
    status: distractorItems > 0 ? DESCRIPTIVE_LABEL : INFRA_READY_LABEL,
    reason: distractorItems > 0 ? null
      : 'Non calculable : aucun exercice analysable pour les distracteurs ' +
        'dans les sessions incluses.',
    itemsAnalyzed: distractorItems,
    itemsWithKnownOptions: distractorBasis.optionsConnues,
    itemsObservedAnswersOnly: distractorBasis.reponsesObservees,
    neverChosenItems: itemSummary ? itemSummary.neverChosenItems : null,
    tooAttractiveItems: itemSummary ? itemSummary.tooAttractiveItems : null,
    label: '« Jamais choisi » n’est connu que si la liste des choix ' +
      'proposés est enregistrée ; sinon seuls les choix observés sont ' +
      'analysés et l’inconnu reste inconnu.',
  };

  const ageComparisonItems = itemSummary ? itemSummary.ageComparisonItems : 0;
  const groups = {
    available: ageComparisonItems > 0,
    status: ageComparisonItems > 0 ? DESCRIPTIVE_LABEL : INFRA_READY_LABEL,
    reason: ageComparisonItems > 0 ? null
      : `Non calculable : aucun exercice n’atteint ${MIN_N_AGE_GROUP} ` +
        'présentations dans chaque groupe enfant et adulte, seuil ' +
        'minimal de comparaison (js/item-stats.js).',
    sessionsByMode: { ...modeCounts },
    itemsCompared: ageComparisonItems,
    minPerGroup: MIN_N_AGE_GROUP,
    label: 'Comparaison enfant/adulte descriptive et locale, sur ' +
      'échantillon non représentatif : un écart observé n’est pas un ' +
      'effet d’âge démontré.',
  };

  const difItems = itemSummary ? itemSummary.difComputedItems : 0;
  const bias = {
    available: difItems > 0,
    status: difItems > 0 ? DESCRIPTIVE_LABEL : INFRA_READY_LABEL,
    reason: difItems > 0 ? null
      : `Non calculable : aucun exercice n’atteint ${MIN_N_DIF_GROUP} ` +
        'présentations dans chaque groupe enfant et adulte, seuil ' +
        'minimal du DIF (fonctionnement différentiel des items).',
    difItemsComputed: difItems,
    difSignalItems: itemSummary ? itemSummary.difSignalItems : null,
    minPerGroup: MIN_N_DIF_GROUP,
    unmeasuredDimensions: [
      'langue de passation et adaptation linguistique',
      'scolarité et familiarité avec les tests',
      'région et contexte socio-économique',
      'sexe/genre',
      'accessibilité et conditions matérielles de passation',
    ],
    label: 'Un signal DIF éventuel est une piste de relecture, pas ' +
      'une preuve de biais. Les autres dimensions de biais ne sont ' +
      'pas enregistrées : elles restent non calculables et ne doivent ' +
      'être collectées que dans un protocole consenti et documenté.',
  };

  /* --- Test-retest : paires identifiables seulement ----------------- */
  const retestGroups = new Map();
  let sessionsNotIdentifiable = 0;
  for (const entry of included) {
    const testId = nonEmptyString(entry.testId);
    const title = nonEmptyString(entry.title);
    const mode = entry.mode === 'child' || entry.mode === 'adult'
      ? entry.mode : 'inconnu';
    let key = null;
    let label = null;
    if (testId) { key = `id:${testId}|${mode}`; label = title || testId; }
    else if (title && title.toLowerCase() !== 'évaluation') {
      key = `titre:${title.toLowerCase()}|${mode}`;
      label = title;
    }
    if (!key) { sessionsNotIdentifiable += 1; continue; }
    if (!retestGroups.has(key)) retestGroups.set(key, { label, mode, entries: [] });
    retestGroups.get(key).entries.push(entry);
  }
  const retestPairs = [];
  const retestIntervalsDays = [];
  let repeatedTests = 0;
  for (const group of retestGroups.values()) {
    if (group.entries.length < 2) continue;
    repeatedTests += 1;
    const dated = group.entries
      .map((entry) => ({
        t: validTimestamp(entry),
        pct: sessionPercent(entry),
      }))
      .filter((x) => x.t !== null && x.pct !== null)
      .sort((a, b) => a.t - b.t);
    for (let i = 1; i < dated.length; i++) {
      if (dated[i].t === dated[i - 1].t) continue;
      retestPairs.push([dated[i - 1].pct.value, dated[i].pct.value]);
      retestIntervalsDays.push((dated[i].t - dated[i - 1].t) / 86400000);
    }
  }
  const retestCorrelation = retestPairs.length >= MIN_TEST_RETEST_PAIRS
    ? pearson(retestPairs) : null;
  const testRetest = {
    available: retestCorrelation !== null,
    status: retestCorrelation !== null ? DESCRIPTIVE_LABEL : INFRA_READY_LABEL,
    reason: retestCorrelation !== null ? null
      : `Non calculable : ${retestPairs.length} paire(s) consécutive(s) ` +
        `identifiable(s) avec dates et scores exploitables ` +
        `(${MIN_TEST_RETEST_PAIRS} minimum pour une corrélation lisible), ` +
        'ou variance nulle entre première et seconde passation.',
    repeatedTests,
    pairs: retestPairs.length,
    minPairs: MIN_TEST_RETEST_PAIRS,
    sessionsNotIdentifiable,
    correlation: retestCorrelation === null
      ? null : roundTo(retestCorrelation, 4),
    medianIntervalDays: retestIntervalsDays.length
      ? roundTo(median([...retestIntervalsDays].sort((a, b) => a - b)), 1)
      : null,
    label: 'Paires repérées par identifiant de test (sinon titre exact ' +
      'non générique) et même parcours. L’identité de la personne ' +
      'n’étant pas vérifiée et les formes n’étant pas garanties ' +
      'parallèles, ce ne sont pas de vraies paires test-retest ' +
      'validées : mémorisation et apprentissage peuvent gonfler ou ' +
      'masquer la stabilité.',
  };

  /* --- Statut de validation par test observé ----------------------- */
  const testAgg = new Map();
  for (const entry of included) {
    const testId = nonEmptyString(entry.testId);
    const title = nonEmptyString(entry.title);
    const kind = nonEmptyString(entry.kind) || 'type inconnu';
    const key = testId ? `id:${testId}` : `titre:${(title || '').toLowerCase()}|${kind}`;
    if (!testAgg.has(key)) {
      testAgg.set(key, {
        testId: testId || null,
        label: title || testId || '(test non identifié)',
        kinds: new Set(),
        sessions: 0,
        questionsObserved: 0,
        percents: [],
      });
    }
    const agg = testAgg.get(key);
    if (title && agg.label === agg.testId) agg.label = title;
    agg.kinds.add(kind);
    agg.sessions += 1;
    agg.questionsObserved += scoredDetails(entry).length;
    const pct = sessionPercent(entry);
    if (pct !== null) agg.percents.push(pct.value);
  }
  const tests = {
    available: testAgg.size > 0,
    reason: testAgg.size > 0 ? null
      : 'Aucun test observé dans les sessions incluses ; le statut ' +
        'général reste expérimental et non validé.',
    status: VALIDATION_STATUS_LABEL,
    rows: [...testAgg.values()]
      .map((agg) => ({
        testId: agg.testId,
        label: agg.label,
        kinds: [...agg.kinds].sort(),
        sessions: agg.sessions,
        questionsObserved: agg.questionsObserved,
        medianPercent: agg.percents.length
          ? roundTo(median([...agg.percents].sort((a, b) => a - b)), 1)
          : null,
        validationStatus: VALIDATION_STATUS_LABEL,
      }))
      .sort((a, b) => b.sessions - a.sessions
        || a.label.localeCompare(b.label)),
    label: 'Chaque test observé est expérimental et non validé, ' +
      'quel que soit son nombre de passations locales : répéter un ' +
      'test sur un appareil ne le valide pas.',
  };

  /* --- Normes ------------------------------------------------------- */
  const calibration = isPlainObject(opts.calibration) ? opts.calibration : null;
  const normStatus = isPlainObject(opts.normStatus) ? opts.normStatus : null;
  const norms = {
    /* Fait permanent de NOETIQ à ce jour, indépendant de toute table
       importée par l'utilisateur. */
    integratedValidated: false,
    statusLabel: 'Aucune norme validée intégrée',
    calibrationChecked: calibration !== null,
    normsImported: calibration ? calibration.normsImported === true : null,
    importedStatus: calibration ? (calibration.status || null) : null,
    standardizedAvailable: calibration
      ? calibration.standardizedAvailable === true : false,
    calibrationMessage: calibration && typeof calibration.message === 'string'
      ? calibration.message
      : 'Statut des normes importées non vérifié dans ce calcul pur ' +
        '(la vue l’injecte depuis js/psychometrics.js). Dans tous les ' +
        'cas, NOETIQ n’intègre aucune norme validée.',
    normStatusTitle: normStatus && typeof normStatus.title === 'string'
      ? normStatus.title : null,
    normStatusDescription: normStatus
      && typeof normStatus.description === 'string'
      ? normStatus.description : null,
    observedVsValidated: normStatus
      && typeof normStatus.observedVsValidated === 'string'
      ? normStatus.observedVsValidated
      : 'Observé n’est pas validé : des résultats observés sur cet ' +
        'appareil ne valident ni les exercices ni une norme.',
    volunteerWarning:
      'Un échantillon volontaire (utilisateurs de l’application, ' +
      'passations locales répétées) n’est pas une population ' +
      'normative : il ne peut produire ni percentile, ni score ' +
      'standard, ni seuil d’interprétation, même avec beaucoup de sessions.',
    futureArchitecture: [
      'Définir la population cible avant toute collecte : publics ' +
        'francophones et caribéens visés (à commencer par Haïti), ' +
        'tranches d’âge, scolarité, régions et langues de passation. ' +
        'Une adaptation en créole haïtien serait une version distincte ' +
        'à valider séparément, pas une simple traduction.',
      'Écrire et pré-enregistrer le protocole : plan d’échantillonnage ' +
        'stratifié et représentatif, tailles par tranche justifiées ' +
        'par la précision visée (aucune taille n’est fixée ici), ' +
        'conditions standardisées de passation, critères d’inclusion ' +
        'et d’exclusion, plan d’analyse.',
      'Recueillir un consentement éclairé (et, pour les enfants, ' +
        'celui du représentant légal avec assentiment adapté), avec ' +
        'avis éthique indépendant et minimisation des données.',
      'Analyser les items sur l’échantillon de référence : difficulté, ' +
        'discrimination, distracteurs, DIF entre groupes, puis ' +
        'réviser ou retirer les exercices problématiques avant étalonnage.',
      'Mesurer la fidélité dans le protocole : cohérence interne sur ' +
        'matrice items × participants, test-retest à intervalle défini, ' +
        'formes parallèles démontrées équivalentes.',
      'Étudier la validité : structure interne des domaines, liens ' +
        'avec des mesures externes pertinentes, conséquences des ' +
        'interprétations proposées — sans jamais présenter l’indice ' +
        'comme un QI clinique.',
      'Publier la méthode, la version des normes, leur population de ' +
        'référence et leur date ; prévoir un réétalonnage périodique. ' +
        'Seules des normes au statut « Validé selon un protocole ' +
        'documenté » autoriseraient score standard et percentile.',
    ],
  };

  /* --- Éthique, consentement, mode enfant -------------------------- */
  const ethics = {
    noDataSent:
      'Cette page ne collecte rien et n’envoie rien : elle lit ' +
      'l’historique déjà présent sur cet appareil et affiche des ' +
      'agrégats locaux.',
    pilotExport:
      'La seule voie de partage prévue est l’export pilote anonymisé ' +
      'de « Gestion des données » : consentement explicite, ni ' +
      'pseudonyme, ni observation, ni date exacte (mois seulement), ' +
      'et c’est la personne qui télécharge puis décide de transmettre.',
    pilotExportRoute: '#/donnees',
    privacyRoute: '#/confidentialite',
    childProtection:
      'Mode enfant protégé : compte et synchronisation sont réservés ' +
      'aux adultes, aucune donnée supplémentaire n’est demandée aux ' +
      'enfants pour ce tableau de bord, et tout export concernant un ' +
      'enfant suppose le consentement de son représentant légal.',
    currentProfileMode: profileMode,
    childSessions: modeCounts.child,
    adultSessions: modeCounts.adult,
  };

  const warnings = [
    SCIENTIFIC_DASHBOARD_DISCLAIMER,
    sample.label,
    norms.volunteerWarning,
    PSYCHOMETRICS_DISCLAIMER,
  ];

  return {
    disclaimer: SCIENTIFIC_DASHBOARD_DISCLAIMER,
    validationStatus: VALIDATION_STATUS_LABEL,
    sample,
    age,
    missing: missingData,
    scores,
    domains,
    items,
    reliability,
    internalConsistency,
    distractors,
    groups,
    bias,
    testRetest,
    tests,
    norms,
    ethics,
    warnings,
  };
}

/* ------------------------------------------------------------------ */
/* Rendu HTML (pur)                                                    */
/* ------------------------------------------------------------------ */

function fmtInt(v) {
  return v === null || v === undefined ? NOT_COMPUTABLE : String(v);
}

function fmtDecimal(v, digits = 1) {
  if (v === null || v === undefined || !Number.isFinite(v)) return NOT_COMPUTABLE;
  return v.toFixed(digits).replace('.', ',');
}

/* Taux 0-1 -> « 62,5 % ». */
function fmtRate(rate) {
  return rate === null || rate === undefined
    ? NOT_COMPUTABLE : `${fmtDecimal(rate * 100, 1)} %`;
}

/* Valeur déjà en % (0-100). */
function fmtPercentValue(v) {
  return v === null || v === undefined
    ? NOT_COMPUTABLE : `${fmtDecimal(v, 1)} %`;
}

function notComputableHTML(reason) {
  return `<p><span class="badge warn">${NOT_COMPUTABLE}</span> ` +
    `${esc(reason || '')}</p>`;
}

function statusBadge(available, availableLabel) {
  return available
    ? `<span class="badge">${esc(availableLabel || DESCRIPTIVE_LABEL)}</span>`
    : `<span class="badge warn">${esc(INFRA_READY_LABEL)}</span>`;
}

function overviewHTML(d) {
  const s = d.sample;
  const rows = [
    ['Statut de validation', d.validationStatus],
    ['Sessions incluses', fmtInt(s.sessionsIncluded)],
    ['Questions observées (détails)', fmtInt(s.questionsObserved)],
    ['Exercices distincts observés', fmtInt(s.uniqueQuestions)],
    ['Items analysés / signalés',
      d.items.available
        ? `${d.items.itemsAnalyzed} / ${fmtInt(d.items.flaggedItems)}`
        : NOT_COMPUTABLE],
    ['Fidélité descriptive',
      d.reliability.available
        ? `${fmtDecimal(d.reliability.value, 2)} (non validée)`
        : NOT_COMPUTABLE],
    ['Normes', d.norms.statusLabel],
    ['Participants distincts',
      s.participants.available
        ? fmtInt(s.participants.knownDistinct) : NOT_COMPUTABLE],
  ];
  return `
  <section class="card">
    <h2>Vue d’ensemble</h2>
    <div class="notice"><strong>${esc(d.validationStatus)}.</strong>
      ${esc(d.disclaimer)}</div>
    <div class="table-wrap"><table>
      <tbody>${rows.map(([label, value]) => `
        <tr><th scope="row">${esc(label)}</th><td>${esc(value)}</td></tr>`).join('')}
      </tbody>
    </table></div>
    ${s.available ? '' : notComputableHTML(s.reason)}
    <p class="muted">${esc(s.label)}</p>
    <p class="muted">${esc(d.ethics.noDataSent)}
      Export pilote anonymisé et consenti :
      <a href="${esc(d.ethics.pilotExportRoute)}">Gestion des données</a> ·
      <a href="${esc(d.ethics.privacyRoute)}">Confidentialité</a>.</p>
  </section>`;
}

function sampleHTML(d) {
  const s = d.sample;
  const excluded = s.sessionsExcluded;
  const ageRows = d.age.available
    ? d.age.distribution.map((row) => `
        <tr><td>${esc(row.ageBracket)}</td><td>${row.sessions}</td>
        <td>${esc(fmtRate(row.rate))}</td></tr>`).join('')
    : '';
  return `
  <section class="card">
    <h2>Échantillon local</h2>
    <ul class="data-list">
      <li>Sessions dans l’historique fourni : <strong>${s.sessionsTotal}</strong> ;
        incluses dans l’analyse : <strong>${s.sessionsIncluded}</strong>
        ${s.includeTraining ? '(entraînement inclus à la demande)' : '(évaluations seulement)'}.</li>
      <li>Exclues : entraînement ${excluded.training}, double tâche
        ${excluded.dualTask}, non verbal ${excluded.nonverbal},
        entrées invalides ${excluded.invalid}.</li>
      <li>Questions observées dans les détails :
        <strong>${s.questionsObserved}</strong> (réussite globale
        ${esc(fmtRate(s.overallSuccessRate))}) ; questions déclarées par
        les totaux de session : ${s.questionsDeclared} sur
        ${s.sessionsWithDeclaredTotal} session(s).</li>
      <li>Période couverte (mois) : ${s.period
        ? `${esc(s.period.fromMonth)} → ${esc(s.period.toMonth)} ` +
          `(${s.period.sessionsWithValidDate} session(s) datée(s))`
        : NOT_COMPUTABLE}.</li>
      <li>Parcours : enfant ${d.age.modes.child}, adulte
        ${d.age.modes.adult}, inconnu ${d.age.modes.unknown}.</li>
      <li>Types de session : ${s.kinds.length
        ? s.kinds.map((k) => `${esc(k.kind)} (${k.sessions})`).join(', ')
        : NOT_COMPUTABLE}.</li>
      <li>Participants distincts : ${s.participants.available
        ? `<strong>${s.participants.knownDistinct}</strong>`
        : `<strong>${NOT_COMPUTABLE}</strong> — ${esc(s.participants.reason)}`}</li>
    </ul>
    <h3>Répartition par tranche d’âge</h3>
    ${d.age.available ? `
    <div class="table-wrap"><table>
      <thead><tr><th>Tranche d’âge (enregistrée dans la session)</th>
      <th>Sessions</th><th>Part des sessions incluses</th></tr></thead>
      <tbody>${ageRows}</tbody>
    </table></div>` : notComputableHTML(d.age.reason)}
    <p class="muted">Sessions avec tranche reconnue :
      ${d.age.sessionsWithKnownBracket} ; tranche non reconnue :
      ${d.age.sessionsWithUnknownBracket} ; sans tranche :
      ${d.age.sessionsWithoutBracket}. La tranche du profil actuel
      n’est jamais réappliquée aux sessions passées.</p>
    <h3>Données manquantes (compteurs réels)</h3>
    ${d.missing.available ? `
    <div class="table-wrap"><table>
      <thead><tr><th>Manque</th><th>Effectif</th><th>Dénominateur</th><th>Part</th></tr></thead>
      <tbody>${d.missing.rows.map((row) => `
        <tr><td>${esc(row.label)}</td><td>${row.count}</td>
        <td>${row.denominator}</td><td>${esc(fmtRate(row.rate))}</td></tr>`).join('')}
      </tbody>
    </table></div>` : notComputableHTML(d.missing.reason)}
    <h3>Couverture par domaine</h3>
    ${d.domains.available ? `
    <div class="table-wrap"><table>
      <thead><tr><th>Domaine</th><th>Présentations</th><th>Réussites</th>
      <th>Taux observé</th><th>Sessions</th></tr></thead>
      <tbody>${d.domains.rows.map((row) => `
        <tr><td>${esc(row.name)}</td><td>${row.presented}</td>
        <td>${row.correct}</td><td>${esc(fmtRate(row.successRate))}</td>
        <td>${row.sessions}</td></tr>`).join('')}
      </tbody>
    </table></div>
    <p class="muted">Réponses sans domaine reconnu :
      ${d.domains.detailsUnknownDomain}. ${esc(d.domains.label)}</p>`
      : notComputableHTML(d.domains.reason)}
  </section>`;
}

function scoresHTML(d) {
  const sc = d.scores;
  if (!sc.available) {
    return `<section class="card"><h2>Distribution des scores</h2>
      ${notComputableHTML(sc.reason)}
      <p class="muted">${esc(sc.label)}</p></section>`;
  }
  const maxCount = Math.max(...sc.histogram.map((b) => b.count), 1);
  return `
  <section class="card">
    <h2>Distribution des scores</h2>
    <p>${statusBadge(true)} ${esc(sc.unit)}, sur ${sc.n} session(s) :
      minimum <strong>${esc(fmtPercentValue(sc.min))}</strong>,
      médiane <strong>${esc(fmtPercentValue(sc.median))}</strong>,
      maximum <strong>${esc(fmtPercentValue(sc.max))}</strong>,
      moyenne ${esc(fmtPercentValue(sc.mean))}.</p>
    <p class="muted">Sources du % : enregistré
      ${sc.sources.enregistre}, recalculé depuis correct/total
      ${sc.sources['recalcule-total']}, recalculé depuis les détails
      ${sc.sources['recalcule-details']}.</p>
    <div class="table-wrap"><table>
      <thead><tr><th>Tranche de % de réussite</th><th>Sessions</th>
      <th>Part</th><th aria-hidden="true"></th></tr></thead>
      <tbody>${sc.histogram.map((bin) => `
        <tr><td>${esc(bin.label)} %</td><td>${bin.count}</td>
        <td>${esc(fmtRate(bin.rate))}</td>
        <td aria-hidden="true"><span style="display:inline-block;height:10px;` +
          `min-width:${bin.count ? 4 : 0}px;width:${Math.round((bin.count / maxCount) * 120)}px;` +
          `background:currentColor;opacity:.55"></span></td></tr>`).join('')}
      </tbody>
    </table></div>
    <p class="muted">${esc(sc.label)}</p>
  </section>`;
}

function itemsHTML(d) {
  const it = d.items;
  if (!it.available) {
    return `<section class="card"><h2>Analyse des items</h2>
      ${notComputableHTML(it.reason)}
      <p class="muted">${esc(it.disclaimer)}</p></section>`;
  }
  const diff = it.difficulty;
  const disc = it.discrimination;
  return `
  <section class="card">
    <h2>Analyse des items</h2>
    <p>${statusBadge(true)} Exercices analysés :
      <strong>${it.itemsAnalyzed}</strong> ; présentés au moins
      ${it.minPresentations} fois : ${it.itemsWithMinPresentations} ;
      signalés (hors effectif insuffisant) :
      <strong>${fmtInt(it.flaggedItems)}</strong> ; effectif
      insuffisant : ${fmtInt(it.insufficientItems)}.</p>
    <ul class="data-list">
      <li>Présentations ${fmtInt(it.totalPresented)}, réponses
        ${fmtInt(it.totalAnswered)}, réussites ${fmtInt(it.totalCorrect)}
        (taux global ${esc(fmtRate(it.overallSuccessRate))}).</li>
      <li>Difficulté observée (1 − réussite) : ${diff.available
        ? `médiane <strong>${esc(fmtDecimal(diff.median, 2))}</strong> ` +
          `(min ${esc(fmtDecimal(diff.min, 2))}, max ` +
          `${esc(fmtDecimal(diff.max, 2))}, ${diff.n} exercice(s)) ; ` +
          `réussite médiane ${esc(fmtRate(diff.successRate.median))}`
        : `<strong>${NOT_COMPUTABLE}</strong> — ${esc(diff.reason)}`}</li>
      <li>Discrimination : ${disc.available
        ? `médiane <strong>${esc(fmtDecimal(disc.median, 2))}</strong> ` +
          `(min ${esc(fmtDecimal(disc.min, 2))}, max ` +
          `${esc(fmtDecimal(disc.max, 2))}, ${disc.itemsCalculable} ` +
          `exercice(s) calculable(s))`
        : `<strong>${NOT_COMPUTABLE}</strong> — ${esc(disc.reason)}`}</li>
      ${it.crossCheck ? `<li>Contrôle croisé (analyse descriptive) :
        ${it.crossCheck.totalResponses} réponse(s),
        ${it.crossCheck.uniqueQuestions} exercice(s) distinct(s),
        ${it.crossCheck.ignoredDetails} détail(s) sans identifiant ignoré(s).</li>` : ''}
    </ul>
    <p class="muted">${esc(diff.label)} ${esc(disc.label)}</p>
    <h3>Signalements</h3>
    ${it.byFlag.length ? `
    <div class="table-wrap"><table>
      <thead><tr><th>Signalement</th><th>Gravité</th><th>Exercices</th></tr></thead>
      <tbody>${it.byFlag.map((f) => `
        <tr><td>${esc(f.label)}</td><td>${esc(f.severity || '—')}</td>
        <td>${f.count}</td></tr>`).join('')}
      </tbody>
    </table></div>`
      : '<p>Aucun signalement émis sur les exercices analysés ' +
        '(les effectifs insuffisants ne sont pas des signalements).</p>'}
    <h3>Items par domaine</h3>
    ${it.byDomain.length ? `
    <div class="table-wrap"><table>
      <thead><tr><th>Domaine</th><th>Exercices</th><th>Présentations</th>
      <th>Taux observé</th></tr></thead>
      <tbody>${it.byDomain.map((row) => `
        <tr><td>${esc(row.name)}</td><td>${row.items}</td>
        <td>${row.presented}</td><td>${esc(fmtRate(row.successRate))}</td></tr>`).join('')}
      </tbody>
    </table></div>` : `<p>${NOT_COMPUTABLE}</p>`}
    <p class="muted">${esc(it.disclaimer)}
      Détail exercice par exercice :
      <a href="#/statistiques">Statistiques d’items</a>.</p>
  </section>`;
}

function reliabilityHTML(d) {
  const r = d.reliability;
  const ic = d.internalConsistency;
  const dis = d.distractors;
  const g = d.groups;
  const b = d.bias;
  const tr = d.testRetest;
  return `
  <section class="card">
    <h2>Fidélité, cohérence interne, biais, test-retest</h2>
    <h3>Fidélité ${statusBadge(r.available, 'Descriptive — non validée')}</h3>
    ${r.available ? `
    <p>Estimation split-half corrigée (Spearman-Brown) :
      <strong>${esc(fmtDecimal(r.value, 2))}</strong>
      (corrélation des moitiés ${esc(fmtDecimal(r.correlation, 2))},
      ${fmtInt(r.sessions)} session(s)). Méthode : ${esc(r.method)}.</p>
    ${r.interpretation ? `<p class="muted">${esc(r.interpretation)}</p>` : ''}`
      : notComputableHTML(r.reason)}
    <p class="muted">${esc(r.label)}</p>
    <h3>Cohérence interne</h3>
    ${ic.available
      ? `<p>Même estimation split-half descriptive :
          <strong>${esc(fmtDecimal(ic.value, 2))}</strong> (non validée).</p>`
      : notComputableHTML(ic.reason)}
    <p>Alpha de Cronbach : <strong>${NOT_COMPUTABLE}</strong> —
      ${esc(ic.cronbachAlphaReason)}</p>
    <p class="muted">${esc(ic.label)}</p>
    <h3>Distracteurs ${statusBadge(dis.available)}</h3>
    ${dis.available ? `
    <ul class="data-list">
      <li>Exercices analysés : ${dis.itemsAnalyzed}
        (choix proposés connus : ${dis.itemsWithKnownOptions} ;
        réponses observées seulement : ${dis.itemsObservedAnswersOnly}).</li>
      <li>Avec distracteur jamais choisi : ${fmtInt(dis.neverChosenItems)} ;
        avec distracteur trop attractif : ${fmtInt(dis.tooAttractiveItems)}.</li>
    </ul>` : notComputableHTML(dis.reason)}
    <p class="muted">${esc(dis.label)}</p>
    <h3>Groupes d’âge ${statusBadge(g.available)}</h3>
    ${g.available
      ? `<p>Exercices comparables enfant/adulte : ${g.itemsCompared}
          (seuil ${g.minPerGroup} présentations par groupe).</p>`
      : notComputableHTML(g.reason)}
    <p class="muted">Sessions enfant ${g.sessionsByMode.child}, adulte
      ${g.sessionsByMode.adult}, parcours inconnu
      ${g.sessionsByMode.unknown}. ${esc(g.label)}</p>
    <h3>Biais / DIF ${statusBadge(b.available)}</h3>
    ${b.available
      ? `<p>DIF calculé sur ${b.difItemsComputed} exercice(s) ;
          signal(s) : ${fmtInt(b.difSignalItems)}
          (seuil ${b.minPerGroup} présentations par groupe).</p>`
      : notComputableHTML(b.reason)}
    <p class="muted">Dimensions non mesurées, donc non calculables :
      ${b.unmeasuredDimensions.map((x) => esc(x)).join(' ; ')}.
      ${esc(b.label)}</p>
    <h3>Test-retest ${statusBadge(tr.available)}</h3>
    ${tr.available
      ? `<p>Corrélation descriptive première/seconde passation :
          <strong>${esc(fmtDecimal(tr.correlation, 2))}</strong> sur
          ${tr.pairs} paire(s) consécutive(s), intervalle médian
          ${esc(fmtDecimal(tr.medianIntervalDays, 1))} jour(s).</p>`
      : notComputableHTML(tr.reason)}
    <p class="muted">Tests répétés identifiables : ${tr.repeatedTests} ;
      paires exploitables : ${tr.pairs} (minimum ${tr.minPairs}) ;
      sessions non identifiables : ${tr.sessionsNotIdentifiable}.
      ${esc(tr.label)}</p>
  </section>`;
}

function normsHTML(d) {
  const n = d.norms;
  const e = d.ethics;
  return `
  <section class="card">
    <h2>Normes et validation</h2>
    <p><span class="badge warn">${esc(n.statusLabel)}</span>
      Score standardisé disponible :
      ${n.standardizedAvailable ? 'oui, via une table importée validée'
        : 'non'}.</p>
    <p>${esc(n.calibrationMessage)}</p>
    ${n.normStatusTitle ? `<p><strong>${esc(n.normStatusTitle)}</strong>
      ${n.normStatusDescription ? `— ${esc(n.normStatusDescription)}` : ''}</p>` : ''}
    <p class="muted">${esc(n.observedVsValidated)}</p>
    <div class="notice">${esc(n.volunteerWarning)}</div>
    <h3>Statut de validation par test observé</h3>
    ${d.tests.available ? `
    <div class="table-wrap"><table>
      <thead><tr><th>Test</th><th>Type(s)</th><th>Sessions</th>
      <th>Questions observées</th><th>% médian observé</th><th>Statut</th></tr></thead>
      <tbody>${d.tests.rows.map((row) => `
        <tr><td>${esc(row.label)}${row.testId
          ? ` <span class="muted">(${esc(row.testId)})</span>` : ''}</td>
        <td>${esc(row.kinds.join(', '))}</td><td>${row.sessions}</td>
        <td>${row.questionsObserved}</td>
        <td>${esc(fmtPercentValue(row.medianPercent))}</td>
        <td><span class="badge warn">${esc(row.validationStatus)}</span></td></tr>`).join('')}
      </tbody>
    </table></div>` : notComputableHTML(d.tests.reason)}
    <p class="muted">${esc(d.tests.label)}</p>
    <h3>Architecture future d’étalonnage francophone / caribéen</h3>
    <p class="muted">Description d’un chantier à venir, pas d’un
      dispositif existant : rien ci-dessous n’est en place tant qu’un
      protocole documenté ne l’a pas réalisé.</p>
    <ol class="data-list">
      ${n.futureArchitecture.map((step) => `<li>${esc(step)}</li>`).join('')}
    </ol>
    <h3>Consentement, anonymisation, mode enfant</h3>
    <ul class="data-list">
      <li>${esc(e.noDataSent)}</li>
      <li>${esc(e.pilotExport)}
        <a href="${esc(e.pilotExportRoute)}">Gestion des données</a> ·
        <a href="${esc(e.privacyRoute)}">Confidentialité</a>.</li>
      <li>${esc(e.childProtection)}
        Sessions enfant incluses : ${e.childSessions} ; sessions
        adulte : ${e.adultSessions}${e.currentProfileMode
          ? ` ; parcours actuel : ${e.currentProfileMode === 'child' ? 'Enfant' : 'Adulte'}` : ''}.</li>
    </ul>
  </section>`;
}

/**
 * HTML complet de la page (fonction pure, testable sans DOM) à partir
 * du résultat de computeScientificDashboard().
 */
export function scientificDashboardHTML(dashboard) {
  const d = isPlainObject(dashboard)
    ? dashboard : computeScientificDashboard([]);
  return `
  <h1>Tableau de bord scientifique</h1>
  <p class="lead">Administration locale de l’infrastructure de
    validation : état descriptif des données de cet appareil, sans
    envoi de données et sans validation acquise.</p>
  <div class="notice"><strong>${esc(d.validationStatus)}.</strong>
    ${esc(d.disclaimer)}</div>
  ${tabsHTML('scientifique', 'Sections du tableau de bord scientifique', [
    { id: 'ensemble', label: 'Vue d’ensemble', html: overviewHTML(d) },
    { id: 'echantillon', label: 'Échantillon', html: sampleHTML(d) },
    { id: 'scores', label: 'Scores', html: scoresHTML(d) },
    { id: 'items', label: 'Items', html: itemsHTML(d) },
    { id: 'fidelite', label: 'Fidélité et biais', html: reliabilityHTML(d) },
    { id: 'normes', label: 'Normes et validation', html: normsHTML(d) },
  ])}`;
}

/**
 * Vue « Tableau de bord scientifique » (route à câbler par l'appelant,
 * ex. #/scientifique). Lit l'historique et le profil locaux si le
 * contexte ne les fournit pas ; n'écrit rien, n'envoie rien.
 *
 * @param {HTMLElement} container Élément cible.
 * @param {object} [ctx] Contexte du routeur ; peut fournir
 *   { history, profile, usage, includeTraining, now } pour les tests
 *   ou un appelant qui a déjà chargé ces données.
 * @returns {object|null} Le tableau de bord calculé, ou null si le
 *   conteneur est inexploitable.
 */
export function viewScientificDashboard(container, ctx = {}) {
  if (!container || typeof container !== 'object') return null;
  const context = isPlainObject(ctx) ? ctx : {};
  let history = Array.isArray(context.history) ? context.history : null;
  if (history === null) {
    try { history = loadHistory(); } catch { history = []; }
  }
  let profile = isPlainObject(context.profile) ? context.profile : null;
  if (profile === null) {
    try { profile = loadProfile(); } catch { profile = null; }
  }
  let calibration = null;
  let normStatus = null;
  try { calibration = calibrationStatus(); } catch { calibration = null; }
  try { normStatus = describeNormStatus(); } catch { normStatus = null; }

  const dashboard = computeScientificDashboard(history, {
    includeTraining: context.includeTraining === true,
    profile,
    usage: isPlainObject(context.usage) ? context.usage : undefined,
    calibration,
    normStatus,
    now: context.now !== undefined ? context.now : new Date().toISOString(),
  });
  container.innerHTML = scientificDashboardHTML(dashboard);
  bindTabs(container);
  return dashboard;
}
