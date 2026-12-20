// Étape 41 — Passation guidée (module pur, testable en Node).
//
// Décrit le déroulement en 5 phases d'une évaluation approfondie,
// les 6 configurations possibles (3 durées × verrouillage des
// réponses oui/non), les vérifications techniques locales, les
// questions de compréhension des consignes et le contrôle de
// complétude des réponses.
//
// Aucun accès DOM ici : l'environnement technique est reçu en
// paramètre (technicalChecks(env)), la vue (views-passation.js)
// mesure les valeurs réelles et les transmet. Aucune donnée n'est
// collectée ni envoyée : les vérifications sont locales et
// informatives.
//
// Rappel de cadrage : NOETIQ est un outil d'entraînement
// indépendant et expérimental. Ce n'est pas une administration
// officielle WAIS ou WISC, les exercices sont originaux et aucun
// score produit n'est un QI, un percentile ou un diagnostic.
import { esc } from './ui.js';

export const PASSATION_WARNING =
  "NOETIQ est un outil d'entraînement indépendant et expérimental : " +
  "ce n'est pas une administration officielle WAIS ou WISC, les " +
  "exercices sont originaux et les scores sont des indicateurs de " +
  "performance de la session. Ils ne constituent ni un QI, ni un " +
  "percentile, ni un diagnostic, et ne remplacent pas l'avis d'un " +
  "professionnel qualifié.";

/* ---------- Les 5 phases ---------- */

export const PASSATION_PHASES = [
  {
    id: 'accueil',
    name: 'Accueil',
    description:
      "Présentation du déroulement, choix de la configuration, " +
      "vérification technique de l'appareil et instructions générales.",
  },
  {
    id: 'familiarisation',
    name: 'Familiarisation',
    description:
      "Exercices d'entraînement non notés pour découvrir les formats " +
      "de questions, puis vérification de la compréhension des consignes.",
  },
  {
    id: 'evaluation',
    name: 'Évaluation',
    description:
      "Exercices notés répartis sur les six domaines, avec transitions " +
      "guidées et pauses facultatives entre domaines (chronomètre arrêté).",
  },
  {
    id: 'cloture',
    name: 'Clôture',
    description:
      "Vérification des réponses manquantes avant validation définitive " +
      "de la passation.",
  },
  {
    id: 'rapport',
    name: 'Rapport',
    description:
      "Résultats par domaine, analyse des erreurs et rapport détaillé " +
      "de la session, à lire comme des indicateurs d'entraînement.",
  },
];

/* ---------- Les 6 configurations ---------- */
// 3 évaluations (courte / standard / approfondie, voir EVALUATIONS
// dans config.js) × verrouillage des réponses (false / true).
// lockAnswers = true : une réponse validée en passant à la question
// suivante ne peut plus être modifiée (pas de retour en arrière).
// lockAnswers = false : retour en arrière et modification possibles
// jusqu'à la clôture, sauf exercices chronométrés de vitesse/mémoire
// où le retour est déjà impossible par conception.

const CONFIG_BASES = [
  {
    key: 'courte',
    evaluationId: 'eval-courte',
    name: 'Courte',
    description:
      "Batterie express sur les six domaines, pour une première " +
      "découverte ou un créneau réduit.",
  },
  {
    key: 'standard',
    evaluationId: 'eval-standard',
    name: 'Standard',
    description:
      "Batterie équilibrée sur les six domaines, le choix recommandé " +
      "pour un profil d'entraînement complet.",
  },
  {
    key: 'approfondie',
    evaluationId: 'eval-approfondie',
    name: 'Approfondie',
    description:
      "Batterie longue et détaillée sur les six domaines, avec " +
      "rapport complet ; prévoir un moment calme et des pauses.",
  },
];

export const PASSATION_CONFIGS = CONFIG_BASES.flatMap((base) => [
  {
    id: `${base.key}-libre`,
    evaluationId: base.evaluationId,
    name: `${base.name} — réponses modifiables`,
    lockAnswers: false,
    description:
      `${base.description} Tu peux revenir en arrière et modifier tes ` +
      "réponses jusqu'à la clôture (hors exercices de vitesse et de " +
      "mémoire, sans retour possible).",
  },
  {
    id: `${base.key}-verrouillee`,
    evaluationId: base.evaluationId,
    name: `${base.name} — réponses verrouillées`,
    lockAnswers: true,
    description:
      `${base.description} Chaque réponse est verrouillée dès que tu ` +
      "passes à la question suivante : impossible de revenir la " +
      "modifier, comme dans une passation strictement séquentielle.",
  },
]);

export function passationConfigById(id) {
  return PASSATION_CONFIGS.find((c) => c.id === id) || null;
}

/* ---------- Vérifications techniques ---------- */
// env : { storageAvailable, screenWidth, screenHeight, timerWorks,
// online } — chaque champ peut être absent (statut 'inconnu').
// Statuts : 'ok' | 'attention' | 'inconnu'. Aucune de ces
// vérifications ne bloque la passation à elle seule : elles
// informent, la décision reste à l'utilisateur. Aucune collecte :
// les valeurs restent sur l'appareil et ne sont pas enregistrées.

function finiteNumber(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function technicalChecks(env = {}) {
  const e = env && typeof env === 'object' ? env : {};
  const checks = [];

  // Stockage local : sans lui, résultats et session ne survivent pas
  // à la fermeture (repli mémoire de storage.js).
  if (e.storageAvailable === true) {
    checks.push({
      id: 'stockage',
      label: 'Stockage local',
      status: 'ok',
      detail:
        "Le stockage local fonctionne : la session et les résultats " +
        "seront conservés sur cet appareil.",
    });
  } else if (e.storageAvailable === false) {
    checks.push({
      id: 'stockage',
      label: 'Stockage local',
      status: 'attention',
      detail:
        "Le stockage local est bloqué (navigation privée ou réglage " +
        "du navigateur) : la passation reste possible, mais les " +
        "résultats risquent de disparaître à la fermeture de l'onglet.",
    });
  } else {
    checks.push({
      id: 'stockage',
      label: 'Stockage local',
      status: 'inconnu',
      detail: "État du stockage local non vérifié.",
    });
  }

  // Écran : en dessous de 320 px de large, certaines figures
  // deviennent difficiles à lire.
  const width = finiteNumber(e.screenWidth);
  const height = finiteNumber(e.screenHeight);
  if (width === null) {
    checks.push({
      id: 'ecran',
      label: 'Taille d’écran',
      status: 'inconnu',
      detail: "Largeur d'écran non mesurée.",
    });
  } else if (width < 320) {
    checks.push({
      id: 'ecran',
      label: 'Taille d’écran',
      status: 'attention',
      detail:
        `Écran étroit (${Math.round(width)} px de large) : certaines ` +
        "figures risquent d'être difficiles à lire. Tourner l'appareil " +
        "ou zoomer peut aider.",
    });
  } else {
    checks.push({
      id: 'ecran',
      label: 'Taille d’écran',
      status: 'ok',
      detail:
        `Écran de ${Math.round(width)} px de large` +
        (height !== null ? ` × ${Math.round(height)} px de haut` : '') +
        " : suffisant pour les exercices.",
    });
  }

  // Minuteur : les temps de réponse et le compte à rebours en
  // dépendent.
  if (e.timerWorks === true) {
    checks.push({
      id: 'minuteur',
      label: 'Minuteur',
      status: 'ok',
      detail: "Le minuteur du navigateur répond correctement.",
    });
  } else if (e.timerWorks === false) {
    checks.push({
      id: 'minuteur',
      label: 'Minuteur',
      status: 'attention',
      detail:
        "Le minuteur du navigateur ne répond pas comme attendu : les " +
        "temps de réponse mesurés peuvent être faussés.",
    });
  } else {
    checks.push({
      id: 'minuteur',
      label: 'Minuteur',
      status: 'inconnu',
      detail: "Minuteur non encore testé.",
    });
  }

  // Connexion : NOETIQ fonctionne hors ligne (PWA) ; l'absence de
  // connexion n'est donc pas un problème, juste une information.
  if (e.online === true) {
    checks.push({
      id: 'connexion',
      label: 'Connexion',
      status: 'ok',
      detail: "Connexion détectée. Elle n'est pas requise pendant la passation.",
    });
  } else if (e.online === false) {
    checks.push({
      id: 'connexion',
      label: 'Connexion',
      status: 'ok',
      detail:
        "Hors ligne : aucun impact, NOETIQ fonctionne sans connexion " +
        "et les résultats restent sur cet appareil.",
    });
  } else {
    checks.push({
      id: 'connexion',
      label: 'Connexion',
      status: 'inconnu',
      detail:
        "État de la connexion inconnu. NOETIQ fonctionne de toute " +
        "façon hors ligne.",
    });
  }

  return checks;
}

/* ---------- Compréhension des consignes ---------- */
// 3 questions simples, non notées, sur les règles de la passation.
// `answer` est l'index de la bonne réponse dans `choices`.

export const COMPREHENSION_QUESTIONS = [
  {
    prompt:
      "Les exercices d'entraînement du début (familiarisation) " +
      "comptent-ils dans le résultat ?",
    choices: [
      "Oui, comme les autres exercices",
      "Non, ils servent seulement à découvrir les formats",
      "Seulement si on les réussit tous",
    ],
    answer: 1,
  },
  {
    prompt:
      "Pendant une pause entre deux domaines, que fait le chronomètre ?",
    choices: [
      "Il continue de tourner",
      "Il est arrêté, la pause ne compte pas dans le temps",
      "Il repart de zéro pour tout le test",
    ],
    answer: 1,
  },
  {
    prompt:
      "Avec une configuration « réponses verrouillées », que se " +
      "passe-t-il quand tu passes à la question suivante ?",
    choices: [
      "Tu peux revenir modifier ta réponse jusqu'à la fin",
      "Ta réponse est verrouillée et ne peut plus être modifiée",
      "La question est annulée",
    ],
    answer: 1,
  },
];

/**
 * answers : tableau d'index choisis (null/absent = sans réponse).
 * Réussi (passed) uniquement si toutes les réponses sont justes :
 * la compréhension des consignes conditionne le démarrage.
 */
export function checkComprehension(answers) {
  const given = Array.isArray(answers) ? answers : [];
  const total = COMPREHENSION_QUESTIONS.length;
  let correct = 0;
  COMPREHENSION_QUESTIONS.forEach((q, i) => {
    const v = given[i];
    if (v !== null && v !== undefined && v !== '' && Number(v) === q.answer) {
      correct += 1;
    }
  });
  return { correct, total, passed: correct === total };
}

/* ---------- Indicateur d'étapes (HTML) ---------- */

/**
 * Liste numérotée des 5 phases ; la phase courante porte
 * aria-current="step". Tout texte est échappé.
 */
export function phaseStepperHTML(currentPhaseId) {
  const items = PASSATION_PHASES.map((phase, i) => {
    const current = phase.id === currentPhaseId;
    return `<li${current ? ' aria-current="step"' : ''} style="flex:1 1 140px;min-width:0">
      <span class="badge ${current ? 'ok' : ''}">${i + 1}</span>
      <strong>${esc(phase.name)}</strong>
      <br><span class="muted">${esc(phase.description)}</span>
    </li>`;
  }).join('');
  return `<ol class="passation-stepper" style="display:flex;flex-wrap:wrap;gap:12px;list-style:none;margin:0;padding:0">${items}</ol>`;
}

/* ---------- Complétude des réponses (clôture) ---------- */

function isAnswered(value) {
  if (value === null || value === undefined || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

/**
 * answers : réponses dans l'ordre de présentation, les
 * `practiceCount` premières étant les exercices d'entraînement
 * (ignorés : ils ne comptent ni dans le total ni dans les manquants).
 * Renvoie { answered, total, missing:[indices d'origine], complete }.
 */
export function completeness(answers, practiceCount = 0) {
  const list = Array.isArray(answers) ? answers : [];
  const practice = Math.max(
    0, Math.min(list.length, Math.floor(finiteNumber(practiceCount) ?? 0)));
  const missing = [];
  let answered = 0;
  for (let i = practice; i < list.length; i++) {
    if (isAnswered(list[i])) answered += 1;
    else missing.push(i);
  }
  const total = list.length - practice;
  return { answered, total, missing, complete: missing.length === 0 };
}

/* Progression d'une session sauvegardée, compteurs séparés
   (correction QA) : la familiarisation / les exemples non notés ne
   gonflent ni le numéro de question ni les « répondue(s) ».
   Double tâche : tout est marqué practice (garde-fou scoring),
   compteur ordinaire. */
export function sessionProgressLabel(session) {
  const questions = Array.isArray(session && session.questions)
    ? session.questions : [];
  const answers = Array.isArray(session && session.answers)
    ? session.answers : [];
  const index = Math.max(0, Math.min(
    Number(session && session.index) || 0, Math.max(0, questions.length - 1)));
  const dual = session && session.kind === 'dual-task';
  const given = (a) => a !== null && a !== '' &&
    !(Array.isArray(a) && a.length === 0);
  let scoredTotal = 0;
  let practiceTotal = 0;
  let scoredAnswered = 0;
  let scoredPos = null;
  let practicePos = null;
  questions.forEach((q, i) => {
    if (q && q.practice && !dual) {
      practiceTotal += 1;
      if (i === index) practicePos = practiceTotal;
    } else {
      scoredTotal += 1;
      if (i === index) scoredPos = scoredTotal;
      if (given(answers[i])) scoredAnswered += 1;
    }
  });
  if (practicePos !== null) {
    const example = session.kind === 'nonverbal' ||
      Boolean(questions[index] && questions[index].nonverbalType);
    return `${example ? 'Exemple non noté' : 'Entraînement (non noté)'} : ` +
      `exercice ${practicePos} sur ${practiceTotal} · ` +
      `questions notées : ${scoredAnswered}/${scoredTotal} répondue(s)`;
  }
  return `Question notée ${scoredPos ?? scoredTotal} sur ${scoredTotal} · ` +
    `${scoredAnswered} répondue(s)` +
    (practiceTotal ? ' (entraînement non noté exclu)' : '');
}

