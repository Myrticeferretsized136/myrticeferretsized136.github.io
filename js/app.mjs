import { looksLikeUid } from './regions.mjs';
import { connectTooltips } from './tooltips.mjs';
import { connectAccount } from './auth.mjs?v=20261201.4';
import { api } from './api.mjs?v=20261201.3';
import { isPublicId } from './data.mjs?v=20261201.2';
import { catalogue } from './game.mjs';
import { icon } from './icons.mjs?v=20261201.2';
import { downloadCard } from './card.mjs?v=20261201.2';
import * as views from './views.mjs?v=20261201.2';

const content = document.querySelector('#content');
const nav = document.querySelector('#navigation');
const toggle = document.querySelector('.mobile-toggle');
const pages = ['home', 'players', 'characters', 'leaderboards', 'changelog', 'about'];
let pendingSearch = '';
let routeVersion = 0;
let disconnectTooltips;

function closeMenu() {
  toggle.setAttribute('aria-expanded', 'false');
}

function routeKey(rawId, extra) {
  try {
    const id = rawId && !extra ? decodeURIComponent(rawId) : '';
    return isPublicId(id) ? id : null;
  } catch {
    return null;
  }
}

async function route(moveFocus = false) {
  disconnectTooltips?.();
  disconnectTooltips = undefined;
  const version = ++routeVersion;
  const [section, rawId, extra] = location.hash.slice(1).split('/');
  const page = pages.includes(section) ? section : section === 'builds' ? 'characters' : 'home';
  const id = routeKey(rawId, extra);
  const isCurrent = () => version === routeVersion;
  for (const link of nav.querySelectorAll('a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  closeMenu();
  content.innerHTML = views.status('Loading Leyra…');
  if (moveFocus) {
    content.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  try {
    if (section === 'builds') {
      const build = id ? await api('build', { id }) : null;
      if (!isCurrent()) return;
      content.innerHTML = views.build(build);
      if (build) connectBuild(build);
    } else if (page === 'players' && rawId !== undefined) {
      const player = id ? await api('profile', { id }) : null;
      if (!isCurrent()) return;
      content.innerHTML = views.profile(player);
      if (player) connectProfile(player, isCurrent);
    } else if (page === 'home') {
      content.innerHTML = views.home();
      connectHome();
      try {
        const overview = await api('home');
        if (isCurrent()) views.updateHome(overview);
      } catch (error) {
        if (isCurrent()) content.querySelector('#recent-content').innerHTML = views.status(error.message);
      }
    } else if (page === 'players') {
      content.innerHTML = views.players();
      connectPlayers(isCurrent);
    } else if (page === 'characters' || page === 'leaderboards') {
      const characters = await catalogue();
      if (!isCurrent()) return;
      const character = characters.find(entry => entry.id === id);
      if (page === 'characters' && rawId !== undefined) {
        content.innerHTML = views.characterDetail(character);
      } else if (page === 'characters') {
        content.innerHTML = views.characters();
        const form = content.querySelector('#character-filters');
        const update = () => views.updateCharacters(Object.fromEntries(new FormData(form)), characters);
        form.addEventListener('input', update);
        form.addEventListener('submit', event => { event.preventDefault(); update(); });
        update();
      } else if (id && character) {
        content.innerHTML = views.leaderboard(character);
        connectLeaderboard(character, isCurrent);
      } else {
        content.innerHTML = views.leaderboards(characters);
      }
    } else {
      content.innerHTML = views[page]();
    }
  } catch (error) {
    if (isCurrent()) content.innerHTML = views.errorPage(error.message);
  }
  if (isCurrent()) {
    const title = content.querySelector('h1')?.textContent;
    document.title = page === 'home' ? 'Leyra · Beyond your build.' : `${title ?? 'Leyra'} · Leyra`;
  }
}

function connectHome() {
  const form = content.querySelector('#home-search');
  form.addEventListener('submit', event => {
    event.preventDefault();
    pendingSearch = form.elements.search.value.trim();
    location.hash = 'players';
  });
}

function connectDirectory({ form, result, fetchRows, render, isCurrent }) {
  let request = 0;
  let offset = 0;
  const update = async (reset = true) => {
    if (reset) offset = 0;
    const token = ++request;
    result.innerHTML = views.status('Loading results…');
    try {
      const rows = await fetchRows(offset);
      if (isCurrent() && token === request) result.innerHTML = render(rows, offset);
    } catch (error) {
      if (isCurrent() && token === request) result.innerHTML = views.status(error.message);
    }
  };
  form.addEventListener('submit', event => { event.preventDefault(); void update(); });
  form.addEventListener('change', event => {
    if (event.target instanceof HTMLSelectElement) void update();
  });
  result.addEventListener('click', event => {
    const button = event.target.closest('button[data-offset]');
    if (!button) return;
    offset = Number(button.dataset.offset);
    void update(false);
  });
  void update();
  return update;
}

function connectPlayers(isCurrent) {
  const form = content.querySelector('#player-filters');
  const importForm = content.querySelector('#import-form');
  const query = pendingSearch;
  pendingSearch = '';
  if (looksLikeUid(query)) importForm.elements.uid.value = query;
  else form.elements.search.value = query;
  connectImport(importForm, isCurrent);
  connectDirectory({
    form, result: content.querySelector('#player-results'), isCurrent,
    fetchRows: offset => {
      const query = form.elements.search.value.trim();
      if (looksLikeUid(query)) throw new Error('Use Import showcase to look up a full UID.');
      return api('players', { query, sort: form.elements.sort.value, offset });
    },
    render: views.playerResults,
  });
  if (importForm.elements.uid.value) importForm.requestSubmit();
}

function connectImport(form, isCurrent, profileId) {
  const message = form.querySelector('[role="status"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const uid = form.elements.uid.value.trim();
    const button = form.querySelector('button');
    button.disabled = true;
    message.textContent = 'Checking Enka…';
    try {
      const result = await api('import', { uid, ...(profileId ? { id: profileId } : {}) });
      if (!isCurrent()) return;
      form.elements.uid.value = '';
      if (profileId && result.cached) {
        message.textContent = 'This snapshot is still within Enka’s cache window.';
      } else if (profileId) {
        void route();
      } else {
        location.hash = `players/${result.id}`;
      }
    } catch (error) {
      if (isCurrent()) message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

function connectProfile(player, isCurrent) {
  connectImport(content.querySelector('#import-form'), isCurrent, player.id);
  content.querySelector('#request-removal').addEventListener('click', async event => {
    const button = event.currentTarget;
    const status = content.querySelector('#removal-status');
    button.disabled = true;
    try {
      await api('remove', { id: player.id });
      if (isCurrent()) status.textContent = 'Removal request submitted for review.';
    } catch (error) {
      if (isCurrent()) status.textContent = error.message;
      button.disabled = false;
    }
  });
}

function connectLeaderboard(character, isCurrent) {
  const form = content.querySelector('#leaderboard-filters');
  connectDirectory({
    form, result: content.querySelector('#leaderboard-results'), isCurrent,
    fetchRows: offset => {
      const query = form.elements.search.value.trim();
      if (looksLikeUid(query)) throw new Error('Search by player name or the last four digits of a UID.');
      return api('leaderboard', { id: character.id, query, offset, region: form.elements.region.value });
    },
    render: (result, offset) => views.rankedResults(result, offset, character),
  });
}

function connectBuild(build) {
  disconnectTooltips = connectTooltips(content);
  const dialog = content.querySelector('#showcase-card');
  const status = content.querySelector('#build-status');
  content.querySelector('#open-card').addEventListener('click', () => dialog.showModal());
  content.querySelector('#export-card').addEventListener('click', () => {
    try {
      downloadCard(build);
    } catch {
      dialog.querySelector('[role="status"]').textContent = 'PNG export is unavailable in this browser.';
    }
  });
  content.querySelector('#share-build').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      status.textContent = 'Build link copied.';
    } catch {
      status.textContent = 'Copy the build link from your address bar.';
    }
  });
}

toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') === 'false'));
nav.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    toggle.focus();
  }
});
content.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && event.target.dataset.fallback !== undefined) {
    const placeholder = document.createElement('span');
    placeholder.className = `${event.target.className} image-placeholder`;
    placeholder.innerHTML = icon('star');
    event.target.replaceWith(placeholder);
  }
}, true);
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  content.focus();
});
void connectAccount();
window.addEventListener('hashchange', () => void route(true));
window.addEventListener('leyra:profile-refresh', () => void route());
void route();
