// Spaced repetition with FSRS-6 (the generation Anki ships), through the open-source ts-fsrs library.
import { fsrs, generatorParameters, createEmptyCard } from './vendor/ts-fsrs.mjs';

export const TYPES = ['meaning', 'cloze', 'listening'];
export const RATINGS = [1, 2, 3, 4]; // Again, Hard, Good, Easy
export const STATE = { new: 0, learning: 1, review: 2, relearning: 3 };
const MATURE_DAYS = 21;
const LEARN_AHEAD = 20 * 60000;

const engine = (retention) => fsrs(generatorParameters({
  request_retention: Math.min(0.97, Math.max(0.7, retention || 0.9)),
  maximum_interval: 36500,
  enable_fuzz: true,
  enable_short_term: true,
  learning_steps: ['1m', '10m'],
  relearning_steps: ['10m']
}));

// Stored as plain numbers, so it survives chrome.storage and backups.
const pack = (card) => ({ ...card, due: +new Date(card.due), last_review: card.last_review ? +new Date(card.last_review) : null });
const unpack = (card) => ({ ...card, due: new Date(card.due), last_review: card.last_review ? new Date(card.last_review) : undefined });

export const newCard = (now = Date.now()) => pack(createEmptyCard(new Date(now)));

export function preview(card, retention, now = Date.now()) {
  const options = engine(retention).repeat(unpack(card), new Date(now));
  return Object.fromEntries(RATINGS.map((rating) => [rating, pack(options[rating].card)]));
}

export function answer(card, rating, retention, now = Date.now()) {
  if (!RATINGS.includes(rating)) throw new Error('Unknown answer.');
  return pack(engine(retention).next(unpack(card), new Date(now), rating).card);
}

export const dayStart = (time) => new Date(time).setHours(0, 0, 0, 0);
export const dayEnd = (time) => new Date(time).setHours(23, 59, 59, 999);

// Whether the word stands on its own in the sentence, not inside a longer one. Done by looking at the
// letters on each side: compiling a pattern for every word made every page slow with a long list.
const LETTER = /\p{L}/u;
function stands(word, sentence) {
  const find = word.toLowerCase();
  const text = sentence.replace(/’/g, "'").toLowerCase();
  for (let at = text.indexOf(find); at >= 0; at = text.indexOf(find, at + 1)) {
    if (!LETTER.test(text[at - 1] || '') && !LETTER.test(text[at + find.length] || '')) return true;
  }
  return false;
}

// A gap card needs the word in its sentence; a listening card needs a sentence to hear.
// For a chunk the gap card asks for the whole piece from its first letters.
const usable = (entry, type) => type === 'meaning' || (type === 'listening' ? Boolean(entry.sentence) : entry.chunk || stands(entry.word, entry.sentence));

// This many reviews left over from earlier days, and no new cards are brought in.
export const BACKLOG = 30;

/**
 * What to study now: learning cards that are due, then reviews and new cards within today's limits.
 * Only one card of a word per day (except while it is being learned), as Anki does with sibling cards.
 * `rank` says which new words come first (the smaller the sooner); without it they come as listed.
 */
export function queue(words, log, prefs, now = Date.now(), rank) {
  const from = dayStart(now);
  const till = dayEnd(now);
  const today = log.filter((entry) => entry.t >= from);
  const seenToday = new Map(today.map((entry) => [entry.word, entry.type]));
  let newLeft = Math.max(0, prefs.newPerDay - today.filter((e) => e.state === STATE.new).length);
  let reviewLeft = Math.max(0, prefs.reviewsPerDay - today.filter((e) => e.state === STATE.review).length);

  const learning = [];
  const reviews = [];
  const fresh = [];
  const taken = new Set();
  for (const entry of words) {
    for (const type of TYPES) {
      if ((type !== 'meaning' && prefs[type] === false) || !usable(entry, type)) continue;
      const card = entry.cards[type];
      const item = { word: entry.word, type, state: card.state, due: card.due };
      if (card.state === STATE.learning || card.state === STATE.relearning) {
        if (card.due <= now + LEARN_AHEAD) learning.push(item);
        continue;
      }
      const sibling = seenToday.has(entry.word) && seenToday.get(entry.word) !== type;
      if (sibling || taken.has(entry.word)) continue;
      if (card.state === STATE.review && card.due <= till) { reviews.push(item); taken.add(entry.word); }
      else if (card.state === STATE.new) { fresh.push({ ...item, rank: rank ? rank(entry) : 0 }); taken.add(entry.word); }
    }
  }
  const byDue = (a, b) => a.due - b.due;
  const dueReviews = reviews.sort(byDue).slice(0, reviewLeft);
  const held = reviews.filter((i) => i.due < from).length >= BACKLOG;
  const newCards = held ? [] : fresh.sort((a, b) => a.rank - b.rank).slice(0, newLeft);

  // Spread the new cards evenly between the reviews.
  const mixed = [];
  const every = newCards.length ? Math.max(1, Math.floor(dueReviews.length / newCards.length)) : Infinity;
  dueReviews.forEach((item, i) => {
    mixed.push(item);
    if ((i + 1) % every === 0 && newCards.length) mixed.push(newCards.shift());
  });
  mixed.push(...newCards);

  learning.sort(byDue);
  const counts = {
    new: mixed.filter((i) => i.state === STATE.new).length,
    learning: learning.length,
    review: mixed.filter((i) => i.state === STATE.review).length
  };
  const items = [...learning.filter((i) => i.due <= now), ...mixed, ...learning.filter((i) => i.due > now)];
  return { items, counts, total: items.length, held: held ? Math.min(fresh.length, newLeft) : 0 };
}

/** Numbers for the dashboard. */
export function summary(words, log, prefs, now = Date.now()) {
  const states = { new: 0, learning: 0, young: 0, mature: 0 };
  const forecast = new Array(14).fill(0);
  for (const entry of words) {
    for (const type of TYPES) {
      if (type !== 'meaning' && prefs[type] === false) continue;
      const card = entry.cards[type];
      if (card.state === STATE.new) states.new++;
      else if (card.state !== STATE.review) states.learning++;
      else states[card.scheduled_days >= MATURE_DAYS ? 'mature' : 'young']++;
      if (card.state !== STATE.new) {
        const day = Math.max(0, Math.round((dayStart(card.due) - dayStart(now)) / 86400000));
        if (day < forecast.length) forecast[day]++;
      }
    }
  }
  const history = new Array(30).fill(0);
  for (const entry of log) {
    const ago = Math.round((dayStart(now) - dayStart(entry.t)) / 86400000);
    if (ago >= 0 && ago < history.length) history[history.length - 1 - ago]++;
  }
  // True retention: how often a review card was remembered in the last 30 days.
  const graded = log.filter((e) => e.state === STATE.review && e.t >= dayStart(now) - 29 * 86400000);
  const retention = graded.length ? Math.round((100 * graded.filter((e) => e.rating > 1).length) / graded.length) : null;
  return { states, forecast, history, retention };
}

/** "10m", "3d", "2.1mo": the time until a card returns. */
export function interval(ms, units) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes}${units.m}`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}${units.h}`;
  const days = minutes / 1440;
  if (days < 30) return `${Math.round(days)}${units.d}`;
  if (days < 365) return `${Math.round(days / 3.04) / 10}${units.mo}`;
  return `${Math.round(days / 36.5) / 10}${units.y}`;
}
