// Banque Attention (étape 35) — exercices originaux, aucun item repris
// d'une batterie existante. Trois sous-modules :
//   A 'selective'   attention sélective : recherche de cibles/intrus,
//                   comparaison rapide, stimulus VISIBLE pendant la réponse
//                   (contrairement à la mémoire, rien n'est masqué) ;
//   B 'sustained'   attention soutenue : blocs de détection en série
//                   longue, paramétrés (params.trials) pour expansion
//                   essai par essai par le moteur ;
//   C 'flexibility' flexibilité : changement de règle, correspondance
//                   changeante, règle devenue obsolète, alternance.
//                   Chaque item porte ruleBefore/ruleAfter, trialType
//                   ('switch' | 'repeat') et previousRuleAnswer (index du
//                   choix conforme à l'ANCIENNE règle, null si 'repeat'),
//                   ce qui permet de mesurer la persévération
//                   (js/memory-attention.js).
//
// AVERTISSEMENT (exporté ci-dessous) : ces exercices d'entraînement ne
// sont PAS des mesures cliniques des fonctions exécutives ni de
// l'attention. Aucun diagnostic, aucun seuil, aucune norme.
//
// FORMAT : définitions concrètes au format de la banque existante
// (family 'speed' ; domain 'speed' pour sélective/soutenue, 'logic'
// pour la flexibilité — décision documentée dans js/memory-attention.js,
// radar 6 axes inchangé). Tous les items sont 'mcq' (choices + answer) :
// compatibles tels quels avec instantiate() actuel (family 'speed'
// convertit en 'speed-choice', corrigé par index) comme avec
// instantiateAttention() ci-dessous (mélange des choix + remappage de
// answer ET de previousRuleAnswer). Le stimulus reste visible : il est
// dans la consigne (prompt) et recopié dans params.stimulusText pour un
// rendu dédié éventuel du coordinateur. recommendedSec = cible de
// rapidité indicative ; aucun timeLimitSec imposé ici (le coordinateur
// peut brancher params.targetSec en limite par question s'il le décide).
// Niveaux Facile→Expert ; l'enfant ne sert que Facile/Intermédiaire.

export const ATTENTION_CLINICAL_WARNING =
  'Ces exercices d’attention et de flexibilité sont des entraînements : ' +
  'ils ne mesurent pas cliniquement les fonctions exécutives ou l’attention, ' +
  'ne posent aucun diagnostic et ne sont comparés à aucune norme. ' +
  'Un résultat faible ou variable peut tenir à la fatigue, à l’écran, ' +
  'à la familiarité avec l’exercice ou à bien d’autres facteurs.';

export const ATTENTION_MODULES = [
  { id: 'selective', label: 'Attention sélective', domain: 'speed', description: 'Trouver une cible ou un intrus parmi des distracteurs, stimulus visible.' },
  { id: 'sustained', label: 'Attention soutenue', domain: 'speed', description: 'Détecter des cibles rares dans une série longue, sans relâcher.' },
  { id: 'flexibility', label: 'Flexibilité cognitive', domain: 'logic', description: 'Appliquer une nouvelle règle et abandonner l’ancienne.' },
];

const LABEL = Object.fromEntries(ATTENTION_MODULES.map((m) => [m.id, m.label]));
const DOMAIN = Object.fromEntries(ATTENTION_MODULES.map((m) => [m.id, m.domain]));
const C = (labels) => labels.map((label) => ({ label }));

const A = (id, level, attentionModule, prompt, choices, answer, explanation, extra = {}) => ({
  id, family: 'speed', domain: DOMAIN[attentionModule], type: 'mcq', level,
  category: LABEL[attentionModule], subcategory: LABEL[attentionModule],
  attentionModule, generator: 'attention', prompt,
  choices: C(choices), answer, explanation, ...extra,
});

/* ---------- A. Attention sélective ---------- */
const SELECTIVE_ITEMS = [
  A('att-sel-01', 'Facile', 'selective',
    'Combien de fois la lettre K apparaît-elle dans cette série ? Réponds le plus vite possible.\nK  M  A  K  T  R  K  B  K',
    ['3 fois', '4 fois', '5 fois', '6 fois'], 1,
    'Recherche sélective d’une cible : la lettre K apparaît 4 fois.',
    { recommendedSec: 15, params: { kind: 'count-target', target: 'K', stimulusText: 'K M A K T R K B K', expectedCount: 4, targetSec: 15 } }),
  A('att-sel-02', 'Facile', 'selective',
    'Un symbole diffère des autres dans cette rangée. À quelle position se trouve l’intrus ?\n●  ●  ●  ○  ●  ●',
    ['À la 2e position', 'À la 3e position', 'À la 4e position', 'À la 5e position'], 2,
    'Détection d’intrus : le cercle vide ○ est à la 4e position, au milieu de cercles pleins ●.',
    { recommendedSec: 12, params: { kind: 'intruder', stimulusText: '● ● ● ○ ● ●', intruderPosition: 4, targetSec: 12 } }),
  A('att-sel-03', 'Facile', 'selective',
    'Le symbole cible ★ est-il présent dans cette rangée ? Réponds le plus vite possible.\n▲  ●  ■  ◆  ●  ▲',
    ['Oui, il est présent', 'Non, il est absent'], 1,
    'Recherche de cible : l’étoile ★ est absente de la rangée.',
    { recommendedSec: 10, params: { kind: 'target-present', target: '★', stimulusText: '▲ ● ■ ◆ ● ▲', present: false, targetSec: 10 } }),
  A('att-sel-04', 'Intermédiaire', 'selective',
    'Combien de fois le mot « mangue » apparaît-il dans cette liste du marché ?\nmangue · banane · mangue · orange · mangue · banane · citron · mangue',
    ['3 fois', '5 fois', '4 fois', '6 fois'], 2,
    'Recherche sélective d’un mot cible parmi des fruits voisins : « mangue » apparaît 4 fois.',
    { recommendedSec: 18, params: { kind: 'count-target', target: 'mangue', stimulusText: 'mangue banane mangue orange mangue banane citron mangue', expectedCount: 4, targetSec: 18 } }),
  A('att-sel-05', 'Intermédiaire', 'selective',
    'Ces deux codes sont-ils strictement identiques ? Réponds le plus vite possible.\nK7M2P9      K7M2Q9',
    ['Identiques', 'Différents'], 1,
    'Comparaison rapide : le 5e caractère diffère, P dans le premier code et Q dans le second.',
    { recommendedSec: 12, params: { kind: 'compare', stimulusText: 'K7M2P9 / K7M2Q9', identical: false, targetSec: 12 } }),
  A('att-sel-06', 'Intermédiaire', 'selective',
    'Un mot ne va pas avec les autres dans cette liste. Lequel est l’intrus ?\nmangue · banane · orange · marteau · ananas · citron',
    ['Banane', 'Orange', 'Marteau', 'Ananas'], 2,
    'Détection d’intrus sémantique : le marteau est un outil, les autres mots sont des fruits.',
    { recommendedSec: 12, params: { kind: 'intruder', stimulusText: 'mangue banane orange marteau ananas citron', intruder: 'marteau', targetSec: 12 } }),
  A('att-sel-07', 'Difficile', 'selective',
    'Combien d’étoiles pleines ★ y a-t-il dans cette grille ? Les étoiles vides ☆ ne comptent pas.\n★ ☆ ★ ☆ ☆\n☆ ☆ ★ ☆ ★\n★ ☆ ☆ ★ ☆',
    ['5 étoiles', '6 étoiles', '7 étoiles', '8 étoiles'], 1,
    'Recherche visuelle avec distracteurs très proches : 2 étoiles pleines par ligne, soit 6 au total.',
    { recommendedSec: 25, params: { kind: 'count-target', target: '★', stimulusText: '★☆★☆☆ ☆☆★☆★ ★☆☆★☆', expectedCount: 6, targetSec: 25 } }),
  A('att-sel-08', 'Difficile', 'selective',
    'Combien de fois la paire « 7K » (un 7 juste avant un K) apparaît-elle dans cette série ?\n7 K 3 M 7 K 9 P 7 K 2 K 7',
    ['2 fois', '4 fois', '3 fois', '5 fois'], 2,
    'Recherche d’une paire cible : « 7K » apparaît 3 fois ; le « K7 » final est dans l’autre sens et ne compte pas.',
    { recommendedSec: 25, params: { kind: 'count-pair', target: '7K', stimulusText: '7K3M7K9P7K2K7', expectedCount: 3, targetSec: 25 } }),
  A('att-sel-09', 'Difficile', 'selective',
    'Compare les deux listes de prix. Quel article a changé de prix entre la liste A et la liste B ?\nListe A : riz 250 · huile 400 · savon 60 · sucre 90\nListe B : riz 250 · huile 450 · savon 60 · sucre 90',
    ['Le riz', 'Le savon', 'Le sucre', 'L’huile'], 3,
    'Comparaison rapide de listes : seule l’huile passe de 400 à 450 gourdes.',
    { recommendedSec: 25, params: { kind: 'compare', stimulusText: 'A: riz 250, huile 400, savon 60, sucre 90 / B: riz 250, huile 450, savon 60, sucre 90', changed: 'huile', targetSec: 25 } }),
  A('att-sel-10', 'Expert', 'selective',
    'Combien de fois la lettre « a » (majuscule ou minuscule) apparaît-elle dans cette phrase ?\n« Naika achète des bananes au marché de Delmas »',
    ['7 fois', '8 fois', '9 fois', '10 fois'], 1,
    'Recherche sélective dans un texte : Naika (2), achète (1), bananes (2), au (1), marché (1), Delmas (1), soit 8 fois.',
    { recommendedSec: 30, params: { kind: 'count-target', target: 'a', stimulusText: 'Naika achète des bananes au marché de Delmas', expectedCount: 8, targetSec: 30 } }),
  A('att-sel-11', 'Expert', 'selective',
    'Le chiffre 0 (zéro) est-il présent parmi ces lettres O et Q ? Réponds le plus vite possible.\nO O O Q O O 0 O O Q O',
    ['Oui, il est présent', 'Non, il est absent'], 0,
    'Cible presque identique aux distracteurs : un zéro se cache à la 7e position, entre des O et des Q.',
    { recommendedSec: 15, params: { kind: 'target-present', target: '0', stimulusText: 'OOOQOO0OOQO', present: true, targetSec: 15 } }),
  A('att-sel-12', 'Expert', 'selective',
    'Combien de nombres pairs y a-t-il dans cette série ? Réponds le plus vite possible sans te tromper.\n14 · 7 · 22 · 9 · 30 · 15 · 8 · 41 · 26 · 11 · 18 · 5',
    ['5 nombres pairs', '7 nombres pairs', '6 nombres pairs', '8 nombres pairs'], 2,
    'Sélection selon un critère : 14, 22, 30, 8, 26 et 18 sont pairs, soit 6 nombres.',
    { recommendedSec: 30, params: { kind: 'count-criterion', target: 'pair', stimulusText: '14 7 22 9 30 15 8 41 26 11 18 5', expectedCount: 6, targetSec: 30 } }),
];

/* ---------- B. Attention soutenue : blocs de détection paramétrés ----------
   Chaque définition est un BLOC : params.trials décrit la série essai par
   essai ({index, stimulus, isTarget, correctResponse}) pour que le moteur
   puisse la présenter en défilement (une réponse cible/non-cible par
   essai, temps par essai) ; sans cette expansion, la définition reste
   utilisable telle quelle en question de comptage de cibles.
   Séries déterministes (graine fixe) : même série à chaque chargement,
   nombre exact de cibles garanti par construction. isiMs = intervalle
   suggéré entre essais, responseWindowMs = fenêtre de réponse suggérée,
   à brancher par le coordinateur ; targetRate = proportion de cibles. */
function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function makeTrials({ seed, length, target, distractors, targetCount }) {
  const rng = seededRng(seed);
  const items = [
    ...Array.from({ length: targetCount }, () => target),
    ...Array.from({ length: length - targetCount }, (_, i) => distractors[i % distractors.length]),
  ];
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.map((stimulus, index) => ({
    index, stimulus, isTarget: stimulus === target,
    correctResponse: stimulus === target ? 'target' : 'non-target',
  }));
}
const SUSTAINED_SPECS = [
  { id: 'att-sus-01', level: 'Facile', seed: 1101, length: 12, target: 'K', targetLabel: 'la lettre K', distractors: ['M', 'R', 'T', 'B', 'P'], targetCount: 3, isiMs: 1500, choices: ['2 fois', '3 fois', '4 fois', '5 fois'], answer: 1 },
  { id: 'att-sus-02', level: 'Facile', seed: 1102, length: 12, target: '★', targetLabel: 'l’étoile pleine ★', distractors: ['☆', '▲', '●', '■'], targetCount: 3, isiMs: 1500, choices: ['4 fois', '2 fois', '3 fois', '5 fois'], answer: 2 },
  { id: 'att-sus-03', level: 'Intermédiaire', seed: 2201, length: 20, target: 'K', targetLabel: 'la lettre K', distractors: ['M', 'R', 'T', 'B', 'P', 'N'], targetCount: 5, isiMs: 1200, choices: ['4 fois', '6 fois', '5 fois', '7 fois'], answer: 2 },
  { id: 'att-sus-04', level: 'Intermédiaire', seed: 2202, length: 20, target: 'mangue', targetLabel: 'le mot « mangue »', distractors: ['banane', 'orange', 'citron', 'ananas', 'goyave'], targetCount: 5, isiMs: 1400, choices: ['5 fois', '4 fois', '6 fois', '3 fois'], answer: 0 },
  { id: 'att-sus-05', level: 'Difficile', seed: 3301, length: 30, target: '◆', targetLabel: 'le losange plein ◆', distractors: ['◇', '▲', '●', '■', '★'], targetCount: 7, isiMs: 1000, choices: ['6 fois', '8 fois', '5 fois', '7 fois'], answer: 3 },
  { id: 'att-sus-06', level: 'Difficile', seed: 3302, length: 30, target: 'R', targetLabel: 'la lettre R', distractors: ['P', 'B', 'K', 'M', 'N', 'T'], targetCount: 7, isiMs: 1000, choices: ['7 fois', '6 fois', '8 fois', '9 fois'], answer: 0 },
  { id: 'att-sus-07', level: 'Expert', seed: 4401, length: 40, target: 'K', targetLabel: 'la lettre K', distractors: ['M', 'R', 'T', 'B', 'P', 'N', 'X'], targetCount: 9, isiMs: 800, choices: ['8 fois', '10 fois', '9 fois', '11 fois'], answer: 2 },
  { id: 'att-sus-08', level: 'Expert', seed: 4402, length: 40, target: 'riz', targetLabel: 'le mot « riz »', distractors: ['mais', 'haricot', 'huile', 'sucre', 'cafe', 'savon'], targetCount: 9, isiMs: 900, choices: ['10 fois', '9 fois', '8 fois', '11 fois'], answer: 1 },
];
const SUSTAINED_ITEMS = SUSTAINED_SPECS.map((spec) => {
  const trials = makeTrials(spec);
  const series = trials.map((t) => t.stimulus).join('  ·  ');
  return A(spec.id, spec.level, 'sustained',
    `Série longue de détection : parcours toute la série sans relâcher ton attention. Combien de fois ${spec.targetLabel} apparaît-il au total ?\n${series}`,
    spec.choices, spec.answer,
    `Attention soutenue sur ${spec.length} éléments : la cible apparaît ${spec.targetCount} fois. En mode défilement, chaque élément est un essai cible/non-cible.`,
    {
      recommendedSec: Math.round(spec.length * 1.5),
      params: {
        kind: 'sustained-block', sustained: true, seriesLength: spec.length,
        target: spec.target, targetCount: spec.targetCount,
        targetRate: spec.targetCount / spec.length,
        isiMs: spec.isiMs, responseWindowMs: spec.isiMs,
        trialPrompt: `Réponds « Cible » dès que tu vois ${spec.targetLabel}, sinon « Pas cible ».`,
        stimulusText: series, trials,
      },
    });
});

/* ---------- C. Flexibilité : appliquer la NOUVELLE règle ----------
   Items 'switch' : la règle vient de changer ; previousRuleAnswer est
   l'index du choix que l'ancienne règle aurait donné (toujours différent
   de la bonne réponse : chaque item switch est une opportunité de
   persévération mesurable). Items 'repeat' : la règle ne change pas
   (contrôles pour le coût de changement) ; previousRuleAnswer = null. */
const F = (id, level, prompt, choices, answer, explanation, meta, extra = {}) =>
  A(id, level, 'flexibility', prompt, choices, answer, explanation, { ...meta, ...extra });

const FLEXIBILITY_ITEMS = [
  F('att-fle-01', 'Facile',
    'Jeu de classement. Au début, la règle était la FORME : cercle → boîte 1, carré → boîte 2. Maintenant, la règle change : on classe selon la COULEUR : rouge → boîte 1, bleu → boîte 2. Où va ce carré rouge ?',
    ['Boîte 1', 'Boîte 2'], 0,
    'Nouvelle règle (couleur) : rouge → boîte 1. L’ancienne règle (forme) aurait envoyé le carré en boîte 2.',
    { ruleBefore: 'forme : cercle→1, carré→2', ruleAfter: 'couleur : rouge→1, bleu→2', trialType: 'switch', switchTrial: true, previousRuleAnswer: 1 },
    { figure: { kind: 'shape', shape: 'square', color: '#e53935', fill: 'solid' }, recommendedSec: 20 }),
  F('att-fle-02', 'Facile',
    'Jeu de classement. La règle reste la même qu’avant : on classe selon la COULEUR : rouge → boîte 1, bleu → boîte 2. Où va ce cercle bleu ?',
    ['Boîte 1', 'Boîte 2'], 1,
    'Règle inchangée (couleur) : bleu → boîte 2. Item de contrôle sans changement de règle.',
    { ruleBefore: 'couleur : rouge→1, bleu→2', ruleAfter: 'couleur : rouge→1, bleu→2', trialType: 'repeat', switchTrial: false, previousRuleAnswer: null },
    { figure: { kind: 'shape', shape: 'circle', color: '#1e88e5', fill: 'solid' }, recommendedSec: 15 }),
  F('att-fle-03', 'Facile',
    'Jeu de classement. Au début, la règle était la TAILLE : grand → boîte 1, petit → boîte 2. Maintenant, la règle change : on classe selon la FORME : cercle → boîte 1, carré → boîte 2. Où va ce grand carré ?',
    ['Boîte 1', 'Boîte 2'], 1,
    'Nouvelle règle (forme) : carré → boîte 2. L’ancienne règle (taille) aurait envoyé ce grand élément en boîte 1.',
    { ruleBefore: 'taille : grand→1, petit→2', ruleAfter: 'forme : cercle→1, carré→2', trialType: 'switch', switchTrial: true, previousRuleAnswer: 0 },
    { figure: { kind: 'shape', shape: 'square', color: '#43a047', fill: 'solid', size: 1.3 }, recommendedSec: 20 }),
  F('att-fle-04', 'Intermédiaire',
    'Jeu de classement de mots. Au début, la règle était : animal → boîte 1, objet → boîte 2. Maintenant, la règle change : mot qui commence par une voyelle → boîte 1, mot qui commence par une consonne → boîte 2. Où va le mot « chat » ?',
    ['Boîte 1', 'Boîte 2'], 1,
    'Nouvelle règle (première lettre) : « chat » commence par une consonne → boîte 2. L’ancienne règle (animal) aurait donné la boîte 1.',
    { ruleBefore: 'catégorie : animal→1, objet→2', ruleAfter: 'initiale : voyelle→1, consonne→2', trialType: 'switch', switchTrial: true, previousRuleAnswer: 0 },
    { recommendedSec: 20, params: { stimulusText: 'chat' } }),
  F('att-fle-05', 'Intermédiaire',
    'Jeu des nombres acceptés. La règle reste la même qu’avant : on accepte les nombres PAIRS. Le nombre 18 est-il accepté ?',
    ['Oui, accepté', 'Non, refusé'], 0,
    'Règle inchangée : 18 est pair, il est accepté. Item de contrôle sans changement.',
    { ruleBefore: 'pairs acceptés', ruleAfter: 'pairs acceptés', trialType: 'repeat', switchTrial: false, previousRuleAnswer: null },
    { recommendedSec: 12, params: { stimulusText: '18' } }),
  F('att-fle-06', 'Intermédiaire',
    'Jeu des nombres acceptés. Au début, la règle était : on accepte les nombres PAIRS. Maintenant, la règle change : on accepte seulement les MULTIPLES DE 3. Le nombre 14 est-il accepté ?',
    ['Oui, accepté', 'Non, refusé'], 1,
    'Nouvelle règle : 14 n’est pas un multiple de 3, il est refusé. L’ancienne règle (pair) l’aurait accepté : c’est le piège de persévération.',
    { ruleBefore: 'pairs acceptés', ruleAfter: 'multiples de 3 acceptés', trialType: 'switch', switchTrial: true, previousRuleAnswer: 0 },
    { recommendedSec: 18, params: { stimulusText: '14' } }),
  F('att-fle-07', 'Difficile',
    'Jeu de classement en alternance : les règles alternent à chaque essai — essai 1 : FORME (cercle → boîte 1, carré → boîte 2), essai 2 : COULEUR (rouge → boîte 1, bleu → boîte 2), essai 3 : FORME, et ainsi de suite. Nous sommes à l’essai 4. Où va ce carré rouge ?',
    ['Boîte 1', 'Boîte 2'], 0,
    'Alternance : l’essai 4 suit la règle COULEUR, rouge → boîte 1. Rester sur la règle de l’essai 3 (forme) enverrait le carré en boîte 2.',
    { ruleBefore: 'alternance, essai 3 : forme', ruleAfter: 'alternance, essai 4 : couleur', trialType: 'switch', switchTrial: true, previousRuleAnswer: 1 },
    { figure: { kind: 'shape', shape: 'square', color: '#e53935', fill: 'solid' }, recommendedSec: 30, params: { alternation: true, trialNumber: 4 } }),
  F('att-fle-08', 'Difficile',
    'Tri au marché. Au début, la règle était le PRIX : plus de 100 gourdes → panier A, 100 gourdes ou moins → panier B. Maintenant, la règle change : aliment → panier A, non-alimentaire → panier B. Où va une bougie à 150 gourdes ?',
    ['Panier A', 'Panier B'], 1,
    'Nouvelle règle (nature de l’article) : la bougie n’est pas un aliment → panier B. L’ancienne règle (prix) l’aurait mise au panier A.',
    { ruleBefore: 'prix : >100 gourdes→A, ≤100→B', ruleAfter: 'nature : aliment→A, non-alimentaire→B', trialType: 'switch', switchTrial: true, previousRuleAnswer: 0 },
    { recommendedSec: 25, params: { stimulusText: 'bougie : 150 gourdes' } }),
  F('att-fle-09', 'Difficile',
    'Jeu des nombres acceptés. La règle reste la même qu’avant : on accepte seulement les MULTIPLES DE 5. Le nombre 35 est-il accepté ?',
    ['Oui, accepté', 'Non, refusé'], 0,
    'Règle inchangée : 35 est un multiple de 5, il est accepté. Item de contrôle sans changement.',
    { ruleBefore: 'multiples de 5 acceptés', ruleAfter: 'multiples de 5 acceptés', trialType: 'repeat', switchTrial: false, previousRuleAnswer: null },
    { recommendedSec: 12, params: { stimulusText: '35' } }),
  F('att-fle-10', 'Expert',
    'Jeu des nombres acceptés. Au début, la règle était : accepté si le nombre est PAIR ET plus grand que 10. Maintenant, la règle change : accepté si le nombre est IMPAIR OU multiple de 3. Le nombre 14 est-il accepté ?',
    ['Oui, accepté', 'Non, refusé'], 1,
    'Nouvelle règle : 14 est pair (pas impair) et n’est pas multiple de 3, il est refusé. L’ancienne règle (pair et > 10) l’aurait accepté.',
    { ruleBefore: 'pair ET > 10', ruleAfter: 'impair OU multiple de 3', trialType: 'switch', switchTrial: true, previousRuleAnswer: 0 },
    { recommendedSec: 30, params: { stimulusText: '14' } }),
  F('att-fle-11', 'Expert',
    'Code symbole-chiffre. L’ancien code était : ★ = 3, ● = 5. Le code vient de changer : maintenant ★ = 7, ● = 5. Avec le NOUVEAU code, quel chiffre correspond à ★ ?',
    ['3', '5', '7', '9'], 2,
    'Correspondance changeante : dans le nouveau code, ★ vaut 7. Répondre 3 serait appliquer l’ancien code devenu obsolète.',
    { ruleBefore: 'ancien code : ★=3, ●=5', ruleAfter: 'nouveau code : ★=7, ●=5', trialType: 'switch', switchTrial: true, previousRuleAnswer: 0 },
    { recommendedSec: 20, params: { stimulusText: '★' } }),
  F('att-fle-12', 'Expert',
    'Jeu de classement de lettres. Au début, la règle était : voyelle → gauche, consonne → droite. Maintenant, la règle change : lettre avec une boucle fermée (comme A, B, D, O, P, Q, R) → gauche, lettre sans boucle fermée → droite. Où va la lettre E ?',
    ['À gauche', 'À droite'], 1,
    'Nouvelle règle (forme de la lettre) : E n’a pas de boucle fermée → à droite. L’ancienne règle (voyelle) l’aurait envoyée à gauche.',
    { ruleBefore: 'voyelle→gauche, consonne→droite', ruleAfter: 'boucle fermée→gauche, sans boucle→droite', trialType: 'switch', switchTrial: true, previousRuleAnswer: 0 },
    { recommendedSec: 30, params: { stimulusText: 'E' } }),
];

export const attentionBank = [...SELECTIVE_ITEMS, ...SUSTAINED_ITEMS, ...FLEXIBILITY_ITEMS];

/* Instanciation : copie profonde + mélange des choix avec remappage de
   answer ET de previousRuleAnswer (la persévération doit rester
   mesurable après mélange). options : { rng, shuffleChoices }. */
export function instantiateAttention(definition, options = {}) {
  const instance = JSON.parse(JSON.stringify(definition));
  const rng = options.rng || Math.random;
  if (options.shuffleChoices !== false && Array.isArray(instance.choices) && instance.choices.length > 1) {
    const order = instance.choices.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    instance.choices = order.map((i) => instance.choices[i]);
    if (typeof instance.answer === 'number') instance.answer = order.indexOf(instance.answer);
    if (typeof instance.previousRuleAnswer === 'number') {
      instance.previousRuleAnswer = order.indexOf(instance.previousRuleAnswer);
    }
  }
  instance.instantiated = true;
  return instance;
}
