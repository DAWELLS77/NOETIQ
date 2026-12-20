// Mémoire avancée + attention (étapes 34-35) — logique pure, aucun DOM.
// Agrégation des performances par type de mémoire (10) et par sous-module
// d'attention (3), métriques d'attention soutenue (exactitude, temps,
// variabilité, omissions, fausses détections), métriques de flexibilité
// (persévération, coût de changement) et rapport structuré descriptif.
//
// DÉCISION DOMAINE (rattachement, radar 6 axes INCHANGÉ) :
// - les 10 types de mémoire avancée restent dans le domaine 'memory'
//   (sous-catégories = types), famille 'memory' ;
// - attention sélective et soutenue → domaine 'speed' (sous-catégories),
//   famille 'speed' : ce sont des détections chronométrées, proches de
//   la recherche de symboles existante ;
// - flexibilité → domaine 'logic' (sous-catégorie), famille 'speed'
//   (passation chronométrée, avance automatique) : changer de règle
//   relève du raisonnement plus que de la vitesse pure, et la mettre en
//   'speed' gonflerait ce domaine d'items de raisonnement ;
// - EN PLUS, une section dédiée « Mémoire & attention » dans le profil /
//   le rapport, alimentée par buildMemoryAttentionReport() : c'est elle
//   qui montre le détail par type/sous-module, sans créer de 7e axe ni
//   modifier scoring.js DOMAINS, le radar ou l'indice expérimental.
// Conséquence à connaître : une évaluation par domaine tirera la
// flexibilité dans les sections 'logic' servies par la famille 'speed'
// (poolFor filtre famille + domaine) — le coordinateur doit vérifier
// qu'une telle section existe ou servir la flexibilité via la section
// dédiée / un parcours, sinon ces items ne sortiront qu'en test famille.
//
// ENTRÉES acceptées (détails d'historique, deux formes) :
// 1. forme summarize() : { question: {...instance}, answer, correct, responseMs }
// 2. forme historique stockée (storage cleanDetail) :
//    { questionId, category, subcategory, domain, family, level, correct,
//      given (libellé), expected, responseMs }
// La classification se fait par memoryType/attentionModule si présents,
// sinon par questionId via les banques (import ci-dessous), sinon par
// libellé de sous-catégorie/catégorie. Les champs enrichis optionnels
// (isTarget, response, trialType, previousRuleAnswer, givenIndex…) sont
// lus s'ils existent ; à défaut, ils sont retrouvés dans la définition.
// Aucune de ces métriques n'est clinique : voir WARNINGS.

import { memoryAdvancedBank, MEMORY_TYPES } from './data/memory-advanced.js';
import { attentionBank, ATTENTION_MODULES, ATTENTION_CLINICAL_WARNING } from './data/attention.js';

export { MEMORY_TYPES, ATTENTION_MODULES, ATTENTION_CLINICAL_WARNING };

export const MEMORY_WARNING =
  'Ces exercices de mémoire sont des entraînements : ils ne mesurent pas ' +
  'cliniquement la mémoire, ne posent aucun diagnostic et ne sont comparés ' +
  'à aucune norme. Le rappel différé dépend aussi du délai réel et des ' +
  'exercices intermédiaires, qui doivent être rapportés avec le résultat.';

export const FLEXIBILITY_WARNING =
  'La flexibilité mesurée ici (changement de règle, persévération) est un ' +
  'indicateur d’entraînement, pas une mesure clinique des fonctions ' +
  'exécutives : aucun seuil, aucune norme, aucun diagnostic.';

export const WARNINGS = {
  memory: MEMORY_WARNING,
  attention: ATTENTION_CLINICAL_WARNING,
  flexibility: FLEXIBILITY_WARNING,
  general:
    'Résultats descriptifs d’entraînement, sans normes ni percentiles : ' +
    'à lire comme des repères personnels dans le temps, jamais comme un ' +
    'diagnostic ou un score clinique.',
};

export const DOMAIN_MAPPING = {
  memoryTypes: { family: 'memory', domain: 'memory', detail: 'sous-catégories par type (10)' },
  selective: { family: 'speed', domain: 'speed', detail: 'sous-catégorie Attention sélective' },
  sustained: { family: 'speed', domain: 'speed', detail: 'sous-catégorie Attention soutenue' },
  flexibility: { family: 'speed', domain: 'logic', detail: 'sous-catégorie Flexibilité cognitive' },
  radarAxes: 6,
  dedicatedSection: 'Mémoire & attention (rapport buildMemoryAttentionReport)',
};

const BANK_BY_ID = new Map(
  [...memoryAdvancedBank, ...attentionBank].map((q) => [q.id, q]),
);
const MEMORY_LABEL_TO_ID = Object.fromEntries(MEMORY_TYPES.map((t) => [t.label, t.id]));
const ATTENTION_LABEL_TO_ID = Object.fromEntries(ATTENTION_MODULES.map((m) => [m.label, m.id]));

/* ---------- Normalisation des détails ---------- */

function finiteMs(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

// Ramène les deux formes de détail à un enregistrement unique enrichi
// depuis la banque (type de mémoire, module, règle précédente, cible…).
export function normalizeDetail(detail) {
  if (!detail || typeof detail !== 'object') return null;
  const q = detail.question && typeof detail.question === 'object' ? detail.question : detail;
  const id = q.id || detail.questionId || null;
  const def = (id && BANK_BY_ID.get(id)) || {};
  const subcategory = q.subcategory || detail.subcategory || def.subcategory || null;
  const category = q.category || detail.category || def.category || null;
  const memoryType = q.memoryType || detail.memoryType || def.memoryType
    || MEMORY_LABEL_TO_ID[subcategory] || MEMORY_LABEL_TO_ID[category] || null;
  const attentionModule = q.attentionModule || detail.attentionModule || def.attentionModule
    || ATTENTION_LABEL_TO_ID[subcategory] || ATTENTION_LABEL_TO_ID[category] || null;
  const choices = Array.isArray(q.choices) ? q.choices : (def.choices || null);
  let givenIndex = null;
  if (typeof detail.answer === 'number') givenIndex = detail.answer;
  else if (typeof detail.givenIndex === 'number') givenIndex = detail.givenIndex;
  else if (typeof q.givenIndex === 'number') givenIndex = q.givenIndex;
  else if (typeof detail.given === 'string' && choices) {
    const idx = choices.findIndex((c) => (c.label ?? String(c)) === detail.given);
    if (idx >= 0) givenIndex = idx;
  }
  return {
    id,
    memoryType,
    attentionModule,
    level: q.level || detail.level || def.level || null,
    domain: q.domain || detail.domain || def.domain || null,
    family: q.family || detail.family || def.family || null,
    correct: detail.correct === true,
    responseMs: finiteMs(detail.responseMs ?? q.responseMs),
    givenIndex,
    given: detail.given ?? detail.answer ?? null,
    answerIndex: typeof q.answer === 'number' ? q.answer
      : (typeof def.answer === 'number' ? def.answer : null),
    // Flexibilité
    trialType: q.trialType || detail.trialType || def.trialType || null,
    previousRuleAnswer: typeof (q.previousRuleAnswer ?? detail.previousRuleAnswer) === 'number'
      ? (q.previousRuleAnswer ?? detail.previousRuleAnswer)
      : (typeof def.previousRuleAnswer === 'number' ? def.previousRuleAnswer : null),
    // Attention soutenue (essai de détection)
    isTarget: typeof (detail.isTarget ?? q.isTarget) === 'boolean'
      ? (detail.isTarget ?? q.isTarget) : null,
    response: detail.response ?? q.response ?? null,
    responded: typeof detail.responded === 'boolean' ? detail.responded : null,
    practice: q.practice === true || detail.practice === true,
    deferredPhase: q.deferredPhase || detail.deferredPhase || def.deferredPhase || null,
  };
}

export function normalizeDetails(details = []) {
  return (Array.isArray(details) ? details : [])
    .map(normalizeDetail).filter(Boolean)
    .filter((d) => !d.practice && d.deferredPhase !== 'presentation');
}

/* ---------- Statistiques de base ---------- */

export function mean(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
export function median(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x))
    .sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}
// Écart-type d'échantillon (n−1) ; null si moins de 2 valeurs.
export function stdDev(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x));
  if (v.length < 2) return null;
  const m = mean(v);
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
}

function bucket(records) {
  const total = records.length;
  const correct = records.filter((d) => d.correct).length;
  const times = records.map((d) => d.responseMs).filter((x) => x !== null);
  const correctTimes = records.filter((d) => d.correct)
    .map((d) => d.responseMs).filter((x) => x !== null);
  const byLevel = {};
  for (const d of records) {
    if (!d.level) continue;
    byLevel[d.level] = byLevel[d.level] || { correct: 0, total: 0 };
    byLevel[d.level].total += 1;
    if (d.correct) byLevel[d.level].correct += 1;
  }
  for (const b of Object.values(byLevel)) {
    b.percent = b.total ? Math.round((b.correct / b.total) * 100) : null;
  }
  return {
    total, correct, wrong: total - correct,
    percent: total ? Math.round((correct / total) * 100) : null,
    avgMs: mean(times), medianMs: median(times),
    avgCorrectMs: mean(correctTimes), timed: times.length, byLevel,
  };
}

/* ---------- Agrégations par type / sous-module ---------- */

export function aggregateByMemoryType(details = []) {
  const records = normalizeDetails(details).filter((d) => d.memoryType);
  return MEMORY_TYPES.map((t) => ({
    id: t.id, label: t.label, description: t.description,
    ...bucket(records.filter((d) => d.memoryType === t.id)),
  }));
}

export function aggregateByAttentionModule(details = []) {
  const records = normalizeDetails(details).filter((d) => d.attentionModule);
  return ATTENTION_MODULES.map((m) => ({
    id: m.id, label: m.label, domain: m.domain, description: m.description,
    ...bucket(records.filter((d) => d.attentionModule === m.id)),
  }));
}

/* ---------- Attention soutenue : métriques d'essais de détection ----------
   Entrée : détails d'ESSAIS (un par élément de série), chacun avec
   isTarget (booléen) et, au choix :
     - response : 'target' | 'non-target' | null (pas de réponse), ou
     - responded : booléen (réponse « cible » émise ou non), ou
     - correct seul (déduit : cible manquée = omission,
       non-cible signalée = fausse détection).
   Un détail de BLOC portant trials:[{isTarget, response, responseMs,
   correct}…] est déplié automatiquement.
   omission        = cible non signalée (y compris sans réponse) ;
   fausse détection= non-cible signalée comme cible.
   Temps : sur les réponses émises ; avgCorrectMs/medianCorrectMs sur
   les détections correctes. Variabilité : écart-type d'échantillon et
   coefficient de variation (écart-type / moyenne) des temps de réponse. */
function sustainedTrials(details) {
  const trials = [];
  for (const detail of Array.isArray(details) ? details : []) {
    if (detail && Array.isArray(detail.trials)) {
      for (const t of detail.trials) trials.push({ ...t, attentionModule: 'sustained' });
    } else if (detail && detail.question && Array.isArray(detail.question.trials)) {
      for (const t of detail.question.trials) trials.push({ ...t, attentionModule: 'sustained' });
    } else {
      trials.push(detail);
    }
  }
  return normalizeDetails(trials)
    .filter((d) => d.attentionModule === 'sustained' && typeof d.isTarget === 'boolean');
}

export function sustainedMetrics(details = []) {
  const trials = sustainedTrials(details);
  let hits = 0; let omissions = 0; let falseDetections = 0; let correctRejections = 0;
  const responseTimes = [];
  const hitTimes = [];
  for (const t of trials) {
    let signaled;
    if (t.response === 'target') signaled = true;
    else if (t.response === 'non-target' || t.response === null && t.responded === false) signaled = false;
    else if (typeof t.responded === 'boolean') signaled = t.responded;
    else signaled = t.isTarget ? t.correct : !t.correct;
    if (t.isTarget && signaled) { hits += 1; if (t.responseMs !== null) hitTimes.push(t.responseMs); }
    else if (t.isTarget && !signaled) omissions += 1;
    else if (!t.isTarget && signaled) falseDetections += 1;
    else correctRejections += 1;
    if (signaled && t.responseMs !== null) responseTimes.push(t.responseMs);
  }
  const targets = hits + omissions;
  const nonTargets = falseDetections + correctRejections;
  const total = trials.length;
  const avgMs = mean(responseTimes);
  const sdMs = stdDev(responseTimes);
  // Vigilance : exactitude première moitié vs seconde moitié (ordre conservé).
  const half = Math.floor(total / 2);
  const acc = (slice) => (slice.length
    ? slice.filter((t) => t.correct).length / slice.length : null);
  return {
    trials: total, targets, nonTargets,
    hits, omissions, falseDetections, correctRejections,
    accuracy: total ? (hits + correctRejections) / total : null,
    hitRate: targets ? hits / targets : null,
    omissionRate: targets ? omissions / targets : null,
    falseDetectionRate: nonTargets ? falseDetections / nonTargets : null,
    avgMs, medianMs: median(responseTimes),
    avgCorrectMs: mean(hitTimes), medianCorrectMs: median(hitTimes),
    stdDevMs: sdMs,
    coefficientOfVariation: avgMs && sdMs !== null ? sdMs / avgMs : null,
    timedResponses: responseTimes.length,
    firstHalfAccuracy: acc(trials.slice(0, half)),
    secondHalfAccuracy: acc(trials.slice(half)),
  };
}

/* ---------- Flexibilité : persévération et coût de changement ----------
   Opportunité de persévération : essai 'switch' où le choix conforme à
   l'ancienne règle (previousRuleAnswer) existe et diffère de la bonne
   réponse. Erreur de persévération : réponse donnée = previousRuleAnswer.
   taux = erreurs de persévération / opportunités (null sans opportunité
   ou sans réponse identifiable).
   Coût de changement : temps moyen des essais switch réussis moins
   temps moyen des essais repeat réussis (null si l'un des deux manque) ;
   idem en exactitude (repeat − switch). Descriptif, non clinique. */
export function flexibilityMetrics(details = []) {
  const records = normalizeDetails(details)
    .filter((d) => d.attentionModule === 'flexibility');
  const switches = records.filter((d) => d.trialType === 'switch');
  const repeats = records.filter((d) => d.trialType === 'repeat');
  const opportunities = switches.filter((d) =>
    typeof d.previousRuleAnswer === 'number'
    && d.previousRuleAnswer !== d.answerIndex
    && typeof d.givenIndex === 'number');
  const perseverationErrors = opportunities
    .filter((d) => d.givenIndex === d.previousRuleAnswer).length;
  const switchBucket = bucket(switches);
  const repeatBucket = bucket(repeats);
  const switchCostMs = switchBucket.avgCorrectMs !== null && repeatBucket.avgCorrectMs !== null
    ? switchBucket.avgCorrectMs - repeatBucket.avgCorrectMs : null;
  return {
    total: records.length,
    switch: switchBucket,
    repeat: repeatBucket,
    opportunities: opportunities.length,
    perseverationErrors,
    perseverationRate: opportunities.length
      ? perseverationErrors / opportunities.length : null,
    switchCostMs,
    accuracyCost: switchBucket.percent !== null && repeatBucket.percent !== null
      ? (repeatBucket.percent - switchBucket.percent) / 100 : null,
  };
}

/* ---------- Rappel différé : score partiel du rappel libre ----------
   Comparaison mot à mot (insensible casse/accents) entre les mots
   rappelés et les mots cibles : retrouvés, intrusions (mots non
   présentés), omissions. L'ordre est rapporté à part (orderPreserved)
   car le rappel libre ne l'exige pas, contrairement à la correction
   tout-ou-rien du type 'sequence'. */
const foldWord = (w) => String(w ?? '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
export function scoreDeferredRecall(recalled, targetWords = []) {
  const recalledWords = (Array.isArray(recalled)
    ? recalled : String(recalled ?? '').split(/[\s,;·]+/))
    .map(foldWord).filter(Boolean);
  const targets = targetWords.map(foldWord).filter(Boolean);
  const targetSet = new Set(targets);
  const recalledSet = new Set(recalledWords);
  const hits = targets.filter((w) => recalledSet.has(w));
  const intrusions = recalledWords.filter((w) => !targetSet.has(w));
  const omissions = targets.filter((w) => !recalledSet.has(w));
  const recalledHitsInOrder = recalledWords.filter((w) => targetSet.has(w));
  return {
    targetCount: targets.length,
    recalledCount: recalledWords.length,
    hits: hits.length, hitWords: hits,
    intrusions: intrusions.length, intrusionWords: intrusions,
    omissions: omissions.length, omissionWords: omissions,
    recallRate: targets.length ? hits.length / targets.length : null,
    orderPreserved: JSON.stringify(recalledHitsInOrder) === JSON.stringify(hits),
  };
}

/* ---------- Rapport structuré ---------- */

export function buildMemoryAttentionReport(details = []) {
  const records = normalizeDetails(details);
  const memoryByType = aggregateByMemoryType(details);
  const attentionByModule = aggregateByAttentionModule(details);
  const sustained = sustainedMetrics(details);
  const flexibility = flexibilityMetrics(details);
  const memoryRecords = records.filter((d) => d.memoryType);
  const attentionRecords = records.filter((d) => d.attentionModule);
  const notes = [];
  const testedTypes = memoryByType.filter((t) => t.total > 0);
  if (testedTypes.length) {
    const best = [...testedTypes].sort((a, b) => b.percent - a.percent)[0];
    const weakest = [...testedTypes].sort((a, b) => a.percent - b.percent)[0];
    notes.push(`Type de mémoire le plus réussi sur ces exercices : ${best.label} (${best.percent} %, ${best.correct}/${best.total}).`);
    if (weakest.id !== best.id) {
      notes.push(`Type de mémoire le moins réussi sur ces exercices : ${weakest.label} (${weakest.percent} %, ${weakest.correct}/${weakest.total}).`);
    }
  }
  if (sustained.trials > 0) {
    notes.push(`Attention soutenue : ${sustained.hits}/${sustained.targets} cibles détectées, ${sustained.omissions} omission(s), ${sustained.falseDetections} fausse(s) détection(s) sur ${sustained.trials} essais.`);
  }
  if (flexibility.opportunities > 0) {
    notes.push(`Flexibilité : ${flexibility.perseverationErrors} erreur(s) de persévération sur ${flexibility.opportunities} opportunité(s) de changement de règle.`);
  }
  const smallSample = records.length < 5;
  if (smallSample) {
    notes.push('Effectif faible : ces repères reposent sur très peu d’exercices et varient beaucoup d’une passation à l’autre.');
  }
  return {
    generatedFrom: {
      details: records.length,
      memoryDetails: memoryRecords.length,
      attentionDetails: attentionRecords.length,
      smallSample,
    },
    memory: { byType: memoryByType, overall: bucket(memoryRecords) },
    attention: {
      byModule: attentionByModule,
      overall: bucket(attentionRecords),
      sustained,
      flexibility,
    },
    domainMapping: DOMAIN_MAPPING,
    notes,
    warnings: [WARNINGS.general, WARNINGS.memory, WARNINGS.attention, WARNINGS.flexibility],
  };
}
