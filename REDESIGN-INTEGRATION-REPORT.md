# Intégration du redesign « Graphite + Cuivre + Ivoire » — rapport

Source : TRADEMIND-ACADEMY-WEB-UNIFIED-FINAL.zip + patch embarqué dans apply_redesign.py
(le fichier TRADEMIND-WEB-REDESIGN-PATCH.txt n'a pas été fourni ; son contenu est identique à PATCH_DATA du script).

## Fichiers modifiés (13 du patch + netlify-dist régénéré)
products/public-site/assets : trademind-core.css, app-v2.css, app-immersive.css, app-immersive.js, owner-v2.css, owner-future.css, home-v2.css, site-immersive.css, tm-clean.js ; products/public-site/legal.html
products/application/public (application WEB /app) : index.html, refactor.js, architecture.js
Non touchés : server/, netlify/functions/, tests/, supabase, authentification, comptes, paiements, abonnements, logique métier, application mobile.

## Corrections ajoutées par-dessus le patch (défauts du patch)
1. app-v2.css : l'ouverture `@media(max-width:1099px){` avait été supprimée mais pas sa `}` → CSS déséquilibré. Bloc media restauré.
2. app-immersive.css : même problème (media ≥1100px) + règles `.shell{margin-left:248px}` / `.topbar` devenues globales sans rail → marge vide de 248 px. Media restauré, règles dépendantes du rail retirées.
3. index.html : le tiroir mobile restait en `display:none` en ligne → ne s'ouvrait jamais. Ajout de l'affichage dans toggleMobileDrawer.
4. index.html : boutons du tiroir appelaient toggleTheme()/toggleLang() (inexistantes) → remplacés par toggleThemeQuick() et setLang().

## Points d'attention (non modifiés)
- Le patch désactive volontairement le rail latéral #tm-rail (display:none + build() retourne false).
- Textes du tiroir mobile et du journal (état vide, en-têtes de tableau) écrits en français en dur, alors que l'appli est bilingue.
- app-v2.css / owner / home : certains accents cyan (rgba(61,220,151)/#5CC8D7) subsistent dans des règles non couvertes par le patch.

## Vérifications
npm test : 16 suites, 0 échec · npm run build : BUILD_OK · npm run netlify:check : NETLIFY_BUILD_OK · npm run check : OK
Scripts inline d'index.html : syntaxe OK · Chromium headless /app (bureau 1366 px, mobile 390 px) : aucune erreur JS, sidebar/dock corrects, tiroir mobile fonctionnel.
Non testé : parcours authentifié complet, rendu visuel pixel-perfect, déploiement Netlify réel.
