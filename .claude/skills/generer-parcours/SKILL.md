---
name: generer-parcours
description: Générer ou modifier un fichier de parcours MathALÉA (format classes-mathalea/1) pour l'application mobile, sans passer par l'éditeur - à partir d'adresses d'exercices du site, d'une progression ou d'une demande d'enseignant. À charger pour « génère / écris un parcours JSON », « convertis cette feuille MathALÉA en parcours », « ajoute des ceintures à ce fichier ».
---

# Générer un fichier de parcours MathALÉA

Référence complète (champs, règles, exemple, consigne pour un assistant) :
`docs/guide/format-parcours.md`, publiée dans le guide en ligne
(https://coopmaths.forge.apps.education.fr/mathalea-mobile/format-parcours.html).
Fiches de cours d'un palier : skill `fiches-cours` (ligne éditoriale,
contrôle). Schéma : `docs/guide/parcours-mathalea.schema.json`. Exemple complet :
`docs/guide/exemple-parcours.json`. La vérité reste le contrôle de l'app
(`src/lib/validation.ts`, `lireFichier` dans `src/lib/partage.ts`) : si l'un
change, mettre à jour la page, le schéma et l'exemple (un test les compare,
`tests/testNiveau.test.ts`, « format des parcours »).

## Méthode

1. Exercices : uniquement des `uuid` réels, pris d'une adresse du site
   (`uuid=`, `id=`, `n=` → `nbQuestions`, `s`… `s4` → `sup`… `sup4`, en
   chaînes). Ne jamais inventer d'uuid. Dans ce dépôt, le référentiel est
   lisible par le moteur (`listerExercices`) ou dans le clone
   `~/.cache/mathalea-mobile/mathalea/src/json/referentiel2022FR.json`.
   Exercices interactifs seulement, et **référencés** dans le référentiel du
   pays (Nathan, 2026-10-26) : jamais « Non classés » ni un exercice pris dans
   le référentiel de l'autre pays.
2. Parcours : `id` en minuscules et tirets, stable ; `version` 1 pour un
   nouveau, +1 pour toute modification d'un parcours diffusé ; `titre`,
   `objectif` (une phrase pour l'élève), `niveau`, `theme`, `difficulte`
   1 à 3, `presentation`, `correction`. Nouveaux parcours de l'app :
   `enTetesMasques` et `melanger` à `true`.
3. Paliers : somme des `nb` = nombre d'étapes, au moins deux paliers ;
   `style: "ceintures"` et `premiereCeinture` 0 à 6 pour des ceintures.
   Un palier peut avoir de 2 à 4 `parties` (`titre`, `nb`, `seuil` facultatif, 80 par
   défaut, réglable pour chacune ; Nathan, 21 décembre 2026) : savoir-faire indépendants,
   faits dans l'ordre voulu, tous réussis pour la ceinture. Jamais deux parties dont l'une
   demande l'autre : ce sont alors deux ceintures. Détail : `docs/guide/format-parcours.md`.
4. Fichier : `format`, `exporteLe` (ISO), `classes` (noms uniques) ;
   parcours sans classe dans `bibliotheque.parcours` ; objectifs dans
   `bibliotheque.objectifs` (libellé = identifiant, cité par les étapes).
5. Vérifier avant de rendre :
   `npx tsx -e "import('./src/lib/partage.ts').then(m => m.lireFichier(require('fs').readFileSync('<fichier>','utf8')))"`
   ne doit rien afficher ; sinon le message dit quel parcours est invalide.

## Construire une progression par ceintures

- Partir des savoir-faire et de leurs prérequis, pas de l'ordre d'un tableau de programme. Déplacer une notion introduite trop tôt, fusionner les répétitions et écarter les objectifs hors du chapitre. Formuler ce qui est réellement entraîné, même si cela diffère légèrement du libellé administratif.
- Une ceinture teste son savoir-faire principal avec assez de questions variées. Prévoir en général au moins deux exercices et contrôler le nombre de questions **effectivement générées** : `nbQuestions` demandé peut être ignoré par un `ExerciceSimple`. Le second exercice peut réviser un prérequis ou une notion connexe, mais ne doit pas prendre toute la place.
- Lire les sources des exercices retenus : un titre ou un UUID interactif ne garantit ni le bon contenu ni la difficulté annoncée. Examiner `sup` à `sup4`, leurs valeurs par défaut, les familles mélangées et les limites du formulaire. Éviter les variantes `Old` quand une version actuelle existe. Tester plusieurs graines dans le moteur livré avec l'app, puis l'aperçu élève sur téléphone.
- Relire la suite des questions d'une ceinture et l'ordre des ceintures : aucune fraction avant sa représentation, aucune racine avant les carrés, aucune technique avancée sans préparation. Si un exercice ne peut pas être réglé pour le savoir-faire visé, le remplacer ou signaler la lacune ; ne pas renommer seulement le titre.
- Étiqueter chaque **exercice** avec l'objectif qu'il travaille réellement. Une révision espacée garde l'objectif du prérequis ; elle ne compte pas comme preuve de maîtrise de l'objectif nouveau. Vérifier les résultats par objectif en plus du seuil de la ceinture.
- Distinguer les deux suivis dans la présentation au professeur : le seuil de la ceinture commande l'accès à la suivante ; les objectifs étiquetés donnent un pourcentage de réussite distinct. Le format actuel ne définit pas de seuil de validation autonome pour chaque objectif. Ne pas annoncer qu'un objectif est « validé » automatiquement par le JSON.
- Pour les fiches, appliquer `fiches-cours`. Dans « À retenir », écrire une règle utilisable, jamais le libellé de l'objectif. L'exemple résolu et, s'il y en a une, la petite question portent sur cette ceinture. Le retour explique le raisonnement en français naturel. Éviter les longues réponses en toutes lettres si elles n'apportent rien à l'apprentissage mathématique sur mobile.
- Augmenter la version des parcours déjà importés avant de rediffuser, sinon l'app peut garder l'ancienne copie.

## Exercices manquants : toujours les écrire (Nathan, 2026-11-05)

À **chaque** travail sur un parcours (création, réglage, fiches seules,
relecture des tirages), noter ce qui manque pour que les exercices
couvrent vraiment le savoir-faire, afin de développer ces exercices dans
MathALÉA. Ne pas se contenter de le dire dans le chat.

- Où : `explorer/<catalogue>-manques.md`, tableau « Exercices à créer ou à
  étendre » (le créer s'il n'existe pas, sur le modèle de
  `explorer/prequalifiant-manques.md`). Une ligne par savoir-faire :
  savoir-faire et ceinture ; couverture actuelle (exercices, uuid, ce qui
  manque dans les tirages) ; proposition.
- Quand l'écrire : savoir-faire sans exercice interactif ; ceinture qui
  repose les questions d'une autre ceinture ; réglage qui ne produit pas
  ce que le titre annonce (une partie seulement des cas, unité absente des
  tirages) ; QCM gardé faute d'exercice à réponse tapée ; exercice non
  interactif ou mal corrigé sur téléphone.
- Proposition : d'abord les exercices **référencés** du référentiel du
  pays à essayer (id, uuid, réglage `sup` utile), puis, s'il n'y en a pas,
  un exercice à créer ou une famille à ajouter, avec un exemple de question
  et ses paramètres. Assez précis pour qu'on puisse l'écrire sans relire le
  parcours (skill `mathalea-exercice` dans le dépôt MathALÉA).
- Tenir le tableau à jour : retirer la ligne quand le parcours est
  complété, et signaler les lignes ajoutées dans le compte rendu à Nathan.

## Retours de la première séance en classe (Préqualifiant, octobre 2026)

- Premières ceintures : phrases à **une seule opération** (9NO1F-7 `1f853`
  avec `sup4: "1"`, puis `"1-2"` plus loin). Les phrases à trois opérations
  imbriquées ne vont pas en début de parcours.
- Règles avant écritures difficiles : une règle à la fois, d'abord avec des
  puissances de 10 (10NO3D-2 `f5dcf`, `sup2: "1-3"` ; 10NO3D-21 `6b2e5`,
  `sup: "1"`) ; pas de quotient avec changement de base (10NO3D-27) dans une
  première ceinture de règles.
- Espaces entre les chiffres : jamais exigés (le moteur de l'app les ignore,
  le clavier du téléphone ne les tape pas). Ne pas choisir un exercice pour
  « écrire avec les espaces ».
- Unités : l'élève tape le nombre puis la touche d'unité du clavier de
  MathALÉA (cm, cm², cm³). Vérifier que la touche existe pour l'unité attendue.
- Tout format de réponse de `docs/types-de-reponse.md` marqué « correcte » se
  saisit au téléphone ; un format « prise en compte » (construction, jeu,
  programme) se fait mal au doigt : l'éviter dans un parcours mobile, ou le
  signaler à Nathan.
- Nouvelle version d'un parcours diffusé : `version` + 1, et noter le
  changement dans le fichier `*-manques.md` du catalogue.

## Avant de rendre : aperçu et parcours de A à Z

1. **Aperçu pour Nathan, à chaque travail sur un parcours** (pnpm dev) :
   `node e2e/apercu-parcours.mjs <fichier.json> <id>` écrit dans
   `apercus/<id>/` chaque fiche (étapes dévoilées, question « À toi » répondue)
   et chaque question dans l'ordre de passage, avec la ceinture et l'exercice
   en légende, une planche par ceinture (`planche-k.png`) et `index.html`.
   Relire soi-même chaque planche (difficulté croissante, vocabulaire,
   calculs), puis **envoyer les planches à Nathan** pour validation.
2. **Parcours joué de A à Z** : `PARCOURS=<id> node e2e/parcours-az.mjs
   <fichier.json>` : un élève qui répond juste à chaque question doit obtenir
   chaque ceinture (vrais seuils) jusqu'au suivi. Un échec « bonne réponse
   comptée incorrecte » est un exercice à remplacer ou un bug à corriger.
3. Le contrôle du format (`lireFichier`, plus haut) et `pnpm test` (les
   fichiers de `explorer/` sont contrôlés).

## Rédaction

Français, titres d'élève courts (sans la référence du site), aucun tiret
cadratin, objectif concret (« Additionner deux relatifs sans hésiter »).
