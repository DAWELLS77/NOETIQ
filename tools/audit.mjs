// Audit scientifique et qualité de NOETIQ (étape 25) — script réutilisable.
//
// Usage :
//   node tools/audit.mjs              rapport lisible + chiffres
//   node tools/audit.mjs --json       mêmes chiffres en JSON (outillage)
//   node tools/audit.mjs --samples 80 tirages par définition générée
//                                     (défaut : 40, graine fixe, donc
//                                     résultats reproductibles)
//
// Ce que l'audit mesure (chiffres réels, jamais inventés) :
//   1. structure de la banque (familles × niveaux, domaines, types,
//      catégories, métadonnées, explications) ;
//   2. qualité des questions fixes (position de la bonne réponse et
//      biais de longueur des options, doublons, quasi-doublons,
//      ambiguïtés détectables, négations, réponses texte/numériques) ;
//   3. générateurs (mémoire, vitesse, banque étendue) par échantillonnage
//      déterministe : validité de chaque instance, unicité de la bonne
//      réponse, distribution des positions, diversité des énoncés ;
//   4. équilibre et couverture (enfant/adulte/expert, évaluations) ;
//   5. temps recommandés vs durées annoncées des tests ;
//   6. scoring (hasard de base, granularité par domaine, normes absentes) ;
//   7. biais culturels/linguistiques détectables par mots-clés
//      (monnaie, prénoms, contextes, tutoiement, lisibilité) ;
//   8. PWA (manifest, icônes PNG réelles, couverture du cache du
//      service worker comparée aux fichiers présents) ;
//   9. export pilote anonymisé (consentement, champs interdits).
//
// Code de sortie : 1 si un problème CRITIQUE est trouvé (banque
// invalide, instance générée incorrecte, fichier statique absent du
// cache, manifest/icône invalide, fuite dans l'export pilote),
// 0 sinon. Les avertissements (biais, déséquilibres, culture) sont
// rapportés sans faire échouer : ils relèvent de décisions humaines,
// voir AUDIT.md pour l'interprétation et les recommandations.

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { BANKS } from '../js/data/index.js';
import { extendedBank } from '../js/data/extended.js';
import {
  banks, validateBank, instantiate, questionMetadata, totalBankSize,
} from '../js/questions.js';
import { FAMILIES, PARCOURS, EVALUATIONS, LEVELS, MODES } from '../js/config.js';
import {
  checkAnswer, canonicalText, DOMAINS, experimentalIndex,
} from '../js/scoring.js';
import {
  SCORING_VERSION, calibrationStatus, standardizedScore, percentile,
  confidenceInterval,
} from '../js/psychometrics.js';
import {
  buildPilotExport, validatePilotExport, pilotExportToCSV,
} from '../js/pilot-export.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const asJson = args.includes('--json');
const samplesArg = args.indexOf('--samples');
const SAMPLES = samplesArg >= 0 ? Math.max(1, Number(args[samplesArg + 1]) || 40) : 40;

const critical = [];
const warnings = [];
const report = { samplesPerDefinition: SAMPLES };

function crit(message) { critical.push(message); }
function warn(message) { warnings.push(message); }
function countBy(items, keyFn) {
  const out = {};
  for (const item of items) {
    const key = keyFn(item);
    if (key === null || key === undefined) continue;
    out[key] = (out[key] || 0) + 1;
  }
  return out;
}
function stats(values) {
  const v = values.filter((x) => typeof x === 'number' && Number.isFinite(x))
    .sort((a, b) => a - b);
  if (!v.length) return { n: 0, min: null, median: null, mean: null, max: null };
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const median = v.length % 2 ? v[(v.length - 1) / 2]
    : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return {
    n: v.length, min: v[0], median: round2(median),
    mean: round2(mean), max: v[v.length - 1],
  };
}
function round2(x) { return Math.round(x * 100) / 100; }
function pct(part, total) { return total ? round2((part / total) * 100) : null; }
function normalize(s) {
  return String(s ?? '').toLowerCase().normalize('NFD')
    .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
/* p-value du khi-deux via la gamma incomplète régularisée
 * (série / fraction continue, Numerical Recipes). */
function gammaP(a, x) {
  if (x < 0 || a <= 0) return null;
  if (x === 0) return 0;
  const gln = (z) => {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = z; let tmp = z + 5.5;
    tmp -= (z + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (const coef of c) { y += 1; ser += coef / y; }
    return -tmp + Math.log((2.5066282746310005 * ser) / z);
  };
  if (x < a + 1) {
    let ap = a; let sum = 1 / a; let del = sum;
    for (let n = 0; n < 200; n++) {
      ap += 1; del *= x / ap; sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    return sum * Math.exp(-x + a * Math.log(x) - gln(a));
  }
  let b = x + 1 - a; let c = 1e300; let d = 1 / b; let h = d;
  for (let i = 1; i < 200; i++) {
    const an = -i * (i - a);
    b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return 1 - Math.exp(-x + a * Math.log(x) - gln(a)) * h;
}
function chiSquare(observed, expected) {
  let chi2 = 0;
  for (let i = 0; i < observed.length; i++) {
    if (expected[i] > 0) chi2 += ((observed[i] - expected[i]) ** 2) / expected[i];
  }
  const df = observed.length - 1;
  const p = df > 0 ? 1 - gammaP(df / 2, chi2 / 2) : null;
  return { chi2: round2(chi2), df, p: p === null ? null : Number(p.toFixed(6)) };
}

/* ------------------------------------------------------------------ */
/* 1. Structure de la banque                                          */
/* ------------------------------------------------------------------ */
const allDefs = FAMILIES.flatMap((fam) => banks[fam.id] || []);
const baseDefs = FAMILIES.flatMap((fam) => BANKS[fam.id] || []);
const fixedDefs = baseDefs.filter((q) => !['memory', 'speed'].includes(q.type));
const generatedDefs = allDefs.filter((q) => ['memory', 'speed', 'extended'].includes(q.type));

const bankSection = {
  totalDefinitions: allDefs.length,
  baseDefinitions: baseDefs.length,
  extendedDefinitions: extendedBank.length,
  fixedQuestions: fixedDefs.length,
  generatedDefinitions: generatedDefs.length,
  adultAccessible: totalBankSize('adult'),
  childAccessible: totalBankSize('child'),
  byFamily: {},
  byFamilyLevel: {},
  byDomainLevel: {},
  byType: countBy(allDefs, (q) => q.type),
  byLevel: countBy(allDefs, (q) => q.level),
  categories: countBy(allDefs, (q) => q.category),
  validationErrors: {},
};
for (const fam of FAMILIES) {
  const bank = banks[fam.id] || [];
  bankSection.byFamily[fam.id] = bank.length;
  bankSection.byFamilyLevel[fam.id] = Object.fromEntries(
    LEVELS.map((level) => [level, bank.filter((q) => q.level === level).length]));
  const errors = validateBank(fam.id, bank);
  bankSection.validationErrors[fam.id] = errors;
  if (errors.length) crit(`Banque ${fam.id} invalide : ${errors.join(' ; ')}`);
}
for (const domain of DOMAINS) {
  const inDomain = allDefs.filter((q) => (q.domain ||
    { reasoning: 'logic', numeric: 'numeric', verbal: 'verbal', memory: 'memory', speed: 'speed' }[q.family]) === domain.id);
  bankSection.byDomainLevel[domain.id] = Object.fromEntries(
    LEVELS.map((level) => [level, inDomain.filter((q) => q.level === level).length]));
  bankSection.byDomainLevel[domain.id].total = inDomain.length;
}
const allIds = allDefs.map((q) => q.id);
bankSection.uniqueIds = new Set(allIds).size;
if (bankSection.uniqueIds !== allIds.length) crit('Ids de questions en double dans la banque.');
bankSection.categoryCount = Object.keys(bankSection.categories).length;
bankSection.singletonCategories = Object.entries(bankSection.categories)
  .filter(([, n]) => n === 1).map(([name]) => name);
bankSection.promptLengthChars = stats(allDefs.map((q) => (q.prompt || '').length));
bankSection.explanationLengthChars = stats(allDefs.map((q) => (q.explanation || '').length));
bankSection.shortExplanations = allDefs
  .filter((q) => (q.explanation || '').trim().length < 25)
  .map((q) => ({
    id: q.id,
    chars: (q.explanation || '').trim().length,
    // Une ligne de calcul (« 47 + 38 = 85. ») est une correction
    // suffisante pour un item numérique ; on ne signale que le reste.
    calculationOnly: /=/.test(q.explanation || ''),
  }));
bankSection.missingSubcategory = allDefs.filter((q) => !q.subcategory).length;
bankSection.explicitRecommendedSec = allDefs.filter((q) => q.recommendedSec).length;
bankSection.explicitPoints = allDefs.filter((q) => q.points).length;
{
  const trulyShort = bankSection.shortExplanations.filter((e) => !e.calculationOnly);
  if (trulyShort.length) {
    warn(`${trulyShort.length} explication(s) très courte(s) hors lignes de calcul : ` +
      trulyShort.map((e) => e.id).join(', '));
  }
}
report.bank = bankSection;

/* ------------------------------------------------------------------ */
/* 2. Qualité des questions fixes                                     */
/* ------------------------------------------------------------------ */
function choiceKey(choice) {
  if (!choice) return '';
  if (typeof choice.label === 'string') return `label:${normalize(choice.label)}`;
  if (choice.figure) return `figure:${JSON.stringify(choice.figure)}`;
  return JSON.stringify(choice);
}
function answerPositionAnalysis(questions, label) {
  const single = questions.filter((q) => Array.isArray(q.choices) &&
    typeof q.answer === 'number' && q.choices.length >= 2);
  const maxChoices = Math.max(0, ...single.map((q) => q.choices.length));
  const observed = Array.from({ length: maxChoices }, () => 0);
  const expected = Array.from({ length: maxChoices }, () => 0);
  const byChoiceCount = {};
  for (const q of single) {
    observed[q.answer] += 1;
    for (let i = 0; i < q.choices.length; i++) expected[i] += 1 / q.choices.length;
    const n = q.choices.length;
    byChoiceCount[n] = byChoiceCount[n] || { total: 0, positions: Array(n).fill(0) };
    byChoiceCount[n].total += 1;
    byChoiceCount[n].positions[q.answer] += 1;
  }
  const result = {
    questions: single.length,
    observed,
    expected: expected.map(round2),
    observedPct: observed.map((n) => pct(n, single.length)),
    byChoiceCount,
    ...chiSquare(observed, expected),
  };
  if (result.p !== null && result.p < 0.05 && single.length >= 30) {
    warn(`Position de la bonne réponse (${label}) : distribution non uniforme ` +
      `(khi-deux ${result.chi2}, ddl ${result.df}, p=${result.p}) — ` +
      `observé ${observed.join('/')}, attendu ${result.expected.join('/')}.`);
  }
  return result;
}

const fixedSection = {};
fixedSection.answerPositions = answerPositionAnalysis(fixedDefs, 'questions fixes');
fixedSection.answerPositionsByFamily = Object.fromEntries(FAMILIES.map((fam) => [
  fam.id, answerPositionAnalysis(fixedDefs.filter((q) => q.family === fam.id), fam.id),
]));
fixedSection.choiceCounts = countBy(
  fixedDefs.filter((q) => Array.isArray(q.choices)), (q) => q.choices.length);

/* Biais de longueur : la bonne réponse est-elle systématiquement la
 * plus longue (indice exploitable sans raisonner) ? Options texte. */
const lengthBias = { questions: 0, correctLongest: 0, correctShortest: 0,
  correctMeanChars: null, distractorMeanChars: null, byFamily: {} };
{
  let correctChars = 0; let distractorChars = 0; let distractorCount = 0;
  for (const q of fixedDefs) {
    if (!Array.isArray(q.choices) || typeof q.answer !== 'number') continue;
    const labels = q.choices.map((c) => (typeof c.label === 'string' ? c.label : null));
    if (labels.some((l) => l === null)) continue;
    const lengths = labels.map((l) => l.length);
    const correctLen = lengths[q.answer];
    const others = lengths.filter((_, i) => i !== q.answer);
    lengthBias.questions += 1;
    if (correctLen > Math.max(...others)) lengthBias.correctLongest += 1;
    if (correctLen < Math.min(...others)) lengthBias.correctShortest += 1;
    correctChars += correctLen;
    distractorChars += others.reduce((s, x) => s + x, 0);
    distractorCount += others.length;
    const fam = lengthBias.byFamily[q.family] ||
      (lengthBias.byFamily[q.family] = { questions: 0, correctLongest: 0 });
    fam.questions += 1;
    if (correctLen > Math.max(...others)) fam.correctLongest += 1;
  }
  lengthBias.correctLongestPct = pct(lengthBias.correctLongest, lengthBias.questions);
  lengthBias.correctShortestPct = pct(lengthBias.correctShortest, lengthBias.questions);
  lengthBias.correctMeanChars = lengthBias.questions
    ? round2(correctChars / lengthBias.questions) : null;
  lengthBias.distractorMeanChars = distractorCount
    ? round2(distractorChars / distractorCount) : null;
  // Au hasard, la bonne réponse serait la plus longue dans ~1/n des cas
  // (n = nombre d'options, le plus souvent 4, soit ~25 %).
  if (lengthBias.correctLongestPct !== null && lengthBias.correctLongestPct > 40) {
    warn(`Biais de longueur (questions fixes) : la bonne réponse est la plus longue ` +
      `dans ${lengthBias.correctLongestPct} % des cas (hasard ≈ 25 % pour 4 options) — ` +
      `indice exploitable, raccourcir les bonnes réponses ou allonger les distracteurs.`);
  }
}
fixedSection.optionLengthBias = lengthBias;

/* Doublons et ambiguïtés détectables mécaniquement. */
function duplicateGroups(items, keyFn) {
  const groups = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item.id);
  }
  return [...groups.entries()].filter(([, ids]) => ids.length > 1)
    .map(([key, ids]) => ({ key: key.slice(0, 120), ids }));
}
fixedSection.samePromptGroups = duplicateGroups(fixedDefs, (q) => normalize(q.prompt));
fixedSection.duplicatePrompts = duplicateGroups(fixedDefs, (q) =>
  [normalize(q.prompt), JSON.stringify(q.figure || null),
    Array.isArray(q.choices) ? q.choices.map(choiceKey).sort().join('|') : '',
    JSON.stringify(q.answer ?? null)].join('::'));
fixedSection.duplicateChoiceSets = duplicateGroups(
  fixedDefs.filter((q) => Array.isArray(q.choices)),
  (q) => q.choices.map(choiceKey).sort().join('|'));
fixedSection.duplicateLabelsWithinQuestion = fixedDefs
  .filter((q) => Array.isArray(q.choices) &&
    new Set(q.choices.map(choiceKey)).size !== q.choices.length)
  .map((q) => q.id);
if (fixedSection.duplicateLabelsWithinQuestion.length) {
  crit(`Options en double dans une même question fixe : ${fixedSection.duplicateLabelsWithinQuestion.join(', ')}`);
}
if (fixedSection.duplicatePrompts.length) {
  warn(`Questions fixes strictement en double (énoncé + stimulus + options + réponse) : ` +
    fixedSection.duplicatePrompts.map((g) => g.ids.join('=')).join(' ; '));
}
/* Quasi-doublons d'énoncés (similarité de Jaccard sur les mots). */
{
  const tokenSets = fixedDefs.map((q) => ({
    id: q.id, tokens: new Set(normalize(q.prompt).split(' ')
      .filter((w) => w.length > 2 || /^\d+$/.test(w))),
  }));
  const near = [];
  for (let i = 0; i < tokenSets.length; i++) {
    for (let j = i + 1; j < tokenSets.length; j++) {
      const a = tokenSets[i].tokens; const b = tokenSets[j].tokens;
      if (!a.size || !b.size) continue;
      const inter = [...a].filter((w) => b.has(w)).length;
      const jaccard = inter / (a.size + b.size - inter);
      if (jaccard >= 0.75) near.push({ ids: [tokenSets[i].id, tokenSets[j].id], jaccard: round2(jaccard) });
    }
  }
  fixedSection.nearDuplicatePrompts = near;
}
/* Négations et absolus : sources classiques d'ambiguïté. */
const NEGATION = /\b(ne|n'|pas|jamais|aucun|aucune|sans|non)\b/i;
fixedSection.promptsWithNegation = fixedDefs
  .filter((q) => NEGATION.test(q.prompt || '')).map((q) => q.id);
fixedSection.optionsWithAbsolutes = fixedDefs
  .filter((q) => Array.isArray(q.choices) && q.choices.some((c) =>
    /\b(toujours|jamais|tous|toutes|aucun|aucune)\b/i.test(c.label || '')))
  .map((q) => q.id);
/* Réponses texte : variantes acceptées, tolérance d'une faute. */
const textDefs = fixedDefs.filter((q) => q.type === 'text');
fixedSection.textQuestions = {
  count: textDefs.length,
  acceptedVariants: stats(textDefs.map((q) => (q.accepted || []).length)),
  singleAcceptedVariant: textDefs.filter((q) => (q.accepted || []).length === 1).map((q) => q.id),
  shortAccepted: textDefs
    .filter((q) => (q.accepted || []).some((a) => canonicalText(a).length <= 3))
    .map((q) => q.id),
};
/* Réponses numériques : recalcul quand `calc` est fourni, unités. */
const numericDefs = fixedDefs.filter((q) => q.type === 'numeric');
let calcChecked = 0; const calcErrors = [];
for (const q of numericDefs) {
  if (!q.calc) continue;
  calcChecked += 1;
  // Expression arithmétique de notre propre banque, évaluée pour contrôle.
  const value = Function(`"use strict"; return (${q.calc});`)();
  if (Math.abs(value - q.answer) > 1e-9) calcErrors.push(q.id);
}
fixedSection.numericQuestions = {
  count: numericDefs.length,
  calcChecked,
  calcErrors,
  units: countBy(numericDefs, (q) => q.unit || '(sans unité)'),
  withTolerance: numericDefs.filter((q) => q.tolerance !== undefined).length,
  answerMagnitude: stats(numericDefs.map((q) => Math.abs(q.answer))),
};
if (calcErrors.length) crit(`Réponses numériques fausses (recalcul) : ${calcErrors.join(', ')}`);
/* Multi-réponses : nombre de bonnes réponses à cocher. */
fixedSection.multiQuestions = {
  count: fixedDefs.filter((q) => q.type === 'multi').length,
  correctCounts: countBy(fixedDefs.filter((q) => q.type === 'multi'),
    (q) => (Array.isArray(q.answer) ? q.answer.length : '?')),
};
report.fixed = fixedSection;

/* ------------------------------------------------------------------ */
/* 3. Générateurs : échantillonnage déterministe                      */
/* ------------------------------------------------------------------ */
/* Graine fixe : Math.random est remplacé pendant l'échantillonnage
 * pour que deux exécutions donnent exactement les mêmes chiffres. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const generatedSection = {
  definitions: generatedDefs.length,
  samplesPerDefinition: SAMPLES,
  instances: 0,
  invalidInstances: 0,
  invalidExamples: [],
  duplicateChoiceInstances: 0,
  duplicateChoiceExamples: [],
  intentionalDuplicateChoiceInstances: 0,
  byGenerator: {},
  instanceTypes: {},
  answerPositions: null,
  promptDiversity: null,
  explanationLengthChars: null,
  recommendedSecByType: {},
};
const sampledInstances = [];
{
  const originalRandom = Math.random;
  Math.random = mulberry32(20261220);
  try {
    const explanationLengths = [];
    const promptSets = new Map(); // id définition -> Set d'énoncés distincts
    for (const def of generatedDefs) {
      const genKey = def.type === 'extended'
        ? `extended:${def.params.kind}` : `${def.family}:${def.generator}`;
      const gen = generatedSection.byGenerator[genKey] ||
        (generatedSection.byGenerator[genKey] = {
          definitions: 0, instances: 0, invalid: 0, duplicateChoices: 0,
        });
      gen.definitions += 1;
      promptSets.set(def.id, new Set());
      for (let i = 0; i < SAMPLES; i++) {
        let instance;
        try {
          instance = instantiate(def);
        } catch (error) {
          generatedSection.instances += 1;
          gen.instances += 1;
          generatedSection.invalidInstances += 1;
          gen.invalid += 1;
          if (generatedSection.invalidExamples.length < 10) {
            generatedSection.invalidExamples.push(
              { id: def.id, problem: `exception : ${error.message}` });
          }
          continue;
        }
        generatedSection.instances += 1;
        gen.instances += 1;
        sampledInstances.push(instance);
        promptSets.get(def.id).add(normalize(instance.prompt));
        explanationLengths.push((instance.explanation || '').length);
        generatedSection.instanceTypes[instance.type] =
          (generatedSection.instanceTypes[instance.type] || 0) + 1;

        const problems = [];
        if (!instance.prompt) problems.push('énoncé absent');
        if (!instance.explanation) problems.push('explication absente');
        if (Array.isArray(instance.choices)) {
          if (typeof instance.answer === 'number' &&
              (instance.answer < 0 || instance.answer >= instance.choices.length)) {
            problems.push('index de bonne réponse hors choix');
          }
          const keys = instance.choices.map(choiceKey);
          if (new Set(keys).size !== keys.length && def.generator === 'odd-one-fast') {
            // Intrus rapide : la figure commune est répétée à dessein,
            // seule la figure différente est la bonne réponse.
            generatedSection.intentionalDuplicateChoiceInstances += 1;
          } else if (new Set(keys).size !== keys.length) {
            generatedSection.duplicateChoiceInstances += 1;
            gen.duplicateChoices += 1;
            if (generatedSection.duplicateChoiceExamples.length < 10) {
              generatedSection.duplicateChoiceExamples.push({
                id: def.id,
                choices: instance.choices.map((c) => c.label || '(figure)'),
              });
            }
          }
        }
        // La bonne réponse déclarée doit être acceptée par le correcteur.
        if (!checkAnswer(instance, instance.answer)) {
          problems.push('bonne réponse refusée par checkAnswer');
        }
        if (problems.length) {
          generatedSection.invalidInstances += 1;
          gen.invalid += 1;
          if (generatedSection.invalidExamples.length < 10) {
            generatedSection.invalidExamples.push({ id: def.id, problem: problems.join(' ; ') });
          }
        }
      }
    }
    generatedSection.explanationLengthChars = stats(explanationLengths);
    const diversities = [...promptSets.values()].map((set) => set.size / SAMPLES);
    generatedSection.promptDiversity = {
      meanUniqueRatio: round2(diversities.reduce((s, x) => s + x, 0) / diversities.length),
      definitionsWithSinglePrompt: [...promptSets.entries()]
        .filter(([, set]) => set.size === 1).map(([id]) => id),
    };
  } finally {
    Math.random = originalRandom;
  }
}
generatedSection.answerPositions = answerPositionAnalysis(
  sampledInstances, 'instances générées échantillonnées');
generatedSection.duplicateChoicePct = pct(
  generatedSection.duplicateChoiceInstances, generatedSection.instances);
for (const [type, instances] of Object.entries(
  countBy(sampledInstances, (q) => q.type))) {
  const ofType = sampledInstances.filter((q) => q.type === type);
  generatedSection.recommendedSecByType[type] = {
    instances,
    recommendedSec: stats(ofType.map((q) => questionMetadata(q).recommendedSec)),
  };
}
if (generatedSection.invalidInstances > 0) {
  crit(`${generatedSection.invalidInstances}/${generatedSection.instances} instances générées invalides ` +
    `(ex. ${generatedSection.invalidExamples.map((e) => `${e.id}: ${e.problem}`).join(' ; ')})`);
}
if (generatedSection.duplicateChoiceInstances > 0) {
  warn(`${generatedSection.duplicateChoiceInstances}/${generatedSection.instances} instances générées ` +
    `(${generatedSection.duplicateChoicePct} %) contiennent des options en double ` +
    `(ex. ${generatedSection.duplicateChoiceExamples.map((e) => e.id).join(', ')}) : ` +
    `si le doublon est la bonne réponse, deux réponses sont défendables.`);
}
report.generated = generatedSection;

/* ------------------------------------------------------------------ */
/* 4. Équilibre et couverture                                         */
/* ------------------------------------------------------------------ */
function poolSize({ family = null, domain = null, levels }) {
  return allDefs.filter((q) =>
    (!family || q.family === family) &&
    (!domain || (q.domain ||
      { reasoning: 'logic', numeric: 'numeric', verbal: 'verbal', memory: 'memory', speed: 'speed' }[q.family]) === domain) &&
    levels.includes(q.level)).length;
}
const balanceSection = {
  childPoolByFamily: Object.fromEntries(FAMILIES.map((fam) => [
    fam.id, poolSize({ family: fam.id, levels: MODES.child.levels })])),
  adultPoolByFamily: Object.fromEntries(FAMILIES.map((fam) => [
    fam.id, poolSize({ family: fam.id, levels: MODES.adult.levels })])),
  expertPoolByFamily: Object.fromEntries(FAMILIES.map((fam) => [
    fam.id, poolSize({ family: fam.id, levels: ['Difficile', 'Expert'] })])),
  childPoolByDomain: Object.fromEntries(DOMAINS.map((d) => [
    d.id, poolSize({ domain: d.id, levels: MODES.child.levels })])),
  evaluations: {},
  parcours: {},
};
for (const evaluation of EVALUATIONS) {
  const entry = { sections: {}, totalAdult: 0, totalChild: 0 };
  for (const section of evaluation.sections) {
    const adultPool = poolSize({
      family: section.family, domain: section.domain, levels: MODES.adult.levels });
    const childPool = poolSize({
      family: section.family, domain: section.domain, levels: MODES.child.levels });
    const childCount = Math.max(1, Math.round(section.count * MODES.child.questionScale));
    entry.sections[section.domain] = {
      requestedAdult: section.count, adultPool,
      poolPerRequestedAdult: round2(adultPool / section.count),
      requestedChild: childCount, childPool,
      poolPerRequestedChild: round2(childPool / childCount),
    };
    entry.totalAdult += section.count;
    entry.totalChild += childCount;
    if (adultPool < section.count * 2) {
      warn(`Évaluation ${evaluation.id} / domaine ${section.domain} : vivier adulte ` +
        `${adultPool} pour ${section.count} demandées (répétitions rapides entre passations).`);
    }
    if (childPool < childCount * 2) {
      warn(`Évaluation ${evaluation.id} / domaine ${section.domain} : vivier enfant ` +
        `${childPool} pour ${childCount} demandées (répétitions rapides entre passations).`);
    }
  }
  balanceSection.evaluations[evaluation.id] = entry;
}
for (const parcours of PARCOURS) {
  balanceSection.parcours[parcours.id] = Object.fromEntries(
    Object.entries(parcours.plan).map(([familyId, count]) => [familyId, {
      requestedAdult: count,
      adultPool: poolSize({ family: familyId, levels: MODES.adult.levels }),
      requestedChild: Math.max(1, Math.round(count * MODES.child.questionScale)),
      childPool: poolSize({ family: familyId, levels: MODES.child.levels }),
    }]));
}
report.balance = balanceSection;

/* ------------------------------------------------------------------ */
/* 5. Temps recommandés vs durées annoncées                           */
/* ------------------------------------------------------------------ */
/* Durée recommandée moyenne par famille/domaine, mesurée sur les
 * instances échantillonnées + les questions fixes (métadonnées). */
function meanRecommendedSec(predicate) {
  const pool = [
    ...fixedDefs.filter(predicate),
    ...sampledInstances.filter(predicate),
  ];
  if (!pool.length) return null;
  return round2(pool.reduce((s, q) => s + questionMetadata(q).recommendedSec, 0) / pool.length);
}
const timeSection = { families: {}, evaluations: {}, parcours: {} };
for (const fam of FAMILIES) {
  const meanSec = meanRecommendedSec((q) => q.family === fam.id);
  const adultCount = 16; // familyTestCount('adult') dans js/questions.js
  const childCount = 10;
  timeSection.families[fam.id] = {
    meanRecommendedSecPerQuestion: meanSec,
    adultQuestions: adultCount,
    adultSumRecommendedMin: meanSec ? round2((meanSec * adultCount) / 60) : null,
    announcedLimitMinAdult: fam.timeLimitMin,
    childQuestions: childCount,
    childSumRecommendedMin: meanSec ? round2((meanSec * childCount) / 60) : null,
    announcedLimitMinChild: round2(fam.timeLimitMin * MODES.child.timeFactor),
  };
}
for (const evaluation of EVALUATIONS) {
  let adultSec = 0; let childSec = 0;
  for (const section of evaluation.sections) {
    const meanSec = meanRecommendedSec(
      (q) => q.family === section.family && (q.domain || section.domain) === section.domain) || 45;
    adultSec += meanSec * section.count;
    childSec += meanSec * Math.max(1, Math.round(section.count * MODES.child.questionScale));
  }
  timeSection.evaluations[evaluation.id] = {
    sumRecommendedMinAdult: round2(adultSec / 60),
    announcedEstimatedMin: evaluation.estimatedMin,
    announcedLimitMinAdult: evaluation.timeLimitMin,
    sumRecommendedMinChild: round2(childSec / 60),
    announcedLimitMinChild: round2(evaluation.timeLimitMin * MODES.child.timeFactor),
  };
}
for (const parcours of PARCOURS) {
  let adultSec = 0;
  for (const [familyId, count] of Object.entries(parcours.plan)) {
    adultSec += (meanRecommendedSec((q) => q.family === familyId) || 45) * count;
  }
  timeSection.parcours[parcours.id] = {
    sumRecommendedMinAdult: round2(adultSec / 60),
    announcedLimitMinAdult: parcours.timeLimitMin,
  };
}
report.times = timeSection;

/* ------------------------------------------------------------------ */
/* 6. Scoring                                                         */
/* ------------------------------------------------------------------ */
/* Hasard de base : probabilité de réussir en répondant au hasard,
 * par type de question (mesurée sur fixes + instances échantillonnées). */
function guessingProbability(q) {
  switch (q.type) {
    case 'mcq': case 'figure': case 'speed-choice':
      return Array.isArray(q.choices) && q.choices.length ? 1 / q.choices.length : null;
    case 'multi': {
      if (!Array.isArray(q.choices) || !Array.isArray(q.answer)) return null;
      // Cocher exactement le bon sous-ensemble au hasard parmi 2^n.
      return 1 / (2 ** q.choices.length);
    }
    default:
      return 0; // numeric, text, sequence, positions : hasard ≈ 0
  }
}
const scoringPool = [...fixedDefs, ...sampledInstances];
const scoringSection = {
  scoringVersion: SCORING_VERSION,
  normsIntegrated: calibrationStatus().calibrated === true,
  calibration: calibrationStatus(),
  standardizedWithoutNorms: standardizedScore(80, 'logic', '18-24 ans'),
  percentileWithoutNorms: percentile(80, 'logic', '18-24 ans'),
  confidenceIntervalWithoutNorms: confidenceInterval(80, 'logic', '18-24 ans'),
  levelPoints: Object.fromEntries(LEVELS.map((level) => [
    level, questionMetadata({ level, type: 'mcq' }).points])),
  // Poids de l'indice expérimental, vérifiés par le calcul :
  experimentalIndexAllCorrectByLevel: Object.fromEntries(LEVELS.map((level) => [
    level, experimentalIndex([{ question: { level }, correct: true }])])),
  guessingByType: {},
  guessingOverallPct: null,
  domainGranularity: Object.fromEntries(EVALUATIONS.map((evaluation) => [
    evaluation.id, {
      questionsPerDomainAdult: evaluation.sections[0].count,
      percentStepAdult: round2(100 / evaluation.sections[0].count),
      questionsPerDomainChild: Math.max(1,
        Math.round(evaluation.sections[0].count * MODES.child.questionScale)),
    }])),
};
{
  let sum = 0; let n = 0;
  for (const type of [...new Set(scoringPool.map((q) => q.type))]) {
    const ofType = scoringPool.filter((q) => q.type === type);
    const probs = ofType.map(guessingProbability).filter((p) => p !== null);
    scoringSection.guessingByType[type] = {
      questions: ofType.length,
      meanGuessingPct: probs.length
        ? round2((probs.reduce((s, p) => s + p, 0) / probs.length) * 100) : null,
    };
    sum += probs.reduce((s, p) => s + p, 0);
    n += probs.length;
  }
  scoringSection.guessingOverallPct = n ? round2((sum / n) * 100) : null;
}
if (scoringSection.standardizedWithoutNorms !== null ||
    scoringSection.percentileWithoutNorms !== null) {
  crit('Score standard/percentile produit sans normes validées importées.');
}
report.scoring = scoringSection;

/* ------------------------------------------------------------------ */
/* 7. Biais culturels et linguistiques (détection par mots-clés)      */
/* ------------------------------------------------------------------ */
/* Corpus : énoncés + options + explications des questions fixes et
 * des instances générées échantillonnées. La détection mécanique ne
 * remplace pas la relecture humaine (voir AUDIT.md) ; elle compte. */
const corpusItems = [...fixedDefs, ...sampledInstances].map((q) => ({
  id: q.id,
  family: q.family,
  level: q.level,
  prompt: q.prompt || '',
  text: [q.prompt || '', q.explanation || '',
    ...(Array.isArray(q.choices) ? q.choices.map((c) => c.label || '') : [])].join(' '),
}));
function keywordScan(pattern) {
  const hits = corpusItems.filter((item) => pattern.test(item.text));
  return {
    occurrences: hits.length,
    distinctQuestionIds: [...new Set(hits.map((h) => h.id))],
  };
}
const culturalSection = {
  corpusItems: corpusItems.length,
  currency: {
    euro: keywordScan(/€|\beuros?\b/i),
    dollar: keywordScan(/\bdollars?\b|\$/i),
    gourde: keywordScan(/\bgourdes?\b|\bHTG\b/i),
    franc: keywordScan(/\bfrancs?\b/i),
  },
  contexts: Object.fromEntries(
    ['école', 'collège', 'lycée', 'université', 'police', 'banque', 'train',
      'avion', 'voiture', 'neige', 'hiver', 'Noël', 'football', 'tennis',
      'basket', 'marché', 'magasin', 'bibliothèque', 'portefeuille',
      'soldes', 'livraison', 'billet'].map((word) => [
        word, keywordScan(new RegExp(`\\b${word}\\b`, 'i')).occurrences])),
  tutoiementPrompts: corpusItems.filter((i) => /\b(tu|ton|ta|tes|toi)\b/i.test(i.prompt)).length,
  vouvoiementPrompts: corpusItems.filter((i) => /\b(vous|votre|vos)\b/i.test(i.prompt)).length,
  ilEllePrompts: corpusItems.filter((i) => /il\/elle/i.test(i.prompt)).length,
};
/* Prénoms/noms propres : mots capitalisés hors début de phrase,
 * dans les énoncés fixes + échantillonnés. */
{
  const nameCounts = {};
  for (const item of corpusItems) {
    const words = item.prompt.split(/\s+/);
    const STOP = new Set(['Quelle', 'Quel', 'Que', 'Combien', 'Laquelle', 'Lequel',
      'Ensuite', 'Regarde', 'Applique', 'Lis', 'Mémorise', 'Réponds', 'Qui',
      'Observe', 'Trouve', 'Choisis', 'Clique', 'Complète', 'Dans', 'Pour',
      'Une', 'Des', 'Les', 'Cette', 'Chaque', 'Après', 'Avant', 'Si',
      'Cest', 'Sil', 'Lune', 'Lautre']);
    words.forEach((word, index) => {
      const clean = word.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'-]/g, '');
      const previous = index > 0 ? words[index - 1] : '';
      const sentenceStart = index === 0 || /[.?!:…»]$/.test(previous);
      if (!sentenceStart && !STOP.has(clean) &&
          /^[A-ZÀ-Ö][a-zà-öø-ÿ]+$/.test(clean) && clean.length > 2) {
        nameCounts[clean] = (nameCounts[clean] || 0) + 1;
      }
    });
  }
  culturalSection.capitalizedWords = Object.fromEntries(
    Object.entries(nameCounts).sort((a, b) => b[1] - a[1]).slice(0, 25));
}
/* Lisibilité proxy : mots par énoncé et mots longs, par niveau et
 * pour le vivier enfant (Facile/Intermédiaire). */
function readability(items) {
  const wordCounts = items.map((i) => i.prompt.split(/\s+/).filter(Boolean).length);
  const longWordRatios = items.map((i) => {
    const words = i.prompt.split(/\s+/).filter(Boolean);
    return words.length
      ? words.filter((w) => w.replace(/[^A-Za-zÀ-ÿ]/g, '').length >= 10).length / words.length
      : 0;
  });
  return {
    prompts: items.length,
    wordsPerPrompt: stats(wordCounts),
    meanLongWordRatioPct: longWordRatios.length
      ? round2((longWordRatios.reduce((s, x) => s + x, 0) / longWordRatios.length) * 100)
      : null,
  };
}
culturalSection.readabilityByLevel = Object.fromEntries(LEVELS.map((level) => [
  level, readability(corpusItems.filter((i) => i.level === level))]));
culturalSection.readabilityChildPool = readability(
  corpusItems.filter((i) => MODES.child.levels.includes(i.level)));
if (culturalSection.currency.euro.occurrences > 0 &&
    culturalSection.currency.gourde.occurrences === 0) {
  warn(`Monnaie : ${culturalSection.currency.euro.occurrences} occurrences de l'euro ` +
    `(${culturalSection.currency.euro.distinctQuestionIds.join(', ')}) et aucune gourde — ` +
    `contexte haïtien à adapter (voir AUDIT.md).`);
}
report.cultural = culturalSection;

/* ------------------------------------------------------------------ */
/* 8. PWA : manifest, icônes, couverture du cache                     */
/* ------------------------------------------------------------------ */
function pngDimensions(path) {
  const buffer = readFileSync(path);
  const signature = '89504e470d0a1a0a';
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== signature) return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}
function walkFiles(dir, extensions) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walkFiles(path, extensions));
    else if (extensions.some((ext) => entry.endsWith(ext))) out.push(path);
  }
  return out;
}
const pwaSection = {};
{
  const manifestPath = join(ROOT, 'manifest.json');
  let manifest = null;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    crit(`manifest.json illisible : ${error.message}`);
  }
  if (manifest) {
    pwaSection.manifest = {
      name: manifest.name, shortName: manifest.short_name,
      display: manifest.display, startUrl: manifest.start_url,
      scope: manifest.scope, themeColor: manifest.theme_color,
      backgroundColor: manifest.background_color, lang: manifest.lang,
    };
    for (const field of ['name', 'short_name', 'start_url', 'display', 'icons']) {
      if (!manifest[field]) crit(`manifest.json : champ « ${field} » absent.`);
    }
    for (const field of ['start_url', 'scope', 'id']) {
      const value = manifest[field];
      if (value && (/^\//.test(value) || /^https?:/i.test(value))) {
        crit(`manifest.json : « ${field} » non relatif (${value}) — incompatible /NOETIQ/.`);
      }
    }
    pwaSection.icons = (manifest.icons || []).map((icon) => {
      const path = join(ROOT, icon.src);
      const exists = existsSync(path);
      const dimensions = exists ? pngDimensions(path) : null;
      const declared = icon.sizes;
      const actual = dimensions ? `${dimensions.width}x${dimensions.height}` : null;
      if (!exists) crit(`Icône du manifest absente : ${icon.src}`);
      else if (!dimensions) crit(`Icône non-PNG ou corrompue : ${icon.src}`);
      else if (declared !== actual) {
        crit(`Icône ${icon.src} : taille déclarée ${declared}, réelle ${actual}.`);
      }
      if (/^\//.test(icon.src) || /^https?:/i.test(icon.src)) {
        crit(`Icône au chemin non relatif : ${icon.src}`);
      }
      return { src: icon.src, declared, actual, purpose: icon.purpose || 'any', exists };
    });
    if (!pwaSection.icons.some((i) => i.purpose.includes('maskable'))) {
      crit('manifest.json : aucune icône maskable.');
    }
    if (!pwaSection.icons.some((i) => i.actual === '192x192') ||
        !pwaSection.icons.some((i) => i.actual === '512x512')) {
      crit('manifest.json : icônes 192x192 et 512x512 requises.');
    }
  }

  const indexHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');
  pwaSection.indexHtml = {
    manifestLink: /rel="manifest"[^>]*href="manifest\.json"/.test(indexHtml),
    themeColor: /name="theme-color"/.test(indexHtml),
    appleTouchIcon: /rel="apple-touch-icon"[^>]*href="icons\/apple-touch-icon\.png"/.test(indexHtml),
  };
  if (!pwaSection.indexHtml.manifestLink) crit('index.html : lien manifest absent ou non relatif.');
  if (!pwaSection.indexHtml.appleTouchIcon) crit('index.html : apple-touch-icon absent ou non relatif.');

  /* Couverture du cache : liste APP_SHELL du SW vs fichiers réels
   * statiques du projet (HTML, CSS, JS, manifest, icônes). Les
   * outils (tools/), la documentation (README, AUDIT) et le SW
   * lui-même n'ont pas à être dans le cache. */
  const swSource = readFileSync(join(ROOT, 'service-worker.js'), 'utf8');
  const swCode = swSource
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const shellMatch = swSource.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  const shellEntries = shellMatch
    ? [...shellMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    : [];
  if (!shellEntries.length) crit('service-worker.js : APP_SHELL introuvable.');
  const shellFiles = new Set(shellEntries
    .filter((entry) => entry !== './')
    .map((entry) => entry.replace(/^\.\//, '')));
  const actualFiles = [
    'index.html', 'manifest.json',
    ...walkFiles(join(ROOT, 'css'), ['.css']),
    ...walkFiles(join(ROOT, 'js'), ['.js']),
    ...(existsSync(join(ROOT, 'icons')) ? walkFiles(join(ROOT, 'icons'), ['.png']) : []),
  ].map((path) => (path.startsWith(ROOT) ? relative(ROOT, path) : path));
  const missingFromShell = actualFiles.filter((file) => !shellFiles.has(file));
  const shellWithoutFile = [...shellFiles].filter((file) => !existsSync(join(ROOT, file)));
  pwaSection.cacheCoverage = {
    shellEntries: shellEntries.length,
    actualStaticFiles: actualFiles.length,
    coveredFiles: actualFiles.length - missingFromShell.length,
    coveragePct: pct(actualFiles.length - missingFromShell.length, actualFiles.length),
    missingFromShell,
    shellWithoutFile, // toléré par l'installation par fichier (futurs modules)
  };
  if (missingFromShell.length) {
    crit(`Fichiers statiques absents du cache SW : ${missingFromShell.join(', ')}`);
  }
  if (shellWithoutFile.length) {
    warn(`Entrées APP_SHELL sans fichier (installation tolérante, à confirmer) : ${shellWithoutFile.join(', ')}`);
  }
  pwaSection.serviceWorker = {
    cacheVersion: (swSource.match(/CACHE_VERSION = '([^']+)'/) || [])[1] || null,
    tolerantInstall: swCode.includes('Promise.allSettled'),
    skipWaitingOnlyOnMessage: (() => {
      const occurrences = [...swCode.matchAll(/skipWaiting\(\)/g)].length;
      const inMessageHandler = /addEventListener\('message'[\s\S]*?skipWaiting\(\)/.test(swCode);
      return occurrences === 1 && inMessageHandler;
    })(),
    touchesLocalStorage: /localStorage/.test(swCode),
    absolutePaths: shellEntries.filter((entry) => /^\//.test(entry) || /^https?:/i.test(entry)),
  };
  if (!pwaSection.serviceWorker.tolerantInstall) {
    crit('service-worker.js : installation non tolérante (Promise.allSettled attendu).');
  }
  if (!pwaSection.serviceWorker.skipWaitingOnlyOnMessage) {
    crit('service-worker.js : skipWaiting hors message utilisateur (rechargement surprise possible).');
  }
  if (pwaSection.serviceWorker.absolutePaths.length) {
    crit(`service-worker.js : chemins absolus dans APP_SHELL : ${pwaSection.serviceWorker.absolutePaths.join(', ')}`);
  }
  const pwaJsPath = join(ROOT, 'js', 'pwa.js');
  pwaSection.registration = existsSync(pwaJsPath) ? {
    relativeRegistration: /register\('service-worker\.js'\)/.test(readFileSync(pwaJsPath, 'utf8')),
    protocolGuard: /https\?/.test(readFileSync(pwaJsPath, 'utf8')),
  } : null;
  if (!pwaSection.registration || !pwaSection.registration.relativeRegistration) {
    crit('js/pwa.js : enregistrement relatif du service worker introuvable.');
  }
}
report.pwa = pwaSection;

/* ------------------------------------------------------------------ */
/* 9. Export pilote anonymisé : tests rapides                         */
/* ------------------------------------------------------------------ */
const pilotSection = { checks: [] };
{
  const check = (label, condition) => {
    pilotSection.checks.push({ label, ok: Boolean(condition) });
    if (!condition) crit(`Export pilote : ${label}`);
  };
  const history = [{
    id: 'eval-123', date: '2026-12-20T15:30:00.000Z', testId: 'reasoning',
    title: 'Session de Marie', kind: 'family', mode: 'adult',
    difficultyMode: 'standard', scoringVersion: SCORING_VERSION,
    total: 2, correct: 1, percent: 50, experimentalIndex: 55,
    durationMs: 123456, pseudonym: 'Marie', observations: 'Fatiguée',
    byDomain: { logic: { correct: 1, total: 2, percent: 50, avgMs: 4321 } },
    details: [{
      questionId: 'rea-01', domain: 'logic', level: 'Facile',
      category: 'Matrices', subcategory: 'Matrices', correct: true,
      responseMs: 4321, given: 'Choix A', expected: 'Choix A',
      prompt: 'Énoncé secret', explanation: 'Correction',
    }],
  }];
  let threwWithoutConsent = false;
  try {
    buildPilotExport({ history, profile: { nickname: 'Marie', ageBracket: '18-24 ans' } });
  } catch { threwWithoutConsent = true; }
  check('refus sans consentement explicite', threwWithoutConsent);

  const exported = buildPilotExport({
    history,
    profile: { nickname: 'Marie', mode: 'adult', ageBracket: '18-24 ans' },
    consent: { given: true },
  });
  const serialized = JSON.stringify(exported);
  check('aucun pseudonyme/surnom/observation/titre', !/Marie|Fatiguée|Session de/.test(serialized));
  check('aucune réponse en clair ni énoncé', !/Choix A|Énoncé secret/.test(serialized));
  check('date réduite au mois', exported.sessions[0].month === '2026-12' &&
    !serialized.includes('2026-12-20'));
  check('tranche d’âge connue conservée', exported.participant.ageBracket === '18-24 ans');
  check('temps de réponse arrondi à 100 ms', exported.sessions[0].details[0].responseMs === 4300);
  check('validatePilotExport sans problème', validatePilotExport(exported).length === 0);

  const unknownBracket = buildPilotExport({
    history, profile: { mode: 'adult', ageBracket: '42 ans exactement' }, consent: true,
  });
  check('tranche d’âge inconnue neutralisée', unknownBracket.participant.ageBracket === null);

  const poisoned = JSON.parse(serialized);
  poisoned.sessions[0].pseudonym = 'Marie';
  check('validatePilotExport détecte un champ interdit injecté',
    validatePilotExport(poisoned).length > 0);

  const csv = pilotExportToCSV(exported);
  check('CSV sans donnée personnelle', csv.includes('rea-01') && !/Marie|Fatiguée/.test(csv));
  pilotSection.sessionCount = exported.sessionCount;
  pilotSection.detailCount = exported.detailCount;
}
report.pilotExport = pilotSection;

report.critical = critical;
report.warnings = warnings;

/* ------------------------------------------------------------------ */
/* Sortie                                                             */
/* ------------------------------------------------------------------ */
if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const line = (s = '') => console.log(s);
  const table = (obj) => Object.entries(obj)
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join('  ');

  line('== NOETIQ — audit scientifique et qualité (étape 25) ==');
  line(`Échantillonnage générateurs : ${SAMPLES} tirages/définition, graine fixe.`);
  line();
  line('— 1. Banque —');
  line(`Définitions : ${report.bank.totalDefinitions} (base ${report.bank.baseDefinitions} + étendue ${report.bank.extendedDefinitions}) ; ` +
    `fixes ${report.bank.fixedQuestions}, générées ${report.bank.generatedDefinitions}.`);
  line(`Accessibles : adulte ${report.bank.adultAccessible}, enfant ${report.bank.childAccessible}.`);
  line(`Par famille : ${table(report.bank.byFamily)}`);
  for (const [fam, levels] of Object.entries(report.bank.byFamilyLevel)) {
    line(`  ${fam} : ${table(levels)}`);
  }
  for (const [domain, levels] of Object.entries(report.bank.byDomainLevel)) {
    line(`  domaine ${domain} : ${table(levels)}`);
  }
  line(`Types : ${table(report.bank.byType)}`);
  line(`Catégories : ${report.bank.categoryCount} (${report.bank.singletonCategories.length} à un seul exercice).`);
  line(`Énoncés (caractères) : ${table(report.bank.promptLengthChars)}`);
  line(`Explications (caractères) : ${table(report.bank.explanationLengthChars)}`);
  line(`Sans sous-catégorie explicite : ${report.bank.missingSubcategory} ; ` +
    `temps recommandé explicite : ${report.bank.explicitRecommendedSec} ; points explicites : ${report.bank.explicitPoints}.`);
  line();
  line('— 2. Questions fixes —');
  const pos = report.fixed.answerPositions;
  line(`Position bonne réponse (${pos.questions} QCM) : observé ${pos.observed.join('/')} ` +
    `(${pos.observedPct.join(' %/')} %), attendu ${pos.expected.join('/')}, ` +
    `khi-deux=${pos.chi2} ddl=${pos.df} p=${pos.p}.`);
  const lb = report.fixed.optionLengthBias;
  line(`Longueur des options (${lb.questions} QCM texte) : bonne réponse la plus longue ` +
    `${lb.correctLongestPct} %, la plus courte ${lb.correctShortestPct} % ; ` +
    `longueur moyenne bonne réponse ${lb.correctMeanChars} car. vs distracteurs ${lb.distractorMeanChars} car.`);
  line(`Doublons stricts : ${report.fixed.duplicatePrompts.length} ; énoncés génériques partagés ` +
    `(stimulus différents) : ${report.fixed.samePromptGroups.length} ; jeux d'options identiques : ` +
    `${report.fixed.duplicateChoiceSets.length} ; options en double dans une question : ` +
    `${report.fixed.duplicateLabelsWithinQuestion.length} ; quasi-doublons (Jaccard ≥ 0,75) : ` +
    `${report.fixed.nearDuplicatePrompts.length}.`);
  line(`Énoncés avec négation : ${report.fixed.promptsWithNegation.length} ; ` +
    `options avec absolus (toujours/jamais/tous/aucun) : ${report.fixed.optionsWithAbsolutes.length}.`);
  line(`Texte libre : ${report.fixed.textQuestions.count} questions, variantes acceptées ` +
    `${table(report.fixed.textQuestions.acceptedVariants)}, une seule variante : ` +
    `${report.fixed.textQuestions.singleAcceptedVariant.length}.`);
  line(`Numérique : ${report.fixed.numericQuestions.count} questions, ` +
    `${report.fixed.numericQuestions.calcChecked} recalculées, erreurs : ` +
    `${report.fixed.numericQuestions.calcErrors.length}, unités : ${table(report.fixed.numericQuestions.units)}.`);
  line();
  line('— 3. Générateurs (échantillon déterministe) —');
  line(`Instances : ${report.generated.instances}, invalides : ${report.generated.invalidInstances}, ` +
    `options en double non intentionnelles : ${report.generated.duplicateChoiceInstances} ` +
    `(${report.generated.duplicateChoicePct} %) ; répétitions volontaires de l'intrus rapide : ` +
    `${report.generated.intentionalDuplicateChoiceInstances}.`);
  const gpos = report.generated.answerPositions;
  line(`Position bonne réponse (générées, ${gpos.questions}) : observé ${gpos.observed.join('/')} ` +
    `(${gpos.observedPct.join(' %/')} %), attendu ${gpos.expected.join('/')}, p=${gpos.p}.`);
  line(`Diversité des énoncés par définition : ratio unique moyen ` +
    `${report.generated.promptDiversity.meanUniqueRatio}, définitions à énoncé unique : ` +
    `${report.generated.promptDiversity.definitionsWithSinglePrompt.length}.`);
  line(`Types d'instances : ${table(report.generated.instanceTypes)}`);
  line();
  line('— 4. Équilibre —');
  line(`Vivier enfant par famille : ${table(report.balance.childPoolByFamily)}`);
  line(`Vivier enfant par domaine : ${table(report.balance.childPoolByDomain)}`);
  line(`Vivier expert (Difficile+Expert) par famille : ${table(report.balance.expertPoolByFamily)}`);
  for (const [id, evaluation] of Object.entries(report.balance.evaluations)) {
    line(`  ${id} : ${evaluation.totalAdult} questions adulte / ${evaluation.totalChild} enfant ; ` +
      Object.entries(evaluation.sections)
        .map(([d, s]) => `${d} vivier/ demandées adulte ${s.poolPerRequestedAdult}, enfant ${s.poolPerRequestedChild}`)
        .join(' ; '));
  }
  line();
  line('— 5. Temps —');
  for (const [fam, t] of Object.entries(report.times.families)) {
    line(`  ${fam} : ${t.meanRecommendedSecPerQuestion} s/question en moyenne ; ` +
      `somme recommandée adulte ${t.adultSumRecommendedMin} min (limite annoncée ${t.announcedLimitMinAdult} min), ` +
      `enfant ${t.childSumRecommendedMin} min (limite ${t.announcedLimitMinChild} min).`);
  }
  for (const [id, t] of Object.entries(report.times.evaluations)) {
    line(`  ${id} : somme recommandée adulte ${t.sumRecommendedMinAdult} min ` +
      `(estimé annoncé ${t.announcedEstimatedMin} min, limite ${t.announcedLimitMinAdult} min), ` +
      `enfant ${t.sumRecommendedMinChild} min (limite ${t.announcedLimitMinChild} min).`);
  }
  for (const [id, t] of Object.entries(report.times.parcours)) {
    line(`  parcours ${id} : somme recommandée ${t.sumRecommendedMinAdult} min (limite ${t.announcedLimitMinAdult} min).`);
  }
  line();
  line('— 6. Scoring —');
  line(`Version : ${report.scoring.scoringVersion} ; normes intégrées : ${report.scoring.normsIntegrated} ; ` +
    `score standard sans normes : ${report.scoring.standardizedWithoutNorms} ; ` +
    `percentile sans normes : ${report.scoring.percentileWithoutNorms}.`);
  line(`Hasard de base moyen : ${report.scoring.guessingOverallPct} % ` +
    `(par type : ${Object.entries(report.scoring.guessingByType)
      .map(([t, g]) => `${t}=${g.meanGuessingPct} %`).join(', ')}).`);
  line(`Granularité par domaine : ${Object.entries(report.scoring.domainGranularity)
    .map(([id, g]) => `${id}=${g.questionsPerDomainAdult} q/domaine (pas de ${g.percentStepAdult} points)`)
    .join(' ; ')}.`);
  line();
  line('— 7. Culture et langue (corpus fixes + échantillon) —');
  line(`Corpus : ${report.cultural.corpusItems} énoncés. Monnaie : ` +
    `euro=${report.cultural.currency.euro.occurrences} ` +
    `(${report.cultural.currency.euro.distinctQuestionIds.join(', ')}), ` +
    `dollar=${report.cultural.currency.dollar.occurrences}, ` +
    `gourde=${report.cultural.currency.gourde.occurrences}.`);
  line(`Contextes : ${table(report.cultural.contexts)}`);
  line(`Tutoiement : ${report.cultural.tutoiementPrompts} énoncés ; vouvoiement : ` +
    `${report.cultural.vouvoiementPrompts} ; « il/elle » : ${report.cultural.ilEllePrompts}.`);
  line(`Mots capitalisés fréquents : ${table(report.cultural.capitalizedWords)}`);
  line(`Lisibilité vivier enfant : ${table(report.cultural.readabilityChildPool.wordsPerPrompt)} mots/énoncé, ` +
    `mots longs ${report.cultural.readabilityChildPool.meanLongWordRatioPct} %.`);
  line();
  line('— 8. PWA —');
  line(`Manifest : ${table(report.pwa.manifest || {})}`);
  for (const icon of report.pwa.icons || []) {
    line(`  icône ${icon.src} : déclarée ${icon.declared}, réelle ${icon.actual}, purpose ${icon.purpose}.`);
  }
  const coverage = report.pwa.cacheCoverage;
  line(`Cache SW : ${coverage.coveredFiles}/${coverage.actualStaticFiles} fichiers statiques couverts ` +
    `(${coverage.coveragePct} %), entrées APP_SHELL ${coverage.shellEntries}, ` +
    `manquants [${coverage.missingFromShell.join(', ')}], ` +
    `entrées sans fichier [${coverage.shellWithoutFile.join(', ')}].`);
  line(`SW : ${table(report.pwa.serviceWorker)} ; enregistrement : ${table(report.pwa.registration || {})}`);
  line();
  line('— 9. Export pilote anonymisé —');
  for (const check of report.pilotExport.checks) {
    line(`  ${check.ok ? '✓' : '✗'} ${check.label}`);
  }
  line();
  line(`== Critiques : ${critical.length} ; avertissements : ${warnings.length} ==`);
  for (const message of critical) line(`  ✗ CRITIQUE ${message}`);
  for (const message of warnings) line(`  ⚠ ${message}`);
}

process.exitCode = critical.length ? 1 : 0;
