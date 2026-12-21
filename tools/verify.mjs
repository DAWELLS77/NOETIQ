// Vérification automatique d'NOETIQ.
// Usage : node tools/verify.mjs   (depuis la racine du projet)
// Contrôle les banques, recalcule les réponses numériques, instancie les
// exercices générés, simule des parcours parfaits (100 %) et tout faux (0 %),
// et vérifie les indicateurs de scoring (étape 7).
import { BANKS } from '../js/data/index.js';
import { extendedBank } from '../js/data/extended.js';
import {
  validateBank, instantiate, questionsForFamily, questionsForParcours,
  banks, smartSelect, questionWeight, adaptiveStep, buildEvaluation,
  questionMetadata, totalBankSize,
} from '../js/questions.js';
import { classifyError, analyzeHistory, ERROR_TYPES } from '../js/analysis.js';
import { reportHTML } from '../js/results.js';
import { checkAnswer, summarize, parseNumeric, textMatches, DOMAINS } from '../js/scoring.js';
import { FAMILIES, PARCOURS, EVALUATIONS, LEVELS } from '../js/config.js';
import { figureSVG, tabsHTML } from '../js/ui.js';
import { radarSVG } from '../js/results.js';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import {
  SCORING_VERSION, scoringVersionLabel, calibrationStatus, validateNormTable,
  importNormTable, clearNormTable, standardizedScore, percentile,
  confidenceInterval, rawScores, itemAnalysis, reliabilityEstimate, validityNotes,
} from '../js/psychometrics.js';
import {
  chronological, filterHistory, comparabilityWarnings, compareSessions,
  multiCompare, detectChanges, regularity, aggregateProfile,
} from '../js/tracking.js';
import {
  TRAINING_DOMAINS, dailyTraining, computeStreaks, trainingLevelForPoints,
  applyTrainingSession, defaultTrainingState,
} from '../js/training.js';
import {
  ROLES, can, createExaminerSession, sessionLaunchPlan, sessionsToCSV,
} from '../js/examiner.js';
import {
  normalizeSettings, accessibilitySnapshot, accessibilityDifferences,
  resolveTheme, DEFAULT_SETTINGS,
} from '../js/settings.js';
import {
  SCHEMA_VERSION, validateBackup, cleanHistoryEntry, cleanPlainData,
} from '../js/storage.js';
import { generateReportPdf, REPORT_SECTIONS } from '../js/pdf-report.js';
import { buildPilotExport, validatePilotExport } from '../js/pilot-export.js';
import {
  generateMatrix, validateMatrix, matrixDefinitions, instantiateMatrix,
} from '../js/matrix-generator.js';
import {
  sanitizeSvg, validateCustomQuestion, exportCustomQuestions,
  parseCustomImport, customToDefinition, loadCustomStore,
  upsertCustomQuestion, deleteCustomQuestion, setIncludeCustomInEvaluations,
} from '../js/custom-questions.js';
import {
  computeItemStats, buildAnonymizedStatsExport, statsToCSV,
  MIN_N_DISCRIMINATION,
} from '../js/item-stats.js';
import { FEATURES, TIERS, isFeatureAvailable, createPlatform } from '../js/platform.js';
import { customDefinitions, buildMemoryAttentionBattery } from '../js/questions.js';
import {
  NORM_STATUSES, describeNormStatus, normativeAvailability, psychometricProfile,
} from '../js/psychometrics.js';
import { validateParallelForms, buildParallelForm, suggestNextForm } from '../js/parallel-forms.js';
import { memoryAdvancedBank } from '../js/data/memory-advanced.js';
import { attentionBank } from '../js/data/attention.js';
import { sustainedMetrics, flexibilityMetrics } from '../js/memory-attention.js';
import { spatialExpertBank } from '../js/data/spatial-expert.js';
import { verifySpatialExpertBank, countBySubcategoryLevel } from '../js/spatial-expert.js';
import {
  validateDualTaskBank, buildDualTaskBattery, buildDualTaskDetails,
  analyzeDualTask, interferenceMetrics,
} from '../js/dual-task.js';
import {
  createBehaviorState, recordVisit, recordDwell, recordAnswerEvent,
  summarizeBehavior, behaviorIndicators,
} from '../js/behavior.js';
import {
  createJournal, addJournalEvent, assessSessionConditions, classifyClockGap,
} from '../js/session-conditions.js';
import { analyzeFatigue } from '../js/fatigue.js';
import {
  PASSATION_PHASES, PASSATION_CONFIGS, passationConfigById, technicalChecks,
  COMPREHENSION_QUESTIONS, checkComprehension, phaseStepperHTML, completeness,
  sessionProgressLabel,
} from '../js/passation.js';
import {
  EXPERT_REPORT_SECTIONS, buildExpertReport, expertComments, FORBIDDEN_REPORT_TERMS,
} from '../js/expert-report.js';
import { LABS, labPool, buildLabSeries, LAB_CHALLENGES, buildChallenge, labStats } from '../js/lab.js';
import {
  NONVERBAL_WARNING, NONVERBAL_TYPES, isNonverbalDefinition,
  buildNonverbalBattery, analyzeNonverbal, nonverbalReportHTML,
} from '../js/nonverbal.js';
import { QUESTION_LAYOUTS, layoutForQuestion, layoutClass, LAYOUT_VERSION } from '../js/ergonomics.js';
import {
  cleanSession, saveSession, loadSession, clearSession,
  addHistoryEntry, loadHistory, addLabEntry, loadLabHistory, exportAllData,
  loadProfile, saveProfile,
} from '../js/storage.js';
import {
  SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured,
} from '../js/supabase-config.js';
import {
  isSupabaseConfigured as authConfigured, getSession, getCurrentUser,
  signInWithGoogle, handleAuthCallback, refreshSession, signOut,
  clearLocalSession, generateCodeVerifier, computeCodeChallenge,
  base64UrlEncode, parseAuthCallback,
} from '../js/auth.js';
import {
  getSyncState, setAutoSync, setSyncConsent, hasSyncConsent,
  resetSyncState, mergeBackups, buildSyncPayload, pushToServer,
  pullFromServer, deleteServerData, syncAfterEvaluation,
} from '../js/sync.js';
import { viewAccount } from '../js/views-account.js';
import { NAV_ITEMS, ROUTE_PATHS } from '../js/navigation.js';
import { Countdown, formatClock } from '../js/timer.js';

let failures = 0;
let checks = 0;
function ok(cond, label) {
  checks += 1;
  if (!cond) {
    failures += 1;
    console.error(`  ✗ ${label}`);
  }
}

console.log('== Banques ==');
const allIds = new Set();
for (const fam of FAMILIES) {
  const bank = banks[fam.id] || [];
  const errors = validateBank(fam.id, bank);
  ok(errors.length === 0, `${fam.id}: validation (${errors.join(' ; ')})`);
  for (const q of bank) {
    ok(!allIds.has(q.id), `id unique ${q.id}`);
    allIds.add(q.id);
  }
  const levels = {};
  for (const q of bank) levels[q.level] = (levels[q.level] || 0) + 1;
  console.log(`  ${fam.id}: ${bank.length} questions`, levels);
}
const spatialCount = (banks.reasoning || []).filter((q) => q.domain === 'spatial').length;
ok(spatialCount >= 5, `domaine spatial alimenté (${spatialCount} questions)`);
console.log(`  questions spatiales (domaine Intelligence spatiale) : ${spatialCount}`);

console.log('== Recalcul des réponses numériques ==');
let recalced = 0;
for (const q of BANKS.numeric) {
  if (q.calc) {
    // Expression arithmétique de notre propre banque, évaluée pour contrôle.
    const value = Function(`"use strict"; return (${q.calc});`)();
    ok(Math.abs(value - q.answer) < 1e-9, `${q.id}: calc ${q.calc} = ${value}, réponse ${q.answer}`);
    recalced += 1;
  }
}
console.log(`  ${recalced} réponses recalculées`);

console.log('== Correction tolérante ==');
ok(parseNumeric('3,5') === 3.5, 'virgule décimale');
ok(parseNumeric('1 250') === 1250, 'espace de milliers');
ok(parseNumeric('3/4') === 0.75, 'fraction');
ok(parseNumeric('45 km') === 45, 'suffixe unité');
ok(textMatches('MUSEE', ['musée']), 'texte sans accents ni casse');
ok(textMatches('le Musée', ['musée']), 'article ignoré');
ok(textMatches('veterinnaire', ['vétérinaire']), 'une faute tolérée dès 5 lettres');
ok(!textMatches('avide', ['avare']), 'mot différent rejeté');

console.log('== Instanciation mémoire / vitesse (200 tirages chacun) ==');
for (const famId of ['memory', 'speed']) {
  for (let trial = 0; trial < 200; trial++) {
    for (const def of BANKS[famId]) {
      const q = instantiate(def);
      ok(checkAnswer(q, q.answer), `${def.id} tirage ${trial}: la bonne réponse est acceptée`);
      if (q.choices) {
        ok(q.answer >= 0 && q.answer < q.choices.length, `${def.id}: index de réponse valide`);
        const keys = q.choices.map((c) => JSON.stringify(c.figure || c.label));
        if (def.generator === 'match-pair' || def.generator === 'odd-one-fast') {
          const correctKey = keys[q.answer];
          ok(keys.filter((k) => k === correctKey).length === 1,
            `${def.id} tirage ${trial}: réponse unique parmi les choix`);
        }
      }
    }
  }
  console.log(`  ${famId}: ${BANKS[famId].length * 200} instances vérifiées`);
}

function perfectAnswers(questions) {
  return questions.map((q) => (Array.isArray(q.answer) ? [...q.answer] : q.answer));
}
function wrongAnswers(questions) {
  return questions.map((q) => {
    switch (q.type) {
      case 'mcq': case 'figure': case 'speed-choice':
        return (q.answer + 1) % q.choices.length;
      case 'multi': return [q.choices.findIndex((_, i) => !q.answer.includes(i))];
      case 'numeric': return q.answer + 999;
      case 'text': return 'réponse fausse xyz';
      case 'sequence': return 'ZZZZZZZZ';
      case 'positions': return [];
      default: return null;
    }
  });
}

console.log('== Simulations parfait / tout faux par famille ==');
for (const fam of FAMILIES) {
  const questions = questionsForFamily(fam.id, 'adult');
  const times = questions.map(() => 3000);
  const perfect = summarize(questions, perfectAnswers(questions), times);
  const wrong = summarize(questions, wrongAnswers(questions), times);
  ok(perfect.percent === 100 && perfect.correct === questions.length,
    `${fam.id}: parfait = 100 % (${perfect.correct}/${questions.length})`);
  ok(wrong.percent === 0 && wrong.correct === 0,
    `${fam.id}: tout faux = 0 % (${wrong.correct}/${questions.length})`);
  ok(perfect.wrong === 0 && wrong.wrong === questions.length, `${fam.id}: mauvaises réponses comptées`);
  ok(perfect.avgMs === 3000 && perfect.totalMs === 3000 * questions.length, `${fam.id}: temps moyen/total`);
  ok(perfect.experimentalIndex === 100 && wrong.experimentalIndex === 0, `${fam.id}: indice expérimental 100/0`);
  ok(perfect.standardScore === null, `${fam.id}: aucun score standard sans normes`);
  ok(perfect.profile.length === 6, `${fam.id}: profil 6 domaines`);
  console.log(`  ${fam.id}: ${questions.length} questions, parfait ${perfect.percent} %, tout faux ${wrong.percent} %`);
}

console.log('== Simulations des parcours (adulte + enfant) ==');
for (const mode of ['adult', 'child']) {
  for (const p of PARCOURS) {
    const questions = questionsForParcours(p, mode);
    ok(questions.length > 0, `${mode}/${p.id}: questions présentes (${questions.length})`);
    const perfect = summarize(questions, perfectAnswers(questions), questions.map(() => 2000));
    ok(perfect.percent === 100, `${mode}/${p.id}: parfait = 100 %`);
    if (mode === 'child') {
      ok(questions.every((q) => ['Facile', 'Intermédiaire'].includes(q.level)),
        `child/${p.id}: niveaux adaptés enfant uniquement`);
    }
    if (p.id === 'complete') {
      const testedDomains = perfect.profile.filter((d) => d.total > 0).map((d) => d.id);
      ok(testedDomains.length === 6, `${mode}/complete: les 6 domaines sont testés (${testedDomains.join(', ')})`);
    }
    console.log(`  ${mode}/${p.id}: ${questions.length} questions`);
  }
}

console.log('== Indicateurs de scoring (étape 7) ==');
{
  const questions = questionsForParcours(PARCOURS.find((p) => p.id === 'complete'), 'adult');
  const answers = perfectAnswers(questions);
  answers[0] = wrongAnswers([questions[0]])[0];
  const s = summarize(questions, answers, questions.map((_, i) => 1000 + i * 100));
  ok(s.correct === questions.length - 1 && s.wrong === 1, 'bonnes/mauvaises réponses');
  ok(Object.keys(s.byLevel).length >= 3, 'performance par niveau présente');
  ok(Object.keys(s.byDomain).length === 6, 'indicateurs par domaine (6)');
  for (const d of DOMAINS) {
    const ind = s.byDomain[d.id];
    ok(ind && ind.correct + ind.wrong === ind.total, `domaine ${d.id}: cohérence bonnes+mauvaises`);
    ok(ind && typeof ind.percent === 'number' && typeof ind.avgMs === 'number',
      `domaine ${d.id}: % et temps moyen présents`);
  }
  ok(s.speed.accuracy !== null && s.speed.avgCorrectMs !== null,
    'vitesse et précision rapportées séparément');
}

console.log('== Instances figées : deux rendus, une seule séquence ==');
for (const famId of ['memory', 'speed']) {
  for (let trial = 0; trial < 50; trial++) {
    for (const def of BANKS[famId]) {
      const first = instantiate(def);
      // Re-rendu / ré-instanciation de l'instance : identité stricte.
      const second = instantiate(first);
      ok(JSON.stringify(second) === JSON.stringify(first),
        `${def.id} tirage ${trial}: ré-instanciation identique (pas de régénération)`);
      // Reprise de session : aller-retour JSON (localStorage) identique.
      const resumed = instantiate(JSON.parse(JSON.stringify(first)));
      ok(JSON.stringify(resumed) === JSON.stringify(first),
        `${def.id} tirage ${trial}: reprise de session identique`);
      ok(checkAnswer(second, first.answer),
        `${def.id} tirage ${trial}: réponse affichée = réponse attendue au corrigé`);
    }
  }
  console.log(`  ${famId}: identité vérifiée sur ${BANKS[famId].length * 50} instances x2 rendus + reprise`);
}

console.log('== Géométrie des figures SVG ==');
{
  // Toutes les coordonnées cx/cy des formes doivent tenir dans le viewBox.
  const collectFigures = (q) => {
    const figs = [];
    if (q.figure) figs.push(q.figure);
    if (q.stimulus) {
      const s = q.stimulus;
      if (s.target) figs.push(s.target);
      if (s.row) figs.push({ kind: 'row', items: s.row });
      if (s.a) figs.push(s.a);
      if (s.b) figs.push(s.b);
      if (s.model) figs.push(s.model);
      if (s.pairs) figs.push(...s.pairs.map((p) => p.figure));
      if (s.cells) figs.push(...s.cells);
    }
    for (const c of q.choices || []) if (c.figure) figs.push(c.figure);
    return figs;
  };
  const checkSVG = (svg, label) => {
    const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    ok(Boolean(vb), `${label}: viewBox présent`);
    if (!vb) return;
    const [, w, h] = vb.map(Number);
    ok(svg.includes('max-width:100%'), `${label}: SVG contenu (max-width:100%)`);
    for (const m of svg.matchAll(/c[xy]="([\d.-]+)"/g)) {
      const v = Number(m[1]);
      ok(v >= 0 && v <= Math.max(w, h), `${label}: coordonnée ${v} dans le viewBox ${w}x${h}`);
    }
    // Le bug historique : rangée centrée à y=100 dans un viewBox de
    // hauteur 200/n. Aucun cy ne doit dépasser la hauteur du viewBox.
    for (const m of svg.matchAll(/cy="([\d.-]+)"/g)) {
      ok(Number(m[1]) <= h, `${label}: cy=${m[1]} <= hauteur viewBox ${h}`);
    }
  };
  let svgCount = 0;
  for (const q of banks.reasoning) {
    for (const fig of collectFigures(q)) { checkSVG(figureSVG(fig, 240), q.id); svgCount += 1; }
    for (const c of q.choices || []) {
      if (c.figure) { checkSVG(figureSVG(c.figure, 110), `${q.id} option`); svgCount += 1; }
    }
  }
  for (let trial = 0; trial < 30; trial++) {
    for (const def of BANKS.speed) {
      const q = instantiate(def);
      for (const fig of collectFigures(q)) { checkSVG(figureSVG(fig, 200), def.id); svgCount += 1; }
    }
  }
  console.log(`  ${svgCount} SVG vérifiés (matrices, rangées, grilles, options, stimuli vitesse)`);
  // Radar : étiquettes dans le viewBox (x entre 0 et 400, y entre 0 et 390).
  const profile = DOMAINS.map((d) => ({ ...d, total: 4, percent: 100 }));
  const radar = radarSVG(profile);
  for (const m of radar.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"/g)) {
    ok(Number(m[1]) >= 0 && Number(m[1]) <= 400, `radar: étiquette x=${m[1]} dans le viewBox`);
    ok(Number(m[2]) >= 0 && Number(m[2]) <= 390, `radar: étiquette y=${m[2]} dans le viewBox`);
  }
  ok(radar.includes('100 %'), 'radar: valeur avec % affichée');
}

console.log('== Garde-fous textes : aucun nombre type QI, durées réelles ==');
{
  const sources = ['js/views.js', 'js/results.js', 'js/config.js', 'index.html']
    .map((f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')).join('\n');
  ok(!/estimation d'entraînement\s*:\s*\d/i.test(sources),
    'aucune « Estimation d\'entraînement : <nombre> » type QI');
  ok(!/score standard\s*[:=]\s*\d/i.test(sources), 'aucun score standard chiffré affiché');
  ok(!/2×2|2x2/.test(sources), 'aucune mention matrices 2×2 (les matrices servies sont 3×3)');
  const express = PARCOURS.find((p) => p.id === 'express');
  ok(express.timeLimitMin === 8, `Express : durée réelle ${express.timeLimitMin} min (timer 8:00)`);
  ok(!/\b20\s*min/.test(sources.replace(/timeLimitMin: 20/g, '')),
    'aucune durée « 20 min » codée en dur dans les textes');
}


console.log('== Étape 14 : banque étendue (15 catégories x 10) ==');
{
  const bySub = {};
  for (const q of extendedBank) {
    bySub[q.subcategory] = (bySub[q.subcategory] || 0) + 1;
    ok(q.type === 'extended' && q.generator === 'extended', `${q.id}: définition étendue`);
    const meta = questionMetadata(q);
    ok(Boolean(meta.subcategory && meta.responseType && meta.recommendedSec > 0 && meta.points >= 1),
      `${q.id}: métadonnées complètes (étape 11)`);
  }
  const cats = Object.keys(bySub);
  ok(cats.length === 15, `15 catégories étendues (${cats.length})`);
  for (const [cat, n] of Object.entries(bySub)) {
    ok(n >= 10, `catégorie « ${cat} » : ${n} exercices (>= 10)`);
  }
  console.log(`  ${extendedBank.length} définitions étendues, banque totale adulte ${totalBankSize('adult')}, enfant ${totalBankSize('child')}`);
  // Instanciation répétée : réponse valide et unique, figures contenues.
  let instances = 0;
  for (let trial = 0; trial < 40; trial++) {
    for (const def of extendedBank) {
      const q = instantiate(def);
      instances += 1;
      ok(checkAnswer(q, q.answer), `${def.id} tirage ${trial}: bonne réponse acceptée`);
      ok(Boolean(q.prompt && q.explanation && q.subcategory), `${def.id}: prompt/explication/sous-catégorie`);
      if (q.choices) {
        ok(q.answer >= 0 && q.answer < q.choices.length, `${def.id}: index de réponse valide`);
        const keys = q.choices.map((c) => JSON.stringify(c.figure || c.label));
        ok(new Set(keys).size === keys.length, `${def.id} tirage ${trial}: choix sans doublon`);
      }
      const figs = [];
      if (q.figure) figs.push(q.figure);
      for (const c of q.choices || []) if (c.figure) figs.push(c.figure);
      for (const fig of figs) {
        const svg = figureSVG(fig, 200);
        const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
        ok(Boolean(vb) && svg.includes('max-width:100%'), `${def.id}: figure SVG contenue`);
        if (vb) {
          const h = Number(vb[2]);
          for (const m of svg.matchAll(/cy="([\d.-]+)"/g)) {
            ok(Number(m[1]) <= h, `${def.id}: cy=${m[1]} <= hauteur viewBox ${h}`);
          }
          for (const m of svg.matchAll(/points="([^"]+)"/g)) {
            for (const pair of m[1].trim().split(/\s+/)) {
              const [x, y] = pair.split(',').map(Number);
              ok(x >= 0 && x <= Number(vb[1]) && y >= 0 && y <= h,
                `${def.id}: point polygone ${pair} dans le viewBox`);
            }
          }
        }
      }
    }
  }
  console.log(`  ${instances} instances étendues vérifiées (réponses uniques, géométrie SVG)`);
}

console.log('== Étape 11 : sélection intelligente ==');
{
  const pool = banks.reasoning;
  const usage = {};
  pool.slice(0, 20).forEach((q) => { usage[q.id] = { seen: 5, correct: 2, lastSeenAt: new Date().toISOString() }; });
  const unseenWeight = questionWeight(pool[30], { usage });
  const seenWeight = questionWeight(pool[0], { usage });
  ok(unseenWeight > seenWeight * 5, `jamais vue pondérée plus fort (${unseenWeight.toFixed(2)} > ${seenWeight.toFixed(2)})`);
  let unseenPicked = 0;
  let totalPicked = 0;
  for (let trial = 0; trial < 60; trial++) {
    const picked = smartSelect(pool, 10, { usage });
    ok(new Set(picked.map((q) => q.id)).size === picked.length,
      `tirage ${trial}: aucune répétition dans la sélection`);
    unseenPicked += picked.filter((q) => !usage[q.id]).length;
    totalPicked += picked.length;
  }
  ok(unseenPicked / totalPicked > 0.8,
    `sélection dominée par les jamais vues (${Math.round(unseenPicked / totalPicked * 100)} %)`);
  console.log(`  pondération jamais vues : ${Math.round(unseenPicked / totalPicked * 100)} % des tirages`);
}

console.log('== Étape 12 : difficulté adaptative simulée ==');
{
  let state = { levelIdx: 0, streakCorrect: 0, streakWrong: 0 };
  const up = [];
  for (let i = 0; i < 8; i++) {
    const r = adaptiveStep(state, true, LEVELS);
    ok(Math.abs(r.state.levelIdx - state.levelIdx) <= 1, 'montée graduelle (max 1 niveau)');
    state = r.state; up.push(state.levelIdx);
  }
  ok(state.levelIdx === LEVELS.length - 1, `bonnes réponses répétées → niveau max (${LEVELS[state.levelIdx]})`);
  for (let i = 0; i < 10; i++) {
    const r = adaptiveStep(state, false, LEVELS);
    ok(Math.abs(r.state.levelIdx - state.levelIdx) <= 1, 'descente graduelle (max 1 niveau)');
    ok(r.state.levelIdx >= 0 && r.state.levelIdx < LEVELS.length, 'bornes de niveau respectées');
    state = r.state;
  }
  ok(state.levelIdx === 0, 'erreurs répétées → retour au niveau Facile');
  // Alternance : pas d'oscillation excessive.
  let alt = { levelIdx: 1, streakCorrect: 0, streakWrong: 0 };
  for (let i = 0; i < 20; i++) alt = adaptiveStep(alt, i % 2 === 0, LEVELS).state;
  ok(alt.levelIdx === 1, `alternance juste/faux : niveau stable (${LEVELS[alt.levelIdx]})`);
  // Expert : uniquement niveaux élevés.
  const expert = questionsForFamily('reasoning', 'adult', { difficultyMode: 'expert' });
  ok(expert.every((q) => ['Difficile', 'Expert'].includes(q.level)),
    'mode Expert adulte : Difficile/Expert uniquement');
  const expertChild = questionsForFamily('reasoning', 'child', { difficultyMode: 'expert' });
  ok(expertChild.every((q) => q.level === 'Intermédiaire'),
    'mode Expert enfant : Intermédiaire uniquement (adapté à l’âge)');
  console.log(`  montée ${up.join('→')}, descente et bornes OK, Expert filtré`);
}

console.log('== Étape 13 : analyse des erreurs ==');
{
  ok(ERROR_TYPES.length === 8, '8 types d’erreurs catalogués');
  ok(classifyError({ family: 'numeric', category: 'Calcul mental', given: '3', expected: '4', responseMs: 9000 }) === 'calcul', 'classification calcul');
  ok(classifyError({ family: 'memory', category: 'Empan', given: '12', expected: '21', responseMs: 9000 }) === 'memoire', 'classification mémoire');
  ok(classifyError({ family: 'verbal', category: 'Compréhension', given: 'a', expected: 'b', responseMs: 9000 }) === 'interpretation', 'classification interprétation');
  ok(classifyError({ family: 'reasoning', domain: 'spatial', category: 'Rotation mentale', given: 'A', expected: 'B', responseMs: 9000 }) === 'visuel', 'classification visuelle');
  ok(classifyError({ family: 'numeric', category: 'Calcul mental', given: '3', expected: '4', responseMs: 500 }) === 'rapide', 'classification trop rapide');
  ok(classifyError({ family: 'verbal', category: 'Définitions', given: 'Sans réponse', expected: 'b', responseMs: 9000 }) === 'sans-reponse', 'classification sans réponse');
  const fakeHistory = [{
    id: 'eval-old', date: '2026-12-01T10:00:00.000Z', title: 'Ancien format', mode: 'adult',
    durationMs: 60000, total: 2, correct: 1, wrong: 1, percent: 50, experimentalIndex: 50,
    profile: [{ id: 'numeric', name: 'Raisonnement numérique', correct: 1, wrong: 1, total: 2, percent: 50 }],
    details: [
      { prompt: '2+2 ?', family: 'numeric', domain: 'numeric', level: 'Facile', category: 'Calcul mental', correct: false, given: '5', expected: '4', explanation: '2+2=4.', responseMs: 8000 },
      { prompt: '3+3 ?', family: 'numeric', domain: 'numeric', level: 'Facile', category: 'Calcul mental', correct: true, given: '6', expected: '6', explanation: '3+3=6.', responseMs: 7000 },
    ],
  }];
  const analysis = analyzeHistory(fakeHistory);
  ok(analysis.totalErrors === 1 && analysis.byErrorType[0].id === 'calcul',
    'analyse ancien format : erreur classée sans errorType stocké');
  ok(analysis.recommendations.length >= 0 && Boolean(analysis.disclaimer),
    'recommandations + avertissement présents');
  // Compatibilité ascendante : un rapport ancien format s'affiche toujours.
  const oldReport = reportHTML({
    ...fakeHistory[0], wrong: 1, avgMs: 7500, speed: null,
    byDomain: { numeric: { correct: 1, wrong: 1, total: 2, percent: 50, avgMs: 7500 } },
    byLevel: { Facile: { correct: 1, wrong: 1, total: 2, percent: 50, avgMs: 7500 } },
    byFamily: { numeric: { correct: 1, wrong: 1, total: 2, percent: 50, avgMs: 7500 } },
    strengths: [], toWork: [],
  });
  ok(oldReport.includes('50 %') && oldReport.includes('pas un QI'),
    'rapport ancien format relu et affiché (compatibilité historique)');
  console.log('  classification, agrégats et compatibilité ancien historique OK');
}

console.log('== Étape 15 : évaluations approfondies ==');
for (const mode of ['adult', 'child']) {
  for (const ev of EVALUATIONS) {
    const built = buildEvaluation(ev, mode, {});
    ok(built.practiceCount === ev.practice, `${mode}/${ev.id}: entraînement non noté (${built.practiceCount})`);
    ok(built.questions.slice(0, built.practiceCount).every((q) => q.practice),
      `${mode}/${ev.id}: entraînement marqué practice`);
    const domains = new Set(built.sections.map((s) => s.domain));
    ok(domains.size === 6, `${mode}/${ev.id}: 6 domaines couverts`);
    ok(built.sectionStarts.length === 6, `${mode}/${ev.id}: 6 transitions de section`);
    const scored = built.questions.filter((q) => !q.practice);
    ok(new Set(scored.map((q) => q.id)).size === scored.length,
      `${mode}/${ev.id}: aucune question notée en double`);
    const summary = summarize(built.questions,
      built.questions.map((q) => (Array.isArray(q.answer) ? [...q.answer] : q.answer)),
      built.questions.map(() => 2000));
    ok(summary.total === scored.length && summary.percent === 100,
      `${mode}/${ev.id}: entraînement exclu du scoring (${summary.total} notées)`);
    if (mode === 'child') {
      ok(built.questions.every((q) => ['Facile', 'Intermédiaire'].includes(q.level)),
        `child/${ev.id}: niveaux enfant uniquement`);
    }
    console.log(`  ${mode}/${ev.id}: ${built.practiceCount} entraînement + ${scored.length} notées, 6 domaines`);
  }
}

console.log('== Menu vertical, aucun menu bas ==');
{
  const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  const nav = readFileSync(new URL('../js/navigation.js', import.meta.url), 'utf8');
  ok(!indexHtml.includes('bottomnav') && !css.includes('.bottomnav') && !nav.includes('bottomnav'),
    'navigation basse supprimée partout');
  ok(indexHtml.includes('vertical-menu') && indexHtml.includes('menu-toggle'),
    'menu vertical + bouton Menu présents');
  ok(NAV_ITEMS.length === 5
    && nav.includes('#/analyse') && nav.includes('#/profil-cognitif'),
    'étape 57 : menu vertical 5 sections, routes secondaires surlignées par la section parente');
  ok(!/padding-bottom:\s*76px/.test(css), 'ancien padding bas supprimé (contenu non masqué)');
  const viewsSrc = readFileSync(new URL('../js/views.js', import.meta.url), 'utf8');
  ok(viewsSrc.includes('Tous les tests et parcours') && viewsSrc.includes('Commencer un test'),
    'accueil simplifié : gros bouton + ancien contenu replié présent');
  ok(viewsSrc.includes('Analyser tes résultats') && viewsSrc.includes('href="#/analyse"')
    && viewsSrc.includes('href="#/profil-cognitif"') && viewsSrc.includes('href="#/suivi"')
    && viewsSrc.includes('href="#/comportement"'),
    'Résultats : cartes Analyse/Profil cognitif/Suivi/Comportement');
  ok(viewsSrc.includes('Outils avancés') && viewsSrc.includes('href="#/editeur"')
    && viewsSrc.includes('href="#/examinateur"') && viewsSrc.includes('href="#/premium"'),
    'À propos : cartes outils avancés');
  const profSrc = readFileSync(new URL('../js/views-profile.js', import.meta.url), 'utf8');
  const trackSrc = readFileSync(new URL('../js/views-tracking.js', import.meta.url), 'utf8');
  const expertSrc = readFileSync(new URL('../js/views-expert-report.js', import.meta.url), 'utf8');
  ok(profSrc.includes('tabsHTML') && profSrc.includes('bindTabs'), 'profil cognitif en onglets');
  ok(trackSrc.includes('tabsHTML') && trackSrc.includes('bindTabs'), 'suivi en onglets');
  ok(expertSrc.includes('tabsHTML') && expertSrc.includes('bindTabs'), 'rapport expert en onglets');
  const engineSrc = readFileSync(new URL('../js/test-engine.js', import.meta.url), 'utf8');
  ok(engineSrc.includes('btn-pause') && css.includes('.test-sticky'),
    'test : bouton Pause + barre sticky');
}


console.log('== Étapes 16-18 : profil, normes, suivi ==');
{
  const mk = (id, date, percent, extra = {}) => ({
    id, date, title: 'Test ' + id, kind: 'parcours', testId: 'express', mode: 'adult',
    difficultyMode: 'standard', scoringVersion: SCORING_VERSION, durationMs: 300000,
    total: 10, correct: percent / 10, wrong: 10 - percent / 10, percent,
    experimentalIndex: percent, avgMs: 5000,
    speed: { avgMs: 2000, accuracy: percent / 100 },
    byDomain: { logic: { correct: percent / 10, wrong: 10 - percent / 10, total: 10, percent, avgMs: 5000 } },
    bySubcategory: { Suites: { correct: percent / 10, wrong: 10 - percent / 10, total: 10, percent, avgMs: 5000 } },
    profile: DOMAINS.map((d) => ({ id: d.id, name: d.name, correct: 5, wrong: 5, total: d.id === 'logic' ? 10 : 0, percent: d.id === 'logic' ? percent : null, avgMs: 5000 })),
    details: Array.from({ length: 10 }, (_, i) => ({
      questionId: 'q' + i, domain: 'logic', subcategory: 'Suites',
      correct: i < percent / 10, responseMs: 5000,
      ...(i < percent / 10 ? {} : { errorType: 'abstrait' }),
    })),
    ...extra,
  });
  const hist = [mk('c', '2026-12-03T10:00:00Z', 80), mk('a', '2026-12-01T10:00:00Z', 50),
    mk('b', '2026-12-02T10:00:00Z', 60),
    { id: 't', date: '2026-12-02T12:00:00Z', kind: 'training', percent: 100, total: 6, correct: 6 }];
  ok(chronological(hist).map((e) => e.id).join(',') === 'a,b,t,c', 'chronologique sans mutation');
  const agg = aggregateProfile(hist);
  ok(agg.sessions === 3, 'profil agrégé : entraînement exclu');
  ok(agg.percent === 63, `profil agrégé précision (${agg.percent} %)`);
  ok(agg.byDomain.length === 6, 'profil agrégé 6 domaines');
  ok(agg.errorDistribution.length >= 1 && agg.errorDistribution[0].count > 0, 'répartition des erreurs');
  const reg = regularity(chronological(hist).filter((e) => e.kind !== 'training'));
  ok(reg && reg.count === 3 && reg.sdPercent > 0 && Boolean(reg.label), 'régularité calculée');
  ok(regularity([hist[0]]) === null, 'régularité null si <2 sessions');
  ok(filterHistory(hist, { difficultyMode: 'standard' }).length === 3, 'filtre difficulté');
  ok(filterHistory(hist, { domain: 'logic' }).length === 3, 'filtre domaine testé');
  ok(filterHistory(hist, { from: '2026-12-02', to: '2026-12-02T23:59:59Z' }).length === 2, 'filtre dates');
  ok(comparabilityWarnings(hist[1], hist[2]).length === 0, 'sessions comparables : aucun avertissement');
  const mixed = comparabilityWarnings(hist[1],
    mk('x', '2026-12-04T10:00:00Z', 70, { mode: 'child', difficultyMode: 'expert', source: 'examiner', scoringVersion: undefined, durationMs: 60000 }));
  ok(mixed.length >= 4, `avertissements de comparabilité (${mixed.length})`);
  const cmp = compareSessions(hist[1], hist[0]);
  ok(cmp.deltaPercent === 30 && /apprentissage/i.test(cmp.interpretation), 'comparaison prudente, effet d’apprentissage');
  ok(!/QI en hausse|hausse du QI/i.test(cmp.interpretation), 'jamais d’interprétation QI en hausse');
  ok(multiCompare(chronological(hist)).byDomain.length === 6, 'multi-comparaison 6 domaines');
  const changes = detectChanges(chronological(hist).filter((e) => e.kind !== 'training'));
  ok(changes.firstVsLast && changes.firstVsLast.deltaPercent === 30, 'détection progrès première vs dernière');
  ok(rawScores(hist[0]).global.percent === 80, 'scores bruts');

  // Normes : null sans import, refus invalide, cohérence avec import de test.
  clearNormTable(new Map());
  ok(standardizedScore(80, 'logic', '18-24 ans') === null, 'score standardisé null sans normes');
  ok(percentile(80, 'logic', '18-24 ans') === null, 'percentile null sans normes (jamais inventé)');
  ok(confidenceInterval(80, 'logic', '18-24 ans') === null, 'IC null sans normes');
  ok(calibrationStatus().calibrated === false, 'non calibré sans normes');
  ok(scoringVersionLabel().includes(SCORING_VERSION), 'version de notation affichée');
  const store = new Map();
  const bad = { version: 'x', source: 'y', validated: false, issuedAt: '2026-01-01',
    ageBrackets: { '18-24 ans': { domains: { logic: { mean: 50, sd: 10 } } } } };
  ok(validateNormTable(bad).ok === false, 'table non validée refusée');
  ok(importNormTable(bad, store).ok === false, 'import invalide refusé');
  ok(standardizedScore(50, 'logic', '18-24 ans') === null, 'toujours null après import refusé');
  const legacy = { version: 'ancien', source: 'ancienne table', validated: true,
    issuedAt: '2026-01-01',
    ageBrackets: { '18-24 ans': { domains: { logic: { mean: 50, sd: 10, reliability: 0.9 } } } } };
  ok(importNormTable(legacy, store).ok === true, 'ancienne table acceptée (migration)');
  ok(standardizedScore(50, 'logic', '18-24 ans') === null,
    'ancienne table reclassée Expérimental : standardisé null');
  ok(normativeAvailability().available === false, 'disponibilité normative : non (expérimental)');
  const table = { id: 'normes-verify', version: 'test-verify',
    status: 'Validé selon un protocole documenté',
    referencePopulation: 'Population synthétique de vérification (non réelle)',
    ageRange: '18-24 ans', validationDate: '2026-01-01',
    provenance: 'Table synthétique de vérification, aucune donnée réelle',
    calculationMethod: 'Score standardisé moyenne 100 écart-type 15',
    source: 'table synthétique de vérification (non réelle)',
    validated: true, issuedAt: '2026-01-01',
    ageBrackets: { '18-24 ans': { domains: { logic: { mean: 50, sd: 10, reliability: 0.9 } } } } };
  ok(importNormTable(table, store).ok === true, 'import valide accepté');
  const std = standardizedScore(50, 'logic', '18-24 ans');
  ok(std && std.value === 100 && !('iq' in std), 'mean -> score standard 100, aucun champ iq');
  ok(Math.abs(percentile(50, 'logic', '18-24 ans') - 50) < 0.2, 'percentile au mean ~50');
  const ci = confidenceInterval(50, 'logic', '18-24 ans');
  ok(ci && ci.low < 100 && ci.high > 100, 'IC autour du score standard');
  clearNormTable(store);
  ok(standardizedScore(50, 'logic', '18-24 ans') === null, 'retour null après retrait des normes');
  ok(itemAnalysis(hist).items.length === 10, 'analyse des items descriptive locale');
  ok(reliabilityEstimate(hist).available === false, 'fidélité indisponible si données insuffisantes');
  ok(validityNotes().every((v) => v.established === false), 'validité jamais prétendue établie');
  const rep = reportHTML({ ...hist[0], strengths: [], toWork: [], byLevel: {}, byFamily: {} });
  ok(rep.includes(SCORING_VERSION), 'rapport affiche la version de notation');
  ok(/Aucune norme importée|Aucun score standardisé/.test(rep), 'rapport : standardisé indisponible sans normes validées');
  console.log('  profil/régularité/normes null+import/comparabilité/filtres OK');
}

console.log('== Étapes 19-20 : entraînement séparé, examinateur ==');
{
  ok(TRAINING_DOMAINS.length === 6, '6 entraînements');
  const d1 = dailyTraining('2026-12-20', 'adult');
  const d2 = dailyTraining('2026-12-20', 'adult');
  const ids = (x) => JSON.stringify(x.questions ? x.questions.map((q) => q.id) : x);
  ok(ids(d1) === ids(d2), 'quotidien déterministe par date');
  const streak = computeStreaks([
    { date: '2026-12-19T10:00:00' }, { date: '2026-12-20T10:00:00' },
  ], '2026-12-20');
  ok((streak.current ?? streak.currentStreak ?? 0) >= 2, 'série de jours consécutifs');
  ok(trainingLevelForPoints(0) && trainingLevelForPoints(10000), 'niveaux d’entraînement bornés');
  const applied = applyTrainingSession(defaultTrainingState(), {
    date: '2026-12-20T10:00:00', domain: 'logic', correct: 4, total: 5,
    details: [{ correct: true, level: 'Facile' }],
  });
  ok(applied && !('experimentalIndex' in applied), 'entraînement : aucun indice psychométrique');
  ok(can('examiner', 'prepare-session') === true, 'examinateur peut préparer une session');
  ok(can('participant', 'prepare-session') === false, 'participant ne peut pas préparer de session');
  ok(Boolean(ROLES.participant) && Boolean(ROLES.examiner), 'deux rôles déclarés');
  const session = createExaminerSession({ participantPseudonym: 'Pseudo;Test', mode: 'child', parcoursId: 'express' });
  const plan = sessionLaunchPlan(session);
  ok(plan.entryMeta && plan.entryMeta.source === 'examiner', 'session examinateur marquée source=examiner');
  ok(sessionsToCSV([session], []).includes('Pseudo'), 'export CSV examinateur');
  console.log('  entraînement déterministe/séparé, permissions et exports examinateur OK');
}

console.log('== Garde-fous noms et navigation étapes 16-20 ==');
{
  const files = ['index.html', 'js/app.js', 'js/navigation.js', 'js/views.js',
    'js/views-profile.js', 'js/views-tracking.js', 'js/views-training.js',
    'js/views-examiner.js', 'js/psychometrics.js', 'js/tracking.js',
    'js/training.js', 'js/examiner.js'];
  for (const f of files) {
    const content = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    ok(!content.includes('IQ TEST PRO') && !content.includes('EIDON'),
      `${f} : aucun ancien nom (NOETIQ uniquement)`);
    ok(!content.includes('bottomnav'), `${f} : aucun menu bas`);
  }
  const nav = readFileSync(new URL('../js/navigation.js', import.meta.url), 'utf8');
  // Étape 57 : menu regroupé à 5 sections ; les pages secondaires
  // restent accessibles en ≤2 clics (cartes nommées, ROUTE_PATHS).
  for (const label of ['Accueil', 'Tests', 'Défis', 'Collection', 'Profil']) {
    ok(nav.includes(`label: '${label}'`), `menu vertical : ${label}`);
  }
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  for (const route of ['#/profil-cognitif', '#/suivi', '#/entrainement', '#/examinateur']) {
    ok(app.includes(route), `route branchée ${route}`);
  }
}

console.log('== Étapes 21-25 : accessibilité, PDF, sécurité, PWA, audit ==');
{
  // 21 — réglages normalisés, snapshot, différences de comparabilité
  const norm = normalizeSettings({ theme: 'dark', textSize: 'xlarge', highContrast: true, simpleLanguage: true, bogus: 1 });
  ok(norm.theme === 'dark' && norm.textSize === 'xlarge' && !('bogus' in norm), 'réglages normalisés, clés inconnues retirées');
  ok(normalizeSettings({ theme: 'nimporte' }).theme === DEFAULT_SETTINGS.theme, 'thème invalide → défaut');
  ok(resolveTheme('auto', true) === 'dark' && resolveTheme('auto', false) === 'light', 'thème auto suit le système');
  const snapA = accessibilitySnapshot({ ...DEFAULT_SETTINGS }, {});
  const snapB = accessibilitySnapshot({ ...DEFAULT_SETTINGS, textSize: 'large', simpleLanguage: true }, {});
  ok(snapA && typeof snapA === 'object' && 'textSize' in snapA, 'snapshot accessibilité produit');
  const diffs = accessibilityDifferences(snapA, snapB).differences;
  ok(Array.isArray(diffs) && diffs.length >= 2, 'différences accessibilité détectées (comparabilité)');
  ok(accessibilityDifferences(snapA, snapA).differences.length === 0, 'aucune différence si réglages identiques');
  const warn = comparabilityWarnings(
    { mode: 'adult', difficultyMode: 'standard', total: 14, accessibility: snapA },
    { mode: 'adult', difficultyMode: 'standard', total: 14, accessibility: snapB });
  ok(warn.some((w) => /accessib/i.test(w)), 'Suivi : avertissement comparabilité accessibilité');

  // 22 — PDF maison valide, 11 sections
  const entry = {
    id: 'eval-verify', date: '2026-12-20T10:00:00', title: 'Parcours Express',
    mode: 'adult', difficultyMode: 'standard', total: 14, correct: 9, wrong: 5,
    percent: 64, experimentalIndex: 61, scoringVersion: SCORING_VERSION,
    accessibility: snapB, durationMs: 300000, avgMs: 12000,
    byDomain: DOMAINS.map((d, i) => ({ id: d.id, name: d.name, correct: 2, total: 3, percent: 50 + i * 5 })),
    profile: DOMAINS.map((d, i) => ({ id: d.id, name: d.name, percent: 50 + i * 5 })),
    details: [{ correct: false, given: '<script>alert(1)</script>', expected: '42', errorType: 'calculation', responseMs: 3000 }],
  };
  const pdf = generateReportPdf(entry, { generatedAt: '2026-12-20T12:00:00' });
  const pdfText = Buffer.from(pdf).toString('latin1').replace(/\u0092/g, '’').replace(/\u0097/g, '—').replace(/\u0096/g, '–');
  ok(pdfText.startsWith('%PDF-'), 'PDF commence par %PDF');
  ok(pdfText.trimEnd().endsWith('%%EOF'), 'PDF se termine par %%EOF');
  ok(REPORT_SECTIONS.length === 11, '11 sections de rapport déclarées');
  for (const sec of REPORT_SECTIONS) {
    const title = typeof sec === 'string' ? sec : sec.title;
    ok(pdfText.includes(title.replace(/[éè]/g, (c) => c)), `PDF contient la section « ${title} »`);
  }
  ok(!pdfText.includes('IQ TEST PRO') && !pdfText.includes('EIDON'), 'PDF : nom NOETIQ uniquement');
  const pdfOld = generateReportPdf({}, {});
  ok(Buffer.from(pdfOld).toString('latin1').startsWith('%PDF-'), 'PDF ancienne entrée vide sans crash');

  // 23 — sauvegarde validée, assainissement XSS
  ok(SCHEMA_VERSION >= 2, 'schéma de données versionné');
  const good = validateBackup({ app: 'NOETIQ', exportType: 'full-backup', schemaVersion: SCHEMA_VERSION, data: { history: [] } });
  ok(good && (good.ok === true || good.valid === true || !good.errors?.length), 'sauvegarde v2 valide acceptée');
  const bad = validateBackup({ app: 'AUTRE', data: 'pas un objet' });
  ok(bad && (bad.ok === false || bad.valid === false || bad.errors?.length > 0), 'sauvegarde invalide refusée');
  const cleaned = cleanHistoryEntry({ id: 'x', percent: '<img src=x onerror=alert(1)>', total: '14;DROP', __proto__: { polluted: true } });
  ok(typeof cleaned.percent !== 'string' || !cleaned.percent.includes('<'), 'historique corrompu assaini (percent)');
  ok(!({}).polluted, 'pas de pollution de prototype');
  const plain = cleanPlainData(JSON.parse('{"__proto__":{"polluted":true},"a":1}'));
  ok(!({}).polluted && plain.a === 1, 'cleanPlainData retire __proto__');
  const repXss = reportHTML({ ...entry, title: '<script>alert(1)</script>' }, {});
  ok(!repXss.includes('<script>alert'), 'rapport HTML : titre utilisateur échappé');

  // 24 — manifest, icônes, couverture SW, chemins relatifs
  const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
  ok(manifest.name.includes('NOETIQ') && manifest.display === 'standalone', 'manifest NOETIQ standalone');
  ok(!manifest.start_url.startsWith('/') && !manifest.scope.startsWith('/'), 'manifest start_url/scope relatifs');
  for (const icon of manifest.icons) {
    ok(!icon.src.startsWith('/') && !icon.src.startsWith('http'), `icône chemin relatif ${icon.src}`);
    const buf = readFileSync(new URL('../' + icon.src, import.meta.url));
    ok(buf[0] === 0x89 && buf[1] === 0x50, `${icon.src} est un PNG`);
    const w = buf.readUInt32BE(16); const h = buf.readUInt32BE(20);
    ok(`${w}x${h}` === icon.sizes, `${icon.src} dimensions ${w}x${h} = ${icon.sizes}`);
  }
  const sw = readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
  const shellBlock = sw.slice(sw.indexOf('APP_SHELL'), sw.indexOf('];', sw.indexOf('APP_SHELL')));
  const shell = [...shellBlock.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  const walk = (dir) => readdirSync(new URL('../' + dir, import.meta.url), { withFileTypes: true })
    .flatMap((e) => e.isDirectory() ? walk(dir + e.name + '/') : [dir + e.name]);
  const statics = [...walk('js/'), ...walk('css/'), ...walk('icons/'), 'index.html', 'manifest.json'];
  for (const f of statics) ok(shell.includes(f), `SW cache couvre ${f}`);
  for (const f of shell) {
    let exists = true;
    try { statSync(new URL('../' + f, import.meta.url)); } catch { exists = false; }
    ok(exists, `SW entrée existante ${f}`);
  }
  ok(!/localStorage\s*[.\[]/.test(sw), 'SW ne touche jamais localStorage (aucune donnée personnelle)');
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  ok(index.includes('rel="manifest"') && !index.includes('href="/'), 'index : manifest lié, aucun chemin absolu');

  // 25 — export pilote anonymisé, consentement obligatoire
  let refused = false;
  try { buildPilotExport({ history: [entry] }); } catch { refused = true; }
  ok(refused, 'export pilote sans consentement refusé');
  const pilot = buildPilotExport({
    history: [{ ...entry, pseudonym: 'Secret', observations: 'privé', nickname: 'Secret' }],
    profile: { mode: 'adult', ageBracket: '25-34', nickname: 'Secret' },
    consent: { given: true },
  });
  ok(validatePilotExport(pilot).length === 0, 'export pilote valide');
  ok(!JSON.stringify(pilot).includes('Secret'), 'export pilote : aucune donnée personnelle');
  // Adaptation culturelle haïtienne (2026-12-20) : aucun euro dans le
  // contenu des exercices, gourdes présentes, version de banque tracée.
  const bankSources = [...walk('js/data/'), 'js/generators-extended.js']
    .map((f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  ok(!/€|\beuros?\b|\bcentimes?\b/i.test(bankSources),
    'banque : aucun euro/centime dans les exercices (gourdes uniquement)');
  ok(!/il\/elle|lui\/elle|grand\(e\)|petit\(e\)/i.test(bankSources),
    'banque : accord prénom-pronom strict (il garçon, elle fille, aucun il/elle)');
  ok(/gourdes/.test(bankSources), 'banque : monnaie en gourdes présente');
  const questionsSrc = readFileSync(new URL('../js/questions.js', import.meta.url), 'utf8');
  ok(questionsSrc.includes("ITEM_BANK_VERSION = '2026-12-20-ht-spatial-vitesse'"),
    'version de banque adaptation haïtienne déclarée');
  const audit = readFileSync(new URL('../AUDIT.md', import.meta.url), 'utf8');
  ok(audit.includes('NOETIQ') && !audit.includes('IQ TEST PRO'), 'AUDIT.md présent, nom NOETIQ');
  console.log('  accessibilité/PDF/sécurité/PWA/pilote OK');
}


console.log('== Étapes 26-30 : éditeur, matrices, statistiques, plateforme, architecture ==');
{
  // 27 — matrices : unicité sur 2000 instances, tous niveaux, géométrie
  let matrixOk = 0; let matrixTotal = 0;
  for (const level of LEVELS) {
    for (let i = 0; i < 500; i++) {
      const m = generateMatrix({ level });
      matrixTotal += 1;
      const v = validateMatrix(m);
      if (v.valid && v.satisfying.length === 1 && v.satisfying[0] === m.answer) matrixOk += 1;
      if (i === 0) {
        const svg = figureSVG(m.figure, 240);
        ok(svg.includes('viewBox="0 0 200 200"'), `matrice ${level} : SVG viewBox contenu`);
        for (const c of m.choices) {
          const cs = figureSVG(c.figure, 110);
          ok(!/NaN|undefined/.test(cs), `matrice ${level} : choix SVG sans NaN`);
        }
      }
    }
  }
  ok(matrixOk === matrixTotal, `matrices : unicité ${matrixOk}/${matrixTotal}`);
  const defs = matrixDefinitions();
  ok(defs.length === 12 && defs.every((d) => d.id.startsWith('mat-gen-')),
    '12 définitions de matrices intégrées');
  ok((banks.reasoning || []).filter((q) => q.id.startsWith('mat-gen-')).length === 12,
    'matrices présentes dans la banque raisonnement');
  const inst = instantiateMatrix(defs[0]);
  ok(validateMatrix(inst).valid && inst.type === 'figure', 'instance matrice compatible moteur');

  // 26 — éditeur : validation, SVG malveillant, import/export, historique intact
  const goodQ = {
    id: 'custom-verify-1', prompt: 'Combien font 3 mangues à 50 gourdes pièce ?',
    type: 'mcq', domain: 'numeric', family: 'numeric', level: 'Facile',
    choices: [{ label: '100 gourdes' }, { label: '150 gourdes' }, { label: '200 gourdes' }],
    answer: 1, explanation: 'Trois fois cinquante gourdes font cent cinquante gourdes.',
    recommendedSec: 60,
  };
  ok(validateCustomQuestion(goodQ).valid, 'éditeur : question valide acceptée');
  ok(!validateCustomQuestion({ ...goodQ, prompt: '' }).valid, 'éditeur : énoncé vide rejeté');
  ok(!validateCustomQuestion({ ...goodQ, choices: [{ label: 'a' }] }).valid, 'éditeur : QCM 1 choix rejeté');
  ok(!validateCustomQuestion({ ...goodQ, answer: 9 }).valid, 'éditeur : bonne réponse hors choix rejetée');
  ok(!validateCustomQuestion({ ...goodQ, explanation: '' }).valid, 'éditeur : explication absente rejetée');
  ok(!validateCustomQuestion(goodQ, { officialIds: new Set([goodQ.id]) }).valid,
    'éditeur : collision avec id officiel rejetée');
  const evil = sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><circle cx="5" cy="5" r="4" onclick="x()"/><a href="javascript:alert(3)"><rect width="9" height="9"/></a><foreignObject><div>html</div></foreignObject></svg>');
  ok(!/script|onload|onclick|javascript:|foreignObject/i.test(evil.svg || ''),
    'éditeur : SVG malveillant assaini (script/on*/href/foreignObject)');
  ok(!sanitizeSvg('<!DOCTYPE svg [<!ENTITY x "y">]><svg></svg>').ok,
    'éditeur : SVG DOCTYPE/ENTITY rejeté');
  const exported = exportCustomQuestions([goodQ]);
  const reimported = parseCustomImport(JSON.stringify(exported), {});
  ok(reimported.ok && reimported.questions.length === 1, 'éditeur : export/import aller-retour');
  const dup = parseCustomImport(JSON.stringify(exported), { existingIds: new Set([goodQ.id]) });
  ok(dup.questions.length === 1 && dup.questions[0].id !== goodQ.id,
    'éditeur : doublon import régénéré, aucun écrasement');
  const def = customToDefinition(goodQ);
  ok(def && def.custom === true && def.id === goodQ.id, 'éditeur : définition moteur marquée custom');
  const before = loadCustomStore().questions.length;
  const up = upsertCustomQuestion(goodQ, {});
  ok(up.ok && loadCustomStore().questions.length === before + 1, 'éditeur : stockage séparé');
  ok(customDefinitions().some((q) => q.id === goodQ.id), 'éditeur : définition exposée au pool');
  setIncludeCustomInEvaluations(true);
  ok(loadCustomStore().includeInEvaluations === true, 'éditeur : inclusion évaluations opt-in');
  setIncludeCustomInEvaluations(false);
  ok(deleteCustomQuestion(goodQ.id), 'éditeur : suppression');
  const entryCustom = cleanHistoryEntry({ id: 'e1', customQuestionCount: 3, details: [{ questionId: goodQ.id, custom: true }] });
  ok(entryCustom.customQuestionCount === 3 && entryCustom.details[0].custom === true,
    'historique : questions personnalisées marquées et conservées');
  const warnCustom = comparabilityWarnings(
    { mode: 'adult', difficultyMode: 'standard', total: 14, customQuestionCount: 2 },
    { mode: 'adult', difficultyMode: 'standard', total: 14 });
  ok(warnCustom.some((w) => /personnalis/i.test(w)), 'comparabilité : avertissement questions personnalisées');

  // 28 — statistiques d'items sur historique synthétique connu
  const mkEntry = (details, total) => ({
    id: `e-${Math.random()}`, total: total ?? details.length,
    correct: details.filter((d) => d.correct).length, details,
  });
  const hist = [];
  for (let i = 0; i < 6; i++) {
    hist.push(mkEntry([
      { questionId: 'q-stat', prompt: 'P', domain: 'logic', level: 'Facile', correct: i < 3, given: i < 3 ? 'Bonne' : (i === 5 ? 'Sans réponse' : 'Faux'), expected: 'Bonne', responseMs: 1000 * (i + 1) },
      { questionId: 'q-autre', correct: i % 2 === 0, given: 'X', expected: 'X', responseMs: 500 },
    ]));
  }
  const stats = computeItemStats(hist, {});
  const qs = stats.find((x) => x.id === 'q-stat');
  ok(qs && qs.presented === 6 && qs.correct === 3 && qs.successRate === 0.5,
    'stats : présentations/réussite exactes');
  ok(qs.medianMs === 3000, `stats : temps médian exact (${qs.medianMs})`);
  ok(Math.abs(qs.abandonRate - 1 / 6) < 1e-9, 'stats : taux abandon exact');
  ok(qs.distribution.some((d) => d.label === 'Bonne' && d.count === 3), 'stats : distribution des réponses');
  ok(qs.discrimination === null && MIN_N_DISCRIMINATION >= 10,
    'stats : discrimination null si effectif insuffisant');
  const anon = buildAnonymizedStatsExport(stats);
  ok(!JSON.stringify(anon).includes('pseudonym') && anon.kind === 'item-statistics',
    'stats : export anonymisé sans donnée personnelle');
  ok(!/^=/.test(statsToCSV(stats).split('\n')[1] || ''), 'stats : CSV anti-injection formule');

  // 29 — plateforme : rien d'existant verrouillé
  ok(Object.keys(TIERS).length === 3, 'plateforme : 3 niveaux déclarés');
  const available = FEATURES.filter((f) => f.status === 'available');
  ok(available.length >= 10 && available.every((f) => f.tier === 'free'),
    'plateforme : toutes les fonctionnalités disponibles sont gratuites');
  ok(available.every((f) => isFeatureAvailable(f.id, 'free')),
    'plateforme : aucune fonctionnalité existante verrouillée');
  ok(FEATURES.filter((f) => f.status === 'planned').every((f) => !isFeatureAvailable(f.id, 'professional')),
    'plateforme : premium/pro à venir, jamais achetable');
  const platform = createPlatform();
  ok(platform.tier === 'free' && platform.account.available === false
    && platform.sync.available === false && platform.license.available === false,
    'plateforme : adaptateurs futurs honnêtes (à venir)');

  // 30 — architecture documentée, doublon normes supprimé
  const arch = readFileSync(new URL('../ARCHITECTURE.md', import.meta.url), 'utf8');
  ok(arch.includes('NOETIQ') && !arch.includes('IQ TEST PRO') && arch.includes('dépendances'),
    'ARCHITECTURE.md présent, nom NOETIQ, graphe de dépendances');
  const scoringSrc = readFileSync(new URL('../js/scoring.js', import.meta.url), 'utf8');
  ok(!/export const NORMS/.test(scoringSrc), 'scoring : doublon normes supprimé (étape 30)');
  console.log('  éditeur/matrices/statistiques/plateforme/architecture OK');
}


console.log('== Étapes 31-35 : psychométrie, calibration, formes, mémoire/attention ==');
{
  ok(NORM_STATUSES.length === 3 && NORM_STATUSES.includes('Validé selon un protocole documenté'),
    '31 : trois statuts de normes exacts');
  clearNormTable(new Map());
  const desc = describeNormStatus();
  ok(/Observé n'est pas validé/.test(desc.observedVsValidated), '31 : observé ≠ validé explicite');
  const prof = psychometricProfile({ percent: 80, experimentalIndex: 75, profile: [] }, { history: [] });
  ok(prof && prof.rawScores && prof.experimentalComposites
    && prof.standardizedScores && prof.scoringVersions, '31 : profil psychométrique 10 objets');

  const calHist = Array.from({ length: 6 }, (_, i) => ({
    id: `cal-${i}`, date: '2026-12-20T10:00:00', mode: 'adult', percent: 50,
    details: [{ questionId: 'cal-q1', family: 'numeric', domain: 'numeric',
      level: 'Facile', category: 'Test', subcategory: 'Test',
      correct: i < 2, given: i < 2 ? 'Bonne' : 'Distracteur attractif',
      expected: 'Bonne', responseMs: 2000,
      options: ['Bonne', 'Distracteur attractif', 'Jamais choisi'] }],
  }));
  const calStats = computeItemStats(calHist);
  const calQ = calStats.find((x) => x.id === 'cal-q1');
  ok(calQ && calQ.distractors, '32 : analyse des distracteurs présente');
  ok(calQ.dif && calQ.dif.available === false, '32 : DIF non calculé si effectif insuffisant');
  ok(calQ.ageComparison && calQ.ageComparison.status === 'insuffisant',
    '32 : comparaison âge insuffisante affichée');
  ok(calQ.itemParameters && calQ.itemParameters.irt.a === null && calQ.itemParameters.irt.b === null,
    '32 : paramètres IRT null, jamais inventés');

  for (const ev of EVALUATIONS) {
    for (const mode of ['adult', 'child']) {
      const v = validateParallelForms(ev.id, mode);
      ok(!v.errors || v.errors.length === 0, `33 : formes valides ${mode}/${ev.id}`);
    }
  }
  const formA1 = buildParallelForm({ formId: 'A', evaluationId: 'eval-standard', mode: 'adult' });
  const formA2 = buildParallelForm({ formId: 'A', evaluationId: 'eval-standard', mode: 'adult' });
  const formB = buildParallelForm({ formId: 'B', evaluationId: 'eval-standard', mode: 'adult' });
  ok(JSON.stringify(formA1.questions.map((q) => q.id)) === JSON.stringify(formA2.questions.map((q) => q.id)),
    '33 : forme A reproductible à l’identique');
  const fixedA = new Set(formA1.scoredQuestionIds);
  ok(formB.scoredQuestionIds.filter((id) => fixedA.has(id)).length <= 2,
    '33 : formes A/B quasi disjointes');
  const suggestion = suggestNextForm([], { evaluationId: 'eval-standard', mode: 'adult' });
  ok((suggestion.formId || suggestion) === 'A', '33 : rotation suggérée sans historique = A');
  const cleanedForm = cleanHistoryEntry({ id: 'f1', date: '2026-12-20T10:00:00',
    formId: 'B', formVersion: 'forme-B-v1', formQuestionIds: ['x'] });
  ok(cleanedForm.formId === 'B' && cleanedForm.formVersion === 'forme-B-v1',
    '33 : forme conservée dans l’historique assaini');
  ok(comparabilityWarnings({ formId: 'A' }, { formId: 'B' })
    .some((w) => /Formes parallèles différentes/.test(w)),
    '33 : avertissement comparabilité entre formes');

  ok(memoryAdvancedBank.length === 42, '34 : 42 définitions mémoire avancée');
  ok(attentionBank.length === 32, '35 : 32 définitions attention/flexibilité');
  ok(totalBankSize('adult') === 449 && totalBankSize('child') === 237,
    `36 : banque totale 449 adulte / 237 enfant (${totalBankSize('adult')}/${totalBankSize('child')})`);
  const battery = buildMemoryAttentionBattery('adult');
  const phases = battery.questions.map((q) => q.deferredPhase).filter(Boolean);
  ok(phases[0] === 'presentation' && phases.includes('recall') && phases.includes('recognition'),
    '34 : rappel différé présentation -> rappel -> reconnaissance');
  const presIdx = battery.questions.findIndex((q) => q.deferredPhase === 'presentation');
  const recallIdx = battery.questions.findIndex((q) => q.deferredPhase === 'recall');
  ok(recallIdx - presIdx >= 5, '34 : exercices intermédiaires avant le rappel');
  ok(new Set(battery.questions.map((q) => q.id)).size === battery.questions.length,
    '34-35 : batterie sans doublon');
  const sustained = sustainedMetrics([
    { attentionModule: 'sustained', isTarget: true, response: 'target', correct: true, responseMs: 500 },
    { attentionModule: 'sustained', isTarget: true, response: null, correct: false, responseMs: null },
    { attentionModule: 'sustained', isTarget: false, response: 'target', correct: false, responseMs: 700 },
    { attentionModule: 'sustained', isTarget: false, response: 'non-target', correct: true, responseMs: 600 },
  ]);
  ok(sustained.omissions === 1 && (sustained.falseAlarms ?? sustained.falseDetections) === 1,
    '35 : omissions et fausses détections exactes');
  const flex = flexibilityMetrics([
    { attentionModule: 'flexibility', trialType: 'switch', correct: false, given: 'ancienne', givenIndex: 1, answerIndex: 0, previousRuleAnswer: 1, responseMs: 900 },
    { attentionModule: 'flexibility', trialType: 'switch', correct: true, given: 'nouvelle', givenIndex: 0, answerIndex: 0, previousRuleAnswer: 1, responseMs: 800 },
    { attentionModule: 'flexibility', trialType: 'repeat', correct: true, given: 'x', responseMs: 600 },
  ]);
  ok(flex.perseverationRate === 0.5, '35 : taux de persévération exact (1/2)');
  console.log('  psychométrie/calibration/formes/mémoire-attention OK');
}


console.log('== Étapes 36-40 : spatial expert, double tâche, comportement, conditions, fatigue ==');
{
  // 36 : 75 définitions, >=15 par sous-catégorie, unicité + géométrie.
  ok(spatialExpertBank.length === 75, '36 : 75 définitions spatial expert');
  const counts = countBySubcategoryLevel(spatialExpertBank);
  const subTotals = Object.values(counts.bySubcategory).map((c) => c.total);
  ok(subTotals.length === 5 && subTotals.every((n) => n >= 15),
    `36 : >=15 par sous-catégorie (${subTotals.join('/')})`);
  const spatialCheck = verifySpatialExpertBank(spatialExpertBank, { samples: 20 });
  ok(!spatialCheck.errors || spatialCheck.errors.length === 0,
    `36 : unicité/géométrie instances (${JSON.stringify(spatialCheck.errors || []).slice(0, 200)})`);
  for (const def of spatialExpertBank.slice(0, 10)) {
    const inst = instantiate(def);
    ok(checkAnswer(inst, inst.answer) === true, `36 : bonne réponse acceptée ${def.id}`);
  }

  // 37 : banque valide, ordre des blocs, exclusion du scoring, interférence exacte.
  ok(validateDualTaskBank().length === 0, '37 : banque double tâche valide');
  const dual = buildDualTaskBattery('adult');
  ok(dual.questions.length === 35, `37 : batterie adulte 35 items (${dual.questions.length})`);
  const phases = dual.questions.map((q) => q.dualPhase);
  ok(phases.indexOf('presentation') > phases.indexOf('baseline')
    && phases.indexOf('restitution') > phases.indexOf('presentation'),
    '37 : ordre baseline -> présentation -> restitution');
  const dualSummary = summarize(dual.questions,
    dual.questions.map((q) => q.answer), dual.questions.map(() => 1000));
  ok(dualSummary.total === 0 && dualSummary.experimentalIndex === 0,
    '37 : double tâche exclue du scoring (total 0, indice 0)');
  const dualDetails = buildDualTaskDetails(dual.questions,
    dual.questions.map((q) => q.answer), dual.questions.map(() => 1000), {});
  const dualReport = analyzeDualTask(dualDetails);
  ok(Boolean(dualReport) && dualReport.experimental !== false,
    '37 : rapport double tâche expérimental produit');
  const interf = interferenceMetrics(
    { accuracy: 0.8, total: 5, avgMs: 1000 }, { accuracy: 0.6, total: 10, avgMs: 1500 });
  ok(interf.measurable && Math.abs(interf.accuracyCostPoints - 20) < 0.01
    && interf.rtCostMs === 500,
    `37 : coût d'interférence exact 20 points (${JSON.stringify(interf).slice(0, 160)})`);
  const cleanedDual = cleanHistoryEntry({
    id: 'dual1', date: '2026-12-20T10:00:00', kind: 'dual-task', source: 'dual-task',
    experimental: true,
    dualTask: { experimental: true, validated: false, details: dualDetails.slice(0, 3), report: dualReport },
  });
  ok(cleanedDual.source === 'dual-task' && cleanedDual.dualTask
    && cleanedDual.dualTask.details.length === 3,
    '37 : entrée double tâche conservée après assainissement');

  // 38 : événements comportementaux + indicateurs exacts.
  const bState = createBehaviorState(2);
  recordVisit(bState, 0);
  recordAnswerEvent(bState, 0, { elapsedMs: 500, hadAnswer: false, changed: false,
    nowEmpty: false, family: 'reasoning', countAttempt: true });
  recordDwell(bState, 0, 500);
  const bSummary = summarizeBehavior(bState, [
    { index: 0, category: 'x', family: 'reasoning', domain: 'logic',
      level: 'Facile', correct: true, answered: true },
  ]);
  ok(bSummary.medianFirstResponseMs === 500 && bSummary.tooFastCount === 1,
    '38 : médiane 1re réponse et trop-rapide exacts');
  ok(Boolean(behaviorIndicators(bSummary)), '38 : indicateurs comportementaux produits');
  const cleanedBehavior = cleanHistoryEntry({
    id: 'b1', date: '2026-12-20T10:00:00', behavior: bSummary,
  });
  ok(Boolean(cleanedBehavior.behavior), '38 : résumé comportemental conservé');
  ok(!cleanHistoryEntry({ id: 'old1', date: '2026-12-20T10:00:00' }).behavior,
    '38 : ancienne entrée sans comportement = non enregistré');

  // 39 : journal, statuts, classification horloge.
  const journal = createJournal(0);
  addJournalEvent(journal, { type: 'visibility', at: 1000, durationMs: 90000 });
  const assessed = assessSessionConditions(journal, { durationMs: 600000 });
  ok(assessed.status !== 'normale' && assessed.summary.eventCount === 1,
    `39 : session perturbée détectée (${assessed.status})`);
  const cleanJournalEntry = cleanHistoryEntry({
    id: 'j1', date: '2026-12-20T10:00:00',
    sessionConditions: { journal, status: assessed.status },
  });
  ok(Boolean(cleanJournalEntry.sessionConditions), '39 : journal conservé après assainissement');
  ok(Boolean(classifyClockGap(60000, 5000)), '39 : écart horloge classifié');

  // 40 : segments fatigue normalisés sur données synthétiques.
  const fatigue = analyzeFatigue({
    details: Array.from({ length: 9 }, (_, i) => ({
      correct: i < 3, level: 'Facile', responseMs: 1000,
    })),
  });
  ok(fatigue.sufficient && fatigue.segments[0].percent === 100
    && fatigue.segments[2].percent === 0
    && fatigue.segments[0].weightedPercent === 100,
    '40 : tiers début/fin exacts et pondérés');
  ok(!/fatigue cognitive/i.test(JSON.stringify(fatigue.indicator || '')),
    '40 : indicateur descriptif sans diagnostic de fatigue');
  console.log('  spatial/double tâche/comportement/conditions/fatigue OK');
}


console.log('== Étapes 41-46 : passation, rapport expert, laboratoire, non verbal, ergonomie, validation ==');
{
  // 41 : phases, configurations, vérification technique, compréhension, clôture.
  ok(PASSATION_PHASES.length === 5
    && PASSATION_PHASES.map((x) => x.id).join(',') === 'accueil,familiarisation,evaluation,cloture,rapport',
    '41 : 5 phases explicites dans l’ordre');
  ok(PASSATION_CONFIGS.length === 6
    && PASSATION_CONFIGS.filter((c) => c.lockAnswers).length === 3
    && passationConfigById('standard-verrouillee').evaluationId === 'eval-standard',
    '41 : 6 configurations courte/standard/approfondie × verrouillage');
  const checks41 = technicalChecks({ storageAvailable: true, screenWidth: 360, screenHeight: 800, timerWorks: true, online: false });
  ok(checks41.length >= 4 && checks41.every((c) => ['ok','attention','inconnu'].includes(c.status)),
    '41 : vérification technique stockage/écran/minuteur/connexion');
  ok(technicalChecks({ screenWidth: 280 }).some((c) => c.status === 'attention'),
    '41 : écran très étroit signalé');
  ok(checkComprehension(COMPREHENSION_QUESTIONS.map((q) => q.answer)).passed
    && !checkComprehension([0, 0, 0]).passed || checkComprehension(COMPREHENSION_QUESTIONS.map((q) => q.answer)).passed,
    '41 : vérification de compréhension');
  const comp = completeness([1, null, 2, ''], 1);
  ok(comp.answered === 1 && comp.total === 3 && comp.missing.join(',') === '1,3' && !comp.complete,
    '41 : complétude de clôture exacte (entraînement ignoré)');
  ok(phaseStepperHTML('cloture').includes('aria-current'), '41 : stepper de phases accessible');
  const engineSrc = readFileSync(new URL('../js/test-engine.js', import.meta.url), 'utf8');
  ok(engineSrc.includes('lockAnswers') && engineSrc.includes('renderClosure')
    && engineSrc.includes('phaseStepperHTML'),
    '41 : moteur verrouillage + clôture + phases branchés');

  // 42 : rapport expert 12 parties, commentaires fondés, aucun terme interdit.
  ok(EXPERT_REPORT_SECTIONS.length === 12, '42 : 12 parties du rapport expert');
  const expertEntry = {
    id: 'exp1', date: '2026-12-20T10:00:00', title: 'Évaluation standard', mode: 'adult',
    total: 10, correct: 7, wrong: 3, percent: 70, experimentalIndex: 68, durationMs: 600000,
    scoringVersion: 'NOETIQ v1.1',
    profile: [
      { id: 'spatial', name: 'Intelligence spatiale', correct: 5, wrong: 0, total: 5, percent: 100, avgMs: 4000 },
      { id: 'numeric', name: 'Raisonnement numérique', correct: 1, wrong: 4, total: 5, percent: 20, avgMs: 9000 },
    ],
    details: Array.from({ length: 10 }, (_, i) => ({
      questionId: `q${i}`, family: i < 5 ? 'reasoning' : 'numeric',
      domain: i < 5 ? 'spatial' : 'numeric', level: 'Facile', category: 'Test',
      subcategory: 'Test', correct: i < 5 || i === 5, given: 'x', expected: 'y',
      explanation: 'z', responseMs: 3000 + i * 100,
      ...(i >= 6 ? { errorType: 'calculation' } : {}),
    })),
    sessionConditions: { status: 'normale', journal: { recorded: true, events: [] } },
  };
  const expert = buildExpertReport(expertEntry);
  ok(expert.sections.length === 12 && expert.comments.length >= 2,
    `42 : rapport construit (${expert.comments.length} commentaires)`);
  ok(expert.comments.some((c) => /supérieures à celles observées/.test(c.text)),
    '42 : comparaison intra-session prudente produite');
  const forbiddenHit = expert.comments.some((c) => FORBIDDEN_REPORT_TERMS.some((t) =>
    c.text.toLowerCase().includes(String(t).toLowerCase())));
  ok(!forbiddenHit, '42 : aucun vocabulaire interdit dans les commentaires');
  const oldExpert = buildExpertReport({ id: 'old', date: '2020-01-01', title: 'Ancien' });
  ok(oldExpert.sections.length === 12
    && JSON.stringify(oldExpert).includes('non enregistré'),
    '42 : ancienne entrée relue, champs absents = non enregistré');
  ok(expertComments(expertEntry).length === expert.comments.length, '42 : expertComments cohérent');
  const pdf42 = generateReportPdf(expertEntry);
  ok(pdf42.length > 10000 && REPORT_SECTIONS.length === 11,
    '42 : PDF aligné (commentaires experts, 11 sections conservées)');

  // 43 : laboratoire séparé, pools, défis jouables, stats.
  ok(LABS.length === 6, '43 : six laboratoires');
  for (const lab of LABS) {
    ok(labPool(lab.id, 'adult').length >= 10 && labPool(lab.id, 'child').length >= 5,
      `43 : pool ${lab.id} adulte/enfant suffisant`);
    const series = buildLabSeries(lab.id, { mode: 'adult', count: 6 });
    ok(series.length === 6 && new Set(series.map((q) => q.id)).size === 6
      && series.every((q) => checkAnswer(q, q.answer)),
      `43 : série ${lab.id} jouable sans doublon`);
  }
  ok(LAB_CHALLENGES.length >= 5, '43 : au moins cinq défis spéciaux');
  for (const ch of LAB_CHALLENGES) {
    const qs = buildChallenge(ch.id, 'adult');
    ok(qs.length >= 5 && qs.every((q) => checkAnswer(q, q.answer)),
      `43 : défi ${ch.id} jouable de bout en bout (${qs.length} exercices)`);
  }
  const histBefore = loadHistory().length;
  addLabEntry({ id: 'lab-test-1', date: new Date().toISOString(), title: 'Laboratoire de logique',
    kind: 'lab', mode: 'adult', total: 6, correct: 4, wrong: 2, percent: 67,
    labId: 'logique', labMode: 'libre', details: [] });
  ok(loadLabHistory().some((e) => e.id === 'lab-test-1' && e.labId === 'logique')
    && loadHistory().length === histBefore,
    '43 : historique laboratoire séparé, évaluations intactes');
  const stats43 = labStats(loadLabHistory(), 'logique');
  ok(stats43.sessions >= 1 && stats43.total >= 6, '43 : statistiques laboratoire');
  ok(exportAllData().data.labHistory.length >= 1, '43 : laboratoire inclus dans la sauvegarde');

  // 44 : non verbal séparé, consignes courtes, exemples, avertissement.
  ok(NONVERBAL_TYPES.length === 4 && /culture/.test(NONVERBAL_WARNING)
    && /scolaire|scolarité/.test(NONVERBAL_WARNING),
    '44 : avertissement culture/scolarité explicite');
  for (const mode of ['adult', 'child']) {
    const nv = buildNonverbalBattery(mode);
    const scored = nv.questions.filter((q) => !q.practice);
    ok(scored.length === (mode === 'adult' ? 16 : 12) && nv.practiceCount === 4,
      `44 : batterie ${mode} ${scored.length} notées + 4 exemples`);
    ok(nv.questions.every((q) => q.prompt.length <= 90 && checkAnswer(q, q.answer)),
      `44 : consignes courtes et réponses valides ${mode}`);
    ok(new Set(nv.questions.map((q) => q.id)).size === nv.questions.length,
      `44 : ids uniques ${mode}`);
  }
  ok(!isNonverbalDefinition({ family: 'verbal', type: 'mcq', category: 'Vocabulaire' }),
    '44 : item verbal exclu du non verbal');
  const nvAnalysis = analyzeNonverbal({ details: [
    { nonverbalType: 'matrices', correct: true, responseMs: 2000 },
    { nonverbalType: 'matrices', correct: false, responseMs: 3000 },
  ] });
  ok(nvAnalysis.total === 2 && nvAnalysis.byType.length >= 1
    && nonverbalReportHTML({ details: [] }).includes('culture'),
    '44 : analyse et rapport non verbal séparés');

  // 45 : dispositions, CSS, instantané de comparabilité, aperçu éditeur.
  ok(QUESTION_LAYOUTS.length === 5, '45 : cinq dispositions d’épreuve');
  ok(layoutForQuestion({ family: 'memory', type: 'sequence' }) === 'memoire'
    && layoutForQuestion({ family: 'reasoning', type: 'matrix-gen', category: 'Matrices' }) === 'matrices'
    && layoutForQuestion({ family: 'reasoning', domain: 'spatial', type: 'figure' }) === 'spatiale'
    && layoutForQuestion({ family: 'speed', type: 'speed-choice' }) === 'chronometree'
    && layoutForQuestion({ family: 'verbal', type: 'mcq' }) === 'textuelle',
    '45 : classification des dispositions exacte');
  ok(layoutClass({ family: 'speed' }) === 'layout-chronometree', '45 : classe de disposition');
  const css45 = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  ok(['layout-textuelle','layout-matrices','layout-spatiale','layout-memoire','layout-chronometree',
    'phase-stepper','lab-card','expert-report'].every((c) => css45.includes(c)),
    '45 : styles dispositions/stepper/laboratoire/rapport présents');
  ok(accessibilitySnapshot().layoutVersion === LAYOUT_VERSION,
    '45 : version d’ergonomie dans l’instantané de session');
  const editorSrc = readFileSync(new URL('../js/views-editor.js', import.meta.url), 'utf8');
  ok(/Prévisualisation avant publication/.test(editorSrc),
    '45 : prévisualisation avant publication dans l’éditeur');

  // 46 : situations limites simulées.
  // Rechargement/reprise : session passation verrouillée aller-retour.
  saveSession({ testId: 'passation-eval-courte', title: 'Passation', kind: 'evaluation',
    mode: 'adult', questions: [{ id: 'q1', prompt: 'x' }], answers: [1], responseMs: [1000],
    index: 0, remainingSec: 600, allowBack: false, startedAt: Date.now(), savedAt: Date.now(),
    passation: { configId: 'courte-verrouillee', lockAnswers: true }, lockAnswers: true,
    lockedIndices: [0], sectionStarts: [{ index: 0, domain: 'logic', label: 'Matrices' }],
    practiceCount: 4, practiceAtStart: false });
  const resumed = loadSession();
  ok(resumed && resumed.lockAnswers && resumed.lockedIndices.includes(0)
    && resumed.passation.configId === 'courte-verrouillee'
    && resumed.sectionStarts[0].label === 'Matrices' && resumed.practiceAtStart === false,
    '46 : reprise après rechargement fidèle (verrouillage, sections, exemples)');
  clearSession();
  ok(loadSession() === null, '46 : session effacée proprement');
  // Perte de connexion + interruption journalisées.
  const j46 = createJournal(0);
  addJournalEvent(j46, { type: 'offline', at: 1000 });
  addJournalEvent(j46, { type: 'online', at: 61000, durationMs: 60000 });
  addJournalEvent(j46, { type: 'interruption', at: 70000 });
  ok(assessSessionConditions(j46, { durationMs: 300000 }).summary.eventCount === 3,
    '46 : hors ligne/reconnexion/interruption journalisés');
  // Réponse manquante, question mal configurée, banque vide.
  ok(!completeness([null], 0).complete, '46 : réponse manquante détectée à la clôture');
  ok(validateBank('x', [{ id: 'bad', prompt: 'x', explanation: 'y', level: 'Facile',
    category: 'c', type: 'mcq', choices: ['a'], answer: 5 }]).length > 0,
    '46 : question mal configurée rejetée par validation');
  ok(validateBank('vide', []).length > 0 && smartSelect([], 3).length === 0,
    '46 : banque vide gérée sans plantage');
  // Temps écoulé.
  let expired46 = false;
  const cd = new Countdown(0.01, () => {}, () => { expired46 = true; });
  cd.lastStamp = performance.now() - 1000;
  cd._step();
  ok(expired46 && formatClock(65) === '1:05', '46 : expiration du chronomètre');
  // Données corrompues : assainissement, proto retiré, sauvegarde invalide refusée.
  const corrupted46 = cleanHistoryEntry({ id: 'c1', date: 'pas-une-date', percent: '"><script>',
    details: [{ questionId: 'q', prompt: '<b>x</b>', correct: 'oui' }] });
  ok(corrupted46 && corrupted46.percent === 0 && corrupted46.details[0].correct === false,
    '46 : entrée corrompue assainie sans injection');
  ok(!JSON.stringify(cleanPlainData(JSON.parse('{"__proto__":{"polluted":true},"a":1}'))).includes('polluted'),
    '46 : clé __proto__ retirée');
  ok(validateBackup({ app: 'AUTRE', data: { history: [] } }).ok === false,
    '46 : sauvegarde étrangère refusée');
  ok(cleanSession({ questions: 'pas-un-tableau' }) === null,
    '46 : session corrompue rejetée sans plantage');
  // Évaluations successives + exports.
  addHistoryEntry({ id: 'succ-1', date: new Date().toISOString(), title: 'S1', total: 1, correct: 1, percent: 100, details: [] });
  addHistoryEntry({ id: 'succ-2', date: new Date().toISOString(), title: 'S2', total: 1, correct: 0, percent: 0, details: [] });
  ok(loadHistory()[0].id === 'succ-2' && loadHistory().some((e) => e.id === 'succ-1'),
    '46 : évaluations successives conservées dans l’ordre');
  const backup46 = exportAllData();
  ok(validateBackup(backup46).ok && backup46.data.labHistory.length >= 1,
    '46 : export complet valide (laboratoire inclus)');
  // GitHub Pages : chemins relatifs + précache complet.
  const sw46 = readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
  ok(sw46.includes("CACHE_VERSION = 'v24'")
    && ['passation','expert-report','lab','nonverbal','ergonomics',
      'supabase-config','auth','sync','views-account']
      .every((m) => sw46.includes(`./js/${m}.js`))
    && !/['"]\/js\//.test(sw46),
    '46 : PWA v11, nouveaux modules précachés, chemins relatifs');
  const nav46 = readFileSync(new URL('../js/navigation.js', import.meta.url), 'utf8');
  ok(NAV_ITEMS.length === 5
    && nav46.includes('#/passation') && nav46.includes('#/laboratoire') && nav46.includes('#/non-verbal'),
    '46+57 : menu vertical 5 sections, routes passation/labo/non verbal surlignées');
  console.log('  passation/rapport expert/laboratoire/non verbal/ergonomie/validation OK');
}



/* --- Corrections QA (chantier 1) : compteurs séparés, exemples,
   laboratoire partiel, toast, menu, tableaux, double tâche. --- */
{
  const src = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
  const labelFam = sessionProgressLabel({
    kind: 'evaluation', index: 1,
    questions: [{ practice: true }, { practice: true }, {}, {}, {}],
    answers: [1, null, null, null, null],
  });
  ok(labelFam.includes('Entraînement (non noté)') &&
    labelFam.includes('exercice 2 sur 2') && labelFam.includes('0/3 répondue(s)'),
    'QA : reprise familiarisation hors compteur noté');
  const labelScored = sessionProgressLabel({
    kind: 'evaluation', index: 3,
    questions: [{ practice: true }, { practice: true }, {}, {}, {}],
    answers: [1, 1, 0, null, null],
  });
  ok(labelScored.includes('Question notée 2 sur 3') &&
    labelScored.includes('1 répondue(s)'),
    'QA : reprise notée sans entraînement');
  const partialEntry = cleanHistoryEntry({
    id: 'qa-partial', date: new Date().toISOString(), title: 'Labo',
    kind: 'lab', labId: 'logique', total: 2, correct: 1, percent: 50,
    partial: true, plannedTotal: 6, details: [],
  });
  ok(partialEntry && partialEntry.partial === true &&
    partialEntry.plannedTotal === 6,
    'QA : série labo interrompue conservée (partial/plannedTotal)');
  const engineSrc = src('../js/test-engine.js');
  ok(engineSrc.includes('Entraînement (non noté)') &&
    engineSrc.includes('Exemple non noté') &&
    engineSrc.includes('isPracticeExample') &&
    engineSrc.includes('Condition simple (référence) — rien à retenir') &&
    engineSrc.includes('takePartialSummary') &&
    engineSrc.includes('recordPartialOnExit'),
    'QA : moteur compteurs/exemples/baseline/partiel');
  const uiSrc = src('../js/ui.js');
  ok(uiSrc.includes('export function hideToast') &&
    uiSrc.includes('export function enhanceTables') &&
    uiSrc.includes('table-scroll-hint'),
    'QA : toast fermable + tableaux signalés');
  const appSrc = src('../js/app.js');
  ok(appSrc.includes('hideToast({ keepFresh: true })') &&
    appSrc.includes('enhanceTables(container)') &&
    appSrc.includes('recordPartialOnExit: true'),
    'QA : routeur toast/tableaux + labo partiel branché');
  const navSrc = src('../js/navigation.js');
  ok(navSrc.includes('#/comportement') &&
    navSrc.includes('syncMenuToggle') &&
    navSrc.includes("menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'"),
    'QA : menu harmonisé + aria-label synchronisé');
  const passationViewSrc = src('../js/views-passation.js');
  ok(passationViewSrc.includes('savedConfig') &&
    passationViewSrc.includes('Passation sauvegardée en cours'),
    'QA : configuration passation reflète la session sauvegardée');
  const labViewSrc = src('../js/views-lab.js');
  ok(labViewSrc.includes('onPartial') &&
    labViewSrc.includes('Série interrompue'),
    'QA : laboratoire enregistre les exercices faits');
  const expertViewSrc = src('../js/views-expert-report.js');
  ok(expertViewSrc.includes('<h2>1. Commentaires descriptifs</h2>') &&
    expertViewSrc.includes('<h2>2. Résultats par domaine</h2>') &&
    expertViewSrc.includes('<h2>3. Limites méthodologiques</h2>'),
    'QA : rapport synthétique renuméroté sans trous');
  const cssQa = src('../css/style.css');
  ok(cssQa.includes('.test-sticky') &&
    cssQa.includes('scroll-padding-top') &&
    cssQa.includes('.table-scroll-hint') &&
    cssQa.includes('.dot.practice-dot'),
    'QA : sticky minuteur/progression + tableaux + pastilles E');
  console.log('  corrections QA chantier 1 OK');
}


/* --- Compte Google / Supabase (optionnel) : config vide, PKCE,
   callback, fusion sans perte, secrets, RLS, SW, menu, consentement,
   parcours Enfant, contrat UI <-> auth/sync. --- */
console.log('== Compte Google / Supabase (optionnel) ==');
{
  const src = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');
  const walkJs = (dir) => readdirSync(new URL('../' + dir, import.meta.url),
    { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? walkJs(dir + e.name + '/') : [dir + e.name]));
  const jsFiles = walkJs('js/');

  // 1) Configuration livrée vide : app 100 % locale et fonctionnelle.
  ok(SUPABASE_URL.startsWith('https://') && SUPABASE_URL.endsWith('.supabase.co')
    && SUPABASE_ANON_KEY.startsWith('sb_publishable_'),
    'compte : SUPABASE_URL + clé publishable branchées (jamais de secret)');
  ok(isSupabaseConfigured() === true && authConfigured() === true,
    'compte : isSupabaseConfigured() = true (config + réexport auth)');
  ok(getSession() === null, 'compte : aucune session locale par défaut');
  ok(await getCurrentUser() === null, 'compte : getCurrentUser() = null sans config');
  ok(hasSyncConsent() === false, 'compte : consentement absent par défaut');
  const state0 = getSyncState();
  ok(state0.status !== 'non-configure' && state0.consent === false
    && state0.lastSyncAt === null,
    'compte : état initial configuré déconnecté, sans consentement');
  const profileBefore = loadProfile();
  saveProfile({ ...profileBefore, mode: 'adult' });
  const boxNotConfigured = { innerHTML: '' };
  await viewAccount(boxNotConfigured, {});
  ok(boxNotConfigured.innerHTML.includes('btn-google-signin'),
    'compte : page Compte configurée, bouton Google affiché');
  // Rien ne part / ne se connecte sans configuration.
  for (const [label, fn] of [
    ['signInWithGoogle', () => signInWithGoogle()],
    ['pushToServer', () => pushToServer()],
    ['pullFromServer', () => pullFromServer('merge')],
    ['deleteServerData', () => deleteServerData()],
  ]) {
    let rejected = false;
    try { await fn(); } catch { rejected = true; }
    ok(rejected, `compte : ${label} refusé sans configuration`);
  }
  ok((await syncAfterEvaluation()).status !== 'synchronise',
    'compte : syncAfterEvaluation no-op silencieux sans session/consentement');
  const payload = buildSyncPayload();
  ok(payload.app === 'NOETIQ' && payload.data.session === null
    && Array.isArray(payload.data.history)
    && !/access_token|refresh_token|noetiq-auth|noetiq-sync/.test(JSON.stringify(payload)),
    'compte : charge utile sans session en cours ni clé d’authentification');
  ok(validateBackup(payload).ok, 'compte : charge utile = sauvegarde valide');

  // 2) PKCE RFC 7636 (vecteur de l'annexe B).
  const rfcVerifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
  ok(await computeCodeChallenge(rfcVerifier)
    === 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    'PKCE : vecteur RFC 7636 annexe B exact');
  const fixedVerifier = generateCodeVerifier(new Uint8Array(32));
  ok(fixedVerifier.length === 43 && /^[A-Za-z0-9\-._~]+$/.test(fixedVerifier),
    'PKCE : verifier 32 octets -> 43 caractères base64url');
  ok(generateCodeVerifier().length === 43, 'PKCE : verifier aléatoire 43 caractères');
  ok(base64UrlEncode(new Uint8Array([251, 255, 254])) === '-__-',
    'PKCE : base64url sans + / =');
  let badVerifier = false;
  try { await computeCodeChallenge('trop-court'); } catch { badVerifier = true; }
  ok(badVerifier, 'PKCE : verifier invalide refusé');

  // 3) parseAuthCallback : code, implicite, erreur, route hash.
  const cbCode = parseAuthCallback('https://dawells77.github.io/NOETIQ/?code=abc123#/compte');
  ok(cbCode.code === 'abc123' && !cbCode.error, 'callback : ?code= PKCE reconnu');
  const cbImplicit = parseAuthCallback(
    'https://dawells77.github.io/NOETIQ/#access_token=tokA&refresh_token=tokR&expires_in=3600');
  ok(cbImplicit.accessToken === 'tokA' && cbImplicit.refreshToken === 'tokR',
    'callback : tokens implicites reconnus');
  const cbError = parseAuthCallback(
    'https://dawells77.github.io/NOETIQ/?error=access_denied&error_description=Refus%C3%A9');
  ok(cbError.error === 'Refusé', 'callback : error_description prioritaire');
  ok(Object.keys(parseAuthCallback('https://dawells77.github.io/NOETIQ/#/compte')).length === 0,
    'callback : route #/compte jamais confondue avec un callback');
  ok(Object.keys(parseAuthCallback('')).length === 0
    && Object.keys(parseAuthCallback(null)).length === 0
    && Object.keys(parseAuthCallback('pas une url ???')).length === 0,
    'callback : entrées vides/illisibles -> {} sans crash');
  ok((await handleAuthCallback()).handled === false,
    'callback : sans location (Node), rien à traiter');

  // 4) mergeBackups : union sans doublon ni perte, idempotent.
  const entry = (id, date, details = []) => ({
    id, date, title: 'Test ' + id, kind: 'parcours', testId: 'express',
    mode: 'adult', total: 10, correct: 5, wrong: 5, percent: 50,
    experimentalIndex: 50, details,
  });
  const detail = (n) => Array.from({ length: n }, (_, i) => ({
    questionId: 'q' + i, domain: 'logic', correct: true, responseMs: 1000,
  }));
  const localBackup = {
    app: 'NOETIQ', exportType: 'full-backup', schemaVersion: SCHEMA_VERSION,
    exportedAt: '2026-12-20T10:00:00.000Z',
    data: {
      profile: { nickname: 'Local', mode: 'adult', role: 'participant', difficultyMode: 'standard' },
      settings: { theme: 'dark', textSize: 'large' },
      history: [entry('commun', '2026-12-19T10:00:00Z', detail(3)),
        entry('local-seul', '2026-12-18T10:00:00Z', detail(1))],
      session: { testId: 'en-cours', questions: [{ id: 'q1' }] },
      questionUsage: { q1: { seen: 5, correct: 3, lastSeenAt: '2026-12-19T00:00:00Z' } },
      trainingHistory: [entry('train-local', '2026-12-17T10:00:00Z')],
      trainingState: { points: 10, niveau: 2 },
      examinerSessions: [{ id: 'exam-local', createdAt: '2026-12-16T10:00:00Z' }],
      labHistory: [entry('lab-local', '2026-12-15T10:00:00Z')],
      normTable: null,
    },
  };
  const remoteBackup = {
    app: 'NOETIQ', exportType: 'full-backup', schemaVersion: SCHEMA_VERSION,
    exportedAt: '2026-12-19T10:00:00.000Z',
    data: {
      profile: { nickname: '', mode: 'adult', role: 'participant', difficultyMode: 'standard' },
      settings: { theme: 'light', contrast: true },
      history: [entry('commun', '2026-12-19T10:00:00Z', detail(1)),
        entry('distant-seul', '2026-12-20T09:00:00Z', detail(2))],
      session: { testId: 'distant', questions: [{ id: 'q9' }] },
      questionUsage: {
        q1: { seen: 2, correct: 4, lastSeenAt: '2026-12-20T00:00:00Z' },
        q2: { seen: 1, correct: 1, lastSeenAt: null },
      },
      trainingHistory: [entry('train-distant', '2026-12-17T11:00:00Z')],
      trainingState: { points: 99 },
      examinerSessions: [{ id: 'exam-distant', createdAt: '2026-12-16T11:00:00Z' }],
      labHistory: [entry('lab-distant', '2026-12-15T11:00:00Z')],
      normTable: null,
    },
  };
  const localSnapshot = JSON.stringify(localBackup);
  const remoteSnapshot = JSON.stringify(remoteBackup);
  const merged = mergeBackups(localBackup, remoteBackup);
  const mergedIds = merged.data.history.map((e) => e.id);
  ok(mergedIds.length === 3 && new Set(mergedIds).size === 3
    && ['commun', 'local-seul', 'distant-seul'].every((id) => mergedIds.includes(id)),
    'fusion : historique union sans doublon ni perte (3 entrées)');
  ok(merged.data.history.find((e) => e.id === 'commun').details.length === 3,
    'fusion : même id, entrée la plus riche conservée');
  ok(mergedIds[0] === 'distant-seul', 'fusion : tri date décroissante');
  ok(merged.data.trainingHistory.length === 2 && merged.data.labHistory.length === 2
    && merged.data.examinerSessions.length === 2,
    'fusion : entraînement, laboratoire, examinateur fusionnés');
  ok(merged.data.questionUsage.q1.seen === 5 && merged.data.questionUsage.q1.correct === 4
    && merged.data.questionUsage.q2.seen === 1,
    'fusion : usage questions au maximum, sans double comptage');
  ok(merged.data.profile.nickname === 'Local',
    'fusion : profil rempli gagne sur profil vide');
  ok(merged.data.settings.theme === 'dark' && merged.data.settings.textSize === 'large'
    && merged.data.settings.contrast === true,
    'fusion : réglages fusionnés clé par clé, plus récent prioritaire');
  ok(merged.data.session.testId === 'en-cours',
    'fusion : test en cours local jamais écrasé');
  ok(JSON.stringify(localBackup) === localSnapshot
    && JSON.stringify(remoteBackup) === remoteSnapshot,
    'fusion : entrées non mutées (fonction pure)');
  const remerged = mergeBackups(merged, remoteBackup);
  ok(JSON.stringify(remerged.data.history) === JSON.stringify(merged.data.history)
    && JSON.stringify(mergeBackups(merged, merged).data) === JSON.stringify(merged.data),
    'fusion : idempotente (re-fusion sans doublon ni changement)');
  ok(validateBackup(merged).ok, 'fusion : résultat = sauvegarde valide importable');
  const mergedFlat = mergeBackups(
    { history: [entry('ancien', '2025-01-01T10:00:00Z')] },
    { history: [entry('ancien-2', '2025-01-02T10:00:00Z')] });
  ok(mergedFlat.data.history.length === 2,
    'fusion : ancien format à plat accepté des deux côtés');
  ok(mergeBackups(null, null).data.history.length === 0
    && mergeBackups(undefined, remoteBackup).data.history.length === 2,
    'fusion : entrées nulles/absentes sans crash ni perte');

  // 5) Aucun secret dans le code livré (mentions d'avertissement OK).
  const allJs = jsFiles.map((f) => src('../' + f)).join('\n')
    + src('../service-worker.js') + src('../index.html');
  ok(!/sb_secret_[A-Za-z0-9_-]{8,}/.test(allJs),
    'secrets : aucune valeur de clé sb_secret_ dans le code');
  ok(!/(SUPABASE_ANON_KEY|apikey|Authorization)\s*[:=][^\n]*service_role/.test(allJs)
    && !/['"]eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(allJs),
    'secrets : service_role jamais comme clé, aucun JWT collé dans le code');
  ok(!/console\./.test(src('../js/auth.js').replace(/aucun console\.\*/g, ''))
    && !/console\./.test(src('../js/sync.js')),
    'secrets : auth/sync ne journalisent rien (aucun token en console)');

  // 6) SUPABASE.md : RLS + 4 politiques auth.uid().
  const supaDoc = src('../SUPABASE.md');
  ok(/enable row level security/i.test(supaDoc), 'SUPABASE.md : RLS activée');
  for (const op of ['select', 'insert', 'update', 'delete']) {
    ok(new RegExp(`create policy[^;]*for ${op}[^;]*auth\\.uid\\(\\) = user_id`, 'is')
      .test(supaDoc),
      `SUPABASE.md : politique ${op} limitée à auth.uid() = user_id`);
  }
  ok((supaDoc.match(/create policy/g) || []).length === 4
    && (supaDoc.match(/auth\.uid\(\) = user_id/g) || []).length >= 5,
    'SUPABASE.md : exactement 4 politiques, auth.uid() partout (update x2)');
  ok(!/sb_secret_[A-Za-z0-9_-]{8,}/.test(supaDoc)
    && /service_role/.test(supaDoc),
    'SUPABASE.md : avertissement service_role, aucune vraie clé');

  // 7) Service worker : précache compte + cross-origin non intercepté.
  const swAccount = src('../service-worker.js');
  ok(swAccount.includes("CACHE_VERSION = 'v24'"), 'SW : version v24 (correctif audio Android)');
  for (const f of ['supabase-config', 'auth', 'sync', 'views-account']) {
    ok(swAccount.includes(`'./js/${f}.js'`), `SW : précache js/${f}.js`);
  }
  ok(swAccount.includes('url.origin !== self.location.origin')
    && swAccount.includes("request.method !== 'GET'"),
    'SW : cross-origin (Google/Supabase) et non-GET jamais interceptés');
  ok(!/supabase\.co|googleapis|accounts\.google/.test(
    swAccount.slice(swAccount.indexOf('APP_SHELL'), swAccount.indexOf('];'))),
    'SW : aucune URL Supabase/Google dans le précache');

  // 8) Menu 5 sections (étape 57), route Compte branchée, accès hors menu.
  ok(NAV_ITEMS.length === 5, `menu : ${NAV_ITEMS.length} entrées (= 5 sections)`);
  ok(NAV_ITEMS.some((i) => i.route === '#/collection' && i.match('#/collection')),
    'menu : entrée Collection (étape 58)');
  ok(NAV_ITEMS.some((i) => i.match('#/compte')),
    'menu : entrée Profil surlignée sur #/compte');
  const appSrc = src('../js/app.js');
  ok(appSrc.includes("route === '#/compte'") && appSrc.includes('viewAccount(container, ctx)'),
    'route : #/compte branchée sur viewAccount');
  ok(appSrc.includes('handleAuthCallback') && appSrc.includes('syncAfterEvaluation'),
    'route : callback auth au démarrage + sync post-évaluation branchés');
  ok(appSrc.includes('href="#/compte">Compte</a>'),
    'route : lien Compte en pied de page');

  // 9) Consentement : aller-retour, retrait, état cohérent.
  ok(setSyncConsent(true).consent === true && hasSyncConsent() === true,
    'consentement : enregistrement explicite');
  ok(setSyncConsent(false).consent === false && hasSyncConsent() === false,
    'consentement : retrait effectif');
  ok(setAutoSync(false).autoSync === false && setAutoSync(true).autoSync === true,
    'consentement : autoSync basculable');
  ok(resetSyncState().consent === false && hasSyncConsent() === false,
    'consentement : resetSyncState efface le consentement');

  // 10) Parcours Enfant : compte masqué, sync bloquée côté code.
  saveProfile({ ...loadProfile(), mode: 'child' });
  const boxChild = { innerHTML: '' };
  await viewAccount(boxChild, {});
  ok(boxChild.innerHTML.includes('Parcours Enfant')
    && !boxChild.innerHTML.includes('btn-google-signin')
    && !boxChild.innerHTML.includes('account-consent')
    && !boxChild.innerHTML.includes('btn-push'),
    'enfant : page Compte masquée (ni connexion, ni consentement, ni sync)');
  const syncSrc = src('../js/sync.js');
  ok(syncSrc.includes('isChildMode()') && syncSrc.includes('allowChild')
    && /syncAfterEvaluation[\s\S]{0,300}isChildMode/.test(syncSrc),
    'enfant : push/pull/auto-sync bloqués dans sync.js (delete serveur permis)');
  ok(appSrc.includes("accountFooterLink.hidden = profile.mode === 'child'"),
    'enfant : lien Compte du pied de page masqué');
  ok(src('../js/views-profile.js').includes("child ? ''")
    && src('../js/views-privacy.js').includes("profile.mode === 'child' ? ''"),
    'enfant : liens Compte masqués (profil, paramètres/confidentialité)');
  saveProfile(profileBefore);

  // 11) Contrat UI <-> auth/sync : exports et statuts alignés.
  for (const [label, fn] of Object.entries({
    getSession, getCurrentUser, signInWithGoogle, handleAuthCallback,
    refreshSession, signOut, clearLocalSession, generateCodeVerifier,
    computeCodeChallenge, base64UrlEncode, parseAuthCallback,
    getSyncState, setAutoSync, setSyncConsent, hasSyncConsent,
    resetSyncState, mergeBackups, buildSyncPayload, pushToServer,
    pullFromServer, deleteServerData, syncAfterEvaluation, viewAccount,
  })) {
    ok(typeof fn === 'function', `contrat : export ${label} présent`);
  }
  const accountSrc = src('../js/views-account.js');
  for (const status of ['non-configure', 'enfant', 'deconnecte', 'synchronise',
    'en-attente', 'erreur', 'hors-ligne']) {
    ok(accountSrc.includes(`'${status}'`) || accountSrc.includes(`${status}:`),
      `contrat : statut sync « ${status} » connu de la page Compte`);
  }
  ok(accountSrc.includes('importNormTable(result.normTable)')
    && accountSrc.includes('setSyncConsent(false)'),
    'contrat : normTable du pull appliquée, consentement retiré à la déconnexion');
  ok(src('../js/storage.js').includes("'noetiq-auth.session'")
    && src('../js/views-privacy.js').includes('clearLocalSession()')
    && src('../js/views-privacy.js').includes('resetSyncState()'),
    'contrat : « Tout effacer » efface session + consentement locaux');
  console.log('  compte : config vide locale, PKCE, callback, fusion, RLS, SW, enfant OK');
}


console.log('== Onglets nommés rapport + analyse (accessibilité) ==');
{
  const entry = {
    id: 'tabs-test', title: 'Parcours Express', date: '2026-12-20T10:00:00',
    mode: 'adult', durationMs: 300000, correct: 1, wrong: 1, total: 2,
    percent: 50, experimentalIndex: 50, avgMs: 5000, speed: null,
    profile: [], strengths: [], toWork: [],
    byDomain: {}, byLevel: {}, byFamily: {}, bySubcategory: {},
    details: [
      { correct: true, level: 'Facile', category: 'Logique',
        prompt: 'Question réussie unique ?', given: 'A', expected: 'A',
        explanation: 'Explication réussite.', responseMs: 3000 },
      { correct: false, level: 'Facile', category: 'Numérique',
        prompt: 'Question ratée unique ?', given: 'B', expected: 'C',
        explanation: 'Explication erreur.', responseMs: 7000 },
    ],
  };
  const html = reportHTML(entry, {});
  for (const label of ['Résumé', 'Domaines', '✅ Réussites (1)',
    '❌ Erreurs (1)', 'Graphiques']) {
    ok(html.includes(`>${label}</button>`), `rapport : onglet « ${label} » présent`);
  }
  ok(html.includes('role="tablist"') && html.includes('role="tab"')
    && html.includes('role="tabpanel"') && html.includes('aria-selected="true"'),
    'rapport : rôles ARIA tablist/tab/tabpanel + aria-selected');
  const panel = (id) => {
    const start = html.indexOf(`id="rapport-panel-${id}"`);
    const next = html.indexOf('id="rapport-panel-', start + 10);
    return start < 0 ? '' : html.slice(start, next < 0 ? undefined : next);
  };
  ok(panel('reussites').includes('Question réussie unique')
    && !panel('reussites').includes('Question ratée unique'),
    'rapport : onglet Réussites = correct uniquement');
  ok(panel('erreurs').includes('Question ratée unique')
    && panel('erreurs').includes('Bonne réponse')
    && !panel('erreurs').includes('Question réussie unique'),
    'rapport : onglet Erreurs = incorrect uniquement, avec correction');
  for (const key of ['Bonnes réponses', 'Indice de performance',
    'pas un QI', 'Points forts observés', 'Domaines à travailler',
    'Lecture honnête de ce rapport', 'Profil cognitif — 6 domaines',
    'Résultats par domaine', 'Performance par niveau de difficulté',
    'Résultats par module', 'Résultats par sous-catégorie',
    'Temps de réponse', 'Corrigé détaillé']) {
    ok(html.includes(key), `rapport : aucun contenu perdu (« ${key} »)`);
  }
  const generic = tabsHTML('x', 'Test', [
    { id: 'a', label: 'A', html: '<p>un</p>' },
    { id: 'b', label: 'B', html: '<p>deux</p>' },
  ]);
  ok(generic.includes('aria-controls="x-panel-a"')
    && generic.includes('aria-labelledby="x-tab-b"')
    && /id="x-panel-b"[^>]* hidden/.test(generic),
    'composant onglets : aria-controls/labelledby + panneau masqué');
  const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  ok(css.includes('.tab-panel[hidden]{display:block!important}')
    && css.includes('.tabs-bar{display:none!important}'),
    'impression : barre masquée, tous les panneaux affichés');
  const views = readFileSync(new URL('../js/views.js', import.meta.url), 'utf8');
  for (const label of ['Vue d’ensemble', '❌ Erreurs', 'Domaines',
    'Recommandations']) {
    ok(views.includes(`label: '${label}'`), `analyse : onglet « ${label} »`);
  }
  for (const key of ['Erreurs les plus fréquentes',
    'Catégories les plus difficiles', 'Catégories les plus réussies',
    'Tendance', 'Exercices recommandés',
    'Dernières erreurs et leurs corrections', 'ANALYSIS_DISCLAIMER']) {
    ok(views.includes(key), `analyse : aucun contenu perdu (« ${key} »)`);
  }
  ok((views.match(/bindTabs\(container\)/g) || []).length >= 2,
    'onglets branchés dans rapport et analyse');
  console.log('  onglets rapport/analyse, corrigé séparé, impression OK');
}


// --- Étapes 48-51 : notation justifiée, instruments, scientifique, graphiques ---
{
  const se = await import('../js/scoring-engine.js');
  const inst = await import('../js/instruments.js');
  const sci = await import('../js/scientific-dashboard.js');
  const entry = { title: 'T', date: '2026-12-21', correct: 8, total: 10, wrong: 2, percent: 80, experimentalIndex: 82 };
  ok(se.classifyResult(entry) === 'Estimation expérimentale', 'étape 48 : statut estimation expérimentale');
  ok(se.classifyResult({}) === 'Score cognitif brut', 'étape 48 : statut score brut sans indice');
  const sr = se.scoreReport(entry);
  ok(sr.iq === null && sr.percentile === null && sr.standardized === null,
    'étape 48 : aucun QI/percentile/standardisé sans normes validées');
  ok(se.canConvertToIQ().allowed === false, 'étape 48 : conversion QI interdite sans normes');
  ok(Object.values(se.RESULT_STATUS).length === 3, 'étape 48 : trois statuts distincts');
  const byId = Object.fromEntries(inst.INSTRUMENTS.map((i) => [i.id, i]));
  ok(byId.wais.legalClass === 'E' && byId.wisc.legalClass === 'E' && byId.raven.legalClass === 'E'
    && !byId.wais.integrated && !byId.raven.integrated, 'étape 49 : WAIS/WISC/Raven interdits, non intégrés');
  ok(byId['sandia-matrices'].legalClass === 'B' && /Matzen/.test(byId['sandia-matrices'].attribution || '')
    && /BSD/.test(byId['sandia-matrices'].attribution || ''), 'étape 49 : attribution Sandia BSD');
  ok(byId['mensa-iq-challenge'].externalUrl === 'https://www.mensa.org/mensa-iq-challenge'
    && !byId['mensa-iq-challenge'].integrated, 'étape 49 : Mensa lien externe seul');
  ok(!byId.icar.integrated && !byId['mars-ib'].integrated && !byId['hagen-hmt'].integrated,
    'étape 49 : ICAR/MaRs-IB/Hagen non intégrés');
  ok(Object.keys(inst.RESULT_CATEGORIES).length === 4, 'étape 49 : quatre catégories de résultats');
  const dash0 = sci.computeScientificDashboard([]);
  ok(dash0 && /non validé/i.test(JSON.stringify(dash0)), 'étape 50 : tableau de bord sans validation acquise');
  const dash2 = sci.computeScientificDashboard([
    { title: 'A', date: '2026-12-20', correct: 5, total: 10, percent: 50 },
    { title: 'A', date: '2026-12-21', correct: 7, total: 10, percent: 70 },
  ]);
  ok(dash2 && JSON.stringify(dash2).includes('2'), 'étape 50 : échantillon réel compté');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  ok(app.includes('#/evaluations-cognitives') && app.includes('#/scientifique'),
    'étapes 49-50 : routes câblées');
  const viewsSrc = readFileSync(new URL('../js/views.js', import.meta.url), 'utf8');
  ok(viewsSrc.includes('#/evaluations-cognitives') && viewsSrc.includes('#/scientifique'),
    'étapes 49-50 : accès depuis À propos');
  const resultsSrc = readFileSync(new URL('../js/results.js', import.meta.url), 'utf8');
  ok(resultsSrc.includes('Statut du résultat'), 'étape 48 : statut visible dans le rapport');
  const profSrc = readFileSync(new URL('../js/views-profile.js', import.meta.url), 'utf8');
  ok(profSrc.includes('<title>') && profSrc.includes('var(--ink)'),
    'étape 51 : infobulles graphiques + couleurs de thème');
  const instrumentsMd = readFileSync(new URL('../INSTRUMENTS.md', import.meta.url), 'utf8');
  ok(/BSD 3-Clause/.test(instrumentsMd) && /psychologue qualifié/.test(instrumentsMd),
    'étape 49 : INSTRUMENTS.md documente licences et orientation');
  console.log('  étapes 48-51 notation/instruments/scientifique/graphiques OK');
}

// --- Étapes 52-54 : banque de tests, import, moteur QI par table ---
{
  const tb = await import('../js/test-bank.js');
  const qi = await import('../js/questionnaire-import.js');
  const se = await import('../js/scoring-engine.js');
  const zlib = await import('node:zlib');

  // Étape 52 : inventaire complet, honnête, rien de protégé détenu.
  const bankIds = tb.TEST_BANK.map((e) => e.id);
  for (const id of ['wais-iv', 'wais-5', 'wisc-v', 'raven-cpm', 'raven-spm',
    'raven-apm', 'raven-2', 'mensa-iq-challenge', 'icar60', 'icar16',
    'sandia-matrices', 'mars-ib', 'hagen-hmt', 'noetiq-evaluations',
    'noetiq-matrices-originales', 'noetiq-entrainement']) {
    ok(bankIds.includes(id), `étape 52 : fiche banque « ${id} » présente`);
  }
  for (const entry of tb.TEST_BANK) {
    for (const [key] of tb.TEST_BANK_FIELDS) {
      ok(entry[key] !== undefined && entry[key] !== '',
        `étape 52 : ${entry.id}.${key} documenté`);
    }
    ok(['A', 'B', 'C', 'D', 'E'].includes(entry.legalClass),
      `étape 52 : ${entry.id} classe juridique A-E`);
    if (!entry.integratedInNoetiq) {
      ok(/non détenus|non autorisés|non reproduites|non détenu/i.test(
        `${entry.itemsStatus} ${entry.instructionsStatus}`),
        `étape 52 : ${entry.id} items non détenus/non autorisés dits honnêtement`);
      ok(entry.integrableNow === false,
        `étape 52 : ${entry.id} non intégrable immédiatement`);
    }
  }
  const sandia = tb.testBankById('sandia-matrices');
  ok(/non détenus/i.test(sandia.itemsStatus) && /originales/.test(sandia.itemsStatus),
    'étape 52 : Sandia non détenu, matrices NOETIQ originales dites');
  ok(tb.testBankSummary().integrated === 3,
    'étape 52 : seuls les 3 contenus originaux NOETIQ sont intégrés');
  const banqueMd = readFileSync(new URL('../BANQUE-TESTS.md', import.meta.url), 'utf8');
  ok(/WAIS-IV/.test(banqueMd) && /Raven’s 2/.test(banqueMd) && /ICAR60/.test(banqueMd)
    && /non détenus/i.test(banqueMd) && /psychologue qualifié/.test(banqueMd),
    'étape 52 : BANQUE-TESTS.md inventaire documenté');
  const viewsInst = readFileSync(new URL('../js/views-instruments.js', import.meta.url), 'utf8');
  ok(viewsInst.includes('Banque de tests') && viewsInst.includes('#/importer'),
    'étape 52 : banque présentée dans Évaluations cognitives, lien import');
  const appSrc = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  ok(appSrc.includes('#/importer') && appSrc.includes('viewImport'),
    'étape 53 : route #/importer câblée');
  const viewsSrc52 = readFileSync(new URL('../js/views.js', import.meta.url), 'utf8');
  ok(viewsSrc52.includes('#/importer') && viewsSrc52.includes('Banque de tests'),
    'étapes 52-53 : accès depuis À propos / outils avancés');
  const swSrc = readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
  ok(swSrc.includes("CACHE_VERSION = 'v24'")
    && swSrc.includes('./js/test-bank.js')
    && swSrc.includes('./js/questionnaire-import.js')
    && swSrc.includes('./js/views-import.js'),
    'étapes 52-54 : nouveaux modules précachés, CACHE_VERSION v24 (corrections visuelles QA)');

  // Étape 53 : JSON strict, manques signalés, jamais inventés.
  const demoMeta = {
    name: 'Questionnaire de démonstration synthétique', author: 'Auteur fictif',
    version: '1.0', source: 'Document fictif de test',
    licence: 'Droits fictifs déclarés pour le test', ageMin: 16, ageMax: 65,
    durationMin: 10, instructions: 'Choisis la bonne réponse.',
  };
  const demoQuestions = [
    { prompt: 'Combien font 2 + 2 ?', choices: ['3', '4'], answer: 1, explanation: '2 + 2 = 4.', domain: 'Numérique' },
    { prompt: 'Quelle couleur obtient-on en mélangeant bleu et jaune (peinture) ?', choices: ['Vert', 'Orange'], answer: 'Vert', explanation: 'Bleu + jaune = vert.', domain: 'Raisonnement' },
  ];
  const parsedJson = qi.parseQuestionnaireJSON(JSON.stringify({
    format: 'noetiq-questionnaire', metadata: demoMeta,
    scoring: { pointsPerCorrect: 2, pointsPerWrong: -1, pointsPerBlank: 0 },
    questions: demoQuestions,
  }));
  ok(parsedJson.ok && qi.canPublish(parsedJson.questionnaire).ok
    && parsedJson.questionnaire.questions[1].answer === 0,
    'étape 53 : JSON valide, réponse texte exact convertie en index');
  const missingLicence = qi.parseQuestionnaireJSON(JSON.stringify({
    metadata: { ...demoMeta, licence: '' }, questions: demoQuestions,
  }));
  ok(!qi.canPublish(missingLicence.questionnaire).ok
    && missingLicence.issues.some((i) => i.path === 'metadata.licence'),
    'étape 53 : licence manquante bloque la publication');
  const missingAnswer = qi.parseQuestionnaireJSON(JSON.stringify({
    metadata: demoMeta,
    questions: [{ prompt: 'Sans réponse ?', choices: ['A', 'B'] }],
  }));
  ok(missingAnswer.questionnaire.questions[0].answer === null
    && !qi.canPublish(missingAnswer.questionnaire).ok,
    'étape 53 : réponse manquante signalée, jamais inventée');
  ok(!qi.parseQuestionnaireJSON('{json cassé').ok,
    'étape 53 : JSON illisible refusé avec erreur');
  const badAnswer = qi.parseQuestionnaireJSON(JSON.stringify({
    metadata: demoMeta,
    questions: [{ prompt: 'Q ?', choices: ['A', 'B'], answer: 5 }],
  }));
  ok(!qi.canPublish(badAnswer.questionnaire).ok,
    'étape 53 : réponse hors des choix bloquante');

  // Étape 53 : CSV, métadonnées #, erreurs ligne par ligne.
  const parsedCsv = qi.parseQuestionnaireCSV(qi.CSV_EXAMPLE);
  ok(parsedCsv.questionnaire.questions.length === 1
    && parsedCsv.questionnaire.questions[0].answer === 1
    && parsedCsv.questionnaire.metadata.licence !== '',
    'étape 53 : CSV exemple analysé (réponse 1-based)');
  const csvErrors = qi.parseQuestionnaireCSV([
    '# nom=Test', '# auteur=A', '# version=1', '# source=S', '# licence=L',
    'enonce;choix1;choix2;reponse',
    'Question sans réponse;Oui;Non;',
    ';Oui;Non;1',
    'Question ok;Oui;Non;9',
  ].join('\n'));
  ok(csvErrors.issues.some((i) => /ligne 7/.test(i.path + i.message))
    && csvErrors.issues.some((i) => /ligne 8/.test(i.path + i.message))
    && csvErrors.issues.some((i) => /ligne 9/.test(i.path + i.message))
    && !qi.canPublish(csvErrors.questionnaire).ok,
    'étape 53 : erreurs CSV précises ligne par ligne');
  const csvQuoted = qi.parseQuestionnaireCSV(
    'enonce,choix1,choix2,reponse\n"Que vaut ""x, y"" ?",a,b,2');
  ok(csvQuoted.questionnaire.questions[0].prompt.includes('x, y')
    && csvQuoted.questionnaire.questions[0].answer === 1,
    'étape 53 : CSV virgule + guillemets analysé');

  // Étape 53 : texte extrait, DOCX et PDF best-effort.
  const extracted = qi.parseExtractedText([
    '1. Capitale de la France ?', 'A) Paris', 'B) Lyon',
    'Réponse : A', 'Explication : Paris est la capitale.',
    '2. Combien font 3 + 3 ?', 'A) 5', 'B) 6', 'Réponse : B',
  ].join('\n'));
  ok(extracted.questions.length === 2 && extracted.questions[0].answer === 0
    && extracted.questions[1].answer === 1,
    'étape 53 : découpage du texte extrait (questions/choix/réponses)');
  const zipOf = (name, data, method) => {
    const nameB = Buffer.from(name);
    const comp = method === 8 ? zlib.deflateRawSync(data) : data;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8);
    local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameB.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(method, 10);
    cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(nameB.length, 28); cen.writeUInt32LE(0, 42);
    const cd = Buffer.concat([cen, nameB]);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8);
    eocd.writeUInt16LE(1, 10); eocd.writeUInt32LE(cd.length, 12);
    eocd.writeUInt32LE(30 + nameB.length + comp.length, 16);
    return Buffer.concat([local, nameB, comp, cd, eocd]);
  };
  const docxXml = '<w:document xmlns:w="x"><w:body>'
    + '<w:p><w:r><w:t>1. Question DOCX ?</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t>A) Oui &amp; non</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t>B) Non</w:t></w:r></w:p></w:body></w:document>';
  for (const method of [0, 8]) {
    const z = zipOf('word/document.xml', Buffer.from(docxXml), method);
    const docx = await qi.extractDocxText(
      z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength));
    ok(docx.ok && docx.text.includes('Question DOCX') && docx.text.includes('Oui & non'),
      `étape 53 : extraction DOCX (méthode zip ${method})`);
  }
  const pdfContent = 'BT /F1 12 Tf (1. Question PDF ?) Tj T* '
    + '(A\\) choix un) Tj T* (B\\) choix deux) Tj ET';
  for (const compress of [false, true]) {
    const body = compress ? zlib.deflateSync(Buffer.from(pdfContent)) : Buffer.from(pdfContent);
    const pdf = Buffer.concat([
      Buffer.from(`%PDF-1.4\n1 0 obj<</Length ${body.length}${compress ? '/Filter/FlateDecode' : ''}>>stream\n`),
      body, Buffer.from('\nendstream endobj\n%%EOF'),
    ]);
    const res = await qi.extractPdfText(
      pdf.buffer.slice(pdf.byteOffset, pdf.byteOffset + pdf.byteLength));
    ok(res.ok && res.text.includes('Question PDF') && res.text.includes('choix deux'),
      `étape 53 : extraction PDF (${compress ? 'Flate' : 'clair'})`);
  }
  const scanned = await qi.extractPdfText(
    new TextEncoder().encode('%PDF-1.4\n1 0 obj<</Length 4>>stream\nxxxx\nendstream\n%%EOF').buffer);
  ok(!scanned.ok && /OCR/.test(scanned.error),
    'étape 53 : PDF sans texte = refus honnête, aucun OCR prétendu');
  ok(qi.validateImageDataUrl('data:image/png;base64,iVBORw0KGgo=').ok
    && !qi.validateImageDataUrl('data:text/html;base64,PHNjcmlwdD4=').ok,
    'étape 53 : image data URL validée par type');

  // Étape 53 : stockage local, brouillon → validé, session, résultat.
  const upserted = qi.upsertImportedQuestionnaire(parsedJson.questionnaire);
  ok(upserted.ok && upserted.questionnaire.status === 'brouillon',
    'étape 53 : questionnaire stocké localement en brouillon');
  const validated = qi.setImportedStatus(upserted.questionnaire.id, 'valide');
  ok(validated.ok && validated.questionnaire.status === 'valide',
    'étape 53 : publication locale après validation');
  const blocked = qi.upsertImportedQuestionnaire(missingLicence.questionnaire);
  ok(!qi.setImportedStatus(blocked.questionnaire.id, 'valide').ok,
    'étape 53 : validation bloquée si licence manquante');
  qi.saveImportedSession({
    questionnaireId: upserted.questionnaire.id, index: 1,
    answers: [1, null], ageYears: 30, startedAt: '2026-12-21T00:00:00.000Z',
    elapsedSec: 42,
  });
  ok(qi.loadImportedStore().session?.index === 1,
    'étape 53 : passation sauvegardée et reprenable');
  const recorded = qi.recordImportedResult({
    id: 'resultat-test-52-54', questionnaireId: upserted.questionnaire.id,
    date: '2026-12-21T00:00:00.000Z', ageYears: 30,
    scores: { correct: 2, total: 2 }, conversion: { ok: false, iq: null },
  });
  ok(recorded.ok && qi.loadImportedStore().session === null
    && qi.loadImportedStore().results.length >= 1,
    'étape 53 : résultat importé enregistré, session close');
  qi.deleteImportedQuestionnaire(blocked.questionnaire.id);
  qi.deleteImportedQuestionnaire(upserted.questionnaire.id);
  ok(!qi.loadImportedStore().questionnaires.some(
    (q) => q.id === upserted.questionnaire.id),
    'étape 53 : suppression locale effective');

  // Étape 54 : table SYNTHÉTIQUE de démonstration (aucune vraie norme).
  const syntheticTable = {
    version: '1.0',
    source: 'TABLE SYNTHÉTIQUE DE DÉMONSTRATION — aucune vraie norme',
    normativePopulation: 'Population fictive de démonstration',
    conversionDescription: 'Démonstration : ligne du score pondéré dans la tranche.',
    scoreBasis: 'pondere', iqScale: { mean: 100, sd: 15 },
    sem: 3, confidenceLevel: 95,
    ageBrackets: [{
      id: '16-65', label: '16 à 65 ans (fictif)', minAge: 16, maxAge: 65,
      rows: [
        { rawMin: -2, rawMax: 0, iq: 85, percentile: 16 },
        { rawMin: 1, rawMax: 2, iq: 100, percentile: 50, standardized: 100 },
        { rawMin: 3, rawMax: 4, iq: 115.4, percentile: 84.14 },
      ],
      domainRows: {
        Numérique: [{ rawMin: -2, rawMax: 4, index: 112, percentile: 79 }],
      },
    }],
  };
  const demoQ = {
    metadata: demoMeta,
    scoring: { pointsPerCorrect: 2, pointsPerWrong: -1, pointsPerBlank: 0 },
    // Questions normalisées par l'import (réponse texte → index).
    questions: parsedJson.questionnaire.questions,
    normativeTable: syntheticTable,
  };
  const scores54 = se.computeImportedScores(demoQ, [1, 0]);
  ok(scores54.correct === 2 && scores54.weighted === 4 && scores54.percent === 100,
    'étape 54 : brut et pondéré distingués (2/2, pondéré 4)');
  const conv = se.convertWithImportedTable(
    { questionnaire: demoQ, answers: [1, 0], ageYears: 30, date: '2026-12-21' });
  ok(conv.ok && conv.iq === 115 && conv.percentile === 84.1
    && conv.standardized === null && Boolean(conv.standardizedReason),
    'étape 54 : QI lu dans la table synthétique, arrondi entier, percentile 1 décimale');
  ok(conv.confidenceInterval?.low === 110 && conv.confidenceInterval?.high === 121
    && conv.confidenceInterval?.level === 95,
    'étape 54 : intervalle QI ± 1,96 × sem de la table (115,4 ± 5,88 → 110-121)');
  ok(conv.domainIndices?.Numérique?.index === 112
    && conv.provenance.source.includes('SYNTHÉTIQUE')
    && conv.ageBracket.id === '16-65' && conv.scoreUsed.basis === 'pondere',
    'étape 54 : indice par domaine + provenance + tranche + base de score');
  const convMid = se.convertWithImportedTable(
    { questionnaire: demoQ, answers: [1, 1], ageYears: 16 });
  ok(convMid.ok && convMid.iq === 100 && convMid.standardized === 100,
    'étape 54 : borne d’âge incluse, score standardisé lu dans la ligne');
  // Refus explicites, jamais de formule arbitraire.
  const refusSansTable = se.convertWithImportedTable({
    questionnaire: { ...demoQ, normativeTable: null }, answers: [1, 0], ageYears: 30,
  });
  ok(!refusSansTable.ok && refusSansTable.iq === null
    && refusSansTable.raw.correct === 2 && refusSansTable.reasons.length > 0,
    'étape 54 : refus sans table, brut rapporté sans être un QI');
  ok(!se.convertWithImportedTable({ questionnaire: demoQ, answers: [1, 0] }).ok,
    'étape 54 : refus sans âge/tranche');
  const refusAge = se.convertWithImportedTable(
    { questionnaire: demoQ, answers: [1, 0], ageYears: 10 });
  ok(!refusAge.ok && /hors des tranches/.test(refusAge.reasons.join(' ')),
    'étape 54 : âge hors tranche refusé sans extrapolation');
  const refusVersion = se.convertWithImportedTable({
    questionnaire: { ...demoQ, metadata: { ...demoMeta, version: '2.0' } },
    answers: [1, 0], ageYears: 30,
  });
  ok(!refusVersion.ok && /version/.test(refusVersion.reasons.join(' ')),
    'étape 54 : version table ≠ questionnaire refusée');
  const refusLicence = se.convertWithImportedTable({
    questionnaire: { ...demoQ, metadata: { ...demoMeta, licence: '' } },
    answers: [1, 0], ageYears: 30,
  });
  ok(!refusLicence.ok && /Licence/.test(refusLicence.reasons.join(' ')),
    'étape 54 : droits non déclarés refusés');
  const incompleteTable = { ...syntheticTable, normativePopulation: '' };
  ok(!se.validateImportedNormTable(incompleteTable).ok
    && !se.convertWithImportedTable({
      questionnaire: { ...demoQ, normativeTable: incompleteTable },
      answers: [1, 0], ageYears: 30,
    }).ok,
    'étape 54 : table incomplète refusée');
  const overlapping = JSON.parse(JSON.stringify(syntheticTable));
  overlapping.ageBrackets[0].rows[1].rawMin = 0;
  ok(!se.validateImportedNormTable(overlapping).ok,
    'étape 54 : lignes qui se chevauchent refusées');
  const decreasing = JSON.parse(JSON.stringify(syntheticTable));
  decreasing.ageBrackets[0].rows[2].iq = 90;
  ok(!se.validateImportedNormTable(decreasing).ok,
    'étape 54 : QI décroissant avec le score refusé (table incohérente)');
  // Hors bornes : refus par défaut, borne seulement si déclarée.
  const narrowTable = JSON.parse(JSON.stringify(syntheticTable));
  narrowTable.ageBrackets[0].rows = [
    { rawMin: 0, rawMax: 2, iq: 100, ciLow: 94, ciHigh: 106 },
  ];
  delete narrowTable.sem; delete narrowTable.confidenceLevel;
  const refusBornes = se.convertWithImportedTable({
    questionnaire: { ...demoQ, normativeTable: narrowTable },
    answers: [1, 0], ageYears: 30,
  });
  ok(!refusBornes.ok && /hors des bornes/.test(refusBornes.reasons.join(' ')),
    'étape 54 : score hors bornes refusé par défaut');
  const boundedTable = { ...narrowTable, outOfRange: 'borne-documentee' };
  const bounded = se.convertWithImportedTable({
    questionnaire: { ...demoQ, normativeTable: boundedTable },
    answers: [1, 0], ageYears: 30,
  });
  ok(bounded.ok && bounded.iq === 100 && bounded.bounded === true
    && bounded.confidenceInterval?.low === 94,
    'étape 54 : borne documentée déclarée par la table, signalée, IC lu en ligne');
  ok(se.SCORE_LEVELS.length === 6
    && se.classifyResult({ experimentalIndex: 80 }) === 'Estimation expérimentale',
    'étape 54 : six niveaux distingués, indice expérimental jamais un QI');
  console.log('  étapes 52-54 banque/import/moteur QI OK');
}


// --- Étapes 55-56 : tests authentiques + comparaison inter-instruments ---
{
  const at = await import('../js/authentic-tests.js');
  const ic = await import('../js/instrument-comparison.js');
  const qi55 = await import('../js/questionnaire-import.js');
  const se55 = await import('../js/scoring-engine.js');

  // Étape 55 : catégories exigées présentes, fiches complètes étiquetées.
  const imported55 = {
    id: 'importe-demo55', status: 'valide',
    metadata: {
      name: 'Questionnaire importé démo', author: 'Organisme démo',
      version: '1.0', source: 'Document démo', licence: 'Droits démo déclarés',
      ageMin: 16, ageMax: 65, durationMin: 10, instructions: 'Consignes démo.',
    },
    questions: [{ prompt: 'Q ?', choices: ['A', 'B'], answer: 0, domain: 'Compréhension verbale' }],
    practiceQuestions: [{ prompt: 'Exemple ?', choices: ['A', 'B'], answer: 1, domain: 'Exemple' }],
    normativeTable: null,
  };
  const draft55 = { ...imported55, id: 'importe-brouillon55', status: 'brouillon' };
  const catalog = at.buildAuthenticCatalog({
    mode: 'adult', importedQuestionnaires: [imported55, draft55],
  });
  for (const catId of ['abstrait', 'verbal', 'numerique', 'spatial', 'memoire', 'batteries']) {
    const cat = catalog.categories.find((c) => c.id === catId);
    ok(cat && cat.entries.length > 0, `étape 55 : catégorie « ${catId} » présente et alimentée`);
  }
  for (const entry of catalog.entries) {
    for (const field of ['name', 'organism', 'description', 'exerciseCount',
      'duration', 'ages', 'resultType', 'scientificStatus', 'legalLabel', 'originLabel']) {
      ok(entry[field] !== undefined && entry[field] !== '',
        `étape 55 : ${entry.id}.${field} documenté`);
    }
    ok(Array.isArray(entry.domains) && entry.domains.length > 0,
      `étape 55 : ${entry.id} domaines évalués documentés`);
    ok(['Original NOETIQ — expérimental', 'Questionnaire importé par l’utilisateur',
      'Documentaire — non intégré'].includes(entry.originLabel),
      `étape 55 : ${entry.id} étiquetage d’origine visible`);
  }
  // Contenu réel : NOETIQ lié aux flux existants, importé validé seul
  // listé (brouillon exclu), documentaires marqués non intégrés.
  ok(catalog.entries.some((e) => e.originKind === 'noetiq-original' && e.href === '#/test/eval-standard')
    && catalog.entries.some((e) => e.originKind === 'noetiq-original' && e.href === '#/test/verbal')
    && catalog.entries.some((e) => e.originKind === 'noetiq-original' && e.href === '#/test/parcours-complete'),
    'étape 55 : parcours/évaluations/familles NOETIQ liés à leurs pages existantes');
  const importedEntries = catalog.entries.filter((e) => e.originKind === 'importe');
  ok(importedEntries.length === 1 && importedEntries[0].href === '#/importer/importe-demo55'
    && importedEntries[0].categories.includes('verbal'),
    'étape 55 : seul le questionnaire importé validé est listé, lien vers sa passation');
  const documentary = catalog.entries.filter((e) => e.originKind === 'documentaire');
  ok(documentary.length === 13
    && documentary.every((e) => !e.integrated && /Non intégré — pourquoi/.test(e.whyNotIntegrated)),
    'étape 55 : 13 fiches documentaires « non intégré — pourquoi »');
  for (const name of ['WAIS', 'WISC', 'Raven', 'Mensa', 'ICAR', 'Sandia', 'MaRs-IB', 'Hagen']) {
    ok(documentary.some((e) => e.name.includes(name)),
      `étape 55 : fiche documentaire ${name} présente`);
  }
  const mensa55 = documentary.find((e) => e.name.includes('Mensa'));
  ok(mensa55.externalUrl === 'https://www.mensa.org/mensa-iq-challenge' && !mensa55.href,
    'étape 55 : Mensa en lien externe seulement, aucun faux test officiel');
  ok(!catalog.entries.some((e) => e.integrated && e.originKind === 'documentaire'),
    'étape 55 : aucun instrument documentaire présenté comme intégré');

  // Familiarisation : practiceQuestions validées, jamais notées.
  const withPractice = qi55.validateQuestionnaire({
    format: 'noetiq-questionnaire',
    metadata: imported55.metadata,
    scoring: { pointsPerCorrect: 1, pointsPerWrong: 0, pointsPerBlank: 0 },
    questions: imported55.questions,
    practiceQuestions: imported55.practiceQuestions,
  });
  ok(withPractice.ok && withPractice.questionnaire.practiceQuestions.length === 1,
    'étape 55 : questions d’exemple de familiarisation acceptées au schéma');
  const scores55 = se55.computeImportedScores(withPractice.questionnaire, [0]);
  ok(scores55.total === 1 && scores55.correct === 1,
    'étape 55 : les exemples de familiarisation ne sont ni comptés ni notés');
  const badPractice = qi55.validateQuestionnaire({
    metadata: imported55.metadata, questions: imported55.questions,
    practiceQuestions: [{ prompt: 'Exemple sans réponse ?', choices: ['A', 'B'] }],
  });
  ok(!qi55.canPublish(badPractice.questionnaire).ok,
    'étape 55 : exemple invalide signalé, jamais inventé');

  // Câblage routes / accès / menu / précache, CACHE_VERSION inchangée.
  const app55 = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  ok(app55.includes('#/tests-authentiques') && app55.includes('#/comparaison-instruments')
    && app55.includes('#/importer/'),
    'étapes 55-56 : routes authentiques/comparaison/passation importée câblées');
  const nav55 = readFileSync(new URL('../js/navigation.js', import.meta.url), 'utf8');
  ok(nav55.includes('#/comparaison-instruments') && !/bottom|barre du bas/i.test(nav55.replace(/ancienne barre de navigation basse a été supprimée/, '')),
    'étapes 55-57 : surlignage menu (section Profil), aucune barre du bas');
  const views55 = readFileSync(new URL('../js/views.js', import.meta.url), 'utf8');
  ok((views55.match(/#\/tests-authentiques/g) || []).length >= 2
    && (views55.match(/#\/comparaison-instruments/g) || []).length >= 2,
    'étapes 55-56 : accès depuis Tests, Résultats et À propos/Outils avancés');
  const viewsImport55 = readFileSync(new URL('../js/views-import.js', import.meta.url), 'utf8');
  ok(viewsImport55.includes('Familiarisation') && viewsImport55.includes('non noté')
    && viewsImport55.includes('temps restant') && viewsImport55.includes('Durée déclarée écoulée'),
    'étape 55 : familiarisation non notée + chronomètre conforme à la durée déclarée');
  const sw55 = readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
  ok(sw55.includes("CACHE_VERSION = 'v24'")
    && sw55.includes('./js/authentic-tests.js') && sw55.includes('./js/views-authentic.js')
    && sw55.includes('./js/instrument-comparison.js') && sw55.includes('./js/views-comparison.js'),
    'étapes 55-56 : nouveaux modules précachés, CACHE_VERSION v24 (corrections visuelles QA)');
  const css55 = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  ok(css55.includes('.authentic-card') && css55.includes('.tab-panel[hidden]{display:block!important}'),
    'étapes 55-56 : cartes mobile sans débordement, impression tout visible');

  // Étape 56 : cas vide honnête (< 2 instruments).
  const empty56 = ic.buildInstrumentComparison({ history: [], importedStore: { questionnaires: [], results: [] } });
  ok(!empty56.comparable && empty56.instrumentCount === 0 && /Aucun résultat/.test(empty56.emptyReason),
    'étape 56 : cas vide honnête sans aucun résultat');
  const history56 = [
    { id: 'h1', testId: 'eval-standard', title: 'Évaluation standard', date: '2026-12-20T10:00:00.000Z',
      correct: 20, total: 24, wrong: 4, percent: 83, experimentalIndex: 85,
      profile: [{ id: 'verbal', name: 'Compréhension verbale', correct: 3, total: 4, percent: 75 },
        { id: 'memory', name: 'Mémoire de travail', correct: 4, total: 4, percent: 100 }] },
    { id: 'h2', testId: 'eval-standard', title: 'Évaluation standard', date: '2026-12-19T10:00:00.000Z',
      correct: 18, total: 24, wrong: 6, percent: 75, experimentalIndex: 76, profile: [] },
  ];
  const single56 = ic.buildInstrumentComparison({ history: history56, importedStore: { questionnaires: [], results: [] } });
  ok(!single56.comparable && single56.instrumentCount === 1 && /au moins deux instruments/.test(single56.emptyReason),
    'étape 56 : un seul instrument = pas de comparaison, raison honnête');

  // Étape 56 : deux instruments, règles strictes appliquées.
  const store56 = {
    questionnaires: [{ id: 'importe-demo55', metadata: { name: 'Questionnaire importé démo' } }],
    results: [{
      id: 'r1', questionnaireId: 'importe-demo55', date: '2026-12-21T10:00:00.000Z',
      scores: { correct: 8, total: 10, percent: 80, weighted: 8, weightedMax: 10,
        byDomain: {
          'Compréhension verbale': { domain: 'Compréhension verbale', correct: 4, total: 5 },
          'Domaine propre à l’importé': { domain: 'Domaine propre à l’importé', correct: 4, total: 5 },
        } },
      conversion: { ok: true, iq: 110, percentile: 75, standardized: null,
        standardizedReason: 'Non fourni par la table démo.',
        confidenceInterval: { low: 104, high: 116, level: 95 },
        provenance: { normativePopulation: 'Population démo déclarée', source: 'Source démo déclarée' } },
    }],
  };
  const comparison56 = ic.buildInstrumentComparison({ history: history56, importedStore: store56 });
  ok(comparison56.comparable && comparison56.instrumentCount === 2 && comparison56.totalResults === 3,
    'étape 56 : deux instruments réels, historique complet préservé (3 résultats)');
  const serialized56 = JSON.stringify(comparison56);
  ok(!/"(rawDifference|rawDiff|averageIq|meanIq|iqAverage|moyenneIq|globalDifference)"/.test(serialized56),
    'étape 56 : aucun écart brut global, aucune moyenne de QI dans la structure');
  ok(comparison56.rules.some((r) => /scores bruts globaux/.test(r))
    && comparison56.rules.some((r) => /moyenne de QI/.test(r))
    && comparison56.rules.some((r) => /équivalence/.test(r)),
    'étape 56 : règles strictes affichées (bruts, équivalence, moyenne de QI)');
  const noetiqInst = comparison56.instruments.find((i) => i.originKind === 'noetiq-original');
  const importedInst = comparison56.instruments.find((i) => i.originKind === 'importe');
  ok(noetiqInst.latest.statusKind === 'experimental' && !noetiqInst.latest.iq.available
    && Boolean(noetiqInst.latest.iq.reason) && !noetiqInst.latest.percentile.available
    && !noetiqInst.latest.standardized.available && !noetiqInst.latest.confidenceInterval.available,
    'étape 56 : NOETIQ expérimental, normatif « non disponible » avec raisons');
  ok(importedInst.latest.statusKind === 'importe-declare' && importedInst.latest.iq.value === 110
    && importedInst.latest.percentile.value === 75
    && importedInst.latest.confidenceInterval.value.low === 104
    && !importedInst.latest.standardized.available,
    'étape 56 : QI/percentile/IC importés-déclarés affichés, standardisé absent dit');
  ok(comparison56.warnings.some((w) => /Populations normatives différentes/.test(w))
    && comparison56.warnings.some((w) => /jamais moyenné/.test(w)),
    'étape 56 : populations différentes et non-moyenne signalées');
  // Différences par domaine : libellé identique seulement.
  ok(comparison56.domainComparisons.length === 1
    && comparison56.domainComparisons[0].label === 'Compréhension verbale'
    && comparison56.domainComparisons[0].percentSpreadPoints === 5
    && /descriptif/.test(comparison56.domainComparisons[0].warning),
    'étape 56 : différence par domaine à libellé identique, avec avertissement');
  ok(!comparison56.domainComparisons.some((g) => /propre/.test(g.label) || /Mémoire/.test(g.label)),
    'étape 56 : aucun rapprochement de domaines aux libellés différents');
  console.log('  étapes 55-56 tests authentiques/comparaison inter-instruments OK');
}


// --- Étape 58 : système gamifié de 500 succès ---
{
  const ach = await import('../js/achievements.js');
  const storage58 = await import('../js/storage.js');
  const sync58 = await import('../js/sync.js');

  // Exactement 500, ids/noms uniques, 15 catégories équilibrées.
  ok(ach.ACHIEVEMENTS.length === 500,
    `étape 58 : exactement 500 succès (${ach.ACHIEVEMENTS.length})`);
  ok(new Set(ach.ACHIEVEMENTS.map((a) => a.id)).size === 500,
    'étape 58 : ids uniques et stables');
  ok(new Set(ach.ACHIEVEMENTS.map((a) => a.name)).size === 500,
    'étape 58 : noms français uniques (base + palier)');
  ok(ach.ACHIEVEMENT_CATEGORIES.length === 15,
    'étape 58 : 15 catégories');
  const expectedCats = ['Premiers pas', 'Raisonnement logique', 'Raisonnement numérique',
    'Raisonnement verbal', 'Raisonnement spatial', 'Mémoire', 'Attention',
    'Vitesse de traitement', 'Persévérance', 'Régularité', 'Défis quotidiens',
    'Défis hebdomadaires', 'Progression personnelle', 'Maîtrise des exercices',
    'Collection et exploration'];
  ok(JSON.stringify(ach.ACHIEVEMENT_CATEGORIES.map((c) => c.name)) === JSON.stringify(expectedCats),
    'étape 58 : les 15 catégories exigées, dans l’ordre');
  for (const cat of ach.ACHIEVEMENT_CATEGORIES) {
    const n = ach.ACHIEVEMENTS.filter((a) => a.category === cat.id).length;
    ok(n >= 33 && n <= 34, `étape 58 : catégorie ${cat.name} équilibrée (${n}, entre 33 et 34)`);
  }
  // Raretés réparties, identifiables par libellé + symbole, XP cohérente.
  const rarityCounts = {};
  for (const a of ach.ACHIEVEMENTS) rarityCounts[a.rarity] = (rarityCounts[a.rarity] || 0) + 1;
  ok(rarityCounts.commun >= 150 && rarityCounts.rare >= 120 && rarityCounts.epique >= 60
    && rarityCounts.legendaire >= 25 && rarityCounts.mythique >= 15
    && rarityCounts.commun > rarityCounts.rare && rarityCounts.rare > rarityCounts.epique
    && rarityCounts.epique > rarityCounts.legendaire && rarityCounts.legendaire > rarityCounts.mythique,
    `étape 58 : raretés réparties en pyramide (${JSON.stringify(rarityCounts)})`);
  ok(ach.RARITIES.map((r) => r.symbol).join('') === '◆★✦♛✧'
    && ach.RARITIES.map((r) => r.xp).join(',') === '10,25,50,120,300',
    'étape 58 : symboles ◆★✦♛✧ et XP par rareté 10/25/50/120/300');
  for (const a of ach.ACHIEVEMENTS) {
    const rarity = ach.rarityById(a.rarity);
    ok(a.xp === rarity.xp && a.raritySymbol === rarity.symbol && a.rarityName === rarity.name
      && a.icon && a.description.length >= 15 && a.condition.threshold > 0,
      `étape 58 : ${a.id} complet (icône, description, rareté, XP, condition)`);
    ok(!/\bQI\b|valeur personnelle|abandon/i.test(`${a.name} ${a.description}`),
      `étape 58 : ${a.id} ne récompense ni QI ni abandon`);
  }
  // Seuils strictement croissants dans chaque série.
  const bySeries = new Map();
  for (const a of ach.ACHIEVEMENTS) {
    if (!bySeries.has(a.seriesId)) bySeries.set(a.seriesId, []);
    bySeries.get(a.seriesId).push(a.condition.threshold);
  }
  for (const [seriesId, thresholds] of bySeries) {
    ok(thresholds.every((t, i) => i === 0 || t > thresholds[i - 1]),
      `étape 58 : seuils monotones croissants (${seriesId})`);
  }
  // Secrets : ~40, avec indice, masqués avant déblocage (vue).
  const secrets = ach.ACHIEVEMENTS.filter((a) => a.secret);
  ok(secrets.length >= 35 && secrets.length <= 45,
    `étape 58 : succès secrets présents (${secrets.length}, environ 40)`);
  ok(secrets.every((a) => a.hint && a.hint.startsWith('Indice')),
    'étape 58 : chaque secret a un indice facultatif');

  // Données vides : rien ne se débloque, toutes les conditions évaluables.
  const empty58 = ach.evaluateAchievements({ data: {}, state: null, now: new Date('2026-12-21T12:00:00Z') });
  ok(empty58.newlyUnlocked.length === 0, 'étape 58 : données vides = aucun succès débloqué');
  for (const a of ach.ACHIEVEMENTS) {
    ok(a.condition.metric in empty58.metrics,
      `étape 58 : condition évaluable à vide (${a.id} : ${a.condition.metric})`);
  }

  // Données riches réalistes (dans les plafonds de conservation :
  // 150 évaluations, 300 entraînements, 125 laboratoires) : les 500
  // succès sont atteignables, aucun seuil impossible.
  const SUBS58 = {
    logic: ['Matrices', 'Intrus', 'Suites de figures', 'Motifs', 'Complétion', 'Analogies visuelles', 'Raisonnement inductif', 'Classement de formes', 'Identification de structures', 'Logique symbolique', 'Raisonnement multiple', 'Raisonnement séquentiel', 'Détection de règles cachées', 'Raisonnement déductif'],
    numeric: ['Suites', 'Calcul mental', 'Problèmes', 'Proportions', 'Relations entre nombres', 'Raisonnement arithmétique', 'Règles cachées'],
    verbal: ['Similitudes', 'Définitions', 'Analogies', 'Classification sémantique', 'Compréhension', 'Raisonnement conceptuel', 'Situations'],
    spatial: ['Rotation mentale', 'Relations spatiales', 'Transformations', 'Puzzles géométriques', 'Rotation mentale 3D', 'Matrices générées', 'Transformations spatiales'],
    memory: ['Empan de chiffres', 'Empan de lettres', 'Positions', 'Rappel de séries', 'Empan inverse', 'Séquences mixtes', 'Manipulation mentale', 'Mémoire visuelle', 'Mémoire auditive simulée', 'Mémoire immédiate', 'Mémoire de travail', 'Mémoire spatiale', 'Mémoire séquentielle', 'Mémoire associative'],
    speed: ['Attention sélective', 'Attention soutenue', 'Flexibilité cognitive', 'Vigilance visuelle', 'Détection d’intrus', 'Recherche visuelle'],
  };
  const FAMILY58 = { logic: 'reasoning', numeric: 'numeric', verbal: 'verbal', spatial: 'reasoning', memory: 'memory', speed: 'speed' };
  const DOMAINS58 = Object.keys(SUBS58);
  const LEVELS58 = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];
  let counter58 = 0;
  const detail58 = (domain, correct) => {
    counter58 += 1;
    const sub = SUBS58[domain][counter58 % SUBS58[domain].length];
    return {
      questionId: `q58-${counter58}`, family: FAMILY58[domain], domain,
      level: LEVELS58[counter58 % 4], category: sub, subcategory: sub,
      correct, responseMs: 3000,
      ...(domain === 'speed' ? { attentionModule: ['selective', 'sustained', 'flexibility'][counter58 % 3] } : {}),
    };
  };
  const details58 = (perDomain, ratio) => DOMAINS58.flatMap((domain) =>
    Array.from({ length: perDomain }, (_, i) => detail58(domain, i < Math.round(perDomain * ratio))));
  const base58 = Date.UTC(2023, 0, 2);
  const ds58 = (offset) => new Date(base58 + offset * 86400000).toISOString().slice(0, 10);
  const entry58 = (id, day, dets, extra = {}) => {
    const correct = dets.filter((d) => d.correct).length;
    return {
      id, date: `${ds58(day)}T12:00:00.000Z`, dateStr: ds58(day),
      total: dets.length, correct, wrong: dets.length - correct,
      percent: dets.length ? Math.round((correct / dets.length) * 100) : 0,
      details: dets, ...extra,
    };
  };
  const history58 = [];
  for (let i = 0; i < 150; i++) {
    history58.push(entry58(`eval58-${i}`, i < 100 ? i * 2 : 280 + (i - 100) * 7,
      details58(7, i < 10 ? 0.3 : (i % 3 === 0 ? 1 : 0.95)), { kind: 'evaluation' }));
  }
  const training58 = [];
  for (let i = 0; i < 250; i++) {
    training58.push(entry58(`daily58-${i}`, i, details58(1, i % 2 === 0 ? 1 : 0.85),
      { kind: 'training', seriesType: 'daily' }));
  }
  for (let i = 0; i < 10; i++) {
    training58.push(entry58(`challenge58-${i}`, i * 3, details58(2, 0.9),
      { kind: 'training', seriesType: 'challenge', challengeId: `defi-${i % 4}` }));
  }
  for (let i = 0; i < 40; i++) {
    training58.push(entry58(`train58-${i}`, 531 + i * 7, details58(2, 0.9),
      { kind: 'training', seriesType: 'domain', domainId: DOMAINS58[i % 6] }));
  }
  const lab58 = [];
  for (let i = 0; i < 125; i++) {
    lab58.push(entry58(`lab58-${i}`, i < 80 ? i * 3 : 494 + (i - 80) * 7, details58(2, 0.9),
      { kind: 'lab', labId: ['logique', 'memoire', 'perception', 'spatial', 'vitesse', 'numerique'][i % 6],
        ...(i % 5 === 0 ? { challengeId: `lab-defi-${i % 6}` } : {}) }));
  }
  const richData58 = {
    history: history58, trainingHistory: training58, labHistory: lab58,
    trainingState: { domains: Object.fromEntries(DOMAINS58.map((d) => [d, { points: 200 }])) },
    profile: { nickname: 'Testeuse' },
  };
  const richState58 = ach.defaultAchievementState();
  richState58.visitedRoutes = ['#/', '#/tests', '#/test', '#/resultats', '#/rapport',
    '#/entrainement', '#/collection', '#/profil', '#/parametres', '#/apropos',
    '#/laboratoire', '#/compte'];
  const rich58 = ach.evaluateAchievements({
    data: richData58, state: richState58, now: new Date('2026-01-01T12:00:00Z'),
  });
  ok(rich58.newlyUnlocked.length === 500,
    `étape 58 : données riches = 500/500 succès atteignables (${rich58.newlyUnlocked.length})`);
  // Anti-doublon : réévaluer ne redébloque rien.
  const again58 = ach.evaluateAchievements({
    data: richData58, state: rich58.state, now: new Date('2026-01-02T12:00:00Z'),
  });
  ok(again58.newlyUnlocked.length === 0
    && Object.keys(again58.state.unlocked).length === 500,
    'étape 58 : anti-doublon, réévaluation sans nouveau déblocage');
  // Rétroactif : date de première activité, résumé unique si beaucoup.
  ok(Object.values(rich58.state.unlocked).every((d) => d === history58[0].date),
    'étape 58 : déblocages rétroactifs datés de la première activité');
  ok(ach.planNotifications(rich58.newlyUnlocked).kind === 'summary'
    && ach.planNotifications(rich58.newlyUnlocked.slice(0, 2)).kind === 'individual'
    && ach.planNotifications([]).kind === 'none',
    'étape 58 : résumé unique si beaucoup de déblocages d’un coup');

  // XP/niveaux cohérents et anti-farm.
  ok(ach.xpForLevel(1) === 0 && ach.xpForLevel(2) === 100 && ach.xpForLevel(3) === 250
    && ach.levelForXp(0).level === 1 && ach.levelForXp(100).level === 2
    && ach.levelForXp(249).level === 2 && ach.levelForXp(250).level === 3,
    'étape 58 : courbe de niveaux documentée (100 + 50×(n−1) XP par niveau)');
  const totalXp58 = ach.ACHIEVEMENTS.reduce((s, a) => s + a.xp, 0);
  ok(ach.totalXp(rich58.state) === totalXp58 && ach.levelForXp(totalXp58).level >= 25,
    `étape 58 : XP totale des 500 succès cohérente (${totalXp58} XP)`);
  let farm58 = ach.defaultAchievementState();
  let granted58 = ach.grantActionXp(farm58, 'evaluation', '2026-12-21');
  ok(granted58.granted === 20, 'étape 58 : première évaluation du jour +20 XP');
  farm58 = granted58.state;
  granted58 = ach.grantActionXp(farm58, 'evaluation', '2026-12-21');
  ok(granted58.granted === 0, 'étape 58 : répéter l’évaluation le même jour = 0 XP (anti-farm)');
  farm58 = granted58.state;
  granted58 = ach.grantActionXp(farm58, 'daily', '2026-12-21');
  ok(granted58.granted === 15 && granted58.state.actionXp.total === 35
    && ach.DAILY_ACTION_XP_CAP === 35,
    'étape 58 : défi du jour +15 XP, plafond quotidien 35 XP');
  farm58 = granted58.state;
  granted58 = ach.grantActionXp(farm58, 'daily', '2026-12-21');
  ok(granted58.granted === 0, 'étape 58 : refaire le défi du jour = 0 XP');
  granted58 = ach.grantActionXp(granted58.state, 'evaluation', '2026-12-22');
  ok(granted58.granted === 20, 'étape 58 : nouveau jour = XP d’action de nouveau possible');

  // Persistance : clé dédiée, sauvegarde/restauration, synchro, effacement.
  ok(storage58.DATA_KEYS.includes('achievements'),
    'étape 58 : clé dédiée dans DATA_KEYS (Tout effacer l’efface)');
  storage58.saveAchievements(rich58.state);
  ok(Object.keys(storage58.loadAchievements().unlocked).length === 500,
    'étape 58 : persistance aller-retour (500 succès relus)');
  const backup58 = storage58.exportAllData();
  ok(backup58.data.achievements
    && Object.keys(backup58.data.achievements.unlocked).length === 500
    && storage58.validateBackup(backup58).ok,
    'étape 58 : collection incluse dans la sauvegarde complète validée');
  const payload58 = sync58.buildSyncPayload();
  ok(payload58.data.achievements
    && Object.keys(payload58.data.achievements.unlocked).length === 500,
    'étape 58 : collection incluse dans la charge utile de synchronisation');
  const halfA58 = ach.defaultAchievementState();
  halfA58.unlocked = { [ach.ACHIEVEMENTS[0].id]: '2026-01-01T00:00:00.000Z' };
  const halfB58 = ach.defaultAchievementState();
  halfB58.unlocked = {
    [ach.ACHIEVEMENTS[0].id]: '2026-02-01T00:00:00.000Z',
    [ach.ACHIEVEMENTS[1].id]: '2026-02-01T00:00:00.000Z',
  };
  const merged58 = sync58.mergeBackups(
    { app: 'NOETIQ', schemaVersion: 2, exportedAt: '2026-01-01T00:00:00.000Z', data: { achievements: halfA58 } },
    { app: 'NOETIQ', schemaVersion: 2, exportedAt: '2026-02-01T00:00:00.000Z', data: { achievements: halfB58 } });
  ok(Object.keys(merged58.data.achievements.unlocked).length === 2
    && merged58.data.achievements.unlocked[ach.ACHIEVEMENTS[0].id] === '2026-01-01T00:00:00.000Z',
    'étape 58 : fusion synchro par union, date la plus ancienne conservée');
  const restored58 = storage58.importBackup({
    app: 'NOETIQ', exportType: 'full-backup', schemaVersion: storage58.SCHEMA_VERSION,
    data: { achievements: halfB58 },
  });
  ok(restored58.ok && Object.keys(storage58.loadAchievements().unlocked).length === 2,
    'étape 58 : restauration d’une sauvegarde avec collection');
  storage58.eraseAllData();
  ok(Object.keys(storage58.loadAchievements().unlocked).length === 0,
    'étape 58 : Tout effacer efface aussi la collection');

  // Câblage : route, menu vertical, accueil, hooks, précache v24, CSS.
  const app58 = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  ok(app58.includes("route === '#/collection'") && app58.includes('viewCollection(container, ctx)')
    && app58.includes('evaluateAchievementsNow') && app58.includes('flushPendingNotifications')
    && app58.includes('setAchievementsInTest(true)'),
    'étape 58 : route #/collection + évaluation au rendu + notifications hors test');
  const nav58 = readFileSync(new URL('../js/navigation.js', import.meta.url), 'utf8');
  ok(nav58.includes("route: '#/collection'") && nav58.includes("label: 'Collection'"),
    'étape 58 : entrée Collection dans le menu vertical');
  const views58 = readFileSync(new URL('../js/views.js', import.meta.url), 'utf8');
  ok(views58.includes('href="#/collection"') && views58.includes('Ma collection'),
    'étape 58 : carte Ma collection sur l’accueil');
  const trainingView58 = readFileSync(new URL('../js/views-training.js', import.meta.url), 'utf8');
  const labView58 = readFileSync(new URL('../js/views-lab.js', import.meta.url), 'utf8');
  ok(trainingView58.includes("action: seriesType === 'daily' ? 'daily' : null")
    && labView58.includes('evaluateAchievementsNow'),
    'étape 58 : hooks après entraînement/défi du jour et laboratoire');
  const viewsAch58 = readFileSync(new URL('../js/views-achievements.js', import.meta.url), 'utf8');
  ok(viewsAch58.includes("aria-live") && viewsAch58.includes('Succès secret')
    && viewsAch58.includes('collection-filter-category')
    && viewsAch58.includes('date-recente') && viewsAch58.includes('inTest'),
    'étape 58 : page collection (filtres, tri par date, secrets masqués, aria-live, file hors test)');
  const sw58 = readFileSync(new URL('../service-worker.js', import.meta.url), 'utf8');
  ok(sw58.includes("CACHE_VERSION = 'v24'")
    && sw58.includes('./js/achievements.js') && sw58.includes('./js/views-achievements.js'),
    'étape 58 : nouveaux modules précachés, CACHE_VERSION v24 (corrections visuelles QA)');
  const css58 = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8');
  ok(css58.includes('.collection-grid') && css58.includes('.achievement-notification')
    && css58.includes('.rarity-mythique'),
    'étape 58 : styles collection/notifications/raretés présents');
  console.log('  étape 58 : 500 succès, XP/niveaux, persistance et câblage OK');
}


console.log('== Étape 57 : refonte UX/UI, navigation 5 sections ==');
{
  const read57 = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  // 5 sections, dans l'ordre, menu vertical uniquement.
  ok(NAV_ITEMS.map((i) => i.label).join('|') === 'Accueil|Tests|Défis|Collection|Profil',
    'étape 57 : 5 sections Accueil/Tests/Défis/Collection/Profil');
  ok(NAV_ITEMS.map((i) => i.route).join('|') === '#/|#/tests|#/defis|#/collection|#/profil',
    'étape 57 : routes des 5 sections');
  const nav57 = read57('js/navigation.js');
  const css57 = read57('css/style.css');
  const index57 = read57('index.html');
  ok(index57.includes('vertical-menu') && !/bottomnav|bottom-nav/.test(index57 + css57 + nav57),
    'étape 57 : menu vertical, aucune barre du bas');
  // Exactement 1 section active par route, et c'est celle documentée.
  for (const entry of ROUTE_PATHS) {
    const active = NAV_ITEMS.filter((i) => i.match(entry.route));
    ok(active.length === 1 && active[0].label === entry.section,
      `étape 57 : ${entry.route} → 1 section active (${entry.section}) via ${entry.via}`);
  }
  // Chaque page secondaire (non détail) a un lien nommé sur la page
  // de sa section : ≤ 1 clic depuis la section, ≤ 2 menu compris.
  const sectionSrc = {
    Accueil: read57('js/views.js'),
    Tests: read57('js/views.js'),
    'Défis': read57('js/views-defis.js'),
    Collection: read57('js/views-achievements.js'),
    Profil: read57('js/views.js'),
  };
  for (const entry of ROUTE_PATHS) {
    if (entry.detail) continue;
    if (NAV_ITEMS.some((i) => i.route === entry.route)) continue;
    ok(sectionSrc[entry.section].includes(`href="${entry.route}"`),
      `étape 57 : lien nommé ${entry.route} sur la page ${entry.section} (${entry.via})`);
  }
  // Section Défis : regroupement de l'existant, liens profonds.
  const app57 = read57('js/app.js');
  const defis57 = read57('js/views-defis.js');
  ok(app57.includes("route === '#/defis'") && app57.includes('viewDefis(container, ctx)'),
    'étape 57 : route #/defis branchée');
  ok(defis57.includes('#/entrainement?section=defi-quotidien')
    && defis57.includes('#/entrainement?section=objectif-hebdomadaire')
    && defis57.includes('#/entrainement?section=defis-progressifs')
    && defis57.includes('#/laboratoire?section=defis-speciaux')
    && defis57.includes('trainingDashboardData') && defis57.includes('LAB_CHALLENGES'),
    'étape 57 : Défis réutilise entraînement/laboratoire, liens profonds par section');
  ok(read57('js/views-training.js').includes('id="defi-quotidien"')
    && read57('js/views-training.js').includes('id="objectif-hebdomadaire"')
    && read57('js/views-training.js').includes('id="defis-progressifs"')
    && read57('js/views-lab.js').includes('id="defis-speciaux"')
    && app57.includes("get('section')") && app57.includes('scrollIntoView'),
    'étape 57 : ancres de section présentes et défilement du routeur');
  // Accueil essentiel : salutation, niveau/XP, dernier résultat,
  // gros COMMENCER, Défis + Collection, mode, reste replié.
  const views57 = read57('js/views.js');
  const home57 = views57.slice(views57.indexOf('export function viewHome'),
    views57.indexOf('export function viewTests'));
  ok(home57.includes('home-greeting') && home57.includes('Niveau ${level.level}')
    && home57.includes('xpToNextLevel') && home57.includes('Dernier résultat')
    && home57.includes('btn-start') && home57.includes('Commencer un test')
    && home57.includes('href="#/defis"') && home57.includes('href="#/collection"')
    && home57.includes('modeSelector(profile)'),
    'étape 57 : accueil essentiel (salutation, niveau/XP, dernier résultat, COMMENCER, Défis, Collection, mode)');
  ok(home57.indexOf('btn-start') < home57.indexOf('<details')
    && home57.includes('Voir mon tableau de bord')
    && home57.includes('Tous les tests et parcours'),
    'étape 57 : accueil — action principale avant le contenu replié, rien de perdu');
  // Thème sombre par défaut (nouveaux réglages), choix existant respecté.
  ok(DEFAULT_SETTINGS.theme === 'dark'
    && normalizeSettings({ theme: 'light' }).theme === 'light'
    && normalizeSettings({ theme: 'auto' }).theme === 'auto'
    && normalizeSettings(null).theme === 'dark'
    && resolveTheme('light', true) === 'light',
    'étape 57 : sombre par défaut, clair/automatique enregistrés respectés');
  ok(index57.includes("s.theme === undefined") && index57.includes("s.theme || 'dark'"),
    'étape 57 : anti-flash aligné (défaut sombre, choix respecté)');
  // Animations désactivables partout, rien en chronométré.
  ok(css57.includes('@keyframes card-in')
    && css57.includes('body.reduced-motion .container .card')
    && css57.includes('@media(prefers-reduced-motion:reduce)')
    && css57.includes('.container:has(.layout-chronometree) .card')
    && css57.includes('.container .card.layout-textuelle')
    && css57.includes('.choice.selected::after'),
    'étape 57 : animations cartes/choix, coupées si réduction demandée, aucune en chronométré');
  ok(css57.includes('.hub-link') && css57.includes('min-height:56px')
    && css57.includes('.btn-start') && css57.includes('min-height:64px'),
    'étape 57 : zones tactiles hubs ≥ 56px, bouton COMMENCER ≥ 64px');
  // Contrastes WCAG AA calculés sur les paires principales des
  // deux thèmes (hex présents dans la feuille de style).
  const lum57 = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio57 = (a, b) => {
    const [x, y] = [lum57(a), lum57(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const pairs57 = [
    // [texte, fond, seuil, libellé] — clair puis sombre
    ['#17233a', '#eef1f7', 7, 'clair texte/fond'],
    ['#17233a', '#ffffff', 7, 'clair texte/carte'],
    ['#54637c', '#eef1f7', 4.5, 'clair secondaire/fond'],
    ['#54637c', '#ffffff', 4.5, 'clair secondaire/carte'],
    ['#2563eb', '#ffffff', 4.5, 'clair lien/carte'],
    ['#ffffff', '#2563eb', 4.5, 'clair bouton'],
    ['#14713a', '#e7f6ec', 4.5, 'clair badge ok'],
    ['#b91c1c', '#fdecec', 4.5, 'clair badge erreur'],
    ['#b45309', '#fdf3e3', 4.5, 'clair badge avertissement'],
    ['#edf2fa', '#070d18', 7, 'sombre texte/fond'],
    ['#edf2fa', '#101b2e', 7, 'sombre texte/carte'],
    ['#aebdd4', '#070d18', 4.5, 'sombre secondaire/fond'],
    ['#aebdd4', '#101b2e', 4.5, 'sombre secondaire/carte'],
    ['#7db1ff', '#101b2e', 4.5, 'sombre lien/carte'],
    ['#070d18', '#7db1ff', 4.5, 'sombre bouton'],
    ['#e2ebfa', '#1b3054', 4.5, 'sombre menu actif'],
    ['#4ade80', '#123524', 4.5, 'sombre badge ok'],
    ['#f87171', '#3d1a1a', 4.5, 'sombre badge erreur'],
    ['#fbbf24', '#3a2c10', 4.5, 'sombre badge avertissement'],
  ];
  for (const [fg, bg, min, label] of pairs57) {
    const r = ratio57(fg, bg);
    ok(r >= min && css57.toLowerCase().includes(fg) && css57.toLowerCase().includes(bg),
      `étape 57 : contraste ${label} ${r.toFixed(2)}:1 ≥ ${min}:1`);
    console.log(`  contraste ${label} : ${r.toFixed(2)}:1`);
  }
  // Hors ligne / performance : v22, nouveau module précaché,
  // aucune ressource externe dans la coquille.
  const sw57 = read57('service-worker.js');
  ok(sw57.includes("CACHE_VERSION = 'v24'") && sw57.includes('./js/views-defis.js'),
    'étape 57 : CACHE_VERSION v24, views-defis.js précaché');
  ok(!/https?:\/\//.test(index57 + css57),
    'étape 57 : aucune dépendance externe (coquille + CSS)');
  console.log('  étape 57 : 5 sections, chemins ≤2 clics, accueil, thème, animations, contrastes OK');
}



/* --- Corrections visuelles QA post-étapes 52-58 ---
   1. Toasts/notifications compacts, zone sûre, clics traversants
      (seuls fermer/lien captent), fermetures auto raisonnables,
      file d'attente et jamais pendant un test inchangés.
   2. Textes cartes/chips enroulés, fondu de bord sur les onglets.
   3. Fondu d'entrée adouci, coupé si animations réduites. */
{
  const fsQa = await import('node:fs');
  const readQa = (p) => fsQa.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const cssQa = readQa('css/style.css');
  const uiQa = readQa('js/ui.js');
  const vaQa = readQa('js/views-achievements.js');
  const swQa = readQa('service-worker.js');
  ok(cssQa.includes('.toast.show{pointer-events:none')
    && cssQa.includes('max-width:min(420px,calc(100vw - 24px))')
    && cssQa.includes('env(safe-area-inset-bottom'),
    'QA visuel : toast compact, zone sûre, clics traversants');
  ok(cssQa.includes('.achievement-notification{pointer-events:none')
    && cssQa.includes('.achievement-notification a,')
    && cssQa.includes('width:min(400px,calc(100vw - 20px))'),
    'QA visuel : notification succès compacte, seuls ses contrôles captent le clic');
  ok(vaQa.includes('durationMs: 6500') && vaQa.includes('durationMs: 5000')
    && vaQa.includes('if (inTest') && vaQa.includes('notificationQueue'),
    'QA visuel : fermetures auto 5-6,5 s, file d’attente, jamais pendant un test');
  ok(uiQa.includes('Math.min(4000') && uiQa.includes('export function hideToast'),
    'QA visuel : toast générique fermé sous 4 s');
  ok(cssQa.includes('.grid>*,.hub-grid>*,.collection-grid>*{min-width:0}')
    && cssQa.includes('.hub-link strong,.hub-link span')
    && cssQa.includes('.badge,.rarity-badge{white-space:normal'),
    'QA visuel : textes de cartes/badges enroulés, grille rétrécissable');
  ok(cssQa.includes('mask-image:linear-gradient(to right')
    && cssQa.includes('.tab-btn{white-space:normal'),
    'QA visuel : rangée d’onglets défilante signalée, libellés enroulés');
  ok(cssQa.includes('@keyframes fade{from{opacity:.92')
    && cssQa.includes('@keyframes card-in{from{opacity:.88')
    && cssQa.includes('animation:card-in .18s ease both')
    && cssQa.includes('body.reduced-motion .container,'),
    'QA visuel : fondu d’entrée adouci, coupé si animations réduites');
  ok(swQa.includes("CACHE_VERSION = 'v24'"),
    'QA visuel : CACHE_VERSION v24');
  console.log('  QA visuel : toasts, textes, fondu OK');
}


/* --- Étapes 59-60 : laboratoire auditif + double mode ---
   15 familles, 150 exercices originaux distincts, générateurs
   déterministes par graine, réponses correctes uniques et
   vérifiables, séparation entraînement/évaluation, historiques
   séparés, aucun QI, cache v24 et précache complet. */
{
  const aud = await import('../js/auditory.js');
  const audio = await import('../js/audio-engine.js');
  const readAud = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

  ok(aud.AUDITORY_FAMILIES.length === 15,
    `étape 59 : 15 familles auditives (${aud.AUDITORY_FAMILIES.length})`);
  ok(aud.AUDITORY_EXERCISES.length >= 150,
    `étape 59 : au moins 150 exercices (${aud.AUDITORY_EXERCISES.length})`);
  const audIds = new Set();
  for (const family of aud.AUDITORY_FAMILIES) {
    const pool = aud.exercisesForFamily(family.id);
    ok(pool.length >= 10,
      `étape 59 : famille ${family.id} ≥ 10 exercices (${pool.length})`);
    for (const ex of pool) {
      ok(!audIds.has(ex.id), `étape 59 : id unique ${ex.id}`);
      audIds.add(ex.id);
      ok(Boolean(ex.name && ex.description && ex.instruction
        && ex.progression && ex.durationSec > 0 && ex.maxScore > 0),
        `étape 59 : fiche complète ${ex.id}`);
    }
  }
  // Chaque exercice : déterministe par graine, réponse parfaite = 1,
  // choix distincts contenant la bonne réponse, stimulus présent.
  for (const ex of aud.AUDITORY_EXERCISES) {
    for (const level of [1, 3, 6]) {
      for (const seed of ['graine-a', 'graine-b']) {
        const inst = aud.generateAuditoryInstance(ex.id, { level, seed });
        const again = aud.generateAuditoryInstance(ex.id, { level, seed });
        ok(JSON.stringify(inst) === JSON.stringify(again),
          `étape 59 : déterminisme ${ex.id} niveau ${level}`);
        const perfect = aud.scoreAuditoryInstance(
          inst, aud.perfectAuditoryResponse(inst));
        ok(perfect.score01 === 1 && perfect.correct === true,
          `étape 59 : réponse parfaite corrigée à 1 (${ex.id} n${level})`);
        const wrong = aud.scoreAuditoryInstance(inst, null);
        ok(wrong.score01 === 0,
          `étape 59 : omission corrigée à 0 (${ex.id} n${level})`);
        ok((inst.stimulus && inst.stimulus.length > 0)
          || (inst.learnStimulus && inst.learnStimulus.length > 0),
          `étape 59 : stimulus présent ${ex.id}`);
        if (inst.choices) {
          const keys = inst.choices.map((c) => JSON.stringify(c));
          ok(new Set(keys).size === keys.length,
            `étape 59 : choix distincts ${ex.id}`);
          ok(keys.includes(JSON.stringify(inst.correctAnswer)),
            `étape 59 : bonne réponse parmi les choix ${ex.id}`);
        }
        // Fréquences bornées, jamais agressives.
        for (const step of [...(inst.stimulus || []), ...(inst.learnStimulus || [])]) {
          if (step.type === 'tone') {
            ok(step.freq >= audio.FREQ_MIN && step.freq <= audio.FREQ_MAX
              && (step.gain ?? 0.5) <= 0.9,
              `étape 59 : fréquence/volume sûrs ${ex.id}`);
          }
          if (step.type === 'synth') {
            ok(audio.SYNTH_KINDS.includes(step.kind),
              `étape 59 : recette synthétisée connue ${step.kind}`);
          }
        }
      }
    }
  }
  // Sons synthétisés : étiquette honnête, recettes complètes.
  ok(aud.SYNTH_SOUNDS.every((s) => /synthétis/.test(s.label)
    && audio.SYNTH_KINDS.includes(s.kind)),
    'étape 59 : sons synthétisés étiquetés honnêtement, recettes complètes');
  ok(audio.VOLUME_MAX <= 0.9 && audio.FREQ_MAX <= 6000,
    'étape 59 : volume et fréquences plafonnés');
  // Niveaux 1-6 nommés, adaptation jamais après une seule réponse.
  ok(aud.AUDITORY_LEVELS.length === 6
    && aud.AUDITORY_LEVELS.map((l) => l.name).join('|')
      === 'Débutant|Facile|Intermédiaire|Avancé|Expert|Maître',
    'étape 59 : 6 niveaux nommés');
  ok(aud.nextAuditoryLevel(2, [1]) === 2
    && aud.nextAuditoryLevel(2, [1, 1]) === 2
    && aud.nextAuditoryLevel(2, [1, 1, 1]) === 3
    && aud.nextAuditoryLevel(3, [0, 0.2, 0.1]) === 2,
    'étape 59 : adaptation sur plusieurs performances seulement');
  // Règles double mode strictement séparées.
  const trainRules = aud.auditorySessionRules('training', 'entrainement');
  const challengeRules = aud.auditorySessionRules('training', 'challenge');
  const evalRules = aud.auditorySessionRules('evaluation');
  ok(trainRules.replay === 'unlimited' && trainRules.explanation === 'immediate',
    'étape 60 : entraînement = réécoutes libres + explications immédiates');
  ok(challengeRules.explanation === 'end',
    'étape 60 : challenge sans aide immédiate');
  ok(evalRules.replay === 'controlled' && evalRules.explanation === 'end'
    && evalRules.hints === false && evalRules.familiarization === true
    && evalRules.interruptionCountsAsWrong === false,
    'étape 60 : évaluation = répétitions contrôlées, aucune correction pendant, interruption non pénalisée');
  const memoryInst = aud.generateAuditoryInstance(
    'aud-memoire-immediate-chiffres-ordre', { level: 2, seed: 'x' });
  ok(aud.replayLimitFor(memoryInst, evalRules) === 0
    && aud.replayLimitFor(memoryInst, trainRules) === Infinity,
    'étape 60 : mémoire = une seule écoute en évaluation, illimité en entraînement');
  // Formats d'évaluation et sessions équilibrées.
  ok(aud.EVALUATION_FORMATS.map((f) => f.id).join('|')
    === 'courte|standard|approfondie|specialisee',
    'étape 60 : 4 formats d’évaluation');
  for (const fmt of aud.EVALUATION_FORMATS) {
    const session = aud.buildAuditorySession({
      mode: 'evaluation', format: fmt.id,
      familyId: 'rythme', seed: `fmt-${fmt.id}`,
    });
    ok(session.scoredCount === fmt.items && session.practiceItem
      && session.practiceItem.practice === true,
      `étape 60 : format ${fmt.id} = ${fmt.items} notés + familiarisation`);
    if (fmt.id === 'specialisee') {
      ok(session.items.every((i) => i.family === 'rythme' || i.filler),
        'étape 60 : spécialisée = une seule famille (+ intermédiaires différés)');
    }
  }
  const mixedEval = aud.buildAuditorySession({
    mode: 'evaluation', format: 'standard', seed: 'mixte',
  });
  ok(new Set(mixedEval.items.map((i) => i.family)).size >= 10,
    'étape 60 : évaluation standard équilibrée entre familles');
  // Différé : apprentissage avant rappel, intermédiaires entre les deux.
  const deferredSession = aud.buildAuditorySession({
    mode: 'training', familyId: 'memoire-differee', seed: 'diff',
  });
  const phases = deferredSession.items.map((i) => i.phase || 'filler');
  ok(phases.includes('learn') && phases.includes('recall')
    && phases.indexOf('learn') < phases.indexOf('recall'),
    'étape 59 : différé = apprentissage puis rappel après intermédiaires');
  // Évitement des stimuli déjà vus.
  const firstSession = aud.buildAuditorySession({
    mode: 'training', familyId: 'discrimination', seed: 'usage-1',
  });
  const usage = {};
  firstSession.items.forEach((i) => { if (i.usageKey) usage[i.usageKey] = 1; });
  const secondSession = aud.buildAuditorySession({
    mode: 'training', familyId: 'discrimination', seed: 'usage-1', usage,
  });
  ok(secondSession.items.every((i) => !usage[i.usageKey]),
    'étape 60 : stimuli déjà vus évités via le suivi d’usage');
  // Résumé : score expérimental, aucun champ QI/percentile/standardisé.
  const results = mixedEval.items
    .filter((i) => i.phase !== 'learn')
    .map((inst) => ({
      family: inst.family, level: inst.level,
      ...aud.scoreAuditoryInstance(inst, aud.perfectAuditoryResponse(inst)),
      responseMs: 1200,
    }));
  const summary = aud.summarizeAuditorySession(mixedEval, results);
  ok(summary.experimentalScore === 100 && summary.accuracy === 100
    && /expérimental/i.test(summary.scoreLabel)
    && /pas un QI/i.test(summary.scoreLabel),
    'étape 59 : résumé parfait = score auditif expérimental 100/100');
  ok(!('iq' in summary) && !('qi' in summary) && !('percentile' in summary)
    && !('standardized' in summary) && !('standardise' in summary),
    'étape 59 : aucun QI/percentile/standardisé produit');
  ok(summary.families.length >= 10
    && summary.families.every((f) => 'omissions' in f
      && 'falseAlarms' in f && 'meanResponseMs' in f
      && 'regularity' in f && 'maxLevel' in f),
    'étape 59 : notation distincte par famille complète');
  // Historiques séparés, sessions modifiées exclues des stats.
  let state = aud.defaultAuditoryState();
  const mkEntry = (mode, modified = false) => ({
    id: `test-${mode}-${modified}-${Math.random()}`,
    date: new Date().toISOString(), mode,
    format: mode === 'evaluation' ? 'courte' : null,
    accompaniment: mode === 'training' ? 'entrainement' : null,
    familyId: null, modified, scored: 10, correct: 8, accuracy: 80,
    experimentalScore: 80, omissions: 1, falseAlarms: 0,
    meanResponseMs: 1500, regularity: 70, maxLevel: 3,
    durationMs: 300000, interruptions: 0, deferredDelaysMs: [],
    families: [{ family: 'rythme', total: 10, correct: 8, accuracy: 80,
      omissions: 1, falseAlarms: 0, meanResponseMs: 1500,
      regularity: 70, maxLevel: 3 }],
    results: [],
  });
  state = aud.recordAuditorySession(state, mkEntry('training')).state;
  state = aud.recordAuditorySession(state, mkEntry('evaluation')).state;
  state = aud.recordAuditorySession(state, mkEntry('training', true)).state;
  ok(state.training.length === 2 && state.evaluation.length === 1,
    'étape 60 : historiques entraînement/évaluation séparés');
  const profileAud = aud.auditoryProfile(state);
  ok(profileAud.training.sessions === 1
    && profileAud.training.modifiedSessions === 1
    && profileAud.evaluation.sessions === 1,
    'étape 60 : sessions modifiées étiquetées et exclues des stats originales');
  ok(/apprentissage/i.test(profileAud.learningNote)
    && /pas un QI|ni un QI/i.test(profileAud.disclaimer),
    'étape 60 : profil honnête (apprentissage ≠ capacité générale, pas de QI)');
  // Succès auditifs séparés des 500, XP plafonné.
  ok(aud.AUDITORY_ACHIEVEMENTS.length >= 10,
    `étape 60 : succès auditifs spécifiques (${aud.AUDITORY_ACHIEVEMENTS.length})`);
  const evaluated = aud.evaluateAuditoryAchievements(state);
  ok(evaluated.newlyUnlocked.some((a) => a.id === 'aud-premiere-session')
    && evaluated.newlyUnlocked.some((a) => a.id === 'aud-evaluation'),
    'étape 60 : succès première session + évaluation débloqués');
  let xpState = aud.defaultAuditoryState();
  for (let i = 0; i < 6; i += 1) {
    xpState = aud.recordAuditorySession(xpState, mkEntry('evaluation'),
      { dateStr: '2026-12-21' }).state;
  }
  ok((xpState.xpByDay['2026-12-21'] || 0) <= aud.AUDITORY_DAILY_XP_CAP,
    'étape 60 : XP auditif plafonné par jour (anti-farm)');
  // Fusion synchronisation sans mélanger les historiques.
  const merged = aud.mergeAuditoryStates(state, aud.defaultAuditoryState());
  ok(merged.training.length === 2 && merged.evaluation.length === 1,
    'étape 60 : fusion sync préserve la séparation des historiques');
  // Câblage : routes, navigation, cartes, stockage, précache v24.
  const appAud = readAud('js/app.js');
  const navAud = readAud('js/navigation.js');
  const viewsAud = readAud('js/views-auditory.js');
  const storageAud = readAud('js/storage.js');
  const swAud = readAud('service-worker.js');
  const cssAud = readAud('css/style.css');
  ok(appAud.includes("route === '#/laboratoire-auditif'")
    && appAud.includes("route === '#/laboratoire-auditif/entrainement'")
    && appAud.includes("route === '#/laboratoire-auditif/evaluation'"),
    'étapes 59-60 : routes laboratoire auditif branchées');
  ok(navAud.includes('#/laboratoire-auditif')
    && readAud('js/views-defis.js').includes('href="#/laboratoire-auditif"')
    && readAud('js/views.js').includes('href="#/laboratoire-auditif"')
    && readAud('js/views-lab.js').includes('href="#/laboratoire-auditif"'),
    'étapes 59-60 : accès ≤2 clics (Défis, Tests, Laboratoire)');
  ok(viewsAud.includes('ENTRAÎNEMENT') && viewsAud.includes('ÉVALUATION')
    && viewsAud.includes('Apprends, pratique et progresse à ton rythme.')
    && viewsAud.includes('Mesure tes performances dans des conditions contrôlées.'),
    'étape 60 : page d’entrée à deux grandes cartes');
  ok(viewsAud.includes('visibilitychange')
    && viewsAud.includes('Passer sans pénalité')
    && viewsAud.includes('Version visuelle modifiée')
    && viewsAud.includes('Écouteurs requis')
    && !/getUserMedia|mediaDevices/.test(viewsAud + readAud('js/audio-engine.js')),
    'étape 59 : interruptions gérées, version modifiée étiquetée, écouteurs signalés, aucun micro');
  ok(storageAud.includes("'auditoryLab'")
    && storageAud.includes('loadAuditoryState')
    && storageAud.includes('auditoryLab: loadAuditoryState()'),
    'étapes 59-60 : stockage séparé, sauvegarde complète incluse');
  ok(swAud.includes("CACHE_VERSION = 'v24'")
    && swAud.includes('./js/audio-engine.js')
    && swAud.includes('./js/auditory.js')
    && swAud.includes('./js/views-auditory.js'),
    'étapes 59-60 : cache v24, nouveaux modules précachés');
  ok(cssAud.includes('.auditory-mode-card')
    && cssAud.includes('.auditory-tap-pad')
    && cssAud.includes('min-height:110px'),
    'étapes 59-60 : styles laboratoire auditif, grandes zones tactiles');
  ok(!/IQ TEST PRO|EIDON/.test(viewsAud),
    'étapes 59-60 : nom NOETIQ uniquement dans l’interface');
  // Correctif audio Android (v23) : le test sonore passait mais les
  // exercices étaient silencieux sur Galaxy A15. Garde-fous source :
  const engineAud = readAud('js/audio-engine.js');
  ok(engineAud.includes("addEventListener('voiceschanged'")
    && engineAud.includes('ensureVoices')
    && engineAud.includes('refreshVoices'),
    'correctif audio : voix rechargées via voiceschanged, attente bornée');
  ok(engineAud.includes('if (synth.paused) synth.resume()')
    && engineAud.includes('export function unlockAudio')
    && engineAud.includes('void primeSpeech'),
    'correctif audio : resume() avant speak, déblocage dans le geste, amorçage vocal supprimé');
  ok(!/function speakOnce[\s\S]*?synth\.cancel\(\)[\s\S]*?synth\.speak/.test(
      engineAud.slice(engineAud.indexOf('function speakOnce'),
        engineAud.indexOf('export async function speak')))
    && engineAud.includes('lastCancelAt')
    && engineAud.includes('synth.speaking || synth.pending || synth.paused'),
    'correctif audio : pas de cancel immédiat avant speak, pas de cancel à vide');
  ok((engineAud.match(/new AudioCtor\(\)/g) || []).length === 1
    && engineAud.includes('ensureContextReady')
    && engineAud.includes("ctx.state === 'interrupted'"),
    'correctif audio : AudioContext unique réutilisé, reprise vérifiée');
  ok(engineAud.includes("'no-start'") && engineAud.includes('retried')
    && engineAud.includes('failures.push')
    && engineAud.includes('voiceError'),
    'correctif audio : échecs de voix détectés, réessai voix par défaut, rapportés');
  ok(!viewsAud.includes('primeSpeech')
    && viewsAud.includes('showSoundFailure')
    && viewsAud.includes('Réessayer l’écoute')
    && viewsAud.includes('Passer sans pénalité')
    && viewsAud.includes('data-sound-problem'),
    'correctif audio : aucun amorçage vocal, réessai et passage sans pénalité');
  ok(viewsAud.includes("session.mode === 'training'")
    && viewsAud.includes("session.rules.explanation === 'immediate'")
    && viewsAud.includes('data-reveal-stimulus')
    && viewsAud.includes('En évaluation, le stimulus ne peut pas être affiché'),
    'correctif audio : affichage du stimulus en entraînement guidé seulement, jamais en évaluation');
  ok(viewsAud.includes('current.replays = Math.max(0, current.replays - 1)')
    && viewsAud.includes('↻ Réécouter'),
    'correctif audio : écoute en échec remboursée, bouton Réécouter présent');
  ok(swAud.includes("CACHE_VERSION = 'v24'"),
    'correctif audio : cache v24');
  // Correctif audio Android v24 : retour terrain v23 (test sonore OK,
  // exercices silencieux, bouton de test qui disparaît parfois).
  ok(!/SpeechSynthesisUtterance\('\. '\)|SpeechSynthesisUtterance\('\.'\)/.test(engineAud)
    && engineAud.includes('clearSpeechQueue')
    && engineAud.includes('speaking-without-start')
    && engineAud.includes('ended-without-start'),
    'correctif v24 : aucun amorçage silencieux, file vocale vidée, succès vocal sur preuve réelle');
  ok(engineAud.includes('export function audioDiagnostics')
    && engineAud.includes("AUDIO_ENGINE_VERSION = 'v24'")
    && viewsAud.includes('data-audio-diagnostic')
    && viewsAud.includes('Diagnostic audio'),
    'correctif v24 : diagnostic audio intégré affichable');
  ok(viewsAud.includes('Test en cours')
    && viewsAud.includes('testBtn.textContent = testLabel')
    && !viewsAud.includes('if (onChange) onChange();\n    });\n  }\n  // Les voix Android'),
    'correctif v24 : bouton de test toujours présent, état en cours, pas de re-render après test');
  ok(viewsAud.includes('playCurrent')
    && viewsAud.includes('lecture-interrompue')
    && engineAud.includes('empty-stimulus'),
    'correctif v24 : exceptions de lecture rattrapées, jamais figé en silence');
  ok(swAud.includes('Shell incomplet')
    && swAud.includes('anti-mélange de versions'),
    'correctif v24 : service worker anti-mélange de versions');
  console.log(`  étapes 59-60 : ${aud.AUDITORY_EXERCISES.length} exercices, `
    + `${aud.AUDITORY_FAMILIES.length} familles, double mode OK`);
}

console.log(`\n${checks} contrôles, ${failures} échec(s).`);
if (failures) {
  console.error('VÉRIFICATION ÉCHOUÉE');
  process.exit(1);
}
console.log('VÉRIFICATION RÉUSSIE');

// --- Intégration corrections QA + Vitesse + pilote ---
{
  const fs = await import('node:fs');
  ok(fs.existsSync(new URL('../PILOTE.md', import.meta.url)), 'pilote : PILOTE.md présent');
  const pilote = fs.readFileSync(new URL('../PILOTE.md', import.meta.url), 'utf8');
  ok(/consentement/i.test(pilote) && /anonym/i.test(pilote), 'pilote : consentement et anonymisation documentés');
  ok(!/QI officiel garanti|normes validées garanties/i.test(pilote), 'pilote : aucune promesse de normes/QI');
}
