// The WordTrail webpage: live numbers, flashcard review, saved words, writing help and settings.
import { PROVIDERS } from './providers.js';
import * as store from './words.js';
import { TYPES, RATINGS, STATE, queue, preview, summary, interval } from './scheduler.js';
import { historyPage, heatmap, ring, dateText } from './history.js';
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

let latest = null; // what the page being drawn has read, so the menu's counter need not read it all again
const data = async () => {
  const [words, log, marks, days, watch, placement, focus, timer] = await Promise.all([store.words(), store.log(), store.marks(), store.days(), store.watch(), store.placement(), store.focus(), store.timer()]);
  return (latest = { words, log, marks, days, watch, placement, focus, timer, prefs });
};

const NAV_ICONS = { home: 'home', review: 'cards', level: 'school', history: 'calendar', screen: 'film', words: 'bookmark', writing: 'pen', settings: 'gear' };
// On a phone these four stay in the bar at the bottom; the rest open from "More".
const DAILY = ['home', 'review', 'history', 'words'];

function setMore(open) {
  $nav.classList.toggle('open', open);
  $nav.querySelector('.more')?.setAttribute('aria-expanded', String(open));
}
document.addEventListener('pointerdown', (event) => { if (!$nav.contains(event.target)) setMore(false); }, true);
document.addEventListener('keydown', (event) => { if (event.code === 'Escape') setMore(false); });

let navPage = '';
function slideMark(from) {
  const on = $nav.querySelector('.on');
  if (!from?.width || !on || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const to = on.getBoundingClientRect();
  if (!to.width) return;
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  on.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transform: 'none' }],
    { duration: 340, easing: 'cubic-bezier(.16, 1, .3, 1)', pseudoElement: '::before' });
}

function drawNav(due) {
  const before = navPage && navPage !== page ? $nav.querySelector('.on')?.getBoundingClientRect() : null;
  navPage = page;
  const link = (name) => {
    const node = el('a', { href: `#${name}`, className: `go ${name}${page === name ? ' on' : ''}`, onclick: () => setMore(false) },
      WT.icon(NAV_ICONS[name]),
      el('span', { textContent: t(name === 'words' ? 'myWords' : name === 'writing' ? 'write' : name === 'level' ? 'myLevel' : name) }),
      name === 'review' && due ? el('b', { textContent: due }) : null);
    if (page === name) node.setAttribute('aria-current', 'page');
    return node;
  };
  const rest = PAGES.filter((name) => !DAILY.includes(name));
  const more = el('button', { type: 'button', className: `more${rest.includes(page) ? ' on' : ''}`, onclick: () => setMore(!$nav.classList.contains('open')) },
    WT.icon('more'), el('span', { textContent: t('more') }));
  more.setAttribute('aria-expanded', String($nav.classList.contains('open')));
  $nav.replaceChildren(
    el('a', { className: 'logo', href: '#home' }, WT.icon('trail'), 'WordTrail'),
    ...DAILY.map(link),
    el('div', { className: 'rest' }, rest.map(link),
      // A question of your own, from any page, with your level and the words you are on.
      WT.ask.button(async () => ({ kind: 'free', words: (await store.words()).filter((w) => !w.chunk).slice(-25).map((w) => w.word) }), { label: true })),
    more);
  slideMark(before);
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

let current = null; // { entry, type, flipped (answered), side, ai: { busy, text, error, setup, asking, question } }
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
      watch
    ];
  }
  const meaning = arabic() ? c.meaning : c.definition;
  return [
    el('h3', { className: 'word', dir: 'ltr' }, entry.word, ' ', speaker(entry), dictionary(entry) || ''),
    c.pos && arabic() ? el('p', { className: 'muted small', dir: 'auto', textContent: c.pos }) : null,
    c.ipa ? el('p', { className: 'muted', dir: 'ltr', textContent: `/${c.ipa.replaceAll('/', '')}/` }) : null,
    meaning ? el('p', { className: 'meaning', dir: 'auto', textContent: meaning }) : null,
    arabic() && c.definition ? el('p', { dir: 'ltr', textContent: c.definition }) : null,
    entry.sentence ? el('p', { className: 'sentence', dir: 'ltr' }, highlight(entry), ' ', entry.audio ? speaker(entry, true) : '') : null,
    translation,
    c.example ? el('p', { className: 'muted', dir: 'auto', textContent: [c.example, arabic() && c.exampleMeaning].filter(Boolean).join(' — ') }) : null,
    c.synonyms ? el('p', { className: 'extra' }, el('span', { textContent: `${t('synonyms')}: ` }), el('bdi', { textContent: c.synonyms })) : null,
    c.tip && arabic() ? el('p', { className: 'extra', dir: 'auto', textContent: c.tip }) : null,
    arabicOnRequest([c.meaning, entry.translation, c.exampleMeaning]),
    watch
  ];
}

// ---- the AI corner of a card ----

function aiCorner() {
  const card = current;
  const { entry } = card;
  const ai = (card.ai ||= {});
  const about = { word: entry.word, sentence: entry.sentence };

  // One request at a time; an answer that comes after the card has gone is dropped.
  const put = async (work) => {
    if (ai.busy) return;
    Object.assign(ai, { busy: true, text: '', error: '', setup: false });
    paintCard();
    try {
      ai.text = (await work()) || '';
    } catch (e) {
      Object.assign(ai, { error: e.message, setup: e.code === 'setup' });
    }
    ai.busy = false;
    if (current !== card) return;
    paintCard();
    setTimeout(() => card.node?.querySelector('.ai-out')?.scrollIntoView({ block: 'nearest', behavior: still() ? 'auto' : 'smooth' }), SETTLE.duration + 40);
  };
  const coach = (kind, question) => put(() => send({ type: 'coach', kind, question, ...about }));
  const explain = () => put(async () => {
    const data = await send({ type: 'card', ...about });
    card.entry = { ...card.entry, card: { ...card.entry.card, ...data } };
  });
  const chip = (label, run, extra = {}) => el('button', { type: 'button', className: 'ai-chip', textContent: t(label), disabled: Boolean(ai.busy), onclick: run, ...extra });
  const c = entry.card || {};
  const chips = entry.chunk
    ? [chip('aiRule', () => put(() => send({ type: 'grammar', sentence: entry.sentence || entry.word }))), chip('aiExamples', () => coach('example'))]
    : [c.example || c.tip || c.synonyms ? null : chip('aiExplain', explain, { className: 'ai-chip main' }), chip('aiExamples', () => coach('example')), chip('aiMemory', () => coach('memory'))];

  const input = el('input', { type: 'text', dir: 'auto', maxLength: 300, placeholder: t('aiAskHint'), 'aria-label': t('aiAskHint'), value: ai.question || '', oninput: () => { ai.question = input.value; } });
  const form = el('form', { className: 'ai-ask', hidden: !ai.asking, onsubmit: (e) => { e.preventDefault(); if (input.value.trim()) coach('ask', input.value.trim()); } },
    input, el('button', { type: 'submit', className: 'btn small', textContent: t('aiSend'), disabled: Boolean(ai.busy) }));
  const askChip = chip('aiAsk', () => { ai.asking = !ai.asking; form.hidden = !ai.asking; askChip.setAttribute('aria-expanded', String(ai.asking)); if (ai.asking) input.focus(); }, { 'aria-expanded': String(Boolean(ai.asking)) });

  let answer = null;
  if (ai.busy) answer = el('p', { className: 'muted thinking', textContent: t('thinking') });
  else if (ai.error) answer = el('div', {}, el('p', { className: 'error', dir: 'auto', textContent: ai.setup ? t('needKey') : ai.error }), ai.setup ? el('a', { className: 'btn small', href: '#settings', textContent: t('addKey') }) : null);
  else if (ai.text) answer = el('div', { className: 'ai-text' }, ai.text.split('\n').filter((line) => line.trim()).map((line) => el('p', { dir: 'auto', textContent: line })));

  return el('section', { className: 'ai', 'aria-label': t('aiTitle') },
    el('p', { className: 'ai-title', textContent: t('aiTitle') }),
    el('div', { className: 'ai-chips' }, chips, askChip),
    form,
    el('div', { className: 'ai-out', role: 'status' }, answer),
    WT.ask.button(() => (entry.chunk ? { kind: 'line', text: entry.word, sentence: entry.sentence } : { kind: 'word', ...about }), { label: true }));
}

// The card's turn has its own switch: Windows with animation effects off, often for speed, would otherwise take it away.
const still = () => !prefs.cardMotion;
const theCard = () => document.querySelector('#flashcard .fcard');

// How a weight on a spring gets there, as an easing. Under 1, damping lets it pass its place and come back.
function spring(damping) {
  const omega = 6.2 / damping;
  const wd = omega * Math.sqrt(1 - damping * damping);
  const at = (x) => 1 - Math.exp(-damping * omega * x) * (Math.cos(wd * x) + (damping * omega / wd) * Math.sin(wd * x));
  return `linear(${Array.from({ length: 40 }, (_, i) => at(i / 40).toFixed(4)).join(', ')}, 1)`;
}
const SETTLE = { duration: 420, easing: spring(.85) };
const SPRING_BACK = { duration: 460, easing: spring(.74) };
// Half way through a turn the card is off the table: nearer, darker, and throwing a longer shadow.
const LIFTED = { transform: 'perspective(1200px) rotateY(90deg) scale(1.06)', filter: 'brightness(.82)', boxShadow: '0 34px 60px -16px oklch(12% .02 170 / .6)' };
const FLAT = { transform: 'perspective(1200px) rotateY(0deg) scale(1)', filter: 'brightness(1)' };

async function rate(rating, speed = 0) {
  if (!current?.flipped || current.busy || current.turning) return;
  current.busy = true;
  try {
    await send({ type: 'grade', word: current.entry.word, cardType: current.type, rating });
  } catch (e) {
    current.busy = false;
    theCard()?.removeAttribute('style');
    return void $main.append(el('p', { className: 'error', textContent: e.message }));
  }
  done++;
  // The card leaves the pile: to the near side when it must come back, to the far side when it was known.
  const card = theCard();
  if (card && !still()) {
    const side = (rating === 1 ? 1 : -1) * (document.documentElement.dir === 'rtl' ? 1 : -1);
    await card.animate([{ transform: card.style.transform || 'none', opacity: 1 }, { transform: `translateX(${side * 70}%) rotate(${side * 9}deg)`, opacity: 0 }],
      speed > .6 ? { duration: Math.max(150, 300 - speed * 90), easing: 'cubic-bezier(.2, .6, .4, 1)', fill: 'forwards' }
        : { duration: 260, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).finished.catch(() => {});
  }
  current = null;
  await draw();
}

// Turns the card over: half way round, change what is on it, and the rest of the way.
async function flip() {
  if (!current || current.turning) return;
  const card = current;
  card.side = card.side === 'back' ? 'front' : 'back';
  card.flipped = true;
  const box = theCard();
  if (!box || still()) return paintCard();
  card.turning = true;
  const away = box.animate([FLAT, LIFTED], { duration: 230, easing: 'cubic-bezier(.45, 0, .9, .55)', fill: 'forwards' });
  await away.finished.catch(() => {});
  card.turning = false;
  if (current !== card) return;
  paintCard();
  away.cancel();
  theCard()?.animate([{ ...LIFTED, transform: 'perspective(1200px) rotateY(-90deg) scale(1.06)' }, FLAT], { duration: 560, easing: spring(.74) });
}

// What kind of question this side of the card asks, and the level of the word: its two corners.
const cardKind = ({ entry, type }) => t(entry.tense ? 'kTense' : entry.chunk ? 'kChunk' : type === 'listening' ? 'kListen' : type === 'cloze' ? 'kCloze' : 'kMeaning');
const cardLevel = ({ entry }) => entry.card?.level || (entry.chunk ? '' : subs.LEVELS[subs.levelOf(entry.word) - 1] || '');


// The card takes the room its content needs by growing to it: the answer, an explanation, a reply.
function growsWith(card, body) {
  let height = 0;
  new ResizeObserver(() => {
    if (!card.isConnected) return;
    const next = body.offsetHeight + card.offsetHeight - card.clientHeight;
    const running = card.getAnimations().find((a) => a.id === 'grow');
    const from = running ? card.offsetHeight : height;
    running?.cancel();
    height = next;
    if (from && Math.abs(from - next) > 1 && !still()) card.animate([{ height: `${from}px` }, { height: `${next}px` }], { ...SETTLE, id: 'grow' });
  }).observe(body);
}

// On a touch screen the answered card can be pushed off the pile: one way it comes back soon, the other it was known.
function swipeable(card) {
  card.addEventListener('pointerdown', (down) => {
    delete card.dataset.dragged;
    if (down.pointerType === 'mouse' || !current?.flipped || current.busy || down.target.closest('button, a, input, .ai')) return;
    const rtl = document.documentElement.dir === 'rtl';
    const which = (dx) => ((rtl ? dx > 0 : dx < 0) ? 1 : 3);
    let dx = 0;
    let speed = 0; // px per millisecond, smoothed
    let last = { x: down.clientX, at: down.timeStamp };
    const move = (e) => {
      if (e.pointerId !== down.pointerId) return;
      dx = e.clientX - down.clientX;
      const passed = e.timeStamp - last.at;
      if (passed > 0) speed = speed * .4 + ((e.clientX - last.x) / passed) * .6;
      last = { x: e.clientX, at: e.timeStamp };
      if (!card.dataset.dragged) {
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(e.clientY - down.clientY)) return;
        card.dataset.dragged = 'yes';
        card.setPointerCapture(down.pointerId);
      }
      card.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`;
      const rating = Math.abs(dx) < 90 ? 0 : which(dx);
      card.dataset.swipe = rating || '';
      card.dataset.label = rating ? t(`r${rating}`) : '';
    };
    const end = (e) => {
      if (e.pointerId !== down.pointerId) return;
      for (const [type, listener] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) card.removeEventListener(type, listener);
      if (!card.dataset.dragged) return;
      // Where it would end up if it were left to slide.
      const going = e.timeStamp - last.at > 80 ? 0 : speed;
      const landing = dx + going * 160;
      if (e.type === 'pointerup' && Math.sign(landing) === Math.sign(dx) && Math.abs(landing) > 90) {
        card.dataset.swipe = which(dx);
        card.dataset.label = t(`r${which(dx)}`);
        return void rate(which(dx), Math.abs(going));
      }
      card.animate([{ transform: card.style.transform }, { transform: 'none' }], SPRING_BACK);
      card.style.transform = '';
      delete card.dataset.swipe;
    };
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
  });
}

// One element for as long as the card is in hand, so that turning and growing carry on over repaints.
function newCard() {
  const body = el('div', { className: 'fbody' });
  const card = el('div', {
    // A real card turns when you touch it; its buttons, links and text keep their own job.
    onclick: (e) => {
      if (card.dataset.dragged) delete card.dataset.dragged;
      else if (!e.target.closest('button, a, input, .ai') && !String(getSelection())) flip();
    }
  }, body);
  growsWith(card, body);
  swipeable(card);
  return card;
}

const keyCap = (name) => el('kbd', { textContent: name });
const keyHelp = (...pairs) => el('p', { className: 'keys muted small' }, pairs.filter(Boolean).map(([name, label]) => el('span', {}, keyCap(name), ' ', label)));

function paintCard() {
  const box = document.getElementById('flashcard');
  if (!box || !current) return;
  const answer = current.side === 'back';
  const level = cardLevel(current);
  const typing = document.activeElement?.closest?.('.ai-ask');
  const card = (current.node ||= newCard());
  card.className = `fcard ${answer ? 'is-back' : 'is-front'}`;
  card.firstChild.replaceChildren(
    el('header', {}, el('span', { textContent: cardKind(current) }), level ? el('bdi', { textContent: level }) : null,
      current.flipped ? button(t('flipBack'), flip, 'small turn') : null),
    el('div', { className: 'face' }, answer ? back(current) : front(current)),
    answer ? aiCorner() : el('footer', {}, WT.icon('trail')));

  // What answers the card sits in one place at the bottom of the window, front and back: nothing to look for.
  let under;
  if (!current.flipped) {
    under = [
      el('button', { type: 'button', className: 'btn primary big show', onclick: flip }, t('showAnswer'), keyCap('Space')),
      keyHelp(['S', t('kbListen')])
    ];
  } else {
    const now = Date.now();
    const next = preview(current.entry.cards[current.type], prefs.retention / 100, now);
    const ai = card.querySelector('.ai-chip');
    under = [
      el('div', { className: 'ratings' }, RATINGS.map((r) => el('button', { type: 'button', className: `rate r${r}`, onclick: () => rate(r) },
        el('small', { textContent: interval(next[r].due - now, units()) }), el('strong', { textContent: t(`r${r}`) }), keyCap(String(r))))),
      keyHelp(['Space', t('r3')], ['F', t('kbTurn')], ['S', t('kbListen')], ai && ['E', ai.textContent], ai && ['A', t('aiAsk')]),
      el('p', { className: 'swipe-hint muted small', textContent: t('swipeHint') })
    ];
  }
  box.replaceChildren(el('div', { className: 'pile', 'data-under': String(Math.min(2, Math.max(0, current.left - 1))) }, card), el('div', { className: 'dock' }, under));
  if (typing) box.querySelector('.ai-ask input')?.focus();
  // A new card comes up off the pile.
  if (current.fresh) {
    current.fresh = false;
    if (!still()) card.animate([{ transform: 'translateY(22px) scale(.93)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: spring(.82) });
  }
}

async function review() {
  const { words, log } = await data();
  const list = queue(words, log, prefs);
  // Keep the card being looked at; only the counts change under it.
  const same = current && list.items.find((i) => i.word === current.entry.word && i.type === current.type);
  if (!same) {
    const item = list.items[0];
    current = item ? { entry: words.find((w) => w.word === item.word), type: item.type, flipped: false, side: 'front', fresh: true } : null;
    if (current?.type === 'listening') hear(current.entry, true);
  } else current.entry = words.find((w) => w.word === current.entry.word); // it may have just been explained
  if (current) current.left = list.items.length;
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
  if (page !== 'review' || !current) return;
  if (event.code === 'Escape' && event.target.closest?.('.ai-ask')) return void event.target.blur();
  if (event.ctrlKey || event.metaKey || event.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
  if ((event.code === 'Space' || event.code === 'Enter') && event.target.closest?.('button, a')) return; // it presses that
  if (event.code === 'KeyF') { event.preventDefault(); flip(); return; }
  const on = (selector) => document.querySelector(`#flashcard ${selector}`);
  const press = (button) => { if (button) { event.preventDefault(); button.click(); } };
  if (event.code === 'KeyS') return press(on('.face .sound'));
  if (event.code === 'KeyE') return press(on('.ai-chip'));
  if (event.code === 'KeyA') {
    const input = on('.ai-ask:not([hidden]) input');
    if (!input) return press(on('.ai-chip[aria-expanded]'));
    event.preventDefault();
    return void input.focus();
  }
  // By the key's place too: some layouts type other digits.
  const rating = Number(event.key) || Number(/^(?:Digit|Numpad)([1-4])$/.exec(event.code)?.[1]);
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

// What the app's pages keep for themselves, outside the extension's storage.
const PAGE_KEPT = ['card', 'card-day', 'card-photo'];
const pageStore = () => Object.fromEntries(PAGE_KEPT.map((key) => [key, localStorage.getItem(key)]).filter(([, value]) => value !== null));
function restorePage(theirs) {
  for (const key of PAGE_KEPT) {
    const value = theirs?.[key];
    if (typeof value !== 'string' || localStorage.getItem(key) !== null) continue;
    try {
      if (key === 'card-photo' ? value.startsWith('data:image/') : typeof JSON.parse(value) === 'object') localStorage.setItem(key, value);
    } catch (e) { console.warn('WordTrail', e); }
  }
}

// A browser's messages have a size limit and sound clips add up, so the words go across a few hundred at a time.
async function restoreFile(data) {
  if (!Array.isArray(data?.words)) return send({ type: 'restore', data }); // it will say what is wrong with it
  const part = (from) => {
    const words = data.words.slice(from, from + 400);
    const audio = Object.fromEntries(words.filter((w) => data.audio && Object.hasOwn(data.audio, w?.word)).map((w) => [w.word, data.audio[w.word]]));
    return { words, audio };
  };
  let added = await send({ type: 'restore', data: { ...data, ...part(0) } });
  for (let from = 400; from < data.words.length; from += 400) added += await send({ type: 'restore', data: { app: data.app, ...part(from) } });
  restorePage(data.everything?.page);
  return added;
}

const backupEverything = () => button(t('backupAll'), async () =>
  download(`wordtrail-everything-${store.today()}.json`, JSON.stringify(await store.backupAll(pageStore())), 'application/json'));

// The backup file, out and in. What happened is said in `status`.
function backupButtons(after = () => {}) {
  const file = el('input', {
    type: 'file', accept: '.json,application/json', hidden: true,
    onchange: async () => {
      try {
        const data = JSON.parse(await file.files[0].text());
        const added = await restoreFile(data);
        status.textContent = t(data.everything ? 'restoredAll' : 'restored', { n: added });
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

let filling = 0; // the latest filling of the word list; an older one stops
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
    const row = (w) => {
      const [state, label] = stateOf(w);
      const due = w.cards.meaning.state === STATE.new ? '' : `${t('nextDue')}: ${dateText(new Date(w.cards.meaning.due), {})}`;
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
    };
    // The first rows go in now, the rest a handful at a time, so the page never stalls on a long list.
    // Someone already far down gets them all at once, so a redraw does not move them.
    const mine = ++filling;
    let done = scrollY > 600 ? shown.length : 60;
    table.replaceChildren(...shown.slice(0, done).map(row));
    const more = () => {
      if (mine !== filling || done >= shown.length) return;
      table.append(...shown.slice(done, done += 150).map(row));
      setTimeout(more, 16);
    };
    setTimeout(more, 16);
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
      toggle('cloze', t('clozeCards')), toggle('listening', t('listeningCards')), toggle('cardMotion', t('cardMotion'))),
    panel(t('theme'),
      WT.swatches(prefs.theme, async (name) => { await setPref({ theme: name }); draw(); }),
      field(t('appearance'), choose(['auto', 'light', 'dark'].map((v) => [v, t(`ap_${v}`)]), prefs.appearance, async (v) => { await setPref({ appearance: v }); draw(); }))),
    ai,
    panel(t('dsTitle'), el('p', { className: 'muted', textContent: t('dsNote') }),
      el('div', { className: 'row' }, backupButtons(async () => { await loadPrefs(); await draw(); }), backupEverything()), status,
      el('p', { className: 'muted small', textContent: t('backupAllNote') }),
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
    latest = null;
    content = await VIEWS[page]();
    const { words: list, log } = latest || await data();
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
  setMore(false);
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
let stale = false; // something changed while this tab was out of sight
let wordsMoved = false;
document.addEventListener('visibilitychange', () => { if (!document.hidden && stale) { stale = false; wordsMoved = true; refresh({}); } });
chrome.storage.onChanged.addListener((changes) => refresh(changes));
function refresh(changes) {
  prefsMoved ||= Boolean(changes.prefs);
  wordsMoved ||= Boolean(changes.words);
  clearTimeout(pending);
  pending = setTimeout(async () => {
    if (prefsMoved) { prefsMoved = false; wordsMoved = true; await loadPrefs(); }
    // A tab nobody is looking at is brought up to date when they come back to it.
    if (document.hidden) { stale = true; return; }
    // Never redraw over something the learner is typing or answering.
    const listMoved = wordsMoved; // the list of words only changes with the words, not with watching time
    wordsMoved = false;
    if (page === 'home' || page === 'welcome' || page === 'history' || page === 'level' || (page === 'words' && listMoved && !document.getElementById('filter')?.matches(':focus'))) draw();
    else if (page === 'review' && !current?.busy && !changes.cache && !document.activeElement?.closest?.('.ai-ask')) {
      await draw();
    } else {
      const { words: list, log } = await data();
      drawNav(queue(list, log, prefs).total);
    }
  }, 250);
}

addEventListener('hashchange', route);
// A card in its learning steps comes back after a few minutes.
setInterval(() => { if (!document.hidden && ((page === 'review' && !current) || page === 'home')) draw(); }, 30000);
loadPrefs().then(route);
