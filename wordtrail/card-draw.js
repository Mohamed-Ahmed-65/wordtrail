// The day card as a picture: each section says how tall it is and draws itself, so the card can be as long as the day.
// A look decides the paper, the panels and the few sections that it draws its own way; the rest is shared.
import { thumbs } from './history.js';
import { KIND_ICONS } from './addtime.js';
import { dirOf, trailHead, trailStops, receiptTotal, receiptWatched, receiptWords, receiptReviews, slip, barcode, bentoGrid, posterHead, posterWords } from './card-more.js';

const WT = globalThis.WT;

export const WIDTH = 1080;
// `full` has no fixed height: it is as long as what was done.
export const SHAPES = { full: null, post: 1350, story: 1920, square: 1080 };
export const SECTIONS = ['day', 'watched', 'words', 'sentences', 'reviews', 'tenses', 'week', 'note'];
export const PICTURES = ['own', 'video', 'none'];
// A magazine page, frosted glass over a photo, or a night widget. `dark` is how the look is meant to be seen
// first, `hue` its own colour, `cover` how much of each shape its picture takes.
export const LOOKS = {
  magazine: { dark: false, hue: [27, 27, 1.1], cover: { full: 600, story: 620, post: 360, square: 250 } },
  glass: { dark: true, hue: [128, 95, 1], cover: { full: 520, story: 640, post: 250, square: 120 } },
  night: { dark: true, hue: [256, 75, 1.1], cover: { full: 500, story: 560, post: 250, square: 120 } },
  // built differently: these place the picture themselves, so none of them reserves a window for it
  trail: { dark: true, hue: [165, 122, 1] },
  receipt: { dark: false, hue: [42, 250, 1] },
  bento: { dark: false, hue: [285, 95, 1] },
  poster: { dark: true, hue: [285, 95, 1.05], order: ['day', 'words'] }
};
// The order a look puts the sections in, until one of them has been moved by hand.
export function orderFor(look, order = []) {
  const moved = order.length && order.join() !== SECTIONS.join();
  return [...new Set([...(moved ? order : LOOKS[look]?.order || []), ...SECTIONS])];
}
const PAD = 64;
const INNER = WIDTH - PAD * 2;
const SIDE = 28; // how far a panel reaches past what is written on it
const SANS = '"Segoe UI", "Noto Sans Arabic", system-ui, sans-serif';
const SERIF = 'Georgia, "Noto Naskh Arabic", "Segoe UI", serif';
const MONO = '"Cascadia Mono", Consolas, "Courier New", monospace';
// Four sizes of text, the space between panels (`gap`), inside them (`pad`) and under the header (`top`).
const SIZES = {
  comfy: { hero: 200, title: 44, body: 30, small: 24, gap: 20, pad: 32, top: 40, columns: 4, thumb: 208 },
  compact: { hero: 160, title: 40, body: 27, small: 22, gap: 16, pad: 24, top: 28, columns: 5, thumb: 168 }
};
// How long a list may be before it is cut, on a card of fixed height.
const LISTS = ['watched', 'words', 'sentences', 'tenses'];

// A tint is '' (the look's own colour), a theme's name, or 'h:123' for any hue at all.
export function hueOf(look, tint) {
  const any = /^h:(\d{1,3})$/.exec(tint || '');
  if (any) return [any[1] % 360, (Number(any[1]) + 60) % 360, 1];
  return WT.THEMES[tint] || LOOKS[look].hue;
}

function palette(look, [h, hint, strength = 1], dark) {
  const k = Math.min(Math.max(strength, 0.12), 1.3);
  const c = (l, chroma, hue = h, alpha) => `oklch(${l}% ${+chroma.toFixed(3)} ${hue}${alpha === undefined ? '' : ` / ${alpha}`})`;
  const a = (l, chroma, hue = h, alpha) => c(l, chroma * k, hue, alpha); // as strong as the colour chosen
  if (look === 'trail') {
    const ground = dark
      ? { bg: c(23, 0.055), surface: c(29, 0.058), text: c(97, 0.016, 140), muted: c(79, 0.055), soft: c(33, 0.06), line: c(40, 0.06), accent: a(88, 0.17, hint), onAccent: c(23, 0.055), mid: c(55, 0.08) }
      : { bg: c(95.5, 0.028), surface: c(99, 0.008), text: c(25, 0.055), muted: c(45, 0.05), soft: c(90, 0.05), line: c(83, 0.05), accent: a(50, 0.14, hint), onAccent: c(99, 0.006), mid: c(70, 0.08) };
    return { ...ground, hint: ground.accent, hintSoft: ground.soft, veil: ground.bg, clear: c(dark ? 23 : 95.5, dark ? 0.055 : 0.028, h, 0) };
  }
  if (look === 'receipt') {
    const paper = dark
      ? { surface: c(21, 0.006, 60), text: c(93, 0.012, 85), muted: c(68, 0.014, 75), soft: c(28, 0.008, 60), line: c(55, 0.012, 75), accent: a(70, 0.17), onAccent: c(16, 0.02), bg: a(28, 0.09) }
      : { surface: c(98.4, 0.006, 90), text: c(23, 0.012, 60), muted: c(46, 0.014, 60), soft: c(92.5, 0.01, 80), line: c(62, 0.014, 70), accent: a(52, 0.19), onAccent: c(99, 0.006), bg: a(68, 0.15) };
    return { ...paper, hint: paper.accent, hintSoft: paper.soft, mid: paper.muted };
  }
  if (look === 'bento') {
    const tiles = dark
      ? { bg: c(13, 0.012), surface: c(20.5, 0.018), text: c(96, 0.008), muted: c(73, 0.03), soft: c(27, 0.035), line: c(30, 0.03), accent: a(72, 0.17), onAccent: c(16, 0.04), tint1: a(30, 0.09, hint), tint2: a(29, 0.08), mid: a(48, 0.13), glow: a(72, 0.17) }
      : { bg: c(93.5, 0.016), surface: c(99.4, 0.003), text: c(22, 0.035), muted: c(48, 0.035), soft: c(91, 0.038), line: c(88, 0.025), accent: a(52, 0.2), onAccent: c(98.5, 0.008), tint1: a(92, 0.09, hint), tint2: a(91, 0.06), mid: a(76, 0.11), glow: a(52, 0.2) };
    return { ...tiles, hint: tiles.accent, hintSoft: tiles.tint1 };
  }
  if (look === 'poster') {
    const ink = dark
      ? { bg: a(45, 0.19), text: c(98.5, 0.008), muted: c(87, 0.055), soft: c(98, 0.01, h, 0.14), line: c(98, 0.01, h, 0.24), accent: a(91, 0.17, hint), onAccent: a(36, 0.17) }
      : { bg: a(92, 0.1, hint), text: a(27, 0.14), muted: a(43, 0.11), soft: a(30, 0.14, h, 0.1), line: a(30, 0.14, h, 0.22), accent: a(50, 0.22), onAccent: c(98, 0.01) };
    return { ...ink, surface: ink.bg, hint: ink.accent, hintSoft: ink.soft, mid: ink.muted };
  }
  if (look === 'magazine') {
    const paper = dark
      ? { bg: c(17, 0.012, 60), surface: c(21, 0.014, 60), text: c(94, 0.016, 85), muted: c(73, 0.022, 75), soft: c(28, 0.02, 60), line: c(94, 0.016, 85, 0.22), accent: a(68, 0.17), onAccent: c(16, 0.02, 60), veil: c(17, 0.012, 60, 0.75), clear: c(17, 0.012, 60, 0) }
      : { bg: c(96.3, 0.016, 85), surface: c(99, 0.006, 85), text: c(22, 0.018, 60), muted: c(45, 0.028, 60), soft: c(91, 0.024, 80), line: c(22, 0.018, 60, 0.2), accent: a(52, 0.19), onAccent: c(97.5, 0.012, 85), veil: c(96.3, 0.016, 85, 0.75), clear: c(96.3, 0.016, 85, 0) };
    return { ...paper, hint: paper.accent, hintSoft: paper.soft, mid: dark ? c(50, 0.03, 70) : c(76, 0.045, 75) };
  }
  if (look === 'glass') {
    const pane = dark
      ? { bg: c(19, 0.03), surface: c(15, 0.02, h, 0.4), text: c(98, 0.006), muted: c(98, 0.008, h, 0.76), soft: c(98, 0.008, h, 0.15), line: c(98, 0.008, h, 0.2), accent: a(88, 0.15), onAccent: c(19, 0.04), mid: c(98, 0.008, h, 0.42), veil: 'rgba(0, 0, 0, .5)', clear: 'rgba(0, 0, 0, 0)' }
      : { bg: c(90, 0.035), surface: c(98.5, 0.008, h, 0.58), text: c(21, 0.028), muted: c(21, 0.028, h, 0.74), soft: c(21, 0.028, h, 0.09), line: c(21, 0.028, h, 0.16), accent: a(45, 0.14), onAccent: c(98, 0.01), mid: c(21, 0.028, h, 0.38), veil: 'rgba(255, 255, 255, .62)', clear: 'rgba(255, 255, 255, 0)' };
    return { ...pane, hint: pane.accent, hintSoft: pane.soft, sun: a(78, 0.14, hint) };
  }
  const sky = dark
    ? { bg: c(12.5, 0.018), surface: c(19.5, 0.024), text: c(97, 0.008), muted: c(74, 0.03), soft: c(27, 0.032), line: c(100, 0, h, 0.09), accent: a(81, 0.12), onAccent: c(16, 0.04), mid: a(52, 0.13), glow: a(62, 0.2), fade: a(62, 0.2, h, 0), veil: c(12.5, 0.018, h, 0.7), clear: c(12.5, 0.018, h, 0) }
    : { bg: c(94.5, 0.022), surface: c(99.3, 0.005), text: c(23, 0.032), muted: c(47, 0.035), soft: c(91, 0.032), line: c(23, 0.032, h, 0.1), accent: a(49, 0.17), onAccent: c(98, 0.01), mid: a(74, 0.1), glow: a(78, 0.14), fade: a(78, 0.14, h, 0), veil: c(94.5, 0.022, h, 0.72), clear: c(94.5, 0.022, h, 0) };
  return { ...sky, hint: sky.accent, hintSoft: sky.soft, sun: a(dark ? 83 : 72, 0.16, hint) };
}

const pictures = new Map(); // video id -> picture, or null when it cannot be had
async function picture({ id, poster }) {
  if (!pictures.has(id)) {
    pictures.set(id, (async () => {
      // a poster is asked for large first: the small one is what the pages show
      const posters = [poster?.replace('/w342/', '/w780/').replace('/medium_portrait/', '/original_untouched/'), poster].filter(Boolean);
      for (const source of poster === undefined ? thumbs(id) : [...new Set(posters)]) {
        try {
          const response = await fetch(source);
          if (response.ok) return await createImageBitmap(await response.blob());
        } catch { /* try the next size */ }
      }
      return null;
    })());
  }
  return pictures.get(id);
}

// One's own photo, kept by the page as an address holding the picture itself.
let own = { from: '', bitmap: null };
async function ownPicture(from) {
  if (own.from !== from) {
    try {
      own = { from, bitmap: await createImageBitmap(await (await fetch(from)).blob()) };
    } catch { return null; }
  }
  return own.bitmap;
}

const filterOf = (options) => (options.filter === 'mono' || options.filter === 'tint' ? options.filter : 'none');

// Fills a frame with a picture, trimming what sticks out; `focus` chooses which part stays, top to bottom.
function fill(ctx, bitmap, x, y, width, height, { focus = 0.5, filter = 'none', tint = '', blur = 0 } = {}) {
  const scale = Math.max(width / bitmap.width, height / bitmap.height) * (blur ? 1 + blur / 250 : 1);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  const zoom = ctx.getTransform().a; // a filter counts in real pixels, whatever the scale
  const grey = filter === 'none' ? '' : 'grayscale(1) contrast(1.12)';
  const left = x + (width - w) / 2;
  const top = y + (height - h) * focus;
  if (blur * zoom >= 6) {
    // A blurred picture has no fine detail to keep, so it is blurred small and stretched: many times faster.
    const by = Math.min(1, 4 / (blur * zoom)) * zoom;
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(width * by));
    small.height = Math.max(1, Math.round(height * by));
    const soft = small.getContext('2d');
    soft.filter = [grey, `blur(${blur * by}px)`].join(' ').trim();
    soft.drawImage(bitmap, (left - x) * by, (top - y) * by, w * by, h * by);
    ctx.drawImage(small, x, y, width, height);
  } else {
    ctx.filter = [grey, blur ? `blur(${blur * zoom}px)` : ''].join(' ').trim() || 'none';
    ctx.drawImage(bitmap, left, top, w, h);
    ctx.filter = 'none';
  }
  if (filter === 'tint') {
    ctx.globalCompositeOperation = 'color';
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, width, height);
  }
  ctx.restore();
}

// The same picture on a sheet of its own, melting away from `from` (0 to 1) to the bottom.
function melting(target, bitmap, width, height, from, options) {
  const scale = target.getTransform().a;
  const tall = Math.ceil(height);
  const sheet = document.createElement('canvas');
  sheet.width = width * scale;
  sheet.height = tall * scale;
  const ctx = sheet.getContext('2d');
  ctx.scale(scale, scale);
  fill(ctx, bitmap, 0, 0, width, tall, options);
  const fade = ctx.createLinearGradient(0, tall * from, 0, tall);
  fade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  fade.addColorStop(1, 'rgba(0, 0, 0, 1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, tall);
  target.drawImage(sheet, 0, 0, width, tall);
}

const arabic = /[\u0600-\u06FF]/;

// Drawing in terms of "from the side the language starts on".
function pen(ctx, rtl, family = SANS) {
  const at = (from) => (rtl ? WIDTH - PAD - from : PAD + from);
  const left = (from, width) => (rtl ? WIDTH - PAD - from - width : PAD + from);
  // Arabic has no black weight and no matching serif here: it stays in the plain family, at bold at most.
  const font = (text, size, weight = 400, { serif = false, italic = false } = {}) => {
    const plain = arabic.test(text);
    ctx.font = `${italic && !plain ? 'italic ' : ''}${plain ? Math.min(weight, 700) : weight} ${size}px ${plain ? SANS : serif ? SERIF : family}`;
  };
  const widthOf = (text, size, weight, face) => { font(text, size, weight, face); return ctx.measureText(text).width; };
  const cut = (text, width, size, weight, face) => {
    if (widthOf(text, size, weight, face) <= width) return text;
    let short = text;
    while (short.length > 1 && widthOf(`${short}…`, size, weight, face) > width) short = short.slice(0, -1);
    return `${short.trimEnd()}…`;
  };
  const wrap = (text, width, size, weight, most = 2, face) => {
    const out = [''];
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (widthOf(next, size, weight, face) <= width || !out.at(-1)) out[out.length - 1] = next;
      else if (out.length < most) out.push(word);
      else { out[out.length - 1] = `${out.at(-1)} ${word}`; break; }
    }
    return out.map((line) => cut(line, width, size, weight, face));
  };
  const box = (from, y, width, height, radius, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(left(from, width), y, width, height, radius);
    ctx.fill();
  };
  const frame = (from, y, width, height, radius, color, thick = 2) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = thick;
    ctx.beginPath();
    ctx.roundRect(left(from, width), y, width, height, radius);
    ctx.stroke();
  };
  // Writes at `from`; `toEnd` measures from the far side instead, `middle` centres on `from`.
  const write = (text, from, y, { size = 30, weight = 400, color, toEnd = false, middle = false, dir, serif, italic, spacing = 0, outline = 0 } = {}) => {
    font(text, size, weight, { serif, italic });
    ctx.fillStyle = color;
    ctx.direction = dir || (rtl ? 'rtl' : 'ltr');
    ctx.textAlign = middle ? 'center' : (rtl !== toEnd ? 'right' : 'left');
    ctx.letterSpacing = `${spacing}px`;
    const x = toEnd ? (rtl ? PAD + from : WIDTH - PAD - from) : at(from);
    if (outline) {
      ctx.strokeStyle = color;
      ctx.lineWidth = outline;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    } else ctx.fillText(text, x, y);
    ctx.letterSpacing = '0px';
  };
  const dot = (from, y, radius, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(at(from), y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  // Fills its frame and keeps its shape, trimming what sticks out.
  const image = (bitmap, from, y, width, height, radius, empty, letter, letterColor) => {
    const x = left(from, width);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.clip();
    ctx.fillStyle = empty;
    ctx.fillRect(x, y, width, height);
    if (bitmap) fill(ctx, bitmap, x, y, width, height);
    else if (letter) write(letter, from + width / 2, y + height / 2 + Math.min(width, height) / 8, { size: Math.min(width, height) / 3, weight: 700, color: letterColor, middle: true, dir: dirOf(letter) });
    ctx.restore();
  };
  // One of the app's own icons, centred on `from`.
  const icon = (name, from, y, size, color) => {
    const shape = WT.icon(name).querySelector('path').getAttribute('d');
    ctx.save();
    ctx.translate(at(from) - size / 2, y - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(shape));
    ctx.restore();
  };
  // A ring filled as far as `done` (0 to 1), with a tick once it is full.
  const ring = (from, y, radius, done, track, color, inside) => {
    ctx.lineWidth = Math.round(radius / 5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = track;
    ctx.beginPath();
    ctx.arc(at(from), y, radius - ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.stroke();
    if (done > 0) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(at(from), y, radius - ctx.lineWidth / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * done);
      ctx.stroke();
    }
    if (done >= 1) icon('check', from, y, radius, inside);
    else write(`${Math.round(100 * done)}%`, from, y + radius * 0.14, { size: Math.round(radius * 0.4), weight: 700, color: inside, middle: true, dir: 'ltr' });
  };
  return { ctx, rtl, at, left, widthOf, cut, wrap, box, frame, write, dot, image, icon, ring };
}

// ---- the sections ----
// Each returns { height, draw(y), shown } or null when there is nothing to say.

function heading(env, key, shown, total, extra = '') {
  const { p, s, c, t, look } = env;
  const note = extra || (shown < total ? t('cardMore', { n: total - shown }) : total > 1 ? String(total) : '');
  const height = s.body + (look === 'magazine' ? 40 : 32);
  return {
    height,
    draw(y) {
      const title = look === 'receipt' ? t(key).toUpperCase() : t(key);
      const heavy = look === 'magazine' ? 900 : 700;
      p.write(title, 0, y + s.body, { size: s.body, weight: heavy, color: c.text });
      if (note) p.write(note, 0, y + s.body, { size: s.small, color: c.muted, toEnd: true });
      if (look !== 'magazine') return;
      // a short bar of colour under the title, and a hair line out to the note
      p.box(0, y + s.body + 12, 56, 6, 0, c.accent);
      const from = p.widthOf(title, s.body, heavy) + 24;
      const to = INNER - (note ? p.widthOf(note, s.small) + 24 : 0);
      if (to - from > 40) p.box(from, y + s.body * 0.66, to - from, 2, 0, c.line);
    }
  };
}

const figuresOf = (env, info) => [
  [String(info.streak), env.t('cardStreakLabel')],
  [`${info.habit}%`, env.t('cardHabit')],
  [String(info.watched.length), env.t(`${info.split.study ? 'cardDone' : 'cardThing'}${info.watched.length === 1 ? '1' : info.split.study ? '' : 's'}`)]
];

// Where the time went, when not all of it was YouTube.
function splitOf(env, info) {
  const { p, s, c, t } = env;
  const parts = ['video', 'film', 'series', 'study'].filter((kind) => info.split[kind]).map((kind) => ({ kind, minutes: info.split[kind] }));
  if (!parts.some((part) => part.kind !== 'video')) return { height: 0, draw() {} };
  return {
    height: 28 + 14 + 20 + s.small,
    draw(y) {
      let at = y + 28;
      const color = { video: c.text, film: c.muted, series: c.mid, study: c.accent };
      const total = parts.reduce((sum, part) => sum + part.minutes, 0);
      const room = INNER - (parts.length - 1) * 6;
      let from = 0;
      parts.forEach((part) => {
        const length = Math.max(12, (part.minutes / total) * room);
        p.box(from, at, Math.min(length, INNER - from), 14, 7, color[part.kind]);
        from += length + 6;
      });
      at += 14 + 20 + s.small;
      let legend = 0;
      for (const part of parts) {
        const label = `${t(`kind_${part.kind}`)} ${t('minShort', { n: part.minutes })}`;
        p.dot(legend + 8, at - s.small * 0.32, 8, color[part.kind]);
        p.write(label, legend + 26, at, { size: s.small, color: c.muted });
        legend += 26 + p.widthOf(label, s.small) + 40;
      }
    }
  };
}

const goalText = (env, info) => env.t(info.minutes >= info.goal ? 'cardGoalDone' : 'cardGoal', { n: info.goal });
const minutesWord = (env, info) => env.t(info.minutes === 1 ? 'cardMinute1' : 'cardMinutes');

// A front page: an enormous figure, the headline beside it, the facts in one line.
function headline(env, info) {
  const { p, s, c, t } = env;
  const number = String(info.minutes);
  const big = Math.round(s.hero * (env.tight ? 1 : 1.3));
  const spacing = -Math.round(big / 28);
  const beside = p.widthOf(number, big, 900) + 36;
  const lines = p.wrap(minutesWord(env, info), INNER - beside, s.title + 20, 900, 2);
  const facts = [goalText(env, info), `${info.streak} ${t('cardStreakLabel')}`, `${info.habit}% ${t('cardHabit')}`].join('  ·  ');
  const rows = p.wrap(facts, INNER, s.body, 400, 2, { serif: true });
  const top = Math.round(big * 0.8);
  const split = splitOf(env, info);
  return {
    height: top + 28 + rows.length * (s.body + 14) + split.height,
    draw(y) {
      p.write(number, 0, y + top, { size: big, weight: 900, color: c.accent, dir: 'ltr', spacing });
      const step = s.title + 30;
      lines.forEach((line, n) => p.write(line, beside, y + top - (lines.length - 1 - n) * step - 8, { size: s.title + 20, weight: 900, color: c.text }));
      let at = y + top + 28 + s.body;
      for (const row of rows) { p.write(row, 0, at, { size: s.body, color: c.muted, serif: true }); at += s.body + 14; }
      split.draw(y + top + 28 + rows.length * (s.body + 14));
    }
  };
}

// Frosted glass, like a run's numbers over its photo: the total, then three readings and the way to the goal.
function readings(env, info) {
  const { p, s, c } = env;
  const figures = figuresOf(env, info);
  const big = s.title + 30;
  const air = env.tight ? 20 : 36;
  const done = Math.min(1, info.minutes / info.goal);
  const split = splitOf(env, info);
  const columns = s.title + s.small + 24;
  return {
    height: big + 14 + s.body + air + columns + air + 12 + split.height,
    draw(y) {
      const number = String(info.minutes);
      p.write(number, 0, y + big, { size: big + 14, weight: 800, color: c.accent, dir: 'ltr' });
      p.write(minutesWord(env, info), p.widthOf(number, big + 14, 800) + 20, y + big, { size: s.title, weight: 700, color: c.text });
      p.write(goalText(env, info), 0, y + big + 14 + s.body, { size: s.body, color: c.muted });
      let at = y + big + 14 + s.body + air;
      const width = INNER / 3;
      figures.forEach(([value, label], i) => {
        const from = i * width;
        if (i) p.box(from - 24, at + 4, 2, columns - 8, 0, c.line);
        p.write(label, from, at + s.small, { size: s.small, color: c.muted });
        p.write(value, from, at + s.small + s.title + 12, { size: s.title, weight: 700, color: c.text, dir: 'ltr' });
      });
      at += columns + air;
      p.box(0, at, INNER, 12, 6, c.soft);
      if (done > 0) p.box(0, at, Math.max(12, INNER * done), 12, 6, c.accent);
      split.draw(at + 12);
    }
  };
}

// A weather widget: the day's figure large and light, a glowing sun for the goal, three pills under them.
function forecast(env, info) {
  const { p, s, c } = env;
  const big = Math.round(s.hero * (env.tight ? 1.05 : 1.35));
  const radius = Math.round(s.hero * (env.tight ? 0.4 : 0.46));
  const air = env.tight ? 20 : 36;
  const figures = figuresOf(env, info);
  const pill = s.title + s.small + 36;
  const top = Math.round(big * 0.78) + s.body + 24;
  const split = splitOf(env, info);
  const done = Math.min(1, info.minutes / info.goal);
  return {
    height: Math.max(top, radius * 2) + air + pill + split.height,
    draw(y) {
      const number = String(info.minutes);
      const base = y + Math.round(big * 0.76);
      p.write(number, 0, base, { size: big, weight: 300, color: c.text, dir: 'ltr', spacing: -4 });
      p.write(minutesWord(env, info), 4, base + s.body + 22, { size: s.body, weight: 600, color: c.text });
      p.write(goalText(env, info), 4 + p.widthOf(minutesWord(env, info), s.body, 600) + 24, base + s.body + 22, { size: s.body, color: done >= 1 ? c.accent : c.muted });

      const x = INNER - radius;
      const middle = y + radius;
      const light = p.ctx.createRadialGradient(p.at(x), middle, radius * 0.3, p.at(x), middle, radius * 1.9);
      light.addColorStop(0, c.glow);
      light.addColorStop(1, c.fade);
      p.ctx.save();
      p.ctx.globalAlpha = 0.55;
      p.ctx.fillStyle = light;
      p.ctx.beginPath();
      p.ctx.arc(p.at(x), middle, radius * 1.9, 0, Math.PI * 2);
      p.ctx.fill();
      p.ctx.restore();
      p.ring(x, middle, radius, done, c.soft, c.sun, c.text);

      let at = y + Math.max(top, radius * 2) + air;
      const width = (INNER - 32) / 3;
      figures.forEach(([value, label], i) => {
        const from = i * (width + 16);
        p.box(from, at, width, pill, pill / 2, c.soft);
        p.write(value, from + width / 2, at + s.title + 10, { size: s.title, weight: 700, color: c.text, middle: true, dir: 'ltr' });
        p.write(p.cut(label, width - 24, s.small), from + width / 2, at + pill - 18, { size: s.small, color: c.muted, middle: true });
      });
      split.draw(at + pill);
    }
  };
}

function watched(env, info, limit) {
  const { p, s, c, t, images, look } = env;
  const list = info.watched.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, info.split.study ? 'sec_did' : 'sec_watched', list.length, info.watched.length);
  // A card of fixed size holds more as small rows two abreast, posters and all: a shelf would push the rest off.
  const wide = (item) => item.kind === 'video' || item.kind === 'study'; // a row, not a poster
  const posters = env.fixed ? [] : list.filter((item) => !wide(item));
  const videos = list.filter((item) => env.fixed || wide(item));
  const title = (item) => item.title || (item.how ? t(`at_${item.how}`) : t('videoUntitled'));
  const blocks = []; // { height, draw(y) }
  const min = (item) => t('minShort', { n: item.minutes });
  const sign = (item, from, y, width, height) => { if (item.how && !images.get(item.id)) p.icon(KIND_ICONS[item.how], from + width / 2, y + height / 2, height * 0.46, c.accent); };
  const initial = (item) => (item.how ? '' : title(item)[0]);

  if (posters.length === 1 && info.watched.filter((item) => !wide(item)).length === 1) {
    const [item] = posters;
    const width = Math.round(s.thumb * 0.8);
    const height = Math.round(width * 1.5);
    const from = width + 32;
    const lines = p.wrap(title(item), INNER - from, s.title, 700, 3);
    blocks.push({
      height,
      draw(y) {
        p.image(images.get(item.id), 0, y, width, height, 16, c.soft, title(item)[0], c.accent);
        lines.forEach((line, n) => p.write(line, from, y + s.title + n * (s.title + 10), { size: s.title, weight: 700, color: c.text, dir: dirOf(title(item)) }));
        let at = y + s.title + lines.length * (s.title + 10) + 8;
        if (item.runs) { p.write(item.runs, from, at, { size: s.body, color: c.muted, dir: 'ltr' }); at += s.body + 14; }
        p.write(min(item), from, at, { size: s.body, weight: 600, color: c.accent });
      }
    });
  } else if (posters.length) {
    const columns = s.columns;
    const width = Math.floor((INNER - (columns - 1) * 24) / columns);
    const height = Math.round(width * 1.5);
    const line = s.small + 10;
    for (let i = 0; i < posters.length; i += columns) {
      const row = posters.slice(i, i + columns).map((item) => ({ item, lines: p.wrap(title(item), width, s.small, 600, 2) }));
      const texts = Math.max(...row.map((cell) => cell.lines.length + (cell.item.runs ? 1 : 0))) + 1;
      blocks.push({
        height: height + 16 + texts * line,
        draw(y) {
          row.forEach(({ item, lines }, n) => {
            const from = n * (width + 24);
            p.image(images.get(item.id), from, y, width, height, 16, c.soft, title(item)[0], c.accent);
            let at = y + height + 16 + s.small;
            for (const text of lines) { p.write(text, from, at, { size: s.small, weight: 600, color: c.text, dir: dirOf(title(item)) }); at += line; }
            if (item.runs) { p.write(p.cut(item.runs, width, s.small), from, at, { size: s.small, color: c.muted, dir: 'ltr' }); at += line; }
            p.write(min(item), from, at, { size: s.small, weight: 600, color: c.accent });
          });
        }
      });
    }
  }

  if (env.fixed) {
    const width = (INNER - 32) / 2;
    const slot = 112; // a thumbnail is as wide as this; a poster stands in the middle of it
    for (let i = 0; i < videos.length; i += 2) {
      const row = videos.slice(i, i + 2);
      blocks.push({
        height: 72,
        draw(y) {
          row.forEach((item, n) => {
            const from = n * (width + 32);
            if (wide(item)) { p.image(images.get(item.id), from, y + 4, slot, 63, 10, c.soft, initial(item), c.accent); sign(item, from, y + 4, slot, 63); }
            else p.image(images.get(item.id), from + 32, y, 48, 72, 10, c.soft, initial(item), c.accent);
            const at = from + slot + 16;
            p.write(p.cut(title(item), width - slot - 16, s.small, 600), at, y + 30, { size: s.small, weight: 600, color: c.text, dir: dirOf(title(item)) });
            p.write(min(item), at, y + 62, { size: s.small, weight: 600, color: c.accent });
            const rest = item.runs || item.channel || (item.how && item.title ? t(`at_${item.how}`) : '');
            if (rest) {
              const after = p.widthOf(min(item), s.small, 600) + 16;
              p.write(p.cut(rest, width - slot - 16 - after, s.small), at + after, y + 62, { size: s.small, color: c.muted, dir: item.runs ? 'ltr' : dirOf(rest) });
            }
          });
        }
      });
    }
    return stack(head, blocks, 16, list.length);
  }

  // Full length: one row each. A magazine numbers them, glass shows each one's share of the time,
  // the night look gives each a tile with its minutes large at the end.
  const imageHeight = Math.round((s.thumb * 9) / 16);
  const number = look === 'magazine' ? 76 : 0;
  const textFrom = number + s.thumb + 28;
  const tail = look === 'night' ? 190 : 0;
  const longest = Math.max(1, ...list.map((item) => item.minutes));
  videos.forEach((item, i) => {
    const lines = p.wrap(title(item), INNER - textFrom - tail, s.body, 600, 2);
    const rest = item.channel || (item.how && item.title ? t(`at_${item.how}`) : '');
    blocks.push({
      height: imageHeight,
      draw(y) {
        if (look === 'night') p.box(-12, y - 12, INNER + 24, imageHeight + 24, 28, c.soft);
        if (number) {
          p.write(String(i + 1).padStart(2, '0'), 0, y + s.title, { size: s.title, weight: 900, color: c.accent, dir: 'ltr' });
          if (i) p.box(0, y - 14, INNER, 2, 0, c.line);
        }
        p.image(images.get(item.id), number, y, s.thumb, imageHeight, look === 'magazine' ? 4 : 18, c.soft, initial(item), c.accent);
        sign(item, number, y, s.thumb, imageHeight);
        const block = lines.length * (s.body + 8) + s.small + 6 + (look === 'glass' ? 18 : 0);
        const top = y + Math.max(0, (imageHeight - block) / 2) + s.body - 2;
        lines.forEach((line, n) => p.write(line, textFrom, top + n * (s.body + 8), { size: s.body, weight: 600, color: c.text, dir: dirOf(title(item)) }));
        const at = top + lines.length * (s.body + 8) + 2;
        let after = textFrom;
        if (tail) p.write(min(item), 20, y + imageHeight / 2 + s.title / 3, { size: s.title, weight: 700, color: c.accent, toEnd: true });
        else {
          p.write(min(item), textFrom, at, { size: s.small, weight: 600, color: c.accent });
          after += p.widthOf(min(item), s.small, 600) + 20;
        }
        if (rest) p.write(p.cut(rest, INNER - tail - after, s.small), after, at, { size: s.small, color: c.muted, dir: dirOf(rest) });
        if (look !== 'glass') return;
        p.box(textFrom, at + 12, INNER - textFrom, 8, 4, c.soft);
        p.box(textFrom, at + 12, Math.max(8, ((INNER - textFrom) * item.minutes) / longest), 8, 4, c.accent);
      }
    });
  });
  return stack(head, blocks, look === 'glass' ? 24 : look === 'night' ? 38 : 28, list.length);
}

// A heading and what hangs under it.
function stack(head, blocks, between, shown) {
  return {
    shown,
    height: head.height + blocks.reduce((sum, b) => sum + b.height, 0) + between * Math.max(0, blocks.length - 1),
    draw(y) {
      head.draw(y);
      let at = y + head.height;
      for (const block of blocks) { block.draw(at); at += block.height + between; }
    }
  };
}

function words(env, info, limit) {
  const { p, s, c, lang, look } = env;
  const list = info.words.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, 'sec_words', list.length, info.words.length);
  // The meaning is in the card's language; Arabic is never shown on an English card.
  const gloss = (w) => (lang === 'ar' ? w.meaning || w.definition : w.definition);
  const magazine = look === 'magazine';
  const gap = magazine ? 48 : 16;
  const width = (INNER - gap) / 2;
  const size = magazine ? s.title : s.body;
  const face = magazine ? { serif: true, italic: true } : {};
  const inset = magazine ? 0 : 26; // the night and glass looks give each word a tile
  const blocks = [];
  for (let i = 0; i < list.length; i += 2) {
    const row = list.slice(i, i + 2);
    const glossed = row.some(gloss);
    const height = size + (glossed ? s.small + 14 : 6) + (magazine ? 18 : 30);
    blocks.push({
      height,
      draw(y) {
        row.forEach((w, n) => {
          const from = n * (width + gap);
          const base = y + size + (magazine ? 0 : 10);
          if (magazine) p.box(from, y + height - 2, width, 2, 0, c.line);
          else p.box(from, y, width, height, 24, look === 'bento' && (i / 2 + n) % 2 ? c.tint2 : c.soft);
          p.write(p.cut(w.word, width - inset * 2, size, 700, face), from + inset, base, { size, weight: 700, color: c.text, dir: dirOf(w.word), ...face });
          const meaning = gloss(w);
          if (meaning) p.write(p.cut(meaning, width - inset * 2, s.small), from + inset, base + s.small + 14, { size: s.small, color: c.muted, dir: dirOf(meaning) });
        });
      }
    });
  }
  return stack(head, blocks, magazine ? 18 : 14, list.length);
}

function sentences(env, info, limit) {
  const { p, s, c, lang, fixed, look } = env;
  const list = info.sentences.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, 'sec_sentences', list.length, info.sentences.length);
  const face = look === 'magazine' ? { serif: true, italic: true } : {};
  const blocks = list.map((item) => {
    const lines = p.wrap(item.sentence, INNER - 28, s.body, 600, fixed ? 3 : 12, face);
    const meaning = lang === 'ar' && item.translation ? p.wrap(item.translation, INNER - 28, s.small, 400, fixed ? 2 : 8) : [];
    const height = lines.length * (s.body + 12) + meaning.length * (s.small + 10);
    return {
      height,
      draw(y) {
        p.box(0, y + 6, 6, height - 6, 3, c.accent); // a quotation's mark down the side
        let at = y + s.body;
        for (const line of lines) { p.write(line, 28, at, { size: s.body, weight: 600, color: c.text, dir: dirOf(item.sentence), ...face }); at += s.body + 12; }
        for (const line of meaning) { p.write(line, 28, at - 4, { size: s.small, color: c.muted, dir: dirOf(item.translation) }); at += s.small + 10; }
      }
    };
  });
  return stack(head, blocks, 28, list.length);
}

function reviews(env, info) {
  const { p, s, c, t, look } = env;
  const { count, remembered } = info.reviews;
  if (!count) return null;
  const head = heading(env, 'sec_reviews', 1, 1);
  const figures = [[String(count), t(count === 1 ? 'statReview1' : 'statReviews')], ...(remembered === null ? [] : [[`${remembered}%`, t('cardRemembered')]])];
  const big = look === 'magazine' ? s.title + 24 : s.title;
  const tile = big + s.small + 44;
  return stack(head, [{
    height: tile,
    draw(y) {
      const width = (INNER - 20) / 2;
      figures.forEach(([value, label], i) => {
        const from = i * (width + 20);
        if (look !== 'magazine') p.box(from, y, width, tile, 28, c.soft);
        const inset = look === 'magazine' ? 0 : 28;
        p.write(value, from + inset, y + big + 12, { size: big, weight: look === 'magazine' ? 900 : 700, color: c.accent, dir: 'ltr' });
        p.write(label, from + inset, y + tile - 16, { size: s.small, color: c.muted });
      });
    }
  }], 0, 1);
}

function tenses(env, info, limit) {
  const { p, s, c, t } = env;
  const list = info.tenses.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, 'sec_tenses', list.length, info.tenses.length);
  return stack(head, list.map((tense) => ({
    height: s.body + 6,
    draw(y) {
      p.write(t(tense.name), 0, y + s.body - 2, { size: s.body, weight: 600, color: c.text, dir: 'ltr' });
      p.box(400, y + s.body / 2 - 4, 360, 12, 6, c.soft);
      if (tense.right) p.box(400, y + s.body / 2 - 4, Math.max(12, (360 * tense.right) / tense.total), 12, 6, c.accent);
      p.write(t('cardRight', { r: tense.right, n: tense.total }), 0, y + s.body - 2, { size: s.small, color: c.muted, toEnd: true });
    }
  })), 18, list.length);
}

// The last seven days: bars in a magazine, a line over glass, capsules filling up at night.
function week(env, info) {
  const { p, s, c, t, lang, look } = env;
  if (!info.week.some((d) => d.minutes)) return null;
  const top = Math.max(1, ...info.week.map((d) => d.minutes));
  const head = heading(env, 'sec_week', 1, 1, look === 'glass' ? t('cardBest', { n: top }) : '');
  const step = INNER / 7;
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  const day = (d) => d.date.toLocaleDateString(locale, { weekday: lang === 'ar' ? 'short' : 'narrow' });
  const figure = (d, x, y, color) => p.write(String(d.minutes), x, y, { size: s.small, weight: d.current ? 700 : 400, color, middle: true, dir: 'ltr' });
  const label = (d, x, y) => p.write(day(d), x, y, { size: s.small, weight: d.current ? 700 : 400, color: d.current ? c.text : c.muted, middle: true });

  if (look === 'night' || look === 'bento') {
    const tall = 220;
    return stack(head, [{
      height: tall,
      draw(y) {
        const width = step - 20;
        info.week.forEach((d, i) => {
          const from = i * step + 10;
          const middle = i * step + step / 2;
          p.ctx.save();
          p.ctx.beginPath();
          p.ctx.roundRect(p.left(from, width), y, width, tall, width / 2);
          p.ctx.clip();
          p.box(from, y, width, tall, 0, c.soft);
          // water in the capsule, as high as the day went
          const water = d.minutes ? Math.max(18, (d.minutes / top) * (tall - 84)) : 0;
          p.box(from, y + tall - 46 - water, width, water + 46, 0, d.current ? c.glow : c.mid);
          const wet = look === 'bento' && d.current;
          p.ctx.restore();
          if (d.current) p.frame(from, y, width, tall, width / 2, c.accent, 3);
          label(d, middle, y + 40);
          figure(d, middle, y + tall - 16, wet ? c.onAccent : d.minutes ? c.text : c.muted);
        });
      }
    }], 0, 1);
  }

  const tall = look === 'glass' ? 140 : 112;
  return stack(head, [{
    height: s.small + 14 + tall + 18 + s.small,
    draw(y) {
      const floor = y + s.small + 14 + tall;
      const height = (d) => (d.minutes ? Math.max(14, (d.minutes / top) * tall) : 6);
      if (look === 'glass') {
        const points = info.week.map((d, i) => ({ d, x: p.at(i * step + step / 2), y: floor - (d.minutes / top) * tall }));
        const trace = () => {
          p.ctx.beginPath();
          points.forEach((point, i) => {
            if (!i) return p.ctx.moveTo(point.x, point.y);
            const before = points[i - 1];
            const half = (point.x - before.x) / 2;
            p.ctx.bezierCurveTo(before.x + half, before.y, point.x - half, point.y, point.x, point.y);
          });
        };
        trace();
        p.ctx.lineTo(points.at(-1).x, floor);
        p.ctx.lineTo(points[0].x, floor);
        p.ctx.fillStyle = c.soft;
        p.ctx.fill();
        trace();
        p.ctx.strokeStyle = c.text;
        p.ctx.lineWidth = 4;
        p.ctx.lineJoin = 'round';
        p.ctx.stroke();
        points.forEach(({ d, x, y: at }, i) => {
          p.ctx.fillStyle = d.current ? c.accent : c.text;
          p.ctx.beginPath();
          p.ctx.arc(x, at, d.current ? 11 : 5, 0, Math.PI * 2);
          p.ctx.fill();
          if (d.minutes) figure(d, i * step + step / 2, at - 18, d.current ? c.accent : c.muted);
        });
      } else {
        info.week.forEach((d, i) => {
          const middle = i * step + step / 2;
          p.box(middle - 44, floor - height(d), 88, height(d), 0, d.current ? c.accent : c.soft);
          if (d.minutes) figure(d, middle, floor - height(d) - 10, d.current ? c.text : c.muted);
        });
        p.box(0, floor, INNER, 2, 0, c.line);
      }
      info.week.forEach((d, i) => label(d, i * step + step / 2, floor + 18 + s.small - 4));
    }
  }], 0, 1);
}

function note(env, info, limit, options) {
  const { p, s, c, fixed } = env;
  const text = (options.note || '').trim();
  if (!text) return null;
  const lines = text.split('\n').flatMap((line) => p.wrap(line, INNER - 80, s.body, 400, fixed ? 3 : 20)).slice(0, fixed ? 4 : 40);
  const height = lines.length * (s.body + 14) + 56;
  return {
    shown: 1,
    height,
    draw(y) {
      if (env.look === 'glass') pane(env, y, height);
      else p.box(-SIDE, y, INNER + SIDE * 2, height, env.look === 'magazine' ? 6 : 36, c.hintSoft);
      lines.forEach((line, n) => p.write(line, 40, y + 28 + s.body + n * (s.body + 14), { size: s.body, color: c.text, dir: dirOf(line) }));
    }
  };
}

const DAY = { magazine: headline, glass: readings, night: forecast, trail: trailHead, receipt: receiptTotal, bento: bentoGrid, poster: posterHead };
const OWN = { trail: { watched: trailStops }, receipt: { watched: receiptWatched, words: receiptWords, reviews: receiptReviews }, poster: { words: posterWords } };
const SHARED = { watched, words, sentences, reviews, tenses, week, note };
const HELP = { heading, stack, split: splitOf, goalText, icons: KIND_ICONS, fill };
const BUILD = Object.fromEntries(SECTIONS.map((id) => [id, (env, info, limit, options) => {
  if (id === 'day') return DAY[env.look](env, info, { ...HELP, picked: pickedOf(env, options) });
  const own = OWN[env.look]?.[id];
  return own ? own(env, info, limit, HELP) : SHARED[id](env, info, limit, options);
}]));

const pickedOf = (env, options) => ({ focus: (options.focus ?? 50) / 100, filter: filterOf(options), tint: env.c.accent });

// Frosted glass: what lies behind, blurred, then a thin wash of colour and an edge.
function pane(env, y, height) {
  const { p, c, frost } = env;
  const x = PAD - SIDE;
  const width = INNER + SIDE * 2;
  p.ctx.save();
  p.ctx.beginPath();
  p.ctx.roundRect(x, y, width, height, 40);
  p.ctx.clip();
  p.ctx.drawImage(frost, 0, 0, frost.width, frost.height, 0, 0, WIDTH, frost.height * 4);
  p.ctx.fillStyle = c.surface;
  p.ctx.fillRect(x, y, width, height);
  p.ctx.restore();
  p.frame(-SIDE, y, width, height, 40, c.line);
}

// A section on a panel of its own; the note already is one. A magazine has no panels, only rules.
function framed(env, id, part) {
  const { p, s, c, look } = env;
  if (!part || id === 'note') return part;
  if (look === 'trail' || look === 'poster' || look === 'receipt') {
    // no panels: the sections stand apart by space, or by the perforations of a slip
    const above = look === 'trail' ? 12 : s.pad;
    return {
      shown: part.shown,
      height: part.height + above + 12,
      draw(y) {
        if (look === 'receipt') for (let x = 0; x < INNER; x += 22) p.box(x, y, 12, 3, 0, c.line);
        part.draw(y + above);
      }
    };
  }
  if (look === 'bento') {
    if (id === 'day') return part; // its tiles are its panels
    const height = part.height + s.pad * 2;
    return {
      shown: part.shown,
      height,
      draw(y) {
        p.box(-SIDE, y, INNER + SIDE * 2, height, 44, id === 'reviews' ? c.tint1 : c.surface);
        part.draw(y + s.pad);
      }
    };
  }
  if (look === 'magazine') {
    const above = id === 'day' ? 0 : s.pad;
    return {
      shown: part.shown,
      height: part.height + above + 8,
      draw(y) {
        if (id !== 'day') p.box(0, y, INNER, 4, 0, c.text);
        part.draw(y + above);
      }
    };
  }
  const pad = id === 'day' ? s.pad + 8 : s.pad;
  const height = part.height + pad * 2;
  return {
    shown: part.shown,
    height,
    draw(y) {
      if (look === 'glass') pane(env, y, height);
      else {
        p.box(-SIDE, y, INNER + SIDE * 2, height, 44, c.surface);
        p.frame(-SIDE, y, INNER + SIDE * 2, height, 44, c.line);
      }
      part.draw(y + pad);
    }
  };
}

// ---- the paper ----

function wash(ctx, x, y, radius, color, height, alpha = 1) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.restore();
}

function shade(ctx, c, height) {
  const top = ctx.createLinearGradient(0, 0, 0, height);
  top.addColorStop(0, c.veil);
  top.addColorStop(1, c.clear);
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, WIDTH, height);
}

// The tooth of real paper: a small tile of noise, laid over and over.
let grain = null;
function tooth(ctx, x, y, width, height) {
  if (!grain) {
    grain = document.createElement('canvas');
    grain.width = grain.height = 160;
    const g = grain.getContext('2d');
    const dots = g.createImageData(160, 160);
    let seed = 7;
    for (let i = 0; i < dots.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      dots.data.set([seed % 256, seed % 256, seed % 256, 9], i);
    }
    g.putImageData(dots, 0, 0);
  }
  ctx.save();
  ctx.imageSmoothingEnabled = false; // each speck stays a square when the card is painted larger, and the file smaller
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}

function background(env, shot, height, head, coverHeight, options) {
  const { p, c, look, dark } = env;
  const { ctx } = p;
  const picked = { focus: (options.focus ?? 50) / 100, filter: filterOf(options), tint: c.accent };
  const dim = (options.dim ?? 35) / 100;
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, WIDTH, height);
  if (look === 'magazine' && !dark) tooth(ctx, 0, 0, WIDTH, height);
  if (look === 'poster') tooth(ctx, 0, 0, WIDTH, height);
  if (look === 'receipt') {
    if (shot) {
      fill(ctx, shot, 0, 0, WIDTH, height, { ...picked, blur: 24 });
      ctx.fillStyle = dark ? 'rgba(0, 0, 0, .45)' : 'rgba(0, 0, 0, .16)';
      ctx.fillRect(0, 0, WIDTH, height);
    }
    slip(ctx, PAD - SIDE, PAD - 20, INNER + SIDE * 2, height - (PAD - 20) * 2, c.surface);
    if (!dark) tooth(ctx, PAD - SIDE, PAD - 20, INNER + SIDE * 2, height - (PAD - 20) * 2);
  } else if ((look === 'trail' || look === 'poster') && shot) {
    // the photo stays in the background, soaked in the card's own colour
    ctx.save();
    ctx.globalAlpha = Math.max(0.12, (look === 'poster' ? 0.95 : 0.8) - dim);
    melting(ctx, shot, WIDTH, Math.min(height, 1500), 0.3, { ...picked, filter: picked.filter === 'none' && look === 'poster' ? 'tint' : picked.filter, tint: look === 'poster' ? c.bg : c.accent });
    ctx.restore();
  }
  if (look === 'glass') {
    if (shot) {
      // blurred colour of the photo all the way down, the photo itself at the top
      fill(ctx, shot, 0, 0, WIDTH, height, { ...picked, blur: 90 });
      const reach = Math.min(height, Math.max(head + coverHeight + 560, Math.min(WIDTH * 1.5, (WIDTH * shot.height * 1.4) / shot.width)));
      melting(ctx, shot, WIDTH, reach, reach >= height ? 1 : 0.62, { ...picked, blur: options.blur ?? 0 });
    } else {
      const hue = (color, x, y, radius) => wash(ctx, x, y, radius, color, height, 0.55);
      hue(c.accent, WIDTH * 0.85, 120, 760);
      hue(c.sun, 80, Math.min(height, 900), 820);
      hue(c.accent, WIDTH * 0.7, height, 700);
    }
    ctx.fillStyle = dark ? `rgba(0, 0, 0, ${dim})` : `rgba(255, 255, 255, ${Math.min(0.88, dim + 0.18)})`;
    ctx.fillRect(0, 0, WIDTH, height);
    shade(ctx, c, 240);
  } else if (look === 'night') {
    if (shot) {
      melting(ctx, shot, WIDTH, head + coverHeight + 90, 0.45, picked);
      ctx.fillStyle = dark ? `rgba(0, 0, 0, ${dim * 0.6})` : `rgba(255, 255, 255, ${dim * 0.6})`;
      ctx.fillRect(0, 0, WIDTH, head + coverHeight);
      shade(ctx, c, 240);
    } else wash(ctx, p.rtl ? 0 : WIDTH, 0, 700, c.glow, height, 0.35);
    wash(ctx, WIDTH / 2, height + 120, 900, c.glow, height, dark ? 0.75 : 0.6); // the light along the horizon
  }
}

// The magazine's picture: across two thirds, with a column of colour beside it for the streak.
function cover(env, info, shot, y, height, options) {
  const { p, c, t } = env;
  const column = 320;
  const x = p.rtl ? column : 0;
  fill(p.ctx, shot, x, y, WIDTH - column, height, { focus: (options.focus ?? 50) / 100, filter: filterOf(options), tint: c.accent });
  p.ctx.fillStyle = c.accent;
  p.ctx.fillRect(p.rtl ? 0 : WIDTH - column, y, column, height);
  const middle = INNER + PAD - column / 2; // measured from the side the language starts on
  const size = Math.min(190, Math.round(height * 0.42));
  const lines = p.wrap(t('cardStreakLabel'), column - 56, 34, 700, 2);
  const block = size * 0.8 + 24 + lines.length * 44;
  const base = y + (height - block) / 2 + size * 0.76;
  p.write(String(info.streak), middle, base, { size, weight: 900, color: c.onAccent, middle: true, dir: 'ltr' });
  lines.forEach((line, n) => p.write(line, middle, base + 24 + 34 + n * 44, { size: 34, weight: 700, color: c.onAccent, middle: true }));
}

function masthead(env, info, date) {
  const { p, s, c, look, dark } = env;
  const y = PAD;
  const magazine = look === 'magazine';
  if (magazine) {
    p.write('WordTrail', 0, y + 52, { size: 64, weight: 900, color: c.text, dir: 'ltr', spacing: -2 });
    p.ctx.direction = 'ltr';
    const wide = p.widthOf('WordTrail', 64, 900) - 16;
    p.box(wide + 10, y + 36, 16, 16, 0, c.accent);
    p.write(date, 0, y + 48, { size: s.body, color: c.muted, toEnd: true, serif: true });
    p.box(0, y + 74, INNER, 6, 0, c.text);
    return;
  }
  if (look === 'receipt') {
    p.write('WORDTRAIL', INNER / 2, y + 62, { size: 60, weight: 800, color: c.text, middle: true, dir: 'ltr', spacing: 6 });
    p.write(date, INNER / 2, y + 108, { size: s.small, color: c.muted, middle: true });
    return;
  }
  const color = look === 'glass' && dark ? c.text : c.accent;
  [[8, 32, 6], [27, 22, 8], [50, 10, 10]].forEach(([x, dy, r]) => p.dot(x, y + dy, r, color));
  p.write('WordTrail', 72, y + 34, { size: s.body, weight: 700, color: c.text, dir: 'ltr' });
  p.write(date, 0, y + 34, { size: s.body, color: c.text, toEnd: true });
}

// ---- the card ----

// `options`: shape, look, tint, dark, lang, density, order, off, hidden (ids left out), title, note,
// and for the picture: picture ('own' | 'video' | 'none'), photo, filter, dim, blur, focus.
export async function drawCard(canvas, info, options) {
  const shape = options.shape in SHAPES ? options.shape : 'full';
  const look = options.look in LOOKS ? options.look : 'magazine';
  const fixed = SHAPES[shape];
  const lang = options.lang === 'en' ? 'en' : 'ar';
  const dark = typeof options.dark === 'boolean' ? options.dark : LOOKS[look].dark;
  const hidden = new Set(options.hidden || []);
  const kept = (list) => list.filter((item) => !hidden.has(item.id));
  const shown = { ...info, watched: kept(info.watched), words: kept(info.words), sentences: kept(info.sentences) };

  const pics = await Promise.all(shown.watched.map(async (item) => [item.id, item.picture ? await picture(item.picture) : null]));
  // One's own photo if that was asked for and there is one; else the thumbnail of what took most of the day.
  let shot = null;
  if (options.picture === 'own' && options.photo) shot = await ownPicture(options.photo);
  const mine = Boolean(shot);
  if (!shot && options.picture !== 'none') shot = pics.find(([, bitmap]) => bitmap)?.[1] || null;

  // Measuring needs a canvas; the real size is set once the height is known.
  canvas.width = WIDTH;
  canvas.height = 10;
  const ctx = canvas.getContext('2d');
  const s = SIZES[shape === 'square' || shape === 'post' || options.density === 'compact' ? 'compact' : 'comfy'];
  const c = palette(look, hueOf(look, options.tint), dark);
  const p = pen(ctx, lang === 'ar', look === 'receipt' ? MONO : SANS);
  const env = { p, s, c, look, dark, lang, fixed, tight: shape === 'square' || shape === 'post', t: (key, vars) => WT.tIn(lang, key, vars), images: new Map(pics), frost: null, shot, inner: INNER, side: SIDE };

  // the header: the name, the day, and a title of one's own; then room for the picture
  const heading_ = (options.title || '').trim();
  const titleLines = heading_ ? p.wrap(heading_, INNER, s.title, 700, 2) : [];
  const mast = look === 'magazine' ? 80 : look === 'receipt' ? 120 : 48;
  const headerHeight = mast + (titleLines.length ? 20 + titleLines.length * (s.title + 14) : 0);
  const footerHeight = s.small + (look === 'receipt' ? 112 : 0); // a receipt ends in its barcode
  const order = orderFor(look, options.order).filter((id) => BUILD[id] && !options.off?.[id]);
  const total = (sections) => sections.reduce((sum, x) => sum + s.gap + x.part.height, 0) - (sections.length ? s.gap : 0);

  // What goes on the card when the picture is this tall.
  function arrange(coverHeight) {
    const coverRoom = coverHeight + (coverHeight && look === 'magazine' ? 24 : 0);
    const around = PAD + headerHeight + coverRoom + s.top + footerHeight + s.gap + 16 + PAD; // the last line keeps clear of the panels
    const limits = Object.fromEntries(LISTS.map((id) => [id, shown[id].length]));
    const build = (id) => framed(env, id, BUILD[id](env, shown, limits[id], options));
    let sections = order.map((id) => ({ id, part: build(id) })).filter((x) => x.part);
    const count = sections.length;

    if (fixed) {
      // First one line of every section that fits, the summary and one's own note before the rest;
      // then the lists grow in turn for as long as there is room.
      const room = fixed - around;
      const wanted = sections;
      for (const id of LISTS) limits[id] = Math.min(1, shown[id].length);
      const first = (x) => (x.id === 'day' || x.id === 'note' ? 0 : 1);
      sections = [];
      for (const x of [...wanted].sort((a, b) => first(a) - first(b))) {
        x.part = build(x.id);
        sections.push(x);
        if (total(sections) > room && sections.length > 1) sections.pop();
      }
      sections.sort((a, b) => wanted.indexOf(a) - wanted.indexOf(b));
      let growing = sections.filter((x) => LISTS.includes(x.id));
      while (growing.length) {
        growing = growing.filter((x) => {
          if (limits[x.id] >= shown[x.id].length) return false;
          const before = x.part;
          limits[x.id]++;
          x.part = build(x.id);
          if (total(sections) <= room) return true;
          limits[x.id]--;
          x.part = before;
          return false;
        });
      }
    }
    // something did not fit on a card of this size
    const cut = sections.length < count || sections.some((x) => LISTS.includes(x.id) && x.part.shown < shown[x.id].length);
    return { coverHeight, coverRoom, around, sections, cut };
  }

  // On a card of fixed size the picture gives up room before anything of the day is left out.
  const tallest = (shot && LOOKS[look].cover?.[shape]) || 0;
  let plan;
  for (const share of fixed && tallest ? [1, 0.7, 0.45] : [1]) {
    plan = arrange(Math.round(tallest * share));
    if (!plan.cut) break;
  }
  const { coverHeight, coverRoom, around, sections } = plan;

  const height = fixed || Math.max(1080, Math.ceil(around + total(sections)));
  // Room left over goes between the sections, up to a point.
  const spare = Math.max(0, height - around - total(sections));
  const extra = Math.min(24, spare / (sections.length + 1));

  // Everything was measured on a card 1080 wide; painting it `scale` times as large only sharpens it.
  const scale = options.scale || 1;
  canvas.width = Math.round(WIDTH * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);
  ctx.textBaseline = 'alphabetic';
  background(env, shot, height, PAD + headerHeight, coverHeight, options);
  if (look === 'glass') {
    // a small, very soft copy of the paper for the panes to show through
    env.frost = document.createElement('canvas');
    env.frost.width = WIDTH / 4;
    env.frost.height = Math.ceil(height / 4);
    const soft = env.frost.getContext('2d');
    soft.filter = 'blur(3px)';
    soft.drawImage(canvas, 0, 0, env.frost.width, env.frost.height);
  }

  masthead(env, info, info.date.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));
  let y = PAD;
  titleLines.forEach((line, n) => p.write(line, look === 'receipt' ? INNER / 2 : 0, y + mast + 14 + s.title + n * (s.title + 14), { size: s.title, weight: 700, color: c.text, middle: look === 'receipt', dir: dirOf(heading_) }));
  y += headerHeight;
  if (shot && look === 'magazine') cover(env, info, shot, y + 24, coverHeight, options);
  y += coverRoom + s.top;

  sections.forEach(({ part }, i) => {
    if (i) y += s.gap + extra;
    part.draw(y);
    y += part.height;
  });

  if (look === 'receipt') barcode(ctx, PAD + 140, height - PAD - s.small - 96, INNER - 280, 66, info.key, c.text);
  p.write(WT.tIn(lang, 'cardFooter'), INNER / 2, height - PAD + (look === 'receipt' ? -8 : 8), { size: s.small, color: c.muted, middle: true });

  const listed = Object.fromEntries(sections.filter((x) => LISTS.includes(x.id)).map((x) => [x.id, x.part.shown]));
  return {
    height,
    cut: plan.cut,
    sections: sections.map((x) => x.id),
    shown: listed,
    // what there was to show, to tell whether anything was cut
    total: Object.fromEntries(LISTS.map((id) => [id, shown[id].length])),
    picture: mine ? 'own' : shot ? 'video' : 'none'
  };
}
