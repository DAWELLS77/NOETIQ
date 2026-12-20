# NOETIQ — Protocole d'étude pilote

**Statut : protocole v1, à appliquer tel quel ou à amender AVANT le premier
participant, pas pendant.** Ce document décrit une étude pilote réaliste pour
un développeur solo, en Haïti, sur téléphone Android, sans budget : calibrer
les exercices et vérifier la faisabilité, avec les outils déjà présents dans
l'application. Il ne produit ni normes cliniques, ni QI, ni diagnostic — et il
dit explicitement ce qu'il ne peut pas établir.

Documents de référence : `README.md`, `ARCHITECTURE.md`, `VALIDATION.md`,
`AUDIT.md` (§8, architecture de validation future). Ce protocole est la mise
en œuvre concrète de la « Phase 1 » et du début de la « Phase 2 » de
`AUDIT.md` §8, adaptée aux outils réels livrés aux étapes 1-46.

---

## 0. Résumé décisionnel (lire ceci en premier)

| Décision | Choix recommandé |
|---|---|
| Objectif | Faisabilité + calibration d'un **sous-ensemble** d'exercices. Pas de normes, pas de QI. |
| Phase 1 (faisabilité) | 12 à 20 participants, en présentiel observé, **Passation complète** (`#/passation`), configuration **Standard — réponses modifiables**. |
| Phase 2 (calibration) | Cible **120 adultes** (30 par forme A/B/C/D), minimum viable 80 (20 par forme) ; **Formes parallèles A-D** (`#/formes`), **Évaluation standard**, rotation équilibrée. Volet enfant séparé (80-120) seulement si un accès école/familles avec accord parental est réaliste. |
| Test-retest | Sous-groupe volontaire de ~30 participants de la phase 2, forme différente, 14 à 56 jours après (idéal 28, selon le protocole intégré à l'app). |
| Collecte | **Hybride** : présentiel sur ton téléphone en phase 1 ; à distance sur le téléphone du participant en phase 2, via l'**export anonymisé pour étude pilote** (page **Gestion des données**, `#/donnees`), fichier JSON transmis manuellement (WhatsApp ou partage de proximité). |
| Gel | Version de banque figée pendant chaque phase (actuellement `2026-12-20-ht-spatial`, champ `ITEM_BANK_VERSION` dans `js/questions.js` — à re-vérifier au lancement). Aucune modification d'exercice entre le premier et le dernier participant d'une phase, sauf bug critique (voir §9.4). |
| Analyse | Page **Statistiques des exercices** (`#/statistiques`) pour les données accumulées sur un même appareil ; script de fusion externe (annexe E) pour les exports reçus à distance. Mêmes seuils que le code (§9.1). |
| Restitution | Le participant voit son rapport dans l'app ; on lui explique ce que l'indice expérimental 0-100 est et n'est pas (script §11.2). Aucune restitution « diagnostique », aucun classement. |

Trois limites d'outils vérifiées dans le code, qui structurent tout le
protocole (détail §8.4) :

1. **L'export pilote ne contient pas les réponses données** (`given`/
   `expected`/choix exclus par construction, `js/pilot-export.js`) :
   l'analyse des **distracteurs** est donc impossible à partir des seuls
   exports à distance. Elle n'est possible que sur les données accumulées
   sur un appareil (page Statistiques des exercices, qui lit l'historique
   local avec réponses et choix proposés).
2. **L'export pilote ne contient ni la forme (A-D), ni la version de
   banque, ni le journal de session, ni les réglages d'accessibilité** :
   ces informations doivent être notées dans ta grille de suivi (annexe C),
   reliées au participant par un code, jamais par un nom.
3. **L'app ne sait pas importer/fusionner les exports de plusieurs
   participants** : la page Statistiques des exercices ne lit que
   l'historique de l'appareil courant. À distance, la fusion se fait hors
   app (tableur ou petit script, annexe E) en répliquant les formules et
   seuils de `js/item-stats.js`.

---

## 1. Objectifs : ce que le pilote peut et ne peut pas établir

### 1.1 Objectifs

1. **Faisabilité** : des personnes réelles, sur des téléphones réels, en
   Haïti, comprennent-elles les consignes ? Combien de temps prend
   réellement l'évaluation standard ? Où abandonnent-elles, où bloquent-
   elles, quels problèmes techniques surviennent (écran, batterie,
   coupures, installation PWA, hors ligne) ?
2. **Calibration d'items** : pour les exercices effectivement présentés,
   mesurer la difficulté observée (taux de réussite), la discrimination
   (lien entre réussir l'exercice et réussir le reste de la session), les
   temps de réponse, les abandons et — quand les données le permettent —
   le comportement des distracteurs et les écarts enfant/adulte (DIF).
   Repérer les exercices trop faciles, trop difficiles, ambigus ou
   probablement erronés, puis décider : conserver, réviser, reclasser de
   niveau, retirer temporairement.
3. **Ordres de grandeur de fidélité** : écart moyen entre deux formes
   différentes à quelques semaines d'intervalle (test-retest descriptif),
   pour savoir si les scores bougent beaucoup d'une passation à l'autre.
4. **Préparer la suite** : savoir quels effectifs, quels partenariats
   (école, association, université) et quels outils manquent pour une
   validation plus sérieuse (§11.4).

### 1.2 Ce que le pilote ne peut PAS établir

- **Aucune norme** : un échantillon de convenance de 100-200 personnes ne
  représente ni Haïti, ni une tranche d'âge. Les moyennes observées ne
  doivent **jamais** être importées dans l'app comme table de normes
  (`js/psychometrics.js` : seul le statut « Validé selon un protocole
  documenté » autorise scores standardisés et percentiles ; les données du
  pilote relèvent au mieux du statut « Expérimental » et ne doivent pas
  être présentées comme des normes, même « provisoires »).
- **Aucun QI, aucun percentile, aucun diagnostic**, individuel ou collectif.
- **Aucune équivalence des formes A-D** : le pilote peut signaler un écart
  moyen important entre formes, pas prouver qu'elles sont interchangeables
  (l'app le dit elle-même : « formes non démontrées équivalentes »).
- **Aucune validité** au sens psychométrique : sans comparaison à un
  instrument validé administré par un professionnel, on ne sait pas ce que
  NOETIQ mesure par rapport à quoi que ce soit d'externe.
- **Aucune calibration de la banque entière** : la banque compte 417
  définitions (221 accessibles en mode enfant). Les 4 formes de
  l'évaluation standard couvrent, mesuré dans le code, **96 définitions
  distinctes en adulte et 72 en enfant** (définitions fixes jamais
  partagées entre formes ; les définitions générées produisent des
  instances différentes selon la forme). Le pilote calibre donc environ
  un quart de la banque adulte. Les autres exercices restent non calibrés
  tant qu'une vague ultérieure ne les couvre pas (§9.4).
- **Aucune conclusion sur un groupe** (enfants, filles/garçons, urbain/
  rural…) : les effectifs par sous-groupe seront trop petits et non
  représentatifs. Le DIF enfant/adulte, quand il est calculable, est une
  piste de relecture d'exercice, pas une preuve de biais ni de son absence.

### 1.3 Critères de réussite du pilote (à fixer avant de commencer)

Le pilote est réussi si, à la fin :

- [ ] la durée réelle médiane de l'évaluation standard est connue
      (adulte et enfant séparément) et les consignes ne produisent plus
      de blocage récurrent ;
- [ ] au moins 80 participants adultes ont une session complète exploitable
      (cible 120), répartis à ±20 % près entre les 4 formes ;
- [ ] chaque exercice couvert a une décision écrite (conserver / réviser /
      reclasser / retirer / retester) fondée sur les critères du §9.3 ;
- [ ] les exercices signalés « erreur possible » ont tous été relus
      humainement ;
- [ ] un rapport court (`PILOTE-RESULTATS.md`, suggéré) publie effectifs,
      limites et décisions, sans aucun chiffre présenté comme une norme.

---

## 2. Outils réels de l'app utilisés par ce protocole

Noms exacts tels qu'ils apparaissent dans l'interface (vérifiés dans le
code, étapes 1-46) :

| Outil | Où | Usage dans le pilote |
|---|---|---|
| **Passation complète** (titre de page « Passation guidée ») | Menu, `#/passation` | Phase 1 : 5 phases (accueil + vérification technique, familiarisation + compréhension des consignes, évaluation, clôture avec vérification de complétude, rapport). 6 configurations : Courte / Standard / Approfondie × réponses modifiables / verrouillées. |
| **Formes parallèles A-D** | Via **À propos** (`#/apropos`), `#/formes` | Phase 2 : lancer l'évaluation standard en forme A, B, C ou D (mode de difficulté Standard imposé), rotation suggérée, équilibre du plan, protocole test-retest intégré (délai recommandé 14-56 jours, idéal 28). |
| **Examinateur** | Via **À propos**, `#/examinateur` | Option présentiel : préparer une session sous pseudonyme, annoter des observations, exports JSON/CSV de session. Rôle déclaratif local, pas un contrôle d'accès. |
| **Statistiques des exercices** | Via **À propos**, `#/statistiques` | Analyse des passations **de l'appareil courant** : réussite, temps médian, abandon, distribution des réponses, discrimination, distracteurs, comparaison enfant/adulte, DIF, signalements. Exports anonymisés `noetiq-statistiques-items.json` / `.csv` (agrégats par exercice). |
| **Gestion des données** | Pied de page / Profil / Paramètres, `#/donnees` | Section « Export anonymisé pour étude pilote (optionnel) » : case « Je consens explicitement à l'export anonymisé pour étude pilote », bouton « Télécharger l'export anonymisé », fichier `noetiq-export-pilote-anonyme-AAAA-MM.json`. Aussi : sauvegarde complète JSON et suppression totale. |
| **Comportement & conditions** | Menu, `#/comportement` | Journal technique de session et statut : « Session normale », « Session partiellement perturbée », « Session interrompue », « Session techniquement invalide », « Conditions non enregistrées ». Contrôle qualité (§7.5). |
| **Profil** | Menu, `#/profil` | Mode Adulte/Enfant et tranche d'âge à régler **avant** la passation (l'export pilote reprend la tranche du profil, sinon `null`). Tranches adulte : 16-17, 18-24, 25-34, 35-44, 45-54, 55-64, 65 ans et +. Tranches enfant : 6-7, 8-9, 10-11, 12-13, 14-15 ans. |
| **Paramètres** | Menu, `#/parametres` | Réglages à standardiser (§7.2) : thème, taille du texte, contraste, consignes simplifiées, chronomètre affiché, enregistrement du journal (activé par défaut). |
| **Confidentialité** | Pied de page, `#/confidentialite` | À montrer au participant qui demande où vont ses données : tout est local, en clair dans le navigateur, aucun serveur, aucun traceur. |

Évaluations (dans `js/config.js`) :

| Évaluation | Exercices notés (adulte / enfant) | Durée estimée | Limite | Entraînement non noté |
|---|---|---|---|---|
| Évaluation courte | 12 (2/domaine) / 6 (1/domaine) | ~15 min | 18 min | 2 |
| **Évaluation standard** | **24 (4/domaine) / 18 (3/domaine)** | **~35 min** | **40 min** | 2 |
| Évaluation approfondie | 42 (7/domaine) / 30 (5/domaine) | ~65 min | 75 min | 3 |

Six domaines : Logique, Verbal, Spatial, Numérique, Mémoire, Vitesse.
Mode enfant : niveaux Facile/Intermédiaire seulement, durées ×1,5,
nombre de questions réduit (×0,7). Mode adulte : Facile à Expert.

**Choix du protocole : l'évaluation standard.** La courte (2 exercices par
domaine en adulte, 1 en enfant) donne des scores de domaine trop grossiers
(pas de 50 points) et couvre moins d'exercices par participant ; l'approfondie
(~65 min annoncées, davantage en réel avec consentement et installation)
provoquera abandons et fatigue, surtout sur téléphone et sans compensation.
La standard est le compromis faisabilité/couverture — et c'est celle dont la
durée réelle doit être mesurée en phase 1 avant de promettre quoi que ce soit
aux participants de la phase 2.

**Passation complète et formes parallèles ne se combinent pas** dans un même
lancement : la passation complète tire les exercices librement (sélection
pondérée anti-répétition) avec ses 5 phases ; les formes parallèles lancent
directement l'évaluation en forme fixe A-D, difficulté Standard, avec
l'entraînement non noté intégré à l'évaluation mais sans les phases
d'accueil/clôture. D'où le découpage : phase 1 = passation complète
(faisabilité du parcours guidé), phase 2 = formes (contrôle du nombre de
présentations par exercice). Les consignes externes du §7.3 compensent
l'absence de phases guidées en phase 2.

---

## 3. Phases et effectifs justifiés

### 3.1 Le raisonnement en une page

Trois quantités gouvernent tout :

1. **Présentations par exercice.** Avec les formes, un exercice de la forme
   B n'est vu que par les participants affectés à la forme B. Donc :
   *présentations par exercice = participants par forme*. 120 adultes en
   rotation équilibrée = 30 présentations pour chacun des 96 exercices
   couverts. En tirage libre (passation complète), les présentations se
   dispersent sur toute la banque et aucun exercice n'atteint un effectif
   utile : c'est pour cela que la calibration passe par les formes.
2. **Précision d'un taux de réussite.** L'erreur-type maximale d'une
   proportion vaut √(0,25/n) : n=10 → ±16 points ; n=20 → ±11 points ;
   n=30 → ±9 points ; n=50 → ±7 points ; n=100 → ±5 points. Un exercice
   réussi à 60 % sur n=30 peut donc plausiblement valoir 45-75 % dans une
   population comparable. Les décisions du §9.3 en tiennent compte : on ne
   retire pas un exercice sur un taux seul à petit n.
3. **Précision d'une discrimination** (corrélation point-bisériale entre
   réussite à l'exercice et score du reste de la session, formule de
   `js/item-stats.js`). Son erreur-type est de l'ordre de 1/√(n-3) :
   n=10 → ~0,38 ; n=30 → ~0,19 ; n=100 → ~0,10. À n=30, distinguer
   r=0,10 de r=0,35 est impossible ; on ne peut repérer que les cas
   grossiers (r nettement négatif, r proche de zéro répété).

Les seuils du code sont des **minimums d'affichage**, pas des garanties de
précision (§9.1) : signalements à partir de 5 présentations, discrimination
calculée à partir de 10 paires, comparaison enfant/adulte à partir de
20 par groupe, DIF à partir de 30 par groupe. Le protocole vise au-dessus.

### 3.2 Phase 0 — Préparation (sans participants, ~1 semaine)

- Tester le parcours complet sur ton propre téléphone (Galaxy A15) : 
  installation PWA, mode avion après premier chargement, passation
  complète standard, forme A standard, export pilote, page Statistiques.
- Faire passer le protocole à 2 proches **non comptés** dans les effectifs,
  en chronométrant tout (consentement → fichier reçu) et en notant chaque
  hésitation. Corriger les textes de consignes et de recrutement.
- Figer : version de banque, textes de consentement (§6), grille de suivi
  (annexe C), règles d'inclusion/exclusion des sessions (§7.5) et critères
  de décision (§9.3). Les écrire avant, c'est ce qui distingue un pilote
  d'une accumulation d'anecdotes.
- Relire humainement un échantillon d'exercices verbaux/situations des
  formes A-D standard (la relecture humaine reste recommandée dans
  `VALIDATION.md`) : un exercice manifestement fautif se corrige **avant**
  le gel, pas après 30 passations.

### 3.3 Phase 1 — Faisabilité (12 à 20 participants, présentiel)

**Effectif** : cible 16 (par exemple 10 adultes, 6 mineurs avec parent),
minimum 12, maximum utile ~20. Justification : un problème qui touche
15 % des participants a ~93 % de chances d'apparaître au moins une fois
sur 16 personnes (1 - 0,85¹⁶) ; un problème qui touche 30 % des gens
apparaît quasi sûrement dès 10 personnes. Au-delà de 20, on n'apprend
presque rien de plus sur la faisabilité et on retarde la calibration.

**Déroulé** : présentiel, sur ton téléphone ou celui du participant,
Passation complète, configuration **Standard — réponses modifiables**,
observation directe (notes : blocages, questions posées, moments de
fatigue, durée réelle par phase). Entretien court après (5 questions,
§7.4). Export pilote produit devant le participant pour tester le geste.

**Ce qu'on en tire** : durée réelle (médiane, extrêmes), taux d'achèvement,
compréhension des consignes, problèmes techniques, acceptabilité du
consentement et de l'export, formulation finale du message de recrutement.
**Ce qu'on n'en tire pas** : des statistiques d'items (tirage libre,
présentations dispersées, la plupart des exercices sous le seuil de
5 présentations : la page Statistiques affichera surtout « Effectif
insuffisant », c'est normal et honnête).

**Porte de décision** avant la phase 2 : si la durée réelle médiane dépasse
~50 min en adulte, ou si l'achèvement est inférieur à ~80 %, corriger
(consignes, choix d'évaluation plus courte, conditions) et refaire une
mini-phase 1 de 6-8 personnes. Ne pas lancer 120 recrutements sur un
parcours qui épuise les gens.

### 3.4 Phase 2 — Calibration (cible 120 adultes ; volet enfant séparé)

**Effectif adulte** : cible **120 (30 par forme)**, minimum viable
**80 (20 par forme)**. Justification :

- À 30 présentations par exercice, tous les seuils du code sont franchis
  pour les exercices couverts (signalements, discrimination), avec une
  précision encore modeste (±9 points sur un taux) mais suffisante pour
  repérer les exercices extrêmes ou ambigus et décider de révisions à
  retester — c'est le but d'un pilote, pas d'un étalonnage.
- À 20 par forme, on reste au-dessus des seuils d'affichage mais les
  décisions deviennent provisoires (§9.3) ; en dessous de 80 au total,
  mieux vaut prolonger le recrutement que conclure.
- Au-delà de ~160 adultes (40/forme), le gain de précision (±8 points)
  ne justifie plus, seul et sans budget, le coût de recrutement pour un
  premier pilote : mieux vaut une deuxième vague après révision des
  exercices signalés.

**Volet enfant** : 80 à 120 enfants/adolescents (20-30 par forme enfant)
**seulement si** un cadre réel existe (école avec autorisation de la
direction + accord parental individuel, association, familles connues).
Sinon, différer le volet enfant plutôt que recruter des mineurs au hasard
via WhatsApp. Les formes enfant couvrent 72 définitions ; l'intersection
avec les formes adultes standard n'est que de **22 définitions** (mesuré
dans le code) : la comparaison enfant/adulte (seuil 20/groupe) et le DIF
(seuil 30/groupe) ne seront calculables que sur ces exercices communs, et
seulement si les deux volets atteignent leurs effectifs par forme. Le DIF
est donc un produit **opportuniste** du pilote, pas un objectif garanti.
Si le DIF devient prioritaire, l'évaluation approfondie couvre 61
définitions communes, au prix d'une passation beaucoup plus longue :
arbitrage à faire en connaissance de cause, pas par défaut.

**Répartition** : rotation stricte A-B-C-D dans l'ordre d'arrivée
(participant n°1 → A, n°2 → B…), séparément pour adultes et enfants.
Ne pas laisser le participant choisir sa forme, ne pas réaffecter selon
les résultats. Suivre l'équilibre dans la grille ; si une forme prend du
retard (abandons), affecter les nouveaux arrivants à la forme la plus en
retard jusqu'à rééquilibrage, en le notant.

**Quotas doux (suivi, pas exclusion)** : viser une diversité de tranches
d'âge adultes (pas 100 % de 18-24 ans étudiants), et noter dans la grille,
avec l'accord du participant et de façon facultative, deux informations
absentes de l'app et utiles pour décrire l'échantillon : niveau de
scolarisation approximatif et familiarité avec le smartphone/puzzles
(échelle simple §5.3). Ce sont des variables de description des biais,
pas des critères de sélection.

### 3.5 Sous-groupe test-retest (~30 volontaires)

Parmi les participants de la phase 2 qui acceptent d'être recontactés
(accord séparé, §6), ~30 repassent l'évaluation standard dans une
**forme différente**, 14 à 56 jours après (idéal 28, protocole intégré à
la page Formes parallèles). Produit : écart moyen et dispersion des
scores entre deux formes, corrélation descriptive. Limites à énoncer :
l'écart mélange familiarisation, différence réelle de difficulté entre
formes et fluctuation de la personne ; aucun coefficient de fidélité
« officiel » n'en sort. Consigne importante du protocole intégré : ne pas
consulter le corrigé détaillé entre les deux passations, ne pas
s'entraîner spécifiquement — ou le noter si c'est le cas.

### 3.6 Ce que chaque seuil débloque (récapitulatif)

| Effectif atteint | Ce qui devient calculable / décidable |
|---|---|
| 5 présentations/exercice | Signalements de la page Statistiques (trop facile/difficile, etc.) — informatifs seulement. |
| 10 paires/exercice | Discrimination affichée (très imprécise, ±0,38). |
| 12-20 participants phase 1 | Faisabilité : durées, blocages, achèvement. |
| 20/forme (80 adultes) | Calibration provisoire : taux ±11 points, décisions de révision prudentes. |
| 20/groupe sur un exercice commun | Comparaison enfant/adulte affichée par l'app. |
| 30/forme (120 adultes) | Calibration pilote : taux ±9 points, discrimination ±0,19, décisions §9.3 applicables. |
| 30/groupe sur un exercice commun | DIF calculé par l'app (écart ajusté + odds ratio de Mantel-Haenszel). |
| ~30 paires test-retest | Écart moyen entre formes, ordre de grandeur de stabilité. |
| 200-500/forme d'âge (hors pilote) | Statistiques d'items stables, début d'IRT envisageable (`AUDIT.md` §8) — nécessite partenariats et encadrement. |


---

## 4. Critères d'inclusion et d'exclusion

Simples, non discriminatoires, vérifiables sans question intrusive.

### 4.1 Inclusion

- Âge : **6 ans ou plus** (les tranches enfant de l'app commencent à
  6-7 ans). Adultes : 16 ans et plus en mode Adulte (tranche 16-17 ans
  incluse, avec accord parental pour les 16-17 ans, voir §6.3) ; enfants
  et adolescents de 6 à 15 ans en mode Enfant.
- Consentement éclairé donné (§6) ; pour un mineur : accord d'un parent ou
  représentant **et** assentiment de l'enfant.
- Capacité à utiliser un téléphone tactile, avec les aménagements de
  l'app si besoin (taille du texte, contraste élevé, consignes
  simplifiées, thème). Un aménagement n'est jamais un motif d'exclusion :
  on le note dans la grille (type de réglage, sans détail médical).
- Lecture du français suffisante pour les consignes, **ou** accompagnement
  par une personne qui lit les consignes à voix haute sans aider à
  répondre (à noter dans la grille : la lecture assistée change la
  nature des exercices verbaux, les sessions concernées seront analysées
  à part). Le créole haïtien est la langue de beaucoup de participants :
  les consignes orales et le consentement peuvent et doivent être
  expliqués en créole si c'est plus clair pour la personne ; les
  exercices, eux, sont en français — c'est une limite de l'outil à
  assumer et à mesurer (§11.3), pas un défaut du participant.

### 4.2 Exclusion (liste fermée, courte)

- A déjà passé **la même forme** de l'évaluation standard (mémorisation) ;
  a déjà participé à la phase 2 (hors sous-groupe test-retest, forme
  différente).
- Aide extérieure pendant la passation (autre personne qui souffle,
  calculatrice ou recherche internet pour répondre) : la session est
  arrêtée ou marquée invalide dans la grille, sans reproche.
- Impossibilité de recueillir un consentement libre (pression d'un tiers,
  d'un enseignant, d'un employeur) : ne pas inclure.
- Enfant de moins de 6 ans, ou enfant qui ne veut pas participer, même si
  le parent est d'accord.

### 4.3 Ce qui n'est jamais un critère

Ni le niveau scolaire, ni un diagnostic ou un handicap supposé ou déclaré,
ni la profession, ni le sexe, ni le lieu de résidence, ni la possession
d'un téléphone personnel (le présentiel sur ton téléphone reste possible),
ni les résultats obtenus. On ne demande **aucune** information de santé.
Si un participant révèle spontanément une difficulté (vision, fatigue,
maladie du jour), on note seulement « condition particulière signalée »
dans la grille, sans détail, et on lui propose de reporter.

---

## 5. Recrutement réaliste sans budget

### 5.1 Canaux, par ordre de rendement probable

1. **Entourage et réseaux de confiance** (famille élargie, amis, collègues,
   paroisse, association, club de football…) : rendement élevé, biais de
   convenance assumé et décrit.
2. **WhatsApp** : message type en annexe B, diffusé à des contacts et, avec
   l'accord de l'administrateur, dans des groupes. Ne jamais spammer :
   un message, une relance maximum.
3. **École / association / université** pour le volet enfant ou un groupe
   d'adultes : autorisation écrite de la direction, information aux
   parents, aucune obligation, aucun lien avec les notes ou une sélection.
   En présentiel groupé, chaque participant passe à son rythme sur son
   téléphone ; prévoir une salle calme et des prises/chargeurs.
4. **Bouche-à-oreille des participants** : chaque participant peut
   transmettre le message à 2-3 personnes ; noter la source dans la
   grille pour décrire l'échantillon.

### 5.2 Ce qu'on promet, ce qu'on ne promet pas

On promet : ~45 minutes, gratuit, hors ligne après le premier chargement,
résultat personnel visible immédiatement dans l'app avec explication,
aucune donnée identifiante transmise, droit d'arrêter à tout moment.
On ne promet **jamais** : un QI, un classement, un diagnostic, un
certificat, un avantage scolaire/professionnel, une récompense financière
(sans budget, toute promesse d'argent serait malhonnête ; un remerciement
sincère et, si tu le peux, le remboursement du coût de données du premier
chargement — l'app pèse environ 2 Mo — sont les seules contreparties
envisageables, annoncées à l'avance et identiques pour tous).

### 5.3 Mini-questionnaire de description (facultatif, 3 questions)

Posé oralement ou par message, réponses notées dans la grille sous le code
participant, jamais dans l'app :

1. Tranche d'âge (déjà dans le profil de l'app).
2. Scolarisation approximative : primaire / secondaire / études supérieures
   / autre parcours. (Facultatif.)
3. Familiarité : « Utilises-tu un smartphone tous les jours ? Fais-tu
   parfois des puzzles, mots croisés, jeux de logique ? » → faible /
   moyenne / élevée.

But unique : décrire honnêtement qui a participé et interpréter les biais
(§11.3). Refus de répondre = participation inchangée.

---

## 6. Consentement éclairé

Principes : information claire avant, accord libre, aucune donnée
identifiante collectée, retrait possible, mineurs protégés. La case à
cocher dans l'app (« Je consens explicitement à l'export anonymisé pour
étude pilote », page Gestion des données) est le geste technique de
l'export ; elle ne remplace pas l'information ci-dessous. Explique
oralement, en français ou en créole selon la personne, et laisse le texte
à disposition (message WhatsApp ou capture d'écran).

### 6.1 Texte modèle adulte (prêt à copier, adapté mobile)

> **Étude pilote NOETIQ — information et accord**
>
> NOETIQ est une application d'entraînement cognitif (exercices de
> logique, mémoire, langage, nombres, figures et vitesse), créée par un
> développeur indépendant en Haïti. Elle est **expérimentale** : ce n'est
> pas un test de QI, pas un examen médical ou psychologique, et elle ne
> donne aucun diagnostic.
>
> **Pourquoi cette étude ?** Pour vérifier si les exercices sont clairs,
> ni trop faciles ni trop difficiles, et combien de temps ils prennent
> réellement. On étudie les exercices, pas les personnes.
>
> **Ce qu'on te demande** : passer une évaluation d'environ 35 minutes
> (24 exercices) sur un téléphone, dans un endroit calme, sans aide
> extérieure. Prévois environ 45 minutes en tout. Tu peux faire les
> pauses proposées entre les parties.
>
> **Quelles données sont transmises ?** Seulement si tu es d'accord, un
> fichier anonymisé produit par l'application, contenant : ta tranche
> d'âge (par exemple « 25-34 ans », jamais ta date de naissance), le mode
> adulte/enfant, le mois de la passation (pas le jour ni l'heure), pour
> chaque exercice son identifiant, son domaine, son niveau, si ta réponse
> était juste ou fausse et ton temps de réponse arrondi, ainsi que tes
> scores par domaine et un indice expérimental de 0 à 100. **Aucun nom,
> aucun surnom, aucune réponse écrite en clair, aucune observation,
> aucune coordonnée** ne figure dans ce fichier. L'application ne
> transmet rien toute seule : c'est toi qui télécharges le fichier et qui
> décides de l'envoyer ou non.
>
> **Attention, en toute honnêteté** : si tu envoies le fichier par
> WhatsApp, je verrai ton numéro dans la conversation, même si le fichier
> lui-même est anonyme. Je noterai seulement un code (par exemple P-042)
> dans mon suivi, sans ton nom, et je supprimerai le fichier de la
> conversation après l'avoir sauvegardé. Tu peux aussi me le transmettre
> en personne si tu préfères.
>
> **Tes droits** : participer est volontaire. Tu peux arrêter à tout
> moment, sans te justifier et sans conséquence. Tu peux refuser
> l'envoi du fichier après la passation : dans ce cas, rien n'est
> transmis. Une fois le fichier envoyé et mélangé anonymement aux autres,
> il devient impossible de retrouver lequel est le tien : le retrait est
> donc possible jusqu'à l'envoi, et je m'engage à supprimer ton fichier
> si tu me le demandes avant la date de fin de collecte que je
> t'indiquerai. Tes résultats personnels restent sur ton téléphone ; tu
> peux les effacer à tout moment dans l'application (Gestion des
> données → Suppression complète).
>
> **Résultats** : tu verras ton rapport dans l'application. L'indice de
> 0 à 100 décrit ta performance sur ces exercices précis, ce jour-là :
> ce n'est ni un QI, ni un classement par rapport aux autres, ni une
> mesure de ton intelligence. Personne ne recevra tes résultats à ta
> place (ni école, ni employeur, ni famille).
>
> **Contact** : [ton nom/prénom et moyen de contact]. Cette étude est
> menée à titre indépendant, sans financement ; elle n'est pas supervisée
> par un hôpital ou une université.
>
> Si tu es d'accord, réponds « Je suis d'accord » à ce message, ou dis-le
> moi oralement avant de commencer. Tu pourras toujours changer d'avis.

### 6.2 Mineurs : accord parental + assentiment

Aucun mineur ne participe sans les deux. L'accord parental peut être
recueilli par message WhatsApp du parent (texte ci-dessous), l'assentiment
de l'enfant oralement, en présence du parent ou d'un adulte de confiance
pour les plus jeunes. L'enfant peut arrêter à tout moment, même si le
parent a donné son accord ; son refus prime toujours.

> **Étude pilote NOETIQ — accord du parent**
>
> Bonjour, je suis [nom], développeur indépendant en Haïti. Je teste une
> application d'entraînement cognitif pour enfants et adultes (exercices
> de logique, mémoire, langage, nombres et figures). Elle est
> expérimentale : ce n'est pas un test de QI, pas un examen scolaire, et
> elle ne donne aucun diagnostic ni aucun classement.
>
> Je demande votre accord pour que votre enfant passe une évaluation
> d'environ 35 minutes (18 exercices adaptés à son âge) sur un téléphone,
> dans un endroit calme, sans aide pour répondre. Vous pouvez rester à
> proximité.
>
> Avec votre accord, un fichier anonymisé sera produit : tranche d'âge
> (par exemple « 10-11 ans »), mois de la passation, pour chaque exercice
> s'il a été réussi et le temps de réponse arrondi, scores par domaine.
> Aucun nom, aucune date de naissance, aucune réponse en clair, aucune
> photo, aucune coordonnée. Les résultats ne seront transmis ni à
> l'école, ni à aucun tiers, et ne serviront à aucune sélection.
>
> Votre enfant peut arrêter à tout moment. Vous pouvez retirer votre
> accord avant l'envoi du fichier ; après mélange anonyme avec les
> autres fichiers, il ne sera plus possible d'identifier le sien.
>
> Si vous êtes d'accord, répondez « Je donne mon accord pour mon enfant »
> à ce message. Merci.

Assentiment enfant (à dire oralement, adapter l'âge) :

> « On va essayer des jeux de réflexion sur le téléphone : des figures,
> des nombres, des mots, de la mémoire. Ça dure environ une demi-heure,
> avec des pauses. Ce n'est pas un examen de l'école, il n'y a pas de
> note, et ça ne dit pas si tu es intelligent ou non — on veut seulement
> savoir si les jeux sont bien faits. Si tu es fatigué ou si tu veux
> arrêter, tu me le dis et on arrête, d'accord ? Tu veux essayer ? »

Pour les 16-17 ans (mode Adulte dans l'app) : même règle, accord parental
+ assentiment de l'adolescent, texte adulte adapté.

### 6.3 Traçabilité du consentement sans identifiants

Dans la grille de suivi (annexe C), sous le code participant uniquement :
date du consentement, forme (oral / message), pour un mineur : accord
parental oui/non + assentiment oui/non. Ne pas conserver de capture
d'écran nominative ; si un accord arrive par WhatsApp, noter « accord reçu
par message le [date] » puis supprimer le fil de fichiers selon §8.3.
La grille ne contient ni nom, ni numéro : si tu as besoin de recontacter
(test-retest), le lien code ↔ contact est conservé **séparément** (carnet
ou note privée), uniquement pour les volontaires au recontact, et détruit
à la fin de l'étude.

---

## 7. Déroulement concret d'une passation

### 7.1 Avant (5-10 minutes)

1. Accueil, information et consentement (§6). Attribution du **code
   participant** (P-001, P-002… dans l'ordre d'inclusion ; préfixes
   distincts si tu veux : A- pour adultes, E- pour enfants — mais un code
   ne doit jamais encoder une information sensible).
2. Conditions : endroit calme, assis, lumière suffisante, téléphone chargé
   (>50 % ou branché), notifications coupées (mode Ne pas déranger),
   autres applications fermées. Premier chargement de l'app fait avec
   connexion, puis fonctionnement hors ligne possible (PWA) : en cas de
   coupure pendant la passation, l'app continue et le journal le note sans
   invalider la session.
3. Réglages du profil : mode Adulte/Enfant correct, **tranche d'âge
   renseignée** (sinon l'export contiendra `ageBracket: null` et la
   session sera inutilisable pour les comparaisons d'âge). Surnom :
   laisser vide ou neutre — il n'est jamais exporté, mais autant ne rien
   écrire d'identifiant sur un téléphone partagé.
4. Vérifier qu'aucune question personnalisée (Éditeur) n'est activée pour
   les évaluations sur cet appareil. De toute façon, les formes
   parallèles n'incluent jamais les questions de l'éditeur ; en passation
   complète (phase 1), l'activation explicite fausserait la comparabilité
   (l'historique la signale par `customQuestionCount`).

### 7.2 Réglages standardisés (page Paramètres)

Par défaut pour tous, sauf aménagement noté dans la grille :

- Taille du texte : normale ; contraste élevé : non ; consignes
  simplifiées : non ; animations réduites : selon le système ;
  chronomètre affiché : oui (défaut de l'app) ; thème : auto.
- Enregistrement du comportement et du journal de session : **activé**
  (défaut) — c'est le contrôle qualité du §7.5. Expliquer au participant
  que l'app note localement les interruptions techniques (onglet masqué,
  veille), jamais de caméra, micro ou biométrie.
- Tout écart (texte très grand, consignes simplifiées, lecture assistée)
  est noté dans la grille : ces sessions restent incluses pour la
  faisabilité, analysées à part pour la calibration si elles sont
  nombreuses.

### 7.3 Consignes exactes à donner

À lire ou paraphraser fidèlement, avant le démarrage, dans la langue la
plus claire pour le participant. Ne rien ajouter qui aide sur le contenu.

> « Tu vas passer 24 exercices [18 pour un enfant], en six parties :
> logique, langage, mémoire, figures, nombres et vitesse. Il y a d'abord
> 2 exercices d'entraînement qui ne comptent pas. Ensuite, chaque exercice
> compte. Lis bien la consigne de chaque exercice : certains demandent de
> choisir une réponse, d'autres d'écrire un nombre ou un mot, d'autres de
> mémoriser. Travaille seul, sans calculatrice et sans demander d'aide :
> c'est normal de ne pas tout réussir, certains exercices sont faits pour
> être difficiles, et on étudie les exercices, pas toi. Si tu ne sais pas,
> choisis la réponse qui te semble la plus probable et continue. Entre
> les parties, l'application propose une pause : prends-la si tu en as
> besoin. Évite de quitter l'application ou de verrouiller l'écran
> pendant un exercice ; si un imprévu arrive, dis-le-moi après. À la fin,
> tu verras ton rapport. Ce n'est pas un QI et il n'y a pas de classement.
> Des questions avant de commencer ? »

Pendant la passation : ne pas commenter les réponses, ne pas aider, ne
pas réagir aux réussites/erreurs. En présentiel observé (phase 1), noter
les blocages sans intervenir, sauf blocage technique ou détresse — dans ce
cas, aider ou arrêter, et noter l'intervention dans la grille.

Phase 1 (passation complète) : laisser les 5 phases guider, y compris la
vérification de compréhension des consignes ; noter toute question que le
participant pose malgré les écrans — c'est exactement l'information de
faisabilité cherchée.
Phase 2 (formes) : lancer depuis la page **Formes parallèles A-D** la
forme attribuée, évaluation standard ; vérifier à l'écran que la forme et
l'évaluation sont les bonnes avant de tendre le téléphone.

### 7.4 Après (5 minutes)

1. Laisser le participant voir son rapport ; restitution prudente (§11.2).
2. Trois questions courtes (noter les réponses en quelques mots, sous le
   code) : « Qu'est-ce qui t'a semblé confus ? » ; « Qu'est-ce qui t'a
   semblé trop facile ou trop difficile ? » ; « La durée t'a semblé
   comment ? » En phase 1, ajouter : « À quel moment as-tu failli
   abandonner, si c'est arrivé ? »
3. Export pilote (§8.1) ou vérification de l'enregistrement local en
   présentiel sur ton téléphone.
4. Remerciement, rappel du droit de retrait jusqu'à l'envoi/fin de
   collecte, demande séparée d'accord de recontact pour le test-retest
   (adultes et parents uniquement).

### 7.5 Contrôle qualité : journal de session et règles d'inclusion

Le journal technique (page **Comportement & conditions**, résumé dans le
rapport) qualifie la **session**, jamais la personne, et ne disqualifie
automatiquement personne. Statuts et seuils du code
(`js/session-conditions.js`) :

- **Session normale** : rien de notable.
- **Session partiellement perturbée** : masquage d'onglet court, courte
  veille, perte de connexion (sans impact, l'app est hors ligne), etc.
- **Session interrompue** : reprise après sortie/rechargement, masquage
  ≥ 60 s une fois ou ≥ 120 s cumulés, veille ≥ 60 s.
- **Session techniquement invalide** : onglet masqué + veille ≥ 20 min
  **et** ≥ 50 % de la durée totale.
- **Conditions non enregistrées** : enregistrement désactivé dans les
  Paramètres.

Règles d'inclusion fixées à l'avance :

| Situation | Décision |
|---|---|
| Session normale ou partiellement perturbée, évaluation terminée | Incluse dans l'analyse principale. |
| Session interrompue mais terminée | Incluse ; analyse de sensibilité sans ces sessions pour vérifier que les conclusions ne changent pas. |
| Session techniquement invalide | Exclue de la calibration (conservée pour la faisabilité : comprendre pourquoi). |
| Évaluation abandonnée avant la fin | Pas de session complète dans l'historique ; noter l'abandon et le moment dans la grille (taux d'abandon = indicateur de faisabilité). Proposer une seule reprise un autre jour, forme différente. |
| Aide extérieure constatée | Exclue, notée sans reproche. |
| Même participant, deux sessions phase 2 | Garder la première complète ; la seconde ne compte que pour le test-retest si le délai et la forme différente sont respectés. |

**Limite d'outil** : le statut du journal n'est **pas** dans l'export
pilote. En présentiel, le lire dans le rapport et le noter dans la grille.
À distance, demander au participant de te dire le statut affiché (un mot,
aucune capture nécessaire) et s'il y a eu interruption ; noter sa réponse.
Sans cette information, les sessions à distance sont incluses par défaut,
sauf abandon ou doublon manifeste — biais assumé et énoncé dans le rapport.


---

## 8. Recueil des données sans serveur

### 8.1 Export pilote sur le téléphone du participant (phase 2 à distance)

Gestes exacts à guider (message ou en personne) :

1. Ouvrir NOETIQ → pied de page ou Profil → **Gestion des données**
   (`#/donnees`).
2. Section « Export anonymisé pour étude pilote (optionnel) » : cocher
   « Je consens explicitement à l'export anonymisé pour étude pilote ».
3. Toucher « Télécharger l'export anonymisé ». Un fichier
   `noetiq-export-pilote-anonyme-AAAA-MM.json` est téléchargé sur le
   téléphone. Rien n'est envoyé automatiquement.
4. Envoyer ce fichier par WhatsApp (pièce jointe document) ou le
   transmettre en personne (partage de proximité, Bluetooth, câble).
   Préciser au participant : envoyer le fichier, pas une capture d'écran
   du rapport.

**Point de vigilance majeur** : l'export contient **tout l'historique
d'évaluations présent sur l'appareil**, pas seulement la session du
pilote (entraînement, double tâche et non verbal exclus par défaut ;
familles, parcours, évaluations et sessions examinateur inclus). Deux
conséquences :

- Idéalement, le participant utilise un navigateur/profil où NOETIQ n'a
  pas d'ancien historique, ou accepte en connaissance de cause que ses
  anciennes sessions anonymisées partent aussi (le texte de consentement
  doit le dire si c'est le cas — ajouter une phrase le cas échéant).
- À la réception, tu filtres : ne garder que la session
  `testId = "eval-standard"`, `difficultyMode = "standard"`, du mois de
  collecte, avec le bon total d'exercices (24 adulte / 18 enfant). Les
  autres sessions du fichier sont ignorées puis le fichier brut est
  archivé tel quel (on ne modifie jamais un fichier reçu).

Vérifications à la réception (2 minutes par fichier) : le fichier s'ouvre
comme JSON ; `kind = "pilot-anonymized-export"` ; `consent.granted = true` ;
`participant.mode` et `participant.ageBracket` cohérents avec la grille ;
`sessionCount` et `detailCount` plausibles ; une session standard complète
présente. Tout fichier illisible ou incohérent : demander un nouvel envoi
une fois, sinon marquer « inexploitable » dans la grille.

### 8.2 Présentiel sur ton téléphone (phase 1, et phase 2 si besoin)

Avantages : conditions contrôlées, journal lisible, et surtout la page
**Statistiques des exercices** agrège directement toutes les passations de
l'appareil, avec réponses données et choix proposés — donc distracteurs,
distribution, DIF calculés par l'app. Inconvénients : ton temps devient le
goulot (une passation à la fois), les participants doivent se déplacer, et
l'historique local mélange tes propres tests et ceux des participants.

Règles si tu utilises ce mode au-delà de la phase 1 :

- Utiliser le mode **Examinateur** (`#/examinateur`) avec le code
  participant comme pseudonyme (P-001…), jamais un nom ; noter les
  observations factuelles (interruption, question posée), rien de
  personnel.
- Régler mode et tranche d'âge dans le Profil **avant chaque participant**.
- Sauvegarder régulièrement (Gestion des données → sauvegarde complète
  JSON) : l'historique local est borné et le navigateur peut effacer le
  stockage ; une perte d'appareil ne doit pas perdre l'étude.
- Tes propres passations de test doivent être exclues de l'analyse :
  les marquer dans la grille, ou mieux, les faire sur un autre
  navigateur/profil.

### 8.3 Nommage, organisation, sauvegarde

À la réception, renommer immédiatement (le nom d'origine ne contient que
le mois et tous les fichiers se ressemblent) :

```
pilote_P-001_A_std_adulte_2026-12.json
pilote_P-002_B_std_adulte_2026-12.json
pilote_E-014_C_std_enfant_2026-12.json
```

Format : `pilote_<code>_<forme>_<évaluation>_<mode>_<AAAA-MM>.json`.
Aucun nom, aucun numéro de téléphone dans un nom de fichier.

Arborescence conseillée (sur ton téléphone et/ou ordinateur) :

```
noetiq-pilote/
  00-protocole/        PILOTE.md, textes de consentement, grille vierge
  01-exports-bruts/    fichiers reçus renommés, jamais modifiés
  02-fusion/           CSV fusionné, scripts, sorties d'analyse
  03-decisions/        tableau de décision par exercice, rapport
  grille-suivi.csv     codes et métadonnées, sans identifiants
```

Sauvegarde : **deux copies** des exports bruts et de la grille (par
exemple téléphone + espace cloud privé ou clé USB), jamais dans un dépôt
GitHub public. Les fichiers sont anonymisés mais restent des données de
recherche : dossier privé, accès limité à toi. Supprimer les pièces
jointes des conversations WhatsApp après sauvegarde vérifiée. À la fin de
l'étude : détruire le lien code ↔ contact (§6.3), conserver exports
anonymisés, grille sans identifiants et rapport.

### 8.4 Ce que contient exactement chaque export (vérifié dans le code)

**Export pilote** (`js/pilot-export.js`, version
« NOETIQ pilot-export v1 »), construction par liste blanche :

- En-tête : application, type, version, avertissement, consentement,
  mois d'export (`AAAA-MM`).
- Participant : mode (adulte/enfant) et tranche d'âge si elle figure au
  profil et appartient aux tranches connues, sinon `null`. Le surnom
  n'est jamais lu.
- Par session : mois, type (`kind`), identifiant du test, mode, mode de
  difficulté, version de notation, totaux, pourcentage, indice
  expérimental 0-100, points, durée en secondes, temps écoulé oui/non,
  scores par domaine, et par exercice : identifiant, domaine, niveau,
  catégorie, sous-catégorie, juste/faux, temps de réponse arrondi à
  100 ms, type d'erreur éventuel.
- **Exclus par construction** : nom, surnom, pseudonyme, observations,
  titre, identifiants de session, dates exactes, énoncés, explications,
  réponses données/attendues en clair, choix proposés. Et aussi, à noter
  pour le protocole : **forme A-D, version de banque, configuration de
  passation, journal de session, réglages d'accessibilité** — d'où la
  grille de suivi.
- Une version CSV existe dans le code (`pilotExportToCSV`, une ligne par
  réponse) mais **n'est pas branchée dans l'interface** : seul le JSON se
  télécharge. La conversion se fait à la fusion (annexe E).

**Export statistiques d'items** (page Statistiques des exercices,
`js/item-stats.js`) : agrégats par exercice sur l'appareil courant
(présentations, réussite, temps médian/moyen, abandon, discrimination et
son effectif, signalements, distracteurs en comptes/taux, comparaison
d'âge et DIF si les seuils sont atteints, versions). Sans énoncé, sans
pseudonyme, sans date de session, sans réponse individuelle ; les
libellés de réponses rares (moins de 3 occurrences, hors bonne réponse et
« Sans réponse ») sont regroupés. Utile en présentiel accumulé et comme
archive d'analyse ; insuffisant seul à distance (un participant = une
présentation par exercice, et la discrimination exige les données
individuelles que cet agrégat ne contient pas).

**Export examinateur** (JSON/CSV par session) : contient le pseudonyme et
les observations — à réserver à ton usage présentiel, ne jamais le
demander à un participant à distance à la place de l'export pilote.

---

## 9. Analyse pas à pas

### 9.1 Seuils exacts du code (source de vérité)

Vérifiés dans `js/item-stats.js` ; toute analyse externe doit réutiliser
ces valeurs pour rester comparable à ce que l'app affiche :

| Constante | Valeur | Signification |
|---|---|---|
| `MIN_PRESENTATIONS` | 5 | En dessous : aucun signalement, « Effectif insuffisant ». |
| `MIN_N_DISCRIMINATION` | 10 | Paires minimales pour calculer la discrimination (point-bisériale vs score du reste de la session) ; `null` aussi si variance nulle (ex. exercice toujours réussi). |
| `MIN_N_AGE_GROUP` | 20/groupe | Comparaison enfant/adulte, sinon « insuffisant » avec effectifs. |
| `MIN_N_DIF_GROUP` | 30/groupe | DIF (écart enfant-adulte ajusté par niveau global, strates <50 %, 50-80 %, ≥80 %, + odds ratio commun de Mantel-Haenszel), sinon non calculé avec raison. |
| Trop facile | réussite ≥ 95 % | Signalement « Trop facile » (info). |
| Trop difficile | réussite ≤ 20 % | « Trop difficile » (attention), proche/sous le hasard d'un QCM. |
| Ambiguïté possible | distracteur choisi plus souvent que la bonne réponse, ou réussite 40-60 % avec discrimination négative | « Ambiguïté possible » (attention). |
| Peu discriminante | \|r\| < 0,10 | « Peu discriminante » (info). |
| Erreur possible | r ≤ -0,20, ou réussite 0 % | « Erreur possible » (alerte) : vérifier en priorité la bonne réponse enregistrée. |
| Distracteur jamais choisi | 0 choix, présentations ≥ 5, choix connus | « Distracteur jamais choisi » (info). |
| Distracteur trop attractif | choisi plus souvent que la bonne réponse, ou ≥ 40 % des présentations | « Distracteur trop attractif » (attention). |
| Écart difficulté déclarée | \|observée - déclarée\| ≥ 0,35 et n ≥ 10 | « Écart difficulté déclarée » (attention). |
| Signal DIF | \|écart ajusté\| ≥ 0,10, ou odds ratio ≤ 0,67 ou ≥ 1,50 | « Écart notable à relire », pas une preuve de biais. |

**Limite vérifiée** : la difficulté déclarée numérique n'est actuellement
pas écrite dans les détails de session par le moteur ; l'écart
observée/déclarée vaudra donc le plus souvent « non calculé » avec sa
raison. Le protocole contourne honnêtement : comparer la difficulté
observée (1 - taux de réussite) au **niveau déclaré** (Facile,
Intermédiaire, Difficile, Expert) avec les bandes de travail du §9.3,
sans prétendre que le niveau est une difficulté mesurée.

### 9.2 Étapes d'analyse

1. **Gel et inventaire.** Clore la collecte à la date annoncée. Compter :
   recrutés, consentis, commencés, terminés, exports reçus, sessions
   exploitables, par forme/mode/tranche. Tout écart entre ces nombres
   s'explique dans le rapport (abandons, fichiers inexploitables…).
2. **Fusion (à distance).** Script annexe E : lire les JSON bruts, valider
   type et consentement, extraire la session standard du pilote selon les
   règles §8.1, joindre code/forme/statut journal depuis la grille,
   produire un CSV une ligne par réponse. En présentiel accumulé, cette
   étape est remplacée par la page Statistiques des exercices (et son
   export JSON/CSV archivé).
3. **Contrôles de cohérence.** Totaux par session (24/18), doublons de
   code, formes équilibrées, tranches d'âge manquantes, durées aberrantes,
   sessions techniquement invalides exclues selon §7.5.
4. **Description de l'échantillon.** Effectifs par mode, tranche, forme,
   source de recrutement, scolarisation/familiarité si recueillies.
   Énoncer les biais avant tout résultat d'exercice.
5. **Faisabilité.** Durée médiane et quartiles (adulte/enfant), taux
   d'achèvement, abandons par moment, statuts de journal, problèmes
   techniques et de compréhension (phase 1), temps médians par exercice
   vs temps recommandés.
6. **Par exercice couvert** : présentations, taux de réussite, difficulté
   observée, discrimination et son n, abandon, temps médian, types
   d'erreur, signalements aux seuils du §9.1. Distracteurs uniquement si
   les données viennent d'un appareil accumulé (présentiel) — sinon
   écrire « non analysable à partir des exports pilotes » plutôt
   qu'inventer.
7. **Par forme** : score moyen/médian, dispersion, durée. Un écart moyen
   supérieur à ~10 points de pourcentage entre formes à n≈30/forme est un
   signal à investiguer (exercices extrêmes d'une forme), pas une preuve
   de non-équivalence ; un écart faible ne prouve pas l'équivalence.
8. **Enfant/adulte et DIF** sur les exercices communs, seulement aux
   seuils du code, avec l'interprétation prudente de l'app (« piste de
   relecture : langue, contexte, familiarité »).
9. **Test-retest** : écart moyen (forme 2 - forme 1), dispersion des
   écarts, corrélation descriptive, en rappelant le mélange
   familiarisation/difficulté des formes/fluctuation.
10. **Décisions par exercice** (§9.3), relecture humaine de tous les
    signalés, tableau de décision archivé.
11. **Rapport court** : objectifs, méthode, échantillon, faisabilité,
    décisions, limites. Aucun tableau de « normes du pilote », aucun
    classement de participants, aucun chiffre sans son effectif.

### 9.3 Critères de décision chiffrés par exercice

À appliquer dans l'ordre, en combinant chiffres **et** relecture humaine.
Aucune décision de retrait sur les seuls chiffres à n < 20, sauf erreur
manifeste vérifiée à la relecture (bonne réponse fausse, énoncé
incompréhensible) — dans ce cas, corriger et documenter, quel que soit n.

| Décision | Critères (n = présentations) |
|---|---|
| **Conserver tel quel** | n ≥ 20 ; réussite entre 25 % et 90 % ; discrimination ≥ 0,15 (ou non calculable parce que réussite quasi totale sur un exercice Facile d'échauffement assumé) ; aucun distracteur trop attractif ; temps médian compatible avec le temps recommandé (moins du double). |
| **Reclasser de niveau** | Réussite durablement hors de la bande de travail du niveau déclaré, avec discrimination correcte (≥ 0,15) : bandes indicatives — Facile : 75-95 % ; Intermédiaire : 55-80 % ; Difficile : 35-60 % ; Expert : 20-45 %. Ex. : exercice « Difficile » réussi à 85 % (n ≥ 30) → reclasser Intermédiaire. Ce sont des bandes de travail du pilote, pas des normes. |
| **Réviser l'énoncé ou les distracteurs** | « Ambiguïté possible » ou distracteur trop attractif ; ou discrimination entre -0,10 et 0,15 avec réussite 30-80 % ; ou abandon élevé (> 15 %) ; ou temps médian > 2× le recommandé ; ou retours qualitatifs convergents (≥ 3 participants signalent la même confusion). Réviser puis **retester** dans une vague suivante (n ≥ 20) avant de conclure. |
| **Réviser un distracteur mort** | Distracteur jamais choisi à n ≥ 20 (données présentiel) : le reformuler en erreur plausible ou le retirer. À n entre 5 et 19, noter seulement. |
| **Retirer temporairement de la banque servie** | « Erreur possible » confirmée à la relecture ; ou réussite ≤ 20 % **et** discrimination ≤ 0 à n ≥ 30 sans explication de niveau (exercice Expert légitimement dur mais discriminant peut rester) ; ou DIF signalé **et** relecture identifiant un biais de langue/contexte non corrigeable simplement. Retrait = exclusion des tirages, identifiant conservé, jamais réutilisé, décision tracée. |
| **Retester sans modifier** | n < 20, ou signaux contradictoires (ex. réussite extrême mais discrimination forte), ou exercice généré dont les instances varient beaucoup : accumuler une vague de plus avant décision. |

Cas particuliers : les exercices de **vitesse** se jugent aussi sur le
couple vitesse/précision et les temps, pas seulement la réussite ; les
exercices **générés** (mémoire, vitesse, matrices, banque étendue) ont un
taux qui mélange des instances différentes — un signal y désigne le
générateur ou ses paramètres, pas un énoncé unique ; le domaine Vitesse
est le plus mince de la banque (répétitions possibles), ses statistiques
sont à interpréter avec une prudence supplémentaire.

### 9.4 Boucle d'itération et versionnage

1. Pendant une phase : **aucune** modification d'exercice, de consigne ou
   de scoring. Un bug critique (bonne réponse fausse, plantage) impose
   l'arrêt, la correction, un incrément de version de banque et la reprise
   des compteurs pour les exercices touchés — en le documentant.
2. Entre phases/vagues : appliquer les décisions du §9.3, incrémenter
   `ITEM_BANK_VERSION` (suffixe explicite, ex. `…-pilote1`), ids stables
   et jamais réutilisés, exercices retirés exclus des tirages mais
   conservés dans le code/historique pour relire les anciens rapports.
3. Vague suivante : retester les exercices révisés (n ≥ 20 chacun, formes
   reconstruites si l'allocation change — incrémenter aussi la version
   des formes), et si possible couvrir une **nouvelle tranche** de la
   banque non calibrée (les formes standard actuelles n'en couvrent que
   96/417 en adulte ; couvrir le reste demande une nouvelle allocation de
   formes versionnée, décision de développement à part entière).
4. À chaque vague : mettre à jour le rapport (`PILOTE-RESULTATS.md`) avec
   effectifs, version de banque, décisions et limites. Le statut des
   normes dans l'app reste « Expérimental » / sans normes validées : le
   pilote ne change pas ce statut.

---

## 10. Calendrier réaliste et charge de travail

Hypothèse : développeur solo, quelques heures par semaine, recrutement par
réseaux et WhatsApp, présentiel phase 1, distance phase 2.

| Semaine | Travail | Charge estimée |
|---|---|---|
| 1 | Phase 0 : auto-test complet, 2 passations d'essai non comptées, gel des textes et de la grille, relecture d'échantillon des formes. | 4-6 h |
| 2-3 | Phase 1 : 12-20 passations présentiel observées (~1 h chacune tout compris : accueil, consentement, passation, entretien, export) + notes. | 12-20 h étalées |
| 4 | Bilan faisabilité, corrections de consignes/textes, porte de décision §3.3, lancement recrutement phase 2 (message annexe B). | 3-5 h |
| 5-10 | Phase 2 : vagues de recrutement (~20 participants/semaine en distance), suivi grille, relances uniques, réception et vérification des exports (~10-15 min par participant à distance, hors passation qu'il fait seul). Volet enfant en parallèle seulement si cadre réel. | 3-5 h/semaine |
| 8-12 | Test-retest des volontaires (fenêtre 14-56 jours après leur première passation) : relances, réception. | 1-2 h/semaine |
| 11-12 | Clôture collecte, fusion, contrôles, analyse (§9.2). | 8-12 h |
| 13 | Relecture des exercices signalés, décisions §9.3, rapport court, remerciements aux participants (message de clôture sans résultats collectifs présentés comme des normes). | 6-10 h |

Total : environ **3 mois**, de l'ordre de **60 à 90 heures** selon la part
de présentiel. Si le recrutement plafonne sous 80 adultes à la semaine 10,
prolonger de 2-3 semaines plutôt que baisser les seuils de décision ; si
le plafond est structurel (réseau épuisé), clore proprement, analyser à
l'effectif atteint et énoncer la précision réelle obtenue.

### Risques et parades

| Risque | Parade prévue |
|---|---|
| Recrutement insuffisant ou déséquilibré entre formes | Rotation stricte + rééquilibrage documenté ; canaux multiples ; prolongation plutôt qu'abaissement des seuils ; quotas doux suivis dans la grille. |
| Abandons en cours de passation (durée, fatigue, coupure) | Évaluation standard plutôt qu'approfondie ; pauses ; hors ligne après chargement ; batterie ; reprise unique un autre jour, forme différente ; taux d'abandon mesuré comme résultat, pas caché. |
| Fichiers non envoyés, illisibles ou mauvaise session exportée | Gestes guidés §8.1, vérification à la réception, une relance, règle de filtrage écrite, présentiel de secours. |
| Doublons / même personne deux fois | Code participant, question d'antécédent à l'inclusion, contrôles de cohérence ; garder la première session complète. |
| Aide extérieure, réponses cherchées, corrigé consulté | Consignes explicites, présentiel observé en phase 1, journal de session, règles d'exclusion §7.5 ; biais résiduel assumé à distance. |
| Perte de données (téléphone, navigateur, WhatsApp) | Renommage immédiat, deux sauvegardes, suppression des pièces jointes après sauvegarde, sauvegarde complète régulière en présentiel. |
| Pression sociale (école, famille, employeur) faussant le consentement | Volontariat explicite, aucun lien avec notes/sélection, refus sans conséquence, exclusion si consentement non libre. |
| Surinterprétation des résultats par les participants ou des tiers | Scripts de restitution §11.2, textes de consentement et de recrutement sans promesse de QI, rapport avec limites en première page. |
| Tentation de « normes du pilote » | Interdiction explicite §1.2 et §9.4 : statut Expérimental inchangé, aucun import de moyennes du pilote comme normes. |
| Épuisement du porteur solo | Vagues hebdomadaires bornées, distance en phase 2, calendrier avec marges, clôture propre possible à effectif réduit documenté. |

---

## 11. Éthique et limites

### 11.1 Principes non négociables

- Étudier les exercices, pas classer les personnes. Aucune décision
  scolaire, professionnelle, médicale ou familiale ne doit reposer sur
  NOETIQ, et le protocole ne fournit aucun document qui le permettrait.
- Données minimales : pas d'identifiants dans l'export, pas de questions
  de santé, pas de photo, pas de localisation. Ce qui n'est pas recueilli
  ne peut pas fuiter.
- Mineurs : double accord (parent + enfant), refus de l'enfant prioritaire,
  aucun résultat transmis à l'école ou à un tiers, aucune sélection.
- Honnêteté sur le cadre : étude indépendante sans financement ni
  supervision institutionnelle, sauf partenariat réel à nommer. Ce
  protocole n'est pas un avis juridique ; si un partenariat scolaire ou
  institutionnel se met en place, ses règles d'autorisation s'appliquent
  en plus. Si un psychologue, un enseignant-chercheur ou un étudiant en
  psychologie peut relire le protocole et les décisions, même
  bénévolement, c'est un gain réel à chercher — sans lui attribuer une
  validation qu'il n'a pas donnée.

### 11.2 Restitution individuelle : quoi dire, quoi ne pas dire

Le participant voit son rapport dans l'app ; ton rôle est de cadrer, pas
d'interpréter sa personne.

**Dire** (script) :

> « Ton indice expérimental est de X sur 100 sur ces 24 exercices,
> aujourd'hui, dans ces conditions. Il sert à te situer par rapport à
> tes propres prochaines passations d'entraînement, pas par rapport aux
> autres. Les domaines où tu as le mieux réussi aujourd'hui sont… ;
> ceux où les exercices t'ont semblé plus durs sont… — ça peut venir des
> exercices eux-mêmes, de la fatigue, de la familiarité avec ce type de
> questions. Si tu refais une évaluation plus tard, ton score bougera :
> c'est normal, et une partie de la hausse vient de la familiarité. »

**Ne jamais dire** : « ton QI est… », « tu es au-dessus/en dessous de la
moyenne », « tu as un trouble / un don », « ton enfant est en avance/en
retard », un percentile, un âge mental, une comparaison à un autre
participant, une recommandation d'orientation. Si un participant s'inquiète
pour lui ou son enfant, répondre que NOETIQ ne peut pas répondre à cette
question et orienter, si la personne le souhaite, vers un professionnel
qualifié utilisant des instruments validés.

### 11.3 Biais à décrire dans le rapport

- **Échantillon de convenance** : réseaux personnels et WhatsApp
  sur-représentent les personnes équipées d'un smartphone, connectées,
  à l'aise en français écrit, plutôt urbaines et scolarisées. Les taux de
  réussite décrivent **cet** échantillon, pas Haïti.
- **Langue** : exercices en français dans un pays où le créole haïtien est
  la langue première de la majorité ; les exercices verbaux mesurent aussi
  l'aisance en français. Le DIF et les retours qualitatifs doivent être
  lus avec cette grille.
- **Familiarité smartphone et puzzles** : vitesse de manipulation,
  habitude des QCM et des jeux de logique avantagent certains
  participants indépendamment du raisonnement visé ; d'où la question de
  familiarité §5.3 et l'entraînement non noté.
- **Effet d'apprentissage** : corrigé visible après la passation,
  exercices revus en entraînement ; le test-retest utilise une forme
  différente et la consigne de ne pas consulter le corrigé, sans pouvoir
  l'imposer à distance.
- **Conditions matérielles** : chaleur, bruit, coupures d'électricité,
  téléphone partagé, passation interrompue par la vie réelle. Le journal
  de session en capte une partie ; le reste est un bruit assumé.
- **Auto-sélection** : les volontaires pour un « test de logique » ne sont
  pas un tirage au sort ; les personnes que l'exercice intimide
  participent moins, ce qui gonfle probablement les taux de réussite.
- **Couverture partielle** : 96/417 définitions adultes calibrées par les
  formes standard ; rien ne permet d'extrapoler leurs statistiques au
  reste de la banque, en particulier aux catégories non couvertes et au
  domaine Vitesse, plus mince.

### 11.4 Pour aller plus loin (hors pilote, à ne pas promettre)

Dans l'ordre, et seulement si le pilote le justifie (`AUDIT.md` §8) :
vagues de calibration couvrant le reste de la banque ; effectifs de
200-500 par forme d'âge pour des statistiques d'items stables et,
éventuellement, une modélisation IRT (les paramètres IRT de l'app restent
`null` tant qu'ils ne sont pas calibrés) ; cohérence interne et erreur
standard de mesure par domaine ; validité convergente avec des instruments
validés administrés par des professionnels, sur sous-échantillon ; DIF
selon scolarisation, langue première, milieu urbain/rural, familiarité
numérique ; et seulement ensuite, un étalonnage sur échantillon
représentatif stratifié (âge × sexe × région × scolarisation ×
urbain/rural, de l'ordre d'une centaine de personnes au minimum par
tranche d'âge) produisant une table de normes documentée au format prévu
par `js/psychometrics.js`, avec statut « Validé selon un protocole
documenté » seulement si le protocole le mérite. Tout cela suppose des
partenariats, un encadrement psychométrique et un financement que le
pilote, lui, ne suppose pas — et aucune communication ne doit laisser
entendre que des « normes validées » sortiront d'un petit pilote.


---

## Annexe A — Checklist terrain (par participant)

À cocher dans la grille ou sur papier, sous le code participant.

**Avant**
- [ ] Code attribué, forme attribuée selon la rotation (phase 2) ou
      passation complète (phase 1)
- [ ] Information donnée (français/créole), questions répondues
- [ ] Consentement recueilli ; mineur : accord parental + assentiment
- [ ] Antécédents vérifiés (pas la même forme déjà passée)
- [ ] Mini-questionnaire facultatif proposé (scolarisation, familiarité)
- [ ] Endroit calme, téléphone chargé/branché, notifications coupées
- [ ] App chargée (connexion OK), hors ligne ensuite possible
- [ ] Profil : mode Adulte/Enfant correct, tranche d'âge renseignée,
      surnom vide ou neutre
- [ ] Paramètres standard (§7.2) ou aménagement noté ; journal activé
- [ ] Aucune question personnalisée activée pour les évaluations

**Pendant**
- [ ] Consignes lues (§7.3), questions de compréhension répondues sans
      aider sur le contenu
- [ ] Bonne forme/évaluation vérifiée à l'écran avant démarrage
- [ ] Aucune aide, aucun commentaire sur les réponses
- [ ] Blocages, interruptions, interventions notés (phase 1)

**Après**
- [ ] Rapport vu par le participant, restitution prudente (§11.2)
- [ ] 3 questions courtes posées, réponses notées
- [ ] Statut du journal de session noté (rapport / Comportement &
      conditions) ou demandé au participant (distance)
- [ ] Export pilote produit et transmis, ou session vérifiée en local
- [ ] Accord de recontact test-retest demandé séparément (si applicable)
- [ ] Remerciement, rappel du droit de retrait et de la date de fin de
      collecte
- [ ] Fichier renommé, vérifié, sauvegardé en deux copies ; pièce jointe
      supprimée de la conversation
- [ ] Grille de suivi à jour

## Annexe B — Messages types de recrutement (WhatsApp)

### B.1 Adultes

> Bonjour, je suis [nom], développeur indépendant en Haïti. Je teste
> NOETIQ, une application gratuite d'entraînement cognitif (logique,
> mémoire, langage, nombres, figures). Je cherche des volontaires pour
> une étude pilote : passer une évaluation d'environ 35 minutes sur
> téléphone (prévoir 45 minutes en tout, endroit calme), puis, seulement
> si tu es d'accord, m'envoyer un fichier anonymisé produit par
> l'application (aucun nom, aucune réponse en clair : seulement ta
> tranche d'âge et si chaque exercice a été réussi). Ce n'est pas un
> test de QI et il n'y a aucun classement : on étudie les exercices, pas
> les personnes. Tu verras ton rapport personnel dans l'application.
> Participation volontaire, arrêt possible à tout moment. Si tu es
> intéressé(e), réponds-moi et je t'enverrai les informations complètes
> avant que tu décides. Merci !

### B.2 Parents (volet enfant, seulement dans un cadre réel)

> Bonjour, je suis [nom], développeur indépendant en Haïti. Je teste
> NOETIQ, une application d'entraînement cognitif pour enfants et
> adultes (logique, mémoire, langage, nombres, figures). Je cherche des
> enfants volontaires, avec l'accord de leurs parents, pour passer une
> évaluation d'environ 35 minutes adaptée à leur âge, sur téléphone,
> dans un endroit calme. Ce n'est pas un examen scolaire, pas un test de
> QI, et aucun résultat ne sera transmis à l'école ni à personne
> d'autre. Avec votre accord, un fichier anonymisé (tranche d'âge,
> exercices réussis ou non, aucun nom) me servira à améliorer les
> exercices. Votre enfant pourra arrêter à tout moment. Si vous voulez
> les informations complètes avant de décider, répondez-moi. Merci !

### B.3 Relance unique (après 5-7 jours, une seule fois)

> Bonjour, petit rappel amical pour l'étude pilote NOETIQ (évaluation
> d'environ 35 minutes, fichier anonymisé seulement si tu es d'accord).
> Aucune obligation : si ce n'est pas le bon moment, aucun souci, je ne
> relancerai pas. Si tu es partant(e), dis-moi et je t'envoie les
> informations complètes. Merci dans tous les cas !

### B.4 Message de clôture (après analyse)

> Merci à toutes les personnes qui ont participé à l'étude pilote
> NOETIQ. Vos passations anonymisées ont permis de repérer les exercices
> trop faciles, trop difficiles ou confus, et de les corriger. L'étude
> ne produit ni QI ni classement : elle sert uniquement à améliorer
> l'application, qui reste un outil d'entraînement expérimental. Merci
> pour votre temps !

## Annexe C — Grille de suivi des participants (sans identifiants)

Un fichier tableur/CSV, une ligne par participant, **aucun nom, aucun
numéro**. Le lien code ↔ contact (volontaires au recontact uniquement)
vit dans un fichier séparé, détruit en fin d'étude.

| Colonne | Contenu |
|---|---|
| `code` | P-001, E-014… |
| `phase` | 1 / 2 / test-retest |
| `mode` | adulte / enfant |
| `tranche_age` | Tranche de l'app |
| `forme` | A / B / C / D (phase 2) |
| `evaluation` | eval-standard (ou autre, phase 1) |
| `date_passation` | Jour (dans la grille seulement ; l'export ne contient que le mois) |
| `consentement` | oral / message ; mineur : parental + assentiment (oui/non) |
| `source_recrutement` | entourage / WhatsApp / école / bouche-à-oreille |
| `scolarisation` | Facultatif : primaire / secondaire / supérieur / autre / refus |
| `familiarite` | Facultatif : faible / moyenne / élevée |
| `amenagements` | Réglages particuliers, lecture assistée, aucun détail médical |
| `statut_journal` | normale / partiellement perturbée / interrompue / techniquement invalide / non enregistré / inconnu (distance) |
| `achevee` | oui / non + moment d'abandon |
| `duree_min` | Durée totale observée ou déclarée |
| `export_recu` | oui / non / inexploitable |
| `fichier` | Nom renommé (§8.3) |
| `incluse_analyse` | oui / non + raison (§7.5) |
| `recontact_ok` | oui / non (test-retest) |
| `notes` | Faits courts : blocage, interruption, retour qualitatif |

## Annexe D — Tableau de décision par exercice (modèle)

| Exercice (id) | Domaine / niveau | n | Réussite | Discrimination (n) | Abandon | Temps médian | Signalements | Relecture | Décision | Vague de retest |
|---|---|---|---|---|---|---|---|---|---|---|
| ex. `…` | Logique / Difficile | 30 | 43 % | 0,31 (30) | 3 % | 48 s | aucun | OK | Conserver | — |

## Annexe E — Fusion des exports pilotes (script externe minimal)

L'app ne fusionnant pas les exports de plusieurs participants, voici le
minimum pour produire un CSV analysable (une ligne par réponse) à partir
du dossier `01-exports-bruts/`. À adapter : les règles de sélection de la
session (§8.1) et de première session complète (§7.5) y sont appliquées
simplement ; la forme et le statut journal viennent du nom de fichier et
de la grille, pas de l'export. Ce script est un outil d'analyse externe,
pas une fonctionnalité de l'app.

```python
import csv, json, pathlib, re, sys

dossier = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "01-exports-bruts")
lignes = []
for chemin in sorted(dossier.glob("pilote_*.json")):
    m = re.match(r"pilote_([A-Z]-\d+)_([A-D])_std_(adulte|enfant)_", chemin.name)
    if not m:
        print("Nom inattendu, ignoré :", chemin.name); continue
    code, forme, mode = m.groups()
    data = json.loads(chemin.read_text(encoding="utf-8"))
    assert data.get("kind") == "pilot-anonymized-export", chemin
    assert data.get("consent", {}).get("granted") is True, chemin
    age = data.get("participant", {}).get("ageBracket")
    # Session du pilote : évaluation standard, difficulté standard,
    # total complet (24 adulte / 18 enfant). Première session complète.
    total_attendu = 24 if mode == "adulte" else 18
    sessions = [s for s in data.get("sessions", [])
                if s.get("testId") == "eval-standard"
                and s.get("difficultyMode") == "standard"
                and s.get("total") == total_attendu]
    if not sessions:
        print("Aucune session standard complète :", chemin.name); continue
    s = sessions[0]
    for d in s.get("details", []):
        lignes.append({
            "code": code, "forme": forme, "mode": mode, "tranche_age": age,
            "mois": s.get("month"), "question_id": d.get("questionId"),
            "domaine": d.get("domain"), "niveau": d.get("level"),
            "categorie": d.get("category"), "juste": int(bool(d.get("correct"))),
            "temps_ms": d.get("responseMs"), "type_erreur": d.get("errorType"),
            "session_pourcent": s.get("percent"),
            "indice_experimental": s.get("experimentalIndex"),
        })

with open("02-fusion/reponses-pilote.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(lignes[0].keys()), delimiter=";")
    w.writeheader(); w.writerows(lignes)
print(len(lignes), "réponses fusionnées")
```

À partir de ce CSV : taux de réussite, difficulté observée, abandon
(« Sans réponse » n'y figure pas comme tel : une non-réponse y est un
`juste = 0` avec type d'erreur éventuel — l'abandon fin par exercice
reste mieux mesuré en présentiel), temps médians, et discrimination
point-bisériale contre le score du reste de la session, aux seuils du
§9.1. Les distracteurs, eux, ne sont pas reconstructibles depuis l'export
pilote (§8.4) : ne pas les inventer.

---

*Fin du protocole v1. Toute modification après le premier participant se
fait par amendement daté en tête de ce fichier, avec la raison — jamais
en silence.*
