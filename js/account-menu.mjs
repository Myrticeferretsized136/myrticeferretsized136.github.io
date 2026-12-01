import { api } from './api.mjs?v=20261201.3';
import { icon } from './icons.mjs?v=20261201.2';

const titles = {
  profile: 'My Profile',
  link: 'Link / Manage Genshin UID',
  refresh: 'Refresh Showcase',
  settings: 'Settings',
};
const linkedId = user => {
  const id = user?.user_metadata?.leyra_showcase_id;
  return typeof id === 'string' && /^p-[a-f0-9]{32}$/.test(id) ? id : null;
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

export function connectAccountMenu({ update, signOut }) {
  const nav = document.querySelector('#account-nav');
  const login = nav.querySelector('#discord-account');
  const controls = nav.querySelector('.account-controls');
  const toggle = nav.querySelector('#account-toggle');
  const menu = nav.querySelector('#account-menu');
  const dialog = document.querySelector('#account');
  const status = dialog.querySelector('#account-action-status');
  const linkForm = dialog.querySelector('#account-link');
  const refreshForm = dialog.querySelector('#account-refresh');
  const settings = dialog.querySelector('#account-settings');
  const logout = menu.querySelector('#account-sign-out');
  const profileShortcut = dialog.querySelector('#account-linked-link');
  let user;
  let section;
  let busy = false;

  function setOpen(open, restoreFocus = false) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (restoreFocus && user) toggle.focus();
  }

  function renderDetails() {
    const id = linkedId(user);
    dialog.querySelector('#account-linked').hidden = !id;
    if (id) profileShortcut.href = profileLink(id);
    else profileShortcut.removeAttribute('href');
    refreshForm.hidden = !id;
    dialog.querySelector('#account-refresh-link').hidden = Boolean(id);
    dialog.querySelector('#account-refresh-description').textContent = id
      ? 'Enter the linked UID to request a manual refresh. Enka’s cooldown still applies.'
      : 'Link a public showcase before refreshing it from your account.';
  }

  function show(view) {
    if (!user || busy) return;
    if (view === 'profile' && linkedId(user)) {
      location.hash = profileLink(linkedId(user));
      setOpen(false, true);
      return;
    }
    setOpen(false, true);
    section = view;
    dialog.querySelector('#account-title').textContent = titles[view];
    for (const panel of dialog.querySelectorAll('[data-account-panel]')) {
      panel.hidden = panel.dataset.accountPanel !== view;
    }
    settings.elements.headerName.checked = user.user_metadata?.leyra_show_header_name === true;
    status.textContent = '';
    renderDetails();
    if (!dialog.open) dialog.showModal();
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
  profileShortcut.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    linkForm.reset();
    refreshForm.reset();
    if (user) toggle.focus();
  });

  linkForm.addEventListener('submit', event => {
    event.preventDefault();
    const uid = linkForm.elements.uid.value.trim();
    const owner = user?.id;
    void run(linkForm.querySelector('button'), async current => {
      status.textContent = 'Looking up the public showcase…';
      const result = await api('import', { uid });
      if (!current()) return;
      if (!/^p-[a-f0-9]{32}$/.test(result.id)) throw new Error('Leyra could not link that showcase.');
      await update({ leyra_showcase_id: result.id }, owner);
      if (!current()) return;
      linkForm.reset();
      status.textContent = 'Showcase link saved.';
    });
  });
  const unlink = dialog.querySelector('#account-unlink');
  unlink.addEventListener('click', () => {
    const owner = user?.id;
    void run(unlink, async current => {
      await update({ leyra_showcase_id: null }, owner);
      if (current()) status.textContent = 'Showcase link removed.';
    });
  });
  refreshForm.addEventListener('submit', event => {
    event.preventDefault();
    const id = linkedId(user);
    const uid = refreshForm.elements.uid.value.trim();
    if (!id) return;
    void run(refreshForm.querySelector('button'), async current => {
      status.textContent = 'Checking Enka…';
      const result = await api('import', { uid, id });
      if (!current()) return;
      refreshForm.reset();
      if (result.cached) {
        status.textContent = 'This snapshot is still within Enka’s cache window.';
        return;
      }
      dialog.close();
      if (location.hash === profileLink(id)) window.dispatchEvent(new Event('leyra:profile-refresh'));
      else location.hash = profileLink(id);
    });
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
    if (dialog.open && section) renderDetails();
  };
}
