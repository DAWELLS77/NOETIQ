// Étape 58 — Système gamifié de 500 succès (« Ma collection »).
//
// Principes non négociables :
// - Les succès et l'XP sont un repère de motivation GRATUIT, sans
//   aucune valeur psychométrique : ils ne modifient JAMAIS
//   l'historique, les résultats, l'indice expérimental ni aucun
//   score. Aucun succès ne récompense un QI « gonflé », une valeur
//   personnelle, un abandon ou une réponse rapide au hasard (les
//   succès de vitesse exigent une précision élevée dans la série).
// - Module PUR (aucun import) : les conditions sont des métriques
//   calculées depuis les données réelles fournies par l'appelant
//   (historique d'évaluations, entraînement, laboratoire, état
//   d'entraînement, profil, pages visitées). La persistance vit dans
//   js/storage.js (clé dédiée 'achievements', incluse dans la
//   sauvegarde et la synchronisation), l'affichage et les
//   notifications dans js/views-achievements.js.
// - 500 succès générés par programme à partir de modèles de
//   conditions paramétrés (séries à seuils croissants), répartis sur
//   15 catégories (33 ou 34 par catégorie). Noms français originaux :
//   base propre à chaque série + palier en chiffres romains, unicité
//   vérifiée par tools/verify.mjs.
// - Seuils atteignables avec la banque et les historiques réels
//   (plafonds de conservation : 200 évaluations, 300 entraînements,
//   300 séries de laboratoire — tous les seuils restent en dessous).
//
// XP et niveaux (documenté, anti-farm) :
// - XP uniquement au déblocage d'un succès (selon sa rareté :
//   Commun 10, Rare 25, Épique 50, Légendaire 120, Mythique 300),
//   plus deux actions limitées : première évaluation terminée du
//   jour (+20 XP) et premier défi du jour terminé (+15 XP), avec un
//   plafond d'XP d'action de 35 XP par jour. Aucun XP pour répéter
//   une action déjà comptée le même jour, aucun XP pour abandonner
//   ou recommencer en boucle.
// - Courbe de niveaux : passer du niveau n au niveau n+1 coûte
//   100 + 50 × (n − 1) XP (niveau 1 → 2 : 100 XP ; 2 → 3 : 150 XP ;
//   10 → 11 : 550 XP…). Le total des 500 succès vaut un peu plus de
//   20 000 XP, soit environ le niveau 28–30 sans XP d'action.

export const ACHIEVEMENT_CATEGORIES = [
  { id: 'premiers-pas', name: 'Premiers pas', icon: '🌱' },
  { id: 'logique', name: 'Raisonnement logique', icon: '🧩' },
  { id: 'numerique', name: 'Raisonnement numérique', icon: '🔢' },
  { id: 'verbal', name: 'Raisonnement verbal', icon: '📚' },
  { id: 'spatial', name: 'Raisonnement spatial', icon: '🧭' },
  { id: 'memoire', name: 'Mémoire', icon: '🧠' },
  { id: 'attention', name: 'Attention', icon: '🎯' },
  { id: 'vitesse', name: 'Vitesse de traitement', icon: '⚡' },
  { id: 'perseverance', name: 'Persévérance', icon: '🏔️' },
  { id: 'regularite', name: 'Régularité', icon: '📅' },
  { id: 'quotidiens', name: 'Défis quotidiens', icon: '☀️' },
  { id: 'hebdomadaires', name: 'Défis hebdomadaires', icon: '🗓️' },
  { id: 'progression', name: 'Progression personnelle', icon: '📈' },
  { id: 'maitrise', name: 'Maîtrise des exercices', icon: '🏆' },
  { id: 'collection', name: 'Collection et exploration', icon: '💎' },
];

/* Rareté identifiable autrement que par la couleur : libellé +
   symbole distinct (◆ ★ ✦ ♛ ✧) affichés partout. */
export const RARITIES = [
  { id: 'commun', name: 'Commun', symbol: '◆', xp: 10 },
  { id: 'rare', name: 'Rare', symbol: '★', xp: 25 },
  { id: 'epique', name: 'Épique', symbol: '✦', xp: 50 },
  { id: 'legendaire', name: 'Légendaire', symbol: '♛', xp: 120 },
  { id: 'mythique', name: 'Mythique', symbol: '✧', xp: 300 },
];
const RARITY_BY_CODE = { c: 'commun', r: 'rare', e: 'epique', l: 'legendaire', m: 'mythique' };
export function rarityById(id) {
  return RARITIES.find((r) => r.id === id) || RARITIES[0];
}

export const ACHIEVEMENTS_DISCLAIMER =
  'Les succès, l’XP et les niveaux sont de simples repères de motivation, ' +
  'entièrement gratuits : ils ne mesurent ni un QI ni une valeur personnelle, ' +
  'et ils ne modifient jamais tes résultats, ton historique ni ton indice expérimental.';

/* ---------- Génération des 500 succès ----------
   Une série = un modèle de condition paramétré : une métrique réelle,
   des seuils strictement croissants, une rareté par palier (codes
   c/r/e/l/m), un nom de base original et une description courte.
   `secretFrom` : les paliers à partir de cet index sont secrets
   (silhouette + indice avant déblocage). */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'];
const SERIES = [];
function S(cat, slug, metric, thresholds, base, desc, rarities, opts = {}) {
  SERIES.push({ cat, slug, metric, thresholds, base, desc, rarities, ...opts });
}
const pctDesc = (what) => (t) => `Atteindre au moins ${t} % de réussite ${what}.`;

/* --- Premiers pas (34) --- */
S('premiers-pas', 'evaluations', 'evalCount', [1, 2, 3, 5], 'Premier parcours',
  (t) => (t === 1 ? 'Terminer une première évaluation.' : `Terminer au moins ${t} évaluations.`), 'cccr');
S('premiers-pas', 'entrainements', 'trainingCount', [1, 2, 3, 5], 'Première foulée',
  (t) => (t === 1 ? 'Terminer une première série d’entraînement.' : `Terminer au moins ${t} séries d’entraînement.`), 'cccr');
S('premiers-pas', 'laboratoire', 'labCount', [1, 2, 3], 'Porte du laboratoire',
  (t) => (t === 1 ? 'Terminer une première série de laboratoire.' : `Terminer au moins ${t} séries de laboratoire.`), 'ccr');
S('premiers-pas', 'bonnes-reponses', 'totalCorrect', [1, 10, 25, 50], 'Première étincelle',
  (t) => (t === 1 ? 'Donner une première bonne réponse.' : `Cumuler au moins ${t} bonnes réponses, tous exercices confondus.`), 'cccr');
S('premiers-pas', 'jours-actifs', 'activeDays', [1, 2, 3], 'Jour nouveau',
  (t) => (t === 1 ? 'Être actif un premier jour.' : `Être actif au moins ${t} jours différents.`), 'ccr');
S('premiers-pas', 'domaines-decouverts', 'domainsWithCorrect', [1, 2, 3, 4, 5, 6], 'Tour des domaines',
  (t) => `Réussir au moins un exercice dans ${t} domaine${t > 1 ? 's' : ''} cognitif${t > 1 ? 's' : ''} différent${t > 1 ? 's' : ''}.`,
  'ccccre', { secretFrom: 5, hint: 'Indice : aucun domaine ne devrait rester inexploré.' });
S('premiers-pas', 'pages-visitees', 'visitedCount', [3, 5], 'Curieux de passage',
  (t) => `Visiter au moins ${t} pages différentes de NOETIQ.`, 'cr');
S('premiers-pas', 'defi-du-jour', 'dailyDistinctDays', [1], 'Rendez-vous du matin',
  () => 'Terminer les exercices du jour une première fois.', 'c');
S('premiers-pas', 'defi-progressif', 'challengeCompletions', [1], 'Premier défi relevé',
  () => 'Terminer un premier défi progressif d’entraînement.', 'r');
S('premiers-pas', 'defi-laboratoire', 'labChallengeCount', [1], 'Expérience tentée',
  () => 'Terminer un premier défi spécial du laboratoire.', 'r');
S('premiers-pas', 'profil', 'profileSet', [1], 'Nom sur la porte',
  () => 'Choisir un surnom dans ton profil.', 'c');
S('premiers-pas', 'collection', 'visitedCollection', [1], 'Coffre ouvert',
  () => 'Ouvrir ta page « Ma collection » une première fois.', 'c');
S('premiers-pas', 'sessions', 'totalSessions', [1, 5, 10], 'Mise en route',
  (t) => (t === 1 ? 'Terminer une première session, tous types confondus.' : `Terminer au moins ${t} sessions, tous types confondus.`), 'ccr');

/* --- Catégories par domaine : même modèle, seuils adaptés à la
   banque réelle (sous-catégories disponibles par domaine). --- */
function domainSeries(cat, domain, label, subThresholds, opts = {}) {
  const names = opts.names;
  S(cat, 'bonnes-reponses', `domainCorrect.${domain}`, [10, 25, 50, 100, 200, 350, 550, 800],
    names.correct, (t) => `Cumuler au moins ${t} bonnes réponses en ${label}.`, 'cccrrrem');
  S(cat, 'sessions', `domainSessions.${domain}`, [3, 10, 25, 50],
    names.sessions, (t) => `Faire au moins ${t} sessions contenant des exercices de ${label}.`, 'cccr');
  S(cat, 'meilleure-serie', `domainBest.${domain}`, [60, 70, 80, 90, 100],
    names.best, pctDesc(`en ${label} dans une même session (au moins 3 exercices du domaine)`), 'ccrel');
  S(cat, 'series-parfaites', `domainPerfectSessions.${domain}`, [1, 3, 5, 10, 20],
    names.perfect, (t) => (t === 1
      ? `Réussir tous les exercices de ${label} d’une session (au moins 3 exercices).`
      : `Réussir tous les exercices de ${label} dans au moins ${t} sessions (au moins 3 exercices par session).`),
    'ccrel', { secretFrom: 4, hint: `Indice : la perfection répétée en ${label} laisse une trace.` });
  S(cat, 'sous-categories', `distinctSubCorrect.${domain}`, subThresholds,
    names.subs, (t) => `Réussir des exercices d’au moins ${t} sous-catégories différentes de ${label}.`,
    'ccrre'.slice(0, subThresholds.length).padEnd(subThresholds.length, 'e'));
  S(cat, 'niveau-expert', `domainExpertCorrect.${domain}`, [5, 15, 30, 60],
    names.expert, (t) => `Cumuler au moins ${t} bonnes réponses de niveau Expert en ${label}.`,
    'rrel', { secretFrom: 3, hint: `Indice : les exercices Expert de ${label} réservent une surprise.` });
  S(cat, 'precision', `domainAccuracy.${domain}`, [70, 80, 90],
    names.accuracy, (t) => `Atteindre au moins ${t} % de réussite globale en ${label} (au moins 50 exercices du domaine).`,
    'rel', { secretFrom: 2, hint: `Indice : une précision durable en ${label} finit par se remarquer.` });
}
domainSeries('logique', 'logic', 'raisonnement logique', [3, 6, 9, 12, 14], {
  names: {
    correct: 'Cartographe des motifs', sessions: 'Veilleur de suites', best: 'Œil de la matrice',
    perfect: 'Sans faute logique', subs: 'Explorateur de règles', expert: 'Dompteur de paradoxes',
    accuracy: 'Précision déductive',
  },
});
domainSeries('numerique', 'numeric', 'raisonnement numérique', [2, 4, 5, 6, 7], {
  names: {
    correct: 'Compteur d’étoiles', sessions: 'Marcheur de nombres', best: 'Calcul en pleine lumière',
    perfect: 'Arithmétique impeccable', subs: 'Voyageur des proportions', expert: 'Maître des suites',
    accuracy: 'Justesse numérique',
  },
});
domainSeries('spatial', 'spatial', 'raisonnement spatial', [2, 4, 5, 6, 7], {
  names: {
    correct: 'Sculpteur mental', sessions: 'Tourneur de volumes', best: 'Regard en trois dimensions',
    perfect: 'Rotation parfaite', subs: 'Arpenteur de formes', expert: 'Architecte invisible',
    accuracy: 'Précision spatiale',
  },
});
domainSeries('memoire', 'memory', 'mémoire', [3, 6, 9, 12, 14], {
  names: {
    correct: 'Gardien des échos', sessions: 'Veilleur de souvenirs', best: 'Rappel en pleine lumière',
    perfect: 'Mémoire sans faille', subs: 'Collectionneur d’empreintes', expert: 'Empan de légende',
    accuracy: 'Fidélité du rappel',
  },
});
/* Verbal : 33 (une sous-catégorie de moins, banque plus étroite). */
domainSeries('verbal', 'verbal', 'raisonnement verbal', [2, 4, 6, 7], {
  names: {
    correct: 'Tisseur de mots', sessions: 'Lecteur assidu', best: 'Verbe en pleine lumière',
    perfect: 'Langage impeccable', subs: 'Explorateur du vocabulaire', expert: 'Orfèvre des analogies',
    accuracy: 'Justesse verbale',
  },
});

/* --- Attention (33) --- */
S('attention', 'bonnes-reponses', 'attentionCorrect', [10, 25, 50, 100, 200, 350, 550],
  'Sentinelle éveillée', (t) => `Cumuler au moins ${t} bonnes réponses dans des exercices d’attention.`, 'cccrrrl');
S('attention', 'sessions', 'attentionSessions', [3, 10, 25, 50],
  'Poste de vigilance', (t) => `Faire au moins ${t} sessions contenant des exercices d’attention.`, 'cccr');
S('attention', 'meilleure-serie', 'attentionBest', [60, 70, 80, 90, 100],
  'Focalisation nette', pctDesc('en attention dans une même session (au moins 3 exercices d’attention)'), 'ccrel');
S('attention', 'series-parfaites', 'attentionPerfectSessions', [1, 3, 5, 10],
  'Attention sans distraction', (t) => (t === 1
    ? 'Réussir tous les exercices d’attention d’une session (au moins 3 exercices).'
    : `Réussir tous les exercices d’attention dans au moins ${t} sessions (au moins 3 exercices par session).`),
  'ccre', { secretFrom: 3, hint: 'Indice : ne rien laisser échapper, plusieurs fois.' });
S('attention', 'modules', 'attentionModulesDistinct', [1, 2, 3],
  'Trois regards', (t) => `Réussir des exercices d’au moins ${t} module${t > 1 ? 's' : ''} d’attention différent${t > 1 ? 's' : ''} (sélective, soutenue, flexibilité).`,
  'cre', { secretFrom: 2, hint: 'Indice : sélective, soutenue, flexible… les trois regards.' });
S('attention', 'sous-categories', 'attentionSubDistinct', [2, 3, 4, 5],
  'Œil du guetteur', (t) => `Réussir des exercices d’au moins ${t} types d’attention différents.`, 'ccrr');
S('attention', 'precision', 'attentionAccuracy', [70, 80, 90],
  'Vigilance précise', (t) => `Atteindre au moins ${t} % de réussite globale en attention (au moins 50 exercices d’attention).`,
  'rel', { secretFrom: 2, hint: 'Indice : une vigilance durable finit par se remarquer.' });
S('attention', 'niveau-expert', 'attentionExpertCorrect', [5, 15, 30],
  'Guet de haute volée', (t) => `Cumuler au moins ${t} bonnes réponses de niveau Expert en attention.`, 'cre');

/* --- Vitesse de traitement (33) : jamais la vitesse sans précision. --- */
S('vitesse', 'bonnes-reponses', 'domainCorrect.speed', [10, 25, 50, 100, 200, 350, 550, 800],
  'Éclair maîtrisé', (t) => `Cumuler au moins ${t} bonnes réponses en vitesse de traitement.`, 'cccrrrem');
S('vitesse', 'sessions', 'domainSessions.speed', [3, 10, 25, 50],
  'Coureur de symboles', (t) => `Faire au moins ${t} sessions contenant des exercices de vitesse.`, 'cccr');
S('vitesse', 'meilleure-serie', 'domainBest.speed', [60, 70, 80, 90, 100],
  'Réflexe en pleine lumière', pctDesc('en vitesse dans une même session (au moins 3 exercices du domaine)'), 'ccrel');
S('vitesse', 'series-parfaites', 'domainPerfectSessions.speed', [1, 3, 5, 10, 20],
  'Vitesse impeccable', (t) => (t === 1
    ? 'Réussir tous les exercices de vitesse d’une session (au moins 3 exercices).'
    : `Réussir tous les exercices de vitesse dans au moins ${t} sessions (au moins 3 exercices par session).`), 'ccrel');
S('vitesse', 'series-rapides-precises', 'speedQualitySessions', [1, 3, 5, 10, 20],
  'Vite et juste', (t) => (t === 1
    ? 'Terminer une session de vitesse précise et rapide : au moins 6 exercices de vitesse, au moins 80 % de réussite et 6 secondes en moyenne au plus par bonne réponse.'
    : `Terminer au moins ${t} sessions de vitesse précises et rapides (au moins 6 exercices de vitesse, 80 % de réussite, 6 secondes en moyenne au plus par bonne réponse).`),
  'crrel', { secretFrom: 3, hint: 'Indice : aller vite ne suffit pas, il faut aussi viser juste.' });
S('vitesse', 'niveau-expert', 'domainExpertCorrect.speed', [5, 15, 30],
  'Foudre réfléchie', (t) => `Cumuler au moins ${t} bonnes réponses de niveau Expert en vitesse.`, 'cre');
S('vitesse', 'precision', 'domainAccuracy.speed', [70, 80, 90],
  'Rapidité fiable', (t) => `Atteindre au moins ${t} % de réussite globale en vitesse (au moins 50 exercices du domaine).`,
  'rel', { secretFrom: 2, hint: 'Indice : la fiabilité compte autant que la rapidité.' });

/* --- Persévérance (33) --- */
S('perseverance', 'sessions', 'totalSessions', [25, 50, 100, 200, 350, 500],
  'Longue marche', (t) => `Terminer au moins ${t} sessions, tous types confondus.`, 'ccrrem',
  { secretFrom: 5, hint: 'Indice : les très longues marches ont leur propre récompense.' });
S('perseverance', 'exercices', 'totalExercises', [250, 500, 1000, 2000, 3500, 5000],
  'Atelier sans relâche', (t) => `Faire au moins ${t} exercices au total.`, 'ccrrem');
S('perseverance', 'bonnes-reponses', 'totalCorrect', [100, 250, 500, 1000, 2000, 3500],
  'Moisson de réussites', (t) => `Cumuler au moins ${t} bonnes réponses, tous exercices confondus.`, 'ccrrem');
S('perseverance', 'evaluations', 'evalCount', [10, 25, 50, 100, 150],
  'Bilan après bilan', (t) => `Terminer au moins ${t} évaluations.`, 'crrel');
S('perseverance', 'entrainements', 'trainingCount', [10, 25, 50, 100, 200],
  'Entraînement au long cours', (t) => `Terminer au moins ${t} séries d’entraînement.`, 'crrel');
S('perseverance', 'laboratoire', 'labCount', [10, 25, 50, 100],
  'Expérimentateur patient', (t) => `Terminer au moins ${t} séries de laboratoire.`, 'crre');
S('perseverance', 'retour', 'comebackCount', [1], 'Le retour du voyageur',
  () => 'Revenir s’entraîner après une pause d’au moins 14 jours.', 'e',
  { secretFrom: 0, hint: 'Indice : parfois, il faut s’éloigner pour mieux revenir.' });

/* --- Régularité (33) --- */
S('regularite', 'jours-actifs', 'activeDays', [7, 14, 30, 60, 100, 180, 365],
  'Calendrier vivant', (t) => `Être actif au moins ${t} jours différents.`, 'cccrrlm',
  { secretFrom: 6, hint: 'Indice : une année entière de jours actifs…' });
S('regularite', 'serie-de-jours', 'streakBest', [3, 5, 7, 14, 30, 60, 100],
  'Flamme entretenue', (t) => `Être actif au moins ${t} jours de suite (record de série).`, 'cccrrlm',
  { secretFrom: 5, hint: 'Indice : une flamme entretenue très longtemps éclaire loin.' });
S('regularite', 'serie-entrainement', 'trainingStreakBest', [3, 7, 14, 30, 60],
  'Rituel d’entraînement', (t) => `S’entraîner au moins ${t} jours de suite (record de série d’entraînement).`, 'ccrre');
S('regularite', 'semaines-actives', 'activeWeeks', [4, 8, 12, 26, 52, 104],
  'Semaines qui comptent', (t) => `Être actif pendant au moins ${t} semaines différentes.`, 'ccrrem');
S('regularite', 'mois-actifs', 'activeMonths', [3, 6, 12, 24],
  'Saisons de pratique', (t) => `Être actif pendant au moins ${t} mois différents.`, 'crre');
S('regularite', 'anciennete', 'spanDays', [90, 180, 365, 730],
  'Compagnon de longue date', (t) => `Avoir une première et une dernière activité distantes d’au moins ${t} jours.`, 'crem');

/* --- Défis quotidiens (33) --- */
S('quotidiens', 'jours', 'dailyDistinctDays', [3, 7, 14, 30, 60, 100, 180, 250],
  'Soleil levant', (t) => `Terminer les exercices du jour pendant au moins ${t} jours différents.`, 'cccrrrem');
S('quotidiens', 'serie', 'dailyStreakBest', [3, 5, 7, 14, 30, 60],
  'Aube après aube', (t) => `Terminer les exercices du jour au moins ${t} jours de suite (record).`, 'ccrrem',
  { secretFrom: 5, hint: 'Indice : deux mois d’aubes sans en manquer une.' });
S('quotidiens', 'bonnes-reponses', 'dailyCorrect', [10, 25, 50, 100, 200, 400],
  'Récolte du matin', (t) => `Cumuler au moins ${t} bonnes réponses dans les exercices du jour.`, 'cccrrr');
S('quotidiens', 'jours-parfaits', 'dailyPerfect', [1, 3, 5, 10, 20],
  'Matin sans faute', (t) => (t === 1
    ? 'Réussir tous les exercices du jour une première fois.'
    : `Réussir tous les exercices du jour au moins ${t} fois.`), 'ccrel',
  { secretFrom: 4, hint: 'Indice : les matins parfaits, répétés, finissent par compter.' });
S('quotidiens', 'jours-reussis', 'dailyHigh80', [3, 10, 25, 50],
  'Journées lumineuses', (t) => `Réussir au moins 80 % des exercices du jour pendant au moins ${t} jours.`, 'ccre');
S('quotidiens', 'domaines', 'dailyDomainsDistinct', [3, 4, 5, 6],
  'Tour du matin', (t) => `Réussir des exercices du jour dans au moins ${t} domaines différents.`, 'cccr');

/* --- Défis hebdomadaires (33) --- */
S('hebdomadaires', 'semaines-entrainement', 'weeksWithTraining', [2, 4, 8, 12, 26, 52],
  'Semaine après semaine', (t) => `S’entraîner pendant au moins ${t} semaines différentes.`, 'ccrrem');
S('hebdomadaires', 'meilleure-semaine-sessions', 'bestWeekSessions', [3, 5, 7, 10, 12],
  'Semaine bien remplie', (t) => `Terminer au moins ${t} sessions dans une même semaine (record).`, 'ccrre');
S('hebdomadaires', 'meilleure-semaine-exercices', 'bestWeekExercises', [30, 60, 100, 150, 200],
  'Semaine d’atelier', (t) => `Faire au moins ${t} exercices dans une même semaine (record).`, 'ccrre');
S('hebdomadaires', 'meilleure-semaine-jours', 'bestWeekActiveDays', [3, 4, 5, 6, 7],
  'Semaine pleine', (t) => `Être actif au moins ${t} jours dans une même semaine (record).`, 'ccrel',
  { secretFrom: 4, hint: 'Indice : une semaine où chaque jour compte.' });
S('hebdomadaires', 'objectif', 'weeksObjective', [1, 4, 8, 12, 26],
  'Objectif tenu', (t) => (t === 1
    ? 'Faire au moins 3 séances d’entraînement dans une semaine, une première fois.'
    : `Faire au moins 3 séances d’entraînement dans une semaine, au moins ${t} semaines différentes.`), 'ccrre');
S('hebdomadaires', 'semaines-consecutives', 'consecutiveWeeksActive', [4, 8, 12, 26, 52],
  'Chaîne de semaines', (t) => `Être actif au moins ${t} semaines de suite (record).`, 'crrem',
  { secretFrom: 4, hint: 'Indice : une année de semaines sans rupture.' });
S('hebdomadaires', 'defis-du-jour', 'weeksWithDaily3', [1, 4],
  'Trois aubes par semaine', (t) => (t === 1
    ? 'Terminer les exercices du jour au moins 3 jours dans une semaine, une première fois.'
    : `Terminer les exercices du jour au moins 3 jours dans une semaine, au moins ${t} semaines différentes.`), 're');

/* --- Progression personnelle (33) : comparée à soi-même, jamais
   aux autres, jamais via l'indice expérimental. --- */
S('progression', 'gain-evaluation', 'evalGain', [5, 10, 15, 20, 30, 40],
  'Pente ascendante', (t) => `Améliorer ta réussite en évaluation d’au moins ${t} points par rapport à une évaluation précédente (au moins 10 exercices par évaluation).`,
  'ccrrem', { secretFrom: 4, hint: 'Indice : le chemin parcouru depuis tes débuts peut être grand.' });
function gainSeries(domain, label, base, thresholds, rarities) {
  S('progression', `gain-${domain}`, `domainGain.${domain}`, thresholds, base,
    (t) => `Améliorer ta réussite en ${label} d’au moins ${t} points par rapport à une évaluation précédente (au moins 3 exercices du domaine par évaluation).`,
    rarities);
}
gainSeries('logic', 'raisonnement logique', 'Logique en progrès', [10, 20, 30, 40], 'crre');
gainSeries('numeric', 'raisonnement numérique', 'Nombres en progrès', [10, 20, 30, 40], 'crre');
gainSeries('verbal', 'raisonnement verbal', 'Mots en progrès', [10, 20, 30, 40], 'crre');
gainSeries('spatial', 'raisonnement spatial', 'Espace en progrès', [10, 20, 30, 40], 'crre');
gainSeries('memory', 'mémoire', 'Mémoire en progrès', [10, 20, 30, 40], 'crre');
gainSeries('speed', 'vitesse de traitement', 'Vitesse en progrès', [10, 20], 'cr');
S('progression', 'meilleure-evaluation', 'evalBestPercent', [70, 80, 90, 95, 100],
  'Sommet personnel', pctDesc('dans une évaluation (au moins 10 exercices)'), 'ccrrm',
  { secretFrom: 4, hint: 'Indice : un sommet personnel peut être sans faute.' });

/* --- Maîtrise des exercices (33) --- */
S('maitrise', 'niveau-expert', 'expertCorrect', [10, 25, 50, 100, 200],
  'Haute difficulté', (t) => `Cumuler au moins ${t} bonnes réponses de niveau Expert, tous domaines confondus.`, 'crrem');
S('maitrise', 'niveau-difficile', 'difficileCorrect', [25, 50, 100, 200, 350],
  'Pentes raides', (t) => `Cumuler au moins ${t} bonnes réponses de niveau Difficile, tous domaines confondus.`, 'ccrre');
S('maitrise', 'sessions-parfaites', 'perfectSessions', [1, 3, 5, 10, 20, 35],
  'Sans faute', (t) => (t === 1
    ? 'Terminer une session sans aucune erreur (au moins 6 exercices).'
    : `Terminer au moins ${t} sessions sans aucune erreur (au moins 6 exercices par session).`), 'ccrrem',
  { secretFrom: 5, hint: 'Indice : les sessions sans faute, en grand nombre.' });
S('maitrise', 'sessions-excellentes', 'highSessions', [1, 3, 5, 10, 20],
  'Excellence répétée', (t) => (t === 1
    ? 'Atteindre au moins 90 % de réussite dans une session (au moins 10 exercices).'
    : `Atteindre au moins 90 % de réussite dans au moins ${t} sessions (au moins 10 exercices par session).`), 'crrel');
S('maitrise', 'sous-categories-maitrisees', 'subMasteredCount', [1, 3, 5, 8, 12],
  'Artisan de précision', (t) => `Maîtriser au moins ${t} sous-catégorie${t > 1 ? 's' : ''} : au moins 10 bonnes réponses et 80 % de réussite dans chacune.`,
  'crrem', { secretFrom: 4, hint: 'Indice : maîtriser beaucoup de terrains différents.' });
S('maitrise', 'domaines-maitrises', 'domainsMastered', [1, 2, 3, 4, 5, 6],
  'Équilibre des talents', (t) => `Atteindre au moins 80 % de réussite globale dans ${t} domaine${t > 1 ? 's' : ''} (au moins 50 exercices par domaine).`,
  'crreem', { secretFrom: 5, hint: 'Indice : tous les domaines au même niveau d’exigence.' });
S('maitrise', 'points-entrainement', 'trainingPointsTotal', [300],
  'Compteur d’entraînement', () => 'Cumuler au moins 300 points d’entraînement, tous domaines confondus.', 'e');

/* --- Collection et exploration (33) --- */
S('collection', 'succes-debloques', 'unlockedCount', [10, 25, 50, 100, 150, 200, 250, 300, 350, 400, 450],
  'Collectionneur', (t) => `Débloquer au moins ${t} succès de ta collection.`, 'cccrrreeelm',
  { secretFrom: 9, hint: 'Indice : une collection presque complète cache encore des trésors.' });
S('collection', 'xp', 'xpTotal', [100, 500, 1000, 2000, 4000, 8000, 12000],
  'Réserve d’expérience', (t) => `Cumuler au moins ${t} XP.`, 'cccrrel');
S('collection', 'niveau', 'level', [2, 3, 5, 8, 12, 16, 20, 25],
  'Ascension', (t) => `Atteindre le niveau ${t} de ta collection.`, 'cccrrrem');
S('collection', 'secrets', 'secretsUnlocked', [1, 5, 10, 20, 35],
  'Chasseur de secrets', (t) => (t === 1
    ? 'Débloquer un premier succès secret.'
    : `Débloquer au moins ${t} succès secrets.`), 'crrem',
  { secretFrom: 4, hint: 'Indice : les secrets eux-mêmes ont leur secret.' });
S('collection', 'pages-visitees', 'visitedCount', [10, 12],
  'Explorateur de NOETIQ', (t) => `Visiter au moins ${t} pages différentes de NOETIQ.`, 're',
  { secretFrom: 1, hint: 'Indice : NOETIQ a plus de recoins qu’il n’y paraît.' });

const CATEGORY_BY_ID = Object.fromEntries(ACHIEVEMENT_CATEGORIES.map((c) => [c.id, c]));

function buildAchievements() {
  const out = [];
  const mismatches = SERIES.filter((s) => s.rarities.length !== s.thresholds.length);
  if (mismatches.length) {
    throw new Error('Séries incohérentes (raretés ≠ seuils) : '
      + mismatches.map((s) => `${s.cat}/${s.slug} ${s.rarities.length}≠${s.thresholds.length}`).join(', '));
  }
  for (const s of SERIES) {
    s.thresholds.forEach((threshold, i) => {
      const rarity = RARITY_BY_CODE[s.rarities[i]];
      const secret = s.secretFrom !== undefined && i >= s.secretFrom;
      out.push({
        id: `${s.cat}-${s.slug}-${threshold}`,
        seriesId: `${s.cat}-${s.slug}`,
        name: s.thresholds.length === 1 ? s.base : `${s.base} ${ROMAN[i]}`,
        description: typeof s.desc === 'function' ? s.desc(threshold) : String(s.desc).replace('{t}', threshold),
        category: s.cat,
        categoryName: CATEGORY_BY_ID[s.cat].name,
        icon: CATEGORY_BY_ID[s.cat].icon,
        rarity,
        rarityName: rarityById(rarity).name,
        raritySymbol: rarityById(rarity).symbol,
        xp: rarityById(rarity).xp,
        secret,
        hint: secret
          ? (s.hint || `Indice : un succès lié à la catégorie « ${CATEGORY_BY_ID[s.cat].name} ».`)
          : null,
        condition: { metric: s.metric, threshold, comparator: '>=' },
      });
    });
  }
  return out;
}

export const ACHIEVEMENTS = buildAchievements();
export const ACHIEVEMENT_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

/* ---------- XP et niveaux ---------- */
export const ACTION_XP = { evaluation: 20, daily: 15 };
export const DAILY_ACTION_XP_CAP = 35;

/** XP cumulée nécessaire pour atteindre `level` (niveau 1 = 0 XP). */
export function xpForLevel(level) {
  const n = Math.max(1, Math.round(level) || 1) - 1;
  return 100 * n + 25 * n * (n - 1);
}

export function levelForXp(xp) {
  const total = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 1;
  while (xpForLevel(level + 1) <= total) level += 1;
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  return {
    level,
    xp: total,
    currentLevelXp,
    nextLevelXp,
    xpIntoLevel: total - currentLevelXp,
    xpToNextLevel: nextLevelXp - total,
    progressPercent: Math.min(100, Math.round(
      ((total - currentLevelXp) / (nextLevelXp - currentLevelXp)) * 100)),
  };
}

/* ---------- État persisté (clé 'achievements') ----------
   { version, unlocked: {id: dateISO}, pending: [ids non encore
   annoncés], visitedRoutes: [routes], actionXp: { total, byDay:
   { 'AAAA-MM-JJ': { evaluation, daily, xp } } },
   firstEvaluatedAt, lastEvaluatedAt }
   L'XP des succès n'est pas stockée : elle est recalculée depuis
   les succès débloqués (source unique de vérité). */
export function defaultAchievementState() {
  return {
    version: 1,
    unlocked: {},
    pending: [],
    visitedRoutes: [],
    actionXp: { total: 0, byDay: {} },
    firstEvaluatedAt: null,
    lastEvaluatedAt: null,
  };
}

const DATE_STR_RE = /^\d{4}-\d{2}-\d{2}$/;
function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}
function cleanIsoDate(v) {
  return typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v.slice(0, 40) : null;
}

/** Assainit un état relu/importé : ids inconnus écartés, dates
    validées, tailles bornées. Ne fait jamais confiance à l'entrée. */
export function cleanAchievementState(raw) {
  const out = defaultAchievementState();
  if (!isPlainObject(raw)) return out;
  if (isPlainObject(raw.unlocked)) {
    for (const [id, date] of Object.entries(raw.unlocked).slice(0, 600)) {
      if (!ACHIEVEMENT_BY_ID[id]) continue;
      const clean = cleanIsoDate(date);
      if (clean) out.unlocked[id] = clean;
    }
  }
  if (Array.isArray(raw.pending)) {
    out.pending = [...new Set(raw.pending
      .filter((id) => typeof id === 'string' && out.unlocked[id]))].slice(0, 500);
  }
  if (Array.isArray(raw.visitedRoutes)) {
    out.visitedRoutes = [...new Set(raw.visitedRoutes
      .filter((r) => typeof r === 'string' && r.startsWith('#/') && r.length <= 60))]
      .slice(0, 60);
  }
  if (isPlainObject(raw.actionXp) && isPlainObject(raw.actionXp.byDay)) {
    const days = Object.entries(raw.actionXp.byDay)
      .filter(([d]) => DATE_STR_RE.test(d)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-400);
    let total = 0;
    for (const [day, entry] of days) {
      if (!isPlainObject(entry)) continue;
      const evaluation = entry.evaluation === true;
      const daily = entry.daily === true;
      const xp = Math.min(DAILY_ACTION_XP_CAP,
        (evaluation ? ACTION_XP.evaluation : 0) + (daily ? ACTION_XP.daily : 0));
      out.actionXp.byDay[day] = { evaluation, daily, xp };
      total += xp;
    }
    out.actionXp.total = total;
  }
  out.firstEvaluatedAt = cleanIsoDate(raw.firstEvaluatedAt);
  out.lastEvaluatedAt = cleanIsoDate(raw.lastEvaluatedAt);
  return out;
}

export function achievementXpTotal(state) {
  const clean = isPlainObject(state) && isPlainObject(state.unlocked) ? state : defaultAchievementState();
  return Object.keys(clean.unlocked)
    .reduce((sum, id) => sum + (ACHIEVEMENT_BY_ID[id] ? ACHIEVEMENT_BY_ID[id].xp : 0), 0);
}

export function totalXp(state) {
  const action = isPlainObject(state) && isPlainObject(state.actionXp)
    ? Math.max(0, Number(state.actionXp.total) || 0) : 0;
  return achievementXpTotal(state) + action;
}

/**
 * Accorde l'XP d'une action limitée ('evaluation' | 'daily') pour un
 * jour donné, dans la limite du plafond quotidien et d'une seule fois
 * par action et par jour (anti-farm). Pur : renvoie { state, granted }.
 */
export function grantActionXp(state, action, dateStr) {
  const next = cleanAchievementState(state);
  if (!ACTION_XP[action] || !DATE_STR_RE.test(String(dateStr || ''))) {
    return { state: next, granted: 0 };
  }
  const day = next.actionXp.byDay[dateStr] || { evaluation: false, daily: false, xp: 0 };
  if (day[action]) return { state: next, granted: 0 };
  const granted = Math.min(ACTION_XP[action], DAILY_ACTION_XP_CAP - day.xp);
  if (granted <= 0) return { state: next, granted: 0 };
  day[action] = true;
  day.xp += granted;
  next.actionXp.byDay[dateStr] = day;
  next.actionXp.total += granted;
  return { state: next, granted };
}

/** Fusion de deux états (synchronisation) : union des succès
    débloqués (date la plus ancienne), union des pages visitées,
    XP d'action fusionnée jour par jour sans double comptage.
    Idempotente et déterministe. */
export function mergeAchievementStates(a, b) {
  const left = cleanAchievementState(a);
  const right = cleanAchievementState(b);
  const out = defaultAchievementState();
  for (const source of [left, right]) {
    for (const [id, date] of Object.entries(source.unlocked)) {
      if (!out.unlocked[id] || date < out.unlocked[id]) out.unlocked[id] = date;
    }
  }
  out.pending = [...new Set([...left.pending, ...right.pending])]
    .filter((id) => out.unlocked[id]).sort();
  out.visitedRoutes = [...new Set([...left.visitedRoutes, ...right.visitedRoutes])].sort().slice(0, 60);
  const days = [...new Set([
    ...Object.keys(left.actionXp.byDay), ...Object.keys(right.actionXp.byDay),
  ])].sort().slice(-400);
  let total = 0;
  for (const day of days) {
    const l = left.actionXp.byDay[day] || {};
    const r = right.actionXp.byDay[day] || {};
    const evaluation = l.evaluation === true || r.evaluation === true;
    const daily = l.daily === true || r.daily === true;
    const xp = Math.min(DAILY_ACTION_XP_CAP,
      (evaluation ? ACTION_XP.evaluation : 0) + (daily ? ACTION_XP.daily : 0));
    out.actionXp.byDay[day] = { evaluation, daily, xp };
    total += xp;
  }
  out.actionXp.total = total;
  const firsts = [left.firstEvaluatedAt, right.firstEvaluatedAt].filter(Boolean).sort();
  const lasts = [left.lastEvaluatedAt, right.lastEvaluatedAt].filter(Boolean).sort();
  out.firstEvaluatedAt = firsts[0] || null;
  out.lastEvaluatedAt = lasts[lasts.length - 1] || null;
  return out;
}

/* ---------- Métriques depuis les données réelles ---------- */
const DOMAINS = ['logic', 'numeric', 'verbal', 'spatial', 'memory', 'speed'];
const FAMILY_DOMAIN = { reasoning: 'logic', numeric: 'numeric', verbal: 'verbal', memory: 'memory', speed: 'speed' };
const ATTENTION_CATEGORIES = new Set([
  'Attention sélective', 'Attention soutenue', 'Flexibilité cognitive',
  'Vigilance visuelle', 'Détection d’intrus', 'Recherche visuelle',
]);

export function localDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function entryDateStr(entry) {
  if (entry && DATE_STR_RE.test(String(entry.dateStr || ''))) return entry.dateStr;
  const d = new Date(entry && entry.date);
  return Number.isNaN(d.getTime()) ? null : localDateStr(d);
}
function dayNumber(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}
function weekStartStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(y, m - 1, d - mondayOffset));
  return start.toISOString().slice(0, 10);
}
function bestStreak(sortedDays) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of sortedDays) {
    const n = dayNumber(day);
    run = prev !== null && n === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = n;
  }
  return best;
}
function isAttentionDetail(d) {
  return Boolean(d.attentionModule) || ATTENTION_CATEGORIES.has(d.category)
    || ATTENTION_CATEGORIES.has(d.subcategory);
}
function detailDomain(d) {
  return DOMAINS.includes(d.domain) ? d.domain : (FAMILY_DOMAIN[d.family] || null);
}

/**
 * Calcule toutes les métriques plates { 'metric[.param]': nombre }
 * depuis { history, trainingHistory, labHistory, trainingState,
 * profile } et l'état de collection (métriques de collection).
 * Lecture seule : aucune donnée fournie n'est modifiée.
 */
export function computeMetrics(data = {}, state = null) {
  const history = (Array.isArray(data.history) ? data.history : [])
    .filter((e) => isPlainObject(e) && e.source !== 'dual-task');
  const training = (Array.isArray(data.trainingHistory) ? data.trainingHistory : [])
    .filter(isPlainObject);
  const lab = (Array.isArray(data.labHistory) ? data.labHistory : []).filter(isPlainObject);
  const all = [
    ...history.map((e) => ({ entry: e, kind: 'eval' })),
    ...training.map((e) => ({ entry: e, kind: 'training' })),
    ...lab.map((e) => ({ entry: e, kind: 'lab' })),
  ];
  const m = {};
  const set = (key, value) => { m[key] = value; };
  const inc = (key, by = 1) => { m[key] = (m[key] || 0) + by; };

  set('totalExercises', 0);
  set('totalCorrect', 0);
  set('evalCount', history.length);
  set('trainingCount', training.length);
  set('labCount', lab.filter((e) => e.partial !== true).length);
  set('totalSessions', all.length);
  set('challengeCompletions', training.filter((e) => e.seriesType === 'challenge').length);
  set('labChallengeCount', lab.filter((e) => e.challengeId).length);
  set('profileSet', data.profile && typeof data.profile.nickname === 'string'
    && data.profile.nickname.trim() ? 1 : 0);

  const activeDaySet = new Set();
  const dailyDaySet = new Set();
  const weeks = new Map(); // weekStart -> agrégats
  const domainAgg = Object.fromEntries(DOMAINS.map((d) => [d, {
    correct: 0, total: 0, sessions: 0, best: 0, perfectSessions: 0,
    expertCorrect: 0, subs: new Set(),
  }]));
  const subAgg = new Map(); // sous-catégorie -> {correct,total}
  let attentionCorrect = 0;
  let attentionTotal = 0;
  let attentionSessions = 0;
  let attentionBest = 0;
  let attentionPerfect = 0;
  const attentionModules = new Set();
  const attentionSubs = new Set();
  const dailyDomains = new Set();
  let dailyCorrect = 0;
  let dailyPerfect = 0;
  let dailyHigh80 = 0;
  let perfectSessions = 0;
  let highSessions = 0;
  let speedQualitySessions = 0;
  let expertCorrect = 0;
  let difficileCorrect = 0;

  for (const { entry, kind } of all) {
    const ds = entryDateStr(entry);
    if (ds) {
      activeDaySet.add(ds);
      const ws = weekStartStr(ds);
      const week = weeks.get(ws) || {
        sessions: 0, exercises: 0, days: new Set(), trainingSessions: 0, dailyDays: new Set(),
      };
      week.sessions += 1;
      week.days.add(ds);
      if (kind === 'training') week.trainingSessions += 1;
      if (kind === 'training' && entry.seriesType === 'daily') week.dailyDays.add(ds);
      weeks.set(ws, week);
    }
    const details = (Array.isArray(entry.details) ? entry.details : [])
      .filter((d) => isPlainObject(d) && d.practice !== true);
    inc('totalExercises', details.length);
    if (ds) weeks.get(weekStartStr(ds)).exercises += details.length;
    const correctCount = details.filter((d) => d.correct === true).length;
    inc('totalCorrect', correctCount);
    if (entry.partial !== true && details.length >= 6 && correctCount === details.length) {
      perfectSessions += 1;
    }
    if (details.length >= 10 && correctCount / details.length >= 0.9) highSessions += 1;

    const perDomain = new Map();
    let entryAttention = { correct: 0, total: 0 };
    let entrySpeed = { correct: 0, total: 0, correctMs: 0, timedCorrect: 0 };
    const isDaily = kind === 'training' && entry.seriesType === 'daily';
    if (isDaily && ds) dailyDaySet.add(ds);
    if (isDaily && details.length) {
      if (correctCount === details.length) dailyPerfect += 1;
      if (correctCount / details.length >= 0.8) dailyHigh80 += 1;
    }
    for (const d of details) {
      const domain = detailDomain(d);
      const correct = d.correct === true;
      if (correct && d.level === 'Expert') expertCorrect += 1;
      if (correct && d.level === 'Difficile') difficileCorrect += 1;
      const sub = d.subcategory || d.category;
      if (sub) {
        const agg = subAgg.get(sub) || { correct: 0, total: 0 };
        agg.total += 1;
        if (correct) agg.correct += 1;
        subAgg.set(sub, agg);
      }
      if (domain) {
        const agg = domainAgg[domain];
        agg.total += 1;
        if (correct) {
          agg.correct += 1;
          if (sub) agg.subs.add(sub);
          if (d.level === 'Expert') agg.expertCorrect += 1;
          if (isDaily) dailyDomains.add(domain);
        }
        const per = perDomain.get(domain) || { correct: 0, total: 0 };
        per.total += 1;
        if (correct) per.correct += 1;
        perDomain.set(domain, per);
      }
      if (isAttentionDetail(d)) {
        attentionTotal += 1;
        entryAttention.total += 1;
        if (correct) {
          attentionCorrect += 1;
          entryAttention.correct += 1;
          if (d.attentionModule) attentionModules.add(d.attentionModule);
          if (sub) attentionSubs.add(sub);
          if (d.level === 'Expert') inc('attentionExpertCorrect');
        }
      }
      if (domain === 'speed') {
        entrySpeed.total += 1;
        if (correct) {
          entrySpeed.correct += 1;
          if (typeof d.responseMs === 'number' && Number.isFinite(d.responseMs)) {
            entrySpeed.correctMs += d.responseMs;
            entrySpeed.timedCorrect += 1;
          }
        }
      }
      if (isDaily && correct) dailyCorrect += 1;
    }
    for (const [domain, per] of perDomain) {
      const agg = domainAgg[domain];
      agg.sessions += 1;
      if (per.total >= 3) {
        agg.best = Math.max(agg.best, Math.round((per.correct / per.total) * 100));
        if (per.correct === per.total) agg.perfectSessions += 1;
      }
    }
    if (entryAttention.total > 0) {
      attentionSessions += 1;
      if (entryAttention.total >= 3) {
        attentionBest = Math.max(attentionBest,
          Math.round((entryAttention.correct / entryAttention.total) * 100));
        if (entryAttention.correct === entryAttention.total) attentionPerfect += 1;
      }
    }
    /* Vitesse ET précision : jamais de récompense pour répondre
       vite au hasard (≥ 80 % de réussite exigés dans la série). */
    if (entrySpeed.total >= 6 && entrySpeed.correct / entrySpeed.total >= 0.8
      && entrySpeed.timedCorrect >= 6
      && entrySpeed.correctMs / entrySpeed.timedCorrect <= 6000) {
      speedQualitySessions += 1;
    }
  }

  for (const domain of DOMAINS) {
    const agg = domainAgg[domain];
    set(`domainCorrect.${domain}`, agg.correct);
    set(`domainSessions.${domain}`, agg.sessions);
    set(`domainBest.${domain}`, agg.best);
    set(`domainPerfectSessions.${domain}`, agg.perfectSessions);
    set(`domainExpertCorrect.${domain}`, agg.expertCorrect);
    set(`distinctSubCorrect.${domain}`, agg.subs.size);
    set(`domainAccuracy.${domain}`,
      agg.total >= 50 ? Math.round((agg.correct / agg.total) * 100) : 0);
  }
  set('domainsWithCorrect', DOMAINS.filter((d) => domainAgg[d].correct > 0).length);
  set('domainsMastered', DOMAINS.filter((d) => domainAgg[d].total >= 50
    && domainAgg[d].correct / domainAgg[d].total >= 0.8).length);
  set('subMasteredCount', [...subAgg.values()]
    .filter((a) => a.correct >= 10 && a.correct / a.total >= 0.8).length);
  set('expertCorrect', expertCorrect);
  set('difficileCorrect', difficileCorrect);
  set('perfectSessions', perfectSessions);
  set('highSessions', highSessions);
  set('speedQualitySessions', speedQualitySessions);
  set('attentionCorrect', attentionCorrect);
  set('attentionSessions', attentionSessions);
  set('attentionBest', attentionBest);
  set('attentionPerfectSessions', attentionPerfect);
  set('attentionModulesDistinct', attentionModules.size);
  set('attentionSubDistinct', attentionSubs.size);
  set('attentionAccuracy',
    attentionTotal >= 50 ? Math.round((attentionCorrect / attentionTotal) * 100) : 0);
  if (m.attentionExpertCorrect === undefined) set('attentionExpertCorrect', 0);

  /* Jours, séries, semaines, mois, ancienneté, retours. */
  const activeDays = [...activeDaySet].sort();
  set('activeDays', activeDays.length);
  set('streakBest', bestStreak(activeDays));
  const trainingDays = [...new Set(training.map(entryDateStr).filter(Boolean))].sort();
  set('trainingStreakBest', bestStreak(trainingDays));
  set('activeWeeks', weeks.size);
  set('activeMonths', new Set(activeDays.map((d) => d.slice(0, 7))).size);
  set('spanDays', activeDays.length >= 2
    ? dayNumber(activeDays[activeDays.length - 1]) - dayNumber(activeDays[0]) : 0);
  let comebackCount = 0;
  for (let i = 1; i < activeDays.length; i++) {
    if (dayNumber(activeDays[i]) - dayNumber(activeDays[i - 1]) >= 14) comebackCount += 1;
  }
  set('comebackCount', comebackCount);
  const weekList = [...weeks.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  set('weeksWithTraining', weekList.filter(([, w]) => w.trainingSessions > 0).length);
  set('bestWeekSessions', Math.max(0, ...weekList.map(([, w]) => w.sessions)));
  set('bestWeekExercises', Math.max(0, ...weekList.map(([, w]) => w.exercises)));
  set('bestWeekActiveDays', Math.max(0, ...weekList.map(([, w]) => w.days.size)));
  set('weeksObjective', weekList.filter(([, w]) => w.trainingSessions >= 3).length);
  set('weeksWithDaily3', weekList.filter(([, w]) => w.dailyDays.size >= 3).length);
  let bestWeekStreak = 0;
  let weekRun = 0;
  let prevWeek = null;
  for (const [ws] of weekList) {
    const n = dayNumber(ws);
    weekRun = prevWeek !== null && n === prevWeek + 7 ? weekRun + 1 : 1;
    bestWeekStreak = Math.max(bestWeekStreak, weekRun);
    prevWeek = n;
  }
  set('consecutiveWeeksActive', bestWeekStreak);

  /* Défis quotidiens. */
  set('dailyDistinctDays', dailyDaySet.size);
  set('dailyStreakBest', bestStreak([...dailyDaySet].sort()));
  set('dailyCorrect', dailyCorrect);
  set('dailyPerfect', dailyPerfect);
  set('dailyHigh80', dailyHigh80);
  set('dailyDomainsDistinct', dailyDomains.size);

  /* Progression personnelle : gain maximal par rapport à une
     évaluation précédente (réussite en %, jamais l'indice). */
  const chronologicalEvals = [...history]
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
  const evalPercents = chronologicalEvals
    .map((e) => {
      const details = (Array.isArray(e.details) ? e.details : [])
        .filter((d) => isPlainObject(d) && d.practice !== true);
      if (details.length < 10) return null;
      return Math.round((details.filter((d) => d.correct === true).length / details.length) * 100);
    })
    .filter((v) => v !== null);
  set('evalBestPercent', evalPercents.length ? Math.max(...evalPercents) : 0);
  let evalGain = 0;
  let minSoFar = Infinity;
  for (const p of evalPercents) {
    if (minSoFar !== Infinity) evalGain = Math.max(evalGain, p - minSoFar);
    minSoFar = Math.min(minSoFar, p);
  }
  set('evalGain', evalGain);
  for (const domain of DOMAINS) {
    let gain = 0;
    let min = Infinity;
    for (const entry of chronologicalEvals) {
      const details = (Array.isArray(entry.details) ? entry.details : [])
        .filter((d) => isPlainObject(d) && d.practice !== true && detailDomain(d) === domain);
      if (details.length < 3) continue;
      const percent = Math.round(
        (details.filter((d) => d.correct === true).length / details.length) * 100);
      if (min !== Infinity) gain = Math.max(gain, percent - min);
      min = Math.min(min, percent);
    }
    set(`domainGain.${domain}`, gain);
  }

  /* État d'entraînement (points par domaine, déjà persisté). */
  const trainingState = isPlainObject(data.trainingState) ? data.trainingState : {};
  const domainPoints = isPlainObject(trainingState.domains)
    ? Object.values(trainingState.domains)
      .map((d) => (isPlainObject(d) ? Math.max(0, Number(d.points) || 0) : 0))
    : [];
  set('trainingPointsTotal', domainPoints.reduce((s, n) => s + n, 0));

  /* Exploration + collection (depuis l'état de collection). */
  const clean = cleanAchievementState(state);
  set('visitedCount', clean.visitedRoutes.length);
  set('visitedCollection', clean.visitedRoutes.includes('#/collection') ? 1 : 0);
  updateCollectionMetrics(m, clean);
  return m;
}

function updateCollectionMetrics(m, state) {
  const unlockedIds = Object.keys(state.unlocked);
  m.unlockedCount = unlockedIds.length;
  m.xpTotal = totalXp(state);
  m.level = levelForXp(m.xpTotal).level;
  m.secretsUnlocked = unlockedIds
    .filter((id) => ACHIEVEMENT_BY_ID[id] && ACHIEVEMENT_BY_ID[id].secret).length;
}

/* ---------- Moteur de déblocage ---------- */

/**
 * Évalue toutes les conditions sur les données réelles et débloque
 * les succès mérités, sans doublon, de façon rétroactive.
 * - `action` : 'evaluation' | 'daily' | null (XP d'action limitée).
 * - `now` : Date d'évaluation (injectable pour les tests).
 * - Première évaluation avec un historique existant : les succès
 *   rétroactifs portent la date de la première activité connue
 *   (pas de fausse date récente), et l'appelant affiche un résumé
 *   unique plutôt qu'un spam de notifications.
 * Renvoie { state, newlyUnlocked, actionXpGranted, metrics }.
 * Ne modifie ni les données fournies ni l'état fourni.
 */
export function evaluateAchievements({ data = {}, state = null, now = new Date(), action = null } = {}) {
  let next = cleanAchievementState(state);
  const nowDate = now instanceof Date && !Number.isNaN(now.getTime()) ? now : new Date();
  let actionXpGranted = 0;
  if (action) {
    const granted = grantActionXp(next, action, localDateStr(nowDate));
    next = granted.state;
    actionXpGranted = granted.granted;
  }
  const isFirstEvaluation = !next.firstEvaluatedAt;
  let unlockDate = nowDate.toISOString();
  if (isFirstEvaluation) {
    const dates = [
      ...(Array.isArray(data.history) ? data.history : []),
      ...(Array.isArray(data.trainingHistory) ? data.trainingHistory : []),
      ...(Array.isArray(data.labHistory) ? data.labHistory : []),
    ].map((e) => e && e.date).filter((d) => typeof d === 'string' && Number.isFinite(Date.parse(d)))
      .sort();
    if (dates.length && dates[0] < unlockDate) unlockDate = dates[0];
  }
  const metrics = computeMetrics(data, next);
  const newlyUnlocked = [];
  /* Point fixe : les succès de collection (nombre débloqué, XP,
     niveau, secrets) peuvent en débloquer d'autres en cascade. */
  for (let pass = 0; pass < 12; pass++) {
    let unlockedThisPass = 0;
    for (const achievement of ACHIEVEMENTS) {
      if (next.unlocked[achievement.id]) continue;
      const value = metrics[achievement.condition.metric] || 0;
      if (value >= achievement.condition.threshold) {
        next.unlocked[achievement.id] = unlockDate;
        newlyUnlocked.push(achievement);
        unlockedThisPass += 1;
      }
    }
    if (!unlockedThisPass) break;
    updateCollectionMetrics(metrics, next);
  }
  const pending = new Set(next.pending);
  newlyUnlocked.forEach((a) => pending.add(a.id));
  next.pending = [...pending].filter((id) => next.unlocked[id]);
  if (isFirstEvaluation) next.firstEvaluatedAt = nowDate.toISOString();
  next.lastEvaluatedAt = nowDate.toISOString();
  return { state: next, newlyUnlocked, actionXpGranted, metrics };
}

/** Plan de notification : résumé unique si beaucoup d'un coup. */
export function planNotifications(newlyUnlocked = []) {
  const list = Array.isArray(newlyUnlocked) ? newlyUnlocked : [];
  if (!list.length) return { kind: 'none', achievements: [], totalXp: 0 };
  const total = list.reduce((s, a) => s + (a.xp || 0), 0);
  return list.length > 3
    ? { kind: 'summary', achievements: list, totalXp: total }
    : { kind: 'individual', achievements: list, totalXp: total };
}

/** Résumé pour la page collection et l'accueil. */
export function computeAchievementSummary(state) {
  const clean = cleanAchievementState(state);
  const unlockedIds = Object.keys(clean.unlocked);
  const xp = totalXp(clean);
  const byRarity = RARITIES.map((rarity) => {
    const all = ACHIEVEMENTS.filter((a) => a.rarity === rarity.id);
    return {
      ...rarity,
      total: all.length,
      unlocked: all.filter((a) => clean.unlocked[a.id]).length,
    };
  });
  const byCategory = ACHIEVEMENT_CATEGORIES.map((category) => {
    const all = ACHIEVEMENTS.filter((a) => a.category === category.id);
    return {
      ...category,
      total: all.length,
      unlocked: all.filter((a) => clean.unlocked[a.id]).length,
    };
  });
  return {
    unlockedCount: unlockedIds.length,
    totalCount: ACHIEVEMENTS.length,
    percent: Math.round((unlockedIds.length / ACHIEVEMENTS.length) * 100),
    secretsTotal: ACHIEVEMENTS.filter((a) => a.secret).length,
    secretsUnlocked: unlockedIds
      .filter((id) => ACHIEVEMENT_BY_ID[id] && ACHIEVEMENT_BY_ID[id].secret).length,
    xp,
    actionXp: clean.actionXp.total,
    level: levelForXp(xp),
    byRarity,
    byCategory,
  };
}
