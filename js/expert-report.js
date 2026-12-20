// Étape 42 — Rapport expert descriptif (module pur, sans DOM).
//
// Construit, depuis une entrée d'historique, un rapport en 12
// sections et des commentaires UNIQUEMENT fondés sur les données
// observées pendant cette session : chaque commentaire cite sa
// base (effectifs, pourcentages, temps) et n'est produit que si
// les seuils documentés ci-dessous sont atteints.
//
// Garde-fous non négociables :
//   - aucun QI, aucun percentile, aucun score standardisé inventé :
//     seul l'indice expérimental 0-100 déjà stocké est repris, et
//     seulement s'il existe ;
//   - aucun vocabulaire clinique dans les commentaires (voir
//     FORBIDDEN_REPORT_TERMS ; un filtre de sécurité écarte tout
//     commentaire qui en contiendrait) ;
//   - ce n'est pas une administration officielle WAIS ou WISC :
//     exercices originaux, domaines inspirés, aucune norme ;
//   - robustesse aux anciennes entrées partielles : un champ absent
//     (details, profile, byDomain, bySubcategory,
//     sessionConditions, behavior…) donne « non enregistré »,
//     jamais une valeur reconstruite ou supposée.
import { DOMAINS } from './scoring.js';
import { ERROR_TYPES } from './analysis.js';
import { analyzeFatigue } from './fatigue.js';

/* ---------- Les 12 sections, dans l'ordre ---------- */

export const EXPERT_REPORT_SECTIONS = [
  { id: 'identification', title: 'Identification de la session' },
  { id: 'conditions', title: 'Conditions de passation' },
  { id: 'resume', title: 'Résumé général' },
  { id: 'domaines', title: 'Résultats par domaine' },
  { id: 'sous-epreuves', title: 'Résultats par sous-épreuve' },
  { id: 'precision', title: 'Analyse de la précision' },
  { id: 'vitesse', title: 'Analyse de la vitesse' },
  { id: 'erreurs', title: 'Analyse des erreurs' },
  { id: 'memoire', title: 'Analyse de la mémoire' },
  { id: 'raisonnement', title: 'Analyse du raisonnement' },
  { id: 'performances-temps', title: 'Performances dans le temps' },
  { id: 'limites', title: 'Limites méthodologiques' },
];

/* ---------- Seuils des commentaires (documentés) ---------- */
// Un commentaire comparatif n'est émis que si l'écart ET les
// effectifs dépassent ces seuils : sur de petits effectifs, un
// écart de pourcentage peut tenir à une seule question.
export const COMMENT_THRESHOLDS = {
  // Écart minimal (points de %) entre deux domaines pour les comparer.
  domainGapPoints: 15,
  // Effectif minimal par domaine pour entrer dans une comparaison.
  minItemsPerDomain: 2,
  // Effectif minimal de réponses chronométrées par groupe
  // (bonnes réponses / erreurs) pour comparer leurs temps moyens.
  minTimedPerGroup: 2,
  // Un type d'erreur n'est dit « le plus fréquent » que s'il compte
  // au moins ce nombre d'erreurs classées…
  errorTypeMinCount: 2,
  // …et au moins cette part (%) des erreurs classées.
  errorTypeMinSharePercent: 34,
  // Écart minimal (points de %) entre premier et dernier tiers
  // pour commenter une variation au fil de la passation.
  variationPoints: 10,
  // Nombre minimal de questions détaillées pour découper en tiers.
  minDetailsForVariation: 6,
  // Effectif minimal du domaine mémoire pour un commentaire dédié.
  memoryMinItems: 2,
  // Effectif minimal cumulé des domaines de raisonnement pour un
  // commentaire dédié.
  reasoningMinItems: 4,
};

/* ---------- Vocabulaire interdit dans les commentaires ---------- */
// Termes cliniques ou normatifs : ils n'ont pas leur place dans un
// commentaire descriptif d'entraînement. Le mot « diagnostic » ne
// peut apparaître que dans une négation de la section Limites,
// jamais dans un commentaire. « normal »/« anormal » sont interdits
// au sens clinique ; par prudence, le filtre les écarte partout
// dans les commentaires (y compris « session normale »).
export const FORBIDDEN_REPORT_TERMS = [
  'diagnostic',
  'trouble',
  'pathologie',
  'pathologique',
  'déficit',
  'deficit',
  'retard mental',
  'QI clinique',
  'normal',
  'anormal',
  'maladie',
  'handicap',
  'déficience',
  'deficience',
  'incapacité',
  'incapacite',
  'inapte',
  'surdoué',
  'surdoue',
  'haut potentiel',
  'percentile',
];

function normalizeForCheck(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const FORBIDDEN_NORMALIZED = FORBIDDEN_REPORT_TERMS.map(normalizeForCheck);

function containsForbiddenTerm(text) {
  const normalized = normalizeForCheck(text);
  return FORBIDDEN_NORMALIZED.some((term) => normalized.includes(term));
}

/* ---------- Petits utilitaires purs ---------- */

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

// Nombre fini coercé, sinon null (jamais de valeur inventée).
function finiteOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function intOrNull(v) {
  const n = finiteOrNull(v);
  return n === null ? null : Math.round(n);
}

function clampPercent(v) {
  const n = finiteOrNull(v);
  return n === null ? null : Math.max(0, Math.min(100, Math.round(n)));
}

function percentOf(correct, total) {
  return total > 0 ? Math.round((correct / total) * 100) : null;
}

function mean(values) {
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

function formatMs(ms) {
  const n = finiteOrNull(ms);
  if (n === null) return 'non enregistré';
  if (n < 1000) return `${Math.round(n)} ms`;
  const s = n / 1000;
  if (s < 60) return `${s.toFixed(1).replace('.', ',')} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return `${m} min ${String(r).padStart(2, '0')} s`;
}

function formatDate(value) {
  if (typeof value !== 'string' || !value) return null;
  const d = new Date(value);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
}

const DOMAIN_NAME = Object.fromEntries(DOMAINS.map((d) => [d.id, d.name]));
const ERROR_TYPE_NAME = Object.fromEntries(ERROR_TYPES.map((t) => [t.id, t.name]));
// Domaines de raisonnement (hors mémoire et vitesse, traités à part).
const REASONING_DOMAIN_IDS = ['logic', 'numeric', 'verbal', 'spatial'];

/* ---------- Normalisation de l'entrée ---------- */

// Détails notés uniquement : l'entraînement et les modules
// expérimentaux exclus du scoring ne font pas partie du rapport.
function scoredDetails(entry) {
  if (!Array.isArray(entry.details)) return null;
  return entry.details.filter(
    (d) => isPlainObject(d) && d.practice !== true && d.excludeFromScoring !== true);
}

function isNoAnswer(detail) {
  const given = detail.given;
  if (given === null || given === undefined) return true;
  if (Array.isArray(given)) return given.length === 0;
  const text = String(given).trim().toLowerCase();
  return text === '' || text === 'sans réponse' || text === 'sans reponse';
}

// Ligne de tableau homogène : { id?, label, correct, total,
// percent, avgMs } — percent recalculé depuis les effectifs quand
// ils existent, avgMs null si inconnu.
function makeRow({ id = null, label, correct, total, percent, avgMs }) {
  const totalInt = Math.max(0, intOrNull(total) ?? 0);
  const correctInt = Math.max(0, Math.min(totalInt, intOrNull(correct) ?? 0));
  return {
    ...(id ? { id } : {}),
    label: String(label ?? '').slice(0, 120) || 'Sans libellé',
    correct: correctInt,
    total: totalInt,
    percent: totalInt > 0 ? percentOf(correctInt, totalInt) : clampPercent(percent),
    avgMs: finiteOrNull(avgMs) !== null && Number(avgMs) >= 0
      ? Math.round(Number(avgMs)) : null,
  };
}

// Agrège des détails par clé (domaine, sous-catégorie, niveau…).
function aggregateDetails(details, keyFn, labelFn) {
  const buckets = new Map();
  for (const d of details) {
    const key = keyFn(d);
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, { correct: 0, total: 0, times: [] });
    const b = buckets.get(key);
    b.total += 1;
    if (d.correct === true) b.correct += 1;
    const ms = finiteOrNull(d.responseMs);
    if (ms !== null && ms >= 0) b.times.push(ms);
  }
  return [...buckets.entries()].map(([key, b]) => makeRow({
    id: key,
    label: labelFn(key),
    correct: b.correct,
    total: b.total,
    avgMs: mean(b.times),
  }));
}

// Lignes par domaine : profile d'abord, sinon byDomain, sinon
// agrégation des détails. null si aucune source (non enregistré).
function domainRows(entry, details) {
  if (Array.isArray(entry.profile) && entry.profile.length) {
    return entry.profile.filter(isPlainObject).map((p) => makeRow({
      id: typeof p.id === 'string' ? p.id : null,
      label: (typeof p.name === 'string' && p.name) || DOMAIN_NAME[p.id] || p.id,
      correct: p.correct,
      total: p.total,
      percent: p.percent,
      avgMs: p.avgMs,
    }));
  }
  if (isPlainObject(entry.byDomain) && Object.keys(entry.byDomain).length) {
    return Object.entries(entry.byDomain)
      .filter(([, v]) => isPlainObject(v))
      .map(([id, v]) => makeRow({
        id,
        label: DOMAIN_NAME[id] || id,
        correct: v.correct,
        total: v.total,
        percent: v.percent,
        avgMs: v.avgMs,
      }));
  }
  if (details && details.length) {
    const rows = aggregateDetails(
      details,
      (d) => (typeof d.domain === 'string' && d.domain ? d.domain : null),
      (id) => DOMAIN_NAME[id] || id);
    return rows.length ? rows : null;
  }
  return null;
}

// Lignes par sous-épreuve : bySubcategory d'abord, sinon détails.
function subcategoryRows(entry, details) {
  if (isPlainObject(entry.bySubcategory) && Object.keys(entry.bySubcategory).length) {
    return Object.entries(entry.bySubcategory)
      .filter(([, v]) => isPlainObject(v))
      .map(([label, v]) => makeRow({
        label,
        correct: v.correct,
        total: v.total,
        percent: v.percent,
        avgMs: v.avgMs,
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  }
  if (details && details.length) {
    const rows = aggregateDetails(
      details,
      (d) => {
        const key = (typeof d.subcategory === 'string' && d.subcategory)
          || (typeof d.category === 'string' && d.category) || null;
        return key;
      },
      (key) => key);
    return rows.length
      ? rows.sort((a, b) => a.label.localeCompare(b.label, 'fr'))
      : null;
  }
  return null;
}

// Comptage des types d'erreur ENREGISTRÉS (details.errorType).
// Sans errorType, rien n'est reclassé après coup : la section le dit.
function errorTypeCounts(details) {
  if (!details) return null;
  const counts = new Map();
  let classified = 0;
  for (const d of details) {
    if (d.correct === true) continue;
    if (typeof d.errorType !== 'string' || !d.errorType) continue;
    const id = d.errorType.slice(0, 50);
    counts.set(id, (counts.get(id) || 0) + 1);
    classified += 1;
  }
  return {
    classified,
    rows: [...counts.entries()]
      .map(([id, count]) => ({ id, label: ERROR_TYPE_NAME[id] || id, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr')),
  };
}

/* ---------- Construction du rapport ---------- */

export function buildExpertReport(entry) {
  const e = isPlainObject(entry) ? entry : {};
  const details = scoredDetails(e);
  const hasDetails = Boolean(details && details.length);

  // Totaux : détails d'abord (ils font foi), sinon champs stockés.
  let total = null;
  let correct = null;
  if (hasDetails) {
    total = details.length;
    correct = details.filter((d) => d.correct === true).length;
  } else {
    total = intOrNull(e.total);
    correct = intOrNull(e.correct);
    if (total !== null && correct !== null) {
      correct = Math.max(0, Math.min(total, correct));
    }
  }
  const wrong = total !== null && correct !== null ? total - correct : intOrNull(e.wrong);
  const percent = total !== null && correct !== null && total > 0
    ? percentOf(correct, total)
    : clampPercent(e.percent);
  const experimentalIndex = clampPercent(e.experimentalIndex);
  const durationMs = finiteOrNull(e.durationMs);
  const avgMs = finiteOrNull(e.avgMs);

  const domains = domainRows(e, details);
  const testedDomains = (domains || []).filter((r) => r.total > 0);
  const subcategories = subcategoryRows(e, details);
  const errors = errorTypeCounts(details);
  const noAnswerCount = hasDetails ? details.filter(isNoAnswer).length : null;

  // Temps bonnes réponses vs erreurs, depuis les détails.
  const timedCorrect = hasDetails
    ? details.filter((d) => d.correct === true && finiteOrNull(d.responseMs) !== null)
    : [];
  const timedWrong = hasDetails
    ? details.filter((d) => d.correct !== true && finiteOrNull(d.responseMs) !== null)
    : [];
  const avgCorrectMs = mean(timedCorrect.map((d) => Number(d.responseMs)));
  const avgWrongMs = mean(timedWrong.map((d) => Number(d.responseMs)));

  // Variation début/fin : réutilise l'analyse descriptive par tiers
  // (étape 40), qui normalise par difficulté quand c'est possible.
  const fatigue = hasDetails ? analyzeFatigue(e) : null;
  const firstThird = fatigue && fatigue.segments.length === 3 ? fatigue.segments[0] : null;
  const lastThird = fatigue && fatigue.segments.length === 3 ? fatigue.segments[2] : null;

  const conditions = isPlainObject(e.sessionConditions) ? e.sessionConditions : null;
  const assessment = conditions && isPlainObject(conditions.assessment)
    ? conditions.assessment : null;
  const journal = conditions && isPlainObject(conditions.journal)
    ? conditions.journal : null;
  const behavior = isPlainObject(e.behavior) && e.behavior.recorded === true
    ? e.behavior : null;

  const memoryRow = testedDomains.find((r) => r.id === 'memory') || null;
  const reasoningRows = testedDomains.filter((r) => REASONING_DOMAIN_IDS.includes(r.id));
  const reasoningTotal = reasoningRows.reduce((s, r) => s + r.total, 0);
  const reasoningCorrect = reasoningRows.reduce((s, r) => s + r.correct, 0);

  /* ----- Sections ----- */
  const sectionsById = {};

  const identificationLines = [];
  identificationLines.push(typeof e.title === 'string' && e.title
    ? `Évaluation : ${e.title.slice(0, 200)}`
    : 'Intitulé de l’évaluation : non enregistré');
  const dateLabel = formatDate(e.date);
  identificationLines.push(dateLabel
    ? `Date de la session : ${dateLabel}`
    : 'Date de la session : non enregistrée');
  identificationLines.push(e.mode === 'child'
    ? 'Parcours : Enfant'
    : e.mode === 'adult' ? 'Parcours : Adulte' : 'Parcours : non enregistré');
  const difficultyLabels = { standard: 'Standard', adaptive: 'Adaptatif', expert: 'Expert' };
  identificationLines.push(difficultyLabels[e.difficultyMode]
    ? `Mode de difficulté : ${difficultyLabels[e.difficultyMode]}`
    : 'Mode de difficulté : non enregistré');
  if (typeof e.participantPseudonym === 'string' && e.participantPseudonym) {
    identificationLines.push(`Participant (pseudonyme) : ${e.participantPseudonym.slice(0, 40)}`);
  }
  if (typeof e.formId === 'string' && e.formId) {
    identificationLines.push(
      `Forme parallèle : forme ${e.formId.slice(0, 10)} ` +
      '(équivalence avec les autres formes non démontrée empiriquement)');
  }
  identificationLines.push(typeof e.scoringVersion === 'string' && e.scoringVersion
    ? `Version de notation : ${e.scoringVersion.slice(0, 100)}`
    : 'Version de notation : non enregistrée (ancienne entrée)');
  identificationLines.push(
    "Session d'entraînement NOETIQ, exercices originaux : il ne s'agit " +
    "pas d'une administration officielle WAIS ou WISC.");
  sectionsById.identification = { lines: identificationLines };

  const conditionLines = [];
  if (!conditions) {
    conditionLines.push(
      'Conditions de passation : non enregistrées pour cette session ' +
      '(évaluation antérieure à leur enregistrement, ou enregistrement ' +
      'désactivé). Elles ne sont pas supposées bonnes.');
  } else {
    if (assessment && typeof assessment.label === 'string' && assessment.label) {
      conditionLines.push(`Statut de la session : ${assessment.label.slice(0, 120)}`);
      const reasons = Array.isArray(assessment.reasons)
        ? assessment.reasons.filter((r) => typeof r === 'string') : [];
      for (const reason of reasons.slice(0, 6)) {
        conditionLines.push(`— ${reason.slice(0, 300)}`);
      }
      conditionLines.push(
        'Ce statut qualifie la session, pas la personne, et ne ' +
        'disqualifie rien automatiquement.');
    } else {
      conditionLines.push('Statut de la session : non enregistré.');
    }
    if (journal && journal.recorded === true) {
      const eventCount = Array.isArray(journal.events) ? journal.events.length : 0;
      conditionLines.push(eventCount
        ? `Journal technique : ${eventCount} événement(s) enregistré(s) pendant la passation (onglet masqué, pause, connexion…).`
        : 'Journal technique : aucun événement technique pendant la passation.');
    } else {
      conditionLines.push('Journal technique : non enregistré.');
    }
  }
  if (behavior) {
    conditionLines.push(
      `Comportement observable enregistré : ${intOrNull(behavior.totalChanges) ?? 0} ` +
      `changement(s) de réponse, ${intOrNull(behavior.ignoredCount) ?? 0} question(s) ` +
      `sans réponse, ${intOrNull(behavior.backNavigations) ?? 0} retour(s) en arrière, ` +
      `${intOrNull(behavior.interruptions) ?? 0} interruption(s) technique(s).`);
  } else {
    conditionLines.push('Comportement observable : non enregistré pour cette session.');
  }
  if (e.timeExpired === true) {
    conditionLines.push('Le temps imparti a expiré pendant la passation.');
  }
  sectionsById.conditions = { lines: conditionLines };

  const summaryLines = [];
  if (total !== null && correct !== null) {
    summaryLines.push(
      `Réussite globale : ${correct} bonne(s) réponse(s) sur ${total} ` +
      `(${percent} %), ${wrong ?? total - correct} erreur(s) ou sans réponse.`);
  } else if (percent !== null) {
    summaryLines.push(`Réussite globale enregistrée : ${percent} % (effectifs non enregistrés).`);
  } else {
    summaryLines.push('Résultat global : non enregistré.');
  }
  summaryLines.push(experimentalIndex !== null
    ? `Indice de performance expérimental : ${experimentalIndex} sur 100 ` +
      '(pondéré par difficulté). Ce n’est pas un QI : aucune norme ' +
      'calibrée n’est utilisée.'
    : 'Indice de performance expérimental : non enregistré.');
  summaryLines.push(durationMs !== null
    ? `Durée totale de la passation : ${formatMs(durationMs)}.`
    : 'Durée totale de la passation : non enregistrée.');
  summaryLines.push(testedDomains.length
    ? `Domaines couverts : ${testedDomains.map((r) => r.label).join(', ')}.`
    : 'Domaines couverts : non enregistrés.');
  sectionsById.resume = { lines: summaryLines };

  sectionsById.domaines = domains && domains.length
    ? {
      lines: testedDomains.length < domains.length
        ? ['Un domaine à 0 question n’a pas été couvert par cette passation : il est affiché pour mémoire, sans pourcentage interprétable.']
        : [],
      rows: domains,
    }
    : { lines: ['Résultats par domaine : non enregistrés pour cette session.'] };

  sectionsById['sous-epreuves'] = subcategories && subcategories.length
    ? {
      lines: [
        'Détail par sous-catégorie d’exercices. Les effectifs par ' +
        'sous-épreuve sont souvent petits : un pourcentage sur 1 ou 2 ' +
        'questions ne se compare pas à un pourcentage sur 10.',
      ],
      rows: subcategories,
    }
    : { lines: ['Résultats par sous-épreuve : non enregistrés pour cette session.'] };

  const precisionLines = [];
  if (total !== null && correct !== null && total > 0) {
    precisionLines.push(
      `Précision globale : ${correct}/${total} réponses justes, soit ${percent} %.`);
  } else {
    precisionLines.push('Précision globale : non enregistrée.');
  }
  if (noAnswerCount !== null) {
    precisionLines.push(noAnswerCount
      ? `Questions sans réponse : ${noAnswerCount} sur ${total} ` +
        '(à distinguer des réponses fausses réfléchies).'
      : 'Aucune question laissée sans réponse.');
  } else {
    precisionLines.push('Questions sans réponse : non enregistré (détail par question absent).');
  }
  const levelRows = hasDetails
    ? aggregateDetails(
      details,
      (d) => (typeof d.level === 'string' && d.level ? d.level : null),
      (key) => `Niveau ${key}`)
    : (isPlainObject(e.byLevel) && Object.keys(e.byLevel).length
      ? Object.entries(e.byLevel)
        .filter(([, v]) => isPlainObject(v))
        .map(([label, v]) => makeRow({
          label: `Niveau ${label}`, correct: v.correct, total: v.total,
          percent: v.percent, avgMs: v.avgMs,
        }))
      : null);
  if (!levelRows || !levelRows.length) {
    precisionLines.push('Précision par niveau de difficulté : non enregistrée.');
  }
  sectionsById.precision = {
    lines: precisionLines,
    ...(levelRows && levelRows.length ? { rows: levelRows } : {}),
  };

  const speedLines = [];
  const globalAvgMs = avgMs !== null ? avgMs
    : (hasDetails
      ? mean(details.map((d) => finiteOrNull(d.responseMs)).filter((v) => v !== null))
      : null);
  speedLines.push(globalAvgMs !== null
    ? `Temps moyen par question : ${formatMs(globalAvgMs)}.`
    : 'Temps moyen par question : non enregistré.');
  if (avgCorrectMs !== null) {
    speedLines.push(
      `Temps moyen des bonnes réponses : ${formatMs(avgCorrectMs)} ` +
      `(n=${timedCorrect.length}).`);
  }
  if (avgWrongMs !== null) {
    speedLines.push(
      `Temps moyen des erreurs : ${formatMs(avgWrongMs)} (n=${timedWrong.length}).`);
  }
  if (avgCorrectMs === null && avgWrongMs === null) {
    speedLines.push(
      'Temps des bonnes réponses et des erreurs : non enregistrés ' +
      '(détail chronométré par question absent).');
  }
  const speedRow = testedDomains.find((r) => r.id === 'speed') || null;
  if (speedRow) {
    speedLines.push(
      `Domaine vitesse de traitement : ${speedRow.correct}/${speedRow.total} ` +
      `(${speedRow.percent} %)` +
      (speedRow.avgMs !== null ? `, temps moyen ${formatMs(speedRow.avgMs)}` : '') +
      '. Vitesse et précision sont rapportées séparément : aller vite ' +
      'ne vaut que si les réponses restent justes.');
  }
  speedLines.push(
    'Un temps long peut refléter une question difficile autant qu’une ' +
    'hésitation : ces temps décrivent la session, ils ne qualifient ' +
    'pas la personne.');
  sectionsById.vitesse = { lines: speedLines };

  const errorLines = [];
  if (wrong !== null) {
    errorLines.push(wrong === 0
      ? 'Aucune erreur sur cette session.'
      : `Erreurs et sans-réponse : ${wrong} sur ${total ?? 'un effectif non enregistré'} question(s).`);
  } else {
    errorLines.push('Nombre d’erreurs : non enregistré.');
  }
  if (!hasDetails) {
    errorLines.push(
      'Types d’erreur : non enregistrés (détail par question absent, ' +
      'rien n’est reclassé après coup).');
  } else if (errors && errors.classified > 0) {
    errorLines.push(
      `Types d’erreur enregistrés (${errors.classified} erreur(s) classée(s), ` +
      'classification heuristique d’entraînement, qui peut se tromper) :');
    for (const row of errors.rows) {
      const share = Math.round((row.count / errors.classified) * 100);
      errorLines.push(`— ${row.label} : ${row.count} (${share} % des erreurs classées)`);
    }
    if (wrong !== null && errors.classified < wrong) {
      errorLines.push(
        `${wrong - errors.classified} erreur(s) sans type enregistré ne sont pas classées ici.`);
    }
  } else if (wrong) {
    errorLines.push(
      'Types d’erreur : non enregistrés pour les erreurs de cette ' +
      'session (champ de classification absent des détails).');
  }
  sectionsById.erreurs = { lines: errorLines };

  const memoryLines = [];
  if (memoryRow) {
    memoryLines.push(
      `Domaine mémoire de travail : ${memoryRow.correct}/${memoryRow.total} ` +
      `réponses justes (${memoryRow.percent} %)` +
      (memoryRow.avgMs !== null ? `, temps moyen ${formatMs(memoryRow.avgMs)}` : '') +
      '.');
    const memorySubs = (subcategories || []).filter((r) =>
      /mémoire|memoire|empan|rappel/i.test(r.label));
    for (const row of memorySubs.slice(0, 8)) {
      memoryLines.push(
        `— ${row.label} : ${row.correct}/${row.total} (${row.percent} %).`);
    }
    memoryLines.push(
      'Ces chiffres décrivent les exercices de mémoire de cette ' +
      'session (empans, positions, rappels) ; ils ne mesurent pas la ' +
      'mémoire au quotidien.');
  } else {
    memoryLines.push(
      'Domaine mémoire de travail : non enregistré ou non couvert ' +
      'par cette passation.');
  }
  sectionsById.memoire = {
    lines: memoryLines,
    ...(memoryRow ? { rows: [memoryRow] } : {}),
  };

  const reasoningLines = [];
  if (reasoningRows.length) {
    reasoningLines.push(
      `Domaines de raisonnement couverts : ${reasoningRows.map((r) => r.label).join(', ')}.`);
    reasoningLines.push(
      `Ensemble de ces domaines : ${reasoningCorrect}/${reasoningTotal} ` +
      `réponses justes (${percentOf(reasoningCorrect, reasoningTotal)} %).`);
    reasoningLines.push(
      'Logique, numérique, verbal et spatial demandent des opérations ' +
      'différentes : le détail par domaine ci-dessous est plus ' +
      'informatif que la moyenne.');
  } else {
    reasoningLines.push(
      'Domaines de raisonnement : non enregistrés ou non couverts ' +
      'par cette passation.');
  }
  sectionsById.raisonnement = {
    lines: reasoningLines,
    ...(reasoningRows.length ? { rows: reasoningRows } : {}),
  };

  const timeLines = [];
  if (!hasDetails) {
    timeLines.push(
      'Performances dans le temps : non enregistrées (détail par ' +
      'question absent, aucun découpage début/fin possible).');
  } else if (!fatigue || !fatigue.sufficient || !firstThird || !lastThird) {
    timeLines.push(
      `Pas assez de questions détaillées (${details.length}) pour ` +
      `découper la passation en tiers de façon lisible (minimum ` +
      `${COMMENT_THRESHOLDS.minDetailsForVariation}). Aucune variation ` +
      'n’est calculée plutôt qu’un chiffre fragile.');
  } else {
    const fmtSegment = (s) =>
      `${s.label} : ${s.correct}/${s.count} (${s.percent} %` +
      (s.weightedPercent !== null
        ? `, ${s.weightedPercent} % pondéré par difficulté` : '') +
      `), temps moyen ${formatMs(s.meanMs)}`;
    timeLines.push(fmtSegment(firstThird) + '.');
    if (fatigue.segments[1]) timeLines.push(fmtSegment(fatigue.segments[1]) + '.');
    timeLines.push(fmtSegment(lastThird) + '.');
    if (fatigue.startVsEnd) {
      const v = fatigue.startVsEnd.variation;
      timeLines.push(
        `Variation observée début → fin (descriptive) : ` +
        `${v.points >= 0 ? '+' : ''}${v.points} points (${v.basis}).`);
    }
    for (const warning of fatigue.warnings.slice(0, 4)) {
      timeLines.push(`⚠ ${warning}`);
    }
    timeLines.push(
      'La difficulté augmente en général au fil de la passation et ' +
      'les domaines traversés changent : une variation début/fin ' +
      'décrit la session, elle ne prouve ni fatigue ni progrès.');
  }
  sectionsById['performances-temps'] = {
    lines: timeLines,
    ...(fatigue && fatigue.sufficient && fatigue.segments.length === 3
      ? {
        rows: fatigue.segments.map((s) => makeRow({
          label: s.label, correct: s.correct, total: s.count,
          percent: s.percent, avgMs: s.meanMs,
        })),
      }
      : {}),
  };

  const limitLines = [
    'Rapport descriptif d’entraînement, fondé sur une seule session : ' +
    'les résultats varient selon le jour, la fatigue, le contexte et ' +
    'la familiarité avec les exercices.',
    'Aucune norme calibrée n’est utilisée : pas de QI, pas de ' +
    'percentile, pas de score standardisé, pas d’intervalle de ' +
    'confiance. L’indice expérimental 0-100 est un repère interne, ' +
    'pondéré par difficulté.',
    'Ce n’est pas une administration officielle WAIS ou WISC : les ' +
    'domaines sont inspirés de ces batteries, les exercices sont ' +
    'originaux et les conditions ne sont pas celles d’un examen ' +
    'professionnel.',
    'Ce rapport ne constitue pas un diagnostic et ne remplace pas ' +
    'l’avis d’un professionnel qualifié.',
    'Les commentaires ne comparent que des données observées pendant ' +
    `cette session, avec des seuils explicites (écart d’au moins ` +
    `${COMMENT_THRESHOLDS.domainGapPoints} points et effectif d’au ` +
    `moins ${COMMENT_THRESHOLDS.minItemsPerDomain} questions par ` +
    'domaine pour une comparaison de domaines). Sur de petits ' +
    'effectifs, une seule question fait beaucoup bouger un pourcentage.',
    'La classification des types d’erreur est une heuristique ' +
    'automatique : elle peut se tromper et sert seulement à choisir ' +
    'quoi retravailler.',
  ];
  if (!conditions) {
    limitLines.push(
      'Les conditions de cette passation sont non enregistrées : la ' +
      'lecture des résultats demande une prudence supplémentaire.');
  }
  if (!hasDetails) {
    limitLines.push(
      'Le détail par question est absent de cette entrée : plusieurs ' +
      'analyses (erreurs, vitesse fine, variation début/fin) sont ' +
      'donc non enregistrées plutôt qu’estimées.');
  }
  sectionsById.limites = { lines: limitLines };

  const sections = EXPERT_REPORT_SECTIONS.map((section) => ({
    id: section.id,
    title: section.title,
    lines: sectionsById[section.id]?.lines || [],
    ...(sectionsById[section.id]?.rows
      ? { rows: sectionsById[section.id].rows } : {}),
  }));

  /* ----- Commentaires (données observées uniquement) ----- */
  const comments = [];
  const addComment = (text, basedOn) => {
    // Filtre de sécurité : aucun vocabulaire interdit, jamais.
    if (containsForbiddenTerm(text) || containsForbiddenTerm(basedOn)) return;
    comments.push({ text, basedOn });
  };

  // Comparaison de domaines : écart et effectifs suffisants.
  const comparable = testedDomains
    .filter((r) => r.total >= COMMENT_THRESHOLDS.minItemsPerDomain
      && r.percent !== null)
    .sort((a, b) => b.percent - a.percent);
  if (comparable.length >= 2) {
    const best = comparable[0];
    const worst = comparable[comparable.length - 1];
    const gap = best.percent - worst.percent;
    if (gap >= COMMENT_THRESHOLDS.domainGapPoints) {
      addComment(
        `Les performances observées en ${best.label} sont supérieures ` +
        `à celles observées en ${worst.label} au cours de cette ` +
        `session (${best.percent} % contre ${worst.percent} %, ` +
        `n=${best.total} et n=${worst.total}).`,
        `Domaines ${best.label} (${best.correct}/${best.total}) et ` +
        `${worst.label} (${worst.correct}/${worst.total}) ; écart de ` +
        `${gap} points, seuil de comparaison ` +
        `${COMMENT_THRESHOLDS.domainGapPoints} points et effectif ` +
        `minimal ${COMMENT_THRESHOLDS.minItemsPerDomain} par domaine.`);
    }
  }

  // Précision globale, sans comparaison externe.
  if (total !== null && correct !== null && total > 0) {
    addComment(
      `Au cours de cette session, ${correct} réponse(s) sur ${total} ` +
      `étaient justes, soit ${percent} % de réussite` +
      (noAnswerCount
        ? `, dont ${noAnswerCount} question(s) sans réponse` : '') +
      '. Ce pourcentage décrit cette passation ; il ne se compare à ' +
      'aucune population de référence.',
      `Totaux de la session : ${correct}/${total}` +
      (hasDetails ? ' (détail par question)' : ' (totaux enregistrés)') + '.');
  }

  // Vitesse : temps moyens bonnes réponses vs erreurs, si les
  // effectifs chronométrés suffisent des deux côtés.
  if (avgCorrectMs !== null && avgWrongMs !== null
    && timedCorrect.length >= COMMENT_THRESHOLDS.minTimedPerGroup
    && timedWrong.length >= COMMENT_THRESHOLDS.minTimedPerGroup) {
    addComment(
      `Les bonnes réponses ont pris en moyenne ${formatMs(avgCorrectMs)} ` +
      `(n=${timedCorrect.length}) et les erreurs ${formatMs(avgWrongMs)} ` +
      `(n=${timedWrong.length}) au cours de cette session. Les ` +
      'questions difficiles prennent en général plus de temps : cet ' +
      'écart reflète aussi la difficulté des exercices rencontrés.',
      'Temps de réponse enregistrés par question, séparés entre ' +
      'réponses justes et erreurs.');
  } else if (globalAvgMs !== null) {
    addComment(
      `Le temps moyen par question observé pendant cette session est ` +
      `de ${formatMs(globalAvgMs)}.`,
      avgMs !== null
        ? 'Temps moyen enregistré pour la session.'
        : 'Moyenne des temps de réponse enregistrés par question.');
  }

  // Erreurs : type le plus fréquent, seulement s'il est enregistré
  // et suffisamment représenté.
  if (errors && errors.rows.length) {
    const top = errors.rows[0];
    const share = Math.round((top.count / errors.classified) * 100);
    if (top.count >= COMMENT_THRESHOLDS.errorTypeMinCount
      && share >= COMMENT_THRESHOLDS.errorTypeMinSharePercent) {
      addComment(
        `Le type d’erreur le plus fréquent parmi les erreurs classées ` +
        `de cette session est « ${top.label} » : ${top.count} erreur(s) ` +
        `sur ${errors.classified} classée(s), soit ${share} %. La ` +
        'classification est heuristique et peut se tromper ; elle ' +
        'suggère seulement une piste d’entraînement.',
        `Champ de classification enregistré dans le détail des ` +
        `questions (${errors.classified} erreur(s) classée(s)).`);
    }
  } else if (wrong) {
    addComment(
      'Les types d’erreur de cette session sont non enregistrés : ' +
      'aucune lecture des erreurs par type n’est proposée plutôt ' +
      'qu’une classification reconstruite après coup.',
      hasDetails
        ? 'Détail par question présent, mais sans champ de classification des erreurs.'
        : 'Détail par question absent de cette entrée.');
  }

  // Mémoire : constat factuel sur le domaine, si couvert.
  if (memoryRow && memoryRow.total >= COMMENT_THRESHOLDS.memoryMinItems) {
    addComment(
      `Sur les exercices de mémoire de travail de cette session, ` +
      `${memoryRow.correct} réponse(s) sur ${memoryRow.total} étaient ` +
      `justes (${memoryRow.percent} %)` +
      (memoryRow.avgMs !== null
        ? `, avec un temps moyen de ${formatMs(memoryRow.avgMs)}` : '') +
      '.',
      `Domaine mémoire de travail : ${memoryRow.correct}/${memoryRow.total}.`);
  }

  // Raisonnement : ensemble des domaines concernés, si effectif suffisant.
  if (reasoningTotal >= COMMENT_THRESHOLDS.reasoningMinItems) {
    addComment(
      `Sur l’ensemble des domaines de raisonnement couverts ` +
      `(${reasoningRows.map((r) => r.label).join(', ')}), ` +
      `${reasoningCorrect} réponse(s) sur ${reasoningTotal} étaient ` +
      `justes au cours de cette session ` +
      `(${percentOf(reasoningCorrect, reasoningTotal)} %).`,
      `Somme des domaines de raisonnement : ` +
      `${reasoningCorrect}/${reasoningTotal}.`);
  }

  // Variation début/fin, avec prudence sur la difficulté.
  if (fatigue && fatigue.sufficient && firstThird && lastThird
    && details.length >= COMMENT_THRESHOLDS.minDetailsForVariation) {
    const delta = (lastThird.weightedPercent !== null
      && firstThird.weightedPercent !== null)
      ? lastThird.weightedPercent - firstThird.weightedPercent
      : lastThird.percent - firstThird.percent;
    const basisLabel = (lastThird.weightedPercent !== null
      && firstThird.weightedPercent !== null)
      ? 'pondérée par difficulté' : 'brute';
    if (Math.abs(delta) >= COMMENT_THRESHOLDS.variationPoints) {
      addComment(
        `La précision ${basisLabel} passe de ` +
        `${basisLabel === 'brute' ? firstThird.percent : firstThird.weightedPercent} % ` +
        `au premier tiers à ` +
        `${basisLabel === 'brute' ? lastThird.percent : lastThird.weightedPercent} % ` +
        `au dernier tiers de cette session (${delta >= 0 ? '+' : ''}${delta} points). ` +
        'La difficulté et les domaines changent au fil de la ' +
        'passation : cette variation décrit la session, sans ' +
        'conclusion sur son origine.',
        `Premier tiers ${firstThird.correct}/${firstThird.count}, ` +
        `dernier tiers ${lastThird.correct}/${lastThird.count} ; seuil ` +
        `de commentaire ${COMMENT_THRESHOLDS.variationPoints} points.`);
    } else {
      addComment(
        `La précision ${basisLabel} du premier tiers ` +
        `(${basisLabel === 'brute' ? firstThird.percent : firstThird.weightedPercent} %) ` +
        `et celle du dernier tiers ` +
        `(${basisLabel === 'brute' ? lastThird.percent : lastThird.weightedPercent} %) ` +
        `diffèrent de moins de ${COMMENT_THRESHOLDS.variationPoints} points ` +
        'au cours de cette session.',
        `Premier tiers ${firstThird.correct}/${firstThird.count}, ` +
        `dernier tiers ${lastThird.correct}/${lastThird.count}.`);
    }
  }

  // Conditions : statut rapporté sans le citer mot pour mot (le
  // libellé peut contenir un terme écarté des commentaires), ou
  // absence explicitement signalée.
  if (conditions && assessment) {
    const eventCount = journal && Array.isArray(journal.events)
      ? journal.events.length : null;
    addComment(
      'Les conditions de cette passation ont été enregistrées et leur ' +
      'statut est rapporté dans la section Conditions de passation' +
      (eventCount !== null
        ? `, avec ${eventCount} événement(s) technique(s) au journal` : '') +
      '. Ce statut qualifie la session, pas la personne.',
      'Conditions de session et journal technique enregistrés ' +
      'pendant la passation.');
  } else {
    addComment(
      'Les conditions de cette passation sont non enregistrées : les ' +
      'résultats ci-dessus se lisent sans savoir si la session a été ' +
      'interrompue ou perturbée, ce qui invite à la prudence.',
      'Aucune condition de session enregistrée dans cette entrée.');
  }

  return {
    sections,
    comments,
    summary: {
      id: typeof e.id === 'string' ? e.id : null,
      title: typeof e.title === 'string' && e.title ? e.title.slice(0, 200) : null,
      date: typeof e.date === 'string' ? e.date : null,
      mode: e.mode === 'child' || e.mode === 'adult' ? e.mode : null,
      difficultyMode: difficultyLabels[e.difficultyMode] ? e.difficultyMode : null,
      total,
      correct,
      wrong,
      percent,
      experimentalIndex,
      durationMs,
      avgMs: globalAvgMs !== null ? Math.round(globalAvgMs) : null,
      testedDomainCount: testedDomains.length,
      domainRows: testedDomains,
      detailsCount: hasDetails ? details.length : 0,
      hasDetails,
      hasSessionConditions: Boolean(conditions),
      hasBehavior: Boolean(behavior),
    },
  };
}

/** Raccourci : uniquement les commentaires descriptifs. */
export function expertComments(entry) {
  return buildExpertReport(entry).comments;
}
