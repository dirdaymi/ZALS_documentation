# ZALS AtlasLog — coffre Obsidian sur le web

Version web en lecture seule des **18 notes Markdown** du vault ZALS AtlasLog. L’interface reprend les usages d’Obsidian : explorateur, recherche, propriétés YAML, liens `[[...]]`, plan, rétroliens, graphe, encadrés, tableaux, tâches, code et diagrammes Mermaid.

Les notes sources et le tableau `pilotage/` ne sont ni modifiés ni régénérés par l’application.

## Démarrer localement

Prérequis : **Node.js 20 ou supérieur**.

```bash
npm install
npm run dev
```

Ouvrir <http://localhost:5173> pour le pilotage Jira ou <http://localhost:5173/coffre/> pour le coffre Obsidian. Le serveur local combine Vite et les mêmes handlers d’API que ceux déployés sur Vercel.

```bash
npm test          # vérifications du vault, des liens et de la recherche
npm run build     # build de production + copie de pilotage/ dans dist/
npm run preview   # aperçu du build sur http://localhost:5173
```

## Déployer sur Vercel

1. Placer ce dossier dans un dépôt Git, sans exclure les fichiers Markdown du vault.
2. Importer le dépôt dans Vercel.
3. Conserver les paramètres détectés : **Vite**, commande `npm run build`, dossier de sortie `dist`.
4. Déployer. Aucune variable d’environnement n’est nécessaire.

Le fichier `vercel.json` configure déjà :

- les routes partageables `/note/<dossier>/<note>` et `/graph` ;
- les fonctions serverless `api/notes.js`, `api/note.js` et `api/search.js` ;
- l’inclusion des notes Markdown dans chaque fonction ;
- les en-têtes de cache et de sécurité.

Le tableau de pilotage Jira est disponible à **`/`** et **`/pilotage/`**. Le coffre Obsidian reste accessible à **`/coffre/`**, avec ses notes sous **`/note/...`** et son graphe sous **`/graph`**.

## Utilisation

- `Ctrl/Cmd + P` : ouverture rapide d’une note ;
- `Ctrl/Cmd + Maj + F` : recherche plein texte ;
- `Ctrl/Cmd + E` : lecture / source Markdown ;
- `Ctrl/Cmd + G` : graphe des liens ;
- `Ctrl/Cmd + Maj + P` : impression ou export PDF via le navigateur ;
- `Alt + ←` / `Alt + →` : navigation précédente / suivante.

La recherche ignore les accents et accepte notamment `tag:zals` ou `#zals`. Les liens avec section, par exemple `[[Note#Titre]]`, ouvrent directement la bonne partie de la note.

Le thème, les dossiers repliés, les notes récentes et les cases cochées sont conservés dans le `localStorage` du navigateur. Aucune donnée n’est écrite dans les fichiers du vault.

## Structure utile

```text
api/                 fonctions serverless et lecture sécurisée du vault
src/main.js          navigation, recherche et interface
src/markdown.js      rendu Markdown / Obsidian et Mermaid
src/graph.js         graphe interactif Canvas avec d3-force
src/styles.css       thèmes Obsidian, responsive et impression
scripts/             serveur local et copie du tableau de pilotage
tests/               tests Node du vault et de la recherche
```
