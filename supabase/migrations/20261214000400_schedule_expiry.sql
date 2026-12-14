begin;

-- Supabase Cron can be enabled before db push. Otherwise run the documented scheduling statement after enabling it.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('quizmaster-expire-attempts', '* * * * *', 'select quizmaster_private.finalize_due();');
  end if;
end;
$$;
commit;
