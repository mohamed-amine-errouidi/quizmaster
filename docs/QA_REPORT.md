# Rapport QA QuizMaster V3

**Date** 14 décembre 2026

**Branche** `feature/auth-roles-anti-cheat`

**Verdict** **NOT READY**. Les parcours authentifiés et le Cron restent à vérifier sur l’environnement hébergé.

## Vérifications pour la livraison

| Contrôle | Résultat | Environnement |
| --- | --- | --- |
| `npm ci`, `npm run check`, `npm test`, `npm run build` | Réussis, 19 fichiers de tests et aucun échec | Local |
| `platform.sql`, `qa_publication.sql`, `qa_survival_levels.sql` | Réussis après migration 006 sur une copie de la base QA et après installation des six migrations sur une nouvelle base locale. RLS, refus des appels étudiants hors rôle, isolation des tentatives, planification, code, barème, échéances, idempotence et visibilité des notes | PostgreSQL 18.7 local, copie d’une base QA avec le schéma Auth GoTrue. Les identités des tests SQL sont des données de test |
| Chromium, GoTrue, PostgREST et SMTP de capture | Parcours d’inscription, de confirmation, de récupération, de connexion et de déconnexion. Redirections par rôle. Création, modification, duplication, suppression et import JSON de quiz. Brouillon, publication, rejet d’un code incorrect et accès avec le code valide. Enregistrement, reprise et échéance conservée. Trois violations, note serveur, reçu étanche et historique étudiant. Participants, détail des violations et export CSV côté professeur | Backend local réel, e-mails capturés localement |
| Firefox et entraînement V2 | Changement natif d’onglet, une seule violation, sortie plein écran et reprise. Parcours Chromium sur dix questions en entraînement, correction immédiate, historique persistant et cloisonné par compte | Backend local réel |
| Interface Chromium | FR, EN et AR avec RTL. Historique à 320, 390, 768 et 1 280 px. Bascule des thèmes et persistance après rechargement. Aucune exception JavaScript sur les pages du parcours testé | Navigateur local |
| Dépendances npm | Aucun avis pour `npm audit --omit=dev`. L’audit complet signale 14 entrées modérées et 1 élevée, toutes dans l’outillage de développement. Le correctif automatique sans changement majeur n’a pas modifié le verrou npm. La mise à niveau majeure de `tar` change les API attendues par les outils de build | Registre npm |
| Production Vercel | HTTP 200 sur la racine et sur `/professor/dashboard`. La réponse HTTP valide uniquement le service du document HTML | Domaine officiel, V2 |
| Preview Vercel | Vercel indique que le déploiement du correctif `0c53c71` a réussi. L’URL directe redirige vers le SSO Vercel en HTTP 302. La page Angular, sa configuration publique et les parcours authentifiés nécessitent un accès autorisé | Build hébergé signalé par l’intégration Vercel |
| Variables et secrets | `.env.local` absent, build local possible sans backend. Les chemins de configuration générés sont ignorés. Aucun fichier de clé privée ou de secrets détecté parmi les fichiers suivis lors du contrôle | Dépôt et build local |
| Supabase Cloud | Auth et Data API répondent HTTP 401 sans clé sur le projet lié | Connectivité HTTP uniquement |
| Configuration Supabase, variables Vercel, logs et Cron distants | À vérifier via les consoles du projet et une tentative QA qui expire après fermeture du navigateur | Environnements hébergés |

## Correctifs de livraison

- **QA-03**. La migration 006 retire la note, le nombre de bonnes réponses et le statut de réussite des réponses API étudiant jusqu’à la clôture et la publication des notes et des corrections. La remise reste visible. Le professeur propriétaire conserve l’accès aux notes et au CSV. Les tests SQL vérifient le reçu, la reprise d’une tentative remise, le rapport professeur, la publication et l’absence d’accès pour un autre étudiant. Les notes déjà calculées sont conservées.
- **QA-04**. La navigation de l’examen annonce l’état de réponse, le marquage et la position courante. Les dictionnaires français, anglais et arabe contiennent les libellés.

Le mode Survie donne un indice sur la performance lorsqu’une troisième erreur écourte la partie. Les questions d’une banque publique peuvent être reconnues. Le navigateur ne contrôle ni les autres appareils ni la transmission de chaque signal de focus. Pour un examen confidentiel, utiliser des questions inédites et un mode sans élimination liée aux réponses.

## Contrôles à compléter sur la Preview

1. Confirmer deux adresses QA identifiables sur la Preview, vérifier la récupération de mot de passe dans le navigateur initiateur, puis appliquer l’attribution administrative au seul compte professeur QA confirmé. Le [README](../README.md#comptes-étudiant-et-professeur) contient la requête ciblée.
2. Exécuter les parcours professeur et étudiant, y compris l’import, la planification, le code, les violations, la remise, la publication autorisée des notes et l’export. Vérifier l’URL stable de la Preview et les routes après rafraîchissement.
3. Vérifier le job `quizmaster-expire-attempts` et le résultat d’une tentative fermée selon [la procédure de déploiement](DEPLOYMENT.md#vérifier-la-base-distante).
4. Vérifier les variables Vercel, la présence des redirections exactes et la migration 006 sur une cible QA isolée. La configuration hébergée communiquée indique cinq migrations appliquées. Le correctif SQL figure dans cette branche et reste à appliquer à l’environnement distant.
5. Après validation de la Preview et autorisation explicite, fusionner la PR et vérifier V3 sur le domaine officiel.

[PR brouillon nº 2](https://github.com/mohamed-amine-errouidi/quizmaster/pull/2) · [Preview Vercel](https://quizmaster-git-feature-auth-roles-8d1000-med-amiiine-s-projects.vercel.app) · [Build Vercel du correctif](https://vercel.com/med-amiiine-s-projects/quizmaster/5JMLRnTDP8qrTCZeWuJrrzLZmi3u) · [Domaine officiel](https://idd-quizmaster.vercel.app)

## Historique de l’audit local

Les résultats ci-dessous documentent les campagnes antérieures. Ils restent des preuves locales et reflètent le comportement de la version testée à leur date.

## Contre-test des corrections du 14 décembre 2026

| ID | Cause et correction | Résultat vérifié |
| --- | --- | --- |
| QA-01 | Le serveur fusionnait les livraisons proches selon son horloge et le navigateur gardait les épisodes en mémoire. Le regroupement des signaux est effectué dans le navigateur avant l’attribution de l’UUID. La file locale, isolée par compte et tentative, conserve chaque UUID jusqu’à l’accusé serveur. PostgreSQL utilise l’unicité `(attempt_id, event_id)` et verrouille la tentative lors du comptage et de la remise. | Chrome `159.0.8154.58` et Firefox `162.0`, GoTrue `v2.184.0`, PostgREST `v13.0.7`, PostgreSQL `18.7`. En Chrome, trois sorties natives du plein écran pendant la coupure réseau du navigateur. En Firefox, trois changements d’onglet natifs pendant une interruption de transport simulée devant le vrai PostgREST. Dans les deux cas, les trois UUID ont survécu à l’actualisation. Après rétablissement du transport, le premier événement a été validé en base puis son accusé de réception a été perdu volontairement. Le navigateur a renvoyé le même UUID, PostgreSQL a compté exactement trois violations, et la tentative a été remise automatiquement sans changer son échéance. |
| QA-02 | Un niveau absent était placé dans la dernière catégorie. La création et l’enregistrement du brouillon Survie résolvent désormais le niveau à partir de la question ou de son quiz, puis trient l’instantané en conservant l’ordre de saisie au sein de chaque niveau. | Une Survie publiée a été jouée entièrement dans Chrome et Firefox sur le backend réel. Les trois questions faciles, dont deux par héritage, sont arrivées avant la moyenne puis la difficile. Le test SQL couvre aussi l’édition d’un brouillon, l’héritage d’un niveau moyen et la conservation de l’ordre en Classique. |

**Contrôles relancés** `npm run check`, `npm test` (19 fichiers, 0 échec) et `npm run build` ont réussi. La [migration incrémentale](../supabase/migrations/20261214000500_replay_exam_violations_and_resolve_survival_levels.sql) a été appliquée au backend local. Les trois scénarios SQL ont réussi, dont [la suite de régression Survie et seuil configurable](../supabase/tests/qa_survival_levels.sql). Les requêtes réelles GoTrue et PostgREST ont de nouveau confirmé que les métadonnées ne changent pas le rôle PostgreSQL et que les accès directs interdits restent refusés.

**Limites vérifiées** Après expiration ou remise, le serveur garde la décision déjà enregistrée. Une coupure peut donc retarder l’application du seuil jusqu’au retour du réseau. La file dépend du stockage local disponible dans ce navigateur et peut être perdue après effacement du stockage ou à la fermeture lorsque seul le secours en mémoire est disponible. Un navigateur contrôlé par l’étudiant peut supprimer, empêcher ou fabriquer des signaux. Les UUID rendent les requêtes idempotentes, et PostgreSQL fixe l’heure de réception, le seuil et l’échéance. Les évaluations Survie déjà enregistrées conservent leur instantané. Une évaluation sans tentative peut être dépubliée, enregistrée à nouveau puis republiée pour reconstruire cet instantané.

Le reste du rapport conserve les éléments de preuve de l’audit initial.

## Environnements et preuves

| Environnement | Éléments vérifiés | Portée |
| --- | --- | --- |
| Analyse de code et tests Node.js | Angular 21, TypeScript, règles des modes, chronomètre, ressources, traduction, redirections et dédoublonnage | Résultats unitaires et structurels |
| Chrome avec API simulée | SDK côté navigateur, inscription, récupération PKCE, guards, reprise, plein écran et réaction à la troisième violation | Contrats HTTP et réponses de test injectés |
| Backend Supabase local réel | GoTrue `v2.184.0`, PostgREST `v13.0.7` et PostgreSQL `18.7`, quatre migrations QuizMaster, SMTP local de capture | JWT Auth réels, schéma Auth initialisé par GoTrue, exécution réelle des RPC et des politiques RLS. Un proxy local reproduisait les chemins HTTP et servait le build Angular |
| Navigateurs sur le backend réel | Chrome `159.0.8154.58` et Firefox `162.0` en mode headless, avec comptes de test | Tests fonctionnels locaux. Les interfaces système et les appareils physiques restent hors couverture |
| Supabase Cloud et Vercel | Aucun test exécuté | Configuration hébergée, délivrabilité des e-mails, réécriture Vercel et exécution effective de Cron à vérifier en préproduction |

## Vérifications automatisées

| Commande ou test | Résultat |
| --- | --- |
| `npm run check` | Réussi |
| `npm test` | 18 fichiers de tests réussis, 0 échec |
| `npm run build` | Réussi, compilation de production Angular |
| `git diff --check` | Réussi |
| `npm test` sur une copie temporaire de V2 | 17 fichiers de tests réussis, 0 échec |
| [`platform.sql`](../supabase/tests/platform.sql) | Réussi sur PostgreSQL avec le schéma Auth réel de GoTrue |
| [`qa_publication.sql`](../supabase/tests/qa_publication.sql) | Réussi. Ajoute la révocation des RPC pour `anon`, l’isolement d’un second professeur, le brouillon, la dépublication en cours de tentative, le verrouillage après démarrage, le refus de publier les corrections avant clôture et la note négative en Chrono global |

Les suites SQL s’exécutent avec `psql -X -v ON_ERROR_STOP=1 -f CHEMIN_DU_TEST` sur une base de test migrée. Ils annulent leurs écritures via `ROLLBACK`.

## Scénarios fonctionnels

| Scénario | Résultat | Preuve et limite |
| --- | --- | --- |
| Inscription, e-mail et connexion | **Réussi** | Avec GoTrue, refus de connexion avant confirmation, réception du message dans le SMTP local, confirmation PKCE, apparition du profil étudiant et connexion réussie. Chrome simulé et réel |
| Mot de passe oublié et déconnexion | **Réussi** | E-mail local de récupération, changement en PKCE, connexion avec le nouveau mot de passe et sortie vers la connexion |
| Séparation des rôles et routes directes | **Réussi** | Routes privées protégées pour un visiteur anonyme. Un étudiant est renvoyé vers son espace depuis une route professeur et depuis `/creer`. Un professeur est renvoyé vers son espace depuis une route étudiant. Les anciennes routes catalogue, passage, résultats et historique exigent une session |
| Élévation de privilèges | **Réussi** | Les métadonnées modifiables dans GoTrue laissent le rôle PostgreSQL à `student`. La modification directe du rôle et une RPC professeur avec un JWT étudiant sont refusées par PostgREST. Les tests SQL couvrent aussi le second professeur et un compte non confirmé |
| RLS et accès directs | **Réussi** | RLS présente sur les neuf tables. La lecture authentifiée de `profiles` renvoie uniquement le profil courant. Les appels anonymes et les lectures directes étudiant des tables de réponses, résultats et violations sont refusés |
| Création, code et publication | **Réussi** | Chrome sur la Data API réelle, import du quiz, création d’un brouillon, publication, code et arrivée sur l’examen. SQL, refus d’un démarrage en avance, refus avant publication ou sans code, dépublication fermant les nouvelles entrées et reprise autorisée pour la tentative déjà ouverte |
| Passage, enregistrement et rechargement | **Réussi** | Les réponses enregistrées sont restaurées et l’identifiant et l’échéance restent identiques après actualisation. Vérifié avec Chrome et Firefox sur le backend réel |
| Changement d’onglet | **Réussi** | Chrome a enregistré `hidden` en base au changement d’onglet. Firefox a produit la séquence native `hidden → visible` et une seule violation lors du changement. Dans ce dernier parcours, la sortie plein écran concomitante a fourni le type enregistré |
| Sortie plein écran | **Réussi** | Entrée en plein écran sur interaction utilisateur, sortie via l’API native et réception de l’événement dans Chrome et Firefox. Persistance vérifiée sur PostgreSQL |
| Troisième violation | **Réussi en ligne** | Avertissements, trois lignes en base, remise automatique et motif `violations`. PostgreSQL confirme aussi l’idempotence de la remise. Une anomalie de reprise réseau est documentée plus bas |
| Expiration | **Réussi avec page ouverte** | Examen de 30 secondes joué en temps réel avec Chrome. Le serveur a enregistré `submitted_at = deadline`. Le test SQL exécute le worker d’expiration et confirme son idempotence. L’exécution périodique via `pg_cron` reste à vérifier |
| Confidentialité des bonnes réponses | **Réussi pour les données directes** | Absence des clés `bonneReponse` et `explication` dans le véritable payload étudiant. Le code d’accès est absent du payload de tentative. Corrections indisponibles avant clôture et publication, puis accessibles au seul titulaire d’une tentative soumise. Risque d’inférence à partir du score détaillé ci-dessous |
| Calcul des notes | **Réussi** | Une bonne réponse à quatre points sur cinq questions donne `4 / 20` et atteint le seuil de 20 %. Le test SQL confirme `−4 / 20` en Chrono global pour une réponse incorrecte. Le barème et la finalisation sont calculés par PostgreSQL |
| Historique et résultats | **Réussi** | Résultats et historique personnel affichés après remise. Les assertions SQL interdisent la lecture d’une tentative ou des corrections d’un autre étudiant et filtrent les rapports par professeur. L’export CSV est téléchargé et vérifié dans Chrome avec des notes réelles |
| Responsive et FR/EN/AR | **Réussi sur les écrans échantillonnés** | Chrome, absence de débordement horizontal sur l’historique à 320, 390, 768 et 1280 px dans les trois langues. Attributs `lang` et `dir` vérifiés. Les tests des dictionnaires contrôlent les clés et les paramètres interpolés. Firefox valide également les trois langues et le RTL sur une fenêtre de largeur mobile. La relecture linguistique et les appareils physiques restent hors couverture |
| Régressions V2 | **Réussi pour la suite de référence** | Les 17 fichiers V2 passent sur l’archive de référence et leurs scénarios sont toujours couverts en V3. La banque de questions, le moteur de jeu, les générateurs, les règles de mode et le service de chronomètre local sont identiques dans cette comparaison. Un entraînement complet de dix questions dans Chrome a confirmé la correction immédiate, l’absence de chronomètre et la restauration de l’historique local par compte après rechargement. Le regroupement des anciennes données locales dans une archive et la protection de l’ancienne navigation sont des changements attendus en V3 |

## Constats de l’audit initial et recommandations

| ID | Gravité | Constat | Correction recommandée |
| --- | --- | --- | --- |
| QA-01 | **Élevée**, corrigée et contre-testée | **Violations distinctes fusionnées à la reconnexion.** Les événements en attente sont envoyés successivement depuis le navigateur. PostgreSQL dédoublonne ensuite selon leur heure de réception. Trois événements déjà distincts, reçus à la suite dans la fenêtre de 1 200 ms, laissent une seule violation et une tentative ouverte. Observation reproduite dans PostgreSQL avec trois identifiants distincts et une livraison groupée. [File cliente](../src/app/features/student/exam.component.ts#L194), [règle serveur](../supabase/migrations/20261214000300_attempts_and_results.sql#L178). | Unifier le regroupement autour d’un identifiant stable attribué à chaque épisode. Conserver côté serveur l’idempotence par identifiant et la limite de fréquence adaptée à la télémétrie navigateur. Ajouter un test de rétablissement réseau avec trois épisodes distincts et un test d’un seul épisode déclenchant plusieurs signaux |
| QA-02 | **Moyenne**, corrigée et contre-testée | **Ordre des niveaux incorrect en Survie publiée.** L’éditeur propose « Même niveau que le quiz », mais le tri range les questions sans niveau explicite dans sa dernière catégorie. Sur PostgreSQL, pour un quiz facile, une question de niveau moyen explicite apparaît avant deux questions qui héritent du niveau facile. [Tri de l’instantané](../supabase/migrations/20261214000200_quizzes_and_exams.sql#L135). | Calculer le niveau effectif de chaque question avant la création de l’instantané. Trier et afficher ce niveau. Ajouter un scénario SQL mêlant des niveaux hérités et explicites |
| QA-03 | **Moyenne, risque de confidentialité** | **La note immédiate permet des inférences avant publication des corrections.** Le résultat dévoile la note et le nombre de bonnes réponses dès la remise, même quand la correction est protégée. Une note sur une réponse isolée peut révéler sa justesse. Constat établi par revue de la réponse serveur et par l’affichage réel de `4 / 20` alors que les corrections restent indisponibles. [État renvoyé à l’élève](../supabase/migrations/20261214000300_attempts_and_results.sql#L90). | Pour les examens confidentiels, dissocier le reçu de remise de la publication du score et du décompte de bonnes réponses. Choisir avec l’équipe pédagogique la date de publication des notes |
| QA-04 | **Faible, accessibilité** | **Statut “répondu” absent du libellé accessible dans la navigation d’examen.** Le pictogramme est masqué aux lecteurs d’écran et le libellé ajoute uniquement l’état « marquée ». Constat par inspection du template, sans essai avec un lecteur d’écran physique. [Navigation](../src/app/features/student/exam.component.html#L46). | Ajouter les états « répondu » et « sans réponse » aux libellés FR, EN et AR. Vérifier l’arbre d’accessibilité et le parcours clavier avec NVDA ou Orca |

## Points ouverts lors de l’audit initial

- Décider de la politique de publication des notes pour QA-03.
- Vérifier dans un projet Supabase de préproduction la délivrabilité, les URL de retour et la planification `quizmaster-expire-attempts`. Faire expirer une tentative après fermeture de tous les onglets, puis comparer l’heure de remise à l’échéance stockée.
- Vérifier les routes d’authentification et les URL privées après rechargement sur une preview Vercel. Contrôler le plein écran, le changement d’onglet et les dialogues de fermeture en mode graphique sur les navigateurs et appareils effectivement utilisés.
- Références de l’audit des permissions et des limites navigateur. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Fonctions Supabase](https://supabase.com/docs/guides/database/functions) · [MDN Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API)
