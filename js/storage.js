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

export function exportAllData() {
  return {
    app: 'IQ TEST PRO',
    exportedAt: new Date().toISOString(),
    profile: loadProfile(),
    history: loadHistory(),
  };
}

export function eraseAllData() {
  ['profile', 'history', 'session'].forEach(remove);
}
