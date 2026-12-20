// Étapes 34-35 : page Mémoire & attention — batterie dédiée + rapport
// par type de mémoire et sous-module d'attention. Résultats observés,
// expérimentaux : pas des mesures cliniques de fonctions exécutives.
import { esc } from './ui.js';
import { loadHistory } from './storage.js';
import { buildMemoryAttentionReport } from './memory-attention.js';

function pct(v) { return v === null || v === undefined ? '—' : `${Math.round(v * 100)} %`; }

export function viewMemoryAttention(container, ctx = {}) {
  const history = loadHistory().filter((e) => e.kind !== 'training' && e.kind !== 'dual-task' && e.kind !== 'nonverbal');
  const details = history.flatMap((e) => e.details || []);
  const report = buildMemoryAttentionReport(details);
  const memRows = ((report.memory && report.memory.byType) || []).filter((r) => r.total > 0);
  const attRows = ((report.attention && report.attention.byModule) || []).filter((r) => r.total > 0);
  const sustained = report.attention && report.attention.sustained;
  const flexibility = report.attention && report.attention.flexibility;
  const warnings = report.warnings || [];
  container.innerHTML = `
    <h1>Mémoire &amp; attention</h1>
    <p class="lead">Batterie approfondie : 10 types de mémoire (dont rappel différé réel :
    présentation, exercices intermédiaires, puis rappel et reconnaissance) et
    attention sélective, soutenue et flexibilité cognitive.</p>
    <div class="notice"><strong>À lire :</strong> performances observées et expérimentales.
    Ce ne sont pas des mesures cliniques des fonctions exécutives, ni un diagnostic,
    ni un QI. Mémorisation, attention et manipulation mentale sont rapportées séparément.</div>
    <section class="card">
      <h2>Lancer la batterie</h2>
      <p>Environ 30 exercices. La première série présentée devra être rappelée plus tard,
      après plusieurs exercices intermédiaires : reste concentré jusqu'au bout.
      Tu peux interrompre et reprendre : la phase différée est conservée.</p>
      <button type="button" class="btn" id="btn-mematt">Commencer la batterie Mémoire &amp; attention</button>
    </section>
    <section class="card">
      <h2>Rapport par type de mémoire</h2>
      ${memRows.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Type de mémoire</th><th>Exercices</th><th>Réussite observée</th></tr></thead>
        <tbody>${memRows.map((r) => `<tr><td>${esc(r.label || r.id)}</td><td>${r.total}</td><td>${r.percent === null || r.percent === undefined ? pct(r.accuracy) : `${Math.round(r.percent)} %`}</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="muted">Aucune donnée pour le moment : lance la batterie pour alimenter ce rapport.</p>'}
    </section>
    <section class="card">
      <h2>Attention et flexibilité</h2>
      ${attRows.length ? `<div class="table-wrap"><table>
        <thead><tr><th>Sous-module</th><th>Exercices</th><th>Réussite observée</th></tr></thead>
        <tbody>${attRows.map((r) => `<tr><td>${esc(r.label || r.id)}</td><td>${r.total}</td><td>${r.percent === null || r.percent === undefined ? pct(r.accuracy) : `${Math.round(r.percent)} %`}</td></tr>`).join('')}</tbody>
      </table></div>
      ${sustained ? `<p>Attention soutenue : exactitude ${pct(sustained.accuracy)},
        omissions ${sustained.omissions ?? '—'}, fausses détections ${sustained.falseAlarms ?? sustained.falseDetections ?? '—'},
        variabilité des temps (CV) ${sustained.cv === null || sustained.cv === undefined ? '—' : Number(sustained.cv).toFixed(2)}.</p>` : ''}
      ${flexibility ? `<p>Flexibilité : taux de persévération (erreurs suivant l'ancienne règle)
        ${pct(flexibility.perseverationRate)}${flexibility.switchCostMs === null || flexibility.switchCostMs === undefined ? '' : `, coût de changement de règle ≈ ${Math.round(flexibility.switchCostMs)} ms`}.</p>` : ''}`
      : '<p class="muted">Aucune donnée pour le moment.</p>'}
      ${warnings.length ? `<div class="notice">${warnings.map((w) => esc(typeof w === 'string' ? w : w.text || '')).filter(Boolean).join('<br>')}</div>` : ''}
    </section>`;
  const btn = container.querySelector('#btn-mematt');
  if (btn && ctx.startMemoryAttention) btn.addEventListener('click', () => ctx.startMemoryAttention());
  else if (btn) btn.disabled = true;
}
