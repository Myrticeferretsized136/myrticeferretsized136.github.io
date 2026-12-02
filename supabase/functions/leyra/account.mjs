import { uidRegion } from '../../../js/regions.mjs';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const profileId = /^p-[a-f0-9]{32}$/;
const statusCodes = {
  authentication_required: 401, recent_auth_required: 403, ownership_required: 403,
  already_verified: 409, account_limit: 409, proof_not_found: 409, deletion_pending: 409, invalid_request: 400,
};

export async function accountIdentity(request, project, serviceKey) {
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ')) return null;
  const token = authorization.slice(7);
  const parts = token.split('.');
  if (parts.length !== 3 || !/^[\w-]+$/.test(parts[1])) return null;
  let claims;
  try {
    claims = JSON.parse(atob(parts[1].replaceAll('-', '+').replaceAll('_', '/')));
  } catch {
    return null;
  }
  if (!uuid.test(claims?.sub ?? '') || !uuid.test(claims?.session_id ?? '')) return null;
  const response = await fetch(`${project}/auth/v1/user`, {
    headers: { apikey: serviceKey, Authorization: authorization },
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return null;
  const user = await response.json();
  return user.id === claims.sub ? { p_user: user.id, p_session: claims.session_id } : null;
}

function proofCode() {
  const random = crypto.getRandomValues(new Uint8Array(10));
  return 'Leyra-' + Array.from(random, value => value.toString(16).padStart(2, '0')).join('');
}

export async function accountRequest(request, body, services) {
  const { project, serviceKey, rpc, limit, opaque, lookupEnka, send, failure, restore } = services;
  const identity = await accountIdentity(request, project, serviceKey);
  if (!identity) return failure('authentication_required', 401);
  const state = await rpc('account_state', identity);
  if (!state) return failure('authentication_required', 401);
  const action = body.operation;
  if (action === 'state') return send(state);
  const accountKey = await opaque('account', identity.p_user);
  if (!(await limit(`account:${accountKey}`, 15, 60))) return failure('rate_limited', 429);
  if (state.deletionPending && action !== 'delete') return failure('deletion_pending', 409);
  const change = (p_action, data) => rpc('account_change', { ...identity, p_action, ...data });
  const result = code => code === 'ok' ? send({ updated: true }) : failure(code, statusCodes[code] ?? 500);

  if (action === 'delete') {
    if (body.confirm !== 'DELETE' || typeof body.removeShowcases !== 'boolean') return failure('invalid_request', 400);
    const prepared = await change('delete', { p_remove: body.removeShowcases });
    if (prepared !== 'ok') return result(prepared);
    const deleted = await fetch(`${project}/auth/v1/admin/users/${identity.p_user}`, {
      method: 'DELETE', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ should_soft_delete: false }),
      signal: AbortSignal.timeout(10000),
    });
    if (!deleted.ok) return failure('account_delete_retry', 503);
    return send({ deleted: true });
  }

  if (action === 'challenge' || action === 'verify') {
    if (!uidRegion(body.uid)) return failure('invalid_uid', 400);
    const id = await opaque('p', body.uid);
    if (action === 'challenge') {
      if (!(await limit(`challenge:${accountKey}`, 3, 300))) return failure('rate_limited', 429);
      const code = proofCode();
      const saved = await change(action, { p_id: id, p_hash: await opaque('v', code) });
      return saved === 'ok' ? send({ code, expiresIn: 1800 }) : result(saved);
    }
    const challenge = { p_user: identity.p_user, p_id: id };
    if (!await rpc('challenge_matches', challenge)) return failure('proof_not_found', 409);
    const lookup = await lookupEnka(body.uid, id, true);
    if (lookup.error) return failure(lookup.error, lookup.status, { retryAt: lookup.retryAt });
    const text = lookup.raw?.playerInfo?.signature;
    const codes = typeof text === 'string' ? text.match(/\bLeyra-[a-f0-9]{20}\b/g) ?? [] : [];
    for (const code of codes.slice(0, 5)) {
      const hash = await opaque('v', code);
      if (await rpc('challenge_matches', { ...challenge, p_hash: hash })) {
        return result(await change('verify', { p_id: id, p_hash: hash, p_last_four: body.uid.slice(-4) }));
      }
    }
    return failure('signature_not_found', 409, { retryAt: lookup.retryAt });
  }

  if (typeof body.id !== 'string' || !profileId.test(body.id)) return failure('invalid_request', 400);
  if (action === 'restore') {
    if (body.confirm !== true) return failure('invalid_request', 400);
    const removed = state.owned.find(entry => entry.id === body.id && entry.removed);
    if (!removed) return failure('ownership_required', 403);
    return restore({ ...identity, p_removed_at: removed.removedAt }, accountKey);
  }
  if (action === 'primary') return result(await change(action, { p_id: body.id }));
  if ((action === 'unlink' || action === 'remove') && body.confirm === true) {
    return result(await change(action, { p_id: body.id }));
  }
  return failure('invalid_request', 400);
}
