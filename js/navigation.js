// Navigation principale — étape 57 : 5 sections maximum.
// Téléphone : bouton « Menu » dans l'en-tête qui déplie une liste
// VERTICALE, un item par ligne pleine largeur (grandes zones tactiles).
// Desktop : navigation horizontale classique dans l'en-tête, mêmes
// 5 sections. JAMAIS de barre de navigation en bas de l'écran
// (l'ancienne barre basse a été supprimée à la demande du
// propriétaire, qui déteste ce modèle).
//
// Les 5 sections : Accueil, Tests, Défis, Collection, Profil.
// Toutes les autres pages restent accessibles en ≤ 2 clics depuis
// l'une de ces sections : chaque page secondaire a une carte/lien
// nommé sur la page de sa section (1 clic), et les pages de détail
// paramétrées (rapport, laboratoire précis…) sont à 1 clic de plus
// depuis leur page liste. ROUTE_PATHS ci-dessous documente le chemin
// de chaque route et sert de contrôle automatique (tools/verify.mjs
// vérifie : 5 entrées, exactement 1 section active par route, et la
// présence du lien nommé sur la page de section).
import { icon } from './ui.js';

export const NAV_ITEMS = [
  {
    route: '#/', label: 'Accueil', icon: 'home',
    match: (r) => r === '#/' || r === '#' || r === '',
  },
  {
    route: '#/tests', label: 'Tests', icon: 'tests',
    match: (r) => r.startsWith('#/tests') || r.startsWith('#/test/')
      || r.startsWith('#/passation') || r.startsWith('#/non-verbal')
      || r.startsWith('#/double-tache') || r.startsWith('#/memoire-attention')
      || r.startsWith('#/formes') || r.startsWith('#/matrices')
      || r.startsWith('#/importer') || r.startsWith('#/evaluations-cognitives'),
  },
  {
    route: '#/defis', label: 'Défis', icon: 'target',
    match: (r) => r.startsWith('#/defis') || r.startsWith('#/entrainement')
      || r.startsWith('#/laboratoire-auditif')
      || r.startsWith('#/laboratoire'),
  },
  {
    route: '#/collection', label: 'Collection', icon: 'star',
    match: (r) => r.startsWith('#/collection') || r.startsWith('#/scientifique'),
  },
  {
    route: '#/profil', label: 'Profil', icon: 'user',
    match: (r) => r.startsWith('#/profil') || r.startsWith('#/resultats')
      || r.startsWith('#/rapport') || r.startsWith('#/comparer/')
      || r.startsWith('#/comparaison-instruments') || r.startsWith('#/analyse')
      || r.startsWith('#/suivi') || r.startsWith('#/comportement')
      || r.startsWith('#/compte') || r.startsWith('#/parametres')
      || r.startsWith('#/confidentialite') || r.startsWith('#/donnees')
      || r.startsWith('#/apropos') || r.startsWith('#/editeur')
      || r.startsWith('#/statistiques') || r.startsWith('#/examinateur')
      || r.startsWith('#/premium'),
  },
];

/* Chemin d'accès de chaque route depuis les 5 sections.
   - `via` : page de section portant le lien nommé (1 clic depuis
     cette page, 2 clics menu compris) ;
   - `detail: true` : page paramétrée atteinte depuis sa page liste
     (2 clics depuis la page de section) ; `route` donne un exemple.
   Le contrôle verify lit les sources des pages de section et exige
   le href correspondant (sauf détails paramétrés). */
export const ROUTE_PATHS = [
  { route: '#/', section: 'Accueil', via: 'Menu → Accueil' },
  { route: '#/tests', section: 'Tests', via: 'Menu → Tests' },
  { route: '#/defis', section: 'Défis', via: 'Menu → Défis' },
  { route: '#/collection', section: 'Collection', via: 'Menu → Collection' },
  { route: '#/profil', section: 'Profil', via: 'Menu → Profil' },
  // Tests → …
  { route: '#/test/exemple', section: 'Tests', via: 'Tests → carte du test', detail: true },
  { route: '#/passation', section: 'Tests', via: 'Tests → Passation complète' },
  { route: '#/tests-authentiques', section: 'Tests', via: 'Tests → Tests authentiques' },
  { route: '#/importer', section: 'Tests', via: 'Tests → Importer un questionnaire' },
  { route: '#/importer/exemple', section: 'Tests', via: 'Tests authentiques → questionnaire importé', detail: true },
  { route: '#/non-verbal', section: 'Tests', via: 'Tests → Raisonnement non verbal' },
  { route: '#/memoire-attention', section: 'Tests', via: 'Tests → Mémoire & attention' },
  { route: '#/formes', section: 'Tests', via: 'Tests → Formes parallèles' },
  { route: '#/matrices', section: 'Tests', via: 'Tests → Atelier matrices' },
  { route: '#/double-tache', section: 'Tests', via: 'Tests → Double tâche' },
  { route: '#/double-tache/rapport/exemple', section: 'Tests', via: 'Double tâche / rapport', detail: true },
  { route: '#/evaluations-cognitives', section: 'Tests', via: 'Tests → Évaluations cognitives (banque de tests)' },
  // Défis → …
  { route: '#/entrainement', section: 'Défis', via: 'Défis → Entraînement (quotidien, hebdomadaire, progressifs)' },
  { route: '#/laboratoire', section: 'Défis', via: 'Défis → Laboratoire cognitif (défis spéciaux)' },
  { route: '#/laboratoire/exemple', section: 'Défis', via: 'Laboratoire → laboratoire précis', detail: true },
  { route: '#/laboratoire-auditif', section: 'Défis', via: 'Défis → Laboratoire auditif' },
  { route: '#/laboratoire-auditif/entrainement', section: 'Défis', via: 'Laboratoire auditif → Entraînement', detail: true },
  { route: '#/laboratoire-auditif/evaluation', section: 'Défis', via: 'Laboratoire auditif → Évaluation', detail: true },
  // Collection → …
  { route: '#/scientifique', section: 'Collection', via: 'Collection → Tableau de bord scientifique' },
  // Profil → …
  { route: '#/resultats', section: 'Profil', via: 'Profil → Résultats et historique' },
  { route: '#/rapport/exemple', section: 'Profil', via: 'Résultats → Ouvrir le rapport', detail: true },
  { route: '#/rapport-expert/exemple', section: 'Profil', via: 'Résultats → Rapport expert (ou Rapport → Rapport expert)', detail: true },
  { route: '#/comparer/a/b', section: 'Profil', via: 'Résultats → Comparer les 2 évaluations cochées', detail: true },
  { route: '#/analyse', section: 'Profil', via: 'Profil → Analyse cognitive' },
  { route: '#/profil-cognitif', section: 'Profil', via: 'Profil → Profil cognitif' },
  { route: '#/suivi', section: 'Profil', via: 'Profil → Suivi & comparaison' },
  { route: '#/comportement', section: 'Profil', via: 'Profil → Analyse comportementale' },
  { route: '#/comportement/exemple', section: 'Profil', via: 'Analyse comportementale → session', detail: true },
  { route: '#/comparaison-instruments', section: 'Profil', via: 'Profil → Comparaison entre instruments' },
  { route: '#/compte', section: 'Profil', via: 'Profil → Compte & synchronisation (adulte)' },
  { route: '#/parametres', section: 'Profil', via: 'Profil → Paramètres' },
  { route: '#/confidentialite', section: 'Profil', via: 'Profil → Confidentialité' },
  { route: '#/donnees', section: 'Profil', via: 'Profil → Gestion des données' },
  { route: '#/apropos', section: 'Profil', via: 'Profil → À propos de NOETIQ' },
  { route: '#/editeur', section: 'Profil', via: 'Profil → Éditeur d’exercices' },
  { route: '#/statistiques', section: 'Profil', via: 'Profil → Statistiques des exercices' },
  { route: '#/examinateur', section: 'Profil', via: 'Profil → Examinateur' },
  { route: '#/premium', section: 'Profil', via: 'Profil → Gratuit & Premium' },
];

let menuOpen = false;

/* Nom accessible du bouton toujours synchronisé avec l'état réel
   (correction QA : après fermeture par un lien ou Échap, le bouton
   gardait « Fermer le menu » alors que le menu était fermé). */
function syncMenuToggle() {
  const panel = document.getElementById('vertical-menu');
  const toggle = document.getElementById('menu-toggle');
  if (panel) panel.hidden = !menuOpen;
  if (toggle) {
    toggle.setAttribute('aria-expanded', String(menuOpen));
    toggle.setAttribute('aria-label',
      menuOpen ? 'Fermer le menu' : 'Ouvrir le menu');
  }
}

export function closeMenu() {
  menuOpen = false;
  syncMenuToggle();
}

export function renderNavigation(currentRoute) {
  const top = document.getElementById('topnav');
  const panel = document.getElementById('vertical-menu');
  const toggle = document.getElementById('menu-toggle');
  // Lien profond (#/entrainement?section=…) : le surlignage se fait
  // sur la route de base, sans le paramètre de section.
  const route = String(currentRoute || '').split('?')[0];

  if (top) {
    top.innerHTML = NAV_ITEMS.map((item) =>
      `<a href="${item.route}" class="${item.match(route) ? 'active' : ''}"${item.match(route) ? ' aria-current="page"' : ''}>${item.label}</a>`).join('');
  }
  if (panel) {
    panel.innerHTML = NAV_ITEMS.map((item) =>
      `<a href="${item.route}" class="vertical-menu-item ${item.match(route) ? 'active' : ''}"${item.match(route) ? ' aria-current="page"' : ''}>${icon(item.icon, 22)}<span>${item.label}</span><span class="vertical-menu-arrow" aria-hidden="true">›</span></a>`).join('');
    panel.querySelectorAll('a').forEach((a) => a.addEventListener('click', closeMenu));
  }
  if (toggle && !toggle.dataset.bound) {
    toggle.dataset.bound = '1';
    toggle.addEventListener('click', () => {
      menuOpen = !menuOpen;
      syncMenuToggle();
    });
    // Échap ferme le menu et rend le focus au bouton (clavier).
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) {
        closeMenu();
        toggle.focus();
      }
    });
  }
  syncMenuToggle();
}
