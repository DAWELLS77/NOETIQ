// Étape 17 : fondations psychométriques (module pur, sans DOM).
//
// RÈGLES NON NÉGOCIABLES (voir aussi js/scoring.js) :
//   - aucun faux QI, percentile, âge mental ou score clinique n'est produit ;
//   - le seul indice toujours disponible est l'indice expérimental 0-100
//     déjà calculé par js/scoring.js (experimentalIndex) ;
//   - sans table de normes VALIDÉES importée explicitement (importNormTable),
//     standardizedScore(), percentile() et confidenceInterval() renvoient
//     null. Aucune norme n'est inventée, simulée ni présentée comme
//     scientifique par ce module ;
//   - même avec des normes importées, le résultat s'appelle « score
//     standard » (champ `standardized`, moyenne 100, écart-type 15),
//     jamais « QI » : ce module ne peut ni vérifier la provenance des
//     normes importées, ni établir la validité du test (voir
//     validityNotes()) ;
//   - une hausse de score entre sessions ne signifie jamais une hausse
//     de QI (effet d'apprentissage, familiarité, fatigue, conditions…).
//
// FORMAT D'UNE TABLE DE NORMES (schéma JSON strict, pour le README) :
//   {
//     "version": "chaîne non vide, ex. identifiant de la table",
//     "source": "chaîne non vide, ex. organisme / publication d'origine",
//     "validated": true,
//     "issuedAt": "date ISO lisible, ex. 2026-01-15",
//     "ageBrackets": {
//       "18-24 ans": {
//         "domains": {
//           "logic":   { "mean": <0-100>, "sd": <nombre > 0>,
//                        "reliability": <nombre dans (0, 1], optionnel> },
//           "numeric": { "mean": <0-100>, "sd": <nombre > 0> }
//           // domaines connus uniquement : logic, numeric, verbal,
//           // memory, speed, spatial (voir DOMAINS dans js/scoring.js)
//         }
//       }
//       // au moins une tranche d'âge, au moins un domaine par tranche
//     }
//   }
// `mean` et `sd` portent sur le score brut en pourcentage de réussite
// (0-100) du domaine, dans la tranche d'âge. Toute clé inconnue, tout
// domaine inconnu, `validated` différent de true, `version`/`source`
// absents, `mean` hors [0, 100], `sd` <= 0 ou non fini, `reliability`
// hors (0, 1] ou structure incomplète font refuser la table entière
// (validateNormTable). Ce module ne fournit AUCUNE table par défaut :
// une table ne peut venir que d'une source externe validée, importée
// par l'utilisateur ou l'examinateur.
//
// Persistance : js/storage.js (load/save/remove, clé 'normTable').
// storage.js touche localStorage dans un try/catch avec repli mémoire :
// son import ne casse pas sous Node. Un stockage peut aussi être injecté
// (tests, autre backend) : objet { load, save, remove } compatible
// storage.js, ou { getItem, setItem, removeItem } compatible
// localStorage, ou Map. Le dernier stockage injecté est réutilisé par
// loadNormTable()/clearNormTable()/activeNorms() sans argument.
//
// Entrées d'historique acceptées : format actuel et ancien (champs
// difficultyMode/bySubcategory/details/source/scoringVersion optionnels),
// voir l'en-tête de js/tracking.js pour le détail du format.
//
// ÉTAPE 31 — formalisation. Dix objets distincts, jamais confondus
// (PSYCHOMETRIC_OBJECTS + psychometricProfile()) : 1 scores bruts,
// 2 sous-épreuves (domaines), 3 composites expérimentaux,
// 4 scores standardisés, 5 percentiles, 6 intervalles de confiance,
// 7 erreur-type de mesure (SEM), 8 fidélité, 9 validité des exercices,
// 10 versions de notation. Observé ≠ validé : une réussite observée
// localement ne « valide » ni un exercice ni une norme.
//
// STATUT DES NORMES (exactement trois valeurs, NORM_STATUSES) :
// 'Expérimental', 'En cours de validation',
// 'Validé selon un protocole documenté'. SEUL le dernier autorise un
// score standardisé / percentile / IC présenté comme tel ; les autres
// donnent null + raison explicite (normativeAvailability()).
//
// FORMAT ACTUEL d'une table (tous les champs exigés) : id, version,
// status (ci-dessus), referencePopulation, ageRange (chaîne ou
// {min, max, label?}), validationDate (ISO ; null toléré seulement si
// le statut n'est pas « Validé… »), provenance (documentée),
// calculationMethod, source, issuedAt, ageBrackets. `validated`, s'il
// est présent, doit être cohérent avec status (true ⇔ Validé) ; il est
// sinon dérivé du statut. MIGRATION EN MÉMOIRE des anciennes tables
// (format ci-dessus, validated:true, sans les nouveaux champs) :
// acceptées mais reclassées prudemment 'Expérimental', champs absents
// marqués « Non documenté » (undocumentedFields) — donc standardisé /
// percentile / IC = null tant qu'une table complète et validée selon
// un protocole documenté n'est pas importée. La table persistée
// d'origine n'est pas réécrite par la migration (lecture seule).

import { DOMAINS } from './scoring.js';
import { load, save, remove } from './storage.js';

export const SCORING_VERSION = 'NOETIQ v1.1';

export const STANDARD_SCALE_LABEL = 'standard (moyenne 100, écart-type 15)';

export const PSYCHOMETRICS_DISCLAIMER =
  "NOETIQ est un outil d'entraînement : ses exercices sont originaux, " +
  "sa notation est expérimentale et aucune norme validée n'est intégrée. " +
  "L'indice expérimental (0-100) n'est ni un QI, ni un percentile, ni un " +
  "score clinique, et une variation de score entre sessions ne signifie " +
  "pas une variation d'intelligence.";

/* Statuts de normes — exactement trois valeurs (étape 31). */
export const NORM_STATUS_EXPERIMENTAL = 'Expérimental';
export const NORM_STATUS_IN_VALIDATION = 'En cours de validation';
export const NORM_STATUS_VALIDATED = 'Validé selon un protocole documenté';
export const NORM_STATUSES = Object.freeze([
  NORM_STATUS_EXPERIMENTAL, NORM_STATUS_IN_VALIDATION, NORM_STATUS_VALIDATED,
]);
export const NORM_STATUS = Object.freeze({
  EXPERIMENTAL: NORM_STATUS_EXPERIMENTAL,
  IN_VALIDATION: NORM_STATUS_IN_VALIDATION,
  VALIDATED: NORM_STATUS_VALIDATED,
});
/** Marqueur des champs absents d'une ancienne table migrée. */
export const UNDOCUMENTED = 'Non documenté';

/** Codes de raison quand une conversion normative est indisponible. */
export const NORM_UNAVAILABLE = Object.freeze({
  NO_TABLE: 'aucune-norme',
  STATUS_NOT_VALIDATED: 'statut-non-valide',
  BRACKET_MISSING: 'tranche-absente',
  DOMAIN_MISSING: 'domaine-absent',
  RAW_INVALID: 'score-brut-invalide',
  RELIABILITY_MISSING: 'fiabilite-absente',
});

/**
 * Les dix objets psychométriques formalisés (étape 31). `availability`
 * dit la condition d'existence ; rien n'est produit hors de ces règles.
 */
export const PSYCHOMETRIC_OBJECTS = Object.freeze([
  { id: 'rawScores', label: 'Scores bruts', availability: 'Toujours (comptages observés).' },
  { id: 'subtests', label: 'Sous-épreuves (domaines)', availability: 'Toujours, par domaine présenté ; ce ne sont pas des sous-tests étalonnés.' },
  { id: 'experimentalComposites', label: 'Composites expérimentaux', availability: 'Indice expérimental 0-100 stocké et moyennes observées, étiquetés expérimentaux.' },
  { id: 'standardizedScores', label: 'Scores standardisés', availability: `Uniquement avec des normes au statut « ${NORM_STATUS_VALIDATED} » ; sinon null + raison.` },
  { id: 'percentiles', label: 'Percentiles', availability: `Uniquement avec une population de référence au statut « ${NORM_STATUS_VALIDATED} » ; sinon null + raison.` },
  { id: 'confidenceIntervals', label: 'Intervalles de confiance', availability: 'Normes validées + fidélité documentée dans la table ; sinon null + raison.' },
  { id: 'sem', label: 'Erreur-type de mesure (SEM)', availability: 'Normes validées + fidélité documentée ; jamais estimée sans ces deux éléments.' },
  { id: 'reliability', label: 'Fidélité', availability: 'Valeur déclarée dans une table validée, ou estimation locale descriptive séparée (jamais une fidélité validée).' },
  { id: 'exerciseValidity', label: 'Validité des exercices', availability: 'Non établie : une réussite observée ne valide aucun exercice.' },
  { id: 'scoringVersions', label: 'Versions de notation', availability: 'Version NOETIQ, version de la session et version/statut des normes éventuelles.' },
]);

const DOMAIN_IDS = new Set(DOMAINS.map((d) => d.id));
const DOMAIN_NAME = Object.fromEntries(DOMAINS.map((d) => [d.id, d.name]));
const NORM_TABLE_KEY = 'normTable';

/* ------------------------------------------------------------------ */
/* Petits utilitaires purs                                             */
/* ------------------------------------------------------------------ */

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function clone(v) {
  return v === null || v === undefined ? v : JSON.parse(JSON.stringify(v));
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function percentOf(correct, total) {
  return total > 0 ? Math.round((correct / total) * 100) : null;
}

// Fonction de répartition de la loi normale centrée réduite, via
// l'approximation d'erf d'Abramowitz & Stegun (erreur < 1e-7).
function normalCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 +
    t * (-1.821255978 + t * 1.330274429))));
  const upper = 1 - Math.exp(-(z * z) / 2) / Math.sqrt(2 * Math.PI) * poly;
  return z >= 0 ? upper : 1 - upper;
}

// Inverse de la CDF normale (approximation d'Acklam), pour les seuils
// des intervalles de confiance à un niveau quelconque.
function normalQuantile(p) {
  const a = [-3.969683028665376e+01, 2.209460984245205e+02,
    -2.759285104469687e+02, 1.383577518672690e+02,
    -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02,
    -1.556989798598866e+02, 6.680131188771972e+01,
    -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01,
    -2.400758277161838e+00, -2.549732539343734e+00,
    4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01,
    2.445134137142996e+00, 3.754408661907416e+00];
  const pLow = 0.02425;
  let q;
  let r;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pLow) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5;
  r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/* ------------------------------------------------------------------ */
/* Version de notation et statut de calibration                        */
/* ------------------------------------------------------------------ */

export function scoringVersionLabel() {
  const norms = activeNorms();
  if (norms && norms.status === NORM_STATUS_VALIDATED) {
    return `Notation ${SCORING_VERSION} — normes « ${norms.status} » importées ` +
      `(${norms.version}, provenance : ${norms.provenance}) ; score standard, pas un QI`;
  }
  if (norms) {
    return `Notation ${SCORING_VERSION} — expérimental ; normes importées au statut ` +
      `« ${norms.status} » (${norms.version}) : aucun score standardisé ni percentile`;
  }
  return `Notation ${SCORING_VERSION} — expérimental, sans normes validées`;
}

/**
 * Statut de calibration. `calibrated` n'est vrai qu'avec des normes au
 * statut « Validé selon un protocole documenté ». Une table importée
 * expérimentale ou en cours de validation reste affichable (statut,
 * provenance) mais n'autorise aucune conversion normative.
 */
export function calibrationStatus() {
  const norms = activeNorms();
  if (!norms) {
    return {
      calibrated: false,
      normsImported: false,
      normsVersion: null,
      normsId: null,
      status: null,
      standardizedAvailable: false,
      reason: NORM_UNAVAILABLE.NO_TABLE,
      message:
        "Non calibré : aucune norme n'est importée. Seuls les " +
        "scores bruts et l'indice expérimental (0-100) sont disponibles ; " +
        "aucun score standard, percentile ou intervalle de confiance " +
        "n'est calculé.",
    };
  }
  const validated = norms.status === NORM_STATUS_VALIDATED;
  const base = {
    calibrated: validated,
    normsImported: true,
    normsVersion: norms.version,
    normsId: norms.id ?? null,
    status: norms.status,
    source: norms.source,
    issuedAt: norms.issuedAt,
    referencePopulation: norms.referencePopulation,
    ageRange: norms.ageRange,
    validationDate: norms.validationDate,
    provenance: norms.provenance,
    calculationMethod: norms.calculationMethod,
    migratedFromLegacy: norms.migratedFromLegacy === true,
    undocumentedFields: norms.undocumentedFields || [],
    standardizedAvailable: validated,
    reason: validated ? null : NORM_UNAVAILABLE.STATUS_NOT_VALIDATED,
  };
  if (!validated) {
    return {
      ...base,
      message:
        `Normes importées au statut « ${norms.status} » (${norms.version}, ` +
        `provenance : ${norms.provenance}). Observé n'est pas validé : ` +
        "aucun score standardisé, percentile ou intervalle de confiance " +
        "n'est présenté tant que le statut n'est pas « " +
        `${NORM_STATUS_VALIDATED} ». Seuls les scores bruts et l'indice ` +
        "expérimental (0-100) sont disponibles.",
    };
  }
  return {
    ...base,
    message:
      `Normes importées au statut « ${norms.status} » (${norms.version}, ` +
      `population de référence : ${norms.referencePopulation}, ` +
      `provenance : ${norms.provenance}). NOETIQ ne peut vérifier ni ` +
      "leur provenance ni leur applicabilité à la personne évaluée : " +
      "la calibration dépend entièrement du protocole importé, et le " +
      "score standard obtenu n'est pas un QI.",
  };
}

/* ------------------------------------------------------------------ */
/* Scores bruts                                                        */
/* ------------------------------------------------------------------ */

// Statistiques brutes d'un domaine, depuis byDomain/profile si présents,
// sinon recalculées depuis details. Points : seulement si présents dans
// l'entrée (pointsEarned/pointsPossible ou points par détail), sinon null.
function domainRaw(entry, domainId) {
  const stored = (isPlainObject(entry.byDomain) && entry.byDomain[domainId]) ||
    (Array.isArray(entry.profile) && entry.profile.find((p) => p && p.id === domainId)) ||
    null;
  const details = Array.isArray(entry.details)
    ? entry.details.filter((d) => d && d.domain === domainId)
    : [];

  let correct = stored && isFiniteNumber(stored.correct) ? stored.correct : null;
  let total = stored && isFiniteNumber(stored.total) ? stored.total : null;
  if ((correct === null || total === null) && details.length) {
    total = details.length;
    correct = details.filter((d) => d.correct === true).length;
  }
  correct = correct ?? 0;
  total = total ?? 0;
  const wrong = stored && isFiniteNumber(stored.wrong)
    ? stored.wrong
    : Math.max(0, total - correct);

  let pointsEarned = stored && isFiniteNumber(stored.pointsEarned) ? stored.pointsEarned : null;
  let pointsPossible = stored && isFiniteNumber(stored.pointsPossible) ? stored.pointsPossible : null;
  if (pointsEarned === null && details.some((d) => isFiniteNumber(d.points))) {
    pointsEarned = details.reduce((s, d) => s + (d.correct === true ? (d.points || 0) : 0), 0);
    pointsPossible = details.reduce((s, d) => s + (d.points || 0), 0);
  }

  return {
    id: domainId,
    name: DOMAIN_NAME[domainId],
    correct,
    wrong,
    total,
    percent: percentOf(correct, total) ??
      (stored && isFiniteNumber(stored.percent) ? stored.percent : null),
    avgMs: stored && isFiniteNumber(stored.avgMs) ? stored.avgMs : null,
    pointsEarned,
    pointsPossible,
  };
}

/**
 * Scores bruts d'une entrée d'historique : global + 6 domaines.
 * Aucune conversion normative : correct/total/percent (et points si
 * présents), plus l'indice expérimental stocké (null si absent, jamais
 * recalculé depuis le pourcentage).
 */
export function rawScores(entry) {
  const e = isPlainObject(entry) ? entry : {};
  const domains = DOMAINS.map((d) => domainRaw(e, d.id));
  const byDomain = Object.fromEntries(domains.map((d) => [d.id, d]));

  let correct = isFiniteNumber(e.correct) ? e.correct : null;
  let total = isFiniteNumber(e.total) ? e.total : null;
  if (correct === null || total === null) {
    const details = Array.isArray(e.details) ? e.details : [];
    if (details.length) {
      total = details.length;
      correct = details.filter((d) => d && d.correct === true).length;
    } else {
      total = domains.reduce((s, d) => s + d.total, 0);
      correct = domains.reduce((s, d) => s + d.correct, 0);
    }
  }
  const wrong = isFiniteNumber(e.wrong) ? e.wrong : Math.max(0, total - correct);

  return {
    global: {
      correct,
      wrong,
      total,
      percent: percentOf(correct, total) ??
        (isFiniteNumber(e.percent) ? e.percent : null),
      pointsEarned: isFiniteNumber(e.pointsEarned) ? e.pointsEarned : null,
      pointsPossible: isFiniteNumber(e.pointsPossible) ? e.pointsPossible : null,
      experimentalIndex: isFiniteNumber(e.experimentalIndex) ? e.experimentalIndex : null,
    },
    byDomain,
    domains,
    experimentalIndex: isFiniteNumber(e.experimentalIndex) ? e.experimentalIndex : null,
    scoringVersion: typeof e.scoringVersion === 'string' ? e.scoringVersion : null,
  };
}

/* ------------------------------------------------------------------ */
/* Validation et persistance des normes importées                      */
/* ------------------------------------------------------------------ */

const LEGACY_TOP_KEYS = new Set(['version', 'source', 'validated', 'issuedAt', 'ageBrackets']);
const CURRENT_TOP_KEYS = new Set([
  ...LEGACY_TOP_KEYS, 'id', 'status', 'referencePopulation', 'ageRange',
  'validationDate', 'provenance', 'calculationMethod',
  'migratedFromLegacy', 'undocumentedFields',
]);
// Champs qui signalent le format actuel (étape 31).
const CURRENT_MARKERS = ['id', 'status', 'referencePopulation', 'ageRange',
  'validationDate', 'provenance', 'calculationMethod',
  'migratedFromLegacy', 'undocumentedFields'];
const BRACKET_KEYS = new Set(['domains']);
const DOMAIN_NORM_KEYS = new Set(['mean', 'sd', 'reliability']);

function nonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function validAgeRange(v) {
  if (nonEmptyString(v)) return true;
  if (!isPlainObject(v)) return false;
  const keys = Object.keys(v);
  if (!keys.every((k) => ['min', 'max', 'label'].includes(k))) return false;
  if (!isFiniteNumber(v.min) || !isFiniteNumber(v.max)) return false;
  if (v.min < 0 || v.max < v.min || v.max > 130) return false;
  return v.label === undefined || nonEmptyString(v.label);
}

/**
 * Valide une table de normes. Deux formats acceptés :
 * - actuel (étape 31) : id, version, status (NORM_STATUSES),
 *   referencePopulation, ageRange, validationDate, provenance,
 *   calculationMethod, source, issuedAt, ageBrackets — tous exigés ;
 *   validationDate ne peut être null que si le statut n'est pas
 *   « Validé selon un protocole documenté » ;
 * - ancien : version, source, validated:true, issuedAt, ageBrackets —
 *   accepté mais migré en mémoire au statut 'Expérimental'
 *   (voir normalizeNormTable), donc sans conversion normative.
 * Renvoie { ok, errors, format, status, missingFields, warnings } :
 * toutes les erreurs sont listées, rien n'est corrigé en silence.
 * `ok`/`errors` restent le contrat historique.
 */
export function validateNormTable(table) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(table)) {
    return { ok: false, errors: ['La table de normes doit être un objet JSON.'],
      format: null, status: null, missingFields: [], warnings };
  }
  const isCurrent = CURRENT_MARKERS.some((k) => k in table);
  const format = isCurrent ? 'current' : 'legacy';
  const topKeys = isCurrent ? CURRENT_TOP_KEYS : LEGACY_TOP_KEYS;
  for (const key of Object.keys(table)) {
    if (!topKeys.has(key)) errors.push(`Clé inconnue au niveau racine : « ${key} ».`);
  }
  if (!nonEmptyString(table.version)) {
    errors.push('« version » absent ou vide : identifiant de version de la table requis.');
  }
  if (!nonEmptyString(table.source)) {
    errors.push('« source » absente ou vide : provenance des normes requise.');
  }
  if (typeof table.issuedAt !== 'string' ||
      !Number.isFinite(Date.parse(table.issuedAt))) {
    errors.push('« issuedAt » absent ou illisible : date d’émission (ISO) requise.');
  }

  let status = NORM_STATUS_EXPERIMENTAL;
  const missingFields = [];
  if (!isCurrent) {
    // Ancien format : même exigence qu'avant (validated:true), mais le
    // reclassement prudent en 'Expérimental' s'applique à la migration.
    if (table.validated !== true) {
      errors.push('« validated » doit valoir true : seules des normes déclarées validées peuvent être importées (ancien format).');
    }
    missingFields.push('id', 'status', 'referencePopulation', 'ageRange',
      'validationDate', 'provenance', 'calculationMethod');
    warnings.push(
      "Ancienne table sans documentation complète : importée au statut " +
      `« ${NORM_STATUS_EXPERIMENTAL} », champs manquants marqués « ${UNDOCUMENTED} ». ` +
      "Aucun score standardisé ni percentile ne sera présenté.");
  } else {
    status = NORM_STATUSES.includes(table.status) ? table.status : null;
    if (!nonEmptyString(table.id)) {
      errors.push('« id » absent ou vide : identifiant stable de la table requis.');
    }
    if (status === null) {
      errors.push(`« status » doit valoir exactement l'un de : ${NORM_STATUSES.join(' / ')}.`);
    }
    if (!nonEmptyString(table.referencePopulation)) {
      errors.push('« referencePopulation » absente ou vide : population de référence requise.');
    }
    if (!validAgeRange(table.ageRange)) {
      errors.push('« ageRange » absent ou invalide : tranche d’âge requise (chaîne, ou {min, max, label?}).');
    }
    if (!('validationDate' in table)) {
      errors.push('« validationDate » absente : date de validation requise (null seulement hors statut Validé).');
    } else if (table.validationDate === null) {
      if (status === NORM_STATUS_VALIDATED) {
        errors.push('« validationDate » ne peut pas être null pour des normes validées selon un protocole documenté.');
      }
    } else if (typeof table.validationDate !== 'string' ||
        !Number.isFinite(Date.parse(table.validationDate))) {
      errors.push('« validationDate » illisible : date ISO requise.');
    }
    if (!nonEmptyString(table.provenance)) {
      errors.push('« provenance » absente ou vide : provenance documentée requise.');
    }
    if (!nonEmptyString(table.calculationMethod)) {
      errors.push('« calculationMethod » absente ou vide : méthode de calcul requise.');
    }
    if ('validated' in table && status !== null &&
        table.validated !== (status === NORM_STATUS_VALIDATED)) {
      errors.push('« validated » incohérent avec « status » : true uniquement pour « ' +
        `${NORM_STATUS_VALIDATED} ».`);
    }
    if ('migratedFromLegacy' in table && typeof table.migratedFromLegacy !== 'boolean') {
      errors.push('« migratedFromLegacy » doit être un booléen.');
    }
    if ('undocumentedFields' in table &&
        (!Array.isArray(table.undocumentedFields) ||
          !table.undocumentedFields.every((f) => typeof f === 'string'))) {
      errors.push('« undocumentedFields » doit être un tableau de chaînes.');
    }
  }

  if (!isPlainObject(table.ageBrackets) || !Object.keys(table.ageBrackets).length) {
    errors.push('« ageBrackets » absent ou vide : au moins une tranche d’âge requise.');
    return { ok: false, errors, format, status, missingFields, warnings };
  }
  for (const [bracket, bracketValue] of Object.entries(table.ageBrackets)) {
    const path = `ageBrackets["${bracket}"]`;
    if (!bracket.trim()) {
      errors.push('Tranche d’âge au libellé vide.');
      continue;
    }
    if (!isPlainObject(bracketValue)) {
      errors.push(`${path} doit être un objet { domains: { … } }.`);
      continue;
    }
    for (const key of Object.keys(bracketValue)) {
      if (!BRACKET_KEYS.has(key)) errors.push(`Clé inconnue dans ${path} : « ${key} ».`);
    }
    const domains = bracketValue.domains;
    if (!isPlainObject(domains) || !Object.keys(domains).length) {
      errors.push(`${path}.domains absent ou vide : au moins un domaine requis.`);
      continue;
    }
    for (const [domainId, norm] of Object.entries(domains)) {
      const dPath = `${path}.domains.${domainId}`;
      if (!DOMAIN_IDS.has(domainId)) {
        errors.push(`Domaine inconnu dans ${path} : « ${domainId} » ` +
          `(domaines connus : ${[...DOMAIN_IDS].join(', ')}).`);
        continue;
      }
      if (!isPlainObject(norm)) {
        errors.push(`${dPath} doit être un objet { mean, sd, reliability? }.`);
        continue;
      }
      for (const key of Object.keys(norm)) {
        if (!DOMAIN_NORM_KEYS.has(key)) errors.push(`Clé inconnue dans ${dPath} : « ${key} ».`);
      }
      if (!isFiniteNumber(norm.mean) || norm.mean < 0 || norm.mean > 100) {
        errors.push(`${dPath}.mean doit être un nombre entre 0 et 100 (score brut en %).`);
      }
      if (!isFiniteNumber(norm.sd) || norm.sd <= 0) {
        errors.push(`${dPath}.sd doit être un nombre fini strictement positif.`);
      }
      if ('reliability' in norm &&
          (!isFiniteNumber(norm.reliability) || norm.reliability <= 0 || norm.reliability > 1)) {
        errors.push(`${dPath}.reliability doit être un nombre dans (0, 1].`);
      }
    }
  }
  return { ok: errors.length === 0, errors, format, status, missingFields, warnings };
}

/**
 * Forme normalisée d'une table valide, ou null si invalide.
 * MIGRATION EN MÉMOIRE (documentée) : une ancienne table est recopiée
 * avec status 'Expérimental', validated:false, id de repli
 * `legacy-<version>`, referencePopulation/ageRange/calculationMethod
 * = « Non documenté », validationDate null, provenance explicitement
 * non documentée, migratedFromLegacy:true et undocumentedFields
 * listant les champs absents. La forme normalisée revalide telle
 * quelle au format actuel ; la table d'origine n'est pas modifiée.
 * Une table au format actuel est recopiée avec `validated` dérivé du
 * statut.
 */
export function normalizeNormTable(table) {
  const check = validateNormTable(table);
  if (!check.ok) return null;
  const copy = clone(table);
  if (check.format === 'legacy') {
    return {
      id: `legacy-${copy.version}`,
      version: copy.version,
      status: NORM_STATUS_EXPERIMENTAL,
      validated: false,
      source: copy.source,
      issuedAt: copy.issuedAt,
      referencePopulation: UNDOCUMENTED,
      ageRange: UNDOCUMENTED,
      validationDate: null,
      provenance: `${UNDOCUMENTED} (source déclarée : ${copy.source})`,
      calculationMethod: UNDOCUMENTED,
      migratedFromLegacy: true,
      undocumentedFields: [...check.missingFields],
      ageBrackets: copy.ageBrackets,
    };
  }
  return {
    ...copy,
    validated: copy.status === NORM_STATUS_VALIDATED,
    migratedFromLegacy: copy.migratedFromLegacy === true,
    undocumentedFields: Array.isArray(copy.undocumentedFields)
      ? [...copy.undocumentedFields] : [],
  };
}

/** Alias explicite de la migration en mémoire. */
export const migrateNormTable = normalizeNormTable;

/**
 * Description du statut/provenance pour l'UI (français, observé vs
 * validé). Accepte une table (normalisée ou non), une chaîne de
 * statut, null/undefined (table active), ou rien.
 * Renvoie { status, validated, standardizedAllowed, title,
 * description, provenanceText, observedVsValidated }.
 */
export function describeNormStatus(tableOrStatus) {
  let table = null;
  let status = null;
  if (typeof tableOrStatus === 'string') {
    status = NORM_STATUSES.includes(tableOrStatus) ? tableOrStatus : null;
  } else if (isPlainObject(tableOrStatus)) {
    table = normalizeNormTable(tableOrStatus);
    status = table ? table.status : null;
  } else {
    table = activeNorms();
    status = table ? table.status : null;
  }
  const observedVsValidated =
    "Observé n'est pas validé : des résultats observés sur cet appareil " +
    "ne valident ni les exercices ni une norme. Seul un protocole de " +
    "validation documenté (population de référence, méthode, date) " +
    "autorise un score standardisé ou un percentile.";
  if (!status) {
    return {
      status: null, validated: false, standardizedAllowed: false,
      title: 'Aucune norme importée',
      description:
        "Aucune norme n'est importée : seuls les scores bruts et " +
        "l'indice expérimental (0-100) existent. Aucun score " +
        "standardisé, percentile ou intervalle de confiance n'est calculé.",
      provenanceText: `Provenance : ${UNDOCUMENTED.toLowerCase()} (aucune table).`,
      observedVsValidated,
    };
  }
  const validated = status === NORM_STATUS_VALIDATED;
  const provenanceText = table
    ? `Provenance : ${table.provenance} · population de référence : ` +
      `${table.referencePopulation} · tranche d’âge : ` +
      `${typeof table.ageRange === 'string' ? table.ageRange
        : (table.ageRange.label || `${table.ageRange.min}-${table.ageRange.max} ans`)} · ` +
      `date de validation : ${table.validationDate || UNDOCUMENTED.toLowerCase()} · ` +
      `méthode de calcul : ${table.calculationMethod}.`
    : `Provenance : ${UNDOCUMENTED.toLowerCase()}.`;
  const descriptions = {
    [NORM_STATUS_EXPERIMENTAL]:
      "Normes expérimentales : elles peuvent être consultées, mais " +
      "aucun score standardisé ni percentile n'est présenté. Les " +
      "scores bruts et l'indice expérimental restent la référence.",
    [NORM_STATUS_IN_VALIDATION]:
      "Normes en cours de validation : le protocole n'est pas abouti, " +
      "donc aucun score standardisé ni percentile n'est présenté. " +
      "Les scores bruts et l'indice expérimental restent la référence.",
    [NORM_STATUS_VALIDATED]:
      "Normes validées selon un protocole documenté : un score " +
      "standard (moyenne 100, écart-type 15, pas un QI) et un " +
      "percentile peuvent être calculés pour les tranches et " +
      "domaines couverts. NOETIQ ne vérifie pas le protocole importé.",
  };
  return {
    status, validated, standardizedAllowed: validated,
    title: `Normes : ${status}`,
    description: descriptions[status],
    provenanceText,
    observedVsValidated,
  };
}

/** Alias : description de provenance pour l'UI. */
export const normProvenanceDescription = describeNormStatus;

// Adapte un stockage injecté vers { load, save, remove }, ou null si
// incompatible. Sans argument : js/storage.js.
function storageAdapter(storage) {
  if (storage === undefined || storage === null) return { load, save, remove };
  if (typeof storage.load === 'function' && typeof storage.save === 'function') {
    return {
      load: (k, fb) => storage.load(k, fb),
      save: (k, v) => storage.save(k, v),
      remove: typeof storage.remove === 'function'
        ? (k) => storage.remove(k)
        : (k) => storage.save(k, null),
    };
  }
  if (typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return {
      load: (k, fb) => {
        const raw = storage.getItem(k);
        if (raw === null || raw === undefined) return fb;
        try { return JSON.parse(raw); } catch { return fb; }
      },
      save: (k, v) => { storage.setItem(k, JSON.stringify(v)); return true; },
      remove: (k) => {
        if (typeof storage.removeItem === 'function') storage.removeItem(k);
        else storage.setItem(k, 'null');
      },
    };
  }
  if (storage instanceof Map) {
    return {
      load: (k, fb) => (storage.has(k) ? storage.get(k) : fb),
      save: (k, v) => { storage.set(k, v); return true; },
      remove: (k) => { storage.delete(k); },
    };
  }
  return null;
}

let activeTable = null;
let normsLoaded = false;
let currentStorage = null; // dernier stockage injecté (null = storage.js)

/**
 * Importe une table de normes validées. Table invalide : refusée,
 * l'éventuelle table déjà active/persistée n'est pas écrasée.
 * Renvoie { ok, errors, version? }.
 */
export function importNormTable(table, storage) {
  const check = validateNormTable(table);
  const { ok, errors } = check;
  if (!ok) return { ok: false, errors, format: check.format, status: check.status };
  const adapter = storageAdapter(storage ?? currentStorage);
  if (!adapter) {
    return { ok: false, errors: ['Stockage injecté incompatible (attendu : {load, save, remove}, {getItem, setItem, removeItem} ou Map).'] };
  }
  // Forme normalisée persistée (migration en mémoire des anciennes
  // tables : statut Expérimental, champs manquants non documentés).
  const stored = normalizeNormTable(table);
  let saved;
  try {
    saved = adapter.save(NORM_TABLE_KEY, stored);
  } catch {
    saved = false;
  }
  if (saved === false) {
    return { ok: false, errors: ['Échec de la persistance des normes : table non importée.'] };
  }
  if (storage !== undefined && storage !== null) currentStorage = storage;
  activeTable = stored;
  normsLoaded = true;
  return {
    ok: true, errors: [], version: stored.version, id: stored.id,
    status: stored.status, format: check.format,
    migratedFromLegacy: stored.migratedFromLegacy === true,
    undocumentedFields: stored.undocumentedFields || [],
    warnings: check.warnings || [],
  };
}

/**
 * Relit la table persistée (clé 'normTable'). Renvoie la table ou null
 * (absente, ou stockée mais invalide : elle est alors ignorée, jamais
 * utilisée pour produire un score).
 */
export function loadNormTable(storage) {
  const adapter = storageAdapter(storage ?? currentStorage);
  normsLoaded = true;
  if (!adapter) {
    activeTable = null;
    return null;
  }
  if (storage !== undefined && storage !== null) currentStorage = storage;
  let stored = null;
  try {
    stored = adapter.load(NORM_TABLE_KEY, null);
  } catch {
    stored = null;
  }
  // Migration en mémoire à la lecture : une ancienne table persistée
  // est relue au statut Expérimental sans être réécrite.
  activeTable = stored ? normalizeNormTable(stored) : null;
  return clone(activeTable);
}

export function clearNormTable(storage) {
  const adapter = storageAdapter(storage ?? currentStorage);
  if (storage !== undefined && storage !== null) currentStorage = storage;
  if (adapter) {
    try { adapter.remove(NORM_TABLE_KEY); } catch { /* ignore */ }
  }
  activeTable = null;
  normsLoaded = true;
  return true;
}

// Table active (copie), ou null. Charge paresseusement la table
// persistée au premier appel (session navigateur suivante, par exemple).
export function activeNorms() {
  if (!normsLoaded) loadNormTable();
  return clone(activeTable);
}

export function normsVersion() {
  const norms = activeNorms();
  return norms ? norms.version : null;
}

// Norme applicable à un domaine/tranche, ou null. Verrou étape 31 :
// seul le statut « Validé selon un protocole documenté » rend une
// norme applicable à une conversion présentée comme standardisée.
function applicableNorm(domainId, ageBracket) {
  const norms = activeNorms();
  if (!norms || norms.status !== NORM_STATUS_VALIDATED) return null;
  if (!DOMAIN_IDS.has(domainId) || typeof ageBracket !== 'string') return null;
  const bracket = norms.ageBrackets[ageBracket];
  const norm = bracket && bracket.domains ? bracket.domains[domainId] : null;
  if (!norm || !isFiniteNumber(norm.mean) || !isFiniteNumber(norm.sd) || norm.sd <= 0) {
    return null;
  }
  return { norms, norm };
}

function validRaw(rawPercent) {
  return isFiniteNumber(rawPercent) && rawPercent >= 0 && rawPercent <= 100;
}

/**
 * Pourquoi une conversion normative est (in)disponible : la raison
 * explicite qui accompagne les null de standardizedScore(),
 * percentile() et confidenceInterval(). Renvoie { available, code,
 * reason, status, normsVersion, normsId } ; code ∈ NORM_UNAVAILABLE
 * (null si disponible).
 */
export function normativeAvailability(rawPercent, domainId, ageBracket) {
  const norms = activeNorms();
  const base = {
    status: norms ? norms.status : null,
    normsVersion: norms ? norms.version : null,
    normsId: norms ? (norms.id ?? null) : null,
    domainId: domainId ?? null,
    ageBracket: ageBracket ?? null,
  };
  const no = (code, reason) => ({ ...base, available: false, code, reason });
  if (rawPercent !== undefined && !validRaw(rawPercent)) {
    return no(NORM_UNAVAILABLE.RAW_INVALID,
      'Score brut invalide : un pourcentage de réussite entre 0 et 100 est requis.');
  }
  if (!norms) {
    return no(NORM_UNAVAILABLE.NO_TABLE,
      "Aucune norme n'est importée : aucun score standardisé ni percentile n'est inventé.");
  }
  if (norms.status !== NORM_STATUS_VALIDATED) {
    return no(NORM_UNAVAILABLE.STATUS_NOT_VALIDATED,
      `Normes au statut « ${norms.status} » : seul le statut ` +
      `« ${NORM_STATUS_VALIDATED} » autorise un score standardisé ou un ` +
      "percentile. Observé n'est pas validé.");
  }
  if (typeof ageBracket !== 'string' || !norms.ageBrackets[ageBracket]) {
    return no(NORM_UNAVAILABLE.BRACKET_MISSING,
      `Tranche d’âge « ${ageBracket} » absente de la table de normes validée.`);
  }
  if (!DOMAIN_IDS.has(domainId) || !norms.ageBrackets[ageBracket].domains[domainId]) {
    return no(NORM_UNAVAILABLE.DOMAIN_MISSING,
      `Domaine « ${domainId} » absent de la table pour cette tranche d’âge.`);
  }
  return { ...base, available: true, code: null,
    reason: 'Normes validées selon un protocole documenté applicables à ce domaine et cette tranche.' };
}

/**
 * Les trois conversions normatives d'un coup, avec raison explicite :
 * { standardized, percentile, confidenceInterval, available, code,
 * reason, status }. Hors statut Validé : trois null + raison.
 */
export function normativeScores(rawPercent, domainId, ageBracket, level = 0.95) {
  const availability = normativeAvailability(rawPercent, domainId, ageBracket);
  if (!availability.available) {
    return {
      standardized: null, percentile: null, confidenceInterval: null,
      available: false, code: availability.code, reason: availability.reason,
      status: availability.status, normsVersion: availability.normsVersion,
    };
  }
  const ci = confidenceInterval(rawPercent, domainId, ageBracket, level);
  return {
    standardized: standardizedScore(rawPercent, domainId, ageBracket),
    percentile: percentile(rawPercent, domainId, ageBracket),
    confidenceInterval: ci,
    available: true, code: null,
    reason: ci ? availability.reason
      : `${availability.reason} Intervalle de confiance indisponible : ` +
        'aucune fidélité (reliability) documentée dans la norme du domaine.',
    confidenceIntervalCode: ci ? null : NORM_UNAVAILABLE.RELIABILITY_MISSING,
    status: availability.status, normsVersion: availability.normsVersion,
  };
}

/**
 * Erreur-type de mesure (SEM) du domaine/tranche : { semRaw,
 * semStandard, reliability, … } ou null. Exige des normes validées ET
 * une fidélité documentée dans la table ; jamais estimée sinon
 * (raison via normativeAvailability + code fiabilite-absente).
 */
export function standardErrorOfMeasurement(domainId, ageBracket) {
  const found = applicableNorm(domainId, ageBracket);
  if (!found) return null;
  const { norms, norm } = found;
  if (!isFiniteNumber(norm.reliability) || norm.reliability <= 0 || norm.reliability > 1) {
    return null;
  }
  return {
    semRaw: round4(norm.sd * Math.sqrt(1 - norm.reliability)),
    semStandard: round4(15 * Math.sqrt(1 - norm.reliability)),
    reliability: norm.reliability,
    sd: norm.sd,
    domainId,
    ageBracket,
    normsVersion: norms.version,
    normsId: norms.id ?? null,
    status: norms.status,
    label: 'Erreur-type de mesure selon la fidélité documentée dans les normes importées.',
  };
}

/**
 * Fidélité déclarée pour un domaine/tranche, ou null. Une valeur
 * présente dans une table non validée n'est pas présentée comme une
 * fidélité établie : null + raison via normativeAvailability().
 */
export function normReliability(domainId, ageBracket) {
  const found = applicableNorm(domainId, ageBracket);
  if (!found || !isFiniteNumber(found.norm.reliability)) return null;
  return {
    reliability: found.norm.reliability,
    domainId,
    ageBracket,
    normsVersion: found.norms.version,
    status: found.norms.status,
    established: false,
    label: 'Fidélité déclarée dans le protocole importé, non vérifiée par NOETIQ.',
  };
}

/* ------------------------------------------------------------------ */
/* Conversions normatives (null sans normes applicables)               */
/* ------------------------------------------------------------------ */

/**
 * Score standard (moyenne 100, écart-type 15) d'un score brut en %,
 * selon les normes importées. Null sans normes applicables.
 * Le champ s'appelle `standardized` (alias `value`) : ce n'est pas un QI.
 */
export function standardizedScore(rawPercent, domainId, ageBracket) {
  if (!validRaw(rawPercent)) return null;
  const found = applicableNorm(domainId, ageBracket);
  if (!found) return null;
  const { norms, norm } = found;
  const z = (rawPercent - norm.mean) / norm.sd;
  const value = Math.round(100 + 15 * z);
  return {
    standardized: value,
    value,
    z: round4(z),
    scale: STANDARD_SCALE_LABEL,
    rawPercent,
    domainId,
    ageBracket,
    mean: norm.mean,
    sd: norm.sd,
    normsVersion: norms.version,
    normsId: norms.id ?? null,
    normsStatus: norms.status,
    normsSource: norms.source,
    experimental: false,
    label: 'Score standard selon les normes validées importées — pas un QI.',
  };
}

/**
 * Percentile (0-100, 1 décimale) d'un score brut en %, via la CDF
 * normale des normes importées. Null sans normes applicables : aucun
 * percentile n'est estimé sans référence validée.
 */
export function percentile(rawPercent, domainId, ageBracket) {
  if (!validRaw(rawPercent)) return null;
  const found = applicableNorm(domainId, ageBracket);
  if (!found) return null;
  const z = (rawPercent - found.norm.mean) / found.norm.sd;
  return round1(normalCdf(z) * 100);
}

/**
 * Intervalle de confiance du score standard, au niveau demandé
 * (défaut 0,95). Null sans normes applicables ou sans `reliability`
 * dans la norme du domaine. SEM brut = sd * sqrt(1 - reliability) ;
 * converti en unités standard : SEM_std = 15 * sqrt(1 - reliability).
 */
export function confidenceInterval(rawPercent, domainId, ageBracket, level = 0.95) {
  if (!validRaw(rawPercent)) return null;
  if (!isFiniteNumber(level) || level <= 0 || level >= 1) return null;
  const found = applicableNorm(domainId, ageBracket);
  if (!found) return null;
  const { norms, norm } = found;
  if (!isFiniteNumber(norm.reliability) || norm.reliability <= 0 || norm.reliability > 1) {
    return null;
  }
  const semRaw = norm.sd * Math.sqrt(1 - norm.reliability);
  const semStandard = 15 * Math.sqrt(1 - norm.reliability);
  const zCrit = normalQuantile(0.5 + level / 2);
  const center = 100 + 15 * ((rawPercent - norm.mean) / norm.sd);
  const margin = zCrit * semStandard;
  return {
    low: Math.round(center - margin),
    high: Math.round(center + margin),
    lowExact: round1(center - margin),
    highExact: round1(center + margin),
    standardized: Math.round(center),
    level,
    reliability: norm.reliability,
    sem: round4(semRaw),
    semRaw: round4(semRaw),
    semStandard: round4(semStandard),
    margin: round4(margin),
    scale: STANDARD_SCALE_LABEL,
    rawPercent,
    domainId,
    ageBracket,
    normsVersion: norms.version,
    normsId: norms.id ?? null,
    normsStatus: norms.status,
    normsSource: norms.source,
    experimental: false,
    label: 'Intervalle de confiance du score standard — pas un QI.',
  };
}

/* ------------------------------------------------------------------ */
/* Analyses descriptives locales (non normatives)                      */
/* ------------------------------------------------------------------ */

const LOCAL_DESCRIPTIVE_DISCLAIMER =
  "Statistiques descriptives locales, calculées sur le seul historique " +
  "de cet appareil : elles décrivent ce qui a été observé ici, sans " +
  "groupe de référence. Ce ne sont ni des normes, ni une calibration, " +
  "et elles ne permettent aucun percentile ni score standard.";

function evaluationEntries(history) {
  // Séparation entraînement : les entrées kind 'training' ne sont pas
  // des évaluations et ne nourrissent pas ces statistiques.
  return (Array.isArray(history) ? history : [])
    .filter((e) => isPlainObject(e) && e.kind !== 'training' && e.kind !== 'dual-task' && e.kind !== 'nonverbal');
}

/**
 * Analyse d'items descriptive locale : par questionId vu dans les
 * `details` de l'historique, nombre de présentations, réussites,
 * `empiricalDifficulty` = proportion de réussite observée localement
 * (0-1 ; plus elle est basse, plus l'item a été raté ici), temps moyen.
 * Les détails sans questionId (anciennes entrées) sont ignorés et comptés.
 */
export function itemAnalysis(history) {
  const entries = evaluationEntries(history);
  const byQuestion = new Map();
  let totalResponses = 0;
  let totalCorrect = 0;
  let ignoredDetails = 0;
  let timedMs = 0;
  let timedCount = 0;

  for (const entry of entries) {
    const details = Array.isArray(entry.details) ? entry.details : [];
    for (const detail of details) {
      if (!isPlainObject(detail) || detail.practice) continue;
      const id = detail.questionId;
      if (typeof id !== 'string' || !id) {
        ignoredDetails += 1;
        continue;
      }
      let item = byQuestion.get(id);
      if (!item) {
        item = {
          questionId: id,
          domain: DOMAIN_IDS.has(detail.domain) ? detail.domain : null,
          subcategory: typeof detail.subcategory === 'string' ? detail.subcategory : null,
          seen: 0,
          correct: 0,
          wrong: 0,
          totalMs: 0,
          timed: 0,
          lastSeenAt: null,
        };
        byQuestion.set(id, item);
      }
      if (!item.domain && DOMAIN_IDS.has(detail.domain)) item.domain = detail.domain;
      if (!item.subcategory && typeof detail.subcategory === 'string') {
        item.subcategory = detail.subcategory;
      }
      item.seen += 1;
      if (detail.correct === true) item.correct += 1;
      else item.wrong += 1;
      totalResponses += 1;
      if (detail.correct === true) totalCorrect += 1;
      if (isFiniteNumber(detail.responseMs)) {
        item.totalMs += detail.responseMs;
        item.timed += 1;
        timedMs += detail.responseMs;
        timedCount += 1;
      }
      if (typeof entry.date === 'string' &&
          (!item.lastSeenAt || entry.date > item.lastSeenAt)) {
        item.lastSeenAt = entry.date;
      }
    }
  }

  const items = [...byQuestion.values()]
    .map((item) => {
      const proportion = item.seen ? item.correct / item.seen : null;
      return {
        questionId: item.questionId,
        domain: item.domain,
        subcategory: item.subcategory,
        seen: item.seen,
        correct: item.correct,
        wrong: item.wrong,
        empiricalDifficulty: proportion === null ? null : round4(proportion),
        successRate: proportion === null ? null : round4(proportion),
        percent: percentOf(item.correct, item.seen),
        avgMs: item.timed ? Math.round(item.totalMs / item.timed) : null,
        lastSeenAt: item.lastSeenAt,
      };
    })
    .sort((a, b) =>
      b.seen - a.seen ||
      (a.empiricalDifficulty ?? 1) - (b.empiricalDifficulty ?? 1) ||
      a.questionId.localeCompare(b.questionId));

  return {
    items,
    byQuestion: Object.fromEntries(items.map((i) => [i.questionId, i])),
    summary: {
      evaluations: entries.length,
      totalResponses,
      uniqueQuestions: items.length,
      ignoredDetails,
      overallSuccessRate: totalResponses ? round4(totalCorrect / totalResponses) : null,
      avgMs: timedCount ? Math.round(timedMs / timedCount) : null,
    },
    disclaimer: LOCAL_DESCRIPTIVE_DISCLAIMER,
  };
}

function pearson(xs, ys) {
  const n = xs.length;
  const meanX = xs.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i++) {
    cov += (xs[i] - meanX) * (ys[i] - meanY);
    varX += (xs[i] - meanX) ** 2;
    varY += (ys[i] - meanY) ** 2;
  }
  if (varX <= 0 || varY <= 0) return null;
  return cov / Math.sqrt(varX * varY);
}

/**
 * Cohérence interne INDICATIVE et descriptive locale : corrélation
 * split-half (items pairs vs impairs, en % de réussite) entre les
 * évaluations de l'historique, corrigée par Spearman-Brown.
 * Exige au moins 4 évaluations d'au moins 6 détails chacune et une
 * variance non nulle dans chaque moitié ; sinon { available: false }.
 * Ce n'est PAS une fidélité psychométrique validée : les sessions
 * diffèrent (questions, difficulté, conditions), l'échantillon est une
 * seule personne et le nombre de sessions est petit.
 */
export function reliabilityEstimate(history) {
  const entries = evaluationEntries(history);
  const halves = [];
  for (const entry of entries) {
    const details = (Array.isArray(entry.details) ? entry.details : [])
      .filter((d) => isPlainObject(d) && !d.practice);
    if (details.length < 6) continue;
    const even = details.filter((_, i) => i % 2 === 0);
    const odd = details.filter((_, i) => i % 2 === 1);
    const pct = (arr) => (arr.filter((d) => d.correct === true).length / arr.length) * 100;
    halves.push({ even: pct(even), odd: pct(odd) });
  }
  const base = {
    method: 'split-half (items pairs/impairs) + correction de Spearman-Brown, descriptif local',
    sessions: halves.length,
    disclaimer:
      "Estimation indicative de cohérence interne, descriptive et locale : " +
      "ce n'est pas une fidélité psychométrique validée et elle ne doit " +
      "servir ni à un intervalle de confiance ni à une décision.",
  };
  if (halves.length < 4) {
    return {
      ...base,
      available: false,
      reason:
        `Données insuffisantes : ${halves.length} évaluation(s) d'au moins ` +
        "6 questions détaillées (4 minimum requises pour une corrélation " +
        'split-half lisible).',
    };
  }
  const r = pearson(halves.map((h) => h.even), halves.map((h) => h.odd));
  if (r === null) {
    return {
      ...base,
      available: false,
      reason:
        "Variance nulle dans une des moitiés (scores identiques d'une " +
        'session à l’autre) : corrélation split-half indéfinie.',
    };
  }
  const spearmanBrown = r <= -1 ? null : (2 * r) / (1 + r);
  return {
    ...base,
    available: true,
    correlation: round4(r),
    spearmanBrown: spearmanBrown === null ? null : round4(spearmanBrown),
    estimate: spearmanBrown === null ? null : round4(spearmanBrown),
    interpretation:
      r < 0
        ? "Corrélation négative entre moitiés : les sessions sont trop " +
          'hétérogènes (questions, difficulté, conditions) pour lire une ' +
          'cohérence interne dans cet historique.'
        : "À lire comme un repère de régularité entre sessions, pas comme " +
          'la fidélité du test : une vraie fidélité exige un échantillon ' +
          'de référence et un protocole standardisé.',
  };
}

/* ------------------------------------------------------------------ */
/* Validité : ce qui n'est PAS établi                                  */
/* ------------------------------------------------------------------ */

/**
 * Ce que NOETIQ n'a pas démontré. Chaque note : { id, title,
 * established: false, note }. L'import de normes ne change rien à ces
 * constats : il ajoute une référence externe déclarée, il ne valide
 * ni les exercices ni leur interprétation.
 */
export function validityNotes() {
  const norms = activeNorms();
  return [
    {
      id: 'construct',
      title: 'Validité de construit',
      established: false,
      note:
        "Non démontrée : rien ne prouve que les six domaines mesurent les " +
        "capacités cognitives qu'ils nomment, ni qu'ils sont distincts les " +
        "uns des autres. Les domaines sont inspirés de batteries connues, " +
        "les exercices sont originaux.",
    },
    {
      id: 'content',
      title: 'Validité de contenu',
      established: false,
      note:
        "Non établie : les exercices n'ont pas été relus ni étalonnés par " +
        "des experts indépendants ; leur difficulté réelle et l'unicité de " +
        "leur bonne réponse ne sont vérifiées que par des contrôles " +
        "automatiques et une relecture interne.",
    },
    {
      id: 'criterion',
      title: 'Validité critérielle et prédictive',
      established: false,
      note:
        "Non étudiée : aucune corrélation avec un test validé, une " +
        "performance scolaire ou professionnelle n'a été mesurée. Un score " +
        "NOETIQ ne prédit rien de tel.",
    },
    {
      id: 'norms',
      title: 'Normes et étalonnage',
      established: false,
      note: norms
        ? `Des normes importées sont présentes (${norms.version}, statut : ` +
          `${norms.status}, provenance : ${norms.provenance}), mais NOETIQ ` +
          "ne peut vérifier ni leur provenance, ni leur échantillon, ni " +
          "leur applicabilité à la personne évaluée. Hors statut « " +
          `${NORM_STATUS_VALIDATED} », aucun percentile ni score ` +
          "standard n'est présenté."
        : "Aucune norme validée n'est intégrée ni importée : pas de groupe " +
          "de référence, donc pas de percentile, pas de score standard, " +
          "pas d'âge mental. L'indice expérimental 0-100 ne compare la " +
          "personne qu'à l'ensemble des exercices passés.",
    },
    {
      id: 'reliability',
      title: 'Fidélité',
      established: false,
      note:
        "Non mesurée sur un échantillon de référence (test-retest, formes " +
        "parallèles, cohérence interne). L'estimation locale éventuelle " +
        "(reliabilityEstimate) est descriptive et ne remplace pas une " +
        "étude de fidélité ; sans reliability dans les normes importées, " +
        "aucun intervalle de confiance n'est calculé.",
    },
    {
      id: 'fairness',
      title: 'Équité et biais',
      established: false,
      note:
        "Non étudiés : fonctionnement différentiel des items (langue, " +
        "culture, scolarisation, âge, handicap, familiarité numérique) " +
        "inconnu. Les tranches d'âge servent à organiser les parcours, " +
        "pas à étalonner les scores.",
    },
    {
      id: 'adaptive',
      title: 'Mode adaptatif',
      established: false,
      note:
        "Aucun modèle psychométrique (type TRI/IRT) ne sous-tend " +
        "l'adaptation de la difficulté : les scores adaptatifs et expert " +
        "ne sont pas comparables point pour point aux scores standard, " +
        "et aucun ne vaut score standardisé.",
    },
    {
      id: 'clinical',
      title: 'Usage clinique',
      established: false,
      note:
        "NOETIQ ne diagnostique rien : ni trouble neurologique, ni trouble " +
        "psychologique, ni niveau d'intelligence. Toute question de ce " +
        "type relève d'un professionnel qualifié avec des outils validés. " +
        "Une hausse de score entre sessions reflète d'abord " +
        "l'entraînement et la familiarité, jamais une hausse de QI.",
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Étape 31 : les dix objets formalisés                                */
/* ------------------------------------------------------------------ */

/** Objet 2 — sous-épreuves : scores bruts par domaine (observés). */
export function subtestScores(entry) {
  const raw = rawScores(entry);
  return {
    available: raw.domains.some((d) => d.total > 0),
    domains: raw.domains,
    byDomain: raw.byDomain,
    label: 'Sous-épreuves (domaines) en scores bruts observés — pas des sous-tests étalonnés.',
  };
}

/**
 * Objet 3 — composites expérimentaux : indice expérimental stocké
 * (jamais recalculé) + moyenne simple des pourcentages des domaines
 * présentés. Étiquetés expérimentaux, sans population de référence.
 */
export function experimentalComposites(entry) {
  const raw = rawScores(entry);
  const presented = raw.domains.filter((d) => d.total > 0 && d.percent !== null);
  return {
    available: raw.experimentalIndex !== null || presented.length > 0,
    experimentalIndex: raw.experimentalIndex,
    domainMeanPercent: presented.length
      ? round1(presented.reduce((sum, d) => sum + d.percent, 0) / presented.length)
      : null,
    domainsIncluded: presented.map((d) => d.id),
    overallPercent: raw.global.percent,
    experimental: true,
    label: "Composites expérimentaux (0-100) : ni QI, ni percentile, ni score clinique.",
  };
}

/** Objet 9 — validité des exercices : non établie, réussite ≠ validité. */
export function exerciseValidity() {
  return {
    available: false,
    established: false,
    status: 'Non établie',
    notes: validityNotes(),
    label:
      "Validité des exercices non établie : aucun exercice n'est " +
      "« validé » parce qu'il est réussi ou raté localement, et aucun " +
      "n'est un item officiel WAIS/WISC/Raven (exercices originaux).",
  };
}

/** Objet 10 — versions de notation (session, module, normes). */
export function scoringVersions(entry) {
  const norms = activeNorms();
  return {
    current: SCORING_VERSION,
    entry: isPlainObject(entry) && typeof entry.scoringVersion === 'string'
      ? entry.scoringVersion : null,
    normsVersion: norms ? norms.version : null,
    normsId: norms ? (norms.id ?? null) : null,
    normsStatus: norms ? norms.status : null,
    label: scoringVersionLabel(),
  };
}

/**
 * Profil psychométrique complet d'une entrée : les dix objets de
 * PSYCHOMETRIC_OBJECTS, chacun { available, … } avec null + raison
 * quand la condition d'existence n'est pas remplie. Options :
 * { ageBracket, history } — ageBracket retombe sur entry.ageBracket ;
 * history (optionnel) nourrit l'estimation locale descriptive de
 * fidélité, séparée de la fidélité déclarée des normes.
 */
export function psychometricProfile(entry, options = {}) {
  const e = isPlainObject(entry) ? entry : {};
  const ageBracket = typeof options.ageBracket === 'string'
    ? options.ageBracket
    : (typeof e.ageBracket === 'string' ? e.ageBracket : null);
  const raw = rawScores(e);
  const perDomain = (fn) => Object.fromEntries(DOMAINS.map((d) => {
    const percent = raw.byDomain[d.id].percent;
    const availability = normativeAvailability(percent, d.id, ageBracket);
    const value = availability.available ? fn(percent, d.id) : null;
    return [d.id, {
      value,
      available: value !== null,
      code: value !== null ? null
        : (availability.code || NORM_UNAVAILABLE.RELIABILITY_MISSING),
      reason: value !== null ? null
        : (availability.available
          ? 'Aucune fidélité (reliability) documentée dans la norme du domaine.'
          : availability.reason),
    }];
  }));
  const standardized = perDomain((pct, id) => standardizedScore(pct, id, ageBracket));
  const percentiles = perDomain((pct, id) => percentile(pct, id, ageBracket));
  const intervals = perDomain((pct, id) => confidenceInterval(pct, id, ageBracket));
  const sems = Object.fromEntries(DOMAINS.map((d) => {
    const value = standardErrorOfMeasurement(d.id, ageBracket);
    const availability = normativeAvailability(undefined, d.id, ageBracket);
    return [d.id, {
      value, available: value !== null,
      code: value !== null ? null
        : (availability.code || NORM_UNAVAILABLE.RELIABILITY_MISSING),
      reason: value !== null ? null
        : (availability.available
          ? 'SEM indisponible : aucune fidélité documentée dans la norme du domaine.'
          : availability.reason),
    }];
  }));
  const anyAvailable = (map) => Object.values(map).some((v) => v.available);
  return {
    ageBracket,
    objects: PSYCHOMETRIC_OBJECTS,
    // 1 — scores bruts
    rawScores: { available: true, ...raw },
    // 2 — sous-épreuves
    subtests: subtestScores(e),
    // 3 — composites expérimentaux
    experimentalComposites: experimentalComposites(e),
    // 4 — scores standardisés (null + raison hors normes validées)
    standardizedScores: {
      available: anyAvailable(standardized), byDomain: standardized,
      scale: STANDARD_SCALE_LABEL,
    },
    // 5 — percentiles (null + raison sans référence validée)
    percentiles: { available: anyAvailable(percentiles), byDomain: percentiles },
    // 6 — intervalles de confiance (null + raison si non justifiés)
    confidenceIntervals: { available: anyAvailable(intervals), byDomain: intervals },
    // 7 — erreur-type de mesure
    sem: { available: anyAvailable(sems), byDomain: sems },
    // 8 — fidélité : déclarée (normes validées) vs locale descriptive
    reliability: {
      available: DOMAINS.some((d) => normReliability(d.id, ageBracket) !== null),
      declaredByDomain: Object.fromEntries(
        DOMAINS.map((d) => [d.id, normReliability(d.id, ageBracket)])),
      localDescriptiveEstimate: Array.isArray(options.history)
        ? reliabilityEstimate(options.history) : null,
      established: false,
      label:
        "Fidélité non établie par NOETIQ : valeur déclarée du protocole " +
        "importé le cas échéant, estimation locale seulement descriptive.",
    },
    // 9 — validité des exercices
    exerciseValidity: exerciseValidity(),
    // 10 — versions de notation
    scoringVersions: scoringVersions(e),
    normStatus: describeNormStatus(),
    disclaimer: PSYCHOMETRICS_DISCLAIMER,
  };
}
