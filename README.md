# Ma station de ski

Jeu de gestion d'une station de ski en 3D, dans le navigateur. Choisis ton massif, installe les remontées, trace les pistes, fixe les prix et compose avec la météo.

## Jouer en local

Aucune installation ni compilation : ouvre `index.html`, ou lance `python3 -m http.server` dans le dossier.

## Mettre en ligne avec GitHub Pages

Dans le dépôt : Settings, Pages, « Deploy from a branch », branche `main`, dossier `/ (root)`.

## Fichiers

- `sim.js` : relief, réseau, skieurs, météo, économie (sans affichage, tous les réglages d'équilibre sont en haut du fichier)
- `world.js` : rendu 3D
- `scenery.js` : matière de la neige et de la roche, ciel, forêts, bâtiments et remontées
- `skiers.js` : skieurs, surfeurs et passagers des remontées
- `demo.js` : mode spectateur (une saison jouée toute seule) et pilotage automatique d'une partie en cours ; il achète les parcelles voisines, les équipe de remontées et y amène des navettes, puis fonde des villages satellites avec hôtels, résidences et commerces
- `ui.js` : interface, commandes, sauvegarde dans le navigateur
- `three.min.js` : Three.js r160 (licence MIT)

Les `?v=` dans `index.html` évitent que le navigateur garde une ancienne version : change-les quand tu modifies un fichier.

## Relief réel

Le menu « Relief réel » propose 15 domaines connus (fichiers `relief/*.js`) et n'importe quel lieu par ses coordonnées. `relief.js` lit alors les altitudes dans les [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen, hébergées par AWS), directement depuis le navigateur. Seul le relief est réel : ni pistes ni remontées. Ce jeu n'a aucun lien avec les stations citées.

Sources : Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers ; Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich ; liste complète dans le menu du jeu et sur [la page d'attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
