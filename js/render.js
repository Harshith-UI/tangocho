// render.js — HTML templates. Every function returns a string; app.js puts
// it on the page and handles the clicks through data-action attributes.

import {
  LESSONS,
  SECTION_LABELS,
  STAR_NOTE,
  cardLessons,
  formatLessons,
  frontText,
  hasKanji,
  verbGroupLabel,
} from './deck.js';

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Thin, round-capped line icons (24 viewBox, 1.5 stroke — set in CSS).
const svg = (body, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const icons = {
  flag: svg('<path d="M6 21V4a1 1 0 0 1 1-1h10.2a.8.8 0 0 1 .6 1.3L15 9l2.8 4.7a.8.8 0 0 1-.6 1.3H6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  arrowLeft: svg('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>'),
  arrowRight: svg('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'),
  chevronDown: svg('<path d="M6 9l6 6 6-6"/>'),
  shuffle: svg('<path d="M3 7h3.5a4 4 0 0 1 3.3 1.7L14.2 15.3A4 4 0 0 0 17.5 17H21"/><path d="M3 17h3.5a4 4 0 0 0 3.3-1.7l.7-1"/><path d="M13.5 8.7l.7-1A4 4 0 0 1 17.5 6H21"/><path d="M18.5 3.5L21 6l-2.5 2.5"/><path d="M18.5 14.5L21 17l-2.5 2.5"/>'),
  rotate: svg('<path d="M4 12a8 8 0 0 1 14-5.3L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15.5"/><path d="M4 20v-4.5h4.5"/>'),
  cloud: svg('<path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.1 4.75 4.75 0 0 0 7 18.5z"/>'),
  cloudOff: svg('<path d="M3 3l18 18"/><path d="M9.5 18.5H17.5a4 4 0 0 0 3.2-6.4"/><path d="M6.4 9.1A4.75 4.75 0 0 0 7 18.5"/><path d="M8.6 5.6A6 6 0 0 1 18.1 10.5"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'),
  moon: svg('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>'),
  monitor: svg('<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 17v3.5"/>'),
  user: svg('<circle cx="12" cy="8.5" r="3.75"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  minus: svg('<path d="M6 12h12"/>'),
  eye: svg('<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M3 3l18 18"/><path d="M10.6 5.8A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.5 16.5 0 0 1-3.2 4"/><path d="M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9.6 9.6 0 0 0 4.4-1.1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  alert: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  logout: svg('<path d="M10 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H10"/><path d="M15 8l4 4-4 4M19 12H9"/>'),
  book: svg('<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10a2 2 0 0 1 2 2v14a1.5 1.5 0 0 0-1.5-1.5H4z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H14a2 2 0 0 0-2 2v14a1.5 1.5 0 0 1 1.5-1.5H20z"/>'),
  sparkle: svg('<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/>'),
  tap: svg('<path d="M9 11.5V5.5a1.75 1.75 0 0 1 3.5 0v6"/><path d="M12.5 10.5a1.75 1.75 0 0 1 3.5 0v1.25a1.75 1.75 0 0 1 3.5 0V16a5 5 0 0 1-5 5h-1.6a5 5 0 0 1-4.2-2.3l-2.9-4.5a1.6 1.6 0 0 1 2.6-1.9L9 13.5"/>'),
};

// ---------------------------------------------------------------------------
// shared pieces
// ---------------------------------------------------------------------------

export function syncPill(state) {
  if (!state.user) {
    return `<button class="pill" data-action="open-sheet" data-status="guest" title="Guest mode: saved on this device only"><span class="dot"></span>This device</button>`;
  }
  const s = state.sync.status;
  const pending = state.sync.pendingCount;
  const label =
    s === 'saving' || s === 'syncing'
      ? 'Syncing'
      : s === 'offline'
        ? pending
          ? `Offline · ${pending}`
          : 'Offline'
        : s === 'error'
          ? 'Sync error'
          : state.offlineUser
            ? 'Offline'
            : 'Synced';
  const title =
    s === 'error'
      ? `Sync failed: ${state.sync.lastError || 'unknown error'}. Tap for details.`
      : s === 'offline'
        ? 'No connection. Changes are kept on this device and sent when you are back online.'
        : 'Your review pile and settings are synced to your account.';
  return `<button class="pill" data-action="open-sheet" data-status="${esc(state.offlineUser ? 'offline' : s)}" title="${esc(title)}"><span class="dot"></span>${esc(label)}</button>`;
}

export function topbar(state) {
  const initial = state.user ? state.user.username.slice(0, 1) : '';
  const avatar = state.user
    ? `<button class="avatar-btn" data-action="open-sheet" aria-label="Account">${esc(initial)}</button>`
    : `<button class="avatar-btn guest" data-action="open-sheet" aria-label="Account">${icons.user}</button>`;
  return `
    <header class="topbar">
      <div class="wordmark">
        <span class="mark" aria-hidden="true">単</span>
        <span class="wordmark-text">Tangochō</span>
      </div>
      <div class="topbar-right">
        ${syncPill(state)}
        ${avatar}
      </div>
    </header>`;
}

export function lessonTags(lessons) {
  return lessons.map((l) => `<span class="tag">L${l}</span>`).join('');
}

// ---------------------------------------------------------------------------
// views
// ---------------------------------------------------------------------------

export function loadingView() {
  const tiles = LESSONS.map(() => `<div class="skeleton" style="height:58px"></div>`).join('');
  return `
    <div class="app">
      <header class="topbar">
        <div class="wordmark"><span class="mark" aria-hidden="true">単</span><span class="wordmark-text">Tangochō</span></div>
      </header>
      <section class="section">
        <div class="skeleton" style="height:14px;width:90px;margin-bottom:14px"></div>
        <div class="lessons">${tiles}</div>
      </section>
      <section class="section"><div class="skeleton" style="height:64px;border-radius:999px"></div></section>
    </div>`;
}

export function fatalView(message) {
  return `
    <div class="app">
      <header class="topbar">
        <div class="wordmark"><span class="mark" aria-hidden="true">単</span><span class="wordmark-text">Tangochō</span></div>
      </header>
      <div class="fatal"><strong>Something is missing.</strong><br>${esc(message)}</div>
      <p class="muted" style="font-size:14px">Make sure the <code>data</code> folder was uploaded next to <code>index.html</code>, then reload.</p>
    </div>`;
}

export function authView(state) {
  const signup = state.authTab === 'signup';
  const busy = state.authBusy;
  const canGoBack = state.guest;
  return `
    <div class="app">
      <main class="auth">
        <div class="auth-deco" aria-hidden="true">単語帳</div>
        <div class="auth-intro">
          <div class="eyebrow">Minna no Nihongo I & II · Lessons 1–50</div>
          <h1 class="h1">Tangochō</h1>
          <p>1,808 words as flashcards. Your review pile follows you from phone to laptop.</p>
        </div>
        <form class="auth-form" data-form="auth" novalidate>
          <div class="tabs" role="tablist">
            <button type="button" class="tab" role="tab" aria-selected="${!signup}" data-action="auth-tab" data-tab="login">Log in</button>
            <button type="button" class="tab" role="tab" aria-selected="${signup}" data-action="auth-tab" data-tab="signup">Create account</button>
          </div>
          ${state.authError ? `<div class="form-error" role="alert">${icons.alert}<span>${esc(state.authError)}</span></div>` : ''}
          <div class="field">
            <label for="username">Username</label>
            <input id="username" name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" inputmode="text" maxlength="20" placeholder="e.g. yuki_42" value="${esc(state.authUsername || '')}" ${busy ? 'disabled' : ''}>
            ${signup ? `<span class="help">3–20 letters, numbers or underscores. No e-mail needed.</span>` : ''}
          </div>
          <div class="field">
            <label for="password">Password</label>
            <div class="input-wrap">
              <input id="password" name="password" type="${state.showPassword ? 'text' : 'password'}" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'At least 8 characters' : 'Your password'}" ${busy ? 'disabled' : ''}>
              <button type="button" class="icon-btn" data-action="toggle-password" aria-label="${state.showPassword ? 'Hide password' : 'Show password'}">${state.showPassword ? icons.eyeOff : icons.eye}</button>
            </div>
            ${signup ? `<span class="help">There is no e-mail, so there is no "forgot password" link — pick something you will remember.</span>` : ''}
          </div>
          ${
            signup
              ? `<div class="field">
            <label for="password2">Repeat password</label>
            <input id="password2" name="password2" type="${state.showPassword ? 'text' : 'password'}" autocomplete="new-password" placeholder="Same again" ${busy ? 'disabled' : ''}>
          </div>`
              : ''
          }
          <button type="submit" class="btn btn-primary btn-block" ${busy ? 'disabled' : ''}>${busy ? 'One moment…' : signup ? 'Create account' : 'Log in'}</button>
          <div class="auth-foot">
            ${
              canGoBack
                ? `<button type="button" class="link-btn" data-action="back-home">${icons.arrowLeft} Back to my cards</button>`
                : `<button type="button" class="link-btn" data-action="continue-guest">Continue without an account ${icons.arrowRight}</button>
                   <span class="help">Guest progress is saved on this device only. It moves into your account when you sign up.</span>`
            }
          </div>
        </form>
      </main>
    </div>`;
}

export function homeView(state, d) {
  const s = state.data.settings;
  const selected = new Set(s.lessons);
  const lessons = LESSONS.map((l, i) => {
    const count = d.counts.get(l) || 0;
    return `<button class="lesson ${count === 0 ? 'is-empty' : ''}" style="--i:${i}" data-action="toggle-lesson" data-lesson="${l}" aria-pressed="${selected.has(l)}" aria-label="Lesson ${l}, ${count} words">
      <span class="lesson-n">${l}</span><span class="lesson-c">${count}</span>
    </button>`;
  }).join('');

  const blocks = [
    [1, 5],
    [6, 10],
    [11, 15],
    [16, 20],
    [21, 25],
    [26, 30],
    [31, 35],
    [36, 40],
    [41, 45],
    [46, 50],
  ]
    .map(([a, b]) => {
      const all = LESSONS.slice(a - 1, b).every((l) => selected.has(l));
      return `<button class="chip-btn" data-action="toggle-block" data-from="${a}" data-to="${b}" aria-pressed="${all}">${a}–${b}</button>`;
    })
    .join('');

  const allSelected = selected.size === LESSONS.length;
  const deckCount = d.deckSize;
  const lessonCount = selected.size;
  const ctaSub = lessonCount
    ? `${lessonCount} lesson${lessonCount === 1 ? '' : 's'} · ${s.shuffle ? 'shuffled' : 'book order'}`
    : 'Pick at least one lesson';

  const pileCount = d.pile.length;
  const showAll = state.showAllPile || pileCount <= 10;
  const pileRows = (showAll ? d.pile : d.pile.slice(0, 10))
    .map((c, i) => {
      const kanji = hasKanji(c);
      return `<div class="pile-item" style="--i:${Math.min(i, 12)}">
        <div class="pile-word">
          <span class="pile-jp">${esc(kanji ? c.kanji : c.kana)}</span>
          ${kanji ? `<span class="pile-kana">${esc(c.kana)}</span>` : ''}
        </div>
        <span class="tag">${esc(formatLessons(cardLessons(c, true)))}</span>
        <button class="icon-btn" data-action="unmark" data-id="${esc(c.id)}" aria-label="Remove ${esc(c.kana)} from the review pile" title="Remove">${icons.x}</button>
      </div>`;
    })
    .join('');

  const pileSection = `
    <section class="section">
      <div class="section-head">
        <h2 class="h2">Review pile <span class="count-badge ${pileCount ? '' : 'zero'}">${pileCount}</span></h2>
        ${pileCount ? `<button class="btn btn-accent btn-sm" data-action="start-pile">${icons.flag} Study review pile</button>` : ''}
      </div>
      ${
        pileCount
          ? `<div class="pile-list">${pileRows}</div>
             ${!showAll ? `<button class="link-btn" data-action="show-all-pile" style="margin-top:6px">Show all ${pileCount} ${icons.chevronDown}</button>` : ''}`
          : `<div class="empty">${icons.flag}<div>Nothing here yet. While studying, tap <strong>Review</strong> on any card you get wrong or have not learned. It will wait for you here, on every device.</div></div>`
      }
    </section>`;

  const notices = [];
  if (state.guestBanner) {
    notices.push(`<div class="notice accent">${icons.sparkle}<div>You marked <strong>${state.guestBanner}</strong> word${state.guestBanner === 1 ? '' : 's'} while using this device as a guest. Add them to your account?
      <div class="notice-actions"><button class="btn btn-primary btn-sm" data-action="merge-guest">Add to my pile</button><button class="btn btn-outline btn-sm" data-action="discard-guest">Discard</button></div></div></div>`);
  }
  if (state.offlineUser) {
    notices.push(`<div class="notice">${icons.cloudOff}<div><strong>Working offline.</strong> The sync library could not load. Your changes are saved here and will sync after you reload with a connection.</div></div>`);
  } else if (!state.user && state.guest && !state.unconfigured) {
    notices.push(`<div class="notice">${icons.cloud}<div><strong>Guest mode.</strong> Progress stays on this device. <button class="link-btn" data-action="go-auth" style="padding:0 0 0 2px">Log in or sign up ${icons.arrowRight}</button></div></div>`);
  }
  if (state.sync.status === 'error' && state.user && !state.offlineUser) {
    notices.push(`<div class="notice">${icons.alert}<div><strong>Could not sync.</strong> ${esc(state.sync.lastError || '')} <button class="link-btn" data-action="retry-sync" style="padding:0 0 0 2px">Retry ${icons.rotate}</button></div></div>`);
  }

  return `
    <div class="app wide">
      ${topbar(state)}
      ${notices.join('')}
      <div class="home-grid">
        <div class="col">
          <section class="section">
            <div class="section-head">
              <h2 class="h2">Lessons</h2>
              <span class="eyebrow">${d.totalCards} words</span>
            </div>
            <div class="lessons">${lessons}</div>
            <div class="shortcuts">
              <button class="chip-btn" data-action="select-all" aria-pressed="${allSelected}">All ${LESSONS.length}</button>
              <button class="chip-btn" data-action="select-none">Clear</button>
              ${blocks}
            </div>
          </section>

          <section class="section">
            <div class="section-head"><h2 class="h2">Options</h2></div>
            <div class="rows">
              <div class="row">
                <div class="row-label"><span class="row-title">Shuffle</span><span class="row-sub">${s.shuffle ? 'Selected lessons are mixed together' : 'Cards follow the book order'}</span></div>
                <button class="switch" role="switch" aria-checked="${s.shuffle}" data-action="toggle-setting" data-key="shuffle" aria-label="Shuffle"></button>
              </div>
              <div class="row">
                <div class="row-label"><span class="row-title">Classroom &amp; conversation phrases</span><span class="row-sub">${s.phrases ? 'Included in the deck' : 'Hidden from the deck'}</span></div>
                <button class="switch" role="switch" aria-checked="${s.phrases}" data-action="toggle-setting" data-key="phrases" aria-label="Include classroom and conversation phrases"></button>
              </div>
              <div class="row">
                <div class="row-label"><span class="row-title">Front of card</span><span class="row-sub">${s.front === 'kanji' ? 'Kanji with its reading' : 'Kana only'}</span></div>
                <div class="seg" role="group" aria-label="Front of card">
                  <button data-action="set-front" data-value="kanji" aria-pressed="${s.front === 'kanji'}">Kanji</button>
                  <button data-action="set-front" data-value="kana" aria-pressed="${s.front === 'kana'}">Kana</button>
                </div>
              </div>
            </div>
          </section>

          <section class="section">
            <button class="cta" data-action="start-deck" ${deckCount ? '' : 'disabled'}>
              <span class="cta-text">
                <span class="cta-title">${deckCount ? `Study ${deckCount} card${deckCount === 1 ? '' : 's'}` : 'Nothing to study'}</span>
                <span class="cta-sub">${esc(ctaSub)}</span>
              </span>
              <span class="cta-icon">${icons.arrowRight}</span>
            </button>
          </section>
        </div>
        <div class="col">
          ${pileSection}
        </div>
      </div>
    </div>`;
}

export function cardFront(card, settings, marked) {
  const lessons = cardLessons(card, true);
  const text = frontText(card, settings.front);
  const len = [...text].length;
  const reading = text !== card.kana ? card.kana : '';
  return `
    <div class="face face-front">
      <div class="face-top">
        <div class="face-tags">${lessonTags(lessons)}</div>
        ${marked ? `<span class="marked-badge">${icons.flag}Review</span>` : '<span></span>'}
      </div>
      <div class="front-word"><div class="word ${len > 7 ? 'wrap' : ''}" data-fit>${esc(text)}</div>${reading ? `<div class="front-reading" data-reading>${esc(reading)}</div>` : ''}</div>
      <div class="front-hint">${icons.tap} Tap to flip</div>
    </div>`;
}

export function cardBack(card, marked) {
  const kanji = hasKanji(card);
  const vg = verbGroupLabel(card.verb_group);
  const meanings = card.meanings
    .map((m) => {
      const subs = [];
      if (SECTION_LABELS[m.section]) subs.push(`<span>${esc(SECTION_LABELS[m.section])}</span>`);
      if (m.starred) subs.push(`<span class="m-star"><b>＊</b>${esc(STAR_NOTE)}</span>`);
      return `<div class="meaning">
        <div class="m-tags">${lessonTags(m.lessons)}</div>
        <div>
          <div class="m-en">${esc(m.english)}</div>
          ${subs.length ? `<div class="m-sub">${subs.join('')}</div>` : ''}
        </div>
      </div>`;
    })
    .join('');
  return `
    <div class="face face-back">
      <div class="face-top">
        <div class="face-tags">${lessonTags(cardLessons(card, true))}</div>
        ${marked ? `<span class="marked-badge">${icons.flag}Review</span>` : '<span></span>'}
      </div>
      <div class="back-head">
        <div class="back-kana">${esc(card.kana)}</div>
        ${kanji ? `<div class="back-kanji">${esc(card.kanji)}</div>` : ''}
        <div class="back-meta">
          <span class="romaji">${esc(card.romaji)}</span>
          ${vg ? `<span class="tag">${esc(vg)}</span>` : ''}
        </div>
      </div>
      <div class="meanings">${meanings}</div>
    </div>`;
}

export function studyView(state, d) {
  const { session } = state;
  const card = d.card;
  const marked = d.marked;
  const total = session.ids.length;
  const n = session.index + 1;
  const pileMode = session.mode === 'pile';
  const markLabel = pileMode ? (marked ? 'Mark learned' : 'Keep in pile') : marked ? 'Marked' : 'Review';
  return `
    <div class="app">
      <div class="study">
        <div class="study-top">
          <button class="icon-btn" data-action="back-home" aria-label="Back to lessons">${icons.arrowLeft}</button>
          <div class="study-progress">
            <span>${n} / ${total}</span>
            <span class="study-mode">${pileMode ? 'Review pile' : `${session.lessonCount} lesson${session.lessonCount === 1 ? '' : 's'}`}</span>
          </div>
          <button class="mark-btn" data-action="toggle-mark" aria-pressed="${marked}" title="${pileMode ? 'Remove this word from the review pile' : 'Mark this word for review'}">${pileMode && marked ? icons.check : icons.flag}<span data-mark-label>${markLabel}</span></button>
        </div>
        <div class="progress" aria-hidden="true"><div class="progress-fill" style="--p:${total ? (n / total).toFixed(4) : 0}"></div></div>
        <div class="stage" data-stage>
          <div class="tray" data-tray>
            <div class="card ${session.flipped ? 'is-flipped' : ''}" data-card role="button" tabindex="0" aria-label="Flashcard. Tap to flip.">
              ${cardFront(card, state.data.settings, marked)}
              ${cardBack(card, marked)}
            </div>
          </div>
        </div>
        <div class="study-bottom">
          <button class="nav-btn" data-action="prev" aria-label="Previous card" ${session.index === 0 ? 'disabled' : ''}>${icons.arrowLeft}</button>
          <button class="flip-btn" data-action="flip">${icons.rotate} ${session.flipped ? 'Show front' : 'Flip'}</button>
          <button class="nav-btn" data-action="next" aria-label="${n === total ? 'Finish' : 'Next card'}">${n === total ? icons.check : icons.arrowRight}</button>
        </div>
        <div class="study-foot">
          <button class="link-btn" data-action="reshuffle">${icons.shuffle} Shuffle again</button>
        </div>
        <div class="kbd-hint"><span><kbd>←</kbd><kbd>→</kbd>cards</span><span><kbd>space</kbd>flip</span><span><kbd>R</kbd>review</span><span><kbd>esc</kbd>back</span></div>
      </div>
    </div>`;
}

export function endView(state, d) {
  const { session } = state;
  const pileMode = session.mode === 'pile';
  const total = session.ids.length;
  const markedNow = session.markedThisSession.size;
  const learnedNow = session.unmarkedThisSession.size;
  const pileCount = d.pileCount;
  return `
    <div class="app">
      ${topbar(state)}
      <main class="end">
        <div class="eyebrow">${pileMode ? 'Review pile finished' : 'Deck finished'}</div>
        <div class="stat">${total}</div>
        <div class="muted">card${total === 1 ? '' : 's'} studied${pileMode ? ' from your review pile' : ` from ${session.lessonCount} lesson${session.lessonCount === 1 ? '' : 's'}`}</div>
        <div class="rows end-rows">
          ${
            pileMode
              ? `<div class="row"><span class="row-title">Marked as learned</span><span class="mono">${learnedNow}</span></div>`
              : `<div class="row"><span class="row-title">Marked for review this round</span><span class="mono">${markedNow}</span></div>`
          }
          <div class="row"><span class="row-title">Words in your review pile now</span><span class="mono">${pileCount}</span></div>
        </div>
        <div class="end-actions">
          ${pileCount ? `<button class="btn btn-accent" data-action="start-pile">${icons.flag} Study the review pile (${pileCount})</button>` : ''}
          <button class="btn btn-primary" data-action="restart">${icons.rotate} ${session.shuffled ? 'Shuffle & go again' : 'Go again'}</button>
          ${session.shuffled ? '' : `<button class="btn btn-outline" data-action="restart-shuffled">${icons.shuffle} Shuffle & go again</button>`}
          <button class="btn btn-ghost" data-action="back-home">${icons.arrowLeft} Back to lessons</button>
        </div>
      </main>
    </div>`;
}

export function sheetView(state) {
  const theme = state.theme;
  const themeSeg = `
    <div class="row">
      <div class="row-label"><span class="row-title">Appearance</span><span class="row-sub">This device</span></div>
      <div class="seg" role="group" aria-label="Appearance">
        <button data-action="set-theme" data-value="auto" aria-pressed="${theme === 'auto'}" title="Follow the system">${icons.monitor}</button>
        <button data-action="set-theme" data-value="light" aria-pressed="${theme === 'light'}" title="Light">${icons.sun}</button>
        <button data-action="set-theme" data-value="dark" aria-pressed="${theme === 'dark'}" title="Dark">${icons.moon}</button>
      </div>
    </div>`;

  if (!state.user) {
    return `
      <div class="sheet-backdrop" data-action="close-sheet"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Account">
        <div class="sheet-handle"></div>
        <div class="sheet-user">
          <span class="avatar-btn guest" aria-hidden="true">${icons.user}</span>
          <div><div class="name">${state.unconfigured ? 'Tangochō' : 'Guest'}</div><div class="sub">${state.unconfigured ? 'Progress is saved in this browser' : 'Saved on this device only'}</div></div>
        </div>
        <div class="rows" style="margin-top:14px">${themeSeg}</div>
        ${
          state.unconfigured
            ? ''
            : `<div class="sheet-actions">
          <button class="btn btn-primary" data-action="go-auth" data-tab="signup">Create an account</button>
          <button class="btn btn-outline" data-action="go-auth" data-tab="login">Log in</button>
          <span class="help muted" style="font-size:13px">Your ${state.pileCount} marked word${state.pileCount === 1 ? '' : 's'} will move into the account you create.</span>
        </div>`
        }
      </div>`;
  }

  const s = state.sync.status;
  const syncLine =
    state.offlineUser
      ? 'Working offline — reload when you have a connection to sync.'
      : s === 'error'
        ? `Could not sync: ${state.sync.lastError || 'unknown error'}`
        : s === 'offline'
          ? state.sync.pendingCount
            ? `Offline · ${state.sync.pendingCount} change${state.sync.pendingCount === 1 ? '' : 's'} waiting to sync`
            : 'Offline · everything is saved on this device'
          : s === 'saving' || s === 'syncing'
            ? 'Syncing…'
            : 'Synced to your account';

  const pw = state.pwOpen
    ? `<form class="disclosure-body" data-form="password" novalidate>
        ${state.pwError ? `<div class="form-error" role="alert">${icons.alert}<span>${esc(state.pwError)}</span></div>` : ''}
        ${state.pwOk ? `<div class="form-ok">Password changed.</div>` : ''}
        <div class="field"><label for="pw-current">Current password</label><input id="pw-current" name="current" type="password" autocomplete="current-password" ${state.pwBusy ? 'disabled' : ''}></div>
        <div class="field"><label for="pw-new">New password</label><input id="pw-new" name="next" type="password" autocomplete="new-password" placeholder="At least 8 characters" ${state.pwBusy ? 'disabled' : ''}></div>
        <div class="field"><label for="pw-new2">Repeat new password</label><input id="pw-new2" name="next2" type="password" autocomplete="new-password" ${state.pwBusy ? 'disabled' : ''}></div>
        <button type="submit" class="btn btn-primary btn-block" ${state.pwBusy ? 'disabled' : ''}>${state.pwBusy ? 'Changing…' : 'Change password'}</button>
      </form>`
    : '';

  const logoutConfirm = state.logoutConfirm
    ? `<div class="notice">${icons.alert}<div><strong>${state.sync.pendingCount} change${state.sync.pendingCount === 1 ? '' : 's'} not synced yet.</strong> If you log out now they stay on this device and sync the next time you log in here.
        <div class="notice-actions"><button class="btn btn-primary btn-sm" data-action="logout-confirmed">Log out anyway</button><button class="btn btn-outline btn-sm" data-action="logout-cancel">Stay</button></div></div></div>`
    : '';

  return `
    <div class="sheet-backdrop" data-action="close-sheet"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Account">
      <div class="sheet-handle"></div>
      <div class="sheet-user">
        <span class="avatar-btn" aria-hidden="true">${esc(state.user.username.slice(0, 1))}</span>
        <div><div class="name">${esc(state.user.username)}</div><div class="sub">${esc(syncLine)}</div></div>
      </div>
      ${s === 'error' && !state.offlineUser ? `<button class="btn btn-outline btn-sm" data-action="retry-sync" style="margin-top:8px">${icons.rotate} Retry sync</button>` : ''}
      <div class="rows" style="margin-top:14px">
        ${themeSeg}
      </div>
      <button class="disclosure" data-action="toggle-password-form" aria-expanded="${Boolean(state.pwOpen)}">
        <span style="display:flex;align-items:center;gap:10px">${icons.lock} Change password</span>${icons.chevronDown}
      </button>
      ${pw}
      <div style="border-top:1px solid var(--line)"></div>
      ${logoutConfirm}
      <div class="sheet-actions">
        <button class="btn btn-outline" data-action="logout">${icons.logout} Log out of this device</button>
      </div>
    </div>`;
}
