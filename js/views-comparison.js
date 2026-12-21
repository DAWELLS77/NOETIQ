// Étape 56 — Vue « Comparaison entre instruments »
// (route #/comparaison-instruments).
//
// Compare les performances entre instruments à partir des résultats
// RÉELS stockés : historique NOETIQ + résultats de questionnaires
// importés (clé locale dédiée, étape 53). Règles strictes affichées
// et appliquées par js/instrument-comparison.js : jamais de scores
// bruts globaux comparés directement, pas d'équivalence supposée,
// pas de moyenne de QI hétérogènes, populations normatives
// signalées, standardisé/percentile/IC uniquement quand disponibles
// (sinon « non disponible » avec raison), différences par domaine
// uniquement à libellé identique, avec avertissement.
// Rapport synthétique + rapport détaillé en onglets nommés ;
// impression : tous les panneaux visibles (CSS d'onglets existant).
// Historique complet préservé : cette page ne fait que lire.

import { esc, icon, tabsHTML, bindTabs } from './ui.js';
import { buildInstrumentComparison } from './instrument-comparison.js';
import { loadImportedStore } from './questionnaire-import.js';
import { loadHistory } from './storage.js';

function fmtDate(date) {
  if (!date) return 'date inconnue';
  const d = new Date(date);
  return Number.isFinite(d.getTime())
    ? d.toLocaleDateString('fr-FR') : String(date).slice(0, 10);
}
function fmtNum(value) {
  return value === null || value === undefined
    ? '—' : String(value).replace('.', ',');
}

/* Valeur normative : affichée seulement si réellement disponible,
   sinon « non disponible » + raison. Jamais inventée. */
function normativeLine(label, cell, format = fmtNum) {
  if (cell && cell.available) {
    return `<p style="margin:6px 0"><strong>${esc(label)} :</strong> ${esc(format(cell.value))}</p>`;
  }
  return `<p style="margin:6px 0"><strong>${esc(label)} :</strong> non disponible. `
    + `<span class="muted">${esc(cell?.reason || 'Non disponible.')}</span></p>`;
}

function statusBadgeClass(statusKind) {
  if (statusKind === 'valide') return 'ok';
  if (statusKind === 'importe-declare') return 'warn';
  if (statusKind === 'experimental') return 'warn';
  return 'bad';
}

function resultSummary(instrument, result) {
  const raw = result.raw || {};
  return `
    <div class="meta-row" style="margin-bottom:8px">
      <span class="badge ${instrument.originKind === 'importe' ? 'warn' : 'ok'}">${esc(instrument.originLabel)}</span>
      <span class="badge ${statusBadgeClass(result.statusKind)}">${esc(result.statusLabel)}</span>
    </div>
    <p style="margin:6px 0"><strong>Date :</strong> ${esc(fmtDate(result.date))}
    · <strong>Score brut (propre à cet instrument, non comparable directement) :</strong>
    ${esc(fmtNum(raw.correct))}/${esc(fmtNum(raw.total))}
    ${raw.percent !== null && raw.percent !== undefined ? `(${esc(fmtNum(raw.percent))} % de réussite observée)` : ''}
    ${raw.weighted !== null && raw.weighted !== undefined
      ? `· pondéré ${esc(fmtNum(raw.weighted))}/${esc(fmtNum(raw.weightedMax))}` : ''}</p>
    ${result.experimentalIndex !== null && result.experimentalIndex !== undefined
      ? `<p style="margin:6px 0"><strong>Indice expérimental NOETIQ :</strong> ${esc(fmtNum(result.experimentalIndex))}/100 (pas un QI)</p>`
      : ''}
    ${normativeLine('QI', result.iq)}
    ${normativeLine('Score standardisé', result.standardized)}
    ${normativeLine('Percentile', result.percentile)}
    ${normativeLine('Intervalle de confiance', result.confidenceInterval,
      (ci) => `${fmtNum(ci.low)} – ${fmtNum(ci.high)}${ci.level ? ` (${ci.level} %)` : ''}`)}
    <p style="margin:6px 0"><strong>Population normative :</strong> ${esc(result.normativePopulation)}</p>`;
}

function syntheticPanel(comparison) {
  const cards = comparison.instruments.map((instrument) => `
    <article class="card authentic-card">
      <h3 style="margin-top:0">${esc(instrument.name)}</h3>
      <p class="muted" style="margin:6px 0">Résultat le plus récent · ${esc(instrument.resultCount)} résultat(s) stocké(s) pour cet instrument</p>
      ${resultSummary(instrument, instrument.latest)}
      ${instrument.latest.href
        ? `<p style="margin:10px 0 0"><a class="btn small secondary" href="${esc(instrument.latest.href)}">${instrument.originKind === 'importe' ? 'Ouvrir les questionnaires importés' : 'Ouvrir le rapport NOETIQ'}</a></p>`
        : ''}
    </article>`).join('');

  const domainTables = comparison.domainComparisons.length
    ? comparison.domainComparisons.map((group) => `
      <article class="card" style="margin-top:16px">
        <h3 style="margin-top:0">Domaine « ${esc(group.label)} » (libellé identique)</h3>
        <div class="table-wrap"><table>
          <thead><tr><th>Instrument</th><th>Origine</th><th>Statut</th><th>Réussite observée</th><th>Date</th></tr></thead>
          <tbody>${group.rows.map((row) => `<tr>
            <td><strong>${esc(row.instrumentName)}</strong></td>
            <td>${esc(row.originLabel)}</td>
            <td>${esc(row.statusLabel)}</td>
            <td>${esc(fmtNum(row.percent))} % (${esc(fmtNum(row.correct))}/${esc(fmtNum(row.total))})</td>
            <td>${esc(fmtDate(row.date))}</td>
          </tr>`).join('')}</tbody>
        </table></div>
        <p style="margin:8px 0 0"><strong>Écart descriptif entre pourcentages observés :</strong>
        ${esc(fmtNum(group.percentSpreadPoints))} points de pourcentage.</p>
        <p class="muted" style="margin:6px 0 0">⚠ ${esc(group.warning)}</p>
      </article>`).join('')
    : `<div class="card" style="margin-top:16px"><h3 style="margin-top:0">Différences par domaine</h3>
       <p>Aucun libellé de domaine identique entre les résultats les plus
       récents de ces instruments : aucune différence par domaine n’est
       calculée, plutôt que de rapprocher des domaines différents.</p></div>`;

  return `
    <p class="lead">Dernier résultat de chaque instrument, côte à côte
    sans les fusionner : ${esc(comparison.instrumentCount)} instruments,
    ${esc(comparison.totalResults)} résultat(s) réel(s) stocké(s).</p>
    ${comparison.warnings.map((w) => `<div class="notice" style="margin-bottom:12px">⚠ ${esc(w)}</div>`).join('')}
    <div class="grid grid-2">${cards}</div>
    <h2>Différences par domaine (libellés identiques uniquement)</h2>
    ${domainTables}`;
}

function detailedPanel(comparison) {
  const sections = comparison.instruments.map((instrument) => `
    <section class="card authentic-card" style="margin-top:16px">
      <h3 style="margin-top:0">${esc(instrument.name)}</h3>
      <p class="muted" style="margin:6px 0">${esc(instrument.originLabel)} ·
      historique complet préservé : ${esc(instrument.resultCount)} résultat(s), du plus récent au plus ancien.</p>
      ${instrument.results.map((result) => `
        <article style="border-top:1px solid var(--line);padding:12px 0">
          ${resultSummary(instrument, result)}
          ${result.domains.length ? `
            <div class="table-wrap"><table>
              <thead><tr><th>Domaine</th><th>Réussite observée</th><th>Standardisé</th><th>Percentile</th><th>Intervalle de confiance</th></tr></thead>
              <tbody>${result.domains.map((d) => `<tr>
                <td><strong>${esc(d.label)}</strong></td>
                <td>${esc(fmtNum(d.percent))} % (${esc(fmtNum(d.correct))}/${esc(fmtNum(d.total))})</td>
                <td>${d.standardized.available ? esc(fmtNum(d.standardized.value)) : 'non disponible'}</td>
                <td>${d.percentile.available ? esc(fmtNum(d.percentile.value)) : 'non disponible'}</td>
                <td>${d.confidenceInterval.available
                  ? esc(`${fmtNum(d.confidenceInterval.value.low)} – ${fmtNum(d.confidenceInterval.value.high)}`)
                  : 'non disponible'}</td>
              </tr>`).join('')}</tbody>
            </table></div>
            <p class="muted" style="margin:6px 0 0">Valeurs normatives de domaine « non disponible » :
            aucune norme validée applicable ne les fournit pour ce résultat ; elles ne sont jamais inventées.</p>`
            : '<p class="muted">Aucun résultat par domaine stocké pour cette passation.</p>'}
        </article>`).join('')}
    </section>`).join('');
  return `
    <p class="lead">Tous les résultats stockés, instrument par
    instrument, avec le statut (validé / expérimental / brut /
    importé-déclaré) et la population normative de chacun. Rien n’est
    moyenné, rien n’est converti d’un instrument à l’autre.</p>
    ${sections}`;
}

export function viewInstrumentComparison(container, ctx = {}) {
  void ctx;
  const comparison = buildInstrumentComparison({
    history: loadHistory(),
    importedStore: loadImportedStore(),
  });

  const rulesHTML = `
    <div class="notice"><strong>Règles strictes de cette comparaison</strong>
    <ul style="margin:8px 0 0">${comparison.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></div>`;

  if (!comparison.comparable) {
    const existing = comparison.instruments.length
      ? `<div class="grid grid-2" style="margin-top:16px">${comparison.instruments.map((instrument) => `
          <article class="card authentic-card">
            <h3 style="margin-top:0">${esc(instrument.name)}</h3>
            ${resultSummary(instrument, instrument.latest)}
          </article>`).join('')}</div>`
      : '';
    container.innerHTML = `
    <h1>${icon('chart', 28)} Comparaison entre instruments</h1>
    <p class="lead">Comparer tes performances entre instruments
    différents, à partir de tes résultats réels stockés — sans jamais
    comparer directement des scores bruts, sans équivalence supposée
    et sans moyenne de QI.</p>
    ${rulesHTML}
    <div class="card empty" style="margin-top:16px">
      <p><strong>Pas encore de comparaison possible.</strong></p>
      <p>${esc(comparison.emptyReason)}</p>
      <p style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center">
        <a class="btn" href="#/tests-authentiques">Voir les tests authentiques</a>
        <a class="btn secondary" href="#/tests">Passer un test NOETIQ</a>
        <a class="btn secondary" href="#/importer">Questionnaires importés</a>
      </p>
    </div>
    ${existing}`;
    return;
  }

  container.innerHTML = `
  <h1>${icon('chart', 28)} Comparaison entre instruments</h1>
  <p class="lead">Tes résultats réels, instrument par instrument :
  historique NOETIQ (expérimental) et questionnaires importés
  (brut, ou QI importé-déclaré par table) restent distingués
  visiblement. Aucune moyenne, aucune équivalence, aucun score brut
  comparé directement.</p>
  ${rulesHTML}
  <p class="no-print" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px">
    <button type="button" class="btn secondary small" id="comparison-print">🖨 Imprimer (tout visible)</button>
    <a class="btn secondary small" href="#/tests-authentiques">Tests authentiques</a>
    <a class="btn secondary small" href="#/resultats">Résultats et historique</a>
  </p>
  ${tabsHTML('comparaison-instruments', 'Rapports de comparaison entre instruments', [
    { id: 'synthetique', label: 'Rapport synthétique', html: syntheticPanel(comparison) },
    { id: 'detaille', label: 'Rapport détaillé', html: detailedPanel(comparison) },
  ])}`;

  bindTabs(container);
  const printBtn = container.querySelector('#comparison-print');
  if (printBtn) printBtn.addEventListener('click', () => window.print());
}
