// Étape 48 : moteur de notation scientifiquement justifié (module pur).
//
// Ce module ENVELOPPE js/psychometrics.js sans le modifier ni le casser :
// il classe un résultat, produit un rapport structuré et explique pourquoi
// une conversion en QI est (ou non) possible. Aucun accès DOM, aucun envoi
// réseau, aucune conversion arbitraire, aucun percentile/norme inventé.
//
// RÈGLES NON NÉGOCIABLES :
//   - Trois statuts seulement (RESULT_STATUS). « QI standardisé validé »
//     exige des normes calibrées (calibrationStatus().calibrated) ET un
//     score standardisé composite/global réellement disponible via ces
//     normes. Or psychometrics.js ne produit de score standardisé que
//     PAR DOMAINE (psychometricProfile().standardizedScores.byDomain) :
//     aucun composite global n'existe, et moyenner les domaines serait
//     une conversion arbitraire. Ce statut est donc inatteignable en
//     l'état actuel du code — c'est un constat, pas un oubli.
//   - Le champ `iq` vaut TOUJOURS null dans l'état actuel. Même avec des
//     normes validées importées, un score standardisé n'est pas un QI :
//     le schéma de table de psychometrics.js ne comporte aucun champ
//     déclarant une échelle QI (toute clé inconnue fait refuser la table
//     par validateNormTable) et standardizedScore() étiquette son
//     résultat « pas un QI ». Le QI ne deviendrait envisageable que si
//     TOUTES ces conditions documentées étaient réunies : normes au
//     statut « Validé selon un protocole documenté », population de
//     référence documentée, version de table identifiée, tranche d'âge
//     couverte, composite global validé, ET déclaration explicite d'une
//     échelle QI dans la table. Aucune n'est remplie aujourd'hui.
//   - « Estimation expérimentale » = indice expérimental 0-100 déjà
//     stocké dans l'entrée (jamais recalculé ici, jamais converti).
//   - « Score cognitif brut » = comptages observés (correct/total/%).
//   - Entrée corrompue : valeurs nulles + raisons, jamais d'exception.

import {
  calibrationStatus,
  describeNormStatus,
  psychometricProfile,
  activeNorms,
  NORM_STATUS_VALIDATED,
  PSYCHOMETRICS_DISCLAIMER,
  SCORING_VERSION,
  STANDARD_SCALE_LABEL,
  UNDOCUMENTED,
} from './psychometrics.js';

export const SCORING_ENGINE_VERSION = 'scoring-engine v1.0 (étape 48)';

/** Les trois statuts possibles d'un résultat (gelés). */
export const RESULT_STATUS = Object.freeze({
  VALIDATED_IQ: 'QI standardisé validé',
  EXPERIMENTAL: 'Estimation expérimentale',
  RAW: 'Score cognitif brut',
});

/** Description française honnête de chaque statut (gelée). */
export const RESULT_STATUS_DESCRIPTIONS = Object.freeze({
  VALIDATED_IQ:
    "Réservé à un score standardisé composite calculé à partir de normes " +
    "validées selon un protocole documenté (population de référence, " +
    "version et tranche d'âge identifiées) déclarant explicitement une " +
    "échelle QI. NOETIQ ne remplit pas ces conditions : ce statut n'est " +
    "jamais attribué dans l'état actuel.",
  EXPERIMENTAL:
    "Indice expérimental 0-100 déjà calculé par NOETIQ (réussite pondérée " +
    "par la difficulté des exercices passés). Sans population de " +
    "référence validée, ce n'est ni un QI, ni un percentile, ni un score " +
    "clinique : il ne compare la personne qu'aux exercices passés.",
  RAW:
    "Comptages observés uniquement (bonnes réponses, total, pourcentage " +
    "de réussite, par domaine le cas échéant). Aucune conversion " +
    "normative : ce score ne situe la personne par rapport à aucun " +
    "groupe de référence.",
});

/* ------------------------------------------------------------------ */
/* Utilitaires défensifs                                               */
/* ------------------------------------------------------------------ */

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function nonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

// Compteur valide : entier >= 0. Tout le reste (chaîne, négatif, NaN,
// nombre non entier) est traité comme corrompu → null.
function validCount(v) {
  return isFiniteNumber(v) && Number.isInteger(v) && v >= 0 ? v : null;
}

function validPercent(v) {
  return isFiniteNumber(v) && v >= 0 && v <= 100 ? v : null;
}

// Indice expérimental valide : nombre fini dans [0, 100], sinon null.
// Jamais recalculé depuis le pourcentage, jamais converti.
function validExperimentalIndex(entry) {
  return isPlainObject(entry) ? validPercent(entry.experimentalIndex) : null;
}

function safeCall(fn, fallback) {
  try {
    const value = fn();
    return value === undefined ? fallback : value;
  } catch {
    return fallback;
  }
}

function safeCalibration() {
  return safeCall(() => calibrationStatus(), {
    calibrated: false,
    normsImported: false,
    normsVersion: null,
    status: null,
    standardizedAvailable: false,
    reason: 'etat-des-normes-illisible',
    message: "État des normes illisible : aucune conversion normative n'est produite.",
  });
}

function safeProfile(entry, options) {
  return safeCall(
    () => psychometricProfile(isPlainObject(entry) ? entry : {}, {
      ageBracket: nonEmptyString(options?.ageBracket) ? options.ageBracket : undefined,
      history: Array.isArray(options?.history) ? options.history : undefined,
    }),
    null,
  );
}

function resolveAgeBracket(entry, options) {
  if (nonEmptyString(options?.ageBracket)) return options.ageBracket;
  if (isPlainObject(entry) && nonEmptyString(entry.ageBracket)) return entry.ageBracket;
  return null;
}

/**
 * Score standardisé composite/global réellement disponible, ou null.
 * psychometrics.js n'en produit aucun (standardisé par domaine
 * uniquement) : cette fonction renvoie donc toujours null aujourd'hui.
 * Elle existe comme point de contrôle unique : si un composite validé
 * est un jour ajouté à psychometrics.js, c'est ici — et seulement ici —
 * qu'il devra être lu, jamais recalculé par moyenne des domaines.
 */
function globalStandardizedComposite() {
  return null;
}

const NO_COMPOSITE_REASON =
  "Aucun score standardisé composite/global n'est disponible : " +
  "psychometrics.js ne produit de score standardisé que par domaine, " +
  "et moyenner les domaines serait une conversion arbitraire non validée.";

const NO_IQ_SCALE_REASON =
  "La table de normes ne déclare aucune échelle QI : le schéma accepté " +
  "par psychometrics.js ne comporte aucun champ d'échelle (toute clé " +
  "inconnue fait refuser la table) et le score standard y est " +
  "explicitement étiqueté « pas un QI ». Un score standardisé n'est " +
  "donc pas un QI.";

/* ------------------------------------------------------------------ */
/* Classification                                                      */
/* ------------------------------------------------------------------ */

/**
 * Classe un résultat : renvoie l'une des valeurs de RESULT_STATUS.
 * - VALIDATED_IQ uniquement si les normes sont calibrées ET qu'un score
 *   standardisé composite/global est réellement disponible (jamais
 *   aujourd'hui, voir globalStandardizedComposite) ;
 * - EXPERIMENTAL si un indice expérimental valide (0-100) existe ;
 * - RAW sinon (y compris entrée vide ou corrompue).
 * Ne lève jamais d'exception.
 */
export function classifyResult(entry, options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const calibration = safeCalibration();
  if (calibration.calibrated === true &&
      globalStandardizedComposite(entry, opts) !== null) {
    return RESULT_STATUS.VALIDATED_IQ;
  }
  if (validExperimentalIndex(entry) !== null) {
    return RESULT_STATUS.EXPERIMENTAL;
  }
  return RESULT_STATUS.RAW;
}

function statusKeyOf(statusLabel) {
  for (const [key, label] of Object.entries(RESULT_STATUS)) {
    if (label === statusLabel) return key;
  }
  return 'RAW';
}

/* ------------------------------------------------------------------ */
/* Conversion en QI : toujours refusée dans l'état actuel              */
/* ------------------------------------------------------------------ */

/**
 * Une conversion en QI est-elle autorisée ? Réponse fondée sur l'état
 * réel des normes (calibrationStatus/activeNorms), jamais sur une
 * hypothèse. `entry`/`options` optionnels : s'ils fournissent une
 * tranche d'âge, sa couverture par la table est aussi vérifiée.
 * Renvoie { allowed, reasons, requiredConditions, normStatus }.
 * Aujourd'hui : allowed vaut toujours false.
 */
export function canConvertToIQ(entry, options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const calibration = safeCalibration();
  const norms = safeCall(() => activeNorms(), null);
  const reasons = [];

  if (!norms) {
    reasons.push(
      "Aucune norme n'est importée : sans population de référence " +
      "validée, aucun QI ni percentile ne peut être calculé.");
  } else if (norms.status !== NORM_STATUS_VALIDATED) {
    reasons.push(
      `Normes importées au statut « ${norms.status} » : seul le statut ` +
      `« ${NORM_STATUS_VALIDATED} » autoriserait une conversion ` +
      "normative. Observé n'est pas validé.");
  }
  if (calibration.calibrated !== true) {
    reasons.push(
      "Calibration absente : calibrationStatus().calibrated est faux, " +
      "donc aucun score standardisé présenté comme tel n'est disponible.");
  }
  if (norms && (!nonEmptyString(norms.referencePopulation) ||
      norms.referencePopulation === UNDOCUMENTED)) {
    reasons.push("Population normative non documentée dans la table importée.");
  }
  if (norms && !nonEmptyString(norms.version)) {
    reasons.push("Version de la table de normes non identifiée.");
  }
  const ageBracket = resolveAgeBracket(entry, opts);
  if (norms && calibration.calibrated === true) {
    if (!ageBracket) {
      reasons.push("Tranche d'âge de la personne inconnue : impossible de vérifier qu'elle est couverte par les normes.");
    } else if (!isPlainObject(norms.ageBrackets) || !norms.ageBrackets[ageBracket]) {
      reasons.push(`Tranche d'âge « ${ageBracket} » absente de la table de normes.`);
    }
  }
  reasons.push(NO_COMPOSITE_REASON);
  reasons.push(NO_IQ_SCALE_REASON);
  reasons.push(
    "Validité des exercices non établie (voir validityNotes() dans " +
    "psychometrics.js) : importer des normes ne valide ni les " +
    "exercices ni leur interprétation comme mesure d'intelligence.");

  return {
    allowed: false,
    reasons,
    requiredConditions: [
      `Normes au statut « ${NORM_STATUS_VALIDATED} » importées via importNormTable().`,
      "Population de référence, provenance, méthode de calcul et date de validation documentées.",
      "Version de la table identifiée et tranche d'âge de la personne couverte.",
      "Score standardisé composite/global validé (pas une moyenne de domaines).",
      "Déclaration explicite d'une échelle QI dans la table de normes.",
      "Validité des exercices établie par un protocole indépendant.",
    ],
    normStatus: safeCall(() => describeNormStatus(), null),
  };
}

/* ------------------------------------------------------------------ */
/* Registre de normes : point d'extension existant                     */
/* ------------------------------------------------------------------ */

/**
 * Décrit comment ajouter une table de normes SANS modifier ce moteur :
 * le point d'extension existant est importNormTable() de
 * js/psychometrics.js. Aucune norme n'est fournie ni inventée ici :
 * le format ci-dessous ne contient que des champs à documenter par la
 * source externe validée qui produirait la table.
 */
export function normRegistryInfo() {
  const calibration = safeCalibration();
  return {
    extensionPoint:
      "importNormTable(table, storage?) de js/psychometrics.js " +
      "(validation par validateNormTable, persistance clé 'normTable', " +
      "lecture par activeNorms()/loadNormTable(), retrait par clearNormTable()).",
    currentState: {
      calibrated: calibration.calibrated === true,
      normsImported: calibration.normsImported === true,
      normsVersion: calibration.normsVersion ?? null,
      status: calibration.status ?? null,
      message: nonEmptyString(calibration.message) ? calibration.message : null,
    },
    format: {
      requiredFields: [
        'id', 'version', 'status', 'referencePopulation', 'ageRange',
        'validationDate', 'provenance', 'calculationMethod', 'source',
        'issuedAt', 'ageBrackets',
      ],
      statusValues: [
        'Expérimental',
        'En cours de validation',
        NORM_STATUS_VALIDATED,
      ],
      ageBrackets:
        '{ "<tranche d\'âge>": { "domains": { "<domaine>": ' +
        '{ "mean": "<score brut moyen en %, 0-100>", ' +
        '"sd": "<écart-type > 0>", ' +
        '"reliability": "<nombre dans (0, 1], optionnel, requis pour l\'intervalle de confiance>" } } } }',
      domains: ['logic', 'numeric', 'verbal', 'memory', 'speed', 'spatial'],
      strictness:
        "Schéma strict : toute clé inconnue, tout domaine inconnu, " +
        "mean hors [0, 100], sd <= 0 ou reliability hors (0, 1] font " +
        "refuser la table entière. Il n'existe aucun champ d'échelle " +
        "QI dans ce schéma.",
      legacy:
        "Une ancienne table (version, source, validated:true, issuedAt, " +
        "ageBrackets) est acceptée mais reclassée « Expérimental » avec " +
        "champs manquants « Non documenté » : aucune conversion " +
        "normative n'en résulte.",
    },
    conditions: [
      "La table doit provenir d'une source externe validée (protocole documenté) : NOETIQ ne fournit aucune table par défaut.",
      `Seul le statut « ${NORM_STATUS_VALIDATED} » autorise score standardisé, percentile et intervalle de confiance, par domaine et tranche couverts.`,
      "validationDate ne peut être null que hors statut validé ; validated, s'il est présent, doit être cohérent avec status.",
      "Une table invalide est refusée sans écraser la table déjà active.",
    ],
    effects:
      "Après import d'une table validée, psychometricProfile() fournit " +
      "score standardisé (moyenne 100, écart-type 15), percentile et " +
      "intervalle de confiance PAR DOMAINE ; scoreReport() les reprend " +
      "tels quels dans byDomain. Le composite global et le QI restent " +
      "indisponibles (voir canConvertToIQ()).",
    warning:
      "NOETIQ ne peut vérifier ni la provenance d'une table importée, " +
      "ni son applicabilité à la personne évaluée : la responsabilité " +
      "du protocole incombe à qui importe la table.",
  };
}

/* ------------------------------------------------------------------ */
/* Rapport de notation                                                 */
/* ------------------------------------------------------------------ */

function sanitizeRaw(globalRaw, entryIsObject) {
  if (!entryIsObject || !isPlainObject(globalRaw)) {
    return { correct: null, total: null, percent: null };
  }
  const correct = validCount(globalRaw.correct);
  const total = validCount(globalRaw.total);
  if (correct === null || total === null || correct > total) {
    return { correct: null, total: null, percent: null };
  }
  return {
    correct,
    total,
    percent: total > 0 ? validPercent(globalRaw.percent) : null,
  };
}

function normativeCell(cell, kind) {
  // cell : { value, available, code, reason } de psychometricProfile().
  if (!isPlainObject(cell) || cell.value === null || cell.value === undefined) {
    return {
      value: null,
      available: false,
      code: isPlainObject(cell) && nonEmptyString(cell.code) ? cell.code : null,
      reason: isPlainObject(cell) && nonEmptyString(cell.reason)
        ? cell.reason
        : "Valeur normative indisponible sans normes validées applicables.",
    };
  }
  if (kind === 'standardized' && isPlainObject(cell.value)) {
    return {
      value: isFiniteNumber(cell.value.standardized) ? cell.value.standardized : null,
      available: isFiniteNumber(cell.value.standardized),
      code: null,
      reason: null,
      scale: STANDARD_SCALE_LABEL,
      detail: cell.value,
    };
  }
  return { value: cell.value, available: true, code: null, reason: null };
}

function buildByDomain(profile, entryIsObject) {
  if (!entryIsObject || !profile || !isPlainObject(profile.rawScores?.byDomain)) {
    return {};
  }
  const out = {};
  for (const [domainId, raw] of Object.entries(profile.rawScores.byDomain)) {
    const correct = validCount(raw?.correct);
    const total = validCount(raw?.total);
    const countsValid = correct !== null && total !== null && correct <= total;
    out[domainId] = {
      id: domainId,
      name: nonEmptyString(raw?.name) ? raw.name : domainId,
      correct: countsValid ? correct : null,
      wrong: countsValid ? validCount(raw?.wrong) : null,
      total: countsValid ? total : null,
      percent: countsValid && total > 0 ? validPercent(raw?.percent) : null,
      standardized: normativeCell(profile.standardizedScores?.byDomain?.[domainId], 'standardized'),
      percentile: normativeCell(profile.percentiles?.byDomain?.[domainId], 'percentile'),
      confidenceInterval: normativeCell(profile.confidenceIntervals?.byDomain?.[domainId], 'confidenceInterval'),
    };
  }
  return out;
}

function entryDate(entry) {
  if (!isPlainObject(entry)) return null;
  for (const field of ['date', 'completedAt', 'createdAt']) {
    const value = entry[field];
    if (nonEmptyString(value) && Number.isFinite(Date.parse(value))) return value;
  }
  return null;
}

function normativePopulationText(calibration) {
  if (calibration.calibrated === true &&
      nonEmptyString(calibration.referencePopulation) &&
      calibration.referencePopulation !== UNDOCUMENTED) {
    const ageRange = typeof calibration.ageRange === 'string'
      ? calibration.ageRange
      : (isPlainObject(calibration.ageRange)
        ? (calibration.ageRange.label ||
           `${calibration.ageRange.min}-${calibration.ageRange.max} ans`)
        : UNDOCUMENTED);
    return `Population de référence déclarée par les normes importées : ` +
      `${calibration.referencePopulation} · tranche d'âge : ${ageRange} · ` +
      `version : ${calibration.normsVersion ?? UNDOCUMENTED} · ` +
      `provenance : ${calibration.provenance ?? UNDOCUMENTED} ` +
      "(protocole importé, non vérifié par NOETIQ).";
  }
  return 'Aucune population normative validée';
}

/**
 * Rapport de notation structuré d'une entrée d'historique.
 * Options : { ageBracket, history } (transmises à psychometricProfile ;
 * history ne sert qu'à l'estimation locale descriptive de fidélité de
 * psychometrics.js et n'est jamais recopié dans le rapport).
 *
 * Champs normatifs globaux : `standardized`, `percentile`,
 * `confidenceInterval` et `iq` valent null, avec la raison dans le
 * champ `<nom>Reason` correspondant et le détail structuré dans
 * `normative`. Les valeurs normatives PAR DOMAINE, quand des normes
 * validées les rendent réellement disponibles, sont dans `byDomain`.
 * Ne lève jamais d'exception, même sur entrée corrompue.
 */
export function scoreReport(entry, options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const entryIsObject = isPlainObject(entry);
  const calibration = safeCalibration();
  const profile = safeProfile(entry, opts);
  const ageBracket = resolveAgeBracket(entry, opts);
  const status = classifyResult(entry, opts);
  const experimentalIndex = validExperimentalIndex(entry);
  const raw = sanitizeRaw(profile?.rawScores?.global, entryIsObject);
  const byDomain = buildByDomain(profile, entryIsObject);
  const iqCheck = canConvertToIQ(entry, opts);

  const standardizedReason =
    calibration.calibrated === true
      ? NO_COMPOSITE_REASON +
        " Les scores standardisés par domaine, s'ils sont disponibles, figurent dans byDomain."
      : (nonEmptyString(calibration.message)
        ? calibration.message
        : "Aucun score standardisé sans normes validées.");
  const percentileReason =
    calibration.calibrated === true
      ? "Aucun percentile global : psychometrics.js ne produit de " +
        "percentile que par domaine (voir byDomain), sans composite validé."
      : "Aucun percentile sans population de référence validée : aucun " +
        "percentile n'est inventé ni estimé depuis l'indice expérimental.";
  const confidenceIntervalReason =
    calibration.calibrated === true
      ? "Aucun intervalle de confiance global sans composite validé ; " +
        "par domaine, il exige en plus une fidélité (reliability) " +
        "documentée dans la norme (voir byDomain)."
      : "Aucun intervalle de confiance sans normes validées et fidélité documentée.";
  const iqReason = iqCheck.reasons.join(' ');

  const limits = [
    "Exercices originaux d'entraînement : validité de construit, de contenu et critérielle non établies.",
    "Aucune norme validée intégrée : sans table validée importée, ni score standardisé, ni percentile, ni intervalle de confiance.",
    "L'indice expérimental (0-100) n'est ni un QI, ni un percentile, ni un score clinique.",
    "Une variation de score entre sessions reflète d'abord l'entraînement, la familiarité, la fatigue et les conditions de passation — jamais une variation d'intelligence.",
    "Les résultats par domaine sont des comptages observés, pas des sous-tests étalonnés ; ils ne se moyennent pas en score global validé.",
  ];
  if (!entryIsObject) {
    limits.push("Entrée invalide ou corrompue : seuls des champs nuls et leurs raisons sont rapportés.");
  } else if (raw.correct === null) {
    limits.push("Comptages bruts absents ou incohérents dans l'entrée : score brut rapporté comme nul plutôt que reconstruit.");
  }
  if (experimentalIndex === null) {
    limits.push("Aucun indice expérimental valide (0-100) dans l'entrée : il n'est pas recalculé depuis le pourcentage.");
  }
  if (!ageBracket) {
    limits.push("Tranche d'âge inconnue : aucune norme par âge ne pourrait s'appliquer, même importée.");
  }

  return {
    status,
    statusKey: statusKeyOf(status),
    statusLabel: status,
    statusDescription: RESULT_STATUS_DESCRIPTIONS[statusKeyOf(status)],
    raw,
    experimentalIndex,
    experimentalIndexReason: experimentalIndex === null
      ? "Aucun indice expérimental valide (nombre entre 0 et 100) stocké dans l'entrée."
      : null,
    standardized: null,
    standardizedReason,
    percentile: null,
    percentileReason,
    confidenceInterval: null,
    confidenceIntervalReason,
    iq: null,
    iqReason,
    normative: {
      standardized: { value: null, reason: standardizedReason, scale: STANDARD_SCALE_LABEL },
      percentile: { value: null, reason: percentileReason },
      confidenceInterval: { value: null, reason: confidenceIntervalReason },
      iq: { value: null, allowed: false, reasons: iqCheck.reasons },
      calibrated: calibration.calibrated === true,
      normStatus: safeCall(() => describeNormStatus(), null),
    },
    byDomain,
    normativePopulation: normativePopulationText(calibration),
    ageBracket,
    testVersion: entryIsObject && nonEmptyString(entry.testVersion)
      ? entry.testVersion
      : (entryIsObject && nonEmptyString(entry.appVersion) ? entry.appVersion : null),
    scoringVersion: entryIsObject && nonEmptyString(entry.scoringVersion)
      ? entry.scoringVersion
      : SCORING_VERSION,
    scoringEngineVersion: SCORING_ENGINE_VERSION,
    date: entryDate(entry),
    limits,
    disclaimer: PSYCHOMETRICS_DISCLAIMER,
  };
}
