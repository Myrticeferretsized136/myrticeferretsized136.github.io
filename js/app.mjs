import { data, isPublicId } from './data.mjs';
import { icon } from './icons.mjs';
import * as views from './views.mjs';

const content = document.querySelector('#content');
const nav = document.querySelector('#navigation');
const toggle = document.querySelector('.mobile-toggle');
const account = document.querySelector('#account');
const pages = ['home', 'players', 'characters', 'leaderboards', 'changelog', 'about'];
let pendingSearch = '';

function closeMenu() {
  toggle.setAttribute('aria-expanded', 'false');
}

function route(moveFocus = false) {
  const [section, rawId, extra] = location.hash.slice(1).split('/');
  const page = pages.includes(section) ? section : section === 'builds' ? 'characters' : 'home';
  let id;
  try {
    id = !extra && rawId ? decodeURIComponent(rawId) : '';
  } catch {
    id = '';
  }
  // Reject numeric keys so a UID cannot be used to address a public record.
  const key = isPublicId(id) ? id : null;
  if (section === 'builds') {
    content.innerHTML = views.build(key ? data.build(key) : null);
  } else if (rawId !== undefined && page === 'players') {
    content.innerHTML = views.profile(key ? data.profile(key) : null);
  } else if (rawId !== undefined && page === 'characters') {
    content.innerHTML = views.characterDetail(key ? data.characters().find(character => character.id === key) : null);
  } else {
    content.innerHTML = views[page]();
  }
  for (const link of nav.querySelectorAll('a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const title = content.querySelector('h1').textContent;
  document.title = page === 'home' ? 'Leyra · Beyond your build.' : `${title} · Leyra`;
  closeMenu();
  connectForms();
  pendingSearch = '';
  if (moveFocus) {
    content.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function connectForms() {
  const home = document.querySelector('#home-search');
  home?.addEventListener('submit', event => {
    event.preventDefault();
    pendingSearch = home.elements.search.value.trim();
    location.hash = 'players';
  });
  const players = document.querySelector('#player-filters');
  if (players) {
    players.elements.search.value = pendingSearch;
    const update = () => views.updatePlayers(players.elements.search.value.trim(), players.elements.sort.value);
    players.addEventListener('input', update);
    players.addEventListener('submit', event => event.preventDefault());
    update();
  }
  const characters = document.querySelector('#character-filters');
  if (characters) {
    const update = () => views.updateCharacters(Object.fromEntries(new FormData(characters)));
    characters.addEventListener('input', update);
    characters.addEventListener('submit', event => event.preventDefault());
    update();
  }
}

toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') === 'false'));
nav.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    toggle.focus();
  }
});
document.querySelector('.discord').addEventListener('click', () => account.showModal());
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  content.focus();
});
document.querySelector('[data-icon="discord"]').innerHTML = icon('discord');
window.addEventListener('hashchange', () => route(true));
route();
