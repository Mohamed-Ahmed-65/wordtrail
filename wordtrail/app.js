// The WordTrail webpage: live numbers, flashcard review, saved words, writing help and settings.
import { PROVIDERS } from './providers.js';
import * as store from './words.js';
import { TYPES, RATINGS, STATE, queue, preview, summary, interval } from './scheduler.js';
import { historyPage, heatmap, ring } from './history.js';
import { levelPage } from './level.js';
import { screenPage } from './screen.js';
import { openAddTime, timerMinutes } from './addtime.js';

const WT = globalThis.WT;
const { el, send, t, subs, speak } = WT;
const $main = document.getElementById('main');
const $nav = document.getElementById('nav');
const PAGES = ['home', 'review', 'level', 'history', 'screen', 'words', 'writing', 'settings'];

let prefs = null;
let page = 'home';
let drawing = 0; // a slow draw must not paint over a newer one

const dark = matchMedia('(prefers-color-scheme: dark)');
function theme() {
  document.documentElement.classList.toggle('dark', WT.isDark(prefs?.appearance, dark.matches));
}

const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn ${kind}`, textContent: text, onclick });
const panel = (title, ...content) => el('section', { className: 'panel' }, title ? el('h2', { textContent: title }) : null, ...content);
const units = () => ({ m: t('uM'), h: t('uH'), d: t('uD'), mo: t('uMo'), y: t('uY') });

async function loadPrefs() {
  prefs = (await send({ type: 'state' })).prefs;
  WT.setLang(prefs.uiLang);
  subs.setLevel(prefs.level);
  WT.setVoice(prefs.voice);
  WT.ask.setLearner(prefs);
  WT.paint(prefs.theme);
  theme();
  document.documentElement.lang = WT.lang();
  document.documentElement.dir = WT.dir();
}

const data = async () => {
  const [words, log, marks, days, watch, placement, focus, timer] = await Promise.all([store.words(), store.log(), store.marks(), store.days(), store.watch(), store.placement(), store.focus(), store.timer()]);
  return { words, log, marks, days, watch, placement, focus, timer, prefs };
};

function drawNav(due) {
  $nav.replaceChildren(
    el('a', { className: 'logo', href: '#home' }, WT.icon('trail'), 'WordTrail'),
    ...PAGES.map((name) => el('a', { href: `#${name}`, className: page === name ? 'on' : '' },
      t(name === 'words' ? 'myWords' : name === 'writing' ? 'write' : name === 'level' ? 'myLevel' : name),
      name === 'review' && due ? el('b', { textContent: due }) : null)),
    // A question of your own, from any page, with your level and the words you are on.
    WT.ask.button(async () => ({ kind: 'free', words: (await store.words()).filter((w) => !w.chunk).slice(-25).map((w) => w.word) }), { label: true }));
}

// ---- home: the live numbers ----

function bars(values, labels, tone = '') {
  const top = Math.max(1, ...values);
  const every = values.length > 20 ? 5 : 1; // a month of dates side by side runs together
  return el('div', { className: `bars ${tone}`, dir: 'ltr' }, values.map((value, i) => {
    const bar = el('i');
    bar.style.height = `${Math.round((100 * value) / top)}%`;
    return el('div', { title: `${labels[i]}: ${value}` }, el('span', { textContent: value || '' }), bar, el('small', { textContent: (values.length - 1 - i) % every ? '\u00a0' : labels[i] }));
  }));
}

const noon = (offset = 0) => {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
};

async function home() {
  const { words, log, marks, days, timer } = await data();
  const stats = summary(words, log, prefs);
  const due = queue(words, log, prefs).total;
  const todayStats = days[store.today()] || {};
  const known = Object.values(marks).filter((m) => m === 'known').length;
  const hours = Object.values(days).reduce((sum, d) => sum + (d.watched || 0), 0) / 3600;
  const tile = (value, label) => el('div', { className: 'tile' }, el('strong', { textContent: value }), el('span', { textContent: label }));
  const stat = (value, label, kind = '') => el('div', { className: `stat ${kind}` }, el('strong', { textContent: value }), el('span', { textContent: label }));
  const minutes = (todayStats.watched || 0) / 60;
  const dayLabel = (offset) => String(noon(offset).getDate());
  const stateNames = { new: 'qNew', learning: 'qLearning', young: 'young', mature: 'mature' };
  const totalCards = Object.values(stats.states).reduce((a, b) => a + b, 0);

  return [
    el('header', { className: 'hero' },
      el('div', {}, el('h1', {}, WT.icon('flame'), `${store.streak(days)} ${t('streak')}`),
        el('span', { className: 'live' }, el('i'), t('live')))),
    prefs.tested ? null : el('section', { className: 'panel invite' }, el('p', { textContent: t('inviteTest') }), el('a', { className: 'btn primary', href: '#level/test', textContent: t('takeTest') })),
    el('section', { className: 'panel today' },
      el('h2', { textContent: t('scToday') }),
      el('div', { className: 'now' }, ring(minutes, prefs.goal),
        el('div', { className: 'figures' },
          stat(due, t('dueNow'), due ? 'gold' : ''),
          stat(todayStats.reviewed || 0, t('statReviews')),
          stat(todayStats.saved || 0, t('statWords')))),
      el('p', { className: 'muted', textContent: minutes >= prefs.goal ? t('goalMet') : t('goalLeft', { n: Math.max(1, Math.ceil(prefs.goal - minutes)) }) }),
      el('div', { className: 'row actions' },
        due ? el('a', { className: 'btn primary big', href: '#review', textContent: `${t('startReview')} (${due})` }) : null,
        button(timer ? t(timer.stoppedAt ? 'atWaiting' : 'atTimer', { n: timerMinutes(timer) }) : t('addTime'), () => openAddTime(), `big add-time ${due ? '' : 'primary'}`),
        el('a', { className: 'btn big', href: '#history/today/card', textContent: t('todayCard') }),
        due ? null : el('span', { className: 'muted', textContent: t('nothingDue') }))),
    el('h2', { className: 'section', textContent: t('allTime') }),
    el('div', { className: 'tiles' },
      tile(words.length, t('total')),
      tile(known, t('knownTotal')),
      tile(stats.retention === null ? '—' : `${stats.retention}%`, t('retentionStat')),
      tile(hours.toFixed(1), t('watchedTotal'))),
    panel(t('cardsByState'), totalCards
      ? el('div', {},
        el('div', { className: 'stack' }, Object.entries(stats.states).map(([name, n]) => {
          const part = el('i', { 'data-state': name, title: `${t(stateNames[name])}: ${n}` });
          part.style.flexGrow = n;
          return n ? part : null;
        })),
        el('ul', { className: 'legend' }, Object.entries(stats.states).map(([name, n]) =>
          el('li', { 'data-state': name }, el('i'), `${t(stateNames[name])} ${n}`))))
      : el('p', { className: 'muted', textContent: t('noWords') })),
    el('div', { className: 'two' },
      panel(t('reviews30'), bars(stats.history, stats.history.map((_, i) => dayLabel(i - 29)))),
      panel(t('forecast14'), bars(stats.forecast, stats.forecast.map((_, i) => dayLabel(i)), 'gold'))),
    panel(t('yearMap'), heatmap(days, '', (key) => { location.hash = `#history/${key}`; }))
  ];
}

// ---- review ----

let current = null; // { entry, type, flipped }
let done = 0;

const arabic = () => prefs.help !== 'en';

let audioContext = null;
let playingNow = null;
// The sound saved from the video; the computer voice when there is none yet.
async function hear(entry, whole = false) {
  const clip = entry.audio ? await store.sound(entry.word) : null;
  if (!clip) return speak(whole ? entry.sentence || entry.word : entry.word);
  audioContext ||= new AudioContext();
  audioContext.resume();
  const buffer = await audioContext.decodeAudioData(await (await fetch(clip.audio)).arrayBuffer());
  playingNow?.stop();
  playingNow = audioContext.createBufferSource();
  playingNow.buffer = buffer;
  playingNow.connect(audioContext.destination);
  const from = whole ? 0 : Math.min(clip.from, buffer.duration);
  const to = whole || !(clip.to > from) ? buffer.duration : Math.min(clip.to, buffer.duration);
  playingNow.start(0, from, to - from);
}

// A card still without sound opens a few seconds early, so that the whole sentence plays by and gets recorded.
const watchUrl = (entry) => (entry.audio ? entry.url : entry.url.replace(/([?&]t=)(\d+)s$/, (_, key, s) => `${key}${Math.max(0, s - 4)}s`));

function speaker(entry, whole = false) {
  const label = whole ? t('hearSentence') : t(entry.audio ? 'fromVideo' : entry.chunk ? 'computerVoice' : 'fromDictionary');
  return el('button', { type: 'button', className: `sound ${entry.audio ? 'real' : ''}`, title: label, 'aria-label': label, onclick: () => hear(entry, whole) }, WT.icon('sound'));
}

// The dictionary's clear pronunciation, beside the one from the video.
const dictionary = (entry) => (entry.audio && !entry.chunk
  ? el('button', { type: 'button', className: 'sound', title: t('fromDictionary'), 'aria-label': t('fromDictionary'), onclick: () => speak(entry.word) }, WT.icon('book'))
  : null);

// English only: the Arabic stays out of sight until it is asked for.
function arabicOnRequest(texts) {
  const shown = texts.filter(Boolean);
  if (arabic() || !shown.length) return null;
  const box = el('div', {}, button(t('inArabic'), () => box.replaceChildren(...shown.map((text) => el('p', { className: 'muted', dir: 'auto', textContent: text }))), 'small quiet'));
  return box;
}

function cloze(entry) {
  return entry.sentence.split(subs.WORD).map((part) =>
    (subs.normalize(part) === subs.normalize(entry.word) ? el('mark', { textContent: '_____' }) : part));
}
const highlight = (entry) => entry.sentence.split(subs.WORD).map((part) =>
  (subs.normalize(part) === subs.normalize(entry.word) ? el('mark', { textContent: part }) : part));

// The first letter of every word: enough of a cue to rebuild a chunk from memory.
const initials = (text) => text.replace(/(\p{L})([\p{L}\p{M}'’-]*)/gu, (_, first, rest) => first + '_'.repeat(rest.length));
const phraseIn = (entry, shown) => {
  const at = entry.sentence.toLowerCase().indexOf(entry.word.toLowerCase());
  if (at < 0) return [el('mark', { textContent: shown })];
  return [entry.sentence.slice(0, at), el('mark', { textContent: shown }), entry.sentence.slice(at + entry.word.length)];
};
const whole = (entry) => entry.word === entry.sentence;

// A sentence kept by the tense focus is asked about its verb.
const verbAt = (entry) => WT.tenses.locate(entry.sentence, entry.tense.verb) || [];
const verbMarked = (entry) => {
  const at = verbAt(entry);
  return entry.sentence.split(' ').flatMap((token, i) => [at.includes(i) ? el('mark', { textContent: token }) : token, ' ']);
};

function tenseFront({ entry, type }) {
  if (type === 'cloze') {
    return [el('p', { className: 'ask', textContent: t('askForm') }),
      el('p', { className: 'sentence chunk', dir: 'ltr', textContent: `${WT.tenses.gapped(entry.sentence, { tokens: verbAt(entry) })} (${entry.tense.base})` }),
      entry.translation && arabic() ? el('p', { className: 'muted', dir: 'auto', textContent: entry.translation }) : null];
  }
  return [el('p', { className: 'ask', textContent: t('askWhy') }), el('p', { className: 'sentence chunk', dir: 'ltr' }, verbMarked(entry))];
}

function chunkFront({ entry, type }) {
  if (entry.tense) return tenseFront({ entry, type });
  if (type === 'cloze') {
    return [el('p', { className: 'ask', textContent: t('askRebuild') }),
      el('p', { className: 'sentence', dir: 'ltr' }, whole(entry) ? initials(entry.word) : phraseIn(entry, initials(entry.word))),
      entry.translation && arabic() ? el('p', { className: 'muted', dir: 'auto', textContent: entry.translation }) : null];
  }
  return [el('p', { className: 'ask', textContent: t('askChunk') }),
    el('p', { className: 'sentence chunk', dir: 'ltr' }, whole(entry) ? entry.word : phraseIn(entry, entry.word))];
}

function front({ entry, type }) {
  if (type === 'listening') {
    return [el('p', { className: 'ask', textContent: t('askListening') }),
      button(t('playAgain'), () => hear(entry, true), 'big')];
  }
  if (entry.chunk) return chunkFront({ entry, type });
  if (type === 'cloze') {
    return [el('p', { className: 'ask', textContent: t('askCloze') }),
      el('p', { className: 'sentence', dir: 'ltr' }, cloze(entry)),
      entry.translation && arabic() ? el('p', { className: 'muted', dir: 'auto', textContent: entry.translation }) : null];
  }
  return [el('p', { className: 'ask', textContent: t(entry.sentence ? 'askMeaning' : 'askWord') }),
    el('h3', { className: 'word', dir: 'ltr', textContent: entry.word }),
    entry.sentence ? el('p', { className: 'sentence', dir: 'ltr' }, highlight(entry)) : null];
}

function back({ entry }) {
  const c = entry.card || {};
  const watch = entry.url ? el('a', { href: watchUrl(entry), target: '_blank', rel: 'noopener', textContent: t('watchAgain') }) : null;
  const translation = entry.translation && arabic() ? el('p', { className: 'muted', dir: 'auto', textContent: entry.translation }) : null;
  if (entry.chunk) {
    return [
      el('p', { className: 'sentence chunk', dir: 'ltr' }, entry.tense ? verbMarked(entry) : whole(entry) ? entry.word : phraseIn(entry, entry.word), ' ', speaker(entry)),
      entry.tense ? el('p', { dir: 'ltr' }, el('strong', { textContent: t(entry.tense.name) }), ` · ${t(`form_${entry.tense.name}`)}`) : null,
      entry.tense ? el('p', { className: 'meaning', dir: 'auto', textContent: t(`mean_${entry.tense.name}`) }) : null,
      c.meaning && arabic() ? el('p', { className: 'meaning', dir: 'auto', textContent: c.meaning }) : null,
      translation,
      arabicOnRequest([c.meaning, entry.translation]),
      watch,
      WT.ask.button(() => ({ kind: 'line', text: entry.word, sentence: entry.sentence }), { label: true })
    ];
  }
  const meaning = arabic() ? c.meaning : c.definition;
  return [
    el('h3', { className: 'word', dir: 'ltr' }, entry.word, ' ', speaker(entry), dictionary(entry) || ''),
    c.ipa ? el('p', { className: 'muted', dir: 'ltr', textContent: `/${c.ipa.replaceAll('/', '')}/` }) : null,
    meaning ? el('p', { className: 'meaning', dir: 'auto', textContent: meaning }) : null,
    arabic() && c.definition ? el('p', { dir: 'ltr', textContent: c.definition }) : null,
    entry.sentence ? el('p', { className: 'sentence', dir: 'ltr' }, highlight(entry), ' ', entry.audio ? speaker(entry, true) : '') : null,
    translation,
    c.example ? el('p', { className: 'muted', dir: 'auto', textContent: [c.example, arabic() && c.exampleMeaning].filter(Boolean).join(' — ') }) : null,
    arabicOnRequest([c.meaning, entry.translation, c.exampleMeaning]),
    watch,
    WT.ask.button(() => ({ kind: 'word', word: entry.word, sentence: entry.sentence }), { label: true })
  ];
}

async function rate(rating) {
  if (!current?.flipped || current.busy) return;
  current.busy = true;
  try {
    await send({ type: 'grade', word: current.entry.word, cardType: current.type, rating });
  } catch (e) {
    current.busy = false;
    return void $main.append(el('p', { className: 'error', textContent: e.message }));
  }
  done++;
  current = null;
  await draw();
}

function flip() {
  if (!current || current.flipped) return;
  current.flipped = true;
  paintCard();
}

function paintCard() {
  const box = document.getElementById('flashcard');
  if (!box || !current) return;
  if (!current.flipped) {
    box.replaceChildren(el('div', { className: 'face' }, front(current)),
      button(t('showAnswer'), flip, 'primary big'), el('p', { className: 'muted small', textContent: t('showHint') }));
    return;
  }
  const card = current.entry.cards[current.type];
  const now = Date.now();
  const next = preview(card, prefs.retention / 100, now);
  box.replaceChildren(el('div', { className: 'face' }, back(current)),
    el('div', { className: 'ratings' }, RATINGS.map((r) => el('button', { type: 'button', className: `rate r${r}`, onclick: () => rate(r) },
      el('small', { textContent: interval(next[r].due - now, units()) }), el('strong', { textContent: t(`r${r}`) })))));
}

async function review() {
  const { words, log } = await data();
  const list = queue(words, log, prefs);
  // Keep the card being looked at; only the counts change under it.
  const still = current && list.items.find((i) => i.word === current.entry.word && i.type === current.type);
  if (!still) {
    const item = list.items[0];
    current = item ? { entry: words.find((w) => w.word === item.word), type: item.type, flipped: false } : null;
    if (current?.type === 'listening') hear(current.entry, true);
  }
  const chip = (kind, label, n) => el('span', { className: `count ${kind}`, textContent: `${t(label)} ${n}` });
  const counts = el('div', { className: 'counts' }, chip('new', 'qNew', list.counts.new), chip('learning', 'qLearning', list.counts.learning), chip('review', 'qReview', list.counts.review));
  if (!current) {
    return [counts, panel(null, el('div', { className: 'finished' },
      el('h1', { textContent: words.length ? t('done') : t('noWords') }),
      done ? el('p', { textContent: t('doneCount', { n: done }) }) : null,
      el('a', { className: 'btn', href: '#home', textContent: t('home') })))];
  }
  return [counts, el('article', { className: 'flashcard', id: 'flashcard' })];
}

document.addEventListener('keydown', (event) => {
  if (page !== 'review' || !current || event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
  if ((event.code === 'Space' || event.code === 'Enter') && event.target.closest?.('button, a')) return; // it presses that
  const rating = Number(event.key);
  if (!current.flipped && (event.code === 'Space' || event.code === 'Enter')) { event.preventDefault(); flip(); }
  else if (current.flipped && RATINGS.includes(rating)) { event.preventDefault(); rate(rating); }
  else if (current.flipped && event.code === 'Space') { event.preventDefault(); rate(3); }
});

// ---- my words ----

function download(name, text, type) {
  const link = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// A leading quote stops spreadsheet apps from running a cell as a formula.
const cell = (value) => `"${String(value ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
const toCsv = (words) => '\ufeff' + [['word', 'sentence', 'translation', 'meaning', 'video'],
  ...words.map((w) => [w.word, w.sentence, w.translation, w.card?.meaning, w.url])].map((r) => r.map(cell).join(',')).join('\r\n');
const html = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\t\r\n]+/g, ' ');
// Anki's text import: front, back, tab separated.
const toAnki = (words) => ['#separator:tab', '#html:true', '#notetype:Basic', '#deck:WordTrail',
  ...words.map((w) => `<b>${html(w.word)}</b><br>${w.sentence === w.word ? '' : html(w.sentence)}\t${[w.card?.meaning, w.card?.definition, w.translation].filter(Boolean).map(html).join('<br>')}`)].join('\n');

// The backup file, out and in. What happened is said in `status`.
function backupButtons(after = () => {}) {
  const file = el('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async () => {
      try {
        const added = await send({ type: 'restore', data: JSON.parse(await file.files[0].text()) });
        status.textContent = t('restored', { n: added });
        await after();
      } catch (e) {
        status.textContent = e.message;
      }
      file.value = '';
    }
  });
  return [
    button(t('backup'), async () => download(`wordtrail-backup-${store.today()}.json`, JSON.stringify(await store.backup()), 'application/json')),
    button(t('restore'), () => file.click()), file
  ];
}

let filterText = '';
let filterState = 'all';

// Kept across redraws: a quiz half answered, or what a restore just said, must not vanish with a change elsewhere.
const status = el('p', { role: 'status', className: 'muted' });
const quizBox = el('div');
const quizButton = button(t('quiz'), takeQuiz);

async function takeQuiz() {
  quizButton.disabled = true;
  quizBox.replaceChildren(el('p', { className: 'muted', textContent: t('thinking') }));
  try {
    const questions = await send({ type: 'quiz' });
    quizBox.replaceChildren(...questions.map((q) => {
      const result = el('p', { dir: 'auto' });
      const options = q.options.map((text, i) => el('button', {
        type: 'button', className: 'option', dir: 'auto', textContent: text,
        onclick: () => {
          options.forEach((o, n) => { o.disabled = true; o.classList.toggle('right', n === q.answer); });
          options[i].classList.toggle('wrong', i !== q.answer);
          result.textContent = i === q.answer ? t('correct') : t('wrong', { a: q.options[q.answer] });
        }
      }));
      return el('div', { className: 'question' }, el('h3', { dir: 'auto', textContent: q.question }), options, result);
    }));
  } catch (e) {
    quizBox.replaceChildren(el('p', { className: 'error', textContent: e.message }));
  }
  quizButton.disabled = false;
}

async function words() {
  const { words: list } = await data();
  const table = el('ul', { className: 'wordlist' });
  quizButton.textContent = t('quiz'); // the language may have changed
  const stateOf = (w) => {
    const card = w.cards.meaning;
    if (card.state === STATE.new) return ['new', 'qNew'];
    if (card.state !== STATE.review) return ['learning', 'qLearning'];
    return card.scheduled_days >= 21 ? ['mature', 'mature'] : ['young', 'young'];
  };
  const fill = () => {
    const q = filterText.toLowerCase();
    const shown = list.filter((w) => (filterState === 'all' || stateOf(w)[0] === filterState) &&
      (!q || [w.word, w.sentence, w.card?.meaning || ''].some((s) => s.toLowerCase().includes(q))));
    table.replaceChildren(...shown.map((w) => {
      const [state, label] = stateOf(w);
      const due = w.cards.meaning.state === STATE.new ? '' : `${t('nextDue')}: ${new Date(w.cards.meaning.due).toLocaleDateString(WT.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB')}`;
      return el('li', {},
        el('div', { className: 'top' },
          el('strong', { dir: 'ltr', className: w.chunk ? 'piece' : '', textContent: w.word }),
          speaker(w),
          el('span', { className: `tag ${state}`, textContent: t(label) }),
          w.chunk ? el('span', { className: 'tag', textContent: t('chunkTag') }) : null,
          el('span', { className: 'muted small grow', textContent: due }),
          WT.ask.button(() => ({ kind: w.chunk ? 'line' : 'word', word: w.word, text: w.word, sentence: w.sentence }), { className: 'sound' }),
          button(t('delete'), () => { if (confirm(t('confirmDelete', { w: w.word }))) send({ type: 'deleteWord', word: w.word }); }, 'small danger')),
        (arabic() ? w.card?.meaning : w.card?.definition) ? el('p', { dir: 'auto', textContent: arabic() ? w.card.meaning : w.card.definition }) : null,
        w.sentence && w.sentence !== w.word ? el('p', { className: 'muted', dir: 'ltr', textContent: w.sentence }) : null,
        w.url ? el('a', { href: watchUrl(w), target: '_blank', rel: 'noopener', textContent: t('watchAgain') }) : null);
    }));
  };
  const search = el('input', { type: 'search', id: 'filter', placeholder: t('filter'), value: filterText, oninput: (e) => { filterText = e.target.value; fill(); } });
  const select = el('select', { onchange: (e) => { filterState = e.target.value; fill(); } },
    [['all', 'allStates'], ['new', 'qNew'], ['learning', 'qLearning'], ['young', 'young'], ['mature', 'mature']].map(([v, l]) => new Option(t(l), v)));
  select.value = filterState;
  fill();

  return [
    el('div', { className: 'toolbar' }, search, select),
    el('div', { className: 'toolbar quiet-row' },
      button(t('exportCsv'), () => download('wordtrail.csv', toCsv(list), 'text/csv')),
      button(t('exportAnki'), () => download('wordtrail-anki.txt', toAnki(list), 'text/plain')),
      backupButtons()),
    status,
    panel(`${t('myWords')} (${list.length})`, list.some((w) => !w.audio && w.url) ? el('p', { className: 'muted small', textContent: t('soundHint') }) : null, list.length ? table : el('p', { className: 'muted', textContent: t('noWords') })),
    list.length ? panel(null, quizButton, quizBox) : null
  ];
}

// ---- writing ----

async function writing() {
  const input = el('textarea', { rows: 6, dir: 'auto', maxLength: 4000, placeholder: t('yourText') });
  const out = el('p', { className: 'prose', dir: 'auto', role: 'status' });
  const run = (type) => async (event) => {
    const text = input.value.trim();
    if (!text) { out.textContent = t('writeFirst'); return; }
    event.target.disabled = true;
    out.textContent = t('thinking');
    try {
      out.textContent = await send({ type, text });
    } catch (e) {
      out.textContent = e.message;
    }
    event.target.disabled = false;
  };
  return [panel(t('write'), input, el('div', { className: 'row' },
    button(t('hint'), run('hint'), 'primary'), button(t('fix'), run('correct')), button(t('sayIt'), run('sayIt')),
    WT.ask.button(() => input.value.trim() && { kind: 'text', text: input.value.trim() }, { label: true, empty: 'writeFirst' })), out)];
}

// ---- settings ----

const field = (label, control) => el('label', {}, el('span', { textContent: label }), control);
const choose = (options, value, onchange) => {
  const select = el('select', { onchange: (e) => onchange(e.target.value) }, options.map(([v, l]) => new Option(l, v)));
  select.value = value;
  return select;
};
// Chrome lists its voices a moment after the page opens.
globalThis.speechSynthesis?.addEventListener('voiceschanged', () => { if (page === 'settings') draw(); });

const setPref = async (patch) => { await send({ type: 'setPrefs', patch }); await loadPrefs(); };

async function aiPanel() {
  const saved = (await chrome.storage.local.get('settings')).settings || {};
  const ai = { provider: 'anthropic', customBase: '', ...saved, keys: { ...saved.keys }, models: { ...saved.models } };
  let shown = ai.provider;
  const provider = el('select', {}, Object.entries(PROVIDERS).map(([id, p]) => new Option(p.label, id)));
  const base = el('input', { dir: 'ltr', placeholder: 'http://localhost:11434/v1', spellcheck: false, value: ai.customBase });
  const key = el('input', { type: 'password', dir: 'ltr', autocomplete: 'off', spellcheck: false });
  const model = el('input', { dir: 'ltr', spellcheck: false });
  model.setAttribute('list', 'models');
  const list = el('datalist', { id: 'models' });
  const status = el('p', { role: 'status', dir: 'auto' });
  const baseRow = field(t('server'), base);
  const show = () => {
    key.value = ai.keys[shown] || '';
    model.value = ai.models[shown] || PROVIDERS[shown].model;
    baseRow.hidden = shown !== 'custom';
    list.replaceChildren();
  };
  const keep = () => { ai.keys[shown] = key.value.trim(); ai.models[shown] = model.value.trim(); ai.customBase = base.value.trim(); };
  provider.value = shown;
  provider.addEventListener('change', () => { keep(); shown = provider.value; show(); });
  show();

  // Must run straight from a click: the browser only shows its permission prompt then.
  async function allowServer() {
    if (shown !== 'custom') return;
    let url;
    try { url = new URL(base.value.trim()); } catch { throw new Error('Enter a full server address.'); }
    const local = ['localhost', '127.0.0.1'].includes(url.hostname);
    if (url.protocol !== 'https:' && !local) throw new Error('Use an https address so your key stays private.');
    if (!await chrome.permissions.request({ origins: [`${url.protocol}//${url.hostname}/*`] })) throw new Error('Permission for that server was not granted.');
  }
  async function save() {
    await allowServer();
    keep();
    await chrome.storage.local.set({ settings: { provider: shown, keys: ai.keys, models: ai.models, customBase: ai.customBase } });
  }
  const act = (label, work, kind) => {
    const node = button(label, async () => {
      node.disabled = true;
      status.className = '';
      status.textContent = t('thinking');
      try {
        status.textContent = await work();
      } catch (e) {
        status.className = 'error';
        status.textContent = e.message;
      }
      node.disabled = false;
    }, kind);
    return node;
  };

  return panel(t('ai'), el('p', { className: 'muted', textContent: t('aiNote') }),
    field(t('provider'), provider), baseRow, field(t('key'), key), field(t('model'), model), list,
    el('div', { className: 'row' },
      act(t('save'), async () => { await save(); return t('savedOk'); }, 'primary'),
      act(t('loadModels'), async () => {
        await save();
        const models = await send({ type: 'models' });
        list.replaceChildren(...models.map((m) => new Option(m)));
        return t('loaded', { n: models.length });
      }),
      act(t('saveTest'), async () => { await save(); return t('works') + await send({ type: 'test' }); })),
    status);
}

async function settings() {
  const number = (name, min, max) => el('input', {
    type: 'number', min, max, value: prefs[name],
    onchange: (e) => {
      const value = Math.min(max, Math.max(min, Math.round(Number(e.target.value) || 0)));
      e.target.value = value;
      setPref({ [name]: value });
    }
  });
  const toggle = (name, label) => el('label', { className: 'check' },
    el('input', { type: 'checkbox', checked: prefs[name], onchange: (e) => setPref({ [name]: e.target.checked }) }), el('span', { textContent: label }));

  const ai = await aiPanel();
  const { version } = chrome.runtime.getManifest();
  return [
    panel(t('studyPrefs'),
      field(t('helpLabel'), choose([['ar', 'عربي'], ['en', 'English']], prefs.help, async (v) => { await setPref({ help: v }); draw(); })),
      field(t('native'), choose([['ar', 'العربية'], ['fr', 'Français'], ['es', 'Español'], ['tr', 'Türkçe'], ['ur', 'اردو'], ['id', 'Indonesia'], ['fa', 'فارسی'], ['de', 'Deutsch'], ['zh-Hans', '中文']], prefs.native, (v) => setPref({ native: v }))),
      field(t('level'), choose(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((l) => [l, l]), prefs.level, (v) => setPref({ level: v, tested: true }))),
      field(t('voiceLabel'), choose([['', t('voiceAuto')], ...WT.voices().map((v) => [v.name, v.name])], prefs.voice, async (v) => { await setPref({ voice: v }); speak('This is how sentences will sound.'); })),
      field(t('trMode'), choose(['off', 'hover', 'always'].map((v) => [v, t(`tr_${v}`)]), prefs.translation, (v) => setPref({ translation: v }))),
      field(t('size'), choose([['s', 'S'], ['m', 'M'], ['l', 'L']], prefs.size, (v) => setPref({ size: v }))),
      field(t('modeLabel'), choose([['watch', t('modeWatch')], ['study', t('modeStudy')], ['play', t('modePlay')]], prefs.mode, (v) => setPref({ mode: v }))),
      toggle('enabled', t('enabled')), toggle('autoCaptions', t('autoCaptions')), toggle('hoverPause', t('hoverPause')), toggle('autoHints', t('autoHints')), toggle('panel', t('showPanel'))),
    panel(t('flashcards'),
      field(t('newPerDay'), number('newPerDay', 0, 500)),
      field(t('reviewsPerDay'), number('reviewsPerDay', 0, 2000)),
      field(t('retentionPref'), number('retention', 70, 97)),
      toggle('cloze', t('clozeCards')), toggle('listening', t('listeningCards'))),
    panel(t('theme'),
      WT.swatches(prefs.theme, async (name) => { await setPref({ theme: name }); draw(); }),
      field(t('appearance'), choose(['auto', 'light', 'dark'].map((v) => [v, t(`ap_${v}`)]), prefs.appearance, async (v) => { await setPref({ appearance: v }); draw(); }))),
    ai,
    panel(t('dsTitle'), el('p', { className: 'muted', textContent: t('dsNote') }),
      el('div', { className: 'row' }, backupButtons(async () => { await loadPrefs(); await draw(); })), status,
      el('p', { className: 'muted small', textContent: t('dsHow') }),
      el('p', { className: 'muted small' }, `${t('dsVersion', { v: version })} · `,
        el('a', { href: 'https://github.com/Mohamed-Ahmed-65/wordtrail/releases/latest', target: '_blank', rel: 'noopener', textContent: t('dsUpdate') })))
  ];
}

async function welcome() {
  return [panel(null,
    el('h1', { textContent: t('welcome') }),
    el('ol', { className: 'steps' }, ['step1', 'step2', 'step3', 'step4'].map((k) => el('li', { textContent: t(k) }))),
    el('div', { className: 'row' },
      el('a', { className: 'btn primary', href: '#level/test', textContent: t('takeTest') }),
      el('a', { className: 'btn', href: 'https://www.youtube.com/', target: '_blank', rel: 'noopener', textContent: 'YouTube' }),
      el('a', { className: 'btn', href: '#settings', textContent: t('settings') })))];
}

// ---- routing and live updates ----

let address = []; // what follows the page name, like a day of the history
// A change of level or goal has to reach the word helpers before the page is drawn again.
const levelRedraw = async (reload) => { if (reload) await loadPrefs(); await draw(); };
const VIEWS = { home, review, level: async () => levelPage(await data(), address, levelRedraw), history: async () => historyPage(await data(), address.splice(0)), screen: async () => screenPage(await data()), words, writing, settings, welcome };

// `fresh` draws play their entrances; a redraw because something changed underneath stays still.
async function draw(fresh = false) {
  const mine = ++drawing;
  let content;
  let due = 0;
  try {
    content = await VIEWS[page]();
    const { words: list, log } = await data();
    due = queue(list, log, prefs).total;
  } catch (e) {
    console.warn('WordTrail page', e);
    content = panel(null, el('p', { className: 'error', role: 'alert', textContent: `${t('error')} ${e.message}` }), button(t('again'), () => draw(true), 'primary'));
  }
  if (mine !== drawing) return;
  drawNav(due);
  document.body.classList.toggle('calm', !fresh);
  $main.className = page;
  $main.replaceChildren(...[content].flat().filter(Boolean));
  if (page === 'review') paintCard();
}

function route() {
  const [next, ...rest] = location.hash.slice(1).split('/');
  page = VIEWS[next] ? next : 'home';
  address = rest;
  status.textContent = '';
  quizBox.replaceChildren();
  quizButton.disabled = false;
  if (page === 'review') { current = null; done = 0; }
  draw(true);
  if (page === 'home' && address[0] === 'add') { // asked for from the popup
    history.replaceState(null, '', '#home');
    address = [];
    openAddTime();
  }
}

dark.addEventListener('change', theme);
theme();

let pending = null;
let prefsMoved = false; // a second change within the wait must not lose the first one's news
chrome.storage.onChanged.addListener((changes) => {
  prefsMoved ||= Boolean(changes.prefs);
  clearTimeout(pending);
  pending = setTimeout(async () => {
    if (prefsMoved) { prefsMoved = false; await loadPrefs(); }
    // Never redraw over something the learner is typing or answering.
    if (page === 'home' || page === 'welcome' || page === 'history' || page === 'level' || (page === 'words' && !document.getElementById('filter')?.matches(':focus'))) draw();
    else if (page === 'review' && !current?.busy && !changes.cache) {
      await draw();
    } else {
      const { words: list, log } = await data();
      drawNav(queue(list, log, prefs).total);
    }
  }, 250);
});

addEventListener('hashchange', route);
// A card in its learning steps comes back after a few minutes.
setInterval(() => { if ((page === 'review' && !current) || page === 'home') draw(); }, 30000);
loadPrefs().then(route);
