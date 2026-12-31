// The looks that are built differently, not just coloured differently: a path, a till receipt, a grid of
// tiles, a poster of words. Each painter returns { height, draw(y) } like the ones in card-draw.js.

const arabic = /[\u0600-\u06FF]/;
// A title or a word keeps its own reading direction, whichever way the card reads.
export const dirOf = (text) => (arabic.test(text) ? 'rtl' : 'ltr');

const titleOf = (t, item) => item.title || (item.how ? t(`at_${item.how}`) : t('videoUntitled'));
const aboutOf = (t, item) => item.runs || item.channel || (item.how && item.title ? t(`at_${item.how}`) : '');
const minutesWord = (env, info) => env.t(info.minutes === 1 ? 'cardMinute1' : 'cardMinutes');
const watchedKey = (info) => (info.split.study ? 'sec_did' : 'sec_watched');

// ---- the trail: the day as a path, each thing watched a stop on it, with the words picked up there ----

export function trailHead(env, info, { split, goalText }) {
  const { p, s, c, t, tight } = env;
  const size = tight ? s.title + 30 : s.title + 56;
  const big = tight ? s.title + 10 : s.title + 24;
  const parts = split(env, info);
  return {
    height: size + 16 + big + 26 + s.small + parts.height,
    draw(y) {
      p.write(t('cardTrailTitle'), 0, y + size * 0.84, { size, weight: 900, color: c.text });
      const at = y + size + 16 + big * 0.8;
      const number = String(info.minutes);
      p.write(number, 0, at, { size: big, weight: 900, color: c.accent, dir: 'ltr' });
      let from = p.widthOf(number, big, 900) + 16;
      p.write(minutesWord(env, info), from, at, { size: s.body, weight: 600, color: c.text });
      if (info.words.length) {
        from += p.widthOf(minutesWord(env, info), s.body, 600) + 28;
        p.write(t(info.words.length === 1 ? 'cardNewWord1' : 'cardNewWords', { n: info.words.length }), from, at, { size: s.body, color: c.muted });
      }
      p.write(`${goalText(env, info)}  ·  ${info.streak} ${t('cardStreakLabel')}`, 0, at + s.small + 26, { size: s.small, color: c.muted });
      parts.draw(y + size + 16 + big + 26 + s.small);
    }
  };
}

const FLAG = 'M5 3h2v18H5zM8 4h11l-3 4 3 4H8z';

export function trailStops(env, info, limit, { heading, stack, icons }) {
  const { p, s, c, t, images, inner, fixed } = env;
  const list = info.watched.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, watchedKey(info), list.length, info.watched.length);
  const across = fixed ? 96 : s.thumb - 20; // a stop's circle
  const gap = fixed ? 40 : 92;
  const room = inner - across - 52;
  const size = fixed ? s.small : s.body;
  const centre = (i) => (i % 2 ? inner - across / 2 : across / 2); // the stops change sides
  // The way from one stop to what comes next: down, across the gap, down again, in dots.
  const dotted = (points) => {
    p.ctx.save();
    p.ctx.strokeStyle = c.accent;
    p.ctx.lineWidth = fixed ? 7 : 10;
    p.ctx.lineCap = 'round';
    p.ctx.setLineDash([0.1, fixed ? 18 : 26]);
    p.ctx.beginPath();
    p.ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length - 1; i++) p.ctx.arcTo(...points[i], ...points[i + 1], fixed ? 14 : 36);
    p.ctx.lineTo(...points.at(-1));
    p.ctx.stroke();
    p.ctx.restore();
  };

  const cells = list.map((item, i) => {
    const title = titleOf(t, item);
    const lines = p.wrap(title, room, size, 700, fixed ? 1 : 2);
    const about = [t('minShort', { n: item.minutes }), aboutOf(t, item)].filter(Boolean).join('  ·  ');
    const tags = fixed ? [] : info.words.filter((w) => w.video && item.id === `w:${w.video}`);
    const chip = s.body + 24;
    const height = Math.max(across, lines.length * (size + 10) + s.small + 14 + (tags.length ? chip + 16 : 0));
    return { item, i, title, lines, about, tags, chip, height };
  });

  const blocks = cells.map(({ item, i, title, lines, about, tags, chip, height }) => ({
    height,
    draw(y) {
      const end = i % 2 === 1;
      const x = p.at(centre(i));
      const middle = y + across / 2;
      p.ctx.save();
      p.ctx.beginPath();
      p.ctx.arc(x, middle, across / 2, 0, Math.PI * 2);
      p.ctx.clip();
      p.image(images.get(item.id), end ? inner - across : 0, y, across, across, 0, c.soft, item.how ? '' : title[0], c.accent);
      if (item.how && !images.get(item.id)) p.icon(icons[item.how], centre(i), middle, across * 0.44, c.accent);
      p.ctx.restore();
      p.ctx.strokeStyle = c.accent;
      p.ctx.lineWidth = fixed ? 5 : 7;
      p.ctx.beginPath();
      p.ctx.arc(x, middle, across / 2 + (fixed ? 7 : 11), 0, Math.PI * 2);
      p.ctx.stroke();

      const from = across + 52;
      const block = lines.length * (size + 10) + s.small + 14 + (tags.length ? chip + 16 : 0);
      let at = y + Math.max(0, (across - block) / 2) + size;
      for (const line of lines) { p.write(line, from, at, { size, weight: 700, color: c.text, toEnd: end, dir: dirOf(title) }); at += size + 10; }
      p.write(p.cut(about, room, s.small), from, at + 4, { size: s.small, color: c.muted, toEnd: end });
      // the words met at this stop
      let used = 0;
      for (let n = 0; n < tags.length; n++) {
        const more = tags.length - n;
        let text = tags[n].word;
        let width = p.widthOf(text, s.body, 700) + 44;
        const last = used + width + (more > 1 ? 110 : 0) > room;
        if (last) { text = `+${more}`; width = p.widthOf(text, s.body, 700) + 44; }
        const start = end ? inner - from - used - width : from + used;
        p.box(start, at + 20, width, chip, chip / 2, c.accent);
        p.write(text, start + width / 2, at + 20 + chip / 2 + s.body * 0.34, { size: s.body, weight: 700, color: c.onAccent, middle: true, dir: dirOf(text) });
        used += width + 12;
        if (last) break;
      }
      if (i === cells.length - 1) return;
      const next = p.at(centre(i + 1));
      const across_ = y + height + gap / 2;
      dotted([[x, Math.min(y + across + 24, across_)], [x, across_], [next, across_], [next, y + height + gap - 20]]);
    }
  }));

  // The flag at the end of the path, once everything done is on the card.
  if (!fixed && list.length === info.watched.length) {
    const done = info.minutes >= info.goal;
    const top = t(done ? 'cardStamp' : 'cardGoal', { n: info.goal });
    const under = `${info.streak} ${t('cardStreakLabel')}`;
    const width = Math.max(p.widthOf(top, s.body + 4, 800), p.widthOf(under, s.small)) + 136;
    const height = 112;
    const end = cells.length % 2 === 1;
    const last = cells.at(-1);
    const lead = blocks.at(-1).draw;
    blocks.at(-1).draw = (y) => {
      lead(y);
      const x = p.at(centre(last.i));
      const flagY = y + last.height + gap + height / 2;
      const edge = p.at(end ? inner - width - 16 : width + 16);
      dotted([[x, y + across + 24], [x, flagY], [edge, flagY]]);
    };
    blocks.push({
      height,
      draw(y) {
        const from = end ? inner - width : 0;
        p.box(from, y, width, height, height / 2, c.accent);
        p.ctx.save();
        p.ctx.translate(p.at(from + 56) - 24, y + height / 2 - 24);
        p.ctx.scale(2, 2);
        p.ctx.fillStyle = c.onAccent;
        p.ctx.fill(new Path2D(FLAG));
        p.ctx.restore();
        p.write(top, from + 100, y + 50, { size: s.body + 4, weight: 800, color: c.onAccent });
        p.write(under, from + 100, y + 88, { size: s.small, color: c.onAccent });
      }
    });
  }
  return stack(head, blocks, gap, list.length);
}

// ---- the receipt: the day itemised ----

// A name at one side, its figure at the other, and dots to carry the eye across.
function leader(env, label, value, y, { size = env.s.body, weight = 400 } = {}) {
  const { p, c, inner } = env;
  const figure = p.widthOf(value, size, 700);
  const name = p.cut(label, inner - figure - 90, size, weight);
  p.write(name, 0, y, { size, weight, color: c.text, dir: dirOf(label) });
  for (let x = p.widthOf(name, size, weight) + 18; x < inner - figure - 14; x += 15) p.dot(x, y - size * 0.14, 2.2, c.muted);
  p.write(value, 0, y, { size, weight: 700, color: c.text, toEnd: true, dir: dirOf(value) });
}

export function receiptTotal(env, info, { goalText }) {
  const { p, s, c, t, inner } = env;
  const parts = ['video', 'film', 'series', 'study'].filter((kind) => info.split[kind]);
  const line = s.body + 18;
  const big = s.title + 26;
  return {
    height: parts.length * line + 34 + big + 30 + 2 * line,
    draw(y) {
      let at = y + s.body;
      for (const kind of parts) { leader(env, t(`kind_${kind}`), t('minShort', { n: info.split[kind] }), at); at += line; }
      p.box(0, at - s.body + 8, inner, 4, 0, c.text);
      p.box(0, at - s.body + 18, inner, 2, 0, c.text);
      at += 34 + big * 0.62;
      p.write(t('cardTotal'), 0, at, { size: big * 0.8, weight: 800, color: c.text });
      p.write(t('minShort', { n: info.minutes }), 0, at, { size: big, weight: 800, color: c.text, toEnd: true });
      at += 30 + s.body;
      leader(env, t('cardStreakLabel'), String(info.streak), at);
      leader(env, t('cardHabit'), `${info.habit}%`, at + line);
      // a rubber stamp, a little askew, once the goal is met
      const done = info.minutes >= info.goal;
      const stamp = done ? t('cardStamp') : goalText(env, info);
      const width = p.widthOf(stamp, s.body, 800) + 56;
      p.ctx.save();
      p.ctx.translate(p.at(inner / 2), y + parts.length * line + 34 + big * 0.4);
      p.ctx.rotate(-0.13);
      p.ctx.globalAlpha = 0.85;
      p.ctx.strokeStyle = c.accent;
      p.ctx.lineWidth = 5;
      p.ctx.strokeRect(-width / 2, -36, width, 72);
      p.ctx.lineWidth = 2;
      p.ctx.strokeRect(-width / 2 + 8, -28, width - 16, 56);
      p.ctx.fillStyle = c.surface;
      p.ctx.globalAlpha = 0.9;
      p.ctx.fillRect(-width / 2 + 10, -26, width - 20, 52);
      p.ctx.globalAlpha = 1;
      p.ctx.fillStyle = c.accent;
      p.ctx.textAlign = 'center';
      p.ctx.direction = dirOf(stamp);
      p.ctx.font = `800 ${s.body}px "Segoe UI", sans-serif`;
      p.ctx.fillText(stamp, 0, s.body * 0.36);
      p.ctx.restore();
    }
  };
}

export function receiptWatched(env, info, limit, { heading, stack }) {
  const { p, s, c, t, inner, fixed } = env;
  const list = info.watched.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, watchedKey(info), list.length, info.watched.length);
  return stack(head, list.map((item) => {
    const title = titleOf(t, item);
    const lines = p.wrap(title, inner - 190, s.body, 400, fixed ? 1 : 2);
    const about = fixed ? '' : aboutOf(t, item);
    return {
      height: lines.length * (s.body + 10) + (about ? s.small + 8 : 0),
      draw(y) {
        let at = y + s.body;
        lines.slice(0, -1).forEach((text) => { p.write(text, 0, at, { size: s.body, color: c.text, dir: dirOf(title) }); at += s.body + 10; });
        leader(env, lines.at(-1), t('minShort', { n: item.minutes }), at);
        if (about) p.write(p.cut(about, inner - 190, s.small), 0, at + s.small + 8, { size: s.small, color: c.muted, dir: dirOf(about) });
      }
    };
  }), fixed ? 8 : 20, list.length);
}

export function receiptWords(env, info, limit, { heading, stack }) {
  const { p, s, c, lang, inner } = env;
  const list = info.words.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, 'sec_words', list.length, info.words.length);
  return stack(head, list.map((w) => {
    const meaning = lang === 'ar' ? w.meaning || w.definition : w.definition;
    return {
      height: s.body + (meaning ? s.small + 10 : 4),
      draw(y) {
        p.write('+', 0, y + s.body, { size: s.body, weight: 700, color: c.accent, dir: 'ltr' });
        p.write(p.cut(w.word, inner - 40, s.body, 700), 36, y + s.body, { size: s.body, weight: 700, color: c.text, dir: dirOf(w.word) });
        if (meaning) p.write(p.cut(meaning, inner - 40, s.small), 36, y + s.body + s.small + 8, { size: s.small, color: c.muted, dir: dirOf(meaning) });
      }
    };
  }), 16, list.length);
}

export function receiptReviews(env, info, limit, { heading, stack }) {
  const { s, t } = env;
  const { count, remembered } = info.reviews;
  if (!count) return null;
  const rows = [[t(count === 1 ? 'statReview1' : 'statReviews'), String(count)], ...(remembered === null ? [] : [[t('cardRemembered'), `${remembered}%`]])];
  return stack(heading(env, 'sec_reviews', 1, 1), rows.map(([name, value]) => ({ height: s.body + 4, draw: (y) => leader(env, name, value, y + s.body) })), 14, 1);
}

// The torn edges at the top and bottom of the slip.
export function slip(ctx, x, y, width, height, colour) {
  const tooth = 24;
  const teeth = Math.round(width / tooth);
  const step = width / teeth;
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < teeth; i++) { ctx.lineTo(x + i * step + step / 2, y - 14); ctx.lineTo(x + (i + 1) * step, y); }
  ctx.lineTo(x + width, y + height);
  for (let i = teeth; i > 0; i--) { ctx.lineTo(x + i * step - step / 2, y + height + 14); ctx.lineTo(x + (i - 1) * step, y + height); }
  ctx.closePath();
  ctx.save();
  const zoom = ctx.getTransform().a; // shadows count in real pixels too
  ctx.shadowColor = 'rgba(0, 0, 0, .28)';
  ctx.shadowBlur = 40 * zoom;
  ctx.shadowOffsetY = 16 * zoom;
  ctx.fillStyle = colour;
  ctx.fill();
  ctx.restore();
}

// A barcode that is really the date: a bar's thickness for each of its digits.
export function barcode(ctx, x, y, width, height, key, colour) {
  const bars = [...`${key}${key}`.replace(/\D/g, '')].flatMap((digit) => [1 + (Number(digit) % 4), 1 + (Number(digit) % 3)]);
  const unit = width / bars.reduce((sum, bar) => sum + bar, 0);
  ctx.fillStyle = colour;
  let at = x;
  bars.forEach((bar, i) => {
    if (i % 2 === 0) ctx.fillRect(at, y, bar * unit, height);
    at += bar * unit;
  });
}

// ---- tiles of different sizes, like an app's home screen ----

export function bentoGrid(env, info, { goalText, fill, picked }) {
  const { p, s, c, t, inner, side, tight, shot } = env;
  const gap = 20;
  const width = inner + side * 2;
  const upper = tight ? 250 : 380;
  const lower = tight ? 180 : 230;
  const tile = (from, y, w, h, colour) => p.box(from - side, y, w, h, 44, colour);
  const figure = (from, y, w, h, value, label, colour, ink, soft) => {
    tile(from, y, w, h, colour);
    p.write(value, from - side + w / 2, y + h / 2 + 12, { size: s.title + 28, weight: 900, color: ink, middle: true, dir: 'ltr' });
    p.write(p.cut(label, w - 24, s.small), from - side + w / 2, y + h - 30, { size: s.small, color: soft, middle: true });
  };
  return {
    height: upper + gap + lower,
    draw(y) {
      const wide = Math.round(width * 0.64);
      const narrow = width - wide - gap;
      const minutes = (from, at, w, h) => {
        tile(from, at, w, h, c.accent);
        const big = Math.min(Math.round(h * 0.62), 220);
        p.write(String(info.minutes), from - side + 40, at + h - 40 - s.body - 22, { size: big, weight: 900, color: c.onAccent, dir: 'ltr', spacing: -4 });
        p.write(minutesWord(env, info), from - side + 40, at + h - 36, { size: s.body, weight: 700, color: c.onAccent });
      };
      if (shot) {
        const x = p.left(-side, wide);
        p.ctx.save();
        p.ctx.beginPath();
        p.ctx.roundRect(x, y, wide, upper, 44);
        p.ctx.clip();
        fill(p.ctx, shot, x, y, wide, upper, picked);
        p.ctx.restore();
      } else minutes(0, y, wide, upper);

      tile(wide + gap, y, narrow, upper, c.tint2);
      const radius = Math.round(Math.min(narrow, upper) * 0.3);
      const done = Math.min(1, info.minutes / info.goal);
      p.ring(wide + gap - side + narrow / 2, y + upper / 2 - 18, radius, done, c.soft, c.accent, c.text);
      p.write(p.cut(goalText(env, info), narrow - 24, s.small), wide + gap - side + narrow / 2, y + upper - 28, { size: s.small, weight: 600, color: c.text, middle: true });

      const at = y + upper + gap;
      const half = Math.round(width * 0.5) - gap / 2;
      const quarter = (width - half - gap * 2) / 2;
      const first = shot ? half + gap : 0;
      if (shot) minutes(0, at, half, lower);
      else figure(0, at, half, lower, String(info.watched.length), t(info.watched.length === 1 ? 'cardThing1' : 'cardThings'), c.surface, c.text, c.muted);
      const next = shot ? first : half + gap;
      figure(next, at, quarter, lower, String(info.streak), t('cardStreakLabel'), c.surface, c.text, c.muted);
      figure(next + quarter + gap, at, quarter, lower, `${info.habit}%`, t('cardHabit'), c.tint1, c.text, c.muted);
    }
  };
}

// ---- the poster: one huge figure, a band of colour, then the words as large as they will go ----

export function posterHead(env, info, { goalText, split }) {
  const { p, s, c, t, inner, side, tight } = env;
  const number = String(info.minutes);
  let big = Math.round(s.hero * (tight ? 1.15 : 2.3));
  while (big > s.hero && p.widthOf(number, big, 900) > inner * 0.6) big -= 10;
  const spacing = -Math.round(big / 22);
  const wide = p.widthOf(number, big, 900) + spacing * number.length;
  const size = tight ? s.title + 12 : s.title + 34;
  const lines = p.wrap(minutesWord(env, info), inner - wide - 40, size, 900, 3);
  const figure = tight ? s.title + 4 : s.title + 34;
  const band = figure + s.small + 60;
  const figures = [
    [String(info.streak), t('cardStreakLabel')],
    info.reviews.count ? [String(info.reviews.count), t(info.reviews.count === 1 ? 'statReview1' : 'statReviews')] : [String(info.watched.length), t(info.watched.length === 1 ? 'cardThing1' : 'cardThings')],
    [`${info.habit}%`, t('cardHabit')]
  ];
  const top = Math.round(big * 0.8);
  const parts = split(env, info);
  return {
    height: top + 44 + band + 24 + s.body + parts.height,
    draw(y) {
      // a disc of colour behind the figure, cut off by the edge of the paper
      p.ctx.save();
      p.ctx.globalAlpha = 0.16;
      p.ctx.fillStyle = c.accent;
      p.ctx.beginPath();
      p.ctx.arc(p.at(inner - 40), y + top * 0.35, big * 0.78, 0, Math.PI * 2);
      p.ctx.fill();
      p.ctx.restore();
      p.write(number, -6, y + top, { size: big, weight: 900, color: c.accent, dir: 'ltr', spacing });
      const step = size * 1.08;
      lines.forEach((text, n) => p.write(text, wide + 32, y + top - (lines.length - 1 - n) * step, { size, weight: 900, color: c.text }));

      const at = y + top + 44;
      p.box(-side * 3, at, inner + side * 6, band, 0, c.accent); // edge to edge
      figures.forEach(([value, label], i) => {
        const from = i * (inner / 3);
        p.write(value, from, at + figure + 14, { size: figure, weight: 900, color: c.onAccent, dir: 'ltr' });
        p.write(label, from, at + band - 22, { size: s.small, weight: 700, color: c.onAccent });
      });
      p.write(goalText(env, info), 0, at + band + 24 + s.body * 0.8, { size: s.body, weight: 700, color: c.text });
      parts.draw(at + band + 24 + s.body);
    }
  };
}

export function posterWords(env, info, limit, { heading, stack }) {
  const { p, s, c, lang, inner, tight } = env;
  const list = info.words.slice(0, limit);
  if (!list.length) return null;
  const head = heading(env, 'sec_words', list.length, info.words.length);
  const columns = tight ? 2 : 1;
  const column = (inner - 40 * (columns - 1)) / columns;
  const largest = tight ? s.title + 30 : s.title + 100;
  const cells = list.map((w, i) => {
    const meaning = lang === 'ar' ? w.meaning || w.definition : w.definition;
    const spacing = arabic.test(w.word) ? 0 : -2;
    // as large as the line allows
    let size = largest;
    while (size > s.body && p.widthOf(w.word, size, 900) > column) size -= 4;
    const hollow = i % 2 === 1; // every other word is drawn in outline
    const below = Math.round(size * 1.16); // clear of the letters that hang down
    return {
      height: below + (meaning ? s.small + 14 : 6),
      draw(y, from) {
        p.write(w.word, from, y + Math.round(size * 0.86), { size, weight: 900, color: hollow ? c.text : c.accent, outline: hollow ? Math.max(2, size / 48) : 0, dir: dirOf(w.word), spacing });
        if (meaning) p.write(p.cut(meaning, column, s.small), from, y + below + s.small * 0.7, { size: s.small, color: c.muted, dir: dirOf(meaning) });
      }
    };
  });
  const rows = [];
  for (let i = 0; i < cells.length; i += columns) {
    const row = cells.slice(i, i + columns);
    rows.push({ height: Math.max(...row.map((cell) => cell.height)), draw: (y) => row.forEach((cell, n) => cell.draw(y, n * (column + 40))) });
  }
  return stack(head, rows, 14, list.length);
}
