// Étape 16 : page « Profil cognitif » (#/profil-cognitif).
//
// Vue de synthèse sur l'ensemble des évaluations terminées (les
// entraînements kind==='training' sont exclus). Tout est relatif à
// soi-même : aucun score standardisé, percentile ou QI n'est affiché
// tant qu'aucune norme validée n'est intégrée (voir psychometrics.js).
// L'indice affiché est l'indice de performance expérimental 0-100.
//
// Les données viennent de tracking.js (aggregateProfile, regularity,
// chronological) et psychometrics.js (version de notation, statut des
// normes). Le code est défensif : formes de champs variables, valeurs
// manquantes et anciennes entrées d'historique sont tolérées.
import { esc, icon, tabsHTML, bindTabs } from './ui.js';
import { loadHistory, loadProfile } from './storage.js';
import { DOMAINS } from './scoring.js';
import { radarSVG } from './results.js';
import { formatDuration } from './timer.js';
import { ERROR_TYPES } from './analysis.js';
import {
  scoringVersionLabel, calibrationStatus,
  standardizedScore, percentile, confidenceInterval,
} from './psychometrics.js';
import { chronological, regularity, aggregateProfile } from './tracking.js';

/* ------------------------------------------------------------------ */
/* Petits utilitaires défensifs                                        */
/* ------------------------------------------------------------------ */

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const round = (v) => (num(v) === null ? null : Math.round(v));
const clamp100 = (v) => Math.max(0, Math.min(100, v));
const signed = (v) => (num(v) === null ? '—' : `${v > 0 ? '+' : ''}${Math.round(v)}`);

function safeCall(fn, fallback) {
  try {
    const out = fn();
    return out === undefined || out === null ? fallback : out;
  } catch {
    return fallback;
  }
}

function fmtDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? 'date inconnue'
    : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Normalise une collection qui peut être un tableau, un objet
// { clé: valeur } ou absente, en tableau d'objets portant leur clé.
function asList(collection, keyField = 'id') {
  if (Array.isArray(collection)) return collection.filter((x) => x && typeof x === 'object');
  if (collection && typeof collection === 'object') {
    return Object.entries(collection).map(([key, value]) => (
      value && typeof value === 'object'
        ? { [keyField]: key, ...value }
        : { [keyField]: key, value }
    ));
  }
  return [];
}

function domainName(id, fallback) {
  return (DOMAINS.find((d) => d.id === id) || {}).name || fallback || id || 'Domaine';
}

function errorName(id, fallback) {
  if (id === 'non-precise') return 'Type non précisé';
  return (ERROR_TYPES.find((t) => t.id === id) || {}).name || fallback || id || 'Autre';
}

// Une ligne d'indicateur normalisée (domaine, sous-catégorie…).
function normalizeIndicator(item, { idKeys, nameKeys, nameFn } = {}) {
  const id = idKeys.map((k) => item[k]).find((v) => typeof v === 'string' && v) || '';
  const rawName = nameKeys.map((k) => item[k]).find((v) => typeof v === 'string' && v);
  const correct = num(item.correct);
  const total = num(item.total) ?? num(item.count) ?? num(item.questions);
  const wrong = num(item.wrong) ?? (correct !== null && total !== null ? total - correct : null);
  let percent = num(item.percent);
  if (percent === null && correct !== null && total) percent = (correct / total) * 100;
  return {
    id,
    name: nameFn ? nameFn(id, rawName) : (rawName || id || '—'),
    correct, total, wrong,
    percent: percent === null ? null : clamp100(percent),
    avgMs: num(item.avgMs),
    delta: num(item.delta) ?? num(item.deltaPercent) ?? num(item.deltaFromMean)
      ?? num(item.ecart),
    reason: typeof item.reason === 'string' ? item.reason : '',
  };
}

function normalizeDomains(aggregate, entries) {
  const fromAggregate = asList(aggregate && aggregate.byDomain)
    .map((item) => normalizeIndicator(item, {
      idKeys: ['id', 'domain'], nameKeys: ['name', 'label'], nameFn: domainName,
    }));
  const byId = new Map(fromAggregate.filter((d) => d.id).map((d) => [d.id, d]));
  // Repli / complément : recalcul depuis les profils des sessions.
  if (!byId.size) {
    for (const entry of entries) {
      for (const p of asList(entry.profile)) {
        if (!p.id) continue;
        const cur = byId.get(p.id) || {
          id: p.id, name: domainName(p.id, p.name), correct: 0, total: 0, wrong: 0,
          percent: null, avgMs: null, delta: null, reason: '', _ms: 0, _timed: 0,
        };
        cur.correct += num(p.correct) || 0;
        cur.total += num(p.total) || 0;
        if (num(p.avgMs) !== null && num(p.total)) {
          cur._ms += p.avgMs * p.total;
          cur._timed += p.total;
        }
        byId.set(p.id, cur);
      }
    }
    for (const d of byId.values()) {
      d.wrong = d.total - d.correct;
      d.percent = d.total ? clamp100((d.correct / d.total) * 100) : null;
      d.avgMs = d._timed ? d._ms / d._timed : null;
      delete d._ms; delete d._timed;
    }
  }
  // Toujours les 6 domaines, dans l'ordre canonique.
  return DOMAINS.map((d) => byId.get(d.id) || {
    id: d.id, name: d.name, correct: null, total: 0, wrong: null,
    percent: null, avgMs: null, delta: null, reason: '',
  });
}

function normalizeSubcategories(aggregate, entries) {
  let list = asList(aggregate && aggregate.bySubcategory, 'name')
    .map((item) => normalizeIndicator(item, {
      idKeys: ['id'], nameKeys: ['name', 'subcategory', 'category', 'label'],
    }))
    .filter((s) => s.name && s.name !== '—');
  if (!list.length) {
    const buckets = new Map();
    for (const entry of entries) {
      for (const [name, ind] of Object.entries(entry.bySubcategory || {})) {
        if (!ind || typeof ind !== 'object') continue;
        const cur = buckets.get(name) || { name, correct: 0, total: 0, _ms: 0, _timed: 0 };
        cur.correct += num(ind.correct) || 0;
        cur.total += num(ind.total) || 0;
        if (num(ind.avgMs) !== null && num(ind.timed)) {
          cur._ms += ind.avgMs * ind.timed;
          cur._timed += ind.timed;
        }
        buckets.set(name, cur);
      }
    }
    list = [...buckets.values()].map((b) => ({
      id: '', name: b.name, correct: b.correct, total: b.total,
      wrong: b.total - b.correct,
      percent: b.total ? clamp100((b.correct / b.total) * 100) : null,
      avgMs: b._timed ? b._ms / b._timed : null, delta: null, reason: '',
    }));
  }
  return list
    .filter((s) => (s.total || 0) > 0)
    .sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101) || (b.total || 0) - (a.total || 0));
}

// Forces/faiblesses relatives : chaînes ou objets, normalisés en lignes.
function normalizeRelative(list, domains) {
  const out = [];
  for (const item of Array.isArray(list) ? list : asList(list)) {
    if (typeof item === 'string') {
      const found = domains.find((d) => d.id === item || d.name === item);
      out.push(found
        ? { name: found.name, percent: found.percent, delta: null, reason: '' }
        : { name: item, percent: null, delta: null, reason: '' });
    } else if (item && typeof item === 'object') {
      const row = normalizeIndicator(item, {
        idKeys: ['id', 'domain'], nameKeys: ['name', 'label', 'category', 'subcategory'],
        nameFn: (id, raw) => (id ? domainName(id, raw) : raw),
      });
      if (row.percent === null && row.id) {
        const found = domains.find((d) => d.id === row.id);
        if (found) row.percent = found.percent;
      }
      if (row.name && row.name !== '—') out.push(row);
    }
  }
  return out;
}

function normalizeDifficulties(list, subcategories) {
  const out = [];
  for (const item of Array.isArray(list) ? list : asList(list)) {
    if (typeof item === 'string') {
      const found = subcategories.find((s) => s.name === item);
      out.push(found
        ? { name: found.name, percent: found.percent, total: found.total, correct: found.correct, reason: '' }
        : { name: item, percent: null, total: null, correct: null, reason: '' });
    } else if (item && typeof item === 'object') {
      const row = normalizeIndicator(item, {
        idKeys: ['id', 'domain'],
        nameKeys: ['name', 'subcategory', 'category', 'label'],
        nameFn: (id, raw) => raw || (id ? domainName(id) : raw),
      });
      if (!row.reason && num(item.sessionsWeak) !== null) {
        row.reason = `Réussite faible sur ${item.sessionsWeak} session(s)${
          num(item.sessionsTested) !== null ? ` sur ${item.sessionsTested} où c’était testé` : ''}.`;
      }
      if (row.name && row.name !== '—') out.push(row);
    }
  }
  return out;
}

function normalizeErrors(aggregate, entries) {
  let list = asList(aggregate && aggregate.errorDistribution)
    .map((item) => {
      const id = item.id || item.type || item.errorType || '';
      const count = num(item.count) ?? num(item.value) ?? num(item.total);
      let share = num(item.sharePercent) ?? num(item.percent);
      if (share === null && num(item.share) !== null) {
        share = item.share <= 1 ? item.share * 100 : item.share;
      }
      return { id, name: errorName(id, item.name || item.label), count, share };
    })
    .filter((e) => e.count !== null && e.count > 0);
  if (!list.length) {
    // Repli : compter les types d'erreur dans les détails des sessions.
    const counts = new Map();
    for (const entry of entries) {
      for (const detail of Array.isArray(entry.details) ? entry.details : []) {
        if (!detail || detail.correct) continue;
        const id = detail.errorType || 'autre';
        counts.set(id, (counts.get(id) || 0) + 1);
      }
    }
    list = [...counts.entries()].map(([id, count]) => ({
      id, name: errorName(id), count, share: null,
    }));
  }
  const total = list.reduce((s, e) => s + e.count, 0);
  return list
    .map((e) => ({ ...e, share: e.share === null && total ? (e.count / total) * 100 : e.share }))
    .sort((a, b) => b.count - a.count);
}

/* ------------------------------------------------------------------ */
/* Graphiques SVG maison (viewBox contenus, lisibles sur mobile)       */
/* ------------------------------------------------------------------ */

function chartCard(title, svg, explanation) {
  return `<div class="card chart-card">
    <h3>${esc(title)}</h3>
    ${svg}
    <p class="muted chart-explain">${esc(explanation)}</p>
  </div>`;
}

// Barres horizontales : libellé au-dessus de chaque barre (lisible en
// petit écran), valeur à droite. items : [{label, value, display}]
function hBarsSVG(items, { max = 100, color = '#2563eb', ariaLabel = 'Graphique en barres' } = {}) {
  const W = 400;
  const rowH = 48;
  const H = Math.max(40, items.length * rowH + 8);
  const barX = 4;
  const barW = W - 76; // place pour la valeur à droite
  const rows = items.map((item, i) => {
    const y = 6 + i * rowH;
    const v = num(item.value);
    const w = v === null ? 0 : Math.max(0, Math.min(1, v / max)) * barW;
    const label = item.label.length > 42 ? `${item.label.slice(0, 41)}…` : item.label;
    return `<text x="${barX}" y="${y + 14}" font-size="14" font-weight="600" fill="var(--ink)">${esc(label)}</text>
    <rect x="${barX}" y="${y + 20}" width="${barW}" height="14" rx="7" fill="var(--line)"/>
    ${w > 0 ? `<rect x="${barX}" y="${y + 20}" width="${w.toFixed(1)}" height="14" rx="7" fill="${item.color || color}"><title>${esc(label)} : ${esc(item.display)}</title></rect>` : ''}
    <text x="${W - 4}" y="${y + 32}" text-anchor="end" font-size="14" font-weight="700" fill="var(--ink)">${esc(item.display)}</text>`;
  }).join('');
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ariaLabel)}">${rows}</svg>`;
}

// Histogramme de distribution des réussites par session (tranches de 20 pts).
function histogramSVG(percents, child) {
  const bins = [
    { label: '0-19 %', count: 0 }, { label: '20-39 %', count: 0 },
    { label: '40-59 %', count: 0 }, { label: '60-79 %', count: 0 },
    { label: '80-100 %', count: 0 },
  ];
  for (const p of percents) {
    if (num(p) === null) continue;
    bins[Math.min(4, Math.floor(clamp100(p) / 20))].count += 1;
  }
  const W = 400; const H = 240;
  const base = 200; const top = 34;
  const maxCount = Math.max(1, ...bins.map((b) => b.count));
  const slot = (W - 40) / bins.length;
  const barW = Math.min(52, slot - 14);
  const bars = bins.map((bin, i) => {
    const cx = 20 + slot * (i + 0.5);
    const h = (bin.count / maxCount) * (base - top);
    return `<rect x="${(cx - barW / 2).toFixed(1)}" y="${(base - h).toFixed(1)}" width="${barW}" height="${h.toFixed(1)}" rx="5" fill="#2563eb"><title>${esc(bin.label)} : ${bin.count} session(s)</title></rect>
    <text x="${cx}" y="${(base - h - 8).toFixed(1)}" text-anchor="middle" font-size="15" font-weight="700" fill="var(--ink)">${bin.count}</text>
    <text x="${cx}" y="${base + 22}" text-anchor="middle" font-size="13" fill="var(--muted)">${esc(bin.label)}</text>`;
  }).join('');
  const axisLabel = child ? 'Réussite à chaque partie' : 'Réussite par session';
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img"
    aria-label="Histogramme : nombre de sessions par tranche de réussite">
    <line x1="14" y1="${base}" x2="${W - 8}" y2="${base}" stroke="var(--line)" stroke-width="2"/>
    <text x="14" y="18" font-size="12" fill="var(--muted)">Nombre de sessions</text>
    ${bars}
    <text x="${W / 2}" y="${H - 2}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(axisLabel)}</text>
  </svg>`;
}

// Courbe d'évolution : réussite % et indice expérimental (échelle 0-100).
function evolutionSVG(points) {
  const W = 400; const H = 260;
  const left = 38; const right = W - 14; const top = 16; const base = 216;
  const x = (i) => (points.length <= 1
    ? (left + right) / 2
    : left + (i / (points.length - 1)) * (right - left));
  const y = (v) => base - (clamp100(v) / 100) * (base - top);
  const grid = [0, 25, 50, 75, 100].map((v) => `
    <line x1="${left}" y1="${y(v)}" x2="${right}" y2="${y(v)}" stroke="var(--line)" stroke-width="1.5"/>
    <text x="${left - 6}" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="var(--muted)">${v}</text>`).join('');
  const series = (key, color) => {
    const pts = points
      .map((p, i) => (num(p[key]) === null ? null : { cx: x(i), cy: y(p[key]), v: p[key] }))
      .filter(Boolean);
    if (!pts.length) return '';
    const line = pts.length > 1
      ? `<polyline points="${pts.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ')}"
          fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
      : '';
    const dots = pts.map((p) => `<circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="4.5" fill="${color}"><title>${esc(key === 'percent' ? 'Réussite' : 'Indice expérimental')} : ${Math.round(p.v)}${key === 'percent' ? ' %' : ' / 100'}</title></circle>`).join('');
    const lastPt = pts[pts.length - 1];
    const lastLabel = lastPt ? `<text x="${Math.min(lastPt.cx, W - 34).toFixed(1)}" y="${(lastPt.cy - 10).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="${color}">${Math.round(lastPt.v)}</text>` : '';
    return line + dots + lastLabel;
  };
  const first = points[0];
  const last = points[points.length - 1];
  const dateLabels = points.length > 1
    ? `<text x="${left}" y="${base + 24}" font-size="12" fill="var(--muted)">${esc(fmtDate(first.date))}</text>
       <text x="${right}" y="${base + 24}" text-anchor="end" font-size="12" fill="var(--muted)">${esc(fmtDate(last.date))}</text>`
    : `<text x="${(left + right) / 2}" y="${base + 24}" text-anchor="middle" font-size="12" fill="var(--muted)">${esc(fmtDate(first.date))}</text>`;
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img"
      aria-label="Courbe d’évolution de la réussite et de l’indice expérimental dans le temps">
      ${grid}
      ${series('percent', '#2563eb')}
      ${series('index', '#b45309')}
      ${dateLabels}
    </svg>
    <p class="chart-legend">
      <span><span class="legend-dot" style="background:#2563eb"></span>Réussite (%)</span>
      <span><span class="legend-dot" style="background:#b45309"></span>Indice expérimental (0-100)</span>
    </p>`;
}

/* ------------------------------------------------------------------ */
/* Vue                                                                 */
/* ------------------------------------------------------------------ */

export function viewCognitiveProfile(container, { navigate } = {}) {
  const profile = loadProfile();
  const child = profile.mode === 'child';
  const history = loadHistory();
  const evaluations = history.filter(
    (e) => e && typeof e === 'object' && e.kind !== 'training' && e.kind !== 'dual-task' && e.kind !== 'nonverbal',
  );
  const onlyTraining = !evaluations.length && history.length > 0;

  const versionLabel = safeCall(() => scoringVersionLabel(), '');
  const calibration = safeCall(() => calibrationStatus(), null) || {};
  const calibrated = calibration.calibrated === true;
  const normsNotice = calibrated
    ? (calibration.message || 'Des normes validées sont intégrées : les scores standardisés affichés reposent sur ces normes.')
    : `Score standardisé / percentile : indisponible faute de normes validées.${
      calibration.message ? ` ${calibration.message}` : ''}`;

  if (!evaluations.length) {
    container.innerHTML = `
    <h1>${child ? 'Mon profil' : 'Profil cognitif'}</h1>
    <div class="card empty">
      <div class="icon">${icon('brain', 40)}</div>
      <p><strong>${child
        ? 'Pas encore de partie terminée pour dessiner ton profil.'
        : 'Pas encore d’évaluation terminée pour construire ton profil.'}</strong><br>
      ${onlyTraining
        ? 'Les entraînements ne comptent pas ici : termine une évaluation pour voir ton profil.'
        : (child
          ? 'Termine une première évaluation et tu verras ici tes points forts et ce que tu peux encore entraîner.'
          : 'Termine une première évaluation : tu verras ici ton profil en 6 domaines, tes graphiques et ton évolution.')}</p>
      <a class="btn" href="#/tests">${child ? 'Choisir une évaluation' : 'Choisir une évaluation'}</a>
      ${child ? '' : '<p><a class="btn secondary" href="#/compte">Compte &amp; synchronisation (optionnel, adultes)</a></p>'}
    </div>
    <div class="notice" style="margin-top:16px">
      <strong>${child ? 'À savoir :' : 'Lecture honnête :'}</strong>
      ${esc(normsNotice)}
      ${child
        ? 'Ton score te compare seulement à toi-même, jamais aux autres enfants.'
        : 'Les performances présentées ici sont relatives à toi-même, jamais à une population de référence.'}
      ${versionLabel ? `<br><span class="muted">${esc(versionLabel)}</span>` : ''}
    </div>`;
    return;
  }

  const entries = safeCall(() => chronological(evaluations), null)
    || [...evaluations].sort((a, b) => new Date(a.date) - new Date(b.date));
  const aggregate = safeCall(() => aggregateProfile(entries), null) || {};
  const reg = safeCall(() => regularity(entries), null);

  const sessions = num(aggregate.sessions) ?? entries.length;
  const totalQuestions = num(aggregate.totalQuestions)
    ?? entries.reduce((s, e) => s + (num(e.total) || 0), 0);
  const correct = num(aggregate.correct)
    ?? entries.reduce((s, e) => s + (num(e.correct) || 0), 0);
  let percent = num(aggregate.percent);
  if (percent === null && totalQuestions) percent = (correct / totalQuestions) * 100;
  let accuracy = num(aggregate.accuracy);
  if (accuracy !== null && accuracy <= 1) accuracy *= 100;
  if (accuracy === null) accuracy = percent;

  const indices = entries.map((e) => num(e.experimentalIndex)).filter((v) => v !== null);
  const meanIndex = num(aggregate.meanIndex)
    ?? (indices.length ? indices.reduce((s, v) => s + v, 0) / indices.length : null);
  const lastEntry = entries[entries.length - 1];
  const lastIndex = num(lastEntry.experimentalIndex);

  let avgMs = num(aggregate.avgMs);
  if (avgMs === null) {
    const timed = entries.filter((e) => num(e.avgMs) !== null && num(e.total));
    const denom = timed.reduce((s, e) => s + e.total, 0);
    avgMs = denom ? timed.reduce((s, e) => s + e.avgMs * e.total, 0) / denom : null;
  }

  const domains = normalizeDomains(aggregate, entries);
  const testedDomains = domains.filter((d) => d.percent !== null && (d.total || 0) > 0);
  const subcategories = normalizeSubcategories(aggregate, entries);
  const errors = normalizeErrors(aggregate, entries);

  // Forces / faiblesses relatives : agrégat si fourni, sinon calcul
  // par rapport à sa propre moyenne de domaine (± 10 points).
  const ownMean = testedDomains.length
    ? testedDomains.reduce((s, d) => s + d.percent, 0) / testedDomains.length
    : null;
  let strengths = normalizeRelative(aggregate.relativeStrengths, domains);
  let weaknesses = normalizeRelative(aggregate.relativeWeaknesses, domains);
  if (!strengths.length && ownMean !== null) {
    strengths = testedDomains.filter((d) => d.percent >= ownMean + 10)
      .map((d) => ({ ...d, delta: d.percent - ownMean }));
  }
  if (!weaknesses.length && ownMean !== null) {
    weaknesses = testedDomains.filter((d) => d.percent <= ownMean - 10)
      .map((d) => ({ ...d, delta: d.percent - ownMean }));
  }

  let difficulties = normalizeDifficulties(aggregate.recurringDifficulties, subcategories);
  if (!difficulties.length) {
    difficulties = subcategories
      .filter((s) => (s.total || 0) >= 4 && s.percent !== null && s.percent < 60)
      .slice(0, 5);
  }

  const evolutionRaw = asList(aggregate.evolution);
  const evolution = (evolutionRaw.length ? evolutionRaw : entries).map((p) => ({
    date: p.date,
    percent: num(p.percent),
    index: num(p.index) ?? num(p.experimentalIndex),
    avgMs: num(p.avgMs),
  })).filter((p) => p.percent !== null || p.index !== null);

  const sd = reg ? num(reg.sdPercent) : null;
  const regLabel = reg && typeof reg.label === 'string' ? reg.label : '';
  const regularityText = sessions < 2 || sd === null
    ? (child
      ? 'Il faut au moins 2 parties pour voir si tes résultats se ressemblent.'
      : 'Il faut au moins 2 sessions pour mesurer la régularité de tes résultats.')
    : (child
      ? `Tes réussites bougent en général d’environ ${Math.round(sd)} points autour de ta moyenne${regLabel ? ` (${regLabel})` : ''}. Petit nombre = résultats qui se ressemblent ; grand nombre = résultats très différents d’une fois à l’autre.`
      : `Écart-type de la réussite : environ ${Math.round(sd)} points autour de ta moyenne${regLabel ? ` — ${regLabel}` : ''}. Un petit écart signifie des résultats proches d’une session à l’autre ; un grand écart, des résultats très variables (fatigue, difficulté ou contexte différents).`);

  // Scores standardisés par domaine : uniquement si des normes
  // validées existent ET que le calcul renvoie une valeur.
  const stdCell = (domain) => {
    if (!calibrated || domain.percent === null) return 'indisponible';
    const std = safeCall(
      () => standardizedScore(domain.percent, domain.id, profile.ageBracket || ''),
      null,
    );
    const value = std && typeof std === 'object' ? num(std.value) : num(std);
    if (value === null) return 'indisponible';
    const pct = safeCall(
      () => percentile(domain.percent, domain.id, profile.ageBracket || ''),
      null,
    );
    const ci = safeCall(
      () => confidenceInterval(domain.percent, domain.id, profile.ageBracket || ''),
      null,
    );
    let text = `${Math.round(value)}`;
    if (num(pct) !== null) text += ` · percentile ${Math.round(pct)}`;
    if (ci && num(ci.low) !== null && num(ci.high) !== null) {
      text += ` (IC ${Math.round(ci.low)}-${Math.round(ci.high)})`;
    }
    return text;
  };

  const radarProfile = domains.map((d) => ({
    id: d.id, name: d.name, total: d.total || 0, percent: round(d.percent),
  }));

  const relativeList = (list, emptyText) => (list.length
    ? `<ul class="relative-list">${list.map((item) => `<li>
        <strong>${esc(item.name)}</strong>
        ${item.percent !== null && item.percent !== undefined
          ? `<span class="muted">${Math.round(item.percent)} % de réussite${
            num(item.delta) !== null ? ` (${signed(item.delta)} pts par rapport à ta propre moyenne)` : ''}</span>`
          : ''}
        ${item.reason ? `<br><span class="muted">${esc(item.reason)}</span>` : ''}
      </li>`).join('')}</ul>`
    : `<p class="muted">${esc(emptyText)}</p>`);

  container.innerHTML = `
  <p class="no-print" style="display:flex;gap:10px;flex-wrap:wrap">
    <a class="btn secondary small" href="#/suivi">${icon('chart', 16)} Suivi dans le temps</a>
    <a class="btn secondary small" href="#/analyse">${icon('analysis', 16)} Analyse cognitive</a>
    ${child ? '' : `<a class="btn secondary small" href="#/compte">${icon('user', 16)} Compte &amp; synchronisation</a>`}
    <button type="button" class="btn small" id="btn-print-profile">🖨 Imprimer / PDF</button>
  </p>
  <h1>${child ? 'Mon profil' : 'Profil cognitif'}</h1>
  <p class="lead">${child
    ? `Voici ce que racontent tes ${sessions} évaluation(s) terminée(s). Tout te compare seulement à toi-même : ce n’est pas une note, et ça ne dit pas si tu es « fort » ou « faible » par rapport aux autres.`
    : `Synthèse de tes ${sessions} session(s) d’évaluation. Toutes les comparaisons sont relatives à toi-même (ta propre moyenne, tes sessions précédentes), jamais à une population de référence.`}
  ${profile.nickname ? `Profil de <strong>${esc(profile.nickname)}</strong>.` : ''}</p>

  ${tabsHTML('profil', 'Sections du profil cognitif', [
    { id: 'ensemble', label: 'Vue d’ensemble', html: `
  <div class="grid grid-4">
    <div class="card"><div class="stat-num">${meanIndex === null ? '—' : Math.round(meanIndex)}</div>
      <p class="muted">Indice de performance <strong>expérimental</strong> moyen (0-100).
      Ce n’est <strong>pas un QI</strong>.</p></div>
    <div class="card"><div class="stat-num">${lastIndex === null ? '—' : Math.round(lastIndex)}</div>
      <p class="muted">Indice expérimental de la dernière session<br>
      ${esc(lastEntry.title || 'Évaluation')} · ${esc(fmtDate(lastEntry.date))}</p></div>
    <div class="card"><div class="stat-num">${accuracy === null ? '—' : `${Math.round(accuracy)} %`}</div>
      <p class="muted">${child ? 'Bonnes réponses en tout' : 'Précision globale'}
      (${correct}/${totalQuestions})</p></div>
    <div class="card"><div class="stat-num">${avgMs === null ? '—' : esc(formatDuration(avgMs))}</div>
      <p class="muted">Temps moyen par question</p></div>
    <div class="card"><div class="stat-num">${sessions}</div>
      <p class="muted">${child ? 'Évaluations terminées' : 'Sessions d’évaluation'}</p></div>
    <div class="card"><div class="stat-num">${totalQuestions}</div>
      <p class="muted">Questions répondues au total</p></div>
    <div class="card"><div class="stat-num">${percent === null ? '—' : `${Math.round(percent)} %`}</div>
      <p class="muted">Réussite globale</p></div>
    <div class="card"><div class="stat-num">${sd === null ? '—' : `± ${Math.round(sd)} pts`}</div>
      <p class="muted">${child ? 'Tes résultats bougent de…' : 'Régularité (écart-type)'}</p></div>
  </div>
  <div class="card" style="margin-top:16px">
    <h3>${child ? 'Tes résultats se ressemblent-ils ?' : 'Régularité des résultats'}</h3>
    <p style="margin-bottom:0">${esc(regularityText)}
    ${reg && num(reg.min) !== null && num(reg.max) !== null
      ? `<span class="muted">Réussite la plus basse : ${Math.round(reg.min)} % · la plus haute : ${Math.round(reg.max)} %.</span>`
      : ''}</p>
  </div>
    ` },
    { id: 'graphiques', label: 'Graphiques', html: `
  <h2>${child ? 'Tes graphiques' : 'Graphiques'}</h2>
  <div class="grid grid-2">
    ${chartCard(
      child ? 'Tes 6 domaines' : 'Radar des 6 domaines',
      radarSVG(radarProfile, null, 340),
      child
        ? 'Chaque pointe montre ta réussite dans un domaine, sur toutes tes évaluations. Plus la forme est grande, plus tu as réussi de questions. Un domaine « non testé » n’a pas encore été essayé.'
        : 'Réussite cumulée par domaine sur l’ensemble des sessions. La forme décrit ton profil relatif : elle ne te situe par rapport à personne d’autre. Un domaine « non testé » n’a pas encore été couvert.',
    )}
    ${chartCard(
      child ? 'Tes réussites, partie par partie' : 'Distribution des réussites par session',
      histogramSVG(entries.map((e) => num(e.percent)), child),
      child
        ? 'Chaque barre compte combien de parties ont eu une réussite dans cette tranche. Par exemple, une barre de hauteur 3 sur « 60-79 % » veut dire 3 parties réussies entre 60 et 79 %.'
        : 'Nombre de sessions par tranche de réussite. Cela montre où se situent habituellement tes résultats, et si une session exceptionnelle (très haute ou très basse) fausse ta moyenne.',
    )}
    ${chartCard(
      child ? 'Ton évolution' : 'Évolution dans le temps',
      evolutionSVG(evolution),
      child
        ? 'Chaque point est une évaluation, de la plus ancienne à la plus récente. La ligne peut monter parce que tu progresses, mais aussi parce que les exercices deviennent familiers : c’est normal, et ça ne mesure pas ton intelligence.'
        : 'Réussite et indice expérimental session après session. Une hausse peut refléter un progrès réel, mais aussi l’effet d’apprentissage (familiarité avec les exercices), un jour de forme ou une difficulté différente : elle ne prouve pas un changement d’intelligence.',
    )}
    ${chartCard(
      child ? 'Comparer tes domaines' : 'Comparaison des domaines',
      hBarsSVG(
        [...testedDomains]
          .sort((a, b) => b.percent - a.percent)
          .map((d) => ({
            label: d.name, value: d.percent, display: `${Math.round(d.percent)} %`,
          })),
        { ariaLabel: 'Barres de réussite par domaine' },
      ) + (testedDomains.length < domains.length
        ? `<p class="muted">Non encore testé(s) : ${esc(domains.filter((d) => !testedDomains.includes(d)).map((d) => d.name).join(', '))}.</p>`
        : ''),
      child
        ? 'Les barres les plus longues sont les domaines où tu réussis le plus, par rapport à toi-même. Les plus courtes montrent où t’entraîner peut t’aider.'
        : 'Réussite cumulée par domaine, du plus élevé au plus bas. L’écart entre barres décrit ton profil relatif à toi-même, pas un classement par rapport à d’autres personnes.',
    )}
    ${errors.length ? chartCard(
      child ? 'Tes erreurs les plus fréquentes' : 'Répartition des erreurs',
      hBarsSVG(
        errors.map((e) => ({
          label: e.name,
          value: e.share,
          display: `${e.count} (${Math.round(e.share || 0)} %)`,
          color: '#b45309',
        })),
        { ariaLabel: 'Barres de répartition des types d’erreurs' },
      ),
      child
        ? 'Quand tu te trompes, voici le genre d’erreur qui revient le plus souvent. Ça aide à choisir quoi retravailler, sans te juger.'
        : 'Part de chaque type d’erreur parmi les erreurs classées (classification heuristique, voir Analyse cognitive). Utile pour cibler l’entraînement ; ce n’est pas un diagnostic.',
    ) : ''}
  </div>
    ` },
    { id: 'domaines', label: 'Domaines', html: `
  <div class="grid grid-2" style="margin-top:16px">
    <div class="card">
      <h3>${child ? 'Ce que tu réussis le mieux (par rapport à toi)' : 'Performance relative — domaines forts'}</h3>
      ${relativeList(strengths, child
        ? 'Aucun domaine ne ressort nettement pour le moment : ton profil est plutôt équilibré.'
        : 'Aucun domaine ne ressort nettement au-dessus de ta propre moyenne pour le moment.')}
    </div>
    <div class="card">
      <h3>${child ? 'Ce que tu peux encore entraîner' : 'Performance relative — domaines à travailler'}</h3>
      ${relativeList(weaknesses, child
        ? 'Aucun domaine ne ressort nettement en dessous pour le moment. Continue comme ça !'
        : 'Aucun domaine ne ressort nettement en dessous de ta propre moyenne pour le moment.')}
    </div>
  </div>
  <p class="muted">« Fort » et « à travailler » sont relatifs à ta propre moyenne
  ${ownMean === null ? '' : `(${Math.round(ownMean)} % sur les domaines testés)`} :
  ils ne comparent jamais à d’autres personnes.</p>

  <div class="card" style="margin-top:16px">
    <h3>${child ? 'Détail par domaine' : 'Résultats par domaine'}</h3>
    <div class="table-wrap"><table>
      <thead><tr><th>Domaine</th><th>Bonnes</th><th>Mauvaises</th><th>Réussite</th>
      <th>Temps moyen</th><th>Score standardisé</th></tr></thead>
      <tbody>${domains.map((d) => `<tr>
        <td><strong>${esc(d.name || 'Sous-catégorie')}</strong></td>
        <td>${d.total ? `${d.correct ?? '—'}/${d.total}` : 'non testé'}</td>
        <td>${d.wrong === null || d.wrong === undefined ? '—' : d.wrong}</td>
        <td>${d.percent === null ? '—' : `${Math.round(d.percent)} %`}</td>
        <td>${d.avgMs === null || d.avgMs === undefined ? '—' : esc(formatDuration(d.avgMs))}</td>
        <td>${esc(stdCell(d))}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    ${calibrated ? '' : `<p class="muted">${esc(normsNotice)}</p>`}
  </div>
    ` },
    { id: 'detail', label: 'Détail & difficultés', html: `
  ${subcategories.length ? `<div class="card" style="margin-top:16px">
    <h3>${child ? 'Détail par type d’exercice' : 'Résultats par sous-catégorie'}</h3>
    <p class="muted">${child
      ? 'Du type d’exercice le plus difficile pour toi au plus facile.'
      : 'Triées de la réussite la plus faible à la plus élevée. Les sous-catégories avec très peu de questions sont à lire avec prudence.'}</p>
    <div class="table-wrap"><table>
      <thead><tr><th>Sous-catégorie</th><th>Bonnes</th><th>Mauvaises</th><th>Réussite</th><th>Temps moyen</th></tr></thead>
      <tbody>${subcategories.map((s) => `<tr>
        <td><strong>${esc(s.name)}</strong></td>
        <td>${s.correct ?? '—'}/${s.total ?? '—'}</td>
        <td>${s.wrong === null || s.wrong === undefined ? '—' : s.wrong}</td>
        <td>${s.percent === null ? '—' : `${Math.round(s.percent)} %`}</td>
        <td>${s.avgMs === null || s.avgMs === undefined ? '—' : esc(formatDuration(s.avgMs))}</td>
      </tr>`).join('')}</tbody>
    </table></div>
  </div>` : ''}

  <div class="card" style="margin-top:16px">
    <h3>${child ? 'Ce qui revient souvent' : 'Difficultés récurrentes'}</h3>
    ${difficulties.length ? `<ul class="relative-list">${difficulties.map((d) => `<li>
      <strong>${esc(d.name)}</strong>
      ${d.percent !== null && d.percent !== undefined
        ? `<span class="muted">${Math.round(d.percent)} % de réussite${d.total ? ` sur ${d.total} question(s)` : ''}</span>`
        : ''}
      ${d.reason ? `<br><span class="muted">${esc(d.reason)}</span>` : ''}
    </li>`).join('')}</ul>
    <p class="muted">${child
      ? 'Ce sont les exercices où tu te trompes le plus souvent. Les retravailler doucement, sans te presser, est une bonne idée.'
      : 'Sous-catégories où les erreurs reviennent le plus. Un entraînement ciblé et régulier vaut mieux qu’une session intensive isolée.'}</p>`
    : `<p class="muted">${child
      ? 'Rien ne revient assez souvent pour le signaler. Beau travail !'
      : 'Aucune difficulté récurrente nette ne ressort de l’historique actuel.'}</p>`}
    <p class="no-print"><a class="btn secondary" href="#/analyse">Voir l’analyse des erreurs</a></p>
  </div>
    ` },
  ])}

  <div class="notice" style="margin-top:16px">
    <strong>${child ? 'À savoir :' : 'Avertissements :'}</strong>
    ${esc(normsNotice)}
    ${child
      ? ' Ton indice (0 à 100) sert juste à suivre tes progrès : ce n’est pas une note d’école et pas un « QI ». Tes résultats peuvent monter parce que les exercices deviennent familiers, ou baisser un jour de fatigue : c’est normal.'
      : ' L’indice expérimental (0-100, pondéré par difficulté) sert à suivre ta performance d’entraînement : ce n’est ni un QI, ni un âge mental, ni un diagnostic. Les scores évoluent aussi avec l’effet d’apprentissage (familiarité des exercices), la fatigue et le contexte du jour.'}
    ${versionLabel ? `<br><span class="muted">${esc(versionLabel)}</span>` : ''}
  </div>`;

  bindTabs(container);
  const printBtn = container.querySelector('#btn-print-profile');
  if (printBtn) printBtn.addEventListener('click', () => window.print());
  // navigate est fourni par le routeur ; les liens hash suffisent ici,
  // mais on garde la signature contractuelle de la vue.
  void navigate;
}
