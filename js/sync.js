// Synchronisation Supabase (optionnelle, avec consentement) pour NOETIQ.
//
// Principe : la sauvegarde complète de js/storage.js (exportAllData)
// est stockée telle quelle, en JSON, dans une ligne par utilisateur
// de la table PostgREST `noetiq_data` (user_id, data, updated_at),
// protégée par RLS. Aucune donnée ne part sans les trois conditions :
// configuration renseignée + session connectée + consentement explicite.
//
// API publique :
//   getSyncState()   -> { status, lastSyncAt, autoSync, consent, message }
//   setAutoSync(bool) / setSyncConsent(bool) -> nouvel état (getSyncState)
//   hasSyncConsent() -> bool ; resetSyncState() -> état effacé
//   mergeBackups(local, remote) -> sauvegarde fusionnée (fonction pure)
//   buildSyncPayload()          -> sauvegarde locale prête à envoyer
//   pushToServer()              -> { ok, lastSyncAt, updated_at } (async)
//   pullFromServer(strategy)    -> { ok, found, applied, strategy, … } (async)
//   deleteServerData()          -> { ok } (async, sans exiger le consentement)
//   syncAfterEvaluation()       -> état ; no-op silencieux si non applicable
//
// État persisté sous « noetiq-sync-state » (jamais de token dedans).
// autoSync vaut true par défaut, mais ne sert à rien sans consentement
// (false par défaut) : rien n'est envoyé tant que l'utilisateur n'a pas
// explicitement accepté la synchronisation.

import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from './supabase-config.js';
import { getSession, getCurrentUser, refreshSession } from './auth.js';
import {
  exportAllData, validateBackup, importBackup, loadProfile,
} from './storage.js';
// Étape 58 : fusion de la collection de succès (union, sans doublon).
import { mergeAchievementStates } from './achievements.js';
import { mergeAuditoryStates } from './auditory.js';

const STATE_KEY = 'noetiq-sync-state';
const TABLE_PATH = '/rest/v1/noetiq_data';

/* ---------- État local (sans tokens) ---------- */

const memoryFallback = new Map();

function storageGet(key) {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
  } catch { /* repli mémoire */ }
  return memoryFallback.has(key) ? memoryFallback.get(key) : null;
}

function storageSet(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
  } catch { /* repli mémoire */ }
  memoryFallback.set(key, value);
}

function readState() {
  const defaults = {
    lastSyncAt: null, autoSync: true, consent: false,
    pending: false, lastError: null, message: null,
  };
  try {
    const parsed = JSON.parse(storageGet(STATE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      lastSyncAt: typeof parsed.lastSyncAt === 'string' ? parsed.lastSyncAt : null,
      autoSync: parsed.autoSync !== false,
      consent: parsed.consent === true,
      pending: parsed.pending === true,
      lastError: typeof parsed.lastError === 'string' ? parsed.lastError : null,
      message: typeof parsed.message === 'string' ? parsed.message : null,
    };
  } catch {
    return defaults;
  }
}

function writeState(patch) {
  const next = { ...readState(), ...patch };
  storageSet(STATE_KEY, JSON.stringify(next));
  return next;
}

function isOnline() {
  return !(typeof navigator !== 'undefined' && navigator.onLine === false);
}

/**
 * Parcours Enfant : aucune synchronisation, jamais. Le compte est
 * réservé aux adultes ; même si un adulte s'est connecté puis a
 * basculé le profil en mode enfant sur le même appareil, ni envoi
 * ni réception ne doivent avoir lieu tant que le parcours est Enfant
 * (seule la suppression des données serveur reste possible).
 */
function isChildMode() {
  try {
    return loadProfile().mode === 'child';
  } catch {
    return false;
  }
}

/**
 * État de synchronisation pour l'interface.
 * status : 'non-configure' | 'enfant' | 'deconnecte' | 'synchronise' |
 *          'en-attente' | 'erreur' | 'hors-ligne'
 * lastSyncAt : date ISO de la dernière synchro réussie, ou null.
 */
export function getSyncState() {
  const state = readState();
  let status;
  let message;
  if (!isSupabaseConfigured()) {
    status = 'non-configure';
    message = 'Synchronisation non configurée : tes données restent uniquement sur cet appareil.';
  } else if (isChildMode()) {
    status = 'enfant';
    message = 'Parcours Enfant : aucune synchronisation, les données restent uniquement sur cet appareil.';
  } else if (!getSession()) {
    status = 'deconnecte';
    message = 'Non connecté : connecte-toi avec Google pour synchroniser tes données.';
  } else if (!isOnline()) {
    status = 'hors-ligne';
    message = 'Hors ligne : la synchronisation reprendra quand la connexion reviendra.';
  } else if (state.lastError) {
    status = 'erreur';
    message = state.lastError;
  } else if (!state.consent) {
    status = 'en-attente';
    message = 'En attente de ton accord : aucune donnée n’est envoyée sans ton consentement.';
  } else if (state.pending || !state.lastSyncAt) {
    status = 'en-attente';
    message = state.message || 'Modifications en attente d’envoi.';
  } else {
    status = 'synchronise';
    message = state.message || 'Données synchronisées.';
  }
  return {
    status,
    lastSyncAt: state.lastSyncAt,
    autoSync: state.autoSync,
    consent: state.consent,
    message,
  };
}

/** Active/désactive l'envoi automatique après chaque évaluation. */
export function setAutoSync(value) {
  writeState({ autoSync: value === true });
  return getSyncState();
}

/** Enregistre (ou retire) le consentement à la synchronisation. */
export function setSyncConsent(value) {
  writeState({ consent: value === true });
  return getSyncState();
}

export function hasSyncConsent() {
  return readState().consent === true;
}

/**
 * Efface l'état de synchronisation local (consentement, dernière
 * synchro, erreurs) : utilisé par « Tout effacer » de la Gestion des
 * données, pour qu'aucun consentement ne survive à l'effacement.
 */
export function resetSyncState() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STATE_KEY);
  } catch { /* ignore */ }
  memoryFallback.delete(STATE_KEY);
  return getSyncState();
}

/* ---------- Fusion de sauvegardes (pure, sans perte) ---------- */

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function clone(value) {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value));
}

/** Sections d'une sauvegarde (format exportAllData, ou ancien format à plat). */
function backupData(backup) {
  if (!isPlainObject(backup)) return {};
  return isPlainObject(backup.data) ? backup.data : backup;
}

function exportedAtMs(backup) {
  const t = isPlainObject(backup) ? Date.parse(backup.exportedAt || '') : NaN;
  return Number.isFinite(t) ? t : null;
}

/**
 * Union de deux listes d'entrées par `id`, sans doublon ni perte.
 * Même id des deux côtés : on garde l'entrée la plus riche (plus de
 * détails), puis la plus récente, puis la locale. Entrées sans id :
 * dédupliquées par empreinte JSON, jamais jetées. Tri par date
 * décroissante (ordre attendu par les historiques de l'app).
 * Aucune troncature ici ; les limites de js/storage.js (200/300/…)
 * s'appliquent seulement à l'import, du plus récent au plus ancien.
 */
function mergeEntryLists(localList, remoteList, dateField = 'date') {
  const byKey = new Map();
  const consider = (entry, isLocal) => {
    if (!isPlainObject(entry)) return;
    const key = typeof entry.id === 'string' && entry.id
      ? `id:${entry.id}`
      : `json:${JSON.stringify(entry)}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { entry: clone(entry), isLocal });
      return;
    }
    const richness = (e) => (Array.isArray(e.details) ? e.details.length : 0);
    const dateMs = (e) => {
      const t = Date.parse(e[dateField] || e.date || e.createdAt || '');
      return Number.isFinite(t) ? t : 0;
    };
    const candidateWins = richness(entry) > richness(existing.entry)
      || (richness(entry) === richness(existing.entry) && dateMs(entry) > dateMs(existing.entry))
      || (richness(entry) === richness(existing.entry)
        && dateMs(entry) === dateMs(existing.entry) && isLocal && !existing.isLocal);
    if (candidateWins) byKey.set(key, { entry: clone(entry), isLocal });
  };
  (Array.isArray(remoteList) ? remoteList : []).forEach((e) => consider(e, false));
  (Array.isArray(localList) ? localList : []).forEach((e) => consider(e, true));
  return [...byKey.values()]
    .map((v) => v.entry)
    .sort((a, b) => {
      const ta = Date.parse(a[dateField] || a.date || a.createdAt || '');
      const tb = Date.parse(b[dateField] || b.date || b.createdAt || '');
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });
}

/** Usage des questions : maximum par question (jamais de double comptage). */
function mergeQuestionUsage(localUsage, remoteUsage) {
  const out = {};
  for (const source of [remoteUsage, localUsage]) {
    if (!isPlainObject(source)) continue;
    for (const [id, usage] of Object.entries(source)) {
      if (!isPlainObject(usage)) continue;
      const current = out[id] || { seen: 0, correct: 0, lastSeenAt: null };
      current.seen = Math.max(current.seen, Number(usage.seen) || 0);
      current.correct = Math.max(current.correct, Number(usage.correct) || 0);
      if (typeof usage.lastSeenAt === 'string'
        && (!current.lastSeenAt || usage.lastSeenAt > current.lastSeenAt)) {
        current.lastSeenAt = usage.lastSeenAt;
      }
      out[id] = current;
    }
  }
  return out;
}

function isEmptyProfile(profile) {
  if (!isPlainObject(profile)) return true;
  return !profile.nickname
    && (!profile.mode || profile.mode === 'adult')
    && (!profile.role || profile.role === 'participant')
    && (!profile.difficultyMode || profile.difficultyMode === 'standard')
    && !profile.ageBracket;
}

/**
 * Fusionne deux sauvegardes au format exportAllData, sans perdre
 * aucune entrée d'historique. Fonction pure : entrées non modifiées.
 *
 * Règles par section (le profil n'a pas d'horodatage propre dans le
 * format actuel : `exportedAt` de la sauvegarde sert de repère) :
 *   - history / trainingHistory / labHistory / examinerSessions :
 *     union par id (voir mergeEntryLists) ;
 *   - profile : celui de la sauvegarde la plus récente (à égalité :
 *     le local), sauf si l'un est vide/par défaut et l'autre rempli —
 *     le rempli gagne, pour ne pas écraser un vrai profil par un
 *     appareil vierge exporté plus tard ;
 *   - settings / trainingState : fusion superficielle, la sauvegarde
 *     la plus récente écrase clé par clé, les clés présentes d'un
 *     seul côté sont conservées ;
 *   - questionUsage : maximum par question ;
 *   - session (test en cours) : la locale gagne toujours ; à défaut,
 *     la distante (un test en cours ne doit jamais être écrasé) ;
 *   - normTable : celle de la sauvegarde la plus récente non vide ;
 *   - achievements (étape 58) : union des succès débloqués (date la
 *     plus ancienne), XP d'action fusionnée jour par jour sans
 *     double comptage ; absente des deux côtés = null (anciennes
 *     sauvegardes inchangées).
 */
export function mergeBackups(local, remote) {
  const localData = backupData(local);
  const remoteData = backupData(remote);
  const localTime = exportedAtMs(local);
  const remoteTime = exportedAtMs(remote);
  const remoteIsNewer = remoteTime !== null && (localTime === null || remoteTime > localTime);

  let profile;
  if (!isPlainObject(localData.profile)) profile = clone(remoteData.profile) || null;
  else if (!isPlainObject(remoteData.profile)) profile = clone(localData.profile);
  else if (isEmptyProfile(localData.profile) && !isEmptyProfile(remoteData.profile)) {
    profile = clone(remoteData.profile);
  } else if (isEmptyProfile(remoteData.profile) && !isEmptyProfile(localData.profile)) {
    profile = clone(localData.profile);
  } else {
    profile = clone(remoteIsNewer ? remoteData.profile : localData.profile);
  }

  const mergeShallow = (localValue, remoteValue) => {
    if (!isPlainObject(localValue)) return clone(remoteValue) || null;
    if (!isPlainObject(remoteValue)) return clone(localValue);
    return remoteIsNewer
      ? { ...clone(localValue), ...clone(remoteValue) }
      : { ...clone(remoteValue), ...clone(localValue) };
  };

  const newestExportedAt = [local, remote]
    .filter((b) => exportedAtMs(b) !== null)
    .sort((a, b) => exportedAtMs(b) - exportedAtMs(a))[0];

  return {
    app: 'NOETIQ',
    exportType: 'full-backup',
    schemaVersion: Math.max(
      Number(isPlainObject(local) && local.schemaVersion) || 1,
      Number(isPlainObject(remote) && remote.schemaVersion) || 1,
    ),
    exportedAt: newestExportedAt ? newestExportedAt.exportedAt : null,
    data: {
      profile,
      settings: mergeShallow(localData.settings, remoteData.settings),
      history: mergeEntryLists(localData.history, remoteData.history),
      session: isPlainObject(localData.session)
        ? clone(localData.session)
        : (clone(remoteData.session) || null),
      questionUsage: mergeQuestionUsage(localData.questionUsage, remoteData.questionUsage),
      trainingHistory: mergeEntryLists(localData.trainingHistory, remoteData.trainingHistory),
      trainingState: mergeShallow(localData.trainingState, remoteData.trainingState),
      examinerSessions: mergeEntryLists(
        localData.examinerSessions, remoteData.examinerSessions, 'createdAt',
      ),
      labHistory: mergeEntryLists(localData.labHistory, remoteData.labHistory),
      normTable: (() => {
        if (!isPlainObject(localData.normTable)) return clone(remoteData.normTable) || null;
        if (!isPlainObject(remoteData.normTable)) return clone(localData.normTable);
        return clone(remoteIsNewer ? remoteData.normTable : localData.normTable);
      })(),
      achievements: (isPlainObject(localData.achievements)
        || isPlainObject(remoteData.achievements))
        ? mergeAchievementStates(localData.achievements, remoteData.achievements)
        : null,
      auditoryLab: (isPlainObject(localData.auditoryLab)
        || isPlainObject(remoteData.auditoryLab))
        ? mergeAuditoryStates(localData.auditoryLab, remoteData.auditoryLab)
        : null,
    },
  };
}

/* ---------- Charge utile ---------- */

/**
 * Sauvegarde locale prête à envoyer : exportAllData nettoyé.
 * Le test en cours (`session`) reste local et n'est jamais synchronisé
 * (il n'aurait pas de sens sur un autre appareil et écraserait celui
 * de l'appareil qui reçoit). Aucune clé d'authentification ou d'état
 * de synchronisation ne fait partie de la charge utile.
 * Note : les questions personnalisées ne sont pas dans exportAllData,
 * elles ne sont donc pas synchronisées non plus.
 */
export function buildSyncPayload() {
  const backup = exportAllData();
  const data = isPlainObject(backup.data) ? backup.data : {};
  return {
    app: 'NOETIQ',
    exportType: 'full-backup',
    schemaVersion: backup.schemaVersion,
    exportedAt: backup.exportedAt,
    data: {
      profile: data.profile ?? null,
      settings: data.settings ?? null,
      history: Array.isArray(data.history) ? data.history : [],
      session: null,
      questionUsage: isPlainObject(data.questionUsage) ? data.questionUsage : {},
      trainingHistory: Array.isArray(data.trainingHistory) ? data.trainingHistory : [],
      trainingState: data.trainingState ?? null,
      examinerSessions: Array.isArray(data.examinerSessions) ? data.examinerSessions : [],
      labHistory: Array.isArray(data.labHistory) ? data.labHistory : [],
      achievements: isPlainObject(data.achievements) ? data.achievements : null,
      auditoryLab: isPlainObject(data.auditoryLab) ? data.auditoryLab : null,
      normTable: data.normTable ?? null,
    },
  };
}

/* ---------- Appels PostgREST ---------- */

function baseUrl() {
  return String(SUPABASE_URL || '').trim().replace(/\/+$/, '');
}

async function fetchJson(url, options) {
  if (typeof globalThis.fetch !== 'function') {
    throw new Error('Connexion réseau indisponible sur cet appareil.');
  }
  const response = await globalThis.fetch(url, options);
  let data = null;
  try {
    data = typeof response.json === 'function' ? await response.json() : null;
  } catch {
    data = null;
  }
  const ok = typeof response.ok === 'boolean'
    ? response.ok
    : (response.status >= 200 && response.status < 300);
  return { ok, status: response.status || 0, data };
}

function restHeaders(session, extra = {}) {
  return {
    apikey: String(SUPABASE_ANON_KEY || '').trim(),
    Authorization: `Bearer ${session.access_token}`,
    ...extra,
  };
}

function serverErrorMessage(data, fallback) {
  const msg = data && (data.message || data.msg || data.error_description || data.error);
  return typeof msg === 'string' && msg ? `${fallback} (${msg})` : fallback;
}

/**
 * Vérifie configuration + session (rafraîchie si expirée) et, sauf
 * demande contraire, le consentement. Lève une erreur en français.
 */
async function requireSession({ consent = true, allowChild = false } = {}) {
  if (!isSupabaseConfigured()) {
    throw new Error('Synchronisation non configurée : renseigne js/supabase-config.js.');
  }
  if (!allowChild && isChildMode()) {
    throw new Error('Parcours Enfant : la synchronisation est réservée aux adultes, aucune donnée d’enfant n’est envoyée ni reçue.');
  }
  let session = getSession();
  if (!session) {
    throw new Error('Non connecté : connecte-toi avec Google avant de synchroniser.');
  }
  if (consent && !hasSyncConsent()) {
    throw new Error('Consentement requis : accepte la synchronisation avant tout envoi ou réception de données.');
  }
  const expired = typeof session.expires_at === 'number'
    && session.expires_at <= Math.floor(Date.now() / 1000) + 30;
  if (expired) {
    try {
      session = await refreshSession();
    } catch {
      session = null;
    }
    if (!session) throw new Error('Session expirée : reconnecte-toi avec Google.');
  }
  if (!session.user || !session.user.id) {
    const user = await getCurrentUser();
    session = getSession() || session;
    if (!user || !user.id) {
      throw new Error('Utilisateur introuvable : reconnecte-toi avec Google.');
    }
    session = { ...session, user };
  }
  return session;
}

function markError(error) {
  const message = error && error.message ? error.message : 'Échec de la synchronisation.';
  writeState({ pending: true, lastError: message, message });
  return message;
}

/**
 * Envoie la sauvegarde locale vers le serveur (upsert sur user_id).
 * Exige configuration, session et consentement. En cas d'échec,
 * l'état passe en « erreur » et l'erreur (français) est levée.
 */
export async function pushToServer() {
  const session = await requireSession({ consent: true });
  if (!isOnline()) {
    const error = new Error('Hors ligne : envoi impossible pour le moment, tes données restent sur cet appareil.');
    writeState({ pending: true, message: error.message });
    throw error;
  }
  const updatedAt = new Date().toISOString();
  let result;
  try {
    result = await fetchJson(`${baseUrl()}${TABLE_PATH}?on_conflict=user_id`, {
      method: 'POST',
      headers: restHeaders(session, {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      }),
      body: JSON.stringify({
        user_id: session.user.id,
        data: buildSyncPayload(),
        updated_at: updatedAt,
      }),
    });
  } catch {
    const error = new Error('Envoi impossible : vérifie ta connexion internet puis réessaie.');
    markError(error);
    throw error;
  }
  if (!result.ok) {
    const error = new Error(serverErrorMessage(result.data, 'Le serveur a refusé l’envoi'));
    markError(error);
    throw error;
  }
  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  const lastSyncAt = row && typeof row.updated_at === 'string' ? row.updated_at : updatedAt;
  writeState({
    lastSyncAt, pending: false, lastError: null, message: 'Données synchronisées.',
  });
  return { ok: true, lastSyncAt, updated_at: lastSyncAt };
}

/**
 * Récupère la sauvegarde du serveur et l'applique localement.
 * strategy :
 *   'merge' (défaut) : fusion sans perte avec les données locales,
 *     puis renvoi best effort du résultat fusionné au serveur pour
 *     que les deux côtés convergent (échec du renvoi = « en-attente »,
 *     la fusion locale reste appliquée) ;
 *   'remote' : remplace les données locales par celles du serveur
 *     (choix explicite de l'utilisateur uniquement) ;
 *   'local' : ne touche à rien, garde les données locales.
 * Jamais d'écrasement silencieux : la sauvegarde distante est validée
 * (validateBackup) avant tout import, et le test en cours local est
 * préservé dans tous les cas. Si le serveur n'a aucune donnée,
 * renvoie { ok: true, found: false, applied: false, … }.
 * `normTable`, si présente, est renvoyée sans être activée :
 * l'appelant doit la valider (js/psychometrics.js) comme pour un import.
 */
export async function pullFromServer(strategy = 'merge') {
  if (!['merge', 'remote', 'local'].includes(strategy)) {
    throw new Error(`Stratégie de réception inconnue : « ${String(strategy)} » (merge, remote ou local).`);
  }
  const session = await requireSession({ consent: true });
  if (!isOnline()) {
    const error = new Error('Hors ligne : réception impossible pour le moment.');
    writeState({ pending: true, message: error.message });
    throw error;
  }
  const query = `select=data,updated_at&user_id=eq.${encodeURIComponent(session.user.id)}`;
  let result;
  try {
    result = await fetchJson(`${baseUrl()}${TABLE_PATH}?${query}`, {
      method: 'GET',
      headers: restHeaders(session),
    });
  } catch {
    const error = new Error('Réception impossible : vérifie ta connexion internet puis réessaie.');
    markError(error);
    throw error;
  }
  if (!result.ok) {
    const error = new Error(serverErrorMessage(result.data, 'Le serveur a refusé la réception'));
    markError(error);
    throw error;
  }
  const row = Array.isArray(result.data) ? result.data[0] : result.data;
  if (!row || !isPlainObject(row.data)) {
    writeState({
      pending: true, lastError: null,
      message: 'Aucune donnée sur le serveur pour ce compte : envoie d’abord tes données locales.',
    });
    return {
      ok: true, found: false, applied: false, strategy,
      message: 'Aucune donnée sur le serveur pour ce compte.',
    };
  }

  const remoteBackup = row.data;
  const validation = validateBackup(remoteBackup);
  if (!validation.ok) {
    const error = new Error(`Sauvegarde du serveur illisible, rien n’a été modifié : ${validation.errors.join(' ')}`);
    markError(error);
    throw error;
  }

  if (strategy === 'local') {
    writeState({
      pending: true, lastError: null,
      message: 'Données locales conservées : envoie-les pour mettre le serveur à jour.',
    });
    return {
      ok: true, found: true, applied: false, strategy,
      updated_at: row.updated_at || null,
      message: 'Données locales conservées, rien n’a été écrasé.',
    };
  }

  const localBackup = exportAllData();
  const toImport = strategy === 'remote'
    ? clone(remoteBackup)
    : mergeBackups(localBackup, remoteBackup);
  // Le test en cours est local par conception : jamais écrasé par un pull.
  if (!isPlainObject(toImport.data)) toImport.data = {};
  toImport.data.session = isPlainObject(backupData(localBackup).session)
    ? backupData(localBackup).session
    : null;

  const imported = importBackup(toImport);
  if (!imported.ok) {
    const error = new Error(`Application des données impossible, données locales conservées si possible : ${imported.errors.join(' ')}`);
    markError(error);
    throw error;
  }

  const base = {
    ok: true, found: true, applied: true, strategy,
    counts: imported.counts,
    warnings: imported.warnings,
    updated_at: row.updated_at || null,
    normTable: imported.normTable ?? null,
  };

  if (strategy === 'remote') {
    writeState({
      lastSyncAt: new Date().toISOString(), pending: false,
      lastError: null, message: 'Données du serveur appliquées.',
    });
    return { ...base, pushed: false, message: 'Données du serveur appliquées.' };
  }

  // Fusion : renvoi best effort pour faire converger le serveur.
  try {
    await pushToServer();
    return { ...base, pushed: true, message: 'Données fusionnées et synchronisées.' };
  } catch {
    writeState({
      pending: true,
      message: 'Données fusionnées sur cet appareil ; renvoi au serveur en attente.',
    });
    return {
      ...base, pushed: false,
      message: 'Données fusionnées sur cet appareil ; renvoi au serveur en attente.',
    };
  }
}

/**
 * Supprime la ligne de l'utilisateur sur le serveur.
 * N'exige pas le consentement : après un retrait de consentement,
 * l'utilisateur doit toujours pouvoir effacer ses données distantes.
 * Les données locales ne sont pas touchées.
 */
export async function deleteServerData() {
  // allowChild : effacer la copie serveur reste toujours possible,
  // même si le profil local est repassé en parcours Enfant.
  const session = await requireSession({ consent: false, allowChild: true });
  let result;
  try {
    result = await fetchJson(
      `${baseUrl()}${TABLE_PATH}?user_id=eq.${encodeURIComponent(session.user.id)}`,
      { method: 'DELETE', headers: restHeaders(session, { Prefer: 'return=minimal' }) },
    );
  } catch {
    const error = new Error('Suppression impossible : vérifie ta connexion internet puis réessaie.');
    markError(error);
    throw error;
  }
  if (!result.ok) {
    const error = new Error(serverErrorMessage(result.data, 'Le serveur a refusé la suppression'));
    markError(error);
    throw error;
  }
  writeState({
    lastSyncAt: null, pending: false, lastError: null,
    message: 'Données supprimées du serveur ; tes données locales sont intactes.',
  });
  return { ok: true };
}

/**
 * Envoi automatique après une évaluation. No-op silencieux si la
 * synchronisation n'est pas configurée, si l'utilisateur n'est pas
 * connecté, sans consentement, si autoSync est désactivé ou hors
 * ligne (marqué « en attente » dans ce dernier cas). Les erreurs
 * d'envoi sont avalées et reflétées dans l'état. Renvoie l'état.
 */
export async function syncAfterEvaluation() {
  const state = readState();
  if (!isSupabaseConfigured() || isChildMode() || !getSession()
    || !state.consent || !state.autoSync) {
    return getSyncState();
  }
  if (!isOnline()) {
    writeState({
      pending: true,
      message: 'Hors ligne : envoi automatique en attente de connexion.',
    });
    return getSyncState();
  }
  try {
    await pushToServer();
  } catch {
    // Erreur déjà reflétée dans l'état par pushToServer : rien à relancer ici.
  }
  return getSyncState();
}
