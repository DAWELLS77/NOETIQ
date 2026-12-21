# NOETIQ — Instruments psychométriques : synthèse juridique et décisions (étapes 47-50)

Date : 21 décembre 2026. Source : rapport de recherche documentaire de
l'étape 47 (recherche du 21 décembre 2026, sources officielles Pearson,
Mensa International, projet ICAR, publications des banques ouvertes).
Ce document n'est pas un avis juridique formel ; une validation par un
juriste du pays d'hébergement/diffusion reste recommandée avant tout
lancement commercial (NOETIQ est gratuit et non commercial).

Règle centrale : « gratuit sur Internet », « ancien » ou « très répandu »
ne signifie jamais libre de droits. Items, consignes, normes, algorithmes
de cotation et marques sont protégés séparément.

## Classification

A = autorisé sans licence supplémentaire · B = possible sous conditions ·
C = licence commerciale/autorisation nécessaire · D = réservé recherche
académique ou professionnels qualifiés · E = interdit dans NOETIQ
(application web publique, gratuite, non supervisée).

| Instrument | Classe NOETIQ | Décision dans NOETIQ |
|---|---|---|
| WAIS-IV / WAIS-5 (Pearson) | E (C+D) | Fiche documentaire seulement. Aucun item, consigne, norme ou nom de produit. Orientation vers un psychologue qualifié. |
| WISC-V (Pearson) | E (C+D) | Idem. WISC-6 non publié au 21/12/2026. |
| Raven CPM/SPM/APM/SPM+/Raven's 2 (Pearson) | E (C+D) | Fiche documentaire. Le format générique « matrice à compléter » est utilisé avec des items originaux NOETIQ, jamais présentés comme Raven. |
| Mensa IQ Challenge | E copie/marque ; lien externe OK | Lien externe descriptif vers le test officiel, mention « entraînement/divertissement, ne qualifie pas pour Mensa ». Aucun item, logo ni partenariat implicite. |
| ICAR (ICAR60/16) | D → E en app publique | Fiche documentaire. Scientific Use License, usage académique uniquement, pas de normes, pas de QI. Aucun item intégré. |
| Sandia Matrices (Matzen et al., 2010) | B (BSD 3-Clause) | Documenté avec attribution (voir ci-dessous). Les items Sandia ne sont pas intégrés tant que la banque n'a pas été récupérée et vérifiée depuis le dépôt officiel ; les matrices jouables de NOETIQ sont originales et étiquetées expérimentales. |
| MaRs-IB (Chierchia et al., 2019) | B conditionnel | Emplacement préparé, items NON intégrés : usage académique/non commercial, confirmation écrite des titulaires requise avant tout usage public. Pas un test de QI, pas de normes. |
| Hagen Matrices Test (HMT) | D/B | Fiche documentaire. Recherche non commerciale sur demande à l'auteur, pas de diagnostic individuel. Items non intégrés. |

## Attribution Sandia (BSD 3-Clause)

Sandia Matrices — Matzen, Benz, Dixon, Posey, Kroger & Speed (2010),
*Behavior Research Methods*, 42(2), 525-541. DOI : 10.3758/BRM.42.2.525.
Logiciel/items © 2010 Sandia Corporation, sous licence BSD 3-Clause :
redistribution et utilisation permises avec conservation de l'avis de
copyright, des conditions et de la décharge de responsabilité ; le nom
Sandia et ceux des contributeurs ne doivent pas servir à endosser un
produit sans permission écrite préalable. NOETIQ cite Sandia à titre
d'attribution factuelle uniquement, sans endossement, et n'appelle
jamais ses matrices « Raven ».

## Notation : aucun QI sans normes validées (étape 48)

- Trois statuts de résultat, jamais mélangés : « QI standardisé validé »
  (uniquement si normes validées + population normative documentée +
  version + tranche d'âge + échelle QI déclarée — jamais le cas
  aujourd'hui), « Estimation expérimentale » (indice 0-100 NOETIQ),
  « Score cognitif brut » (comptages observés).
- Aucune conversion arbitraire, aucun percentile/norme inventé, aucune
  norme américaine/européenne/française appliquée à Haïti : aucun
  étalonnage haïtien ou caribéen représentatif n'a été trouvé pour les
  instruments examinés.
- Le moteur (`js/scoring-engine.js`) enveloppe l'architecture existante
  (`js/psychometrics.js`) : standardisé/percentile/intervalle de
  confiance = null + raison tant qu'une table de normes au statut
  « Validé selon un protocole documenté » n'est pas importée. De
  nouvelles normes s'ajoutent par import de table, sans modifier le
  moteur.

## Validation scientifique (étape 50)

Infrastructure seulement, jamais une validation acquise : collecte
minimale, consentie et anonymisée (export pilote existant, aucun envoi
automatique), analyses prévues (distribution, difficulté,
discrimination, fidélité, cohérence interne, distracteurs, différences
de groupes, biais, test-retest) présentées avec « non calculable »
quand les données manquent. Un échantillon volontaire d'utilisateurs
Internet n'est pas une population normative. Architecture préparée pour
de futurs échantillons francophones/caribéens stratifiés (âge, sexe,
scolarisation, région, langue français/créole).

## Formulation dans l'application

« NOETIQ propose des exercices de raisonnement à but éducatif et de
découverte. Les scores sont des résultats bruts et des estimations
expérimentales, obtenus sans supervision ; ils ne constituent ni un
quotient intellectuel clinique, ni un diagnostic, et ne sont
comparables ni à la WAIS, ni au WISC, ni aux matrices de Raven, ni aux
tests Mensa. Pour un bilan cognitif, consultez un psychologue
qualifié. »

## Sources principales

- Pearson, politiques légales et qualifications :
  https://www.pearsonassessments.com/footer/legal-policies.html
- Mensa IQ Challenge (officiel) : https://www.mensa.org/mensa-iq-challenge
- ICAR, Condon & Revelle (2014), *Intelligence* 43, 52-64,
  DOI 10.1016/j.intell.2014.01.004 ; conditions actuelles :
  https://sms.statistik.tu-dortmund.de/en/research/projects/completed-research-projects/international-cognitive-ability-resource-icar/
- Sandia Matrices, Matzen et al. (2010), DOI 10.3758/BRM.42.2.525
- MaRs-IB, Chierchia et al. (2019), *Royal Society Open Science* 6(10),
  190232, DOI 10.1098/rsos.190232
- Hagen Matrices Test, documentation ZIS/GESIS : https://access.gesis.org/zis/655
