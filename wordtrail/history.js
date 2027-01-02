// The history: a year at a glance, a week to move through, and what was watched on each day.
import * as store from './words.js';
import { openCard } from './card.js';
import { minutesOf } from './card-data.js';
import { habit, STAGES } from './habit.js';
import { openAddTime, KIND_ICONS, kindName } from './addtime.js';

const WT = globalThis.WT;
const { el, t, send, iconButton } = WT;

export const THUMBS = 'https://i.ytimg.com/vi/';
// The sharpest picture first; not every video has each size.
export const thumbs = (id) => ['maxresdefault', 'hq720', 'mqdefault'].map((size) => `${THUMBS}${encodeURIComponent(id)}/${size}.jpg`);

// A missing size still answers with a tiny grey picture, so look at what arrived.
function thumbnail(id) {
  const sources = thumbs(id);
  const image = el('img', { src: sources.shift(), alt: '', loading: 'lazy' });
  const next = () => { if (sources.length) image.src = sources.shift(); else image.classList.add('missing'); };
  image.addEventListener('error', next);
  image.addEventListener('load', () => { if (image.naturalWidth <= 120 && sources.length) next(); });
  return image;
}
function poster(source) {
  const image = el('img', { alt: '', loading: 'lazy' });
  if (source) image.src = source; else image.classList.add('missing');
  image.addEventListener('error', () => image.classList.add('missing'));
  return image;
}
export const locale = () => (WT.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB');
// Building a formatter costs far more than using one, and a year of squares needs hundreds of dates.
const formats = new Map();
export function dateText(date, options) {
  const key = locale() + JSON.stringify(options);
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale(), options));
  return formats.get(key).format(date);
}

export const atNoon = (date = new Date(), offset = 0) => {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};
const fromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const isKey = (key) => /^\d{4}-\d\d-\d\d$/.test(key || '');
// Weeks start on Saturday in Arabic and on Sunday in English.
const startOfWeek = (date) => atNoon(date, -((date.getDay() - (WT.lang() === 'ar' ? 6 : 0) + 7) % 7));
export { minutesOf };
const videoOf = (word) => word.url?.match(/[?&#]v=([\w-]+)/)?.[1] || '';

// Everything known about one day.
export function dayData(key, { days, watch, words }) {
  const totals = days[key] || {};
  const videos = Object.entries(watch[key] || {}).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.last || 0) - (a.last || 0));
  const saved = words.filter((w) => w.created && store.today(new Date(w.created)) === key);
  const listed = videos.reduce((sum, v) => sum + v.seconds, 0);
  const seconds = Math.max(totals.watched || 0, listed);
  return { key, date: fromKey(key), videos, saved, seconds, reviewed: totals.reviewed || 0, unlisted: Math.max(0, seconds - listed) };
}

// ---- the year ----

const activity = (day) => (day?.reviewed || 0) + (day?.saved || 0) * 2 + Math.round((day?.watched || 0) / 60);
const levelOf = (score) => (score === 0 ? 0 : score < 10 ? 1 : score < 25 ? 2 : score < 60 ? 3 : 4);

export function heatmap(days, selected, onPick) {
  const end = atNoon();
  const first = startOfWeek(atNoon(end, -52 * 7));
  const cells = [];
  const months = [];
  let week = 0;
  let month = -1;
  for (let date = first, i = 0; date <= end; date = atNoon(date, 1), i++) {
    week = Math.floor(i / 7);
    const key = store.today(date);
    const day = days[key] || {};
    const minutes = Math.round((day.watched || 0) / 60);
    const label = t('dayActivity', { d: dateText(date, { day: 'numeric', month: 'long', year: 'numeric' }), r: day.reviewed || 0, s: day.saved || 0, m: minutes });
    const cell = el('button', { type: 'button', className: key === selected ? 'on' : '', 'data-level': levelOf(activity(day)), 'data-day': key, title: label, 'aria-label': label, onclick: () => onPick(key) });
    cell.style.setProperty('--i', week);
    cells.push(cell);
    if (i % 7 === 0 && date.getMonth() !== month) {
      month = date.getMonth();
      const name = el('span', { textContent: dateText(date, { month: 'short' }) });
      name.style.gridColumn = `${week + 1} / span 3`;
      months.push(name);
    }
  }
  // A month that has only a column before the next one starts would print over it.
  if (months.length > 1 && parseInt(months[1].style.gridColumn, 10) - parseInt(months[0].style.gridColumn, 10) < 3) months.shift();
  const scroller = el('div', { className: 'year', dir: 'ltr' },
    el('div', { className: 'months' }, months),
    el('div', { className: 'heat' }, cells));
  requestAnimationFrame(() => { scroller.scrollLeft = scroller.scrollWidth; });
  return scroller;
}

// ---- the habit ----

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs, ...children) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
};

// The strength over the last 90 days, with a mark under every day the goal was reached.
function curve(series) {
  const shown = series.slice(-90);
  const pad = Array.from({ length: 90 - shown.length }, () => ({ strength: 0, met: false }));
  const all = [...pad, ...shown];
  const x = (i) => (i * 600) / 89;
  const y = (s) => 112 - s * 104;
  const line = all.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.strength).toFixed(1)}`).join(' ');
  return svg('svg', { viewBox: '-4 0 608 128', class: 'curve', role: 'img', 'aria-label': t('strength90'), preserveAspectRatio: 'none' },
    ...STAGES.slice(1).map((s) => svg('line', { x1: 0, x2: 600, y1: y(s), y2: y(s), class: 'mark' })),
    svg('path', { d: `${line} L600 112 L0 112 Z`, class: 'area' }),
    svg('path', { d: line, class: 'trend', pathLength: 1 }),
    ...all.map((p, i) => (p.met ? svg('rect', { x: x(i) - 2, y: 119, width: 4, height: 7, rx: 2, class: 'met' }) : '')).filter(Boolean));
}

export function ring(minutes, goal) {
  const done = Math.min(1, minutes / goal);
  const arc = svg('circle', { cx: 60, cy: 60, r: 52, class: 'arc', pathLength: 1, 'stroke-dasharray': `${done} 1` });
  if (!done) arc.style.opacity = 0;
  return el('div', { className: `ring ${done >= 1 ? 'full' : ''}` },
    svg('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, svg('circle', { cx: 60, cy: 60, r: 52, class: 'rail' }), arc),
    el('div', {}, count(Math.floor(minutes) || (minutes > 0 ? 1 : 0)), el('span', { textContent: t('ofGoalShort', { g: goal }) })));
}

function habitPanel(data, setGoal) {
  const goal = data.prefs.goal;
  const h = habit(data.days, goal);
  const names = STAGES.map((_, i) => t(`stage_${i}`));
  const figure = (value, label) => el('div', { className: 'stat' }, count(value), el('span', { textContent: label }));
  return el('section', { className: 'panel habit' },
    el('header', {}, el('h2', { textContent: t('habit') }),
      el('div', { className: 'goal' }, el('span', { textContent: t('goalLabel') }),
        el('div', { className: 'seg', role: 'group', 'aria-label': t('goalLabel') }, [5, 10, 20, 30, 60, 120].map((minutes) => el('button', {
          type: 'button', textContent: t('minShort', { n: minutes }), 'data-goal': minutes, 'aria-pressed': String(goal === minutes), onclick: () => setGoal(minutes)
        }))))),
    el('div', { className: 'now' },
      ring(h.today, goal),
      el('div', { className: 'strength' },
        el('p', { className: 'big' }, count(Math.round(h.strength * 100)), el('span', { textContent: '%' })),
        el('p', { className: 'muted small', textContent: t('strength') }),
        el('ol', { className: 'stages' }, names.map((name, i) => el('li', { className: i < h.stage ? 'past' : i === h.stage ? 'here' : '' }, el('i'), el('span', { textContent: name })))),
        el('p', { className: 'small', textContent: h.toNext ? t('toNext', { s: names[h.stage + 1], n: h.toNext }) : t('atTop') }),
        el('p', { className: 'muted small', textContent: h.today >= goal ? t('goalMet') : t('goalLeft', { n: Math.max(1, Math.ceil(goal - h.today)) }) }))),
    el('div', { className: 'stats' }, figure(h.streak, t('goalStreak')), figure(h.best, t('bestStreak')), figure(h.month, t('last30'))),
    el('div', { dir: 'ltr' }, curve(h.series)),
    el('p', { className: 'muted small', textContent: `${t('strength90')} · ${t('habitHow')}` }));
}

// ---- the page ----

let selected = null;

// Numbers run up to their value when a day is opened.
function count(value) {
  const node = el('strong', { textContent: String(value) });
  if (!value || document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return node;
  // Until the first frame the number on the page is the real one, so whatever goes wrong never shows a false count.
  let start;
  let waited = 0;
  const step = (now) => {
    // The page is put together before it is shown: wait for the number to be on it.
    if (!node.isConnected) {
      if (start === undefined && waited++ < 120) requestAnimationFrame(step);
      return;
    }
    start ??= now; // a frame's own clock: it can read earlier than performance.now() did
    const p = Math.min(1, (now - start) / 600);
    node.textContent = String(Math.round(value * (1 - (1 - p) ** 3)));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return node;
}

const rise = (node, i) => {
  node.classList.add('rise');
  node.style.setProperty('--i', i);
  return node;
};

function videoItem(video, day, i) {
  const words = day.saved.filter((w) => !w.chunk && videoOf(w) === video.id);
  // A film of your own opens in our player; a video seen on some web page has no address kept.
  const url = video.manual?.url ? video.manual.url : video.from
    ? `${chrome.runtime.getURL('player.html')}#v=${encodeURIComponent(video.id)}&t=${video.at || 0}s`
    : `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}${video.at > 5 ? `&t=${video.at}s` : ''}`;
  const still = (video.manual && !video.manual.url) || video.from === 'page';
  const link = (className, ...content) => el('a', { className, href: url, target: '_blank', rel: 'noopener' }, ...content);
  const share = el('i');
  share.style.width = `${Math.max(3, Math.round((100 * video.seconds) / Math.max(1, day.seconds)))}%`;
  const image = video.manual?.poster ? poster(video.manual.poster) : video.manual ? WT.icon(KIND_ICONS[video.manual.kind] || 'plus') : video.from ? WT.icon('film') : video.media ? poster(video.media.poster) : thumbnail(video.id);
  const minutes = el('span', { textContent: t('minShort', { n: minutesOf(video.seconds) }) });
  const title = video.title || (video.manual ? kindName(video.manual.kind) : t('videoUntitled'));
  const label = () => el('span', { dir: 'auto', textContent: title });
  // Removing asks twice: the first press only arms the button.
  const forget = iconButton('close', t('forget'), () => {
    if (!forget.classList.contains('armed')) {
      forget.classList.add('armed');
      forget.textContent = t('forgetSure');
      setTimeout(() => { forget.classList.remove('armed'); forget.replaceChildren(WT.icon('close')); }, 3000);
      return;
    }
    send({ type: 'forgetVideo', date: day.key, video: video.id }).catch((e) => console.warn(e));
  }, { className: 'ib forget' });
  return rise(el('li', {},
    // A film or an episode has a poster, and what was added by hand has its kind: neither has a page to open.
    still
      ? el('span', { className: 'thumb kind' }, image, minutes)
      : video.media
        ? el('span', { className: 'thumb poster' }, image, minutes)
        : link(video.manual ? (video.manual.poster ? 'thumb cover' : 'thumb kind') : video.from ? 'thumb kind' : 'thumb', image, minutes),
    el('div', { className: 'about' },
      still
        ? el('span', { className: 'name' }, label())
        : video.media
          ? el('a', { className: 'name', href: '#screen' }, label())
          : link('name', label()),
      video.manual && video.title ? el('small', { textContent: kindName(video.manual.kind) }) : null,
      video.channel ? el('small', { dir: 'auto', textContent: video.channel }) : null,
      el('div', { className: 'share-bar' }, share),
      words.length ? el('div', { className: 'chips', dir: 'ltr' }, words.map((w) => el('span', { textContent: w.word }))) : null),
    forget), i);
}

// What was counted before Arabic videos stopped being: theirs to remove, all days at once, names shown first.
const arabicCounted = (data) => Object.entries(data.watch).flatMap(([date, videos]) => Object.entries(videos)
  .filter(([, v]) => !v.manual && !v.from && !v.media && /\p{Script=Arabic}/u.test(`${v.title || ''} ${v.channel || ''}`))
  .map(([id, v]) => ({ date, id, title: v.title || id })));

function arabicLeft(data) {
  const found = arabicCounted(data);
  if (!found.length) return null;
  const names = [...new Set(found.map((v) => v.title))];
  const button = el('button', {
    type: 'button', className: 'btn small', textContent: t('arRemove'),
    onclick: async () => {
      const list = [...names.slice(0, 8).map((name) => `• ${name.slice(0, 60)}`), ...(names.length > 8 ? ['…'] : [])].join('\n');
      if (!confirm(t('arAsk', { list }))) return;
      button.disabled = true;
      try {
        for (const v of found) await send({ type: 'forgetVideo', date: v.date, video: v.id });
      } catch (e) {
        console.warn(e);
        button.disabled = false;
      }
    }
  });
  return el('p', { className: 'arabic-left' }, el('span', { textContent: t('arLeft', { n: names.length }) }), button);
}

function dayPanel(data, key, go) {
  const day = dayData(key, data);
  const today = store.today();
  const empty = !day.videos.length && !day.saved.length && !day.seconds && !day.reviewed;
  const listed = new Set(day.videos.map((v) => v.id));
  const others = day.saved.filter((w) => !w.chunk && !listed.has(videoOf(w)));
  const stat = (value, label, i) => rise(el('div', { className: 'stat' }, count(value), el('span', { textContent: label })), i);

  return el('section', { className: 'panel day' },
    el('header', {},
      iconButton('older', t('prevDay'), () => go(store.today(atNoon(day.date, -1))), { className: 'ib flip' }),
      el('div', {},
        el('h2', { textContent: dateText(day.date, { weekday: 'long', day: 'numeric', month: 'long' }) }),
        key === today ? el('small', { textContent: t('today') }) : null),
      Object.assign(iconButton('newer', t('nextDay'), () => go(store.today(atNoon(day.date, 1))), { className: 'ib flip' }), { disabled: key >= today }),
      el('button', { type: 'button', className: `btn ${empty ? 'primary' : ''} add-time`, textContent: t('addTime'), onclick: () => openAddTime(key) }),
      empty ? null : el('button', { type: 'button', className: 'btn primary make', textContent: t('makeCard'), onclick: () => openCard(day, data) })),
    arabicLeft(data),
    empty
      ? el('p', { className: 'muted empty', textContent: t(key === today ? 'todayEmpty' : 'dayEmpty') })
      : [
        el('div', { className: 'stats' },
          stat(minutesOf(day.seconds), t('statMinutes'), 0),
          stat(day.videos.filter((v) => !v.manual).length, t('statVideos'), 1),
          stat(day.saved.length, t('statWords'), 2),
          stat(day.reviewed, t('statReviews'), 3)),
        day.videos.length ? el('ul', { className: 'videos' }, day.videos.map((v, i) => videoItem(v, day, i + 2))) : null,
        others.length ? el('div', { className: 'others' }, el('h3', { textContent: t('otherWords') }),
          el('div', { className: 'chips', dir: 'ltr' }, others.map((w) => el('span', { textContent: w.word })))) : null,
        day.unlisted >= 60 ? el('p', { className: 'muted small', textContent: t('unlisted', { n: minutesOf(day.unlisted) }) }) : null
      ].flat());
}

function weekStrip(data, key, go) {
  const start = startOfWeek(fromKey(key));
  const today = store.today();
  const all = Array.from({ length: 7 }, (_, i) => dayData(store.today(atNoon(start, i)), data));
  const top = Math.max(60, ...all.map((d) => d.seconds));
  const jump = (offset) => {
    const target = store.today(atNoon(fromKey(key), offset));
    go(target > today ? today : target);
  };
  return el('div', { className: 'week' },
    iconButton('older', t('prevWeek'), () => jump(-7), { className: 'ib flip' }),
    all.map((day, i) => {
      const bar = el('i');
      bar.style.height = `${Math.round((100 * day.seconds) / top)}%`;
      const chip = el('button', {
        type: 'button', className: `chip ${day.key === key ? 'on' : ''}`, disabled: day.key > today,
        'aria-pressed': String(day.key === key), 'data-day': day.key, onclick: () => go(day.key)
      },
      el('small', { textContent: dateText(day.date, { weekday: 'short' }) }),
      el('b', { textContent: String(day.date.getDate()) }),
      el('span', { className: 'column' }, bar),
      el('small', { textContent: day.seconds ? t('minShort', { n: minutesOf(day.seconds) }) : '·' }));
      chip.style.setProperty('--i', i);
      return chip;
    }),
    Object.assign(iconButton('newer', t('nextWeek'), () => jump(7), { className: 'ib flip' }), { disabled: store.today(atNoon(start, 7)) > today }));
}

// `address` is what follows #history: a day (or "today"), and "card" to open its card at once.
export function historyPage(data, [day, action] = []) {
  if (isKey(day)) selected = day;
  else if (day === 'today' || !selected) selected = store.today();

  const active = Object.entries(data.days).filter(([key, d]) => key >= store.today(atNoon(new Date(), -365)) && activity(d));
  const yearMinutes = Math.round(active.reduce((sum, [, d]) => sum + (d.watched || 0), 0) / 60);
  const weekBox = el('div');
  const dayBox = el('div');
  const habitBox = el('div');
  let year;
  const setGoal = async (goal) => {
    data.prefs.goal = goal;
    document.body.classList.remove('calm');
    habitBox.replaceChildren(habitPanel(data, setGoal));
    await send({ type: 'setPrefs', patch: { goal } }).catch((e) => console.warn(e));
  };
  habitBox.replaceChildren(habitPanel(data, setGoal));

  const go = (key) => {
    selected = key;
    document.body.classList.remove('calm');
    year.querySelector('button.on')?.classList.remove('on');
    year.querySelector(`button[data-day="${key}"]`)?.classList.add('on');
    weekBox.replaceChildren(weekStrip(data, key, go));
    dayBox.replaceChildren(dayPanel(data, key, go));
    window.history.replaceState(null, '', `#history/${key}`);
  };
  // The day is above the year, so choosing a square brings it into view.
  year = heatmap(data.days, selected, (key) => {
    go(key);
    weekBox.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  weekBox.replaceChildren(weekStrip(data, selected, go));
  dayBox.replaceChildren(dayPanel(data, selected, go));
  if (action === 'card') {
    window.history.replaceState(null, '', `#history/${selected}`);
    openCard(dayData(selected, data), data);
  }

  return [
    el('header', { className: 'hero' },
      el('h1', { textContent: t('history') }),
      el('button', { type: 'button', className: 'btn primary', textContent: t('todayCard'), onclick: () => { go(store.today()); openCard(dayData(store.today(), data), data); } })),
    habitBox,
    weekBox,
    dayBox,
    el('section', { className: 'panel' },
      el('h2', { textContent: t('yourYear') }),
      el('p', { className: 'muted small', textContent: t('yearMinutes', { m: yearMinutes, d: active.length }) }),
      year)
  ];
}
