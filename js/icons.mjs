const paths = {
  sword: '<path d="m14 4 6-1-1 6-9 9-4-4zM4 12l8 8m-7-1-2 2"/>',
  shield: '<path d="m12 3 8 3v5c0 4-3 7-8 10-5-3-8-6-8-10V6z"/>',
  spark: '<path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>',
  energy: '<path d="m13 2-8 12h6l-1 8 9-12h-6z"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',

  heart: '<path fill="currentColor" stroke="none" d="M12 21 3.8 13A5.2 5.2 0 0 1 11.2 5.6l.8.8.8-.8a5.2 5.2 0 0 1 7.4 7.4Z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m1-15a3 3 0 0 1 0 6m5 9v-2a4 4 0 0 0-3-4"/>',
  builds: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  notes: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h4"/>',
  star: '<path d="M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10Z"/>',
  discord: '<path fill="currentColor" stroke="none" d="M19.7 5.2a18 18 0 0 0-4.1-1.3l-.5 1a15 15 0 0 0-6.2 0l-.5-1a18 18 0 0 0-4.1 1.3C1.7 9 1 12.7 1.4 16.4a17 17 0 0 0 5 2.5l1.1-1.8-1.6-.8.4-.3a14 14 0 0 0 11.4 0l.4.3-1.6.8 1.1 1.8a17 17 0 0 0 5-2.5c.5-4.2-.8-7.9-2.9-11.2ZM8.5 14.5c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm7 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/>',
};

export function icon(name) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
