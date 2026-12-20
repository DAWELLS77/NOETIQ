// Étape 19 — Entraînement cognitif, STRICTEMENT séparé des évaluations.
//
// Règles non négociables appliquées ici :
// - L'historique d'entraînement vit sous la clé localStorage
//   'trainingHistory' (voir storage.js), l'état (points/niveaux/objectif)
//   sous 'trainingState'. Jamais fusionnés avec l'historique
//   d'évaluations ('history'), jamais lus par le scoring.
// - Aucun indice psychométrique, aucun « QI » ne sort de l'entraînement :
//   seulement des réussites, des temps et des points d'entraînement
//   (progression ludique, PAS des scores normés).
// - DÉCISION documentée : une série d'entraînement marque les questions
//   comme vues via recordQuestionUsage (fait dans test-engine.js) pour
//   éviter les répétitions lors des évaluations suivantes, sans affecter
//   aucun score d'évaluation.

import { banks, smartSelect, instantiate, customDefinitions } from './questions.js';
import { LEVELS, modeConfig, servedLevels } from './config.js';
import { domainOf } from './scoring.js';
import {
  loadTrainingHistory, addTrainingEntry, loadTrainingState, saveTrainingState,
} from './storage.js';

export const TRAINING_DISCLAIMER =
  'L’entraînement est strictement séparé des évaluations : il ne produit aucun ' +
  'score psychométrique, aucun indice et aucun QI. Les points et niveaux ' +
  'd’entraînement sont de simples repères de progression, sans normes. ' +
  'Les exercices vus en entraînement sont marqués comme « déjà vus » pour ' +
  'éviter les répétitions en évaluation, sans influencer leurs résultats.';

/* ---------- Les 6 entraînements par domaine ----------
   Mappés sur les familles/domaines existants. Le spatial n'est pas une
   famille : ce sont les questions de domaine 'spatial' de la famille
   'reasoning', filtrées exactement comme buildEvaluation (poolFor). */
export const TRAINING_DOMAINS = [
  {
    id: 'logic', name: 'Logique', family: 'reasoning', domain: 'logic', icon: 'grid',
    description: 'Matrices, motifs, suites de figures et raisonnement déductif.',
  },
  {
    id: 'numeric', name: 'Numérique', family: 'numeric', domain: 'numeric', icon: 'sigma',
    description: 'Suites de nombres, calcul mental, problèmes et proportions.',
  },
  {
    id: 'verbal', name: 'Verbal', family: 'verbal', domain: 'verbal', icon: 'book',
    description: 'Similitudes, définitions, analogies et classification de mots.',
  },
  {
    id: 'memory', name: 'Mémoire', family: 'memory', domain: 'memory', icon: 'brain',
    description: 'Empans de chiffres et de lettres, positions et rappels.',
  },
  {
    id: 'spatial', name: 'Spatial', family: 'reasoning', domain: 'spatial', icon: 'puzzle',
    description: 'Rotations mentales, transformations et visualisation dans l’espace.',
  },
  {
    id: 'speed', name: 'Vitesse', family: 'speed', domain: 'speed', icon: 'bolt',
    description: 'Recherche de symboles et correspondances rapides, correction immédiate.',
  },
];

export function trainingDomainById(id) {
  return TRAINING_DOMAINS.find((d) => d.id === id) || null;
}

/* ---------- Niveaux d'entraînement (débutant → expert) ----------
   Points d'entraînement : une bonne réponse rapporte selon le niveau de
   la question (Facile 1, Intermédiaire 2, Difficile 3, Expert 4), une
   erreur rapporte 0. Le niveau du domaine est calculé depuis le total
   cumulé. Ce sont des repères de pratique, pas des scores normés, et ils
   ne sont jamais comparés à une population. */
export const TRAINING_POINTS_BY_LEVEL = { Facile: 1, 'Intermédiaire': 2, Difficile: 3, Expert: 4 };

export const TRAINING_LEVELS = [
  { id: 'debutant', name: 'Débutant', minPoints: 0 },
  { id: 'intermediaire', name: 'Intermédiaire', minPoints: 30 },
  { id: 'avance', name: 'Avancé', minPoints: 80 },
  { id: 'expert', name: 'Expert', minPoints: 160 },
];

export function trainingLevelForPoints(points) {
  const p = Math.max(0, Number(points) || 0);
  let index = 0;
  TRAINING_LEVELS.forEach((lvl, i) => { if (p >= lvl.minPoints) index = i; });
  const current = TRAINING_LEVELS[index];
  const next = TRAINING_LEVELS[index + 1] || null;
  const progressPercent = next
    ? Math.min(100, Math.round(((p - current.minPoints) / (next.minPoints - current.minPoints)) * 100))
    : 100;
  return {
    ...current,
    index,
    points: p,
    nextLevel: next,
    pointsToNext: next ? next.minPoints - p : 0,
    progressPercent,
  };
}

// Points gagnés par une série, à partir de ses détails {level, correct}.
export function pointsForDetails(details = []) {
  return details.reduce((sum, d) =>
    sum + (d.correct ? (TRAINING_POINTS_BY_LEVEL[d.level] || 1) : 0), 0);
}

/* Niveau de question visé par la sélection selon le niveau
   d'entraînement du domaine (borné aux niveaux servis par le mode :
   un enfant ne reçoit jamais de Difficile/Expert). */
export function targetQuestionLevelIndex(trainingLevelIndex, mode = 'adult') {
  const levels = modeConfig(mode).levels;
  const wanted = Math.max(0, Math.min(TRAINING_LEVELS.length - 1, trainingLevelIndex || 0));
  return Math.min(wanted, LEVELS.indexOf(levels[levels.length - 1]));
}

/* ---------- État d'entraînement ---------- */
export function defaultTrainingState() {
  const domains = {};
  for (const d of TRAINING_DOMAINS) {
    domains[d.id] = { points: 0, sessions: 0, exercises: 0, correct: 0, lastTrainedAt: null };
  }
  return {
    domains,
    objective: { weeklySessions: 3, weeklyExercises: 30 },
    challenges: {}, // { [challengeId]: { completions, bestPercent, lastAt } }
  };
}

export function normalizeTrainingState(raw) {
  const base = defaultTrainingState();
  if (!raw || typeof raw !== 'object') return base;
  for (const d of TRAINING_DOMAINS) {
    const r = (raw.domains || {})[d.id];
    if (r && typeof r === 'object') {
      base.domains[d.id] = {
        points: Math.max(0, Number(r.points) || 0),
        sessions: Math.max(0, Number(r.sessions) || 0),
        exercises: Math.max(0, Number(r.exercises) || 0),
        correct: Math.max(0, Number(r.correct) || 0),
        lastTrainedAt: r.lastTrainedAt || null,
      };
    }
  }
  if (raw.objective && typeof raw.objective === 'object') {
    base.objective = normalizeObjective(raw.objective);
  }
  if (raw.challenges && typeof raw.challenges === 'object' && !Array.isArray(raw.challenges)) {
    base.challenges = raw.challenges;
  }
  return base;
}

export function normalizeObjective(objective = {}) {
  const clamp = (v, min, max, fallback) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  return {
    weeklySessions: clamp(objective.weeklySessions, 1, 14, 3),
    weeklyExercises: clamp(objective.weeklyExercises, 1, 500, 30),
  };
}

export function getTrainingState() {
  return normalizeTrainingState(loadTrainingState());
}

export function setTrainingObjective(objective) {
  const state = getTrainingState();
  state.objective = normalizeObjective(objective);
  saveTrainingState(state);
  return state;
}

/* ---------- Sélection d'exercices ----------
   Réutilise la banque intelligente : smartSelect (pondération par
   historique d'utilisation, niveau cible, diversité des sous-catégories)
   sur le pool du domaine, filtré comme buildEvaluation. */
export function trainingPool(domainId, mode = 'adult', difficultyMode = 'standard') {
  const def = trainingDomainById(domainId);
  if (!def) return [];
  const levels = servedLevels(mode, difficultyMode);
  // Étape 26 : l'entraînement inclut toujours les questions
  // personnalisées du domaine (jamais de score psychométrique issu).
  return [...(banks[def.family] || []),
    ...customDefinitions().filter((q) => q.family === def.family)]
    .filter((q) => levels.includes(q.level) && domainOf(q) === def.domain);
}

function sortByLevel(questions) {
  return [...questions].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
}

export function selectTrainingQuestions({
  domainId, mode = 'adult', count = 8, usage = {}, state = null,
  excludeIds = new Set(), rng = Math.random, difficultyMode = 'standard',
} = {}) {
  const pool = trainingPool(domainId, mode, difficultyMode);
  if (!pool.length) return [];
  const domainState = state && state.domains ? state.domains[domainId] : null;
  const level = trainingLevelForPoints(domainState ? domainState.points : 0);
  const targetLevel = difficultyMode === 'expert'
    ? LEVELS.indexOf(servedLevels(mode, 'expert').slice(-1)[0])
    : targetQuestionLevelIndex(level.index, mode);
  const picked = smartSelect(pool, Math.min(count, pool.length),
    { usage, targetLevel, excludeIds, rng });
  return sortByLevel(picked).map(instantiate);
}

/* ---------- Exercices quotidiens déterministes ----------
   Même jour (date locale) + même mode = même sélection d'identifiants,
   pour tout le monde sur l'appareil : le tirage est amorcé par la date
   (seed) et ignore volontairement l'historique d'utilisation.
   Limite assumée : les stimuli générés (séquences mémoire, symboles de
   vitesse) sont régénérés à chaque lancement par instantiate(), qui ne
   prend pas de graine ; la SÉLECTION (ids, ordre, niveaux) est, elle,
   strictement déterministe. */
export function localDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function seededRng(seedString) {
  // FNV-1a 32 bits → mulberry32 : petit, stable entre navigateurs/Node.
  let h = 0x811c9dc5;
  const s = String(seedString);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const DAILY_PER_DOMAIN = 1; // 1 exercice × 6 domaines = 6 exercices

export function dailyTraining(dateStr, mode = 'adult') {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))
    ? String(dateStr) : localDateStr();
  const rng = seededRng(`noetiq-daily:${date}:${mode}`);
  const targetLevel = mode === 'child' ? 0 : 1; // accessible, tous publics
  const usedIds = new Set();
  const plan = [];
  const definitions = [];
  // Ordre des domaines tourné selon la graine (déterministe aussi).
  const domains = [...TRAINING_DOMAINS];
  for (let i = domains.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [domains[i], domains[j]] = [domains[j], domains[i]];
  }
  for (const def of domains) {
    const pool = trainingPool(def.id, mode);
    const picked = smartSelect(pool, Math.min(DAILY_PER_DOMAIN, pool.length),
      { usage: {}, targetLevel, excludeIds: usedIds, rng });
    picked.forEach((q) => usedIds.add(q.id));
    plan.push({ domainId: def.id, count: picked.length });
    definitions.push(...picked);
  }
  return {
    date,
    mode,
    plan,
    questionIds: definitions.map((q) => q.id),
    questions: definitions.map(instantiate),
  };
}

export function hasTrainedDaily(history = [], dateStr = localDateStr()) {
  return history.some((e) => e.seriesType === 'daily' && entryDateStr(e) === dateStr);
}

/* ---------- Défis progressifs ----------
   Séries mixtes de longueur et/ou difficulté croissantes. Le suivi
   (terminé n fois, meilleure réussite) vit dans l'état d'entraînement. */
export const TRAINING_CHALLENGES = [
  {
    id: 'defi-echauffement', name: 'Échauffement', count: 5, difficultyMode: 'standard',
    targetLevelIndex: 0,
    description: '5 exercices mixtes, niveaux accessibles, pour démarrer en douceur.',
  },
  {
    id: 'defi-montee', name: 'La montée', count: 8, difficultyMode: 'standard',
    targetLevelIndex: 1,
    description: '8 exercices mixtes présentés du plus facile au plus difficile.',
  },
  {
    id: 'defi-endurance', name: 'Endurance', count: 12, difficultyMode: 'standard',
    targetLevelIndex: 2,
    description: '12 exercices mixtes : tenir la concentration sur la durée.',
  },
  {
    id: 'defi-expert', name: 'Défi expert', count: 10, difficultyMode: 'expert',
    targetLevelIndex: 3,
    description: '10 exercices aux niveaux les plus élevés accessibles à ton parcours.',
  },
];

export function challengeById(id) {
  return TRAINING_CHALLENGES.find((c) => c.id === id) || null;
}

export function selectChallengeQuestions(challengeId, mode = 'adult', {
  usage = {}, rng = Math.random,
} = {}) {
  const challenge = challengeById(challengeId);
  if (!challenge) return [];
  const usedIds = new Set();
  const picked = [];
  // Répartition tournante entre les 6 domaines jusqu'à atteindre count.
  let round = 0;
  while (picked.length < challenge.count && round < challenge.count + 6) {
    const def = TRAINING_DOMAINS[round % TRAINING_DOMAINS.length];
    round += 1;
    const pool = trainingPool(def.id, mode, challenge.difficultyMode);
    const targetLevel = Math.min(
      challenge.targetLevelIndex,
      LEVELS.indexOf(modeConfig(mode).levels.slice(-1)[0]));
    const [one] = smartSelect(pool, 1, { usage, targetLevel, excludeIds: usedIds, rng });
    if (one) {
      usedIds.add(one.id);
      picked.push(one);
    }
  }
  return sortByLevel(picked).map(instantiate);
}

/* ---------- Séries, streaks, objectif (fonctions pures) ---------- */
export function entryDateStr(entry) {
  if (entry && /^\d{4}-\d{2}-\d{2}$/.test(String(entry.dateStr || ''))) return entry.dateStr;
  const d = new Date(entry && entry.date);
  return Number.isNaN(d.getTime()) ? null : localDateStr(d);
}

function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d + deltaDays);
  return localDateStr(date);
}

/* Jours consécutifs d'entraînement. La série courante reste « vivante »
   si le dernier jour entraîné est hier (aujourd'hui pas encore fait). */
export function computeStreaks(history = [], todayStr = localDateStr()) {
  const days = [...new Set(history.map(entryDateStr).filter(Boolean))].sort();
  if (!days.length) return { current: 0, best: 0, trainedToday: false, lastDate: null, totalDays: 0 };
  let best = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = shiftDateStr(days[i - 1], 1) === days[i] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  const trainedToday = days.includes(todayStr);
  let current = 0;
  let cursor = trainedToday ? todayStr : shiftDateStr(todayStr, -1);
  const daySet = new Set(days);
  while (daySet.has(cursor)) {
    current += 1;
    cursor = shiftDateStr(cursor, -1);
  }
  return { current, best, trainedToday, lastDate: days[days.length - 1], totalDays: days.length };
}

// Semaine locale lundi → dimanche contenant dateStr.
export function weekRange(dateStr = localDateStr()) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const mondayOffset = (date.getDay() + 6) % 7; // lundi = 0
  const start = shiftDateStr(dateStr, -mondayOffset);
  return { start, end: shiftDateStr(start, 6) };
}

export function weeklyProgress(history = [], objective = normalizeObjective(), todayStr = localDateStr()) {
  const obj = normalizeObjective(objective);
  const { start, end } = weekRange(todayStr);
  const inWeek = history.filter((e) => {
    const ds = entryDateStr(e);
    return ds && ds >= start && ds <= end;
  });
  const sessions = inWeek.length;
  const exercises = inWeek.reduce((sum, e) => sum + (Number(e.total) || 0), 0);
  return {
    weekStart: start,
    weekEnd: end,
    sessions,
    exercises,
    objective: obj,
    sessionsPercent: Math.min(100, Math.round((sessions / obj.weeklySessions) * 100)),
    exercisesPercent: Math.min(100, Math.round((exercises / obj.weeklyExercises) * 100)),
    sessionsReached: sessions >= obj.weeklySessions,
    exercisesReached: exercises >= obj.weeklyExercises,
  };
}

/* Applique une série terminée à l'état (pur) : points par domaine
   d'après les détails, compteurs, suivi de défi, montées de niveau. */
export function applyTrainingSession(state, entry) {
  const next = normalizeTrainingState(JSON.parse(JSON.stringify(state || {})));
  const levelUps = [];
  const byDomain = {};
  for (const d of entry.details || []) {
    const domainId = trainingDomainById(d.domain) ? d.domain : null;
    if (!domainId) continue;
    byDomain[domainId] = byDomain[domainId] || { exercises: 0, correct: 0, points: 0 };
    byDomain[domainId].exercises += 1;
    if (d.correct) {
      byDomain[domainId].correct += 1;
      byDomain[domainId].points += TRAINING_POINTS_BY_LEVEL[d.level] || 1;
    }
  }
  for (const [domainId, agg] of Object.entries(byDomain)) {
    const before = trainingLevelForPoints(next.domains[domainId].points);
    next.domains[domainId].points += agg.points;
    next.domains[domainId].exercises += agg.exercises;
    next.domains[domainId].correct += agg.correct;
    next.domains[domainId].lastTrainedAt = entry.date || new Date().toISOString();
    const after = trainingLevelForPoints(next.domains[domainId].points);
    if (after.index > before.index) {
      levelUps.push({ domainId, from: before.name, to: after.name });
    }
  }
  // Une session compte pour le domaine principal si série ciblée,
  // sinon pour chaque domaine touché (quotidien / défi mixte).
  const sessionDomains = entry.domainId && byDomain[entry.domainId]
    ? [entry.domainId] : Object.keys(byDomain);
  sessionDomains.forEach((domainId) => { next.domains[domainId].sessions += 1; });
  if (entry.seriesType === 'challenge' && entry.challengeId) {
    const prev = next.challenges[entry.challengeId] || { completions: 0, bestPercent: 0, lastAt: null };
    next.challenges[entry.challengeId] = {
      completions: prev.completions + 1,
      bestPercent: Math.max(prev.bestPercent || 0, entry.percent || 0),
      lastAt: entry.date || new Date().toISOString(),
    };
  }
  return { state: next, levelUps, pointsEarned: pointsForDetails(entry.details || []) };
}

/* Enregistre une série terminée : entrée dans 'trainingHistory' +
   état mis à jour. summary vient de TestEngine (training:true) enrichi
   par la vue : { seriesType:'domain'|'daily'|'challenge', domainId,
   challengeId }. Ne touche JAMAIS à l'historique d'évaluations. */
export function recordTrainingSession(summary) {
  const entry = {
    id: summary.id || `train-${Date.now()}`,
    date: summary.date || new Date().toISOString(),
    dateStr: localDateStr(new Date(summary.date || Date.now())),
    kind: 'training',
    seriesType: summary.seriesType || 'domain',
    domainId: summary.domainId || null,
    challengeId: summary.challengeId || null,
    title: summary.title || 'Entraînement',
    mode: summary.mode || 'adult',
    timeExpired: Boolean(summary.timeExpired),
    durationMs: summary.durationMs ?? null,
    total: summary.total || 0,
    correct: summary.correct || 0,
    wrong: summary.wrong || 0,
    percent: summary.percent || 0,
    avgMs: summary.avgMs ?? null,
    totalMs: summary.totalMs ?? null,
    pointsEarned: pointsForDetails(summary.details || []),
    accessibility: summary.accessibility || null, // étape 21 : conditions de passation
    details: summary.details || [],
    // Aucun experimentalIndex, aucun profil psychométrique : volontaire.
  };
  const { state, levelUps } = applyTrainingSession(getTrainingState(), entry);
  saveTrainingState(state);
  addTrainingEntry(entry);
  return { entry, state, levelUps };
}

export function trainingDashboardData(todayStr = localDateStr()) {
  const history = loadTrainingHistory();
  const state = getTrainingState();
  const totalExercises = history.reduce((s, e) => s + (Number(e.total) || 0), 0);
  const totalCorrect = history.reduce((s, e) => s + (Number(e.correct) || 0), 0);
  return {
    history,
    state,
    streaks: computeStreaks(history, todayStr),
    weekly: weeklyProgress(history, state.objective, todayStr),
    totalSessions: history.length,
    totalExercises,
    overallPercent: totalExercises ? Math.round((totalCorrect / totalExercises) * 100) : null,
    levels: TRAINING_DOMAINS.map((def) => ({
      domain: def,
      stats: state.domains[def.id],
      level: trainingLevelForPoints(state.domains[def.id].points),
      percent: state.domains[def.id].exercises
        ? Math.round((state.domains[def.id].correct / state.domains[def.id].exercises) * 100)
        : null,
    })),
    dailyDone: hasTrainedDaily(history, todayStr),
  };
}
