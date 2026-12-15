# Comment c'est codé

Prisme est une app [Electron](https://www.electronjs.org) en JavaScript simple : pas de framework ni d'étape de compilation. Ce que tu lis dans `app/` est ce qui tourne.

## Les fichiers

| Fichier | Rôle |
| --- | --- |
| `app/main.cjs` | Côté système : fenêtre, presse-papiers, code, sauvegardes |
| `app/vault.cjs` | Le coffre : chiffrement, écriture, copies quotidiennes |
| `app/preload.cjs` | Le seul passage entre l'interface et le système |
| `app/ui.js` | L'interface : écrans, formulaires, recherche |
| `app/style.css` | L'apparence. Les couleurs sont en haut du fichier |
| `app/parser.js` | La lecture des messages Discord, et la liste des jeux |
| `app/logos.js` | Les logos, générés par `scripts/make-logos.cjs` |
| `app/verre.jpg` | Le fond en verre, calculé par `scripts/render-glass.cjs` |
| `build/Installer.cmd` | L'installation, livrée dans le zip |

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
- Les requêtes internet de l'interface sont bloquées, et les seuls scripts autorisés sont ceux de l'app.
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

## Publier une version

1. Change `version` dans `package.json`.
2. Lance `npm test`, `npm run test:ui`, puis `npm run zip`.
3. Crée une release GitHub avec le zip de `release\<version>\`.
