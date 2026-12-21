/* NOETIQ — service worker (étape 24, PWA).
 *
 * Principes :
 * - Chemins RELATIFS partout : l'app est servie sous /NOETIQ/ sur GitHub
 *   Pages, mais doit aussi fonctionner à la racine d'un domaine ou dans
 *   un sous-dossier quelconque. Aucune URL absolue de chemin ici.
 * - Cache STATIQUE uniquement (app shell : HTML, CSS, JS, manifest,
 *   icônes). Aucune donnée personnelle n'est jamais mise en cache :
 *   le profil, l'historique et les sessions vivent dans localStorage,
 *   que le service worker ne touche pas. Seules les URL listées dans
 *   APP_SHELL peuvent entrer dans le cache (voir isShellUrl) ; toute
 *   autre requête part au réseau sans être stockée.
 * - Mise à jour SANS surprise : une nouvelle version s'installe en
 *   arrière-plan mais ne s'active que lorsque l'utilisateur clique
 *   « Mettre à jour » dans la bannière affichée par js/pwa.js
 *   (message SKIP_WAITING). Jamais de rechargement automatique,
 *   en particulier jamais pendant un test.
 * - Installation TOLÉRANTE par fichier (Promise.allSettled) : la liste
 *   contient d'avance des modules qui peuvent ne pas exister encore
 *   (pdf-report.js, settings.js, views-privacy.js…). Un 404 sur l'un
 *   d'eux ne doit pas faire échouer toute l'installation, contrairement
 *   à cache.addAll(). Les échecs sont journalisés en console.
 *
 * Pour publier une nouvelle version : incrémenter CACHE_VERSION
 * (et ajouter tout nouveau fichier statique à APP_SHELL ; vérifier la
 * couverture avec `node tools/audit.mjs`). L'ancien cache est supprimé
 * à l'activation.
 */

const CACHE_VERSION = 'v23'; // correctif audio Android : voix/sons des exercices (etapes 59-60)
const CACHE_NAME = `noetiq-shell-${CACHE_VERSION}`;
const CACHE_PREFIX = 'noetiq-shell-';

/* App shell complet. './' = la page d'accueil (index.html servie par
 * l'hébergeur), './index.html' = le même document demandé explicitement.
 * Garder cette liste synchronisée avec les fichiers réels du projet :
 * tools/audit.mjs compare la liste aux fichiers présents et signale
 * tout écart (fichier manquant dans le cache, ou entrée sans fichier). */
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './icons/icon-192.png',
  './icons/logo-noetiq.png',
  './icons/favicon.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './js/app.js',
  './js/analysis.js',
  './js/config.js',
  './js/custom-questions.js',
  './js/item-stats.js',
  './js/matrix-generator.js',
  './js/platform.js',
  './js/examiner.js',
  './js/generators-extended.js',
  './js/navigation.js',
  './js/pdf-report.js',
  './js/pilot-export.js',
  './js/psychometrics.js',
  './js/scientific-dashboard.js',
  './js/views-instruments.js',
  './js/instruments.js',
  './js/test-bank.js',
  './js/questionnaire-import.js',
  './js/views-import.js',
  './js/scoring-engine.js',
  './js/authentic-tests.js',
  './js/views-authentic.js',
  './js/instrument-comparison.js',
  './js/views-comparison.js',
  './js/pwa.js',
  './js/questions.js',
  './js/results.js',
  './js/scoring.js',
  './js/settings.js',
  './js/storage.js',
  './js/test-engine.js',
  './js/timer.js',
  './js/tracking.js',
  './js/training.js',
  './js/ui.js',
  './js/views.js',
  './js/views-editor.js',
  './js/views-examiner.js',
  './js/views-matrix.js',
  './js/views-premium.js',
  './js/views-stats.js',
  './js/views-privacy.js',
  './js/views-profile.js',
  './js/views-tracking.js',
  './js/views-training.js',
  './js/parallel-forms.js',
  './js/views-forms.js',
  './js/memory-attention.js',
  './js/views-memory-attention.js',
  './js/data/index.js',
  './js/data/extended.js',
  './js/data/memory.js',
  './js/data/numeric.js',
  './js/data/reasoning.js',
  './js/data/speed.js',
  './js/data/verbal.js',
  './js/data/memory-advanced.js',
  './js/data/attention.js',
  './js/data/spatial-expert.js',
  './js/data/speed-extended.js',
  './js/spatial-expert.js',
  './js/dual-task.js',
  './js/views-dual-task.js',
  './js/behavior.js',
  './js/session-conditions.js',
  './js/fatigue.js',
  './js/views-behavior.js',
  './js/passation.js',
  './js/views-passation.js',
  './js/expert-report.js',
  './js/views-expert-report.js',
  './js/lab.js',
  './js/views-lab.js',
  './js/nonverbal.js',
  './js/views-nonverbal.js',
  './js/ergonomics.js',
  './js/supabase-config.js',
  './js/auth.js',
  './js/sync.js',
  './js/views-account.js',
  './js/achievements.js',
  './js/views-achievements.js',
  './js/views-defis.js',
  './js/audio-engine.js',
  './js/auditory.js',
  './js/views-auditory.js',
];

/* URL absolues (résolues par rapport au scope du SW) des fichiers du
 * shell, pour décider ce qui a le droit d'entrer dans le cache. */
const SHELL_URLS = new Set(APP_SHELL.map((path) => new URL(path, self.registration.scope).href));

function isShellUrl(url) {
  return SHELL_URLS.has(url.href);
}

function isCacheableResponse(response) {
  // Uniquement des réponses complètes, de même origine, sans erreur.
  return Boolean(response) && response.ok && response.status === 200 &&
    (response.type === 'basic' || response.type === 'default');
}

/* Installation tolérante : chaque fichier est récupéré et mis en cache
 * indépendamment. Un fichier absent (404) ou une erreur réseau sur un
 * fichier n'empêche ni les autres fichiers ni l'activation du SW.
 * `cache: 'reload'` force le réseau pour ne pas recopier une ancienne
 * version depuis le cache HTTP du navigateur. */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const results = await Promise.allSettled(APP_SHELL.map(async (path) => {
      const url = new URL(path, self.registration.scope).href;
      const response = await fetch(url, { cache: 'reload' });
      if (!isCacheableResponse(response)) {
        throw new Error(`${path} : HTTP ${response ? response.status : 'sans réponse'}`);
      }
      await cache.put(url, response);
      return path;
    }));
    const failed = results
      .map((result, i) => (result.status === 'rejected' ? APP_SHELL[i] : null))
      .filter(Boolean);
    if (failed.length) {
      console.warn('[NOETIQ SW] Fichiers non mis en cache (installation tolérante) :', failed);
    }
    // Pas de self.skipWaiting() ici : la nouvelle version attend
    // l'action explicite de l'utilisateur (voir js/pwa.js).
  })());
});

/* Activation : nettoyage des anciens caches NOETIQ, puis prise de
 * contrôle des pages ouvertes (sans les recharger : le rechargement
 * éventuel est décidé par js/pwa.js après le clic de l'utilisateur). */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

/* L'utilisateur a cliqué « Mettre à jour » : activer cette version. */
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Jamais d'interception des écritures ni des requêtes cross-origin :
  // les appels Google/Supabase du compte (autre origine) partent donc
  // directement au réseau, sans passer par ce cache.
  if (request.method !== 'GET') return;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  /* Navigation (ouverture de l'app, rechargement) : cache d'abord,
   * comme le reste du shell, pour servir une version COHÉRENTE
   * (HTML et JS de la même version). Un HTML frais du réseau combiné
   * à l'ancien JS en cache mélangerait deux versions avant que
   * l'utilisateur ait accepté la mise à jour. Le navigateur vérifie
   * quand même l'existence d'un nouveau service worker à chaque
   * navigation, et js/pwa.js propose alors la mise à jour.
   * Le routage est par hash (#/…), donc une seule page suffit pour
   * toutes les vues. Repli réseau si la page n'est pas en cache
   * (installation tolérante incomplète), avec mise en cache. */
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const indexUrl = new URL('./index.html', self.registration.scope).href;
      const cached = (await cache.match(indexUrl)) ||
        (await cache.match(new URL('./', self.registration.scope).href));
      if (cached) return cached;
      const response = await fetch(request);
      if (isCacheableResponse(response)) {
        cache.put(indexUrl, response.clone()).catch(() => { /* ignorer */ });
      }
      return response;
    })());
    return;
  }

  /* Fichiers du shell : cache d'abord (version cohérente, rapide,
   * hors ligne), réseau en repli avec mise en cache du fichier
   * récupéré (utile si l'installation tolérante l'avait manqué).
   * Tout le reste (URL hors shell) : réseau direct, jamais stocké —
   * c'est la garantie « aucune donnée personnelle en cache ». */
  if (!isShellUrl(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url.href);
    if (cached) return cached;
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      // Copie avant consommation du corps par la page.
      cache.put(url.href, response.clone()).catch(() => { /* cache plein : ignorer */ });
    }
    return response;
  })());
});
