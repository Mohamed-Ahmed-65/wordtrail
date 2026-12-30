// The day card as a picture: each section says how tall it is and draws itself, so the card can be as long as the day.
import { thumbs } from './history.js';
import { KIND_ICONS } from './addtime.js';

const WT = globalThis.WT;

export const WIDTH = 1080;
// `full` has no fixed height: it is as long as what was done.
export const SHAPES = { full: null, post: 1350, story: 1920, square: 1080 };
export const SECTIONS = ['day', 'watched', 'words', 'sentences', 'reviews', 'tenses', 'week', 'note'];
const PAD = 64;
const INNER = WIDTH - PAD * 2;
const SIDE = 28; // how far a panel reaches past what is written on it
const FONT = '"Segoe UI", "Noto Sans Arabic", system-ui, sans-serif';
// Four sizes of text, the space between panels (`gap`), inside them (`pad`) and under the header (`top`).
const SIZES = {
  comfy: { hero: 200, title: 44, body: 30, small: 24, gap: 20, pad: 32, top: 40, columns: 4, thumb: 208 },
  compact: { hero: 160, title: 40, body: 27, small: 22, gap: 16, pad: 24, top: 28, columns: 5, thumb: 168 }
};
// How long a list may be before it is cut, on a card of fixed height.
const LISTS = ['watched', 'words', 'sentences', 'tenses'];

// The same tones as the pages, from the theme's two hues.
function palette([h, hint], dark) {
  const c = (l, chroma, hue = h) => `oklch(${l}% ${chroma} ${hue})`;
  // The day's summary sits on the theme's deep colour, light writing on it, in either appearance.
  const hero = dark
    ? { hero: c(31, 0.055), heroSoft: c(38, 0.058), heroText: c(97, 0.012), heroMuted: c(86, 0.04) }
    : { hero: c(41, 0.072), heroSoft: c(48, 0.07), heroText: c(98, 0.01), heroMuted: c(90, 0.035) };
  return dark
    ? { ...hero, bg: c(15, 0.012), surface: c(21.5, 0.016), glow: c(23, 0.032), soft: c(29, 0.028), line: c(32, 0.024), text: c(95, 0.008), muted: c(75, 0.02), accent: c(83, 0.068), mid: c(58, 0.06), hint: c(84, 0.095, hint), hintSoft: c(31, 0.04, hint) }
    : { ...hero, bg: c(95, 0.016), surface: c(99.3, 0.004), glow: c(91, 0.038), soft: c(93, 0.022), line: c(89, 0.018), text: c(24, 0.02), muted: c(47, 0.025), accent: c(46, 0.072), mid: c(72, 0.06), hint: c(80, 0.115, hint), hintSoft: c(93.5, 0.045, hint) };
}

const pictures = new Map(); // video id -> picture, or null when it cannot be had
async function picture({ id, poster }) {
  if (!pictures.has(id)) {
    pictures.set(id, (async () => {
      for (const source of poster === undefined ? thumbs(id) : [poster].filter(Boolean)) {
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

const arabic = /[\u0600-\u06FF]/;
// A title or a word keeps its own reading direction, whichever way the card reads.
const dirOf = (text) => (arabic.test(text) ? 'rtl' : 'ltr');

// Drawing in terms of "from the side the language starts on".
function pen(ctx, rtl) {
  const left = (from, width) => (rtl ? WIDTH - PAD - from - width : PAD + from);
  const font = (size, weight = 400) => { ctx.font = `${weight} ${size}px ${FONT}`; };
  const widthOf = (text, size, weight) => { font(size, weight); return ctx.measureText(text).width; };
  const cut = (text, width, size, weight) => {
    if (widthOf(text, size, weight) <= width) return text;
    let short = text;
    while (short.length > 1 && widthOf(`${short}…`, size, weight) > width) short = short.slice(0, -1);
    return `${short.trimEnd()}…`;
  };
  const wrap = (text, width, size, weight, most = 2) => {
    const out = [''];
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (widthOf(next, size, weight) <= width || !out.at(-1)) out[out.length - 1] = next;
      else if (out.length < most) out.push(word);
      else { out[out.length - 1] = `${out.at(-1)} ${word}`; break; }
    }
    return out.map((line) => cut(line, width, size, weight));
  };
  const box = (from, y, width, height, radius, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(left(from, width), y, width, height, radius);
    ctx.fill();
  };
  // Writes at `from`; `toEnd` measures from the far side instead, `middle` centres on `from`.
  const write = (text, from, y, { size = 30, weight = 400, color, toEnd = false, middle = false, dir } = {}) => {
    font(size, weight);
    ctx.fillStyle = color;
    ctx.direction = dir || (rtl ? 'rtl' : 'ltr');
    ctx.textAlign = middle ? 'center' : (rtl !== toEnd ? 'right' : 'left');
    const x = toEnd ? (rtl ? PAD + from : WIDTH - PAD - from) : (rtl ? WIDTH - PAD - from : PAD + from);
    ctx.fillText(text, x, y);
  };
  const dot = (from, y, radius, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(rtl ? WIDTH - PAD - from : PAD + from, y, radius, 0, Math.PI * 2);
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
    if (bitmap) {
      const scale = Math.max(width / bitmap.width, height / bitmap.height);
      ctx.drawImage(bitmap, x + (width - bitmap.width * scale) / 2, y + (height - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale);
    } else if (letter) {
      write(letter, from + width / 2, y + height / 2 + Math.min(width, height) / 8, { size: Math.min(width, height) / 3, weight: 700, color: letterColor, middle: true, dir: dirOf(letter) });
    }
    ctx.restore();
  };
  // One of the app's own icons, centred on `from`.
  const icon = (name, from, y, size, color) => {
    const shape = WT.icon(name).querySelector('path').getAttribute('d');
    ctx.save();
    ctx.translate((rtl ? WIDTH - PAD - from : PAD + from) - size / 2, y - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(shape));
    ctx.restore();
  };
  return { ctx, rtl, widthOf, cut, wrap, box, write, dot, image, icon };
}

// ---- the sections ----
// Each returns { height, draw(y), shown } or null when there is nothing to say.

function heading(env, key, shown, total) {
  const { p, s, c, t } = env;
  const height = s.body + 32;
  return {
    height,
    draw(y) {
      p.write(t(key), 0, y + s.body, { size: s.body, weight: 700, color: c.text });
      const note = shown < total ? t('cardMore', { n: total - shown }) : total > 1 ? String(total) : '';
      if (note) p.write(note, 0, y + s.body, { size: s.small, color: c.muted, toEnd: true });
    }
  };
}

function hero(env, info) {
  const { p, s, c, t } = env;
  const radius = Math.round(s.hero * 0.4);
  const goalAt = Math.round(s.hero * 0.76) + s.body + 24;
  const top = Math.max(goalAt + 10, radius * 2);
  const stats = [
    [String(info.streak), t('cardStreakLabel')],
    [`${info.habit}%`, t('cardHabit')],
    [String(info.watched.length), t(`${info.split.study ? 'cardDone' : 'cardThing'}${info.watched.length === 1 ? '1' : info.split.study ? '' : 's'}`)]
  ];
  const chip = s.title + s.small + 40;
  const parts = ['video', 'film', 'series', 'study'].filter((kind) => info.split[kind]).map((kind) => ({ kind, minutes: info.split[kind] }));
  const split = parts.some((part) => part.kind !== 'video') ? 28 + 16 + 20 + s.small : 0;
  return {
    height: top + 32 + chip + split,
    draw(y) {
      const number = String(info.minutes);
      const base = y + Math.round(s.hero * 0.76);
      p.write(number, 0, base, { size: s.hero, weight: 800, color: c.heroText, dir: 'ltr' });
      p.write(t(info.minutes === 1 ? 'cardMinute1' : 'cardMinutes'), p.widthOf(number, s.hero, 800) + 24, base, { size: s.body, weight: 600, color: c.heroText });
      const done = Math.min(1, info.minutes / info.goal);
      p.write(t(done >= 1 ? 'cardGoalDone' : 'cardGoal', { n: info.goal }), 0, y + goalAt, { size: s.body, color: done >= 1 ? c.hint : c.heroMuted });

      // today against the goal
      const x = p.rtl ? PAD + radius : WIDTH - PAD - radius;
      const middle = y + top / 2;
      p.ctx.lineWidth = Math.round(radius / 5);
      p.ctx.lineCap = 'round';
      p.ctx.strokeStyle = c.heroSoft;
      p.ctx.beginPath();
      p.ctx.arc(x, middle, radius - p.ctx.lineWidth / 2, 0, Math.PI * 2);
      p.ctx.stroke();
      if (done > 0) {
        p.ctx.strokeStyle = c.hint;
        p.ctx.beginPath();
        p.ctx.arc(x, middle, radius - p.ctx.lineWidth / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * done);
        p.ctx.stroke();
      }
      if (done >= 1) p.icon('check', INNER - radius, middle, radius, c.heroText);
      else p.write(`${Math.round(100 * done)}%`, INNER - radius, middle + s.body / 3, { size: s.body, weight: 700, color: c.heroText, middle: true, dir: 'ltr' });

      // three figures, each on a tile of its own
      let at = y + top + 32;
      const width = (INNER - 32) / 3;
      stats.forEach(([value, label], i) => {
        const from = i * (width + 16);
        p.box(from, at, width, chip, 24, c.heroSoft);
        p.write(value, from + 24, at + s.title + 10, { size: s.title, weight: 700, color: c.heroText, dir: 'ltr' });
        p.write(label, from + 24, at + chip - 18, { size: s.small, color: c.heroMuted });
      });
      at += chip;

      // where the time went
      if (!split) return;
      at += 28;
      const color = { video: c.heroText, film: c.heroMuted, series: c.mid, study: c.hint };
      const total = parts.reduce((sum, part) => sum + part.minutes, 0);
      const room = INNER - (parts.length - 1) * 6;
      let from = 0;
      parts.forEach((part) => {
        const length = Math.max(12, (part.minutes / total) * room);
        p.box(from, at, Math.min(length, INNER - from), 16, 8, color[part.kind]);
        from += length + 6;
      });
      at += 16 + 20 + s.small;
      let legend = 0;
      for (const part of parts) {
        const label = `${t(`kind_${part.kind}`)} ${t('minShort', { n: part.minutes })}`;
        p.dot(legend + 8, at - s.small * 0.32, 8, color[part.kind]);
        p.write(label, legend + 26, at, { size: s.small, color: c.heroMuted });
        legend += 26 + p.widthOf(label, s.small) + 40;
      }
    }
  };
}

function watched(env, info, limit) {
  const { p, s, c, t, images } = env;
  const list = info.watched.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, info.split.study ? 'sec_did' : 'sec_watched', list.length, info.watched.length);
  // A card of fixed size holds more as small rows two abreast; the square one has no height for a poster shelf.
  const wide = (item) => item.kind === 'video' || item.kind === 'study'; // a row, not a poster
  const posters = env.square ? [] : list.filter((item) => !wide(item));
  const videos = list.filter((item) => env.square || wide(item));
  const title = (item) => item.title || (item.how ? t(`at_${item.how}`) : t('videoUntitled'));
  const blocks = []; // { height, draw(y) }
  const min = (item) => t('minShort', { n: item.minutes });
  const sign = (item, from, y, width, height) => { if (item.how) p.icon(KIND_ICONS[item.how], from + width / 2, y + height / 2, height * 0.46, c.accent); };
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
    const columns = env.fixed ? 6 : s.columns;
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
            if (wide(item)) { p.image(images.get(item.id), from, y + 4, slot, 63, 10, c.soft); sign(item, from, y + 4, slot, 63); }
            else p.image(images.get(item.id), from + 32, y, 48, 72, 10, c.soft);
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

  const imageHeight = Math.round((s.thumb * 9) / 16);
  const textFrom = s.thumb + 28;
  for (const item of videos) {
    const lines = p.wrap(title(item), INNER - textFrom, s.body, 600, 2);
    blocks.push({
      height: imageHeight,
      draw(y) {
        p.image(images.get(item.id), 0, y, s.thumb, imageHeight, 14, c.soft, initial(item), c.accent);
        sign(item, 0, y, s.thumb, imageHeight);
        const block = lines.length * (s.body + 8) + s.small + 6;
        const top = y + Math.max(0, (imageHeight - block) / 2) + s.body - 2;
        lines.forEach((line, n) => p.write(line, textFrom, top + n * (s.body + 8), { size: s.body, weight: 600, color: c.text, dir: dirOf(title(item)) }));
        const at = top + lines.length * (s.body + 8) + 2;
        p.write(min(item), textFrom, at, { size: s.small, weight: 600, color: c.accent });
        const rest = item.channel || (item.how && item.title ? t(`at_${item.how}`) : '');
        if (rest) {
          const after = textFrom + p.widthOf(min(item), s.small, 600) + 20;
          p.write(p.cut(rest, INNER - after, s.small), after, at, { size: s.small, color: c.muted, dir: dirOf(rest) });
        }
      }
    });
  }
  return stack(head, blocks, 24, list.length);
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
  const { p, s, c, lang } = env;
  const list = info.words.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, 'sec_words', list.length, info.words.length);
  // The meaning is in the card's language; Arabic is never shown on an English card.
  const gloss = (w) => (lang === 'ar' ? w.meaning || w.definition : w.definition);
  const width = (INNER - 48) / 2;
  const blocks = [];
  for (let i = 0; i < list.length; i += 2) {
    const row = list.slice(i, i + 2);
    const glossed = row.some(gloss);
    blocks.push({
      height: s.body + (glossed ? s.small + 14 : 6),
      draw(y) {
        row.forEach((w, n) => {
          const from = n * (width + 48);
          p.dot(from + 6, y + s.body * 0.64, 6, c.hint);
          p.write(p.cut(w.word, width - 26, s.body, 700), from + 26, y + s.body, { size: s.body, weight: 700, color: c.text, dir: dirOf(w.word) });
          const meaning = gloss(w);
          if (meaning) p.write(p.cut(meaning, width - 26, s.small), from + 26, y + s.body + s.small + 10, { size: s.small, color: c.muted, dir: dirOf(meaning) });
        });
      }
    });
  }
  return stack(head, blocks, 22, list.length);
}

function sentences(env, info, limit) {
  const { p, s, c, lang, fixed } = env;
  const list = info.sentences.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, 'sec_sentences', list.length, info.sentences.length);
  const blocks = list.map((item) => {
    const lines = p.wrap(item.sentence, INNER, s.body, 600, fixed ? 3 : 12);
    const meaning = lang === 'ar' && item.translation ? p.wrap(item.translation, INNER, s.small, 400, fixed ? 2 : 8) : [];
    return {
      height: lines.length * (s.body + 12) + meaning.length * (s.small + 10),
      draw(y) {
        let at = y + s.body;
        for (const line of lines) { p.write(line, 0, at, { size: s.body, weight: 600, color: c.text, dir: dirOf(item.sentence) }); at += s.body + 12; }
        for (const line of meaning) { p.write(line, 0, at - 4, { size: s.small, color: c.muted, dir: dirOf(item.translation) }); at += s.small + 10; }
      }
    };
  });
  return stack(head, blocks, 28, list.length);
}

function reviews(env, info) {
  const { p, s, c, t } = env;
  const { count, remembered } = info.reviews;
  if (!count) return null;
  const head = heading(env, 'sec_reviews', 1, 1);
  const figures = [[String(count), t(count === 1 ? 'statReview1' : 'statReviews')], ...(remembered === null ? [] : [[`${remembered}%`, t('cardRemembered')]])];
  const tile = s.title + s.small + 44;
  return stack(head, [{
    height: tile,
    draw(y) {
      const width = (INNER - 20) / 2;
      figures.forEach(([value, label], i) => {
        const from = i * (width + 20);
        p.box(from, y, width, tile, 24, c.soft);
        p.write(value, from + 28, y + s.title + 12, { size: s.title, weight: 700, color: c.accent, dir: 'ltr' });
        p.write(label, from + 28, y + tile - 18, { size: s.small, color: c.muted });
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

function week(env, info) {
  const { p, s, c, lang } = env;
  if (!info.week.some((d) => d.minutes)) return null;
  const head = heading(env, 'sec_week', 1, 1);
  const tall = 112;
  const top = Math.max(1, ...info.week.map((d) => d.minutes));
  const step = INNER / 7;
  const locale = lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  return stack(head, [{
    height: s.small + 10 + tall + 14 + s.small,
    draw(y) {
      const floor = y + s.small + 10 + tall;
      info.week.forEach((d, i) => {
        const middle = i * step + step / 2;
        const height = d.minutes ? Math.max(14, (d.minutes / top) * tall) : 6;
        p.box(middle - 30, floor - height, 60, height, Math.min(14, height / 2), d.current ? c.accent : d.minutes >= info.goal ? c.mid : c.soft);
        if (d.minutes) p.write(String(d.minutes), middle, floor - height - 10, { size: s.small, weight: d.current ? 700 : 400, color: d.current ? c.text : c.muted, middle: true, dir: 'ltr' });
        p.write(d.date.toLocaleDateString(locale, { weekday: lang === 'ar' ? 'short' : 'narrow' }), middle, floor + 14 + s.small - 4, { size: s.small, weight: d.current ? 700 : 400, color: d.current ? c.text : c.muted, middle: true });
      });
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
      p.box(-SIDE, y, INNER + SIDE * 2, height, 36, c.hintSoft);
      lines.forEach((line, n) => p.write(line, 40, y + 28 + s.body + n * (s.body + 14), { size: s.body, color: c.text, dir: dirOf(line) }));
    }
  };
}

const BUILD = { day: hero, watched, words, sentences, reviews, tenses, week, note };

// A section on a panel of its own; the note already is one.
function framed(env, id, part) {
  const { p, s, c } = env;
  if (!part || id === 'note') return part;
  const pad = id === 'day' ? s.pad + 8 : s.pad;
  const height = part.height + pad * 2;
  return {
    shown: part.shown,
    height,
    draw(y) {
      p.box(-SIDE, y, INNER + SIDE * 2, height, 36, id === 'day' ? c.hero : c.surface);
      part.draw(y + pad);
    }
  };
}

// ---- the card ----

// `options`: shape, theme, dark, lang, density, order, off, hidden (ids left out), title, note.
export async function drawCard(canvas, info, options) {
  const shape = options.shape in SHAPES ? options.shape : 'full';
  const fixed = SHAPES[shape];
  const lang = options.lang === 'en' ? 'en' : 'ar';
  const hidden = new Set(options.hidden || []);
  const kept = (list) => list.filter((item) => !hidden.has(item.id));
  const shown = { ...info, watched: kept(info.watched), words: kept(info.words), sentences: kept(info.sentences) };

  const pics = await Promise.all(options.off?.watched ? [] : shown.watched.map(async (item) => [item.id, item.picture ? await picture(item.picture) : null]));

  // Measuring needs a canvas; the real size is set once the height is known.
  canvas.width = WIDTH;
  canvas.height = 10;
  const ctx = canvas.getContext('2d');
  const s = SIZES[shape === 'square' || shape === 'post' || options.density === 'compact' ? 'compact' : 'comfy'];
  const c = palette(WT.THEMES[options.theme] || WT.THEMES.sage, options.dark);
  const p = pen(ctx, lang === 'ar');
  const env = { p, s, c, lang, fixed, square: shape === 'square', t: (key, vars) => WT.tIn(lang, key, vars), images: new Map(pics) };

  // the header: the name, the day, and a title of one's own
  const heading_ = (options.title || '').trim();
  const titleLines = heading_ ? p.wrap(heading_, INNER, s.title, 700, 2) : [];
  const headerHeight = 48 + (titleLines.length ? 20 + titleLines.length * (s.title + 14) : 0);
  const footerHeight = s.small;

  const order = [...new Set([...(options.order || []), ...SECTIONS])].filter((id) => BUILD[id] && !options.off?.[id]);
  const limits = Object.fromEntries(LISTS.map((id) => [id, shown[id].length]));
  const build = (id) => framed(env, id, BUILD[id](env, shown, limits[id], options));
  let sections = order.map((id) => ({ id, part: build(id) })).filter((x) => x.part);
  const count = sections.length;
  const around = PAD + headerHeight + s.top + footerHeight + s.gap + 16 + PAD; // the last line keeps clear of the panels
  const total = () => sections.reduce((sum, x) => sum + s.gap + x.part.height, 0) - (sections.length ? s.gap : 0);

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
      if (total() > room && sections.length > 1) sections.pop();
    }
    sections.sort((a, b) => wanted.indexOf(a) - wanted.indexOf(b));
    let growing = sections.filter((x) => LISTS.includes(x.id));
    while (growing.length) {
      growing = growing.filter((x) => {
        if (limits[x.id] >= shown[x.id].length) return false;
        const before = x.part;
        limits[x.id]++;
        x.part = build(x.id);
        if (total() <= room) return true;
        limits[x.id]--;
        x.part = before;
        return false;
      });
    }
  }

  const height = fixed || Math.max(1080, Math.ceil(around + total()));
  // Room left over goes between the sections, up to a point.
  const spare = Math.max(0, height - around - total());
  const extra = Math.min(24, spare / (sections.length + 1));

  canvas.height = height;
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, WIDTH, height);
  // one soft light in the corner the eye starts from
  const corner = p.rtl ? WIDTH : 0;
  const glow = ctx.createRadialGradient(corner, 0, 0, corner, 0, WIDTH);
  glow.addColorStop(0, c.glow);
  glow.addColorStop(1, c.bg);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, Math.min(height, WIDTH));
  ctx.textBaseline = 'alphabetic';

  let y = PAD;
  [[8, 32, 6], [27, 22, 8], [50, 10, 10]].forEach(([x, dy, r]) => p.dot(x, y + dy, r, c.accent));
  p.write('WordTrail', 72, y + 34, { size: s.body, weight: 700, color: c.text, dir: 'ltr' });
  p.write(info.date.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), 0, y + 34, { size: s.body, color: c.muted, toEnd: true });
  titleLines.forEach((line, n) => p.write(line, 0, y + 68 + s.title + n * (s.title + 14) - 6, { size: s.title, weight: 700, color: c.text, dir: dirOf(heading_) }));
  y += headerHeight + s.top;

  sections.forEach(({ part }, i) => {
    if (i) y += s.gap + extra;
    part.draw(y);
    y += part.height;
  });

  p.write(WT.tIn(lang, 'cardFooter'), INNER / 2, height - PAD + 8, { size: s.small, color: c.muted, middle: true });

  const listed = Object.fromEntries(sections.filter((x) => LISTS.includes(x.id)).map((x) => [x.id, x.part.shown]));
  return {
    height,
    // something did not fit on a card of this size
    cut: sections.length < count || Object.entries(listed).some(([id, n]) => n < shown[id].length),
    sections: sections.map((x) => x.id),
    shown: listed,
    // what there was to show, to tell whether anything was cut
    total: Object.fromEntries(LISTS.map((id) => [id, shown[id].length]))
  };
}
