import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { ZONES, SKILLS, ITEMS, ZONE_W, ZONE_H } from './world.js';
import { validateCredentials, hashPassword, verifyPassword, loadAccounts, saveAccounts } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const PORT = Number(process.env.PORT || 3001);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

// accounts: { [lowerId]: { passwordHash, player } }
const accounts = loadAccounts();
const clients = new Map(); // ws -> playerId

// Live enemy state per zone
const zoneEnemies = {};
for (const [zoneId, z] of Object.entries(ZONES)) {
  zoneEnemies[zoneId] = z.enemies.map((e) => ({
    ...e,
    spawnX: e.x,
    spawnY: e.y,
    hp: e.maxHp,
    respawnAt: 0
  }));
}

function getLevel(xp) {
  return 1 + Math.floor(xp / 100);
}

function createPlayer(name) {
  return {
    id: name.toLowerCase(),
    name,
    zone: 'town',
    x: ZONES.town.spawn.x,
    y: ZONES.town.spawn.y,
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
}

function getPlayer(pid) {
  return accounts[pid]?.player || null;
}

function getZonePlayers(zoneId) {
  const list = [];
  for (const [, pid] of clients.entries()) {
    const p = getPlayer(pid);
    if (p && p.zone === zoneId) {
      list.push({ id: p.id, name: p.name, x: p.x, y: p.y, facing: p.facing, level: p.level, hp: p.hp, maxHp: p.maxHp });
    }
  }
  return list;
}

function getZonePayload(zoneId) {
  const z = ZONES[zoneId];
  const now = Date.now();
  const enemies = zoneEnemies[zoneId].map((e) => {
    if (e.hp <= 0 && e.respawnAt && now >= e.respawnAt) {
      e.hp = e.maxHp;
      e.x = e.spawnX;
      e.y = e.spawnY;
      e.respawnAt = 0;
    }
    return { id: e.id, name: e.name, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, xp: e.xp, color: e.color, active: e.hp > 0 };
  });

  return {
    id: z.id,
    name: z.name,
    floorColor: z.floorColor,
    wallColor: z.wallColor,
    obstacles: z.obstacles,
    portals: z.portals,
    npcs: z.npcs,
    pickups: z.pickups.map((pk) => ({ ...ITEMS[pk.id], x: pk.x, y: pk.y })),
    enemies,
    playersHere: getZonePlayers(zoneId)
  };
}

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function broadcastZone(zoneId, msg, excludeWs = null) {
  for (const [ws, pid] of clients.entries()) {
    const p = getPlayer(pid);
    if (p && p.zone === zoneId && ws !== excludeWs) send(ws, msg);
  }
}

function broadcastAll(msg) {
  for (const [ws] of clients.entries()) send(ws, msg);
}

function completeAuth(ws, player) {
  // Disconnect any previous active session for this account
  for (const [otherWs, otherPid] of clients.entries()) {
    if (otherPid === player.id && otherWs !== ws) {
      send(otherWs, { type: 'auth_error', error: 'Logged in from another location.' });
      otherWs.close();
      clients.delete(otherWs);
    }
  }

  clients.set(ws, player.id);
  send(ws, {
    type: 'welcome',
    player,
    zone: getZonePayload(player.zone),
    catalog: { mapSize: { width: ZONE_W, height: ZONE_H }, skills: SKILLS, items: ITEMS }
  });
  broadcastZone(player.zone, { type: 'zone_update', zone: getZonePayload(player.zone) }, ws);
  broadcastZone(player.zone, { type: 'log', text: `${player.name} entered ${ZONES[player.zone].name}.` }, ws);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok', online: clients.size }));
  }
  const filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }

    if (msg.type === 'register') {
      const v = validateCredentials(msg.username, msg.password);
      if (!v.ok) return send(ws, { type: 'auth_error', error: v.error });
      const id = v.username.toLowerCase();
      if (accounts[id]) {
        return send(ws, { type: 'auth_error', error: 'That username is already taken.' });
      }
      const player = createPlayer(v.username);
      accounts[id] = { passwordHash: hashPassword(v.password), player };
      saveAccounts(accounts);
      return completeAuth(ws, player);
    }

    if (msg.type === 'login') {
      const v = validateCredentials(msg.username, msg.password);
      if (!v.ok) return send(ws, { type: 'auth_error', error: v.error });
      const id = v.username.toLowerCase();
      const acct = accounts[id];
      if (!acct || !verifyPassword(v.password, acct.passwordHash)) {
        return send(ws, { type: 'auth_error', error: 'Invalid username or password.' });
      }
      return completeAuth(ws, acct.player);
    }

    const pid = clients.get(ws);
    if (!pid) return;
    const player = getPlayer(pid);
    if (!player) return;

    if (msg.type === 'move_pos') {
      const nx = Math.max(1, Math.min(ZONE_W - 2, Number(msg.x)));
      const ny = Math.max(1, Math.min(ZONE_H - 2, Number(msg.y)));
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
      player.x = nx;
      player.y = ny;
      player.facing = msg.facing || player.facing;

      const portal = ZONES[player.zone].portals.find((p) => Math.hypot(p.x - nx, p.y - ny) < 0.9);
      if (portal) {
        const oldZone = player.zone;
        player.zone = portal.target;
        player.x = portal.spawnX;
        player.y = portal.spawnY;
        saveAccounts(accounts);
        broadcastZone(oldZone, { type: 'zone_update', zone: getZonePayload(oldZone) }, ws);
        broadcastZone(player.zone, { type: 'zone_update', zone: getZonePayload(player.zone) }, ws);
        send(ws, { type: 'sync', player, zone: getZonePayload(player.zone) });
        send(ws, { type: 'log', text: `Entered ${ZONES[player.zone].name}.` });
        return;
      }

      broadcastZone(player.zone, { type: 'player_pos', id: player.id, x: player.x, y: player.y, facing: player.facing }, ws);
    } else if (msg.type === 'use_skill') {
      const skill = SKILLS[msg.skillId];
      if (!skill || player.mp < skill.mpCost) return;
      player.mp -= skill.mpCost;

      if (skill.heal) {
        player.hp = Math.min(player.maxHp, player.hp + skill.heal);
        saveAccounts(accounts);
        broadcastZone(player.zone, { type: 'skill_fx', fromX: player.x, fromY: player.y, toX: player.x, toY: player.y, color: skill.color, label: `+${skill.heal}` });
        send(ws, { type: 'sync', player });
        return;
      }

      const enemies = zoneEnemies[player.zone].filter((e) => e.hp > 0);
      let target = null;
      let bestDist = skill.range;
      for (const e of enemies) {
        const d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d <= bestDist) {
          bestDist = d;
          target = e;
        }
      }

      if (!target) {
        broadcastZone(player.zone, { type: 'skill_fx', fromX: player.x, fromY: player.y, toX: msg.targetX ?? player.x + 2, toY: msg.targetY ?? player.y, color: skill.color });
        send(ws, { type: 'sync', player });
        return;
      }

      target.hp = Math.max(0, target.hp - skill.power);
      broadcastZone(player.zone, { type: 'skill_fx', fromX: player.x, fromY: player.y, toX: target.x, toY: target.y, color: skill.color, label: `-${skill.power}` });
      if (target.hp <= 0) {
        target.respawnAt = Date.now() + 15000;
        player.xp += target.xp;
        player.level = getLevel(player.xp);
        player.maxHp = 100 + (player.level - 1) * 20;
        saveAccounts(accounts);
        send(ws, { type: 'log', text: `Defeated ${target.name} (+${target.xp} XP).` });
      }
      send(ws, { type: 'sync', player, zone: getZonePayload(player.zone) });
      broadcastZone(player.zone, { type: 'zone_update', zone: getZonePayload(player.zone) }, ws);
    } else if (msg.type === 'pickup') {
      const pk = ZONES[player.zone].pickups.find((p) => p.id === msg.itemId);
      if (pk && !player.inventory.includes(pk.id)) {
        player.inventory.push(pk.id);
        saveAccounts(accounts);
        send(ws, { type: 'log', text: `Picked up ${ITEMS[pk.id].name}.` });
        send(ws, { type: 'sync', player });
      }
    } else if (msg.type === 'use_item') {
      const idx = player.inventory.indexOf(msg.itemId);
      const item = ITEMS[msg.itemId];
      if (idx === -1 || !item?.consumable) return;
      player.inventory.splice(idx, 1);
      if (item.heal) player.hp = Math.min(player.maxHp, player.hp + item.heal);
      if (item.mpRestore) player.mp = Math.min(player.maxMp, player.mp + item.mpRestore);
      saveAccounts(accounts);
      send(ws, { type: 'log', text: `Used ${item.name}.` });
      send(ws, { type: 'sync', player });
    } else if (msg.type === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 200);
      if (text) broadcastAll({ type: 'chat', sender: player.name, text });
    }
  });

  ws.on('close', () => {
    const pid = clients.get(ws);
    clients.delete(ws);
    if (pid) {
      const p = getPlayer(pid);
      if (p) {
        saveAccounts(accounts);
        broadcastZone(p.zone, { type: 'zone_update', zone: getZonePayload(p.zone) });
      }
    }
  });
});

// Passive MP regen & enemy roaming
setInterval(() => {
  for (const [ws, pid] of clients.entries()) {
    const p = getPlayer(pid);
    if (p && p.mp < p.maxMp) {
      p.mp = Math.min(p.maxMp, p.mp + 2);
      send(ws, { type: 'sync', player: p });
    }
  }
}, 5000);

setInterval(() => {
  for (const [zoneId, list] of Object.entries(zoneEnemies)) {
    for (const e of list) {
      if (e.hp > 0 && Math.random() < 0.5) {
        e.x = Math.max(3, Math.min(ZONE_W - 4, Number((e.x + (Math.random() - 0.5) * 1.6).toFixed(2))));
        e.y = Math.max(3, Math.min(ZONE_H - 4, Number((e.y + (Math.random() - 0.5) * 1.6).toFixed(2))));
        broadcastZone(zoneId, { type: 'enemy_pos', id: e.id, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp });
      }
    }
  }
}, 900);

server.listen(PORT, () => {
  console.log(`stein-baseplate server running on http://localhost:${PORT}`);
});
