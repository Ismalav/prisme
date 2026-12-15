# Comment c'est codé

Prisme est une app [Electron](https://www.electronjs.org) en JavaScript simple : pas de framework ni d'étape de compilation. Ce que tu lis dans `app/` est ce qui tourne.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `app/main.cjs` | Côté système : fenêtre, presse-papiers, code, sauvegardes |
| `app/vault.cjs` | Le coffre : chiffrement, écriture, copies quotidiennes |
| `app/updater.cjs` | Les mises à jour : recherche, téléchargement, vérification |
| `app/updater.ps1` | L'échange des dossiers pendant que l'app est fermée |
| `app/preload.cjs` | Le seul passage entre l'interface et le système |
| `app/ui.js` | L'interface : écrans, formulaires, recherche |
| `app/style.css` | L'apparence. Les couleurs sont en haut du fichier |
| `app/parser.js` | La lecture des messages Discord, et la liste des jeux |
| `app/logos.js` | Les logos, générés par `scripts/make-logos.cjs` |
| `app/verre.jpg` | Le fond en verre, calculé par `scripts/render-glass.cjs` |
| `build/Installer.cmd` | L'installation, livrée dans le zip |
| `scripts/publier.cjs` | Publie une nouvelle version |

## Le trajet d'une action

1. L'interface appelle `call('copy', texte)` dans `ui.js`.
2. `preload.cjs` transmet le nom de l'action et ses paramètres.
3. `main.cjs` cherche l'action dans l'objet `api` et l'exécute. Un nom absent de cet objet est refusé.
4. Le résultat revient sous la forme `{ ok }` ou `{ error }`. Les messages d'erreur affichés sont dans `ERR`, en haut de `ui.js`.

Une fois le coffre ouvert, l'interface garde les comptes en mémoire dans `db` et renvoie le tout à `save` après chaque changement.

## Le chiffrement

```text
comptes        chiffrés par   une clé aléatoire de 256 bits       -> scene.dat
cette clé      chiffrée par   ton code (scrypt, N = 2^17)
                puis par       ta session Windows (DPAPI)          -> cache.dat
```

- **Les comptes** sont chiffrés en AES-256-GCM, qui détecte aussi un fichier modifié ou abîmé.
- **scrypt** rend chaque essai de code lent et gourmand en mémoire. Cela ne suffit pas pour 4 chiffres, d'où la deuxième couche.
- **DPAPI**, utilisée par `safeStorage` d'Electron, lie la clé à la session Windows. `cache.dat` est inutilisable sur un autre PC.
- **Après 5 codes faux**, l'app attend 30 secondes. Ce délai gêne quelqu'un devant l'écran, pas un programme qui lirait les fichiers directement.
- **Sans code**, `cache.dat` contient la clé protégée par Windows seulement.
- **Une sauvegarde exportée** (`.prisme`) contient les comptes et la clé chiffrée par le mot de passe de ce fichier, sans DPAPI, pour s'ouvrir ailleurs. Sa solidité dépend donc de ce mot de passe.

Les fichiers sont écrits à côté puis renommés, pour qu'une coupure de courant ne laisse pas un coffre à moitié écrit.

### Les données, dans `%APPDATA%\Prisme`

| Fichier | Contenu |
| --- | --- |
| `scene.dat` | Les comptes, chiffrés |
| `cache.dat` | La clé, chiffrée |
| `config.json` | Les réglages, en clair, sans rien de secret |
| `archives\` | Une copie chiffrée par jour d'utilisation, 30 au maximum |
| `fond.jpg` | L'image de fond, si tu en as choisi une |

Les noms sont neutres exprès, pour ne pas attirer l'attention. Ce n'est pas une protection : c'est le chiffrement qui protège.

### Les protections de la fenêtre

- L'interface tourne dans un bac à sable, sans accès à Node ni aux fichiers (`sandbox`, `contextIsolation`).
- Les requêtes internet de l'interface sont bloquées (les mises à jour passent par `main.cjs`), et les seuls scripts autorisés sont ceux de l'app.
- `setContentProtection` cache la fenêtre dans les captures et les partages d'écran. Le bouton **En partage** l'active ou la désactive.

## L'import Discord

`parseAccounts(texte)` découpe le texte en blocs (lignes vides, en-têtes de messages), puis lit chaque ligne :

1. un nom de jeu seul devient le jeu des comptes suivants ;
2. une étiquette (`mdp :`, `pseudo :`, `mail :`…) remplit le bon champ ;
3. une paire (`pseudo:motdepasse`, `mail motdepasse`) crée un compte ;
4. un rang, une région ou un état (« ban », « donné à … ») est reconnu ;
5. tout le reste va dans les notes, pour ne rien perdre.

Si un format est mal lu, ajoute un exemple **avec de faux comptes** dans `tests/parser.test.cjs`, puis corrige `app/parser.js` jusqu'à ce que `npm test` passe.

## Ajouter un jeu

1. Dans `app/parser.js`, ajoute une ligne à `GAMES` avec le nom et ses surnoms.
2. Dans `scripts/make-logos.cjs`, associe le nom à une icône de [Simple Icons](https://simpleicons.org), puis lance `node scripts/make-logos.cjs`.

Sans logo, Prisme affiche la première lettre du jeu.

## Refaire le verre

Le fond est un lancer de rayons écrit en WebGL : des rubans de verre dont chaque longueur d'onde est réfractée un peu différemment, ce qui donne les reflets arc-en-ciel.

```powershell
npx electron scripts/render-glass.cjs app/verre.jpg 2400 2600 3
```

Les paramètres sont la largeur, le nombre d'échantillons et la variante. Réduis ensuite l'image à 1240 px de large dans `app/verre-petit.jpg`, utilisée par le bandeau des fiches.

## Les mises à jour

1. Trois secondes après le lancement, puis toutes les 30 minutes, l'app lit la dernière version publiée sur GitHub (`feed` dans `package.json`).
2. Si elle est plus récente, un message propose de l'installer. Rien n'est téléchargé sans ton clic.
3. `updater.cjs` télécharge le zip à côté du dossier installé et compare sa taille et son empreinte SHA-256 à celles données par GitHub. En cas de différence, tout est effacé.
4. L'app se ferme. `updater.ps1` échange l'ancien dossier avec le nouveau, puis relance Prisme. Si l'échange échoue, l'ancienne version est remise.

Les comptes sont dans `%APPDATA%\Prisme`, un autre dossier : la mise à jour n'y touche pas. Si Prisme est lancé depuis un autre endroit que `%LOCALAPPDATA%\Programs\Prisme`, il ouvre seulement la page de téléchargement.

L'empreinte détecte un fichier abîmé ou remplacé en route. Elle ne protège pas si le compte GitHub est piraté : garde la double authentification activée dessus.

En cas de souci, le journal est dans `%TEMP%\prisme-maj\echange.log`.

## Publier une version

1. Enregistre les changements dans git, sur la branche `main`.
2. Écris ce qui change dans un fichier, par exemple `release\notes.md`.
3. Lance `npm run publier -- patch release\notes.md` pour une correction, ou `minor` pour une nouveauté.

La commande lance les tests, construit le zip, change le numéro de version, envoie tout sur GitHub et installe la version sur ce PC. Si un test échoue, rien n'est publié. Il faut [GitHub CLI](https://cli.github.com), connecté au compte du dépôt.
