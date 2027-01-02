// A video that is not YouTube's: its subtitles come from your files (or the video's own), are put in step,
// and the timing can be left to the sound. The same bar serves the player page and a page you switched us on for.
(() => {
  const WT = globalThis.WT;
  const { el, send, t, files, app } = WT;
  const { state } = app;

  const status = el('p', { className: 'film-status', role: 'status' });
  const picker = el('input', { type: 'file', accept: '.srt,.vtt,.ass,.ssa', multiple: true, hidden: true, onchange: () => { addFiles([...picker.files]); picker.value = ''; } });
  const choose = el('button', { type: 'button', className: 'film-btn choose', onclick: () => picker.click() });
  const adjust = el('button', { type: 'button', className: 'film-btn adjust', 'aria-expanded': 'false', onclick: () => open(sheet.hidden) });
  const extras = el('span', { className: 'film-extras' }); // whoever hosts the bar adds its own buttons here
  const sheet = el('div', { className: 'film-sheet', hidden: true });
  const bar = el('div', { className: 'film-bar' }, el('div', { className: 'film-row' }, status, choose, adjust, extras, picker), sheet);

  let id = '';
  let video = null;
  let english = []; // cues as the file has them
  let other = []; // the same for the learner's language
  let timing = { offset: 0, scale: 1, byHand: false };
  let names = '';
  let note = ''; // what just happened, shown in the status line
  let back = null; // how to take that back
  let shownAt = 0;

  const say = (text, undo = null) => { note = text; back = undo; shownAt = Date.now(); paint(); };
  const signed = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}`;

  function paint() {
    bar.dir = WT.dir();
    choose.textContent = t(english.length ? 'fmChange' : 'fmChoose');
    adjust.textContent = t('fmTiming');
    adjust.hidden = !english.length;
    const listening = analyser && !timing.byHand && checked < 2;
    status.textContent = note || (english.length ? `${names}${listening ? ` · ${t('fmListening')}` : ''}` : t('fmNoSubs'));
    // Drawn with the line, so that a redraw does not lose it.
    if (note && back) status.append(' ', el('button', { type: 'button', className: 'film-btn undo', textContent: t('undo'), onclick: back }));
  }

  function apply() {
    if (!english.length) return;
    const lines = WT.subs.sentences(files.toJson3(files.move(english, timing)));
    if (other.length) {
      // The second file may have been made for yet another copy: first line it up with the English one.
      const fit = files.match(english, other);
      WT.subs.addTranslation(lines, files.toJson3(files.move(fit ? files.move(other, fit) : other, timing)));
    }
    app.setLines(lines);
  }

  const save = () => send({ type: 'setFilm', id, patch: timing }).catch(() => {});

  function retime(next) {
    timing = { ...timing, ...next };
    apply();
    save();
    draw();
  }

  // cues: { english, other }, from files or from the video's own text tracks. exact: made for this very video.
  function use(cues, label, { exact = false } = {}) {
    if (cues.english) english = cues.english;
    if (cues.other) other = cues.other;
    names = label;
    note = '';
    stopListening();
    checked = exact ? 2 : 0;
    pending = null;
    heard = [];
    looked = 0;
    apply();
    paint();
  }

  async function addFiles(list) {
    const found = [];
    for (const file of list) {
      if (file.size > 3e6) continue; // far larger than any subtitle file
      const cues = files.parse(files.decode(await file.arrayBuffer()));
      if (cues.length) found.push({ name: file.name, cues, language: files.language(cues) });
    }
    if (!found.length) return say(t('fmBadFile'));
    const first = found.find((f) => f.language === 'en') || found.find((f) => f.language === 'other');
    const second = found.find((f) => f.language === 'ar' && state.prefs?.native === 'ar');
    if (!first && !english.length) return say(t('fmNeedEnglish'));
    bar.dispatchEvent(new Event('chosen'));
    use({ english: first?.cues, other: second?.cues }, [first?.name || names, second?.name].filter(Boolean).join(' · '));
  }

  // ---- by hand ----

  function open(yes) {
    sheet.hidden = !yes;
    adjust.setAttribute('aria-expanded', String(yes));
    if (yes) draw();
  }

  function draw() {
    if (sheet.hidden || !video) return;
    const now = video.currentTime;
    // The sentences around this moment, wide enough for a file that is well out.
    const near = WT.subs.sentences(files.toJson3(files.move(english, timing)));
    const middle = Math.max(0, WT.subs.lineAt(near, now));
    const step = (by) => el('button', { type: 'button', className: 'film-btn', dir: 'ltr', textContent: `${signed(by)} ${t('fmSec')}`, onclick: () => retime({ offset: Math.round((timing.offset + by) * 10) / 10, byHand: true }) });
    sheet.replaceChildren(
      el('p', { className: 'film-hint', textContent: t('fmShift', { n: signed(timing.offset) }) }),
      el('div', { className: 'film-row' }, step(-2), step(-0.3), step(0.3), step(2),
        timing.byHand ? el('button', { type: 'button', className: 'film-btn', textContent: t('fmAuto'), onclick: () => { timing.byHand = false; checked = 0; save(); draw(); say(t('fmListening')); } }) : ''),
      el('p', { className: 'film-hint', textContent: t('fmWhich') }),
      el('ol', { className: 'film-lines', dir: 'ltr' }, near.slice(Math.max(0, middle - 3), middle + 5).map((line) => el('li', {},
        el('button', {
          type: 'button', textContent: line.text,
          // Pressing takes a moment after hearing: the line began a little before now.
          onclick: () => { retime({ offset: Math.round((timing.offset + video.currentTime - 0.8 - line.start) * 10) / 10, byHand: true }); say(t('fmSet')); }
        })))),
      el('button', { type: 'button', className: 'film-btn', textContent: t('fmRefresh'), onclick: draw }));
  }

  // ---- by ear ----

  let context = null;
  let analyser = null;
  let stream = null;
  let timer = 0;
  let heard = []; // { t, v }
  let checked = 0; // answers that agreed with what is in use
  let pending = null; // an answer waiting to be given a second time
  let looked = 0;
  let deaf = false; // this video's sound cannot be read

  function ears() {
    if (analyser) return true;
    try {
      const tracks = video.captureStream().getAudioTracks();
      if (!tracks.length) return false;
      context ||= new AudioContext();
      stream = new MediaStream(tracks);
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.2;
      context.createMediaStreamSource(stream).connect(analyser); // to the analyser only: nothing is played twice
      setTimeout(paint);
      return true;
    } catch (e) {
      console.warn('WordTrail listening', e); // a site may keep its sound to itself
      analyser = null;
      return false;
    }
  }

  function stopListening() {
    stream?.getTracks().forEach((track) => track.stop());
    analyser = null;
    stream = null;
  }

  // How loud the band a voice lives in is, in decibels.
  function loudness() {
    const bins = new Float32Array(analyser.frequencyBinCount);
    analyser.getFloatFrequencyData(bins);
    const width = context.sampleRate / analyser.fftSize;
    let sum = 0;
    let n = 0;
    for (let i = Math.round(250 / width); i <= Math.round(3400 / width); i++) { sum += 10 ** (bins[i] / 10); n++; }
    return Math.max(-100, 10 * Math.log10(sum / n));
  }

  function listen() {
    if (!video || !english.length || timing.byHand || checked >= 2 || app.clipping()) return;
    if (deaf || video.paused || video.seeking || video.muted || !video.volume || video.playbackRate !== 1) return;
    if (!ears()) { deaf = true; return say(t('fmNoEars')); }
    context.resume().catch(() => {});
    const v = loudness();
    if (v <= -100) return; // no sound has arrived yet
    heard.push({ t: video.currentTime, v });
    if (heard.length > 6000) heard.shift();
    if (heard.length - looked < 100) return; // every 10 seconds of new sound
    looked = heard.length;
    const answer = files.fromSound(english, heard);
    if (!answer) return;
    const same = (a, b) => b && Math.abs(a.offset - b.offset) <= 0.4 && a.scale === b.scale;
    if (same(answer, timing)) { checked++; pending = null; if (checked >= 2) say(t('fmInStep')); return; }
    // One answer could be chance; the same one from more sound is not.
    if (!same(answer, pending)) { pending = answer; return; }
    pending = null;
    checked = 1;
    const before = { offset: timing.offset, scale: timing.scale };
    retime({ offset: answer.offset, scale: answer.scale });
    say(t('fmFixed', { n: signed(Math.round((answer.offset - before.offset) * 10) / 10) }), () => { retime({ ...before, byHand: true }); say(t('fmSet')); });
  }

  // ---- the film ----

  async function start(film) {
    stop();
    ({ id, video } = film);
    const saved = await send({ type: 'film', id }).catch(() => null);
    timing = { offset: saved?.offset || 0, scale: saved?.scale || 1, byHand: Boolean(saved?.byHand) };
    looked = 0;
    deaf = false;
    paint();
    timer = setInterval(() => {
      if (note && Date.now() - shownAt > 12000) { note = ''; paint(); }
      listen();
    }, 100);
    return saved;
  }

  function stop() {
    clearInterval(timer);
    stopListening();
    english = [];
    other = [];
    heard = [];
    looked = checked = 0;
    pending = null;
    names = note = '';
    back = null;
    open(false);
  }

  app.on((what) => { if (what === 'prefs' && state.prefs) paint(); });

  WT.film = { bar, extras, start, stop, use, addFiles, say, ready: () => english.length > 0 };
})();
