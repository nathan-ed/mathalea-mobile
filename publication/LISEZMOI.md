# Publier depuis une session

Une session (cloud ou locale) peut publier sans l'ordinateur de Nathan. Elle
pousse sur sa branche GitHub un fichier `publication/demande.json`. La CI
vérifie tout, puis attend l'approbation de Nathan avant de signer ou de
publier quoi que ce soit (`.github/workflows/publication.yml`).

Ce que dit Nathan et la demande qui y correspond : tableau « Publier » de
`AGENTS.md`. Sans une de ces phrases, ne jamais écrire de demande.

## Vérifier sur l'ordinateur de Nathan (à préférer)

Environ 10 min au lieu de 55 sur GitHub. Tout commiter, écrire la demande
(sans la commiter), puis :

```bash
colima start
bash scripts/verifier-local.sh
```

Tout vert : le script ajoute `"verifie"` à la demande, avec l'empreinte du code
vérifié. Commiter la demande seule et pousser la branche. GitHub recalcule
l'empreinte : identique, il construit et signe sans rien rejouer ; différente,
il refuse la demande. Sans `"verifie"` (session cloud, sans Docker), GitHub
fait la vérification complète lui-même. Pour le moteur, écrire le commit dans
`moteur/COMMIT` au lieu de `"commit"`.

Restent sur GitHub : la construction (Windows et Linux ne se construisent pas
sur ce Mac), les signatures (les clés n'existent que là) et les envois, après
l'approbation de Nathan.

## Moteur

Sans nouvelle version de l'app : les apps téléchargent le moteur au lancement.

1. Écrire `publication/demande.json` :

   ```json
   { "publier": "moteur", "commit": "main" }
   ```

   `"main"` : le dernier commit de `main` de MathALÉA, lu par la CI (une
   session cloud n'a pas besoin d'accès à la forge). Ou un commit complet
   (40 caractères) choisi par Nathan. Sans `commit` : `moteur/COMMIT` de la
   branche.
2. Commiter et pousser la branche. Le résumé du run donne le commit de
   MathALÉA retenu, sa date et son message.

## Version de l'app

1. Version montée dans `package.json`, `src-tauri/tauri.conf.json` et
   `src-tauri/Cargo.toml`, notes `docs/notes-de-version/vX.Y.Z.md` et
   `vX.Y.Z.play.txt` (`scripts/controler-version.sh vX.Y.Z` le vérifie).
2. Écrire `publication/demande.json` :

   ```json
   { "publier": "v0.7.6" }
   ```

   Le `.aab` part à la Play Console, piste production. Pour une autre piste :
   `"google_play": "internal"` (ou `alpha`, `beta`) ; pour ne rien envoyer :
   `"google_play": false`. Ajouter `"testflight": true` pour envoyer aussi la
   version iOS à TestFlight.
3. Commiter et pousser la branche.

## Version de test (sans release)

Pour faire essayer une version (Nathan, 1er décembre 2026) : le `.aab` sur
une piste de test de Google Play et la version iOS à TestFlight, sans tag ni
release sur la forge.

1. Version montée et notes écrites comme pour une version (ci-dessus).
2. Écrire `publication/demande.json` :

   ```json
   { "publier": "v0.8.4", "forge": false, "google_play": "internal", "testflight": true }
   ```

   `google_play` : `internal`, `alpha`, `beta` ou `false` (jamais
   `production`).
3. Commiter et pousser la branche.

Même vérification complète et mêmes approbations. Ensuite : ni tag, ni
release, ni installateurs, ni commit sur `main`. La vraie release du même
numéro reste possible plus tard (demande `{"publier": "v0.8.4"}` depuis une
branche qui prolonge `main`) : les numéros internes des boutiques sont datés.
Une promotion Google Play, elle, exige une version publiée (tag) : pour la
production, faire la vraie release.

## Promotion sur Google Play

Une version déjà publiée (tag sur la forge), envoyée par exemple en test
interne, passe sur une autre piste de la Play Console : le même `.aab`, sans
rien reconstruire ni renvoyer.

1. Écrire `publication/demande.json` :

   ```json
   { "promouvoir": "v0.8.3", "de": "internal", "vers": "production" }
   ```

   Sans `de` : `internal` ; sans `vers` : `production`. Pistes : `internal`,
   `alpha`, `beta`, `production`. La note de version est
   `docs/notes-de-version/vX.Y.Z.play.txt` de la branche (on peut donc la
   corriger avant la promotion).
2. Commiter et pousser la branche.

Pas de vérification complète ni de construction : la version a été vérifiée
à sa release. Après l'approbation de Nathan,
`scripts/promouvoir-google-play.mjs` cherche la version par son nom
(« 0.8.3 ») sur la piste de départ et la pose sur la piste d'arrivée ; s'il
ne la trouve pas, rien n'est publié et le journal liste ce qu'il a vu. Ni
tag, ni installateurs, ni TestFlight, ni App Store.

## Ensuite

- La branche doit prolonger `main` de la forge, sinon la demande est refusée.
- La publication retire `publication/demande.json` de `main` : la demande
  suivante s'écrit de nouveau, même identique.
- La vérification complète (`scripts/verifier-release.sh`) tourne sur le
  commit poussé, sauf si elle a été faite en local (`"verifie"`). Son résumé liste les commits qui arriveront sur `main`.
- Nathan approuve dans GitHub par le navigateur (l'app GitHub ne le permet
  pas) : lien et commande `gh` dans le résumé du run, « Review deployments ». Alors seulement le commit arrive sur `main` de la forge,
  avec le moteur signé ou le tag de la version.
- Pour une version : construction (`release.yml`, `ios.yml`), puis seconde
  approbation pour ranger les installateurs dans `releases/`, créer la
  release de la forge et envoyer le `.aab` à la Play Console. La soumission
  de la version iOS à Apple se fait à la main dans App Store Connect.
- Le miroir GitHub ne peut pas recevoir de la CI un commit qui modifie
  `.github/workflows` : dans ce cas, `git push github main` depuis un ordinateur.
