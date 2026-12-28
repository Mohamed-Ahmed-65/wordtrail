// The day card: a picture of one day, drawn here on a canvas, previewed, then saved, copied or shared by you.
import * as store from './words.js';
import { atNoon, dateText, minutesOf, thumbs } from './history.js';
import { habit } from './habit.js';

const WT = globalThis.WT;
const { el, t, iconButton } = WT;

export const SHAPES = { post: [1080, 1350], story: [1080, 1920], square: [1080, 1080] };
const FONT = '"Segoe UI", "Noto Sans Arabic", system-ui, sans-serif';

// The same tones as the pages, from the theme's two hues.
function palette([h, hint], dark) {
  const c = (l, chroma, hue = h) => `oklch(${l}% ${chroma} ${hue})`;
  return dark
    ? { bg: c(18, 0.014), glow: c(27, 0.035), surface: c(23.5, 0.018), text: c(95, 0.008), muted: c(75, 0.02), accent: c(83, 0.068), soft: c(32, 0.035), hint: c(84, 0.085, hint), hintSoft: c(33, 0.042, hint), onHint: c(94, 0.035, hint) }
    : { bg: c(96.5, 0.012), glow: c(91, 0.038), surface: c(99.5, 0.003), text: c(24, 0.02), muted: c(48, 0.025), accent: c(46, 0.072), soft: c(92, 0.03), hint: c(70, 0.1, hint), hintSoft: c(93, 0.045, hint), onHint: c(33, 0.06, hint) };
}

const pictures = new Map(); // video id -> picture, or null when it cannot be had
async function picture({ id, poster }) {
  if (!pictures.has(id)) {
    pictures.set(id, null);
    for (const source of poster === undefined ? thumbs(id) : [poster].filter(Boolean)) {
      try {
        const response = await fetch(source);
        if (!response.ok) continue;
        pictures.set(id, await createImageBitmap(await response.blob()));
        break;
      } catch { /* try the next size */ }
    }
  }
  return pictures.get(id);
}

// ---- drawing ----

export async function drawCard(canvas, info, options, shift = 0) {
  const images = options.showVideos ? await Promise.all(info.videos.slice(0, 5).map(picture)) : [];
  const [W, H] = SHAPES[options.shape] || SHAPES.post;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const c = palette(WT.THEMES[options.theme] || WT.THEMES.sage, options.dark);
  const rtl = WT.dir() === 'rtl';
  const pad = 72;
  const inner = W - pad * 2;

  // `from` is measured from the side the language starts on.
  const left = (from, width) => (rtl ? W - pad - from - width : pad + from);
  const box = (from, y, width, height, radius, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(left(from, width), y, width, height, radius);
    ctx.fill();
  };
  const font = (size, weight = 400) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  // Writes at `from`; `toEnd` pins the text to the far side instead, `middle` centres it on `from`.
  const write = (text, from, y, { size = 32, weight = 400, color = c.text, toEnd = false, middle = false, dir } = {}) => {
    font(size, weight);
    ctx.fillStyle = color;
    ctx.direction = dir || (rtl ? 'rtl' : 'ltr');
    ctx.textAlign = middle ? 'center' : (rtl !== toEnd ? 'right' : 'left');
    const x = rtl ? W - pad - from : pad + from;
    ctx.fillText(text, toEnd ? (rtl ? pad + from : W - pad - from) : x, y);
  };
  const widthOf = (text, size, weight = 400) => { font(size, weight); return ctx.measureText(text).width; };
  const cut = (text, width, size, weight) => {
    if (widthOf(text, size, weight) <= width) return text;
    let short = text;
    while (short.length > 1 && widthOf(`${short}…`, size, weight) > width) short = short.slice(0, -1);
    return `${short.trimEnd()}…`;
  };
  const wrap = (text, width, size, weight, lines = 2) => {
    const words = String(text).split(/\s+/);
    const out = [''];
    for (const word of words) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (widthOf(next, size, weight) <= width || !out.at(-1)) out[out.length - 1] = next;
      else if (out.length < lines) out.push(word);
      else { out[out.length - 1] = `${out.at(-1)} ${word}`; break; }
    }
    return out.map((line) => cut(line, width, size, weight));
  };

  // background, with one soft light in the corner the eye starts from
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(rtl ? W : 0, 0, 0, rtl ? W : 0, 0, W * 1.1);
  glow.addColorStop(0, c.glow);
  glow.addColorStop(1, c.bg);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // the name and its trail of three dots
  let y = pad;
  [[10, 44, 7], [32, 32, 9], [58, 18, 11]].forEach(([x, dy, r]) => {
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.arc(rtl ? W - pad - x : pad + x, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
  });
  write('WordTrail', 84, y + 44, { size: 38, weight: 700, dir: 'ltr' });
  if (info.streak > 1) {
    const label = t('cardStreak', { n: info.streak });
    const width = widthOf(label, 28, 600) + 48;
    box(inner - width, y + 4, width, 52, 26, c.hintSoft);
    write(label, inner - width / 2, y + 40, { size: 28, weight: 600, color: c.onHint, middle: true });
  }
  y += 130 + shift;

  // the day, and its big number
  const big = options.shape === 'square' ? 180 : 230;
  write(info.dateText, 0, y, { size: 42, weight: 600, color: c.muted });
  y += big * 0.95;
  const number = String(info.minutes);
  write(number, 0, y, { size: big, weight: 800, color: c.accent, dir: 'ltr' });
  write(t(info.minutes === 1 ? 'cardMinute1' : 'cardMinutes'), widthOf(number, big, 800) + 30, y - 6, { size: 44, weight: 600 });
  y += 48;

  // three figures
  const one = (n, single, many) => t(n === 1 ? single : many);
  const tiles = [[info.videos.length, one(info.videos.length, 'statVideo1', 'statVideos')], [info.saved, t('statWords')], [info.reviews, one(info.reviews, 'statReview1', 'statReviews')], [`${info.habit}%`, t('cardHabit')]];
  const tileWidth = (inner - 60) / 4;
  tiles.forEach(([value, label], i) => {
    const from = i * (tileWidth + 20);
    box(from, y, tileWidth, 144, 32, c.surface);
    write(String(value), from + tileWidth / 2, y + 76, { size: 60, weight: 700, middle: true });
    write(label, from + tileWidth / 2, y + 118, { size: 26, color: c.muted, middle: true });
  });
  y += 144 + 28;

  // What still fits above the footer: the words are measured first, then the week, and the videos take the rest.
  const bottom = H - 100;
  const chips = [];
  let chipRows = 0;
  if (options.showWords && info.words.length) {
    const most = { story: 4, post: 2, square: 1 }[options.shape];
    let x = 0;
    let row = 0;
    for (const word of info.words) {
      const width = Math.min(inner, widthOf(word, 32, 600) + 52);
      if (x + width > inner) { x = 0; row++; }
      if (row >= most) break;
      chips.push({ word, x, row, width });
      x += width + 14;
      chipRows = row + 1;
    }
  }
  const wordsHeight = chips.length ? 56 + chipRows * 70 : 0;
  const rowHeight = options.shape === 'square' ? 112 : 136;
  const listed = options.showVideos ? info.videos.length : 0;
  let weekHeight = options.shape === 'square' && listed ? 0 : 250;
  const fits = () => Math.max(0, Math.min(listed, images.length, Math.floor((bottom - y - weekHeight - wordsHeight - 56) / (rowHeight + 14))));
  if (weekHeight && listed && fits() < Math.min(2, listed)) weekHeight = 0;
  const rows = fits();
  if (bottom - y - wordsHeight - (rows ? 56 + rows * (rowHeight + 14) : 0) < weekHeight) weekHeight = 0;
  let used = weekHeight + (rows ? 56 + rows * (rowHeight + 14) : 0) + wordsHeight;
  // With room to spare, the video watched longest gets its picture at full width.
  const caption = 150; // two lines of title and the minutes under them
  let large = 0;
  if (rows && options.shape !== 'square') {
    const room = bottom - y - used + rowHeight - caption;
    if (room >= 300) large = Math.min(Math.round((inner * 9) / 16), Math.round(room));
    if (large) used += large + caption - rowHeight;
  }
  const gap = Math.max(0, Math.min(48, (bottom - y - used) / 3));

  if (weekHeight) {
    box(0, y, inner, weekHeight - 20, 32, c.surface);
    write(t('cardWeek'), 32, y + 50, { size: 28, weight: 600, color: c.muted });
    const top = Math.max(1, ...info.week.map((d) => d.minutes));
    const step = (inner - 64) / 7;
    info.week.forEach((d, i) => {
      const from = 32 + i * step;
      const height = d.minutes ? Math.max(12, (d.minutes / top) * 76) : 6;
      box(from + step / 2 - 26, y + 178 - height, 52, height, Math.min(14, height / 2), d.current ? c.accent : c.soft);
      write(d.label, from + step / 2, y + 212, { size: 24, weight: d.current ? 700 : 400, color: d.current ? c.text : c.muted, middle: true });
      if (d.minutes) write(String(d.minutes), from + step / 2, y + 166 - height, { size: 22, color: c.muted, middle: true, dir: 'ltr' });
    });
    y += weekHeight + gap;
  }

  if (rows) {
    write(t('cardVideos'), 0, y + 34, { size: 30, weight: 600, color: c.muted });
    if (info.videos.length > rows) write(t('cardMore', { n: info.videos.length - rows }), 0, y + 34, { size: 26, color: c.muted, toEnd: true });
    y += 56;
    const imageHeight = rowHeight - 24;
    const imageWidth = Math.round((imageHeight * 16) / 9);
    // A title keeps its own reading direction but sits on the card's starting side.
    const dirOf = (text) => (/[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr');
    info.videos.slice(0, rows).forEach((video, i) => {
      if (large && i === 0) {
        box(0, y, inner, large + caption, 32, c.surface);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(pad, y, inner, large, [32, 32, 0, 0]);
        ctx.clip();
        ctx.fillStyle = c.soft;
        ctx.fillRect(pad, y, inner, large);
        const image = images[0];
        if (image) {
          // Fill the frame and keep the picture's shape, trimming what sticks out.
          const scale = Math.max(inner / image.width, large / image.height);
          ctx.drawImage(image, pad + (inner - image.width * scale) / 2, y + (large - image.height * scale) / 2, image.width * scale, image.height * scale);
        }
        ctx.restore();
        const lines = wrap(video.title || t('videoUntitled'), inner - 64, 32, 600);
        const top = y + large + (lines.length > 1 ? 46 : 58);
        lines.forEach((line, n) => write(line, 32, top + n * 40, { size: 32, weight: 600, dir: dirOf(video.title) }));
        write(t('minShort', { n: video.minutes }), 32, top + lines.length * 40, { size: 24, color: c.muted });
        y += large + caption + 14;
        return;
      }
      box(0, y, inner, rowHeight, 26, c.surface);
      const x = left(12, imageWidth);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y + 12, imageWidth, imageHeight, 18);
      ctx.clip();
      ctx.fillStyle = c.soft;
      ctx.fillRect(x, y + 12, imageWidth, imageHeight);
      if (images[i]) {
        // A video picture fills its frame; a poster is shown whole. Neither is stretched.
        const scale = (video.poster === undefined ? Math.max : Math.min)(imageWidth / images[i].width, imageHeight / images[i].height);
        ctx.drawImage(images[i], x + (imageWidth - images[i].width * scale) / 2, y + 12 + (imageHeight - images[i].height * scale) / 2, images[i].width * scale, images[i].height * scale);
      }
      ctx.restore();
      const from = imageWidth + 34;
      const room = inner - from - 24;
      const title = wrap(video.title || t('videoUntitled'), room, 29, 600, rowHeight < 130 ? 1 : 2);
      const first = y + (title.length > 1 ? 40 : 56);
      title.forEach((line, n) => write(line, from, first + n * 36, { size: 29, weight: 600, dir: dirOf(video.title) }));
      write(t('minShort', { n: video.minutes }), from, first + title.length * 36 + 2, { size: 24, color: c.muted });
      y += rowHeight + 14;
    });
  }

  if (chips.length) {
    if (rows) y += gap;
    write(t('cardWords'), 0, y + 34, { size: 30, weight: 600, color: c.muted });
    y += 56;
    for (const chip of chips) {
      box(chip.x, y + chip.row * 70, chip.width, 56, 28, c.hintSoft);
      write(cut(chip.word, chip.width - 40, 32, 600), chip.x + chip.width / 2, y + chip.row * 70 + 39, { size: 32, weight: 600, color: c.onHint, middle: true, dir: 'ltr' });
    }
  }

  write(t('cardFooter'), inner / 2, H - 44, { size: 26, color: c.muted, middle: true });
  const spare = bottom - y;
  if (!shift && spare > 90) await drawCard(canvas, info, options, Math.round(spare * 0.45));
}

// Everything the card shows about a day, gathered once.
export function cardInfo(day, data) {
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = atNoon(day.date, i - 6);
    const key = store.today(date);
    return { label: dateText(date, { weekday: WT.lang() === 'ar' ? 'short' : 'narrow' }), minutes: minutesOf(data.days[key]?.watched || 0), current: key === day.key };
  });
  return {
    key: day.key,
    dateText: dateText(day.date, { weekday: 'long', day: 'numeric', month: 'long' }),
    minutes: minutesOf(day.seconds),
    videos: [...day.videos].sort((a, b) => b.seconds - a.seconds).map((v) => ({ id: v.id, title: v.media ? [v.title, v.channel].filter(Boolean).join(' · ') : v.title, minutes: minutesOf(v.seconds), ...(v.media ? { poster: v.media.poster } : {}) })),
    words: day.saved.filter((w) => !w.chunk).map((w) => w.word),
    saved: day.saved.length, // words and whole sentences
    reviews: day.reviewed,
    streak: store.streak(data.days, day.date),
    habit: Math.round(habit(data.days, data.prefs.goal, day.date).strength * 100),
    week
  };
}

// ---- the preview ----

const remembered = () => {
  try { return JSON.parse(localStorage.getItem('card')) || {}; } catch { return {}; }
};

export function openCard(day, data) {
  if (document.querySelector('.share-back')) return;
  const info = cardInfo(day, data);
  const options = {
    shape: 'post', showVideos: true, showWords: true, ...remembered(),
    theme: data.prefs.theme, dark: document.documentElement.classList.contains('dark')
  };
  const before = document.activeElement;
  const canvas = el('canvas', { role: 'img', 'aria-label': `${t('cardTitle')} · ${info.dateText}` });
  const status = el('p', { className: 'muted small status', role: 'status' });
  const controls = el('div', { className: 'controls' });
  let drawing = 0;

  async function draw() {
    const mine = ++drawing;
    const next = document.createElement('canvas');
    await drawCard(next, info, options);
    if (mine !== drawing) return;
    canvas.width = next.width;
    canvas.height = next.height;
    canvas.getContext('2d').drawImage(next, 0, 0);
    canvas.dataset.ready = `${options.shape}-${options.theme}-${options.dark}-${options.showVideos}-${options.showWords}`;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) canvas.animate([{ opacity: 0.35, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.16,1,.3,1)' });
  }

  function set(patch) {
    Object.assign(options, patch);
    const { shape, showVideos, showWords } = options;
    localStorage.setItem('card', JSON.stringify({ shape, showVideos, showWords }));
    status.textContent = '';
    drawControls();
    draw();
  }

  const png = () => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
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

  const segment = (label, value, options_, pick) => el('div', { className: 'group' }, el('span', { textContent: label }),
    el('div', { className: 'seg', role: 'group', 'aria-label': label }, options_.map(([v, text]) => el('button', { type: 'button', textContent: text, 'data-value': String(v), 'aria-pressed': String(v === value), onclick: () => pick(v) }))));
  const toggle = (name_, label) => el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: options[name_], onchange: (e) => set({ [name_]: e.target.checked }) }), el('span', { textContent: label }));
  const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn ${kind}`, textContent: text, onclick });

  function drawControls() {
    controls.replaceChildren(
      el('header', {}, el('h2', { textContent: t('cardTitle') }), iconButton('close', t('close'), close)),
      el('p', { className: 'muted small', textContent: t('cardNote') }),
      segment(t('shape'), options.shape, ['post', 'story', 'square'].map((v) => [v, t(`sh_${v}`)]), (shape) => set({ shape })),
      segment(t('appearance'), options.dark, [[false, t('ap_light')], [true, t('ap_dark')]], (dark) => set({ dark })),
      el('div', { className: 'group' }, el('span', { textContent: t('theme') }), WT.swatches(options.theme, (theme) => set({ theme }))),
      toggle('showVideos', t('showVideos')),
      toggle('showWords', t('showWords')),
      el('div', { className: 'row' },
        button(t('saveImage'), save, 'primary save'),
        button(t('copyImage'), copy, 'copy'),
        canShare ? button(t('shareImage'), share, 'send') : null),
      status);
  }

  const dialog = el('div', { className: 'share', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('cardTitle') }, el('div', { className: 'preview' }, canvas), controls);
  const back = el('div', { className: 'share-back' }, dialog);
  function close() {
    back.remove();
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('hashchange', close);
    before?.focus?.();
  }
  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    // Focus stays inside the dialog while it is open.
    const stops = [...dialog.querySelectorAll('button, input')];
    const edge = event.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement === edge || !dialog.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? stops.at(-1) : stops[0]).focus();
    }
  }
  back.addEventListener('pointerdown', (event) => { if (event.target === back) close(); });
  document.addEventListener('keydown', onKey, true);
  addEventListener('hashchange', close);
  drawControls();
  document.body.append(back);
  controls.querySelector('.save').focus();
  draw();
}
