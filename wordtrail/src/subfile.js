// Subtitle files of your own: reading them, and putting them in step. No page access: testable on its own.
(() => {
  const WT = (globalThis.WT ||= {});

  // ---- reading ----

  // Arabic subtitles are often not UTF-8 but the old Windows Arabic code page; older English ones the western one.
  function decode(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      const arabic = new TextDecoder('windows-1256').decode(bytes);
      return count(arabic, /[\u0621-\u064a]/g) > count(arabic, /[a-z]/gi) * 0.5 ? arabic : new TextDecoder('windows-1252').decode(bytes);
    }
  }
  const count = (text, pattern) => (text.match(pattern) || []).length;

  const seconds = (h, m, s, fraction) => (Number(h) || 0) * 3600 + Number(m) * 60 + Number(s) + Number(`0.${fraction}`);
  const TIMING = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;

  // SRT and WebVTT share a shape: a timing line, then text until an empty line.
  function timed(text) {
    const cues = [];
    let cue = null;
    for (const line of text.split('\n')) {
      const m = line.match(TIMING);
      if (m) cues.push(cue = { start: seconds(m[1], m[2], m[3], m[4]), end: seconds(m[5], m[6], m[7], m[8]), rows: [] });
      else if (!line.trim()) cue = null;
      else if (cue) cue.rows.push(line);
    }
    return cues;
  }

  // ASS / SSA: one "Dialogue:" row each, the text after the ninth comma.
  function styled(text) {
    const cues = [];
    for (const line of text.split('\n')) {
      if (!line.startsWith('Dialogue:')) continue;
      const parts = line.slice(9).split(',');
      const at = (value) => { const m = String(value).trim().match(/^(\d+):(\d\d):(\d\d)\.(\d+)$/); return m ? seconds(m[1], m[2], m[3], m[4]) : NaN; };
      const [start, end] = [at(parts[1]), at(parts[2])];
      const raw = parts.slice(9).join(',');
      if (!(end > start) || /\{[^}]*\\p[1-9]/.test(raw)) continue; // a drawing, not words
      cues.push({ start, end, rows: raw.split(/\\[Nn]/) });
    }
    return cues;
  }

  // What is written for the eye and not said: tags, sounds in brackets, the speaker's name, the dash before a reply.
  const clean = (rows) => rows.map((row) => row
    .replace(/<[^>]*>|\{[^}]*\}/g, '')
    .replace(/\[[^\]]*\]|\([^)]*\)/g, '')
    .replace(/[♪♫]+/g, ' ') // lyrics are sung words, not sound effects
    .replace(/^\s*(?:>>|[-–—])\s*/, '')
    .replace(/^[A-Z][A-Z .'’]{1,24}:\s*/, '')
    .replace(/\\h/g, ' ')
    .trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');

  // "Subtitles by …" and addresses at the two ends of a file are not part of the film.
  const AD = /subtitles? (?:by|from)|synced|corrected by|opensubtitles|subscene|addic7ed|www\.|https?:|\.(?:com|org|net)\b|ترجمة\s*[:|]|تمت الترجمة|تعديل التوقيت/i;

  const tidy = (cues) => cues.map(({ start, end, text }) => ({ start, end, text: clean(String(text).split('\n')) })).filter((c) => c.text && c.end > c.start);

  function parse(text) {
    const source = String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    const cues = (/^\s*\[Script Info\]|^Dialogue:/m.test(source) ? styled(source) : timed(source))
      .sort((a, b) => a.start - b.start)
      .map(({ start, end, rows }) => ({ start, end, text: clean(rows) }))
      .filter((c) => c.text && c.end > c.start);
    return cues.filter((c, i) => !((i < 4 || i >= cues.length - 4) && AD.test(c.text)));
  }

  function language(cues) {
    const text = cues.slice(0, 300).map((c) => c.text).join(' ').toLowerCase();
    const arabic = count(text, /[\u0621-\u064a]/g);
    if (arabic > count(text, /[a-z]/g)) return 'ar';
    const words = text.match(/[a-z']+/g) || [];
    const usual = words.filter((w) => /^(?:the|you|i|a|to|and|it|is|that|of|what|we|me|this|no|your|my|i'm|don't|it's)$/.test(w)).length;
    return words.length && usual >= words.length * 0.12 ? 'en' : 'other';
  }

  // The shape the sentence builder already reads.
  const toJson3 = (cues) => ({ events: cues.map((c) => ({ tStartMs: Math.round(c.start * 1000), dDurationMs: Math.round((c.end - c.start) * 1000), segs: [{ utf8: c.text }] })) });

  // ---- in step ----

  // A file made for another copy of a film is out by a fixed amount, and sometimes also runs at another frame rate.
  const RATES = [1, 25 / 23.976, 23.976 / 25, 25 / 24, 24 / 25];
  const move = (cues, { offset = 0, scale = 1 }) => cues.map((c) => ({ ...c, start: c.start * scale + offset, end: c.end * scale + offset }));

  function firstAfter(sorted, value) {
    let low = 0;
    let high = sorted.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (sorted[middle] < value) low = middle + 1; else high = middle;
    }
    return low;
  }

  // What to do to `other` so that its captions start when those of `reference` do. null when the two do not match.
  function match(reference, other) {
    const sample = reference.filter((_, i) => i % Math.max(1, Math.floor(reference.length / 300)) === 0);
    const starts = other.map((c) => c.start).sort((a, b) => a - b);
    if (sample.length < 8 || starts.length < 8) return null;
    let best = null;
    for (const scale of RATES) {
      const moved = starts.map((s) => s * scale);
      const votes = new Map(); // shift in tenths of a second -> how often two starts are that far apart
      for (const { start } of sample) {
        for (let j = firstAfter(moved, start - 120); j < moved.length && moved[j] <= start + 120; j++) {
          const tenths = Math.round((start - moved[j]) * 10);
          votes.set(tenths, (votes.get(tenths) || 0) + 1);
        }
      }
      let peak = 0;
      let most = 0;
      for (const [tenths, n] of votes) {
        const around = n + (votes.get(tenths - 1) || 0) + (votes.get(tenths + 1) || 0);
        if (around > most) { most = around; peak = tenths; }
      }
      const offset = peak / 10;
      const score = sample.filter(({ start }) => Math.abs((moved[firstAfter(moved, start - offset - 0.3)] ?? Infinity) - (start - offset)) <= 0.3).length / sample.length;
      // Another frame rate has to earn its place: it is the rare case.
      if (!best || score > best.score + (scale === 1 ? 0 : 0.08)) best = { offset, scale, score };
    }
    return best.score >= 0.4 ? best : null;
  }

  const STEP = 0.1;

  // Where in a subtitle file the speech that was heard is. samples: [{ t: video time, v: loudness of the voice band }].
  // Captions and voices go on and off together; the move that makes them agree best is the right one.
  // null until there is enough to be sure.
  function fromSound(cues, samples, reach = 90) {
    if (cues.length < 8 || samples.length * STEP < 45) return null;
    const last = cues.reduce((end, c) => Math.max(end, c.end), 0);
    const on = new Uint8Array(Math.ceil(last / STEP) + 1);
    for (const c of cues) on.fill(1, Math.max(0, Math.round(c.start / STEP)), Math.round(c.end / STEP));

    // Against its own surroundings, so that a loud scene does not count as more speech than a quiet one.
    const sorted = [...samples].sort((a, b) => a.t - b.t);
    const sum = [0];
    for (const s of sorted) sum.push(sum[sum.length - 1] + s.v);
    const times = sorted.map((s) => s.t);
    const heard = sorted.map((s) => {
      const from = firstAfter(times, s.t - 12);
      const to = firstAfter(times, s.t + 12);
      return s.v - (sum[to] - sum[from]) / (to - from);
    });
    const spread = Math.sqrt(heard.reduce((n, v) => n + v * v, 0));
    if (!spread) return null;

    const n = times.length;
    const agreement = (offset, scale) => {
      let cross = 0;
      let lit = 0;
      for (let i = 0; i < n; i++) {
        if (on[Math.round((times[i] - offset) / scale / STEP)]) { cross += heard[i]; lit++; }
      }
      return lit && lit < n ? cross / (spread * Math.sqrt((lit * (n - lit)) / n)) : 0;
    };

    const long = times[n - 1] - times[0] > 150; // a frame rate only shows over a few minutes
    const all = [];
    for (const scale of long ? RATES : [1]) {
      for (let tenths = -reach * 10; tenths <= reach * 10; tenths++) all.push({ offset: tenths / 10, scale, score: agreement(tenths / 10, scale) });
    }
    let best = all.filter((c) => c.scale === 1).reduce((a, b) => (b.score > a.score ? b : a));
    for (const c of all) if (c.scale !== 1 && c.score > best.score + 0.04) best = c;
    const rival = all.reduce((top, c) => (Math.abs(c.offset - best.offset) > 3 && c.score > top ? c.score : top), 0);
    return best.score >= 0.18 && best.score - rival >= Math.max(0.025, best.score * 0.12) ? best : null;
  }

  // ---- the film itself ----

  // "The.Matrix.1999.1080p.BluRay.x264.mkv" is The Matrix (1999).
  function title(name) {
    let text = String(name).replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[._]+/g, ' ').replace(/\[[^\]]*\]/g, ' ');
    const episode = text.match(/\bS(\d{1,2}) ?E(\d{1,3})\b|\b(\d{1,2})x(\d{2})\b/i);
    const year = [...text.matchAll(/\b(?:19|20)\d\d\b/g)].filter((m) => m.index > 0).pop();
    const tag = text.search(/\b(?:2160p|1080p|720p|480p|blu ?ray|b[dr]rip|web ?dl|web ?rip|hdtv|dvdrip|x26[45]|h ?26[45]|hevc)\b/i);
    const cut = Math.min(...[episode?.index, year?.index, tag].filter((i) => i > 0), text.length);
    text = text.slice(0, cut).replace(/[\s([-]+$/, '').replace(/\s+/g, ' ').trim() || String(name);
    if (episode) return `${text} S${String(episode[1] || episode[3]).padStart(2, '0')}E${String(episode[2] || episode[4]).padStart(2, '0')}`;
    return year ? `${text} (${year[0]})` : text;
  }

  // The same file gets the same name in the history every time, wherever it is kept.
  function key(text) {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return hash.toString(36);
  }

  WT.files = { decode, parse, tidy, language, toJson3, move, match, fromSound, title, key };
})();
