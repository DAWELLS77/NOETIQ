# NOETIQ

Plateforme web d'**entraînement cognitif** : raisonnement logique et visuel,
raisonnement numérique, compréhension verbale, mémoire de travail, vitesse de
traitement et intelligence spatiale.

> **Avertissement psychométrique** — NOETIQ est un outil d'entraînement.
> Tous les exercices sont originaux, inspirés des grands domaines étudiés en
> psychométrie, **sans reproduire les items ni les normes** des tests
> commerciaux (WAIS, WISC, Raven…). Les évaluations sont expérimentales :
> elles ne remplacent pas un examen psychologique professionnel et ne
> produisent **pas de QI clinique**. Aucun pourcentage de réussite n'est
> transformé en QI ; seuls des indicateurs de performance et un indice de
> performance expérimental (0-100) sont affichés.

## Fonctionnalités

- **5 familles de tests** : Raisonnement logique & visuel (24 exercices,
  figures SVG), Numérique (24), Verbal (24), Mémoire de travail (20,
  séquences générées aléatoirement), Vitesse de traitement (20, chronométrés
  à la milliseconde, vitesse et précision rapportées séparément).
- **4 parcours** : Découverte, Évaluation complète, Raisonnement, Express.
- **Parcours Adulte / Enfant** : inspirés des *domaines* des batteries type
  WAIS-IV/V (adulte) et WISC-V (enfant) — jamais de leurs questions ni de
  leurs normes. Le mode enfant ajuste niveaux servis (Facile/Intermédiaire),
  durées (×1,5), nombre de questions, ton des consignes et thème visuel.
  Aucune donnée personnelle n'est requise pour un enfant.
- **Moteur de test** : une question à la fois, progression, pastilles de
  navigation (si retour autorisé), chronomètre total et par question
  (pause automatique quand l'onglet est masqué), sauvegarde automatique de
  session et reprise, confirmation de fin si questions sans réponse.
- **Types de questions** : QCM, réponse numérique (virgule, fractions et
  unités acceptées), réponse texte (accents/casse/articles ignorés, une faute
  tolérée dès 5 lettres), figures SVG, matrices à case manquante, sélection
  multiple exacte, mémorisation de séquences (endroit/envers), positions à
  retrouver, exercices de vitesse générés.
- **Scoring (étape 7)** : indicateurs distincts par module, domaine et niveau
  (bonnes/mauvaises réponses, % de réussite, temps moyen et total,
  performance par difficulté), **profil cognitif en 6 domaines** avec
  graphique radar SVG, points forts et domaines à travailler.
  L'architecture prévoit l'intégration ultérieure de normes validées, scores
  standardisés et intervalles de confiance (`NORMS`, `standardizedScore()`,
  `confidenceInterval()` dans `js/scoring.js`, actuellement non calibrés).
- **Rapports et historique (étape 8)** : rapport complet après chaque
  évaluation (date, parcours, durée, résultats par domaine, radar, corrigé
  détaillé), réouverture d'anciens rapports, suppression, comparaison de deux
  évaluations (radar superposé), impression / export PDF via le navigateur
  (`window.print`, feuille de style d'impression dédiée). Les comparaisons
  mentionnent les effets d'apprentissage.
- **Profil local** : pseudo, tranche d'âge, mode adulte/enfant, taille du
  texte, animations réduites, affichage du chronomètre, export JSON,
  suppression totale des données.
- **Accessibilité** : navigation clavier avec focus visible, lien « aller au
  contenu », `prefers-reduced-motion` respecté, responsive
  téléphone/tablette/desktop (menu vertical ligne par ligne sur mobile, navigation horizontale sur desktop).

## Architecture

HTML5 / CSS3 / JavaScript vanilla (modules ES), aucun backend, aucune
dépendance externe. Persistance en `localStorage` (repli mémoire si bloqué).
Routage par hash (`#/`, `#/tests`, `#/test/<id>`, `#/resultats`,
`#/rapport/<id>`, `#/comparer/<a>/<b>`, `#/profil`, `#/apropos`), compatible
GitHub Pages. Tous les chemins sont relatifs.

```
index.html            Coquille de l'application
css/style.css         Styles (+ thème enfant, styles d'impression)
js/app.js             Routage, préférences, lancement des tests
js/navigation.js      Menu vertical mobile / navigation haute desktop
js/analysis.js        Analyse des erreurs (étape 13)
js/data/extended.js   Banque étendue : 15 catégories (étape 14)
js/generators-extended.js  Générateurs paramétrés de la banque étendue
js/config.js          Familles, parcours, modes adulte/enfant
js/views.js           Accueil, tests, détail, résultats, profil, à propos
js/test-engine.js     Moteur de test (timers, session, rendu des questions)
js/questions.js       Registre, validation, génération mémoire/vitesse
js/scoring.js         Correction tolérante, indicateurs, profil 6 domaines,
                      architecture de normes (non calibrée)
js/results.js         Rapports, radar SVG, comparaisons, tableau de bord
js/storage.js         localStorage + repli mémoire, export/effacement
js/timer.js           Chronomètres (pause si onglet masqué)
js/ui.js              Échappement, icônes SVG, figures SVG depuis JSON
js/data/              Banques de questions (une par famille) + index.js
tools/verify.mjs      Vérification automatique des banques et du scoring
```

Le contenu est séparé de la logique : les questions sont des objets JSON
dans `js/data/`, les figures et grilles sont décrites en JSON et rendues en
SVG (aucune image externe).

### Ajouter une banque de questions

1. Créer `js/data/<famille>.js` exportant un tableau de questions
   (`id` unique, `family`, `domain`, `type`, `level`, `category`, `prompt`,
   `answer`, `explanation`, plus `choices`/`accepted` selon le type).
2. L'enregistrer dans `js/data/index.js` sous l'id de la famille.
3. Déclarer la famille dans `js/config.js` si elle est nouvelle.
4. Lancer `node tools/verify.mjs` : une banque invalide est ignorée au
   chargement (message console) plutôt que de bloquer l'application.

## Installation et lancement local

Les modules ES exigent un serveur HTTP (l'ouverture directe en `file://` ne
fonctionne pas) :

```bash
cd iq-test-pro
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

## Publication sur GitHub Pages

1. Pousser le contenu du dossier dans un dépôt GitHub.
2. Dans le dépôt : **Settings → Pages → Build and deployment → Source :
   Deploy from a branch**, branche `main`, dossier `/ (root)`.
3. Le site est publié à `https://<utilisateur>.github.io/<depot>/`.
   Le routage par hash et les chemins relatifs rendent l'app entièrement
   fonctionnelle sans configuration supplémentaire.

## Vérification

```bash
node tools/verify.mjs
```

Contrôle chaque question (id unique, bonne réponse présente et unique,
explication), recalcule les réponses numériques, instancie 200 tirages de
chaque exercice mémoire/vitesse, simule des parcours parfaits (100 %) et
tout faux (0 %) par famille et par parcours (adulte et enfant), et vérifie
les indicateurs de scoring des 6 domaines.

## Limites psychométriques

- Aucune norme d'âge ni étalonnage : les pourcentages et l'indice
  expérimental décrivent une performance sur ces exercices précis, rien de
  plus.
- Malgré l'étoffement (banque de base + 150 exercices étendus générés), la
  fidélité de mesure reste faible et les scores fluctuent d'une session à l'autre.
- Effets d'apprentissage : refaire les mêmes exercices améliore le score par
  familiarité, pas nécessairement par progrès cognitif général.
- Les questions verbales reposent sur un jugement linguistique ; une relecture
  humaine reste recommandée avant tout usage sérieux.
- Pour un bilan cognitif réel, consulter un psychologue qualifié utilisant
  des instruments validés et étalonnés.


## Étapes 11 à 15

- **Banque intelligente (11)** : métadonnées par question (domaine,
  sous-catégorie, difficulté, type de réponse, durée recommandée, barème,
  explication, id stable), historique d'utilisation local et sélection
  aléatoire pondérée (questions jamais vues favorisées, niveau cible selon
  les performances passées, diversité des sous-catégories, aucune répétition
  dans un test). Pour ajouter des questions : créer des définitions dans
  `js/data/*.js` ou des générateurs dans `js/data/extended.js` +
  `js/generators-extended.js`, avec des ids uniques jamais réutilisés.
- **Difficulté adaptative (12)** : modes Standard / Adaptatif / Expert,
  choisis avant le test. En adaptatif, la difficulté évolue par domaine
  (2 réussites → niveau supérieur, 2 erreurs → niveau inférieur, toujours
  graduellement) avec historique de difficulté dans le rapport. Scores
  expérimentaux, pas un QI standardisé.
- **Analyse des erreurs (13)** : page « Analyse cognitive » (#/analyse) —
  types d'erreurs heuristiques, catégories les plus difficiles/réussies,
  corrections expliquées, exercices recommandés. Aucune déduction de trouble.
- **Nouveaux exercices (14)** : 15 catégories supplémentaires × 10
  exercices générés (analogies visuelles, puzzles géométriques, rotation
  3D, déductif, inductif, séquentiel, classement de formes, mémoire
  visuelle et auditive simulée, situations, relations spatiales, règles
  cachées, conditionnel, problèmes multi-étapes, structures).
- **Évaluation approfondie (15)** : batteries courte / standard /
  approfondie sur les 6 domaines, accueil formel, entraînement non noté,
  transitions et pauses facultatives entre domaines, rapport complet.
  Présentation formelle, sans usurpation : pas une administration
  officielle WAIS/WISC, pas de QI.

## Étapes 16 à 20

- **Profil cognitif détaillé (16)** : page « Profil cognitif »
  (#/profil-cognitif) — indice expérimental moyen, précision, temps moyen,
  régularité (écart-type entre sessions, expliqué simplement), résultats par
  domaine et sous-catégorie, difficultés récurrentes, performances
  **relatives à soi-même** (jamais à une population). Graphiques SVG maison :
  radar 6 axes, histogramme des réussites, courbe d'évolution, comparaison
  des domaines, répartition des erreurs, chacun avec une explication
  accessible. Imprimable. Aucun percentile, âge mental ni QI.
- **Normes psychométriques (17)** : architecture modulaire
  (`js/psychometrics.js`) — scores bruts, scores standardisés, percentiles,
  intervalles de confiance, normes par âge, étalonnage, fidélité, validité,
  analyse des items (statistiques descriptives locales étiquetées comme
  telles). **Sans table de normes validées importée, score standardisé,
  percentile et intervalle de confiance valent `null`** et l'interface le
  dit explicitement. Chaque rapport affiche la version du système de
  notation (`Notation NOETIQ v1.1 — expérimental, sans normes validées`).
  Import d'une table normative depuis le Profil, au format JSON strict
  ci-dessous ; toute table invalide ou incomplète est refusée sans écraser
  l'existante. L'app ne peut pas vérifier la provenance scientifique d'une
  table : n'importer que des normes obtenues légalement et validées.
- **Comparaison et suivi (18)** : page « Suivi & comparaison » (#/suivi) —
  timeline chronologique interactive, filtres (date, type, domaine, mode de
  difficulté), comparaison de 2 sessions et multi-sessions, évolution par
  domaine, vitesse et précision, détection prudente de progrès/baisses
  (seuil, effet d'apprentissage), avertissements quand deux évaluations ne
  sont pas comparables (mode enfant/adulte, difficulté, type, source
  examinateur, version de notation, durées/totaux très différents). Une
  hausse de score n'est jamais interprétée comme une hausse de QI.
- **Entraînement cognitif (19)** : page « Entraînement » (#/entrainement) —
  6 entraînements (logique, numérique, verbal, mémoire, spatial, vitesse),
  exercices quotidiens (sélection déterministe par date), défis progressifs,
  objectifs personnels hebdomadaires, séries de jours consécutifs, niveaux
  d'entraînement débutant → expert, correction immédiate détaillée.
  **Séparation stricte** : historique d'entraînement sous une clé
  localStorage distincte (`trainingHistory`), jamais fusionné avec les
  évaluations, aucun score psychométrique n'en est issu. L'entraînement
  marque les questions comme vues (évite les répétitions en évaluation)
  sans affecter aucun score.
- **Mode examinateur (20)** : page « Examinateur » (#/examinateur) — deux
  rôles déclarés (Participant / Examinateur, capacités dans
  `js/examiner.js`), préparation de sessions (pseudonyme libre, aucune
  donnée personnelle obligatoire, parcours/modules/durées configurables),
  lancement, consultation des réponses et résultats, observations libres,
  rapport imprimable, exports JSON et CSV. Les entrées d'historique portent
  `source: 'examiner'`. Tout est local : le rôle n'est **pas** un contrôle
  d'accès réel, et le mode examinateur n'est ni une certification
  professionnelle ni un substitut d'administration standardisée.

### Format d'import d'une table normative (étape 17)

```json
{
  "version": "identifiant de la table (chaîne non vide)",
  "source": "organisme / publication d'origine (chaîne non vide)",
  "validated": true,
  "issuedAt": "2026-01-15",
  "ageBrackets": {
    "18-24 ans": {
      "domains": {
        "logic":   { "mean": 62.5, "sd": 14.2, "reliability": 0.87 },
        "numeric": { "mean": 58.0, "sd": 15.1 }
      }
    }
  }
}
```

`mean`/`sd` portent sur le score brut en % de réussite (0-100) du domaine
dans la tranche d'âge ; `reliability` (optionnel, dans (0, 1]) sert à
l'intervalle de confiance. Domaines connus uniquement : `logic`, `numeric`,
`verbal`, `memory`, `speed`, `spatial`. Schéma strict : clés inconnues,
`validated` différent de `true`, version/source absentes, `mean` hors
[0, 100], `sd` ≤ 0 ou structure incomplète → table refusée entière.
Même avec des normes importées, le résultat s'appelle « score standard »
(moyenne 100, écart-type 15), jamais « QI », et sa validité dépend
entièrement de la table importée. Aucune table n'est fournie par défaut.

## Étape 21 — Accessibilité et personnalisation

Page **Paramètres** (`#/parametres`, entrée du menu vertical + liens de pied
de page ; le Profil y renvoie). Réglages persistés dans la clé localStorage
`iqtestpro.settings` (module `js/settings.js`), appliqués immédiatement :

- **Thème** automatique (`prefers-color-scheme`, suivi en direct), clair ou
  sombre forcé. Le thème couvre toute l'interface, y compris les graphiques
  et figures SVG (couleurs en dur rattrapées par sélecteurs CSS sur les
  attributs SVG) et le mode enfant ; l'impression reste toujours en clair.
  Un script inline dans `index.html` pose le thème avant le premier rendu
  (anti-flash).
- **Taille du texte** : petite / normale / grande / très grande.
- **Contraste élevé** (par-dessus clair et sombre) + respect de
  `forced-colors` (mode contraste forcé du système).
- **Consignes simplifiées** (langage simple) : accueil, page Tests,
  consignes de chaque test, introduction et transitions des évaluations,
  aides pendant les questions, pages Paramètres/Confidentialité.
- **Animations désactivables**, en plus du respect automatique de
  `prefers-reduced-motion`.
- **Chronomètre affichable/masquable** pendant les tests.
- **Clavier** : focus toujours visible, ordre de tabulation = ordre de
  lecture, lien « Aller au contenu » fonctionnel, `Échap` ferme le menu,
  raccourcis pendant un test (`1` à `9` = choisir une réponse,
  `←`/`→` = naviguer si autorisé), documentés dans les Paramètres et les
  consignes. Zones tactiles ≥ 44 px. Indicateurs jamais par la seule
  couleur (✓/✗/⚠, coche sur la réponse choisie, écarts signés).

**Comparabilité (critique)** : les réglages pouvant influencer une
passation sont figés au début de chaque test et écrits dans l'entrée
d'historique (et d'entraînement) sous le champ **`accessibility`** :
`{ theme, resolvedTheme, textSize, highContrast, simpleLanguage,
reducedMotion, systemReducedMotion, effectiveReducedMotion, showTimer,
resumedWithDifferentSettings? }`. Le rapport les affiche ; la comparaison
de deux rapports et les avertissements de comparabilité du Suivi
(`comparabilityWarnings`) signalent toute différence effective (thème
résolu, animations effectives…) et le cas « inconnu » pour les anciennes
entrées antérieures à cette étape. Compatibilité ascendante : les anciens
réglages du profil (`textSize`, `reducedMotion`, `showTimer`) sont repris
automatiquement et resynchronisés.

## Étape 23 — Sécurité et confidentialité

Pages **Confidentialité** (`#/confidentialite`) et **Gestion des données**
(`#/donnees`), liens de pied de page + renvois depuis Profil/Paramètres.

- **Inventaire honnête** : tout vit en clair dans `localStorage`
  (clés `iqtestpro.*` listées une à une sur la page Confidentialité),
  **sans chiffrement** — NOETIQ ne prétend pas le contraire. Aucun compte,
  aucun serveur, **aucune dépendance externe** (aucune police/script/image
  chargés depuis internet ; la police « Inter » nommée dans le CSS n'est pas
  téléchargée, repli système), aucun traceur. Limites dites : quota
  navigateur (~5 Mio), effacement par le navigateur/navigation privée,
  accès par toute personne ayant l'appareil déverrouillé.
- **Enfants** : surnom et tranche d'âge optionnels (peuvent rester vides),
  aucun nom réel/date de naissance/coordonnée demandés ; pseudonyme en mode
  examinateur.
- **Schéma de données versionné** (`iqtestpro.schemaVersion`, actuellement
  v2 ; les données antérieures sans version = v1, migration non
  destructive au démarrage).
- **Sauvegarde complète** : export JSON versionné
  `{ app, exportType:'full-backup', schemaVersion, exportedAt, data:{…} }`
  incluant profil, paramètres, historique, **session en cours**,
  entraînement, sessions examinateur et normes importées (l'ancien export
  ne les incluait pas tous). **Restauration validée** : fichier borné
  (10 Mio), validation complète sans écriture (application, version de
  schéma, types, bornes), aperçu + confirmation, remplacement exact,
  retour arrière si une écriture échoue, anciennes sauvegardes v1 à plat
  acceptées, table de normes revalidée avant activation.
- **Suppression complète** : confirmation explicite (case + double clic),
  effacement de toutes les clés connues et du cache mémoire des normes.
- **Durcissement** (audit réel, failles corrigées) :
  - toute donnée relue ou importée est **assainie** à la lecture
    (`js/storage.js` : types coercés, chaînes/nombres bornés, clés
    `__proto__`/`constructor` retirées) — un historique corrompu ou une
    sauvegarde piégée ne peut plus injecter de HTML via les champs
    numériques ou les figures ;
  - couleurs et valeurs numériques des figures SVG validées avant
    interpolation dans les attributs (`js/ui.js`) ;
  - export CSV examinateur protégé contre l'injection de formules
    tableur (`=`, `+`, `-`, `@` en tête de cellule) ;
  - imports de fichiers bornés en taille (normes 1 Mio, sauvegarde 10 Mio)
    avant lecture ;
  - JSON corrompu détecté et signalé **sans écraser** la valeur d'origine ;
  - échec d'écriture (stockage plein/bloqué) signalé à l'utilisateur
    (session non sauvegardée, résultat non enregistré) au lieu d'une perte
    silencieuse ;
  - les champs utilisateur (surnom, pseudonyme, observations, réponses
    texte, version/source des normes) étaient déjà échappés à l'affichage
    (`esc()`) : vérifié un à un, aucun trou trouvé sur ces chemins.

## Étape 22 — Rapport PDF professionnel

`js/pdf-report.js` : générateur PDF maison, 100 % local, sans backend ni
CDN ni bibliothèque tierce (choix justifié : hors ligne garanti, aucune
licence, besoin borné texte/tableaux/radar vectoriel). Bouton « Rapport
PDF » sur chaque rapport de session et sur le rapport examinateur.
Document A4 paginé : couverture, identification, présentation, résumé,
radar vectoriel, domaines, erreurs, temps de réponse, observations,
limites, conclusion descriptive ; en-têtes/pieds de page, date de
génération, identifiant de rapport, version de notation. Aucun
diagnostic, aucun QI clinique. Encodage WinAnsi (accents français
natifs ; caractères hors WinAnsi translittérés, documenté dans le module).

## Étape 24 — PWA hors ligne

`manifest.json` + `service-worker.js` + `icons/` : installation Android/
ordinateur, fonctionnement hors ligne après premier chargement complet.
Chemins 100 % relatifs (compatible sous-répertoire GitHub Pages
`/NOETIQ/`). Le service worker ne met en cache que l'app shell statique
(HTML, CSS, JS, manifest, icônes) — jamais de données personnelles,
jamais `localStorage`. Mise à jour par bannière, rechargement uniquement
sur action de l'utilisateur, jamais pendant un test.

## Étape 25 — Audit scientifique et qualité

`AUDIT.md` : rapport d'audit technique et psychométrique (chiffres réels,
terminé / expérimental / nécessite une validation scientifique, protocole
de validation future). `tools/audit.mjs` : audit automatisé réutilisable
(`node tools/audit.mjs`, `--json`). `js/pilot-export.js` : export
anonymisé pour étude pilote, consentement explicite obligatoire, aucune
donnée personnelle ; branché dans Gestion des données.

## Adaptation culturelle haïtienne (2026-12-20)

Suite à l'audit (étape 25, `AUDIT.md` §7) et à la décision du porteur
du projet, le contenu des exercices est adapté au contexte haïtien :
monnaie en **gourdes** (en toutes lettres, montants réalistes,
réponses recalculées), prénoms courants en Haïti, contextes locaux
(marché, tap-tap, football, mangues). Ids des questions stables ;
version de banque `ITEM_BANK_VERSION = '2026-12-20-ht'`
(`js/questions.js`), enregistrée dans chaque nouvelle entrée
d'historique pour la comparabilité. Un garde-fou de
`tools/verify.mjs` interdit le retour des euros dans les exercices.


## Étapes 26 à 30 — Éditeur, matrices, statistiques, plateforme, architecture

- **Étape 30 (audit global)** : `ARCHITECTURE.md` décrit les couches
  (moteur, banque, psychométrie, scoring, analyse, rapports,
  historique, UI), le graphe de dépendances (aucun cycle), les
  problèmes trouvés et la feuille de route. Doublon corrigé : l'ancien
  stub de normes de `js/scoring.js` a été supprimé au profit de
  `js/psychometrics.js`.
- **Étape 26 (éditeur)** : `js/custom-questions.js` +
  `js/views-editor.js` (`#/editeur`). Questions personnalisées
  préfixées `custom-`, validation automatique, SVG assaini par liste
  blanche rendu via `<img data:>`, image bornée à 300 Ko,
  import/export JSON strict sans écrasement silencieux. Entraînement :
  toujours incluses ; évaluations : uniquement sur activation
  explicite, comptées dans l'historique (`customQuestionCount`) pour
  la comparabilité. Banque officielle et résultats historiques
  non modifiables.
- **Étape 27 (matrices)** : `js/matrix-generator.js` (8 types de
  règles combinables, distracteurs à violation unique, validateur
  d'unicité avec régénération) + atelier `#/matrices` ; 12
  définitions `mat-gen-*` intégrées à la banque raisonnement/spatial.
  Matrices originales, aucun item Raven.
- **Étape 28 (statistiques d'items)** : `js/item-stats.js` +
  `#/statistiques`. Réussite, temps médian, abandon, distribution,
  discrimination point-bisériale (null si effectif < 10),
  signalements (trop facile/difficile, ambiguë, peu discriminante,
  erreur possible), export anonymisé JSON/CSV. L'analyse automatique
  ne valide pas psychométriquement un exercice.
- **Étape 29 (plateforme)** : `js/platform.js` (tiers
  Gratuit/Premium/Professionnel, registre de fonctionnalités,
  adaptateurs comptes/sync/licences) + `#/premium`. Tout l'existant
  reste gratuit et disponible ; premium/pro « à venir », aucun
  paiement, aucun verrou, GitHub Pages conservé.
- PWA : cache `noetiq-shell-v4`, couverture complète des nouveaux
  fichiers vérifiée par `tools/verify.mjs`.

## Étapes 31-35

Cadre psychométrique à statuts de normes (seul « Validé selon un protocole
documenté » autorise standardisés/percentiles ; anciennes tables
reclassées « Expérimental »), calibration des items (distracteurs, DIF et
comparaison d'âge seulement si effectifs suffisants, paramètres IRT null
tant que non calibrés), formes parallèles A-D reproductibles (équivalence
non démontrée), batterie Mémoire & attention (10 types de mémoire dont
rappel différé réel ; attention sélective, soutenue, flexibilité —
indicateurs d'entraînement, pas des mesures cliniques). Banque :
342 définitions adulte / 186 enfant.

## Étapes 36-40

Raisonnement abstrait et spatial expert (75 définitions originales,
15 par sous-catégorie : rotation 3D, transformations, logique
symbolique, raisonnement multiple, non verbal ; unicité des réponses
vérifiée automatiquement, banque 417 adulte / 221 enfant, version
`2026-12-20-ht-spatial`), double tâche expérimentale `#/double-tache`
(baseline simple → présentation → tâches intercalées → restitution ;
rapport séparé, jamais fusionné aux domaines ni à l'indice, validation
nécessaire), analyse comportementale `#/comportement` (comportements
observables uniquement : temps, changements, ignorées, régularité,
rapidité–exactitude ; aucun diagnostic), journal technique des
conditions de passation (visibilité, veille, interruptions, reprise ;
statut qualifiant la session, jamais de disqualification ; aucune
caméra/micro/biométrie), et analyse de variation intra-session
(segments début/fin normalisés par difficulté, observations distinctes
des interprétations, repos configurable entre domaines). PWA cache v6.

## Étapes 41-46

Passation complète `#/passation` en 5 phases explicites (accueil +
vérification technique, familiarisation avec compréhension des
consignes, évaluation, clôture avec vérification de complétude,
rapport), 6 configurations courte/standard/approfondie × réponses
libres ou **verrouillées après validation** (choix explicite,
enregistré, aucun retour arrière) ; expérience indépendante, jamais
une administration officielle WAIS/WISC. Rapport expert
`#/rapport-expert/<id>` en 12 parties, formats détaillé et
synthétique, commentaires automatiques uniquement fondés sur les
résultats observés (seuils documentés, vocabulaire clinique filtré),
PDF aligné sur ces commentaires ; anciens rapports conservés.
Laboratoire cognitif `#/laboratoire` : six laboratoires (logique,
mémoire, perception, spatial, vitesse, numérique), bibliothèque,
niveaux, modes libre/chronométré, défis spéciaux, statistiques et
historique **séparés** des évaluations. Raisonnement non verbal
`#/non-verbal` : figures, matrices, transformations et symboles,
consignes très courtes, démonstrations et exemples non notés par
type, analyse et rapport séparés, avec avertissement explicite : pas
culturellement neutre, pas une mesure universelle. Ergonomie :
cinq dispositions d'épreuve (textuelle, matrices, spatiale, mémoire,
chronométrée), zones tactiles ≥ 52 px, aucune animation en
chronométré, prévisualisation éditeur téléphone/ordinateur, version
d'ergonomie enregistrée dans l'instantané de session (comparabilité).
Validation finale : `VALIDATION.md` (preuves chiffrées, expérimental,
erreurs restantes, performance, limites psychométriques,
recommandations). Menu regroupé à 15 entrées (Examinateur, Formes
parallèles, Mémoire & attention via À propos). PWA cache v7,
couverture complète vérifiée.

## Renfort du domaine Vitesse (2026-12-20)

Le domaine Vitesse de traitement, le plus mince de la banque, reçoit
32 définitions originales supplémentaires (`spd-21` à `spd-52`,
`js/data/speed-extended.js`) : 8 types d'exercices générés (recherche de
symboles, vigilance visuelle, comparaison de configurations, détection
d'intrus, appariement rapide, code symbole-chiffre, calcul mental rapide
en gourdes, suites rapides) × 4 niveaux, 8 définitions par niveau
(Facile et Intermédiaire servis en mode enfant). Banque : **449
définitions adulte / 237 enfant**, domaine vitesse **72** (36 enfant,
18 par niveau), version `2026-12-20-ht-spatial-vitesse`. Unicité des
réponses re-dérivée automatiquement sur instances et géométrie SVG
contenue dans le viewBox : `node tools/verify-speed.mjs` (près de 1 000 contrôles).
Difficultés par construction, non calibrées ; aucun faux QI ni
diagnostic, vitesse et précision toujours rapportées séparément.
