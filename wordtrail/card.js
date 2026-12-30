// The day card: choose what goes on it, see exactly the picture that will be shared, then save, copy or share it.
import { cardData } from './card-data.js';
import { drawCard, SHAPES, SECTIONS } from './card-draw.js';

const WT = globalThis.WT;
const { el, t, icon, iconButton } = WT;

const EASE = 'cubic-bezier(.16, 1, .3, 1)';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const stored = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};

// How the card looks is remembered for every day; the note and what was left out belong to one day.
const LOOK = ['shape', 'lang', 'density', 'order', 'off', 'title'];
function remember(options, day) {
  localStorage.setItem('card', JSON.stringify(Object.fromEntries(LOOK.map((name) => [name, options[name]]))));
  const days = stored('card-day');
  if (options.note || options.hidden.length) days[day] = { note: options.note, hidden: options.hidden };
  else delete days[day];
  localStorage.setItem('card-day', JSON.stringify(Object.fromEntries(Object.entries(days).sort().slice(-60))));
}

function recall(day, data) {
  const look = stored('card');
  const own = stored('card-day')[day] || {};
  const order = Array.isArray(look.order) ? look.order.filter((id) => SECTIONS.includes(id)) : [];
  return {
    shape: look.shape in SHAPES ? look.shape : 'full',
    lang: look.lang === 'ar' || look.lang === 'en' ? look.lang : WT.lang(),
    density: look.density === 'compact' ? 'compact' : 'comfy',
    // a section added in a later version still gets a place
    order: [...new Set([...order, ...SECTIONS])],
    off: { ...look.off },
    title: typeof look.title === 'string' ? look.title : '',
    note: typeof own.note === 'string' ? own.note : '',
    hidden: Array.isArray(own.hidden) ? own.hidden : [],
    theme: data.prefs.theme,
    dark: document.documentElement.classList.contains('dark')
  };
}

// The single things of a section, for leaving some of them out.
function itemsOf(id, info) {
  if (id === 'watched') return info.watched.map((w) => [w.id, [w.title || t(w.how ? `at_${w.how}` : 'videoUntitled'), w.runs].filter(Boolean).join(' · ')]);
  if (id === 'words') return info.words.map((w) => [w.id, w.word]);
  if (id === 'sentences') return info.sentences.map((s) => [s.id, s.sentence]);
  return [];
}

const hasSomething = (id, info) => ({
  day: true, note: true, watched: info.watched.length, words: info.words.length, sentences: info.sentences.length,
  reviews: info.reviews.count, tenses: info.tenses.length, week: info.week.some((d) => d.minutes)
})[id];

// Slides list rows from where they were to where they are now.
function glide(list, change) {
  const rows = [...list.children];
  const before = new Map(rows.map((row) => [row, row.getBoundingClientRect().top]));
  change();
  if (reduced()) return;
  for (const row of list.children) {
    const moved = before.get(row) - row.getBoundingClientRect().top;
    if (moved) row.animate([{ transform: `translateY(${moved}px)` }, { transform: 'none' }], { duration: 260, easing: EASE });
  }
}

export function openCard(day, data) {
  if (document.querySelector('.share-back')) return;
  const info = cardData(day, data);
  const options = recall(info.key, data);
  const before = document.activeElement;
  const canvas = el('canvas', { role: 'img', 'aria-label': `${t('cardTitle')} · ${info.key}` });
  const preview = el('div', { className: 'preview' }, canvas);
  const status = el('p', { className: 'muted small status', role: 'status' });
  const fits = el('p', { className: 'small cut', role: 'status', hidden: true, textContent: t('cardCut') });
  let drawing = 0;
  let waiting = null;

  async function draw() {
    const mine = ++drawing;
    const next = document.createElement('canvas');
    const made = await drawCard(next, info, options);
    if (mine !== drawing) return;
    const first = !canvas.dataset.ready;
    canvas.width = next.width;
    canvas.height = next.height;
    canvas.getContext('2d').drawImage(next, 0, 0);
    preview.classList.toggle('long', options.shape === 'full');
    fits.hidden = !made.cut;
    canvas.dataset.sections = made.sections.join(',');
    canvas.dataset.shown = JSON.stringify(made.shown);
    canvas.dataset.total = JSON.stringify(made.total);
    canvas.dataset.ready = `${options.shape}-${options.theme}-${options.dark}-${options.lang}-${options.density}`;
    if (!reduced()) canvas.animate([{ opacity: first ? 0 : 0.55, transform: first ? 'translateY(12px)' : 'none' }, { opacity: 1, transform: 'none' }], { duration: first ? 320 : 220, easing: EASE });
  }

  function set(patch, wait = 0) {
    Object.assign(options, patch);
    remember(options, info.key);
    status.textContent = '';
    clearTimeout(waiting);
    if (wait) waiting = setTimeout(draw, wait);
    else draw();
  }

  // ---- the choices ----

  const segment = (label, name, choices) => {
    const group = el('div', { className: 'seg', role: 'group', 'aria-label': label });
    group.append(...choices.map(([value, text]) => el('button', {
      type: 'button', textContent: text, 'data-value': String(value), 'data-for': name, 'aria-pressed': String(options[name] === value),
      onclick: () => {
        group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === String(value))));
        set({ [name]: value });
      }
    })));
    return el('div', { className: 'group' }, el('span', { textContent: label }), group);
  };

  const themes = el('div', {});
  const drawThemes = () => themes.replaceChildren(WT.swatches(options.theme, (theme) => { set({ theme }); drawThemes(); }));
  drawThemes();

  const title = el('input', { type: 'text', className: 'card-name', maxLength: 60, value: options.title, placeholder: t('cardNamePlace'), dir: 'auto', oninput: () => set({ title: title.value }, 250) });
  const note = el('textarea', { className: 'card-note', rows: 2, maxLength: 500, value: options.note, placeholder: t('cardNotePlace'), dir: 'auto', oninput: () => set({ note: note.value }, 250) });

  const list = el('ol', { className: 'sections' });
  // Only the rows on screen are reordered; sections with nothing today keep their place.
  function saveOrder() {
    const onScreen = [...list.children].map((row) => row.dataset.section);
    let next = 0;
    set({ order: options.order.map((id) => (onScreen.includes(id) ? onScreen[next++] : id)) });
    arrows();
  }
  function arrows() {
    [...list.children].forEach((row, i) => {
      row.querySelector('.up').disabled = i === 0;
      row.querySelector('.down').disabled = i === list.children.length - 1;
    });
  }
  function move(row, step) {
    const other = step < 0 ? row.previousElementSibling : row.nextElementSibling;
    if (!other) return;
    const focused = document.activeElement;
    glide(list, () => (step < 0 ? other.before(row) : other.after(row)));
    saveOrder();
    (focused.disabled ? row.querySelector(step < 0 ? '.down' : '.up') : focused).focus();
  }

  let dragged = null;
  function section(id) {
    const items = itemsOf(id, info);
    const name = t(`sec_${id}`);
    const row = el('li', { 'data-section': id });
    const boxes = el('ul', { className: 'items', hidden: true }, items.map(([key, text]) => el('li', {}, el('label', {},
      el('input', {
        type: 'checkbox', checked: !options.hidden.includes(key), 'data-item': key,
        onchange: (e) => {
          set({ hidden: e.target.checked ? options.hidden.filter((x) => x !== key) : [...options.hidden, key] });
          count();
        }
      }),
      el('span', { dir: 'auto', textContent: text })))));
    const left = el('small', {});
    const count = () => {
      const out = items.filter(([key]) => options.hidden.includes(key)).length;
      left.textContent = items.length ? `${items.length - out}/${items.length}` : '';
    };
    count();
    const open = items.length
      ? el('button', { type: 'button', className: 'name', 'aria-expanded': 'false', onclick: () => { boxes.hidden = !boxes.hidden; open.setAttribute('aria-expanded', String(!boxes.hidden)); } }, el('span', { textContent: name }), left)
      : el('span', { className: 'name' }, el('span', { textContent: name }));
    const grip = el('span', { className: 'grip', 'aria-hidden': 'true', onpointerdown: () => { row.draggable = true; }, onpointerup: () => { row.draggable = false; } }, icon('grip'));
    row.append(el('div', { className: 'line' }, grip, open,
      iconButton('older', `${t('moveUp')} · ${name}`, () => move(row, -1), { className: 'ib up' }),
      iconButton('newer', `${t('moveDown')} · ${name}`, () => move(row, 1), { className: 'ib down' }),
      el('input', {
        type: 'checkbox', className: 'on', checked: !options.off[id], 'aria-label': name,
        onchange: (e) => { row.classList.toggle('off', !e.target.checked); set({ off: { ...options.off, [id]: !e.target.checked } }); }
      })), boxes);
    row.classList.toggle('off', Boolean(options.off[id]));
    row.addEventListener('dragstart', (e) => { dragged = row; row.classList.add('dragged'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); });
    row.addEventListener('dragend', () => { row.draggable = false; row.classList.remove('dragged'); dragged = null; saveOrder(); });
    return row;
  }
  list.addEventListener('dragover', (event) => {
    if (!dragged) return;
    event.preventDefault();
    const over = event.target.closest('li[data-section]');
    if (!over || over === dragged || over.getAnimations().length) return;
    const box = over.getBoundingClientRect();
    const after = event.clientY > box.top + box.height / 2;
    if ((after ? over.nextElementSibling : over.previousElementSibling) === dragged) return;
    glide(list, () => (after ? over.after(dragged) : over.before(dragged)));
  });
  list.addEventListener('drop', (event) => event.preventDefault());
  list.append(...options.order.filter((id) => hasSomething(id, info)).map(section));
  arrows();

  // ---- out of the browser ----

  const png = () => new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('imageFailed')))), 'image/png'));
  const name = `wordtrail-${info.key}.png`;
  const act = async (work, done) => {
    try {
      await work(await png());
      if (done) status.textContent = t(done);
    } catch (e) {
      if (e.name !== 'AbortError') status.textContent = e.message;
    }
  };
  const save = () => act((blob) => {
    const link = el('a', { href: URL.createObjectURL(blob), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  }, 'imageSaved');
  const copy = () => act((blob) => navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]), 'imageCopied');
  const share = () => act((blob) => navigator.share({ files: [new File([blob], name, { type: 'image/png' })] }));
  const canShare = Boolean(navigator.canShare?.({ files: [new File([new Blob()], name, { type: 'image/png' })] }));
  const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn ${kind}`, textContent: text, onclick });

  const controls = el('div', { className: 'controls' },
    el('header', {}, el('h2', { textContent: t('cardTitle') }), iconButton('close', t('close'), () => close())),
    el('p', { className: 'muted small', textContent: t('cardNote') }),
    segment(t('shape'), 'shape', Object.keys(SHAPES).map((v) => [v, t(`sh_${v}`)])),
    fits,
    segment(t('appearance'), 'dark', [[false, t('ap_light')], [true, t('ap_dark')]]),
    el('div', { className: 'pair' },
      segment(t('cardLang'), 'lang', [['ar', 'عربي'], ['en', 'English']]),
      segment(t('density'), 'density', [['comfy', t('dn_comfy')], ['compact', t('dn_compact')]])),
    el('div', { className: 'group' }, el('span', { textContent: t('theme') }), themes),
    el('div', { className: 'group' }, el('span', { textContent: t('sections') }), el('p', { className: 'muted small', textContent: t('sectionsHint') }), list),
    el('label', { className: 'group' }, el('span', { textContent: t('cardName') }), title),
    el('label', { className: 'group' }, el('span', { textContent: t('myNote') }), note),
    el('footer', {},
      el('div', { className: 'row' },
        button(t('saveImage'), save, 'primary save'),
        button(t('copyImage'), copy, 'copy'),
        canShare ? button(t('shareImage'), share, 'send') : null),
      status));

  const dialog = el('div', { className: 'share', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('cardTitle') }, preview, controls);
  const back = el('div', { className: 'share-back' }, dialog);
  function close() {
    clearTimeout(waiting);
    back.remove();
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('hashchange', close);
    before?.focus?.();
  }
  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    // Focus stays inside the dialog while it is open.
    const stops = [...dialog.querySelectorAll('button, input, textarea')].filter((x) => !x.disabled && x.offsetParent);
    const edge = event.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement === edge || !dialog.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? stops.at(-1) : stops[0]).focus();
    }
  }
  back.addEventListener('pointerdown', (event) => { if (event.target === back) close(); });
  document.addEventListener('keydown', onKey, true);
  addEventListener('hashchange', close);
  document.body.append(back);
  controls.querySelector('.save').focus({ preventScroll: true });
  draw();
}
