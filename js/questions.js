// Registre, validation et instanciation des questions.
// Les banques mémoire/vitesse sont des définitions générées aléatoirement
// à chaque passage ; les autres sont des questions fixes.
import { BANKS } from './data/index.js';
import { extendedBank } from './data/extended.js';
import { instantiateExtended } from './generators-extended.js';
import { FAMILIES, LEVELS, modeConfig, servedLevels } from './config.js';
import { matrixDefinitions, instantiateMatrix } from './matrix-generator.js';
import { loadCustomQuestions, customToDefinition } from './custom-questions.js';
import { memoryAdvancedBank, buildDeferredPlan, instantiateMemoryAdvanced } from './data/memory-advanced.js';
import { attentionBank, instantiateAttention } from './data/attention.js';
import { spatialExpertBank, instantiateSpatialExpert } from './data/spatial-expert.js';
import { speedExtendedBank, instantiateSpeedExtended } from './data/speed-extended.js';

// Version de la banque d'items. Incrémentée lors de l'adaptation
// culturelle haïtienne du 2026-12-20 (gourdes, prénoms, contextes ;
// ids stables, montants/réponses des items d'argent ajustés — voir
// AUDIT.md §7). Enregistrée dans chaque entrée d'historique pour la
// comparabilité ; les anciennes entrées sans ce champ restent valides.
export const ITEM_BANK_VERSION = '2026-12-20-ht-spatial-vitesse'; // renfort Vitesse : +32 définitions spd-21..52 (domaine speed)

export function validateBank(familyId, bank) {
  const errors = [];
  const seen = new Set();
  if (!Array.isArray(bank) || !bank.length) return [`Banque ${familyId} vide ou invalide`];
  for (const q of bank) {
    const at = `${familyId}/${q.id || '?'}`;
    if (!q.id) errors.push(`${at}: id manquant`);
    if (seen.has(q.id)) errors.push(`${at}: id en double`);
    seen.add(q.id);
    if (!q.prompt) errors.push(`${at}: consigne manquante`);
    if (!q.explanation) errors.push(`${at}: explication manquante`);
    if (!LEVELS.includes(q.level)) errors.push(`${at}: niveau invalide « ${q.level} »`);
    if (!q.category) errors.push(`${at}: catégorie manquante`);
    if (['mcq', 'figure', 'multi'].includes(q.type)) {
      if (!Array.isArray(q.choices) || q.choices.length < 2) errors.push(`${at}: choix insuffisants`);
      else if (q.type === 'multi') {
        if (!Array.isArray(q.answer) || !q.answer.length ||
            q.answer.some((i) => i < 0 || i >= q.choices.length)) {
          errors.push(`${at}: réponse multiple invalide`);
        }
      } else if (typeof q.answer !== 'number' || q.answer < 0 || q.answer >= q.choices.length) {
        errors.push(`${at}: bonne réponse hors des choix`);
      }
    }
    if (q.type === 'numeric' && typeof q.answer !== 'number') errors.push(`${at}: réponse numérique absente`);
    if (q.type === 'text' && (!Array.isArray(q.accepted) || !q.accepted.length)) errors.push(`${at}: réponses texte acceptées absentes`);
    if (['memory', 'speed', 'extended', 'matrix-gen'].includes(q.type) && !q.generator) errors.push(`${at}: générateur absent`);
    if (q.type === 'extended' && !(q.params && q.params.kind)) errors.push(`${at}: params.kind absent (banque étendue)`);
  }
  return errors;
}

export function loadBanks() {
  const banks = {};
  for (const fam of FAMILIES) {
    // Banque de base + banque étendue (étape 14), ids stables et uniques.
    const bank = [...(BANKS[fam.id] || []),
      ...extendedBank.filter((q) => q.family === fam.id),
      // Étape 27 : matrices générées algorithmiquement (unicité validée).
      ...(fam.id === 'reasoning' ? matrixDefinitions() : []),
      // Étape 36 : raisonnement abstrait et spatial expert (75 définitions).
      ...(fam.id === 'reasoning' ? spatialExpertBank : []),
      // Étape 34 : mémoire avancée hors groupes différés (jamais servis seuls).
      ...(fam.id === 'memory' ? memoryAdvancedBank.filter((q) => !q.deferredGroup) : []),
      // Étape 35 : attention/flexibilité (famille vitesse, domaines speed/logic).
      ...(fam.id === 'speed' ? attentionBank : []),
      // Renfort Vitesse : 32 définitions générées (spd-21..52, domaine speed).
      ...(fam.id === 'speed' ? speedExtendedBank : [])];
    const errors = validateBank(fam.id, bank);
    if (errors.length) {
      // Une banque invalide est ignorée plutôt que de bloquer l'app.
      console.warn(`Banque ${fam.id} ignorée :`, errors);
      banks[fam.id] = [];
    } else {
      banks[fam.id] = bank;
    }
  }
  return banks;
}

export const banks = loadBanks();

export function bankSize(familyId, mode = 'adult') {
  const levels = modeConfig(mode).levels;
  return (banks[familyId] || []).filter((q) => levels.includes(q.level)).length;
}

export function totalBankSize(mode = 'adult') {
  return FAMILIES.reduce((sum, f) => sum + bankSize(f.id, mode), 0);
}

/* ---------- Étape 11 : métadonnées de la banque intelligente ----------
   Chaque question exposée au moteur porte : catégorie cognitive (domain),
   sous-catégorie, difficulté, type de réponse, durée recommandée, barème
   (points), explication, identifiant unique stable. L'historique
   d'utilisation (fois vue/réussie) vit dans localStorage (storage.js).
   Banque extensible : ajouter des définitions dans js/data/*.js ou
   js/data/extended.js (générateurs paramétrés) suffit ; ne jamais
   réutiliser ni modifier un id existant pour ne pas invalider
   l'historique des utilisateurs. */
const LEVEL_POINTS = { Facile: 1, 'Intermédiaire': 2, Difficile: 3, Expert: 4 };
const TYPE_SECONDS = {
  mcq: 45, figure: 60, multi: 60, numeric: 60, text: 45,
  sequence: 30, positions: 30, 'speed-choice': 12, memory: 30, speed: 12,
};

export function questionMetadata(q) {
  return {
    subcategory: q.subcategory || q.category,
    responseType: q.type,
    recommendedSec: q.recommendedSec || TYPE_SECONDS[q.type] || 45,
    points: q.points || LEVEL_POINTS[q.level] || 1,
    version: q.version || 1,
  };
}

function withMetadata(instance) {
  return { ...instance, ...questionMetadata(instance) };
}

/* ---------- Génération aléatoire (mémoire / vitesse) ---------- */

const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function sampleUnique(pool, n) {
  return shuffle(pool).slice(0, n);
}

const WORDS = ['arbre', 'maison', 'chat', 'soleil', 'livre', 'porte', 'fleur', 'train',
  'pomme', 'chaise', 'rivière', 'école', 'montagne', 'oiseau', 'jardin', 'fenêtre'];

function genMemory(q) {
  const p = q.params || {};
  const base = { ...q };
  if (q.generator === 'span') {
    let chars;
    if (p.alphabet === 'letters') {
      chars = Array.from({ length: p.length }, () => 'BCDFGHJKLMNPRSTV'[rand(16)]);
    } else if (p.alphabet === 'mixed') {
      chars = Array.from({ length: p.length }, (_, i) =>
        i % 2 === 0 ? String(rand(10)) : 'BCDFGHJKLMNPRSTV'[rand(16)]);
    } else {
      chars = Array.from({ length: p.length }, () => String(rand(10)));
    }
    const shown = chars.join('');
    const answer = p.direction === 'backward' ? [...chars].reverse().join('') : shown;
    return {
      ...base, type: 'sequence',
      stimulusText: chars.join('  '),
      showMs: 900 * p.length + 1200,
      answer,
      explanation: `${q.explanation} Séquence présentée : ${shown}. Réponse attendue : ${answer}.`,
    };
  }
  if (q.generator === 'words') {
    const words = sampleUnique(WORDS, p.count);
    return {
      ...base, type: 'sequence',
      stimulusText: words.join('  ·  '),
      showMs: 1400 * p.count + 1200,
      answer: words.join(' '),
      explanation: `${q.explanation} Mots présentés : ${words.join(', ')}.`,
    };
  }
  if (q.generator === 'positions') {
    const cells = p.grid * p.grid;
    const lit = sampleUnique(Array.from({ length: cells }, (_, i) => i), p.count)
      .sort((a, b) => a - b);
    return {
      ...base, type: 'positions',
      stimulusGrid: { grid: p.grid, lit },
      showMs: 700 * p.count + 1500,
      answer: lit,
    };
  }
  if (q.generator === 'manipulation') {
    const nums = Array.from({ length: p.count }, () => 1 + rand(p.max || 9));
    let answer;
    let type = 'numeric';
    if (p.operation === 'sum') answer = nums.reduce((a, b) => a + b, 0);
    else if (p.operation === 'sum-plus-one') answer = nums.reduce((a, b) => a + b + 1, 0);
    else if (p.operation === 'sorted') {
      answer = [...nums].sort((a, b) => a - b).join('');
      type = 'sequence';
    }
    return {
      ...base, type,
      stimulusText: nums.join('   '),
      showMs: 1100 * p.count + 1200,
      answer,
      explanation: `${q.explanation} Nombres présentés : ${nums.join(', ')}. Réponse : ${answer}.`,
    };
  }
  return base;
}

const SYMBOL_SHAPES = ['circle', 'square', 'triangle', 'diamond', 'pentagon', 'hexagon', 'star', 'cross', 'heart', 'arrow'];
function randomSymbol() {
  return {
    kind: 'shape',
    shape: pick(SYMBOL_SHAPES),
    fill: pick(['solid', 'outline', 'half']),
    rotation: pick([0, 0, 0, 45, 90, 180]),
  };
}
const figKey = (f) => JSON.stringify(f);
function distinctSymbols(n) {
  const out = [];
  const seen = new Set();
  let guard = 0;
  while (out.length < n && guard++ < 500) {
    const s = randomSymbol();
    if (!seen.has(figKey(s))) { seen.add(figKey(s)); out.push(s); }
  }
  return out;
}
function mutate(fig) {
  const copy = { ...fig };
  const what = pick(['fill', 'rotation', 'shape']);
  if (what === 'fill') copy.fill = pick(['solid', 'outline', 'half'].filter((f) => f !== fig.fill));
  else if (what === 'rotation') copy.rotation = ((fig.rotation || 0) + pick([45, 90, 180])) % 360;
  else copy.shape = pick(SYMBOL_SHAPES.filter((s) => s !== fig.shape));
  return copy;
}

function genSpeed(q) {
  const p = q.params || {};
  const base = { ...q, type: 'speed-choice' };
  if (q.generator === 'symbol-search') {
    const target = randomSymbol();
    const present = Math.random() < 0.5;
    const others = distinctSymbols(p.options).filter((s) => figKey(s) !== figKey(target));
    const row = shuffle(present ? [target, ...others.slice(0, p.options - 1)] : others.slice(0, p.options));
    return {
      ...base,
      stimulus: { kind: 'target-row', target, row },
      choices: [{ label: 'Oui, il est présent' }, { label: 'Non, il est absent' }],
      answer: present ? 0 : 1,
      explanation: `${q.explanation} Le symbole cible ${present ? 'était bien présent' : 'était absent'}.`,
    };
  }
  if (q.generator === 'compare') {
    const group = p.complexity >= 4;
    const make = () => (group
      ? { kind: 'row', items: distinctSymbols(3) }
      : randomSymbol());
    const a = make();
    const same = Math.random() < 0.5;
    let b;
    if (same) b = JSON.parse(JSON.stringify(a));
    else if (group) {
      b = JSON.parse(JSON.stringify(a));
      b.items[rand(3)] = mutate(b.items[rand(3)]);
      if (figKey(b) === figKey(a)) b.items[0] = mutate(b.items[0]);
    } else b = mutate(a);
    return {
      ...base,
      stimulus: { kind: 'pair', a, b },
      choices: [{ label: 'Identiques' }, { label: 'Différentes' }],
      answer: same ? 0 : 1,
      explanation: `${q.explanation} Les figures étaient ${same ? 'identiques' : 'différentes'}.`,
    };
  }
  if (q.generator === 'symbol-digit') {
    const symbols = distinctSymbols(p.pairs);
    const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, p.pairs);
    const pairs = symbols.map((figure, i) => ({ figure, digit: digits[i] }));
    const target = pick(pairs);
    const wrong = shuffle(digits.filter((d) => d !== target.digit)).slice(0, 3);
    const options = shuffle([target.digit, ...wrong]);
    return {
      ...base,
      stimulus: { kind: 'code', pairs, target: target.figure },
      choices: options.map((d) => ({ label: String(d) })),
      answer: options.indexOf(target.digit),
      explanation: `${q.explanation} Le symbole correspondait au chiffre ${target.digit}.`,
    };
  }
  if (q.generator === 'count-target') {
    const side = Math.round(Math.sqrt(p.grid));
    const target = randomSymbol();
    const count = 1 + rand(Math.max(2, Math.floor(p.grid / 4)));
    const others = distinctSymbols(6).filter((s) => figKey(s) !== figKey(target));
    const cells = shuffle([
      ...Array.from({ length: count }, () => target),
      ...Array.from({ length: p.grid - count }, () => pick(others)),
    ]);
    const options = shuffle([...new Set([count, count + 1, Math.max(0, count - 1), count + 2])]).slice(0, 4);
    if (!options.includes(count)) options[0] = count;
    return {
      ...base,
      stimulus: { kind: 'count-grid', target, cells, cols: side },
      choices: options.map((n) => ({ label: String(n) })),
      answer: options.indexOf(count),
      explanation: `${q.explanation} Le symbole cible apparaissait ${count} fois.`,
    };
  }
  if (q.generator === 'match-pair') {
    const model = randomSymbol();
    const distractors = [];
    const seen = new Set([figKey(model)]);
    let guard = 0;
    while (distractors.length < p.options - 1 && guard++ < 200) {
      const d = mutate(model);
      if (!seen.has(figKey(d))) { seen.add(figKey(d)); distractors.push(d); }
    }
    const options = shuffle([model, ...distractors]);
    return {
      ...base,
      stimulus: { kind: 'model', model },
      choices: options.map((figure) => ({ figure })),
      answer: options.findIndex((f) => figKey(f) === figKey(model)),
    };
  }
  if (q.generator === 'odd-one-fast') {
    const common = randomSymbol();
    const odd = mutate(common);
    const options = shuffle([odd, ...Array.from({ length: p.options - 1 }, () => ({ ...common }))]);
    return {
      ...base,
      choices: options.map((figure) => ({ figure })),
      answer: options.findIndex((f) => figKey(f) === figKey(odd)),
    };
  }
  return base;
}

export function instantiate(question) {
  // Une instance déjà générée est FIGÉE : la ré-instancier (re-rendu,
  // reprise de session, double appel) ne doit jamais régénérer une
  // autre séquence que celle affichée à l'utilisateur.
  if (question.instantiated) return JSON.parse(JSON.stringify(question));
  let instance;
  if (question.generator === 'memory-advanced') {
    instance = instantiateMemoryAdvanced(question);
  } else if (question.generator === 'spatial-expert') {
    instance = instantiateSpatialExpert(question);
  } else if (question.generator === 'attention') {
    instance = instantiateAttention(question);
  } else if (question.generator === 'speed-extended') {
    instance = instantiateSpeedExtended(question);
  } else if (question.generator === 'matrix' || question.type === 'matrix-gen') {
    instance = instantiateMatrix(question);
  } else if (question.generator === 'extended' || question.type === 'extended') {
    instance = instantiateExtended(question);
  } else if (question.family === 'memory') instance = genMemory(question);
  else if (question.family === 'speed') instance = genSpeed(question);
  else instance = JSON.parse(JSON.stringify(question));
  instance = withMetadata(instance);
  instance.instantiated = true;
  return instance;
}

/* ---------- Étape 11 : sélection aléatoire intelligente ----------
   Pondération par question :
   - jamais vue : poids fort (×4) ; déjà vue : décroissance 1/(1+fois vue),
     pénalité supplémentaire si vue récemment (< 24 h) ;
   - proximité du niveau cible (issu des performances précédentes du
     domaine, ou progression standard) ;
   - diversité des sous-catégories pendant le tirage (pénalité si la
     sous-catégorie est déjà représentée dans la sélection).
   Tirage sans remise : aucune répétition dans un même test. */

export function performanceByDomain(history = []) {
  const out = {};
  for (const entry of history) {
    // Étape 44 : non verbal analysé séparément, hors sélection adaptative générale.
    if (entry.kind === 'nonverbal' || entry.kind === 'dual-task') continue;
    for (const d of entry.profile || []) {
      if (!d.total) continue;
      out[d.id] = out[d.id] || { correct: 0, total: 0 };
      out[d.id].correct += d.correct;
      out[d.id].total += d.total;
    }
  }
  for (const v of Object.values(out)) {
    v.percent = v.total ? Math.round((v.correct / v.total) * 100) : null;
  }
  return out;
}

// Niveau cible selon les performances passées dans le domaine.
export function targetLevelIndex(percent, levels) {
  if (percent === null || percent === undefined) return 0;
  const ratio = percent >= 85 ? 1 : percent >= 65 ? 0.66 : percent >= 45 ? 0.33 : 0;
  return Math.min(levels.length - 1, Math.round(ratio * (levels.length - 1)));
}

function domainOfDef(q) {
  if (q.domain) return q.domain;
  return { reasoning: 'logic', numeric: 'numeric', verbal: 'verbal', memory: 'memory', speed: 'speed' }[q.family] || 'logic';
}

export function questionWeight(q, { usage = {}, targetLevel = null, pickedSubcategories = {} } = {}) {
  const u = usage[q.id];
  let w = u && u.seen ? 1 / (1 + u.seen) : 4;
  if (u && u.lastSeenAt && Date.now() - new Date(u.lastSeenAt).getTime() < 86400000) w *= 0.35;
  if (targetLevel !== null && targetLevel !== undefined) {
    const dist = Math.abs(LEVELS.indexOf(q.level) - targetLevel);
    w *= [1, 0.35, 0.08, 0.02][Math.min(dist, 3)];
  }
  const sub = q.subcategory || q.category;
  const already = pickedSubcategories[sub] || 0;
  if (already) w *= Math.pow(0.45, already);
  return Math.max(w, 0.001);
}

export function smartSelect(pool, n, options = {}) {
  const { usage = {}, targetLevel = null, excludeIds = new Set(), rng = Math.random } = options;
  const candidates = pool.filter((q) => !excludeIds.has(q.id));
  const picked = [];
  const pickedSubcategories = {};
  const remaining = [...candidates];
  while (picked.length < n && remaining.length) {
    const weights = remaining.map((q) =>
      questionWeight(q, { usage, targetLevel, pickedSubcategories }));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rng() * total;
    let idx = 0;
    while (idx < remaining.length - 1 && r > weights[idx]) { r -= weights[idx]; idx += 1; }
    const [chosen] = remaining.splice(idx, 1);
    picked.push(chosen);
    const sub = chosen.subcategory || chosen.category;
    pickedSubcategories[sub] = (pickedSubcategories[sub] || 0) + 1;
  }
  return picked;
}

/* Étape 26 : questions personnalisées (éditeur). Elles ne rejoignent
   les évaluations que si l'utilisateur l'a explicitement activé
   (options.includeCustom, décidé par app.js) ; l'entraînement les
   inclut toujours. Elles portent custom:true et sont comptées dans
   l'entrée d'historique pour la comparabilité. */
export function customDefinitions() {
  try {
    return loadCustomQuestions().map(customToDefinition).filter(Boolean);
  } catch {
    return [];
  }
}

function poolFor(familyId, mode, difficultyMode, domain = null, includeCustom = false) {
  const levels = servedLevels(mode, difficultyMode);
  const base = banks[familyId] || [];
  const pool = includeCustom
    ? [...base, ...customDefinitions().filter((q) => q.family === familyId)]
    : base;
  return pool.filter((q) =>
    levels.includes(q.level) && (!domain || domainOfDef(q) === domain));
}

function sortByLevel(questions) {
  return [...questions].sort((a, b) =>
    LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
}

// Nombre de questions servies pour un test par famille (la banque est
// désormais beaucoup plus grande que ce qu'un test doit contenir).
export function familyTestCount(mode = 'adult') {
  return mode === 'child' ? 10 : 16;
}

export function questionsForFamily(familyId, mode = 'adult', options = {}) {
  const difficultyMode = options.difficultyMode || 'standard';
  const levels = servedLevels(mode, difficultyMode);
  let pool = poolFor(familyId, mode, difficultyMode, null, options.includeCustom === true);
  // Adaptatif : on démarre accessible, la réserve fournit les niveaux
  // supérieurs au fil des réussites.
  if (difficultyMode === 'adaptive') {
    pool = pool.filter((q) => LEVELS.indexOf(q.level) <= 1);
  }
  const n = options.count || familyTestCount(mode);
  const perf = (options.performance || {})[domainOfDef({ family: familyId })];
  const target = difficultyMode === 'expert'
    ? LEVELS.indexOf(levels[levels.length - 1])
    : targetLevelIndex(perf ? perf.percent : null, LEVELS);
  const picked = smartSelect(pool, Math.min(n, pool.length),
    { usage: options.usage || {}, targetLevel: target });
  const ordered = difficultyMode === 'standard' ? sortByLevel(picked) : picked;
  return ordered.map(instantiate);
}

export function questionsForParcours(parcours, mode = 'adult', options = {}) {
  const difficultyMode = options.difficultyMode || 'standard';
  const cfg = modeConfig(mode);
  const levels = servedLevels(mode, difficultyMode);
  const out = [];
  const usedIds = new Set();
  for (const [familyId, count] of Object.entries(parcours.plan)) {
    let pool = poolFor(familyId, mode, difficultyMode, null, options.includeCustom === true);
    if (difficultyMode === 'adaptive') {
      pool = pool.filter((q) => LEVELS.indexOf(q.level) <= 1);
    }
    const n = Math.max(1, Math.round(count * cfg.questionScale));
    const perf = (options.performance || {})[domainOfDef({ family: familyId })];
    const target = difficultyMode === 'expert'
      ? LEVELS.indexOf(levels[levels.length - 1])
      : targetLevelIndex(perf ? perf.percent : null, LEVELS);
    let picked = smartSelect(pool, Math.min(n, pool.length),
      { usage: options.usage || {}, targetLevel: target, excludeIds: usedIds });
    // Le domaine Intelligence spatiale doit toujours être couvert quand
    // le raisonnement visuel fait partie du parcours.
    if (familyId === 'reasoning' && n >= 2 && !picked.some((q) => q.domain === 'spatial')) {
      const spatialPool = pool.filter((q) => q.domain === 'spatial' && !usedIds.has(q.id));
      const spatial = smartSelect(spatialPool, 1, { usage: options.usage || {} })[0];
      if (spatial) picked = [...picked.slice(0, -1), spatial];
    }
    picked.forEach((q) => usedIds.add(q.id));
    out.push(...(difficultyMode === 'standard' ? sortByLevel(picked) : picked));
  }
  return out.map(instantiate);
}

/* Réserve pour le moteur adaptatif (étape 12) : définitions non encore
   utilisées, instanciées à la demande lors d'un échange de question. */
export function reserveDefinitions(mode = 'adult', difficultyMode = 'adaptive', excludeIds = new Set(), includeCustom = false) {
  const levels = servedLevels(mode, difficultyMode === 'expert' ? 'expert' : 'standard');
  const out = [];
  const custom = includeCustom ? customDefinitions() : [];
  for (const fam of FAMILIES) {
    for (const q of [...(banks[fam.id] || []), ...custom.filter((c) => c.family === fam.id)]) {
      if (levels.includes(q.level) && !excludeIds.has(q.id)) out.push(q);
    }
  }
  return out;
}

/* ---------- Étape 15 : construction d'une évaluation approfondie ----------
   Sections par domaine dans un ordre anti-fatigue, exercices
   d'entraînement non notés en tête (practice: true, exclus du scoring),
   transitions/pauses gérées par le moteur entre sections. */
export function buildEvaluation(evaluation, mode = 'adult', options = {}) {
  const difficultyMode = options.difficultyMode || 'standard';
  const cfg = modeConfig(mode);
  const usedIds = new Set();
  const pickFrom = (familyId, domain, count) => {
    let pool = poolFor(familyId, mode, difficultyMode, domain, options.includeCustom === true);
    if (difficultyMode === 'adaptive') {
      pool = pool.filter((q) => LEVELS.indexOf(q.level) <= 1);
    }
    const perf = (options.performance || {})[domain];
    const levels = servedLevels(mode, difficultyMode);
    const target = difficultyMode === 'expert'
      ? LEVELS.indexOf(levels[levels.length - 1])
      : targetLevelIndex(perf ? perf.percent : null, LEVELS);
    const picked = smartSelect(pool, Math.min(count, pool.length),
      { usage: options.usage || {}, targetLevel: target, excludeIds: usedIds });
    picked.forEach((q) => usedIds.add(q.id));
    return (difficultyMode === 'standard' ? sortByLevel(picked) : picked).map(instantiate);
  };

  // Entraînement : questions faciles, non notées, domaines variés.
  const practicePool = [
    ...poolFor('reasoning', mode, 'standard', 'logic'),
    ...poolFor('verbal', mode, 'standard', 'verbal'),
    ...poolFor('numeric', mode, 'standard', 'numeric'),
  ].filter((q) => q.level === 'Facile');
  const practice = smartSelect(practicePool, evaluation.practice || 2,
    { usage: {}, excludeIds: usedIds })
    .map((q) => ({ ...instantiate(q), practice: true }));
  practice.forEach((q) => usedIds.add(q.id));

  const sections = evaluation.sections.map((section) => {
    const count = Math.max(1, Math.round(section.count * cfg.questionScale));
    return {
      domain: section.domain,
      family: section.family,
      questions: pickFrom(section.family, section.domain, count),
    };
  }).filter((s) => s.questions.length);

  const questions = [...practice];
  const sectionStarts = [];
  sections.forEach((section, si) => {
    sectionStarts.push({ index: questions.length, domain: section.domain, family: section.family, section: si });
    section.questions.forEach((q) => questions.push({ ...q, section: si }));
  });
  return { practiceCount: practice.length, sections, sectionStarts, questions };
}

/* Étape 12 : règle adaptative pure (testable hors DOM).
   2 réussites consécutives → +1 niveau ; 2 erreurs → −1 niveau ;
   borné, jamais plus d'un niveau à la fois. */
export function adaptiveStep(state, correct, levels) {
  const next = { ...state };
  if (correct) { next.streakCorrect += 1; next.streakWrong = 0; }
  else { next.streakWrong += 1; next.streakCorrect = 0; }
  let reason = null;
  if (next.streakCorrect >= 2 && next.levelIdx < levels.length - 1) {
    next.levelIdx += 1; next.streakCorrect = 0; reason = 'réussites répétées';
  } else if (next.streakWrong >= 2 && next.levelIdx > 0) {
    next.levelIdx -= 1; next.streakWrong = 0; reason = 'erreurs répétées';
  }
  return { state: next, reason };
}

/* ---------- Étapes 34-35 : batterie Mémoire & attention ----------
   Séquence : présentation différée -> interférences (autres types de
   mémoire + attention) -> rappel libre -> reconnaissance -> reste.
   L'attention soutenue est dépliée essai par essai pour mesurer
   omissions et fausses détections. Radar 6 axes inchangé : mémoire ->
   domaine memory, sélective/soutenue -> speed, flexibilité -> logic. */
export function expandSustainedBlock(def) {
  const trials = (def.params && def.params.trials) || [];
  return trials.map((t, i) => ({
    id: `${def.id}-t${i + 1}`, family: 'speed', domain: 'speed',
    category: def.category, subcategory: def.subcategory,
    level: def.level, type: 'mcq',
    prompt: `${def.params.trialPrompt || 'Cible ou pas ?'}\n${t.stimulus}`,
    choices: ['Cible', 'Pas cible'], answer: t.isTarget ? 0 : 1,
    explanation: def.explanation, attentionModule: 'sustained',
    isTarget: t.isTarget === true, recommendedSec: 5, points: 1,
    generator: 'attention', instantiated: true,
  }));
}

export function buildMemoryAttentionBattery(mode = 'adult') {
  const levels = modeConfig(mode).levels;
  const mem = memoryAdvancedBank.filter((q) => !q.deferredGroup && levels.includes(q.level));
  const att = attentionBank.filter((q) => levels.includes(q.level));
  const byType = new Map();
  for (const q of mem) {
    const key = q.memoryType || q.subcategory;
    if (!byType.has(key)) byType.set(key, q);
  }
  const memPicked = [...byType.values()];
  const selective = att.filter((q) => q.attentionModule === 'selective').slice(0, 4);
  const flexibility = att.filter((q) => q.attentionModule === 'flexibility').slice(0, 4);
  const sustainedDef = att.find((q) => q.attentionModule === 'sustained');
  const sustained = sustainedDef ? expandSustainedBlock(sustainedDef).slice(0, mode === 'child' ? 12 : 20) : [];
  const groupId = mode === 'child' ? 'memadv-def-a' : 'memadv-def-b';
  const interference = [...memPicked.slice(0, 4), ...selective.slice(0, 2)];
  const plan = buildDeferredPlan(groupId, { interferencePool: interference });
  const steps = plan.steps || plan;
  const deferred = steps.map((step) => {
    const def = step.definition || step.question || step;
    return instantiate(def);
  });
  const rest = [...memPicked.slice(4), ...selective.slice(2), ...flexibility, ...sustained]
    .map((q) => (q.instantiated ? q : instantiate(q)));
  const seen = new Set();
  const questions = [...deferred, ...rest].filter((q) => {
    if (!q || !q.id || seen.has(q.id)) return false;
    seen.add(q.id); return true;
  });
  return { questions, deferredGroup: groupId };
}
