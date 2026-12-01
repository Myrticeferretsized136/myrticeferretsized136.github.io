export function connectPrivacy(dialog, { privacyRequest, reauthenticate, accountDeleted, currentUser }) {
  const verification = dialog.querySelector('#ownership-form');
  const proof = dialog.querySelector('#ownership-proof');
  const verify = verification.querySelector('[value="verify"]');
  const list = dialog.querySelector('#verified-accounts');
  const ownershipStatus = dialog.querySelector('#ownership-status');
  const restore = verification.querySelector('[value="restore"]');
  const start = verification.querySelector('[value="challenge"]');
  const cancel = dialog.querySelector('#cancel-restore');
  const instructions = dialog.querySelector('#ownership-instructions');
  const counter = dialog.querySelector('#ownership-count');
  const empty = dialog.querySelector('#ownership-empty');
  const deletion = dialog.querySelector('#account-deletion');
  const deletionForm = dialog.querySelector('#account-deletion-form');
  const deletionStatus = dialog.querySelector('#account-deletion-status');
  const reauth = dialog.querySelector('#account-reauth');
  let restoreId;
  let atLimit = false;
  let busy = false;
  let generation = 0;

  async function run(status, control, operation) {
    const owner = currentUser();
    if (!owner || busy) return;
    const version = generation;
    const active = () => currentUser() === owner && version === generation;
    const request = (action, options) => privacyRequest(action, options, owner);
    busy = true;
    if (control) control.disabled = true;
    status.textContent = '';
    try {
      await operation(request, active);
    } catch (error) {
      if (active()) status.textContent = error.message;
    } finally {
      busy = false;
      if (control) control.disabled = false;
      renderForm();
    }
  }

  function action(label, callback, destructive = false) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = destructive ? 'button destructive' : 'button';
    button.textContent = label;
    button.addEventListener('click', () => void callback(button));
    return button;
  }

  function renderForm() {
    start.hidden = Boolean(restoreId);
    restore.hidden = !restoreId;
    cancel.hidden = !restoreId;
    if (restoreId) verify.hidden = true;
    verification.elements.uid.disabled = atLimit && !restoreId;
    if (!busy) {
      start.disabled = atLimit || Boolean(restoreId);
      verify.disabled = atLimit || Boolean(restoreId);
    }
    instructions.textContent = restoreId
      ? 'Enter the matching UID to restore this public showcase with a fresh import.'
      : atLimit ? 'All five account slots are used. Unlink an account to add another.'
        : 'Add a Genshin UID and verify it with a temporary code in your in-game signature.';
  }

  function render({ owned: entries, maxAccounts = 5 }) {
    counter.textContent = `${entries.length}/${maxAccounts}`;
    empty.hidden = entries.length > 0;
    atLimit = entries.length >= maxAccounts;
    renderForm();
    list.replaceChildren();
    for (const entry of entries) {
      const row = document.createElement('li');
      const name = document.createElement(entry.published ? 'a' : 'strong');
      if (entry.published) {
        name.href = `#players/${entry.id}`;
        name.addEventListener('click', () => dialog.close());
      }
      name.textContent = `${entry.name || 'Genshin account'} · XXXXX${entry.uidLastFour}`;
      const state = document.createElement('small');
      state.textContent = entry.removed ? 'Showcase removed' : entry.published ? 'Public showcase' : 'No public showcase';
      const badges = document.createElement('div');
      badges.className = 'privacy-badges';
      for (const label of entry.primary ? ['Verified', 'Primary'] : ['Verified']) {
        const badge = document.createElement('span');
        badge.className = 'privacy-badge';
        badge.textContent = label;
        badges.append(badge);
      }
      const buttons = document.createElement('div');
      buttons.className = 'privacy-actions';
      if (!entry.primary) buttons.append(action('Make primary', button =>
        mutate(button, entry, 'primary', null, 'Primary account updated.')));
      buttons.append(action('Unlink', button => mutate(button, entry, 'unlink',
        'Unlink this Genshin account? Its public showcase will remain available.', 'Genshin account unlinked.'), true));
      if (entry.published) {
        buttons.append(action('Remove public showcase', button => mutate(button, entry, 'remove',
          'Remove this public showcase and its builds? Imports and refreshes will be blocked until you opt in again.', 'Public showcase removed.'), true));
      }
      if (entry.removed) buttons.append(action('Restore showcase', () => {
        restoreId = entry.id;
        proof.hidden = true;
        verification.reset();
        renderForm();
        verification.elements.uid.focus();
      }));
      row.append(name, badges, state, buttons);
      list.append(row);
    }
  }

  async function mutate(button, entry, operation, confirmation, success) {
    if (confirmation && !window.confirm(confirmation)) return;
    await run(ownershipStatus, button, async (request, active) => {
      await request(operation, { id: entry.id, confirm: true });
      const state = await request('state');
      if (active()) {
        render(state);
        ownershipStatus.textContent = success;
      }
    });
  }

  verification.addEventListener('submit', event => {
    event.preventDefault();
    const operation = restoreId ? 'restore' : event.submitter?.value;
    if (!operation) return;
    const uid = verification.elements.uid.value.trim();
    void run(ownershipStatus, event.submitter, async (request, active) => {
      const result = await request(operation, operation === 'restore' ? { uid, id: restoreId, confirm: true } : { uid });
      if (!active()) return;
      if (operation === 'challenge') {
        proof.textContent = `Put ${result.code} in your in-game signature, then select Verify signature. The code expires in 30 minutes.`;
        proof.hidden = false;
        verify.hidden = false;
      } else {
        proof.hidden = true;
        verify.hidden = true;
        restoreId = undefined;
        verification.reset();
        const state = await request('state');
        if (active()) {
          render(state);
          ownershipStatus.textContent = operation === 'restore' ? 'Public showcase restored.'
            : 'Ownership verified. You can remove the code from your signature.';
        }
      }
    });
  });

  cancel.addEventListener('click', () => {
    restoreId = undefined;
    verification.reset();
    renderForm();
  });

  dialog.querySelector('#open-account-deletion').addEventListener('click', event => {
    const button = event.currentTarget;
    deletion.hidden = false;
    void run(deletionStatus, button, async (request, active) => {
      const state = await request('state');
      if (!active()) return;
      deletionForm.hidden = !state.recent;
      reauth.hidden = state.recent;
      deletionForm.elements.remove.disabled = state.deletionPending;
      dialog.querySelector('#account-deletion-auth').textContent = state.deletionPending
        ? 'Deletion is pending. Sign in again if required and confirm to finish.'
        : state.recent ? 'Choose whether to remove your public showcases, then confirm.'
          : 'Sign in again with Discord, then reopen Settings to confirm deletion.';
      if (state.recent) deletionForm.elements.confirm.focus();
    });
  });
  reauth.addEventListener('click', () => void reauthenticate());
  deletionForm.addEventListener('submit', event => {
    event.preventDefault();
    const activeAccount = currentUser();
    void run(deletionStatus, event.submitter, async request => {
      await request('delete', {
        confirm: deletionForm.elements.confirm.value,
        removeShowcases: deletionForm.elements.remove.checked,
      });
      if (currentUser() === activeAccount) await accountDeleted();
    });
  });

  function reset() {
    generation++;
    verification.reset();
    proof.textContent = '';
    proof.hidden = true;
    verify.hidden = true;
    list.replaceChildren();
    restoreId = undefined;
    atLimit = false;
    counter.textContent = '0/5';
    empty.hidden = false;
    renderForm();
    deletionForm.reset();
    deletionForm.hidden = true;
    deletion.hidden = true;
    reauth.hidden = true;
    ownershipStatus.textContent = '';
    deletionStatus.textContent = '';
  }
  dialog.addEventListener('close', reset);

  return {
    reset,
    loadOwnership: () => run(ownershipStatus, null, async (request, active) => {
      const state = await request('state');
      if (active()) render(state);
    }),
  };
}
