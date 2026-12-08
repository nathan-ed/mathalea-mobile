---
name: mathalea-mobile
description: Développer, tester et publier l'app MathALÉA mobile (Tauri 2, Svelte 5, moteur MathALÉA embarqué) - exigences de Nathan, architecture, partage par drives, moteur, Android, builds, CI, releases et pièges connus. À charger avant toute modification de ce dépôt.
---

# MathALÉA mobile : savoir-faire du projet

Dépôt : `~/Documents/projets/mathalea-mobile`. Consignes courtes : `AGENTS.md`
(lien `CLAUDE.md`). Détails techniques : `docs/developpement.md`. Guide
enseignant : `docs/enseignants.md`. Ce skill rassemble ce qui a été appris
en développant les versions 0.1.0 et 0.1.1 (octobre 2026).

## 1. Exigences de Nathan (à respecter sans qu'il le redise)

Gratuit et libre (Nathan, 8 décembre 2026 : « tout gratuit, tout open source,
c'est la voie qu'il faut suivre »)
- L'app reste gratuite pour les élèves et les enseignants, sans publicité,
  sans achat intégré ni abonnement ; code public sous AGPL-3.0, comme
  MathALÉA. Toute dépendance, service ou outil ajouté doit le permettre
  (licence libre compatible, pas de service payant imposé aux utilisateurs).

Rédaction
- Français partout : interface, commentaires, docs, réponses. Aucun tiret
  cadratin (le caractère long), ni dans le chat ni dans les fichiers.
- Docs « concises, claires, aucun style IA ».

Design (« les dev MathALÉA en charge du design vont me tomber dessus »)
- 100 % charte MathALÉA : uniquement les classes Tailwind présentes dans
  `static/moteur/moteur.css` (compilées par le site). Avant d'utiliser une
  classe nouvelle, la chercher :
  `grep -c '\.h-9[{,: ]' static/moteur/moteur.css` (0 = absente, ne marche pas).
- Composants repris du site : `Tuile` (MobileTile), `ChampTexte`
  (InputText), `ChoixRadio` (FormRadio), classes de `src/lib/ui/classes.ts`
  (`boutonAction`, `boutonInverse`, `listeGroupee`, `pastille`).
- « Ça fait trop site web » (testeurs, octobre 2026) : couleurs, polices et
  icônes de MathALÉA, mais **formes d'app** (décision de Nathan). `EnTete`
  (logo à l'accueil seulement, ailleurs retour + titre), `BarreOnglets`
  (onglets élève en bas), `Feuille` (confirmations en panneau du bas), bouton
  flottant (`.bouton-flottant`), boutons sans majuscules ni survol, cartes
  sans cadre, pas de pied de page (licence dans Réglages, « À propos »),
  thème dans Réglages (« Apparence »), texte non sélectionnable hors champs,
  dé qui tourne au lancement (`app.html`). CSS propre à l'app dans
  `src/app.css` avec les variables `--color-coopmaths*` de moteur.css.
- Bouton retour du téléphone partout (`navigation.svelte.ts`, `retourSi`) :
  tout nouvel état « ouvert » (sous-niveau, panneau, mode) doit déclarer
  `retourSi(() => ouvert, () => (ouvert = false))`.
- Rien d'« AI-like » : pas de dégradés, pastilles décoratives, slogans, texte
  de remplissage ni placeholder. Chaque texte porte une information ou une
  action (« aucun placeholder ou dead text avec moi »).
- Ni « tu » ni « vous » dans l'app (Nathan, 2 décembre 2026 : « jamais de
  connecte-toi, jamais de tu ») : infinitif ou tournure impersonnelle
  (« Se connecter à internet… », « Choisir sa classe », « Tester son niveau »).
- Aucune tournure IA dans les textes de l'app (Nathan, 26 novembre 2026) :
  écrire ce qu'un enseignant dirait en classe, avec les mots de l'action.
  Refusé : « Conseillé après… », « Il faut 4/4 », « en priorité »,
  formules de conseil ou de mise en valeur. Préféré : « Commencer »,
  « Commencer sans avoir fait la ceinture blanche », « Obtenue dès 4 sur 5 ».
- Beau, motivant, « 300 % intuitif », « 100 % fluide » pour les élèves.
- « L'appli doit être nickel. N'oublie jamais les Android 11 » : chaque
  changement d'interface ou d'Android s'essaie aussi sur Android 11 (des
  collègues et élèves l'ont encore, souvent sous MIUI), pas seulement sur le
  dernier Android de l'émulateur. Voir section 5.
- Vocabulaire : « correcte(s) / incorrecte(s) » (pas « juste / pas juste »),
  l'app s'appelle « MathALÉA » (logo : dé + « MathALÉA par CoopMaths »),
  pas de « min » de durée, pas de badge « Hors ligne » (tout est hors ligne).
- Icônes boxicons avec `aria-hidden="true"`.
- Captures à vérifier à 390 px, en clair et en sombre.
- Tout changement d'interface : **montrer les captures à Nathan** (390 px,
  clair et sombre, écrans touchés) avant de dire que c'est fini, sans
  attendre qu'il les demande (« montre-moi une capture pour valider »). Prendre
  la capture après les animations (panneaux, changement d'écran).

Vérification (Nathan, 17 octobre 2026 : « chaque release touche beaucoup de
monde, on ne peut pas se permettre d'avoir des erreurs comme ça »)
- Rien ne part sans avoir été parcouru **comme un élève** : vraies réponses
  (case cochée, saisie au clavier), vrais boutons, jusqu'au bilan puis au
  suivi. Un test qui écrit les réponses dans `localStorage` ne prouve rien
  sur l'interface (c'est ainsi que le 0/15 et la fiche « CAN CM2 sujet 2024 »
  sont passés en 0.3.1).
- Téléphone (390 px, tactile) **et** fenêtre de bureau (testeurs sur Mac) ;
  à chaque écran : bouton du bas visible et touchable (`elementFromPoint`),
  aucun texte interdit (CAN, noms de sujets), clair et sombre.
- Chaque chemin de sortie : quitter, reprendre, supprimer la tentative,
  bouton retour. Vérifier où l'on arrive.
- Relancer toutes les suites e2e, pas seulement celle du changement. Une
  suite en échec n'est jamais « déjà cassée » : la réparer ou trouver le bug.

Ergonomie décidée
- Profil : tout le monde est élève ; « Je suis enseignant » (interrupteur en
  bas des Réglages, pas d'infobulle sur mobile) remplace les onglets par ceux
  de l'enseignant (2026-10-20) : Parcours (bibliothèque, objectifs), Classes
  (et leurs sessions), En classe (sessions), Explorer. Mes parcours et Suivi :
  « Vue élève » (bandeau « Quitter »). « Les élèves ne devraient jamais voir
  Créer. » Toucher un parcours de la bibliothèque ouvre sa page
  (`FicheParcours`), pas l'éditeur. Une session porte sa classe (facultatif). Pas de choix
  du profil au premier lancement (programme seulement). L'enseignant voit
  toutes les classes de ses dossiers (pastilles), l'élève choisit la sienne.
- Dossiers suivis et bibliothèque de l'enseignant (Nathan, 2026-11-01 : en
  passant enseignant « je voyais plus les classes ») : le **premier** dossier
  suivi d'un enseignant sans bibliothèque ni drive est repris d'office
  (classes, parcours, lien du drive : `reprendrePremier`, au passage en
  enseignant, à l'ajout d'un lien, au lancement). Les **suivants** se
  reprennent dans les Réglages (« Dossiers partagés ») : « Classes et
  parcours » ou « Seulement les parcours » (collègue : ni classes ni lien).
  « C'est là où c'est le plus pratique » : pas de panneau ni de bloc ailleurs.
  Mise en route seulement si l'app ne connaît aucun lien ; sans drive, le
  rappel dit « Drive pas encore configuré » (jamais « Version différente »).
  (Mode enseignant, retiré à la 0.6 : branche `mode-enseignant`.)
- Rien de chargé (« c'est hyper chargé », « pas joli ») : un seul bouton plein
  par écran ; actions secondaires en lien (`boutonLien`) ou dans « Autres
  actions » (panneau du bas en liste avec icônes) ; confirmations et
  garde-fous en panneau du bas, jamais en encadré dans la page.
- Éditeur de parcours : **un seul écran** pour créer et modifier (pas
  d'assistant à étapes : « trop compliqué »). Tout prérempli à la
  modification, réglages d'exercice modifiables sur place à partir des valeurs
  choisies, ligne « À compléter : … » tant qu'il manque une information.
- Classes et chapitres existants toujours proposés (les siens et ceux des
  dossiers suivis), chapitres des classes cochées d'abord.
- Ajout d'exercices comme sur le site : niveau, puis chapitre (noms du site),
  recherche, réglages (paramètres du site) et aperçu.
- Après « Valider » / « Enregistrer et quitter » : panneau du bas qui propose
  « Exporter tous les parcours », « Choisir les parcours à exporter » et, sans
  classe, « Donner à des classes ». C'est « le
  plus important » : sans fichier, rien n'arrive aux élèves.
- Réglages de l'app : chaque réglage s'applique aussitôt ; après un
  changement, bouton « Enregistrer et quitter » qui ramène à l'accueil.
- Entrée : champ suivant (ajoute la classe saisie, importe le lien collé).
- Un élève avec une seule classe voit directement son contenu.
- Bouton retour (Nathan, 2026-10-20 : « on devrait toujours repasser par
  l'écran d'accueil ») : l'onglet de départ (Parcours pour l'enseignant, Mes
  parcours pour l'élève) est le seul d'où « retour » quitte l'app ; tout
  autre onglet y ramène. Vérifier par `node e2e/retour.mjs`.
- Sessions de l'enseignant (2026-10-20) : tout au même endroit, l'onglet En
  classe ; « Lancer la session » mène directement à la page de la session
  (QR code et code affichés), jamais un détour par plusieurs onglets.

Fonctionnalités (Nathan, 2026-10-30 ; liste dans `docs/developpement.md`, « À faire »)
- À faire : grands écrans ; toutes les fiches de cours à un endroit
  (enregistrer, organiser) ; ceinture générale **par chapitre** (jamais par
  parcours) ; plusieurs appareils pour un élève par **fusion** des données.
- **Aucune notification hors de l'app** (rappels de révision dans l'app seulement).
- Plus tard : suivi de classe dans la durée, sauvegarde sur un drive en
  lecture seule, catalogue servi par MathALÉA.

Git et publication
- « Ne rien commiter ni pousser sans demande explicite » en général. Sur ce
  projet, Nathan a demandé de **pousser souvent**, même sans release prête.
- Pas de MR sur ce dépôt (Nathan, 2026-11-04) : une fois le travail vérifié,
  le pousser directement sur `main`, sur la forge (`origin`, HTTPS avec glab)
  puis sur le miroir GitHub (`github`), qui ne se met pas à jour seul.
- Une session = une branche et un worktree (`bash scripts/worktree.sh <nom>`) ;
  le travail en cours se commite sur sa branche, jamais laissé dans la copie
  de travail de `main` (plusieurs sessions, locales et cloud, travaillent sur
  ce dépôt ; un « WIP temporaire » mis de côté puis réappliqué a failli se
  perdre le 2026-10-30). Une seule suite e2e à la fois sur la machine : les
  worktrees partagent les ports 1420 et 8702.
- MathALÉA : « on ne fork pas ». Le moteur est dans le `main` de MathALÉA
  (MR !9394) ; nos ajouts vivent dans `moteur/fichiers/` (voir 3). Pousser
  vers MathALÉA : HTTPS avec `-c 'credential.helper=!glab auth git-credential'`
  (le SSH ne passe pas) ; travailler dans `~/Documents/projets/mathalea`
  (Nathan l'a autorisé) puis le remettre sur sa branche.

## 1 bis. Langage visuel de la 0.8.0 (Nathan, 26 novembre 2026)

Refonte complète après « trop d'espace, ces grosses boîtes », « il faut 4 / 4
fait très IA », fiches « très IA » ; recherche dans `docs/recherche-ui-mobile.md`.
- **Des listes, pas des boîtes** : lignes séparées par un trait fin
  (`.ligne-liste`, `.liste-lignes`, `listeGroupee`/`elementListe` de
  `classes.ts`), hiérarchie par la typographie. Jamais de carte dans une carte
  ni de bordure de couleur autour d'une carte (signes d'interface « IA »).
- **Une seule surface en relief par écran** (`.surface`) : la carte « À faire
  maintenant » de l'accueil, la ceinture en cours de la page du parcours, la
  règle « À retenir » d'une fiche.
- **Intertitres** `.titre-section` : petites capitales de la police
  (`font-variant-caps`), jamais `text-transform` (le texte lu devenait
  « ÉPINGLÉS », suites et lecteurs d'écran).
- **Ceintures** : obtenues pleines, à obtenir hachurées de leur couleur (gris
  pour la blanche) ; des tirets seuls ne distinguaient pas la blanche obtenue.
  Petites sur les tuiles (`.ceinture-mini`), en grand au bilan.
- **Tuile** = ligne : titre en pleine largeur, ligne d'état dessous ; épingler
  et cacher par l'appui long (ou clic droit), bouton « Actions » invisible mais
  atteint au clavier et par les lecteurs d'écran. Suites : `actionTuile` de
  `e2e/attente.mjs`.
- **Page du parcours** : grand titre en entier (celui de la barre revient au
  défilement, `titreCache` d'`EnTete`), échelle de ceintures, bouton principal
  dans la barre du bas, placée avant le contenu dans la page (première action
  atteinte au clavier ; sinon « Commencer cette ceinture » passait devant).
- **Bilan** : « Ceinture jaune obtenue » / « pas encore obtenue », une pastille
  par question, « n bonnes réponses sur N », « Obtenue dès n sur N ».
- **Séance** : la ceinture visée dans la barre ; drapeau sur la ligne
  « Question n sur N ». **Fiche** : page de manuel, étapes numérotées.
- Accueil (Nathan, 27 novembre 2026) : jamais le nom de la classe au-dessus des
  chapitres (il se confondait avec eux ; plusieurs classes : les pastilles du
  haut), pas de « N parcours » ; un chapitre est un titre noir plus grand que
  les titres des parcours, avec sa flèche dans un rond (on voit qu'il se replie).
- Recherche à partir de 7 parcours (accueil) ou 8 fiches ; ajout de la classe
  en une ligne quand des parcours sont déjà là, « Récupérer une sauvegarde »
  toujours sur l'accueil.
- Suite `e2e/interface.mjs` (dans `verifier-release.sh`) ; captures avant et
  après une refonte : `e2e/vitrine.mjs`.
- Compatibilité : iOS / iPadOS 16.4 et macOS 11 minimum (`tauri.conf.json`,
  lookbehind et color-mix du moteur et de Tailwind 4) ; écran « Appareil trop
  ancien » / « Mise à jour nécessaire » dans `app.html`. Chantier iOS 15.4
  (Nathan, 4 décembre 2026) : le CSS de Tailwind 4 a ses replis pour Safari
  15.4, le vrai obstacle est les lookbehind. 5N1E-5 et les applications
  externes sont sortis du moteur (`horsMoteur.ts`) ; les autres viennent de
  MathALÉA, d'apigeom et de compute-engine (MR à la source : !10714,
  apigeom!89). Contrôle de tout ce que Safari 15.4 ne connaît pas
  (`scripts/compat-ios15.mjs` : expressions régulières, syntaxe, fonctions
  récentes ; constats connus dans `scripts/compat-ios15-connus.json`), par
  `tests/compat-ios15.test.ts` (moteur) et l'étape `compat-ios15` de
  `verifier-release.sh` (moteur et app construite) : aucun nouveau. Fonctions
  récentes comblées dans le moteur : `moteur/fichiers/src/moteur/compat.ts`.
  Les deux lookbehind de compute-engine ne se déclenchent pas dans MathALÉA
  (analyseur de types internes, `\qty`/`\SI`) : 0 sur les 7797 tests
  unitaires, compute-engine instrumenté (4 décembre 2026). Plus tard, avec
  le MacBook Pro de Nathan (décembre 2026) : simulateur iOS 15 dans Xcode
  (son Safari est celui d'iOS 15 ; runtime à télécharger, ou Xcode plus
  ancien par `xcodes`), app web servie par `vite preview` et inspecteur web,
  puis script piloté par `safaridriver` (pas Playwright) qui prépare les 571
  exercices du catalogue comme `e2e/catalogue-moteur.mjs`, enfin l'app Tauri
  (baisser `minimumSystemVersion`, écran « Appareil trop ancien » et CSS
  `color-mix`). Jamais de lookbehind
  dans le code de l'app ni dans `moteur/fichiers`. `pnpm check` ne contrôle
  pas `moteur/fichiers` : une erreur de type n'y apparaît qu'au build ou aux
  suites e2e (variable `chemin` masquée dans `listerExercices`, vue par
  `e2e/exercice-inconnu.mjs`).

## 2. Architecture

- Tauri 2 + SvelteKit statique (Svelte 5, runes). Partie Rust :
  `telechargement.rs` (drives sans en-tête Origin), `moteur.rs` (mises à jour
  signées du moteur, protocole `moteur://`), `partage.rs` (feuille de partage
  Android), plugins sql, http, dialog, fs, opener.
- Données locales (SQLite via `stockage.ts`, `localStorage` dans un
  navigateur). Aucun compte, aucune donnée élève ne quitte l'appareil.
- Identifiant `fr.coopmaths.mathalea`, productName `MathALEA`, AGPL-3.0.
  `pnpm app` lance la version de dev sous `fr.coopmaths.mathalea.dev`
  (`src-tauri/tauri.dev.conf.json`) : données séparées de l'app installée.
  Données Linux : `~/.config/fr.coopmaths.mathalea[.dev]/parcours.db` et
  `~/.local/share/fr.coopmaths.mathalea[.dev]/` (moteurs téléchargés).
  Une AppImage qui « a déjà des parcours » lit ces données, ce n'est pas un bug.

Modèle (`src/lib/catalogue.ts`)
- `Parcours` : id (`[a-z0-9-]+`, stable), version (V1, V2…), titre, objectif,
  niveau, theme (= chapitre), difficulte 1-3 (Découverte, Entraînement,
  Approfondissement), presentation (`une_question_par_page`,
  `un_exo_par_page`, `liste_exos`), correction (`question`, `page`,
  `parcours` : avec `parcours`, changer de page ne valide rien), etapes.
- `Etape` : uuid, id, titre (titre MathALÉA brut avec `$`), `titreMasque`,
  nbQuestions, `sup`…`sup4` (chaînes, comme l'URL du site). `titreEleve()`
  enlève la référence et les `$`, ou donne « Exercice n ».
- Une séance garde une copie figée de son parcours (`contenu`) : ne jamais
  relire la version courante pour rejouer, relire ou reprendre. Résultats par
  version (`resultats:<id>@<version>`). Session partagée : code (ex. `1k3lr`),
  graine `code-id-vversion-étape`.

Bibliothèque de l'enseignant (`src/lib/bibliotheque.ts`)
- `enregistrer()` : modification d'un parcours déjà exporté = version
  suivante. Doit renvoyer `{ ...b, … }` (un oubli effaçait `lien`).
- `exporter()` : banque complète (« Exporter tous les parcours »), marque
  `exportee` par classe et pose `empreinte` (classes, parcours et
  attributions, objectifs). `aJour()` compare : sinon bannière « Version
  différente de celle du drive » / « Mettre à jour » sous la barre de chaque
  écran (`EnTete`, état dans `rappelExport.svelte.ts`, hors séance), puis
  « Fichier exporté : déposez-le sur le drive » jusqu'à `verifieLe` (dossier
  relu par `actualiser()`) ; sans lien, « Drive pas encore configuré » /
  « Configurer ». Croix : fermée jusqu'au prochain lancement.
  `completerEmpreinte()` au lancement : une bibliothèque d'avant 0.3.4 déjà
  exportée ne déclenche pas de fausse alerte. `sansEcartDrive()` : charger ou
  retirer la démonstration ne rend pas le drive « différent ».
  Nathan (17 octobre 2026) : par défaut on exporte **tout** ; l'attribution
  aux classes vient ensuite ; bannière « toute petite, discrète », sans date
  ni nom de fichier. Pas de message positif (« le dossier a le dernier
  fichier ») : on ne signale que ce qui reste à faire, la bannière disparaît
  quand c'est fait.
- `exporterChoix(b, ids)` : quelques parcours (panneau « Exporter des
  parcours », tous cochés par défaut ; tous cochés = fichier complet).
- `exporterUn()` : un parcours seul (`parcours-<titre>.json`, nom stable pour remplacer le précédent). Ne compte
  pas comme exporté par classe, mais marque sa version diffusée (`exportee['']`) :
  sinon un parcours seul déposé dans le dossier restait en V1 après
  modification et n'arrivait jamais aux élèves.
- Import d'un fichier (« Éditer un parcours existant ») : classes gardées
  par parcours (clé `importes-classes`), reprises par `adopter()`.
- `adopter(b, p, classes)` : reprise d'un parcours d'un dossier ou d'un
  fichier. Jamais de doublon (même id) ; une version plus récente remplace la
  copie locale ; les classes d'origine sont reprises.
- « Éditer un parcours existant » (`modeles` dans `+page.svelte`) : un
  parcours par id à sa version la plus haute, masqué si l'enseignant a déjà
  la même version ou plus récente. Import d'un fichier `.json` possible.

Organisation des parcours (0.2.0, voir `docs/developpement.md`)
- « On crée pour un niveau, on donne à une classe » (Nathan) : aucune classe
  dans l'éditeur ni dans le panneau d'après-enregistrement ; attribution dans
  la vue Classes de l'onglet Créer (Parcours / Classes / Objectifs).
- Paliers et ceintures : `paliers` (nombre d'exercices de chacun), `acces`
  `libre`|`seuil`, `seuil`, `ressource` (pour revoir), `pause` (contenu après
  le palier : « une pause du type on peut insérer un contenu théorique… un
  bravo »), `style` `paliers`|`ceintures`, `premiereCeinture` (on peut
  commencer à l'orange), `ouverture` (2026-10-27, « débloquer les paliers
  avec une date ») : instant avec le décalage de l'enseignant, **8 h** du jour
  choisi (Nathan : « 8:00 matin » ; `HEURE_OUVERTURE`, `ouvertureDuJour`,
  `2026-11-12T08:00:00+01:00`), écrit aux élèves « à partir du jeudi 12
  novembre à 8 h ». Nathan : « c'est
  selon l'appareil du prof, c'est lui qui fait foi » ; jamais l'horloge du
  téléphone de l'élève : heure des serveurs (`heure.svelte.ts`, en-tête Date
  de mathalea.fr et forge.apps.education.fr, la plus petite : coopmaths.fr
  avait 22 min de retard), hors ligne = fermé avec « connexion à internet
  nécessaire ». Fermé en plus de l'accès (ET), aussi pour le premier palier ;
  garde-fou dans `commencer` ; les sessions (QR, code) passent outre. Éditeur :
  puce « À partir d'une date » puis le champ date seul, **aucun texte en
  dessous** (Nathan : « ça surcharge pour rien »). Une app plus ancienne ignore
  le champ. Test : `node e2e/ouverture-paliers.mjs` (relais `/__heure` simulé,
  téléphone avancé, hors ligne, passage de 8 h). Site : branche
  `parcours-ouverture-date` (worktree `mathalea-ouverture`). Ne pas dire « jalon ». Couleurs des ceintures : seule
  exception à la charte, sur la ceinture elle-même (`CEINTURES`).
- Une séance = un palier ; pourcentage du parcours seulement pour un passage
  complet ; tuile « 1/3 » ; session partagée sur un palier ouvert ; bilan de
  palier avec la pause et « Continuer ».
- Objectifs : objectif du programme lu par le moteur (`listerExercices`, code
  sous le chapitre), mémoire par exercice (`cleExercice`), CSV au fil de
  l'année ; Suivi élève : objectifs (meilleur niveau, date au toucher) et
  ceintures (`objectifsTravailles`, `ceinturesObtenues`).
- Publication : le fichier porte toute la bibliothèque (`bibliotheque`) ;
  état « prêt à déposer » puis vérification du dossier (`publieLe`,
  `verifieLe`) ; reprise (`reprendre`) depuis un lien ou un fichier.
- **Toujours reporter sur la page `?v=parcours` du site** (demande de Nathan)
  tout changement du modèle de parcours ou de l'éditeur (nouveau champ,
  valeur par défaut, contrôle) : types `parcoursTypes.ts`, contrôle
  `parcoursFile.ts` (`isParcours`), valeurs par défaut `parcoursLibrary.ts`
  et `Parcours.svelte`, formulaire `ParcoursEditor.svelte`, test
  `tests/unit/parcours.test.ts`. D'abord récupérer `main` de MathALÉA
  (`git fetch` en HTTPS avec glab), une branche par changement depuis
  `origin/main`, puis push et MR (`glab mr create -R coopmaths/mathalea`).
  Exemple : MR !9426 (`enTetesMasques`, `melanger`).
- Fiches de cours : contenu de l'app seulement (Nathan, 2026-10-26 : « le
  site n'a pas les fiches, elles sont dans l'application ; idem pour les
  parcours que l'on propose »). Le site est l'éditeur : onglet Fiches et
  fiches par palier (branche `parcours-fiches` de MathALÉA, détail dans
  `docs/a-reporter-site-parcours.md`). Ligne éditoriale et contrôle : skill
  `fiches-cours`, `npx tsx scripts/verifier-fiche.mts`.
- Page du site `?v=parcours` : dans `main` de MathALÉA depuis octobre 2026
  (la première MR a été fusionnée). Worktree
  `~/Documents/projets/mathalea-parcours` (ancienne branche `parcours-enseignants`),
  `src/lib/parcours/` (identifiants en anglais, règle du dépôt) et
  `src/components/setup/parcours/` ; fenêtre d'ajout du site réutilisée
  (`TypstAddExerciseModal`, options facultatives). « Rien de nouveau » : ne pas
  refaire un sélecteur d'exercices, réutiliser celui du site.
- Affichage (octobre 2026) : `enTetesMasques` (questions enchaînées,
  numérotées 1, 2, 3…) et `melanger` (ordre tiré une fois, `Seance.ordre`,
  du code en session partagée ; `questionsOrdonnees()` pour l'affichage,
  `questionsDe()` pour bilan et suivi). Vrais pour un nouveau parcours,
  absents = comportement d'avant (ne rien changer chez les élèves).
- Éditeur : « tout doit apparaître » (Nathan) : les exercices du menu du
  site selon le pays (FR ou CH), interactifs ou non, sauf « Égalité
  filles-garçons » (rangé à part sur le site). Un exercice non interactif se
  fait sur papier : « Voir la correction », hors score, passées et seuils
  (`Seance.papier`), bilan « Correction vue » (choix de Nathan). Le
  référentiel a des doublons d'uuid dans un même chapitre : dédoublonner
  toute liste à clé (l'ancienne suite `recherche.mjs`, branche
  `mode-enseignant`, ouvrait tous les chapitres).
- Teste ton niveau (Explorer, programme France seulement depuis la 0.4.12 :
  Nathan, 2026-11-01, « si on est en mode Suisse on voit pas ce test » ;
  `testPropose` dans `+page.svelte` ; « on prend les annales », Nathan) :
  `src/lib/testNiveau.ts`, `TestNiveau.svelte`. Sujets CAN officiels de 2024
  et après (`can<niv>a-<année>`, racine `CAN` du référentiel FR, même en
  Suisse) ; `MetaExerciceCan` donne les questions de `sup2` (« 3-7-12 »).
  Une série de 15 (Nathan : « 30 c'est beaucoup ») : 5 parmi les questions
  1 à 10, 10 parmi les suivantes, classées par domaine (« classer les
  questions et tirer parmi » pour éviter les redondances :
  `scripts/questions-can.mts` → `src/lib/questionsCan.json`, par source,
  titre, domaine ; une question reprise par deux sujets = même source),
  80 %, correction à la fin puis bilan direct par question, sans nom de
  sujet. Ceinture par niveau (CM1 blanche … Terminale noire 3e dan).
  **Aucune mention de la CAN ni des sujets côté élève** (Nathan : « on ne
  voulait plus de références à ces CAN ») : titre et ceinture seulement
  (`presenterTest`, appliqué aussi aux tirages enregistrés), étapes
  `titreMasque`. Un test n'a pas de fiche de parcours : supprimer une
  tentative ramène aux niveaux, il n'est jamais ajouté à l'accueil. Pas de
  score dans la séance avant la soumission (il afficherait 0/15).
- Révisions espacées (`revisions.ts`, `Revisions.svelte`, tuile en haut de
  « Mes parcours ») : sur l'appareil, sans l'enseignant, l'élève peut choisir
  ses chapitres (Nathan, 2026-10-19). Leitner 1, 3, 7, 21, 56 jours, échec =
  boîte précédente, ceintures jamais retirées, séance de 3, 6 ou 10
  questions au choix (une par exercice), jamais de stock affiché, séance
  mélangée sans titres (`entrelacer`). Depuis novembre 2026 : un exercice
  manqué revient le lendemain ; « Préparer une évaluation » (jour et parcours
  choisis par l'élève, séances sur ces parcours sans attendre les dates,
  réussite en avance sans effet sur les boîtes, fin d'office le lendemain) ;
  chapitres écartés (`sansChapitres`) au lieu de chapitres choisis. Détails : `docs/developpement.md`, test
  `node e2e/revisions.mjs` (horloge Playwright `page.clock`).
- Changer d'appareil (Nathan, 2026-10-27 : « s'ils changent de téléphone,
  qu'ils puissent récupérer leur session ») : sauvegarde complète
  (`sauvegarde.ts`), « Récupérer mes données » sur le premier écran
  (`ChoixProfil`), aperçu commun (`ConfirmationRestauration`, séances en
  cours comptées). Plus tard (demandé, pas fait) : plusieurs appareils en
  parallèle (fusion plutôt que remplacement), fichier partagé depuis un
  drive en lecture seule. Test : `node e2e/changer-appareil.mjs`.
- Suivi : « tout doit y figurer, ce sont des ceintures comme les autres » :
  tests passés (ligne par niveau, ceintures CM1 à Terminale dans l'onglet
  Ceintures) et parcours de l'Explorer même non ajoutés à l'accueil
  (`parcoursSuivis` dans `+page.svelte`). Onglet Ceintures (Nathan,
  2026-11-04) : seulement les parcours commencés (« sinon beaucoup de
  ceintures vides, démoralisant ») ; ceinture obtenue en couleur, pas de
  coche ; à obtenir : contour pointillé.
- Retours de vérification (2026-11-04) : jamais les smileys de MathALÉA
  (😎, ☹️) ; `BlocQuestion` les remplace par la pastille « Correcte » /
  « Incorrecte » des fiches (`pastille-verification`, MutationObserver sur
  la question). Onglets de pages : icônes `bx-check` / `bx-x`.
- Correction à la taille de l'énoncé (`.correction-eleve`, comme
  `.question-eleve`). Grande fenêtre d'ordinateur (≥ 1280 px) : colonne de
  64rem (`--largeur-colonne`), barres du bas alignées sur la colonne
  (`.barre-bas`), fond sur toute la largeur.
- Lien de classe (2026-11-04) : `<lien du dossier>?classe=3A` (ou
  `&CLASSE=3A` collé) choisit la classe d'office (`separerClasse`,
  `lienDeClasse` dans `partage.ts`) ; QR code de classe : lien affiché et
  « Copier le lien ». Le QR code reste `MACLA1.` (lu par les apps déjà
  installées) ; le scanner accepte aussi un simple lien.
- Élève sans lien : « Je n'ai pas de lien » (clé `sans-lien`) ; l'accueil ne
  demande plus le lien, tuile Explorer et « Ajouter le lien de ma classe ».
- Parcours ajoutés depuis l'Explorer : rangés avec ceux de la classe, par
  chapitre (`ContenuClasse`, organisables), boussole à côté du titre ; plus de
  section « Ajoutés depuis Explorer ».
- Onglet Fiches (2026-11-04, « il y en a trop ») : recherche par début de
  mot (`chercherFiches`), « Mes fiches » puis chapitres dépliables, et
  parcours dépliables dans un chapitre qui en a plusieurs (`parParcours`,
  `fiches.ts`) ; un seul chapitre est déplié d'office.
- `titreMasque` : l'exercice disparaît de la fiche vue par l'élève (ni titre,
  ni « Exercice n ») et n'a pas de titre pendant l'activité.
  Les questions des sujets sont souvent importées d'un autre sujet (les 10
  premières communes à deux niveaux) : lire les imports du sujet, pas son
  dossier. Les sujets 2018-2023, « Spéciale année » (NY) et Aléa/CoopMaths
  ne choisissent pas leurs questions. Vérifier : `node e2e/sonde-can.mjs`,
  `node e2e/test-niveau.mjs` (app construite sur 1420).
- Explorer par degré puis par chapitre (Nathan, 2026-10-26) : noms et ordre
  repris du référentiel de MathALÉA (« si le référentiel change, il faut que
  ça change »), `src/lib/explorer.ts` (`reperesDu`, `arborescence`) ; seuls
  les degrés et chapitres qui ont des parcours apparaissent ; pays déduit du
  niveau (aucun champ `pays`). « Commencer » ajoute à Mes parcours ;
  enseignant : « Donner à des classes » (`adopter`, puis sa page). Page d'un
  degré : tous ses parcours sous le titre de leur chapitre, sans écran de
  chapitre ; « + » sur chaque tuile pour ajouter d'un toucher, « ✓ » pour
  retirer, « Tout ajouter » pour le reste du degré (accueil de l'élève,
  bibliothèque de l'enseignant) (Nathan, 2026-11-03). Accueil : épingle et
  œil (cacher, `caches`) sur chaque tuile, sans « ⋯ » ; parcours cachés en
  bas, repliés. Sources
  du catalogue dans `explorer/` (Suisse : `ch-4e-college.json`, chapitre
  4mInt). Le référentiel se lit dans le moteur compilé (`listerExercices`),
  même sans accès à la forge (moteur extrait d'un `.deb` de release si
  besoin). Test : `node e2e/explorer.mjs`. À venir : « ceinture générale »
  de chapitre (plusieurs parcours courts), à confirmer par Nathan.
- Fiches de cours (Nathan, 2026-10-26) : écrites par Claude, relues « très
  attentivement » par Nathan ; s'inspirer d'Alloprof sans copier. Pas
  d'éditeur dans l'app. Graphiques tracés par l'app (« ne pas utiliser tout
  le moteur »), figures riches en SVG/PNG faites par Typst ou TikZ. Fiche
  d'office la première fois si `avant`, sinon ressource du parcours. Voir
  `docs/developpement.md` (Fiches de cours). Report sur `?v=parcours` :
  Nathan le fait lui-même en local d'après `docs/a-reporter-site-parcours.md`.
- Parcours de l'Explorer : seulement des exercices référencés dans le
  référentiel du pays (pas « Non classés », pas d'exercice français en Suisse).
- Démonstration : `static/demo/parcours-demonstration.json`
  (`npx tsx scripts/demonstration.mts`), chargée et retirée dans les Réglages
  (enseignant), classe `LIEN_DEMONSTRATION` jamais synchronisée.

## 3. Moteur MathALÉA

- Jamais importé dans le code : chargé à l'exécution depuis `static/moteur`
  (non versionné). Contrat : `src/lib/moteur.ts` (`API_ATTENDUE = 1`).
- Source : `moteur/` = `COMMIT` (commit de MathALÉA), `fichiers/`
  (`src/moteur/index.ts`, `vite.moteur.config.ts`…). Le moteur est dans
  le `main` de MathALÉA depuis la MR !9394 (plus de correctif) ; nos
  `fichiers/` y sont en avance (`chemin`, `titreHtml`, `appMathalea`) et
  `main` a ses ajouts (`sup5`, `interactif: false`) : en changeant
  `COMMIT`, fusionner à trois voies `src/moteur/index.ts` (base : version de
  307c21e7a). `pnpm moteur` (`scripts/moteur.sh`) clone
  MathALÉA à ce commit dans `~/.cache/mathalea-mobile/mathalea` (ou
  `MATHALEA_CACHE`), y copie `fichiers/`, construit
  (6 Go de RAM, environ 2 min) et copie `dist-moteur` dans `static/moteur`.
  Le clone est remis à l'état exact du commit à chaque fois : n'y rien éditer.
  Éditer le moteur = éditer `moteur/fichiers/`. Version du moteur :
  `date+commit.empreinte` (empreinte de `moteur/`, via `MOTEUR_VERSION`).
  L'empreinte dépend de la locale (`sort -z` de `moteur.sh`) : 9dac720 en
  local (en_US.UTF-8), 35c2a45 en CI pour les mêmes fichiers (0.4.12). Pour
  comparer un moteur de CI au moteur testé : contenus des fichiers, noms
  sans le hachage Vite. Correctif prévu : `LC_ALL=C` dans `moteur.sh`.
- **Toujours commiter le moteur avec une nouvelle version** (Nathan,
  2026-10-30) : `releases/<v>/MathALEA-<x>-moteur.tar.gz` (LFS,
  `tar -czf … -C static moteur`), pour pouvoir le reprendre plus tard sans la
  forge (une session cloud n'y a pas accès). Version publiée sans archive :
  `python3 -I scripts/moteur-depuis-app.py <binaire du .deb> <sortie>`
  (moteur embarqué dans le binaire, en brotli ; contrôle par `manifest.json`).
- Sur la machine de Nathan, le cache est un worktree du dépôt
  `~/Documents/projets/mathalea` ; le worktree `~/Documents/projets/mathalea-moteur`
  (branche `moteur-embarquable`, non commité) a servi au développement et
  contient la même chose : la source de vérité est désormais `moteur/`.
- API : `initialiser`, `preparerExercice(params, numero)` (champs
  `champTexteEx<numero>Q<i>` : deux exercices affichés ensemble ont des
  numéros différents ; l'aperçu de l'éditeur prend 900+), `afficher`,
  `ajusterFigures`, `ecrireReponses`, `verifier`, `monterClavier`,
  `listerExercices(pays)` (référentiel FR ou CH, `interactif` ; chapitres
  nommés par `levelsThemesList.json` / `levelsThemesListCH.json`, sinon on
  voit des codes comme « 4C2 »), `decrireExercice(uuid)` (nbQuestions par
  défaut, `nbQuestionsModifiable`, paramètres `sup`…`sup4` lus dans
  `besoinFormulaire{n}Numerique|Texte|CaseACocher` : nombre, liste,
  case, texte ; options « n : libellé » de l'info-bulle), `definirLangue`
  (`fr-CH` : `\cdot` au lieu de `\times`).
- Réponses de la classe à une session partagée (Nathan, 2026-10-18 : « tout le
  monde répond à une session partagée, l'enseignant récupère et met tout dans
  une IA pour un retour rapide et anonyme des erreurs », « disponible sur
  toutes les plateformes ») : QR code de l'élève (`MesReponses`, `releve.ts`,
  sans nom), relevé par l'enseignant (onglet En classe : `Releve` liste, `SessionClasse` page d'une session, `LectureReponses`, `Scanner`, `qr.ts`), recalcul
  hors écran (`ReponsesClasse` : on ne croit jamais un score reçu ; énoncés
  comparés par empreinte), résumé, vues Questions et Élèves. Prénom au choix
  de l'enseignant. **Aucune IA dans l'app** (Nathan, 2026-10-27, pour l'App
  Store) : « Copier pour une IA », « Coller la réponse », analyse dans l'app
  (Claude, Mistral, OpenAI, IA locale) et leurs réglages sont gardés sur la
  branche locale `analyse-ia`, à ne pas remettre dans main sans sa demande.
  Toute session lancée par l'enseignant (`ReglageSession` puis « Lancer la
  session ») est gardée (Nathan : « si on quitte l'écran, on ne peut plus
  scanner », relever une heure après le cours ; croix pour effacer les
  sessions de test). La page de session ne se rafraîchit qu'à la fermeture de
  la caméra (sinon le scanner se refermerait au premier QR code).
  QR code de session à projeter (`invitation.ts`, `QrSession`) : l'élève le
  scanne depuis l'icône en haut de l'accueil et arrive dans la session, même
  sans le parcours (copie portée par le QR) ; app plus ancienne prévenue.
  QR code de classe (Nathan, 2026-10-28 : « juste le fait de scanner, ça
  rajoute toutes les informations ») : `MACLA1.` + lien du dossier et nom de
  la classe (`encoderClasse`, `decoderClasse`), icône `bx-qr` à côté du nom
  dans l'onglet Classes et « QR code pour les élèves » dans ses actions,
  seulement avec un lien de dossier ; QR code du dossier entier (`c` vide,
  l'élève choisit sa classe) dans la fiche « Dossier partagé » ; plein écran
  par `QrSession classe`.
  L'élève le lit avec le même scanner que la session (`rejoindreClasse`) :
  dossier ajouté ou mis à jour, classe choisie ; une classe absente du
  fichier du drive est signalée et rien n'est ajouté.
  Tests : `node e2e/session-qr.mjs`, `node e2e/classe-qr.mjs` (fausse
  caméra et drive simulé, aides de `e2e/camera-qr.mjs`).
  Politique de confidentialité : `static/confidentialite.html` fait foi,
  `docs/confidentialite.md` en est la copie (brouillon retiré le
  2026-11-05, déjà publié). Ne jamais modifier
  `static/confidentialite.html` (publiée à chaque push par `pages`) pendant
  un examen Google Play (Nathan, 2026-10-19) : attendre son feu vert.
  Depuis le 20 novembre 2026 (Nathan : « je peux te dire, lance la release,
  fais tous les checks, et ensuite tu envoies l'AAB à Google, depuis
  GitHub ») : une release demandée par Nathan finit par l'envoi du `.aab` à
  la Play Console, par `publication.yml` (production par défaut) ou
  `google-play.yml` depuis l'ordinateur. Jamais sans sa demande.
  `google-play.yml` reste **désactivé** sur GitHub : l'activer seulement
  le temps d'un envoi demandé par Nathan (`gh workflow enable`, `gh workflow
  run … -f piste=internal`, puis `disable` aussitôt ; un run lancé continue).
  Sans `piste`, l'envoi part en production.
  Réglage dans le code de session (`modeQr` : empreinte du code entier, pas
  une lettre, pour qu'un élève ne puisse pas choisir son mode) : aucun, après,
  avant la correction (correction à la fin et QR code avant les résultats),
  chacun avec ou sans prénom. Vocabulaire : « Correcte / Incorrecte ».
  Guide : `docs/guide/sessions.md`, captures par `GUIDE=docs/guide/images`.
  Toute nouvelle clé de stockage doit avoir son validateur dans
  `sauvegarde.ts` (sinon les sauvegardes ne se restaurent plus). Pièges : le
  « ⊕ » des énoncés est le bouton « Ajouter une ligne » des réponses en
  plusieurs étapes (`.pmla-add`) ; jsQR ne lit qu'un code par image (masquer
  et relire) ; jamais `BarcodeDetector` : dans le WebView d'Android il appelle
  les services Google Play et tue l'app (`FATAL EXCEPTION:
  Chrome_InProcGpuThread`, `GooglePlayServicesMissingManifestValueException`,
  vu dans l'émulateur Android 16) ; KaTeX écrit « − » (U+2212) pour un moins. Tests :
  `node e2e/session-qr.mjs` (Chromium, fausse caméra qui filme les QR
  codes) et `NAVIGATEUR=webkit` (WebKit de Playwright : bibliothèques flite
  manquantes remplacées par des bibliothèques vides dans
  `~/.cache/ms-playwright/webkit-*/minibrowser-wpe/lib`, avec
  `PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`). Émulateur Android :
  `-camera-back videofile:<mp4>` fait filmer une vidéo des QR codes.
- Navigateur d'exercices = menu « Exercices aléatoires » du site, à
  l'identique (Nathan, 2026-10-18 : « le même affichage que sur le site ») :
  `listerExercices` renvoie les exercices dans l'ordre du menu et leur
  `chemin` (nœuds avec libellé du site « 2N : Calcul numérique », niveaux
  « Seconde », `sousTheme`). Le FR a jusqu'à 4 niveaux de nœuds (2e › 2N ›
  2N1 › 2N1A) : l'ancien découpage niveau › chapitre en faisait des listes de
  100+ exercices. L'app descend nœud par nœud ; un sous-thème (6N1A, 9NO1A,
  2N10) est un intertitre déplié, comme sur le site. Tri et libellés recopiés
  de `ReferentielNode.svelte` (`prepareSubset`, `themeCodeisSubthemeCode`) et
  `SideMenu.svelte` (`orderFollowingSchoolLevel`) : à resynchroniser s'ils
  changent. `titreHtml` (KaTeX) pour titres, tuiles et en-tête. Vérifier :
  `node e2e/referentiel-site.mjs FR|CH` (site sur 5199 :
  `npx vite --port 5199` dans `mathalea`, sans `makeJson`), qui déplie tout
  le menu du site et le compare au moteur.
- `decrireExercice` est optionnelle côté app (`moteur.decrireExercice?.()`) :
  un moteur ancien n'a pas les réglages.
- Valeur par défaut d'un paramètre : non stockée dans l'étape (l'exercice suit
  les évolutions du site).
- Suisse : niveaux du site depuis le référentiel du 5 novembre 2026 (9R3 …
  11CT, Préqualifiant, 1re à 4e Collège, Primaire) ; 9e, 10e, 11e encore lus
  (`degreSuisse`, `ANCIENS_DEGRES` dans `explorer.ts`). Le niveau
  d'un parcours d'un autre pays reste affiché dans l'éditeur.

Mises à jour du moteur téléchargées (`src-tauri/src/moteur.rs`) : notre
moteur, publié sur la forge dans `releases/moteur/` par
`bash scripts/publier-moteur.sh <commit>` (Nathan, 2026-11-12 : il choisit le
commit de MathALÉA), signé par la clé
`~/.local/share/mathalea-mobile/moteur-forge-ed25519.pem`. Actives sur Android
(forge et Google Play) et ordinateurs, jamais sur iOS tant qu'Apple n'a pas
répondu ni avec `MATHALEA_MOTEUR_FIGE=1`. Jamais le moteur de mathalea.fr.
Au lancement (Nathan, 2026-11-18 : les élèves ne doivent pas avoir à
rouvrir l'app ; 2026-12-07 : « même le téléchargement, on a de toute manière
le bandeau sur l'accueil »), `choisirMoteur` lance la recherche et le
téléchargement de la nouvelle version sans jamais l'attendre : l'app s'ouvre
avec le moteur qu'elle a, et le nouveau sert quand l'élève touche « Mettre à
jour » sur l'accueil ou au prochain lancement. Jamais de rechargement au
retour dans l'app (2026-12-07 : « si ouverte, elle n'a pas besoin de tout
recharger »).

Lancement rapide (2026-12-07 : « s'il s'affiche l'accueil mais on ne peut pas
toucher c'est pire », « moins de 3 s pour le premier exo ») : l'accueil
n'attend que la feuille de style du moteur et les données de l'élève (copie
du référentiel en stockage) ; ensuite le moteur est préchargé
(`modulepreload`) puis exécuté morceau par morceau en arrière-plan
(`executerMoteurEnFond`, manifeste `etapes`, `respirer` entre deux : une image
et 0,5 s de calme après chaque geste), puis `prechauffer`. Le moteur est
construit pour s'y prêter : un morceau par paquet et par fichier JSON
(`morceau()`), `new ComputeEngine()` des modules communs de MathALÉA créés au
premier usage (`aLaDemande.ts`). Ne jamais réintroduire une exécution du
moteur d'un seul tenant pendant que l'accueil est affiché, ni un
préchargement avant que l'accueil soit dessiné (+0,2 s). Mesurer avant et
après tout changement du lancement : processeur ralenti 4 fois (CDP
`Emulation.setCPUThrottlingRate`), profil de navigateur neuf (le cache de
code de V8 fausse tout), élève qui a déjà ses parcours, tâches longues
(`PerformanceObserver` `longtask`) et `largest-contentful-paint`. Pas de plafond de
durée au téléchargement : 20 s de connexion puis 20 s sans octet reçu (`client()`
de `moteur.rs`), un téléchargement qui avance va jusqu'au bout ; en cas
d'échec, l'app s'ouvre avec le moteur qu'elle a. `SESSION` (moteur de la page) est choisi par
`moteur_telecharge` **à chaque chargement de la page**, jamais par `mettre_a_jour_moteur`.
Jusqu'au 3 décembre 2026 il l'était une fois par processus (`OnceLock`) : un téléphone
garde l'app en mémoire des jours, le moteur téléchargé ne servait donc jamais, même
après le rechargement au retour (Nathan : « le moteur ne se met pas à jour sur
l'app »). Depuis, l'accueil propose « Mettre à jour » dès qu'un moteur plus récent
est publié (`moteur_disponible` ne lit que l'annonce signée) : téléchargement en
tâche de fond, rechargement au toucher (seulement depuis l'accueil, jamais en
séance), « Réessayer » en cas d'échec. Un moteur téléchargé qui ne se charge pas
(`moteur_inutilisable`, clé `moteur-inutilisable`) n'est plus proposé. Une
recherche ou installation à la fois (`VERROU`). Suite `e2e/mise-a-jour-moteur.mjs`
(dans `verifier-release.sh`, après `pnpm tauri build --debug --no-bundle`) : la vraie
app de bureau sous Xvfb, moteur publié par un serveur local (8811 : lent, normal ou
en panne) et signé par une clé jetable, acceptée par `MATHALEA_MOTEUR_CLE` dans une
app de développement seulement (`cle_de_verification`, `debug_assertions`) ; toucher
réel par xdotool, page lue par l'inspecteur WebKit (`WEBKIT_INSPECTOR_HTTP_SERVER`,
9223) ; la ligne d'annonce porte `data-moteur` (son état). Elle échoue si le moteur
téléchargé n'est pas utilisé sans relancer l'app (vérifié en remettant l'`OnceLock`).
Détails : `docs/developpement.md`, « Moteur publié sur la forge ».
- Catalogue de l'Explorer (Nathan, 2026-11-04 : « ne pas les avoir hardcoded
  dans l'app », « un dossier FR et un dossier CH ») : **pas dans l'app**. Un
  dossier kDrive partagé de Nathan (`DOSSIER_EXPLORER` dans `partage.ts`,
  `…/share/120240/9635c7c9-…`) avec les sous-dossiers `FR` et `CH`, lus par
  `lireExplorer` (`lireFichierDistant(lien, req, sousDossier)`, kDrive
  seulement) comme les dossiers des enseignants (un dossier vide n'est
  pas une erreur, `DossierVide`). `explorer/*.json` reste la source : modifier,
  tester (`catalogue-moteur`, `parcours-az`), puis remplacer le fichier sur le
  drive. Copie gardée (clé `explorer`) ; un dossier injoignable garde sa
  copie (`fusionnerCatalogues`). Hors connexion, l'Explorer le dit
  (« Connecte-toi à internet pour télécharger les parcours » sans copie,
  « … recevoir les nouvelles versions » avec), bouton « Réessayer ».
  **Le dossier décide du pays** (fait le 2026-11-04 au soir ; avant, l'app
  lisait FR et CH et tirait le pays du niveau, si bien qu'un fichier déplacé
  dans FR restait dans l'Explorer suisse, vu par Nathan sur l'APK 5685170) :
  `sourcesExplorer(pays)` ne lit que le sous-dossier du pays, relu au
  changement de pays (`changerPays`) ; la copie est marquée `explorer-pays`
  et celle de l'autre pays n'est jamais montrée (hors connexion : invitation
  à se connecter). Le filtre par niveau d'`arborescence` reste. `pnpm test`
  vérifie que chaque `explorer/*.json` relève d'un seul pays ;
  `e2e/explorer-pays.mjs` (kDrive simulé, app construite sans
  `VITE_URL_EXPLORER`) joue Suisse, France, hors connexion. Le drive n'avait
  alors que 6 parcours sur 30 à la version du dépôt (`ch-1re-college.json`
  absent, `ch-4e-college.json` dans FR) : rien ne le met à jour tout seul.
  Essais : `VITE_URL_EXPLORER` remplace le dossier du pays (les deux pays)
  (`.env.development.local`, ignoré par Git ; `scripts/e2e-ci.sh` le fixe à
  `http://127.0.0.1:8702/explorer.json`, servi par les suites).
- Sans adresse servie : moteur livré, Explorer vide (« Aucun parcours proposé »).
- Hébergement possible partout où les trois fichiers sont publics sous une
  même adresse fixe (coopmaths.fr, GitLab Pages, `-/raw/` d'un projet public) ;
  redirections suivies (testé). Adresse et clé sont compilées dans l'app :
  les fixer avant une release, sinon les apps installées gardent l'ancienne.

## 4. Partage par dossiers de drive

- L'enseignant dépose des fichiers `.json` (format `classes-mathalea/1`,
  plusieurs classes ; l'ancien `classe-mathalea/1` reste lisible) dans un
  dossier partagé par lien public. Pas d'identifiants WebDAV. Le lien ne
  change jamais ; on remplace ou ajoute des fichiers.
- Tous les `.json` **à la racine** du dossier sont lus (banque
  `parcours-mathalea.json`, parcours seuls…). **Pas de sous-dossiers**
  (décision de Nathan). Les `.json` qui ne sont pas des parcours sont ignorés
  quand il y a plusieurs fichiers. `fusionner()` : classes de même nom
  réunies, un parcours (même id) gardé à sa version la plus haute, quel que
  soit l'ordre des fichiers.
- Un lien = un dossier, qui peut contenir plusieurs classes ; une seule classe
  = prise d'office, sinon l'élève choisit. Élève et enseignant peuvent suivre
  plusieurs dossiers (collègues).
- Lecteurs (`partage.ts`) :
  - kDrive : API de la page de partage (non documentée, reprise de sonoTour) :
    `/2/app/<drive>/share/<uuid>/init` → `data.file_id`, puis
    `/files/<id>/files?per_page=200&page=n`, `/files/<id>/download`.
  - Dropbox : `dl=1` ; un dossier arrive en zip **avec les fichiers à la
    racine** (entrée `/` puis `x.json`, sans dossier parent : vérifié sur le
    vrai zip) ; un fichier arrive tel quel.
  - Google Drive : lien de fichier (`uc?export=download`) ; lien de dossier
    seulement avec `VITE_CLE_API_GOOGLE` (non fournie).
  - Nextcloud (dont le Nuage d'apps.education.fr) : lien `…/s/<jeton>` →
    `…/s/<jeton>/download`, zip du dossier sous un dossier de tête à son nom
    (vérifié sur Nextcloud 30 : `docker run -p 127.0.0.1:8090:80 -e
    SQLITE_DATABASE=nc -e NEXTCLOUD_ADMIN_USER=… nextcloud:30-apache`, dépôt
    par WebDAV, partage par l'API OCS `shareType=3`) ; un fichier partagé
    seul arrive tel quel.
  - Autre (serveur local de test) : lien d'un .json, sinon
    `<lien>/parcours-mathalea.json`.
- Publications horodatées (`nomHorodate` : `parcours-mathalea-<date>.json`,
  `parcours-<titre>-<date>.json`) : demandé par Nathan, un nouveau dépôt
  n'est jamais renommé « (1) ». Lecture sans nom imposé (« cela ne devrait
  pas être aussi fragile »). La banque porte `banque: true` : seule la plus
  récente du dossier compte, un parcours retiré ne revient pas ; les parcours
  seuls s'ajoutent (version la plus haute).
- kDrive redirige vers une page d'erreur toute requête avec un `Origin`
  étranger, Dropbox n'autorise pas CORS. D'où :
  - dans l'app : commande Rust `telecharger` (HTTPS, HTTP seulement local) ;
  - dans le navigateur en dev (`pnpm dev`, `vite preview`) : relais
    `/__telecharger?url=` du serveur Vite (`vite.config.js`) ;
  - une version web publiée n'aurait ni l'un ni l'autre.
- Dossiers de démonstration (« Classe test », 7 parcours) :
  kDrive `https://kdrive.infomaniak.com/app/share/120240/ba6c0e4d-4386-4789-80f5-8d824146b723`,
  Dropbox `https://www.dropbox.com/scl/fo/61ukfii2ul7wygvtn480a/AMdjmMSWDB0y5U5-HVi2oCU?rlkey=japzwkf6z8n5ocnc0ovxi4lrj&dl=0`.
  Dossier de test plus complet (banque, parcours seul en V2, autre classe,
  `notes.json` à ignorer) : `npx tsx scripts/dossier-test.mts <sortie>` ; le
  déposer à la racine du dossier partagé. Ce que l'app lit d'un vrai lien :
  `npx tsx scripts/verifier-dossier.mts <lien>`.
- Les parcours de test ne sont jamais intégrés à l'app (« la classe test
  n'est pas là par défaut ») : `tests/parcours-de-test.ts`, pour les tests.

## 5. Android

Environnement (machine de Nathan)
- `ANDROID_HOME=$HOME/.local/share/the-file-android/sdk`,
  `NDK_HOME=$ANDROID_HOME/ndk/30.0.16248370`, `PATH=$HOME/.cargo/bin:$PATH`
  (rustup et cibles Android installées). Java 21.
- Release : `pnpm tauri android build --apk --split-per-abi --target aarch64 --target armv7`
  (pas d'APK universelle ni debug : l'APK debug universelle pesait 880 Mo ;
  limite de Nathan : 100 Mo, « juste mon apk à moi »). APK : environ 32 Mo
  (arm64) et 28 Mo (armv7), dans
  `src-tauri/gen/android/app/build/outputs/apk/{arm64,arm}/release/`.
- Essai rapide : `scripts/apk-essai.sh` (arm64) ou `scripts/apk-essai.sh x86_64`
  (émulateur) : sans LTO, une architecture, cache `src-tauri/target-essai`.
- Installation refusée sur un Xiaomi (MIUI 12, Android 11) : « paquet
  invalide » dans un installateur tiers, rien dans celui de MIUI, alors que la
  même APK s'installe sur un Android 11 standard. Depuis : bibliothèques
  compressées (`jniLibs.useLegacyPackaging = true`, APK de 32 à 25 Mo) et
  signature v1 + v2 + v3. AGP ne pose pas la v1 avec `minSdk` 24 : l'ajouter
  avec `apksigner sign --v1-signing-enabled true …` (vérifier avec
  `apksigner verify -v --min-sdk-version 18`).
- WebView minimum : Chrome 111 (Tailwind 4 de MathALÉA : `@layer`, `:where`,
  `:has`, `@property`). En dessous, `app.html` affiche « Mise à jour
  nécessaire » avec un lien Play Store vers Android System WebView. Convertir
  le CSS pour Chrome 83 a été essayé (lightningcss + postcss-preset-env) :
  il reste des centaines de `:where`/`:has`, abandonné. Un démarrage raté
  affiche la raison sous le dé après 20 s (`__erreursLancement`). Essai :
  image `system-images;android-30;google_apis;x86_64` (WebView 83 figé, sans
  Play Store) ; la supprimer ensuite (3,3 Go).
- **Toujours essayer sur Android 11** (API 30) en plus d'Android 16 : APK
  x86_64 sur un AVD Android 11 ; avec le WebView 83 de l'image sans Play
  Store, seul l'écran « Mise à jour nécessaire » est testable : pour l'app
  elle-même, il faut une image Android 11 dont le WebView est 111 ou plus
  (image `google_apis_playstore` à jour, ou WebView mis à jour). Nettoyer
  l'AVD et l'image après (disque).
- Constaté le 14 octobre 2026 : sur ce PC (x86_64), impossible de faire
  tourner l'interface sur un émulateur Android 11. Les images API 30 ont un
  WebView 83 figé, et Google ne publie plus de WebView x86 que pour
  Android 12L et plus (vérifié sur les versions 15x) ; pas de WebView x86 dans
  les compilations Chromium. Sur émulateur Android 11 : seulement
  l'installation et l'écran « Mise à jour nécessaire ». Pour l'interface : APK
  d'essai arm64 (`scripts/apk-essai.sh`, rangée dans `releases/essai/`) sur un
  vrai téléphone Android 11, dont le WebView se met à jour par le Play Store.
- Signature v1 : `scripts/signer-apk.sh <apk>…` (aussi dans la CI).
- **Toute compilation terminée va dans `releases/`** (demande de Nathan) :
  release dans `releases/v<x>/`, essai dans `releases/essai/`
  (`MathALEA-<version>-<commit>-android-<abi>.apk`, ignoré par Git), fait
  par `scripts/apk-essai.sh` lui-même.
- **Toute APK pour Nathan va dans sa boîte de dépôt kDrive** (demande de
  Nathan, 16 novembre 2026), pas dans `~/kDrive/MathALEA-apk/` :
  https://kdrive.infomaniak.com/app/collaborate/120240/f81bd324-02f6-4920-a236-a51bea3b7318
  (lien de dépôt : on envoie, on ne lit pas ; même boîte que le projet
  `mynotes`). Envoi : `node scripts/deposer-apk.mjs <apk>…` (Playwright,
  formulaire rempli avec Nathan Scheinmann et `hello@naths.ch`, adresse
  choisie par Nathan pour ce formulaire). Succès : « Your file has been
  imported successfully! » ; le bouton Transfer disparaît dès le début de
  l'envoi, ne pas s'arrêter là (envoi coupé à 62 % la première fois).
- Signature : `src-tauri/gen/android/keystore.properties` (ignoré) ; clé de
  **test** `~/.local/share/mathalea-mobile/mathalea-test.jks`, aussi dans les
  secrets GitHub (`ANDROID_KEYSTORE`, `_PASSWORD`, `ANDROID_KEY_ALIAS`,
  `ANDROID_KEY_PASSWORD`). Nathan mettra la vraie clé lui-même dans les
  secrets (ne jamais la faire passer dans le chat). Changer de clé oblige à
  désinstaller une fois.
- `src-tauri/gen/android` est commité ; le plugin de partage y vit :
  `app/src/main/java/fr/coopmaths/mathalea/PartagePlugin.kt` (enregistré par
  `partage.rs` via `register_android_plugin`), fichier écrit dans
  `cacheDir/partage/`, FileProvider existant (`${applicationId}.fileprovider`,
  `xml/file_paths` : `cache-path`), `ACTION_SEND` `application/json`.
  Commande appelée côté JS : `partager_fichier` (`fichiers.ts`,
  `partageNatif` = Tauri + Android). Ailleurs : fenêtre « Enregistrer sous ».
  Sur Android, un panneau (`ChoixEnregistrement`) propose d'abord « Envoyer
  vers une app » ou « Enregistrer sur le téléphone » (`enregistrer_fichier`,
  `ACTION_CREATE_DOCUMENT`, rappel `@ActivityCallback`) : la feuille de
  partage ne propose pas toujours d'enregistrer (demande de Nathan, 0.3.3).
- Émulateur : AVD `mathalea` (Android 36, x86_64, sans Play) dans
  `~/.config/.android/avd` → exporter `ANDROID_AVD_HOME`. Lancement sans
  fenêtre : `emulator -avd mathalea -no-window -no-audio -no-snapshot -gpu swiftshader_indirect`,
  puis `adb wait-for-device`, `getprop sys.boot_completed`. Il faut une APK
  x86_64. Piloter avec `adb shell input tap/text/keyevent` et
  `adb exec-out screencap -p` (capture 1080x2400 affichée réduite : multiplier
  les coordonnées lues par 1,2). Pas d'app de drive dans l'image : la feuille
  de partage s'ouvre mais affiche « No apps can perform this action »
  (normal ; à vérifier sur un vrai téléphone). Arrêt : `adb emu kill`.
- Procédure d'installation pour les utilisateurs (sources inconnues, mode
  développeur, `adb install -r`) : README, « Installer l'APK ».

## 6. Builds, disque et vitesse

- Profil release : `opt-level "s"`, `lto`, `codegen-units 1`, `strip`,
  `panic abort` (taille). L'édition de liens LTO prend plusieurs minutes.
- Les dépendances Rust restent dans `src-tauri/target/<cible>/release` ; seul
  un changement de dépendances (ou de leurs features) les recompile.
- Disque presque plein (14 Go libres un jour). Gros postes reconstructibles :
  `src-tauri/target/debug` (≈ 9 Go), anciennes cibles `i686`/`x86_64` de
  `target`, `src-tauri/gen/android/app/build` (≈ 5 Go, à vider après avoir
  rangé les APK), AVD (≈ 2 Go). Garder `target/aarch64-linux-android` et
  `target/armv7-linux-androideabi` (cache des APK de release). Ne jamais
  supprimer pendant un build en cours.

## 7. CI et releases

- Forge (référence) : `origin` =
  `https://forge.apps.education.fr/coopmaths/mathalea-mobile.git`, push par
  `glab` (credential helper `!glab auth git-credential`, compte
  `nathan.scheinmann-ext`, Owner). Le SSH vers la forge ne marche pas depuis la
  session. Projet **public** depuis le 15 octobre 2026 (avant : privé). `main` protégée : force-push interdit (on l'a autorisé un temps
  avec `glab api PATCH protected_branches/main allow_force_push=true` pour
  réécrire l'historique initial, puis remis à `false`).
- Miroir GitHub (public, vérifié le 2026-10-29) `github` = `git@github.com:nathan-ed/mathalea-mobile.git` :
  construit les binaires (`.github/workflows/release.yml`). Lancer :
  `gh workflow run release.yml --repo nathan-ed/mathalea-mobile -f version=v0.1.1 -f cibles=tout|bureau|android`
  (ou un tag `v*`). Jobs : `moteur` (`scripts/moteur.sh`, cache du clone),
  `bureau` (ubuntu-22.04, windows, macos-latest ARM, macos-15-intel ; CLI
  de Tauri, plus de tauri-action depuis la 0.5.1 : aucun secret à une action
  tierce ; Mac signé Developer ID et notarisé ; `.sig` de mise à jour),
  `publier` (release GitHub brouillon), `android` (NDK 27.2.12479018).
- Mise à jour des apps de bureau (Nathan, 2026-11-05 : « une maj en arrière
  plan pour les app de bureau ») : `src-tauri/src/maj.rs`, téléchargée au
  démarrage, installée à la fermeture (jamais pendant une séance), lue dans
  `releases/latest.json` de la forge, écrit par `scripts/release.sh` : le push
  de `main` qui l'apporte publie la mise à jour. Clé minisign dans
  `~/.local/share/mathalea-mobile/maj-bureau/` et secrets
  `TAURI_SIGNING_PRIVATE_KEY*` : ne jamais la perdre ni la changer. Pas de
  mise à jour pour `.deb`/`.rpm`. Détails : `docs/developpement.md`.
  Cache Rust `Swatinem/rust-cache`. Suivi : `gh run watch <id> --exit-status`.
- `.gitlab-ci.yml` (forge) : `pnpm check` et `pnpm test` à chaque push, dans
  `node:22` avec corepack. pnpm est fixé par `packageManager` (`package.json`) :
  sans cela corepack prend la dernière version (pnpm 12), qui refuse un paquet
  publié depuis moins de 24 h (`ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`).
  Reproduire le job avant de pousser :
  `git archive $(git write-tree) | tar -x -C <dossier>` puis
  `docker run --rm -v <dossier>:/w -w /w node:22 bash -c "corepack enable && pnpm install --frozen-lockfile && pnpm check && pnpm test"`.
  Une copie propre n'a pas les types de Node : pas de `Buffer` ni de
  `req.url` typé dans `vite.config.js` (JSDoc `any`, `Uint8Array`).
- Sur l'ordinateur de Nathan, les installateurs v0.1 à v0.6 (11 Go par copie)
  sont exclus de toutes les copies (`git sparse-checkout`, motif
  `!/releases/v0.[0-6].*/`) et du stock LFS (`lfs.fetchexclude`) depuis le
  20 novembre 2026. Un nouveau worktree les récupère : lui appliquer le même
  `git sparse-checkout set --no-cone '/*' '!/releases/v0.[0-6].*/'`.
- Release : tout va dans `releases/<v>/` (Git LFS, activé sur la forge) sous
  des noms uniformes `MathALEA-<v>-<système>.<ext>` + `SHA256SUMS`, et dans la
  release de la forge (un lien par fichier, liens sur `-/raw/main/…` pour
  pouvoir compléter après coup) :
  `scripts/release.sh v0.1.1` (récupère la release GitHub et l'`.ipa` du
  dernier run `ios.yml` réussi sur le commit du tag, `APK_LOCALES=1` ajoute les APK construites ici, crée ou complète la release via `glab api`).
  Relançable. Ordre voulu par Nathan : **APK d'abord**, puis le reste ; ranger
  ce qui est prêt sans attendre le reste. Penser à monter la version dans
  `package.json`, `src-tauri/tauri.conf.json` et `src-tauri/Cargo.toml`.
- Déroulé d'une release (0.1.3, fait de bout en bout) : tests complets
  (check, test, cargo test, job CI rejoué dans Docker, `complet.mjs`,
  `regressions.mjs`), version montée et `docs/developpement.md` à jour,
  commit, puis `bash scripts/publier.sh v<x>` (vérification complète, tag,
  push sur `origin` et `github`) (le tag sur
  GitHub lance `release.yml` avec `cibles=tout`, environ 20 min ; suivre avec
  `gh run watch`). Puis `scripts/release.sh v<x>` ; il ne commite rien :
  `git add releases` (README et `releases/v<x>/`), commit, push sur les deux
  dépôts (300 Mo de LFS). Contrôle : somme SHA-256 d'une APK lue par
  `glab api "projects/coopmaths%2Fmathalea-mobile/repository/files/releases%2Fv<x>%2F<fichier>/raw?ref=main&lfs=true"`.
- Publication sans l'ordinateur de Nathan (2026-11-20, demandée pour les
  sessions cloud) : `publication/demande.json` poussé sur la branche de la
  session, `{"publier": "moteur", "commit": "main"}` (dernier commit de main
  de MathALÉA, lu par la CI : la session n'a pas besoin de la forge ; ou un
  commit complet ; sans `commit`, `moteur/COMMIT` de la branche) ou
  `{"publier": "vX.Y.Z"}` (`"testflight": true` en option) ou, pour passer
  une version déjà publiée d'une piste Google Play à une autre (Nathan,
  30 novembre 2026 : « on release 0.8.3 dans Google »),
  `{"promouvoir": "vX.Y.Z", "de": "internal", "vers": "production"}` (même
  bundle, ni vérification ni construction, `scripts/promouvoir-google-play.mjs`
  après l'approbation, release cherchée par son nom « X.Y.Z ») ; mode d'emploi
  `publication/LISEZMOI.md`. `demande.yml` (sans secret) relaie à
  `publication.yml` par `workflow_run` : ce dernier tourne toujours dans sa
  version de main. Vérification complète en CI, puis approbation de Nathan
  (environnement `publication` : `MOTEUR_CLE`, `FORGE_TOKEN`, main seulement,
  `can_admins_bypass` faux). Ne jamais chercher à contourner l'approbation ni
  à lire ces secrets. Scripts partagés avec la voie locale :
  `scripts/controler-version.sh`, `scripts/signer-moteur.sh`. Le jeton GitHub
  ne pousse pas un commit qui touche `.github/workflows` : miroir à mettre à
  jour depuis un ordinateur dans ce cas. Un artefact par nom dans un run :
  `ios.yml` nomme le sien `moteur-ios`.
- Reposer la même demande après un échec (8 décembre 2026) : `demande.yml`
  ne part que si `publication/demande.json` change dans la poussée. Deux
  poussées séparées : retrait du fichier (son run « demande » échoue, voulu,
  et la publication qu'il déclenche est sautée ; le dire à Nathan, GitHub lui
  signale l'échec), puis remise du même contenu. Attendre la fin du run sauté
  avant la remise : un run en attente annule le précédent (concurrence
  `publication`, promotion 0.8.7 perdue ainsi le 8 décembre). Après une
  publication, `main` reçoit un commit : la demande suivante part d'une
  branche à jour de `main` (« Prolonge main de la forge »).
- Artefacts de la CI depuis une session cloud : servis par
  `productionresultssa<N>.blob.core.windows.net`, `N` change d'un run à
  l'autre (1, 4, 6, 7, 11 vus) et le réseau n'accepte pas de joker. D'où le
  détail des échecs écrit dans la sortie de `verifier-release.sh`.
- **Jamais `git push --tags`** : des tags locaux anciens (`v0.1.0`, `v0.1.1`,
  `moteur`) partent avec. Un tag `v*` absent de GitHub relance une release
  (à annuler : `gh run cancel <id>`) ; le tag `moteur` sur la forge lance un
  pipeline en échec. Supprimer un tag distant (`git push origin :refs/tags/x`)
  est bloqué en mode auto : le demander à Nathan (`! …`).
- Lien vers la dernière release :
  `https://forge.apps.education.fr/coopmaths/mathalea-mobile/-/releases/permalink/latest`.

- Boutiques (Google Play, App Store) : moteur téléchargé depuis la 0.7.1
  (Google Play, accord du support pour du JavaScript dans une WebView) et la
  0.7.2 (iOS, mécanisme expliqué dans les notes, acceptée par Apple ; ensuite
  note courte sur le modèle de `docs/app-store/notes-verification-0.7.3.txt`,
  sans reparler du téléchargement du moteur ni de la 0.7.2 ; en cas de refus futur pour la règle 4.7, isoler le
  moteur dans une iframe). `MATHALEA_MOTEUR_FIGE=1`
  le fige encore si besoin. Nathan accepte des versions hebdomadaires automatiques :
  `google-play.yml` (lundi, si nouveau moteur publié, dernier tag `v*`,
  `versionCode` daté). `.aab` aussi construit par `release.yml` (artefact).
  Voir `docs/developpement.md`, « Google Play et App Store ».
- Clés Android en CI : `scripts/cle-android.sh` écrit `keystore.properties`
  depuis l'environnement (jamais `${{ secrets.X }}` dans un `run:`, qui casse
  un mot de passe avec `$`, `\`, `"`). Clé d'importation Play de Nathan
  (`CN=CoopMaths`, secrets `ANDROID_UPLOAD_*`) posée le 15 octobre 2026 ;
  vérifier un `.aab` : `keytool -printcert -jarfile`.
- Fiche des boutiques : `docs/fiche-boutiques.md` (textes, réponses de la
  Play Console), captures `node e2e/fiche-play.mjs <dossier>` (1080 × 1920).
  Politique de confidentialité : `static/confidentialite.html`, aussi dans
  les Réglages (À propos), publique sur les Pages de la forge
  (https://coopmaths.forge.apps.education.fr/mathalea-mobile/confidentialite.html,
  `pages_access_level=public`, job `pages`).
- Guide en ligne (Pages de la forge) : https://coopmaths.forge.apps.education.fr/mathalea-mobile/,
  sources `docs/guide/*.md` (Markdown simple, liens `.md` changés en `.html`)
  construites par `scripts/guide.mjs` (job `pages`). Captures avec repère du
  prochain toucher : `node e2e/guide.mjs` (pnpm dev) et
  `node e2e/guide-site.mjs` (MathALÉA local, `npx vite --port 5180` dans le
  worktree), puis `FICHIER=<publié> SEULEMENT=importer node e2e/guide.mjs`.
  Ton voulu par Nathan : simple, « pas une syntaxe de livre ».
- Google Play : bundle par `google-play.yml` (signé `CN=CoopMaths`, vérifier
  `keytool -printcert -jarfile`). Pages de 16 Ko : `-Wl,-z,max-page-size=16384`
  dans `src-tauri/build.rs` (Tauri impose RUSTFLAGS) ; contrôle `readelf -lW`
  sur le `.so`, segments `LOAD` à `0x4000`. `versionCode` daté à l'heure
  (`AAMMJJHH`, UTC) : deux envois dans la même heure sont refusés. Pistes :
  `internal` (test interne), `alpha` (test fermé « Test 1 », adresses Gmail
  des bêta-testeurs inscrits auprès de Nathan) ; **sans `piste`, envoi en
  production**. Un code déjà importé : « Ajouter à partir de la bibliothèque ».
  Bord à bord Android 15 (ticket forge #5, décembre 2026) : même la
  dernière version d'androidx (`activity` 1.13.0) appelle
  `setStatusBarColor` et `setNavigationBarColor` dans `enableEdgeToEdge()`,
  que la Play Console signale. `MainActivity.bordABord()` le remplace :
  rien à partir d'Android 15 (imposé), avant `setDecorFitsSystemWindows`,
  encoche `ALWAYS` (Android 11+), couleurs des barres par le thème
  (`values*/themes.xml`, `barre_navigation` dans `values*/colors.xml`).
  Contrôle : `dexdump -d classes.dex` de l'APK, aucun `Window;.setStatusBarColor`.
  Symboles natifs (ticket #6) : `ndk { debugSymbolLevel = "SYMBOL_TABLE" }`
  (release), `ndkPath` et `ndkVersion` lus dans `NDK_HOME` (sinon CXX1100,
  NDK ignoré), `CARGO_PROFILE_RELEASE_STRIP=none` posé par `BuildTask.kt`
  (Cargo garde les symboles, Gradle dépouille), et `keepDebugSymbols`
  limité aux variantes debug (`androidComponents`) : le gabarit de Tauri le
  mettait dans le bloc `debug`, où il s'appliquait en fait à toute
  l'app ; Gradle ne dépouillait rien en release et disait « native debug
  metadata has already been stripped » (taille identique avant et après
  son dépouillement). Contrôle : l'AAB contient
  `BUNDLE-METADATA/com.android.tools.build.debugsymbols/`, le `.so` de l'APK
  n'a plus de `.symtab` (`readelf -S`). Taille
  de l'APK (+15 Mo en 0.4.12, Typst embarqué) : acceptée par Nathan, pas de
  ticket. Le `.aab`
  (70 Mo) ne va pas sur la forge. Historique des envois : `docs/historique.md`.
- `.ipa` non signée pour iPhone (`ios.yml`, `ipa=true`,
  `scripts/ios-sans-signature.sh`) jointe aux releases de la forge : lancer
  `gh workflow run ios.yml --ref v<x> -f ipa=true` (ou sur main au même
  commit) **avant** `scripts/release.sh`, qui la range avec le reste ;
  installation par Sideloadly (7 jours) décrite dans le guide. Non essayée
  sur un vrai iPhone. TestFlight attend le compte Apple Developer.
- Pièges vus à la 0.5.0 (2026-11-05) :
  - `tauri ios init --ci` (ios.yml) laisse les icônes de Tauri : ios.yml
    copie `src-tauri/icons/ios/*.png` dans `AppIcon.appiconset` ; ces icônes
    sont en RGB sans alpha (l'App Store refuse l'alpha en 1024 px). Les .ipa
    d'avant la 0.5.0 avaient l'icône de Tauri.
  - `scripts/e2e-ci.sh` construit avec la même `VITE_URL_EXPLORER` que
    `verifier-release.sh` : sans elle, l'app lit le vrai kDrive de
    l'Explorer (joignable en CI) et écrase le catalogue des suites.
  - Correctif de CI après le tag : relancer `release.yml` par
    `workflow_dispatch` sur main (`-f version=v<x>`), le tag ne bouge pas
    (code de l'app identique) ; `.ipa` d'un run sur main :
    `IPA_RUN=<id> scripts/release.sh v<x>`.
  - `emulateurs.yml` (iPhone, Android 11 et 15) : à lancer sur la branche de
    release avant `publier.sh` ; un contrôle géométrique « au-dessus du
    clavier » ne vaut plus (clavier derrière la barre) : vérifier qu'un
    bouton est touchable (`elementFromPoint`).
- Clavier d'Android et double toucher : vérifier sur l'émulateur avec
  `adb shell settings put secure show_ime_with_hard_keyboard 1` et le
  débogage du WebView (`adb forward tcp:9222
  localabstract:webview_devtools_remote_<pid>`, CDP en WebSocket ;
  Playwright `connectOverCDP` ne marche pas sur un WebView).
- iOS sans Mac : `ios.yml` (macOS de GitHub, à la main ; dépôt public,
  minutes gratuites : on peut le lancer à chaque release).
  Plugin Swift `src-tauri/ios/` lié par `build.rs` (cfg macOS + cible ios),
  `partageNatif` vrai sur iPhone et iPad (qui se dit Macintosh tactile).
  `barre_etat` reçoit `telephone` : iOS rend alors l'apparence au téléphone
  (sinon `prefers-color-scheme` resterait figé). `moteur-publie.mjs` : le
  tar de macOS ne connaît pas `--warning`. Rien de lourd en local : la
  mémoire de la machine de Nathan est limitée (arrêter démons Gradle et
  serveurs de dev après usage).

## 8. Tests

- Suites ajoutées le 2026-11-05 (dans verifier-release.sh) : `fiches`
  (onglet Fiches), `explorer-pays` (kDrive simulé, app construite sans
  `VITE_URL_EXPLORER`), `exercice-inconnu` (parcours plus récent que le
  moteur, accueil sans classe tout caché), `mise-a-jour` (données des
  versions publiées, `e2e/donnees/<v>-<qui>.json`, créées par
  `e2e/donnees/creer.mjs` dans un worktree de la version ; moteur d'une
  version sans archive : `scripts/moteur-depuis-app.py` sur le `.deb`).
  Nouvelle version publiée : y ajouter ses données.
- Session cloud sans forge de Sésamath : le moteur courant ne se construit
  pas (`instrumenpoche`, `sesajstools`) ; prendre l'archive de la dernière
  release et rejouer chez Nathan ce qui dépend du moteur. Typst :
  `cargo install --locked typst-cli --version <celle de Cargo.toml>` ;
  `cargo test` demande `libgtk-3-dev` et `libwebkit2gtk-4.1-dev`.

- `pnpm check` (svelte-check, 0 erreur et 0 avertissement),
  `pnpm test` (vitest : partage, drives simulés, fusion, versions, sessions,
  bibliothèque, sauvegarde), `cd src-tauri && cargo test` (moteur : signature,
  archive altérée, autre API…) ; `cargo test -- --include-ignored` lit aussi
  les vrais dossiers kDrive et Dropbox ;
  `MOTEUR_PUBLICATION=<sortie> cargo test -- --ignored` vérifie une
  publication du script Node.
- Bout en bout `e2e/complet.mjs` (Playwright, Chromium système, trois
  appareils simulés à 390 px) : app construite servie sur 1420 (`vite build`
  puis `vite preview`, voir AGENTS.md, « Suites e2e ») ; dossier partagé
  local `spike-sync` (`../parcours-spikes/spike-sync`, 8701 WebDAV, 8702
  public, lien `http://127.0.0.1:8702/s/Xk42demo/test/`) ;
  `npx tsx e2e/preparer.mts <dossier>` (classes de test et catalogue
  Explorer) ; `.env.development.local` avec
  `VITE_URL_EXPLORER=http://127.0.0.1:8702/s/Xk42demo/explorer/` ;
  `DOSSIER=<dossier> CAPTURES=e2e/captures node e2e/complet.mjs` →
  « TOUT VERT ». Vider `<dossier>/classe-3a` avant. Regarder les captures.
- `node e2e/test-niveau-reel.mjs` (seulement l'app servie sur 1420, `THEME`, `NIVEAU`) :
  test parcouru au toucher sur téléphone et bureau, suivi, suppression,
  parcours de l'Explorer non ajouté, exercice masqué.
- `node e2e/regressions.mjs` (seulement l'app servie sur 1420) : brouillon d'une question
  quittée aussitôt, Entrée avec correction à la fin, suivi d'une ancienne
  version. Vraie frappe clavier : la sonde réessaie tant que le champ
  MathLive n'est pas prêt (sinon résultats aléatoires).
- Les deux scripts sortent avec le code 1 en cas d'échec. `spike-sync` se lance
  par `pnpm run server <dossier>` (`pnpm server` est une commande de pnpm).
- `node e2e/papier.mjs` (seulement l'app servie sur 1420, sans le serveur
  de dossier qui remplace l'Explorer) : exercice papier.
- `node e2e/retour.mjs` (seulement l'app servie sur 1420 et le dossier « test ») :
  bouton retour (`page.goBack()`) à chaque niveau.
- `node e2e/drives.mjs` : vrais kDrive et Dropbox dans le navigateur (relais).
- `node e2e/signalement.mjs` : « Signaler un problème » (mailto vers
  contact@coopmaths.fr avec le parcours), « Cacher ce parcours », contact
  dans les Réglages.
- Vérification complète : `bash scripts/verifier-release.sh` (environ
  30 min ; `SORTIE=<dossier>` pour les journaux et captures). Elle construit
  et sert l'app elle-même sur 1420 : arrêter son propre `vite preview`
  avant, ne rien modifier ni reconstruire pendant qu'elle tourne. Suites en
  parallèle (`formats`, `formats-fin`, `az-1` à `az-3`) : la charge révèle
  les gestes faits trop tôt. Une suite rouge se rejoue seule
  (`PARCOURS=<id> node e2e/parcours-az.mjs <fichier>`,
  `FORMATS=1 FORMAT=dnd node e2e/parcours-az.mjs e2e/formats-reponse.json`,
  `CORRECTION=parcours` pour la correction à la fin), plusieurs fois, puis
  les groupes `az` ensemble.
- Ordre et arrêt (Nathan, 8 décembre 2026 : « commence par le test qui échoue
  le plus souvent ») : `verifier-release.sh` construit l'app puis lance
  d'abord les suites longues en parallèle (`az-1` à `az-3`, `formats`,
  `formats-fin`), ensuite check, test, cargo, claviers et le reste. Au
  premier échec, tout s'arrête et la fin du journal de la suite (lignes ✘ et
  les trois suivantes) s'affiche dans la sortie : lisible dans le journal du
  job de la CI sans télécharger l'artefact. `TOUT=1` joue tout malgré les
  échecs. En CI : verdict des parcours vers 25 min, fin vers 55 min,
  comptés depuis le début de l'étape « Vérification complète », pas du run :
  l'étape « Dépendances » prend d'ordinaire quelques minutes mais a pris
  50 min le 8 décembre 2026 (runner lent). Lire les heures des étapes
  (`gh api …/actions/jobs/<id> --jq '.steps[]'`) avant d'annoncer un
  verdict ; le journal du job n'est lisible qu'à la fin.
- Rouge en CI, vert en local : la machine de la CI est plus lente, un geste
  de la suite arrive trop tôt ou tombe à côté. Récupérer le détail (journal du
  job, artefact `verification`), rejouer le parcours seul puis trois copies en
  parallèle (charge), tracer dans une copie jetable de la suite
  (`e2e/zz-*.mjs`, supprimée après) ce qui change à chaque geste. Rouge en
  local aussi, une fois sur deux ou trois : tirage, jamais « instable »
  (voir 9QCM-22 et 4mExpLog-8 dans les pièges).
- `relier-etiquettes` (3 décembre 2026) : `parcours-az.mjs` relie au doigt (étiquette de
  gauche puis de droite, chaque trait vérifié par `liensEleve`, refait au plus deux fois),
  jamais en écrivant la réponse. Deux exercices dans les formats : bd726 (texte) et 3mA2-22
  (courbes). Étiquettes à figures (`relier-etiquettes__etiquette--figure`, MathALÉA !10666) :
  colonnes côte à côte et figure entière dans son étiquette, sinon échec (« colonnes
  empilées »). Avant le moteur qui contient !10666, 3mA2-22 n'a pas de figures dans ses
  étiquettes et ce contrôle ne s'applique pas.
- Contrôle des claviers (`scripts/verifier-claviers.sh`, étape `claviers` de
  `verifier-release.sh`, 3 min) : `scripts/claviers/telecharger-explorer.mjs`
  lit le vrai kDrive de l'Explorer ; `scripts/claviers/claviers.test.ts` est
  copié dans le clone du moteur (`~/.cache/mathalea-mobile/mathalea`, au
  commit `moteur/COMMIT`, d'où `pnpm moteur` d'abord) et lancé par vitest, puis
  retiré. Pour chaque exercice et chaque champ MathLive (id
  `champTexteEx0Q<i>`), les atomes LaTeX de la réponse sont comparés aux
  insertions des touches en ligne (mode téléphone) des blocs `data-keyboard`,
  des `data-keys` et du clavier alphanumérique. Écartés : intervalles
  (`estDansIntervalle`), point décimal, fraction décimale finie, `2e4`
  (écriture scientifique), casse (`texteSansCasse`), parenthèses ; réponse
  qu'écrit un bouton de réponse prédéfinie de la question (« Pas
  factorisable », 1AL22-2) ; puissance d'entier tapée développée
  (2\times2\times5 pour 2^{2}\times5) si la comparaison de l'exercice
  (`compare`, sinon `fonctionComparaison`) l'accepte (9NO1B-3, 9NO1B-11).
  Depuis le 8 décembre 2026, aussi les multi-champs, listes « Ajouter » et
  cases des tableaux de signes et de variations ; `connus.json` vide (plus
  aucun faux positif : on corrige le contrôle ou l'exercice, jamais une
  entrée de plus sans raison). Hors contrôle : QCM, champs texte, et champs
  créés après un clic (justification de `MathaleaBranchingQcm` après Vrai/Faux : clavier vide
  dans 4L23 non vu, corrigé par MathALÉA !10204). Un défaut connu va dans
  `connus.json` avec sa raison ; l'en retirer quand le moteur monte à un
  commit qui le corrige (le script le signale).
- Écrire une suite e2e (leçons de la vérification du 1er novembre 2026 ;
  modèle `e2e/session-qr.mjs`, aides de `e2e/camera-qr.mjs`) :
  - en-tête : ce qui est vérifié, pourquoi (phrase de Nathan), comment
    lancer ; `ok(cond, message)` qui compte les échecs, `TOUT VERT` et code
    de sortie 1 ; `page.on('pageerror')` et « aucune erreur de page » ;
  - téléphone (390 × 844, `isMobile`, `hasTouch`, clair) et bureau
    (1280 × 800, sombre) ; captures nommées `<suite>-<n>-<écran>-<thème>.png`
    dans `CAPTURES`, regardées avant de rendre ;
  - toucher : `pagePrete` avant et après ; un bouton de la barre du bas
    seulement quand il est immobile (`pointStable`) : elle suit le clavier
    qui se ferme après « Vérifier », un toucher pendant ce mouvement tombait
    à côté (« Voir le bilan » d'`az-2`) ; puis vérifier l'effet (bilan
    atteint) et retoucher au plus deux fois ;
  - geste au doigt (`Input.dispatchTouchEvent`) : d'abord faire défiler pour
    voir la source et la cible entre les barres du haut et du bas ; une zone
    sous le bas de l'écran ne reçoit rien (glisser-déposer `dnd`, selon la
    longueur des étiquettes tirées). Vérifier chaque dépôt ;
  - drives simulés : `ctx.route('**/__telecharger?**')` répond comme l'API
    de kDrive (`/init` → `file_id`, `/files/<id>/files`, `/download`) ; un
    contenu par uuid de partage pour plusieurs dossiers ; catalogue de
    l'Explorer servi de même (adresse `URL_EXPLORER`) ;
  - état de départ : `localStorage` `copie:<clé>` (profil, par exemple) puis
    `page.reload()` ; jamais pour donner une réponse ou conclure ;
  - horloge : `page.clock.install()` puis `setSystemTime` (révisions,
    ouverture de paliers) ;
  - un texte change (bandeau, libellé) : chercher toutes les suites qui le
    touchent (`grep -n "Mettre à jour'" e2e/*.mjs`) avant de le changer ;
  - la suite entre dans `scripts/verifier-release.sh` (liste des suites sur
    l'app au catalogue de l'équipe, ou phase à part si elle sert son
    propre catalogue).
- Vrais appareils : `e2e/appareil-android.mjs` (APK d'essai x86_64 installée
  sur l'émulateur, `adb`) et `e2e/appareil-ios.mjs` (simulateur, CI
  `emulateurs.yml`). Les deux affirment, pas seulement des captures.
- Migration des données entre versions : **à faire en priorité** dès que
  l'app est de nouveau fonctionnelle (méthode et état dans
  `docs/developpement.md`, « À faire » ; amorce `e2e/donnees/creer.mjs`).
- Captures pour la doc (hors vérification) : `guide`,
  `fiche-play`, `apercu-parcours` ; vrais drives : `drives`.
- Pièges Playwright : sélecteurs ambigus (`Enregistrer et quitter`,
  `Ouvrir le dossier`, boutons « Retirer l'exercice 4C21 » vs l'exercice) →
  `.first()/.last()` ou nom plus précis ; attendre la description d'un
  exercice avant de régler le nombre de questions (sinon la valeur par défaut
  écrase la saisie).

## 8 bis. Revue du 13 novembre 2026 : réessayer, bilan, barrettes, action proposée

Décisions de Nathan (« tout cela est super »), détail dans `docs/developpement.md` :
- Réessayer avec d'autres valeurs : « par défaut on a l'option réessayer », réglage du
  parcours (`reessayer`, absent = proposé, `false` = jamais), « valable seulement si la
  validation est faite par question et pas à la fin du parcours ». L'option se règle sur
  le site (vue Parcours, MR !10194 de MathALÉA). Hors score, rien n'est enregistré.
- Bilan d'une ceinture : l'état d'abord, le score en petit ; pause de l'enseignant
  seulement si le palier est réussi ; première erreur dépliée.
- Barrettes (judo) : la récompense visible est la consolidation en révision, jamais
  retirée. Pas de points, séries de jours ni classements.
- Accueil : un seul bouton plein, l'action proposée (reprendre, réviser, ceinture suivante).

Leçons de travail :
- Avant de pousser, toujours `git fetch` de `origin/main` : le `main` local du dépôt
  principal peut avoir 30 commits de retard (release faite depuis un autre worktree).
  Remettre la branche dessus (`git rebase origin/main`), puis revérifier.
- Moteur après un changement de `moteur/COMMIT` : avant `pnpm moteur`, chercher un
  worktree qui a déjà le bon (`grep -o '"version":"[^"]*"' ../mathalea-mobile*/static/moteur/manifest.json`)
  et copier son `static/moteur` ; `bash scripts/moteur-a-jour.sh` confirme.
- Port 1420 pris par une autre session : jouer une suite seule sur un autre port avec
  l'app construite (`npx vite preview --port 1431 --strictPort`, `BASE=http://localhost:1431/`),
  et la vérification complète en réseau isolé
  (`unshare -rn bash -c 'ip link set lo up; SORTIE=… bash scripts/verifier-release.sh'`).
  Les suites sans `process.env.BASE` (terminer-passees, reprise-ecran, barre-clavier,
  az-groupe) ne se jouent que sur 1420.
- `vite preview` s'arrête quand on reconstruit : le relancer après chaque `vite build`.
- Suites qui passent par l'Explorer (test-niveau-reel) : construire avec
  `VITE_URL_EXPLORER="https://coopmaths.fr/alea/parcours/"` comme `verifier-release.sh`,
  sinon l'app lit le vrai kDrive et le parcours déposé par la suite disparaît.
- L'app rouvre l'écran quitté après `goto` ou `reload` : dans une suite, un contexte
  neuf par parcours, ou revenir à l'accueil par les boutons avant de recharger.
- Une séance quittée rouvre sur la question où l'on était, même déjà vérifiée ; la
  tuile et l'action proposée annoncent la suivante (« question 2 sur 2 »).
- Titre d'un parcours de test : jamais un mot que la suite cherche ensuite dans la page
  (« Barrettes des relatifs » faisait échouer « pas de barrette au bilan »).
- Réponse attendue d'un nouvel essai (graine inconnue de la suite) : la calculer d'après
  l'énoncé affiché (`annotation` de KaTeX, exercice cbc26), pas par le moteur.
- Deux exercices du même uuid affichés ensemble : numéros d'exercice différents
  (`preparerExercice(params, numero)`), sinon mêmes identifiants de champs. Le nouvel
  essai prend 500 + rang ; l'aperçu prenait 900+.
- CSS : `padding` et `gap` en pourcentage se calculent sur la largeur du parent, pas de
  l'élément (barrettes parties à gauche de la ceinture) : px dans un petit composant.
  Une mise en page qui doit tenir (flex, alignement) va dans le `<style>` du composant
  plutôt que dans des classes Tailwind dont on n'a pas vérifié la présence.
- Texte suivi d'un `{#if}` dans Svelte : l'espace après « · » saute. Composer la phrase
  dans le script (`$derived`).
- Un changement de texte du bilan : chercher les suites qui le lisent
  (`grep -n "Bilan :" e2e/*.mjs`), `parcours-az.mjs` y lit le pourcentage (`\d+ %`).
- Échec vert seul et rouge sous charge (az-3, point sur une figure apigeom d'EVACOM,
  13 novembre 2026) : cause non trouvée, à chercher dans la suite.

## 8 ter. Revue du 17 novembre 2026 : bilan, pastilles, corrections

Décisions de Nathan (détail dans `docs/developpement.md`) :
- Bilan d'une ceinture manquée : « Ceinture blanche : il faut 7 / 8 », puis
  « Obtenu 5 / 8 · 63 % · déjà obtenue », puis « Pour ouvrir la ceinture
  jaune : au moins 80 % (obtenu 63 %) » (Nathan l'aime bien, à garder ;
  « obtenu pas tu as »). « Il manquait 2 bonnes
  réponses » se lisait comme le nombre d'erreurs (3 erreurs, « on a 3 pas
  2 »). Refusés : « Il manquait n », « deux de trop » (« pas joli »), « Tu as
  5 / 8 » (« je n'aime pas le tu »).
- Suivi, objectifs : « révisions : 0 / 2 », « 1 / 2 », « 2 / 2 », comptées
  comme les barrettes (`revisionsObjectif`) (Nathan : « révisions 2/2 »,
  « pas durable »). Refusés : « révision : à consolider »
  (contredit « Très bonne maîtrise »), « révision : prochaine dans 3 jours »,
  « à revoir pour qu'elle dure » (pas clair).
- Pastilles de score (en-tête de séance, tuiles) : vertes seulement pour une
  réussite (80 % ou tous les paliers), grises sinon (« 0/3 » en vert).
- Accueil : la séance reprise par l'action proposée n'est plus répétée dans
  « En cours ».
- Champs de texte : bord gris au repos, orange à la saisie.
- Articles : « Pour ouvrir la ceinture verte », « Au moins 80 % à la ceinture
  blanche », « au palier 1 » (`avecArticle`, `aAvecArticle`).
- Descriptions des parcours de l'Explorer : elles sont sur le kDrive (en
  ligne), pas forcément dans `explorer/` ; les vérifier sur les fichiers
  téléchargés (`scripts/claviers/telecharger-explorer.mjs`).

Pièges :
- MathALÉA entoure chaque formule d'accolades (`preProcess` de
  `renderKatex.ts`) : une formule n'est jamais coupée en fin de ligne. Une
  correction longue sortait du cadre sur téléphone. `formulesSecables`
  (`coupures.ts`, après `moteur.afficher` de la correction) la découpe en
  morceaux insécables après chaque `=` ou opération du premier niveau. Une
  fraction trop large défile encore (rien à couper dedans).
- Question à un seul champ dans une figure (MetaInteractif2d) : smiley du champ
  (`…Q0field0`) et de la question (`…Q0`), deux « Correcte ». Le second est
  masqué quand la question n'a qu'un champ.

## 9. Pièges rencontrés

- Droite graduée apigeom (9QCM-22, CI du 8 décembre 2026) : le toucher de
  `parcours-az` arrivait avant que la figure ait activé son outil « point » ;
  rien n'était posé et la bonne réponse partait vide. Après le toucher, la
  suite vérifie qu'un point est apparu (éléments du `svg`), sinon elle
  retouche (trois touchers au plus, ligne « aucun point posé » au journal).
- Tableau de signes à facteurs libres (4mExpLog-8, 3mA3-2, depuis 01c4e073) :
  l'étiquette de chaque facteur est modifiable, sa barre a un bouton
  « effacer » qui la vide. Les touchers à l'aveugle de `parcours-az` (pour
  les éléments inconnus) ouvraient l'étiquette de la ligne 1 puis tombaient
  sur « effacer » : ligne illisible, 13 points sur 15. Aucun toucher à
  l'aveugle sur `tableau-signes-variations` : la réponse est écrite, puis
  ses cases retapées au clavier (`CLAVIER=mathalea`). Pas un défaut du
  moteur : un élève qui efface son étiquette le fait exprès.
- Esquisse au doigt (Sketch d'ApiGeom, 3mA3-2 et 4mExpLog-8 ; Nathan,
  8 décembre 2026 : « je ne peux plus recoller la courbe », « pas friendly
  sur mobile », « deux doigts pas très réactif », « zone trop petite »).
  Corrigé dans ApiGeom (branche `feat/esquisse-tactile` de
  `coopmaths/apigeom` : Sketch, TextByPosition, Figure) et MathALÉA (branche
  `feat/esquisse-tactile` : le plein écran n'est pas redimensionné par
  `ajusteALaLargeur` ni `figureApigeom`), plus `src/app.css` et
  `Seance.svelte` ; gardé par `e2e/esquisse-doigt.mjs`. Une première
  version corrigeait dans l'enveloppe (`moteur/fichiers/src/moteur/index.ts`,
  commit 6f34f5b) : retirée, seule y reste la largeur réelle
  (`ajusterApigeom`). Causes et remèdes :
  - lenteur : `TextByPosition.update` (graduations des axes) écrivait la
    position d'une étiquette puis lisait sa boîte (`getBoundingClientRect`),
    et `set x` lisait `clientWidth` : une mise en page de toute la séance par
    étiquette, une trentaine par mouvement. Glisser 1,4 s et pincer 4,2 s par
    mouvement à CPU/6, 0,23 s et 0,47 s après (boîtes lues ensemble à
    l'image suivante, largeur lue une fois par image). Mesure : profil CDP
    (`Profiler.start`) pendant des `Input.dispatchTouchEvent`, et
    `Performance.getMetrics` (`LayoutCount` : 24 pour 12 mouvements) ;
  - recoller : « Relier au point suivant » est dans le menu du point, mais
    `handleAt` (ronds « ? ») passait avant `nodeAt`, à moins de 30 px du
    point : un doigt un peu à côté ouvrait le menu du rond. Au doigt, le plus
    proche gagne, zones de 28 px (point) et 24 px (courbe, asymptote) ;
  - bouger : gestes coopératifs comme une carte dans une page. Dans la
    question, un doigt sur le vide du repère fait défiler la page
    (`touch-action: pan-x pan-y`, aide « Deux doigts pour déplacer ou zoomer
    le repère, ou ⤢ pour l'agrandir »), deux doigts déplacent et zooment ;
    un doigt sur un point, un rond ou une asymptote les déplace (touchstart
    non passif qui appelle `preventDefault`) ;
  - taille : marges `m-6` retirées (`src/app.css`), zoom calculé depuis le
    bord gauche réel (342 px utiles sur 390), et bouton ⤢ : plein écran
    (conteneur sous `body`, `position: fixed`, z-index 1000 sous le clavier
    9999 et les menus 10000), un doigt y déplace la vue. État gardé par
    `figure.sketchFullscreen` (survit à Annuler, qui recrée le Sketch),
    retiré si la question quitte la page. Attribut `data-sketch-fullscreen`,
    événement `sketchfullscreen`, Échap le ferme : le bouton retour de la
    séance (`retourSi`) envoie Échap tant qu'un menu ou le plein écran est
    ouvert, avant de proposer de quitter ;
  - thème sombre : les traits du repère sont noirs. `src/app.css` inverse le
    svg (`invert(1) hue-rotate(180deg)`, comme MathALÉA pour mathalea2d)
    dans la question et sous `[data-sketch-fullscreen]` ; « Point : » et
    « À faire : » prennent la couleur du texte, le plein écran le fond de la
    page.
  Les gestes à plusieurs doigts se testent par CDP
  (`Input.dispatchTouchEvent`), pas par `page.touchscreen`, qui n'a qu'un
  doigt. Le plein écran est sous `body` : chercher le repère par
  `#divFigure > svg`, pas sous `.contenu-mathalea`. Moteur d'essai avant la
  fusion : le clone de MathALÉA avec `node_modules/apigeom` lié au clone
  d'ApiGeom (`main` de son `package.json` : `src/main.ts`, aucune
  construction).

- Glisser-déposer dans l'app de bureau (5 novembre 2026, signalé en classe
  sur la 0.5.0) : Tauri 2 capte par défaut le glisser de la fenêtre pour le
  dépôt de fichiers (`dragDropEnabled` vrai), ce qui bloque sous Windows et
  macOS le glisser-déposer HTML des exercices de MathALÉA : étiquettes
  (`dnd`, immobiles), opérandes du Compte est bon (le clic restait). Les
  autres formats (relier, figures, Scratch) passent par les
  événements de pointeur et n'étaient pas touchés.
  `"dragDropEnabled": false` dans `tauri.conf.json`, gardé par
  `tests/fenetre-tauri.test.ts`. Les suites e2e jouent dans Chromium, hors
  de la fenêtre Tauri : elles ne voient pas ce qui dépend de la config des
  fenêtres, à essayer dans l'app installée.

- Sauvegarde : `lireSauvegarde()` contrôle chaque clé (`cleInvalide`) avant
  d'effacer quoi que ce soit, tout le contenu imbriqué et l'unicité des noms
  et identifiants servant de clés aux listes (`src/lib/validation.ts`, aussi
  utilisé pour les fichiers partagés). Une nouvelle clé de stockage ou un
  nouveau champ affiché doit y être ajouté, sinon les sauvegardes qui le
  contiennent sont refusées (ou passent sans contrôle).
- CI GitHub : `pnpm/action-setup` sans `version` (le `packageManager` de
  `package.json` fait foi ; les deux différents = erreur). Actions en Node 24
  depuis octobre 2026 (checkout v7, setup-node v7, cache v6, artifacts v7/v8,
  tauri-action v1 : release brouillon obligatoire si elle existe déjà).
- Suivi, bilan, relecture : lire les étapes dans `seance.contenu`, jamais
  dans le parcours courant (une étape retirée faisait planter le suivi).
  Clés de `{#each}` : un même exercice peut figurer deux fois, prendre le rang.
- Svelte 5 : pendant un démontage (`onDestroy`), l'état relu a ses anciennes
  valeurs. Écrire la séance à ce moment remettait la question quittée : le
  brouillon de `BlocQuestion` part dans un `queueMicrotask`. De même, une
  tentative supprimée serait recréée par ce brouillon : `Seance` n'écrit plus
  rien après `supprimerTentative` (drapeau `supprimee`).
- Clavier du téléphone (Android, affichage bord à bord) : il recouvre la page
  au lieu de la réduire ; les barres du bas passaient dessous (« il faut
  appuyer deux fois », Nathan). `MainActivity.kt` réduit la vue de contenu de
  la hauteur du clavier moins la barre de navigation (déjà comptée par
  `--marge-bas`). Ne se voit pas dans Chromium : essayer sur l'émulateur avec
  `adb shell settings put secure show_ime_with_hard_keyboard 1` (sinon pas de
  clavier à l'écran). Les boutons des barres du bas ne prennent pas le focus
  (`barreDuBas.ts`, `use:garderSaisie`).
- APK d'essai sans compiler ici : `gh workflow run apk-essai.yml --repo
  nathan-ed/mathalea-mobile` (arm64 et x86_64, artefact `apk-essai`).
- Champs dans une figure (`MetaInteractif2d`, CAN) : réponse = trou
  `champ1` (`getPromptValue`), brouillon au format
  `MetaInteractif2dEx<n>Q<i>` → JSON ; un champ retiré de la page renvoie
  un trou vide (lire la valeur LaTeX). Le bug (« la réponse n'a pas été
  prise en compte ») ne se voyait qu'avec la correction à la fin.
- Plusieurs réponses dans une question (Thales2D, 3G20, ticket 1 de la forge,
  « réponses décimales mal corrigées ») : rangs 2e et 2e+1 de
  `autoCorrection` pour la question e. `verifier(i)` ne regardait que le rang
  i : à partir de la 2e question, champ absent de la page, erreur avalée par
  MathALÉA, ni smiley ni point. Le moteur lit désormais les rangs dans
  l'énoncé (`indicesDeLaQuestion`). Environ 80 exercices ont ce schéma.
- Éléments de réponse qui ne sont ni champ ni case (`liste-deroulante`,
  `multi-mathfield`, `drag-and-drop`, première séance en classe, octobre
  2026) : `lireSaisies` doit les lire (`ELEMENTS_REPONSE`, leur `value`),
  sinon « Vérifier » reste grisé. Un nouvel élément de MathALÉA (liste dans
  `listOfCustomElements`) s'y ajoute, avec un exercice dans
  `e2e/reponses-elements.mjs`. Le glisser-déposer n'émet aucun `input`.
- Tout nouveau format de réponse (liste `InteractivityType` de MathALÉA,
  `src/lib/types.ts`) : l'ajouter à `e2e/formats-reponse.json` et à
  `docs/types-de-reponse.md`, et écrire dans `repondre` (`parcours-az.mjs`)
  la vraie bonne réponse. Jamais d'exemption : chaque format doit être
  « validable, validé et pris en compte » (Nathan, 31 octobre 2026), compté
  correct avec la correction à chaque question (`node e2e/formats.mjs`) et à
  la fin (`node e2e/formats-fin.mjs`). Un format qui ne passe pas est un
  défaut de l'app ou du test à corriger, pas un cas à excuser. Le site fait après l'affichage
  des choses que le moteur doit refaire (prepareExerciceCliqueFigure,
  zoom des figures apigeom) : relire QuestionParPage.svelte et
  ExerciceMathaleaVueEleve.svelte à chaque mise à jour de COMMIT.
- Figures apigeom d'un test de CAN (`MetaExerciceCan`, Teste ton niveau) :
  la figure reste dans le sous-exercice, absente de `interne.figuresApiGeom`.
  Le brouillon la lit par `moteur.etatFigure(element)` (figures retenues à
  `setContainer`), sinon le tracé était perdu à la reprise (novembre 2026).
  Figure apigeom statique (correction) : étiquettes `div.divLatex` sans
  `data-top`/`data-left`, relevés depuis le style dans `ajusterFigures`
  (sinon toutes en haut à gauche). Un segment juste compté faux après un
  toucher de trop sur la figure est un bug de l'exercice (MathALÉA #10108).
- Plusieurs rangs par question : un rang n'appartient qu'à une question
  (`indicesDeLaQuestion`) ; vérifier l'effet sur tout le référentiel avant
  de toucher à la règle (107 exercices cassés par la première version).
- Suites e2e sur un autre port (un autre worktree occupe 1420) : `BASE=http://localhost:1431/`
  avec `npx vite dev --port 1431 --strictPort`.
- Ne pas modifier `src/` pendant une suite e2e : le rechargement de Vite
  recharge la page et fait échouer la suite au hasard.
- Moteur : toutes les apps utilisent le nôtre (Nathan, 2026-10-29 : « les
  apps doivent toutes utiliser notre moteur »), livré avec l'app et mis à
  jour par `scripts/publier-moteur.sh` (forge), iOS compris depuis la 0.7.2. Jamais celui de
  mathalea.fr. Jamais modifier le code de MathALÉA : corrections
  dans `moteur/fichiers/`, style dans `src/app.css`.
- Tests de release sur l'ordinateur de Nathan (« je serai le seul à faire des
  releases ») : `bash scripts/publier.sh v<x>` lance `verifier-release.sh`
  (tous les parcours de A à Z, sans exception : « je ne veux plus jamais que
  ce type de problèmes apparaisse ») et ne pose le tag que si tout est vert.
  Les parcours sont pris d'office dans `explorer/*.json` et la démonstration
  (`e2e/az-groupe.mjs`) : un nouveau fichier est testé sans rien changer.
- **Toujours vérifier les parcours** (demande de Nathan, 03/11/2026) : après
  tout changement qui peut toucher un exercice joué par l'app (exercice ou
  module de MathALÉA modifié, id renommé, mise à jour de `COMMIT` du moteur,
  parcours modifié), chercher les parcours qui l'utilisent
  (`grep -l '<uuid>' explorer/*.json static/demo/*.json`, et par id) et les
  rejouer : `PARCOURS=<id> node e2e/parcours-az.mjs <fichier>`. Sans parcours
  identifiable, lancer `node e2e/parcours-az.mjs` sur tout. Ne pas annoncer
  le travail fini avant que ces parcours soient verts.
- Espaces dans les nombres : jamais exigés (pas de touche espace dans
  MathLive au clavier du téléphone), `sansEspacesExiges` dans le moteur.
- Construire le moteur sans accès à git.sesamath.net (`instrumenpoche`,
  dépendance git) : paquet factice en `file:` dans le `package.json` du
  clone, seulement pour les essais locaux (animations d'instruments).
- Tracés à main levée (`MainLevee`) : besoin de `div#appMathalea` dans la
  page, créé par `initialiser()` du moteur ; sans lui, figures sans segments.
- Champ à trous (« 81 = … × … ») : MathLive n'envoie ni `input` ni
  `change`, seulement `beforeinput` et `selection-change` ; sa valeur LaTeX
  n'est jamais vide (`trousVides`).
- Le clavier de MathALÉA peut s'ouvrir juste après l'ouverture d'une
  `Feuille` (focus de la question suivante) et la recouvrir : masqué par
  `body:has(.feuille)` dans `app.css`.
- Touche Entrée dans une séance (`surEntree`) : avec la correction à la fin,
  elle passe à la question suivante sans rien vérifier.

- `CARGO_TARGET_DIR` relatif : `tauri android build` travaille dans
  `src-tauri/`, le chemin y est résolu (un `src-tauri/src-tauri/target-essai`
  de 1,4 Go est apparu ainsi). Toujours un chemin absolu.
- Ne jamais `pkill -f` / `pgrep -f` avec un motif présent dans la commande
  elle-même : cela tue le shell. Tuer par PID (`ps -eo pid,cmd | grep "[m]otif"`).
- Plugin Vite : `configureServer` ne doit **rien renvoyer** (une fonction
  renvoyée est appelée après coup → « Cannot read properties of undefined
  (reading 'url') »). Après un changement de `vite.config.js`, SvelteKit
  rate souvent son redémarrage : relancer `pnpm dev`.
- `import.meta.env` est absent sous Node (scripts `tsx`) : écrire
  `import.meta.env?.VAR`.
- sha2 0.11 : l'empreinte ne se formate plus en `{:x}` ; convertir octet par
  octet.
- Script bash avec `set -e` : `[ -n "$x" ] && cmd` en fin de boucle arrête le
  script quand le test est faux ; écrire `if …; then …; fi`.
- Jamais `overflow-x: hidden` (ni `auto`) sur `body` tant que `html` a
  `overflow-x: clip` : le body devient un conteneur de défilement qui prend le
  doigt sans défiler (aucun écran ne défilait en 0.4.6 et 0.4.7). Vérifier
  tout changement de `overflow` par `node e2e/defilement.mjs` (vrais glissés).
- Pas de `transform` dans une animation d'écran : il fait du conteneur le
  repère des éléments `fixed` (barres du bas, clavier) ; animer `left`.
- Le clavier MathALÉA (fixé, au premier plan) recouvre ce qui s'ouvre en bas :
  `Feuille` retire le focus à l'ouverture et passe au-dessus (`z-index: 100`).
- Historique : passer par `pushState` de `$app/navigation` (état
  `page.state.retour`), jamais `history.pushState` directement (conflit avec
  le routeur de SvelteKit).
- Svelte 5 : `let x: HTMLElement` lié par `bind:this` et utilisé dans une
  fonction donne un avertissement → `$state()`. Un `$effect.pre` qui rouvre
  un niveau doit ne le faire qu'une fois (sinon « retour » impossible).
- Titres MathALÉA avec `$…$` : KaTeX dans les en-têtes, `$` retirés dans les
  listes.
- La barre d'actions de la séance (Vérifier, Passer) reste en bas (Nathan,
  3 novembre 2026 : elle ne doit plus bouger avec le clavier) : le clavier de
  MathALÉA et le pavé de la pyramide s'ouvrent au-dessus d'elle
  (`--barre-seance`, `.barre-seance` dans `app.css`). `hauteurClavier` ne sert
  plus qu'à la marge du bas de la page. Le clavier entre et sort en glissant de
  toute sa hauteur (transition `fly` de MathALÉA, z-index 9999) : en séance il
  passe sous la barre (clavier 45, barre 46, en-tête 40, écrans plein cadre 50,
  panneaux 100), sinon il recouvre les boutons pendant l'animation (vidéo de
  Nathan, 3 novembre 2026 : « Le bouton ne devrait pas partir »). Vérifié par
  `e2e/barre-clavier.mjs` à chaque image (chevauchement géométrique : le
  clavier qui sort est inerte, `elementFromPoint` ne le voit plus).

- Serveur de dev ouvert depuis longtemps : après de gros changements de
  modules, le rechargement à chaud peut garder un module périmé (« nomPalier is
  not defined » alors que l'import est juste). Relancer `pnpm app`/`pnpm dev`
  avant de conclure à un bug.
- Rejouer la CI sur la copie de travail : `git ls-files -co --exclude-standard
  | tar -cf - -T - | tar -x -C <dossier>` ; `git write-tree` ne prend que
  l'index (modifications non indexées absentes). Docker crée des fichiers
  root : nouveau dossier à chaque fois, ou `chown` en fin de commande.
- Tuile avec épingle : deux boutons dont le nom contient le titre ; dans les
  tests, ancrer (`/^Titre/`).
- Panneaux (`Feuille`) : priorité au bouton retour (`retourSi(..., 1)`), sinon
  un onglet enregistré plus tard passe devant. Rôle `dialog`, nommé par son
  premier texte en gras, focus gardé, hauteur limitée à la zone visible.
- Ne jamais faire de capture du bureau de Nathan (`import -window root`) :
  données personnelles. Vérifier par Playwright avec ses données copiées.
