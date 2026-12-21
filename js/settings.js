// Étape 21 — Accessibilité et personnalisation.
//
// Source de vérité : clé localStorage 'settings' (préfixée par
// js/storage.js). Compatibilité ascendante : les anciens réglages
// vivaient dans le profil (textSize, reducedMotion, showTimer) ;
// loadSettings() les reprend si la clé 'settings' est absente, et
// saveSettings() resynchronise ces trois champs du profil pour que
// tout code historique continue de fonctionner.
//
// CRITIQUE (comparabilité) : accessibilitySnapshot() fige les réglages
// susceptibles d'influencer une passation. Le moteur de test l'écrit
// dans chaque entrée d'historique sous le champ `accessibility` :
//   { theme:'auto'|'light'|'dark', resolvedTheme:'light'|'dark',
//     textSize:'small'|'normal'|'large'|'xlarge',
//     highContrast:boolean, simpleLanguage:boolean,
//     reducedMotion:boolean,            // choix manuel
//     systemReducedMotion:boolean,      // prefers-reduced-motion
//     effectiveReducedMotion:boolean,   // manuel OU système
//     showTimer:boolean, restBreakSec:number,
//     layoutVersion:string,             // étape 45, absent avant = inconnu
//     resumedWithDifferentSettings?:boolean }
// accessibilityDifferences(a,b) compare les valeurs EFFECTIVES
// (thème résolu, animations effectives) : « auto » résolu en clair
// et « clair » forcé sont les mêmes conditions de passation.

import { load, save, loadProfile, saveProfile } from './storage.js';
// Étape 45 : version d'ergonomie des épreuves (dispositions, zones
// tactiles, taille des figures). ergonomics.js est pur (aucun import),
// donc aucun cycle possible avec ce module.
import { LAYOUT_VERSION } from './ergonomics.js';

export const SETTINGS_KEY = 'settings';

export const THEMES = ['auto', 'light', 'dark'];
export const TEXT_SIZES = ['small', 'normal', 'large', 'xlarge'];
export const TEXT_SIZE_PX = {
  small: '14.5px', normal: '16px', large: '18.5px', xlarge: '21px',
};

export const DEFAULT_SETTINGS = {
  // Étape 57 : sombre premium par défaut pour les NOUVEAUX réglages.
  // Un choix déjà enregistré (clair ou automatique) est toujours
  // respecté : normalizeSettings ne remplace que l'absent/invalide.
  theme: 'dark', // dark (défaut) | light | auto (prefers-color-scheme)
  textSize: 'normal',
  highContrast: false,
  simpleLanguage: false, // consignes/intro/aides en langage simple
  reducedMotion: false, // en plus de prefers-reduced-motion (système)
  showTimer: true,
  // Étape 40 : durée de repos proposée entre domaines (secondes,
  // 0 = pas de minuteur de repos ; la pause reste toujours facultative).
  restBreakSec: 0,
  // Étapes 38-39 : enregistrement local des temps/changements de réponse
  // et du journal technique de session. Désactivable (page Paramètres) ;
  // désactivé, l'entrée d'historique porte « non enregistré ».
  recordBehavior: true,
};

export const REST_BREAK_OPTIONS = [0, 30, 60, 120, 300];

export function normalizeSettings(raw, legacyProfile = null) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const legacy = legacyProfile && typeof legacyProfile === 'object' ? legacyProfile : {};
  const pick = (key) => (src[key] !== undefined ? src[key] : legacy[key]);
  return {
    theme: THEMES.includes(src.theme) ? src.theme : DEFAULT_SETTINGS.theme,
    textSize: TEXT_SIZES.includes(pick('textSize'))
      ? pick('textSize') : DEFAULT_SETTINGS.textSize,
    highContrast: src.highContrast === true,
    simpleLanguage: src.simpleLanguage === true,
    reducedMotion: pick('reducedMotion') === true,
    showTimer: pick('showTimer') !== false,
    restBreakSec: REST_BREAK_OPTIONS.includes(Number(src.restBreakSec))
      ? Number(src.restBreakSec) : DEFAULT_SETTINGS.restBreakSec,
    recordBehavior: src.recordBehavior !== false,
  };
}

export function loadSettings() {
  return normalizeSettings(load(SETTINGS_KEY, null), loadProfile());
}

export function saveSettings(settings) {
  const clean = normalizeSettings(settings);
  const ok = save(SETTINGS_KEY, clean);
  // Resynchronisation des champs historiques du profil.
  const profile = loadProfile();
  profile.textSize = clean.textSize;
  profile.reducedMotion = clean.reducedMotion;
  profile.showTimer = clean.showTimer;
  saveProfile(profile);
  return ok;
}

export function updateSettings(patch) {
  const next = normalizeSettings({ ...loadSettings(), ...(patch || {}) });
  saveSettings(next);
  return next;
}

/* ---------- Préférences système ---------- */

function mediaMatches(query) {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches : false;
  } catch {
    return false;
  }
}

export function systemPrefersDark() {
  return mediaMatches('(prefers-color-scheme: dark)');
}

export function systemPrefersReducedMotion() {
  return mediaMatches('(prefers-reduced-motion: reduce)');
}

export function resolveTheme(theme, prefersDark = systemPrefersDark()) {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return prefersDark ? 'dark' : 'light';
}

/* ---------- Application au DOM ---------- */

// Applique les réglages : attribut data-theme sur <html> (les variables
// CSS font le reste, y compris SVG via sélecteurs d'attributs),
// taille de texte, classes contraste/langage simple/animations.
// Ne touche pas au mode enfant (géré par app.js).
export function applySettings(settings = loadSettings()) {
  const clean = normalizeSettings(settings);
  const resolved = resolveTheme(clean.theme);
  if (typeof document === 'undefined') return { ...clean, resolvedTheme: resolved };
  const root = document.documentElement;
  root.dataset.theme = resolved;
  root.dataset.themePref = clean.theme;
  root.style.setProperty('--font-size', TEXT_SIZE_PX[clean.textSize]);
  root.style.colorScheme = resolved;
  const body = document.body;
  if (body) {
    body.classList.toggle('high-contrast', clean.highContrast);
    body.classList.toggle('simple-language', clean.simpleLanguage);
    body.classList.toggle('reduced-motion',
      clean.reducedMotion || systemPrefersReducedMotion());
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', resolved === 'dark' ? '#070d18' : '#10243e');
  return { ...clean, resolvedTheme: resolved };
}

/* ---------- Instantané de comparabilité ---------- */

export function accessibilitySnapshot(settings = loadSettings(), system = {}) {
  const clean = normalizeSettings(settings);
  const prefersDark = system.prefersDark !== undefined
    ? Boolean(system.prefersDark) : systemPrefersDark();
  const systemReduced = system.prefersReducedMotion !== undefined
    ? Boolean(system.prefersReducedMotion) : systemPrefersReducedMotion();
  return {
    theme: clean.theme,
    resolvedTheme: resolveTheme(clean.theme, prefersDark),
    textSize: clean.textSize,
    highContrast: clean.highContrast,
    simpleLanguage: clean.simpleLanguage,
    reducedMotion: clean.reducedMotion,
    systemReducedMotion: systemReduced,
    effectiveReducedMotion: clean.reducedMotion || systemReduced,
    showTimer: clean.showTimer,
    // Étape 40 : le repos entre domaines fait partie des conditions de
    // passation (comparabilité). Absent des anciens instantanés = inconnu.
    restBreakSec: clean.restBreakSec,
    // Étape 45 : version d'ergonomie des épreuves (dispositions par
    // type de question, zones tactiles ≥ 52 px, figures agrandies,
    // aucune animation en chronométré). Fait partie des conditions de
    // passation. Absent des anciens instantanés = inconnu (jamais
    // inventé : accessibilityDifferences ignore le champ absent).
    layoutVersion: LAYOUT_VERSION,
  };
}

export const ACCESSIBILITY_LABELS = {
  resolvedTheme: 'thème (clair/sombre)',
  textSize: 'taille du texte',
  highContrast: 'contraste élevé',
  simpleLanguage: 'consignes simplifiées',
  effectiveReducedMotion: 'animations réduites',
  showTimer: 'affichage du chronomètre',
  restBreakSec: 'durée de repos entre domaines',
  layoutVersion: 'version d’ergonomie des épreuves',
};

const COMPARED_FIELDS = Object.keys(ACCESSIBILITY_LABELS);

// Valeur effective d'un champ, tolérante aux anciens instantanés
// partiels (champ absent = undefined = inconnu, jamais inventé).
function effectiveValue(snapshot, field) {
  if (!snapshot || typeof snapshot !== 'object') return undefined;
  if (field === 'resolvedTheme') {
    if (snapshot.resolvedTheme === 'dark' || snapshot.resolvedTheme === 'light') {
      return snapshot.resolvedTheme;
    }
    if (snapshot.theme === 'dark' || snapshot.theme === 'light') return snapshot.theme;
    return undefined;
  }
  if (field === 'effectiveReducedMotion') {
    if (typeof snapshot.effectiveReducedMotion === 'boolean') {
      return snapshot.effectiveReducedMotion;
    }
    if (typeof snapshot.reducedMotion === 'boolean' ||
        typeof snapshot.systemReducedMotion === 'boolean') {
      return snapshot.reducedMotion === true || snapshot.systemReducedMotion === true;
    }
    return undefined;
  }
  return snapshot[field];
}

/**
 * Différences de réglages d'accessibilité entre deux instantanés.
 * Renvoie { known:boolean, differences:[libellés FR] }.
 * known=false si un des deux instantanés est absent (ancienne entrée
 * d'avant l'étape 21) : on signale l'inconnu, on n'invente rien.
 */
export function accessibilityDifferences(a, b) {
  const aKnown = Boolean(a && typeof a === 'object');
  const bKnown = Boolean(b && typeof b === 'object');
  if (!aKnown && !bKnown) return { known: true, differences: [] };
  if (!aKnown || !bKnown) return { known: false, differences: [] };
  const differences = [];
  for (const field of COMPARED_FIELDS) {
    const va = effectiveValue(a, field);
    const vb = effectiveValue(b, field);
    if (va === undefined || vb === undefined) continue;
    if (va !== vb) differences.push(ACCESSIBILITY_LABELS[field]);
  }
  if (a.resumedWithDifferentSettings || b.resumedWithDifferentSettings) {
    differences.push('réglages modifiés entre le début et la reprise d’une session');
  }
  return { known: true, differences };
}

const TEXT_SIZE_LABELS = {
  small: 'petite', normal: 'normale', large: 'grande', xlarge: 'très grande',
};
const THEME_LABELS = { auto: 'automatique', light: 'clair', dark: 'sombre' };

/** Résumé lisible (rapport) d'un instantané, ou null si absent. */
export function accessibilitySummary(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null;
  const parts = [];
  const resolved = effectiveValue(snapshot, 'resolvedTheme');
  if (resolved) {
    parts.push(`thème ${resolved === 'dark' ? 'sombre' : 'clair'}` +
      (snapshot.theme === 'auto' ? ' (automatique)' : ''));
  } else if (THEME_LABELS[snapshot.theme]) {
    parts.push(`thème ${THEME_LABELS[snapshot.theme]}`);
  }
  if (TEXT_SIZE_LABELS[snapshot.textSize]) {
    parts.push(`texte ${TEXT_SIZE_LABELS[snapshot.textSize]}`);
  }
  if (snapshot.highContrast) parts.push('contraste élevé');
  if (snapshot.simpleLanguage) parts.push('consignes simplifiées');
  if (effectiveValue(snapshot, 'effectiveReducedMotion')) parts.push('animations réduites');
  if (snapshot.showTimer === false) parts.push('chronomètre masqué');
  if (typeof snapshot.restBreakSec === 'number' && snapshot.restBreakSec > 0) {
    parts.push(`repos entre domaines ${snapshot.restBreakSec} s`);
  }
  if (typeof snapshot.layoutVersion === 'string' && snapshot.layoutVersion) {
    parts.push(`ergonomie des épreuves ${snapshot.layoutVersion}`);
  }
  if (snapshot.resumedWithDifferentSettings) {
    parts.push('réglages modifiés à la reprise de la session');
  }
  return parts.length ? parts.join(' · ') : 'réglages par défaut';
}

/**
 * Raccourcis clavier documentés (page Paramètres + consignes).
 * Étape 45 : vérifiés dans le code — bindKeyboard() de
 * js/test-engine.js (1 à 9 et flèches, ignorés pendant la saisie de
 * texte et avec Ctrl/Meta/Alt), Entrée dans le champ de réponse
 * (bindEvents de test-engine.js), Échap dans js/navigation.js.
 * Aucun raccourci non implémenté n'est annoncé ici.
 */
export const KEYBOARD_SHORTCUTS = [
  { keys: 'Tab / Maj+Tab', action: 'Passer d’un élément interactif au suivant / précédent' },
  { keys: 'Entrée ou Espace', action: 'Activer le bouton ou le lien sélectionné' },
  { keys: '1 à 9', action: 'Pendant un test : choisir la réponse correspondante (A = 1, B = 2…), hors saisie de texte' },
  { keys: '← / →', action: 'Pendant un test : question précédente / suivante (si autorisé), hors saisie de texte' },
  { keys: 'Entrée (dans le champ de réponse)', action: 'Valider en entraînement, ou passer à la question suivante / terminer le test' },
  { keys: 'Échap', action: 'Fermer le menu' },
];
