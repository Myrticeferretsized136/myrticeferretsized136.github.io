import { api } from './api.mjs?v=20261202.43';
import { connectAccountMenu } from './account-menu.mjs?v=20261202.10';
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

let authClient;
export async function accessToken() {
  const { data } = await authClient?.getSession() ?? {};
  return data?.session?.access_token;
}

export async function connectAccount() {
  const button = document.querySelector('#discord-account');
  if (!button) return;
  const notice = document.querySelector('#auth-status');
  let user = null;
  let auth;
  let initializing = true;
  const showError = message => { notice.textContent = message; };

  function render() {
    renderMenu(user, user ? accountIdentity(user) : null);
  }

  const renderMenu = connectAccountMenu({
    async update(data, owner) {
      if (!user || user.id !== owner) throw new Error('Sign in again to update your account.');
      const result = await auth.updateUser({ data });
      if (result.error) throw new Error('Leyra could not save your account changes. Please try again.');
      if (user?.id === owner && result.data.user?.id === owner) {
        user = result.data.user;
        render();
      }
    },
    async privacyRequest(operation, options, owner) {
      if (!user || user.id !== owner) throw new Error('Sign in with Discord to continue.');
      const { data } = await auth.getSession();
      if (!data.session || data.session.user.id !== owner) throw new Error('Sign in again with Discord.');
      const response = await api('account', { operation, ...options }, data.session.access_token);
      if (['verify', 'unlink', 'remove', 'restore'].includes(operation)) window.dispatchEvent(new Event('leyra:ownership'));
      return response;
    },
    reauthenticate: beginSignIn,
    async accountDeleted() {
      try {
        await auth.signOut({ scope: 'local' });
      } finally {
        user = null;
        render();
        location.replace(redirectTo);
      }
    },
    async signOut(control) {
      control.disabled = true;
      showError('');
      try {
        const { error } = await auth.signOut({ scope: 'local' });
        if (error) throw error;
        user = null;
        render();
        button.focus();
      } catch {
        showError('Could not sign out. Please try again.');
      } finally {
        control.disabled = false;
      }
    },
  });
  button.querySelector('.account-art').innerHTML = icon('discord');
  render();
  const callback = takeCallback();
  async function beginSignIn() {
    if (initializing) return;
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
  }
  button.addEventListener('click', () => { if (!user) void beginSignIn(); });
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
    authClient = auth;
    auth.onAuthStateChange((_event, session) => {
      const previous = user?.id;
      user = session?.user ?? null;
      render();
      if (!initializing && previous !== user?.id) window.dispatchEvent(new Event('leyra:ownership'));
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
