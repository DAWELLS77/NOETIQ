# NOETIQ — Audit PWA (étape 24) et audit scientifique/qualité (étape 25)

Date : 2026-12-20. Périmètre : `manifest.json`, `service-worker.js`,
`icons/`, `js/pwa.js`, banque de questions (`js/data/*`,
`js/questions.js`, `js/generators-extended.js`), scoring et rapports
(`js/scoring.js`, `js/psychometrics.js`, `js/analysis.js`,
`js/results.js`), nouvel export pilote (`js/pilot-export.js`).

Méthode : `tools/audit.mjs` (réutilisable, voir §9) mesure la banque et
échantillonne les générateurs de façon déterministe (graine fixe,
40 tirages par définition générée, soit 7 600 instances), scanne le
corpus énoncés/options/explications (7 672 énoncés : questions fixes +
instances échantillonnées), compare la liste de cache du service
worker aux fichiers réels, et teste l'export pilote. Tous les chiffres
ci-dessous sortent de cet outil ou d'une relecture ciblée signalée
comme telle ; aucun n'est estimé « au jugé ».

## 0. Verdict en une page

| Statut | Éléments |
|---|---|
| **Terminé (vérifié)** | PWA installable en théorie (manifest, icônes PNG réelles, service worker à cache statique complet, mise à jour sur action de l'utilisateur) ; banque structurellement valide (262 définitions, ids uniques, 0 instance générée invalide sur 7 600) ; garde-fous anti-faux-QI effectifs (aucune norme intégrée, score standard/percentile/intervalle = `null` sans normes importées, vérifié par l'audit) ; biais de position et de longueur des questions fixes corrigés et re-mesurés (§4). |
| **Expérimental (à présenter comme tel)** | Indice 0-100 pondéré par niveau ; mode adaptatif (règle 2 réussites/2 erreurs, aucun modèle calibré) ; classification automatique des erreurs (heuristique) ; forces/faiblesses relatives à soi ; temps recommandés (valeurs par défaut par type, jamais mesurées sur des personnes) ; niveaux Facile→Expert (difficulté supposée, jamais mesurée). |
| **Nécessite une validation scientifique** | Toute interprétation normative (percentile, score standard, comparaison à une population) ; validité de construit des 6 domaines ; fidélité (cohérence interne, test-retest) ; équité (fonctionnement différentiel des items selon langue, culture, scolarisation, âge) ; étalonnage. Rien de tout cela n'existe aujourd'hui, et l'app le dit correctement. L'architecture pour y arriver est en §8. |

Problèmes les plus importants trouvés par cet audit, par ordre :

1. **Corrigé** — la bonne réponse des questions fixes n'était **jamais**
   en 4ᵉ position (10/17/16/**0** sur 43 QCM, p = 0,0007) : un
   utilisateur attentif pouvait éliminer systématiquement une option.
2. **Corrigé** — la bonne réponse verbale était la plus longue dans
   63 % des cas (hasard ≈ 25 %) : indice exploitable sans raisonner.
3. **Corrigé le 2026-12-20 (décision du porteur)** — monnaie :
   202 occurrences de l'euro → **0**, gourde 0 → **202** (re-mesuré
   par `tools/audit.mjs`, 0 avertissement) ; prénoms haïtiens et
   contextes adaptés (§7, mise à jour en fin de section).
4. **À surveiller** — domaine Vitesse : seulement 20 définitions
   (5 par niveau) ; dans l'évaluation approfondie le vivier ne vaut
   que 2,86× le nombre demandé en adulte et 2× en enfant, donc
   répétitions rapides entre passations.
5. **Structurel** — granularité des profils par domaine : 2 questions
   par domaine en évaluation courte = pas de 50 points de pourcentage ;
   les « forces/faiblesses » à ce niveau sont du bruit d'échantillonnage
   tant qu'elles ne sont pas agrégées sur plusieurs sessions.

## 1. Étape 24 — PWA

### 1.1 Fichiers

- `manifest.json` — nom/short_name NOETIQ, `lang: fr`,
  `display: standalone`, `theme_color: #10243e` (marine de la topbar),
  `background_color: #f4f6fa` (fond de l'app), raccourcis Tests /
  Entraînement. **`id`, `start_url` et `scope` valent `"."`** (relatifs
  au manifest) : l'app reste installable sous `/NOETIQ/` sur GitHub
  Pages comme à la racine d'un domaine. Aucun chemin absolu.
- `icons/` — PNG réels générés par code (Python PIL, rendu 1024 px
  réduit en Lanczos) : `icon-192.png` (192×192), `icon-512.png`
  (512×512), `icon-maskable-512.png` (512×512, plein cadre, glyphe
  dans la zone sûre centrale de 80 %), `apple-touch-icon.png`
  (180×180, opaque). Dimensions vérifiées par lecture de l'en-tête
  PNG dans `tools/audit.mjs` : déclarées = réelles pour les 3 icônes
  du manifest.
  Design : reprise du logo actuel « ? » (favicon SVG et brand-mark :
  fond marine `#10243e`, « ? » blanc gras) plutôt qu'un « N » nouveau,
  pour ne pas créer une deuxième identité ; dégradé vers `#1b3a63`,
  grille de points discrète en écho aux matrices, barre d'accent
  `#2563eb`. Le « ? » reste lisible à 48 px, ce qu'un monogramme
  NOETIQ complet ne serait pas.
- `service-worker.js` — voir §1.2.
- `js/pwa.js` — enregistrement + bannière de mise à jour ; importé par
  une seule ligne dans `js/app.js` (`import './pwa.js';`), l'effet de
  bord d'enregistrement à l'import est documenté dans le fichier.
- `index.html` — uniquement : lien manifest, `apple-touch-icon`,
  metas `mobile-web-app-capable` / `apple-mobile-web-app-*`
  (`theme-color` existait déjà).

### 1.2 Service worker : stratégie et garanties

- **Cache statique uniquement.** `APP_SHELL` liste 41 entrées
  (`./`, `index.html`, CSS, manifest, 4 icônes, tous les modules JS
  y compris `js/data/*`, `js/pdf-report.js`, `js/settings.js`,
  `js/views-privacy.js`, `js/pwa.js`, `js/pilot-export.js`).
  Couverture mesurée par l'audit : **40/40 fichiers statiques réels
  couverts (100 %)**, 0 manquant, 0 entrée orpheline au moment de
  l'audit. Seules les URL du shell peuvent entrer dans le cache ;
  toute autre requête (et tout non-GET, tout cross-origin) part au
  réseau sans être stockée. Le SW ne touche jamais `localStorage` :
  profil, historique, sessions et observations ne peuvent donc pas
  finir en cache. **Aucune donnée personnelle en cache, par
  construction et pas seulement par intention.**
- **Installation tolérante par fichier** (`Promise.allSettled`, pas
  `cache.addAll`) : un module absent (404) n'empêche ni les autres
  fichiers ni l'activation. C'est ce qui permet de lister d'avance
  des modules futurs. Les échecs sont journalisés en console.
- **Version de cache** `noetiq-shell-v1` (`CACHE_VERSION`) ; à
  l'activation, seuls les anciens caches `noetiq-shell-*` sont
  supprimés, puis `clients.claim()` sans rechargement. Procédure de
  publication : incrémenter `CACHE_VERSION`, ajouter tout nouveau
  fichier statique à `APP_SHELL`, vérifier avec
  `node tools/audit.mjs` (il échoue si un fichier statique manque au
  cache).
- **Fetch** : navigation et fichiers du shell en cache-first (version
  cohérente HTML+JS, fonctionnement hors ligne complet, routage par
  hash donc une seule page suffit) ; repli réseau avec mise en cache
  si un fichier du shell manquait à l'installation.
- **Mise à jour sans surprise** : pas de `skipWaiting()` à
  l'installation. Quand une nouvelle version est prête, `js/pwa.js`
  affiche une bannière « Une nouvelle version de NOETIQ est
  disponible. » avec **Mettre à jour / Plus tard**. Le rechargement
  n'a lieu qu'après le clic sur « Mettre à jour » (message
  `SKIP_WAITING`, puis `controllerchange` conditionné à ce clic).
  La bannière elle-même est **différée tant qu'un test est en cours**
  à l'écran (détection `.test-head` / `.question-prompt`, réessai
  toutes les 5 s). Vérification de mise à jour aussi au retour sur
  l'onglet (`registration.update()`), sans effet visible sans clic.
- **Dégradation gracieuse** : enregistrement relatif
  (`register('service-worker.js')`, résolu par rapport à la page,
  donc scope = dossier de l'app), aucun enregistrement en `file://`,
  sans support SW ou en contexte non sécurisé ; échec d'enregistrement
  avalé, l'app fonctionne comme avant.

Vérifications effectuées ici : `node --check` sur les nouveaux
fichiers ; simulation Node du SW (mocks caches/fetch) : installation
tolérante avec un 404 simulé → 40/41 fichiers en cache et aucun
`skipWaiting` ; activation → suppression du seul ancien cache NOETIQ ;
message utilisateur → `skipWaiting` ; navigation et asset du shell
hors ligne → réponses du cache ; URL hors shell et POST → non
interceptés. Service HTTP local : manifest, SW, icônes, `js/pwa.js`,
`js/pilot-export.js` répondent 200 avec les bons types.

**Limites PWA à connaître** : pas de test en navigateur réel dans cet
audit (à faire par le coordinateur : installation Android/Chrome,
icône maskable, bannière de mise à jour, mode avion). iOS/Safari :
pas de prompt d'installation automatique (ajout manuel à l'écran
d'accueil), cache possiblement purgé après inactivité prolongée,
`apple-touch-icon` + metas fournis pour ce cas. GitHub Pages ne
permet pas d'en-têtes `Cache-Control` personnalisés : la détection de
nouvelle version repose sur le contrôle du script SW par le
navigateur (au plus toutes les 24 h, plus nos `update()` au retour
sur l'onglet) — acceptable vu la mise à jour sur action utilisateur.

## 2. Banque : structure mesurée

262 définitions : 112 de base + 150 étendues (15 catégories × 10).
72 questions fixes, 190 définitions générées (mémoire, vitesse,
banque étendue). Accessibles : 262 en adulte, 146 en enfant
(Facile + Intermédiaire). Ids tous uniques, `validateBank` sans
erreur sur les 5 familles, 49 catégories (3 à un seul exercice :
Motifs, Complétion, Rappel de séries).

Par famille × niveau :

| Famille | Facile | Intermédiaire | Difficile | Expert | Total |
|---|---|---|---|---|---|
| reasoning | 27 | 27 | 20 | 20 | 94 |
| numeric | 15 | 15 | 12 | 12 | 54 |
| verbal | 15 | 15 | 12 | 12 | 54 |
| memory | 11 | 11 | 9 | 9 | 40 |
| speed | 5 | 5 | 5 | 5 | 20 |

Par domaine cognitif × niveau :

| Domaine | Facile | Intermédiaire | Difficile | Expert | Total |
|---|---|---|---|---|---|
| logic | 28 | 27 | 20 | 20 | 95 |
| spatial | 11 | 12 | 8 | 8 | 39 |
| numeric | 9 | 9 | 8 | 8 | 34 |
| verbal | 9 | 9 | 8 | 8 | 34 |
| memory | 11 | 11 | 9 | 9 | 40 |
| speed | 5 | 5 | 5 | 5 | 20 |

Déséquilibres : le domaine logic pèse 95 définitions (36 % de la
banque) contre 20 pour speed et 34 pour numeric/verbal. Ce n'est pas
un défaut en soi (le raisonnement est le cœur affiché), mais les
profils par domaine n'ont pas la même profondeur d'échantillonnage
derrière eux, et le mode Expert ne dispose que de 10 définitions
vitesse (Difficile + Expert) pour des tests de 16 questions : la
famille speed en mode expert/enfant est le point de répétition le
plus rapide de l'app (vivier enfant speed : 10 au total).

Métadonnées : énoncés médians 77 caractères, explications médianes
100 caractères (toutes présentes ; les 7 explications < 25 caractères
sont des lignes de calcul du type « 47 + 38 = 85. », suffisantes).
En revanche **0/262 définitions portent un `recommendedSec` ou des
`points` explicites** (tout vient des défauts par type/niveau de
`questionMetadata`) et **112/262 n'ont pas de sous-catégorie**
(toute la banque de base : la sous-catégorie retombe sur la
catégorie). Conséquences : temps recommandés grossiers (§6) et
diversité de sélection pondérée seulement au niveau catégorie pour
la banque de base.

Types de définitions : extended 150, figure 24, numeric 23, mcq 19,
memory 20, speed 20, text 4, multi 2. Le texte libre (4) et le
multi-réponses (2) sont marginaux : le format dominant reste le QCM
à 4 options, avec son hasard de base de 25 % (§6).

## 3. Générateurs : 7 600 instances échantillonnées

40 tirages déterministes par définition générée (mémoire 20,
vitesse 20, étendue 150) :

- **0 instance invalide** : énoncé et explication présents, index de
  bonne réponse dans les choix, et `checkAnswer(instance, answer)`
  accepte toujours la bonne réponse déclarée.
- **0 doublon d'options non intentionnel.** Les 80 instances avec
  options répétées sont l'intrus rapide (`odd-one-fast`, spd-10 et
  spd-17) où la figure commune est répétée à dessein.
- Position de la bonne réponse sur 4 320 instances à choix :
  25,9 / 27,3 / 22,8 / 22,7 % pour les positions 1-4 (attendu
  compte tenu des nombres d'options variables : 1 148 / 1 148 / 988 /
  988), khi-deux p = 0,42 : pas de biais détectable. Les générateurs
  mélangent correctement ; le biais de position ne concernait que les
  questions fixes écrites à la main (§4).
- Types d'instances produits : mcq 2 240, numeric 1 640, figure
  1 280, sequence 1 200, speed-choice 800, positions 320, text 120.
- Diversité des énoncés : ratio d'énoncés distincts moyen 0,37 par
  définition sur 40 tirages ; 92/190 définitions ont un énoncé unique
  (consigne générique, stimulus variable : mémoire/vitesse par
  conception, et côté étendu surtout analogies visuelles,
  classement de formes, identification de structures). Ce n'est pas
  un défaut de validité, mais cela borne la nouveauté perçue en
  passations répétées et renforce l'effet d'apprentissage du format
  (à distinguer d'un progrès cognitif, ce que les disclaimers disent
  déjà).

Limite : l'échantillonnage vérifie la cohérence mécanique
(réponse acceptée, unicité), pas que la règle générée est
*psychologiquement* univoque pour un humain. Une relecture humaine
d'un échantillon d'instances par catégorie étendue reste recommandée
(§8, phase 0), en particulier compréhension de situations et
raisonnement conditionnel où la « seule conclusion certaine » dépend
de conventions de langage.

## 4. Questions fixes : biais trouvés, corrections faites

### 4.1 Position de la bonne réponse (corrigé)

Avant : 10/17/16/**0** sur 43 QCM/figures fixes (attendu 10,75 par
position), khi-deux = 17, ddl 3, p = 0,0007. La 4ᵉ position n'était
jamais correcte, dans aucune famille.

Correction (ids et réponses inchangés, seul l'ordre des options
change ; l'historique stocke `correct` et les libellés donné/attendu,
pas l'index choisi, donc rien n'est invalidé) : bonne réponse déplacée
en 4ᵉ position sur **rea-02, rea-05, rea-09, rea-22** (`js/data/reasoning.js`)
et **ver-02, ver-03, ver-06, ver-08, ver-14, ver-21, ver-22**
(`js/data/verbal.js`).

Après : **10/11/11/11**, khi-deux = 0,07, p = 0,995. Par famille :
reasoning 7/6/7/4, verbal 3/5/3/7.

### 4.2 Longueur des options (corrigé)

Avant (19 QCM texte) : bonne réponse strictement la plus longue dans
63,2 % des cas, longueur moyenne 35,4 caractères contre 18,1 pour les
distracteurs. Les bonnes réponses « complètes et nuancées » se
repéraient à l'œil (ver-19 : 110 caractères contre ≤ 32).

Correction : bonnes réponses raccourcies et/ou distracteurs étoffés
sans changer leur statut vrai/faux, sur **ver-01, ver-07, ver-12,
ver-13, ver-14, ver-16, ver-19, ver-20, ver-24**. Explications
inchangées dans leur contenu (elles gardent la nuance retirée des
options, ex. ver-24).

Après : bonne réponse la plus longue dans **15,8 %** des cas, la plus
courte dans 26,3 %, longueurs moyennes 24,6 vs 25,0 caractères.
Le léger passage sous le hasard (25 %) est acceptable à n = 19 ;
à re-mesurer quand la banque verbale grandira. Règle à garder pour
toute nouvelle question : options de longueurs comparables, et
`node tools/audit.mjs` en contrôle avant publication.

### 4.3 Ambiguïtés et variantes (corrigé)

- **ver-15** (sculpteur/marbre → peintre/…) : le distracteur
  « Couleur » était défendable comme matériau, au même titre que la
  toile comme support. Remplacé par « Atelier » ; réponse inchangée.
- **ver-05** : « médiathèque » ajoutée aux réponses acceptées
  (lieu qui conserve et prête des livres).
- **ver-11** : « prodigue » et « dépensier » ajoutés comme contraires
  acceptés d'« avare » (les variantes sans accents retirées :
  `canonicalText` normalise déjà les accents).
- Aucun doublon strict (énoncé + stimulus + options + réponse) ;
  4 énoncés génériques partagés par des figures différentes
  (rea-01/07, rea-02/16, rea-03/11, rea-05/23) : normal pour des
  matrices, ce sont des items distincts. 2 jeux d'options réutilisés
  (rea-03/13, rea-04/10) avec des stimulus différents : acceptable,
  à éviter quand même à l'avenir (familiarité).
- Négations dans l'énoncé : 2 items (ver-04 « n'appartient pas »,
  ver-22 double négation, qui est l'objet même de l'item). Options
  avec absolus (toujours/jamais/tous/aucun) : 5 items ; l'absolu y est
  presque toujours dans un distracteur, ce qui crée un indice
  secondaire (« toujours » = faux) : à équilibrer en écrivant parfois
  la bonne réponse avec un absolu vrai.
- Numérique fixe : 23 questions, 23 réponses recalculées depuis leur
  champ `calc`, 0 erreur. Unités : 15 sans unité, € ×2 (voir §7),
  km/h, g, ans, h, litres, billes ×1.
- Texte libre : 4 questions, 2 à 4 variantes acceptées après
  correction, aucune réponse acceptée très courte (≤ 3 caractères)
  qui rendrait la tolérance d'une faute dangereuse.

### 4.4 Non corrigé, recommandé

- Équilibrer les absolus (ci-dessus) et relire les items « situations »
  ver-12 (remettre à la police : conduite présentée comme évidente,
  contexte de confiance variable selon les pays) et ver-24 (secret
  professionnel : norme juridique/morale franco-européenne présentée
  comme universelle). Ce sont des items de compréhension sociale,
  pas de logique : leur « bonne réponse » est culturelle (§7).
- Ajouter des sous-catégories à la banque de base et des
  `recommendedSec` explicites au moins par catégorie, pour sortir
  des défauts par type.

## 5. Équilibre des parcours et évaluations

Viviers : enfant par famille reasoning 54, numeric 30, verbal 30,
memory 22, speed 10 ; enfant par domaine logic 55, spatial 23,
memory 22, numeric 18, verbal 18, speed 10. Expert (Difficile +
Expert) par famille : reasoning 40, numeric 24, verbal 24, memory
18, speed 10.

Ratio vivier / nombre demandé par section d'évaluation (plus il est
bas, plus les répétitions arrivent vite entre passations) :

| Évaluation | Questions (adulte/enfant) | Ratio adulte min–max | Ratio enfant min–max |
|---|---|---|---|
| courte | 12 / 6 | 10 (speed) – 27,5 (logic) | 10 – 31 |
| standard | 24 / 18 | 5 (speed) – 13,75 | 3,33 (speed) – 10,33 |
| approfondie | 42 / 30 | 2,86 (speed) – 7,86 | 2 (speed) – 6,2 |

La sélection intelligente anti-répétition atténue le problème pour un
utilisateur unique, mais pour un usage répété (suivi longitudinal,
mode examinateur avec plusieurs participants sur le même appareil),
speed puis numeric/verbal satureront les premiers. Priorité
d'enrichissement de banque : speed (tous niveaux), puis numeric et
verbal en Facile/Intermédiaire pour l'enfant.

## 6. Temps, scoring et rapports

### 6.1 Temps recommandés vs durées annoncées

Temps recommandé moyen mesuré par famille (défauts par type :
figure 60 s, mcq/text 45 s, numeric 60 s, sequence/positions 30 s,
speed-choice 12 s) et somme pour un test de famille :

| Famille | s/question | Somme adulte (16 q) | Limite annoncée | Somme enfant (10 q) | Limite enfant |
|---|---|---|---|---|---|
| reasoning | 54,7 | 14,6 min | 35 min | 9,1 min | 52,5 min |
| numeric | 58,0 | 15,5 min | 40 min | 9,7 min | 60 min |
| verbal | 45,0 | 12,0 min | 30 min | 7,5 min | 45 min |
| memory | 31,5 | 8,4 min | 20 min | 5,3 min | 30 min |
| speed | 12,0 | 3,2 min | 10 min | 2,0 min | 15 min |

Évaluations : somme recommandée adulte 8,6 / 17,2 / 30,0 min
(courte/standard/approfondie) contre durées estimées annoncées
15 / 35 / 65 min et limites 18 / 40 / 75 min. Parcours : sommes
6,7–26,8 min pour des limites de 8–60 min ; seul l'Express est tendu
(7,1 min recommandées pour 8 min de limite).

Lecture : les limites sont environ 2 à 2,5× la somme des temps
recommandés. C'est défendable pour un outil d'entraînement sans
pression (et les transitions/pauses des évaluations expliquent une
part de l'écart), mais il faut être conscient que **le chronomètre
global ne contraint presque jamais** : la « vitesse de traitement »
n'est en pratique mesurée que par les temps de réponse par question,
pas par la limite. Deux options honnêtes : assumer des limites
larges (confort, accessibilité) et le dire, ou resserrer les limites
des parcours chronométrés après mesure réelle des temps en pilote
(§8). Ne pas resserrer sur la base des seuls défauts par type :
aucun temps recommandé n'a été mesuré sur des personnes, et le temps
mémoire (30 s) ignore la longueur d'empan et le temps d'affichage du
stimulus.

### 6.2 Scoring

- Version « NOETIQ v1.1 », **aucune norme intégrée** (`NORMS = null`),
  et l'audit vérifie que `standardizedScore`, `percentile` et
  `confidenceInterval` renvoient `null` sans table importée. Le seul
  indice toujours affiché est l'indice expérimental 0-100 (% pondéré
  Facile ×1, Intermédiaire ×1,25, Difficile ×1,5, Expert ×1,75).
- Deux systèmes de pondération coexistent : points par niveau
  (1/2/3/4, affichés en points gagnés/possibles) et poids de l'indice
  (1/1,25/1,5/1,75). Ils ne racontent pas exactement la même chose ;
  à documenter dans l'UI ou à unifier avant tout pilote, sinon
  l'analyse des données pilotes devra choisir lequel est « le » score.
- Hasard de base moyen sur le corpus mesuré : **15,1 %** (figure/mcq
  25 %, speed-choice 33,5 % car items binaires fréquents, multi
  3,1 %, numeric/text/sequence/positions ≈ 0 %). Un score brut de
  25 % sur un test surtout QCM ne signifie donc pas « un quart de
  réussite » au sens cognitif ; les rapports devraient éviter de
  comparer des % entre formats différents sans le rappeler.
- Granularité par domaine : courte 2 q/domaine (pas de 50 points),
  standard 4 q (25 points), approfondie 7 q (≈ 14,3 points) en
  adulte ; enfant 1/3/5 q par domaine. Les forces/faiblesses
  relatives (seuil 70 %, top 2) sur une seule évaluation courte sont
  donc très instables ; l'agrégation multi-sessions existe déjà et
  devrait être la lecture par défaut mise en avant.
- Mode adaptatif : règle transparente (2 réussites → +1 niveau,
  2 erreurs → −1), mais sans calibration, deux passations adaptatives
  ne sont pas strictement comparables entre elles ni au standard ;
  les avertissements de comparabilité existants sont nécessaires et
  suffisants au stade actuel.
- Analyse d'erreurs : heuristique assumée et étiquetée comme telle
  dans l'app ; aucune classification n'a été confrontée à des erreurs
  réelles annotées. `itemAnalysis` et `reliabilityEstimate`
  (psychometrics.js) existent mais n'ont aucune donnée réelle à
  analyser : ce sont des outils en attente du pilote, pas des
  résultats.

## 7. Biais culturels et linguistiques (français, contexte haïtien)

Corpus scanné : 7 672 énoncés (fixes + instances échantillonnées).

- **Monnaie** : euro 202 occurrences, dans 7 définitions
  (num-04, num-16, ext-mul-01, ext-mul-04, ext-mul-07, ext-mul-10,
  ext-sit-09) ; dollar 0, **gourde 0**. Pour un public haïtien, les
  problèmes d'argent en euros ajoutent une familiarité étrangère au
  construit mesuré (calcul), et les montants (ex. jeu à quelques
  euros, billet) ne correspondent à aucun prix réel local.
  Recommandation prioritaire mais à décider par le porteur du projet
  (public uniquement haïtien ou francophone large ?) : passer ces
  items en gourdes avec des montants réalistes (ce qui change aussi
  la taille des nombres, donc légèrement la difficulté : à traiter
  comme une nouvelle version d'item, ids conservés mais version
  incrémentée si le champ `version` est utilisé), ou neutraliser en
  « unités » si le public est mixte. Non corrigé dans cet audit car
  le choix engage le positionnement de l'app et touche
  `js/generators-extended.js`.
- **Prénoms** : les 18 prénoms des générateurs (Léa, Noah, Mia, Hugo,
  Jade, Louis, Emma, Liam, Chloé, Ethan, Anna, Paul, Sara, Adam,
  Nina, Oscar, Zoé, Raphaël) sont franco-européens ; « Marie » dans
  ver-06. Aucun prénom courant en Haïti. Recommandation : liste mixte
  incluant des prénoms haïtiens courants, en gardant la diversité de
  genre. Lieux fictifs des items déductifs (Alba, Elva, Cella, Dune,
  Faro, Brio) : neutres, pas un problème.
- **Contextes** : magasin 40, soldes 40, livraison 40, billet 120
  (dont monnaie), train 48, voiture 25, bibliothèque 18,
  portefeuille 1, police 1 ; **école 0, marché 0, football 0**,
  neige/hiver/Noël 0 (bien : pas de biais climatique). Le quotidien
  évoqué est celui d'une consommation urbaine européenne
  (soldes + livraison) plutôt que haïtienne (marché, école,
  transport collectif, football). À rééquilibrer dans les futurs
  items « situations » et « problèmes à plusieurs étapes », sans
  tomber dans le folklore : l'objectif est la familiarité des
  situations, pas la couleur locale.
- **Langue** : tutoiement cohérent (2 458 énoncés en tu, 0 en vous) —
  adapté à l'entraînement, à confirmer pour le mode examinateur
  adulte. « Il/elle » apparaît dans 392 énoncés échantillonnés
  (générateurs) : inclusif mais lourd ; accorder avec le prénom
  tiré serait plus naturel. Lisibilité du vivier enfant : médiane
  20 mots par énoncé, 2,3 % de mots longs (≥ 10 lettres) ; par
  niveau, la médiane reste 20-21 mots de Facile à Expert (moyenne
  Expert 24,5 mots, max 77) : la difficulté verbale repose donc
  surtout sur le vocabulaire (sibyllin, éphémère, méticuleux,
  philatéliste) et les concepts, pas sur la longueur — cohérent,
  mais ce vocabulaire est celui de l'école formelle française ; en
  Haïti, où le français est langue d'enseignement mais le créole
  langue du quotidien pour beaucoup, c'est un facteur de variance
  non cognitive à mesurer en pilote (DIF selon langue maternelle /
  scolarisation), pas à supposer nul. Aucun item en créole :
  décision de périmètre à expliciter.
- **Unités et repères** : métrique partout (km/h, g, litres), billes,
  timbres-poste (philatéliste) : globalement transposables ; la
  collection de timbres et la niche du chien sont des repères plus
  européens qu'haïtiens, sans être bloquants.

**Mise à jour du 2026-12-20 — adaptation culturelle haïtienne
appliquée** (décision du porteur du projet). Convention : « gourdes »
en toutes lettres dans les énoncés et les unités. Items d'argent
modifiés, ids stables, montants réalistes et réponses recalculées :
num-04 (2 kg de riz 500 gourdes → 5 kg = 1 250), num-16 (8 000
gourdes, +25 % puis −20 % → 8 000), ext-mul-01 (prix 50-200
gourdes, billets 250-2 000, mangues/oranges/cahiers/stylos au
marché), ext-mul-04 (ballon de football 2 000-5 000 gourdes,
promotion + transport 150-300), ext-mul-07 (2 000-10 000 gourdes),
ext-mul-10 (billets de match de football, adulte 500-750 / enfant
250-400 gourdes), ext-sit-09 (erreur de caisse 500-1 500 gourdes,
petite boutique). Prénoms des générateurs remplacés par 18 prénoms
courants en Haïti (filles/garçons équilibrés) ; num-03 Léa → Ketia ;
ver-06 Marie/manteau/froid → Naïka/parapluie/pluie (position de la
bonne réponse inchangée). Contextes : bus → tap-tap, soldes/livraison
→ promotion/transport, parc → match de football, train → car,
piscine/gymnase → bibliothèque/librairie/école. Version de banque
`ITEM_BANK_VERSION = '2026-12-20-ht'` enregistrée dans chaque
nouvelle entrée d'historique (anciennes entrées inchangées et
valides). Garde-fou ajouté à `tools/verify.mjs` : aucun euro/centime
dans `js/data/` ni les générateurs. Restent assumés : vocabulaire
scolaire formel français (facteur DIF à mesurer en pilote, ci-dessus),
contextes neutres/internationaux (bibliothèque, vélo, jardin), et
« il/elle » générique des générateurs.

## 8. Architecture de validation future

Rien ci-dessous n'est fait ; c'est le chemin pour passer
d'« entraînement expérimental honnête » à « instrument mesuré ».
Les ordres de grandeur d'échantillon sont des points de départ à
valider avec un psychométricien, pas des garanties.

**Phase 0 — qualité d'items (sans participants).** Relecture humaine
d'échantillons d'instances par catégorie générée ; double relecture
des items verbaux/situations ; règles d'écriture (longueurs
d'options, absolus équilibrés, positions) contrôlées par
`tools/audit.mjs` à chaque ajout. Versionner les items modifiés
(champ `version` déjà prévu dans les métadonnées).

**Phase 1 — pilote de faisabilité.** Petit échantillon de
convenance (ordre de grandeur : 30-100 passations complètes),
consentement explicite (représentant légal pour les mineurs),
export via `js/pilot-export.js` (§8.1). Objectifs : temps réels par
item (remplacer les défauts), taux d'abandon, compréhension des
consignes, items à réussite quasi nulle ou totale, problèmes
techniques sur téléphones d'entrée de gamme et connexions lentes.

**Phase 2 — analyse d'items et fidélité.** Échantillon plus large
(ordre de grandeur : 200-500 répondants par forme d'âge pour des
statistiques d'items stables). Par item : difficulté (proportion de
réussite), discrimination (corrélation item-total corrigée, puis
modèle IRT type Rasch/2PL si les effectifs suivent), analyse des
distracteurs (un distracteur jamais choisi ou choisi par les forts
est un défaut). Par domaine : cohérence interne (alpha/omega),
erreur standard de mesure ; test-retest à 2-4 semaines (ICC,
effet d'apprentissage quantifié, formes parallèles grâce aux
générateurs). Réviser/retirer les items défectueux, re-figer une
version de banque.

**Phase 3 — validité.** Construit : structure factorielle des 6
domaines (sont-ils distincts ? un facteur général domine-t-il ?) ;
convergente : corrélation avec des mesures validées administrées par
des professionnels qualifiés, sur un sous-échantillon, sans jamais
présenter NOETIQ comme leur équivalent ; divergente : faible lien
avec des variables hors construit ; critère : lien avec des
indicateurs scolaires/professionnels pertinents, prudemment
interprété. Équité : fonctionnement différentiel des items (DIF)
selon âge, sexe, scolarisation, langue maternelle (français/créole),
milieu urbain/rural, familiarité numérique ; retrait ou révision des
items à DIF marqué.

**Phase 4 — étalonnage (seulement si les phases 1-3 le justifient).**
Échantillon représentatif de la population visée, stratifié
(âge × sexe × région × scolarisation × urbain/rural), effectifs par
tranche d'âge suffisants pour des percentiles stables (ordre de
grandeur : au moins une centaine par tranche, davantage pour les
extrêmes de distribution). Production d'une table de normes au format
déjà prévu par `js/psychometrics.js` (version, source, tranches,
moyenne/écart-type/fidélité par domaine), importée explicitement —
jamais codée en dur sans provenance. Tant que cette phase n'est pas
faite : aucun percentile, aucun score standard, aucun « QI », comme
aujourd'hui. Gouvernance : pré-enregistrer le protocole et les seuils
de décision, publier les limites avec les normes, ré-étalonner
périodiquement (effet Flynn, dérive des items exposés).

Éthique transverse : consentement éclairé, données minimales,
anonymisation dès la collecte (export pilote), pas de restitution
individuelle « diagnostique » aux participants du pilote, attention
particulière aux mineurs et aux contextes scolaires (ne pas
transformer un outil d'entraînement en instrument de sélection sans
validation).

### 8.1 Export pilote anonymisé (préparé, non branché à l'UI)

`js/pilot-export.js` (module pur, aucun DOM/stockage/réseau) :
`buildPilotExport({ history, profile, consent, includeTraining })`
exige un consentement explicite en paramètre (`consent: true` ou
`{ given: true }`, sinon erreur levée), construit l'export par liste
blanche (aucun pseudonyme, surnom, observation, titre, id d'entrée,
date exacte, réponse en clair, énoncé ou explication ne peut passer),
ne garde l'âge qu'en tranche connue de `js/config.js` (sinon `null`),
réduit les dates au mois, arrondit les temps de réponse à 100 ms et
les durées à la seconde. `validatePilotExport()` re-contrôle l'objet
(champs interdits, consentement, tranche) et `pilotExportToCSV()`
produit une ligne par réponse pour l'analyse d'items. 10 tests
rapides intégrés à `tools/audit.mjs` : tous verts, y compris le
refus sans consentement et la détection d'un champ interdit injecté.
Reste à décider par le coordinateur : écran de consentement, bouton
de téléchargement, texte d'information — rien n'est branché à l'UI
dans cette étape, et rien ne doit l'être sans le texte de
consentement.

## 9. Outil d'audit et limites de cet audit

`node tools/audit.mjs` (rapport lisible), `--json` (chiffres bruts),
`--samples N` (tirages par définition générée, défaut 40, graine
fixe donc reproductible). Code de sortie 1 si problème critique
(banque invalide, instance générée invalide, fichier statique absent
du cache SW, manifest/icône invalide, fuite dans l'export pilote,
score normatif produit sans normes), 0 sinon ; les avertissements
(biais, monnaie…) sont rapportés sans faire échouer. État final de
cet audit : **0 critique, 1 avertissement** (monnaie, §7).
`tools/verify.mjs` reste la suite de non-régression fonctionnelle
(110 096 contrôles, 0 échec après les corrections de données) ;
l'audit ne la remplace pas, il mesure ce qu'elle ne mesure pas.

Limites : audit mécanique + relectures ciblées, pas une relecture
exhaustive des ~1 900 lignes de générateurs étendus ni de chaque
instance possible ; aucune donnée de passation réelle (difficultés,
temps et fidélité réels inconnus) ; lisibilité approchée par des
proxys (mots/énoncé, mots longs), pas par une formule validée en
français ; scan culturel par mots-clés (il compte, il ne comprend
pas) ; PWA non testée en navigateur réel ici (§1.2). Les chiffres
d'échantillonnage dépendent de la graine mais pas des conclusions :
à 40 tirages/définition, un défaut présent dans ≥ 1 % des instances
d'une définition a une probabilité élevée d'apparaître, et les
biais de position/longueur sont mesurés exhaustivement sur les
questions fixes.

## 10. Fichiers créés / modifiés dans cette étape

Créés : `manifest.json`, `service-worker.js`, `icons/icon-192.png`,
`icons/icon-512.png`, `icons/icon-maskable-512.png`,
`icons/apple-touch-icon.png`, `js/pwa.js`, `js/pilot-export.js`,
`tools/audit.mjs`, `AUDIT.md` (ce fichier).

Modifiés : `index.html` (manifest, apple-touch-icon, metas PWA
uniquement), `js/app.js` (une ligne d'import `js/pwa.js`),
`js/data/reasoning.js` (ordre des options rea-02, rea-05, rea-09,
rea-22), `js/data/verbal.js` (ordre des options ver-02, ver-03,
ver-06, ver-08, ver-14, ver-21, ver-22 ; longueurs d'options ver-01,
ver-07, ver-12, ver-13, ver-14, ver-16, ver-19, ver-20, ver-24 ;
distracteur ver-15 ; réponses acceptées ver-05, ver-11).
Aucun id, aucune bonne réponse, aucun score n'a changé : l'historique
local des utilisateurs reste valide.
