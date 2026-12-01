import { personalCard, portraitSources } from '../js/personal-card.mjs';
import { downloadCard } from '../js/card.mjs';
import { uidRegion } from '../js/regions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { artifactCV, artifactRating, buildCV, rankBuilds, slots } from '../js/cv.mjs';
import { gameAsset, characterRecord } from '../js/game.mjs';
import { enkaError, normalizeShowcase } from '../supabase/functions/leyra/enka.mjs';
import { build, profile, playerResults, rankedResults } from '../js/views.mjs';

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

test('profile normalization preserves reported stats, zero values and optional friendship', () => {
  const payload = fixture();
  Object.assign(payload.playerInfo, {
    worldLevel: 0, finishAchievementNum: 0, fetterCount: 0,
    towerFloorIndex: 12, towerLevelIndex: 3, towerStarIndex: 36,
    theaterActIndex: 10, theaterModeIndex: 134, theaterStarIndex: 5,
    stygianIndex: 4, stygianSeconds: 221,
  });
  payload.avatarInfoList[0].fetterInfo = { expLevel: 10 };
  const player = normalizeShowcase(payload, uid, metadata);
  assert.deepEqual(player.stats, {
    worldLevel: 0, achievements: 0, maxFriendship: 0,
    abyss: { floor: 12, chamber: 3, stars: 36 },
    theater: { act: 10, mode: 134, stars: 5 },
    stygian: { difficulty: 4, seconds: 221 },
  });
  assert.equal(player.builds[0].payload.friendship, 10);
  assert.equal(normalizeShowcase(fixture(), uid, metadata).builds[0].payload.friendship, null);
  const updatedAt = '2026-12-01T10:00:00Z';
  const nextRefreshAt = '2026-12-01T10:05:00Z';
  const html = profile({ ...player, updatedAt, nextRefreshAt, showcase: [player.builds[0].payload] });
  assert.match(html, /Spiral Abyss[\s\S]*Imaginarium Theater[\s\S]*Menacing[\s\S]*3m 41s[\s\S]*Character showcase/);
  assert.match(html, /Next Refresh Available/);
  assert.match(html, /friendship-max/);
  assert.doesNotMatch(html, /Snapshot expires/);
  assert.doesNotMatch(profile({ name: 'Legacy fixture' }), /undefined/);
  assert.match(build(player.builds[0].payload), /Friendship Lv\. 10/);
});

test('PNG drawing includes only valid friendship and highlights level ten', async () => {
  const messages = [];
  const context = {
    scale() {}, createLinearGradient() { return { addColorStop() {} }; },
    fillRect() {}, fillText(value) { messages.push([value, this.fillStyle]); },
  };
  const original = globalThis.document;
  try {
    globalThis.document = { createElement: tag => tag === 'canvas'
      ? { getContext: () => context, toDataURL: () => 'data:image/png;base64,' }
      : { click() {} },
    };
    await downloadCard({ friendship: 10 });
    assert.ok(messages.some(([label, color]) => label === '♥  Friendship Lv. 10' && color === '#e2c9ff'));
    messages.length = 0;
    await downloadCard({ friendship: null });
    assert.ok(messages.every(([label]) => !label.includes('Friendship')));
  } finally {
    if (original === undefined) delete globalThis.document;
    else globalThis.document = original;
  }
});

test('personal cards use known art and honor optional masking settings', () => {
  const snapshot = { name: '<Fixture>', element: 'Cryo', portrait: 'https://enka.network/ui/UI_AvatarIcon_Ayaka.png',
    playerName: 'Fixture player', uidLastFour: '1234', stats: [['CRIT Rate', '10%']], artifacts: {
      Flower: { name: 'Artifact', rarity: 5, level: 20, mainStat: 'HP 4780', substats: [
        ['CRIT Rate', '5%'], ['CRIT DMG', '9%'], ['ATK', 12], ['DEF', 23],
      ] },
    } };
  assert.match(portraitSources(snapshot)[0], /UI_Gacha_AvatarImg_Ayaka/);
  const html = personalCard(snapshot);
  assert.match(html, /&lt;Fixture&gt;/);
  assert.match(html, /XXXXX1234/);
  assert.match(html, /19.0 CV · Average/);
  assert.match(html, /<dt>DEF<\/dt><dd>23<\/dd>/);
  assert.doesNotMatch(personalCard(snapshot, { showName: false, showUid: false }), /Fixture player|XXXXX1234/);
  assert.equal(portraitSources({ portrait: 'https://external.test/ui/UI_AvatarIcon_Ayaka.png' }).length, 0);
});

test('Enka statValue records populate all artifact stats and CV', () => {
  const snapshot = fixture();
  for (const piece of snapshot.avatarInfoList[0].equipList) {
    const { flat } = piece;
    if (!flat.reliquaryMainstat) continue;
    const values = [flat.reliquaryMainstat, ...flat.reliquarySubstats];
    for (const stat of values) {
      stat.statValue = stat.propValue;
      delete stat.propValue;
    }
  }
  snapshot.avatarInfoList[0].equipList[0].flat.reliquarySubstats.push(
    { appendPropId: 'FIGHT_PROP_DEFENSE', statValue: 20 },
    { appendPropId: 'FIGHT_PROP_DEFENSE_PERCENT', statValue: 7.3 },
  );
  const localized = { ...metadata, locs: { en: {
    ...metadata.locs.en, FIGHT_PROP_DEFENSE: 'DEF', FIGHT_PROP_DEFENSE_PERCENT: 'DEF',
  } } };
  const normalized = normalizeShowcase(snapshot, uid, localized).builds[0];
  assert.equal(normalized.totalCv, 74);
  assert.match(normalized.payload.artifacts.Flower.mainStat, /31.1%/);
  assert.deepEqual(normalized.payload.artifacts.Flower.substats, [['CRIT DMG', '14.8%'], ['DEF', 20], ['DEF', '7.3%']]);
});
