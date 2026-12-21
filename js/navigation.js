// Navigation principale.
// Téléphone : bouton « Menu » dans l'en-tête qui déplie une liste
// VERTICALE, un item par ligne pleine largeur (grandes zones tactiles).
// Desktop : navigation horizontale classique dans l'en-tête.
// (L'ancienne barre de navigation basse a été supprimée à la demande
// de l'utilisateur.)
import { icon } from './ui.js';

// Menu principal plafonné à 7 entrées. Les pages secondaires n'ont pas
// d'entrée propre : on y accède par des liens nommés depuis la page
// principale de leur famille (voir views.js), et match() surligne
// l'entrée parente correspondante :
// - Tests : passation, laboratoire, non verbal, double tâche,
//   mémoire & attention, formes parallèles, atelier matrices ;
// - Résultats : rapport, rapport expert, comparer, analyse cognitive,
//   profil cognitif, suivi, comportement ;
// - Profil : compte ; Paramètres : confidentialité, données ;
// - À propos : éditeur, statistiques, examinateur, premium.
export const NAV_ITEMS = [
  { route: '#/', label: 'Accueil', icon: 'home', match: (r) => r === '#/' || r === '#' || r === '' },
  { route: '#/tests', label: 'Tests', icon: 'tests', match: (r) => r.startsWith('#/tests') || r.startsWith('#/test/') || r.startsWith('#/passation') || r.startsWith('#/laboratoire') || r.startsWith('#/non-verbal') || r.startsWith('#/double-tache') || r.startsWith('#/memoire-attention') || r.startsWith('#/formes') || r.startsWith('#/matrices') },
  { route: '#/resultats', label: 'Résultats', icon: 'chart', match: (r) => r.startsWith('#/resultats') || r.startsWith('#/rapport/') || r.startsWith('#/rapport-expert/') || r.startsWith('#/comparer/') || r.startsWith('#/analyse') || r.startsWith('#/profil-cognitif') || r.startsWith('#/suivi') || r.startsWith('#/comportement') },
  { route: '#/entrainement', label: 'Entraînement', icon: 'play', match: (r) => r.startsWith('#/entrainement') },
  { route: '#/profil', label: 'Profil', icon: 'user', match: (r) => r === '#/profil' || r === '#/compte' },
  { route: '#/parametres', label: 'Paramètres', icon: 'info', match: (r) => r.startsWith('#/parametres') || r.startsWith('#/confidentialite') || r.startsWith('#/donnees') },
  { route: '#/apropos', label: 'À propos', icon: 'info', match: (r) => r.startsWith('#/apropos') || r.startsWith('#/editeur') || r.startsWith('#/statistiques') || r.startsWith('#/examinateur') || r.startsWith('#/premium') || r.startsWith('#/evaluations-cognitives') || r.startsWith('#/scientifique') },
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

  if (top) {
    top.innerHTML = NAV_ITEMS.map((item) =>
      `<a href="${item.route}" class="${item.match(currentRoute) ? 'active' : ''}"${item.match(currentRoute) ? ' aria-current="page"' : ''}>${item.label}</a>`).join('');
  }
  if (panel) {
    panel.innerHTML = NAV_ITEMS.map((item) =>
      `<a href="${item.route}" class="vertical-menu-item ${item.match(currentRoute) ? 'active' : ''}"${item.match(currentRoute) ? ' aria-current="page"' : ''}>${icon(item.icon, 22)}<span>${item.label}</span><span class="vertical-menu-arrow" aria-hidden="true">›</span></a>`).join('');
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
