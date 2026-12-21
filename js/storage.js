// Persistance locale (localStorage) avec repli mémoire si le stockage est bloqué.
// Étape 23 — sécurité/confidentialité :
//   - schéma de données versionné (SCHEMA_VERSION, clé 'schemaVersion') ;
//     les données d'avant l'étape 23 (sans version) sont le schéma v1 et
//     restent lisibles telles quelles (migration non destructive) ;
//   - toute donnée relue est assainie (types coercés, chaînes bornées,
//     nombres finis) : un localStorage corrompu ou une sauvegarde
//     importée ne peut pas injecter de HTML via les champs numériques
//     ou textuels rendus par les vues ;
//   - JSON corrompu : clé signalée via corruptedKeys(), valeur d'origine
//     NON écrasée tant que l'utilisateur n'enregistre rien par-dessus ;
//   - échec d'écriture (quota plein…) : lastStorageError() le rapporte,
//     save() renvoie false (les appelants critiques avertissent) ;
//   - export complet versionné + restauration validée (validateBackup /
//     importBackup), effacement de TOUTES les clés connues.
// Données en clair dans localStorage : aucun chiffrement n'est prétendu
// (voir page Confidentialité). Aucune donnée ne quitte l'appareil.

// Étapes 38-39 : assainissement des champs comportementaux et du
// journal de session (modules purs, sans import : aucun cycle).
import { cleanBehaviorSummary, cleanBehaviorState } from './behavior.js';
import { cleanJournal, cleanSessionConditions } from './session-conditions.js';
// Étape 58 : état de collection (succès/XP), module pur sans import
// (aucun cycle) ; son assainissement fait foi ici aussi.
import { cleanAchievementState } from './achievements.js';
// Étapes 59-60 : laboratoire auditif (module pur, aucun cycle).
import { cleanAuditoryState } from './auditory.js';

const PREFIX = 'iqtestpro.';
export const SCHEMA_VERSION = 2;
export const DATA_KEYS = [
  'profile', 'settings', 'history', 'session', 'questionUsage',
  'trainingHistory', 'trainingState', 'examinerSessions', 'normTable',
  'customQuestions', // étape 26 : questions personnalisées (éditeur)
  'labHistory', // étape 43 : laboratoire cognitif, séparé des évaluations
  'importedQuestionnaires', // étape 53 : questionnaires importés (local, jamais synchronisés)
  'achievements', // étape 58 : collection de succès/XP (séparée des résultats)
  'auditoryLab', // étapes 59-60 : laboratoire auditif (historiques séparés)
  'schemaVersion',
];
const memoryFallback = new Map();
let storageOk = null;
let lastError = null;
const corrupted = new Set();

function backend() {
  if (storageOk === null) {
    try {
      const k = PREFIX + '__test__';
      localStorage.setItem(k, '1');
      localStorage.removeItem(k);
      storageOk = true;
    } catch {
      storageOk = false;
    }
  }
  return storageOk;
}

export function storageAvailable() {
  return backend();
}

/** Dernier échec d'écriture : { key, name } ou null. */
export function lastStorageError() {
  return lastError;
}

/** Clés dont le JSON stocké est illisible (données non écrasées). */
export function corruptedKeys() {
  return [...corrupted];
}

export function load(key, fallback = null) {
  try {
    const raw = backend() ? localStorage.getItem(PREFIX + key) : memoryFallback.get(key);
    if (raw === undefined || raw === null) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      corrupted.add(key);
      return fallback;
    }
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    const raw = JSON.stringify(value);
    if (raw === undefined) return false;
    if (backend()) localStorage.setItem(PREFIX + key, raw);
    else memoryFallback.set(key, raw);
    corrupted.delete(key);
    if (lastError && lastError.key === key) lastError = null;
    return true;
  } catch (err) {
    lastError = { key, name: (err && err.name) || 'Error' };
    return false;
  }
}

export function remove(key) {
  try {
    if (backend()) localStorage.removeItem(PREFIX + key);
    memoryFallback.delete(key);
    corrupted.delete(key);
  } catch { /* ignore */ }
}

/* Clés du compte optionnel (js/auth.js, js/sync.js), hors préfixe
   iqtestpro. : session, vérificateur PKCE et état de synchronisation
   (consentement inclus). Elles font partie des données locales
   NOETIQ : comptées dans l'usage et effacées par eraseAllData(). */
const ACCOUNT_KEYS = [
  'noetiq-auth.session', 'noetiq-auth.code-verifier', 'noetiq-sync-state',
];

/** Taille approximative occupée par les clés NOETIQ (octets UTF-16). */
export function storageUsageBytes() {
  let total = 0;
  for (const key of DATA_KEYS) {
    try {
      const raw = backend() ? localStorage.getItem(PREFIX + key) : memoryFallback.get(key);
      if (raw) total += (PREFIX.length + key.length + raw.length) * 2;
    } catch { /* ignore */ }
  }
  for (const key of ACCOUNT_KEYS) {
    try {
      const raw = backend() ? localStorage.getItem(key) : null;
      if (raw) total += (key.length + raw.length) * 2;
    } catch { /* ignore */ }
  }
  return total;
}

/* ---------- Assainissement (données relues / importées) ---------- */

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function cleanString(v, max = 500) {
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function cleanNumber(v, { min = null, max = null, fallback = null } = {}) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  let out = n;
  if (min !== null) out = Math.max(min, out);
  if (max !== null) out = Math.min(max, out);
  return out;
}

function cleanInt(v, opts = {}) {
  const n = cleanNumber(v, opts);
  return n === null ? null : Math.round(n);
}

// Copie profonde de données JSON pures : clés dangereuses retirées,
// profondeur et taille bornées. Sert aux objets libres (figure,
// trainingState, accessibility…) sans jamais faire confiance à l'entrée.
export function cleanPlainData(value, depth = 0) {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return value.slice(0, 4000);
  if (depth > 8) return null;
  if (Array.isArray(value)) {
    return value.slice(0, 500).map((v) => cleanPlainData(v, depth + 1));
  }
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 200)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      out[k.slice(0, 100)] = cleanPlainData(v, depth + 1);
    }
    return out;
  }
  return null;
}

const HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;

// Figure SVG stockée dans un détail : couleurs validées (sinon retirées,
// le rendu retombe sur ses défauts), le reste en données pures bornées.
function cleanFigure(fig) {
  if (!isPlainObject(fig)) return null;
  const out = cleanPlainData(fig);
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    for (const key of ['color', 'top', 'left', 'right']) {
      if (key in node && !(typeof node[key] === 'string' && HEX_COLOR.test(node[key]))) {
        delete node[key];
      }
    }
    Object.values(node).forEach(walk);
  };
  walk(out);
  return out;
}

function cleanIndicatorMap(map) {
  if (!isPlainObject(map)) return {};
  const out = {};
  for (const [k, v] of Object.entries(map).slice(0, 100)) {
    if (DANGEROUS_KEYS.has(k) || !isPlainObject(v)) continue;
    out[k.slice(0, 100)] = {
      correct: cleanInt(v.correct, { min: 0, fallback: 0 }),
      wrong: cleanInt(v.wrong, { min: 0, fallback: 0 }),
      total: cleanInt(v.total, { min: 0, fallback: 0 }),
      percent: cleanNumber(v.percent, { min: 0, max: 100, fallback: 0 }),
      avgMs: cleanNumber(v.avgMs, { min: 0 }),
    };
  }
  return out;
}

function cleanDetail(d) {
  if (!isPlainObject(d)) return null;
  return {
    questionId: cleanString(d.questionId, 100),
    prompt: cleanString(d.prompt, 2000),
    family: cleanString(d.family, 50),
    domain: cleanString(d.domain, 50),
    level: cleanString(d.level, 50),
    category: cleanString(d.category, 100),
    subcategory: cleanString(d.subcategory, 100),
    correct: d.correct === true,
    given: cleanString(d.given, 2000),
    expected: cleanString(d.expected, 2000),
    explanation: cleanString(d.explanation, 4000),
    responseMs: cleanNumber(d.responseMs, { min: 0 }),
    figure: cleanFigure(d.figure),
    ...(typeof d.errorType === 'string' ? { errorType: d.errorType.slice(0, 50) } : {}),
    ...(d.practice === true ? { practice: true } : {}),
    ...(d.custom === true ? { custom: true } : {}),
    // Étapes 32/34/35 : champs fins (calibration, mémoire, attention).
    ...(typeof d.memoryType === 'string' ? { memoryType: d.memoryType.slice(0, 50) } : {}),
    ...(typeof d.attentionModule === 'string' ? { attentionModule: d.attentionModule.slice(0, 50) } : {}),
    ...(typeof d.trialType === 'string' ? { trialType: d.trialType.slice(0, 50) } : {}),
    ...(typeof d.deferredPhase === 'string' ? { deferredPhase: d.deferredPhase.slice(0, 50) } : {}),
    ...(typeof d.deferredGroup === 'string' ? { deferredGroup: d.deferredGroup.slice(0, 100) } : {}),
    ...(typeof d.questionVersion === 'string' ? { questionVersion: d.questionVersion.slice(0, 50) } : {}),
    ...(typeof d.nonverbalType === 'string' ? { nonverbalType: d.nonverbalType.slice(0, 50) } : {}),
    ...(['number','string'].includes(typeof d.previousRuleAnswer)
      ? { previousRuleAnswer: typeof d.previousRuleAnswer === 'string' ? d.previousRuleAnswer.slice(0, 200) : d.previousRuleAnswer } : {}),
    ...(typeof d.isTarget === 'boolean' ? { isTarget: d.isTarget } : {}),
    ...(['target','non-target'].includes(d.response) ? { response: d.response } : {}),
    ...(cleanNumber(d.delayActualSec, { min: 0 }) !== null ? { delayActualSec: cleanNumber(d.delayActualSec, { min: 0 }) } : {}),
    ...(cleanNumber(d.declaredDifficulty, { min: 0, max: 1 }) !== null ? { declaredDifficulty: cleanNumber(d.declaredDifficulty, { min: 0, max: 1 }) } : {}),
    ...(Array.isArray(d.options) ? { options: d.options.slice(0, 12).map((o) => cleanString(o, 500)) } : {}),
    // Étape 37 : champs double tâche (détails séparés, bornés).
    ...(['dualType','dualBlock','dualPhase','dualRole','condition','source']
      .reduce((acc, k) => (typeof d[k] === 'string' ? { ...acc, [k]: d[k].slice(0, 80) } : acc), {})),
    ...(d.experimental === true ? { experimental: true } : {}),
    ...(d.excludeFromScoring === true ? { excludeFromScoring: true } : {}),
    ...(Array.isArray(d.targetTokens) ? { targetTokens: d.targetTokens.slice(0, 30).map((t) => cleanString(t, 80)) } : {}),
    ...(typeof d.givenRaw === 'string' ? { givenRaw: d.givenRaw.slice(0, 1000) } : {}),
  };
}

/** Entrée d'historique assainie, ou null si inexploitable. */
export function cleanHistoryEntry(entry) {
  if (!isPlainObject(entry)) return null;
  const id = cleanString(entry.id, 100);
  if (!id) return null;
  const date = cleanString(entry.date, 40);
  const profile = Array.isArray(entry.profile)
    ? entry.profile.filter(isPlainObject).slice(0, 12).map((p) => ({
      id: cleanString(p.id, 50),
      name: cleanString(p.name, 100),
      correct: cleanInt(p.correct, { min: 0, fallback: 0 }),
      wrong: cleanInt(p.wrong, { min: 0, fallback: 0 }),
      total: cleanInt(p.total, { min: 0, fallback: 0 }),
      percent: cleanNumber(p.percent, { min: 0, max: 100, fallback: 0 }),
      avgMs: cleanNumber(p.avgMs, { min: 0 }),
    }))
    : [];
  const domainList = (list) => (Array.isArray(list)
    ? list.filter(isPlainObject).slice(0, 12).map((d) => ({
      id: cleanString(d.id, 50),
      name: cleanString(d.name, 100),
      percent: cleanNumber(d.percent, { min: 0, max: 100, fallback: 0 }),
      total: cleanInt(d.total, { min: 0, fallback: 0 }),
    }))
    : []);
  const out = {
    id,
    date: Number.isFinite(Date.parse(date)) ? date : new Date(0).toISOString(),
    testId: cleanString(entry.testId, 100),
    title: cleanString(entry.title, 200) || 'Évaluation',
    kind: cleanString(entry.kind, 50) || 'family',
    mode: entry.mode === 'child' ? 'child' : 'adult',
    timeExpired: entry.timeExpired === true,
    durationMs: cleanNumber(entry.durationMs, { min: 0, fallback: 0 }),
    total: cleanInt(entry.total, { min: 0, fallback: 0 }),
    correct: cleanInt(entry.correct, { min: 0, fallback: 0 }),
    wrong: cleanInt(entry.wrong, { min: 0, fallback: 0 }),
    percent: cleanNumber(entry.percent, { min: 0, max: 100, fallback: 0 }),
    experimentalIndex: cleanNumber(entry.experimentalIndex, { min: 0, max: 100, fallback: 0 }),
    byDomain: cleanIndicatorMap(entry.byDomain),
    byLevel: cleanIndicatorMap(entry.byLevel),
    byFamily: cleanIndicatorMap(entry.byFamily),
    bySubcategory: cleanIndicatorMap(entry.bySubcategory),
    profile,
    strengths: domainList(entry.strengths),
    toWork: domainList(entry.toWork),
    speed: isPlainObject(entry.speed) ? {
      avgMs: cleanNumber(entry.speed.avgMs, { min: 0 }),
      avgCorrectMs: cleanNumber(entry.speed.avgCorrectMs, { min: 0 }),
      accuracy: cleanNumber(entry.speed.accuracy, { min: 0, max: 1 }),
      count: cleanInt(entry.speed.count, { min: 0, fallback: 0 }),
    } : null,
    avgMs: cleanNumber(entry.avgMs, { min: 0 }),
    totalMs: cleanNumber(entry.totalMs, { min: 0 }),
    difficultyMode: ['standard', 'adaptive', 'expert'].includes(entry.difficultyMode)
      ? entry.difficultyMode : undefined,
    scoringVersion: cleanString(entry.scoringVersion, 100) || undefined,
    itemBankVersion: cleanString(entry.itemBankVersion, 50) || undefined,
    difficultyHistory: Array.isArray(entry.difficultyHistory)
      ? entry.difficultyHistory.filter(isPlainObject).slice(0, 100).map((h) => ({
        atIndex: cleanInt(h.atIndex, { min: 0, fallback: 0 }),
        domain: cleanString(h.domain, 50),
        level: cleanString(h.level, 50),
        reason: cleanString(h.reason, 200),
      }))
      : [],
    pointsEarned: cleanNumber(entry.pointsEarned, { min: 0 }),
    pointsPossible: cleanNumber(entry.pointsPossible, { min: 0 }),
    details: Array.isArray(entry.details)
      ? entry.details.map(cleanDetail).filter(Boolean).slice(0, 500)
      : [],
  };
  // Champs optionnels connus (examiner, accessibilité étape 21).
  if (entry.source === 'examiner') out.source = 'examiner';
  // Étape 37 : entrée double tâche expérimentale, rapport séparé borné.
  if (entry.source === 'dual-task') out.source = 'dual-task';
  // Étape 44 : parcours non verbal analysé séparément.
  if (entry.source === 'nonverbal') out.source = 'nonverbal';
  if (isPlainObject(entry.nonverbal)) out.nonverbal = cleanPlainData(entry.nonverbal);
  // Étape 41 : configuration de passation complète (verrouillage inclus).
  if (isPlainObject(entry.passation)) out.passation = cleanPlainData(entry.passation);
  if (entry.lockAnswers === true) out.lockAnswers = true;
  // Étape 43 : champs laboratoire (historique séparé).
  for (const k of ['labId','challengeId','level']) {
    if (typeof entry[k] === 'string') out[k] = entry[k].slice(0, 100);
  }
  if (['libre','chronometre'].includes(entry.labMode)) out.labMode = entry.labMode;
  // Correction QA : série de laboratoire interrompue mais conservée
  // (exercices faits enregistrés) — marqueur + effectif prévu, pour
  // ne jamais présenter une série partielle comme complète.
  if (entry.partial === true) {
    out.partial = true;
    out.plannedTotal = cleanInt(entry.plannedTotal, { min: 0, fallback: 0 });
  }
  if (entry.experimental === true) out.experimental = true;
  if (isPlainObject(entry.dualTask)) {
    const dt = cleanPlainData(entry.dualTask);
    if (isPlainObject(dt)) {
      if (Array.isArray(dt.details)) dt.details = dt.details.slice(0, 100).map(cleanDetail).filter(Boolean);
      out.dualTask = dt;
    }
  }
  if (typeof entry.participantPseudonym === 'string') {
    out.participantPseudonym = entry.participantPseudonym.slice(0, 40);
  }
  if (typeof entry.examinerSessionId === 'string') {
    out.examinerSessionId = entry.examinerSessionId.slice(0, 100);
  }
  if (typeof entry.ageBracket === 'string') out.ageBracket = entry.ageBracket.slice(0, 30);
  // Champs d'entraînement (étape 19) : séries quotidiennes/défis.
  if (['domain', 'daily', 'challenge'].includes(entry.seriesType)) out.seriesType = entry.seriesType;
  if (typeof entry.domainId === 'string') out.domainId = entry.domainId.slice(0, 50);
  if (typeof entry.challengeId === 'string') out.challengeId = entry.challengeId.slice(0, 100);
  if (typeof entry.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.dateStr)) {
    out.dateStr = entry.dateStr;
  }
  if (isPlainObject(entry.accessibility)) {
    out.accessibility = cleanPlainData(entry.accessibility);
  }
  // Étape 26 : questions personnalisées incluses dans la passation.
  // Étape 33 : forme parallèle utilisée (retrouvable par rapport).
  if (['A','B','C','D'].includes(entry.formId)) out.formId = entry.formId;
  for (const k of ['formVersion','formSeed','parallelFormsVersion','formBlueprintId']) {
    if (typeof entry[k] === 'string') out[k] = entry[k].slice(0, 200);
  }
  if (typeof entry.evaluationId === 'string') out.evaluationId = entry.evaluationId.slice(0, 100);
  for (const k of ['formQuestionIds','formPracticeQuestionIds']) {
    if (Array.isArray(entry[k])) out[k] = entry[k].slice(0, 200).map((x) => cleanString(x, 100)).filter(Boolean);
  }
  const customCount = cleanInt(entry.customQuestionCount, { min: 0, max: 500 });
  if (customCount !== null && customCount > 0) out.customQuestionCount = customCount;
  // Étapes 38-39 : résumé comportemental borné (détail ≤ 100 questions,
  // catégories ≤ 50) et journal technique borné (≤ 60 événements).
  // Absents des anciennes entrées : champs absents = « non enregistré »,
  // jamais reconstruits. Voir js/behavior.js et js/session-conditions.js.
  const behavior = cleanBehaviorSummary(entry.behavior);
  if (behavior) out.behavior = behavior;
  const sessionConditions = cleanSessionConditions(entry.sessionConditions);
  if (sessionConditions) out.sessionConditions = sessionConditions;
  if (out.pointsEarned === null) delete out.pointsEarned;
  if (out.pointsPossible === null) delete out.pointsPossible;
  return out;
}

function cleanHistoryList(list, limit) {
  if (!Array.isArray(list)) return [];
  return list.map(cleanHistoryEntry).filter(Boolean).slice(0, limit);
}

/* ---------- Profil ---------- */

export const DEFAULT_PROFILE = {
  nickname: '',
  mode: 'adult', // adult | child
  role: 'participant', // participant | examiner (étape 20, déclaratif, tout est local)
  difficultyMode: 'standard', // standard | adaptive | expert (étape 12)
  ageBracket: '',
  textSize: 'normal', // small | normal | large | xlarge (miroir de settings, étape 21)
  reducedMotion: false,
  showTimer: true,
};

export function cleanProfile(raw) {
  const p = isPlainObject(raw) ? raw : {};
  return {
    nickname: cleanString(p.nickname, 40).trim(),
    mode: p.mode === 'child' ? 'child' : 'adult',
    role: p.role === 'examiner' ? 'examiner' : 'participant',
    difficultyMode: ['standard', 'adaptive', 'expert'].includes(p.difficultyMode)
      ? p.difficultyMode : 'standard',
    ageBracket: cleanString(p.ageBracket, 30),
    textSize: ['small', 'normal', 'large', 'xlarge'].includes(p.textSize)
      ? p.textSize : 'normal',
    reducedMotion: p.reducedMotion === true,
    showTimer: p.showTimer !== false,
  };
}

export function loadProfile() {
  return cleanProfile(load('profile', null));
}

export function saveProfile(profile) {
  return save('profile', cleanProfile(profile));
}

/* ---------- Historique d'évaluations ---------- */

export function loadHistory() {
  return cleanHistoryList(load('history', []), 200);
}

export function addHistoryEntry(entry) {
  const h = loadHistory();
  const clean = cleanHistoryEntry(entry);
  if (clean) h.unshift(clean);
  save('history', h.slice(0, 200));
  return h;
}

export function deleteHistoryEntry(id) {
  const h = loadHistory().filter((e) => e.id !== id);
  save('history', h);
  return h;
}

/* ---------- Session en cours ---------- */

export function cleanSession(raw) {
  if (!isPlainObject(raw)) return null;
  if (!Array.isArray(raw.questions) || !raw.questions.length) return null;
  const questions = raw.questions.slice(0, 500)
    .map((q) => (isPlainObject(q) ? cleanPlainData(q) : null))
    .filter(Boolean);
  if (!questions.length) return null;
  const answers = Array.isArray(raw.answers)
    ? raw.answers.slice(0, questions.length).map((a) => cleanPlainData(a))
    : [];
  while (answers.length < questions.length) answers.push(null);
  return {
    testId: cleanString(raw.testId, 100),
    title: cleanString(raw.title, 200) || 'Test',
    kind: cleanString(raw.kind, 50) || 'family',
    mode: raw.mode === 'child' ? 'child' : 'adult',
    questions,
    answers,
    responseMs: Array.isArray(raw.responseMs)
      ? raw.responseMs.slice(0, questions.length)
        .map((v) => cleanNumber(v, { min: 0 }))
      : Array(questions.length).fill(null),
    index: Math.min(cleanInt(raw.index, { min: 0, fallback: 0 }), questions.length - 1),
    remainingSec: cleanNumber(raw.remainingSec, { min: 0, fallback: 0 }),
    allowBack: raw.allowBack === true,
    startedAt: cleanNumber(raw.startedAt, { min: 0, fallback: Date.now() }),
    savedAt: cleanNumber(raw.savedAt, { min: 0, fallback: Date.now() }),
    difficultyMode: ['standard', 'adaptive', 'expert'].includes(raw.difficultyMode)
      ? raw.difficultyMode : 'standard',
    scoringVersion: cleanString(raw.scoringVersion, 100),
    sectionStarts: Array.isArray(raw.sectionStarts)
      ? raw.sectionStarts.filter(isPlainObject).slice(0, 50).map((s) => ({
        index: cleanInt(s.index, { min: 0, fallback: 0 }),
        domain: cleanString(s.domain, 50),
        family: cleanString(s.family, 50),
        label: cleanString(s.label, 100),
      }))
      : [],
    practiceCount: cleanInt(raw.practiceCount, { min: 0, fallback: 0 }),
    practiceAtStart: raw.practiceAtStart !== false,
    evaluation: isPlainObject(raw.evaluation) ? {
      id: cleanString(raw.evaluation.id, 100),
      name: cleanString(raw.evaluation.name, 200),
      estimatedMin: cleanNumber(raw.evaluation.estimatedMin, { min: 0, fallback: 0 }),
    } : null,
    difficultyHistory: Array.isArray(raw.difficultyHistory)
      ? cleanPlainData(raw.difficultyHistory) : [],
    adaptiveState: isPlainObject(raw.adaptiveState) ? cleanPlainData(raw.adaptiveState) : {},
    evaluatedIndices: Array.isArray(raw.evaluatedIndices)
      ? raw.evaluatedIndices.map((v) => cleanInt(v, { min: 0 })).filter((v) => v !== null)
      : [],
    entryMeta: isPlainObject(raw.entryMeta) ? cleanPlainData(raw.entryMeta) : null,
    accessibility: isPlainObject(raw.accessibility)
      ? cleanPlainData(raw.accessibility) : null,
    deferredTimes: isPlainObject(raw.deferredTimes)
      ? cleanPlainData(raw.deferredTimes) : {},
    dualTimes: isPlainObject(raw.dualTimes) ? cleanPlainData(raw.dualTimes) : {},
    // Étapes 38-39 : instrumentation et journal conservés après reprise
    // sécurisée (assainis/bornés à la lecture ; absents = null).
    behaviorState: isPlainObject(raw.behaviorState)
      ? cleanBehaviorState(raw.behaviorState, questions.length) : null,
    sessionJournal: cleanJournal(raw.sessionJournal),
    // Étapes 41/44 : passation complète / non verbal, reprise fidèle.
    passation: isPlainObject(raw.passation) ? cleanPlainData(raw.passation) : null,
    lockAnswers: raw.lockAnswers === true,
    lockedIndices: Array.isArray(raw.lockedIndices)
      ? raw.lockedIndices.map((v) => cleanInt(v, { min: 0 })).filter((v) => v !== null).slice(0, 500)
      : [],
  };
}

export function loadSession() {
  return cleanSession(load('session', null));
}

export function saveSession(session) {
  return save('session', session);
}

export function clearSession() {
  remove('session');
}

/* ---------- Étape 11 : historique d'utilisation des questions ---------- */

function cleanQuestionUsage(u) {
  if (!isPlainObject(u)) return {};
  const out = {};
  for (const [k, v] of Object.entries(u).slice(0, 5000)) {
    if (DANGEROUS_KEYS.has(k) || !isPlainObject(v)) continue;
    out[k.slice(0, 100)] = {
      seen: cleanInt(v.seen, { min: 0, fallback: 0 }),
      correct: cleanInt(v.correct, { min: 0, fallback: 0 }),
      lastSeenAt: typeof v.lastSeenAt === 'string' ? v.lastSeenAt.slice(0, 40) : null,
    };
  }
  return out;
}

export function loadQuestionUsage() {
  return cleanQuestionUsage(load('questionUsage', {}));
}

export function recordQuestionUsage(details) {
  const usage = loadQuestionUsage();
  const now = new Date().toISOString();
  for (const d of details || []) {
    const id = d.questionId || (d.question && d.question.id);
    if (!id || d.practice) continue;
    const entry = usage[id] || { seen: 0, correct: 0, lastSeenAt: null };
    entry.seen += 1;
    if (d.correct) entry.correct += 1;
    entry.lastSeenAt = now;
    usage[id] = entry;
  }
  save('questionUsage', usage);
  return usage;
}

/* ---------- Étape 19 : entraînement, STRICTEMENT séparé ---------- */

export function loadTrainingHistory() {
  return cleanHistoryList(load('trainingHistory', []), 300);
}

export function addTrainingEntry(entry) {
  const h = loadTrainingHistory();
  const clean = cleanHistoryEntry(entry);
  if (clean) h.unshift(clean);
  save('trainingHistory', h.slice(0, 300));
  return h;
}

export function loadTrainingState() {
  const s = load('trainingState', null);
  return isPlainObject(s) ? cleanPlainData(s) : null;
}

export function saveTrainingState(state) {
  return save('trainingState', isPlainObject(state) ? cleanPlainData(state) : state);
}

/* ---------- Étape 43 : laboratoire cognitif, STRICTEMENT séparé ----------
   Clé propre : jamais mélangé à l'historique d'évaluations, jamais
   dans l'indice expérimental ni le profil. */
export function loadLabHistory() {
  return cleanHistoryList(load('labHistory', []), 300);
}
export function addLabEntry(entry) {
  const h = loadLabHistory();
  const clean = cleanHistoryEntry(entry);
  if (clean) h.unshift(clean);
  save('labHistory', h.slice(0, 300));
  return h;
}

/* ---------- Étape 58 : collection de succès, STRICTEMENT séparée ----------
   Clé propre 'achievements' : jamais lue par le scoring, jamais
   mélangée à l'historique. Incluse dans la sauvegarde complète et
   la synchronisation (fusion par union, voir js/sync.js), effacée
   par « Tout effacer » via DATA_KEYS. */
export function loadAchievements() {
  return cleanAchievementState(load('achievements', null));
}
export function saveAchievements(state) {
  return save('achievements', cleanAchievementState(state));
}

/* ---------- Étapes 59-60 : laboratoire auditif, STRICTEMENT séparé ----------
   Clé propre 'auditoryLab' : historiques entraînement/évaluation
   distincts, jamais lus par le scoring psychométrique, jamais
   mélangés à l'historique d'évaluations. Incluse dans la sauvegarde
   complète, effacée par « Tout effacer » via DATA_KEYS. */
export function loadAuditoryState() {
  return cleanAuditoryState(load('auditoryLab', null));
}
export function saveAuditoryState(state) {
  return save('auditoryLab', cleanAuditoryState(state));
}

/* ---------- Étape 20 : sessions examinateur ---------- */

export function cleanExaminerSession(raw) {
  if (!isPlainObject(raw)) return null;
  const id = cleanString(raw.id, 100);
  if (!id) return null;
  return {
    id,
    createdAt: typeof raw.createdAt === 'string' && Number.isFinite(Date.parse(raw.createdAt))
      ? raw.createdAt.slice(0, 40) : new Date(0).toISOString(),
    participantPseudonym: cleanString(raw.participantPseudonym, 40).trim(),
    mode: raw.mode === 'child' ? 'child' : 'adult',
    parcoursId: cleanString(raw.parcoursId, 100) || null,
    evaluationId: cleanString(raw.evaluationId, 100) || null,
    familyId: cleanString(raw.familyId, 100) || null,
    domains: Array.isArray(raw.domains)
      ? raw.domains.filter((d) => typeof d === 'string').slice(0, 12)
        .map((d) => d.slice(0, 50))
      : [],
    countPerDomain: cleanInt(raw.countPerDomain, { min: 1, max: 12, fallback: 4 }),
    durationMin: cleanNumber(raw.durationMin, { min: 1, max: 240 }),
    difficultyMode: ['standard', 'adaptive', 'expert'].includes(raw.difficultyMode)
      ? raw.difficultyMode : 'standard',
    status: raw.status === 'done' ? 'done' : 'prepared',
    historyEntryId: cleanString(raw.historyEntryId, 100) || null,
    observations: cleanString(raw.observations, 4000),
  };
}

export function loadExaminerSessions() {
  const s = load('examinerSessions', []);
  return Array.isArray(s)
    ? s.map(cleanExaminerSession).filter(Boolean).slice(0, 200) : [];
}

export function saveExaminerSessions(sessions) {
  return save('examinerSessions', Array.isArray(sessions)
    ? sessions.map(cleanExaminerSession).filter(Boolean).slice(0, 200) : []);
}

/* ---------- Schéma, migration, export / restauration / effacement ---------- */

/**
 * Migration v1 (sans version) → v2 : non destructive, elle se contente
 * de marquer la version. Les réglages d'accessibilité sont créés
 * paresseusement par js/settings.js depuis l'ancien profil.
 * Renvoie la version du schéma après migration.
 */
export function migrateData() {
  const current = load('schemaVersion', null);
  if (typeof current === 'number' && current >= SCHEMA_VERSION) return current;
  save('schemaVersion', SCHEMA_VERSION);
  return SCHEMA_VERSION;
}

/**
 * Sauvegarde complète versionnée (étape 23). Inclut TOUT : profil,
 * réglages, historique, session en cours, usage des questions,
 * entraînement, sessions examinateur et table de normes importée.
 * Le fichier contient des données personnelles en clair : à conserver
 * comme un document privé.
 */
export function exportAllData() {
  const settings = load('settings', null);
  const normTable = load('normTable', null);
  return {
    app: 'NOETIQ',
    exportType: 'full-backup',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      profile: loadProfile(),
      settings: isPlainObject(settings) ? cleanPlainData(settings) : null,
      history: loadHistory(),
      session: loadSession(),
      questionUsage: loadQuestionUsage(),
      trainingHistory: loadTrainingHistory(),
      trainingState: loadTrainingState(),
      examinerSessions: loadExaminerSessions(),
      labHistory: loadLabHistory(),
      achievements: loadAchievements(),
      auditoryLab: loadAuditoryState(),
      normTable: isPlainObject(normTable) ? cleanPlainData(normTable) : null,
    },
  };
}

/**
 * Valide une sauvegarde (format v2 ci-dessus, ou ancien export v1 à
 * plat d'avant l'étape 23) SANS rien écrire. Renvoie
 * { ok, errors:[], warnings:[], data:{…assaini…}|null, counts:{} }.
 * Toute section au mauvais type refuse la sauvegarde entière ;
 * les entrées individuelles inexploitables sont écartées avec warning.
 */
export function validateBackup(raw) {
  const errors = [];
  const warnings = [];
  if (!isPlainObject(raw)) {
    return { ok: false, errors: ['Le fichier ne contient pas un objet JSON.'], warnings, data: null, counts: {} };
  }
  if (raw.app !== undefined && raw.app !== 'NOETIQ') {
    errors.push(`Sauvegarde d’une autre application (« ${cleanString(raw.app, 50)} ») : refusée.`);
  }
  const version = typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 1;
  if (version > SCHEMA_VERSION) {
    errors.push(`Schéma v${version} plus récent que celui de cette version de NOETIQ (v${SCHEMA_VERSION}) : mets l’application à jour avant de restaurer.`);
  }
  // v2 : sections sous `data` ; v1 : sections à la racine.
  const src = isPlainObject(raw.data) ? raw.data : raw;
  const section = (name, kind) => {
    const v = src[name];
    if (v === undefined || v === null) return null;
    if (kind === 'array' && !Array.isArray(v)) {
      errors.push(`Section « ${name} » : tableau attendu.`);
      return null;
    }
    if (kind === 'object' && !isPlainObject(v)) {
      errors.push(`Section « ${name} » : objet attendu.`);
      return null;
    }
    return v;
  };
  const rawHistory = section('history', 'array');
  const rawTraining = section('trainingHistory', 'array');
  const rawExaminer = section('examinerSessions', 'array');
  const rawLab = section('labHistory', 'array');
  const data = {
    profile: section('profile', 'object') ? cleanProfile(src.profile) : null,
    settings: section('settings', 'object') ? cleanPlainData(src.settings) : null,
    history: rawHistory ? cleanHistoryList(rawHistory, 200) : null,
    session: section('session', 'object') ? cleanSession(src.session) : null,
    questionUsage: section('questionUsage', 'object')
      ? cleanQuestionUsage(src.questionUsage) : null,
    trainingHistory: rawTraining ? cleanHistoryList(rawTraining, 300) : null,
    trainingState: section('trainingState', 'object')
      ? cleanPlainData(src.trainingState) : null,
    examinerSessions: rawExaminer
      ? rawExaminer.map(cleanExaminerSession).filter(Boolean).slice(0, 200) : null,
    labHistory: rawLab ? cleanHistoryList(rawLab, 300) : null,
    achievements: section('achievements', 'object')
      ? cleanAchievementState(src.achievements) : null,
    auditoryLab: section('auditoryLab', 'object')
      ? cleanAuditoryState(src.auditoryLab) : null,
    normTable: section('normTable', 'object') ? cleanPlainData(src.normTable) : null,
  };
  if (src.session && !data.session) {
    warnings.push('Session en cours illisible : elle ne sera pas restaurée.');
  }
  if (rawHistory && data.history.length < rawHistory.length) {
    warnings.push(`${rawHistory.length - data.history.length} entrée(s) d’historique inexploitable(s) écartée(s).`);
  }
  if (rawExaminer && data.examinerSessions.length < rawExaminer.length) {
    warnings.push(`${rawExaminer.length - data.examinerSessions.length} session(s) examinateur inexploitable(s) écartée(s).`);
  }
  const counts = {
    history: data.history ? data.history.length : 0,
    trainingHistory: data.trainingHistory ? data.trainingHistory.length : 0,
    examinerSessions: data.examinerSessions ? data.examinerSessions.length : 0,
    labHistory: data.labHistory ? data.labHistory.length : 0,
    achievements: data.achievements ? Object.keys(data.achievements.unlocked).length : 0,
    auditorySessions: data.auditoryLab
      ? data.auditoryLab.training.length + data.auditoryLab.evaluation.length : 0,
    hasProfile: Boolean(data.profile),
    hasSettings: Boolean(data.settings),
    hasSession: Boolean(data.session),
    hasNormTable: Boolean(data.normTable),
  };
  if (!Object.values(data).some((v) => v !== null)) {
    errors.push('Aucune section de données reconnue dans ce fichier.');
  }
  return { ok: errors.length === 0, errors, warnings, data: errors.length ? null : data, counts };
}

/**
 * Restaure une sauvegarde validée (remplacement complet des sections
 * présentes ; une section absente de la sauvegarde est effacée, pour
 * que l'état restauré soit exactement celui du fichier — sauf
 * normTable, renvoyée à l'appelant qui la valide via
 * js/psychometrics.js avant activation).
 * En cas d'échec d'écriture en cours de route, tentative de retour
 * à l'état précédent. Renvoie { ok, errors, warnings, counts, normTable? }.
 */
export function importBackup(raw) {
  const { ok, errors, warnings, data, counts } = validateBackup(raw);
  if (!ok) return { ok: false, errors, warnings, counts };
  const previous = {};
  for (const key of DATA_KEYS) {
    try {
      previous[key] = backend() ? localStorage.getItem(PREFIX + key)
        : (memoryFallback.get(key) ?? null);
    } catch {
      previous[key] = null;
    }
  }
  const writes = [
    ['profile', data.profile], ['settings', data.settings],
    ['history', data.history], ['session', data.session],
    ['questionUsage', data.questionUsage],
    ['trainingHistory', data.trainingHistory],
    ['trainingState', data.trainingState],
    ['examinerSessions', data.examinerSessions],
    ['labHistory', data.labHistory],
    ['achievements', data.achievements],
    ['auditoryLab', data.auditoryLab],
  ];
  for (const [key, value] of writes) {
    const done = value === null ? (remove(key), true) : save(key, value);
    if (!done) {
      // Retour arrière best-effort vers l'état d'avant restauration.
      for (const k of DATA_KEYS) {
        try {
          if (previous[k] === null || previous[k] === undefined) remove(k);
          else if (backend()) localStorage.setItem(PREFIX + k, previous[k]);
          else memoryFallback.set(k, previous[k]);
        } catch { /* ignore */ }
      }
      return {
        ok: false,
        errors: [`Échec d’écriture (${key}) : stockage plein ou bloqué. Restauration annulée, données précédentes conservées si possible.`],
        warnings, counts,
      };
    }
  }
  save('schemaVersion', SCHEMA_VERSION);
  return { ok: true, errors: [], warnings, counts, normTable: data.normTable };
}

/**
 * Efface TOUTES les données NOETIQ connues de cet appareil, session
 * du compte et consentement de synchronisation compris : après
 * effacement, l'appareil est déconnecté et rien ne peut repartir
 * tout seul vers le serveur. (La copie serveur éventuelle n'est pas
 * touchée : elle s'efface depuis la page Compte.) Les replis mémoire
 * de js/auth.js et js/sync.js sont vidés par l'appelant via
 * clearLocalSession() / resetSyncState() quand le stockage local est
 * bloqué.
 */
export function eraseAllData() {
  DATA_KEYS.forEach(remove);
  for (const key of ACCOUNT_KEYS) {
    try {
      if (backend()) localStorage.removeItem(key);
    } catch { /* ignore */ }
  }
}
