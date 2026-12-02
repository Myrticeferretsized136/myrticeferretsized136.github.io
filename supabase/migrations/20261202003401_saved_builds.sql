alter table public.leyra_builds add column updated_at timestamptz,
  add column is_current boolean not null default true;

update public.leyra_builds b set updated_at = p.updated_at
from public.leyra_profiles p where p.id = b.player_id;

alter table public.leyra_builds alter column updated_at set default now(),
  alter column updated_at set not null;

create or replace function public.leyra_save(p_id text, p_player jsonb, p_builds jsonb, p_ttl integer)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
  if exists (select from public.leyra_opt_outs where profile_id = p_id) then return false; end if;
  insert into public.leyra_profiles (id, last_four, display_name, adventure_rank, avatar, namecard, refresh_after, region, profile_stats)
  values (p_id, p_player->>'uidLastFour', p_player->>'name', (p_player->>'rank')::smallint,
    p_player->>'avatar', p_player->>'namecard', now() + make_interval(secs => p_ttl), coalesce(p_player->>'region', 'europe'), coalesce(p_player->'stats', '{}'::jsonb))
  on conflict (id) do update set last_four = excluded.last_four, display_name = excluded.display_name,
    adventure_rank = excluded.adventure_rank, avatar = excluded.avatar, namecard = excluded.namecard,
    updated_at = now(), refresh_after = excluded.refresh_after, region = excluded.region, profile_stats = excluded.profile_stats;
  update public.leyra_builds
  set is_current = (p_player->'currentCharacters') ? character_id
  where player_id = p_id and jsonb_typeof(p_player->'currentCharacters') = 'array'
    and is_current is distinct from ((p_player->'currentCharacters') ? character_id);
  insert into public.leyra_builds (id, player_id, character_id, total_cv, payload, updated_at, is_current)
  select item.id, p_id, item."characterId", item."totalCv", item.payload, now(), true
  from jsonb_to_recordset(p_builds) as item(id text, "characterId" text, "totalCv" numeric, payload jsonb)
  on conflict (player_id, character_id) do update set
    total_cv = excluded.total_cv, payload = excluded.payload, updated_at = excluded.updated_at, is_current = true;
  return true;
end;
$$;


create or replace function public.leyra_read(p_action text, p_id text default '', p_query text default '',
  p_sort text default '', p_offset integer default 0)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  result jsonb;
  character_key text;
  page_offset integer := greatest(0, least(p_offset, 100000));
begin
  if p_action = 'home' then
    select jsonb_build_object(
      'players', (select count(*) from public.leyra_profiles),
      'builds', (select count(*) from public.leyra_builds b join public.leyra_profiles p on p.id = b.player_id),
      'recent', coalesce((select jsonb_agg(item) from (
        select id, last_four as "uidLastFour", display_name as name, avatar, region, adventure_rank as rank, updated_at as "updatedAt",
          (select count(*) from public.leyra_builds where player_id = p.id) as "buildCount"
        from public.leyra_profiles p order by updated_at desc, id limit 5
      ) item), '[]'::jsonb)) into result;
  elsif p_action = 'players' then
    with matches as (
      select id, last_four as "uidLastFour", display_name as name, avatar, region, adventure_rank as rank, updated_at as "updatedAt",
        (select count(*) from public.leyra_builds where player_id = p.id) as "buildCount"
      from public.leyra_profiles p
      where (strpos(lower(display_name), lower(p_query)) > 0 or last_four = p_query)
    ), rows as (
      select * from matches order by
        case when p_sort = 'rank' then rank end desc nulls last,
        case when p_sort = 'builds' then "buildCount" end desc nulls last,
        case when p_sort = 'name' then lower(name) end asc nulls last,
        "updatedAt" desc, id limit 20 offset page_offset
    )
    select jsonb_build_object('total', (select count(*) from matches),
      'rows', coalesce((select jsonb_agg(rows) from rows), '[]'::jsonb)) into result;
  elsif p_action = 'profile' then
    select jsonb_build_object('id', p.id, 'uidLastFour', p.last_four, 'name', p.display_name,
      'avatar', p.avatar, 'region', p.region, 'namecard', p.namecard, 'rank', p.adventure_rank,
      'updatedAt', p.updated_at, 'stats', p.profile_stats,
      'requiresUid', not exists (select from leyra_private.profile_uids u where u.profile_id = p.id),
      'nextRefreshAt', greatest(p.refresh_after, (select expires_at from public.leyra_limits where key = 'uid:' || p.id)),
      'showcase', coalesce((select jsonb_agg(jsonb_build_object('id', b.id,
        'name', b.payload->'name', 'portrait', b.payload->'portrait', 'current', b.is_current, 'updatedAt', b.updated_at, 'artwork', b.payload->'artwork', 'element', b.payload->'element',
        'rarity', b.payload->'rarity', 'weaponType', b.payload->'weaponType', 'friendship', b.payload->'friendship') order by b.is_current desc, b.updated_at desc, b.id)
        from public.leyra_builds b where b.player_id = p.id), '[]'::jsonb))
    into result from public.leyra_profiles p where p.id = p_id;
  elsif p_action = 'build' then
    select b.character_id into character_key from public.leyra_builds b where b.id = p_id;
    select b.payload || jsonb_build_object('id', b.id, 'playerId', p.id, 'playerName', p.display_name,
      'uidLastFour', p.last_four, 'region', p.region, 'updatedAt', b.updated_at, 'current', b.is_current, 'totalCv', b.total_cv, 'rank', r.place,
      'topPercent', ceil(1000 * r.place::numeric / nullif(r.population, 0)) / 10)
    into result from public.leyra_builds b join public.leyra_profiles p on p.id = b.player_id
    left join public.leyra_ranked(character_key) r on r.build_id = b.id
    where b.id = p_id;
  elsif p_action = 'leaderboard' then
    with ranked as (select * from public.leyra_regional_ranking(p_id, p_sort)),
    matches as (select * from ranked where strpos(lower(player_name), lower(p_query)) > 0 or last_four = p_query),
    rows as (select * from matches order by place, build_id limit 20 offset page_offset)
    select jsonb_build_object('eligible', coalesce((select max(population) from ranked), 0),
      'total', (select count(*) from matches), 'rows', coalesce((select jsonb_agg(jsonb_build_object(
        'id', build_id, 'playerName', player_name, 'uidLastFour', last_four, 'totalCv', cv,
        'region', region, 'rank', place, 'topPercent', ceil(1000 * place::numeric / population) / 10) order by place, build_id) from rows), '[]'::jsonb))
    into result;
  end if;
  return result;
end;
$$;

create table leyra_private.saved_builds (
  id text primary key default ('s-' || replace(gen_random_uuid()::text, '-', '')),
  profile_id text not null references public.leyra_profiles(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  build_name text not null check (char_length(build_name) between 1 and 60 and build_name !~ '[[:cntrl:]]'),
  is_public boolean not null default false,
  character_id text not null,
  total_cv numeric(6,1),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  build_updated_at timestamptz not null,
  saved_at timestamptz not null default now()
);
create index saved_builds_profile_idx on leyra_private.saved_builds(profile_id, saved_at desc);
create index saved_builds_owner_idx on leyra_private.saved_builds(owner_id);
alter table leyra_private.saved_builds enable row level security;
revoke all on leyra_private.saved_builds from public, anon, authenticated;
grant select, insert, delete on leyra_private.saved_builds to service_role;
grant update (build_name, is_public) on leyra_private.saved_builds to service_role;

create function leyra_private.saved_build_owner(p_id text, p_user uuid, p_session uuid)
returns boolean language sql stable set search_path = '' as $$
  select leyra_private.session_created(p_user, p_session) is not null
    and not exists(select from leyra_private.account_deletions where user_id = p_user)
    and exists(select from leyra_private.showcase_owners where profile_id = p_id and user_id = p_user);
$$;

create function public.leyra_saved_list(p_id text, p_user uuid default null, p_session uuid default null)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('canManage', viewer.owns, 'builds',
    coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.snapshot->'name', 'portrait', s.snapshot->'portrait', 'artwork', s.snapshot->'artwork',
      'savedName', s.build_name, 'savedAt', s.saved_at, 'public', s.is_public
    ) order by s.saved_at desc, s.id)
    from leyra_private.saved_builds s
    join leyra_private.showcase_owners o on o.profile_id = s.profile_id and o.user_id = s.owner_id
    where s.profile_id = p.id and (s.is_public or viewer.owns)
      and not exists(select from leyra_private.account_deletions where user_id = s.owner_id)), '[]'::jsonb))
  from public.leyra_profiles p
  cross join lateral (select leyra_private.saved_build_owner(p.id,p_user,p_session) as owns) viewer
  where p.id = p_id;
$$;

create function public.leyra_saved_get(p_id text, p_user uuid default null, p_session uuid default null)
returns jsonb language sql stable set search_path = '' as $$
  select s.snapshot || jsonb_build_object('id',s.id,'playerId',p.id,'playerName',p.display_name,
    'uidLastFour',p.last_four,'region',p.region,'updatedAt',s.build_updated_at,'totalCv',s.total_cv,
    'savedName',s.build_name,'savedAt',s.saved_at,'public',s.is_public,'canManage',viewer.owns)
  from leyra_private.saved_builds s
  join public.leyra_profiles p on p.id = s.profile_id
  join leyra_private.showcase_owners o on o.profile_id = s.profile_id and o.user_id = s.owner_id
  cross join lateral (select leyra_private.saved_build_owner(p.id,p_user,p_session) as owns) viewer
  where s.id = p_id and (s.is_public or viewer.owns)
    and not exists(select from leyra_private.account_deletions where user_id = s.owner_id);
$$;

create function public.leyra_saved_change(p_action text, p_id text, p_build text, p_user uuid, p_session uuid,
  p_name text default null, p_public boolean default null, p_updated timestamptz default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  target text;
begin
  perform pg_advisory_xact_lock(hashtextextended('leyra-account:' || p_user::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
  if not leyra_private.saved_build_owner(p_id,p_user,p_session) then
    return jsonb_build_object('error','ownership_required');
  end if;
  if p_action in ('create','rename') and (p_name is null or char_length(btrim(p_name)) not between 1 and 60 or p_name ~ '[[:cntrl:]]') then
    return jsonb_build_object('error','invalid_build_name');
  end if;
  if p_action in ('create','rename') and p_name ~ '[0-9]{9,}' then
    return jsonb_build_object('error','build_name_uid');
  end if;
  if p_action in ('create','visibility') and p_public is null then
    return jsonb_build_object('error','invalid_request');
  end if;
  if p_action = 'create' then
    if (select count(*) from leyra_private.saved_builds where profile_id = p_id and owner_id = p_user) >= 100 then
      return jsonb_build_object('error','saved_build_limit');
    end if;
    insert into leyra_private.saved_builds(profile_id,owner_id,build_name,is_public,character_id,total_cv,snapshot,build_updated_at)
    select b.player_id,p_user,btrim(p_name),p_public,b.character_id,b.total_cv,b.payload,b.updated_at
    from public.leyra_builds b where b.id = p_build and b.player_id = p_id and b.updated_at = p_updated
    returning id into target;
    if target is null then return jsonb_build_object('error','build_changed'); end if;
  elsif p_action = 'delete' then
    delete from leyra_private.saved_builds where id = p_build and profile_id = p_id and owner_id = p_user returning id into target;
  elsif p_action in ('rename','visibility') then
    update leyra_private.saved_builds
    set build_name = case when p_action = 'rename' then btrim(p_name) else build_name end,
      is_public = case when p_action = 'visibility' then p_public else is_public end
    where id = p_build and profile_id = p_id and owner_id = p_user returning id into target;
  else
    return jsonb_build_object('error','invalid_request');
  end if;
  return case when target is null then jsonb_build_object('error','not_found') else jsonb_build_object('id',target) end;
end;
$$;

revoke all on function leyra_private.saved_build_owner(text,uuid,uuid),
  public.leyra_saved_list(text,uuid,uuid), public.leyra_saved_get(text,uuid,uuid),
  public.leyra_saved_change(text,text,text,uuid,uuid,text,boolean,timestamptz) from public, anon, authenticated;
grant execute on function leyra_private.saved_build_owner(text,uuid,uuid),
  public.leyra_saved_list(text,uuid,uuid), public.leyra_saved_get(text,uuid,uuid),
  public.leyra_saved_change(text,text,text,uuid,uuid,text,boolean,timestamptz) to service_role;
