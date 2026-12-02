# Relecture des textes de l'app (2 décembre 2026)

Relecture de l'interface élève comme un élève de 12 ans, après « Passer la
ceinture blanche » (lu « sauter la ceinture »). Écrans parcourus : accueil,
page d'un parcours, fiche, séance, bilan, Explorer, Suivi, Fiches, Réglages,
Révisions, Tester son niveau, scanner ; plus les textes calculés dans le code.

Chaque ligne : texte actuel, problème, proposition. Validé par Nathan le
2 décembre (« vas-y ») et appliqué, sauf les trois points marqués « en
attente », qui touchent des choix qu'il avait faits lui-même.

## 1. Sens ambigu ou faux (à corriger d'abord)

| Où | Texte actuel | Problème | Proposition |
|---|---|---|---|
| Fiche lue avant une ceinture (`Cours.svelte`) | Commencer l'entraînement | Le bouton lance la ceinture, c'est-à-dire l'épreuve, pas un entraînement. | Fait : Commencer les exercices |
| Bilan d'une ceinture (`Bilan.svelte`) | Refaire : ceinture blanche | Tournure de formulaire, pas de phrase. | Fait : Refaire la ceinture blanche |
| Bilan d'une ceinture | Voir la carte du parcours | Il n'y a pas de « carte » dans l'app : le bouton ramène à la page du parcours. | Fait : Revenir au parcours |
| Bilan, ceinture manquée | Obtenue dès 4 sur 4, puis plus bas : Pour ouvrir la ceinture jaune : au moins 80 % (obtenu 75 %) | Deux seuils différents sur le même écran (4 sur 4 et 80 %). L'élève ne sait pas lequel compte. | En attente : les deux seuils sont toujours le même (le seuil de la ceinture suivante fixe ce qu'il faut pour obtenir celle-ci). Proposition : « Pour ouvrir la ceinture jaune : obtenir la ceinture blanche. » Mais Nathan avait demandé de garder « au moins 80 % (obtenu 63 %) » (17 novembre). |
| Séance, en haut à droite | 0/4, puis 1/4 | Se lit comme « question 0 sur 4 », alors que « Question 1 sur 4 » est juste en dessous. C'est le nombre de réponses correctes. | En attente : pastille réglée par Nathan le 17 novembre (grise, verte seulement pour une réussite). Retirer la pastille pendant la séance, ou écrire « 1 correcte ». |
| Page du parcours, Autres actions, Supprimer | Ses réponses seront effacées. Tes passages terminés sont gardés. | « Ses » : on ne sait pas de qui on parle. | Fait (2 décembre) : « Les réponses de cette tentative seront effacées. Les passages terminés sont gardés. » |
| Tester son niveau | Repasser le test | « Passer » veut dire sauter dans la séance. | Fait : Refaire le test |
| Suivi, objectifs | 2 barrettes sur 2 : ceinture durable | « Ceinture durable » n’est expliqué nulle part. | En attente : « ceinture acquise pour de bon », ou expliquer « durable » une fois dans le Suivi. |

## 2. Même chose dite de plusieurs façons

| Sujet | Textes actuels | Proposition |
|---|---|---|
| Ajouter sa classe | « Ajouter le lien de ma classe », « Ajouter le dossier de ma classe », « Ajouter sa classe », « Ajouter le dossier de sa classe », Réglages : « Ajouter le dossier », champ « Lien de partage du dossier » | L'élève reçoit un **lien** de son enseignant, il ne connaît pas de « dossier ». Fait : « Ajouter le lien de ma classe », « Ajouter le lien de sa classe », champ « Lien donné par l’enseignant », bouton « Ajouter le lien ». Réglages : intertitre « Classes », « Retirer la classe ». |
| Une fois commencée | « tentative » (supprimer la tentative), « passage » (Passages, 1 passage), « séance » (Séances, séance en cours) | Fait : « essai » partout côté élève (« Supprimer cet essai », section et onglet « Essais », « 3 essais », « 1 essai terminé » dans les sauvegardes, « Terminer l’essai »). |
| Nombre de ceintures | Accueil « 0 / 3 ceintures », Suivi « 0 ceinture sur 3 », pastille « 0/3 » à côté | Fait : « 0 ceinture sur 3 » partout (la pastille du Suivi reste : réglée par Nathan le 17 novembre). |
| Vérifier une réponse | « Vérifier », « Soumettre », « Soumettre l'exercice », « Soumettre maintenant » | « Soumettre » est un mot de formulaire. Fait : « Vérifier », « Vérifier l’exercice », « Vérifier les réponses » quand la correction suit ; « Terminer l’essai », « Terminer maintenant », « Terminer quand même » quand elle vient à la fin. |

## 3. Tutoiement et vouvoiement

Règle de Nathan (2 décembre 2026) : ni « tu » ni « vous », infinitif ou
tournure impersonnelle. Fait le 2 décembre dans toute l'interface, les
messages d'erreur et les descriptions des parcours (`explorer/*.json`,
démonstration). Exemples :

| Où | Avant | Après |
|---|---|---|
| Explorer hors connexion | Connecte-toi à internet pour télécharger les parcours. | Se connecter à internet pour télécharger les parcours. |
| Accueil | Choisis ta classe ; Ajoute ta classe | Choisir sa classe ; Ajouter sa classe |
| Explorer, Suivi | Teste ton niveau | Tester son niveau |
| Fiche | À toi ; Ta réponse | À essayer ; Réponse |
| Réglages, Sauvegarde | exportez une sauvegarde, envoyez le fichier…, puis touchez… | exporter une sauvegarde, envoyer le fichier…, puis toucher… |
| Réglages, Bibliothèque d'enseignant | Exportez votre bibliothèque, puis ouvrez le fichier | Exporter la bibliothèque, puis ouvrir le fichier |
| Descriptions des parcours | tu passes à la suivante à partir de 80 % | la suivante s’ouvre à partir de 80 % |

## 4. Lu sans problème

Accueil (action proposée, Révisions, chapitres, tuiles), page du parcours
(« Commencer », « Au moins 80 % à la ceinture blanche », « À faire »), fiche
(« À retenir », « Exemple », « Voir la première étape »), séance
(« Question 1 sur 4 », « Passer », « Vérifier », « Question suivante »,
« Correcte » / « Incorrecte »), bilan (« Ceinture blanche pas encore
obtenue », « 3 bonnes réponses sur 4 »), Explorer, Fiches, scanner.

## 5. Pour que ça ne revienne pas

- Lexique (`docs/lexique.md`) : un sens par verbe et par nom dans toute l'app
  (Passer = sauter une question ; Commencer = lancer une ceinture ou un
  palier ; Reprendre = continuer ce qu'on a quitté ; Refaire = recommencer
  ce qui est terminé ; un seul mot pour un essai).
- Test dans `pnpm test` : un mot réservé du lexique employé ailleurs (par
  exemple « Passer » hors de la séance) fait échouer.
- Les suites e2e lisent les libellés exacts : elles confirment le texte
  écrit, pas qu'il se comprend. À chaque nouveau libellé : le relire dans la
  capture comme un élève.
