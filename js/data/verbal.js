// Banque Raisonnement verbal — exercices originaux.
// Audit étape 25 (voir AUDIT.md) : positions des bonnes réponses
// rééquilibrées (jamais en 4e position avant), biais de longueur des
// options réduit, variantes acceptées élargies. Ids et réponses
// inchangés : l'historique des utilisateurs reste valide.
const MCQ = (id, level, category, prompt, choices, answer, explanation, extra = {}) => ({
  id, family: 'verbal', domain: 'verbal', type: 'mcq', level, category,
  prompt, choices: choices.map((label) => ({ label })), answer, explanation, ...extra,
});
const TXT = (id, level, category, prompt, accepted, explanation, extra = {}) => ({
  id, family: 'verbal', domain: 'verbal', type: 'text', level, category,
  prompt, accepted, answer: accepted[0], explanation, ...extra,
});
const MULTI = (id, level, category, prompt, choices, answer, explanation, extra = {}) => ({
  id, family: 'verbal', domain: 'verbal', type: 'multi', level, category,
  prompt, choices: choices.map((label) => ({ label })), answer, explanation, ...extra,
});

export const verbalBank = [
  // ---------- Facile ----------
  MCQ('ver-01', 'Facile', 'Similitudes', 'En quoi un chien et un chat se ressemblent-ils le plus ?',
    ['Des mammifères domestiques', 'Ils savent voler dans le ciel', 'Ils vivent dans l’eau des rivières', 'Ce sont des insectes à six pattes'], 0,
    'Le chien et le chat sont tous deux des mammifères domestiques à quatre pattes.'),
  MCQ('ver-02', 'Facile', 'Définitions', 'Que signifie le mot « rapide » ?',
    ['Qui fait beaucoup de bruit', 'Qui dort longtemps', 'Qui est très grand', 'Qui va vite'], 3,
    '« Rapide » signifie qui se déplace ou agit vite.'),
  MCQ('ver-03', 'Facile', 'Analogies', 'Oiseau est à nid ce que chien est à…',
    ['Os', 'Collier', 'Laisse', 'Niche'], 3,
    'Le nid est l’habitat de l’oiseau, la niche celui du chien.'),
  MCQ('ver-04', 'Facile', 'Classification sémantique', 'Quel mot n’appartient pas à la même famille que les autres ?',
    ['Pomme', 'Poire', 'Carotte', 'Banane'], 2,
    'La carotte est un légume ; les autres sont des fruits.'),
  TXT('ver-05', 'Facile', 'Définitions', 'Comment appelle-t-on le lieu où l’on conserve et prête des livres ? (un mot)',
    ['bibliothèque', 'médiathèque'], 'Une bibliothèque (ou médiathèque) conserve et prête des livres.'),
  MCQ('ver-06', 'Facile', 'Compréhension', '« Marie a mis son manteau parce qu’il faisait froid. » Pourquoi Marie a-t-elle mis son manteau ?',
    ['Parce qu’il pleuvait', 'Parce qu’il était neuf', 'Parce qu’elle partait en vacances', 'Parce qu’il faisait froid'], 3,
    'La phrase indique explicitement la cause : il faisait froid.'),
  // ---------- Intermédiaire ----------
  MCQ('ver-07', 'Intermédiaire', 'Similitudes', 'En quoi une rivière et une route se ressemblent-elles ?',
    ['Elles sont toujours parfaitement droites', 'Ce sont des voies qui relient des lieux', 'Elles sont entièrement faites d’eau', 'Elles disparaissent complètement la nuit'], 1,
    'Rivière et route servent toutes deux à circuler et à relier des endroits.'),
  MCQ('ver-08', 'Intermédiaire', 'Définitions', 'Que signifie « éphémère » ?',
    ['Qui dure très longtemps', 'Qui brille fort', 'Qui est très lourd', 'Qui ne dure que peu de temps'], 3,
    'Éphémère signifie de très courte durée.'),
  MCQ('ver-09', 'Intermédiaire', 'Analogies', 'Page est à livre ce que brique est à…',
    ['Mur', 'Ciment', 'Toit', 'Fenêtre'], 0,
    'La page est un élément constitutif du livre, comme la brique l’est du mur.'),
  MULTI('ver-10', 'Intermédiaire', 'Classification sémantique', 'Sélectionne tous les mots qui désignent des instruments de musique.',
    ['Violon', 'Marteau', 'Piano', 'Flûte', 'Scie'], [0, 2, 3],
    'Violon, piano et flûte sont des instruments ; marteau et scie sont des outils.'),
  TXT('ver-11', 'Intermédiaire', 'Raisonnement conceptuel', 'Quel mot désigne le contraire de « avare » ? (un mot)',
    ['généreux', 'prodigue', 'dépensier'], 'Le contraire d’avare (qui garde tout pour lui) est généreux (ou prodigue).'),
  MCQ('ver-12', 'Intermédiaire', 'Situations', 'Tu trouves un portefeuille par terre avec une carte d’identité dedans. Quelle est la réaction la plus appropriée ?',
    ['Garder l’argent et jeter tout le reste', 'Contacter son propriétaire ou la police', 'Le laisser par terre sans rien faire du tout', 'Le donner au premier inconnu qui passe'], 1,
    'La carte d’identité permet d’identifier le propriétaire ; le remettre aux autorités ou le contacter est la conduite appropriée.'),
  // ---------- Difficile ----------
  MCQ('ver-13', 'Difficile', 'Similitudes', 'En quoi un thermomètre et une horloge se ressemblent-ils ?',
    ['Ils mesurent une grandeur et l’affichent', 'Ils font beaucoup de bruit en fonctionnant', 'Ils fonctionnent uniquement à l’eau', 'Ils sont toujours parfaitement ronds'], 0,
    'Ce sont des instruments de mesure : température pour l’un, temps pour l’autre.'),
  MCQ('ver-14', 'Difficile', 'Définitions', 'Que signifie « méticuleux » ?',
    ['Qui agit toujours sans réfléchir aux conséquences', 'Qui voyage beaucoup dans des pays lointains', 'Qui parle très fort devant tout le monde', 'Qui apporte un soin extrême aux détails'], 3,
    'Être méticuleux, c’est être extrêmement soigneux et attentif aux détails.'),
  MCQ('ver-15', 'Difficile', 'Analogies', 'Sculpteur est à marbre ce que peintre est à…',
    ['Pinceau', 'Toile', 'Musée', 'Atelier'], 1,
    'Le marbre est le support/matériau travaillé par le sculpteur ; la toile est celui du peintre. (Le pinceau est un outil, comme le ciseau du sculpteur.)'),
  MCQ('ver-16', 'Difficile', 'Compréhension', '« Bien que le chemin fût long, ils arrivèrent avant la nuit. » Que peut-on en déduire ?',
    ['Ils sont arrivés pendant la nuit', 'Le chemin était en réalité très court', 'Ils sont arrivés de jour malgré le trajet', 'Ils ne sont jamais arrivés à leur destination'], 2,
    '« Bien que » marque une concession : malgré le long chemin, l’arrivée a eu lieu avant la nuit.'),
  TXT('ver-17', 'Difficile', 'Raisonnement conceptuel', 'Quel mot désigne une personne qui collectionne les timbres ? (un mot)',
    ['philatéliste', 'philateliste'], 'Un philatéliste collectionne les timbres-poste.'),
  MULTI('ver-18', 'Difficile', 'Classification sémantique', 'Sélectionne tous les mots qui peuvent désigner à la fois un animal et un objet ou une partie du corps.',
    ['Souris', 'Table', 'Grue', 'Chaise', 'Bras'], [0, 2],
    'La souris est un animal et un accessoire d’ordinateur ; la grue est un oiseau et un engin de chantier.'),
  // ---------- Expert ----------
  MCQ('ver-19', 'Expert', 'Similitudes', 'En quoi une loi et une règle de jeu se ressemblent-elles le plus ?',
    ['Elles sont toujours écrites sur du papier officiel', 'Elles imposent des règles, avec des sanctions', 'Elles sont toujours justes pour tout le monde', 'Elles changent chaque jour selon les joueurs'], 1,
    'Loi et règle de jeu prescrivent des comportements dans un cadre et prévoient des conséquences en cas de non-respect.'),
  MCQ('ver-20', 'Expert', 'Définitions', 'Que signifie « sibyllin » ?',
    ['Très clair, direct et facile à comprendre', 'Obscur et difficile à interpréter', 'Bruyant, joyeux et plein d’énergie', 'Ancien, précieux et très rare'], 1,
    'Sibyllin qualifie un propos obscur et énigmatique, comme les oracles de la Sibylle.'),
  MCQ('ver-21', 'Expert', 'Analogies', 'Architecte est à bâtiment ce que compositeur est à…',
    ['Piano', 'Partition', 'Concert', 'Symphonie'], 3,
    'L’architecte conçoit le bâtiment comme le compositeur crée la symphonie : relation créateur → œuvre.'),
  MCQ('ver-22', 'Expert', 'Compréhension', '« Il n’est pas impossible qu’elle ait raison. » Cette phrase signifie que…',
    ['Elle a certainement tort', 'Elle a certainement raison', 'Personne ne peut le savoir', 'Il est possible qu’elle ait raison'], 3,
    'La double négation « pas impossible » équivaut à « possible », sans certitude.'),
  TXT('ver-23', 'Expert', 'Raisonnement conceptuel', 'Quel mot désigne l’art de bien parler en public pour convaincre ? (un mot)',
    ['éloquence', 'eloquence', 'rhétorique', 'rhetorique'],
    'L’éloquence (ou la rhétorique) est l’art de s’exprimer pour persuader.'),
  MCQ('ver-24', 'Expert', 'Situations', 'Un collègue te confie un secret professionnel qui, s’il était tu, causerait un grave préjudice à des tiers. Que faire en priorité ?',
    ['Ne rien dire, car un secret est un secret', 'En parler ouvertement à tout le bureau', 'Signaler par les voies appropriées', 'Utiliser l’information à ton propre avantage'], 2,
    'La prévention d’un grave préjudice prime ; le signalement doit se faire par les canaux appropriés et de façon proportionnée.'),
];
