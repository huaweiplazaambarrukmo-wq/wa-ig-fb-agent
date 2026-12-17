import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './config.js';

const DATA_DIR = ROOT;
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const MAX_MESSAGES = 16; // ~8 giliran percakapan terakhir per user

let sessions = null;
let saveTimer = null;

function load() {
  if (sessions) return sessions;
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
  sessions = existsSync(SESSIONS_FILE) ? JSON.parse(readFileSync(SESSIONS_FILE, 'utf8')) : {};
  return sessions;
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
  }, 500);
}

export function sessionKey(platform, userId) {
  return `${platform}:${userId}`;
}

export function getHistory(key) {
  const s = load();
  return s[key]?.messages ?? [];
}

export function appendTurn(key, userText, assistantText) {
  const s = load();
  const entry = s[key] ?? (s[key] = { messages: [], updatedAt: 0 });
  entry.messages.push({ role: 'user', content: userText }, { role: 'assistant', content: assistantText });
  if (entry.messages.length > MAX_MESSAGES) entry.messages = entry.messages.slice(-MAX_MESSAGES);
  entry.updatedAt = Date.now();
  scheduleSave();
}

export function resetSession(key) {
  const s = load();
  delete s[key];
  scheduleSave();
}

/** Setelah eskalasi, bot diam sampai TTL habis agar admin bisa balas manual */
export function setHandoff(key, ttlMs) {
  const s = load();
  const entry = s[key] ?? (s[key] = { messages: [], updatedAt: 0 });
  entry.handoffUntil = Date.now() + ttlMs;
  scheduleSave();
}

export function isHandoff(key) {
  const entry = load()[key];
  return Boolean(entry && entry.handoffUntil && Date.now() < entry.handoffUntil);
}

export function clearHandoff(key) {
  const entry = load()[key];
  if (entry) {
    delete entry.handoffUntil;
    scheduleSave();
  }
}
