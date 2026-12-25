-- AUTH-API-01B: admin-only app_metadata marker for technical accounts.
-- Provision an unconfirmed account and set app_metadata as an administrator before confirmation.
begin;
do $migration$
declare original text; revised text;
begin
 original:=pg_get_functiondef('diary_private.welcome_resident()'::regprocedure);
 if position('diary_runtime' in original)=0 then
  revised:=replace(original, 'if nullif(new.email,'''') is null', 'if coalesce(new.raw_app_meta_data->>''diary_runtime'','''') = ''true'' then return new; end if; if nullif(new.email,'''') is null');
  if revised=original then raise exception 'AUTH-API-01B welcome trigger changed'; end if;
  execute revised;
 end if;
end $migration$;
commit;
