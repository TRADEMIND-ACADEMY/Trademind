# TRADEMIND ACADEMY — Web V1 : rapport de finalisation

Base : projet Web UNIFIED-FINAL + redesign Graphite/Cuivre/Ivoire (voir REDESIGN-INTEGRATION-REPORT.md).

## Fichiers modifiés par rapport à TRADEMIND-ACADEMY-WEB-UNIFIED-FINAL.zip (14)
products/application/public : index.html, architecture.js, refactor.js
products/public-site : index.html, legal.html
products/public-site/assets : app-immersive.css, app-immersive.js, app-v2.css, home-v2.css, owner-future.css, owner-v2.css, site-immersive.css, tm-clean.js, trademind-core.css
Ajoutés : REDESIGN-INTEGRATION-REPORT.md, V1-FINAL-REPORT.md. Non touchés : server/, netlify/, tests/, auth, paiements, prix, abonnements, Supabase, application mobile.

## Fonctionnalités corrigées / ajoutées
- Mobile : hamburger supérieur supprimé ; bouton Menu dans la barre flottante, tiroir (Évolution, Abonnement, Réglages, TradeMind ID) sans doublon avec la barre ; libellés du tiroir bilingues.
- Bureau : sidebar repliable (icônes + intitulés / icônes seules), état mémorisé (localStorage), contenu réajusté sans chevauchement.
- Header : plus bas (≈48 px), plein-largeur sur bureau, adapté mobile.
- Tableau de bord : en tête, capital de départ, solde actuel (réalisé), P&L net, P&L aujourd'hui / 7 j / 30 j, taux de réussite, nombre de trades, 5 trades récents ; calculs existants réutilisés, aucune donnée inventée.
- Journal : une seule représentation rendue (tableau ≥700 px, cartes sinon) au lieu des deux ; rendu progressif (150 lignes + « voir plus ») ; filtres/tris/calculs inchangés.
- Mouvement : prefers-reduced-motion respecté (CSS app + site, animation du graphique).
- Page publique : 6 sections (hero, 3 bénéfices, abonnements, sécurité, FAQ, appel final), navigation compacte, « Créer un compte » + « Connexion », footer légal (conditions, confidentialité, cookies).
- Mode jour : accents bleus résiduels remplacés par le cuivre, texte de marque/plan lisible.

## Tests réellement exécutés
npm test : 15 suites, 357 vérifications, 0 échec · npm run build : BUILD_OK · npm run netlify:check : NETLIFY_BUILD_OK · npm run check : OK
Chromium headless (/app, démo chargée, bureau 1366 px + mobile 390 px) : aucune erreur JS, KPI et trades récents rendus, un seul rendu du journal, sidebar repliable, tiroir mobile ouvert, pas de défilement horizontal. Page publique : aucune erreur JS.

## Points ouverts
- « Capital » et « solde » : l'application ne gère pas de positions ouvertes ; équity = solde réalisé. Pas de valeur distincte inventée (le hero reste « Current Equity »).
- « Créer un compte » mène à /app (fenêtre d'authentification) : pas de mode inscription pré-sélectionné, l'authentification n'étant pas modifiée.
- Les sections publiques supprimées (aperçu, scènes, DAN, démo, à propos, téléchargement mobile) ne sont plus sur la page ; DAN/Leaderboard/Voice Entry restent pour la phase suivante.
- Non testé : parcours authentifié complet, paiements réels, déploiement Netlify réel, rendu pixel-perfect sur appareils réels. Textes du journal encore partiellement en français en dur.
- Couleurs cyan résiduelles possibles dans des écrans secondaires (Owner).

## Mode démo facultatif et isolé (ajout)
- L'ancienne démo écrasait le journal réel et mélangeait démo/réel dans les mêmes clés : supprimée au profit d'un environnement isolé.
- Stockage séparé : dtj_demo_trades / dtj_demo_settings (par compte). Les clés réelles (dtj_trades, dtj_settings) et la sauvegarde IndexedDB ne sont jamais écrites en mode démo (seuls theme et lang sont recopiés).
- Mode actif par onglet (sessionStorage, lié au compte), figé au chargement ; bascule par rechargement. Fermer l'onglet ramène au réel.
- Réglages > Données : « Activer le mode démo » / « Quitter le mode démo », « Effacer mes données démo » (confirmation : seules les données fictives sont supprimées). « Tout supprimer » et « Repartir de zéro » masqués en démo ; « Tout supprimer » redirigé vers l'effacement démo.
- Bandeau visible en démo, état vide avec « Recharger les exemples » / « Quitter ».
- Synchro : mode démo = démo (aucun envoi) ; le serveur refusait déjà les trades démo. DAN reçoit environment=demo|real et le déclare dans son prompt.
- Leaderboard : n'existe pas encore ; les données démo ne sont jamais synchronisées, donc non disponibles côté serveur.
- Tests : tests/demo-env.test.mjs (10, dans npm test) et tests/ui/ui_demo_isolation.py (17, navigateur, à lancer manuellement : serveur sur un port + `python3 tests/ui/ui_demo_isolation.py http://localhost:PORT`).
- Limites : la démo ne débloque pas les fonctions premium (plans inchangés) ; la requête réelle de DAN en démo n'a pas été testée de bout en bout (contexte et prompt testés séparément).

## Vérifications finales (clôture V1)
- npm run check : code de sortie 0 (relevé explicitement).
- Requête DAN réelle en mode démo (compte APEX créé via le vrai flux de facturation, vrai navigateur, vrai serveur, aucune réponse simulée) : la requête /api/dan/chat envoyée par l'interface contenait environment="demo" avec les trades démo. Le serveur a répondu 503 DAN_NOT_CONFIGURED : aucune clé IA n'est configurée et le bac à sable n'a pas d'accès réseau sortant. La réponse réelle du modèle n'a donc PAS pu être observée ; le prompt serveur annonçant des données fictives est couvert par tests/demo-env.test.mjs. À refaire une fois une clé IA ajoutée (Owner → Health).
- Contrôle visuel (bureau 1366 px, mobile 390 px) : bandeau, boutons Effacer/Quitter, carte des réglages et état vide contrôlés. Défaut trouvé et corrigé : la carte d'état vide était dans la zone masquée du tableau de bord (invisible, avec l'écran « Begin Your Journey » et un bouton inopérant à la place) ; elle est maintenant visible et l'écran générique est masqué en démo.
- Données réelles : instantané du stockage réel (trades, réglages) et de la sauvegarde IndexedDB comparé avant/après activation, requête DAN, captures, effacement et sortie : identique. Test d'isolation relancé après la correction : 17/17. npm test : 16 suites, 367 vérifications, 0 échec ; build et netlify:check OK.
