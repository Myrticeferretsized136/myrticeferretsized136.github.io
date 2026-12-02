import { clearShowcase, loadBuild, loadShowcase } from './showcase-cache.mjs';
import { characterSelector, personalCard } from './personal-card.mjs?v=20261202.25';
import { leaderboardsEnabled } from './features.mjs';
import { connectProfileRefresh } from './profile-refresh.mjs?v=20261201.18';
import { looksLikeUid } from './regions.mjs';
import { connectTooltips } from './tooltips.mjs';
import { connectAccount } from './auth.mjs?v=20261201.7';
import { api } from './api.mjs?v=20261201.7';
import { isPublicId } from './data.mjs?v=20261201.9';
import { catalogue } from './game.mjs';
import { icon } from './icons.mjs?v=20261201.2';
import { downloadCard } from './card.mjs?v=20261202.27';
import * as views from './views.mjs?v=20261202.24';

const content = document.querySelector('#content');
const nav = document.querySelector('#navigation');
const toggle = document.querySelector('.mobile-toggle');
const pages = ['home', 'players', 'characters', 'leaderboards', 'changelog', 'about'];
let pendingSearch = '';
let routeVersion = 0;
let disconnectTooltips;
let disconnectRefresh;
let openRefreshFor;
let buildView = 'card';
const cardSettings = { showName: true, showUid: true };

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
  disconnectRefresh?.();
  disconnectRefresh = undefined;
  disconnectTooltips?.();
  disconnectTooltips = undefined;
  const version = ++routeVersion;
  const [section, rawId, extra] = location.hash.slice(1).split('/');
  const page = pages.includes(section) ? section : section === 'builds' ? 'players' : 'home';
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
    if (section === 'leaderboards' && !leaderboardsEnabled) {
      content.innerHTML = views.errorPage('Leaderboards are temporarily unavailable.');
    } else if (section === 'builds') {
      const build = id ? await loadBuild(id) : null;
      if (!isCurrent()) return;
      content.innerHTML = views.build(build, cardSettings, buildView);
      if (build) connectBuild(build, isCurrent);
    } else if (page === 'players' && rawId !== undefined) {
      const player = id ? await api('profile', { id }) : null;
      if (!isCurrent()) return;
      content.innerHTML = views.profile(player);
      if (player) {
        connectProfile(player, isCurrent);
        if (openRefreshFor === player.id) focusRefresh();
      }
      openRefreshFor = undefined;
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

function connectImport(form, isCurrent) {
  const message = form.querySelector('[role="status"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const uid = form.elements.uid.value.trim();
    const button = form.querySelector('button');
    button.disabled = true;
    message.textContent = 'Checking Enka…';
    try {
      const result = await api('import', { uid });
      if (!isCurrent()) return;
      form.elements.uid.value = '';
      location.hash = `players/${result.id}`;
    } catch (error) {
      if (isCurrent()) message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

function connectProfile(player, isCurrent) {
  const panel = content.querySelector('#profile-builds');
  if (panel && player.showcase?.length) {
    const target = panel.querySelector('#profile-build-content');
    const selector = panel.querySelector('nav');
    for (const button of panel.querySelectorAll('[data-scroll]')) button.addEventListener('click', () => selector.scrollBy({left:Number(button.dataset.scroll)*Math.max(84,selector.clientWidth*.8),behavior:'smooth'}));
    selector.addEventListener('wheel', event => { if(selector.scrollWidth <= selector.clientWidth || Math.abs(event.deltaX)>Math.abs(event.deltaY)) return; const max=selector.scrollWidth-selector.clientWidth; if((event.deltaY<0&&selector.scrollLeft<=0)||(event.deltaY>0&&selector.scrollLeft>=max-1))return; event.preventDefault(); selector.scrollLeft+=event.deltaY; },{passive:false});
    let selection = 0;
    let activeId;
    let pendingId;
    const warm = new Map();
    const prepare = id => {
      if (warm.has(id)) return warm.get(id);
      const promise = loadBuild(id, player.id).then(async build => {
        if (!build) return build;
        const template = document.createElement('template');
        template.innerHTML = personalCard(build, cardSettings);
        await Promise.race([
          Promise.all([...template.content.querySelectorAll('img')].map(img => {
            const preload = new Image();
            preload.src = img.getAttribute('src');
            return preload.decode().catch(() => {});
          })),
          new Promise(resolve => setTimeout(resolve, 700))
        ]);
        return build;
      }).catch(error => { warm.delete(id); throw error; });
      warm.set(id, promise);
      return promise;
    };
    const select = async id => {
      if (id === pendingId || (id === activeId && !pendingId)) return;
      pendingId = id;
      const token = ++selection;
      const current = () => isCurrent() && token === selection;
      target.setAttribute('aria-busy', 'true');
      if (!activeId) target.innerHTML = views.status('Loading build…');
      try {
        const build = await prepare(id);
        if (!current()) return;
        if (!build) throw new Error('Build unavailable.');
        disconnectTooltips?.(); disconnectTooltips = undefined;
        activeId = id;
        for (const link of selector.querySelectorAll('a')) {
          if (link.hash === '#builds/' + encodeURIComponent(id)) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        }
        target.innerHTML = views.build(build, cardSettings, buildView, true);
        if (build) connectBuild(build, current, true);
      } catch (error) {
        if (current()) {
          const status = target.querySelector('#build-status');
          if (status) status.textContent = error.message;
          else target.innerHTML = views.status(error.message);
        }
      } finally {
        if (current()) { pendingId = undefined; target.removeAttribute('aria-busy'); }
      }
    };
    selector.addEventListener('click', event => {
      const link = event.target.closest('a');
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const id = routeKey(link.hash.split('/')[1]);
      if (id) void select(id);
    });
    void select(player.showcase[0].id).then(async () => {
      for (const sibling of player.showcase.slice(1)) {
        if (!isCurrent()) break;
        await prepare(sibling.id).catch(() => {});
      }
    });
  }
  disconnectRefresh = connectProfileRefresh(content.querySelector('#profile-refresh'), player, async () => {
    clearShowcase(player.id);
    await route();
    if (location.hash === `#players/${player.id}`) {
      const status = content.querySelector('#profile-refresh [role="status"]');
      if (status) status.textContent = 'Profile updated.';
    }
  });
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

function connectBuild(build, isCurrent, embedded = false) {
  disconnectTooltips = connectTooltips(content);
  const card = content.querySelector('#build-card-view');
  const detail = content.querySelector('#build-detailed-view');
  const settings = content.querySelector('#card-settings');
  const status = content.querySelector('#build-status');
  const viewButtons = content.querySelectorAll('[data-build-view]');

  for (const button of viewButtons) {
    button.addEventListener('click', () => {
      buildView = button.dataset.buildView;
      card.hidden = buildView !== 'card';
      detail.hidden = !card.hidden;
      for (const option of viewButtons) option.setAttribute('aria-pressed', String(option === button));
    });
  }
  content.querySelector('#display-card').addEventListener('click', () => settings.showModal());
  settings.addEventListener('change', event => {
    if (!Object.hasOwn(cardSettings, event.target.name)) return;
    cardSettings[event.target.name] = event.target.checked;
    card.innerHTML = personalCard(build, cardSettings);
  });
  content.querySelector('#export-card').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    status.textContent = 'Preparing high-resolution PNG…';
    try {
      await downloadCard(build, { ...cardSettings });
      if (isCurrent()) status.textContent = 'PNG ready.';
    } catch {
      if (isCurrent()) status.textContent = 'PNG export is unavailable in this browser.';
    } finally {
      button.disabled = false;
    }
  });
  content.querySelector('#share-build').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(new URL('#builds/' + encodeURIComponent(build.id), location.href).href);
      status.textContent = 'Build link copied.';
    } catch {
      status.textContent = 'Unable to copy the build link.';
    }
  });
  if (!embedded && build.playerId) {
    void loadShowcase(build).then(showcase => {
      if (isCurrent() && showcase.length) content.querySelector('#build-characters').innerHTML = characterSelector(showcase, build);
    }).catch(() => {});
  }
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
    const alternatives = event.target.dataset.portraitFallback?.split(' ').filter(Boolean);
    if (alternatives?.length) {
      const [next, ...remaining] = alternatives;
      event.target.dataset.portraitFallback = remaining.join(' ');
      event.target.classList.add('card-portrait-fallback');
      event.target.src = next;
      return;
    }
    if (event.target.dataset.portraitFallback !== undefined) {
      event.target.remove();
      return;
    }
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
function focusRefresh() {
  const section = content.querySelector('#profile-refresh');
  section?.scrollIntoView({ block: 'center' });
  section?.querySelector('button').focus({ preventScroll: true });
}

window.addEventListener('leyra:open-refresh', event => {
  const hash = `#players/${event.detail}`;
  if (location.hash === hash) focusRefresh();
  else {
    openRefreshFor = event.detail;
    location.hash = hash;
  }
});
void route();
