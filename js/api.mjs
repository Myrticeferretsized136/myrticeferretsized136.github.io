const endpoint = 'https://rtofktdkjdblvwozdwil.supabase.co/functions/v1/leyra';

const messages = {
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

export async function api(action, options = {}) {
  let response;
  try {
    response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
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
