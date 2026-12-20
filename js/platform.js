// Étape 29 — Architecture plateforme future (gratuit / premium /
// professionnel), SANS verrouiller l'existant.
//
// Règles non négociables de cette étape :
// - TOUTES les fonctionnalités existantes de NOETIQ sont et restent
//   gratuites (`tier: 'free'`, `status: 'available'`) : évaluations,
//   entraînement, profil, suivi, examinateur, éditeur, matrices,
//   statistiques d'items, rapport PDF, PWA hors ligne… Rien n'est
//   rétrogradé derrière un paiement, ni maintenant ni par ce registre.
// - Premium / Professionnel sont des pistes `status: 'planned'`
//   (« à venir ») : aucun prix, aucun bouton d'achat, aucune
//   fonctionnalité annoncée comme achetable ou déjà disponible.
// - Aucun paiement, aucun compte, aucun serveur : les adaptateurs
//   compte/sync/licence ci-dessous sont des stubs HONNÊTES qui
//   répondent { available: false, reason: 'à venir' } au lieu de
//   simuler un comportement. Seul le stockage local est réel, et il
//   encapsule js/storage.js tel quel (données sur l'appareil).
// - Ce module ne décide d'aucun accès dans l'application actuelle :
//   il décrit l'architecture cible pour que les futures étapes
//   branchent un vrai fournisseur sans réécrire les vues.

import {
  load, save, remove, loadHistory, loadTrainingHistory,
  loadQuestionUsage, loadProfile, storageAvailable,
} from './storage.js';

export const PLATFORM_DISCLAIMER =
  'NOETIQ est entièrement gratuit et fonctionnel sans compte : toutes ' +
  'les fonctionnalités actuelles le restent. Les offres Premium et ' +
  'Professionnel décrites ici sont des pistes « à venir », sans prix ' +
  'ni achat possible pour le moment, et aucune donnée ne quitte ' +
  'l’appareil.';

/* ---------- Niveaux d'offre ---------- */

export const TIERS = Object.freeze({
  free: Object.freeze({
    id: 'free',
    label: 'Gratuit',
    tagline: 'Tout NOETIQ actuel, sans compte',
    description:
      'Toutes les fonctionnalités existantes, entièrement fonctionnelles, ' +
      'avec des données conservées uniquement sur l’appareil. Aucune ' +
      'inscription, aucun paiement, aucune limite de durée.',
  }),
  premium: Object.freeze({
    id: 'premium',
    label: 'Premium',
    tagline: 'À venir',
    description:
      'Piste future pour un usage personnel étendu (compte, ' +
      'synchronisation entre appareils, bibliothèque élargie). Rien ' +
      'n’est disponible ni achetable pour le moment, et le gratuit ' +
      'ne perdra aucune fonctionnalité existante.',
  }),
  professional: Object.freeze({
    id: 'professional',
    label: 'Professionnel',
    tagline: 'À venir',
    description:
      'Piste future pour les enseignants, formateurs et praticiens ' +
      '(groupes, licences d’organisation, espace dédié). Rien n’est ' +
      'disponible ni achetable pour le moment ; ce ne sera ni une ' +
      'certification ni un outil de diagnostic.',
  }),
});

/** Ordre croissant des niveaux (un niveau supérieur inclut les inférieurs). */
export const TIER_ORDER = Object.freeze(['free', 'premium', 'professional']);

/* ---------- Registre des fonctionnalités ----------
   status 'available' = utilisable aujourd'hui (donc forcément free) ;
   status 'planned'   = piste future, jamais présentée comme achetable. */

const feature = (id, label, tier, status, description) =>
  Object.freeze({ id, label, tier, status, description });

export const FEATURES = Object.freeze([
  // --- Existant : gratuit et disponible, sans exception ---
  feature('evaluations', 'Évaluations approfondies (courte, standard, approfondie)', 'free', 'available',
    'Passations complètes avec entraînement non noté, pauses et rapport, en modes enfant et adulte.'),
  feature('tests-familles-parcours', 'Tests par famille et parcours', 'free', 'available',
    'Raisonnement, numérique, verbal, mémoire, vitesse et spatial, par famille ou en parcours guidé.'),
  feature('difficulte-adaptative', 'Modes Standard, Adaptatif et Expert', 'free', 'available',
    'Banque intelligente anti-répétition et difficulté ajustée au fil de la passation.'),
  feature('entrainement', 'Entraînement cognitif', 'free', 'available',
    'Exercices quotidiens, défis, séries et niveaux, strictement séparés des évaluations.'),
  feature('profil-cognitif', 'Profil cognitif et analyse cognitive', 'free', 'available',
    'Graphiques par domaine, régularité, forces relatives à soi et classification d’erreurs — sans diagnostic ni faux QI.'),
  feature('suivi-longitudinal', 'Suivi longitudinal et comparaison de sessions', 'free', 'available',
    'Historique, filtres, comparaison de deux sessions avec avertissements de comparabilité.'),
  feature('mode-examinateur', 'Mode examinateur', 'free', 'available',
    'Sessions sous pseudonyme, observations et exports JSON/CSV, entièrement locaux.'),
  feature('editeur-exercices', 'Éditeur d’exercices', 'free', 'available',
    'Création et modification d’exercices personnalisés sur l’appareil.'),
  feature('matrices-figures', 'Matrices et figures', 'free', 'available',
    'Matrices 3×3, rotations, cubes et figures SVG générées localement.'),
  feature('statistiques-items', 'Statistiques d’items', 'free', 'available',
    'Difficulté observée, temps, abandons, distribution des réponses, discrimination et signalements par exercice.'),
  feature('rapport-pdf', 'Rapport PDF', 'free', 'available',
    'Rapport A4 généré sur l’appareil, sans bibliothèque externe ni envoi de données.'),
  feature('export-pilote', 'Export anonymisé pour étude pilote', 'free', 'available',
    'Export JSON/CSV sans donnée personnelle, uniquement après consentement explicite.'),
  feature('normes-importees', 'Architecture de normes psychométriques', 'free', 'available',
    'Import validé de tables de normes ; sans normes calibrées, aucun score standardisé ni percentile n’est affiché.'),
  feature('accessibilite', 'Accessibilité et personnalisation', 'free', 'available',
    'Thème sombre/clair/auto, contraste, taille de texte, consignes simplifiées.'),
  feature('sauvegarde-locale', 'Sauvegarde et restauration locales', 'free', 'available',
    'Export complet versionné, restauration validée et effacement de toutes les données de l’appareil.'),
  feature('pwa-hors-ligne', 'PWA hors ligne', 'free', 'available',
    'Installation sur l’écran d’accueil et fonctionnement sans connexion après le premier chargement.'),

  // --- Pistes futures : à venir, rien d'achetable ---
  feature('comptes-utilisateurs', 'Comptes utilisateurs', 'premium', 'planned',
    'Un compte optionnel pour retrouver ses données sur plusieurs appareils. Le mode sans compte resterait disponible.'),
  feature('synchronisation-cloud', 'Synchronisation cloud', 'premium', 'planned',
    'Synchronisation chiffrée de l’historique et des réglages entre appareils, sur consentement explicite.'),
  feature('multi-profils', 'Plusieurs profils sur un même compte', 'premium', 'planned',
    'Profils séparés (par exemple parent et enfants) avec historiques distincts.'),
  feature('bibliotheque-tests', 'Bibliothèque de tests étendue', 'premium', 'planned',
    'Collections thématiques supplémentaires téléchargeables pour un usage hors ligne.'),
  feature('nouvelles-batteries', 'Nouvelles batteries d’exercices', 'premium', 'planned',
    'Nouvelles familles d’exercices et variantes, sans retirer celles du gratuit.'),
  feature('rapports-avances', 'Rapports avancés', 'premium', 'planned',
    'Rapports enrichis (tendances longues, exports détaillés) au-delà du rapport PDF actuel, qui resterait gratuit.'),
  feature('espace-professionnel', 'Espace professionnel', 'professional', 'planned',
    'Espace dédié aux enseignants, formateurs et praticiens pour préparer et suivre des passations.'),
  feature('groupes-classes', 'Groupes et classes', 'professional', 'planned',
    'Gestion de groupes de participants sous pseudonymes, avec résultats agrégés.'),
  feature('multi-utilisateurs-equipe', 'Plusieurs utilisateurs d’équipe', 'professional', 'planned',
    'Accès partagé d’une équipe (école, cabinet, association) avec rôles distincts.'),
  feature('licences-organisation', 'Licences d’organisation', 'professional', 'planned',
    'Licences pour établissements, sans transformer NOETIQ en outil de diagnostic ni de certification.'),
]);

/** Vue indexée du registre : id -> { tier, status }. */
export const featureFlags = Object.freeze(Object.fromEntries(
  FEATURES.map((f) => [f.id, Object.freeze({ tier: f.tier, status: f.status })]),
));

export function featureById(id) {
  return FEATURES.find((f) => f.id === id) || null;
}

export function featuresForTier(tier) {
  return FEATURES.filter((f) => f.tier === tier);
}

/**
 * Une fonctionnalité est-elle utilisable au niveau donné ?
 * - inconnue : non ;
 * - 'planned' : jamais (à venir, pas achetable, quel que soit le niveau) ;
 * - 'available' : oui si le niveau couvre son niveau requis — une
 *   fonctionnalité gratuite est donc toujours disponible, y compris
 *   au niveau 'free' (c'est le cas de tout l'existant).
 */
export function isFeatureAvailable(id, tier = 'free') {
  const f = featureById(id);
  if (!f || f.status !== 'available') return false;
  const have = TIER_ORDER.indexOf(tier);
  const need = TIER_ORDER.indexOf(f.tier);
  if (have === -1 || need === -1) return false;
  return have >= need;
}

/** Piste future (« à venir ») plutôt que fonctionnalité utilisable ? */
export function isFeaturePlanned(id) {
  const f = featureById(id);
  return Boolean(f) && f.status === 'planned';
}

/* ---------- Interfaces / adaptateurs ----------
   Contrats documentés pour les futures étapes. Aujourd'hui, seul
   StorageAdapter a une implémentation réelle (locale) ; les autres
   fournisseurs sont des stubs honnêtes.

   @typedef {object} StorageAdapter
   @property {string} kind            'local' aujourd'hui ; 'cloud' demain.
   @property {boolean} available
   @property {(key:string, fallback?:*) => *} load
   @property {(key:string, value:*) => boolean} save
   @property {(key:string) => void} remove
   @property {() => Array} loadHistory
   @property {() => Array} loadTrainingHistory
   @property {() => object} loadQuestionUsage
   @property {() => object} loadProfile

   @typedef {object} AccountProvider
   @property {boolean} available
   @property {() => Promise<object>} getCurrentUser  {available:false, reason} tant que non implémenté
   @property {() => Promise<object>} signIn
   @property {() => Promise<object>} signOut

   @typedef {object} SyncProvider
   @property {boolean} available
   @property {() => Promise<object>} status
   @property {() => Promise<object>} push
   @property {() => Promise<object>} pull

   @typedef {object} LicenseProvider
   @property {boolean} available
   @property {() => Promise<object>} getLicense  {available:false, reason, tier:'free'}
   @property {(featureId:string) => boolean} canUse  délègue à isFeatureAvailable
*/

/** Implémentation actuelle : stockage local de l'appareil (storage.js). */
export function createLocalStorageAdapter() {
  return {
    kind: 'local',
    available: true,
    persistent: storageAvailable(),
    load, save, remove,
    loadHistory, loadTrainingHistory, loadQuestionUsage, loadProfile,
  };
}

const UNAVAILABLE = Object.freeze({ available: false, reason: 'à venir' });
const unavailable = () => Promise.resolve({ ...UNAVAILABLE });

/** Stub honnête : aucun compte n'existe, rien n'est simulé. */
export function createUnavailableAccountProvider() {
  return {
    kind: 'none',
    available: false,
    reason: 'à venir',
    getCurrentUser: unavailable,
    signIn: unavailable,
    signOut: unavailable,
  };
}

/** Stub honnête : aucune synchronisation, les données restent locales. */
export function createUnavailableSyncProvider() {
  return {
    kind: 'none',
    available: false,
    reason: 'à venir',
    status: unavailable,
    push: unavailable,
    pull: unavailable,
  };
}

/**
 * Stub honnête : aucune licence à vérifier. Le niveau effectif est
 * 'free', qui donne accès à toutes les fonctionnalités disponibles ;
 * canUse() reflète le registre, sans verrou supplémentaire.
 */
export function createUnavailableLicenseProvider() {
  return {
    kind: 'none',
    available: false,
    reason: 'à venir',
    getLicense: () => Promise.resolve({ ...UNAVAILABLE, tier: 'free' }),
    canUse: (featureId) => isFeatureAvailable(featureId, 'free'),
  };
}

/**
 * Assemble la plateforme actuelle. `overrides` permet d'injecter de
 * futurs fournisseurs (ou des doubles de test) sans changer les vues :
 * createPlatform({ account: monFournisseur }).
 */
export function createPlatform(overrides = {}) {
  const tier = TIER_ORDER.includes(overrides.tier) ? overrides.tier : 'free';
  return {
    tier,
    tiers: TIERS,
    features: FEATURES,
    storage: overrides.storage || createLocalStorageAdapter(),
    account: overrides.account || createUnavailableAccountProvider(),
    sync: overrides.sync || createUnavailableSyncProvider(),
    license: overrides.license || createUnavailableLicenseProvider(),
    isFeatureAvailable: (id) => isFeatureAvailable(id, tier),
  };
}
