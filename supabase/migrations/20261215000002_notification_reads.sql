-- The 10 minute notification job runs as service_role. It could not read these tables, so locust
-- alerts failed on every run ("permission denied for table locust_swarms") and tomato alerts would too.
grant select on public.locust_swarms, public.town_history, public.tomato_receipts to service_role;
