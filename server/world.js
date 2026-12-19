/**
 * Theme-agnostic 2D MMORPG Baseplate World Data.
 * Zones are 36x24 tiles (32px per tile) with camera follow, obstacles, NPCs, portals, and enemies.
 */

export const ZONE_W = 36;
export const ZONE_H = 24;

export const SKILLS = {
  strike: { id: 'strike', name: 'Basic Strike', mpCost: 0, power: 16, range: 2.2, color: '#e5e7eb', cooldownMs: 500, description: 'Melee strike at close range.' },
  bolt: { id: 'bolt', name: 'Energy Bolt', mpCost: 8, power: 26, range: 7.5, color: '#60a5fa', cooldownMs: 900, description: 'Ranged projectile attack.' },
  mend: { id: 'mend', name: 'Quick Mend', mpCost: 12, power: 0, heal: 30, range: 0, color: '#4ade80', cooldownMs: 2000, description: 'Restores 30 HP.' },
  nova: { id: 'nova', name: 'Pulse Wave', mpCost: 18, power: 38, range: 3.5, color: '#fbbf24', cooldownMs: 3000, description: 'Area pulse around the player.' }
};

export const ITEMS = {
  potion_hp: { id: 'potion_hp', name: 'Health Potion', color: '#ef4444', consumable: true, heal: 35, description: 'Restores 35 HP.' },
  potion_mp: { id: 'potion_mp', name: 'Mana Potion', color: '#3b82f6', consumable: true, mpRestore: 30, description: 'Restores 30 MP.' },
  token_alpha: { id: 'token_alpha', name: 'Quest Token', color: '#facc15', consumable: false, description: 'A generic quest objective item.' }
};

export const ZONES = {
  town: {
    id: 'town',
    name: 'Zone 1: Central Hub',
    floorColor: '#232832',
    wallColor: '#11141a',
    spawn: { x: 18, y: 12 },
    obstacles: [
      { x: 10, y: 7, w: 4, h: 3 },
      { x: 22, y: 7, w: 4, h: 3 },
      { x: 16, y: 16, w: 4, h: 2 }
    ],
    portals: [
      { target: 'field', x: 34, y: 12, spawnX: 2, spawnY: 12, label: 'East Field' },
      { target: 'ruins', x: 18, y: 1, spawnX: 18, spawnY: 21, label: 'North Ruins' }
    ],
    npcs: [
      {
        id: 'guide_npc',
        name: 'Guide NPC',
        x: 18,
        y: 9,
        dialogue: 'Welcome to the 2D MMORPG baseplate! Walk East to test combat, or North to explore Zone 3.'
      }
    ],
    pickups: [
      { id: 'potion_hp', x: 14, y: 12 },
      { id: 'potion_mp', x: 21, y: 12 }
    ],
    enemies: []
  },
  field: {
    id: 'field',
    name: 'Zone 2: East Grounds',
    floorColor: '#1e2c24',
    wallColor: '#0f1713',
    spawn: { x: 3, y: 12 },
    obstacles: [
      { x: 12, y: 5, w: 3, h: 4 },
      { x: 20, y: 13, w: 4, h: 3 }
    ],
    portals: [
      { target: 'town', x: 1, y: 12, spawnX: 32, spawnY: 12, label: 'Central Hub' }
    ],
    npcs: [],
    pickups: [
      { id: 'token_alpha', x: 28, y: 6 }
    ],
    enemies: [
      { id: 'slime_1', name: 'Target Dummy A', x: 16, y: 10, maxHp: 50, xp: 25, color: '#4ade80' },
      { id: 'slime_2', name: 'Target Dummy B', x: 26, y: 15, maxHp: 70, xp: 35, color: '#fb923c' }
    ]
  },
  ruins: {
    id: 'ruins',
    name: 'Zone 3: North Sector',
    floorColor: '#262130',
    wallColor: '#120f18',
    spawn: { x: 18, y: 20 },
    obstacles: [
      { x: 8, y: 8, w: 3, h: 3 },
      { x: 25, y: 8, w: 3, h: 3 },
      { x: 16, y: 6, w: 4, h: 2 }
    ],
    portals: [
      { target: 'town', x: 18, y: 22, spawnX: 18, spawnY: 3, label: 'Central Hub' }
    ],
    npcs: [
      {
        id: 'keeper_npc',
        name: 'Sector Keeper',
        x: 18,
        y: 10,
        dialogue: 'This zone is ready for bosses, dungeons, or custom mechanics.'
      }
    ],
    pickups: [
      { id: 'potion_hp', x: 10, y: 16 }
    ],
    enemies: [
      { id: 'warden_1', name: 'Sector Guardian', x: 18, y: 13, maxHp: 110, xp: 60, color: '#c084fc' }
    ]
  }
};
