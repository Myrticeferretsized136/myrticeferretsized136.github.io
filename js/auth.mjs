import { icon } from './icons.mjs';

const project = 'https://rtofktdkjdblvwozdwil.supabase.co';
const publishableKey = 'sb_publishable_pL8gRoB-DmRjBh4dZOBFDg_mZKKVvay';
const redirectTo = 'https://leyraindex.github.io/';
const returnKey = 'leyra.discord.return';
const callbackFields = ['code', 'error', 'error_code', 'error_description', 'error_uri'];

function returnRoute() {
  try {
    const route = sessionStorage.getItem(returnKey);
    sessionStorage.removeItem(returnKey);
    return /^#[a-z]+(?:\/[a-z0-9_-]+)?$/i.test(route ?? '') ? route : '';
  } catch {
    return '';
  }
}

function takeCallback() {
  const url = new URL(location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const code = url.searchParams.get('code');
  const error = callbackFields.slice(1).some(field => url.searchParams.has(field) || fragment.has(field));
  if (!code && !error) return null;
  for (const field of callbackFields) url.searchParams.delete(field);
  if (error && fragment.has('error')) url.hash = '';
  url.hash = returnRoute() || url.hash;
  history.replaceState(history.state, '', url);
  return { code, error };
}

function accountIdentity(user) {
  const identity = user?.identities?.find(item => item.provider === 'discord')?.identity_data;
  const profile = identity ?? user?.user_metadata;
  const name = [profile?.preferred_username, profile?.user_name, profile?.name, profile?.full_name]
    .find(value => typeof value === 'string' && value.trim())?.trim().slice(0, 80) ?? 'Discord account';
  let avatar;
  try {
    const url = new URL(profile?.avatar_url ?? profile?.picture);
    if (url.protocol === 'https:' && url.hostname === 'cdn.discordapp.com' && !url.port &&
        /^\/(?:avatars\/\d+\/[a-z0-9_]+|embed\/avatars\/\d+)\.(?:png|webp|jpe?g|gif)$/i.test(url.pathname)) {
      avatar = url.href;
    }
  } catch {
    // The local fallback covers Discord accounts without a usable avatar.
  }
  return { name, avatar };
}

export async function connectAccount() {
  const button = document.querySelector('#discord-account');
  if (!button) return;
  const label = button.querySelector('.account-name');
  const artwork = button.querySelector('.account-art');
  const notice = document.querySelector('#auth-status');
  const dialog = document.querySelector('#account');
  const info = dialog.querySelector('#account-detail');
  const signOut = dialog.querySelector('#account-sign-out');
  let user = null;
  let auth;
  let initializing = true;
  const showError = message => { notice.textContent = message; };

  function render() {
    label.textContent = user ? accountIdentity(user).name : 'Discord sign-in';
    button.setAttribute('aria-haspopup', user ? 'dialog' : 'false');
    artwork.innerHTML = icon('discord');
    if (!user && dialog.open) dialog.close();
    if (!user) return;
    const { avatar } = accountIdentity(user);
    if (!avatar) return;
    const image = new Image(26, 26);
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => {
      if (artwork.contains(image)) artwork.innerHTML = icon('discord');
    }, { once: true });
    image.src = avatar;
    artwork.replaceChildren(image);
  }

  function accountSection(section) {
    const entries = {
      profile: ['My Profile', `Signed in as ${accountIdentity(user).name} on Discord.`],
      settings: ['Settings', 'This browser keeps you signed in until you sign out or your session expires.'],
      linking: ['Link Genshin UID', 'UID linking requires in-game ownership verification. Importing or knowing a UID does not link it to your Discord account.'],
    };
    const [title, description] = entries[section];
    info.querySelector('h3').textContent = title;
    info.querySelector('p').textContent = description;
    for (const tab of dialog.querySelectorAll('[data-account-section]')) {
      tab.setAttribute('aria-pressed', String(tab.dataset.accountSection === section));
    }
  }

  render();
  const callback = takeCallback();
  button.addEventListener('click', async () => {
    if (initializing) return;
    if (user) {
      accountSection('profile');
      dialog.showModal();
      return;
    }
    if (!auth) {
      showError('Discord sign-in could not load. Reload Leyra and try again.');
      return;
    }
    button.disabled = true;
    showError('');
    try {
      sessionStorage.setItem(returnKey, location.hash);
      const { error } = await auth.signInWithOAuth({ provider: 'discord', options: { redirectTo } });
      if (error) throw error;
    } catch {
      returnRoute();
      showError('Could not start Discord sign-in. Please try again.');
    } finally {
      button.disabled = false;
    }
  });
  for (const tab of dialog.querySelectorAll('[data-account-section]')) {
    tab.addEventListener('click', () => accountSection(tab.dataset.accountSection));
  }
  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    showError('');
    try {
      const { error } = await auth.signOut({ scope: 'local' });
      if (error) throw error;
      user = null;
      render();
    } catch {
      showError('Could not sign out. Please try again.');
      dialog.close();
    } finally {
      signOut.disabled = false;
    }
  });
  button.disabled = true;
  try {
    const { default: sdk } = await import('./vendor/supabase.mjs');
    ({ auth } = sdk.createClient(project, publishableKey, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    }));
    if (callback?.error) showError('Discord sign-in was cancelled or failed. Please try again.');
    else if (callback?.code) {
      const { error } = await auth.exchangeCodeForSession(callback.code);
      if (error) showError('Discord sign-in could not be completed. Start sign-in again in this browser.');
    }
    auth.onAuthStateChange((_event, session) => {
      user = session?.user ?? null;
      render();
    });
    const { data, error } = await auth.getSession();
    if (error) throw error;
    user = data.session?.user ?? null;
    render();
  } catch {
    showError('Leyra could not restore your sign-in. Public browsing is available.');
  } finally {
    initializing = false;
    button.disabled = false;
  }
}
