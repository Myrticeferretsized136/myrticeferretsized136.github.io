alter table leyra_private.showcase_owners
  add column is_primary boolean not null default false;

-- Assign a deterministic default without changing ownership or public showcase data.
update leyra_private.showcase_owners as o set is_primary = true
where o.profile_id in (
  select min(profile_id) from leyra_private.showcase_owners group by user_id
);

create unique index showcase_owners_one_primary_idx
  on leyra_private.showcase_owners(user_id) where is_primary;

create or replace function public.leyra_account_state(p_user uuid, p_session uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'recent', leyra_private.session_created(p_user, p_session) > now() - interval '10 minutes',
    'deletionPending', exists(select from leyra_private.account_deletions where user_id = p_user),
    'maxAccounts', 5,
    'owned', coalesce((select jsonb_agg(jsonb_build_object(
      'id', o.profile_id, 'primary', o.is_primary, 'uidLastFour', o.last_four, 'name', p.display_name,
      'removed', x.profile_id is not null, 'removedAt', x.approved_at, 'published', p.id is not null) order by o.is_primary desc, o.profile_id)
      from leyra_private.showcase_owners o
      left join public.leyra_profiles p on p.id = o.profile_id
      left join public.leyra_opt_outs x on x.profile_id = o.profile_id
      where o.user_id = p_user), '[]'::jsonb)
  ) where leyra_private.session_created(p_user, p_session) is not null;
$$;

create or replace function public.leyra_account_change(p_user uuid, p_session uuid, p_action text, p_id text default '',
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
    if (select count(*) from leyra_private.showcase_owners where user_id = p_user) >= 5
      and not exists(select from leyra_private.showcase_owners where user_id = p_user and profile_id = p_id)
      then return 'account_limit'; end if;
    insert into leyra_private.ownership_challenges(user_id, profile_id, proof_hash) values(p_user,p_id,p_hash)
      on conflict (user_id) do update set profile_id = excluded.profile_id, proof_hash = excluded.proof_hash,
        expires_at = excluded.expires_at;
    return 'ok';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
  if p_action = 'verify' then
    if not exists(select from leyra_private.ownership_challenges where user_id = p_user
      and profile_id = p_id and proof_hash = p_hash and expires_at > now()) then return 'proof_not_found'; end if;
    if (select count(*) from leyra_private.showcase_owners where user_id = p_user) >= 5
      and not exists(select from leyra_private.showcase_owners where user_id = p_user and profile_id = p_id)
      then return 'account_limit'; end if;
    insert into leyra_private.showcase_owners(profile_id, user_id, last_four, is_primary)
      values(p_id,p_user,p_last_four,not exists(select from leyra_private.showcase_owners where user_id = p_user))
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
    if not exists(select from leyra_private.showcase_owners where user_id = p_user and is_primary) then
      update leyra_private.showcase_owners set is_primary = true
      where profile_id = (select min(profile_id) from leyra_private.showcase_owners where user_id = p_user);
    end if;
    delete from leyra_private.ownership_challenges where user_id = p_user and profile_id = p_id;
  elsif p_action = 'primary' then
    update leyra_private.showcase_owners set is_primary = false
    where user_id = p_user and is_primary and profile_id <> p_id;
    update leyra_private.showcase_owners set is_primary = true where profile_id = p_id;
  elsif p_action = 'remove' then
    perform public.leyra_approve_removal(p_id);
  elsif p_action <> 'restore-check' then
    return 'invalid_request';
  end if;
  return 'ok';
end;
$$;
