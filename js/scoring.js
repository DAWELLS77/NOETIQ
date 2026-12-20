// Correction des réponses et estimation de score.
// IMPORTANT : le score standard / percentile ci-dessous est une ESTIMATION
// D'ENTRAÎNEMENT générique, sans normes calibrées. Ce n'est pas un QI officiel.

export function normalizeText(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, ' ')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ARTICLES = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'd', 'l', 'au', 'aux', 'et']);

export function canonicalText(s) {
  const words = normalizeText(s).split(' ').filter(Boolean);
  const kept = words.filter((w) => !ARTICLES.has(w));
  // Réponse d'un seul mot qui est aussi un article (« L » pour une lettre
  // codée) : ne pas la vider, sinon elle devient impossible à valider.
  const base = kept.length ? kept : words;
  return base
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
    .join(' ');
}

export function editDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n];
}

export function textMatches(given, accepted) {
  const g = canonicalText(given);
  if (!g) return false;
  return accepted.some((acc) => {
    const a = canonicalText(acc);
    if (g === a) return true;
    // Une faute tolérée pour les mots d'au moins 5 lettres.
    return a.length >= 5 && editDistance(g, a) <= 1;
  });
}

// Accepte : virgule ou point décimal, espaces de milliers, fractions (3/4),
// suffixes d'unité (« 45 km », « 500 gourdes »), signe.
export function parseNumeric(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  let s = String(input ?? '').trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/[\s  ]/g, '');
  const frac = s.match(/^(-?\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)([a-z%€$]*)$/);
  if (frac) {
    const num = parseFloat(frac[1].replace(',', '.'));
    const den = parseFloat(frac[2].replace(',', '.'));
    return den === 0 ? null : num / den;
  }
  const m = s.match(/^(-?\d+(?:[.,]\d+)?)([a-z%€$]*)$/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

export function numericMatches(given, expected, tolerance = 0.01) {
  const v = parseNumeric(given);
  if (v === null || typeof expected !== 'number') return false;
  return Math.abs(v - expected) <= Math.max(tolerance, Math.abs(expected) * 0.001);
}

// question : instance de question (voir js/questions.js)
// answer   : réponse de l'utilisateur (index, tableau d'index, chaîne, nombre…)
export function checkAnswer(question, answer) {
  if (answer === null || answer === undefined || answer === '') return false;
  switch (question.type) {
    case 'mcq':
    case 'figure':
    case 'speed-choice':
      return Number(answer) === question.answer;
    case 'multi': {
      if (!Array.isArray(answer) || !Array.isArray(question.answer)) return false;
      const a = [...new Set(answer.map(Number))].sort((x, y) => x - y);
      const b = [...new Set(question.answer.map(Number))].sort((x, y) => x - y);
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    case 'numeric':
      return numericMatches(answer, question.answer, question.tolerance ?? 0.01);
    case 'text':
      return textMatches(answer, question.accepted || [question.answer]);
    case 'sequence': {
      // Mémorisation : comparaison chiffre/lettre par caractère, espaces ignorés.
      const clean = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      return clean(answer) === clean(question.answer);
    }
    case 'positions': {
      if (!Array.isArray(answer) || !Array.isArray(question.answer)) return false;
      const a = [...new Set(answer.map(Number))].sort((x, y) => x - y);
      const b = [...new Set(question.answer.map(Number))].sort((x, y) => x - y);
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    default:
      return false;
  }
}

export function describeAnswer(question, answer) {
  if (answer === null || answer === undefined || answer === '' ||
      (Array.isArray(answer) && answer.length === 0)) return 'Sans réponse';
  switch (question.type) {
    case 'mcq':
    case 'figure':
    case 'speed-choice': {
      const c = (question.choices || [])[Number(answer)];
      return c ? (c.label || `Choix ${String.fromCharCode(65 + Number(answer))}`) : String(answer);
    }
    case 'multi':
      return (Array.isArray(answer) ? answer : [])
        .map((i) => {
          const c = (question.choices || [])[Number(i)];
          return c ? (c.label || String(i)) : String(i);
        })
        .join(', ');
    case 'positions':
      return `${Array.isArray(answer) ? answer.length : 0} case(s) sélectionnée(s)`;
    default:
      return String(answer);
  }
}

export function describeCorrect(question) {
  switch (question.type) {
    case 'mcq':
    case 'figure':
    case 'speed-choice':
      return describeAnswer(question, question.answer);
    case 'multi':
      return describeAnswer(question, question.answer);
    case 'positions':
      return `${question.answer.length} case(s) à retrouver`;
    case 'text':
      return (question.accepted && question.accepted[0]) || String(question.answer);
    default:
      return String(question.answer) + (question.unit ? ` ${question.unit}` : '');
  }
}

export function summarize(questions, answers, responseMs = []) {
  // Les exercices d'entraînement (étape 15) sont exclus du scoring.
  const scored = questions
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => !q.practice);
  const details = scored.map(({ q, i }) => ({
    question: q,
    answer: answers[i] ?? null,
    correct: checkAnswer(q, answers[i]),
    responseMs: responseMs[i] ?? null,
  }));
  const correct = details.filter((d) => d.correct).length;
  const total = details.length;
  const proportion = total ? correct / total : 0;

  // Vitesse : rapportée séparément de la précision.
  const timed = details.filter((d) => typeof d.responseMs === 'number');
  const timedCorrect = timed.filter((d) => d.correct);
  const avg = (arr) => (arr.length ? arr.reduce((s, d) => s + d.responseMs, 0) / arr.length : null);
  const speed = {
    answered: timed.length,
    avgMs: avg(timed),
    avgCorrectMs: avg(timedCorrect),
    accuracy: timed.length ? timedCorrect.length / timed.length : null,
  };

  const profile = domainProfile(details);
  const totalMs = timed.reduce((sum, d) => sum + d.responseMs, 0);
  return {
    details,
    correct,
    wrong: total - correct,
    total,
    proportion,
    percent: total ? Math.round(proportion * 100) : 0,
    byLevel: indicators(details, (q) => q.level),
    bySubcategory: indicators(details, (q) => q.subcategory || q.category),
    pointsEarned: details.reduce((sum, d) => sum + (d.correct ? (d.question.points || 1) : 0), 0),
    pointsPossible: details.reduce((sum, d) => sum + (d.question.points || 1), 0),
    byCategory: indicators(details, (q) => q.category),
    byFamily: indicators(details, (q) => q.family),
    byDomain: indicators(details, domainOf),
    profile,
    strengths: strengthsAndWeaknesses(profile).strengths,
    toWork: strengthsAndWeaknesses(profile).toWork,
    speed,
    totalMs,
    avgMs: timed.length ? totalMs / timed.length : null,
    // Indice expérimental 0-100 (voir experimentalIndex) : pas un QI.
    experimentalIndex: experimentalIndex(details),
    standardScore: standardizedScore(),
  };
}

/* ---------- Étape 7 : profil cognitif en 6 domaines ---------- */

export const DOMAINS = [
  { id: 'logic', name: 'Raisonnement logique' },
  { id: 'numeric', name: 'Raisonnement numérique' },
  { id: 'verbal', name: 'Compréhension verbale' },
  { id: 'memory', name: 'Mémoire de travail' },
  { id: 'speed', name: 'Vitesse de traitement' },
  { id: 'spatial', name: 'Intelligence spatiale' },
];

export function domainOf(question) {
  if (question.domain) return question.domain;
  return { reasoning: 'logic', numeric: 'numeric', verbal: 'verbal', memory: 'memory', speed: 'speed' }[question.family] || 'logic';
}

// Indicateurs distincts par module/domaine/niveau : bonnes et mauvaises
// réponses, % de réussite, temps moyen et total de réponse.
export function indicators(details, keyFn) {
  const out = {};
  for (const d of details) {
    const key = keyFn(d.question);
    if (!key) continue;
    out[key] = out[key] || { correct: 0, wrong: 0, total: 0, totalMs: 0, timed: 0 };
    const b = out[key];
    b.total += 1;
    if (d.correct) b.correct += 1; else b.wrong += 1;
    if (typeof d.responseMs === 'number') { b.totalMs += d.responseMs; b.timed += 1; }
  }
  for (const b of Object.values(out)) {
    b.percent = b.total ? Math.round((b.correct / b.total) * 100) : 0;
    b.avgMs = b.timed ? b.totalMs / b.timed : null;
  }
  return out;
}

export function domainProfile(details) {
  const ind = indicators(details, domainOf);
  return DOMAINS.map((d) => ({
    ...d,
    ...(ind[d.id] || { correct: 0, wrong: 0, total: 0, totalMs: 0, timed: 0, percent: null, avgMs: null }),
  }));
}

export function strengthsAndWeaknesses(profile) {
  const tested = profile.filter((d) => d.total > 0);
  if (!tested.length) return { strengths: [], toWork: [] };
  const sorted = [...tested].sort((a, b) => b.percent - a.percent);
  const strengths = sorted.filter((d) => d.percent >= 70).slice(0, 2);
  const toWork = [...sorted].reverse().filter((d) => d.percent < 70).slice(0, 2);
  return { strengths, toWork };
}

/* ---------- Normes : architecture prévue, non calibrée ----------
   Pour intégrer ultérieurement des normes validées :
   NORMS = { version, source, byAgeBracket: { '18-29': { domainId:
     { mean, sd, reliability } } } }
   standardizedScore() convertira alors un score brut en score standard
   (moyenne 100, écart-type 15) avec intervalle de confiance calculé
   depuis la fidélité (reliability). Tant que NORMS est null, aucun
   score standard ni QI n'est produit : seul un indice de performance
   expérimental (0-100, = % de réussite pondéré par niveau) est affiché. */
export const NORMS = null;

export function standardizedScore(/* rawScore, domainId, ageBracket */) {
  if (!NORMS) return null; // normes non calibrées : pas de score standard
  return null; // implémentation future, voir commentaire ci-dessus
}

export function confidenceInterval(/* score, reliability */) {
  if (!NORMS) return null;
  return null;
}

// Indice de performance expérimental : % de réussite pondéré par la
// difficulté (Facile x1, Intermédiaire x1.25, Difficile x1.5, Expert x1.75).
// Ce n'est PAS un QI et ne doit jamais être présenté comme tel.
export function experimentalIndex(details) {
  const weights = { Facile: 1, 'Intermédiaire': 1.25, Difficile: 1.5, Expert: 1.75 };
  let earned = 0;
  let possible = 0;
  for (const d of details) {
    const w = weights[d.question.level] || 1;
    possible += w;
    if (d.correct) earned += w;
  }
  return possible ? Math.round((earned / possible) * 100) : 0;
}
