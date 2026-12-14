# QuizMaster

Plateforme éducative Angular 21 et TypeScript 5.9 avec Supabase Auth et PostgreSQL. L’espace professeur gère les quiz, les évaluations et les résultats. L’espace étudiant donne accès aux évaluations publiées, aux notes personnelles et à la banque d’entraînement gratuite pour les comptes connectés. L’interface est disponible en français, anglais et arabe avec prise en charge RTL.

[Guide du professeur](docs/PROFESSOR_GUIDE.md) · [Déploiement](docs/DEPLOYMENT.md) · [Rapport QA](docs/QA_REPORT.md)

## Démarrage local

Prérequis : Node.js 24 ou 22.18+, npm, et l’accès à un projet Supabase de développement.

```sh
npm ci
cp .env.example .env.local
npm start
```

Renseignez `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` dans `.env.local` avec les valeurs publiques de votre projet. Pour une ancienne clé, utilisez `SUPABASE_ANON_KEY`. Le script de configuration crée `src/assets/runtime-config.json` au démarrage et au build. Ce fichier est public et ignoré par Git. L’accueil reste accessible sans configuration Supabase. Angular ne charge aucun fichier sous `src/environments/` pour cette intégration.

Ouvrez `http://127.0.0.1:4200`. Utilisez la même origine pour demander puis ouvrir les liens d’authentification PKCE. `localhost` et `127.0.0.1` ont des stockages et des URL de redirection différents.

## Configuration Supabase

1. Créez un projet de développement. Copiez l’URL et la clé publique depuis **Connect** ou **Settings → API Keys**.
2. Activez **Email**, **Allow new users to sign up** et **Confirm email** dans **Authentication**. Pour des utilisateurs réels, configurez un serveur SMTP et vérifiez les débits d’envoi.
3. Dans **Authentication → URL Configuration**, renseignez le **Site URL** de l’environnement. Ajoutez les URL exactes `http://127.0.0.1:4200/login` et `http://127.0.0.1:4200/reset-password` au projet de développement. Pour chaque domaine Vercel autorisé, ajoutez les mêmes chemins sur son origine HTTPS. Conservez le lien de confirmation Supabase dans les modèles d’e-mail.
4. Activez **Supabase Cron** (`pg_cron`) depuis le tableau de bord avant d’appliquer les migrations.
5. Depuis la racine du dépôt, utilisez la CLI Supabase avec votre propre référence de projet. Exécutez `supabase init` une seule fois si ce dossier ne contient pas encore de configuration. Avec la CLI v2, utilisez `supabase db push` sans l’option `--remote`.

   ```sh
   supabase init
   supabase login
   supabase link VOTRE_REFERENCE_DE_PROJET
   supabase db push --remote --dry-run
   supabase db push --remote
   ```

   Vous pouvez aussi exécuter les scripts `supabase/migrations/` dans l’ordre depuis l’éditeur SQL. Vérifiez ensuite le job `quizmaster-expire-attempts` dans **Integrations → Cron**. Si l’extension a été activée après les migrations, programmez-le avec un compte administrateur.

   ```sql
   select cron.schedule(
     'quizmaster-expire-attempts',
     '* * * * *',
     'select quizmaster_private.finalize_due();'
   );
   ```

   Le job traite les échéances même lorsque les étudiants ont fermé leur navigateur. Les opérations sur une tentative et les écrans de résultats réconcilient aussi les échéances. Le résultat enregistre l’échéance serveur comme heure de remise en cas d’expiration.

[Redirections Supabase Auth](https://supabase.com/docs/guides/auth/redirect-urls) · [CLI Supabase](https://supabase.com/docs/reference/cli/supabase-db-push) · [Supabase Cron](https://supabase.com/docs/guides/cron) · [Clés API](https://supabase.com/docs/guides/api/api-keys)

### Comptes étudiant et professeur

Un étudiant s’inscrit sur `/register` et confirme son adresse. Le déclencheur PostgreSQL crée un profil `student`. Pour créer le premier professeur, inscrivez et confirmez d’abord son compte. Relevez son UUID dans **Authentication → Users**, puis exécutez cette modification depuis l’éditeur SQL administrateur.

```sql
update public.profiles p
set role = 'professor'
from auth.users u
where u.id = p.id
  and p.id = 'UUID_DU_COMPTE_CONFIRME'::uuid
  and u.email_confirmed_at is not null
returning p.id, p.role;
```

Remplacez le texte d’exemple par l’UUID réel. Vérifiez qu’une seule ligne est retournée, puis reconnectez le compte. Les métadonnées fournies à l’inscription servent au nom affiché. Les privilèges proviennent du profil PostgreSQL et des contrôles exécutés par la base à chaque opération.

## Architecture

| Couche | Responsabilités |
| --- | --- |
| Angular | Composants standalone, guards de session et de rôle, routes lazy, signals zoneless, traductions, thème et RTL |
| Auth | `SupabaseService` initialise le SDK en PKCE. `AuthService` vérifie la session et lit le profil authentifié. Le SDK persiste et rafraîchit la session du navigateur |
| PostgreSQL | Les neuf tables utilisent des UUID, des contraintes et RLS. Les API publiques ne lisent directement que le profil du compte courant. Les RPC prévues pour les évaluations contrôlent identité, rôle et propriété |
| Quiz et évaluations | `quizzes`, `questions` et `answers` constituent la bibliothèque du professeur. Une évaluation conserve un instantané versionné par création ou modification en brouillon. Les opérations étudiant livrent des questions filtrées |
| Tentatives | `exam_attempts`, `student_answers`, `results` et `exam_violations` enregistrent la progression, la note et les événements. PostgreSQL verrouille la tentative et garantit une seule remise finale |
| Entraînement local | La banque statique, les générateurs et les anciens modes libres utilisent les règles V2 et le stockage local. Les nouvelles parties et les classements locaux sont associés au compte et au navigateur |

La configuration Angular utilise une clé publique. Ne placez jamais de clé `service_role`, de clé secrète ou de mot de passe PostgreSQL dans Angular, le dépôt ou les variables du build Vercel. Les tokens du SDK restent dans le stockage de la session navigateur, accessible au JavaScript de cette origine. Cette architecture SPA nécessite de protéger l’origine contre les injections de scripts et de réserver les scripts tiers aux besoins vérifiés.

## Évaluations et résultats

1. Dans **Mes quiz**, créez, éditez, importez ou dupliquez un quiz. L’éditeur conserve les autres traductions lorsqu’un texte trilingue est modifié dans la langue d’édition.
2. Créez une évaluation avec un quiz source, un mode, des dates, une durée, un barème et un seuil. Un code à douze caractères est généré si vous l’exigez. Communiquez ce code aux étudiants autorisés. Les quiz de la banque publique peuvent servir de modèles. Prévoyez des questions inédites pour une évaluation dont les réponses doivent rester confidentielles.
3. Publiez l’évaluation. Une publication sans code apparaît dans les listes étudiantes. Une publication avec code apparaît pour les étudiants qui l’ont rejointe. Le serveur valide l’ouverture et fixe l’échéance à la plus proche de la fin programmée et de la durée autorisée.
4. Chaque étudiant dispose d’une tentative par évaluation. Les réponses sont envoyées à chaque sélection. Les modes Examen et Chrono global permettent de revenir à une question. Classique, Entraînement, Challenge et Survie progressent dans l’ordre. Classique et Survie disposent de 15 secondes par question, Challenge de 10 secondes et Survie se termine après trois erreurs ou absences. Le Chrono historique combine un délai par question avec une échéance globale et retire un point à expiration. Les exercices dynamiques restent dans la banque d’entraînement. Les nouvelles évaluations Survie et les brouillons enregistrés à nouveau classent les questions par niveau effectif, de Facile à Difficile. Une question sans niveau déclaré hérite du niveau de son quiz. Les instantanés antérieurs conservent leur ordre. Pour remettre en ordre une évaluation publiée sans tentative, dépubliez-la, enregistrez son brouillon puis republiez-la.
5. Les notes sont attribuées sur le serveur. Chrono global retire le barème d’une bonne réponse pour chaque erreur. Challenge conserve les bonus de rapidité et de série. Le seuil s’applique à la note obtenue rapportée au maximum calculé sur l’ensemble des questions. L’étudiant reçoit une confirmation de remise. Sa note, le nombre de bonnes réponses et le statut de réussite sont publiés avec les corrections après la clôture. Le professeur voit uniquement les participants de ses évaluations, leurs notes, les événements, la moyenne et le taux de réussite. Le CSV neutralise les textes qui pourraient être interprétés comme des formules.
6. Après la fin programmée, le professeur peut publier les notes et les corrections. Un étudiant peut alors consulter uniquement les corrections de sa tentative soumise. Les dates, le mode, le barème et les questions sont verrouillés dès qu’une tentative existe. Dépublier bloque les nouvelles tentatives, tandis que les tentatives ouvertes peuvent être terminées.

### Anti-triche

Le mode Examen publié demande le plein écran avant le départ. Si le navigateur le refuse, l’étudiant peut continuer explicitement en mode fenêtré. L’application surveille la visibilité et la perte de focus, ainsi que les sorties du plein écran après une entrée réussie. Elle regroupe les événements voisins, bloque le copier-coller et le menu contextuel dans la zone d’examen et demande un avertissement de fermeture lorsque le navigateur l’autorise. Les écouteurs sont libérés à la remise ou à la sortie de l’écran.

À partir du premier événement confirmé par le serveur, l’examen affiche un avertissement. Par défaut, le deuxième est le dernier avertissement et le troisième déclenche la remise serveur. Le professeur peut modifier le seuil. Le navigateur regroupe les signaux d’un même épisode, puis conserve son UUID dans une file locale propre au compte et à la tentative jusqu’à l’accusé serveur. La reconnexion ou la réouverture de l’examen permet de rejouer cette file. PostgreSQL compte chaque UUID une seule fois, même lorsque plusieurs épisodes arrivent ensemble, et décide de la remise selon l’état courant et l’échéance serveur. L’heure locale sert uniquement à ordonner la file et n’est pas transmise.

Les réponses déjà acquittées sont restaurées après rechargement. Une réponse encore en attente est retentée tant que la page reste ouverte, puis peut être perdue à la fermeture ou au rechargement. La file des violations survit au rechargement avec le stockage navigateur accessible. Avec le stockage bloqué, elle reste en mémoire jusqu’à la fermeture de la page. Une tentative déjà remise à la reconnexion conserve son résultat et les événements encore en attente sont écartés. Les violations hors ligne n’accélèrent la remise qu’après réception par le serveur, si la tentative est toujours ouverte.

Les navigateurs limitent la détection quand une page est suspendue, fermée ou privée de réseau. Certains dialogues du système et usages multiécrans échappent à l’observation. Les événements sont des signaux à examiner et peuvent manquer ou être déclenchés par le système. Le navigateur ne peut pas verrouiller l’appareil. Pour un contexte plus strict, configurez et distribuez un profil **Safe Exam Browser** sur les appareils pris en charge et validez le flux avec votre établissement. Cette version ne vérifie pas l’identité du client SEB. [Safe Exam Browser](https://safeexambrowser.org/about_overview_en.html)

## Déploiement Vercel

Importez le dépôt en sélectionnant le projet Angular. `vercel.json` fixe la commande `npm run build`, la sortie `dist/quizmaster/browser` et la réécriture des routes vers `index.html`. Dans **Project Settings → Environment Variables**, ajoutez `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` pour les environnements autorisés. Utilisez un projet Supabase distinct pour les previews et ajoutez à son allowlist les origines de test nécessaires. Le build doit être relancé après changement de ces valeurs.

Avant le passage en production, vérifiez le rechargement direct de `/reset-password`, `/professor/dashboard` et `/student/exams`. Validez avec deux comptes réels la confirmation d’e-mail, la réinitialisation depuis le même navigateur, l’accès par code et l’expiration d’une tentative lorsque l’onglet est fermé. [Réécritures Vercel](https://vercel.com/docs/routing/rewrites)

## Vérification

```sh
npm ci
npm run check
npm test
npm run build
for suite in supabase/tests/*.sql; do
  psql "$QUIZMASTER_TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$suite" || exit 1
done
```

Utilisez une base de test après application des migrations. Les scénarios SQL insèrent des comptes de test, vérifient les permissions, l’accès par code, les dates, la notation, l’expiration, les violations et la publication des corrections, puis annulent les écritures.

## Entraînement et fonctions V2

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

Les données historiques restent dans les clés `quizmaster.data.v1` et `quizmaster.data.v2`. Dans **Mes quiz**, **Copier les quiz locaux** valide les données, lit les quiz personnels de cette origine et les copie dans la bibliothèque du professeur. La copie est idempotente par compte et identifiant local. Si la version précédente utilisait une autre origine, ouvrez la nouvelle version sur cette origine avec les redirections correspondantes, ou exportez les quiz depuis l’ancienne version puis importez le fichier JSON. Les anciens historiques et classements restent dans l’archive du navigateur, car l’ancien format ne permet pas de les attribuer à un compte. Les nouvelles parties d’entraînement sont enregistrées sous une clé propre au compte courant. En cas d’erreur de lecture, l’écriture de la clé concernée est bloquée pour préserver les données.

Les résultats sauvegardés incluent une copie du quiz pour permettre la consultation depuis l'historique et après rechargement. Quitter une partie avant sa fin ne crée pas de résultat. Le changement de langue ou de thème ne redémarre pas la partie.

## Import/export JSON

Le professeur peut importer et exporter sa bibliothèque depuis **Mes quiz**. Le catalogue d’entraînement exporte ses quiz publics et locaux, et la page de départ exporte le quiz de pratique. L'import accepte soit un objet quiz, soit un tableau de quiz au même format que `src/assets/quiz.json`.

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

## Tests de la banque V2

Les tests couvrent : traductions, validité des quiz initiaux, scoring, réponses absentes, égalités de classement, limite des dix parties, limite du top cinq, persistance après sérialisation, enregistrement unique, imports valides/invalides, délais exacts, onglet inactif, fin de partie et expiration globale avec pénalité.

Le fichier `VALIDATION.txt` archive les contrôles de la livraison V2.

## Remise et travail de groupe

L'archive source n'inclut ni `node_modules`, ni rapport, ni vidéo. Le groupe fournit son rapport PDF, sa vidéo et les informations réelles sur les contributions. Les futurs commits doivent correspondre au travail réellement effectué par leurs auteurs ; aucune contribution individuelle n'a été inventée.

## Avancement V2

La banque fournie contient 540 questions dans dix-huit quiz. Les règles V2 sont décrites ci-dessous. Le mode Examen de la banque publique sert d’aperçu local pour le professeur. Le suivi de la plateforme et de la branche V2 est détaillé dans [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md).

La migration locale V2 copiait les données V1 après validation. La copie vers Supabase décrite ci-dessus peut lire les deux formats. Le thème et la langue sont mémorisés séparément. Hors Survie, pour les quiz prédéfinis de Mathématiques, Informatique, Sciences et Logique, une partie utilise normalement six questions statiques et quatre générées ; Culture générale, Langues et les quiz personnels conservent une sélection statique. Les réponses sont mélangées et les questions récentes évitées lorsque possible. Si la génération échoue ou produit des éléments invalides, les questions statiques complètent la partie. Les quiz personnels de cinq questions restent compatibles.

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

En cas de suspension du navigateur, les nouvelles parties terminées automatiquement enregistrent la date de leur échéance, et non celle du réveil de l’onglet. Les dates des anciens résultats ne sont pas modifiées. La nouvelle bibliothèque du professeur permet aussi la modification, la duplication et la suppression.

Les nouveaux classements Classique et Chrono global historique sont séparés. Les anciennes entrées de classement sans indication de mode restent visibles dans un groupe distinct, avec leurs scores d’origine ; elles ne sont pas attribuées à un mode sur la base d’une supposition.
