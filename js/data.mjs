// The alpha provider is local and intentionally has no indexed records.
export const data = {
  statistics: () => ({ players: null, builds: null }),
  players: () => [],
  characters: () => [],
  profile: () => null,
  build: () => null,
};

export const release = {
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

export function searchPlayers(players, query, sort) {
  const suffix = /^(?:\d{4}|\d{9,10})$/.test(query) ? query.slice(-4) : null;
  const nameQuery = query.toLowerCase();
  const matches = players.filter(player => {
    if (!query) return true;
    return player.name.toLowerCase().includes(nameQuery)
      || (suffix !== null && player.uidLastFour === suffix);
  });
  const primary = {
    name: (a, b) => a.name.localeCompare(b.name, 'en'),
    rank: (a, b) => (b.rank ?? -1) - (a.rank ?? -1),
    builds: (a, b) => (b.buildCount ?? -1) - (a.buildCount ?? -1),
    updated: (a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''),
  };
  return matches.sort((a, b) => (primary[sort] ?? primary.updated)(a, b) || primary.name(a, b));
}
