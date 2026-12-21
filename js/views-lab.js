// Étape 43 — Vues du laboratoire cognitif (#/laboratoire et
// #/laboratoire/<labId>, routes branchées par le coordinateur).
//
// Le lancement des séries passe par ctx.startLabSeries({title, testId,
// questions, timeLimitMin, onDone}) fourni par le coordinateur, qui
// fait tourner le moteur en mode entraînement (correction immédiate)
// et rappelle onDone(summary). La vue enregistre alors l'entrée dans
// l'historique SÉPARÉ du laboratoire (addLabEntry) et affiche le
// résumé. Si ctx.startLabSeries est absent, les boutons sont
// désactivés et la page le dit honnêtement plutôt que de simuler un
// lancement. Aucun indice, aucun QI : réussites et temps seulement.

import { esc, icon, toast } from './ui.js';
import {
  loadProfile, loadQuestionUsage, loadLabHistory, addLabEntry,
} from './storage.js';
import { modeConfig } from './config.js';
import { formatDuration } from './timer.js';
import {
  LABS, LAB_WARNING, LAB_CHALLENGES,
  labById, labChallengeById, labPool, buildLabSeries, buildChallenge,
  labStats,
} from './lab.js';
import {
  evaluateAchievementsNow, setAchievementsInTest,
} from './views-achievements.js';

const SERIES_SIZES = [4, 6, 8, 10];

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const escNum = (v, fallback = 0) => esc(String(num(v, fallback)));

function fmtDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? 'date inconnue' : d.toLocaleString('fr-FR');
}

function partialBadge(entry) {
  if (!entry.partial) return '';
  const planned = num(entry.plannedTotal);
  return `<span class="badge warn">Série interrompue · ${escNum(entry.total)}${planned ? `/${escNum(planned)}` : ''} exercice(s) conservé(s)</span>`;
}

function percentBadge(entry) {
  const percent = entry.percent === null || entry.percent === undefined
    ? null : num(entry.percent);
  if (percent === null) return '<span class="badge">Sans résultat chiffré</span>';
  const cls = percent >= 70 ? 'ok' : percent >= 40 ? 'warn' : 'bad';
  return `<span class="badge ${cls}">${escNum(entry.correct)}/${escNum(entry.total)} · ${escNum(percent)} %</span>`;
}

function labModeLabel(entry) {
  if (entry.labMode === 'chronometre') return 'Chronométré';
  if (entry.labMode === 'libre') return 'Libre';
  return null;
}

function historyRow(entry) {
  const lab = labById(entry.labId);
  const challenge = entry.challengeId ? labChallengeById(entry.challengeId) : null;
  const modeLabel = labModeLabel(entry);
  return `
    <div class="card" style="margin-bottom:12px;display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between">
      <div style="flex:1;min-width:220px">
        <strong>${esc(entry.title || (lab ? lab.name : 'Laboratoire'))}</strong><br>
        <span class="muted">${esc(fmtDate(entry.date))} · ${escNum(entry.total)} exercice(s) · durée ${esc(formatDuration(entry.durationMs))}</span>
        <div class="meta-row" style="margin-top:6px">
          ${lab ? `<span class="badge">${esc(lab.name)}</span>` : ''}
          ${challenge ? `<span class="badge">Défi : ${esc(challenge.name)}</span>` : ''}
          ${modeLabel ? `<span class="badge">${esc(modeLabel)}</span>` : ''}
          ${entry.level ? `<span class="badge">Niveau ${esc(entry.level)}</span>` : ''}
          ${partialBadge(entry)}
        </div>
      </div>
      <div class="meta-row">${percentBadge(entry)}</div>
    </div>`;
}

/* Résumé d'une série terminée : réussite, temps, correction détaillée
   (les explications ont déjà été vues en entraînement, on les relit
   ici), retour au laboratoire. Aucun indice psychométrique. */
function renderLabSummary(container, entry, { backHref = '#/laboratoire', backLabel = 'Retour au laboratoire' } = {}) {
  const details = Array.isArray(entry.details) ? entry.details : [];
  container.innerHTML = `
  <h1>Résumé de la série${entry.partial ? ' (interrompue)' : ''}</h1>
  <p class="lead">${esc(entry.title || 'Laboratoire')} — exploration
  uniquement : ce résumé ne fait pas partie de tes évaluations et ne
  contient aucun indice psychométrique ni QI.</p>
  ${entry.partial ? `<div class="notice" style="margin-bottom:16px">
    <strong>Série interrompue, exercices conservés :</strong>
    ${escNum(entry.total)} exercice(s) fait(s)${num(entry.plannedTotal) ? ` sur ${escNum(entry.plannedTotal)} prévu(s)` : ''}
    ont été enregistrés dans l’historique du laboratoire et comptent
    dans tes statistiques. Rien n’a été perdu.</div>` : ''}
  <div class="notice"><strong>Séparé des évaluations :</strong> ${esc(LAB_WARNING)}</div>
  <div class="grid grid-4" style="margin-top:16px">
    <div class="card"><div class="stat-num">${escNum(entry.correct)}/${escNum(entry.total)}</div>
      <p class="muted">Réussites${entry.percent !== null && entry.percent !== undefined ? ` (${escNum(entry.percent)} %)` : ''}</p></div>
    <div class="card"><div class="stat-num">${esc(formatDuration(entry.durationMs))}</div>
      <p class="muted">Durée de la série</p></div>
    <div class="card"><div class="stat-num">${entry.avgMs !== null && entry.avgMs !== undefined ? esc(formatDuration(entry.avgMs)) : '—'}</div>
      <p class="muted">Temps moyen par exercice</p></div>
    <div class="card"><div class="stat-num">${esc(labModeLabel(entry) || 'Libre')}</div>
      <p class="muted">Mode de la série${entry.level ? ` · niveau ${esc(entry.level)}` : ''}</p></div>
  </div>
  ${details.length ? `
  <div class="card" style="margin-top:16px">
    <h3 style="margin-top:0">Correction détaillée</h3>
    <p class="muted">Les explications ci-dessous sont celles déjà
    affichées pendant la série : relis surtout celles des exercices
    manqués, c’est là que le laboratoire sert le plus.</p>
    ${details.map((d) => `
    <div class="review-item ${d.correct ? 'correct' : 'wrong'}">
      <p><span class="badge ${d.correct ? 'ok' : 'bad'}">${d.correct ? 'Bonne réponse' : 'À retravailler'}</span>
      ${d.level ? `<span class="badge">${esc(d.level)}</span>` : ''}
      ${d.subcategory || d.category ? `<span class="badge">${esc(d.subcategory || d.category)}</span>` : ''}
      ${d.responseMs !== null && d.responseMs !== undefined ? `<span class="badge">${esc(formatDuration(d.responseMs))}</span>` : ''}</p>
      <p><strong>${esc(d.prompt || '')}</strong></p>
      <p>Ta réponse : <strong>${esc(d.given ?? 'Sans réponse')}</strong> ·
      Bonne réponse : <strong>${esc(d.expected ?? '')}</strong></p>
      ${d.explanation ? `<p class="muted">${esc(d.explanation)}</p>` : ''}
    </div>`).join('')}
  </div>` : ''}
  <p style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
    <a class="btn" href="${esc(backHref)}">${esc(backLabel)}</a>
    <a class="btn secondary" href="#/laboratoire">Tous les laboratoires</a>
    <a class="btn secondary" href="#/tests">Aller aux évaluations</a>
  </p>`;
  if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo({ top: 0 });
}

/* Lance une série via le coordinateur, enregistre l'entrée séparée
   à la fin, puis affiche le résumé. Garde anti-double-appel de onDone. */
function launchLabSeries(container, ctx, {
  title, testId, questions, timeLimitMin, labId, labMode,
  challengeId = null, level = null, backHref, backLabel,
}) {
  if (!questions.length) {
    toast('Aucun exercice disponible pour cette série.');
    return;
  }
  if (!ctx || typeof ctx.startLabSeries !== 'function') {
    toast('Le lancement des séries du laboratoire n’est pas encore branché.');
    return;
  }
  let done = false;
  const record = (summary) => {
    if (done) return null;
    done = true;
    const entry = {
      ...(summary || {}),
      id: (summary && summary.id) || `lab-${Date.now()}`,
      date: (summary && summary.date) || new Date().toISOString(),
      kind: 'lab',
      title: (summary && summary.title) || title,
      labId,
      labMode,
      ...(challengeId ? { challengeId } : {}),
      ...(level ? { level } : {}),
    };
    addLabEntry(entry);
    return entry;
  };
  ctx.startLabSeries({
    title,
    testId,
    questions,
    timeLimitMin,
    onDone: (summary) => {
      const entry = record(summary);
      if (entry) renderLabSummary(container, entry, { backHref, backLabel });
      // Étape 58 : succès évalués après la série, jamais pendant.
      setAchievementsInTest(false);
      try { evaluateAchievementsNow({ route: '#/laboratoire' }); } catch { /* silencieux */ }
    },
    /* Correction QA : quitter après des réponses enregistre les
       exercices faits (historique + statistiques) au lieu de tout
       perdre. Bouton « Quitter » : résumé partiel affiché.
       Navigation par le menu (silent) : enregistrement seul, la
       page de destination affiche des statistiques à jour. */
    onPartial: (summary, { silent = false } = {}) => {
      const entry = record(summary);
      if (entry && !silent) {
        renderLabSummary(container, entry, { backHref, backLabel });
        setAchievementsInTest(false);
        try { evaluateAchievementsNow({ route: '#/laboratoire' }); } catch { /* silencieux */ }
      }
    },
  });
}

function launchUnavailableNotice(ctx) {
  return ctx && typeof ctx.startLabSeries === 'function' ? '' : `
  <div class="notice" style="margin-top:16px"><strong>Lancement pas
  encore branché :</strong> cette page est prête, mais le moteur de
  série du laboratoire n’est pas encore connecté dans cette version.
  Tu peux déjà explorer les laboratoires, leurs bibliothèques et tes
  statistiques ; les boutons de démarrage s’activeront dès que le
  branchement sera fait.</div>`;
}

/* ---------- Hub du laboratoire ---------- */
export function viewLab(container, ctx = {}) {
  const profile = loadProfile();
  const mode = profile.mode;
  const history = loadLabHistory();
  const stats = labStats(history);
  const canLaunch = ctx && typeof ctx.startLabSeries === 'function';

  container.innerHTML = `
  <h1>Laboratoire cognitif</h1>
  <p class="lead">Six espaces pour explorer un type d’exercice à la
  fois, en mode libre ou chronométré, avec correction immédiate et
  explications. Parcours actuel :
  <strong>${mode === 'child' ? 'Enfant' : 'Adulte'}</strong>.</p>
  <div class="notice"><strong>Séparé des évaluations :</strong> ${esc(LAB_WARNING)}</div>
  ${launchUnavailableNotice(ctx)}

  <h2>Tes statistiques de laboratoire</h2>
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${escNum(stats.sessions)}</div>
      <p class="muted">Séries de laboratoire</p></div>
    <div class="card"><div class="stat-num">${escNum(stats.total)}</div>
      <p class="muted">Exercices explorés</p></div>
    <div class="card"><div class="stat-num">${stats.percent === null ? '—' : `${escNum(stats.percent)} %`}</div>
      <p class="muted">Réussite globale au laboratoire${stats.total ? ` (${escNum(stats.correct)}/${escNum(stats.total)})` : ''}</p></div>
    <div class="card"><div class="stat-num">${stats.avgMs === null ? '—' : esc(formatDuration(stats.avgMs))}</div>
      <p class="muted">Temps moyen par exercice${stats.lastDate ? `<br>Dernière série : ${esc(fmtDate(stats.lastDate))}` : ''}</p></div>
  </div>

  <h2>Les six laboratoires</h2>
  <div class="grid grid-3">
    ${LABS.map((lab) => {
      const poolCount = labPool(lab.id, mode).length;
      const labStat = stats.byLab[lab.id];
      return `
    <article class="card family-card">
      <div class="icon">${icon(lab.icon, 26)}</div>
      <h3>${esc(lab.name)}</h3>
      <p>${esc(lab.presentation)}</p>
      <div class="meta-row">
        <span class="badge">${escNum(poolCount)} exercices dans la bibliothèque</span>
        ${labStat
          ? `<span class="badge ${labStat.percent !== null && labStat.percent >= 70 ? 'ok' : 'warn'}">${escNum(labStat.sessions)} série(s) · ${labStat.percent === null ? '—' : `${escNum(labStat.percent)} %`}</span>`
          : '<span class="badge">Pas encore exploré</span>'}
      </div>
      <a class="btn secondary" href="#/laboratoire/${esc(lab.id)}">Entrer dans le laboratoire</a>
    </article>`;
    }).join('')}
  </div>

  <h2>🎧 Laboratoire auditif</h2>
  <div class="card">
    <p>Un laboratoire dédié aux sons : 15 familles, 150 exercices
    auditifs originaux (mémoire auditive, rythme, attention,
    compréhension orale…), en entraînement libre ou en évaluation
    contrôlée, avec historiques séparés.</p>
    <p><a class="btn" href="#/laboratoire-auditif">Entrer au laboratoire auditif</a></p>
  </div>

  <h2 id="defis-speciaux">Défis spéciaux</h2>
  <p class="lead">Des formats imposés, en mode chronométré : matrices
  successives, mémoire croissante, règle à découvrir, figure à
  reconstruire, correspondances rapides, perception éclair.</p>
  <div class="grid grid-2">
    ${LAB_CHALLENGES.map((challenge) => {
      const lab = labById(challenge.labId);
      const doneCount = history.filter(
        (e) => e.challengeId === challenge.id).length;
      return `
    <article class="card family-card">
      <div class="icon">${icon(lab ? lab.icon : 'target', 26)}</div>
      <h3>${esc(challenge.name)}</h3>
      <p>${esc(challenge.description)}</p>
      <div class="meta-row">
        ${lab ? `<span class="badge">${esc(lab.name)}</span>` : ''}
        <span class="badge">≈ ${escNum(challenge.recommendedMin)} min</span>
        ${doneCount
          ? `<span class="badge ok">Relevé ${escNum(doneCount)} fois</span>`
          : '<span class="badge">Jamais relevé</span>'}
      </div>
      <button type="button" class="btn secondary" data-lab-challenge="${esc(challenge.id)}" ${canLaunch ? '' : 'disabled'}>
        ${icon('play', 18)} Relever le défi</button>
    </article>`;
    }).join('')}
  </div>

  <h2>Historique récent du laboratoire</h2>
  <p class="muted">Historique séparé de celui des évaluations et de
  l’entraînement guidé : il n’influence ni les rapports ni le profil
  cognitif.</p>
  ${history.length
    ? history.slice(0, 8).map(historyRow).join('')
    : `<div class="card empty"><div class="icon">🧪</div>
      <p><strong>Aucune série de laboratoire pour le moment.</strong><br>
      Choisis un laboratoire ci-dessus, ou relève un défi spécial.</p></div>`}
  `;

  container.querySelectorAll('[data-lab-challenge]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const challenge = labChallengeById(btn.dataset.labChallenge);
      if (!challenge) return;
      const questions = buildChallenge(challenge.id, loadProfile().mode, {
        usage: loadQuestionUsage(),
      });
      launchLabSeries(container, ctx, {
        title: `Défi : ${challenge.name}`,
        testId: `lab-${challenge.id}`,
        questions,
        timeLimitMin: challenge.recommendedMin,
        labId: challenge.labId,
        labMode: 'chronometre',
        challengeId: challenge.id,
        backHref: '#/laboratoire',
        backLabel: 'Retour au laboratoire',
      });
    });
  });
}

/* ---------- Page d'un laboratoire ---------- */
export function viewLabDetail(container, ctx = {}) {
  const lab = labById(ctx.id);
  if (!lab) {
    container.innerHTML = `
    <div class="card empty"><div class="icon">🧪</div>
      <p><strong>Laboratoire introuvable.</strong></p>
      <a class="btn" href="#/laboratoire">Retour au laboratoire</a></div>`;
    return;
  }
  const profile = loadProfile();
  const mode = profile.mode;
  const levels = modeConfig(mode).levels;
  const pool = labPool(lab.id, mode);
  const history = loadLabHistory();
  const stats = labStats(history, lab.id);
  const labHistory = history.filter((e) => e.labId === lab.id);
  const canLaunch = ctx && typeof ctx.startLabSeries === 'function';

  // Bibliothèque : catégories et effectifs du pool du parcours.
  const byCategory = new Map();
  for (const def of pool) {
    const key = def.category || 'Sans catégorie';
    byCategory.set(key, (byCategory.get(key) || 0) + 1);
  }
  const categories = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  const countByLevel = (level) => pool.filter((d) => d.level === level).length;
  const challenges = LAB_CHALLENGES.filter((c) => c.labId === lab.id);

  container.innerHTML = `
  <p><a href="#/laboratoire">← Tous les laboratoires</a></p>
  <h1>${icon(lab.icon, 30)} ${esc(lab.name)}</h1>
  <p class="lead">${esc(lab.presentation)}</p>
  <p class="muted">Parcours <strong>${mode === 'child' ? 'Enfant' : 'Adulte'}</strong> ·
  ${escNum(pool.length)} exercices dans la bibliothèque pour ce parcours.</p>
  <div class="notice"><strong>Séparé des évaluations :</strong> ${esc(LAB_WARNING)}</div>
  ${launchUnavailableNotice(ctx)}

  <div class="grid grid-2" style="margin-top:16px">
    <section class="card">
      <h3 style="margin-top:0">Bibliothèque du laboratoire</h3>
      <p class="muted">Catégories d’exercices disponibles pour ton
      parcours, avec leurs effectifs. La sélection d’une série pioche
      dans cette bibliothèque en évitant les répétitions récentes.</p>
      <div class="table-wrap"><table>
        <thead><tr><th scope="col">Catégorie</th><th scope="col">Exercices</th></tr></thead>
        <tbody>
          ${categories.map(([name, count]) => `
          <tr><td>${esc(name)}</td><td>${escNum(count)}</td></tr>`).join('')}
        </tbody>
      </table></div>
      <div class="meta-row" style="margin-top:10px">
        ${levels.map((level) => `<span class="badge">${esc(level)} : ${escNum(countByLevel(level))}</span>`).join('')}
      </div>
    </section>

    <section class="card">
      <h3 style="margin-top:0">Lancer une série</h3>
      <form id="lab-series-form">
        <label class="field"><span>Niveau</span>
          <select id="lab-level">
            <option value="">Tous les niveaux du parcours (progression)</option>
            ${levels.map((level) => `
            <option value="${esc(level)}" ${countByLevel(level) ? '' : 'disabled'}>
              ${esc(level)} (${escNum(countByLevel(level))} exercices)</option>`).join('')}
          </select></label>
        <fieldset style="border:0;padding:0;margin:0 0 12px">
          <legend style="font-weight:700;margin-bottom:8px">Mode</legend>
          <div style="display:flex;flex-wrap:wrap;gap:10px">
            <label class="radio-pill">
              <input type="radio" name="lab-mode" value="libre" checked>
              Libre — sans pression de temps</label>
            <label class="radio-pill">
              <input type="radio" name="lab-mode" value="chronometre">
              Chronométré — environ 1 minute par exercice</label>
          </div>
        </fieldset>
        <label class="field"><span>Exercices par série</span>
          <select id="lab-count">
            ${SERIES_SIZES.map((n) => `
            <option value="${n}" ${n === 6 ? 'selected' : ''}>${n} exercices</option>`).join('')}
          </select></label>
        <button type="submit" class="btn" ${canLaunch && pool.length ? '' : 'disabled'}>
          ${icon('play', 18)} Démarrer la série</button>
        ${canLaunch ? '' : '<p class="muted">Démarrage indisponible tant que le moteur de série n’est pas branché (voir l’avis ci-dessus).</p>'}
      </form>
      ${challenges.length ? `
      <h4>Défis de ce laboratoire</h4>
      <div style="display:flex;flex-wrap:wrap;gap:10px">
        ${challenges.map((challenge) => `
        <button type="button" class="btn secondary" data-lab-challenge="${esc(challenge.id)}" ${canLaunch ? '' : 'disabled'}>
          ${icon('target', 18)} ${esc(challenge.name)}</button>`).join('')}
      </div>` : ''}
    </section>
  </div>

  <h2>Tes statistiques dans ce laboratoire</h2>
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${escNum(stats.sessions)}</div>
      <p class="muted">Séries dans ce laboratoire</p></div>
    <div class="card"><div class="stat-num">${escNum(stats.total)}</div>
      <p class="muted">Exercices explorés</p></div>
    <div class="card"><div class="stat-num">${stats.percent === null ? '—' : `${escNum(stats.percent)} %`}</div>
      <p class="muted">Réussite${stats.total ? ` (${escNum(stats.correct)}/${escNum(stats.total)})` : ''}</p></div>
    <div class="card"><div class="stat-num">${stats.avgMs === null ? '—' : esc(formatDuration(stats.avgMs))}</div>
      <p class="muted">Temps moyen par exercice${stats.lastDate ? `<br>Dernière série : ${esc(fmtDate(stats.lastDate))}` : ''}</p></div>
  </div>

  <h2>Historique de ce laboratoire</h2>
  ${labHistory.length
    ? labHistory.slice(0, 10).map(historyRow).join('')
    : `<div class="card empty"><div class="icon">🧪</div>
      <p><strong>Aucune série dans ce laboratoire pour le moment.</strong><br>
      Lance une première série ci-dessus, en mode libre pour découvrir.</p></div>`}
  `;

  const form = container.querySelector('#lab-series-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const levelValue = container.querySelector('#lab-level')?.value || '';
      const level = levelValue || null;
      const labMode = container.querySelector(
        'input[name="lab-mode"]:checked')?.value === 'chronometre'
        ? 'chronometre' : 'libre';
      const wanted = Number(container.querySelector('#lab-count')?.value) || 6;
      const available = labPool(lab.id, loadProfile().mode, level).length;
      const count = Math.min(wanted, available);
      if (!count) {
        toast('Aucun exercice disponible à ce niveau pour ton parcours.');
        return;
      }
      if (count < wanted) {
        toast(`Bibliothèque limitée à ce niveau : série de ${count} exercices.`);
      }
      const questions = buildLabSeries(lab.id, {
        mode: loadProfile().mode,
        level,
        count,
        usage: loadQuestionUsage(),
      });
      const perQuestionMin = ['vitesse', 'perception'].includes(lab.id) ? 0.5 : 1;
      const timeLimitMin = labMode === 'chronometre'
        ? Math.max(2, Math.ceil(questions.length * perQuestionMin))
        : Math.max(20, questions.length * 3);
      launchLabSeries(container, ctx, {
        title: lab.name,
        testId: `lab-${lab.id}`,
        questions,
        timeLimitMin,
        labId: lab.id,
        labMode,
        level,
        backHref: `#/laboratoire/${lab.id}`,
        backLabel: `Retour au ${lab.name.toLowerCase()}`,
      });
    });
  }

  container.querySelectorAll('[data-lab-challenge]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const challenge = labChallengeById(btn.dataset.labChallenge);
      if (!challenge) return;
      const questions = buildChallenge(challenge.id, loadProfile().mode, {
        usage: loadQuestionUsage(),
      });
      launchLabSeries(container, ctx, {
        title: `Défi : ${challenge.name}`,
        testId: `lab-${challenge.id}`,
        questions,
        timeLimitMin: challenge.recommendedMin,
        labId: challenge.labId,
        labMode: 'chronometre',
        challengeId: challenge.id,
        backHref: `#/laboratoire/${lab.id}`,
        backLabel: `Retour au ${lab.name.toLowerCase()}`,
      });
    });
  });
}
