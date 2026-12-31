// Saved words and their flashcards, marks, daily activity and the AI answer cache. Everything stays in this browser.
import { TYPES, STATE, newCard, answer } from './scheduler.js';
import { PROVIDERS } from './providers.js';

const read = async (key, fallback) => (await chrome.storage.local.get(key))[key] ?? fallback;
const DAY = 86400000;

// Words saved by the first version had a simple box number: carry that progress into the new cards.
export function upgrade(entry) {
  if (entry.cards) return entry;
  const { box = 0, due = Date.now(), card = null, ...rest } = entry;
  const cards = Object.fromEntries(TYPES.map((type) => [type, newCard(entry.created || entry.time || Date.now())]));
  if (box > 0) {
    const days = [1, 3, 7, 14, 30, 60][Math.min(box, 6) - 1];
    Object.assign(cards.meaning, { state: STATE.review, due, stability: days, difficulty: 5, scheduled_days: days, reps: box, last_review: due - days * DAY });
  }
  return { sentence: '', translation: '', url: '', ...rest, created: entry.created || Date.now(), card: card || (entry.note ? { meaning: entry.note } : null), cards };
}

export const words = async () => (await read('words', [])).map(upgrade);
export const marks = () => read('marks', {});
export const days = () => read('days', {});
export const log = () => read('log', []);

export const today = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// One write at a time, so two quick clicks cannot overwrite each other.
let queue = Promise.resolve();
function inTurn(work) {
  const next = queue.then(work);
  queue = next.catch(() => {});
  return next;
}

async function addToDay(field, amount) {
  const all = await days();
  const day = (all[today()] ||= {});
  day[field] = (day[field] || 0) + amount;
  await chrome.storage.local.set({ days: all });
}

async function setMarks(list, status) {
  const all = await marks();
  for (const word of list) {
    const id = String(word).toLowerCase();
    if (status) all[id] = status;
    else delete all[id];
  }
  await chrome.storage.local.set({ marks: all });
}

const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const youtube = (url) => (/^https:\/\/www\.youtube\.com\//.test(url) ? url : '');

export const count = (field, amount) => inTurn(() => addToDay(field, amount));

// The history: { '2026-12-27': { videoId: { title, channel, seconds, first, last, at } } }
export const watch = () => read('watch', {});
const videoIdOk = (id) => typeof id === 'string' && /^[\w-]{1,40}$/.test(id);
const short = (value, length) => (typeof value === 'string' ? value.slice(0, length) : '');

// ---- films and series the learner adds by hand: kept in the history beside the videos ----

const POSTERS = ['https://image.tmdb.org/', 'https://static.tvmaze.com/', 'https://m.media-amazon.com/'];
const count999 = (value) => (Number.isInteger(value) && value >= 0 && value < 100000 ? value : 0);
function mediaOf(m) {
  if (!m || !['tmdb', 'tvmaze', 'omdb'].includes(m.source) || !['film', 'episode'].includes(m.kind) || !/^\w{1,16}$/.test(m.id)) return null;
  const poster = POSTERS.some((host) => String(m.poster).startsWith(host)) ? String(m.poster) : '';
  return { kind: m.kind, source: m.source, id: String(m.id), poster, ...(m.kind === 'episode' ? { season: count999(m.season), episode: count999(m.episode) } : {}) };
}

// `items` are { key, title, channel, minutes, media }. Adding one again on the same day replaces its time.
export const addScreen = ({ date, items }) => inTurn(async () => {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today()) throw new Error('A day in the past or today is needed.');
  const all = await watch();
  const totals = await days();
  const day = (all[date] ||= {});
  const total = (totals[date] ||= {});
  for (const item of (Array.isArray(items) ? items : []).slice(0, 100)) {
    const media = mediaOf(item?.media);
    const seconds = Math.min(600, Math.max(0, Math.round(item?.minutes) || 0)) * 60;
    if (!media || !seconds || !videoIdOk(item.key)) continue;
    const old = day[item.key];
    total.watched = Math.max(0, (total.watched || 0) - (old?.seconds || 0)) + seconds;
    day[item.key] = { seconds, first: old?.first || Date.now(), last: Date.now(), at: 0, title: short(item.title, 200), channel: short(item.channel, 100), media };
  }
  await chrome.storage.local.set({ watch: all, days: totals });
});

// ---- English done away from YouTube, written in by the learner ----

export const KINDS = ['listening', 'reading', 'speaking', 'writing', 'course', 'other'];
const web = (value) => (typeof value === 'string' && value.length <= 1000 && value.startsWith('https://') ? value : '');
// What was added by hand may carry the address of the song or video, and its picture.
const manualOf = (m) => (m && KINDS.includes(m.kind) ? { kind: m.kind, ...(web(m.url) ? { url: m.url } : {}), ...(web(m.poster) ? { poster: m.poster } : {}) } : null);

// Kept in the history beside the videos, so the goal, the streak, the card and the backup all count it.
// Returns the entry's name, for taking it back (forgetVideo).
export const addTime = ({ date, minutes, seconds, kind, title, url, poster }) => inTurn(async () => {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today()) throw new Error('A day in the past or today is needed.');
  // A linked song is counted to the second; what was typed by hand comes in whole minutes.
  const amount = Math.min(36000, Math.max(0, Math.round(seconds ?? (Math.round(minutes) || 0) * 60) || 0));
  if (!amount || !KINDS.includes(kind)) throw new Error('Choose what you did and for how long.');
  const all = await watch();
  const totals = await days();
  const key = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  (all[date] ||= {})[key] = { seconds: amount, first: Date.now(), last: Date.now(), at: 0, title: short(title, 100), channel: '', manual: manualOf({ kind, url, poster }) };
  const total = (totals[date] ||= {});
  total.watched = (total.watched || 0) + amount;
  await chrome.storage.local.set({ watch: all, days: totals });
  return key;
});

// A timer that outlives the page: { startedAt, stoppedAt? } until its time is added or thrown away.
export const timer = () => read('timer', null);
export const setTimer = (value) => inTurn(() => chrome.storage.local.set({ timer: value }));

export const watched = ({ seconds, video, title, channel, at }) => inTurn(async () => {
  await addToDay('watched', seconds);
  if (!seconds || !videoIdOk(video)) return;
  const all = await watch();
  const day = (all[today()] ||= {});
  const entry = day[video] || { seconds: 0, first: Date.now() };
  day[video] = {
    ...entry, seconds: entry.seconds + seconds, last: Date.now(), at: Math.max(0, Math.floor(at) || 0),
    title: short(title, 200) || entry.title || '', channel: short(channel, 100) || entry.channel || ''
  };
  await chrome.storage.local.set({ watch: all });
});

// Takes one video out of one day, and its time out of that day's total.
export const forgetVideo = (date, video) => inTurn(async () => {
  const all = await watch();
  const entry = all[date]?.[video];
  if (!entry) return;
  delete all[date][video];
  if (!Object.keys(all[date]).length) delete all[date];
  const totals = await days();
  if (totals[date]) totals[date].watched = Math.max(0, (totals[date].watched || 0) - entry.seconds);
  await chrome.storage.local.set({ watch: all, days: totals });
});
export const mark = (list, status) => inTurn(() => setMarks(list, status));

// A chunk is a whole sentence or a phrase, learned as one piece: it has its own cards and no word mark.
export const saveWord = ({ word, sentence = '', translation = '', card = null, url = '', time = 0, chunk = false, tense = null }) => inTurn(async () => {
  url = youtube(url);
  const form = tenseOf(tense) ? { tense: tenseOf(tense) } : {};
  const list = await words();
  const old = list.find((w) => same(w.word, word));
  const entry = old
    ? { ...old, ...form, sentence: sentence || old.sentence, translation: translation || old.translation, card: card || old.card, url: url || old.url, time: time || old.time }
    : upgrade({ word, sentence, translation, card, url, time, ...(chunk ? { chunk: true } : {}), ...form, created: Date.now() });
  await chrome.storage.local.set({ words: [entry, ...list.filter((w) => w !== old)] });
  if (!old) {
    if (!chunk) await setMarks([word], 'learning');
    await addToDay('saved', 1);
  }
});

// ---- tense focus: how often each tense was understood, and the sentences it was met in ----

const TENSE = /^(presentSimple|presentContinuous|presentPerfect|pastSimple)$/;
const tenseOf = (t) => (t && TENSE.test(t.name) ? { name: t.name, verb: short(t.verb, 80), base: short(t.base, 30) } : null);
const metSentence = (x) => (x && TENSE.test(x.tense) && typeof x.sentence === 'string' && x.sentence
  ? { tense: x.tense, verb: short(x.verb, 80), base: short(x.base, 30), sentence: x.sentence.slice(0, 600), url: youtube(x.url), time: seconds(x.time), right: x.right === true, at: seconds(x.at) || Date.now() }
  : null);
export const focus = () => read('focus', { stats: {}, items: [] });

export const focusAnswer = (message) => inTurn(async () => {
  const item = metSentence({ ...message, at: Date.now() });
  if (!item) return;
  const all = await focus();
  const stat = (all.stats[item.tense] ||= { right: 0, wrong: 0 });
  stat[item.right ? 'right' : 'wrong']++;
  all.items = [item, ...all.items.filter((x) => x.sentence !== item.sentence || x.tense !== item.tense)].slice(0, 300);
  await chrome.storage.local.set({ focus: all });
});

// The sentence becomes a piece to review, remembering which verb it was about.
export const keepTense = ({ tense, verb, base, sentence, translation, url, time }) =>
  saveWord({ chunk: true, word: String(sentence), sentence: String(sentence), translation: short(translation, 600), url, time, tense: { name: tense, verb, base } });

// Words picked from a level list: saved with their meaning, no sentence yet.
export const addWords = (entries) => inTurn(async () => {
  const list = await words();
  const have = new Set(list.map((w) => w.word.toLowerCase()));
  const added = [];
  for (const { word, card } of Array.isArray(entries) ? entries.slice(0, 30) : []) {
    const id = short(word, 60).trim();
    if (!id || have.has(id.toLowerCase())) continue;
    have.add(id.toLowerCase());
    const clean = Object.fromEntries(Object.entries(card || {}).filter(([, v]) => typeof v === 'string' && v).map(([k, v]) => [k, v.slice(0, 300)]));
    added.push(upgrade({ word: id, sentence: '', translation: '', card: clean, url: '', time: 0, created: Date.now() }));
  }
  if (!added.length) return 0;
  await chrome.storage.local.set({ words: [...added, ...list] });
  await setMarks(added.map((w) => w.word), 'learning');
  await addToDay('saved', added.length);
  return added.length;
});

// The first time such a word is heard in a video, its card takes that sentence.
export const giveContext = ({ word, sentence, translation, url, time }) => inTurn(async () => {
  const list = await words();
  const entry = list.find((w) => same(w.word, String(word)));
  if (!entry || entry.sentence || !text(sentence)) return;
  Object.assign(entry, { sentence: short(sentence, 600), translation: short(translation, 600), url: youtube(url), time: seconds(time) });
  await chrome.storage.local.set({ words: list });
});

// The result of the level test.
export const placement = () => read('placement', null);
export const savePlacement = (result) => inTurn(() => chrome.storage.local.set({ placement: result }));

// A meaning asked for before the word was saved: given to it only if it has none.
export const fillCard = (word, card) => inTurn(async () => {
  const list = await words();
  const entry = list.find((w) => same(w.word, String(word)));
  if (!entry || entry.card) return;
  entry.card = card;
  await chrome.storage.local.set({ words: list });
});

export const setCard = (word, card) => inTurn(async () => {
  const list = await words();
  const entry = list.find((w) => same(w.word, word));
  if (!entry) return;
  entry.card = card;
  await chrome.storage.local.set({ words: list });
});

// The video's own sound for a card, kept apart from the word list so that the list stays small.
// AUDIO marks how it was recorded: an older one still plays, and is replaced when its sentence is next heard.
export const AUDIO = 2;
const soundKey = (word) => `audio:${String(word).toLowerCase()}`;
const goodAudio = (audio) => typeof audio === 'string' && /^data:audio\/webm[;,]/.test(audio) && audio.length < 1500000;
const seconds = (value) => (Number.isFinite(value) && value > 0 ? value : 0);
export const sound = (word) => read(soundKey(word), null);

// `from` and `to` mark the saved word or phrase inside the recorded sentence.
export const saveAudio = (word, { audio, from, to }) => inTurn(async () => {
  const list = await words();
  const entry = list.find((w) => same(w.word, word));
  if (!entry || !goodAudio(audio)) return;
  entry.audio = AUDIO;
  await chrome.storage.local.set({ words: list, [soundKey(word)]: { audio, from: seconds(from), to: seconds(to) } });
});

export const deleteWord = (word) => inTurn(async () => {
  await chrome.storage.local.remove?.(soundKey(word));
  await chrome.storage.local.set({ words: (await words()).filter((w) => !same(w.word, word)) });
  await setMarks([word], null);
});

export const grade = ({ word, type, rating, retention }, now = Date.now()) => inTurn(async () => {
  const list = await words();
  const entry = list.find((w) => same(w.word, word));
  if (!entry || !TYPES.includes(type)) return;
  const before = entry.cards[type];
  entry.cards[type] = answer(before, rating, retention, now);
  const history = await log();
  history.push({ t: now, word: entry.word, type, rating, state: before.state });
  await chrome.storage.local.set({ words: list, log: history.slice(-20000) });
  // A word counts as known once its meaning is remembered across three weeks.
  const meaning = entry.cards.meaning;
  if (!entry.chunk) await setMarks([word], meaning.state === STATE.review && meaning.scheduled_days >= 21 ? 'known' : 'learning');
  await addToDay('reviewed', 1);
});

export async function backup() {
  const list = await words();
  const audio = {};
  for (const entry of list.filter((w) => w.audio)) audio[entry.word] = await sound(entry.word);
  return { app: 'wordtrail', version: 1, saved: new Date().toISOString(), words: list, marks: await marks(), days: await days(), log: await log(), watch: await watch(), placement: await placement(), focus: await focus(), prefs: await read('prefs', null), audio };
}

// Everything in one file, the secret keys too: for moving to another computer. The backup above stays free of keys.
// `page` is what the app's pages keep for themselves (how the day card looks, and one's own photo behind it).
export async function backupAll(page = {}) {
  const stored = await chrome.storage.local.get(['settings', 'screenKeys', 'cache', 'timer', 'said']);
  const spoken = await chrome.storage.local.get((stored.said || []).map((word) => `say:${word}`));
  return { ...await backup(), everything: { ...stored, spoken, page } };
}

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
const secret = (value) => (typeof value === 'string' && value.length <= 500 ? value.trim() : '');
const recording = (value) => value === '' || (typeof value === 'string' && /^data:audio\/(mpeg|wav|ogg);base64,/.test(value) && value.length < 3000000);
// The same rule the settings page holds a server address to.
const server = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname) ? value : '';
  } catch { return ''; }
};

// The AI settings of a file. A browser with no key yet takes them as they are; otherwise only missing keys are added.
// A server's address comes only with a browser that has none, so a file can never point a key you have elsewhere.
function withSettings(mine = {}, theirs) {
  const keys = { ...mine.keys };
  const models = { ...mine.models };
  const fresh = !Object.values(keys).some(Boolean) && !mine.customBase;
  const address = !mine.customBase && !keys.custom ? server(theirs.customBase) : '';
  for (const id of Object.keys(PROVIDERS)) {
    if (!models[id] && secret(theirs.models?.[id])) models[id] = secret(theirs.models[id]);
    if (!keys[id] && secret(theirs.keys?.[id]) && (id !== 'custom' || address)) keys[id] = secret(theirs.keys[id]);
  }
  const provider = fresh && Object.hasOwn(PROVIDERS, theirs.provider) ? theirs.provider : mine.provider || 'anthropic';
  return { provider, keys, models, customBase: address || mine.customBase || '' };
}

// The rest of a whole-everything file, filling only what this browser does not have.
async function restoreEverything(theirs, saved) {
  const mine = await chrome.storage.local.get(['settings', 'screenKeys', 'cache', 'timer', 'said']);
  const next = {};
  if (theirs.settings) next.settings = withSettings(mine.settings, object(theirs.settings));

  const screenKeys = { ...mine.screenKeys };
  for (const [name, value] of Object.entries(object(theirs.screenKeys))) {
    if (/^\w{1,20}$/.test(name) && !screenKeys[name] && secret(value)) screenKeys[name] = secret(value);
  }
  next.screenKeys = screenKeys;

  // Answers already paid for, so they are not asked for again. Those from here are the newer ones.
  next.cache = Object.fromEntries(Object.entries({ ...object(theirs.cache), ...mine.cache }).slice(-400));

  const said = new Set(mine.said);
  const brought = [];
  for (const [key, audio] of Object.entries(object(theirs.spoken))) {
    const word = key.slice(4);
    if (!key.startsWith('say:') || said.has(word) || !recording(audio)) continue;
    next[key] = audio;
    brought.push(word);
  }
  next.said = [...brought, ...said];

  // A timer that was running comes back stopped where it was when the file was saved.
  const started = theirs.timer?.startedAt;
  if (!mine.timer && finite(started)) {
    const stopped = finite(theirs.timer.stoppedAt) ? theirs.timer.stoppedAt : Date.parse(saved) || started;
    next.timer = { startedAt: started, stoppedAt: Math.max(started, stopped) };
  }
  await chrome.storage.local.set(next);
}
const goodCard = (card) => card && [card.due, card.stability, card.difficulty, card.state].every(finite);
const text = (value) => (typeof value === 'string' ? value : '');

// The level test result, if the file's one has the shape the level page reads.
const tested = (p) => (p && /^[ABC][12]$/.test(p.level)
  ? { level: p.level, ...(finite(p.at) ? { at: p.at } : {}), ...(p.below === true ? { below: true } : {}), ...(p.unsure === true ? { unsure: true } : {}),
    ...(p.scores && typeof p.scores === 'object' ? { scores: Object.fromEntries(Object.entries(p.scores).filter(([, v]) => finite(v))) } : {}) }
  : null);

// A backup is a file anyone could have edited: keep only what has the expected shape. Nothing already saved is lost.
export const restore = (data) => inTurn(async () => {
  if (data?.app !== 'wordtrail' || !Array.isArray(data.words)) throw new Error('This is not a WordTrail backup.');
  const list = await words();
  const have = new Set(list.map((w) => w.word.toLowerCase()));
  const fresh = data.words.filter((w) => {
    const id = text(w?.word).toLowerCase();
    if (!id || have.has(id)) return false;
    return Boolean(have.add(id)); // the same word twice in the file is one word
  });
  const added = fresh.map((w) => {
    const base = upgrade({ word: w.word, created: finite(w.created) ? w.created : Date.now() });
    for (const type of TYPES) if (goodCard(w.cards?.[type])) base.cards[type] = w.cards[type];
    const card = w.card && typeof w.card === 'object'
      ? Object.fromEntries(Object.entries(w.card).filter(([, v]) => typeof v === 'string')) : null;
    const url = youtube(w.url);
    return { ...base, ...(w.chunk === true ? { chunk: true } : {}), ...(tenseOf(w.tense) ? { tense: tenseOf(w.tense) } : {}), card, url, sentence: text(w.sentence), translation: text(w.translation), time: finite(w.time) ? w.time : 0 };
  });
  const sounds = {};
  for (const entry of added) {
    const clip = data.audio && Object.hasOwn(data.audio, entry.word) ? data.audio[entry.word] : null;
    if (!goodAudio(clip?.audio)) continue;
    entry.audio = data.words.find((w) => w?.word === entry.word).audio === AUDIO ? AUDIO : true;
    sounds[soundKey(entry.word)] = { audio: clip.audio, from: seconds(clip.from), to: seconds(clip.to) };
  }
  const known = Object.fromEntries(Object.entries(data.marks || {}).filter(([, v]) => v === 'known' || v === 'learning'));
  const history = await log();
  const seen = new Set(history.map((e) => `${e.t}|${e.word}`));
  for (const e of Array.isArray(data.log) ? data.log : []) {
    if (finite(e?.t) && text(e.word) && !seen.has(`${e.t}|${e.word}`)) history.push({ t: e.t, word: e.word, type: e.type, rating: e.rating, state: e.state });
  }
  const seenVideos = await watch();
  const brought = {}; // date -> seconds of the videos that day did not have
  for (const [date, videos] of Object.entries(data.watch || {})) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) continue;
    for (const [id, v] of Object.entries(videos || {})) {
      if (!videoIdOk(id) || !finite(v?.seconds) || seenVideos[date]?.[id]) continue;
      const media = mediaOf(v.media);
      const manual = manualOf(v.manual);
      (seenVideos[date] ||= {})[id] = { ...(media ? { media } : {}), ...(manual ? { manual } : {}), seconds: v.seconds, first: finite(v.first) ? v.first : 0, last: finite(v.last) ? v.last : 0, at: finite(v.at) ? v.at : 0, title: short(v.title, 200), channel: short(v.channel, 100) };
      brought[date] = (brought[date] || 0) + v.seconds;
    }
  }
  // A day both have keeps the larger of each number (restoring twice changes nothing), plus the videos brought in.
  const allDays = await days();
  for (const date of new Set([...Object.keys(data.days || {}), ...Object.keys(brought)])) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) continue;
    const day = (allDays[date] ||= {});
    const had = day.watched || 0;
    for (const [name, value] of Object.entries(data.days?.[date] || {})) if (finite(value)) day[name] = Math.max(day[name] || 0, value);
    if (brought[date]) day.watched = Math.max(day.watched || 0, had + brought[date]);
  }
  const met = await focus();
  for (const item of (Array.isArray(data.focus?.items) ? data.focus.items : []).map(metSentence).filter(Boolean)) {
    if (!met.items.some((x) => x.sentence === item.sentence && x.tense === item.tense)) met.items.push(item);
  }
  for (const [name, n] of Object.entries(data.focus?.stats || {})) {
    if (TENSE.test(name) && !met.stats[name] && finite(n?.right) && finite(n?.wrong)) met.stats[name] = { right: n.right, wrong: n.wrong };
  }
  met.items = met.items.slice(0, 300);
  const level = !(await placement()) && tested(data.placement);
  await chrome.storage.local.set({
    ...(level ? { placement: level } : {}), focus: met, watch: seenVideos, ...sounds, words: [...list, ...added], marks: { ...known, ...(await marks()) }, days: allDays, log: history.sort((a, b) => a.t - b.t).slice(-20000)
  });
  if (data.everything) await restoreEverything(object(data.everything), data.saved);
  return added.length;
});

// Days in a row with any activity, counting back from today (or yesterday, so the streak is not lost at midnight).
export function streak(all, now = new Date()) {
  const date = new Date(now);
  const active = () => { const d = all[today(date)]; return d && (d.saved || d.reviewed || d.watched >= 60); };
  if (!active()) date.setDate(date.getDate() - 1);
  let length = 0;
  while (active()) { length++; date.setDate(date.getDate() - 1); }
  return length;
}

export const cached = (key) => read('cache', {}).then((c) => c[key]);
export const remember = (key, value) => inTurn(async () => {
  const cache = await read('cache', {});
  cache[key] = value;
  const keys = Object.keys(cache);
  for (const old of keys.slice(0, Math.max(0, keys.length - 400))) delete cache[old];
  await chrome.storage.local.set({ cache });
});
