// Knows which video is playing, gets its sentences, and keeps playback and the views in step.
(() => {
  const { subs, send } = globalThis.WT;
  // Set by site.js before this file on a video that is not YouTube's: it answers what YouTube's page answers here.
  const site = globalThis.WT.site;

  const state = {
    videoId: '', lines: [], source: '', status: 'waiting', index: -1, hideText: false, range: null, sheet: false, blank: -1, quiz: -1,
    prefs: null, marks: {}, saved: new Set(), memos: {}, found: null, silent: [], bare: [], ai: false, streak: 0, due: 0,
    focus: { right: {}, seen: [] } // tense focus: what was understood, and the sentences already asked about
  };
  const listeners = new Set();
  const emit = (what) => listeners.forEach((fn) => { try { fn(what); } catch (e) { console.warn('WordTrail', e); } });

  let segment = null; // a stretch played once: { start, end, back, was }
  let watching = false; // frame-by-frame check of where a stretch ends
  let pausedFor = -1; // sentence already auto-paused on
  let opened = 0; // when the current video appeared
  let tried = {};
  let acquiring = '';
  let handled = new Set(); // caption files already looked at, so a replayed one is not processed twice
  let captured = null; // the caption address of this video, for fetching translations again
  let tracks = [];
  let before = Infinity; // video time at the previous tick
  let watched = 0;
  let counting = null; // the video those seconds belong to, for the history
  let details = null; // its name and channel, as the player gives them
  let english = ''; // the video the player says has English captions
  let foreign = ''; // the video whose speech the player recognised as another language
  let spoken = ''; // and the one whose speech it recognised as English
  let spokenArabic = ''; // or in Arabic too, as when YouTube has dubbed an Arabic video into English
  const ARABIC = /\p{Script=Arabic}/u;
  let inEnglish = false; // the seconds in hand are of an English video, so they may be written down
  let asked = 0; // when the player was last asked about them
  let lastTick = performance.now();

  const videoId = () => {
    if (site) return site.videoId();
    return location.pathname === '/watch'
      ? new URLSearchParams(location.search).get('v') || ''
      : location.pathname.match(/^\/shorts\/([\w-]+)/)?.[1] || '';
  };

  function player() {
    if (site) return site.player();
    if (location.pathname.startsWith('/shorts/')) {
      return document.querySelector('ytd-reel-video-renderer[is-active] .html5-video-player') || document.querySelector('#shorts-player');
    }
    return location.pathname === '/watch' ? document.querySelector('#movie_player') : null;
  }
  const video = () => (site ? site.video() : player()?.querySelector('video') || null);
  const playing = () => { const v = video(); return Boolean(v && !v.paused && !v.ended); };

  const pageTitle = () => (site ? site.title() : document.title.replace(/^\(\d+\)\s*/, '').replace(/\s*-\s*YouTube$/, ''));
  // Where a saved word leads back to.
  const link = (time) => (site ? site.link(time) : `https://www.youtube.com/watch?v=${state.videoId}&t=${Math.floor(time)}s`);

  // Sends the seconds watched so far, with the video they were spent on. Until the video is known to be in
  // English they are only held: that answer often comes some seconds after it starts.
  function flushWatched() {
    if (!inEnglish) return;
    if (watched >= 1 && counting) send({ type: 'watched', seconds: watched, ...counting }).catch(() => {});
    watched = 0;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushWatched(); });

  function reset(id) {
    flushWatched();
    counting = null;
    watched = 0;
    inEnglish = false;
    asked = 0;
    stopClip();
    stopLoop();
    Object.assign(state, { videoId: id, lines: [], source: '', status: site ? 'file' : 'waiting', index: -1, hideText: false, sheet: false, blank: -1, quiz: -1 });
    segment = null;
    pausedFor = -1;
    tried = {};
    captured = null;
    tracks = [];
    acquiring = '';
    handled = new Set();
    opened = performance.now();
    emit('video');
  }

  // ---- captions ----

  // For a video that is not YouTube's, whoever has its sentences hands them over.
  function setLines(lines) {
    const id = videoId();
    if (id !== state.videoId) reset(id);
    Object.assign(state, { lines, source: lines.length ? 'track' : '', status: lines.length ? 'ready' : 'file', index: -1 });
    emit('lines');
    emit('line');
  }

  let answerTracks = null;
  function askTracks() {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve([]), 1500);
      answerTracks = (list) => { clearTimeout(timer); resolve(list); };
      window.postMessage({ source: 'wordtrail-ask' }, location.origin);
    });
  }

  // Page scripts can post messages too, so only YouTube's own caption address is ever fetched.
  function captionUrl(url) {
    try {
      const u = new URL(url, location.href);
      return u.origin === location.origin && u.pathname === '/api/timedtext' ? u : null;
    } catch {
      return null;
    }
  }

  async function fetchTrack(from, { lang, kind = '', name = '', tlang = '' }) {
    const url = new URL(from);
    for (const name of ['kind', 'name', 'tlang']) url.searchParams.delete(name);
    url.searchParams.set('lang', lang);
    url.searchParams.set('fmt', 'json3');
    if (name) url.searchParams.set('name', name);
    if (kind) url.searchParams.set('kind', kind);
    if (tlang) url.searchParams.set('tlang', tlang);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`captions ${response.status}`);
    return response.json();
  }

  async function onCaptions({ url, body }) {
    const u = captionUrl(url);
    const id = state.videoId;
    if (!u || !id || u.searchParams.get('v') !== id || state.source === 'track' || acquiring === id || handled.has(u.href)) return;
    acquiring = id;
    handled.add(u.href);
    try {
      tracks = await askTracks();
      const english = tracks.find((t) => t.lang.startsWith('en') && t.kind !== 'asr') || tracks.find((t) => t.lang.startsWith('en'));
      const lang = u.searchParams.get('lang') || '';
      const kind = u.searchParams.get('kind') || '';
      const isEnglish = lang.startsWith('en') && !u.searchParams.get('tlang');
      const writtenIsBetter = kind === 'asr' && english && english.kind !== 'asr';
      let json = null;
      if (isEnglish && !writtenIsBetter && u.searchParams.get('fmt') === 'json3') json = JSON.parse(body);
      else if (english) json = await fetchTrack(u, english);
      else if (isEnglish) json = await fetchTrack(u, { lang, kind, name: u.searchParams.get('name') || '' });
      if (state.videoId !== id) return;
      const lines = json ? subs.sentences(json) : [];
      if (!lines.length) {
        if (tracks.length && !english) { state.status = 'none'; emit('status'); }
        return;
      }
      captured = { url: u, english: english || { lang, kind, name: u.searchParams.get('name') || '' } };
      Object.assign(state, { lines, source: 'track', status: 'ready', index: -1 });
      emit('lines');
      sharpen(lines, id);
      await translate();
    } catch (e) {
      console.warn('WordTrail captions', e);
    } finally {
      if (acquiring === id) acquiring = '';
    }
  }

  // Real word times, so that a word can be played on its own.
  async function sharpen(lines, id) {
    const automatic = tracks.find((t) => t.lang.startsWith('en') && t.kind === 'asr');
    if (!captured || !automatic || captured.english.kind === 'asr') return;
    try {
      const json = await fetchTrack(captured.url, automatic);
      if (state.videoId !== id || state.lines !== lines) return;
      subs.align(lines, json);
      emit('lines');
    } catch (e) {
      console.warn('WordTrail word times', e); // the estimates still work
    }
  }

  // YouTube's own written translation when there is one, otherwise its automatic translation. Both are free.
  async function translate() {
    if (!captured || !state.prefs) return;
    const id = state.videoId;
    const native = state.prefs.native;
    const written = tracks.find((t) => t.lang.split('-')[0] === native.split('-')[0] && t.kind !== 'asr');
    try {
      const json = await fetchTrack(captured.url, written || { ...captured.english, tlang: native });
      if (state.videoId !== id) return;
      subs.addTranslation(state.lines, json);
      emit('lines');
    } catch (e) {
      console.warn('WordTrail translation', e); // the English text still works
    }
  }

  window.addEventListener('message', (event) => {
    if (site || event.source !== window) return; // only YouTube's page has anything to tell us
    if (event.data?.source === 'wordtrail-captions') onCaptions(event.data);
    if (event.data?.source === 'wordtrail-tracks' && event.data.video === state.videoId) {
      details = { video: event.data.video, title: String(event.data.title || ''), channel: String(event.data.channel || '') };
      if (event.data.tracks?.some((t) => String(t.lang).startsWith('en'))) english = event.data.video;
      // YouTube's own speech recognition tells what language is being spoken. English subtitles on an Arabic
      // video do not make it English listening.
      const heard = (event.data.tracks || []).filter((t) => t.kind === 'asr');
      if (heard.some((t) => String(t.lang).startsWith('ar'))) spokenArabic = event.data.video;
      if (heard.some((t) => String(t.lang).startsWith('en'))) spoken = event.data.video;
      else if (heard.length) foreign = event.data.video;
      answerTracks?.(event.data.tracks || []);
    }
  });

  function wantCaptions(age) {
    if (state.source === 'track') return;
    if (age > 300 && !tried.ask) { tried.ask = true; window.postMessage({ source: 'wordtrail-ask' }, location.origin); }
    const button = player()?.querySelector('.ytp-subtitles-button');
    if (!state.prefs.autoCaptions || !button) return;
    const off = button.getAttribute('aria-pressed') === 'false';
    if (age > 900 && off && !tried.on) { tried.on = true; button.click(); }
    // Captions were already on but we saw no file: switch them off and on so the player loads it again.
    else if (age > 5000 && !off && !tried.again && !state.lines.length) {
      tried.again = true;
      button.click();
      setTimeout(() => button.click(), 600);
    }
  }

  // Fallback when no caption file arrives: collect the lines as they appear on screen.
  function readScreen(time) {
    const rows = [...(player()?.querySelectorAll('.ytp-caption-window-container .caption-window') || [])]
      .filter((box) => !box.querySelector('svg')) // YouTube's own notice ("Click ⚙ for settings"), not speech
      .flatMap((box) => [...box.querySelectorAll('.caption-visual-line')])
      .map((row) => row.textContent.replace(/[♪♫]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!rows.length) return;
    const text = rows.join(' ');
    // Only English is read: an Arabic video's captions are not lines to learn from, and its time is not counted.
    if ((text.match(/[A-Za-z]/g) || []).length < (text.match(/\p{L}/gu) || []).length * 0.6) return;
    let line = state.lines.find((l) => Math.abs(l.start - time) < 6 && (text.startsWith(l.text) || l.text.includes(text)));
    let changed = false;
    if (!line) {
      line = { start: Math.max(0, time - 0.2), end: time + 2, text, translation: '' };
      state.lines.push(line);
      state.lines.sort((a, b) => a.start - b.start);
      Object.assign(state, { source: 'screen', status: 'screen' });
      changed = true;
    } else {
      if (text.length > line.text.length) { line.text = text; changed = true; }
      line.end = Math.max(line.end, time + 0.5);
    }
    const index = state.lines.indexOf(line);
    const moved = index !== state.index;
    state.index = index;
    if (changed) emit('lines');
    if (changed || moved) emit('line');
  }

  // ---- playback ----

  const play = (v) => v.play()?.catch(() => {});

  // ---- the video's own sound, for the flashcards ----

  const dataUrl = (blob) => new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });

  // A recorder on the sound of the video, or null where the page does not allow it.
  function recorder(v) {
    try {
      const tracks = v.captureStream().getAudioTracks();
      if (!tracks.length) return null;
      const tape = new MediaRecorder(new MediaStream(tracks), { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32000 });
      const chunks = [];
      let from = null; // where the video was when the sound really began: a recorder takes a moment to start
      tape.ondataavailable = (event) => chunks.push(event.data);
      tape.onstart = () => { from = v.currentTime; };
      return {
        start: () => { if (tape.state === 'inactive') tape.start(); },
        // { audio: the sound as a data address, from: the video time it starts at }, or null when it was cut short.
        finish: (keep) => new Promise((resolve) => {
          const done = async () => {
            tracks.forEach((track) => track.stop());
            resolve(keep && chunks.length && from !== null ? { audio: await dataUrl(new Blob(chunks, { type: 'audio/webm' })), from } : null);
          };
          if (tape.state === 'inactive') done();
          else { tape.onstop = done; tape.stop(); }
        })
      };
    } catch (e) {
      console.warn('WordTrail sound', e);
      return null;
    }
  }

  let taping = null; // the last recording asked for: { video, start, end, clip: a promise }

  // The video's sound for a stretch. A second word or phrase of the same sentence takes it from the
  // recording being made or just made: without this it would cut the first one off.
  function capture(start, end) {
    const same = taping && taping.video === state.videoId && start >= taping.start - 0.25 && end <= taping.end + 0.25;
    // One that was paused on the way is not waited for: it is started again.
    if (same && (taping.made || (segment?.tape && !video().paused))) return taping.clip;
    const mine = taping = { video: state.videoId, start, end, made: false };
    mine.clip = record(start, end).then((clip) => {
      mine.made = Boolean(clip);
      return clip;
    });
    return mine.clip;
  }

  // Plays a stretch once more and records it, then puts the video back as it was.
  function record(start, end) {
    stopClip();
    const v = video();
    const tape = v && recorder(v);
    if (!tape) return Promise.resolve(null);
    const resume = !v.paused;
    return new Promise((done) => {
      const begin = () => tape.start();
      v.addEventListener('seeked', begin, { once: true });
      if (!playClip(start, end, 1)) {
        v.removeEventListener('seeked', begin);
        tape.finish(false);
        return done(null);
      }
      Object.assign(segment, { tape, done, resume });
      emit('clip');
    });
  }

  let passing = null; // { line, tape, start, end }: a sentence being recorded as it goes by
  function stopPassing(keep) {
    const p = passing;
    passing = null;
    p?.tape.finish(keep).then(async (clip) => {
      if (!clip) return;
      for (const item of state.silent.filter((s) => s.sentence === p.line.text)) {
        const part = partIn(p.line, item.word);
        await send({ type: 'saveAudio', word: item.word, audio: clip.audio, from: Math.max(0, part.start - clip.from), to: part.end - clip.from });
      }
      refresh();
    }).catch((e) => console.warn('WordTrail sound', e));
  }

  // Where the saved word or phrase sits inside its sentence.
  function partIn(line, text) {
    const tokens = line.text.split(' ').map((token) => subs.wordsIn(token)[0] || '');
    const wanted = subs.wordsIn(text);
    const at = tokens.findIndex((_, i) => wanted.every((w, j) => tokens[i + j] === w));
    if (at < 0 || text === line.text) return { start: line.start, end: line.end };
    return { start: subs.span(line, at).start, end: subs.span(line, at + wanted.length - 1).end };
  }

  // Words saved before they had sound get it when their sentence next plays normally.
  function overhear(v, time) {
    const normal = !v.muted && v.volume > 0 && v.playbackRate === 1;
    if (passing) {
      const end = passing.end;
      const done = time >= end + 0.1 || (v.paused && time >= end - 0.2);
      const broken = !normal || (v.paused && !done) || time < passing.start - 0.2 || time > end + 1.5;
      if (done || broken) stopPassing(done && !broken);
      return;
    }
    if (!state.silent.length || segment || state.range || v.paused || !normal) return;
    const line = state.lines.find((l) => time >= l.start - 0.25 && time < l.start + 0.15 && state.silent.some((s) => s.sentence === l.text));
    const tape = line && recorder(v);
    if (!tape) return;
    tape.start();
    // A saved word can be said a little after its caption has gone: record until it has been.
    const end = Math.max(line.end, ...state.silent.filter((s) => s.sentence === line.text).map((s) => partIn(line, s.word).end));
    passing = { line, tape, start: time, end };
  }

  // Ends a one-off stretch. One that was only borrowing the player puts it back as it found it.
  function stopClip() {
    const s = segment;
    segment = null;
    const v = video();
    s?.tape?.finish(Boolean(s.complete)).then(s.done);
    if (!s?.was || !v) return;
    v.pause();
    v.muted = s.was.muted;
    v.volume = s.was.volume;
    v.playbackRate = s.was.rate;
    v.currentTime = s.back;
    if (s.resume) play(v);
    emit('clip');
  }

  // The video's own sound for a moment (a word as the speaker said it), then back to where you were.
  function playClip(start, end, rate) {
    if (segment?.tape) stopClip();
    stopPassing(false);
    const v = video();
    if (!v || player().classList.contains('ad-showing')) return false;
    const back = segment?.was ? segment.back : v.currentTime;
    const was = segment?.was || { muted: v.muted, volume: v.volume, rate: v.playbackRate };
    segment = { start, end, back, was };
    v.playbackRate = rate || was.rate;
    v.currentTime = start; // moved before the sound is let through, so nothing from here is heard
    v.muted = false;
    if (!v.volume) v.volume = 0.6;
    play(v);
    emit('clip');
    watch();
    return true;
  }

  // Repeats a part of the video until stopped.
  function loop(a, b, { rate, seek = true, start = true } = {}) {
    const v = video();
    if (!v || !(b > a)) return;
    stopClip();
    const old = state.range;
    globalThis.WT.found('loop');
    state.range = { a, b, rate: rate ?? old?.rate ?? 1, laps: old && old.a === a && old.b === b ? old.laps : 0, before: old?.before ?? v.playbackRate };
    if (rate !== undefined || !old) v.playbackRate = state.range.rate * (old ? 1 : state.range.before);
    if (seek) v.currentTime = a;
    pausedFor = -1;
    emit('loop');
    if (start) { play(v); watch(); }
  }

  function setRate(rate) {
    const v = video();
    if (!state.range || !v) return;
    state.range.rate = rate;
    v.playbackRate = rate * state.range.before;
    emit('loop');
  }

  function stopLoop() {
    if (!state.range) return;
    const v = video();
    if (v) v.playbackRate = state.range.before;
    state.range = null;
    emit('loop');
  }

  function repeatLine() {
    if (state.range) return stopLoop();
    const index = state.index >= 0 ? state.index : subs.lineAt(state.lines, video()?.currentTime || 0);
    const line = state.lines[index];
    if (line) loop(line.start, line.end);
  }

  // Ends of a stretch are checked every frame; the slower tick covers a hidden tab.
  function check() {
    const v = video();
    if (!v || player()?.classList.contains('ad-showing')) return;
    const time = v.currentTime;
    if (segment) {
      if (time < segment.start - 1 || time > segment.end + 1.5) {
        if (segment.was) { Object.assign(segment, { back: time, resume: !v.paused }); stopClip(); } // you jumped somewhere else: stay there
        else segment = null;
      }
      else if (time >= segment.end - 0.03 * v.playbackRate || v.ended) {
        if (segment.was) { segment.complete = true; stopClip(); }
        else { segment = null; v.pause(); }
      }
    } else if (state.range) {
      const { a, b } = state.range;
      if (time < a - 1.5 || time > b + 1.5) stopLoop(); // you jumped somewhere else
      else if ((!v.paused && time >= b - 0.05 * v.playbackRate) || v.ended) {
        v.currentTime = a;
        state.range.laps++;
        if (v.ended) play(v);
        emit('lap');
      }
    }
  }

  function watch() {
    if (watching) return;
    watching = true;
    const frame = () => {
      check();
      if (segment || state.range) requestAnimationFrame(frame);
      else watching = false;
    };
    requestAnimationFrame(frame);
  }

  function playLine(index, { stop = false } = {}) {
    const v = video();
    const line = state.lines[index];
    if (!v || !line) return;
    stopClip();
    state.index = index;
    emit('line');
    if (state.range && !stop) return loop(line.start, line.end);
    stopLoop();
    segment = stop ? { start: line.start, end: line.end } : null;
    pausedFor = -1;
    v.currentTime = line.start;
    play(v);
    if (stop) watch();
  }

  function step(delta) {
    if (!state.lines.length) return;
    let index = state.index >= 0 ? state.index : subs.lineAt(state.lines, video()?.currentTime || 0);
    index = Math.max(0, Math.min(state.lines.length - 1, index + delta));
    playLine(index);
  }

  // A word taken from a level list gets its sentence the first time it is said.
  function giveContext(line) {
    if (!line || !state.bare.length) return;
    const said = new Set(subs.wordsIn(line.text));
    for (const word of state.bare.filter((w) => said.has(subs.normalize(w)))) {
      state.bare = state.bare.filter((w) => w !== word);
      send({ type: 'giveContext', word, sentence: line.text, translation: line.translation || '', url: link(line.start), time: line.start })
        .catch((e) => console.warn('WordTrail', e));
    }
  }

  function tick() {
    const now = performance.now();
    const elapsed = Math.min(1, (now - lastTick) / 1000);
    lastTick = now;
    if (!state.prefs) return;
    const id = videoId();
    if (id !== state.videoId) reset(id);
    emit('tick');
    const v = video();
    if (!id || !v || !state.prefs.enabled || player().classList.contains('ad-showing')) return;

    const age = now - opened;
    if (!site) wantCaptions(age);
    const time = v.currentTime;
    if (!site && state.source !== 'track' && age > 6000) readScreen(time);
    if (!state.lines.length && age > 14000 && state.status === 'waiting') { state.status = 'none'; emit('status'); }

    // Having English captions is enough, whether or not they are switched on or have arrived.
    // With nothing heard to go by (a recitation, a song), an Arabic name or channel says it is Arabic, whatever
    // subtitles it has.
    const said = details?.video === id ? details : null;
    const arabic = (spoken !== id || spokenArabic === id) && ARABIC.test(`${said?.title || pageTitle()} ${said?.channel || ''}`);
    inEnglish = foreign !== id && !arabic && (inEnglish || state.lines.length > 0 || english === id);
    if (playing()) {
      if (!inEnglish && age > 3000 && age < 60000 && now - asked > 3000) { asked = now; window.postMessage({ source: 'wordtrail-ask' }, location.origin); }
      const known = details?.video === id ? details : null;
      counting = { video: id, title: known?.title || pageTitle(), channel: known?.channel || '', at: Math.floor(time), from: site?.kind() };
      watched += elapsed;
      if (watched >= 10) flushWatched();
    }

    check();
    overhear(v, v.currentTime);
    followLine(v);
  }

  // A line reads as late when it lands exactly with the voice, so it comes up a touch before.
  const AHEAD = 0.1; // seconds of real time
  let soon = 0; // set for the moment the next line is due, which the tick alone would miss by up to a tenth

  function followLine(v) {
    clearTimeout(soon);
    if (segment) return; // the sentence on screen stays put while a stretch plays
    if (state.source !== 'track') return;

    const time = v.currentTime;
    const current = state.lines[state.index];
    const last = before;
    before = time;
    // Study mode holds after every sentence; a challenge holds until the gap is filled; a tense question waits too.
    const holds = !state.range && (state.prefs.mode === 'study' || (state.prefs.mode === 'play' && state.blank === state.index) || state.quiz === state.index);
    if (holds && current && playing() && pausedFor !== state.index &&
        time >= current.end - 0.15 * v.playbackRate && (time < current.end + 0.6 || last < current.end)) {
      pausedFor = state.index;
      v.pause();
      return;
    }
    // While auto-paused the finished sentence stays on screen.
    if (pausedFor >= 0 && pausedFor === state.index && v.paused) return; // -1 is no sentence, not a held one

    // Not ahead where a sentence is held at its end or a phrase repeats: the next line must not slip in first.
    const early = holds || state.range ? 0 : AHEAD * v.playbackRate;
    let index = subs.lineAt(state.lines, time + early);
    // A line that came up a moment early stays up when the early start stops counting: it must not flicker back.
    const shown = state.lines[state.index];
    if (!early && shown && index === state.index - 1 && time >= shown.start - 0.06 - AHEAD * v.playbackRate) index = state.index;
    if (index >= 0 && time > state.lines[index].end + 2) index = -1;
    if (index !== state.index) { state.index = index; emit('line'); giveContext(state.lines[index]); }
    const next = state.lines[Math.max(subs.lineAt(state.lines, time + early), index) + 1];
    // (lineAt itself counts a line as begun 0.05 early.)
    const wait = next && playing() ? ((next.start - 0.05 - early - time) / v.playbackRate) * 1000 : Infinity;
    if (wait < 100) soon = setTimeout(() => { if (video() === v && state.prefs.enabled) followLine(v); }, Math.max(4, wait + 2));
  }

  document.addEventListener('seeking', () => { pausedFor = -1; before = Infinity; stopPassing(false); }, true);

  // ---- marks and settings ----

  async function refresh() {
    let data;
    try {
      data = await send({ type: 'state' });
    } catch {
      return;
    }
    const native = state.prefs?.native;
    Object.assign(state, {
      prefs: data.prefs, marks: data.marks, saved: new Set(data.saved), memos: data.memos || {}, found: data.found || {}, silent: data.silent || [], bare: data.bare || [], ai: data.ai, streak: data.streak, due: data.due, focus: data.focus
    });
    globalThis.WT.setLang(data.prefs.help === 'en' ? 'en' : data.prefs.uiLang);
    subs.setLevel(data.prefs.level);
    globalThis.WT.setVoice(data.prefs.voice);
    globalThis.WT.ask.setLearner(data.prefs);
    globalThis.WT.paint(data.prefs.theme);
    emit('prefs');
    if (native && native !== data.prefs.native) translate();
  }

  const change = async (message) => { await send(message); await refresh(); };
  const setPref = (key, value) => change({ type: 'setPrefs', patch: { [key]: value } }).catch((e) => console.warn(e));
  const cycleTranslation = () => {
    const order = ['off', 'hover', 'always'];
    setPref('translation', order[(order.indexOf(state.prefs.translation) + 1) % order.length]);
  };

  const KEYS = {
    KeyA: () => step(-1),
    KeyS: () => { if (state.range) video().currentTime = state.range.a; else if (state.index >= 0) playLine(state.index); else step(0); },
    KeyR: repeatLine,
    KeyB: () => globalThis.WT.saveLine(),
    KeyD: () => step(1),
    KeyQ: () => setPref('mode', state.prefs.mode === 'study' ? 'watch' : 'study'),
    KeyW: cycleTranslation,
    KeyE: () => globalThis.WT.sheet.toggle()
  };

  // By key position, so the shortcuts also work with an Arabic keyboard layout.
  document.addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    if (!action || !state.prefs?.enabled || !state.videoId || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const target = globalThis.WT.inside(event.composedPath()[0]);
    if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName)) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  }, true);

  let pending = null;
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type !== 'changed') return;
    clearTimeout(pending);
    pending = setTimeout(refresh, 200);
  });

  globalThis.WT.app = {
    state, on: (fn) => listeners.add(fn), emit, player, video, playing, playLine, step, link, setLines,
    playClip, stopClip, capture, clipping: () => Boolean(segment?.was), capturing: () => Boolean(segment?.tape),
    resumeAfterCapture: () => { if (segment?.tape) segment.resume = true; },
    // Something opened over the video while recording: finish, then stay paused. Says whether it was going to play on.
    holdAfterCapture: () => { const was = Boolean(segment?.resume); if (segment?.tape) segment.resume = false; return was; }, loop, stopLoop, setRate, repeatLine,
    setPref, cycleTranslation, refresh, change,
    setHideText(value) { state.hideText = value; emit('line'); },
    async start() { await refresh(); setInterval(tick, 100); }
  };
})();
