// Étape 57 — Section « Défis » (#/defis).
// Page de regroupement nommée des défis EXISTANTS, sans nouveau
// système : exercices du jour, objectif hebdomadaire et défis
// progressifs (js/training.js, page #/entrainement) + défis spéciaux
// du laboratoire (js/lab.js, page #/laboratoire). Les liens profonds
// (?section=…) ouvrent la page existante directement sur la bonne
// section ; l'état affiché (fait aujourd'hui, série, objectif) vient
// des données réelles d'entraînement, rien n'est inventé.
import { esc, icon } from './ui.js';
import { loadProfile } from './storage.js';
import {
  TRAINING_CHALLENGES, trainingDashboardData, dailyTraining, localDateStr,
} from './training.js';
import { LAB_CHALLENGES } from './lab.js';

export function viewDefis(container) {
  const profile = loadProfile();
  const today = localDateStr();
  const data = trainingDashboardData(today);
  const daily = dailyTraining(today, profile.mode);
  const { streaks, weekly } = data;
  const challengesDone = TRAINING_CHALLENGES
    .filter((c) => data.state.challenges[c.id]).length;

  container.innerHTML = `
  <h1>Défis</h1>
  <p class="lead">Tous tes défis au même endroit : le défi du jour,
  ton objectif de la semaine, les défis progressifs et les défis
  spéciaux du laboratoire. Entraînement uniquement, séparé des
  évaluations — aucun score psychométrique n’en est issu.
  Parcours actuel : <strong>${profile.mode === 'child' ? 'Enfant' : 'Adulte'}</strong>.</p>

  <div class="grid grid-2">
    <article class="card family-card">
      <div class="icon">${icon('bolt', 26)}</div>
      <h3>Défi du jour</h3>
      <p>${daily.questions.length} exercices, un par domaine, les mêmes
      toute la journée. ${data.dailyDone
        ? '<strong>Déjà fait aujourd’hui ✓</strong> — tu peux le refaire.'
        : 'Pas encore fait aujourd’hui.'}</p>
      <div class="meta-row">
        <span class="badge">Série en cours : ${streaks.current} jour${streaks.current > 1 ? 's' : ''}</span>
        <span class="badge">Record : ${streaks.best} jour(s)</span>
      </div>
      <a class="btn" href="#/entrainement?section=defi-quotidien">${icon('play', 18)} ${data.dailyDone ? 'Refaire le défi du jour' : 'Relever le défi du jour'}</a>
    </article>

    <article class="card family-card">
      <div class="icon">${icon('target', 26)}</div>
      <h3>Objectif hebdomadaire</h3>
      <p>${weekly.sessions}/${weekly.objective.weeklySessions} sessions et
      ${weekly.exercises}/${weekly.objective.weeklyExercises} exercices
      cette semaine (du ${esc(weekly.weekStart)} au ${esc(weekly.weekEnd)}).</p>
      <div class="progress" role="progressbar" aria-label="Sessions de la semaine"
        aria-valuenow="${Math.max(0, Math.min(100, weekly.sessionsPercent || 0))}"
        aria-valuemin="0" aria-valuemax="100">
        <div style="width:${Math.max(0, Math.min(100, weekly.sessionsPercent || 0))}%"></div></div>
      <a class="btn secondary" href="#/entrainement?section=objectif-hebdomadaire">Voir mon objectif hebdomadaire</a>
    </article>

    <article class="card family-card">
      <div class="icon">${icon('chart', 26)}</div>
      <h3>Défis progressifs</h3>
      <p>${TRAINING_CHALLENGES.map((c) => esc(c.name)).join(', ')} :
      des séries mixtes de difficulté croissante, avec correction immédiate.</p>
      <div class="meta-row">
        <span class="badge">${challengesDone}/${TRAINING_CHALLENGES.length} déjà terminés</span>
      </div>
      <a class="btn secondary" href="#/entrainement?section=defis-progressifs">Relever un défi progressif</a>
    </article>

    <article class="card family-card">
      <div class="icon">${icon('puzzle', 26)}</div>
      <h3>Défis spéciaux du laboratoire</h3>
      <p>${LAB_CHALLENGES.length} formats imposés en mode chronométré :
      ${LAB_CHALLENGES.slice(0, 3).map((c) => esc(c.name)).join(', ')}…</p>
      <div class="meta-row">
        <span class="badge">Laboratoire cognitif</span>
        <span class="badge">Correction immédiate</span>
      </div>
      <a class="btn secondary" href="#/laboratoire?section=defis-speciaux">Relever un défi spécial</a>
    </article>
  </div>

  <div class="grid grid-2" style="margin-top:16px">
    <article class="card family-card">
      <div class="icon">${icon('play', 26)}</div>
      <h3>🎧 Laboratoire auditif</h3>
      <p>15 familles, 150 exercices auditifs originaux : mémoire,
      rythme, attention, compréhension orale… Entraînement libre ou
      évaluation contrôlée, historiques séparés.</p>
      <div class="meta-row">
        <span class="badge">150 exercices</span>
        <span class="badge">Score expérimental, pas un QI</span>
      </div>
      <a class="btn" href="#/laboratoire-auditif">Entrer au laboratoire auditif</a>
    </article>
  </div>

  <h2>Explorer aussi</h2>
  <div class="hub-grid">
    <a class="hub-link" href="#/entrainement"><strong>Entraînement</strong><span>Séries par domaine, historique d’entraînement</span></a>
    <a class="hub-link" href="#/laboratoire"><strong>Laboratoire cognitif</strong><span>Les six laboratoires d’exploration</span></a>
    <a class="hub-link" href="#/laboratoire-auditif"><strong>🎧 Laboratoire auditif</strong><span>Entraînement et évaluation auditifs</span></a>
    <a class="hub-link" href="#/collection"><strong>Ma collection</strong><span>Succès, XP et niveau</span></a>
    <a class="hub-link" href="#/tests"><strong>Tests</strong><span>Évaluations et parcours guidés</span></a>
  </div>`;
}
