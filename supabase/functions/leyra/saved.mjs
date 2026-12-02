import { accountIdentity } from './account.mjs';

const profile = /^p-[a-f0-9]{32}$/;
const automatic = /^b-[a-f0-9]{32}$/;
const saved = /^s-[a-f0-9]{32}$/;
const mutations = new Set(['create', 'rename', 'delete', 'visibility']);
const errors = { ownership_required: 403, not_found: 404, build_changed: 409, saved_build_limit: 409,
  invalid_build_name: 400, build_name_uid: 400, invalid_request: 400 };

export async function savedRequest(request, body, { project, serviceKey, rpc, limit, opaque, send, failure }) {
  const { operation, id, build, name, public: visibility, updatedAt } = body;
  const reading = operation === 'list' || operation === 'get';
  const looksLike = (pattern, value) => typeof value === 'string' && pattern.test(value);
  if (!looksLike(operation === 'get' ? saved : profile, id) || (!reading && !mutations.has(operation))) {
    return failure('invalid_request', 400);
  }
  const address = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
  const client = await opaque('ip', address.slice(0, 80));
  if (!(await limit(`read:${client}`, 90, 60))) return failure('rate_limited', 429);
  const identity = await accountIdentity(request, project, serviceKey);
  if (reading) {
    const result = await rpc(`saved_${operation}`, { p_id: id, ...identity });
    return result === null ? failure('not_found', 404) : send(result);
  }
  if (!identity) return failure('authentication_required', 401);
  const account = await opaque('account', identity.p_user);
  if (!(await limit(`saved:${account}`, 15, 60))) return failure('rate_limited', 429);
  if (!looksLike(operation === 'create' ? automatic : saved, build)) return failure('invalid_request', 400);
  const update = { ...identity, p_action: operation, p_id: id, p_build: build };
  if (operation === 'create' || operation === 'rename') {
    if (typeof name !== 'string' || !name.trim() || Array.from(name.trim()).length > 60 || /[\u0000-\u001f\u007f]/.test(name)) {
      return failure('invalid_build_name', 400);
    }
    if (/\d{9,}/.test(name)) return failure('build_name_uid', 400);
    update.p_name = name.trim();
  }
  if (operation === 'create' || operation === 'visibility') {
    if (typeof visibility !== 'boolean') return failure('invalid_request', 400);
    update.p_public = visibility;
  }
  if (operation === 'create') {
    if (typeof updatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(updatedAt) ||
        !Number.isFinite(Date.parse(updatedAt))) return failure('invalid_request', 400);
    update.p_updated = updatedAt;
  }
  const result = await rpc('saved_change', update);
  return result.error ? failure(result.error, errors[result.error] ?? 500) : send(result, operation === 'create' ? 201 : 200);
}
