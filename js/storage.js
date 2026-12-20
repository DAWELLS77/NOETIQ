// Persistance locale (localStorage) avec repli mémoire si le stockage est bloqué.
// Ne stocke que des données non sensibles : profil, préférences, historique, session en cours.

const PREFIX = 'iqtestpro.';
const memoryFallback = new Map();
let storageOk = null;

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

export function load(key, fallback = null) {
  try {
    const raw = backend() ? localStorage.getItem(PREFIX + key) : memoryFallback.get(key);
    if (raw === undefined || raw === null) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    const raw = JSON.stringify(value);
    if (backend()) localStorage.setItem(PREFIX + key, raw);
    else memoryFallback.set(key, raw);
    return true;
  } catch {
    return false;
  }
}

export function remove(key) {
  try {
    if (backend()) localStorage.removeItem(PREFIX + key);
    memoryFallback.delete(key);
  } catch { /* ignore */ }
}

export const DEFAULT_PROFILE = {
  nickname: '',
  mode: 'adult', // adult | child
  role: 'participant', // participant | examiner (étape 20, déclaratif, tout est local)
  difficultyMode: 'standard', // standard | adaptive | expert (étape 12)
  ageBracket: '',
  textSize: 'normal', // small | normal | large
  reducedMotion: false,
  showTimer: true,
};

export function loadProfile() {
  return { ...DEFAULT_PROFILE, ...(load('profile', {}) || {}) };
}

export function saveProfile(profile) {
  return save('profile', profile);
}

export function loadHistory() {
  const h = load('history', []);
  return Array.isArray(h) ? h : [];
}

export function addHistoryEntry(entry) {
  const h = loadHistory();
  h.unshift(entry);
  save('history', h.slice(0, 200));
  return h;
}

export function deleteHistoryEntry(id) {
  const h = loadHistory().filter((e) => e.id !== id);
  save('history', h);
  return h;
}

export function loadSession() {
  return load('session', null);
}

export function saveSession(session) {
  return save('session', session);
}

export function clearSession() {
  remove('session');
}

/* ---------- Étape 11 : historique d'utilisation des questions ----------
   { [questionId]: { seen, correct, lastSeenAt } } — sert à la sélection
   intelligente (éviter les répétitions, pondérer les jamais vues).
   Donnée locale non sensible, effacée avec le reste. */
export function loadQuestionUsage() {
  const u = load('questionUsage', {});
  return u && typeof u === 'object' && !Array.isArray(u) ? u : {};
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

/* ---------- Étape 19 : entraînement, STRICTEMENT séparé ----------
   L'historique d'entraînement vit sous la clé 'trainingHistory' et
   l'état d'entraînement (points, niveaux, objectif) sous
   'trainingState'. Ils ne sont JAMAIS fusionnés avec 'history'
   (évaluations) et ne produisent aucun score psychométrique. */
export function loadTrainingHistory() {
  const h = load('trainingHistory', []);
  return Array.isArray(h) ? h : [];
}

export function addTrainingEntry(entry) {
  const h = loadTrainingHistory();
  h.unshift(entry);
  save('trainingHistory', h.slice(0, 300));
  return h;
}

export function loadTrainingState() {
  const s = load('trainingState', null);
  return s && typeof s === 'object' && !Array.isArray(s) ? s : null;
}

export function saveTrainingState(state) {
  return save('trainingState', state);
}

/* ---------- Étape 20 : sessions examinateur ----------
   Clé 'examinerSessions'. Données locales uniquement : aucun compte,
   aucun serveur, aucun contrôle d'accès réel (voir js/examiner.js). */
export function loadExaminerSessions() {
  const s = load('examinerSessions', []);
  return Array.isArray(s) ? s : [];
}

export function saveExaminerSessions(sessions) {
  return save('examinerSessions', Array.isArray(sessions) ? sessions.slice(0, 200) : []);
}

export function exportAllData() {
  return {
    app: 'NOETIQ',
    exportedAt: new Date().toISOString(),
    profile: loadProfile(),
    history: loadHistory(),
    questionUsage: loadQuestionUsage(),
    trainingHistory: loadTrainingHistory(),
    trainingState: loadTrainingState(),
    examinerSessions: loadExaminerSessions(),
  };
}

export function eraseAllData() {
  ['profile', 'history', 'session', 'questionUsage',
    'trainingHistory', 'trainingState', 'examinerSessions', 'normTable'].forEach(remove);
}
