// Étape 24 : enregistrement du service worker (PWA) et notification
// de mise à jour. Importé une fois par js/app.js ; l'enregistrement se
// fait tout seul à l'import (effet de bord assumé et documenté) pour
// ne demander qu'une ligne dans app.js.
//
// Règles :
// - chemin RELATIF ('service-worker.js', résolu par rapport à la page) :
//   fonctionne sous /NOETIQ/ comme à la racine d'un domaine ;
// - dégradation gracieuse : file://, navigateur sans service worker ou
//   contexte non sécurisé -> on ne fait rien, l'app marche comme avant ;
// - mise à jour sur action de l'utilisateur UNIQUEMENT : quand une
//   nouvelle version est prête, une bannière propose « Mettre à jour »
//   ou « Plus tard ». Le rechargement n'a lieu qu'après le clic sur
//   « Mettre à jour », jamais automatiquement, et la bannière elle-même
//   est différée tant qu'un test est en cours à l'écran.

let updateRequested = false; // vrai seulement après le clic « Mettre à jour »
let bannerShownFor = null; // worker pour lequel la bannière est affichée
let deferTimer = null;

function testInProgress() {
  // Le moteur de test rend son en-tête/consigne dans le conteneur
  // principal ; leur présence = passation en cours, on ne dérange pas.
  return Boolean(document.querySelector('.test-head, .question-prompt'));
}

function dismissBanner() {
  const banner = document.getElementById('pwa-update-banner');
  if (banner) banner.remove();
  bannerShownFor = null;
  if (deferTimer) {
    clearInterval(deferTimer);
    deferTimer = null;
  }
}

function showUpdateBanner(waitingWorker) {
  if (!waitingWorker || bannerShownFor === waitingWorker) return;
  if (testInProgress()) {
    // Différer : réessayer périodiquement jusqu'à la fin du test.
    if (!deferTimer) {
      deferTimer = setInterval(() => {
        if (!testInProgress()) {
          clearInterval(deferTimer);
          deferTimer = null;
          showUpdateBanner(waitingWorker);
        }
      }, 5000);
    }
    return;
  }
  dismissBanner();
  bannerShownFor = waitingWorker;

  const banner = document.createElement('div');
  banner.id = 'pwa-update-banner';
  banner.className = 'pwa-update-banner';
  banner.setAttribute('role', 'status');
  // Styles en ligne : la bannière doit rester lisible même si le CSS
  // principal évolue ; les classes permettent de la restyler plus tard.
  banner.style.cssText = [
    'position:fixed', 'left:12px', 'right:12px', 'bottom:12px', 'z-index:200',
    'max-width:560px', 'margin:0 auto', 'display:flex', 'flex-wrap:wrap',
    'align-items:center', 'gap:10px', 'padding:14px 16px',
    'background:#10243e', 'color:#fff', 'border-radius:12px',
    'box-shadow:0 8px 28px rgba(16,36,62,.35)', 'font-size:15px',
  ].join(';');

  const text = document.createElement('span');
  text.className = 'pwa-update-text';
  text.style.cssText = 'flex:1 1 220px';
  text.textContent = 'Une nouvelle version de NOETIQ est disponible.';

  const updateBtn = document.createElement('button');
  updateBtn.type = 'button';
  updateBtn.className = 'btn small pwa-update-apply';
  updateBtn.textContent = 'Mettre à jour';
  updateBtn.addEventListener('click', () => {
    updateRequested = true;
    dismissBanner();
    // Demande d'activation ; le rechargement suit dans
    // l'écouteur 'controllerchange' ci-dessous.
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  });

  const laterBtn = document.createElement('button');
  laterBtn.type = 'button';
  laterBtn.className = 'btn small secondary pwa-update-later';
  laterBtn.textContent = 'Plus tard';
  laterBtn.addEventListener('click', dismissBanner);

  banner.append(text, updateBtn, laterBtn);
  document.body.appendChild(banner);
}

export function registerPWA() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return null;
  if (!('serviceWorker' in navigator)) return null;
  // Les service workers exigent http(s) (et un contexte sécurisé) :
  // en file:// on dégrade proprement, sans erreur.
  if (!/^https?:$/.test(window.location.protocol)) return null;

  // Recharger uniquement si l'utilisateur a demandé la mise à jour.
  // (Le premier contrôle par le SW, sans clic, ne recharge rien.)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updateRequested) {
      updateRequested = false;
      window.location.reload();
    }
  });

  const register = () => navigator.serviceWorker
    .register('service-worker.js')
    .then((registration) => {
      // Une version attend déjà (installée lors d'une visite passée).
      if (registration.waiting && navigator.serviceWorker.controller) {
        showUpdateBanner(registration.waiting);
      }
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          // 'installed' + un contrôleur existant = mise à jour prête
          // (sans contrôleur, c'est la première installation : silence).
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner(registration.waiting || installing);
          }
        });
      });
      // Vérifier les mises à jour au retour sur l'onglet (l'app peut
      // rester ouverte longtemps sur téléphone). Cela ne fait que
      // télécharger la nouvelle version en arrière-plan : rien ne
      // change à l'écran sans le clic de l'utilisateur.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          registration.update().catch(() => { /* hors ligne : ignorer */ });
        }
      });
      return registration;
    })
    .catch(() => null); // échec d'enregistrement : l'app continue sans PWA

  if (document.readyState === 'complete') return register();
  return new Promise((resolve) => {
    window.addEventListener('load', () => resolve(register()), { once: true });
  });
}

// Enregistrement automatique à l'import (voir en-tête du fichier).
registerPWA();
