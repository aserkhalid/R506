# Instructions pour l'IA (TD5)

Fichier d'instructions "local" (cf. cours 5 : *Instructions*). Claude Code le lit
automatiquement quand il travaille dans `TD5/`. Il evite de repeter les memes consignes
dans chaque prompt.

## Contexte
- Cours R506 "Sensibilisation a la programmation multimedia" (BUT3 info).
- Sujets : geolocalisation, cartes (Leaflet), 3D (Three.js), orientation smartphone, IA (ml5.js).
- Le site est publie sur GitHub Pages (HTTPS obligatoire pour camera / GPS / micro).

## Guideline pour coder
1. Un exercice = un dossier `exoN/` avec **un seul** `index.html` autonome (HTML + CSS + JS).
   Exception : le gros projet `projet/` est decoupe en modules ES (`js/*.js`), un fichier par role.
2. Librairies uniquement par CDN, **version figee** (pas de `@latest`) :
   - Leaflet `1.9.4`, Three.js `0.170.0` (importmap, comme le TD3), ml5.js `1.x`.
3. Code simple et lisible, niveau etudiant : pas de framework, pas de build.
4. Commentaires en francais, courts, sans accents (meme style que TD1-TD4).
5. Interface en francais.
6. Toujours prevoir un **mode PC** : si pas de camera / GPS / boussole / micro,
   l'application doit rester testable (souris, clavier, position simulee, image d'exemple).
7. Afficher les erreurs a l'utilisateur (pas seulement dans la console).
8. APIs REST sans cle (Wikipedia, Nominatim) avec `origin=*` pour le CORS.
9. Ne jamais inventer une fonction d'une librairie : verifier dans la doc / tester (MCP navigateur).
10. ml5 + `<video>` : toujours fixer `video.width` / `video.height` (sinon ml5 analyse une image vide).

## Guideline pour ajouter une fonctionnalite
1. Reformuler le besoin en etapes numerotees avant de coder.
2. Modifier le minimum de code, garder ce qui marche.
3. Tester dans le navigateur (preview MCP) : pas d'erreur console, captures d'ecran.
4. Mettre a jour `TD5/README.md` et le lien dans `index.html` a la racine.
5. Un commit par etape, message en francais : `TD5 exoN : ce qui a ete fait`.
