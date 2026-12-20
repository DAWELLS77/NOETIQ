// Étape 42 — Page « Rapport expert » (route proposée :
// #/rapport-expert/<idEvaluation>).
//
// Deux lectures de la même session, basculables sur place :
//   - Synthétique : résumé, commentaires descriptifs, graphique
//     comparatif des domaines, limites méthodologiques ;
//   - Détaillé : les 12 sections numérotées, leurs tableaux, le
//     graphique des domaines et les commentaires avec leur base.
// Tout le contenu vient de js/expert-report.js (module pur) :
// commentaires uniquement depuis les données observées, aucun QI,
// aucun percentile, aucun vocabulaire clinique. Échappement
// systématique et nombres coercés : l'entrée relue peut venir
// d'une sauvegarde importée.
import { esc, enhanceTables } from './ui.js';
import { loadHistory } from './storage.js';
import { formatDuration } from './timer.js';
import { buildExpertReport } from './expert-report.js';

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
const dur = (ms) => (ms === null || ms === undefined ? '—' : formatDuration(num(ms)));
const pct = (v) => (v === null || v === undefined ? '—' : `${num(v)} %`);

/* ---------- Graphique comparatif des domaines (SVG maison) ---------- */

// Barres horizontales : % de réussite par domaine, valeur et
// effectif affichés en texte (jamais la couleur seule).
function domainBarsSVG(rows) {
  const tested = (rows || []).filter((r) => num(r.total) > 0);
  if (!tested.length) {
    return '<p class="muted">Aucun résultat par domaine enregistré : ' +
      'pas de graphique plutôt qu’un graphique inventé.</p>';
  }
  const W = 680;
  const rowH = 34;
  const labelW = 210;
  const barMaxW = 330;
  const H = tested.length * rowH + 12;
  const ariaSummary = tested
    .map((r) => `${r.label} : ${num(r.percent)} %, ${num(r.correct)} sur ${num(r.total)}`)
    .join(' ; ');
  const bars = tested.map((r, i) => {
    const y = 6 + i * rowH;
    const percent = Math.max(0, Math.min(100, num(r.percent)));
    const w = Math.max(2, (percent / 100) * barMaxW);
    return `<text x="0" y="${y + 16}" font-size="12" fill="currentColor">${esc(String(r.label).slice(0, 32))}</text>
      <rect x="${labelW}" y="${y}" width="${barMaxW}" height="18" rx="3" fill="currentColor" fill-opacity=".12"></rect>
      <rect x="${labelW}" y="${y}" width="${w.toFixed(1)}" height="18" rx="3" fill="#2563eb">
        <title>${esc(r.label)} : ${percent} %, ${num(r.correct)}/${num(r.total)} réponses justes</title></rect>
      <text x="${labelW + barMaxW + 10}" y="${y + 16}" font-size="12" fill="currentColor">${percent} % · ${num(r.correct)}/${num(r.total)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="max-width:100%;height:auto;display:block" role="img"
    aria-label="Réussite par domaine : ${esc(ariaSummary)}">${bars}</svg>
    <p class="muted">Pourcentages de réussite par domaine dans cette session,
    avec les effectifs : un pourcentage sur peu de questions bouge vite.</p>`;
}

/* ---------- Blocs de rendu ---------- */

function rowsTableHTML(rows) {
  if (!rows || !rows.length) return '';
  return `<div class="table-wrap"><table>
    <thead><tr><th></th><th>Bonnes</th><th>Total</th><th>Réussite</th><th>Temps moyen</th></tr></thead>
    <tbody>${rows.map((r) => `<tr>
      <td><strong>${esc(r.label)}</strong></td>
      <td>${num(r.correct)}</td>
      <td>${num(r.total)}</td>
      <td>${num(r.total) > 0 ? pct(r.percent) : 'non testé'}</td>
      <td>${esc(dur(r.avgMs))}</td>
    </tr>`).join('')}</tbody></table></div>`;
}

function linesHTML(lines) {
  return (lines || []).map((line) => `<p>${esc(line)}</p>`).join('');
}

function commentsHTML(comments) {
  if (!comments || !comments.length) {
    return '<p class="muted">Aucun commentaire descriptif ne peut être ' +
      'fondé sur les données enregistrées de cette session.</p>';
  }
  return `<ul>${comments.map((c) => `<li>
    <p>${esc(c.text)}</p>
    <p class="muted">Base : ${esc(c.basedOn)}</p>
  </li>`).join('')}</ul>`;
}

function summaryCardsHTML(summary) {
  return `<div class="grid grid-4">
    <div class="card"><div class="stat-num">${summary.correct === null || summary.total === null
      ? '—' : `${num(summary.correct)}/${num(summary.total)}`}</div>
      <p class="muted">Bonnes réponses</p></div>
    <div class="card"><div class="stat-num">${esc(pct(summary.percent))}</div>
      <p class="muted">Réussite dans cette session</p></div>
    <div class="card"><div class="stat-num">${summary.experimentalIndex === null
      ? '—' : num(summary.experimentalIndex)}</div>
      <p class="muted">Indice de performance <strong>expérimental</strong>
      (0-100). Ce n’est <strong>pas un QI</strong>.</p></div>
    <div class="card"><div class="stat-num">${esc(dur(summary.durationMs))}</div>
      <p class="muted">Durée totale de la passation</p></div>
  </div>`;
}

export function viewExpertReport(container, { id = null } = {}) {
  const history = loadHistory();
  const entry = id ? history.find((e) => e.id === id) : null;
  if (!entry) {
    container.innerHTML = `<h1>Rapport expert</h1>
      <div class="card"><p>Évaluation introuvable (peut-être supprimée,
      ou lien incomplet). Le rapport expert se construit depuis une
      évaluation enregistrée dans l’historique.</p>
      <p style="display:flex;flex-wrap:wrap;gap:10px">
        <a class="btn" href="#/resultats">Voir les résultats</a>
        <a class="btn secondary" href="#/tests">Voir les tests</a>
      </p></div>`;
    return;
  }

  const report = buildExpertReport(entry);
  const { summary, sections, comments } = report;
  const domainSection = sections.find((s) => s.id === 'domaines');
  const domainRows = domainSection && domainSection.rows ? domainSection.rows : [];
  const limitsSection = sections.find((s) => s.id === 'limites');
  let mode = 'detaille'; // 'detaille' | 'synthetique'

  const date = new Date(entry.date);
  const dateLabel = Number.isFinite(date.getTime())
    ? date.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
    : 'date non enregistrée';

  /* Vue synthétique (correction QA) : sections renumérotées 1 à 3
     dans CETTE vue — jamais les numéros d'origine de la vue
     détaillée (qui donnaient des trous du type 4., 12.). Les
     commentaires forment une section à part entière, en premier. */
  function syntheticHTML() {
    return `
    ${summaryCardsHTML(summary)}
    <section class="card" style="margin-top:16px">
      <h2>1. Commentaires descriptifs</h2>
      <p class="muted">Chaque commentaire est fondé uniquement sur les
      données observées pendant cette session, avec sa base chiffrée.</p>
      ${commentsHTML(comments)}
    </section>
    <section class="card" style="margin-top:16px">
      <h2>2. Résultats par domaine</h2>
      ${domainBarsSVG(domainRows)}
      ${rowsTableHTML(domainRows)}
    </section>
    <section class="card" style="margin-top:16px">
      <h2>3. Limites méthodologiques</h2>
      ${limitsSection ? linesHTML(limitsSection.lines) : ''}
    </section>`;
  }

  function detailedHTML() {
    // Commentaires intégrés au fil du rapport, juste avant les
    // Limites (section 12) qu'ils annoncent — pas relégués après.
    const commentsSection = `
    <section class="card" style="margin-top:16px">
      <h2>Commentaires descriptifs et leur base</h2>
      <p class="muted">Commentaires produits uniquement depuis les
      données observées de cette session, selon des seuils explicites
      (voir Limites méthodologiques, section suivante).</p>
      ${commentsHTML(comments)}
    </section>`;
    const sectionsHTML = sections.map((section, i) => `
    ${section.id === 'limites' ? commentsSection : ''}
    <section class="card" style="margin-top:16px">
      <h2>${i + 1}. ${esc(section.title)}</h2>
      ${linesHTML(section.lines)}
      ${section.id === 'domaines' ? domainBarsSVG(domainRows) : ''}
      ${rowsTableHTML(section.rows)}
    </section>`).join('');
    return `
    ${summaryCardsHTML(summary)}
    ${sectionsHTML}
    ${sections.some((s) => s.id === 'limites') ? '' : commentsSection}`;
  }

  function render() {
    container.innerHTML = `
    <h1>Rapport expert — ${esc(entry.title)}</h1>
    <p class="muted">Session du ${esc(dateLabel)} ·
    mode ${entry.mode === 'child' ? 'Enfant' : 'Adulte'}.
    Rapport descriptif d’entraînement : exercices originaux, aucune
    norme, ce n’est pas une administration officielle WAIS ou WISC.</p>
    <p style="display:flex;flex-wrap:wrap;gap:10px" role="group"
      aria-label="Choisir le niveau de détail du rapport">
      <button type="button" class="btn small${mode === 'detaille' ? '' : ' secondary'}"
        id="expert-mode-detaille" aria-pressed="${mode === 'detaille'}">Détaillé</button>
      <button type="button" class="btn small${mode === 'synthetique' ? '' : ' secondary'}"
        id="expert-mode-synthetique" aria-pressed="${mode === 'synthetique'}">Synthétique</button>
      <a class="btn small secondary" href="#/rapport/${esc(entry.id)}">Retour au rapport</a>
      <a class="btn small secondary" href="#/resultats">Résultats</a>
    </p>
    ${mode === 'detaille' ? detailedHTML() : syntheticHTML()}
    <p style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px">
      <a class="btn secondary" href="#/rapport/${esc(entry.id)}">← Retour au rapport de la session</a>
      <a class="btn secondary" href="#/resultats">Tous les résultats</a>
    </p>`;

    enhanceTables(container);
    const detailedButton = container.querySelector('#expert-mode-detaille');
    const syntheticButton = container.querySelector('#expert-mode-synthetique');
    if (detailedButton) {
      detailedButton.addEventListener('click', () => {
        if (mode !== 'detaille') { mode = 'detaille'; render(); }
      });
    }
    if (syntheticButton) {
      syntheticButton.addEventListener('click', () => {
        if (mode !== 'synthetique') { mode = 'synthetique'; render(); }
      });
    }
  }

  render();
  return { sections: sections.length, comments: comments.length };
}
