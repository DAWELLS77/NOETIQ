// Étape 37 : page Double tâche + rapport spécifique.
// Résultats expérimentaux, non validés, rapportés séparément :
// jamais fusionnés aux scores des domaines ni à l’indice global
// (voir le contrat d’exclusion en en-tête de js/dual-task.js).
// Réutilise les patterns des vues existantes (views-memory-attention) :
// classes card/notice/lead/muted/btn/table-wrap/badge, esc() partout,
// bouton désactivé si le coordinateur n’a pas branché le lancement.
import { esc } from './ui.js';
import { loadHistory, loadProfile } from './storage.js';
import {
  DUAL_TASK_TYPES, DUAL_TASK_WARNING, DUAL_TASK_VALIDATION_WARNING,
  analyzeDualTask,
} from './dual-task.js';

// Nombres affichés : toujours coercés puis échappés (une entrée
// d’historique importée/corrompue ne doit pas injecter de HTML).
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const escNum = (v, fallback = 0) => esc(String(num(v, fallback)));

function pctFraction(v) {
  return v === null || v === undefined || !Number.isFinite(Number(v))
    ? '—' : `${Math.round(Number(v) * 100)} %`;
}
function pctBucket(bucket) {
  if (!bucket || !num(bucket.total)) return '—';
  return `${escNum(bucket.correct)}/${escNum(bucket.total)} (${esc(pctFraction(bucket.accuracy))})`;
}
function fmtMs(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
  const ms = Number(v);
  return ms >= 1000 ? `${(ms / 1000).toFixed(1).replace('.', ',')} s` : `${Math.round(ms)} ms`;
}
function fmtSignedPoints(v) {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return 'non mesurable';
  const n = Number(v);
  return `${n > 0 ? '−' : n < 0 ? '+' : ''}${Math.abs(n).toFixed(1).replace('.', ',')} pts`;
}

/* Détails double tâche d’une entrée d’historique : champ séparé
   entry.dualTask.details en priorité ; repli défensif sur des détails
   marqués dual-task si le coordinateur les a versés ailleurs. */
export function dualTaskDetailsFromEntry(entry) {
  if (!entry || typeof entry !== 'object') return [];
  if (entry.dualTask && Array.isArray(entry.dualTask.details)) {
    return entry.dualTask.details;
  }
  if (Array.isArray(entry.dualTaskDetails)) return entry.dualTaskDetails;
  if (Array.isArray(entry.details)) {
    return entry.details.filter((d) => d && (d.dualType || d.dualPhase
      || d.source === 'dual-task'
      || String(d.questionId || '').startsWith('dual-')));
  }
  return [];
}

export function isDualTaskEntry(entry) {
  return Boolean(entry && (entry.kind === 'dual-task'
    || entry.source === 'dual-task' || entry.dualTask));
}

/* Rapport d’une entrée : recalculé depuis les détails quand ils
   existent (source de vérité), sinon rapport stocké s’il a la forme
   attendue, sinon null. */
export function dualTaskReportFromEntry(entry) {
  const details = dualTaskDetailsFromEntry(entry);
  if (details.length) return analyzeDualTask(details);
  const stored = entry && entry.dualTask && entry.dualTask.report;
  if (stored && typeof stored === 'object' && Array.isArray(stored.byType)
      && stored.overall && stored.interference) {
    return stored;
  }
  return null;
}

function latestDualTaskEntry(history) {
  return (Array.isArray(history) ? history : []).find(isDualTaskEntry) || null;
}

/* Rapport HTML spécifique (chaîne), réutilisable par la page Double
   tâche, une route rapport dédiée, ou results.js à la place du
   rapport générique pour kind 'dual-task'. Tout le dynamique est
   échappé ; les classes sont celles du CSS existant. */
export function dualTaskReportHTML(report, options = {}) {
  if (!report || typeof report !== 'object' || !report.overall) {
    return `<section class="card">
      <h2>Rapport double tâche</h2>
      <p class="muted">Aucune donnée de double tâche pour le moment :
      lance la batterie pour alimenter ce rapport séparé.</p>
      <div class="notice"><strong>Expérimental, non validé :</strong>
      ${esc(DUAL_TASK_WARNING)}</div>
    </section>`;
  }
  const overall = report.overall || {};
  const primary = overall.primary || {};
  const baseline = overall.baselinePrimary || {};
  const secondary = overall.secondary || {};
  const memory = report.memoryErrors || {};
  const interference = report.interference || {};
  const primaryInterference = interference.primary || {};
  const times = report.times || {};
  const byType = Array.isArray(report.byType) ? report.byType : [];
  const notes = Array.isArray(report.notes) ? report.notes : [];
  const warnings = Array.isArray(report.warnings) && report.warnings.length
    ? report.warnings : [DUAL_TASK_WARNING, DUAL_TASK_VALIDATION_WARNING];
  const interpretation = Array.isArray(interference.interpretation)
    ? interference.interpretation : [];
  const caveats = Array.isArray(interference.caveats) ? interference.caveats : [];
  const title = options.title || 'Rapport double tâche (expérimental)';
  const dateText = options.date
    ? new Date(options.date).toLocaleDateString('fr-FR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    }) : '';

  return `<section class="card">
    <h2>${esc(title)}</h2>
    ${dateText && dateText !== 'Invalid Date'
      ? `<p class="muted">Passation du ${esc(dateText)} · rapport séparé, hors domaines et hors indice global.</p>` : ''}
    <div class="notice"><strong>À lire avant les chiffres :</strong>
    performances observées, expérimentales et non validées. Ce rapport ne
    mesure pas cliniquement les fonctions exécutives, ne pose aucun
    diagnostic, ne produit aucun QI et n’est fusionné ni aux scores des
    domaines ni à l’indice expérimental global.</div>

    <div class="grid grid-4" style="margin-top:16px">
      <div class="card"><div class="stat-num">${escNum(primary.correct)}/${escNum(primary.total)}</div>
        <p class="muted">Tâche principale intercalée (${esc(pctFraction(primary.accuracy))})</p></div>
      <div class="card"><div class="stat-num">${escNum(baseline.correct)}/${escNum(baseline.total)}</div>
        <p class="muted">Même tâche en condition simple, sans rien à retenir (${esc(pctFraction(baseline.accuracy))})</p></div>
      <div class="card"><div class="stat-num">${escNum(secondary.correct)}/${escNum(secondary.total)}</div>
        <p class="muted">Restitutions exactes de l’information conservée (${esc(pctFraction(secondary.accuracy))})</p></div>
      <div class="card"><div class="stat-num">${esc(fmtSignedPoints(primaryInterference.accuracyCostPoints))}</div>
        <p class="muted">Écart d’exactitude simple → double (tâche principale),
        descriptif et non normé${primaryInterference.measurable ? '' : ' : non mesurable sans baseline'}</p></div>
    </div>

    <h3>Par type de double tâche</h3>
    ${byType.length ? `<div class="table-wrap"><table>
      <thead><tr><th>Type</th><th>Condition simple</th><th>Tâche intercalée</th>
      <th>Restitution</th><th>Écart simple → double</th><th>Temps moyen intercalé</th></tr></thead>
      <tbody>${byType.map((row) => `<tr>
        <td><strong>${esc(row.label || row.id || '')}</strong></td>
        <td>${pctBucket(row.baselinePrimary)}</td>
        <td>${pctBucket(row.primary)}</td>
        <td>${pctBucket(row.secondary)}</td>
        <td>${esc(fmtSignedPoints(row.interference && row.interference.accuracyCostPoints))}</td>
        <td>${esc(fmtMs(row.primary && row.primary.avgMs))}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <p class="muted">Les cinq types ne sont pas équivalents entre eux et les
    effectifs par type sont très faibles : ne classe pas les types entre eux
    sur ces seuls chiffres.</p>`
      : '<p class="muted">Aucun type testé dans ces données.</p>'}

    <h3>Erreurs de mémoire et temps</h3>
    ${memory.measurable ? `<p>Jetons restitués : ${escNum(memory.hits)}/${escNum(memory.targetTokens)}
      retrouvé(s) (${esc(pctFraction(memory.recallRate))}), ${escNum(memory.omissions)} omission(s),
      ${escNum(memory.intrusions)} intrusion(s)${num(memory.orderScored)
        ? `, ${escNum(memory.orderErrors)} erreur(s) d’ordre sur ${escNum(memory.orderScored)} restitution(s) cotable(s) en ordre`
        : ''}${num(memory.unanswered) ? `, ${escNum(memory.unanswered)} restitution(s) sans réponse` : ''}.</p>`
      : `<p class="muted">Erreurs de mémoire fines non mesurables dans ces données
      (réponses brutes absentes) : seule l’exactitude des restitutions
      (${escNum(secondary.correct)}/${escNum(secondary.total)}) est rapportée.</p>`}
    <p>Temps moyen tâche intercalée : <strong>${esc(fmtMs(times.primaryAvgMs))}</strong>
    (médiane ${esc(fmtMs(times.primaryMedianMs))}) · condition simple :
    <strong>${esc(fmtMs(times.baselinePrimaryAvgMs))}</strong> · restitution :
    <strong>${esc(fmtMs(times.secondaryAvgMs))}</strong>${times.delayActualSec
      ? ` · délai réel présentation → restitution : ${escNum(Math.round(num(times.delayActualSec.avg)))} s en moyenne`
      : ''}.</p>

    <h3>Effet d’interférence (descriptif)</h3>
    ${interpretation.length
      ? interpretation.map((line) => `<p>${esc(line)}</p>`).join('')
      : '<p class="muted">Interférence non mesurable dans ces données : lecture descriptive uniquement.</p>'}
    ${caveats.length ? `<ul>${caveats.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}

    ${notes.length ? `<h3>Repères</h3><ul>${notes.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>` : ''}
    <div class="notice"><strong>Validation nécessaire :</strong>
    ${warnings.map((w) => esc(typeof w === 'string' ? w : (w && w.text) || '')).filter(Boolean).join('<br>')}</div>
  </section>`;
}

/* Page Double tâche : présentation des 5 types, lancement (branché
   par le coordinateur via ctx.startDualTask) et dernier rapport. */
export function viewDualTask(container, ctx = {}) {
  const history = Array.isArray(ctx.history) ? ctx.history : loadHistory();
  const latest = latestDualTaskEntry(history);
  const report = latest ? dualTaskReportFromEntry(latest) : null;
  let mode = ctx.mode;
  if (!mode) {
    try { mode = loadProfile().mode; } catch { mode = 'adult'; }
  }
  const child = mode === 'child';
  container.innerHTML = `
    <h1>Double tâche <span class="badge warn">Expérimental</span></h1>
    <p class="lead">Conserver une information pendant qu’on fait autre chose,
    puis la restituer : présentation, tâches intercalées, restitution —
    comme un rappel différé, mais avec une tâche principale mesurée et une
    condition simple de comparaison.</p>
    <div class="notice"><strong>À lire :</strong> ${esc(DUAL_TASK_WARNING)}</div>
    <section class="card">
      <h2>Les cinq types</h2>
      <ul>
        ${DUAL_TASK_TYPES.map((type) => `<li><strong>${esc(type.label)}</strong> —
          ${esc(type.description)}</li>`).join('')}
      </ul>
    </section>
    <section class="card">
      <h2>Lancer la batterie</h2>
      <p>${child
        ? 'Environ 25 exercices (charge faible).'
        : 'Environ 35 exercices (charge forte).'}
      Pour chaque bloc : d’abord la tâche principale seule (condition simple),
      puis une information à mémoriser, des exercices intercalés pendant
      lesquels il faut la conserver, et enfin sa restitution.
      <strong>Pas de retour en arrière</strong> : une fois l’information masquée,
      elle ne réapparaît pas. Installe-toi au calme, sans aide extérieure.</p>
      <p class="muted">Résultat rapporté séparément, hors domaines et hors
      indice global. Une interruption au milieu d’un bloc fausse le délai et
      l’interférence réels : termine si possible sans pause.</p>
      <button type="button" class="btn" id="btn-dual-task">Commencer la batterie Double tâche</button>
    </section>
    ${report
      ? dualTaskReportHTML(report, { date: latest && latest.date })
      : `<section class="card"><h2>Rapport double tâche</h2>
         <p class="muted">Aucun résultat pour le moment : lance la batterie
         pour alimenter ce rapport séparé.</p>
         <div class="notice"><strong>Validation nécessaire :</strong>
         ${esc(DUAL_TASK_VALIDATION_WARNING)}</div></section>`}`;
  const btn = container.querySelector('#btn-dual-task');
  if (btn && ctx.startDualTask) {
    btn.addEventListener('click', () => ctx.startDualTask());
  } else if (btn) {
    btn.disabled = true;
  }
}

/* Route rapport dédiée (optionnelle) : ctx.entry, ou ctx.id cherché
   dans l’historique, sinon dernier résultat double tâche. */
export function viewDualTaskReport(container, ctx = {}) {
  const history = Array.isArray(ctx.history) ? ctx.history : loadHistory();
  const entry = ctx.entry
    || (ctx.id ? history.find((e) => e && e.id === ctx.id) : null)
    || latestDualTaskEntry(history);
  const report = entry ? dualTaskReportFromEntry(entry) : null;
  container.innerHTML = `
    <h1>Double tâche <span class="badge warn">Expérimental</span></h1>
    ${report
      ? dualTaskReportHTML(report, {
        title: (entry && entry.title) || 'Rapport double tâche (expérimental)',
        date: entry && entry.date,
      })
      : dualTaskReportHTML(null)}
    <p style="margin-top:16px"><a class="btn secondary" href="#/double-tache">Retour à la page Double tâche</a></p>`;
}
