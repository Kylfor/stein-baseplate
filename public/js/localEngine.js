/**
 * Local fallback engine for static GitHub Pages preview.
 */
const ZONE_W = 36;
const ZONE_H = 24;

export const LOCAL_SKILLS = {
  strike: { id: 'strike', name: 'Basic Strike', mpCost: 0, power: 16, range: 2.2, color: '#e5e7eb', cooldownMs: 500, description: 'Melee strike at close range.' },
  bolt: { id: 'bolt', name: 'Energy Bolt', mpCost: 8, power: 26, range: 7.5, color: '#60a5fa', cooldownMs: 900, description: 'Ranged projectile attack.' },
  mend: { id: 'mend', name: 'Quick Mend', mpCost: 12, power: 0, heal: 30, range: 0, color: '#4ade80', cooldownMs: 2000, description: 'Restores 30 HP.' },
  nova: { id: 'nova', name: 'Pulse Wave', mpCost: 18, power: 38, range: 3.5, color: '#fbbf24', cooldownMs: 3000, description: 'Area pulse around the player.' }
};

export const LOCAL_ITEMS = {
  potion_hp: { id: 'potion_hp', name: 'Health Potion', color: '#ef4444', consumable: true, heal: 35, description: 'Restores 35 HP.' },
  potion_mp: { id: 'potion_mp', name: 'Mana Potion', color: '#3b82f6', consumable: true, mpRestore: 30, description: 'Restores 30 MP.' },
  token_alpha: { id: 'token_alpha', name: 'Quest Token', color: '#facc15', consumable: false, description: 'A generic quest objective item.' }
};

export const LOCAL_ZONES = {
  town: {
    id: 'town',
    name: 'Zone 1: Central Hub',
    floorColor: '#232832',
    wallColor: '#11141a',
    spawn: { x: 18, y: 12 },
    obstacles: [{ x: 10, y: 7, w: 4, h: 3 }, { x: 22, y: 7, w: 4, h: 3 }, { x: 16, y: 16, w: 4, h: 2 }],
    portals: [
      { target: 'field', x: 34, y: 12, spawnX: 2, spawnY: 12, label: 'East Field' },
      { target: 'ruins', x: 18, y: 1, spawnX: 18, spawnY: 21, label: 'North Ruins' }
    ],
    npcs: [{ id: 'guide_npc', name: 'Guide NPC', x: 18, y: 9, dialogue: 'Welcome to the 2D MMORPG baseplate! Walk East to test combat, or North to explore Zone 3.' }],
    pickups: [{ id: 'potion_hp', x: 14, y: 12 }, { id: 'potion_mp', x: 21, y: 12 }],
    enemies: []
  },
  field: {
    id: 'field',
    name: 'Zone 2: East Grounds',
    floorColor: '#1e2c24',
    wallColor: '#0f1713',
    spawn: { x: 3, y: 12 },
    obstacles: [{ x: 12, y: 5, w: 3, h: 4 }, { x: 20, y: 13, w: 4, h: 3 }],
    portals: [{ target: 'town', x: 1, y: 12, spawnX: 32, spawnY: 12, label: 'Central Hub' }],
    npcs: [],
    pickups: [{ id: 'token_alpha', x: 28, y: 6 }],
    enemies: [
      { id: 'slime_1', name: 'Target Dummy A', x: 16, y: 10, spawnX: 16, spawnY: 10, maxHp: 50, hp: 50, xp: 25, color: '#4ade80' },
      { id: 'slime_2', name: 'Target Dummy B', x: 26, y: 15, spawnX: 26, spawnY: 15, maxHp: 70, hp: 70, xp: 35, color: '#fb923c' }
    ]
  },
  ruins: {
    id: 'ruins',
    name: 'Zone 3: North Sector',
    floorColor: '#262130',
    wallColor: '#120f18',
    spawn: { x: 18, y: 20 },
    obstacles: [{ x: 8, y: 8, w: 3, h: 3 }, { x: 25, y: 8, w: 3, h: 3 }, { x: 16, y: 6, w: 4, h: 2 }],
    portals: [{ target: 'town', x: 18, y: 22, spawnX: 18, spawnY: 3, label: 'Central Hub' }],
    npcs: [{ id: 'keeper_npc', name: 'Sector Keeper', x: 18, y: 10, dialogue: 'This zone is ready for bosses, dungeons, or custom mechanics.' }],
    pickups: [{ id: 'potion_hp', x: 10, y: 16 }],
    enemies: [{ id: 'warden_1', name: 'Sector Guardian', x: 18, y: 13, spawnX: 18, spawnY: 13, maxHp: 110, hp: 110, xp: 60, color: '#c084fc' }]
  }
};

export function createLocalEngine(name, emit) {
  const player = {
    id: name.toLowerCase(),
    name,
    zone: 'town',
    x: 18,
    y: 12,
    facing: 'down',
    hp: 100,
    maxHp: 100,
    mp: 50,
    maxMp: 50,
    xp: 0,
    level: 1,
    skills: ['strike', 'bolt', 'mend', 'nova'],
    inventory: ['potion_hp', 'potion_mp']
  };

  const bot = { id: 'bot_1', name: 'Tester_02', zone: 'town', x: 15, y: 10, facing: 'down', level: 2 };

  function buildZone(zoneId) {
    const z = LOCAL_ZONES[zoneId];
    return {
      id: z.id,
      name: z.name,
      floorColor: z.floorColor,
      wallColor: z.wallColor,
      obstacles: z.obstacles,
      portals: z.portals,
      npcs: z.npcs,
      pickups: z.pickups.map((pk) => ({ ...LOCAL_ITEMS[pk.id], x: pk.x, y: pk.y })),
      enemies: z.enemies.map((e) => ({ ...e, active: e.hp > 0 })),
      playersHere: [
        { id: player.id, name: player.name, x: player.x, y: player.y, facing: player.facing, level: player.level },
        ...(bot.zone === zoneId ? [bot] : [])
      ]
    };
  }

  function start() {
    emit({
      type: 'welcome',
      player,
      zone: buildZone(player.zone),
      catalog: { mapSize: { width: ZONE_W, height: ZONE_H }, skills: LOCAL_SKILLS, items: LOCAL_ITEMS }
    });
    setInterval(() => {
      if (player.mp < player.maxMp) {
        player.mp = Math.min(player.maxMp, player.mp + 2);
        emit({ type: 'sync', player });
      }
      if (bot.zone === player.zone && Math.random() < 0.5) {
        bot.x = Math.max(4, Math.min(30, bot.x + (Math.random() - 0.5) * 1.6));
        bot.y = Math.max(4, Math.min(20, bot.y + (Math.random() - 0.5) * 1.6));
        emit({ type: 'player_pos', id: bot.id, x: bot.x, y: bot.y, facing: bot.facing });
      }
    }, 1500);
  }

  function movePos(x, y, facing) {
    player.x = x;
    player.y = y;
    player.facing = facing;
    const portal = LOCAL_ZONES[player.zone].portals.find((p) => Math.hypot(p.x - x, p.y - y) < 0.9);
    if (portal) {
      player.zone = portal.target;
      player.x = portal.spawnX;
      player.y = portal.spawnY;
      emit({ type: 'sync', player, zone: buildZone(player.zone) });
      emit({ type: 'log', text: `Entered ${LOCAL_ZONES[player.zone].name}.` });
    }
  }

  function useSkill(skillId, targetX, targetY) {
    const skill = LOCAL_SKILLS[skillId];
    if (!skill || player.mp < skill.mpCost) return;
    player.mp -= skill.mpCost;
    if (skill.heal) {
      player.hp = Math.min(player.maxHp, player.hp + skill.heal);
      emit({ type: 'skill_fx', fromX: player.x, fromY: player.y, toX: player.x, toY: player.y, color: skill.color, label: `+${skill.heal}` });
      return emit({ type: 'sync', player });
    }
    const enemies = LOCAL_ZONES[player.zone].enemies.filter((e) => e.hp > 0);
    let target = null;
    let best = skill.range;
    for (const e of enemies) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d <= best) { best = d; target = e; }
    }
    if (!target) {
      emit({ type: 'skill_fx', fromX: player.x, fromY: player.y, toX: targetX ?? player.x + 2, toY: targetY ?? player.y, color: skill.color });
      return emit({ type: 'sync', player });
    }
    target.hp = Math.max(0, target.hp - skill.power);
    emit({ type: 'skill_fx', fromX: player.x, fromY: player.y, toX: target.x, toY: target.y, color: skill.color, label: `-${skill.power}` });
    if (target.hp <= 0) {
      player.xp += target.xp;
      player.level = 1 + Math.floor(player.xp / 100);
      player.maxHp = 100 + (player.level - 1) * 20;
      emit({ type: 'log', text: `Defeated ${target.name} (+${target.xp} XP).` });
      setTimeout(() => { target.hp = target.maxHp; target.x = target.spawnX; target.y = target.spawnY; emit({ type: 'zone_update', zone: buildZone(player.zone) }); }, 10000);
    }
    emit({ type: 'sync', player, zone: buildZone(player.zone) });
  }

  function pickup(itemId) {
    if (!player.inventory.includes(itemId)) {
      player.inventory.push(itemId);
      emit({ type: 'log', text: `Picked up ${LOCAL_ITEMS[itemId].name}.` });
      emit({ type: 'sync', player });
    }
  }

  function useItem(itemId) {
    const idx = player.inventory.indexOf(itemId);
    const item = LOCAL_ITEMS[itemId];
    if (idx === -1 || !item?.consumable) return;
    player.inventory.splice(idx, 1);
    if (item.heal) player.hp = Math.min(player.maxHp, player.hp + item.heal);
    if (item.mpRestore) player.mp = Math.min(player.maxMp, player.mp + item.mpRestore);
    emit({ type: 'log', text: `Used ${item.name}.` });
    emit({ type: 'sync', player });
  }

  function chat(text) {
    emit({ type: 'chat', sender: player.name, text });
  }

  return { start, movePos, useSkill, pickup, useItem, chat };
}
