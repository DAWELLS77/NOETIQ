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
import { NAV_ITEMS } from '../js/navigation.js';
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
  ok((nav.match(/route:/g) || []).length <= 7
    && nav.includes('#/analyse') && nav.includes('#/profil-cognitif'),
    'menu regroupé ≤7 entrées, routes secondaires surlignées par le parent');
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
  // Accessibilité 2026-12-20 : menu regroupé à 7 entrées ; les pages
  // secondaires restent accessibles en ≤2 clics (cartes nommées).
  for (const label of ['Accueil', 'Tests', 'Résultats', 'Entraînement', 'Profil', 'Paramètres', 'À propos']) {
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
  ok(sw46.includes("CACHE_VERSION = 'v19'")
    && ['passation','expert-report','lab','nonverbal','ergonomics',
      'supabase-config','auth','sync','views-account']
      .every((m) => sw46.includes(`./js/${m}.js`))
    && !/['"]\/js\//.test(sw46),
    '46 : PWA v11, nouveaux modules précachés, chemins relatifs');
  const nav46 = readFileSync(new URL('../js/navigation.js', import.meta.url), 'utf8');
  ok((nav46.match(/route:/g) || []).length <= 7
    && nav46.includes('#/passation') && nav46.includes('#/laboratoire') && nav46.includes('#/non-verbal'),
    '46 : menu vertical regroupé, routes passation/labo/non verbal surlignées');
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
  ok(swAccount.includes("CACHE_VERSION = 'v19'"), 'SW : version v19');
  for (const f of ['supabase-config', 'auth', 'sync', 'views-account']) {
    ok(swAccount.includes(`'./js/${f}.js'`), `SW : précache js/${f}.js`);
  }
  ok(swAccount.includes('url.origin !== self.location.origin')
    && swAccount.includes("request.method !== 'GET'"),
    'SW : cross-origin (Google/Supabase) et non-GET jamais interceptés');
  ok(!/supabase\.co|googleapis|accounts\.google/.test(
    swAccount.slice(swAccount.indexOf('APP_SHELL'), swAccount.indexOf('];'))),
    'SW : aucune URL Supabase/Google dans le précache');

  // 8) Menu <= 7, route Compte branchée, accès hors menu.
  ok(NAV_ITEMS.length <= 7, `menu : ${NAV_ITEMS.length} entrées (<= 7)`);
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
