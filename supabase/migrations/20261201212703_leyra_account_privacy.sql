create table leyra_private.showcase_owners (
  profile_id text primary key check (profile_id ~ '^p-[a-f0-9]{32}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  last_four text not null check (last_four ~ '^[0-9]{4}$')
);
create index showcase_owners_user_idx on leyra_private.showcase_owners(user_id);

create table leyra_private.ownership_challenges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  profile_id text not null check (profile_id ~ '^p-[a-f0-9]{32}$'),
  proof_hash text not null,
  expires_at timestamptz not null default (now() + interval '30 minutes')
);
create index ownership_challenges_expiry on leyra_private.ownership_challenges(expires_at);

create table leyra_private.account_deletions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  remove_showcases boolean not null
);

alter table leyra_private.showcase_owners enable row level security;
alter table leyra_private.ownership_challenges enable row level security;
alter table leyra_private.account_deletions enable row level security;
revoke all on leyra_private.showcase_owners, leyra_private.ownership_challenges,
  leyra_private.account_deletions from public, anon, authenticated;
grant select, insert, update, delete on leyra_private.showcase_owners,
  leyra_private.ownership_challenges, leyra_private.account_deletions to service_role;

grant usage on schema auth to service_role;
grant select(id, user_id, created_at, not_after) on auth.sessions to service_role;

create function leyra_private.session_created(p_user uuid, p_session uuid)
returns timestamptz language sql stable set search_path = '' as $$
  select created_at from auth.sessions
  where id = p_session and user_id = p_user and (not_after is null or not_after > now());
$$;
revoke all on function leyra_private.session_created(uuid,uuid) from public, anon, authenticated;
grant execute on function leyra_private.session_created(uuid,uuid) to service_role;

create function public.leyra_account_state(p_user uuid, p_session uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'recent', leyra_private.session_created(p_user, p_session) > now() - interval '10 minutes',
    'deletionPending', exists(select from leyra_private.account_deletions where user_id = p_user),
    'owned', coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.profile_id, 'uidLastFour', o.last_four, 'name', p.display_name,
      'removed', x.profile_id is not null, 'removedAt', x.approved_at, 'published', p.id is not null) order by o.profile_id)
      from leyra_private.showcase_owners o
      left join public.leyra_profiles p on p.id = o.profile_id
      left join public.leyra_opt_outs x on x.profile_id = o.profile_id
      where o.user_id = p_user), '[]'::jsonb)
  ) where leyra_private.session_created(p_user, p_session) is not null;
$$;

create function public.leyra_account_change(p_user uuid, p_session uuid, p_action text, p_id text default '',
  p_hash text default '', p_last_four text default '', p_remove boolean default false)
returns text language plpgsql set search_path = '' as $$
declare
  signed_at timestamptz;
  owned_id text;
begin
  perform pg_advisory_xact_lock(hashtextextended('leyra-account:' || p_user::text, 0));
  signed_at := leyra_private.session_created(p_user, p_session);
  if signed_at is null then return 'authentication_required'; end if;

  if p_action = 'delete' then
    if signed_at <= now() - interval '10 minutes' then return 'recent_auth_required'; end if;
    insert into leyra_private.account_deletions(user_id, remove_showcases) values(p_user,p_remove)
      on conflict (user_id) do nothing;
    if (select remove_showcases from leyra_private.account_deletions where user_id = p_user) then
      for owned_id in select profile_id from leyra_private.showcase_owners where user_id = p_user order by profile_id loop
        perform public.leyra_approve_removal(owned_id);
      end loop;
    end if;
    return 'ok';
  end if;

  if exists(select from leyra_private.account_deletions where user_id = p_user) then return 'deletion_pending'; end if;
  if p_action = 'challenge' then
    insert into leyra_private.ownership_challenges(user_id, profile_id, proof_hash) values(p_user,p_id,p_hash)
      on conflict (user_id) do update set profile_id = excluded.profile_id, proof_hash = excluded.proof_hash,
        expires_at = excluded.expires_at;
    return 'ok';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
  if p_action = 'verify' then
    if not exists(select from leyra_private.ownership_challenges where user_id = p_user
      and profile_id = p_id and proof_hash = p_hash and expires_at > now()) then return 'proof_not_found'; end if;
    insert into leyra_private.showcase_owners(profile_id, user_id, last_four) values(p_id,p_user,p_last_four)
      on conflict (profile_id) do nothing;
    if not exists(select from leyra_private.showcase_owners where profile_id = p_id and user_id = p_user)
      then return 'already_verified'; end if;
    delete from leyra_private.ownership_challenges where user_id = p_user;
    return 'ok';
  end if;

  if not exists(select from leyra_private.showcase_owners where profile_id = p_id and user_id = p_user)
    then return 'ownership_required'; end if;
  if p_action = 'unlink' then
    delete from leyra_private.showcase_owners where profile_id = p_id;
    delete from leyra_private.ownership_challenges where user_id = p_user and profile_id = p_id;
  elsif p_action = 'remove' then
    perform public.leyra_approve_removal(p_id);
  elsif p_action <> 'restore-check' then
    return 'invalid_request';
  end if;
  return 'ok';
end;
$$;

create function public.leyra_challenge_matches(p_user uuid, p_id text, p_hash text default null)
returns boolean language sql stable set search_path = '' as $$
  select exists(select from leyra_private.ownership_challenges where user_id = p_user and profile_id = p_id
    and expires_at > now() and (p_hash is null or proof_hash = p_hash));
$$;

create function public.leyra_restore_showcase(p_user uuid, p_session uuid, p_id text, p_player jsonb,
  p_builds jsonb, p_ttl integer, p_ciphertext text, p_removed_at timestamptz)
returns boolean language plpgsql set search_path = '' as $$
begin
  if public.leyra_account_change(p_user,p_session,'restore-check',p_id) <> 'ok' then return false; end if;
  delete from public.leyra_opt_outs where profile_id = p_id and approved_at = p_removed_at;
  if not found then return false; end if;
  if not public.leyra_save_with_uid(p_id,p_player,p_builds,p_ttl,p_ciphertext)
    then raise exception 'Could not save opted-in showcase'; end if;
  return true;
end;
$$;

create function public.leyra_showcase_verified(p_id text)
returns boolean language sql stable set search_path = '' as $$
  select exists(select from leyra_private.showcase_owners where profile_id = p_id);
$$;

revoke all on function public.leyra_account_state(uuid,uuid),
  public.leyra_account_change(uuid,uuid,text,text,text,text,boolean),
  public.leyra_challenge_matches(uuid,text,text),
  public.leyra_restore_showcase(uuid,uuid,text,jsonb,jsonb,integer,text,timestamptz),
  public.leyra_showcase_verified(text) from public, anon, authenticated;
grant execute on function public.leyra_account_state(uuid,uuid),
  public.leyra_account_change(uuid,uuid,text,text,text,text,boolean),
  public.leyra_challenge_matches(uuid,text,text),
  public.leyra_restore_showcase(uuid,uuid,text,jsonb,jsonb,integer,text,timestamptz),
  public.leyra_showcase_verified(text) to service_role;

select cron.schedule('leyra-expired-ownership-challenges', '*/10 * * * *',
  'delete from leyra_private.ownership_challenges where expires_at <= now()');
