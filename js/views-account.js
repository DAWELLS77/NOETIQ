// Page « Compte » (#/compte) : connexion Google optionnelle et
// synchronisation Supabase, via les contrats js/auth.js et js/sync.js.
//
// Principes :
// - Tout fonctionne en local sans compte : cette page ne bloque rien.
// - Aucune synchronisation avant un consentement explicite (case à
//   cocher), et le compte est réservé aux adultes.
// - Tout contenu venu du compte Google (nom, e-mail, avatar, messages
//   d'état) est échappé avant insertion dans le HTML ; l'URL d'avatar
//   n'est acceptée qu'en https.
// - Les actions sont protégées contre les doubles clics et un rendu
//   asynchrone périmé ne peut pas écraser une autre page.
import { esc, icon, toast } from './ui.js';
import {
  isSupabaseConfigured, getSession, getCurrentUser,
  signInWithGoogle, signOut,
} from './auth.js';
import {
  getSyncState, setAutoSync, setSyncConsent,
  pushToServer, pullFromServer, deleteServerData,
} from './sync.js';
import { loadProfile } from './storage.js';
import { importNormTable, clearNormTable } from './psychometrics.js';

let renderGeneration = 0;

const SYNCED_ITEMS = `
  <ul class="data-list">
    <li><strong>Historique des évaluations</strong> (résultats et rapports) ;</li>
    <li><strong>Profil local</strong> (pseudo, parcours, réglages associés) ;</li>
    <li><strong>Entraînement</strong> (historique et progression) ;</li>
    <li><strong>Laboratoire cognitif</strong> (historique des séries) ;</li>
    <li>ainsi que les données associées : réglages d’affichage, historique
    d’utilisation des questions, sessions examinateur et table de normes
    importée, le cas échéant.</li>
  </ul>
  <p class="muted">Le test en cours et les questions personnalisées ne sont
  jamais synchronisés.</p>
  <p class="muted">Rien d’autre n’est envoyé : pas de caméra, pas de micro,
  pas de position, pas de publicité, pas de traceur. Détail dans la page
  <a href="#/confidentialite">Confidentialité</a>.</p>`;

const ADULT_NOTICE = `
  <div class="notice">
    <strong>Compte réservé aux adultes.</strong> Ne connecte pas de compte
    Google pour un enfant : le parcours Enfant reste entièrement local,
    sans compte ni envoi de données.
  </div>`;

function safeSyncState() {
  try {
    const state = getSyncState() || {};
    return {
      status: typeof state.status === 'string' ? state.status : '',
      lastSyncAt: state.lastSyncAt || null,
      autoSync: state.autoSync === true,
      consent: state.consent === true,
      message: typeof state.message === 'string' ? state.message : '',
    };
  } catch {
    return { status: '', lastSyncAt: null, autoSync: false, consent: false, message: '' };
  }
}

function formatSyncDate(value) {
  if (!value) return 'jamais pour le moment';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'date inconnue';
  return date.toLocaleString('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

const STATUS_LABELS = {
  'non-configure': ['Non configuré', 'warn'],
  enfant: ['Parcours Enfant : local uniquement', 'warn'],
  deconnecte: ['Non connecté', 'warn'],
  synchronise: ['Synchronisé', 'ok'],
  'en-attente': ['En attente', 'warn'],
  erreur: ['Erreur de synchronisation', 'bad'],
  'hors-ligne': ['Hors ligne', 'bad'],
  idle: ['En attente', 'warn'],
  pending: ['En attente', 'warn'],
  syncing: ['Synchronisation en cours…', 'warn'],
  synced: ['Synchronisé', 'ok'],
  ok: ['Synchronisé', 'ok'],
  success: ['Synchronisé', 'ok'],
  error: ['Erreur de synchronisation', 'bad'],
  offline: ['Hors ligne', 'bad'],
  disabled: ['Synchronisation désactivée', 'warn'],
  'never-synced': ['Jamais synchronisé', 'warn'],
  never: ['Jamais synchronisé', 'warn'],
};

function statusBadge(state) {
  const known = STATUS_LABELS[state.status];
  const label = known ? known[0] : (state.status || 'État inconnu');
  const kind = known ? known[1] : 'warn';
  return `<span class="badge ${kind}">${esc(label)}</span>`;
}

function safeAvatarUrl(value) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function errorMessage(err, fallback) {
  return err && typeof err.message === 'string' && err.message
    ? err.message : fallback;
}

/* ---------- Parcours Enfant : compte masqué ---------- */

function isChildMode() {
  try {
    return loadProfile().mode === 'child';
  } catch {
    return false;
  }
}

/**
 * En parcours Enfant, la page Compte ne montre ni connexion, ni
 * identité du compte éventuellement connecté par un adulte sur le
 * même appareil, ni aucun bouton de synchronisation : tout reste
 * local. Un adulte repasse en parcours Adulte (Profil) pour gérer
 * le compte.
 */
function viewChildMode(container) {
  container.innerHTML = `
  <h1>Compte</h1>
  <section class="card settings-group">
    <h3>Parcours Enfant : tout reste sur cet appareil</h3>
    <p><span class="badge warn">Local uniquement</span></p>
    <p>Le compte Google et la synchronisation sont <strong>réservés aux
    adultes</strong>. En parcours Enfant, aucune donnée n’est envoyée sur
    internet et aucun compte n’est proposé.</p>
    <p class="muted">Si tu es un adulte et que tu veux gérer le compte,
    repasse d’abord en parcours Adulte depuis le profil.</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn secondary" href="#/profil">Profil</a>
      <a class="btn secondary" href="#/confidentialite">Confidentialité</a>
    </p>
  </section>`;
}

/* ---------- État non configuré ---------- */

function viewNotConfigured(container) {
  container.innerHTML = `
  <h1>Compte</h1>
  <p class="lead">Un compte Google optionnel permettra de retrouver tes
  données NOETIQ sur un autre appareil, grâce à une synchronisation.</p>
  <section class="card settings-group">
    <h3>Compte bientôt disponible</h3>
    <p><span class="badge warn">Non configuré</span></p>
    <p>La synchronisation n’est pas encore configurée sur cette
    installation de NOETIQ : il n’y a donc <strong>rien à connecter pour
    le moment</strong>, et aucun bouton de connexion n’est proposé.</p>
    <p><strong>Tout fonctionne en local, comme avant :</strong> évaluations,
    entraînement, laboratoire, profil et rapports restent sur cet
    appareil, sans compte, sans envoi sur internet et sans rien payer.
    Tu peux aussi exporter une sauvegarde depuis la
    <a href="#/donnees">Gestion des données</a> pour la restaurer ailleurs.</p>
    <p class="muted">Quand le compte sera activé, il sera facultatif et
    réservé aux adultes ; aucune donnée ne partira sans ton consentement
    explicite.</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn secondary" href="#/profil">Profil local</a>
      <a class="btn secondary" href="#/confidentialite">Confidentialité</a>
      <a class="btn secondary" href="#/donnees">Gestion des données</a>
    </p>
  </section>`;
}

/* ---------- État déconnecté ---------- */

function viewSignedOut(container, ctx, generation) {
  const state = safeSyncState();
  container.innerHTML = `
  <h1>Compte</h1>
  <p class="lead">Connecte un compte Google (adulte) pour synchroniser tes
  données NOETIQ et les retrouver sur un autre appareil. Le compte est
  <strong>facultatif</strong> : sans lui, tout continue de fonctionner en
  local sur cet appareil.</p>
  ${ADULT_NOTICE}
  <section class="card settings-group">
    <h3>Ce qui sera synchronisé</h3>
    ${SYNCED_ITEMS}
  </section>
  <section class="card settings-group">
    <h3>Se connecter</h3>
    <p class="muted">La connexion se fait sur la page officielle de Google :
    NOETIQ ne voit jamais ton mot de passe Google. Aucune donnée n’est
    synchronisée avant ton consentement explicite ci-dessous.</p>
    <label class="switch-row">
      <span><strong>Je consens à la synchronisation</strong><br>
      <span class="muted">Je suis un adulte et j’autorise NOETIQ à envoyer
      les données listées ci-dessus vers le serveur de synchronisation
      (Supabase), uniquement pour mon compte. Après la connexion, l’envoi
      automatique après chaque évaluation est activé par défaut ;
      je pourrai le désactiver, retirer ce consentement, me déconnecter
      et effacer les données du serveur à tout moment depuis cette
      page.</span></span>
      <input type="checkbox" id="account-consent" ${state.consent ? 'checked' : ''}>
    </label>
    <div id="account-status" role="status" aria-live="polite"></div>
    <p><button type="button" class="btn" id="btn-google-signin"
      ${state.consent ? '' : 'disabled'}>${icon('user', 18)} Se connecter avec Google</button></p>
    <p class="muted">Coche la case de consentement pour activer le bouton.</p>
  </section>`;

  if (typeof container.querySelector !== 'function') return;
  const consentBox = container.querySelector('#account-consent');
  const signInBtn = container.querySelector('#btn-google-signin');
  const status = container.querySelector('#account-status');
  consentBox.addEventListener('change', () => {
    try {
      setSyncConsent(consentBox.checked);
      signInBtn.disabled = !consentBox.checked;
      status.innerHTML = '';
    } catch (err) {
      consentBox.checked = !consentBox.checked;
      status.innerHTML = `<div class="notice">${esc(errorMessage(err,
        'Impossible d’enregistrer ton choix pour le moment.'))}</div>`;
    }
  });
  signInBtn.addEventListener('click', async () => {
    if (!consentBox.checked) return;
    signInBtn.disabled = true;
    signInBtn.textContent = 'Redirection vers Google…';
    status.innerHTML = '';
    try {
      await signInWithGoogle();
      // En cas de succès, le navigateur part vers Google puis revient
      // ici ; si la redirection n’a pas eu lieu, on réaffiche la page.
      if (generation === renderGeneration && location.hash === '#/compte') {
        viewAccount(container, ctx);
      }
    } catch (err) {
      if (generation !== renderGeneration) return;
      signInBtn.disabled = false;
      signInBtn.innerHTML = `${icon('user', 18)} Se connecter avec Google`;
      status.innerHTML = `<div class="notice"><strong>Connexion impossible :</strong>
        ${esc(errorMessage(err, 'réessaie dans un instant.'))}
        Tes données locales ne sont pas affectées.</div>`;
    }
  });
}

/* ---------- État connecté ---------- */

function viewSignedIn(container, ctx, generation, user) {
  const state = safeSyncState();
  const meta = (user && user.user_metadata) || {};
  const name = typeof meta.full_name === 'string' && meta.full_name
    ? meta.full_name
    : (typeof meta.name === 'string' && meta.name ? meta.name : 'Compte Google');
  const email = typeof user.email === 'string' ? user.email : '';
  const avatarUrl = safeAvatarUrl(meta.avatar_url || meta.picture);

  container.innerHTML = `
  <h1>Compte</h1>
  <section class="card settings-group">
    <div class="account-head">
      ${avatarUrl
        ? `<img class="account-avatar" src="${esc(avatarUrl)}" alt=""
             referrerpolicy="no-referrer" width="64" height="64">`
        : `<span class="account-avatar account-avatar-fallback" aria-hidden="true">${icon('user', 32)}</span>`}
      <div class="account-identity">
        <p class="account-name"><strong>${esc(name)}</strong></p>
        ${email ? `<p class="muted account-email">${esc(email)}</p>` : ''}
        <p>${statusBadge(state)}</p>
      </div>
    </div>
    <ul class="data-list">
      <li>Dernière synchronisation : <strong>${esc(formatSyncDate(state.lastSyncAt))}</strong></li>
      <li>Synchronisation automatique : <strong>${state.autoSync ? 'activée' : 'désactivée'}</strong></li>
      <li>Consentement à la synchronisation : <strong>${state.consent ? 'donné' : 'non donné'}</strong></li>
    </ul>
    ${state.message ? `<p class="muted">${esc(state.message)}</p>` : ''}
    <p class="muted">Tes données restent aussi sur cet appareil : te
    déconnecter ou effacer le serveur ne supprime pas la copie locale.</p>
  </section>

  <section class="card settings-group">
    <h3>Synchronisation</h3>
    ${state.consent ? '' : `<div class="notice"><strong>Consentement requis :</strong>
      aucune donnée ne sera envoyée ni récupérée tant que tu n’as pas coché
      la case ci-dessous.</div>`}
    <label class="switch-row">
      <span><strong>J’autorise la synchronisation de mes données</strong><br>
      <span class="muted">Historique, profil, entraînement et laboratoire,
      uniquement pour mon compte. Décocher arrête les synchronisations
      (les données déjà sur le serveur restent jusqu’à leur effacement
      ci-dessous).</span></span>
      <input type="checkbox" id="account-consent" ${state.consent ? 'checked' : ''}>
    </label>
    <label class="switch-row">
      <span><strong>Synchronisation automatique</strong><br>
      <span class="muted">Envoyer tes données après chaque évaluation
      terminée, sans avoir à y penser. Nécessite le consentement
      ci-dessus.</span></span>
      <input type="checkbox" id="account-autosync"
        ${state.autoSync ? 'checked' : ''} ${state.consent ? '' : 'disabled'}>
    </label>
    <div id="account-status" role="status" aria-live="polite"></div>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn" id="btn-push" ${state.consent ? '' : 'disabled'}>
        Synchroniser maintenant</button>
    </p>
    <p class="muted">« Synchroniser maintenant » envoie les données de cet
    appareil vers le serveur.</p>
  </section>

  <section class="card settings-group">
    <h3>Récupérer depuis le serveur</h3>
    <p class="muted">Choisis comment combiner les données du serveur avec
    celles de cet appareil. En cas de doute, garde la fusion.</p>
    <div class="account-strategies" role="radiogroup"
         aria-label="Méthode de récupération depuis le serveur">
      <label class="radio-pill account-strategy">
        <input type="radio" name="account-strategy" value="merge" checked>
        <span><strong>Fusionner (recommandé)</strong><br>
        <span class="muted">Combine le serveur et cet appareil sans rien
        perdre des deux côtés.</span></span></label>
      <label class="radio-pill account-strategy">
        <input type="radio" name="account-strategy" value="remote">
        <span><strong>Serveur prioritaire</strong><br>
        <span class="muted">Les données du serveur remplacent celles de cet
        appareil : ce qui n’existe que sur cet appareil peut être
        perdu.</span></span></label>
      <label class="radio-pill account-strategy">
        <input type="radio" name="account-strategy" value="local">
        <span><strong>Appareil prioritaire</strong><br>
        <span class="muted">Conserve les données de cet appareil telles
        quelles : rien n’est récupéré ni écrasé. Utilise ensuite
        « Synchroniser maintenant » pour mettre le serveur à
        jour.</span></span></label>
    </div>
    <p><button type="button" class="btn secondary" id="btn-pull"
      ${state.consent ? '' : 'disabled'}>Récupérer depuis le serveur</button></p>
  </section>

  <section class="card settings-group">
    <h3>Effacer mes données du serveur</h3>
    <p class="muted">Efface la copie synchronisée conservée sur le serveur.
    Les données de <strong>cet appareil restent intactes</strong>, et ton
    compte Google n’est pas supprimé. Pour repartir de zéro partout,
    efface aussi les données locales dans la
    <a href="#/donnees">Gestion des données</a>.</p>
    <label class="switch-row">
      <span>Je comprends que la copie du serveur sera définitivement effacée</span>
      <input type="checkbox" id="account-delete-confirm">
    </label>
    <p><button type="button" class="btn danger" id="btn-delete-server" disabled>
      Effacer mes données serveur</button></p>
  </section>

  <section class="card settings-group">
    <h3>Session</h3>
    <p class="muted">Se déconnecter arrête la synchronisation sur cet
    appareil et retire ton consentement (il faudra le redonner à la
    prochaine connexion, même avec un autre compte) ; tes données
    locales et la copie du serveur sont conservées.</p>
    <p><button type="button" class="btn secondary" id="btn-signout">
      Se déconnecter</button></p>
  </section>`;

  const status = container.querySelector('#account-status');
  const buttons = [...container.querySelectorAll('button')];
  let busy = false;

  const rerender = () => {
    if (generation === renderGeneration && location.hash === '#/compte') {
      viewAccount(container, ctx);
    }
  };
  const run = async (action, successMessage, { refreshPreferences = false } = {}) => {
    if (busy) return;
    busy = true;
    // État des boutons avant l’action, restauré tel quel en cas d’échec
    // (consentement, confirmation d’effacement, etc.).
    const wasDisabled = buttons.map((b) => b.disabled);
    buttons.forEach((b) => { b.disabled = true; });
    status.innerHTML = '<p class="muted">Opération en cours…</p>';
    try {
      const result = await action();
      if (refreshPreferences && ctx && typeof ctx.applyPreferences === 'function') {
        ctx.applyPreferences();
      }
      toast(typeof successMessage === 'function'
        ? successMessage(result) : successMessage);
      rerender();
    } catch (err) {
      busy = false;
      if (generation !== renderGeneration) return;
      buttons.forEach((b, i) => { b.disabled = wasDisabled[i]; });
      status.innerHTML = `<div class="notice"><strong>Échec :</strong>
        ${esc(errorMessage(err, 'opération impossible pour le moment.'))}
        Tes données locales ne sont pas affectées.</div>`;
    }
  };

  const consentBox = container.querySelector('#account-consent');
  consentBox.addEventListener('change', () => {
    try {
      setSyncConsent(consentBox.checked);
      toast(consentBox.checked
        ? 'Consentement enregistré : la synchronisation est autorisée.'
        : 'Consentement retiré : plus aucune synchronisation.');
      rerender();
    } catch (err) {
      consentBox.checked = !consentBox.checked;
      status.innerHTML = `<div class="notice">${esc(errorMessage(err,
        'Impossible d’enregistrer ton choix pour le moment.'))}</div>`;
    }
  });

  const autoSyncBox = container.querySelector('#account-autosync');
  autoSyncBox.addEventListener('change', () => {
    try {
      setAutoSync(autoSyncBox.checked);
      toast(autoSyncBox.checked
        ? 'Synchronisation automatique activée.'
        : 'Synchronisation automatique désactivée.');
      rerender();
    } catch (err) {
      autoSyncBox.checked = !autoSyncBox.checked;
      status.innerHTML = `<div class="notice">${esc(errorMessage(err,
        'Impossible d’enregistrer ce réglage pour le moment.'))}</div>`;
    }
  });

  container.querySelector('#btn-push').addEventListener('click', () => {
    run(() => pushToServer(), 'Données synchronisées vers le serveur.');
  });

  let pullArmedFor = null;
  const pullBtn = container.querySelector('#btn-pull');
  pullBtn.addEventListener('click', () => {
    const selected = container.querySelector(
      'input[name="account-strategy"]:checked');
    const strategy = selected ? selected.value : 'merge';
    // Confirmation renforcée pour les stratégies qui font primer un
    // côté sur l’autre (risque de perte) ; la fusion part directement.
    if (strategy !== 'merge' && pullArmedFor !== strategy) {
      pullArmedFor = strategy;
      pullBtn.textContent = strategy === 'remote'
        ? 'Confirmer : le serveur remplace cet appareil ?'
        : 'Confirmer : cet appareil prime sur le serveur ?';
      status.innerHTML = `<div class="notice">${strategy === 'remote'
        ? 'Les données du serveur vont remplacer celles de cet appareil. Clique à nouveau pour confirmer, ou choisis « Fusionner ».'
        : 'Les données de cet appareil seront conservées telles quelles, sans rien récupérer du serveur. Clique à nouveau pour confirmer, ou choisis « Fusionner ».'}</div>`;
      setTimeout(() => {
        if (pullArmedFor === strategy && generation === renderGeneration) {
          pullArmedFor = null;
          pullBtn.textContent = 'Récupérer depuis le serveur';
        }
      }, 6000);
      return;
    }
    pullArmedFor = null;
    run(async () => {
      const result = await pullFromServer(strategy);
      // Table de normes : pullFromServer la renvoie sans l'activer,
      // c'est à l'appelant de la valider (comme pour une restauration
      // de sauvegarde). Appliquée = état récupéré exact : table
      // présente validée et activée, absente = table locale retirée.
      let normNote = '';
      if (result && result.found && result.applied) {
        if (result.normTable) {
          const normRes = importNormTable(result.normTable);
          if (normRes.ok) {
            normNote = ` Table de normes récupérée (version ${normRes.version}).`;
          } else {
            clearNormTable();
            normNote = ' Table de normes du serveur refusée : résultats expérimentaux conservés.';
          }
        } else {
          clearNormTable();
        }
      }
      return { ...result, normNote };
    },
    (result) => `Données récupérées depuis le serveur.${(result && result.normNote) || ''}`,
    { refreshPreferences: true });
  });
  container.querySelectorAll('input[name="account-strategy"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      pullArmedFor = null;
      pullBtn.textContent = 'Récupérer depuis le serveur';
    });
  });

  // Double confirmation : case à cocher, puis bouton armé à confirmer.
  const deleteConfirm = container.querySelector('#account-delete-confirm');
  const deleteBtn = container.querySelector('#btn-delete-server');
  let deleteArmed = false;
  deleteConfirm.addEventListener('change', () => {
    deleteArmed = false;
    deleteBtn.textContent = 'Effacer mes données serveur';
    deleteBtn.disabled = !deleteConfirm.checked;
  });
  deleteBtn.addEventListener('click', () => {
    if (!deleteConfirm.checked) return;
    if (!deleteArmed) {
      deleteArmed = true;
      deleteBtn.textContent = 'Confirmer : effacer définitivement du serveur ?';
      setTimeout(() => {
        if (generation === renderGeneration) {
          deleteArmed = false;
          deleteBtn.textContent = 'Effacer mes données serveur';
        }
      }, 6000);
      return;
    }
    deleteArmed = false;
    run(() => deleteServerData(),
      'Tes données ont été effacées du serveur. La copie locale est intacte.');
  });

  container.querySelector('#btn-signout').addEventListener('click', () => {
    run(async () => {
      await signOut();
      // Le consentement ne survit pas à la déconnexion : une autre
      // personne (ou un autre compte) sur cet appareil devra
      // consentir explicitement avant toute synchronisation.
      try { setSyncConsent(false); } catch { /* état déjà propre */ }
    }, 'Tu es déconnecté. Tes données locales sont conservées.');
  });
}

/* ---------- Vue principale ---------- */

export async function viewAccount(container, ctx = {}) {
  const generation = ++renderGeneration;

  // Parcours Enfant : compte masqué, avant tout le reste (même si un
  // adulte est connecté sur cet appareil).
  if (isChildMode()) {
    viewChildMode(container);
    return;
  }

  let configured = false;
  try {
    configured = isSupabaseConfigured() === true;
  } catch {
    configured = false;
  }
  if (!configured) {
    viewNotConfigured(container);
    return;
  }

  container.innerHTML = `
  <h1>Compte</h1>
  <div class="card empty" role="status">
    <div class="icon">${icon('user', 40)}</div>
    <p>Vérification de ta connexion…</p>
  </div>`;

  let user = null;
  try {
    user = await getCurrentUser();
    if (!user) {
      // Repli défensif : session locale éventuellement déjà présente.
      try {
        const session = getSession();
        if (session && session.user) user = session.user;
      } catch { /* pas de session locale */ }
    }
  } catch (err) {
    if (generation !== renderGeneration || typeof location !== 'undefined' && location.hash !== '#/compte') return;
    container.innerHTML = `
    <h1>Compte</h1>
    <section class="card settings-group">
      <h3>Connexion non vérifiable pour le moment</h3>
      <div class="notice">${esc(errorMessage(err,
        'Impossible de vérifier ta connexion (réseau ?).'))}</div>
      <p>Tes données locales restent disponibles et intactes : NOETIQ
      fonctionne sans compte.</p>
      <p style="display:flex;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn" id="btn-account-retry">Réessayer</button>
        <a class="btn secondary" href="#/profil">Profil local</a>
      </p>
    </section>`;
    container.querySelector('#btn-account-retry')
      .addEventListener('click', () => viewAccount(container, ctx));
    return;
  }

  if (generation !== renderGeneration || typeof location !== 'undefined' && location.hash !== '#/compte') return;
  if (user) viewSignedIn(container, ctx, generation, user);
  else viewSignedOut(container, ctx, generation);
}
