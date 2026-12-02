# Relecture des textes de l'app (2 décembre 2026)

Relecture de l'interface élève comme un élève de 12 ans, après « Passer la
ceinture blanche » (lu « sauter la ceinture »). Écrans parcourus : accueil,
page d'un parcours, fiche, séance, bilan, Explorer, Suivi, Fiches, Réglages,
Révisions, Teste ton niveau, scanner ; plus les textes calculés dans le code.

Chaque ligne : texte actuel, problème, proposition. Rien n'est changé tant que
Nathan n'a pas validé.

## 1. Sens ambigu ou faux (à corriger d'abord)

| Où | Texte actuel | Problème | Proposition |
|---|---|---|---|
| Fiche lue avant une ceinture (`Cours.svelte`) | Commencer l'entraînement | Le bouton lance la ceinture, c'est-à-dire l'épreuve, pas un entraînement. | Commencer les exercices |
| Bilan d'une ceinture (`Bilan.svelte`) | Refaire : ceinture blanche | Tournure de formulaire, pas de phrase. | Refaire la ceinture blanche |
| Bilan d'une ceinture | Voir la carte du parcours | Il n'y a pas de « carte » dans l'app : le bouton ramène à la page du parcours. | Revenir au parcours |
| Bilan, ceinture manquée | Obtenue dès 4 sur 4, puis plus bas : Pour ouvrir la ceinture jaune : au moins 80 % (obtenu 75 %) | Deux seuils différents sur le même écran (4 sur 4 et 80 %). L'élève ne sait pas lequel compte. | Garder seulement le seuil de la ceinture quand les deux reviennent au même (sur 4 questions, 80 % veut dire 4 sur 4). À trancher. |
| Séance, en haut à droite | 0/4, puis 1/4 | Se lit comme « question 0 sur 4 », alors que « Question 1 sur 4 » est juste en dessous. C'est le nombre de réponses correctes. | Retirer la pastille pendant la séance (le score est au bilan), ou écrire « 1 correcte ». |
| Page du parcours, Autres actions, Supprimer | Ses réponses seront effacées. Tes passages terminés sont gardés. | « Ses » : on ne sait pas de qui on parle. | Les réponses de cette tentative seront effacées. Tes passages terminés sont gardés. |
| Teste ton niveau | Repasser le test | « Passer » veut dire sauter dans la séance. | Refaire le test |
| Suivi, objectifs | 2 barrettes sur 2 : ceinture durable | « Ceinture durable » n’est expliqué nulle part. | 2 barrettes sur 2 : ceinture acquise pour de bon (à trancher) |

## 2. Même chose dite de plusieurs façons

| Sujet | Textes actuels | Proposition |
|---|---|---|
| Ajouter sa classe | « Ajouter le lien de ma classe », « Ajouter le dossier de ma classe », « Ajoute ta classe », « Ajoute le dossier de ta classe », Réglages : « Ajouter le dossier », champ « Lien de partage du dossier » | L'élève reçoit un **lien** de son enseignant, il ne connaît pas de « dossier ». Partout : « Ajouter le lien de ma classe », champ « Lien donné par ton enseignant ». Réglages : intertitre « Classes » au lieu de « Dossiers partagés ». |
| Une fois commencée | « tentative » (supprimer la tentative), « passage » (Passages, 1 passage), « séance » (Séances, séance en cours) | Un seul mot côté élève. Proposition : « essai » (supprimer cet essai, 3 essais, essais terminés). À trancher. |
| Nombre de ceintures | Accueil « 0 / 3 ceintures », Suivi « 0 ceinture sur 3 », pastille « 0/3 » à côté | Une seule écriture : « 0 ceinture sur 3 », sans la pastille qui répète. |
| Vérifier une réponse | « Vérifier », « Soumettre », « Soumettre l'exercice », « Soumettre maintenant » | « Soumettre » est un mot de formulaire. « Vérifier » quand la correction suit, « Terminer » quand elle vient à la fin (« Terminer maintenant »). |

## 3. Tutoiement et vouvoiement

| Où | Texte actuel | Proposition |
|---|---|---|
| Réglages, Sauvegarde (lu par les élèves) | « Pour changer d'appareil : exportez une sauvegarde, envoyez le fichier sur le nouvel appareil, puis touchez « Récupérer mes données »… » | Tutoyer comme le reste de l'app : « Pour changer de téléphone : exporte une sauvegarde, envoie le fichier sur le nouveau téléphone, puis touche « Récupérer mes données » à son premier lancement. Pour travailler sur deux appareils : « Ajouter ou restaurer une sauvegarde », puis « Fusionner ». » |
| Réglages, Bibliothèque d'enseignant | vouvoiement | Garder : ce bloc s'adresse aux enseignants. |

## 4. Lu sans problème

Accueil (action proposée, Révisions, chapitres, tuiles), page du parcours
(« Commencer », « Au moins 80 % à la ceinture blanche », « À faire »), fiche
(« À retenir », « Exemple », « À toi », « Voir la première étape »), séance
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
