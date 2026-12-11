# TD5 — Programmer avec une IA

Objectif du cours 5 : faire une application fonctionnelle **avec une IA** (ici Claude Code),
en restant le guide : peu de code tapé à la main, l'IA code, débugge et corrige,
et on vérifie tout ce qu'elle fait.

> 🔥 **Gros projet : [Shinobi Cam](projet/README.md)** : signes de mains devant la webcam
> (2 IA ml5 en même temps) ⇒ nuée de corbeaux 3D, boule de feu, foudre, clones, sphère d'énergie, téléportation.

J'ai aussi fait les **3 sujets proposés** dans le cours, chacun autour de géolocalisation + 3D + IA :

| Exo | Sujet du cours | Ce que fait l'appli | IA utilisée |
|---|---|---|---|
| [exo1](exo1/index.html) | Carte interactive IA (ml5.js, vidéo/parole) | Carte Leaflet pilotée **à la main** (webcam) et **à la voix** + lieux Wikipédia | ml5 `handPose`, Web Speech API |
| [exo2](exo2/index.html) | Boussole 3D intelligente (caméra + compas 3D) | Caméra + boussole 3D au sol + lieux Wikipédia dans leur vraie direction + flèche de guidage + vrai soleil | Reconnaissance vocale, calculs géo/astro |
| [exo3](exo3/index.html) | Reconnaissance de lieu 3D (tensor.js/ml5.js) | Photo/caméra ⇒ l'IA reconnaît le **type** de monument ⇒ le GPS + Wikipédia trouvent **lequel** ⇒ fiche + modèle 3D | ml5 `imageClassifier` (MobileNet) |

> Caméra, GPS et micro demandent **HTTPS** : tester sur GitHub Pages (ou `localhost`).
> Chaque exo a un **mode PC** : position simulée, souris, exemples d'images.

---

## Mode d'emploi (téléphone ou PC)

Site : **https://aserkhalid.github.io/R506/** (rubrique TD5). Testé sur téléphone ✅.
Si une ancienne version s'affiche, ajoutez `?v=2` à la fin de l'adresse (cache du navigateur).

**Shinobi Cam** ([projet](projet/index.html))
1. « 📷 Démarrer la caméra » puis autorisez la caméra (ou « Mode démo » sans caméra).
2. Posez le téléphone contre un objet : les **deux mains** doivent être visibles et séparées, à 30-50 cm, bonne lumière.
3. Pour commencer, cochez **Mode facile** (panneau ☰) : 1 sceau = 1 technique. Ensuite enchaînez les vrais combos.
4. Astuce invisibilité : touche `B` (sur PC), sortez de l'image 3 s, le fond est mémorisé.
   Détail des sceaux et combos : [projet/README.md](projet/README.md).

**Exo 1 : carte à la main**
1. « ✋ Activer la main », autorisez la caméra, montrez une main paume vers l'écran.
2. 🖐️ main ouverte : déplacer (la main loin du centre = la carte va dans cette direction) ·
   🤏 pincer : zoom + · ✊ poing : zoom − · ☝️ index : lieux Wikipédia · ✌️ : ma position.
3. « 🎤 Activer la voix » (Chrome) : « va à Paris », « zoom », « satellite »... ou tapez la commande.
4. Si « Aucune main (IA 0 img/s) » s'affiche : l'IA ne tourne pas, rechargez la page.

**Exo 2 : boussole 3D** : « Démarrer », autorisez caméra + position + mouvement (iPhone le demande à part),
pointez le téléphone autour de vous. Touchez une étiquette ⇒ « Me guider ». Sur PC : glissez la souris.

**Exo 3 : reconnaissance de lieu** : caméra, photo, ou un des exemples ; la position vient du GPS
ou d'une ville tapée.

---

## Les 3 façons d'utiliser l'IA (cours) appliquées ici

### 1. Prompting
Chaque exo est parti d'un prompt structuré comme dans le cours :
**Contexte / Besoin / Détails / Format**. Voir [les prompts](#les-prompts-utilisés) plus bas.

### 2. Instructions
Plutôt que de répéter les mêmes consignes à chaque prompt, elles sont dans
[`CLAUDE.md`](CLAUDE.md) (lu automatiquement par Claude Code dans ce dossier) :
- *guideline pour coder* : 1 fichier par exo, librairies CDN avec version figée,
  commentaires en français, mode PC obligatoire, afficher les erreurs...
- *guideline pour ajouter une fonctionnalité* : reformuler en étapes, tester dans le
  navigateur, mettre à jour le README, un commit par étape.

### 3. MCP (Model Context Protocol)
L'IA a utilisé un **serveur MCP navigateur** pour ouvrir les pages, cliquer, taper,
lire la console et faire des captures d'écran. Elle a donc **testé elle-même** son code
au lieu de deviner, et elle a trouvé les bugs ci-dessous.

---

## Comment ça marche

### Exo 1 — Carte pilotée à la main et à la voix
- **Main** : `ml5.handPose` donne 21 points de la main. Un doigt est « levé » si son bout est
  plus loin du poignet que son articulation du milieu. On en déduit 5 gestes :
  🖐️ déplacer (joystick : la paume par rapport au centre de l'image), 🤏 zoom +, ✊ zoom −,
  ☝️ lieux autour, ✌️ ma position. Un geste doit être stable 6 images pour éviter les erreurs.
- **Voix** : `SpeechRecognition` (fr-FR) + petites règles : « va à Nice », « où est la tour Eiffel »
  (géocodage Nominatim), « zoom », « satellite », « nord »... L'appli répond avec `speechSynthesis`.
  Les mêmes commandes marchent au clavier.
- **Données** : articles Wikipédia autour du centre de la carte (API `geosearch`), avec photo.

### Exo 2 — Boussole 3D intelligente
- Vidéo de la caméra arrière derrière un canvas Three.js transparent.
- L'orientation du téléphone (`deviceorientationabsolute`, ou `webkitCompassHeading` sur iPhone)
  est convertie en quaternion pour la caméra 3D, donc on peut regarder **dans toutes les directions**.
- Boussole 3D posée au sol (graduations, N rouge), lieux Wikipédia placés à leur **cap réel**
  (formule du cap initial) et une distance compressée en log pour que tout reste visible.
- Touchez une étiquette pour avoir la fiche, puis « Me guider » : une **flèche 3D** pointe vers la cible
  et une colonne lumineuse marque l'endroit. On peut aussi taper ou dire « guide-moi vers la gare »
  (cherché dans les lieux, sinon Nominatim). Annonce vocale quand on arrive à moins de 30 m.
- Le **soleil** est affiché à sa vraie position (azimut/hauteur calculés à partir de la date et du GPS).

### Exo 3 — Reconnaissance de lieu 3D
MobileNet ne connaît pas « la tour Eiffel », mais il reconnaît des **types** de choses
(`triumphal arch`, `castle`, `beacon`, `suspension bridge`...). L'idée est de **combiner l'IA et le GPS** :
1. MobileNet donne ses 5 meilleures réponses. On les traduit en types de lieux
   (« radio telescope », « crane » ⇒ 🗼 tour, « castle » ⇒ 🏰 château...).
2. On récupère les 50 articles Wikipédia autour de la position.
3. Score pour chaque couple (type, article) : le type apparaît dans le titre ou la description,
   plus la célébrité (longueur de l'article), moins la distance, plus la confiance de l'IA.
   **Le contexte GPS tranche** quand l'IA hésite.
4. Affichage : résumé Wikipédia, photo, et un **modèle 3D procédural** du type de lieu
   (tour en treillis, arc, église, phare clignotant, pont à haubans...) sur un socle qui tourne.

Résultat sur les 5 exemples : **5/5** (tour Eiffel, arc de triomphe, phare de Cordouan,
pont de Normandie, Mont-Saint-Michel), alors que MobileNet seul ne donne jamais le nom du lieu.

---

## Les bugs trouvés par l'IA en testant (MCP navigateur)

C'est la partie « faites-le débugger » du cours : chaque bug a été vu en test, puis corrigé.

| Exo | Problème observé | Cause | Correction |
|---|---|---|---|
| 1 | 40 lieux trouvés mais 10 marqueurs | l'API ne renvoie que 10 coordonnées par défaut | `colimit=max` |
| 1 | un poing était lu comme une pince | dans un poing le pouce touche aussi l'index | pince seulement si l'index est loin de la paume (testé sur de vraies photos de mains) |
| 2 | lettres de la boussole énormes | rayon trop petit | anneau plus grand, étiquettes plus petites |
| 2 | texte d'info jamais mis à jour | mis à jour toutes les 30 images, onglet en arrière-plan | `setInterval` |
| 2 | parfois 0 lieu | requête Wikipédia qui échoue de temps en temps | nouvel essai automatique |
| 3 | Mont-Saint-Michel ⇒ « Hôtel du Mouton Blanc » | mot-clé « hôtel » trop large, puis « (Le Mont-Saint-Michel) » dans les titres | mots-clés corrigés, parenthèses ignorées, bonus de célébrité |
| 3 | la même photo de la tour Eiffel donne « stupa » | MobileNet hésite d'une fois à l'autre | on garde **tous** les types du top 5 et le GPS choisit |
| 1 | « Aucune main » avec la vraie webcam | ml5 lit `video.width`/`video.height`, qui valent 0 par défaut : il analysait une image vide | fixer la taille de la vidéo avant la détection |
| 1, projet | toujours « Aucune main » **sur téléphone** | le moteur par défaut (WebGPU) se charge mais ne trouve rien sur mobile, et il est lent (~4 img/s) | moteur **MediaPipe lite** (42 img/s, marche sur téléphone), secours tfjs + WebGL |
| projet | image figée sur iPhone | une `<video>` en `display:none` n'est plus mise à jour sur iPhone | vidéo gardée « visible » (2 px, transparente) |

---

## Les prompts utilisés

Format du cours : **Contexte / Besoin / Détails / Format**. Les consignes communes sont dans `CLAUDE.md`.

**Prompt de départ**
> Lis tout le PDF du TD5, comprends-le et fais-le. Je veux le maximum : suis les consignes,
> mais sois créatif, et utilise l'IA comme le cours l'explique.

**Exo 1**
> *Contexte* : cours de multimédia, page web Leaflet + ml5.js, publiée sur GitHub Pages.
> *Besoin* : contrôler la carte sans souris : (1) avec la main devant la webcam, (2) à la voix.
> *Détails* : main ouverte = déplacer comme un joystick avec une zone morte, pincer = zoom +,
> poing = zoom −, index = lieux Wikipédia, V = ma position. Geste stable plusieurs images.
> Voix en français : « va à … », « où est … », zoom, directions, satellite/plan. Réponse vocale.
> Les mêmes commandes au clavier.
> *Format* : un seul `index.html`, webcam en miroir avec le squelette de la main dessiné.

**Exo 2**
> *Contexte* : suite du TD4 (caméra + orientation), mais en Three.js.
> *Besoin* : une boussole 3D en réalité augmentée qui montre ce qu'il y a autour de moi.
> *Détails* : (1) boussole au sol avec graduations, (2) lieux Wikipédia à leur vrai cap avec
> la distance, (3) touche une étiquette ⇒ fiche + guidage par flèche 3D, (4) recherche texte/voix
> d'une destination, (5) le soleil à sa vraie position. Android + iPhone + mode PC à la souris.
> *Format* : un seul `index.html`, interface en français.

**Exo 3**
> *Contexte* : ml5.js MobileNet (ImageNet) ne connaît pas les noms des monuments.
> *Besoin* : reconnaître un lieu à partir d'une photo ou de la caméra.
> *Détails* : traduire les classes ImageNet en types de lieux, croiser avec les articles Wikipédia
> autour du GPS, choisir le meilleur avec un score expliqué étape par étape, afficher la fiche
> et un modèle 3D du type de lieu. Prévoir des exemples cliquables pour tester sans se déplacer.
> *Format* : un seul `index.html`, avec un panneau « raisonnement » qui montre chaque étape.

---

## Crédits / APIs
- Cartes : © OpenStreetMap, Esri World Imagery. Géocodage : Nominatim (OSM).
- Données et photos : API Wikipédia (fr), licences des articles et images Wikimedia.
- IA : [ml5.js](https://ml5js.org) 1.2.1 (handPose, MobileNet). 3D : Three.js 0.170.
