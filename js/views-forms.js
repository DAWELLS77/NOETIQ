// Étape 33 — Vue « Formes parallèles A-D ».
//
// Présentation uniquement : tous les calculs viennent de
// js/parallel-forms.js (module pur). La vue ne lit ni n'écrit le
// stockage ; elle reçoit l'historique et les callbacks en paramètres.
//
// Contrat d'intégration (coordinateur) :
//   viewParallelForms(container, {
//     history,          // entrées d'historique d'évaluations (loadHistory())
//     mode,             // 'adult' | 'child' (profil courant)
//     evaluationId,     // optionnel, défaut 'eval-standard'
//     selectedFormId,   // optionnel, défaut : rotation suggérée
//     onSelectForm,     // optionnel ({formId, evaluationId, mode}) => {}
//     onStartForm,      // ({formId, evaluationId, mode}) => {} : lancer
//                       // l'évaluation en mode de difficulté standard
//                       // avec buildParallelForm() + entryMeta =
//                       // formHistoryMetadata(built)
//   })
// Sans onStartForm, le bouton de lancement est désactivé et la page
// reste consultative (équilibre, rotation, test-retest).
//
// Avertissement affiché en tête et répété : les formes ne sont pas
// démontrées équivalentes ; aucun écart ne vaut conclusion, aucun QI.

import { esc, icon } from './ui.js';
import {
  FORM_IDS, NON_EQUIVALENCE_WARNING, TEST_RETEST_DISCLAIMER, UNKNOWN_FORM_LABEL,
  EXPRESS_EXCLUSION_REASON, compareFormBalance, compareResultsByForm,
  suggestNextForm, testRetestProtocol, analyzeTestRetest, entryFormId,
  entryEvaluationId, supportedEvaluations, formVersion,
} from './parallel-forms.js';

const DOMAIN_NAMES = {
  logic: 'Logique', verbal: 'Verbal', spatial: 'Spatial',
  numeric: 'Numérique', memory: 'Mémoire', speed: 'Vitesse',
};
const LEVELS = ['Facile', 'Intermédiaire', 'Difficile', 'Expert'];

function fr(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Number(value).toFixed(digits).replace('.', ',');
}

function minutes(sec) {
  return sec === null || sec === undefined ? '—' : `${fr(sec / 60)} min`;
}

function durationMs(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
  const totalSec = Math.round(ms / 1000);
  return `${Math.floor(totalSec / 60)} min ${String(totalSec % 60).padStart(2, '0')} s`;
}

function dateLabel(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString('fr-FR') : '—';
}

function selectorButtons(items, current, dataAttr) {
  return `<div style="display:flex;gap:8px;flex-wrap:wrap" role="group">
    ${items.map((item) => `<button type="button" class="btn small ${item.id === current ? '' : 'secondary'}"
      data-${dataAttr}="${esc(item.id)}" aria-pressed="${item.id === current}">${esc(item.label)}</button>`).join('')}
  </div>`;
}

function formCards(selectedFormId, suggestedFormId, usage) {
  return `<div class="grid grid-3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))">
    ${FORM_IDS.map((formId) => {
      const use = usage[formId] || { count: 0, lastUsedAt: null };
      return `<button type="button" class="card" data-form="${formId}"
        aria-pressed="${formId === selectedFormId}"
        style="text-align:left;cursor:pointer;${formId === selectedFormId ? 'outline:3px solid var(--navy)' : ''}">
        <strong style="font-size:1.2em">Forme ${formId}</strong>
        <span class="badge">${esc(formVersion(formId))}</span>
        ${formId === suggestedFormId ? '<span class="badge ok">rotation suggérée</span>' : ''}
        <div class="muted">${use.count
          ? `${use.count} passation(s) · dernière : ${esc(dateLabel(use.lastUsedAt))}`
          : 'Jamais utilisée pour cette évaluation'}</div>
      </button>`;
    }).join('')}
  </div>`;
}

function balanceTable(comparison) {
  const maxShared = Object.fromEntries(FORM_IDS.map((formId) => [formId, Math.max(0,
    ...comparison.overlaps
      .filter((o) => o.formA === formId || o.formB === formId)
      .map((o) => o.sharedCount))]));
  const rows = [
    ['Exercices notés', (f) => f.total],
    ['Points possibles', (f) => f.pointsPossible],
    ['Durée estimée (recommandée, non mesurée)', (f) => minutes(f.estimatedSec)],
    ...LEVELS.map((level) => [`Niveau ${level}`, (f) => f.byLevel[level] || 0]),
    ['Définitions fixes / générées', (f) => `${f.fixedCount} / ${f.generatedCount}`],
    ['Catégories distinctes', (f) => f.categoryCount],
    ['Recouvrement max avec une autre forme (définitions)', (f, id) => maxShared[id]],
  ];
  const domainRows = Object.keys(DOMAIN_NAMES).map((domain) => [
    `Domaine ${DOMAIN_NAMES[domain]}`,
    (f) => (f.byDomain[domain] ? f.byDomain[domain].count : 0),
  ]);
  const renderRows = (list) => list.map(([label, get]) => `<tr>
      <th scope="row">${esc(label)}</th>
      ${FORM_IDS.map((id) => `<td>${esc(get(comparison.forms[id], id))}</td>`).join('')}
    </tr>`).join('');
  const categories = [...new Set(FORM_IDS.flatMap(
    (id) => Object.keys(comparison.forms[id].byCategory)))].sort((a, b) => a.localeCompare(b, 'fr'));
  return `<div class="table-wrap"><table>
      <thead><tr><th scope="col">Équilibre du plan</th>${FORM_IDS.map((id) => `<th scope="col">Forme ${id}</th>`).join('')}</tr></thead>
      <tbody>${renderRows(rows)}${renderRows(domainRows)}</tbody>
    </table></div>
    <p class="muted">Écarts maximaux entre formes : domaines ${comparison.gaps.domainCountMax},
      niveaux ${comparison.gaps.levelCountMax}, points ${comparison.gaps.points},
      durée estimée ${comparison.gaps.estimatedSec} s (${fr(comparison.gaps.estimatedSecPercent)} %),
      catégories ${comparison.gaps.categoryCountMax} par catégorie.
      Définitions fixes partagées entre formes : ${comparison.overlapSummary.maxSharedFixed} au maximum ;
      définitions générées partagées (instances différentes par seed) :
      ${comparison.overlapSummary.maxSharedGenerated} au maximum.
      Un plan équilibré ne démontre pas l’équivalence réelle des formes.</p>
    <details>
      <summary>Détail des catégories par forme</summary>
      <div class="table-wrap"><table>
        <thead><tr><th scope="col">Catégorie</th>${FORM_IDS.map((id) => `<th scope="col">${id}</th>`).join('')}</tr></thead>
        <tbody>${categories.map((category) => `<tr><th scope="row">${esc(category)}</th>
          ${FORM_IDS.map((id) => `<td>${comparison.forms[id].byCategory[category] || 0}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table></div>
    </details>`;
}

function resultsTable(results) {
  const keys = [...FORM_IDS, 'unknown'];
  return `<div class="table-wrap"><table>
    <thead><tr><th scope="col">Forme</th><th scope="col">Passations</th>
      <th scope="col">Indice expérimental moyen</th><th scope="col">% moyen</th>
      <th scope="col">Durée moyenne</th><th scope="col">Dernière</th></tr></thead>
    <tbody>${keys.map((key) => {
      const group = results.groups[key];
      return `<tr><th scope="row">${esc(group.label)}</th><td>${group.n}</td>
        <td>${fr(group.meanExperimentalIndex)}${group.sdExperimentalIndex !== null ? ` <span class="muted">(± ${fr(group.sdExperimentalIndex)})</span>` : ''}</td>
        <td>${fr(group.meanPercent)} %</td><td>${durationMs(group.meanDurationMs)}</td>
        <td>${esc(dateLabel(group.lastDate))}</td></tr>`;
    }).join('')}</tbody>
  </table></div>
  <p class="muted">${results.observedGapExperimentalIndex !== null
    ? `Écart observé entre moyennes de formes : ${fr(results.observedGapExperimentalIndex)} points d’indice expérimental. `
    : 'Pas encore assez de formes passées pour un écart entre moyennes. '}
    Moyennes descriptives sur cet appareil uniquement : effectifs faibles, conditions non
    contrôlées, formes non démontrées équivalentes. L’indice n’est pas un QI.
    Les anciennes passations sans forme sont regroupées sous « ${esc(UNKNOWN_FORM_LABEL)} »,
    jamais attribuées à une forme au hasard.</p>`;
}

function indicatorValue(indicator) {
  if (Array.isArray(indicator.value)) {
    return indicator.value.length
      ? indicator.value.map((v) => `${esc(v.order)} : ${fr(v.meanDeltaExperimentalIndex)} (n=${v.n})`).join(' · ')
      : '—';
  }
  if (indicator.value && typeof indicator.value === 'object') {
    const entries = Object.entries(indicator.value);
    return entries.length
      ? entries.map(([domain, v]) => `${esc(DOMAIN_NAMES[domain] || domain)} : ${fr(v.meanDeltaPercent)} (n=${v.n})`).join(' · ')
      : '—';
  }
  return `${fr(indicator.value)} ${esc(indicator.unit || '')}`;
}

function testRetestSection(protocol, analysis) {
  const delay = protocol.recommendedDelayDays;
  const pairs = analysis.pairs;
  return `
    <p>Protocole guidé : même évaluation, forme différente, délai recommandé
      <strong>${delay.min} à ${delay.max} jours</strong> (idéalement environ ${delay.ideal} jours,
      convention prudente, pas une norme validée).
      ${protocol.firstFormId
        ? `Dernière forme passée : <strong>${esc(protocol.firstFormId)}</strong> ;
           forme suggérée pour la seconde passation : <strong>${esc(protocol.suggestedSecondFormId || '—')}</strong>.`
        : `Forme suggérée pour commencer : <strong>${esc(protocol.suggestedSecondFormId || '—')}</strong>.`}</p>
    <ol>${protocol.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
    <h3>Conditions comparables</h3>
    <ul>${protocol.conditions.map((condition) => `<li>${esc(condition)}</li>`).join('')}</ul>
    <h3>Analyse de tes paires test-retest</h3>
    ${pairs.length ? `<div class="table-wrap"><table>
        <thead><tr><th scope="col">Enchaînement</th><th scope="col">Dates</th>
          <th scope="col">Délai</th><th scope="col">Écart d’indice expérimental</th>
          <th scope="col">Écart de durée</th></tr></thead>
        <tbody>${pairs.map((pair) => `<tr>
          <th scope="row">${esc(pair.order)}</th>
          <td>${esc(dateLabel(pair.firstDate))} → ${esc(dateLabel(pair.secondDate))}</td>
          <td>${pair.delayDays === null ? '—' : `${fr(pair.delayDays, 0)} j`}</td>
          <td>${pair.deltaExperimentalIndex === null ? '—'
            : `${pair.deltaExperimentalIndex > 0 ? '+' : ''}${fr(pair.deltaExperimentalIndex)} points`}</td>
          <td>${pair.deltaDurationMs === null ? '—'
            : `${pair.deltaDurationMs > 0 ? '+' : '−'}${durationMs(Math.abs(pair.deltaDurationMs))}`}</td>
        </tr>`).join('')}</tbody>
      </table></div>
      <p class="muted">${analysis.summary.nPairs} paire(s) · écart moyen
        ${fr(analysis.summary.meanDeltaExperimentalIndex)} points · écart absolu moyen
        ${fr(analysis.summary.meanAbsoluteDeltaExperimentalIndex)} points · délai moyen
        ${fr(analysis.summary.meanDelayDays, 0)} jours.
        ${analysis.summary.descriptiveCorrelation !== null
          ? `Corrélation descriptive 1re/2e passation : ${fr(analysis.summary.descriptiveCorrelation, 2)} (pas un coefficient de fidélité validé).`
          : ''}</p>
      <ul>${analysis.indicators.map((indicator) => `<li>
          <strong>${esc(indicator.label)} :</strong> ${indicatorValue(indicator)}
          <span class="muted">(n=${indicator.n})</span><br>
          <span class="muted">${esc(indicator.interpretation)} Limites : ${esc(indicator.limits)}</span>
        </li>`).join('')}</ul>`
    : '<p class="muted">Aucune paire test-retest pour cette évaluation et ce mode : ' +
      'il faut deux passations de formes différentes, enregistrées avec leur forme.</p>'}
    <div class="notice" role="note">${esc(TEST_RETEST_DISCLAIMER)}</div>`;
}

export function viewParallelForms(container, ctx = {}) {
  const history = Array.isArray(ctx.history) ? ctx.history : [];
  const mode = ctx.mode === 'child' ? 'child' : 'adult';
  const evaluations = supportedEvaluations();
  const evaluationId = evaluations.some((ev) => ev.id === ctx.evaluationId)
    ? ctx.evaluationId : 'eval-standard';
  const evaluation = evaluations.find((ev) => ev.id === evaluationId);

  const suggestion = suggestNextForm(history, { evaluationId, mode });
  const selectedFormId = FORM_IDS.includes(ctx.selectedFormId)
    ? ctx.selectedFormId : (suggestion.formId || 'A');
  const comparison = compareFormBalance(evaluationId, mode);
  const results = compareResultsByForm(history, { evaluationId, mode });
  const lastEntry = [...history]
    .filter((entry) => entryEvaluationId(entry) === evaluationId &&
      (entry.mode === 'child' ? 'child' : 'adult') === mode && entryFormId(entry))
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
    .pop();
  const protocol = testRetestProtocol({
    evaluationId, mode, history,
    firstFormId: lastEntry ? entryFormId(lastEntry) : null,
  });
  const analysis = analyzeTestRetest(history, { evaluationId, mode });
  const canStart = typeof ctx.onStartForm === 'function';

  container.innerHTML = `
    <section class="card">
      <h1>${icon('grid', 26)} Formes parallèles A-D</h1>
      <p class="lead">Repasser une évaluation avec des exercices différents pour limiter
        l’effet de mémorisation des questions précises.</p>
      <div class="notice" role="note">⚠ ${esc(NON_EQUIVALENCE_WARNING)}</div>
      <p>Chaque forme suit le même plan : mêmes domaines, même profil de niveaux par domaine,
        mêmes points, durée estimée comparable, ordre déterministe. Les définitions fixes ne se
        répètent pas d’une forme à l’autre quand la banque le permet ; les générateurs
        (mémoire, vitesse, exercices paramétrés, matrices) sont ensemencés différemment.
        Les exercices d’entraînement non notés sont identiques dans les quatre formes et
        exclus des exercices notés. L’entraînement reste strictement séparé des évaluations.</p>
      <p class="muted">Formes disponibles en mode de difficulté standard uniquement :
        l’adaptatif échange des questions en cours de passation et l’expert change le profil
        de niveaux. Les questions personnalisées de l’éditeur ne rejoignent pas les formes.
        ${esc(EXPRESS_EXCLUSION_REASON)}</p>
    </section>

    <section class="card" aria-label="Choix de la forme">
      <h2>1. Évaluation et forme</h2>
      <p class="muted">Évaluation</p>
      ${selectorButtons(evaluations.map((ev) => ({ id: ev.id, label: ev.name })), evaluationId, 'evaluation')}
      <p class="muted">Parcours</p>
      ${selectorButtons([{ id: 'adult', label: 'Adulte' }, { id: 'child', label: 'Enfant' }], mode, 'mode')}
      <p>${esc(suggestion.reason)}
        ${suggestion.unknownFormEntries
          ? `<span class="muted">(${suggestion.unknownFormEntries} ancienne(s) passation(s) : ${esc(UNKNOWN_FORM_LABEL)}.)</span>`
          : ''}</p>
      ${formCards(selectedFormId, suggestion.formId, suggestion.usage)}
      <p style="margin-top:16px">
        <button type="button" class="btn" id="btn-start-form" ${canStart ? '' : 'disabled'}>
          Commencer : ${esc(evaluation.name)} — forme ${esc(selectedFormId)}
        </button>
        ${canStart ? '' : '<span class="muted">Lancement non branché dans cette vue consultative.</span>'}
      </p>
      <p class="muted">La passation se fait en difficulté standard, avec pauses entre domaines
        comme les autres évaluations. La forme, sa version et sa seed sont enregistrées dans
        l’historique pour la comparabilité.</p>
    </section>

    <section class="card" aria-label="Équilibre des formes">
      <h2>2. Équilibre des quatre formes</h2>
      ${balanceTable(comparison)}
    </section>

    <section class="card" aria-label="Résultats par forme">
      <h2>3. Tes résultats par forme</h2>
      ${resultsTable(results)}
    </section>

    <section class="card" aria-label="Protocole test-retest">
      <h2>4. Protocole test-retest</h2>
      ${testRetestSection(protocol, analysis)}
      <div class="notice" role="note">⚠ ${esc(NON_EQUIVALENCE_WARNING)}</div>
    </section>`;

  const rerender = (overrides) => viewParallelForms(container, { ...ctx, ...overrides });
  container.querySelectorAll('[data-evaluation]').forEach((button) => {
    button.addEventListener('click', () => rerender({ evaluationId: button.dataset.evaluation }));
  });
  container.querySelectorAll('[data-mode]').forEach((button) => {
    button.addEventListener('click', () => rerender({ mode: button.dataset.mode }));
  });
  container.querySelectorAll('[data-form]').forEach((button) => {
    button.addEventListener('click', () => {
      if (typeof ctx.onSelectForm === 'function') {
        ctx.onSelectForm({ formId: button.dataset.form, evaluationId, mode });
      }
      rerender({ selectedFormId: button.dataset.form });
    });
  });
  const startButton = container.querySelector('#btn-start-form');
  if (startButton && canStart) {
    startButton.addEventListener('click', () => {
      ctx.onStartForm({ formId: selectedFormId, evaluationId, mode });
    });
  }
}
