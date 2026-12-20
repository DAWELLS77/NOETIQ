# IQ TEST PRO

Plateforme web d'**entraînement cognitif** : raisonnement logique et visuel,
raisonnement numérique, compréhension verbale, mémoire de travail, vitesse de
traitement et intelligence spatiale.

> **Avertissement psychométrique** — IQ TEST PRO est un outil d'entraînement.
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
  téléphone/tablette/desktop (navigation basse sur mobile).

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
js/navigation.js      Navigation haute (desktop) / basse (mobile)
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
- Les banques sont limitées (20-24 exercices par famille) ; la fidélité de
  mesure est donc faible et les scores fluctuent d'une session à l'autre.
- Effets d'apprentissage : refaire les mêmes exercices améliore le score par
  familiarité, pas nécessairement par progrès cognitif général.
- Les questions verbales reposent sur un jugement linguistique ; une relecture
  humaine reste recommandée avant tout usage sérieux.
- Pour un bilan cognitif réel, consulter un psychologue qualifié utilisant
  des instruments validés et étalonnés.
