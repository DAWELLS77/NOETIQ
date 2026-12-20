// Étape 33 — Formes parallèles A / B / C / D des évaluations NOETIQ.
//
// Objectif : permettre de repasser une même évaluation (courte, standard
// ou approfondie) avec des exercices différents, pour limiter l'effet de
// mémorisation des items précis entre deux passations.
//
// ⚠️ NON-ÉQUIVALENCE (règle centrale de ce module) : les quatre formes
// sont construites sur le même plan (mêmes domaines, même profil de
// niveaux, mêmes points, durées estimées comparables), mais elles n'ont
// PAS été démontrées équivalentes par une étude empirique (pas
// d'échantillon d'étalonnage, pas d'analyse d'items sur population, pas
// de fidélité test-retest mesurée). Un écart de score entre deux formes
// peut donc refléter une différence de difficulté réelle entre formes,
// un effet d'apprentissage, la fatigue, l'état du jour… jamais une
// conclusion causale, et jamais un « QI » (l'indice NOETIQ reste un
// indice expérimental 0-100, voir scoring.js / psychometrics.js).
//
// Construction déterministe : l'allocation des définitions aux formes
// est une fonction pure de (évaluation, mode) — répartition jointe des
// quatre formes, sans remise quand la banque le permet — et
// l'instanciation des générateurs paramétrés (mémoire, vitesse,
// banque étendue, matrices) est ensemencée par (forme, évaluation,
// mode). Même entrée ⇒ mêmes identifiants, même ordre, mêmes instances,
// à l'identique, en Node comme dans le navigateur.
//
// Périmètre assumé :
// - Évaluations courte / standard / approfondie uniquement (6 domaines).
//   Le parcours Express est exclu : plan asymétrique (mémoire 4,
//   vitesse 6, raisonnement 2, numérique 2), pas de couverture des
//   6 domaines, et en mode enfant le raisonnement tombe à 1 exercice,
//   impossible à répartir à l'identique entre logique et spatial.
// - Mode de difficulté « standard » uniquement. L'adaptatif échange des
//   questions en cours de passation (la forme ne serait plus fixe) et
//   l'expert restreint les niveaux (le profil de la forme changerait) :
//   ces modes restent en tirage libre, sans forme enregistrée.
// - Banque officielle uniquement : les questions personnalisées de
//   l'éditeur (étape 26) ne rejoignent jamais une forme, sinon deux
//   appareils n'auraient pas la même forme A.
// - Les exercices d'entraînement non notés en tête d'évaluation sont
//   IDENTIQUES dans les quatre formes (même familiarisation) et exclus
//   des pools notés de toutes les formes : les avoir vus en
//   entraînement ne contamine aucun exercice noté d'une autre forme.
// - L'entraînement (étape 19) reste strictement séparé : ce module ne
//   lit ni n'écrit l'historique d'entraînement, et les analyses ci-
//   dessous ignorent les entrées d'entraînement.
//
// Module pur : aucun accès DOM, aucun accès storage. Imports limités à
// config.js et questions.js (aucun cycle : ni l'un ni l'autre
// n'importent ce fichier).

import { LEVELS, evaluationById, modeConfig } from './config.js';
import { banks, instantiate, questionMetadata, ITEM_BANK_VERSION } from './questions.js';

/* ------------------------------------------------------------------ */
/* Constantes publiques                                                */
/* ------------------------------------------------------------------ */

export const PARALLEL_FORMS_VERSION = 'formes-paralleles-v1';
export const FORM_IDS = ['A', 'B', 'C', 'D'];
export const PARALLEL_EVALUATION_IDS = ['eval-courte', 'eval-standard', 'eval-approfondie'];

export const NON_EQUIVALENCE_WARNING =
  'Formes non démontrées équivalentes : les formes A, B, C et D suivent le même plan ' +
  '(domaines, niveaux, points), mais aucune étude empirique n’a établi qu’elles ont la ' +
  'même difficulté réelle. Un écart entre deux formes ne prouve ni un progrès ni une ' +
  'baisse de niveau, et l’indice NOETIQ n’est pas un QI.';

export const PARALLEL_FORMS_DISCLAIMER = NON_EQUIVALENCE_WARNING;

export const TEST_RETEST_DISCLAIMER =
  'Analyse descriptive uniquement : les écarts test-retest mélangent familiarisation, ' +
  'apprentissage, fatigue, ordre de passation, état du jour et difficulté réelle des ' +
  'formes (non démontrées équivalentes). Aucune conclusion causale, aucun coefficient ' +
  'de fidélité validé, aucun QI.';

export const UNKNOWN_FORM_LABEL = 'forme non enregistrée / tirage libre';

export const EXPRESS_EXCLUSION_REASON =
  'Parcours Express exclu des formes parallèles : plan asymétrique (mémoire 4, vitesse 6, ' +
  'raisonnement 2, numérique 2), couverture partielle des domaines, et raisonnement réduit ' +
  'à 1 exercice en mode enfant (répartition logique/spatial impossible à l’identique). ' +
  'Les formes A-D ne concernent que les évaluations courte, standard et approfondie.';

export function formVersion(formId) {
  return `forme-${normalizeFormId(formId)}-v1`;
}

export function listParallelForms() {
  return FORM_IDS.map((formId) => ({
    formId,
    label: `Forme ${formId}`,
    formVersion: formVersion(formId),
    description:
      `Même plan que les autres formes, exercices différents (définitions disjointes ` +
      `quand la banque le permet, générateurs ensemencés différemment). ${NON_EQUIVALENCE_WARNING}`,
  }));
}

export function supportedEvaluations() {
  return PARALLEL_EVALUATION_IDS
    .map((id) => evaluationById(id))
    .filter(Boolean)
    .map((ev) => ({ id: ev.id, name: ev.name, estimatedMin: ev.estimatedMin, practice: ev.practice }));
}

/* ------------------------------------------------------------------ */
/* Plan (blueprint) : profil de niveaux par section                    */
/* ------------------------------------------------------------------ */

// Profil de niveaux IDENTIQUE pour chaque domaine et chaque forme :
// c'est ce qui rend points, difficulté nominale et durée comparables
// par construction. Les comptes suivent config.js (questionScale
// enfant 0,7 : courte 1/domaine, standard 3, approfondie 5).
const LEVEL_PROFILES = {
  adult: {
    'eval-courte': ['Facile', 'Intermédiaire'],
    'eval-standard': ['Facile', 'Intermédiaire', 'Difficile', 'Expert'],
    'eval-approfondie': ['Facile', 'Facile', 'Intermédiaire', 'Intermédiaire', 'Difficile', 'Difficile', 'Expert'],
  },
  child: {
    'eval-courte': ['Facile'],
    'eval-standard': ['Facile', 'Facile', 'Intermédiaire'],
    'eval-approfondie': ['Facile', 'Facile', 'Intermédiaire', 'Intermédiaire', 'Intermédiaire'],
  },
};

const DOMAIN_FAMILY = {
  logic: 'reasoning', spatial: 'reasoning', verbal: 'verbal',
  numeric: 'numeric', memory: 'memory', speed: 'speed',
};
const DOMAIN_NAMES = {
  logic: 'Raisonnement logique', spatial: 'Intelligence spatiale',
  verbal: 'Compréhension verbale', numeric: 'Raisonnement numérique',
  memory: 'Mémoire de travail', speed: 'Vitesse de traitement',
};

function domainOfDef(q) {
  if (q.domain) return q.domain;
  return { reasoning: 'logic', numeric: 'numeric', verbal: 'verbal', memory: 'memory', speed: 'speed' }[q.family] || 'logic';
}

// Une définition « générée » produit une instance différente selon la
// seed (séquence mémoire, symboles de vitesse, paramètres étendus,
// matrice) : réutiliser la même définition dans deux formes avec des
// seeds différentes ne présente pas le même exercice. Une définition
// « fixe » présente toujours le même énoncé : elle ne doit jamais se
// répéter d'une forme à l'autre (garanti par l'allocation, voir plus bas).
export function isGeneratedDefinition(q) {
  return Boolean(q) && (['memory', 'speed', 'extended', 'matrix-gen'].includes(q.type) || Boolean(q.generator));
}

export function normalizeFormId(value) {
  const raw = String(value ?? '').trim().toUpperCase().replace(/^FORME[- ]?/, '');
  return FORM_IDS.includes(raw) ? raw : null;
}

function resolveEvaluation(evaluationOrId) {
  const id = typeof evaluationOrId === 'string' ? evaluationOrId : evaluationOrId && evaluationOrId.id;
  const evaluation = evaluationById(id);
  if (!evaluation || !PARALLEL_EVALUATION_IDS.includes(evaluation.id)) {
    throw new RangeError(
      `Évaluation non prise en charge par les formes parallèles : « ${id} ». ` +
      `Évaluations admises : ${PARALLEL_EVALUATION_IDS.join(', ')}. ${EXPRESS_EXCLUSION_REASON}`);
  }
  return evaluation;
}

function resolveMode(mode) {
  return mode === 'child' ? 'child' : 'adult';
}

export function blueprintFor(evaluationOrId, mode = 'adult') {
  const evaluation = resolveEvaluation(evaluationOrId);
  const resolvedMode = resolveMode(mode);
  const profile = LEVEL_PROFILES[resolvedMode][evaluation.id];
  const scale = modeConfig(resolvedMode).questionScale;
  const sections = evaluation.sections.map((section) => {
    const count = Math.max(1, Math.round(section.count * scale));
    if (!profile || profile.length !== count) {
      throw new Error(
        `Plan de forme incohérent pour ${evaluation.id}/${resolvedMode} : ` +
        `${count} exercice(s)/domaine attendus, profil de ${profile ? profile.length : 0} niveau(x). ` +
        'Mettre à jour LEVEL_PROFILES et incrémenter la version des formes.');
    }
    return {
      domain: section.domain,
      domainName: DOMAIN_NAMES[section.domain] || section.domain,
      family: section.family,
      count,
      levels: [...profile],
    };
  });
  const levelPoints = { Facile: 1, 'Intermédiaire': 2, Difficile: 3, Expert: 4 };
  return {
    blueprintId: `${evaluation.id}/${resolvedMode}/standard/${PARALLEL_FORMS_VERSION}`,
    evaluationId: evaluation.id,
    evaluationName: evaluation.name,
    mode: resolvedMode,
    difficultyMode: 'standard',
    practiceCount: evaluation.practice || 0,
    sections,
    levelProfile: [...profile],
    totalScored: sections.reduce((sum, s) => sum + s.count, 0),
    pointsPossible: sections.reduce(
      (sum, s) => sum + s.levels.reduce((a, level) => a + (levelPoints[level] || 1), 0), 0),
  };
}

/* ------------------------------------------------------------------ */
/* Aléa déterministe (hash FNV-1a + mulberry32)                        */
/* ------------------------------------------------------------------ */

export function hashSeed(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function seededRng(seedText) {
  let state = hashSeed(seedText) || 1;
  return function rng() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(items, seedText) {
  const rng = seededRng(seedText);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function formSeed({ formId, evaluationId, mode = 'adult' } = {}) {
  const id = normalizeFormId(formId);
  if (!id) throw new RangeError(`Forme inconnue : « ${formId} » (formes admises : A, B, C, D).`);
  return `noetiq|${formVersion(id)}|${evaluationId}|${resolveMode(mode)}|standard`;
}

/* Instanciation ensemencée : les générateurs de questions.js,
   generators-extended.js et matrix-generator.js tirent via Math.random
   sans paramètre de seed (sauf matrices). On substitue temporairement
   Math.random par un RNG ensemencé, de façon synchrone et restaurée
   dans tous les cas : même seed ⇒ même instance, et aucune autre
   partie de l'app ne peut observer la substitution (pas d'await). */
/* Durée recommandée exacte d'une définition : le type d'instance d'un
   générateur étendu dépend de sa variante (figure 60 s, QCM 45 s…),
   pas seulement du type de définition. On instancie une fois avec une
   seed de sondage (le contenu tiré n'est pas conservé) et on mémoïse :
   la valeur est déterministe pour une version de banque donnée. */
const recommendedSecCache = new Map();
function definitionRecommendedSec(definition) {
  const key = `${ITEM_BANK_VERSION}|${definition.id}`;
  if (!recommendedSecCache.has(key)) {
    let sec = questionMetadata(definition).recommendedSec;
    try {
      const instance = instantiateSeeded(definition, `noetiq|sondage-duree|${definition.id}`);
      if (typeof instance.recommendedSec === 'number') sec = instance.recommendedSec;
    } catch { /* repli sur les métadonnées de définition */ }
    recommendedSecCache.set(key, sec);
  }
  return recommendedSecCache.get(key);
}

function instantiateSeeded(definition, seedText) {
  const original = Math.random;
  Math.random = seededRng(seedText);
  try {
    return instantiate(JSON.parse(JSON.stringify(definition)));
  } finally {
    Math.random = original;
  }
}

/* ------------------------------------------------------------------ */
/* Allocation jointe des définitions aux quatre formes                 */
/* ------------------------------------------------------------------ */

// Exercices d'entraînement non notés : identiques dans les 4 formes,
// choisis de façon déterministe (Facile, domaines variés comme dans
// buildEvaluation), et retirés des pools notés de toutes les formes.
function practiceDefinitions(evaluation, mode) {
  const domains = ['logic', 'verbal', 'numeric'].slice(0, evaluation.practice || 0);
  const seed = `noetiq|entrainement-formes|${evaluation.id}|${mode}`;
  return domains.map((domain) => {
    const pool = (banks[DOMAIN_FAMILY[domain]] || [])
      .filter((q) => domainOfDef(q) === domain && q.level === 'Facile');
    if (!pool.length) throw new Error(`Aucun exercice d’entraînement Facile pour le domaine ${domain}.`);
    return [...pool].sort((a, b) =>
      hashSeed(`${seed}|${a.id}`) - hashSeed(`${seed}|${b.id}`) || a.id.localeCompare(b.id))[0];
  });
}

// Séquence candidate d'une strate (domaine × niveau) : catégories
// entrelacées (tour à tour une définition de chaque catégorie, ordre
// des catégories et ordre interne ensemencés). Les premières
// définitions couvrent donc des catégories distinctes, et la
// distribution aux formes équilibre les catégories entre formes.
function categoryInterleaved(pool, seedText) {
  const groups = new Map();
  for (const q of pool) {
    const category = q.category || 'Sans catégorie';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(q);
  }
  const categories = [...groups.keys()].sort((a, b) =>
    hashSeed(`${seedText}|cat|${a}`) - hashSeed(`${seedText}|cat|${b}`) || a.localeCompare(b));
  for (const category of categories) {
    groups.set(category, [...groups.get(category)].sort((a, b) =>
      hashSeed(`${seedText}|${a.id}`) - hashSeed(`${seedText}|${b.id}`) || a.id.localeCompare(b.id)));
  }
  const out = [];
  let round = 0;
  while (out.length < pool.length) {
    for (const category of categories) {
      const group = groups.get(category);
      if (round < group.length) out.push(group[round]);
    }
    round += 1;
  }
  return out;
}

/* Répartit une strate entre les 4 formes.
   - Sans remise tant que le pool suffit : définitions disjointes.
   - Pool insuffisant (ex. vitesse en approfondie : 5 définitions par
     niveau pour 8 emplacements) : on ne réutilise que des définitions
     GÉNÉRÉES, instanciées avec des seeds différentes par forme ; une
     définition fixe n'est jamais répétée entre formes tant qu'il
     existe une définition générée réutilisable. Si le pool ne contient
     aucune définition générée et ne suffit pas, la répétition de
     définitions fixes devient inévitable : elle est alors mesurée et
     rapportée par formOverlap()/compareFormBalance(), jamais cachée.
   - Jamais deux fois la même définition dans une même forme (strate).
   Attribution emplacement par emplacement en ordre tournant
   ensemencé (la forme A n'a pas d'avantage systématique) : chaque
   forme choisit la candidate qui répète le moins ses catégories. */
function allocateStratum(pool, perFormCount, seedText, formState) {
  const assigned = Object.fromEntries(FORM_IDS.map((id) => [id, []]));
  if (!pool.length || !perFormCount) return assigned;
  const totalSlots = perFormCount * FORM_IDS.length;
  const rotation = hashSeed(`${seedText}|rotation`) % FORM_IDS.length;

  // Sous-ensemble candidat : début de la séquence entrelacée par
  // catégories (couverture de catégories maximale). Si le pool ne
  // suffit pas, on rajoute des définitions générées (jamais fixes tant
  // qu'il en existe) dans un ordre ensemencé différent à chaque cycle.
  let remaining = categoryInterleaved(pool, seedText).slice(0, totalSlots);
  let cycle = 0;
  const refill = () => {
    cycle += 1;
    const generated = pool.filter(isGeneratedDefinition);
    const refillPool = generated.length ? generated : pool;
    remaining.push(...categoryInterleaved(refillPool, `${seedText}|cycle-${cycle}`));
  };

  // Attribution emplacement par emplacement, forme par forme (ordre
  // tournant) : chaque forme choisit la candidate qui répète le moins
  // ses catégories déjà présentes, puis équilibre fixe/généré, puis
  // ordre ensemencé. Cela évite qu'une forme hérite en fin de strate
  // de toutes les candidates d'une même catégorie.
  for (let round = 0; round < perFormCount; round++) {
    const order = FORM_IDS.map((_, i) => FORM_IDS[(rotation + round + i) % FORM_IDS.length]);
    for (const formId of order) {
      let eligible = remaining.filter((q) => !assigned[formId].some((x) => x.id === q.id));
      let guard = 0;
      while (!eligible.length && guard++ < 20) {
        refill();
        eligible = remaining.filter((q) => !assigned[formId].some((x) => x.id === q.id));
      }
      if (!eligible.length) continue;
      const kindOf = (q) => (isGeneratedDefinition(q) ? 'generated' : 'fixed');
      // Pénalité de partage : une définition déjà attribuée à une
      // autre forme dans cette strate n'est reprise que si aucune
      // candidate inutilisée ne subsiste (pool insuffisant).
      const sharedCount = (q) => FORM_IDS.reduce(
        (sum, id) => sum + (assigned[id].some((x) => x.id === q.id) ? 1 : 0), 0);
      const meanFormSec = FORM_IDS.reduce(
        (sum, id) => sum + formState[id].estimatedSec, 0) / FORM_IDS.length;
      // Répartir les répétitions inévitables entre paires de formes
      // plutôt que les concentrer sur une même paire.
      const pairPenalty = (q) => FORM_IDS.reduce((sum, id) => sum +
        (id !== formId && assigned[id].some((x) => x.id === q.id)
          ? (formState[formId].pairShared[id] || 0) : 0), 0);
      const durationGap = (q) => Math.abs(
        (formState[formId].estimatedSec + definitionRecommendedSec(q)) -
        (meanFormSec + 45));
      eligible.sort((a, b) =>
        sharedCount(a) - sharedCount(b) ||
        pairPenalty(a) - pairPenalty(b) ||
        (formState[formId].categories[a.category] || 0) -
          (formState[formId].categories[b.category] || 0) ||
        durationGap(a) - durationGap(b) ||
        (formState[formId].kinds[kindOf(a)] || 0) -
          (formState[formId].kinds[kindOf(b)] || 0) ||
        hashSeed(`${seedText}|choix|${formId}|${a.id}`) -
          hashSeed(`${seedText}|choix|${formId}|${b.id}`) ||
        a.id.localeCompare(b.id));
      const candidate = eligible[0];
      remaining.splice(remaining.indexOf(candidate), 1);
      for (const otherId of FORM_IDS) {
        if (otherId !== formId && assigned[otherId].some((x) => x.id === candidate.id)) {
          formState[formId].pairShared[otherId] =
            (formState[formId].pairShared[otherId] || 0) + 1;
          formState[otherId].pairShared[formId] =
            (formState[otherId].pairShared[formId] || 0) + 1;
        }
      }
      assigned[formId].push(candidate);
      formState[formId].categories[candidate.category] =
        (formState[formId].categories[candidate.category] || 0) + 1;
      formState[formId].kinds[kindOf(candidate)] =
        (formState[formId].kinds[kindOf(candidate)] || 0) + 1;
      formState[formId].estimatedSec += definitionRecommendedSec(candidate);
    }
  }
  return assigned;
}

/* Allocation complète (les 4 formes d'un coup) pour une évaluation et
   un mode. Fonction pure de (évaluation, mode) : construire la forme B
   seule donne exactement la part B de cette allocation jointe. */
function allocateAllForms(evaluation, mode) {
  const blueprint = blueprintFor(evaluation, mode);
  const practice = practiceDefinitions(evaluation, mode);
  const practiceIds = new Set(practice.map((q) => q.id));
  const formState = Object.fromEntries(FORM_IDS.map((id) => [id, { categories: {}, kinds: {}, pairShared: {}, estimatedSec: 0 }]));
  // sections[formId] = [{domain, family, definitions:[...]}] dans l'ordre du plan.
  const sections = Object.fromEntries(FORM_IDS.map((id) => [id, []]));

  for (const section of blueprint.sections) {
    const perForm = Object.fromEntries(FORM_IDS.map((id) => [id, []]));
    const levels = [...new Set(section.levels)];
    for (const level of levels) {
      const perFormCount = section.levels.filter((l) => l === level).length;
      const pool = (banks[section.family] || []).filter((q) =>
        domainOfDef(q) === section.domain && q.level === level && !practiceIds.has(q.id));
      const seed = `noetiq|allocation|${PARALLEL_FORMS_VERSION}|${evaluation.id}|${mode}|${section.domain}|${level}`;
      const assigned = allocateStratum(pool, perFormCount, seed, formState);
      for (const formId of FORM_IDS) perForm[formId].push(...assigned[formId]);
    }
    for (const formId of FORM_IDS) {
      sections[formId].push({ domain: section.domain, family: section.family, definitions: perForm[formId] });
    }
  }
  return { blueprint, practice, sections };
}

// Ordre dans une section : niveaux croissants (progression douce,
// comme le mode standard existant), mélange ensemencé à niveau égal.
// L'ordre des sections est celui du plan (anti-fatigue, config.js),
// identique dans les quatre formes.
function orderSectionDefinitions(definitions, seedText, domain) {
  const byLevel = new Map();
  for (const q of definitions) {
    if (!byLevel.has(q.level)) byLevel.set(q.level, []);
    byLevel.get(q.level).push(q);
  }
  const out = [];
  for (const level of LEVELS) {
    const group = byLevel.get(level) || [];
    out.push(...seededShuffle(group, `${seedText}|ordre|${domain}|${level}`));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Métadonnées d'historique (contrat d'intégration)                    */
/* ------------------------------------------------------------------ */

/* Objet EXACT à fusionner dans l'entrée d'historique d'une passation
   en forme parallèle (via entryMeta du moteur, champs plats au niveau
   racine de l'entrée). Le coordinateur doit aussi ajouter ces champs
   à la liste blanche de cleanHistoryEntry (storage.js), sinon ils
   seront retirés à la relecture. Les anciennes entrées sans ces
   champs restent valides : elles sont lues comme
   « forme non enregistrée / tirage libre » (UNKNOWN_FORM_LABEL). */
export const FORM_HISTORY_FIELDS = Object.freeze([
  { key: 'formId', type: 'string', description: 'Forme passée : A, B, C ou D.' },
  { key: 'formVersion', type: 'string', description: 'Version de la forme, ex. forme-A-v1.' },
  { key: 'formSeed', type: 'string', description: 'Seed déterministe forme+évaluation+mode.' },
  { key: 'parallelFormsVersion', type: 'string', description: 'Version du dispositif de formes.' },
  { key: 'evaluationId', type: 'string', description: 'Évaluation passée (eval-courte, eval-standard, eval-approfondie).' },
  { key: 'formBlueprintId', type: 'string', description: 'Identifiant du plan de forme.' },
  { key: 'formQuestionIds', type: 'string[]', description: 'Identifiants des exercices notés, dans l’ordre de passation.' },
  { key: 'formPracticeQuestionIds', type: 'string[]', description: 'Identifiants des exercices d’entraînement non notés.' },
]);

export function formHistoryMetadata(built) {
  if (!built || !normalizeFormId(built.formId)) {
    throw new TypeError('formHistoryMetadata attend le résultat de buildParallelForm().');
  }
  return {
    formId: built.formId,
    formVersion: built.formVersion,
    formSeed: built.seed,
    parallelFormsVersion: PARALLEL_FORMS_VERSION,
    evaluationId: built.evaluationId,
    formBlueprintId: built.blueprint.blueprintId,
    formQuestionIds: [...built.scoredQuestionIds],
    formPracticeQuestionIds: [...built.practiceQuestionIds],
  };
}

/* ------------------------------------------------------------------ */
/* Construction d'une forme                                            */
/* ------------------------------------------------------------------ */

/* Construit une forme prête pour le moteur (même forme de retour que
   buildEvaluation de questions.js : practiceCount, sections,
   sectionStarts, questions), plus les métadonnées de forme.
   difficultyMode autre que 'standard' : refus explicite (voir en-tête). */
export function buildParallelForm({ formId, evaluationId, evaluation, mode = 'adult', difficultyMode = 'standard' } = {}) {
  const id = normalizeFormId(formId);
  if (!id) throw new RangeError(`Forme inconnue : « ${formId} » (formes admises : A, B, C, D).`);
  if (difficultyMode !== 'standard') {
    throw new RangeError(
      `Formes parallèles indisponibles en mode de difficulté « ${difficultyMode} » : ` +
      'l’adaptatif échange des questions en cours de passation et l’expert change le profil ' +
      'de niveaux, la forme ne serait plus fixe ni comparable. Utiliser le mode standard, ' +
      'ou le tirage libre sans forme enregistrée.');
  }
  const ev = resolveEvaluation(evaluation || evaluationId);
  const resolvedMode = resolveMode(mode);
  const seed = formSeed({ formId: id, evaluationId: ev.id, mode: resolvedMode });
  const { blueprint, practice, sections: allSections } = allocateAllForms(ev, resolvedMode);

  const practiceSeed = `noetiq|entrainement-formes|${ev.id}|${resolvedMode}`;
  const practiceQuestions = practice.map((definition) => ({
    ...instantiateSeeded(definition, `${practiceSeed}|${definition.id}`),
    practice: true,
    parallelFormId: id,
    parallelFormVersion: formVersion(id),
  }));

  const sections = allSections[id].map((section, sectionIndex) => {
    const definitions = orderSectionDefinitions(section.definitions, seed, section.domain);
    const questions = definitions.map((definition, position) => ({
      ...instantiateSeeded(definition, `${seed}|${section.domain}|${position}|${definition.id}`),
      section: sectionIndex,
      parallelFormId: id,
      parallelFormVersion: formVersion(id),
    }));
    return {
      domain: section.domain,
      domainName: DOMAIN_NAMES[section.domain] || section.domain,
      family: section.family,
      definitions: definitions.map((d) => JSON.parse(JSON.stringify(d))),
      questions,
    };
  });

  const questions = [...practiceQuestions];
  const sectionStarts = [];
  sections.forEach((section, sectionIndex) => {
    sectionStarts.push({
      index: questions.length, domain: section.domain, family: section.family, section: sectionIndex,
    });
    questions.push(...section.questions);
  });

  const built = {
    formId: id,
    formLabel: `Forme ${id}`,
    formVersion: formVersion(id),
    parallelFormsVersion: PARALLEL_FORMS_VERSION,
    seed,
    evaluationId: ev.id,
    evaluationName: ev.name,
    mode: resolvedMode,
    difficultyMode: 'standard',
    itemBankVersion: ITEM_BANK_VERSION,
    blueprint,
    practiceCount: practiceQuestions.length,
    practiceDefinitions: practice.map((d) => JSON.parse(JSON.stringify(d))),
    practiceQuestions,
    sections,
    sectionStarts,
    questions,
    scoredDefinitions: sections.flatMap((s) => s.definitions),
    scoredQuestions: sections.flatMap((s) => s.questions),
    scoredQuestionIds: sections.flatMap((s) => s.questions.map((q) => q.id)),
    practiceQuestionIds: practiceQuestions.map((q) => q.id),
    warnings: [NON_EQUIVALENCE_WARNING],
  };
  built.metadata = formHistoryMetadata(built);
  built.balance = formBalance(built);
  return built;
}

/* ------------------------------------------------------------------ */
/* Équilibre d'une forme et comparaison entre formes                   */
/* ------------------------------------------------------------------ */

function scoredQuestionsOf(builtOrQuestions) {
  if (Array.isArray(builtOrQuestions)) {
    return builtOrQuestions.filter((q) => q && !q.practice);
  }
  if (builtOrQuestions && Array.isArray(builtOrQuestions.scoredQuestions)) {
    return builtOrQuestions.scoredQuestions;
  }
  if (builtOrQuestions && Array.isArray(builtOrQuestions.questions)) {
    return builtOrQuestions.questions.filter((q) => q && !q.practice);
  }
  return [];
}

/* Statistiques d'équilibre d'une forme (exercices notés uniquement) :
   par domaine, niveau, catégorie et type ; points ; durée estimée
   (somme des durées recommandées, jamais mesurées sur des personnes —
   voir ARCHITECTURE.md). Accepte un résultat de buildParallelForm()
   ou un tableau de questions instanciées. */
export function formBalance(builtOrQuestions) {
  const questions = scoredQuestionsOf(builtOrQuestions);
  const byDomain = {};
  const byLevel = Object.fromEntries(LEVELS.map((level) => [level, 0]));
  const byCategory = {};
  const byType = {};
  let pointsPossible = 0;
  let estimatedSec = 0;
  let fixedCount = 0;
  let generatedCount = 0;
  let levelIndexSum = 0;

  for (const q of questions) {
    const domain = domainOfDef(q);
    const meta = questionMetadata(q);
    const points = typeof q.points === 'number' ? q.points : meta.points;
    const sec = typeof q.recommendedSec === 'number' ? q.recommendedSec : meta.recommendedSec;
    byDomain[domain] = byDomain[domain] || {
      domain, domainName: DOMAIN_NAMES[domain] || domain,
      count: 0, points: 0, estimatedSec: 0, byLevel: {}, byCategory: {},
    };
    const bucket = byDomain[domain];
    bucket.count += 1;
    bucket.points += points;
    bucket.estimatedSec += sec;
    bucket.byLevel[q.level] = (bucket.byLevel[q.level] || 0) + 1;
    bucket.byCategory[q.category] = (bucket.byCategory[q.category] || 0) + 1;
    if (byLevel[q.level] !== undefined) byLevel[q.level] += 1;
    byCategory[q.category] = (byCategory[q.category] || 0) + 1;
    byType[q.type] = (byType[q.type] || 0) + 1;
    pointsPossible += points;
    estimatedSec += sec;
    levelIndexSum += Math.max(0, LEVELS.indexOf(q.level));
    // Une instance générée porte encore son générateur (ou un type
    // d'instance issu d'un générateur) ; à défaut, on retombe sur la
    // définition d'origine si elle est fournie.
    if (isGeneratedDefinition(q) || q.generator ||
        ['sequence', 'positions', 'speed-choice'].includes(q.type)) generatedCount += 1;
    else fixedCount += 1;
  }

  return {
    total: questions.length,
    byDomain,
    byLevel,
    byCategory,
    categoryCount: Object.keys(byCategory).length,
    byType,
    fixedCount,
    generatedCount,
    pointsPossible,
    estimatedSec,
    estimatedMin: Math.round((estimatedSec / 60) * 10) / 10,
    meanLevelIndex: questions.length
      ? Math.round((levelIndexSum / questions.length) * 100) / 100 : null,
  };
}

function definitionIdsOf(built) {
  const definitions = built && Array.isArray(built.scoredDefinitions)
    ? built.scoredDefinitions : scoredQuestionsOf(built);
  return definitions.map((q) => ({ id: q.id, generated: isGeneratedDefinition(q) || Boolean(q.generator) }));
}

/* Recouvrement entre deux formes construites : définitions partagées,
   en distinguant fixes (même énoncé revu : à éviter, garanti 0 tant
   que la banque le permet) et générées (même définition, instances
   différentes par seed : exercice présenté différent). */
export function formOverlap(builtA, builtB) {
  const a = definitionIdsOf(builtA);
  const b = definitionIdsOf(builtB);
  const bById = new Map(b.map((d) => [d.id, d]));
  const shared = a.filter((d) => bById.has(d.id));
  const sharedFixedIds = shared.filter((d) => !d.generated).map((d) => d.id);
  const sharedGeneratedIds = shared.filter((d) => d.generated).map((d) => d.id);
  const union = new Set([...a.map((d) => d.id), ...b.map((d) => d.id)]).size;
  return {
    formA: builtA && builtA.formId, formB: builtB && builtB.formId,
    sharedDefinitionIds: shared.map((d) => d.id),
    sharedFixedIds,
    sharedGeneratedIds,
    sharedCount: shared.length,
    sharedFixedCount: sharedFixedIds.length,
    sharedGeneratedCount: sharedGeneratedIds.length,
    jaccard: union ? Math.round((shared.length / union) * 1000) / 1000 : 0,
  };
}

function maxGap(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  return nums.length ? Math.max(...nums) - Math.min(...nums) : 0;
}

/* Comparaison d'équilibre des quatre formes d'une évaluation/mode :
   écarts maximaux (domaine, niveau, points, durée estimée,
   catégories) et recouvrements deux à deux. Des écarts nuls sur le
   plan ne démontrent PAS l'équivalence empirique des formes. */
export function compareFormBalance(evaluationOrId, mode = 'adult') {
  const ev = resolveEvaluation(evaluationOrId);
  const resolvedMode = resolveMode(mode);
  const built = Object.fromEntries(FORM_IDS.map((formId) => [
    formId, buildParallelForm({ formId, evaluationId: ev.id, mode: resolvedMode }),
  ]));
  const balances = Object.fromEntries(FORM_IDS.map((formId) => [formId, built[formId].balance]));
  const domains = [...new Set(FORM_IDS.flatMap((id) => Object.keys(balances[id].byDomain)))];
  const categories = [...new Set(FORM_IDS.flatMap((id) => Object.keys(balances[id].byCategory)))];

  const overlaps = [];
  for (let i = 0; i < FORM_IDS.length; i++) {
    for (let j = i + 1; j < FORM_IDS.length; j++) {
      overlaps.push(formOverlap(built[FORM_IDS[i]], built[FORM_IDS[j]]));
    }
  }

  const estimatedSecs = FORM_IDS.map((id) => balances[id].estimatedSec);
  const meanSec = estimatedSecs.reduce((a, b) => a + b, 0) / estimatedSecs.length;
  return {
    evaluationId: ev.id,
    evaluationName: ev.name,
    mode: resolvedMode,
    blueprint: built.A.blueprint,
    forms: balances,
    questionIds: Object.fromEntries(FORM_IDS.map((id) => [id, built[id].scoredQuestionIds])),
    practiceQuestionIds: built.A.practiceQuestionIds,
    gaps: {
      totalCount: maxGap(FORM_IDS.map((id) => balances[id].total)),
      domainCountMax: Math.max(0, ...domains.map((domain) =>
        maxGap(FORM_IDS.map((id) => (balances[id].byDomain[domain] || {}).count || 0)))),
      levelCountMax: Math.max(0, ...LEVELS.map((level) =>
        maxGap(FORM_IDS.map((id) => balances[id].byLevel[level] || 0)))),
      categoryCountMax: Math.max(0, ...categories.map((category) =>
        maxGap(FORM_IDS.map((id) => balances[id].byCategory[category] || 0)))),
      distinctCategories: maxGap(FORM_IDS.map((id) => balances[id].categoryCount)),
      points: maxGap(FORM_IDS.map((id) => balances[id].pointsPossible)),
      estimatedSec: maxGap(estimatedSecs),
      estimatedSecPercent: meanSec
        ? Math.round((maxGap(estimatedSecs) / meanSec) * 1000) / 10 : 0,
      meanLevelIndex: maxGap(FORM_IDS.map((id) => balances[id].meanLevelIndex)),
    },
    overlaps,
    overlapSummary: {
      maxSharedDefinitions: Math.max(0, ...overlaps.map((o) => o.sharedCount)),
      maxSharedFixed: Math.max(0, ...overlaps.map((o) => o.sharedFixedCount)),
      maxSharedGenerated: Math.max(0, ...overlaps.map((o) => o.sharedGeneratedCount)),
    },
    warnings: [NON_EQUIVALENCE_WARNING],
  };
}

/* Contrôles structurels des quatre formes (pour tools/verify.mjs) :
   comptes du plan, niveaux du profil, aucun doublon dans une forme,
   entraînement disjoint des exercices notés, déterminisme des ids. */
export function validateParallelForms(evaluationOrId, mode = 'adult') {
  const ev = resolveEvaluation(evaluationOrId);
  const resolvedMode = resolveMode(mode);
  const errors = [];
  const comparison = compareFormBalance(ev.id, resolvedMode);
  for (const formId of FORM_IDS) {
    const built = buildParallelForm({ formId, evaluationId: ev.id, mode: resolvedMode });
    const again = buildParallelForm({ formId, evaluationId: ev.id, mode: resolvedMode });
    if (JSON.stringify(built.scoredQuestionIds) !== JSON.stringify(again.scoredQuestionIds)) {
      errors.push(`${ev.id}/${resolvedMode}/forme ${formId} : construction non déterministe (ids/ordre).`);
    }
    if (new Set(built.scoredQuestionIds).size !== built.scoredQuestionIds.length) {
      errors.push(`${ev.id}/${resolvedMode}/forme ${formId} : définition en double dans la forme.`);
    }
    if (built.scoredQuestions.length !== built.blueprint.totalScored) {
      errors.push(`${ev.id}/${resolvedMode}/forme ${formId} : ${built.scoredQuestions.length} exercices notés, plan ${built.blueprint.totalScored}.`);
    }
    for (const section of built.sections) {
      const expected = built.blueprint.sections.find((s) => s.domain === section.domain);
      const levels = section.questions.map((q) => q.level).sort(
        (a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b));
      const expectedLevels = [...expected.levels].sort(
        (a, b) => LEVELS.indexOf(a) - LEVELS.indexOf(b));
      if (JSON.stringify(levels) !== JSON.stringify(expectedLevels)) {
        errors.push(`${ev.id}/${resolvedMode}/forme ${formId}/${section.domain} : niveaux ${levels.join(',')} ≠ plan ${expectedLevels.join(',')}.`);
      }
    }
    const practiceOverlap = built.practiceQuestionIds.filter(
      (id) => built.scoredQuestionIds.includes(id));
    if (practiceOverlap.length) {
      errors.push(`${ev.id}/${resolvedMode}/forme ${formId} : entraînement présent dans les notés (${practiceOverlap.join(', ')}).`);
    }
  }
  if (comparison.overlapSummary.maxSharedFixed > 0) {
    errors.push(
      `${ev.id}/${resolvedMode} : définitions fixes partagées entre formes ` +
      `(max ${comparison.overlapSummary.maxSharedFixed}) — banque insuffisante ou allocation à revoir.`);
  }
  return { evaluationId: ev.id, mode: resolvedMode, errors, comparison };
}

/* ------------------------------------------------------------------ */
/* Lecture de l'historique (entrées anciennes comprises)               */
/* ------------------------------------------------------------------ */

export function entryFormId(entry) {
  if (!entry || typeof entry !== 'object') return null;
  return normalizeFormId(entry.formId) ||
    normalizeFormId(entry.parallelForm && entry.parallelForm.formId) ||
    normalizeFormId(entry.form && entry.form.formId) || null;
}

export function entryEvaluationId(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (typeof entry.evaluationId === 'string' && entry.evaluationId) return entry.evaluationId;
  if (entry.parallelForm && typeof entry.parallelForm.evaluationId === 'string') {
    return entry.parallelForm.evaluationId;
  }
  // Entrées historiques : testId porte l'identifiant d'évaluation
  // (voir app.js / views.js, routes #/test/eval-*).
  if (typeof entry.testId === 'string' && entry.testId.startsWith('eval-')) return entry.testId;
  return null;
}

function isEvaluationEntry(entry) {
  return Boolean(entry) && entry.kind !== 'training' &&
    (entry.kind === 'evaluation' || Boolean(entryEvaluationId(entry)));
}

function entryDateMs(entry) {
  const ms = Date.parse(entry && entry.date);
  return Number.isFinite(ms) ? ms : null;
}

function filterEntries(history, { evaluationId = null, mode = null } = {}) {
  return (Array.isArray(history) ? history : [])
    .filter(isEvaluationEntry)
    .filter((entry) => !evaluationId || entryEvaluationId(entry) === evaluationId)
    .filter((entry) => !mode || (entry.mode === 'child' ? 'child' : 'adult') === resolveMode(mode))
    .sort((a, b) => (entryDateMs(a) ?? 0) - (entryDateMs(b) ?? 0));
}

function mean(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
}

function sampleSd(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (nums.length < 2) return null;
  const m = mean(nums);
  return Math.sqrt(nums.reduce((sum, v) => sum + (v - m) ** 2, 0) / (nums.length - 1));
}

function round2(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
}

/* Suggestion de rotation : forme la moins récemment utilisée pour
   cette évaluation (et ce mode). Une forme jamais utilisée passe en
   premier ; à égalité, la moins utilisée, puis l'ordre A→D. Les
   entrées sans forme enregistrée sont comptées à part, jamais
   attribuées à une forme au hasard. */
export function suggestNextForm(history, { evaluationId = null, mode = null, excludeFormIds = [] } = {}) {
  const entries = filterEntries(history, { evaluationId, mode });
  const excluded = new Set(excludeFormIds.map(normalizeFormId).filter(Boolean));
  const usage = Object.fromEntries(FORM_IDS.map((formId) => [formId, {
    formId, count: 0, lastUsedAt: null, lastUsedMs: null,
  }]));
  let unknownFormEntries = 0;
  for (const entry of entries) {
    const formId = entryFormId(entry);
    if (!formId) { unknownFormEntries += 1; continue; }
    usage[formId].count += 1;
    const ms = entryDateMs(entry);
    if (ms !== null && (usage[formId].lastUsedMs === null || ms > usage[formId].lastUsedMs)) {
      usage[formId].lastUsedMs = ms;
      usage[formId].lastUsedAt = entry.date;
    }
  }
  const candidates = FORM_IDS.filter((formId) => !excluded.has(formId));
  const sorted = [...candidates].sort((a, b) => {
    const ua = usage[a];
    const ub = usage[b];
    const neverA = ua.count === 0 ? 0 : 1;
    const neverB = ub.count === 0 ? 0 : 1;
    return neverA - neverB ||
      (ua.lastUsedMs ?? -Infinity) - (ub.lastUsedMs ?? -Infinity) ||
      ua.count - ub.count ||
      FORM_IDS.indexOf(a) - FORM_IDS.indexOf(b);
  });
  const formId = sorted[0] || null;
  const reason = !formId
    ? 'Aucune forme disponible (toutes exclues).'
    : usage[formId].count === 0
      ? `Forme ${formId} jamais utilisée pour cette évaluation : elle passe en premier dans la rotation.`
      : `Forme ${formId} la moins récemment utilisée (dernière passation : ${usage[formId].lastUsedAt || 'date inconnue'}, ${usage[formId].count} passation(s)).`;
  return {
    formId,
    formVersion: formId ? formVersion(formId) : null,
    reason,
    usage,
    consideredEntries: entries.length,
    unknownFormEntries,
    unknownFormLabel: UNKNOWN_FORM_LABEL,
    warnings: [NON_EQUIVALENCE_WARNING],
  };
}

/* Comparaison des résultats par forme, depuis l'historique local.
   Moyennes descriptives seulement : effectifs souvent minuscules,
   passations non randomisées, formes non démontrées équivalentes.
   Les entrées sans forme forment leur propre groupe, étiqueté
   UNKNOWN_FORM_LABEL, jamais fusionné avec une forme. */
export function compareResultsByForm(history, { evaluationId = null, mode = null } = {}) {
  const entries = filterEntries(history, { evaluationId, mode });
  const groupKeys = [...FORM_IDS, 'unknown'];
  const groups = {};
  for (const key of groupKeys) {
    const list = entries.filter((entry) => (entryFormId(entry) || 'unknown') === key);
    groups[key] = {
      formId: key === 'unknown' ? null : key,
      label: key === 'unknown' ? UNKNOWN_FORM_LABEL : `Forme ${key}`,
      n: list.length,
      meanPercent: round2(mean(list.map((e) => e.percent))),
      meanExperimentalIndex: round2(mean(list.map((e) => e.experimentalIndex))),
      sdExperimentalIndex: round2(sampleSd(list.map((e) => e.experimentalIndex))),
      meanDurationMs: round2(mean(list.map((e) => e.durationMs))),
      firstDate: list.length ? list[0].date : null,
      lastDate: list.length ? list[list.length - 1].date : null,
    };
  }
  const formMeans = FORM_IDS.map((id) => groups[id].meanExperimentalIndex)
    .filter((v) => v !== null);
  const pairwise = [];
  for (let i = 0; i < FORM_IDS.length; i++) {
    for (let j = i + 1; j < FORM_IDS.length; j++) {
      const a = groups[FORM_IDS[i]];
      const b = groups[FORM_IDS[j]];
      pairwise.push({
        formA: FORM_IDS[i], formB: FORM_IDS[j],
        deltaMeanExperimentalIndex: a.meanExperimentalIndex !== null && b.meanExperimentalIndex !== null
          ? round2(b.meanExperimentalIndex - a.meanExperimentalIndex) : null,
        nA: a.n, nB: b.n,
      });
    }
  }
  return {
    evaluationId, mode,
    groups,
    pairwise,
    observedGapExperimentalIndex: formMeans.length >= 2
      ? round2(Math.max(...formMeans) - Math.min(...formMeans)) : null,
    consideredEntries: entries.length,
    warnings: [
      NON_EQUIVALENCE_WARNING,
      'Moyennes descriptives sur l’historique local : effectifs faibles, ordre et conditions ' +
      'de passation non contrôlés. Un écart entre formes ne démontre ni une différence de ' +
      'difficulté des formes, ni un changement de niveau de la personne.',
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Protocole et analyse test-retest                                    */
/* ------------------------------------------------------------------ */

/* Protocole guidé, en données structurées. Le délai recommandé est une
   convention prudente (laisser retomber la mémorisation des items et
   la fatigue, sans laisser des mois d'apprentissage s'interposer),
   pas une norme validée pour NOETIQ. */
export const TEST_RETEST_PROTOCOL = Object.freeze({
  recommendedDelayDays: Object.freeze({ min: 14, ideal: 28, max: 56 }),
  conditions: Object.freeze([
    'Même évaluation, même mode (adulte/enfant), même mode de difficulté standard, forme différente.',
    'Même appareil si possible, endroit calme, sans aide extérieure ni calculatrice sauf consigne contraire.',
    'Moment de la journée comparable, personne reposée ; noter fatigue, maladie ou interruption éventuelles.',
    'Ne pas consulter le corrigé détaillé entre les deux passations (il apprend les réponses).',
    'Ne pas s’entraîner spécifiquement sur les domaines entre les deux passations, ou le noter si c’est le cas.',
    'Respecter les pauses proposées entre domaines, comme lors de la première passation.',
  ]),
  steps: Object.freeze([
    'Passation 1 : choisir une forme (rotation suggérée) et terminer l’évaluation en une fois.',
    'Attendre le délai recommandé (idéalement environ 4 semaines).',
    'Passation 2 : forme différente, jamais la même, dans des conditions comparables.',
    'Comparer les écarts comme des indicateurs descriptifs, pas comme une mesure de progrès.',
    'Répéter le cycle avec les formes restantes avant toute interprétation, même prudente.',
  ]),
  recordFields: Object.freeze([
    'formId', 'formVersion', 'formSeed', 'evaluationId', 'date', 'mode',
    'difficultyMode', 'itemBankVersion', 'experimentalIndex', 'percent',
    'durationMs', 'accessibility',
  ]),
  warnings: Object.freeze([NON_EQUIVALENCE_WARNING, TEST_RETEST_DISCLAIMER]),
});

export function testRetestProtocol({ evaluationId = 'eval-standard', mode = 'adult', firstFormId = null, history = [] } = {}) {
  const ev = resolveEvaluation(evaluationId);
  const resolvedMode = resolveMode(mode);
  const first = normalizeFormId(firstFormId);
  const suggestion = suggestNextForm(history, {
    evaluationId: ev.id, mode: resolvedMode,
    excludeFormIds: first ? [first] : [],
  });
  return {
    evaluationId: ev.id,
    evaluationName: ev.name,
    mode: resolvedMode,
    firstFormId: first,
    suggestedSecondFormId: suggestion.formId,
    suggestedSecondFormVersion: suggestion.formVersion,
    suggestionReason: suggestion.reason,
    recommendedDelayDays: { ...TEST_RETEST_PROTOCOL.recommendedDelayDays },
    conditions: [...TEST_RETEST_PROTOCOL.conditions],
    steps: [...TEST_RETEST_PROTOCOL.steps],
    recordFields: [...TEST_RETEST_PROTOCOL.recordFields],
    warnings: [...TEST_RETEST_PROTOCOL.warnings],
  };
}

function profilePercents(entry) {
  const out = {};
  for (const d of entry.profile || []) {
    if (d && d.id && typeof d.percent === 'number' && d.total) out[d.id] = d.percent;
  }
  return out;
}

// Réussite première / seconde moitié des exercices notés (details est
// dans l'ordre de passation) : indicateur descriptif de fatigue ou
// d'échauffement intra-session, très bruité sur peu d'exercices.
function halfAccuracy(entry) {
  const details = (entry.details || []).filter((d) => d && !d.practice);
  if (details.length < 4) return null;
  const mid = Math.floor(details.length / 2);
  const rate = (list) => list.length
    ? Math.round((list.filter((d) => d.correct).length / list.length) * 1000) / 10 : null;
  return { firstHalfPercent: rate(details.slice(0, mid)), secondHalfPercent: rate(details.slice(mid)) };
}

function pearson(xs, ys) {
  const pairs = xs.map((x, i) => [x, ys[i]])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (pairs.length < 3) return null;
  const mx = mean(pairs.map((p) => p[0]));
  const my = mean(pairs.map((p) => p[1]));
  const num = pairs.reduce((sum, [x, y]) => sum + (x - mx) * (y - my), 0);
  const den = Math.sqrt(
    pairs.reduce((sum, [x]) => sum + (x - mx) ** 2, 0) *
    pairs.reduce((sum, [, y]) => sum + (y - my) ** 2, 0));
  return den ? Math.round((num / den) * 1000) / 1000 : null;
}

/* Analyse test-retest descriptive : paires de sessions consécutives
   (même évaluation, même mode, formes différentes et enregistrées).
   Chaque session ne sert qu'une fois comme « seconde » passation.
   Les indicateurs (familiarisation/apprentissage, fatigue, ordre,
   difficulté) sont des lectures descriptives assorties de leurs
   limites : jamais de conclusion causale, jamais de coefficient de
   fidélité présenté comme validé. */
export function analyzeTestRetest(history, { evaluationId = null, mode = null } = {}) {
  const entries = filterEntries(history, { evaluationId, mode })
    .filter((entry) => entryFormId(entry))
    .filter((entry) => !entry.difficultyMode || entry.difficultyMode === 'standard');

  const pairs = [];
  let previous = null;
  for (const entry of entries) {
    const sameContext = previous &&
      entryEvaluationId(entry) === entryEvaluationId(previous) &&
      (entry.mode === 'child' ? 'child' : 'adult') === (previous.mode === 'child' ? 'child' : 'adult');
    if (sameContext && entryFormId(entry) !== entryFormId(previous)) {
      const firstMs = entryDateMs(previous);
      const secondMs = entryDateMs(entry);
      const firstProfile = profilePercents(previous);
      const secondProfile = profilePercents(entry);
      const domainDeltas = {};
      for (const domain of Object.keys(DOMAIN_NAMES)) {
        if (firstProfile[domain] !== undefined && secondProfile[domain] !== undefined) {
          domainDeltas[domain] = round2(secondProfile[domain] - firstProfile[domain]);
        }
      }
      const firstHalves = halfAccuracy(previous);
      const secondHalves = halfAccuracy(entry);
      pairs.push({
        firstEntryId: previous.id || null,
        secondEntryId: entry.id || null,
        evaluationId: entryEvaluationId(entry),
        mode: entry.mode === 'child' ? 'child' : 'adult',
        firstFormId: entryFormId(previous),
        secondFormId: entryFormId(entry),
        order: `${entryFormId(previous)}→${entryFormId(entry)}`,
        firstDate: previous.date || null,
        secondDate: entry.date || null,
        delayDays: firstMs !== null && secondMs !== null
          ? Math.round(((secondMs - firstMs) / 86400000) * 10) / 10 : null,
        deltaPercent: round2((entry.percent ?? NaN) - (previous.percent ?? NaN)),
        deltaExperimentalIndex: round2(
          (entry.experimentalIndex ?? NaN) - (previous.experimentalIndex ?? NaN)),
        deltaDurationMs: round2((entry.durationMs ?? NaN) - (previous.durationMs ?? NaN)),
        domainDeltas,
        fatigueIndicator: firstHalves && secondHalves ? {
          firstSessionSecondMinusFirstHalf: round2(
            firstHalves.secondHalfPercent - firstHalves.firstHalfPercent),
          secondSessionSecondMinusFirstHalf: round2(
            secondHalves.secondHalfPercent - secondHalves.firstHalfPercent),
        } : null,
      });
      previous = entry; // la seconde passation peut ouvrir la paire suivante
    } else if (!previous || !sameContext || entryFormId(entry) !== entryFormId(previous)) {
      previous = entry;
    }
    // Même forme que la précédente : pas une paire test-retest formes
    // différentes ; on garde la plus ancienne comme référence.
  }

  const deltas = pairs.map((p) => p.deltaExperimentalIndex).filter((v) => v !== null);
  const byOrder = {};
  for (const pair of pairs) {
    byOrder[pair.order] = byOrder[pair.order] || [];
    if (pair.deltaExperimentalIndex !== null) byOrder[pair.order].push(pair.deltaExperimentalIndex);
  }
  const orderEffects = Object.entries(byOrder).map(([order, values]) => ({
    order, n: values.length, meanDeltaExperimentalIndex: round2(mean(values)),
  }));
  const domainDeltaMeans = {};
  for (const domain of Object.keys(DOMAIN_NAMES)) {
    const values = pairs.map((p) => p.domainDeltas[domain]).filter((v) => v !== undefined);
    if (values.length) domainDeltaMeans[domain] = { n: values.length, meanDeltaPercent: round2(mean(values)) };
  }
  const fatigueValues = pairs
    .map((p) => p.fatigueIndicator && p.fatigueIndicator.secondSessionSecondMinusFirstHalf)
    .filter((v) => typeof v === 'number');

  const indicators = [
    {
      id: 'familiarisation-apprentissage',
      label: 'Familiarisation / apprentissage (écart moyen 2e − 1re passation)',
      value: round2(mean(deltas)),
      unit: 'points d’indice expérimental',
      n: deltas.length,
      interpretation: 'Un écart moyen positif est compatible avec un effet de familiarisation, ' +
        'mais aussi avec des formes plus faciles en seconde passation ou un meilleur état du jour.',
      limits: 'Descriptif seulement : aucune randomisation, formes non démontrées équivalentes, ' +
        'effectif local faible. Ne démontre ni apprentissage ni progrès.',
    },
    {
      id: 'fatigue',
      label: 'Fatigue intra-session (2e moitié − 1re moitié, seconde passation)',
      value: round2(mean(fatigueValues)),
      unit: 'points de % de réussite',
      n: fatigueValues.length,
      interpretation: 'Une valeur négative est compatible avec une fatigue en fin de session ; ' +
        'positive, avec un échauffement. Les sections n’ont pas la même difficulté nominale ' +
        'selon les domaines, ce qui confond la lecture.',
      limits: 'Très bruité sur peu d’exercices ; ordre des domaines fixe (anti-fatigue), ' +
        'donc moitiés non comparables en contenu.',
    },
    {
      id: 'ordre',
      label: 'Effet d’ordre (écart moyen par enchaînement de formes)',
      value: orderEffects,
      unit: 'points d’indice expérimental',
      n: pairs.length,
      interpretation: 'Comparer les enchaînements (ex. A→B contre B→A) peut suggérer un effet ' +
        'd’ordre ou une différence de difficulté entre formes.',
      limits: 'Chaque enchaînement repose en général sur 1 à quelques paires locales : ' +
        'aucune séparation possible entre ordre, difficulté des formes et hasard.',
    },
    {
      id: 'difficulte-domaines',
      label: 'Écarts par domaine (2e − 1re passation)',
      value: domainDeltaMeans,
      unit: 'points de % de réussite par domaine',
      n: pairs.length,
      interpretation: 'Des écarts concentrés sur un domaine peuvent refléter la difficulté ' +
        'réelle des exercices de ce domaine dans les formes passées.',
      limits: 'Peu d’exercices par domaine (granularité grossière, surtout en évaluation ' +
        'courte) : lire comme un signal à vérifier, pas comme un profil.',
    },
  ];

  return {
    evaluationId, mode,
    pairs,
    summary: {
      nPairs: pairs.length,
      meanDelayDays: round2(mean(pairs.map((p) => p.delayDays))),
      meanDeltaExperimentalIndex: round2(mean(deltas)),
      sdDeltaExperimentalIndex: round2(sampleSd(deltas)),
      meanAbsoluteDeltaExperimentalIndex: round2(mean(deltas.map((d) => Math.abs(d)))),
      shareImproved: deltas.length
        ? Math.round((deltas.filter((d) => d > 0).length / deltas.length) * 100) / 100 : null,
      // Corrélation descriptive entre 1re et 2e passation : ce n'est
      // PAS un coefficient de fidélité validé (pas d'échantillon,
      // pas de modèle d'erreur de mesure).
      descriptiveCorrelation: pearson(
        pairs.map((p) => {
          const first = entries.find((e) => e.id === p.firstEntryId);
          return first ? first.experimentalIndex : NaN;
        }),
        pairs.map((p) => {
          const second = entries.find((e) => e.id === p.secondEntryId);
          return second ? second.experimentalIndex : NaN;
        })),
    },
    indicators,
    protocol: TEST_RETEST_PROTOCOL,
    warnings: [NON_EQUIVALENCE_WARNING, TEST_RETEST_DISCLAIMER],
  };
}
