// Étape 45 — Ergonomie des épreuves : dispositions d'affichage.
//
// Module PUR : aucun import, aucun accès DOM/localStorage. Il peut donc
// être importé par js/settings.js (instantané de comparabilité) sans
// créer de cycle, et testé sous Node.
//
// Principe : chaque question reçoit UNE disposition d'affichage selon
// la nature de la tâche. Le coordinateur pose la classe
// layoutClass(q) (« layout-<id> ») sur la section de la question
// (ex. <section class="card layout-matrices">) ; css/style.css fait
// le reste (figures plus grandes mais contenues, zones tactiles
// ≥ 52 px, stimulus centré, aucune animation en chronométré).
//
// IMPORTANT (comparabilité) : changer de disposition change les
// conditions de passation (taille des figures, zones tactiles).
// LAYOUT_VERSION est donc figée dans l'instantané d'accessibilité de
// chaque session (js/settings.js) : deux sessions de versions
// d'ergonomie différentes ne sont pas strictement comparables, et
// ERGONOMY_CHANGES documente ce qui a changé pour l'utilisateur.

export const LAYOUT_VERSION = 'ergonomie-v2-2026-12-20';

export const QUESTION_LAYOUTS = Object.freeze([
  Object.freeze({
    id: 'textuelle',
    name: 'Textuelle',
    description: 'Énoncé et réponses en texte : colonne de lecture '
      + 'limitée en largeur, interligne renforcé, choix pleine largeur '
      + 'faciles à toucher.',
  }),
  Object.freeze({
    id: 'matrices',
    name: 'Matrices',
    description: 'Matrice ou grille 3×3 : figure du stimulus agrandie '
      + 'et centrée, réponses figurées en grille, jamais de débordement '
      + 'horizontal sur téléphone.',
  }),
  Object.freeze({
    id: 'spatiale',
    name: 'Spatiale',
    description: 'Rotation, pliage et relations spatiales : grande '
      + 'figure centrée, réponses figurées spacieuses pour comparer '
      + 'les orientations sans zoomer.',
  }),
  Object.freeze({
    id: 'memoire',
    name: 'Mémoire',
    description: 'Phase de mémorisation puis rappel : stimulus très '
      + 'lisible et centré, grille de positions à grandes cases '
      + 'tactiles, champ de rappel bien visible.',
  }),
  Object.freeze({
    id: 'chronometree',
    name: 'Chronométrée',
    description: 'Vitesse de traitement ou temps très court : aucune '
      + 'animation ni transition (rien ne bouge pendant la mesure), '
      + 'stimulus et choix immédiatement stables et touchables.',
  }),
]);

// Changements de conditions de passation introduits par cette version
// d'ergonomie, à signaler aux utilisateurs (page d'aide / rapport) et
// à prendre en compte pour la comparabilité entre sessions.
export const ERGONOMY_CHANGES = Object.freeze([
  Object.freeze({
    id: 'dispositions-par-type',
    title: 'Une disposition par type d’épreuve',
    description: 'Chaque question s’affiche désormais dans la '
      + 'disposition adaptée à sa tâche (textuelle, matrices, spatiale, '
      + 'mémoire ou chronométrée) au lieu d’une présentation unique.',
    comparability: 'Les conditions visuelles diffèrent des sessions '
      + 'antérieures : la version d’ergonomie est enregistrée avec '
      + 'chaque session pour le signaler.',
  }),
  Object.freeze({
    id: 'zones-tactiles',
    title: 'Zones tactiles agrandies',
    description: 'Les réponses touchables font au moins 52 px de haut '
      + '(cases de positions de mémoire comprises), pour limiter les '
      + 'erreurs de doigt sur téléphone.',
    comparability: 'Moins d’erreurs de manipulation possibles : un '
      + 'léger effet sur les temps et les erreurs ne peut pas être exclu.',
  }),
  Object.freeze({
    id: 'figures-plus-grandes',
    title: 'Figures plus grandes, toujours contenues',
    description: 'Les figures de matrices et d’épreuves spatiales sont '
      + 'affichées plus grandes et centrées, sans jamais dépasser la '
      + 'largeur de l’écran (téléphone, tablette ou ordinateur).',
    comparability: 'Une figure plus lisible peut faciliter la tâche '
      + 'visuelle par rapport aux anciennes sessions.',
  }),
  Object.freeze({
    id: 'sans-animation-chronometre',
    title: 'Aucune animation pendant les épreuves chronométrées',
    description: 'En disposition chronométrée, animations et '
      + 'transitions sont supprimées : l’écran est stable dès '
      + 'l’apparition de la question (le focus clavier reste visible).',
    comparability: 'Le temps mesuré ne contient plus d’attente '
      + 'd’animation : les temps de vitesse peuvent baisser légèrement.',
  }),
  Object.freeze({
    id: 'lisibilite-consignes',
    title: 'Consignes et progression plus lisibles',
    description: 'Interligne renforcé pour les énoncés, stimulus de '
      + 'mémoire centré et agrandi, barre de progression et '
      + 'chronomètre plus lisibles, focus clavier renforcé.',
    comparability: 'Amélioration de lisibilité générale, sans '
      + 'changement du contenu ni de la notation des exercices.',
  }),
]);

function normText(value) {
  return typeof value === 'string'
    ? value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    : '';
}

function categoryText(q) {
  return `${normText(q.category)} ${normText(q.subcategory)}`;
}

function isMemoryQuestion(q) {
  return q.family === 'memory'
    || q.showPhase === true
    || (typeof q.stimulusText === 'string' && q.stimulusText !== '')
    || (q.stimulusGrid && typeof q.stimulusGrid === 'object')
    || q.type === 'positions';
}

function isMatrixFigure(fig) {
  if (!fig || typeof fig !== 'object') return false;
  if (fig.kind === 'matrix') return true;
  // Grille 3×3 (rows/cols explicites, ou 9 cellules).
  if (fig.kind === 'grid') {
    const rows = Number(fig.rows);
    const cols = Number(fig.cols);
    if (rows === 3 && cols === 3) return true;
    if (Array.isArray(fig.cells) && fig.cells.length === 9) return true;
  }
  return false;
}

function isMatrixQuestion(q) {
  if (q.type === 'matrix-gen') return true;
  if (isMatrixFigure(q.figure)) return true;
  const cat = categoryText(q);
  return cat.includes('matrice') || cat.includes('matrix');
}

function isSpatialQuestion(q) {
  if (q.domain === 'spatial') return true;
  if (q.figure && q.figure.kind === 'cube') return true;
  const cat = categoryText(q);
  return cat.includes('rotation')
    || cat.includes('pliage')
    || cat.includes('spatial');
}

function isTimedQuestion(q) {
  if (q.family === 'speed') return true;
  const limit = Number(q.timeLimitSec);
  return Number.isFinite(limit) && limit > 0 && limit <= 15;
}

/**
 * Disposition d'affichage d'une question.
 *
 * Ordre de priorité (du plus contraignant au plus général) :
 *   mémoire > matrices > spatiale > chronométrée > textuelle.
 * Justification : la phase de mémorisation impose l'écran le plus
 * spécifique (stimulus éphémère, grille de rappel) et prime donc sur
 * tout, y compris un éventuel chronomètre ; une matrice générée peut
 * relever du domaine spatial, mais c'est la grille 3×3 qui dicte la
 * mise en page ; une épreuve spatiale chronométrée garde ses grandes
 * figures (la suppression d'animations reste souhaitable mais
 * secondaire) ; le chronomètre court ne s'applique qu'aux questions
 * sans exigence visuelle particulière ; le reste est textuel.
 *
 * Tolérant : question absente ou incomplète → 'textuelle'.
 */
export function layoutForQuestion(q) {
  if (!q || typeof q !== 'object') return 'textuelle';
  if (isMemoryQuestion(q)) return 'memoire';
  if (isMatrixQuestion(q)) return 'matrices';
  if (isSpatialQuestion(q)) return 'spatiale';
  if (isTimedQuestion(q)) return 'chronometree';
  return 'textuelle';
}

/** Classe CSS à poser sur la section de la question. */
export function layoutClass(q) {
  return `layout-${layoutForQuestion(q)}`;
}
