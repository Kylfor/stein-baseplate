/**
 * Camera-follow 2D top-down pixel-art canvas renderer for stein-baseplate.
 */
const TILE = 32;

export function createBaseplateCanvas(canvas, minimap, callbacks) {
  const ctx = canvas.getContext('2d');
  const mctx = minimap.getContext('2d');

  let zoneW = 36;
  let zoneH = 24;
  let player = null;
  let zone = null;
  const remotes = new Map();
  const fx = [];
  const floatText = [];

  const keys = new Set();
  let clickTarget = null;
  let lastSent = 0;
  let time = 0;

  function resize() {
    canvas.width = canvas.clientWidth || window.innerWidth;
    canvas.height = canvas.clientHeight || window.innerHeight;
    ctx.imageSmoothingEnabled = false;
  }
  window.addEventListener('resize', resize);
  resize();

  function isTyping() {
    const a = document.activeElement;
    return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA');
  }

  window.addEventListener('keydown', (e) => {
    if (isTyping()) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      e.preventDefault();
      keys.add(k);
      clickTarget = null;
    } else if (k === 'e') {
      e.preventDefault();
      interactNearest();
    } else if (k >= '1' && k <= '4') {
      const idx = Number(k) - 1;
      if (player?.skills?.[idx]) callbacks.onUseSkill(player.skills[idx]);
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  function getCamera() {
    if (!player) return { x: 0, y: 0 };
    const maxCamX = Math.max(0, zoneW * TILE - canvas.width);
    const maxCamY = Math.max(0, zoneH * TILE - canvas.height);
    const cx = Math.max(0, Math.min(maxCamX, player.x * TILE - canvas.width / 2));
    const cy = Math.max(0, Math.min(maxCamY, player.y * TILE - canvas.height / 2));
    return { x: cx, y: cy };
  }

  canvas.addEventListener('click', (e) => {
    if (!player || !zone) return;
    const rect = canvas.getBoundingClientRect();
    const cam = getCamera();
    const wx = (e.clientX - rect.left + cam.x) / TILE;
    const wy = (e.clientY - rect.top + cam.y) / TILE;

    const enemy = zone.enemies?.find((en) => en.active && Math.hypot(en.x - wx, en.y - wy) < 1.2);
    if (enemy && player.skills?.[1]) {
      callbacks.onUseSkill(player.skills[1], enemy.x, enemy.y);
      return;
    }

    clickTarget = { x: Math.max(1.2, Math.min(zoneW - 1.2, wx)), y: Math.max(1.2, Math.min(zoneH - 1.2, wy)) };
  });

  function isBlocked(nx, ny) {
    if (!zone) return false;
    for (const ob of zone.obstacles || []) {
      if (nx > ob.x - 0.35 && nx < ob.x + ob.w + 0.35 && ny > ob.y - 0.35 && ny < ob.y + ob.h + 0.35) {
        return true;
      }
    }
    return false;
  }

  function getNearestInteractable() {
    if (!player || !zone) return null;
    for (const npc of zone.npcs || []) {
      if (Math.hypot(npc.x - player.x, npc.y - player.y) < 2.2) return { kind: 'npc', obj: npc };
    }
    for (const pk of zone.pickups || []) {
      if (!player.inventory.includes(pk.id) && Math.hypot(pk.x - player.x, pk.y - player.y) < 2.0) {
        return { kind: 'pickup', obj: pk };
      }
    }
    return null;
  }

  function interactNearest() {
    const n = getNearestInteractable();
    if (!n) return;
    if (n.kind === 'npc') callbacks.onNpcDialogue(n.obj);
    else if (n.kind === 'pickup') callbacks.onPickup(n.obj.id);
  }

  function sync(payload) {
    if (payload.catalog?.mapSize) {
      zoneW = payload.catalog.mapSize.width;
      zoneH = payload.catalog.mapSize.height;
    }
    if (payload.player) {
      const prevZ = player?.zone;
      player = { ...payload.player };
      if (prevZ !== player.zone) {
        clickTarget = null;
        remotes.clear();
      }
    }
    if (payload.zone) {
      zone = payload.zone;
      const seen = new Set();
      for (const p of zone.playersHere || []) {
        if (player && p.id === player.id) continue;
        seen.add(p.id);
        const ex = remotes.get(p.id);
        if (ex) { ex.targetX = p.x; ex.targetY = p.y; ex.facing = p.facing; }
        else remotes.set(p.id, { ...p, targetX: p.x, targetY: p.y });
      }
      for (const id of remotes.keys()) if (!seen.has(id)) remotes.delete(id);
    }
  }

  function updateRemotePos({ id, x, y, facing }) {
    const r = remotes.get(id);
    if (r) { r.targetX = x; r.targetY = y; r.facing = facing; }
  }

  function updateEnemyPos({ id, x, y, hp, maxHp }) {
    const e = zone?.enemies?.find((en) => en.id === id);
    if (e) { e.x = x; e.y = y; e.hp = hp; e.maxHp = maxHp; e.active = hp > 0; }
  }

  function spawnFx({ fromX, fromY, toX, toY, color, label }) {
    fx.push({ fromX, fromY, toX, toY, color: color || '#fff', progress: 0, label });
  }

  function drawCharacter(x, y, name, color, moving) {
    const px = x * TILE;
    const py = y * TILE;
    const bob = moving ? Math.sin(time * 14) * 2 : 0;

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(px - 8, py + 9, 16, 5);
    ctx.fillStyle = color;
    ctx.fillRect(px - 7, py - 5 + bob, 14, 15);
    ctx.fillStyle = '#f3d2b3';
    ctx.fillRect(px - 5, py - 13 + bob, 10, 8);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(px - 6, py - 16 + bob, 12, 4);

    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    const w = ctx.measureText(name).width + 8;
    ctx.fillRect(px - w / 2, py - 30 + bob, w, 13);
    ctx.fillStyle = '#f9fafb';
    ctx.fillText(name, px, py - 20 + bob);
  }

  function drawMinimap() {
    if (!player || !zone) return;
    const mw = minimap.width;
    const mh = minimap.height;
    mctx.fillStyle = '#0f141c';
    mctx.fillRect(0, 0, mw, mh);

    const sx = mw / zoneW;
    const sy = mh / zoneH;
    mctx.fillStyle = '#374151';
    for (const ob of zone.obstacles || []) {
      mctx.fillRect(ob.x * sx, ob.y * sy, ob.w * sx, ob.h * sy);
    }
    mctx.fillStyle = '#38bdf8';
    for (const pt of zone.portals || []) {
      mctx.fillRect(pt.x * sx - 2, pt.y * sy - 2, 4, 4);
    }
    mctx.fillStyle = '#ef4444';
    for (const e of zone.enemies || []) {
      if (e.active) mctx.fillRect(e.x * sx - 2, e.y * sy - 2, 4, 4);
    }
    mctx.fillStyle = '#facc15';
    mctx.fillRect(player.x * sx - 2.5, player.y * sy - 2.5, 5, 5);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;

    if (player && zone) {
      let dx = 0;
      let dy = 0;
      if (keys.has('w') || keys.has('arrowup')) dy -= 1;
      if (keys.has('s') || keys.has('arrowdown')) dy += 1;
      if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
      if (keys.has('d') || keys.has('arrowright')) dx += 1;

      let moving = false;
      const speed = 6.0;
      if (dx !== 0 || dy !== 0) {
        const l = Math.hypot(dx, dy);
        dx /= l; dy /= l; moving = true;
      } else if (clickTarget) {
        const tx = clickTarget.x - player.x;
        const ty = clickTarget.y - player.y;
        const d = Math.hypot(tx, ty);
        if (d > 0.15) { dx = tx / d; dy = ty / d; moving = true; }
        else clickTarget = null;
      }

      if (moving) {
        const nx = Math.max(1.2, Math.min(zoneW - 1.2, player.x + dx * speed * dt));
        const ny = Math.max(1.2, Math.min(zoneH - 1.2, player.y + dy * speed * dt));
        if (!isBlocked(nx, player.y)) player.x = nx;
        if (!isBlocked(player.x, ny)) player.y = ny;
        player.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        if (now - lastSent > 80) {
          lastSent = now;
          callbacks.onMovePos(Number(player.x.toFixed(2)), Number(player.y.toFixed(2)), player.facing);
        }
      }

      for (const r of remotes.values()) {
        r.x += (r.targetX - r.x) * 0.25;
        r.y += (r.targetY - r.y) * 0.25;
      }

      const cam = getCamera();
      ctx.fillStyle = zone.wallColor || '#11141a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

      // Floor
      ctx.fillStyle = zone.floorColor || '#232832';
      ctx.fillRect(TILE, TILE, (zoneW - 2) * TILE, (zoneH - 2) * TILE);

      // Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = 1;
      for (let x = 1; x < zoneW - 1; x++) {
        for (let y = 1; y < zoneH - 1; y++) {
          ctx.strokeRect(x * TILE, y * TILE, TILE, TILE);
        }
      }

      // Obstacles
      for (const ob of zone.obstacles || []) {
        ctx.fillStyle = '#374151';
        ctx.fillRect(ob.x * TILE, ob.y * TILE, ob.w * TILE, ob.h * TILE);
        ctx.strokeStyle = '#4b5563';
        ctx.strokeRect(ob.x * TILE, ob.y * TILE, ob.w * TILE, ob.h * TILE);
      }

      // Portals
      for (const pt of zone.portals || []) {
        const px = pt.x * TILE;
        const py = pt.y * TILE;
        ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.stroke();
        ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#bae6fd';
        ctx.fillText(pt.label, px, py + 24);
      }

      // Pickups
      for (const pk of zone.pickups || []) {
        if (player.inventory.includes(pk.id)) continue;
        const px = pk.x * TILE;
        const py = pk.y * TILE + Math.sin(time * 4) * 2;
        ctx.fillStyle = pk.color;
        ctx.fillRect(px - 6, py - 6, 12, 12);
        ctx.strokeStyle = '#fff'; ctx.strokeRect(px - 6, py - 6, 12, 12);
      }

      // NPCs
      for (const npc of zone.npcs || []) {
        drawCharacter(npc.x, npc.y, npc.name, '#eab308', false);
      }

      // Enemies
      for (const en of zone.enemies || []) {
        if (!en.active) continue;
        const ex = en.x * TILE;
        const ey = en.y * TILE + Math.sin(time * 5) * 2;
        ctx.fillStyle = en.color;
        ctx.beginPath(); ctx.arc(ex, ey, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(ex - 16, ey - 20, 32, 4);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(ex - 15, ey - 19, 30 * (en.hp / en.maxHp), 2);
        ctx.font = '600 9px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fecaca';
        ctx.fillText(en.name, ex, ey - 24);
      }

      // Remote players
      for (const r of remotes.values()) {
        drawCharacter(r.x, r.y, r.name, '#38bdf8', Math.hypot(r.targetX - r.x, r.targetY - r.y) > 0.05);
      }

      // Local player
      drawCharacter(player.x, player.y, player.name, '#60a5fa', moving);

      // [E] Prompt
      const nearest = getNearestInteractable();
      if (nearest) {
        const ox = nearest.obj.x * TILE;
        const oy = nearest.obj.y * TILE - 34;
        ctx.fillStyle = '#facc15';
        ctx.fillRect(ox - 24, oy - 11, 48, 15);
        ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#111827';
        ctx.fillText('[E] Talk', ox, oy);
      }

      // FX
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i];
        f.progress += dt * 4.5;
        if (f.progress >= 1) {
          if (f.label) floatText.push({ x: f.toX, y: f.toY - 0.5, text: f.label, color: f.color, life: 1.0 });
          fx.splice(i, 1);
          continue;
        }
        const cx = (f.fromX + (f.toX - f.fromX) * f.progress) * TILE;
        const cy = (f.fromY + (f.toY - f.fromY) * f.progress) * TILE;
        ctx.fillStyle = f.color;
        ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
      }

      for (let i = floatText.length - 1; i >= 0; i--) {
        const ft = floatText[i];
        ft.life -= dt * 1.1;
        ft.y -= dt * 0.8;
        if (ft.life <= 0) { floatText.splice(i, 1); continue; }
        ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x * TILE, ft.y * TILE);
      }

      ctx.restore();
      drawMinimap();
    }

    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return { sync, updateRemotePos, updateEnemyPos, spawnFx };
}
