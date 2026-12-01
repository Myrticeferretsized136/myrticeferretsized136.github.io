import { isGameAsset } from './game.mjs';
import { personalCard } from './personal-card.mjs?v=20261201.9';

const width = 1200;
const height = 500;
const stylesheet = new URL('../assets/build-card.css?v=20261201.9', import.meta.url);

async function inlineImage(image) {
  const sources = [image.getAttribute('src'), ...(image.dataset.portraitFallback ?? '').split(' ')];
  for (const source of sources.filter(isGameAsset)) {
    try {
      const response = await fetch(source, { signal: AbortSignal.timeout(3000), referrerPolicy: 'no-referrer' });
      if (!response.ok || !/^image\/(?:png|jpeg)\b/i.test(response.headers.get('content-type') ?? '')) continue;
      const data = await response.blob();
      const url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(data);
      });
      image.src = url;
      if (source !== sources[0]) image.classList.add('card-portrait-fallback');
      return;
    } catch {
      // Continue with the next permitted portrait.
    }
  }
  if (image.classList.contains('card-splash')) {
    image.remove();
  } else {
    const placeholder = document.createElement('span');
    placeholder.className = `${image.className} image-placeholder`;
    image.replaceWith(placeholder);
  }
}

export async function downloadCard(build, settings) {
  const template = document.createElement('template');
  template.innerHTML = personalCard(build, settings);
  const frame = template.content.firstElementChild;
  const css = await fetch(stylesheet).then(response => {
    if (!response.ok) throw new Error('Card styling is unavailable');
    return response.text();
  });
  const style = document.createElement('style');
  style.textContent = css;
  frame.prepend(style);
  frame.style.width = `${width}px`;
  await Promise.all([...frame.querySelectorAll('img')].map(inlineImage));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height * 2}" viewBox="0 0 ${width} ${height}"><foreignObject width="${width}" height="${height}">${new XMLSerializer().serializeToString(frame)}</foreignObject></svg>`;
  const rendered = new Image();
  rendered.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await rendered.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  context.drawImage(rendered, 0, 0);
  const download = document.createElement('a');
  download.href = canvas.toDataURL('image/png');
  download.download = 'leyra-showcase.png';
  download.click();
}
