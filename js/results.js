// Rapports, graphique radar des 6 domaines, tableau de bord et comparaisons (étapes 7-8).
import { esc, figureSVG, tabsHTML } from './ui.js';
import { DOMAINS } from './scoring.js';
import { formatDuration } from './timer.js';
import { familyById } from './config.js';
import { calibrationStatus, describeNormStatus } from './psychometrics.js';
import { accessibilitySummary, accessibilityDifferences } from './settings.js';
import { behaviorReportSectionHTML } from './views-behavior.js';
import { scoreReport } from './scoring-engine.js';

// Nombres affichés : toujours coercés (une entrée d'historique
// importée/corrompue ne doit jamais injecter de HTML via un champ
// numérique interpolé sans échappement).
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

export function radarSVG(profile, secondProfile = null, size = 320) {
  const cx = 200;
  const cy = 195;
  const R = 105;
  const point = (i, value) => {
    const angle = (-90 + i * 60) * (Math.PI / 180);
    const r = (Math.max(0, Math.min(100, value)) / 100) * R;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };
  let grid = '';
  for (const level of [25, 50, 75, 100]) {
    const pts = DOMAINS.map((_, i) => point(i, level).join(',')).join(' ');
    grid += `<polygon points="${pts}" fill="none" stroke="var(--line)" stroke-width="1.5"/>`;
  }
  let axes = '';
  let labels = '';
  DOMAINS.forEach((d, i) => {
    const [x, y] = point(i, 100);
    axes += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="var(--line)" stroke-width="1.5"/>`;
    // Étiquettes à 118 % du rayon, police 12, nom sur 2 lignes et
    // valeur sur une 3e : tout tient dans le viewBox 400 de large
    // (à droite x≈302 + ~80 de texte < 400 ; à gauche x≈98 − 80 > 0).
    const [lx, ly] = point(i, 118);
    const anchor = Math.abs(lx - cx) < 20 ? 'middle' : lx > cx ? 'start' : 'end';
    const entry = (profile || []).find((p) => p.id === d.id);
    const value = entry && entry.total > 0 ? `${entry.percent} %` : 'non testé';
    const words = d.name.split(' ');
    const mid = Math.ceil(words.length / 2);
    labels += `<text x="${lx}" y="${ly - 12}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="var(--ink)">${esc(words.slice(0, mid).join(' '))}</text>`;
    labels += `<text x="${lx}" y="${ly + 2}" text-anchor="${anchor}" font-size="12" font-weight="700" fill="var(--ink)">${esc(words.slice(mid).join(' '))}</text>`;
    labels += `<text x="${lx}" y="${ly + 17}" text-anchor="${anchor}" font-size="12" fill="var(--muted)">${esc(value)}</text>`;
  });
  const polygon = (prof, fill, stroke) => {
    const pts = DOMAINS.map((d, i) => {
      const entry = (prof || []).find((p) => p.id === d.id);
      const v = entry && entry.total > 0 ? entry.percent : 0;
      return point(i, v).join(',');
    }).join(' ');
    return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round"/>`;
  };
  return `<svg viewBox="0 0 400 390" width="${size}" style="max-width:100%;height:auto;display:block;margin:auto" role="img" aria-label="Graphique radar du profil cognitif en 6 domaines">
    ${grid}${axes}
    ${secondProfile ? polygon(secondProfile, 'rgba(180,83,9,.18)', '#b45309') : ''}
    ${polygon(profile, 'rgba(37,99,235,.25)', '#2563eb')}
    ${labels}
  </svg>`;
}

function indicatorRows(indicators, labelFn) {
  const entries = Object.entries(indicators || {});
  if (!entries.length) return '<p class="muted">Aucune donnée.</p>';
  return `<div class="table-wrap"><table><thead><tr><th></th><th>Bonnes</th><th>Mauvaises</th><th>Réussite</th><th>Temps moyen</th></tr></thead>
  <tbody>${entries.map(([key, b]) => `<tr>
    <td><strong>${esc(labelFn(key))}</strong></td>
    <td>${num(b.correct)}/${num(b.total)}</td><td>${num(b.wrong)}</td>
    <td>${num(b.percent)} %</td><td>${b.avgMs !== null && b.avgMs !== undefined ? formatDuration(b.avgMs) : '—'}</td>
  </tr>`).join('')}</tbody></table></div>`;
}

export function reportHTML(entry, { previous = null, showReview = true } = {}) {
  const date = new Date(entry.date);
  const strengths = (entry.strengths || []).map((d) => d.name);
  const toWork = (entry.toWork || []).map((d) => d.name);
  let comparison = '';
  if (previous) {
    const diff = num(entry.percent) - num(previous.percent);
    const a11y = accessibilityDifferences(previous.accessibility, entry.accessibility);
    const a11yNote = !a11y.known
      ? '<p class="muted">⚠ Réglages d’accessibilité inconnus pour une des deux sessions (ancienne entrée) : comparabilité incertaine.</p>'
      : a11y.differences.length
        ? `<p class="muted">⚠ Réglages d’accessibilité différents entre les deux sessions (${esc(a11y.differences.join(', '))}) : les conditions de passation n’étaient pas identiques.</p>`
        : '';
    comparison = `<div class="card">
      <h3>Comparaison avec l’évaluation précédente</h3>
      <p>Précédente : <strong>${esc(previous.title)}</strong> du ${esc(new Date(previous.date).toLocaleDateString('fr-FR'))}
      — ${num(previous.percent)} % de réussite. Celle-ci : ${num(entry.percent)} %
      (${diff >= 0 ? '+' : ''}${diff} points).</p>
      ${a11yNote}
      <p class="muted">Attention : une évolution de score ne signifie pas une évolution certaine de l’intelligence.
      Les effets d’apprentissage (familiarité avec les exercices), la fatigue et le contexte du jour influencent les résultats.</p>
    </div>`;
  }
  const reviewItem = (d, i) => `<div class="review-item ${d.correct ? 'correct' : 'wrong'}">
      <p><span class="badge ${d.correct ? 'ok' : 'bad'}">${d.correct ? '✓ Correct' : '✗ Incorrect'}</span>
      <span class="badge">${esc(d.level)}</span> <span class="badge">${esc(d.category)}</span>
      ${typeof d.responseMs === 'number' ? `<span class="muted">· ${formatDuration(d.responseMs)}</span>` : ''}</p>
      <p><strong>${i + 1}. ${esc(d.prompt)}</strong></p>
      ${d.figure ? `<div class="stimulus">${figureSVG(d.figure, 200)}</div>` : ''}
      <p>Ta réponse : <strong>${esc(d.given)}</strong><br>
      Bonne réponse : <strong>${esc(d.expected)}</strong></p>
      <p class="muted">${esc(d.explanation)}</p>
    </div>`;
  const details = showReview && Array.isArray(entry.details) ? entry.details : null;
  const reviewOk = details
    ? details.map((d, i) => (d.correct ? reviewItem(d, i) : '')).join('') : '';
  const reviewKo = details
    ? details.map((d, i) => (d.correct ? '' : reviewItem(d, i))).join('') : '';
  const okCount = details ? details.filter((d) => d.correct).length : 0;
  const koCount = details ? details.length - okCount : 0;

  return `
  <article class="report">
    <h1>${esc(entry.title)}</h1>
    <p class="muted">Évaluation du ${esc(date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}
    à ${esc(date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))}
    · mode ${entry.mode === 'child' ? 'Enfant' : 'Adulte'}
    ${entry.difficultyMode ? `· difficulté ${esc({ standard: 'Standard', adaptive: 'Adaptatif', expert: 'Expert' }[entry.difficultyMode] || entry.difficultyMode)}` : ''}
    · durée totale ${formatDuration(entry.durationMs)}</p>
    ${entry.difficultyMode === 'adaptive' ? `<p class="muted">Mode adaptatif : la difficulté a évolué par domaine selon les réponses.
    Score expérimental d’entraînement, non assimilable à un QI standardisé.</p>` : ''}
    ${entry.difficultyHistory && entry.difficultyHistory.length ? `<p class="muted">Historique de difficulté :
    ${entry.difficultyHistory.map((h) => `${esc(h.domain)} → ${esc(h.level)} (${esc(h.reason)})`).join(' · ')}</p>` : ''}
    ${typeof entry.pointsPossible === 'number' ? `<p class="muted">Barème : ${num(entry.pointsEarned)}/${num(entry.pointsPossible)} points (pondérés par niveau).</p>` : ''}
    <p class="muted">${esc(entry.scoringVersion ? `Notation ${entry.scoringVersion}` : 'Notation : ancienne version (avant versionnement)')}${entry.source === 'examiner' ? ` · passation préparée par un examinateur${entry.participantPseudonym ? ` · participant : ${esc(entry.participantPseudonym)}` : ''}` : ''}</p>
    ${entry.formId ? `<p class="muted">Forme parallèle : <strong>forme ${esc(entry.formId)}</strong> (${esc(entry.formVersion || 'version non précisée')}) — équivalence avec les autres formes non démontrée empiriquement.</p>` : ''}
    ${(() => { const d = describeNormStatus(); return `<p class="muted"><strong>${esc(d.title || 'Normes')}</strong> — ${esc(d.description || '')} ${esc(d.observedVsValidated || '')}</p>`; })()}
    <p class="muted">Réglages d’accessibilité pendant la passation : ${entry.accessibility
      ? esc(accessibilitySummary(entry.accessibility))
      : 'inconnus (évaluation antérieure à l’enregistrement des réglages)'}.
    Ils font partie des conditions de passation et sont pris en compte dans les avertissements de comparabilité du Suivi.</p>

    ${tabsHTML('rapport', 'Sections du rapport', [
      { id: 'resume', label: 'Résumé', html: `
    ${(() => { const sr = scoreReport(entry); return `<div class="notice" role="status"><strong>Statut du résultat : ${esc(sr.statusLabel)}</strong> — ${esc(sr.statusDescription)}<br><span class="muted">Population normative : ${esc(sr.normativePopulation)} · Version du test : ${esc(sr.testVersion || 'non précisée')} · Notation : ${esc(sr.scoringVersion || '')}</span></div>`; })()}
    <div class="grid grid-4" style="margin-top:16px">
      <div class="card"><div class="stat-num">${num(entry.correct)}/${num(entry.total)}</div><p class="muted">Bonnes réponses</p></div>
      <div class="card"><div class="stat-num">${num(entry.wrong)}</div><p class="muted">Mauvaises réponses</p></div>
      <div class="card"><div class="stat-num">${num(entry.percent)} %</div><p class="muted">Réussite</p></div>
      <div class="card"><div class="stat-num">${num(entry.experimentalIndex)}</div>
        <p class="muted">Indice de performance <strong>expérimental</strong> (0-100, pondéré par difficulté).
        Ce n’est <strong>pas un QI</strong> : aucune norme calibrée n’est utilisée.</p></div>
    </div>
    <div style="margin-top:16px">
      <div class="card">
        <h3>Points forts observés</h3>
        <p>${strengths.length ? strengths.map(esc).join(', ') : 'Aucun domaine au-dessus de 70 % cette fois — c’est un point de départ, pas un verdict.'}</p>
        <h3>Domaines à travailler</h3>
        <p>${toWork.length ? toWork.map(esc).join(', ') : 'Aucun domaine faible détecté dans cette évaluation.'}</p>
      </div>
    </div>
    <div class="notice" style="margin-top:16px">
      <strong>Lecture honnête de ce rapport :</strong> évaluation expérimentale d’entraînement.
      Elle ne remplace pas un examen psychologique professionnel et ne produit pas de QI clinique.
      L’architecture prévoit l’intégration future de normes validées, de scores standardisés et
      d’intervalles de confiance ; en attendant, seuls des indicateurs de performance sont affichés.
    </div>
      ` },
      { id: 'domaines', label: 'Domaines', html: `
      <div class="card">
        <h3>Profil cognitif — 6 domaines</h3>
        ${radarSVG(entry.profile)}
        <p class="muted">Pourcentages de réussite par domaine dans cette évaluation.
        Un domaine « non testé » n’a pas été couvert par ce parcours.</p>
      </div>
    <div class="card" style="margin-top:16px">
      <h3>Résultats par domaine</h3>
      ${indicatorRows(entry.byDomain, (id) => (DOMAINS.find((d) => d.id === id) || {}).name || id)}
      <h3>Performance par niveau de difficulté</h3>
      ${indicatorRows(entry.byLevel, (id) => id)}
      <h3>Résultats par module</h3>
      ${indicatorRows(entry.byFamily, (id) => (familyById(id) || {}).name || id)}
      ${entry.bySubcategory ? `<h3>Résultats par sous-catégorie</h3>
      ${indicatorRows(entry.bySubcategory, (id) => id)}` : ''}
    </div>
      ` },
      { id: 'reussites', label: `✅ Réussites${details ? ` (${okCount})` : ''}`, html: `
        <h2>Corrigé détaillé — réussites</h2>
        ${details ? (reviewOk || '<div class="card empty"><p>Aucune réponse correcte dans cette évaluation.</p></div>')
          : '<div class="card empty"><p>Corrigé non disponible pour cette évaluation.</p></div>'}
      ` },
      { id: 'erreurs', label: `❌ Erreurs${details ? ` (${koCount})` : ''}`, html: `
        <h2>Corrigé détaillé — erreurs</h2>
        ${details ? (reviewKo || '<div class="card empty"><p>Aucune erreur : sans faute, beau travail !</p></div>')
          : '<div class="card empty"><p>Corrigé non disponible pour cette évaluation.</p></div>'}
      ` },
      { id: 'graphiques', label: 'Graphiques', html: `
      <div class="card">
        <h3>Temps de réponse</h3>
        <p>Temps moyen par question : <strong>${entry.avgMs !== null && entry.avgMs !== undefined ? formatDuration(entry.avgMs) : '—'}</strong></p>
        ${entry.speed ? `<p>Précision sur les questions chronométrées : <strong>${entry.speed.accuracy !== null ? Math.round(entry.speed.accuracy * 100) + ' %' : '—'}</strong><br>
        Temps moyen des bonnes réponses : <strong>${entry.speed.avgCorrectMs !== null && entry.speed.avgCorrectMs !== undefined ? formatDuration(entry.speed.avgCorrectMs) : '—'}</strong></p>
        <p class="muted">Vitesse et précision sont rapportées séparément : aller vite ne vaut que si les réponses restent justes.</p>` : ''}
      </div>
    ${comparison}
    ${behaviorReportSectionHTML(entry)}
      ` },
    ])}
  </article>`;
}

export function compareHTML(a, b) {
  const rows = DOMAINS.map((d) => {
    const pa = (a.profile || []).find((p) => p.id === d.id);
    const pb = (b.profile || []).find((p) => p.id === d.id);
    const va = pa && pa.total > 0 ? pa.percent : null;
    const vb = pb && pb.total > 0 ? pb.percent : null;
    const diff = va !== null && vb !== null ? vb - va : null;
    return `<tr><td><strong>${esc(d.name)}</strong></td>
      <td>${va === null ? 'non testé' : va + ' %'}</td>
      <td>${vb === null ? 'non testé' : vb + ' %'}</td>
      <td>${diff === null ? '—' : (diff >= 0 ? '+' : '') + diff + ' pts'}</td></tr>`;
  }).join('');
  return `<h1>Comparer deux évaluations</h1>
  <div class="grid grid-2">
    <div class="card"><h3><span style="color:var(--blue)" aria-hidden="true">●</span> Première : ${esc(a.title)}</h3>
      <p class="muted">${esc(new Date(a.date).toLocaleDateString('fr-FR'))} · ${num(a.percent)} % · indice expérimental ${num(a.experimentalIndex)}</p></div>
    <div class="card"><h3><span style="color:var(--warn)" aria-hidden="true">▲</span> Seconde : ${esc(b.title)}</h3>
      <p class="muted">${esc(new Date(b.date).toLocaleDateString('fr-FR'))} · ${num(b.percent)} % · indice expérimental ${num(b.experimentalIndex)}</p></div>
  </div>
  <div class="card" style="margin-top:16px;text-align:center">
    ${radarSVG(a.profile, b.profile, 380)}
    <p class="muted">● Bleu : première évaluation · ▲ Orange : seconde évaluation (forme et libellé en plus de la couleur).</p>
    ${(() => {
      const a11y = accessibilityDifferences(a.accessibility, b.accessibility);
      if (!a11y.known) return '<p class="muted">⚠ Réglages d’accessibilité inconnus pour une des deux sessions : comparabilité incertaine.</p>';
      return a11y.differences.length
        ? `<p class="muted">⚠ Réglages d’accessibilité différents (${esc(a11y.differences.join(', '))}) : conditions de passation différentes.</p>` : '';
    })()}
  </div>
  <div class="card" style="margin-top:16px">
    <div class="table-wrap"><table><thead><tr><th>Domaine</th><th>Première</th><th>Seconde</th><th>Écart</th></tr></thead>
    <tbody>${rows}</tbody></table></div>
    <p class="muted">Une évolution de score ne prouve pas une évolution de l’intelligence :
    effets d’apprentissage, familiarité avec les exercices, fatigue et contexte jouent un rôle important.</p>
  </div>`;
}

export function dashboardStats(history) {
  if (!history.length) return null;
  const totalTests = history.length;
  const avgPercent = Math.round(history.reduce((s, e) => s + num(e.percent), 0) / totalTests);
  const best = history.reduce((m, e) => Math.max(m, num(e.percent)), 0);
  const last = history[0];
  // Progression par famille : dernière réussite connue par module.
  const familyProgress = {};
  for (const entry of [...history].reverse()) {
    for (const [fam, ind] of Object.entries(entry.byFamily || {})) {
      familyProgress[fam] = ind.percent;
    }
  }
  // Domaine le plus faible du dernier profil complet, pour suggérer la suite.
  const tested = (last.profile || []).filter((d) => d.total > 0);
  const weakest = tested.length ? [...tested].sort((x, y) => x.percent - y.percent)[0] : null;
  return { totalTests, avgPercent, best, last, familyProgress, weakest };
}
