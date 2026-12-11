# 忍 Shinobi Cam — signes de mains IA (gros projet TD5)

Faites des **sceaux** avec vos deux mains devant la webcam, enchaînez-les, et lancez des
techniques en temps réel : disparaître dans une **nuée de corbeaux 3D**, boule de feu,
foudre dans la main, clones d'ombre, sphère d'énergie, téléportation au bout du monde.

👉 [Lancer le projet](index.html) (HTTPS obligatoire pour la caméra : GitHub Pages ou `localhost`).

## Les sceaux (2 mains, bien séparées)

| Sceau | Kanji | Mains |
|---|---|---|
| Tigre | 寅 | ✌️ ✌️ |
| Serpent | 巳 | ✊ ✊ |
| Bélier | 未 | ☝️ ☝️ |
| Oiseau | 酉 | 🖐️ 🖐️ |
| Dragon | 辰 | 🤘 🤘 |
| Chien | 戌 | ✊ 🖐️ |

Un sceau compte quand il est tenu **0,3 s**. La suite est oubliée après 4 s sans sceau.

## Les techniques

| # | Technique | Suite de sceaux | Mode facile | Effet |
|---|---|---|---|---|
| 1 | 烏 Dispersion des corbeaux | Bélier › Serpent › Tigre | Tigre | Le corps se transforme en ~90 corbeaux 3D + plumes, vous devenez **invisible**. Refaire : les corbeaux reviennent et vous reforment. |
| 2 | 火 Grande boule de feu | Serpent › Tigre | Serpent | Souffle de flammes puis boule de feu 3D (shader) qui explose sur l'écran. |
| 3 | 雷 Lame de foudre | Dragon › Chien | Dragon | La foudre crépite dans la main ouverte et la suit. **Fermez le poing** pour frapper. |
| 4 | 影 Clones d'ombre | Tigre › Bélier | Bélier | 4 clones (votre silhouette découpée) vous imitent avec un retard différent. |
| 5 | 渦 Sphère tourbillon | Oiseau › Chien | Oiseau | Sphère 3D + 1500 particules en orbite au-dessus de la main. **Poing** = lancer. |
| 6 | 転 Téléportation | Chien › Oiseau › Tigre | Chien | Vous êtes découpé et posé devant un lieu célèbre (photo Wikipédia) + mini carte du trajet depuis votre GPS. |

Clavier : `1`-`6` techniques · `0`/`Échap` tout annuler · `Espace` frapper/lancer ·
`B` capturer le fond · `S` squelette · `F` mode facile · `H` panneau.

**Astuce invisibilité** : appuyez sur `B`, sortez de l'image 3 s : le fond est mémorisé en entier
et la disparition devient parfaite. Sinon le fond est appris petit à petit quand vous bougez.

## Comment ça marche

```
webcam ─┬─> ml5 handPose (2 mains, 21 points) ─> pose de chaque main ─> sceau ─> suite ─> technique
        └─> ml5 bodySegmentation (silhouette) ─> masque ─┬─> personne découpée (clones, téléportation)
                                                         ├─> fond appris (invisibilité)
                                                         └─> points du corps (départ des corbeaux)
```

- **3 calques** superposés : canvas 2D (vidéo composée en miroir) / Three.js (corbeaux, boule de feu, sphère) / canvas 2D (particules : feu, fumée, plumes, foudre, flash).
- **Pose d'une main** : un doigt est levé si son bout est plus loin du poignet que son articulation du milieu.
- **Combos** : la fin de la suite de sceaux est comparée à chaque technique, la plus longue gagne
  (Bélier › Serpent › Tigre donne les corbeaux, pas la boule de feu Serpent › Tigre).
- **Corbeaux** : modèles low-poly faits en code (corps, tête, bec, yeux rouges, queue, ailes qui battent),
  qui partent des vrais points du corps détectés par l'IA, beaucoup volent **vers la caméra**.
  Retour : chaque corbeau suit une courbe de Bézier vers le centre du corps.
- **Sons** : tous fabriqués avec la Web Audio API (cri de corbeau, battements d'ailes, crépitement de
  la foudre, explosion...), aucun fichier audio.
- **Géolocalisation** : position GPS, coordonnées et photos via l'API Wikipédia, trajet en grand cercle,
  distance par la formule de haversine, mini carte Leaflet satellite.

| Fichier | Rôle |
|---|---|
| `js/main.js` | webcam, boucle IA, composition vidéo, logique des techniques, interface |
| `js/mains.js` | poses, sceaux, techniques, lecteur de combos |
| `js/effets3d.js` | Three.js : corbeaux, boule de feu (shader), sphère (shader + particules) |
| `js/particules.js` | effets 2D : feu, fumée, plumes, étincelles, ondes, foudre fractale |
| `js/sons.js` | bruitages Web Audio |
| `js/teleport.js` | destinations Wikipédia, mini carte, distance |

## Testé par l'IA (MCP navigateur)
- Les 6 techniques en mode démo (captures d'écran), aucune erreur console.
- Les 6 combos + une mauvaise suite + le mode facile : 8/8 corrects, et les poses parasites
  pendant le changement de sceau (150 ms) sont bien ignorées.
- Chaîne complète avec une fausse webcam montrant 2 mains ouvertes : sceau « Oiseau » reconnu.
- Bug trouvé puis corrigé : ml5 lit `video.width`/`video.height` (0 par défaut) ⇒ aucune main détectée.
  Ce bug touchait aussi l'exo 1.
- Bug téléphone : le moteur par défaut de ml5 (WebGPU) ne trouvait aucune main sur mobile ⇒ moteur **MediaPipe lite**
  (10× plus rapide), secours tfjs + WebGL. Sur iPhone la vidéo cachée était figée ⇒ vidéo gardée visible (2 px).
- ✅ Testé sur un vrai téléphone avec de vraies mains : ça marche.

## Utilisation sur téléphone
- Posez le téléphone (caméra avant) contre un objet, les deux mains libres et visibles, à 30-50 cm, bonne lumière.
- Le panneau des techniques est replié : bouton ☰ en haut à droite. Cochez **Mode facile** pour commencer.
- Si une ancienne version s'affiche : ajoutez `?v=2` à la fin de l'adresse.
