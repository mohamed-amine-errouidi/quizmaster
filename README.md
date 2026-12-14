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
- Dix-huit quiz prédéfinis totalisant 540 questions : les six catégories disposent chacune de trois niveaux de 30 questions. Chaque niveau de Langues comprend dix questions de français, dix d’anglais et dix d’arabe. Les contenus sont disponibles en français, anglais et arabe. Le sélecteur traduit l'interface et les quiz initiaux ; l'arabe active `dir="rtl"`. Les quiz créés/importés peuvent rester dans leur langue d'origine.
- Un point par bonne réponse ; zéro pour une mauvaise réponse ou une question sans réponse.
- Quinze secondes pour répondre. À expiration, enregistrement d'une absence de réponse et passage automatique à la question suivante. Une réponse sélectionnée est définitive : correction immédiate, puis bouton Suivant. Le chronomètre de la question s'arrête pendant cette correction.
- Mode global historique disponible en option dans l'écran de départ : cinq minutes en parallèle du chronomètre par question. Il continue pendant les corrections et termine immédiatement la partie à expiration. Une pénalité de 1 point est appliquée à expiration, sans score négatif. Les anciens résultats restent inchangés.
- Les délais utilisent l'horloge réelle et se réconcilient au retour d'un onglet inactif. Les réponses arrivant après un délai ne sont pas acceptées.
- Historique des dix dernières parties. Effacer cet historique ne supprime pas les classements.
- Cinq meilleures performances par quiz, triées par score décroissant puis début de partie croissant. Chaque partie demande un pseudo. Une même personne peut avoir plusieurs performances.
- Bonus : chrono global, import/export JSON, transition Angular `animate.enter` entre questions, filtres catégorie/difficulté, mode sombre.
- Présentation responsive à partir de 320 px, styles SCSS par composant, navigation au clavier, correction textuelle en complément des couleurs, respect de la préférence de réduction des animations.

## Données locales

La clé `quizmaster.data.v2` du localStorage contient les quiz personnels, l'historique et les classements ; les données V1 valides sont copiées à la première utilisation, sans effacer la clé d’origine. Les données restent sur le navigateur et l'origine utilisés : elles ne sont pas partagées entre appareils. Une erreur de lecture ou d'écriture du stockage est signalée dans l'interface. Si l'écriture échoue, les changements restent uniquement en mémoire jusqu'au rechargement.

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

## Avancement V2

La branche V2 est en cours de développement : voir [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) pour le suivi précis et les fonctionnalités encore absentes. La banque fournie contient 540 questions dans dix-huit quiz ; les six modes de jeu V2 sont disponibles.

Les données existantes de `quizmaster.data.v1` sont validées puis copiées vers `quizmaster.data.v2` au premier chargement. La clé V1 reste intacte. Si la lecture échoue, les écritures sont bloquées pour éviter d'écraser les données existantes. Le thème et la langue sont mémorisés séparément. Hors Survie, pour les quiz prédéfinis de Mathématiques, Informatique, Sciences et Logique, une partie utilise normalement six questions statiques et quatre générées ; Culture générale, Langues et les quiz personnels conservent une sélection statique. Les réponses sont mélangées et les questions récentes évitées lorsque possible. Si la génération échoue ou produit des éléments invalides, les questions statiques complètent la partie. Les quiz personnels de cinq questions restent compatibles.

### Explications et générateurs

Les 540 questions fournies ont une explication en français, anglais et arabe, affichée dans le récapitulatif. Les quiz personnels sans explication restent compatibles. `src/app/core/question-generators.ts` fournit des exercices déterministes par catégorie et niveau, avec calcul de la réponse et explications trilingues. Une seed renouvelée à chaque partie permet de reproduire une génération en test. Les questions jouées, leurs choix et leurs réponses sont copiés dans le résultat, et ne sont pas recalculés à la consultation. La comparaison des répétitions utilise l’identifiant et le texte français normalisé ; elle ne détecte pas toutes les paraphrases sémantiquement équivalentes. Les anciens résultats restent lisibles. Les générateurs couvrent des familles représentatives : le codage logique utilise actuellement des nombres et non des alphabets, et les contraintes de placement générées restent simples.

### Sources consultées pour la Culture générale

Pour certains faits historiques et patrimoniaux : [médina de Fès](https://whc.unesco.org/en/list/170), [médina de Marrakech](https://whc.unesco.org/en/list/331), [ksar d’Aït-Ben-Haddou](https://whc.unesco.org/en/list/444), [Tombouctou](https://whc.unesco.org/en/list/119/) et [églises de Lalibela](https://whc.unesco.org/en/list/18) (UNESCO) ; [composition du Conseil de sécurité](https://main.un.org/securitycouncil/en/content/current-members) (ONU) ; [indépendance et traité de Fès](https://archive.uneca.org/sites/default/files/PublicationFiles/regionalassesment_northafrica.pdf) (Commission économique des Nations unies pour l’Afrique). Ces références portent sur les sujets indiqués et ne constituent pas une validation externe de chaque question.

### Catégorie Langues

Chaque question indique la langue étudiée indépendamment de la langue de l’interface. Les exemples et les propositions restent dans cette langue ; les consignes et explications sont traduites. Les textes utilisent l’isolation bidirectionnelle pour faciliter la lecture des exemples latins dans une interface arabe. Le quiz historique `langue-francaise` est conservé comme niveau Moyen et ses cinq questions sont incluses dans les dix questions de français. Les quiz personnels antérieurs restent compatibles : la propriété `langueEtudiee` est facultative.

Pour certaines règles grammaticales, les références consultées comprennent [l’Académie française sur le participe passé](https://www.academie-francaise.fr/sites/academie-francaise.fr/files/da_ndeg7_du_5_decembre_2018_de_sabelle_a_savoir.pdf), [le British Council sur le troisième conditionnel](https://learnenglish.britishcouncil.org/free-resources/grammar/b1-b2/conditionals-third-mixed), [Cambridge Grammar sur neither](https://dictionary.cambridge.org/uk/grammar/british-grammar/neither-neither-nor-and...) et [Al Jazeera Learning sur إنّ](https://learning.aljazeera.net/ar/node/19667). Ces sources portent sur les règles indiquées et ne valident pas séparément chaque question.

### Avancement des modes de jeu

En plus du fonctionnement historique, le départ d’un quiz propose l’entraînement (sans chronomètre, avec explication immédiate et sans classement compétitif) et l’examen (dix minutes, réponses modifiables, navigation, marquage et confirmation avant soumission). L’examen est soumis automatiquement à expiration et dispose d’un classement distinct des anciens résultats. Les données historiques conservent leur format et leur classement.

Le mode Challenge est jouable avec 10 secondes par question et un classement distinct. Chaque bonne réponse rapporte 100 points, plus `floor(100 × millisecondes restantes / 10000)` points de rapidité, et 50 points à chaque troisième bonne réponse consécutive. Une erreur ou une expiration interrompt la série. Le maximum théorique sur dix questions est de 2 150 points. Les temps restants et les questions jouées sont enregistrés avec le résultat. Les quiz personnalisés de moins de dix questions conservent leur taille. Le mode Chrono global dispose de cinq minutes, sans limite individuelle : +1 par bonne réponse, −1 par erreur et 0 sans réponse. Les scores négatifs sont possibles et son classement est séparé. L’option globale historique reste disponible avec ses règles antérieures ; les anciens résultats ne sont pas recalculés.

### Mode Survie

Sélectionnez Survie avant le départ. Une partie commence avec trois vies et accorde 15 secondes par question ; une mauvaise réponse ou une expiration retire une vie. Pour une catégorie prédéfinie, les cinq premières questions sont faciles, les cinq suivantes moyennes puis la réserve difficile est utilisée. Les quatre catégories compatibles incluent des questions générées ; Culture générale et Langues utilisent leur banque statique. Les quiz personnels conservent leurs questions et leur difficulté. La partie s’arrête à la troisième vie perdue ou à épuisement, sans répéter de question.

Le résultat conserve la catégorie, les questions effectivement jouées, les réponses, les vies, les statistiques, la durée et le niveau maximal. Le classement Survie est distinct par quiz ; les anciens résultats restent lisibles. Quitter une partie avant sa fin arrête les chronomètres sans enregistrer de résultat, comme dans les autres parcours. Une vérification visuelle en navigateur reste à effectuer.

La sélection avant partie présente six cartes accessibles au clavier, avec règles, durée et score. Le récapitulatif indique la catégorie, le niveau et le nombre prévu de questions ; en Survie, la durée dépend des vies et de la réserve disponible. L’option du chrono historique se trouve sous la carte Classique.

Les résultats distinguent le score propre au mode et le pourcentage de réponses correctes. Ils récapitulent les réponses correctes, incorrectes et absentes, la durée calculée entre les dates enregistrées, les corrections et les statistiques propres au mode. Les boutons donnent accès au catalogue, à l’historique et au classement du quiz.

En cas de suspension du navigateur, les nouvelles parties terminées automatiquement enregistrent la date de leur échéance, et non celle du réveil de l’onglet. Les dates des anciens résultats ne sont pas modifiées. Les quiz personnalisés peuvent être créés, importés et exportés ; leur modification, duplication ou suppression après création ne sont pas disponibles.

Les nouveaux classements Classique et Chrono global historique sont séparés. Les anciennes entrées de classement sans indication de mode restent visibles dans un groupe distinct, avec leurs scores d’origine ; elles ne sont pas attribuées à un mode sur la base d’une supposition.
