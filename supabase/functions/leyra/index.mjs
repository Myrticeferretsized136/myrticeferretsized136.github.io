import { savedRequest } from './saved.mjs';
import { accountRequest } from './account.mjs';
import { leaderboardsEnabled } from '../../../js/features.mjs';
import { gameMetadata } from '../../../js/game.mjs';
import { regions, uidRegion } from '../../../js/regions.mjs';
import { enkaError, normalizeShowcase } from './enka.mjs';

const origin = Deno.env.get('LEYRA_ORIGIN') ?? 'https://leyraindex.github.io';
const project = Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const idSecret = Deno.env.get('LEYRA_ID_SECRET') || serviceKey;
const key = crypto.subtle.importKey('raw', new TextEncoder().encode(idSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
const encoder = new TextEncoder();
const uidSecret = Deno.env.get('LEYRA_UID_SECRET') || idSecret;
const uidKey = crypto.subtle.importKey('raw', encoder.encode(uidSecret), 'HKDF', false, ['deriveKey'])
  .then(material => crypto.subtle.deriveKey({
    name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('leyra-profile-uids'),
    info: encoder.encode('aes-gcm-v1'),
  }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']));

async function encryptUid(id, uid) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const result = new Uint8Array(await crypto.subtle.encrypt({
    name: 'AES-GCM', iv, additionalData: encoder.encode(id),
  }, await uidKey, encoder.encode(uid)));
  return btoa(String.fromCharCode(...iv, ...result));
}

async function decryptUid(id, stored) {
  const bytes = Uint8Array.from(atob(stored), char => char.charCodeAt(0));
  const result = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: bytes.slice(0, 12), additionalData: encoder.encode(id),
  }, await uidKey, bytes.slice(12));
  return new TextDecoder().decode(result);
}

const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, authorization',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  Vary: 'Origin',
};
const send = (payload, status = 200) => Response.json(payload, { headers, status });
const failure = (error, status, details = {}) => send({ error, ...details }, status);
const patterns = {
  profile: /^p-[a-f0-9]{32}$/,
  build: /^b-[a-f0-9]{32}$/,
  leaderboard: /^c-\d{1,10}(?:-\d{1,10})?$/,
};
const reads = new Set(['home', 'players', 'profile', 'build', 'leaderboard']);

async function opaque(prefix, value) {
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', await key, new TextEncoder().encode(`${prefix}:${value}`)));
  return `${prefix}-${Array.from(digest.slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function database(path, { method = 'GET', body, prefer } = {}) {
  const response = await fetch(`${project}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: serviceKey, Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error('Database operation failed');
  const content = await response.text();
  return content ? JSON.parse(content) : null;
}

const rpc = (name, body) => database(`rpc/leyra_${name}`, { method: 'POST', body });
const read = (action, id = '', query = '', sort = '', offset = 0) => rpc('read', {
  p_action: action, p_id: id, p_query: query, p_sort: sort, p_offset: offset,
});
const limit = (key, max, seconds) => rpc('limit', { p_key: key, p_limit: max, p_seconds: seconds });

async function requestBody(request) {
  if (!request.headers.get('content-type')?.startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > 4096) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(text + decoder.decode());
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

async function lookupEnka(uid, id, info = false) {
  const globalPause = await database('leyra_limits?key=eq.upstream-pause&expires_at=gt.now&select=key');
  if (globalPause.length || !(await limit('import-global', 20, 60))) return { error: 'upstream_busy', status: 429 };
  const cooldown = await database(`leyra_limits?key=eq.uid:${id}&expires_at=gt.now&select=expires_at`);
  if (cooldown.length) return { error: 'refresh_wait', status: 429, retryAt: cooldown[0].expires_at };

  if (!(await limit(`uid:${id}`, 1, 60))) {
    const active = await database(`leyra_limits?key=eq.uid:${id}&expires_at=gt.now&select=expires_at`);
    return { error: 'refresh_wait', status: 429, retryAt: active[0]?.expires_at };
  }

  let upstream;
  try {
    upstream = await fetch(`https://enka.network/api/uid/${uid}/${info ? '?info' : ''}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Leyra/0.2 (https://leyraindex.github.io/)' },
      signal: AbortSignal.timeout(10000), redirect: 'error',
    });
  } catch {
    return { error: 'upstream_unavailable', status: 502 };
  }
  if (!upstream.ok) {
    const detail = await upstream.json().catch(() => null);
    if (upstream.status === 429) {
      const retryAfter = upstream.headers.get('retry-after');
      const retry = Math.max(60, Number(retryAfter) || Math.ceil((Date.parse(retryAfter) - Date.now()) / 1000) || 0);
      await database('leyra_limits', {
        method: 'POST', prefer: 'resolution=merge-duplicates',
        body: { key: 'upstream-pause', used: 1, expires_at: new Date(Date.now() + retry * 1000).toISOString() },
      });
    }
    const error = enkaError(upstream.status, detail?.code);
    return { error, status: [400, 404, 429].includes(upstream.status) ? upstream.status : 502 };
  }
  const raw = await upstream.json().catch(() => null);
  if (!raw || !Number.isSafeInteger(raw.ttl) || raw.ttl < 0 || raw.ttl > 86400) {
    return { error: 'upstream_unavailable', status: 502 };
  }
  const retryAt = new Date(Date.now() + Math.max(60, raw.ttl) * 1000).toISOString();
  // Extend the cooldown even when the response contains no public showcase.
  await database('leyra_limits', {
    method: 'POST', prefer: 'resolution=merge-duplicates',
    body: { key: `uid:${id}`, used: 1, expires_at: retryAt },
  });
  return { raw, retryAt };
}

async function importShowcase(body, client, restoreAccount = null) {
  const refreshing = !restoreAccount && (body.action === 'refresh' || body.id !== undefined);
  let uid = body.uid;
  let id;
  if (refreshing) {
    id = body.id;
    if (typeof id !== 'string' || !patterns.profile.test(id)) return failure('invalid_request', 400);
  } else {
    if (!uidRegion(uid)) return failure('invalid_uid', 400);
    id = await opaque('p', uid);
    if (restoreAccount && id !== body.id) return failure('uid_mismatch', 400);
  }
  if (!(await limit(`import:${client}`, 5, 60))) return failure('rate_limited', 429);
  const blocked = await database(`leyra_opt_outs?profile_id=eq.${id}&select=profile_id`);
  if (blocked.length && !restoreAccount) return failure('opted_out', 404);
  const cached = await read('profile', id);
  if (refreshing && !cached) return failure('not_found', 404);

  if (cached?.requiresUid) {
    if (!uid) return failure('uid_required', 409, { requiresUid: true, retryAt: cached.nextRefreshAt });
    if (!uidRegion(uid) || await opaque('p', uid) !== id) return failure('uid_mismatch', 400);
    if (!await rpc('attach_uid', { p_id: id, p_ciphertext: await encryptUid(id, uid) })) return failure('not_found', 404);
  } else if (refreshing) {
    const stored = await rpc('private_uid', { p_id: id });
    if (!stored) return failure('not_found', 404);
    uid = await decryptUid(id, stored);
    if (!uidRegion(uid) || await opaque('p', uid) !== id) return failure('service_unavailable', 503);
  }
  if (!refreshing && !restoreAccount && cached) return send({ id, cached: true, nextRefreshAt: cached.nextRefreshAt });
  const reply = (error, status, details) => failure(error, status, { requiresUid: false, ...details });
  if (Date.parse(cached?.nextRefreshAt) > Date.now()) {
    return reply('refresh_wait', 429, { retryAt: cached.nextRefreshAt });
  }
  // Load metadata before Enka starts the showcase TTL clock.
  const metadata = await gameMetadata(true).catch(() => null);
  if (!metadata) return reply('build_data_unavailable', 503);
  const outcome = await lookupEnka(uid, id);
  if (outcome.error) return reply(outcome.error, outcome.status, { retryAt: outcome.retryAt });
  const { raw, retryAt } = outcome;
  if (raw.profileUnavailable) return reply('profile_unavailable', 404, { retryAt });
  const explicitEmpty = refreshing && Array.isArray(raw.avatarInfoList) && raw.avatarInfoList.length === 0 &&
    Array.isArray(raw.playerInfo?.showAvatarInfoList) && raw.playerInfo.showAvatarInfoList.length === 0;
  if (!explicitEmpty && !raw.avatarInfoList?.length) return reply('showcase_unavailable', 404, { retryAt });
  const profile = normalizeShowcase(raw, uid, metadata);
  if (!profile) return reply('build_data_unavailable', 503, { retryAt });
  const { builds, ...player } = profile;
  const complete = builds.filter(build => build.complete);
  if (!complete.length && !explicitEmpty) return reply('build_data_unavailable', 503, { retryAt });
  const portable = await Promise.all(complete.map(async ({ characterId, payload, totalCv }) => ({
    characterId, payload, totalCv, id: await opaque('b', `${id}:${characterId}`),
  })));
  const payload = {
    p_id: id, p_player: player, p_builds: portable, p_ttl: Math.max(60, raw.ttl),
    p_ciphertext: await encryptUid(id, uid),
  };
  const saved = restoreAccount
    ? await rpc('restore_showcase', { ...payload, ...restoreAccount })
    : await rpc('save_with_uid', payload);
  return saved ? send({ id, cached: false, nextRefreshAt: retryAt }) : failure('opted_out', 404);
}

async function handle(request) {
  const requestOrigin = request.headers.get('origin');
  if (requestOrigin && requestOrigin !== origin) return failure('origin_not_allowed', 403);
  if (request.method === 'OPTIONS') return new Response(null, { headers, status: 204 });
  if (request.method !== 'POST') return failure('method_not_allowed', 405);
  const body = await requestBody(request);
  if (!body) return failure('invalid_request', 400);
  const action = body.action;
  if (action === 'saved') return savedRequest(request, body, { project, serviceKey, rpc, limit, opaque, send, failure });
  if (action === 'account') return accountRequest(request, body, {
    project, serviceKey, rpc, limit, opaque, lookupEnka, send, failure,
    restore: (account, client) => importShowcase(body, client, account),
  });
  if (action === 'leaderboard' && !leaderboardsEnabled) return failure('not_found', 404);
  if (!reads.has(action) && action !== 'import' && action !== 'refresh' && action !== 'remove') return failure('invalid_request', 400);

  // The aggregate import limit also protects Enka if the client address is unavailable or shared.
  const address = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
  const client = await opaque('ip', address.slice(0, 80));
  if (!(await limit(`read:${client}`, 90, 60))) return failure('rate_limited', 429);
  if (action === 'import' || action === 'refresh') return importShowcase(body, client);
  const id = typeof body.id === 'string' ? body.id : '';
  const pattern = patterns[action === 'remove' ? 'profile' : action];
  if (pattern && !pattern.test(id)) return failure('invalid_request', 400);
  if (action === 'remove') {
    if (!(await limit(`remove:${client}`, 3, 900)) || !(await limit('remove-global', 30, 900))) return failure('rate_limited', 429);
    if (!await read('profile', id)) return failure('not_found', 404);
    await database('leyra_removal_requests', {
      method: 'POST', prefer: 'resolution=ignore-duplicates', body: { profile_id: id },
    });
    return send({ requested: true }, 202);
  }
  const query = typeof body.query === 'string' ? body.query.trim().slice(0, 80) : '';
  const sort = action === 'leaderboard'
    ? (Object.hasOwn(regions, body.region) ? body.region : 'global')
    : (['updated', 'name', 'rank', 'builds'].includes(body.sort) ? body.sort : 'updated');
  const offset = Number.isSafeInteger(body.offset) ? Math.min(100000, Math.max(0, body.offset)) : 0;
  const result = await read(action, id, query, sort, offset);
  if (result === null) return failure('not_found', 404);
  if (action === 'profile') return send({ ...result, verified: await rpc('showcase_verified', { p_id: id }) });
  if (action === 'build' && !leaderboardsEnabled) {
    const { rank, topPercent, ...build } = result;
    return send(build);
  }
  return send(result);
}

Deno.serve(async request => {
  try {
    return await handle(request);
  } catch {
    return failure('service_unavailable', 503);
  }
});
