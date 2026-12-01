// The parent gives this frame an opaque origin with sandbox="allow-scripts".
(() => {
  const parentOrigin = new URL(document.URL).origin;
  const report = state => parent.postMessage({ type: 'leyra-enka-tooltip', state }, parentOrigin);
  const fields = new URLSearchParams(location.search);
  const kind = fields.get('type');
  const id = fields.get('id');
  if (!['weapon', 'artifact', 'talent', 'constellation'].includes(kind) || !/^\d{1,10}(?:-\d{1,10})?$/.test(id ?? '')) {
    report('unavailable');
    return;
  }
  const target = document.createElement('span');
  target.hidden = true;
  target.dataset.giType = kind;
  target.dataset.giId = id;
  target.dataset.giLang = 'EN';
  target.dataset.giNoIcon = 'true';
  for (const [field, attribute] of [['index', 'giIndex'], ['level', 'giLevel'], ['promote', 'giPromote']]) {
    const value = fields.get(field);
    if (/^\d{1,3}$/.test(value ?? '')) target.dataset[attribute] = value;
  }
  document.body.append(target);
  const observer = new MutationObserver(() => {
    const card = document.querySelector('.AmbrTooltip');
    if (!card || card.style.display === 'none') return;
    const scroll = card.querySelector('.scrollContent');
    if (scroll) {
      scroll.tabIndex = 0;
      scroll.setAttribute('aria-label', 'Game details');
    }
    observer.disconnect();
    clearTimeout(timeout);
    report('ready');
  });
  const timeout = setTimeout(() => {
    observer.disconnect();
    report('unavailable');
  }, 7500);
  observer.observe(document.body, { childList: true, subtree: true });
  const activate = setInterval(() => {
    if (!window.__ambrTooltip__?.gi || !window.doT || !window.exprEval || !target.__giTooltip__) return;
    clearInterval(activate);
    target.dispatchEvent(new MouseEvent('mouseenter'));
    target.dispatchEvent(new MouseEvent('mousemove', { clientX: 24, clientY: 72 }));
  }, 50);
  setTimeout(() => clearInterval(activate), 7400);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') report('close');
  });
})();
