// Banque Mémoire avancée (étape 34) — exercices originaux, aucun item
// repris d'une batterie existante (WAIS/WISC/Raven ou autre).
//
// FORMAT : définitions concrètes dans le format exact de la banque
// existante (voir js/data/verbal.js pour les items fixes et les
// instances produites par js/generators-extended.js pour la mémoire) :
//   { id, family:'memory', domain:'memory', type, level, category,
//     subcategory, prompt, explanation, choices?/answer?/accepted?,
//     stimulusText?/stimulusGrid?, showPhase?, showMs?, recommendedSec? }
// Types utilisés, tous déjà corrigés par js/scoring.js checkAnswer() :
// 'sequence' (restitution ordonnée, comparaison alphanumérique insensible
// aux espaces — donc jetons SANS accent, comme la mémoire visuelle de
// l'étape 14), 'text' (accepted[]), 'numeric', 'mcq', 'multi',
// 'positions' (stimulusGrid {grid, lit} + answer = cases triées).
// La phase d'affichage du moteur (test-engine needsShowPhase) masque
// stimulusText/stimulusGrid après showMs : la consigne (prompt) ne doit
// donc JAMAIS contenir le stimulus à mémoriser.
//
// COMPATIBILITÉ instantiate() ACTUELLE : family 'memory' passe par
// genMemory() ; le générateur 'memory-advanced' y est inconnu, donc
// l'instance renvoyée est la définition telle quelle (concrète, valide).
// Le coordinateur peut brancher instantiateMemoryAdvanced() ci-dessous
// (mélange des choix + remappage de la réponse) dans questions.js ;
// sans ce branchement, les items fonctionnent déjà, choix non mélangés.
//
// DISTINCTIONS (mémoire / attention / manipulation) :
// - immédiate   : restitution immédiate, sans délai ni transformation ;
// - travail     : maintien PENDANT un traitement ou une mise à jour ;
// - manipulation: transformation du contenu maintenu (inverser, trier,
//                 faire pivoter, appliquer une opération au contenu) ;
// - court délai : délai court + interférence DANS l'item (consigne) ;
// - différé     : délai réel entre items (plan multi-items, voir plus bas) ;
// - reconnaissance ≠ rappel : choisir parmi des distracteurs.
// L'attention (étape 35, js/data/attention.js) ne demande aucun maintien
// après disparition du stimulus : le stimulus reste visible.
//
// NIVEAUX : Facile/Intermédiaire/Difficile/Expert (config.js LEVELS).
// Le mode enfant ne sert que Facile/Intermédiaire : chaque catégorie en
// contient, avec vocabulaire simple et contexte haïtien familier.
// DOMAINE : 'memory' pour les 10 types (radar 6 axes inchangé) ; le
// détail fin vit dans memoryType/subcategory, agrégé par
// js/memory-attention.js. Voir la décision documentée dans ce module.

export const MEMORY_TYPES = [
  { id: 'immediate', label: 'Mémoire immédiate', description: 'Restitution immédiate, sans délai ni transformation.' },
  { id: 'working', label: 'Mémoire de travail', description: 'Maintien pendant un traitement ou une mise à jour.' },
  { id: 'visual', label: 'Mémoire visuelle', description: 'Formes, couleurs et détails d’une image décrite ou montrée.' },
  { id: 'spatial', label: 'Mémoire spatiale', description: 'Positions, plans et itinéraires dans l’espace.' },
  { id: 'sequential', label: 'Mémoire séquentielle', description: 'Ordre d’événements, d’étapes ou d’arrêts.' },
  { id: 'associative', label: 'Mémoire associative', description: 'Liens entre paires : prénom-objet, article-prix…' },
  { id: 'short-delay', label: 'Mémoire à court délai', description: 'Rappel après un court délai occupé par une interférence.' },
  { id: 'deferred', label: 'Rappel différé', description: 'Rappel libre puis reconnaissance après plusieurs autres exercices.' },
  { id: 'recognition', label: 'Reconnaissance', description: 'Retrouver les éléments vus parmi des distracteurs.' },
  { id: 'manipulation', label: 'Manipulation mentale', description: 'Transformer le contenu maintenu : inverser, trier, pivoter, calculer.' },
];

const LABEL = Object.fromEntries(MEMORY_TYPES.map((t) => [t.id, t.label]));
const C = (labels) => labels.map((label) => ({ label }));
const show = (stimulusText, showMs) => ({ stimulusText, showPhase: true, showMs });

// Fabrique de définition, même forme que verbal.js/memory.js + memoryType.
const M = (id, level, memoryType, type, prompt, explanation, extra = {}) => ({
  id, family: 'memory', domain: 'memory', type, level,
  category: LABEL[memoryType], subcategory: LABEL[memoryType],
  memoryType, generator: 'memory-advanced', prompt, explanation, ...extra,
});

export const memoryAdvancedBank = [
  /* ---------- 1. Mémoire immédiate : restitution sans transformation ---------- */
  M('memadv-imm-01', 'Facile', 'immediate', 'sequence',
    'Mémorise les fruits affichés, puis réécris-les dans le même ordre, séparés par des espaces, sans accent.',
    'Restitution immédiate de 3 fruits du marché, dans l’ordre présenté.',
    { ...show('mangue  ·  banane  ·  orange', 6000), answer: 'mangue banane orange', recommendedSec: 30 }),
  M('memadv-imm-02', 'Intermédiaire', 'immediate', 'sequence',
    'Mémorise les prénoms affichés, puis réécris-les dans le même ordre, séparés par des espaces, sans accent.',
    'Restitution immédiate de 4 prénoms, sans transformation.',
    { ...show('Naika  ·  Widson  ·  Ketia  ·  Darline', 8000), answer: 'Naika Widson Ketia Darline', recommendedSec: 30 }),
  M('memadv-imm-03', 'Difficile', 'immediate', 'sequence',
    'Mémorise la liste de courses affichée, puis réécris-la dans le même ordre, séparée par des espaces, sans accent.',
    'Restitution immédiate de 6 articles de marché : regrouper par familles (aliments, maison) aide.',
    { ...show('riz  ·  haricot  ·  mais  ·  huile  ·  savon  ·  bougie', 12000), answer: 'riz haricot mais huile savon bougie', recommendedSec: 40 }),
  M('memadv-imm-04', 'Expert', 'immediate', 'sequence',
    'Mémorise les articles et leurs prix en gourdes. Ensuite, réécris chaque article suivi de son prix, dans le même ordre, sans accent (exemple : riz 250).',
    'Restitution immédiate de 4 paires article-prix : 8 éléments à maintenir sans les transformer.',
    { ...show('riz : 250 gourdes  ·  mais : 125 gourdes  ·  huile : 400 gourdes  ·  savon : 60 gourdes', 14000), answer: 'riz 250 mais 125 huile 400 savon 60', recommendedSec: 45 }),

  /* ---------- 2. Mémoire de travail : maintien + traitement / mise à jour ---------- */
  M('memadv-wor-01', 'Facile', 'working', 'numeric',
    'Mémorise les mots affichés. Ensuite, dis combien d’entre eux désignent un animal.',
    'Maintien de la liste pendant un classement mental : chien et chat sont des animaux, soit 2.',
    { ...show('chien  ·  chaise  ·  chat  ·  table', 8000), answer: 2, recommendedSec: 30 }),
  M('memadv-wor-02', 'Intermédiaire', 'working', 'text',
    'Mémorise les mots affichés. Ensuite, écris le mot qui apparaissait deux fois dans la liste.',
    'Mise à jour en mémoire de travail : en avançant dans la liste, « soleil » revient une deuxième fois.',
    { ...show('soleil  ·  riviere  ·  livre  ·  soleil', 9000), accepted: ['soleil'], answer: 'soleil', recommendedSec: 30 }),
  M('memadv-wor-03', 'Difficile', 'working', 'mcq',
    'Mémorise les points de chaque joueur. Ensuite, qui avait le plus de points ?',
    'Maintien de 4 paires prénom-points pendant une comparaison : Widson, avec 5 points, devance Darline (4).',
    { ...show('Naika : 3 points  ·  Widson : 5 points  ·  Ketia : 2 points  ·  Darline : 4 points', 12000), choices: C(['Naika', 'Widson', 'Ketia', 'Darline']), answer: 1, recommendedSec: 35 }),
  M('memadv-wor-04', 'Expert', 'working', 'numeric',
    'Mémorise le panier de départ. Ensuite, on retire la banane et l’orange, puis on ajoute un ananas, une papaye et un citron. Combien de fruits contient le panier à la fin ?',
    'Mise à jour du contenu maintenu : 5 fruits au départ, −2 retirés, +3 ajoutés, soit 6 fruits.',
    { ...show('Panier : mangue, banane, orange, goyave, melon', 10000), answer: 6, recommendedSec: 45 }),

  /* ---------- 3. Mémoire visuelle : formes, couleurs, détails ---------- */
  M('memadv-vis-01', 'Facile', 'visual', 'sequence',
    'Mémorise les formes et leurs couleurs, puis réécris-les dans le même ordre, sans accent (exemple : cercle rouge).',
    'Mémoire visuelle de 3 formes colorées, restituées dans l’ordre.',
    { ...show('cercle rouge  ·  carre bleu  ·  triangle vert', 9000), answer: 'cercle rouge carre bleu triangle vert', recommendedSec: 35 }),
  M('memadv-vis-02', 'Intermédiaire', 'visual', 'mcq',
    'Mémorise le dessin décrit. Ensuite, quelle forme était jaune ?',
    'Détail visuel à retrouver : l’étoile était jaune, le cercle bleu et le carré rouge.',
    { ...show('Dessin : une étoile jaune au-dessus d’un cercle bleu, à côté d’un carré rouge.', 9000), choices: C(['Le cercle', 'Le carré', 'L’étoile', 'Le triangle']), answer: 2, recommendedSec: 30 }),
  M('memadv-vis-03', 'Difficile', 'visual', 'sequence',
    'Mémorise les formes et leurs couleurs, puis réécris-les dans le même ordre, sans accent (exemple : losange violet).',
    'Mémoire visuelle de 4 formes colorées : 8 détails (forme + couleur) à maintenir.',
    { ...show('losange violet  ·  croix orange  ·  coeur rose  ·  fleche grise', 13000), answer: 'losange violet croix orange coeur rose fleche grise', recommendedSec: 45 }),
  M('memadv-vis-04', 'Expert', 'visual', 'mcq',
    'Mémorise le dessin décrit. Ensuite, de quelle couleur était la porte de la maison ?',
    'Détail visuel parmi plusieurs : toit rouge, porte bleue, fenêtres jaunes, soleil en haut à gauche, arbre à droite.',
    { ...show('Dessin : une maison au toit rouge, une porte bleue, deux fenêtres jaunes, un soleil en haut à gauche et un arbre à droite.', 12000), choices: C(['Rouge', 'Jaune', 'Verte', 'Bleue']), answer: 3, recommendedSec: 35 }),

  /* ---------- 4. Mémoire spatiale : positions, plans, itinéraires ---------- */
  M('memadv-spa-01', 'Facile', 'spatial', 'positions',
    'Mémorise les cases allumées, puis clique sur les mêmes cases.',
    'Mémoire spatiale : 3 cases en diagonale sur une grille 3×3.',
    { stimulusGrid: { grid: 3, lit: [0, 4, 8] }, showPhase: true, showMs: 5000, answer: [0, 4, 8], recommendedSec: 30 }),
  M('memadv-spa-02', 'Intermédiaire', 'spatial', 'mcq',
    'Mémorise le plan de la cour d’école. Ensuite, où se trouve la fontaine par rapport au grand manguier ?',
    'Plan mental : la fontaine est à droite du manguier, le drapeau derrière lui et la cantine à sa gauche.',
    { ...show('Plan de la cour : le grand manguier est au centre. La cantine est à gauche du manguier, la fontaine à sa droite, et le mât du drapeau juste derrière lui.', 12000), choices: C(['À gauche du manguier', 'À droite du manguier', 'Derrière le manguier', 'Devant le manguier']), answer: 1, recommendedSec: 35 }),
  M('memadv-spa-03', 'Difficile', 'spatial', 'positions',
    'Mémorise les cases allumées, puis clique sur les mêmes cases.',
    'Mémoire spatiale : 5 cases sur une grille 4×4, sans motif évident.',
    { stimulusGrid: { grid: 4, lit: [1, 6, 9, 11, 14] }, showPhase: true, showMs: 8000, answer: [1, 6, 9, 11, 14], recommendedSec: 35 }),
  M('memadv-spa-04', 'Expert', 'spatial', 'mcq',
    'Mémorise l’itinéraire. Ensuite, par rapport au point de départ, où te trouves-tu à la fin ?',
    'Mise à jour spatiale : 2 rues vers le nord, 1 vers l’est, 1 vers le nord donnent 3 rues au nord et 1 rue à l’est du départ.',
    { ...show('Itinéraire : pars de la place. Avance de 2 rues vers le nord, tourne à droite et avance de 1 rue vers l’est, puis tourne à gauche et avance encore de 1 rue vers le nord.', 14000), choices: C(['2 rues au nord et 1 rue à l’est', '3 rues au nord et 1 rue à l’est', '3 rues au nord et 2 rues à l’est', '1 rue au nord et 3 rues à l’est']), answer: 1, recommendedSec: 45 }),

  /* ---------- 5. Mémoire séquentielle : ordre d’étapes et d’événements ---------- */
  M('memadv-seq-01', 'Facile', 'sequential', 'sequence',
    'Mémorise les étapes du matin, puis réécris-les dans le même ordre, séparées par des espaces, sans accent.',
    'Ordre d’une routine familière : se lever, se laver, manger, partir.',
    { ...show('lever  ·  laver  ·  manger  ·  partir', 8000), answer: 'lever laver manger partir', recommendedSec: 30 }),
  M('memadv-seq-02', 'Intermédiaire', 'sequential', 'mcq',
    'Mémorise la petite histoire. Ensuite, que fait Ketia juste après avoir acheté les mangues ?',
    'Ordre des événements : Ketia achète les mangues, puis elle passe chez sa tante, avant de rentrer et de préparer le jus.',
    { ...show('Ketia part au marché. Elle achète des mangues. Ensuite, elle passe saluer sa tante. Puis elle rentre à la maison. Enfin, elle prépare un jus de mangue.', 13000), choices: C(['Elle prépare un jus de mangue', 'Elle rentre à la maison', 'Elle passe saluer sa tante', 'Elle part au marché']), answer: 2, recommendedSec: 35 }),
  M('memadv-seq-03', 'Difficile', 'sequential', 'sequence',
    'Mémorise les arrêts du tap-tap dans l’ordre, puis réécris-les dans le même ordre, séparés par des espaces, sans accent.',
    'Séquence d’arrêts à restituer dans l’ordre du trajet.',
    { ...show('Delmas  ·  Petionville  ·  Laboule  ·  Kenscoff  ·  Fermathe', 12000), answer: 'Delmas Petionville Laboule Kenscoff Fermathe', recommendedSec: 40 }),
  M('memadv-seq-04', 'Expert', 'sequential', 'sequence',
    'Mémorise les étapes du jardin, puis réécris-les dans le même ordre, séparées par des espaces, sans accent.',
    'Séquence de 6 étapes : semer, arroser, désherber, récolter, trier, vendre.',
    { ...show('semer  ·  arroser  ·  desherber  ·  recolter  ·  trier  ·  vendre', 13000), answer: 'semer arroser desherber recolter trier vendre', recommendedSec: 45 }),

  /* ---------- 6. Mémoire associative : paires à relier ---------- */
  M('memadv-ass-01', 'Facile', 'associative', 'mcq',
    'Mémorise quel fruit chaque enfant a choisi. Ensuite, quel fruit Widson a-t-il choisi ?',
    'Association prénom-fruit : Naïka-mangue, Widson-banane, Ketia-orange.',
    { ...show('Naïka a choisi une mangue. Widson a choisi une banane. Ketia a choisi une orange.', 10000), choices: C(['Une mangue', 'Une banane', 'Une orange', 'Un ananas']), answer: 1, recommendedSec: 30 }),
  M('memadv-ass-02', 'Intermédiaire', 'associative', 'text',
    'Mémorise la couleur du cahier de chaque élève. Ensuite, de quelle couleur est le cahier de Darline ? (un mot)',
    'Association prénom-couleur : le cahier de Darline est vert.',
    { ...show('Cahier de Naïka : rouge. Cahier de Widson : bleu. Cahier de Ketia : jaune. Cahier de Darline : vert.', 12000), accepted: ['vert', 'verte'], answer: 'vert', recommendedSec: 30 }),
  M('memadv-ass-03', 'Difficile', 'associative', 'numeric',
    'Mémorise les prix du marché. Ensuite, combien coûte le savon, en gourdes ?',
    'Association article-prix : riz 250, huile 400, savon 60, bougie 35 gourdes.',
    { ...show('Riz : 250 gourdes. Huile : 400 gourdes. Savon : 60 gourdes. Bougie : 35 gourdes.', 12000), answer: 60, unit: 'gourdes', recommendedSec: 35 }),
  M('memadv-ass-04', 'Expert', 'associative', 'mcq',
    'Mémorise qui fait quoi et où. Ensuite, qui répare les vélos ?',
    'Associations croisées prénom-métier-lieu : Emmanuel répare les vélos près du marché.',
    { ...show('Darline vend des tissus au marché. Emmanuel répare les vélos près du marché. Fabiola enseigne à l’école du quartier. Samuel conduit un tap-tap entre Delmas et Pétion-Ville.', 15000), choices: C(['Darline', 'Fabiola', 'Emmanuel', 'Samuel']), answer: 2, recommendedSec: 40 }),

  /* ---------- 7. Mémoire à court délai : interférence dans l’item ----------
     Le délai est occupé par une tâche énoncée dans la consigne (params
     delayTargetSec/interference). Sans minuteur imposé par le moteur,
     l’interférence repose sur la consigne : limite assumée, le rappel
     différé multi-items (catégorie suivante) impose un vrai délai. */
  M('memadv-del-01', 'Facile', 'short-delay', 'sequence',
    'Mémorise les mots affichés. Avant de répondre, compte lentement à rebours de 10 à 1 dans ta tête. Ensuite seulement, réécris les mots dans le même ordre, sans accent.',
    'Rappel après un court délai occupé par un comptage à rebours, qui empêche la répétition mentale.',
    { ...show('banane  ·  cahier  ·  soleil', 7000), answer: 'banane cahier soleil', recommendedSec: 45, params: { delayTargetSec: 10, interference: 'comptage à rebours de 10 à 1' } }),
  M('memadv-del-02', 'Intermédiaire', 'short-delay', 'text',
    'Mémorise quel objet chaque enfant tient. Avant de répondre, récite mentalement les jours de la semaine à l’envers, de dimanche à lundi. Ensuite seulement : quel objet Ketia tient-elle ? (un mot)',
    'Association rappelée après interférence : Ketia tient un ballon.',
    { ...show('Naïka tient un livre. Widson tient une corde. Ketia tient un ballon. Darline tient un cerf-volant.', 12000), accepted: ['ballon'], answer: 'ballon', recommendedSec: 50, params: { delayTargetSec: 15, interference: 'jours de la semaine à l’envers' } }),
  M('memadv-del-03', 'Difficile', 'short-delay', 'sequence',
    'Mémorise la liste affichée. Avant de répondre, calcule mentalement 47 + 38 et garde le résultat en tête. Ensuite seulement, réécris la liste dans le même ordre, sans accent.',
    'Rappel de 5 articles après une addition interférente (47 + 38 = 85, non notée).',
    { ...show('mais  ·  haricot  ·  huile  ·  sucre  ·  cafe', 11000), answer: 'mais haricot huile sucre cafe', recommendedSec: 55, params: { delayTargetSec: 15, interference: 'addition mentale 47 + 38' } }),
  M('memadv-del-04', 'Expert', 'short-delay', 'sequence',
    'Mémorise les prénoms affichés. Avant de répondre, compte mentalement de 3 en 3, de 3 jusqu’à 30. Ensuite seulement, réécris les prénoms dans le même ordre, sans accent.',
    'Rappel de 6 prénoms après un comptage par 3, interférence verbale forte.',
    { ...show('Naika  ·  Emmanuel  ·  Ketia  ·  Stanley  ·  Darline  ·  Widson', 13000), answer: 'Naika Emmanuel Ketia Stanley Darline Widson', recommendedSec: 60, params: { delayTargetSec: 20, interference: 'comptage de 3 en 3 jusqu’à 30' } }),
];

/* ---------- 8. Rappel différé : séquence multi-items ----------
   Structure de données branchée par le coordinateur dans le moteur :
   présentation (non notée) → N exercices intermédiaires (interférence)
   → rappel libre (noté) → reconnaissance (notée). Chaque définition
   porte deferredGroup, deferredPhase ('presentation' | 'recall' |
   'recognition'), delayTargetSec et interferenceCount. Les exercices
   intermédiaires ne sont PAS dans cette banque : buildDeferredPlan()
   produit les emplacements ordonnés, à remplir depuis le pool normal
   (jamais depuis un autre groupe différé).
   IMPORTANT intégration : exclure toute définition avec deferredGroup
   des tirages ordinaires (smartSelect/poolFor), sinon une présentation
   ou un rappel peut être servi seul, sans délai — mesure invalide.
   La présentation porte practice:true : summarize() l'exclut déjà du
   scoring ; ses deux choix (validateBank exige ≥ 2 choix pour un mcq)
   sont de simples boutons d'avancement, aucun n'est « faux ». */
const DEFERRED_ITEMS = [
  M('memadv-def-a-pres', 'Facile', 'deferred', 'mcq',
    'Mémorise bien cette liste de courses. On te la redemandera plus tard, après d’autres exercices. Quand tu es prêt(e), clique « Je suis prêt(e) » puis choisis « Je l’ai mémorisée ».',
    'Présentation du groupe différé A (5 mots) : non notée, le rappel viendra après les exercices intermédiaires.',
    { ...show('mangue  ·  banane  ·  riz  ·  savon  ·  bougie', 15000), choices: C(['Je l’ai mémorisée', 'C’est noté, on continue']), answer: 0, practice: true, scored: false, recommendedSec: 20,
      deferredGroup: 'memadv-def-a', deferredPhase: 'presentation', delayTargetSec: 180, interferenceCount: 4,
      params: { targetWords: ['mangue', 'banane', 'riz', 'savon', 'bougie'] } }),
  M('memadv-def-a-recall', 'Intermédiaire', 'deferred', 'sequence',
    'Te souviens-tu de la liste de courses présentée plus tôt ? Réécris les mots dans l’ordre où ils avaient été présentés, séparés par des espaces, sans accent.',
    'Rappel différé libre du groupe A, après les exercices intermédiaires : mangue, banane, riz, savon, bougie.',
    { answer: 'mangue banane riz savon bougie', recommendedSec: 45,
      deferredGroup: 'memadv-def-a', deferredPhase: 'recall', delayTargetSec: 180, interferenceCount: 4,
      params: { targetWords: ['mangue', 'banane', 'riz', 'savon', 'bougie'], freeRecall: true } }),
  M('memadv-def-a-recog', 'Facile', 'deferred', 'multi',
    'Parmi ces mots, sélectionne tous ceux qui figuraient dans la liste de courses présentée plus tôt.',
    'Reconnaissance différée du groupe A : mangue, banane, riz, savon et bougie étaient dans la liste ; orange, cahier et ballon sont des distracteurs.',
    { choices: C(['mangue', 'orange', 'banane', 'cahier', 'riz', 'ballon', 'savon', 'bougie']), answer: [0, 2, 4, 6, 7], recommendedSec: 40,
      deferredGroup: 'memadv-def-a', deferredPhase: 'recognition', delayTargetSec: 180, interferenceCount: 4,
      params: { targetWords: ['mangue', 'banane', 'riz', 'savon', 'bougie'] } }),
  M('memadv-def-b-pres', 'Difficile', 'deferred', 'mcq',
    'Mémorise bien cette liste d’objets de la maison. On te la redemandera plus tard, après d’autres exercices. Quand tu es prêt(e), clique « Je suis prêt(e) » puis choisis « Je l’ai mémorisée ».',
    'Présentation du groupe différé B (7 mots) : non notée, le rappel viendra après les exercices intermédiaires.',
    { ...show('lampe  ·  chaise  ·  miroir  ·  balai  ·  marmite  ·  rideau  ·  seau', 18000), choices: C(['Je l’ai mémorisée', 'C’est noté, on continue']), answer: 0, practice: true, scored: false, recommendedSec: 20,
      deferredGroup: 'memadv-def-b', deferredPhase: 'presentation', delayTargetSec: 300, interferenceCount: 6,
      params: { targetWords: ['lampe', 'chaise', 'miroir', 'balai', 'marmite', 'rideau', 'seau'] } }),
  M('memadv-def-b-recall', 'Expert', 'deferred', 'sequence',
    'Te souviens-tu de la liste d’objets de la maison présentée plus tôt ? Réécris les mots dans l’ordre où ils avaient été présentés, séparés par des espaces, sans accent.',
    'Rappel différé libre du groupe B : lampe, chaise, miroir, balai, marmite, rideau, seau.',
    { answer: 'lampe chaise miroir balai marmite rideau seau', recommendedSec: 60,
      deferredGroup: 'memadv-def-b', deferredPhase: 'recall', delayTargetSec: 300, interferenceCount: 6,
      params: { targetWords: ['lampe', 'chaise', 'miroir', 'balai', 'marmite', 'rideau', 'seau'], freeRecall: true } }),
  M('memadv-def-b-recog', 'Difficile', 'deferred', 'multi',
    'Parmi ces mots, sélectionne tous ceux qui figuraient dans la liste d’objets de la maison présentée plus tôt.',
    'Reconnaissance différée du groupe B : lampe, chaise, miroir, balai, marmite, rideau et seau étaient dans la liste.',
    { choices: C(['lampe', 'table', 'chaise', 'miroir', 'porte', 'balai', 'marmite', 'fenetre', 'rideau', 'seau']), answer: [0, 2, 3, 5, 6, 8, 9], recommendedSec: 50,
      deferredGroup: 'memadv-def-b', deferredPhase: 'recognition', delayTargetSec: 300, interferenceCount: 6,
      params: { targetWords: ['lampe', 'chaise', 'miroir', 'balai', 'marmite', 'rideau', 'seau'] } }),
];

export const DEFERRED_GROUPS = [
  { id: 'memadv-def-a', label: 'Liste de courses (5 mots)', levels: ['Facile', 'Intermédiaire'], delayTargetSec: 180, interferenceCount: 4, targetWords: ['mangue', 'banane', 'riz', 'savon', 'bougie'] },
  { id: 'memadv-def-b', label: 'Objets de la maison (7 mots)', levels: ['Difficile', 'Expert'], delayTargetSec: 300, interferenceCount: 6, targetWords: ['lampe', 'chaise', 'miroir', 'balai', 'marmite', 'rideau', 'seau'] },
];

export function deferredDefinitions(groupId) {
  return DEFERRED_ITEMS.filter((q) => q.deferredGroup === groupId);
}

/* Plan ordonné d'une séquence différée, prêt à brancher dans le moteur :
   [présentation, interférence × N, rappel libre, reconnaissance].
   options.interferencePool : définitions candidates pour les emplacements
   intermédiaires (celles d'un groupe différé sont écartées d'office) ;
   sans pool, les emplacements sont des placeholders {definition:null}
   que le coordinateur remplit depuis la sélection normale du test.
   options.interferenceCount : surcharge le nombre par défaut du groupe.
   Chaque étape : { step, phase, definition, scored, delayTargetSec }.
   Le délai réel dépend de la durée des exercices intermédiaires : le
   moteur doit enregistrer l'écart réel présentation→rappel et le
   rapporter avec le résultat (delayTargetSec n'est qu'une cible). */
export function buildDeferredPlan(groupId, options = {}) {
  const group = DEFERRED_GROUPS.find((g) => g.id === groupId);
  if (!group) throw new RangeError(`Groupe différé inconnu : ${groupId}`);
  const byPhase = Object.fromEntries(deferredDefinitions(groupId).map((q) => [q.deferredPhase, q]));
  const count = Number.isInteger(options.interferenceCount) && options.interferenceCount >= 0
    ? options.interferenceCount : group.interferenceCount;
  const pool = (options.interferencePool || []).filter((q) => q && !q.deferredGroup);
  const steps = [{
    step: 0, phase: 'presentation', definition: byPhase.presentation,
    scored: false, delayTargetSec: group.delayTargetSec,
  }];
  for (let i = 0; i < count; i++) {
    steps.push({
      step: steps.length, phase: 'interference',
      definition: pool[i] || null, placeholder: !pool[i],
      scored: true, delayTargetSec: group.delayTargetSec,
      suggestedDomains: ['logic', 'numeric', 'verbal', 'speed'],
    });
  }
  steps.push({
    step: steps.length, phase: 'recall', definition: byPhase.recall,
    scored: true, delayTargetSec: group.delayTargetSec,
  });
  steps.push({
    step: steps.length, phase: 'recognition', definition: byPhase.recognition,
    scored: true, delayTargetSec: group.delayTargetSec,
  });
  return { groupId, label: group.label, delayTargetSec: group.delayTargetSec, interferenceCount: count, steps };
}

/* ---------- 9. Reconnaissance : retrouver parmi des distracteurs ---------- */
const RECOGNITION_ITEMS = [
  M('memadv-rec-01', 'Facile', 'recognition', 'multi',
    'Mémorise les mots affichés. Ensuite, sélectionne tous les mots que tu as vus.',
    'Reconnaissance : pomme, livre, chat et soleil étaient affichés ; train, fleur et porte sont des distracteurs.',
    { ...show('pomme  ·  livre  ·  chat  ·  soleil', 9000), choices: C(['pomme', 'train', 'livre', 'fleur', 'chat', 'porte', 'soleil']), answer: [0, 2, 4, 6], recommendedSec: 35 }),
  M('memadv-rec-02', 'Intermédiaire', 'recognition', 'mcq',
    'Mémorise les prénoms affichés. Ensuite, lequel de ces prénoms figurait dans la liste ?',
    'Reconnaissance parmi des prénoms proches : seul Widson était dans la liste.',
    { ...show('Naika  ·  Widson  ·  Ketia  ·  Darline  ·  Stanley', 10000), choices: C(['Wilson', 'Widson', 'Wislon', 'Wideline']), answer: 1, recommendedSec: 30 }),
  M('memadv-rec-03', 'Difficile', 'recognition', 'multi',
    'Mémorise les objets affichés. Ensuite, sélectionne tous les objets que tu as vus.',
    'Reconnaissance de 6 objets parmi 10 propositions.',
    { ...show('marteau  ·  corde  ·  panier  ·  bougie  ·  cahier  ·  seau', 12000), choices: C(['marteau', 'lampe', 'corde', 'panier', 'miroir', 'bougie', 'cahier', 'balai', 'seau', 'chaise']), answer: [0, 2, 3, 5, 6, 8], recommendedSec: 45 }),
  M('memadv-rec-04', 'Expert', 'recognition', 'mcq',
    'Mémorise les prix affichés. Ensuite, quelle paire article-prix était exactement celle affichée ?',
    'Reconnaissance fine : seul « huile : 400 gourdes » est exact ; les autres prix ont été modifiés.',
    { ...show('Riz : 250 gourdes. Huile : 400 gourdes. Savon : 60 gourdes. Sucre : 90 gourdes.', 12000), choices: C(['Riz : 200 gourdes', 'Huile : 400 gourdes', 'Savon : 75 gourdes', 'Sucre : 60 gourdes']), answer: 1, recommendedSec: 40 }),
];

/* ---------- 10. Manipulation mentale : transformer le contenu maintenu ---------- */
const MANIPULATION_ITEMS = [
  M('memadv-man-01', 'Facile', 'manipulation', 'sequence',
    'Mémorise les mots affichés, puis réécris-les À L’ENVERS, du dernier au premier, sans accent.',
    'Transformation par inversion de l’ordre : étoile, lune, soleil.',
    { ...show('soleil  ·  lune  ·  etoile', 7000), answer: 'etoile lune soleil', recommendedSec: 35 }),
  M('memadv-man-02', 'Intermédiaire', 'manipulation', 'sequence',
    'Mémorise les prénoms affichés, puis réécris-les par ordre alphabétique, sans accent.',
    'Réordonnancement alphabétique du contenu maintenu : Ketia, Naika, Widson.',
    { ...show('Widson  ·  Naika  ·  Ketia', 8000), answer: 'Ketia Naika Widson', recommendedSec: 40 }),
  M('memadv-man-03', 'Difficile', 'manipulation', 'numeric',
    'Mémorise les prix affichés. La marchande fait une remise de 50 gourdes sur le total. Combien paies-tu au final, en gourdes ?',
    'Maintien des prix puis transformation : 250 + 400 + 60 = 710, moins 50 de remise, soit 660 gourdes.',
    { ...show('Riz : 250 gourdes. Huile : 400 gourdes. Savon : 60 gourdes.', 11000), answer: 660, unit: 'gourdes', recommendedSec: 50 }),
  M('memadv-man-04', 'Expert', 'manipulation', 'sequence',
    'Mémorise les mots affichés, puis réécris-les en commençant par le troisième mot, en continuant jusqu’au bout, puis en reprenant au début, sans accent.',
    'Rotation mentale de la séquence : on démarre au 3e mot (orange) et on boucle : orange, goyave, melon, mangue, banane.',
    { ...show('mangue  ·  banane  ·  orange  ·  goyave  ·  melon', 11000), answer: 'orange goyave melon mangue banane', recommendedSec: 50 }),
];

memoryAdvancedBank.push(...DEFERRED_ITEMS, ...RECOGNITION_ITEMS, ...MANIPULATION_ITEMS);

/* Instanciation : copie profonde + mélange des choix (mcq/multi) avec
   remappage de answer, pour que la position de la bonne réponse ne
   s'apprenne pas d'un passage à l'autre. options : { rng, shuffleChoices }.
   Mélanger les boutons d'avancement d'une présentation différée est
   sans effet (non notée). */
export function instantiateMemoryAdvanced(definition, options = {}) {
  const instance = JSON.parse(JSON.stringify(definition));
  const rng = options.rng || Math.random;
  if (options.shuffleChoices !== false && Array.isArray(instance.choices) && instance.choices.length > 1) {
    const order = instance.choices.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    instance.choices = order.map((i) => instance.choices[i]);
    if (Array.isArray(instance.answer)) {
      instance.answer = instance.answer.map((a) => order.indexOf(a)).sort((a, b) => a - b);
    } else if (typeof instance.answer === 'number') {
      instance.answer = order.indexOf(instance.answer);
    }
  }
  instance.instantiated = true;
  return instance;
}
