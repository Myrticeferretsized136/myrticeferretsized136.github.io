export function tooltipAttributes(type, id, fields = {}) {
  const spec = String(id ?? '');
  if (!/^\d{1,10}(?:-\d{1,10})?$/.test(spec) || Number(spec) === 0) return '';
  const params = new URLSearchParams({ type, id: spec });
  for (const [key, value] of Object.entries(fields)) {
    if (Number.isSafeInteger(value) && value >= 0) params.set(key, value);
  }
  return ` data-game-tooltip="${params.toString().replaceAll('&', '&amp;')}" aria-controls="game-tooltip" aria-expanded="false"`;
}

export function gameDetails(content, attributes) {
  return attributes ? `<button class="game-detail-trigger" type="button"${attributes}>${content}<span class="sr-only"> game details</span></button>` : content;
}

export function connectTooltips(content) {
  const panel = content.querySelector('#game-tooltip');
  const body = panel.querySelector('.game-tooltip-body');
  const status = panel.querySelector('[role="status"]');
  const closeButton = panel.querySelector('button');
  let active;
  let frame;
  let pinned = false;
  let hideTimer;
  let loadTimer;

  function close(restoreFocus = false) {
    clearTimeout(hideTimer);
    clearTimeout(loadTimer);
    const previous = active;
    previous?.setAttribute('aria-expanded', 'false');
    active = null;
    frame = null;
    pinned = false;
    panel.hidden = true;
    body.replaceChildren();
    if (restoreFocus) previous?.focus();
  }

  function open(trigger, pin) {
    clearTimeout(hideTimer);
    if (active !== trigger) {
      close();
      active = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      const box = trigger.getBoundingClientRect();
      const left = Math.max(12, Math.min(box.left, innerWidth - 354));
      const top = box.bottom + 410 < innerHeight ? box.bottom : Math.max(12, box.top - 390);
      panel.style.setProperty('--tooltip-left', `${left}px`);
      panel.style.setProperty('--tooltip-top', `${top}px`);
      panel.hidden = false;
      status.textContent = 'Loading game details…';
      frame = document.createElement('iframe');
      frame.title = 'Game details from Enka.Network';
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.referrerPolicy = 'no-referrer';
      frame.hidden = true;
      frame.src = `tooltips/frame.html?${trigger.dataset.gameTooltip}`;
      body.replaceChildren(frame);
      loadTimer = setTimeout(unavailable, 9000);
    }
    pinned ||= pin;
    if (pin) closeButton.focus({ preventScroll: true });
  }

  function unavailable() {
    status.textContent = 'Enka game details are unavailable. Leyra’s build stats are still shown.';
    body.replaceChildren();
    frame = null;
  }

  function scheduleClose() {
    if (!pinned) hideTimer = setTimeout(() => close(), 300);
  }

  for (const trigger of content.querySelectorAll('[data-game-tooltip]')) {
    trigger.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && !pinned) open(trigger, false);
    });
    trigger.addEventListener('pointerleave', scheduleClose);
    trigger.addEventListener('click', () => open(trigger, true));
    trigger.addEventListener('keydown', event => {
      if (event.key === 'Escape' && active) close();
    });
  }
  panel.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  panel.addEventListener('pointerleave', scheduleClose);
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') close(true);
  });
  closeButton.addEventListener('click', () => close(true));

  function message(event) {
    if (event.origin !== 'null' || !frame || event.source !== frame.contentWindow || event.data?.type !== 'leyra-enka-tooltip') return;
    clearTimeout(loadTimer);
    if (event.data.state === 'ready') {
      frame.hidden = false;
      status.textContent = '';
    } else if (event.data.state === 'unavailable') {
      unavailable();
    } else if (event.data.state === 'close') {
      close(true);
    }
  }

  window.addEventListener('message', message);
  return () => {
    window.removeEventListener('message', message);
    close();
  };
}
