// Authentification Supabase (connexion Google, flux PKCE) pour NOETIQ.
//
// Aucun SDK : appels directs aux endpoints GoTrue de Supabase via
// globalThis.fetch (mockable dans les tests). Aucun token n'est jamais
// journalisé (aucun console.* dans ce module) ni inclus dans les erreurs.
//
// API publique :
//   isSupabaseConfigured()            -> bool (réexport de supabase-config.js)
//   getSession()                      -> session locale ou null (synchrone)
//   getCurrentUser()                  -> utilisateur ou null (async)
//   signInWithGoogle()                -> redirige vers Google (async, renvoie l'URL)
//   handleAuthCallback()              -> { handled, session?, error? } (async)
//   refreshSession()                  -> session renouvelée ou null (async)
//   signOut()                         -> déconnexion locale toujours (async)
//   clearLocalSession()               -> efface session locale (synchrone)
//   generateCodeVerifier(randomBytes?) / computeCodeChallenge(verifier)
//   base64UrlEncode(bytes) / parseAuthCallback(urlString)  (fonctions pures)
//
// Session stockée localement sous le préfixe « noetiq-auth » :
//   { access_token, refresh_token, expires_at, user }
// `expires_at` est en secondes Unix (comme Supabase). La session est
// renvoyée même expirée par getSession() : c'est getCurrentUser() /
// refreshSession() qui la renouvellent via le refresh_token.

import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from './supabase-config.js';

export { isSupabaseConfigured };

const SESSION_KEY = 'noetiq-auth.session';
const VERIFIER_KEY = 'noetiq-auth.code-verifier';

/* ---------- Stockage local (repli mémoire si localStorage bloqué) ----------
   Attention : le repli mémoire ne survit pas à la redirection Google.
   En pratique, localStorage est requis pour que le retour PKCE aboutisse ;
   sinon handleAuthCallback() renvoie une erreur claire en français. */

const memoryFallback = new Map();

function storageGet(key) {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
  } catch { /* stockage bloqué : repli mémoire */ }
  return memoryFallback.has(key) ? memoryFallback.get(key) : null;
}

function storageSet(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
  } catch { /* repli mémoire ci-dessous */ }
  memoryFallback.set(key, value);
}

function storageRemove(key) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch { /* ignore */ }
  memoryFallback.delete(key);
}

/* ---------- Fonctions pures PKCE (RFC 7636) ---------- */

/** Encode des octets en base64url (sans « = » de remplissage). */
export function base64UrlEncode(bytes) {
  const view = bytes instanceof Uint8Array
    ? bytes
    : new Uint8Array(bytes instanceof ArrayBuffer ? bytes : Array.from(bytes || []));
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < view.length; i += CHUNK) {
    binary += String.fromCharCode(...view.subarray(i, i + CHUNK));
  }
  const base64 = typeof btoa === 'function'
    ? btoa(binary)
    // Repli Node sans btoa (très ancien) : Buffer n'existe pas dans le navigateur.
    : Buffer.from(view).toString('base64'); // eslint-disable-line no-undef
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;

/**
 * Génère un code_verifier PKCE : 32 octets aléatoires encodés en
 * base64url, soit 43 caractères. `randomBytes` (tests) peut être un
 * Uint8Array / tableau d'octets, ou une fonction renvoyant ces octets.
 */
export function generateCodeVerifier(randomBytes) {
  let bytes;
  if (typeof randomBytes === 'function') bytes = randomBytes(32);
  else if (randomBytes !== undefined && randomBytes !== null) bytes = randomBytes;
  else {
    if (!globalThis.crypto || typeof globalThis.crypto.getRandomValues !== 'function') {
      throw new Error('Générateur aléatoire sécurisé indisponible sur cet appareil.');
    }
    bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  }
  if (typeof bytes === 'string') {
    if (!VERIFIER_RE.test(bytes)) {
      throw new Error('Vérificateur PKCE invalide : 43 à 128 caractères base64url attendus.');
    }
    return bytes;
  }
  const verifier = base64UrlEncode(bytes);
  if (!VERIFIER_RE.test(verifier)) {
    throw new Error('Vérificateur PKCE invalide : 32 à 96 octets aléatoires attendus (43 à 128 caractères).');
  }
  return verifier;
}

/** code_challenge S256 : SHA-256 du verifier, encodé en base64url. */
export async function computeCodeChallenge(verifier) {
  if (typeof verifier !== 'string' || !VERIFIER_RE.test(verifier)) {
    throw new Error('Vérificateur PKCE invalide : 43 à 128 caractères base64url attendus.');
  }
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error('Chiffrement SHA-256 indisponible sur cet appareil (contexte sécurisé HTTPS requis).');
  }
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  return base64UrlEncode(new Uint8Array(digest));
}

/**
 * Analyse une URL de retour d'authentification (pure, sans effet de bord).
 * Renvoie uniquement les champs présents :
 *   { code?, accessToken?, refreshToken?, error? }
 * Le hash de route de l'app (« #/profil »…) n'est jamais confondu avec
 * les paramètres du flux implicite (« #access_token=… »).
 */
export function parseAuthCallback(urlString) {
  const out = {};
  if (typeof urlString !== 'string' || !urlString) return out;
  let url;
  try {
    url = new URL(urlString);
  } catch {
    try {
      url = new URL(urlString, 'https://noetiq.local/');
    } catch {
      return out;
    }
  }
  const hashParams = (url.hash.length > 1 && !url.hash.startsWith('#/') && url.hash.includes('='))
    ? new URLSearchParams(url.hash.slice(1))
    : new URLSearchParams();
  const pick = (name) => url.searchParams.get(name) || hashParams.get(name) || null;

  const code = pick('code');
  if (code) out.code = code;
  const accessToken = pick('access_token');
  if (accessToken) out.accessToken = accessToken;
  const refreshToken = pick('refresh_token');
  if (refreshToken) out.refreshToken = refreshToken;
  const error = pick('error_description') || pick('error');
  if (error) out.error = error;
  return out;
}

/* ---------- Session locale ---------- */

function normalizeSession(data, previous = null) {
  if (!data || typeof data.access_token !== 'string' || !data.access_token) return null;
  let expiresAt = null;
  if (typeof data.expires_at === 'number' && Number.isFinite(data.expires_at)) {
    // Supabase renvoie des secondes Unix ; tolère des millisecondes.
    expiresAt = Math.floor(data.expires_at > 1e12 ? data.expires_at / 1000 : data.expires_at);
  } else if (typeof data.expires_in === 'number' && Number.isFinite(data.expires_in)) {
    expiresAt = Math.floor(Date.now() / 1000) + Math.floor(data.expires_in);
  } else if (previous && typeof previous.expires_at === 'number') {
    expiresAt = previous.expires_at;
  }
  return {
    access_token: data.access_token,
    refresh_token: typeof data.refresh_token === 'string' && data.refresh_token
      ? data.refresh_token
      : (previous ? previous.refresh_token : null),
    expires_at: expiresAt,
    user: data.user && typeof data.user === 'object'
      ? data.user
      : (previous ? previous.user : null),
  };
}

function saveSession(session) {
  storageSet(SESSION_KEY, JSON.stringify(session));
  return session;
}

function clearLocalAuth() {
  storageRemove(SESSION_KEY);
  storageRemove(VERIFIER_KEY);
}

/**
 * Efface la session locale sans appel réseau (synchrone) : utilisé
 * par « Tout effacer » de la Gestion des données, pour qu'aucune
 * session connectée ne survive à l'effacement local.
 */
export function clearLocalSession() {
  clearLocalAuth();
}

/** Session stockée localement, ou null. Synchrone, aucun appel réseau. */
export function getSession() {
  const raw = storageGet(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.access_token !== 'string' || !parsed.access_token) return null;
    return {
      access_token: parsed.access_token,
      refresh_token: typeof parsed.refresh_token === 'string' ? parsed.refresh_token : null,
      expires_at: typeof parsed.expires_at === 'number' ? parsed.expires_at : null,
      user: parsed.user && typeof parsed.user === 'object' ? parsed.user : null,
    };
  } catch {
    return null; // JSON corrompu : traité comme déconnecté, rien n'est écrasé ici
  }
}

function isExpired(session, marginSec = 30) {
  return Boolean(session)
    && typeof session.expires_at === 'number'
    && session.expires_at <= Math.floor(Date.now() / 1000) + marginSec;
}

/* ---------- Appels réseau (fetch injectable via globalThis.fetch) ---------- */

function baseUrl() {
  return String(SUPABASE_URL || '').trim().replace(/\/+$/, '');
}

function anonHeaders(extra = {}) {
  const key = String(SUPABASE_ANON_KEY || '').trim();
  return { apikey: key, Authorization: `Bearer ${key}`, ...extra };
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
    data = null; // corps vide (204…) ou non-JSON
  }
  const ok = typeof response.ok === 'boolean'
    ? response.ok
    : (response.status >= 200 && response.status < 300);
  return { ok, status: response.status || 0, data };
}

function serverErrorMessage(data, fallback) {
  // Message du serveur uniquement s'il est textuel ; jamais de token.
  const msg = data && (data.error_description || data.msg || data.message || data.error);
  return typeof msg === 'string' && msg ? `${fallback} (${msg})` : fallback;
}

/** Récupère l'utilisateur auprès de Supabase (best effort : null si échec). */
async function fetchUser(accessToken) {
  try {
    const { ok, data } = await fetchJson(`${baseUrl()}/auth/v1/user`, {
      method: 'GET',
      headers: { apikey: String(SUPABASE_ANON_KEY || '').trim(), Authorization: `Bearer ${accessToken}` },
    });
    return ok && data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

/* ---------- Flux de connexion ---------- */

/**
 * Démarre la connexion Google (PKCE S256) : stocke le verifier puis
 * redirige le navigateur vers Supabase. Renvoie l'URL de redirection
 * (utile aux tests). Lève une erreur en français si non configuré.
 */
export async function signInWithGoogle() {
  if (!isSupabaseConfigured()) {
    throw new Error('Synchronisation non configurée : renseigne SUPABASE_URL et SUPABASE_ANON_KEY dans js/supabase-config.js.');
  }
  const loc = globalThis.location;
  if (!loc || !loc.origin || typeof loc.pathname !== 'string') {
    throw new Error('Redirection impossible : adresse de la page introuvable.');
  }
  const verifier = generateCodeVerifier();
  const challenge = await computeCodeChallenge(verifier);
  storageSet(VERIFIER_KEY, verifier);
  const params = new URLSearchParams({
    provider: 'google',
    redirect_to: loc.origin + loc.pathname,
    code_challenge: challenge,
    code_challenge_method: 's256',
  });
  const url = `${baseUrl()}/auth/v1/authorize?${params.toString()}`;
  loc.href = url;
  return url;
}

/** Nettoie l'URL de retour en conservant la route hash de l'app (#/…). */
function cleanCallbackUrl() {
  try {
    const loc = globalThis.location;
    const hist = globalThis.history;
    if (!loc || !hist || typeof hist.replaceState !== 'function') return;
    const url = new URL(loc.href);
    for (const name of ['code', 'error', 'error_description', 'error_code', 'state']) {
      url.searchParams.delete(name);
    }
    // Hash du flux implicite (#access_token=…) : retiré. Route (#/…) : gardée.
    if (url.hash.length > 1 && !url.hash.startsWith('#/') && url.hash.includes('=')) {
      url.hash = '';
    }
    hist.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch { /* nettoyage best effort */ }
}

/**
 * À appeler au chargement de la page. Si l'URL contient un retour
 * d'authentification (?code=… PKCE, ou #access_token=… en repli
 * implicite), échange/stocke la session, nettoie l'URL et renvoie
 * { handled: true, session } ou { handled: true, error }.
 * Sinon renvoie { handled: false } sans rien toucher.
 */
export async function handleAuthCallback() {
  const loc = globalThis.location;
  if (!loc || typeof loc.href !== 'string') return { handled: false };
  const parsed = parseAuthCallback(loc.href);
  if (!parsed.code && !parsed.accessToken && !parsed.error) return { handled: false };

  if (parsed.error) {
    storageRemove(VERIFIER_KEY);
    cleanCallbackUrl();
    return { handled: true, error: `Connexion refusée ou annulée : ${parsed.error}` };
  }

  if (!isSupabaseConfigured()) {
    cleanCallbackUrl();
    return { handled: true, error: 'Synchronisation non configurée : impossible de terminer la connexion.' };
  }

  try {
    let session = null;
    if (parsed.code) {
      const verifier = storageGet(VERIFIER_KEY);
      if (!verifier) {
        return {
          handled: true,
          error: 'Connexion interrompue : vérificateur PKCE introuvable (stockage local bloqué ou retour sur un autre appareil). Réessaie la connexion.',
        };
      }
      const { ok, data } = await fetchJson(`${baseUrl()}/auth/v1/token?grant_type=pkce`, {
        method: 'POST',
        headers: anonHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ auth_code: parsed.code, code_verifier: verifier }),
      });
      if (!ok) {
        return { handled: true, error: serverErrorMessage(data, 'Échec de la connexion') };
      }
      session = normalizeSession(data);
    } else {
      // Repli implicite : tokens déjà dans le fragment d'URL.
      let expiresIn = null;
      try {
        const hash = new URL(loc.href).hash;
        const value = new URLSearchParams(hash.slice(1)).get('expires_in');
        expiresIn = value ? Number(value) : null;
      } catch { /* expires_in optionnel */ }
      session = normalizeSession({
        access_token: parsed.accessToken,
        refresh_token: parsed.refreshToken || null,
        expires_in: Number.isFinite(expiresIn) ? expiresIn : 3600,
        user: null,
      });
    }
    if (!session) {
      return { handled: true, error: 'Réponse de connexion illisible : réessaie.' };
    }
    if (!session.user) {
      const user = await fetchUser(session.access_token);
      if (user) session = { ...session, user };
    }
    saveSession(session);
    return { handled: true, session };
  } catch {
    return { handled: true, error: 'Connexion impossible : vérifie ta connexion internet puis réessaie.' };
  } finally {
    storageRemove(VERIFIER_KEY);
    cleanCallbackUrl();
  }
}

/**
 * Renouvelle la session via le refresh_token.
 * Renvoie la nouvelle session, ou null s'il n'y a rien à renouveler.
 * Lève une erreur en français si le serveur refuse ou est injoignable ;
 * un refus définitif (400/401) efface la session locale.
 */
export async function refreshSession() {
  const session = getSession();
  if (!session || !session.refresh_token || !isSupabaseConfigured()) return null;
  let result;
  try {
    result = await fetchJson(`${baseUrl()}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: anonHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ refresh_token: session.refresh_token }),
    });
  } catch {
    throw new Error('Renouvellement de session impossible : vérifie ta connexion internet.');
  }
  if (!result.ok) {
    if (result.status === 400 || result.status === 401) clearLocalAuth();
    throw new Error(serverErrorMessage(result.data, 'Session expirée : reconnecte-toi'));
  }
  const renewed = normalizeSession(result.data, session);
  if (!renewed) throw new Error('Réponse de renouvellement illisible : reconnecte-toi.');
  return saveSession(renewed);
}

/**
 * Utilisateur courant ou null. Rafraîchit la session si elle est
 * expirée, vérifie auprès de Supabase (GET /auth/v1/user) et met à
 * jour l'utilisateur stocké. Hors ligne, renvoie l'utilisateur déjà
 * connu localement plutôt que de faire semblant d'être déconnecté.
 */
export async function getCurrentUser() {
  if (!isSupabaseConfigured()) return null;
  let session = getSession();
  if (!session) return null;
  if (isExpired(session)) {
    try {
      session = await refreshSession();
    } catch {
      return null;
    }
    if (!session) return null;
  }
  let result;
  try {
    result = await fetchJson(`${baseUrl()}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: String(SUPABASE_ANON_KEY || '').trim(),
        Authorization: `Bearer ${session.access_token}`,
      },
    });
  } catch {
    return session.user || null; // hors ligne : dernier utilisateur connu
  }
  if (result.status === 401 && session.refresh_token) {
    try {
      const renewed = await refreshSession();
      if (renewed) return renewed.user || session.user || null;
    } catch { /* session définitivement invalide */ }
    return null;
  }
  if (!result.ok || !result.data || typeof result.data !== 'object') {
    return session.user || null;
  }
  saveSession({ ...session, user: result.data });
  return result.data;
}

/**
 * Déconnexion : prévient Supabase (best effort) puis efface toujours
 * la session locale, même hors ligne ou si le serveur refuse.
 */
export async function signOut() {
  const session = getSession();
  try {
    if (session && isSupabaseConfigured()) {
      await fetchJson(`${baseUrl()}/auth/v1/logout`, {
        method: 'POST',
        headers: {
          apikey: String(SUPABASE_ANON_KEY || '').trim(),
          Authorization: `Bearer ${session.access_token}`,
        },
      });
    }
  } catch { /* best effort : le nettoyage local ci-dessous a toujours lieu */ }
  clearLocalAuth();
  return true;
}
