# Ma station de ski

Jeu de gestion d'une station de ski en 3D, dans le navigateur. Choisis ton massif, installe les remontées, trace les pistes, fixe les prix et compose avec la météo.

## Jouer en local

Aucune installation ni compilation : ouvre `index.html`, ou lance `python3 -m http.server` dans le dossier.

## Mettre en ligne avec GitHub Pages

Dans le dépôt : Settings, Pages, « Deploy from a branch », branche `main`, dossier `/ (root)`.

## Fichiers

- `sim.js` : relief, réseau, skieurs, météo, économie (sans affichage, tous les réglages d'équilibre sont en haut du fichier)
- `world.js` : rendu 3D
- `ui.js` : interface, commandes, sauvegarde dans le navigateur
- `three.min.js` : Three.js r160 (licence MIT)

Les `?v=` dans `index.html` évitent que le navigateur garde une ancienne version : change-les quand tu modifies un fichier.
