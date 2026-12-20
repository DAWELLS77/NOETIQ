// Étape 36 — Vérification pure de la banque Spatiale experte
// (js/data/spatial-expert.js). Aucun DOM : importable sous Node.
//
// Pour chaque définition, params.check décrit la règle de façon machine ;
// ce module RE-DÉRIVE les choix satisfaisants indépendamment de answer
// (permutations du cube, pliage de patron, tables de vérité, régions de
// Venn, énumération des appariements/ordres, transformations de figures…)
// et exige : exactement un choix satisfaisant, égal à answer, choix
// distincts visuellement, géométrie SVG contenue dans le viewBox de
// js/ui.js (200×200, rangées 200×200/n), champs du format banque présents.
// Les définitions matrices (matrix-gen) sont vérifiées par échantillonnage
// d'instances via validateMatrix() du générateur existant.

import { spatialExpertBank, instantiateSpatialExpert } from './data/spatial-expert.js';
import { validateMatrix } from './matrix-generator.js';

export const SPATIAL_LEVELS = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];

/* ---------- RNG déterministe (tests reproductibles) ---------- */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Clé visuelle d'une figure / d'un choix ----------
   Deux choix visuellement identiques doivent être détectés même si leur
   JSON diffère (rotation d'un cercle, carré tourné de 90°, triangle
   tourné de 120°…). Période de symétrie par forme. */
const ROT_PERIOD = {
  circle: 0, square: 90, cross: 90, diamond: 180, bar: 180,
  hexagon: 60, pentagon: 72, triangle: 120, heart: 360, arrow: 360,
};
function normRotation(fig) {
  const rot = ((fig.rotation || 0) % 360 + 360) % 360;
  if (fig.shape === 'star') return rot % (360 / (fig.points || 5));
  const period = ROT_PERIOD[fig.shape];
  if (period === undefined) return rot;
  return period === 0 ? 0 : rot % period;
}
export function figureKey(fig) {
  if (!fig || typeof fig !== 'object') return 'null';
  switch (fig.kind) {
    case 'row': return `row[${(fig.items || []).map(figureKey).join('|')}]`;
    case 'matrix': return `mat[${(fig.cells || []).map((c) => (c ? figureKey(c) : '?')).join('|')}]`;
    case 'grid': {
      const marks = Object.entries(fig.marks || {})
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([i, m]) => `${i}:${figureKey(m)}`).join('|');
      return `grid${fig.rows}x${fig.cols}[${marks}]`;
    }
    case 'cube': return `cube(${fig.top},${fig.left},${fig.right})`;
    case 'composite': {
      const items = [...(fig.items || [])]
        .sort((a, b) => (a.slot ?? -1) - (b.slot ?? -1))
        .map((it) => `${it.slot ?? 'c'}:${figureKey(it)}`).join('|');
      return `comp[${items}]`;
    }
    default: // shape
      return ['shape', fig.shape, fig.fill || 'solid', fig.count || 1,
        fig.size || 1, normRotation(fig), fig.color || '#1b3a63',
        fig.points || ''].join(':');
  }
}
export function choiceKey(choice) {
  if (!choice) return 'null';
  if (choice.figure) return `fig:${figureKey(choice.figure)}`;
  return `label:${String(choice.label ?? '').trim().toLowerCase()}`;
}

/* ---------- Géométrie SVG contenue ----------
   Bornes analytiques reprenant les constantes de figureSVG (js/ui.js) :
   viewBox 200, boîte shape 0,86×200, rayon de base 0,30×boîte×size
   (0,34×cellule si count > 1), facteurs d'extension par forme
   (cœur 1,5r, losange/flèche 1,2r, carré √2r en diagonale…), trait 3. */
const EXTENT = {
  circle: 1, square: Math.SQRT2, triangle: 1.15, diamond: 1.2,
  pentagon: 1.1, hexagon: 1.1, star: 1.15, cross: 1.07,
  arrow: 1.15, heart: 1.5, bar: 1.04,
};
const STROKE_HALF = 1.5;
function shapeBounds(fig, cx, cy, box) {
  const size = Math.max(0.2, Math.min(1.5, fig.size || 1));
  const extent = EXTENT[fig.shape] || 1;
  const count = Math.max(1, Math.round(fig.count || 1));
  if (count === 1) {
    const r = box * 0.3 * size * extent + STROKE_HALF;
    return { minX: cx - r, maxX: cx + r, minY: cy - r, maxY: cy + r };
  }
  const cols = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const cellW = box / cols; const cellH = box / rows;
  const r = Math.min(cellW, cellH) * 0.34 * size * extent + STROKE_HALF;
  let b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (let i = 0; i < count; i++) {
    const x = cx - box / 2 + cellW * ((i % cols) + 0.5);
    const y = cy - box / 2 + cellH * (Math.floor(i / cols) + 0.5);
    b = { minX: Math.min(b.minX, x - r), maxX: Math.max(b.maxX, x + r),
          minY: Math.min(b.minY, y - r), maxY: Math.max(b.maxY, y + r) };
  }
  return b;
}
function compositeBounds(fig, cx, cy, box) {
  let b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const item of (fig.items || []).slice(0, 12)) {
    const slot = Number.isInteger(item.slot) ? item.slot : null;
    let part;
    if (slot === null || slot < 0 || slot > 3) {
      part = shapeBounds(item, cx, cy, box * 0.92);
    } else {
      const cell = box / 2;
      part = shapeBounds(item,
        cx - box / 2 + cell * ((slot % 2) + 0.5),
        cy - box / 2 + cell * (Math.floor(slot / 2) + 0.5), cell * 0.92);
    }
    b = { minX: Math.min(b.minX, part.minX), maxX: Math.max(b.maxX, part.maxX),
          minY: Math.min(b.minY, part.minY), maxY: Math.max(b.maxY, part.maxY) };
  }
  return b;
}
const union = (a, b) => ({
  minX: Math.min(a.minX, b.minX), maxX: Math.max(a.maxX, b.maxX),
  minY: Math.min(a.minY, b.minY), maxY: Math.max(a.maxY, b.maxY),
});

// Bornes du contenu dans le viewBox que figureSVG produirait.
export function figureBounds(fig) {
  const vb = 200;
  if (!fig) return null;
  if (fig.kind === 'row') {
    const items = fig.items || [];
    const n = Math.max(1, items.length);
    const cell = vb / n;
    let b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
    items.forEach((item, i) => {
      b = union(b, shapeBounds(item, cell * (i + 0.5), cell / 2, cell * 0.92));
    });
    return { ...b, viewBoxW: vb, viewBoxH: cell };
  }
  if (fig.kind === 'matrix') {
    const cell = vb / 3;
    let b = { minX: 0, maxX: vb, minY: 0, maxY: vb };
    (fig.cells || []).forEach((c, i) => {
      if (!c) return;
      const cx = cell * ((i % 3) + 0.5); const cy = cell * (Math.floor(i / 3) + 0.5);
      b = union(b, c.kind === 'composite'
        ? compositeBounds(c, cx, cy, cell * 0.84)
        : shapeBounds(c, cx, cy, cell * 0.8));
    });
    return { ...b, viewBoxW: vb, viewBoxH: vb };
  }
  if (fig.kind === 'grid') {
    const rows = fig.rows || 3; const cols = fig.cols || 3;
    const cellW = vb / cols; const cellH = vb / rows;
    let b = { minX: 0, maxX: vb, minY: 0, maxY: vb };
    for (const [idx, mark] of Object.entries(fig.marks || {})) {
      const i = Number(idx);
      b = union(b, shapeBounds(mark,
        cellW * ((i % cols) + 0.5), cellH * (Math.floor(i / cols) + 0.5),
        Math.min(cellW, cellH) * 0.8));
    }
    return { ...b, viewBoxW: vb, viewBoxH: vb };
  }
  if (fig.kind === 'cube') {
    // Polygones isométriques de ui.js + étiquette éventuelle (base 194).
    const b = { minX: 38, maxX: 162, minY: 28, maxY: fig.label ? 194 : 172 };
    if (fig.label && String(fig.label).length > 18) b.maxX = vb + 1; // texte trop large
    return { ...b, viewBoxW: vb, viewBoxH: vb };
  }
  if (fig.kind === 'composite') {
    return { ...compositeBounds(fig, vb / 2, vb / 2, vb * 0.86), viewBoxW: vb, viewBoxH: vb };
  }
  return { ...shapeBounds(fig, vb / 2, vb / 2, vb * 0.86), viewBoxW: vb, viewBoxH: vb };
}

export function checkFigureGeometry(fig) {
  const b = figureBounds(fig);
  if (!b) return ['figure absente'];
  const eps = 0.01;
  const errors = [];
  if (b.minX < -eps || b.minY < -eps || b.maxX > b.viewBoxW + eps || b.maxY > b.viewBoxH + eps) {
    errors.push(`géométrie hors viewBox ${b.viewBoxW}×${b.viewBoxH} : `
      + `x[${b.minX.toFixed(1)},${b.maxX.toFixed(1)}] y[${b.minY.toFixed(1)},${b.maxY.toFixed(1)}]`);
  }
  return errors;
}

// Toutes les figures portées par une définition/instance.
export function collectFigures(def) {
  const figs = [];
  if (def.figure) figs.push(def.figure);
  const stim = def.stimulus;
  if (stim) {
    if (stim.a) figs.push(stim.a);
    if (stim.b) figs.push(stim.b);
    if (stim.target) figs.push(stim.target);
    if (stim.model) figs.push(stim.model);
    if (Array.isArray(stim.row)) figs.push({ kind: 'row', items: stim.row });
    if (Array.isArray(stim.cells)) figs.push({ kind: 'row', items: stim.cells });
  }
  for (const c of def.choices || []) if (c.figure) figs.push(c.figure);
  return figs;
}

/* ---------- Re-dérivation des choix satisfaisants ---------- */
const CUBE_MOVES = {
  yawCW: (s) => ({ U: s.U, D: s.D, L: s.R, oL: s.oR, R: s.oL, oR: s.L }),
  yawCCW: (s) => ({ U: s.U, D: s.D, L: s.oR, oL: s.R, R: s.L, oR: s.oL }),
  roll: (s) => ({ U: s.oL, D: s.L, L: s.U, oL: s.D, R: s.R, oR: s.oR }),
  pitch: (s) => ({ U: s.R, D: s.oR, L: s.L, oL: s.oL, R: s.D, oR: s.U }),
};
const applyCubeMoves = (state, moves) => moves.reduce((s, m) => CUBE_MOVES[m](s), state);
const cubeTripleKey = (s) => `${s.U.hex}|${s.L.hex}|${s.R.hex}`;
function reachableCubeTriples(state) {
  const seen = new Map();
  const queue = [state];
  const stateKey = (s) => ['U', 'D', 'L', 'oL', 'R', 'oR'].map((k) => s[k].hex).join('|');
  seen.set(stateKey(state), state);
  while (queue.length) {
    const cur = queue.shift();
    for (const move of Object.values(CUBE_MOVES)) {
      const next = move(cur);
      if (!seen.has(stateKey(next))) { seen.set(stateKey(next), next); queue.push(next); }
    }
  }
  return new Set([...seen.values()].map(cubeTripleKey));
}

function netOppositeName(net, query) {
  const cells = Object.entries(net).map(([k, name]) => {
    const [r, c] = k.split(',').map(Number);
    return { r, c, name };
  });
  const byPos = new Map(cells.map((c) => [`${c.r},${c.c}`, c]));
  const neg = (v) => v.map((x) => -x);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]];
  const frames = new Map([[`${cells[0].r},${cells[0].c}`, { n: [0, 0, 1], up: [0, 1, 0] }]]);
  const queue = [cells[0]];
  while (queue.length) {
    const cur = queue.shift();
    const { n, up } = frames.get(`${cur.r},${cur.c}`);
    const right = cross(up, n);
    for (const nb of [
      { dr: -1, dc: 0, n: up, up: neg(n) }, { dr: 1, dc: 0, n: neg(up), up: n },
      { dr: 0, dc: 1, n: right, up }, { dr: 0, dc: -1, n: neg(right), up },
    ]) {
      const key = `${cur.r + nb.dr},${cur.c + nb.dc}`;
      if (byPos.has(key) && !frames.has(key)) {
        frames.set(key, { n: nb.n, up: nb.up });
        queue.push(byPos.get(key));
      }
    }
  }
  const q = cells.find((c) => c.name === query);
  if (!q || frames.size !== cells.length) return null;
  const qn = frames.get(`${q.r},${q.c}`).n;
  const opp = cells.find((c) => {
    const cn = frames.get(`${c.r},${c.c}`).n;
    return cn.every((v, i) => v === -qn[i]);
  });
  return opp ? opp.name : null;
}

function evalArith(expr) {
  if (typeof expr === 'number') return expr;
  const [op, ...args] = expr;
  const vals = args.map(evalArith);
  if (op === '+') return vals.reduce((a, b) => a + b, 0);
  if (op === '*') return vals.reduce((a, b) => a * b, 1);
  if (op === '-') return vals[0] - vals[1];
  if (op === '/') return vals[0] / vals[1];
  throw new Error(`Opérateur arithmétique inconnu : ${op}`);
}
const labelNumber = (label) => {
  const m = String(label).replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)?/);
  return m ? parseFloat(m[0].replace(',', '.')) : NaN;
};
const close = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 1e-9;

function transformShape(base, ops) {
  const fig = { ...base };
  for (const op of ops) {
    if (op.rotate) fig.rotation = ((fig.rotation || 0) + op.rotate) % 360;
    if (op.mirror === 'vertical') fig.rotation = (180 - (fig.rotation || 0) + 360) % 360;
    if (op.mirror === 'horizontal') fig.rotation = (-(fig.rotation || 0) + 360) % 360;
    if (op.fill) fig.fill = op.fill;
    if (op.countDelta) fig.count = (fig.count || 1) + op.countDelta;
    if (op.size) fig.size = op.size;
  }
  return fig;
}
function applyGridOps(start, ops, rows, cols) {
  let [r, c] = start;
  for (const op of ops) {
    if (op[0] === 'move') { r += op[1]; c += op[2]; }
    else if (op[0] === 'mirrorV') c = cols - 1 - c;
    else if (op[0] === 'mirrorH') r = rows - 1 - r;
    else if (op[0] === 'rot90cw') { const t = r; r = c; c = rows - 1 - t; }
    else if (op[0] === 'transpose') { const t = r; r = c; c = t; }
    else throw new Error(`Op grille inconnue : ${op[0]}`);
  }
  return [r, c];
}

function evalFormula(ast, vars) {
  const [op, x, y] = ast;
  switch (op) {
    case 'var': return vars[x] === true;
    case 'not': return !evalFormula(x, vars);
    case 'and': return evalFormula(x, vars) && evalFormula(y, vars);
    case 'or': return evalFormula(x, vars) || evalFormula(y, vars);
    case 'imp': return !evalFormula(x, vars) || evalFormula(y, vars);
    case 'iff': return evalFormula(x, vars) === evalFormula(y, vars);
    default: throw new Error(`Connecteur inconnu : ${op}`);
  }
}
function formulaVars(ast, into = new Set()) {
  if (!Array.isArray(ast)) return into;
  if (ast[0] === 'var') into.add(ast[1]);
  else ast.slice(1).forEach((x) => formulaVars(x, into));
  return into;
}
function allAssignments(names) {
  return Array.from({ length: 2 ** names.length }, (_, mask) =>
    Object.fromEntries(names.map((n, i) => [n, Boolean(mask & (1 << i))])));
}

function syllogismHolds(prop, occupied, sets) {
  const bit = (name) => 1 << sets.indexOf(name);
  const regions = [...occupied];
  const has = (mask, name) => Boolean(mask & bit(name));
  if (prop.type === 'all') return regions.every((m) => !has(m, prop.a) || has(m, prop.b));
  if (prop.type === 'none') return regions.every((m) => !(has(m, prop.a) && has(m, prop.b)));
  if (prop.type === 'some') return regions.some((m) => has(m, prop.a) && has(m, prop.b));
  throw new Error(`Type syllogisme inconnu : ${prop.type}`);
}

function permutations(arr) {
  if (arr.length <= 1) return [arr];
  const out = [];
  arr.forEach((x, i) => {
    for (const rest of permutations([...arr.slice(0, i), ...arr.slice(i + 1)])) {
      out.push([x, ...rest]);
    }
  });
  return out;
}
function assignmentPossibleValues(check) {
  const values = new Set();
  for (const perm of permutations(check.items)) {
    const map = Object.fromEntries(check.people.map((p, i) => [p, perm[i]]));
    const ok = check.clues.every((cl) => (cl.type === 'is'
      ? map[cl.person] === cl.item : map[cl.person] !== cl.item));
    if (ok) values.add(map[check.query.person]);
  }
  return values;
}
function orderingPossibleValues(check) {
  const values = new Set();
  for (const perm of permutations(check.people)) {
    const pos = Object.fromEntries(perm.map((p, i) => [p, i + 1]));
    const ok = check.clues.every((cl) => {
      if (cl.type === 'before') return pos[cl.a] < pos[cl.b];
      if (cl.type === 'immediatelyBefore') return pos[cl.b] === pos[cl.a] + 1;
      if (cl.type === 'position') return pos[cl.person] === cl.position;
      if (cl.type === 'notPosition') return pos[cl.person] !== cl.position;
      throw new Error(`Indice d'ordre inconnu : ${cl.type}`);
    });
    if (ok) values.add(perm[check.query.position - 1]);
  }
  return values;
}

function sequenceTerm(rule, i) {
  if (rule.type === 'alt-num-letter') {
    if (i % 2 === 0) return String(rule.numStart + (i / 2) * rule.numStep);
    return String.fromCharCode(rule.letterStart.charCodeAt(0)
      + ((i - 1) / 2) * rule.letterStep);
  }
  if (rule.type === 'interleaved') {
    if (i % 2 === 0) {
      return String(rule.aMul !== undefined
        ? rule.aStart * (rule.aMul ** (i / 2))
        : rule.aStart + (i / 2) * rule.aStep);
    }
    return String(rule.bStart + ((i - 1) / 2) * rule.bStep);
  }
  throw new Error(`Règle de suite inconnue : ${rule.type}`);
}

const SIDES = { triangle: 3, square: 4, diamond: 4, bar: 4, pentagon: 5, hexagon: 6 };
const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

// Indices des choix satisfaisant la règle de params.check, re-dérivés.
// Retourne null si non vérifiable ainsi (définition matrix-gen non
// instanciée) ; lève si le check est mal formé.
export function satisfyingChoices(def) {
  const check = def.params && def.params.check;
  if (!check) return null;
  const choices = def.choices || [];
  const labels = choices.map((c) => c.label);
  const figKeys = choices.map((c) => (c.figure ? figureKey(c.figure) : null));
  const pick = (pred) => choices.map((_, i) => i).filter((i) => pred(i));

  switch (check.kind) {
    case 'matrix-gen': {
      if (def.model && def.choiceModels) return validateMatrix(def).satisfying;
      return null;
    }
    case 'cube-moves': {
      const after = applyCubeMoves(check.state, check.moves);
      const key = `cube(${after.U.hex},${after.L.hex},${after.R.hex})`;
      return pick((i) => figKeys[i] === key);
    }
    case 'cube-reachable': {
      const triples = reachableCubeTriples(check.state);
      return pick((i) => {
        const f = choices[i].figure;
        return f && f.kind === 'cube' && triples.has(`${f.top}|${f.left}|${f.right}`);
      });
    }
    case 'cube-face': {
      const after = applyCubeMoves(check.state, check.moves);
      return pick((i) => labels[i] === after[check.face].name);
    }
    case 'net-opposite': {
      const name = netOppositeName(check.net, check.query);
      return pick((i) => labels[i] === name);
    }
    case 'arith': {
      const value = evalArith(check.expr);
      return pick((i) => close(labelNumber(labels[i]), value));
    }
    case 'shape-transform': {
      const key = figureKey(transformShape(check.base, check.ops));
      return pick((i) => figKeys[i] === key);
    }
    case 'composite-transform': {
      const slotMaps = { rot90cw: [1, 3, 0, 2], mirrorV: [1, 0, 3, 2],
        mirrorH: [2, 3, 0, 1], rot90ccw: [2, 0, 3, 1] };
      let items = check.items;
      for (const op of check.ops) {
        items = items.map((it) => ({ ...it, slot: slotMaps[op][it.slot] }));
      }
      const key = figureKey({ kind: 'composite', items });
      return pick((i) => figKeys[i] === key);
    }
    case 'grid-marks': {
      const marks = {};
      for (const o of check.objects) {
        const [r, c] = applyGridOps(o.start, o.ops, check.rows, check.cols);
        if (r < 0 || r >= check.rows || c < 0 || c >= check.cols) {
          throw new Error(`Objet hors grille : ${o.shape} -> [${r},${c}]`);
        }
        marks[r * check.cols + c] = { kind: 'shape', shape: o.shape,
          ...(o.fill ? { fill: o.fill } : {}) };
      }
      const key = figureKey({ kind: 'grid', rows: check.rows, cols: check.cols, marks });
      return pick((i) => figKeys[i] === key);
    }
    case 'fold': {
      const { rows, cols, holes, fold } = check;
      const expected = new Set();
      for (const [r, c] of holes) {
        expected.add(`${r},${c}`);
        if (fold === 'vertical' || fold === 'both') expected.add(`${r},${cols - 1 - c}`);
        if (fold === 'horizontal' || fold === 'both') expected.add(`${rows - 1 - r},${c}`);
        if (fold === 'both') expected.add(`${rows - 1 - r},${cols - 1 - c}`);
        if (fold === 'diagonal') expected.add(`${c},${r}`);
      }
      return pick((i) => {
        const f = choices[i].figure;
        if (!f || f.kind !== 'grid') return false;
        const got = new Set(Object.keys(f.marks || {}).map((idx) => {
          const n = Number(idx);
          return `${Math.floor(n / cols)},${n % cols}`;
        }));
        return got.size === expected.size && [...expected].every((k) => got.has(k));
      });
    }
    case 'formula': {
      if (!Array.isArray(check.options) || check.options.length !== choices.length) {
        throw new Error('check.options non parallèle aux choix');
      }
      if (check.mode === 'tautology') {
        return pick((i) => {
          const names = [...formulaVars(check.options[i])];
          return allAssignments(names).every((vars) => evalFormula(check.options[i], vars));
        });
      }
      return pick((i) => evalFormula(check.options[i], check.vars || {}));
    }
    case 'entailment': {
      if (!Array.isArray(check.options) || check.options.length !== choices.length) {
        throw new Error('check.options non parallèle aux choix');
      }
      const names = new Set();
      check.premises.forEach((p) => formulaVars(p, names));
      check.options.forEach((o) => formulaVars(o.unknown || o, names));
      const models = allAssignments([...names])
        .filter((vars) => check.premises.every((p) => evalFormula(p, vars)));
      if (!models.length) throw new Error('Prémisses contradictoires');
      return pick((i) => {
        const opt = check.options[i];
        if (opt.unknown) {
          const vals = models.map((vars) => evalFormula(opt.unknown, vars));
          return vals.includes(true) && vals.includes(false);
        }
        return models.every((vars) => evalFormula(opt, vars));
      });
    }
    case 'syllogism': {
      if (!Array.isArray(check.options) || check.options.length !== choices.length) {
        throw new Error('check.options non parallèle aux choix');
      }
      const regionCount = 2 ** check.sets.length;
      const models = [];
      for (let mask = 0; mask < 2 ** regionCount; mask++) {
        const occupied = new Set();
        for (let r = 0; r < regionCount; r++) if (mask & (1 << r)) occupied.add(r);
        if (check.premises.every((p) => syllogismHolds(p, occupied, check.sets))) {
          models.push(occupied);
        }
      }
      if (!models.length) throw new Error('Prémisses syllogisme contradictoires');
      return pick((i) => models.every((m) => syllogismHolds(check.options[i], m, check.sets)));
    }
    case 'code': {
      const bySymbol = Object.fromEntries(
        Object.entries(check.map).map(([letter, sym]) => [sym, letter]));
      const decoded = [...check.code].map((sym) => bySymbol[sym]).join('');
      if (decoded.length !== [...check.code].length) throw new Error('Code indéchiffrable');
      return pick((i) => labels[i] === decoded);
    }
    case 'set-count': {
      let value;
      if (check.ask === 'union') value = check.a + check.b - check.both;
      else if (check.ask === 'both-from-union') value = check.a + check.b - check.union;
      else if (check.ask === 'union3') {
        value = check.a + check.b + check.c - check.ab - check.ac - check.bc + check.abc;
      } else throw new Error(`set-count ask inconnu : ${check.ask}`);
      return pick((i) => close(labelNumber(labels[i]), value));
    }
    case 'assignment': {
      const values = assignmentPossibleValues(check);
      if (values.size !== 1) throw new Error(`Appariement non unique : ${[...values]}`);
      return pick((i) => values.has(labels[i]));
    }
    case 'ordering': {
      const values = orderingPossibleValues(check);
      if (values.size !== 1) throw new Error(`Ordre non unique : ${[...values]}`);
      return pick((i) => values.has(labels[i]));
    }
    case 'sequence-next': {
      check.series.forEach((term, i) => {
        if (sequenceTerm(check.rule, i) !== term) {
          throw new Error(`Série incohérente à l'indice ${i}`);
        }
      });
      const expected = sequenceTerm(check.rule, check.series.length);
      return pick((i) => labels[i] === expected);
    }
    case 'clock-angle': {
      const minute = (check.m % 60) * 6;
      const hour = ((check.h % 12) * 30 + check.m * 0.5) % 360;
      const diff = Math.abs(hour - minute) % 360;
      const value = Math.min(diff, 360 - diff);
      return pick((i) => close(labelNumber(labels[i]), value));
    }
    case 'day-offset': {
      const day = DAYS[(((check.start + check.offset) % 7) + 7) % 7];
      return pick((i) => labels[i] === day);
    }
    case 'analogy': {
      const { a, b, c } = check;
      const out = { ...c };
      const rotDelta = ((b.rotation || 0) - (a.rotation || 0) + 360) % 360;
      if (rotDelta) out.rotation = ((c.rotation || 0) + rotDelta) % 360;
      if ((b.fill || 'solid') !== (a.fill || 'solid')) out.fill = b.fill || 'solid';
      const countDelta = (b.count || 1) - (a.count || 1);
      if (countDelta) out.count = (c.count || 1) + countDelta;
      const key = figureKey(out);
      return pick((i) => figKeys[i] === key);
    }
    case 'figure-sequence': {
      const { items, rule } = check;
      for (let i = 1; i < items.length; i++) {
        const prev = items[i - 1]; const cur = items[i];
        if (rule.shapeCycle) {
          const idx = rule.shapeCycle.indexOf(prev.shape);
          if (rule.shapeCycle[(idx + 1) % rule.shapeCycle.length] !== cur.shape) {
            throw new Error(`Suite incohérente (forme, indice ${i})`);
          }
        }
        if (rule.rotStep
            && ((cur.rotation || 0) - (prev.rotation || 0) + 360) % 360 !== rule.rotStep % 360) {
          throw new Error(`Suite incohérente (rotation, indice ${i})`);
        }
        if (rule.fillCycle) {
          const idx = rule.fillCycle.indexOf(prev.fill || 'solid');
          if (rule.fillCycle[(idx + 1) % rule.fillCycle.length] !== (cur.fill || 'solid')) {
            throw new Error(`Suite incohérente (remplissage, indice ${i})`);
          }
        }
        if (rule.countStep && (cur.count || 1) - (prev.count || 1) !== rule.countStep) {
          throw new Error(`Suite incohérente (nombre, indice ${i})`);
        }
      }
      const last = items[items.length - 1];
      const next = { ...last };
      if (rule.shapeCycle) {
        next.shape = rule.shapeCycle[
          (rule.shapeCycle.indexOf(last.shape) + 1) % rule.shapeCycle.length];
      }
      if (rule.rotStep) next.rotation = ((last.rotation || 0) + rule.rotStep) % 360;
      if (rule.fillCycle) {
        next.fill = rule.fillCycle[
          (rule.fillCycle.indexOf(last.fill || 'solid') + 1) % rule.fillCycle.length];
      }
      if (rule.countStep) next.count = (last.count || 1) + rule.countStep;
      const key = figureKey(next);
      return pick((i) => figKeys[i] === key);
    }
    case 'intruder': {
      const values = choices.map((c) => {
        const f = c.figure || {};
        if (check.property === 'fill') return f.fill || 'solid';
        if (check.property === 'shape') return f.shape;
        if (check.property === 'count') return f.count || 1;
        if (check.property === 'sides') return SIDES[f.shape];
        throw new Error(`Propriété intrus inconnue : ${check.property}`);
      });
      return pick((i) => values.filter((v) => v === values[i]).length === 1
        && new Set(values.filter((_, j) => j !== i)).size === 1);
    }
    case 'xor': {
      const expected = [...check.a.filter((s) => !check.b.includes(s)),
        ...check.b.filter((s) => !check.a.includes(s))].sort((x, y) => x - y);
      const key = figureKey({ kind: 'composite',
        items: expected.map((slot) => ({ kind: 'shape', shape: check.shape,
          fill: check.fill, slot })) });
      return pick((i) => figKeys[i] === key);
    }
    case 'matrix-fixed': {
      const cells = check.cells;
      return pick((i) => {
        const cand = choices[i].figure;
        if (!cand) return false;
        return check.attrs.every((attr) => {
          const val = (f) => (attr === 'fill' ? (f.fill || 'solid') : f[attr]);
          const rowSet = new Set([cells[0], cells[1], cells[2]].map(val));
          const colSet = new Set([cells[0], cells[3], cells[6]].map(val));
          const row3 = new Set([cells[6], cells[7], cand].map(val));
          const col3 = new Set([cells[2], cells[5], cand].map(val));
          const eq = (s, t) => s.size === t.size && [...s].every((v) => t.has(v));
          return eq(row3, rowSet) && eq(col3, colSet);
        });
      });
    }
    default:
      throw new Error(`check.kind inconnu : ${check.kind}`);
  }
}

/* ---------- Vérification d'une définition / instance ---------- */
export function verifyDefinition(def) {
  const errors = [];
  const at = def.id || '?';
  if (!def.id) errors.push('id manquant');
  if (!def.family) errors.push('family manquante');
  if (!def.domain) errors.push('domain manquant');
  if (!def.subcategory) errors.push('subcategory manquante');
  if (!def.category) errors.push('category manquante');
  if (!SPATIAL_LEVELS.includes(def.level)) errors.push(`niveau invalide « ${def.level} »`);
  if (!def.prompt) errors.push('consigne manquante');
  if (!def.explanation) errors.push('explication manquante');
  if (!(def.recommendedSec > 0)) errors.push('recommendedSec absent ou invalide');

  const isMatrixDef = def.type === 'matrix-gen' && !def.choices;
  if (!isMatrixDef) {
    if (!Array.isArray(def.choices) || def.choices.length < 2) {
      errors.push('choix insuffisants');
    } else {
      const keys = def.choices.map(choiceKey);
      if (new Set(keys).size !== keys.length) errors.push('choix en double (visuellement)');
      if (typeof def.answer !== 'number' || def.answer < 0 || def.answer >= def.choices.length) {
        errors.push('bonne réponse hors des choix');
      }
    }
  }
  for (const fig of collectFigures(def)) {
    errors.push(...checkFigureGeometry(fig));
  }
  let satisfying = null;
  try {
    satisfying = satisfyingChoices(def);
  } catch (e) {
    errors.push(`re-dérivation impossible : ${e.message}`);
  }
  if (satisfying !== null) {
    if (satisfying.length !== 1) {
      errors.push(`unicité violée : ${satisfying.length} choix satisfaisant(s) [${satisfying}]`);
    } else if (satisfying[0] !== def.answer) {
      errors.push(`réponse déclarée ${def.answer} ≠ choix satisfaisant ${satisfying[0]}`);
    }
  }
  if (def.model && def.choiceModels) {
    const check = validateMatrix(def);
    if (!check.valid) errors.push(...check.errors.map((e) => `matrice : ${e}`));
  }
  return { id: at, ok: errors.length === 0, errors, satisfying };
}

/* ---------- Comptages ---------- */
export function countBySubcategoryLevel(bank = spatialExpertBank) {
  const counts = {};
  for (const q of bank) {
    const sub = q.subcategory || q.category;
    counts[sub] = counts[sub] || { total: 0 };
    counts[sub][q.level] = (counts[sub][q.level] || 0) + 1;
    counts[sub].total += 1;
  }
  const byLevel = {};
  for (const q of bank) byLevel[q.level] = (byLevel[q.level] || 0) + 1;
  return { total: bank.length, bySubcategory: counts, byLevel,
    childTotal: bank.filter((q) => ['Facile', 'Intermédiaire'].includes(q.level)).length };
}

/* ---------- Vérification de la banque + instances échantillonnées ----------
   Chaque définition est vérifiée telle quelle, puis instanciée `samples`
   fois (mélange des choix ; génération pour les matrices) et chaque
   instance revérifiée : unicité après mélange/génération incluse. */
export function verifySpatialExpertBank(bank = spatialExpertBank, options = {}) {
  const samples = options.samples ?? 20;
  const rng = options.rng || mulberry32(options.seed ?? 20261220);
  const errors = [];
  const ids = new Set();
  for (const q of bank) {
    if (ids.has(q.id)) errors.push(`${q.id} : id en double`);
    ids.add(q.id);
  }
  const perDefinition = bank.map((def) => {
    const result = verifyDefinition(def);
    result.errors.forEach((e) => errors.push(`${def.id} : ${e}`));
    return result;
  });
  let instancesChecked = 0;
  for (const def of bank) {
    for (let i = 0; i < samples; i++) {
      const instance = instantiateSpatialExpert(def, { rng });
      const result = verifyDefinition(instance);
      instancesChecked += 1;
      if (!result.ok) {
        errors.push(`${def.id} instance ${i} : ${result.errors.join(' ; ')}`);
        break;
      }
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    counts: countBySubcategoryLevel(bank),
    perDefinition,
    instancesChecked,
  };
}
