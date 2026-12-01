import { friendshipLevel } from './friendship.mjs';
import { regionLabel } from './regions.mjs';
import { artifactCV, buildCV, slots } from './cv.mjs';
import { publicUid } from './data.mjs?v=20261201.2';

export function downloadCard(build) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 620;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  const paint = (text, x, y, size, color = '#f5effa', weight = 500, width = 840) => {
    context.fillStyle = color;
    context.font = `${weight} ${size}px system-ui`;
    context.fillText(String(text ?? '—'), x, y, width);
  };
  context.fillStyle = '#14111b';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#231c36';
  context.fillRect(30, 30, 900, 202);
  paint('✦  LEYRA', 56, 76, 22, '#c8acfa', 700);
  paint(build.name, 56, 140, 50, '#f5effa', 750);
  paint(`Lv. ${build.level ?? '—'}  ·  ${build.element ?? '—'}  ·  C${build.constellations ?? '—'}`, 56, 182, 23);
  paint(`${build.playerName}  ·  ${publicUid(build.uidLastFour)}  ·  ${regionLabel(build.region)}`, 56, 210, 17, '#c8acfa');
  paint(build.weapon?.name ?? 'Unknown weapon', 56, 284, 28, '#f5effa', 700);
  paint(`${buildCV(build)?.toFixed(1) ?? '—'} total artifact CV`, 56, 320, 21, '#c8acfa');
  slots.forEach((slot, i) => {
    const item = build.artifacts?.[slot];
    const cv = artifactCV(item);
    const y = 357 + i * 36;
    paint(slot, 56, y, 18, '#b0a7bb', 650, 110);
    paint(item?.name ?? '—', 182, y, 19, '#f5effa', 500, 530);
    paint(cv === null ? '—' : `${cv.toFixed(1)} CV`, 749, y, 19, '#c8acfa', 700, 140);
  });
  const friendship = friendshipLevel(build.friendship);
  if (friendship !== null) {
    paint(`♥  Friendship Lv. ${friendship}`, 56, 548, 19, friendship === 10 ? '#e2c9ff' : '#c8acfa', friendship === 10 ? 750 : 550);
  }
  paint('Beyond your build.  ·  leyraindex.github.io', 56, 583, 17, '#b0a7bb');
  const download = document.createElement('a');
  download.href = canvas.toDataURL('image/png');
  download.download = 'leyra-showcase.png';
  download.click();
}
