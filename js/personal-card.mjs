import { artifactCV, artifactRating, buildCV, slots } from './cv.mjs';
import { publicUid } from './data.mjs?v=20261201.5';
import { friendshipLevel } from './friendship.mjs';
import { gameAsset, isGameAsset } from './game.mjs';
import { icon } from './icons.mjs?v=20261201.2';

const themes = {
  Anemo: ['#78ddbd', '#173931'], Geo: ['#efce83', '#433417'],
  Electro: ['#d4a3ff', '#392751'], Dendro: ['#c5e28c', '#303c21'],
  Hydro: ['#8ad6ff', '#15374d'], Pyro: ['#ffb4a1', '#462421'], Cryo: ['#aeeafb', '#1d384b'],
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
  const [accent, shade] = Object.hasOwn(themes, build.element) ? themes[build.element] : ['#c8acfa', '#302041'];
  const friendship = friendshipLevel(build.friendship);
  return {
    ...build, accent, shade, friendship, maskedUid: settings.showUid === false ? null : publicUid(build.uidLastFour),
    displayName: settings.showName === false ? null : build.playerName,
    total: buildCV(build),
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

function statList(entries, className) {
  return `<dl class="${className}">${entries.map(([label, value]) => `<div><dt>${cardText(label)}</dt><dd>${cardText(displayStat(value))}</dd></div>`).join('')}</dl>`;
}

function stars(rarity) {
  return Number.isInteger(rarity) && rarity >= 1 && rarity <= 5
    ? `<span class="card-rarity" aria-label="${rarity} stars">${'★'.repeat(rarity)}</span>` : '';
}

export function characterSelector(builds, selected) {
  return builds.map(build => `<a class="portrait-choice" href="#builds/${encodeURIComponent(build.id)}"
    title="${cardText(build.name)}" aria-label="${cardText(build.name)}"${build.id === selected.id ? ' aria-current="true"' : ''}>
    ${asset(build.portrait ?? build.artwork, 'selector-image')}<span>${cardText(build.name)}</span></a>`).join('');
}

export function personalCard(build, settings) {
  const data = personalCardData(build, settings);
  const art = portraitSources(build);
  const stamp = build.updatedAt ? new Date(build.updatedAt).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : null;
  const identification = [data.displayName, data.maskedUid].filter(value => value && value !== '—');
  const weapon = data.weapon;
  return `<article class="personal-card" style="--card-accent:${data.accent};--card-shade:${data.shade}" aria-labelledby="personal-card-title">
    <div class="card-character">
      ${art.length ? `<img class="card-splash" data-fallback data-portrait-fallback="${cardText(art.slice(1).join(' '))}"
        src="${cardText(art[0])}" alt="" referrerpolicy="no-referrer">` : ''}
      <div class="card-brand"><img src="assets/leyra.svg" width="24" height="24" alt=""> Leyra</div>
      <div class="card-character-info">
        <p class="card-element">${cardText(build.element)} ${build.weaponType ? `· ${cardText(build.weaponType)}` : ''}</p>
        <h2 id="personal-card-title">${cardText(build.name)}</h2>
        <div class="card-vitals">
          ${build.level != null ? `<span>Lv. ${cardText(build.level)}</span>` : ''}
          ${data.friendship ? `<span class="card-heart${data.friendship === 10 ? ' friendship-max' : ''}" aria-label="Friendship level ${data.friendship}">${icon('heart')} ${data.friendship}</span>` : ''}
          ${build.constellations != null ? `<span>C${cardText(build.constellations)}</span>` : ''}
        </div>
        ${build.constellationIcons?.length ? `<div class="card-constellations" aria-label="Constellations">${build.constellationIcons.map((src, index) =>
          `<span class="card-skill ${index >= build.constellations ? 'card-locked' : ''}" title="Constellation ${index + 1}, ${index < build.constellations ? 'unlocked' : 'locked'}">${asset(src, 'card-icon')}</span>`).join('')}</div>` : ''}
        ${build.talents?.length ? `<div class="card-talents" aria-label="Talents">${build.talents.map(([name, level, src]) =>
          `<span class="card-skill" title="${cardText(name)}: level ${cardText(level)}">${asset(src, 'card-icon')}<b>${cardText(level)}</b></span>`).join('')}</div>` : ''}
      </div>
    </div>
    <div class="card-loadout">
      <h3>Weapon</h3>
      ${weapon ? `<div class="card-weapon">${asset(weapon.icon, 'card-weapon-icon')}<div><strong>${cardText(weapon.name)}</strong>
        <p>${[weapon.level != null ? `Lv. ${cardText(weapon.level)}` : null, weapon.refinement != null ? `R${cardText(weapon.refinement)}` : null].filter(Boolean).join(' · ')}</p></div></div>`
        : '<p class="card-unavailable">Weapon unavailable</p>'}
      <h3>Character stats</h3>
      ${data.stats?.length ? statList(data.stats, 'card-stats') : '<p class="card-unavailable">Stats unavailable</p>'}
      <h3>Active set bonuses</h3>
      ${data.setBonuses?.length ? `<ul class="card-sets">${data.setBonuses.map(name => `<li>${cardText(name)}</li>`).join('')}</ul>`
        : '<p class="card-unavailable">No set bonuses reported</p>'}
    </div>
    <div class="card-equipment">
      <div class="card-equipment-heading"><h3>Artifacts</h3><span><strong>${data.total?.toFixed(1) ?? '—'}</strong> Total CV</span></div>
      ${data.rows.map(({ slot, artifact, cv, rating }) => `<section class="card-artifact" aria-label="${slot}">${artifact ?
        `${asset(artifact.icon, 'card-artifact-icon')}
        <div class="card-artifact-body">
          <div class="card-artifact-top"><strong title="${cardText(artifact.name)}">${cardText(artifact.name)}</strong>
            ${cv === null ? '' : `<span class="card-artifact-cv" title="CV-based rating">${cv.toFixed(1)} CV · ${rating}</span>`}</div>
          <div class="card-artifact-main"><span>${cardText(artifact.mainStat)}</span>
            <span class="card-artifact-meta">${stars(artifact.rarity)}${artifact.level != null ? ` <span>+${cardText(artifact.level)}</span>` : ''}</span></div>
          ${artifact.substats?.length ? statList(artifact.substats, 'card-substats') : ''}</div>`
        : `<p class="card-unavailable">${slot} · No artifact reported</p>`}</section>`).join('')}
    </div>
    <footer class="personal-card-foot"><span>${identification.map(cardText).join(' · ')}</span><span>${stamp ? `Updated ${cardText(stamp)}` : 'leyraindex.github.io'}</span></footer>
  </article>`;
}
