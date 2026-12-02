import { artifactCV, artifactRating, buildCV, slots } from './cv.mjs';
import { publicUid } from './data.mjs?v=20261202.43';
import { gameAsset, isGameAsset } from './game.mjs';
import { icon } from './icons.mjs?v=20261201.9';

const themes = {
  Anemo: ['#b2ffe5', '#257963', '#102f2e'],
  Geo: ['#ffe2a1', '#97642a', '#392a20'],
  Electro: ['#edd3ff', '#7546a4', '#292041'],
  Dendro: ['#e1ffa3', '#5b7d29', '#27351b'],
  Hydro: ['#c5edff', '#2876aa', '#192d47'],
  Pyro: ['#ffdcc0', '#9d263c', '#32121e'],
  Cryo: ['#cdfaff', '#285c94', '#202345'],
};
const statIcons = {
  'Max HP': 'heart', ATK: 'sword', DEF: 'shield', 'Elemental Mastery': 'spark',
  'Energy Recharge': 'energy', 'CRIT Rate': 'target', 'CRIT DMG': 'sword', 'Healing Bonus': 'heart',
};
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const number = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });
export const displayStat = value => typeof value === 'number' ? number.format(value) : value;
export const cardText = value => String(value ?? '—').replace(/[&<>"']/g, char => entities[char]);

export function portraitSources(build) {
  const sources = [build.portrait, build.artwork].filter(isGameAsset);
  const name = sources.map(source => source.match(/\/UI_AvatarIcon_(?:Side_)?([\w]+)\.png$/)?.[1]).find(Boolean);
  return [...new Set([name && gameAsset(`UI_Gacha_AvatarImg_${name}`), ...sources].filter(Boolean))];
}

export function personalCardData(build, settings = {}) {
  const [accent, shade, base] = Object.hasOwn(themes, build.element) ? themes[build.element] : ['#eadbff', '#67508c', '#302041'];
  return {
    ...build, accent, shade, base, maskedUid: settings.showUid === false ? null : publicUid(build.uidLastFour),
    displayName: settings.showName === false ? null : build.playerName,
    total: buildCV(build),
    incomplete: Object.values(build.artifacts ?? {}).some(piece => piece && (!piece.mainStat || !Array.isArray(piece.substats))),
    rows: slots.map(slot => {
      const artifact = build.artifacts?.[slot];
      const cv = artifactCV(artifact);
      return { slot, artifact, cv, rating: artifactRating(cv) };
    }),
  };
}

function asset(source, className) {
  return isGameAsset(source)
    ? `<img class="${className}" data-fallback src="${cardText(source)}" alt="" referrerpolicy="no-referrer">`
    : `<span class="${className} image-placeholder">${icon('star')}</span>`;
}

function statList(entries, className, withIcons = false) {
  return `<dl class="${className}">${entries.map(([label, value]) => `<div><dt>${withIcons ? icon(Object.hasOwn(statIcons, label) ? statIcons[label] : 'spark') : ''}${cardText(label)}</dt><dd>${cardText(displayStat(value))}</dd></div>`).join('')}</dl>`;
}

function stars(rarity) {
  return Number.isInteger(rarity) && rarity >= 1 && rarity <= 5
    ? `<span class="card-rarity" aria-label="${rarity} stars">${'★'.repeat(rarity)}</span>` : '';
}

function dateOnly(value) {
  return Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '—';
}

export function characterSelector(builds, selected) {
  return builds.map(build => {
    const saved = build.id?.startsWith('s-');
    const label = build.savedName ?? build.name;
    return `<a class="portrait-choice${saved ? ' saved-portrait-choice' : ''}" href="#${saved ? 'saved' : 'builds'}/${encodeURIComponent(build.id)}"
      title="${cardText(label)}" aria-label="${cardText(label)}"${build.id === selected?.id ? ' aria-current="true"' : ''}>
      ${asset(build.portrait ?? build.artwork, 'selector-image')}<span>${cardText(label)}</span>
      ${saved ? `<small>${cardText(dateOnly(build.savedAt))}${build.public ? '' : ' · Private'}</small>` : `${build.current === false ? '<small>Retained</small>' : ''}
      `}</a>`;
  }).join('');
}

export function personalCard(build, settings) {
  const data = personalCardData(build, settings);
  const art = portraitSources(build);
  const stamp = build.updatedAt ? new Date(build.updatedAt).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : null;
  const identification = [data.displayName, data.maskedUid].filter(value => value && value !== '—');
  const weapon = data.weapon;
  return `<div class="build-card-frame"><article class="personal-card" style="--card-accent:${data.accent};--card-shade:${data.shade};--card-base:${data.base}" aria-labelledby="personal-card-title">
    <div class="card-character">
      ${art.length ? `<img class="card-splash" data-fallback data-portrait-fallback="${cardText(art.slice(1).join(' '))}"
        src="${cardText(art[0])}" alt="" referrerpolicy="no-referrer">` : ''}
      
      <div class="card-character-info">
        <p class="card-element">${cardText(build.element)} ${build.weaponType ? `· ${cardText(build.weaponType)}` : ''}</p>
        <h2 id="personal-card-title">${cardText(build.name)}</h2>
        <div class="card-vitals">
          ${build.level != null ? `<span>Lv. ${cardText(build.level)}</span>` : ''}

          ${build.constellations != null ? `<span>C${cardText(build.constellations)}</span>` : ''}
        </div>
      </div>
        ${build.constellationIcons?.length ? `<div class="card-constellations" aria-label="Constellations">${build.constellationIcons.map((src, index) =>
          `<span class="card-skill ${index >= build.constellations ? 'card-locked' : ''}" title="Constellation ${index + 1}, ${index < build.constellations ? 'unlocked' : 'locked'}">${asset(src, 'card-icon')}</span>`).join('')}</div>` : ''}
        ${build.talents?.length ? `<div class="card-talents" aria-label="Talents">${build.talents.map(([name, level, src]) =>
          `<span class="card-skill" title="${cardText(name)}: level ${cardText(level)}">${asset(src, 'card-icon')}<b>${cardText(level)}</b></span>`).join('')}</div>` : ''}
      </div>
    <div class="card-loadout" aria-label="Weapon, character stats and active sets">
      ${weapon ? `<div class="card-weapon">${asset(weapon.icon, 'card-weapon-icon')}<div><strong>${cardText(weapon.name)}</strong>
        <p>${[weapon.level != null ? `Lv. ${cardText(weapon.level)}` : null, weapon.refinement != null ? `R${cardText(weapon.refinement)}` : null].filter(Boolean).join(' · ')}</p></div></div>`
        : '<p class="card-unavailable">Weapon unavailable</p>'}
      ${data.stats?.length ? statList(data.stats.filter(([label, value]) => label !== 'Healing Bonus' || !/^0(?:\.0+)?%?$/.test(String(value))), data.stats.length > 11 ? 'card-stats card-stats-dense' : 'card-stats', true) : '<p class="card-unavailable">Stats unavailable</p>'}
      ${data.setBonuses?.length ? `<ul class="card-sets">${data.setBonuses.map(name => `<li>${icon('spark')}${cardText(name)}</li>`).join('')}</ul>`
        : '<p class="card-unavailable">No set bonuses reported</p>'}
    </div>
    <div class="card-equipment" aria-label="Artifacts">
      <div class="card-equipment-heading"><span><strong>${data.total?.toFixed(1) ?? '—'}</strong> Total CV</span></div>
      ${data.rows.map(({ slot, artifact, cv, rating }) => `<section class="card-artifact" aria-label="${slot}">${artifact ?
        `${asset(artifact.icon, 'card-artifact-icon')}
        <div class="card-artifact-body">
          <div class="card-artifact-top"><strong title="${cardText(artifact.name)}">${cardText(artifact.name)}</strong>
            </div>
          <div class="card-artifact-main"><span>${cardText(artifact.mainStat ?? 'Main stat unavailable')}</span>
            <span class="card-artifact-meta">${stars(artifact.rarity)}${artifact.level != null ? ` <span>+${cardText(artifact.level)}</span>` : ''}</span></div>
          ${artifact.substats?.length ? statList(artifact.substats, 'card-substats') : ''}
          ${cv === null ? '' : `<span class="card-artifact-cv" data-rating="${cardText(rating)}" title="CV-based rating">${cv.toFixed(1)} CV · ${rating}</span>`}</div>`
        : `<p class="card-unavailable">${slot} · No artifact reported</p>`}</section>`).join('')}
    </div>
    <footer class="personal-card-foot"><span>${identification.map(cardText).join(' · ')}</span><span>${stamp ? `Updated ${cardText(stamp)}` : 'leyraindex.github.io'}</span><span class="card-footer-brand"><img src="assets/leyra.svg" alt=""> Leyra.</span></footer>
  </article></div>${data.incomplete && build.playerId && !build.savedName ? `<p class="card-refresh-note">This snapshot is missing artifact values. <a href="#players/${encodeURIComponent(build.playerId)}">Refresh the player profile</a> to retrieve the latest showcase.</p>` : ''}`;
}
