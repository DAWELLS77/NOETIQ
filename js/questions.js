// Registre, validation et instanciation des questions.
// Les banques mémoire/vitesse sont des définitions générées aléatoirement
// à chaque passage ; les autres sont des questions fixes.
import { BANKS } from './data/index.js';
import { FAMILIES, LEVELS, modeConfig } from './config.js';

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
    if (['memory', 'speed'].includes(q.type) && !q.generator) errors.push(`${at}: générateur absent`);
  }
  return errors;
}

export function loadBanks() {
  const banks = {};
  for (const fam of FAMILIES) {
    const bank = BANKS[fam.id];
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
  if (question.family === 'memory') instance = genMemory(question);
  else if (question.family === 'speed') instance = genSpeed(question);
  else instance = JSON.parse(JSON.stringify(question));
  instance.instantiated = true;
  return instance;
}

/* ---------- Sélection des questions d'un test ---------- */

function spreadPick(sorted, n) {
  if (n >= sorted.length) return [...sorted];
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(sorted[Math.floor((i * sorted.length) / n)]);
  }
  return out;
}

export function questionsForFamily(familyId, mode = 'adult') {
  const levels = modeConfig(mode).levels;
  return (banks[familyId] || [])
    .filter((q) => levels.includes(q.level))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level))
    .map(instantiate);
}

export function questionsForParcours(parcours, mode = 'adult') {
  const cfg = modeConfig(mode);
  const levels = cfg.levels;
  const out = [];
  for (const [familyId, count] of Object.entries(parcours.plan)) {
    const pool = (banks[familyId] || [])
      .filter((q) => levels.includes(q.level))
      .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
    const n = Math.max(1, Math.round(count * cfg.questionScale));
    const picked = spreadPick(pool, n);
    // Le domaine Intelligence spatiale doit toujours être couvert quand
    // le raisonnement visuel fait partie du parcours.
    if (familyId === 'reasoning' && n >= 2 && !picked.some((q) => q.domain === 'spatial')) {
      const spatial = pool.find((q) => q.domain === 'spatial' && !picked.includes(q));
      if (spatial) picked[picked.length - 1] = spatial;
    }
    out.push(...picked.map(instantiate));
  }
  return out;
}
