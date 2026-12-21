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

/* ================================================================== */
/* Étape 54 — Moteur de calcul du véritable QI (questionnaires        */
/* importés, étape 53)                                                 */
/*                                                                     */
/* Conversion UNIQUEMENT par une table normative officielle           */
/* autorisée, importée avec le questionnaire (droits déclarés par     */
/* l'utilisateur, provenance conservée), correspondant à la version   */
/* du questionnaire et à la tranche d'âge de la personne.             */
/*                                                                     */
/* RÈGLES NON NÉGOCIABLES :                                            */
/*   - jamais de formule arbitraire : le QI, le percentile, le score   */
/*     standardisé et les indices par domaine sont LUS dans la table  */
/*     importée (ligne correspondant au score), jamais déduits d'une  */
/*     courbe, d'un pourcentage ou de l'indice expérimental NOETIQ ;  */
/*   - jamais un score brut présenté comme un QI, jamais une          */
/*     estimation expérimentale présentée comme un QI clinique ;      */
/*   - refus explicite, avec raisons précises, dès qu'une donnée      */
/*     indispensable manque (table, source, licence/droits, version,  */
/*     population normative, description de conversion, échelle QI    */
/*     déclarée, tranche d'âge, ligne de table) ;                     */
/*   - hors bornes de la table : refus, sauf si la table déclare      */
/*     explicitement outOfRange: 'borne-documentee' (alors la ligne   */
/*     extrême est utilisée et le résultat est signalé « borné ») ;   */
/*   - intervalle de confiance : lu dans la ligne (ciLow/ciHigh), ou  */
/*     calculé uniquement si la table fournit l'erreur-type de mesure */
/*     (sem) et le niveau de confiance : QI ± z × sem, avec les z     */
/*     usuels documentés (90 % → 1,645 ; 95 % → 1,96 ; 99 % → 2,576).*/
/*     Sans ces données : pas d'intervalle inventé ;                  */
/*   - NOETIQ ne peut vérifier ni l'authenticité ni l'applicabilité   */
/*     d'une table importée : le statut le dit (« provenance          */
/*     déclarée »), ce n'est jamais présenté comme un bilan clinique  */
/*     ni comme un QI « validé par NOETIQ ».                          */
/*                                                                     */
/* Arrondis documentés : QI, score standardisé, indices par domaine   */
/* et bornes d'intervalle arrondis à l'entier le plus proche ;        */
/* percentile arrondi à une décimale. Les valeurs lues dans la table  */
/* sont conservées telles quelles dans `tableRow`.                    */
/* ================================================================== */

export const IMPORTED_IQ_STATUS =
  'QI calculé selon la table importée (provenance déclarée, non vérifiée par NOETIQ)';

/** Les six niveaux de score, à ne jamais confondre (gelés). */
export const SCORE_LEVELS = Object.freeze([
  {
    id: 'brut', label: 'Score brut',
    definition: 'Nombre de bonnes réponses (et pourcentage de réussite). Comptage observé, sans aucune conversion : ce n’est pas un QI.',
  },
  {
    id: 'pondere', label: 'Score pondéré',
    definition: 'Somme des points selon le barème du questionnaire (points par bonne réponse, pénalité éventuelle, points par question). Toujours un comptage, pas un QI.',
  },
  {
    id: 'standardise', label: 'Score standardisé',
    definition: 'Valeur lue dans la table normative importée pour le score obtenu et la tranche d’âge. Absent si la table ne le fournit pas.',
  },
  {
    id: 'percentile', label: 'Percentile',
    definition: 'Rang en pourcentage dans la population normative, lu dans la table importée. Jamais déduit du QI par une courbe supposée.',
  },
  {
    id: 'qi', label: 'QI total',
    definition: 'Valeur lue dans la table normative officielle autorisée importée, pour la version du questionnaire et la tranche d’âge correspondantes, sur l’échelle déclarée par la table (par exemple moyenne 100, écart-type 15). Sans table complète : refus, jamais de formule de remplacement.',
  },
  {
    id: 'intervalle-confiance', label: 'Intervalle de confiance',
    definition: 'Fourchette d’incertitude de mesure fournie par la table (bornes par ligne) ou calculée depuis l’erreur-type de mesure (sem) et le niveau déclarés par la table. Absent si la table ne fournit ni l’un ni l’autre.',
  },
]);

const Z_BY_CONFIDENCE_LEVEL = Object.freeze({ 90: 1.645, 95: 1.96, 99: 2.576 });

function roundInt(v) { return isFiniteNumber(v) ? Math.round(v) : null; }
function round1(v) { return isFiniteNumber(v) ? Math.round(v * 10) / 10 : null; }
function round2(v) { return isFiniteNumber(v) ? Math.round(v * 100) / 100 : null; }

function validateConversionRows(rows, path, valueField, errors) {
  if (!Array.isArray(rows) || !rows.length) {
    errors.push(`${path} : tableau de lignes de conversion non vide attendu.`);
    return;
  }
  let previous = null;
  rows.forEach((row, i) => {
    const p = `${path}[${i}]`;
    if (!isPlainObject(row)) {
      errors.push(`${p} : objet attendu.`);
      return;
    }
    if (!isFiniteNumber(row.rawMin) || !isFiniteNumber(row.rawMax)) {
      errors.push(`${p} : rawMin et rawMax (nombres) sont indispensables.`);
    } else if (row.rawMin > row.rawMax) {
      errors.push(`${p} : rawMin (${row.rawMin}) est supérieur à rawMax (${row.rawMax}).`);
    }
    if (!isFiniteNumber(row[valueField])) {
      errors.push(`${p} : « ${valueField} » (nombre) est indispensable dans chaque ligne.`);
    }
    if (row.percentile !== undefined &&
        (!isFiniteNumber(row.percentile) || row.percentile < 0 || row.percentile > 100)) {
      errors.push(`${p} : percentile doit être un nombre entre 0 et 100.`);
    }
    if (row.standardized !== undefined && !isFiniteNumber(row.standardized)) {
      errors.push(`${p} : standardized doit être un nombre.`);
    }
    const hasLow = row.ciLow !== undefined;
    const hasHigh = row.ciHigh !== undefined;
    if (hasLow !== hasHigh) {
      errors.push(`${p} : ciLow et ciHigh doivent être fournis ensemble, ou pas du tout.`);
    } else if (hasLow && (!isFiniteNumber(row.ciLow) || !isFiniteNumber(row.ciHigh) ||
        row.ciLow > row.ciHigh)) {
      errors.push(`${p} : bornes d’intervalle invalides (ciLow ≤ ciHigh attendu).`);
    }
    if (previous && isFiniteNumber(row.rawMin) && isFiniteNumber(previous.rawMax)) {
      if (row.rawMin <= previous.rawMax) {
        errors.push(`${p} : lignes qui se chevauchent ou non triées par score croissant (rawMin ${row.rawMin} ≤ rawMax précédent ${previous.rawMax}).`);
      }
      if (isFiniteNumber(row[valueField]) && isFiniteNumber(previous[valueField]) &&
          row[valueField] < previous[valueField]) {
        errors.push(`${p} : « ${valueField} » décroît quand le score augmente (${previous[valueField]} → ${row[valueField]}) : table incohérente.`);
      }
    }
    if (isPlainObject(row)) previous = row;
  });
}

/**
 * Valide une table normative importée (étape 53) pour une conversion
 * en QI. Ne vérifie ni l'authenticité ni les droits réels : elle
 * vérifie que toutes les données indispensables sont présentes et
 * cohérentes. Renvoie { ok, errors, warnings } ; ne lève jamais.
 *
 * Forme attendue :
 * {
 *   version,               // doit correspondre à la version du questionnaire
 *   source,                // source officielle de la table
 *   normativePopulation,   // population d'étalonnage décrite
 *   conversionDescription, // comment la conversion est documentée
 *   scoreBasis: 'brut' | 'pondere',
 *   iqScale: { mean, sd }, // échelle QI déclarée (ex. 100 / 15)
 *   outOfRange?: 'refus' | 'borne-documentee',   // défaut : refus
 *   sem?: nombre > 0, confidenceLevel?: 90 | 95 | 99,
 *   ageBrackets: [{
 *     id, label, minAge, maxAge,
 *     rows: [{ rawMin, rawMax, iq, percentile?, standardized?,
 *              ciLow?, ciHigh? }],
 *     domainRows?: { "<domaine>": [{ rawMin, rawMax, index,
 *                                    percentile? }] }
 *   }]
 * }
 */
export function validateImportedNormTable(table, options = {}) {
  const opts = isPlainObject(options) ? options : {};
  const errors = [];
  const warnings = [];
  if (!isPlainObject(table)) {
    return {
      ok: false,
      errors: ['Aucune table normative importée : sans table officielle autorisée, aucun QI, percentile ni score standardisé ne peut être calculé.'],
      warnings,
    };
  }
  if (!nonEmptyString(table.version)) {
    errors.push('Table normative : « version » manquante (la table doit correspondre à la version du questionnaire).');
  } else if (nonEmptyString(opts.expectedVersion) &&
      table.version.trim() !== opts.expectedVersion.trim()) {
    errors.push(`Table normative : version « ${table.version} » différente de la version du questionnaire « ${opts.expectedVersion} » : conversion refusée.`);
  }
  if (!nonEmptyString(table.source)) {
    errors.push('Table normative : « source » manquante (provenance officielle de la table indispensable).');
  }
  if (!nonEmptyString(table.normativePopulation)) {
    errors.push('Table normative : « normativePopulation » manquante (population d’étalonnage indispensable pour interpréter un QI).');
  }
  if (!nonEmptyString(table.conversionDescription)) {
    errors.push('Table normative : « conversionDescription » manquante (la conversion doit être documentée, jamais improvisée).');
  }
  if (!['brut', 'pondere'].includes(table.scoreBasis)) {
    errors.push('Table normative : « scoreBasis » doit valoir « brut » ou « pondere » (quel score entre dans la table).');
  }
  if (!isPlainObject(table.iqScale) || !isFiniteNumber(table.iqScale.mean) ||
      !isFiniteNumber(table.iqScale.sd) || table.iqScale.sd <= 0) {
    errors.push('Table normative : « iqScale » { mean, sd } avec sd > 0 est indispensable (échelle QI déclarée par la table).');
  }
  if (table.outOfRange !== undefined &&
      !['refus', 'borne-documentee'].includes(table.outOfRange)) {
    errors.push('Table normative : « outOfRange » doit valoir « refus » ou « borne-documentee ».');
  }
  if (table.sem !== undefined && (!isFiniteNumber(table.sem) || table.sem <= 0)) {
    errors.push('Table normative : « sem » (erreur-type de mesure) doit être un nombre > 0.');
  }
  if (table.confidenceLevel !== undefined &&
      !Object.prototype.hasOwnProperty.call(Z_BY_CONFIDENCE_LEVEL, table.confidenceLevel)) {
    errors.push('Table normative : « confidenceLevel » doit valoir 90, 95 ou 99.');
  }
  if ((table.sem === undefined) !== (table.confidenceLevel === undefined)) {
    warnings.push('Table normative : sem sans niveau de confiance (ou l’inverse) : aucun intervalle ne sera calculé depuis sem.');
  }
  if (!Array.isArray(table.ageBrackets) || !table.ageBrackets.length) {
    errors.push('Table normative : « ageBrackets » (tranches d’âge avec leurs lignes) est indispensable.');
  } else {
    const seenIds = new Set();
    table.ageBrackets.forEach((bracket, i) => {
      const p = `ageBrackets[${i}]`;
      if (!isPlainObject(bracket)) {
        errors.push(`${p} : objet attendu.`);
        return;
      }
      if (!nonEmptyString(bracket.id)) {
        errors.push(`${p} : « id » de tranche manquant.`);
      } else if (seenIds.has(bracket.id)) {
        errors.push(`${p} : id de tranche en double (« ${bracket.id} »).`);
      } else {
        seenIds.add(bracket.id);
      }
      if (!isFiniteNumber(bracket.minAge) || !isFiniteNumber(bracket.maxAge) ||
          bracket.minAge < 0 || bracket.minAge > bracket.maxAge) {
        errors.push(`${p} : minAge/maxAge invalides (0 ≤ minAge ≤ maxAge attendu).`);
      }
      validateConversionRows(bracket.rows, `${p}.rows`, 'iq', errors);
      if (bracket.domainRows !== undefined) {
        if (!isPlainObject(bracket.domainRows)) {
          errors.push(`${p}.domainRows : objet { domaine: lignes } attendu.`);
        } else {
          for (const [domain, rows] of Object.entries(bracket.domainRows)) {
            validateConversionRows(rows, `${p}.domainRows.${domain}`, 'index', errors);
          }
        }
      }
    });
    // Tranches qui se chevauchent : ambiguïté → refus.
    const sorted = table.ageBrackets
      .filter((b) => isPlainObject(b) && isFiniteNumber(b.minAge) && isFiniteNumber(b.maxAge))
      .sort((a, b) => a.minAge - b.minAge);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].minAge <= sorted[i - 1].maxAge) {
        errors.push(`Table normative : tranches d’âge qui se chevauchent (« ${sorted[i - 1].id} » et « ${sorted[i].id} ») : conversion ambiguë refusée.`);
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Scores brut et pondéré d'un questionnaire importé, selon son barème
 * déclaré. answers : tableau d'index de choix (ou null = sans réponse),
 * aligné sur questionnaire.questions. Aucune conversion ici.
 */
export function computeImportedScores(questionnaire, answers) {
  const questions = isPlainObject(questionnaire) && Array.isArray(questionnaire.questions)
    ? questionnaire.questions : [];
  const scoring = isPlainObject(questionnaire?.scoring) ? questionnaire.scoring : {};
  const pointsPerCorrect = isFiniteNumber(scoring.pointsPerCorrect)
    ? scoring.pointsPerCorrect : 1;
  const pointsPerWrong = isFiniteNumber(scoring.pointsPerWrong)
    ? scoring.pointsPerWrong : 0;
  const pointsPerBlank = isFiniteNumber(scoring.pointsPerBlank)
    ? scoring.pointsPerBlank : 0;
  const given = Array.isArray(answers) ? answers : [];
  let correct = 0;
  let wrong = 0;
  let blank = 0;
  let weighted = 0;
  let weightedMax = 0;
  const byDomain = {};
  const details = questions.map((q, index) => {
    const domain = nonEmptyString(q?.domain) ? q.domain : 'Sans domaine';
    const possible = isFiniteNumber(q?.points) ? q.points : pointsPerCorrect;
    const answer = given[index];
    const isBlank = answer === null || answer === undefined;
    const isCorrect = !isBlank && Number.isInteger(answer) && answer === q?.answer;
    const earned = isBlank ? pointsPerBlank : (isCorrect ? possible : pointsPerWrong);
    if (isBlank) blank += 1;
    else if (isCorrect) correct += 1;
    else wrong += 1;
    weighted += earned;
    weightedMax += possible;
    if (!byDomain[domain]) {
      byDomain[domain] = { domain, correct: 0, wrong: 0, blank: 0, total: 0, weighted: 0, weightedMax: 0 };
    }
    const d = byDomain[domain];
    d.total += 1;
    if (isBlank) d.blank += 1;
    else if (isCorrect) d.correct += 1;
    else d.wrong += 1;
    d.weighted = round2(d.weighted + earned);
    d.weightedMax = round2(d.weightedMax + possible);
    return {
      index,
      domain,
      given: isBlank ? null : answer,
      expected: Number.isInteger(q?.answer) ? q.answer : null,
      correct: isCorrect,
      blank: isBlank,
      pointsEarned: round2(earned),
      pointsPossible: round2(possible),
    };
  });
  const total = questions.length;
  return {
    correct,
    wrong,
    blank,
    total,
    percent: total > 0 ? round1((correct / total) * 100) : null,
    weighted: round2(weighted),
    weightedMax: round2(weightedMax),
    byDomain,
    details,
    scoring: { pointsPerCorrect, pointsPerWrong, pointsPerBlank },
  };
}

function lookupRow(rows, value, outOfRange) {
  const row = rows.find((r) => value >= r.rawMin && value <= r.rawMax);
  if (row) return { row, bounded: false };
  if (outOfRange === 'borne-documentee' && rows.length) {
    const boundedRow = value < rows[0].rawMin ? rows[0] : rows[rows.length - 1];
    return { row: boundedRow, bounded: true };
  }
  return { row: null, bounded: false };
}

/**
 * Conversion d'un résultat de questionnaire importé, uniquement par
 * sa table normative importée. Entrée :
 * { questionnaire, answers } ou { questionnaire, scores },
 * plus { ageYears } et/ou { ageBracketId }, { date } optionnel.
 * Renvoie toujours un objet structuré (jamais d'exception) :
 * - ok: true → iq, percentile/standardized/intervalle/indices si la
 *   table les fournit (sinon null + raison), provenance complète ;
 * - ok: false → iq: null et reasons précises du refus ; les scores
 *   brut et pondéré restent rapportés tels quels, jamais comme un QI.
 */
export function convertWithImportedTable(input = {}) {
  const opts = isPlainObject(input) ? input : {};
  const questionnaire = isPlainObject(opts.questionnaire) ? opts.questionnaire : {};
  const metadata = isPlainObject(questionnaire.metadata) ? questionnaire.metadata : {};
  const scores = isPlainObject(opts.scores) && isFiniteNumber(opts.scores.correct)
    ? opts.scores
    : computeImportedScores(questionnaire, opts.answers);
  const date = nonEmptyString(opts.date) && Number.isFinite(Date.parse(opts.date))
    ? opts.date : new Date().toISOString();
  const base = {
    raw: {
      correct: scores.correct, wrong: scores.wrong, blank: scores.blank,
      total: scores.total, percent: scores.percent,
    },
    weighted: scores.weighted,
    weightedMax: scores.weightedMax,
    byDomain: scores.byDomain,
    date,
    questionnaireVersion: nonEmptyString(metadata.version) ? metadata.version : null,
  };
  const refuse = (reasons) => ({
    ...base,
    ok: false,
    status: RESULT_STATUS.RAW,
    iq: null,
    standardized: null,
    percentile: null,
    confidenceInterval: null,
    domainIndices: null,
    scoreUsed: null,
    ageBracket: null,
    bounded: false,
    reasons,
    provenance: null,
    disclaimer:
      'Aucun QI n’est calculé : sans table normative officielle autorisée ' +
      'complète, correspondant à la version et à la tranche d’âge, NOETIQ ' +
      'rapporte uniquement le score brut et le score pondéré. Aucune ' +
      'formule arbitraire ne remplace la table.',
  });

  const reasons = [];
  if (!nonEmptyString(metadata.version)) {
    reasons.push('Version du questionnaire inconnue : impossible de vérifier que la table correspond à cette version.');
  }
  if (!nonEmptyString(metadata.licence)) {
    reasons.push('Licence / droits du questionnaire non déclarés : une conversion en QI exige une table officielle autorisée, droits documentés.');
  }
  const table = questionnaire.normativeTable;
  const validation = validateImportedNormTable(table, {
    expectedVersion: nonEmptyString(metadata.version) ? metadata.version : undefined,
  });
  reasons.push(...validation.errors);
  if (reasons.length) return refuse(reasons);

  // Tranche d'âge : par âge en années, ou par id explicite cohérent.
  const ageYears = isFiniteNumber(opts.ageYears) ? opts.ageYears : null;
  let bracket = null;
  if (nonEmptyString(opts.ageBracketId)) {
    bracket = table.ageBrackets.find((b) => b.id === opts.ageBracketId) || null;
    if (!bracket) {
      return refuse([`Tranche d’âge « ${opts.ageBracketId} » absente de la table importée (tranches disponibles : ${table.ageBrackets.map((b) => b.id).join(', ')}).`]);
    }
    if (ageYears !== null && (ageYears < bracket.minAge || ageYears > bracket.maxAge)) {
      return refuse([`Âge ${ageYears} ans hors de la tranche « ${bracket.id} » (${bracket.minAge}-${bracket.maxAge} ans) : incohérence, conversion refusée.`]);
    }
  } else if (ageYears !== null) {
    bracket = table.ageBrackets.find(
      (b) => ageYears >= b.minAge && ageYears <= b.maxAge) || null;
    if (!bracket) {
      return refuse([`Âge ${ageYears} ans hors des tranches de la table importée (${table.ageBrackets.map((b) => `${b.minAge}-${b.maxAge} ans`).join(', ')}) : aucune extrapolation, conversion refusée.`]);
    }
  } else {
    return refuse(['Âge (en années) ou tranche d’âge non renseigné : la conversion exige la tranche d’âge correspondante de la table.']);
  }

  const scoreUsedValue = table.scoreBasis === 'pondere' ? scores.weighted : scores.correct;
  const { row, bounded } = lookupRow(bracket.rows, scoreUsedValue, table.outOfRange);
  if (!row) {
    const min = bracket.rows[0].rawMin;
    const max = bracket.rows[bracket.rows.length - 1].rawMax;
    return refuse([
      `Score ${table.scoreBasis} ${scoreUsedValue} hors des bornes de la table pour la tranche « ${bracket.id} » (${min} à ${max}) : refus sans extrapolation (la table ne déclare pas de borne documentée).`,
    ]);
  }

  const iq = roundInt(row.iq);
  const percentile = isFiniteNumber(row.percentile) ? round1(row.percentile) : null;
  const standardized = isFiniteNumber(row.standardized) ? roundInt(row.standardized) : null;

  let confidenceInterval = null;
  let confidenceIntervalReason = null;
  if (isFiniteNumber(row.ciLow) && isFiniteNumber(row.ciHigh)) {
    confidenceInterval = {
      low: roundInt(row.ciLow),
      high: roundInt(row.ciHigh),
      level: isFiniteNumber(table.confidenceLevel) ? table.confidenceLevel : null,
      method: 'Bornes lues dans la ligne de la table importée.',
    };
  } else if (isFiniteNumber(table.sem) && table.sem > 0 &&
      Object.prototype.hasOwnProperty.call(Z_BY_CONFIDENCE_LEVEL, table.confidenceLevel)) {
    const margin = Z_BY_CONFIDENCE_LEVEL[table.confidenceLevel] * table.sem;
    confidenceInterval = {
      low: roundInt(row.iq - margin),
      high: roundInt(row.iq + margin),
      level: table.confidenceLevel,
      method: `QI ± ${Z_BY_CONFIDENCE_LEVEL[table.confidenceLevel]} × sem (${table.sem}), sem et niveau fournis par la table importée.`,
    };
  } else {
    confidenceIntervalReason =
      'La table ne fournit ni bornes d’intervalle par ligne, ni erreur-type de mesure (sem) avec niveau de confiance : aucun intervalle inventé.';
  }

  let domainIndices = null;
  let domainIndicesReason = null;
  if (isPlainObject(bracket.domainRows) && Object.keys(bracket.domainRows).length) {
    domainIndices = {};
    for (const [domain, rows] of Object.entries(bracket.domainRows)) {
      const domainScore = scores.byDomain?.[domain];
      if (!domainScore) {
        domainIndices[domain] = {
          index: null, percentile: null,
          reason: `Aucune question du domaine « ${domain} » dans ce questionnaire.`,
        };
        continue;
      }
      const value = table.scoreBasis === 'pondere' ? domainScore.weighted : domainScore.correct;
      const found = lookupRow(rows, value, table.outOfRange);
      domainIndices[domain] = found.row
        ? {
          index: roundInt(found.row.index),
          percentile: isFiniteNumber(found.row.percentile)
            ? round1(found.row.percentile) : null,
          scoreUsed: value,
          bounded: found.bounded,
          reason: null,
        }
        : {
          index: null, percentile: null, scoreUsed: value,
          reason: `Score du domaine « ${domain} » (${value}) hors des bornes de la table : indice refusé sans extrapolation.`,
        };
    }
  } else {
    domainIndicesReason = 'La table importée ne fournit pas d’indices par domaine.';
  }

  return {
    ...base,
    ok: true,
    status: IMPORTED_IQ_STATUS,
    iq,
    standardized,
    standardizedReason: standardized === null
      ? 'La ligne de la table ne fournit pas de score standardisé distinct du QI.'
      : null,
    percentile,
    percentileReason: percentile === null
      ? 'La ligne de la table ne fournit pas de percentile ; il n’est pas déduit du QI par une courbe supposée.'
      : null,
    confidenceInterval,
    confidenceIntervalReason,
    domainIndices,
    domainIndicesReason,
    scoreUsed: { basis: table.scoreBasis, value: scoreUsedValue },
    ageBracket: {
      id: bracket.id,
      label: nonEmptyString(bracket.label) ? bracket.label : bracket.id,
      minAge: bracket.minAge,
      maxAge: bracket.maxAge,
    },
    ageYears,
    bounded,
    boundedNote: bounded
      ? 'Score hors bornes : ligne extrême utilisée parce que la table déclare outOfRange: « borne-documentee ». Résultat borné, à interpréter avec prudence.'
      : null,
    tableRow: { ...row },
    reasons: [],
    warnings: validation.warnings,
    provenance: {
      source: table.source,
      version: table.version,
      normativePopulation: table.normativePopulation,
      conversionDescription: table.conversionDescription,
      licence: metadata.licence,
      questionnaireSource: nonEmptyString(metadata.source) ? metadata.source : null,
      iqScale: { mean: table.iqScale.mean, sd: table.iqScale.sd },
      scoreBasis: table.scoreBasis,
    },
    disclaimer:
      'QI lu dans la table normative importée avec le questionnaire, pour ' +
      'la version et la tranche d’âge correspondantes. Provenance et ' +
      'droits déclarés par l’utilisateur, non vérifiés par NOETIQ : ce ' +
      'n’est ni un bilan clinique supervisé, ni une validation par ' +
      'NOETIQ. Pour un bilan réel : psychologue qualifié.',
  };
}
