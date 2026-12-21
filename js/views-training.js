// Étape 19 — Vue entraînement (#/entrainement, route à brancher dans app.js).
// Tableau de bord, exercices quotidiens, défis, séries par domaine avec
// correction immédiate (TestEngine en mode training:true).
// Séparation stricte : rien ici n'écrit dans l'historique d'évaluations
// et aucun indice psychométrique n'est affiché.

import { esc, icon, toast } from './ui.js';
import { loadProfile, loadQuestionUsage } from './storage.js';
import { formatDuration } from './timer.js';
import { TestEngine } from './test-engine.js';
import {
  TRAINING_CHALLENGES, TRAINING_DISCLAIMER,
  trainingDomainById, challengeById, trainingDashboardData,
  dailyTraining, localDateStr, selectTrainingQuestions,
  selectChallengeQuestions, recordTrainingSession, setTrainingObjective,
  trainingLevelForPoints,
} from './training.js';
import {
  evaluateAchievementsNow, setAchievementsInTest,
} from './views-achievements.js';

const SERIES_SIZES = [5, 8, 12];

function progressBar(percent) {
  return `<div class="progress"><div style="width:${Math.max(0, Math.min(100, percent || 0))}%"></div></div>`;
}

/* Lance une série d'entraînement dans le conteneur. Le moteur gère la
   correction immédiate ; onFinish enregistre dans l'historique
   d'entraînement SÉPARÉ puis affiche le résumé (sans indice). */
function launchSeries(container, ctx, { title, testId, questions, seriesType, domainId = null, challengeId = null }) {
  if (!questions.length) {
    toast('Aucun exercice disponible pour cette série.');
    return;
  }
  const profile = loadProfile();
  const engine = new TestEngine({
    container,
    testId,
    title,
    kind: 'training',
    mode: profile.mode,
    questions,
    // Limite généreuse : l'entraînement n'est pas une épreuve chronométrée.
    timeLimitMin: Math.max(15, questions.length * 3),
    allowBack: false,
    difficultyMode: 'standard',
    training: true,
    onFinish: (summary) => {
      cleanup();
      const { entry, state, levelUps } = recordTrainingSession({
        ...summary, seriesType, domainId, challengeId,
      });
      renderSeriesSummary(container, ctx, entry, state, levelUps);
      // Étape 58 : succès évalués après la série (jamais pendant) ;
      // XP « défi du jour » une seule fois par jour si série du jour.
      setAchievementsInTest(false);
      try {
        evaluateAchievementsNow({
          action: seriesType === 'daily' ? 'daily' : null,
          route: '#/entrainement',
        });
      } catch { /* silencieux : le résumé prime */ }
    },
    onExit: () => {
      cleanup();
      setAchievementsInTest(false);
      viewTraining(container, ctx);
    },
  });
  // Le moteur n'est pas suivi par app.js : si l'utilisateur quitte la
  // page par la navigation, on arrête ses chronomètres pour qu'aucune
  // fin de série fantôme ne soit enregistrée.
  const onHashChange = () => { engine.destroy(); cleanup(); };
  const cleanup = () => window.removeEventListener('hashchange', onHashChange);
  window.addEventListener('hashchange', onHashChange);
  setAchievementsInTest(true);
  engine.start();
  window.scrollTo({ top: 0 });
}

function renderSeriesSummary(container, ctx, entry, state, levelUps) {
  const domainDef = entry.domainId ? trainingDomainById(entry.domainId) : null;
  const level = domainDef
    ? trainingLevelForPoints(state.domains[entry.domainId].points) : null;
  container.innerHTML = `
  <h1>Résumé de la série</h1>
  <p class="lead">${esc(entry.title)} — entraînement uniquement :
  ce résumé ne fait pas partie de tes évaluations et ne contient aucun
  indice psychométrique ni QI.</p>
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${entry.correct}/${entry.total}</div><p class="muted">Réussites (${entry.percent} %)</p></div>
    <div class="card"><div class="stat-num">+${entry.pointsEarned}</div><p class="muted">Points d’entraînement</p></div>
    <div class="card"><div class="stat-num">${formatDuration(entry.durationMs)}</div><p class="muted">Durée de la série</p></div>
    <div class="card"><div class="stat-num">${entry.avgMs !== null && entry.avgMs !== undefined ? formatDuration(entry.avgMs) : '—'}</div><p class="muted">Temps moyen par exercice</p></div>
  </div>
  ${levelUps.length ? `<div class="notice" style="margin-top:16px">
    🎉 Niveau d’entraînement supérieur : ${levelUps.map((u) =>
      `<strong>${esc((trainingDomainById(u.domainId) || {}).name || u.domainId)}</strong> passe de ${esc(u.from)} à ${esc(u.to)}`).join(' ; ')}.
    Rappel : ces niveaux sont des repères de pratique, pas des scores normés.</div>` : ''}
  ${level ? `<div class="card" style="margin-top:16px">
    <h3>${esc(domainDef.name)} — niveau ${esc(level.name)}</h3>
    <p class="muted">${level.points} points d’entraînement${level.nextLevel
      ? ` · encore ${level.pointsToNext} points pour le niveau ${esc(level.nextLevel.name)}`
      : ' · niveau maximal atteint'}</p>
    ${progressBar(level.progressPercent)}
  </div>` : ''}
  <div class="card" style="margin-top:16px">
    <h3>Correction détaillée</h3>
    ${entry.details.map((d) => `
    <div class="review-item ${d.correct ? 'correct' : 'wrong'}">
      <p><span class="badge ${d.correct ? 'ok' : 'bad'}">${d.correct ? 'Bonne réponse' : 'À retravailler'}</span>
      <span class="badge">${esc(d.level)}</span> <span class="badge">${esc(d.subcategory || d.category || '')}</span></p>
      <p><strong>${esc(d.prompt)}</strong></p>
      <p>Ta réponse : <strong>${esc(d.given)}</strong> · Bonne réponse : <strong>${esc(d.expected)}</strong></p>
      ${d.explanation ? `<p class="muted">${esc(d.explanation)}</p>` : ''}
    </div>`).join('')}
  </div>
  <p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
    <button type="button" class="btn" id="btn-back-training">Retour à l’entraînement</button>
    <a class="btn secondary" href="#/tests">Aller aux évaluations</a>
  </p>`;
  container.querySelector('#btn-back-training').addEventListener('click', () => viewTraining(container, ctx));
  window.scrollTo({ top: 0 });
}

export function viewTraining(container, ctx = {}) {
  const profile = loadProfile();
  const today = localDateStr();
  const data = trainingDashboardData(today);
  const daily = dailyTraining(today, profile.mode);
  const { streaks, weekly } = data;

  container.innerHTML = `
  <h1>Entraînement</h1>
  <p class="lead">Des séries courtes par domaine, avec correction immédiate et
  explications, pour progresser entre les évaluations.
  Parcours actuel : <strong>${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong>.</p>
  <div class="notice"><strong>Séparé des évaluations :</strong> ${esc(TRAINING_DISCLAIMER)}</div>

  <div class="grid grid-4" style="margin-top:16px">
    <div class="card"><div class="stat-num">${streaks.current} jour${streaks.current > 1 ? 's' : ''}</div>
      <p class="muted">Série en cours${streaks.trainedToday ? ' (aujourd’hui fait ✓)' : ''}<br>Record : ${streaks.best} jour(s)</p></div>
    <div class="card"><div class="stat-num">${weekly.sessions}/${weekly.objective.weeklySessions}</div>
      <p class="muted">Sessions cette semaine</p>${progressBar(weekly.sessionsPercent)}</div>
    <div class="card"><div class="stat-num">${weekly.exercises}/${weekly.objective.weeklyExercises}</div>
      <p class="muted">Exercices cette semaine</p>${progressBar(weekly.exercisesPercent)}</div>
    <div class="card"><div class="stat-num">${data.totalSessions}</div>
      <p class="muted">Séries d’entraînement au total<br>${data.totalExercises} exercices${data.overallPercent !== null ? ` · ${data.overallPercent} % de réussite` : ''}</p></div>
  </div>

  <div class="card" id="defi-quotidien" style="margin-top:16px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
    <div style="flex:1;min-width:240px">
      <h3 style="margin-top:0">Exercices du jour — ${esc(new Date(`${today}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</h3>
      <p class="muted" style="margin:0">${daily.questions.length} exercices, un par domaine.
      La sélection du jour est la même toute la journée.
      ${data.dailyDone ? '<strong>Déjà faits aujourd’hui ✓</strong> (tu peux les refaire, les stimuli générés varieront).' : ''}</p>
    </div>
    <button type="button" class="btn" id="btn-daily">${icon('play', 18)} ${data.dailyDone ? 'Refaire les exercices du jour' : 'Faire les exercices du jour'}</button>
  </div>

  <h2>S’entraîner par domaine</h2>
  <p class="lead">Niveau d’entraînement par domaine, de Débutant à Expert :
  une bonne réponse rapporte 1 à 4 points selon la difficulté de l’exercice.
  Ce sont des repères de progression, pas des scores normés.</p>
  <p><label class="field" style="max-width:280px"><span>Exercices par série</span>
    <select id="series-size">${SERIES_SIZES.map((n) =>
      `<option value="${n}" ${n === 8 ? 'selected' : ''}>${n} exercices</option>`).join('')}</select></label></p>
  <div class="grid grid-3">
    ${data.levels.map(({ domain, stats, level, percent }) => `
    <article class="card family-card">
      <div class="icon">${icon(domain.icon, 26)}</div>
      <h3>${esc(domain.name)}</h3>
      <p>${esc(domain.description)}</p>
      <div class="meta-row">
        <span class="badge ${level.index >= 2 ? 'ok' : 'warn'}">Niveau ${esc(level.name)}</span>
        <span class="badge">${level.points} points</span>
        ${percent !== null ? `<span class="badge">${percent} % de réussite</span>` : '<span class="badge">Pas encore entraîné</span>'}
      </div>
      ${progressBar(level.progressPercent)}
      <p class="muted" style="margin:0">${stats.sessions} série(s) · ${stats.exercises} exercice(s)${level.nextLevel
        ? ` · ${level.pointsToNext} points avant ${esc(level.nextLevel.name)}` : ' · niveau maximal'}</p>
      <button type="button" class="btn secondary" data-train-domain="${esc(domain.id)}">Lancer une série</button>
    </article>`).join('')}
  </div>

  <h2 id="defis-progressifs">Défis progressifs</h2>
  <div class="grid grid-2">
    ${TRAINING_CHALLENGES.map((c) => {
      const done = data.state.challenges[c.id];
      return `<article class="card family-card">
        <div class="icon">${icon('target', 26)}</div>
        <h3>${esc(c.name)}</h3>
        <p>${esc(c.description)}</p>
        <div class="meta-row">
          <span class="badge">${c.count} exercices mixtes</span>
          ${done ? `<span class="badge ok">Terminé ${done.completions} fois · meilleur : ${done.bestPercent} %</span>` : '<span class="badge">Jamais terminé</span>'}
        </div>
        <button type="button" class="btn secondary" data-train-challenge="${esc(c.id)}">Relever le défi</button>
      </article>`;
    }).join('')}
  </div>

  <div class="card" id="objectif-hebdomadaire" style="margin-top:16px">
    <h3 style="margin-top:0">Objectif hebdomadaire personnel</h3>
    <form id="objective-form" style="display:flex;flex-wrap:wrap;gap:14px;align-items:end">
      <label class="field" style="margin:0;flex:1;min-width:160px"><span>Sessions par semaine</span>
        <input type="number" id="obj-sessions" min="1" max="14" value="${weekly.objective.weeklySessions}"></label>
      <label class="field" style="margin:0;flex:1;min-width:160px"><span>Exercices par semaine</span>
        <input type="number" id="obj-exercises" min="1" max="500" value="${weekly.objective.weeklyExercises}"></label>
      <button type="submit" class="btn secondary">Enregistrer l’objectif</button>
    </form>
    <p class="muted">Semaine du ${esc(weekly.weekStart)} au ${esc(weekly.weekEnd)} :
    ${weekly.sessionsReached && weekly.exercisesReached
      ? 'objectif atteint, bravo !'
      : 'en cours — la régularité compte plus que l’intensité.'}</p>
  </div>

  <h2>Historique d’entraînement</h2>
  <p class="muted">Historique séparé de celui des évaluations : il n’influence
  ni les rapports ni les comparaisons.</p>
  ${data.history.length ? data.history.slice(0, 10).map((e) => `
    <div class="card" style="margin-bottom:12px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
      <div><strong>${esc(e.title)}</strong><br>
      <span class="muted">${esc(new Date(e.date).toLocaleString('fr-FR'))} · ${e.total} exercices · durée ${formatDuration(e.durationMs)}</span></div>
      <div class="meta-row">
        <span class="badge ${e.percent >= 70 ? 'ok' : e.percent >= 40 ? 'warn' : 'bad'}">${e.correct}/${e.total} · ${e.percent} %</span>
        <span class="badge">+${e.pointsEarned || 0} points</span>
      </div>
    </div>`).join('')
    : `<div class="card empty"><div class="icon">🏋️</div>
      <p><strong>Aucune série d’entraînement pour le moment.</strong><br>
      Commence par les exercices du jour ou un domaine à travailler.</p></div>`}

  <div class="card" style="margin-top:16px">
    <h3 style="margin-top:0">Laboratoire cognitif</h3>
    <p class="muted">Six laboratoires d’exploration et défis spéciaux, séparés des
    évaluations comme l’entraînement.</p>
    <p><a class="btn secondary" href="#/laboratoire">Entrer au laboratoire</a></p>
  </div>
  `;

  container.querySelector('#btn-daily').addEventListener('click', () => {
    const fresh = dailyTraining(localDateStr(), loadProfile().mode);
    launchSeries(container, ctx, {
      title: 'Exercices du jour',
      testId: `training-daily-${fresh.date}`,
      questions: fresh.questions,
      seriesType: 'daily',
    });
  });

  container.querySelectorAll('[data-train-domain]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const domainId = btn.dataset.trainDomain;
      const def = trainingDomainById(domainId);
      const count = Number(container.querySelector('#series-size').value) || 8;
      const questions = selectTrainingQuestions({
        domainId,
        mode: loadProfile().mode,
        count,
        usage: loadQuestionUsage(),
        state: trainingDashboardData().state,
      });
      launchSeries(container, ctx, {
        title: `Entraînement ${def ? def.name : domainId}`,
        testId: `training-${domainId}`,
        questions,
        seriesType: 'domain',
        domainId,
      });
    });
  });

  container.querySelectorAll('[data-train-challenge]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const challenge = challengeById(btn.dataset.trainChallenge);
      const questions = selectChallengeQuestions(challenge.id, loadProfile().mode, {
        usage: loadQuestionUsage(),
      });
      launchSeries(container, ctx, {
        title: `Défi : ${challenge.name}`,
        testId: `training-${challenge.id}`,
        questions,
        seriesType: 'challenge',
        challengeId: challenge.id,
      });
    });
  });

  container.querySelector('#objective-form').addEventListener('submit', (e) => {
    e.preventDefault();
    setTrainingObjective({
      weeklySessions: container.querySelector('#obj-sessions').value,
      weeklyExercises: container.querySelector('#obj-exercises').value,
    });
    toast('Objectif hebdomadaire enregistré.');
    viewTraining(container, ctx);
  });
}
