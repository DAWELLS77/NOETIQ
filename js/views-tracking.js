// Étape 18 : page « Suivi » (#/suivi).
//
// Suivi longitudinal des évaluations : filtres, timeline chronologique,
// comparaison de 2 sessions (avec avertissements de comparabilité),
// évolution multi-domaines, vitesse/précision et changements détectés.
//
// Règles de lecture : tout est relatif à soi-même ; l'indice est
// l'indice de performance expérimental 0-100 (pas un QI) ; une hausse
// de score peut venir de l'effet d'apprentissage et ne prouve jamais
// un changement d'intelligence ; sans normes validées, aucun score
// standardisé ni percentile n'est affiché.
//
// Données : tracking.js (chronological, filterHistory,
// comparabilityWarnings, compareSessions, multiCompare,
// detectChanges, regularity) et psychometrics.js (version, normes).
// Code défensif : champs variables ou absents tolérés.
import { esc, icon, toast, tabsHTML, bindTabs } from './ui.js';
import { loadHistory, loadProfile } from './storage.js';
import { DOMAINS } from './scoring.js';
import { radarSVG } from './results.js';
import { formatDuration } from './timer.js';
import { scoringVersionLabel, calibrationStatus } from './psychometrics.js';
import {
  chronological, filterHistory, comparabilityWarnings, compareSessions,
  multiCompare, detectChanges, regularity,
} from './tracking.js';

/* ------------------------------------------------------------------ */
/* État conservé pendant la visite (filtres + sélection à comparer)   */
/* ------------------------------------------------------------------ */

const state = {
  filters: { from: '', to: '', kind: '', testId: '', domain: '', difficultyMode: '' },
  selected: [], // ids des sessions cochées (2 maximum)
};

const KIND_LABELS = {
  family: 'Test par famille',
  parcours: 'Parcours',
  evaluation: 'Évaluation approfondie',
  training: 'Entraînement',
  examiner: 'Session examinateur',
};
const DIFFICULTY_LABELS = {
  standard: 'Standard', adaptive: 'Adaptatif', expert: 'Expert',
};
const DOMAIN_COLORS = ['#2563eb', '#b45309', '#15803d', '#7c3aed', '#db2777', '#0e7490'];

/* ------------------------------------------------------------------ */
/* Petits utilitaires défensifs                                        */
/* ------------------------------------------------------------------ */

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp100 = (v) => Math.max(0, Math.min(100, v));

function safeCall(fn, fallback) {
  try {
    const out = fn();
    return out === undefined || out === null ? fallback : out;
  } catch {
    return fallback;
  }
}

function fmtDate(value, withTime = false) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'date inconnue';
  const date = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  return withTime
    ? `${date} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
    : date;
}

function signedPts(v) {
  return num(v) === null ? '—' : `${v > 0 ? '+' : ''}${Math.round(v)} pts`;
}

function asList(collection, keyField = 'id') {
  if (Array.isArray(collection)) return collection;
  if (collection && typeof collection === 'object') {
    return Object.entries(collection).map(([key, value]) => (
      value && typeof value === 'object' ? { [keyField]: key, ...value } : { [keyField]: key, value }
    ));
  }
  return [];
}

// Texte d'interprétation : chaîne, tableau de chaînes ou objet.
function asTextList(value) {
  if (!value) return [];
  if (typeof value === 'string') return value.trim() ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((v) => asTextList(v));
  if (typeof value === 'object') {
    return asTextList(value.message || value.text || value.label || value.summary || '');
  }
  return [];
}

function sortChrono(entries) {
  const sorted = safeCall(() => chronological(entries), null);
  if (Array.isArray(sorted)) return sorted;
  return [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
}

function difficultyLabel(entry) {
  const id = entry.difficultyMode || '';
  return DIFFICULTY_LABELS[id] || (id ? id : 'non précisé');
}

/* ------------------------------------------------------------------ */
/* Filtrage (API tracking, repli manuel si besoin)                     */
/* ------------------------------------------------------------------ */

function entryCoversDomain(entry, domainId) {
  if (!domainId) return true;
  const profileHit = asList(entry.profile).some(
    (p) => p && p.id === domainId && (num(p.total) || 0) > 0,
  );
  if (profileHit) return true;
  const byDomain = entry.byDomain && typeof entry.byDomain === 'object'
    ? entry.byDomain[domainId] : null;
  return Boolean(byDomain && (num(byDomain.total) || 0) > 0);
}

function manualFilter(entries, filters) {
  const fromTime = filters.from ? new Date(`${filters.from}T00:00:00`).getTime() : null;
  const toTime = filters.to ? new Date(`${filters.to}T23:59:59.999`).getTime() : null;
  return entries.filter((e) => {
    const t = new Date(e.date).getTime();
    if (fromTime !== null && !(t >= fromTime)) return false;
    if (toTime !== null && !(t <= toTime)) return false;
    if (filters.kind && e.kind !== filters.kind) return false;
    if (filters.testId && e.testId !== filters.testId) return false;
    if (filters.difficultyMode && (e.difficultyMode || '') !== filters.difficultyMode) return false;
    if (filters.domain && !entryCoversDomain(e, filters.domain)) return false;
    return true;
  });
}

function applyFilters(entries, filters) {
  const active = Object.values(filters).some(Boolean);
  if (!active) return entries;
  // filterHistory compare en égalité stricte : ne lui passer que les
  // critères renseignés, avec des bornes de date couvrant la journée
  // entière (début à 00:00, fin à 23:59:59).
  const apiFilters = {};
  if (filters.from) apiFilters.from = `${filters.from}T00:00:00`;
  if (filters.to) apiFilters.to = `${filters.to}T23:59:59.999`;
  for (const key of ['kind', 'testId', 'domain', 'difficultyMode']) {
    if (filters[key]) apiFilters[key] = filters[key];
  }
  const viaApi = safeCall(() => filterHistory(entries, apiFilters), null);
  if (Array.isArray(viaApi)) {
    // Garde-fou : si l'API renvoie des entrées hors critères évidents
    // (dates incluses), on recoupe avec le filtrage manuel.
    const manual = manualFilter(entries, filters);
    const manualIds = new Set(manual.map((e) => e.id));
    const consistent = viaApi.every((e) => manualIds.has(e.id));
    return consistent ? viaApi : manual;
  }
  return manualFilter(entries, filters);
}

/* ------------------------------------------------------------------ */
/* Graphiques SVG maison                                               */
/* ------------------------------------------------------------------ */

// Courbe simple (une série), échelle Y fournie ou automatique.
function lineSVG(points, {
  color = '#2563eb', yMin = null, yMax = null, formatY = (v) => `${Math.round(v)}`,
  ariaLabel = 'Courbe d’évolution',
} = {}) {
  const W = 400; const H = 240;
  const left = 46; const right = W - 14; const top = 18; const base = 196;
  const values = points.map((p) => num(p.value)).filter((v) => v !== null);
  if (!values.length) return '<p class="muted">Pas de données pour ce graphique.</p>';
  let lo = yMin !== null ? yMin : Math.min(...values);
  let hi = yMax !== null ? yMax : Math.max(...values);
  if (hi <= lo) { hi = lo + 1; lo = Math.max(0, lo - 1); }
  const pad = (hi - lo) * 0.12;
  if (yMin === null) lo = Math.max(0, lo - pad);
  if (yMax === null) hi += pad;
  const x = (i) => (points.length <= 1
    ? (left + right) / 2
    : left + (i / (points.length - 1)) * (right - left));
  const y = (v) => base - ((v - lo) / (hi - lo)) * (base - top);
  const gridValues = [lo, (lo + hi) / 2, hi];
  const grid = gridValues.map((v) => `
    <line x1="${left}" y1="${y(v).toFixed(1)}" x2="${right}" y2="${y(v).toFixed(1)}" stroke="var(--line)" stroke-width="1.5"/>
    <text x="${left - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="var(--muted)">${esc(formatY(v))}</text>`).join('');
  const pts = points
    .map((p, i) => (num(p.value) === null ? null : { cx: x(i), cy: y(p.value), v: p.value, date: p.date }))
    .filter(Boolean);
  const line = pts.length > 1
    ? `<polyline points="${pts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ')}"
        fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
    : '';
  const dots = pts.map((p) => `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="4.5" fill="${color}"><title>${esc(fmtDate(p.date))} : ${esc(formatY(p.v))}</title></circle>`).join('');
  const lastPt = pts[pts.length - 1];
  const lastLabel = lastPt ? `<text x="${Math.min(lastPt.cx, W - 34).toFixed(1)}" y="${(lastPt.cy - 10).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${color}">${esc(formatY(lastPt.v))}</text>` : '';
  const first = points[0];
  const last = points[points.length - 1];
  const dateLabels = points.length > 1
    ? `<text x="${left}" y="${base + 24}" font-size="12" fill="var(--muted)">${esc(fmtDate(first.date))}</text>
       <text x="${right}" y="${base + 24}" text-anchor="end" font-size="12" fill="var(--muted)">${esc(fmtDate(last.date))}</text>`
    : `<text x="${(left + right) / 2}" y="${base + 24}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(fmtDate(first.date))}</text>`;
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">
    ${grid}${line}${dots}${lastLabel}${dateLabels}
  </svg>`;
}

// Courbes multi-domaines : une ligne colorée par domaine (0-100 %).
function multiDomainSVG(series) {
  const W = 400; const H = 280;
  const left = 38; const right = W - 14; const top = 16; const base = 236;
  const allPoints = series.flatMap((s) => s.points);
  if (!allPoints.length) return '<p class="muted">Pas de données par domaine pour ce graphique.</p>';
  const times = allPoints.map((p) => new Date(p.date).getTime()).filter((t) => !Number.isNaN(t));
  const tMin = times.length ? Math.min(...times) : 0;
  const tMax = times.length ? Math.max(...times) : 1;
  const xFor = (point, index, count) => {
    const t = new Date(point.date).getTime();
    if (!Number.isNaN(t) && tMax > tMin) {
      return left + ((t - tMin) / (tMax - tMin)) * (right - left);
    }
    return count <= 1 ? (left + right) / 2 : left + (index / (count - 1)) * (right - left);
  };
  const y = (v) => base - (clamp100(v) / 100) * (base - top);
  const grid = [0, 25, 50, 75, 100].map((v) => `
    <line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="var(--line)" stroke-width="1.5"/>
    <text x="${left - 6}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${v}</text>`).join('');
  const lines = series.map((s) => {
    const pts = s.points.map((p, i) => ({ cx: xFor(p, i, s.points.length), cy: y(p.percent) }));
    const line = pts.length > 1
      ? `<polyline points="${pts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ')}"
          fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
      : '';
    const dots = s.points.map((p, i) => `<circle cx="${pts[i].cx.toFixed(1)}" cy="${pts[i].cy.toFixed(1)}" r="4" fill="${s.color}"><title>${esc(s.name)} — ${esc(fmtDate(p.date))} : ${Math.round(p.percent)} %</title></circle>`).join('');
    return line + dots;
  }).join('');
  const dateLabels = tMax > tMin
    ? `<text x="${left}" y="${base + 24}" font-size="12" fill="var(--muted)">${esc(fmtDate(new Date(tMin).toISOString()))}</text>
       <text x="${right}" y="${base + 24}" text-anchor="end" font-size="12" fill="var(--muted)">${esc(fmtDate(new Date(tMax).toISOString()))}</text>`
    : '';
  const legend = series.map((s) => {
    const lastPoint = s.points[s.points.length - 1];
    return `<span><span class="legend-dot" style="background:${s.color}"></span>${esc(s.name)}${
      lastPoint ? ` (${Math.round(lastPoint.percent)} %)` : ''}</span>`;
  }).join('');
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img"
      aria-label="Courbes d’évolution de la réussite par domaine">
      ${grid}${lines}${dateLabels}
    </svg>
    <p class="chart-legend">${legend}</p>`;
}

function chartCard(title, svg, explanation) {
  return `<div class="card chart-card">
    <h3>${esc(title)}</h3>
    ${svg}
    <p class="muted chart-explain">${esc(explanation)}</p>
  </div>`;
}

/* ------------------------------------------------------------------ */
/* Normalisation des résultats de tracking.js                          */
/* ------------------------------------------------------------------ */

function normalizeMulti(multi, entries) {
  let series = asList(multi && multi.byDomain)
    .map((item, i) => {
      const id = item.id || item.domain || '';
      const points = asList(item.points)
        .map((p) => ({
          date: p.date,
          percent: num(p.percent) ?? num(p.value),
        }))
        .filter((p) => p.percent !== null);
      return {
        id,
        name: item.name || (DOMAINS.find((d) => d.id === id) || {}).name || id || 'Domaine',
        color: DOMAIN_COLORS[i % DOMAIN_COLORS.length],
        points,
      };
    })
    .filter((s) => s.points.length);
  if (!series.length) {
    // Repli : reconstruire depuis les profils des sessions filtrées.
    series = DOMAINS.map((d, i) => ({
      id: d.id,
      name: d.name,
      color: DOMAIN_COLORS[i % DOMAIN_COLORS.length],
      points: entries.flatMap((e) => {
        const hit = asList(e.profile).find(
          (p) => p && p.id === d.id && (num(p.total) || 0) > 0 && num(p.percent) !== null,
        );
        return hit ? [{ date: e.date, percent: hit.percent }] : [];
      }),
    })).filter((s) => s.points.length);
  }
  return series;
}

function normalizeChanges(raw) {
  const items = [];
  const collect = (value, fallbackDirection) => {
    for (const item of asList(value)) {
      if (typeof item === 'string') {
        items.push({ text: item, direction: fallbackDirection || '' });
      } else if (item && typeof item === 'object') {
        const name = item.name || item.domainName
          || (DOMAINS.find((d) => d.id === (item.id || item.domain)) || {}).name
          || item.label || item.category || '';
        const delta = num(item.delta) ?? num(item.deltaPercent) ?? num(item.change);
        const direction = item.direction || item.type || item.kind || fallbackDirection || '';
        const message = asTextList(item.message || item.text || item.interpretation).join(' ');
        if (name || message) items.push({ name, delta, direction, text: message });
      }
    }
  };
  if (Array.isArray(raw)) collect(raw, '');
  else if (raw && typeof raw === 'object') {
    // Forme réelle de tracking.js : { threshold, consecutive[],
    // firstVsLast, message }. On affiche le bilan première/dernière
    // et les changements notables entre sessions consécutives.
    const describeChange = (change, name) => {
      if (!change || typeof change !== 'object') return;
      const delta = num(change.deltaPercent) ?? num(change.delta);
      if (delta === null) return;
      items.push({
        name,
        delta,
        direction: change.direction || '',
        text: change.fromDate && change.toDate
          ? `${fmtDate(change.fromDate)} → ${fmtDate(change.toDate)}`
            + (num(change.percentFrom) !== null && num(change.percentTo) !== null
              ? ` (${Math.round(change.percentFrom)} % → ${Math.round(change.percentTo)} %)`
              : '')
          : '',
      });
    };
    if (raw.firstVsLast || Array.isArray(raw.consecutive)) {
      describeChange(raw.firstVsLast, 'Première → dernière session affichée');
      for (const change of Array.isArray(raw.consecutive) ? raw.consecutive : []) {
        if (change && change.significant) {
          describeChange(change, 'Entre deux sessions consécutives');
        }
      }
      if (items.length && num(raw.threshold) !== null) {
        items.push({
          text: `Seuil de détection : ${raw.threshold} points d’écart.`,
          direction: '',
        });
      }
    }
    if (!items.length) {
      collect(raw.changes, '');
      collect(raw.progress, 'up');
      collect(raw.improvements, 'up');
      collect(raw.declines, 'down');
      collect(raw.drops, 'down');
      collect(raw.byDomain, '');
      const messages = asTextList(raw.message || raw.summary || raw.interpretation);
      for (const text of messages) items.push({ text, direction: '' });
    }
  }
  return items;
}

function changeLine(change, child) {
  const dir = String(change.direction || '').toLowerCase();
  const isUp = ['up', 'progress', 'improvement', 'hausse', 'progres', 'progrès'].includes(dir)
    || (num(change.delta) !== null && change.delta > 0);
  const isDown = ['down', 'decline', 'drop', 'baisse', 'recul'].includes(dir)
    || (num(change.delta) !== null && change.delta < 0);
  const badge = isUp
    ? `<span class="badge ok">${child ? 'En progrès' : 'Progrès observé'}</span>`
    : isDown
      ? `<span class="badge warn">${child ? 'Plus difficile' : 'Baisse observée'}</span>`
      : '<span class="badge">Changement</span>';
  const deltaText = num(change.delta) !== null ? ` (${signedPts(change.delta)})` : '';
  const main = change.name
    ? `<strong>${esc(change.name)}</strong>${esc(deltaText)}`
    : esc(change.text || '');
  const extra = change.name && change.text ? `<br><span class="muted">${esc(change.text)}</span>` : '';
  return `<li>${badge} ${main}${extra}</li>`;
}

/* ------------------------------------------------------------------ */
/* Comparaison de 2 sessions                                           */
/* ------------------------------------------------------------------ */

function comparisonHTML(a, b, child) {
  const cmp = safeCall(() => compareSessions(a, b), null) || {};
  const warnings = [...new Set([
    ...asTextList(cmp.warnings),
    ...asTextList(safeCall(() => comparabilityWarnings(a, b), [])),
  ])];
  const deltaPercent = num(cmp.deltaPercent)
    ?? (num(a.percent) !== null && num(b.percent) !== null ? b.percent - a.percent : null);
  const deltaIndex = num(cmp.deltaIndex)
    ?? (num(a.experimentalIndex) !== null && num(b.experimentalIndex) !== null
      ? b.experimentalIndex - a.experimentalIndex : null);
  const deltaAvgMs = num(cmp.deltaAvgMs)
    ?? (num(a.avgMs) !== null && num(b.avgMs) !== null ? b.avgMs - a.avgMs : null);

  let rows = asList(cmp.byDomain).map((item) => {
    const id = item.id || item.domain || '';
    return {
      name: item.name || (DOMAINS.find((d) => d.id === id) || {}).name || id,
      percentA: num(item.percentA) ?? num(item.a),
      percentB: num(item.percentB) ?? num(item.b),
      delta: num(item.delta),
    };
  }).filter((r) => r.name);
  if (!rows.length) {
    rows = DOMAINS.map((d) => {
      const pa = asList(a.profile).find((p) => p && p.id === d.id && (num(p.total) || 0) > 0);
      const pb = asList(b.profile).find((p) => p && p.id === d.id && (num(p.total) || 0) > 0);
      const percentA = pa ? num(pa.percent) : null;
      const percentB = pb ? num(pb.percent) : null;
      return {
        name: d.name, percentA, percentB,
        delta: percentA !== null && percentB !== null ? percentB - percentA : null,
      };
    });
  }
  rows = rows.map((r) => ({
    ...r,
    delta: r.delta !== null ? r.delta
      : (r.percentA !== null && r.percentB !== null ? r.percentB - r.percentA : null),
  }));

  const interpretation = asTextList(cmp.interpretation);
  const fallbackInterpretation = child
    ? 'Compare doucement : les exercices, la fatigue et l’habitude de jouer changent aussi les résultats. Un score qui monte ne veut pas dire que tu deviens « plus intelligent » ; un score qui baisse ne veut pas dire le contraire.'
    : 'Interprétation prudente : un écart entre deux sessions peut venir d’un progrès réel, mais aussi de l’effet d’apprentissage (exercices devenus familiers), de la fatigue, du contexte du jour ou d’une difficulté différente. Il ne prouve pas un changement d’intelligence, dans un sens comme dans l’autre.';

  const speedText = deltaAvgMs === null
    ? 'Temps moyen non comparable (donnée manquante).'
    : deltaAvgMs === 0
      ? 'Temps moyen par question inchangé.'
      : deltaAvgMs < 0
        ? `Réponses plus rapides en moyenne de ${esc(formatDuration(Math.abs(deltaAvgMs)))} par question — à ne valoriser que si la précision se maintient.`
        : `Réponses plus lentes en moyenne de ${esc(formatDuration(deltaAvgMs))} par question — prendre plus de temps peut aussi améliorer la précision.`;

  return `<section class="card comparison-card" id="comparaison" aria-labelledby="comparaison-titre">
    <h2 id="comparaison-titre" tabindex="-1">${child ? 'Comparer tes 2 parties' : 'Comparaison des 2 sessions sélectionnées'}</h2>
    <div class="grid grid-2">
      <div class="card session-summary">
        <h3><span style="color:#2563eb">●</span> ${esc(a.title || 'Session')}</h3>
        <p class="muted">${esc(fmtDate(a.date, true))} · ${num(a.percent) === null ? '—' : `${Math.round(a.percent)} %`}
        · indice expérimental ${num(a.experimentalIndex) === null ? '—' : Math.round(a.experimentalIndex)}
        · difficulté ${esc(difficultyLabel(a))}${a.source === 'examiner' ? ' · saisie par un examinateur' : ''}</p>
        <p><a class="btn small secondary" href="#/rapport/${esc(a.id)}">Ouvrir le rapport</a></p>
      </div>
      <div class="card session-summary">
        <h3><span style="color:#b45309">●</span> ${esc(b.title || 'Session')}</h3>
        <p class="muted">${esc(fmtDate(b.date, true))} · ${num(b.percent) === null ? '—' : `${Math.round(b.percent)} %`}
        · indice expérimental ${num(b.experimentalIndex) === null ? '—' : Math.round(b.experimentalIndex)}
        · difficulté ${esc(difficultyLabel(b))}${b.source === 'examiner' ? ' · saisie par un examinateur' : ''}</p>
        <p><a class="btn small secondary" href="#/rapport/${esc(b.id)}">Ouvrir le rapport</a></p>
      </div>
    </div>

    ${warnings.length ? `<div class="notice warning-box" role="alert">
      <strong>${child ? 'Attention, ces 2 parties ne se comparent pas facilement :' : 'Avertissements de comparabilité :'}</strong>
      <ul class="warning-list">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
    </div>` : `<div class="notice warning-box">
      <strong>${child ? 'À garder en tête :' : 'Comparabilité :'}</strong>
      ${child
        ? 'même si les deux parties se ressemblent, la fatigue et l’habitude des exercices changent les résultats.'
        : 'aucun obstacle majeur détecté entre ces deux sessions, mais la fatigue, le contexte et l’effet d’apprentissage restent à garder en tête.'}
    </div>`}

    <div class="grid grid-3" style="margin-top:16px">
      <div class="card"><div class="stat-num ${deltaPercent > 0 ? 'delta-pos' : deltaPercent < 0 ? 'delta-neg' : ''}">${signedPts(deltaPercent)}</div>
        <p class="muted">Écart de réussite (2e − 1re session)</p></div>
      <div class="card"><div class="stat-num ${deltaIndex > 0 ? 'delta-pos' : deltaIndex < 0 ? 'delta-neg' : ''}">${signedPts(deltaIndex)}</div>
        <p class="muted">Écart d’indice expérimental (0-100, pas un QI)</p></div>
      <div class="card"><div class="stat-num">${deltaAvgMs === null ? '—' : `${deltaAvgMs > 0 ? '+' : deltaAvgMs < 0 ? '−' : ''}${esc(formatDuration(Math.abs(deltaAvgMs)))}`}</div>
        <p class="muted">Écart de temps moyen par question</p></div>
    </div>
    <p>${esc(speedText)}</p>

    <div style="text-align:center">${radarSVG(a.profile, b.profile, 360)}</div>
    <p class="muted" style="text-align:center">Bleu : première session · Orange : seconde session.
    Un domaine « non testé » n’a pas été couvert par la session.</p>

    <div class="table-wrap"><table>
      <thead><tr><th>Domaine</th><th>1re session</th><th>2e session</th><th>Écart</th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td><strong>${esc(r.name)}</strong></td>
        <td>${r.percentA === null ? 'non testé' : `${Math.round(r.percentA)} %`}</td>
        <td>${r.percentB === null ? 'non testé' : `${Math.round(r.percentB)} %`}</td>
        <td class="${r.delta > 0 ? 'delta-pos' : r.delta < 0 ? 'delta-neg' : ''}">${signedPts(r.delta)}</td>
      </tr>`).join('')}</tbody>
    </table></div>

    ${interpretation.length
      ? interpretation.map((text) => `<p>${esc(text)}</p>`).join('')
      : ''}
    <p class="muted">${esc(fallbackInterpretation)}</p>
  </section>`;
}

/* ------------------------------------------------------------------ */
/* Vue                                                                 */
/* ------------------------------------------------------------------ */

export function viewTracking(container, { navigate, _activeTab } = {}) {
  const profile = loadProfile();
  const child = profile.mode === 'child';
  const history = loadHistory();
  const evaluations = history.filter(
    (e) => e && typeof e === 'object' && e.kind !== 'training' && e.kind !== 'dual-task' && e.kind !== 'nonverbal',
  );

  const versionLabel = safeCall(() => scoringVersionLabel(), '');
  const calibration = safeCall(() => calibrationStatus(), null) || {};
  const normsNotice = calibration.calibrated === true
    ? (calibration.message || '')
    : `Score standardisé / percentile : indisponible faute de normes validées.${
      calibration.message ? ` ${calibration.message}` : ''}`;

  if (!evaluations.length) {
    container.innerHTML = `
    <h1>${child ? 'Mon suivi' : 'Suivi & comparaison'}</h1>
    <div class="card empty">
      <div class="icon">${icon('chart', 40)}</div>
      <p><strong>${child
        ? 'Pas encore de partie à suivre.'
        : 'Pas encore de session à suivre.'}</strong><br>
      ${history.length
        ? 'Les entraînements ne sont pas comptés ici : termine une évaluation pour commencer ton suivi.'
        : (child
          ? 'Termine une première évaluation, puis reviens ici pour voir ton évolution partie après partie.'
          : 'Termine une première évaluation : tu pourras ensuite filtrer tes sessions, les comparer deux à deux et suivre ton évolution domaine par domaine.')}</p>
      <a class="btn" href="#/tests">Choisir une évaluation</a>
    </div>
    <div class="notice" style="margin-top:16px">
      <strong>${child ? 'À savoir :' : 'Lecture honnête :'}</strong> ${esc(normsNotice)}
      ${child
        ? 'Ton suivi te compare seulement à toi-même.'
        : 'Le suivi compare tes sessions entre elles, jamais à une population de référence.'}
      ${versionLabel ? `<br><span class="muted">${esc(versionLabel)}</span>` : ''}
    </div>`;
    return;
  }

  const all = sortChrono(evaluations);
  // La sélection ne garde que des sessions encore présentes.
  state.selected = state.selected.filter((id) => all.some((e) => e.id === id)).slice(0, 2);
  const filtered = sortChrono(applyFilters(all, state.filters));
  const filtersActive = Object.values(state.filters).some(Boolean);

  // Options de filtres, d'après l'historique réel.
  const kinds = [...new Set(all.map((e) => e.kind).filter(Boolean))];
  const testOptions = [];
  for (const e of all) {
    if (e.testId && !testOptions.some((t) => t.id === e.testId)) {
      testOptions.push({ id: e.testId, label: e.title || e.testId });
    }
  }
  const difficulties = [...new Set(all.map((e) => e.difficultyMode).filter(Boolean))];
  const f = state.filters;
  const option = (value, label, current) => `<option value="${esc(value)}" ${current === value ? 'selected' : ''}>${esc(label)}</option>`;

  const selectedEntries = state.selected
    .map((id) => all.find((e) => e.id === id))
    .filter(Boolean)
    .sort((a, b) => new Date(a.date) - new Date(b.date));

  const reg = filtered.length ? safeCall(() => regularity(filtered), null) : null;
  const meanPercent = filtered.length
    ? filtered.reduce((s, e) => s + (num(e.percent) || 0), 0) / filtered.length
    : null;

  const multi = filtered.length ? safeCall(() => multiCompare(filtered), null) : null;
  const series = filtered.length ? normalizeMulti(multi, filtered) : [];
  const changes = filtered.length >= 2
    ? normalizeChanges(safeCall(() => detectChanges(filtered), null))
    : [];

  const precisionPoints = filtered.map((e) => ({ date: e.date, value: num(e.percent) }));
  const speedPoints = filtered.map((e) => ({
    date: e.date,
    value: num(e.avgMs) === null ? null : e.avgMs / 1000,
  }));

  container.innerHTML = `
  <p class="no-print" style="display:flex;gap:10px;flex-wrap:wrap">
    <a class="btn secondary small" href="#/profil-cognitif">${icon('brain', 16)} Profil cognitif</a>
    <a class="btn secondary small" href="#/resultats">${icon('chart', 16)} Historique</a>
    <button type="button" class="btn small" id="btn-print-tracking">🖨 Imprimer / PDF</button>
  </p>
  <h1>${child ? 'Mon suivi' : 'Suivi & comparaison'}</h1>
  <p class="lead">${child
    ? 'Retrouve toutes tes évaluations, de la plus ancienne à la plus récente. Coche 2 parties pour les comparer, et regarde comment tes domaines évoluent. Tout te compare seulement à toi-même.'
    : 'Historique longitudinal de tes évaluations : filtre tes sessions, compare-en deux avec les avertissements de comparabilité, et suis l’évolution par domaine, en précision et en vitesse. Comparaisons relatives à toi-même uniquement.'}</p>

  <form class="card filter-card no-print" id="tracking-filters">
    <h3 style="margin-top:0">${child ? 'Choisir les parties à montrer' : 'Filtres'}</h3>
    <div class="filter-grid">
      <label class="filter-field"><span>À partir du</span>
        <input type="date" id="filter-from" value="${esc(f.from)}"></label>
      <label class="filter-field"><span>Jusqu’au</span>
        <input type="date" id="filter-to" value="${esc(f.to)}"></label>
      <label class="filter-field"><span>Type d’évaluation</span>
        <select id="filter-kind">
          ${option('', 'Tous les types', f.kind)}
          ${kinds.map((k) => option(k, KIND_LABELS[k] || k, f.kind)).join('')}
        </select></label>
      <label class="filter-field"><span>Test précis</span>
        <select id="filter-test">
          ${option('', 'Tous les tests', f.testId)}
          ${testOptions.map((t) => option(t.id, t.label, f.testId)).join('')}
        </select></label>
      <label class="filter-field"><span>Domaine couvert</span>
        <select id="filter-domain">
          ${option('', 'Tous les domaines', f.domain)}
          ${DOMAINS.map((d) => option(d.id, d.name, f.domain)).join('')}
        </select></label>
      <label class="filter-field"><span>Mode de difficulté</span>
        <select id="filter-difficulty">
          ${option('', 'Tous les modes', f.difficultyMode)}
          ${difficulties.map((d) => option(d, DIFFICULTY_LABELS[d] || d, f.difficultyMode)).join('')}
        </select></label>
    </div>
    <p style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:0">
      <button type="submit" class="btn">Appliquer les filtres</button>
      <button type="button" class="btn secondary" id="btn-reset-filters">Réinitialiser</button>
    </p>
  </form>

  <p aria-live="polite"><strong>${filtered.length}</strong> session(s) affichée(s)
  sur ${all.length}${filtersActive ? ' (filtres actifs)' : ''}
  ${meanPercent !== null ? `· réussite moyenne ${Math.round(meanPercent)} %` : ''}
  ${reg && num(reg.sdPercent) !== null && filtered.length >= 2
    ? `· régularité ± ${Math.round(reg.sdPercent)} pts${reg.label ? ` (${esc(reg.label)})` : ''}`
    : ''}.</p>

  <div class="card compare-bar no-print" aria-live="polite">
    <p style="margin:0"><strong>${child ? 'Comparer 2 parties :' : 'Comparaison :'}</strong>
    ${selectedEntries.length === 0
      ? (child
        ? 'coche 2 parties dans la liste ci-dessous pour les comparer.'
        : 'coche 2 sessions dans la timeline ci-dessous pour les comparer.')
      : selectedEntries.length === 1
        ? `1 session cochée (${esc(selectedEntries[0].title || 'Session')}, ${esc(fmtDate(selectedEntries[0].date))}) — coche-en une deuxième.`
        : `2 sessions cochées : ${esc(selectedEntries[0].title || 'Session')} (${esc(fmtDate(selectedEntries[0].date))})
           et ${esc(selectedEntries[1].title || 'Session')} (${esc(fmtDate(selectedEntries[1].date))}).`}
    </p>
    ${selectedEntries.length ? '<p style="margin:10px 0 0"><button type="button" class="btn small secondary" id="btn-clear-selection">Effacer la sélection</button></p>' : ''}
  </div>

  ${tabsHTML('suivi', 'Sections du suivi', [
    { id: 'courbes', label: filtered.length ? 'Courbes' : 'Résultats', html: `
  ${filtered.length ? `
  <h2>${child ? 'Ton évolution' : 'Évolution sur les sessions affichées'}</h2>
  <div class="grid grid-2">
    ${chartCard(
      child ? 'Tes domaines dans le temps' : 'Évolution par domaine',
      multiDomainSVG(series),
      child
        ? 'Chaque ligne colorée est un domaine. Elle monte quand tu réussis plus de questions dans ce domaine, et descend quand c’est plus difficile. Avec une seule partie, on voit juste des points.'
        : 'Réussite par domaine au fil des sessions affichées (seules les sessions couvrant le domaine donnent un point). Des lignes qui se croisent décrivent ton profil relatif, pas un classement par rapport à d’autres personnes.',
    )}
    ${chartCard(
      child ? 'Tes bonnes réponses dans le temps' : 'Précision dans le temps',
      lineSVG(precisionPoints, {
        yMin: 0, yMax: 100, formatY: (v) => `${Math.round(v)} %`,
        ariaLabel: 'Courbe de la réussite en pourcentage au fil des sessions',
      }),
      child
        ? 'Chaque point est une évaluation. La ligne peut monter parce que tu progresses, mais aussi parce que les exercices deviennent familiers.'
        : 'Réussite globale par session. Une tendance à la hausse peut aussi refléter l’effet d’apprentissage ; une baisse isolée reflète souvent la fatigue ou un contexte moins favorable.',
    )}
    ${chartCard(
      child ? 'Ta vitesse dans le temps' : 'Vitesse dans le temps',
      lineSVG(speedPoints, {
        color: '#0e7490', formatY: (v) => `${v.toFixed(0)} s`,
        ariaLabel: 'Courbe du temps moyen par question, en secondes, au fil des sessions',
      }),
      child
        ? 'C’est le temps moyen pour répondre à une question. Aller plus vite n’est bien que si tes réponses restent justes : regarde ce graphique avec celui des bonnes réponses.'
        : 'Temps moyen par question (secondes). Vitesse et précision se lisent ensemble : répondre plus vite en perdant en précision n’est pas un progrès, et ralentir peut être une stratégie gagnante.',
    )}
    <div class="card chart-card">
      <h3>${child ? 'Ce qui a changé' : 'Progrès et baisses détectés'}</h3>
      ${filtered.length < 2
        ? `<p class="muted">${child
          ? 'Il faut au moins 2 parties affichées pour voir ce qui change.'
          : 'Il faut au moins 2 sessions affichées pour détecter des changements.'}</p>`
        : changes.length
          ? `<ul class="relative-list">${changes.map((c) => changeLine(c, child)).join('')}</ul>`
          : `<p class="muted">${child
            ? 'Rien de net ne ressort pour le moment : tes résultats restent dans la même zone.'
            : 'Aucun changement net ne dépasse les seuils prudents de détection sur les sessions affichées : les écarts observés restent compatibles avec la variabilité normale d’une session à l’autre.'}</p>`}
      <p class="muted chart-explain">${child
        ? 'On ne signale que les changements assez grands pour ne pas être juste un jour de chance ou de fatigue. Et quand les exercices deviennent familiers, les scores montent aussi : c’est l’effet d’apprentissage, c’est normal.'
        : 'Seuls les changements dépassant des seuils prudents sont signalés, pour éviter de surinterpréter le bruit d’une session à l’autre. Même un progrès signalé peut inclure une part d’effet d’apprentissage (familiarité des exercices) : ce n’est jamais la preuve d’un changement d’intelligence.'}</p>
    </div>
  </div>` : `
  <div class="card empty" style="margin-top:16px">
    <div class="icon">🔍</div>
    <p><strong>Aucune session ne correspond à ces filtres.</strong><br>
    Élargis la période ou réinitialise les filtres pour revoir tout ton historique.</p>
    <button type="button" class="btn" id="btn-reset-filters-empty">Réinitialiser les filtres</button>
  </div>`}
    ` },
    ...(filtered.length ? [{ id: 'sessions', label: 'Sessions', html: `
  ${filtered.length ? `
  <h2>${child ? 'Tes parties, de la plus ancienne à la plus récente' : 'Timeline des sessions'}</h2>
  <p class="muted">${child
    ? 'Coche la case « Comparer » de 2 parties pour les mettre côte à côte.'
    : 'Ordre chronologique. Coche « Comparer » sur 2 sessions pour afficher leur comparaison détaillée.'}</p>
  <ol class="timeline">
    ${filtered.map((entry, i) => {
      const checked = state.selected.includes(entry.id);
      return `<li class="card timeline-item ${checked ? 'selected' : ''}">
      <div class="timeline-main">
        <p class="timeline-date"><span class="badge">${i + 1}</span>
          <strong>${esc(fmtDate(entry.date, true))}</strong>
          ${entry.source === 'examiner' ? '<span class="badge warn">Saisie par un examinateur</span>' : ''}</p>
        <h3 style="margin:4px 0">${esc(entry.title || 'Évaluation')}</h3>
        <div class="meta-row">
          <span class="badge ${num(entry.percent) !== null && entry.percent >= 70 ? 'ok' : num(entry.percent) !== null && entry.percent >= 40 ? 'warn' : 'bad'}">
            ${num(entry.correct) === null ? '' : `${entry.correct}/${entry.total ?? '—'} · `}${num(entry.percent) === null ? '—' : `${Math.round(entry.percent)} %`}</span>
          <span class="badge">Indice expérimental ${num(entry.experimentalIndex) === null ? '—' : Math.round(entry.experimentalIndex)}</span>
          <span class="badge">${esc(KIND_LABELS[entry.kind] || entry.kind || 'Session')}</span>
          <span class="badge">Difficulté ${esc(difficultyLabel(entry))}</span>
          <span class="badge">${entry.mode === 'child' ? 'Enfant' : 'Adulte'}</span>
          ${num(entry.avgMs) !== null ? `<span class="badge">⏱ ${esc(formatDuration(entry.avgMs))}/question</span>` : ''}
        </div>
      </div>
      <div class="timeline-actions no-print">
        <label class="compare-check-label">
          <input type="checkbox" class="tracking-compare-check" value="${esc(entry.id)}" ${checked ? 'checked' : ''}>
          <span>Comparer</span>
        </label>
        <a class="btn small secondary" href="#/rapport/${esc(entry.id)}">Rapport</a>
      </div>
    </li>`;
    }).join('')}
  </ol>` : ''}
    ` }] : []),
    ...(selectedEntries.length === 2
      ? [{ id: 'comparaison', label: 'Comparaison', html: comparisonHTML(selectedEntries[0], selectedEntries[1], child) }]
      : []),
  ])}

  <div class="notice" style="margin-top:16px">
    <strong>${child ? 'À savoir :' : 'Avertissements :'}</strong> ${esc(normsNotice)}
    ${child
      ? ' Ton indice (0 à 100) sert juste à suivre tes progrès : ce n’est pas une note et pas un « QI ». Tes scores peuvent monter parce que les exercices deviennent familiers, ou baisser un jour de fatigue.'
      : ' L’indice expérimental (0-100) suit ta performance d’entraînement : ce n’est ni un QI, ni un âge mental, ni un diagnostic. Effet d’apprentissage, fatigue, difficulté et contexte influencent toutes les comparaisons de cette page.'}
    ${versionLabel ? `<br><span class="muted">${esc(versionLabel)}</span>` : ''}
  </div>`;

  /* ------------------------- Interactions ------------------------- */

  bindTabs(container);
  // Re-rendu (filtre, sélection…) : réactiver l'onglet où l'on était,
  // sinon tabsHTML repartirait toujours sur le premier panneau.
  // _activeTab ne vient que de rerender() ci-dessous (valeurs internes).
  if (['courbes', 'sessions', 'comparaison'].includes(_activeTab)) {
    const tabBtn = container.querySelector(
      `[data-tabs] [role="tab"][data-tab="${_activeTab}"]`,
    );
    if (tabBtn && tabBtn.getAttribute('aria-selected') !== 'true') tabBtn.click();
  }

  const rerender = (focusComparison = false) => {
    const activeTabBtn = container.querySelector(
      '[data-tabs] [role="tab"][aria-selected="true"]',
    );
    viewTracking(container, {
      navigate,
      // 2e session cochée : on bascule sur l'onglet Comparaison ;
      // sinon on reste sur l'onglet courant.
      _activeTab: focusComparison
        ? 'comparaison'
        : (activeTabBtn ? activeTabBtn.dataset.tab : undefined),
    });
    if (focusComparison) {
      const title = container.querySelector('#comparaison-titre');
      if (title) {
        title.focus({ preventScroll: false });
        title.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    }
  };

  const resetFilters = () => {
    state.filters = { from: '', to: '', kind: '', testId: '', domain: '', difficultyMode: '' };
    rerender();
  };

  const form = container.querySelector('#tracking-filters');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      state.filters = {
        from: container.querySelector('#filter-from').value,
        to: container.querySelector('#filter-to').value,
        kind: container.querySelector('#filter-kind').value,
        testId: container.querySelector('#filter-test').value,
        domain: container.querySelector('#filter-domain').value,
        difficultyMode: container.querySelector('#filter-difficulty').value,
      };
      if (state.filters.from && state.filters.to && state.filters.from > state.filters.to) {
        toast('La date de début est après la date de fin : aucun résultat possible.');
      }
      rerender();
    });
  }
  const resetBtn = container.querySelector('#btn-reset-filters');
  if (resetBtn) resetBtn.addEventListener('click', resetFilters);
  const resetEmptyBtn = container.querySelector('#btn-reset-filters-empty');
  if (resetEmptyBtn) resetEmptyBtn.addEventListener('click', resetFilters);

  const clearBtn = container.querySelector('#btn-clear-selection');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      state.selected = [];
      rerender();
    });
  }

  container.querySelectorAll('.tracking-compare-check').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const id = checkbox.value;
      if (checkbox.checked) {
        if (state.selected.length >= 2) {
          checkbox.checked = false;
          toast(child
            ? 'Tu peux comparer 2 parties à la fois.'
            : 'Deux sessions maximum pour la comparaison.');
          return;
        }
        state.selected = [...state.selected, id];
      } else {
        state.selected = state.selected.filter((x) => x !== id);
      }
      rerender(state.selected.length === 2);
    });
  });

  const printBtn = container.querySelector('#btn-print-tracking');
  if (printBtn) printBtn.addEventListener('click', () => window.print());
  void navigate;
}
