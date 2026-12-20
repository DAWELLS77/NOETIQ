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
