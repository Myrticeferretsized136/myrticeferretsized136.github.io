import { isGameAsset } from './game.mjs';
import { displayStat, personalCardData, portraitSources } from './personal-card.mjs';

function loadArt(source) {
  if (!isGameAsset(source) || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    const image = new Image();
    const timeout = setTimeout(() => resolve(null), 3000);
    image.crossOrigin = 'anonymous';
    image.referrerPolicy = 'no-referrer';
    image.onload = () => { clearTimeout(timeout); resolve(image); };
    image.onerror = () => { clearTimeout(timeout); resolve(null); };
    image.src = source;
  });
}

async function firstArt(sources) {
  for (const source of sources) {
    const image = await loadArt(source);
    if (image) return image;
  }
  return null;
}

function drawArt(context, image, x, y, width, height) {
  if (!image) return;
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  context.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
}

export async function downloadCard(build, settings) {
  const data = personalCardData(build, settings);
  const [splash, weapon, artifacts, constellations, talents] = await Promise.all([
    firstArt(portraitSources(build)), loadArt(data.weapon?.icon),
    Promise.all(data.rows.map(row => loadArt(row.artifact?.icon))),
    Promise.all((build.constellationIcons ?? []).map(loadArt)),
    Promise.all((build.talents ?? []).map(([, , src]) => loadArt(src))),
  ]);
  const width = 1200;
  const height = Math.max(626, 205 + (data.stats?.length ?? 0) * 21 + (data.setBonuses?.length ?? 1) * 21);
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.scale(2, 2);

  const paint = (text, x, y, size, color = '#f5effa', weight = 500, maxWidth = 350) => {
    context.fillStyle = color;
    context.font = `${weight} ${size}px system-ui`;
    context.fillText(String(text ?? '—'), x, y, maxWidth);
  };
  const rect = (color, x, y, w, h) => {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  };
  const muted = '#b7aec3';
  const base = context.createLinearGradient(0, 0, width * .75, height);
  base.addColorStop(0, data.shade);
  base.addColorStop(.55, '#181320');
  base.addColorStop(1, '#100e16');
  rect(base, 0, 0, width, height);
  rect('#ffffff0e', 408, 20, 1, height - 65);
  rect('#ffffff0e', 701, 20, 1, height - 65);
  drawArt(context, splash, -27, 44, 451, height - 177);
  const veil = context.createLinearGradient(0, height - 247, 0, height - 120);
  veil.addColorStop(0, '#15101c00');
  veil.addColorStop(1, '#15101cf5');
  rect(veil, 0, height - 247, 408, 219);
  paint('✦  LEYRA', 23, 39, 18, data.accent, 750);
  const identityY = height - 168;
  paint([build.element, build.weaponType].filter(Boolean).join(' · '), 23, identityY - 38, 13, data.accent, 700);
  paint(build.name, 23, identityY, 38, '#f5effa', 750, 360);
  paint([build.level != null && `Lv. ${build.level}`, build.constellations != null && `C${build.constellations}`]
    .filter(Boolean).join('  ·  '), 23, identityY + 27, 17, '#f5effa', 650);
  if (data.friendship !== null) paint(`♥  Friendship Lv. ${data.friendship}`, 155, identityY + 27, 17,
    data.friendship === 10 ? '#e2c9ff' : '#c8acfa', data.friendship === 10 ? 750 : 550, 213);
  constellations.forEach((image, index) => {
    context.globalAlpha = index < build.constellations ? 1 : .36;
    drawArt(context, image, 23 + index * 36, identityY + 44, 29, 29);
    context.globalAlpha = 1;
  });
  (build.talents ?? []).forEach(([name, level], index) => {
    const x = 25 + index * 97;
    drawArt(context, talents[index], x, identityY + 83, 24, 24);
    paint(level != null ? `Lv. ${level}` : name, x + 29, identityY + 100, 13, '#f5effa', 650, 63);
  });

  paint('WEAPON', 427, 35, 13, data.accent, 700);
  drawArt(context, weapon, 429, 50, 62, 62);
  paint(data.weapon?.name, 499, 76, 17, '#f5effa', 700, 178);
  paint([data.weapon?.level != null && `Lv. ${data.weapon.level}`, data.weapon?.refinement != null && `R${data.weapon.refinement}`]
    .filter(Boolean).join(' · '), 499, 100, 14, muted, 500);
  paint('CHARACTER STATS', 427, 139, 13, data.accent, 700);
  let y = 163;
  for (const [label, value] of data.stats ?? []) {
    paint(label, 427, y, 14, muted, 500, 177);
    paint(displayStat(value), 604, y, 14, '#f5effa', 700, 78);
    y += 21;
  }
  paint('ACTIVE SET BONUSES', 427, y + 13, 13, data.accent, 700);
  for (const name of data.setBonuses?.length ? data.setBonuses : ['No set bonuses reported']) {
    y += 21;
    paint(name, 427, y + 13, 14, muted, 500, 250);
  }

  paint('ARTIFACTS', 720, 36, 13, data.accent, 700);
  paint(`${data.total?.toFixed(1) ?? '—'}  Total CV`, 1010, 36, 17, data.accent, 750, 166);
  data.rows.forEach(({ slot, artifact, cv, rating }, index) => {
    const rowY = 52 + index * 104;
    rect('#ffffff08', 714, rowY, 473, 97);
    if (!artifact) {
      paint(`${slot} · No artifact reported`, 731, rowY + 29, 14, muted);
      return;
    }
    drawArt(context, artifacts[index], 724, rowY + 12, 57, 57);
    paint(artifact.name, 789, rowY + 20, 16, '#f5effa', 700, 218);
    if (cv !== null) paint(`${cv.toFixed(1)} CV · ${rating}`, 1012, rowY + 20, 13, data.accent, 650, 170);
    paint(artifact.mainStat, 789, rowY + 42, 14, '#f5effa', 650, 222);
    const rarity = Number.isInteger(artifact.rarity) && artifact.rarity >= 1 && artifact.rarity <= 5 ? '★'.repeat(artifact.rarity) : '';
    paint([rarity, artifact.level != null && `+${artifact.level}`].filter(Boolean).join('  '), 1012, rowY + 42, 13, '#efce83', 650);
    (artifact.substats ?? []).forEach(([label, value], sub) => {
      const col = sub % 2;
      const x = 789 + col * 191;
      const line = rowY + 65 + Math.floor(sub / 2) * 19;
      paint(label, x, line, 12, muted, 500, 128);
      paint(displayStat(value), x + 130, line, 12, '#f5effa', 700, 51);
    });
  });
  rect('#ffffff12', 20, height - 34, width - 40, 1);
  paint([data.displayName, data.maskedUid].filter(value => value && value !== '—').join(' · '),
    23, height - 12, 13, muted, 500, 560);
  paint('Beyond your build.  ·  leyraindex.github.io', 877, height - 12, 13, muted, 500, 295);

  const download = document.createElement('a');
  download.href = canvas.toDataURL('image/png');
  download.download = 'leyra-showcase.png';
  download.click();
}
