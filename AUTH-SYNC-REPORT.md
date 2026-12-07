# TRADEMIND ACADEMY — Correctif authentification / synchronisation / redirections (V1.1)

Travail réalisé sur une copie ; l'archive V1 de référence (TRADEMIND-ACADEMY-WEB-V1-FINAL.zip) n'est pas modifiée.
La capture d'écran mentionnée n'était pas jointe à la demande : l'audit repose sur le code et sur des tests en navigateur réel.

## Problèmes identifiés
1. Inscription : toute erreur renvoyée par le serveur (mot de passe trop courant, e-mail déjà utilisé, limite de tentatives, réponse inattendue) était effacée aussitôt après affichage : l'utilisateur restait à l'étape 2 sans aucun message, comme si le bouton « Créer mon compte » ne faisait rien. Cause : l'initialisation des étapes vidait la zone d'erreur après son remplissage (auth.js).
2. Réponse 200 sans utilisateur (ex. champ anti-robot rempli) : le script plantait sans message.
3. /api/auth/me en erreur 5xx/429 : l'application affichait la page de connexion comme si la session était perdue.
4. Bouton « Créer un compte » du site public : menait à la page de connexion (mode « se connecter »), pas à l'inscription.
5. Session expirée en cours d'usage : aucun message ; l'utilisateur continuait à saisir sans que la synchronisation fonctionne.
6. Déconnexion : le drapeau du mode démo de l'onglet n'était pas retiré.

## Corrections
- auth.js : messages d'erreur serveur visibles à l'étape 2 ; jamais de fausse confirmation (une réponse sans utilisateur est refusée avec un message) ; 5xx/429 sur /me = écran « service indisponible, votre session n'est pas perdue » avec bouton Réessayer ; /login#register (ou ?register=1) ouvre l'inscription ; la déconnexion retire le drapeau démo.
- tmsync.js : sur 401 d'une route de synchronisation, message explicite puis retour à /login ; les données locales du compte sont conservées et renvoyées à la reconnexion.
- Site public : tous les boutons « Créer un compte / Commencer / Découvrir… » pointent vers /login#register ; « Connexion » vers /login.
- tests/launch-checklist.test.mjs : l'assertion du lien principal accepte désormais /login#register en plus de /app (changement volontaire de route).
Fichiers modifiés : products/application/public/auth.js, products/application/public/tmsync.js, products/public-site/index.html, tests/launch-checklist.test.mjs. Ajoutés : tests/ui/ui_account_e2e.py, ce rapport. Aucune modification de Supabase, des paiements, des prix, des abonnements, de la sécurité serveur ni de l'application mobile.

## Mécanismes de synchronisation réellement disponibles (déjà présents, vérifiés)
Serveur = source de vérité (server/sync.mjs), clés par utilisateur, types : trade (champs principaux + extension jusqu'à 7 000 octets), plan, settings (main) ; versions par enregistrement avec verrou optimiste (conflit signalé, pas d'écrasement silencieux) ; quotas ; données démo refusées côté serveur et jamais envoyées côté client ; cache local rattaché au compte (clés préfixées par l'identifiant). Aucune architecture manquante n'a été identifiée pour les trades ; la synchronisation des réglages et des plans existe dans le code mais n'a pas été testée de bout en bout ici.

## Tests exécutés (serveur Node local, navigateur Chromium, comptes de test jetables)
- tests/ui/ui_account_e2e.py : 37 réussis, 0 échoué : création de compte réelle ; redirection vers /app ; connexion ; trade poussé puis retrouvé sur un autre appareil sans doublon ; déconnexion réelle (401) ; actualisation ; cookie de session persistant et état restauré ; /login redirige un utilisateur connecté ; mode démo isolé (aucune écriture de synchro, aucun trade fictif sur le serveur, retour au réel sur un autre appareil) ; compte B sans accès aux données de A (lecture et écriture) ; changement de compte dans le même navigateur ; expiration de session (message, retour à /login, conservation locale, resynchronisation sans doublon) ; erreurs visibles (e-mail existant, mot de passe trop courant, confirmation différente, mauvais identifiants) ; aucune erreur JavaScript.
- npm test : 16 suites, 367 vérifications, 0 échec. npm run build et netlify:check : OK. npm run check : code de sortie 0.

## Limites restantes
- La confirmation d'adresse e-mail n'existe pas dans le service (champ emailVerified présent, aucun flux d'envoi) : aucun parcours de compte « non confirmé » à tester.
- Tests faits sur le serveur Node local ; le déploiement Netlify réel (stockage de production, e-mails, cold starts) n'a pas été testé.
- Votre capture d’écran n’a pas pu être consultée ; si l'étape 2 se bloque encore en production avec un message visible, envoyez-la.
- Pas de test sur navigateur Safari/iOS réel (Chromium uniquement).
