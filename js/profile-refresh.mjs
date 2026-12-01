import { api } from './api.mjs?v=20261201.5';

function countdown(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const tail = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${tail}` : `${minutes}:${tail}`;
}

export function connectProfileRefresh(form, player, updated) {
  const field = form.querySelector('[data-legacy-uid]');
  const uid = form.elements.uid;
  const button = form.querySelector('button');
  const status = form.querySelector('[role="status"]');
  let needsUid = player.requiresUid === true;
  let retry = Date.parse(player.nextRefreshAt);
  let busy = false;
  let mounted = true;

  function remaining() {
    return Math.max(0, Math.ceil((retry - Date.now()) / 1000)) || 0;
  }

  function render() {
    const seconds = remaining();
    field.hidden = !needsUid;
    uid.disabled = !needsUid;
    uid.required = needsUid;
    button.disabled = busy || seconds > 0;
    button.textContent = busy ? 'Refreshing…' : seconds ? `Refresh available in ${countdown(seconds)}` : 'Refresh Profile';
  }

  if (needsUid) status.textContent = 'Enter the matching Genshin UID once to enable refresh for this older profile.';
  render();
  const interval = setInterval(render, 1000);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || remaining()) return;
    busy = true;
    form.setAttribute('aria-busy', 'true');
    status.textContent = 'Refreshing profile from Enka…';
    render();
    try {
      await api('refresh', { id: player.id, ...(needsUid ? { uid: uid.value.trim() } : {}) });
      if (mounted) await updated();
    } catch (error) {
      if (!mounted) return;
      if (typeof error.requiresUid === 'boolean') needsUid = error.requiresUid;
      if (!needsUid) uid.value = '';
      if (error.retryAt) retry = Date.parse(error.retryAt);
      status.textContent = error.message;
    } finally {
      busy = false;
      if (mounted) {
        form.removeAttribute('aria-busy');
        render();
      }
    }
  });
  return () => {
    mounted = false;
    clearInterval(interval);
  };
}
