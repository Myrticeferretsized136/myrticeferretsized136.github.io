import { characterSelector, cardText } from './personal-card.mjs?v=20261202.43';
import { isGameAsset } from './game.mjs';

const preferenceKey = 'leyra.current-builds';
let currentOnly = false;
try { currentOnly = localStorage.getItem(preferenceKey) === 'true'; } catch {}

export function connectSelector(nav) {
  nav.addEventListener('wheel', event => {
    if (event.ctrlKey || event.deltaX || !event.deltaY) return;
    const distance = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? nav.clientWidth : 1);
    const previous = nav.scrollLeft;
    nav.scrollLeft += distance;
    if (previous !== nav.scrollLeft) event.preventDefault();
  }, { passive: false });
}

export function currentFilter(toggle, render) {
  toggle.checked = currentOnly;
  toggle.addEventListener('change', () => {
    currentOnly = toggle.checked;
    try { localStorage.setItem(preferenceKey, String(currentOnly)); } catch {}
    render();
  });
}

export function paintCharacters(nav, builds, selected, status) {
  const items = currentOnly ? builds.filter(build => build.current !== false) : builds;
  nav.innerHTML = characterSelector(items, selected);
  const focus = nav.querySelector('[aria-current]');
  if (focus && focus.offsetLeft + focus.offsetWidth > nav.clientWidth) nav.scrollLeft = focus.offsetLeft - nav.clientWidth / 2;
  if (status) status.textContent = items.length ? '' : currentOnly ? 'No current builds were reported.' : 'No character builds are available.';
  else if (!items.length) nav.textContent = 'No current builds were reported.';
}

export function paintSaved(nav, builds, selected) {
  nav.innerHTML = characterSelector(builds, selected);
  if (!builds.length) nav.textContent = 'No saved builds to display.';
}

export function connectSavedActions(container, build, request, onUpdated) {
  const isSaved = Boolean(build.savedName);
  container.innerHTML = isSaved
    ? '<button class="button" type="button" data-operation="rename">Rename</button><button class="button" type="button" data-operation="visibility">Change visibility</button><button class="button danger" type="button" data-operation="delete">Delete saved build</button>'
    : '<button class="button" type="button" data-operation="create">Save Build</button>';
  const labels = { create: 'Save Build', rename: 'Rename Build', visibility: 'Change Visibility', delete: 'Delete Saved Build' };
  const nav = container.closest('.card-actions');
  container.addEventListener('click', event => {
    const trigger = event.target.closest('button[data-operation]');
    if (!trigger) return;
    const action = trigger.dataset.operation;
    const dialog = document.createElement('dialog');
    const nameField = action === 'rename' || action === 'create';
    const visibilityField = action === 'visibility' || action === 'create';
    const portrait = build.portrait ?? build.artwork;
    dialog.setAttribute('aria-label', labels[action]);
    dialog.className = 'saved-build-dialog';
    dialog.innerHTML = `<form class="account-form">
      <h2>${labels[action]}</h2>
      <p class="saved-dialog-character">${isGameAsset(portrait) ? `<img class="selector-image" src="${cardText(portrait)}" alt="">` : ''}${cardText(build.name)}</p>
      ${nameField ? `<label>Build name<input name="name" maxlength="60" required value="${cardText(build.savedName ?? '')}" placeholder="${cardText(build.name)} — Main DPS"></label>` : ''}
      ${visibilityField ? `<label>Visibility<select name="visibility"><option value="private">Private</option><option value="public"${build.public ? ' selected' : ''}>Public</option></select></label>` : ''}
      ${action === 'delete' ? `<p>Delete “${cardText(build.savedName)}”? This permanently deletes the saved snapshot.</p>` : ''}
      <p role="status"></p>
      <div class="actions"><button type="submit" class="button ${action === 'delete' ? 'danger' : 'primary'}">${labels[action]}</button>
        <button type="button" class="button" data-cancel>Cancel</button></div>
    </form>`;
    nav.after(dialog);
    dialog.addEventListener('close', () => { dialog.remove(); if (trigger.isConnected) trigger.focus(); }, { once: true });
    const form = dialog.querySelector('form');
    form.querySelector('[data-cancel]').onclick = () => dialog.close();
    form.onsubmit = async event => {
      event.preventDefault();
      const submit = form.querySelector('[type=submit]');
      submit.disabled = true;
      const fields = new FormData(form);
      try {
        const response = await request(action, { id: build.playerId, build: build.id,
          name: fields.get('name'), public: fields.get('visibility') === 'public', updatedAt: build.updatedAt });
        if (dialog.isConnected) { dialog.close(); onUpdated(action, response); }
      } catch (error) {
        form.querySelector('[role=status]').textContent = error.message;
      } finally {
        submit.disabled = false;
      }
    };
    dialog.showModal();
  });
}
