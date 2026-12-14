# QuizMaster V2 — suivi de développement

## Phase 1 — Sécurisation : en cours

- [x] Branche `feature/quizmaster-v2` créée ; fichiers préexistants préservés.
- [x] Échéances résolues dans l'ordre chronologique, avec priorité au chrono global en cas d'égalité.
- [x] Service de stockage séparé, migration de la clé V1 vers V2 après validation, conservation de la clé V1 et blocage des écritures après erreur de lecture.
- [x] Clé de catégorie stable dérivée du nom français pour les anciennes données, avec champ explicite facultatif pour les nouveaux quiz.
- [x] Tests, vérification TypeScript et build de production exécutés.
- [ ] Récupération assistée des données corrompues, gestion des conflits entre onglets et migrations versionnées futures.
- [ ] Séparer complètement les responsabilités du service de quiz et les classements par règles de jeu.

## Phase 2 — Banque : en cours

La banque prédéfinie contient désormais six catégories (Mathématiques, Informatique, Sciences, Culture générale, Logique et Langues), chacune avec trois niveaux de 30 questions : 18 quiz et 540 questions. Le quiz historique `langue-francaise` conserve son identifiant et ses cinq questions, intégrées au niveau Moyen. Dans chaque niveau de Langues, dix questions portent sur chacune des trois langues. Les tests vérifient la structure complète, les traductions, les choix, la sélection entre parties, des calculs scientifiques, les extraits JavaScript et les contraintes logiques. Une revue linguistique et une validation visuelle RTL en navigateur restent souhaitables.

## Phase 3 — Questions dynamiques : en cours

- [x] Sélection d'au plus 10 questions, mélange et conservation de la bonne réponse.
- [x] Priorité aux questions absentes de la partie précédente si la banque est suffisamment grande.
- [x] Générateurs déterministes par catégorie et niveau, avec sélection par seed, quatre exercices générés et six questions statiques pour les quiz compatibles.
- [x] Vérification sur 100 seeds par catégorie et niveau, reprise statique en cas d’erreur et instantané des questions dans les résultats.
- [x] Évitement des identifiants et textes normalisés de la partie précédente.
- [ ] Historique complet des questions déjà jouées et détection des paraphrases ; enrichir le décodage alphabétique et diversifier les contraintes logiques à plusieurs objets.

## Phase 4 — Modes : en cours

- [x] Configuration typée des six ensembles de règles et fonctions pures de score, séries, vies et réponses d’examen, testées séparément.
- [x] Parcours entraînement sans chronomètre, correction et explication immédiates, sans inscription au classement.
- [x] Parcours examen : dix minutes, réponses modifiables, navigation et marquage, confirmation et soumission automatique. Son classement est séparé des anciens classements.
- [x] Survie est relié au jeu : trois vies, chronomètres individuels, progression des niveaux, réserve finie, statistiques et classement séparé.
- [x] Challenge jouable : dix secondes par question, bonus de vitesse et de série, résultats détaillés et classement distinct ; instantané des temps de réponse sauvegardé.
- [x] Chrono global : cinq minutes, +1/−1/0, sans chronomètre individuel, classement séparé et conservation des anciens résultats. Le mode global historique reste disponible avec son ancien barème.
- [x] Sélection par six cartes, résumé du quiz et option historique secondaire.
- [ ] Statistiques complètes, migration et classement distincts pour tous les modes, ainsi que tests fonctionnels en navigateur.

## Phase 5 — Fonctionnalités : en cours

- [x] Langue et thème persistants ; suppression et réorganisation des questions pendant la création.
- [x] Résultats enrichis : décompte, durée, réussite et navigation vers historique et classement.
- [ ] Recherche, gestion complète des quiz et sauvegarde/restauration : hors périmètre de finalisation immédiat.

## Phase 6 — Interface : en cours

Accueil, navigation, cartes, progression et résultats harmonisés ; traductions FR/EN/AR conservées. Validation visuelle responsive, accessibilité et RTL en navigateur à effectuer.

## Phase 7 — Qualité : en cours

- [x] Tests unitaires supplémentaires sur les échéances et la sélection.
- [ ] Tests d'intégration Angular et parcours critiques dans un navigateur ; validation du contenu et documentation finale.

## Audit final

- [x] L’échéance réelle est conservée lors des fins automatiques après suspension ; les anciens résultats restent inchangés.
- [ ] Vérifications manuelles en navigateur : six parcours, stockage, import/export, écrans mobiles, thème sombre et RTL. La modification, duplication et suppression des quiz personnels après création ne sont pas disponibles.

- [x] Classements Classique et Chrono global historique séparés pour les nouvelles parties ; anciennes entrées au mode indéterminé conservées séparément.
