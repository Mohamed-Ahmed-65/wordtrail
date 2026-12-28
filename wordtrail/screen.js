// Films and series: find one, pick what you watched, and its time joins your day.
import * as media from './media.js';
import * as store from './words.js';
import { atNoon, dateText } from './history.js';

const WT = globalThis.WT;
const { el, t, send, icon, iconButton } = WT;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.16, 1, .3, 1)';

// What the page is showing. It outlives a redraw, so a change of theme or language keeps your place.
const state = { query: '', kind: 'all', results: null, problem: null, needFilmKey: false, busy: false, keys: {}, watch: {}, open: null, sources: false, date: 'today', other: '' };
let root = null;
let stage = null;
let asked = 0; // a slow search must not paint over a newer one

const hm = (minutes) => (minutes >= 60 ? t('scHm', { h: Math.floor(minutes / 60), m: minutes % 60 }) : t('scM', { m: minutes }));
const code = (season, number) => `S${season} E${number}`;
// Arabic counts one, two, a few and many differently.
const episodeCount = (n) => t(n === 1 ? 'scEpisode1' : n === 2 ? 'scEpisode2' : n <= 10 ? 'scEpisodesFew' : 'scEpisodes', { n });
const dayOf = () => (state.date === 'today' ? store.today() : state.date === 'yesterday' ? store.today(atNoon(new Date(), -1)) : state.other || store.today());
const sourceName = (id) => media.SOURCES.find((s) => s.id === id)?.name || id;
const errorText = (problem) => t(`scErr_${['key', 'limit'].includes(problem.code) ? problem.code : 'network'}`, { s: sourceName(problem.source) });

// The page changes shape as one piece: the chosen poster travels to its new place.
function move(render) {
  if (document.startViewTransition && !reduced()) return document.startViewTransition(render).finished.catch(() => {});
  render();
  return Promise.resolve();
}

function art(source, title) {
  const box = el('span', { className: 'art' }, el('span', { className: 'noart', dir: 'auto', textContent: title }));
  if (source) {
    const image = el('img', { src: source, alt: '', loading: 'lazy' });
    image.addEventListener('load', () => box.classList.add('loaded'));
    image.addEventListener('error', () => image.remove());
    box.append(image);
  }
  return box;
}

const enter = (node, i) => { node.classList.add('rise'); node.style.setProperty('--i', Math.min(i, 12)); return node; };

// ---- finding ----

async function find() {
  const query = state.query.trim();
  const mine = ++asked;
  if (query.length < 2) { Object.assign(state, { results: null, busy: false, problem: null, needFilmKey: false }); return paintList(); }
  state.busy = true;
  paintList();
  const found = await media.search(query, state.kind, state.keys);
  if (mine !== asked) return;
  Object.assign(state, found, { busy: false });
  paintList();
}

let typing = null;
function searchBar() {
  const input = el('input', {
    type: 'search', id: 'screen-search', value: state.query, placeholder: t('scSearch'), 'aria-label': t('scSearch'), dir: 'auto', autocomplete: 'off',
    oninput: () => { state.query = input.value; clearTimeout(typing); typing = setTimeout(find, 350); }
  });
  const kinds = el('div', { className: 'seg', role: 'group' }, [['all', 'scAll'], ['film', 'scFilms'], ['series', 'scSeries']].map(([value, label]) => el('button', {
    type: 'button', textContent: t(label), 'data-kind': value, 'aria-pressed': String(state.kind === value),
    onclick: () => {
      state.kind = value;
      kinds.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === value)));
      find();
    }
  })));
  return el('form', { className: 'findbar', onsubmit: (e) => { e.preventDefault(); clearTimeout(typing); find(); } }, input, kinds);
}

function tile(item, i) {
  const node = el('button', { type: 'button', className: 'tile-show', 'data-key': media.showKey(item), onclick: () => openItem(item, node) },
    art(item.poster, item.title),
    el('strong', { dir: 'auto', textContent: item.title }),
    el('small', { textContent: [item.year, t(item.kind === 'film' ? 'scFilm' : 'scOneSeries')].filter(Boolean).join(' · ') }));
  return enter(node, i);
}

function shelfTile(item, i) {
  const open = el('button', { type: 'button', className: 'tile-show', 'data-key': media.showKey(item), onclick: () => openItem({ ...item, year: '', overview: '' }, open) },
    art(item.poster, item.title),
    el('strong', { dir: 'auto', textContent: item.title }),
    el('small', { textContent: [hm(Math.round(item.seconds / 60)), item.kind === 'series' ? episodeCount(item.seen.size) : ''].filter(Boolean).join(' · ') }));
  const box = el('div', { className: 'shelved' }, open);
  // The usual visit: one more episode. One press adds it to today.
  if (item.kind === 'series' && item.furthest && (item.source !== 'tmdb' || state.keys.tmdb)) {
    const next = el('button', { type: 'button', className: 'next', disabled: true, textContent: '…' });
    box.append(next);
    nextEpisode(item).then((episode) => {
      if (!episode) { next.textContent = t('scCaughtUp'); return; }
      next.disabled = false;
      next.textContent = t('scNext', { e: code(episode.season, episode.number) });
      next.onclick = async () => {
        next.disabled = true;
        state.date = 'today';
        await add(item, [episode], episode.minutes, open.querySelector('.art'));
      };
    }).catch(() => next.remove());
  }
  return enter(box, i);
}

async function nextEpisode(item) {
  const info = await media.details(item, state.keys);
  const { season, number } = item.furthest;
  for (const s of info.seasons.filter((n) => n >= season)) {
    const list = await media.episodes(item, s, state.keys, info.runtime);
    const found = list.find((e) => s > season || e.number > number);
    if (found) return found.minutes ? found : null;
  }
  return null;
}

function setupNote() {
  return el('div', { className: 'note-card' },
    el('p', { textContent: t('scNeedKey') }),
    el('button', { type: 'button', className: 'btn', textContent: t('scGetKey'), onclick: showSources }));
}

// The part under the search box: results, or what you have added before.
function paintList() {
  const box = stage?.querySelector('.listing');
  if (!box || state.open) return;
  const content = [];
  if (state.busy) {
    content.push(el('div', { className: 'grid', 'aria-busy': 'true' }, Array.from({ length: 6 }, (_, i) => enter(el('div', { className: 'skeleton' }, el('span', { className: 'art' }), el('i'), el('i')), i))));
  } else if (state.results) {
    if (state.problem) content.push(el('p', { className: 'error', textContent: errorText(state.problem) }));
    if (state.needFilmKey) content.push(setupNote());
    content.push(state.results.length
      ? el('div', { className: 'grid' }, state.results.map(tile))
      : el('p', { className: 'muted', textContent: t('scNothing', { q: state.query.trim() }) }));
  } else {
    const items = media.shelf(state.watch);
    if (!state.keys.tmdb && !state.keys.omdb) content.push(setupNote());
    if (items.length) {
      const total = Math.round(items.reduce((sum, item) => sum + item.seconds, 0) / 60);
      content.push(el('h2', {}, t('scYours'), el('small', { textContent: t('scTotal', { h: hm(total), n: items.length }) })),
        el('div', { className: 'grid' }, items.map(shelfTile)));
    } else content.push(el('p', { className: 'muted lead', textContent: t('scEmpty') }));
  }
  box.replaceChildren(...content);
}

// ---- one film or series ----

async function openItem(item, from) {
  const picture = from?.querySelector('.art');
  if (picture) picture.style.viewTransitionName = 'poster';
  toast(); // what was said about the last one does not follow to this one
  state.open = { item, info: null, error: null, season: null, list: [], picked: new Map(), minutes: 0 };
  history.pushState({ screen: true }, '');
  await move(() => { if (picture) picture.style.viewTransitionName = ''; paintStage(); scrollTo(0, 0); });
  const view = state.open;
  try {
    view.info = await media.details(item, state.keys);
    if (state.open !== view) return;
    if (item.kind === 'film') view.minutes = view.info.minutes || 0;
    else {
      // Open where you left off.
      const mine = media.shelf(state.watch).find((s) => media.showKey(s) === media.showKey(item));
      const seasons = view.info.seasons;
      await showSeason(seasons.includes(mine?.furthest?.season) ? mine.furthest.season : seasons[0], true);
    }
  } catch (e) {
    view.error = { source: item.source, code: e.code };
  }
  if (state.open === view) paintDetail();
}

function closeItem() {
  if (!state.open) return;
  const key = media.showKey(state.open.item);
  toast();
  move(() => {
    state.open = null;
    paintStage();
    const picture = stage.querySelector(`[data-key="${CSS.escape(key)}"] .art`);
    if (picture) {
      picture.style.viewTransitionName = 'poster';
      setTimeout(() => { picture.style.viewTransitionName = ''; }, 600);
    }
  });
}

const addedOn = (episode) => {
  const key = media.entryKey(state.open.item, episode);
  return Object.entries(state.watch).filter(([, entries]) => entries[key]).map(([date]) => date).sort().pop();
};

async function showSeason(season, choose) {
  const view = state.open;
  if (season === undefined) return;
  view.season = season;
  view.list = await media.episodes(view.item, season, state.keys, view.info.runtime);
  if (state.open !== view) return;
  // Ready to add: the first episode after the last one you added.
  if (choose && !view.picked.size) {
    const added = view.list.filter((e) => addedOn(e));
    const next = view.list.find((e) => !addedOn(e) && (!added.length || e.number > added.at(-1).number));
    if (next) view.picked.set(`${next.season}:${next.number}`, next);
  }
}

function dateChips() {
  const label = () => (state.date === 'other' && state.other ? dateText(atNoon(new Date(`${state.other}T12:00`)), { day: 'numeric', month: 'short' }) : t('scOtherDay'));
  const picker = el('input', { type: 'date', max: store.today(), value: state.other || store.today(), 'aria-label': t('scOtherDay'), hidden: state.date !== 'other' });
  picker.addEventListener('change', () => { state.other = picker.value > store.today() ? store.today() : picker.value; other.textContent = label(); });
  const chips = [['today', t('scToday')], ['yesterday', t('scYesterday')], ['other', label()]].map(([value, text]) => el('button', {
    type: 'button', textContent: text, 'data-date': value, 'aria-pressed': String(state.date === value),
    onclick: () => {
      state.date = value;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.date === value)));
      picker.hidden = value !== 'other';
      if (value === 'other') { state.other ||= picker.value; other.textContent = label(); picker.showPicker?.(); }
    }
  }));
  const other = chips[2];
  return el('div', { className: 'when' }, el('div', { className: 'seg' }, chips), picker);
}

// The bar that stays at the foot: what will be added, when, and the one button that does it.
function addBar() {
  const view = state.open;
  const film = view.item.kind === 'film';
  const picked = [...view.picked.values()].sort(media.later);
  const total = film ? view.minutes : picked.reduce((sum, e) => sum + (e.minutes || view.minutes || 0), 0);
  const summary = film ? (total ? hm(total) : t('scNoRuntime'))
    : picked.length ? `${picked.length === 1 ? code(picked[0].season, picked[0].number) : episodeCount(picked.length)} · ${hm(total)}` : t('scPick');
  const button = el('button', {
    type: 'button', className: 'btn primary big', textContent: t('scAdd'), disabled: !total,
    onclick: async () => { button.disabled = true; await add(view.item, film ? null : picked, view.minutes, stage.querySelector('.detail > .art')); }
  });
  return el('div', { className: 'addbar' }, el('strong', { className: 'sum', textContent: summary }), dateChips(), button);
}

function filmFields() {
  const view = state.open;
  const input = el('input', { type: 'number', min: 1, max: 600, value: view.minutes || '', id: 'screen-minutes', 'aria-label': t('scMinutes'), inputMode: 'numeric' });
  const set = (value) => {
    view.minutes = Math.min(600, Math.max(0, Math.round(Number(value)) || 0));
    stage.querySelector('.addbar').replaceWith(addBar());
  };
  input.addEventListener('input', () => set(input.value));
  const step = (by) => el('button', { type: 'button', className: 'ib', textContent: by > 0 ? '+' : '−', 'aria-label': `${by > 0 ? '+' : '−'}${Math.abs(by)}`, onclick: () => { input.value = Math.max(1, view.minutes + by); set(input.value); } });
  return el('div', { className: 'minutes' }, el('span', { textContent: t('scMinutes') }), el('div', { className: 'stepper', dir: 'ltr' }, step(-5), input, step(5)));
}

function episodeList() {
  const view = state.open;
  const repaint = () => { stage.querySelector('.episodes').replaceWith(episodeList()); stage.querySelector('.addbar').replaceWith(addBar()); };
  const id = (e) => `${e.season}:${e.number}`;
  const all = view.list.length && view.list.every((e) => view.picked.has(id(e)) || addedOn(e));
  const toggleAll = el('button', {
    type: 'button', className: 'btn quiet small', textContent: t(all ? 'scClear' : 'scSelectAll'),
    onclick: () => {
      for (const e of view.list) if (all) view.picked.delete(id(e)); else if (!addedOn(e)) view.picked.set(id(e), e);
      repaint();
    }
  });
  const rows = view.list.map((episode, i) => {
    const date = addedOn(episode);
    const row = el('button', {
      type: 'button', className: `episode ${date ? 'seen' : ''}`, role: 'checkbox', 'aria-checked': String(view.picked.has(id(episode))),
      onclick: () => {
        if (view.picked.has(id(episode))) view.picked.delete(id(episode)); else view.picked.set(id(episode), episode);
        row.setAttribute('aria-checked', String(view.picked.has(id(episode))));
        stage.querySelector('.addbar').replaceWith(addBar());
      }
    },
    el('span', { className: 'tick' }, icon('check')),
    el('b', { textContent: episode.number }),
    el('span', { className: 'name', dir: 'auto', textContent: episode.name }),
    date ? el('small', { className: 'had', textContent: t('scAdded') }) : null,
    el('small', { textContent: episode.minutes ? hm(episode.minutes) : '—' }));
    return el('li', {}, row);
  });
  const unknown = view.list.some((e) => !e.minutes);
  return el('div', { className: 'episodes' },
    el('div', { className: 'seasons', role: 'group' }, view.info.seasons.map((n) => el('button', {
      type: 'button', textContent: t('scSeason', { n }), 'aria-pressed': String(n === view.season), 'data-season': n,
      onclick: async () => {
        try { await showSeason(n); } catch (e) { view.error = { source: view.item.source, code: e.code }; return paintDetail(); }
        repaint();
        stage.querySelector('.seasons [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      }
    }))),
    unknown ? el('label', { className: 'unknown' }, el('span', { textContent: t('scNoRuntime') }),
      el('input', { type: 'number', min: 1, max: 600, value: view.minutes || '', oninput: (e) => { view.minutes = Math.round(Number(e.target.value)) || 0; stage.querySelector('.addbar').replaceWith(addBar()); } })) : null,
    toggleAll,
    el('ul', {}, rows));
}

// The part of the detail view that waits for the source to answer.
function paintDetail() {
  const box = stage?.querySelector('.more');
  const view = state.open;
  if (!box || !view) return;
  if (view.error) return box.replaceChildren(el('p', { className: 'error', textContent: errorText(view.error) }));
  if (!view.info) return box.replaceChildren(el('div', { className: 'loading', 'aria-busy': 'true' }, el('i'), el('i'), el('i')));
  const overview = view.info.overview || view.item.overview;
  stage.querySelector('.overview').textContent = overview || '';
  box.replaceChildren(view.item.kind === 'film' ? filmFields() : episodeList(), addBar());
}

function detail() {
  const { item } = state.open;
  const picture = art(item.poster, item.title);
  picture.style.viewTransitionName = 'poster';
  return el('div', { className: 'detail' },
    picture,
    el('div', { className: 'facts' },
      el('h2', { dir: 'auto', textContent: item.title }),
      el('p', { className: 'muted', textContent: [item.year, t(item.kind === 'film' ? 'scFilm' : 'scOneSeries'), sourceName(item.source)].filter(Boolean).join(' · ') }),
      el('p', { className: 'overview', dir: 'auto' }),
      el('div', { className: 'more' })));
}

function paintStage() {
  if (!stage) return;
  if (state.open) {
    stage.replaceChildren(el('button', { type: 'button', className: 'btn quiet back', onclick: () => history.back() }, icon('older'), t('scBack')), detail());
    paintDetail();
  } else {
    stage.replaceChildren(searchBar(), el('div', { className: 'listing' }));
    paintList();
  }
}

// ---- adding ----

async function add(item, episodes, minutes, picture) {
  const date = dayOf();
  const base = { source: item.source, id: item.id, poster: item.poster };
  const items = episodes
    ? episodes.map((e) => ({ key: media.entryKey(item, e), title: item.title, channel: [code(e.season, e.number), e.name].filter(Boolean).join(' · '), minutes: e.minutes || minutes, media: { ...base, kind: 'episode', season: e.season, episode: e.number } }))
    : [{ key: media.entryKey(item), title: item.title, channel: t('scFilm'), minutes, media: { ...base, kind: 'film' } }];
  const fresh = items.filter((x) => !state.watch[date]?.[x.key]); // only these can be undone
  const from = picture?.getBoundingClientRect();
  try {
    await send({ type: 'addScreen', date, items });
  } catch (e) {
    return toast(el('span', { textContent: e.message }));
  }
  state.watch = await store.watch();
  const total = items.reduce((sum, x) => sum + x.minutes, 0);
  fly(picture, from, total);
  if (state.open) {
    state.open.picked.clear();
    if (episodes && state.open.season !== null) await showSeason(state.open.season, true);
    paintDetail();
  } else paintList();
  toast(
    el('span', { textContent: t('scDone', { m: hm(total) }) }),
    el('a', { href: `#history/${date}`, textContent: t('scSeeDay') }),
    fresh.length ? el('button', {
      type: 'button', className: 'btn small', textContent: t('scUndo'),
      onclick: async () => {
        for (const x of fresh) await send({ type: 'forgetVideo', date, video: x.key }).catch((e) => console.warn(e));
        state.watch = await store.watch();
        toast();
        if (state.open) paintDetail(); else paintList();
      }
    }) : null);
}

// The poster flies into the history, where its time now lives.
function fly(picture, from, minutes) {
  const link = () => document.querySelector('nav a[href="#history"]'); // the navigation is redrawn while the poster flies
  if (!link()) return;
  const to = link().getBoundingClientRect();
  const arrive = () => {
    const target = link();
    if (!target) return;
    target.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: reduced() ? 1 : 320, easing: EASE });
    const gain = el('em', { className: 'gain', textContent: `+${minutes}` });
    target.append(gain);
    setTimeout(() => gain.remove(), 1400);
  };
  if (!picture || !from?.width || reduced()) return arrive();
  const ghost = picture.cloneNode(true);
  ghost.classList.add('ghost');
  ghost.style.viewTransitionName = '';
  Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(ghost);
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  ghost.animate([
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    { transform: `translate(${x * 0.45}px, ${y * 0.45 - 60}px) scale(.55)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${x}px, ${y}px) scale(.08)`, opacity: 0.2 }
  ], { duration: 620, easing: 'cubic-bezier(.45, 0, .2, 1)' }).finished.finally(() => { ghost.remove(); arrive(); });
}

let toastTimer = null;
function toast(...content) {
  const box = root?.querySelector('.toast');
  if (!box) return;
  clearTimeout(toastTimer);
  box.replaceChildren(...content.filter(Boolean));
  box.classList.toggle('show', content.length > 0);
  if (content.length) toastTimer = setTimeout(() => box.classList.remove('show'), 7000);
}

// ---- where the data comes from ----

function sourceRow(source) {
  const key = state.keys[source.id] || '';
  const status = el('span', { className: `status ${!source.needsKey ? 'free' : key ? 'on' : ''}`, textContent: t(!source.needsKey ? 'scFree' : key ? 'scOn' : 'scOff') });
  const link = (href, label) => el('a', { className: 'btn small', href, target: '_blank', rel: 'noopener', textContent: label });
  const row = el('li', { 'data-source': source.id },
    el('div', { className: 'head' }, el('a', { href: source.home, target: '_blank', rel: 'noopener' }, el('strong', { textContent: source.name })), status),
    el('p', { className: 'muted', textContent: t(`scAbout_${source.id}`) }));
  if (!source.needsKey) return row;
  const note = el('p', { className: 'small', 'aria-live': 'polite' });
  const input = el('input', { type: 'password', autocomplete: 'off', spellcheck: false, value: key, placeholder: t('scKeyFor', { s: source.name }), 'aria-label': t('scKeyFor', { s: source.name }), dir: 'ltr' });
  const keep = async (value) => {
    state.keys = { ...state.keys, [source.id]: value };
    await chrome.storage.local.set({ screenKeys: state.keys });
  };
  const save = el('button', {
    type: 'submit', className: 'btn primary', textContent: t('scSave')
  });
  const form = el('form', {
    onsubmit: async (event) => {
      event.preventDefault();
      const value = input.value.trim();
      if (!value) return;
      save.disabled = true;
      note.className = 'small muted';
      note.textContent = t('scTesting');
      try {
        await media.testKey(source.id, value);
        await keep(value);
        row.replaceWith(sourceRow(source));
        if (state.query) find(); else paintList();
      } catch (e) {
        save.disabled = false;
        note.className = 'small error';
        note.textContent = errorText({ source: source.id, code: e.code });
      }
    }
  }, input, save,
  key ? el('button', { type: 'button', className: 'btn quiet', textContent: t('scRemove'), onclick: async () => { await keep(''); row.replaceWith(sourceRow(source)); paintList(); } }) : null);
  row.append(
    key ? '' : el('div', { className: 'steps' }, el('p', { textContent: t(`scSteps_${source.id}`) }),
      el('div', { className: 'row' }, source.join ? link(source.join, t('scJoin')) : null, link(source.get, t('scGetKey')))),
    form, note);
  return row;
}

function sources() {
  const box = el('details', { className: 'panel sources', open: state.sources },
    el('summary', {}, el('h2', { textContent: t('scSources') })),
    el('ul', {}, media.SOURCES.map(sourceRow)),
    el('p', { className: 'muted small', textContent: t('scKeyNote') }),
    el('p', { className: 'muted small', textContent: t('scCredit') }));
  box.addEventListener('toggle', () => { state.sources = box.open; });
  return box;
}

function showSources() {
  const box = root.querySelector('.sources');
  box.open = true;
  box.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  box.querySelector('input')?.focus({ preventScroll: true });
}

// ---- the page ----

addEventListener('popstate', () => { if (location.hash.startsWith('#screen')) closeItem(); });
addEventListener('hashchange', () => { if (!location.hash.startsWith('#screen')) state.open = null; });
addEventListener('keydown', (event) => { if (event.key === 'Escape' && state.open && location.hash.startsWith('#screen')) history.back(); });

export async function screenPage() {
  const [saved, watch] = await Promise.all([chrome.storage.local.get('screenKeys'), store.watch()]);
  state.keys = saved.screenKeys || {};
  state.watch = watch;
  stage = el('div', { className: 'stage' });
  root = el('div', { className: 'screen' },
    el('header', { className: 'hero' }, el('h1', { textContent: t('screen') }),
      el('button', { type: 'button', className: 'btn', textContent: t('scSources'), onclick: showSources })),
    stage,
    sources(),
    el('div', { className: 'toast', role: 'status' }));
  paintStage();
  return root;
}
