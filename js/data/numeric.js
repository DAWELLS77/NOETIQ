// Banque Raisonnement numérique — exercices originaux.
// `calc` permet au script de vérification de recalculer chaque réponse.
const Q = (id, level, category, prompt, answer, explanation, extra = {}) => ({
  id, family: 'numeric', domain: 'numeric', type: 'numeric', level, category,
  prompt, answer, explanation, ...extra,
});
const MCQ = (id, level, category, prompt, choices, answer, explanation, extra = {}) => ({
  id, family: 'numeric', domain: 'numeric', type: 'mcq', level, category,
  prompt, choices: choices.map((label) => ({ label: String(label) })), answer, explanation, ...extra,
});

export const numericBank = [
  // ---------- Facile ----------
  Q('num-01', 'Facile', 'Suites', 'Complète la suite : 3, 6, 9, 12, …', 15,
    'On ajoute 3 à chaque fois : 12 + 3 = 15.', { calc: '12+3' }),
  Q('num-02', 'Facile', 'Calcul mental', 'Combien font 47 + 38 ?', 85,
    '47 + 38 = 85.', { calc: '47+38', timeLimitSec: 30 }),
  Q('num-03', 'Facile', 'Problèmes', 'Ketia a 5 paquets de 6 billes. Combien de billes a-t-elle en tout ?', 30,
    '5 × 6 = 30 billes.', { calc: '5*6', unit: 'billes' }),
  Q('num-04', 'Facile', 'Proportions', 'Si 2 kg de riz coûtent 500 gourdes, combien coûtent 5 kg au même prix ?', 1250,
    '1 kg coûte 250 gourdes, donc 5 kg coûtent 1 250 gourdes.', { calc: '500/2*5', unit: 'gourdes' }),
  Q('num-05', 'Facile', 'Suites', 'Complète la suite : 20, 17, 14, 11, …', 8,
    'On retire 3 à chaque fois : 11 − 3 = 8.', { calc: '11-3' }),
  MCQ('num-06', 'Facile', 'Relations entre nombres', 'Quel nombre est le plus grand ?',
    ['0,9', '0,09', '0,99', '0,909'], 2,
    '0,99 > 0,909 > 0,9 > 0,09.'),
  // ---------- Intermédiaire ----------
  Q('num-07', 'Intermédiaire', 'Suites', 'Complète la suite : 2, 6, 12, 20, 30, …', 42,
    'Les écarts augmentent de 2 : +4, +6, +8, +10, donc +12 → 42.', { calc: '30+12' }),
  Q('num-08', 'Intermédiaire', 'Calcul mental', 'Combien font 15 % de 240 ?', 36,
    '10 % de 240 = 24 et 5 % = 12, total 36.', { calc: '240*0.15', timeLimitSec: 45 }),
  Q('num-09', 'Intermédiaire', 'Problèmes', 'Un car parcourt 180 km en 2 h 30. Quelle est sa vitesse moyenne en km/h ?', 72,
    '180 ÷ 2,5 = 72 km/h.', { calc: '180/2.5', unit: 'km/h' }),
  Q('num-10', 'Intermédiaire', 'Proportions', 'Une recette pour 4 personnes demande 300 g de farine. Combien de grammes pour 6 personnes ?', 450,
    '300 × 6 ÷ 4 = 450 g.', { calc: '300*6/4', unit: 'g' }),
  Q('num-11', 'Intermédiaire', 'Raisonnement arithmétique', 'Je pense à un nombre, je le multiplie par 3, j’ajoute 7 et j’obtiens 40. Quel est ce nombre ?', 11,
    '(40 − 7) ÷ 3 = 11.', { calc: '(40-7)/3' }),
  Q('num-12', 'Intermédiaire', 'Relations entre nombres', 'Quel est le plus grand diviseur commun de 36 et 48 ?', 12,
    '36 = 12 × 3 et 48 = 12 × 4 ; 3 et 4 n’ont plus de diviseur commun, donc le PGCD est 12.', { calc: '12' }),
  // ---------- Difficile ----------
  Q('num-13', 'Difficile', 'Suites', 'Complète la suite : 1, 1, 2, 3, 5, 8, 13, …', 21,
    'Chaque terme est la somme des deux précédents : 8 + 13 = 21.', { calc: '8+13' }),
  Q('num-14', 'Difficile', 'Calcul mental', 'Combien font 97 × 6 ?', 582,
    '100 × 6 − 3 × 6 = 600 − 18 = 582.', { calc: '97*6', timeLimitSec: 45 }),
  Q('num-15', 'Difficile', 'Problèmes', 'Un père a 36 ans, son fils en a 8. Dans combien d’années le père aura-t-il exactement le double de l’âge de son fils ?', 20,
    'Dans 20 ans : père 56 ans, fils 28 ans, et 56 = 2 × 28.', { calc: '20', unit: 'ans' }),
  Q('num-16', 'Difficile', 'Proportions', 'Un prix de 8 000 gourdes augmente de 25 %, puis baisse de 20 %. Quel est le prix final en gourdes ?', 8000,
    '8 000 × 1,25 = 10 000, puis 10 000 × 0,8 = 8 000 gourdes.', { calc: '8000*1.25*0.8', unit: 'gourdes' }),
  Q('num-17', 'Difficile', 'Règles cachées', 'Si 3 ⊕ 4 = 25 et 5 ⊕ 2 = 29, que vaut 6 ⊕ 3 ? (Indice : carrés.)', 45,
    '3² + 4² = 9 + 16 = 25 ; 5² + 2² = 29 ; donc 6² + 3² = 36 + 9 = 45.', { calc: '36+9' }),
  Q('num-18', 'Difficile', 'Relations entre nombres', 'Combien de nombres entiers entre 1 et 100 sont divisibles par 7 ?', 14,
    '7, 14, …, 98 : 98 ÷ 7 = 14 nombres.', { calc: '14' }),
  // ---------- Expert ----------
  Q('num-19', 'Expert', 'Suites', 'Complète la suite : 3, 7, 16, 35, 74, …', 153,
    'Chaque terme = précédent × 2 + 1, puis × 2 + 2, × 2 + 3, × 2 + 4, donc × 2 + 5 : 74 × 2 + 5 = 153.', { calc: '74*2+5' }),
  Q('num-20', 'Expert', 'Calcul mental', 'Combien font 1 250 × 0,08 ?', 100,
    '1 250 × 8 = 10 000, divisé par 100 → 100.', { calc: '1250*0.08', timeLimitSec: 60 }),
  Q('num-21', 'Expert', 'Problèmes', 'Deux robinets remplissent un bassin : le premier seul en 4 h, le second seul en 12 h. En combien d’heures le bassin est-il rempli si on les ouvre ensemble ?', 3,
    'En 1 h ils remplissent 1/4 + 1/12 = 1/3 du bassin, donc 3 h en tout.', { calc: '1/(1/4+1/12)', unit: 'h' }),
  Q('num-22', 'Expert', 'Proportions', 'Un mélange contient 3 parts d’eau pour 2 parts de sirop. Dans 2,5 litres de mélange, combien de litres de sirop ?', 1,
    'Le sirop représente 2/5 du total : 2,5 × 2/5 = 1 litre.', { calc: '2.5*2/5', unit: 'litres', tolerance: 0.01 }),
  Q('num-23', 'Expert', 'Règles cachées', 'Si 2 ★ 3 = 13 et 4 ★ 5 = 41, que vaut 3 ★ 6 ? (Indice : carrés.)', 45,
    '2² + 3² = 13 ; 4² + 5² = 41 ; donc 3² + 6² = 9 + 36 = 45.', { calc: '9+36' }),
  Q('num-24', 'Expert', 'Raisonnement arithmétique', 'Un nombre à deux chiffres : la somme de ses chiffres vaut 11, et si on inverse ses chiffres, le nombre diminue de 27. Quel est ce nombre ?', 74,
    'Soit d le chiffre des dizaines et u celui des unités : d + u = 11 et (10d + u) − (10u + d) = 27, donc 9(d − u) = 27, d − u = 3. On obtient d = 7 et u = 4, soit 74. Vérification : 7 + 4 = 11 et 74 − 47 = 27.', { calc: '74' }),
];
