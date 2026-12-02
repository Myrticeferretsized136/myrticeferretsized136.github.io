-- Run with a database admin connection. Fixtures are rolled back.
begin;
do $$
<<saved_builds_test>>
declare
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  owner_session uuid := gen_random_uuid();
  other_session uuid := gen_random_uuid();
  profile_id text := 'p-' || replace(gen_random_uuid()::text, '-', '');
  first_id text := 'b-' || replace(gen_random_uuid()::text, '-', '');
  second_id text := 'b-' || replace(gen_random_uuid()::text, '-', '');
  first_saved text;
  second_saved text;
  previous_update timestamptz;
  player jsonb := '{"uidLastFour":"1234","name":"Saved Builds Test","region":"europe","currentCharacters":["c-10000002","c-10000016"]}';
  first_build jsonb := '{"characterId":"c-10000002","totalCv":184.2,"payload":{"name":"Ayaka","weapon":{"name":"Original weapon"},"level":90}}';
  second_build jsonb := '{"characterId":"c-10000016","totalCv":170.5,"payload":{"name":"Diluc","level":80}}';
begin
  insert into auth.users(id) values(owner_id),(other_id);
  insert into auth.sessions(id,user_id,created_at,updated_at) values
    (owner_session,owner_id,now(),now()),(other_session,other_id,now(),now());

  first_build := first_build || jsonb_build_object('id',first_id);
  second_build := second_build || jsonb_build_object('id',second_id);
  assert public.leyra_save(profile_id,player,jsonb_build_array(first_build,second_build),60);
  update public.leyra_builds set updated_at = now() - interval '1 day' where player_id = saved_builds_test.profile_id;
  previous_update := now() - interval '1 day';

  insert into leyra_private.showcase_owners(profile_id,user_id,last_four) values(profile_id,owner_id,'1234');
  assert public.leyra_saved_change('create',profile_id,first_id,other_id,other_session,'Other owner',true,previous_update)->>'error' = 'ownership_required';
  assert public.leyra_saved_change('create',profile_id,first_id,null,null,'Guest',true,previous_update)->>'error' = 'ownership_required';
  assert public.leyra_saved_change('create',profile_id,first_id,owner_id,owner_session,'UID 712345678',true,previous_update)->>'error' = 'build_name_uid';
  first_saved := public.leyra_saved_change('create',profile_id,first_id,owner_id,owner_session,'Main DPS',false,previous_update)->>'id';
  second_saved := public.leyra_saved_change('create',profile_id,first_id,owner_id,owner_session,'Cryo Team',true,previous_update)->>'id';
  assert first_saved is not null and second_saved is not null and first_saved <> second_saved;
  assert public.leyra_saved_get(first_saved) is null;
  assert public.leyra_saved_get(first_saved,other_id,other_session) is null;
  assert public.leyra_saved_get(first_saved,owner_id,owner_session)->>'savedName' = 'Main DPS';
  assert public.leyra_saved_get(second_saved)->>'savedName' = 'Cryo Team';
  assert jsonb_array_length(public.leyra_saved_list(profile_id)->'builds') = 1;
  assert jsonb_array_length(public.leyra_saved_list(profile_id,owner_id,owner_session)->'builds') = 2;

  player := jsonb_set(player,'{currentCharacters}','["c-10000002"]');
  first_build := jsonb_set(first_build,'{payload,weapon,name}','"New weapon"');
  assert public.leyra_save(profile_id,player,jsonb_build_array(first_build),60);
  assert (select count(*) from public.leyra_builds b where b.player_id = saved_builds_test.profile_id) = 2;
  assert (public.leyra_read('build',second_id)->>'current')::boolean is false;
  assert (public.leyra_read('build',second_id)->>'updatedAt')::timestamptz = previous_update;
  assert public.leyra_read('build',first_id)#>>'{weapon,name}' = 'New weapon';
  assert (public.leyra_read('build',first_id)->>'updatedAt')::timestamptz = now();
  assert public.leyra_saved_get(first_saved,owner_id,owner_session)#>>'{weapon,name}' = 'Original weapon';
  assert (public.leyra_saved_get(second_saved)->>'updatedAt')::timestamptz = previous_update;
  assert public.leyra_saved_change('create',profile_id,first_id,owner_id,owner_session,'Stale',false,previous_update)->>'error' = 'build_changed';

  assert public.leyra_saved_change('rename',profile_id,first_saved,other_id,other_session,'Hijack')->>'error' = 'ownership_required';
  assert public.leyra_saved_change('visibility',profile_id,second_saved,other_id,other_session,null,false)->>'error' = 'ownership_required';
  assert public.leyra_saved_change('delete',profile_id,second_saved,other_id,other_session)->>'error' = 'ownership_required';
  assert public.leyra_saved_change('rename',profile_id,first_saved,owner_id,owner_session,'Boss build')->>'id' = first_saved;
  assert public.leyra_saved_change('visibility',profile_id,first_saved,owner_id,owner_session,null,true)->>'id' = first_saved;
  assert public.leyra_saved_get(first_saved)->>'savedName' = 'Boss build';
  assert public.leyra_saved_change('delete',profile_id,second_saved,owner_id,owner_session)->>'id' = second_saved;
  assert public.leyra_saved_get(second_saved) is null;
  assert not has_table_privilege('authenticated','leyra_private.saved_builds','select');
  assert not has_function_privilege('anon','public.leyra_saved_get(text,uuid,uuid)','execute');

  assert public.leyra_account_change(owner_id,owner_session,'unlink',profile_id) = 'ok';
  assert public.leyra_saved_get(first_saved) is null;
  assert public.leyra_saved_change('delete',profile_id,first_saved,owner_id,owner_session)->>'error' = 'ownership_required';
  insert into leyra_private.showcase_owners(profile_id,user_id,last_four) values(profile_id,other_id,'1234');
  assert public.leyra_saved_get(first_saved,other_id,other_session) is null;
  assert public.leyra_saved_change('delete',profile_id,first_saved,other_id,other_session)->>'error' = 'not_found';

  -- Ownership changes do not transfer a snapshot. Re-verifying the original owner restores access.
  delete from leyra_private.showcase_owners o where o.profile_id = saved_builds_test.profile_id;
  insert into leyra_private.showcase_owners(profile_id,user_id,last_four) values(profile_id,owner_id,'1234');
  assert public.leyra_saved_get(first_saved)->>'savedName' = 'Boss build';
  assert public.leyra_account_change(owner_id,owner_session,'remove',profile_id) = 'ok';
  assert public.leyra_saved_get(first_saved) is null;
  assert not exists(select from leyra_private.saved_builds where id = first_saved);
  assert not public.leyra_save(profile_id,player,jsonb_build_array(first_build),60);

  -- Account deletion without removal preserves automatic builds and cascades user snapshots.
  delete from public.leyra_opt_outs o where o.profile_id = saved_builds_test.profile_id;
  assert public.leyra_save(profile_id,player,jsonb_build_array(first_build),60);
  first_saved := public.leyra_saved_change('create',profile_id,first_id,owner_id,owner_session,'Delete account test',true,now())->>'id';
  assert first_saved is not null;
  assert public.leyra_account_change(owner_id,owner_session,'delete','', '', '', false) = 'ok';
  assert public.leyra_saved_get(first_saved) is null;
  delete from auth.users where id = owner_id;
  assert not exists(select from leyra_private.saved_builds where id = first_saved);
  assert public.leyra_read('build',first_id) is not null;
end;
$$;
rollback;
