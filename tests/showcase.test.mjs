import { uidRegion } from '../js/regions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { artifactCV, artifactRating, buildCV, rankBuilds, slots } from '../js/cv.mjs';
import { gameAsset, characterRecord } from '../js/game.mjs';
import { enkaError, normalizeShowcase } from '../supabase/functions/leyra/enka.mjs';
import { build, playerResults, rankedResults } from '../js/views.mjs';

const uid = '700000001';
const character = { NameTextMapHash: 1, QualityType: 'QUALITY_ORANGE', WeaponType: 'WEAPON_SWORD_ONE_HAND',
  Element: 'Ice', SideIconName: '/ui/UI_AvatarIcon_Side_Test.png', SkillOrder: [7], Skills: { 7: '/ui/Skill_A_Test.png' } };
const metadata = { avatars: { 10000002: character }, locs: { en: { 1: 'Fixture Character' } } };
const equipTypes = ['EQUIP_BRACER', 'EQUIP_NECKLACE', 'EQUIP_SHOES', 'EQUIP_RING', 'EQUIP_DRESS'];
const artifact = equipType => ({
  itemId: 12345, reliquary: { level: 21, appendPropIdList: [100] },
  flat: { itemType: 'ITEM_RELIQUARY', equipType, rankLevel: 5,
    reliquaryMainstat: { mainPropId: 'FIGHT_PROP_CRITICAL', propValue: 31.1 },
    reliquarySubstats: [{ appendPropId: 'FIGHT_PROP_CRITICAL_HURT', propValue: 14.8 }] },
});
function fixture() {
  const avatar = { avatarId: 10000002, propMap: { 4001: { val: '90' } }, skillLevelMap: { 7: 9 },
    equipList: [...equipTypes.map(artifact), { itemId: 11101, weapon: { level: 90, affixMap: { 3: 0 } },
      flat: { itemType: 'ITEM_WEAPON' } }] };
  return { uid, owner: { uid }, playerInfo: { nickname: '<Player> ' + uid, level: 60, signature: uid }, avatarInfoList: [avatar, avatar] };
}

test('CV excludes main stats, distinguishes zero from missing, validates duplicate stats and tiers', () => {
  assert.equal(artifactCV({ mainStat: 'CRIT Rate 31.1%', substats: [] }), 0);
  assert.equal(artifactCV({ substats: [['CRIT Rate', '5.1%'], ['CRIT DMG', '19.4%']] }), 29.6);
  assert.equal(artifactCV({ substats: [['CRIT Rate', '5%'], ['CRIT Rate', 5]] }), null);
  assert.equal(artifactCV({ substats: [null] }), null);
  assert.equal(artifactCV({}), null);
  assert.deepEqual([0, 10, 20, 30, 40, 50].map(artifactRating),
    ['Poor', 'Average', 'Good', 'Excellent', 'Elite', 'Godlike']);
});

test('rank calculation ties and excludes incomplete builds', () => {
  const make = value => ({ artifacts: Object.fromEntries(slots.map(slot => [slot, { substats: [['CRIT DMG', value]] }])) });
  assert.equal(buildCV(make(20.1)), 100.5);
  assert.deepEqual(rankBuilds([make(10), {}, make(20), make(20)]).map(({ rank, cv }) => [rank, cv]),
    [[1, 100], [1, 100], [3, 50]]);
});

test('Enka parser masks UIDs, deduplicates characters and rejects malformed equipment for ranking', () => {
  const full = normalizeShowcase(fixture(), uid, metadata);
  assert.equal(full.builds.length, 1);
  assert.equal(full.builds[0].totalCv, 74);
  assert.equal(full.builds[0].payload.artifacts.Flower.level, 20);
  assert.equal(full.builds[0].payload.weapon.refinement, 1);
  assert.equal(full.uidLastFour, '0001');
  assert.equal(JSON.stringify(full).includes(uid), false);
  assert.equal(JSON.stringify(full).includes('signature'), false);
  const incomplete = fixture();
  incomplete.avatarInfoList[0].equipList.splice(0, 1);
  assert.equal(normalizeShowcase(incomplete, uid, metadata).builds[0].totalCv, null);
  assert.equal(normalizeShowcase({ ...fixture(), avatarInfoList: [] }, uid, metadata), null);
  assert.equal(normalizeShowcase({ ...fixture(), profileUnavailable: true }, uid, metadata), null);
});

test('UID validation, upstream failures and asset handling', () => {
  for (const [prefix, region] of Object.entries({1:'china',2:'china',3:'china',5:'china-bilibili',6:'america',7:'europe',8:'asia',9:'tw-hk-mo',18:'asia'})) {
    assert.equal(uidRegion(prefix + '00000001'), region);
  }
  for (const invalid of ['400000001', '1700000001', '70000000/', '000000000', '80000001']) assert.equal(uidRegion(invalid), null);
  assert.equal(enkaError(404, 'profile_unavailable'), 'profile_unavailable');
  assert.equal(enkaError(429), 'upstream_busy');
  assert.equal(enkaError(424), 'upstream_unavailable');
  assert.equal(gameAsset('https://example.com/UI_Test.png'), null);
  assert.equal(gameAsset('/ui/UI_Namecard.jpg'), 'https://enka.network/ui/UI_Namecard.jpg');
  assert.equal(gameAsset('Skill_Test'), 'https://enka.network/ui/Skill_Test.png');
  assert.equal(characterRecord('7', { ...character, SideIconName: null }, metadata.locs.en).artwork, null);
});

test('views escape names, include fallback art and generate opaque links', () => {
  const normalized = normalizeShowcase(fixture(), uid, metadata);
  const showcase = { ...normalized.builds[0].payload, playerName: normalized.name, uidLastFour: '0001' };
  const rendered = build(showcase);
  assert.match(rendered, /&lt;Player&gt; XXXXX0001/);
  assert.match(rendered, /image-placeholder/);
  assert.doesNotMatch(rendered, new RegExp(uid));
  assert.match(playerResults({ rows: [], total: 40 }, 20), /Page 2 of 2/);
  assert.match(rankedResults({ rows: [], total: 0, eligible: 0 }, 0, {}), /0 eligible ranked builds/);
});
