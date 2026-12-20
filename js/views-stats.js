// Étape 28 — Page « Statistiques d'items » : tableau de bord des
// exercices à partir des passations locales (js/item-stats.js).
//
// Choix de données, affiché dans la page : ÉVALUATIONS SEULEMENT par
// défaut. L'entraînement est strictement séparé des évaluations
// (étape 19) et ses conditions diffèrent (aides, répétitions,
// défis) ; une case permet de l'inclure en connaissance de cause,
// sachant que taux et discrimination mélangent alors deux contextes.
// Aucune donnée ne quitte l'appareil ; les exports proposés sont les
// agrégats anonymisés de js/item-stats.js (sans prompt, sans
// pseudonyme, sans date de session, sans réponse individuelle).

import { esc, icon, toast } from './ui.js';
import { loadHistory, loadTrainingHistory, loadQuestionUsage } from './storage.js';
import { DOMAINS } from './scoring.js';
import {
  computeItemStats, summarizeItemStats, buildAnonymizedStatsExport,
  statsToCSV, FLAG_DEFINITIONS, ITEM_STATS_DISCLAIMER,
  MIN_PRESENTATIONS, MIN_N_DISCRIMINATION,
} from './item-stats.js';

const DOMAIN_NAMES = Object.fromEntries(DOMAINS.map((d) => [d.id, d.name]));
const SEVERITY_BADGE = { info: 'badge', attention: 'badge warn', alerte: 'badge bad' };
const TOUCH = 'min-height:44px';

const state = {
  includeTraining: false,
  domain: '',
  flag: '',
  search: '',
  sort: 'presented',
  expanded: new Set(),
};

function pct(rate) {
  return rate === null || rate === undefined ? '—' : `${Math.round(rate * 100)} %`;
}

function seconds(ms) {
  return ms === null || ms === undefined ? '—' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

function discriminationCell(stat) {
  if (stat.discrimination === null) {
    return `<span class="muted">effectif insuffisant</span>`;
  }
  const r = stat.discrimination.toFixed(2).replace('.', ',');
  return `${r} <span class="muted">(n=${stat.discriminationN})</span>`;
}

function flagBadges(stat) {
  if (!stat.flags.length) return '<span class="badge ok">aucun</span>';
  return stat.flags.map((f) =>
    `<span class="${SEVERITY_BADGE[f.severity] || 'badge'}" title="${esc(FLAG_DEFINITIONS[f.id]?.description || '')}">${esc(f.label)}</span>`,
  ).join(' ');
}

function distributionHTML(stat) {
  if (!stat.distribution.length) {
    return '<p class="muted">Distribution inconnue (exercice connu des seuls compteurs d’utilisation).</p>';
  }
  const rows = stat.distribution.map((d) => {
    const isExpected = stat.expected && d.label === stat.expected;
    return `<tr>
      <td>${esc(d.label)}${isExpected ? ' <span class="badge ok">bonne réponse</span>' : ''}</td>
      <td>${d.count}</td>
      <td>${pct(d.rate)}</td>
    </tr>`;
  }).join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>Réponse donnée</th><th>Effectif</th><th>Part</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function detailRow(stat) {
  const meta = [
    DOMAIN_NAMES[stat.domain] || stat.domain,
    stat.family, stat.level, stat.category, stat.subcategory,
  ].filter(Boolean).join(' · ');
  return `<tr class="item-stats-detail"><td colspan="7">
    ${stat.prompt ? `<p><strong>Énoncé (dernier connu) :</strong> ${esc(stat.prompt)}</p>` : ''}
    ${meta ? `<p class="muted">${esc(meta)}</p>` : ''}
    <p class="muted">Répondues : ${stat.answered ?? '—'} / ${stat.presented} ·
      temps moyen : ${seconds(stat.meanMs)} ·
      abandon : ${pct(stat.abandonRate)}${stat.usageSeen !== null
        ? ` · compteurs d’utilisation : ${stat.usageSeen} présentations, ${stat.usageCorrect} réussites` : ''}</p>
    ${distributionHTML(stat)}
  </td></tr>`;
}

function download(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function applyFilters(stats) {
  const q = state.search.trim().toLowerCase();
  const filtered = stats.filter((s) => {
    if (state.domain && s.domain !== state.domain) return false;
    if (state.flag && !s.flags.some((f) => f.id === state.flag)) return false;
    if (q && !`${s.id} ${s.prompt} ${s.category} ${s.subcategory}`.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
  const by = {
    presented: (a, b) => b.presented - a.presented,
    successAsc: (a, b) => (a.successRate ?? 2) - (b.successRate ?? 2),
    successDesc: (a, b) => (b.successRate ?? -1) - (a.successRate ?? -1),
    discriminationAsc: (a, b) => (a.discrimination ?? 2) - (b.discrimination ?? 2),
    medianDesc: (a, b) => (b.medianMs ?? -1) - (a.medianMs ?? -1),
  }[state.sort] || (() => 0);
  return [...filtered].sort(by);
}

export function viewItemStats(container, ctx = {}) {
  void ctx;
  const render = () => {
    const history = state.includeTraining
      ? [...loadHistory(), ...loadTrainingHistory()]
      : loadHistory();
    const stats = computeItemStats(history, loadQuestionUsage());
    const summary = summarizeItemStats(stats);
    const visible = applyFilters(stats);

    const domainOptions = DOMAINS.map((d) =>
      `<option value="${esc(d.id)}"${state.domain === d.id ? ' selected' : ''}>${esc(d.name)}</option>`).join('');
    const flagOptions = Object.entries(FLAG_DEFINITIONS).map(([id, def]) =>
      `<option value="${esc(id)}"${state.flag === id ? ' selected' : ''}>${esc(def.label)} (${summary.byFlag[id]?.count || 0})</option>`).join('');

    const rows = visible.map((stat) => {
      const open = state.expanded.has(stat.id);
      return `<tr>
        <td>
          <button type="button" class="btn small secondary item-stats-toggle"
            data-id="${esc(stat.id)}" aria-expanded="${open}" style="${TOUCH}">
            ${open ? 'Masquer' : 'Détail'}
          </button>
          <div>${esc(stat.prompt || stat.id)}</div>
          <div class="muted">${esc(stat.id)}${stat.domain ? ` · ${esc(DOMAIN_NAMES[stat.domain] || stat.domain)}` : ''}${stat.level ? ` · ${esc(stat.level)}` : ''}</div>
        </td>
        <td>${stat.presented}</td>
        <td>${pct(stat.successRate)}<div class="muted">${stat.correct}/${stat.presented}</div></td>
        <td>${seconds(stat.medianMs)}</td>
        <td>${pct(stat.abandonRate)}</td>
        <td>${discriminationCell(stat)}</td>
        <td>${flagBadges(stat)}</td>
      </tr>${open ? detailRow(stat) : ''}`;
    }).join('');

    container.innerHTML = `
      <section class="card">
        <h1>${icon('analysis', 26)} Statistiques d’items</h1>
        <p class="lead">Comment chaque exercice se comporte dans les passations
          enregistrées sur cet appareil : réussite, temps, abandons,
          distribution des réponses et discrimination.</p>
        <div class="notice warning-box" role="note">
          <strong>À lire avant d’interpréter.</strong> ${esc(ITEM_STATS_DISCLAIMER)}
          Un signalement n’apparaît qu’à partir de ${MIN_PRESENTATIONS} présentations ;
          la discrimination exige au moins ${MIN_N_DISCRIMINATION} passations exploitables,
          sinon « effectif insuffisant » est affiché.
        </div>
        <p class="muted">Source : <strong>${state.includeTraining
          ? 'évaluations + entraînement'
          : 'évaluations seulement'}</strong>.
          L’entraînement est séparé des évaluations (conditions différentes) ;
          l’inclure mélange deux contextes et peut fausser taux et discrimination.</p>
        <label class="filter-field" style="display:flex;gap:.6rem;align-items:center;${TOUCH}">
          <input type="checkbox" id="item-stats-training" ${state.includeTraining ? 'checked' : ''}
            style="width:22px;height:22px">
          <span>Inclure aussi l’historique d’entraînement</span>
        </label>
      </section>

      <section class="grid grid-3" aria-label="Synthèse">
        <div class="card"><div class="stat-num">${summary.totalItems}</div>
          <p class="muted">exercices observés</p></div>
        <div class="card"><div class="stat-num">${summary.totalPresented}</div>
          <p class="muted">présentations · réussite globale ${pct(summary.overallSuccessRate)}</p></div>
        <div class="card"><div class="stat-num">${summary.flaggedItems}</div>
          <p class="muted">exercice(s) signalé(s) · ${summary.insufficientItems} en effectif insuffisant</p></div>
      </section>

      <section class="card filter-card no-print">
        <div class="filter-grid">
          <label class="filter-field">Domaine
            <select id="item-stats-domain" style="${TOUCH}">
              <option value="">Tous les domaines</option>${domainOptions}
            </select></label>
          <label class="filter-field">Signalement
            <select id="item-stats-flag" style="${TOUCH}">
              <option value="">Tous</option>${flagOptions}
            </select></label>
          <label class="filter-field">Recherche (énoncé, id, catégorie)
            <input type="search" id="item-stats-search" value="${esc(state.search)}"
              placeholder="ex. matrice" style="${TOUCH}"></label>
          <label class="filter-field">Tri
            <select id="item-stats-sort" style="${TOUCH}">
              <option value="presented"${state.sort === 'presented' ? ' selected' : ''}>Présentations (décroissant)</option>
              <option value="successAsc"${state.sort === 'successAsc' ? ' selected' : ''}>Réussite (croissante)</option>
              <option value="successDesc"${state.sort === 'successDesc' ? ' selected' : ''}>Réussite (décroissante)</option>
              <option value="discriminationAsc"${state.sort === 'discriminationAsc' ? ' selected' : ''}>Discrimination (croissante)</option>
              <option value="medianDesc"${state.sort === 'medianDesc' ? ' selected' : ''}>Temps médian (décroissant)</option>
            </select></label>
        </div>
        <div class="meta-row" style="margin-top:1rem;display:flex;gap:.6rem;flex-wrap:wrap">
          <button type="button" class="btn secondary" id="item-stats-export-json" style="${TOUCH}">
            Exporter JSON anonymisé (${visible.length} affichés)</button>
          <button type="button" class="btn secondary" id="item-stats-export-csv" style="${TOUCH}">
            Exporter CSV anonymisé (${visible.length} affichés)</button>
        </div>
        <p class="muted">Exports d’agrégats par exercice, sans énoncé, sans pseudonyme,
          sans date de session et sans réponse individuelle ; les libellés de
          réponses rares sont regroupés. Rien n’est envoyé : le fichier est
          produit sur l’appareil.</p>
      </section>

      <section class="card">
        ${stats.length === 0
          ? `<div class="empty"><p>Aucune passation enregistrée pour le moment.
              Termine une évaluation, puis reviens ici : les exercices présentés
              apparaîtront avec leurs taux.</p></div>`
          : visible.length === 0
            ? '<div class="empty"><p>Aucun exercice ne correspond aux filtres choisis.</p></div>'
            : `<div class="table-wrap"><table>
                <thead><tr>
                  <th>Exercice</th><th>Présentations</th><th>Réussite</th>
                  <th>Temps médian</th><th>Abandon</th><th>Discrimination</th>
                  <th>Signalements</th>
                </tr></thead>
                <tbody>${rows}</tbody>
              </table></div>`}
      </section>`;

    container.querySelector('#item-stats-training')
      ?.addEventListener('change', (e) => {
        state.includeTraining = e.target.checked;
        render();
      });
    container.querySelector('#item-stats-domain')
      ?.addEventListener('change', (e) => { state.domain = e.target.value; render(); });
    container.querySelector('#item-stats-flag')
      ?.addEventListener('change', (e) => { state.flag = e.target.value; render(); });
    container.querySelector('#item-stats-sort')
      ?.addEventListener('change', (e) => { state.sort = e.target.value; render(); });
    const search = container.querySelector('#item-stats-search');
    search?.addEventListener('input', (e) => {
      state.search = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const next = container.querySelector('#item-stats-search');
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    });
    container.querySelectorAll('.item-stats-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (state.expanded.has(id)) state.expanded.delete(id);
        else state.expanded.add(id);
        render();
      });
    });
    container.querySelector('#item-stats-export-json')
      ?.addEventListener('click', () => {
        download('noetiq-statistiques-items.json',
          JSON.stringify(buildAnonymizedStatsExport(visible), null, 2),
          'application/json');
        toast('Export JSON anonymisé produit sur l’appareil.');
      });
    container.querySelector('#item-stats-export-csv')
      ?.addEventListener('click', () => {
        // BOM UTF-8 pour Excel FR, comme les exports examinateur.
        download('noetiq-statistiques-items.csv',
          '\uFEFF' + statsToCSV(visible), 'text/csv;charset=utf-8');
        toast('Export CSV anonymisé produit sur l’appareil.');
      });
  };

  render();
}
