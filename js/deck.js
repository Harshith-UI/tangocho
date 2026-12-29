// deck.js — loads the vocabulary file and builds study decks from it.
// The words themselves are never modified; everything here is read-only
// filtering and ordering on top of the files in data/.

export const LESSON_MIN = 1;
export const LESSON_MAX = 50;
export const LESSONS = Array.from({ length: LESSON_MAX }, (_, i) => i + 1);

// Meanings from these textbook sections are "classroom / conversation phrases".
export const PHRASE_SECTIONS = new Set(['C', 'conv']);

export const SECTION_LABELS = {
  C: 'Classroom phrase',
  conv: 'Conversation phrase',
};

export const STAR_NOTE = 'Listed as related in this lesson, not used in it';

// The vocabulary is listed in data/index.json. Normally that names the single
// original file; a hosted copy may split it into parts (same content, same
// order) to keep uploads small. Nothing else changes.
export async function loadCards(indexUrl = './data/index.json') {
  const indexRes = await fetch(indexUrl);
  if (!indexRes.ok) throw new Error(`Could not load the vocabulary index (${indexRes.status})`);
  const index = await indexRes.json();
  const files = Array.isArray(index.files) && index.files.length ? index.files : ['mnn_vocab_L1-25.json'];
  const base = new URL(indexUrl, window.location.href);
  const parts = await Promise.all(
    files.map(async (name) => {
      const res = await fetch(new URL(name, base));
      if (!res.ok) throw new Error(`Could not load the vocabulary file ${name} (${res.status})`);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error(`Vocabulary file ${name} has an unexpected shape`);
      return data;
    }),
  );
  // Remember the book order (the files are already in lesson order).
  return mainWordsOnly(mergeCards(parts.flat())).map((card, order) => ({ ...card, order }));
}

// Classroom phrases (C), conversation words (conv) and the books' extra lists
// (place names, people, other proper nouns) are left out
// of the app. The data files still hold them: skip this step to bring them back.
const HIDDEN_SECTIONS = new Set(['C', 'conv', 'extra']);

export function mainWordsOnly(cards) {
  return cards
    .map((card) => ({ ...card, meanings: card.meanings.filter((m) => !HIDDEN_SECTIONS.has(m.section)) }))
    .filter((card) => card.meanings.length > 0);
}

// A word that comes back in a later lesson has the same id in both files: it
// stays one card (one review-pile entry) and gains the later meaning.
export function mergeCards(cards) {
  const byId = new Map();
  for (const card of cards) {
    const seen = byId.get(card.id);
    if (!seen) {
      byId.set(card.id, card);
      continue;
    }
    const meanings = seen.meanings.slice();
    for (const m of card.meanings) {
      const i = meanings.findIndex((x) => x.english === m.english && x.section === m.section && x.starred === m.starred);
      if (i < 0) meanings.push(m);
      else meanings[i] = { ...meanings[i], lessons: [...new Set([...meanings[i].lessons, ...m.lessons])] };
    }
    byId.set(card.id, { ...seen, verb_group: seen.verb_group || card.verb_group, meanings });
  }
  return [...byId.values()];
}

export function indexCards(cards) {
  const byId = new Map();
  for (const c of cards) byId.set(c.id, c);
  return byId;
}

// Meanings that count, given whether phrases are included.
export function eligibleMeanings(card, includePhrases) {
  if (includePhrases) return card.meanings;
  return card.meanings.filter((m) => !PHRASE_SECTIONS.has(m.section));
}

// Sorted, de-duplicated lesson numbers this card belongs to.
export function cardLessons(card, includePhrases = true) {
  const set = new Set();
  for (const m of eligibleMeanings(card, includePhrases)) {
    for (const l of m.lessons) set.add(l);
  }
  return [...set].sort((a, b) => a - b);
}

// Map of lesson number -> how many cards it contributes.
export function lessonCounts(cards, includePhrases) {
  const counts = new Map(LESSONS.map((l) => [l, 0]));
  for (const c of cards) {
    for (const l of cardLessons(c, includePhrases)) counts.set(l, (counts.get(l) || 0) + 1);
  }
  return counts;
}

// A card is in the deck if any of its (eligible) meanings is from a selected
// lesson. Each card appears once, in book order.
export function buildDeck(cards, settings) {
  const selected = new Set(settings.lessons);
  return cards.filter((c) => cardLessons(c, settings.phrases).some((l) => selected.has(l)));
}

// Fisher–Yates; returns a new array.
export function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function hasKanji(card) {
  return Boolean(card.kanji) && card.kanji !== card.kana;
}

export function frontText(card, front) {
  return front === 'kanji' && hasKanji(card) ? card.kanji : card.kana;
}

export function formatLessons(lessons) {
  return lessons.map((l) => `L${l}`).join(' · ');
}

export function verbGroupLabel(group) {
  if (!group) return '';
  return `Group ${group} verb`;
}
