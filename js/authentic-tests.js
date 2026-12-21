// Étape 55 — Section « Tests authentiques » : catalogue structuré.
//
// Ce module PUR assemble, sans rien inventer, trois origines qui ne
// doivent JAMAIS être mélangées ni confondues :
//   1. « Original NOETIQ — expérimental » : parcours, évaluations et
//      familles existants (js/config.js), liens vers leurs pages
//      existantes. Indice expérimental 0-100, jamais un QI.
//   2. « Questionnaire importé par l'utilisateur » : uniquement les
//      questionnaires VALIDÉS localement (étape 53), lien vers leur
//      passation dédiée (#/importer/<id>). Droits déclarés par
//      l'utilisateur, non vérifiés par NOETIQ.
//   3. « Documentaire — non intégré » : fiches de js/test-bank.js
//      (WAIS/WISC/Raven/Mensa/ICAR/Sandia/MaRs-IB/Hagen) avec la
//      raison explicite de la non-intégration. Aucun item, aucune
//      norme protégés ; Mensa en lien externe seulement.
//
// Chaque fiche porte : nom, organisme d'origine, description,
// domaines évalués, nombre d'exercices, durée, tranche d'âge, type
// de résultat disponible, statut scientifique et classe
// juridique/origine (badge visible dans la vue).

import {
  FAMILIES, PARCOURS, EVALUATIONS, modeConfig, evaluationQuestionCount,
} from './config.js';
import { familyTestCount, bankSize } from './questions.js';
import { TEST_BANK } from './test-bank.js';
import { LEGAL_CLASSES } from './instruments.js';
import { IMPORTED_LABEL } from './questionnaire-import.js';

export const AUTHENTIC_CATEGORIES = Object.freeze([
  { id: 'abstrait', label: 'Raisonnement abstrait', intro: 'Matrices, motifs et règles à découvrir : raisonnement fluide et non verbal.' },
  { id: 'verbal', label: 'Verbal', intro: 'Mots, définitions, analogies et compréhension du langage.' },
  { id: 'numerique', label: 'Numérique', intro: 'Suites de nombres, calcul mental, proportions et problèmes.' },
  { id: 'spatial', label: 'Spatial', intro: 'Rotations mentales, transformations géométriques et repérage visuel.' },
  { id: 'memoire', label: 'Mémoire', intro: 'Mémoire de travail, empans, rappels et attention.' },
  { id: 'vitesse', label: 'Vitesse de traitement', intro: 'Comparaisons et correspondances rapides, vitesse et précision mesurées séparément.' },
  { id: 'batteries', label: 'Batteries complètes', intro: 'Parcours et batteries couvrant plusieurs domaines, questionnaires importés multi-domaines et grandes batteries documentées.' },
]);

export const ORIGIN_LABELS = Object.freeze({
  'noetiq-original': 'Original NOETIQ — expérimental',
  'importe': IMPORTED_LABEL,
  'documentaire': 'Documentaire — non intégré',
});

const NOETIQ_AGES = 'Parcours adulte et enfant existants dans NOETIQ (aucune norme d’âge validée)';
const NOETIQ_RESULT = 'Score brut + indice expérimental NOETIQ 0-100 (pas un QI, aucun percentile)';
const NOETIQ_STATUS = 'Expérimental : exercices originaux, aucune norme validée ni étalonnage à ce jour.';

function noetiqEntry(partial) {
  return {
    originKind: 'noetiq-original',
    originLabel: ORIGIN_LABELS['noetiq-original'],
    organism: 'NOETIQ (contenu original)',
    ages: NOETIQ_AGES,
    resultType: NOETIQ_RESULT,
    scientificStatus: NOETIQ_STATUS,
    legalClass: 'A',
    legalLabel: `Classe juridique A — ${LEGAL_CLASSES.A}`,
    integrated: true,
    whyNotIntegrated: null,
    externalUrl: null,
    ...partial,
  };
}

const FAMILY_CATEGORIES = {
  reasoning: ['abstrait', 'spatial'],
  numeric: ['numerique'],
  verbal: ['verbal'],
  memory: ['memoire'],
  speed: ['vitesse'],
};
const FAMILY_DOMAINS = {
  reasoning: ['Raisonnement logique', 'Intelligence spatiale'],
  numeric: ['Raisonnement numérique'],
  verbal: ['Compréhension verbale'],
  memory: ['Mémoire de travail'],
  speed: ['Vitesse de traitement'],
};

function noetiqCatalog(mode) {
  const cfg = modeConfig(mode);
  const entries = [];

  for (const fam of FAMILIES) {
    entries.push(noetiqEntry({
      id: `noetiq-famille-${fam.id}`,
      name: `${fam.name} (famille NOETIQ)`,
      description: fam.description,
      domains: FAMILY_DOMAINS[fam.id] || [fam.name],
      exerciseCount: `${familyTestCount(mode)} exercices par test (banque de ${bankSize(fam.id, mode)} exercices originaux pour le parcours ${mode === 'child' ? 'enfant' : 'adulte'})`,
      duration: `Environ ${Math.round(fam.timeLimitMin * cfg.timeFactor)} minutes maximum`,
      categories: FAMILY_CATEGORIES[fam.id] || ['batteries'],
      href: `#/test/${fam.id}`,
      linkLabel: 'Ouvrir ce test NOETIQ',
    }));
  }

  for (const p of PARCOURS) {
    const count = Object.values(p.plan)
      .reduce((s, n) => s + Math.max(1, Math.round(n * cfg.questionScale)), 0);
    const families = Object.keys(p.plan)
      .map((id) => (FAMILIES.find((f) => f.id === id) || {}).name || id);
    entries.push(noetiqEntry({
      id: `noetiq-parcours-${p.id}`,
      name: `Parcours ${p.name} (NOETIQ)`,
      description: p.description,
      domains: families,
      exerciseCount: `${count} exercices notés`,
      duration: `Environ ${Math.round(p.timeLimitMin * cfg.timeFactor)} minutes maximum`,
      categories: ['batteries'],
      href: `#/test/parcours-${p.id}`,
      linkLabel: 'Ouvrir ce parcours NOETIQ',
    }));
  }

  for (const ev of EVALUATIONS) {
    entries.push(noetiqEntry({
      id: `noetiq-${ev.id}`,
      name: `${ev.name} NOETIQ (6 domaines)`,
      description: `${ev.description} Exercices d’entraînement non notés inclus avant les exercices notés.`,
      domains: ['Raisonnement logique', 'Compréhension verbale', 'Mémoire de travail',
        'Intelligence spatiale', 'Raisonnement numérique', 'Vitesse de traitement'],
      exerciseCount: `${evaluationQuestionCount(ev, mode)} exercices notés + ${ev.practice} d’entraînement non notés`,
      duration: `Environ ${Math.round(ev.estimatedMin * cfg.timeFactor)} minutes`,
      categories: ['batteries'],
      href: `#/test/${ev.id}`,
      linkLabel: 'Ouvrir cette évaluation NOETIQ',
    }));
  }

  entries.push(noetiqEntry({
    id: 'noetiq-matrices',
    name: 'Atelier matrices originales NOETIQ',
    description: 'Matrices visuelles originales générées par NOETIQ, unicité de la bonne réponse vérifiée automatiquement. Ce ne sont ni les items Raven, ni les items Sandia.',
    domains: ['Raisonnement abstrait', 'Intelligence spatiale'],
    exerciseCount: 'Séries générées à la demande (matrices originales, banque non épuisable par génération)',
    duration: 'Selon la série choisie dans l’atelier',
    categories: ['abstrait', 'spatial'],
    href: '#/matrices',
    linkLabel: 'Ouvrir l’atelier matrices',
    resultType: 'Score brut, sans conversion en QI',
  }));
  entries.push(noetiqEntry({
    id: 'noetiq-non-verbal',
    name: 'Raisonnement non verbal NOETIQ',
    description: 'Parcours de figures et de matrices originales à consignes très courtes, analysé séparément. Réduit la dépendance au langage, sans être culturellement neutre.',
    domains: ['Raisonnement abstrait', 'Intelligence spatiale'],
    exerciseCount: 'Batterie originale assemblée à chaque passation (voir la page du parcours)',
    duration: mode === 'child' ? 'Environ 25 minutes' : 'Environ 20 minutes',
    categories: ['abstrait', 'spatial'],
    href: '#/non-verbal',
    linkLabel: 'Ouvrir le parcours non verbal',
  }));
  entries.push(noetiqEntry({
    id: 'noetiq-memoire-attention',
    name: 'Batterie Mémoire & attention NOETIQ',
    description: 'Rappel différé, attention sélective et soutenue, flexibilité : indicateurs d’entraînement originaux, pas des mesures cliniques.',
    domains: ['Mémoire de travail', 'Attention'],
    exerciseCount: 'Batterie originale assemblée à chaque passation (voir la page de la batterie)',
    duration: mode === 'child' ? 'Environ 30 minutes maximum' : 'Environ 25 minutes maximum',
    categories: ['memoire'],
    href: '#/memoire-attention',
    linkLabel: 'Ouvrir la batterie mémoire & attention',
  }));
  entries.push(noetiqEntry({
    id: 'noetiq-passation',
    name: 'Passation complète guidée NOETIQ',
    description: 'Expérience structurée en 5 phases (accueil, familiarisation, évaluation NOETIQ, clôture, rapport expert). Jamais une administration officielle WAIS/WISC.',
    domains: ['Raisonnement logique', 'Compréhension verbale', 'Mémoire de travail',
      'Intelligence spatiale', 'Raisonnement numérique', 'Vitesse de traitement'],
    exerciseCount: 'Selon l’évaluation NOETIQ choisie dans la configuration',
    duration: 'Selon l’évaluation NOETIQ choisie',
    categories: ['batteries'],
    href: '#/passation',
    linkLabel: 'Configurer la passation guidée',
  }));
  return entries;
}

/* Catégorie d'un questionnaire importé, déduite des libellés de
   domaines DÉCLARÉS dans le questionnaire (jamais devinée depuis les
   énoncés). Plusieurs familles de domaines ou aucun libellé connu :
   « Batteries complètes », sans prétendre classer le contenu. */
export function importedCategories(questionnaire) {
  const labels = [...new Set((questionnaire?.questions || [])
    .map((q) => (typeof q?.domain === 'string' ? q.domain.trim() : ''))
    .filter(Boolean))];
  const found = new Set();
  for (const label of labels) {
    const s = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/verbal|langage|vocabulaire|lecture|mot/.test(s)) found.add('verbal');
    else if (/numer|calcul|math|arithm|nombre/.test(s)) found.add('numerique');
    else if (/spatial|visuo|rotation|geometr/.test(s)) found.add('spatial');
    else if (/memoire|rappel|empan/.test(s)) found.add('memoire');
    else if (/vitesse|rapid/.test(s)) found.add('vitesse');
    else if (/abstrait|logique|matric|raisonnement|fluide|non.?verbal/.test(s)) found.add('abstrait');
  }
  if (found.size !== 1) return ['batteries'];
  return [...found];
}

function importedCatalog(questionnaires) {
  // Uniquement les questionnaires VALIDÉS (publication locale) :
  // un brouillon n'est pas un test passable et n'apparaît pas ici.
  return (Array.isArray(questionnaires) ? questionnaires : [])
    .filter((q) => q && q.status === 'valide')
    .map((q) => {
      const meta = q.metadata || {};
      const domains = [...new Set((q.questions || [])
        .map((x) => (typeof x?.domain === 'string' ? x.domain.trim() : ''))
        .filter(Boolean))];
      const ages = meta.ageMin !== null && meta.ageMin !== undefined
        || meta.ageMax !== null && meta.ageMax !== undefined
        ? `${meta.ageMin ?? '?'} à ${meta.ageMax ?? '?'} ans (tranche déclarée dans le questionnaire)`
        : 'Tranche d’âge non déclarée dans le questionnaire importé';
      return {
        id: `importe-${q.id}`,
        name: meta.name || 'Questionnaire importé (sans nom)',
        organism: meta.author || 'Auteur / organisme non renseigné',
        description: `Questionnaire importé localement par l’utilisateur (version ${meta.version || 'non renseignée'}). `
          + `Source déclarée : ${meta.source || 'non renseignée'}. `
          + 'NOETIQ ne vérifie ni son authenticité, ni les droits réels : ce n’est pas un exercice original NOETIQ.',
        domains: domains.length ? domains : ['Domaines non déclarés dans le questionnaire'],
        exerciseCount: `${(q.questions || []).length} questions`
          + ((q.practiceQuestions || []).length
            ? ` + ${q.practiceQuestions.length} question(s) d’exemple non notée(s) pour la familiarisation`
            : ''),
        duration: meta.durationMin
          ? `${meta.durationMin} minutes (durée déclarée, chronomètre de passation conforme)`
          : 'Durée non déclarée : chronomètre écoulé affiché, sans limite imposée',
        ages,
        resultType: q.normativeTable
          ? 'Score brut et pondéré ; QI uniquement lu dans la table normative importée si elle est complète et correspond à la version et à l’âge (sinon refus expliqué)'
          : 'Score brut et pondéré uniquement — aucune table normative jointe, donc aucun QI',
        scientificStatus: 'Provenance déclarée par l’utilisateur, non vérifiée par NOETIQ : statut scientifique du questionnaire d’origine inconnu de NOETIQ.',
        legalClass: 'Importé (déclaré)',
        legalLabel: `Origine importée — licence / droits déclarés : ${meta.licence || 'non renseignés'} (non vérifiés par NOETIQ)`,
        originKind: 'importe',
        originLabel: ORIGIN_LABELS.importe,
        integrated: true,
        whyNotIntegrated: null,
        categories: importedCategories(q),
        href: `#/importer/${q.id}`,
        linkLabel: 'Passer ce questionnaire importé',
        externalUrl: null,
      };
    });
}

/* Fiches documentaires : domaines, description et nombre
   d'exercices connus SANS reproduire aucun contenu protégé.
   « Non détenu » quand le nombre exact n'est pas documenté ici. */
const DOCUMENTARY_DETAILS = {
  'wais-iv': { categories: ['batteries'], domains: ['Compréhension verbale', 'Raisonnement perceptif / visuospatial', 'Mémoire de travail', 'Vitesse de traitement'], count: 'Sous-tests administrés sous licence (nombre exact non détenu par NOETIQ)', description: 'Batterie clinique pour adultes de David Wechsler, éditée par Pearson, administrée et interprétée par un professionnel qualifié.' },
  'wais-5': { categories: ['batteries'], domains: ['Compréhension verbale', 'Raisonnement visuospatial / fluide', 'Mémoire de travail', 'Vitesse de traitement'], count: 'Sous-tests administrés sous licence (nombre exact non détenu par NOETIQ)', description: 'Édition récente de la batterie clinique pour adultes de Wechsler (Pearson), réservée aux professionnels qualifiés.' },
  'wisc-v': { categories: ['batteries'], domains: ['Compréhension verbale', 'Raisonnement visuospatial / fluide', 'Mémoire de travail', 'Vitesse de traitement'], count: 'Sous-tests administrés sous licence (nombre exact non détenu par NOETIQ)', description: 'Batterie clinique pour enfants et adolescents de David Wechsler, éditée par Pearson, administrée par un professionnel qualifié.' },
  'raven-cpm': { categories: ['abstrait', 'spatial'], domains: ['Raisonnement abstrait', 'Raisonnement fluide visuel'], count: 'Items Pearson protégés (non détenus par NOETIQ)', description: 'Matrices progressives en couleur de John C. Raven pour jeunes enfants, sous licence Pearson.' },
  'raven-spm': { categories: ['abstrait', 'spatial'], domains: ['Raisonnement abstrait', 'Raisonnement fluide visuel'], count: 'Items Pearson protégés (non détenus par NOETIQ)', description: 'Matrices progressives standard de John C. Raven, sous licence Pearson.' },
  'raven-apm': { categories: ['abstrait', 'spatial'], domains: ['Raisonnement abstrait', 'Raisonnement fluide visuel'], count: 'Items Pearson protégés (non détenus par NOETIQ)', description: 'Matrices progressives avancées de John C. Raven, sous licence Pearson.' },
  'raven-2': { categories: ['abstrait', 'spatial'], domains: ['Raisonnement abstrait', 'Raisonnement fluide visuel'], count: 'Items Pearson protégés (non détenus par NOETIQ)', description: 'Version récente des matrices progressives de Raven éditée par Pearson.' },
  'mensa-iq-challenge': { categories: ['abstrait'], domains: ['Raisonnement', 'Logique', 'Puzzles'], count: '35 puzzles (annoncé par Mensa, joués sur son site)', description: 'Défi en ligne officiel de Mensa, à titre d’entraînement : il ne qualifie pas pour Mensa et ne remplace pas un test supervisé.' },
  icar60: { categories: ['batteries'], domains: ['Raisonnement', 'Capacités cognitives générales (recherche)'], count: '60 items de recherche (non détenus par NOETIQ)', description: 'Banque d’items de recherche ICAR, forme longue, en licence académique uniquement.' },
  icar16: { categories: ['batteries'], domains: ['Raisonnement', 'Capacités cognitives générales (recherche)'], count: '16 items de recherche (non détenus par NOETIQ)', description: 'Banque d’items de recherche ICAR, forme courte, en licence académique uniquement.' },
  'sandia-matrices': { categories: ['abstrait', 'spatial'], domains: ['Raisonnement abstrait', 'Raisonnement fluide visuel'], count: 'Banque de recherche (items non détenus par NOETIQ)', description: 'Banque de matrices de recherche des Sandia National Laboratories, licence BSD 3-Clause avec attribution ; NOETIQ ne détient pas ses items.' },
  'mars-ib': { categories: ['abstrait', 'spatial'], domains: ['Raisonnement matriciel', 'Raisonnement abstrait'], count: '80 items de recherche (non détenus par NOETIQ)', description: 'Banque d’items de raisonnement matriciel pour la recherche académique / non commerciale.' },
  'hagen-hmt': { categories: ['abstrait', 'spatial'], domains: ['Raisonnement matriciel', 'Raisonnement abstrait'], count: '20 items de recherche (non détenus par NOETIQ)', description: 'Test de matrices de recherche diffusé sur demande auprès de ses auteurs.' },
};

function documentaryCatalog() {
  return TEST_BANK.filter((e) => !e.integratedInNoetiq).map((entry) => {
    const detail = DOCUMENTARY_DETAILS[entry.id] || {};
    return {
      id: `documentaire-${entry.id}`,
      name: entry.officialName,
      organism: entry.author,
      description: detail.description || entry.validationStatus,
      domains: detail.domains || ['Domaines documentés dans la fiche banque de tests'],
      exerciseCount: detail.count || 'Non détenu par NOETIQ',
      duration: entry.duration,
      ages: entry.ages,
      resultType: entry.conversion,
      scientificStatus: entry.validationStatus,
      legalClass: entry.legalClass,
      legalLabel: `Classe juridique ${entry.legalClass} — ${LEGAL_CLASSES[entry.legalClass] || ''}`,
      originKind: 'documentaire',
      originLabel: ORIGIN_LABELS.documentaire,
      integrated: false,
      whyNotIntegrated: `Non intégré — pourquoi : ${entry.integrableReason}`,
      categories: detail.categories || ['batteries'],
      href: null,
      linkLabel: null,
      externalUrl: entry.externalUrl || null,
      externalLabel: entry.externalLabel || null,
    };
  });
}

/**
 * Catalogue complet « Tests authentiques ».
 * options : { mode: 'adult'|'child', importedQuestionnaires: [...] }
 * Renvoie { categories: [{...catégorie, entries}], entries, counts }.
 * Une même fiche peut figurer dans plusieurs catégories (ex.
 * raisonnement abstrait et spatial) : c'est le même test, étiqueté.
 */
export function buildAuthenticCatalog(options = {}) {
  const mode = options.mode === 'child' ? 'child' : 'adult';
  const entries = [
    ...noetiqCatalog(mode),
    ...importedCatalog(options.importedQuestionnaires),
    ...documentaryCatalog(),
  ];
  const categories = AUTHENTIC_CATEGORIES.map((cat) => ({
    ...cat,
    entries: entries.filter((e) => e.categories.includes(cat.id)),
  }));
  return {
    mode,
    entries,
    categories,
    counts: {
      total: entries.length,
      noetiq: entries.filter((e) => e.originKind === 'noetiq-original').length,
      imported: entries.filter((e) => e.originKind === 'importe').length,
      documentary: entries.filter((e) => e.originKind === 'documentaire').length,
    },
  };
}
