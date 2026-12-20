// Étape 25 : export anonymisé pour une étude pilote (module pur,
// sans DOM, sans localStorage, sans réseau).
//
// But : préparer, pour une future étude de validation (voir AUDIT.md),
// un export de données de passation utilisable pour l'analyse d'items
// (difficulté, discrimination, fidélité…) SANS aucune donnée
// personnelle. Ce module ne fait que TRANSFORMER des données déjà
// présentes localement ; il ne collecte rien et n'envoie rien. C'est
// l'appelant (future UI) qui décide, après consentement, de proposer
// le téléchargement du fichier produit.
//
// Garanties, par construction (liste blanche, jamais liste noire) :
// - consentement explicite OBLIGATOIRE en paramètre : sans
//   `consent: true` ou `consent: { given: true }`, la fonction lève
//   une erreur et ne produit rien ;
// - aucun pseudonyme, surnom, observation d'examinateur, titre de
//   session, identifiant d'entrée ni date exacte ne peut passer :
//   seuls les champs énumérés ci-dessous sont recopiés, un par un ;
// - l'âge n'apparaît qu'en TRANCHE, et seulement si la tranche figure
//   déjà dans le profil ET appartient aux tranches connues de
//   js/config.js (toute autre valeur devient null) ;
// - les dates sont réduites au mois (AAAA-MM), les temps de réponse
//   arrondis à 100 ms, les durées à la seconde : assez précis pour la
//   psychométrie, trop grossiers pour ré-identifier une passation ;
// - les réponses données/attendues en clair (champs `given`/`expected`
//   de l'historique) sont exclues : seuls l'id de question, son
//   domaine/niveau/catégorie et le booléen `correct` sont exportés.
//
// L'indice expérimental 0-100 est recopié tel quel quand il existe ;
// il n'est ni un QI ni un percentile (voir js/psychometrics.js).

import { MODES } from './config.js';

export const PILOT_EXPORT_VERSION = 'NOETIQ pilot-export v1';

export const PILOT_DISCLAIMER =
  "Export anonymisé NOETIQ pour étude pilote : aucune donnée " +
  "personnelle (ni pseudonyme, ni observation, ni date exacte). " +
  "L'indice expérimental (0-100) n'est ni un QI ni un percentile ; " +
  "ces données servent à étudier les exercices, pas à diagnostiquer " +
  "une personne.";

const KNOWN_AGE_BRACKETS = new Set([
  ...MODES.adult.ageBrackets,
  ...MODES.child.ageBrackets,
]);

const KNOWN_MODES = new Set(['adult', 'child']);
const KNOWN_DIFFICULTY_MODES = new Set(['standard', 'adaptive', 'expert']);
const KNOWN_KINDS = new Set(['family', 'parcours', 'evaluation', 'examiner', 'training']);

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function finiteOrNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function roundTo(v, step) {
  const n = finiteOrNull(v);
  return n === null ? null : Math.round(n / step) * step;
}

// '2026-12-20T15:30:00.000Z' -> '2026-12' ; toute valeur illisible -> null.
function monthOf(dateValue) {
  if (typeof dateValue !== 'string') return null;
  const m = dateValue.match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  const month = Number(m[2]);
  return month >= 1 && month <= 12 ? `${m[1]}-${m[2]}` : null;
}

function consentGiven(consent) {
  return consent === true || (isPlainObject(consent) && consent.given === true);
}

function anonymizeDetail(detail) {
  if (!isPlainObject(detail) || typeof detail.questionId !== 'string') return null;
  return {
    questionId: detail.questionId,
    domain: typeof detail.domain === 'string' ? detail.domain : null,
    level: typeof detail.level === 'string' ? detail.level : null,
    category: typeof detail.category === 'string' ? detail.category : null,
    subcategory: typeof detail.subcategory === 'string' ? detail.subcategory : null,
    correct: detail.correct === true,
    // Arrondi à 100 ms : suffisant pour étudier les temps, pas pour
    // empreinter une passation précise.
    responseMs: roundTo(detail.responseMs, 100),
    errorType: typeof detail.errorType === 'string' ? detail.errorType : null,
  };
}

function anonymizeDomains(entry) {
  const out = {};
  const source = isPlainObject(entry.byDomain) ? entry.byDomain : {};
  for (const [domainId, stats] of Object.entries(source)) {
    if (!isPlainObject(stats)) continue;
    out[domainId] = {
      correct: finiteOrNull(stats.correct),
      total: finiteOrNull(stats.total),
      percent: finiteOrNull(stats.percent),
      avgMs: roundTo(stats.avgMs, 100),
    };
  }
  return out;
}

function anonymizeSession(entry) {
  if (!isPlainObject(entry)) return null;
  const details = (Array.isArray(entry.details) ? entry.details : [])
    .map(anonymizeDetail)
    .filter(Boolean);
  return {
    // Pas d'id, pas de titre, pas de date exacte : mois seulement.
    month: monthOf(entry.date),
    kind: KNOWN_KINDS.has(entry.kind) ? entry.kind : null,
    // testId identifie le TEST (famille/parcours/évaluation), pas la
    // personne ; les ids de session examinateur ne sont pas repris.
    testId: typeof entry.testId === 'string' ? entry.testId : null,
    mode: KNOWN_MODES.has(entry.mode) ? entry.mode : null,
    difficultyMode: KNOWN_DIFFICULTY_MODES.has(entry.difficultyMode)
      ? entry.difficultyMode : null,
    scoringVersion: typeof entry.scoringVersion === 'string'
      ? entry.scoringVersion : null,
    total: finiteOrNull(entry.total),
    correct: finiteOrNull(entry.correct),
    percent: finiteOrNull(entry.percent),
    experimentalIndex: finiteOrNull(entry.experimentalIndex),
    pointsEarned: finiteOrNull(entry.pointsEarned),
    pointsPossible: finiteOrNull(entry.pointsPossible),
    durationSec: (() => {
      const ms = finiteOrNull(entry.durationMs) ?? finiteOrNull(entry.totalMs);
      return ms === null ? null : Math.round(ms / 1000);
    })(),
    timeExpired: entry.timeExpired === true,
    byDomain: anonymizeDomains(entry),
    details,
  };
}

/**
 * Construit l'objet d'export pilote anonymisé.
 *
 * @param {object} input
 * @param {Array}  input.history  Entrées d'historique (format actuel
 *   ou ancien ; les champs inconnus ou personnels sont ignorés).
 * @param {object} [input.profile] Profil local ; seuls `mode` et
 *   `ageBracket` (si tranche connue) sont repris. Le surnom n'est
 *   jamais lu.
 * @param {boolean|{given:boolean}} input.consent Consentement
 *   explicite de la personne (ou de son représentant) à l'export pour
 *   étude pilote. Sans `true` / `{ given: true }` : erreur levée.
 * @param {boolean} [input.includeTraining] Inclure l'entraînement
 *   (kind 'training'), exclu par défaut car séparé des évaluations.
 * @returns {object} Objet JSON-sérialisable, sans donnée personnelle.
 */
export function buildPilotExport({
  history = [],
  profile = null,
  consent = null,
  includeTraining = false,
} = {}) {
  if (!consentGiven(consent)) {
    throw new Error(
      'Export pilote refusé : consentement explicite requis ' +
      '(consent: true ou consent: { given: true }).',
    );
  }
  const sessions = (Array.isArray(history) ? history : [])
    .filter((entry) => includeTraining || !isPlainObject(entry) || entry.kind !== 'training' && entry.kind !== 'dual-task' && entry.kind !== 'nonverbal')
    .map(anonymizeSession)
    .filter(Boolean);
  const ageBracket = isPlainObject(profile) && KNOWN_AGE_BRACKETS.has(profile.ageBracket)
    ? profile.ageBracket
    : null;
  return {
    app: 'NOETIQ',
    kind: 'pilot-anonymized-export',
    version: PILOT_EXPORT_VERSION,
    disclaimer: PILOT_DISCLAIMER,
    consent: { granted: true, scope: 'etude-pilote-anonymisee' },
    exportedMonth: monthOf(new Date().toISOString()),
    participant: {
      mode: isPlainObject(profile) && KNOWN_MODES.has(profile.mode) ? profile.mode : null,
      ageBracket,
    },
    sessionCount: sessions.length,
    detailCount: sessions.reduce((sum, s) => sum + s.details.length, 0),
    sessions,
  };
}

/* Champs qui ne doivent JAMAIS apparaître dans un export pilote.
 * validatePilotExport() sert de filet de sécurité (tests, future UI)
 * en plus de la construction par liste blanche ci-dessus. */
const FORBIDDEN_KEYS = new Set([
  'nickname', 'pseudonym', 'pseudonyme', 'observations', 'observation',
  'name', 'nom', 'email', 'title', 'given', 'expected', 'prompt',
  'explanation', 'date', 'id', 'historyEntryId', 'sessionId',
]);

export function validatePilotExport(exportObj) {
  const problems = [];
  if (!isPlainObject(exportObj)) return ['export absent ou non-objet'];
  if (exportObj.kind !== 'pilot-anonymized-export') {
    problems.push('kind différent de pilot-anonymized-export');
  }
  if (!exportObj.consent || exportObj.consent.granted !== true) {
    problems.push('consentement absent de l’export');
  }
  const walk = (value, path) => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, `${path}[${i}]`));
    } else if (isPlainObject(value)) {
      for (const [key, item] of Object.entries(value)) {
        if (FORBIDDEN_KEYS.has(key)) problems.push(`champ interdit ${path}.${key}`);
        walk(item, `${path}.${key}`);
      }
    }
  };
  walk(exportObj, '$');
  const bracket = exportObj.participant && exportObj.participant.ageBracket;
  if (bracket !== null && bracket !== undefined && !KNOWN_AGE_BRACKETS.has(bracket)) {
    problems.push(`tranche d’âge inconnue : ${bracket}`);
  }
  return problems;
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Version CSV (une ligne par réponse) de l'export pilote, pour
 * l'analyse d'items dans un tableur ou un script statistique.
 * Même contenu anonymisé que buildPilotExport(), aucun champ en plus.
 */
export function pilotExportToCSV(exportObj) {
  const problems = validatePilotExport(exportObj);
  if (problems.length) {
    throw new Error(`Export pilote invalide : ${problems.join(' ; ')}`);
  }
  const header = [
    'session_index', 'month', 'kind', 'test_id', 'mode', 'age_bracket',
    'difficulty_mode', 'question_id', 'domain', 'level', 'category',
    'subcategory', 'correct', 'response_ms', 'error_type',
    'session_percent', 'experimental_index',
  ];
  const lines = [header.join(';')];
  const ageBracket = exportObj.participant ? exportObj.participant.ageBracket : null;
  (exportObj.sessions || []).forEach((session, sessionIndex) => {
    for (const detail of session.details || []) {
      lines.push([
        sessionIndex, session.month, session.kind, session.testId,
        session.mode, ageBracket, session.difficultyMode,
        detail.questionId, detail.domain, detail.level, detail.category,
        detail.subcategory, detail.correct ? 1 : 0, detail.responseMs,
        detail.errorType, session.percent, session.experimentalIndex,
      ].map(csvCell).join(';'));
    }
  });
  return lines.join('\n') + '\n';
}
