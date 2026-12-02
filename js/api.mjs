const endpoint = 'https://rtofktdkjdblvwozdwil.supabase.co/functions/v1/leyra';

const messages = {
  build_name_uid: 'Leave full UIDs out of build names.',
  invalid_build_name: 'Enter a build name between 1 and 60 characters.',
  saved_build_limit: 'This profile already has 100 saved builds.',
  build_changed: 'This build was updated. Reopen it before saving a snapshot.',

  account_limit: 'You can link up to five verified Genshin accounts.',
  authentication_required: 'Sign in with Discord to continue.',
  recent_auth_required: 'Sign in again with Discord before deleting your account.',
  ownership_required: 'This action requires verified showcase ownership.',
  already_verified: 'This showcase is already verified with another Leyra account.',
  proof_not_found: 'Request a fresh verification code for this UID.',
  signature_not_found: 'Enka has not reported the verification code in your public signature yet.',
  deletion_pending: 'Account deletion is already in progress.',
  account_delete_retry: 'Leyra could not finish deleting your account. Try Delete Leyra Account again.',
  invalid_uid: 'Enter a valid nine- or ten-digit Genshin Impact UID.',
  uid_required: 'Enter the matching UID once to enable refresh for this older profile.',
  uid_mismatch: 'That UID does not match the profile you are refreshing.',
  profile_not_found: 'Enka could not find a player with that UID.',
  profile_unavailable: 'The game is not returning this player’s public profile.',
  showcase_unavailable: 'The showcase is private or empty. Enable Show Character Details in Genshin Impact and try again after the Enka cache expires.',
  build_data_unavailable: 'Leyra could not match the showcase builds to the available game metadata.',
  opted_out: 'This profile has been removed from Leyra.',
  refresh_wait: 'A recent UID lookup is still on cooldown.',
  upstream_busy: 'Enka is busy. Please try again later.',
  upstream_unavailable: 'Enka is temporarily unavailable. Please try again later.',
  rate_limited: 'Too many requests. Please wait and try again.',
  not_found: 'This profile or build is unavailable. You can try importing the profile from Players.',
};

export async function api(action, options = {}, accessToken) {
  let response;
  try {
    response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify({ action, ...options }), signal: AbortSignal.timeout(30000) });
  } catch {
    throw new Error('Leyra’s data service could not be reached. Please try again.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const message = messages[payload?.error] ?? 'Leyra’s data service is temporarily unavailable.';
    const retryAt = Date.parse(payload?.retryAt);
    const seconds = Math.max(1, Math.ceil((retryAt - Date.now()) / 1000));
    const retry = Number.isFinite(seconds)
      ? ` Try again in about ${seconds < 60 ? `${seconds} seconds` : `${Math.ceil(seconds / 60)} min`}.`
      : '';
    const error = new Error(message + retry);
    error.retryAt = payload?.retryAt;
    error.requiresUid = payload?.requiresUid;
    throw error;
  }
  return payload;
}
