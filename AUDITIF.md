# Laboratoire auditif NOETIQ (étapes 59 et 60)

Laboratoire complet d'exercices auditifs originaux, intégré à NOETIQ
sans modifier le moteur psychométrique existant ni les résultats
historiques. Route : `#/laboratoire-auditif` (section Défis, cartes
depuis Défis, Tests et le Laboratoire cognitif).

## Contenu

- **15 familles, 150 exercices originaux** (10 variantes distinctes
  par famille) : mémoire immédiate, mémoire de travail,
  discrimination, reconnaissance des sons, logique sonore, rythme,
  attention sélective, attention soutenue, compréhension verbale,
  numérique oral, fréquences/hauteurs, mémoire différée,
  localisation spatiale, double tâche, vitesse de traitement.
- Générateurs paramétriques à **graines reproductibles** : les
  stimuli se renouvellent sans répéter systématiquement les mêmes
  séquences ; le suivi d'usage local évite de re-présenter
  exactement les mêmes stimuli en évaluation.
- **6 niveaux** : Débutant, Facile, Intermédiaire, Avancé, Expert,
  Maître. Adaptation sur plusieurs performances, jamais après une
  seule bonne réponse. Paramètres de passation enregistrés.
- Audio : Web Audio API (sons purs/composés, impulsions, rythmes,
  panoramique stéréo) + SpeechSynthesis française si disponible,
  repli signalé honnêtement sinon. Aucun fichier externe, aucun
  backend, **aucun micro**. Volume plafonné, fréquences bornées
  (80–6 000 Hz), jamais de son automatique.
- Les sons « reconnaissables » (animaux, nature, instruments…) sont
  des **synthèses originales** qui évoquent la source, étiquetées
  comme telles dans l'interface : ce ne sont pas des
  enregistrements réels.

## Double mode (étape 60)

- **Entraînement** : choix de famille et de difficulté, réécoutes
  illimitées, explications après chaque réponse, trois
  accompagnements (Découverte, Entraînement, Challenge sans aide
  immédiate).
- **Évaluation contrôlée** : courte (12 exercices), standard (24),
  approfondie (40), spécialisée (15, une famille). Vérification
  audio, familiarisation non notée, répétitions contrôlées selon la
  famille (une seule écoute en mémoire/attention), aucune
  correction pendant l'épreuve, interruptions enregistrées sans
  compter automatiquement comme erreurs.
- **Historiques entraînement et évaluation strictement séparés**,
  jamais mélangés. Profil auditif par domaine (exactitude, temps,
  omissions, fausses alertes, régularité, niveau atteint), points
  forts observés et domaines à travailler, sans diagnostic.
- Succès auditifs spécifiques (12) dans un ensemble séparé des 500
  succès existants ; XP auditif plafonné par jour, indépendant des
  scores.

## Notation et limites honnêtes

- **Score auditif expérimental 0–100**, pondéré par le niveau,
  distinct de tout QI. Aucune conversion en QI, percentile ou score
  standardisé : aucune norme validée n'existe pour ces exercices.
- Progresser en entraînement peut refléter l'apprentissage des
  exercices, pas une amélioration d'une capacité générale.
- La voix française dépend de l'appareil ; sans voix française, la
  prononciation peut être imparfaite (signalé dans l'interface).
- La localisation spatiale exige des écouteurs ; un haut-parleur
  mono n'est pas équivalent à la stéréo (avertissement affiché).
- La reproduction rythmique tactile est mesurée avec une tolérance
  tenant compte de la latence de l'appareil ; aucune précision
  supérieure à ce que le navigateur permet n'est prétendue.
- **Version visuelle modifiée** (accessibilité) : stimuli affichés
  en texte/symboles, sessions étiquetées « modifiées », résultats
  jamais mélangés aux épreuves auditives originales.
- Données locales (clé `auditoryLab`), incluses dans la sauvegarde
  complète et la synchronisation compte optionnelle, effacées par
  « Tout effacer ».

## Fichiers

- `js/audio-engine.js` — moteur audio centralisé.
- `js/auditory.js` — banque, générateurs, correction, sessions,
  état, succès, profil (module pur, testable sous Node).
- `js/views-auditory.js` — vues et moteur de session.
- Vérifications : `node tools/verify.mjs` (section étapes 59–60),
  `node tools/audit.mjs` (couverture du précache).
