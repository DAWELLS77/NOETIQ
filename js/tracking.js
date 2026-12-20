// Étape 18 : suivi longitudinal (module pur, sans DOM).
// Étape 16 : aggregateProfile() fournit le profil agrégé multi-sessions.
//
// Entrées d'historique acceptées (format actuel et ancien mélangés) :
//   { id, date, testId, title, kind, mode: 'adult'|'child', total,
//     correct, wrong, percent, experimentalIndex,
//     byDomain: { <domainId>: { correct, wrong, total, percent, avgMs } },
//     bySubcategory: { <nom>: { correct, wrong, total, percent, avgMs } },
//     profile: [{ id, name, correct, wrong, total, percent, avgMs }],
//     speed: { avgMs, accuracy }, avgMs,
//     difficultyMode: 'standard'|'adaptive'|'expert',
//     details: [{ questionId, domain, subcategory, correct, responseMs,
//                 errorType? }],
//     source?, scoringVersion?, totalMs? }
// Les anciennes entrées peuvent ne pas avoir difficultyMode,
// bySubcategory, details, source ni scoringVersion : chaque fonction
// dégrade proprement (champ absent = inconnu, jamais inventé ; en
// particulier un scoringVersion absent vaut « ancienne version » dans
// comparabilityWarnings). Depuis l'étape 21, chaque entrée porte
// aussi `accessibility` (réglages pendant la passation, voir
// js/settings.js) : des réglages différents — ou inconnus pour une
// ancienne entrée — déclenchent un avertissement de comparabilité.
//
// RÈGLES NON NÉGOCIABLES : indice expérimental 0-100 uniquement, jamais
// de QI/percentile/âge mental/score clinique ; une hausse de score
// n'est jamais interprétée comme une hausse de QI (effet
// d'apprentissage, familiarité, fatigue, conditions de passation).
//
// Conventions :
//   - percent / index : 0-100 ; accuracy : fraction 0-1 dans
//     aggregateProfile (comme speed.accuracy de js/scoring.js), mais
//     série 0-100 dans multiCompare (échelle commune des graphiques) ;
//   - les fonctions ne mutent jamais l'historique reçu ;
//   - aggregateProfile exclut les entrées kind 'training'
//     (séparation entraînement/évaluation). Les autres fonctions
//     travaillent sur les entrées telles que fournies : filtrer avant
//     l'appel si l'entraînement doit être écarté (filterHistory).

import { DOMAINS } from './scoring.js';
import { accessibilityDifferences } from './settings.js';

export const TRACKING_DISCLAIMER =
  "Suivi d'entraînement : les variations de score entre sessions " +
  "reflètent d'abord l'apprentissage, la familiarité avec les exercices, " +
  "la fatigue et les conditions de passation. Elles ne mesurent ni un " +
  "QI ni une variation d'intelligence.";

// Seuils documentés (voir chaque fonction) :
export const RELATIVE_GAP_POINTS = 8; // forces/faiblesses relatives
export const RECURRING_WEAK_PERCENT = 60; // session « faible » récurrente
export const TOTAL_RATIO_WARNING = 1.5; // totaux « très différents »
export const DURATION_RATIO_WARNING = 2; // durées « très différentes »

const DOMAIN_NAME = Object.fromEntries(DOMAINS.map((d) => [d.id, d.name]));

/* ------------------------------------------------------------------ */
/* Petits utilitaires purs                                             */
/* ------------------------------------------------------------------ */

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function percentOf(correct, total) {
  return total > 0 ? Math.round((correct / total) * 100) : null;
}

function entriesOf(history) {
  return (Array.isArray(history) ? history : []).filter(isPlainObject);
}

function entryTime(entry) {
  const t = entry ? Date.parse(entry.date) : NaN;
  return Number.isFinite(t) ? t : null;
}

function entryPercent(entry) {
  if (isFiniteNumber(entry.percent)) return entry.percent;
  if (isFiniteNumber(entry.correct) && isFiniteNumber(entry.total) && entry.total > 0) {
    return percentOf(entry.correct, entry.total);
  }
  const details = Array.isArray(entry.details) ? entry.details : [];
  if (details.length) {
    return percentOf(details.filter((d) => d && d.correct === true).length, details.length);
  }
  return null;
}

function entryIndex(entry) {
  return isFiniteNumber(entry.experimentalIndex) ? entry.experimentalIndex : null;
}

function entryAvgMs(entry) {
  if (isFiniteNumber(entry.avgMs)) return entry.avgMs;
  if (isPlainObject(entry.speed) && isFiniteNumber(entry.speed.avgMs)) return entry.speed.avgMs;
  const timed = (Array.isArray(entry.details) ? entry.details : [])
    .filter((d) => d && isFiniteNumber(d.responseMs));
  if (timed.length) {
    return timed.reduce((s, d) => s + d.responseMs, 0) / timed.length;
  }
  return null;
}

function entryTotal(entry) {
  if (isFiniteNumber(entry.total)) return entry.total;
  if (Array.isArray(entry.details) && entry.details.length) return entry.details.length;
  return null;
}

function entryCorrect(entry) {
  if (isFiniteNumber(entry.correct)) return entry.correct;
  const details = Array.isArray(entry.details) ? entry.details : [];
  if (details.length) return details.filter((d) => d && d.correct === true).length;
  const total = entryTotal(entry);
  if (total !== null && isFiniteNumber(entry.wrong)) return total - entry.wrong;
  return null;
}

// Durée totale estimée : totalMs stocké, sinon avgMs x total, sinon
// somme des responseMs des détails. Null si rien d'exploitable.
function entryDurationMs(entry) {
  if (isFiniteNumber(entry.totalMs) && entry.totalMs > 0) return entry.totalMs;
  const avg = entryAvgMs(entry);
  const total = entryTotal(entry);
  if (avg !== null && total) return avg * total;
  const timed = (Array.isArray(entry.details) ? entry.details : [])
    .filter((d) => d && isFiniteNumber(d.responseMs));
  if (timed.length) return timed.reduce((s, d) => s + d.responseMs, 0);
  return null;
}

// Statistiques par domaine d'une entrée : byDomain/profile font foi,
// details complète les domaines absents des agrégats stockés.
// Renvoie une Map domainId -> { correct, wrong, total, percent, avgMs,
// timedMs, timedCount } (timed* pour les moyennes pondérées).
function domainStats(entry) {
  const stats = new Map();
  const ensure = (id) => {
    if (!stats.has(id)) {
      stats.set(id, {
        correct: 0, wrong: 0, total: 0, percent: null, avgMs: null,
        timedMs: 0, timedCount: 0, stored: false,
      });
    }
    return stats.get(id);
  };
  for (const detail of Array.isArray(entry.details) ? entry.details : []) {
    if (!isPlainObject(detail) || !DOMAIN_NAME[detail.domain]) continue;
    const s = ensure(detail.domain);
    s.total += 1;
    if (detail.correct === true) s.correct += 1;
    else s.wrong += 1;
    if (isFiniteNumber(detail.responseMs)) {
      s.timedMs += detail.responseMs;
      s.timedCount += 1;
    }
  }
  const storedList = [];
  if (Array.isArray(entry.profile)) {
    for (const p of entry.profile) if (p && DOMAIN_NAME[p.id]) storedList.push([p.id, p]);
  }
  if (isPlainObject(entry.byDomain)) {
    for (const [id, v] of Object.entries(entry.byDomain)) {
      if (DOMAIN_NAME[id] && isPlainObject(v)) storedList.push([id, v]);
    }
  }
  for (const [id, v] of storedList) {
    const s = ensure(id);
    if (isFiniteNumber(v.correct)) s.correct = v.correct;
    if (isFiniteNumber(v.total)) s.total = v.total;
    s.wrong = isFiniteNumber(v.wrong) ? v.wrong : Math.max(0, s.total - s.correct);
    if (isFiniteNumber(v.percent)) s.percent = v.percent;
    if (isFiniteNumber(v.avgMs)) s.avgMs = v.avgMs;
    s.stored = true;
  }
  for (const s of stats.values()) {
    if (s.percent === null) s.percent = percentOf(s.correct, s.total);
    if (s.avgMs === null && s.timedCount) s.avgMs = s.timedMs / s.timedCount;
  }
  return stats;
}

// Statistiques par sous-catégorie : bySubcategory fait foi, details
// complète. Même forme que domainStats, clé = nom de sous-catégorie.
function subcategoryStats(entry) {
  const stats = new Map();
  const ensure = (name) => {
    if (!stats.has(name)) {
      stats.set(name, {
        correct: 0, wrong: 0, total: 0, percent: null, avgMs: null,
        timedMs: 0, timedCount: 0,
      });
    }
    return stats.get(name);
  };
  for (const detail of Array.isArray(entry.details) ? entry.details : []) {
    if (!isPlainObject(detail)) continue;
    const name = typeof detail.subcategory === 'string' && detail.subcategory
      ? detail.subcategory
      : null;
    if (!name) continue;
    const s = ensure(name);
    s.total += 1;
    if (detail.correct === true) s.correct += 1;
    else s.wrong += 1;
    if (isFiniteNumber(detail.responseMs)) {
      s.timedMs += detail.responseMs;
      s.timedCount += 1;
    }
  }
  if (isPlainObject(entry.bySubcategory)) {
    for (const [name, v] of Object.entries(entry.bySubcategory)) {
      if (!isPlainObject(v)) continue;
      const s = ensure(name);
      if (isFiniteNumber(v.correct)) s.correct = v.correct;
      if (isFiniteNumber(v.total)) s.total = v.total;
      s.wrong = isFiniteNumber(v.wrong) ? v.wrong : Math.max(0, s.total - s.correct);
      if (isFiniteNumber(v.percent)) s.percent = v.percent;
      if (isFiniteNumber(v.avgMs)) s.avgMs = v.avgMs;
    }
  }
  for (const s of stats.values()) {
    if (s.percent === null) s.percent = percentOf(s.correct, s.total);
    if (s.avgMs === null && s.timedCount) s.avgMs = s.timedMs / s.timedCount;
  }
  return stats;
}

/* ------------------------------------------------------------------ */
/* Tri et filtrage                                                     */
/* ------------------------------------------------------------------ */

/**
 * Copie triée de la plus ancienne à la plus récente (tri stable : à
 * date égale ou illisible, l'ordre d'origine est conservé). Ne mute
 * pas l'historique reçu.
 */
export function chronological(history) {
  return entriesOf(history)
    .map((entry, index) => ({ entry, index, time: entryTime(entry) }))
    .sort((a, b) => {
      if (a.time !== null && b.time !== null && a.time !== b.time) return a.time - b.time;
      return a.index - b.index;
    })
    .map((x) => x.entry);
}

function boundTime(value) {
  if (value === undefined || value === null) return null;
  const t = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(t) ? t : null;
}

function matchesFilter(actual, wanted) {
  if (wanted === undefined || wanted === null) return true;
  if (Array.isArray(wanted)) return wanted.includes(actual);
  return actual === wanted;
}

/**
 * Filtre l'historique (ordre d'entrée conservé). Critères optionnels,
 * combinés en ET ; chacun accepte une valeur ou un tableau de valeurs :
 *   from / to     bornes de date incluses (chaîne ISO, Date ou timestamp) ;
 *                 une entrée à date illisible est exclue si une borne
 *                 est fournie ;
 *   kind, testId, difficultyMode, mode, source : égalité stricte
 *                 (champ absent dans une ancienne entrée = pas de
 *                 correspondance, ex. difficultyMode inconnu ne vaut
 *                 pas 'standard') ;
 *   domain        ne garde que les entrées ayant testé ce domaine
 *                 (total > 0 dans byDomain/profile/details).
 */
export function filterHistory(history, filters = {}) {
  const f = isPlainObject(filters) ? filters : {};
  const from = boundTime(f.from);
  const to = boundTime(f.to);
  return entriesOf(history).filter((entry) => {
    if (from !== null || to !== null) {
      const t = entryTime(entry);
      if (t === null) return false;
      if (from !== null && t < from) return false;
      if (to !== null && t > to) return false;
    }
    if (!matchesFilter(entry.kind ?? null, f.kind)) return false;
    if (!matchesFilter(entry.testId ?? null, f.testId)) return false;
    if (!matchesFilter(entry.difficultyMode ?? null, f.difficultyMode)) return false;
    if (!matchesFilter(entry.mode ?? null, f.mode)) return false;
    if (!matchesFilter(entry.source ?? null, f.source)) return false;
    if (f.domain !== undefined && f.domain !== null) {
      const wanted = Array.isArray(f.domain) ? f.domain : [f.domain];
      const stats = domainStats(entry);
      if (!wanted.some((id) => stats.has(id) && stats.get(id).total > 0)) return false;
    }
    return true;
  });
}

/* ------------------------------------------------------------------ */
/* Comparabilité et comparaison de deux sessions                       */
/* ------------------------------------------------------------------ */

const MODE_LABELS = { adult: 'adulte', child: 'enfant' };
const DIFFICULTY_LABELS = { standard: 'standard', adaptive: 'adaptatif', expert: 'expert' };

function sourceLabel(source) {
  const s = String(source ?? '').toLowerCase();
  if (s.includes('exam')) return 'examinateur';
  if (s.includes('partic') || s.includes('self') || s.includes('auto')) return 'participant';
  return source;
}

/**
 * Avertissements de comparabilité entre deux sessions (chaînes FR,
 * tableau vide si comparables) : mode enfant/adulte différent,
 * difficultyMode différent ou inconnu, kind/testId différents, source
 * examinateur vs participant, scoringVersion différente (absente =
 * ancienne version), durées totales très différentes (ratio > 2),
 * totaux de questions très différents (ratio > 1,5).
 */
export function comparabilityWarnings(a, b) {
  if (!isPlainObject(a) || !isPlainObject(b)) {
    return ['Comparaison impossible : une des deux sessions est absente ou illisible.'];
  }
  const warnings = [];

  const modeA = a.mode ?? null;
  const modeB = b.mode ?? null;
  if (modeA !== modeB) {
    warnings.push(modeA && modeB
      ? `Modes différents (${MODE_LABELS[modeA] || modeA} vs ${MODE_LABELS[modeB] || modeB}) : ` +
        'les exercices et les niveaux servis ne sont pas les mêmes, la comparaison directe est trompeuse.'
      : `Mode enfant/adulte inconnu pour une des deux sessions (ancienne entrée ; ` +
        `autre session : ${MODE_LABELS[modeA || modeB] || modeA || modeB}) : comparabilité incertaine.`);
  }

  const diffA = a.difficultyMode ?? null;
  const diffB = b.difficultyMode ?? null;
  if (diffA !== diffB) {
    warnings.push(diffA && diffB
      ? `Modes de difficulté différents (${DIFFICULTY_LABELS[diffA] || diffA} vs ` +
        `${DIFFICULTY_LABELS[diffB] || diffB}) : à réussite égale, les questions n'avaient pas ` +
        'la même difficulté, les scores ne sont pas comparables point pour point.'
      : 'Mode de difficulté inconnu pour une des deux sessions (ancienne entrée ; ' +
        `autre session : ${DIFFICULTY_LABELS[diffA || diffB] || diffA || diffB}) : ` +
        'on ne sait pas si les questions avaient une difficulté comparable.');
  }

  const kindA = a.kind ?? null;
  const kindB = b.kind ?? null;
  if (kindA !== kindB) {
    warnings.push(`Types d'évaluation différents (${kindA ?? 'inconnu'} vs ${kindB ?? 'inconnu'}) : ` +
      'le contenu et la longueur des épreuves diffèrent.');
  } else if ((a.testId ?? null) !== (b.testId ?? null) && a.testId && b.testId) {
    warnings.push(`Tests différents (« ${a.title || a.testId} » vs « ${b.title || b.testId} ») : ` +
      'les exercices ne couvrent pas forcément les mêmes domaines.');
  }

  // Étape 26 : présence de questions personnalisées (éditeur) dans
  // une session seulement -> contenu non étalonné, comparabilité réduite.
  const customA = Number(a.customQuestionCount) || 0;
  const customB = Number(b.customQuestionCount) || 0;
  if ((customA > 0) !== (customB > 0)) {
    warnings.push('Une des deux sessions contient des questions personnalisées ' +
      '(éditeur d’exercices), l’autre non : leur difficulté n’est pas étalonnée ' +
      'comme celle de la banque officielle, la comparaison est indicative.');
  }

  // Étape 33 : formes parallèles différentes ou inconnues.
  const formA = a.formId ?? null;
  const formB = b.formId ?? null;
  if (formA && formB && formA !== formB) {
    warnings.push(`Formes parallèles différentes (forme ${formA} vs forme ${formB}) : ` +
      'leur équivalence n’est pas démontrée empiriquement, une partie de l’écart ' +
      'peut venir de la forme plutôt que d’une évolution réelle.');
  } else if ((formA === null) !== (formB === null)) {
    warnings.push('Une session est une forme parallèle identifiée, l’autre est ' +
      '« forme non enregistrée / tirage libre » : comparabilité réduite.');
  }

  const sourceA = a.source ?? null;
  const sourceB = b.source ?? null;
  if (sourceA !== sourceB) {
    warnings.push(sourceA && sourceB
      ? `Sources différentes (${sourceLabel(sourceA)} vs ${sourceLabel(sourceB)}) : ` +
        'les conditions de passation et de notation peuvent différer.'
      : 'Source inconnue pour une des deux sessions (ancienne entrée ; ' +
        `autre session : ${sourceLabel(sourceA || sourceB)}) : ` +
        'conditions de passation incertaines.');
  }

  const versionA = a.scoringVersion ?? null;
  const versionB = b.scoringVersion ?? null;
  if (versionA !== versionB) {
    warnings.push('Versions de notation différentes ' +
      `(${versionA ?? 'ancienne version, non précisée'} vs ${versionB ?? 'ancienne version, non précisée'}) : ` +
      "l'indice expérimental peut ne pas être calculé exactement de la même façon.");
  }

  const durationA = entryDurationMs(a);
  const durationB = entryDurationMs(b);
  if (durationA && durationB) {
    const ratio = Math.max(durationA, durationB) / Math.min(durationA, durationB);
    if (ratio > DURATION_RATIO_WARNING) {
      warnings.push(`Durées totales très différentes (${Math.round(durationA / 1000)} s vs ` +
        `${Math.round(durationB / 1000)} s) : rythme, pauses ou abandon partiel peuvent expliquer ` +
        "une partie de l'écart de score.");
    }
  }

  const totalA = entryTotal(a);
  const totalB = entryTotal(b);
  if (totalA && totalB) {
    const ratio = Math.max(totalA, totalB) / Math.min(totalA, totalB);
    if (ratio > TOTAL_RATIO_WARNING) {
      warnings.push(`Nombres de questions très différents (${totalA} vs ${totalB}) : ` +
        'le pourcentage de la session la plus courte est beaucoup moins stable.');
    }
  }

  // Étape 21 : réglages d'accessibilité (thème, taille de texte,
  // contraste, consignes simplifiées, animations, chronomètre).
  const a11y = accessibilityDifferences(a.accessibility, b.accessibility);
  if (!a11y.known) {
    warnings.push('Réglages d’accessibilité inconnus pour une des deux sessions ' +
      '(entrée antérieure à leur enregistrement) : on ne sait pas si les conditions ' +
      'd’affichage et de consignes étaient les mêmes.');
  } else if (a11y.differences.length) {
    warnings.push(`Réglages d’accessibilité différents (${a11y.differences.join(', ')}) : ` +
      'les conditions de passation n’étaient pas identiques, une partie de l’écart ' +
      'peut venir de là plutôt que d’une évolution réelle.');
  }

  const bracketA = a.ageBracket ?? null;
  const bracketB = b.ageBracket ?? null;
  if (bracketA && bracketB && bracketA !== bracketB) {
    warnings.push(`Tranches d'âge différentes (${bracketA} vs ${bracketB}) : ` +
      'les parcours servis peuvent différer.');
  }

  return warnings;
}

function deltaOrNull(x, y) {
  return x === null || y === null ? null : y - x;
}

/**
 * Compare deux sessions (delta = b - a, a supposée la plus ancienne).
 * Interprétation prudente : effet d'apprentissage, familiarité, fatigue
 * et conditions d'abord ; jamais une variation de QI.
 */
export function compareSessions(a, b) {
  const warnings = comparabilityWarnings(a, b);
  const entryA = isPlainObject(a) ? a : {};
  const entryB = isPlainObject(b) ? b : {};
  const statsA = domainStats(entryA);
  const statsB = domainStats(entryB);

  const byDomain = DOMAINS.map((d) => {
    const sa = statsA.get(d.id);
    const sb = statsB.get(d.id);
    const percentA = sa && sa.total > 0 ? sa.percent : null;
    const percentB = sb && sb.total > 0 ? sb.percent : null;
    return {
      id: d.id,
      name: d.name,
      percentA,
      percentB,
      delta: deltaOrNull(percentA, percentB),
    };
  });

  const deltaPercent = deltaOrNull(entryPercent(entryA), entryPercent(entryB));
  const deltaIndex = deltaOrNull(entryIndex(entryA), entryIndex(entryB));
  const avgA = entryAvgMs(entryA);
  const avgB = entryAvgMs(entryB);
  const deltaAvgMs = avgA === null || avgB === null ? null : Math.round(avgB - avgA);

  let interpretation;
  if (deltaPercent === null) {
    interpretation =
      'Comparaison chiffrée impossible (pourcentage manquant dans une des ' +
      'sessions) : seuls les avertissements de comparabilité sont lisibles.';
  } else if (Math.abs(deltaPercent) < 5) {
    interpretation =
      `Résultat à peu près stable (${deltaPercent >= 0 ? '+' : ''}${deltaPercent} points) : ` +
      "un écart de cet ordre tient au hasard des questions, à la fatigue et " +
      "aux conditions du jour. Il ne dit rien d'un changement de capacité.";
  } else if (deltaPercent > 0) {
    interpretation =
      `Progression de ${deltaPercent} points entre les deux sessions. ` +
      "L'explication la plus probable est l'effet d'apprentissage : " +
      'familiarité avec le format, stratégies rodées, questions déjà ' +
      "rencontrées. Ce n'est en aucun cas une hausse de QI, et elle peut " +
      'ne pas se transférer à des exercices nouveaux.';
  } else {
    interpretation =
      `Baisse de ${Math.abs(deltaPercent)} points entre les deux sessions. ` +
      'Fatigue, distraction, questions plus difficiles ou moins familières ' +
      "l'expliquent le plus souvent : ce n'est ni une perte de capacité ni " +
      'une baisse de QI.';
  }
  if (warnings.length && deltaPercent !== null) {
    interpretation += ' Comparabilité limitée (voir avertissements) : ' +
      "l'écart peut venir des conditions d'évaluation autant que des réponses.";
  }

  return {
    a: { id: entryA.id ?? null, date: entryA.date ?? null, title: entryA.title ?? '' },
    b: { id: entryB.id ?? null, date: entryB.date ?? null, title: entryB.title ?? '' },
    warnings,
    deltaPercent,
    deltaIndex,
    deltaAvgMs,
    byDomain,
    interpretation,
    disclaimer: TRACKING_DISCLAIMER,
  };
}

/* ------------------------------------------------------------------ */
/* Séries multi-sessions                                               */
/* ------------------------------------------------------------------ */

/**
 * Séries chronologiques pour graphiques : par domaine (points des
 * sessions où le domaine a été testé) et séries globales percent /
 * index / avgMs / accuracy. accuracy : speed.accuracy convertie en
 * 0-100 si elle est en fraction, sinon pourcentage global.
 */
export function multiCompare(entries) {
  const ordered = chronological(entries);
  const point = (entry, value) => ({
    id: entry.id ?? null,
    date: entry.date ?? null,
    value,
  });

  const percent = [];
  const index = [];
  const avgMs = [];
  const accuracy = [];
  const domainPoints = new Map(DOMAINS.map((d) => [d.id, []]));

  for (const entry of ordered) {
    const p = entryPercent(entry);
    if (p !== null) percent.push({ ...point(entry, p), percent: p });
    const idx = entryIndex(entry);
    if (idx !== null) index.push({ ...point(entry, idx), index: idx });
    const avg = entryAvgMs(entry);
    if (avg !== null) avgMs.push({ ...point(entry, Math.round(avg)), avgMs: Math.round(avg) });

    let acc = null;
    if (isPlainObject(entry.speed) && isFiniteNumber(entry.speed.accuracy)) {
      acc = entry.speed.accuracy <= 1
        ? round1(entry.speed.accuracy * 100)
        : entry.speed.accuracy;
    } else if (p !== null) {
      acc = p;
    }
    if (acc !== null) accuracy.push({ ...point(entry, acc), accuracy: acc });

    const stats = domainStats(entry);
    for (const d of DOMAINS) {
      const s = stats.get(d.id);
      if (s && s.total > 0 && s.percent !== null) {
        domainPoints.get(d.id).push({
          id: entry.id ?? null,
          date: entry.date ?? null,
          percent: s.percent,
          value: s.percent,
        });
      }
    }
  }

  return {
    sessions: ordered.length,
    byDomain: DOMAINS.map((d) => ({
      id: d.id,
      name: d.name,
      points: domainPoints.get(d.id),
    })),
    percent,
    index,
    experimentalIndex: index,
    avgMs,
    accuracy,
    disclaimer: TRACKING_DISCLAIMER,
  };
}

/**
 * Progrès/baisses entre sessions consécutives et première vs dernière.
 * Un changement est « notable » si |deltaPercent| >= threshold
 * (défaut 8 points). Chaque changement porte ses avertissements de
 * comparabilité et une interprétation prudente (apprentissage/fatigue,
 * jamais QI).
 */
export function detectChanges(entries, { threshold = 8 } = {}) {
  const ordered = chronological(entries);
  const limit = isFiniteNumber(threshold) && threshold > 0 ? threshold : 8;

  const describe = (from, to) => {
    const comparison = compareSessions(from, to);
    const delta = comparison.deltaPercent;
    const direction = delta === null
      ? 'inconnu'
      : delta >= limit
        ? 'progres'
        : delta <= -limit
          ? 'baisse'
          : 'stable';
    return {
      fromId: from.id ?? null,
      toId: to.id ?? null,
      fromDate: from.date ?? null,
      toDate: to.date ?? null,
      percentFrom: entryPercent(from),
      percentTo: entryPercent(to),
      deltaPercent: delta,
      deltaIndex: comparison.deltaIndex,
      direction,
      significant: direction === 'progres' || direction === 'baisse',
      warnings: comparison.warnings,
      interpretation: comparison.interpretation,
    };
  };

  const consecutive = [];
  for (let i = 1; i < ordered.length; i++) {
    consecutive.push(describe(ordered[i - 1], ordered[i]));
  }
  const firstVsLast = ordered.length >= 2
    ? describe(ordered[0], ordered[ordered.length - 1])
    : null;

  let message;
  if (ordered.length < 2) {
    message = "Pas encore assez de sessions pour détecter un changement : " +
      'il en faut au moins deux.';
  } else if (!firstVsLast || firstVsLast.deltaPercent === null) {
    message = 'Changement global illisible (pourcentage manquant).';
  } else if (firstVsLast.direction === 'progres') {
    message = `Progression notable de ${firstVsLast.deltaPercent} points entre la ` +
      "première et la dernière session (seuil : " + limit + " points). " +
      "L'effet d'apprentissage et la familiarité avec les exercices en " +
      "sont l'explication la plus probable : ce n'est pas une hausse de QI.";
  } else if (firstVsLast.direction === 'baisse') {
    message = `Baisse notable de ${Math.abs(firstVsLast.deltaPercent)} points entre la ` +
      "première et la dernière session (seuil : " + limit + " points). " +
      'Fatigue, conditions de passation ou difficulté des questions ' +
      "l'expliquent le plus souvent : ce n'est pas une baisse de QI.";
  } else {
    message = `Pas de changement notable entre la première et la dernière session ` +
      `(écart inférieur au seuil de ${limit} points) : les fluctuations ` +
      "d'une session à l'autre sont normales.";
  }

  return {
    threshold: limit,
    sessions: ordered.length,
    consecutive,
    firstVsLast,
    message,
    disclaimer: TRACKING_DISCLAIMER,
  };
}

/**
 * Régularité des pourcentages entre sessions. Écart-type de POPULATION
 * (descriptif : dispersion des sessions observées, pas estimation
 * d'une population). Labels : sd <= 3 « très régulière », <= 6
 * « régulière », <= 10 « variable », <= 15 « très variable », sinon
 * « extrêmement variable ». Null si moins de 2 sessions exploitables.
 */
export function regularity(entries) {
  const percents = chronological(entries)
    .map(entryPercent)
    .filter((p) => p !== null);
  if (percents.length < 2) return null;
  const mean = percents.reduce((s, p) => s + p, 0) / percents.length;
  const variance = percents.reduce((s, p) => s + (p - mean) ** 2, 0) / percents.length;
  const sd = Math.sqrt(variance);
  const sorted = [...percents].sort((x, y) => x - y);
  const median = sorted.length % 2
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
  const label = sd <= 3
    ? 'très régulière'
    : sd <= 6
      ? 'régulière'
      : sd <= 10
        ? 'variable'
        : sd <= 15
          ? 'très variable'
          : 'extrêmement variable';
  return {
    count: percents.length,
    meanPercent: round1(mean),
    sdPercent: round1(sd),
    medianPercent: round1(median),
    min: Math.min(...percents),
    max: Math.max(...percents),
    label,
    disclaimer: TRACKING_DISCLAIMER,
  };
}

/* ------------------------------------------------------------------ */
/* Profil agrégé multi-sessions (étape 16)                             */
/* ------------------------------------------------------------------ */

// Moyenne pondérée des temps : détails chronométrés quand ils existent,
// sinon avgMs stocké pondéré par le total de questions du bucket.
function weightedAvgMs(buckets) {
  let ms = 0;
  let weight = 0;
  for (const b of buckets) {
    if (b.timedCount) {
      ms += b.timedMs;
      weight += b.timedCount;
    } else if (isFiniteNumber(b.avgMs) && b.total > 0) {
      ms += b.avgMs * b.total;
      weight += b.total;
    }
  }
  return weight ? Math.round(ms / weight) : null;
}

/**
 * Profil agrégé sur plusieurs sessions (entrées kind 'training'
 * exclues). Forces/faiblesses RELATIVES à la moyenne globale propre de
 * la personne (écart >= 8 points, domaine testé sur au moins 2
 * questions) : ce ne sont ni des forces absolues ni des diagnostics.
 * Difficultés récurrentes : domaine/sous-catégorie sous 60 % de
 * réussite (au moins 2 questions) sur au moins 2 sessions.
 * bySubcategory trié de la réussite la plus faible à la plus forte.
 */
export function aggregateProfile(entries) {
  const ordered = chronological(entries).filter((e) => e.kind !== 'training' && e.kind !== 'dual-task' && e.kind !== 'nonverbal');

  let totalQuestions = 0;
  let correct = 0;
  let wrong = 0;
  const indexes = [];
  const evolution = [];

  const domainAgg = new Map(DOMAINS.map((d) => [d.id, {
    id: d.id, name: d.name, correct: 0, wrong: 0, total: 0, sessions: 0, buckets: [],
  }]));
  const subAgg = new Map();
  const recurring = new Map(); // "domain:logic" / "subcategory:X" -> suivi
  const errorCounts = new Map();
  let wrongDetails = 0;

  const trackRecurring = (type, id, name, stat) => {
    if (!stat || stat.total <= 0) return;
    const key = `${type}:${id}`;
    if (!recurring.has(key)) {
      recurring.set(key, {
        type, id, name, sessionsTested: 0, sessionsWeak: 0,
        correct: 0, total: 0,
      });
    }
    const r = recurring.get(key);
    r.sessionsTested += 1;
    r.correct += stat.correct;
    r.total += stat.total;
    if (stat.total >= 2 && stat.percent !== null && stat.percent < RECURRING_WEAK_PERCENT) {
      r.sessionsWeak += 1;
    }
  };

  for (const entry of ordered) {
    const total = entryTotal(entry) ?? 0;
    const corr = entryCorrect(entry) ?? 0;
    totalQuestions += total;
    correct += corr;
    wrong += isFiniteNumber(entry.wrong) ? entry.wrong : Math.max(0, total - corr);
    const idx = entryIndex(entry);
    if (idx !== null) indexes.push(idx);
    const avg = entryAvgMs(entry);
    evolution.push({
      id: entry.id ?? null,
      date: entry.date ?? null,
      percent: entryPercent(entry),
      index: idx,
      avgMs: avg === null ? null : Math.round(avg),
    });

    const dStats = domainStats(entry);
    for (const d of DOMAINS) {
      const s = dStats.get(d.id);
      if (!s || s.total <= 0) continue;
      const agg = domainAgg.get(d.id);
      agg.correct += s.correct;
      agg.wrong += s.wrong;
      agg.total += s.total;
      agg.sessions += 1;
      agg.buckets.push(s);
      trackRecurring('domain', d.id, d.name, s);
    }

    for (const [name, s] of subcategoryStats(entry)) {
      if (s.total <= 0) continue;
      if (!subAgg.has(name)) {
        subAgg.set(name, {
          id: name, name, subcategory: name,
          correct: 0, wrong: 0, total: 0, sessions: 0, buckets: [],
        });
      }
      const agg = subAgg.get(name);
      agg.correct += s.correct;
      agg.wrong += s.wrong;
      agg.total += s.total;
      agg.sessions += 1;
      agg.buckets.push(s);
      trackRecurring('subcategory', name, name, s);
    }

    for (const detail of Array.isArray(entry.details) ? entry.details : []) {
      if (!isPlainObject(detail) || detail.correct === true || detail.practice) continue;
      wrongDetails += 1;
      const type = typeof detail.errorType === 'string' && detail.errorType
        ? detail.errorType
        : 'non-precise';
      errorCounts.set(type, (errorCounts.get(type) || 0) + 1);
    }
  }

  const percent = percentOf(correct, totalQuestions);
  const byDomain = DOMAINS.map((d) => {
    const agg = domainAgg.get(d.id);
    return {
      id: agg.id,
      name: agg.name,
      correct: agg.correct,
      wrong: agg.wrong,
      total: agg.total,
      percent: percentOf(agg.correct, agg.total),
      avgMs: weightedAvgMs(agg.buckets),
      sessions: agg.sessions,
    };
  });

  const bySubcategory = [...subAgg.values()]
    .map((agg) => ({
      id: agg.id,
      name: agg.name,
      subcategory: agg.subcategory,
      correct: agg.correct,
      wrong: agg.wrong,
      total: agg.total,
      percent: percentOf(agg.correct, agg.total),
      avgMs: weightedAvgMs(agg.buckets),
      sessions: agg.sessions,
    }))
    .sort((a, b) =>
      (a.percent ?? 101) - (b.percent ?? 101) ||
      b.total - a.total ||
      a.name.localeCompare(b.name, 'fr'));

  const relative = byDomain
    .filter((d) => d.total >= 2 && d.percent !== null && percent !== null)
    .map((d) => ({ ...d, deltaFromMean: round1(d.percent - percent) }));
  const relativeStrengths = relative
    .filter((d) => d.deltaFromMean >= RELATIVE_GAP_POINTS)
    .sort((a, b) => b.deltaFromMean - a.deltaFromMean)
    .map(({ id, name, percent: p, deltaFromMean, total }) =>
      ({ id, name, percent: p, deltaFromMean, total }));
  const relativeWeaknesses = relative
    .filter((d) => d.deltaFromMean <= -RELATIVE_GAP_POINTS)
    .sort((a, b) => a.deltaFromMean - b.deltaFromMean)
    .map(({ id, name, percent: p, deltaFromMean, total }) =>
      ({ id, name, percent: p, deltaFromMean, total }));

  const recurringDifficulties = [...recurring.values()]
    .filter((r) => r.sessionsWeak >= 2)
    .map((r) => ({
      type: r.type,
      id: r.id,
      name: r.name,
      sessionsWeak: r.sessionsWeak,
      sessionsTested: r.sessionsTested,
      sessions: r.sessionsTested,
      percent: percentOf(r.correct, r.total),
      total: r.total,
    }))
    .sort((a, b) =>
      b.sessionsWeak - a.sessionsWeak ||
      (a.percent ?? 101) - (b.percent ?? 101) ||
      a.name.localeCompare(b.name, 'fr'));

  const errorDistribution = [...errorCounts.entries()]
    .map(([errorType, count]) => ({
      errorType,
      id: errorType,
      count,
      share: wrongDetails ? round4(count / wrongDetails) : 0,
      sharePercent: wrongDetails ? Math.round((count / wrongDetails) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count || a.errorType.localeCompare(b.errorType, 'fr'));

  // Temps moyen global pondéré : par session, détails chronométrés si
  // présents, sinon avgMs pondéré par le total de questions.
  const sessionBuckets = ordered.map((entry) => {
    const timed = (Array.isArray(entry.details) ? entry.details : [])
      .filter((d) => d && isFiniteNumber(d.responseMs));
    return {
      timedMs: timed.reduce((s, d) => s + d.responseMs, 0),
      timedCount: timed.length,
      avgMs: entryAvgMs(entry),
      total: entryTotal(entry) ?? 0,
    };
  });

  return {
    sessions: ordered.length,
    totalQuestions,
    correct,
    wrong,
    percent,
    meanIndex: indexes.length
      ? round1(indexes.reduce((s, v) => s + v, 0) / indexes.length)
      : null,
    avgMs: weightedAvgMs(sessionBuckets),
    accuracy: totalQuestions ? round4(correct / totalQuestions) : null,
    accuracyPercent: percent,
    byDomain,
    bySubcategory,
    relativeStrengths,
    relativeWeaknesses,
    recurringDifficulties,
    errorDistribution,
    evolution,
    disclaimer: TRACKING_DISCLAIMER,
  };
}
