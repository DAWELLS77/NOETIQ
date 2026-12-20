// Vérification du renfort Vitesse (js/data/speed-extended.js, spd-21..52).
// Fichier séparé de tools/verify.mjs pour éviter les conflits d'édition
// entre chantiers parallèles ; à fusionner dans verify.mjs à l'intégration
// (voir les contrôles « À AJOUTER » en fin de fichier).
//
// Usage : node tools/verify-speed.mjs
// Contrôles :
//  1. compteurs banque avant/après (adulte/enfant, domaine vitesse) ;
//  2. unicité : 300 instances par définition, bonne réponse RE-DÉRIVÉE ici
//     indépendamment de answer (stimulus affiché relu, consigne parsée
//     pour les types textuels), exactement une bonne réponse, distracteurs
//     faux et distincts ; accord avec verifySpeedExtendedInstance() ;
//  3. géométrie : SVG produits par figureSVG (js/ui.js) parsés, toutes les
//     coordonnées contenues dans le viewBox ;
//  4. équilibre des positions de bonne réponse ;
//  5. variété des instances (signatures distinctes par définition) ;
//  6. intégration : banque, entraînement, évaluations, formes parallèles
//     (pool vitesse par niveau, réutilisation entre formes A-D) ;
//  7. déterminisme sous RNG ensemencé (contrat formes parallèles).

import {
  banks, instantiate, validateBank, totalBankSize, buildEvaluation,
  questionsForFamily, ITEM_BANK_VERSION,
} from '../js/questions.js';
import {
  speedExtendedBank, instantiateSpeedExtended, verifySpeedExtendedInstance,
  SPEED_EXTENDED_KINDS,
} from '../js/data/speed-extended.js';
import { figureSVG } from '../js/ui.js';
import { trainingPool, selectTrainingQuestions } from '../js/training.js';
import { buildParallelForm, formOverlap } from '../js/parallel-forms.js';
import { evaluationById } from '../js/config.js';

let checks = 0;
let failures = 0;
function ok(cond, label) {
  checks += 1;
  if (!cond) { failures += 1; console.error(`  ✗ ${label}`); }
  return cond;
}

const INSTANCES_PER_DEF = 300;
const NEW_IDS = new Set(speedExtendedBank.map((d) => d.id));

/* ---------- 1. Compteurs ---------- */
console.log('== Compteurs banque ==');
const speedDomain = banks.speed.filter((q) => q.domain === 'speed');
const childLevels = ['Facile', 'Intermédiaire'];
const speedChild = speedDomain.filter((q) => childLevels.includes(q.level));
console.log(`  total adulte ${totalBankSize('adult')} (avant 417), enfant ${totalBankSize('child')} (avant 221)`);
console.log(`  famille speed ${banks.speed.length} (avant 52), domaine speed ${speedDomain.length} (avant 40), enfant domaine speed ${speedChild.length} (avant 20)`);
console.log(`  version banque : ${ITEM_BANK_VERSION}`);
ok(speedExtendedBank.length === 32, '32 nouvelles définitions');
ok(totalBankSize('adult') === 449, 'banque adulte = 449');
ok(totalBankSize('child') === 237, 'banque enfant = 237');
ok(speedDomain.length === 72, 'domaine speed = 72');
ok(speedChild.length === 36, 'domaine speed enfant = 36');
for (const level of ['Facile', 'Intermédiaire', 'Difficile', 'Expert']) {
  ok(speedExtendedBank.filter((d) => d.level === level).length === 8,
    `8 définitions ${level}`);
  const pool = speedDomain.filter((q) => q.level === level).length;
  console.log(`  pool domaine speed ${level} : ${pool} (avant ${pool - 8})`);
  ok(pool === 18, `pool speed ${level} = 18`);
}
for (const { kind } of SPEED_EXTENDED_KINDS) {
  ok(speedExtendedBank.filter((d) => d.params.kind === kind).length === 4,
    `4 définitions du type ${kind} (une par niveau)`);
}
ok(validateBank('speed', banks.speed).length === 0, 'validateBank(speed) sans erreur');
ok(new Set(banks.speed.map((q) => q.id)).size === banks.speed.length, 'ids speed uniques');
ok(speedExtendedBank.every((d) => d.family === 'speed' && d.domain === 'speed'
  && d.generator === 'speed-extended' && d.prompt && d.explanation),
  'métadonnées des nouvelles définitions complètes');

/* ---------- 2-5. Unicité, géométrie, positions, variété ---------- */

// Re-dérivation INDÉPENDANTE : ne lit ni answer ni params.check pour les
// types figuratifs (stimulus relu) ; pour les types textuels, parse la
// consigne affichée (code, opérandes, suite) et recalcule.
const figKey = (f) => JSON.stringify({
  shape: f.shape, fill: f.fill || 'solid',
  color: f.color || '#1b3a63', rotation: f.rotation || 0,
});

function rederive(inst) {
  const kind = inst.params.kind;
  const labels = inst.choices.map((c) => c.label);
  const numeric = labels.map((l) => Number.parseInt(l, 10));
  if (kind === 'symbol-search-row') {
    const present = inst.stimulus.row.some((f) => figKey(f) === figKey(inst.stimulus.target));
    return [present ? 0 : 1];
  }
  if (kind === 'count-in-grid') {
    const count = inst.stimulus.cells
      .filter((f) => figKey(f) === figKey(inst.stimulus.target)).length;
    return numeric.flatMap((v, i) => (v === count ? [i] : []));
  }
  if (kind === 'compare-config') {
    const a = inst.stimulus.a.items.map(figKey).join('|');
    const b = inst.stimulus.b.items.map(figKey).join('|');
    return [a === b ? 0 : 1];
  }
  if (kind === 'intruder-position') {
    const keys = inst.figure.items.map(figKey);
    const counts = {};
    keys.forEach((k) => { counts[k] = (counts[k] || 0) + 1; });
    const odd = keys.flatMap((k, i) => (counts[k] === 1 ? [i + 1] : []));
    if (odd.length !== 1) return odd.map(() => -1); // intrus non unique
    return labels.flatMap((l, i) =>
      (Number.parseInt(l.replace(/\D/g, ''), 10) === odd[0] ? [i] : []));
  }
  if (kind === 'match-model') {
    return inst.choices.flatMap((c, i) =>
      (c.figure && figKey(c.figure) === figKey(inst.stimulus.model) ? [i] : []));
  }
  if (kind === 'code-operation') {
    // Parse le code ET la question depuis la consigne affichée.
    const code = {};
    for (const m of inst.prompt.matchAll(/(\S) = (\d)/g)) code[m[1]] = Number(m[2]);
    const q = inst.prompt.match(/Combien font (\S) ([+−×]) (\S) \?/);
    if (!q) return [];
    const x = code[q[1]]; const y = code[q[3]];
    const expected = q[2] === '+' ? x + y : q[2] === '−' ? x - y : x * y;
    return numeric.flatMap((v, i) => (v === expected ? [i] : []));
  }
  if (kind === 'mental-math') {
    // Parse les montants de la consigne et recalcule selon la formulation.
    const nums = [...inst.prompt.matchAll(/(\d+) gourdes/g)].map((m) => Number(m[1]));
    const qty = inst.prompt.match(/(\d+) (?:fois|unités)/);
    let expected = null;
    if (/Combien te rend-on/.test(inst.prompt) && nums.length === 2) {
      expected = Math.max(...nums) - Math.min(...nums); // billet − prix
    } else if (/Combien te rend-on/.test(inst.prompt) && nums.length === 3) {
      expected = nums[2] - nums[0] - nums[1]; // billet cité en dernier
    } else if (/Combien coûtent/.test(inst.prompt)) {
      expected = nums[0] * Number(qty[1]);
    } else if (/plus .* à \d+ gourdes/.test(inst.prompt)) {
      expected = Number(qty[1]) * nums[0] + nums[1];
    } else if (/en tout/.test(inst.prompt) && nums.length === 2) {
      expected = nums[0] + nums[1];
    }
    if (expected === null) return [];
    return numeric.flatMap((v, i) => (v === expected ? [i] : []));
  }
  if (kind === 'fast-sequence') {
    // Relit les termes affichés et applique la règle de params.check
    // (la règle elle-même est la donnée de re-dérivation du type suite).
    const shown = inst.prompt.split('\n')[1].split('·')
      .map((s) => s.trim()).filter((s) => s && s !== '?').map(Number);
    const check = inst.params.check;
    if (JSON.stringify(shown) !== JSON.stringify(check.terms)) return [];
    const last = shown.at(-1);
    let next;
    if (check.rule === 'add') next = last + check.step;
    else if (check.rule === 'sub') next = last - check.step;
    else if (check.rule === 'mul') next = last * check.factor;
    else if (check.rule === 'alternate-add') next = last + check.steps[(shown.length - 1) % 2];
    else if (check.rule === 'double-plus') next = last * 2 + check.constant;
    else if (check.rule === 'affine') next = last * check.factor + check.constant;
    else if (check.rule === 'growing-gaps') next = last + check.firstGap + shown.length - 1;
    return numeric.flatMap((v, i) => (v === next ? [i] : []));
  }
  return [];
}

// Géométrie : parse chaque SVG produit par figureSVG pour les figures de
// l'instance, vérifie que toutes les coordonnées (y compris après
// rotation, bornes recalculées) restent dans le viewBox.
function svgBoundsErrors(svg) {
  const errors = [];
  const vb = svg.match(/viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/);
  if (!vb) return ['viewBox absent'];
  const [minX, minY, w, h] = vb.slice(1).map(Number);
  const maxX = minX + w; const maxY = minY + h;
  const eps = 0.6; // stroke-width 3 centré sur le trait : marge visuelle
  const checkPoint = (x, y, r = 0) => {
    if (x - r < minX - eps || x + r > maxX + eps
      || y - r < minY - eps || y + r > maxY + eps) {
      errors.push(`point (${x},${y}) r=${r} hors viewBox ${w}×${h}`);
    }
  };
  // Rotations : <g transform="rotate(a cx cy)">…</g> — on borne le contenu
  // tourné par le cercle circonscrit autour du centre de rotation.
  const rotated = [...svg.matchAll(/<g transform="rotate\((-?[\d.]+) ([\d.]+) ([\d.]+)\)">(.*?)<\/g>/g)];
  const plain = svg.replace(/<g transform="rotate\([^)]*\)">.*?<\/g>/g, '');
  const scan = (chunk, center) => {
    for (const m of chunk.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)"/g)) {
      const [cx, cy, r] = m.slice(1).map(Number);
      if (center) checkPoint(center[0], center[1],
        Math.hypot(cx - center[0], cy - center[1]) + r);
      else checkPoint(cx, cy, r);
    }
    for (const m of chunk.matchAll(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/g)) {
      const [x, y, rw, rh] = m.slice(1).map(Number);
      const corners = [[x, y], [x + rw, y], [x, y + rh], [x + rw, y + rh]];
      if (center) {
        checkPoint(center[0], center[1],
          Math.max(...corners.map(([px, py]) => Math.hypot(px - center[0], py - center[1]))));
      } else corners.forEach(([px, py]) => checkPoint(px, py));
    }
    for (const m of chunk.matchAll(/<polygon points="([^"]+)"/g)) {
      const pts = m[1].trim().split(/\s+/).map((p) => p.split(',').map(Number));
      if (center) {
        checkPoint(center[0], center[1],
          Math.max(...pts.map(([px, py]) => Math.hypot(px - center[0], py - center[1]))));
      } else pts.forEach(([px, py]) => checkPoint(px, py));
    }
    for (const m of chunk.matchAll(/<path d="([^"]+)"/g)) {
      // Parse du chemin (M/L/C absolus, h/v relatifs, Z) : points absolus
      // atteints, points de contrôle inclus (ils bornent les courbes).
      const tokens = m[1].match(/[MLChvZ]|-?\d+\.?\d*/g) || [];
      const pts = [];
      let x = 0; let y = 0; let cmd = null;
      for (let i = 0; i < tokens.length;) {
        if (/[MLChvZ]/.test(tokens[i])) { cmd = tokens[i]; i += 1; if (cmd === 'Z') continue; }
        if (cmd === 'M' || cmd === 'L') {
          x = Number(tokens[i]); y = Number(tokens[i + 1]); i += 2;
          pts.push([x, y]); cmd = 'L';
        } else if (cmd === 'C') {
          for (let k = 0; k < 3; k++) {
            pts.push([Number(tokens[i]), Number(tokens[i + 1])]); i += 2;
          }
          [x, y] = pts.at(-1);
        } else if (cmd === 'h') { x += Number(tokens[i]); i += 1; pts.push([x, y]); }
        else if (cmd === 'v') { y += Number(tokens[i]); i += 1; pts.push([x, y]); }
        else break;
      }
      if (center) {
        checkPoint(center[0], center[1],
          Math.max(...pts.map(([px, py]) => Math.hypot(px - center[0], py - center[1]))));
      } else {
        pts.forEach(([px, py]) => checkPoint(px, py));
      }
    }
  };
  scan(plain, null);
  for (const m of rotated) scan(m[4], [Number(m[2]), Number(m[3])]);
  return errors;
}

function instanceFigures(inst) {
  const figs = [];
  if (inst.figure) figs.push(inst.figure);
  const s = inst.stimulus;
  if (s) {
    if (s.target) figs.push(s.target);
    if (s.row) figs.push({ kind: 'row', items: s.row });
    if (s.a) figs.push(s.a, s.b);
    if (s.model) figs.push(s.model);
    if (s.cells) figs.push(...s.cells);
  }
  for (const c of inst.choices || []) if (c.figure) figs.push(c.figure);
  return figs;
}

console.log(`== Unicité / géométrie / positions (${INSTANCES_PER_DEF} instances/définition) ==`);
let totalInstances = 0;
let totalSvg = 0;
for (const def of speedExtendedBank) {
  const positions = {};
  const signatures = new Set();
  let bad = 0;
  for (let i = 0; i < INSTANCES_PER_DEF; i++) {
    const inst = instantiate(def);
    totalInstances += 1;
    const correct = rederive(inst);
    const exported = verifySpeedExtendedInstance(inst);
    const choiceKeys = inst.choices.map((c) =>
      (c.figure ? figKey(c.figure) : `label:${c.label}`));
    const problems = [];
    if (correct.length !== 1) problems.push(`re-dérivation: ${correct.length} bonne(s) réponse(s)`);
    else if (correct[0] !== inst.answer) problems.push(`answer=${inst.answer} ≠ re-dérivé ${correct[0]}`);
    if (!exported.ok) problems.push(`vérificateur exporté: ${exported.errors.join('; ')}`);
    if (new Set(choiceKeys).size !== choiceKeys.length) problems.push('choix en double');
    if (inst.type !== 'speed-choice') problems.push(`type=${inst.type}`);
    for (const fig of instanceFigures(inst)) {
      totalSvg += 1;
      const errs = svgBoundsErrors(figureSVG(fig, 200));
      if (errs.length) problems.push(`géométrie: ${errs[0]}`);
    }
    if (problems.length) {
      bad += 1;
      if (bad <= 2) console.error(`  ✗ ${def.id} instance ${i}: ${problems.join(' | ')}`);
    }
    positions[inst.answer] = (positions[inst.answer] || 0) + 1;
    signatures.add(JSON.stringify({
      p: inst.prompt, s: inst.stimulus, f: inst.figure,
      c: inst.choices.map((c) => c.label || figKey(c.figure)),
    }));
  }
  ok(bad === 0, `${def.id} (${def.level}, ${def.params.kind}) : ${INSTANCES_PER_DEF} instances uniques et valides`);
  // Équilibre des positions : chaque position entre 40 % et 160 % de
  // l'attendu uniforme (bornes larges, 300 tirages).
  const nChoices = Math.max(...Object.keys(positions).map(Number)) + 1;
  const expected = INSTANCES_PER_DEF / nChoices;
  const balanced = Object.values(positions).every(
    (n) => n >= expected * 0.4 && n <= expected * 1.6)
    && Object.keys(positions).length === nChoices;
  ok(balanced, `${def.id} positions équilibrées ${JSON.stringify(positions)}`);
  console.log(`  ${def.id} ${def.level.padEnd(14)} ${def.params.kind.padEnd(20)} positions ${JSON.stringify(positions)} signatures distinctes ${signatures.size}/${INSTANCES_PER_DEF}`);
  ok(signatures.size >= INSTANCES_PER_DEF * 0.5,
    `${def.id} variété des instances (${signatures.size} signatures)`);
}
console.log(`  ${totalInstances} instances, ${totalSvg} SVG parsés`);

/* ---------- 6. Intégration pools ---------- */
console.log('== Intégration (entraînement, évaluations, formes) ==');
const trainAdult = trainingPool('speed', 'adult');
const trainChild = trainingPool('speed', 'child');
console.log(`  pool entraînement vitesse : adulte ${trainAdult.length}, enfant ${trainChild.length}, nouvelles définitions adulte ${trainAdult.filter((q) => NEW_IDS.has(q.id)).length}, enfant ${trainChild.filter((q) => NEW_IDS.has(q.id)).length}`);
ok(trainAdult.filter((q) => NEW_IDS.has(q.id)).length === 32, 'entraînement adulte : 32 nouvelles définitions tirables');
ok(trainChild.filter((q) => NEW_IDS.has(q.id)).length === 16, 'entraînement enfant : 16 nouvelles définitions tirables');
ok(trainChild.every((q) => childLevels.includes(q.level)), 'entraînement enfant : aucun Difficile/Expert');

// Tirage réel entraînement + famille + évaluation : les nouvelles
// définitions doivent effectivement sortir, instanciées et valides.
let drawnNew = 0; let drawnTotal = 0;
for (let i = 0; i < 200; i++) {
  for (const q of selectTrainingQuestions({ domainId: 'speed', mode: 'adult', count: 8 })) {
    drawnTotal += 1;
    if (NEW_IDS.has(q.id)) {
      drawnNew += 1;
      ok(rederive(q).length === 1 && rederive(q)[0] === q.answer,
        `instance entraînement ${q.id} valide`);
    }
  }
}
console.log(`  entraînement : ${drawnNew}/${drawnTotal} questions tirées sont de nouvelles définitions`);
ok(drawnNew > drawnTotal * 0.2, 'les nouvelles définitions sortent en entraînement');

let evalNew = 0; let evalSpeed = 0;
for (let i = 0; i < 100; i++) {
  const built = buildEvaluation(evaluationById('eval-approfondie'), 'adult');
  for (const q of built.questions.filter((x) => x.domain === 'speed' && !x.practice)) {
    evalSpeed += 1;
    if (NEW_IDS.has(q.id)) evalNew += 1;
  }
}
console.log(`  évaluation approfondie : ${evalNew}/${evalSpeed} questions vitesse sont de nouvelles définitions (100 constructions)`);
ok(evalNew > 0, 'les nouvelles définitions sortent en évaluation');

const familyDraw = questionsForFamily('speed', 'child', { count: 10 });
ok(familyDraw.every((q) => childLevels.includes(q.level)), 'famille speed enfant : niveaux bornés');

// Formes parallèles : pool vitesse par niveau vs emplacements.
// Approfondie adulte : 2 emplacements/niveau/forme × 4 formes = 8 ;
// pool 18/niveau → définitions disjointes entre formes, aucune réutilisation.
for (const evaluationId of ['eval-courte', 'eval-standard', 'eval-approfondie']) {
  for (const mode of ['adult', 'child']) {
    const forms = ['A', 'B', 'C', 'D'].map((formId) =>
      buildParallelForm({ formId, evaluationId, mode }));
    const speedIds = forms.map((f) => f.questions
      .filter((q) => q.domain === 'speed' && !q.practice).map((q) => q.id));
    const all = speedIds.flat();
    const reused = all.length - new Set(all).size;
    const newInForms = all.filter((id) => NEW_IDS.has(id)).length;
    console.log(`  formes ${evaluationId}/${mode} : vitesse ${all.length} emplacements, ${new Set(all).size} définitions distinctes, réutilisations ${reused}, nouvelles définitions ${newInForms}`);
    ok(reused === 0, `formes ${evaluationId}/${mode} : aucune réutilisation de définition vitesse`);
    for (const form of forms) {
      for (const q of form.questions.filter((x) => NEW_IDS.has(x.id))) {
        const correct = rederive(q);
        ok(correct.length === 1 && correct[0] === q.answer,
          `forme ${form.formId || ''} ${evaluationId}/${mode} ${q.id} valide`);
      }
    }
    const overlap = formOverlap(forms[0], forms[1]);
    console.log(`    recouvrement A∩B (tous domaines) : ${JSON.stringify(overlap.sharedIds ? overlap.sharedIds.length : overlap)}`);
  }
}

/* ---------- 7. Déterminisme ensemencé ---------- */
console.log('== Déterminisme (contrat formes parallèles) ==');
function seededRandom(seedText) {
  let state = 2166136261;
  for (const ch of seedText) { state ^= ch.codePointAt(0); state = Math.imul(state, 16777619); }
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
for (const def of speedExtendedBank) {
  const a = instantiateSpeedExtended(def, { rng: seededRandom(`test|${def.id}`) });
  const b = instantiateSpeedExtended(def, { rng: seededRandom(`test|${def.id}`) });
  ok(JSON.stringify(a) === JSON.stringify(b), `${def.id} déterministe à graine égale`);
  // Et via substitution de Math.random, comme instantiateSeeded des formes.
  const original = Math.random;
  Math.random = seededRandom(`formes|${def.id}`);
  const c = instantiate(JSON.parse(JSON.stringify(def)));
  Math.random = seededRandom(`formes|${def.id}`);
  const d = instantiate(JSON.parse(JSON.stringify(def)));
  Math.random = original;
  ok(JSON.stringify(c) === JSON.stringify(d), `${def.id} déterministe via Math.random ensemencé`);
}

console.log(`\n${checks} contrôles, ${failures} échec(s)`);
if (failures) process.exit(1);
console.log('Renfort Vitesse : OK');

/* À AJOUTER dans tools/verify.mjs à l'intégration (ne pas retirer
   d'existant, mettre à jour les compteurs) :
   - ligne ~765 : ITEM_BANK_VERSION = '2026-12-20-ht-spatial-vitesse'
   - ligne ~950 : totalBankSize adulte 449 / enfant 237
   - importer speedExtendedBank + verifySpeedExtendedInstance et
     contrôler : 32 définitions spd-21..52, 8/niveau, domaine speed 72,
     unicité sur instances (ou lancer tools/verify-speed.mjs). */
