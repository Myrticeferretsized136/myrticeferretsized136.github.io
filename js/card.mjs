import { isGameAsset } from './game.mjs';
import { personalCard } from './personal-card.mjs?v=20261201.13';

const width = 1200;

const stylesheet = new URL('../assets/build-card.css?v=20261202.29', import.meta.url);

async function inlineImage(image) {
  if (image.classList.contains('card-footer-brand')) return;
  if (image.getAttribute('src') === 'assets/leyra.svg') { image.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="16" fill="#231c36" stroke="#483768" stroke-width="2"/><path d="M32 9c2.8 13.3 9.7 20.2 23 23-13.3 2.8-20.2 9.7-23 23-2.8-13.3-9.7-20.2-23-23 13.3-2.8 20.2-9.7 23-23Z" fill="#c6a9ff"/><path d="m32 23 9 9-9 9-9-9Z" fill="#241b37"/></svg>'); return; }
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

  frame.style.position = 'absolute'; frame.style.left = '-10000px'; document.body.append(frame);
  const height = Math.ceil(frame.getBoundingClientRect().height);
  frame.remove(); frame.style.position = ''; frame.style.left = '';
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
