# NOETIQ — Audit global et architecture (étape 30)

Date : 2026-12-20. Périmètre : tout le projet (HTML, CSS, JS, PWA,
outils). Cet audit a été fait **avant** les étapes 26-29, comme
demandé, pour identifier modules et dépendances ; les sections 6-8
décrivent l'architecture cible et ce qui a été ajouté ensuite
(éditeur, matrices, statistiques, plateforme).

Règles qui structurent tout le code, inchangées : aucun faux
QI/percentile/diagnostic, indice expérimental 0-100 étiqueté,
exercices originaux (aucun item Raven/WAIS/WISC), entraînement
strictement séparé des évaluations, résultats historiques jamais
modifiés, français partout, contexte haïtien/gourdes, aucune
dépendance externe, chemins relatifs (GitHub Pages `/NOETIQ/`).

## 1. Vue d'ensemble

Application monopage sans backend : `index.html` (coquille) +
routage par hash (`js/app.js`) + modules ES vanilla + `localStorage`
+ service worker (cache statique uniquement). Aucune bibliothèque,
aucun CDN, aucun appel réseau applicatif.

```
index.html ── js/app.js (routeur, lancement des passations)
                │
   ┌────────────┼─────────────────────────────────────────┐
   │ Vues       │ views.js, views-profile/tracking/     │
   │            │ training/examiner/privacy/editor/     │
   │            │ matrix/stats/premium, navigation.js   │
   ├────────────┼─────────────────────────────────────────┤
   │ Moteur     │ test-engine.js (+ timer.js)           │
   │ Banque     │ questions.js, data/*.js,              │
   │            │ generators-extended.js,               │
   │            │ matrix-generator.js,                  │
   │            │ custom-questions.js (éditeur)         │
   │ Scoring    │ scoring.js (brut, indice expérimental)│
   │ Psychom.   │ psychometrics.js (normes, v1.1)       │
   │ Analyse    │ analysis.js (erreurs), tracking.js    │
   │            │ (suivi/comparabilité), item-stats.js  │
   │            │ (statistiques d'items)                │
   │ Rapports   │ results.js, pdf-report.js             │
   │ Historique │ storage.js (schéma v2, assainissement)│
   │ Plateforme │ platform.js (tiers, adaptateurs)      │
   │ Transverse │ config.js, ui.js, settings.js, pwa.js │
   └────────────┴─────────────────────────────────────────┘
```

## 2. Graphe de dépendances (mesuré, avant étapes 26-29)

Imports statiques relevés fichier par fichier. **Aucun cycle.**

- Feuilles pures (aucun import) : `config.js`, `scoring.js`,
  `storage.js`, `ui.js`, `timer.js`, `analysis.js`,
  `generators-extended.js`, `pdf-report.js`, `pwa.js`,
  `data/*.js` (sauf `data/index.js`).
- `questions.js` → config, data, generators-extended
  (+ matrix-generator et custom-questions depuis les étapes 26-27 ;
  `custom-questions.js` → storage/config/scoring, pas de cycle).
- `psychometrics.js` → scoring, storage. `tracking.js` → scoring,
  settings. `training.js` → config, questions, scoring, storage.
  `examiner.js` → config, questions, scoring, storage.
  `settings.js` → storage. `pilot-export.js` → config.
- `test-engine.js` → analysis, config, psychometrics, questions,
  scoring, settings, storage, timer, ui (le plus couplé, c'est le
  moteur : acceptable, il orchestre).
- Vues → modules métier + ui ; `app.js` → tout (composition).
- `platform.js` (étape 29) → storage uniquement ; rien ne dépend
  de lui pour fonctionner (point d'extension, pas un verrou).

Sens de dépendance sain : UI → moteur/métier → données/stockage ;
les modules psychométriques et statistiques ne dépendent jamais de
l'UI et sont testables en Node.

## 3. Modules opérationnels (étapes 1-25, vérifiés)

| Couche | Modules | État |
|---|---|---|
| Moteur d'évaluation | test-engine, timer | Opérationnel : phases mémoire, adaptatif, transitions/pauses, entraînement non noté, reprise de session, accessibilité figée à la passation |
| Banque | questions, data/*, generators-extended | 262 définitions version `2026-12-20-ht`, sélection intelligente anti-répétition, réserve adaptative |
| Scoring | scoring | Brut + indice expérimental pondéré ; correction tolérante (numérique/texte) |
| Psychométrie | psychometrics | Architecture normes complète, `null` sans import validé, version `NOETIQ v1.1` dans chaque rapport |
| Analyse | analysis, tracking | Erreurs classées (heuristique), suivi longitudinal, comparabilité |
| Rapports | results, pdf-report | HTML + PDF A4 maison 11 sections, radar vectoriel |
| Historique | storage | Schéma v2, assainissement à la lecture, sauvegarde/restauration, effacement |
| Entraînement | training, views-training | Séparé strictement, quotidien déterministe, défis, streaks |
| Examinateur | examiner, views-examiner | Rôles locaux déclaratifs, pseudonyme, exports |
| Accessibilité | settings, views-privacy | Thème/contraste/texte/consignes, comparabilité |
| PWA | pwa, service-worker, manifest | Cache statique complet, mise à jour sur action |
| Outils | tools/verify.mjs, tools/audit.mjs | Vérification et audit automatisés |

## 4. Problèmes trouvés à l'audit étape 30

### 4.1 Corrigés dans cette étape

1. **Doublon normes dans `scoring.js`** : un stub historique
   (`NORMS`, `standardizedScore()`, `confidenceInterval()` toujours
   `null`) doublonnait `psychometrics.js` (étape 17), et
   `summarize()` produisait un `standardScore: null` **même avec des
   normes importées** — incohérence psychométrique réelle. Stub
   supprimé ; le scoring brut ne produit aucun score standardisé,
   la couche rapport le demande à `psychometrics.js`.
   `tools/audit.mjs` lisait l'ancien `NORMS` : basculé sur
   `calibrationStatus()`.
2. **Cellules de matrice composites** : `figureSVG` ne savait pas
   superposer plusieurs éléments positionnés dans une cellule
   (nécessaire aux matrices à superposition, étape 27). Ajout de
   `{kind:'composite', items:[…slot 0..3]}` dans `ui.js`, géométrie
   contenue dans la boîte.
3. **Icônes de menu** manquantes pour les nouvelles entrées
   (éditeur, statistiques, premium) : ajoutées au jeu d'icônes SVG.

### 4.2 Connus, non corrigés (décisions documentées)

- **Domaine Vitesse mince** (20 définitions) : répétitions rapides
  en évaluation approfondie (déjà signalé AUDIT.md §0). Le
  générateur de matrices (étape 27) renforce le spatial, pas la
  vitesse.
- **Granularité des profils** : 2 questions/domaine en évaluation
  courte → pas de 50 points ; forces/faiblesses à agréger sur
  plusieurs sessions (déjà signalé).
- **`views.js` et `generators-extended.js` volumineux**
  (~770 et ~1 900 lignes) : fonctionnels et testés, découpage
  possible par famille de vues/générateurs, mais réécriture risquée
  sans bénéfice utilisateur ; les nouvelles vues des étapes 26-29
  sont dans des fichiers séparés pour ne pas aggraver.
- **Temps recommandés par type** jamais mesurés sur des personnes ;
  l'analyse statistique des items (étape 28) donne désormais des
  temps médians locaux réels pour les confronter.
- **Niveaux Facile→Expert supposés**, jamais calibrés : les
  statistiques d'items locales (étape 28) sont l'outil de contrôle,
  pas une validation.
- **localStorage en clair**, quota navigateur, pas de sync :
  assumé et dit dans l'app ; l'étape 29 prépare l'adaptateur cloud
  sans le brancher.
- **Rôle examinateur déclaratif** : pas un contrôle d'accès réel
  (tout est local), dit honnêtement dans l'UI.

### 4.3 Cohérence psychométrique

- Indice 0-100 = % pondéré par niveau, étiqueté expérimental
  partout (UI, PDF, exports).
- Standardisé/percentile/IC : `null` sans table de normes importée
  et validée ; provenance invérifiable par l'app, dit dans l'UI.
- Comparabilité : mode, difficulté, type, source examinateur,
  version de notation, version de banque, accessibilité, et depuis
  l'étape 26 présence de questions personnalisées.
- Entraînement : aucun indice, historique séparé, marque seulement
  les questions comme vues.
- Aucune interprétation « QI en hausse » ; effet d'apprentissage
  mentionné dans suivi et rapports.

## 5. Conservation des résultats

- Entrées d'historique assainies à la lecture (`cleanHistoryEntry`),
  champs inconnus ignorés, anciens formats relisibles.
- Ids de questions stables ; toute adaptation de contenu crée une
  nouvelle version de banque (`itemBankVersion` dans l'entrée).
- L'éditeur (étape 26) ne peut ni modifier la banque officielle ni
  l'historique ; ses questions sont préfixées `custom-`, stockées à
  part, comptées dans l'entrée (`customQuestionCount`) quand elles
  sont incluses dans une évaluation — uniquement sur activation
  explicite de l'utilisateur.
- Sauvegarde complète versionnée + restauration validée avec
  rollback (étape 23) ; la clé des questions personnalisées fait
  partie des données exportables/effaçables.

## 6. Architecture cible (frontières)

```
UI (vues, navigation)
  └─ Moteur d'évaluation (test-engine) ── Banque (questions,
  │     data, générateurs, matrices, personnalisées)
  ├─ Scoring brut (scoring) ── Modèles psychométriques
  │     (psychometrics : normes, fidélité, items)
  ├─ Analyse (analysis, tracking, item-stats)
  ├─ Rapports (results, pdf-report)
  └─ Historique/Stockage (storage ← adaptateur platform)
Plateforme (platform) : tiers, feature flags, adaptateurs
  comptes/sync/licences — points d'extension, aucun verrou.
```

Règles de frontière : les modules métier ne touchent pas le DOM ;
l'UI ne calcule aucun score ; le stockage est le seul accès à
`localStorage` (via `load/save/remove`) ; toute nouvelle
fonctionnalité premium future passe par `platform.js` sans
verrouiller l'existant.

## 7. Étapes 26-29 : ce qui a été ajouté

- **26 Éditeur** : `js/custom-questions.js` (validation, SVG
  assaini liste blanche, import/export JSON strict) +
  `js/views-editor.js`. Média rendu via `<img data:>` (scripts
  inertes), stockage séparé, inclusion évaluations opt-in marquée.
- **27 Matrices** : `js/matrix-generator.js` (règles combinables,
  distracteurs à violation unique, validateur d'unicité,
  régénération jusqu'à réponse unique garantie) +
  `js/views-matrix.js` (atelier). 12 définitions intégrées à la
  banque raisonnement/spatial.
- **28 Statistiques d'items** : `js/item-stats.js` (réussite,
  médiane, abandon, distribution, discrimination point-bisériale
  avec seuil d'effectif, signalements) + `js/views-stats.js`.
  Export anonymisé ; avertissement non-validation.
- **29 Plateforme** : `js/platform.js` (tiers Gratuit/Premium/
  Professionnel, registre de fonctionnalités — tout l'existant en
  gratuit disponible, premium/pro « à venir », adaptateurs
  comptes/sync/licences honnêtes) + `js/views-premium.js`.
  Aucun paiement, aucun verrou, GitHub Pages conservé.

## 8. Feuille de route et limites d'architecture

Fait / expérimental / à valider : voir AUDIT.md §0 et la page
À propos. Pour évoluer sans casser :

1. **Comptes/sync** : brancher un vrai `SyncProvider` derrière
   `platform.js` ; le stockage local reste la source hors ligne,
   résolution de conflits à concevoir (historique append-only :
   fusion par id d'entrée envisageable).
2. **Multi-utilisateurs/groupes** : profils locaux multiples
   d'abord (préfixe de clés), puis espace pro serveur.
3. **Licences/premium** : vérification côté serveur indispensable ;
   tout verrou purement local serait contournable — ne pas en
   mettre.
4. **Nouvelles batteries** : nouvelles familles = entrée `config.js`
   + banque `data/` ; le moteur et le scoring sont génériques.
5. **Validation scientifique** : protocole dans AUDIT.md §8
   (pilote, items/IRT, fidélité, validité, DIF, étalonnage) ;
   les statistiques locales de l'étape 28 et l'export pilote
   anonymisé en sont les instruments préparatoires, pas la preuve.
6. **Dette connue** : découpage de `views.js` /
   `generators-extended.js`, enrichissement du domaine Vitesse,
   mesure réelle des temps recommandés.

Limite structurelle assumée : sans backend, pas de normes
vérifiables, pas de comptes réels, pas de licence opposable.
L'architecture prépare ces évolutions sans les simuler.

## Étapes 31-35 (2026-12-20)

- **Cadre psychométrique (31)** : `psychometrics.js` formalise bruts,
  sous-épreuves, composites expérimentaux, standardisés, percentiles,
  intervalles de confiance, SEM, fidélité, validité, versions. Chaque
  norme porte id, version, population, tranche d'âge, date de validation,
  provenance, méthode et statut (Expérimental / En cours de validation /
  Validé selon un protocole documenté). Seul le statut Validé autorise
  standardisés/percentiles ; anciennes tables reclassées Expérimental.
  Observé ≠ validé, affiché dans les rapports.
- **Calibration (32)** : `item-stats.js` ajoute distracteurs, difficulté
  observée vs déclarée, comparaison d'âge (n≥20/groupe), DIF ajusté +
  Mantel-Haenszel (n≥30/groupe), sinon non calculé avec raison.
  Structures TCT/IRT prêtes, paramètres a/b/c null tant que non calibrés.
  Un taux de réussite satisfaisant ne valide jamais un exercice.
- **Formes parallèles (33)** : `parallel-forms.js`, formes A-D
  déterministes et reproductibles pour les 3 évaluations, plan équilibré
  domaines/niveaux, définitions fixes jamais partagées entre formes
  (mesuré), forme enregistrée dans l'historique, rotation suggérée,
  protocole et analyse test-retest descriptifs. Équivalence NON démontrée.
- **Mémoire avancée (34)** : 42 définitions, 10 types, rappel différé
  réel (présentation → interférences → rappel → reconnaissance, délai
  réel enregistré, reprise conservée). Banque totale 342 adulte / 186
  enfant, version `2026-12-20-ht-mematt`.
- **Attention/flexibilité (35)** : 32 définitions, sélective/soutenue
  (dépliée essai par essai : omissions, fausses détections, variabilité)/
  flexibilité (persévération, coût de changement). Rattachement :
  mémoire→memory, sélective/soutenue→speed, flexibilité→logic ;
  radar 6 axes et comparabilité des anciens rapports préservés.
  Pas des mesures cliniques de fonctions exécutives.

## Étapes 36-40 (2026-12-20)

- **Spatial expert (36)** : `data/spatial-expert.js` (75 définitions,
  15/sous-catégorie) + `spatial-expert.js` (vérificateur pur : unicité
  re-dérivée, géométrie contenue). Intégré à la banque reasoning,
  mélange des choix remappé. Banque 417/221, version
  `2026-12-20-ht-spatial`. Difficultés par construction, non calibrées.
- **Double tâche (37)** : `dual-task.js` + `views-dual-task.js`,
  blocs intacts uniquement (jamais dans les pools de sélection),
  `kind/source:'dual-task'`, détails dans `entry.dualTask` séparé,
  exclusion du scoring par filtre explicite + `practice:true` en
  garde-fou, exclue des moyennes/profil/suivi/formes/pilote.
  Interférence descriptive intra-individuelle, restitution sans
  baseline appariée déclarée non mesurable.
- **Comportement (38)** : `behavior.js` pur + instrumentation moteur
  (bornée : détail ≤100 questions), page `#/comportement` graphiques
  SVG. Observables uniquement, aucun diagnostic, désactivable
  (`recordBehavior`), entraînement exclu.
- **Conditions (39)** : `session-conditions.js`, journal borné
  ≤60 événements persisté session+historique, statuts prudentes,
  reprise conservée. Collecte minimale transparente, aucune
  caméra/micro/biométrie, jamais de disqualification automatique.
- **Fatigue/effort (40)** : `fatigue.js` pur, tiers normalisés par
  difficulté, interruptions croisées journal, indicateur descriptif,
  repos configurable (`restBreakSec`) aux transitions. Observations
  ≠ interprétations ; aucune affirmation de fatigue cognitive.
- Navigation regroupée à 15 entrées (Éditeur/Statistiques via
  À propos ; Double tâche et Comportement & conditions au menu).
  PWA cache v6, couverture complète vérifiée.

## Étapes 41-46 (2026-12-20)

- **Passation complète (41)** : `passation.js` pur (5 phases, 6
  configurations, vérification technique, compréhension, complétude)
  + `views-passation.js` ; moteur : stepper de phases, verrouillage
  des réponses après validation (`lockAnswers`, indices verrouillés
  persistés, aucun retour arrière), phase de clôture avec
  vérification de complétude avant enregistrement définitif,
  configuration enregistrée dans session et historique.
- **Rapport expert (42)** : `expert-report.js` pur (12 sections,
  commentaires à seuils documentés depuis les données observées,
  filtre de vocabulaire interdit, anciennes entrées = « non
  enregistré ») + `views-expert-report.js` (détaillé/synthétique,
  graphique SVG) ; PDF maison aligné (commentaires en conclusion,
  11 sections conservées).
- **Laboratoire (43)** : `lab.js` (6 laboratoires sur la banque,
  défis générés jouables, statistiques) + `views-lab.js` ; moteur en
  mode entraînement, historique `labHistory` séparé (sauvegarde
  incluse), jamais dans l'indice ni le profil.
- **Non verbal (44)** : `nonverbal.js` (critères d'éligibilité
  documentés, 151/417 définitions éligibles, exemples non notés par
  type intercalés, consignes courtes auto-suffisantes, rotations
  générées à unicité vérifiée) + `views-nonverbal.js` ;
  `kind/source:'nonverbal'`, exclu des agrégats généraux, rapport
  spécifique, avertissement culture/scolarité explicite.
- **Ergonomie (45)** : `ergonomics.js` pur (5 dispositions, priorité
  documentée, `LAYOUT_VERSION` dans l'instantané de comparabilité,
  changements signalés dans À propos), CSS responsive sans
  suppression de règles, prévisualisation éditeur avant publication
  (téléphone/ordinateur).
- **Validation (46)** : `tools/verify.mjs` étendu (situations
  limites simulées : rechargement, hors ligne, interruption,
  réponse manquante, question mal configurée, temps écoulé, données
  corrompues, banque vide, évaluations successives, GitHub Pages) et
  `VALIDATION.md`. Navigation regroupée à 15 entrées. PWA cache v7,
  couverture 71/71 vérifiée par l'audit.

## Renfort Vitesse (2026-12-20)

- **Vitesse étendue** : `data/speed-extended.js` (32 définitions
  générées `spd-21..52`, 8 types × 4 niveaux, générateurs paramétrés,
  mélange des choix remappé, `params.check` pour re-dériver la bonne
  réponse, vérificateur pur `verifySpeedExtendedInstance`). Intégrée à
  la famille/domaine `speed` dans `questions.js` (entraînement,
  évaluations et formes parallèles la tirent sans changement de pool :
  18 définitions/niveau pour 8 emplacements en approfondie adulte,
  aucune réutilisation entre formes A-D). Banque 449/237, domaine
  vitesse 72 (36 enfant), version `2026-12-20-ht-spatial-vitesse`.
  Preuves : `tools/verify-speed.mjs` (9 600 instances, 40 200 SVG
  parsés, près de 1 000 contrôles, 0 échec). Précache SW complété
  (`speed-extended.js`) ; bump de `CACHE_VERSION` à faire à
  l'intégration/publication.
