# Déploiement de QuizMaster V3

La production utilise [idd-quizmaster.vercel.app](https://idd-quizmaster.vercel.app). La Preview de la branche est protégée par l’authentification Vercel. Ouvrir le lien avec un compte autorisé sur le projet. [Preview Vercel](https://quizmaster-git-feature-auth-roles-8d1000-med-amiiine-s-projects.vercel.app) · [Pull Request V3](https://github.com/mohamed-amine-errouidi/quizmaster/pull/2)

## Préparer la Preview

1. Renseigner `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` dans les variables Vercel de la cible **Preview**. Un projet Supabase de QA isolé permet de tester des migrations et des données sans toucher à la production. Le build Angular publie uniquement l’URL et la clé publique dans `assets/runtime-config.json`. Utiliser la clé publique de la cible et reconstruire après chaque modification.
2. Dans Supabase Auth, activer l’inscription par e-mail et la confirmation. Ajouter les chemins exacts `/login` et `/reset-password` sur le domaine stable de Preview, sur l’origine de production et, dans le projet local ou de développement, sur l’origine locale utilisée. Faire le parcours PKCE dans le même navigateur et sur la même origine. Vérifier l’accès aux deux boîtes de test et l’envoi SMTP.
3. Vérifier le projet lié avant d’appliquer les migrations. Activer Supabase Cron avant la migration `20261214000400`. Examiner `supabase migration list --linked` et `supabase db push --dry-run`, puis exécuter `supabase db push` sur le projet de QA identifié. La migration `20261214000600_hold_student_grades_until_release.sql` protège les notes côté serveur. Déployer ensemble cette migration et le frontend qui comprend le reçu de remise sans note. Si la Preview et la production partagent la base, l’application d’une migration à cette base relève de la mise en production.
4. Dans Vercel, vérifier le commit déployé, les logs de compilation, puis recharger directement `/login`, `/reset-password`, `/professor/dashboard` et `/student/exams`. Vérifier également qu’un asset absent retourne 404.

[Redirections Supabase Auth](https://supabase.com/docs/guides/auth/redirect-urls) · [Flux PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) · [CLI Supabase](https://supabase.com/docs/reference/cli/supabase-db-push) · [Vercel Rewrites](https://vercel.com/docs/routing/rewrites)

## Vérifier la base distante

Depuis l’éditeur SQL du projet ciblé avec un compte administrateur, vérifier la migration et le job Cron. Les requêtes sont en lecture seule.

```sql
select version from supabase_migrations.schema_migrations order by version;

select c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in (
  'profiles', 'quizzes', 'questions', 'answers', 'exams',
  'exam_attempts', 'student_answers', 'results', 'exam_violations'
)
order by c.relname;

select tablename, policyname, roles, cmd
from pg_policies where schemaname = 'public' and tablename = 'profiles';

select p.proname, p.prosecdef,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and left(p.proname, 3) = 'qm_'
order by p.proname;

select jobid, jobname, schedule, active
from cron.job where jobname = 'quizmaster-expire-attempts';

select d.status, d.start_time, d.end_time
from cron.job_run_details d
join cron.job j on j.jobid = d.jobid
where j.jobname = 'quizmaster-expire-attempts'
order by d.start_time desc limit 5;
```

Pour tester l’expiration hors navigateur, démarrer une évaluation QA de 30 secondes et noter l’identifiant de la tentative. Fermer le navigateur et attendre un cycle complet après l’échéance. Dans le tableau de bord SQL, vérifier `reason = 'timeout'`, `submitted_at = deadline` et l’existence de la note de cette tentative. Faire cette lecture avant d’ouvrir les résultats. La consultation des résultats déclenche également le traitement des échéances et masquerait un échec du Cron. [Supabase Cron](https://supabase.com/docs/guides/cron)

## Préparer la production

- Vérifier les deux rôles, les e-mails, la session persistante, la publication, l’accès par code, la notation et le Cron sur la Preview. Consigner les résultats dans le [rapport QA](QA_REPORT.md).
- Obtenir l’autorisation explicite de fusion et de déploiement. Vérifier la cible Supabase, l’état des migrations, la sauvegarde disponible et les variables Vercel de **Production**. Appliquer la migration compatible avec le frontend de la version publiée.
- Après déploiement, vérifier le commit servi par le domaine officiel et les routes directes. Rejouer la connexion et un parcours court avec des comptes de test identifiables. En cas d’incident, un redéploiement Vercel rétablit l’artefact choisi. Les migrations PostgreSQL demandent une correction distincte et relue.

La procédure d’attribution d’un rôle professeur se trouve dans le [README](../README.md#comptes-étudiant-et-professeur). Conserver les secrets administratifs, les codes PKCE et les jetons de session hors du dépôt, des rapports et des logs.
