// Banque étendue (étape 14) — 15 catégories × 10 exercices originaux.
// Ce sont des DÉFINITIONS : chaque exercice est instancié aléatoirement à
// chaque passage par instantiateExtended() (js/generators-extended.js),
// qui produit la question concrète (consigne, choix, réponse, correction).
// Aucun item repris d'un test existant : tout est généré à partir de
// règles simples et vérifiables, écrites pour cette plateforme.
//
// Répartition par catégorie : 3 Facile, 3 Intermédiaire, 2 Difficile,
// 2 Expert. Le mode enfant ne sert que Facile/Intermédiaire : ces niveaux
// utilisent de petits nombres, un vocabulaire simple et des consignes
// courtes et encourageantes (voir le générateur).
//
// params.kind    : slug de la catégorie (clé du générateur)
// params.variant : 0..9, sous-type d'exercice dans la catégorie
//                  (0-2 Facile, 3-5 Intermédiaire, 6-7 Difficile, 8-9 Expert)

const LEVELS = [
  'Facile', 'Facile', 'Facile',
  'Intermédiaire', 'Intermédiaire', 'Intermédiaire',
  'Difficile', 'Difficile',
  'Expert', 'Expert',
];

// code : préfixe court des ids (ext-<code>-01 … ext-<code>-10)
const CATEGORIES = [
  {
    code: 'ana', kind: 'analogies-visuelles', name: 'Analogies visuelles',
    family: 'reasoning', domain: 'logic',
    prompt: 'Regarde comment la première figure devient la deuxième, puis applique le même changement à la troisième.',
    explanation: 'Analogie visuelle : on identifie la transformation entre les deux premières figures et on l’applique à la troisième.',
  },
  {
    code: 'puz', kind: 'puzzles-geometriques', name: 'Puzzles géométriques',
    family: 'reasoning', domain: 'spatial',
    prompt: 'Observe la figure ou la description géométrique et résous le petit puzzle.',
    explanation: 'Puzzle géométrique : côtés, périmètres, aires, angles ou comptages de formes, toujours vérifiables par le calcul ou l’observation.',
  },
  {
    code: 'rot', kind: 'rotation-mentale-3d', name: 'Rotation mentale 3D',
    family: 'reasoning', domain: 'spatial',
    prompt: 'Imagine le cube coloré qui tourne dans l’espace et retrouve ses faces.',
    explanation: 'Rotation mentale 3D : les faces opposées du cube sont données, donc chaque rotation a une seule issue possible.',
  },
  {
    code: 'ded', kind: 'raisonnement-deductif', name: 'Raisonnement déductif',
    family: 'verbal', domain: 'logic',
    prompt: 'À partir des informations données, déduis la seule conclusion certaine.',
    explanation: 'Raisonnement déductif : la conclusion suit forcément des informations de départ, sans rien ajouter.',
  },
  {
    code: 'ind', kind: 'raisonnement-inductif', name: 'Raisonnement inductif',
    family: 'reasoning', domain: 'logic',
    prompt: 'Observe les exemples, trouve la règle commune, puis applique-la au nouveau cas.',
    explanation: 'Raisonnement inductif : on généralise une règle à partir d’exemples, puis on l’applique à un cas nouveau.',
  },
  {
    code: 'seq', kind: 'raisonnement-sequentiel', name: 'Raisonnement séquentiel',
    family: 'numeric', domain: 'logic',
    prompt: 'Trouve comment la suite avance, puis donne l’élément suivant.',
    explanation: 'Raisonnement séquentiel : chaque élément suit le précédent selon une règle régulière à découvrir.',
  },
  {
    code: 'cla', kind: 'classement-de-formes', name: 'Classement de formes',
    family: 'reasoning', domain: 'logic',
    prompt: 'Classe les formes selon leur point commun et trouve celle qui convient, ou l’intrus.',
    explanation: 'Classement de formes : on regroupe selon un critère (forme, remplissage, nombre, couleur…) et on repère ce qui s’en écarte.',
  },
  {
    code: 'mvi', kind: 'memoire-visuelle', name: 'Mémoire visuelle',
    family: 'memory', domain: 'memory',
    prompt: 'Mémorise bien ce qui s’affiche, puis restitue-le quand l’affichage disparaît.',
    explanation: 'Mémoire visuelle : positions allumées ou suite de formes et de couleurs à retenir quelques secondes.',
  },
  {
    code: 'mau', kind: 'memoire-auditive-simulee', name: 'Mémoire auditive simulée',
    family: 'memory', domain: 'memory',
    prompt: 'Lis la suite à voix haute dans ta tête, groupe par groupe comme un rythme, puis réécris-la.',
    explanation: 'Mémoire auditive simulée : la suite est présentée par groupes rythmés, comme si on l’entendait, puis restituée dans l’ordre.',
  },
  {
    code: 'sit', kind: 'comprehension-de-situations', name: 'Compréhension de situations',
    family: 'verbal', domain: 'verbal',
    prompt: 'Lis la petite situation et choisis la réponse la plus juste ou la plus appropriée.',
    explanation: 'Compréhension de situations : comprendre ce qui se passe, pourquoi, et quelle réaction convient le mieux.',
  },
  {
    code: 'rsp', kind: 'relations-spatiales', name: 'Relations spatiales',
    family: 'reasoning', domain: 'spatial',
    prompt: 'Repère les positions : à gauche, à droite, au-dessus, entre, ou après un déplacement.',
    explanation: 'Relations spatiales : positions relatives, coordonnées de grille, directions et déplacements.',
  },
  {
    code: 'reg', kind: 'detection-de-regles-cachees', name: 'Détection de règles cachées',
    family: 'numeric', domain: 'logic',
    prompt: 'Une règle secrète transforme les nombres ou les lettres : démasque-la grâce aux exemples.',
    explanation: 'Règle cachée : les exemples suffisent à déterminer la transformation, qu’on applique ensuite au nouveau cas.',
  },
  {
    code: 'cnd', kind: 'raisonnement-conditionnel', name: 'Raisonnement conditionnel',
    family: 'verbal', domain: 'logic',
    prompt: 'Si… alors… : que peut-on conclure à coup sûr, et qu’est-ce qui reste incertain ?',
    explanation: 'Raisonnement conditionnel : distinguer ce qu’une règle « si… alors… » permet de conclure de ce qu’elle ne permet pas.',
  },
  {
    code: 'mul', kind: 'problemes-a-plusieurs-etapes', name: 'Problèmes à plusieurs étapes',
    family: 'numeric', domain: 'numeric',
    prompt: 'Résous le problème étape par étape, puis donne le résultat final.',
    explanation: 'Problème à plusieurs étapes : chaque étape utilise le résultat de la précédente ; la correction les détaille toutes.',
  },
  {
    code: 'str', kind: 'identification-de-structures', name: 'Identification de structures',
    family: 'reasoning', domain: 'logic',
    prompt: 'Repère comment l’ensemble est organisé : motif répété, groupes, niveaux, symétrie…',
    explanation: 'Identification de structures : reconnaître l’organisation d’un ensemble (répétition, hiérarchie, réseau, emboîtement…).',
  },
];

export const extendedBank = CATEGORIES.flatMap((cat) =>
  LEVELS.map((level, variant) => ({
    id: `ext-${cat.code}-${String(variant + 1).padStart(2, '0')}`,
    family: cat.family,
    domain: cat.domain,
    subcategory: cat.name,
    category: cat.name,
    type: 'extended',
    generator: 'extended',
    params: { kind: cat.kind, variant },
    level,
    prompt: cat.prompt,
    explanation: cat.explanation,
  })),
);
