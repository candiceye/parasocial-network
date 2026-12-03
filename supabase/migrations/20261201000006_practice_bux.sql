-- Explicit administrator practice grants, never a signup or recurring reward.
alter table public.bux_ledger drop constraint bux_ledger_reason_check;
alter table public.bux_ledger add constraint bux_ledger_reason_check
  check(reason in ('undo','billboard','care','daily_check_in','practice_grant'));
