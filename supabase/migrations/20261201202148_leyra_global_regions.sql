-- Every existing row was created by the previous Europe-only importer.
alter table public.leyra_profiles add column region text not null default 'europe'
  check (region in ('america', 'europe', 'asia', 'tw-hk-mo', 'china', 'china-bilibili'));

create index leyra_profiles_region_expiry on public.leyra_profiles(region, expires_at);

create function public.leyra_regional_ranking(p_character text, p_region text)
returns table(build_id text, player_name text, last_four text, region text, cv numeric, place bigint, population bigint)
language sql stable set search_path = '' as $$
  select b.id, p.display_name, p.last_four, p.region, b.total_cv,
    rank() over (order by b.total_cv desc), count(*) over ()
  from public.leyra_builds b join public.leyra_profiles p on p.id = b.player_id
  where b.character_id = p_character and b.total_cv is not null and p.expires_at > now()
    and (p_region in ('global', 'updated', '') or p.region = p_region);
$$;

revoke all on function public.leyra_regional_ranking(text,text) from public, anon, authenticated;
grant execute on function public.leyra_regional_ranking(text,text) to service_role;

create or replace function public.leyra_save(p_id text, p_player jsonb, p_builds jsonb, p_ttl integer)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id, 0));
  if exists (select from public.leyra_opt_outs where profile_id = p_id) then return false; end if;
  insert into public.leyra_profiles (id, last_four, display_name, adventure_rank, avatar, namecard, expires_at, region)
  values (p_id, p_player->>'uidLastFour', p_player->>'name', (p_player->>'rank')::smallint,
    p_player->>'avatar', p_player->>'namecard', now() + make_interval(secs => p_ttl), coalesce(p_player->>'region', 'europe'))
  on conflict (id) do update set last_four = excluded.last_four, display_name = excluded.display_name,
    adventure_rank = excluded.adventure_rank, avatar = excluded.avatar, namecard = excluded.namecard,
    updated_at = now(), expires_at = excluded.expires_at, region = excluded.region;
  delete from public.leyra_builds where player_id = p_id;
  insert into public.leyra_builds (id, player_id, character_id, total_cv, payload)
  select item.id, p_id, item."characterId", item."totalCv", item.payload
  from jsonb_to_recordset(p_builds) as item(id text, "characterId" text, "totalCv" numeric, payload jsonb);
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
      'players', (select count(*) from public.leyra_profiles where expires_at > now()),
      'builds', (select count(*) from public.leyra_builds b join public.leyra_profiles p on p.id = b.player_id where p.expires_at > now()),
      'recent', coalesce((select jsonb_agg(item) from (
        select id, last_four as "uidLastFour", display_name as name, avatar, region, adventure_rank as rank, updated_at as "updatedAt",
          (select count(*) from public.leyra_builds where player_id = p.id) as "buildCount"
        from public.leyra_profiles p where expires_at > now() order by updated_at desc, id limit 5
      ) item), '[]'::jsonb)) into result;
  elsif p_action = 'players' then
    with matches as (
      select id, last_four as "uidLastFour", display_name as name, avatar, region, adventure_rank as rank, updated_at as "updatedAt",
        (select count(*) from public.leyra_builds where player_id = p.id) as "buildCount"
      from public.leyra_profiles p where expires_at > now()
        and (strpos(lower(display_name), lower(p_query)) > 0 or last_four = p_query)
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
      'updatedAt', p.updated_at, 'expiresAt', p.expires_at,
      'showcase', coalesce((select jsonb_agg(jsonb_build_object('id', b.id,
        'name', b.payload->'name', 'artwork', b.payload->'artwork', 'element', b.payload->'element',
        'rarity', b.payload->'rarity', 'weaponType', b.payload->'weaponType') order by b.id)
        from public.leyra_builds b where b.player_id = p.id), '[]'::jsonb))
    into result from public.leyra_profiles p where p.id = p_id and p.expires_at > now();
  elsif p_action = 'build' then
    select b.character_id into character_key from public.leyra_builds b where b.id = p_id;
    select b.payload || jsonb_build_object('id', b.id, 'playerId', p.id, 'playerName', p.display_name,
      'uidLastFour', p.last_four, 'region', p.region, 'updatedAt', p.updated_at, 'totalCv', b.total_cv, 'rank', r.place,
      'topPercent', ceil(1000 * r.place::numeric / nullif(r.population, 0)) / 10)
    into result from public.leyra_builds b join public.leyra_profiles p on p.id = b.player_id
    left join public.leyra_ranked(character_key) r on r.build_id = b.id
    where b.id = p_id and p.expires_at > now();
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
