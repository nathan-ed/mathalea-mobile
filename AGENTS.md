# MathALÉA mobile : consignes

Application Tauri 2 (Svelte 5, SvelteKit statique) de parcours MathALÉA,
pour les élèves seulement depuis la 0.6 (Nathan, 6 novembre 2026 : les
enseignants préparent leurs parcours sur le site MathALÉA ; le mode
enseignant de la 0.5.1 est gardé sur la branche `mode-enseignant`).
Détails : `docs/developpement.md` ; guide enseignant : `docs/enseignants.md`.
Savoir-faire complet (exigences, moteur, drives, Android, CI, releases,
pièges) : skill `.claude/skills/mathalea-mobile/SKILL.md`, à charger avant
toute modification.

## Règles

### Rédiger des parcours pédagogiques

- Dans une fiche, « À retenir » contient une règle ou une méthode utilisable, jamais le libellé de la compétence. Écrire comme on expliquerait en classe, sans formule de slogan ni tournure artificielle.
- Chaque exemple résolu et chaque petite question portent sur le savoir-faire de la ceinture où ils figurent. Éviter les étapes qui répètent la même idée. Vérifier les calculs et les distinctions de vocabulaire, notamment « chiffre des centaines » et « nombre de centaines ».
- Donner un exemple résolu à chaque ceinture. Le retour d'une petite question explique le raisonnement en français naturel ; il ne se limite pas à répéter la bonne réponse. Relire ensemble règle, exemple, question et retour dans l'aperçu élève.
- Pour les parcours mobiles de Préqualifiant, éviter les exercices qui demandent d'écrire des nombres en toutes lettres ou d'autres longues réponses en français quand l'écriture n'est pas l'objectif mathématique utile.
- Prévoir plusieurs exercices par ceinture pour varier l'évaluation. Un exercice connexe ou un prérequis peut servir de révision espacée, à condition que le savoir-faire principal reste réellement interrogé. Noter séparément ce qui manque au catalogue interactif et proposer une famille d'exercices à créer.
- À chaque travail sur un parcours : `node e2e/apercu-parcours.mjs <fichier> <id>` (fiches et questions dans l'ordre de passage, ceinture indiquée, une planche par ceinture dans `apercus/<id>/`), relire les planches puis les envoyer à Nathan ; et `PARCOURS=<id> node e2e/parcours-az.mjs <fichier>` (un élève qui répond juste obtient chaque ceinture).
- Étiqueter chaque exercice avec le savoir-faire qu'il interroge réellement. Une question de révision ne doit pas gonfler la maîtrise affichée de l'objectif nouveau. Vérifier l'ordre des ceintures avec les questions générées, pas seulement leurs titres.

- Français partout (interface, commentaires, documentation). Pas de tiret cadratin.
- Ni tutoiement ni vouvoiement dans l'app (Nathan, 2 décembre 2026 : « jamais
  de connecte-toi, jamais de tu ») : infinitif (« Se connecter à internet pour
  télécharger les parcours. », « Choisir sa classe », « Tester son niveau »)
  ou tournure impersonnelle. Vaut aussi pour les messages d'erreur, les
  descriptions de parcours et les fiches.
- Design : couleurs, polices et icônes de MathALÉA (classes Tailwind compilées
  dans `static/moteur/moteur.css`, voir `src/lib/ui/classes.ts`), formes d'une
  app de téléphone et non d'un site : barre de titre avec retour, onglets en
  bas, panneaux du bas (`Feuille`), bouton retour du téléphone partout. Le
  peu de CSS propre à l'app est dans `src/app.css`, avec les variables de
  couleur de MathALÉA (aucune nouvelle couleur). Aucun style
  « maquette IA » (dégradés, pastilles décoratives, slogans), aucun texte de
  remplissage ni placeholder : chaque texte porte une information ou une action.
- Icônes boxicons avec `aria-hidden="true"`.
- Aucune donnée de l'élève ne quitte l'appareil ; l'app ne stocke aucun
  identifiant. Les parcours de l'enseignant arrivent par les dossiers partagés
  (`parcours-mathalea.json`). Le catalogue de l'Explorer n'est pas dans
  l'app : les fichiers `explorer/*.json` (sources, testées) sont déposés dans
  le dossier kDrive partagé de l'Explorer, sous-dossier `FR` ou `CH`
  (`DOSSIER_EXPLORER` dans `src/lib/partage.ts`), lus comme ceux des enseignants ; l'app garde la
  dernière copie reçue et, hors connexion, invite à se connecter. Les parcours de démonstration
  (`static/demo`, `scripts/demonstration.mts`) ne sont jamais chargés
  d'office : c'est un dossier comme un autre, ajouté par son lien public sur
  la forge (guide « Découvrir », notes pour Apple). Les Réglages ne gardent
  que les réglages de l'app (programme, apparence, dossiers, sauvegarde,
  ancienne bibliothèque à exporter, à propos).
- Parcours venus des drives : contenu publié par des utilisateurs (App
  Store, règle 1.2). Chaque parcours garde « Signaler un problème » (mail à
  contact@coopmaths.fr avec son contenu, `src/lib/signalement.ts`) et
  « Cacher ce parcours » ; le contact reste dans les Réglages. Dans la
  séance, chaque exercice a son drapeau « Signaler un problème dans cet
  exercice » : mail avec uuid, paramètres, version de l'app, moteur,
  plateforme, navigateur intégré et lien du site sans `alea` ; l'élève choisit
  le problème (clavier, réponse correcte refusée, énoncé, correction, autre),
  qui fixe le sujet et les questions du mail. Le mail porte la réponse de
  l'élève et la correction seulement s'il l'a déjà vue. Jamais le titre
  (masqué aux élèves) ni la graine (l'élève rouvrirait son tirage sur le site
  et y lirait la correction). Piste d'un
  espace enseignant validé : `docs/avenir-espace-enseignant.md`.
- QR codes lus par l'app : courts (un QR code dense ne se lisait pas à la
  caméra, novembre 2026). Session : `MATHALEA-SESSION?c=…&p=…&v=…`
  (`src/lib/invitation.ts`), jamais le parcours entier ; classe : le lien du
  dossier avec `?classe=`.
- Une séance garde une copie figée de son parcours (`contenu`) : ne jamais lire
  la version courante pour rejouer, relire ou reprendre.
- S'entraîner (essai, Suisse, décembre 2026 ; `docs/developpement.md`) : une réponse
  entièrement juste, sans aide, suffit pour un savoir-faire ; pas de ceintures, réservées
  aux parcours des enseignants (Nathan, 22 décembre 2026) ; rien n'est
  déduit ni retiré (« Réussi le … · À revoir ») ; aucun pourcentage, note ni délai. Séances à
  part : jamais dans les scores ou révisions d'un parcours. Les règles et le graphe
  viennent de mathalea-graphe (`src/lib/entrainement/genere/`, jamais retouché ici).
- `preparerExercice` fixe la graine de `Math.random` : identifiants et graines par
  `crypto.getRandomValues`.
- Moteur : chargé à l'exécution depuis `static/moteur` (`pnpm moteur`, source
  dans `moteur/`), jamais importé dans le code de l'app. Contrat :
  `src/lib/moteur.ts` (`API_ATTENDUE`). Toutes les apps utilisent notre moteur,
  jamais celui de mathalea.fr. Toutes les apps (iOS depuis la 0.7.2, soumise
  à Apple avec le mécanisme expliqué) téléchargent aussi notre moteur publié
  sur la forge (`bash scripts/publier-moteur.sh <commit>`, commit de MathALÉA
  choisi par Nathan, vérification complète avant publication ; `MISES_A_JOUR`,
  `moteur.rs`). Si Apple refuse (règle 4.7) : isoler le moteur dans une iframe
  sans accès au pont Tauri. Le code de MathALÉA n'est jamais modifié ;
  les corrections vont dans `moteur/fichiers/src/moteur/index.ts`, le style
  dans `src/app.css`.
- Moteur de chaque version : toujours commiter le moteur construit avec la
  version, dans `releases/<vX.Y.Z>/MathALEA-<X.Y.Z>-moteur.tar.gz` (Git LFS ;
  `tar -czf … -C static moteur`). Sans lui, on ne peut plus rejouer ni
  vérifier une version sans la forge de MathALÉA (session sans accès à la
  forge, 30 octobre 2026). Pour une version déjà publiée sans archive :
  `scripts/moteur-depuis-app.py` l'extrait du binaire Linux de la release.

## Vérifier avant de rendre

Chaque release touche beaucoup de monde : rien ne passe sans vérification
complète (détails dans le skill, « Vérification »).

- Release : par `bash scripts/publier.sh vX.Y.Z` sur l'ordinateur de Nathan,
  ou, depuis une session (cloud ou locale), par `publication/demande.json`
  poussé sur sa branche (`publication/LISEZMOI.md`) : `publication.yml` fait la
  même vérification puis attend l'approbation de Nathan (environnement GitHub
  `publication`, seul à détenir la clé du moteur et le jeton de la forge).
  Jamais de secret en clair ni de contournement de cette approbation. Les deux
  voies lancent `scripts/verifier-release.sh` (check,
  test, cargo test, toutes les suites e2e, tous les formats de réponse et
  **tous les parcours** de `explorer/` et de la démonstration joués de A à Z
  par un élève qui répond juste, contrôle des claviers) et ne pose le tag que
  si tout est vert. Jamais de tag `v*` posé à la main.
- Publier : ce que dit Nathan et ce qui part (même sens en session cloud ou
  locale). Rien ne part sans une de ces demandes explicites ; coder, tester,
  commiter et pousser une branche ne publient jamais rien.

  | Nathan dit | Demande (`publication/demande.json`) | Ce qui part |
  |---|---|---|
  | « mets le moteur à jour », « publie le moteur » | `{"publier": "moteur", "commit": "main"}` | dernier moteur de MathALÉA, téléchargé par les apps ; aucune version, rien aux boutiques |
  | « publie le moteur au commit X » | `{"publier": "moteur", "commit": "<X complet>"}` | ce moteur-là |
  | « lance la release », « fais la release » | `{"publier": "vX.Y.Z"}` | version de l'app (forge, bureau, Android, .ipa) et `.aab` en production sur Google Play |
  | … « en test interne » / « en test fermé » | `"google_play": "internal"` / `"alpha"` | Google Play sur cette piste seulement |
  | … « sans Google Play » | `"google_play": false` | rien à Google Play |
  | … « et TestFlight » / « iOS aussi » | `"testflight": true` | aussi la version iOS à TestFlight |
  | « version de test en interne et TestFlight, sans release » | `{"publier": "vX.Y.Z", "forge": false, "google_play": "internal", "testflight": true}` | `.aab` sur la piste de test et iOS à TestFlight, après la même vérification et les mêmes approbations ; ni tag, ni release, ni installateurs, rien sur `main` (le numéro reste libre pour la vraie release) |
  | « on release 0.8.3 dans Google », « passe la 0.8.3 en production sur Google Play » | `{"promouvoir": "v0.8.3", "de": "internal", "vers": "production"}` | le même `.aab`, déjà testé, passe de la piste interne à la production ; rien d'autre (ni construction, ni tag, ni App Store). Version déjà publiée exigée (tag sur la forge) ; `de` et `vers` : `internal`, `alpha`, `beta`, `production` |

  - Une demande ambiguë (« publie », « mets à jour » sans dire quoi), ou qui
    ne figure pas ici : demander avant, ne rien pousser.
  - Avant de pousser la demande, l'écrire en clair à Nathan : moteur (commit)
    ou version (numéro), piste Google Play, TestFlight oui ou non.
  - Une version embarque le moteur de `moteur/COMMIT` mais ne publie pas de
    moteur téléchargé : pour les deux, deux demandes.
  - Numéro de version : celui que dit Nathan, sinon le suivant du dernier
    tag (correctif : X.Y.Z+1), annoncé avant de pousser.
  - Ne jamais toucher à `publication/demande.json` sans une telle demande.
    Une demande identique à celle de `main` est ignorée (déjà publiée).
  - Ne jamais approuver un déploiement à la place de Nathan, même par l'API ;
    ne jamais lire ni afficher `MOTEUR_CLE` ou `FORGE_TOKEN`.
  - App Store : soumission à Apple toujours à la main par Nathan.
  - Essai TestFlight sans approbation (Nathan, 26 novembre 2026 : « vas-y,
    fais-le ») : pousser un commit sur la branche `testflight-essai`
    (`.github/workflows/testflight-essai.yml`) ; la vérification complète
    tourne et, si tout est vert, la version iOS part à TestFlight seulement
    (ni tag, ni release, ni Google Play, ni App Store).
- Claviers (Nathan, 12 novembre 2026) : `bash scripts/verifier-claviers.sh`
  télécharge les parcours officiels du kDrive de l'Explorer (FR, CH) et les
  parcours des classes publiés sur parcours.gemaths.net
  (`scripts/claviers/parcours-publies.json` : 4M1, 1re du Collège, 3M2, pas
  le Préqualifiant ; Nathan, 8 décembre 2026), et vérifie, avec `explorer/`,
  la démonstration et Teste ton niveau, que chaque réponse attendue se tape
  au clavier de MathALÉA (30 tirages). Tous les champs : simples,
  sous-questions et couteau suisse, listes « Ajouter », cases des tableaux de
  signes et de variations (l'asymptote x=-2 de 3mA3-2 ne se tapait pas, sans
  que rien le voie). Défauts déjà signalés : `scripts/claviers/connus.json`,
  non bloquants ; un nouveau défaut bloque la release.
- Formats de réponse (Nathan, 31 octobre 2026 : « validables et validés et
  pris en compte ») : chacun est saisi juste et compté correct, correction à
  chaque question et à la fin (`node e2e/formats.mjs`,
  `node e2e/formats-fin.mjs`). Aucune exemption dans `e2e/formats-reponse.json`.
- `pnpm check` et `pnpm test` ; `cargo test` dans `src-tauri`.
- Parcourir le changement comme un élève (vraies réponses, vrais boutons,
  jusqu'au bilan et au suivi), sur téléphone et en fenêtre de bureau. Jamais
  de réponses écrites directement dans le stockage pour conclure.
- Toutes les suites e2e, pas seulement celle du changement.
- Suites e2e (Nathan, 1er novembre 2026 : « toujours tester sur la version
  construite », un test qui échoue alors que l'app va bien n'est pas normal) :
  - toujours sur l'app construite (`NODE_ENV=development npx vite build` puis
    `npx vite preview --port 1420`), jamais sur `pnpm dev` ; arrêter `vite
    preview` avant de reconstruire ;
  - aucune pause fixe : attendre un état avec `e2e/attente.mjs` (`pagePrete`,
    `taperDans`, `pointStable`, `jusqua`), ou au plus une durée qui fait partie
    du geste testé (appui long, glissement) ;
  - tout travail asynchrone de l'app (rendu d'une question, démarrage,
    réseau, chargement) porte `aria-busy="true"` tant qu'il dure : c'est ce
    qu'attend `pagePrete` ;
  - `verifier-release.sh` joue d'abord les suites longues (parcours de A à Z,
    formats) et s'arrête au premier échec, détail à l'écran (Nathan,
    8 décembre 2026 : être prévenu plus vite ; `TOUT=1` pour tout jouer) ;
  - un échec se rejoue d'abord seul, sur un petit sous-ensemble et plusieurs
    fois, avant de relancer toute la vérification. Vert seul mais rouge sous
    charge : la cause est dans la suite (geste fait trop tôt ou hors écran),
    on la trouve, on ne relance pas en espérant ;
  - écrire une suite (modèle : `e2e/session-qr.mjs`, aides de
    `e2e/camera-qr.mjs`) : toucher
    seulement un bouton immobile et visible (`pointStable`, `touchable` : la
    barre du bas suit le clavier), vérifier que chaque geste a eu son effet
    (arrivée au bilan, étiquette posée) et le refaire au plus deux fois comme
    un élève, faire défiler pour voir ce qu'on touche, téléphone (clair) et
    bureau (sombre), bouton retour, aucune erreur de page, captures
    regardées. Drives simulés par `ctx.route('**/__telecharger?**')`, jamais
    de vrai réseau. Le stockage (`copie:<clé>`) sert à poser un état de
    départ, jamais à donner une réponse. Une nouvelle suite entre dans
    `scripts/verifier-release.sh` ;
  - ne jamais modifier une suite pendant que `verifier-release.sh` tourne,
    ni reconstruire : elle joue le code présent au moment où elle le lit.
- Bon sens d'abord (Nathan, 31 octobre 2026 : « make common sense a
  priority ») : ce qu'un élève remarquerait au premier coup d'œil (champ ou
  bouton coupé, texte illisible, couleur qui change sans raison, ordre
  illogique) est un défaut bloquant. Le transformer en critère vérifié par les
  suites, comme `e2e/champs-visibles.mjs` (aucun champ de réponse coupé, joué
  par `test-niveau.mjs` et `parcours-az.mjs`), et regarder chaque capture
  comme un élève avant de dire que c'est fini.
- Défilement au doigt : `node e2e/defilement.mjs` et `node e2e/defilement-ecrans.mjs`
  (chaque écran et chaque panneau du bas, deux tailles de téléphone, bureau)
  après tout changement de CSS ou de mise en page (`overflow`, `position`,
  `touch-action`, `height`, `flex`). `release.yml` et
  `google-play.yml` lancent les suites e2e (`scripts/e2e-ci.sh`) et ne
  construisent ni n'envoient rien si l'une échoue.
- Catalogue de l'Explorer : avant de déposer un fichier, `node e2e/catalogue-moteur.mjs`
  (chaque exercice préparé par le moteur, sous trois graines, interactif).
- Changement d'interface : `pnpm e2e` (voir README) et un coup d'œil aux
  captures, en clair et en sombre, à 390 px de large.
- Google Play (Nathan, 20 novembre 2026) : quand Nathan demande une release,
  le `.aab` part à la Play Console depuis GitHub une fois tout vert : par
  `publication.yml` (piste production par défaut, `google_play` de la
  demande), ou depuis l'ordinateur par `google-play.yml` (désactivé hors
  envoi : `gh workflow enable`, `gh workflow run … -f piste=…`, `disable`).
  Jamais d'envoi sans demande de Nathan.
- Toute release porte sa note de version : écrire `docs/notes-de-version/<vX.Y.Z>.md`
  (en français) avant de poser le tag ; `release.yml` la joint à la release
  GitHub et échoue si elle manque. Même exigence pour Google Play : sans elle la
  review est bloquée. Écrire aussi `docs/notes-de-version/<vX.Y.Z>.play.txt`
  (500 caractères au plus, sans balise), envoyée par `google-play.yml` (voir
  `docs/fiche-boutiques.md`).
- Ne rien commiter ni pousser sans demande explicite (sur ce projet, Nathan a
  demandé de pousser souvent).
- Une session = une branche et un worktree : `bash scripts/worktree.sh <nom>`.
  Le travail en cours se commite sur sa branche, jamais laissé dans la copie
  de travail de `main` (plusieurs sessions, locales et cloud, travaillent sur
  ce dépôt). Une seule suite e2e à la fois sur la machine (ports 1420, 8702).
