-- This project does not auto-grant new tables to the API roles, so grant exactly what is needed.
-- Row level security still decides which rows each person can see.
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on public.groups, public.profiles, public.habits, public.habit_logs,
  public.assignments, public.push_subscriptions, public.notification_log to service_role;

revoke all on public.groups, public.profiles, public.habits, public.habit_logs, public.assignments,
  public.push_subscriptions, public.notification_log from anon, authenticated;

grant select on public.groups, public.profiles, public.habits, public.habit_logs, public.assignments, public.push_subscriptions to authenticated;
grant update (display_name, pronouns, look, reveal_seen_week) on public.profiles to authenticated;
grant delete on public.push_subscriptions to authenticated;
