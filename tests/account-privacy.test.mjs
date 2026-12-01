import test from 'node:test';
import assert from 'node:assert/strict';
import { accountRequest } from '../supabase/functions/leyra/account.mjs';

const user = '30000000-0000-4000-8000-000000000001';
const session = '40000000-0000-4000-8000-000000000001';
const id = 'p-' + '3'.repeat(32);
const uid = '700000001';
const token = 'fixture.' + Buffer.from(JSON.stringify({ sub: user, session_id: session })).toString('base64url') + '.signature';

test('account requests require a valid session, proof and explicit deletion confirmation', async t => {
  let current = { recent: false, owned: [] };
  let match;
  let signature = '';
  let deleteCalls = 0;
  let restorePayload;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/auth/v1/user')) {
      assert.equal(options.headers.Authorization, 'Bearer ' + token);
      return Response.json({ id: user });
    }
    assert.equal(url, 'https://auth.test/auth/v1/admin/users/' + user);
    assert.equal(options.method, 'DELETE');
    assert.deepEqual(JSON.parse(options.body), { should_soft_delete: false });
    deleteCalls++;
    return Response.json({});
  });

  const services = {
    project: 'https://auth.test',
    serviceKey: 'fixture only',
    limit: async () => true,
    opaque: async (prefix, value) => prefix === 'p' ? id : `${prefix}:${value}`,
    lookupEnka: async (requested, profileId, info) => {
      assert.equal(requested, uid);
      assert.equal(profileId, id);
      assert.equal(info, true);
      return { raw: { playerInfo: { signature } } };
    },
    rpc: async (name, data) => {
      if (name === 'account_state') {
        assert.deepEqual(data, { p_user: user, p_session: session });
        return current;
      }
      if (name === 'challenge_matches') return !data.p_hash || data.p_hash === match;
      if (name === 'account_change') {
        if (data.p_action === 'challenge') match = data.p_hash;
        else if (data.p_action === 'delete' && !current.recent) return 'recent_auth_required';
        else if (data.p_action === 'remove' && !current.owned.length) return 'ownership_required';
        return 'ok';
      }
      throw new Error('Unexpected RPC');
    },
    send: Response.json,
    failure: (error, status, details) => Response.json({ error, ...details }, { status }),
    restore: async value => {
      restorePayload = value;
      return Response.json({ id });
    },
  };
  const call = (operation, body = {}, authenticated = true) => accountRequest(
    new Request('https://api.test', { headers: authenticated ? { Authorization: 'Bearer ' + token } : {} }),
    { operation, ...body }, services);
  assert.equal((await call('state', {}, false)).status, 401);
  assert.equal((await call('remove', { id, confirm: true })).status, 403);
  const challenge = await call('challenge', { uid }).then(r => r.json());
  assert.match(challenge.code, /^Leyra-[a-f0-9]{20}$/);
  assert.equal((await call('verify', { uid })).status, 409);
  signature = 'Proof: ' + challenge.code;
  assert.equal((await call('verify', { uid })).status, 200);
  assert.equal((await call('restore', { id, uid, confirm: true })).status, 403);
  current = { recent: false, owned: [{ id, removed: true, removedAt: '2026-12-01T10:00:00Z' }] };
  assert.equal((await call('restore', { id, uid, confirm: true })).status, 200);
  assert.equal(restorePayload.p_removed_at, current.owned[0].removedAt);
  assert.equal((await call('delete', { confirm: 'NO', removeShowcases: false })).status, 400);
  assert.equal((await call('delete', { confirm: 'DELETE', removeShowcases: true })).status, 403);
  assert.equal(deleteCalls, 0);
  current.recent = true;
  assert.deepEqual(await call('delete', { confirm: 'DELETE', removeShowcases: true }).then(r => r.json()), { deleted: true });
  assert.equal(deleteCalls, 1);
});
