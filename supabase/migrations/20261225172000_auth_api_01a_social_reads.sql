-- AUTH-API-01A: logged-in access only for resident/social data and browser lighting.
-- Keep bootstrap map/runtime grants until Render has an authenticated service client.
begin;
revoke select on table public.comments, public.island_events, public.posts, public.profiles, public.post_stars from anon, PUBLIC;
revoke select (island_id, post_id) on public.post_stars from anon, PUBLIC;
alter policy visible_comments on public.comments to authenticated;
alter policy visible_star_counts on public.post_stars to authenticated;
drop policy if exists public_history on public.island_events;
drop policy if exists public_wall on public.posts;
drop policy if exists public_profiles on public.profiles;
revoke execute on function public.community_read(uuid,text,uuid,timestamptz,uuid), public.icc_light_sources_read(uuid), public.icc_night_lighting_read(uuid) from anon, PUBLIC;
do $$
declare t text; f text;
begin
 foreach t in array array['comments','island_events','posts','profiles','post_stars'] loop
  if has_any_column_privilege('anon',format('public.%I',t),'SELECT') or not has_any_column_privilege('authenticated',format('public.%I',t),'SELECT') then
   raise exception 'AUTH-API-01A table grant assertion failed: %',t;
  end if;
 end loop;
 foreach f in array array['public.community_read(uuid,text,uuid,timestamptz,uuid)','public.icc_light_sources_read(uuid)','public.icc_night_lighting_read(uuid)'] loop
  if has_function_privilege('anon',f,'EXECUTE') or not has_function_privilege('authenticated',f,'EXECUTE') then
   raise exception 'AUTH-API-01A RPC grant assertion failed: %',f;
  end if;
 end loop;
end $$;
notify pgrst, 'reload schema';
commit;
