// Étapes 38-40 — Page « Analyse comportementale » (route proposée :
// #/comportement et #/comportement/<idEvaluation>) + section rapport.
//
// Garde-fous affichés et respectés : observables uniquement, jamais de
// pensées/stratégies internes, rapide ≠ mauvais, aucun diagnostic,
// variations de fatigue descriptives. Graphiques SVG maison, esc()
// partout, nombres coercés (données relues/importées non fiables).
import { esc } from './ui.js';
import { loadHistory } from './storage.js';
import { formatDuration } from './timer.js';
import { behaviorIndicators, BEHAVIOR_DISCLAIMER } from './behavior.js';
import { analyzeFatigue, FATIGUE_DISCLAIMER } from './fatigue.js';
import {
  JOURNAL_EVENT_TYPES, SESSION_STATUS_LABELS,
} from './session-conditions.js';

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const dur = (ms) => (ms === null || ms === undefined ? '—' : formatDuration(num(ms)));
const pct = (fraction) => (fraction === null || fraction === undefined
  ? '—' : `${Math.round(num(fraction) * 100)} %`);

function entryDate(entry) {
  const d = new Date(entry.date);
  return Number.isFinite(d.getTime())
    ? d.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
    : 'date inconnue';
}

/* ---------- Graphiques SVG maison ---------- */

// Barres verticales : temps par question, ✓/✗ en plus de la couleur.
function timeBarsSVG(items) {
  const rows = items.slice(0, 100);
  if (!rows.length) return '<p class="muted">Aucun détail par question.</p>';
  const W = 680; const H = 230; const base = 190; const top = 20;
  const max = Math.max(1000, ...rows.map((r) => num(r.totalMs)));
  const slot = (W - 50) / rows.length;
  const barW = Math.max(2, Math.min(26, slot - 3));
  const bars = rows.map((r, i) => {
    const h = Math.max(2, (num(r.totalMs) / max) * (base - top));
    const x = 40 + i * slot + (slot - barW) / 2;
    const color = r.answered ? (r.correct ? '#1d7a4f' : '#b45309') : '#94a3b8';
    const mark = r.answered ? (r.correct ? '✓' : '✗') : '∅';
    return `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${barW.toFixed(1)}"
      height="${h.toFixed(1)}" rx="2" fill="${color}">
      <title>Question ${i + 1} : ${esc(dur(r.totalMs))}${r.answered ? (r.correct ? ', correcte' : ', incorrecte') : ', sans réponse'}</title></rect>
      ${rows.length <= 50 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${base + 16}" text-anchor="middle" font-size="10" fill="currentColor">${mark}</text>
      <text x="${(x + barW / 2).toFixed(1)}" y="${base + 30}" text-anchor="middle" font-size="9" fill="currentColor">${i + 1}</text>` : ''}`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;display:block" role="img"
    aria-label="Temps total par question, dans l’ordre de présentation">
    <line x1="40" y1="${base}" x2="${W - 10}" y2="${base}" stroke="currentColor" stroke-opacity=".35"/>
    <text x="40" y="14" font-size="11" fill="currentColor">max ${esc(dur(max))}</text>
    ${bars}</svg>
    <p class="muted">■ vert ✓ correcte · ■ orange ✗ incorrecte · ■ gris ∅ sans réponse.
    La hauteur est le temps passé sur la question, pas une note.</p>`;
}

// Barres horizontales : temps moyen total par catégorie.
function categoryBarsSVG(byCategory) {
  const rows = Object.entries(byCategory || {})
    .map(([name, b]) => ({ name, ...b }))
    .sort((a, b) => num(b.meanTotalMs) - num(a.meanTotalMs))
    .slice(0, 15);
  if (!rows.length) return '<p class="muted">Aucune catégorie enregistrée.</p>';
  const W = 680; const rowH = 30; const H = rows.length * rowH + 10;
  const max = Math.max(1000, ...rows.map((r) => num(r.meanTotalMs)));
  const bars = rows.map((r, i) => {
    const y = 8 + i * rowH;
    const w = Math.max(2, (num(r.meanTotalMs) / max) * 300);
    return `<text x="0" y="${y + 15}" font-size="12" fill="currentColor">${esc(String(r.name).slice(0, 34))}</text>
      <rect x="250" y="${y}" width="${w.toFixed(1)}" height="18" rx="3" fill="#2563eb">
      <title>${esc(r.name)} : ${esc(dur(r.meanTotalMs))} en moyenne, ${num(r.correct)}/${num(r.count)} correctes</title></rect>
      <text x="${(258 + w).toFixed(1)}" y="${y + 15}" font-size="12" fill="currentColor">${esc(dur(r.meanTotalMs))} · ${num(r.correct)}/${num(r.count)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;display:block" role="img"
    aria-label="Temps moyen par catégorie">${bars}</svg>`;
}

// Nuage rapidité–exactitude : x = temps avant 1re réponse, deux rangées.
function speedAccuracySVG(items) {
  const rows = items.filter((r) => r.answered && r.firstResponseMs !== null &&
    r.firstResponseMs !== undefined).slice(0, 100);
  if (rows.length < 4) return '<p class="muted">Pas assez de réponses chronométrées pour ce graphique.</p>';
  const W = 680; const H = 190;
  const max = Math.max(1000, ...rows.map((r) => num(r.firstResponseMs)));
  const x = (ms) => 50 + (num(ms) / max) * (W - 80);
  const points = rows.map((r, i) => {
    const cy = r.correct ? 55 + (i % 3) * 14 : 125 + (i % 3) * 14;
    return `<circle cx="${x(r.firstResponseMs).toFixed(1)}" cy="${cy}" r="6"
      fill="${r.correct ? '#1d7a4f' : '#b45309'}" fill-opacity=".75">
      <title>Question ${num(r.index) + 1} : première réponse en ${esc(dur(r.firstResponseMs))}, ${r.correct ? 'correcte' : 'incorrecte'}</title></circle>
      <text x="${x(r.firstResponseMs).toFixed(1)}" y="${cy + 4}" text-anchor="middle" font-size="9" fill="#fff">${r.correct ? '✓' : '✗'}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;display:block" role="img"
    aria-label="Temps avant première réponse, réponses correctes en haut, incorrectes en bas">
    <text x="0" y="62" font-size="12" fill="currentColor">✓ correctes</text>
    <text x="0" y="132" font-size="12" fill="currentColor">✗ incorrectes</text>
    <line x1="50" y1="165" x2="${W - 30}" y2="165" stroke="currentColor" stroke-opacity=".35"/>
    <text x="50" y="182" font-size="11" fill="currentColor">0</text>
    <text x="${W - 30}" y="182" text-anchor="end" font-size="11" fill="currentColor">${esc(dur(max))}</text>
    ${points}</svg>
    <p class="muted">Chaque point est une question. Des points ✓ à gauche montrent
    des réponses rapides <strong>et</strong> justes : aller vite n’est pas un défaut.</p>`;
}

// Précision par tiers (brute et pondérée difficulté) + temps moyen.
function segmentsSVG(segments) {
  if (!segments.length) return '';
  const W = 680; const H = 240; const base = 195; const top = 25;
  const slot = (W - 80) / segments.length;
  const bars = segments.map((s, i) => {
    const cx = 60 + i * slot + slot / 2;
    const hRaw = ((s.percent ?? 0) / 100) * (base - top);
    const hWeighted = s.weightedPercent === null ? null
      : (s.weightedPercent / 100) * (base - top);
    return `<rect x="${cx - 52}" y="${base - hRaw}" width="46" height="${Math.max(2, hRaw)}" rx="3" fill="#2563eb">
        <title>${esc(s.label)} : ${num(s.percent)} % brut</title></rect>
      ${hWeighted !== null ? `<rect x="${cx + 6}" y="${base - hWeighted}" width="46" height="${Math.max(2, hWeighted)}" rx="3" fill="#7c3aed">
        <title>${esc(s.label)} : ${num(s.weightedPercent)} % pondéré par difficulté</title></rect>` : ''}
      <text x="${cx - 29}" y="${base - hRaw - 6}" text-anchor="middle" font-size="12" fill="currentColor">${num(s.percent)} %</text>
      ${s.weightedPercent !== null ? `<text x="${cx + 29}" y="${base - hWeighted - 6}" text-anchor="middle" font-size="12" fill="currentColor">${num(s.weightedPercent)} %</text>` : ''}
      <text x="${cx}" y="${base + 18}" text-anchor="middle" font-size="12" fill="currentColor">${esc(s.label)}</text>
      <text x="${cx}" y="${base + 36}" text-anchor="middle" font-size="11" fill="currentColor">temps moyen ${esc(dur(s.meanMs))}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;display:block" role="img"
    aria-label="Précision par tiers de la passation, brute et pondérée par difficulté">
    <line x1="50" y1="${base}" x2="${W - 20}" y2="${base}" stroke="currentColor" stroke-opacity=".35"/>
    ${bars}</svg>
    <p class="muted">■ bleu : précision brute · ■ violet : précision pondérée par la
    difficulté déclarée des questions du tiers.</p>`;
}

/* ---------- Journal de session ---------- */

export function journalTableHTML(entry) {
  const conditions = entry.sessionConditions;
  const journal = conditions && conditions.journal;
  if (!journal || journal.recorded !== true) {
    return '<p class="muted">Journal de session <strong>non enregistré</strong> ' +
      '(évaluation antérieure à l’enregistrement des conditions, ou ' +
      'enregistrement désactivé dans les Paramètres).</p>';
  }
  if (!journal.events || !journal.events.length) {
    return '<p class="muted">Aucun événement technique pendant cette passation.</p>';
  }
  const rows = journal.events.map((e) => {
    const meta = JOURNAL_EVENT_TYPES[e.type] || { label: e.type, impact: '' };
    const when = new Date(e.at);
    return `<tr>
      <td>${esc(Number.isFinite(when.getTime())
        ? when.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' })
        : '—')}</td>
      <td><strong>${esc(meta.label)}</strong><br><span class="muted">${esc(meta.impact)}</span></td>
      <td>${e.durationMs === null || e.durationMs === undefined ? 'non mesurable' : esc(dur(e.durationMs))}</td>
    </tr>`;
  }).join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th>Date et heure</th><th>Événement et impact potentiel</th><th>Durée</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    ${journal.droppedEvents ? `<p class="muted">Journal tronqué : ${num(journal.droppedEvents)} événement(s) plus ancien(s) écarté(s) (plafond de stockage).</p>` : ''}`;
}

function conditionsStatusHTML(entry) {
  const assessment = entry.sessionConditions && entry.sessionConditions.assessment;
  if (!assessment) {
    return `<p><span class="badge warn">${esc(SESSION_STATUS_LABELS['non-enregistre'])}</span></p>
      <p class="muted">Les conditions de cette passation sont inconnues (pas supposées bonnes).</p>`;
  }
  const badge = assessment.status === 'normale' ? 'ok'
    : assessment.status === 'techniquement-invalide' ? 'bad' : 'warn';
  return `<p><span class="badge ${badge}">${esc(assessment.label || SESSION_STATUS_LABELS[assessment.status] || assessment.status)}</span></p>
    ${(assessment.reasons || []).map((r) => `<p class="muted">${esc(r)}</p>`).join('')}
    <p class="muted">Ce statut qualifie la <strong>session</strong>, pas la personne,
    et ne disqualifie rien automatiquement : le score reste affiché avec ce contexte.</p>`;
}

/* ---------- Section compacte pour le rapport (results.js) ---------- */

export function behaviorReportSectionHTML(entry) {
  const behavior = entry.behavior;
  const recorded = behavior && behavior.recorded === true;
  const indicators = recorded ? behaviorIndicators(behavior) : null;
  return `<div class="card" style="margin-top:16px">
    <h3>Conditions de passation et comportement observable</h3>
    ${conditionsStatusHTML(entry)}
    ${recorded ? `<p>Temps médian avant première réponse :
      <strong>${esc(dur(behavior.medianFirstResponseMs))}</strong> ·
      changements de réponse : <strong>${num(behavior.totalChanges)}</strong>
      sur ${num(behavior.changedQuestions)} question(s) ·
      questions sans réponse : <strong>${num(behavior.ignoredCount)}</strong> ·
      réponses très rapides : <strong>${num(behavior.tooFastCount)}</strong>
      (seuil ${esc(dur(behavior.tooFastThresholdMs))}, ${esc(dur(behavior.tooFastSpeedMs))} en vitesse) ·
      retours en arrière : <strong>${num(behavior.backNavigations)}</strong> ·
      interruptions techniques : <strong>${num(behavior.interruptions)}</strong>.</p>
      ${indicators ? `<p class="muted">Stabilité : ${esc(pct(indicators.stability.unchangedShare))}
        des réponses sans changement · tendance des temps :
        ${esc({ 'plus-rapide-en-fin': 'plus rapide en fin de passation',
          'plus-lent-en-fin': 'plus lent en fin de passation',
          stable: 'stable', insuffisant: 'effectif insuffisant' }[indicators.trend.direction] || indicators.trend.direction)}.
        Observables uniquement : aucune pensée ni stratégie interne n’est déduite,
        et répondre vite n’est pas un défaut.</p>` : ''}`
      : '<p class="muted">Comportement observable <strong>non enregistré</strong> pour cette évaluation.</p>'}
    <h4>Journal technique de session</h4>
    ${journalTableHTML(entry)}
    <p><a class="btn secondary" href="#/comportement/${esc(entry.id)}">Analyse comportementale et variations détaillées</a></p>
  </div>`;
}

/* ---------- Page complète ---------- */

export function viewBehavior(container, { id = null } = {}) {
  const history = loadHistory().filter((e) => e.kind !== 'training');
  if (!history.length) {
    container.innerHTML = `<h1>Analyse comportementale</h1>
      <div class="card"><p>Aucune évaluation enregistrée pour l’instant.
      Termine un test : les temps de réponse, changements et conditions
      techniques de la passation apparaîtront ici.</p>
      <p><a class="btn" href="#/tests">Voir les tests</a></p></div>`;
    return;
  }
  const entry = history.find((e) => e.id === id) || history[0];
  const behavior = entry.behavior;
  const recorded = behavior && behavior.recorded === true;
  const indicators = recorded ? behaviorIndicators(behavior) : null;
  const fatigue = analyzeFatigue(entry);

  const options = history.map((e) =>
    `<option value="${esc(e.id)}" ${e.id === entry.id ? 'selected' : ''}>${esc(e.title)} — ${esc(entryDate(e))} (${num(e.percent)} %)</option>`).join('');

  const trendLabel = indicators ? {
    'plus-rapide-en-fin': 'Temps en baisse en fin de passation',
    'plus-lent-en-fin': 'Temps en hausse en fin de passation',
    stable: 'Temps à peu près stables',
    insuffisant: 'Effectif insuffisant',
  }[indicators.trend.direction] : '';

  container.innerHTML = `
  <h1>Analyse comportementale</h1>
  <p class="lead">Ce qui s’est <strong>observé</strong> pendant la passation :
  temps, changements de réponse, retours en arrière, conditions techniques
  et variations au fil de l’évaluation.</p>
  <div class="notice">${esc(BEHAVIOR_DISCLAIMER)}</div>

  <section class="card" style="margin-top:16px">
    <label class="field"><span>Évaluation analysée</span>
      <select id="behavior-entry">${options}</select></label>
    <p class="muted">${esc(entry.title)} · ${esc(entryDate(entry))} ·
    ${num(entry.correct)}/${num(entry.total)} correctes (${num(entry.percent)} %) ·
    durée totale ${esc(dur(entry.durationMs))} ·
    <a href="#/rapport/${esc(entry.id)}">voir le rapport complet</a></p>
  </section>

  <section class="card" style="margin-top:16px">
    <h2>Conditions de passation</h2>
    ${conditionsStatusHTML(entry)}
    ${journalTableHTML(entry)}
    <p class="muted">Journal technique minimal, stocké sur cet appareil :
    aucun contenu d’autres onglets, aucune caméra, aucun micro, aucune
    biométrie. Le navigateur ne dit pas pourquoi un onglet est masqué.</p>
  </section>

  ${recorded && indicators ? `
  <section class="card" style="margin-top:16px">
    <h2>Indicateurs observables</h2>
    <div class="grid grid-4">
      <div class="card"><div class="stat-num">${esc(dur(indicators.decisionSpeed.medianFirstResponseMs))}</div>
        <p class="muted">Temps médian avant première réponse (rapidité de décision observable, n=${num(indicators.decisionSpeed.n)})</p></div>
      <div class="card"><div class="stat-num">${esc(pct(indicators.stability.unchangedShare))}</div>
        <p class="muted">Réponses sans changement (stabilité observable, ${num(indicators.stability.totalChanges)} changement(s) au total)</p></div>
      <div class="card"><div class="stat-num">${indicators.regularity.coefficientOfVariation === null ? '—' : esc(String(indicators.regularity.coefficientOfVariation).replace('.', ','))}</div>
        <p class="muted">Régularité des temps (coefficient de variation : 0 = temps identiques, élevé = temps très variables selon les questions)</p></div>
      <div class="card"><div class="stat-num">${num(behavior.tooFastCount)}</div>
        <p class="muted">Réponses très rapides (première réponse &lt; ${esc(dur(behavior.tooFastThresholdMs))},
        &lt; ${esc(dur(behavior.tooFastSpeedMs))} en vitesse). Rapide ne veut pas dire mauvais :
        voir le graphique rapidité–exactitude.</p></div>
    </div>
    <p>Questions sans réponse : <strong>${num(behavior.ignoredCount)}</strong> ·
    départs sans réponse : <strong>${num(behavior.skippedEvents)}</strong> ·
    retours en arrière : <strong>${num(behavior.backNavigations)}</strong> ·
    tentatives de réponse : <strong>${num(behavior.totalAttempts)}</strong> ·
    interruptions techniques : <strong>${num(behavior.interruptions)}</strong> ·
    temps total sur les questions : <strong>${esc(dur(behavior.totalAnswerMs))}</strong>.</p>
    <p class="muted">Tendance des temps : <strong>${esc(trendLabel)}</strong>
    (moyenne 1re moitié ${esc(dur(indicators.trend.firstHalfMeanMs))},
    2e moitié ${esc(dur(indicators.trend.secondHalfMeanMs))}).
    Les questions deviennent en général plus difficiles en cours de
    passation : un ralentissement peut simplement le refléter.</p>
    <h3>Temps par question</h3>
    ${timeBarsSVG(behavior.items || [])}
    ${behavior.itemsTruncated ? '<p class="muted">Détail tronqué aux 100 premières questions (plafond de stockage) ; les agrégats restent complets.</p>' : ''}
    <h3>Temps moyen par catégorie</h3>
    ${categoryBarsSVG(behavior.byCategory)}
    <h3>Relation rapidité–exactitude</h3>
    ${speedAccuracySVG(behavior.items || [])}
    <p class="muted">Partage à la médiane (${esc(dur(indicators.speedAccuracy.medianSplitMs))}) :
    réponses les plus rapides ${esc(pct(indicators.speedAccuracy.fastAccuracy))} de réussite
    (n=${num(indicators.speedAccuracy.fastCount)}), les plus lentes
    ${esc(pct(indicators.speedAccuracy.slowAccuracy))} (n=${num(indicators.speedAccuracy.slowCount)}).
    Lecture prudente : les questions faciles se répondent vite et juste,
    les difficiles lentement — la difficulté explique une grande part de
    cette relation, pas un « style » de la personne.</p>
  </section>` : `
  <section class="card" style="margin-top:16px">
    <h2>Indicateurs observables</h2>
    <p>Comportement observable <strong>non enregistré</strong> pour cette
    évaluation (antérieure à l’enregistrement, ou enregistrement désactivé
    dans les Paramètres). Rien n’est reconstruit après coup.</p>
  </section>`}

  <section class="card" style="margin-top:16px">
    <h2>Variations au fil de l’évaluation (fatigue / effort)</h2>
    <div class="notice">${esc(FATIGUE_DISCLAIMER)}</div>
    ${fatigue.sufficient ? `
    ${segmentsSVG(fatigue.segments)}
    <div class="table-wrap"><table>
      <thead><tr><th>Segment</th><th>Questions</th><th>Précision</th>
      <th>Précision pondérée difficulté</th><th>Temps moyen</th>
      <th>Temps normalisé</th><th>Interruptions</th></tr></thead>
      <tbody>${fatigue.segments.map((s) => `<tr>
        <td><strong>${esc(s.label)}</strong></td>
        <td>${num(s.correct)}/${num(s.count)}</td>
        <td>${s.percent === null ? '—' : `${num(s.percent)} %`}</td>
        <td>${s.weightedPercent === null ? 'non normalisable' : `${num(s.weightedPercent)} %`}</td>
        <td>${esc(dur(s.meanMs))}</td>
        <td>${s.normalizedMeanMs === null ? '—' : esc(dur(s.normalizedMeanMs))}</td>
        <td>${s.interruptions === null ? 'non enregistré' : num(s.interruptions)}</td>
      </tr>`).join('')}</tbody></table></div>
    ${fatigue.startVsEnd ? `<p><strong>${esc(fatigue.startVsEnd.variation.label)} :</strong>
      ${fatigue.startVsEnd.variation.points >= 0 ? '+' : ''}${num(fatigue.startVsEnd.variation.points)} points
      (${esc(fatigue.startVsEnd.variation.basis)}) entre le premier et le dernier tiers ;
      temps moyen ×${fatigue.startVsEnd.timeRatio === null ? '—' : esc(String(fatigue.startVsEnd.timeRatio).replace('.', ','))}
      ${fatigue.startVsEnd.normalizedTimeRatio !== null
        ? `(×${esc(String(fatigue.startVsEnd.normalizedTimeRatio).replace('.', ','))} après normalisation par difficulté)` : ''}.
      C’est une observation sur cette passation, pas un état de la personne.</p>` : ''}
    <p class="muted">Régularité des temps sur l’ensemble : coefficient de
    variation ${fatigue.regularity.coefficientOfVariation === null ? '—'
      : esc(String(fatigue.regularity.coefficientOfVariation).replace('.', ','))}
    (n=${num(fatigue.regularity.n)}). Durée totale ${esc(dur(fatigue.duration.durationMs))},
    ${fatigue.duration.questionsPer10Min === null ? '—'
      : esc(String(fatigue.duration.questionsPer10Min).replace('.', ','))} question(s) par 10 minutes.
    Interruptions journalisées : ${fatigue.interruptions.interruptionCount === null
      ? 'non enregistré' : num(fatigue.interruptions.interruptionCount)}
    ${fatigue.interruptions.pauseMs ? `· pauses volontaires ${esc(dur(fatigue.interruptions.pauseMs))}` : ''}.</p>`
    : `<p>Pas assez de questions (${num(fatigue.questionCount)}) pour découper
      la passation en tiers de façon lisible (minimum 6). Aucune variation
      n’est calculée plutôt qu’un chiffre fragile.</p>`}
    ${fatigue.warnings.map((w) => `<p class="muted">⚠ ${esc(w)}</p>`).join('')}
    <p class="muted">Pauses : un temps de repos entre domaines est
    configurable dans les <a href="#/parametres">Paramètres</a> (minuteur
    facultatif pendant les transitions, chronomètre arrêté).</p>
  </section>`;

  const select = container.querySelector('#behavior-entry');
  if (select) {
    select.addEventListener('change', () => {
      if (location.hash.startsWith('#/comportement')) {
        location.hash = `#/comportement/${select.value}`;
      } else {
        viewBehavior(container, { id: select.value });
      }
    });
  }
}
