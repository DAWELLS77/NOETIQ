// Étape 58 — Page « Ma collection » (#/collection), notifications de
// déblocage et point d'accroche d'évaluation des succès.
//
// Points d'accroche (simples et sûrs, jamais pendant un test) :
// - js/app.js évalue à chaque rendu de page (le rendu arrête tout
//   moteur en cours) et affiche les notifications en attente après
//   le rendu ; l'XP « évaluation terminée » n'est accordée que sur
//   la page rapport d'une évaluation très récente (≤ 10 min), une
//   seule fois par jour (plafond anti-farm dans js/achievements.js).
// - js/views-training.js évalue après l'enregistrement d'une série
//   (XP « défi du jour » si série quotidienne), js/views-lab.js
//   après l'enregistrement d'une série de laboratoire.
// - setAchievementsInTest(true) pendant une passation bloque
//   l'affichage : les notifications restent en file d'attente
//   (persistée) et sont montrées à la fin / hors test.
// La gamification ne touche jamais à l'historique ni aux résultats :
// elle ne fait que lire les données et écrire sa propre clé.

import { esc, icon } from './ui.js';
import {
  loadHistory, loadTrainingHistory, loadLabHistory, loadTrainingState,
  loadProfile, loadAchievements, saveAchievements,
} from './storage.js';
import {
  ACHIEVEMENTS, ACHIEVEMENT_BY_ID, ACHIEVEMENT_CATEGORIES, RARITIES,
  ACHIEVEMENTS_DISCLAIMER, ACTION_XP, DAILY_ACTION_XP_CAP,
  evaluateAchievements, computeMetrics, computeAchievementSummary,
  planNotifications, rarityById,
} from './achievements.js';

let inTest = false;
export function setAchievementsInTest(value) {
  inTest = Boolean(value);
}

function gatherData() {
  return {
    history: loadHistory(),
    trainingHistory: loadTrainingHistory(),
    labHistory: loadLabHistory(),
    trainingState: loadTrainingState(),
    profile: loadProfile(),
  };
}

function normalizeRoute(route) {
  if (!route || route === '#' || route === '#/') return '#/';
  const first = String(route).replace(/^#\//, '').split('/')[0];
  return first ? `#/${first}` : '#/';
}

/**
 * Évalue les succès sur les données réelles, persiste l'état et
 * (sauf notify:false) affiche les notifications en attente hors test.
 * Renvoie le résultat du moteur { state, newlyUnlocked, … }.
 */
export function evaluateAchievementsNow({ action = null, route = null, notify = true } = {}) {
  const state = loadAchievements();
  if (route) {
    const normalized = normalizeRoute(route);
    if (!state.visitedRoutes.includes(normalized)) {
      state.visitedRoutes = [...state.visitedRoutes, normalized].slice(0, 60);
    }
  }
  const result = evaluateAchievements({ data: gatherData(), state, action });
  saveAchievements(result.state);
  if (notify) flushPendingNotifications();
  return result;
}

/* ---------- Notifications de déblocage ---------- */

let notificationQueue = [];
let notificationTimer = null;

function notificationContainer() {
  let el = document.getElementById('achievement-notifications');
  if (!el) {
    el = document.createElement('div');
    el.id = 'achievement-notifications';
    el.className = 'achievement-notifications';
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  return el;
}

function showNextNotification() {
  const container = notificationContainer();
  const item = notificationQueue.shift();
  if (!item) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = item.html;
  const close = container.querySelector('[data-achievement-close]');
  const dismiss = () => {
    clearTimeout(notificationTimer);
    notificationTimer = null;
    showNextNotification();
  };
  if (close) close.addEventListener('click', dismiss);
  const link = container.querySelector('a[href="#/collection"]');
  if (link) link.addEventListener('click', () => {
    clearTimeout(notificationTimer);
    notificationQueue = [];
    container.innerHTML = '';
  });
  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(dismiss, item.durationMs);
}

function rarityBadge(achievement) {
  const rarity = rarityById(achievement.rarity);
  return `<span class="rarity-badge rarity-${esc(rarity.id)}" aria-label="Rareté : ${esc(rarity.name)}">`
    + `<span aria-hidden="true">${esc(rarity.symbol)}</span> ${esc(rarity.name)}</span>`;
}

function notificationHTML(achievement) {
  return `<div class="achievement-notification rarity-border-${esc(achievement.rarity)}" role="status">
    <div class="achievement-notification-icon" aria-hidden="true">${esc(achievement.icon)}</div>
    <div class="achievement-notification-body">
      <p class="achievement-notification-title">Succès débloqué : ${esc(achievement.name)}</p>
      <p class="achievement-notification-meta">${rarityBadge(achievement)}
        <span class="badge">+${achievement.xp} XP</span>
        <span class="muted">${esc(achievement.categoryName)}</span></p>
    </div>
    <button type="button" class="achievement-notification-close" data-achievement-close
      aria-label="Fermer la notification">✕</button>
  </div>`;
}

function summaryNotificationHTML(plan) {
  return `<div class="achievement-notification" role="status">
    <div class="achievement-notification-icon" aria-hidden="true">💎</div>
    <div class="achievement-notification-body">
      <p class="achievement-notification-title">${plan.achievements.length} nouveaux succès débloqués !</p>
      <p class="achievement-notification-meta"><span class="badge">+${plan.totalXp} XP</span>
        <a href="#/collection">Voir ma collection</a></p>
    </div>
    <button type="button" class="achievement-notification-close" data-achievement-close
      aria-label="Fermer la notification">✕</button>
  </div>`;
}

/**
 * Affiche les notifications en attente (file persistée), résumé
 * unique si plus de 3 d'un coup. Ne fait rien pendant un test :
 * la file attend la fin de la passation.
 */
export function flushPendingNotifications() {
  if (inTest || typeof document === 'undefined') return false;
  const state = loadAchievements();
  const pending = state.pending
    .map((id) => ACHIEVEMENT_BY_ID[id]).filter(Boolean);
  if (!pending.length) return false;
  state.pending = [];
  saveAchievements(state);
  const plan = planNotifications(pending);
  notificationQueue = plan.kind === 'summary'
    ? [{ html: summaryNotificationHTML(plan), durationMs: 9000 }]
    : plan.achievements.map((a) => ({ html: notificationHTML(a), durationMs: 6000 }));
  showNextNotification();
  return true;
}

/* ---------- Page « Ma collection » ---------- */

const PAGE_SIZE = 60;

function formatUnlockDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? ''
    : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function achievementCard(achievement, state, metrics) {
  const unlockedAt = state.unlocked[achievement.id];
  const unlocked = Boolean(unlockedAt);
  const secretLocked = achievement.secret && !unlocked;
  const current = metrics[achievement.condition.metric] || 0;
  const threshold = achievement.condition.threshold;
  const progress = Math.min(100, Math.round((current / threshold) * 100));
  return `<article class="card achievement-card rarity-border-${esc(achievement.rarity)}${unlocked ? ' is-unlocked' : ' is-locked'}${secretLocked ? ' is-secret' : ''}">
    <div class="achievement-card-head">
      <div class="achievement-icon" aria-hidden="true">${secretLocked ? '❔' : esc(achievement.icon)}</div>
      <div>
        <h3>${secretLocked ? 'Succès secret' : esc(achievement.name)}</h3>
        <p class="achievement-card-meta">${rarityBadge(achievement)}
          <span class="badge">${achievement.xp} XP</span></p>
      </div>
    </div>
    <p class="muted achievement-category">${esc(achievement.categoryName)}${achievement.secret ? ' · secret' : ''}</p>
    ${secretLocked
      ? `<p>${esc(achievement.hint || 'Indice : continue à explorer NOETIQ.')}</p>
         <p class="muted">🔒 Verrouillé — son nom et sa condition seront révélés au déblocage.</p>`
      : `<p>${esc(achievement.description)}</p>
         ${unlocked
           ? `<p class="achievement-unlocked">✓ Débloqué le ${esc(formatUnlockDate(unlockedAt))}</p>`
           : `<div class="progress" role="progressbar" aria-label="Progression : ${esc(achievement.name)}"
                aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100">
                <div style="width:${progress}%"></div></div>
              <p class="muted">🔒 Verrouillé — progression : ${Math.min(current, threshold)} / ${threshold}</p>`}`}
  </article>`;
}

export function viewCollection(container) {
  const state = loadAchievements();
  const summary = computeAchievementSummary(state);
  const metrics = computeMetrics(gatherData(), state);
  const { level } = summary;
  let filterCategory = 'toutes';
  let filterRarity = 'toutes';
  let filterState = 'tous';
  let sort = 'categorie';
  let limit = PAGE_SIZE;

  container.innerHTML = `
  <h1>Ma collection</h1>
  <p class="lead">500 succès à débloquer en explorant NOETIQ, en t’entraînant
  et en progressant à ton rythme. Tout est gratuit.</p>
  <div class="notice"><strong>Repère de motivation :</strong> ${esc(ACHIEVEMENTS_DISCLAIMER)}</div>

  <div class="card collection-head" style="margin-top:16px">
    <div class="collection-level">
      <div class="stat-num">Niveau ${level.level}</div>
      <p class="muted">${summary.xp} XP au total · encore ${level.xpToNextLevel} XP
      pour le niveau ${level.level + 1}</p>
      <div class="progress" role="progressbar" aria-label="Progression vers le niveau ${level.level + 1}"
        aria-valuenow="${level.progressPercent}" aria-valuemin="0" aria-valuemax="100">
        <div style="width:${level.progressPercent}%"></div></div>
    </div>
    <div class="collection-count">
      <div class="stat-num">${summary.unlockedCount}/${summary.totalCount}</div>
      <p class="muted">succès débloqués (${summary.percent} % de la collection)<br>
      Secrets : ${summary.secretsUnlocked}/${summary.secretsTotal}</p>
      <div class="progress" role="progressbar" aria-label="Progression globale de la collection"
        aria-valuenow="${summary.percent}" aria-valuemin="0" aria-valuemax="100">
        <div style="width:${summary.percent}%"></div></div>
    </div>
  </div>

  <h2>Répartition par rareté</h2>
  <div class="meta-row">
    ${summary.byRarity.map((r) => `<span class="rarity-badge rarity-${esc(r.id)}">
      <span aria-hidden="true">${esc(r.symbol)}</span> ${esc(r.name)} : ${r.unlocked}/${r.total} · ${r.xp} XP</span>`).join('')}
  </div>

  <details class="card" style="margin-top:16px">
    <summary><strong>Progression par catégorie</strong></summary>
    <div class="collection-categories">
      ${summary.byCategory.map((c) => `<div>
        <p style="margin:10px 0 4px"><span aria-hidden="true">${esc(c.icon)}</span>
        <strong>${esc(c.name)}</strong> <span class="muted">${c.unlocked}/${c.total}</span></p>
        <div class="progress" role="progressbar" aria-label="${esc(c.name)}"
          aria-valuenow="${Math.round((c.unlocked / c.total) * 100)}" aria-valuemin="0" aria-valuemax="100">
          <div style="width:${Math.round((c.unlocked / c.total) * 100)}%"></div></div>
      </div>`).join('')}
    </div>
    <p class="muted">XP : déblocage d’un succès selon sa rareté, plus la première
    évaluation terminée du jour (+${ACTION_XP.evaluation} XP) et le premier défi du jour
    terminé (+${ACTION_XP.daily} XP), dans la limite de ${DAILY_ACTION_XP_CAP} XP d’action par jour.
    Répéter la même action le même jour ne rapporte rien : pas de farm possible.
    Passer du niveau n au niveau n+1 coûte 100 + 50 × (n − 1) XP.</p>
  </details>

  <div class="card filter-card">
    <div class="filter-grid">
      <label class="filter-field"><span>Catégorie</span>
        <select id="collection-filter-category">
          <option value="toutes">Toutes les catégories</option>
          ${ACHIEVEMENT_CATEGORIES.map((c) => `<option value="${esc(c.id)}">${esc(c.icon)} ${esc(c.name)}</option>`).join('')}
        </select></label>
      <label class="filter-field"><span>Rareté</span>
        <select id="collection-filter-rarity">
          <option value="toutes">Toutes les raretés</option>
          ${RARITIES.map((r) => `<option value="${esc(r.id)}">${esc(r.symbol)} ${esc(r.name)}</option>`).join('')}
        </select></label>
      <label class="filter-field"><span>État</span>
        <select id="collection-filter-state">
          <option value="tous">Tous</option>
          <option value="debloques">Débloqués</option>
          <option value="verrouilles">Verrouillés</option>
          <option value="secrets">Secrets</option>
        </select></label>
      <label class="filter-field"><span>Tri</span>
        <select id="collection-sort">
          <option value="categorie">Par catégorie</option>
          <option value="date-recente">Date de déblocage (récente d’abord)</option>
          <option value="date-ancienne">Date de déblocage (ancienne d’abord)</option>
          <option value="rarete">Par rareté (plus rare d’abord)</option>
        </select></label>
    </div>
  </div>

  <p class="muted" id="collection-count" aria-live="polite"></p>
  <div class="collection-grid" id="collection-grid"></div>
  <p style="text-align:center;margin-top:18px">
    <button type="button" class="btn secondary" id="collection-more" hidden>Afficher plus de succès</button>
  </p>
  <p style="display:flex;gap:10px;flex-wrap:wrap">
    <a class="btn" href="#/entrainement">${icon('play', 18)} S’entraîner</a>
    <a class="btn secondary" href="#/tests">Faire un test</a>
    <a class="btn secondary" href="#/defis">Voir les défis</a>
  </p>
  <h2>Explorer aussi</h2>
  <div class="hub-grid">
    <a class="hub-link" href="#/scientifique"><strong>Tableau de bord scientifique</strong><span>Préparer la validation : échantillon local, indicateurs descriptifs, rien de validé pour l’instant</span></a>
    <a class="hub-link" href="#/defis"><strong>Défis</strong><span>Défi du jour, objectif hebdomadaire, défis spéciaux</span></a>
  </div>`;

  const grid = container.querySelector('#collection-grid');
  const count = container.querySelector('#collection-count');
  const moreBtn = container.querySelector('#collection-more');
  const rarityRank = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]));

  const renderList = () => {
    let list = ACHIEVEMENTS.filter((a) => {
      if (filterCategory !== 'toutes' && a.category !== filterCategory) return false;
      if (filterRarity !== 'toutes' && a.rarity !== filterRarity) return false;
      const unlocked = Boolean(state.unlocked[a.id]);
      if (filterState === 'debloques' && !unlocked) return false;
      if (filterState === 'verrouilles' && unlocked) return false;
      if (filterState === 'secrets' && !a.secret) return false;
      return true;
    });
    if (sort === 'date-recente' || sort === 'date-ancienne') {
      const dir = sort === 'date-recente' ? -1 : 1;
      list = [...list].sort((a, b) => {
        const da = state.unlocked[a.id] || null;
        const db = state.unlocked[b.id] || null;
        if (da && db) return dir * da.localeCompare(db);
        if (da) return -1;
        if (db) return 1;
        return 0;
      });
    } else if (sort === 'rarete') {
      list = [...list].sort((a, b) => rarityRank[b.rarity] - rarityRank[a.rarity]);
    }
    const shown = list.slice(0, limit);
    grid.innerHTML = shown.length
      ? shown.map((a) => achievementCard(a, state, metrics)).join('')
      : '<div class="card empty"><div class="icon">💎</div><p>Aucun succès ne correspond à ces filtres.</p></div>';
    count.textContent = `${list.length} succès correspondent aux filtres`
      + (shown.length < list.length ? ` — ${shown.length} affichés.` : '.');
    moreBtn.hidden = shown.length >= list.length;
  };

  const bind = (selector, apply) => {
    container.querySelector(selector).addEventListener('change', (e) => {
      apply(e.target.value);
      limit = PAGE_SIZE;
      renderList();
    });
  };
  bind('#collection-filter-category', (v) => { filterCategory = v; });
  bind('#collection-filter-rarity', (v) => { filterRarity = v; });
  bind('#collection-filter-state', (v) => { filterState = v; });
  bind('#collection-sort', (v) => { sort = v; });
  moreBtn.addEventListener('click', () => {
    limit += PAGE_SIZE;
    renderList();
  });
  renderList();
}
