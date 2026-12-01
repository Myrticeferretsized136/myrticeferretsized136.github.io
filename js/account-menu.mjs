import { connectPrivacy } from './account-privacy.mjs?v=20261201.7';
import { icon } from './icons.mjs?v=20261201.2';

const titles = {
  profile: 'My Profile',
  link: 'Manage Genshin Accounts',
  refresh: 'Refresh Showcase',
  settings: 'Settings',
};
const profileLink = id => `#players/${id}`;

function renderAvatar(target, avatar) {
  if (target.dataset.url === (avatar ?? '')) return;
  target.dataset.url = avatar ?? '';
  target.innerHTML = icon('discord');
  if (!avatar) return;
  const image = new Image(28, 28);
  image.alt = '';
  image.referrerPolicy = 'no-referrer';
  image.addEventListener('load', () => {
    if (target.dataset.url === avatar) target.replaceChildren(image);
  }, { once: true });
  image.src = avatar;
}

export function connectAccountMenu({ update, signOut, privacyRequest, reauthenticate, accountDeleted }) {
  const nav = document.querySelector('#account-nav');
  const login = nav.querySelector('#discord-account');
  const controls = nav.querySelector('.account-controls');
  const toggle = nav.querySelector('#account-toggle');
  const menu = nav.querySelector('#account-menu');
  const dialog = document.querySelector('#account');
  const status = dialog.querySelector('#account-action-status');
  const settings = dialog.querySelector('#account-settings');
  const logout = menu.querySelector('#account-sign-out');
  let user;
  let panelVersion = 0;
  const privacy = connectPrivacy(dialog, { privacyRequest, reauthenticate, accountDeleted, currentUser: () => user?.id });
  let busy = false;

  function setOpen(open, restoreFocus = false) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (restoreFocus && user) toggle.focus();
  }

  async function show(view) {
    if (!user || busy) return;
    const owner = user.id;
    const version = ++panelVersion;
    setOpen(false, true);
    dialog.querySelector('#account-title').textContent = titles[view];
    for (const panel of dialog.querySelectorAll('[data-account-panel]')) {
      panel.hidden = panel.dataset.accountPanel !== view;
    }
    settings.elements.headerName.checked = user.user_metadata?.leyra_show_header_name === true;
    status.textContent = '';
    if (!dialog.open) dialog.showModal();
    if (view === 'link') {
      void privacy.loadOwnership();
    } else if (view === 'profile' || view === 'refresh') {
      const current = () => user?.id === owner && version === panelVersion && dialog.open;
      status.textContent = 'Checking your verified accounts…';
      try {
        const { owned } = await privacyRequest('state', {}, owner);
        if (!current()) return;
        const primary = owned.find(entry => entry.primary && entry.published);
        if (primary) {
          dialog.close();
          if (view === 'refresh') window.dispatchEvent(new CustomEvent('leyra:open-refresh', { detail: primary.id }));
          else location.hash = profileLink(primary.id);
        } else {
          status.textContent = '';
          dialog.querySelector('#account-refresh-description').textContent =
            'Choose a verified primary account with a public showcase to refresh it from your account.';
        }
      } catch (error) {
        if (current()) status.textContent = error.message;
      }
    }
  }

  async function run(control, operation) {
    if (!user || busy) return;
    const owner = user.id;
    const currentAccount = () => user?.id === owner;
    busy = true;
    control.disabled = true;
    status.textContent = '';
    try {
      await operation(currentAccount);
    } catch (error) {
      if (currentAccount() && dialog.open) status.textContent = error.message;
    } finally {
      control.disabled = false;
      busy = false;
    }
  }

  toggle.addEventListener('click', () => {
    if (user) setOpen(menu.hidden);
  });
  document.addEventListener('click', event => {
    if (!nav.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      setOpen(false, true);
    }
  });
  window.addEventListener('hashchange', () => setOpen(false));
  for (const link of document.querySelectorAll('[data-account-view]')) {
    link.addEventListener('click', () => show(link.dataset.accountView));
  }
  dialog.addEventListener('close', () => {
    panelVersion++;
    if (user) toggle.focus();
  });

  settings.addEventListener('submit', event => {
    event.preventDefault();
    const owner = user?.id;
    void run(settings.querySelector('button'), async current => {
      await update({ leyra_show_header_name: settings.elements.headerName.checked }, owner);
      if (current()) status.textContent = 'Settings saved.';
    });
  });
  logout.addEventListener('click', () => {
    if (!user || busy) return;
    setOpen(false, true);
    void signOut(logout);
  });

  return (nextUser, identity) => {
    const accountChanged = user?.id !== nextUser?.id;
    user = nextUser;
    controls.hidden = !user;
    login.hidden = Boolean(user);
    if (accountChanged) {
      privacy.reset();
      setOpen(false);
      if (dialog.open) dialog.close();
    }
    if (!user) return;
    nav.querySelector('#account-menu-name').textContent = identity.name;
    const name = nav.querySelector('#header-account-name');
    name.textContent = identity.name;
    name.hidden = user.user_metadata?.leyra_show_header_name !== true;
    dialog.querySelector('#account-profile-name').textContent = `Signed in as ${identity.name} on Discord.`;
    for (const avatar of nav.querySelectorAll('[data-account-avatar]')) renderAvatar(avatar, identity.avatar);
  };
}
