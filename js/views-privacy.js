// Étapes 21 + 23 — Pages Paramètres, Confidentialité, Gestion des données.
// Routes : #/parametres, #/confidentialite, #/donnees (liens pied de page
// + entrée « Paramètres » du menu vertical ; le Profil y renvoie aussi).
import { esc, toast } from './ui.js';
import {
  loadSettings, updateSettings, applySettings, KEYBOARD_SHORTCUTS,
} from './settings.js';
import {
  loadProfile, loadHistory, loadSession, loadTrainingHistory,
  loadExaminerSessions, exportAllData, validateBackup, importBackup,
  eraseAllData, storageAvailable, storageUsageBytes, corruptedKeys,
  SCHEMA_VERSION, DATA_KEYS,
} from './storage.js';
import { importNormTable, clearNormTable, calibrationStatus } from './psychometrics.js';
import { buildPilotExport, validatePilotExport } from './pilot-export.js';
import { isSupabaseConfigured, clearLocalSession } from './auth.js';
import { resetSyncState } from './sync.js';

// Le compte Google/Supabase est optionnel : la page Confidentialité
// adapte son texte selon que la synchronisation est configurée ou non.
function accountConfigured() {
  try { return isSupabaseConfigured() === true; } catch { return false; }
}

const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 Mio : au-delà, refus avant lecture

function downloadJSON(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- Étape 21 : Paramètres ---------- */

export function viewSettings(container, { applyPreferences } = {}) {
  const s = loadSettings();
  const profile = loadProfile();
  const radio = (name, value, label, current) => `
    <label class="radio-pill"><input type="radio" name="${name}" value="${value}"
      ${current === value ? 'checked' : ''}> ${label}</label>`;
  const toggle = (id, label, help, checked) => `
    <label class="switch-row"><span><strong>${label}</strong><br>
      <span class="muted">${help}</span></span>
      <input type="checkbox" id="${id}" ${checked ? 'checked' : ''}></label>`;

  container.innerHTML = `
  <h1>Paramètres</h1>
  <p class="lead">${s.simpleLanguage
    ? 'Ici, tu peux changer l’affichage : couleurs, taille des lettres, animations. Tes choix restent sur cet appareil.'
    : 'Personnalise l’affichage et l’accessibilité. Les réglages sont enregistrés sur cet appareil uniquement et appliqués immédiatement.'}</p>
  <div class="notice"><strong>Comparabilité :</strong> ces réglages peuvent influencer
  une passation. Ils sont donc enregistrés dans chaque évaluation
  (champ <code>accessibility</code> de l’historique), affichés dans le rapport,
  et le Suivi avertit quand deux sessions comparées n’avaient pas les mêmes réglages.</div>

  <form id="settings-form">
    <section class="card settings-group">
      <h3>Thème</h3>
      <div class="radio-row" role="radiogroup" aria-label="Thème">
        ${radio('theme', 'dark', 'Sombre (défaut)', s.theme)}
        ${radio('theme', 'light', 'Clair', s.theme)}
        ${radio('theme', 'auto', 'Automatique (système)', s.theme)}
      </div>
      <p class="muted">Le thème sombre est le défaut pour les nouveaux réglages ;
      le thème clair reste disponible et ton choix enregistré est toujours respecté.
      « Automatique » suit le réglage clair/sombre de ton appareil
      (<code>prefers-color-scheme</code>) et s’ajuste en direct s’il change.</p>
    </section>

    <section class="card settings-group">
      <h3>Taille du texte</h3>
      <div class="radio-row" role="radiogroup" aria-label="Taille du texte">
        ${radio('textSize', 'small', 'Petite', s.textSize)}
        ${radio('textSize', 'normal', 'Normale', s.textSize)}
        ${radio('textSize', 'large', 'Grande', s.textSize)}
        ${radio('textSize', 'xlarge', 'Très grande', s.textSize)}
      </div>
    </section>

    <section class="card settings-group">
      <h3>Accessibilité</h3>
      ${toggle('f-contrast', 'Contraste élevé',
        'Textes et bordures renforcés, liens soulignés, focus plus épais.', s.highContrast)}
      ${toggle('f-simple', 'Consignes simplifiées (langage simple)',
        'Phrases courtes et mots simples dans les consignes, l’introduction des évaluations et les aides.', s.simpleLanguage)}
      ${toggle('f-motion', 'Réduire les animations',
        'Désactive les transitions. Le réglage système « réduire les animations » de ton appareil est aussi respecté automatiquement.', s.reducedMotion)}
      ${toggle('f-timer', 'Afficher le chronomètre pendant les tests',
        'Le temps continue de s’écouler même masqué ; seul l’affichage change.', s.showTimer)}
    </section>

    <section class="card settings-group">
      <h3>Pauses et enregistrement de passation</h3>
      <p class="muted"><strong>Temps de repos entre domaines</strong> (évaluations
      approfondies) : un minuteur facultatif s’affiche pendant la transition,
      chronomètre arrêté. Tu peux toujours continuer avant la fin du repos.</p>
      <div class="radio-row" role="radiogroup" aria-label="Temps de repos entre domaines">
        ${radio('restBreakSec', '0', 'Aucun minuteur', String(s.restBreakSec))}
        ${radio('restBreakSec', '30', '30 secondes', String(s.restBreakSec))}
        ${radio('restBreakSec', '60', '1 minute', String(s.restBreakSec))}
        ${radio('restBreakSec', '120', '2 minutes', String(s.restBreakSec))}
        ${radio('restBreakSec', '300', '5 minutes', String(s.restBreakSec))}
      </div>
      ${toggle('f-record-behavior', 'Enregistrer les temps et conditions de passation',
        'Temps avant première réponse, changements de réponse, retours en arrière et journal technique de session (onglet masqué, pauses, reprise, connexion), stockés sur cet appareil uniquement pour l’analyse comportementale. Aucune caméra, aucun micro, aucune biométrie. Désactivé : rien de tout cela n’est enregistré (« non enregistré » dans les rapports).', s.recordBehavior)}
    </section>
  </form>

  <section class="card settings-group">
    <h3>Navigation au clavier</h3>
    <p class="muted">Toutes les actions sont accessibles au clavier, avec un contour
    de focus visible. L’ordre de tabulation suit l’ordre de lecture.</p>
    <div class="table-wrap"><table class="kbd-table">
      <thead><tr><th>Touche</th><th>Action</th></tr></thead>
      <tbody>${KEYBOARD_SHORTCUTS.map((k) => `<tr><td>${esc(k.keys)}</td><td>${esc(k.action)}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="muted">Les indicateurs ne reposent jamais sur la seule couleur :
    coche ✓ sur la réponse choisie, badges « ✓ Correct / ✗ Incorrect »,
    ⚠ quand le temps est presque écoulé, écarts signés (+/−).</p>
  </section>

  <section class="card settings-group">
    <h3>Profil et données</h3>
    <p class="muted">Parcours actuel : <strong>${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong>
    (modifiable sur l’accueil ou dans le profil).</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn secondary" href="#/profil">Profil</a>
      ${profile.mode === 'child' ? '' : '<a class="btn secondary" href="#/compte">Compte &amp; synchronisation</a>'}
      <a class="btn secondary" href="#/confidentialite">Confidentialité</a>
      <a class="btn secondary" href="#/donnees">Gestion des données</a>
    </p>
    <p class="muted">Le compte Google est facultatif et réservé aux adultes :
    il sert uniquement à synchroniser tes données entre appareils, après
    ton consentement explicite. Sans compte, tout reste sur cet appareil.</p>
  </section>`;

  const apply = () => {
    const form = container.querySelector('#settings-form');
    const next = updateSettings({
      theme: form.querySelector('input[name="theme"]:checked').value,
      textSize: form.querySelector('input[name="textSize"]:checked').value,
      highContrast: container.querySelector('#f-contrast').checked,
      simpleLanguage: container.querySelector('#f-simple').checked,
      reducedMotion: container.querySelector('#f-motion').checked,
      showTimer: container.querySelector('#f-timer').checked,
      restBreakSec: Number(form.querySelector('input[name="restBreakSec"]:checked').value),
      recordBehavior: container.querySelector('#f-record-behavior').checked,
    });
    applySettings(next);
    if (applyPreferences) applyPreferences();
    toast('Paramètres enregistrés.');
  };
  container.querySelectorAll('#settings-form input').forEach((input) => {
    input.addEventListener('change', apply);
  });
}

/* ---------- Étape 23 : Confidentialité ---------- */

const KEY_DESCRIPTIONS = {
  profile: 'Profil : surnom/pseudo (optionnel), parcours adulte/enfant, rôle, mode de difficulté, tranche d’âge (optionnelle).',
  settings: 'Paramètres : thème, taille du texte, contraste, consignes simplifiées, animations, chronomètre, temps de repos entre domaines, enregistrement des temps/conditions de passation.',
  history: 'Historique des évaluations : scores expérimentaux, réponses détaillées, réglages d’accessibilité, temps et changements de réponse, journal technique de session (onglet masqué, pauses, reprise) de chaque passation.',
  session: 'Session de test en cours (questions, réponses, temps restant, temps par question et journal technique en cours), pour reprendre plus tard.',
  questionUsage: 'Historique d’utilisation des questions (vues/réussies), pour éviter les répétitions.',
  trainingHistory: 'Historique d’entraînement (séparé des évaluations).',
  trainingState: 'État d’entraînement : points, niveaux, objectif, séries de jours.',
  examinerSessions: 'Sessions examinateur : pseudonyme du participant, observations libres, résultats associés.',
  normTable: 'Table de normes psychométriques importée manuellement (aucune par défaut).',
  customQuestions: 'Questions personnalisées de l’éditeur (jamais synchronisées).',
  labHistory: 'Historique du laboratoire cognitif (séparé des évaluations).',
  importedQuestionnaires: 'Questionnaires importés par l’utilisateur, leurs résultats et passation en cours (local uniquement, jamais synchronisés).',
  achievements: 'Collection de succès : succès débloqués et dates, XP, niveau, pages visitées (repère de motivation, séparé des résultats).',
  schemaVersion: 'Version du schéma de données (migration).',
};

export function viewPrivacy(container) {
  const s = loadSettings();
  const corrupted = corruptedKeys();
  const configured = accountConfigured();
  const child = loadProfile().mode === 'child';
  container.innerHTML = `
  <h1>Confidentialité</h1>
  <p class="lead">${s.simpleLanguage
    ? (configured
      ? 'Tes résultats restent sur ton appareil. Ils ne partent sur internet que si un adulte connecte un compte et accepte la synchronisation.'
      : 'Tes résultats restent sur ton appareil. Rien n’est envoyé sur internet. Personne ne peut les voir sans ton appareil.')
    : (configured
      ? 'Par défaut, NOETIQ fonctionne entièrement sur ton appareil. Un compte Google optionnel (adultes uniquement) peut synchroniser tes données, uniquement après ton consentement explicite : voir la section « Compte et synchronisation » ci-dessous.'
      : 'NOETIQ fonctionne entièrement sur ton appareil : le compte optionnel n’est pas configuré sur cette installation, donc aucun serveur, aucune collecte, aucun traceur.')}</p>

  <section class="card settings-group">
    <h3>Ce qui est stocké, et où</h3>
    <p>Tout est enregistré dans le <strong>stockage local du navigateur</strong>
    (<code>localStorage</code>, clés préfixées <code>iqtestpro.</code>), sur cet appareil
    et pour ce navigateur uniquement :</p>
    <ul class="data-list">
      ${DATA_KEYS.map((k) => `<li><code>iqtestpro.${esc(k)}</code> — ${esc(KEY_DESCRIPTIONS[k] || '')}</li>`).join('')}
      ${configured ? `<li><code>noetiq-auth.session</code> — session du compte Google
      connecté (adultes uniquement, seulement si tu t’es connecté).</li>
      <li><code>noetiq-sync-state</code> — état de synchronisation : consentement,
      dernière synchronisation, réglage automatique.</li>` : ''}
    </ul>
    ${!storageAvailable() ? '<div class="notice">Le stockage local est bloqué par ce navigateur : les données ne vivent qu’en mémoire pendant cette visite et disparaîtront à la fermeture.</div>' : ''}
    ${corrupted.length ? `<div class="notice"><strong>Données illisibles détectées</strong>
      (${corrupted.map((k) => `<code>iqtestpro.${esc(k)}</code>`).join(', ')}) : leur contenu
      d’origine n’a pas été écrasé. Exporte une sauvegarde ou efface les données depuis
      la <a href="#/donnees">Gestion des données</a> pour repartir proprement.</div>` : ''}
  </section>

  <section class="card settings-group">
    <h3>Ce qu’il faut savoir, honnêtement</h3>
    <ul class="data-list">
      <li><strong>Pas de chiffrement.</strong> Les données sont en clair dans le navigateur.
      NOETIQ ne prétend pas les chiffrer : toute personne ayant accès à cet appareil et à
      ce navigateur (ou à une sauvegarde exportée) peut les lire. Protège l’appareil
      lui-même (code de verrouillage, compte utilisateur séparé).</li>
      <li><strong>${configured ? 'Envois réseau limités au compte, si tu l’actives.' : 'Pas d’envoi réseau.'}</strong>
      L’application n’a aucune dépendance externe (aucune police, aucun script,
      aucune image chargés depuis internet), pas d’analytics et pas de publicité.
      ${configured
        ? 'Les seuls envois possibles sont ceux de la synchronisation optionnelle décrite ci-dessous, vers Google (connexion) et Supabase (données synchronisées), et uniquement si tu es connecté avec ton consentement.'
        : 'Elle n’envoie rien : pas de synchronisation, le compte n’étant pas configuré.'}</li>
      <li><strong>Limites du stockage local :</strong> environ 5 Mio selon le navigateur,
      partagés avec le site. L’historique est plafonné (200 évaluations) ; si le stockage
      est plein, l’application t’avertit au lieu de perdre silencieusement un résultat.</li>
      <li><strong>Effacement par le navigateur :</strong> vider les données de navigation /
      du site, utiliser la navigation privée, ou désinstaller le navigateur supprime ces
      données. Le navigateur peut aussi les purger sous pression de stockage.
      Exporte régulièrement une sauvegarde depuis la Gestion des données.</li>
      <li><strong>Temps et conditions de passation (collecte minimale) :</strong>
      pendant une évaluation, NOETIQ note sur cet appareil les temps avant
      première réponse et par question, les changements de réponse, les
      retours en arrière, et un journal technique de session : onglet masqué
      (sans savoir pourquoi, ni ce qui s’y passe), fenêtre inactive, veille
      probable, rechargement/reprise, connexion perdue/retrouvée, pauses
      volontaires, saut d’horloge. Cela sert uniquement à qualifier les
      conditions du résultat et l’analyse comportementale descriptive.
      <strong>Aucune caméra, aucun micro, aucune biométrie, aucune position,
      aucun contenu d’autres onglets ou applications.</strong> Détail borné
      (100 questions, 60 événements par évaluation) et désactivable dans les
      <a href="#/parametres">Paramètres</a> (« Enregistrer les temps et
      conditions de passation ») ; désactivé, les rapports indiquent
      « non enregistré ». Ces données partent dans les sauvegardes exportées
      comme le reste de l’historique, et sont effacées avec lui.</li>
      <li><strong>Enfants :</strong> aucune donnée personnelle n’est nécessaire. Surnom et
      tranche d’âge sont optionnels et peuvent rester vides ; aucun nom réel, aucune date
      de naissance, aucune coordonnée ne sont demandés. En mode examinateur, utilise un
      pseudonyme, jamais l’identité réelle d’un enfant.</li>
      <li><strong>Exports :</strong> un fichier exporté (sauvegarde JSON, rapport PDF,
      CSV examinateur) contient des données en clair : conserve-le et partage-le comme
      un document privé.</li>
    </ul>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn secondary" href="#/donnees">Gestion des données</a>
      <a class="btn secondary" href="#/parametres">Paramètres</a>
    </p>
  </section>

  <section class="card settings-group">
    <h3>Compte Google et synchronisation (optionnel, adultes)</h3>
    ${configured ? `
    <ul class="data-list">
      <li><strong>Facultatif et réservé aux adultes.</strong> Sans compte,
      NOETIQ reste 100 % local. Ne connecte jamais de compte pour un enfant :
      le parcours Enfant ne synchronise rien.</li>
      <li><strong>Consentement explicite d’abord.</strong> Aucune donnée
      n’est synchronisée avant que tu aies coché la case de consentement
      sur la page <a href="#/compte">Compte</a>. Tu peux retirer ce
      consentement à tout moment : les synchronisations s’arrêtent.</li>
      <li><strong>Ce qui est envoyé :</strong> l’historique des évaluations,
      le profil local, l’historique d’entraînement, l’historique du
      laboratoire cognitif, ta collection de succès (succès débloqués, XP,
      pages visitées), ainsi que les données associées (réglages
      d’affichage, historique d’utilisation des questions, sessions
      examinateur — pseudonymes et observations compris — et table de
      normes importée le cas échéant). Le test en cours et les questions
      personnalisées ne sont jamais synchronisés. Google fournit en
      retour ton nom, ton adresse
      e-mail et ta photo de profil, affichés sur la page Compte.
      NOETIQ ne voit jamais ton mot de passe Google : la connexion se fait
      sur la page officielle de Google.</li>
      <li><strong>Où :</strong> chez Supabase, l’hébergeur de la base de
      données de synchronisation. Chaque compte ne peut lire et écrire que
      ses propres données (règles d’accès côté serveur, une ligne par
      utilisateur). En revanche, ce n’est <strong>pas un chiffrement de
      bout en bout</strong> : l’administrateur du projet Supabase peut
      techniquement accéder aux données synchronisées. Ne synchronise que
      ce que tu acceptes de confier à cet hébergeur.</li>
      <li><strong>Quand :</strong> quand tu cliques « Synchroniser
      maintenant » ou « Récupérer depuis le serveur », et après chaque
      évaluation terminée si la synchronisation automatique est activée
      (elle l’est par défaut une fois le consentement donné, et se
      désactive sur la page Compte).</li>
      <li><strong>Session :</strong> rester connecté conserve une session
      de connexion sur cet appareil (stockage du navigateur). Sur un
      appareil partagé, déconnecte-toi après usage.</li>
      <li><strong>Effacement :</strong> « Effacer mes données serveur »
      (page Compte) supprime la copie synchronisée ; la copie locale reste.
      Inversement, effacer les données locales (Gestion des données) ne
      supprime pas la copie du serveur, mais déconnecte aussi le compte
      sur cet appareil et retire le consentement. Se déconnecter ne
      supprime ni l’une ni l’autre copie.</li>
    </ul>` : `
    <p>Le compte n’est <strong>pas configuré</strong> sur cette installation :
    aucune connexion Google n’est proposée et rien ne peut être envoyé.
    Si la synchronisation est activée un jour, elle restera facultative,
    réservée aux adultes, et aucune donnée (historique, profil,
    entraînement, laboratoire) ne partira vers le serveur de
    synchronisation (Supabase) sans consentement explicite, avec
    possibilité de se déconnecter et d’effacer les données du serveur à
    tout moment depuis la page Compte.</p>`}
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      ${child ? '' : '<a class="btn secondary" href="#/compte">Compte &amp; synchronisation</a>'}
      <a class="btn secondary" href="#/donnees">Gestion des données</a>
    </p>
  </section>`;
}

/* ---------- Étape 23 : Gestion des données ---------- */

export function viewDataManagement(container, { navigate, applyPreferences } = {}) {
  const history = loadHistory();
  const training = loadTrainingHistory();
  const examiner = loadExaminerSessions();
  const session = loadSession();
  const profile = loadProfile();
  const usageKb = Math.round(storageUsageBytes() / 1024);
  const corrupted = corruptedKeys();
  const norms = calibrationStatus();

  container.innerHTML = `
  <h1>Gestion des données</h1>
  <p class="lead">Exporte une sauvegarde complète, restaure-la sur cet appareil ou un
  autre, ou efface définitivement toutes les données NOETIQ de ce navigateur.
  Schéma de données v${SCHEMA_VERSION}.</p>
  ${!storageAvailable() ? '<div class="notice">Stockage local bloqué : les données ne sont conservées que pendant cette visite.</div>' : ''}
  ${corrupted.length ? `<div class="notice"><strong>Données illisibles :</strong>
    ${corrupted.map((k) => `<code>iqtestpro.${esc(k)}</code>`).join(', ')}.
    Elles n’ont pas été écrasées ; une restauration ou un effacement complet repartira proprement.</div>` : ''}

  <section class="card settings-group">
    <h3>État actuel sur cet appareil</h3>
    <ul class="data-list">
      <li>Profil : ${profile.nickname ? `« ${esc(profile.nickname)} »` : 'sans surnom'} ·
        parcours ${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</li>
      <li>Évaluations : <strong>${history.length}</strong> · Entraînements : <strong>${training.length}</strong> ·
        Sessions examinateur : <strong>${examiner.length}</strong></li>
      <li>Session en cours : ${session
        ? `<strong>${esc(session.title)}</strong> (question ${(session.index || 0) + 1}/${session.questions.length})
           — <a href="#/tests">reprendre ou abandonner</a>`
        : 'aucune'}</li>
      <li>Normes importées : ${norms.calibrated ? esc(norms.message) : 'aucune (résultats expérimentaux)'}</li>
      <li>Espace occupé (approx.) : <strong>${usageKb} Kio</strong> dans le stockage local
        (limite du navigateur ≈ 5 Mio, variable).</li>
    </ul>
  </section>

  <section class="card settings-group">
    <h3>Sauvegarde complète (export JSON)</h3>
    <p class="muted">Un seul fichier versionné (schéma v${SCHEMA_VERSION}) contenant profil,
    paramètres, historique, session en cours, entraînement, laboratoire, collection
    de succès, sessions examinateur et normes importées. <strong>En clair, sans chiffrement</strong> : conserve-le comme un document privé.</p>
    <p><button type="button" class="btn" id="btn-backup">Télécharger la sauvegarde JSON</button></p>
  </section>

  <section class="card settings-group">
    <h3>Restaurer une sauvegarde</h3>
    <p class="muted">Le fichier est d’abord <strong>validé sans rien écrire</strong>
    (format, version de schéma, types, bornes) ; un aperçu s’affiche avant confirmation.
    La restauration <strong>remplace</strong> les données actuelles de cet appareil.
    Les anciennes sauvegardes (avant l’étape 23) sont acceptées. Pense à exporter
    l’état actuel avant de restaurer.</p>
    <label class="field"><span>Fichier de sauvegarde NOETIQ (.json, 10 Mio max)</span>
      <input type="file" id="f-restore" accept="application/json,.json"></label>
    <div id="restore-status" role="status"></div>
  </section>

  <section class="card settings-group">
    <h3>Export anonymisé pour étude pilote (optionnel)</h3>
    <p class="muted">Pour une future étude de validation : un fichier <strong>anonymisé</strong>
    (ni surnom, ni pseudonyme, ni observations, ni dates exactes — mois seulement, temps
    arrondis). Il ne part nulle part tout seul : tu le télécharges et tu décides de le
    transmettre ou non. Ne l’exporte que si tu consens à cet usage de recherche.</p>
    <label class="switch-row"><span>Je consens explicitement à l’export anonymisé pour étude pilote</span>
      <input type="checkbox" id="f-pilot-consent"></label>
    <p><button type="button" class="btn secondary" id="btn-pilot-export" disabled>Télécharger l’export anonymisé</button></p>
  </section>

  <section class="card settings-group">
    <h3>Suppression complète</h3>
    <p class="muted">Efface définitivement toutes les clés NOETIQ de ce navigateur
    (profil, paramètres, historiques, session en cours, collection de succès,
    sessions examinateur, normes),
    ainsi que la session du compte et le consentement de synchronisation :
    l’appareil est déconnecté et rien ne repartira tout seul vers le serveur.
    Irréversible sans sauvegarde. Cela n’efface ni les fichiers déjà exportés,
    ni les données d’un autre navigateur ou appareil, ni la copie synchronisée
    éventuelle sur le serveur (à effacer depuis la page Compte, avant cet
    effacement local si tu veux tout supprimer).</p>
    <label class="switch-row"><span>Je comprends que cette suppression est définitive</span>
      <input type="checkbox" id="f-erase-confirm"></label>
    <p><button type="button" class="btn danger" id="btn-erase-all" disabled>Tout effacer définitivement</button></p>
  </section>`;

  const pilotConsent = container.querySelector('#f-pilot-consent');
  const pilotBtn = container.querySelector('#btn-pilot-export');
  pilotConsent.addEventListener('change', () => { pilotBtn.disabled = !pilotConsent.checked; });
  pilotBtn.addEventListener('click', () => {
    try {
      const data = buildPilotExport({
        history: loadHistory(), profile: loadProfile(),
        consent: { given: pilotConsent.checked },
      });
      const problems = validatePilotExport(data);
      if (problems.length) { toast('Export pilote refusé : contrôle d’anonymisation en échec.'); return; }
      downloadJSON(`noetiq-export-pilote-anonyme-${new Date().toISOString().slice(0, 7)}.json`, data);
      toast('Export anonymisé téléchargé. À toi de décider de sa transmission.');
    } catch { toast('Export pilote refusé : consentement explicite requis.'); }
  });

  container.querySelector('#btn-backup').addEventListener('click', () => {
    downloadJSON(`noetiq-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`, exportAllData());
    toast('Sauvegarde JSON téléchargée (données en clair : à conserver en lieu sûr).');
  });

  const status = container.querySelector('#restore-status');
  let pendingBackup = null;
  container.querySelector('#f-restore').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    pendingBackup = null;
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      status.innerHTML = '<div class="notice">Fichier trop volumineux (10 Mio max) : restauration refusée avant lecture.</div>';
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      status.innerHTML = '<div class="notice">Fichier JSON illisible : rien n’a été modifié.</div>';
      return;
    }
    const check = validateBackup(parsed);
    if (!check.ok) {
      status.innerHTML = `<div class="notice"><strong>Restauration refusée :</strong>
        <ul class="data-list">${check.errors.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
        Rien n’a été modifié.</div>`;
      return;
    }
    pendingBackup = parsed;
    const c = check.counts;
    status.innerHTML = `<div class="notice">
      <strong>Aperçu de la sauvegarde :</strong>
      ${c.history} évaluation(s), ${c.trainingHistory} entraînement(s),
      ${c.examinerSessions} session(s) examinateur${c.hasProfile ? ', un profil' : ''}
      ${c.hasSettings ? ', des paramètres' : ''}${c.hasSession ? ', une session en cours' : ''}
      ${c.hasNormTable ? ', une table de normes' : ''}${c.achievements ? `, ${c.achievements} succès de collection` : ''}.
      ${check.warnings.length ? `<ul class="data-list">${check.warnings.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
      <p>Confirmer remplacera les données actuelles de cet appareil.</p>
      <p style="display:flex;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn" id="btn-restore-confirm">Restaurer et remplacer</button>
        <button type="button" class="btn secondary" id="btn-restore-cancel">Annuler</button>
      </p></div>`;
    status.querySelector('#btn-restore-cancel').addEventListener('click', () => {
      pendingBackup = null;
      status.innerHTML = '<p class="muted">Restauration annulée : rien n’a été modifié.</p>';
    });
    status.querySelector('#btn-restore-confirm').addEventListener('click', () => {
      const res = importBackup(pendingBackup);
      pendingBackup = null;
      if (!res.ok) {
        status.innerHTML = `<div class="notice"><strong>Échec :</strong>
          ${res.errors.map(esc).join(' ')}</div>`;
        return;
      }
      // Normes : validées par psychometrics avant activation ; absentes
      // de la sauvegarde = retirées (état restauré exact).
      let normNote = '';
      if (res.normTable) {
        const normRes = importNormTable(res.normTable);
        normNote = normRes.ok
          ? ` Normes restaurées (version ${normRes.version}).`
          : ` Table de normes de la sauvegarde refusée (${normRes.errors.join(' ; ')}) : résultats expérimentaux conservés.`;
        if (!normRes.ok) clearNormTable();
      } else {
        clearNormTable();
      }
      if (applyPreferences) applyPreferences();
      toast(`Sauvegarde restaurée.${normNote}`);
      viewDataManagement(container, { navigate, applyPreferences });
    });
  });

  const eraseCheck = container.querySelector('#f-erase-confirm');
  const eraseBtn = container.querySelector('#btn-erase-all');
  eraseCheck.addEventListener('change', () => { eraseBtn.disabled = !eraseCheck.checked; });
  let armed = false;
  eraseBtn.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      eraseBtn.textContent = 'Confirmer : tout effacer définitivement ?';
      setTimeout(() => {
        armed = false;
        eraseBtn.textContent = 'Tout effacer définitivement';
      }, 5000);
      return;
    }
    eraseAllData();
    clearLocalSession(); // session compte (repli mémoire inclus)
    resetSyncState(); // consentement et état de synchro effacés
    clearNormTable(); // vide aussi le cache mémoire des normes
    if (applyPreferences) applyPreferences();
    toast('Toutes les données NOETIQ de ce navigateur ont été effacées.');
    if (navigate) navigate('#/');
  });
}
