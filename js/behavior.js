// Étape 38 — Analyse comportementale observable (module pur, sans DOM).
//
// Ce module ne décrit que des OBSERVABLES de passation : temps avant la
// première réponse, temps total passé sur la question (phase de réponse
// uniquement, hors phase de mémorisation), changements de réponse,
// tentatives, questions ignorées, réponses très rapides, temps par
// catégorie, interruptions pendant la question, retours en arrière.
// Il ne prétend JAMAIS décrire des pensées, des stratégies internes ou
// un état psychologique, et ne produit aucun diagnostic. Une réponse
// rapide n'est pas « mauvaise » : elle peut être juste et maîtrisée.
//
// Seuils « réponse très rapide » (documentés, arbitraires et prudents) :
//   - famille vitesse : première réponse en < 250 ms (aller vite y est
//     la consigne ; en dessous, le temps de lecture minimal est douteux) ;
//   - autres familles : première réponse en < 800 ms (lecture de la
//     consigne + choix : en dessous, un clic précipité est plausible,
//     sans que ce soit une certitude).
// Le seuil de classification d'erreur « rapide » de js/analysis.js
// (1 200 ms, réponses fausses uniquement) reste distinct.
//
// Bornes anti-explosion localStorage : détail par question plafonné à
// MAX_BEHAVIOR_ITEMS entrées (les agrégats restent complets), compteurs
// plafonnés, catégories plafonnées. Anciennes entrées sans champ
// `behavior` : « non enregistré », rien n'est inventé.

export const BEHAVIOR_VERSION = 'behavior-v1';
export const TOO_FAST_MS = 800;
export const TOO_FAST_SPEED_MS = 250;
export const MAX_BEHAVIOR_ITEMS = 100;
export const MAX_BEHAVIOR_CATEGORIES = 50;
const MAX_COUNT = 10000;
const MAX_MS = 24 * 60 * 60 * 1000; // 24 h : au-delà, donnée aberrante

export const BEHAVIOR_DISCLAIMER =
  "Analyse comportementale descriptive : seuls des faits observables sont " +
  "rapportés (temps, changements de réponse, retours en arrière, " +
  "interruptions techniques). Elle ne révèle ni pensées, ni stratégies " +
  "internes, ni état psychologique, et ne constitue pas un diagnostic. " +
  "Répondre vite n'est pas un défaut : une réponse rapide peut être juste.";

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function clampMs(v) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(MAX_MS, Math.round(n));
}

function clampCount(v, fallback = 0) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(MAX_COUNT, Math.round(n));
}

function cleanStr(v, max = 100) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function tooFastThresholdMs(family) {
  return family === 'speed' ? TOO_FAST_SPEED_MS : TOO_FAST_MS;
}

/* ------------------------------------------------------------------ */
/* État d'instrumentation (persisté dans la session en cours)          */
/* ------------------------------------------------------------------ */

function emptyItem(index) {
  return {
    index,
    firstResponseMs: null, // temps cumulé (phase réponse) avant 1re réponse
    totalMs: 0, // temps cumulé en phase de réponse, visites fermées
    changes: 0, // changements d'une réponse déjà donnée
    attempts: 0, // actions de réponse (choix, bascule, première saisie…)
    visits: 0, // affichages en phase de réponse
    backReturns: 0, // retours arrière vers cette question
    skipped: 0, // départs vers l'avant sans réponse
    interruptions: 0, // interruptions techniques pendant cette question
    answered: false,
    tooFast: false,
  };
}

export function createBehaviorState(questionCount = 0) {
  const n = Math.max(0, Math.min(500, Math.round(Number(questionCount) || 0)));
  return {
    version: BEHAVIOR_VERSION,
    items: Array.from({ length: n }, (_, i) => emptyItem(i)),
    backNavigations: 0,
  };
}

function cleanItem(raw, fallbackIndex) {
  if (!isPlainObject(raw)) return emptyItem(fallbackIndex);
  return {
    index: clampCount(raw.index, fallbackIndex),
    firstResponseMs: clampMs(raw.firstResponseMs),
    totalMs: clampMs(raw.totalMs) ?? 0,
    changes: clampCount(raw.changes),
    attempts: clampCount(raw.attempts),
    visits: clampCount(raw.visits),
    backReturns: clampCount(raw.backReturns),
    skipped: clampCount(raw.skipped),
    interruptions: clampCount(raw.interruptions),
    answered: raw.answered === true,
    tooFast: raw.tooFast === true,
  };
}

/** État relu depuis la session : assaini, borné, complété si besoin. */
export function cleanBehaviorState(raw, questionCount = 0) {
  const state = createBehaviorState(questionCount);
  if (!isPlainObject(raw)) return state;
  const items = Array.isArray(raw.items) ? raw.items.slice(0, 500) : [];
  items.forEach((item, i) => {
    const clean = cleanItem(item, i);
    if (clean.index < state.items.length) state.items[clean.index] = clean;
  });
  state.backNavigations = clampCount(raw.backNavigations);
  return state;
}

function itemAt(state, index) {
  if (!state || !Array.isArray(state.items)) return null;
  if (!Number.isInteger(index) || index < 0 || index >= state.items.length) return null;
  return state.items[index];
}

export function recordVisit(state, index) {
  const item = itemAt(state, index);
  if (item) item.visits = Math.min(MAX_COUNT, item.visits + 1);
}

/** Ajoute le temps d'une visite fermée au temps total de la question. */
export function recordDwell(state, index, elapsedMs) {
  const item = itemAt(state, index);
  const ms = clampMs(elapsedMs);
  if (item && ms !== null) item.totalMs = Math.min(MAX_MS, item.totalMs + ms);
}

/**
 * Une action de réponse. `elapsedMs` = temps cumulé en phase de réponse
 * jusqu'à cette action (visites fermées + visite en cours), calculé par
 * le moteur. `hadAnswer`/`changed`/`nowEmpty` décrivent la transition ;
 * le moteur décide de la sémantique par type de question (saisie texte :
 * une tentative à la première saisie, au plus un changement par visite).
 */
export function recordAnswerEvent(state, index, {
  elapsedMs = null, hadAnswer = false, changed = false,
  nowEmpty = false, family = null, countAttempt = true,
} = {}) {
  const item = itemAt(state, index);
  if (!item) return;
  if (countAttempt) item.attempts = Math.min(MAX_COUNT, item.attempts + 1);
  if (hadAnswer && changed) item.changes = Math.min(MAX_COUNT, item.changes + 1);
  if (!nowEmpty) {
    item.answered = true;
    if (item.firstResponseMs === null) {
      const ms = clampMs(elapsedMs);
      if (ms !== null) {
        item.firstResponseMs = ms;
        item.tooFast = ms < tooFastThresholdMs(family);
      }
    }
  }
}

export function recordSkip(state, index) {
  const item = itemAt(state, index);
  if (item) item.skipped = Math.min(MAX_COUNT, item.skipped + 1);
}

export function recordBackNavigation(state, targetIndex) {
  if (!state) return;
  state.backNavigations = clampCount((state.backNavigations || 0) + 1);
  const item = itemAt(state, targetIndex);
  if (item) item.backReturns = Math.min(MAX_COUNT, item.backReturns + 1);
}

export function recordInterruption(state, index) {
  const item = itemAt(state, index);
  if (item) item.interruptions = Math.min(MAX_COUNT, item.interruptions + 1);
}

/* ------------------------------------------------------------------ */
/* Résumé stocké dans l'entrée d'historique                            */
/* ------------------------------------------------------------------ */

function mean(values) {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

export function median(values) {
  const sorted = [...values].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function roundOrNull(v) {
  return v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v);
}

/**
 * Résumé borné pour l'historique. `meta` : tableau aligné sur les
 * questions NOTÉES (entraînement exclu), dans l'ordre de présentation :
 * [{ index, category, subcategory?, family, domain, level, correct,
 *    answered }] — `index` = position dans la session complète.
 * `interruptions` : total du journal de session (étape 39).
 */
export function summarizeBehavior(state, meta = [], { interruptions = 0 } = {}) {
  const rows = (Array.isArray(meta) ? meta : []).map((m) => {
    const item = itemAt(state, m.index) || emptyItem(m.index);
    return {
      index: clampCount(m.index),
      category: cleanStr(m.category, 100) || 'Sans catégorie',
      family: cleanStr(m.family, 50),
      domain: cleanStr(m.domain, 50),
      level: cleanStr(m.level, 50),
      correct: m.correct === true,
      answered: m.answered === true,
      firstResponseMs: item.firstResponseMs,
      totalMs: item.totalMs,
      changes: item.changes,
      attempts: item.attempts,
      visits: item.visits,
      backReturns: item.backReturns,
      skipped: item.skipped,
      interruptions: item.interruptions,
      tooFast: item.tooFast === true,
    };
  });

  const byCategory = {};
  for (const row of rows) {
    if (!byCategory[row.category] &&
        Object.keys(byCategory).length >= MAX_BEHAVIOR_CATEGORIES) continue;
    const bucket = byCategory[row.category] || (byCategory[row.category] = {
      count: 0, answered: 0, correct: 0, totalMs: 0,
      firstMsSum: 0, firstMsCount: 0, changes: 0, tooFast: 0,
    });
    bucket.count += 1;
    if (row.answered) bucket.answered += 1;
    if (row.correct) bucket.correct += 1;
    bucket.totalMs += row.totalMs;
    if (row.firstResponseMs !== null) {
      bucket.firstMsSum += row.firstResponseMs;
      bucket.firstMsCount += 1;
    }
    bucket.changes += row.changes;
    if (row.tooFast) bucket.tooFast += 1;
  }
  for (const bucket of Object.values(byCategory)) {
    bucket.meanTotalMs = bucket.count ? Math.round(bucket.totalMs / bucket.count) : null;
    bucket.meanFirstResponseMs = bucket.firstMsCount
      ? Math.round(bucket.firstMsSum / bucket.firstMsCount) : null;
    delete bucket.firstMsSum;
    delete bucket.firstMsCount;
  }

  const firstTimes = rows.map((r) => r.firstResponseMs).filter((v) => v !== null);
  const totalTimes = rows.map((r) => r.totalMs);
  return {
    version: BEHAVIOR_VERSION,
    recorded: true,
    questionCount: rows.length,
    answeredCount: rows.filter((r) => r.answered).length,
    ignoredCount: rows.filter((r) => !r.answered).length,
    totalAnswerMs: totalTimes.reduce((s, v) => s + v, 0),
    meanFirstResponseMs: roundOrNull(mean(firstTimes)),
    medianFirstResponseMs: roundOrNull(median(firstTimes)),
    meanTotalMs: roundOrNull(mean(totalTimes)),
    medianTotalMs: roundOrNull(median(totalTimes)),
    totalChanges: rows.reduce((s, r) => s + r.changes, 0),
    totalAttempts: rows.reduce((s, r) => s + r.attempts, 0),
    changedQuestions: rows.filter((r) => r.changes > 0).length,
    tooFastCount: rows.filter((r) => r.tooFast).length,
    tooFastThresholdMs: TOO_FAST_MS,
    tooFastSpeedMs: TOO_FAST_SPEED_MS,
    skippedEvents: rows.reduce((s, r) => s + r.skipped, 0),
    backNavigations: state ? clampCount(state.backNavigations) : 0,
    interruptions: clampCount(interruptions),
    byCategory,
    items: rows.slice(0, MAX_BEHAVIOR_ITEMS),
    itemsTruncated: rows.length > MAX_BEHAVIOR_ITEMS,
  };
}

/** Assainissement à la lecture (storage) : bornes strictes, ou null. */
export function cleanBehaviorSummary(raw) {
  if (!isPlainObject(raw)) return null;
  if (raw.recorded === false) {
    return { version: BEHAVIOR_VERSION, recorded: false };
  }
  if (raw.recorded !== true && !Array.isArray(raw.items)) return null;
  const items = (Array.isArray(raw.items) ? raw.items : [])
    .filter(isPlainObject).slice(0, MAX_BEHAVIOR_ITEMS).map((r) => ({
      index: clampCount(r.index),
      category: cleanStr(r.category, 100) || 'Sans catégorie',
      family: cleanStr(r.family, 50),
      domain: cleanStr(r.domain, 50),
      level: cleanStr(r.level, 50),
      correct: r.correct === true,
      answered: r.answered === true,
      firstResponseMs: clampMs(r.firstResponseMs),
      totalMs: clampMs(r.totalMs) ?? 0,
      changes: clampCount(r.changes),
      attempts: clampCount(r.attempts),
      visits: clampCount(r.visits),
      backReturns: clampCount(r.backReturns),
      skipped: clampCount(r.skipped),
      interruptions: clampCount(r.interruptions),
      tooFast: r.tooFast === true,
    }));
  const byCategory = {};
  if (isPlainObject(raw.byCategory)) {
    for (const [k, v] of Object.entries(raw.byCategory)
      .slice(0, MAX_BEHAVIOR_CATEGORIES)) {
      if (DANGEROUS_KEYS.has(k) || !isPlainObject(v)) continue;
      byCategory[k.slice(0, 100)] = {
        count: clampCount(v.count),
        answered: clampCount(v.answered),
        correct: clampCount(v.correct),
        totalMs: clampMs(v.totalMs) ?? 0,
        meanTotalMs: clampMs(v.meanTotalMs),
        meanFirstResponseMs: clampMs(v.meanFirstResponseMs),
        changes: clampCount(v.changes),
        tooFast: clampCount(v.tooFast),
      };
    }
  }
  return {
    version: cleanStr(raw.version, 50) || BEHAVIOR_VERSION,
    recorded: true,
    questionCount: clampCount(raw.questionCount),
    answeredCount: clampCount(raw.answeredCount),
    ignoredCount: clampCount(raw.ignoredCount),
    totalAnswerMs: clampMs(raw.totalAnswerMs) ?? 0,
    meanFirstResponseMs: clampMs(raw.meanFirstResponseMs),
    medianFirstResponseMs: clampMs(raw.medianFirstResponseMs),
    meanTotalMs: clampMs(raw.meanTotalMs),
    medianTotalMs: clampMs(raw.medianTotalMs),
    totalChanges: clampCount(raw.totalChanges),
    totalAttempts: clampCount(raw.totalAttempts),
    changedQuestions: clampCount(raw.changedQuestions),
    tooFastCount: clampCount(raw.tooFastCount),
    tooFastThresholdMs: clampCount(raw.tooFastThresholdMs, TOO_FAST_MS),
    tooFastSpeedMs: clampCount(raw.tooFastSpeedMs, TOO_FAST_SPEED_MS),
    skippedEvents: clampCount(raw.skippedEvents),
    backNavigations: clampCount(raw.backNavigations),
    interruptions: clampCount(raw.interruptions),
    byCategory,
    items,
    itemsTruncated: raw.itemsTruncated === true,
  };
}

/* ------------------------------------------------------------------ */
/* Indicateurs descriptifs purs                                        */
/* ------------------------------------------------------------------ */

function stdDev(values, avg) {
  if (values.length < 2 || avg === null) return null;
  const variance = values.reduce((s, v) => s + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function pearson(xs, ys) {
  const n = xs.length;
  if (n < 3) return null;
  const mx = mean(xs);
  const my = mean(ys);
  const sx = stdDev(xs, mx);
  const sy = stdDev(ys, my);
  if (!sx || !sy) return null;
  let cov = 0;
  for (let i = 0; i < n; i++) cov += (xs[i] - mx) * (ys[i] - my);
  return Math.round((cov / n / (sx * sy)) * 1000) / 1000;
}

/**
 * Indicateurs à partir du résumé stocké (ou de son détail `items`).
 * Renvoie null si non enregistré. Chaque indicateur porte son effectif ;
 * en dessous des effectifs minimaux, la valeur est null (« insuffisant »)
 * plutôt qu'un chiffre fragile. Aucune étiquette de valeur : les codes
 * décrivent la direction observée, pas une qualité.
 */
export function behaviorIndicators(summary) {
  if (!isPlainObject(summary) || summary.recorded !== true) return null;
  const items = Array.isArray(summary.items) ? summary.items : [];
  const answered = items.filter((r) => r.answered);
  const firstTimes = answered.map((r) => r.firstResponseMs).filter((v) => v !== null);
  const totalTimes = items.map((r) => r.totalMs).filter((v) => Number.isFinite(v));

  // Rapidité de décision : médiane du temps avant première réponse.
  const decisionSpeed = {
    n: firstTimes.length,
    medianFirstResponseMs: roundOrNull(median(firstTimes)),
    meanFirstResponseMs: roundOrNull(mean(firstTimes)),
  };

  // Stabilité des réponses : part de questions répondues sans changement.
  const stability = {
    n: answered.length,
    changedQuestions: answered.filter((r) => r.changes > 0).length,
    totalChanges: answered.reduce((s, r) => s + (r.changes || 0), 0),
    unchangedShare: answered.length
      ? Math.round((answered.filter((r) => !r.changes).length / answered.length) * 1000) / 1000
      : null,
    meanChangesPerAnswered: answered.length
      ? Math.round((answered.reduce((s, r) => s + (r.changes || 0), 0) / answered.length) * 100) / 100
      : null,
  };

  // Régularité des temps : coefficient de variation (écart-type/moyenne).
  const meanTotal = mean(totalTimes);
  const sdTotal = stdDev(totalTimes, meanTotal);
  const regularity = {
    n: totalTimes.length,
    meanTotalMs: roundOrNull(meanTotal),
    medianTotalMs: roundOrNull(median(totalTimes)),
    coefficientOfVariation: meanTotal && sdTotal !== null
      ? Math.round((sdTotal / meanTotal) * 1000) / 1000 : null,
  };

  // Tendance rapide/lente : temps total moyen, première vs seconde moitié
  // (ordre de présentation). Seuil de direction : ±15 % (documenté).
  let trend = { n: totalTimes.length, direction: 'insuffisant',
    firstHalfMeanMs: null, secondHalfMeanMs: null, ratio: null };
  if (totalTimes.length >= 4) {
    const cut = Math.floor(totalTimes.length / 2);
    const first = mean(totalTimes.slice(0, cut));
    const second = mean(totalTimes.slice(cut));
    const ratio = first ? Math.round((second / first) * 1000) / 1000 : null;
    trend = {
      n: totalTimes.length,
      firstHalfMeanMs: roundOrNull(first),
      secondHalfMeanMs: roundOrNull(second),
      ratio,
      direction: ratio === null ? 'insuffisant'
        : ratio <= 0.85 ? 'plus-rapide-en-fin'
          : ratio >= 1.15 ? 'plus-lent-en-fin' : 'stable',
    };
  }

  // Relation rapidité–exactitude : partage à la médiane du temps de
  // première réponse + corrélation temps/correction (descriptive).
  const timed = answered.filter((r) => r.firstResponseMs !== null);
  let speedAccuracy = { n: timed.length, medianSplitMs: null,
    fastCount: 0, slowCount: 0, fastAccuracy: null, slowAccuracy: null,
    differencePoints: null, correlation: null };
  if (timed.length >= 4) {
    const split = median(timed.map((r) => r.firstResponseMs));
    const fast = timed.filter((r) => r.firstResponseMs <= split);
    const slow = timed.filter((r) => r.firstResponseMs > split);
    const acc = (rows) => (rows.length
      ? Math.round((rows.filter((r) => r.correct).length / rows.length) * 1000) / 1000
      : null);
    const fastAccuracy = acc(fast);
    const slowAccuracy = acc(slow);
    speedAccuracy = {
      n: timed.length,
      medianSplitMs: roundOrNull(split),
      fastCount: fast.length,
      slowCount: slow.length,
      fastAccuracy,
      slowAccuracy,
      differencePoints: fastAccuracy !== null && slowAccuracy !== null
        ? Math.round((fastAccuracy - slowAccuracy) * 100) : null,
      correlation: pearson(
        timed.map((r) => r.firstResponseMs),
        timed.map((r) => (r.correct ? 1 : 0))),
    };
  }

  return { decisionSpeed, stability, regularity, trend, speedAccuracy };
}
