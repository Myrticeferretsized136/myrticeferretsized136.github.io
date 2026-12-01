import { artifactCV, artifactRating, buildCV, rankBuilds } from './cv.mjs';
import { data, isPublicId, publicUid, release, searchPlayers } from './data.mjs';
import { icon } from './icons.mjs';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeText = value => String(value ?? '—').replace(/[&<>"']/g, char => entities[char]);
const date = value => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value)) : '—';
const url = (section, id) => isPublicId(id) ? `#${section}/${encodeURIComponent(id)}` : `#${section}`;
const empty = (glyph, title, detail) => `<div class="empty"><span class="empty-icon">${icon(glyph)}</span><strong>${title}</strong><p>${detail}</p></div>`;
const heading = (title, detail) => `<div class="page-heading"><h1>${title}</h1><p>${detail}</p></div>`;
const search = (label, placeholder) => `<label class="input-wrap">${icon('search')}<span class="sr-only">${label}</span><input name="search" type="search" placeholder="${placeholder}" autocomplete="off" spellcheck="false"></label>`;
const select = (name, label, options) => `<label class="select-label"><span>${label}</span><select name="${name}">${Object.entries(options).map(([value, name]) => `<option value="${value}">${name}</option>`).join('')}</select></label>`;

function image(source, className) {
  if (/^https:\/\/enka\.network\/ui\/UI_[A-Za-z0-9_]+\.png$/.test(source ?? '')) return `<img class="${className}" src="${escapeText(source)}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  // Art from future public records must be staged as relative assets.
  return /^assets\/[\w./-]+\.(?:png|webp|jpe?g|avif)$/i.test(source ?? '') && !source.includes('..')
    ? `<img class="${className}" src="${escapeText(source)}" alt="" loading="lazy">`
    : `<span class="${className} image-placeholder">${icon('star')}</span>`;
}

function playerRows(players) {
  if (!players.length) return '';
  return players.map(player => `
    <tr>
      <td><a class="identity" href="${url('players', player.id)}">${image(player.avatar, 'avatar')}${escapeText(player.name)}</a></td>
      <td class="mono">${publicUid(player.uidLastFour)}</td>
      <td>${escapeText(player.rank)}</td><td>${escapeText(player.buildCount)}</td>
      <td>${date(player.updatedAt)}</td>
    </tr>`).join('');
}

function playerTable(id, players = []) {
  return `<div class="table-wrap" role="region" aria-label="Player directory" tabindex="0">
    <table><thead><tr><th scope="col">Player</th><th scope="col">UID</th><th scope="col">Adventure Rank</th><th scope="col">Builds</th><th scope="col">Last update</th></tr></thead>
    <tbody id="${id}">${playerRows(players)}</tbody></table>
  </div>`;
}

function panelHeading(glyph, title, href, link) {
  return `<div class="panel-heading"><h2>${icon(glyph)}${title}</h2><a href="${href}">${link}</a></div>`;
}

export function home() {
  const { players, builds } = data.statistics();
  const recent = [...data.players()].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')).slice(0, 5);
  return `<section class="hero" aria-labelledby="hero-title">
      <div class="orbit" aria-hidden="true"><div class="orbit-ring"></div><img src="assets/leyra.svg" width="104" height="104" alt=""></div>
      <div class="hero-content">
        <p class="eyebrow">${icon('globe')} Genshin Impact <span>·</span> Europe</p>
        <h1 id="hero-title">Beyond your <em>build.</em></h1>
        <p class="hero-description">Explore European Genshin Impact profiles and take a closer look at the builds behind them.</p>
        <form class="hero-search" id="home-search">
          ${search('Search player name or UID', 'Search player name or UID')}
          <button class="button primary" type="submit">Search</button>
        </form>
      </div>
    </section>
    <dl class="overview" aria-label="Index overview">
      ${[['users', 'Indexed players', players], ['builds', 'Indexed character builds', builds], ['globe', 'Region', 'Europe']].map(([glyph, label, value]) => `<div class="metric"><span class="metric-icon">${icon(glyph)}</span><div><dt>${label}</dt><dd>${escapeText(value)}</dd></div></div>`).join('')}
    </dl>
    <div class="home-grid">
      <section class="panel">
        ${panelHeading('clock', 'Recently updated profiles', '#players', 'View players')}
        ${recent.length ? playerTable('recent-rows', recent) : empty('users', 'No profile updates yet', 'Recently updated profiles will appear once indexing begins.')}
      </section>
      <section class="panel">
        ${panelHeading('notes', 'Latest project updates', '#changelog', 'Changelog')}
        <a class="release-preview" href="#changelog"><span class="version">v${release.version}</span><time datetime="${release.date}">${date(release.date)}</time><strong>${release.title}</strong><p>${release.summary}</p></a>
      </section>
    </div>`;
}

export function players() {
  return `${heading('Players', 'Browse public Genshin Impact profiles from Europe.')}
    <section class="panel">
      <form class="filters" id="player-filters">
        ${search('Search players', 'Search player name or UID')}
        ${select('sort', 'Sort by', { updated: 'Last update', name: 'Player name', rank: 'Adventure Rank', builds: 'Available builds' })}
      </form>
      ${playerTable('player-rows')}
      <div id="player-status" aria-live="polite"></div>
    </section>`;
}

export function updatePlayers(query, sort) {
  const players = data.players();
  const matches = searchPlayers(players, query, sort);
  document.querySelector('#player-rows').innerHTML = playerRows(matches);
  document.querySelector('#player-status').innerHTML = matches.length
    ? `<span class="sr-only">${matches.length} matching profiles</span>`
    : players.length ? empty('search', 'No matching players', 'Try another player name or UID.')
      : empty('users', 'No players indexed yet', 'Profile search will return results when European indexing is available.');
}

function characterCards(characters, section) {
  return characters.map(character => `<a class="character-card" href="${url(section, character.id)}">
    ${image(character.artwork, 'character-art')}
    <div><strong>${escapeText(character.name)}</strong><small>${[character.element, character.weaponType, character.rarity && `${character.rarity}★`].filter(Boolean).map(escapeText).join(' · ')}</small></div>
  </a>`).join('');
}

export function characters() {
  return `${heading('Characters', 'Explore the character catalogue by element, weapon, or rarity.')}
    <section class="panel">
      <form id="character-filters" class="filters character-filters">
        ${search('Search character name', 'Search character name')}
        ${select('element', 'Element', { '': 'All elements', Anemo: 'Anemo', Cryo: 'Cryo', Dendro: 'Dendro', Electro: 'Electro', Geo: 'Geo', Hydro: 'Hydro', Pyro: 'Pyro' })}
        ${select('weaponType', 'Weapon type', { '': 'All weapons', Bow: 'Bow', Catalyst: 'Catalyst', Claymore: 'Claymore', Polearm: 'Polearm', Sword: 'Sword' })}
        ${select('rarity', 'Rarity', { '': 'All rarities', 4: '4 stars', 5: '5 stars' })}
      </form>
      <div id="character-results" aria-live="polite"></div>
    </section>`;
}

export function updateCharacters({ search, element, weaponType, rarity }) {
  const catalogue = data.characters();
  const matches = catalogue.filter(character =>
    character.name.toLowerCase().includes(search.trim().toLowerCase())
    && (!element || character.element === element)
    && (!weaponType || character.weaponType === weaponType)
    && (!rarity || String(character.rarity) === rarity));
  document.querySelector('#character-results').innerHTML = matches.length
    ? `<div class="character-grid">${characterCards(matches, 'characters')}</div>`
    : catalogue.length ? empty('search', 'No matching characters', 'Try a different name or filter.')
      : empty('builds', 'Character catalogue unavailable', 'Character entries will appear when game data is available.');
}

function facts(entries) {
  const rows = entries.map(([label, value]) => `<div><dt>${escapeText(label)}</dt><dd>${escapeText(value)}</dd></div>`).join('');
  return `<dl class="facts">${rows}</dl>`;
}

export function profile(player) {
  const title = player ? escapeText(player.name) : 'Player profile unavailable';
  return `<a class="back" href="#players">All players</a>${heading(title, player ? 'European player profile' : 'This profile is unavailable in the public directory.')}
    <section class="panel details">
      <div class="detail-intro">${image(player?.avatar, 'avatar')}
        ${facts([['Public UID', publicUid(player?.uidLastFour)], ['Adventure Rank', player?.rank], ['Last update', date(player?.updatedAt)]])}
      </div>
      <h2>Character showcase</h2>
      ${player?.showcase?.length ? `<div class="character-grid">${characterCards(player.showcase, 'builds')}</div>`
        : empty('builds', 'No public builds available', 'Public character builds appear here once they’re indexed.')}
    </section>`;
}

export function characterDetail(character) {
  if (!character) return build(null);
  return `<a class="back" href="#characters">All characters</a>
    ${heading(escapeText(character.name), 'Character overview')}
    <div class="detail-grid">
      <section class="panel details">${image(character.artwork, 'character-art')}
        ${facts([['Element', character.element], ['Weapon type', character.weaponType], ['Rarity', character.rarity]])}
      </section>
      <section class="panel details"><h2>Public builds</h2>
        ${character.builds?.length ? `<div class="character-grid">${characterCards(character.builds, 'builds')}</div>`
          : empty('builds', 'No public builds available', 'Indexed builds for this character will appear here.')}
      </section>
    </div>`;
}

const artifactSlots = ['Flower', 'Plume', 'Sands', 'Goblet', 'Circlet'];

export function build(build) {
  const total = buildCV(build);
  return `<a class="back" href="#characters">All characters</a>
    ${heading(build ? escapeText(build.name) : 'Character build unavailable', build ? 'Character build showcase' : 'Build details will appear when this build is publicly indexed.')}
    <div class="detail-grid">
      <section class="panel details">${image(build?.artwork, 'character-art')}
        ${facts([['Level', build?.level], ['Constellations', build?.constellations], ['Weapon', typeof build?.weapon === 'object' ? build.weapon.name : build?.weapon], ['Refinement', build?.weapon?.refinement], ['Weapon level', build?.weapon?.level]])}
        ${build?.weapon?.icon ? image(build.weapon.icon, 'avatar') : ''}<h2>Talents</h2>${facts(build?.talents ?? [['Normal attack'], ['Elemental skill'], ['Elemental burst']])}
      </section>
      <section class="panel details">
        <h2>Character statistics</h2>${facts(build?.stats ?? [['Max HP'], ['ATK'], ['DEF'], ['Elemental Mastery'], ['Energy Recharge'], ['CRIT Rate'], ['CRIT DMG']])}
        <h2>Artifact set bonuses</h2>${build?.setBonuses?.length ? `<ul>${build.setBonuses.map(bonus => `<li>${escapeText(bonus)}</li>`).join('')}</ul>` : '<p>No set bonuses available.</p>'}
      </section>
    </div>
    <section class="artifact-section"><h2>Artifacts · ${total === null ? '—' : total.toFixed(1)} Total CV</h2><p>CRIT Rate × 2 + CRIT DMG from artifact substats only.</p><div class="artifact-grid">${artifactSlots.map(slot => {
      const artifact = build?.artifacts?.[slot];
      return `<article class="panel details"><h3>${slot}</h3>
        ${artifact ? `${image(artifact.icon, 'avatar')}<strong>${escapeText(artifact.name)}</strong>` : ''}
        ${facts([['Level', artifact?.level], ['Main stat', artifact?.mainStat], ['Crit Value', artifactCV(artifact)], ['Rating', artifactRating(artifactCV(artifact))]])}
        <h4>Substats</h4>${artifact?.substats?.length ? facts(artifact.substats) : '<p>—</p>'}
      </article>`;
    }).join('')}</div></section>`;
}

export function changelog() {
  return `${heading('Changelog', 'Follow updates to Leyra as the project develops.')}
    <article class="panel details prose">
      <div class="release-meta"><span class="version">v${release.version}</span><time datetime="${release.date}">${date(release.date)}</time></div>
      <h2>${release.title}</h2><p>${release.summary}</p>
      ${Object.entries(release.changes).map(([category, items]) => `<h3>${category}</h3><ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`).join('')}
    </article>`;
}

export function about() {
  return `${heading('About Leyra', 'Beyond your build.')}
    <section class="panel details prose">
      <h2>A closer look at your builds</h2>
      <p>Leyra is an independent, unofficial, non-commercial Genshin Impact fan project for browsing European player profiles, character showcases, and the stats and artifacts behind each build.</p>
      <h2>Public profiles and privacy</h2>
      <p>Leyra plans to index publicly shared European builds and make them accessible without an account. Public profiles will show player names and only the last four digits of their UIDs. Profile links will use separate public IDs.</p>
      <h2>Credits</h2>
      <p>Genshin Impact and its game content belong to <a href="https://www.hoyoverse.com/">HoYoverse</a>. <a href="https://enka.network/">Enka Network</a> is the planned provider for public showcase data.</p>
      <p>Leyra has no affiliation with HoYoverse.</p>
    </section>`;
}

export function leaderboards() {
  const builds = data.players().flatMap(player => (player.showcase ?? []).map(entry => data.build(entry.id)).filter(Boolean).map(build => ({...build, playerName: player.name})));
  const groups = new Map();
  for (const build of builds) {
    const key = build.characterId ?? build.name;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(build);
  }
  return heading('Leaderboards', 'Character rankings by total artifact Crit Value. Only complete five-artifact builds qualify.') + ([...groups].map(([key, entries]) => {
    const rows = rankBuilds(entries);
    return '<section class="panel details"><h2>'+escapeText(entries[0].name)+'</h2><div class="table-wrap"><table><thead><tr><th>Rank</th><th>Player</th><th>Artifact CV</th></tr></thead><tbody>'+rows.map(({build,cv,rank})=>'<tr><td>'+rank+'</td><td><a href="'+url('builds',build.id)+'">'+escapeText(build.playerName)+'</a></td><td>'+cv.toFixed(1)+'</td></tr>').join('')+'</tbody></table></div></section>';
  }).join('') || '<section class="panel">'+empty('builds','No ranked builds yet','Rankings will appear once public builds are imported.')+'</section>');
}
