import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');

export const USERNAME_RE = /^[a-zA-Z0-9_]{3,18}$/;
export const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;

export function validateCredentials(username, password) {
  const u = String(username || '').trim();
  const p = String(password || '');
  if (!USERNAME_RE.test(u)) {
    return { ok: false, error: 'Username must be 3–18 characters (letters, numbers, underscores only).' };
  }
  if (!PASSWORD_RE.test(p)) {
    return { ok: false, error: 'Password must be 8–64 characters and include at least 1 letter and 1 number.' };
  }
  return { ok: true, username: u, password: p };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function loadAccounts() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(ACCOUNTS_FILE)) return {};
    return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8') || '{}');
  } catch {
    return {};
  }
}

export function saveAccounts(accounts) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save accounts:', err.message);
  }
}
