import { personalCard, characterSelector } from './personal-card.mjs?v=20261202.43';
import { leaderboardsEnabled } from './features.mjs';
import { regionLabel, regions } from './regions.mjs';
import { gameDetails, tooltipAttributes } from './tooltips.mjs';
import { artifactCV, artifactRating, buildCV } from './cv.mjs';
import { isPublicId, publicUid, release, showcaseRelease, previousRelease } from './data.mjs?v=20261202.43';
import { isGameAsset } from './game.mjs';
import { icon } from './icons.mjs?v=20261201.2';

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeText = value => String(value ?? '—').replace(/[&<>"']/g, char => entities[char]);
const date = value => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value)) : '—';
const timestamp = value => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—';
const url = (section, id) => isPublicId(id) ? `#${section}/${encodeURIComponent(id)}` : `#${section}`;
const empty = (glyph, title, detail) => `<div class="empty"><span class="empty-icon">${icon(glyph)}</span><strong>${title}</strong><p>${detail}</p></div>`;
const heading = (title, detail) => `<div class="page-heading"><h1>${title}</h1><p>${detail}</p></div>`;
const search = (label, placeholder) => `<label class="input-wrap">${icon('search')}<span class="sr-only">${label}</span><input name="search" type="search" placeholder="${placeholder}" autocomplete="off" spellcheck="false"></label>`;
const select = (name, label, options) => `<label class="select-label"><span>${label}</span><select name="${name}">${Object.entries(options).sort(([a], [b]) => Number(Boolean(a)) - Number(Boolean(b))).map(([value, name]) => `<option value="${value}">${name}</option>`).join('')}</select></label>`;

function image(source, className) {
  return isGameAsset(source)
    ? `<img class="${className}" data-fallback src="${escapeText(source)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="${className} image-placeholder">${icon('star')}</span>`;
}

function playerRows(players) {
  if (!players.length) return '';
  return players.map(player => `
    <tr>
      <td><a class="identity" href="${url('players', player.id)}">${image(player.avatar, 'avatar')}${escapeText(player.name)}</a></td>
      <td class="mono">${publicUid(player.uidLastFour)}</td>
      <td>${escapeText(regionLabel(player.region))}</td><td>${escapeText(player.rank)}</td><td>${escapeText(player.buildCount)}</td>
      <td>${date(player.updatedAt)}</td>
    </tr>`).join('');
}

function playerTable(id, players = []) {
  return `<div class="table-wrap" role="region" aria-label="Player directory" tabindex="0">
    <table><thead><tr><th scope="col">Player</th><th scope="col">UID</th><th scope="col">Server</th><th scope="col">Adventure Rank</th><th scope="col">Builds</th><th scope="col">Last update</th></tr></thead>
    <tbody id="${id}">${playerRows(players)}</tbody></table>
  </div>`;
}

function panelHeading(glyph, title, href, link) {
  return `<div class="panel-heading"><h2>${icon(glyph)}${title}</h2><a href="${href}">${link}</a></div>`;
}

export function home() {
  const players = null;
  const builds = null;
  return `<section class="hero" aria-labelledby="hero-title">
      <div class="orbit" aria-hidden="true"><div class="orbit-ring"></div><img src="assets/leyra.svg" width="104" height="104" alt=""></div>
      <div class="hero-content">
        <p class="eyebrow">${icon('globe')} Genshin Impact <span>·</span> Global</p>
        <h1 id="hero-title">Beyond your <em>build.</em></h1>
        <p class="hero-description">Explore Genshin Impact profiles worldwide and take a closer look at the builds behind them.</p>
        <form class="hero-search" id="home-search">
          ${search('Search player name or UID', 'Search player name or UID')}
          <button class="button primary" type="submit">Search</button>
        </form>
      </div>
    </section>
    <dl class="overview" aria-label="Index overview">
      ${[['users', 'Indexed players', players], ['builds', 'Indexed character builds', builds], ['globe', 'Coverage', 'Global']].map(([glyph, label, value]) => `<div class="metric"><span class="metric-icon">${icon(glyph)}</span><div><dt>${label}</dt><dd data-metric="${glyph}">${escapeText(value)}</dd></div></div>`).join('')}
    </dl>
    <div class="home-grid">
      <section class="panel">
        ${panelHeading('clock', 'Recently updated profiles', '#players', 'View players')}
        <div id="recent-content" aria-live="polite">${status('Loading saved showcases…')}</div>
      </section>
      <section class="panel">
        ${panelHeading('notes', 'Latest project updates', '#changelog', 'Changelog')}
        <a class="release-preview" href="#changelog"><span class="version">v${release.version}</span><time datetime="${release.date}">${date(release.date)}</time><strong>${release.title}</strong><p>${release.summary}</p></a>
      </section>
    </div>`;
}

export function status(message) {
  return `<p class="feedback" role="status">${escapeText(message)}</p>`;
}

export function errorPage(message) {
  return `${heading('Data unavailable', escapeText(message))}<a class="button" href="#players">Find a player or import a showcase</a>`;
}

export function updateHome({ players, builds, recent }) {
  document.querySelector('[data-metric="users"]').textContent = players;
  document.querySelector('[data-metric="builds"]').textContent = builds;
  document.querySelector('#recent-content').innerHTML = recent.length
    ? playerTable('recent-rows', recent)
    : empty('users', 'No saved profiles', 'Recently imported showcases appear here.');
}

function importForm() {
  return `<form class="filters uid-form" id="import-form">
    <label class="input-wrap">${icon('search')}<span class="sr-only">Genshin UID</span>
      <input name="uid" inputmode="numeric" maxlength="10" autocomplete="off" placeholder="Genshin UID" required>
    </label>
    <button class="button primary">Import showcase</button>
    <p class="form-status" role="status">Imports save a public showcase on Leyra. Only the last four UID digits are visible.</p>
  </form>`;
}

export function players() {
  return `${heading('Players', 'Find a player worldwide or import a public showcase by UID.')}
    <section class="panel">${importForm()}</section>
    <section class="panel directory">
      <form class="filters" id="player-filters">
        ${search('Search players', 'Player name or last four UID digits')}
        ${select('sort', 'Sort by', { updated: 'Last update', name: 'Player name', rank: 'Adventure Rank', builds: 'Available builds' })}
        <button class="button">Search</button>
      </form>
      <div id="player-results" aria-live="polite"></div>
    </section>`;
}

function pagination(total, offset) {
  if (total <= 20 && offset === 0) return '';
  return `<div class="pager"><button class="button" data-offset="${Math.max(0, offset - 20)}" ${offset === 0 ? 'disabled' : ''}>Previous</button>
    <span>Page ${Math.floor(offset / 20) + 1} of ${Math.max(1, Math.ceil(total / 20))}</span>
    <button class="button" data-offset="${offset + 20}" ${offset + 20 >= total ? 'disabled' : ''}>Next</button></div>`;
}

export function playerResults({ rows, total }, offset) {
  return (rows.length ? playerTable('player-rows', rows) :
    empty('users', 'No matching profiles', 'Try another player name or import a public showcase.')) + pagination(total, offset);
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

export function updateCharacters({ search, element, weaponType, rarity }, catalogue) {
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

const stygianModes = [null, 'Normal', 'Advancing', 'Hard', 'Menacing', 'Fearless', 'Dire'];

function endgame(stats = {}) {
  const { abyss, theater, stygian } = stats;
  const seconds = stygian?.seconds;
  const time = seconds == null ? null : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const difficulty = stygian?.difficulty;
  const medal = stygianModes[difficulty] ? difficulty : null;
  const cards = [
    ['Spiral Abyss', 'assets/icons/profile/Icon_Profile_Spiral_Abyss.webp', [['Floor', abyss?.floor], ['Chamber', abyss?.chamber], ['Stars', abyss?.stars]]],
    ['Imaginarium Theater', 'assets/icons/profile/Icon_Profile_Imaginarium_Theater.webp', [['Completed act', theater?.act], ['Reported mode', theater?.mode], ['Stellas (Star Challenges)', theater?.stars]]],
    ['Stygian Onslaught', 'assets/icons/profile/Icon_Profile_Stygian_Onslaught.webp', [
      ['Difficulty', difficulty == null ? null : stygianModes[difficulty] ?? `Tier ${difficulty}`], ['Completion time', time],
    ]],
  ];
  return `<section class="endgame" aria-label="Endgame statistics">

    <div class="endgame-grid">${cards.map(([name, artwork, values]) => `<article class="endgame-card">
      <h3><img class="endgame-icon" data-fallback src="${artwork}" loading="lazy" alt="" referrerpolicy="no-referrer"> ${name}</h3>
      ${name === 'Stygian Onslaught' && medal ? `<dl class="facts">${values.map(([label,value]) => `<div><dt>${escapeText(label)}</dt><dd>${label === 'Difficulty' ? `<span class="endgame-rank"><img src="https://enka.network/ui/UI_LeyLineChallenge_Medal_${medal}.png" alt="" width="24" height="24" referrerpolicy="no-referrer">${escapeText(value)}</span>` : escapeText(value)}</dd></div>`).join('')}</dl>` : facts(values)}
    </article>`).join('')}</div>
  </section>`;
}

export function profile(player) {
  const title = player ? escapeText(player.name) : 'Player profile unavailable';
  return `<a class="back" href="#players">All players</a>${player ? '' : heading(title, 'This profile is unavailable in the public directory.')}
    <section class="panel details">
      ${player?.verified ? '<p class="verified-label">Verified showcase owner</p>' : ''}
      <div class="uid-banner ${player?.namecard ? 'has-namecard' : ''}">${player?.namecard ? image(player.namecard, 'namecard') : ''}
      <div class="uid-profile-header">
      <div class="uid-profile-identity">${image(player?.avatar, 'avatar')}<div><h1>${title}</h1><p>${escapeText(regionLabel(player?.region))} · ${publicUid(player?.uidLastFour)}</p></div></div>
      ${player ? `<form class="filters uid-form" id="profile-refresh">
        <label class="input-wrap" data-legacy-uid hidden>${icon('search')}<span class="sr-only">Genshin UID</span>
          <input name="uid" inputmode="numeric" pattern="[0-9]{9,10}" maxlength="10" autocomplete="off" placeholder="Genshin UID">
        </label>
        <span class="uid-last-updated">Last updated: ${escapeText(timestamp(player.updatedAt))}</span><button type="submit" class="button primary" id="refresh-profile">Refresh</button>
        <p class="form-status" role="status"></p>
      </form>` : ''}
      </div>
      </div>
      <div class="uid-profile-stats">${[['Adventure Rank',player?.rank,'AR'],['World Level',player?.stats?.worldLevel,'WL'],['Achievements',player?.stats?.achievements,'Achievement'],['Max Friendship',player?.stats?.maxFriendship,'Friendship_Level']].map(([label,value,symbol])=>`<div><span class="uid-stat-icon" aria-hidden="true">${symbol === 'AR' || symbol === 'WL' ? symbol : `<img src="assets/icons/profile/Icon_Profile_${symbol}.webp" alt="" width="24" height="24">`}</span><strong>${escapeText(value == null ? '—' : new Intl.NumberFormat('en-GB').format(value))}</strong><span>${label}</span></div>`).join('')}</div>
      ${player ? endgame(player.stats) : ''}
      ${player ? `<div class="build-section-heading"><h2>Character Builds</h2>
        <label class="current-builds-toggle"><input type="checkbox" data-current-builds> Current Builds</label></div>
        <div id="profile-builds"><div class="profile-character-strip">
          <nav class="character-selector" aria-label="Showcase characters">${characterSelector(player.showcase ?? [])}</nav>
        </div><p id="profile-characters-status" role="status"></p><div id="profile-build-content"></div></div>
        <section class="saved-build-section"><h2>Saved Builds</h2>
          <div id="saved-profile-builds" aria-live="polite">${status('Loading saved builds…')}</div>
        </section>` : ''}
    </section>
    ${player ? `<section class="panel directory">
      <div class="details"><button id="request-removal" class="button">Request removal</button><p id="removal-status" role="status"></p></div>
    </section>` : ''}`;
}

export function characterDetail(character) {
  if (!character) return errorPage('This character is missing from the current Enka catalogue.');
  return `<a class="back" href="#characters">All characters</a>
    ${heading(escapeText(character.name), 'Character overview')}
    <div class="detail-grid">
      <section class="panel details">${image(character.artwork, 'character-art')}
        ${facts([['Element', character.element], ['Weapon type', character.weaponType], ['Rarity', character.rarity]])}
      </section>
      ${leaderboardsEnabled ? `<section class="panel details"><h2>Artifact CV leaderboard</h2>
        <p>See how active public builds for this character rank by total artifact Crit Value.</p>
        <a class="button" href="${url('leaderboards', character.id)}">View leaderboard</a>
      </section>` : ''}
    </div>`;
}

const artifactSlots = ['Flower', 'Plume', 'Sands', 'Goblet', 'Circlet'];

export function build(build, settings, mode = 'card', embedded = false) {
  if (!build) return errorPage('This character build is unavailable.');
  const total = buildCV(build);
  const player = `${escapeText(build.playerName)} · ${publicUid(build.uidLastFour)} · ${regionLabel(build.region)}`;
  const score = total === null ? '—' : total.toFixed(1);
  const gameCharacter = build.characterId?.replace(/^c-/, '');
  return `${embedded ? '' : `<a class="back" href="${url('players', build.playerId)}">Player profile</a>
    <h1 class="${build.savedName ? 'saved-title' : 'sr-only'}">${escapeText(build.savedName ?? build.name)}</h1>`}
    ${build.savedName ? `<p class="saved-build-caption">Saved ${date(build.savedAt)} · ${build.public ? 'Public' : 'Private'}</p>` : ''}
    ${!build.savedName && build.current === false ? '<p class="saved-build-caption">Previously imported · Retained build</p>' : ''}
    ${!embedded ? `<div class="build-section-heading"><h2>${build.savedName ? 'Saved Builds' : 'Character Builds'}</h2>
      ${build.savedName ? '' : '<label class="current-builds-toggle"><input type="checkbox" data-current-builds> Current Builds</label>'}</div>` : ''}
    <div class="build-switcher">
      ${embedded ? '' : `<nav class="character-selector" id="build-characters" aria-label="${build.savedName ? 'Saved builds' : 'Showcase characters'}">${characterSelector([build], build)}</nav>`}
      <div class="build-view-switch" role="group" aria-label="Showcase view">
        <button class="button" data-build-view="card" type="button" aria-pressed="${mode === 'card'}">Card View</button>
        <button class="button" data-build-view="detail" type="button" aria-pressed="${mode === 'detail'}">Detailed View</button>
      </div>
    </div>
    <div id="build-card-view"${mode === 'detail' ? ' hidden' : ''}>${personalCard(build, settings)}</div>
    <div id="build-detailed-view"${mode === 'card' ? ' hidden' : ''}>
    <div class="page-heading"><h2>${escapeText(build.name)}</h2><p>${player}</p></div>
    <div class="detail-grid">
      <section class="panel details">
        ${image(build.portrait ?? build.artwork, 'build-portrait')}
        
        ${facts([['Element', build.element], ['Level', build.level], ['Constellations', build.constellations],
          ['Weapon', build.weapon?.name], ['Refinement', build.weapon?.refinement], ['Weapon level', build.weapon?.level]])}
        ${build.weapon ? gameDetails(`${image(build.weapon.icon, 'avatar')}<span>${escapeText(build.weapon.name)}</span>`,
          tooltipAttributes('weapon', build.weapon.itemId, { level: build.weapon.level, index: build.weapon.refinement, promote: build.weapon.promote })) : ''}
        <h2>Talents</h2>
        <ul class="icon-list">${(build.talents ?? []).map(([label, level, art, index]) => {
          const details = `${image(art, 'avatar')}${escapeText(label)}`;
          const attributes = level && Number.isInteger(index) ? tooltipAttributes('talent', gameCharacter, { level, index }) : '';
          return `<li>${gameDetails(details, attributes)} <strong>Lv. ${escapeText(level)}</strong></li>`;
        }).join('')}</ul>
        <h2>Constellations</h2><ul class="icon-list constellations">${Array.from({ length: 6 }, (_, index) =>
          `<li>${gameDetails(`${image(build.constellationIcons?.[index], 'avatar')}<span>C${index + 1} · ${index < build.constellations ? 'Unlocked' : 'Locked'}</span>`,
            tooltipAttributes('constellation', gameCharacter, { index: index + 1 }))}</li>`).join('')}</ul>
      </section>
      <section class="panel details">
        <h2>Build overview</h2>${facts([['Last update', timestamp(build.updatedAt)], ['Total artifact CV', score],
          ...(leaderboardsEnabled ? [['Rank', build.rank], ['Top', build.topPercent == null ? null : `${build.topPercent}%`]] : [])])}
        <h2>Character statistics</h2>${facts(build.stats ?? [])}
        <h2>Artifact set bonuses</h2>${build.setBonuses?.length ? `<ul>${build.setBonuses.map(bonus => `<li>${escapeText(bonus)}</li>`).join('')}</ul>` : '<p>No active set bonuses available.</p>'}
      </section>
    </div>
    <section class="artifact-section"><h2>Artifacts · ${score} Total CV</h2>
      <p>CV ratings only measure CRIT Rate × 2 + CRIT DMG from artifact substats.</p>
      <div class="artifact-grid">${artifactSlots.map((slot, index) => {
        const artifact = build.artifacts?.[slot];
        const cv = artifactCV(artifact);
        return `<article class="panel details"><h3>${slot}</h3>
          ${artifact ? gameDetails(`${image(artifact.icon, 'avatar')}<strong>${escapeText(artifact.name)}</strong>`, tooltipAttributes('artifact', artifact.setId, { index })) : ''}
          ${facts([['Rarity', artifact?.rarity], ['Level', artifact?.level], ['Main stat', artifact?.mainStat], ['Crit Value', cv?.toFixed(1)], ['CV rating', artifactRating(cv)]])}
          <h4>Substats</h4>${artifact?.substats?.length ? facts(artifact.substats) : '<p>—</p>'}
        </article>`;
      }).join('')}</div>
    </section>
    </div>
    <div class="actions card-actions">
      <button id="export-card" class="button primary" type="button">Download PNG</button>
      ${!build.savedName || build.public ? '<button id="share-build" class="button" type="button">Share</button>' : ''}
      <button id="display-card" class="button" type="button" aria-haspopup="dialog">Display settings</button>
      ${leaderboardsEnabled ? `<a class="button" href="${url('leaderboards', build.characterId)}">Leaderboard</a>` : ''}
      <span id="saved-build-actions" class="actions"></span>
      <span id="build-status" role="status"></span>
    </div>
    <aside id="game-tooltip" class="game-tooltip" aria-label="Enka game details" hidden>
      <div class="game-tooltip-header"><strong>Game details</strong><button class="button" type="button" aria-label="Close game details">×</button></div>
      <p role="status"></p><div class="game-tooltip-body"></div>
    </aside>
    <dialog id="card-settings" aria-labelledby="card-settings-title">
      <form method="dialog" class="dialog-close"><button type="submit" class="button" aria-label="Close display settings">×</button></form>
      <h2 id="card-settings-title">Display settings</h2>
      <div class="account-form">
        <label class="account-checkbox"><input type="checkbox" name="showName"${settings?.showName !== false ? ' checked' : ''}>Show player name</label>
        <label class="account-checkbox"><input type="checkbox" name="showUid"${settings?.showUid !== false ? ' checked' : ''}>Show masked UID</label>
      </div>
      <p>These settings apply to Card View and PNG downloads.</p>
    </dialog>`;
}


export function changelog() {
  return `${heading('Changelog', 'Follow updates to Leyra as the project develops.')}
    <article class="panel details prose">
      <div class="release-meta"><span class="version">v${release.version}</span><time datetime="${release.date}">${date(release.date)}</time></div>
      <h2>${release.title}</h2><p>${release.summary}</p>
      ${Object.entries(release.changes).map(([category, items]) => `<h3>${category}</h3><ul>${items.map(item => `<li>${item}</li>`).join('')}</ul>`).join('')}
    </article>
    ${[showcaseRelease, previousRelease].map(entry => `<article class="panel details prose directory"><div class="release-meta">
      <span class="version">v${entry.version}</span><time datetime="${entry.date}">${date(entry.date)}</time></div>
      <h2>${entry.title}</h2><p>${entry.summary}</p></article>`).join('')}`;
}

export function about() {
  return `${heading('About Leyra', 'Beyond your build.')}
    <section class="panel details prose">
      <h2>A closer look at your builds</h2>
      <p>Leyra is an independent, unofficial, non-commercial Genshin Impact fan project for browsing player profiles worldwide, character showcases, and the stats and artifacts behind each build.</p>
      <h2>Public profiles and privacy</h2>
      <p>Leyra keeps the latest imported build for each character. Verified owners can save named snapshots and choose who can view them. Anyone can request a manual refresh when Enka’s cooldown ends. Full UIDs are encrypted and used on the server for refresh. Player names and the last four UID digits are public, and share links use opaque identifiers. Use the removal request on a profile to ask Leyra to suppress future imports.</p>
      <h2>Credits</h2>
      <p>Genshin Impact and its game content belong to <a href="https://www.hoyoverse.com/">HoYoverse</a>. <a href="https://enka.network/">Enka Network</a> provides public showcase data, game metadata, and Tooltips v2. Tooltip descriptions and game data come from <a href="https://gi.yatta.moe/">Project Amber</a>.</p>
      <p>Leyra has no affiliation with HoYoverse.</p>
    </section>`;
}

export function leaderboards(characters) {
  return `${heading('Leaderboards', 'Choose a character to see active public builds ranked by total artifact Crit Value.')}
    <section class="panel"><div class="character-grid">${characterCards(characters, 'leaderboards')}</div></section>`;
}

export function leaderboard(character) {
  return `<a class="back" href="#leaderboards">All leaderboards</a>
    ${heading(`${escapeText(character.name)} leaderboard`, 'Ranking uses the combined Crit Value of five equipped artifacts. Tied scores share the same rank.')}
    <section class="panel">
      <form class="filters" id="leaderboard-filters">${search('Search ranked players', 'Player name or last four UID digits')}${select('region', 'Server', regions)}<button class="button">Search</button></form>
      <div id="leaderboard-results" aria-live="polite"></div>
    </section>`;
}

export function rankedResults({ rows, total, eligible }, offset, character) {
  const count = `<p class="feedback">${eligible} eligible ranked ${eligible === 1 ? 'build' : 'builds'}</p>`;
  if (!rows.length) return count + empty('builds', 'No matching builds', 'Only complete, active public builds appear here.') + pagination(total, offset);
  return `${count}<div class="table-wrap" role="region" aria-label="Leaderboard results" tabindex="0">
    <table><thead><tr><th scope="col">Rank</th><th scope="col">Player</th><th scope="col">UID</th><th scope="col">Server</th><th scope="col">Total CV</th><th scope="col">Top</th></tr></thead>
    <tbody>${rows.map(row => `<tr><td>${row.rank}</td><td><a class="identity" href="${url('builds', row.id)}">${image(character.artwork, 'avatar')}${escapeText(row.playerName)}</a></td>
      <td class="mono">${publicUid(row.uidLastFour)}</td><td>${regionLabel(row.region)}</td><td>${row.totalCv.toFixed(1)}</td><td>${row.topPercent}%</td></tr>`).join('')}</tbody></table>
  </div>${pagination(total, offset)}`;
}
