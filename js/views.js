// Vues de l'application : accueil, tests, détail, résultats/historique,
// rapport, comparaison, profil, à propos.
import { esc, icon, toast, tabsHTML, bindTabs } from './ui.js';
import {
  FAMILIES, PARCOURS, EVALUATIONS, DIFFICULTY_MODES, familyById, parcoursById,
  evaluationById, evaluationQuestionCount, modeConfig, difficultyModeConfig,
} from './config.js';
import { bankSize, familyTestCount, totalBankSize } from './questions.js';
import { analyzeHistory, ANALYSIS_DISCLAIMER } from './analysis.js';
import {
  loadProfile, saveProfile, loadHistory, deleteHistoryEntry,
  loadSession, clearSession, exportAllData, storageAvailable,
  loadAchievements,
} from './storage.js';
import { computeAchievementSummary } from './achievements.js';
import { loadSettings } from './settings.js';
import { downloadReportPdf } from './pdf-report.js';
import { isDualTaskEntry, dualTaskReportHTML, dualTaskReportFromEntry } from './views-dual-task.js';
import { reportHTML, compareHTML, dashboardStats, radarSVG } from './results.js';
import { formatDuration } from './timer.js';
import {
  scoringVersionLabel, calibrationStatus, importNormTable, clearNormTable,
} from './psychometrics.js';
import { nonverbalReportHTML } from './nonverbal.js';
import { ERGONOMY_CHANGES } from './ergonomics.js';
import { sessionProgressLabel } from './passation.js';

function modeSelector(profile) {
  return `<div class="card" style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
    <div>
      <strong>Parcours ${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong>
      <p class="muted" style="margin:2px 0 0">${esc(modeConfig(profile.mode).inspiration)}.
      ${profile.mode === 'child'
        ? 'Consignes simplifiées, exercices plus courts, plus de temps, interface ludique.'
        : 'Difficulté complète, du niveau Facile au niveau Expert.'}</p>
    </div>
    <div style="display:flex;gap:8px" role="group" aria-label="Choisir le parcours">
      <button type="button" class="btn ${profile.mode === 'adult' ? '' : 'secondary'}" data-mode="adult">Adulte</button>
      <button type="button" class="btn ${profile.mode === 'child' ? '' : 'secondary'}" data-mode="child">Enfant</button>
    </div>
  </div>`;
}

function bindModeSelector(container, rerender) {
  container.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const profile = loadProfile();
      profile.mode = btn.dataset.mode;
      saveProfile(profile);
      document.body.classList.toggle('child-mode', profile.mode === 'child');
      toast(`Parcours ${profile.mode === 'child' ? 'Enfant' : 'Adulte'} activé.`);
      rerender();
    });
  });
}

/* Étape 12 : sélecteur de mode de difficulté (Standard/Adaptatif/Expert),
   affiché avant chaque test et conservé dans le profil. */
function difficultySelector(profile) {
  const current = profile.difficultyMode || 'standard';
  return `<div class="card" style="margin:16px 0">
    <h3 style="margin-top:0">Mode de difficulté</h3>
    <div class="difficulty-options" role="radiogroup" aria-label="Mode de difficulté">
      ${Object.values(DIFFICULTY_MODES).map((d) => `
      <button type="button" class="difficulty-option ${current === d.id ? 'selected' : ''}"
        data-difficulty="${d.id}" role="radio" aria-checked="${current === d.id}">
        <strong>${esc(d.name)}</strong>
        <span>${esc(d.description)}</span>
      </button>`).join('')}
    </div>
    <p class="muted" style="margin-bottom:0">Choix conservé sur cet appareil pour le
    prochain nouveau test (une session sauvegardée garde le mode avec lequel elle a
    commencé). Les scores en mode adaptatif ou expert restent des
    indicateurs d’entraînement expérimentaux : ils ne sont pas assimilables à un QI standardisé.</p>
  </div>`;
}

function bindDifficultySelector(container, rerender) {
  container.querySelectorAll('[data-difficulty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const profile = loadProfile();
      profile.difficultyMode = btn.dataset.difficulty;
      saveProfile(profile);
      toast(`Mode ${difficultyModeConfig(profile.difficultyMode).name} sélectionné.`);
      rerender();
    });
  });
}

function evaluationCard(ev, mode) {
  const cfg = modeConfig(mode);
  const count = evaluationQuestionCount(ev, mode);
  const minutes = Math.round(ev.estimatedMin * cfg.timeFactor);
  return `<article class="card family-card">
    <div class="icon">${icon(ev.icon, 26)}</div>
    <h3>${esc(ev.name)}</h3>
    <p>${esc(ev.description)}</p>
    <div class="meta-row">
      <span class="badge">${count} exercices notés</span>
      <span class="badge">+ ${ev.practice} entraînement</span>
      <span class="badge">⏱ environ ${minutes} min</span>
      <span class="badge">6 domaines</span>
    </div>
    <a class="btn" href="#/test/${ev.id}">Voir l’évaluation</a>
  </article>`;
}

function familyCard(fam, mode) {
  const count = bankSize(fam.id, mode);
  const minutes = Math.round(fam.timeLimitMin * modeConfig(mode).timeFactor);
  return `<article class="card family-card">
    <div class="icon">${icon(fam.icon, 26)}</div>
    <h3>${esc(fam.name)}</h3>
    <p>${esc(fam.description)}</p>
    <div class="meta-row">
      <span class="badge">${familyTestCount(mode)} exercices par test</span>
      <span class="badge">Banque : ${count}</span>
      <span class="badge">⏱ ${minutes} min</span>
      <span class="badge">${fam.allowBack ? 'Retour autorisé' : 'Sans retour'}</span>
    </div>
    <a class="btn secondary" href="#/test/${fam.id}">Voir le test</a>
  </article>`;
}

function parcoursCard(p, mode) {
  const cfg = modeConfig(mode);
  const count = Object.values(p.plan).reduce((s, n) => s + Math.max(1, Math.round(n * cfg.questionScale)), 0);
  const minutes = Math.round(p.timeLimitMin * cfg.timeFactor);
  return `<article class="card family-card">
    <div class="icon">${icon(p.icon, 26)}</div>
    <h3>Parcours ${esc(p.name)}</h3>
    <p>${esc(p.description)}</p>
    <div class="meta-row">
      <span class="badge">${count} questions</span>
      <span class="badge">⏱ ${minutes} min</span>
    </div>
    <a class="btn" href="#/test/parcours-${p.id}">Voir le parcours</a>
  </article>`;
}

export function viewHome(container, { navigate }) {
  const profile = loadProfile();
  const simple = loadSettings().simpleLanguage;
  const history = loadHistory();
  const stats = dashboardStats(history);
  const collection = computeAchievementSummary(loadAchievements());
  const { level } = collection;
  const hour = new Date().getHours();
  const greeting = profile.nickname
    ? `Bon retour, ${esc(profile.nickname)} !`
    : (hour >= 18 || hour < 5 ? 'Bonsoir !' : 'Bonjour !');
  const last = stats ? stats.last : null;
  container.innerHTML = `
  <section class="home-hero">
    <img class="hero-logo home-logo" src="icons/logo-noetiq.png" alt="Logo NOETIQ" width="320" height="320">
    <p class="home-greeting">${greeting}</p>
    <h1>Entraîne ton cerveau, mesure tes progrès.</h1>
    <p class="lead">${simple
      ? 'Des exercices pour entraîner ta réflexion, ta mémoire et ta rapidité.'
      : 'Raisonnement, mémoire et vitesse : des exercices originaux et un profil cognitif en 6 domaines.'}</p>

    <div class="card home-progress">
      <div class="home-progress-head">
        <strong>Niveau ${level.level}</strong>
        <span class="muted">${collection.xp} XP · encore ${level.xpToNextLevel} XP pour le niveau ${level.level + 1}</span>
      </div>
      <div class="progress" role="progressbar" aria-label="Progression vers le niveau ${level.level + 1}"
        aria-valuenow="${level.progressPercent}" aria-valuemin="0" aria-valuemax="100">
        <div style="width:${level.progressPercent}%"></div></div>
      <p class="muted" style="margin:8px 0 0">💎 Ma collection : ${collection.unlockedCount}/${collection.totalCount} succès débloqués
      (repère de motivation gratuit, sans valeur psychométrique).</p>
      ${last ? `<p style="margin:8px 0 0">Dernier résultat : <strong>${esc(last.title)}</strong>
        — ${last.percent} % de réussite.
        <a href="#/rapport/${esc(last.id)}">Ouvrir le rapport</a></p>` : ''}
    </div>

    <p class="home-actions">
      <a class="btn btn-start" href="#/tests">${icon('play', 24)} Commencer un test</a>
    </p>
    <p class="home-actions-secondary">
      <a class="btn secondary" href="#/defis">${icon('target', 20)} Défis</a>
      <a class="btn secondary" href="#/collection">${icon('star', 20)} Succès / Collection</a>
    </p>
  </section>

  <div style="margin:22px 0">${modeSelector(profile)}</div>

  <div class="notice">
    <strong>Outil d’entraînement :</strong> NOETIQ ne reproduit aucun test officiel
    (WAIS, WISC, Raven…) et ne produit pas de QI clinique. Les scores affichés sont des
    indicateurs de performance expérimentaux, sans normes calibrées.
  </div>

  <details class="card" style="margin-top:22px">
    <summary><strong>Voir mon tableau de bord</strong></summary>
    ${stats ? `
    <div class="grid grid-4" style="margin-top:16px">
      <div class="card"><div class="stat-num">${stats.totalTests}</div><p class="muted">Évaluations terminées</p></div>
      <div class="card"><div class="stat-num">${stats.avgPercent} %</div><p class="muted">Réussite moyenne</p></div>
      <div class="card"><div class="stat-num">${stats.best} %</div><p class="muted">Meilleure réussite</p></div>
      <div class="card"><div class="stat-num">${stats.last.percent} %</div><p class="muted">Dernière évaluation<br>${esc(stats.last.title)}</p></div>
    </div>
    <div class="grid grid-2" style="margin-top:16px">
      <div class="card"><h3>Progression par famille</h3>
        ${FAMILIES.map((f) => {
          const v = stats.familyProgress[f.id];
          return `<p style="margin:10px 0 4px"><strong>${esc(f.short)}</strong>
            <span class="muted">${v === undefined ? 'pas encore testé' : v + ' %'}</span></p>
            <div class="progress" role="progressbar" aria-label="${esc(f.short)}" aria-valuenow="${Math.max(0, Math.min(100, Number(v) || 0))}" aria-valuemin="0" aria-valuemax="100"><div style="width:${Math.max(0, Math.min(100, Number(v) || 0))}%"></div></div>`;
        }).join('')}
      </div>
      <div class="card"><h3>Dernier profil cognitif</h3>
        <div style="text-align:center">${radarSVG(stats.last.profile, null, 300)}</div>
        ${stats.weakest ? `<p>Prochaine étape suggérée : travailler <strong>${esc(stats.weakest.name)}</strong>
          (${stats.weakest.percent} % à la dernière évaluation).</p>` : ''}
        <p><a class="btn secondary" href="#/resultats">Voir l’historique complet</a></p>
      </div>
    </div>` : `<div class="card empty" style="margin-top:16px">
        <div class="icon">🧭</div>
        <p><strong>Aucune évaluation pour le moment.</strong><br>
        Lance un premier parcours Découverte pour obtenir ton profil cognitif de départ.</p>
        <a class="btn" href="#/test/parcours-decouverte">Lancer le parcours Découverte</a>
      </div>`}
  </details>

  <details class="card" style="margin-top:22px">
    <summary><strong>Tous les tests et parcours</strong></summary>
    <h2>Évaluations approfondies</h2>
    <p class="lead">Batteries complètes sur les six domaines, avec entraînement non noté,
    transitions guidées et pauses facultatives. Banque totale actuelle :
    <strong>${totalBankSize(profile.mode)} exercices</strong> accessibles en mode
    ${profile.mode === 'child' ? 'Enfant' : 'Adulte'}, sélectionnés intelligemment
    pour éviter les répétitions.</p>
    <div class="grid grid-3">${EVALUATIONS.map((ev) => evaluationCard(ev, profile.mode)).join('')}</div>

    <h2>Les parcours</h2>
    <div class="grid grid-2">${PARCOURS.map((p) => parcoursCard(p, profile.mode)).join('')}</div>

    <h2>Les familles de tests</h2>
    <div class="grid grid-3">${FAMILIES.map((f) => familyCard(f, profile.mode)).join('')}</div>
  </details>
  `;
  bindModeSelector(container, () => viewHome(container, { navigate }));
}

export function viewTests(container, { navigate, startTest }) {
  const profile = loadProfile();
  const session = loadSession();
  let step = 1;
  let goal = null;

  const render = () => {
    const stepLabel = step === 1 ? 'Étape 1 sur 2 — Que veux-tu faire ?'
      : 'Étape 2 sur 2 — Combien de temps as-tu ?';
    let body = '';
    if (step === 1) {
      body = `
      <div class="wizard-choices">
        <button type="button" class="wizard-choice" data-goal="eval">
          <strong>📋 Évaluation complète</strong>
          <span>Le parcours guidé, du début au rapport. Recommandé.</span>
        </button>
        <button type="button" class="wizard-choice" data-goal="rapide">
          <strong>⚡ Test rapide</strong>
          <span>Un parcours court pour te situer en quelques minutes.</span>
        </button>
        <button type="button" class="wizard-choice" data-goal="domaine">
          <strong>🎯 Un domaine précis</strong>
          <span>Mémoire, logique, vitesse… un seul domaine à la fois.</span>
        </button>
        <button type="button" class="wizard-choice" data-goal="explorer">
          <strong>🧪 Explorer et m’entraîner</strong>
          <span>Laboratoire, entraînement, non verbal — sans évaluation.</span>
        </button>
        <a class="wizard-choice" href="#/tests-authentiques">
          <strong>🏛️ Tests authentiques</strong>
          <span>Tous les instruments par catégorie : originaux NOETIQ, questionnaires importés validés, fiches documentaires non intégrées (WAIS, Raven…) avec leur origine.</span>
        </a>
      </div>`;
    } else if (goal === 'eval') {
      body = `
      <div class="wizard-choices">
        <a class="wizard-choice" href="#/test/eval-courte"><strong>⏱ Courte</strong><span>Les 6 domaines, format léger.</span></a>
        <a class="wizard-choice" href="#/test/eval-standard"><strong>⏱ Standard</strong><span>Le format équilibré, recommandé.</span></a>
        <a class="wizard-choice" href="#/test/eval-approfondie"><strong>⏱ Approfondie</strong><span>Le plus complet, avec pauses possibles.</span></a>
        <a class="wizard-choice" href="#/passation"><strong>🎓 Passation guidée complète</strong><span>Accueil, familiarisation, évaluation, rapport expert.</span></a>
      </div>
      <p><button type="button" class="btn secondary" id="wizard-back">← Retour</button></p>`;
    } else if (goal === 'rapide') {
      body = `
      <div class="wizard-choices">
        <a class="wizard-choice" href="#/test/parcours-express"><strong>⚡ Express — quelques minutes</strong><span>Quelques questions pour un aperçu rapide.</span></a>
        <a class="wizard-choice" href="#/test/parcours-decouverte"><strong>🌱 Découverte</strong><span>Pour découvrir NOETIQ en douceur.</span></a>
        <a class="wizard-choice" href="#/test/parcours-raisonnement"><strong>🧩 Raisonnement</strong><span>Logique et figures uniquement.</span></a>
      </div>
      <p><button type="button" class="btn secondary" id="wizard-back">← Retour</button></p>`;
    } else if (goal === 'domaine') {
      body = `
      <div class="wizard-choices">
        ${FAMILIES.map((f) => `<a class="wizard-choice" href="#/test/${f.id}"><strong>${esc(f.name)}</strong><span>${esc(f.description || '')}</span></a>`).join('')}
      </div>
      <p><button type="button" class="btn secondary" id="wizard-back">← Retour</button></p>`;
    } else {
      body = `
      <div class="wizard-choices">
        <a class="wizard-choice" href="#/entrainement"><strong>🏋️ Entraînement</strong><span>Exercices quotidiens avec corrections immédiates.</span></a>
        <a class="wizard-choice" href="#/laboratoire"><strong>🧪 Laboratoire cognitif</strong><span>Six laboratoires d’exploration et défis spéciaux.</span></a>
        <a class="wizard-choice" href="#/non-verbal"><strong>🔷 Raisonnement non verbal</strong><span>Figures et matrices, consignes très courtes.</span></a>
        <a class="wizard-choice" href="#/double-tache"><strong>🎭 Double tâche (expérimental)</strong><span>Faire deux choses à la fois, mesuré séparément.</span></a>
      </div>
      <p><button type="button" class="btn secondary" id="wizard-back">← Retour</button></p>`;
    }

    container.innerHTML = `
    <h1>Tests</h1>
    <p class="lead">Mode <strong>${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong> · on te guide, une étape à la fois.</p>
    ${session ? `<div class="card" style="border-color:var(--blue)">
      <h3>Session en cours : ${esc(session.title)}</h3>
      <p class="muted">${esc(sessionProgressLabel(session))} · sauvegardée le ${esc(new Date(session.savedAt).toLocaleString('fr-FR'))}.</p>
      <p style="display:flex;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn" id="btn-resume">Reprendre</button>
        <button type="button" class="btn secondary" id="btn-restart">Recommencer</button>
        <button type="button" class="btn secondary" id="btn-abandon">Abandonner la session</button>
      </p>
    </div>` : ''}
    <div class="card wizard">
      <p class="wizard-step">${stepLabel}</p>
      <div class="wizard-progress"><span style="width:${step === 1 ? 50 : 100}%"></span></div>
      ${body}
    </div>
    <h2>Explorer aussi</h2>
    <div class="hub-grid">
      <a class="hub-link" href="#/passation"><strong>Passation complète</strong><span>Expérience structurée en 5 phases, rapport expert</span></a>
      <a class="hub-link" href="#/tests-authentiques"><strong>Tests authentiques</strong><span>Instruments par catégorie, origine étiquetée</span></a>
      <a class="hub-link" href="#/importer"><strong>Importer un questionnaire</strong><span>Questionnaire que tu possèdes ou es autorisé à utiliser</span></a>
      <a class="hub-link" href="#/non-verbal"><strong>Raisonnement non verbal</strong><span>Figures et matrices, consignes très courtes</span></a>
      <a class="hub-link" href="#/memoire-attention"><strong>Mémoire &amp; attention</strong><span>Rappel différé, attention sélective et soutenue</span></a>
      <a class="hub-link" href="#/formes"><strong>Formes parallèles</strong><span>Formes A-D pour limiter la mémorisation</span></a>
      <a class="hub-link" href="#/matrices"><strong>Atelier matrices</strong><span>Matrices visuelles originales vérifiées</span></a>
      <a class="hub-link" href="#/double-tache"><strong>Double tâche (expérimental)</strong><span>Faire deux choses à la fois, mesuré séparément</span></a>
      <a class="hub-link" href="#/evaluations-cognitives"><strong>Évaluations cognitives</strong><span>Banque de tests : instruments réels, licences, limites</span></a>
      <a class="hub-link" href="#/laboratoire-auditif"><strong>🎧 Laboratoire auditif</strong><span>150 exercices auditifs : entraînement et évaluation contrôlée</span></a>
      <a class="hub-link" href="#/defis"><strong>Défis</strong><span>Défi du jour, entraînement et laboratoire</span></a>
    </div>
    <details class="card" style="margin-top:16px">
      <summary><strong>Tous les tests et réglages avancés</strong></summary>
      ${difficultySelector(profile)}
      <h2>Passation, laboratoire, non verbal</h2>
      <div class="grid grid-3">
        <div class="card"><h3>Passation complète</h3><p class="muted">Expérience structurée en 5 phases, rapport expert.</p><p><a class="btn" href="#/passation">Configurer la passation</a></p></div>
        <div class="card"><h3>Laboratoire cognitif</h3><p class="muted">Six laboratoires d’exploration, séparés des évaluations.</p><p><a class="btn" href="#/laboratoire">Entrer au laboratoire</a></p></div>
        <div class="card"><h3>Raisonnement non verbal</h3><p class="muted">Figures et matrices, analysé séparément.</p><p><a class="btn" href="#/non-verbal">Découvrir le parcours</a></p></div>
      </div>
      <h2>Tests authentiques et questionnaires importés</h2>
      <div class="grid grid-3">
        <div class="card"><h3>Tests authentiques</h3><p class="muted">Instruments par catégorie (abstrait, verbal, numérique, spatial, mémoire, batteries) : originaux NOETIQ expérimentaux, importés validés, documentaires non intégrés étiquetés.</p><p><a class="btn" href="#/tests-authentiques">Ouvrir les tests authentiques</a></p></div>
        <div class="card"><h3>Importer un questionnaire</h3><p class="muted">Questionnaire que tu possèdes ou es autorisé à utiliser, stocké localement et distinct des exercices NOETIQ.</p><p><a class="btn" href="#/importer">Importer un questionnaire</a></p></div>
        <div class="card"><h3>Comparer entre instruments</h3><p class="muted">Résultats réels côte à côte, sans scores bruts comparés directement ni moyenne de QI.</p><p><a class="btn" href="#/comparaison-instruments">Comparer entre instruments</a></p></div>
      </div>
      <h2>Autres batteries et ateliers</h2>
      <div class="grid grid-3">
        <div class="card"><h3>Mémoire &amp; attention</h3><p class="muted">Batterie dédiée : rappel différé, attention sélective et soutenue, flexibilité.</p><p><a class="btn" href="#/memoire-attention">Ouvrir la batterie</a></p></div>
        <div class="card"><h3>Formes parallèles</h3><p class="muted">Formes A-D des évaluations pour limiter la mémorisation, sans équivalence démontrée.</p><p><a class="btn" href="#/formes">Voir les formes parallèles</a></p></div>
        <div class="card"><h3>Atelier matrices</h3><p class="muted">Matrices visuelles originales générées avec unicité de la bonne réponse vérifiée.</p><p><a class="btn" href="#/matrices">Ouvrir l’atelier matrices</a></p></div>
      </div>
      <h2>Évaluations approfondies</h2>
      <div class="grid grid-3">${EVALUATIONS.map((ev) => evaluationCard(ev, profile.mode)).join('')}</div>
      <h2>Parcours</h2>
      <div class="grid grid-2">${PARCOURS.map((p) => parcoursCard(p, profile.mode)).join('')}</div>
      <h2>Tests par famille</h2>
      <div class="grid grid-3">${FAMILIES.map((f) => familyCard(f, profile.mode)).join('')}</div>
    </details>
    `;

    container.querySelectorAll('[data-goal]').forEach((btn) => {
      btn.addEventListener('click', () => { goal = btn.dataset.goal; step = 2; render(); });
    });
    const back = container.querySelector('#wizard-back');
    if (back) back.addEventListener('click', () => { step = 1; goal = null; render(); });
    bindDifficultySelector(container, () => viewTests(container, { navigate, startTest }));
    if (session) {
      container.querySelector('#btn-resume').addEventListener('click', () => startTest({ session }));
      container.querySelector('#btn-restart').addEventListener('click', () => {
        clearSession();
        navigate(`#/test/${session.testId}`);
      });
      container.querySelector('#btn-abandon').addEventListener('click', () => {
        clearSession();
        toast('Session abandonnée.');
        viewTests(container, { navigate, startTest });
      });
    }
  };
  render();
}

export function viewTestDetail(container, { id, navigate, startTest }) {
  const profile = loadProfile();
  const cfg = modeConfig(profile.mode);
  const session = loadSession();
  let title;
  let description;
  let meta;
  let startPayload;
  if (id.startsWith('eval-')) {
    const ev = evaluationById(id);
    if (!ev) { container.innerHTML = '<div class="card empty"><p>Évaluation introuvable.</p><a class="btn" href="#/tests">Retour aux tests</a></div>'; return; }
    title = ev.name;
    description = ev.description;
    meta = [
      `${evaluationQuestionCount(ev, profile.mode)} exercices notés`,
      `${ev.practice} exercice(s) d’entraînement non notés`,
      `⏱ environ ${Math.round(ev.estimatedMin * cfg.timeFactor)} minutes`,
      '6 domaines cognitifs',
      'Pauses facultatives entre domaines',
    ];
    startPayload = { testId: id, evaluation: ev };
  } else if (id.startsWith('parcours-') || parcoursById(id)) {
    const p = parcoursById(id.replace('parcours-', ''));
    if (!p) { container.innerHTML = '<div class="card empty"><p>Parcours introuvable.</p><a class="btn" href="#/tests">Retour aux tests</a></div>'; return; }
    const count = Object.values(p.plan).reduce((s, n) => s + Math.max(1, Math.round(n * cfg.questionScale)), 0);
    title = `Parcours ${p.name}`;
    description = p.description;
    meta = [
      `${count} questions`,
      `⏱ ${Math.round(p.timeLimitMin * cfg.timeFactor)} minutes`,
      p.allowBack ? 'Retour en arrière autorisé' : 'Sans retour en arrière',
      `Familles : ${Object.keys(p.plan).map((f) => (familyById(f) || {}).short || f).join(', ')}`,
    ];
    startPayload = { testId: id, parcours: p };
  } else {
    const fam = familyById(id);
    if (!fam) { container.innerHTML = '<div class="card empty"><p>Test introuvable.</p><a class="btn" href="#/tests">Retour aux tests</a></div>'; return; }
    title = fam.name;
    description = fam.description;
    meta = [
      `${familyTestCount(profile.mode)} exercices (banque : ${bankSize(fam.id, profile.mode)})`,
      `⏱ ${Math.round(fam.timeLimitMin * cfg.timeFactor)} minutes`,
      fam.allowBack ? 'Retour en arrière autorisé' : 'Sans retour en arrière',
      `Niveaux : ${cfg.levels.join(', ')}`,
    ];
    startPayload = { testId: id, family: fam };
  }
  const sameSession = session && session.testId === id;
  container.innerHTML = `
  <p><a href="#/tests">← Tous les tests</a></p>
  <div class="card">
    <h1>${esc(title)}</h1>
    <p class="lead">${esc(description)}</p>
    <div class="meta-row">${meta.map((m) => `<span class="badge">${esc(m)}</span>`).join('')}
      <span class="badge warn">Mode ${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</span></div>
    <h3>${loadSettings().simpleLanguage ? 'Comment ça se passe' : 'Consignes standardisées'}</h3>
    ${loadSettings().simpleLanguage ? `<ul>
      <li>Tu réponds à un exercice à la fois.</li>
      <li>Tes réponses sont gardées toutes seules. Tu peux arrêter et continuer plus tard.</li>
      <li>Installe-toi dans un endroit calme. Ne demande pas d’aide.</li>
      <li>Si un exercice est trop dur, passe au suivant si le bouton le permet.</li>
      <li>Au clavier : les touches 1 à 9 choisissent une réponse.</li>
      <li>À la fin, tu verras tes résultats et les bonnes réponses.</li>
    </ul>` : `<ul>
      <li>Une question à la fois ; ta session est sauvegardée automatiquement après chaque réponse.</li>
      <li>Le chronomètre se met en pause si tu changes d’onglet.</li>
      <li>Installe-toi au calme, sans aide extérieure ni calculatrice, sauf consigne contraire.</li>
      <li>Si une question te bloque, passe à la suivante quand le retour est autorisé plutôt que de rester dessus.</li>
      <li>Clavier : touches 1 à 9 pour choisir une réponse, ← / → pour naviguer si autorisé.</li>
      ${profile.mode === 'child'
        ? '<li>Prends ton temps, lis bien chaque question. Il n’y a pas de mauvaise note : c’est un entraînement !</li>'
        : '<li>Réponds sans aide extérieure pour un résultat représentatif de ton niveau du moment.</li>'}
      <li>À la fin : rapport complet, profil cognitif en 6 domaines et corrigé détaillé.</li>
    </ul>`}
    <div class="notice">Évaluation expérimentale d’entraînement, présentée de façon formelle
    mais <strong>sans usurpation</strong> : ce n’est ni une administration officielle WAIS/WISC,
    ni un examen psychologique professionnel, et elle ne produit pas de QI officiel.</div>
    ${difficultySelector(profile)}
    <p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
      ${sameSession
        ? `<button type="button" class="btn" id="btn-resume">Reprendre la session en cours</button>
           <button type="button" class="btn secondary" id="btn-start">Recommencer à zéro</button>`
        : '<button type="button" class="btn" id="btn-start">Commencer</button>'}
    </p>
  </div>`;
  bindDifficultySelector(container, () => viewTestDetail(container, { id, navigate, startTest }));
  const startBtn = container.querySelector('#btn-start');
  if (startBtn) startBtn.addEventListener('click', () => {
    if (sameSession) clearSession();
    startTest(startPayload);
  });
  const resumeBtn = container.querySelector('#btn-resume');
  if (resumeBtn) resumeBtn.addEventListener('click', () => startTest({ session }));
}

export function viewResults(container, { navigate }) {
  const history = loadHistory();
  const stats = dashboardStats(history);
  // Pages d'analyse de la famille Résultats (menu principal réduit) :
  // liens nommés toujours visibles ici, même sans historique.
  const analysisNav = `
  <h2>Analyser tes résultats</h2>
  <div class="grid grid-2">
    <div class="card"><h3>Analyse cognitive</h3><p class="muted">Tes erreurs classées par type, catégorie et domaine, avec exercices recommandés.</p><p><a class="btn secondary" href="#/analyse">Ouvrir l’analyse cognitive</a></p></div>
    <div class="card"><h3>Profil cognitif</h3><p class="muted">Radar, évolution et répartition par domaine, relatifs à toi-même.</p><p><a class="btn secondary" href="#/profil-cognitif">Ouvrir le profil cognitif</a></p></div>
    <div class="card"><h3>Suivi &amp; comparaison</h3><p class="muted">Comparer tes sessions dans le temps, avec avertissements de comparabilité.</p><p><a class="btn secondary" href="#/suivi">Ouvrir le suivi</a></p></div>
    <div class="card"><h3>Comparaison entre instruments</h3><p class="muted">Performances entre instruments différents (NOETIQ expérimental, questionnaires importés) : jamais de scores bruts comparés directement, pas d’équivalence supposée, pas de moyenne de QI.</p><p><a class="btn secondary" href="#/comparaison-instruments">Comparer entre instruments</a></p></div>
    <div class="card"><h3>Analyse comportementale</h3><p class="muted">Temps, changements de réponse et conditions de passation, sans caméra ni micro.</p><p><a class="btn secondary" href="#/comportement">Ouvrir l’analyse comportementale</a></p></div>
  </div>`;
  if (!history.length) {
    container.innerHTML = `<h1>Résultats et historique</h1>
    <div class="card empty"><div class="icon">📊</div>
      <p><strong>Aucune évaluation terminée pour le moment.</strong><br>
      Tes rapports apparaîtront ici après ton premier test.</p>
      <a class="btn" href="#/tests">Choisir un test</a></div>
    ${analysisNav}`;
    return;
  }
  container.innerHTML = `
  <h1>Résultats et historique</h1>
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${stats.totalTests}</div><p class="muted">Évaluations</p></div>
    <div class="card"><div class="stat-num">${stats.avgPercent} %</div><p class="muted">Réussite moyenne</p></div>
    <div class="card"><div class="stat-num">${stats.best} %</div><p class="muted">Meilleure réussite</p></div>
    <div class="card"><div class="stat-num">${stats.last.experimentalIndex}</div>
      <p class="muted">Dernier indice expérimental (pas un QI)</p></div>
  </div>
  <div class="card" style="margin-top:16px">
    <h3>Progression par famille (dernière mesure)</h3>
    ${FAMILIES.map((f) => {
      const v = stats.familyProgress[f.id];
      return `<p style="margin:10px 0 4px"><strong>${esc(f.short)}</strong>
        <span class="muted">${v === undefined ? 'pas encore testé' : v + ' %'}</span></p>
        <div class="progress" role="progressbar" aria-label="${esc(f.short)}" aria-valuenow="${Math.max(0, Math.min(100, Number(v) || 0))}" aria-valuemin="0" aria-valuemax="100"><div style="width:${Math.max(0, Math.min(100, Number(v) || 0))}%"></div></div>`;
    }).join('')}
  </div>
  <h2>Historique des évaluations</h2>
  <p class="muted">Coche deux évaluations pour les comparer, ou ouvre un rapport complet.</p>
  <div id="history-list">
  ${history.map((e) => `<div class="card" style="margin-bottom:12px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
    <label style="display:flex;gap:10px;align-items:flex-start;flex:1;min-width:240px">
      <input type="checkbox" class="compare-check" value="${esc(e.id)}" style="width:26px;height:26px;margin-top:4px;flex:none" aria-label="Choisir ${esc(e.title)} pour la comparaison">
      <span><strong>${esc(e.title)}</strong><br>
      <span class="muted">${esc(new Date(e.date).toLocaleString('fr-FR'))} · mode ${e.mode === 'child' ? 'Enfant' : 'Adulte'}
      · durée ${formatDuration(e.durationMs)}</span></span>
    </label>
    <div class="meta-row">
      <span class="badge ${e.percent >= 70 ? 'ok' : e.percent >= 40 ? 'warn' : 'bad'}">${e.percent >= 70 ? '✓' : e.percent >= 40 ? '●' : '▲'} ${e.correct}/${e.total} · ${e.percent} %</span>
      <a class="btn small secondary" href="#/rapport/${esc(e.id)}">Ouvrir le rapport</a>
      <a class="btn small secondary" href="#/rapport-expert/${esc(e.id)}">Rapport expert</a>
      <button type="button" class="btn small danger" data-delete="${esc(e.id)}">Supprimer</button>
    </div>
  </div>`).join('')}
  </div>
  <p><button type="button" class="btn" id="btn-compare" disabled>Comparer les 2 évaluations cochées</button></p>
  <p class="muted">Rappel : les scores évoluent aussi avec la familiarité des exercices
  (effets d’apprentissage) ; une hausse ne prouve pas une hausse de l’intelligence.</p>
  ${analysisNav}
  `;

  const checks = [...container.querySelectorAll('.compare-check')];
  const compareBtn = container.querySelector('#btn-compare');
  checks.forEach((c) => c.addEventListener('change', () => {
    const selected = checks.filter((x) => x.checked);
    if (selected.length > 2) { c.checked = false; toast('Deux évaluations maximum pour la comparaison.'); }
    compareBtn.disabled = checks.filter((x) => x.checked).length !== 2;
  }));
  compareBtn.addEventListener('click', () => {
    const [a, b] = checks.filter((x) => x.checked).map((x) => x.value);
    navigate(`#/comparer/${a}/${b}`);
  });

  // Suppression en 2 clics.
  container.querySelectorAll('[data-delete]').forEach((btn) => {
    let armed = false;
    btn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        btn.textContent = 'Confirmer la suppression ?';
        setTimeout(() => { armed = false; btn.textContent = 'Supprimer'; }, 4000);
        return;
      }
      deleteHistoryEntry(btn.dataset.delete);
      toast('Évaluation supprimée de l’historique.');
      viewResults(container, { navigate });
    });
  });
}

export function viewReport(container, { id }) {
  const history = loadHistory();
  const entry = history.find((e) => e.id === id);
  if (!entry) {
    container.innerHTML = '<div class="card empty"><p>Rapport introuvable (peut-être supprimé).</p><a class="btn" href="#/resultats">Retour à l’historique</a></div>';
    return;
  }
  if (isDualTaskEntry(entry)) {
    container.innerHTML = `
    <p class="no-print"><a class="btn secondary small" href="#/resultats">← Historique</a>
    <a class="btn secondary small" href="#/double-tache">Page Double tâche</a></p>
    ${dualTaskReportHTML(dualTaskReportFromEntry(entry), { date: entry.date })}`;
    return;
  }
  const idx = history.findIndex((e) => e.id === id);
  const previous = history.slice(idx + 1).find((e) => !isDualTaskEntry(e)) || null;
  container.innerHTML = `
    <p class="no-print" style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn secondary small" href="#/resultats">← Historique</a>
      <a class="btn small" href="#/rapport-expert/${esc(entry.id)}">Rapport expert (12 parties)</a>
      <button type="button" class="btn secondary small" id="btn-pdf">📄 Rapport PDF</button>
      <button type="button" class="btn secondary small" id="btn-print">🖨 Imprimer</button>
    </p>
    ${(entry.kind === 'nonverbal' || entry.source === 'nonverbal') ? nonverbalReportHTML(entry) : ''}
    ${reportHTML(entry, { previous })}`;
  bindTabs(container);
  container.querySelector('#btn-print').addEventListener('click', () => window.print());
  container.querySelector('#btn-pdf').addEventListener('click', () => {
    try { downloadReportPdf(entry); toast('Rapport PDF téléchargé (généré localement, sans serveur).'); }
    catch (err) { toast(`Échec de génération du PDF : ${err && err.message ? err.message : 'erreur inconnue'}`); }
  });
}

export function viewCompare(container, { idA, idB }) {
  const history = loadHistory();
  const a = history.find((e) => e.id === idA);
  const b = history.find((e) => e.id === idB);
  if (!a || !b) {
    container.innerHTML = '<div class="card empty"><p>Une des évaluations est introuvable.</p><a class="btn" href="#/resultats">Retour à l’historique</a></div>';
    return;
  }
  // Ordre chronologique : la plus ancienne d'abord.
  const [first, second] = new Date(a.date) <= new Date(b.date) ? [a, b] : [b, a];
  container.innerHTML = `<p><a href="#/resultats">← Historique</a></p>${compareHTML(first, second)}`;
}


/* ---------- Étape 13 : page Analyse cognitive ---------- */
export function viewAnalysis(container, { navigate }) {
  const history = loadHistory();
  const analysis = analyzeHistory(history);
  if (!history.length || !analysis.totalQuestions) {
    container.innerHTML = `<h1>Analyse cognitive</h1>
    <div class="card empty"><div class="icon">🧠</div>
      <p><strong>Pas encore de données à analyser.</strong><br>
      Termine une première évaluation : tes erreurs seront classées ici par type,
      catégorie et domaine, avec des exercices recommandés.</p>
      <a class="btn" href="#/tests">Choisir un test</a></div>
    <div class="notice" style="margin-top:16px">${esc(ANALYSIS_DISCLAIMER)}</div>`;
    return;
  }
  const bar = (percent) => {
    const v = Math.max(0, Math.min(100, Number(percent) || 0));
    return `<div class="progress" role="progressbar" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="100"><div style="width:${v}%"></div></div>`;
  };
  container.innerHTML = `
  <h1>Analyse cognitive</h1>
  <p class="lead">Analyse de tes erreurs sur ${analysis.totalEvaluations} évaluation(s) :
  ${analysis.totalErrors} erreur(s) sur ${analysis.totalQuestions} questions
  (${analysis.errorRatePercent} % d’erreurs). Classification heuristique, à lire
  comme des pistes d’entraînement, jamais comme un diagnostic.</p>
  ${tabsHTML('analyse', 'Sections de l’analyse cognitive', [
    { id: 'ensemble', label: 'Vue d’ensemble', html: `
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${analysis.totalEvaluations}</div><p class="muted">Évaluations analysées</p></div>
    <div class="card"><div class="stat-num">${analysis.totalQuestions}</div><p class="muted">Questions</p></div>
    <div class="card"><div class="stat-num">${analysis.totalErrors}</div><p class="muted">Erreurs</p></div>
    <div class="card"><div class="stat-num">${analysis.errorRatePercent} %</div><p class="muted">Taux d’erreur</p></div>
  </div>
    ` },
    { id: 'erreurs', label: '❌ Erreurs', html: `
  <div class="card" style="margin-top:16px">
    <h3>Erreurs les plus fréquentes</h3>
    ${analysis.byErrorType.length ? analysis.byErrorType.map((t) => `
      <p style="margin:12px 0 4px"><strong>${esc(t.name)}</strong>
        <span class="muted">${t.count} fois · ${t.sharePercent} % des erreurs classées</span></p>
      ${bar(t.sharePercent)}
      ${t.examples && t.examples.length ? `<details style="margin:6px 0 10px">
        <summary class="muted">Voir des exemples et leurs corrections</summary>
        ${t.examples.map((ex) => `<div class="review-item wrong">
          <p><strong>${esc(ex.prompt)}</strong></p>
          <p>Ta réponse : <strong>${esc(ex.given)}</strong> · Bonne réponse :
          <strong>${esc(ex.expected)}</strong></p>
          <p class="muted">${esc(ex.explanation || '')}</p>
        </div>`).join('')}
      </details>` : ''}`).join('')
      : '<p class="muted">Aucune erreur classée pour le moment.</p>'}
  </div>
  <h2>Dernières erreurs et leurs corrections</h2>
  ${analysis.recentErrors.length ? analysis.recentErrors.map((ex) => `
    <div class="review-item wrong">
      <p><span class="badge bad">${esc(ex.category || 'Erreur')}</span>
      ${ex.level ? `<span class="badge">${esc(ex.level)}</span>` : ''}</p>
      <p><strong>${esc(ex.prompt)}</strong></p>
      <p>Ta réponse : <strong>${esc(ex.given)}</strong><br>
      Bonne réponse : <strong>${esc(ex.expected)}</strong></p>
      <p class="muted">${esc(ex.explanation || '')}</p>
    </div>`).join('')
    : '<div class="card empty"><p>Aucune erreur récente. Beau travail !</p></div>'}
    ` },
    { id: 'domaines', label: 'Domaines', html: `
  <div class="grid grid-2" style="margin-top:16px">
    <div class="card">
      <h3>Catégories les plus difficiles</h3>
      ${analysis.hardestCategories.length ? analysis.hardestCategories.map((c) => `
        <p style="margin:10px 0 4px"><strong>${esc(c.category)}</strong>
        <span class="muted">${c.percent} % de réussite (${c.correct}/${c.total})</span></p>
        ${bar(c.percent)}`).join('') : '<p class="muted">Pas assez de données.</p>'}
      <h3>Domaines</h3>
      ${analysis.byDomain.map((d) => `
        <p style="margin:10px 0 4px"><strong>${esc(d.name)}</strong>
        <span class="muted">${d.percent} % (${d.correct}/${d.total})</span></p>
        ${bar(d.percent)}`).join('')}
    </div>
    <div class="card">
      <h3>Catégories les plus réussies</h3>
      ${analysis.easiestCategories.length ? analysis.easiestCategories.map((c) => `
        <p style="margin:10px 0 4px"><strong>${esc(c.category)}</strong>
        <span class="muted">${c.percent} % de réussite (${c.correct}/${c.total})</span></p>
        ${bar(c.percent)}`).join('') : '<p class="muted">Pas assez de données.</p>'}
      <h3>Tendance</h3>
      <p>${esc(analysis.trend && analysis.trend.message ? analysis.trend.message : 'Historique encore trop court pour une tendance.')}</p>
    </div>
  </div>
    ` },
    { id: 'recommandations', label: 'Recommandations', html: `
  <div class="card" style="margin-top:16px">
    <h3>Exercices recommandés</h3>
    ${analysis.recommendations.length ? analysis.recommendations.map((r) => `
      <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line);padding:12px 0">
        <div style="flex:1;min-width:240px"><strong>${esc(r.category || r.domain || 'Entraînement ciblé')}</strong>
        <p class="muted" style="margin:2px 0 0">${esc(r.reason)}</p></div>
        <a class="btn secondary" href="${esc(r.route)}">S’entraîner</a>
      </div>`).join('')
      : '<p class="muted">Continue les parcours variés : aucune faiblesse nette ne ressort pour le moment.</p>'}
  </div>
    ` },
  ])}
  <div class="notice" style="margin-top:16px">${esc(ANALYSIS_DISCLAIMER)}</div>`;
  bindTabs(container);
}
export function viewProfile(container, { navigate, applyPreferences }) {
  const profile = loadProfile();
  const cfg = modeConfig(profile.mode);
  container.innerHTML = `
  <h1>Profil local</h1>
  <p class="lead">Ces informations restent sur ton appareil (localStorage), rien n’est envoyé sur un serveur.
  ${profile.mode === 'child' ? 'Pour le parcours enfant, aucune donnée personnelle n’est nécessaire : un surnom suffit.' : ''}</p>
  ${!storageAvailable() ? '<div class="notice">Le stockage local est bloqué par le navigateur : les données ne seront conservées que pendant cette session.</div>' : ''}
  <h2>Mes résultats</h2>
  <div class="hub-grid">
    <a class="hub-link" href="#/resultats"><strong>Résultats et historique</strong><span>Toutes tes évaluations et rapports</span></a>
    <a class="hub-link" href="#/analyse"><strong>Analyse cognitive</strong><span>Erreurs classées et exercices recommandés</span></a>
    <a class="hub-link" href="#/profil-cognitif"><strong>Profil cognitif</strong><span>Radar et évolution par domaine</span></a>
    <a class="hub-link" href="#/suivi"><strong>Suivi &amp; comparaison</strong><span>Sessions comparées dans le temps</span></a>
    <a class="hub-link" href="#/comportement"><strong>Analyse comportementale</strong><span>Temps, changements et conditions de passation</span></a>
    <a class="hub-link" href="#/comparaison-instruments"><strong>Comparaison entre instruments</strong><span>Résultats entre instruments, sans moyenne de QI</span></a>
  </div>
  <h2>Compte, réglages et outils</h2>
  <div class="hub-grid">
    ${profile.mode === 'child' ? '' : '<a class="hub-link" href="#/compte"><strong>Compte &amp; synchronisation</strong><span>Compte Google facultatif (adultes)</span></a>'}
    <a class="hub-link" href="#/parametres"><strong>Paramètres</strong><span>Thème, texte, contraste, animations, chronomètre</span></a>
    <a class="hub-link" href="#/confidentialite"><strong>Confidentialité</strong><span>Ce qui est stocké, où, et comment l’effacer</span></a>
    <a class="hub-link" href="#/donnees"><strong>Gestion des données</strong><span>Sauvegarde, restauration, suppression</span></a>
    <a class="hub-link" href="#/editeur"><strong>Éditeur d’exercices</strong><span>Crée tes propres questions</span></a>
    <a class="hub-link" href="#/statistiques"><strong>Statistiques des exercices</strong><span>Réussite, temps et discrimination locales</span></a>
    <a class="hub-link" href="#/examinateur"><strong>Examinateur</strong><span>Préparer une passation sous pseudonyme</span></a>
    <a class="hub-link" href="#/premium"><strong>Gratuit &amp; Premium</strong><span>Tout l’existant reste gratuit</span></a>
    <a class="hub-link" href="#/apropos"><strong>À propos de NOETIQ</strong><span>Ce que c’est, ce que ce n’est pas, limites</span></a>
  </div>
  <div style="margin:16px 0">${modeSelector(profile)}</div>
  ${difficultySelector(profile)}
  <form class="card" id="profile-form">
    <label class="field"><span>${profile.mode === 'child' ? 'Surnom' : 'Pseudo'}</span>
      <input type="text" id="f-nickname" maxlength="40" value="${esc(profile.nickname)}" placeholder="Ex. : Alex"></label>
    <label class="field"><span>Tranche d’âge (pour la progression par âge, sans norme associée)</span>
      <select id="f-age">
        <option value="">Non renseignée</option>
        ${cfg.ageBrackets.map((b) => `<option value="${esc(b)}" ${profile.ageBracket === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}
      </select></label>
    <p class="muted">${profile.mode === 'child'
      ? 'Minimisation (enfant) : surnom et tranche d’âge sont facultatifs et peuvent rester vides. Aucun nom réel, aucune date de naissance, aucune coordonnée ne sont demandés ni nécessaires.'
      : 'Surnom et tranche d’âge sont facultatifs : laisse-les vides si tu préfères ne rien renseigner.'}</p>
    <p style="margin-top:18px"><button type="submit" class="btn">Enregistrer</button></p>
  </form>
  ${profile.mode === 'child' ? '' : `<div class="card" style="margin-top:16px">
    <h3>Compte &amp; synchronisation</h3>
    <p class="muted">Compte Google facultatif (adultes) pour synchroniser ton historique
    et ton profil entre appareils, après ton consentement explicite. Sans compte,
    tout reste sur cet appareil.</p>
    <p><a class="btn secondary" href="#/compte">Ouvrir mon compte</a></p>
  </div>`}
  <div class="card" style="margin-top:16px">
    <h3>Paramètres d’affichage et d’accessibilité</h3>
    <p class="muted">Thème clair/sombre/automatique, taille du texte, contraste élevé,
    consignes simplifiées, animations et chronomètre sont regroupés dans les Paramètres.
    Ils sont enregistrés dans chaque évaluation pour la comparabilité.</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <a class="btn secondary" href="#/parametres">Paramètres</a>
      <a class="btn secondary" href="#/confidentialite">Confidentialité</a>
      <a class="btn secondary" href="#/donnees">Gestion des données</a>
    </p>
  </div>
  <div class="card" style="margin-top:16px">
    <h3>Rôle d’utilisation</h3>
    <p class="muted">Participant : tu passes les évaluations. Examinateur : tu prépares des
    passations pour un participant sous pseudonyme (page Examinateur). Réglage local sur cet
    appareil, sans mot de passe : ce n’est pas un contrôle d’accès réel et le mode examinateur
    n’est ni une certification professionnelle ni un substitut d’administration standardisée.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap" role="group" aria-label="Choisir le rôle">
      <button type="button" class="btn ${profile.role !== 'examiner' ? '' : 'secondary'}" data-role="participant">Participant</button>
      <button type="button" class="btn ${profile.role === 'examiner' ? '' : 'secondary'}" data-role="examiner">Examinateur</button>
    </div>
  </div>
  <div class="card" style="margin-top:16px">
    <h3>Normes psychométriques</h3>
    <p class="muted">${esc(scoringVersionLabel())}. ${esc(calibrationStatus().message)}</p>
    <p class="muted">Aucune norme n’est inventée : sans table normative validée importée,
    aucun score standardisé, percentile ou âge mental n’est produit. L’import n’accepte que
    des tables au format documenté (voir README) : identifiant, version, population de
    référence, tranche d’âge, date de validation, provenance, méthode de calcul et statut
    (Expérimental / En cours de validation / Validé selon un protocole documenté). Seul le
    statut « Validé selon un protocole documenté » autorise scores standardisés et percentiles ;
    les anciennes tables sont reclassées « Expérimental » par prudence. Les tables invalides
    ou incomplètes sont refusées. L’app ne peut pas vérifier la provenance
    scientifique d’une table : n’importe que des normes obtenues légalement.</p>
    <label class="field"><span>Importer une table normative (JSON)</span>
      <input type="file" id="f-norms" accept="application/json,.json"></label>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn secondary" id="btn-norms-clear">Retirer les normes importées</button>
    </p>
    <p class="muted" id="norms-status" role="status"></p>
  </div>
  <div class="card" style="margin-top:16px">
    <h3>Tes données</h3>
    <p class="muted">Sauvegarde complète, restauration validée et suppression définitive
    sont regroupées dans la Gestion des données. Les données restent en clair sur cet
    appareil, sans chiffrement (voir Confidentialité).</p>
    <p style="display:flex;gap:10px;flex-wrap:wrap">
      <button type="button" class="btn secondary" id="btn-export">Exporter la sauvegarde JSON</button>
      <a class="btn secondary" href="#/donnees">Gestion des données</a>
      <a class="btn secondary" href="#/confidentialite">Confidentialité</a>
    </p>
  </div>`;
  bindModeSelector(container, () => viewProfile(container, { navigate, applyPreferences }));
  bindDifficultySelector(container, () => viewProfile(container, { navigate, applyPreferences }));
  container.querySelectorAll('[data-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const p = loadProfile();
      p.role = btn.dataset.role;
      saveProfile(p);
      toast(p.role === 'examiner' ? 'Rôle examinateur activé (local).' : 'Rôle participant activé.');
      viewProfile(container, { navigate, applyPreferences });
    });
  });
  const normsInput = container.querySelector('#f-norms');
  if (normsInput) normsInput.addEventListener('change', async () => {
    const status = container.querySelector('#norms-status');
    const file = normsInput.files && normsInput.files[0];
    if (!file) return;
    if (file.size > 1024 * 1024) {
      if (status) status.textContent = 'Import refusé : fichier trop volumineux (1 Mio max pour une table de normes).';
      return;
    }
    try {
      const table = JSON.parse(await file.text());
      const res = importNormTable(table);
      if (res.ok) {
        toast(`Normes importées (version ${res.version}).`);
        viewProfile(container, { navigate, applyPreferences });
      } else if (status) {
        status.textContent = `Import refusé : ${res.errors.join(' ; ')}`;
      }
    } catch {
      if (status) status.textContent = 'Import refusé : fichier JSON illisible.';
    }
  });
  const normsClear = container.querySelector('#btn-norms-clear');
  if (normsClear) normsClear.addEventListener('click', () => {
    clearNormTable();
    toast('Normes importées retirées : retour aux résultats expérimentaux.');
    viewProfile(container, { navigate, applyPreferences });
  });
  container.querySelector('#profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const p = loadProfile();
    p.nickname = container.querySelector('#f-nickname').value.trim().slice(0, 40);
    p.ageBracket = container.querySelector('#f-age').value;
    saveProfile(p);
    applyPreferences();
    toast('Profil enregistré.');
  });
  container.querySelector('#btn-export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(exportAllData(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `noetiq-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('Sauvegarde JSON téléchargée (données en clair : à conserver en lieu sûr).');
  });
}

export function viewAbout(container) {
  container.innerHTML = `
  <h1>À propos de NOETIQ</h1>
  <div class="card">
    <h3>Outils avancés</h3>
    <div class="wizard-choices">
      <a class="wizard-choice" href="#/editeur"><strong>✏️ Éditeur d’exercices</strong><span>Crée tes propres questions.</span></a>
      <a class="wizard-choice" href="#/statistiques"><strong>📊 Statistiques des exercices</strong><span>Réussite, temps, discrimination de tes exercices.</span></a>
      <a class="wizard-choice" href="#/examinateur"><strong>🎓 Examinateur</strong><span>Préparer une passation pour quelqu’un d’autre (expérimental).</span></a>
      <a class="wizard-choice" href="#/formes"><strong>🔀 Formes parallèles</strong><span>Retester sans répéter les mêmes questions.</span></a>
      <a class="wizard-choice" href="#/premium"><strong>💎 Gratuit &amp; Premium</strong><span>Tout l’existant reste gratuit.</span></a>
      <a class="wizard-choice" href="#/evaluations-cognitives"><strong>🧭 Évaluations cognitives</strong><span>Instruments réels, licences, ce qui est intégré ou non — et pourquoi aucun QI clinique.</span></a>
      <a class="wizard-choice" href="#/scientifique"><strong>🔬 Tableau de bord scientifique</strong><span>Préparer la validation : échantillon local, indicateurs descriptifs, rien de validé pour l’instant.</span></a>
      <a class="wizard-choice" href="#/evaluations-cognitives"><strong>🗂️ Banque de tests</strong><span>Inventaire documenté des véritables instruments (WAIS, WISC, Raven, Mensa, ICAR, Sandia…) : ce qui est détenu, autorisé ou interdit, et pourquoi.</span></a>
      <a class="wizard-choice" href="#/tests-authentiques"><strong>🏛️ Tests authentiques</strong><span>Tous les instruments par catégorie, origine étiquetée : originaux NOETIQ expérimentaux, questionnaires importés validés, fiches documentaires non intégrées et pourquoi.</span></a>
      <a class="wizard-choice" href="#/comparaison-instruments"><strong>⚖️ Comparaison entre instruments</strong><span>Résultats réels entre instruments, règles strictes : pas de bruts comparés directement, pas d’équivalence, pas de moyenne de QI.</span></a>
      <a class="wizard-choice" href="#/laboratoire-auditif"><strong>🎧 Laboratoire auditif</strong><span>150 exercices auditifs originaux, entraînement et évaluation contrôlée, score expérimental distinct — jamais un QI.</span></a>
      <a class="wizard-choice" href="#/importer"><strong>📥 Importer un questionnaire</strong><span>Questionnaire que tu possèdes ou es autorisé à utiliser (JSON, CSV, PDF, DOCX, image) : correction, validation locale, passation, QI uniquement par table normative importée.</span></a>
    </div>
  </div>
  <div class="card">
    <h3>Ce que c’est</h3>
    <p>Une plateforme d’entraînement cognitif : raisonnement logique et visuel, raisonnement
    numérique, compréhension verbale, mémoire de travail, vitesse de traitement et intelligence
    spatiale. Tous les exercices sont originaux, inspirés des grands domaines étudiés en
    psychométrie, sans reproduire les items des tests commerciaux.</p>
    <h3>Parcours adulte et enfant</h3>
    <p>Le parcours <strong>Adulte</strong> s’inspire des domaines des batteries pour adultes
    (type WAIS-IV/V) ; le parcours <strong>Enfant</strong> s’inspire des domaines des batteries
    pour enfants (type WISC-V), avec consignes adaptées, durées allongées et interface ludique.
    Dans les deux cas : domaines seulement, jamais les questions ni les normes de ces batteries.</p>
    <h3>Ce que ce n’est pas</h3>
    <p>Ce n’est pas un test de QI officiel et cela ne remplace pas un examen psychologique
    professionnel. Aucun pourcentage de réussite n’est transformé en QI : les rapports affichent
    des indicateurs de performance (bonnes/mauvaises réponses, % de réussite, temps moyen,
    performance par niveau) et un indice de performance <em>expérimental</em> clairement identifié.</p>
    <h3>Étude pilote (en préparation)</h3>
    <p>NOETIQ n’a pas encore été testé sur un échantillon de participants : les difficultés
    des exercices sont fixées par construction, pas mesurées. Une étude pilote est prévue
    (protocole dans le fichier <code>PILOTE.md</code> du projet) pour vérifier la clarté des
    consignes, les durées réelles et le comportement de chaque exercice, à partir de
    passations volontaires et d’exports anonymisés, avec consentement explicite. Ce pilote
    servira à corriger les exercices défectueux ; il ne produira ni normes, ni percentiles,
    ni QI. Tant qu’aucun étalonnage représentatif n’aura été réalisé et documenté, l’indice
    0-100 reste expérimental et aucun score standardisé n’est affiché.</p>
    <h3>Normes et scores standardisés</h3>
    <p>L’architecture du code prévoit l’intégration ultérieure de normes validées, de scores
    standardisés et d’intervalles de confiance (voir <code>js/psychometrics.js</code> et le README). Tant qu’aucune
    norme calibrée n’est intégrée, aucun score standard ni QI n’est produit.</p>
    <h3>Tes données</h3>
    <p>Profil, préférences et historique sont stockés uniquement dans ton navigateur
    (localStorage), en clair et sans chiffrement. Aucun compte, aucun serveur, aucune
    collecte, aucune dépendance externe. Détail dans la page
    <a href="#/confidentialite">Confidentialité</a> ; sauvegarde, restauration et
    suppression totale dans la <a href="#/donnees">Gestion des données</a> ;
    thème, contraste et consignes simplifiées dans les
    <a href="#/parametres">Paramètres</a>.</p>
    <h3>Banque intelligente, adaptatif, analyse</h3>
    <p>La banque compte désormais la banque de base plus 15 catégories supplémentaires
    (analogies visuelles, rotation 3D, déductif, inductif, mémoire visuelle et auditive
    simulée, règles cachées, problèmes à plusieurs étapes…). Les questions sont choisies
    intelligemment selon ton historique d’utilisation et tes performances, pour éviter les
    répétitions. Trois modes de difficulté : Standard, Adaptatif (la difficulté évolue par
    domaine) et Expert. La page <strong>Analyse cognitive</strong> classe tes erreurs par
    type et propose des exercices ciblés — sans jamais diagnostiquer quoi que ce soit.</p>
    <h3>Évaluations approfondies</h3>
    <p>Trois batteries (courte, standard, approfondie) couvrent les six domaines avec
    entraînement non noté, transitions guidées et pauses facultatives. Présentation
    formelle, mais toujours expérimentale : pas une administration officielle WAIS/WISC.</p>
    <h3>Profil cognitif, suivi, entraînement, examinateur</h3>
    <p>Le <strong>Profil cognitif</strong> agrège tes évaluations (radar, histogramme, courbe
    d’évolution, répartition des erreurs, régularité) avec des explications accessibles et des
    performances <em>relatives à toi-même</em>, jamais à une population. Le <strong>Suivi</strong>
    compare les sessions avec filtres et avertissements de comparabilité. L’<strong>Entraînement</strong>
    est strictement séparé des évaluations : historique distinct, correction immédiate, aucun score
    psychométrique n’en est issu. Le mode <strong>Examinateur</strong> prépare des passations sous
    pseudonyme, avec observations et exports ; outil expérimental local, pas une certification.</p>
    <h3>Audit qualité et validation (étape 25)</h3>
    <p>Un audit technique et psychométrique est tenu dans le fichier <code>AUDIT.md</code>
    du projet, avec un script d’audit automatisé (<code>tools/audit.mjs</code>) : 262 exercices
    vérifiés, générateurs échantillonnés sans instance invalide, biais de position des bonnes
    réponses et de longueur des options détectés puis corrigés. <strong>Terminé</strong> :
    entraînement, évaluations expérimentales, suivi, accessibilité, hors ligne.
    <strong>Expérimental</strong> : indice 0-100, adaptatif, analyse d’erreurs, examinateur.
    <strong>Nécessite une validation scientifique</strong> : toute norme, percentile ou score
    standardisé — étude pilote, analyse d’items, fidélité, validité et étalonnage représentatif
    sont documentés mais pas encore réalisés. Aucun résultat NOETIQ n’est un QI.</p>
    <h3>Éditeur, matrices, statistiques, architecture (étapes 26-30)</h3>
    <p>L’<strong>Éditeur d’exercices</strong> permet de créer ses propres questions
    (image ou SVG assaini) sans toucher au code ni aux résultats historiques ;
    elles rejoignent l’entraînement, et les évaluations seulement si tu l’actives
    explicitement — elles sont alors signalées dans l’historique. L’<strong>Atelier
    matrices</strong> génère des matrices visuelles originales dont l’unicité de la
    bonne réponse est vérifiée automatiquement, et ces matrices alimentent aussi la
    banque. Les <strong>Statistiques des exercices</strong> décrivent tes données
    locales (réussite, temps médian, abandons, discrimination quand l’effectif le
    permet) : c’est un outil de contrôle qualité, pas une validation
    psychométrique. La page <strong>Gratuit &amp; Premium</strong> présente
    l’architecture future : tout ce qui existe reste gratuit et fonctionnel, le
    premium/professionnel est « à venir », sans paiement. L’audit global et
    l’architecture sont documentés dans <code>ARCHITECTURE.md</code> du projet :
    <strong>terminé</strong> — moteur, banque, rapports, hors ligne, éditeur,
    matrices, statistiques locales ; <strong>expérimental</strong> — indice 0-100,
    adaptatif, analyse d’erreurs, examinateur ; <strong>à valider
    scientifiquement</strong> — normes, percentiles, fidélité, validité.</p>
    <h3>Cadre scientifique, formes parallèles, mémoire &amp; attention (étapes 31-35)</h3>
    <p>NOETIQ distingue rigoureusement <strong>performances observées</strong> et
    <strong>mesures psychométriques validées</strong> : chaque norme porte un statut
    (Expérimental / En cours de validation / Validé selon un protocole documenté) et seule
    une norme validée autorise scores standardisés et percentiles. La calibration des
    exercices (distracteurs, difficulté observée, DIF quand les effectifs le permettent)
    ne valide jamais un exercice à elle seule. Les <strong>formes parallèles A-D</strong>
    limitent la mémorisation, sans équivalence démontrée. La batterie
    <strong>Mémoire &amp; attention</strong> couvre 10 types de mémoire dont le rappel
    différé, et l’attention sélective, soutenue et la flexibilité — des indicateurs
    d’entraînement, pas des mesures cliniques. Accès direct :
    <a href="#/matrices">Atelier matrices</a> · <a href="#/premium">Gratuit &amp; Premium</a> ·
    <a href="#/formes">Formes parallèles</a> · <a href="#/memoire-attention">Mémoire &amp; attention</a> ·
    <a href="#/editeur">Éditeur d’exercices</a> · <a href="#/statistiques">Statistiques des exercices</a> ·
    <a href="#/examinateur">Examinateur</a> ·
    <a href="#/passation">Passation complète</a> ·
    <a href="#/laboratoire">Laboratoire cognitif</a> ·
    <a href="#/non-verbal">Raisonnement non verbal</a> ·
    <a href="#/double-tache">Double tâche (expérimental)</a> ·
    <a href="#/comportement">Comportement &amp; conditions</a>.</p>
    <h3>Passation complète, rapport expert, laboratoire, non verbal (étapes 41-46)</h3>
    <p>La <a href="#/passation">Passation complète</a> structure l’expérience en 5 phases
    (accueil et vérification technique, familiarisation, évaluation, clôture, rapport),
    avec verrouillage des réponses au choix — expérience indépendante, jamais une
    administration officielle WAIS/WISC. Le <strong>rapport expert</strong> (depuis chaque
    rapport) décrit la session en 12 parties, avec des commentaires uniquement fondés sur
    les résultats observés. Le <a href="#/laboratoire">Laboratoire cognitif</a> est un espace
    d’exploration séparé des évaluations. Le parcours
    <a href="#/non-verbal">Raisonnement non verbal</a> limite la dépendance au langage, sans
    être culturellement neutre ni une mesure universelle de l’intelligence.
    Accès aussi : <a href="#/examinateur">Examinateur</a> ·
    <a href="#/formes">Formes parallèles</a> ·
    <a href="#/memoire-attention">Mémoire &amp; attention</a>.</p>
    <h3>Ergonomie des épreuves : changements signalés (étape 45)</h3>
    <ul>${ERGONOMY_CHANGES.map((c) => `<li><strong>${esc(c.title)}</strong> — ${esc(c.description)} <span class="muted">(${esc(c.comparability)})</span></li>`).join('')}</ul>
    <p class="muted">La version d’ergonomie est enregistrée dans chaque session et prise en
    compte dans les avertissements de comparabilité : les conditions de passation ne sont
    jamais modifiées en silence.</p>
    <h3>Interpréter ses progrès</h3>
    <p>Les scores s’améliorent aussi par familiarité avec les exercices (effets d’apprentissage).
    Compare tes évaluations avec prudence : une hausse de score ne prouve pas une hausse
    de l’intelligence, et une baisse peut simplement refléter la fatigue du jour.</p>
  </div>`;
}
