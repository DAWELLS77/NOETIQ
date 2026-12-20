// Étape 27 — Générateur intelligent de matrices 3×3 (module PUR).
//
// Aucun import, aucun DOM : le hasard est injectable (rng), ce qui rend le
// module testable sous Node et réutilisable par le moteur de questions,
// l'atelier (js/views-matrix.js) ou un futur audit.
// Exercices 100 % originaux : règles génériques (distribution, progression,
// alternance, superposition…), aucun item repris d'un test existant
// (ni Raven, ni WAIS/WISC), aucun score ni QI associé.
//
// MODÈLE INTERNE D'UNE CELLULE (documenté, libre mais stable) :
//   { elements: [ { slot, shape, fill, color, rotation, size }, … ] }
//   - slot     : null = élément centré unique ; 0..3 = mini-quadrillage 2×2
//                (0 haut-gauche, 1 haut-droite, 2 bas-gauche, 3 bas-droite).
//   - shape    : 'circle|square|triangle|diamond|pentagon|hexagon|star|
//                 cross|arrow|heart'
//   - fill     : 'solid|outline|half|dots'
//   - color    : '#rrggbb'
//   - rotation : degrés (sens horaire, comme le SVG de ui.js)
//   - size     : 0,5..1 (relatif à la cellule ou au quadrant du slot)
// Tous les éléments d'une cellule partagent shape/fill/color/rotation/size ;
// seuls les slots varient. Les attributs scalaires d'une cellule sont donc
// ceux de elements[0], sa quantité est elements.length et ses positions
// l'ensemble des slots. C'est ce modèle que validateMatrix() vérifie.
//
// RENDU (figureSVG de ui.js) :
//   - 1 élément centré  -> { kind:'shape', shape, fill, rotation, count:1,
//                            size, color }
//   - sinon             -> { kind:'composite', items:[ { kind:'shape', …,
//                            count:1, slot }, … ] }
// Géométrie contenue : au plus 4 éléments, size ≤ 1, slots dans 0..3.
//
// GARANTIE D'UNICITÉ : generateMatrix() construit la grille par les règles,
// fabrique des distracteurs violant (quand c'est possible) une seule règle,
// puis vérifie avec validateMatrix() qu'exactement un choix satisfait
// TOUTES les règles et que c'est la réponse. Sinon il régénère (plafond
// d'essais, puis repli sûr déterministe).

/* ---------- Constantes publiques ---------- */

export const MATRIX_LEVELS = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];

// Nombre de règles combinées par niveau (Expert : 3 ou 4, dont toujours
// une superposition ou une rotation).
export const MATRIX_COMPLEXITIES = [
  { level: 'Facile', ruleCount: 1, minRules: 1, maxRules: 1,
    description: 'Une seule règle simple à repérer.' },
  { level: 'Intermédiaire', ruleCount: 2, minRules: 2, maxRules: 2,
    description: 'Deux règles combinées sur des attributs différents.' },
  { level: 'Difficile', ruleCount: 3, minRules: 3, maxRules: 3,
    description: 'Trois règles combinées, dont des transformations.' },
  { level: 'Expert', ruleCount: 4, minRules: 3, maxRules: 4,
    description: 'Trois ou quatre règles, dont une superposition ou une rotation.' },
];

// Catalogue des règles implémentées (8 types distincts).
// id = identifiant stable accepté par le paramètre `rules` de generateMatrix.
export const MATRIX_RULE_TYPES = [
  { id: 'shape-distribution', type: 'distribution', attribute: 'shape',
    label: 'Distribution des formes : chaque ligne contient les trois mêmes formes, chacune une fois.' },
  { id: 'color-distribution', type: 'distribution', attribute: 'color',
    label: 'Distribution des couleurs : chaque ligne contient les trois mêmes couleurs, chacune une fois.' },
  { id: 'fill-distribution', type: 'distribution', attribute: 'fill',
    label: 'Distribution des remplissages : chaque ligne contient les trois mêmes remplissages, chacun une fois.' },
  { id: 'color-constant', type: 'constant', attribute: 'color',
    label: 'Couleur constante par ligne : une couleur par ligne, différente d’une ligne à l’autre.' },
  { id: 'color-alternation', type: 'alternation', attribute: 'color',
    label: 'Alternance de couleurs : la troisième case reprend la couleur de la première.' },
  { id: 'fill-alternation', type: 'alternation', attribute: 'fill',
    label: 'Alternance de remplissages : la troisième case reprend le remplissage de la première.' },
  { id: 'shape-transformation', type: 'transformation', attribute: 'shape',
    label: 'Transformation des formes : le nombre de côtés augmente de un à chaque colonne.' },
  { id: 'count-progression', type: 'progression', attribute: 'count',
    label: 'Progression des quantités : le nombre d’éléments augmente de un à chaque colonne.' },
  { id: 'size-progression', type: 'progression', attribute: 'size',
    label: 'Progression des tailles : la taille change régulièrement à chaque colonne.' },
  { id: 'rotation-progression', type: 'progression', attribute: 'rotation',
    label: 'Progression des rotations : la figure tourne du même angle à chaque colonne.' },
  { id: 'position-cycle', type: 'position', attribute: 'slot',
    label: 'Cycle de positions : l’élément avance d’un quart de tour (sens horaire) à chaque colonne.' },
  { id: 'superposition', type: 'superposition', attribute: 'slot',
    label: 'Superposition : la troisième case combine les emplacements des deux premières (union ou XOR).' },
  { id: 'symmetry', type: 'symmetry', attribute: 'slot',
    label: 'Symétrie : les emplacements de la troisième case sont le miroir gauche-droite de la première.' },
];

const RULE_BY_ID = new Map(MATRIX_RULE_TYPES.map((r) => [r.id, r]));

// Alias acceptés dans `rules` (types seuls, français, raccourcis).
const RULE_ALIASES = {
  distribution: 'shape-distribution',
  formes: 'shape-distribution', forme: 'shape-distribution', shape: 'shape-distribution',
  couleurs: 'color-distribution', couleur: 'color-distribution', color: 'color-distribution',
  remplissage: 'fill-distribution', fill: 'fill-distribution',
  constant: 'color-constant', constante: 'color-constant',
  alternation: 'color-alternation', alternance: 'color-alternation',
  transformation: 'shape-transformation', cotes: 'shape-transformation', sides: 'shape-transformation',
  progression: 'count-progression', quantite: 'count-progression', quantites: 'count-progression',
  count: 'count-progression', nombre: 'count-progression',
  taille: 'size-progression', tailles: 'size-progression', size: 'size-progression',
  rotation: 'rotation-progression', rotations: 'rotation-progression',
  position: 'position-cycle', positions: 'position-cycle', cycle: 'position-cycle',
  superposition: 'superposition', xor: 'superposition', union: 'superposition',
  symmetry: 'symmetry', symetrie: 'symmetry', miroir: 'symmetry', mirror: 'symmetry',
};

/* ---------- Vocabulaire visuel ---------- */

const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'pentagon',
  'hexagon', 'star', 'cross', 'arrow', 'heart'];
// Formes dont la rotation se voit sans ambiguïté (pas de symétrie à 45/90°).
const ASYMMETRIC_SHAPES = ['arrow', 'triangle', 'heart', 'star'];
const SHAPE_SIDES = { triangle: 3, square: 4, pentagon: 5, hexagon: 6 };
const SIDE_SHAPES = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon' };
const FILLS = ['solid', 'outline', 'half', 'dots'];
const FILL_NAMES = {
  solid: 'plein', outline: 'en contour', half: 'semi-transparent', dots: 'avec point central',
};
const COLORS = [
  { name: 'rouge', hex: '#e53935' }, { name: 'bleu', hex: '#1e88e5' },
  { name: 'jaune', hex: '#f9a825' }, { name: 'vert', hex: '#43a047' },
  { name: 'orange', hex: '#fb8c00' }, { name: 'violet', hex: '#8e24aa' },
  { name: 'rose', hex: '#ec407a' }, { name: 'turquoise', hex: '#00acc1' },
];
const COLOR_NAME = new Map(COLORS.map((c) => [c.hex, c.name]));
const SIZE_LEVELS = [0.55, 0.75, 0.95];
// Sens horaire dans le quadrillage 0=HG, 1=HD, 2=BG, 3=BD.
const CLOCKWISE = [0, 1, 3, 2];
const nextClockwise = (slot) => CLOCKWISE[(CLOCKWISE.indexOf(slot) + 1) % 4];
// Miroir gauche-droite : 0↔1, 2↔3.
const mirrorSlot = (slot) => (slot % 2 === 0 ? slot + 1 : slot - 1);
// Emplacements selon la quantité (1 = centré, 2 = diagonale…).
const COUNT_SLOTS = { 1: [null], 2: [0, 3], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

/* ---------- Hasard injectable ---------- */

function makeHelpers(rng) {
  const next = () => {
    const v = Number(rng());
    if (!Number.isFinite(v)) return 0;
    return Math.min(0.999999, Math.max(0, v));
  };
  const rand = (n) => Math.floor(next() * n);
  const pick = (arr) => arr[rand(arr.length)];
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const sample = (arr, n) => shuffle(arr).slice(0, n);
  return { next, rand, pick, shuffle, sample };
}

// RNG déterministe pour le repli sûr (jamais dépendant du rng fourni).
function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Modèle de cellule : accès et conversion figure ---------- */

const cloneCell = (cell) => ({ elements: cell.elements.map((e) => ({ ...e })) });

function cellAttr(cell, attribute) {
  const el = cell.elements[0] || {};
  if (attribute === 'count') return cell.elements.length;
  if (attribute === 'slot') return el.slot;
  return el[attribute];
}

function cellSlots(cell) {
  return cell.elements.map((e) => e.slot).filter((s) => s !== null && s !== undefined)
    .sort((a, b) => a - b);
}

function modelKey(cell) {
  return JSON.stringify(cell.elements.map((e) => [
    e.slot, e.shape, e.fill, e.color, ((e.rotation % 360) + 360) % 360, e.size,
  ]).sort());
}

// Clé visuelle : deux modèles qui se dessinent à l'identique (ex. rotation
// d'un cercle) partagent la même clé — les choix doivent différer visuellement.
function visualKey(cell) {
  const period = { circle: 0, square: 90, cross: 90, diamond: 180, hexagon: 60 };
  return JSON.stringify(cell.elements.map((e) => {
    const p = period[e.shape];
    const rot = p === 0 ? 0 : p ? ((e.rotation % p) + p) % p : ((e.rotation % 360) + 360) % 360;
    return [e.slot, e.shape, e.fill, e.color, rot, e.size];
  }).sort());
}

// Modèle interne -> figure pour figureSVG() de ui.js.
export function matrixCellFigure(cell) {
  const items = cell.elements.map((e) => ({
    kind: 'shape', shape: e.shape, fill: e.fill, color: e.color,
    rotation: e.rotation, count: 1, size: e.size,
  }));
  if (items.length === 1 && (cell.elements[0].slot === null || cell.elements[0].slot === undefined)) {
    return items[0];
  }
  return {
    kind: 'composite',
    items: items.map((item, i) => ({ ...item, slot: cell.elements[i].slot })),
  };
}

/* ---------- Sélection des règles ---------- */

// Canal d'attribut occupé par chaque règle : deux règles du même canal
// entreraient en conflit, elles ne sont jamais combinées.
const RULE_CHANNEL = {
  'shape-distribution': 'shape', 'shape-transformation': 'shape',
  'color-distribution': 'color', 'color-constant': 'color', 'color-alternation': 'color',
  'fill-distribution': 'fill', 'fill-alternation': 'fill',
  'count-progression': 'slot', 'position-cycle': 'slot',
  superposition: 'slot', symmetry: 'slot',
  'size-progression': 'size', 'rotation-progression': 'rotation',
};

function rulesCompatible(a, b) {
  if (a === b) return false;
  if (RULE_CHANNEL[a] === RULE_CHANNEL[b]) return false;
  // La rotation d'un carré (transformation par les côtés) serait invisible
  // à 90°, et un miroir de positions + rotation rendrait la consigne floue.
  const pair = [a, b].sort().join('|');
  if (pair === 'rotation-progression|shape-transformation') return false;
  if (pair === 'rotation-progression|symmetry') return false;
  return true;
}

const LEVEL_POOLS = {
  Facile: ['shape-distribution', 'color-distribution', 'fill-alternation',
    'count-progression', 'position-cycle', 'color-constant'],
  'Intermédiaire': ['shape-distribution', 'color-distribution', 'fill-distribution',
    'color-constant', 'color-alternation', 'fill-alternation', 'shape-transformation',
    'count-progression', 'size-progression', 'rotation-progression',
    'position-cycle', 'symmetry'],
  Difficile: MATRIX_RULE_TYPES.map((r) => r.id),
  Expert: MATRIX_RULE_TYPES.map((r) => r.id),
};

// Normalise le paramètre `rules` : liste d'ids/types (chaînes) ou d'objets
// { id } / { type, attribute, params }. Renvoie [{ id, params }].
function normalizeRuleSpecs(rules) {
  if (!rules) return null;
  const list = Array.isArray(rules) ? rules : [rules];
  const specs = [];
  for (const entry of list) {
    let id = null;
    let params = {};
    if (typeof entry === 'string') {
      const key = entry.trim().toLowerCase();
      id = RULE_BY_ID.has(key) ? key : RULE_ALIASES[key];
      if (key === 'xor') params = { op: 'xor' };
      if (key === 'union') params = { op: 'union' };
    } else if (entry && typeof entry === 'object') {
      params = { ...(entry.params || {}) };
      if (entry.id && RULE_BY_ID.has(entry.id)) id = entry.id;
      else if (entry.type && entry.attribute) {
        const found = MATRIX_RULE_TYPES.find(
          (r) => r.type === entry.type && r.attribute === entry.attribute);
        if (found) id = found.id;
      } else if (entry.type) {
        id = RULE_ALIASES[String(entry.type).toLowerCase()];
      }
    }
    if (!id) throw new Error(`Règle de matrice inconnue : ${JSON.stringify(entry)}`);
    if (specs.some((s) => s.id === id)) continue;
    const conflict = specs.find((s) => !rulesCompatible(s.id, id));
    if (conflict) {
      throw new Error(`Règles incompatibles entre elles : ${conflict.id} et ${id} `
        + '(même attribut ou combinaison ambiguë).');
    }
    specs.push({ id, params });
  }
  if (!specs.length) throw new Error('Au moins une règle de matrice est requise.');
  return specs;
}

function selectRuleSpecs(level, h) {
  const complexity = MATRIX_COMPLEXITIES.find((c) => c.level === level)
    || MATRIX_COMPLEXITIES[0];
  const target = complexity.minRules === complexity.maxRules
    ? complexity.minRules
    : complexity.minRules + h.rand(complexity.maxRules - complexity.minRules + 1);
  const pool = h.shuffle(LEVEL_POOLS[level] || LEVEL_POOLS.Facile);
  const chosen = [];
  if (level === 'Expert') {
    // Toujours une superposition ou une rotation en Expert.
    chosen.push({ id: h.pick(['superposition', 'rotation-progression']), params: {} });
  }
  for (const id of pool) {
    if (chosen.length >= target) break;
    if (chosen.every((s) => rulesCompatible(s.id, id))) chosen.push({ id, params: {} });
  }
  return chosen;
}

/* ---------- Construction de la grille selon les règles ---------- */

function randomSubset(h, minSize = 1, maxSize = 3) {
  const size = minSize + h.rand(maxSize - minSize + 1);
  return h.sample([0, 1, 2, 3], size).sort((a, b) => a - b);
}

function buildGrid(specs, h) {
  const ids = specs.map((s) => s.id);
  const has = (id) => ids.includes(id);
  // Attributs par défaut (constants) : seuls les canaux régis par une règle
  // varient, pour que le motif reste lisible et sans règle parasite.
  const defaults = {
    shape: has('rotation-progression') ? h.pick(['arrow', 'arrow', 'triangle']) : h.pick(SHAPES),
    color: h.pick(COLORS).hex,
    fill: h.pick(['solid', 'solid', 'outline']),
    rotation: 0,
    size: 0.85,
    slots: [null],
  };
  const attrs = Array.from({ length: 9 }, () => ({ ...defaults, slots: [null] }));
  const rules = [];

  const setRow = (row, values, apply) => values.forEach((v, col) => apply(attrs[row * 3 + col], v));

  for (const spec of specs) {
    const meta = RULE_BY_ID.get(spec.id);
    const rule = { id: spec.id, type: meta.type, attribute: meta.attribute, label: meta.label, params: {} };
    switch (spec.id) {
      case 'shape-distribution': {
        const pool = has('rotation-progression') ? ASYMMETRIC_SHAPES : SHAPES;
        const shapes = h.sample(pool, 3);
        for (let r = 0; r < 3; r++) setRow(r, h.shuffle(shapes), (a, v) => { a.shape = v; });
        break;
      }
      case 'color-distribution': {
        const colors = h.sample(COLORS, 3);
        for (let r = 0; r < 3; r++) setRow(r, h.shuffle(colors), (a, v) => { a.color = v.hex; });
        rule.label = `Distribution des couleurs : chaque ligne contient les trois mêmes couleurs `
          + `(${colors.map((c) => c.name).join(', ')}), chacune exactement une fois.`;
        break;
      }
      case 'fill-distribution': {
        const fills = h.sample(FILLS, 3);
        for (let r = 0; r < 3; r++) setRow(r, h.shuffle(fills), (a, v) => { a.fill = v; });
        rule.label = `Distribution des remplissages : chaque ligne contient les trois mêmes `
          + `remplissages (${fills.map((f) => FILL_NAMES[f]).join(', ')}), chacun exactement une fois.`;
        break;
      }
      case 'color-constant': {
        const colors = h.sample(COLORS, 3);
        for (let r = 0; r < 3; r++) setRow(r, [colors[r], colors[r], colors[r]], (a, v) => { a.color = v.hex; });
        break;
      }
      case 'color-alternation': {
        for (let r = 0; r < 3; r++) {
          const [a, b] = h.sample(COLORS, 2);
          setRow(r, [a, b, a], (cell, v) => { cell.color = v.hex; });
        }
        break;
      }
      case 'fill-alternation': {
        for (let r = 0; r < 3; r++) {
          const [a, b] = h.sample(FILLS, 2);
          setRow(r, [a, b, a], (cell, v) => { cell.fill = v; });
        }
        break;
      }
      case 'shape-transformation': {
        const starts = h.shuffle([3, 4, h.pick([3, 4])]);
        for (let r = 0; r < 3; r++) {
          setRow(r, [0, 1, 2], (a, k) => { a.shape = SIDE_SHAPES[starts[r] + k]; });
        }
        break;
      }
      case 'count-progression': {
        const starts = h.shuffle([1, 2, h.pick([1, 2])]);
        rule.params = { step: 1 };
        for (let r = 0; r < 3; r++) {
          setRow(r, [0, 1, 2], (a, k) => { a.slots = [...COUNT_SLOTS[starts[r] + k]]; });
        }
        break;
      }
      case 'size-progression': {
        const ascending = h.next() < 0.7;
        const levels = ascending ? SIZE_LEVELS : [...SIZE_LEVELS].reverse();
        rule.params = { step: ascending ? 0.2 : -0.2 };
        rule.label = `Progression des tailles : la figure ${ascending ? 'grandit' : 'rapetisse'} `
          + 'régulièrement à chaque colonne.';
        for (let r = 0; r < 3; r++) setRow(r, levels, (a, v) => { a.size = v; });
        break;
      }
      case 'rotation-progression': {
        const step = spec.params.step || h.pick([45, 90]);
        rule.params = { step };
        rule.label = `Progression des rotations : la figure tourne de ${step}° dans le sens `
          + 'des aiguilles d’une montre à chaque colonne.';
        const starts = h.sample([0, 45, 90, 135, 180, 225, 270, 315], 3);
        for (let r = 0; r < 3; r++) {
          setRow(r, [0, 1, 2], (a, k) => { a.rotation = (starts[r] + step * k) % 360; });
        }
        break;
      }
      case 'position-cycle': {
        const starts = h.sample([0, 1, 2, 3], 3);
        for (let r = 0; r < 3; r++) {
          let slot = starts[r];
          for (let c = 0; c < 3; c++) {
            attrs[r * 3 + c].slots = [slot];
            slot = nextClockwise(slot);
          }
        }
        break;
      }
      case 'superposition': {
        const op = spec.params.op === 'union' || spec.params.op === 'xor'
          ? spec.params.op : h.pick(['xor', 'xor', 'union']);
        rule.params = { op };
        rule.label = op === 'xor'
          ? 'Superposition (XOR) : la troisième case garde les emplacements présents dans une '
            + 'seule des deux premières cases de la ligne ; ceux présents dans les deux disparaissent.'
          : 'Superposition (union) : la troisième case réunit tous les emplacements des deux '
            + 'premières cases de la ligne.';
        for (let r = 0; r < 3; r++) {
          let a; let b; let c;
          // On évite une case résultat vide ou pleine (4 éléments) : illisible.
          for (let tries = 0; tries < 80; tries++) {
            a = randomSubset(h); b = randomSubset(h);
            c = op === 'xor'
              ? [0, 1, 2, 3].filter((s) => a.includes(s) !== b.includes(s))
              : [...new Set([...a, ...b])].sort((x, y) => x - y);
            if (c.length >= 1 && c.length <= 3 && a.join() !== b.join()) break;
          }
          if (!c || c.length < 1 || c.length > 3) { a = [0, 1]; b = [1, 3]; c = op === 'xor' ? [0, 3] : [0, 1, 3]; }
          setRow(r, [a, b, c], (cell, v) => { cell.slots = [...v]; });
        }
        break;
      }
      case 'symmetry': {
        for (let r = 0; r < 3; r++) {
          // Première case asymétrique (son miroir diffère d'elle-même).
          let a = randomSubset(h, 1, 2);
          for (let tries = 0; tries < 40
            && a.map(mirrorSlot).sort().join() === [...a].sort().join(); tries++) {
            a = randomSubset(h, 1, 2);
          }
          const b = randomSubset(h, 1, 2);
          const c = a.map(mirrorSlot).sort((x, y) => x - y);
          setRow(r, [a, b, c], (cell, v) => { cell.slots = [...v]; });
        }
        break;
      }
      default:
        break;
    }
    rules.push(rule);
  }

  const cells = attrs.map((a) => ({
    elements: a.slots.map((slot) => ({
      slot, shape: a.shape, fill: a.fill, color: a.color,
      rotation: a.rotation,
      // size est relatif à la cellule (élément centré) ou au quadrant du
      // slot (composite) : borné à 1, le contenu reste donc dans la case.
      size: Math.min(a.size, 1),
    })),
  }));
  return { cells, rules };
}

/* ---------- Vérification des règles (cœur du validateur) ---------- */

function setEquals(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function checkRule(rule, grid) {
  const rows = [0, 1, 2].map((r) => [grid[r * 3], grid[r * 3 + 1], grid[r * 3 + 2]]);
  switch (rule.id) {
    case 'shape-distribution':
    case 'color-distribution':
    case 'fill-distribution': {
      const attr = rule.attribute;
      const reference = rows[0].map((c) => cellAttr(c, attr)).sort();
      if (new Set(reference).size !== 3) return false;
      return rows.every((row) => setEquals(row.map((c) => cellAttr(c, attr)).sort(), reference));
    }
    case 'color-constant': {
      const rowColors = rows.map((row) => cellAttr(row[0], 'color'));
      return new Set(rowColors).size === 3
        && rows.every((row) => row.every((c) => cellAttr(c, 'color') === cellAttr(row[0], 'color')));
    }
    case 'color-alternation':
    case 'fill-alternation': {
      const attr = rule.attribute;
      return rows.every(([a, b, c]) => cellAttr(a, attr) === cellAttr(c, attr)
        && cellAttr(a, attr) !== cellAttr(b, attr));
    }
    case 'shape-transformation':
      return rows.every(([a, b, c]) => {
        const sa = SHAPE_SIDES[cellAttr(a, 'shape')];
        const sb = SHAPE_SIDES[cellAttr(b, 'shape')];
        const sc = SHAPE_SIDES[cellAttr(c, 'shape')];
        return sa !== undefined && sb === sa + 1 && sc === sb + 1;
      });
    case 'count-progression': {
      const step = (rule.params && rule.params.step) || 1;
      return rows.every(([a, b, c]) => cellAttr(b, 'count') === cellAttr(a, 'count') + step
        && cellAttr(c, 'count') === cellAttr(b, 'count') + step);
    }
    case 'size-progression': {
      const step = (rule.params && rule.params.step) || 0.2;
      const near = (x, y) => Math.abs(x - y) < 0.011;
      return rows.every(([a, b, c]) => near(cellAttr(b, 'size'), cellAttr(a, 'size') + step)
        && near(cellAttr(c, 'size'), cellAttr(b, 'size') + step));
    }
    case 'rotation-progression': {
      const step = ((rule.params && rule.params.step) || 45) % 360;
      const diff = (x, y) => (((y - x) % 360) + 360) % 360;
      return rows.every(([a, b, c]) => diff(cellAttr(a, 'rotation'), cellAttr(b, 'rotation')) === step
        && diff(cellAttr(b, 'rotation'), cellAttr(c, 'rotation')) === step);
    }
    case 'position-cycle':
      return rows.every(([a, b, c]) => {
        const sa = cellAttr(a, 'slot'); const sb = cellAttr(b, 'slot'); const sc = cellAttr(c, 'slot');
        return [sa, sb, sc].every((s) => s >= 0 && s <= 3)
          && a.elements.length === 1 && b.elements.length === 1 && c.elements.length === 1
          && nextClockwise(sa) === sb && nextClockwise(sb) === sc;
      });
    case 'superposition': {
      const op = (rule.params && rule.params.op) || 'xor';
      return rows.every(([a, b, c]) => {
        const sa = cellSlots(a); const sb = cellSlots(b); const sc = cellSlots(c);
        const expected = op === 'xor'
          ? [0, 1, 2, 3].filter((s) => sa.includes(s) !== sb.includes(s))
          : [...new Set([...sa, ...sb])].sort((x, y) => x - y);
        return setEquals(sc, expected);
      });
    }
    case 'symmetry':
      return rows.every(([a, , c]) => setEquals(
        cellSlots(c), cellSlots(a).map(mirrorSlot).sort((x, y) => x - y)));
    default:
      return false;
  }
}

function violatedRules(rules, grid) {
  return rules.filter((rule) => !checkRule(rule, grid));
}

/* ---------- Distracteurs : violer une seule règle si possible ---------- */

function mutateForRule(rule, solution, grid, h) {
  const cell = cloneCell(solution);
  const setAttr = (attr, value) => cell.elements.forEach((e) => { e[attr] = value; });
  const setSlots = (slots) => {
    const base = { ...cell.elements[0] };
    cell.elements = slots.map((slot) => ({ ...base, slot }));
  };
  const row3 = [grid[6], grid[7]];
  switch (rule.id) {
    case 'shape-distribution': {
      // Plausible : reprendre une forme déjà présente dans la ligne.
      const present = row3.map((c) => cellAttr(c, 'shape'));
      setAttr('shape', h.pick([...present, ...h.sample(SHAPES, 2)]));
      break;
    }
    case 'shape-transformation': {
      const sides = SHAPE_SIDES[cellAttr(cell, 'shape')];
      const others = [3, 4, 5, 6].filter((s) => s !== sides).map((s) => SIDE_SHAPES[s]);
      setAttr('shape', h.pick(others));
      break;
    }
    case 'color-distribution': {
      const present = row3.map((c) => cellAttr(c, 'color'));
      setAttr('color', h.pick([...present, h.pick(COLORS).hex]));
      break;
    }
    case 'color-constant':
    case 'color-alternation': {
      const others = COLORS.map((c) => c.hex).filter((hex) => hex !== cellAttr(cell, 'color'));
      setAttr('color', h.pick(others));
      break;
    }
    case 'fill-distribution': {
      const present = row3.map((c) => cellAttr(c, 'fill'));
      setAttr('fill', h.pick([...present, ...FILLS]));
      break;
    }
    case 'fill-alternation': {
      setAttr('fill', h.pick(FILLS.filter((f) => f !== cellAttr(cell, 'fill'))));
      break;
    }
    case 'count-progression': {
      const counts = [1, 2, 3, 4].filter((n) => n !== cell.elements.length);
      setSlots([...COUNT_SLOTS[h.pick(counts)]]);
      break;
    }
    case 'size-progression': {
      // Pool élargi : en règle unique il faut 3 tailles fausses distinctes,
      // or la progression n'en compte que 3 au total.
      const pool = [0.4, 0.55, 0.65, 0.75, 0.85, 0.95]
        .filter((s) => Math.abs(s - cellAttr(cell, 'size')) >= 0.09);
      setAttr('size', h.pick(pool));
      break;
    }
    case 'rotation-progression': {
      setAttr('rotation', (cellAttr(cell, 'rotation') + h.pick([45, 90, 135, 180, 270])) % 360);
      break;
    }
    case 'position-cycle': {
      const others = [0, 1, 2, 3].filter((s) => s !== cellAttr(cell, 'slot'));
      setSlots([h.pick(others)]);
      break;
    }
    case 'superposition':
    case 'symmetry': {
      // Basculer un emplacement (ajout/retrait) ou en déplacer un.
      const slots = cellSlots(cell);
      if (h.next() < 0.6) {
        const s = h.rand(4);
        const next = slots.includes(s) ? slots.filter((x) => x !== s) : [...slots, s].sort((a, b) => a - b);
        if (next.length >= 1 && next.length <= 4) setSlots(next);
      } else if (slots.length) {
        const from = h.pick(slots);
        const to = h.pick([0, 1, 2, 3].filter((s) => !slots.includes(s)));
        if (to !== undefined) setSlots(slots.map((s) => (s === from ? to : s)).sort((a, b) => a - b));
      }
      break;
    }
    default:
      break;
  }
  return cell;
}

function buildDistractors(cells, rules, h) {
  const solution = cells[8];
  const distractors = [];
  const usedModel = new Set([modelKey(solution)]);
  const usedVisual = new Set([visualKey(solution)]);
  const ruleOrder = h.shuffle(rules);
  for (let i = 0; i < 3; i++) {
    const target = ruleOrder[i % ruleOrder.length];
    let best = null; // repli : violation minimale si « une seule » impossible
    for (let tries = 0; tries < 80; tries++) {
      const candidate = mutateForRule(target, solution, cells, h);
      if (usedModel.has(modelKey(candidate)) || usedVisual.has(visualKey(candidate))) continue;
      const grid = [...cells.slice(0, 8), candidate];
      const violated = violatedRules(rules, grid);
      if (!violated.length) continue; // satisferait tout : interdit
      if (violated.length === 1 && violated[0].id === target.id) { best = candidate; break; }
      if (!best || violated.length < best.violations) {
        best = candidate; best.violations = violated.length;
      }
    }
    if (!best) return null;
    delete best.violations;
    distractors.push(best);
    usedModel.add(modelKey(best));
    usedVisual.add(visualKey(best));
  }
  return distractors;
}

/* ---------- API publique ---------- */

function buildInstance(level, specs, h) {
  const { cells, rules } = buildGrid(specs, h);
  const distractors = buildDistractors(cells, rules, h);
  if (!distractors) return null;
  const choiceModels = h.shuffle([cells[8], ...distractors]);
  const answer = choiceModels.findIndex((c) => modelKey(c) === modelKey(cells[8]));
  const figureCells = cells.map((cell, i) => (i === 8 ? null : matrixCellFigure(cell)));
  const explanation = `Règles de la matrice : ${rules.map((r, i) => `${i + 1}) ${r.label}`).join(' ')} `
    + 'La figure manquante est la seule parmi les quatre choix à respecter '
    + (rules.length > 1 ? 'toutes ces règles à la fois.' : 'cette règle.');
  return {
    level,
    cells: figureCells,
    figure: { kind: 'matrix', cells: figureCells },
    choices: choiceModels.map((cell) => ({ figure: matrixCellFigure(cell) })),
    choiceModels,
    answer,
    rules,
    explanation,
    model: { cells },
  };
}

// generateMatrix({ level='Facile', rng=Math.random, rules=null })
// - rules : liste d'ids/types de MATRIX_RULE_TYPES (ex. ['superposition',
//   'color-distribution']) ; si fourni, ces règles exactes sont utilisées,
//   quel que soit le niveau. Sinon, sélection selon le niveau.
// Retourne l'instance décrite en tête de fichier, unicité garantie.
export function generateMatrix(options = {}) {
  const opts = typeof options === 'string' ? { level: options } : (options || {});
  const level = MATRIX_LEVELS.includes(opts.level) ? opts.level : 'Facile';
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const explicitSpecs = normalizeRuleSpecs(opts.rules || null);
  const h = makeHelpers(rng);

  const MAX_ATTEMPTS = 120;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const specs = explicitSpecs || selectRuleSpecs(level, h);
    const instance = buildInstance(level, specs, h);
    if (!instance) continue;
    const check = validateMatrix(instance);
    if (check.valid && check.satisfying.length === 1 && check.satisfying[0] === instance.answer) {
      instance.generationAttempts = attempt;
      return instance;
    }
  }
  // Repli sûr : RNG déterministe (utile si le rng fourni est dégénéré,
  // ex. constant), mêmes règles si explicites, sinon sélection du niveau.
  // Ne devrait jamais servir avec un rng normal, mais garantit une
  // instance valide plutôt qu'une exception.
  const fallbackH = makeHelpers(seededRng(20261220));
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const specs = explicitSpecs || selectRuleSpecs(level, fallbackH);
    const instance = buildInstance(level, specs, fallbackH);
    if (instance && validateMatrix(instance).valid) {
      instance.generationAttempts = MAX_ATTEMPTS + attempt;
      instance.fallback = true;
      return instance;
    }
  }
  throw new Error('Impossible de générer une matrice valide (cas théorique).');
}

// validateMatrix(instance) -> { valid, errors, satisfying }
// satisfying : indices des choix qui, placés dans la case manquante,
// respectent TOUTES les règles sur la grille complète.
export function validateMatrix(instance) {
  const errors = [];
  if (!instance || typeof instance !== 'object') {
    return { valid: false, errors: ['Instance absente ou invalide.'], satisfying: [] };
  }
  const cells = instance.model && instance.model.cells;
  const choiceModels = instance.choiceModels;
  const rules = instance.rules;
  if (!Array.isArray(cells) || cells.length !== 9) errors.push('model.cells doit contenir 9 cellules.');
  if (!Array.isArray(choiceModels) || choiceModels.length !== 4) errors.push('choiceModels doit contenir 4 modèles.');
  if (!Array.isArray(rules) || !rules.length) errors.push('rules doit contenir au moins une règle.');
  if (errors.length) return { valid: false, errors, satisfying: [] };

  for (const rule of rules) {
    if (!RULE_BY_ID.has(rule.id)) errors.push(`Règle inconnue : ${rule.id}`);
  }
  const checkCell = (cell, at) => {
    if (!cell || !Array.isArray(cell.elements) || cell.elements.length < 1 || cell.elements.length > 4) {
      errors.push(`${at} : 1 à 4 éléments attendus.`);
      return;
    }
    const slots = cell.elements.map((e) => e.slot);
    if (new Set(slots).size !== slots.length) errors.push(`${at} : slots en double.`);
    for (const e of cell.elements) {
      if (!(e.slot === null || (Number.isInteger(e.slot) && e.slot >= 0 && e.slot <= 3))) {
        errors.push(`${at} : slot invalide (${e.slot}).`);
      }
      if (!SHAPES.includes(e.shape)) errors.push(`${at} : forme inconnue (${e.shape}).`);
      if (!FILLS.includes(e.fill)) errors.push(`${at} : remplissage inconnu (${e.fill}).`);
      if (!/^#[0-9a-fA-F]{6}$/.test(e.color || '')) errors.push(`${at} : couleur invalide (${e.color}).`);
      if (!Number.isFinite(e.rotation)) errors.push(`${at} : rotation invalide.`);
      if (!(e.size >= 0.3 && e.size <= 1)) errors.push(`${at} : taille hors bornes (${e.size}).`);
    }
    const first = cell.elements[0];
    if (!cell.elements.every((e) => e.shape === first.shape && e.fill === first.fill
      && e.color === first.color && e.rotation === first.rotation && e.size === first.size)) {
      errors.push(`${at} : attributs non uniformes entre éléments.`);
    }
  };
  cells.forEach((cell, i) => checkCell(cell, `cellule ${i}`));
  choiceModels.forEach((cell, i) => checkCell(cell, `choix ${i}`));

  const modelKeys = choiceModels.map(modelKey);
  const visualKeys = choiceModels.map(visualKey);
  if (new Set(modelKeys).size !== 4) errors.push('Choix non distincts (modèles).');
  if (new Set(visualKeys).size !== 4) errors.push('Choix non distincts visuellement.');

  const satisfying = [];
  choiceModels.forEach((candidate, i) => {
    const grid = [...cells.slice(0, 8), candidate];
    if (rules.every((rule) => checkRule(rule, grid))) satisfying.push(i);
  });
  if (satisfying.length !== 1) {
    errors.push(`Unicité non respectée : ${satisfying.length} choix satisfait/satisfont toutes les règles.`);
  }
  if (instance.answer !== undefined && satisfying.length === 1 && satisfying[0] !== instance.answer) {
    errors.push('La réponse déclarée ne correspond pas au choix satisfaisant les règles.');
  }
  if (instance.answer !== undefined
    && modelKeys[instance.answer] !== modelKey(cells[8])) {
    errors.push('Le choix réponse ne correspond pas à la solution du modèle (cellule 8).');
  }
  return { valid: errors.length === 0, errors, satisfying };
}

/* ---------- Définitions pour la banque de questions ---------- */

// 12 définitions stables (3 par niveau), format aligné sur js/data/extended.js.
export function matrixDefinitions() {
  const prompts = {
    Facile: 'Trouve la figure qui complète la matrice 3×3 : une règle simple relie les cases de chaque ligne.',
    'Intermédiaire': 'Trouve la figure qui complète la matrice 3×3 : deux règles se combinent, observe chaque ligne.',
    Difficile: 'Trouve la figure qui complète la matrice 3×3 : trois règles se combinent, observe chaque ligne.',
    Expert: 'Trouve la figure qui complète la matrice 3×3 : plusieurs règles se combinent, dont une superposition ou une rotation.',
  };
  return MATRIX_LEVELS.flatMap((level, levelIndex) => [0, 1, 2].map((k) => {
    const n = levelIndex * 3 + k + 1;
    return {
      id: `mat-gen-${String(n).padStart(2, '0')}`,
      family: 'reasoning',
      domain: 'spatial',
      category: 'Matrices générées',
      subcategory: 'Matrices générées',
      type: 'matrix-gen',
      generator: 'matrix',
      level,
      prompt: prompts[level],
      explanation: 'Matrice générée : chaque ligne suit les mêmes règles '
        + '(formes, couleurs, quantités, positions, rotations ou superpositions). '
        + 'La correction détaillée décrit les règles de l’instance présentée.',
      params: { level },
    };
  }));
}

// instantiateMatrix(definition, rng) : question complète compatible moteur
// (type 'figure', figure matrice, choices [{figure}], answer, explication
// détaillée avec les règles de l'instance). rng peut aussi être { rng, rules }.
export function instantiateMatrix(definition, rng) {
  const def = definition || {};
  const opts = typeof rng === 'function' ? { rng } : (rng || {});
  const level = (def.params && def.params.level) || def.level || 'Facile';
  const instance = generateMatrix({ level, rng: opts.rng, rules: opts.rules || null });
  return {
    ...def,
    type: 'figure',
    generator: 'matrix',
    level: instance.level,
    prompt: def.prompt
      || 'Trouve la figure qui complète la matrice 3×3.',
    figure: instance.figure,
    choices: instance.choices,
    answer: instance.answer,
    explanation: instance.explanation,
    rules: instance.rules,
    // Modèles internes conservés pour validateMatrix() et l'audit.
    model: instance.model,
    choiceModels: instance.choiceModels,
    instantiated: true,
  };
}
