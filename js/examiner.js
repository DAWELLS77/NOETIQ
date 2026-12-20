// Étape 20 — Mode examinateur (outil expérimental, tout est local).
//
// Règles non négociables appliquées ici :
// - Ce n'est ni une certification, ni un substitut d'administration
//   standardisée (WAIS/WISC…) : avertissement affiché dans les vues.
// - Aucune fausse sécurité : les rôles sont déclaratifs, stockés en
//   localStorage sur cet appareil, sans mot de passe ni compte. Le
//   « garde d'accès » est un écran d'explication, pas un contrôle réel.
// - Le participant est un pseudonyme libre, aucune donnée personnelle
//   n'est obligatoire (surtout pour un enfant).
// - Les évaluations lancées depuis une session portent, dans
//   l'historique, source:'examiner', participantPseudonym et
//   examinerSessionId (via l'option entryMeta du moteur), pour rester
//   comparables aux autres entrées (étape 18).

import { banks, smartSelect, instantiate, buildEvaluation } from './questions.js';
import {
  LEVELS, familyById, parcoursById, evaluationById, modeConfig, servedLevels,
} from './config.js';
import { domainOf, DOMAINS } from './scoring.js';
import {
  loadProfile, saveProfile, loadHistory,
  loadExaminerSessions, saveExaminerSessions,
} from './storage.js';

export const EXAMINER_DISCLAIMER =
  'Mode examinateur expérimental de NOETIQ : il sert à préparer une passation, ' +
  'suivre les réponses et exporter les résultats. Ce n’est ni une certification, ' +
  'ni une administration standardisée (WAIS, WISC…), ni un examen psychologique ' +
  'professionnel, et il ne produit pas de QI. Tout reste sur cet appareil ' +
  '(localStorage) : aucun compte, aucun mot de passe, aucun contrôle d’accès réel.';

/* ---------- Rôles et permissions déclarées ---------- */
export const ROLES = {
  participant: {
    id: 'participant',
    name: 'Participant',
    description: 'Passe les tests et l’entraînement, consulte ses propres résultats.',
    capabilities: ['take-evaluation', 'view-own-results', 'training'],
  },
  examiner: {
    id: 'examiner',
    name: 'Examinateur',
    description: 'Prépare des sessions pour un participant (pseudonyme), lance la passation, annote et exporte.',
    capabilities: [
      'take-evaluation', 'view-own-results', 'training',
      'prepare-session', 'launch-session', 'view-session-results',
      'annotate-session', 'export-session', 'manage-sessions',
    ],
  },
};

export function normalizeRole(role) {
  return ROLES[role] ? role : 'participant';
}

export function can(role, capability) {
  const def = ROLES[normalizeRole(role)];
  return def.capabilities.includes(capability);
}

// Rôle d'utilisation stocké dans le profil (défaut 'participant').
export function getRole(profile = loadProfile()) {
  return normalizeRole(profile && profile.role);
}

export function setRole(role) {
  const profile = loadProfile();
  profile.role = normalizeRole(role);
  saveProfile(profile);
  return profile.role;
}

/* ---------- Sessions examinateur ----------
   { id, createdAt, participantPseudonym, mode:'adult'|'child',
     parcoursId|null, evaluationId|null, familyId|null,
     domains:[domainId…] (modules personnalisés ; vide = plan standard),
     countPerDomain, durationMin|null (null = durée standard),
     difficultyMode:'standard'|'adaptive'|'expert',
     status:'prepared'|'done', historyEntryId|null, observations:'' } */
export const EXAMINER_DOMAIN_IDS = DOMAINS.map((d) => d.id);

// Domaine → famille source (le spatial vit dans la famille reasoning).
export const DOMAIN_FAMILY = {
  logic: 'reasoning', spatial: 'reasoning', numeric: 'numeric',
  verbal: 'verbal', memory: 'memory', speed: 'speed',
};

const DIFFICULTY_MODES = ['standard', 'adaptive', 'expert'];

function cleanPseudonym(value) {
  return String(value ?? '').trim().slice(0, 40);
}

export function normalizeExaminerSession(raw = {}) {
  const domains = Array.isArray(raw.domains)
    ? [...new Set(raw.domains.filter((d) => EXAMINER_DOMAIN_IDS.includes(d)))]
    : [];
  const duration = Number(raw.durationMin);
  const count = Math.round(Number(raw.countPerDomain));
  return {
    id: raw.id || `exam-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: raw.createdAt || new Date().toISOString(),
    participantPseudonym: cleanPseudonym(raw.participantPseudonym),
    mode: raw.mode === 'child' ? 'child' : 'adult',
    parcoursId: parcoursById(raw.parcoursId) ? raw.parcoursId : null,
    evaluationId: evaluationById(raw.evaluationId) ? raw.evaluationId : null,
    familyId: familyById(raw.familyId) ? raw.familyId : null,
    domains,
    countPerDomain: Number.isFinite(count) ? Math.max(1, Math.min(12, count)) : 4,
    durationMin: Number.isFinite(duration) && duration > 0
      ? Math.max(1, Math.min(240, Math.round(duration))) : null,
    difficultyMode: DIFFICULTY_MODES.includes(raw.difficultyMode) ? raw.difficultyMode : 'standard',
    status: raw.status === 'done' ? 'done' : 'prepared',
    historyEntryId: raw.historyEntryId || null,
    observations: String(raw.observations ?? '').slice(0, 4000),
  };
}

export function createExaminerSession(input = {}) {
  return normalizeExaminerSession({ ...input, status: 'prepared', historyEntryId: null });
}

export function sessionDisplayName(session) {
  return cleanPseudonym(session && session.participantPseudonym) || 'Participant anonyme';
}

export function sessionTestLabel(session) {
  if (session.domains && session.domains.length) {
    const names = session.domains.map((id) => {
      const d = DOMAINS.find((x) => x.id === id);
      return d ? d.name : id;
    });
    return `Modules personnalisés : ${names.join(', ')}`;
  }
  if (session.evaluationId) return (evaluationById(session.evaluationId) || {}).name || session.evaluationId;
  if (session.parcoursId) return `Parcours ${(parcoursById(session.parcoursId) || {}).name || session.parcoursId}`;
  if (session.familyId) return (familyById(session.familyId) || {}).name || session.familyId;
  return 'Évaluation personnalisée';
}

/* ---------- CRUD : opérations pures sur liste + wrappers stockage ---------- */
export function upsertSession(list, session) {
  const normalized = normalizeExaminerSession(session);
  const rest = (list || []).filter((s) => s.id !== normalized.id);
  return [normalized, ...rest];
}

export function patchSession(list, id, patch) {
  return (list || []).map((s) =>
    (s.id === id ? normalizeExaminerSession({ ...s, ...patch, id: s.id }) : s));
}

export function removeSession(list, id) {
  return (list || []).filter((s) => s.id !== id);
}

export function listExaminerSessions() {
  return loadExaminerSessions().map(normalizeExaminerSession);
}

export function getExaminerSession(id) {
  return listExaminerSessions().find((s) => s.id === id) || null;
}

export function addExaminerSession(input) {
  const session = createExaminerSession(input);
  saveExaminerSessions(upsertSession(listExaminerSessions(), session));
  return session;
}

export function updateExaminerSession(id, patch) {
  const next = patchSession(listExaminerSessions(), id, patch);
  saveExaminerSessions(next);
  return next.find((s) => s.id === id) || null;
}

export function deleteExaminerSession(id) {
  const next = removeSession(listExaminerSessions(), id);
  saveExaminerSessions(next);
  return next;
}

export function markSessionDone(id, historyEntryId) {
  return updateExaminerSession(id, { status: 'done', historyEntryId });
}

export function historyEntryForSession(session, history = loadHistory()) {
  if (!session || !session.historyEntryId) return null;
  return history.find((e) => e.id === session.historyEntryId) || null;
}

/* ---------- Plan de lancement ----------
   Décrit exactement ce que l'agent principal doit brancher dans app.js
   s'il implémente ctx.startExaminerSession(session) ; la vue examinateur
   sait aussi lancer seule (repli) à partir de ce même plan. */
export function sessionLaunchPlan(sessionInput) {
  const session = normalizeExaminerSession(sessionInput);
  const cfg = modeConfig(session.mode);
  let kind = 'examiner';
  let testId = 'examiner-custom';
  let title = 'Session examinateur';
  let standardDurationMin = 30;
  let allowBack = true;
  if (session.evaluationId) {
    const ev = evaluationById(session.evaluationId);
    kind = 'evaluation'; testId = ev.id; title = ev.name;
    standardDurationMin = ev.timeLimitMin * cfg.timeFactor;
    allowBack = ev.allowBack;
  } else if (session.parcoursId) {
    const p = parcoursById(session.parcoursId);
    kind = 'parcours'; testId = `parcours-${p.id}`; title = `Parcours ${p.name}`;
    standardDurationMin = p.timeLimitMin * cfg.timeFactor;
    allowBack = p.allowBack;
  } else if (session.familyId) {
    const fam = familyById(session.familyId);
    kind = 'family'; testId = fam.id; title = fam.name;
    standardDurationMin = fam.timeLimitMin * cfg.timeFactor;
    allowBack = fam.allowBack;
  }
  const customModules = session.domains.length > 0;
  return {
    session,
    kind: customModules ? 'examiner' : kind,
    testId,
    title,
    mode: session.mode,
    difficultyMode: session.difficultyMode,
    durationMin: session.durationMin || Math.round(standardDurationMin),
    allowBack: session.difficultyMode === 'adaptive' ? false : allowBack,
    customModules,
    entryMeta: {
      source: 'examiner',
      participantPseudonym: session.participantPseudonym,
      examinerSessionId: session.id,
    },
  };
}

/* Construction des questions d'une session.
   - Modules personnalisés (domains non vide) : countPerDomain exercices
     par domaine coché, sélection intelligente comme buildEvaluation.
   - Sinon, plan standard : évaluation approfondie (avec entraînement
     non noté + sections), parcours ou famille via les builders existants
     — ici pour l'évaluation ; parcours/famille passent par
     questionsForParcours/questionsForFamily côté appelant si besoin.
   Retourne { questions, sectionStarts, practiceCount, evaluation } prêt
   pour new TestEngine({...plan, ...built, entryMeta: plan.entryMeta}). */
export function buildExaminerQuestions(sessionInput, { usage = {}, performance = {} } = {}) {
  const plan = sessionLaunchPlan(sessionInput);
  const { session } = plan;
  const selectionOptions = { difficultyMode: session.difficultyMode, usage, performance };

  if (!plan.customModules && session.evaluationId) {
    const ev = evaluationById(session.evaluationId);
    const built = buildEvaluation(ev, session.mode, selectionOptions);
    return {
      ...built,
      evaluation: { id: ev.id, name: ev.name, estimatedMin: ev.estimatedMin },
    };
  }

  const domains = plan.customModules
    ? session.domains
    : (session.familyId
      ? [domainOf({ family: session.familyId })]
      : EXAMINER_DOMAIN_IDS);
  const usedIds = new Set();
  const questions = [];
  const sectionStarts = [];
  domains.forEach((domainId, si) => {
    const familyId = DOMAIN_FAMILY[domainId];
    const levels = servedLevels(session.mode, session.difficultyMode);
    let pool = (banks[familyId] || []).filter((q) =>
      levels.includes(q.level) && domainOf(q) === domainId);
    if (session.difficultyMode === 'adaptive') {
      pool = pool.filter((q) => LEVELS.indexOf(q.level) <= 1);
    }
    const perf = performance[domainId];
    const targetLevel = session.difficultyMode === 'expert'
      ? LEVELS.indexOf(levels[levels.length - 1])
      : (perf && perf.percent >= 65 ? Math.min(2, levels.length - 1) : 0);
    const count = plan.customModules
      ? session.countPerDomain
      : Math.max(1, Math.round(4 * modeConfig(session.mode).questionScale));
    const picked = smartSelect(pool, Math.min(count, pool.length),
      { usage, targetLevel, excludeIds: usedIds });
    picked.forEach((q) => usedIds.add(q.id));
    if (!picked.length) return;
    sectionStarts.push({ index: questions.length, domain: domainId, family: familyId, section: si });
    const ordered = session.difficultyMode === 'standard'
      ? [...picked].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
      : picked;
    ordered.forEach((q) => questions.push({ ...instantiate(q), section: si }));
  });
  return { questions, sectionStarts, practiceCount: 0, evaluation: null };
}

/* ---------- Exports JSON / CSV (purs, testables) ---------- */
export function sessionExportObject(session, historyEntry = null) {
  return {
    app: 'NOETIQ',
    exportType: 'examiner-session',
    exportedAt: new Date().toISOString(),
    disclaimer: EXAMINER_DISCLAIMER,
    session: normalizeExaminerSession(session),
    result: historyEntry || null,
  };
}

export function sessionToJSON(session, historyEntry = null) {
  return JSON.stringify(sessionExportObject(session, historyEntry), null, 2);
}

export function sessionsToJSON(sessions, history = []) {
  return JSON.stringify({
    app: 'NOETIQ',
    exportType: 'examiner-sessions',
    exportedAt: new Date().toISOString(),
    disclaimer: EXAMINER_DISCLAIMER,
    sessions: (sessions || []).map((s) =>
      sessionExportObject(s, historyEntryForSession(s, history))),
  }, null, 2);
}

export function csvEscape(value) {
  let s = String(value ?? '');
  // Étape 23 : anti-injection de formule tableur (pseudonyme,
  // observations, réponses libres commençant par = + - @ ou tabulation).
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Séparateur ';' (Excel FR) ; l'appelant ajoute le BOM UTF-8 au Blob.
export function toCSV(rows) {
  return rows.map((row) => row.map(csvEscape).join(';')).join('\r\n');
}

const CSV_HEADER = [
  'sessionId', 'participantPseudonym', 'mode', 'test', 'status', 'createdAt',
  'difficultyMode', 'durationMin', 'observations',
  'historyEntryId', 'resultDate', 'resultTitle', 'correct', 'total', 'percent',
  'experimentalIndex', 'questionId', 'domain', 'family', 'level', 'category',
  'subcategory', 'prompt', 'given', 'expected', 'answerCorrect', 'responseMs', 'explanation',
];

function sessionCsvRows(session, historyEntry) {
  const s = normalizeExaminerSession(session);
  const base = [
    s.id, s.participantPseudonym, s.mode, sessionTestLabel(s), s.status, s.createdAt,
    s.difficultyMode, s.durationMin ?? '', s.observations,
    s.historyEntryId || '',
    historyEntry ? historyEntry.date : '',
    historyEntry ? historyEntry.title : '',
    historyEntry ? historyEntry.correct : '',
    historyEntry ? historyEntry.total : '',
    historyEntry ? historyEntry.percent : '',
    historyEntry ? historyEntry.experimentalIndex : '',
  ];
  const details = historyEntry && Array.isArray(historyEntry.details) ? historyEntry.details : [];
  if (!details.length) return [[...base, '', '', '', '', '', '', '', '', '', '', '', '']];
  return details.map((d) => [
    ...base,
    d.questionId || '', d.domain || '', d.family || '', d.level || '',
    d.category || '', d.subcategory || '', d.prompt || '', d.given || '',
    d.expected || '', d.correct ? 'oui' : 'non',
    d.responseMs ?? '', d.explanation || '',
  ]);
}

export function sessionToCSV(session, historyEntry = null) {
  return toCSV([CSV_HEADER, ...sessionCsvRows(session, historyEntry)]);
}

export function sessionsToCSV(sessions, history = []) {
  const rows = [CSV_HEADER];
  for (const s of sessions || []) {
    rows.push(...sessionCsvRows(s, historyEntryForSession(s, history)));
  }
  return toCSV(rows);
}
