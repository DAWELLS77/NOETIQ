// Étape 47 — Registre documentaire des instruments cognitifs.
//
// Cadre juridique strict (rapport étape 47) :
// - WAIS / WISC / Raven (Pearson) : interdits sans licence et sans
//   professionnel qualifié. Aucun item, aucune norme copiés ici :
//   fiches descriptives seulement, orientation vers un psychologue
//   qualifié pour un bilan réel.
// - Mensa IQ Challenge : copie interdite ; seul un lien externe
//   descriptif est proposé (entraînement / divertissement, ne
//   qualifie pas pour Mensa).
// - ICAR : licence académique uniquement, interdit en application
//   publique ; pas de normes ni de QI. Items non intégrés.
// - Sandia Matrices : BSD 3-Clause, utilisable avec attribution et
//   sans endossement, mais NOETIQ ne détient PAS leurs items. La
//   banque affichée dans NOETIQ est originale et expérimentale ;
//   Sandia n'est que documenté, avec attribution et lien DOI.
// - MaRs-IB : usage académique / non commercial, confirmation
//   écrite requise. Emplacement préparé, items NON intégrés.
// - Hagen (HMT) : recherche, sur demande. Items non intégrés.
//
// Aucune donnée inventée : âges et durées viennent du rapport
// étape 47 ; quand le rapport ne tranche pas, le champ le dit
// (« selon la version », « selon le protocole ») au lieu d'inventer.
//
// Classes juridiques (legalClass, A-E) — grille du rapport étape 47 :
//   A — utilisation autorisée sans licence supplémentaire
//       (contenu original NOETIQ).
//   B — utilisation possible sous conditions (licence déjà accordée
//       mais conditionnelle, ou permission à obtenir).
//   C — licence commerciale / autorisation nécessaire.
//   D — réservé recherche académique ou professionnels qualifiés.
//   E — utilisation interdite dans NOETIQ (app publique non
//       supervisée) ; fiche documentaire ou lien externe seulement.

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export const LEGAL_CLASSES = deepFreeze({
  A: 'Utilisation autorisée sans licence supplémentaire (contenu original NOETIQ)',
  B: 'Utilisation possible sous conditions (licence conditionnelle ou permission à obtenir)',
  C: 'Licence commerciale / autorisation nécessaire',
  D: 'Réservé recherche académique ou professionnels qualifiés',
  E: 'Utilisation interdite dans NOETIQ — fiche documentaire ou lien externe uniquement',
});

export const CATEGORY_LABELS = deepFreeze({
  'psychometrique-autorise': 'Psychométrique autorisé (professionnel qualifié)',
  'experimental-noetiq': 'Expérimental NOETIQ',
  'entrainement': 'Entraînement',
  'sans-conversion-qi': 'Sans conversion en QI',
  'documentaire-non-integre': 'Documentaire — non intégré',
});

/* Les 4 catégories de résultats et leur notation / affichage propres.
   La 5e catégorie du registre (« documentaire-non-integre ») ne
   produit aucun résultat dans NOETIQ : elle n'a donc pas d'entrée
   ici, seulement des fiches descriptives. */
export const RESULT_CATEGORIES = deepFreeze({
  'psychometrique-autorise': {
    label: CATEGORY_LABELS['psychometrique-autorise'],
    notation: 'QI validé et scores standardisés, calculés avec les normes officielles de l’éditeur.',
    display: 'Affiché uniquement dans le compte rendu du professionnel qualifié qui a administré le test sous licence. NOETIQ n’affiche jamais ce type de résultat.',
    inNoetiq: 'Aucun instrument de cette catégorie n’est intégré à NOETIQ.',
  },
  'experimental-noetiq': {
    label: CATEGORY_LABELS['experimental-noetiq'],
    notation: 'Indice expérimental NOETIQ de 0 à 100, propre à l’application.',
    display: 'Affiché comme « indice expérimental (pas un QI) », sans norme, sans percentile et sans équivalence avec un QI clinique.',
    inNoetiq: 'Évaluations et matrices originales NOETIQ.',
  },
  'entrainement': {
    label: CATEGORY_LABELS['entrainement'],
    notation: 'Score brut d’exercice et progression personnelle dans le temps.',
    display: 'Affiché comme entraînement / divertissement : aucune interprétation psychométrique, aucune qualification.',
    inNoetiq: 'Entraînement NOETIQ ; lien externe Mensa IQ Challenge (score affiché par Mensa, pas par NOETIQ).',
  },
  'sans-conversion-qi': {
    label: CATEGORY_LABELS['sans-conversion-qi'],
    notation: 'Score brut (réussites / total, éventuellement en pourcentage), sans conversion.',
    display: 'Affiché tel quel, avec la mention explicite qu’il ne se convertit pas en QI et ne se compare pas à une norme.',
    inNoetiq: 'Matrices originales NOETIQ présentées en score brut ; Sandia Matrices seulement documenté.',
  },
});

/* Distinction à ne jamais brouiller dans l’interface. */
export const RESULT_TYPE_DISTINCTION = deepFreeze([
  {
    id: 'qi-valide',
    label: 'QI validé',
    definition: 'Score standardisé issu d’un test psychométrique officiel (par exemple WAIS ou WISC), administré sous licence par un professionnel qualifié et interprété avec ses normes. NOETIQ n’en produit aucun.',
  },
  {
    id: 'estimation-experimentale',
    label: 'Estimation expérimentale',
    definition: 'Indice expérimental NOETIQ de 0 à 100, calculé par l’application à partir d’exercices originaux. Ce n’est ni un QI, ni un score clinique, ni un percentile : aucune norme validée ne le soutient à ce jour.',
  },
  {
    id: 'score-brut',
    label: 'Score brut',
    definition: 'Nombre de réussites (ou pourcentage) sur un exercice ou une banque d’items, sans conversion en QI ni comparaison à une population de référence.',
  },
]);

export const INSTRUMENTS = deepFreeze([
  {
    id: 'noetiq-evaluations',
    name: 'Évaluations NOETIQ (expérimentales)',
    category: 'experimental-noetiq',
    origin: 'Exercices originaux NOETIQ, inspirés des grands domaines cognitifs (raisonnement, mémoire, vitesse, langage) sans reprendre aucun item propriétaire.',
    abilities: ['Raisonnement', 'Mémoire', 'Vitesse de traitement', 'Langage'],
    ages: 'Parcours adulte et enfant existants dans NOETIQ (aucune norme d’âge validée)',
    duration: 'Selon le test choisi dans NOETIQ',
    validationStatus: 'Expérimental : aucune norme validée, aucun étalonnage clinique à ce jour.',
    conditions: 'Utilisation libre dans NOETIQ, à titre d’estimation expérimentale et d’auto-observation.',
    resultType: 'Indice expérimental 0-100 (pas un QI)',
    legalClass: 'A',
    integrated: true,
    internalUrl: '#/tests',
    internalLabel: 'Ouvrir les tests NOETIQ',
  },
  {
    id: 'noetiq-matrices-originales',
    name: 'Matrices originales NOETIQ',
    category: 'sans-conversion-qi',
    origin: 'Banque de matrices visuelles originale NOETIQ, inspirée du format générique des matrices progressives — ce ne sont ni les items Raven, ni les items Sandia.',
    abilities: ['Raisonnement non verbal', 'Raisonnement fluide visuel'],
    ages: 'Parcours adulte et enfant existants dans NOETIQ (aucune norme d’âge validée)',
    duration: 'Selon l’atelier matrices ou le parcours non verbal',
    validationStatus: 'Expérimental : banque originale clairement étiquetée comme telle, sans norme ni conversion en QI.',
    conditions: 'Utilisation libre dans NOETIQ ; résultat en score brut / indice expérimental uniquement.',
    resultType: 'Score brut, sans conversion en QI',
    legalClass: 'A',
    integrated: true,
    internalUrl: '#/matrices',
    internalLabel: 'Ouvrir l’atelier matrices',
    internalLinks: [
      { url: '#/matrices', label: 'Atelier matrices' },
      { url: '#/non-verbal', label: 'Raisonnement non verbal' },
    ],
  },
  {
    id: 'noetiq-entrainement',
    name: 'Entraînement NOETIQ',
    category: 'entrainement',
    origin: 'Exercices d’entraînement originaux NOETIQ, avec corrections immédiates.',
    abilities: ['Raisonnement', 'Mémoire', 'Attention', 'Vitesse'],
    ages: 'Parcours adulte et enfant existants dans NOETIQ',
    duration: 'Séances courtes, selon l’exercice choisi',
    validationStatus: 'Entraînement : aucune prétention psychométrique, aucune norme.',
    conditions: 'Utilisation libre dans NOETIQ, pour s’exercer et suivre sa propre progression.',
    resultType: 'Score brut d’exercice et progression personnelle',
    legalClass: 'A',
    integrated: true,
    internalUrl: '#/entrainement',
    internalLabel: 'Ouvrir l’entraînement NOETIQ',
  },
  {
    id: 'sandia-matrices',
    name: 'Sandia Matrices',
    category: 'sans-conversion-qi',
    origin: 'Banque de matrices de recherche publiée par Matzen et ses collègues (Sandia National Laboratories), diffusée sous licence BSD 3-Clause.',
    abilities: ['Raisonnement non verbal', 'Raisonnement fluide visuel'],
    ages: 'Banque de recherche (âges selon le protocole d’étude)',
    duration: 'Selon le protocole de recherche',
    validationStatus: 'Instrument de recherche documenté ; NOETIQ ne détient pas ses items et n’en affiche aucun résultat.',
    conditions: 'Licence BSD 3-Clause : réutilisation possible avec attribution et sans endossement. En attendant de détenir les items, NOETIQ propose sa propre banque originale, étiquetée expérimentale.',
    resultType: 'Score brut de recherche, sans conversion en QI dans NOETIQ',
    legalClass: 'B',
    integrated: false,
    attribution: 'Matzen, L. E., et al. (2010). Sandia Matrices — licence BSD 3-Clause, attribution requise, aucun endossement.',
    externalUrl: 'https://doi.org/10.3758/BRM.42.2.525',
    externalLabel: 'Publication de référence (DOI)',
    internalUrl: '#/matrices',
    internalLabel: 'Voir les matrices originales NOETIQ (expérimentales)',
  },
  {
    id: 'mensa-iq-challenge',
    name: 'Mensa IQ Challenge',
    category: 'entrainement',
    origin: 'Défi en ligne officiel de Mensa, proposé par l’organisation sur son propre site.',
    abilities: ['Raisonnement', 'Logique', 'Puzzles'],
    ages: '16 ans et plus',
    duration: '35 puzzles en 25 minutes',
    validationStatus: 'Entraînement / divertissement : ce défi ne qualifie pas pour Mensa et ne remplace pas un test officiel.',
    conditions: 'Lien externe descriptif uniquement : aucune copie des puzzles dans NOETIQ, le défi se joue sur le site de Mensa.',
    resultType: 'Score affiché par Mensa, à titre d’entraînement (pas repris par NOETIQ)',
    legalClass: 'E',
    integrated: false,
    externalUrl: 'https://www.mensa.org/mensa-iq-challenge',
    externalLabel: 'Jouer au Mensa IQ Challenge (site externe)',
  },
  {
    id: 'wais',
    name: 'WAIS (échelle d’intelligence de Wechsler pour adultes)',
    category: 'documentaire-non-integre',
    origin: 'Test psychométrique clinique de David Wechsler, édité par Pearson.',
    abilities: ['Compréhension verbale', 'Raisonnement perceptif / visuospatial', 'Mémoire de travail', 'Vitesse de traitement'],
    ages: '16 à 90 ans',
    duration: '45 à 90 minutes',
    validationStatus: 'Test clinique validé et normé — mais uniquement sous licence, administré et interprété par un professionnel qualifié.',
    conditions: 'Non intégré à NOETIQ : interdit sans licence Pearson et sans professionnel qualifié. Aucun item ni aucune norme copiés ; fiche descriptive seulement.',
    resultType: 'QI validé et indices standardisés, dans le compte rendu du professionnel (jamais dans NOETIQ)',
    legalClass: 'E',
    integrated: false,
    referral: 'Pour un bilan réel : psychologue qualifié.',
  },
  {
    id: 'wisc',
    name: 'WISC (échelle d’intelligence de Wechsler pour enfants)',
    category: 'documentaire-non-integre',
    origin: 'Test psychométrique clinique de David Wechsler pour enfants et adolescents, édité par Pearson.',
    abilities: ['Compréhension verbale', 'Raisonnement visuospatial / fluide', 'Mémoire de travail', 'Vitesse de traitement'],
    ages: '6 ans à 16 ans 11 mois',
    duration: 'Environ 60 minutes',
    validationStatus: 'Test clinique validé et normé — mais uniquement sous licence, administré et interprété par un professionnel qualifié.',
    conditions: 'Non intégré à NOETIQ : interdit sans licence Pearson et sans professionnel qualifié. Aucun item ni aucune norme copiés ; fiche descriptive seulement.',
    resultType: 'QI validé et indices standardisés, dans le compte rendu du professionnel (jamais dans NOETIQ)',
    legalClass: 'E',
    integrated: false,
    referral: 'Pour un bilan réel : psychologue qualifié.',
  },
  {
    id: 'raven',
    name: 'Matrices progressives de Raven',
    category: 'documentaire-non-integre',
    origin: 'Test de matrices progressives de John C. Raven, édité par Pearson.',
    abilities: ['Raisonnement non verbal', 'Raisonnement fluide'],
    ages: 'Selon la version',
    duration: 'Selon la version',
    validationStatus: 'Test psychométrique validé et normé selon la version — mais uniquement sous licence et avec un professionnel qualifié.',
    conditions: 'Non intégré à NOETIQ : interdit sans licence Pearson et sans professionnel qualifié. Les matrices NOETIQ sont originales et ne reprennent aucun item Raven.',
    resultType: 'Score standardisé selon la version, interprété par le professionnel (jamais dans NOETIQ)',
    legalClass: 'E',
    integrated: false,
    referral: 'Pour un bilan réel : psychologue qualifié.',
  },
  {
    id: 'icar',
    name: 'ICAR (International Cognitive Ability Resource)',
    category: 'documentaire-non-integre',
    origin: 'Banque d’items de recherche en accès académique (formes de 60 et de 16 items).',
    abilities: ['Raisonnement', 'Capacités cognitives générales (recherche)'],
    ages: 'Selon le protocole de recherche',
    duration: 'Selon la forme utilisée (60 ou 16 items, recherche)',
    validationStatus: 'Instrument de recherche : pas de normes publiques ni de QI ; licence académique uniquement.',
    conditions: 'Non intégré à NOETIQ : interdit dans une application publique. Fiche descriptive seulement, aucun item repris.',
    resultType: 'Score brut de recherche, sans normes ni QI',
    legalClass: 'D',
    integrated: false,
  },
  {
    id: 'mars-ib',
    name: 'MaRs-IB',
    category: 'documentaire-non-integre',
    origin: 'Banque d’items de raisonnement matriciel destinée à la recherche académique / non commerciale (80 items).',
    abilities: ['Raisonnement matriciel', 'Raisonnement non verbal'],
    ages: '11 à 33 ans dans les échantillons étudiés',
    duration: '80 items (durée selon le protocole)',
    validationStatus: 'Instrument de recherche : confirmation écrite requise avant tout usage ; aucune norme publique reprise ici.',
    conditions: 'Emplacement préparé dans ce registre, items NON intégrés : usage académique / non commercial seulement, après confirmation écrite des auteurs.',
    resultType: 'Score brut de recherche, sans conversion en QI dans NOETIQ',
    legalClass: 'B',
    integrated: false,
  },
  {
    id: 'hagen-hmt',
    name: 'Hagen (HMT)',
    category: 'documentaire-non-integre',
    origin: 'Test de matrices de recherche (20 items), diffusé sur demande auprès de ses auteurs.',
    abilities: ['Raisonnement matriciel', 'Raisonnement non verbal'],
    ages: 'Adultes (recherche)',
    duration: '20 items, environ 25 minutes',
    validationStatus: 'Instrument de recherche, accès sur demande ; aucune norme publique reprise ici.',
    conditions: 'Non intégré à NOETIQ : items obtenus uniquement sur demande pour la recherche. Fiche descriptive seulement.',
    resultType: 'Score brut de recherche, sans conversion en QI dans NOETIQ',
    legalClass: 'D',
    integrated: false,
  },
]);
