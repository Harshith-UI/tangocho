// sync.js — keeps the device and the cloud in agreement.
//
// How it works
//   • Every change made on this device is applied locally first, saved to
//     localStorage, and queued in data.pending (review pile) or flagged with
//     data.settingsPending (settings). The app keeps working with no network.
//   • run() pushes whatever is queued, then pulls what changed on the server
//     since the last pull. For each card the change with the newest device
//     timestamp wins, so two devices always converge to the same pile.
//   • run() is triggered after a change (debounced), when the tab becomes
//     visible or focused, when the browser comes back online, on a slow
//     interval, and with exponential back-off after a failure.

import * as cloud from './cloud.js';
import { sanitizeSettings } from './store.js';

// Postgres timestamps can carry microseconds; JS Date only parses millis.
function parseIso(iso) {
  return Date.parse(String(iso).replace(/(\.\d{3})\d+/, '$1'));
}

export function createSync({ getUser, getData, persist, ensureSession, onStatus, onRemoteChange }) {
  let debounceTimer = null;
  let retryTimer = null;
  let retryDelay = 4000;
  let running = false;
  let queued = false;
  let status = 'synced';
  let lastError = '';

  function setStatus(next, error = '') {
    status = next;
    lastError = error;
    onStatus(next, error);
  }

  function pendingCount() {
    const d = getData();
    return Object.keys(d.pending).length + (d.settingsPending ? 1 : 0);
  }

  function schedule(delay = 500) {
    clearTimeout(debounceTimer);
    // Show the queued change right away (the pill reads "Saving" / "Offline · n").
    if (getUser() && pendingCount() > 0 && status !== 'offline' && status !== 'error') setStatus('saving');
    else if (getUser()) setStatus(status, lastError);
    debounceTimer = setTimeout(() => run('change'), delay);
  }

  async function run(reason = 'manual') {
    const user = getUser();
    if (!user) return;
    if (!cloud.getClient()) {
      setStatus('offline');
      return;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      return;
    }
    if (running) {
      queued = true;
      return;
    }
    running = true;
    clearTimeout(retryTimer);

    const data = getData();
    setStatus(pendingCount() ? 'saving' : 'syncing');

    try {
      // 0. a session restored while offline must be confirmed with the server first
      if (ensureSession && !(await ensureSession())) {
        setStatus('offline');
        retryTimer = setTimeout(() => run('retry'), retryDelay);
        retryDelay = Math.min(retryDelay * 2, 120_000);
        return;
      }

      // 1. settings → server (only lands if ours is newer)
      if (data.settingsPending) {
        await cloud.pushSettings(user.id, data.settings, data.settingsTs);
        data.settingsPending = false;
        persist();
      }

      // 2. review pile changes → server
      const ids = Object.keys(data.pending);
      if (ids.length) {
        const ops = ids.map((id) => ({ card_id: id, marked: data.pending[id].marked, ts: data.pending[id].ts }));
        await cloud.pushReviewOps(ops);
        for (const op of ops) {
          const still = data.pending[op.card_id];
          if (still && still.ts === op.ts) delete data.pending[op.card_id]; // unchanged since we sent it
        }
        persist();
      }

      // 3. server → review pile (everything that changed since the last pull,
      //    with a one-minute overlap in case of overlapping writes)
      const since = data.lastPull ? new Date(parseIso(data.lastPull) - 60_000).toISOString() : null;
      const rows = await cloud.pullReviewItems(since);
      let changed = false;
      let newest = data.lastPull;
      for (const row of rows) {
        const ts = Number(row.client_ts);
        if (!Number.isFinite(ts)) continue;
        const local = data.items[row.card_id];
        if (!local || ts > local.ts) {
          data.items[row.card_id] = { marked: Boolean(row.marked), ts };
          const pending = data.pending[row.card_id];
          if (pending && pending.ts <= ts) delete data.pending[row.card_id];
          changed = true;
        }
        if (!newest || parseIso(row.synced_at) > parseIso(newest)) newest = row.synced_at;
      }
      data.lastPull = newest;

      // 4. server → settings
      const profile = await cloud.ensureProfile(user);
      if (profile) {
        const serverTs = Number(profile.settings_ts) || 0;
        if (serverTs > data.settingsTs) {
          data.settings = sanitizeSettings(profile.settings);
          data.settingsTs = serverTs;
          data.settingsPending = false;
          changed = true;
        } else if (serverTs < data.settingsTs) {
          // our push above was skipped or lost; send again
          await cloud.pushSettings(user.id, data.settings, data.settingsTs);
        }
      }

      persist();
      retryDelay = 4000;
      setStatus('synced');
      if (changed) onRemoteChange();
    } catch (err) {
      console.warn(`[sync] ${reason} failed:`, err);
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      setStatus(offline ? 'offline' : 'error', cloud.friendlyError(err));
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => run('retry'), retryDelay);
      retryDelay = Math.min(retryDelay * 2, 120_000);
    } finally {
      running = false;
      if (queued) {
        queued = false;
        run('queued');
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => run('online'));
    window.addEventListener('offline', () => {
      if (getUser()) setStatus('offline');
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') run('visible');
    });
    window.addEventListener('focus', () => run('focus'));
    setInterval(() => {
      if (document.visibilityState === 'visible' && getUser()) run('interval');
    }, 120_000);
  }

  return {
    schedule,
    run,
    pendingCount,
    get status() {
      return status;
    },
    get lastError() {
      return lastError;
    },
    reset() {
      clearTimeout(debounceTimer);
      clearTimeout(retryTimer);
      retryDelay = 4000;
      queued = false;
      status = 'synced';
      lastError = '';
    },
  };
}
