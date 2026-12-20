// Étape 40 — Fatigue / effort : variations INTRA-évaluation (module pur).
//
// Observations descriptives uniquement : précision et vitesse par tiers
// de la passation, régularité, début vs fin normalisés par la difficulté
// déclarée (niveau), interruptions croisées avec le journal de session
// (étape 39), effet de la durée totale. Une baisse en fin de passation
// peut refléter des questions plus difficiles (la progression est
// croissante par conception), un domaine différent, des interruptions —
// jamais, à elle seule, un état de la personne. On ne dit donc jamais
// « souffre de fatigue cognitive » : l'indicateur est étiqueté
// « variation observée début → fin (descriptive) ».
//
// Normalisation par difficulté : pondération par niveau identique à
// l'indice expérimental (Facile ×1, Intermédiaire ×1,25, Difficile ×1,5,
// Expert ×1,75) pour la précision ; temps moyen divisé par le poids
// moyen du segment pour la vitesse. Si les niveaux sont inconnus pour
// plus de la moitié des questions, la normalisation est impossible :
// valeurs normalisées null + avertissement explicite.

export const FATIGUE_VERSION = 'fatigue-v1';
export const LEVEL_WEIGHTS = {
  Facile: 1, 'Intermédiaire': 1.25, Difficile: 1.5, Expert: 1.75,
};
export const MIN_QUESTIONS_FOR_INDICATOR = 6;
export const VARIATION_THRESHOLD_POINTS = 10; // écart pondéré début→fin
export const LEVEL_MIX_WARNING = 0.25; // écart de poids moyen début/fin

export const FATIGUE_DISCLAIMER =
  "Variations observées pendant cette passation, à titre descriptif : " +
  "elles peuvent refléter la difficulté croissante des exercices, les " +
  "domaines traversés, des interruptions ou le contexte du moment. " +
  "Elles ne mesurent pas un état de fatigue et ne constituent pas un " +
  "diagnostic. Des pauses régulières restent une bonne habitude.";

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function mean(values) {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function round1(v) {
  return v === null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10;
}

function roundOrNull(v) {
  return v === null || !Number.isFinite(v) ? null : Math.round(v);
}

/**
 * Lignes normalisées depuis une entrée d'historique : détails notés dans
 * l'ordre de présentation, temps = temps total comportemental si
 * disponible (étape 38), sinon temps de première réponse historique
 * (responseMs). `timeSource` dit lequel, pour ne pas mélanger en silence.
 */
export function fatigueRows(entry) {
  if (!isPlainObject(entry)) return { rows: [], timeSource: null };
  const details = Array.isArray(entry.details) ? entry.details : [];
  const behaviorItems = isPlainObject(entry.behavior) &&
    entry.behavior.recorded === true && Array.isArray(entry.behavior.items)
    ? entry.behavior.items : null;
  const useBehavior = Boolean(behaviorItems && behaviorItems.length &&
    behaviorItems.length >= Math.min(details.length, 1) &&
    details.length > 0 && behaviorItems.length === details.length);
  const rows = details.map((d, i) => {
    const item = useBehavior ? behaviorItems[i] : null;
    const ms = item && Number.isFinite(item.totalMs)
      ? item.totalMs
      : (Number.isFinite(d.responseMs) ? d.responseMs : null);
    return {
      position: i + 1,
      correct: d.correct === true,
      answered: !(d.given === null || d.given === undefined ||
        d.given === '' || d.given === 'Sans réponse'),
      ms,
      level: typeof d.level === 'string' ? d.level : null,
      weight: LEVEL_WEIGHTS[d.level] ?? null,
      domain: typeof d.domain === 'string' ? d.domain : null,
      category: typeof d.category === 'string' ? d.category : null,
      interruptions: item && Number.isFinite(item.interruptions)
        ? item.interruptions : null,
    };
  });
  return {
    rows,
    timeSource: useBehavior ? 'behavior-total'
      : rows.some((r) => r.ms !== null) ? 'first-response' : null,
  };
}

function segmentStats(rows, label) {
  const times = rows.map((r) => r.ms).filter((v) => v !== null);
  const weights = rows.map((r) => r.weight).filter((v) => v !== null);
  const meanWeight = mean(weights);
  const earned = rows.reduce(
    (s, r) => s + (r.correct && r.weight !== null ? r.weight : 0), 0);
  const possible = weights.reduce((s, w) => s + w, 0);
  const meanMs = mean(times);
  return {
    label,
    count: rows.length,
    correct: rows.filter((r) => r.correct).length,
    answered: rows.filter((r) => r.answered).length,
    percent: rows.length
      ? Math.round((rows.filter((r) => r.correct).length / rows.length) * 100) : null,
    weightedPercent: possible ? Math.round((earned / possible) * 100) : null,
    meanMs: roundOrNull(meanMs),
    medianMs: roundOrNull(median(times)),
    // Temps normalisé : par unité de poids de difficulté du segment.
    normalizedMeanMs: meanMs !== null && meanWeight
      ? Math.round(meanMs / meanWeight) : null,
    meanWeight: meanWeight === null ? null : Math.round(meanWeight * 100) / 100,
    knownLevels: weights.length,
    interruptions: rows.some((r) => r.interruptions !== null)
      ? rows.reduce((s, r) => s + (r.interruptions || 0), 0) : null,
    domains: [...new Set(rows.map((r) => r.domain).filter(Boolean))],
  };
}

/** Découpe en tiers aussi égaux que possible (reste réparti au début). */
export function splitThirds(rows) {
  const n = rows.length;
  const base = Math.floor(n / 3);
  const extra = n % 3;
  const sizes = [base + (extra > 0 ? 1 : 0), base + (extra > 1 ? 1 : 0), base];
  const out = [];
  let at = 0;
  for (const size of sizes) {
    out.push(rows.slice(at, at + size));
    at += size;
  }
  return out;
}

/**
 * Analyse complète d'une entrée. `journalSummary` optionnel : sortie de
 * summarizeJournal() (étape 39) pour croiser les interruptions ; à
 * défaut, celui stocké dans entry.sessionConditions est utilisé.
 */
export function analyzeFatigue(entry, journalSummary = null) {
  const { rows, timeSource } = fatigueRows(entry);
  const warnings = [];
  const n = rows.length;
  const knownLevels = rows.filter((r) => r.weight !== null).length;
  const normalizationPossible = n > 0 && knownLevels >= Math.ceil(n / 2);
  if (n > 0 && !normalizationPossible) {
    warnings.push('Niveaux de difficulté inconnus pour plus de la moitié ' +
      'des questions : comparaison début/fin NON normalisée, à lire avec ' +
      'une grande prudence.');
  }
  if (timeSource === 'first-response') {
    warnings.push('Temps utilisés : temps avant première réponse ' +
      '(enregistrement comportemental absent pour cette évaluation).');
  }

  const segments = n >= 3
    ? splitThirds(rows).map((part, i) =>
      segmentStats(part, ['Premier tiers', 'Tiers médian', 'Dernier tiers'][i]))
    : [];
  if (!normalizationPossible) {
    for (const s of segments) {
      s.weightedPercent = null;
      s.normalizedMeanMs = null;
    }
  }

  const first = segments[0] || null;
  const last = segments[2] || null;
  let startVsEnd = null;
  if (first && last && n >= MIN_QUESTIONS_FOR_INDICATOR) {
    const deltaPercent = last.percent - first.percent;
    const deltaWeighted = normalizationPossible &&
      first.weightedPercent !== null && last.weightedPercent !== null
      ? last.weightedPercent - first.weightedPercent : null;
    const timeRatio = first.meanMs && last.meanMs
      ? Math.round((last.meanMs / first.meanMs) * 1000) / 1000 : null;
    const normalizedTimeRatio = normalizationPossible &&
      first.normalizedMeanMs && last.normalizedMeanMs
      ? Math.round((last.normalizedMeanMs / first.normalizedMeanMs) * 1000) / 1000
      : null;
    const weightGap = first.meanWeight !== null && last.meanWeight !== null
      ? Math.round((last.meanWeight - first.meanWeight) * 100) / 100 : null;
    if (weightGap !== null && Math.abs(weightGap) >= LEVEL_MIX_WARNING) {
      warnings.push(weightGap > 0
        ? 'Le dernier tiers est en moyenne plus difficile que le premier ' +
          '(progression croissante par conception) : une baisse brute de ' +
          'précision y est attendue et ne dit rien, seule, d’un effort.'
        : 'Le dernier tiers est en moyenne plus facile que le premier : ' +
          'une hausse brute de précision y est facilitée.');
    }
    const basis = deltaWeighted !== null ? deltaWeighted : deltaPercent;
    const code = basis <= -VARIATION_THRESHOLD_POINTS ? 'baisse-observee'
      : basis >= VARIATION_THRESHOLD_POINTS ? 'hausse-observee' : 'stable';
    startVsEnd = {
      deltaPercent,
      deltaWeightedPercent: deltaWeighted,
      timeRatio,
      normalizedTimeRatio,
      weightGap,
      // Indicateur descriptif étiqueté — jamais un état de la personne.
      variation: {
        code,
        label: 'Variation observée début → fin (descriptive, pas un diagnostic)',
        basis: deltaWeighted !== null ? 'pondérée par difficulté' : 'brute (non normalisée)',
        points: basis,
      },
    };
  }

  // Régularité globale des temps.
  const times = rows.map((r) => r.ms).filter((v) => v !== null);
  const meanMs = mean(times);
  const sd = times.length >= 2 && meanMs !== null
    ? Math.sqrt(times.reduce((s, v) => s + (v - meanMs) ** 2, 0) / times.length)
    : null;
  const regularity = {
    n: times.length,
    meanMs: roundOrNull(meanMs),
    medianMs: roundOrNull(median(times)),
    coefficientOfVariation: meanMs && sd !== null
      ? Math.round((sd / meanMs) * 1000) / 1000 : null,
  };

  // Interruptions croisées (journal étape 39 + détail par question).
  const summary = journalSummary ||
    (isPlainObject(entry) && isPlainObject(entry.sessionConditions) &&
    isPlainObject(entry.sessionConditions.assessment)
      ? entry.sessionConditions.assessment.summary : null);
  const interruptions = {
    journalRecorded: Boolean(summary && summary.recorded),
    interruptionCount: summary ? summary.interruptionCount ?? null : null,
    hiddenMs: summary ? summary.hiddenMs ?? null : null,
    sleepMs: summary ? summary.sleepMs ?? null : null,
    pauseMs: summary ? summary.pauseMs ?? null : null,
    bySegment: segments.map((s) => s.interruptions),
  };
  if (interruptions.interruptionCount > 0) {
    warnings.push('Des interruptions techniques ont eu lieu pendant la ' +
      'passation (voir journal de session) : elles peuvent expliquer une ' +
      'part des variations observées.');
  }

  // Effet durée : durée totale et rythme moyen, sans seuil normatif.
  const durationMs = isPlainObject(entry) && Number.isFinite(entry.durationMs)
    ? entry.durationMs : null;
  const duration = {
    durationMs,
    questionCount: n,
    questionsPer10Min: durationMs && n
      ? round1(n / (durationMs / 600000)) : null,
    longSession: durationMs !== null && durationMs >= 45 * 60 * 1000,
  };
  if (duration.longSession) {
    warnings.push('Passation longue (≥ 45 min) : les variations de fin de ' +
      'session sont fréquentes sur les longues batteries ; des pauses ' +
      'entre domaines sont prévues et recommandées.');
  }

  // Série par question pour les graphiques (bornée).
  let cumulativeCorrect = 0;
  const series = rows.slice(0, 200).map((r, i) => {
    if (r.correct) cumulativeCorrect += 1;
    return {
      position: r.position,
      correct: r.correct,
      ms: r.ms,
      weight: r.weight,
      cumulativePercent: Math.round((cumulativeCorrect / (i + 1)) * 100),
    };
  });

  return {
    version: FATIGUE_VERSION,
    questionCount: n,
    sufficient: n >= MIN_QUESTIONS_FOR_INDICATOR,
    timeSource,
    normalizationPossible,
    segments,
    startVsEnd,
    regularity,
    interruptions,
    duration,
    series,
    warnings,
    disclaimer: FATIGUE_DISCLAIMER,
  };
}
