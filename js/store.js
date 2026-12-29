// store.js — everything that is saved on the device (localStorage).
//
// Layout of what is stored:
//   tangocho:theme          "auto" | "light" | "dark"   (plain string, read by index.html before CSS loads)
//   tangocho:mode           "guest" when the person chose to continue without an account
//   tangocho:guest          { items, settings, settingsTs }        guest data, this device only
//   tangocho:user:<uid>     { items, settings, settingsTs, settingsPending, pending, lastPull }
//
// "items" is the review pile: { [cardId]: { marked: boolean, ts: number } }.
// Rows with marked=false are kept so that a removal can win against an older
// "mark" coming from another device. "pending" holds changes not yet sent to
// the cloud, in the same shape.

import { LESSON_MIN, LESSON_MAX } from './deck.js';

const PREFIX = 'tangocho:';

export const DEFAULT_SETTINGS = Object.freeze({
  lessons: [1],
  shuffle: true,
  phrases: true,
  front: 'kanji',
});

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function removeKey(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

export const prefs = {
  getTheme() {
    try {
      const t = localStorage.getItem(PREFIX + 'theme');
      return t === 'light' || t === 'dark' ? t : 'auto';
    } catch {
      return 'auto';
    }
  },
  setTheme(theme) {
    try {
      if (theme === 'light' || theme === 'dark') localStorage.setItem(PREFIX + 'theme', theme);
      else localStorage.removeItem(PREFIX + 'theme');
    } catch {
      /* ignore */
    }
  },
  getMode() {
    return readJSON('mode', null);
  },
  setMode(mode) {
    if (mode) writeJSON('mode', mode);
    else removeKey('mode');
  },
};

export function sanitizeSettings(input) {
  const s = { ...DEFAULT_SETTINGS, ...(input && typeof input === 'object' ? input : {}) };
  const lessons = Array.isArray(s.lessons) ? s.lessons : [];
  const clean = [...new Set(lessons.map(Number).filter((n) => Number.isInteger(n) && n >= LESSON_MIN && n <= LESSON_MAX))];
  clean.sort((a, b) => a - b);
  return {
    lessons: clean,
    shuffle: Boolean(s.shuffle),
    phrases: Boolean(s.phrases),
    front: s.front === 'kana' ? 'kana' : 'kanji',
  };
}

function sanitizeItems(items) {
  const out = {};
  if (!items || typeof items !== 'object') return out;
  for (const [id, v] of Object.entries(items)) {
    if (typeof id !== 'string' || !v || typeof v !== 'object') continue;
    const ts = Number(v.ts);
    if (!Number.isFinite(ts)) continue;
    out[id] = { marked: Boolean(v.marked), ts };
  }
  return out;
}

export function emptyUserData() {
  return {
    items: {},
    settings: { ...DEFAULT_SETTINGS },
    settingsTs: 0,
    settingsPending: false,
    pending: {},
    lastPull: null,
  };
}

function normalise(data) {
  const base = emptyUserData();
  if (!data || typeof data !== 'object') return base;
  return {
    items: sanitizeItems(data.items),
    settings: sanitizeSettings(data.settings),
    settingsTs: Number.isFinite(Number(data.settingsTs)) ? Number(data.settingsTs) : 0,
    settingsPending: Boolean(data.settingsPending),
    pending: sanitizeItems(data.pending),
    lastPull: typeof data.lastPull === 'string' ? data.lastPull : null,
  };
}

export function loadUserData(uid) {
  return normalise(readJSON('user:' + uid, null));
}

export function saveUserData(uid, data) {
  return writeJSON('user:' + uid, data);
}

export function loadGuestData() {
  return normalise(readJSON('guest', null));
}

export function saveGuestData(data) {
  return writeJSON('guest', data);
}

export function clearGuestData() {
  removeKey('guest');
}

export function hasGuestData() {
  const g = readJSON('guest', null);
  return Boolean(g && g.items && Object.values(g.items).some((v) => v && v.marked));
}

export function markedIds(items) {
  return Object.keys(items).filter((id) => items[id].marked);
}
