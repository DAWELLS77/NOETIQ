// Étape 28 — Statistiques d'items (analyse des exercices), module PUR :
// sans DOM, sans localStorage, sans réseau. Il transforme l'historique
// local déjà présent (évaluations, et entraînement si l'appelant le
// fournit) en indicateurs par exercice : difficulté observée, temps,
// abandons, distribution des réponses et discrimination.
//
// Ce que ce module n'est PAS : une validation psychométrique. Les
// effectifs sont ceux d'un seul appareil (souvent une seule personne,
// avec effet d'apprentissage entre passations) ; les signalements sont
// des pistes de relecture pour l'auteur des exercices, pas des verdicts.
// Aucun QI, aucun percentile, aucun score standard n'est produit ici.
//
// Définitions (documentées, stables) :
// - presented : nombre d'occurrences de l'exercice dans les `details`
//   de l'historique fourni (les détails `practice: true`, entraînement
//   non noté intégré à une évaluation, sont exclus sauf option).
// - answered : occurrences avec une réponse donnée (`given` non vide
//   et différent de 'Sans réponse').
// - correct : occurrences réussies.
// - successRate : correct / presented (un abandon compte comme non
//   réussi, comme en analyse d'items classique ; le taux d'abandon est
//   rapporté séparément). null si presented = 0.
// - abandonRate : (presented - answered) / presented.
// - medianMs / meanMs : temps de réponse des occurrences RÉPONDUES
//   dont `responseMs` est un nombre fini ≥ 0 ; null si aucune.
// - distribution : comptage des libellés `given` (y compris
//   'Sans réponse'), triée par effectif décroissant puis libellé,
//   rate = count / presented.
// - discrimination : corrélation point-bisériale (Pearson) entre la
//   réussite à l'item (0/1) et le score du RESTE de la session
//   (proportion de bonnes réponses aux autres exercices de la même
//   entrée d'historique, occurrences du même exercice exclues).
//   null si moins de MIN_N_DISCRIMINATION paires exploitables, ou si
//   l'une des deux variables n'a aucune variance (ex. item toujours
//   réussi : la corrélation est indéfinie, pas nulle).
// - usage (loadQuestionUsage : {id:{seen,correct,lastSeenAt}}) :
//   compteurs d'utilisation cumulés, rapportés à part (usageSeen,
//   usageCorrect, lastSeenAt) sans jamais être additionnés à
//   l'historique (ils le recouvrent). Un exercice présent uniquement
//   dans l'usage (historique purgé) produit une ligne `source:
//   'usage-only'` avec presented = seen et les champs inconnus à null.

/** Effectif minimal avant tout signalement (sinon : informatif seul). */
export const MIN_PRESENTATIONS = 5;
/** Paires minimales pour calculer une discrimination. */
export const MIN_N_DISCRIMINATION = 10;

export const ITEM_STATS_DISCLAIMER =
  'Analyse automatique des exercices à partir des passations enregistrées ' +
  'sur cet appareil : ce n’est pas une validation psychométrique. Les ' +
  'effectifs locaux sont petits et souvent issus d’une seule personne ' +
  '(avec effet d’apprentissage) : les taux et signalements sont ' +
  'indicatifs, à confirmer sur un échantillon plus large avant de ' +
  'modifier ou retirer un exercice. Aucun QI ni percentile n’est calculé.';

/* Seuils des signalements — une seule source de vérité, documentée.
   Tous exigent presented ≥ MIN_PRESENTATIONS ; ceux fondés sur la
   discrimination exigent en plus une discrimination calculable
   (≥ MIN_N_DISCRIMINATION paires et variances non nulles). */
export const FLAG_THRESHOLDS = Object.freeze({
  tooEasyRate: 0.95, // réussite ≥ 95 %
  tooHardRate: 0.20, // réussite ≤ 20 % (proche/sous le hasard d'un QCM)
  ambiguousRateMin: 0.40, // réussite 40–60 % + discrimination négative
  ambiguousRateMax: 0.60,
  lowDiscriminationAbs: 0.10, // |r| < 0,10
  negativeDiscrimination: -0.20, // r ≤ −0,20
});

export const FLAG_DEFINITIONS = Object.freeze({
  'trop-facile': {
    label: 'Trop facile',
    severity: 'info',
    description: 'Réussite ≥ 95 % : l’exercice ne départage presque personne (peut rester utile en échauffement).',
  },
  'trop-difficile': {
    label: 'Trop difficile',
    severity: 'attention',
    description: 'Réussite ≤ 20 %, proche ou sous le hasard d’un QCM : difficulté excessive, consigne obscure ou erreur possible.',
  },
  'ambiguite-possible': {
    label: 'Ambiguïté possible',
    severity: 'attention',
    description: 'Un distracteur est choisi plus souvent que la bonne réponse, ou réussite de 40 à 60 % avec discrimination négative : énoncé ou choix peut-être ambigus.',
  },
  'peu-discriminante': {
    label: 'Peu discriminante',
    severity: 'info',
    description: 'Discrimination quasi nulle (|r| < 0,10) : réussir cet exercice ne dit presque rien du reste de la session.',
  },
  'erreur-possible': {
    label: 'Erreur possible',
    severity: 'alerte',
    description: 'Discrimination nettement négative (r ≤ −0,20) ou 0 % de réussite : vérifier en priorité la bonne réponse enregistrée et l’énoncé.',
  },
  'effectif-insuffisant': {
    label: 'Effectif insuffisant',
    severity: 'info',
    description: `Moins de ${MIN_PRESENTATIONS} présentations : aucun signalement n’est émis, les taux sont trop instables.`,
  },
});

const NO_ANSWER = 'Sans réponse';

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function str(v) {
  return typeof v === 'string' ? v : '';
}

function finiteOrNull(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function roundTo(v, decimals) {
  if (v === null || v === undefined) return null;
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}

function median(sorted) {
  const n = sorted.length;
  if (!n) return null;
  const mid = Math.floor(n / 2);
  return n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Corrélation de Pearson ; null si variance nulle d'un côté ou de l'autre.
function pearson(pairs) {
  const n = pairs.length;
  if (n < 2) return null;
  let sx = 0; let sy = 0;
  for (const [x, y] of pairs) { sx += x; sy += y; }
  const mx = sx / n; const my = sy / n;
  let sxy = 0; let sxx = 0; let syy = 0;
  for (const [x, y] of pairs) {
    const dx = x - mx; const dy = y - my;
    sxy += dx * dy; sxx += dx * dx; syy += dy * dy;
  }
  if (sxx === 0 || syy === 0) return null;
  const r = sxy / Math.sqrt(sxx * syy);
  // Bornage défensif contre les erreurs d'arrondi flottant.
  return Math.max(-1, Math.min(1, r));
}

function flag(id) {
  const def = FLAG_DEFINITIONS[id];
  return { id, label: def.label, severity: def.severity };
}

function computeFlags(stat, minPresentations) {
  const t = FLAG_THRESHOLDS;
  if (stat.presented < minPresentations) return [flag('effectif-insuffisant')];
  const flags = [];
  const sr = stat.successRate;
  const r = stat.discrimination;
  if (sr !== null && sr >= t.tooEasyRate) flags.push(flag('trop-facile'));
  if (sr !== null && sr <= t.tooHardRate) flags.push(flag('trop-difficile'));
  // Distracteur dominant : un libellé autre que la bonne réponse et
  // autre que l'abandon, choisi plus souvent que la bonne réponse.
  // correct > 0 : à 0 % de réussite, tout distracteur « domine »
  // trivialement ; ce cas relève déjà d'erreur-possible.
  const distractorDominant = stat.expected !== '' && stat.correct > 0
    && stat.distribution.some((d) => d.label !== stat.expected
      && d.label !== NO_ANSWER && d.count > stat.correct);
  const midRateNegative = sr !== null
    && sr >= t.ambiguousRateMin && sr <= t.ambiguousRateMax
    && r !== null && r < 0;
  if (distractorDominant || midRateNegative) flags.push(flag('ambiguite-possible'));
  if (r !== null && Math.abs(r) < t.lowDiscriminationAbs) {
    flags.push(flag('peu-discriminante'));
  }
  if ((r !== null && r <= t.negativeDiscrimination) || sr === 0) {
    flags.push(flag('erreur-possible'));
  }
  return flags;
}

/**
 * Statistiques par exercice, triées par présentations décroissantes
 * (puis identifiant, pour un ordre stable).
 *
 * @param {Array} history Entrées d'historique (details au format NOETIQ).
 * @param {object} usage Compteurs loadQuestionUsage() (optionnel).
 * @param {object} options { minPresentations, minDiscriminationN,
 *   includePractice } — seuils surchargeables (tests, exploration).
 */
export function computeItemStats(history = [], usage = {}, options = {}) {
  const minPresentations = Number.isInteger(options.minPresentations)
    && options.minPresentations > 0 ? options.minPresentations : MIN_PRESENTATIONS;
  const minDiscriminationN = Number.isInteger(options.minDiscriminationN)
    && options.minDiscriminationN > 1 ? options.minDiscriminationN : MIN_N_DISCRIMINATION;
  const includePractice = options.includePractice === true;

  const byId = new Map();
  const blank = (id) => ({
    id, prompt: '', family: '', domain: '', level: '', category: '',
    subcategory: '', expected: '', presented: 0, answered: 0, correct: 0,
    times: [], labels: new Map(), pairs: [], metaDate: null, seenMeta: false,
  });

  const entries = Array.isArray(history) ? history : [];
  for (const entry of entries) {
    if (!isPlainObject(entry) || !Array.isArray(entry.details)) continue;
    const details = entry.details.filter((d) => isPlainObject(d)
      && typeof d.questionId === 'string' && d.questionId !== ''
      && (includePractice || d.practice !== true));
    const entryDate = typeof entry.date === 'string' ? Date.parse(entry.date) : NaN;
    // Totaux de session pour le score « reste de la session ».
    const sessionCorrect = details.reduce((s, d) => s + (d.correct === true ? 1 : 0), 0);
    const perIdInSession = new Map();
    for (const d of details) {
      const agg = perIdInSession.get(d.questionId) || { n: 0, correct: 0 };
      agg.n += 1;
      if (d.correct === true) agg.correct += 1;
      perIdInSession.set(d.questionId, agg);
    }

    for (const d of details) {
      let stat = byId.get(d.questionId);
      if (!stat) { stat = blank(d.questionId); byId.set(d.questionId, stat); }
      stat.presented += 1;
      const given = str(d.given);
      const answered = given !== '' && given !== NO_ANSWER;
      if (answered) stat.answered += 1;
      if (d.correct === true) stat.correct += 1;
      const ms = finiteOrNull(d.responseMs);
      if (answered && ms !== null && ms >= 0) stat.times.push(ms);
      const label = given === '' ? NO_ANSWER : given;
      stat.labels.set(label, (stat.labels.get(label) || 0) + 1);
      // Métadonnées du dernier passage connu (date d'entrée la plus
      // récente ; à dates illisibles, première occurrence rencontrée —
      // l'historique NOETIQ est stocké du plus récent au plus ancien).
      const newer = !stat.seenMeta
        || (Number.isFinite(entryDate)
          && (stat.metaDate === null || entryDate > stat.metaDate));
      // Champ par champ : un détail récent incomplet n'efface pas la
      // dernière valeur connue, et un champ encore vide est rempli par
      // n'importe quelle occurrence (historique non trié toléré).
      for (const field of ['prompt', 'family', 'domain', 'level',
        'category', 'subcategory', 'expected']) {
        if (str(d[field]) !== '' && (newer || stat[field] === '')) {
          stat[field] = str(d[field]);
        }
      }
      if (newer) {
        stat.seenMeta = true;
        stat.metaDate = Number.isFinite(entryDate) ? entryDate : stat.metaDate;
      }
      // Paire (réussite item, score du reste) pour la discrimination.
      const same = perIdInSession.get(d.questionId);
      const restTotal = details.length - same.n;
      if (restTotal > 0) {
        const restCorrect = sessionCorrect - same.correct;
        stat.pairs.push([d.correct === true ? 1 : 0, restCorrect / restTotal]);
      }
    }
  }

  const usageMap = isPlainObject(usage) ? usage : {};
  const results = [];
  for (const stat of byId.values()) {
    const times = [...stat.times].sort((a, b) => a - b);
    const discrimination = stat.pairs.length >= minDiscriminationN
      ? pearson(stat.pairs) : null;
    const u = isPlainObject(usageMap[stat.id]) ? usageMap[stat.id] : null;
    const out = {
      id: stat.id,
      prompt: stat.prompt,
      family: stat.family,
      domain: stat.domain,
      level: stat.level,
      category: stat.category,
      subcategory: stat.subcategory,
      expected: stat.expected,
      source: 'history',
      presented: stat.presented,
      answered: stat.answered,
      correct: stat.correct,
      successRate: stat.presented ? stat.correct / stat.presented : null,
      medianMs: median(times),
      meanMs: times.length ? times.reduce((s, v) => s + v, 0) / times.length : null,
      abandonRate: stat.presented
        ? (stat.presented - stat.answered) / stat.presented : null,
      distribution: [...stat.labels.entries()]
        .map(([label, count]) => ({
          label, count, rate: stat.presented ? count / stat.presented : null,
        }))
        .sort((a, b) => b.count - a.count
          || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)),
      discrimination,
      discriminationN: stat.pairs.length,
      usageSeen: u && Number.isFinite(u.seen) ? u.seen : null,
      usageCorrect: u && Number.isFinite(u.correct) ? u.correct : null,
      lastSeenAt: u && typeof u.lastSeenAt === 'string' ? u.lastSeenAt : null,
      flags: [],
    };
    out.flags = computeFlags(out, minPresentations);
    results.push(out);
  }

  // Exercices connus de l'usage seul (historique purgé ou autre
  // source) : présentations/réussites cumulées, le reste inconnu.
  for (const [id, u] of Object.entries(usageMap)) {
    if (byId.has(id) || !isPlainObject(u)) continue;
    const seen = Number.isFinite(u.seen) ? Math.max(0, Math.round(u.seen)) : 0;
    if (!seen) continue;
    const correct = Number.isFinite(u.correct)
      ? Math.min(seen, Math.max(0, Math.round(u.correct))) : 0;
    const out = {
      id, prompt: '', family: '', domain: '', level: '', category: '',
      subcategory: '', expected: '', source: 'usage-only',
      presented: seen, answered: null, correct,
      successRate: seen ? correct / seen : null,
      medianMs: null, meanMs: null, abandonRate: null,
      distribution: [], discrimination: null, discriminationN: 0,
      usageSeen: seen, usageCorrect: correct,
      lastSeenAt: typeof u.lastSeenAt === 'string' ? u.lastSeenAt : null,
      flags: [],
    };
    out.flags = computeFlags(out, minPresentations);
    results.push(out);
  }

  results.sort((a, b) => b.presented - a.presented
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return results;
}

/** Compteurs globaux + listes d'identifiants par signalement/domaine. */
export function summarizeItemStats(stats = []) {
  const list = Array.isArray(stats) ? stats : [];
  const byFlag = {};
  for (const id of Object.keys(FLAG_DEFINITIONS)) byFlag[id] = { count: 0, ids: [] };
  const byDomain = {};
  let presented = 0; let answered = 0; let correct = 0; let flagged = 0;
  for (const s of list) {
    presented += s.presented || 0;
    answered += s.answered || 0;
    correct += s.correct || 0;
    const realFlags = (s.flags || []).filter((f) => f.id !== 'effectif-insuffisant');
    if (realFlags.length) flagged += 1;
    for (const f of s.flags || []) {
      if (!byFlag[f.id]) byFlag[f.id] = { count: 0, ids: [] };
      byFlag[f.id].count += 1;
      byFlag[f.id].ids.push(s.id);
    }
    const domain = s.domain || '(inconnu)';
    byDomain[domain] = byDomain[domain]
      || { items: 0, presented: 0, correct: 0, successRate: null };
    byDomain[domain].items += 1;
    byDomain[domain].presented += s.presented || 0;
    byDomain[domain].correct += s.correct || 0;
  }
  for (const d of Object.values(byDomain)) {
    d.successRate = d.presented ? d.correct / d.presented : null;
  }
  return {
    totalItems: list.length,
    totalPresented: presented,
    totalAnswered: answered,
    totalCorrect: correct,
    overallSuccessRate: presented ? correct / presented : null,
    flaggedItems: flagged,
    insufficientItems: byFlag['effectif-insuffisant'].count,
    byFlag,
    byDomain,
  };
}

/* ---------- Export anonymisé (même esprit que js/pilot-export.js) ----------
   Construction par liste blanche, champ par champ. Décisions :
   - prompt EXCLU : l'identifiant d'exercice suffit à retrouver
     l'énoncé dans la banque ; certains énoncés générés embarquent des
     prénoms/contextes, et l'export pilote exclut déjà `prompt`.
   - aucun pseudonyme, aucune date de session, aucune réponse
     individuelle : uniquement des agrégats par exercice.
   - distribution : libellés de choix agrégés, mais un libellé rare
     (count < 3, hors bonne réponse et « Sans réponse ») peut être une
     réponse libre tapée par la personne ; ces libellés sont regroupés
     sous « autres réponses (regroupées) » pour ne pas exporter une
     réponse individuelle déguisée en agrégat.
   - lastSeenAt exclu (date d'activité personnelle) ; generatedAt est
     la date de production du fichier, pas une date de passation. */
const RARE_LABEL_MIN = 3;
const GROUPED_LABEL = 'autres réponses (regroupées)';

function anonymizedDistribution(stat) {
  const out = [];
  let grouped = 0;
  for (const d of stat.distribution || []) {
    const keep = d.count >= RARE_LABEL_MIN
      || d.label === stat.expected || d.label === NO_ANSWER;
    if (keep) out.push({ label: d.label, count: d.count, rate: roundTo(d.rate, 4) });
    else grouped += d.count;
  }
  if (grouped > 0) {
    out.push({
      label: GROUPED_LABEL, count: grouped,
      rate: stat.presented ? roundTo(grouped / stat.presented, 4) : null,
    });
  }
  return out;
}

export function buildAnonymizedStatsExport(stats = []) {
  const list = Array.isArray(stats) ? stats : [];
  return {
    app: 'NOETIQ',
    kind: 'item-statistics',
    version: 1,
    generatedAt: new Date().toISOString(),
    disclaimer: ITEM_STATS_DISCLAIMER,
    thresholds: {
      minPresentations: MIN_PRESENTATIONS,
      minDiscriminationN: MIN_N_DISCRIMINATION,
      ...FLAG_THRESHOLDS,
    },
    summary: summarizeItemStats(list),
    items: list.map((s) => ({
      id: s.id,
      family: s.family || null,
      domain: s.domain || null,
      level: s.level || null,
      category: s.category || null,
      subcategory: s.subcategory || null,
      source: s.source || 'history',
      presented: s.presented,
      answered: s.answered,
      correct: s.correct,
      successRate: roundTo(s.successRate, 4),
      medianMs: s.medianMs === null ? null : Math.round(s.medianMs),
      meanMs: s.meanMs === null ? null : Math.round(s.meanMs),
      abandonRate: roundTo(s.abandonRate, 4),
      distribution: anonymizedDistribution(s),
      discrimination: roundTo(s.discrimination, 4),
      discriminationN: s.discriminationN || 0,
      flags: (s.flags || []).map((f) => f.id),
    })),
  };
}

/* CSV anonymisé : mêmes champs que l'export JSON, sans prompt ni
   distribution (les libellés restent dans le JSON agrégé). Séparateur
   ';' (Excel FR) ; l'appelant ajoute le BOM UTF-8 au Blob. Les taux
   sont des proportions 0..1 au point décimal, pour les scripts.
   Anti-injection de formule : préfixe apostrophe si la cellule
   commence (après espaces éventuels) par = + - @, tabulation ou CR. */
function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (/^\s*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function statsToCSV(stats = []) {
  const list = Array.isArray(stats) ? stats : [];
  const header = [
    'id', 'family', 'domain', 'level', 'category', 'subcategory', 'source',
    'presented', 'answered', 'correct', 'success_rate', 'median_ms',
    'mean_ms', 'abandon_rate', 'discrimination', 'discrimination_n', 'flags',
  ];
  const lines = [header.join(';')];
  for (const s of list) {
    lines.push([
      s.id, s.family, s.domain, s.level, s.category, s.subcategory,
      s.source || 'history', s.presented, s.answered, s.correct,
      roundTo(s.successRate, 4),
      s.medianMs === null ? null : Math.round(s.medianMs),
      s.meanMs === null ? null : Math.round(s.meanMs),
      roundTo(s.abandonRate, 4),
      roundTo(s.discrimination, 4), s.discriminationN || 0,
      (s.flags || []).map((f) => f.id).join(','),
    ].map(csvCell).join(';'));
  }
  return lines.join('\r\n') + '\r\n';
}
