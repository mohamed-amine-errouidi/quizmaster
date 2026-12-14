# QuizMaster

Application Angular 21, entièrement côté navigateur, réalisée selon `M234_MiniProjet_Angular.pdf` et les précisions données dans la conversation. Aucun backend, compte utilisateur, service externe ou base de données distante.

## Démarrage

Prérequis : Node.js 24 (ou 22.18+) et npm.

```sh
cd quizmaster
npm install
npm start
```

Ouvrir `http://localhost:4200`. Les dépendances doivent être téléchargées une première fois. Aucun accès Internet n'est nécessaire au fonctionnement une fois l'application servie localement : les traductions, quiz et styles sont inclus dans le projet.

```sh
npm test     # Tests des règles métier et des ressources, sans dépendances externes
npm run check
npm run build
```

Le build Angular est produit dans `dist/quizmaster/browser`. Le servir avec un serveur HTTP configuré pour renvoyer `index.html` pour les routes de l'application. Ne pas ouvrir `index.html` directement en `file://` : les JSON sont chargés par HttpClient.

## Fonctionnement

- Six écrans chargés à la demande : accueil, catalogue, création, passage, résultats et historique.
- Formulaire réactif avec cinq questions initiales, ajout dynamique, quatre choix par question, une bonne réponse et validateurs personnalisés. Un champ composé uniquement d'espaces est invalide.
- Trois quiz initiaux de cinq questions, entièrement disponibles en français, anglais et arabe. Le sélecteur traduit l'interface et les quiz initiaux ; l'arabe active `dir="rtl"`. Les quiz créés/importés peuvent rester dans leur langue d'origine.
- Un point par bonne réponse ; zéro pour une mauvaise réponse ou une question sans réponse.
- Quinze secondes pour répondre. À expiration, enregistrement d'une absence de réponse et passage automatique à la question suivante. Une réponse sélectionnée est définitive : correction immédiate, puis bouton Suivant. Le chronomètre de la question s'arrête pendant cette correction.
- Mode global activé par défaut dans l'écran de départ, désactivable : cinq minutes en parallèle du chronomètre par question. Il continue pendant les corrections et termine immédiatement la partie à expiration. Une pénalité de 1 point est appliquée à expiration, sans score négatif. Les anciens résultats restent inchangés.
- Les délais utilisent l'horloge réelle et se réconcilient au retour d'un onglet inactif. Les réponses arrivant après un délai ne sont pas acceptées.
- Historique des dix dernières parties. Effacer cet historique ne supprime pas les classements.
- Cinq meilleures performances par quiz, triées par score décroissant puis début de partie croissant. Chaque partie demande un pseudo. Une même personne peut avoir plusieurs performances.
- Bonus : chrono global, import/export JSON, transition Angular `animate.enter` entre questions, filtres catégorie/difficulté, mode sombre.
- Présentation responsive à partir de 320 px, styles SCSS par composant, navigation au clavier, correction textuelle en complément des couleurs, respect de la préférence de réduction des animations.

## Données locales

La clé `quizmaster.data.v1` du localStorage contient les quiz personnels, l'historique et les classements. Les données restent sur le navigateur et l'origine utilisés : elles ne sont pas partagées entre appareils. Une erreur de lecture ou d'écriture du stockage est signalée dans l'interface. Si l'écriture échoue, les changements restent uniquement en mémoire jusqu'au rechargement.

Les résultats sauvegardés incluent une copie du quiz pour permettre la consultation depuis l'historique et après rechargement. Quitter une partie avant sa fin ne crée pas de résultat. Le changement de langue ou de thème ne redémarre pas la partie.

## Import/export JSON

Le catalogue exporte l'ensemble des quiz ; la page de départ d'un quiz exporte ce quiz. L'import accepte soit un objet quiz, soit un tableau de quiz au même format que `src/assets/quiz.json`.

```json
{
  "id": "identifiant-du-quiz",
  "titre": "Titre du quiz",
  "categorie": "Catégorie",
  "difficulte": "facile",
  "questions": [
    {
      "id": "q1",
      "enonce": "Texte de la question",
      "choix": ["Choix 1", "Choix 2", "Choix 3", "Choix 4"],
      "bonneReponse": 0
    }
  ]
}
```

L'exemple illustre le schéma d'une question : un fichier importable doit en contenir au moins cinq. Les identifiants de question doivent être uniques dans leur quiz. `difficulte` accepte `facile`, `moyen` ou `difficile`. `bonneReponse` est un entier de 0 à 3. Chaque texte peut être une chaîne ou un objet avec les trois clés `fr`, `en`, `ar`. Le fichier `src/assets/quiz.json` est un exemple complet importable.

Les données sont validées avant toute insertion. L'import attribue de nouveaux identifiants aux quiz pour éviter d'écraser un quiz et son classement existants. Les scores et l'historique ne sont pas exportés : le bonus concerne uniquement les quiz.

## Organisation du code

- `core/quiz-logic.ts` : règles métier testables (score, délais, classement, historique, validation JSON).
- `core/services/quiz.service.ts` : HttpClient, catalogue, persistance et import/export.
- `core/services/timer.service.ts` : chronomètres avec signals, computed et effect ; instance propre à l'écran de passage.
- `core/services/i18n.service.ts` : dictionnaires JSON, langue, direction et dates localisées.
- `core/validators.ts` : validateurs du formulaire.
- `shared/models/quiz.model.ts` : interfaces Quiz, Question, Reponse, Resultat et EntreeClassement.
- `shared/components/` : carte de quiz, barre de progression et sélecteur de langue.
- `features/` : les six écrans.
- `tests/` : tests exécutables avec le runner natif de Node.js.

## Vérification

Les tests couvrent : traductions, validité des quiz initiaux, scoring, réponses absentes, égalités de classement, limite des dix parties, limite du top cinq, persistance après sérialisation, enregistrement unique, imports valides/invalides, délais exacts, onglet inactif, fin de partie et expiration globale avec pénalité.

Le fichier `VALIDATION.txt` indique les contrôles effectivement réalisés et les limites de vérification dans l'environnement de livraison.

## Remise et travail de groupe

L'archive source n'inclut ni `node_modules`, ni rapport, ni vidéo. Le groupe fournit son rapport PDF, sa vidéo et les informations réelles sur les contributions. Les futurs commits doivent correspondre au travail réellement effectué par leurs auteurs ; aucune contribution individuelle n'a été inventée.
