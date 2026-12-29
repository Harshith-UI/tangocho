// app.js — state, navigation and event handling. Templates live in render.js,
// vocabulary logic in deck.js, device storage in store.js, Supabase calls in
// cloud.js and the sync loop in sync.js.

import * as deck from './deck.js';
import * as store from './store.js';
import * as cloud from './cloud.js';
import { createSync } from './sync.js';
import * as ui from './render.js';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const sheetRoot = document.createElement('div');
sheetRoot.id = 'sheet-root';
document.body.appendChild(sheetRoot);

const state = {
  view: 'boot', // boot | loading | fatal | auth | home | study | end
  fatal: '',
  cards: [],
  byId: new Map(),
  user: null, // { id, username } when logged in
  guest: false,
  offlineUser: false, // logged in, but the Supabase library did not load
  sessionStale: false, // logged in from the saved session; must be re-checked when online
  unconfigured: false, // config.js has no Supabase details
  data: store.emptyUserData(),
  pileCount: 0,
  session: null, // the current study run
  sync: { status: 'synced', pendingCount: 0, lastError: '' },
  theme: store.prefs.getTheme(),
  sheetOpen: false,
  authTab: 'login',
  authUsername: '',
  authError: '',
  authBusy: false,
  showPassword: false,
  pwOpen: false,
  pwError: '',
  pwBusy: false,
  pwOk: false,
  logoutConfirm: false,
  guestBanner: 0,
  showAllPile: false,
};

let enterDirection = null; // card slide-in direction after next/prev
let animating = false;
let drag = null;
let toastTimer = null;

// ---------------------------------------------------------------------------
// sync
// ---------------------------------------------------------------------------

const sync = createSync({
  getUser: () => (state.user && !state.offlineUser ? state.user : null),
  getData: () => state.data,
  persist,
  ensureSession: async () => {
    if (!state.sessionStale) return true;
    const session = await cloud.getSession();
    if (session && session.user) {
      state.sessionStale = false;
      return true;
    }
    return false;
  },
  onStatus: (status, error) => {
    state.sync.status = status;
    state.sync.lastError = error;
    state.sync.pendingCount = sync.pendingCount();
    renderStatus();
  },
  onRemoteChange: () => {
    state.pileCount = countPile();
    if (state.view === 'home' || state.view === 'end') render();
    else if (state.view === 'study') updateMarkUI();
  },
});

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function persist() {
  if (state.user) store.saveUserData(state.user.id, state.data);
  else store.saveGuestData(state.data);
  state.pileCount = countPile();
}

// Marked words that are in the app (a word that was removed may still be marked).
function countPile() {
  return store.markedIds(state.data.items).filter((id) => !state.byId.size || state.byId.has(id)).length;
}

function isMarked(id) {
  const item = state.data.items[id];
  return Boolean(item && item.marked);
}

function pileCards() {
  return state.cards.filter((c) => isMarked(c.id));
}

function setMarked(id, marked) {
  const now = Date.now();
  const current = state.data.items[id];
  const ts = current && current.ts >= now ? current.ts + 1 : now;
  state.data.items[id] = { marked, ts };
  if (state.user) state.data.pending[id] = { marked, ts };
  persist();
  if (state.user) sync.schedule();
}

function updateSettings(patch) {
  state.data.settings = store.sanitizeSettings({ ...state.data.settings, ...patch });
  state.data.settingsTs = Date.now();
  if (state.user) state.data.settingsPending = true;
  persist();
  if (state.user) sync.schedule();
  render();
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('show');
    setTimeout(() => {
      toastEl.hidden = true;
    }, 350);
  }, 2400);
}

function applyTheme() {
  const t = state.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
  store.prefs.setTheme(t);
  requestAnimationFrame(() => {
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && bg) meta.setAttribute('content', bg);
  });
}

// ---------------------------------------------------------------------------
// rendering
// ---------------------------------------------------------------------------

function homeDerived() {
  const settings = state.data.settings;
  return {
    counts: deck.lessonCounts(state.cards, settings.phrases),
    deckSize: deck.buildDeck(state.cards, settings).length,
    pile: pileCards(),
    totalCards: state.cards.length,
  };
}

function studyDerived() {
  const id = state.session.ids[state.session.index];
  return { card: state.byId.get(id), marked: isMarked(id) };
}

function render() {
  let html = '';
  switch (state.view) {
    case 'boot':
      return;
    case 'loading':
      html = ui.loadingView();
      break;
    case 'fatal':
      html = ui.fatalView(state.fatal);
      break;
    case 'auth':
      html = ui.authView(state);
      break;
    case 'home':
      html = ui.homeView(state, homeDerived());
      break;
    case 'study':
      html = ui.studyView(state, studyDerived());
      break;
    case 'end':
      html = ui.endView(state, { pileCount: state.pileCount });
      break;
    default:
      html = '';
  }
  app.innerHTML = html;
  if (state.view === 'study') afterStudyRender();
  if (state.sheetOpen) renderSheet(false);
}

function renderStatus() {
  const pill = app.querySelector('.pill[data-status]');
  if (pill) {
    const tmp = document.createElement('div');
    tmp.innerHTML = ui.syncPill(state);
    pill.replaceWith(tmp.firstElementChild);
  }
  if (state.view === 'home') {
    const hasNotice = Boolean(app.querySelector('.notice [data-action="retry-sync"]'));
    const shouldHave = state.sync.status === 'error' && Boolean(state.user) && !state.offlineUser;
    if (hasNotice !== shouldHave) render();
  }
  if (state.sheetOpen) renderSheet(false);
}

function renderSheet(animate = true) {
  sheetRoot.innerHTML = ui.sheetView(state);
  const parts = sheetRoot.querySelectorAll('.sheet-backdrop, .sheet');
  if (animate) {
    requestAnimationFrame(() => requestAnimationFrame(() => parts.forEach((el) => el.classList.add('open'))));
  } else {
    parts.forEach((el) => el.classList.add('open'));
  }
}

function openSheet() {
  if (state.sheetOpen) return;
  state.sheetOpen = true;
  state.logoutConfirm = false;
  state.pwOk = false;
  state.pwError = '';
  renderSheet(true);
}

function closeSheet(animate = true) {
  if (!state.sheetOpen) return;
  state.sheetOpen = false;
  state.pwOpen = false;
  state.logoutConfirm = false;
  const parts = sheetRoot.querySelectorAll('.sheet-backdrop, .sheet');
  if (!animate || !parts.length) {
    sheetRoot.innerHTML = '';
    return;
  }
  parts.forEach((el) => el.classList.remove('open'));
  setTimeout(() => {
    if (!state.sheetOpen) sheetRoot.innerHTML = '';
  }, 480);
}

// Size the Japanese word on the front so it fills the card without overflowing.
function fitWord() {
  const el = app.querySelector('[data-fit]');
  if (!el) return;
  const box = el.parentElement;
  const boxW = box.clientWidth;
  const reading = box.querySelector('[data-reading]');
  const boxH = box.clientHeight - (reading ? reading.offsetHeight + 28 : 0);
  if (!boxW || !boxH) return;
  const len = [...el.textContent].length;
  let size = len <= 7 ? Math.min(96, Math.floor(boxW / Math.max(len, 1) / 1.1)) : len <= 12 ? 56 : 48;
  size = Math.max(size, 22);
  el.style.fontSize = size + 'px';
  let guard = 0;
  while (guard++ < 40 && size > 18 && (el.scrollWidth > boxW + 1 || el.scrollHeight > boxH + 1)) {
    size -= 2;
    el.style.fontSize = size + 'px';
  }
}

function afterStudyRender() {
  fitWord();
  const tray = app.querySelector('[data-tray]');
  if (tray && enterDirection) {
    const from = enterDirection === 'right' ? 'translateX(72px) scale(0.96)' : 'translateX(-72px) scale(0.96)';
    tray.style.transition = 'none';
    tray.style.transform = from;
    tray.style.opacity = '0';
    tray.getBoundingClientRect(); // flush
    requestAnimationFrame(() => {
      tray.style.transition = '';
      tray.style.transform = '';
      tray.style.opacity = '';
    });
  }
  enterDirection = null;
}

function updateMarkUI() {
  if (state.view !== 'study' || !state.session) return;
  const { session } = state;
  const id = session.ids[session.index];
  const marked = isMarked(id);
  const pileMode = session.mode === 'pile';
  const btn = app.querySelector('.mark-btn');
  if (btn) {
    btn.setAttribute('aria-pressed', String(marked));
    const label = pileMode ? (marked ? 'Mark learned' : 'Keep in pile') : marked ? 'Marked' : 'Review';
    btn.innerHTML = `${pileMode && marked ? ui.icons.check : ui.icons.flag}<span data-mark-label>${label}</span>`;
  }
  app.querySelectorAll('.face-top').forEach((top) => {
    const slot = top.lastElementChild;
    if (!slot) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = marked ? `<span class="marked-badge">${ui.icons.flag}Review</span>` : '<span></span>';
    slot.replaceWith(tmp.firstElementChild);
  });
}

// ---------------------------------------------------------------------------
// navigation
// ---------------------------------------------------------------------------

function go(view, { replace = false } = {}) {
  state.view = view;
  const entry = { view };
  try {
    if (replace) history.replaceState(entry, '');
    else history.pushState(entry, '');
  } catch {
    /* ignore */
  }
  closeSheet(false);
  render();
  window.scrollTo(0, 0);
}

window.addEventListener('popstate', (event) => {
  const view = event.state && event.state.view;
  if (!view) return;
  if (state.sheetOpen) closeSheet(false);
  if ((view === 'study' || view === 'end') && !state.session) {
    state.view = 'home';
  } else if (view === 'home' && !state.user && !state.guest) {
    state.view = 'auth';
  } else if (view === 'auth' && (state.user || state.guest)) {
    state.view = state.guest && !state.user ? 'auth' : 'home';
  } else {
    state.view = view;
  }
  render();
});

// ---------------------------------------------------------------------------
// accounts
// ---------------------------------------------------------------------------

function enterUser(user, { replace = false } = {}) {
  state.user = { id: user.id, username: cloud.usernameOf(user) };
  state.guest = false;
  state.guestBanner = 0;
  state.data = store.loadUserData(user.id);
  state.pileCount = countPile();
  store.prefs.setMode(null);
  sync.reset();
  state.sync = { status: state.offlineUser ? 'offline' : 'synced', pendingCount: sync.pendingCount(), lastError: '' };
  state.authError = '';
  state.authBusy = false;
  state.showPassword = false;
  state.pwOpen = false;
  state.pwError = '';
  state.pwOk = false;
  state.logoutConfirm = false;
  state.showAllPile = false;
  state.session = null;
  go('home', { replace });
}

function enterGuest({ replace = false } = {}) {
  state.user = null;
  state.offlineUser = false;
  state.sessionStale = false;
  state.guest = true;
  state.guestBanner = 0;
  state.data = store.loadGuestData();
  state.pileCount = countPile();
  store.prefs.setMode('guest');
  sync.reset();
  state.sync = { status: 'synced', pendingCount: 0, lastError: '' };
  state.authError = '';
  state.authBusy = false;
  state.session = null;
  state.showAllPile = false;
  go('home', { replace });
}

function leaveUser() {
  state.user = null;
  state.offlineUser = false;
  state.sessionStale = false;
  state.guest = false;
  state.data = store.emptyUserData();
  state.pileCount = 0;
  state.session = null;
  sync.reset();
  state.sync = { status: 'synced', pendingCount: 0, lastError: '' };
  state.authTab = 'login';
  state.authUsername = '';
  state.authError = '';
  closeSheet(false);
  go('auth', { replace: true });
}

// Move a guest's marked words (and settings, if the account has none) into
// the logged-in account. Returns how many words were added.
function mergeGuest(guest) {
  const d = state.data;
  let added = 0;
  const now = Date.now();
  for (const [id, item] of Object.entries(guest.items)) {
    if (!item.marked || !state.byId.has(id)) continue;
    const current = d.items[id];
    if (current && current.marked) continue;
    const ts = current && current.ts >= now ? current.ts + 1 : now;
    d.items[id] = { marked: true, ts };
    d.pending[id] = { marked: true, ts };
    added++;
  }
  if (guest.settingsTs > 0 && d.settingsTs === 0) {
    d.settings = store.sanitizeSettings(guest.settings);
    d.settingsTs = now;
    d.settingsPending = true;
  }
  persist();
  return added;
}

async function handleAuthSubmit(form) {
  const username = (form.elements.username.value || '').trim();
  const password = form.elements.password.value || '';
  const signup = state.authTab === 'signup';
  state.authUsername = username;

  let error = cloud.validateUsername(username) || cloud.validatePassword(password);
  if (!error && signup && (form.elements.password2.value || '') !== password) error = 'The two passwords do not match.';
  if (error) {
    state.authError = error;
    render();
    return;
  }
  if (!cloud.getClient()) {
    state.authError = cloud.libraryLoaded()
      ? 'Accounts are not set up on this site yet (config.js is empty).'
      : 'The sign-in library could not load. Check your connection and reload the page.';
    render();
    return;
  }

  state.authBusy = true;
  state.authError = '';
  render();

  try {
    const user = signup ? await cloud.signUp(username, password) : await cloud.signIn(username, password);
    const guest = store.loadGuestData();
    const guestMarked = store.markedIds(guest.items).length;
    state.offlineUser = false;
    state.sessionStale = false;
    enterUser(user, { replace: true });
    if (signup) {
      const added = guestMarked || guest.settingsTs ? mergeGuest(guest) : 0;
      store.clearGuestData();
      toast(added ? `Account created — ${added} word${added === 1 ? '' : 's'} moved into your review pile` : 'Account created');
    } else {
      state.guestBanner = guestMarked;
      if (!guestMarked) store.clearGuestData();
      toast(`Welcome back, ${state.user.username}`);
    }
    render();
    sync.run('login');
  } catch (err) {
    state.authBusy = false;
    state.authError = cloud.friendlyError(err);
    render();
  }
}

async function handlePasswordSubmit(form) {
  const current = form.elements.current.value || '';
  const next = form.elements.next.value || '';
  const next2 = form.elements.next2.value || '';
  let error = '';
  if (!current) error = 'Enter your current password.';
  else error = cloud.validatePassword(next);
  if (!error && next !== next2) error = 'The two new passwords do not match.';
  if (!error && next === current) error = 'The new password must be different from the current one.';
  if (error) {
    state.pwError = error;
    state.pwOk = false;
    renderSheet(false);
    return;
  }
  if (!cloud.getClient() || state.offlineUser) {
    state.pwError = 'You need a connection to change your password.';
    renderSheet(false);
    return;
  }
  state.pwBusy = true;
  state.pwError = '';
  state.pwOk = false;
  renderSheet(false);
  try {
    await cloud.changePassword(state.user.username, current, next);
    state.pwBusy = false;
    state.pwOk = true;
    renderSheet(false);
    toast('Password changed');
  } catch (err) {
    state.pwBusy = false;
    state.pwError = cloud.friendlyError(err);
    renderSheet(false);
  }
}

async function doLogout() {
  state.logoutConfirm = false;
  if (state.offlineUser) {
    leaveUser();
    return;
  }
  try {
    await cloud.signOut();
  } catch (err) {
    toast(`Could not log out: ${cloud.friendlyError(err)}`);
    renderSheet(false);
    return;
  }
  leaveUser();
  toast('Logged out');
}

// ---------------------------------------------------------------------------
// studying
// ---------------------------------------------------------------------------

function startSession(mode, { shuffled } = {}) {
  const settings = state.data.settings;
  let list = mode === 'pile' ? pileCards() : deck.buildDeck(state.cards, settings);
  const doShuffle = typeof shuffled === 'boolean' ? shuffled : settings.shuffle;
  if (!list.length) {
    toast(mode === 'pile' ? 'Your review pile is empty' : 'Pick at least one lesson first');
    return;
  }
  if (doShuffle) list = deck.shuffle(list);
  state.session = {
    mode,
    ids: list.map((c) => c.id),
    index: 0,
    flipped: false,
    shuffled: doShuffle,
    lessonCount: settings.lessons.length,
    markedThisSession: new Set(),
    unmarkedThisSession: new Set(),
  };
  enterDirection = null;
  animating = false;
  go('study');
}

function toggleFlip() {
  const s = state.session;
  if (!s || animating) return;
  s.flipped = !s.flipped;
  const card = app.querySelector('[data-card]');
  if (card) card.classList.toggle('is-flipped', s.flipped);
  const flipBtn = app.querySelector('[data-action="flip"]');
  if (flipBtn) flipBtn.innerHTML = `${ui.icons.rotate} ${s.flipped ? 'Show front' : 'Flip'}`;
}

function leaveCard(direction) {
  const tray = app.querySelector('[data-tray]');
  if (!tray) return Promise.resolve();
  animating = true;
  tray.classList.remove('dragging');
  tray.style.transition = 'transform 0.3s var(--ease), opacity 0.22s var(--ease)';
  tray.style.transform = direction === 'left' ? 'translateX(-115%) rotate(-9deg)' : 'translateX(115%) rotate(9deg)';
  tray.style.opacity = '0';
  return new Promise((resolve) => {
    setTimeout(() => {
      animating = false;
      resolve();
    }, 230);
  });
}

async function nextCard() {
  const s = state.session;
  if (!s || animating) return;
  if (s.index >= s.ids.length - 1) {
    await leaveCard('left');
    go('end');
    return;
  }
  await leaveCard('left');
  s.index += 1;
  s.flipped = false;
  enterDirection = 'right';
  render();
}

async function prevCard() {
  const s = state.session;
  if (!s || animating) return false;
  if (s.index === 0) {
    const tray = app.querySelector('[data-tray]');
    if (tray) tray.style.transform = '';
    return false;
  }
  await leaveCard('right');
  s.index -= 1;
  s.flipped = false;
  enterDirection = 'left';
  render();
  return true;
}

function toggleMark() {
  const s = state.session;
  if (!s) return;
  const id = s.ids[s.index];
  const wasMarked = isMarked(id);
  setMarked(id, !wasMarked);
  if (wasMarked) {
    s.unmarkedThisSession.add(id);
    s.markedThisSession.delete(id);
  } else {
    s.markedThisSession.add(id);
    s.unmarkedThisSession.delete(id);
  }
  updateMarkUI();
}

function reshuffle() {
  const s = state.session;
  if (!s) return;
  s.ids = deck.shuffle(s.ids);
  s.index = 0;
  s.flipped = false;
  s.shuffled = true;
  enterDirection = 'right';
  render();
  toast('Shuffled');
}

// ---------------------------------------------------------------------------
// actions (data-action="…" on any element)
// ---------------------------------------------------------------------------

const actions = {
  'toggle-lesson': (btn) => {
    const lesson = Number(btn.dataset.lesson);
    const set = new Set(state.data.settings.lessons);
    if (set.has(lesson)) set.delete(lesson);
    else set.add(lesson);
    updateSettings({ lessons: [...set] });
  },
  'toggle-block': (btn) => {
    const from = Number(btn.dataset.from);
    const to = Number(btn.dataset.to);
    const block = deck.LESSONS.slice(from - 1, to);
    const set = new Set(state.data.settings.lessons);
    const all = block.every((l) => set.has(l));
    block.forEach((l) => (all ? set.delete(l) : set.add(l)));
    updateSettings({ lessons: [...set] });
  },
  'select-all': () => updateSettings({ lessons: deck.LESSONS.slice() }),
  'select-none': () => updateSettings({ lessons: [] }),
  'toggle-setting': (btn) => {
    const key = btn.dataset.key;
    updateSettings({ [key]: !state.data.settings[key] });
  },
  'set-front': (btn) => updateSettings({ front: btn.dataset.value }),
  'start-deck': () => startSession('deck'),
  'start-pile': () => startSession('pile'),
  unmark: (btn) => {
    setMarked(btn.dataset.id, false);
    render();
  },
  'show-all-pile': () => {
    state.showAllPile = true;
    render();
  },
  'open-sheet': () => openSheet(),
  'close-sheet': () => closeSheet(),
  'go-auth': (btn) => {
    state.authTab = btn.dataset.tab === 'signup' ? 'signup' : 'login';
    state.authError = '';
    go('auth');
  },
  'continue-guest': () => enterGuest(),
  'back-home': () => {
    if (state.view === 'auth') {
      go('home');
      return;
    }
    state.session = null;
    go('home');
  },
  'auth-tab': (btn) => {
    const input = app.querySelector('#username');
    if (input) state.authUsername = input.value;
    state.authTab = btn.dataset.tab;
    state.authError = '';
    render();
  },
  'toggle-password': (btn) => {
    state.showPassword = !state.showPassword;
    app.querySelectorAll('#password, #password2').forEach((input) => {
      input.type = state.showPassword ? 'text' : 'password';
    });
    btn.innerHTML = state.showPassword ? ui.icons.eyeOff : ui.icons.eye;
    btn.setAttribute('aria-label', state.showPassword ? 'Hide password' : 'Show password');
  },
  flip: () => toggleFlip(),
  next: () => nextCard(),
  prev: () => prevCard(),
  'toggle-mark': () => toggleMark(),
  reshuffle: () => reshuffle(),
  restart: () => startSession(state.session.mode, { shuffled: state.session.shuffled }),
  'restart-shuffled': () => startSession(state.session.mode, { shuffled: true }),
  'merge-guest': () => {
    const added = mergeGuest(store.loadGuestData());
    store.clearGuestData();
    state.guestBanner = 0;
    render();
    sync.schedule(0);
    toast(added ? `${added} word${added === 1 ? '' : 's'} added to your review pile` : 'Nothing new to add');
  },
  'discard-guest': () => {
    store.clearGuestData();
    state.guestBanner = 0;
    render();
  },
  'set-theme': (btn) => {
    state.theme = btn.dataset.value;
    applyTheme();
    renderSheet(false);
  },
  'toggle-password-form': () => {
    state.pwOpen = !state.pwOpen;
    state.pwError = '';
    state.pwOk = false;
    renderSheet(false);
    if (state.pwOpen) {
      const first = sheetRoot.querySelector('#pw-current');
      if (first && window.matchMedia('(hover: hover)').matches) first.focus();
    }
  },
  logout: () => {
    if (sync.pendingCount() > 0 && !state.offlineUser) {
      state.logoutConfirm = true;
      state.sync.pendingCount = sync.pendingCount();
      renderSheet(false);
      return;
    }
    doLogout();
  },
  'logout-confirmed': () => doLogout(),
  'logout-cancel': () => {
    state.logoutConfirm = false;
    renderSheet(false);
  },
  'retry-sync': () => {
    toast('Syncing…');
    sync.run('manual');
  },
};

function onClick(event) {
  const target = event.target.closest('[data-action]');
  if (!target || target.disabled) return;
  const handler = actions[target.dataset.action];
  if (!handler) return;
  event.preventDefault();
  handler(target, event);
}

app.addEventListener('click', onClick);
sheetRoot.addEventListener('click', onClick);

document.addEventListener('submit', (event) => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  if (form.dataset.form === 'auth') handleAuthSubmit(form);
  else if (form.dataset.form === 'password') handlePasswordSubmit(form);
});

// keyboard (laptops)
document.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const t = event.target instanceof Element ? event.target : null;
  if (t && (t.matches('input, textarea, select') || t.isContentEditable)) return;
  if (state.sheetOpen) {
    if (event.key === 'Escape') closeSheet();
    return;
  }
  if (state.view !== 'study') return;
  const onButton = t && t.closest && t.closest('button');
  switch (event.key) {
    case 'ArrowRight':
      event.preventDefault();
      nextCard();
      break;
    case 'ArrowLeft':
      event.preventDefault();
      prevCard();
      break;
    case ' ':
    case 'Enter':
      if (onButton) return; // let the focused button handle it
      event.preventDefault();
      toggleFlip();
      break;
    case 'r':
    case 'R':
    case 'm':
    case 'M':
      toggleMark();
      break;
    case 'Escape':
      state.session = null;
      go('home');
      break;
    default:
      break;
  }
});

// swipe (phones) and tap-to-flip
app.addEventListener('pointerdown', (event) => {
  if (state.view !== 'study' || animating) return;
  const tray = event.target.closest('[data-tray]');
  if (!tray) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  drag = { x0: event.clientX, y0: event.clientY, t0: performance.now(), dx: 0, moved: false, cancelled: false, tray, pointerId: event.pointerId };
  tray.classList.add('dragging');
  try {
    tray.setPointerCapture(event.pointerId);
  } catch {
    /* ignore */
  }
});

app.addEventListener('pointermove', (event) => {
  if (!drag || event.pointerId !== drag.pointerId || drag.cancelled) return;
  const dx = event.clientX - drag.x0;
  const dy = event.clientY - drag.y0;
  if (!drag.moved) {
    if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) drag.moved = true;
    else if (Math.abs(dy) > 12) {
      // vertical gesture: leave it to scrolling
      drag.cancelled = true;
      drag.tray.classList.remove('dragging');
      drag.tray.style.transform = '';
      return;
    } else return;
  }
  drag.dx = dx;
  drag.tray.style.transform = `translateX(${dx}px) rotate(${dx / 26}deg)`;
});

function endDrag(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  const d = drag;
  drag = null;
  d.tray.classList.remove('dragging');
  if (d.cancelled) {
    d.tray.style.transform = '';
    return;
  }
  const dt = Math.max(1, performance.now() - d.t0);
  if (!d.moved) {
    if (dt < 600) toggleFlip();
    return;
  }
  const speed = Math.abs(d.dx) / dt; // px per ms
  if (Math.abs(d.dx) > 90 || (Math.abs(d.dx) > 32 && speed > 0.45)) {
    if (d.dx < 0) nextCard();
    else prevCard();
  } else {
    d.tray.style.transform = '';
  }
}

app.addEventListener('pointerup', endDrag);
app.addEventListener('pointercancel', (event) => {
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag.tray.classList.remove('dragging');
  drag.tray.style.transform = '';
  drag = null;
});

// keep the front word fitted when fonts arrive or the window changes
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(fitWord, 120);
});
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitWord).catch(() => {});

if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());
}

// ---------------------------------------------------------------------------
// start
// ---------------------------------------------------------------------------

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

async function boot() {
  applyTheme();
  registerServiceWorker();

  const loadingTimer = setTimeout(() => {
    state.view = 'loading';
    render();
  }, 150);

  try {
    state.cards = await deck.loadCards();
    state.byId = deck.indexCards(state.cards);
    state.pileCount = state.data ? countPile() : 0;
  } catch (err) {
    clearTimeout(loadingTimer);
    state.view = 'fatal';
    state.fatal = err.message;
    render();
    return;
  }
  clearTimeout(loadingTimer);

  if (!cloud.isConfigured()) {
    state.unconfigured = true;
    enterGuest({ replace: true });
    return;
  }

  if (!cloud.libraryLoaded()) {
    const stored = cloud.readStoredUser();
    if (stored) {
      state.offlineUser = true;
      enterUser(stored, { replace: true });
      toast('Working offline');
      return;
    }
    if (store.prefs.getMode() === 'guest') {
      enterGuest({ replace: true });
      return;
    }
    state.view = 'auth';
    state.authError = 'The sign-in library could not load. Check your connection and reload the page.';
    history.replaceState({ view: 'auth' }, '');
    render();
    return;
  }

  cloud.onAuthChange((event, session) => {
    // Supabase runs this inside a lock; do the real work on the next tick.
    setTimeout(() => {
      if (event === 'SIGNED_OUT') {
        if (state.user && !state.offlineUser) {
          leaveUser();
          toast('Logged out');
        }
      } else if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session && session.user) {
        state.sessionStale = false;
        if (!state.user || state.user.id !== session.user.id) {
          enterUser(session.user, { replace: true });
          sync.run('auth-change');
        }
      }
    }, 0);
  });

  const session = await cloud.getSession();
  if (session && session.user) {
    enterUser(session.user, { replace: true });
    sync.run('startup');
    return;
  }

  // Offline with an expired token: keep the person logged in from the saved
  // session and re-check as soon as we are back online.
  const stored = cloud.readStoredUser();
  if (stored) {
    state.sessionStale = true;
    enterUser(stored, { replace: true });
    state.sync.status = 'offline';
    renderStatus();
    sync.run('startup');
    return;
  }

  if (store.prefs.getMode() === 'guest') {
    enterGuest({ replace: true });
    return;
  }
  state.view = 'auth';
  history.replaceState({ view: 'auth' }, '');
  render();
}

boot();
