import { createLocalEngine } from './localEngine.js';
import { createBaseplateCanvas } from './canvas.js';

const loginOverlay = document.getElementById('login-overlay');
const loginForm = document.getElementById('login-form');
const nameInput = document.getElementById('login-name');
const passwordInput = document.getElementById('login-password');
const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const authError = document.getElementById('auth-error');
const authSubmit = document.getElementById('auth-submit');

let authMode = 'login'; // 'login' | 'register'
const USERNAME_RE = /^[a-zA-Z0-9_]{3,18}$/;
const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;

const hudName = document.getElementById('hud-name');
const hudLevel = document.getElementById('hud-level');
const hpFill = document.getElementById('hp-fill');
const mpFill = document.getElementById('mp-fill');
const xpFill = document.getElementById('xp-fill');
const hpText = document.getElementById('hp-text');
const mpText = document.getElementById('mp-text');
const xpText = document.getElementById('xp-text');
const zoneNameEl = document.getElementById('zone-name');
const connModeEl = document.getElementById('conn-mode');
const hotbarEl = document.getElementById('hotbar');
const invListEl = document.getElementById('inv-list');
const invDrawer = document.getElementById('inv-drawer');
const invToggle = document.getElementById('inv-toggle');
const chatLog = document.getElementById('chat-log');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const dialogueBox = document.getElementById('dialogue-box');
const dialogueName = document.getElementById('dialogue-name');
const dialogueText = document.getElementById('dialogue-text');
const dialogueClose = document.getElementById('dialogue-close');

const DEFAULT_WS_URL =
  new URLSearchParams(window.location.search).get('server') ||
  (location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`
    : 'wss://stein-baseplate.onrender.com');

let transport = null;
let catalog = null;
let worldCanvas = null;

function addLog(text, isChat = false) {
  const div = document.createElement('div');
  div.className = isChat ? 'log-line log-chat' : 'log-line';
  div.textContent = text;
  chatLog.appendChild(div);
  while (chatLog.children.length > 60) chatLog.removeChild(chatLog.firstChild);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function renderHud(player, zone) {
  if (player) {
    hudName.textContent = player.name;
    hudLevel.textContent = `Lv.${player.level}`;
    hpFill.style.width = `${Math.round((player.hp / player.maxHp) * 100)}%`;
    mpFill.style.width = `${Math.round((player.mp / player.maxMp) * 100)}%`;
    xpFill.style.width = `${player.xp % 100}%`;
    hpText.textContent = `${player.hp}/${player.maxHp}`;
    mpText.textContent = `${player.mp}/${player.maxMp}`;
    xpText.textContent = `${player.xp % 100}/100 XP`;

    if (catalog?.skills) {
      hotbarEl.innerHTML = player.skills
        .map((id, idx) => {
          const s = catalog.skills[id];
          if (!s) return '';
          return `<button type="button" class="slot" data-skill="${id}" title="${s.description}">
            <span class="slot-key">${idx + 1}</span>
            <span class="slot-name">${s.name}</span>
            <span class="slot-cost">${s.mpCost ? `${s.mpCost} MP` : 'Free'}</span>
          </button>`;
        })
        .join('');
      hotbarEl.querySelectorAll('[data-skill]').forEach((btn) => {
        btn.addEventListener('click', () => transport?.useSkill(btn.getAttribute('data-skill')));
      });
    }

    if (catalog?.items) {
      invListEl.innerHTML = player.inventory.length
        ? player.inventory
            .map((id) => {
              const it = catalog.items[id];
              if (!it) return '';
              return `<div class="inv-item">
                <span>${it.name}</span>
                ${it.consumable ? `<button type="button" class="btn-use" data-item="${id}">Use</button>` : '<span class="tag">Item</span>'}
              </div>`;
            })
            .join('')
        : '<div class="empty">Empty</div>';
      invListEl.querySelectorAll('[data-item]').forEach((btn) => {
        btn.addEventListener('click', () => transport?.useItem(btn.getAttribute('data-item')));
      });
    }
  }
  if (zone) {
    zoneNameEl.textContent = zone.name;
  }
}

function showAuthError(msg) {
  if (!msg) {
    authError.classList.add('hidden');
    authError.textContent = '';
  } else {
    authError.textContent = msg;
    authError.classList.remove('hidden');
  }
}

function setAuthMode(mode) {
  authMode = mode;
  tabLogin.classList.toggle('active', mode === 'login');
  tabRegister.classList.toggle('active', mode === 'register');
  passwordInput.setAttribute('autocomplete', mode === 'login' ? 'current-password' : 'new-password');
  authSubmit.textContent = mode === 'login' ? 'Log In' : 'Create Account';
  showAuthError('');
}

tabLogin.addEventListener('click', () => setAuthMode('login'));
tabRegister.addEventListener('click', () => setAuthMode('register'));

function handleMsg(msg) {
  if (msg.type === 'welcome') {
    authSubmit.disabled = false;
    authSubmit.textContent = authMode === 'login' ? 'Log In' : 'Create Account';
    loginOverlay.classList.add('hidden');
    catalog = msg.catalog;
    renderHud(msg.player, msg.zone);
    worldCanvas?.sync(msg);
    addLog(`Connected to ${msg.zone.name}.`);
  } else if (msg.type === 'auth_error') {
    authSubmit.disabled = false;
    authSubmit.textContent = authMode === 'login' ? 'Log In' : 'Create Account';
    loginOverlay.classList.remove('hidden');
    showAuthError(msg.error);
  } else if (msg.type === 'sync' || msg.type === 'zone_update') {
    renderHud(msg.player, msg.zone);
    worldCanvas?.sync(msg);
  } else if (msg.type === 'player_pos') {
    worldCanvas?.updateRemotePos(msg);
  } else if (msg.type === 'enemy_pos') {
    worldCanvas?.updateEnemyPos(msg);
  } else if (msg.type === 'skill_fx') {
    worldCanvas?.spawnFx(msg);
  } else if (msg.type === 'log') {
    addLog(msg.text);
  } else if (msg.type === 'chat') {
    addLog(`${msg.sender}: ${msg.text}`, true);
  }
}

function startLocal(name) {
  connModeEl.textContent = 'Local Mode';
  const engine = createLocalEngine(name, handleMsg);
  transport = {
    movePos: (x, y, facing) => engine.movePos(x, y, facing),
    useSkill: (skillId, tx, ty) => engine.useSkill(skillId, tx, ty),
    pickup: (itemId) => engine.pickup(itemId),
    useItem: (itemId) => engine.useItem(itemId),
    chat: (text) => engine.chat(text)
  };
  engine.start();
}

function connect(username, password, mode, wsUrl) {
  if (!wsUrl) return startLocal(username);
  connModeEl.textContent = 'Connecting…';
  authSubmit.disabled = true;
  authSubmit.textContent = 'Connecting…';
  let settled = false;
  let ws;
  try { ws = new WebSocket(wsUrl); } catch { return startLocal(username); }

  const wakeNote = setTimeout(() => {
    if (!settled) {
      connModeEl.textContent = 'Waking Server…';
      authSubmit.textContent = 'Waking Server…';
    }
  }, 2500);

  const timer = setTimeout(() => {
    if (!settled) {
      settled = true;
      try { ws.close(); } catch {}
      authSubmit.disabled = false;
      authSubmit.textContent = mode === 'login' ? 'Log In' : 'Create Account';
      showAuthError('Server timed out. Please try again in a moment.');
    }
  }, 20000);

  ws.addEventListener('open', () => {
    settled = true;
    clearTimeout(wakeNote);
    clearTimeout(timer);
    connModeEl.textContent = 'Live Server';
    ws.send(JSON.stringify({ type: mode, username, password }));
    transport = {
      movePos: (x, y, facing) => ws.send(JSON.stringify({ type: 'move_pos', x, y, facing })),
      useSkill: (skillId, targetX, targetY) => ws.send(JSON.stringify({ type: 'use_skill', skillId, targetX, targetY })),
      pickup: (itemId) => ws.send(JSON.stringify({ type: 'pickup', itemId })),
      useItem: (itemId) => ws.send(JSON.stringify({ type: 'use_item', itemId })),
      chat: (text) => ws.send(JSON.stringify({ type: 'chat', text }))
    };
  });

  ws.addEventListener('message', (ev) => {
    try { handleMsg(JSON.parse(ev.data)); } catch {}
  });
}

worldCanvas = createBaseplateCanvas(
  document.getElementById('game-canvas'),
  document.getElementById('minimap'),
  {
    onMovePos: (x, y, facing) => transport?.movePos(x, y, facing),
    onUseSkill: (skillId, tx, ty) => transport?.useSkill(skillId, tx, ty),
    onPickup: (itemId) => transport?.pickup(itemId),
    onNpcDialogue: (npc) => {
      dialogueName.textContent = npc.name;
      dialogueText.textContent = npc.dialogue;
      dialogueBox.classList.remove('hidden');
    }
  }
);

invToggle.addEventListener('click', () => invDrawer.classList.toggle('hidden'));
dialogueClose.addEventListener('click', () => dialogueBox.classList.add('hidden'));

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  transport?.chat(text);
  chatInput.value = '';
});

loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const username = nameInput.value.trim();
  const password = passwordInput.value;
  if (!USERNAME_RE.test(username)) {
    return showAuthError('Username must be 3–18 characters (letters, numbers, underscores only).');
  }
  if (!PASSWORD_RE.test(password)) {
    return showAuthError('Password must be 8–64 characters and include at least 1 letter and 1 number.');
  }
  showAuthError('');
  connect(username, password, authMode, DEFAULT_WS_URL);
});
