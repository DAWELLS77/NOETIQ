// Étape 22 — Rapport PDF professionnel NOETIQ, 100 % local.
//
// CHOIX TECHNIQUE : générateur PDF « maison » minimal, aucune bibliothèque,
// aucun CDN, aucun backend. Justification :
//   - hors ligne garanti (GitHub Pages, PWA) et poids ajouté quasi nul
//     (ce seul fichier, contre ~100-400 Ko pour une lib vendorisée) ;
//   - aucune licence tierce à suivre, aucun code externe à auditer ;
//   - le besoin est borné : texte, tableaux, rectangles et un radar
//     vectoriel — pas d'images matricielles ni de formulaires ;
//   - flux de contenu NON compressés : le texte reste vérifiable par
//     script (titres de sections cherchables dans le fichier) et le PDF
//     généré reste léger (quelques dizaines de Ko).
// Contreparties assumées : polices standard PDF uniquement (Helvetica,
// Helvetica-Bold, Helvetica-Oblique — intégrées à tout lecteur PDF, non
// embarquées) et encodage WinAnsiEncoding (voir plus bas).
//
// ENCODAGE : WinAnsiEncoding couvre le français courant (é è ê à ç ù ï ü
// ÿ æ « » — – ' ' " " • … € œ Œ). Les caractères hors WinAnsi sont
// translittérés de façon lisible : ≥ -> ">=", ≤ -> "<=", → -> "->",
// − -> "-", espaces insécables -> espace, ✓ -> "[ok]", etc. Tout autre
// caractère inconnu devient "?" (jamais un octet invalide). Les chaînes
// PDF sont échappées (parenthèses, antislash, octets de contrôle en
// octal) : pseudonyme et observations de l'utilisateur sont donc du
// texte sûr, jamais du code PDF injectable.
//
// RÈGLES PSYCHOMÉTRIQUES (non négociables, comme le reste de NOETIQ) :
//   - l'indice 0-100 est toujours étiqueté « expérimental », « pas un QI » ;
//   - aucun percentile, score standard, âge mental ou diagnostic inventé ;
//   - les limites sont une section à part entière (section 10).
//
// API PUBLIQUE :
//   generateReportPdf(entry, options?) -> Uint8Array
//     entry   : entrée d'historique NOETIQ (format actuel ou ancien :
//               tous les champs sont optionnels, rien ne doit planter).
//     options : {
//       generatedAt?: Date|string|number,  // défaut : maintenant
//       reportId?: string,                 // défaut : dérivé de entry.id
//       observations?: string,             // prioritaire sur entry/session
//       session?: object,                  // session examinateur éventuelle
//                                          // (observations, pseudonyme)
//       accessibility?: object,            // prioritaire sur entry.accessibility
//       includeExamples?: boolean,         // exemples d'erreurs (défaut true)
//       maxExamples?: number,              // défaut 5, borné 0-20
//     }
//   generateReportPdfBlob(entry, options?) -> Blob (application/pdf)
//   downloadReportPdf(entry, options?) -> string (nom de fichier)
//     Navigateur uniquement : déclenche le téléchargement. Lève une
//     Error explicite hors navigateur (Node : utiliser generateReportPdf).
//   reportPdfFilename(entry, options?) -> string
//   REPORT_SECTIONS : titres des 11 sections, dans l'ordre.
//   transliterateForPdf(text) -> string : texte ramené à WinAnsi (tests).
//
// Étape 42 : commentaires experts descriptifs importés de
// js/expert-report.js (fondés sur les données observées, seuils
// documentés) et repris en conclusion, sans changer les 11 sections.
// Sinon module autonome : libellés des 6 domaines et des types
// d'erreur redéfinis localement, mêmes textes que js/scoring.js et
// js/analysis.js, comme le fait déjà js/analysis.js pour les domaines).

import { expertComments } from './expert-report.js';

export const REPORT_SECTIONS = [
  'Couverture',
  'Identification de la session',
  'Présentation de l’évaluation',
  'Résumé des résultats',
  'Profil cognitif — graphique radar',
  'Résultats par domaine',
  'Analyse des erreurs',
  'Temps de réponse',
  'Observations de l’examinateur',
  'Limites et interprétation',
  'Conclusion',
];

const DOMAINS = [
  { id: 'logic', name: 'Raisonnement logique' },
  { id: 'numeric', name: 'Raisonnement numérique' },
  { id: 'verbal', name: 'Compréhension verbale' },
  { id: 'memory', name: 'Mémoire de travail' },
  { id: 'speed', name: 'Vitesse de traitement' },
  { id: 'spatial', name: 'Intelligence spatiale' },
];

const ERROR_TYPE_NAMES = {
  calcul: 'Erreurs de calcul',
  interpretation: 'Mauvaise interprétation',
  visuel: 'Confusion visuelle',
  memoire: 'Erreurs de mémoire',
  rapide: 'Réponses trop rapides',
  abstrait: 'Raisonnement abstrait',
  'sans-reponse': 'Sans réponse',
  autre: 'Autre',
};

const ERROR_TYPE_HINTS = {
  calcul: 'opération, étape de calcul ou règle numérique probablement manquée',
  interpretation: 'sens d’un mot, d’une phrase ou d’une situation probablement compris autrement',
  visuel: 'détail visuel probablement confondu ou manqué',
  memoire: 'partie de l’information à retenir probablement perdue en route',
  rapide: 'réponse fausse en moins de 1,2 s : peut-être un clic précipité',
  abstrait: 'règle ou raisonnement à appliquer probablement non repéré',
  'sans-reponse': 'question laissée sans réponse (temps écoulé, hésitation…)',
  autre: 'erreur non rattachée à un type précis par l’heuristique',
};

const FAMILY_NAMES = {
  reasoning: 'Raisonnement',
  numeric: 'Numérique',
  verbal: 'Verbal',
  memory: 'Mémoire',
  speed: 'Vitesse',
};

const DIFFICULTY_NAMES = { standard: 'Standard', adaptive: 'Adaptatif', expert: 'Expert' };

const ACCESSIBILITY_LABELS = {
  textSize: 'Taille du texte',
  reducedMotion: 'Animations réduites',
  highContrast: 'Contraste renforcé',
  contrast: 'Contraste',
  dyslexiaFont: 'Police adaptée (dyslexie)',
  font: 'Police',
  showTimer: 'Chronomètre affiché',
  extraTime: 'Temps supplémentaire',
  timeMultiplier: 'Multiplicateur de temps',
  screenReader: 'Lecteur d’écran',
  colorBlindMode: 'Mode daltonisme',
  keyboardOnly: 'Navigation au clavier',
  audio: 'Audio',
  language: 'Langue',
};

const ACCESSIBILITY_VALUES = {
  small: 'Petite', normal: 'Normale', large: 'Grande', xlarge: 'Très grande',
  true: 'Oui', false: 'Non',
};

/* ------------------------------------------------------------------ */
/* Petits utilitaires                                                  */
/* ------------------------------------------------------------------ */

function isObj(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }
function num(v) { return typeof v === 'number' && Number.isFinite(v) ? v : null; }
function str(v) { return v === null || v === undefined ? '' : String(v); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function truncate(s, max) {
  const t = str(s).replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
  'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function parseDate(v) {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'number' || typeof v === 'string') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatDateFr(d, withTime = true) {
  if (!d) return 'date inconnue';
  const base = `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  if (!withTime) return base;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${base} à ${hh}:${mm}`;
}

function formatDuration(ms) {
  const v = num(ms);
  if (v === null) return '—';
  if (v < 1000) return `${Math.round(v)} ms`;
  const s = v / 1000;
  if (s < 60) return `${s.toFixed(1).replace('.', ',')} s`;
  const total = Math.round(s);
  const m = Math.floor(total / 60);
  const r = total % 60;
  if (m < 60) return `${m} min ${String(r).padStart(2, '0')} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

function slugify(s) {
  return str(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

/* ------------------------------------------------------------------ */
/* Encodage WinAnsi + échappement PDF                                  */
/* ------------------------------------------------------------------ */

// Caractères Unicode -> octets WinAnsi (zone 0x80-0x9F) ou translittération.
const WINANSI_MAP = {
  '\u20AC': '\x80', '\u201A': '\x82', '\u0192': '\x83', '\u201E': '\x84',
  '\u2026': '\x85', '\u2020': '\x86', '\u2021': '\x87', '\u02C6': '\x88',
  '\u2030': '\x89', '\u0160': '\x8A', '\u2039': '\x8B', '\u0152': '\x8C',
  '\u017D': '\x8E', '\u2018': '\x91', '\u2019': '\x92', '\u201C': '\x93',
  '\u201D': '\x94', '\u2022': '\x95', '\u2013': '\x96', '\u2014': '\x97',
  '\u02DC': '\x98', '\u2122': '\x99', '\u0161': '\x9A', '\u203A': '\x9B',
  '\u0153': '\x9C', '\u017E': '\x9E', '\u0178': '\x9F',
  // Translittérations lisibles (hors WinAnsi) :
  '\u2265': '>=', '\u2264': '<=', '\u2192': '->', '\u2190': '<-',
  '\u2194': '<->', '\u2212': '-', '\u2713': '[ok]', '\u2714': '[ok]',
  '\u2717': '[x]', '\u2718': '[x]', '\u2605': '*', '\u26A0': '!',
  '\u00A0': ' ', '\u202F': ' ', '\u2009': ' ', '\u2007': ' ',
  '\u03B1': 'alpha', '\u03B2': 'beta', '\u03B3': 'gamma', '\u03C0': 'pi',
  '\u221E': 'infini', '\u2248': '~', '\u2260': '!=', '\u00D7': '\xD7',
};

export function transliterateForPdf(text) {
  let out = '';
  for (const ch of str(text)) {
    const code = ch.codePointAt(0);
    if (WINANSI_MAP[ch] !== undefined) { out += WINANSI_MAP[ch]; continue; }
    if (code === 0x0A || code === 0x0D || code === 0x09) { out += ' '; continue; }
    // ASCII imprimable et Latin-1 (é è à ç ù « » ° ² ÷…) : même octet.
    // Zone 0x80-0x9F : déjà un octet WinAnsi (conversion idempotente,
    // le texte mis en page est translittéré puis ré-échappé à l'émission).
    if ((code >= 0x20 && code <= 0x7E) || (code >= 0x80 && code <= 0xFF)) {
      out += ch;
      continue;
    }
    out += '?';
  }
  return out;
}

function escapePdfString(latin1) {
  let out = '';
  for (const ch of latin1) {
    const code = ch.charCodeAt(0);
    if (ch === '(' || ch === ')' || ch === '\\') out += `\\${ch}`;
    else if (code < 0x20 || code === 0x7F) out += `\\${code.toString(8).padStart(3, '0')}`;
    // Octets WinAnsi >= 0x80 émis littéralement : valides en chaîne PDF
    // et cherchables tels quels dans le flux non compressé.
    else out += ch;
  }
  return out;
}

/* Largeurs Helvetica (AFM standard, unités /1000 em) pour ASCII 32-126.
   Les accentués prennent la largeur de leur lettre de base ; le gras est
   approché par un facteur 1,03 (léger sur-estimé : les retours à la
   ligne restent sûrs, jamais de débordement). */
const HELVETICA_WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 222, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  222, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

function charWidth(ch, bold) {
  const code = ch.charCodeAt(0);
  let w;
  if (code >= 32 && code <= 126) w = HELVETICA_WIDTHS[code - 32];
  else {
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const bc = base ? base.charCodeAt(0) : 63;
    w = bc >= 32 && bc <= 126 ? HELVETICA_WIDTHS[bc - 32] : 556;
    if (ch === '\x97' || ch === '\x96') w = 556; // tirets cadratin/demi
    if (ch === '\x95') w = 350; // puce
    if (ch === '\x8C' || ch === '\x9C') w = 944; // Œ œ
  }
  return bold ? w * 1.03 : w;
}

function textWidth(text, size, bold = false) {
  let units = 0;
  for (const ch of str(text)) units += charWidth(ch, bold);
  return (units / 1000) * size;
}

function wrapText(text, maxWidth, size, bold = false) {
  const lines = [];
  for (const rawPara of str(text).split('\n')) {
    const words = rawPara.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (textWidth(candidate, size, bold) <= maxWidth || !line) {
        // Mot unique trop long (pseudonyme/URL sans espaces) : coupe dure.
        if (!line && textWidth(word, size, bold) > maxWidth) {
          let rest = word;
          while (rest && textWidth(rest, size, bold) > maxWidth) {
            let cut = rest.length;
            while (cut > 1 && textWidth(rest.slice(0, cut), size, bold) > maxWidth) cut -= 1;
            lines.push(rest.slice(0, cut));
            rest = rest.slice(cut);
          }
          line = rest;
        } else {
          line = candidate;
        }
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines.length ? lines : [''];
}

/* ------------------------------------------------------------------ */
/* Normalisation d'une entrée d'historique (actuelle ou ancienne)      */
/* ------------------------------------------------------------------ */

function normalizeProfile(entry, details) {
  const fromProfile = Array.isArray(entry.profile) ? entry.profile : [];
  return DOMAINS.map((d) => {
    let p = fromProfile.find((x) => isObj(x) && x.id === d.id);
    if (!p && isObj(entry.byDomain) && isObj(entry.byDomain[d.id])) {
      p = { id: d.id, ...entry.byDomain[d.id] };
    }
    if ((!p || !num(p.total)) && details.length) {
      const mine = details.filter((x) => x && x.domain === d.id);
      if (mine.length) {
        const correct = mine.filter((x) => x.correct === true).length;
        const timed = mine.filter((x) => num(x.responseMs) !== null);
        p = {
          id: d.id, correct, wrong: mine.length - correct, total: mine.length,
          percent: Math.round((correct / mine.length) * 100),
          avgMs: timed.length ? timed.reduce((s, x) => s + x.responseMs, 0) / timed.length : null,
        };
      }
    }
    const total = p ? Math.max(0, Math.round(num(p.total) || 0)) : 0;
    const correct = p ? clamp(Math.round(num(p.correct) || 0), 0, total) : 0;
    const percent = total > 0
      ? clamp(Math.round(num(p.percent) ?? (correct / total) * 100), 0, 100)
      : null;
    return {
      ...d, total, correct, wrong: total - correct, percent,
      avgMs: p ? num(p.avgMs) : null,
    };
  });
}

function nameList(list) {
  if (!Array.isArray(list)) return [];
  return list.map((x) => (isObj(x) ? str(x.name || x.id) : str(x))).filter(Boolean);
}

function normalizeEntry(rawEntry, options) {
  const entry = isObj(rawEntry) ? rawEntry : {};
  const session = isObj(options.session) ? options.session : {};
  const details = Array.isArray(entry.details) ? entry.details.filter(isObj) : [];

  let total = num(entry.total);
  let correct = num(entry.correct);
  let wrong = num(entry.wrong);
  if (details.length && (total === null || total !== details.length)) {
    total = details.length;
    correct = details.filter((d) => d.correct === true).length;
    wrong = total - correct;
  }
  total = Math.max(0, Math.round(total || 0));
  correct = clamp(Math.round(correct ?? (wrong !== null ? total - wrong : 0)), 0, total);
  wrong = clamp(Math.round(wrong ?? (total - correct)), 0, total);
  if (correct + wrong !== total) wrong = total - correct;
  const percent = total > 0
    ? clamp(Math.round(num(entry.percent) ?? (correct / total) * 100), 0, 100)
    : null;

  const profile = normalizeProfile(entry, details);
  const tested = profile.filter((p) => p.total > 0);
  const sorted = [...tested].sort((a, b) => b.percent - a.percent);
  const strengths = nameList(entry.strengths).length
    ? nameList(entry.strengths)
    : sorted.filter((p) => p.percent >= 70).slice(0, 2).map((p) => p.name);
  const toWork = nameList(entry.toWork).length
    ? nameList(entry.toWork)
    : [...sorted].reverse().filter((p) => p.percent < 70).slice(0, 2).map((p) => p.name);

  const observations = str(
    options.observations ?? entry.observations ?? entry.examinerObservations
    ?? session.observations ?? '',
  ).trim();
  const pseudonym = str(
    entry.participantPseudonym ?? session.participantPseudonym ?? '',
  ).trim();
  const accessibility = isObj(options.accessibility) ? options.accessibility
    : isObj(entry.accessibility) ? entry.accessibility : null;

  return {
    raw: entry, details, total, correct, wrong, percent, profile, tested,
    strengths, toWork, observations, pseudonym, accessibility,
    id: str(entry.id).trim(),
    title: str(entry.title).trim() || 'Évaluation NOETIQ',
    date: parseDate(entry.date),
    mode: entry.mode === 'child' ? 'Enfant' : entry.mode === 'adult' ? 'Adulte' : null,
    kind: str(entry.kind).trim(),
    testId: str(entry.testId).trim(),
    difficultyMode: DIFFICULTY_NAMES[entry.difficultyMode] || str(entry.difficultyMode).trim() || null,
    durationMs: num(entry.durationMs),
    timeExpired: entry.timeExpired === true,
    experimentalIndex: num(entry.experimentalIndex) !== null
      ? clamp(Math.round(entry.experimentalIndex), 0, 100) : null,
    pointsEarned: num(entry.pointsEarned),
    pointsPossible: num(entry.pointsPossible),
    scoringVersion: str(entry.scoringVersion).trim(),
    source: str(entry.source).trim(),
    avgMs: num(entry.avgMs),
    totalMs: num(entry.totalMs),
    speed: isObj(entry.speed) ? entry.speed : null,
    byLevel: isObj(entry.byLevel) ? entry.byLevel : null,
    byFamily: isObj(entry.byFamily) ? entry.byFamily : null,
    difficultyHistory: Array.isArray(entry.difficultyHistory) ? entry.difficultyHistory : [],
  };
}

// Classification de repli si detail.errorType absent (anciennes entrées) :
// même esprit que js/analysis.js classifyError(), version simplifiée.
function classifyFallback(d) {
  const given = str(d.given).trim().toLowerCase();
  if (!given || given === 'sans réponse') return 'sans-reponse';
  if (d.family !== 'speed' && num(d.responseMs) !== null && d.responseMs < 1200) return 'rapide';
  if (d.family === 'memory' || d.domain === 'memory') return 'memoire';
  if (d.family === 'numeric' || d.domain === 'numeric') return 'calcul';
  if (d.domain === 'spatial' || d.figure) return 'visuel';
  if (d.family === 'verbal' || d.domain === 'verbal') return 'interpretation';
  if (d.domain === 'logic') return 'abstrait';
  return 'autre';
}

function errorBreakdown(e) {
  const errors = e.details.filter((d) => d.correct !== true);
  const counts = new Map();
  for (const d of errors) {
    const type = ERROR_TYPE_NAMES[d.errorType] ? d.errorType : classifyFallback(d);
    counts.set(type, (counts.get(type) || 0) + 1);
  }
  const rows = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({
      type, count,
      share: errors.length ? Math.round((count / errors.length) * 100) : 0,
    }));
  return { errors, rows };
}

/* ------------------------------------------------------------------ */
/* Moteur de mise en page A4                                           */
/* ------------------------------------------------------------------ */

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;
const TOP = 64; // ligne de base de départ (sous l'en-tête)
const BOTTOM = PAGE_H - 56; // dernière ligne de base autorisée

const COLORS = {
  navy: [0.063, 0.141, 0.243],
  blue: [0.145, 0.388, 0.922],
  blueDark: [0.118, 0.251, 0.686],
  muted: [0.357, 0.42, 0.522],
  ink: [0.12, 0.16, 0.22],
  line: [0.835, 0.867, 0.914],
  lightBg: [0.933, 0.949, 0.973],
  radarFill: [0.80, 0.87, 0.98],
  amberBg: [0.996, 0.953, 0.878],
  amberInk: [0.573, 0.251, 0.055],
  white: [1, 1, 1],
};

const FONTS = { regular: 'F1', bold: 'F2', oblique: 'F3' };

function fmt(n) { return String(Math.round(n * 100) / 100); }
function colorOp(c, stroke = false) {
  return `${fmt(c[0])} ${fmt(c[1])} ${fmt(c[2])} ${stroke ? 'RG' : 'rg'}`;
}

class Doc {
  constructor() {
    this.pages = [[]]; // flux d'opérateurs par page (chaînes Latin-1)
    this.y = TOP; // ligne de base courante, mesurée depuis le haut
  }

  ops() { return this.pages[this.pages.length - 1]; }
  push(op) { this.ops().push(op); }

  newPage() {
    this.pages.push([]);
    this.y = TOP;
  }

  ensure(height) {
    if (this.y + height > BOTTOM) this.newPage();
  }

  // Texte sur une ligne. y = ligne de base depuis le haut de page.
  text(x, y, text, { size = 10.5, font = 'regular', color = COLORS.ink, align = 'left', width = CONTENT_W } = {}) {
    const latin = transliterateForPdf(text);
    if (!latin) return;
    let tx = x;
    if (align === 'center') tx = x + (width - textWidth(latin, size, font === 'bold')) / 2;
    if (align === 'right') tx = x + width - textWidth(latin, size, font === 'bold');
    this.push(
      `BT /${FONTS[font]} ${fmt(size)} Tf ${colorOp(color)} ` +
      `1 0 0 1 ${fmt(tx)} ${fmt(PAGE_H - y)} Tm (${escapePdfString(latin)}) Tj ET`,
    );
  }

  rect(x, yTop, w, h, { fill = null, stroke = null, lineWidth = 1 } = {}) {
    const y = PAGE_H - yTop - h;
    let op = '';
    if (fill) op += `${colorOp(fill)} `;
    if (stroke) op += `${colorOp(stroke, true)} ${fmt(lineWidth)} w `;
    op += `${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`;
    this.push(op);
  }

  line(x1, y1, x2, y2, { color = COLORS.line, lineWidth = 1 } = {}) {
    this.push(
      `${colorOp(color, true)} ${fmt(lineWidth)} w ` +
      `${fmt(x1)} ${fmt(PAGE_H - y1)} m ${fmt(x2)} ${fmt(PAGE_H - y2)} l S`,
    );
  }

  polygon(points, { fill = null, stroke = null, lineWidth = 1 } = {}) {
    if (!points.length) return;
    let op = '';
    if (fill) op += `${colorOp(fill)} `;
    if (stroke) op += `${colorOp(stroke, true)} ${fmt(lineWidth)} w 1 j `;
    op += points.map(([x, y], i) => `${fmt(x)} ${fmt(PAGE_H - y)} ${i === 0 ? 'm' : 'l'}`).join(' ');
    op += ` h ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`;
    this.push(op);
  }

  paragraph(text, { size = 10.5, font = 'regular', color = COLORS.ink, leading = 15, spaceAfter = 6, x = MARGIN, width = CONTENT_W, align = 'left' } = {}) {
    const lines = wrapText(transliterateForPdf(text), width, size, font === 'bold');
    for (const lineText of lines) {
      this.ensure(leading);
      if (lineText) this.text(x, this.y, lineText, { size, font, color, align, width });
      this.y += leading;
    }
    this.y += spaceAfter;
  }

  bullet(text, { size = 10.5, leading = 15 } = {}) {
    const lines = wrapText(transliterateForPdf(text), CONTENT_W - 18, size, false);
    lines.forEach((lineText, i) => {
      this.ensure(leading);
      if (i === 0) this.text(MARGIN + 2, this.y, '•', { size, font: 'bold', color: COLORS.blueDark });
      if (lineText) this.text(MARGIN + 18, this.y, lineText, { size });
      this.y += leading;
    });
    this.y += 2;
  }

  sectionHeading(number, title) {
    this.ensure(64); // titre + au moins 2 lignes de contenu
    this.y += 10;
    const top = this.y - 20;
    this.rect(MARGIN, top, 30, 26, { fill: COLORS.navy });
    this.text(MARGIN, this.y - 2, String(number), {
      size: 13, font: 'bold', color: COLORS.white, align: 'center', width: 30,
    });
    this.text(MARGIN + 42, this.y - 2, title, { size: 15, font: 'bold', color: COLORS.navy });
    this.y += 12;
    this.line(MARGIN, this.y, MARGIN + CONTENT_W, this.y, { color: COLORS.blue, lineWidth: 1.6 });
    this.y += 20;
  }

  subHeading(text) {
    this.ensure(36);
    this.y += 4;
    this.text(MARGIN, this.y, text, { size: 11.5, font: 'bold', color: COLORS.navy });
    this.y += 17;
  }

  // Encadré (avertissement / lecture prudente), découpé si besoin.
  callout(text, { bg = COLORS.amberBg, ink = COLORS.amberInk, size = 10, leading = 14.5 } = {}) {
    const lines = wrapText(transliterateForPdf(text), CONTENT_W - 24, size, false);
    let i = 0;
    while (i < lines.length) {
      const room = Math.floor((BOTTOM - this.y - 14) / leading);
      if (room < 1) { this.newPage(); continue; }
      const chunk = lines.slice(i, i + room);
      const h = chunk.length * leading + 16;
      this.rect(MARGIN, this.y - 12, CONTENT_W, h, { fill: bg, stroke: COLORS.line });
      this.rect(MARGIN, this.y - 12, 4, h, { fill: ink });
      chunk.forEach((lineText, j) => {
        if (lineText) this.text(MARGIN + 14, this.y + 2 + j * leading, lineText, { size, color: ink });
      });
      this.y += h + 4;
      i += chunk.length;
      if (i < lines.length) this.newPage();
    }
    this.y += 4;
  }

  keyValues(pairs) {
    const labelW = 178;
    for (const [label, value] of pairs) {
      const valueLines = wrapText(transliterateForPdf(value), CONTENT_W - labelW - 10, 10.5, false);
      const labelLines = wrapText(transliterateForPdf(label), labelW - 8, 10.5, true);
      const rows = Math.max(valueLines.length, labelLines.length, 1);
      this.ensure(rows * 15 + 4);
      const top = this.y - 12;
      labelLines.forEach((l, j) => {
        if (l) this.text(MARGIN, this.y + j * 15, l, { size: 10.5, font: 'bold', color: COLORS.navy });
      });
      valueLines.forEach((l, j) => {
        if (l) this.text(MARGIN + labelW, this.y + j * 15, l, { size: 10.5 });
      });
      this.y += rows * 15 + 4;
      this.line(MARGIN, top + rows * 15 + 2, MARGIN + CONTENT_W, top + rows * 15 + 2, { lineWidth: 0.6 });
    }
    this.y += 6;
  }

  // columns: [{title, width, align}] ; rows: tableaux de chaînes.
  table(columns, rows, { size = 10, leading = 13.5 } = {}) {
    const totalW = columns.reduce((s, c) => s + c.width, 0);
    const drawHeader = () => {
      this.ensure(leading + 12);
      this.rect(MARGIN, this.y - 12, totalW, leading + 8, { fill: COLORS.navy });
      let x = MARGIN;
      for (const col of columns) {
        this.text(x + 6, this.y + 1, col.title, {
          size, font: 'bold', color: COLORS.white,
          align: col.align || 'left', width: col.width - 12,
        });
        x += col.width;
      }
      this.y += leading + 8;
    };
    drawHeader();
    rows.forEach((row, rowIdx) => {
      const cellLines = columns.map((col, ci) =>
        wrapText(transliterateForPdf(str(row[ci] ?? '—')), col.width - 12, size, ci === 0));
      const nLines = Math.max(...cellLines.map((l) => l.length), 1);
      const rowH = nLines * leading + 7;
      if (this.y + rowH > BOTTOM) {
        this.newPage();
        drawHeader();
      }
      if (rowIdx % 2 === 1) {
        this.rect(MARGIN, this.y - 11, totalW, rowH, { fill: COLORS.lightBg });
      }
      let x = MARGIN;
      columns.forEach((col, ci) => {
        cellLines[ci].forEach((l, j) => {
          if (l) {
            this.text(x + 6, this.y + 1 + j * leading, l, {
              size, font: ci === 0 ? 'bold' : 'regular',
              color: ci === 0 ? COLORS.navy : COLORS.ink,
              align: col.align || 'left', width: col.width - 12,
            });
          }
        });
        x += col.width;
      });
      this.y += rowH;
      // Filet sous la rangée : assez bas pour les descendantes de la
      // dernière ligne, assez haut pour ne pas barrer la rangée suivante.
      this.line(MARGIN, this.y - 9, MARGIN + totalW, this.y - 9, { lineWidth: 0.6 });
    });
    this.y += 8;
  }

  statCards(cards) {
    const gap = 10;
    const w = (CONTENT_W - gap * (cards.length - 1)) / cards.length;
    const h = 66;
    this.ensure(h + 10);
    const top = this.y - 14;
    cards.forEach((card, i) => {
      const x = MARGIN + i * (w + gap);
      this.rect(x, top, w, h, { fill: COLORS.lightBg, stroke: COLORS.line });
      this.rect(x, top, w, 4, { fill: COLORS.blue });
      this.text(x, top + 32, card.value, {
        size: 19, font: 'bold', color: COLORS.navy, align: 'center', width: w,
      });
      const labelLines = wrapText(transliterateForPdf(card.label), w - 12, 8.5, false).slice(0, 2);
      labelLines.forEach((l, j) => {
        this.text(x, top + 47 + j * 11, l, {
          size: 8.5, color: COLORS.muted, align: 'center', width: w,
        });
      });
    });
    this.y = top + h + 14;
  }

  // Radar 6 domaines, 100 % vectoriel (même géométrie que js/results.js).
  radar(profile) {
    const R = 112;
    const cx = PAGE_W / 2;
    const height = 348;
    this.ensure(height + 6);
    const cy = this.y + height / 2;
    const point = (i, value) => {
      const angle = (-90 + i * 60) * (Math.PI / 180);
      const r = (clamp(value, 0, 100) / 100) * R;
      return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    };
    // Surface du profil d'abord (fond clair lisible en noir et blanc),
    // puis grille et axes par-dessus, puis contour.
    const dataPts = DOMAINS.map((d, i) => {
      const p = profile.find((x) => x.id === d.id);
      return point(i, p && p.total > 0 ? p.percent : 0);
    });
    this.polygon(dataPts, { fill: COLORS.radarFill });
    for (const level of [25, 50, 75, 100]) {
      this.polygon(DOMAINS.map((_, i) => point(i, level)), { stroke: COLORS.line, lineWidth: 0.9 });
    }
    DOMAINS.forEach((_, i) => {
      const [x, y] = point(i, 100);
      this.line(cx, cy, x, y, { lineWidth: 0.9 });
    });
    this.polygon(dataPts, { stroke: COLORS.blueDark, lineWidth: 2.2 });
    for (const [x, y] of dataPts) {
      this.rect(x - 2.6, y - 2.6, 5.2, 5.2, { fill: COLORS.blueDark });
    }
    DOMAINS.forEach((d, i) => {
      const [lx, ly] = point(i, 126);
      const p = profile.find((x) => x.id === d.id);
      const value = p && p.total > 0 ? `${p.percent} %` : 'non testé';
      const words = d.name.split(' ');
      const mid = Math.ceil(words.length / 2);
      const anchor = Math.abs(lx - cx) < 20 ? 'center' : lx > cx ? 'left' : 'right';
      const labelW = 132;
      const x = anchor === 'center' ? lx - labelW / 2
        : anchor === 'left' ? lx : lx - labelW;
      this.text(x, ly - 10, words.slice(0, mid).join(' '), {
        size: 10, font: 'bold', color: COLORS.navy, align: anchor, width: labelW,
      });
      this.text(x, ly + 3, words.slice(mid).join(' '), {
        size: 10, font: 'bold', color: COLORS.navy, align: anchor, width: labelW,
      });
      this.text(x, ly + 17, value, {
        size: 10, color: COLORS.muted, align: anchor, width: labelW,
      });
    });
    this.y += height + 4;
  }
}

/* ------------------------------------------------------------------ */
/* Assemblage du PDF (objets, xref, métadonnées)                       */
/* ------------------------------------------------------------------ */

function pdfDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function assemblePdf(pagesOps, { title, subject, generatedAt, reportId }) {
  const objects = []; // index 0 = objet 1
  const add = (body) => { objects.push(body); return objects.length; };

  const catalogId = 1;
  const pagesId = 2;
  objects.push(''); // réservé catalogue
  objects.push(''); // réservé pages
  const fontRegular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const fontOblique = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const ops of pagesOps) {
    const stream = ops.join('\n');
    const contentId = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${fmt(PAGE_W)} ${fmt(PAGE_H)}] ` +
      `/Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R /F3 ${fontOblique} 0 R >> >> ` +
      `/Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R /Lang (fr-FR) >>`;
  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  // Métadonnées : PDFDocEncoding, pas WinAnsi — on plie en ASCII sûr
  // pour éviter les caractères parasites dans les lecteurs (Š, ™…).
  const meta = (s) => escapePdfString(transliterateForPdf(s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '-'));
  const infoId = add(
    `<< /Title (${meta(title)}) ` +
    `/Author (NOETIQ) /Creator (NOETIQ - rapport PDF local) ` +
    `/Subject (${meta(subject)}) ` +
    `/Keywords (NOETIQ, evaluation cognitive, indice experimental, ${meta(reportId)}) ` +
    `/CreationDate (${pdfDate(generatedAt)}) /ModDate (${pdfDate(generatedAt)}) >>`,
  );

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${infoId} 0 R >>\n` +
    `startxref\n${xrefPos}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i += 1) bytes[i] = pdf.charCodeAt(i) & 0xFF;
  return bytes;
}

/* ------------------------------------------------------------------ */
/* Contenu du rapport (11 sections)                                    */
/* ------------------------------------------------------------------ */

function accessibilityPairs(accessibility) {
  if (!accessibility) return null;
  const pairs = [];
  for (const [key, value] of Object.entries(accessibility)) {
    if (value === null || value === undefined || value === '') continue;
    const label = ACCESSIBILITY_LABELS[key] || key;
    let display;
    if (typeof value === 'boolean') display = value ? 'Oui' : 'Non';
    else if (isObj(value)) {
      display = Object.entries(value)
        .map(([k, v]) => `${ACCESSIBILITY_LABELS[k] || k} : ${ACCESSIBILITY_VALUES[str(v)] || str(v)}`)
        .join(' ; ');
    } else if (Array.isArray(value)) display = value.map(str).join(', ');
    else display = ACCESSIBILITY_VALUES[str(value)] || str(value);
    if (display) pairs.push([label, display]);
  }
  return pairs.length ? pairs : null;
}

function indicatorRows(map, labelFn) {
  if (!isObj(map)) return [];
  return Object.entries(map)
    .filter(([, b]) => isObj(b) && num(b.total) > 0)
    .map(([key, b]) => [
      labelFn(key),
      `${Math.round(num(b.correct) || 0)}/${Math.round(num(b.total) || 0)}`,
      `${Math.round(num(b.wrong) ?? ((num(b.total) || 0) - (num(b.correct) || 0)))}`,
      `${clamp(Math.round(num(b.percent) ?? ((num(b.correct) || 0) / num(b.total)) * 100), 0, 100)} %`,
      num(b.avgMs) !== null ? formatDuration(b.avgMs) : '—',
    ]);
}

export function generateReportPdf(rawEntry, options = {}) {
  const opts = isObj(options) ? options : {};
  const e = normalizeEntry(rawEntry, opts);
  const generatedAt = parseDate(opts.generatedAt) || new Date();
  const reportId = str(opts.reportId).trim()
    || (e.id ? `NOETIQ-${e.id}` : `NOETIQ-${generatedAt.toISOString().slice(0, 10)}`);
  const maxExamples = clamp(Math.round(num(opts.maxExamples) ?? 5), 0, 20);
  const includeExamples = opts.includeExamples !== false && maxExamples > 0;

  const doc = new Doc();
  const modeLabel = e.mode || 'non renseigné';
  const indexLabel = e.experimentalIndex !== null ? String(e.experimentalIndex) : '—';
  const percentLabel = e.percent !== null ? `${e.percent} %` : '—';

  /* ---- 1. Couverture ---- */
  doc.rect(0, 0, PAGE_W, 196, { fill: COLORS.navy });
  doc.rect(0, 196, PAGE_W, 6, { fill: COLORS.blue });
  doc.text(MARGIN, 58, '1 · Couverture', { size: 10, font: 'bold', color: [0.62, 0.72, 0.88] });
  doc.text(MARGIN, 108, 'NOETIQ', { size: 44, font: 'bold', color: COLORS.white });
  doc.text(MARGIN, 136, 'Évaluation cognitive — rapport de session', {
    size: 15, color: [0.85, 0.90, 0.97],
  });
  doc.text(MARGIN, 160, 'Outil d’entraînement expérimental · aucun diagnostic · pas un QI', {
    size: 10.5, font: 'oblique', color: [0.72, 0.80, 0.92],
  });
  doc.y = 248;
  doc.paragraph(e.title, { size: 19, font: 'bold', color: COLORS.navy, leading: 24, spaceAfter: 4 });
  doc.paragraph(
    `Session du ${formatDateFr(e.date)} · parcours ${modeLabel}` +
    (e.difficultyMode ? ` · difficulté ${e.difficultyMode}` : '') +
    (e.pseudonym ? ` · participant (pseudonyme) : ${e.pseudonym}` : ''),
    { size: 11.5, color: COLORS.muted, leading: 16, spaceAfter: 14 },
  );
  doc.statCards([
    { value: indexLabel, label: 'Indice expérimental 0-100 (pas un QI)' },
    { value: percentLabel, label: 'Réussite globale' },
    { value: `${e.correct}/${e.total}`, label: 'Bonnes réponses' },
    { value: formatDuration(e.durationMs), label: 'Durée de passation' },
  ]);
  doc.callout(
    'Lecture prudente : ce rapport décrit une performance à des exercices ' +
    'd’entraînement originaux, à un moment donné et dans des conditions ' +
    'particulières. L’indice expérimental (0-100) n’est ni un QI, ni un ' +
    'percentile, ni un score clinique : aucune norme validée n’est ' +
    'intégrée à NOETIQ. Voir la section 10, « Limites et interprétation ».',
  );
  doc.paragraph(
    `Rapport ${reportId} · généré localement le ${formatDateFr(generatedAt)} ` +
    '(aucune donnée envoyée à un serveur).',
    { size: 9.5, color: COLORS.muted },
  );
  doc.paragraph(
    'Sommaire : 2 Identification · 3 Présentation · 4 Résumé · 5 Radar · ' +
    '6 Domaines · 7 Erreurs · 8 Temps · 9 Observations · 10 Limites · 11 Conclusion.',
    { size: 9.5, color: COLORS.muted },
  );

  /* ---- 2. Identification de la session ---- */
  doc.newPage();
  doc.sectionHeading(2, REPORT_SECTIONS[1]);
  const a11y = accessibilityPairs(e.accessibility);
  doc.keyValues([
    ['Évaluation', e.title],
    ['Date et heure de session', formatDateFr(e.date)],
    ['Parcours', modeLabel === 'non renseigné' ? 'Non renseigné (ancienne entrée)' : modeLabel],
    ['Mode de difficulté', e.difficultyMode || 'Non renseigné (ancienne entrée)'],
    ['Type de passation', e.source === 'examiner'
      ? 'Préparée par un examinateur (mode local)'
      : 'Passation libre par le participant'],
    ...(e.pseudonym ? [['Participant (pseudonyme)', e.pseudonym]] : []),
    ['Durée de passation', formatDuration(e.durationMs) + (e.timeExpired ? ' (temps limite atteint)' : '')],
    ['Questions notées', e.total ? String(e.total) : 'Non renseigné'],
    ['Version de notation', e.scoringVersion
      ? `Notation ${e.scoringVersion}`
      : 'Ancienne version (avant versionnement)'],
    ['Normes de référence', 'Aucune norme validée intégrée : score standard et percentile indisponibles'],
    ['Réglages d’accessibilité', a11y
      ? a11y.map(([k, v]) => `${k} : ${v}`).join(' ; ')
      : 'Non renseignés dans cette entrée d’historique'],
    ['Identifiant du rapport', reportId],
    ['Génération du rapport', `${formatDateFr(generatedAt)} (génération locale, hors ligne)`],
  ]);
  if (e.difficultyHistory.length) {
    doc.subHeading('Historique de difficulté (mode adaptatif)');
    doc.paragraph(e.difficultyHistory.slice(0, 30).map((h) => isObj(h)
      ? `${str(h.domain)} -> ${str(h.level)} (${str(h.reason)})` : str(h)).join(' · '));
  }

  /* ---- 3. Présentation de l’évaluation ---- */
  doc.sectionHeading(3, REPORT_SECTIONS[2]);
  doc.paragraph(
    'NOETIQ est une plateforme d’entraînement cognitif composée d’exercices ' +
    'originaux, inspirés des grandes familles d’épreuves cognitives ' +
    '(raisonnement, mémoire, vitesse, spatial…) sans reprendre les items ' +
    'propriétaires des tests cliniques. Cette session couvre ' +
    `${e.tested.length} des 6 domaines suivis` +
    (e.tested.length
      ? ` : ${e.tested.map((p) => p.name.toLowerCase()).join(', ')}.`
      : ' (détail par domaine non disponible pour cette entrée).'),
  );
  doc.bullet('Raisonnement logique : règles cachées, déduction, suites et analogies.');
  doc.bullet('Raisonnement numérique : calcul mental, problèmes et suites de nombres.');
  doc.bullet('Compréhension verbale : vocabulaire, analogies verbales et compréhension.');
  doc.bullet('Mémoire de travail : empans, positions et rappels à court terme.');
  doc.bullet('Vitesse de traitement : réponses justes sous contrainte de temps.');
  doc.bullet('Intelligence spatiale : rotations, motifs et relations spatiales.');
  doc.paragraph(
    'Chaque réponse est corrigée automatiquement. L’indice expérimental ' +
    'pondère la réussite par le niveau de difficulté des exercices ' +
    '(Facile x1, Intermédiaire x1,25, Difficile x1,5, Expert x1,75). ' +
    'Il sert à suivre une progression personnelle d’entraînement, pas à ' +
    'comparer une personne à une population de référence.',
    { spaceAfter: 2 },
  );

  /* ---- 4. Résumé des résultats ---- */
  doc.sectionHeading(4, REPORT_SECTIONS[3]);
  doc.statCards([
    { value: indexLabel, label: 'Indice expérimental 0-100 (pas un QI)' },
    { value: percentLabel, label: 'Réussite globale' },
    { value: String(e.correct), label: 'Bonnes réponses' },
    { value: String(e.wrong), label: 'Mauvaises réponses' },
  ]);
  doc.keyValues([
    ['Bonnes / mauvaises réponses', `${e.correct} bonne(s), ${e.wrong} mauvaise(s), sur ${e.total} question(s) notée(s)`],
    ['Réussite', percentLabel],
    ['Indice de performance expérimental', e.experimentalIndex !== null
      ? `${e.experimentalIndex} / 100 (pondéré par difficulté) — ce n’est pas un QI`
      : 'Non disponible pour cette ancienne entrée'],
    ...(e.pointsPossible !== null
      ? [['Barème pondéré', `${Math.round(e.pointsEarned || 0)}/${Math.round(e.pointsPossible)} points`]] : []),
    ['Points forts observés', e.strengths.length
      ? e.strengths.join(', ')
      : 'Aucun domaine au-dessus de 70 % cette fois — un point de départ, pas un verdict'],
    ['Domaines à travailler', e.toWork.length
      ? e.toWork.join(', ')
      : 'Aucun domaine faible détecté dans cette évaluation'],
    ['Score standard / percentile', 'Indisponible faute de normes validées — aucun percentile n’est inventé'],
  ]);

  /* ---- 5. Radar ---- */
  doc.sectionHeading(5, REPORT_SECTIONS[4]);
  doc.paragraph(
    'Pourcentage de réussite par domaine dans cette session. Un domaine ' +
    '« non testé » n’a pas été couvert par ce parcours : son sommet est ' +
    'au centre par convention graphique, ce n’est pas un score de 0 %.',
    { color: COLORS.muted },
  );
  doc.radar(e.profile);

  /* ---- 6. Résultats par domaine ---- */
  doc.sectionHeading(6, REPORT_SECTIONS[5]);
  doc.table(
    [
      { title: 'Domaine', width: 190 },
      { title: 'Bonnes', width: 70, align: 'center' },
      { title: 'Mauvaises', width: 80, align: 'center' },
      { title: 'Réussite', width: 80, align: 'center' },
      { title: 'Temps moyen', width: CONTENT_W - 420, align: 'right' },
    ],
    e.profile.map((p) => [
      p.name,
      p.total ? `${p.correct}/${p.total}` : 'non testé',
      p.total ? String(p.wrong) : '—',
      p.total ? `${p.percent} %` : '—',
      p.avgMs !== null ? formatDuration(p.avgMs) : '—',
    ]),
  );
  doc.paragraph(
    'Lecture relative à soi-même : comparer les domaines entre eux ' +
    'indique où l’entraînement peut porter, sans classer la personne ' +
    'par rapport à une norme extérieure.',
    { color: COLORS.muted, size: 10 },
  );
  const levelRows = indicatorRows(e.byLevel, (id) => id);
  if (levelRows.length) {
    doc.subHeading('Performance par niveau de difficulté');
    doc.table(
      [
        { title: 'Niveau', width: 190 },
        { title: 'Bonnes', width: 70, align: 'center' },
        { title: 'Mauvaises', width: 80, align: 'center' },
        { title: 'Réussite', width: 80, align: 'center' },
        { title: 'Temps moyen', width: CONTENT_W - 420, align: 'right' },
      ],
      levelRows,
    );
  }
  const familyRows = indicatorRows(e.byFamily, (id) => FAMILY_NAMES[id] || id);
  if (familyRows.length) {
    doc.subHeading('Résultats par module');
    doc.table(
      [
        { title: 'Module', width: 190 },
        { title: 'Bonnes', width: 70, align: 'center' },
        { title: 'Mauvaises', width: 80, align: 'center' },
        { title: 'Réussite', width: 80, align: 'center' },
        { title: 'Temps moyen', width: CONTENT_W - 420, align: 'right' },
      ],
      familyRows,
    );
  }

  /* ---- 7. Analyse des erreurs ---- */
  doc.sectionHeading(7, REPORT_SECTIONS[6]);
  const { errors, rows: errorRows } = errorBreakdown(e);
  if (!e.details.length) {
    doc.paragraph(
      `Le détail question par question n’est pas disponible pour cette ` +
      `entrée (ancienne entrée d’historique) : ${e.wrong} mauvaise(s) ` +
      'réponse(s) au total, sans classification possible.',
    );
  } else if (!errors.length) {
    doc.paragraph('Aucune erreur dans cette session : toutes les réponses notées sont justes.');
  } else {
    doc.paragraph(
      `${errors.length} erreur(s) classée(s) par une heuristique automatique ` +
      '(type d’exercice, domaine et temps de réponse). Cette classification ' +
      'peut se tromper : elle aide à choisir quoi retravailler, elle ne ' +
      'diagnostique rien.',
      { color: COLORS.muted, size: 10 },
    );
    doc.table(
      [
        { title: 'Type d’erreur probable', width: 190 },
        { title: 'Nombre', width: 70, align: 'center' },
        { title: 'Part des erreurs', width: 110, align: 'center' },
        { title: 'Lecture possible', width: CONTENT_W - 370 },
      ],
      errorRows.map((r) => [
        ERROR_TYPE_NAMES[r.type], String(r.count), `${r.share} %`, ERROR_TYPE_HINTS[r.type],
      ]),
    );
    if (includeExamples) {
      doc.subHeading('Exemples d’erreurs (extraits)');
      errors.slice(0, maxExamples).forEach((d, i) => {
        const domain = DOMAINS.find((x) => x.id === d.domain);
        doc.paragraph(
          `${i + 1}. [${domain ? domain.name : str(d.category) || 'Exercice'}` +
          `${d.level ? ` · ${str(d.level)}` : ''}] ${truncate(d.prompt, 220)}`,
          { font: 'bold', color: COLORS.navy, spaceAfter: 1 },
        );
        doc.paragraph(
          `Réponse donnée : ${truncate(d.given, 140) || 'sans réponse'} · ` +
          `Bonne réponse : ${truncate(d.expected, 140)}` +
          (num(d.responseMs) !== null ? ` · temps : ${formatDuration(d.responseMs)}` : ''),
          { x: MARGIN + 16, width: CONTENT_W - 16, spaceAfter: 1 },
        );
        if (str(d.explanation).trim()) {
          doc.paragraph(truncate(d.explanation, 320), {
            x: MARGIN + 16, width: CONTENT_W - 16, color: COLORS.muted, size: 10, spaceAfter: 8,
          });
        }
      });
      if (errors.length > maxExamples) {
        doc.paragraph(
          `… et ${errors.length - maxExamples} autre(s) erreur(s) non détaillée(s) ici ` +
          '(corrigé complet dans l’application).',
          { color: COLORS.muted, size: 10 },
        );
      }
    }
  }

  /* ---- 8. Temps de réponse ---- */
  doc.sectionHeading(8, REPORT_SECTIONS[7]);
  const timedDetails = e.details.filter((d) => num(d.responseMs) !== null);
  const times = timedDetails.map((d) => d.responseMs).sort((a, b) => a - b);
  const median = times.length
    ? (times.length % 2
      ? times[(times.length - 1) / 2]
      : (times[times.length / 2 - 1] + times[times.length / 2]) / 2)
    : null;
  const speedAccuracy = e.speed && num(e.speed.accuracy) !== null
    ? `${Math.round(e.speed.accuracy * 100)} %` : null;
  doc.keyValues([
    ['Durée totale de passation', formatDuration(e.durationMs)],
    ['Temps moyen par question', formatDuration(e.avgMs)],
    ...(median !== null ? [['Temps médian par question', formatDuration(median)]] : []),
    ...(times.length ? [[
      'Temps le plus court / le plus long',
      `${formatDuration(times[0])} / ${formatDuration(times[times.length - 1])}`,
    ]] : []),
    ...(e.speed && num(e.speed.avgCorrectMs) !== null
      ? [['Temps moyen des bonnes réponses', formatDuration(e.speed.avgCorrectMs)]] : []),
    ...(speedAccuracy
      ? [['Précision sur les questions chronométrées', speedAccuracy]] : []),
    ...(e.timeExpired ? [['Temps limite', 'Atteint pendant la session']] : []),
  ]);
  doc.paragraph(
    'Vitesse et précision sont rapportées séparément : aller vite ne vaut ' +
    'que si les réponses restent justes. Un temps long peut aussi ' +
    'refléter une réflexion soigneuse, une interruption ou la fatigue — ' +
    'le contexte de passation compte autant que le chiffre.',
    { color: COLORS.muted, size: 10 },
  );

  /* ---- 9. Observations de l’examinateur ---- */
  doc.sectionHeading(9, REPORT_SECTIONS[8]);
  if (e.observations) {
    for (const para of e.observations.split(/\n{2,}/)) {
      doc.paragraph(para.replace(/\n/g, ' '));
    }
    doc.paragraph(
      'Observations saisies localement par l’examinateur ; elles décrivent ' +
      'le contexte de passation et ne constituent pas un avis clinique.',
      { color: COLORS.muted, size: 9.5, font: 'oblique' },
    );
  } else {
    doc.paragraph(
      'Aucune observation d’examinateur n’est associée à cette session. ' +
      'Le contexte de passation (fatigue, interruptions, environnement) ' +
      'n’est donc pas documenté : à garder en tête avant toute comparaison ' +
      'avec une autre session.',
    );
  }

  /* ---- 10. Limites ---- */
  doc.sectionHeading(10, REPORT_SECTIONS[9]);
  doc.bullet('Pas de normes : aucune table de normes validée n’est intégrée. Score standard, percentile, âge mental et intervalle de confiance sont donc indisponibles — et jamais inventés.');
  doc.bullet('Pas un QI : l’indice expérimental 0-100 est un pourcentage de réussite pondéré par difficulté, propre à NOETIQ. Il ne se compare ni à un QI clinique, ni aux résultats d’autres tests.');
  doc.bullet('Pas un diagnostic : ce rapport ne détecte ni trouble, ni haut potentiel, ni difficulté d’apprentissage. Seul un professionnel qualifié, avec des outils validés et un entretien, peut poser ce type de conclusion.');
  doc.bullet('Conditions de passation : fatigue, stress, bruit, interruptions, taille d’écran, familiarité avec l’appareil et effets d’apprentissage influencent les résultats d’un jour à l’autre.');
  doc.bullet('Échantillon limité : le nombre de questions par domaine est faible ; un écart de quelques points entre domaines ou entre sessions peut relever du hasard des items tirés.');
  doc.bullet('Classification des erreurs heuristique : automatique et approximative, elle peut se tromper sur la cause réelle d’une erreur.');
  doc.bullet('Données locales : ce rapport est généré sur l’appareil, à partir de l’historique local. Sa diffusion relève de la responsabilité de la personne qui le partage.');

  /* ---- 11. Conclusion ---- */
  doc.sectionHeading(11, REPORT_SECTIONS[10]);
  const best = e.tested.length
    ? [...e.tested].sort((a, b) => b.percent - a.percent)[0] : null;
  const weakest = e.tested.length
    ? [...e.tested].sort((a, b) => a.percent - b.percent)[0] : null;
  doc.paragraph(
    `Dans cette session${e.percent !== null ? `, la réussite globale est de ${e.percent} %` : ''}` +
    (e.experimentalIndex !== null
      ? ` et l’indice expérimental de ${e.experimentalIndex}/100 (rappel : pas un QI).`
      : '.') +
    (best && weakest && best.id !== weakest.id
      ? ` Le domaine le plus réussi est ${best.name.toLowerCase()} (${best.percent} %) ; ` +
        `celui qui laisse le plus de marge de progression est ${weakest.name.toLowerCase()} (${weakest.percent} %).`
      : '') +
    ' Ces constats décrivent une performance d’entraînement à un instant ' +
    'donné ; ils ne définissent ni une capacité générale, ni un niveau ' +
    'd’intelligence.',
  );
  // Étape 42 : commentaires automatiques descriptifs (données observées).
  try {
    const comments = expertComments(rawEntry);
    if (comments.length) {
      doc.subHeading('Commentaires descriptifs (rapport expert, étape 42)');
      for (const c of comments.slice(0, 8)) doc.bullet(c.text);
    }
  } catch { /* rapport PDF jamais bloqué par les commentaires */ }
  doc.subHeading('Pistes prudentes pour la suite');
  if (e.toWork.length) {
    doc.bullet(`Entraîner en priorité : ${e.toWork.join(', ').toLowerCase()}, par sessions courtes et régulières.`);
  }
  doc.bullet('Refaire une évaluation comparable dans des conditions similaires (repos, calme, même parcours) avant de conclure à une progression ou à un recul.');
  doc.bullet('Relire les explications des erreurs dans l’application : c’est là que l’entraînement produit son effet.');
  doc.bullet('Pour toute question clinique, scolaire ou professionnelle importante, s’adresser à un professionnel qualifié plutôt qu’à cet outil.');
  doc.callout(
    'NOETIQ — outil d’entraînement expérimental. Exercices originaux, ' +
    'notation expérimentale, aucune norme validée intégrée. ' +
    `Rapport ${reportId}, généré localement le ${formatDateFr(generatedAt)}.`,
    { bg: COLORS.lightBg, ink: COLORS.navy },
  );

  /* ---- En-têtes et pieds de page (total de pages connu) ---- */
  const totalPages = doc.pages.length;
  doc.pages.forEach((ops, i) => {
    const headerFooter = new Doc();
    if (i > 0) {
      headerFooter.text(MARGIN, 36, 'NOETIQ — Rapport de session', {
        size: 9, font: 'bold', color: COLORS.muted,
      });
      headerFooter.text(MARGIN, 36, truncate(e.title, 52), {
        size: 9, color: COLORS.muted, align: 'right', width: CONTENT_W,
      });
      headerFooter.line(MARGIN, 44, MARGIN + CONTENT_W, 44, { lineWidth: 0.8 });
    }
    headerFooter.line(MARGIN, PAGE_H - 42, MARGIN + CONTENT_W, PAGE_H - 42, { lineWidth: 0.8 });
    headerFooter.text(MARGIN, PAGE_H - 28, `${reportId} · généré le ${formatDateFr(generatedAt, false)}`, {
      size: 8.5, color: COLORS.muted,
    });
    headerFooter.text(MARGIN, PAGE_H - 28, `Page ${i + 1} / ${totalPages}`, {
      size: 8.5, font: 'bold', color: COLORS.muted, align: 'right', width: CONTENT_W,
    });
    headerFooter.text(MARGIN, PAGE_H - 16, 'Indice expérimental 0-100 — pas un QI, pas un diagnostic', {
      size: 8, font: 'oblique', color: COLORS.muted, align: 'center', width: CONTENT_W,
    });
    ops.push(...headerFooter.pages[0]);
  });

  return assemblePdf(doc.pages, {
    title: `NOETIQ — Rapport de session : ${e.title}`,
    subject: 'Rapport d’évaluation cognitive expérimentale (indice 0-100, pas un QI)',
    generatedAt,
    reportId,
  });
}

export function generateReportPdfBlob(entry, options = {}) {
  const bytes = generateReportPdf(entry, options);
  return new Blob([bytes], { type: 'application/pdf' });
}

export function reportPdfFilename(rawEntry, options = {}) {
  const opts = isObj(options) ? options : {};
  const entry = isObj(rawEntry) ? rawEntry : {};
  const date = parseDate(entry.date) || parseDate(opts.generatedAt) || new Date();
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-` +
    `${String(date.getDate()).padStart(2, '0')}`;
  const slug = slugify(entry.id || entry.title || 'session');
  return `noetiq-rapport-${iso}${slug ? `-${slug}` : ''}.pdf`;
}

export function downloadReportPdf(entry, options = {}) {
  if (typeof document === 'undefined' || typeof URL === 'undefined'
    || typeof URL.createObjectURL !== 'function') {
    throw new Error(
      'downloadReportPdf() nécessite un navigateur ; ' +
      'hors navigateur, utiliser generateReportPdf() -> Uint8Array.',
    );
  }
  const filename = (isObj(options) && str(options.filename).trim())
    || reportPdfFilename(entry, options);
  const blob = generateReportPdfBlob(entry, options);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  try { a.click(); } catch {
    // Repli : ouvrir le PDF dans un onglet (téléchargement bloqué).
    if (typeof window !== 'undefined' && typeof window.open === 'function') window.open(url, '_blank');
    else throw new Error('Téléchargement du PDF bloqué par le navigateur.');
  }
  a.remove();
  if (typeof setTimeout === 'function') setTimeout(() => URL.revokeObjectURL(url), 4000);
  else URL.revokeObjectURL(url);
  return filename;
}
