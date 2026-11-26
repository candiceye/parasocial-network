-- Every 10 minutes, call the Vercel cron route (rollover + notifications).
-- The URL and shared secret live in Supabase Vault (not in this repo):
--   select vault.create_secret('<https://.../api/cron>', 'pn_tick_url');
--   select vault.create_secret('<CRON_SECRET>', 'pn_cron_secret');
select cron.unschedule(jobid) from cron.job where jobname = 'pn-tick';
select cron.schedule('pn-tick', '*/10 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'pn_tick_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'pn_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000)
$job$);
