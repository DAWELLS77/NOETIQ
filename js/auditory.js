// NOETIQ — Laboratoire auditif (étapes 59 et 60).
//
// Banque originale de 150 exercices auditifs (15 familles × 10
// variantes réellement distinctes), générateurs paramétriques à
// graines reproductibles, double mode entraînement / évaluation
// strictement séparé, notation par famille et profil auditif.
//
// Règles permanentes respectées :
// - exercices originaux uniquement, aucun contenu propriétaire ;
// - score auditif EXPÉRIMENTAL 0-100, distinct, jamais converti en
//   QI, jamais présenté comme clinique/officiel, aucun percentile
//   ni score standardisé (aucune norme validée) ;
// - entraînement et évaluation : historiques séparés, jamais mélangés ;
// - versions visuelles modifiées (accessibilité) étiquetées et
//   exclues des statistiques auditives originales ;
// - aucun micro : sortie audio uniquement (js/audio-engine.js).
//
// Module PUR (aucun DOM, aucun import) : importable sous Node pour
// les vérifications, et par js/storage.js pour l'assainissement.

export const AUDITORY_VERSION = 'auditif-v1';
export const AUDITORY_DISCLAIMER =
  'Laboratoire auditif expérimental : les performances observées ici '
  + 'ne sont ni un QI, ni un diagnostic, ni une mesure clinique. '
  + 'Le score auditif expérimental (0-100) décrit uniquement la '
  + 'réussite dans ces exercices, dans les conditions de ton appareil.';

export const AUDITORY_LEVELS = [
  { level: 1, name: 'Débutant' },
  { level: 2, name: 'Facile' },
  { level: 3, name: 'Intermédiaire' },
  { level: 4, name: 'Avancé' },
  { level: 5, name: 'Expert' },
  { level: 6, name: 'Maître' },
];
export function auditoryLevelName(level) {
  const found = AUDITORY_LEVELS.find((l) => l.level === level);
  return found ? found.name : `Niveau ${level}`;
}

/* 15 familles. evalReplays : répétitions du stimulus autorisées en
   évaluation contrôlée (0 = une seule écoute). needsHeadphones :
   avertissement écouteurs obligatoire. */
export const AUDITORY_FAMILIES = [
  { id: 'memoire-immediate', icon: 'brain', name: 'Mémoire auditive immédiate',
    short: 'Mémoire immédiate', evalReplays: 0,
    description: 'Mémoriser et reproduire ce que tu viens d’entendre.' },
  { id: 'memoire-travail', icon: 'grid', name: 'Mémoire de travail auditive',
    short: 'Mémoire de travail', evalReplays: 0,
    description: 'Garder en tête et manipuler des informations entendues.' },
  { id: 'discrimination', icon: 'target', name: 'Discrimination auditive',
    short: 'Discrimination', evalReplays: 1,
    description: 'Distinguer des sons proches : hauteur, durée, timbre…' },
  { id: 'reconnaissance', icon: 'compass', name: 'Reconnaissance des sons',
    short: 'Reconnaissance', evalReplays: 1,
    description: 'Identifier des sons synthétisés : animaux, nature, objets…' },
  { id: 'logique-sonore', icon: 'puzzle', name: 'Logique et séquences sonores',
    short: 'Logique sonore', evalReplays: 1,
    description: 'Trouver la règle cachée dans une suite de sons.' },
  { id: 'rythme', icon: 'bolt', name: 'Perception du rythme',
    short: 'Rythme', evalReplays: 1,
    description: 'Reconnaître, mémoriser et reproduire des rythmes en tapant.' },
  { id: 'attention-selective', icon: 'target', name: 'Attention auditive sélective',
    short: 'Attention sélective', evalReplays: 0,
    description: 'Repérer la cible parmi des sons qui distraient.' },
  { id: 'attention-soutenue', icon: 'clock', name: 'Attention auditive soutenue',
    short: 'Attention soutenue', evalReplays: 0,
    description: 'Rester concentré sur une longue séquence de sons.' },
  { id: 'comprehension', icon: 'book', name: 'Compréhension verbale auditive',
    short: 'Compréhension', evalReplays: 1,
    description: 'Comprendre phrases, instructions et petites histoires entendues.' },
  { id: 'numerique', icon: 'sigma', name: 'Raisonnement numérique auditif',
    short: 'Numérique oral', evalReplays: 1,
    description: 'Calculer mentalement à partir de nombres prononcés.' },
  { id: 'frequences', icon: 'chart', name: 'Perception des fréquences et hauteurs',
    short: 'Fréquences', evalReplays: 1,
    description: 'Comparer graves et aigus, suivre des progressions.' },
  { id: 'memoire-differee', icon: 'clock', name: 'Mémoire auditive différée',
    short: 'Mémoire différée', evalReplays: 0,
    description: 'Retenir, faire autre chose, puis rappeler après un délai.' },
  { id: 'spatial', icon: 'compass', name: 'Localisation spatiale auditive',
    short: 'Spatial', evalReplays: 1, needsHeadphones: true,
    description: 'D’où vient le son ? Gauche, centre, droite, déplacements.' },
  { id: 'double-tache-auditive', icon: 'grid', name: 'Double tâche auditive',
    short: 'Double tâche', evalReplays: 0,
    description: 'Deux choses à suivre en même temps, mesurées séparément.' },
  { id: 'vitesse', icon: 'bolt', name: 'Vitesse de traitement auditif',
    short: 'Vitesse', evalReplays: 0,
    description: 'Identifier vite et juste — la vitesse n’est pas l’intelligence.' },
];
export const AUDITORY_FAMILY_BY_ID = Object.fromEntries(
  AUDITORY_FAMILIES.map((f) => [f.id, f]));

/* ---------- Générateur pseudo-aléatoire à graine ---------- */

export function hashSeed(value) {
  const str = String(value ?? 'noetiq');
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function makeRng(seed) {
  let state = hashSeed(seed) || 1;
  const next = () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    chance(p) { return next() < p; },
    shuffle(arr) {
      const out = [...arr];
      for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    sample(arr, n) { return this.shuffle(arr).slice(0, n); },
    digits(n, { distinct = false } = {}) {
      const out = [];
      while (out.length < n) {
        const d = this.int(0, 9);
        if (distinct && out.includes(d)) continue;
        if (out.length && out[out.length - 1] === d && this.chance(0.7)) continue;
        out.push(d);
      }
      return out;
    },
  };
}

/* ---------- Contenus originaux (français, contexte haïtien) ---------- */

export const WORD_CATEGORIES = {
  fruits: ['mangue', 'banane', 'citron', 'papaye', 'orange', 'ananas', 'avocat', 'melon'],
  animaux: ['poule', 'chien', 'chat', 'cabri', 'cheval', 'poisson', 'oiseau', 'vache'],
  nature: ['soleil', 'rivière', 'montagne', 'arbre', 'fleur', 'lune', 'étoile', 'pluie'],
  maison: ['table', 'chaise', 'porte', 'fenêtre', 'lit', 'lampe', 'cuisine', 'toit'],
  transport: ['tap-tap', 'bateau', 'vélo', 'moto', 'camion', 'avion', 'train', 'bus'],
  ecole: ['livre', 'cahier', 'crayon', 'règle', 'ardoise', 'cartable', 'craie', 'gomme'],
  nourriture: ['pain', 'riz', 'café', 'lait', 'sucre', 'sel', 'soupe', 'gâteau'],
};
export const ALL_WORDS = Object.values(WORD_CATEGORIES).flat();
export const SYLLABLES = ['ba', 'lo', 'mi', 'ra', 'to', 'nu', 'ké', 'di', 'sa', 'vo', 'lu', 'pa'];
export const LETTERS_FR = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'K', 'L', 'M', 'N', 'P', 'R', 'S', 'T', 'V'];
/* Prononciation des lettres isolées par la synthèse vocale. */
export const LETTER_SPOKEN = {
  A: 'a', B: 'bé', C: 'cé', D: 'dé', E: 'e', F: 'èfe', G: 'gé', H: 'ache',
  K: 'ka', L: 'èle', M: 'ème', N: 'ène', P: 'pé', R: 'ère', S: 'èsse',
  T: 'té', V: 'vé',
};
export const FIRST_NAMES = [
  { name: 'Jean', pronoun: 'il' }, { name: 'Pierre', pronoun: 'il' },
  { name: 'Marc', pronoun: 'il' }, { name: 'Paul', pronoun: 'il' },
  { name: 'Naïka', pronoun: 'elle' }, { name: 'Ketia', pronoun: 'elle' },
  { name: 'Darline', pronoun: 'elle' }, { name: 'Rose', pronoun: 'elle' },
];

/* Sons synthétisés originaux : étiquette honnête, catégorie.
   Les recettes de synthèse vivent dans js/audio-engine.js. */
export const SYNTH_SOUNDS = [
  { kind: 'chien', label: 'Un chien qui aboie (synthétisé)', category: 'Animaux' },
  { kind: 'chat', label: 'Un chat qui miaule (synthétisé)', category: 'Animaux' },
  { kind: 'oiseau', label: 'Un oiseau qui chante (synthétisé)', category: 'Animaux' },
  { kind: 'grenouille', label: 'Une grenouille qui coasse (synthétisé)', category: 'Animaux' },
  { kind: 'vache', label: 'Une vache qui meugle (synthétisé)', category: 'Animaux' },
  { kind: 'coq', label: 'Un coq qui chante (synthétisé)', category: 'Animaux' },
  { kind: 'pluie', label: 'La pluie (synthétisée)', category: 'Nature' },
  { kind: 'tonnerre', label: 'Le tonnerre (synthétisé)', category: 'Nature' },
  { kind: 'vent', label: 'Le vent (synthétisé)', category: 'Nature' },
  { kind: 'riviere', label: 'Une rivière (synthétisée)', category: 'Nature' },
  { kind: 'cloche', label: 'Une cloche (synthétisée)', category: 'Objets du quotidien' },
  { kind: 'sonnerie', label: 'Une sonnerie de téléphone (synthétisée)', category: 'Électronique' },
  { kind: 'reveil', label: 'Un réveil qui sonne (synthétisé)', category: 'Électronique' },
  { kind: 'bip', label: 'Un bip électronique (synthétisé)', category: 'Électronique' },
  { kind: 'buzzer', label: 'Un buzzer grave (synthétisé)', category: 'Électronique' },
  { kind: 'sifflet', label: 'Un sifflet (synthétisé)', category: 'Objets du quotidien' },
  { kind: 'porte', label: 'Une porte qui grince (synthétisée)', category: 'Objets du quotidien' },
  { kind: 'marteau', label: 'Un marteau (synthétisé)', category: 'Objets du quotidien' },
  { kind: 'goutte', label: 'Des gouttes d’eau (synthétisées)', category: 'Nature' },
  { kind: 'applaudissements', label: 'Des applaudissements (synthétisés)', category: 'Sons humains' },
  { kind: 'tambour', label: 'Un tambour (synthétisé)', category: 'Instruments' },
  { kind: 'piano', label: 'Une note de piano (synthétisée)', category: 'Instruments' },
  { kind: 'guitare', label: 'Une note de guitare (synthétisée)', category: 'Instruments' },
  { kind: 'trompette', label: 'Une trompette (synthétisée)', category: 'Instruments' },
  { kind: 'flute', label: 'Une flûte (synthétisée)', category: 'Instruments' },
  { kind: 'klaxon', label: 'Un klaxon (synthétisé)', category: 'Véhicules et machines' },
  { kind: 'sirene', label: 'Une sirène (synthétisée)', category: 'Véhicules et machines' },
  { kind: 'moteur', label: 'Un moteur (synthétisé)', category: 'Véhicules et machines' },
];
export const SYNTH_BY_KIND = Object.fromEntries(SYNTH_SOUNDS.map((s) => [s.kind, s]));

/* ---------- Aides de génération ---------- */

const clampLevel = (level) => Math.min(6, Math.max(1, Math.round(Number(level) || 2)));
/* Longueur de séquence selon le niveau : base + progression bornée. */
const seqLen = (level, base, step = 1, max = 12) =>
  Math.min(max, base + (clampLevel(level) - 1) * step);
/* Écart de fréquences relatif : de plus en plus subtil. */
const freqRatio = (level) => [1.5, 1.35, 1.22, 1.14, 1.08, 1.045][clampLevel(level) - 1];

const NOTE_FREQS = {
  do: 261.63, ré: 293.66, mi: 329.63, fa: 349.23,
  sol: 392.0, la: 440.0, si: 493.88, 'do aigu': 523.25,
};
const NOTE_NAMES = Object.keys(NOTE_FREQS);

const tone = (freq, durMs = 420, extra = {}) => ({
  type: 'tone', freq: Math.round(freq * 10) / 10, durMs, gain: 0.45,
  gapAfterMs: 220, visualLabel: freq >= 700 ? '♪ aigu' : freq >= 380 ? '♪ moyen' : '♪ grave',
  ...extra,
});
const speech = (text, extra = {}) => ({
  type: 'speech', text, rate: 0.92, gapAfterMs: 260, visualLabel: text, ...extra,
});
const synth = (kind, extra = {}) => ({
  type: 'synth', kind, durMs: 1300, gapAfterMs: 300,
  visualLabel: SYNTH_BY_KIND[kind] ? SYNTH_BY_KIND[kind].label : kind, ...extra,
});
const pause = (durMs) => ({ type: 'pause', durMs, visualLabel: '…' });

function choicesFrom(rng, correct, distractors) {
  const seen = new Set([JSON.stringify(correct)]);
  const options = [correct];
  for (const d of distractors) {
    const key = JSON.stringify(d);
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(d);
    if (options.length >= 4) break;
  }
  return rng.shuffle(options);
}

/* Instance d'exercice générée (stimulus + réponse vérifiable). */
function instance(def, level, seed, partial) {
  return {
    exerciseId: def.id,
    family: def.family,
    name: def.name,
    level: clampLevel(level),
    seed: String(seed),
    prompt: partial.prompt || def.instruction,
    stimulus: partial.stimulus || [],
    learnStimulus: partial.learnStimulus || null,
    phase: partial.phase || null,
    answerType: partial.answerType || 'choice',
    choices: partial.choices || null,
    pad: partial.pad || null,
    correctAnswer: partial.correctAnswer,
    acceptedAnswers: partial.acceptedAnswers || null,
    explanation: partial.explanation || '',
    maxScore: def.maxScore || 1,
    responseWindowMs: partial.responseWindowMs || null,
    meta: partial.meta || {},
  };
}

function def(family, slug, name, description, instruction, generate, extra = {}) {
  return {
    id: `aud-${family}-${slug}`,
    family, name, description, instruction, generate,
    difficulty: extra.difficulty || 3,
    durationSec: extra.durationSec || 45,
    maxScore: extra.maxScore || 1,
    progression: extra.progression
      || 'La difficulté augmente avec le niveau : séquences plus longues, écarts plus subtils, plus de distracteurs.',
  };
}

/* ================= Banque : 15 familles × 10 variantes ================= */

const F1 = 'memoire-immediate';
const family1 = [
  def(F1, 'chiffres-ordre', 'Chiffres dans l’ordre',
    'Écoute une suite de chiffres et restitue-la dans l’ordre.',
    'Écoute les chiffres, puis touche-les dans le même ordre.',
    (rng, level, seed) => {
      const seq = rng.digits(seqLen(level, 3, 1, 9));
      return instance(thisDef(F1, 'chiffres-ordre'), level, seed, {
        stimulus: seq.map((d) => speech(String(d))),
        answerType: 'sequence', pad: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        correctAnswer: seq,
        explanation: `La suite entendue était : ${seq.join(' - ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F1, 'chiffres-envers', 'Chiffres à l’envers',
    'Écoute des chiffres et restitue-les en ordre inverse.',
    'Écoute les chiffres, puis touche-les à l’envers, du dernier au premier.',
    (rng, level, seed) => {
      const seq = rng.digits(seqLen(level, 3, 1, 8));
      const expected = [...seq].reverse();
      return instance(thisDef(F1, 'chiffres-envers'), level, seed, {
        stimulus: seq.map((d) => speech(String(d))),
        answerType: 'sequence', pad: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        correctAnswer: expected,
        explanation: `Entendu : ${seq.join(' - ')}. À l’envers : ${expected.join(' - ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F1, 'lettres', 'Lettres prononcées',
    'Écoute des lettres et restitue-les dans l’ordre.',
    'Écoute les lettres prononcées, puis touche-les dans le même ordre.',
    (rng, level, seed) => {
      const seq = rng.sample(LETTERS_FR, seqLen(level, 3, 1, 8));
      return instance(thisDef(F1, 'lettres'), level, seed, {
        stimulus: seq.map((l) => speech(LETTER_SPOKEN[l])),
        answerType: 'sequence', pad: LETTERS_FR,
        correctAnswer: seq,
        explanation: `Les lettres entendues : ${seq.join(' - ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F1, 'mots', 'Mots sans relation',
    'Écoute une série de mots et restitue-les dans l’ordre.',
    'Écoute les mots, puis touche-les dans le même ordre.',
    (rng, level, seed) => {
      const seq = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 8));
      const pad = rng.shuffle([...seq, ...rng.sample(
        ALL_WORDS.filter((w) => !seq.includes(w)), 4)]);
      return instance(thisDef(F1, 'mots'), level, seed, {
        stimulus: seq.map((w) => speech(w)),
        answerType: 'sequence', pad, correctAnswer: seq,
        explanation: `Les mots entendus : ${seq.join(', ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F1, 'syllabes', 'Syllabes',
    'Écoute des syllabes et restitue-les dans l’ordre.',
    'Écoute les syllabes, puis touche-les dans le même ordre.',
    (rng, level, seed) => {
      const seq = rng.sample(SYLLABLES, seqLen(level, 3, 1, 8));
      return instance(thisDef(F1, 'syllabes'), level, seed, {
        stimulus: seq.map((s) => speech(s)),
        answerType: 'sequence', pad: SYLLABLES, correctAnswer: seq,
        explanation: `Les syllabes entendues : ${seq.join(' - ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F1, 'notes', 'Séquence de notes',
    'Écoute des notes et reconstruis la mélodie.',
    'Écoute les notes, puis touche leurs noms dans le même ordre.',
    (rng, level, seed) => {
      const seq = Array.from({ length: seqLen(level, 3, 1, 8) },
        () => rng.pick(NOTE_NAMES));
      return instance(thisDef(F1, 'notes'), level, seed, {
        stimulus: seq.map((n) => tone(NOTE_FREQS[n], 520,
          { visualLabel: `♪ ${n}` })),
        answerType: 'sequence', pad: NOTE_NAMES, correctAnswer: seq,
        explanation: `La mélodie était : ${seq.join(' - ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F1, 'grave-aigu', 'Graves et aigus',
    'Écoute des sons graves et aigus et restitue leur ordre.',
    'Écoute les sons, puis touche « Grave » ou « Aigu » dans le même ordre.',
    (rng, level, seed) => {
      const n = seqLen(level, 4, 1, 10);
      const seq = Array.from({ length: n }, () => (rng.chance(0.5) ? 'Grave' : 'Aigu'));
      if (seq.every((s) => s === seq[0])) seq[1] = seq[0] === 'Grave' ? 'Aigu' : 'Grave';
      return instance(thisDef(F1, 'grave-aigu'), level, seed, {
        stimulus: seq.map((s) => tone(s === 'Grave' ? 220 : 880, 420,
          { visualLabel: s === 'Grave' ? '♪ grave' : '♪ aigu' })),
        answerType: 'sequence', pad: ['Grave', 'Aigu'], correctAnswer: seq,
        explanation: `L’ordre entendu : ${seq.join(' - ')}.`,
        meta: { sequenceLength: n },
      });
    }),
  def(F1, 'selection', 'Quels mots as-tu entendus ?',
    'Écoute des mots, puis sélectionne ceux qui ont été prononcés.',
    'Écoute les mots. Ensuite, touche tous les mots que tu as entendus, puis valide.',
    (rng, level, seed) => {
      const heard = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 7));
      const others = rng.sample(ALL_WORDS.filter((w) => !heard.includes(w)), 4);
      return instance(thisDef(F1, 'selection'), level, seed, {
        stimulus: heard.map((w) => speech(w)),
        answerType: 'multi', pad: rng.shuffle([...heard, ...others]),
        correctAnswer: [...heard].sort(),
        explanation: `Les mots prononcés étaient : ${heard.join(', ')}.`,
        meta: { sequenceLength: heard.length },
      });
    }),
  def(F1, 'manquant', 'L’élément manquant',
    'Une suite est répétée avec un élément en moins : lequel ?',
    'Écoute la première suite, puis la deuxième. Un élément a disparu : lequel ?',
    (rng, level, seed) => {
      const seq = rng.sample(ALL_WORDS, seqLen(level, 4, 1, 8));
      const missingIndex = rng.int(0, seq.length - 1);
      const second = seq.filter((_, i) => i !== missingIndex);
      const missing = seq[missingIndex];
      return instance(thisDef(F1, 'manquant'), level, seed, {
        stimulus: [...seq.map((w) => speech(w)), pause(900),
          speech('Deuxième suite.'), ...second.map((w) => speech(w))],
        choices: choicesFrom(rng, missing,
          rng.shuffle(second).slice(0, 3)),
        correctAnswer: missing,
        explanation: `Le mot disparu de la deuxième suite est « ${missing} ».`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F1, 'instructions', 'Petites instructions',
    'Écoute une instruction courte et choisis l’action demandée.',
    'Écoute l’instruction, puis choisis ce qu’elle demande de faire.',
    (rng, level, seed) => {
      const actions = [
        ['Touche le cercle rouge, puis le carré bleu.',
          'Cercle rouge, puis carré bleu'],
        ['Touche d’abord la porte, ensuite la fenêtre.',
          'Porte, puis fenêtre'],
        ['Pose le livre sur la table, puis ferme le cahier.',
          'Livre sur la table, puis fermer le cahier'],
        ['Prends la mangue, puis donne-la à ta sœur.',
          'Prendre la mangue, puis la donner'],
        ['Ouvre le cartable, puis sors le crayon.',
          'Ouvrir le cartable, puis sortir le crayon'],
        ['Lave tes mains, puis viens manger.',
          'Laver les mains, puis manger'],
      ];
      const [text, correct] = rng.pick(actions);
      const distractors = actions.filter((a) => a[1] !== correct)
        .map((a) => a[1]);
      return instance(thisDef(F1, 'instructions'), level, seed, {
        stimulus: [speech(text)],
        choices: choicesFrom(rng, correct, rng.shuffle(distractors)),
        correctAnswer: correct,
        explanation: `L’instruction entendue : « ${text} »`,
        meta: {},
      });
    }),
];

const F2 = 'memoire-travail';
const family2 = [
  def(F2, 'tri-croissant', 'Classer les nombres entendus',
    'Écoute des nombres et classe-les du plus petit au plus grand.',
    'Écoute les nombres, puis touche-les du plus petit au plus grand.',
    (rng, level, seed) => {
      const nums = rng.sample(Array.from({ length: 40 }, (_, i) => i + 2),
        seqLen(level, 3, 1, 7));
      const expected = [...nums].sort((a, b) => a - b);
      return instance(thisDef(F2, 'tri-croissant'), level, seed, {
        stimulus: nums.map((n) => speech(String(n))),
        answerType: 'sequence', pad: rng.shuffle(nums), correctAnswer: expected,
        explanation: `Entendus : ${nums.join(', ')}. Classés : ${expected.join(' < ')}.`,
        meta: { sequenceLength: nums.length },
      });
    }),
  def(F2, 'somme-partielle', 'Additionner certains nombres',
    'Écoute des nombres et additionne seulement ceux demandés.',
    'Écoute les nombres. Additionne uniquement les nombres pairs entendus.',
    (rng, level, seed) => {
      let nums = Array.from({ length: seqLen(level, 4, 1, 8) },
        () => rng.int(2, 30));
      if (!nums.some((n) => n % 2 === 0)) nums[0] += 1;
      if (nums.every((n) => n % 2 === 0)) nums[1] += 1;
      const sum = nums.filter((n) => n % 2 === 0).reduce((a, b) => a + b, 0);
      return instance(thisDef(F2, 'somme-partielle'), level, seed, {
        stimulus: nums.map((n) => speech(String(n))),
        answerType: 'number', correctAnswer: sum,
        explanation: `Nombres entendus : ${nums.join(', ')}. Pairs : `
          + `${nums.filter((n) => n % 2 === 0).join(' + ')} = ${sum}.`,
        meta: { sequenceLength: nums.length },
      });
    }),
  def(F2, 'categorie-seule', 'Retenir une seule catégorie',
    'Parmi les mots entendus, retiens seulement une catégorie.',
    'Écoute les mots. Restitue uniquement les animaux, dans l’ordre entendu.',
    (rng, level, seed) => {
      const animals = rng.sample(WORD_CATEGORIES.animaux, seqLen(level, 2, 1, 5));
      const others = rng.sample(
        ALL_WORDS.filter((w) => !WORD_CATEGORIES.animaux.includes(w)),
        seqLen(level, 3, 1, 6));
      const seq = rng.shuffle([...animals, ...others]);
      const expected = seq.filter((w) => WORD_CATEGORIES.animaux.includes(w));
      return instance(thisDef(F2, 'categorie-seule'), level, seed, {
        stimulus: seq.map((w) => speech(w)),
        answerType: 'sequence',
        pad: rng.shuffle([...expected, ...rng.sample(others, 3)]),
        correctAnswer: expected,
        explanation: `Suite entendue : ${seq.join(', ')}. Animaux : ${expected.join(', ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F2, 'deux-derniers', 'Les deux derniers',
    'Écoute une suite et restitue seulement ses deux derniers éléments.',
    'Écoute les mots. Restitue uniquement les deux derniers, dans l’ordre.',
    (rng, level, seed) => {
      const seq = rng.sample(ALL_WORDS, seqLen(level, 5, 1, 10));
      const expected = seq.slice(-2);
      return instance(thisDef(F2, 'deux-derniers'), level, seed, {
        stimulus: seq.map((w) => speech(w)),
        answerType: 'sequence',
        pad: rng.shuffle([...expected,
          ...rng.sample(seq.slice(0, -2), Math.min(4, seq.length - 2))]),
        correctAnswer: expected,
        explanation: `Suite : ${seq.join(', ')}. Les deux derniers : ${expected.join(', ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F2, 'question-intermediaire', 'Mémoire avec question intermédiaire',
    'Retiens une suite pendant qu’on te pose une question.',
    'Écoute les chiffres. Réponds à la question intermédiaire, puis restitue les chiffres dans l’ordre.',
    (rng, level, seed) => {
      const seq = rng.digits(seqLen(level, 3, 1, 7));
      const a = rng.int(3, 15); const b = rng.int(2, 12);
      return instance(thisDef(F2, 'question-intermediaire'), level, seed, {
        stimulus: [...seq.map((d) => speech(String(d))),
          speech(`Question intermédiaire : combien font ${a} plus ${b} ? Garde les chiffres en tête.`)],
        answerType: 'dual',
        meta: {
          subtasks: [
            { label: `Combien font ${a} + ${b} ?`, answerType: 'number' },
            { label: 'Restitue les chiffres entendus, dans l’ordre (séparés par des espaces).', answerType: 'text' },
          ],
          sequenceLength: seq.length,
        },
        correctAnswer: [a + b, seq.join(' ')],
        acceptedAnswers: [null, [seq.join(' '), seq.join(''), seq.join('-'), seq.join(', ')]],
        explanation: `${a} + ${b} = ${a + b}. Les chiffres étaient : ${seq.join(' - ')}.`,
      });
    }),
  def(F2, 'graves-seulement', 'Retenir les sons graves',
    'Compte uniquement les sons graves parmi des sons mélangés.',
    'Écoute les sons. Combien de sons graves as-tu entendus ?',
    (rng, level, seed) => {
      const n = seqLen(level, 6, 2, 16);
      const seq = Array.from({ length: n }, () => (rng.chance(0.45) ? 'Grave' : 'Aigu'));
      const count = seq.filter((s) => s === 'Grave').length;
      return instance(thisDef(F2, 'graves-seulement'), level, seed, {
        stimulus: seq.map((s) => tone(s === 'Grave' ? 210 : 920, 340,
          { gapAfterMs: 180, visualLabel: s === 'Grave' ? '♪ grave' : '♪ aigu' })),
        answerType: 'number', correctAnswer: count,
        explanation: `Il y avait ${count} son(s) grave(s) sur ${n} sons.`,
        meta: { sequenceLength: n },
      });
    }),
  def(F2, 'lettres-inverse', 'Lettres en ordre inverse',
    'Manipule mentalement une série de lettres.',
    'Écoute les lettres, puis touche-les en ordre inverse.',
    (rng, level, seed) => {
      const seq = rng.sample(LETTERS_FR, seqLen(level, 3, 1, 7));
      const expected = [...seq].reverse();
      return instance(thisDef(F2, 'lettres-inverse'), level, seed, {
        stimulus: seq.map((l) => speech(LETTER_SPOKEN[l])),
        answerType: 'sequence', pad: LETTERS_FR, correctAnswer: expected,
        explanation: `Entendues : ${seq.join(' - ')}. Inversées : ${expected.join(' - ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F2, 'repetes', 'Éléments répétés',
    'Repère les éléments entendus deux fois.',
    'Écoute les mots. Touche tous les mots entendus deux fois, puis valide.',
    (rng, level, seed) => {
      const repeated = rng.sample(ALL_WORDS, seqLen(level, 1, 1, 4));
      const singles = rng.sample(
        ALL_WORDS.filter((w) => !repeated.includes(w)), seqLen(level, 3, 1, 7));
      const seq = rng.shuffle([...repeated, ...repeated, ...singles]);
      return instance(thisDef(F2, 'repetes'), level, seed, {
        stimulus: seq.map((w) => speech(w)),
        answerType: 'multi',
        pad: rng.shuffle([...repeated, ...singles]),
        correctAnswer: [...repeated].sort(),
        explanation: `Mots répétés : ${repeated.join(', ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F2, 'premier-dernier', 'Premier et dernier',
    'Retiens les extrémités d’une suite.',
    'Écoute les chiffres. Restitue le premier, puis le dernier.',
    (rng, level, seed) => {
      const seq = rng.digits(seqLen(level, 5, 1, 10), { distinct: true });
      const expected = [seq[0], seq[seq.length - 1]];
      return instance(thisDef(F2, 'premier-dernier'), level, seed, {
        stimulus: seq.map((d) => speech(String(d))),
        answerType: 'sequence', pad: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        correctAnswer: expected,
        explanation: `Suite : ${seq.join(' - ')}. Premier : ${expected[0]}, dernier : ${expected[1]}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
  def(F2, 'mots-inverse', 'Mots en ordre inverse',
    'Restitue des mots du dernier au premier.',
    'Écoute les mots, puis touche-les en ordre inverse.',
    (rng, level, seed) => {
      const seq = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 7));
      const expected = [...seq].reverse();
      return instance(thisDef(F2, 'mots-inverse'), level, seed, {
        stimulus: seq.map((w) => speech(w)),
        answerType: 'sequence',
        pad: rng.shuffle([...seq, ...rng.sample(
          ALL_WORDS.filter((w) => !seq.includes(w)), 3)]),
        correctAnswer: expected,
        explanation: `Entendus : ${seq.join(', ')}. Inversés : ${expected.join(', ')}.`,
        meta: { sequenceLength: seq.length },
      });
    }),
];

const F3 = 'discrimination';
const sameDiff = (rng, level, seed, slug, makePair, explanationPair) => {
  const same = rng.chance(0.5);
  const [a, b, detail] = makePair(same);
  const correct = same ? 'Identiques' : 'Différents';
  return instance(thisDef(F3, slug), level, seed, {
    stimulus: [...a, pause(650), ...b],
    choices: ['Identiques', 'Différents'],
    correctAnswer: correct,
    explanation: explanationPair(same, detail),
    meta: { same },
  });
};
const family3 = [
  def(F3, 'deux-sons', 'Deux sons : identiques ou différents ?',
    'Compare deux sons purs.',
    'Écoute les deux sons. Sont-ils identiques ou différents ?',
    (rng, level, seed) => sameDiff(rng, level, seed, 'deux-sons', (same) => {
      const base = rng.int(300, 900);
      const other = same ? base : Math.round(base * freqRatio(level));
      return [[tone(base, 550)], [tone(other, 550)], { base, other }];
    }, (same, d) => same
      ? 'Les deux sons avaient exactement la même hauteur.'
      : `Le deuxième son était plus aigu (${d.base} Hz puis ${d.other} Hz).`)),
  def(F3, 'frequences-proches', 'Fréquences proches',
    'Distingue des fréquences de plus en plus proches.',
    'Écoute les deux sons. Lequel est le plus aigu ?',
    (rng, level, seed) => {
      const base = rng.int(280, 1000);
      const higher = Math.round(base * freqRatio(level));
      const firstHigher = rng.chance(0.5);
      const freqs = firstHigher ? [higher, base] : [base, higher];
      const correct = firstHigher ? 'Le premier' : 'Le deuxième';
      return instance(thisDef(F3, 'frequences-proches'), level, seed, {
        stimulus: [tone(freqs[0], 600), pause(500), tone(freqs[1], 600)],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} son était le plus aigu (${Math.max(...freqs)} Hz contre ${Math.min(...freqs)} Hz).`,
        meta: { freqs },
      });
    }),
  def(F3, 'durees', 'Durées sonores',
    'Compare la durée de deux sons.',
    'Écoute les deux sons. Lequel dure le plus longtemps ?',
    (rng, level, seed) => {
      const short = rng.int(250, 450);
      const ratio = [2.2, 1.9, 1.65, 1.45, 1.3, 1.18][level - 1];
      const long = Math.round(short * ratio);
      const firstLong = rng.chance(0.5);
      const durs = firstLong ? [long, short] : [short, long];
      const correct = firstLong ? 'Le premier' : 'Le deuxième';
      return instance(thisDef(F3, 'durees'), level, seed, {
        stimulus: [tone(520, durs[0]), pause(550), tone(520, durs[1])],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} son durait plus longtemps (${Math.max(...durs)} ms contre ${Math.min(...durs)} ms).`,
        meta: { durs },
      });
    }),
  def(F3, 'intensites', 'Intensités',
    'Compare le volume de deux sons (sans jamais crier).',
    'Écoute les deux sons. Lequel est le plus fort ?',
    (rng, level, seed) => {
      const soft = 0.16;
      const ratio = [3.2, 2.7, 2.2, 1.85, 1.55, 1.35][level - 1];
      const loud = Math.min(0.75, soft * ratio);
      const firstLoud = rng.chance(0.5);
      const gains = firstLoud ? [loud, soft] : [soft, loud];
      const correct = firstLoud ? 'Le premier' : 'Le deuxième';
      return instance(thisDef(F3, 'intensites'), level, seed, {
        stimulus: [tone(520, 600, { gain: gains[0] }), pause(550),
          tone(520, 600, { gain: gains[1] })],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} son était le plus fort.`,
        meta: { gains },
      });
    }),
  def(F3, 'timbres', 'Timbres',
    'Même hauteur, timbres différents : identiques ou non ?',
    'Écoute les deux sons. Ont-ils le même timbre ou des timbres différents ?',
    (rng, level, seed) => sameDiff(rng, level, seed, 'timbres', (same) => {
      const waves = ['sine', 'triangle', 'square', 'sawtooth'];
      const w1 = rng.pick(waves);
      const w2 = same ? w1 : rng.pick(waves.filter((w) => w !== w1));
      const freq = rng.pick([392, 440, 523.25]);
      const gainFor = (w) => (w === 'square' || w === 'sawtooth' ? 0.2 : 0.42);
      return [[tone(freq, 650, { wave: w1, gain: gainFor(w1) })],
        [tone(freq, 650, { wave: w2, gain: gainFor(w2) })], { w1, w2 }];
    }, (same) => same
      ? 'Même hauteur et même timbre.'
      : 'Même hauteur, mais timbres différents.')),
  def(F3, 'sequences-rythmiques', 'Séquences rythmiques',
    'Compare deux petits rythmes.',
    'Écoute les deux rythmes. Sont-ils identiques ou différents ?',
    (rng, level, seed) => sameDiff(rng, level, seed, 'sequences-rythmiques', (same) => {
      const n = seqLen(level, 3, 1, 6);
      const pattern = Array.from({ length: n }, () => rng.pick([220, 380, 560]));
      const other = [...pattern];
      if (!same) {
        const i = rng.int(0, n - 1);
        other[i] = other[i] === 220 ? 560 : 220;
      }
      const toSteps = (p) => p.map((gap) => tone(700, 130,
        { gapAfterMs: gap, visualLabel: '●' }));
      return [toSteps(pattern), toSteps(other), { pattern, other }];
    }, (same) => same
      ? 'Les deux rythmes étaient identiques.'
      : 'Un intervalle du deuxième rythme était différent.')),
  def(F3, 'syllabes-proches', 'Syllabes proches',
    'Distingue des syllabes qui se ressemblent.',
    'Écoute les deux syllabes. Sont-elles identiques ou différentes ?',
    (rng, level, seed) => sameDiff(rng, level, seed, 'syllabes-proches', (same) => {
      const pairs = [['ba', 'pa'], ['da', 'ta'], ['ga', 'ka'], ['va', 'fa'],
        ['sa', 'za'], ['mi', 'ni'], ['lo', 'ro'], ['bu', 'pu']];
      const [a, b] = rng.pick(pairs);
      return [[speech(a)], [speech(same ? a : b)], { a, b: same ? a : b }];
    }, (same, d) => same
      ? `Les deux syllabes étaient « ${d.a} ».`
      : `Tu as entendu « ${d.a} » puis « ${d.b} ».`)),
  def(F3, 'silence', 'Sons séparés par un silence',
    'Le silence entre deux sons est-il le même ?',
    'Écoute les deux paires de sons. Le silence entre les sons est-il identique ou différent ?',
    (rng, level, seed) => sameDiff(rng, level, seed, 'silence', (same) => {
      const gap1 = rng.pick([350, 550, 750]);
      const ratio = [2, 1.8, 1.6, 1.45, 1.3, 1.2][level - 1];
      const gap2 = same ? gap1 : Math.round(gap1 * ratio);
      const pair = (gap) => [tone(600, 220, { gapAfterMs: gap }), tone(600, 220)];
      return [pair(gap1), pair(gap2), { gap1, gap2 }];
    }, (same, d) => same
      ? 'Les deux silences avaient la même durée.'
      : `Le deuxième silence était plus long (${d.gap2} ms contre ${d.gap1} ms).`)),
  def(F3, 'prononciations', 'Prononciations',
    'Deux mots prononcés : le même ou deux différents ?',
    'Écoute les deux mots. Sont-ils identiques ou différents ?',
    (rng, level, seed) => sameDiff(rng, level, seed, 'prononciations', (same) => {
      const pairs = [['pain', 'bain'], ['lait', 'laid'], ['mer', 'mère'],
        ['sol', 'col'], ['riz', 'rue'], ['chat', 'chas'], ['poule', 'boule'],
        ['table', 'sable']];
      const [a, b] = rng.pick(pairs);
      return [[speech(a)], [speech(same ? a : b)], { a, b: same ? a : b }];
    }, (same, d) => same
      ? `Le même mot deux fois : « ${d.a} ».`
      : `Tu as entendu « ${d.a} » puis « ${d.b} ».`)),
  def(F3, 'difference-sequence', 'Quelle séquence diffère ?',
    'Trois séquences, une seule est différente.',
    'Écoute les trois séquences. Laquelle est différente des deux autres ?',
    (rng, level, seed) => {
      const n = seqLen(level, 3, 1, 6);
      const base = Array.from({ length: n }, () => rng.pick([330, 523, 784]));
      const oddIndex = rng.int(0, 2);
      const sequences = [0, 1, 2].map((i) => {
        const seq = [...base];
        if (i === oddIndex) {
          const j = rng.int(0, n - 1);
          seq[j] = seq[j] === 330 ? 784 : 330;
        }
        return seq;
      });
      const correct = ['La première', 'La deuxième', 'La troisième'][oddIndex];
      const stimulus = [];
      sequences.forEach((seq, i) => {
        if (i > 0) stimulus.push(pause(800));
        seq.forEach((f) => stimulus.push(tone(f, 300, { gapAfterMs: 160 })));
      });
      return instance(thisDef(F3, 'difference-sequence'), level, seed, {
        stimulus,
        choices: ['La première', 'La deuxième', 'La troisième'],
        correctAnswer: correct,
        explanation: `${correct} séquence contenait un son différent.`,
        meta: { oddIndex },
      });
    }),
];

const F4 = 'reconnaissance';
const synthChoice = (rng, level, seed, slug, pool, prompt, categoryMode = false) => {
  const target = rng.pick(pool);
  const correct = categoryMode ? target.category : target.label;
  const distractors = categoryMode
    ? [...new Set(SYNTH_SOUNDS.map((s) => s.category))]
      .filter((c) => c !== correct)
    : rng.sample(SYNTH_SOUNDS.filter((s) => s.kind !== target.kind), 6)
      .map((s) => s.label);
  return instance(thisDef(F4, slug), level, seed, {
    stimulus: [synth(target.kind)],
    prompt,
    choices: choicesFrom(rng, correct, rng.shuffle(distractors)),
    correctAnswer: correct,
    explanation: `C’était : ${target.label.toLowerCase()}. `
      + 'Son original synthétisé par NOETIQ, pas un enregistrement réel.',
    meta: { kind: target.kind, synthesized: true },
  });
};
const byCategory = (cat) => SYNTH_SOUNDS.filter((s) => s.category === cat);
const family4 = [
  def(F4, 'animaux', 'Sons d’animaux synthétisés',
    'Reconnais l’animal évoqué par le son synthétisé.',
    'Écoute ce son synthétisé. Quel animal évoque-t-il ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'animaux',
      byCategory('Animaux'), 'Écoute ce son synthétisé. Quel animal évoque-t-il ?')),
  def(F4, 'instruments', 'Instruments synthétisés',
    'Reconnais l’instrument évoqué par le son synthétisé.',
    'Écoute ce son synthétisé. Quel instrument évoque-t-il ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'instruments',
      byCategory('Instruments'), 'Écoute ce son synthétisé. Quel instrument évoque-t-il ?')),
  def(F4, 'nature', 'Sons de la nature synthétisés',
    'Reconnais le son de nature synthétisé.',
    'Écoute ce son synthétisé. Qu’évoque-t-il dans la nature ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'nature',
      byCategory('Nature'), 'Écoute ce son synthétisé. Qu’évoque-t-il dans la nature ?')),
  def(F4, 'mecanique', 'Sons mécaniques synthétisés',
    'Reconnais le son de véhicule ou de machine synthétisé.',
    'Écoute ce son synthétisé. Quel véhicule ou quelle machine évoque-t-il ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'mecanique',
      byCategory('Véhicules et machines'),
      'Écoute ce son synthétisé. Quel véhicule ou quelle machine évoque-t-il ?')),
  def(F4, 'domestique', 'Sons du quotidien synthétisés',
    'Reconnais l’objet du quotidien évoqué.',
    'Écoute ce son synthétisé. Quel objet du quotidien évoque-t-il ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'domestique',
      byCategory('Objets du quotidien'),
      'Écoute ce son synthétisé. Quel objet du quotidien évoque-t-il ?')),
  def(F4, 'electronique', 'Sons électroniques synthétisés',
    'Reconnais le son électronique synthétisé.',
    'Écoute ce son synthétisé. Quel appareil électronique évoque-t-il ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'electronique',
      byCategory('Électronique'),
      'Écoute ce son synthétisé. Quel appareil électronique évoque-t-il ?')),
  def(F4, 'categorie', 'Catégorie du son',
    'Classe le son synthétisé dans sa catégorie.',
    'Écoute ce son synthétisé. À quelle catégorie appartient-il ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'categorie',
      SYNTH_SOUNDS, 'Écoute ce son synthétisé. À quelle catégorie appartient-il ?', true)),
  def(F4, 'percussion', 'Percussions et sons frappés',
    'Distingue les sons frappés synthétisés.',
    'Écoute ce son synthétisé frappé. Lequel est-ce ?',
    (rng, level, seed) => synthChoice(rng, level, seed, 'percussion',
      SYNTH_SOUNDS.filter((s) => ['tambour', 'marteau', 'applaudissements', 'cloche'].includes(s.kind)),
      'Écoute ce son synthétisé frappé. Lequel est-ce ?')),
  def(F4, 'deux-sons', 'Deux sons à la suite',
    'Identifie deux sons synthétisés entendus l’un après l’autre.',
    'Écoute les deux sons synthétisés. Lesquels as-tu entendus, dans l’ordre ?',
    (rng, level, seed) => {
      const [a, b] = rng.sample(SYNTH_SOUNDS, 2);
      const correct = `${a.label} puis ${b.label}`;
      const distractors = [
        `${b.label} puis ${a.label}`,
        ...rng.sample(SYNTH_SOUNDS.filter((s) => s.kind !== a.kind && s.kind !== b.kind), 2)
          .map((s) => `${a.label} puis ${s.label}`),
      ];
      return instance(thisDef(F4, 'deux-sons'), level, seed, {
        stimulus: [synth(a.kind), pause(500), synth(b.kind)],
        choices: choicesFrom(rng, correct, distractors),
        correctAnswer: correct,
        explanation: `Tu as entendu : ${a.label.toLowerCase()}, puis ${b.label.toLowerCase()}.`,
        meta: { kinds: [a.kind, b.kind], synthesized: true },
      });
    }),
  def(F4, 'intrus-categorie', 'L’intrus de catégorie',
    'Trois sons synthétisés, un seul n’est pas de la même catégorie.',
    'Écoute les trois sons synthétisés. Lequel n’appartient pas à la catégorie des deux autres ?',
    (rng, level, seed) => {
      const categories = [...new Set(SYNTH_SOUNDS.map((s) => s.category))]
        .filter((c) => byCategory(c).length >= 2);
      const mainCat = rng.pick(categories);
      const pair = rng.sample(byCategory(mainCat), 2);
      const odd = rng.pick(SYNTH_SOUNDS.filter((s) => s.category !== mainCat));
      const items = rng.shuffle([...pair, odd]);
      const oddIndex = items.indexOf(odd);
      const correct = ['Le premier', 'Le deuxième', 'Le troisième'][oddIndex];
      const stimulus = [];
      items.forEach((s, i) => {
        if (i > 0) stimulus.push(pause(600));
        stimulus.push(synth(s.kind));
      });
      return instance(thisDef(F4, 'intrus-categorie'), level, seed, {
        stimulus,
        choices: ['Le premier', 'Le deuxième', 'Le troisième'],
        correctAnswer: correct,
        explanation: `${correct} son (${odd.label.toLowerCase()}) n’était pas `
          + `dans la catégorie « ${mainCat} ».`,
        meta: { oddIndex, synthesized: true },
      });
    }),
];

const F5 = 'logique-sonore';
const GRAVE = 240; const AIGU = 880; const MOYEN = 520;
const pitchStep = (label) => tone(
  label === 'Grave' ? GRAVE : label === 'Aigu' ? AIGU : MOYEN, 400,
  { visualLabel: label === 'Grave' ? '♪ grave' : label === 'Aigu' ? '♪ aigu' : '♪ moyen' });
const nextSoundChoice = (rng, level, seed, slug, sequence, next, explanation) => {
  const labels = ['Grave', 'Moyen', 'Aigu'];
  return instance(thisDef(F5, slug), level, seed, {
    stimulus: sequence.map(pitchStep),
    prompt: 'Écoute la suite de sons. Quel son vient ensuite, selon la règle ?',
    choices: labels, correctAnswer: next, explanation,
    meta: { sequence, next },
  });
};
const family5 = [
  def(F5, 'alternance', 'Alternance grave / aigu',
    'Grave, aigu, grave, aigu… et ensuite ?',
    'Écoute la suite. Quel son vient ensuite ?',
    (rng, level, seed) => {
      const start = rng.chance(0.5) ? 'Grave' : 'Aigu';
      const other = start === 'Grave' ? 'Aigu' : 'Grave';
      const n = seqLen(level, 4, 1, 8);
      const seq = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? start : other));
      const next = n % 2 === 0 ? start : other;
      return nextSoundChoice(rng, level, seed, 'alternance', seq, next,
        `La suite alterne ${start.toLowerCase()} et ${other.toLowerCase()} : ensuite vient « ${next} ».`);
    }),
  def(F5, 'trois-plus-un', 'Trois identiques puis un différent',
    'Repère le motif trois + un.',
    'Écoute la suite. Quel son vient ensuite ?',
    (rng, level, seed) => {
      const main = rng.pick(['Grave', 'Aigu']);
      const diff = main === 'Grave' ? 'Aigu' : 'Grave';
      const repeats = level >= 4 ? 2 : 1;
      const seq = [];
      for (let r = 0; r < repeats; r += 1) seq.push(main, main, main, diff);
      seq.push(main, main, main);
      return nextSoundChoice(rng, level, seed, 'trois-plus-un', seq, diff,
        `Le motif est trois sons « ${main} » puis un son « ${diff} ».`);
    }),
  def(F5, 'monte', 'Notes qui montent',
    'Une échelle sonore qui monte pas à pas.',
    'Écoute la suite de notes. Quelle note vient ensuite ?',
    (rng, level, seed) => {
      const start = rng.int(0, 3);
      const n = seqLen(level, 3, 1, 5);
      const seq = NOTE_NAMES.slice(start, start + n);
      const next = NOTE_NAMES[start + n];
      return instance(thisDef(F5, 'monte'), level, seed, {
        stimulus: seq.map((name) => tone(NOTE_FREQS[name], 500,
          { visualLabel: `♪ ${name}` })),
        prompt: 'Écoute les notes qui montent. Quelle note vient ensuite ?',
        choices: choicesFrom(rng, next,
          rng.shuffle(NOTE_NAMES.filter((x) => x !== next))),
        correctAnswer: next,
        explanation: `Les notes montent : ${seq.join(', ')}, puis ${next}.`,
        meta: { sequence: seq, next },
      });
    }),
  def(F5, 'descend', 'Notes qui descendent',
    'Une échelle sonore qui descend pas à pas.',
    'Écoute la suite de notes. Quelle note vient ensuite ?',
    (rng, level, seed) => {
      const start = rng.int(4, 7);
      const n = seqLen(level, 3, 1, 5);
      const seq = NOTE_NAMES.slice(start - n + 1, start + 1).reverse();
      const next = NOTE_NAMES[start - n];
      return instance(thisDef(F5, 'descend'), level, seed, {
        stimulus: seq.map((name) => tone(NOTE_FREQS[name], 500,
          { visualLabel: `♪ ${name}` })),
        prompt: 'Écoute les notes qui descendent. Quelle note vient ensuite ?',
        choices: choicesFrom(rng, next,
          rng.shuffle(NOTE_NAMES.filter((x) => x !== next))),
        correctAnswer: next,
        explanation: `Les notes descendent : ${seq.join(', ')}, puis ${next}.`,
        meta: { sequence: seq, next },
      });
    }),
  def(F5, 'timbres-alternes', 'Alternance de timbres',
    'Deux timbres qui alternent selon une règle.',
    'Écoute la suite. Quel timbre vient ensuite ?',
    (rng, level, seed) => {
      const pattern = rng.pick([
        ['Doux', 'Brillant', 'Doux', 'Brillant'],
        ['Doux', 'Doux', 'Brillant', 'Doux', 'Doux', 'Brillant'],
        ['Brillant', 'Doux', 'Doux', 'Brillant', 'Doux', 'Doux'],
      ]);
      const cut = rng.int(3, pattern.length - 1);
      const seq = pattern.slice(0, cut);
      const next = pattern[cut];
      const stepFor = (label) => tone(523.25, 480, {
        wave: label === 'Doux' ? 'sine' : 'sawtooth',
        gain: label === 'Doux' ? 0.42 : 0.18,
        visualLabel: label === 'Doux' ? '♪ doux' : '♪ brillant',
      });
      return instance(thisDef(F5, 'timbres-alternes'), level, seed, {
        stimulus: seq.map(stepFor),
        prompt: 'Écoute l’alternance des timbres. Lequel vient ensuite ?',
        choices: ['Doux', 'Brillant'], correctAnswer: next,
        explanation: `Le motif se répète : ${pattern.join(' - ')}. Ensuite : « ${next} ».`,
        meta: { sequence: seq, next },
      });
    }),
  def(F5, 'motif-rythmique', 'Motif rythmique répété',
    'Un motif de battements qui se répète.',
    'Écoute le motif rythmique. Combien de battements compte le motif qui se répète ?',
    (rng, level, seed) => {
      const motifLen = rng.int(2, level >= 4 ? 5 : 4);
      const motif = Array.from({ length: motifLen }, () => rng.pick([240, 420]));
      const stimulus = [];
      for (let r = 0; r < 3; r += 1) {
        motif.forEach((gap) => stimulus.push(tone(700, 130,
          { gapAfterMs: gap, visualLabel: '●' })));
        stimulus.push(pause(650));
      }
      const correct = `${motifLen} battements`;
      return instance(thisDef(F5, 'motif-rythmique'), level, seed, {
        stimulus,
        choices: choicesFrom(rng, correct,
          [2, 3, 4, 5, 6].filter((n) => n !== motifLen)
            .map((n) => `${n} battements`)),
        correctAnswer: correct,
        explanation: `Le motif répété comptait ${motifLen} battements.`,
        meta: { motifLen },
      });
    }),
  def(F5, 'element-manquant', 'Élément manquant dans la suite',
    'Une suite logique avec un trou à compléter.',
    'Écoute la suite : un son est remplacé par un silence. Lequel manque ?',
    (rng, level, seed) => {
      const pattern = ['Grave', 'Moyen', 'Aigu', 'Grave', 'Moyen', 'Aigu', 'Grave', 'Moyen'];
      const n = seqLen(level, 5, 1, 8);
      const seq = pattern.slice(0, n);
      const missingIndex = rng.int(1, n - 2);
      const missing = seq[missingIndex];
      const stimulus = seq.map((label, i) => (i === missingIndex
        ? pause(620) : pitchStep(label)));
      return instance(thisDef(F5, 'element-manquant'), level, seed, {
        stimulus,
        choices: ['Grave', 'Moyen', 'Aigu'], correctAnswer: missing,
        explanation: `La suite grave → moyen → aigu se répète : le son manquant est « ${missing} ».`,
        meta: { sequence: seq, missingIndex },
      });
    }),
  def(F5, 'regles-combinees', 'Règles combinées',
    'Hauteur et nombre combinés dans une même règle.',
    'Écoute la suite. Quel son vient ensuite ?',
    (rng, level, seed) => {
      const seq = ['Grave', 'Aigu', 'Grave', 'Grave', 'Aigu', 'Aigu',
        'Grave', 'Grave', 'Grave'];
      const cut = level >= 4 ? 8 : 6;
      const shown = seq.slice(0, cut);
      const next = seq[cut];
      return nextSoundChoice(rng, level, seed, 'regles-combinees', shown, next,
        'Le nombre de sons identiques augmente à chaque bloc : '
        + `ensuite vient « ${next} ».`);
    }),
  def(F5, 'motif-inverse', 'Motif inversé',
    'Reconnais un motif joué à l’envers.',
    'Écoute le premier motif, puis le deuxième. Le deuxième est-il le motif inversé ?',
    (rng, level, seed) => {
      const n = seqLen(level, 3, 1, 6);
      const motif = Array.from({ length: n },
        () => rng.pick(['Grave', 'Moyen', 'Aigu']));
      const inverted = rng.chance(0.5);
      const second = inverted ? [...motif].reverse()
        : rng.shuffle(motif);
      const actuallyInverted = JSON.stringify(second)
        === JSON.stringify([...motif].reverse());
      const correct = actuallyInverted ? 'Oui, inversé' : 'Non';
      return instance(thisDef(F5, 'motif-inverse'), level, seed, {
        stimulus: [...motif.map(pitchStep), pause(800), ...second.map(pitchStep)],
        choices: ['Oui, inversé', 'Non'], correctAnswer: correct,
        explanation: `Premier motif : ${motif.join(' - ')}. Deuxième : ${second.join(' - ')}.`,
        meta: { motif, second },
      });
    }),
  def(F5, 'rupture', 'Rupture dans la séquence',
    'Repère où la règle se brise.',
    'Écoute la suite. À quelle position la règle d’alternance se brise-t-elle ?',
    (rng, level, seed) => {
      const n = seqLen(level, 6, 1, 10);
      const start = rng.chance(0.5) ? 'Grave' : 'Aigu';
      const other = start === 'Grave' ? 'Aigu' : 'Grave';
      const seq = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? start : other));
      const breakIndex = rng.int(2, n - 1);
      seq[breakIndex] = seq[breakIndex - 1];
      const correct = `Position ${breakIndex + 1}`;
      return instance(thisDef(F5, 'rupture'), level, seed, {
        stimulus: seq.map(pitchStep),
        choices: choicesFrom(rng, correct,
          rng.shuffle(Array.from({ length: n }, (_, i) => `Position ${i + 1}`)
            .filter((p) => p !== correct))),
        correctAnswer: correct,
        explanation: `L’alternance se brise à la position ${breakIndex + 1} `
          + `(deux sons « ${seq[breakIndex]} » de suite).`,
        meta: { sequence: seq, breakIndex },
      });
    }),
];

const F6 = 'rythme';
const beat = (gapAfterMs, freq = 700) => tone(freq, 130,
  { gapAfterMs, visualLabel: '●' });
const rhythmSteps = (intervals) => intervals.map((gap) => beat(gap));
const family6 = [
  def(F6, 'reconnaissance', 'Rythmes identiques ou différents',
    'Compare deux rythmes.',
    'Écoute les deux rythmes. Sont-ils identiques ou différents ?',
    (rng, level, seed) => {
      const n = seqLen(level, 3, 1, 6);
      const pattern = Array.from({ length: n }, () => rng.pick([260, 420, 620]));
      const same = rng.chance(0.5);
      const other = [...pattern];
      if (!same) {
        const i = rng.int(0, n - 1);
        other[i] = other[i] === 260 ? 620 : 260;
      }
      const correct = same ? 'Identiques' : 'Différents';
      return instance(thisDef(F6, 'reconnaissance'), level, seed, {
        stimulus: [...rhythmSteps(pattern), pause(850), ...rhythmSteps(other)],
        choices: ['Identiques', 'Différents'], correctAnswer: correct,
        explanation: same ? 'Les deux rythmes étaient identiques.'
          : 'Un intervalle du deuxième rythme était différent.',
        meta: { pattern, other },
      });
    }),
  def(F6, 'battement-manquant', 'Battement manquant',
    'Un battement régulier disparaît : combien en reste-t-il ?',
    'Écoute les battements réguliers. Combien de battements as-tu entendus ?',
    (rng, level, seed) => {
      const total = seqLen(level, 6, 1, 12);
      const missing = rng.int(2, total - 2);
      const stimulus = [];
      for (let i = 0; i < total; i += 1) {
        stimulus.push(i === missing ? pause(560) : beat(430));
      }
      return instance(thisDef(F6, 'battement-manquant'), level, seed, {
        stimulus, answerType: 'number', correctAnswer: total - 1,
        explanation: `Il y avait ${total} positions régulières, mais un battement manquait : ${total - 1} entendus.`,
        meta: { total, missing },
      });
    }),
  def(F6, 'battement-supplementaire', 'Battement supplémentaire',
    'Un battement en trop se glisse dans la régularité.',
    'Écoute les battements. Le battement supplémentaire est-il au début, au milieu ou à la fin ?',
    (rng, level, seed) => {
      const zone = rng.pick(['Au début', 'Au milieu', 'À la fin']);
      const n = seqLen(level, 7, 1, 12);
      const extraAt = zone === 'Au début' ? 1
        : zone === 'À la fin' ? n - 1 : Math.floor(n / 2);
      const stimulus = [];
      for (let i = 0; i < n; i += 1) {
        stimulus.push(beat(i === extraAt ? 150 : 470));
      }
      return instance(thisDef(F6, 'battement-supplementaire'), level, seed, {
        stimulus,
        choices: ['Au début', 'Au milieu', 'À la fin'], correctAnswer: zone,
        explanation: `Le battement supplémentaire était ${zone.toLowerCase()}.`,
        meta: { extraAt },
      });
    }),
  def(F6, 'comparaison', 'Quel rythme est le plus rapide ?',
    'Compare le tempo de deux rythmes.',
    'Écoute les deux rythmes. Lequel est le plus rapide ?',
    (rng, level, seed) => {
      const slowGap = rng.pick([560, 620, 680]);
      const ratio = [0.55, 0.62, 0.7, 0.78, 0.85, 0.9][level - 1];
      const fastGap = Math.round(slowGap * ratio);
      const firstFast = rng.chance(0.5);
      const gaps = firstFast ? [fastGap, slowGap] : [slowGap, fastGap];
      const correct = firstFast ? 'Le premier' : 'Le deuxième';
      const seq = (gap) => Array.from({ length: 6 }, () => beat(gap));
      return instance(thisDef(F6, 'comparaison'), level, seed, {
        stimulus: [...seq(gaps[0]), pause(800), ...seq(gaps[1])],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} rythme était le plus rapide.`,
        meta: { gaps },
      });
    }),
  def(F6, 'memorisation', 'Mémoriser un rythme',
    'Retiens un rythme puis reconnais-le parmi des propositions sonores.',
    'Écoute le rythme modèle, puis les trois propositions. Laquelle reproduit le modèle ?',
    (rng, level, seed) => {
      const n = seqLen(level, 3, 1, 6);
      const model = Array.from({ length: n }, () => rng.pick([260, 440, 640]));
      const variants = [model];
      while (variants.length < 3) {
        const v = [...model];
        const i = rng.int(0, n - 1);
        v[i] = v[i] === 260 ? 640 : 260;
        if (!variants.some((x) => JSON.stringify(x) === JSON.stringify(v))) {
          variants.push(v);
        }
      }
      const order = rng.shuffle(variants);
      const correctIndex = order.indexOf(model);
      const correct = ['Proposition 1', 'Proposition 2', 'Proposition 3'][correctIndex];
      const stimulus = [...rhythmSteps(model), pause(900)];
      order.forEach((v, i) => {
        if (i > 0) stimulus.push(pause(800));
        stimulus.push(...rhythmSteps(v));
      });
      return instance(thisDef(F6, 'memorisation'), level, seed, {
        stimulus,
        choices: ['Proposition 1', 'Proposition 2', 'Proposition 3'],
        correctAnswer: correct,
        explanation: `${correct} reproduisait exactement le rythme modèle.`,
        meta: { model },
      });
    }),
  def(F6, 'reproduction-tactile', 'Reproduire en tapant',
    'Écoute un rythme et reproduis-le en tapant sur l’écran.',
    'Écoute le rythme. Ensuite, tape sur le grand bouton pour le reproduire, puis valide.',
    (rng, level, seed) => {
      const beats = seqLen(level, 3, 1, 6);
      const intervals = Array.from({ length: beats - 1 },
        () => rng.pick([380, 560, 800]));
      return instance(thisDef(F6, 'reproduction-tactile'), level, seed, {
        stimulus: intervals.map((gap) => beat(gap)),
        answerType: 'rhythm-tap', correctAnswer: intervals,
        explanation: `Le rythme comptait ${beats} battements. `
          + 'La précision est mesurée avec une tolérance qui tient compte de la latence de l’appareil.',
        meta: { beats, toleranceRatio: 0.38 },
      });
    }, { durationSec: 60 }),
  def(F6, 'acceleration', 'Accélération ou ralentissement ?',
    'Le tempo change progressivement.',
    'Écoute les battements. Le rythme accélère-t-il ou ralentit-il ?',
    (rng, level, seed) => {
      const accelerating = rng.chance(0.5);
      const n = seqLen(level, 7, 1, 12);
      const startGap = accelerating ? 720 : 330;
      const endGap = accelerating ? 330 : 720;
      const stimulus = Array.from({ length: n }, (_, i) => beat(
        Math.round(startGap + (endGap - startGap) * (i / (n - 1)))));
      const correct = accelerating ? 'Il accélère' : 'Il ralentit';
      return instance(thisDef(F6, 'acceleration'), level, seed, {
        stimulus, choices: ['Il accélère', 'Il ralentit'],
        correctAnswer: correct,
        explanation: `Le rythme ${accelerating ? 'accélérait' : 'ralentissait'} progressivement.`,
        meta: { accelerating },
      });
    }),
  def(F6, 'tempo-change', 'Changement de tempo',
    'Le tempo change d’un coup : plus vite ou plus lentement ?',
    'Écoute les battements. Après le changement, le rythme est-il plus rapide ou plus lent ?',
    (rng, level, seed) => {
      const faster = rng.chance(0.5);
      const gapA = faster ? 640 : 360;
      const gapB = faster ? 360 : 640;
      const stimulus = [
        ...Array.from({ length: 5 }, () => beat(gapA)),
        ...Array.from({ length: 5 }, () => beat(gapB)),
      ];
      const correct = faster ? 'Plus rapide' : 'Plus lent';
      return instance(thisDef(F6, 'tempo-change'), level, seed, {
        stimulus, choices: ['Plus rapide', 'Plus lent'], correctAnswer: correct,
        explanation: `Après le changement, le rythme était ${correct.toLowerCase()}.`,
        meta: { faster },
      });
    }),
  def(F6, 'reconstruction', 'Reconstruire le rythme',
    'Choisis la description du rythme entendu.',
    'Écoute le rythme. Quelle description lui correspond ?',
    (rng, level, seed) => {
      const patterns = [
        { gaps: [300, 300, 700], label: 'Deux battements rapprochés, puis une pause' },
        { gaps: [700, 300, 300], label: 'Une pause, puis deux battements rapprochés' },
        { gaps: [450, 450, 450], label: 'Battements réguliers' },
        { gaps: [300, 700, 300], label: 'Battement, pause, battement' },
      ];
      const target = rng.pick(patterns);
      return instance(thisDef(F6, 'reconstruction'), level, seed, {
        stimulus: rhythmSteps(target.gaps),
        choices: choicesFrom(rng, target.label,
          patterns.filter((p) => p.label !== target.label).map((p) => p.label)),
        correctAnswer: target.label,
        explanation: `Le rythme entendu : ${target.label.toLowerCase()}.`,
        meta: { gaps: target.gaps },
      });
    }),
  def(F6, 'compter-battements', 'Compter les battements',
    'Compte les battements d’une séquence rythmée.',
    'Écoute les battements. Combien en as-tu entendu ?',
    (rng, level, seed) => {
      const n = seqLen(level, 5, 2, 16);
      const stimulus = Array.from({ length: n },
        () => beat(rng.pick([300, 430, 580])));
      return instance(thisDef(F6, 'compter-battements'), level, seed, {
        stimulus, answerType: 'number', correctAnswer: n,
        explanation: `Il y avait ${n} battements.`,
        meta: { count: n },
      });
    }),
];

const F7 = 'attention-selective';
const family7 = [
  def(F7, 'cible-parmi-sons', 'Son cible parmi les autres',
    'Détecte un son cible parmi des distracteurs.',
    'Écoute la suite. Touche « Cible ! » chaque fois que tu entends le son très aigu.',
    (rng, level, seed) => {
      const n = seqLen(level, 10, 2, 22);
      const events = [];
      let t = 0;
      const targetTimes = [];
      for (let i = 0; i < n; i += 1) {
        const isTarget = rng.chance(0.28);
        const freq = isTarget ? 1500 : rng.pick([330, 440, 560]);
        events.push(tone(freq, 300, { gapAfterMs: 420,
          visualLabel: isTarget ? '♪ cible aiguë' : '♪ son' }));
        if (isTarget) targetTimes.push(t);
        t += 720;
      }
      if (!targetTimes.length) {
        events[2] = tone(1500, 300, { gapAfterMs: 420, visualLabel: '♪ cible aiguë' });
        targetTimes.push(1440);
      }
      return instance(thisDef(F7, 'cible-parmi-sons'), level, seed, {
        stimulus: events, answerType: 'detection',
        correctAnswer: targetTimes,
        explanation: `Le son cible très aigu est apparu ${targetTimes.length} fois.`,
        meta: { targetTimesMs: targetTimes, toleranceMs: 650, totalMs: t },
      });
    }, { durationSec: 60 }),
  def(F7, 'compter-aigus', 'Compter les sons aigus',
    'Compte uniquement les sons aigus.',
    'Écoute les sons. Combien de sons aigus as-tu entendus ?',
    (rng, level, seed) => {
      const n = seqLen(level, 8, 2, 20);
      const seq = Array.from({ length: n },
        () => rng.pick(['Grave', 'Moyen', 'Aigu']));
      const count = seq.filter((s) => s === 'Aigu').length;
      return instance(thisDef(F7, 'compter-aigus'), level, seed, {
        stimulus: seq.map((s) => tone(
          s === 'Grave' ? 220 : s === 'Moyen' ? 520 : 1100, 320,
          { gapAfterMs: 200, visualLabel: `♪ ${s.toLowerCase()}` })),
        answerType: 'number', correctAnswer: count,
        explanation: `Il y avait ${count} son(s) aigu(s) sur ${n}.`,
        meta: { count, sequenceLength: n },
      });
    }),
  def(F7, 'mot-precis', 'Repérer un mot précis',
    'Un mot précis est-il présent dans la suite ?',
    'Écoute les mots. Le mot « mangue » a-t-il été prononcé ?',
    (rng, level, seed) => {
      const present = rng.chance(0.5);
      const words = rng.sample(ALL_WORDS.filter((w) => w !== 'mangue'),
        seqLen(level, 6, 1, 12));
      if (present) words.splice(rng.int(0, words.length), 0, 'mangue');
      const correct = present ? 'Oui' : 'Non';
      return instance(thisDef(F7, 'mot-precis'), level, seed, {
        stimulus: words.map((w) => speech(w)),
        choices: ['Oui', 'Non'], correctAnswer: correct,
        explanation: present ? 'Le mot « mangue » a bien été prononcé.'
          : 'Le mot « mangue » n’a pas été prononcé.',
        meta: { present },
      });
    }),
  def(F7, 'ignorer', 'Ignorer certains sons',
    'Retiens seulement les mots, ignore les bips.',
    'Écoute : des mots et des bips mélangés. Restitue uniquement les mots, dans l’ordre.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 6));
      const stimulus = [];
      words.forEach((w, i) => {
        stimulus.push(speech(w));
        if (i < words.length - 1 && rng.chance(0.8)) {
          stimulus.push(tone(1250, 180, { gapAfterMs: 220, visualLabel: 'bip' }));
        }
      });
      return instance(thisDef(F7, 'ignorer'), level, seed, {
        stimulus, answerType: 'sequence',
        pad: rng.shuffle([...words, ...rng.sample(
          ALL_WORDS.filter((w) => !words.includes(w)), 3)]),
        correctAnswer: words,
        explanation: `Les mots, sans les bips : ${words.join(', ')}.`,
        meta: { sequenceLength: words.length },
      });
    }),
  def(F7, 'combinaison', 'Réagir à une combinaison',
    'Réagis seulement à une combinaison de deux sons.',
    'Écoute la suite. Touche « Cible ! » uniquement quand un son grave suit immédiatement un son aigu.',
    (rng, level, seed) => {
      const n = seqLen(level, 10, 2, 20);
      const seq = Array.from({ length: n },
        () => (rng.chance(0.5) ? 'Grave' : 'Aigu'));
      const targetTimes = [];
      seq.forEach((s, i) => {
        if (i > 0 && seq[i - 1] === 'Aigu' && s === 'Grave') {
          targetTimes.push(i * 680);
        }
      });
      if (!targetTimes.length) {
        seq[3] = 'Aigu'; seq[4] = 'Grave'; targetTimes.push(4 * 680);
      }
      return instance(thisDef(F7, 'combinaison'), level, seed, {
        stimulus: seq.map((s) => tone(s === 'Grave' ? 230 : 980, 300,
          { gapAfterMs: 380, visualLabel: `♪ ${s.toLowerCase()}` })),
        answerType: 'detection', correctAnswer: targetTimes,
        explanation: `La combinaison aigu → grave est apparue ${targetTimes.length} fois.`,
        meta: { targetTimesMs: targetTimes, toleranceMs: 620, totalMs: n * 680 },
      });
    }, { durationSec: 60 }),
  def(F7, 'voix-cible', 'Voix cible synthétique',
    'Suis une voix parmi des voix synthétiques de hauteurs différentes.',
    'Écoute les mots prononcés par des voix synthétiques différentes. Restitue uniquement les mots de la voix grave.',
    (rng, level, seed) => {
      const graveWords = rng.sample(ALL_WORDS, seqLen(level, 2, 1, 5));
      const aiguWords = rng.sample(
        ALL_WORDS.filter((w) => !graveWords.includes(w)), seqLen(level, 3, 1, 6));
      const items = rng.shuffle([
        ...graveWords.map((w) => ({ w, pitch: 0.65 })),
        ...aiguWords.map((w) => ({ w, pitch: 1.45 })),
      ]);
      const expected = items.filter((i) => i.pitch < 1).map((i) => i.w);
      return instance(thisDef(F7, 'voix-cible'), level, seed, {
        stimulus: items.map((i) => speech(i.w, { pitch: i.pitch })),
        answerType: 'sequence',
        pad: rng.shuffle([...expected, ...rng.sample(aiguWords, 3)]),
        correctAnswer: expected,
        explanation: `La voix grave a dit : ${expected.join(', ')}.`,
        meta: { sequenceLength: items.length },
      });
    }),
  def(F7, 'son-rare', 'Détecter un son rare',
    'Un son rare apparaît une seule fois : quand ?',
    'Écoute la suite. Le son rare (cloche) apparaît-il au début, au milieu ou à la fin ?',
    (rng, level, seed) => {
      const n = seqLen(level, 9, 1, 15);
      const zone = rng.pick(['Au début', 'Au milieu', 'À la fin']);
      const rareAt = zone === 'Au début' ? rng.int(0, 2)
        : zone === 'À la fin' ? rng.int(n - 3, n - 1)
          : rng.int(Math.floor(n / 3), Math.floor((2 * n) / 3));
      const stimulus = Array.from({ length: n }, (_, i) => (i === rareAt
        ? synth('cloche') : tone(rng.pick([330, 440, 520]), 300, { gapAfterMs: 240 })));
      return instance(thisDef(F7, 'son-rare'), level, seed, {
        stimulus, choices: ['Au début', 'Au milieu', 'À la fin'],
        correctAnswer: zone,
        explanation: `La cloche rare a sonné ${zone.toLowerCase()} de la suite.`,
        meta: { rareAt },
      });
    }),
  def(F7, 'suivre-sequence', 'Suivre une séquence malgré les distracteurs',
    'Retiens une suite de notes malgré des sons parasites.',
    'Écoute les notes et les bruits mélangés. Restitue uniquement les notes, dans l’ordre.',
    (rng, level, seed) => {
      const notes = Array.from({ length: seqLen(level, 3, 1, 6) },
        () => rng.pick(NOTE_NAMES));
      const stimulus = [];
      notes.forEach((name, i) => {
        stimulus.push(tone(NOTE_FREQS[name], 480, { visualLabel: `♪ ${name}` }));
        if (i < notes.length - 1 && rng.chance(0.75)) {
          stimulus.push({ type: 'noise', durMs: 220, gain: 0.18,
            filterType: 'bandpass', filterFreq: 900, gapAfterMs: 200,
            visualLabel: 'bruit' });
        }
      });
      return instance(thisDef(F7, 'suivre-sequence'), level, seed, {
        stimulus, answerType: 'sequence', pad: NOTE_NAMES,
        correctAnswer: notes,
        explanation: `Les notes, sans les bruits : ${notes.join(' - ')}.`,
        meta: { sequenceLength: notes.length },
      });
    }),
  def(F7, 'changements-flux', 'Changements dans un flux',
    'Repère les changements de hauteur dans un flux de sons.',
    'Écoute le flux de sons. Combien de fois la hauteur change-t-elle ?',
    (rng, level, seed) => {
      const n = seqLen(level, 8, 2, 18);
      const seq = [];
      let current = rng.pick(['Grave', 'Aigu']);
      for (let i = 0; i < n; i += 1) {
        if (i > 0 && rng.chance(0.4)) current = current === 'Grave' ? 'Aigu' : 'Grave';
        seq.push(current);
      }
      const changes = seq.filter((s, i) => i > 0 && s !== seq[i - 1]).length;
      return instance(thisDef(F7, 'changements-flux'), level, seed, {
        stimulus: seq.map((s) => tone(s === 'Grave' ? 240 : 900, 300,
          { gapAfterMs: 190, visualLabel: `♪ ${s.toLowerCase()}` })),
        answerType: 'number', correctAnswer: changes,
        explanation: `La hauteur a changé ${changes} fois.`,
        meta: { changes, sequenceLength: n },
      });
    }),
  def(F7, 'stimulus-longue-sequence', 'Stimulus dans une longue séquence',
    'Retrouve un mot cible dans une longue liste.',
    'Écoute la longue liste de mots. Le mot « école » y apparaît-il ? Si oui, une ou deux fois ?',
    (rng, level, seed) => {
      const occurrences = rng.pick([0, 1, 2]);
      const words = rng.sample(ALL_WORDS.filter((w) => w !== 'école'),
        seqLen(level, 9, 2, 16));
      for (let i = 0; i < occurrences; i += 1) {
        words.splice(rng.int(0, words.length), 0, 'école');
      }
      const correct = occurrences === 0 ? 'Jamais'
        : occurrences === 1 ? 'Une fois' : 'Deux fois';
      return instance(thisDef(F7, 'stimulus-longue-sequence'), level, seed, {
        stimulus: words.map((w) => speech(w)),
        choices: ['Jamais', 'Une fois', 'Deux fois'], correctAnswer: correct,
        explanation: `Le mot « école » est apparu ${correct.toLowerCase()}.`,
        meta: { occurrences },
      });
    }),
];

const F8 = 'attention-soutenue';
const sustainedDetection = (rng, level, seed, slug, {
  n, targetFreq, baseFreqs, prompt, explanation,
}) => {
  const events = [];
  const targetTimes = [];
  let t = 0;
  for (let i = 0; i < n; i += 1) {
    const isTarget = rng.chance(0.18);
    events.push(tone(isTarget ? targetFreq : rng.pick(baseFreqs), 300,
      { gapAfterMs: 520, visualLabel: isTarget ? '♪ cible' : '♪ son' }));
    if (isTarget) targetTimes.push(t);
    t += 820;
  }
  if (targetTimes.length < 2) {
    [3, Math.floor(n / 2)].forEach((i) => {
      events[i] = tone(targetFreq, 300, { gapAfterMs: 520, visualLabel: '♪ cible' });
      if (!targetTimes.includes(i * 820)) targetTimes.push(i * 820);
    });
    targetTimes.sort((a, b) => a - b);
  }
  return instance(thisDef(F8, slug), level, seed, {
    stimulus: events, answerType: 'detection', prompt,
    correctAnswer: targetTimes, explanation,
    meta: { targetTimesMs: targetTimes, toleranceMs: 700, totalMs: t },
  });
};
const family8 = [
  def(F8, 'cible-longue', 'Cible sur longue séquence',
    'Détecte la cible pendant une longue séquence.',
    'Écoute la longue suite. Touche « Cible ! » chaque fois que tu entends le son très aigu.',
    (rng, level, seed) => sustainedDetection(rng, level, seed, 'cible-longue', {
      n: seqLen(level, 18, 4, 38), targetFreq: 1500, baseFreqs: [330, 440, 560],
      prompt: 'Écoute la longue suite. Touche « Cible ! » chaque fois que tu entends le son très aigu.',
      explanation: 'Les omissions et les fausses alertes sont comptées séparément.',
    }), { durationSec: 90 }),
  def(F8, 'compter-occurrences', 'Compter les occurrences',
    'Compte les apparitions d’un stimulus sur la durée.',
    'Écoute la longue suite. Combien de fois la cloche a-t-elle sonné ?',
    (rng, level, seed) => {
      const n = seqLen(level, 14, 3, 30);
      let count = 0;
      const stimulus = Array.from({ length: n }, () => {
        if (rng.chance(0.22)) { count += 1; return synth('cloche'); }
        return tone(rng.pick([330, 440, 520]), 300, { gapAfterMs: 300 });
      });
      if (count === 0) { stimulus[4] = synth('cloche'); count = 1; }
      return instance(thisDef(F8, 'compter-occurrences'), level, seed, {
        stimulus, answerType: 'number', correctAnswer: count,
        explanation: `La cloche a sonné ${count} fois.`,
        meta: { count, sequenceLength: n },
      });
    }, { durationSec: 75 }),
  def(F8, 'sons-inhabituels', 'Sons inhabituels',
    'Repère les sons inhabituels dans un flux régulier.',
    'Écoute le flux régulier. Touche « Cible ! » quand un son inhabituel (buzzer) apparaît.',
    (rng, level, seed) => {
      const n = seqLen(level, 16, 3, 32);
      const stimulus = [];
      const targetTimes = [];
      let t = 0;
      for (let i = 0; i < n; i += 1) {
        const odd = rng.chance(0.16);
        stimulus.push(odd ? synth('buzzer')
          : tone(520, 300, { gapAfterMs: 480, visualLabel: '♪ son régulier' }));
        if (odd) targetTimes.push(t);
        t += odd ? 1600 : 780;
      }
      if (!targetTimes.length) {
        stimulus[5] = synth('buzzer');
        targetTimes.push(5 * 780);
      }
      return instance(thisDef(F8, 'sons-inhabituels'), level, seed, {
        stimulus, answerType: 'detection', correctAnswer: targetTimes,
        explanation: `Le buzzer inhabituel est apparu ${targetTimes.length} fois.`,
        meta: { targetTimesMs: targetTimes, toleranceMs: 900, totalMs: t },
      });
    }, { durationSec: 90 }),
  def(F8, 'deux-sons-suivent', 'Quand deux sons se suivent',
    'Réagis uniquement quand deux sons identiques se suivent.',
    'Écoute la suite. Touche « Cible ! » quand deux sons identiques se suivent immédiatement.',
    (rng, level, seed) => {
      const n = seqLen(level, 14, 3, 28);
      const seq = [];
      let current = rng.pick([330, 660]);
      for (let i = 0; i < n; i += 1) {
        if (i > 0 && rng.chance(0.62)) current = current === 330 ? 660 : 330;
        seq.push(current);
      }
      const targetTimes = seq
        .map((f, i) => (i > 0 && f === seq[i - 1] ? i * 760 : null))
        .filter((x) => x !== null);
      return instance(thisDef(F8, 'deux-sons-suivent'), level, seed, {
        stimulus: seq.map((f) => tone(f, 300, { gapAfterMs: 460,
          visualLabel: f === 330 ? '♪ grave' : '♪ aigu' })),
        answerType: 'detection', correctAnswer: targetTimes,
        explanation: `Deux sons identiques se sont suivis ${targetTimes.length} fois.`,
        meta: { targetTimesMs: targetTimes, toleranceMs: 680, totalMs: n * 760 },
      });
    }, { durationSec: 75 }),
  def(F8, 'modification-frequence', 'Modification de fréquence',
    'Détecte le moment où la fréquence change durablement.',
    'Écoute les sons. La hauteur devient-elle plus aiguë ou plus grave dans la deuxième moitié ?',
    (rng, level, seed) => {
      const higher = rng.chance(0.5);
      const base = rng.pick([380, 460, 540]);
      const ratio = [1.6, 1.45, 1.32, 1.22, 1.14, 1.08][level - 1];
      const second = higher ? Math.round(base * ratio) : Math.round(base / ratio);
      const half = seqLen(level, 7, 1, 12);
      const stimulus = [
        ...Array.from({ length: half }, () => tone(base, 320, { gapAfterMs: 340 })),
        ...Array.from({ length: half }, () => tone(second, 320, { gapAfterMs: 340 })),
      ];
      const correct = higher ? 'Plus aiguë' : 'Plus grave';
      return instance(thisDef(F8, 'modification-frequence'), level, seed, {
        stimulus, choices: ['Plus aiguë', 'Plus grave'], correctAnswer: correct,
        explanation: `La deuxième moitié était ${correct.toLowerCase()} (${base} Hz puis ${second} Hz).`,
        meta: { base, second },
      });
    }, { durationSec: 60 }),
  def(F8, 'sequence-apres-distracteurs', 'Séquence après distracteurs',
    'Retrouve une séquence cible après beaucoup de distracteurs.',
    'Écoute la longue suite. La séquence grave-aigu-grave apparaît-elle ?',
    (rng, level, seed) => {
      const present = rng.chance(0.5);
      const n = seqLen(level, 14, 2, 26);
      const seq = Array.from({ length: n },
        () => (rng.chance(0.5) ? 'Grave' : 'Aigu'));
      const hasPattern = (s) => s.some((x, i) => i > 1
        && s[i - 2] === 'Grave' && s[i - 1] === 'Aigu' && x === 'Grave');
      if (present && !hasPattern(seq)) {
        const i = rng.int(2, n - 1);
        seq[i - 2] = 'Grave'; seq[i - 1] = 'Aigu'; seq[i] = 'Grave';
      }
      if (!present) {
        for (let i = 2; i < n; i += 1) {
          if (seq[i - 2] === 'Grave' && seq[i - 1] === 'Aigu' && seq[i] === 'Grave') {
            seq[i] = 'Aigu';
          }
        }
      }
      const correct = hasPattern(seq) ? 'Oui' : 'Non';
      return instance(thisDef(F8, 'sequence-apres-distracteurs'), level, seed, {
        stimulus: seq.map((s) => tone(s === 'Grave' ? 240 : 920, 300,
          { gapAfterMs: 320, visualLabel: `♪ ${s.toLowerCase()}` })),
        choices: ['Oui', 'Non'], correctAnswer: correct,
        explanation: correct === 'Oui'
          ? 'La séquence grave-aigu-grave est bien apparue.'
          : 'La séquence grave-aigu-grave n’est jamais apparue.',
        meta: { present: correct === 'Oui', sequenceLength: n },
      });
    }, { durationSec: 60 }),
  def(F8, 'regle-longue', 'Maintenir une règle plusieurs minutes',
    'Applique la même règle de détection sur une très longue séquence.',
    'Écoute la très longue suite. Touche « Cible ! » uniquement pour le son le plus grave.',
    (rng, level, seed) => sustainedDetection(rng, level, seed, 'regle-longue', {
      n: seqLen(level, 24, 5, 48), targetFreq: 180, baseFreqs: [440, 620, 800],
      prompt: 'Écoute la très longue suite. Touche « Cible ! » uniquement pour le son le plus grave.',
      explanation: 'Tenir la règle jusqu’au bout fait partie de l’exercice.',
    }), { durationSec: 120 }),
  def(F8, 'omissions', 'Identifier les omissions',
    'Des battements réguliers disparaissent parfois.',
    'Écoute les battements réguliers. Combien de battements manquent-ils ?',
    (rng, level, seed) => {
      const total = seqLen(level, 14, 2, 26);
      const missingCount = rng.int(1, level >= 4 ? 4 : 3);
      const missing = new Set(rng.sample(
        Array.from({ length: total - 4 }, (_, i) => i + 2), missingCount));
      const stimulus = Array.from({ length: total }, (_, i) => (missing.has(i)
        ? pause(620) : beat(500)));
      return instance(thisDef(F8, 'omissions'), level, seed, {
        stimulus, answerType: 'number', correctAnswer: missingCount,
        explanation: `${missingCount} battement(s) manquaient dans la régularité.`,
        meta: { total, missingCount },
      });
    }, { durationSec: 60 }),
  def(F8, 'fausses-alertes', 'Éviter les fausses alertes',
    'Ne réagis qu’à la vraie cible, pas aux sons proches.',
    'Écoute la suite. Touche « Cible ! » uniquement pour le son exactement identique au modèle : très aigu et long. Les sons aigus courts sont des pièges.',
    (rng, level, seed) => {
      const n = seqLen(level, 14, 3, 28);
      const stimulus = [tone(1500, 650, { gapAfterMs: 700, visualLabel: '♪ modèle cible' })];
      const targetTimes = [];
      let t = 1350;
      for (let i = 0; i < n; i += 1) {
        const kind = rng.pick(['target', 'trap', 'base', 'base']);
        if (kind === 'target') {
          stimulus.push(tone(1500, 650, { gapAfterMs: 450, visualLabel: '♪ cible' }));
          targetTimes.push(t);
          t += 1100;
        } else if (kind === 'trap') {
          stimulus.push(tone(1500, 220, { gapAfterMs: 450, visualLabel: '♪ piège court' }));
          t += 670;
        } else {
          stimulus.push(tone(rng.pick([330, 470]), 320, { gapAfterMs: 450, visualLabel: '♪ son' }));
          t += 770;
        }
      }
      if (!targetTimes.length) {
        stimulus.push(tone(1500, 650, { gapAfterMs: 450, visualLabel: '♪ cible' }));
        targetTimes.push(t);
      }
      return instance(thisDef(F8, 'fausses-alertes'), level, seed, {
        stimulus, answerType: 'detection', correctAnswer: targetTimes,
        explanation: `Vraies cibles : ${targetTimes.length}. Les sons aigus courts étaient des pièges (fausses alertes).`,
        meta: { targetTimesMs: targetTimes, toleranceMs: 750, totalMs: t, modelMs: 1350 },
      });
    }, { durationSec: 90 }),
  def(F8, 'debut-fin', 'Début contre fin',
    'Compare ta vigilance au début et à la fin.',
    'Écoute la longue suite. Y a-t-il eu plus de sons cibles très aigus au début ou à la fin ?',
    (rng, level, seed) => {
      const half = seqLen(level, 10, 2, 18);
      const moreAtStart = rng.chance(0.5);
      const counts = moreAtStart ? [rng.int(4, 6), rng.int(1, 2)]
        : [rng.int(1, 2), rng.int(4, 6)];
      const makeHalf = (targetCount) => {
        const items = Array.from({ length: half }, (_, i) => i < targetCount);
        return rng.shuffle(items).map((isTarget) => tone(
          isTarget ? 1500 : rng.pick([330, 470, 580]), 300,
          { gapAfterMs: 360, visualLabel: isTarget ? '♪ cible' : '♪ son' }));
      };
      const correct = moreAtStart ? 'Au début' : 'À la fin';
      return instance(thisDef(F8, 'debut-fin'), level, seed, {
        stimulus: [...makeHalf(counts[0]), pause(700), ...makeHalf(counts[1])],
        choices: ['Au début', 'À la fin'], correctAnswer: correct,
        explanation: `Cibles : ${counts[0]} au début, ${counts[1]} à la fin.`,
        meta: { counts },
      });
    }, { durationSec: 75 }),
];

const F9 = 'comprehension';
const STORIES = [
  {
    text: 'Naïka va au marché avec 500 gourdes. Elle achète des mangues pour 200 gourdes et du pain pour 100 gourdes. En rentrant, elle rencontre son frère Marc et lui donne une mangue.',
    questions: [
      ['Combien de gourdes reste-t-il à Naïka après ses achats ?', '200 gourdes',
        ['100 gourdes', '300 gourdes', '500 gourdes']],
      ['À qui Naïka donne-t-elle une mangue ?', 'À son frère Marc',
        ['À sa mère', 'Au marchand', 'À sa voisine']],
    ],
  },
  {
    text: 'Pierre prend le tap-tap à sept heures pour aller à l’école. Le trajet dure trente minutes. Ce matin, le tap-tap tombe en panne et Pierre arrive avec vingt minutes de retard.',
    questions: [
      ['À quelle heure Pierre prend-il le tap-tap ?', 'À sept heures',
        ['À six heures', 'À huit heures', 'À midi']],
      ['Pourquoi Pierre est-il en retard ?', 'Le tap-tap est tombé en panne',
        ['Il a dormi trop tard', 'Il pleuvait', 'Il a oublié son cartable']],
    ],
  },
  {
    text: 'Ketia plante des graines de tomate dans son jardin. Chaque matin, elle les arrose avant de partir à l’école. Après quelques semaines, de petites plantes vertes sortent de terre.',
    questions: [
      ['Qu’est-ce que Ketia a planté ?', 'Des graines de tomate',
        ['Des graines de maïs', 'Des fleurs', 'Un manguier']],
      ['Quand Ketia arrose-t-elle ses plantes ?', 'Chaque matin',
        ['Chaque soir', 'Le dimanche seulement', 'Quand il pleut']],
    ],
  },
  {
    text: 'Le pêcheur Jean part en bateau avant le lever du soleil. Il jette son filet près des rochers et attrape trois gros poissons. Il en vend deux au marché et garde le troisième pour sa famille.',
    questions: [
      ['Combien de poissons Jean a-t-il attrapés ?', 'Trois',
        ['Deux', 'Quatre', 'Cinq']],
      ['Que fait Jean du troisième poisson ?', 'Il le garde pour sa famille',
        ['Il le vend aussi', 'Il le relâche', 'Il le donne au chat']],
    ],
  },
  {
    text: 'Darline prépare un gâteau pour l’anniversaire de sa grand-mère. Elle met de la farine, du sucre, des œufs et un peu de citron. Le gâteau cuit pendant quarante minutes.',
    questions: [
      ['Pour qui Darline prépare-t-elle le gâteau ?', 'Pour sa grand-mère',
        ['Pour son frère', 'Pour sa maîtresse', 'Pour sa voisine']],
      ['Combien de temps le gâteau cuit-il ?', 'Quarante minutes',
        ['Vingt minutes', 'Une heure', 'Dix minutes']],
    ],
  },
  {
    text: 'Marc répare le vélo de sa sœur Rose. La roue arrière était crevée. Il change la chambre à air, gonfle le pneu, et Rose peut de nouveau aller à l’école à vélo.',
    questions: [
      ['À qui appartient le vélo ?', 'À Rose, la sœur de Marc',
        ['À Marc', 'À leur père', 'À un voisin']],
      ['Qu’est-ce qui était cassé sur le vélo ?', 'La roue arrière était crevée',
        ['Le guidon', 'La chaîne', 'Les freins']],
    ],
  },
];
const family9 = [
  def(F9, 'phrase-question', 'Phrase et question',
    'Écoute une phrase et réponds à une question dessus.',
    'Écoute la phrase, puis réponds à la question.',
    (rng, level, seed) => {
      const items = [
        ['Le chat de Rose dort sous la table de la cuisine.',
          'Où dort le chat de Rose ?', 'Sous la table',
          ['Sur le lit', 'Dans le jardin', 'Sur le toit']],
        ['Paul met ses cahiers dans son cartable avant de partir.',
          'Que met Paul dans son cartable ?', 'Ses cahiers',
          ['Ses chaussures', 'Un ballon', 'Des mangues']],
        ['La rivière coule entre la montagne et le village.',
          'Entre quoi la rivière coule-t-elle ?', 'Entre la montagne et le village',
          ['Entre deux maisons', 'Entre l’école et le marché', 'Entre la mer et la route']],
        ['Ketia lit un livre à sa petite sœur chaque soir.',
          'À qui Ketia lit-elle un livre ?', 'À sa petite sœur',
          ['À son frère', 'À sa grand-mère', 'À sa maîtresse']],
      ];
      const [sentence, question, correct, distractors] = rng.pick(items);
      return instance(thisDef(F9, 'phrase-question'), level, seed, {
        stimulus: [speech(sentence), speech(question)],
        prompt: question,
        choices: choicesFrom(rng, correct, distractors),
        correctAnswer: correct,
        explanation: `La phrase disait : « ${sentence} »`,
        meta: {},
      });
    }),
  def(F9, 'contradiction', 'Identifier une contradiction',
    'Deux phrases se contredisent : laquelle ?',
    'Écoute les deux phrases. Se contredisent-elles ?',
    (rng, level, seed) => {
      const items = [
        ['Jean est le plus grand de la classe.', 'Jean est plus petit que tous ses camarades.', true],
        ['La porte est ouverte.', 'Personne ne peut entrer car la porte est fermée à clé.', true],
        ['Rose aime les mangues.', 'Rose mange une mangue chaque matin.', false],
        ['Il pleut très fort dehors.', 'Le sol est complètement sec et poussiéreux.', true],
        ['Marc travaille au marché le samedi.', 'Le samedi, Marc vend des légumes au marché.', false],
      ];
      const [a, b, contradicts] = rng.pick(items);
      const correct = contradicts ? 'Oui, contradiction' : 'Non, cohérent';
      return instance(thisDef(F9, 'contradiction'), level, seed, {
        stimulus: [speech(a), speech(b)],
        choices: ['Oui, contradiction', 'Non, cohérent'],
        correctAnswer: correct,
        explanation: `« ${a} » / « ${b} »`,
        meta: { contradicts },
      });
    }),
  def(F9, 'instruction-complexe', 'Instruction complexe',
    'Comprends une instruction en plusieurs étapes.',
    'Écoute l’instruction complexe, puis choisis l’ordre exact des actions.',
    (rng, level, seed) => {
      const items = [
        ['Avant de sortir, éteins la lampe, puis ferme la porte, et enfin prends ton cartable.',
          'Éteindre la lampe, fermer la porte, prendre le cartable',
          ['Prendre le cartable, éteindre la lampe, fermer la porte',
            'Fermer la porte, prendre le cartable, éteindre la lampe',
            'Éteindre la lampe, prendre le cartable, fermer la porte']],
        ['D’abord lave les légumes, ensuite coupe-les, et seulement après mets-les dans la soupe.',
          'Laver, couper, mettre dans la soupe',
          ['Couper, laver, mettre dans la soupe',
            'Mettre dans la soupe, laver, couper',
            'Laver, mettre dans la soupe, couper']],
        ['Si le tap-tap est plein, attends le suivant, sinon monte et paie le chauffeur.',
          'Monter seulement s’il y a de la place, puis payer',
          ['Payer avant de monter dans tous les cas',
            'Attendre toujours le tap-tap suivant',
            'Monter même si le tap-tap est plein']],
      ];
      const [text, correct, distractors] = rng.pick(items);
      return instance(thisDef(F9, 'instruction-complexe'), level, seed, {
        stimulus: [speech(text)],
        choices: choicesFrom(rng, correct, distractors),
        correctAnswer: correct,
        explanation: `L’instruction : « ${text} »`,
        meta: {},
      });
    }),
  def(F9, 'definition', 'Mot correspondant à une définition',
    'Écoute une définition et trouve le mot.',
    'Écoute la définition. Quel mot correspond ?',
    (rng, level, seed) => {
      const items = [
        ['C’est un fruit jaune et sucré qui pousse sur un grand arbre en Haïti.', 'La mangue'],
        ['C’est un véhicule collectif coloré qui transporte les gens en ville.', 'Le tap-tap'],
        ['C’est l’endroit où l’on achète des légumes, des fruits et du pain.', 'Le marché'],
        ['C’est un instrument de musique que l’on frappe avec les mains.', 'Le tambour'],
        ['C’est ce qui tombe du ciel et mouille la terre.', 'La pluie'],
        ['C’est un petit bateau qui sert à pêcher sur la mer.', 'La barque'],
      ];
      const [definition, correct] = rng.pick(items);
      const distractors = items.filter((i) => i[1] !== correct).map((i) => i[1]);
      return instance(thisDef(F9, 'definition'), level, seed, {
        stimulus: [speech(definition)],
        choices: choicesFrom(rng, correct, rng.shuffle(distractors)),
        correctAnswer: correct,
        explanation: `« ${definition} » → ${correct}.`,
        meta: {},
      });
    }),
  def(F9, 'relation-mots', 'Relation entre deux mots',
    'Synonyme, contraire ou même famille ?',
    'Écoute les deux mots. Quelle est leur relation ?',
    (rng, level, seed) => {
      const items = [
        ['grand', 'petit', 'Contraires'],
        ['rapide', 'vite', 'Synonymes'],
        ['mangue', 'banane', 'Même famille (fruits)'],
        ['chaud', 'froid', 'Contraires'],
        ['content', 'joyeux', 'Synonymes'],
        ['chien', 'chat', 'Même famille (animaux)'],
        ['ouvrir', 'fermer', 'Contraires'],
        ['maison', 'demeure', 'Synonymes'],
      ];
      const [a, b, correct] = rng.pick(items);
      return instance(thisDef(F9, 'relation-mots'), level, seed, {
        stimulus: [speech(a), speech(b)],
        choices: ['Synonymes', 'Contraires', 'Même famille (fruits)', 'Même famille (animaux)']
          .filter((c, i, arr) => arr.indexOf(c) === i)
          .slice(0, 4),
        correctAnswer: correct,
        explanation: `« ${a} » et « ${b} » : ${correct.toLowerCase()}.`,
        meta: {},
      });
    }),
  def(F9, 'implicite', 'Information implicite',
    'Comprends ce qui n’est pas dit directement.',
    'Écoute la phrase. Qu’est-ce qu’on comprend sans que ce soit dit ?',
    (rng, level, seed) => {
      const items = [
        ['Naïka a pris son parapluie avant de sortir.',
          'Il risque de pleuvoir',
          ['Naïka va à la plage', 'Naïka a perdu son parapluie', 'Il fait très chaud']],
        ['Pierre a mis ses chaussures de sport et pris son ballon.',
          'Pierre va jouer au football ou courir',
          ['Pierre va dormir', 'Pierre va à la pêche', 'Pierre va cuisiner']],
        ['La maîtresse a dit : « Sortez vos cahiers, le contrôle commence. »',
          'Les élèves vont être évalués',
          ['C’est la récréation', 'L’école est terminée', 'Il faut sortir de la classe']],
        ['Marc a soufflé les bougies et tout le monde a applaudi.',
          'C’est l’anniversaire de Marc',
          ['Marc a gagné un match', 'Marc part en voyage', 'Marc a fini ses devoirs']],
      ];
      const [sentence, correct, distractors] = rng.pick(items);
      return instance(thisDef(F9, 'implicite'), level, seed, {
        stimulus: [speech(sentence)],
        choices: choicesFrom(rng, correct, distractors),
        correctAnswer: correct,
        explanation: `« ${sentence} » → ${correct}.`,
        meta: {},
      });
    }),
  def(F9, 'histoire', 'Courte histoire entendue',
    'Écoute une histoire originale et réponds à une question.',
    'Écoute l’histoire, puis réponds à la question.',
    (rng, level, seed) => {
      const story = rng.pick(STORIES);
      const [question, correct, distractors] = rng.pick(story.questions);
      return instance(thisDef(F9, 'histoire'), level, seed, {
        stimulus: [speech(story.text, { rate: 0.9 }), speech(question)],
        prompt: question,
        choices: choicesFrom(rng, correct, distractors),
        correctAnswer: correct,
        explanation: `L’histoire disait : « ${story.text} »`,
        meta: {},
      });
    }, { durationSec: 75 }),
  def(F9, 'histoire-questions', 'Histoire et deux questions',
    'Retiens plusieurs informations d’une histoire.',
    'Écoute l’histoire. Tu devras répondre à deux questions.',
    (rng, level, seed) => {
      const story = rng.pick(STORIES);
      const [q1, q2] = story.questions;
      return instance(thisDef(F9, 'histoire-questions'), level, seed, {
        stimulus: [speech(story.text, { rate: 0.9 })],
        answerType: 'dual',
        meta: {
          subtasks: [
            { label: q1[0], answerType: 'choice',
              choices: choicesFrom(rng, q1[1], q1[2]) },
            { label: q2[0], answerType: 'choice',
              choices: choicesFrom(rng, q2[1], q2[2]) },
          ],
        },
        correctAnswer: [q1[1], q2[1]],
        explanation: `L’histoire disait : « ${story.text} »`,
      });
    }, { durationSec: 90 }),
  def(F9, 'phrase-hors-contexte', 'Phrase hors contexte',
    'Une phrase ne correspond pas au contexte.',
    'Écoute les phrases sur le marché. Laquelle ne parle pas du marché ?',
    (rng, level, seed) => {
      const market = [
        'La marchande vend des tomates bien rouges.',
        'Jean achète du riz et des haricots.',
        'Les étals sont pleins de fruits colorés.',
        'Naïka négocie le prix des mangues.',
      ];
      const off = [
        'Le bateau part pêcher avant le soleil.',
        'La maîtresse écrit au tableau.',
        'Le gardien de but arrête le ballon.',
      ];
      const chosen = rng.sample(market, 3);
      const odd = rng.pick(off);
      const sentences = rng.shuffle([...chosen, odd]);
      return instance(thisDef(F9, 'phrase-hors-contexte'), level, seed, {
        stimulus: sentences.map((s) => speech(s)),
        choices: sentences, correctAnswer: odd,
        explanation: `La phrase hors contexte : « ${odd} »`,
        meta: {},
      });
    }),
  def(F9, 'plusieurs-informations', 'Plusieurs informations à retenir',
    'Retiens une liste d’informations dans un petit discours.',
    'Écoute le message. Restitue les trois choses à acheter, dans l’ordre.',
    (rng, level, seed) => {
      const items = rng.sample(
        ['du pain', 'du lait', 'des œufs', 'du café', 'du sucre', 'des bananes', 'du riz', 'des tomates'], 3);
      const name = rng.pick(FIRST_NAMES);
      const text = `${name.name} va au marché. ${name.pronoun === 'elle' ? 'Elle' : 'Il'} doit acheter ${items[0]}, ${items[1]} et ${items[2]}. `
        + `${name.pronoun === 'elle' ? 'Elle' : 'Il'} rentrera avant midi.`;
      const clean = items.map((i) => i.replace(/^(du|des|de la) /, ''));
      return instance(thisDef(F9, 'plusieurs-informations'), level, seed, {
        stimulus: [speech(text)],
        answerType: 'sequence',
        pad: rng.shuffle([...clean, ...rng.sample(
          ['pain', 'lait', 'œufs', 'café', 'sucre', 'bananes', 'riz', 'tomates']
            .filter((w) => !clean.includes(w)), 3)]),
        correctAnswer: clean,
        explanation: `À acheter, dans l’ordre : ${clean.join(', ')}.`,
        meta: {},
      });
    }),
];

const F10 = 'numerique';
const family10 = [
  def(F10, 'addition', 'Addition mentale orale',
    'Additionne des nombres prononcés.',
    'Écoute les nombres et additionne-les mentalement.',
    (rng, level, seed) => {
      const count = seqLen(level, 2, 1, 5);
      const max = [20, 40, 80, 150, 300, 600][level - 1];
      const nums = Array.from({ length: count }, () => rng.int(3, max));
      const sum = nums.reduce((a, b) => a + b, 0);
      return instance(thisDef(F10, 'addition'), level, seed, {
        stimulus: [speech(nums.join(' plus '))],
        answerType: 'number', correctAnswer: sum,
        explanation: `${nums.join(' + ')} = ${sum}.`,
        meta: { nums },
      });
    }),
  def(F10, 'soustraction', 'Soustraction mentale orale',
    'Soustrais des nombres prononcés.',
    'Écoute le calcul et donne le résultat.',
    (rng, level, seed) => {
      const max = [50, 100, 200, 400, 800, 1500][level - 1];
      const a = rng.int(Math.floor(max / 2), max);
      const b = rng.int(3, a - 2);
      return instance(thisDef(F10, 'soustraction'), level, seed, {
        stimulus: [speech(`${a} moins ${b}`)],
        answerType: 'number', correctAnswer: a - b,
        explanation: `${a} - ${b} = ${a - b}.`,
        meta: { a, b },
      });
    }),
  def(F10, 'suite', 'Suite numérique à compléter',
    'Complète une suite de nombres entendue.',
    'Écoute la suite de nombres. Quel nombre vient ensuite ?',
    (rng, level, seed) => {
      const step = rng.pick([2, 3, 4, 5, 10, -2, -3]);
      const start = step > 0 ? rng.int(2, 40) : rng.int(40, 90);
      const n = seqLen(level, 4, 1, 7);
      const seq = Array.from({ length: n }, (_, i) => start + step * i);
      const next = start + step * n;
      return instance(thisDef(F10, 'suite'), level, seed, {
        stimulus: seq.map((x) => speech(String(x))),
        answerType: 'number', correctAnswer: next,
        explanation: `Suite : ${seq.join(', ')}… pas de ${step > 0 ? '+' : ''}${step}, ensuite ${next}.`,
        meta: { seq, step },
      });
    }),
  def(F10, 'nombre-manquant', 'Nombre manquant',
    'Un nombre manque dans une suite entendue.',
    'Écoute la suite : un nombre est remplacé par un silence. Lequel manque ?',
    (rng, level, seed) => {
      const step = rng.pick([2, 3, 5, 10]);
      const start = rng.int(3, 50);
      const n = seqLen(level, 5, 1, 8);
      const seq = Array.from({ length: n }, (_, i) => start + step * i);
      const missingIndex = rng.int(1, n - 2);
      const missing = seq[missingIndex];
      const stimulus = seq.map((x, i) => (i === missingIndex
        ? pause(900) : speech(String(x))));
      return instance(thisDef(F10, 'nombre-manquant'), level, seed, {
        stimulus, answerType: 'number', correctAnswer: missing,
        explanation: `Suite complète : ${seq.join(', ')}. Il manquait ${missing}.`,
        meta: { seq, missingIndex },
      });
    }),
  def(F10, 'comparaison', 'Comparer deux valeurs entendues',
    'Quel nombre entendu est le plus grand ?',
    'Écoute les deux nombres. Lequel est le plus grand ?',
    (rng, level, seed) => {
      const max = [100, 300, 800, 2000, 5000, 10000][level - 1];
      let a = rng.int(10, max);
      let b = rng.int(10, max);
      if (a === b) b += 7;
      const correct = a > b ? 'Le premier' : 'Le deuxième';
      return instance(thisDef(F10, 'comparaison'), level, seed, {
        stimulus: [speech(String(a)), pause(500), speech(String(b))],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} nombre était le plus grand (${Math.max(a, b)} contre ${Math.min(a, b)}).`,
        meta: { a, b },
      });
    }),
  def(F10, 'multi-etapes', 'Calcul mental à plusieurs étapes',
    'Enchaîne plusieurs opérations entendues.',
    'Écoute le calcul en plusieurs étapes et donne le résultat final.',
    (rng, level, seed) => {
      const a = rng.int(5, 40); const b = rng.int(3, 25); const c = rng.int(2, 20);
      const result = a + b - c;
      return instance(thisDef(F10, 'multi-etapes'), level, seed, {
        stimulus: [speech(`Pars de ${a}. Ajoute ${b}. Puis retire ${c}. Combien obtiens-tu ?`)],
        answerType: 'number', correctAnswer: result,
        explanation: `${a} + ${b} = ${a + b}, puis ${a + b} - ${c} = ${result}.`,
        meta: { a, b, c },
      });
    }),
  def(F10, 'resultat-incorrect', 'Résultat incorrect à repérer',
    'Le résultat annoncé est-il juste ?',
    'Écoute le calcul et le résultat annoncé. Le résultat est-il correct ?',
    (rng, level, seed) => {
      const a = rng.int(6, 90); const b = rng.int(4, 60);
      const trueResult = a + b;
      const correctAnnounced = rng.chance(0.5);
      const announced = correctAnnounced ? trueResult
        : trueResult + rng.pick([-10, -5, 5, 10, 1, -1]);
      const correct = correctAnnounced ? 'Correct' : 'Incorrect';
      return instance(thisDef(F10, 'resultat-incorrect'), level, seed, {
        stimulus: [speech(`${a} plus ${b} égale ${announced}.`)],
        choices: ['Correct', 'Incorrect'], correctAnswer: correct,
        explanation: `${a} + ${b} = ${trueResult}. Le résultat annoncé (${announced}) était ${correct.toLowerCase()}.`,
        meta: { a, b, announced },
      });
    }),
  def(F10, 'memoriser-manipuler', 'Mémoriser puis manipuler',
    'Retiens des nombres puis manipule-les.',
    'Écoute les nombres. Donne la différence entre le plus grand et le plus petit.',
    (rng, level, seed) => {
      const nums = rng.sample(Array.from({ length: 60 }, (_, i) => i + 3),
        seqLen(level, 3, 1, 6));
      const diff = Math.max(...nums) - Math.min(...nums);
      return instance(thisDef(F10, 'memoriser-manipuler'), level, seed, {
        stimulus: nums.map((n) => speech(String(n))),
        answerType: 'number', correctAnswer: diff,
        explanation: `Nombres : ${nums.join(', ')}. ${Math.max(...nums)} - ${Math.min(...nums)} = ${diff}.`,
        meta: { nums },
      });
    }),
  def(F10, 'classement', 'Classement de nombres entendus',
    'Classe des nombres entendus du plus grand au plus petit.',
    'Écoute les nombres, puis touche-les du plus grand au plus petit.',
    (rng, level, seed) => {
      const nums = rng.sample(Array.from({ length: 90 }, (_, i) => i + 5),
        seqLen(level, 3, 1, 7));
      const expected = [...nums].sort((a, b) => b - a);
      return instance(thisDef(F10, 'classement'), level, seed, {
        stimulus: nums.map((n) => speech(String(n))),
        answerType: 'sequence', pad: rng.shuffle(nums), correctAnswer: expected,
        explanation: `Entendus : ${nums.join(', ')}. Classés : ${expected.join(' > ')}.`,
        meta: { nums },
      });
    }),
  def(F10, 'probleme-oral', 'Petit problème oral',
    'Résous un petit problème présenté oralement (gourdes).',
    'Écoute le problème et donne la réponse en gourdes.',
    (rng, level, seed) => {
      const name = rng.pick(FIRST_NAMES);
      const price = rng.pick([50, 75, 100, 125, 150, 200, 250]);
      const count = rng.int(2, level >= 4 ? 9 : 6);
      const total = price * count;
      const text = `${name.name} achète ${count} mangues à ${price} gourdes chacune. Combien paie-${name.pronoun === 'elle' ? 't-elle' : 't-il'} en tout ?`;
      return instance(thisDef(F10, 'probleme-oral'), level, seed, {
        stimulus: [speech(text)],
        prompt: 'Combien paie-t-on en tout, en gourdes ?',
        answerType: 'number', correctAnswer: total,
        explanation: `${count} × ${price} gourdes = ${total} gourdes.`,
        meta: { price, count },
      });
    }),
];

const F11 = 'frequences';
const family11 = [
  def(F11, 'comparaison', 'Comparer deux fréquences',
    'Deux fréquences : laquelle est la plus aiguë ?',
    'Écoute les deux sons. Lequel est le plus aigu ?',
    (rng, level, seed) => {
      const base = rng.int(200, 1200);
      const higher = Math.round(base * freqRatio(level));
      const firstHigher = rng.chance(0.5);
      const freqs = firstHigher ? [higher, base] : [base, higher];
      const correct = firstHigher ? 'Le premier' : 'Le deuxième';
      return instance(thisDef(F11, 'comparaison'), level, seed, {
        stimulus: [tone(freqs[0], 650), pause(500), tone(freqs[1], 650)],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} son était le plus aigu (${Math.max(...freqs)} Hz).`,
        meta: { freqs },
      });
    }),
  def(F11, 'plus-aigu-trois', 'Le plus aigu des trois',
    'Parmi trois sons, trouve le plus aigu.',
    'Écoute les trois sons. Lequel est le plus aigu ?',
    (rng, level, seed) => {
      const base = rng.int(250, 700);
      const ratio = freqRatio(level);
      const freqs = rng.shuffle([base, Math.round(base * ratio),
        Math.round(base * ratio * ratio)]);
      const correctIndex = freqs.indexOf(Math.max(...freqs));
      const correct = ['Le premier', 'Le deuxième', 'Le troisième'][correctIndex];
      const stimulus = [];
      freqs.forEach((f, i) => {
        if (i > 0) stimulus.push(pause(500));
        stimulus.push(tone(f, 600));
      });
      return instance(thisDef(F11, 'plus-aigu-trois'), level, seed, {
        stimulus,
        choices: ['Le premier', 'Le deuxième', 'Le troisième'],
        correctAnswer: correct,
        explanation: `${correct} son était le plus aigu (${Math.max(...freqs)} Hz).`,
        meta: { freqs },
      });
    }),
  def(F11, 'plus-grave-trois', 'Le plus grave des trois',
    'Parmi trois sons, trouve le plus grave.',
    'Écoute les trois sons. Lequel est le plus grave ?',
    (rng, level, seed) => {
      const base = rng.int(250, 700);
      const ratio = freqRatio(level);
      const freqs = rng.shuffle([base, Math.round(base * ratio),
        Math.round(base * ratio * ratio)]);
      const correctIndex = freqs.indexOf(Math.min(...freqs));
      const correct = ['Le premier', 'Le deuxième', 'Le troisième'][correctIndex];
      const stimulus = [];
      freqs.forEach((f, i) => {
        if (i > 0) stimulus.push(pause(500));
        stimulus.push(tone(f, 600));
      });
      return instance(thisDef(F11, 'plus-grave-trois'), level, seed, {
        stimulus,
        choices: ['Le premier', 'Le deuxième', 'Le troisième'],
        correctAnswer: correct,
        explanation: `${correct} son était le plus grave (${Math.min(...freqs)} Hz).`,
        meta: { freqs },
      });
    }),
  def(F11, 'progression-ascendante', 'Progression ascendante',
    'La suite monte-t-elle régulièrement ?',
    'Écoute la suite de sons. Monte-t-elle, descend-elle, ou reste-t-elle pareille ?',
    (rng, level, seed) => {
      const direction = rng.pick(['Elle monte', 'Elle descend', 'Elle reste pareille']);
      const n = seqLen(level, 4, 1, 7);
      const base = rng.int(300, 600);
      const ratio = Math.max(1.06, freqRatio(level) - 0.04);
      const freqs = Array.from({ length: n }, (_, i) => {
        if (direction === 'Elle monte') return Math.round(base * (ratio ** i));
        if (direction === 'Elle descend') return Math.round(base * (ratio ** (n - 1 - i)));
        return base;
      });
      return instance(thisDef(F11, 'progression-ascendante'), level, seed, {
        stimulus: freqs.map((f) => tone(f, 480, { gapAfterMs: 240 })),
        choices: ['Elle monte', 'Elle descend', 'Elle reste pareille'],
        correctAnswer: direction,
        explanation: `La suite ${direction === 'Elle monte' ? 'montait'
          : direction === 'Elle descend' ? 'descendait' : 'restait à la même hauteur'}.`,
        meta: { freqs },
      });
    }),
  def(F11, 'progression-descendante', 'Progression descendante à compléter',
    'Complète une descente de fréquences.',
    'Écoute les sons qui descendent. Le son suivant sera-t-il plus grave ou plus aigu que le dernier ?',
    (rng, level, seed) => {
      const descending = rng.chance(0.75);
      const n = seqLen(level, 4, 1, 7);
      const base = rng.int(500, 900);
      const ratio = Math.max(1.08, freqRatio(level));
      const freqs = Array.from({ length: n }, (_, i) => (descending
        ? Math.round(base / (ratio ** i))
        : Math.round((base / (ratio ** (n - 1))) * (ratio ** i))));
      const correct = descending ? 'Plus grave' : 'Plus aigu';
      return instance(thisDef(F11, 'progression-descendante'), level, seed, {
        stimulus: freqs.map((f) => tone(f, 480, { gapAfterMs: 240 })),
        choices: ['Plus grave', 'Plus aigu'], correctAnswer: correct,
        explanation: `La progression ${descending ? 'descendait' : 'montait'} : ensuite, ${correct.toLowerCase()}.`,
        meta: { freqs, descending },
      });
    }),
  def(F11, 'frequence-differente', 'Fréquence différente',
    'Un son n’a pas la même fréquence que les autres.',
    'Écoute les sons. Lequel a une fréquence différente des autres ?',
    (rng, level, seed) => {
      const n = seqLen(level, 4, 1, 7);
      const base = rng.int(300, 800);
      const odd = Math.round(base * freqRatio(level));
      const oddIndex = rng.int(0, n - 1);
      const freqs = Array.from({ length: n }, (_, i) => (i === oddIndex ? odd : base));
      const correct = `Son ${oddIndex + 1}`;
      const stimulus = [];
      freqs.forEach((f, i) => {
        if (i > 0) stimulus.push(pause(420));
        stimulus.push(tone(f, 520));
      });
      return instance(thisDef(F11, 'frequence-differente'), level, seed, {
        stimulus,
        choices: choicesFrom(rng, correct,
          rng.shuffle(freqs.map((_, i) => `Son ${i + 1}`)
            .filter((s) => s !== correct))),
        correctAnswer: correct,
        explanation: `Le son ${oddIndex + 1} était plus aigu (${odd} Hz contre ${base} Hz).`,
        meta: { freqs, oddIndex },
      });
    }),
  def(F11, 'memoriser-hauteur', 'Mémoriser une hauteur',
    'Retiens une hauteur puis reconnais-la.',
    'Écoute le son modèle, puis les trois propositions. Laquelle a la même hauteur que le modèle ?',
    (rng, level, seed) => {
      const base = rng.int(300, 900);
      const ratio = freqRatio(level);
      const options = rng.shuffle([base, Math.round(base * ratio),
        Math.round(base / ratio)]);
      const correctIndex = options.indexOf(base);
      const correct = ['Proposition 1', 'Proposition 2', 'Proposition 3'][correctIndex];
      const stimulus = [tone(base, 700), pause(900)];
      options.forEach((f, i) => {
        if (i > 0) stimulus.push(pause(650));
        stimulus.push(tone(f, 650));
      });
      return instance(thisDef(F11, 'memoriser-hauteur'), level, seed, {
        stimulus,
        choices: ['Proposition 1', 'Proposition 2', 'Proposition 3'],
        correctAnswer: correct,
        explanation: `${correct} avait la même hauteur que le modèle (${base} Hz).`,
        meta: { base, options },
      });
    }),
  def(F11, 'comparer-trois', 'Classer trois fréquences',
    'Classe trois sons du plus grave au plus aigu.',
    'Écoute les trois sons, puis touche leurs positions du plus grave au plus aigu.',
    (rng, level, seed) => {
      const base = rng.int(240, 650);
      const ratio = Math.max(1.12, freqRatio(level));
      const freqs = rng.shuffle([base, Math.round(base * ratio),
        Math.round(base * ratio * ratio)]);
      const order = freqs.map((f, i) => ({ f, label: `Son ${i + 1}` }))
        .sort((a, b) => a.f - b.f).map((x) => x.label);
      const stimulus = [];
      freqs.forEach((f, i) => {
        if (i > 0) stimulus.push(pause(500));
        stimulus.push(tone(f, 600));
      });
      return instance(thisDef(F11, 'comparer-trois'), level, seed, {
        stimulus, answerType: 'sequence',
        pad: ['Son 1', 'Son 2', 'Son 3'], correctAnswer: order,
        explanation: `Du plus grave au plus aigu : ${order.join(', ')}.`,
        meta: { freqs },
      });
    }),
  def(F11, 'intrus', 'Son intrus',
    'Un son intrus dans une suite régulière de hauteurs.',
    'Écoute la suite qui monte régulièrement. À quelle position se trouve le son intrus ?',
    (rng, level, seed) => {
      const n = seqLen(level, 5, 1, 8);
      const base = rng.int(280, 500);
      const ratio = 1.18;
      const freqs = Array.from({ length: n },
        (_, i) => Math.round(base * (ratio ** i)));
      const oddIndex = rng.int(1, n - 2);
      freqs[oddIndex] = Math.round(freqs[oddIndex] * 0.72);
      const correct = `Position ${oddIndex + 1}`;
      return instance(thisDef(F11, 'intrus'), level, seed, {
        stimulus: freqs.map((f) => tone(f, 500, { gapAfterMs: 260 })),
        choices: choicesFrom(rng, correct,
          rng.shuffle(freqs.map((_, i) => `Position ${i + 1}`)
            .filter((p) => p !== correct))),
        correctAnswer: correct,
        explanation: `Le son intrus, trop grave, était à la position ${oddIndex + 1}.`,
        meta: { freqs, oddIndex },
      });
    }),
  def(F11, 'reconstruction-hauteurs', 'Reconstruire une séquence de hauteurs',
    'Restitue l’ordre des hauteurs entendues.',
    'Écoute les sons, puis touche « Grave », « Moyen » ou « Aigu » dans le même ordre.',
    (rng, level, seed) => {
      const levels = [
        { label: 'Grave', freq: 240 }, { label: 'Moyen', freq: 520 },
        { label: 'Aigu', freq: 1040 },
      ];
      const n = seqLen(level, 4, 1, 8);
      const seq = Array.from({ length: n }, () => rng.pick(levels));
      return instance(thisDef(F11, 'reconstruction-hauteurs'), level, seed, {
        stimulus: seq.map((s) => tone(s.freq, 440,
          { visualLabel: `♪ ${s.label.toLowerCase()}` })),
        answerType: 'sequence', pad: ['Grave', 'Moyen', 'Aigu'],
        correctAnswer: seq.map((s) => s.label),
        explanation: `Ordre entendu : ${seq.map((s) => s.label).join(' - ')}.`,
        meta: { sequenceLength: n },
      });
    }),
];

const F12 = 'memoire-differee';
/* Exercices différés : learnStimulus (phase A) puis rappel (phase B)
   après des exercices intermédiaires insérés par le constructeur de
   session. Le délai réel est enregistré par l'interface. */
const deferred = (slug, name, description, instruction, generate) =>
  def(F12, slug, name, description, instruction, generate, { durationSec: 90 });
const family12 = [
  deferred('mots-rappel-libre', 'Rappel libre de mots',
    'Mémorise des mots, puis rappelle-les après d’autres exercices.',
    'Phase d’apprentissage : écoute et mémorise ces mots. On te les demandera plus tard.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 7));
      return instance(thisDef(F12, 'mots-rappel-libre'), level, seed, {
        learnStimulus: words.map((w) => speech(w)),
        stimulus: [speech('Rappelle les mots mémorisés tout à l’heure.')],
        prompt: 'Quels mots avais-tu mémorisés ? Touche-les tous, puis valide.',
        answerType: 'multi',
        pad: rng.shuffle([...words, ...rng.sample(
          ALL_WORDS.filter((w) => !words.includes(w)), 5)]),
        correctAnswer: [...words].sort(),
        explanation: `Les mots à retenir étaient : ${words.join(', ')}.`,
        meta: { deferred: true, items: words },
      });
    }),
  deferred('chiffres-rappel', 'Rappel de chiffres différé',
    'Mémorise des chiffres, rappelle-les après un délai.',
    'Phase d’apprentissage : écoute et mémorise ces chiffres.',
    (rng, level, seed) => {
      const seq = rng.digits(seqLen(level, 3, 1, 7));
      return instance(thisDef(F12, 'chiffres-rappel'), level, seed, {
        learnStimulus: seq.map((d) => speech(String(d))),
        stimulus: [speech('Restitue les chiffres mémorisés, dans l’ordre.')],
        prompt: 'Restitue les chiffres mémorisés, dans l’ordre.',
        answerType: 'sequence', pad: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
        correctAnswer: seq,
        explanation: `Les chiffres étaient : ${seq.join(' - ')}.`,
        meta: { deferred: true, items: seq },
      });
    }),
  deferred('reconnaissance-mots', 'Reconnaissance après délai',
    'Reconnais les mots appris parmi des propositions.',
    'Phase d’apprentissage : écoute et mémorise ces mots.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 6));
      const target = rng.pick(words);
      const distractors = rng.sample(
        ALL_WORDS.filter((w) => !words.includes(w)), 3);
      return instance(thisDef(F12, 'reconnaissance-mots'), level, seed, {
        learnStimulus: words.map((w) => speech(w)),
        stimulus: [speech('Parmi ces mots, lequel faisait partie de la liste mémorisée ?')],
        prompt: 'Lequel de ces mots faisait partie de la liste mémorisée ?',
        choices: choicesFrom(rng, target, distractors),
        correctAnswer: target,
        explanation: `La liste était : ${words.join(', ')}. « ${target} » en faisait partie.`,
        meta: { deferred: true, items: words },
      });
    }),
  deferred('ordre-initial', 'Ordre initial après délai',
    'Retrouve l’ordre initial d’une série apprise.',
    'Phase d’apprentissage : écoute et mémorise l’ordre de ces mots.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 6));
      return instance(thisDef(F12, 'ordre-initial'), level, seed, {
        learnStimulus: words.map((w) => speech(w)),
        stimulus: [speech('Restitue les mots dans leur ordre initial.')],
        prompt: 'Restitue les mots mémorisés dans leur ordre initial.',
        answerType: 'sequence', pad: rng.shuffle(words),
        correctAnswer: words,
        explanation: `L’ordre initial : ${words.join(', ')}.`,
        meta: { deferred: true, items: words },
      });
    }),
  deferred('motifs-sonores', 'Rappel de motifs sonores',
    'Mémorise un motif de sons, reconnais-le plus tard.',
    'Phase d’apprentissage : écoute et mémorise ce motif de sons.',
    (rng, level, seed) => {
      const n = seqLen(level, 3, 1, 6);
      const motif = Array.from({ length: n },
        () => rng.pick(['Grave', 'Moyen', 'Aigu']));
      const variants = [motif];
      while (variants.length < 3) {
        const v = [...motif];
        const i = rng.int(0, n - 1);
        v[i] = v[i] === 'Grave' ? 'Aigu' : 'Grave';
        if (!variants.some((x) => JSON.stringify(x) === JSON.stringify(v))) {
          variants.push(v);
        }
      }
      const order = rng.shuffle(variants);
      const correct = ['Motif 1', 'Motif 2', 'Motif 3'][order.indexOf(motif)];
      const stimulus = [speech('Écoute les trois motifs. Lequel avais-tu mémorisé ?')];
      order.forEach((v) => {
        stimulus.push(pause(700));
        v.forEach((label) => stimulus.push(pitchStep(label)));
      });
      return instance(thisDef(F12, 'motifs-sonores'), level, seed, {
        learnStimulus: motif.map(pitchStep),
        stimulus,
        prompt: 'Lequel de ces motifs avais-tu mémorisé ?',
        choices: ['Motif 1', 'Motif 2', 'Motif 3'],
        correctAnswer: correct,
        explanation: `Le motif appris : ${motif.join(' - ')} (${correct.toLowerCase()}).`,
        meta: { deferred: true, items: motif },
      });
    }),
  deferred('sequence-musicale', 'Rappel de séquence musicale',
    'Mémorise une mélodie, restitue-la après un délai.',
    'Phase d’apprentissage : écoute et mémorise cette mélodie.',
    (rng, level, seed) => {
      const seq = Array.from({ length: seqLen(level, 3, 1, 6) },
        () => rng.pick(NOTE_NAMES));
      return instance(thisDef(F12, 'sequence-musicale'), level, seed, {
        learnStimulus: seq.map((name) => tone(NOTE_FREQS[name], 520,
          { visualLabel: `♪ ${name}` })),
        stimulus: [speech('Restitue la mélodie mémorisée.')],
        prompt: 'Restitue les notes de la mélodie mémorisée, dans l’ordre.',
        answerType: 'sequence', pad: NOTE_NAMES, correctAnswer: seq,
        explanation: `La mélodie était : ${seq.join(' - ')}.`,
        meta: { deferred: true, items: seq },
      });
    }),
  deferred('elements-oublies', 'Éléments oubliés',
    'Quels éléments appris manquent dans la nouvelle liste ?',
    'Phase d’apprentissage : écoute et mémorise ces mots.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 4, 1, 7));
      const forgotten = rng.sample(words, level >= 4 ? 2 : 1);
      const remaining = words.filter((w) => !forgotten.includes(w));
      return instance(thisDef(F12, 'elements-oublies'), level, seed, {
        learnStimulus: words.map((w) => speech(w)),
        stimulus: [speech('Voici une partie de la liste. Quels mots manquent ?'),
          ...remaining.map((w) => speech(w))],
        prompt: 'Quels mots de la liste initiale manquent ici ? Touche-les, puis valide.',
        answerType: 'multi',
        pad: rng.shuffle([...forgotten, ...rng.sample(remaining, 3)]),
        correctAnswer: [...forgotten].sort(),
        explanation: `Liste initiale : ${words.join(', ')}. Manquaient : ${forgotten.join(', ')}.`,
        meta: { deferred: true, items: words },
      });
    }),
  deferred('delai-court', 'Rappel après délai court',
    'Rappel après un seul exercice intermédiaire.',
    'Phase d’apprentissage : écoute et mémorise ces syllabes.',
    (rng, level, seed) => {
      const seq = rng.sample(SYLLABLES, seqLen(level, 3, 1, 6));
      return instance(thisDef(F12, 'delai-court'), level, seed, {
        learnStimulus: seq.map((s) => speech(s)),
        stimulus: [speech('Restitue les syllabes mémorisées.')],
        prompt: 'Restitue les syllabes mémorisées, dans l’ordre.',
        answerType: 'sequence', pad: SYLLABLES, correctAnswer: seq,
        explanation: `Les syllabes étaient : ${seq.join(' - ')}.`,
        meta: { deferred: true, items: seq, fillers: 1 },
      });
    }),
  deferred('delai-long', 'Rappel après délai plus long',
    'Rappel après plusieurs exercices intermédiaires.',
    'Phase d’apprentissage : écoute et mémorise ces mots et ces chiffres mélangés.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 2, 1, 4));
      const digits = rng.digits(seqLen(level, 2, 1, 4));
      const items = rng.shuffle([...words, ...digits.map(String)]);
      return instance(thisDef(F12, 'delai-long'), level, seed, {
        learnStimulus: items.map((x) => speech(x)),
        stimulus: [speech('Restitue tout ce que tu avais mémorisé.')],
        prompt: 'Touche tous les éléments mémorisés (mots et chiffres), puis valide.',
        answerType: 'multi',
        pad: rng.shuffle([...items, ...rng.sample(
          ALL_WORDS.filter((w) => !words.includes(w)), 4)]),
        correctAnswer: [...items].sort(),
        explanation: `Éléments appris : ${items.join(', ')}.`,
        meta: { deferred: true, items, fillers: 3 },
      });
    }),
  deferred('histoire-differee', 'Histoire rappelée après délai',
    'Écoute une histoire, réponds plus tard.',
    'Phase d’apprentissage : écoute bien cette histoire, on te posera une question plus tard.',
    (rng, level, seed) => {
      const story = rng.pick(STORIES);
      const [question, correct, distractors] = rng.pick(story.questions);
      return instance(thisDef(F12, 'histoire-differee'), level, seed, {
        learnStimulus: [speech(story.text, { rate: 0.9 })],
        stimulus: [speech(question)],
        prompt: question,
        choices: choicesFrom(rng, correct, distractors),
        correctAnswer: correct,
        explanation: `L’histoire disait : « ${story.text} »`,
        meta: { deferred: true, items: [story.text] },
      });
    }),
];

const F13 = 'spatial';
const POSITIONS = [
  { label: 'Gauche', pan: -1 }, { label: 'Centre', pan: 0 },
  { label: 'Droite', pan: 1 },
];
const panStep = (label, freq = 660) => {
  const pos = POSITIONS.find((p) => p.label === label);
  return tone(freq, 520, { pan: pos.pan, visualLabel: `♪ ${label.toLowerCase()}` });
};
const spatialDef = (slug, name, description, instruction, generate) =>
  def(F13, slug, name, description, instruction, generate, { durationSec: 50 });
const family13 = [
  spatialDef('gauche-droite', 'Gauche ou droite ?',
    'Le son vient-il de gauche ou de droite ? (écouteurs requis)',
    'Avec des écouteurs, écoute le son. Vient-il de gauche ou de droite ?',
    (rng, level, seed) => {
      const side = rng.pick(['Gauche', 'Droite']);
      return instance(thisDef(F13, 'gauche-droite'), level, seed, {
        stimulus: [panStep(side)],
        choices: ['Gauche', 'Droite'], correctAnswer: side,
        explanation: `Le son venait de ${side.toLowerCase()}.`,
        meta: { needsHeadphones: true },
      });
    }),
  spatialDef('trois-positions', 'Gauche, centre ou droite ?',
    'Localise un son parmi trois positions.',
    'Avec des écouteurs, écoute le son. Gauche, centre ou droite ?',
    (rng, level, seed) => {
      const pos = rng.pick(POSITIONS).label;
      return instance(thisDef(F13, 'trois-positions'), level, seed, {
        stimulus: [panStep(pos)],
        choices: ['Gauche', 'Centre', 'Droite'], correctAnswer: pos,
        explanation: `Le son venait du ${pos === 'Centre' ? 'centre' : pos.toLowerCase()}.`,
        meta: { needsHeadphones: true },
      });
    }),
  spatialDef('changement-position', 'Changement de position',
    'Le son a-t-il changé de côté ?',
    'Avec des écouteurs, écoute les deux sons. Le deuxième vient-il du même côté que le premier ?',
    (rng, level, seed) => {
      const first = rng.pick(POSITIONS).label;
      const same = rng.chance(0.5);
      const second = same ? first
        : rng.pick(POSITIONS.filter((p) => p.label !== first)).label;
      const correct = same ? 'Même côté' : 'Côté différent';
      return instance(thisDef(F13, 'changement-position'), level, seed, {
        stimulus: [panStep(first), pause(600), panStep(second)],
        choices: ['Même côté', 'Côté différent'], correctAnswer: correct,
        explanation: `Premier son : ${first.toLowerCase()}, deuxième : ${second.toLowerCase()}.`,
        meta: { needsHeadphones: true },
      });
    }),
  spatialDef('alternance', 'Alternance gauche-droite',
    'Reconnais une alternance de positions.',
    'Avec des écouteurs, écoute la suite. Les sons alternent-ils gauche-droite régulièrement ?',
    (rng, level, seed) => {
      const n = seqLen(level, 5, 1, 9);
      const regular = rng.chance(0.5);
      const seq = Array.from({ length: n },
        (_, i) => (i % 2 === 0 ? 'Gauche' : 'Droite'));
      if (!regular) seq[rng.int(2, n - 1)] = seq[1] === 'Gauche' ? 'Gauche' : 'Droite';
      const isRegular = seq.every((s, i) => i === 0 || s !== seq[i - 1]);
      const correct = isRegular ? 'Oui, alternance régulière' : 'Non, il y a une rupture';
      return instance(thisDef(F13, 'alternance'), level, seed, {
        stimulus: seq.map((s) => panStep(s)),
        choices: ['Oui, alternance régulière', 'Non, il y a une rupture'],
        correctAnswer: correct,
        explanation: `Suite des positions : ${seq.join(' - ')}.`,
        meta: { needsHeadphones: true, sequence: seq },
      });
    }),
  spatialDef('deplacement', 'Déplacement d’un son',
    'Dans quel sens le son se déplace-t-il ?',
    'Avec des écouteurs, écoute le son qui se déplace. Va-t-il de gauche à droite ou de droite à gauche ?',
    (rng, level, seed) => {
      const leftToRight = rng.chance(0.5);
      const pans = leftToRight ? [-1, -0.5, 0, 0.5, 1] : [1, 0.5, 0, -0.5, -1];
      const correct = leftToRight ? 'De gauche à droite' : 'De droite à gauche';
      return instance(thisDef(F13, 'deplacement'), level, seed, {
        stimulus: pans.map((pan) => tone(660, 420,
          { pan, gapAfterMs: 160, visualLabel: '♪ déplacement' })),
        choices: ['De gauche à droite', 'De droite à gauche'],
        correctAnswer: correct,
        explanation: `Le son se déplaçait ${correct.toLowerCase()}.`,
        meta: { needsHeadphones: true },
      });
    }),
  spatialDef('sequence-positions', 'Séquence de positions',
    'Reconstruis une séquence de positions sonores.',
    'Avec des écouteurs, écoute les sons, puis touche leurs positions dans l’ordre.',
    (rng, level, seed) => {
      const n = seqLen(level, 3, 1, 7);
      const seq = Array.from({ length: n }, () => rng.pick(POSITIONS).label);
      return instance(thisDef(F13, 'sequence-positions'), level, seed, {
        stimulus: seq.map((s) => panStep(s)),
        answerType: 'sequence', pad: ['Gauche', 'Centre', 'Droite'],
        correctAnswer: seq,
        explanation: `Positions entendues : ${seq.join(' - ')}.`,
        meta: { needsHeadphones: true, sequenceLength: n },
      });
    }),
  spatialDef('deux-directions', 'Deux sons, deux directions',
    'Deux sons de directions différentes à identifier.',
    'Avec des écouteurs, écoute les deux sons. D’où vient le premier, puis le deuxième ?',
    (rng, level, seed) => {
      const [a, b] = rng.sample(POSITIONS, 2).map((p) => p.label);
      return instance(thisDef(F13, 'deux-directions'), level, seed, {
        stimulus: [panStep(a, 520), pause(600), panStep(b, 780)],
        answerType: 'sequence', pad: ['Gauche', 'Centre', 'Droite'],
        correctAnswer: [a, b],
        explanation: `Premier son : ${a.toLowerCase()}, deuxième : ${b.toLowerCase()}.`,
        meta: { needsHeadphones: true },
      });
    }),
  spatialDef('comparer-positions', 'Comparer des positions',
    'Quel son est le plus à gauche ?',
    'Avec des écouteurs, écoute les deux sons. Lequel est le plus à gauche ?',
    (rng, level, seed) => {
      const pans = rng.sample([-1, -0.5, 0, 0.5, 1], 2);
      const correct = pans[0] < pans[1] ? 'Le premier' : 'Le deuxième';
      return instance(thisDef(F13, 'comparer-positions'), level, seed, {
        stimulus: [tone(660, 520, { pan: pans[0], visualLabel: '♪ position' }),
          pause(550), tone(660, 520, { pan: pans[1], visualLabel: '♪ position' })],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} son était le plus à gauche.`,
        meta: { needsHeadphones: true, pans },
      });
    }),
  spatialDef('source-mobile', 'Source sonore mobile',
    'Suis une source qui bouge et dis où elle s’arrête.',
    'Avec des écouteurs, suis le son qui bouge. Où s’arrête-t-il : gauche, centre ou droite ?',
    (rng, level, seed) => {
      const end = rng.pick(POSITIONS);
      const startPan = end.pan === 1 ? -1 : 1;
      const pans = [startPan, startPan / 2, 0, end.pan / 2, end.pan];
      return instance(thisDef(F13, 'source-mobile'), level, seed, {
        stimulus: pans.map((pan) => tone(590, 400,
          { pan, gapAfterMs: 150, visualLabel: '♪ source mobile' })),
        choices: ['Gauche', 'Centre', 'Droite'], correctAnswer: end.label,
        explanation: `La source s’est arrêtée ${end.label === 'Centre' ? 'au centre' : `à ${end.label.toLowerCase()}`}.`,
        meta: { needsHeadphones: true },
      });
    }),
  spatialDef('parcours', 'Reconstituer un parcours sonore',
    'Reconstitue le parcours d’un son qui se déplace.',
    'Avec des écouteurs, écoute le parcours du son, puis touche ses positions dans l’ordre.',
    (rng, level, seed) => {
      const n = seqLen(level, 4, 1, 8);
      const seq = [];
      let current = rng.pick(POSITIONS).label;
      for (let i = 0; i < n; i += 1) {
        seq.push(current);
        const others = POSITIONS.filter((p) => p.label !== current);
        current = rng.pick(others).label;
      }
      return instance(thisDef(F13, 'parcours'), level, seed, {
        stimulus: seq.map((s) => panStep(s, 590)),
        answerType: 'sequence', pad: ['Gauche', 'Centre', 'Droite'],
        correctAnswer: seq,
        explanation: `Parcours entendu : ${seq.join(' → ')}.`,
        meta: { needsHeadphones: true, sequenceLength: n },
      });
    }),
];

const F14 = 'double-tache-auditive';
const dualDef = (slug, name, description, instruction, generate) =>
  def(F14, slug, name, description, instruction, generate,
    { durationSec: 75, maxScore: 2 });
const family14 = [
  dualDef('chiffres-et-sons', 'Mémoriser des chiffres pendant des sons',
    'Retiens des chiffres tout en comptant des sons.',
    'Écoute : des chiffres et des sons mélangés. Retiens les chiffres et compte les sons aigus.',
    (rng, level, seed) => {
      const digits = rng.digits(seqLen(level, 3, 1, 6));
      const highCount = rng.int(2, 5);
      const stimulus = [];
      digits.forEach((d, i) => {
        stimulus.push(speech(String(d)));
        if (i < highCount) stimulus.push(tone(1250, 220,
          { gapAfterMs: 240, visualLabel: '♪ aigu' }));
        if (rng.chance(0.6)) stimulus.push(tone(280, 220,
          { gapAfterMs: 240, visualLabel: '♪ grave' }));
      });
      while (stimulus.filter((s) => s.visualLabel === '♪ aigu').length < highCount) {
        stimulus.push(tone(1250, 220, { gapAfterMs: 240, visualLabel: '♪ aigu' }));
      }
      return instance(thisDef(F14, 'chiffres-et-sons'), level, seed, {
        stimulus, answerType: 'dual',
        meta: {
          subtasks: [
            { label: 'Restitue les chiffres entendus, dans l’ordre (séparés par des espaces).', answerType: 'text' },
            { label: 'Combien de sons aigus as-tu entendus ?', answerType: 'number' },
          ],
        },
        correctAnswer: [digits.join(' '), highCount],
        acceptedAnswers: [[digits.join(' '), digits.join(''), digits.join('-')], null],
        explanation: `Chiffres : ${digits.join(' - ')}. Sons aigus : ${highCount}. `
          + 'Les deux tâches sont mesurées séparément.',
      });
    }),
  dualDef('compter-et-mots', 'Compter des sons en mémorisant des mots',
    'Deux tâches en parallèle, mesurées séparément.',
    'Écoute : des mots et des bips mélangés. Retiens les mots et compte les bips.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 3, 1, 6));
      let beeps = 0;
      const stimulus = [];
      words.forEach((w) => {
        stimulus.push(speech(w));
        const n = rng.int(0, 2);
        for (let i = 0; i < n; i += 1) {
          stimulus.push(tone(1046, 180, { gapAfterMs: 200, visualLabel: 'bip' }));
          beeps += 1;
        }
      });
      if (beeps === 0) {
        stimulus.push(tone(1046, 180, { gapAfterMs: 200, visualLabel: 'bip' }));
        beeps = 1;
      }
      return instance(thisDef(F14, 'compter-et-mots'), level, seed, {
        stimulus, answerType: 'dual',
        meta: {
          subtasks: [
            { label: 'Quels mots as-tu entendus ? (séparés par des virgules)', answerType: 'text' },
            { label: 'Combien de bips as-tu entendus ?', answerType: 'number' },
          ],
        },
        correctAnswer: [words.join(', '), beeps],
        acceptedAnswers: [[words.join(', '), words.join(' '), words.join(',')], null],
        explanation: `Mots : ${words.join(', ')}. Bips : ${beeps}.`,
      });
    }),
  dualDef('cible-et-calcul', 'Son cible et calcul',
    'Détecte une cible tout en calculant.',
    'Écoute le calcul, puis la suite de sons. Donne le résultat et le nombre de sons cibles très aigus.',
    (rng, level, seed) => {
      const a = rng.int(7, 60); const b = rng.int(4, 40);
      const n = seqLen(level, 8, 1, 14);
      let targets = 0;
      const sounds = Array.from({ length: n }, () => {
        const isTarget = rng.chance(0.3);
        if (isTarget) targets += 1;
        return tone(isTarget ? 1500 : rng.pick([330, 470]), 280,
          { gapAfterMs: 300, visualLabel: isTarget ? '♪ cible' : '♪ son' });
      });
      if (targets === 0) {
        sounds[2] = tone(1500, 280, { gapAfterMs: 300, visualLabel: '♪ cible' });
        targets = 1;
      }
      return instance(thisDef(F14, 'cible-et-calcul'), level, seed, {
        stimulus: [speech(`Calcule : ${a} plus ${b}. Garde le résultat en tête.`),
          pause(600), ...sounds],
        answerType: 'dual',
        meta: {
          subtasks: [
            { label: `Combien font ${a} + ${b} ?`, answerType: 'number' },
            { label: 'Combien de sons cibles très aigus ?', answerType: 'number' },
          ],
        },
        correctAnswer: [a + b, targets],
        explanation: `${a} + ${b} = ${a + b}. Sons cibles : ${targets}.`,
      });
    }),
  dualDef('sequence-et-reconnaissance', 'Séquence et reconnaissance',
    'Retiens une séquence pendant une tâche de reconnaissance.',
    'Écoute les chiffres, puis le son synthétisé. Restitue les chiffres et identifie le son.',
    (rng, level, seed) => {
      const digits = rng.digits(seqLen(level, 3, 1, 6));
      const sound = rng.pick(SYNTH_SOUNDS);
      return instance(thisDef(F14, 'sequence-et-reconnaissance'), level, seed, {
        stimulus: [...digits.map((d) => speech(String(d))), pause(500),
          synth(sound.kind)],
        answerType: 'dual',
        meta: {
          subtasks: [
            { label: 'Restitue les chiffres, dans l’ordre (séparés par des espaces).', answerType: 'text' },
            { label: 'Quel son synthétisé as-tu entendu ?', answerType: 'choice',
              choices: choicesFrom(rng, sound.label,
                rng.sample(SYNTH_SOUNDS.filter((s) => s.kind !== sound.kind), 5)
                  .map((s) => s.label)) },
          ],
        },
        correctAnswer: [digits.join(' '), sound.label],
        acceptedAnswers: [[digits.join(' '), digits.join(''), digits.join('-')], null],
        explanation: `Chiffres : ${digits.join(' - ')}. Son : ${sound.label.toLowerCase()}.`,
      });
    }),
  dualDef('phrase-et-signal', 'Phrase et signal sonore',
    'Comprends une phrase tout en surveillant un signal.',
    'Écoute la phrase : un signal sonore peut retentir pendant. Réponds à la question et dis si le signal a retenti.',
    (rng, level, seed) => {
      const story = rng.pick(STORIES);
      const [question, correct, distractors] = rng.pick(story.questions);
      const signal = rng.chance(0.5);
      const stimulus = [speech(story.text, { rate: 0.9 })];
      if (signal) stimulus.push(synth('cloche'));
      stimulus.push(speech(question));
      return instance(thisDef(F14, 'phrase-et-signal'), level, seed, {
        stimulus, answerType: 'dual',
        meta: {
          subtasks: [
            { label: question, answerType: 'choice',
              choices: choicesFrom(rng, correct, distractors) },
            { label: 'La cloche a-t-elle sonné ?', answerType: 'choice',
              choices: ['Oui', 'Non'] },
          ],
        },
        correctAnswer: [correct, signal ? 'Oui' : 'Non'],
        explanation: `Réponse : ${correct}. Cloche : ${signal ? 'oui' : 'non'}.`,
      });
    }),
  dualDef('deux-categories', 'Deux catégories de stimuli',
    'Suis deux catégories en même temps.',
    'Écoute les mots. Compte les animaux et les fruits séparément.',
    (rng, level, seed) => {
      const animals = rng.sample(WORD_CATEGORIES.animaux, rng.int(2, 4));
      const fruits = rng.sample(WORD_CATEGORIES.fruits, rng.int(2, 4));
      const others = rng.sample(WORD_CATEGORIES.maison, rng.int(1, 3));
      const seq = rng.shuffle([...animals, ...fruits, ...others]);
      return instance(thisDef(F14, 'deux-categories'), level, seed, {
        stimulus: seq.map((w) => speech(w)),
        answerType: 'dual',
        meta: {
          subtasks: [
            { label: 'Combien d’animaux ?', answerType: 'number' },
            { label: 'Combien de fruits ?', answerType: 'number' },
          ],
        },
        correctAnswer: [animals.length, fruits.length],
        explanation: `Suite : ${seq.join(', ')}. Animaux : ${animals.length}, fruits : ${fruits.length}.`,
      });
    }),
  dualDef('deux-flux', 'Deux flux sonores',
    'Informations pertinentes dans deux flux.',
    'Écoute : des mots et des notes mélangés. Retiens les mots et compte les notes.',
    (rng, level, seed) => {
      const words = rng.sample(ALL_WORDS, seqLen(level, 2, 1, 5));
      const notes = Array.from({ length: rng.int(3, 7) },
        () => rng.pick(NOTE_NAMES));
      const stimulus = [];
      const maxLen = Math.max(words.length, notes.length);
      for (let i = 0; i < maxLen; i += 1) {
        if (words[i]) stimulus.push(speech(words[i]));
        if (notes[i]) stimulus.push(tone(NOTE_FREQS[notes[i]], 420,
          { visualLabel: `♪ ${notes[i]}` }));
      }
      return instance(thisDef(F14, 'deux-flux'), level, seed, {
        stimulus, answerType: 'dual',
        meta: {
          subtasks: [
            { label: 'Quels mots as-tu entendus ? (séparés par des virgules)', answerType: 'text' },
            { label: 'Combien de notes as-tu entendues ?', answerType: 'number' },
          ],
        },
        correctAnswer: [words.join(', '), notes.length],
        acceptedAnswers: [[words.join(', '), words.join(' ')], null],
        explanation: `Mots : ${words.join(', ')}. Notes : ${notes.length}.`,
      });
    }),
  dualDef('question-et-motif', 'Question et surveillance de motif',
    'Réponds tout en surveillant un motif sonore.',
    'Écoute les sons et la question. Le motif grave-aigu apparaît-il ? Et réponds au calcul.',
    (rng, level, seed) => {
      const a = rng.int(6, 50); const b = rng.int(3, 30);
      const n = seqLen(level, 8, 1, 14);
      const seq = Array.from({ length: n },
        () => (rng.chance(0.5) ? 'Grave' : 'Aigu'));
      const hasMotif = seq.some((s, i) => i > 0
        && seq[i - 1] === 'Grave' && s === 'Aigu');
      return instance(thisDef(F14, 'question-et-motif'), level, seed, {
        stimulus: [speech(`Calcule ${a} moins ${b}, garde le résultat.`),
          pause(500),
          ...seq.map((s) => tone(s === 'Grave' ? 240 : 920, 300,
            { gapAfterMs: 320, visualLabel: `♪ ${s.toLowerCase()}` }))],
        answerType: 'dual',
        meta: {
          subtasks: [
            { label: `Combien font ${a} - ${b} ?`, answerType: 'number' },
            { label: 'Le motif grave → aigu est-il apparu ?', answerType: 'choice',
              choices: ['Oui', 'Non'] },
          ],
        },
        correctAnswer: [a - b, hasMotif ? 'Oui' : 'Non'],
        explanation: `${a} - ${b} = ${a - b}. Motif grave → aigu : ${hasMotif ? 'oui' : 'non'}.`,
      });
    }),
  dualDef('alternance-regles', 'Alternance de règles auditives',
    'Alterne entre deux règles selon le signal.',
    'Écoute les nombres. Additionne ceux annoncés après « plus », soustrais ceux annoncés après « moins », en partant de zéro.',
    (rng, level, seed) => {
      const steps = Array.from({ length: seqLen(level, 4, 1, 7) }, () => ({
        op: rng.chance(0.55) ? 'plus' : 'moins',
        value: rng.int(2, 25),
      }));
      if (!steps.some((s) => s.op === 'plus')) steps[0].op = 'plus';
      const result = steps.reduce((acc, s) => (s.op === 'plus'
        ? acc + s.value : acc - s.value), 0);
      const plusCount = steps.filter((s) => s.op === 'plus').length;
      return instance(thisDef(F14, 'alternance-regles'), level, seed, {
        stimulus: steps.map((s) => speech(`${s.op} ${s.value}`)),
        answerType: 'dual',
        meta: {
          subtasks: [
            { label: 'Résultat final en partant de zéro ?', answerType: 'number' },
            { label: 'Combien de fois « plus » a-t-il été annoncé ?', answerType: 'number' },
          ],
        },
        correctAnswer: [result, plusCount],
        explanation: `Calcul : ${steps.map((s) => `${s.op === 'plus' ? '+' : '-'}${s.value}`).join(' ')} = ${result}.`,
      });
    }),
  dualDef('pertes-performance', 'Mesurer les pertes en double tâche',
    'Compare une tâche simple et la même en double tâche.',
    'Écoute les chiffres et les sons. Restitue les chiffres et compte les sons graves.',
    (rng, level, seed) => {
      const digits = rng.digits(seqLen(level, 3, 1, 6));
      let graves = 0;
      const stimulus = [];
      digits.forEach((d) => {
        stimulus.push(speech(String(d)));
        const isGrave = rng.chance(0.55);
        if (isGrave) graves += 1;
        stimulus.push(tone(isGrave ? 220 : 980, 240,
          { gapAfterMs: 240, visualLabel: isGrave ? '♪ grave' : '♪ aigu' }));
      });
      return instance(thisDef(F14, 'pertes-performance'), level, seed, {
        stimulus, answerType: 'dual',
        meta: {
          subtasks: [
            { label: 'Restitue les chiffres, dans l’ordre (séparés par des espaces).', answerType: 'text' },
            { label: 'Combien de sons graves ?', answerType: 'number' },
          ],
          dualTaskNote: 'Chaque tâche est notée séparément pour voir où la performance baisse.',
        },
        correctAnswer: [digits.join(' '), graves],
        acceptedAnswers: [[digits.join(' '), digits.join(''), digits.join('-')], null],
        explanation: `Chiffres : ${digits.join(' - ')}. Sons graves : ${graves}.`,
      });
    }),
];

const F15 = 'vitesse';
const speedWindow = (level) => [5200, 4600, 4000, 3400, 2800, 2300][level - 1];
const speedDef = (slug, name, description, instruction, generate) =>
  def(F15, slug, name, description, instruction, generate, { durationSec: 30 });
const family15 = [
  speedDef('identifier-rapide', 'Identifier rapidement un son',
    'Reconnaissance rapide d’un son synthétisé.',
    'Écoute le son synthétisé et identifie-le vite, sans te tromper.',
    (rng, level, seed) => {
      const target = rng.pick(SYNTH_SOUNDS);
      return instance(thisDef(F15, 'identifier-rapide'), level, seed, {
        stimulus: [synth(target.kind)],
        choices: choicesFrom(rng, target.label,
          rng.sample(SYNTH_SOUNDS.filter((s) => s.kind !== target.kind), 5)
            .map((s) => s.label)),
        correctAnswer: target.label,
        explanation: `C’était : ${target.label.toLowerCase()}.`,
        responseWindowMs: speedWindow(level),
        meta: { kind: target.kind },
      });
    }),
  speedDef('comparer-vite', 'Comparer deux stimuli vite',
    'Comparaison rapide de hauteurs.',
    'Écoute les deux sons. Lequel est le plus aigu ? Réponds vite.',
    (rng, level, seed) => {
      const base = rng.int(300, 900);
      const higher = Math.round(base * Math.max(1.12, freqRatio(level)));
      const firstHigher = rng.chance(0.5);
      const freqs = firstHigher ? [higher, base] : [base, higher];
      const correct = firstHigher ? 'Le premier' : 'Le deuxième';
      return instance(thisDef(F15, 'comparer-vite'), level, seed, {
        stimulus: [tone(freqs[0], 420), pause(320), tone(freqs[1], 420)],
        choices: ['Le premier', 'Le deuxième'], correctAnswer: correct,
        explanation: `${correct} son était le plus aigu.`,
        responseWindowMs: speedWindow(level),
        meta: { freqs },
      });
    }),
  speedDef('detecter-difference', 'Détecter une différence vite',
    'Identiques ou différents, en un éclair.',
    'Écoute les deux sons. Identiques ou différents ? Réponds vite.',
    (rng, level, seed) => {
      const base = rng.int(320, 900);
      const same = rng.chance(0.5);
      const other = same ? base : Math.round(base * Math.max(1.1, freqRatio(level)));
      const correct = same ? 'Identiques' : 'Différents';
      return instance(thisDef(F15, 'detecter-difference'), level, seed, {
        stimulus: [tone(base, 420), pause(320), tone(other, 420)],
        choices: ['Identiques', 'Différents'], correctAnswer: correct,
        explanation: same ? 'Les deux sons étaient identiques.'
          : 'Le deuxième son était plus aigu.',
        responseWindowMs: speedWindow(level),
        meta: { same },
      });
    }),
  speedDef('categorie-rapide', 'Catégorie sonore rapide',
    'Classe vite un son synthétisé.',
    'Écoute le son synthétisé. À quelle catégorie appartient-il ? Réponds vite.',
    (rng, level, seed) => {
      const target = rng.pick(SYNTH_SOUNDS);
      const categories = [...new Set(SYNTH_SOUNDS.map((s) => s.category))];
      return instance(thisDef(F15, 'categorie-rapide'), level, seed, {
        stimulus: [synth(target.kind)],
        choices: choicesFrom(rng, target.category,
          categories.filter((c) => c !== target.category)),
        correctAnswer: target.category,
        explanation: `${target.label} → catégorie « ${target.category} ».`,
        responseWindowMs: speedWindow(level),
        meta: { kind: target.kind },
      });
    }),
  speedDef('sequence-cible', 'Réagir à une séquence cible',
    'La séquence cible est-elle présente ? Vite.',
    'Écoute la courte suite. Contient-elle deux sons aigus de suite ? Réponds vite.',
    (rng, level, seed) => {
      const n = seqLen(level, 5, 1, 9);
      const seq = Array.from({ length: n },
        () => (rng.chance(0.45) ? 'Aigu' : 'Grave'));
      const has = seq.some((s, i) => i > 0 && s === 'Aigu' && seq[i - 1] === 'Aigu');
      const correct = has ? 'Oui' : 'Non';
      return instance(thisDef(F15, 'sequence-cible'), level, seed, {
        stimulus: seq.map((s) => tone(s === 'Aigu' ? 1050 : 250, 260,
          { gapAfterMs: 200, visualLabel: `♪ ${s.toLowerCase()}` })),
        choices: ['Oui', 'Non'], correctAnswer: correct,
        explanation: has ? 'Deux sons aigus se suivaient bien.'
          : 'Jamais deux sons aigus de suite.',
        responseWindowMs: speedWindow(level),
        meta: { has },
      });
    }),
  speedDef('mot-rapide', 'Identifier rapidement un mot',
    'Mot prononcé à identifier parmi des propositions.',
    'Écoute le mot prononcé et choisis-le vite parmi les propositions.',
    (rng, level, seed) => {
      const target = rng.pick(ALL_WORDS);
      return instance(thisDef(F15, 'mot-rapide'), level, seed, {
        stimulus: [speech(target)],
        choices: choicesFrom(rng, target,
          rng.sample(ALL_WORDS.filter((w) => w !== target), 5)),
        correctAnswer: target,
        explanation: `Le mot prononcé était « ${target} ».`,
        responseWindowMs: speedWindow(level),
        meta: {},
      });
    }),
  speedDef('changement-rythme', 'Changement de rythme rapide',
    'Le rythme accélère-t-il ? Vite.',
    'Écoute les battements. Le rythme accélère-t-il ou reste-t-il régulier ? Réponds vite.',
    (rng, level, seed) => {
      const accelerating = rng.chance(0.5);
      const gaps = accelerating ? [640, 560, 470, 390, 320, 270]
        : [460, 460, 460, 460, 460, 460];
      const correct = accelerating ? 'Il accélère' : 'Il reste régulier';
      return instance(thisDef(F15, 'changement-rythme'), level, seed, {
        stimulus: gaps.map((gap) => beat(gap)),
        choices: ['Il accélère', 'Il reste régulier'], correctAnswer: correct,
        explanation: `Le rythme ${accelerating ? 'accélérait' : 'restait régulier'}.`,
        responseWindowMs: speedWindow(level),
        meta: { accelerating },
      });
    }),
  speedDef('classer-sons', 'Classer des sons vite',
    'Grave ou aigu, sans hésiter.',
    'Écoute le son. Est-il grave ou aigu ? Réponds vite.',
    (rng, level, seed) => {
      const isGrave = rng.chance(0.5);
      const freq = isGrave ? rng.int(160, 300) : rng.int(850, 1400);
      const correct = isGrave ? 'Grave' : 'Aigu';
      return instance(thisDef(F15, 'classer-sons'), level, seed, {
        stimulus: [tone(freq, 480, { visualLabel: `♪ ${correct.toLowerCase()}` })],
        choices: ['Grave', 'Aigu'], correctAnswer: correct,
        explanation: `Le son était ${correct.toLowerCase()} (${freq} Hz).`,
        responseWindowMs: speedWindow(level),
        meta: { freq },
      });
    }),
  speedDef('intrus-rapide', 'Intrus rapide',
    'Repère vite le son intrus.',
    'Écoute les quatre sons. Lequel est différent des autres ? Réponds vite.',
    (rng, level, seed) => {
      const base = rng.int(350, 700);
      const odd = Math.round(base * 1.5);
      const oddIndex = rng.int(0, 3);
      const freqs = [0, 1, 2, 3].map((i) => (i === oddIndex ? odd : base));
      const correct = `Son ${oddIndex + 1}`;
      const stimulus = [];
      freqs.forEach((f, i) => {
        if (i > 0) stimulus.push(pause(300));
        stimulus.push(tone(f, 380));
      });
      return instance(thisDef(F15, 'intrus-rapide'), level, seed, {
        stimulus,
        choices: ['Son 1', 'Son 2', 'Son 3', 'Son 4'],
        correctAnswer: correct,
        explanation: `Le son ${oddIndex + 1} était plus aigu que les autres.`,
        responseWindowMs: speedWindow(level),
        meta: { oddIndex },
      });
    }),
  speedDef('combinaison-rapide', 'Réagir à une combinaison vite',
    'Combinaison grave-aigu présente ou non, vite.',
    'Écoute la courte suite. Contient-elle un son grave suivi d’un son aigu ? Réponds vite.',
    (rng, level, seed) => {
      const n = seqLen(level, 5, 1, 9);
      const seq = Array.from({ length: n },
        () => (rng.chance(0.5) ? 'Grave' : 'Aigu'));
      const has = seq.some((s, i) => i > 0
        && seq[i - 1] === 'Grave' && s === 'Aigu');
      const correct = has ? 'Oui' : 'Non';
      return instance(thisDef(F15, 'combinaison-rapide'), level, seed, {
        stimulus: seq.map((s) => tone(s === 'Grave' ? 240 : 980, 260,
          { gapAfterMs: 200, visualLabel: `♪ ${s.toLowerCase()}` })),
        choices: ['Oui', 'Non'], correctAnswer: correct,
        explanation: has ? 'Un grave suivi d’un aigu était bien présent.'
          : 'Aucun grave suivi d’un aigu.',
        responseWindowMs: speedWindow(level),
        meta: { has },
      });
    }),
];

export const AUDITORY_EXERCISES = [
  ...family1, ...family2, ...family3, ...family4, ...family5,
  ...family6, ...family7, ...family8, ...family9, ...family10,
  ...family11, ...family12, ...family13, ...family14, ...family15,
];
export const AUDITORY_EXERCISE_BY_ID = Object.fromEntries(
  AUDITORY_EXERCISES.map((e) => [e.id, e]));

function thisDef(family, slug) {
  return AUDITORY_EXERCISE_BY_ID[`aud-${family}-${slug}`];
}

export function exercisesForFamily(familyId) {
  return AUDITORY_EXERCISES.filter((e) => e.family === familyId);
}

/* Génère une instance reproductible d'un exercice. */
export function generateAuditoryInstance(exerciseId, { level = 2, seed = 'noetiq' } = {}) {
  const exercise = AUDITORY_EXERCISE_BY_ID[exerciseId];
  if (!exercise) throw new Error(`Exercice auditif introuvable : ${exerciseId}`);
  const rng = makeRng(`${exerciseId}|${clampLevel(level)}|${seed}`);
  const inst = exercise.generate(rng, clampLevel(level), seed);
  inst.usageKey = `${exerciseId}:${hashSeed(`${level}|${seed}`).toString(36)}`;
  return inst;
}

/* ================= Correction des réponses ================= */

const normalizeText = (value) => String(value ?? '')
  .toLowerCase()
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

function scoreChoice(inst, response) {
  const correct = JSON.stringify(response) === JSON.stringify(inst.correctAnswer);
  return { score01: correct ? 1 : 0, correct, omissions: response == null ? 1 : 0, falseAlarms: 0 };
}

function scoreSequence(inst, response) {
  const expected = Array.isArray(inst.correctAnswer) ? inst.correctAnswer : [];
  const given = Array.isArray(response) ? response : [];
  if (!expected.length) return { score01: 0, correct: false, omissions: 1, falseAlarms: 0 };
  let hits = 0;
  expected.forEach((item, i) => {
    if (JSON.stringify(given[i]) === JSON.stringify(item)) hits += 1;
  });
  const extra = Math.max(0, given.length - expected.length);
  const score01 = Math.max(0, (hits - extra * 0.5) / expected.length);
  return {
    score01, correct: hits === expected.length && extra === 0,
    omissions: expected.length - hits, falseAlarms: extra,
    detail: { hits, total: expected.length },
  };
}

function scoreMulti(inst, response) {
  const expected = new Set((inst.correctAnswer || []).map((x) => JSON.stringify(x)));
  const given = new Set((Array.isArray(response) ? response : [])
    .map((x) => JSON.stringify(x)));
  let hits = 0; let falseAlarms = 0;
  given.forEach((key) => { if (expected.has(key)) hits += 1; else falseAlarms += 1; });
  const omissions = expected.size - hits;
  const score01 = expected.size
    ? Math.max(0, (hits - falseAlarms * 0.5) / expected.size) : 0;
  return {
    score01, correct: omissions === 0 && falseAlarms === 0,
    omissions, falseAlarms, detail: { hits, total: expected.size },
  };
}

function scoreNumber(inst, response) {
  const value = Number(String(response ?? '').replace(',', '.'));
  const expected = Number(inst.correctAnswer);
  const tolerance = Number(inst.meta?.tolerance) || 0;
  const correct = Number.isFinite(value)
    && Math.abs(value - expected) <= tolerance;
  return {
    score01: correct ? 1 : 0, correct,
    omissions: response == null || response === '' ? 1 : 0, falseAlarms: 0,
  };
}

function scoreText(inst, response, accepted = null) {
  const given = normalizeText(response);
  const candidates = accepted && accepted.length
    ? accepted : [inst.correctAnswer];
  const correct = given.length > 0
    && candidates.some((c) => normalizeText(c) === given);
  return {
    score01: correct ? 1 : 0, correct,
    omissions: given ? 0 : 1, falseAlarms: 0,
  };
}

/* Reproduction rythmique : comparaison des intervalles RELATIFS
   (le tempo global peut différer), tolérance large tenant compte
   de la latence tactile de l'appareil. Aucune précision supérieure
   à ce que le navigateur permet n'est prétendue. */
function scoreRhythmTap(inst, response) {
  const expected = Array.isArray(inst.correctAnswer) ? inst.correctAnswer : [];
  const taps = Array.isArray(response?.tapsMs) ? response.tapsMs
    : Array.isArray(response) ? response : [];
  const givenIntervals = [];
  for (let i = 1; i < taps.length; i += 1) givenIntervals.push(taps[i] - taps[i - 1]);
  if (!expected.length || !givenIntervals.length) {
    return { score01: 0, correct: false, omissions: expected.length, falseAlarms: 0,
      detail: { givenIntervals } };
  }
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const expectedMean = mean(expected);
  const givenMean = mean(givenIntervals) || 1;
  const tolerance = Number(inst.meta?.toleranceRatio) || 0.38;
  let hits = 0;
  expected.forEach((interval, i) => {
    const given = givenIntervals[i];
    if (given === undefined) return;
    const ratioExpected = interval / expectedMean;
    const ratioGiven = given / givenMean;
    if (Math.abs(ratioGiven - ratioExpected) <= tolerance * ratioExpected) hits += 1;
  });
  const extra = Math.max(0, givenIntervals.length - expected.length);
  const score01 = Math.max(0, (hits - extra * 0.5) / expected.length);
  return {
    score01, correct: hits === expected.length && extra === 0,
    omissions: expected.length - hits, falseAlarms: extra,
    detail: { hits, total: expected.length, givenIntervals },
  };
}

/* Détection en temps réel : hits dans la fenêtre de tolérance,
   omissions (cibles manquées) et fausses alertes comptées à part. */
function scoreDetection(inst, response) {
  const targets = [...(inst.meta?.targetTimesMs || inst.correctAnswer || [])]
    .sort((a, b) => a - b);
  const tolerance = Number(inst.meta?.toleranceMs) || 650;
  const taps = [...(Array.isArray(response?.tapsMs) ? response.tapsMs
    : Array.isArray(response) ? response : [])].sort((a, b) => a - b);
  const used = new Set();
  let hits = 0;
  for (const tap of taps) {
    const idx = targets.findIndex((t, i) => !used.has(i)
      && Math.abs(tap - t) <= tolerance);
    if (idx >= 0) { used.add(idx); hits += 1; }
  }
  const falseAlarms = taps.length - hits;
  const omissions = targets.length - hits;
  const score01 = targets.length
    ? Math.max(0, (hits - falseAlarms * 0.5) / targets.length) : 0;
  return {
    score01, correct: omissions === 0 && falseAlarms === 0,
    omissions, falseAlarms,
    detail: { hits, total: targets.length, taps: taps.length },
  };
}

function scoreDual(inst, response) {
  const subtasks = inst.meta?.subtasks || [];
  const given = Array.isArray(response) ? response : [];
  const parts = subtasks.map((sub, i) => {
    const subInst = {
      correctAnswer: Array.isArray(inst.correctAnswer)
        ? inst.correctAnswer[i] : null,
      meta: {},
    };
    const accepted = Array.isArray(inst.acceptedAnswers)
      ? inst.acceptedAnswers[i] : null;
    let result;
    if (sub.answerType === 'number') result = scoreNumber(subInst, given[i]);
    else if (sub.answerType === 'text') result = scoreText(subInst, given[i], accepted);
    else result = scoreChoice(subInst, given[i]);
    return { label: sub.label, ...result };
  });
  const score01 = parts.length
    ? parts.reduce((a, p) => a + p.score01, 0) / parts.length : 0;
  return {
    score01,
    correct: parts.every((p) => p.correct),
    omissions: parts.reduce((a, p) => a + p.omissions, 0),
    falseAlarms: parts.reduce((a, p) => a + p.falseAlarms, 0),
    detail: { subtasks: parts },
  };
}

/* Corrige une réponse. Renvoie toujours la même forme ; aucun champ
   ne contient de QI ni de score standardisé. */
export function scoreAuditoryInstance(inst, response) {
  if (!inst || inst.phase === 'learn') {
    return { score01: null, correct: null, points: 0, omissions: 0,
      falseAlarms: 0, detail: null, excluded: true };
  }
  let result;
  switch (inst.answerType) {
    case 'sequence': result = scoreSequence(inst, response); break;
    case 'multi': result = scoreMulti(inst, response); break;
    case 'number': result = scoreNumber(inst, response); break;
    case 'text': result = scoreText(inst, response, inst.acceptedAnswers); break;
    case 'rhythm-tap': result = scoreRhythmTap(inst, response); break;
    case 'detection': result = scoreDetection(inst, response); break;
    case 'dual': result = scoreDual(inst, response); break;
    default: result = scoreChoice(inst, response);
  }
  return {
    ...result,
    points: Math.round(result.score01 * (inst.maxScore || 1) * 100) / 100,
    excluded: false,
  };
}

/* Réponse parfaite d'une instance (tests, démonstration). */
export function perfectAuditoryResponse(inst) {
  if (inst.answerType === 'detection') {
    return { tapsMs: [...(inst.meta?.targetTimesMs || [])] };
  }
  if (inst.answerType === 'rhythm-tap') {
    const taps = [0];
    (inst.correctAnswer || []).forEach((gap) => {
      taps.push(taps[taps.length - 1] + gap);
    });
    return { tapsMs: taps };
  }
  return Array.isArray(inst.correctAnswer)
    ? [...inst.correctAnswer] : inst.correctAnswer;
}

/* ================= Sessions : entraînement vs évaluation ================= */

export const TRAINING_ACCOMPANIMENTS = [
  { id: 'decouverte', name: 'Découverte',
    description: 'Exercices simples avec explications après chaque réponse.' },
  { id: 'entrainement', name: 'Entraînement',
    description: 'Exercices progressifs avec corrections immédiates.' },
  { id: 'challenge', name: 'Challenge',
    description: 'Exercices plus complexes, sans aide immédiate (correction à la fin).' },
];

export const EVALUATION_FORMATS = [
  { id: 'courte', name: 'Évaluation courte', minutes: '5 à 10 minutes', items: 12 },
  { id: 'standard', name: 'Évaluation standard', minutes: '15 à 20 minutes', items: 24 },
  { id: 'approfondie', name: 'Évaluation approfondie', minutes: '30 à 45 minutes', items: 40 },
  { id: 'specialisee', name: 'Évaluation spécialisée', minutes: 'Une seule famille', items: 15 },
];

/* Règles de session strictement séparées selon le mode. */
export function auditorySessionRules(mode, accompaniment = 'entrainement') {
  if (mode === 'evaluation') {
    return {
      mode: 'evaluation',
      replay: 'controlled', // selon famille.evalReplays
      explanation: 'end', // jamais pendant l'épreuve
      hints: false,
      responseWindowEnforced: true,
      familiarization: true,
      interruptionsRecorded: true,
      interruptionCountsAsWrong: false,
    };
  }
  return {
    mode: 'training',
    accompaniment,
    replay: 'unlimited',
    explanation: accompaniment === 'challenge' ? 'end' : 'immediate',
    hints: accompaniment === 'decouverte',
    responseWindowEnforced: accompaniment === 'challenge',
    familiarization: false,
    interruptionsRecorded: true,
    interruptionCountsAsWrong: false,
  };
}

export function replayLimitFor(inst, rules) {
  if (!rules || rules.replay === 'unlimited') return Infinity;
  const family = AUDITORY_FAMILY_BY_ID[inst.family];
  return family ? family.evalReplays : 0;
}

/* Niveau adaptatif : jamais après une seule réponse ; on regarde
   les 3 dernières performances de la famille. */
export function nextAuditoryLevel(currentLevel, recentScores01 = []) {
  const level = clampLevel(currentLevel);
  const recent = recentScores01.filter((s) => Number.isFinite(s)).slice(-3);
  if (recent.length < 3) return level;
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  if (mean >= 0.85) return clampLevel(level + 1);
  if (mean <= 0.4) return clampLevel(level - 1);
  return level;
}

function pickInstance(rng, familyId, level, usage, usedDefIds) {
  const pool = exercisesForFamily(familyId);
  const fresh = pool.filter((e) => !usedDefIds.has(e.id));
  const candidates = rng.shuffle(fresh.length ? fresh : pool);
  for (const exercise of candidates) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const seed = `${rng.int(1, 1e9)}-${attempt}`;
      const inst = generateAuditoryInstance(exercise.id, { level, seed });
      if (!usage[inst.usageKey]) {
        usedDefIds.add(exercise.id);
        return inst;
      }
    }
  }
  const exercise = candidates[0];
  usedDefIds.add(exercise.id);
  return generateAuditoryInstance(exercise.id,
    { level, seed: `repli-${rng.int(1, 1e9)}` });
}

/* Construit une session complète.
   - entraînement : une famille (ou toutes), série libre ;
   - évaluation : format courte/standard/approfondie/spécialisée,
     domaines sélectionnables, séquence équilibrée multi-niveaux,
     familiarisation non notée séparée.
   Les exercices différés sont expansés en phase d'apprentissage +
   rappel après exercices intermédiaires (délai enregistré ensuite). */
export function buildAuditorySession({
  mode = 'training',
  format = 'courte',
  familyId = null,
  families = null,
  level = 2,
  levels = null,
  accompaniment = 'entrainement',
  count = null,
  seed = 'session',
  usage = {},
  modified = false,
} = {}) {
  const rng = makeRng(`session|${mode}|${format}|${seed}`);
  const rules = auditorySessionRules(mode, accompaniment);
  let familyIds;
  let itemCount;
  if (mode === 'evaluation') {
    const fmt = EVALUATION_FORMATS.find((f) => f.id === format)
      || EVALUATION_FORMATS[0];
    itemCount = count || fmt.items;
    if (format === 'specialisee') {
      familyIds = [familyId || 'memoire-immediate'];
    } else if (Array.isArray(families) && families.length) {
      familyIds = families.filter((f) => AUDITORY_FAMILY_BY_ID[f]);
      if (!familyIds.length) familyIds = AUDITORY_FAMILIES.map((f) => f.id);
    } else {
      familyIds = AUDITORY_FAMILIES.map((f) => f.id);
    }
  } else {
    itemCount = count || 10;
    familyIds = familyId ? [familyId] : AUDITORY_FAMILIES.map((f) => f.id);
  }

  const levelFor = (fid, index) => {
    const base = levels && levels[fid] ? levels[fid] : level;
    let adjusted = base;
    if (mode === 'training' && accompaniment === 'decouverte') {
      adjusted = Math.min(2, base);
    }
    if (mode === 'training' && accompaniment === 'challenge') {
      adjusted = base + 1;
    }
    if (mode === 'evaluation' && format !== 'specialisee') {
      // Séquence équilibrée : niveaux variés autour du niveau de base.
      adjusted = base + [-1, 0, 0, 1][index % 4];
    }
    return clampLevel(adjusted);
  };

  // Rotation équilibrée des familles, ordre mélangé par graine.
  const rotation = [];
  while (rotation.length < itemCount) {
    rotation.push(...rng.shuffle(familyIds));
  }
  const usedByFamily = new Map(familyIds.map((f) => [f, new Set()]));
  const baseItems = rotation.slice(0, itemCount).map((fid, index) => {
    const inst = pickInstance(rng, fid, levelFor(fid, index), usage,
      usedByFamily.get(fid));
    inst.sessionIndex = index;
    return inst;
  });

  // Expansion des exercices différés : apprentissage, exercices
  // intermédiaires, rappel. Le rappel garde le lien (deferredId).
  const items = [];
  const pendingRecalls = [];
  const pushRecallIfDue = (force = false) => {
    for (let i = pendingRecalls.length - 1; i >= 0; i -= 1) {
      const pending = pendingRecalls[i];
      if (force || pending.fillersLeft <= 0) {
        items.push(pending.recall);
        pendingRecalls.splice(i, 1);
      }
    }
  };
  for (const inst of baseItems) {
    if (inst.meta?.deferred) {
      const learn = {
        ...inst, phase: 'learn', answerType: 'learn',
        stimulus: inst.learnStimulus || [],
        prompt: 'Phase d’apprentissage : écoute et mémorise. '
          + 'On te demandera de rappeler plus tard, après d’autres exercices.',
      };
      const recall = { ...inst, phase: 'recall' };
      items.push(learn);
      // L'apprentissage d'un nouvel élément est lui-même une tâche
      // intermédiaire pour les rappels déjà en attente : les délais
      // s'écoulent sans enchaîner tous les apprentissages d'abord.
      pendingRecalls.forEach((p) => { p.fillersLeft -= 1; });
      pushRecallIfDue(false);
      pendingRecalls.push({
        recall, fillersLeft: Number(inst.meta.fillers) || 2,
      });
    } else {
      items.push(inst);
      pendingRecalls.forEach((p) => { p.fillersLeft -= 1; });
      pushRecallIfDue(false);
    }
  }
  // S'il ne reste que des rappels (ex. série spécialisée différée),
  // insérer des exercices intermédiaires d'autres familles.
  let guard = 0;
  while (pendingRecalls.length && guard < 12) {
    guard += 1;
    const fillerFamily = rng.pick(['discrimination', 'frequences', 'rythme']);
    const filler = pickInstance(rng, fillerFamily, levelFor(fillerFamily, guard),
      usage, new Set());
    filler.filler = true;
    items.push(filler);
    pendingRecalls.forEach((p) => { p.fillersLeft -= 1; });
    pushRecallIfDue(false);
  }
  pushRecallIfDue(true);

  let practiceItem = null;
  if (mode === 'evaluation') {
    practiceItem = generateAuditoryInstance('aud-discrimination-deux-sons',
      { level: 1, seed: `familiarisation-${seed}` });
    practiceItem.practice = true;
    practiceItem.prompt = 'Exercice de familiarisation (non noté) : '
      + practiceItem.prompt;
  }

  return {
    version: AUDITORY_VERSION,
    mode,
    format: mode === 'evaluation' ? format : null,
    accompaniment: mode === 'training' ? accompaniment : null,
    familyId: familyId || null,
    families: familyIds,
    modified: Boolean(modified),
    rules,
    practiceItem,
    items,
    scoredCount: items.filter((i) => i.phase !== 'learn').length,
  };
}

/* Résumé d'une session terminée : par famille et global.
   Score auditif expérimental 0-100 pondéré par le niveau.
   Aucun champ QI / percentile / standardisé, par construction. */
export function summarizeAuditorySession(session, results) {
  const byFamily = {};
  let weightedScore = 0;
  let weightedTotal = 0;
  let correct = 0;
  let scored = 0;
  let omissions = 0;
  let falseAlarms = 0;
  const responseTimes = [];
  let maxLevel = 0;
  for (const result of results || []) {
    if (!result || result.excluded || result.score01 === null
      || result.interrupted) continue;
    const fam = result.family;
    if (!byFamily[fam]) {
      byFamily[fam] = {
        family: fam, total: 0, correct: 0, scoreSum: 0,
        omissions: 0, falseAlarms: 0, responseTimes: [], maxLevel: 0,
      };
    }
    const bucket = byFamily[fam];
    bucket.total += 1;
    bucket.scoreSum += result.score01;
    bucket.correct += result.correct ? 1 : 0;
    bucket.omissions += result.omissions || 0;
    bucket.falseAlarms += result.falseAlarms || 0;
    bucket.maxLevel = Math.max(bucket.maxLevel, result.level || 0);
    if (Number.isFinite(result.responseMs)) {
      bucket.responseTimes.push(result.responseMs);
      responseTimes.push(result.responseMs);
    }
    const weight = 1 + ((result.level || 1) - 1) * 0.15;
    weightedScore += result.score01 * weight;
    weightedTotal += weight;
    correct += result.correct ? 1 : 0;
    scored += 1;
    omissions += result.omissions || 0;
    falseAlarms += result.falseAlarms || 0;
    maxLevel = Math.max(maxLevel, result.level || 0);
  }
  const mean = (arr) => (arr.length
    ? arr.reduce((a, b) => a + b, 0) / arr.length : null);
  const regularity = (arr) => {
    if (arr.length < 3) return null;
    const m = mean(arr);
    if (!m) return null;
    const variance = mean(arr.map((x) => (x - m) ** 2));
    return Math.round((1 - Math.min(1, Math.sqrt(variance) / m)) * 100);
  };
  const families = Object.values(byFamily).map((b) => ({
    family: b.family,
    total: b.total,
    correct: b.correct,
    accuracy: b.total ? Math.round((b.scoreSum / b.total) * 100) : 0,
    omissions: b.omissions,
    falseAlarms: b.falseAlarms,
    meanResponseMs: mean(b.responseTimes) === null
      ? null : Math.round(mean(b.responseTimes)),
    regularity: regularity(b.responseTimes),
    maxLevel: b.maxLevel,
  })).sort((a, b) => a.family.localeCompare(b.family));
  return {
    mode: session?.mode || null,
    format: session?.format || null,
    accompaniment: session?.accompaniment || null,
    modified: Boolean(session?.modified),
    scored,
    correct,
    accuracy: scored ? Math.round((correct / scored) * 100) : 0,
    experimentalScore: weightedTotal
      ? Math.round((weightedScore / weightedTotal) * 100) : 0,
    scoreLabel: 'Score auditif expérimental (0-100, non clinique, pas un QI)',
    omissions,
    falseAlarms,
    meanResponseMs: mean(responseTimes) === null
      ? null : Math.round(mean(responseTimes)),
    regularity: regularity(responseTimes),
    maxLevel,
    families,
  };
}

/* ================= État persistant (clé 'auditoryLab') =================
   Historiques entraînement et évaluation SÉPARÉS. Les sessions
   modifiées (version visuelle accessible) sont étiquetées et
   exclues des statistiques auditives originales. */

export function defaultAuditoryState() {
  return {
    version: AUDITORY_VERSION,
    training: [],
    evaluation: [],
    usage: {},
    levels: {},
    achievements: { unlocked: {} },
    xp: 0,
    xpByDay: {},
    settings: { volume: 0.6, modifiedMode: false, audioChecked: false },
  };
}

const isPlainObject = (v) => Boolean(v) && typeof v === 'object'
  && !Array.isArray(v);
const cleanStr = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanNum = (v, fallback = 0) => (Number.isFinite(Number(v))
  ? Number(v) : fallback);

function cleanAuditorySessionEntry(raw) {
  if (!isPlainObject(raw)) return null;
  const id = cleanStr(raw.id, 80);
  if (!id) return null;
  const families = Array.isArray(raw.families)
    ? raw.families.filter(isPlainObject).slice(0, 15).map((f) => ({
      family: cleanStr(f.family, 60),
      total: Math.max(0, Math.round(cleanNum(f.total))),
      correct: Math.max(0, Math.round(cleanNum(f.correct))),
      accuracy: Math.min(100, Math.max(0, Math.round(cleanNum(f.accuracy)))),
      omissions: Math.max(0, Math.round(cleanNum(f.omissions))),
      falseAlarms: Math.max(0, Math.round(cleanNum(f.falseAlarms))),
      meanResponseMs: f.meanResponseMs === null ? null
        : Math.max(0, Math.round(cleanNum(f.meanResponseMs))),
      regularity: f.regularity === null ? null
        : Math.min(100, Math.max(0, Math.round(cleanNum(f.regularity)))),
      maxLevel: Math.min(6, Math.max(0, Math.round(cleanNum(f.maxLevel)))),
    })).filter((f) => AUDITORY_FAMILY_BY_ID[f.family])
    : [];
  return {
    id,
    date: typeof raw.date === 'string' && Number.isFinite(Date.parse(raw.date))
      ? raw.date.slice(0, 40) : new Date(0).toISOString(),
    mode: raw.mode === 'evaluation' ? 'evaluation' : 'training',
    format: cleanStr(raw.format, 30) || null,
    accompaniment: cleanStr(raw.accompaniment, 30) || null,
    familyId: AUDITORY_FAMILY_BY_ID[raw.familyId] ? raw.familyId : null,
    modified: raw.modified === true,
    scored: Math.max(0, Math.round(cleanNum(raw.scored))),
    correct: Math.max(0, Math.round(cleanNum(raw.correct))),
    accuracy: Math.min(100, Math.max(0, Math.round(cleanNum(raw.accuracy)))),
    experimentalScore: Math.min(100,
      Math.max(0, Math.round(cleanNum(raw.experimentalScore)))),
    omissions: Math.max(0, Math.round(cleanNum(raw.omissions))),
    falseAlarms: Math.max(0, Math.round(cleanNum(raw.falseAlarms))),
    meanResponseMs: raw.meanResponseMs === null ? null
      : Math.max(0, Math.round(cleanNum(raw.meanResponseMs))),
    regularity: raw.regularity === null ? null
      : Math.min(100, Math.max(0, Math.round(cleanNum(raw.regularity)))),
    maxLevel: Math.min(6, Math.max(0, Math.round(cleanNum(raw.maxLevel)))),
    durationMs: Math.max(0, Math.round(cleanNum(raw.durationMs))),
    interruptions: Math.max(0, Math.round(cleanNum(raw.interruptions))),
    deferredDelaysMs: Array.isArray(raw.deferredDelaysMs)
      ? raw.deferredDelaysMs.filter((x) => Number.isFinite(Number(x)))
        .slice(0, 20).map((x) => Math.max(0, Math.round(Number(x))))
      : [],
    families,
    results: Array.isArray(raw.results)
      ? raw.results.filter(isPlainObject).slice(0, 60).map((r) => ({
        exerciseId: cleanStr(r.exerciseId, 80),
        family: cleanStr(r.family, 60),
        level: Math.min(6, Math.max(1, Math.round(cleanNum(r.level, 2)))),
        score01: r.score01 === null ? null
          : Math.min(1, Math.max(0, cleanNum(r.score01))),
        correct: r.correct === true,
        omissions: Math.max(0, Math.round(cleanNum(r.omissions))),
        falseAlarms: Math.max(0, Math.round(cleanNum(r.falseAlarms))),
        responseMs: r.responseMs === null ? null
          : Math.max(0, Math.round(cleanNum(r.responseMs))),
        replays: Math.max(0, Math.round(cleanNum(r.replays))),
        interrupted: r.interrupted === true,
      }))
      : [],
  };
}

export function cleanAuditoryState(raw) {
  const base = defaultAuditoryState();
  if (!isPlainObject(raw)) return base;
  const cleanList = (list, mode) => (Array.isArray(list)
    ? list.map(cleanAuditorySessionEntry).filter(Boolean)
      .filter((e) => e.mode === mode).slice(0, 200)
    : []);
  const usage = {};
  if (isPlainObject(raw.usage)) {
    for (const [key, value] of Object.entries(raw.usage).slice(0, 4000)) {
      if (typeof key === 'string' && key.length <= 120) {
        usage[key] = Math.max(0, Math.round(cleanNum(value, 1)));
      }
    }
  }
  const levels = {};
  if (isPlainObject(raw.levels)) {
    for (const family of AUDITORY_FAMILIES) {
      if (raw.levels[family.id] !== undefined) {
        levels[family.id] = clampLevel(raw.levels[family.id]);
      }
    }
  }
  const unlocked = {};
  if (isPlainObject(raw.achievements?.unlocked)) {
    for (const [key, value] of Object.entries(raw.achievements.unlocked)) {
      if (typeof key === 'string' && key.length <= 80
        && typeof value === 'string') {
        unlocked[key] = value.slice(0, 40);
      }
    }
  }
  const xpByDay = {};
  if (isPlainObject(raw.xpByDay)) {
    for (const [key, value] of Object.entries(raw.xpByDay).slice(0, 400)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
        xpByDay[key] = Math.max(0, Math.round(cleanNum(value)));
      }
    }
  }
  return {
    version: AUDITORY_VERSION,
    training: cleanList(raw.training, 'training'),
    evaluation: cleanList(raw.evaluation, 'evaluation'),
    usage,
    levels,
    achievements: { unlocked },
    xp: Math.max(0, Math.round(cleanNum(raw.xp))),
    xpByDay,
    settings: {
      volume: Math.min(0.9, Math.max(0,
        cleanNum(raw.settings?.volume, 0.6))),
      modifiedMode: raw.settings?.modifiedMode === true,
      audioChecked: raw.settings?.audioChecked === true,
    },
  };
}

/* Ajoute une session terminée au bon historique (jamais mélangés),
   met à jour usage, niveaux adaptatifs et XP plafonné anti-farm. */
export const AUDITORY_DAILY_XP_CAP = 30;
export function recordAuditorySession(state, entry, {
  usageKeys = [], dateStr = null,
} = {}) {
  const next = cleanAuditoryState(state);
  const clean = cleanAuditorySessionEntry(entry);
  if (!clean) return { state: next, entry: null, xpGranted: 0 };
  const listName = clean.mode === 'evaluation' ? 'evaluation' : 'training';
  next[listName] = [clean, ...next[listName]
    .filter((e) => e.id !== clean.id)].slice(0, 200);
  for (const key of usageKeys) {
    if (typeof key === 'string' && key.length <= 120) {
      next.usage[key] = (next.usage[key] || 0) + 1;
    }
  }
  // Niveaux adaptatifs par famille, sur les 3 dernières performances.
  if (!clean.modified) {
    for (const fam of clean.families) {
      const recent = [];
      for (const past of [...next.evaluation, ...next.training]
        .filter((e) => !e.modified)
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))) {
        const found = past.families.find((f) => f.family === fam.family);
        if (found && found.total > 0) recent.push(found.accuracy / 100);
        if (recent.length >= 3) break;
      }
      const current = next.levels[fam.family] || 2;
      next.levels[fam.family] = nextAuditoryLevel(current, recent);
    }
  }
  // XP d'activité plafonné par jour, indépendant des scores.
  const day = dateStr || clean.date.slice(0, 10);
  const already = next.xpByDay[day] || 0;
  const wanted = clean.mode === 'evaluation' ? 15 : 10;
  const xpGranted = clean.modified ? 0
    : Math.max(0, Math.min(wanted, AUDITORY_DAILY_XP_CAP - already));
  next.xp += xpGranted;
  next.xpByDay[day] = already + xpGranted;
  return { state: next, entry: clean, xpGranted };
}

/* ================= Succès auditifs (ensemble séparé) =================
   Séparés des 500 succès existants : aucun renumérotage, aucune
   altération. Récompenses indépendantes des scores psychométriques,
   jamais pour triche ou multiplication artificielle. */

export const AUDITORY_ACHIEVEMENTS = [
  { id: 'aud-premiere-session', name: 'Première écoute', icon: '🎧', xp: 10,
    description: 'Terminer ta première session auditive.' },
  { id: 'aud-10-exercices', name: 'Oreille en éveil', icon: '👂', xp: 15,
    description: 'Terminer 10 exercices auditifs.' },
  { id: 'aud-50-exercices', name: 'Oreille entraînée', icon: '🎵', xp: 30,
    description: 'Terminer 50 exercices auditifs.' },
  { id: 'aud-150-exercices', name: 'Oreille experte', icon: '🏆', xp: 60,
    description: 'Terminer 150 exercices auditifs.' },
  { id: 'aud-sequences', name: 'Maîtrise des séquences sonores', icon: '🎼', xp: 40,
    description: '50 exercices de logique/mémoire sonore avec au moins 75 % de réussite.' },
  { id: 'aud-serie-parfaite', name: 'Série parfaite', icon: '✨', xp: 40,
    description: 'Une session d’au moins 8 exercices sans aucune erreur.' },
  { id: 'aud-explorateur', name: 'Explorateur auditif', icon: '🧭', xp: 25,
    description: 'Essayer au moins 8 familles d’exercices auditifs.' },
  { id: 'aud-collectionneur', name: 'Collectionneur auditif', icon: '🗂️', xp: 60,
    description: 'Essayer les 15 familles du laboratoire auditif.' },
  { id: 'aud-regularite', name: 'Régularité auditive', icon: '📅', xp: 30,
    description: 'Des sessions auditives sur au moins 5 jours différents.' },
  { id: 'aud-memoire', name: 'Maîtrise de la mémoire auditive', icon: '🧠', xp: 40,
    description: '30 exercices de mémoire auditive avec au moins 75 % de réussite.' },
  { id: 'aud-rythme', name: 'Expert du rythme', icon: '🥁', xp: 40,
    description: '30 exercices de rythme avec au moins 75 % de réussite.' },
  { id: 'aud-evaluation', name: 'Évaluation contrôlée', icon: '🎯', xp: 25,
    description: 'Terminer une évaluation auditive contrôlée complète.' },
];

export function auditoryMetrics(state) {
  const clean = cleanAuditoryState(state);
  const sessions = [...clean.training, ...clean.evaluation]
    .filter((e) => !e.modified);
  const familyTotals = {};
  let exercises = 0;
  let perfectSeries = false;
  const days = new Set();
  for (const session of sessions) {
    exercises += session.scored;
    days.add(session.date.slice(0, 10));
    if (session.scored >= 8 && session.accuracy === 100) perfectSeries = true;
    for (const fam of session.families) {
      if (!familyTotals[fam.family]) {
        familyTotals[fam.family] = { total: 0, scoreSum: 0 };
      }
      familyTotals[fam.family].total += fam.total;
      familyTotals[fam.family].scoreSum += (fam.accuracy / 100) * fam.total;
    }
  }
  const familyAccuracy = (ids) => {
    let total = 0; let score = 0;
    for (const id of ids) {
      const bucket = familyTotals[id];
      if (bucket) { total += bucket.total; score += bucket.scoreSum; }
    }
    return { total, accuracy: total ? score / total : 0 };
  };
  return {
    sessions: sessions.length,
    trainingSessions: clean.training.filter((e) => !e.modified).length,
    evaluationSessions: clean.evaluation.filter((e) => !e.modified).length,
    exercises,
    familiesExplored: Object.keys(familyTotals).length,
    days: days.size,
    perfectSeries,
    sequences: familyAccuracy(['logique-sonore', 'memoire-immediate', 'memoire-travail']),
    memory: familyAccuracy(['memoire-immediate', 'memoire-travail', 'memoire-differee']),
    rhythm: familyAccuracy(['rythme']),
    familyTotals,
  };
}

export function evaluateAuditoryAchievements(state, now = new Date()) {
  const clean = cleanAuditoryState(state);
  const metrics = auditoryMetrics(clean);
  const conditions = {
    'aud-premiere-session': metrics.sessions >= 1,
    'aud-10-exercices': metrics.exercises >= 10,
    'aud-50-exercices': metrics.exercises >= 50,
    'aud-150-exercices': metrics.exercises >= 150,
    'aud-sequences': metrics.sequences.total >= 50
      && metrics.sequences.accuracy >= 0.75,
    'aud-serie-parfaite': metrics.perfectSeries,
    'aud-explorateur': metrics.familiesExplored >= 8,
    'aud-collectionneur': metrics.familiesExplored >= 15,
    'aud-regularite': metrics.days >= 5,
    'aud-memoire': metrics.memory.total >= 30
      && metrics.memory.accuracy >= 0.75,
    'aud-rythme': metrics.rhythm.total >= 30
      && metrics.rhythm.accuracy >= 0.75,
    'aud-evaluation': metrics.evaluationSessions >= 1,
  };
  const newlyUnlocked = [];
  for (const achievement of AUDITORY_ACHIEVEMENTS) {
    if (conditions[achievement.id]
      && !clean.achievements.unlocked[achievement.id]) {
      clean.achievements.unlocked[achievement.id] = now.toISOString();
      newlyUnlocked.push(achievement);
    }
  }
  return { state: clean, newlyUnlocked, metrics };
}

/* ================= Profil auditif personnel =================
   Entraînement et évaluation présentés séparément ; progression par
   apprentissage distinguée d'une capacité générale ; aucun
   diagnostic, aucune interprétation médicale. */

export function auditoryProfile(state) {
  const clean = cleanAuditoryState(state);
  const summarizeList = (list) => {
    const original = list.filter((e) => !e.modified);
    const modified = list.filter((e) => e.modified);
    const byFamily = {};
    for (const session of original) {
      for (const fam of session.families) {
        if (!byFamily[fam.family]) {
          byFamily[fam.family] = { total: 0, scoreSum: 0, sessions: 0 };
        }
        byFamily[fam.family].total += fam.total;
        byFamily[fam.family].scoreSum += (fam.accuracy / 100) * fam.total;
        byFamily[fam.family].sessions += 1;
      }
    }
    const families = AUDITORY_FAMILIES.map((family) => {
      const bucket = byFamily[family.id];
      return {
        family: family.id,
        name: family.name,
        short: family.short,
        total: bucket ? bucket.total : 0,
        accuracy: bucket && bucket.total
          ? Math.round((bucket.scoreSum / bucket.total) * 100) : null,
        level: clean.levels[family.id] || 2,
      };
    });
    const scoredFamilies = families.filter((f) => f.total >= 5
      && f.accuracy !== null);
    return {
      sessions: original.length,
      modifiedSessions: modified.length,
      exercises: original.reduce((a, e) => a + e.scored, 0),
      meanExperimentalScore: original.length
        ? Math.round(original.reduce((a, e) => a + e.experimentalScore, 0)
          / original.length)
        : null,
      families,
      strengths: [...scoredFamilies]
        .sort((a, b) => b.accuracy - a.accuracy).slice(0, 3),
      toWork: [...scoredFamilies]
        .sort((a, b) => a.accuracy - b.accuracy).slice(0, 3),
      history: original.slice(0, 20),
    };
  };
  return {
    training: summarizeList(clean.training),
    evaluation: summarizeList(clean.evaluation),
    xp: clean.xp,
    achievementsUnlocked: Object.keys(clean.achievements.unlocked).length,
    achievementsTotal: AUDITORY_ACHIEVEMENTS.length,
    disclaimer: AUDITORY_DISCLAIMER,
    learningNote: 'Progresser en entraînement peut refléter '
      + 'l’apprentissage des exercices : ce n’est pas la preuve d’une '
      + 'amélioration d’une capacité cognitive générale.',
  };
}

/* Fusion de deux états auditifs (synchronisation compte) : union
   des sessions par identifiant dans chaque historique séparé,
   usage au maximum, succès en union. Ne mélange jamais
   entraînement et évaluation. */
export function mergeAuditoryStates(a, b) {
  const left = cleanAuditoryState(a);
  const right = cleanAuditoryState(b);
  const mergeList = (x, y) => {
    const byId = new Map();
    for (const entry of [...x, ...y]) {
      if (!byId.has(entry.id)) byId.set(entry.id, entry);
    }
    return [...byId.values()]
      .sort((p, q) => Date.parse(q.date) - Date.parse(p.date))
      .slice(0, 200);
  };
  const usage = { ...left.usage };
  for (const [key, value] of Object.entries(right.usage)) {
    usage[key] = Math.max(usage[key] || 0, value);
  }
  const xpByDay = { ...left.xpByDay };
  for (const [key, value] of Object.entries(right.xpByDay)) {
    xpByDay[key] = Math.max(xpByDay[key] || 0, value);
  }
  return cleanAuditoryState({
    version: AUDITORY_VERSION,
    training: mergeList(left.training, right.training),
    evaluation: mergeList(left.evaluation, right.evaluation),
    usage,
    levels: { ...left.levels, ...right.levels },
    achievements: {
      unlocked: {
        ...left.achievements.unlocked, ...right.achievements.unlocked,
      },
    },
    xp: Math.max(left.xp, right.xp),
    xpByDay,
    settings: right.settings.audioChecked ? right.settings : left.settings,
  });
}
