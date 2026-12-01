export const previousRelease = {
  version: '0.1.0 Alpha',
  date: '2026-12-01',
  title: 'The Leyra foundation',
  summary: 'The first public alpha introduces the European profile directory and character build interface.',
  changes: {
    Added: [
      'Home with profile search, indexing status and project updates.',
      'Searchable player directory with masked UIDs and public showcases.',
      'Character catalogue filters and detailed build layouts.',
    ],
    Prepared: [
      'Discord account menu and Genshin UID linking interface.',
      'Data provider boundary for future profile and build indexing.',
    ],
  },
};

export function isPublicId(value) {
  return typeof value === 'string' && /^[a-z][a-z0-9_-]*$/i.test(value);
}

export function publicUid(lastFour) {
  return /^\d{4}$/.test(lastFour ?? '') ? `XXXXX${lastFour}` : '—';
}

export const release = {
  version: '0.2.0 Alpha',
  date: '2026-12-01',
  title: 'The Showcase Update',
  summary: 'Explore the Enka character catalogue, inspect artifact CV, and share a compact Leyra build card.',
  changes: {
    Showcase: ['Personal build cards with a character selector, display settings, and high-resolution PNG export.', 'Artifact CV breakdowns use substats only.', 'Enka Tooltips v2 adds Genshin equipment, talent, and constellation details.'],
    Catalogue: ['Search by character name and filter by element, weapon type, and rarity.'],
    Profiles: ['Endgame progress, account statistics, and character friendship badges.'],
    Account: ['Discord sign-in with persistent Supabase sessions and an account menu.'],
    Index: ['Saved public showcases with one-click manual refresh after Enka’s cooldown.'],
  },
};
