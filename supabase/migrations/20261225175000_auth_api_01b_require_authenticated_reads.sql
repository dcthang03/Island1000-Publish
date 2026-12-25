-- AUTH-API-01B: execute only after the authenticated runtime deploy is live.
begin;
do $guard$
begin
 if not exists(select 1 from auth.users u where u.role='authenticated' and u.email_confirmed_at is not null and u.raw_app_meta_data->>'diary_runtime'='true' and not exists(select 1 from public.island_members m where m.user_id=u.id)) then raise exception 'No confirmed non-resident runtime account'; end if;
end $guard$;
revoke select on table public.islands, public.houses, public.house_models from anon, PUBLIC;
drop policy if exists public_islands on public.islands;
drop policy if exists published_houses on public.houses;
alter policy available_models on public.house_models to authenticated;
revoke execute on function public.icc_runtime(), public.island_clock_runtime(), public.speech_runtime() from anon, PUBLIC;
do $verify$
declare t text; f text;
begin
 foreach t in array array['islands','houses','house_models'] loop
  if not has_table_privilege('authenticated',format('public.%I',t),'SELECT') then raise exception 'Authenticated read missing: %',t; end if;
 end loop;
 foreach f in array array['public.icc_runtime()','public.island_clock_runtime()','public.speech_runtime()'] loop
  if not has_function_privilege('authenticated',f,'EXECUTE') then raise exception 'Authenticated runtime missing: %',f; end if;
 end loop;
 if exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p','v','m','f') and has_any_column_privilege('anon',c.oid,'SELECT')) then raise exception 'Anonymous public-schema SELECT remains'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('anon',p.oid,'EXECUTE')) then raise exception 'Anonymous public-schema RPC remains'; end if;
end $verify$;
notify pgrst, 'reload schema';
commit;
