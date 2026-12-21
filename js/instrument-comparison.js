// Étape 56 — Comparaison et validation des résultats entre
// instruments (module PUR, sans DOM).
//
// Sources réelles uniquement :
//   - historique NOETIQ (js/storage.js, loadHistory) : exercices
//     originaux, indice expérimental 0-100, jamais un QI ;
//   - résultats de questionnaires importés déjà stockés localement
//     (js/questionnaire-import.js, clé dédiée, étape 53) : brut /
//     pondéré, et QI uniquement lu dans la table normative importée
//     (étape 54, provenance déclarée, non vérifiée par NOETIQ).
// L'historique existant n'est ni modifié ni recopié dans un nouveau
// magasin : cette comparaison ne fait que le lire.
//
// RÈGLES STRICTES, appliquées dans la structure même du résultat :
//   - jamais de comparaison directe de deux scores bruts globaux de
//     tests différents (aucun écart brut global n'est calculé) ;
//   - aucune équivalence supposée entre tests ;
//   - aucune moyenne de QI hétérogènes (aucun champ de moyenne) ;
//   - populations normatives différentes ou inconnues signalées ;
//   - score standardisé / percentile / intervalle de confiance / QI
//     affichés uniquement quand ils sont réellement disponibles
//     (scoreReport de js/scoring-engine.js pour NOETIQ, conversion
//     stockée de l'étape 54 pour les importés), sinon « non
//     disponible » avec la raison ;
//   - différences par domaine uniquement quand les libellés de
//     domaine coïncident, en points de pourcentage de réussite
//     observée, avec avertissement explicite (items, difficulté et
//     populations différents : ce n'est pas une équivalence).

import { scoreReport, RESULT_STATUS, IMPORTED_IQ_STATUS } from './scoring-engine.js';
import { IMPORTED_LABEL } from './questionnaire-import.js';

export const COMPARISON_RULES = Object.freeze([
  'Jamais de comparaison directe de deux scores bruts globaux de tests différents : les items, la difficulté et les barèmes ne sont pas les mêmes.',
  'Aucune équivalence supposée entre tests : un même chiffre sur deux instruments ne signifie pas la même performance.',
  'Aucune moyenne de QI hétérogènes : les QI éventuels sont présentés instrument par instrument, jamais moyennés ni fusionnés.',
  'Les populations normatives diffèrent selon les instruments (ou sont inconnues) : elles sont signalées pour chaque résultat.',
  'Score standardisé, percentile et intervalle de confiance ne sont affichés que lorsqu’ils sont réellement disponibles ; sinon « non disponible », avec la raison.',
  'Les différences par domaine ne sont calculées que lorsque les libellés de domaine coïncident, en pourcentage de réussite observée, et restent descriptives : elles ne prouvent ni équivalence ni évolution d’intelligence.',
]);

/* Statuts distingués visiblement dans les rapports. « Validé »
   n'est attribué que si le moteur de notation le dit réellement
   (inatteignable pour NOETIQ aujourd'hui) ; un QI importé reste
   « importé-déclaré », jamais « validé par NOETIQ ». */
export const COMPARISON_STATUS_LABELS = Object.freeze({
  valide: 'Validé (normes validées, moteur de notation)',
  experimental: 'Expérimental (indice NOETIQ 0-100, pas un QI)',
  brut: 'Brut (comptage observé, sans conversion)',
  'importe-declare': 'Importé-déclaré (table importée, provenance non vérifiée par NOETIQ)',
});

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}
function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}
function round1(v) { return Math.round(v * 10) / 10; }

/** Libellé de domaine normalisé pour l'appariement (casse/accents). */
export function normalizeDomainLabel(label) {
  return String(label || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function unavailable(reason) {
  return { value: null, available: false, reason: reason || 'Non disponible.' };
}
function available(value) {
  return { value, available: true, reason: null };
}

function normativeFromCell(cell, fallbackReason) {
  if (isPlainObject(cell) && cell.available === true && cell.value !== null
      && cell.value !== undefined) {
    return available(cell.value);
  }
  return unavailable(isPlainObject(cell) && cell.reason ? cell.reason : fallbackReason);
}

/* ---------------- Résultats NOETIQ (historique existant) ---------------- */

function noetiqDomains(entry, report) {
  const domains = [];
  const profile = Array.isArray(entry.profile) ? entry.profile : [];
  for (const p of profile) {
    if (!isPlainObject(p) || !p.name || !(p.total > 0)) continue;
    const cell = isPlainObject(report.byDomain) ? report.byDomain[p.id] : null;
    domains.push({
      label: String(p.name),
      normalizedLabel: normalizeDomainLabel(p.name),
      correct: isFiniteNumber(p.correct) ? p.correct : null,
      total: isFiniteNumber(p.total) ? p.total : null,
      percent: isFiniteNumber(p.percent) ? p.percent : null,
      standardized: normativeFromCell(cell?.standardized,
        'Aucun score standardisé de domaine sans normes validées applicables.'),
      percentile: normativeFromCell(cell?.percentile,
        'Aucun percentile de domaine sans population de référence validée.'),
      confidenceInterval: normativeFromCell(cell?.confidenceInterval,
        'Aucun intervalle de confiance de domaine sans normes validées et fidélité documentée.'),
    });
  }
  return domains;
}

function noetiqResult(entry) {
  const report = scoreReport(entry);
  const statusKind = report.status === RESULT_STATUS.VALIDATED_IQ
    ? 'valide'
    : report.status === RESULT_STATUS.EXPERIMENTAL ? 'experimental' : 'brut';
  return {
    resultId: String(entry.id || ''),
    date: typeof entry.date === 'string' ? entry.date : null,
    statusKind,
    statusLabel: COMPARISON_STATUS_LABELS[statusKind],
    raw: {
      correct: report.raw.correct,
      total: report.raw.total,
      percent: report.raw.percent,
    },
    experimentalIndex: report.experimentalIndex,
    iq: unavailable(report.iqReason),
    standardized: unavailable(report.standardizedReason),
    percentile: unavailable(report.percentileReason),
    confidenceInterval: unavailable(report.confidenceIntervalReason),
    normativePopulation: report.normativePopulation,
    domains: noetiqDomains(entry, report),
    href: entry.id ? `#/rapport/${entry.id}` : null,
  };
}

/* ------------- Résultats importés (stockés, étape 53/54) ------------- */

function importedDomains(result) {
  const byDomain = isPlainObject(result.scores?.byDomain)
    ? result.scores.byDomain : {};
  const indices = isPlainObject(result.conversion?.domainIndices)
    ? result.conversion.domainIndices : null;
  return Object.values(byDomain)
    .filter((d) => isPlainObject(d) && d.domain && d.total > 0)
    .map((d) => {
      const index = indices ? indices[d.domain] : null;
      return {
        label: String(d.domain),
        normalizedLabel: normalizeDomainLabel(d.domain),
        correct: isFiniteNumber(d.correct) ? d.correct : null,
        total: isFiniteNumber(d.total) ? d.total : null,
        percent: isFiniteNumber(d.correct) && d.total > 0
          ? round1((d.correct / d.total) * 100) : null,
        standardized: index && isFiniteNumber(index.index)
          ? available(index.index)
          : unavailable(index?.reason
            || 'La table importée ne fournit pas d’indice standardisé pour ce domaine.'),
        percentile: index && isFiniteNumber(index.percentile)
          ? available(index.percentile)
          : unavailable('La table importée ne fournit pas de percentile pour ce domaine.'),
        confidenceInterval: unavailable(
          'Aucun intervalle de confiance par domaine fourni par la table importée.'),
      };
    });
}

function importedResult(result) {
  const conv = isPlainObject(result.conversion) ? result.conversion : null;
  const scores = isPlainObject(result.scores) ? result.scores : {};
  const hasIq = Boolean(conv && conv.ok === true && isFiniteNumber(conv.iq));
  const refusal = conv && Array.isArray(conv.reasons) && conv.reasons.length
    ? conv.reasons.join(' ')
    : 'Aucune conversion par table normative importée complète pour ce résultat.';
  return {
    resultId: String(result.id || ''),
    date: typeof result.date === 'string' ? result.date : null,
    statusKind: hasIq ? 'importe-declare' : 'brut',
    statusLabel: hasIq
      ? `${COMPARISON_STATUS_LABELS['importe-declare']} — ${IMPORTED_IQ_STATUS}`
      : COMPARISON_STATUS_LABELS.brut,
    raw: {
      correct: isFiniteNumber(scores.correct) ? scores.correct : null,
      total: isFiniteNumber(scores.total) ? scores.total : null,
      percent: isFiniteNumber(scores.percent) ? scores.percent : null,
      weighted: isFiniteNumber(scores.weighted) ? scores.weighted : null,
      weightedMax: isFiniteNumber(scores.weightedMax) ? scores.weightedMax : null,
    },
    experimentalIndex: null,
    iq: hasIq ? available(conv.iq) : unavailable(refusal),
    standardized: hasIq && isFiniteNumber(conv.standardized)
      ? available(conv.standardized)
      : unavailable(conv?.standardizedReason || refusal),
    percentile: hasIq && isFiniteNumber(conv.percentile)
      ? available(conv.percentile)
      : unavailable(conv?.percentileReason || refusal),
    confidenceInterval: hasIq && isPlainObject(conv.confidenceInterval)
      ? available(conv.confidenceInterval)
      : unavailable(conv?.confidenceIntervalReason || refusal),
    normativePopulation: hasIq && conv.provenance?.normativePopulation
      ? `Population normative déclarée par la table importée : ${conv.provenance.normativePopulation} (source déclarée : ${conv.provenance.source || 'non précisée'} ; non vérifiée par NOETIQ).`
      : 'Aucune population normative applicable : pas de table normative importée complète pour ce résultat.',
    domains: importedDomains(result),
    href: '#/importer',
  };
}

/* ---------------- Regroupement par instrument ---------------- */

function byDateDesc(a, b) {
  return String(b.date || '').localeCompare(String(a.date || ''));
}

/**
 * Regroupe les résultats réels par instrument.
 * Entrée : { history: [...], importedStore: { questionnaires, results } }
 * Un instrument NOETIQ = un testId distinct de l'historique
 * (repli : titre). Un instrument importé = un questionnaire.
 * Ne mute ni ne recopie l'historique dans un autre magasin.
 */
export function collectInstrumentResults(input = {}) {
  const history = Array.isArray(input.history) ? input.history : [];
  const store = isPlainObject(input.importedStore) ? input.importedStore : {};
  const questionnaires = Array.isArray(store.questionnaires) ? store.questionnaires : [];
  const importedResults = Array.isArray(store.results) ? store.results : [];

  const instruments = new Map();
  const ensure = (key, base) => {
    if (!instruments.has(key)) instruments.set(key, { ...base, results: [] });
    return instruments.get(key);
  };

  for (const entry of history) {
    if (!isPlainObject(entry) || !entry.id) continue;
    const testId = typeof entry.testId === 'string' && entry.testId
      ? entry.testId : String(entry.title || 'test-noetiq');
    const instrument = ensure(`noetiq:${testId}`, {
      instrumentId: `noetiq:${testId}`,
      name: String(entry.title || testId),
      originKind: 'noetiq-original',
      originLabel: 'Original NOETIQ — expérimental',
    });
    instrument.results.push(noetiqResult(entry));
  }

  const questionnaireById = new Map(
    questionnaires.filter((q) => q && q.id).map((q) => [q.id, q]));
  for (const result of importedResults) {
    if (!isPlainObject(result) || !result.questionnaireId) continue;
    const questionnaire = questionnaireById.get(result.questionnaireId);
    const name = questionnaire?.metadata?.name
      || 'Questionnaire importé (fiche absente de cet appareil)';
    const instrument = ensure(`importe:${result.questionnaireId}`, {
      instrumentId: `importe:${result.questionnaireId}`,
      name: String(name),
      originKind: 'importe',
      originLabel: IMPORTED_LABEL,
    });
    instrument.results.push(importedResult(result));
  }

  return [...instruments.values()]
    .map((instrument) => {
      const results = [...instrument.results].sort(byDateDesc);
      return { ...instrument, results, latest: results[0] || null, resultCount: results.length };
    })
    .filter((instrument) => instrument.resultCount > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/* Différences par domaine : uniquement libellés identiques après
   normalisation, sur le résultat le plus récent de chaque
   instrument. Écart descriptif en points de pourcentage de
   réussite observée, jamais un écart de QI ni de score brut. */
function domainComparisons(instruments) {
  const byLabel = new Map();
  for (const instrument of instruments) {
    const latest = instrument.latest;
    if (!latest) continue;
    for (const domain of latest.domains) {
      if (!domain.normalizedLabel || domain.percent === null) continue;
      if (!byLabel.has(domain.normalizedLabel)) {
        byLabel.set(domain.normalizedLabel, { label: domain.label, rows: [] });
      }
      byLabel.get(domain.normalizedLabel).rows.push({
        instrumentId: instrument.instrumentId,
        instrumentName: instrument.name,
        originLabel: instrument.originLabel,
        statusLabel: latest.statusLabel,
        percent: domain.percent,
        correct: domain.correct,
        total: domain.total,
        date: latest.date,
      });
    }
  }
  return [...byLabel.values()]
    .filter((group) => group.rows.length >= 2)
    .map((group) => {
      const percents = group.rows.map((r) => r.percent);
      return {
        label: group.label,
        rows: group.rows,
        // Écart descriptif entre pourcentages observés du même
        // libellé de domaine (pas un écart de scores bruts globaux).
        percentSpreadPoints: round1(Math.max(...percents) - Math.min(...percents)),
        warning: 'Même libellé de domaine, mais items, difficulté, barèmes et '
          + 'populations différents selon l’instrument : cet écart de '
          + 'pourcentage de réussite observée est descriptif, il ne prouve '
          + 'ni équivalence des domaines ni évolution d’intelligence.',
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
}

/**
 * Comparaison inter-instruments complète.
 * Renvoie notamment : comparable (>= 2 instruments avec résultats),
 * emptyReason honnête sinon, instruments (historique complet
 * préservé, du plus récent au plus ancien), domainComparisons,
 * warnings (populations, statuts), rules. Aucun écart brut global,
 * aucune moyenne de QI, aucune équivalence n'existent dans la
 * structure renvoyée.
 */
export function buildInstrumentComparison(input = {}) {
  const instruments = collectInstrumentResults(input);
  const comparable = instruments.length >= 2;

  const warnings = [];
  const populations = [...new Set(instruments
    .map((i) => i.latest?.normativePopulation).filter(Boolean))];
  if (comparable && populations.length > 1) {
    warnings.push('Populations normatives différentes ou inconnues selon '
      + 'l’instrument : les résultats ne se situent pas par rapport au '
      + 'même groupe de référence.');
  }
  const statusKinds = [...new Set(instruments
    .map((i) => i.latest?.statusKind).filter(Boolean))];
  if (comparable && statusKinds.length > 1) {
    warnings.push('Statuts de résultats différents (validé / expérimental / '
      + 'brut / importé-déclaré) : ils sont distingués visiblement et ne '
      + 'doivent pas être lus comme une même échelle.');
  }
  if (instruments.some((i) => i.latest?.iq?.available)) {
    warnings.push('Un QI importé-déclaré est lu dans la table normative '
      + 'importée avec le questionnaire : provenance et droits déclarés '
      + 'par l’utilisateur, non vérifiés par NOETIQ, et jamais moyenné '
      + 'avec un autre résultat.');
  }

  return {
    comparable,
    instrumentCount: instruments.length,
    totalResults: instruments.reduce((s, i) => s + i.resultCount, 0),
    emptyReason: comparable ? null
      : instruments.length === 0
        ? 'Aucun résultat stocké pour l’instant : termine un test NOETIQ ou la passation d’un questionnaire importé validé, puis reviens comparer.'
        : 'Un seul instrument a des résultats stockés pour l’instant : la comparaison inter-instruments exige au moins deux instruments différents avec des résultats réels.',
    instruments,
    domainComparisons: comparable ? domainComparisons(instruments) : [],
    warnings,
    rules: [...COMPARISON_RULES],
  };
}
