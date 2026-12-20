# NOETIQ — Validation finale (étape 46)

Date : 2026-12-20. Périmètre : étapes 1 à 46, avec un contrôle
approfondi des étapes 41 à 46 (passation complète, rapport expert,
laboratoire cognitif, raisonnement non verbal, ergonomie) et une
non-régression des fonctionnalités antérieures.

Principe : **aucune fonctionnalité n'est déclarée opérationnelle sans
test réel**. Ce document distingue ce qui est validé techniquement
(avec preuves chiffrées), ce qui reste expérimental, et ce qui exige
une validation scientifique que le code seul ne peut pas fournir.

## 1. Preuves d'exécution (2026-12-20)

| Contrôle | Résultat |
|---|---|
| `node --check` sur tous les modules JS + service worker | 0 erreur |
| `node tools/verify.mjs` (étendu étapes 41-46) | **111 350 contrôles, 0 échec** |
| `node tools/audit.mjs` | **0 critique, 0 avertissement** ; PWA 71/71 fichiers statiques couverts (100 %), cache v7, chemins relatifs |
| Test DOM jsdom (app réelle bundlée, ancien historique injecté) | **25 contrôles, 0 échec, 0 erreur JS** |
| Tests de modules des étapes 41-42 (assertions dédiées) | 496 assertions OK |
| Tests de modules des étapes 43-44 | 3 987 contrôles OK ; stress 14 200 questions vérifiées |
| Tests ergonomie étape 45 | 27 cas de disposition OK, distribution sur questions réelles vérifiée |

Le test DOM a exercé de bout en bout : passation courte **verrouillée**
complète (configuration, compréhension des consignes, intro phase 1,
familiarisation, évaluation avec transitions, **clôture phase 4**,
enregistrement, rapport expert 12 parties, bascule synthétique,
entrée historique avec `passation` + `lockAnswers`), série de
laboratoire de logique (4 exercices, résumé, historique laboratoire
séparé, historique d'évaluations intact), défi « 5 matrices
successives » démarré avec correction affichée, parcours non verbal
démarré (exemple non noté puis progression), ancien rapport relu.

Non effectué par ce contrôle : test en navigateur réel (rendu visuel
téléphone, installation PWA, masquage d'onglet réel) — à confirmer
après publication. Le rendu a été vérifié en DOM simulé et par
inspection du CSS, pas visuellement sur appareil.

## 2. Fonctionnalités validées techniquement

- **Moteur de questions** : familles, parcours, évaluations
  approfondies, formes parallèles, mémoire/attention, spatial expert,
  double tâche, passation complète, non verbal ; simulations parfait
  (100 %) et tout faux (0 %) par famille/parcours, adulte et enfant.
- **Réponses et corrections** : choix unique/multiple, figures,
  numérique tolérant (virgule, milliers, fractions, unités), texte
  tolérant (accents, articles, une faute dès 5 lettres), séquences,
  positions ; bonne réponse acceptée sur les instances générées
  échantillonnées (mémoire, vitesse, matrices, spatial, laboratoire,
  défis, non verbal).
- **Chronométrage** : compte à rebours total et par question, pause
  onglet masqué, expiration testée, repos configurable, minuteur de
  vérification technique en passation.
- **Sauvegarde et reprise** : session persistée après chaque réponse ;
  reprise fidèle après rechargement, y compris configuration de
  passation, verrouillage et indices verrouillés, étiquettes de
  sections, exemples intercalés non verbaux, journal de session et
  état comportemental.
- **Scores** : indicateurs par domaine/niveau/famille/sous-catégorie,
  indice expérimental 0-100 pondéré, aucun score standard sans normes
  validées (null vérifié), double tâche exclue du scoring (total 0
  prouvé), laboratoire hors historique d'évaluations (prouvé),
  non verbal exclu des agrégats généraux (profil, suivi, psychométrie,
  sélection adaptative).
- **Statistiques** : items (discrimination null si effectif < 10),
  calibration (DIF n≥30, âge n≥20, sinon non calculé), comportement
  observable, variation intra-session normalisée par difficulté.
- **Rapports** : rapport de session, rapport expert 12 parties
  détaillé/synthétique avec commentaires fondés sur les données
  observées (seuils documentés, vocabulaire interdit filtré), rapport
  non verbal spécifique, PDF maison 11 sections aligné sur les
  commentaires experts, anciens rapports et versions de notation relus.
- **Exports** : sauvegarde complète versionnée (laboratoire inclus),
  restauration validée avec retour arrière, export pilote anonymisé
  avec consentement, CSV anti-injection de formule, exports
  examinateur et statistiques anonymisées.
- **Matrices générées** : unicité de la bonne réponse validée par
  régénération, distracteurs à violation unique.
- **Adaptatif** : montée/descente graduelles par domaine, bornées,
  historique de difficulté enregistré.
- **GitHub Pages** : chemins relatifs partout, routage par hash,
  précache PWA complet (71/71), cache v7, aucun chemin absolu.

### Situations limites simulées (étape 46)

Rechargement pendant un exercice (reprise fidèle), perte de connexion
(journal hors ligne/reconnexion), session interrompue (journal +
statut), réponse manquante (détectée à la clôture), question mal
configurée (rejetée par validation de banque), temps écoulé
(expiration du chronomètre), données locales corrompues
(assainissement sans injection, `__proto__` retiré, sauvegarde
étrangère refusée, session corrompue rejetée), banque vide (gérée
sans plantage), évaluations successives (ordre et conservation).

## 3. Fonctionnalités expérimentales (à ne pas surinterpréter)

- Indice de performance 0-100, modes Adaptatif/Expert, analyse
  d'erreurs heuristique, mode examinateur déclaratif.
- Double tâche : interférence descriptive intra-individuelle,
  baseline toujours avant condition double, aucune validation.
- Analyse comportementale : observables uniquement, seuils
  « très rapide » arbitraires mais documentés.
- Variation intra-session : descriptive, jamais un diagnostic de
  fatigue cognitive.
- Formes parallèles : équilibrées par construction, équivalence non
  démontrée.
- Laboratoire cognitif : exploration et entraînement, aucune valeur
  d'évaluation.
- Raisonnement non verbal : limite la dépendance au langage, mais
  **pas** indépendant de la culture, de la familiarité avec les
  puzzles ou de l'expérience scolaire ; pas une mesure universelle.
- Commentaires automatiques du rapport expert : comparaisons
  intra-session à seuils documentés, pas des conclusions cliniques.
- Difficultés des exercices : par construction, non calibrées
  empiriquement ; temps recommandés jamais mesurés sur population.

## 4. Erreurs restantes et limites connues

- Pas de test navigateur réel dans ce contrôle (voir §1) : rendu
  visuel téléphone/sombre/enfant, installation PWA et événements
  réels de visibilité/veille restent à confirmer sur appareil.
- Grille de positions 8×8 : colonnes en style inline (56 px), peut
  déborder sur très petit téléphone ; le CSS ne peut pas la réduire
  sans casser la géométrie des positions.
- Une épreuve spatiale/matricielle chronométrée reçoit sa disposition
  visuelle, pas la disposition chronométrée : ses transitions
  subsistent (compromis de priorité documenté dans
  `js/ergonomics.js`).
- Section « symboles » non verbale : formats mixtes sous une consigne
  générique courte, mitigés par démonstration et exemple en tête de
  section.
- Indices de règle des matrices fixes retirés en non verbal : la
  difficulté réelle peut dépasser le niveau affiché.
- Consignes verbales et situations : relecture humaine toujours
  recommandée.
- Domaine Vitesse toujours plus mince que les autres (répétitions
  possibles en évaluation approfondie et formes parallèles).
- `localStorage` en clair, sans chiffrement ; rôle examinateur
  déclaratif, pas un contrôle d'accès.
- Menu à 15 entrées : défilement nécessaire sur téléphone ;
  Examinateur, Formes parallèles et Mémoire & attention sont
  accessibles via À propos et la page Tests.

## 5. Performance

- Application statique sans dépendance externe ; environ 2,0 Mo de
  projet (icônes incluses), app shell précaché intégralement pour le
  hors ligne.
- Vérification complète exécutée en environ 2 secondes en Node ;
  audit en quelques secondes.
- Stockage borné : historique 200 entrées, entraînement et
  laboratoire 300 chacun, détail comportemental ≤ 100 questions,
  journal ≤ 60 événements.
- Aucune mesure de performance sur appareil réel (Galaxy A15) dans ce
  contrôle : à confirmer après publication.

## 6. Limites psychométriques

- Aucune norme validée intégrée : pas de QI, pas de percentile, pas
  de score standardisé, pas d'âge mental, pas d'intervalle de
  confiance normé. L'architecture les prépare, elle ne les simule pas.
- Aucune étude pilote, aucune analyse d'items sur population, aucune
  fidélité test-retest mesurée, aucune validité convergente démontrée.
- Les statistiques locales (items, calibration, DIF) décrivent les
  données de l'appareil ; elles ne valident pas les exercices.
- Le protocole de validation future est documenté dans `AUDIT.md`
  (pilote, IRT, fidélité, validité, DIF, étalonnage représentatif).
- NOETIQ est un outil d'entraînement expérimental indépendant : pas
  une administration officielle WAIS/WISC, pas un examen
  psychologique professionnel.

## 7. Améliorations recommandées

1. Test navigateur réel complet après publication (téléphone,
   sombre, enfant, PWA, reprise, masquage d'onglet).
2. Enrichir le domaine Vitesse ; relire humainement les consignes
   verbales et situations.
3. Corriger le débordement possible de la grille de positions 8×8
   sur petit écran (côté moteur).
4. Étude pilote réelle avec consentement, puis analyse d'items et
   fidélité avant toute prétention normative.
5. Mesurer les temps recommandés et la difficulté observée sur
   données réelles ; recalibrer les niveaux.
6. Regrouper davantage le menu si l'usage téléphone le demande.
7. Sauvegarde de code à jour après chaque grande étape (le projet a
   déjà été perdu une fois faute de copie).
