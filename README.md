# Prisme

Range tous tes comptes de jeux au même endroit, chiffrés sur ton PC. Tu colles tes vieux messages Discord, Prisme les trie, et tu copies un identifiant ou un mot de passe en un clic.

![L'accueil de Prisme](docs/accueil.png)

Application Windows, gratuite. Pas de compte à créer, pas de serveur. L'app ne se connecte à internet que pour chercher ses mises à jour sur GitHub, et tu peux couper cette recherche.

## Installer

1. Télécharge `Prisme-…-windows.zip` depuis la [dernière version](https://github.com/Ismalav/prisme/releases/latest).
2. Clic droit sur le zip, puis **Extraire tout**.
3. Dans le dossier extrait, double-clique sur **Installer.cmd**. Prisme s'ajoute au bureau et au menu Démarrer.

Windows peut afficher « Windows a protégé votre ordinateur », car l'app n'a pas de signature payante. Clique sur **Informations complémentaires**, puis **Exécuter quand même**. Si tu préfères ne pas faire confiance au zip, tu peux [construire l'app toi-même](#modifier-lapp).

### La première ouverture

Prisme te demande de choisir un code à 4 chiffres, ou un mot de passe d'au moins 8 caractères, plus solide. Il sera demandé à chaque lancement.

**Si tu l'oublies, personne ne peut rouvrir tes comptes.** Fais une sauvegarde dès que tu as ajouté tes comptes (Réglages, puis Enregistrer une sauvegarde).

![Le choix du code](docs/code.png)

### Mettre à jour, désinstaller

- **Mettre à jour :** quand une nouvelle version sort, Prisme affiche un message. Clique sur **Mettre à jour** : l'app la télécharge, redémarre, et tes comptes sont conservés. Tu peux aussi vérifier toi-même dans les Réglages.
- **Depuis la version 1.5.0 :** elle n'a pas encore ce système. Une dernière fois, ferme Prisme, télécharge la nouvelle version et relance `Installer.cmd`.
- **Désinstaller :** supprime `%LOCALAPPDATA%\Programs\Prisme` et les raccourcis. Pour effacer aussi tes comptes, supprime `%APPDATA%\Prisme`.

## Ce que fait Prisme

- **Importer de Discord.** Colle tes messages tels quels. Prisme reconnaît les jeux, identifiants, mots de passe, mails, rangs, « ban » et « donné à Lucas ». Tu vérifies à côté du message d'origine avant d'ajouter.
- **Copier proprement.** Un clic copie sans espace ni caractère invisible. Le presse-papiers est vidé après 30 secondes.
- **Suivre l'état des comptes.** Disponible, pas dispo, donné (à qui et quand), banni (jusqu'à quand), ne marche plus, à vérifier.
- **Retrouver ce qui manque.** Les comptes sans identifiant ou sans mot de passe sont regroupés dans « À compléter ».
- **Garder l'historique.** L'ancien mot de passe reste disponible quand tu le changes.
- **Choisir si l'app se voit en partage d'écran.** Par défaut, Discord, OBS et les captures ne la voient pas. Le bouton **En partage**, dans le menu de gauche, la rend visible quand tu veux la montrer.

| Une fiche | L'import |
| --- | --- |
| ![Une fiche de compte](docs/fiche.png) | ![L'import depuis Discord](docs/import.png) |

Les comptes de ces images sont inventés.

Raccourcis : `Ctrl+F` pour chercher, `Ctrl+N` pour ajouter, flèches haut et bas pour passer d'un compte à l'autre.

## Sécurité

Les comptes sont chiffrés en AES-256-GCM. Pour les ouvrir, il faut **à la fois** ton code et ta session Windows.

| Situation | Protégé ? |
| --- | --- |
| Quelqu'un copie tes fichiers sur un autre PC | Oui |
| Quelqu'un ouvre Prisme sur ton PC | Oui, il faut le code |
| Tu partages ton écran | Oui, tant que « En partage » indique « caché » |
| Un virus tourne sur ton PC et vise Prisme | **Non.** Il peut lire ce que tu tapes ou copies, et un code à 4 chiffres n'a que 10 000 possibilités |

À savoir aussi :

- Si tu désactives le code dans les Réglages, seule ta session Windows protège tes comptes.
- L'historique du presse-papiers de Windows (`Win+V`) peut garder une trace de ce que tu copies.
- Après l'import, supprime les messages Discord : les mots de passe y sont en clair.
- Les mises à jour viennent des versions publiées sur ce dépôt. Prisme vérifie que le fichier reçu est bien celui publié, mais l'app n'est pas signée : tu fais confiance à ce dépôt.
- Prisme n'a pas été audité par un spécialiste. Pour ta banque ou ton mail principal, utilise un gestionnaire de mots de passe reconnu.

Le détail est dans [Comment c'est codé](docs/FONCTIONNEMENT.md#le-chiffrement).

### Changer de PC

Sur l'ancien PC, va dans Réglages, puis **Enregistrer une sauvegarde**, et choisis un mot de passe pour ce fichier. Sur le nouveau, installe Prisme et clique sur **J'ai déjà une sauvegarde**. Les copies automatiques, elles, ne s'ouvrent que sur le PC d'origine.

## Modifier l'app

Il faut [Node.js](https://nodejs.org) 22 ou plus récent, sur Windows.

```powershell
git clone https://github.com/Ismalav/prisme
cd prisme
npm install
npm start
```

| Commande | Effet |
| --- | --- |
| `npm start` | Lance l'app. Elle utilise tes vrais comptes si Prisme est installé ; pour un coffre d'essai, définis d'abord `$env:PRISME_DATA="$env:TEMP\prisme-dev"` |
| `npm test` | Teste l'import Discord, le chiffrement et les mises à jour |
| `npm run test:ui` | Rejoue tout le parcours dans la vraie app, avec de faux comptes (utilise le presse-papiers) |
| `npm run zip` | Construit l'app et le zip à partager dans `release\` |

[Comment c'est codé](docs/FONCTIONNEMENT.md) explique les fichiers, le chiffrement et les endroits à modifier, par exemple pour ajouter un jeu.

Un bug, une idée ? Ouvre une [issue](https://github.com/Ismalav/prisme/issues). N'y mets jamais de vrai mot de passe : remplace-le par un faux.

## Licence

Code sous [licence MIT](LICENSE). Police [Inter](https://rsms.me/inter/) sous licence OFL. Logos fournis par [Simple Icons](https://simpleicons.org) : ils appartiennent à leurs éditeurs, qui ne sont liés en rien à ce projet.

## À propos

Projet créé par Ismalav. Une IA a aidé à la création de l'application.
