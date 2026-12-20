// Double tâche (étape 37) — définitions originales, constructeur de
// batterie et analyse pure. Aucun DOM, aucun backend.
//
// PARADIGME (compatible avec le moteur existant, comme le rappel différé
// des étapes 34-35) : pour chaque bloc,
//   1. condition simple : 1 à 2 tâches principales SANS rien à retenir
//      (baseline, pour mesurer un effet d’interférence descriptif) ;
//   2. présentation : une information à conserver est montrée
//      (showPhase + stimulusText/stimulusGrid, masquée après showMs
//      par test-engine needsShowPhase) ;
//   3. tâche principale intercalée : 2 à 3 exercices d’un autre type,
//      pendant lesquels l’information doit être maintenue ;
//   4. restitution : l’information conservée est redemandée
//      (tâche secondaire), sans jamais réafficher le stimulus.
// Les blocs ne doivent JAMAIS être découpés : une présentation ou une
// restitution servie seule ne mesure pas une double tâche.
//
// RÔLES : « primary » = tâche intercalée (et sa baseline en condition
// simple) ; « secondary » = information conservée puis restituée.
// L’analyse rapporte les deux séparément, plus les erreurs de mémoire
// (omissions, intrusions, ordre), les temps et l’interférence
// (condition simple vs double, quand une baseline existe dans les
// données ; sinon descriptif explicite, jamais d’effet inventé).
//
// ⚠ EXCLUSION DU SCORING — RÈGLE NON NÉGOCIABLE ⚠
// Ces résultats sont EXPÉRIMENTAUX et NON VALIDÉS : ils ne doivent
// jamais être fusionnés aux scores des 6 domaines, au radar, à
// l’indice expérimental global, aux points, au profil, au suivi
// longitudinal des évaluations, aux formes parallèles ni aux
// statistiques d’items des évaluations. Mécanismes, par défense en
// profondeur :
//   a) chaque définition porte family:'dual-task', domain:'dual-task'
//      (hors des 6 DOMAINS de scoring.js : aucun axe de radar),
//      source:'dual-task', kind:'dual-task', dualTask:true,
//      experimental:true, excludeFromScoring:true, scored:false,
//      points:0 ;
//   b) chaque définition porte AUSSI practice:true : c’est un
//      garde-fou délibéré, car summarize() actuel exclut déjà les
//      items practice de total/percent/profile/experimentalIndex/
//      points. Même si le coordinateur oublie le filtre (c), la
//      batterie ne peut pas contaminer l’indice global (elle produit
//      alors total:0, ce qui doit être masqué, voir plus bas).
//      Conséquence à gérer côté moteur : le badge « Entraînement —
//      non noté » lié à practice doit être remplacé par
//      « Expérimental — hors indice » quand source==='dual-task',
//      et recordQuestionUsage() exclura ces items (voulu : ils ne
//      doivent ni alimenter la sélection intelligente ni être marqués
//      comme vus pour les évaluations) ;
//   c) le coordinateur ajoute quand même le filtre explicite dans
//      summarize() : exclure tout item practice OU
//      excludeFromScoring OU source==='dual-task', et ne jamais
//      mapper domain 'dual-task' vers un des 6 domaines ;
//   d) les détails vivent dans un champ SÉPARÉ de l’entrée
//      d’historique : entry.dualTask = { experimental:true,
//      validated:false, version, details, report } (voir
//      buildDualTaskDetails/analyzeDualTask ci-dessous), avec
//      entry.kind:'dual-task' et entryMeta.source:'dual-task'.
//      Ne pas verser ces détails dans entry.details (lu par profil,
//      suivi, analyse d’erreurs, calibration) ; si on les y verse,
//      tous ces consommateurs doivent filtrer source==='dual-task'.
//   e) ne jamais ajouter dualTaskBank à loadBanks()/poolFor()/
//      smartSelect()/reserveDefinitions()/entraînement/parcours/
//      évaluations/formes parallèles : seuls des blocs intacts
//      construits par buildDualTaskBattery() peuvent être servis.
//
// INTÉGRATION (coordinateur, fichiers existants — rien n’est fait ici) :
//   1. app.js : route '#/double-tache' → viewDualTask(container, ctx)
//      (js/views-dual-task.js), ctx.startDualTask, entrée de
//      navigation « Double tâche » ; rapport après passation sur
//      '#/double-tache' (dernier résultat) ou une route rapport
//      dédiée passant ctx.entry/ctx.id à viewDualTaskReport().
//   2. Lancement : const built = buildDualTaskBattery(mode) ;
//      new TestEngine({ container, testId:'double-tache',
//        title:'Double tâche (expérimental)', kind:'dual-task', mode,
//        questions:built.questions, entryMeta:built.entryMeta,
//        ...built.engineOptions, onFinish, onExit }) avec
//      engineOptions = { allowBack:false (sinon retour possible vers
//      la présentation/restitution : mesure invalide),
//      difficultyMode:'standard', reserve:[], training:false
//      (le feedback immédiat de l’entraînement révélerait les
//      réponses et casserait le maintien), practiceCount:0,
//      sectionStarts:[], evaluation:null, timeLimitMin }.
//      Ne pas réappliquer modeConfig().timeFactor à timeLimitMin :
//      il est déjà calculé pour le mode (voir estimatedMin).
//      onFinish doit naviguer vers le rapport double tâche, PAS vers
//      le rapport générique (qui afficherait total 0 / indice 0).
//   3. test-engine.js finish() : si kind/source dual-task, capturer
//      les détails AVANT/À CÔTÉ de summarize(), practice compris :
//        const details = buildDualTaskDetails(this.questions,
//          this.answers, this.responseMs, { timestamps:this.dualTimes });
//        entry.dualTask = { experimental:true, validated:false,
//          version:DUAL_TASK_VERSION, details,
//          report:analyzeDualTask(details) };
//      entryMeta est fusionné sous les champs du moteur : kind doit
//      donc être passé au constructeur, pas seulement en entryMeta.
//      Horodatages : généraliser deferredTimes en dualTimes clé
//      `${dualBlock}:${dualPhase}` (deferredTimes actuel ne garde que
//      la première présentation/rappel, insuffisant pour 5 blocs),
//      persisté dans la session comme deferredTimes, pour calculer
//      delayActualSec présentation→restitution par bloc. Une reprise
//      de session au milieu d’un bloc doit être signalée dans
//      l’entrée (délai et interférence réels faussés).
//   4. storage.js : cleanDetail doit conserver dualType, dualBlock,
//      dualPhase, dualRole, condition, source, experimental,
//      excludeFromScoring, targetTokens, givenRaw, delayActualSec
//      (bornés, cleanPlainData) ; cleanHistoryEntry doit conserver
//      source:'dual-task' (aujourd’hui seul 'examiner' survit),
//      experimental et dualTask (cleanPlainData) ; cleanSession doit
//      conserver dualTimes. Sans cela, le rapport relu depuis
//      l’historique perd les erreurs de mémoire fines (l’analyse
//      dégrade alors proprement en exactitude seule).
//   5. questions.js : ne pas passer ces questions par instantiate()
//      sans branche dédiée — withMetadata() transformerait points:0
//      en points de niveau. Le constructeur renvoie des instances
//      déjà prêtes (instantiated:true) ; à défaut, brancher
//      generator:'dual-task' sur instantiateDualTask().
//   6. results.js / profil / suivi / PDF : pour kind 'dual-task',
//      afficher dualTaskReportHTML() (views-dual-task.js) à la place
//      des statistiques globales ; ne pas inclure ces entrées dans
//      les moyennes d’évaluations ni la comparaison de profils.
//   7. service-worker.js : ajouter les deux nouveaux fichiers à la
//      liste précachée. CSS : aucun requis (classes card, notice,
//      lead, muted, btn, table-wrap, badge existantes) ; seul ajout
//      utile, white-space:pre-line sur .stimulus .big pour les
//      présentations code/cible sur deux lignes (sans lui, le saut
//      de ligne se replie en espace, lisible mais moins net).
//   8. tools/verify.mjs : validateDualTaskBank() sans erreur ;
//      ordre baseline→présentation→intercalé→restitution par bloc
//      (enfant et adulte) ; summarize(batterie) total 0 ;
//      analyzeDualTask() sur données synthétiques connues ;
//      aller-retour storage d’une entrée dualTask.
//
// VALIDATION : aucune norme, aucun étalonnage, aucune fidélité
// test-retest, aucune validité démontrée. L’effet d’interférence
// calculé ici compare une baseline courte (1-2 items, toujours avant
// la condition double : effets d’apprentissage, de fatigue et de
// plafond possibles) à 2-3 items intercalés : c’est un repère
// descriptif intra-individuel, pas une mesure clinique des fonctions
// exécutives, pas un diagnostic, pas un QI. Voir DUAL_TASK_WARNING.

import { checkAnswer, describeAnswer, describeCorrect } from './scoring.js';

export const DUAL_TASK_VERSION = 'dual-task-v1-experimental';
export const DUAL_TASK_KIND = 'dual-task';
export const DUAL_TASK_SOURCE = 'dual-task';

export const DUAL_TASK_WARNING =
  'Résultats de double tâche expérimentaux et non validés : aucune norme, ' +
  'aucun étalonnage, aucune mesure clinique des fonctions exécutives, ' +
  'aucun diagnostic et aucun QI. Ils sont rapportés séparément et ne sont ' +
  'jamais fusionnés aux scores des domaines ni à l’indice global. ' +
  'Une validation (fidélité, validité, normes par âge) serait nécessaire ' +
  'avant toute interprétation au-delà d’un repère personnel descriptif.';

export const DUAL_TASK_VALIDATION_WARNING =
  'Validation nécessaire : ces exercices originaux n’ont pas été étalonnés. ' +
  'Les effectifs par type sont très faibles, la condition simple précède ' +
  'toujours la condition double (apprentissage et fatigue possibles) et ' +
  'les tâches des cinq types ne sont pas équivalentes entre elles. ' +
  'Ne compare pas ces chiffres à ceux d’une autre personne ni à un seuil.';

export const DUAL_TASK_TYPES = [
  {
    id: 'numeric-visual',
    label: 'Numérique + visuelle',
    description: 'Conserver une information visuelle (cases ou formes colorées) pendant des calculs, puis la restituer.',
    primaryTask: 'Calculs numériques (gourdes)',
    secondaryTask: 'Information visuelle à conserver',
  },
  {
    id: 'logic-memory',
    label: 'Mémorisation pendant logique',
    description: 'Conserver une liste de mots pendant des problèmes de logique, puis la restituer dans l’ordre.',
    primaryTask: 'Raisonnement logique',
    secondaryTask: 'Liste de mots à conserver',
  },
  {
    id: 'visual-search-constraint',
    label: 'Recherche visuelle + contrainte',
    description: 'Conserver un mot-code et une cible à compter pendant des recherches visuelles, puis restituer le code.',
    primaryTask: 'Recherche visuelle (comptage de cibles)',
    secondaryTask: 'Mot-code et cible à conserver',
  },
  {
    id: 'multi-rules',
    label: 'Plusieurs règles',
    description: 'Conserver une association pendant des classements appliquant deux règles à la fois, puis la restituer.',
    primaryTask: 'Classement selon deux règles simultanées',
    secondaryTask: 'Association à conserver',
  },
  {
    id: 'multi-step',
    label: 'Problèmes multiétapes',
    description: 'Conserver des prix du marché pendant des problèmes en plusieurs étapes, puis les restituer.',
    primaryTask: 'Problèmes multiétapes (gourdes)',
    secondaryTask: 'Prix à conserver',
  },
];

const TYPE_BY_ID = Object.fromEntries(DUAL_TASK_TYPES.map((t) => [t.id, t]));
const LEVELS = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];

/* ---------- Définitions brutes : 5 types × 2 variantes ----------
   Variante A (charge faible, Facile/Intermédiaire : mode enfant et
   familiarisation) et variante B (charge forte, Intermédiaire à
   Expert : mode adulte). Dans chaque bloc, les tâches principales
   progressent en niveau. Contenu original, français, contexte
   haïtien et gourdes quand c’est verbal. La consigne de présentation
   ne contient jamais le stimulus (il est dans stimulusText/Grid,
   masqué par le moteur) ; la restitution ne le réaffiche pas. */

// Specs d’items : { level, type, prompt, explanation, choices?,
// answer?, accepted?, unit?, recommendedSec, targetTokens?,
// orderRelevant?, stimulusGrid? } — converties par makeDefinition().
const BLOCK_SPECS = [
  /* ===== 1. Numérique + visuelle ===== */
  {
    id: 'dual-numvis-a', typeId: 'numeric-visual', variant: 'A',
    retainedLabel: '3 cases allumées sur une grille 3×3', retainedCount: 3,
    baseline: [
      { level: 'Facile', type: 'numeric', prompt: 'Naïka achète 3 mangues à 50 gourdes chacune. Combien paie-t-elle en tout ?', answer: 150, unit: 'gourdes', explanation: 'Condition simple (sans rien à retenir) : 3 × 50 = 150 gourdes.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'numeric', prompt: 'Un cahier coûte 75 gourdes. Combien coûtent 4 cahiers ?', answer: 300, unit: 'gourdes', explanation: 'Condition simple : 4 × 75 = 300 gourdes.', recommendedSec: 30 },
    ],
    presentation: {
      level: 'Facile', showMs: 6000, stimulusGrid: { grid: 3, lit: [0, 4, 7] },
      prompt: 'Mémorise les cases allumées. Tu feras ensuite des calculs, puis on te demandera de retrouver ces cases.',
      explanation: 'Présentation (non notée) : 3 cases allumées à conserver pendant les calculs.',
    },
    primary: [
      { level: 'Facile', type: 'numeric', prompt: 'Calcule : 47 + 38.', answer: 85, explanation: '47 + 38 = 85, pendant que les cases allumées sont conservées en mémoire.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'numeric', prompt: '6 oranges à 35 gourdes chacune : combien en tout ?', answer: 210, unit: 'gourdes', explanation: '6 × 35 = 210 gourdes.', recommendedSec: 35 },
      { level: 'Intermédiaire', type: 'numeric', prompt: 'Tu paies 275 gourdes avec un billet de 500 gourdes. Combien te rend-on ?', answer: 225, unit: 'gourdes', explanation: '500 − 275 = 225 gourdes de monnaie.', recommendedSec: 35 },
    ],
    restitution: {
      level: 'Intermédiaire', type: 'positions', stimulusGrid: { grid: 3, lit: [0, 4, 7] },
      prompt: 'Retrouve les cases qui étaient allumées au début de ce bloc : clique sur les mêmes cases.',
      answer: [0, 4, 7], targetTokens: [0, 4, 7], orderRelevant: false,
      explanation: 'Restitution de l’information visuelle conservée pendant les calculs : les 3 cases allumées.',
      recommendedSec: 40,
    },
  },
  {
    id: 'dual-numvis-b', typeId: 'numeric-visual', variant: 'B',
    retainedLabel: '4 formes colorées dans l’ordre', retainedCount: 4,
    baseline: [
      { level: 'Intermédiaire', type: 'numeric', prompt: '8 articles à 45 gourdes chacun : combien en tout ?', answer: 360, unit: 'gourdes', explanation: 'Condition simple (sans rien à retenir) : 8 × 45 = 360 gourdes.', recommendedSec: 35 },
      { level: 'Difficile', type: 'numeric', prompt: 'Calcule : 125 × 4 − 80.', answer: 420, explanation: 'Condition simple : 125 × 4 = 500, puis 500 − 80 = 420.', recommendedSec: 40 },
    ],
    presentation: {
      level: 'Intermédiaire', showMs: 12000,
      stimulusText: 'cercle rouge  ·  triangle bleu  ·  carre vert  ·  etoile jaune',
      prompt: 'Mémorise les formes et leurs couleurs, dans l’ordre. Tu feras ensuite des calculs, puis on te les redemandera.',
      explanation: 'Présentation (non notée) : 4 formes colorées à conserver pendant les calculs.',
    },
    primary: [
      { level: 'Intermédiaire', type: 'numeric', prompt: 'Calcule : 15 × 24.', answer: 360, explanation: '15 × 24 = 360, pendant que les formes colorées sont conservées en mémoire.', recommendedSec: 35 },
      { level: 'Difficile', type: 'numeric', prompt: 'Trois articles coûtent 275, 180 et 95 gourdes. Total ?', answer: 550, unit: 'gourdes', explanation: '275 + 180 + 95 = 550 gourdes.', recommendedSec: 45 },
      { level: 'Expert', type: 'numeric', prompt: 'Un article de 800 gourdes bénéficie d’une remise de 15 %. Combien paies-tu ?', answer: 680, unit: 'gourdes', explanation: '15 % de 800 = 120 gourdes de remise ; 800 − 120 = 680 gourdes.', recommendedSec: 55 },
    ],
    restitution: {
      level: 'Difficile', type: 'sequence',
      prompt: 'Restitue les formes et leurs couleurs dans l’ordre présenté, sans accent (exemple de format : forme couleur forme couleur).',
      answer: 'cercle rouge triangle bleu carre vert etoile jaune',
      targetTokens: ['cercle', 'rouge', 'triangle', 'bleu', 'carre', 'vert', 'etoile', 'jaune'],
      orderRelevant: true,
      explanation: 'Restitution de l’information visuelle conservée pendant les calculs, dans l’ordre.',
      recommendedSec: 50,
    },
  },

  /* ===== 2. Mémorisation pendant résolution logique ===== */
  {
    id: 'dual-logmem-a', typeId: 'logic-memory', variant: 'A',
    retainedLabel: '4 fruits dans l’ordre', retainedCount: 4,
    baseline: [
      { level: 'Facile', type: 'mcq', prompt: 'Naïka est plus grande que Widson. Widson est plus grand que Ketia. Qui est la plus petite ?', choices: ['Naïka', 'Widson', 'Ketia', 'On ne peut pas savoir'], answer: 2, explanation: 'Condition simple (sans rien à retenir) : Ketia est plus petite que Widson, lui-même plus petit que Naïka.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Suite logique : 2, 5, 8, 11, … Quel nombre vient ensuite ?', choices: ['12', '13', '14', '15'], answer: 2, explanation: 'Condition simple : on ajoute 3 à chaque fois, donc 11 + 3 = 14.', recommendedSec: 30 },
    ],
    presentation: {
      level: 'Facile', showMs: 8000, stimulusText: 'mangue  ·  banane  ·  orange  ·  citron',
      prompt: 'Mémorise ces fruits dans l’ordre. Tu résoudras ensuite des problèmes de logique, puis on te redemandera la liste.',
      explanation: 'Présentation (non notée) : 4 fruits à conserver pendant les problèmes de logique.',
    },
    primary: [
      { level: 'Facile', type: 'mcq', prompt: 'Un mot ne va pas avec les autres. Lequel est l’intrus ?\nriz · maïs · haricot · chaise', choices: ['Riz', 'Maïs', 'Haricot', 'Chaise'], answer: 3, explanation: 'La chaise est un meuble ; les autres sont des aliments, pendant que la liste de fruits est conservée.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Darline arrive avant Emmanuel. Emmanuel arrive avant Samuel. Qui arrive en dernier ?', choices: ['Darline', 'Emmanuel', 'Samuel', 'On ne peut pas savoir'], answer: 2, explanation: 'Ordre d’arrivée : Darline, puis Emmanuel, puis Samuel en dernier.', recommendedSec: 35 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Règle : s’il pleut, le marché se tient sous le hangar couvert. Il pleut. Quelle conclusion est sûre ?', choices: ['Le marché se tient sous le hangar couvert', 'Le marché se tient en plein air', 'Il n’y a pas de marché', 'La pluie va s’arrêter'], answer: 0, explanation: 'La condition de la règle est remplie (il pleut), donc sa conséquence s’applique.', recommendedSec: 35 },
    ],
    restitution: {
      level: 'Intermédiaire', type: 'sequence',
      prompt: 'Restitue la liste de fruits présentée au début de ce bloc, dans le même ordre, séparée par des espaces, sans accent.',
      answer: 'mangue banane orange citron',
      targetTokens: ['mangue', 'banane', 'orange', 'citron'], orderRelevant: true,
      explanation: 'Restitution de la liste conservée pendant les problèmes de logique, dans l’ordre.',
      recommendedSec: 40,
    },
  },
  {
    id: 'dual-logmem-b', typeId: 'logic-memory', variant: 'B',
    retainedLabel: '6 fruits dans l’ordre', retainedCount: 6,
    baseline: [
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Ketia arrive avant Widson, Widson avant Darline, Darline avant Samuel. Qui arrive en deuxième ?', choices: ['Ketia', 'Widson', 'Darline', 'Samuel'], answer: 1, explanation: 'Condition simple (sans rien à retenir) : ordre Ketia, Widson, Darline, Samuel.', recommendedSec: 35 },
      { level: 'Difficile', type: 'mcq', prompt: 'Suite logique : 3, 6, 11, 18, 27, … Quel nombre vient ensuite ?', choices: ['36', '37', '38', '39'], answer: 2, explanation: 'Condition simple : écarts +3, +5, +7, +9, puis +11, donc 27 + 11 = 38.', recommendedSec: 45 },
    ],
    presentation: {
      level: 'Intermédiaire', showMs: 14000,
      stimulusText: 'ananas  ·  goyave  ·  papaye  ·  melon  ·  citron  ·  avocat',
      prompt: 'Mémorise ces fruits dans l’ordre. Tu résoudras ensuite des problèmes de logique, puis on te redemandera la liste.',
      explanation: 'Présentation (non notée) : 6 fruits à conserver pendant les problèmes de logique.',
    },
    primary: [
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Règle : tout tap-tap qui va à Kenscoff passe par Pétion-Ville. Ce tap-tap ne passe pas par Pétion-Ville. Quelle conclusion est sûre ?', choices: ['Il va à Kenscoff', 'Il ne va pas à Kenscoff', 'Il va à Delmas', 'On ne peut rien conclure'], answer: 1, explanation: 'S’il allait à Kenscoff, il passerait par Pétion-Ville ; ce n’est pas le cas, donc il ne va pas à Kenscoff, pendant que la liste est conservée.', recommendedSec: 45 },
      { level: 'Difficile', type: 'mcq', prompt: 'Emmanuel arrive avant Fabiola. Samuel arrive après Fabiola. Darline arrive avant Emmanuel. Quel est l’ordre complet ?', choices: ['Emmanuel, Darline, Fabiola, Samuel', 'Darline, Emmanuel, Fabiola, Samuel', 'Darline, Fabiola, Emmanuel, Samuel', 'Samuel, Fabiola, Emmanuel, Darline'], answer: 1, explanation: 'Darline avant Emmanuel, Emmanuel avant Fabiola, Fabiola avant Samuel.', recommendedSec: 50 },
      { level: 'Expert', type: 'mcq', prompt: 'Dans une classe de 20 élèves, 12 jouent au football, 9 font de la musique et 4 font les deux. Combien ne font ni l’un ni l’autre ?', choices: ['2 élèves', '3 élèves', '4 élèves', '5 élèves'], answer: 1, explanation: '12 + 9 − 4 = 17 élèves font au moins une activité ; 20 − 17 = 3 élèves ne font ni l’un ni l’autre.', recommendedSec: 60 },
    ],
    restitution: {
      level: 'Difficile', type: 'sequence',
      prompt: 'Restitue la liste de fruits présentée au début de ce bloc, dans le même ordre, séparée par des espaces, sans accent.',
      answer: 'ananas goyave papaye melon citron avocat',
      targetTokens: ['ananas', 'goyave', 'papaye', 'melon', 'citron', 'avocat'],
      orderRelevant: true,
      explanation: 'Restitution de la liste conservée pendant les problèmes de logique, dans l’ordre.',
      recommendedSec: 50,
    },
  },

  /* ===== 3. Recherche visuelle avec contrainte secondaire ===== */
  {
    id: 'dual-vissearch-a', typeId: 'visual-search-constraint', variant: 'A',
    retainedLabel: 'un mot-code et la cible ★', retainedCount: 1,
    baseline: [
      { level: 'Facile', type: 'mcq', prompt: 'Combien d’étoiles pleines ★ y a-t-il dans cette rangée ? Les étoiles vides ☆ ne comptent pas.\n★ ☆ ★ ☆ ★ ☆', choices: ['2 étoiles', '3 étoiles', '4 étoiles', '5 étoiles'], answer: 1, explanation: 'Condition simple (sans code à retenir) : 3 étoiles pleines.', recommendedSec: 25 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Combien d’étoiles pleines ★ y a-t-il dans cette grille ? Les étoiles vides ☆ ne comptent pas.\n★ ☆ ☆ ★ ☆\n☆ ★ ☆ ☆ ★', choices: ['3 étoiles', '4 étoiles', '5 étoiles', '6 étoiles'], answer: 1, explanation: 'Condition simple : 2 étoiles pleines par ligne, soit 4 au total.', recommendedSec: 30 },
    ],
    presentation: {
      level: 'Facile', showMs: 8000,
      stimulusText: 'Mot-code : manguier\nCible à compter : ★ (étoile pleine, pas ☆)',
      prompt: 'Mémorise le mot-code et la cible à compter. Tu feras ensuite des recherches visuelles, puis on te redemandera le mot-code.',
      explanation: 'Présentation (non notée) : mot-code et cible à conserver pendant les recherches visuelles.',
    },
    primary: [
      { level: 'Facile', type: 'mcq', prompt: 'Combien d’étoiles pleines ★ y a-t-il dans cette rangée ?\n★ ☆ ★ ★ ☆ ☆ ★ ☆', choices: ['3 étoiles', '4 étoiles', '5 étoiles', '6 étoiles'], answer: 1, explanation: '4 étoiles pleines, pendant que le mot-code est conservé en mémoire.', recommendedSec: 25 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Combien d’étoiles pleines ★ y a-t-il dans cette grille ?\n☆ ★ ☆ ★ ☆\n★ ☆ ☆ ★ ☆', choices: ['5 étoiles', '3 étoiles', '6 étoiles', '4 étoiles'], answer: 3, explanation: '2 étoiles pleines par ligne, soit 4 au total.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Combien d’étoiles pleines ★ y a-t-il dans cette grille ?\n★ ☆ ★ ☆\n☆ ☆ ★ ☆\n★ ☆ ☆ ★', choices: ['4 étoiles', '5 étoiles', '6 étoiles', '7 étoiles'], answer: 1, explanation: '2 + 1 + 2 = 5 étoiles pleines.', recommendedSec: 35 },
    ],
    restitution: {
      level: 'Intermédiaire', type: 'text',
      prompt: 'Quel était le mot-code présenté au début de ce bloc ? (un mot, sans accent)',
      accepted: ['manguier'], answer: 'manguier', targetTokens: ['manguier'],
      orderRelevant: false,
      explanation: 'Restitution du mot-code conservé pendant les recherches visuelles.',
      recommendedSec: 30,
    },
  },
  {
    id: 'dual-vissearch-b', typeId: 'visual-search-constraint', variant: 'B',
    retainedLabel: 'un mot-code en deux mots et la cible « 7 K »', retainedCount: 2,
    baseline: [
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Combien de fois la paire « 7 K » (un 7 juste avant un K) apparaît-elle dans cette série ?\n7 K 3 M 7 K 9 K 7 2', choices: ['1 fois', '2 fois', '3 fois', '4 fois'], answer: 1, explanation: 'Condition simple (sans code à retenir) : la paire « 7 K » apparaît 2 fois ; le « K 7 » ne compte pas.', recommendedSec: 30 },
      { level: 'Difficile', type: 'mcq', prompt: 'Combien de fois la paire « 7 K » (un 7 juste avant un K) apparaît-elle dans cette série ?\nK 7 K 7 3 7 K M K 7 K 9', choices: ['2 fois', '3 fois', '4 fois', '5 fois'], answer: 1, explanation: 'Condition simple : la paire « 7 K » apparaît 3 fois.', recommendedSec: 40 },
    ],
    presentation: {
      level: 'Intermédiaire', showMs: 10000,
      stimulusText: 'Mot-code : riviere bleue\nCible à compter : la paire 7 K (un 7 juste avant un K)',
      prompt: 'Mémorise le mot-code et la cible à compter. Tu feras ensuite des recherches visuelles, puis on te redemandera le mot-code.',
      explanation: 'Présentation (non notée) : mot-code en deux mots et cible à conserver pendant les recherches visuelles.',
    },
    primary: [
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Combien de fois la paire « 7 K » apparaît-elle dans cette série ?\n7 K 9 7 M K 7 K 3 K', choices: ['1 fois', '2 fois', '3 fois', '4 fois'], answer: 1, explanation: 'La paire « 7 K » apparaît 2 fois, pendant que le mot-code est conservé en mémoire.', recommendedSec: 35 },
      { level: 'Difficile', type: 'mcq', prompt: 'Combien de fois la paire « 7 K » apparaît-elle dans cette série ?\n7 7 K K 7 K 3 7 K 7', choices: ['2 fois', '4 fois', '3 fois', '5 fois'], answer: 2, explanation: 'La paire « 7 K » apparaît 3 fois.', recommendedSec: 40 },
      { level: 'Expert', type: 'mcq', prompt: 'Combien de fois la paire « 7 K » apparaît-elle dans cette série ?\nK 7 K 7 K 9 7 K 3 K 7 7 K M 7 K', choices: ['4 fois', '5 fois', '6 fois', '7 fois'], answer: 1, explanation: 'La paire « 7 K » apparaît 5 fois.', recommendedSec: 50 },
    ],
    restitution: {
      level: 'Difficile', type: 'sequence',
      prompt: 'Quel était le mot-code présenté au début de ce bloc ? Écris ses deux mots dans l’ordre, sans accent.',
      answer: 'riviere bleue', targetTokens: ['riviere', 'bleue'], orderRelevant: true,
      explanation: 'Restitution du mot-code conservé pendant les recherches visuelles.',
      recommendedSec: 35,
    },
  },

  /* ===== 4. Manipulation de plusieurs règles ===== */
  {
    id: 'dual-rules-a', typeId: 'multi-rules', variant: 'A',
    retainedLabel: 'association couleur → panier (2 paires)', retainedCount: 2,
    baseline: [
      { level: 'Facile', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = cercle grand, boîte 2 = cercle petit, boîte 3 = carré grand, boîte 4 = carré petit. Où va un grand cercle ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 0, explanation: 'Condition simple (sans association à retenir) : cercle + grand = boîte 1.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = cercle grand, boîte 2 = cercle petit, boîte 3 = carré grand, boîte 4 = carré petit. Où va un petit carré ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 3, explanation: 'Condition simple : carré + petit = boîte 4.', recommendedSec: 30 },
    ],
    presentation: {
      level: 'Facile', showMs: 8000, stimulusText: 'rouge → panier A  ·  bleu → panier B',
      prompt: 'Mémorise quelle couleur va dans quel panier. Tu feras ensuite des classements selon d’autres règles, puis on te redemandera cette association.',
      explanation: 'Présentation (non notée) : association couleur-panier à conserver pendant les classements.',
    },
    primary: [
      { level: 'Facile', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = cercle grand, boîte 2 = cercle petit, boîte 3 = carré grand, boîte 4 = carré petit. Où va un grand carré ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 2, explanation: 'Carré + grand = boîte 3, pendant que l’association couleur-panier est conservée.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = cercle grand, boîte 2 = cercle petit, boîte 3 = carré grand, boîte 4 = carré petit. Où va un petit cercle ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 1, explanation: 'Cercle + petit = boîte 2.', recommendedSec: 30 },
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = cercle grand, boîte 2 = cercle petit, boîte 3 = carré grand, boîte 4 = carré petit. Où va un petit carré rouge ? (la couleur ne compte pas pour ce classement)', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 3, explanation: 'Carré + petit = boîte 4 ; la couleur, à conserver pour plus tard, ne doit pas influencer ce classement.', recommendedSec: 35 },
    ],
    restitution: {
      level: 'Intermédiaire', type: 'sequence',
      prompt: 'Restitue l’association présentée au début de ce bloc, au format : couleur lettre couleur lettre (exemple de format : vert C jaune D).',
      answer: 'rouge A bleu B', targetTokens: ['rouge', 'a', 'bleu', 'b'],
      orderRelevant: true,
      explanation: 'Restitution de l’association couleur-panier conservée pendant les classements.',
      recommendedSec: 40,
    },
  },
  {
    id: 'dual-rules-b', typeId: 'multi-rules', variant: 'B',
    retainedLabel: 'code symbole → chiffre (3 paires)', retainedCount: 3,
    baseline: [
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = pair et plus grand que 10, boîte 2 = pair et 10 ou moins, boîte 3 = impair et plus grand que 10, boîte 4 = impair et 10 ou moins. Où va le nombre 14 ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 0, explanation: 'Condition simple (sans code à retenir) : 14 est pair et plus grand que 10, donc boîte 1.', recommendedSec: 35 },
      { level: 'Difficile', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = pair et plus grand que 10, boîte 2 = pair et 10 ou moins, boîte 3 = impair et plus grand que 10, boîte 4 = impair et 10 ou moins. Où va le nombre 9 ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 3, explanation: 'Condition simple : 9 est impair et 10 ou moins, donc boîte 4.', recommendedSec: 35 },
    ],
    presentation: {
      level: 'Intermédiaire', showMs: 10000,
      stimulusText: 'etoile = 7  ·  cercle = 3  ·  carre = 5',
      prompt: 'Mémorise ce code symbole-chiffre. Tu feras ensuite des classements selon d’autres règles, puis on te redemandera le code.',
      explanation: 'Présentation (non notée) : code symbole-chiffre à conserver pendant les classements.',
    },
    primary: [
      { level: 'Intermédiaire', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = pair et plus grand que 10, boîte 2 = pair et 10 ou moins, boîte 3 = impair et plus grand que 10, boîte 4 = impair et 10 ou moins. Où va le nombre 18 ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 0, explanation: '18 est pair et plus grand que 10, donc boîte 1, pendant que le code est conservé.', recommendedSec: 35 },
      { level: 'Difficile', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = pair et plus grand que 10, boîte 2 = pair et 10 ou moins, boîte 3 = impair et plus grand que 10, boîte 4 = impair et 10 ou moins. Où va le nombre 15 ?', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 2, explanation: '15 est impair et plus grand que 10, donc boîte 3.', recommendedSec: 35 },
      { level: 'Expert', type: 'mcq', prompt: 'Classement selon deux règles : boîte 1 = pair et plus grand que 10, boîte 2 = pair et 10 ou moins, boîte 3 = impair et plus grand que 10, boîte 4 = impair et 10 ou moins. Où va le nombre 8, présenté avec une étoile ? (le symbole ne compte pas pour ce classement)', choices: ['Boîte 1', 'Boîte 2', 'Boîte 3', 'Boîte 4'], answer: 1, explanation: '8 est pair et 10 ou moins, donc boîte 2 ; le symbole, lié au code à conserver, ne doit pas influencer ce classement.', recommendedSec: 40 },
    ],
    restitution: {
      level: 'Difficile', type: 'sequence',
      prompt: 'Restitue le code présenté au début de ce bloc, au format : symbole chiffre symbole chiffre symbole chiffre, sans accent.',
      answer: 'etoile 7 cercle 3 carre 5',
      targetTokens: ['etoile', '7', 'cercle', '3', 'carre', '5'], orderRelevant: true,
      explanation: 'Restitution du code symbole-chiffre conservé pendant les classements.',
      recommendedSec: 45,
    },
  },

  /* ===== 5. Problèmes multiétapes ===== */
  {
    id: 'dual-multistep-a', typeId: 'multi-step', variant: 'A',
    retainedLabel: 'prix de 3 articles du marché', retainedCount: 3,
    baseline: [
      { level: 'Facile', type: 'numeric', prompt: 'Widson achète 2 mangues à 50 gourdes et 1 orange à 30 gourdes. Combien paie-t-il en tout ?', answer: 130, unit: 'gourdes', explanation: 'Condition simple (sans prix à retenir) : 2 × 50 + 30 = 130 gourdes.', recommendedSec: 40 },
      { level: 'Intermédiaire', type: 'numeric', prompt: 'Ketia achète un article à 200 gourdes et un autre à 75 gourdes. Elle paie avec 500 gourdes. Combien lui rend-on ?', answer: 225, unit: 'gourdes', explanation: 'Condition simple : 200 + 75 = 275 ; 500 − 275 = 225 gourdes.', recommendedSec: 45 },
    ],
    presentation: {
      level: 'Facile', showMs: 10000,
      stimulusText: 'riz : 250 gourdes  ·  mais : 125 gourdes  ·  savon : 60 gourdes',
      prompt: 'Mémorise ces prix du marché. Tu résoudras ensuite d’autres problèmes, puis on te redemandera ces prix.',
      explanation: 'Présentation (non notée) : prix de 3 articles à conserver pendant les problèmes multiétapes.',
    },
    primary: [
      { level: 'Facile', type: 'numeric', prompt: 'Darline achète 3 cahiers à 60 gourdes et 1 crayon à 25 gourdes. Total ?', answer: 205, unit: 'gourdes', explanation: '3 × 60 + 25 = 205 gourdes, pendant que les prix présentés sont conservés.', recommendedSec: 40 },
      { level: 'Intermédiaire', type: 'numeric', prompt: 'Emmanuel achète 4 oranges à 35 gourdes. Il paie avec 200 gourdes. Combien lui rend-on ?', answer: 60, unit: 'gourdes', explanation: '4 × 35 = 140 ; 200 − 140 = 60 gourdes.', recommendedSec: 45 },
      { level: 'Intermédiaire', type: 'numeric', prompt: 'On partage 360 gourdes entre 3 enfants à parts égales. Chaque enfant dépense ensuite 45 gourdes. Combien reste-t-il à chaque enfant ?', answer: 75, unit: 'gourdes', explanation: '360 ÷ 3 = 120 gourdes par enfant ; 120 − 45 = 75 gourdes.', recommendedSec: 50 },
    ],
    restitution: {
      level: 'Intermédiaire', type: 'sequence',
      prompt: 'Restitue les prix présentés au début de ce bloc, au format : article prix article prix article prix, sans accent.',
      answer: 'riz 250 mais 125 savon 60',
      targetTokens: ['riz', '250', 'mais', '125', 'savon', '60'], orderRelevant: true,
      explanation: 'Restitution des prix conservés pendant les problèmes multiétapes.',
      recommendedSec: 45,
    },
  },
  {
    id: 'dual-multistep-b', typeId: 'multi-step', variant: 'B',
    retainedLabel: 'prix de 4 articles du marché', retainedCount: 4,
    baseline: [
      { level: 'Intermédiaire', type: 'numeric', prompt: 'Fabiola achète 5 articles à 120 gourdes. La marchande lui fait une remise de 50 gourdes sur le total. Combien paie-t-elle ?', answer: 550, unit: 'gourdes', explanation: 'Condition simple (sans prix à retenir) : 5 × 120 = 600 ; 600 − 50 = 550 gourdes.', recommendedSec: 45 },
      { level: 'Difficile', type: 'numeric', prompt: 'Samuel a 1 000 gourdes. Il achète 3 articles à 175 gourdes, puis donne 75 gourdes à son frère. Combien lui reste-t-il ?', answer: 400, unit: 'gourdes', explanation: 'Condition simple : 3 × 175 = 525 ; 1 000 − 525 − 75 = 400 gourdes.', recommendedSec: 55 },
    ],
    presentation: {
      level: 'Intermédiaire', showMs: 14000,
      stimulusText: 'huile : 400 gourdes  ·  sucre : 90 gourdes  ·  cafe : 175 gourdes  ·  bougie : 35 gourdes',
      prompt: 'Mémorise ces prix du marché. Tu résoudras ensuite d’autres problèmes, puis on te redemandera ces prix.',
      explanation: 'Présentation (non notée) : prix de 4 articles à conserver pendant les problèmes multiétapes.',
    },
    primary: [
      { level: 'Intermédiaire', type: 'numeric', prompt: 'Naïka achète 4 articles à 150 gourdes et 2 articles à 75 gourdes. Total ?', answer: 750, unit: 'gourdes', explanation: '4 × 150 + 2 × 75 = 600 + 150 = 750 gourdes, pendant que les prix présentés sont conservés.', recommendedSec: 50 },
      { level: 'Difficile', type: 'numeric', prompt: 'Un article de 640 gourdes bénéficie d’une remise de 25 %. Combien paies-tu ?', answer: 480, unit: 'gourdes', explanation: '25 % de 640 = 160 gourdes de remise ; 640 − 160 = 480 gourdes.', recommendedSec: 55 },
      { level: 'Expert', type: 'numeric', prompt: 'On a 1 200 gourdes. On en dépense les 3/8, puis on partage le reste entre 3 personnes à parts égales. Combien reçoit chaque personne ?', answer: 250, unit: 'gourdes', explanation: '3/8 de 1 200 = 450 gourdes dépensées ; reste 750 gourdes ; 750 ÷ 3 = 250 gourdes par personne.', recommendedSec: 65 },
    ],
    restitution: {
      level: 'Difficile', type: 'sequence',
      prompt: 'Restitue les prix présentés au début de ce bloc, au format : article prix article prix article prix article prix, sans accent.',
      answer: 'huile 400 sucre 90 cafe 175 bougie 35',
      targetTokens: ['huile', '400', 'sucre', '90', 'cafe', '175', 'bougie', '35'],
      orderRelevant: true,
      explanation: 'Restitution des prix conservés pendant les problèmes multiétapes.',
      recommendedSec: 55,
    },
  },
];

/* ---------- Fabrique de définitions (format moteur existant) ---------- */

const PHASE_META = {
  baseline: { role: 'primary', condition: 'single' },
  presentation: { role: 'presentation', condition: 'dual' },
  interleaved: { role: 'primary', condition: 'dual' },
  restitution: { role: 'secondary', condition: 'dual' },
};

function makeDefinition(block, phase, suffix, spec) {
  const type = TYPE_BY_ID[block.typeId];
  const meta = PHASE_META[phase];
  const def = {
    id: `${block.id}-${suffix}`,
    // Hors banques/domaines ordinaires : voir exclusion en en-tête.
    family: 'dual-task',
    domain: 'dual-task',
    source: DUAL_TASK_SOURCE,
    kind: DUAL_TASK_KIND,
    dualTask: true,
    experimental: true,
    validated: false,
    excludeFromScoring: true,
    scored: false,
    // Garde-fou summarize() actuel : voir en-tête, point (b).
    practice: true,
    points: 0,
    generator: 'dual-task',
    type: spec.type || 'mcq',
    level: spec.level,
    category: type.label,
    subcategory: type.label,
    prompt: spec.prompt,
    explanation: spec.explanation,
    recommendedSec: spec.recommendedSec || 40,
    dualType: block.typeId,
    dualBlock: block.id,
    dualVariant: block.variant,
    dualPhase: phase,
    dualRole: meta.role,
    condition: meta.condition,
    params: {
      dualTaskVersion: DUAL_TASK_VERSION,
      retainedLabel: block.retainedLabel,
      retainedCount: block.retainedCount,
      primaryTask: type.primaryTask,
      secondaryTask: type.secondaryTask,
    },
  };
  if (Array.isArray(spec.choices)) {
    def.choices = spec.choices.map((label) => ({ label }));
  }
  if (spec.answer !== undefined) def.answer = spec.answer;
  if (Array.isArray(spec.accepted)) def.accepted = [...spec.accepted];
  if (spec.unit) def.unit = spec.unit;
  if (phase === 'presentation') {
    // Phase d’affichage du moteur : stimulus masqué après showMs.
    // Les deux choix sont de simples boutons d’avancement (comme la
    // présentation du rappel différé) : aucun n’est « faux ».
    def.type = 'mcq';
    def.choices = [{ label: 'Je l’ai mémorisé, on continue' }, { label: 'C’est noté, on continue' }];
    def.answer = 0;
    def.showPhase = true;
    def.showMs = spec.showMs || 8000;
    def.recommendedSec = Math.ceil(def.showMs / 1000) + 10;
    if (spec.stimulusText) def.stimulusText = spec.stimulusText;
    if (spec.stimulusGrid) def.stimulusGrid = JSON.parse(JSON.stringify(spec.stimulusGrid));
  }
  if (phase === 'restitution') {
    def.targetTokens = [...(spec.targetTokens || [])];
    def.orderRelevant = spec.orderRelevant !== false;
    def.params.targetTokens = [...def.targetTokens];
    def.params.orderRelevant = def.orderRelevant;
    def.params.memoryErrorMode = 'tokens';
    // Positions : stimulusGrid ne sert qu’à dimensionner la grille de
    // réponse (le moteur n’affiche les cases allumées qu’en phase
    // show, jamais atteinte ici : showPhase absent, family ≠ memory).
    if (spec.stimulusGrid) def.stimulusGrid = JSON.parse(JSON.stringify(spec.stimulusGrid));
  }
  return def;
}

function blockDefinitionsFromSpec(block) {
  return [
    ...block.baseline.map((spec, i) => makeDefinition(block, 'baseline', `base-${i + 1}`, spec)),
    makeDefinition(block, 'presentation', 'pres', block.presentation),
    ...block.primary.map((spec, i) => makeDefinition(block, 'interleaved', `prim-${i + 1}`, spec)),
    makeDefinition(block, 'restitution', 'rest', block.restitution),
  ];
}

// Banque complète : 5 types × 2 variantes × (2 baselines + 1
// présentation + 3 tâches intercalées + 1 restitution) = 70 items.
// À ne jamais verser dans les banques ordinaires (voir en-tête).
export const dualTaskBank = BLOCK_SPECS.flatMap(blockDefinitionsFromSpec);

export const DUAL_TASK_BLOCKS = BLOCK_SPECS.map((block) => ({
  id: block.id,
  typeId: block.typeId,
  variant: block.variant,
  retainedLabel: block.retainedLabel,
  retainedCount: block.retainedCount,
  definitionIds: blockDefinitionsFromSpec(block).map((q) => q.id),
}));

const BANK_BY_ID = new Map(dualTaskBank.map((q) => [q.id, q]));

export function dualTaskBlockDefinitions(blockId) {
  return dualTaskBank.filter((q) => q.dualBlock === blockId);
}

/* Instanciation : copie profonde + mélange des choix (mcq) avec
   remappage de la réponse, comme instantiateMemoryAdvanced/
   instantiateAttention. Les boutons d’avancement d’une présentation
   ne sont pas mélangés. options : { rng, shuffleChoices }. */
export function instantiateDualTask(definition, options = {}) {
  const instance = JSON.parse(JSON.stringify(definition));
  const rng = options.rng || Math.random;
  if (options.shuffleChoices !== false && instance.dualPhase !== 'presentation'
      && Array.isArray(instance.choices) && instance.choices.length > 1) {
    const order = instance.choices.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    instance.choices = order.map((i) => instance.choices[i]);
    if (typeof instance.answer === 'number') {
      instance.answer = order.indexOf(instance.answer);
    } else if (Array.isArray(instance.answer)) {
      instance.answer = instance.answer.map((a) => order.indexOf(a)).sort((a, b) => a - b);
    }
  }
  instance.instantiated = true;
  return instance;
}

/* ---------- Constructeur de batterie ----------
   buildDualTaskBattery(mode, options) :
   - mode 'child' : variante A (charge faible), 1 baseline et 2 tâches
     intercalées par bloc → 5 blocs × 5 items = 25 items ;
   - mode 'adult' (défaut) : variante B (charge forte), 2 baselines
     et 3 tâches intercalées par bloc → 5 blocs × 7 items = 35 items.
   options : { variant:'A'|'B'|'both', types:[ids], baselineCount:0..2,
   interleavedCount:1..3, rng, shuffleChoices }.
   'both' sert les 5 blocs A puis les 5 blocs B (batterie longue de
   recherche, progression de charge, répétition des types espacée).
   Ordre garanti par bloc : baseline(s) → présentation → tâche(s)
   intercalée(s) → restitution. Les questions sont des instances
   prêtes pour TestEngine (ne pas les repasser par instantiate()). */
export function buildDualTaskBattery(mode = 'adult', options = {}) {
  const resolvedMode = mode === 'child' ? 'child' : 'adult';
  const variant = options.variant
    || (resolvedMode === 'child' ? 'A' : 'B');
  if (!['A', 'B', 'both'].includes(variant)) {
    throw new RangeError(`Variante double tâche inconnue : ${variant}`);
  }
  const typeIds = Array.isArray(options.types) && options.types.length
    ? options.types : DUAL_TASK_TYPES.map((t) => t.id);
  for (const id of typeIds) {
    if (!TYPE_BY_ID[id]) throw new RangeError(`Type de double tâche inconnu : ${id}`);
  }
  const clampCount = (value, fallback, min, max) => {
    const n = Number.isInteger(value) ? value : fallback;
    return Math.max(min, Math.min(max, n));
  };
  const baselineCount = clampCount(
    options.baselineCount, resolvedMode === 'child' ? 1 : 2, 0, 2);
  const interleavedCount = clampCount(
    options.interleavedCount, resolvedMode === 'child' ? 2 : 3, 1, 3);
  const variants = variant === 'both' ? ['A', 'B'] : [variant];

  const questions = [];
  const blocks = [];
  for (const v of variants) {
    for (const typeId of typeIds) {
      const spec = BLOCK_SPECS.find((b) => b.typeId === typeId && b.variant === v);
      const defs = dualTaskBlockDefinitions(spec.id);
      const picked = [
        ...defs.filter((q) => q.dualPhase === 'baseline').slice(0, baselineCount),
        ...defs.filter((q) => q.dualPhase === 'presentation'),
        ...defs.filter((q) => q.dualPhase === 'interleaved').slice(0, interleavedCount),
        ...defs.filter((q) => q.dualPhase === 'restitution'),
      ];
      const blockQuestions = picked.map((def) => instantiateDualTask(def, options));
      blockQuestions.forEach((q) => {
        q.dualOrder = questions.length;
        q.dualBlockOrder = blocks.length;
        questions.push(q);
      });
      blocks.push({
        blockId: spec.id,
        typeId,
        typeLabel: TYPE_BY_ID[typeId].label,
        variant: v,
        retainedLabel: spec.retainedLabel,
        retainedCount: spec.retainedCount,
        questionIds: blockQuestions.map((q) => q.id),
        phases: blockQuestions.map((q) => q.dualPhase),
      });
    }
  }

  const countPhase = (phase) => questions.filter((q) => q.dualPhase === phase).length;
  const estimatedSec = questions.reduce(
    (sum, q) => sum + (q.recommendedSec || 40), 0);
  // Marge de lecture/transition ; mode enfant déjà allégé par la
  // variante A et les comptes réduits (ne pas réappliquer timeFactor).
  const timeLimitMin = Math.max(5, Math.ceil((estimatedSec * 1.25) / 60));

  return {
    kind: DUAL_TASK_KIND,
    source: DUAL_TASK_SOURCE,
    experimental: true,
    validated: false,
    version: DUAL_TASK_VERSION,
    mode: resolvedMode,
    variant,
    questions,
    blocks,
    counts: {
      total: questions.length,
      blocks: blocks.length,
      baseline: countPhase('baseline'),
      presentation: countPhase('presentation'),
      primary: countPhase('interleaved'),
      secondary: countPhase('restitution'),
    },
    estimatedMin: Math.round(estimatedSec / 60),
    // À étaler dans le constructeur TestEngine (voir en-tête).
    engineOptions: {
      allowBack: false,
      difficultyMode: 'standard',
      reserve: [],
      training: false,
      practiceCount: 0,
      sectionStarts: [],
      evaluation: null,
      timeLimitMin,
    },
    // entryMeta est fusionné SOUS les champs du moteur : kind doit
    // aussi être passé au constructeur TestEngine.
    entryMeta: {
      source: DUAL_TASK_SOURCE,
      experimental: true,
      validated: false,
      dualTaskVersion: DUAL_TASK_VERSION,
      dualTaskBattery: {
        mode: resolvedMode,
        variant,
        blockIds: blocks.map((b) => b.blockId),
        typeIds: [...typeIds],
        baselineCount,
        interleavedCount,
      },
    },
    warnings: [DUAL_TASK_WARNING, DUAL_TASK_VALIDATION_WARNING],
  };
}

/* Validation structurelle de la banque (pour tools/verify.mjs).
   Renvoie une liste d’erreurs (vide = valide). */
export function validateDualTaskBank(bank = dualTaskBank) {
  const errors = [];
  if (!Array.isArray(bank) || !bank.length) return ['Banque double tâche vide ou invalide'];
  const seen = new Set();
  for (const q of bank) {
    const at = `dual-task/${q.id || '?'}`;
    if (!q.id) errors.push(`${at}: id manquant`);
    if (seen.has(q.id)) errors.push(`${at}: id en double`);
    seen.add(q.id);
    if (!TYPE_BY_ID[q.dualType]) errors.push(`${at}: dualType inconnu « ${q.dualType} »`);
    if (!PHASE_META[q.dualPhase]) errors.push(`${at}: dualPhase inconnue « ${q.dualPhase} »`);
    if (!LEVELS.includes(q.level)) errors.push(`${at}: niveau invalide « ${q.level} »`);
    if (!q.prompt) errors.push(`${at}: consigne manquante`);
    if (!q.explanation) errors.push(`${at}: explication manquante`);
    // Exclusion du scoring : chaque garde-fou doit être présent.
    if (q.family !== 'dual-task' || q.domain !== 'dual-task') {
      errors.push(`${at}: family/domain doivent valoir 'dual-task' (hors domaines)`);
    }
    if (q.source !== DUAL_TASK_SOURCE || q.kind !== DUAL_TASK_KIND) {
      errors.push(`${at}: source/kind doivent valoir 'dual-task'`);
    }
    if (q.experimental !== true || q.excludeFromScoring !== true
        || q.scored !== false || q.practice !== true || q.points !== 0) {
      errors.push(`${at}: garde-fous d’exclusion du scoring incomplets`);
    }
    const meta = PHASE_META[q.dualPhase];
    if (meta && (q.dualRole !== meta.role || q.condition !== meta.condition)) {
      errors.push(`${at}: dualRole/condition incohérents avec la phase`);
    }
    if (q.type === 'mcq') {
      if (!Array.isArray(q.choices) || q.choices.length < 2) {
        errors.push(`${at}: choix insuffisants`);
      } else if (typeof q.answer !== 'number' || q.answer < 0 || q.answer >= q.choices.length) {
        errors.push(`${at}: bonne réponse hors des choix`);
      }
    }
    if (q.type === 'numeric' && typeof q.answer !== 'number') {
      errors.push(`${at}: réponse numérique absente`);
    }
    if (q.type === 'text' && (!Array.isArray(q.accepted) || !q.accepted.length)) {
      errors.push(`${at}: réponses texte acceptées absentes`);
    }
    if (q.type === 'sequence' && typeof q.answer !== 'string') {
      errors.push(`${at}: réponse séquence absente`);
    }
    if (q.type === 'positions' && !Array.isArray(q.answer)) {
      errors.push(`${at}: réponse positions absente`);
    }
    if (q.dualPhase === 'presentation') {
      if (q.showPhase !== true || !(q.stimulusText || q.stimulusGrid)) {
        errors.push(`${at}: présentation sans showPhase/stimulus`);
      }
      if (q.stimulusText && q.prompt.includes(q.stimulusText)) {
        errors.push(`${at}: le stimulus ne doit pas figurer dans la consigne`);
      }
    }
    if (q.dualPhase === 'restitution') {
      if (!Array.isArray(q.targetTokens) || !q.targetTokens.length) {
        errors.push(`${at}: restitution sans targetTokens (erreurs de mémoire non mesurables)`);
      }
      if (q.showPhase) errors.push(`${at}: la restitution ne doit pas réafficher le stimulus`);
    }
  }
  // Structure par bloc : baseline(s) → présentation → intercalé(s) →
  // restitution, dans l’ordre de la banque.
  const byBlock = new Map();
  for (const q of bank) {
    if (!byBlock.has(q.dualBlock)) byBlock.set(q.dualBlock, []);
    byBlock.get(q.dualBlock).push(q);
  }
  for (const [blockId, items] of byBlock) {
    const phases = items.map((q) => q.dualPhase);
    const count = (phase) => phases.filter((p) => p === phase).length;
    if (count('presentation') !== 1) errors.push(`${blockId}: exactement 1 présentation attendue`);
    if (count('restitution') !== 1) errors.push(`${blockId}: exactement 1 restitution attendue`);
    if (count('baseline') < 1) errors.push(`${blockId}: au moins 1 baseline (condition simple) attendue`);
    if (count('interleaved') < 2) errors.push(`${blockId}: au moins 2 tâches intercalées attendues`);
    const order = { baseline: 0, presentation: 1, interleaved: 2, restitution: 3 };
    for (let i = 1; i < phases.length; i++) {
      if (order[phases[i]] < order[phases[i - 1]]) {
        errors.push(`${blockId}: ordre baseline→présentation→intercalé→restitution rompu`);
        break;
      }
    }
    const types = new Set(items.map((q) => q.dualType));
    if (types.size !== 1) errors.push(`${blockId}: un seul type par bloc attendu`);
  }
  for (const type of DUAL_TASK_TYPES) {
    if (!bank.some((q) => q.dualType === type.id)) {
      errors.push(`Type ${type.id} absent de la banque`);
    }
  }
  return errors;
}

// Résumé machine-lisible du contrat d’intégration (détail en en-tête).
export const DUAL_TASK_INTEGRATION = Object.freeze({
  route: '#/double-tache',
  testId: 'double-tache',
  kind: DUAL_TASK_KIND,
  source: DUAL_TASK_SOURCE,
  historyField: 'dualTask',
  engine: {
    allowBack: false, difficultyMode: 'standard', reserve: [],
    training: false, practiceCount: 0, evaluation: null,
  },
  scoringExclusion:
    'practice:true + excludeFromScoring + source dual-task : jamais dans '
    + 'domaines, radar, indice global, points, profil ni suivi.',
  bankRule:
    'Ne jamais ajouter dualTaskBank aux banques/pools ordinaires ; '
    + 'servir uniquement des blocs intacts via buildDualTaskBattery().',
});

/* ---------- Détails séparés (champ entry.dualTask.details) ----------
   À appeler par le moteur en fin de passation, practice compris :
   summarize() exclut ces items du scoring global, donc leurs détails
   ne doivent pas être cherchés dans summary.details. */
export function buildDualTaskDetails(questions = [], answers = [], responseMs = [], options = {}) {
  const timestamps = options.timestamps || {};
  const stamp = (blockId, phase) => {
    const v = timestamps[`${blockId}:${phase}`];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };
  return (Array.isArray(questions) ? questions : []).map((q, i) => {
    const answer = answers[i] ?? null;
    const isPresentation = q.dualPhase === 'presentation';
    const detail = {
      questionId: q.id,
      prompt: q.prompt,
      category: q.category,
      subcategory: q.subcategory || q.category,
      level: q.level,
      type: q.type,
      family: 'dual-task',
      domain: 'dual-task',
      source: DUAL_TASK_SOURCE,
      kind: DUAL_TASK_KIND,
      experimental: true,
      validated: false,
      excludeFromScoring: true,
      dualType: q.dualType,
      dualBlock: q.dualBlock,
      dualVariant: q.dualVariant || null,
      dualPhase: q.dualPhase,
      dualRole: q.dualRole,
      condition: q.condition,
      scored: !isPresentation,
      // Présentation : correct null (jamais comptée comme échec).
      correct: isPresentation ? null : checkAnswer(q, answer),
      given: describeAnswer(q, answer),
      // Réponse brute : indispensable aux erreurs de mémoire fines
      // (positions, séquences) ; à borner/assainir côté storage.
      givenRaw: Array.isArray(answer) ? [...answer] : answer,
      expected: describeCorrect(q),
      explanation: q.explanation || '',
      responseMs: typeof responseMs[i] === 'number' && Number.isFinite(responseMs[i])
        ? responseMs[i] : null,
    };
    if (q.dualPhase === 'restitution') {
      detail.targetTokens = [...(q.targetTokens || [])];
      detail.orderRelevant = q.orderRelevant !== false;
      const presentedAt = stamp(q.dualBlock, 'presentation');
      const restitutedAt = stamp(q.dualBlock, 'restitution');
      if (presentedAt !== null && restitutedAt !== null) {
        detail.delayActualSec = Math.max(
          0, Math.round((restitutedAt - presentedAt) / 1000));
      }
    }
    if (q.params && q.params.retainedLabel) {
      detail.retainedLabel = q.params.retainedLabel;
      detail.retainedCount = q.params.retainedCount ?? null;
    }
    return detail;
  });
}

/* ---------- Erreurs de mémoire : restitution par jetons ----------
   Comparaison en multi-ensembles (les doublons comptent), insensible
   à la casse et aux accents pour le texte :
   - hits       : jetons cibles retrouvés ;
   - omissions  : jetons cibles non restitués ;
   - intrusions : jetons restitués qui n’étaient pas présentés ;
   - ordre      : ordre relatif des jetons retrouvés (si pertinent
     et au moins 2 retrouvés, sinon orderPreserved = null).
   recallRate = hits / cibles ; intrusionRate = intrusions / jetons
   restitués (null si rien n’a été restitué). */
export function tokenizeDualAnswer(given) {
  if (given === null || given === undefined || given === '') return [];
  if (Array.isArray(given)) return given.flatMap((v) => tokenizeDualAnswer(v));
  return String(given)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(Boolean);
}

export function scoreDualRestitution(given, targetTokens = [], options = {}) {
  const orderRelevant = options.orderRelevant !== false;
  const givenTokens = tokenizeDualAnswer(given);
  const targets = tokenizeDualAnswer(targetTokens);
  const remainingTarget = new Map();
  for (const t of targets) remainingTarget.set(t, (remainingTarget.get(t) || 0) + 1);
  const hitsInGivenOrder = [];
  const intrusionTokens = [];
  for (const token of givenTokens) {
    if ((remainingTarget.get(token) || 0) > 0) {
      remainingTarget.set(token, remainingTarget.get(token) - 1);
      hitsInGivenOrder.push(token);
    } else {
      intrusionTokens.push(token);
    }
  }
  const omissionTokens = [];
  for (const [token, count] of remainingTarget) {
    for (let i = 0; i < count; i++) omissionTokens.push(token);
  }
  const remainingGiven = new Map();
  for (const t of givenTokens) remainingGiven.set(t, (remainingGiven.get(t) || 0) + 1);
  const hitsInTargetOrder = [];
  for (const token of targets) {
    if ((remainingGiven.get(token) || 0) > 0) {
      remainingGiven.set(token, remainingGiven.get(token) - 1);
      hitsInTargetOrder.push(token);
    }
  }
  const hits = hitsInGivenOrder.length;
  const orderPreserved = !orderRelevant || hits < 2
    ? null
    : JSON.stringify(hitsInGivenOrder) === JSON.stringify(hitsInTargetOrder);
  const exactTokens = orderRelevant
    ? JSON.stringify(givenTokens) === JSON.stringify(targets)
    : givenTokens.length === targets.length && hits === targets.length;
  return {
    targetCount: targets.length,
    givenCount: givenTokens.length,
    givenTokens,
    targetTokens: targets,
    hits,
    omissions: omissionTokens.length,
    omissionTokens,
    intrusions: intrusionTokens.length,
    intrusionTokens,
    recallRate: targets.length ? hits / targets.length : null,
    omissionRate: targets.length ? omissionTokens.length / targets.length : null,
    intrusionRate: givenTokens.length ? intrusionTokens.length / givenTokens.length : null,
    orderRelevant,
    orderPreserved,
    exactTokens,
  };
}

/* ---------- Normalisation des détails pour l’analyse ----------
   Formes acceptées :
   1. buildDualTaskDetails() (forme canonique, champ séparé) ;
   2. summarize() : { question:{...instance}, answer, correct, responseMs } ;
   3. historique stocké : { questionId, correct, given, expected,
      responseMs, dualType?, dualPhase?, … } enrichi depuis la banque
      par questionId (les champs dual* stockés priment) ;
   4. synthétique de test : { dualType, dualRole, condition, correct,
      responseMs, targetTokens?, givenRaw? }.
   Une restitution « positions » relue sans givenRaw (libellé seul)
   n’est pas cotable en jetons : erreurs de mémoire alors non
   mesurables pour cet item, exactitude seule conservée. */
function finiteMs(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
}

export function normalizeDualDetail(detail) {
  if (!detail || typeof detail !== 'object') return null;
  const q = detail.question && typeof detail.question === 'object' ? detail.question : null;
  const id = (q && q.id) || detail.questionId || detail.id || null;
  const def = (id && BANK_BY_ID.get(id)) || {};
  const pick = (key) => (detail[key] !== undefined ? detail[key]
    : q && q[key] !== undefined ? q[key] : def[key]);
  const dualPhase = pick('dualPhase') || null;
  const dualRole = pick('dualRole')
    || (dualPhase ? PHASE_META[dualPhase] && PHASE_META[dualPhase].role : null);
  const condition = pick('condition')
    || (dualPhase ? PHASE_META[dualPhase] && PHASE_META[dualPhase].condition : null);
  const dualType = pick('dualType') || null;
  if (!dualType && !dualRole && !def.id) return null;

  const hasRaw = 'givenRaw' in detail || (q !== null && 'answer' in detail);
  const givenRaw = 'givenRaw' in detail ? detail.givenRaw
    : q !== null && 'answer' in detail ? detail.answer : undefined;
  let correct = null;
  if (dualPhase === 'presentation' || dualRole === 'presentation') {
    correct = null;
  } else if (typeof detail.correct === 'boolean') {
    correct = detail.correct;
  } else if (q && 'answer' in detail) {
    correct = checkAnswer(q, detail.answer);
  }

  const targetTokens = pick('targetTokens')
    || (def.params && def.params.targetTokens) || null;
  const orderRelevant = pick('orderRelevant') !== false;
  const type = pick('type') || null;
  let tokenScore = null;
  if (dualRole === 'secondary' && Array.isArray(targetTokens) && targetTokens.length) {
    if (hasRaw) {
      let givenForTokens = givenRaw;
      // Choix multiples : indices → libellés avant cotation.
      if (Array.isArray(givenRaw) && q && Array.isArray(q.choices) && type === 'multi') {
        givenForTokens = givenRaw.map((i) => {
          const c = q.choices[Number(i)];
          return c ? (c.label ?? String(i)) : String(i);
        });
      }
      tokenScore = scoreDualRestitution(givenForTokens, targetTokens, { orderRelevant });
    } else if (typeof detail.given === 'string' && type !== 'positions') {
      tokenScore = scoreDualRestitution(
        detail.given === 'Sans réponse' ? '' : detail.given,
        targetTokens, { orderRelevant });
    }
  }

  return {
    id,
    dualType,
    dualBlock: pick('dualBlock') || null,
    dualVariant: pick('dualVariant') || null,
    dualPhase,
    dualRole,
    condition,
    level: pick('level') || null,
    type,
    correct,
    responseMs: finiteMs(detail.responseMs ?? (q && q.responseMs)),
    given: detail.given ?? null,
    givenRaw: hasRaw ? givenRaw : undefined,
    targetTokens: Array.isArray(targetTokens) ? [...targetTokens] : null,
    orderRelevant,
    tokenScore,
    delayActualSec: typeof detail.delayActualSec === 'number'
      && Number.isFinite(detail.delayActualSec) && detail.delayActualSec >= 0
      ? detail.delayActualSec : null,
  };
}

export function normalizeDualDetails(details = []) {
  const list = Array.isArray(details) ? details
    : details && Array.isArray(details.details) ? details.details
    : details && details.dualTask && Array.isArray(details.dualTask.details)
      ? details.dualTask.details : [];
  return list.map(normalizeDualDetail).filter(Boolean);
}

/* ---------- Statistiques de base (pures, exactes) ---------- */

export function dualMean(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
export function dualMedian(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x))
    .sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

// exactitude : fraction exacte ; percent : arrondi d’affichage.
function bucket(records) {
  const scored = records.filter((d) => typeof d.correct === 'boolean');
  const total = scored.length;
  const correct = scored.filter((d) => d.correct).length;
  const times = scored.map((d) => d.responseMs).filter((x) => x !== null);
  const correctTimes = scored.filter((d) => d.correct)
    .map((d) => d.responseMs).filter((x) => x !== null);
  return {
    total,
    correct,
    wrong: total - correct,
    accuracy: total ? correct / total : null,
    percent: total ? Math.round((correct / total) * 100) : null,
    avgMs: dualMean(times),
    medianMs: dualMedian(times),
    avgCorrectMs: dualMean(correctTimes),
    medianCorrectMs: dualMedian(correctTimes),
    totalMs: times.length ? times.reduce((a, b) => a + b, 0) : null,
    timed: times.length,
  };
}

function memoryErrorMetrics(records) {
  const restitutions = records.filter((d) => d.dualRole === 'secondary'
    && d.condition !== 'single');
  const exact = restitutions.filter((d) => d.correct === true).length;
  const scoredRestitutions = restitutions
    .filter((d) => typeof d.correct === 'boolean').length;
  const tokenScored = restitutions.filter((d) => d.tokenScore);
  const sum = (key) => tokenScored.reduce((s, d) => s + d.tokenScore[key], 0);
  const targetTokens = sum('targetCount');
  const givenTokens = sum('givenCount');
  const hits = sum('hits');
  const omissions = sum('omissions');
  const intrusions = sum('intrusions');
  const orderScored = tokenScored.filter(
    (d) => d.tokenScore.orderPreserved !== null).length;
  const orderErrors = tokenScored.filter(
    (d) => d.tokenScore.orderPreserved === false).length;
  return {
    restitutions: restitutions.length,
    exact,
    exactRate: scoredRestitutions ? exact / scoredRestitutions : null,
    tokenScored: tokenScored.length,
    measurable: tokenScored.length > 0,
    targetTokens,
    givenTokens,
    hits,
    omissions,
    intrusions,
    recallRate: targetTokens ? hits / targetTokens : null,
    omissionRate: targetTokens ? omissions / targetTokens : null,
    intrusionRate: givenTokens ? intrusions / givenTokens : null,
    orderScored,
    orderErrors,
    orderErrorRate: orderScored ? orderErrors / orderScored : null,
    unanswered: tokenScored.filter((d) => d.tokenScore.givenCount === 0).length,
  };
}

/* Effet d’interférence descriptif : condition simple (baseline) vs
   condition double, à partir de deux buckets. Coût d’exactitude en
   points de pourcentage EXACTS (simple − double ; positif = baisse
   en double tâche), coût de temps en ms (double − simple ; positif
   = ralentissement). Non mesurable sans les deux conditions : les
   champs valent alors null, jamais 0 inventé. */
export function interferenceMetrics(single, dual) {
  const measurable = Boolean(single && dual && single.total > 0 && dual.total > 0
    && single.accuracy !== null && dual.accuracy !== null);
  const rtMeasurable = Boolean(single && dual
    && single.avgMs !== null && single.avgMs !== undefined
    && dual.avgMs !== null && dual.avgMs !== undefined);
  const rtCorrectMeasurable = Boolean(single && dual
    && single.avgCorrectMs !== null && single.avgCorrectMs !== undefined
    && dual.avgCorrectMs !== null && dual.avgCorrectMs !== undefined);
  // Arrondi à 6 décimales : valeurs exactes et reproductibles
  // (évite 20.000000000000004 pour un coût de 20 points).
  const round6 = (v) => Math.round(v * 1e6) / 1e6;
  return {
    measurable,
    singleTotal: single ? single.total : 0,
    dualTotal: dual ? dual.total : 0,
    accuracyCostPoints: measurable
      ? round6((single.accuracy - dual.accuracy) * 100) : null,
    accuracyRatio: measurable && single.accuracy > 0
      ? round6(dual.accuracy / single.accuracy) : null,
    rtMeasurable,
    rtCostMs: rtMeasurable ? dual.avgMs - single.avgMs : null,
    rtCostRatio: rtMeasurable && single.avgMs > 0
      ? round6(dual.avgMs / single.avgMs) : null,
    rtCorrectCostMs: rtCorrectMeasurable
      ? dual.avgCorrectMs - single.avgCorrectMs : null,
  };
}

function interferenceText(label, metrics, missingReason) {
  if (!metrics.measurable) {
    return `${label} : effet d’interférence non mesurable dans ces données `
      + `(${missingReason}). Lecture descriptive uniquement, sans comparaison `
      + 'à une condition simple.';
  }
  const cost = metrics.accuracyCostPoints;
  const direction = cost > 0
    ? `baisse de ${Math.abs(cost).toFixed(1)} points en condition double`
    : cost < 0
      ? `hausse de ${Math.abs(cost).toFixed(1)} points en condition double`
      : 'exactitude identique dans les deux conditions';
  const rt = metrics.rtMeasurable
    ? ` Temps moyen : ${metrics.rtCostMs >= 0 ? '+' : ''}${Math.round(metrics.rtCostMs)} ms en condition double.`
    : ' Temps non comparable (temps manquants).';
  return `${label} : ${direction} `
    + `(simple ${metrics.singleTotal} item(s), double ${metrics.dualTotal} item(s)).${rt} `
    + 'Repère descriptif intra-individuel : effectifs faibles, condition simple '
    + 'toujours présentée avant, apprentissage/fatigue/plafond possibles.';
}

/* ---------- Analyse séparée complète ----------
   Entrée : détails (formes de normalizeDualDetail), ou objet portant
   details / dualTask.details. Sortie : rapport expérimental séparé,
   jamais fusionné aux domaines ni à l’indice global. */
export function analyzeDualTask(details = []) {
  const records = normalizeDualDetails(details);
  const presentations = records.filter((d) => d.dualRole === 'presentation');
  const primaryDual = records.filter(
    (d) => d.dualRole === 'primary' && d.condition === 'dual');
  const primarySingle = records.filter(
    (d) => d.dualRole === 'primary' && d.condition === 'single');
  const secondaryDual = records.filter(
    (d) => d.dualRole === 'secondary' && d.condition !== 'single');
  const secondarySingle = records.filter(
    (d) => d.dualRole === 'secondary' && d.condition === 'single');
  const scored = records.filter((d) => typeof d.correct === 'boolean');

  const overall = {
    primary: bucket(primaryDual),
    baselinePrimary: bucket(primarySingle),
    secondary: bucket(secondaryDual),
    baselineSecondary: bucket(secondarySingle),
    presentation: {
      count: presentations.length,
      avgMs: dualMean(presentations.map((d) => d.responseMs)),
    },
  };
  const memoryErrors = memoryErrorMetrics(records);
  const delays = secondaryDual.map((d) => d.delayActualSec)
    .filter((x) => x !== null);

  const byType = DUAL_TASK_TYPES.map((type) => {
    const ofType = records.filter((d) => d.dualType === type.id);
    const primary = bucket(ofType.filter(
      (d) => d.dualRole === 'primary' && d.condition === 'dual'));
    const baselinePrimary = bucket(ofType.filter(
      (d) => d.dualRole === 'primary' && d.condition === 'single'));
    const secondary = bucket(ofType.filter(
      (d) => d.dualRole === 'secondary' && d.condition !== 'single'));
    const baselineSecondary = bucket(ofType.filter(
      (d) => d.dualRole === 'secondary' && d.condition === 'single'));
    return {
      id: type.id,
      label: type.label,
      description: type.description,
      primaryTask: type.primaryTask,
      secondaryTask: type.secondaryTask,
      blocks: new Set(ofType.map((d) => d.dualBlock).filter(Boolean)).size,
      primary,
      baselinePrimary,
      secondary,
      baselineSecondary,
      memoryErrors: memoryErrorMetrics(ofType),
      interference: interferenceMetrics(baselinePrimary, primary),
    };
  }).filter((row) => row.primary.total + row.baselinePrimary.total
    + row.secondary.total + row.baselineSecondary.total > 0
    || records.some((d) => d.dualType === row.id));

  const primaryInterference = interferenceMetrics(
    overall.baselinePrimary, overall.primary);
  const secondaryInterference = interferenceMetrics(
    overall.baselineSecondary, overall.secondary);
  const interference = {
    measurable: primaryInterference.measurable,
    basis: primaryInterference.measurable
      ? 'single-vs-dual-primary' : 'descriptive-only',
    primary: primaryInterference,
    secondary: secondaryInterference,
    byType: byType.map((row) => ({ id: row.id, label: row.label, ...row.interference })),
    interpretation: [
      interferenceText('Tâche principale', primaryInterference,
        'aucune baseline en condition simple ou aucune tâche intercalée'),
      interferenceText('Tâche secondaire (restitution)', secondaryInterference,
        'cette batterie ne contient pas de restitution en condition simple '
        + 'appariée ; la restitution n’est comparée à rien'),
    ],
    caveats: [
      'La condition simple précède toujours la condition double : apprentissage, fatigue et effet de plafond peuvent expliquer une partie de l’écart.',
      'Baseline courte (1 à 2 items par type) et tâches intercalées peu nombreuses : un seul item fait varier fortement les pourcentages.',
      'Les cinq types ne sont pas équivalents entre eux : le regroupement global est descriptif, la lecture par type prime.',
      'Aucune norme : un coût d’interférence, même élevé, ne constitue ni un diagnostic ni un seuil clinique.',
    ],
  };

  const smallSample = scored.length < 10 || primaryDual.length < 5
    || secondaryDual.length < 5;
  const notes = [];
  if (records.length) {
    notes.push(`Tâche principale intercalée : ${overall.primary.correct}/${overall.primary.total} réussie(s)`
      + (overall.baselinePrimary.total
        ? `, contre ${overall.baselinePrimary.correct}/${overall.baselinePrimary.total} en condition simple.`
        : ', sans baseline en condition simple dans ces données.'));
    notes.push(`Restitution de l’information conservée : ${overall.secondary.correct}/${overall.secondary.total} exacte(s).`);
    if (memoryErrors.measurable) {
      notes.push(`Erreurs de mémoire (jetons) : ${memoryErrors.hits}/${memoryErrors.targetTokens} retrouvé(s), `
        + `${memoryErrors.omissions} omission(s), ${memoryErrors.intrusions} intrusion(s)`
        + (memoryErrors.orderScored
          ? `, ${memoryErrors.orderErrors} erreur(s) d’ordre sur ${memoryErrors.orderScored} restitution(s) cotable(s) en ordre.`
          : '.'));
    } else if (secondaryDual.length) {
      notes.push('Erreurs de mémoire fines non mesurables dans ces données (réponses brutes absentes) : seule l’exactitude des restitutions est rapportée.');
    }
    if (delays.length) {
      notes.push(`Délai réel présentation→restitution : ${Math.round(dualMean(delays))} s en moyenne sur ${delays.length} bloc(s) (à rapporter avec le résultat).`);
    }
  }
  if (smallSample && records.length) {
    notes.push('Effectif faible : ces repères reposent sur très peu d’exercices et varient beaucoup d’une passation à l’autre.');
  }

  return {
    kind: DUAL_TASK_KIND,
    source: DUAL_TASK_SOURCE,
    experimental: true,
    validated: false,
    version: DUAL_TASK_VERSION,
    generatedFrom: {
      details: records.length,
      scoredDetails: scored.length,
      presentations: presentations.length,
      blocks: new Set(records.map((d) => d.dualBlock).filter(Boolean)).size,
      typesTested: byType.map((row) => row.id),
      smallSample,
    },
    overall,
    byType,
    memoryErrors,
    times: {
      primaryAvgMs: overall.primary.avgMs,
      primaryMedianMs: overall.primary.medianMs,
      baselinePrimaryAvgMs: overall.baselinePrimary.avgMs,
      secondaryAvgMs: overall.secondary.avgMs,
      secondaryMedianMs: overall.secondary.medianMs,
      totalScoredMs: scored.reduce(
        (s, d) => s + (d.responseMs === null ? 0 : d.responseMs), 0),
      delayActualSec: delays.length ? {
        count: delays.length,
        avg: dualMean(delays),
        min: Math.min(...delays),
        max: Math.max(...delays),
      } : null,
    },
    interference,
    notes,
    warnings: [DUAL_TASK_WARNING, DUAL_TASK_VALIDATION_WARNING],
    scoringExclusion: {
      excludedFromDomains: true,
      excludedFromExperimentalIndex: true,
      historyField: 'dualTask',
      note: 'Rapport séparé : ne jamais fusionner aux 6 domaines, au radar '
        + 'ni à l’indice expérimental global (voir en-tête du module).',
    },
  };
}

export const buildDualTaskReport = analyzeDualTask;
