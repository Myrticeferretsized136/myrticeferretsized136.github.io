import test from 'node:test';
import assert from 'node:assert/strict';
import { savedRequest } from '../supabase/functions/leyra/saved.mjs';
import { build as buildView } from '../js/views.mjs';

const user = '30000000-0000-4000-8000-000000000001';
const session = '40000000-0000-4000-8000-000000000001';
const profile = 'p-' + '1'.repeat(32);
const automatic = 'b-' + '2'.repeat(32);
const snapshot = 's-' + '3'.repeat(32);
const updatedAt = '2026-12-01T22:00:00.123456+00:00';
const token = 'fixture.' + Buffer.from(JSON.stringify({ sub: user, session_id: session })).toString('base64url') + '.signature';

test('saved build requests pass only authoritative references and verified identities', async t => {
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'https://auth.test/auth/v1/user');
    return Response.json({ id: user });
  });
  const calls = [];
  let result = { id: snapshot };
  const services = {
    project: 'https://auth.test',
    serviceKey: 'fixture only',
    limit: async () => true,
    opaque: async (prefix, value) => `${prefix}:${value}`,
    rpc: async (operation, args) => { calls.push([operation, args]); return result; },
    send: (value, status = 200) => Response.json(value, { status }),
    failure: (error, status) => Response.json({ error }, { status }),
  };
  const call = (operation, body, auth = true) => savedRequest(
    new Request('https://api.test', { headers: auth ? { Authorization: 'Bearer ' + token } : {} }),
    { operation, ...body }, services);
  const fields = { id: profile, build: automatic, name: 'Main DPS', public: false, updatedAt, payload: { ATK: 9999 } };
  assert.equal((await call('create', fields, false)).status, 401);
  assert.equal((await call('create', { ...fields, name: '  ' })).status, 400);
  assert.equal((await call('create', { ...fields, name: 'UID 712345678' })).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await call('create', fields)).status, 201);
  assert.deepEqual(calls.pop(), ['saved_change', { p_action: 'create', p_id: profile, p_build: automatic,
    p_name: 'Main DPS', p_public: false, p_updated: updatedAt, p_user: user, p_session: session }]);
  result = { error: 'ownership_required' };
  assert.equal((await call('delete', { id: profile, build: snapshot })).status, 403);
  result = null;
  assert.equal((await call('get', { id: snapshot }, false)).status, 404);
  assert.deepEqual(calls.pop(), ['saved_get', { p_id: snapshot }]);
});

test('saved build detail omits sharing for private snapshots and escapes names', () => {
  const snapshotBuild = { id: snapshot, playerId: profile, name: 'Amber', savedName: '<Private build>', savedAt: updatedAt };
  const html = buildView(snapshotBuild);
  assert.match(html, /&lt;Private build&gt;/);
  assert.match(html, /#saved\/s-/);
  assert.doesNotMatch(html, /id="share-build"|Character Guide/);
  assert.match(buildView({ ...snapshotBuild, public: true }), /id="share-build"/);
});
