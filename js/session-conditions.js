// Étape 39 — Journal technique de session et conditions de passation
// (module pur, sans DOM : le moteur y pousse des événements datés).
//
// Collecte MINIMALE et transparente : uniquement des événements
// techniques du navigateur pendant la passation (onglet masqué, fenêtre
// inactive, veille détectée par écart d'horloge, rechargement/reprise,
// connexion perdue/retrouvée, pause volontaire, problème d'horloge).
// Aucune caméra, aucun micro, aucune biométrie, aucune position, aucun
// contenu d'autres onglets : le navigateur ne dit d'ailleurs pas POURQUOI
// un onglet est masqué (changement d'onglet, minimisation, verrouillage…).
//
// Le statut qualifie la SESSION, jamais la personne, et n'entraîne
// aucune disqualification automatique : le score reste affiché, assorti
// du contexte. Règles (prudentes, documentées dans assessSessionConditions) :
//   normale / partiellement perturbée / interrompue /
//   techniquement invalide (rare, seuils très hauts) / non enregistré.

export const SESSION_CONDITIONS_VERSION = 'session-conditions-v1';
export const MAX_JOURNAL_EVENTS = 60;

// Seuils de détection (moteur) et de qualification (évaluation).
export const CLOCK_JUMP_MS = 5000; // écart horloge murale/monotone notable
export const SLEEP_GAP_MS = 20000; // trou de battement = veille probable
export const HIDDEN_NOTABLE_MS = 5000;
export const HIDDEN_INTERRUPTION_MS = 60000;
export const HIDDEN_TOTAL_INTERRUPTION_MS = 120000;
export const INVALID_HIDDEN_MS = 20 * 60 * 1000;
export const INVALID_SHARE = 0.5;

export const JOURNAL_EVENT_TYPES = {
  visibility: {
    label: 'Onglet masqué (changement d’onglet, fenêtre réduite ou écran verrouillé)',
    impact: 'Le chronomètre de NOETIQ se met en pause onglet masqué ; la réflexion hors écran n’est pas mesurable.',
  },
  blur: {
    label: 'Fenêtre inactive (autre application au premier plan)',
    impact: 'Attention possiblement partagée ; le chronomètre continue.',
  },
  'sleep-gap': {
    label: 'Veille probable de l’appareil (trou de chronométrage)',
    impact: 'Passation suspendue de fait ; durée estimée par écart d’horloge.',
  },
  'clock-jump': {
    label: 'Problème d’horloge / de chronomètre (saut d’horloge détecté)',
    impact: 'Les durées mesurées autour de cet instant peuvent être faussées.',
  },
  'session-resumed': {
    label: 'Session reprise (rechargement, fermeture puis retour, ou pause prolongée)',
    impact: 'La passation n’a pas été continue ; familiarité accrue avec les questions déjà vues.',
  },
  interruption: {
    label: 'Interruption volontaire (sauvegarde et sortie)',
    impact: 'La passation n’a pas été continue.',
  },
  'voluntary-pause': {
    label: 'Pause volontaire entre domaines',
    impact: 'Prévue par le protocole ; chronomètre arrêté pendant la pause.',
  },
  offline: {
    label: 'Connexion perdue',
    impact: 'Aucun impact direct : NOETIQ fonctionne hors ligne.',
  },
  online: {
    label: 'Connexion retrouvée',
    impact: 'Aucun impact direct.',
  },
};

export const SESSION_STATUS_LABELS = {
  normale: 'Session normale',
  'partiellement-perturbee': 'Session partiellement perturbée',
  interrompue: 'Session interrompue',
  'techniquement-invalide': 'Session techniquement invalide',
  'non-enregistre': 'Conditions non enregistrées',
};

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function clampDuration(v) {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(7 * 24 * 60 * 60 * 1000, Math.round(n));
}

export function createJournal(startedAt = Date.now()) {
  return {
    version: SESSION_CONDITIONS_VERSION,
    recorded: true,
    startedAt: new Date(startedAt).toISOString(),
    events: [],
    droppedEvents: 0,
  };
}

/**
 * Ajoute un événement borné. Au-delà du plafond, les événements les plus
 * anciens sont écartés et comptés dans droppedEvents (jamais silencieux).
 */
export function addJournalEvent(journal, { type, at = Date.now(), durationMs = null } = {}) {
  if (!isPlainObject(journal) || !JOURNAL_EVENT_TYPES[type]) return journal;
  if (!Array.isArray(journal.events)) journal.events = [];
  const when = typeof at === 'number' ? new Date(at) : new Date(at);
  journal.events.push({
    type,
    at: Number.isFinite(when.getTime()) ? when.toISOString() : new Date().toISOString(),
    durationMs: clampDuration(durationMs),
  });
  if (journal.events.length > MAX_JOURNAL_EVENTS) {
    const excess = journal.events.length - MAX_JOURNAL_EVENTS;
    journal.events.splice(0, excess);
    journal.droppedEvents = Math.min(10000, (journal.droppedEvents || 0) + excess);
  }
  return journal;
}

export function cleanJournal(raw) {
  if (!isPlainObject(raw)) return null;
  if (raw.recorded === false) {
    return { version: SESSION_CONDITIONS_VERSION, recorded: false, events: [], droppedEvents: 0 };
  }
  if (raw.recorded !== true && !Array.isArray(raw.events)) return null;
  const events = (Array.isArray(raw.events) ? raw.events : [])
    .filter((e) => isPlainObject(e) && JOURNAL_EVENT_TYPES[e.type])
    .slice(-MAX_JOURNAL_EVENTS)
    .map((e) => ({
      type: e.type,
      at: typeof e.at === 'string' && Number.isFinite(Date.parse(e.at))
        ? e.at.slice(0, 40) : new Date(0).toISOString(),
      durationMs: clampDuration(e.durationMs),
    }));
  const dropped = Number(raw.droppedEvents);
  return {
    version: typeof raw.version === 'string'
      ? raw.version.slice(0, 50) : SESSION_CONDITIONS_VERSION,
    recorded: true,
    startedAt: typeof raw.startedAt === 'string' &&
      Number.isFinite(Date.parse(raw.startedAt)) ? raw.startedAt.slice(0, 40) : null,
    events,
    droppedEvents: Number.isFinite(dropped) && dropped > 0
      ? Math.min(10000, Math.round(dropped)) : 0,
  };
}

/**
 * Classification pure d'un battement du moteur : écart entre horloge
 * murale (Date.now) et horloge monotone (performance.now) sur un
 * intervalle. Veille : long trou + dérive positive (l'horloge monotone
 * s'arrête pendant la suspension sur la plupart des plateformes).
 * Saut d'horloge : dérive notable sans long trou (horloge modifiée,
 * synchronisation…). Renvoie { type, durationMs } ou null.
 */
export function classifyClockGap(wallDeltaMs, monoDeltaMs) {
  if (!Number.isFinite(wallDeltaMs) || !Number.isFinite(monoDeltaMs)) return null;
  const drift = wallDeltaMs - monoDeltaMs;
  if (wallDeltaMs >= SLEEP_GAP_MS && drift >= SLEEP_GAP_MS - CLOCK_JUMP_MS) {
    return { type: 'sleep-gap', durationMs: Math.round(drift) };
  }
  if (Math.abs(drift) >= CLOCK_JUMP_MS) {
    return { type: 'clock-jump', durationMs: Math.round(Math.abs(drift)) };
  }
  return null;
}

export function summarizeJournal(journal) {
  const clean = cleanJournal(journal);
  const byType = {};
  let totalDurationMs = 0;
  if (clean) {
    for (const e of clean.events) {
      const bucket = byType[e.type] || (byType[e.type] = {
        count: 0, totalDurationMs: 0, maxDurationMs: null,
      });
      bucket.count += 1;
      if (e.durationMs !== null) {
        bucket.totalDurationMs += e.durationMs;
        bucket.maxDurationMs = bucket.maxDurationMs === null
          ? e.durationMs : Math.max(bucket.maxDurationMs, e.durationMs);
        totalDurationMs += e.durationMs;
      }
    }
  }
  const dur = (type) => (byType[type] ? byType[type].totalDurationMs : 0);
  const count = (type) => (byType[type] ? byType[type].count : 0);
  return {
    recorded: Boolean(clean && clean.recorded),
    eventCount: clean ? clean.events.length : 0,
    droppedEvents: clean ? clean.droppedEvents : 0,
    byType,
    totalDurationMs,
    hiddenMs: dur('visibility'),
    blurMs: dur('blur'),
    sleepMs: dur('sleep-gap'),
    pauseMs: dur('voluntary-pause'),
    // Interruptions « subies ou de continuité » (hors pauses prévues et
    // hors online/offline sans impact).
    interruptionCount: count('visibility') + count('sleep-gap') +
      count('session-resumed') + count('interruption'),
  };
}

/**
 * Qualification prudente de la session. Règles, dans l'ordre :
 * 1. techniquement invalide : onglet masqué + veille ≥ 20 min ET ≥ 50 %
 *    de la durée totale — les conditions ne permettent plus de lire le
 *    résultat comme une passation continue (le score reste affiché).
 * 2. interrompue : reprise/interruption volontaire, ou un masquage
 *    ≥ 60 s, ou masquages cumulés ≥ 120 s, ou veille ≥ 60 s.
 * 3. partiellement perturbée : masquage ≥ 5 s, fenêtre inactive ≥ 10 s,
 *    veille ou saut d'horloge détecté, connexion perdue.
 * 4. normale : rien de notable (micro-masquages < 5 s tolérés).
 * Les pauses volontaires entre domaines sont prévues : elles ne
 * dégradent jamais le statut à elles seules.
 */
export function assessSessionConditions(journal, { durationMs = null } = {}) {
  const clean = cleanJournal(journal);
  if (!clean || clean.recorded !== true) {
    return {
      version: SESSION_CONDITIONS_VERSION,
      status: 'non-enregistre',
      label: SESSION_STATUS_LABELS['non-enregistre'],
      reasons: ['Journal de session absent (évaluation antérieure à ' +
        'l’enregistrement des conditions, ou enregistrement désactivé) : ' +
        'les conditions de passation sont inconnues, pas supposées bonnes.'],
      summary: summarizeJournal(journal),
    };
  }
  const summary = summarizeJournal(clean);
  const reasons = [];
  const hiddenPlusSleep = summary.hiddenMs + summary.sleepMs;
  const maxHidden = summary.byType.visibility
    ? summary.byType.visibility.maxDurationMs : null;
  const resumed = (summary.byType['session-resumed']?.count || 0) +
    (summary.byType.interruption?.count || 0);
  const clockJumps = summary.byType['clock-jump']?.count || 0;
  const offline = summary.byType.offline?.count || 0;

  let status = 'normale';
  if (hiddenPlusSleep >= INVALID_HIDDEN_MS && durationMs > 0 &&
      hiddenPlusSleep >= INVALID_SHARE * durationMs) {
    status = 'techniquement-invalide';
    reasons.push('Onglet masqué et/ou veille pendant au moins la moitié ' +
      'de la durée totale (≥ 20 min) : ce résultat ne peut pas être lu ' +
      'comme une passation continue. Il reste affiché, sans valeur de ' +
      'comparaison fiable.');
  } else if (resumed > 0 || (maxHidden !== null && maxHidden >= HIDDEN_INTERRUPTION_MS) ||
      summary.hiddenMs >= HIDDEN_TOTAL_INTERRUPTION_MS || summary.sleepMs >= HIDDEN_INTERRUPTION_MS) {
    status = 'interrompue';
    if (resumed > 0) {
      reasons.push('Passation reprise après une sortie ou un rechargement : ' +
        'elle n’a pas été continue.');
    }
    if (summary.hiddenMs >= HIDDEN_NOTABLE_MS) {
      reasons.push('Onglet masqué de façon prolongée pendant la passation.');
    }
    if (summary.sleepMs >= HIDDEN_NOTABLE_MS) {
      reasons.push('Veille probable de l’appareil pendant la passation.');
    }
  } else if (summary.hiddenMs >= HIDDEN_NOTABLE_MS || summary.blurMs >= 10000 ||
      summary.sleepMs > 0 || clockJumps > 0 || offline > 0) {
    status = 'partiellement-perturbee';
    if (summary.hiddenMs >= HIDDEN_NOTABLE_MS) {
      reasons.push('Onglet masqué brièvement pendant la passation.');
    }
    if (summary.blurMs >= 10000) {
      reasons.push('Fenêtre inactive un moment (autre application au premier plan).');
    }
    if (summary.sleepMs > 0) reasons.push('Courte veille probable détectée.');
    if (clockJumps > 0) {
      reasons.push('Saut d’horloge détecté : certaines durées peuvent être approximatives.');
    }
    if (offline > 0) {
      reasons.push('Connexion perdue pendant la passation (sans impact direct, NOETIQ est hors ligne).');
    }
  } else {
    reasons.push('Aucun événement technique notable : passation continue, ' +
      'onglet visible, horloge stable.');
  }
  if (summary.pauseMs > 0 && status === 'normale') {
    reasons.push('Pauses volontaires entre domaines : prévues par le ' +
      'protocole, chronomètre arrêté, sans effet sur le statut.');
  }
  if (summary.droppedEvents > 0) {
    reasons.push(`Journal tronqué aux ${MAX_JOURNAL_EVENTS} derniers ` +
      `événements (${summary.droppedEvents} plus ancien(s) écarté(s)) : ` +
      'la qualification peut sous-estimer les perturbations.');
  }
  return {
    version: SESSION_CONDITIONS_VERSION,
    status,
    label: SESSION_STATUS_LABELS[status],
    reasons,
    summary,
  };
}

/** Objet stocké dans l'entrée d'historique : journal + qualification. */
export function buildSessionConditions(journal, { durationMs = null } = {}) {
  const clean = cleanJournal(journal);
  if (!clean) return null;
  return {
    version: SESSION_CONDITIONS_VERSION,
    journal: clean,
    assessment: assessSessionConditions(clean, { durationMs }),
  };
}

export function cleanSessionConditions(raw) {
  if (!isPlainObject(raw)) return null;
  const journal = cleanJournal(raw.journal);
  if (!journal) return null;
  // La qualification est recalculée à la lecture (règles à jour, aucune
  // confiance dans un statut stocké/importé) ; la durée totale n'étant
  // pas connue ici, le critère « ≥ 50 % » n'est pas réévalué : un statut
  // stocké techniquement-invalide cohérent est conservé tel quel.
  const assessment = assessSessionConditions(journal);
  const stored = isPlainObject(raw.assessment) ? raw.assessment : null;
  if (stored && stored.status === 'techniquement-invalide' &&
      assessment.status !== 'techniquement-invalide') {
    assessment.status = 'techniquement-invalide';
    assessment.label = SESSION_STATUS_LABELS['techniquement-invalide'];
    assessment.reasons = Array.isArray(stored.reasons)
      ? stored.reasons.filter((r) => typeof r === 'string')
        .slice(0, 10).map((r) => r.slice(0, 500))
      : assessment.reasons;
  }
  return { version: SESSION_CONDITIONS_VERSION, journal, assessment };
}
