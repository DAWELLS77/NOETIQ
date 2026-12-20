// Point d'entrée : routage par hash, préférences, lancement des tests.
import { renderNavigation } from './navigation.js';
import {
  viewHome, viewTests, viewTestDetail, viewResults, viewReport,
  viewCompare, viewProfile, viewAbout,
} from './views.js';
import { TestEngine } from './test-engine.js';
import { questionsForFamily, questionsForParcours } from './questions.js';
import { loadProfile } from './storage.js';
import { modeConfig } from './config.js';
import { toast } from './ui.js';

const container = document.getElementById('contenu');
let activeEngine = null;

export function applyPreferences() {
  const profile = loadProfile();
  const sizes = { small: '14.5px', normal: '16px', large: '18.5px' };
  document.documentElement.style.setProperty('--font-size', sizes[profile.textSize] || '16px');
  document.body.classList.toggle('reduced-motion', Boolean(profile.reducedMotion));
  document.body.classList.toggle('child-mode', profile.mode === 'child');
}

function navigate(route) {
  if (location.hash === route) render();
  else location.hash = route;
}

function stopEngine() {
  if (activeEngine) {
    activeEngine.destroy();
    activeEngine = null;
  }
}

function startTest({ session = null, testId = null, family = null, parcours = null }) {
  stopEngine();
  const profile = loadProfile();
  const mode = session ? session.mode : profile.mode;
  const cfg = modeConfig(mode);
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
      onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
      onExit: () => { activeEngine = null; navigate('#/tests'); },
    });
  } else if (family) {
    const questions = questionsForFamily(family.id, mode);
    if (!questions.length) { toast('Aucune question disponible pour ce test.'); return; }
    engine = new TestEngine({
      container,
      testId,
      title: family.name,
      kind: 'family',
      mode,
      questions,
      timeLimitMin: family.timeLimitMin * cfg.timeFactor,
      allowBack: family.allowBack,
      onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
      onExit: () => { activeEngine = null; navigate('#/tests'); },
    });
  } else if (parcours) {
    const questions = questionsForParcours(parcours, mode);
    if (!questions.length) { toast('Aucune question disponible pour ce parcours.'); return; }
    engine = new TestEngine({
      container,
      testId,
      title: `Parcours ${parcours.name}`,
      kind: 'parcours',
      mode,
      questions,
      timeLimitMin: parcours.timeLimitMin * cfg.timeFactor,
      allowBack: parcours.allowBack,
      onFinish: (entry) => { activeEngine = null; navigate(`#/rapport/${entry.id}`); },
      onExit: () => { activeEngine = null; navigate('#/tests'); },
    });
  } else {
    return;
  }
  activeEngine = engine;
  renderNavigation('#/tests');
  engine.start();
  container.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function render() {
  stopEngine();
  applyPreferences();
  const route = location.hash || '#/';
  renderNavigation(route);
  const ctx = { navigate, startTest, applyPreferences };

  if (route === '#/' || route === '#') viewHome(container, ctx);
  else if (route === '#/tests') viewTests(container, ctx);
  else if (route.startsWith('#/test/')) viewTestDetail(container, { ...ctx, id: route.slice('#/test/'.length) });
  else if (route === '#/resultats') viewResults(container, ctx);
  else if (route.startsWith('#/rapport/')) viewReport(container, { ...ctx, id: route.slice('#/rapport/'.length) });
  else if (route.startsWith('#/comparer/')) {
    const [idA, idB] = route.slice('#/comparer/'.length).split('/');
    viewCompare(container, { ...ctx, idA, idB });
  } else if (route === '#/profil') viewProfile(container, ctx);
  else if (route === '#/apropos') viewAbout(container);
  else {
    container.innerHTML = `<div class="card empty"><div class="icon">🧭</div>
      <p><strong>Page introuvable.</strong></p>
      <a class="btn" href="#/">Retour à l’accueil</a></div>`;
  }
  window.scrollTo({ top: 0 });
}

window.addEventListener('hashchange', render);
render();
