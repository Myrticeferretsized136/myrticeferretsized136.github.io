const uidPrefixes = {
  1: 'china', 2: 'china', 3: 'china', 5: 'china-bilibili',
  6: 'america', 7: 'europe', 8: 'asia', 9: 'tw-hk-mo', 18: 'asia',
};

export const regions = Object.freeze({
  global: 'Global',
  america: 'America',
  europe: 'Europe',
  asia: 'Asia',
  'tw-hk-mo': 'TW/HK/MO',
  china: 'China · Official',
  'china-bilibili': 'China · Bilibili',
});

export const looksLikeUid = value => /^\d{9,10}$/.test(value);

export function uidRegion(value) {
  if (typeof value !== 'string' || !looksLikeUid(value)) return null;
  return uidPrefixes[value.slice(0, -8)] ?? null;
}

export function regionLabel(key) {
  return Object.hasOwn(regions, key) ? regions[key] : '—';
}
