// The day card: choose what goes on it, see exactly the picture that will be shared, then save, copy or share it.
import { cardData } from './card-data.js';
import { drawCard, orderFor, SHAPES, SECTIONS, LOOKS, PICTURES } from './card-draw.js';

const WT = globalThis.WT;
const { el, t, icon, iconButton } = WT;

const EASE = 'cubic-bezier(.16, 1, .3, 1)';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const stored = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
};

// How the card looks is remembered for every day; the note and what was left out belong to one day.
const LOOK = ['shape', 'lang', 'density', 'order', 'off', 'title', 'look', 'tint', 'dark', 'picture', 'filter', 'dim', 'blur', 'focus'];
// One's own photo stays on this device, shrunk to what a card needs.
const PHOTO = 'card-photo';
const photo = () => localStorage.getItem(PHOTO) || '';
const FILTERS = ['plain', 'mono', 'tint'];
const within = (value, most, fallback) => (Number.isFinite(value) ? Math.min(most, Math.max(0, value)) : fallback);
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
  const style = Object.hasOwn(LOOKS, look.look) ? look.look : 'magazine';
  return {
    look: style,
    tint: typeof look.tint === 'string' ? look.tint : '',
    picture: PICTURES.includes(look.picture) ? look.picture : photo() ? 'own' : 'video',
    photo: photo(),
    filter: FILTERS.includes(look.filter) ? look.filter : 'plain',
    dim: within(look.dim, 80, 35),
    blur: within(look.blur, 40, 0),
    focus: within(look.focus, 100, 50),
    shape: look.shape in SHAPES ? look.shape : 'full',
    lang: look.lang === 'ar' || look.lang === 'en' ? look.lang : WT.lang(),
    density: look.density === 'compact' ? 'compact' : 'comfy',
    // a section added in a later version still gets a place
    order: [...new Set([...order, ...SECTIONS])],
    off: { ...look.off },
    title: typeof look.title === 'string' ? look.title : '',
    note: typeof own.note === 'string' ? own.note : '',
    hidden: Array.isArray(own.hidden) ? own.hidden : [],
    dark: typeof look.dark === 'boolean' ? look.dark : LOOKS[style].dark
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
  globalThis.WT.found('card');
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
    canvas.dataset.look = options.look;
    canvas.dataset.picture = made.picture;
    canvas.dataset.ready = `${options.shape}-${Object.hasOwn(WT.THEMES, options.tint) ? options.tint : data.prefs.theme}-${options.dark}-${options.lang}-${options.density}`;
    if (!reduced()) canvas.animate([{ opacity: first ? 0 : 0.55, transform: first ? 'translateY(12px)' : 'none' }, { opacity: 1, transform: 'none' }], { duration: first ? 320 : 220, easing: EASE });
  }

  // Each look, drawn small from this very day; one after another, so the card itself never waits for them.
  let shots = 0;
  let later = null;
  function previews() {
    clearTimeout(later);
    later = setTimeout(async () => {
      const mine = ++shots;
      for (const button of dialog.querySelectorAll('.looks button')) {
        const look = button.dataset.value;
        const sheet = document.createElement('canvas');
        // drawn at the size it is shown, and with a breath between them so the dialog never stutters
        await new Promise((next) => setTimeout(next));
        await drawCard(sheet, info, { ...options, look, shape: 'post', scale: 0.2, dark: look === options.look ? options.dark : LOOKS[look].dark });
        if (mine !== shots || !back.isConnected) return;
        const small = button.querySelector('canvas');
        small.getContext('2d').drawImage(sheet, 0, 0, small.width, small.height);
        small.dataset.drawn = 'yes';
      }
    }, 500);
  }

  function set(patch, wait = 0) {
    Object.assign(options, patch);
    remember(options, info.key);
    previews();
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
        set({ [name]: value });
        sync();
      }
    })));
    return el('div', { className: 'group' }, el('span', { textContent: label }), group);
  };
  // Buttons and controls follow the choices, however they were made.
  function sync() {
    for (const b of dialog.querySelectorAll('[data-for]')) b.setAttribute('aria-pressed', String(String(options[b.dataset.for]) === b.dataset.value));
    pictureRows();
  }

  // ---- the colour: the look's own, one of the app's themes, or any hue at all ----
  const themes = el('div', {});
  const own = el('button', { type: 'button', className: 'btn small own-colour', textContent: t('colorAuto'), onclick: () => { set({ tint: '' }); drawThemes(); } });
  const hue = el('input', {
    type: 'range', className: 'hue', min: 0, max: 359, 'aria-label': t('anyColor'),
    value: /^h:/.test(options.tint) ? options.tint.slice(2) : LOOKS[options.look].hue[0],
    oninput: () => { set({ tint: `h:${hue.value}` }, 60); drawThemes(); }
  });
  function drawThemes() {
    themes.replaceChildren(WT.swatches(options.tint, (tint) => { set({ tint }); drawThemes(); }));
    own.setAttribute('aria-pressed', String(!options.tint));
  }
  drawThemes();

  // ---- the picture behind: one's own, the video's, or none ----
  const file = el('input', { type: 'file', accept: 'image/*', hidden: true, className: 'photo-file', onchange: () => { takePhoto(file.files[0]); file.value = ''; } });
  async function takePhoto(chosen) {
    if (!chosen) return;
    try {
      const bitmap = await createImageBitmap(chosen);
      const scale = Math.min(1, 2600 / Math.max(bitmap.width, bitmap.height)); // enough for the card at twice its size
      const small = document.createElement('canvas');
      small.width = Math.round(bitmap.width * scale);
      small.height = Math.round(bitmap.height * scale);
      small.getContext('2d').drawImage(bitmap, 0, 0, small.width, small.height);
      localStorage.setItem(PHOTO, small.toDataURL('image/jpeg', 0.9));
    } catch {
      status.textContent = t('photoBad');
      return;
    }
    set({ photo: photo(), picture: 'own' });
    sync();
  }
  const slider = (label, name, most) => {
    const input = el('input', { type: 'range', min: 0, max: most, value: options[name], 'data-slider': name, oninput: () => set({ [name]: Number(input.value) }, 60) });
    return el('label', { className: 'slide' }, el('span', { textContent: label }), input);
  };
  const upload = el('button', { type: 'button', className: 'btn small upload', onclick: () => file.click() });
  const remove = el('button', { type: 'button', className: 'btn small remove-photo', textContent: t('removePhoto'), onclick: () => { localStorage.removeItem(PHOTO); set({ photo: '', picture: 'video' }); sync(); } });
  let filters = null;
  const focus = slider(t('photoPlace'), 'focus', 100);
  const dim = slider(t('photoDim'), 'dim', 80);
  const blur = slider(t('photoBlur'), 'blur', 40);
  function pictureRows() {
    upload.textContent = t(options.photo ? 'changePhoto' : 'addPhoto');
    remove.hidden = !options.photo;
    const any = options.picture !== 'none';
    filters.hidden = !any;
    focus.hidden = !any;
    dim.hidden = !any && options.look !== 'glass';
    blur.hidden = !any || options.look !== 'glass';
    if (['magazine', 'receipt', 'bento'].includes(options.look)) dim.hidden = true; // these print the picture as it is
  }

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
  // a look may put the sections in an order of its own
  function arrange() {
    list.replaceChildren(...orderFor(options.look, options.order).filter((id) => hasSomething(id, info)).map(section));
    arrows();
  }
  arrange();

  // ---- out of the browser ----

  // What leaves the dialog is the same card painted at twice the size, so it stays sharp on any screen.
  const png = async () => {
    const large = document.createElement('canvas');
    await drawCard(large, info, { ...options, scale: 2 });
    return new Promise((resolve, reject) => large.toBlob((blob) => (blob ? resolve(blob) : reject(new Error(t('imageFailed')))), 'image/png'));
  };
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

  const gallery = el('div', { className: 'looks', role: 'group', 'aria-label': t('cardLookLabel') }, Object.keys(LOOKS).map((look) => el('button', {
    type: 'button', 'data-value': look, 'data-for': 'look', 'aria-pressed': String(options.look === look),
    onclick: () => {
      // a look comes with the appearance it was made for, which can then be changed
      set({ look, dark: LOOKS[look].dark });
      sync();
      hue.value = /^h:/.test(options.tint) ? options.tint.slice(2) : LOOKS[look].hue[0];
      arrange();
    }
  }, el('canvas', { width: 216, height: 270, 'aria-hidden': 'true' }), el('span', { textContent: t(`look_${look}`) }))));

  filters = segment(t('photoFilter'), 'filter', FILTERS.map((v) => [v, t(`pf_${v}`)]));
  const pictureGroup = el('div', { className: 'group picture' },
    segment(t('cardPicture'), 'picture', PICTURES.map((v) => [v, t(`pic_${v}`)])),
    el('div', { className: 'row' }, upload, remove, file),
    el('p', { className: 'muted small', textContent: t('photoNote') }),
    filters, focus, dim, blur);
  pictureRows();

  const controls = el('div', { className: 'controls' },
    el('header', {}, el('h2', { textContent: t('cardTitle') }), iconButton('close', t('close'), () => close())),
    el('p', { className: 'muted small', textContent: t('cardNote') }),
    el('div', { className: 'group' }, el('span', { textContent: t('cardLookLabel') }), gallery),
    pictureGroup,
    segment(t('shape'), 'shape', Object.keys(SHAPES).map((v) => [v, t(`sh_${v}`)])),
    fits,
    segment(t('appearance'), 'dark', [[false, t('ap_light')], [true, t('ap_dark')]]),
    el('div', { className: 'pair' },
      segment(t('cardLang'), 'lang', [['ar', 'عربي'], ['en', 'English']]),
      segment(t('density'), 'density', [['comfy', t('dn_comfy')], ['compact', t('dn_compact')]])),
    el('div', { className: 'group colour' }, el('span', { textContent: t('cardColour') }), themes, hue, el('div', { className: 'row' }, own)),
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
  // a photo can also be dragged onto the card
  preview.addEventListener('dragover', (event) => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
  preview.addEventListener('drop', (event) => {
    event.preventDefault();
    takePhoto([...event.dataTransfer.files].find((f) => f.type.startsWith('image/')));
  });
  back.addEventListener('pointerdown', (event) => { if (event.target === back) close(); });
  document.addEventListener('keydown', onKey, true);
  addEventListener('hashchange', close);
  document.body.append(back);
  controls.querySelector('.save').focus({ preventScroll: true });
  draw();
  previews();
}
