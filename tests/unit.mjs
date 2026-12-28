import assert from 'node:assert/strict';
const load = (f) => import(new URL(`../wordtrail/${f}`, import.meta.url));
const store = {}; let listener; const sent = []; let aiReply = 'hello';
globalThis.chrome = {
  storage: { local: {
    get: async (k) => ({ [k]: structuredClone(store[k]) }),
    set: async (o) => { Object.assign(store, structuredClone(o)); }, setAccessLevel: () => {} } },
  runtime: { id: 'me', getURL: (p) => p, onMessage: { addListener: (f) => { listener = f; } }, onInstalled: { addListener: () => {} } },
  tabs: { query: async () => [{ id: 1 }], sendMessage: async (id, m) => sent.push(m), create: async () => {} }
};
globalThis.fetch = async (url, o) => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: aiReply } }] }) });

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
assert.equal(await words.restore(JSON.parse(JSON.stringify(saved))), 3);
assert.equal((await words.words()).find((w) => w.word === 'bakery').cards.meaning.state, 2);
assert.equal(await words.restore(saved), 0); assert.equal((await words.log()).length, 2);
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

console.log('All logic checks passed');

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
