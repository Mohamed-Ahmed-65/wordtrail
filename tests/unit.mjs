import assert from 'node:assert/strict';
const load = (f) => import(new URL(`../wordtrail/${f}`, import.meta.url));
const store = {}; let listener; const sent = []; let aiReply = 'hello';
globalThis.chrome = {
  storage: { local: {
    get: async (k) => (Array.isArray(k) ? Object.fromEntries(k.filter((key) => key in store).map((key) => [key, structuredClone(store[key])])) : { [k]: structuredClone(store[k]) }),
    set: async (o) => { Object.assign(store, structuredClone(o)); }, setAccessLevel: () => {} } },
  runtime: { id: 'me', getURL: (p) => p, onMessage: { addListener: (f) => { listener = f; } }, onInstalled: { addListener: () => {} } },
  tabs: { query: async () => [{ id: 1 }], sendMessage: async (id, m) => sent.push(m), create: async () => {} }
};
// The AI answers every request; the dictionaries, asked when a word is saved, are out of reach here.
globalThis.fetch = async (url) => (String(url).includes('dictionary')
  ? { ok: false, status: 503, json: async () => ({}), text: async () => '' }
  : { ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: aiReply } }] }) });
console.warn = () => {};

// ---- sentences ----
await load('src/subtitles.js');
const subs = globalThis.WT.subs;
const ev = (t, d, ...segs) => ({ tStartMs: t, dDurationMs: d, segs: segs.map((s) => (typeof s === 'string' ? { utf8: s } : { utf8: s[0], tOffsetMs: s[1] })) });
const manual = { events: [ev(1000, 1500, 'So in college,'), ev(2500, 1500, 'I was a government major.'), ev(4200, 800, '(Laughter)'), ev(5000, 2000, 'Now,\nwhen a student writes')] };
let lines = subs.sentences(manual);
assert.deepEqual(lines.map((l) => l.text), ['So in college, I was a government major.', 'Now, when a student writes']);
assert.equal(lines[0].start, 1); assert.equal(lines[0].end, 4);
// automatic captions: word timings, blank "append" events, no punctuation
const auto = { events: [{ tStartMs: 0, dDurationMs: 9000 }, ev(100, 4000, ['so', 0], [' in', 200]), ev(1000, 100, '\n'), ev(1100, 3000, ['college', 0], [' I', 500], [' was', 700]), ev(9000, 1000, ['later', 0], [' on', 300])] };
lines = subs.sentences(auto);
assert.deepEqual(lines.map((l) => l.text), ['so in college I was', 'later on']);
assert.equal(subs.sentences({ events: [ev(0, 30000, ...Array.from({ length: 60 }, (_, i) => [` w${i}`, i * 400]))] }).every((l) => l.text.split(' ').length <= 20), true);
// automatic captions cut at the longest breath, losing no word
const talk = Array.from({ length: 30 }, (_, i) => [` w${i}`, i * 300 + (i >= 9 ? 700 : 0) + (i >= 21 ? 700 : 0)]);
const cut = subs.sentences({ events: [ev(0, 30000, ...talk)] });
assert.deepEqual(cut.map((l) => l.text.split(' ')[0]), ['w0', 'w9', 'w21']);
assert.equal(cut.map((l) => l.text).join(' '), Array.from({ length: 30 }, (_, i) => `w${i}`).join(' '));
assert.ok(cut.every((l, i) => !i || l.start >= cut[i - 1].end - 0.01));
subs.addTranslation(lines, { events: [ev(0, 90, 'مقدمة'), ev(150, 2000, 'في الجامعة'), ev(2150, 800, 'كنت'), ev(9000, 900, 'بعدين')] });
assert.equal(lines[1].translation, 'بعدين'); assert.ok(lines[0].translation.includes('في الجامعة كنت'));
assert.equal(subs.lineAt(lines, 0), -1); assert.equal(subs.lineAt(lines, 3), 0); assert.equal(subs.lineAt(lines, 99), 1);
assert.deepEqual(subs.compare('Fresh eggs cost more now.', 'fresh eggs more now').marked.filter((m) => !m.hit).map((m) => m.word), ['cost']);
for (const w of ['walks', 'walked', 'stories', 'making', "isn’t", 'the']) assert.ok(subs.isCommon(w), w);
for (const w of ['bakery', 'procrastinator']) assert.ok(!subs.isCommon(w), w);
const st = subs.study([{ text: 'The bakery sells bread. The bakery!' }], { bread: 'known' });
assert.equal(st.words[0].word, 'bakery'); assert.equal(st.words[0].count, 2);

// ---- scheduler ----
const sch = await load('scheduler.js');
const DAY = 86400000;
const now = new Date(2026, 11, 27, 12).getTime();
const fresh = sch.newCard(now);
const p = sch.preview(fresh, 0.9, now);
assert.deepEqual([1, 2, 3].map((r) => Math.round((p[r].due - now) / 60000)), [1, 6, 10]);
// FSRS-6 first stabilities are its first four weights; at 90% the interval equals the stability.
assert.equal(p[4].state, 2); assert.ok(Math.abs(p[4].stability - 8.2956) < 1e-6);
assert.ok(Math.abs(p[4].scheduled_days - 8) <= 2, 'easy interval ' + p[4].scheduled_days);
assert.ok(Math.abs(p[3].stability - 2.3065) < 1e-6);
let card = sch.answer(p[3], 3, 0.9, now + 10 * 60000);
assert.equal(card.state, 2); assert.ok(card.scheduled_days >= 1 && card.scheduled_days <= 4);
const later = card.due + 3600000;
const good = sch.answer(card, 3, 0.9, later), lapse = sch.answer(card, 1, 0.9, later);
assert.ok(good.scheduled_days > card.scheduled_days); assert.equal(lapse.state, 3); assert.equal(lapse.lapses, 1);
assert.ok(sch.answer(card, 3, 0.8, later).scheduled_days > sch.answer(card, 3, 0.97, later).scheduled_days);
assert.throws(() => sch.answer(card, 7, 0.9, later));

// ---- storage, limits, migration ----
const words = await load('words.js');
const prefs = { newPerDay: 20, reviewsPerDay: 200, cloze: true, listening: true };
await words.saveWord({ word: 'bakery', sentence: 'She runs a bakery.' });
await words.saveWord({ word: 'bread', sentence: 'Fresh bread.' });
let list = await words.words();
let q = sch.queue(list, [], prefs);
assert.equal(q.counts.new, 2, 'one card per word per day');
assert.equal(sch.queue(list, [], { ...prefs, newPerDay: 1 }).counts.new, 1);
await words.grade({ word: 'bakery', type: 'meaning', rating: 4, retention: 0.9 });
list = await words.words();
q = sch.queue(list, await words.log(), prefs);
assert.deepEqual(q.items.map((i) => i.word), ['bread'], 'sibling cards wait until tomorrow');
assert.equal(sch.queue(list, await words.log(), { ...prefs, newPerDay: 1 }).total, 0, 'daily new limit counts what was done');
q = sch.queue(list, await words.log(), prefs, Date.now() + DAY);
assert.ok(q.items.some((i) => i.word === 'bakery' && i.type !== 'meaning'));
// learning card comes first when due
await words.grade({ word: 'bread', type: 'meaning', rating: 1, retention: 0.9 });
q = sch.queue(await words.words(), await words.log(), prefs, Date.now() + 2 * 60000);
assert.equal(q.items[0].word, 'bread'); assert.equal(q.counts.learning, 1);
assert.equal((await words.days())[words.today()].reviewed, 2);
// a gap card needs the word in the sentence
await words.saveWord({ word: 'zebra', sentence: 'No such thing here.' });
list = await words.words();
assert.ok(!sch.queue(list.filter((w) => w.word === 'zebra'), [], { ...prefs, listening: false }).items.some((i) => i.type === 'cloze'));
const sum = sch.summary(list, await words.log(), prefs);
assert.equal(sum.history.at(-1), 2); assert.equal(Object.values(sum.states).reduce((a, b) => a + b), 9);
// words from version 0.2
const old = words.upgrade({ word: 'old', sentence: 's', note: 'n', box: 3, due: now + 5 * DAY, time: now });
assert.equal(old.cards.meaning.state, 2); assert.equal(old.cards.meaning.due, now + 5 * DAY); assert.equal(old.card.meaning, 'n');
assert.ok(sch.answer(old.cards.meaning, 3, 0.9, now + 5 * DAY).scheduled_days > 7);
// backup and restore
const saved = await words.backup();
for (const k of Object.keys(store)) delete store[k];
assert.equal((await words.restore(JSON.parse(JSON.stringify(saved)))).words, 3);
assert.equal((await words.words()).find((w) => w.word === 'bakery').cards.meaning.state, 2);
assert.deepEqual(await words.restore(saved), { words: 0, updated: 0, reviews: 0, days: 0, videos: 0 }, 'twice changes nothing'); assert.equal((await words.log()).length, 2);
// a word saved again on a fresh install still gets its progress, sentence and sound back
for (const k of Object.keys(store)) delete store[k];
await words.saveWord({ word: 'bakery' });
assert.equal((await words.restore(saved)).updated, 1);
const back = (await words.words()).find((w) => w.word === 'bakery');
assert.deepEqual([back.cards.meaning.state, back.sentence], [2, 'She runs a bakery.']);
await assert.rejects(words.restore({ words: [] }), /backup/);
await words.restore({ app: 'wordtrail', words: [{ word: 'evil', url: 'javascript:alert(1)', cards: { meaning: { due: 'x' } }, card: { meaning: { a: 1 } } }], marks: { evil: 'hack' } });
const evil = (await words.words()).find((w) => w.word === 'evil');
assert.equal(evil.url, ''); assert.equal(evil.cards.meaning.state, 0); assert.deepEqual(evil.card, {}); assert.equal((await words.marks()).evil, undefined);

// ---- background ----
for (const k of Object.keys(store)) delete store[k];
const bg = await load('background.js');
const send = (m, id = 'me') => new Promise((done) => { if (listener(m, { id }, done) === false) done('ignored'); });
assert.equal((await send({ type: 'card', word: 'a', sentence: 'b' })).code, 'setup');
assert.equal(await send({ type: 'state' }, 'other'), 'ignored');
store.settings = { provider: 'custom', keys: {}, models: { custom: 'm' }, customBase: 'http://localhost:1/v1' };
await send({ type: 'saveWord', word: 'bakery', sentence: 'A bakery.' });
aiReply = 'Sure:\n```json\n{"meaning":"مخبز","definition":"a bread shop","level":"B1","junk":{"x":1}}\n```';
assert.deepEqual((await send({ type: 'card', word: 'bakery', sentence: 'A bakery.' })).data, { meaning: 'مخبز', definition: 'a bread shop', level: 'B1' });
aiReply = 'changed';
assert.equal((await send({ type: 'card', word: 'bakery', sentence: 'A bakery.' })).data.meaning, 'مخبز', 'cached');
assert.equal(store.words[0].card.meaning, 'مخبز', 'kept on the saved word');
await send({ type: 'setPrefs', patch: { newPerDay: 5, uiLang: 7, evil: 1 } });
assert.equal(store.prefs.newPerDay, 5); assert.equal(store.prefs.uiLang, 'ar'); assert.equal(store.prefs.evil, undefined);
assert.equal((await send({ type: 'grade', word: 'bakery', cardType: 'meaning', rating: 3 })).ok, true);
assert.equal((await send({ type: 'state' })).data.saved[0], 'bakery');
aiReply = '[{"word":"w","meaning":"m"}, {"bad":1}]';
assert.deepEqual((await send({ type: 'picks', words: ['w'], transcript: 't' })).data, [{ word: 'w', meaning: 'm' }]);
assert.ok(sent.some((m) => m.type === 'changed'));
await send({ type: 'saveWord', word: 'link', sentence: 's', url: 'javascript:alert(1)' });
assert.equal(store.words[0].url, '');

// ---- levels ----
await load('data/levels.js');
await load('data/definitions.js');
const { LEVEL_DATA } = globalThis.WT;
assert.equal(LEVEL_DATA.lists.length, 6);
assert.equal(subs.levelOf('house'), 1);
assert.equal(subs.levelOf('went'), 1); // another form of go
assert.equal(subs.levelOf('Children'), 1);
assert.equal(subs.levelOf("bakery's"), subs.levelOf('bakery'));
assert.equal(subs.levelOf('zzxqv'), 0);
assert.ok(subs.levelOf('hypothesis') >= 4);
// what counts as new follows the learner's level
subs.setLevel('A1');
const hard = LEVEL_DATA.lists[3].split(' ')[0];
assert.equal(subs.isCommon('house'), true);
assert.equal(subs.isCommon(hard), false);
subs.setLevel('B2');
assert.equal(subs.isCommon(hard), true);
assert.equal(subs.isCommon('hypothesis'), subs.levelOf('hypothesis') <= 4);
assert.equal(subs.isCommon("don't"), true);
const talkAbout = [{ text: `the house has a ${hard}` }];
subs.setLevel('A1');
assert.deepEqual(subs.study(talkAbout, {}).words.map((w) => w.word), [hard]);
assert.deepEqual(subs.study(talkAbout, { [hard]: 'known' }).words, []);
subs.setLevel('');

// ---- the level test ----
const { buildTest, score, MADE_UP, PER_LEVEL, TESTED } = await load('placement.js');
assert.deepEqual(MADE_UP.filter((w) => subs.levelOf(w) !== 0), [], 'a made-up word is a real one');
const items = buildTest(LEVEL_DATA.lists);
assert.equal(items.length, TESTED.length * PER_LEVEL + MADE_UP.length);
assert.equal(new Set(items.map((i) => i.word)).size, items.length);
const knowsUpTo = (top) => items.map((i) => i.level >= 0 && i.level <= top);
assert.equal(score(items, knowsUpTo(2)).level, 'B1');
assert.equal(score(items, knowsUpTo(4)).level, 'C1');
assert.deepEqual([score(items, knowsUpTo(-1)).level, score(items, knowsUpTo(-1)).below], ['A1', true]);
const yesToAll = score(items, items.map(() => true));
assert.equal(yesToAll.unsure, true);
assert.equal(yesToAll.scores.B1, 0);

// ---- cards from a level list ----
assert.equal((await send({ type: 'addWords', entries: [{ word: 'adequate', card: { definition: 'enough', meaning: '' } }, { word: 'link', card: {} }] })).data, 1);
let added = store.words.find((w) => w.word === 'adequate');
assert.deepEqual([added.sentence, added.card.definition, store.marks.adequate], ['', 'enough', 'learning']);
assert.ok((await send({ type: 'state' })).data.bare.includes('adequate'));
await send({ type: 'giveContext', word: 'adequate', sentence: 'The food was adequate.', url: 'https://www.youtube.com/watch?v=abc&t=5s', time: 5 });
await send({ type: 'giveContext', word: 'adequate', sentence: 'A later one.' });
added = store.words.find((w) => w.word === 'adequate');
assert.deepEqual([added.sentence, added.time, added.card.definition], ['The food was adequate.', 5, 'enough']);
assert.ok(!(await send({ type: 'state' })).data.bare.includes('adequate'));
assert.equal((await send({ type: 'state' })).data.prefs.target, 'B2');

// ---- recordings ----
const { pickRecording, isWord, pronounce } = await load('pronounce.js');
const file = (title, size = 1000) => ({ title: `File:${title}`, url: `https://upload.wikimedia.org/x/${title}`, size });
const listed = [file('LL-Q1860 (eng)-Ana-pad.wav'), file('En-uk-pad.ogg'), file('en-us-pad.ogg'), file('En-us-notepad.ogg'), file('Fr-pad.ogg')];
assert.ok(pickRecording(listed, 'pad').endsWith('/en-us-pad.ogg'));
assert.ok(pickRecording(listed.filter((f) => !f.title.includes('en-us')), 'pad').endsWith('/En-uk-pad.ogg'));
assert.ok(pickRecording([listed[0]], 'pad').endsWith('Ana-pad.wav'));
assert.equal(pickRecording([listed[3], listed[4]], 'pad'), '');
assert.equal(pickRecording([{ ...listed[2], url: 'https://elsewhere.example/a.ogg' }], 'pad'), '');
assert.equal(pickRecording([file('en-us-pad.ogg', 5e6)], 'pad'), '');
assert.ok(pickRecording([file('En-us-record (verb).ogg')], 'record'));
assert.deepEqual([isWord('don’t'), isWord('two words'), isWord('<b>')], [true, false, false]);
// asked once: a recording, or the fact that there is none, is remembered
let asked = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  asked++;
  if (String(url).includes('api.php')) {
    return { ok: true, json: async () => ({ query: { pages: String(url).includes('titles=pad') ? [{ title: 'File:en-us-pad.ogg', imageinfo: [{ url: 'https://upload.wikimedia.org/x/en-us-pad.ogg', size: 4 }] }] : [] } }) };
  }
  return { ok: true, arrayBuffer: async () => new Uint8Array([79, 103, 103, 83]).buffer };
};
assert.equal((await pronounce('Pad')).audio, 'data:audio/ogg;base64,T2dnUw==');
assert.equal((await pronounce('zzxqv')).audio, '');
await pronounce('pad');
await pronounce('zzxqv');
assert.equal(asked, 3);
globalThis.fetch = async () => ({ ok: false, status: 503 });
await assert.rejects(pronounce('later'));
assert.equal(store['say:later'], undefined);
globalThis.fetch = realFetch;
// A written word that was never heard as such ("20") must not delay the words after it.
{
  const [line] = WT.subs.sentences({ events: [{ tStartMs: 0, dDurationMs: 8000, segs: [{ utf8: 'We waited 20 minutes for the bus.' }] }] });
  const said = [['we', 200], ['waited', 500], ['twenty', 1000], ['minutes', 1500], ['for', 2000], ['the', 2300], ['bus', 2600]];
  WT.subs.align([line], { events: [{ tStartMs: 0, segs: said.map(([word, at]) => ({ utf8: ` ${word}`, tOffsetMs: at })) }] });
  assert.deepEqual([3, 4, 5, 6].map((i) => line.times[i]), [1.5, 2, 2.3, 2.6]);
  assert.ok(line.times[2] > 0.5 && line.times[2] < 1.5);
}

// Films and series: which source is asked, and what the shelf makes of the history.
{
  const media = await import('../wordtrail/media.js');
  const asked = [];
  const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
  const fetcher = async (url) => {
    asked.push(url);
    if (url.includes('themoviedb')) return answer({ status_message: 'bad key' }, 401);
    if (url.includes('tvmaze')) return answer([{ show: { id: 5, name: 'Town', premiered: '2020-02-02', image: null, summary: '<p>Hi <b>there</b></p>' } }]);
    return answer({ Response: 'True', Search: [{ imdbID: 'tt1', Title: 'Walk', Year: '2019', Poster: 'N/A' }] });
  };
  // With no key only series can be found, and the page is told that films need one.
  let found = await media.search('to', 'all', {}, fetcher);
  assert.deepEqual([found.needFilmKey, found.results.map((r) => r.source)], [true, ['tvmaze']]);
  assert.equal(found.results[0].overview, 'Hi there');
  // A refused TMDB key is reported, and the others still answer.
  found = await media.search('to', 'all', { tmdb: 'bad', omdb: 'k' }, fetcher);
  assert.deepEqual([found.problem, found.results.map((r) => r.source)], [{ source: 'tmdb', code: 'key' }, ['tvmaze', 'omdb']]);
  assert.equal(found.results[1].poster, '');
  // The long token travels in a header, never in the address.
  let headers;
  await media.testKey('tmdb', 'eyJabc', async (url, options) => { headers = options.headers; assert.ok(!url.includes('eyJ')); return answer({ success: true }); });
  assert.equal(headers.Authorization, 'Bearer eyJabc');
  await assert.rejects(media.testKey('omdb', 'x', async () => answer({ Response: 'False', Error: 'Invalid API key!' }, 401)), { code: 'key' });

  const part = (season, episode, last) => ({ seconds: 1440, last, title: 'Town', media: { kind: 'episode', source: 'tvmaze', id: '5', season, episode, poster: '' } });
  const shelf = media.shelf({ '2026-01-01': { a: { seconds: 60, title: 'a video' }, 'e-z-5-2-1': part(2, 1, 1) }, '2026-01-02': { 'e-z-5-1-9': part(1, 9, 2) } });
  assert.deepEqual([shelf.length, shelf[0].seconds, shelf[0].seen.size, shelf[0].furthest], [1, 2880, 2, { season: 2, number: 1 }]);
}

// ---- tenses ----
await load('data/verbs.js');
await load('src/tenses.js');
const tenses = globalThis.WT.tenses;
const PS = 'presentSimple', PC = 'presentContinuous', PP = 'presentPerfect', PT = 'pastSimple';
const found = (s) => [...new Set(tenses.find(s).map((m) => m.tense))].sort();
const misses = [
  ["I've just reached a lot of cool milestones.", [PP]], ["It's kind of been a whirlwind of a year.", [PP]],
  ['And then with The Whale that was so focused.', []], ["It's not happening, there's no way.", [PC]],
  ['She runs a small bakery downtown.', [PS]], ['Have you ever seen anything like that?', [PP]],
  ["I didn't know what to say.", [PT]], ["We've been working on it for two years.", []],
  ["He's gone home already.", [PP]], ["He's going to love it.", []], ["He's really interesting.", []],
  ["I think it's been really fun.", [PS, PP]], ['They moved here when I was nine.', [PT]], ['Do you like coffee?', [PS]],
  ['My mom makes the best food.', [PS]], ['People love that movie.', [PS]], ['I have to go now.', [PS]],
  ["She's got a new album out.", []], ["I'd never heard of it before that.", []], ['What are you doing tonight?', [PC]],
  ['I was sitting there and he walked in.', [PT]], ["You'll see what I mean.", [PS]],
  ['The door is closed.', []], ['I put it on the table yesterday.', [PT]], ['Has she called you?', [PP]],
  ['It takes a long time to get used to it.', [PS]], ["I've always wanted to do this.", [PP]], ['That changed everything for me.', [PT]],
  ['Customers queue outside before sunrise.', []], ['Come and taste the difference yourself.', []], ["Sam's car is red.", []]
].filter(([s, want]) => found(s).join() !== want.sort().join()).map(([s]) => `${s} -> ${found(s)}`);
assert.deepEqual(misses, []);
const [reach] = tenses.find("I've just reached a lot of cool milestones.");
assert.deepEqual([reach.verb, reach.base, reach.tokens, reach.parts.map((p) => p.role)], ["'ve just reached", 'reach', [0, 2], ['aux', 'adverb', 'pp']]);
assert.deepEqual(tenses.choices(reach), { answer: 'have reached', options: ['have reached', 'reached', 'reach'] });
assert.equal(tenses.gapped("I've just reached a lot.", reach), 'I ___ just ___ a lot.');
assert.equal(tenses.choices(tenses.find('She runs a bakery.')[0]).answer, 'runs');
assert.equal(tenses.choices(tenses.find('My mom makes food.')[0]), null); // no pronoun to agree with
assert.deepEqual(tenses.locate('Have you ever seen it?', 'have seen'), [0, 3]);
assert.equal(tenses.fromPhrase('It has been a long year.', 'has been', PP, 'be').verb, 'has been');
assert.equal(tenses.fromPhrase('It has been a long year.', 'was', PT), null);

// ---- a word that is also a name every object has ----
assert.doesNotThrow(() => tenses.find('The constructor runs first.'));
assert.equal(subs.study([{ text: 'A constructor.' }], {}).words.find((w) => w.word === 'constructor').mark, 'new');

// ---- a translation timed for another cut of the video (an intro added later) goes back into place ----
{
  const starts = [12.6, 15.3, 16.9, 19.4, 21.5, 23.9, 26.0, 28.4, 31.0, 33.3];
  const english = () => starts.map((start, i) => ({ start, end: (starts[i + 1] ?? start + 2.3), translation: '' }));
  const cues = (move) => ({ events: starts.map((start, i) => ev(Math.round((start - move) * 1000), 1500, `t${i}`)) });
  const texts = starts.map((_, i) => `t${i}`);
  const credit = cues(8.5);
  credit.events.unshift(ev(0, 4000, 'translated by someone'));
  assert.deepEqual(subs.addTranslation(english(), credit).map((l) => l.translation), texts, 'the translator\'s name is not part of the first sentence');
  assert.deepEqual(subs.addTranslation(english(), cues(8.5)).map((l) => l.translation), texts, 'eight seconds early');
  assert.deepEqual(subs.addTranslation(english(), cues(-4)).map((l) => l.translation), texts, 'four seconds late');
  assert.deepEqual(subs.addTranslation(english(), cues(0)).map((l) => l.translation), texts, 'already in step');
  // cut differently, with no one shift that explains it: left where it is
  const loose = { events: starts.map((start, i) => ev(Math.round((start + 0.2 + (i % 4) * 0.3) * 1000), 900, `t${i}`)) };
  assert.deepEqual(subs.addTranslation(english(), loose).map((l) => l.translation), texts);
}

// ---- the translation of automatic captions is cut in other places than our sentences ----
{
  const said = (at, words) => ev(at, 6000, ...words.split(' ').map((w, i) => [i ? ` ${w}` : w, i * 400]));
  // One sentence ends and the next begins in the middle of the second chunk.
  const auto = subs.sentences({ events: [said(0, 'we went home early today.'), said(2000, 'and it is a very good way.')] });
  const chunked = subs.sentences({ events: [said(0, 'we went home'), said(1200, 'early today. and it'), said(2800, 'is a good way.')] });
  assert.equal(chunked.length, 2);
  subs.addTranslation(chunked, { events: [ev(0, 1200, 'رجعنا البيت'), ev(1200, 1600, 'بدري النهارده وهي'), ev(2800, 2000, 'طريقة كويسة')] });
  assert.deepEqual(chunked.map((l) => l.translation), ['رجعنا البيت بدري النهارده', 'وهي طريقة كويسة']);
}

// ---- song lyrics, written between notes, are lines to learn from; sound effects are not ----
{
  const song = subs.sentences({ events: [ev(1000, 2000, '[Music]'), ev(3000, 2000, '♪ Look out for yourself ♪'), ev(5200, 2000, '♪ I wake up to the sounds\nof the silence ♪'), ev(8000, 900, '♪♪'), ev(9000, 900, '(Applause)')] });
  assert.deepEqual(song.map((l) => l.text), ['Look out for yourself', 'I wake up to the sounds of the silence']);
}

// ---- written captions are shown when their words are said, not when their author put them up ----
{
  const heard = (list) => ({ events: list.map(([word, at]) => ({ tStartMs: at * 1000, segs: [{ utf8: ` ${word}`, tOffsetMs: 1 }] })) });
  const captions = (...list) => subs.sentences({ events: list.map(([at, long, text]) => ev(at * 1000, long * 1000, text)) });
  const speech = [['we', 10], ['went', 10.3], ['home.', 10.6], ['and', 11.2], ['then', 14], ['we', 14.3], ['ate', 14.6], ['some', 14.9], ['bread.', 15.2], ['nobody', 18], ['was', 18.4], ['there.', 18.7]];
  // the second caption comes up 1.5s before anyone says it, the third 1.2s after
  const lines = captions([10, 2.4, 'We went home and.'], [12.5, 3, 'Then we ate some bread.'], [19.2, 2, 'Nobody was there.']);
  subs.align(lines, heard(speech));
  assert.ok(lines[1].start >= 13.4 && lines[1].start <= 14, `shown with the speech, not before: ${lines[1].start}`);
  assert.ok(Math.abs(lines[2].start - 18) < 0.01, `never after the speech: ${lines[2].start}`);
  assert.ok(lines[0].end <= lines[1].start + 0.01 && lines[1].end > 15.2 && lines[1].end < 16.5, `ends after its last word: ${lines[1].end}`);
  assert.deepEqual(lines[1].times.map((x) => Math.round(x * 10) / 10), [14, 14.3, 14.6, 14.9, 15.2]);
  // the translation is timed like the captions, so it is still matched by them
  subs.addTranslation(lines, { events: [ev(10000, 2400, 'واحد'), ev(12500, 3000, 'اتنين'), ev(19200, 2000, 'تلاتة')] });
  assert.deepEqual(lines.map((l) => l.translation), ['واحد', 'اتنين', 'تلاتة']);

  // "and" at the end of one sentence is not the "And" that opens the next
  const two = captions([0, 2, 'Bread and butter.'], [2.5, 2, 'And jam too.']);
  subs.align(two, heard([['bread', 0.2], ['and', 0.6], ['butter', 1], ['um', 3.4], ['jam', 3.8], ['too', 4.1]]));
  assert.ok(two[1].times[0] > 2, `took the other sentence's word: ${two[1].times[0]}`);

  // a written track made for another cut of the video: seven seconds out everywhere
  const story = ['the fox ran away', 'a dog saw him go', 'they met near the river', 'nobody knew what happened next', 'the night was very cold', 'morning came at last', 'birds began to sing'];
  const late = captions(...story.map((text, i) => [20 + i * 4, 3, `${text}.`]));
  subs.align(late, heard(story.flatMap((text, i) => text.split(' ').map((word, k) => [word, 13 + i * 4 + k * 0.4]))));
  assert.deepEqual(late.map((l) => Math.round(l.start * 10) / 10), [13, 17, 21, 25, 29, 33, 37]);

  // words that are not what is said (another language, a summary) move nothing
  const other = captions([5, 2, 'Completely different sentence here.']);
  subs.align(other, heard([['the', 9], ['video', 9.5], ['says', 10]]));
  assert.deepEqual([other[0].start, other[0].end], [5, 7]);

  // a one-word automatic caption carries no offset, but it is a real time all the same
  const [one] = subs.sentences({ events: [ev(1000, 3000, ['so', 0], [' well', 300]), ev(5000, 1000, 'yes.'), ev(7000, 2000, ['then', 0], [' go', 200]), ev(9500, 900, ['on', 0], [' now', 100])] }).slice(1);
  assert.equal(one.ends[0] !== undefined, true);
  // a real word is played from just before it up to where the next one begins, and no further
  const said = subs.span(lines[1], 2);
  assert.ok(said.start >= 14.5 && said.start <= 14.6 && said.end >= 14.9 && said.end <= 14.93, JSON.stringify(said));
}

// ---- a backup brings back the level and the settings, never the keys ----
const wipe = () => { for (const k of Object.keys(store)) delete store[k]; };
wipe();
Object.assign(store, { placement: { level: 'B1' }, prefs: { goal: 30, uiLang: 'en' }, settings: { provider: 'anthropic', keys: { anthropic: 'sk-secret' } } });
const everything = JSON.parse(JSON.stringify(await words.backup()));
assert.ok(!JSON.stringify(everything).includes('sk-secret'), 'a key never leaves in a backup');
wipe();
await send({ type: 'restore', data: everything });
assert.deepEqual([store.placement, store.prefs?.goal, store.prefs?.uiLang], [{ level: 'B1' }, 30, 'en']);
Object.assign(store, { placement: { level: 'C1' }, prefs: { goal: 5 } });
await send({ type: 'restore', data: { ...everything, prefs: { goal: 30, theme: 'rose', evil: 1, retention: 'x' } } });
assert.deepEqual([store.placement.level, store.prefs], ['C1', { goal: 5, theme: 'rose' }], 'what was chosen here stays');

// ---- everything in one file, the keys among them, and all of it back on an empty browser ----
wipe();
Object.assign(store, {
  words: [{ word: 'oven', created: 1, audio: 2 }], 'audio:oven': { audio: 'data:audio/webm;base64,AAAA', from: 1, to: 2 },
  prefs: { goal: 30, lift: 0.5, slide: 0.1 }, settings: { provider: 'gemini', keys: { gemini: 'g-key', openai: 'o-key' }, models: { gemini: 'm1' }, customBase: '' },
  screenKeys: { tmdb: 't-key' }, films: { f1: { offset: 2, at: 90, seen: 5 } }, cache: { a: { meaning: 'x' } },
  said: ['oven'], 'say:oven': 'data:audio/ogg;base64,BBBB', timer: { startedAt: 1000 }
});
const whole = JSON.parse(JSON.stringify(await words.backupAll({ card: '{"look":"night"}' })));
assert.ok(['g-key', 'o-key', 't-key'].every((key) => JSON.stringify(whole).includes(key)), 'every key is in the file');
assert.deepEqual(whole.everything.page, { card: '{"look":"night"}' });
assert.ok(!JSON.stringify(await words.backup()).includes('g-key'), 'the ordinary backup still has none');
const before = structuredClone(store);
wipe();
await send({ type: 'restore', data: whole });
for (const name of ['settings', 'screenKeys', 'films', 'cache', 'said', 'say:oven', 'audio:oven']) assert.deepEqual(store[name], before[name], name);
assert.deepEqual([store.prefs.goal, store.prefs.lift, store.words.length], [30, 0.5, 1]);
assert.equal(store.timer.stoppedAt, Date.parse(whole.saved), 'a running timer comes back stopped at the time of the backup');
// what is already here is never replaced, and a file cannot send a key you have to another server
wipe();
store.settings = { provider: 'openai', keys: { openai: 'mine', custom: 'private' }, models: {}, customBase: '' };
store.screenKeys = { tmdb: 'mine-too' };
await words.restore({ ...whole, everything: { ...whole.everything, settings: { provider: 'custom', keys: { openai: 'theirs', gemini: 'g-key', custom: 'c' }, models: {}, customBase: 'https://elsewhere.example/v1' } } });
assert.deepEqual([store.settings.provider, store.settings.keys, store.settings.customBase, store.screenKeys.tmdb],
  ['openai', { openai: 'mine', custom: 'private', gemini: 'g-key' }, '', 'mine-too']);

// ---- restoring onto a day that already has something, and from an edited file ----
wipe();
store.days = { '2026-12-01': { watched: 60, saved: 5 } };
store.watch = { '2026-12-01': { aaa: { seconds: 60, title: 'a' } } };
const older = { app: 'wordtrail', words: [{ word: 'Bread' }, { word: 'bread' }], days: { '2026-12-01': { watched: 1200, saved: 2, reviewed: 3 } }, watch: { '2026-12-01': { bbb: { seconds: 600, title: 'b' } } } };
assert.equal((await words.restore(older)).words, 1, 'the same word twice in a file is one word');
assert.deepEqual(store.days['2026-12-01'], { watched: 1200, saved: 5, reviewed: 3 });
await words.restore(older);
assert.deepEqual(store.days['2026-12-01'], { watched: 1200, saved: 5, reviewed: 3 }, 'twice changes nothing');
store.days = { '2026-12-02': { watched: 900 } }; store.watch = { '2026-12-02': { aaa: { seconds: 900 } } };
await words.restore({ app: 'wordtrail', words: [], days: { '2026-12-02': { watched: 600 } }, watch: { '2026-12-02': { bbb: { seconds: 600 } } } });
assert.equal(store.days['2026-12-02'].watched, 1500, 'a video the day did not have adds its time');

// ---- a meaning already asked for reaches a word saved afterwards ----
wipe();
store.settings = { provider: 'custom', keys: {}, models: { custom: 'm' }, customBase: 'http://localhost:1/v1' };
aiReply = '{"meaning":"a place to bake"}';
await send({ type: 'card', word: 'oven', sentence: 'A hot oven.' });
await send({ type: 'saveWord', word: 'oven', sentence: 'A hot oven.' });
await send({ type: 'card', word: 'oven', sentence: 'A hot oven.' });
assert.equal(store.words[0].card?.meaning, 'a place to bake');

// ---- time added by hand counts like watching, and comes back from a backup ----
wipe();
{
  const day = words.today();
  const key = await words.addTime({ date: day, minutes: 45, kind: 'reading', title: 'a book' });
  assert.equal(store.days[day].watched, 2700);
  assert.deepEqual([store.watch[day][key].manual, store.watch[day][key].title], [{ kind: 'reading' }, 'a book']);
  assert.equal(words.streak(store.days), 1);
  const copy = JSON.parse(JSON.stringify(await words.backup()));
  await words.forgetVideo(day, key);
  assert.equal(store.days[day].watched, 0);
  wipe();
  await words.restore(copy);
  assert.deepEqual([store.days[day].watched, store.watch[day][key].manual], [2700, { kind: 'reading' }]);
  await assert.rejects(words.addTime({ date: '2999-01-01', minutes: 10, kind: 'reading' }), /past/);
  await assert.rejects(words.addTime({ date: day, minutes: 0, kind: 'reading' }), /how long/);
  await assert.rejects(words.addTime({ date: day, minutes: 10, kind: 'sleeping' }), /how long/);
  // the day card keeps it apart from videos
  const { cardData } = await import('../wordtrail/card-data.js');
  const entry = { id: key, ...store.watch[day][key] };
  const card = cardData({ key: day, date: new Date(), videos: [entry], saved: [], seconds: 2700, reviewed: 0, unlisted: 0 }, { days: store.days, prefs: { goal: 10 } });
  assert.deepEqual([card.split.study, card.split.video, card.watched[0].kind, card.watched[0].how], [45, 0, 'study', 'reading']);
}

// ---- an episode shown today is out from the first minute of the day, wherever the learner is ----
{
  const media = await import('../wordtrail/media.js');
  const Real = Date;
  globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [2026, 11, 30, 0, 30])); } };
  try {
    const found = await media.details({ source: 'tvmaze', id: '77', overview: '' }, {}, async () => ({ ok: true, status: 200, json: async () => [{ season: 1, number: 1, airdate: '2026-01-01' }, { season: 2, number: 1, airdate: '2026-12-30' }] }));
    assert.deepEqual(found.seasons, [1, 2]);
  } finally { globalThis.Date = Real; }
}

// ---- a newer word silences an older one, even one that fails to start because of it ----
{
  let decoded = 0, giveUp;
  globalThis.Audio = class { pause() { giveUp?.(new Error('AbortError')); } play() { return new Promise((_, no) => { giveUp = no; }); } };
  globalThis.speechSynthesis = { cancel() {}, getVoices: () => [] };
  globalThis.AudioContext = class { async resume() {} async decodeAudioData() { return {}; } createBufferSource() { return { playbackRate: {}, connect() {}, start: () => decoded++, stop() {} }; } };
  globalThis.chrome.runtime.sendMessage = async () => ({ ok: true, data: { audio: 'data:audio/ogg;base64,T2dnUw==' } });
  await load('src/ui.js');
  const wait = () => new Promise((r) => setTimeout(r, 20));
  WT.speak('bread'); await wait();
  WT.speak('bakery'); await wait();
  assert.equal(decoded, 0, 'the old word was played over the new one');
}

// ---- subtitle files of your own ----
{
  await load('src/subfile.js');
  const files = globalThis.WT.files;
  const srt = '\ufeff1\r\n00:00:00,500 --> 00:00:02,000\r\nSubtitles by someone www.example.com\r\n\r\n2\r\n00:00:05,000 --> 00:00:07,500\r\n<i>- What is that? [door slams]</i>\r\n- JOHN: It is a bakery.\r\n\r\n3\r\n00:00:08,000 --> 00:00:09,000\r\n(SIGHS)\r\n';
  assert.deepEqual(files.parse(srt), [{ start: 5, end: 7.5, text: 'What is that? It is a bakery.' }]);
  assert.deepEqual(files.parse('WEBVTT\n\n00:05.000 --> 00:06.200\nHello there.'), [{ start: 5, end: 6.2, text: 'Hello there.' }]);
  assert.deepEqual(files.parse('[Script Info]\nDialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\an8}Wait, stop.\\NNow!'), [{ start: 1.5, end: 3, text: 'Wait, stop. Now!' }]);
  // an Arabic file in the old Windows code page
  const old = new Uint8Array([0x31, 10, 0x30, 0x30, 0x3a, 0x30, 0x31, 0x2c, 0x30, 0x20, 0x2d, 0x2d, 0x3e, 0x20, 0x30, 0x30, 0x3a, 0x30, 0x32, 0x2c, 0x30, 10, 0xe3, 0xd1, 0xcd, 0xc8, 0xc7]);
  assert.equal(files.parse(files.decode(old.buffer))[0].text, 'مرحبا');
  assert.equal(files.language([{ text: 'What is that? I do not know.' }]), 'en');
  assert.equal(files.language([{ text: 'مرحبا يا صديقي' }]), 'ar');
  assert.equal(files.language([{ text: 'Je ne sais pas encore, mon ami.' }]), 'other');
  assert.equal(files.title('The.Matrix.1999.1080p.BluRay.x264.mkv'), 'The Matrix (1999)');
  assert.equal(files.title('Some_Show.S02E07.720p.WEB-DL.mp4'), 'Some Show S02E07');
  assert.equal(files.title('2001.A.Space.Odyssey.1968.mp4'), '2001 A Space Odyssey (1968)');
  assert.equal(files.title('lesson.mp4'), 'lesson');

  // Dialogue as films have it: uneven lengths and gaps. The same every run.
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const film = [];
  for (let at = 2; film.length < 220;) { const long = 0.8 + random() * 3; film.push({ start: at, end: at + long, text: 'x' }); at += long + 0.2 + random() * 5; }
  // the other language's file: another cut (7.3 s early), a few lines split differently
  const other = film.filter((_, i) => i % 9).map((c) => ({ ...c, start: c.start - 7.3 + (random() - 0.5) * 0.2, end: c.end - 7.3 }));
  let found = files.match(film, other);
  assert.ok(Math.abs(found.offset - 7.3) <= 0.2 && found.scale === 1, JSON.stringify(found));
  found = files.match(film, film.map((c) => ({ ...c, start: c.start * 25 / 23.976 + 3, end: c.end * 25 / 23.976 + 3 })));
  assert.ok(found.scale === 23.976 / 25 && Math.abs(found.offset + 3 * 23.976 / 25) <= 0.2, JSON.stringify(found));
  assert.equal(files.match(film, film.map(() => ({ start: random() * 900, end: 901, text: 'y' }))), null, 'two unrelated files were matched');

  // listening: voices start where the captions should be, under noise, music swells and missed lines
  const hear = (cues, from, to, shift, rate = 1) => {
    const speech = cues.filter((_, i) => i % 7); // some captions have no voice loud enough to hear
    const out = [];
    for (let t = from; t < to; t += 0.1) {
      const said = speech.some((c) => t >= c.start * rate + shift && t < c.end * rate + shift);
      out.push({ t, v: -55 + (said ? 14 : 0) + random() * 14 + (Math.floor(t / 40) % 2 ? 9 : 0) });
    }
    return out;
  };
  found = files.fromSound(film, hear(film, 100, 190, 4.6));
  assert.ok(found && Math.abs(found.offset - 4.6) <= 0.3, `heard ${JSON.stringify(found)}`);
  found = files.fromSound(film, hear(film, 30, 330, -12, 25 / 23.976));
  assert.ok(found && found.scale === 25 / 23.976 && Math.abs(found.offset + 12) <= 0.5, `heard ${JSON.stringify(found)}`);
  assert.equal(files.fromSound(film, hear([], 100, 220, 0)), null, 'noise was taken for speech');
  assert.equal(files.fromSound(film, hear(film, 100, 130, 4.6)), null, 'too little to be sure');
}

// ---- common phrases ----
await load('data/chunks.js');
await load('src/chunks.js');
const { chunks } = globalThis.WT;
const phrases = (text) => chunks.find(text.split(' ')).map((h) => h.chunk.phrase);
assert.ok(chunks.all().length > 250);
assert.equal(new Set(chunks.all().map((c) => c.phrase)).size, chunks.all().length, 'no phrase twice');
assert.ok(chunks.all().every((c) => subs.LEVELS.includes(c.level) && c.meaning && c.arabic), 'every phrase has a level and both meanings');
assert.deepEqual(phrases('I am looking forward to it.'), ['look forward to']);
assert.deepEqual(phrases('She picked it up.'), ['pick up']);
assert.deepEqual(phrases('He made up his mind.'), ["make up one's mind"]);
assert.deepEqual(phrases('She runs a small bakery downtown.'), []);
assert.equal(chunks.lookup('looking forward to')?.phrase, 'look forward to');
assert.equal(chunks.lookup('I am looking forward to it'), null);

// ---- the dictionary: both services read into one shape ----
const dictionary = await load('dictionary.js');
const tidy = dictionary.tidy({ word: 'decide', entries: [{ partOfSpeech: 'verb', language: { code: 'en' }, pronunciations: [{ text: '/dɪˈsaɪd/' }],
  forms: [{ word: 'decides', tags: ['present', 'singular', 'third-person'] }, { word: 'decided', tags: ['past'] }, { word: 'en-conj', tags: ['inflection-template'] }],
  senses: [{ definition: 'To choose.', examples: ['I decided.'], synonyms: ['choose'] }] }] });
assert.equal(tidy.entries[0].pos, 'verb');
assert.equal(tidy.entries[0].senses[0].definition, 'To choose.');
assert.equal(tidy.entries[0].forms.past, 'decided');
assert.ok(!JSON.stringify(tidy).includes('en-conj'), 'table names are not word forms');
const second = dictionary.tidy([{ word: 'oven', phonetic: '/ˈʌvən/', meanings: [{ partOfSpeech: 'noun', definitions: [{ definition: 'A hot box.' }] }] }]);
assert.deepEqual([second.entries[0].pos, second.entries[0].senses[0].definition], ['noun', 'A hot box.']);
assert.ok(dictionary.askable('go') && dictionary.askable("don't") && !dictionary.askable('<script>') && !dictionary.askable('a'.repeat(80)));

// ---- versions ----
const { newer } = await load('update.js');
assert.ok(newer('1.18.0', '1.17.9') && newer('v2.0', '1.99.99') && newer('1.10.0', '1.9.0'));
assert.ok(!newer('1.18.0', '1.18.0') && !newer('1.18', '1.18.0') && !newer('', '1.0.0'));

// ---- listen first, typed answers, a forgiving queue and one's own words ----
for (const [a, b] of [["I'm gonna go now", 'I am going to go now'], ['We want to see', 'we wanna see'], ["Don't stop, they're here.", 'do not stop they are here'], ['I have 5 cats', 'i have five cats'], ["It's OK", 'it is okay'], ["I can't.", 'I cannot']]) {
  const r = subs.compare(a, b);
  assert.ok(r.hits === r.total && !r.extra, `${a} / ${b}`);
}
assert.equal(subs.compare('house', 'the big house').extra, 2);
assert.equal(subs.compare('ship', 'sheep').hits, 0);
const NOW = Date.now();
const waiting = (word, state, due) => ({ word, sentence: '', cards: { meaning: { ...sch.newCard(NOW), state, due } } });
const onlyMeaning = { newPerDay: 2, reviewsPerDay: 200, cloze: false, listening: false };
const piled = [waiting('rare', 0, NOW), waiting('easy', 0, NOW), waiting('mid', 0, NOW)];
const order = { rare: 6, easy: 1, mid: 3 };
assert.deepEqual(sch.queue(piled, [], onlyMeaning, NOW, (w) => order[w.word]).items.map((i) => i.word), ['easy', 'mid'], 'the commonest new words first');
const late = Array.from({ length: sch.BACKLOG }, (_, i) => waiting(`late${i}`, 2, NOW - 3 * DAY));
const held = sch.queue([...late, ...piled], [], onlyMeaning, NOW);
assert.deepEqual([held.counts.new, held.counts.review, held.held], [0, sch.BACKLOG, 2], 'no new cards on top of a backlog');
assert.equal(sch.queue([...late.slice(1), ...piled], [], onlyMeaning, NOW).counts.new, 2);

for (const k of Object.keys(store)) delete store[k];
await words.saveWord({ word: 'oven', sentence: 'The oven is hot.', card: { meaning: 'wrong', definition: 'a box', ipa: 'x' } });
await words.editWord({ word: 'Oven', meaning: '  فرن ', memo: 'the one in the bakery' });
const oven = async () => (await words.words())[0];
await words.setCard('oven', { meaning: 'from the AI', definition: 'a hot box' });
assert.deepEqual([(await oven()).card.meaning, (await oven()).card.definition, (await oven()).memo], ['فرن', 'a hot box', 'the one in the bakery'], 'what the learner wrote stays');
await words.saveWord({ word: 'oven', card: { meaning: 'saved again' } });
assert.equal((await oven()).card.meaning, 'فرن');
const mineOnly = await words.backup();
for (const k of Object.keys(store)) delete store[k];
await words.restore(JSON.parse(JSON.stringify(mineOnly)));
assert.deepEqual([(await oven()).card.meaning, (await oven()).memo, (await oven()).edited], ['فرن', 'the one in the bakery', ['meaning']]);
await words.editWord({ word: 'oven', memo: '  ' });
assert.equal((await oven()).memo, undefined);

console.log('All logic checks passed');
