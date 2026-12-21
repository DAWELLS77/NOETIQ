// Point d'entrée : routage par hash, préférences, lancement des tests.
import { renderNavigation } from './navigation.js';
import {
  viewHome, viewTests, viewTestDetail, viewResults, viewReport,
  viewCompare, viewProfile, viewAbout, viewAnalysis,
} from './views.js';
import { TestEngine } from './test-engine.js';
import {
  questionsForFamily, questionsForParcours, buildEvaluation,
  reserveDefinitions, performanceByDomain,
} from './questions.js';
import {
  loadProfile, loadHistory, loadQuestionUsage, migrateData, corruptedKeys,
} from './storage.js';
import { loadSettings, applySettings } from './settings.js';
import { viewSettings, viewPrivacy, viewDataManagement } from './views-privacy.js';
import { modeConfig, PARCOURS } from './config.js';
import { viewCognitiveProfile } from './views-profile.js';
import { viewTracking } from './views-tracking.js';
import { viewTraining } from './views-training.js';
import { viewExaminer } from './views-examiner.js';
import { viewEditor } from './views-editor.js';
import { viewMatrixWorkshop } from './views-matrix.js';
import { viewItemStats } from './views-stats.js';
import { viewPremium } from './views-premium.js';
import { viewParallelForms } from './views-forms.js';
import { viewMemoryAttention } from './views-memory-attention.js';
import { viewDualTask, viewDualTaskReport } from './views-dual-task.js';
import { buildDualTaskBattery } from './dual-task.js';
import { viewBehavior } from './views-behavior.js';
import { viewPassation } from './views-passation.js';
import { viewExpertReport } from './views-expert-report.js';
import { viewLab, viewLabDetail } from './views-lab.js';
import { viewNonverbal } from './views-nonverbal.js';
import { viewAccount } from './views-account.js';
import { viewCognitiveEvaluations } from './views-instruments.js';
import { viewImport } from './views-import.js';
import { viewAuthenticTests } from './views-authentic.js';
import { viewInstrumentComparison } from './views-comparison.js';
import { viewScientificDashboard } from './scientific-dashboard.js';
import { handleAuthCallback } from './auth.js';
import { syncAfterEvaluation } from './sync.js';
import { buildNonverbalBattery } from './nonverbal.js';
import { buildParallelForm, formHistoryMetadata } from './parallel-forms.js';
import { buildMemoryAttentionBattery } from './questions.js';
import { evaluationById } from './config.js';
import { loadCustomStore } from './custom-questions.js';
import { banks } from './questions.js';
import { sessionLaunchPlan, buildExaminerQuestions, markSessionDone } from './examiner.js';
import { toast, hideToast, enhanceTables } from './ui.js';
import {
  viewCollection, evaluateAchievementsNow, flushPendingNotifications,
  setAchievementsInTest,
} from './views-achievements.js';
import { viewDefis } from './views-defis.js';
import {
  viewAuditory, viewAuditoryTraining, viewAuditoryEvaluation,
} from './views-auditory.js';
import './pwa.js'; // PWA : service worker + notification de mise à jour (étape 24)

const container = document.getElementById('contenu');
let activeEngine = null;

export function applyPreferences() {
  const profile = loadProfile();
  // Étape 21 : thème (auto/clair/sombre), taille de texte, contraste,
  // langage simple, animations (choix manuel OU système).
  applySettings(loadSettings());
  document.body.classList.toggle('child-mode', profile.mode === 'child');
  // Parcours Enfant : le compte (adultes) est masqué, y compris le
  // lien « Compte » du pied de page injecté ci-dessous.
  const accountFooterLink = document.querySelector('.footer a[href="#/compte"]');
  if (accountFooterLink) accountFooterLink.hidden = profile.mode === 'child';
  // Correction QA : hauteur réelle de l'en-tête sticky (varie avec la
  // taille de texte) pour que minuteur/progression ne passent jamais
  // dessous. Repli CSS : 64px.
  const topbar = document.querySelector('.topbar');
  if (topbar && topbar.offsetHeight) {
    document.documentElement.style.setProperty(
      '--topbar-h', `${topbar.offsetHeight}px`);
  }
}

function navigate(route) {
  // Compte/synchronisation : toutes les fins d'évaluation passent par
  // une navigation vers un rapport. On déclenche donc ici, en un seul
  // point, la synchronisation post-évaluation — sans jamais bloquer ni
  // retarder l'affichage du rapport. syncAfterEvaluation ne fait rien
  // si le compte n'est pas configuré/connecté, si le consentement n'a
  // pas été donné ou si la synchronisation automatique est désactivée.
  if (/^#\/(rapport|rapport-expert)\//.test(route) ||
      route.startsWith('#/double-tache/rapport/')) {
    try {
      Promise.resolve(syncAfterEvaluation()).catch(() => { /* silencieux */ });
    } catch { /* silencieux : le rapport prime */ }
  }
  if (location.hash === route) render();
  else location.hash = route;
}

function stopEngine() {
  if (activeEngine) {
    // Laboratoire (correction QA) : quitter par la navigation après
    // des réponses conserve les exercices faits, comme le bouton
    // « Quitter la série » — enregistrement silencieux, la page de
    // destination s'affiche normalement avec des stats à jour.
    const partial = typeof activeEngine.takePartialSummary === 'function'
      ? activeEngine.takePartialSummary() : null;
    const onPartial = activeEngine.onPartialExit;
    activeEngine.destroy();
    activeEngine = null;
    if (partial && typeof onPartial === 'function') {
      onPartial(partial, { silent: true });
    }
  }
}

function startTest({ session = null, testId = null, family = null, parcours = null, evaluation = null }) {
  stopEngine();
  const profile = loadProfile();
  const mode = session ? session.mode : profile.mode;
  const cfg = modeConfig(mode);
  const difficultyMode = session
    ? (session.difficultyMode || 'standard')
    : (profile.difficultyMode || 'standard');
  const selectionOptions = {
    difficultyMode,
    usage: loadQuestionUsage(),
    performance: performanceByDomain(loadHistory()),
    // Étape 26 : questions personnalisées dans les évaluations
    // uniquement si l'utilisateur l'a explicitement activé.
    includeCustom: loadCustomStore().includeInEvaluations === true,
  };
  const reserveFor = (questions) => (difficultyMode === 'adaptive'
    ? reserveDefinitions(mode, difficultyMode, new Set(questions.map((q) => q.id)), selectionOptions.includeCustom)
    : []);
  let engine;
  if (session) {
    engine = new TestEngine({
      container,
      testId: session.testId,
      title: session.title,
      kind: session.kind,
      mode,
      questions: session.questions,
      timeLimitMin: Math.ceil(session.remainingSec / 60),
      allowBack: session.allowBack,
      session,
      difficultyMode,
      reserve: reserveFor(session.questions),
      sectionStarts: session.sectionStarts || [],
      practiceCount: session.practiceCount || 0,
      evaluation: session.evaluation || null,
      passation: session.passation || null,
      lockAnswers: session.lockAnswers === true,
      onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
      onExit: () => { activeEngine = null; navigate(session.passation ? '#/passation' : '#/tests'); },
    });
  } else if (family) {
    const questions = questionsForFamily(family.id, mode, selectionOptions);
    if (!questions.length) { toast('Aucune question disponible pour ce test.'); return; }
    engine = new TestEngine({
      container,
      testId,
      title: family.name,
      kind: 'family',
      mode,
      questions,
      timeLimitMin: family.timeLimitMin * cfg.timeFactor,
      allowBack: difficultyMode === 'adaptive' ? false : family.allowBack,
      difficultyMode,
      reserve: reserveFor(questions),
      onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
      onExit: () => { activeEngine = null; navigate('#/tests'); },
    });
  } else if (parcours) {
    const questions = questionsForParcours(parcours, mode, selectionOptions);
    if (!questions.length) { toast('Aucune question disponible pour ce parcours.'); return; }
    engine = new TestEngine({
      container,
      testId,
      title: `Parcours ${parcours.name}`,
      kind: 'parcours',
      mode,
      questions,
      timeLimitMin: parcours.timeLimitMin * cfg.timeFactor,
      allowBack: difficultyMode === 'adaptive' ? false : parcours.allowBack,
      difficultyMode,
      reserve: reserveFor(questions),
      onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
      onExit: () => { activeEngine = null; navigate('#/tests'); },
    });
  } else if (evaluation) {
    const built = buildEvaluation(evaluation, mode, selectionOptions);
    if (!built.questions.length) { toast('Aucune question disponible pour cette évaluation.'); return; }
    engine = new TestEngine({
      container,
      testId,
      title: evaluation.name,
      kind: 'evaluation',
      mode,
      questions: built.questions,
      timeLimitMin: evaluation.timeLimitMin * cfg.timeFactor,
      allowBack: difficultyMode === 'adaptive' ? false : evaluation.allowBack,
      difficultyMode,
      reserve: reserveFor(built.questions),
      sectionStarts: built.sectionStarts,
      practiceCount: built.practiceCount,
      evaluation: {
        id: evaluation.id, name: evaluation.name, estimatedMin: evaluation.estimatedMin,
      },
      onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
      onExit: () => { activeEngine = null; navigate('#/tests'); },
    });
  } else {
    return;
  }
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/tests');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

/* Étape 20 : lancement d'une session préparée par l'examinateur.
   L'entrée d'historique porte source:'examiner' (entryMeta) pour la
   comparabilité (étape 18). Outil expérimental, pas une certification. */
function startExaminerSession(session) {
  stopEngine();
  const plan = sessionLaunchPlan(session);
  const usage = loadQuestionUsage();
  const performance = performanceByDomain(loadHistory());
  let built;
  if (plan.customModules || session.evaluationId) {
    built = buildExaminerQuestions(session, { usage, performance });
  } else if (session.parcoursId) {
    const parcours = PARCOURS.find((x) => x.id === session.parcoursId);
    built = { questions: parcours ? questionsForParcours(parcours, session.mode,
      { difficultyMode: session.difficultyMode, usage, performance }) : [],
      sectionStarts: [], practiceCount: 0, evaluation: null };
  } else if (session.familyId) {
    built = { questions: questionsForFamily(session.familyId, session.mode,
      { difficultyMode: session.difficultyMode, usage, performance }),
      sectionStarts: [], practiceCount: 0, evaluation: null };
  } else {
    built = buildExaminerQuestions(session, { usage, performance });
  }
  if (!built.questions.length) { toast('Aucune question disponible pour cette session.'); return; }
  const engine = new TestEngine({
    container,
    testId: plan.testId,
    title: plan.title,
    kind: plan.kind,
    mode: plan.mode,
    questions: built.questions,
    timeLimitMin: plan.durationMin,
    allowBack: plan.allowBack,
    difficultyMode: plan.difficultyMode,
    reserve: plan.difficultyMode === 'adaptive'
      ? reserveDefinitions(plan.mode, plan.difficultyMode, new Set(built.questions.map((q) => q.id))) : [],
    sectionStarts: built.sectionStarts || [],
    practiceCount: built.practiceCount || 0,
    evaluation: built.evaluation || null,
    entryMeta: plan.entryMeta,
    onFinish: (entry) => {
      activeEngine = null;
      markSessionDone(session.id, entry.id);
      navigate(`#/rapport/${entry.id}`);
    },
    onExit: () => { activeEngine = null; navigate('#/examinateur'); },
  });
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/examinateur');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

/* Étape 33 : forme parallèle A-D (difficulté standard forcée, banque
   officielle uniquement, forme enregistrée dans l'historique). */
function startParallelForm({ formId, evaluationId, mode }) {
  stopEngine();
  const evaluation = evaluationById(evaluationId);
  if (!evaluation) { toast('Évaluation introuvable pour cette forme.'); return; }
  let built;
  try { built = buildParallelForm({ formId, evaluationId, mode }); }
  catch (err) { toast(err && err.message ? err.message : 'Forme indisponible.'); return; }
  const engine = new TestEngine({
    container, testId: evaluationId,
    title: `${evaluation.name} — forme ${formId}`,
    kind: 'evaluation', mode, questions: built.questions,
    timeLimitMin: evaluation.timeLimitMin * modeConfig(mode).timeFactor,
    allowBack: evaluation.allowBack, difficultyMode: 'standard', reserve: [],
    sectionStarts: built.sectionStarts, practiceCount: built.practiceCount,
    evaluation: { id: evaluation.id, name: evaluation.name, estimatedMin: evaluation.estimatedMin },
    entryMeta: formHistoryMetadata(built),
    onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
    onExit: () => { activeEngine = null; navigate('#/formes'); },
  });
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/formes');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

/* Étapes 34-35 : batterie Mémoire & attention (rappel différé inclus). */
function startMemoryAttention() {
  stopEngine();
  const profile = loadProfile();
  const mode = profile.mode;
  const built = buildMemoryAttentionBattery(mode);
  if (!built.questions.length) { toast('Batterie indisponible.'); return; }
  const engine = new TestEngine({
    container, testId: 'memoire-attention',
    title: 'Batterie Mémoire & attention',
    kind: 'battery', mode, questions: built.questions,
    timeLimitMin: mode === 'child' ? 30 : 25,
    allowBack: false, difficultyMode: 'standard', reserve: [],
    entryMeta: { deferredGroup: built.deferredGroup },
    onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
    onExit: () => { activeEngine = null; navigate('#/memoire-attention'); },
  });
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/memoire-attention');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

/* Étape 37 : batterie double tâche expérimentale (hors indice). */
function startDualTask() {
  stopEngine();
  const mode = loadProfile().mode;
  const built = buildDualTaskBattery(mode);
  if (!built.questions.length) { toast('Batterie double tâche indisponible.'); return; }
  const engine = new TestEngine({
    container, testId: 'double-tache',
    title: 'Double tâche (expérimental)', kind: 'dual-task', mode,
    questions: built.questions, entryMeta: built.entryMeta,
    ...built.engineOptions,
    onFinish: (entry) => { activeEngine = null; navigate(`#/double-tache/rapport/${entry.id}`); },
    onExit: () => { activeEngine = null; navigate('#/double-tache'); },
  });
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/double-tache');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

/* Étape 41 : passation complète en 5 phases (configuration choisie,
   verrouillage explicite enregistré). Expérience indépendante. */
function startPassation({ configId, evaluationId, lockAnswers, comprehension }) {
  stopEngine();
  const evaluation = evaluationById(evaluationId);
  if (!evaluation) { toast('Configuration de passation introuvable.'); return; }
  const profile = loadProfile();
  const mode = profile.mode;
  const difficultyMode = profile.difficultyMode || 'standard';
  const built = buildEvaluation(evaluation, mode, {
    difficultyMode, usage: loadQuestionUsage(),
    performance: performanceByDomain(loadHistory()),
    includeCustom: loadCustomStore().includeInEvaluations === true,
  });
  if (!built.questions.length) { toast('Aucune question disponible pour cette passation.'); return; }
  const engine = new TestEngine({
    container, testId: `passation-${evaluationId}`,
    title: `Passation complète — ${evaluation.name}`,
    kind: 'evaluation', mode, questions: built.questions,
    timeLimitMin: evaluation.timeLimitMin * modeConfig(mode).timeFactor,
    allowBack: !lockAnswers && difficultyMode !== 'adaptive' && evaluation.allowBack,
    difficultyMode,
    reserve: difficultyMode === 'adaptive'
      ? reserveDefinitions(mode, difficultyMode, new Set(built.questions.map((q) => q.id))) : [],
    sectionStarts: built.sectionStarts, practiceCount: built.practiceCount,
    evaluation: { id: evaluation.id, name: evaluation.name, estimatedMin: evaluation.estimatedMin },
    passation: { configId, evaluationId, lockAnswers: Boolean(lockAnswers),
      comprehension: comprehension || null, version: 'passation-v1' },
    lockAnswers: Boolean(lockAnswers),
    onFinish: (entry) => { activeEngine = null; navigate(`#/rapport-expert/${entry.id}`); },
    onExit: () => { activeEngine = null; navigate('#/passation'); },
  });
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/passation');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

/* Étape 43 : série de laboratoire = moteur en entraînement (correction
   immédiate, aucune entrée d'évaluation) ; l'appelant enregistre le
   résumé dans l'historique laboratoire séparé. */
function startLabSeries({ title, testId, questions, timeLimitMin, onDone, onPartial }) {
  stopEngine();
  if (!questions || !questions.length) { toast('Aucun exercice disponible dans ce laboratoire.'); return; }
  const engine = new TestEngine({
    container, testId: testId || 'laboratoire', title,
    kind: 'training', mode: loadProfile().mode, questions,
    timeLimitMin: timeLimitMin || 30, allowBack: false,
    training: true,
    // Correction QA : quitter après des réponses conserve les
    // exercices faits dans l'historique laboratoire (onPartial).
    recordPartialOnExit: true,
    onFinish: (summary) => { activeEngine = null; if (onDone) onDone(summary); },
    onExit: (partial) => {
      activeEngine = null;
      if (partial && typeof onPartial === 'function') {
        onPartial(partial, { silent: false });
      } else {
        navigate('#/laboratoire');
      }
    },
  });
  engine.onPartialExit = typeof onPartial === 'function' ? onPartial : null;
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/laboratoire');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

/* Étape 44 : parcours non verbal, analysé séparément (source marquée). */
function startNonverbal() {
  stopEngine();
  const mode = loadProfile().mode;
  const built = buildNonverbalBattery(mode, { usage: loadQuestionUsage() });
  if (!built.questions.length) { toast('Parcours non verbal indisponible.'); return; }
  const engine = new TestEngine({
    container, testId: 'non-verbal',
    title: 'Raisonnement non verbal', kind: 'nonverbal', mode,
    questions: built.questions,
    timeLimitMin: mode === 'child' ? 30 : 25,
    allowBack: true, difficultyMode: 'standard', reserve: [],
    sectionStarts: built.sectionStarts, practiceCount: built.practiceCount, practiceAtStart: false,
    evaluation: { id: 'non-verbal', name: 'Raisonnement non verbal', estimatedMin: mode === 'child' ? 25 : 20 },
    entryMeta: { source: 'nonverbal', nonverbal: { version: 'nonverbal-v1', types: built.types } },
    onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
    onExit: () => { activeEngine = null; navigate('#/non-verbal'); },
  });
  activeEngine = engine;
  setAchievementsInTest(true);
  renderNavigation('#/non-verbal');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function render() {
  stopEngine();
  // Étape 58 : un rendu de page = hors test (stopEngine ci-dessus).
  // On évalue les succès sur les données réelles avant l'affichage
  // (rétroactif au premier passage), notifications après le rendu.
  // XP « évaluation terminée » seulement sur le rapport d'une
  // évaluation très récente (≤ 10 min), une fois par jour.
  setAchievementsInTest(false);
  // Étape 57 : lien profond de section (#/entrainement?section=…) —
  // la route de base pilote le rendu et le surlignage du menu, le
  // paramètre ne fait que défiler jusqu'à la section nommée après
  // le rendu. Aucune autre sémantique (données, moteur) n'en dépend.
  const rawRoute = location.hash || '#/';
  const [route, rawQuery] = rawRoute.split('?');
  const sectionId = rawQuery
    ? new URLSearchParams(rawQuery).get('section') : null;
  let achievementAction = null;
  if (route.startsWith('#/rapport/') || route.startsWith('#/rapport-expert/')) {
    const entryId = route.split('/')[2];
    const entry = loadHistory().find((e) => e.id === entryId);
    if (entry && Date.now() - Date.parse(entry.date) <= 10 * 60 * 1000) {
      achievementAction = 'evaluation';
    }
  }
  try {
    evaluateAchievementsNow({ action: achievementAction, route, notify: false });
  } catch { /* la gamification ne doit jamais bloquer l'app */ }
  applyPreferences();
  // Correction QA : un toast ne survit pas au changement de page
  // (sauf celui émis à l'instant par l'action qui a navigué, le
  // temps de le lire — voir ui.js).
  if (rawRoute !== lastRoute) hideToast({ keepFresh: true });
  renderNavigation(route);
  const ctx = {
    navigate, startTest, applyPreferences, startExaminerSession,
    startParallelForm, startMemoryAttention, startDualTask,
    startPassation, startLabSeries, startNonverbal,
    officialIds: new Set(Object.values(banks).flat().map((q) => q.id)),
  };

  if (route === '#/' || route === '#') viewHome(container, ctx);
  else if (route === '#/tests') viewTests(container, ctx);
  else if (route.startsWith('#/test/')) viewTestDetail(container, { ...ctx, id: route.slice('#/test/'.length) });
  else if (route === '#/resultats') viewResults(container, ctx);
  else if (route.startsWith('#/rapport/')) viewReport(container, { ...ctx, id: route.slice('#/rapport/'.length) });
  else if (route.startsWith('#/comparer/')) {
    const [idA, idB] = route.slice('#/comparer/'.length).split('/');
    viewCompare(container, { ...ctx, idA, idB });
  } else if (route === '#/passation') viewPassation(container, ctx);
  else if (route.startsWith('#/rapport-expert/')) {
    viewExpertReport(container, { ...ctx, id: route.slice('#/rapport-expert/'.length) });
  } else if (route === '#/laboratoire-auditif') viewAuditory(container, ctx);
  else if (route === '#/laboratoire-auditif/entrainement') viewAuditoryTraining(container, ctx);
  else if (route === '#/laboratoire-auditif/evaluation') viewAuditoryEvaluation(container, ctx);
  else if (route === '#/laboratoire') viewLab(container, ctx);
  else if (route.startsWith('#/laboratoire/')) {
    viewLabDetail(container, { ...ctx, id: route.slice('#/laboratoire/'.length) });
  } else if (route === '#/non-verbal') viewNonverbal(container, ctx);
  else if (route === '#/analyse') viewAnalysis(container, ctx);
  else if (route === '#/profil-cognitif') viewCognitiveProfile(container, ctx);
  else if (route === '#/suivi') viewTracking(container, ctx);
  else if (route === '#/defis') viewDefis(container, ctx);
  else if (route === '#/entrainement') viewTraining(container, ctx);
  else if (route === '#/collection') viewCollection(container, ctx);
  else if (route === '#/examinateur') viewExaminer(container, ctx);
  else if (route === '#/editeur') viewEditor(container, ctx);
  else if (route === '#/matrices') viewMatrixWorkshop(container, ctx);
  else if (route === '#/statistiques') viewItemStats(container, ctx);
  else if (route === '#/premium') viewPremium(container, ctx);
  else if (route === '#/formes') viewParallelForms(container, {
    history: loadHistory(), mode: loadProfile().mode,
    onStartForm: startParallelForm,
  });
  else if (route === '#/memoire-attention') viewMemoryAttention(container, ctx);
  else if (route === '#/double-tache') viewDualTask(container, ctx);
  else if (route.startsWith('#/double-tache/rapport/')) {
    viewDualTaskReport(container, { ...ctx, id: route.slice('#/double-tache/rapport/'.length) });
  } else if (route === '#/comportement') viewBehavior(container, ctx);
  else if (route.startsWith('#/comportement/')) {
    viewBehavior(container, { ...ctx, id: route.slice('#/comportement/'.length) });
  }
  else if (route === '#/profil') viewProfile(container, ctx);
  else if (route === '#/compte') viewAccount(container, ctx);
  else if (route === '#/parametres') viewSettings(container, ctx);
  else if (route === '#/confidentialite') viewPrivacy(container, ctx);
  else if (route === '#/donnees') viewDataManagement(container, ctx);
  else if (route === '#/evaluations-cognitives') viewCognitiveEvaluations(container, ctx);
  else if (route === '#/tests-authentiques') viewAuthenticTests(container, ctx);
  else if (route === '#/comparaison-instruments') viewInstrumentComparison(container, ctx);
  else if (route === '#/importer') viewImport(container, ctx);
  else if (route.startsWith('#/importer/')) {
    // Étape 55 : passation directe d'un questionnaire importé validé
    // depuis « Tests authentiques » (présentation + familiarisation).
    viewImport(container, { ...ctx, playId: decodeURIComponent(route.slice('#/importer/'.length)) });
  }
  else if (route === '#/scientifique') viewScientificDashboard(container, ctx);
  else if (route === '#/apropos') viewAbout(container);
  else {
    container.innerHTML = `<div class="card empty"><div class="icon">🧭</div>
      <p><strong>Page introuvable.</strong></p>
      <a class="btn" href="#/">Retour à l’accueil</a></div>`;
  }
  // Étape 58 : notifications de succès, après le rendu et hors test.
  try { flushPendingNotifications(); } catch { /* silencieux */ }
  // Tableaux larges : signaler le défilement horizontal (petit écran).
  enhanceTables(container);
  const sectionTarget = sectionId
    ? document.getElementById(sectionId) : null;
  if (sectionTarget) sectionTarget.scrollIntoView();
  else window.scrollTo({ top: 0 });
  // Accessibilité SPA : à chaque changement de page, le focus clavier
  // part du contenu (pas à chaque re-rendu de la même page, pour ne
  // pas perdre sa place dans un formulaire).
  if (rawRoute !== lastRoute) {
    lastRoute = rawRoute;
    container.focus({ preventScroll: true });
  }
}

let lastRoute = null;

// Lien « Aller au contenu » : sans interception, href="#contenu"
// changerait le hash et le routeur afficherait « Page introuvable ».
const skipLink = document.querySelector('.skip-link');
if (skipLink) {
  skipLink.addEventListener('click', (e) => {
    e.preventDefault();
    container.focus({ preventScroll: true });
    container.scrollIntoView();
  });
}

// Liens pied de page (étapes 21/23), injectés pour ne pas modifier
// la coquille HTML au-delà du thème.
const footer = document.querySelector('.footer');
if (footer && !footer.querySelector('nav')) {
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Paramètres et confidentialité');
  nav.innerHTML = '<a href="#/compte">Compte</a>' +
    '<a href="#/parametres">Paramètres</a>' +
    '<a href="#/confidentialite">Confidentialité</a>' +
    '<a href="#/donnees">Gestion des données</a>';
  footer.appendChild(nav);
}

// Thème automatique et animations système : suivi en direct.
for (const query of ['(prefers-color-scheme: dark)', '(prefers-reduced-motion: reduce)']) {
  try {
    const mq = window.matchMedia(query);
    const onChange = () => applyPreferences();
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  } catch { /* navigateur ancien : le réglage manuel reste disponible */ }
}

migrateData();
window.addEventListener('resize', applyPreferences);
window.addEventListener('hashchange', render);

/* Compte Google : traiter le retour de connexion (callback OAuth)
   au démarrage. Si l'URL porte les paramètres du callback, on attend
   son traitement (borné à 8 s pour ne jamais bloquer l'app hors
   ligne) avant le premier rendu, sinon le routeur afficherait
   « Page introuvable » sur le hash du callback. Sans callback, le
   traitement part en arrière-plan et l'app s'affiche immédiatement ;
   un échec (non configuré, hors ligne…) n'empêche rien en local. */
const hasAuthCallback = /(access_token|refresh_token|error_description)/.test(location.hash) ||
  /[?&#]code=/.test(location.hash + location.search);
async function initAuth() {
  try {
    const result = await handleAuthCallback();
    // Retour de connexion traité : informer et montrer la page Compte
    // (la redirection Google/Supabase revient sur la racine, sans hash).
    if (result && result.handled) {
      if (result.error) {
        toast(result.error);
      } else {
        toast('Connecté : bienvenue sur ton compte NOETIQ.');
        if (location.hash !== '#/compte') location.hash = '#/compte';
        else render();
      }
    }
  } catch (err) {
    toast(err && err.message ? err.message
      : 'Connexion au compte impossible pour le moment.');
  }
}
if (hasAuthCallback) {
  Promise.race([
    initAuth(),
    new Promise((resolve) => { setTimeout(resolve, 8000); }),
  ]).then(() => {
    render();
    if (corruptedKeys().length) {
      toast('Certaines données locales sont illisibles (non écrasées). Voir Confidentialité.');
    }
  });
} else {
  render();
  initAuth();
  if (corruptedKeys().length) {
    toast('Certaines données locales sont illisibles (non écrasées). Voir Confidentialité.');
  }
}
