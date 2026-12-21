// Étape 53 — Importation de questionnaires que l'utilisateur possède
// ou est autorisé à utiliser.
//
// Principes :
// - JSON et CSV : analyse et validation strictes, erreurs précises
//   (chemin ou ligne), jamais d'invention de réponse, de barème ou de
//   table normative manquants : ils sont signalés et bloquent la
//   « publication locale » (statut brouillon → validé) tant que les
//   champs indispensables manquent.
// - Licence / droits et source OBLIGATOIRES dans les métadonnées,
//   avertissement droits d'auteur avant import (vue), droits déclarés
//   conservés avec le questionnaire.
// - PDF / DOCX : extraction de texte best-effort, sans dépendance
//   lourde (DOCX = zip + XML via DecompressionStream ; PDF = chaînes
//   texte des flux, décompression Flate si possible). Limites
//   honnêtes : un PDF scanné (image) ne donne aucun texte, pas d'OCR
//   prétendu ; la saisie manuelle guidée prend le relais.
// - Images d'exercices : illustrations rattachées en data URL bornée,
//   pas d'OCR.
// - Stockage LOCAL uniquement (localStorage via js/storage.js, clé
//   dédiée) : les questionnaires importés ne sont PAS synchronisés
//   (le format de sauvegarde/synchronisation existant ne les couvre
//   pas ; les y ajouter risquerait de casser comptes et synchro).
//   Étiquetage visible « questionnaire importé par l'utilisateur »,
//   distinct des exercices NOETIQ. Historique NOETIQ intact : les
//   résultats importés vivent dans cette clé séparée.
// - Conversion en QI : uniquement via js/scoring-engine.js
//   (convertWithImportedTable), par la table normative importée.

import { load, save, lastStorageError } from './storage.js';
import { validateImportedNormTable } from './scoring-engine.js';

export const IMPORT_STORAGE_KEY = 'importedQuestionnaires';
export const QUESTIONNAIRE_FORMAT = 'noetiq-questionnaire';
export const MAX_IMPORTED_QUESTIONNAIRES = 50;
export const MAX_IMPORTED_QUESTIONS = 500;
export const MAX_IMPORT_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_STORED_ORIGINAL_CHARS = 200 * 1024;
export const MAX_IMAGE_BYTES = 500 * 1024;
export const IMPORTED_LABEL = 'Questionnaire importé par l’utilisateur';

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}
function isFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}
function cleanStr(v, max = 500) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}
function toNumber(v) {
  if (isFiniteNumber(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.trim().replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function newImportedId() {
  let rand = '';
  try {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      rand = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    }
  } catch { /* repli ci-dessous */ }
  if (!rand) rand = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `importe-${rand}`;
}

/* ------------------------------------------------------------------ */
/* Schéma documenté (affiché dans l'interface)                          */
/* ------------------------------------------------------------------ */

export const JSON_SCHEMA_EXAMPLE = Object.freeze({
  format: QUESTIONNAIRE_FORMAT,
  formatVersion: 1,
  metadata: {
    name: 'Nom du questionnaire (obligatoire)',
    author: 'Auteur ou organisme (obligatoire)',
    version: 'Version exacte, ex. 1.0 (obligatoire)',
    source: 'D’où vient le document (obligatoire)',
    licence: 'Licence ou droits d’utilisation déclarés (obligatoire)',
    ageMin: 16,
    ageMax: 65,
    durationMin: 20,
    instructions: 'Consignes de passation (texte libre)',
    language: 'fr',
  },
  scoring: { pointsPerCorrect: 1, pointsPerWrong: 0, pointsPerBlank: 0 },
  normativeTable: null,
  // Optionnel (étape 55) : questions d'exemple de familiarisation,
  // présentées avant la passation, JAMAIS notées ni comptées.
  practiceQuestions: [
    {
      prompt: 'Question d’exemple (non notée) : combien font 1 + 1 ?',
      choices: ['1', '2', '3'],
      answer: 1,
      explanation: '1 + 1 = 2. Cet exemple sert uniquement à se familiariser.',
      domain: 'Exemple',
    },
  ],
  questions: [
    {
      prompt: 'Énoncé de la question (obligatoire)',
      choices: ['Choix A', 'Choix B', 'Choix C'],
      answer: 0,
      explanation: 'Explication de la bonne réponse (recommandée)',
      domain: 'Domaine, ex. Raisonnement',
      points: 1,
    },
  ],
});

export const CSV_COLUMNS = Object.freeze([
  'enonce', 'choix1', 'choix2', 'choix3', 'choix4',
  'reponse', 'explication', 'domaine', 'points',
]);

export const CSV_EXAMPLE = [
  '# nom=Mon questionnaire',
  '# auteur=Nom de l’auteur ou organisme',
  '# version=1.0',
  '# source=Document que je possède',
  '# licence=Droits déclarés : usage personnel autorisé',
  '# duree_min=20',
  '# age_min=16',
  '# age_max=65',
  '# consignes=Choisis la bonne réponse pour chaque question.',
  'enonce;choix1;choix2;choix3;choix4;reponse;explication;domaine;points',
  'Combien font 2 + 2 ?;3;4;5;6;2;2 + 2 = 4.;Numérique;1',
].join('\n');

/* Table SYNTHÉTIQUE de démonstration du format (aucune vraie norme,
   aucune valeur d'un test réel) : uniquement pour montrer la forme
   attendue d'une table normative importée. */
export const SYNTHETIC_TABLE_EXAMPLE = Object.freeze({
  version: '1.0',
  source: 'EXEMPLE SYNTHÉTIQUE DE DÉMONSTRATION — aucune vraie norme',
  normativePopulation: 'Population fictive de démonstration du format',
  conversionDescription: 'Démonstration : lire la ligne du score brut dans la tranche d’âge.',
  scoreBasis: 'brut',
  iqScale: { mean: 100, sd: 15 },
  outOfRange: 'refus',
  ageBrackets: [
    {
      id: '16-65', label: '16 à 65 ans (fictif)', minAge: 16, maxAge: 65,
      rows: [
        { rawMin: 0, rawMax: 0, iq: 70, percentile: 2 },
        { rawMin: 1, rawMax: 1, iq: 100, percentile: 50 },
      ],
    },
  ],
});

/* ------------------------------------------------------------------ */
/* Validation / normalisation                                          */
/* ------------------------------------------------------------------ */

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function cleanPlain(value, depth = 0) {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') return value.slice(0, 4000);
  if (depth > 8) return null;
  if (Array.isArray(value)) return value.slice(0, 1000).map((v) => cleanPlain(v, depth + 1));
  if (isPlainObject(value)) {
    const out = {};
    for (const [k, v] of Object.entries(value).slice(0, 200)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      out[k.slice(0, 100)] = cleanPlain(v, depth + 1);
    }
    return out;
  }
  return null;
}

export function validateImageDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') {
    return { ok: false, error: 'Image absente ou illisible.' };
  }
  const match = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    return { ok: false, error: 'Format d’image non accepté (PNG, JPEG, WebP ou GIF en data URL base64 attendu).' };
  }
  const bytes = Math.floor((match[2].length * 3) / 4);
  if (bytes > MAX_IMAGE_BYTES) {
    return {
      ok: false, bytes,
      error: `Image trop volumineuse (${Math.round(bytes / 1024)} Ko, maximum ${Math.round(MAX_IMAGE_BYTES / 1024)} Ko) : réduis-la avant de la rattacher.`,
    };
  }
  return { ok: true, bytes, error: null };
}

function issue(list, severity, path, message) {
  list.push({ severity, path, message });
}

function normalizeAnswer(rawAnswer, choices, path, issues) {
  if (rawAnswer === null || rawAnswer === undefined || rawAnswer === '') {
    issue(issues, 'bloquant', path,
      'Réponse correcte manquante : elle ne sera pas inventée, indique-la pour pouvoir valider.');
    return null;
  }
  if (Number.isInteger(rawAnswer)) {
    if (rawAnswer < 0 || rawAnswer >= choices.length) {
      issue(issues, 'bloquant', path,
        `Réponse ${rawAnswer} hors des choix (index attendu entre 0 et ${choices.length - 1}).`);
      return null;
    }
    return rawAnswer;
  }
  if (typeof rawAnswer === 'string') {
    const exact = choices.indexOf(rawAnswer.trim());
    if (exact >= 0) return exact;
    if (/^\d+$/.test(rawAnswer.trim())) {
      const idx = Number(rawAnswer.trim());
      if (idx >= 0 && idx < choices.length) return idx;
      issue(issues, 'bloquant', path,
        `Réponse « ${rawAnswer} » hors des choix (index entre 0 et ${choices.length - 1}, ou texte exact d’un choix).`);
      return null;
    }
    issue(issues, 'bloquant', path,
      `Réponse « ${rawAnswer.slice(0, 80)} » introuvable parmi les choix : indique l’index (à partir de 0) ou le texte exact du bon choix.`);
    return null;
  }
  issue(issues, 'bloquant', path, 'Réponse correcte illisible (index ou texte exact du choix attendu).');
  return null;
}

/**
 * Normalise et valide un questionnaire (objet déjà analysé).
 * Renvoie { ok, questionnaire, issues, missing } :
 * - questionnaire : toujours un brouillon exploitable pour correction
 *   manuelle (rien n'est inventé, les manques restent vides/null) ;
 * - ok / publication possible seulement sans issue « bloquant ».
 */
export function validateQuestionnaire(raw) {
  const issues = [];
  const src = isPlainObject(raw) ? raw : {};
  if (!isPlainObject(raw)) {
    issue(issues, 'bloquant', '', 'Le questionnaire doit être un objet JSON.');
  }
  const knownTop = new Set([
    'format', 'formatVersion', 'metadata', 'scoring', 'normativeTable',
    'questions', 'practiceQuestions', 'id', 'status', 'createdAt', 'updatedAt', 'importedAt',
    'originalDocument', 'rightsDeclaredAt', 'extractedText', 'label',
  ]);
  for (const key of Object.keys(src)) {
    if (!knownTop.has(key)) {
      issue(issues, 'avertissement', key, `Clé inconnue « ${key} » ignorée (schéma strict).`);
    }
  }
  if (src.format !== undefined && src.format !== QUESTIONNAIRE_FORMAT) {
    issue(issues, 'bloquant', 'format',
      `Format « ${cleanStr(src.format, 50)} » non reconnu (attendu : ${QUESTIONNAIRE_FORMAT}).`);
  }

  const metaSrc = isPlainObject(src.metadata) ? src.metadata : {};
  const metadata = {
    name: cleanStr(metaSrc.name, 200),
    author: cleanStr(metaSrc.author, 200),
    version: cleanStr(metaSrc.version, 50),
    source: cleanStr(metaSrc.source, 500),
    licence: cleanStr(metaSrc.licence, 500),
    ageMin: toNumber(metaSrc.ageMin),
    ageMax: toNumber(metaSrc.ageMax),
    durationMin: toNumber(metaSrc.durationMin),
    instructions: cleanStr(metaSrc.instructions, 4000),
    language: cleanStr(metaSrc.language, 20) || 'fr',
  };
  const requiredMeta = [
    ['name', 'Nom du questionnaire'],
    ['author', 'Auteur / organisme'],
    ['version', 'Version'],
    ['source', 'Source du document'],
    ['licence', 'Licence / droits d’utilisation'],
  ];
  const missing = [];
  for (const [key, label] of requiredMeta) {
    if (!metadata[key]) {
      missing.push(`metadata.${key}`);
      issue(issues, 'bloquant', `metadata.${key}`,
        `${label} manquant(e) : champ indispensable, à compléter avant publication locale.`);
    }
  }
  if (metadata.ageMin !== null && (metadata.ageMin < 0 || metadata.ageMin > 120)) {
    issue(issues, 'bloquant', 'metadata.ageMin', 'Âge minimum invalide (0 à 120 ans).');
    metadata.ageMin = null;
  }
  if (metadata.ageMax !== null && (metadata.ageMax < 0 || metadata.ageMax > 120)) {
    issue(issues, 'bloquant', 'metadata.ageMax', 'Âge maximum invalide (0 à 120 ans).');
    metadata.ageMax = null;
  }
  if (metadata.ageMin !== null && metadata.ageMax !== null &&
      metadata.ageMin > metadata.ageMax) {
    issue(issues, 'bloquant', 'metadata.ageMin', 'Âge minimum supérieur à l’âge maximum.');
  }
  if (metadata.ageMin === null && metadata.ageMax === null) {
    issue(issues, 'avertissement', 'metadata.ageMin',
      'Tranche d’âge du questionnaire non renseignée (recommandée, indispensable si une table normative est jointe).');
  }
  if (metadata.durationMin !== null &&
      (metadata.durationMin <= 0 || metadata.durationMin > 600)) {
    issue(issues, 'bloquant', 'metadata.durationMin', 'Durée invalide (1 à 600 minutes).');
    metadata.durationMin = null;
  }
  if (metadata.durationMin === null) {
    issue(issues, 'avertissement', 'metadata.durationMin',
      'Durée non renseignée : la passation affichera un chronomètre écoulé, sans limite.');
  }
  if (!metadata.instructions) {
    issue(issues, 'avertissement', 'metadata.instructions',
      'Consignes de passation absentes (recommandées).');
  }

  const scoringSrc = isPlainObject(src.scoring) ? src.scoring : {};
  const scoring = {
    pointsPerCorrect: toNumber(scoringSrc.pointsPerCorrect),
    pointsPerWrong: toNumber(scoringSrc.pointsPerWrong),
    pointsPerBlank: toNumber(scoringSrc.pointsPerBlank),
  };
  if (scoring.pointsPerCorrect === null) scoring.pointsPerCorrect = 1;
  if (scoring.pointsPerWrong === null) scoring.pointsPerWrong = 0;
  if (scoring.pointsPerBlank === null) scoring.pointsPerBlank = 0;
  if (scoring.pointsPerCorrect <= 0) {
    issue(issues, 'bloquant', 'scoring.pointsPerCorrect',
      'Points par bonne réponse : nombre > 0 attendu.');
  }
  if (scoring.pointsPerWrong > 0) {
    issue(issues, 'avertissement', 'scoring.pointsPerWrong',
      'Points par mauvaise réponse positifs : barème inhabituel, vérifie qu’il est voulu.');
  }

  const rawQuestions = Array.isArray(src.questions) ? src.questions : null;
  if (!rawQuestions) {
    issue(issues, 'bloquant', 'questions', '« questions » doit être un tableau.');
  }
  const questions = [];
  (rawQuestions || []).slice(0, MAX_IMPORTED_QUESTIONS).forEach((q, i) => {
    const path = `questions[${i}]`;
    if (!isPlainObject(q)) {
      issue(issues, 'bloquant', path, 'Question illisible (objet attendu), conservée vide pour correction.');
      questions.push({ prompt: '', choices: ['', ''], answer: null, explanation: '', domain: '', points: null, image: null });
      return;
    }
    const prompt = cleanStr(q.prompt, 4000);
    if (!prompt) {
      issue(issues, 'bloquant', `${path}.prompt`, `Question ${i + 1} : énoncé manquant.`);
    }
    let choices = [];
    if (Array.isArray(q.choices)) {
      choices = q.choices.slice(0, 12).map((c) =>
        cleanStr(isPlainObject(c) ? c.label : c, 1000));
    }
    if (choices.length < 2) {
      issue(issues, 'bloquant', `${path}.choices`,
        `Question ${i + 1} : au moins 2 choix sont indispensables.`);
      while (choices.length < 2) choices.push('');
    }
    choices.forEach((choice, j) => {
      if (!choice) {
        issue(issues, 'bloquant', `${path}.choices[${j}]`,
          `Question ${i + 1} : choix ${j + 1} vide.`);
      }
    });
    const seenChoices = new Set();
    choices.forEach((choice) => {
      if (choice && seenChoices.has(choice)) {
        issue(issues, 'bloquant', `${path}.choices`,
          `Question ${i + 1} : choix en double (« ${choice.slice(0, 60)} »), réponse ambiguë.`);
      }
      seenChoices.add(choice);
    });
    const answer = normalizeAnswer(q.answer, choices, `${path}.answer`, issues);
    const explanation = cleanStr(q.explanation, 4000);
    if (!explanation) {
      issue(issues, 'avertissement', `${path}.explanation`,
        `Question ${i + 1} : explication absente (recommandée pour le corrigé).`);
    }
    const domain = cleanStr(q.domain, 100);
    if (!domain) {
      issue(issues, 'avertissement', `${path}.domain`,
        `Question ${i + 1} : domaine absent (utile pour les résultats par domaine).`);
    }
    let points = toNumber(q.points);
    if (points !== null && points <= 0) {
      issue(issues, 'bloquant', `${path}.points`,
        `Question ${i + 1} : points invalides (nombre > 0 attendu, ou absent).`);
      points = null;
    }
    let image = null;
    if (q.image !== undefined && q.image !== null && q.image !== '') {
      const check = validateImageDataUrl(q.image);
      if (check.ok) image = q.image;
      else issue(issues, 'bloquant', `${path}.image`, `Question ${i + 1} : ${check.error}`);
    }
    questions.push({ prompt, choices, answer, explanation, domain, points, image });
  });
  if (rawQuestions && rawQuestions.length > MAX_IMPORTED_QUESTIONS) {
    issue(issues, 'bloquant', 'questions',
      `Trop de questions (${rawQuestions.length}) : maximum ${MAX_IMPORTED_QUESTIONS} par questionnaire importé.`);
  }
  if (!questions.length) {
    issue(issues, 'bloquant', 'questions',
      'Aucune question : ajoute au moins une question avant publication locale.');
  }

  /* Étape 55 — Familiarisation : questions d'exemple optionnelles,
     déclarées par le questionnaire (practiceQuestions), présentées
     avant la passation et JAMAIS notées ni comptées dans les scores.
     Déclarées mais invalides = bloquant (rien n'est inventé). */
  const practiceQuestions = [];
  if (src.practiceQuestions !== undefined && src.practiceQuestions !== null) {
    if (!Array.isArray(src.practiceQuestions)) {
      issue(issues, 'bloquant', 'practiceQuestions',
        '« practiceQuestions » doit être un tableau de questions d’exemple.');
    } else {
      if (src.practiceQuestions.length > 10) {
        issue(issues, 'bloquant', 'practiceQuestions',
          `Trop de questions d’exemple (${src.practiceQuestions.length}) : maximum 10.`);
      }
      src.practiceQuestions.slice(0, 10).forEach((q, i) => {
        const path = `practiceQuestions[${i}]`;
        if (!isPlainObject(q)) {
          issue(issues, 'bloquant', path, 'Question d’exemple illisible (objet attendu).');
          return;
        }
        const prompt = cleanStr(q.prompt, 4000);
        if (!prompt) {
          issue(issues, 'bloquant', `${path}.prompt`,
            `Question d’exemple ${i + 1} : énoncé manquant.`);
        }
        let choices = [];
        if (Array.isArray(q.choices)) {
          choices = q.choices.slice(0, 12).map((c) =>
            cleanStr(isPlainObject(c) ? c.label : c, 1000));
        }
        if (choices.length < 2 || choices.some((c) => !c)) {
          issue(issues, 'bloquant', `${path}.choices`,
            `Question d’exemple ${i + 1} : au moins 2 choix non vides sont indispensables.`);
          while (choices.length < 2) choices.push('');
        }
        const answer = normalizeAnswer(q.answer, choices, `${path}.answer`, issues);
        let image = null;
        if (q.image !== undefined && q.image !== null && q.image !== '') {
          const check = validateImageDataUrl(q.image);
          if (check.ok) image = q.image;
          else issue(issues, 'bloquant', `${path}.image`, `Question d’exemple ${i + 1} : ${check.error}`);
        }
        practiceQuestions.push({
          prompt, choices, answer,
          explanation: cleanStr(q.explanation, 4000),
          domain: cleanStr(q.domain, 100),
          points: null, image,
        });
      });
    }
  }

  let normativeTable = null;
  if (src.normativeTable !== undefined && src.normativeTable !== null) {
    normativeTable = cleanPlain(src.normativeTable);
    const check = validateImportedNormTable(normativeTable, {
      expectedVersion: metadata.version || undefined,
    });
    for (const error of check.errors) {
      issue(issues, 'bloquant', 'normativeTable', error);
    }
    for (const warning of check.warnings) {
      issue(issues, 'avertissement', 'normativeTable', warning);
    }
  }

  const questionnaire = {
    format: QUESTIONNAIRE_FORMAT,
    formatVersion: 1,
    label: IMPORTED_LABEL,
    id: typeof src.id === 'string' && /^importe-[A-Za-z0-9_-]{4,80}$/.test(src.id)
      ? src.id : newImportedId(),
    status: src.status === 'valide' ? 'valide' : 'brouillon',
    metadata,
    scoring,
    normativeTable,
    questions,
    practiceQuestions,
    originalDocument: isPlainObject(src.originalDocument) ? {
      fileName: cleanStr(src.originalDocument.fileName, 300),
      size: toNumber(src.originalDocument.size),
      type: cleanStr(src.originalDocument.type, 100),
      importedAt: cleanStr(src.originalDocument.importedAt, 40),
      storedContent: src.originalDocument.storedContent === true,
      contentText: typeof src.originalDocument.contentText === 'string'
        ? src.originalDocument.contentText.slice(0, MAX_STORED_ORIGINAL_CHARS) : null,
    } : null,
    rightsDeclaredAt: cleanStr(src.rightsDeclaredAt, 40) || null,
    extractedText: typeof src.extractedText === 'string'
      ? src.extractedText.slice(0, MAX_STORED_ORIGINAL_CHARS) : null,
    createdAt: cleanStr(src.createdAt, 40) || null,
    updatedAt: cleanStr(src.updatedAt, 40) || null,
  };
  const ok = !issues.some((i) => i.severity === 'bloquant');
  if (!ok) questionnaire.status = 'brouillon';
  return { ok, questionnaire, issues, missing };
}

/** Publication locale possible ? (aucun champ indispensable manquant) */
export function canPublish(questionnaire) {
  const { ok, issues } = validateQuestionnaire(questionnaire);
  return { ok, issues };
}

/* ------------------------------------------------------------------ */
/* Analyse JSON                                                        */
/* ------------------------------------------------------------------ */

export function parseQuestionnaireJSON(text) {
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, questionnaire: null, issues: [{ severity: 'bloquant', path: '', message: 'Fichier JSON vide.' }] };
  }
  if (text.length > MAX_IMPORT_FILE_BYTES) {
    return { ok: false, questionnaire: null, issues: [{ severity: 'bloquant', path: '', message: `Fichier trop volumineux (maximum ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} Mo).` }] };
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    return {
      ok: false, questionnaire: null,
      issues: [{ severity: 'bloquant', path: '', message: `JSON illisible : ${err && err.message ? err.message : 'erreur de syntaxe'}. Corrige le fichier puis réessaie.` }],
    };
  }
  const result = validateQuestionnaire(raw);
  return { ok: true, ...result };
}

/* ------------------------------------------------------------------ */
/* Analyse CSV                                                         */
/* ------------------------------------------------------------------ */

function normalizeHeader(name) {
  return String(name || '').trim().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** Découpe un CSV (guillemets RFC 4180) en lignes de cellules. */
export function parseCSVText(text, delimiter) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  const src = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i += 1; }
        else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell); cell = '';
    } else if (ch === '\n') {
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

const CSV_META_KEYS = {
  nom: 'name', name: 'name', auteur: 'author', author: 'author',
  organisme: 'author', version: 'version', source: 'source',
  licence: 'licence', license: 'licence', droits: 'licence',
  duree_min: 'durationMin', duree: 'durationMin',
  age_min: 'ageMin', age_max: 'ageMax',
  consignes: 'instructions', instructions: 'instructions',
  langue: 'language', language: 'language',
};

/**
 * CSV attendu : lignes de métadonnées optionnelles « # cle=valeur »
 * avant l'en-tête, puis colonnes enonce;choix1;choix2;…;reponse;
 * explication;domaine;points. Délimiteur ; ou , détecté sur l'en-tête.
 * « reponse » = numéro du choix à partir de 1, ou texte exact du choix.
 * Pas de table normative en CSV (JSON uniquement) : score brut/pondéré
 * seulement, aucun QI — c'est dit dans l'interface.
 */
export function parseQuestionnaireCSV(text) {
  const issues = [];
  if (typeof text !== 'string' || !text.trim()) {
    return { ok: false, questionnaire: null, issues: [{ severity: 'bloquant', path: '', message: 'Fichier CSV vide.' }] };
  }
  if (text.length > MAX_IMPORT_FILE_BYTES) {
    return { ok: false, questionnaire: null, issues: [{ severity: 'bloquant', path: '', message: `Fichier trop volumineux (maximum ${Math.round(MAX_IMPORT_FILE_BYTES / (1024 * 1024))} Mo).` }] };
  }
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const metadata = {};
  const scoring = {};
  let headerIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const eq = line.indexOf('=');
      if (eq > 1) {
        const key = normalizeHeader(line.slice(1, eq));
        const value = line.slice(eq + 1).trim();
        if (CSV_META_KEYS[key]) metadata[CSV_META_KEYS[key]] = value;
        else if (key === 'points_bonne') scoring.pointsPerCorrect = value;
        else if (key === 'points_fausse') scoring.pointsPerWrong = value;
        else if (key === 'points_blanc') scoring.pointsPerBlank = value;
        else {
          issue(issues, 'avertissement', `ligne ${i + 1}`,
            `Métadonnée « ${key} » inconnue, ignorée.`);
        }
      }
      continue;
    }
    headerIndex = i;
    break;
  }
  if (headerIndex < 0) {
    return { ok: false, questionnaire: null, issues: [{ severity: 'bloquant', path: '', message: 'CSV sans ligne d’en-tête (enonce;choix1;choix2;reponse;…) : import impossible.' }] };
  }
  const headerLine = lines[headerIndex];
  const delimiter = (headerLine.split(';').length >= headerLine.split(',').length)
    ? ';' : ',';
  const bodyText = lines.slice(headerIndex).join('\n');
  const rows = parseCSVText(bodyText, delimiter);
  const headers = (rows[0] || []).map(normalizeHeader);
  const col = (names) => headers.findIndex((h) => names.includes(h));
  const promptCol = col(['enonce', 'question', 'prompt']);
  const answerCol = col(['reponse', 'bonne_reponse', 'answer', 'correct']);
  const explanationCol = col(['explication', 'explanation', 'correction']);
  const domainCol = col(['domaine', 'domain', 'categorie']);
  const pointsCol = col(['points', 'point', 'bareme']);
  const choiceCols = headers
    .map((h, i) => (/^choix_?\d+$/.test(h) || /^choice_?\d+$/.test(h) ? i : -1))
    .filter((i) => i >= 0);
  if (promptCol < 0 || answerCol < 0 || choiceCols.length < 2) {
    return {
      ok: false, questionnaire: null,
      issues: [{
        severity: 'bloquant', path: `ligne ${headerIndex + 1}`,
        message: 'En-tête CSV incomplet : colonnes enonce, choix1, choix2 (au minimum) et reponse sont indispensables.',
      }],
    };
  }
  const questions = [];
  rows.slice(1).forEach((cells, r) => {
    const lineNo = headerIndex + r + 2;
    if (!cells.some((c) => String(c).trim() !== '')) return;
    const prompt = cleanStr(cells[promptCol], 4000);
    const choices = choiceCols.map((i) => cleanStr(cells[i], 1000))
      .filter((c, idx, arr) => c !== '' || idx < 2 || arr.slice(idx).some((x) => x !== ''));
    while (choices.length > 2 && choices[choices.length - 1] === '') choices.pop();
    if (!prompt) {
      issue(issues, 'bloquant', `ligne ${lineNo}`, `Ligne ${lineNo} : énoncé manquant.`);
    }
    if (choices.filter(Boolean).length < 2) {
      issue(issues, 'bloquant', `ligne ${lineNo}`, `Ligne ${lineNo} : au moins 2 choix non vides sont indispensables.`);
    }
    const rawAnswer = cleanStr(cells[answerCol], 1000);
    let answer = null;
    if (!rawAnswer) {
      issue(issues, 'bloquant', `ligne ${lineNo}`,
        `Ligne ${lineNo} : réponse manquante (numéro du choix à partir de 1, ou texte exact). Elle ne sera pas inventée.`);
    } else if (/^\d+$/.test(rawAnswer)) {
      const num = Number(rawAnswer);
      if (num >= 1 && num <= choices.length) answer = num - 1;
      else {
        issue(issues, 'bloquant', `ligne ${lineNo}`,
          `Ligne ${lineNo} : réponse ${num} hors des choix (1 à ${choices.length}).`);
      }
    } else {
      const exact = choices.indexOf(rawAnswer);
      if (exact >= 0) answer = exact;
      else {
        issue(issues, 'bloquant', `ligne ${lineNo}`,
          `Ligne ${lineNo} : réponse « ${rawAnswer.slice(0, 60)} » introuvable parmi les choix.`);
      }
    }
    questions.push({
      prompt,
      choices: choices.length >= 2 ? choices : [...choices, '', ''].slice(0, 2),
      answer,
      explanation: explanationCol >= 0 ? cleanStr(cells[explanationCol], 4000) : '',
      domain: domainCol >= 0 ? cleanStr(cells[domainCol], 100) : '',
      points: pointsCol >= 0 ? toNumber(cells[pointsCol]) : null,
      image: null,
    });
  });
  const validated = validateQuestionnaire({
    format: QUESTIONNAIRE_FORMAT, metadata, scoring, questions,
    normativeTable: null,
  });
  // Les erreurs ligne par ligne priment ; on fusionne sans doublons
  // évidents (même message).
  const seen = new Set(issues.map((i) => i.message));
  const merged = [...issues];
  for (const item of validated.issues) {
    if (!seen.has(item.message)) merged.push(item);
  }
  return { ok: true, questionnaire: validated.questionnaire, issues: merged, missing: validated.missing };
}

/* ------------------------------------------------------------------ */
/* Texte extrait (PDF/DOCX) → brouillon de questions                   */
/* ------------------------------------------------------------------ */

/**
 * Découpage prudent d'un texte extrait : questions numérotées
 * (« 1. … »), choix « A) … », « Réponse : B », « Explication : … »,
 * « Domaine : … ». Ce qui n'est pas reconnu n'est pas inventé :
 * l'utilisateur corrige dans l'éditeur de validation.
 */
export function parseExtractedText(text) {
  const warnings = [];
  const questions = [];
  let current = null;
  const push = () => { if (current) questions.push(current); };
  for (const rawLine of String(text || '').split(/\r\n|\r|\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const qMatch = /^(?:question\s*)?(\d{1,3})\s*[.)]\s+(.+)$/i.exec(line);
    const choiceMatch = /^([A-Ha-h])\s*[.)]\s+(.+)$/.exec(line);
    const answerMatch = /^(?:bonne\s+)?(?:réponse|reponse|correction)\s*[:=]\s*(.+)$/i.exec(line);
    const explMatch = /^explication\s*[:=]\s*(.+)$/i.exec(line);
    const domainMatch = /^domaine\s*[:=]\s*(.+)$/i.exec(line);
    if (qMatch && (!current || current.choices.length || current.answer !== null ||
        questions.length || current.prompt)) {
      push();
      current = {
        prompt: qMatch[2].trim(), choices: [], answer: null,
        explanation: '', domain: '', points: null, image: null,
      };
    } else if (choiceMatch && current) {
      current.choices.push(choiceMatch[2].trim());
    } else if (answerMatch && current) {
      const value = answerMatch[1].trim();
      if (/^[A-Ha-h]$/.test(value)) {
        current.answer = value.toUpperCase().charCodeAt(0) - 65;
      } else if (/^\d+$/.test(value)) {
        current.answer = Number(value) - 1;
      } else {
        const exact = current.choices.indexOf(value);
        current.answer = exact >= 0 ? exact : null;
        if (exact < 0) {
          warnings.push(`Réponse « ${value.slice(0, 60)} » non retrouvée parmi les choix : à indiquer manuellement.`);
        }
      }
    } else if (explMatch && current) {
      current.explanation = explMatch[1].trim();
    } else if (domainMatch && current) {
      current.domain = domainMatch[1].trim();
    } else if (current) {
      if (current.choices.length) {
        current.choices[current.choices.length - 1] += ` ${line}`;
      } else {
        current.prompt += ` ${line}`;
      }
    }
  }
  push();
  for (const q of questions) {
    while (q.choices.length < 2) q.choices.push('');
    if (q.answer !== null && (q.answer < 0 || q.answer >= q.choices.length)) {
      warnings.push('Une réponse extraite pointait hors des choix : à corriger manuellement.');
      q.answer = null;
    }
  }
  if (!questions.length) {
    warnings.push('Aucune question numérotée reconnue dans le texte extrait : saisie manuelle guidée nécessaire (le texte extrait est conservé pour copier-coller).');
  }
  return { questions, warnings };
}

/* ------------------------------------------------------------------ */
/* Extraction DOCX (zip + XML) et PDF (chaînes texte), best-effort     */
/* ------------------------------------------------------------------ */

async function inflate(bytes, format) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream non disponible dans ce navigateur');
  }
  const stream = new Blob([bytes]).stream()
    .pipeThrough(new DecompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function decodeXmlEntities(text) {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

/**
 * DOCX = archive zip contenant word/document.xml. Lecture du
 * répertoire central, décompression deflate-raw si nécessaire, puis
 * texte des paragraphes. Images et mise en forme non extraites.
 */
export async function extractDocxText(arrayBuffer) {
  try {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    let eocd = -1;
    for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 65557; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) {
      return { ok: false, text: '', warnings: [], error: 'Fichier DOCX illisible : archive zip non reconnue.' };
    }
    const count = view.getUint16(eocd + 10, true);
    let offset = view.getUint32(eocd + 16, true);
    let entry = null;
    for (let i = 0; i < count; i += 1) {
      if (view.getUint32(offset, true) !== 0x02014b50) break;
      const method = view.getUint16(offset + 10, true);
      const compressedSize = view.getUint32(offset + 20, true);
      const nameLen = view.getUint16(offset + 28, true);
      const extraLen = view.getUint16(offset + 30, true);
      const commentLen = view.getUint16(offset + 32, true);
      const localOffset = view.getUint32(offset + 42, true);
      const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLen));
      if (name === 'word/document.xml') {
        entry = { method, compressedSize, localOffset };
        break;
      }
      offset += 46 + nameLen + extraLen + commentLen;
    }
    if (!entry) {
      return { ok: false, text: '', warnings: [], error: 'Fichier DOCX sans word/document.xml : texte non extractible.' };
    }
    const localNameLen = view.getUint16(entry.localOffset + 26, true);
    const localExtraLen = view.getUint16(entry.localOffset + 28, true);
    const dataStart = entry.localOffset + 30 + localNameLen + localExtraLen;
    const compressed = bytes.slice(dataStart, dataStart + entry.compressedSize);
    let xmlBytes;
    if (entry.method === 0) xmlBytes = compressed;
    else if (entry.method === 8) xmlBytes = await inflate(compressed, 'deflate-raw');
    else {
      return { ok: false, text: '', warnings: [], error: `Compression DOCX non gérée (méthode ${entry.method}) : saisie manuelle guidée.` };
    }
    const xml = new TextDecoder('utf-8').decode(xmlBytes);
    const text = decodeXmlEntities(
      xml.replace(/<\/w:p>/g, '\n')
        .replace(/<w:tab[^>]*\/>/g, ' ')
        .replace(/<w:br[^>]*\/>/g, '\n')
        .replace(/<[^>]+>/g, ''))
      .split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
    return {
      ok: text.length > 0,
      text,
      warnings: text.length
        ? ['Extraction DOCX best-effort : texte des paragraphes uniquement (images, tableaux complexes et mise en forme non repris). Relis et corrige chaque question.']
        : [],
      error: text.length ? null : 'Aucun texte extractible de ce DOCX : saisie manuelle guidée.',
    };
  } catch (err) {
    return {
      ok: false, text: '', warnings: [],
      error: `Extraction DOCX impossible (${err && err.message ? err.message : 'erreur'}) : saisie manuelle guidée.`,
    };
  }
}

function pdfUnescape(text) {
  return text.replace(/\\(\\|\(|\)|n|r|t|b|f|[0-7]{1,3})/g, (_, esc) => {
    if (esc === 'n') return '\n';
    if (esc === 'r') return '\r';
    if (esc === 't') return '\t';
    if (esc === 'b') return '\b';
    if (esc === 'f') return '\f';
    if (/^[0-7]+$/.test(esc)) return String.fromCharCode(parseInt(esc, 8));
    return esc;
  });
}

function pdfHexToText(hex) {
  const clean = hex.replace(/\s/g, '');
  const bytes = [];
  for (let i = 0; i + 1 < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return out;
  }
  return bytes.map((b) => String.fromCharCode(b)).join('');
}

function pdfStreamText(content) {
  const parts = [];
  const tokenRe = /\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|\[(?:[^\]]|\](?!\s*TJ))*\]\s*TJ|<([0-9a-fA-F\s]+)>\s*Tj|\bT\*|\bTd\b|\bTD\b/g;
  let match;
  while ((match = tokenRe.exec(content)) !== null) {
    const token = match[0];
    if (token === 'T*' || token === 'Td' || token === 'TD') {
      parts.push('\n');
    } else if (match[1] !== undefined) {
      parts.push(pdfHexToText(match[1]));
    } else if (token.startsWith('[')) {
      const strings = token.match(/\((?:\\.|[^\\()])*\)/g) || [];
      parts.push(strings.map((s) => pdfUnescape(s.slice(1, -1))).join(''));
    } else if (token.startsWith('(')) {
      const end = token.lastIndexOf(')');
      parts.push(pdfUnescape(token.slice(1, end)));
      if (token.endsWith("'") || token.endsWith('"')) parts.push('\n');
    }
  }
  return parts.join(' ');
}

/**
 * PDF : extraction simple des chaînes texte des flux de contenu
 * (Tj/TJ), décompression Flate (zlib puis raw) si possible. Limites
 * honnêtes : PDF scanné = aucun texte (pas d'OCR), encodages de
 * polices exotiques = texte partiel ou illisible, ordre de lecture
 * approximatif. La saisie manuelle guidée reste la voie fiable.
 */
export async function extractPdfText(arrayBuffer) {
  try {
    const bytes = new Uint8Array(arrayBuffer);
    const latin = new TextDecoder('iso-8859-1').decode(bytes);
    if (!latin.startsWith('%PDF')) {
      return { ok: false, text: '', warnings: [], error: 'Fichier PDF non reconnu (en-tête %PDF absent).' };
    }
    const chunks = [];
    const streamRe = /stream\r?\n/g;
    let match;
    while ((match = streamRe.exec(latin)) !== null) {
      const start = match.index + match[0].length;
      const end = latin.indexOf('endstream', start);
      if (end < 0) break;
      let rawEnd = end;
      while (rawEnd > start && (bytes[rawEnd - 1] === 10 || bytes[rawEnd - 1] === 13)) {
        rawEnd -= 1;
      }
      const raw = bytes.slice(start, rawEnd);
      let content = null;
      for (const format of ['deflate', 'deflate-raw']) {
        try {
          const inflated = await inflate(raw, format);
          content = new TextDecoder('iso-8859-1').decode(inflated);
          break;
        } catch { /* essayer le format suivant, puis le brut */ }
      }
      if (content === null) {
        content = new TextDecoder('iso-8859-1').decode(raw);
      }
      const text = pdfStreamText(content);
      if (text.trim()) chunks.push(text);
      streamRe.lastIndex = end + 'endstream'.length;
    }
    const text = chunks.join('\n')
      .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    if (!text) {
      return {
        ok: false, text: '', warnings: [],
        error: 'Aucun texte extractible de ce PDF (PDF scanné en image, ou encodage non géré). NOETIQ ne fait pas d’OCR : utilise la saisie manuelle guidée.',
      };
    }
    return {
      ok: true,
      text,
      warnings: ['Extraction PDF best-effort : ordre et accents peuvent être approximatifs, images non reprises, aucun OCR. Relis et corrige chaque question avant validation.'],
      error: null,
    };
  } catch (err) {
    return {
      ok: false, text: '', warnings: [],
      error: `Extraction PDF impossible (${err && err.message ? err.message : 'erreur'}) : saisie manuelle guidée.`,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Stockage local (clé dédiée, quota géré, jamais synchronisé)         */
/* ------------------------------------------------------------------ */

function cleanResult(raw) {
  if (!isPlainObject(raw)) return null;
  const id = cleanStr(raw.id, 100);
  const questionnaireId = cleanStr(raw.questionnaireId, 100);
  if (!id || !questionnaireId) return null;
  return {
    id,
    questionnaireId,
    date: cleanStr(raw.date, 40),
    ageYears: toNumber(raw.ageYears),
    scores: isPlainObject(raw.scores) ? cleanPlain(raw.scores) : null,
    conversion: isPlainObject(raw.conversion) ? cleanPlain(raw.conversion) : null,
  };
}

function cleanSessionImport(raw) {
  if (!isPlainObject(raw) || !cleanStr(raw.questionnaireId, 100)) return null;
  return {
    questionnaireId: cleanStr(raw.questionnaireId, 100),
    index: Math.max(0, Math.floor(toNumber(raw.index) || 0)),
    answers: Array.isArray(raw.answers)
      ? raw.answers.slice(0, MAX_IMPORTED_QUESTIONS)
        .map((a) => (Number.isInteger(a) && a >= 0 ? a : null))
      : [],
    ageYears: toNumber(raw.ageYears),
    startedAt: cleanStr(raw.startedAt, 40),
    elapsedSec: Math.max(0, toNumber(raw.elapsedSec) || 0),
  };
}

export function cleanImportedStore(raw) {
  const src = isPlainObject(raw) ? raw : {};
  const questionnaires = (Array.isArray(src.questionnaires) ? src.questionnaires : [])
    .slice(0, MAX_IMPORTED_QUESTIONNAIRES)
    .map((q) => validateQuestionnaire(q).questionnaire);
  const ids = new Set(questionnaires.map((q) => q.id));
  return {
    questionnaires,
    results: (Array.isArray(src.results) ? src.results : [])
      .map(cleanResult).filter((r) => r && ids.has(r.questionnaireId)).slice(0, 200),
    session: (() => {
      const session = cleanSessionImport(src.session);
      return session && ids.has(session.questionnaireId) ? session : null;
    })(),
  };
}

export function loadImportedStore() {
  return cleanImportedStore(load(IMPORT_STORAGE_KEY, null));
}

/**
 * Écrit le magasin local. Quota plein : nouvel essai sans le contenu
 * original stocké (référence seule conservée), puis message honnête.
 * Renvoie { ok, error, strippedOriginal }.
 */
export function saveImportedStore(store) {
  const clean = cleanImportedStore(store);
  if (save(IMPORT_STORAGE_KEY, clean)) {
    return { ok: true, error: null, strippedOriginal: false };
  }
  const stripped = {
    ...clean,
    questionnaires: clean.questionnaires.map((q) => ({
      ...q,
      extractedText: null,
      originalDocument: q.originalDocument
        ? { ...q.originalDocument, storedContent: false, contentText: null }
        : null,
    })),
  };
  if (save(IMPORT_STORAGE_KEY, stripped)) {
    return {
      ok: true, strippedOriginal: true,
      error: 'Stockage presque plein : le contenu original des documents n’est plus conservé (référence seule : nom, taille, date). Les questionnaires et résultats sont intacts.',
    };
  }
  const err = lastStorageError();
  return {
    ok: false, strippedOriginal: false,
    error: `Enregistrement impossible sur cet appareil (stockage plein ou bloqué${err ? ` : ${err.name}` : ''}). Supprime un questionnaire importé ou une image, puis réessaie. Rien n’a été synchronisé ni envoyé.`,
  };
}

export function upsertImportedQuestionnaire(questionnaire) {
  const store = loadImportedStore();
  const { questionnaire: clean, issues } = validateQuestionnaire(questionnaire);
  const now = new Date().toISOString();
  const idx = store.questionnaires.findIndex((q) => q.id === clean.id);
  if (idx >= 0) {
    clean.createdAt = store.questionnaires[idx].createdAt || now;
    // Toute modification d'un questionnaire validé le repasse en
    // brouillon : la validation portait sur l'ancien contenu.
    if (JSON.stringify({ ...clean, status: 'x', updatedAt: null, createdAt: null }) !==
        JSON.stringify({ ...store.questionnaires[idx], status: 'x', updatedAt: null, createdAt: null })) {
      clean.status = 'brouillon';
    }
    store.questionnaires[idx] = clean;
  } else {
    if (store.questionnaires.length >= MAX_IMPORTED_QUESTIONNAIRES) {
      return {
        ok: false, questionnaire: null, issues,
        error: `Limite atteinte : ${MAX_IMPORTED_QUESTIONNAIRES} questionnaires importés maximum sur cet appareil. Supprime-en un avant d’en ajouter.`,
      };
    }
    clean.createdAt = clean.createdAt || now;
    store.questionnaires.push(clean);
  }
  clean.updatedAt = now;
  const saved = saveImportedStore(store);
  return { ok: saved.ok, questionnaire: clean, issues, error: saved.error, strippedOriginal: saved.strippedOriginal };
}

export function deleteImportedQuestionnaire(id) {
  const store = loadImportedStore();
  store.questionnaires = store.questionnaires.filter((q) => q.id !== id);
  store.results = store.results.filter((r) => r.questionnaireId !== id);
  if (store.session && store.session.questionnaireId === id) store.session = null;
  return saveImportedStore(store);
}

/** Brouillon → validé (publication locale) si aucun manque bloquant. */
export function setImportedStatus(id, status) {
  const store = loadImportedStore();
  const questionnaire = store.questionnaires.find((q) => q.id === id);
  if (!questionnaire) return { ok: false, error: 'Questionnaire introuvable.', issues: [] };
  if (status === 'valide') {
    const check = canPublish(questionnaire);
    if (!check.ok) {
      return {
        ok: false, issues: check.issues,
        error: 'Publication locale bloquée : des champs indispensables manquent ou sont invalides (voir la liste). Rien n’a été inventé à leur place.',
      };
    }
  }
  questionnaire.status = status === 'valide' ? 'valide' : 'brouillon';
  questionnaire.updatedAt = new Date().toISOString();
  const saved = saveImportedStore(store);
  return { ok: saved.ok, error: saved.error, issues: [], questionnaire };
}

export function saveImportedSession(session) {
  const store = loadImportedStore();
  store.session = session ? cleanSessionImport(session) : null;
  return saveImportedStore(store);
}

export function recordImportedResult(result) {
  const store = loadImportedStore();
  const clean = cleanResult(result);
  if (!clean) return { ok: false, error: 'Résultat illisible, non enregistré.' };
  store.results.unshift(clean);
  store.results = store.results.slice(0, 200);
  store.session = null;
  return saveImportedStore(store);
}
