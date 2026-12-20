// Banque Raisonnement logique & visuel — exercices originaux.
// Audit étape 25 (voir AUDIT.md) : positions des bonnes réponses
// rééquilibrées sur rea-02, rea-05, rea-09, rea-22 (bonne réponse
// déplacée en 4e position). Ids et réponses inchangés.
// Les questions taguées domain:'spatial' alimentent le domaine
// « Intelligence spatiale » du profil cognitif (étape 7).
const F = (shape, opts = {}) => ({ kind: 'shape', shape, ...opts });
const ROW = (items) => ({ kind: 'row', items });
const MAT = (cells) => ({ kind: 'matrix', cells });
const GRID = (marks, rows = 3, cols = 3) => ({ kind: 'grid', rows, cols, marks });
const ch = (...figures) => figures.map((figure) => ({ figure }));
const dots = (n, shape = 'circle') => F(shape, { count: n });

export const reasoningBank = [
  // ---------- Facile ----------
  {
    id: 'rea-01', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Facile', category: 'Matrices',
    prompt: 'Combien de points doit contenir la case manquante ?',
    figure: MAT([dots(1), dots(2), dots(3), dots(2), dots(3), dots(4), dots(3), dots(4), null]),
    choices: ch(dots(4), dots(5), dots(6), dots(3)), answer: 1,
    explanation: 'Dans chaque ligne, le nombre de points augmente de 1 à chaque case : 3, 4, donc 5.',
  },
  {
    id: 'rea-02', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Facile', category: 'Intrus',
    prompt: 'Quelle figure est l’intrus ?',
    choices: ch(F('circle'), F('circle', { fill: 'outline' }), F('circle', { fill: 'half' }), F('square')), answer: 3,
    explanation: 'Trois figures sont des cercles (plein, contour, semi-transparent) ; le carré est l’intrus.',
  },
  {
    id: 'rea-03', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Facile', category: 'Suites de figures',
    prompt: 'Quelle figure complète la suite ?',
    figure: ROW([F('circle'), F('square'), F('triangle'), F('circle'), F('square')]),
    choices: ch(F('circle'), F('square'), F('triangle'), F('diamond')), answer: 2,
    explanation: 'La suite répète le motif cercle → carré → triangle ; après le carré vient le triangle.',
  },
  {
    id: 'rea-04', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Facile', category: 'Rotation mentale',
    prompt: 'La flèche tourne d’un quart de tour dans le sens des aiguilles d’une montre à chaque étape. Quelle est la suivante ?',
    figure: ROW([F('arrow', { rotation: 0 }), F('arrow', { rotation: 90 }), F('arrow', { rotation: 180 })]),
    choices: ch(F('arrow', { rotation: 0 }), F('arrow', { rotation: 90 }), F('arrow', { rotation: 270 }), F('arrow', { rotation: 180 })), answer: 2,
    explanation: 'Après 0°, 90° et 180°, le quart de tour suivant donne 270° (flèche vers le haut).',
  },
  {
    id: 'rea-05', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Facile', category: 'Matrices',
    prompt: 'Quelle figure complète la matrice ?',
    figure: MAT([
      F('circle'), F('circle', { fill: 'outline' }), F('circle', { fill: 'half' }),
      F('square'), F('square', { fill: 'outline' }), F('square', { fill: 'half' }),
      F('triangle'), F('triangle', { fill: 'outline' }), null,
    ]),
    choices: ch(F('triangle'), F('circle', { fill: 'half' }), F('square', { fill: 'half' }), F('triangle', { fill: 'half' })), answer: 3,
    explanation: 'Chaque ligne garde la même forme ; chaque colonne garde le même remplissage (plein, contour, semi-transparent). Il faut un triangle semi-transparent.',
  },
  {
    id: 'rea-06', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Facile', category: 'Relations spatiales',
    prompt: 'Dans quelle grille l’étoile est-elle dans le coin supérieur droit ?',
    choices: ch(
      GRID({ 0: F('star') }), GRID({ 2: F('star') }), GRID({ 6: F('star') }), GRID({ 8: F('star') }),
    ), answer: 1,
    explanation: 'Le coin supérieur droit est la case en haut à droite de la grille.',
  },
  // ---------- Intermédiaire ----------
  {
    id: 'rea-07', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Intermédiaire', category: 'Matrices',
    prompt: 'Combien de points doit contenir la case manquante ?',
    figure: MAT([dots(7), dots(5), dots(3), dots(6), dots(4), dots(2), dots(5), dots(3), null]),
    choices: ch(dots(1), dots(2), dots(3), dots(4)), answer: 0,
    explanation: 'Chaque ligne diminue de 2 points par case, et chaque colonne aussi : 5, 3, donc 1.',
  },
  {
    id: 'rea-08', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Intermédiaire', category: 'Rotation mentale',
    prompt: 'Le triangle pivote de 45° à chaque étape dans le sens des aiguilles d’une montre. Quelle est la figure suivante ?',
    figure: ROW([F('triangle', { rotation: 0 }), F('triangle', { rotation: 45 }), F('triangle', { rotation: 90 }), F('triangle', { rotation: 135 })]),
    choices: ch(F('triangle', { rotation: 90 }), F('triangle', { rotation: 180 }), F('triangle', { rotation: 225 }), F('triangle', { rotation: 135 })), answer: 1,
    explanation: '135° + 45° = 180° : la pointe du triangle est dirigée vers le bas.',
  },
  {
    id: 'rea-09', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Intermédiaire', category: 'Intrus',
    prompt: 'Quelle étoile est l’intrus ?',
    choices: ch(F('star', { points: 5 }), F('star', { points: 5, fill: 'outline' }), F('star', { points: 5, fill: 'half' }), F('star', { points: 6 })), answer: 3,
    explanation: 'Trois étoiles ont 5 branches ; une seule en a 6.',
  },
  {
    id: 'rea-10', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Intermédiaire', category: 'Transformations',
    prompt: 'On place un miroir vertical à droite de la flèche. Quelle est son image dans le miroir ?',
    figure: F('arrow', { rotation: 0 }),
    choices: ch(F('arrow', { rotation: 90 }), F('arrow', { rotation: 180 }), F('arrow', { rotation: 270 }), F('arrow', { rotation: 0 })), answer: 1,
    explanation: 'Un miroir vertical inverse la gauche et la droite : la flèche qui pointait à droite pointe maintenant à gauche.',
  },
  {
    id: 'rea-11', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Intermédiaire', category: 'Motifs',
    prompt: 'Quelle figure complète la suite ?',
    figure: ROW([F('diamond'), F('diamond', { fill: 'outline' }), F('diamond'), F('diamond', { fill: 'outline' }), F('diamond')]),
    choices: ch(F('diamond'), F('diamond', { fill: 'half' }), F('diamond', { fill: 'outline' }), F('square', { fill: 'outline' })), answer: 2,
    explanation: 'Le remplissage alterne plein / contour ; après un losange plein vient un losange en contour.',
  },
  {
    id: 'rea-12', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Intermédiaire', category: 'Relations spatiales',
    prompt: 'Dans quelle grille le cercle est-il immédiatement à gauche du carré, sur la même ligne ?',
    choices: ch(
      GRID({ 4: F('circle'), 5: F('square') }),
      GRID({ 5: F('circle'), 4: F('square') }),
      GRID({ 1: F('circle'), 4: F('square') }),
      GRID({ 4: F('circle'), 7: F('square') }),
    ), answer: 0,
    explanation: 'Le cercle doit être juste avant le carré sur la même rangée horizontale.',
  },
  // ---------- Difficile ----------
  {
    id: 'rea-13', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Difficile', category: 'Matrices',
    prompt: 'Chaque ligne et chaque colonne contient un cercle, un carré et un triangle. Quelle figure manque ?',
    figure: MAT([
      F('circle'), F('square'), F('triangle'),
      F('square'), F('triangle'), F('circle'),
      F('triangle'), F('circle'), null,
    ]),
    choices: ch(F('circle'), F('triangle'), F('square'), F('diamond')), answer: 2,
    explanation: 'La dernière ligne contient déjà un triangle et un cercle ; il manque le carré (c’est aussi le cas de la dernière colonne).',
  },
  {
    id: 'rea-14', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Difficile', category: 'Suites de figures',
    prompt: 'Combien de points contient la figure suivante de la suite ?',
    figure: ROW([dots(1), dots(2), dots(4), dots(8)]),
    choices: ch(dots(10), dots(12), dots(16), dots(9)), answer: 2,
    explanation: 'Le nombre de points double à chaque étape : 1, 2, 4, 8, donc 16.',
  },
  {
    id: 'rea-15', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Difficile', category: 'Rotation mentale',
    prompt: 'On fait pivoter cette flèche de 90° dans le sens des aiguilles d’une montre. Quelle figure obtient-on ?',
    figure: F('arrow', { rotation: 135 }),
    choices: ch(F('arrow', { rotation: 45 }), F('arrow', { rotation: 225 }), F('arrow', { rotation: 315 }), F('arrow', { rotation: 135 })), answer: 1,
    explanation: '135° + 90° = 225°.',
  },
  {
    id: 'rea-16', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Difficile', category: 'Intrus',
    prompt: 'Quelle figure est l’intrus ?',
    choices: ch(F('circle'), F('square'), F('arrow'), F('diamond')), answer: 2,
    explanation: 'Le cercle, le carré et le losange ont plusieurs axes de symétrie ; la flèche n’en a qu’un seul (horizontal).',
  },
  {
    id: 'rea-17', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Difficile', category: 'Complétion',
    prompt: 'Dans chaque ligne, la troisième case contient la somme des points des deux premières. Que contient la case manquante ?',
    figure: MAT([dots(1), dots(2), dots(3), dots(2), dots(2), dots(4), dots(3), dots(1), null]),
    choices: ch(dots(3), dots(4), dots(5), dots(2)), answer: 1,
    explanation: '3 + 1 = 4 points.',
  },
  {
    id: 'rea-18', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Difficile', category: 'Transformations',
    prompt: 'Le carré pivote de 45° puis change de remplissage à chaque étape (plein → contour → semi-transparent → plein…). Quelle est la figure suivante ?',
    figure: ROW([
      F('square', { rotation: 0 }), F('square', { rotation: 45, fill: 'outline' }),
      F('square', { rotation: 90, fill: 'half' }),
    ]),
    choices: ch(
      F('square', { rotation: 135 }), F('square', { rotation: 135, fill: 'outline' }),
      F('square', { rotation: 45 }), F('square', { rotation: 180, fill: 'half' }),
    ), answer: 0,
    explanation: 'Rotation : 90° + 45° = 135°. Remplissage : après semi-transparent, on revient à plein.',
  },
  // ---------- Expert ----------
  {
    id: 'rea-19', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Expert', category: 'Matrices',
    prompt: 'Deux règles se combinent : la forme avance dans le cycle cercle → carré → triangle, et le nombre de figures augmente de 1 par colonne. Quelle est la case manquante ?',
    figure: MAT([
      F('circle', { count: 1 }), F('square', { count: 2 }), F('triangle', { count: 3 }),
      F('square', { count: 1 }), F('triangle', { count: 2 }), F('circle', { count: 3 }),
      F('triangle', { count: 1 }), F('circle', { count: 2 }), null,
    ]),
    choices: ch(F('square', { count: 3 }), F('square', { count: 2 }), F('circle', { count: 3 }), F('triangle', { count: 3 })), answer: 0,
    explanation: 'Dernière ligne : triangle, cercle, donc carré ; dernière colonne : 3 figures. Il faut 3 carrés.',
  },
  {
    id: 'rea-20', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Expert', category: 'Suites de figures',
    prompt: 'Combien de points contient la figure suivante ?',
    figure: ROW([dots(2), dots(3), dots(5), dots(7)]),
    choices: ch(dots(9), dots(10), dots(11), dots(12)), answer: 2,
    explanation: 'Ce sont les nombres premiers : 2, 3, 5, 7, puis 11.',
  },
  {
    id: 'rea-21', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Expert', category: 'Rotation mentale',
    prompt: 'On fait pivoter toute la grille de 90° dans le sens des aiguilles d’une montre. Quelle grille obtient-on ?',
    figure: GRID({ 0: F('star'), 1: F('circle') }),
    choices: ch(
      GRID({ 2: F('star'), 5: F('circle') }),
      GRID({ 8: F('star'), 7: F('circle') }),
      GRID({ 6: F('star'), 3: F('circle') }),
      GRID({ 2: F('circle'), 5: F('star') }),
    ), answer: 0,
    explanation: 'Le coin supérieur gauche devient le coin supérieur droit ; la case à sa droite descend d’un cran : étoile en haut à droite, cercle juste en dessous.',
  },
  {
    id: 'rea-22', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Expert', category: 'Intrus',
    prompt: 'Quel polygone est l’intrus ?',
    choices: ch(F('triangle'), F('pentagon'), F('star', { points: 7 }), F('hexagon')), answer: 3,
    explanation: 'Triangle (3 côtés), pentagone (5) et étoile à 7 branches ont un nombre impair de côtés/branches ; l’hexagone en a 6, un nombre pair.',
  },
  {
    id: 'rea-23', family: 'reasoning', domain: 'logic', type: 'figure', level: 'Expert', category: 'Matrices',
    prompt: 'Quelle figure complète la matrice ?',
    figure: MAT([
      F('arrow', { rotation: 0 }), F('arrow', { rotation: 90, fill: 'outline' }), F('arrow', { rotation: 180, fill: 'half' }),
      F('arrow', { rotation: 90 }), F('arrow', { rotation: 180, fill: 'outline' }), F('arrow', { rotation: 270, fill: 'half' }),
      F('arrow', { rotation: 180 }), F('arrow', { rotation: 270, fill: 'outline' }), null,
    ]),
    choices: ch(
      F('arrow', { rotation: 0, fill: 'half' }), F('arrow', { rotation: 90, fill: 'half' }),
      F('arrow', { rotation: 0 }), F('arrow', { rotation: 270, fill: 'half' }),
    ), answer: 0,
    explanation: 'La rotation augmente de 90° par colonne et par ligne : 270° + 90° = 360° = 0°. Le remplissage de la 3e colonne est semi-transparent.',
  },
  {
    id: 'rea-24', family: 'reasoning', domain: 'spatial', type: 'figure', level: 'Expert', category: 'Transformations',
    prompt: 'À chaque étape, la figure est retournée comme dans un miroir vertical ET le nombre de flèches augmente de 1. Quelle est la figure suivante ?',
    figure: ROW([
      F('arrow', { rotation: 0, count: 1 }),
      F('arrow', { rotation: 180, count: 2 }),
      F('arrow', { rotation: 0, count: 3 }),
    ]),
    choices: ch(
      F('arrow', { rotation: 180, count: 4 }), F('arrow', { rotation: 0, count: 4 }),
      F('arrow', { rotation: 180, count: 3 }), F('arrow', { rotation: 90, count: 4 }),
    ), answer: 0,
    explanation: 'Le sens s’inverse à chaque étape (droite, gauche, droite, donc gauche) et le nombre passe de 3 à 4.',
  },
];
