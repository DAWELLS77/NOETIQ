// Navigation principale (haute sur desktop, basse sur téléphone).
import { icon } from './ui.js';

export const NAV_ITEMS = [
  { route: '#/', label: 'Accueil', icon: 'home', match: (r) => r === '#/' || r === '' },
  { route: '#/tests', label: 'Tests', icon: 'tests', match: (r) => r.startsWith('#/tests') || r.startsWith('#/test/') },
  { route: '#/resultats', label: 'Résultats', icon: 'chart', match: (r) => r.startsWith('#/resultats') || r.startsWith('#/rapport') || r.startsWith('#/comparer') },
  { route: '#/profil', label: 'Profil', icon: 'user', match: (r) => r.startsWith('#/profil') },
  { route: '#/apropos', label: 'À propos', icon: 'info', match: (r) => r.startsWith('#/apropos') },
];

export function renderNavigation(currentRoute) {
  const top = document.getElementById('topnav');
  const bottom = document.getElementById('bottomnav');
  if (top) {
    top.innerHTML = NAV_ITEMS.map((item) =>
      `<a href="${item.route}" class="${item.match(currentRoute) ? 'active' : ''}">${item.label}</a>`).join('');
  }
  if (bottom) {
    bottom.innerHTML = NAV_ITEMS.map((item) =>
      `<a href="${item.route}" class="${item.match(currentRoute) ? 'active' : ''}">${icon(item.icon)}<span>${item.label}</span></a>`).join('');
  }
}
