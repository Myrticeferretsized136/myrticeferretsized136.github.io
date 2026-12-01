-- Profiles and attached builds are retained until an explicit removal.
-- Leave routine rate-limit cleanup in place.
select cron.schedule('leyra-expired-cache', '* * * * *',
  'delete from public.leyra_limits where expires_at <= now()');

alter table public.leyra_profiles rename column expires_at to refresh_after;

create schema leyra_private;
revoke all on schema leyra_private from public, anon, authenticated;
grant usage on schema leyra_private to service_role;

create table leyra_private.profile_uids (
  profile_id text primary key references public.leyra_profiles(id) on delete cascade,
  ciphertext text not null check (ciphertext ~ '^[A-Za-z0-9+/]{49,56}={0,2}$')
);
alter table leyra_private.profile_uids enable row level security;
revoke all on leyra_private.profile_uids from public, anon, authenticated;
grant select, insert, update on leyra_private.profile_uids to service_role;

create function public.leyra_private_uid(p_id text)
returns text language sql stable set search_path = '' as $$
  select ciphertext from leyra_private.profile_uids where profile_id = p_id;
$$;

create function public.leyra_attach_uid(p_id text, p_ciphertext text)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
  if not exists (select from public.leyra_profiles where id = p_id) then return false; end if;
  insert into leyra_private.profile_uids(profile_id, ciphertext) values (p_id, p_ciphertext)
    on conflict (profile_id) do update set ciphertext = excluded.ciphertext;
  return true;
end;
$$;

revoke all on function public.leyra_private_uid(text), public.leyra_attach_uid(text,text) from public, anon, authenticated;
grant execute on function public.leyra_private_uid(text), public.leyra_attach_uid(text,text) to service_role;

create or replace function public.leyra_ranked(p_character text)
returns table(build_id text, player_name text, last_four text, cv numeric, place bigint, population bigint)
language sql stable set search_path = '' as $$
  select b.id, p.display_name, p.last_four, b.total_cv,
    rank() over (order by b.total_cv desc), count(*) over ()
  from public.leyra_builds b join public.leyra_profiles p on p.id = b.player_id
  where b.character_id = p_character and b.total_cv is not null;
$$;

create or replace function public.leyra_regional_ranking(p_character text, p_region text)
returns table(build_id text, player_name text, last_four text, region text, cv numeric, place bigint, population bigint)
language sql stable set search_path = '' as $$
  select b.id, p.display_name, p.last_four, p.region, b.total_cv,
    rank() over (order by b.total_cv desc), count(*) over ()
  from public.leyra_builds b join public.leyra_profiles p on p.id = b.player_id
  where b.character_id = p_character and b.total_cv is not null
    and (p_region in ('global', 'updated', '') or p.region = p_region);
$$;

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
  delete from public.leyra_builds where player_id = p_id;
  insert into public.leyra_builds (id, player_id, character_id, total_cv, payload)
  select item.id, p_id, item."characterId", item."totalCv", item.payload
  from jsonb_to_recordset(p_builds) as item(id text, "characterId" text, "totalCv" numeric, payload jsonb);
  return true;
end;
$$;


create function public.leyra_save_with_uid(p_id text, p_player jsonb, p_builds jsonb, p_ttl integer, p_ciphertext text)
returns boolean language plpgsql set search_path = '' as $$
begin
  if not public.leyra_save(p_id, p_player, p_builds, p_ttl) then return false; end if;
  return public.leyra_attach_uid(p_id, p_ciphertext);
end;
$$;

revoke all on function public.leyra_save_with_uid(text,jsonb,jsonb,integer,text) from public, anon, authenticated;
grant execute on function public.leyra_save_with_uid(text,jsonb,jsonb,integer,text) to service_role;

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
        'name', b.payload->'name', 'artwork', b.payload->'artwork', 'element', b.payload->'element',
        'rarity', b.payload->'rarity', 'weaponType', b.payload->'weaponType', 'friendship', b.payload->'friendship') order by b.id)
        from public.leyra_builds b where b.player_id = p.id), '[]'::jsonb))
    into result from public.leyra_profiles p where p.id = p_id;
  elsif p_action = 'build' then
    select b.character_id into character_key from public.leyra_builds b where b.id = p_id;
    select b.payload || jsonb_build_object('id', b.id, 'playerId', p.id, 'playerName', p.display_name,
      'uidLastFour', p.last_four, 'region', p.region, 'updatedAt', p.updated_at, 'totalCv', b.total_cv, 'rank', r.place,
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
