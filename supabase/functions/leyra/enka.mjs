import { gameAsset, characterRecord } from '../../../js/game.mjs';
import { buildCV } from '../../../js/cv.mjs';
import { uidRegion } from '../../../js/regions.mjs';

const slots = { EQUIP_BRACER: 'Flower', EQUIP_NECKLACE: 'Plume', EQUIP_SHOES: 'Sands', EQUIP_RING: 'Goblet', EQUIP_DRESS: 'Circlet' };
const fightStats = [
  [2000, 'Max HP'], [2001, 'ATK'], [2002, 'DEF'], [28, 'Elemental Mastery'],
  [23, 'Energy Recharge', true], [20, 'CRIT Rate', true], [22, 'CRIT DMG', true],
  [30, 'Physical DMG Bonus', true], [40, 'Pyro DMG Bonus', true],
  [41, 'Electro DMG Bonus', true], [42, 'Hydro DMG Bonus', true],
  [43, 'Dendro DMG Bonus', true], [44, 'Anemo DMG Bonus', true],
  [45, 'Geo DMG Bonus', true], [46, 'Cryo DMG Bonus', true], [26, 'Healing Bonus', true],
];
const percent = /_PERCENT(?:_A)?$|_ADD_HURT$|_(?:CRITICAL|CRITICAL_HURT|CHARGE_EFFICIENCY|HEAL_ADD)$/;
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max ? value : null;

export function enkaError(status, code) {
  if (status === 404) return code === 'profile_unavailable' ? 'profile_unavailable' : 'profile_not_found';
  if (status === 400) return 'invalid_uid';
  if (status === 429) return 'upstream_busy';
  return 'upstream_unavailable';
}

function equipmentStat(stat, property, english) {
  const key = stat?.[property];
  const value = stat?.statValue ?? stat?.propValue;
  if (typeof key !== 'string' || !/^FIGHT_PROP_[A-Z_]+$/.test(key) ||
    !Number.isFinite(value) || value < 0) return null;
  const label = { FIGHT_PROP_CRITICAL: 'CRIT Rate', FIGHT_PROP_CRITICAL_HURT: 'CRIT DMG' }[key] ?? english[key] ?? key;
  return [label, percent.test(key) ? `${value}%` : value];
}

function avatarKey(avatar, metadata) {
  const variant = `${avatar.avatarId}-${avatar.skillDepotId}`;
  return Object.hasOwn(metadata.avatars, variant) ? variant : String(avatar.avatarId);
}

function avatarBuild(avatar, metadata) {
  const english = metadata.locs.en;
  const key = avatarKey(avatar, metadata);
  const entry = metadata.avatars[key];
  const character = entry && characterRecord(key, entry, english);
  if (!character) return null;
  const costume = entry.Costumes?.[avatar.costumeId];
  const artwork = gameAsset(costume?.icon) ?? character.artwork;
  const artifacts = {};
  const sets = new Map();
  let weapon = null;
  let validEquipment = Array.isArray(avatar.equipList);
  for (const equip of avatar.equipList ?? []) {
    const flat = equip?.flat;
    if (equip?.weapon && flat?.itemType === 'ITEM_WEAPON') {
      if (weapon) validEquipment = false;
      const item = metadata.weapons?.[equip.itemId];
      const refine = Object.values(equip.weapon.affixMap ?? {})[0];
      weapon = {
        itemId: integer(equip.itemId, 1, 99999999),
        name: english[flat.nameTextHashMap] ?? english[item?.NameTextMapHash] ?? 'Unknown weapon',
        icon: gameAsset(flat.icon) ?? gameAsset(item?.Icon),
        level: integer(equip.weapon.level, 1, 100),
        promote: integer(equip.weapon.promoteLevel, 0, 6),
        refinement: integer(refine, 0, 4) === null ? null : refine + 1,
      };
      continue;
    }
    const slot = slots[flat?.equipType];
    if (!equip?.reliquary || flat?.itemType !== 'ITEM_RELIQUARY' || !slot || artifacts[slot]) {
      validEquipment = false;
      continue;
    }
    const item = metadata.relics?.Items?.[equip.itemId];
    const main = equipmentStat(flat.reliquaryMainstat, 'mainPropId', english);
    const raw = flat.reliquarySubstats;
    const substats = Array.isArray(raw) ? raw.map(stat => equipmentStat(stat, 'appendPropId', english)) :
      raw == null && Array.isArray(equip.reliquary.appendPropIdList) && !equip.reliquary.appendPropIdList.length ? [] : null;
    const level = integer(equip.reliquary.level, 1, 21);
    const rarity = integer(flat.rankLevel, 1, 5);
    const itemId = integer(equip.itemId, 1, 99999999);
    artifacts[slot] = {
      itemId, setId: integer(item?.SetId, 1, 99999999), name: english[flat.nameTextHashMap] ?? slot,
      icon: gameAsset(flat.icon) ?? gameAsset(item?.Icon), rarity,
      level: level === null ? null : level - 1,
      mainStat: main?.join(' ') ?? null,
      substats: substats && substats.every(Boolean) && substats.length <= 4 && new Set((raw ?? []).map(stat => stat.appendPropId)).size === substats.length ? substats : null,
    };
    const setName = english[flat.setNameTextHashMap] ?? english[metadata.relics?.Sets?.[item?.SetId]?.Name];
    if (setName) sets.set(setName, (sets.get(setName) ?? 0) + 1);
    if (!main || !level || !rarity || !itemId || artifacts[slot].substats === null) validEquipment = false;
  }
  const level = integer(Number(avatar.propMap?.[4001]?.val), 1, 100);
  const constellations = Math.min(6, Array.isArray(avatar.talentIdList) ? avatar.talentIdList.length : 0);
  const talents = (entry.SkillOrder ?? []).map((id, i) => [
    ['Normal attack', 'Elemental skill', 'Elemental burst'][i] ?? 'Talent',
    integer(avatar.skillLevelMap?.[id], 1, 20), gameAsset(entry.Skills?.[id]), [0, 1, 3][i],
  ]);
  const stats = fightStats.flatMap(([id, label, isPercent]) => {
    const value = avatar.fightPropMap?.[id];
    if (!Number.isFinite(value) || (id >= 30 && value === 0)) return [];
    return [[label, isPercent ? `${(value * 100).toFixed(1)}%` : Math.round(value)]];
  });
  const payload = {
    ...character, characterId: character.id, artwork, level, constellations, weapon, talents, stats, artifacts,
    friendship: integer(avatar.fetterInfo?.expLevel, 1, 10),
    constellationIcons: (entry.Consts ?? []).map(gameAsset),
    setBonuses: [...sets].filter(([, count]) => count >= 2).map(([name, count]) => `${count >= 4 ? 4 : 2}-piece · ${name}`),
  };
  const complete = Boolean(validEquipment && level && weapon?.level && weapon.itemId);
  return { characterId: character.id, totalCv: complete ? buildCV(payload) : null, payload, complete };
}

export function normalizeShowcase(response, uid, metadata) {
  const player = response?.playerInfo;
  if (response?.profileUnavailable || typeof player?.nickname !== 'string') return null;
  if (!Array.isArray(response.avatarInfoList)) return null;
  const buildMap = new Map();
  const currentCharacters = new Set();
  for (const item of response.avatarInfoList.slice(0, 30)) {
    if (!Number.isSafeInteger(item?.avatarId)) continue;
    currentCharacters.add(`c-${avatarKey(item, metadata)}`);
    if (!Array.isArray(item.equipList)) continue;
    const build = avatarBuild(item, metadata);
    if (build && (!buildMap.has(build.characterId) || (build.complete && !buildMap.get(build.characterId).complete))) buildMap.set(build.characterId, build);
  }
  return {
    uidLastFour: uid.slice(-4),
    region: uidRegion(uid),
    name: player.nickname.replaceAll(uid, `XXXXX${uid.slice(-4)}`).slice(0, 80).trim() || 'Unnamed player',
    rank: integer(player.level, 1, 60),
    stats: {
      worldLevel: integer(player.worldLevel, 0, 99),
      achievements: integer(player.finishAchievementNum, 0, 99999),
      maxFriendship: integer(player.fetterCount, 0, 9999),
      abyss: {
        floor: integer(player.towerFloorIndex, 1, 99),
        chamber: integer(player.towerLevelIndex, 1, 99),
        stars: integer(player.towerStarIndex, 0, 999),
      },
      theater: {
        act: integer(player.theaterActIndex, 1, 99),
        mode: integer(player.theaterModeIndex, 1, 99999),
        stars: integer(player.theaterStarIndex, 0, 999),
      },
      stygian: {
        difficulty: integer(player.stygianIndex, 1, 99),
        seconds: integer(player.stygianSeconds, 1, 86400),
      },
    },
    avatar: gameAsset(metadata.pfps?.[player.profilePicture?.id]?.IconPath) ??
      gameAsset(metadata.avatars[player.profilePicture?.avatarId]?.SideIconName),
    namecard: gameAsset(metadata.namecards?.[player.nameCardId ?? player.namecardId]?.Icon),
    currentCharacters: [...currentCharacters],
    builds: [...buildMap.values()],
  };
}
