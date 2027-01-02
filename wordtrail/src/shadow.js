// Shadowing: say a part of the video as the speaker does, in three steps. Listen, say it with the words in
// sight, say it with the words gone; after each take, hear it beside the speaker's and see the two timings.
// By default the speaker says it and then it is the learner's turn; "at the same time" is there for those
// ready for it. The recording waits for the learner: it never ends before they have spoken.
// The learner's voice stays in memory: it is never saved and never sent anywhere.
(() => {
  const WT = globalThis.WT;
  const { el, iconButton, icon, app, subs, t } = WT;
  const { state } = app;
  const { after, move, saveChunk } = WT.stage;

  const FRAME = 0.02; // seconds of sound behind each measure of loudness
  const BARS = 56;
  const QUIET = 1700; // ms of silence after speaking that ends a take
  const PATIENCE = 12000; // ms waited for the first sound
  const LONG = 12; // seconds: past this a part is too long to hold in the ear

  const box = el('div', { className: 'shadow', role: 'dialog' });
  box.hidden = true;
  WT.stage.add(box);

  let s = null; // the part being practised, see open()
  let heard = null; // resolves when the clip playing now ends
  let context = null; // Web Audio: plays and reads recordings without the page's media rules
  let voice = null; // the recording being played back
  let together = false; // speak at the same time as the speaker, not after

  const audio = () => (context ||= new AudioContext());
  const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

  // The words said between two moments, each with the time it starts where that is known.
  function wordsBetween(a, b) {
    const words = [];
    for (const line of state.lines) {
      if (line.end <= a + 0.05 || line.start >= b - 0.05) continue;
      line.text.split(' ').forEach((text, i) => {
        const at = line.times?.[i];
        if (at === undefined || (at >= a - 0.12 && at < b - 0.05)) words.push({ text, at, line });
      });
    }
    return words;
  }

  function open(a, b) {
    const video = app.video();
    const words = video && b > a ? wordsBetween(a, b) : [];
    if (!words.length) return;
    close();
    WT.found('shadow');
    const held = WT.stage.clear();
    app.stopLoop();
    const resume = held || !video.paused;
    video.pause();
    video.currentTime = a; // the picture waits at the start of what is being practised
    s = { a, b, words, text: words.map((w) => w.text).join(' '), line: words[0].line, source: video.currentSrc, step: 0, phase: 'ready', rate: 1, original: null, mine: null, mic: null, peek: false, resume, turn: 0 };
    state.shadowing = true;
    app.emit('shadow');
    WT.stage.shade(true);
    box.hidden = false;
    render();
    move(box, [{ opacity: 0, transform: 'translateY(18px) scale(.96)' }, { opacity: 1, transform: 'none' }], 320);
  }

  function close({ resume = true } = {}) {
    if (!s) return;
    const was = s;
    halt();
    was.mic?.getTracks().forEach((track) => track.stop());
    s = null;
    box.hidden = true;
    state.shadowing = false;
    WT.stage.shade(false);
    app.emit('shadow');
    if (resume && was.resume) app.video()?.play()?.catch(() => {});
  }

  // Stops whatever is sounding or recording; anything still waiting on it finds its turn gone.
  function halt() {
    s.turn++;
    voice?.stop();
    voice = null;
    if (s.tape?.state === 'recording') s.tape.stop();
    s.tape = null;
    app.stopClip();
    heard?.(false);
    heard = null;
  }

  // The video says the part once. Resolves when it has, or false when it cannot.
  const play = () => new Promise((done) => {
    heard = done;
    if (!app.playClip(s.a, s.b, s.rate)) { heard = null; done(false); return; }
    follow();
  });

  // Marks the word being said as it is said, whether or not the words can be read.
  function follow() {
    const mine = s;
    const turn = s.turn;
    const step = () => {
      if (s !== mine || s.turn !== turn) return;
      const playing = app.clipping();
      const now = app.video()?.currentTime ?? 0;
      let on = -1;
      if (playing) s.words.forEach((w, i) => { if (w.at !== undefined && w.at <= now + 0.05 && w.line.start <= now + 0.05) on = i; });
      box.querySelectorAll('.shadow-text span').forEach((node, i) => node.classList.toggle('on', i === on));
      if (playing) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // How loud a stretch is over time, trimmed to where the speaking is.
  function shape(buffer, from = 0, to = buffer.duration) {
    const data = buffer.getChannelData(0);
    const size = Math.max(1, Math.floor(buffer.sampleRate * FRAME));
    const first = Math.max(0, Math.floor(from * buffer.sampleRate));
    const last = Math.min(data.length, Math.floor(to * buffer.sampleRate));
    const levels = [];
    for (let i = first; i < last; i += size) {
      let sum = 0;
      const end = Math.min(i + size, last);
      for (let j = i; j < end; j++) sum += data[j] * data[j];
      levels.push(Math.sqrt(sum / (end - i)));
    }
    const peak = levels.reduce((max, x) => Math.max(max, x), 0);
    const floor = Math.max(0.012, peak * 0.12);
    const on = levels.findIndex((x) => x > floor);
    let off = levels.length - 1;
    while (off > on && levels[off] <= floor) off--;
    if (on < 0) return { buffer, start: from, length: 0, bars: [] };
    const spoken = levels.slice(on, off + 1);
    const bars = Array.from({ length: BARS }, (_, i) => {
      const part = spoken.slice(Math.floor((i * spoken.length) / BARS), Math.max(Math.floor((i * spoken.length) / BARS) + 1, Math.floor(((i + 1) * spoken.length) / BARS)));
      return Math.min(1, part.reduce((max, x) => Math.max(max, x), 0) / peak);
    });
    return { buffer, start: first / buffer.sampleRate + on * FRAME, length: spoken.length * FRAME, bars };
  }

  const bytes = (address) => Uint8Array.from(atob(address.slice(address.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;

  // The first time through: the speaker is heard, and their sound is kept to compare with.
  async function listen() {
    const mine = s;
    const turn = s.turn;
    s.phase = 'listening';
    render();
    const clip = s.rate === 1 && !s.original ? app.capture(s.a, s.b) : null;
    if (clip && app.clipping()) follow();
    else await play();
    const got = clip ? await clip.catch(() => null) : null;
    if (s !== mine || s.turn !== turn) return;
    if (got) {
      try {
        const buffer = await audio().decodeAudioData(bytes(got.audio));
        if (s !== mine || s.turn !== turn) return;
        mine.original = shape(buffer, Math.max(0, mine.a - got.from), mine.b - got.from);
      } catch { /* compared by ear only */ }
    }
    // (a recording already made is handed over without playing: then the part is still being played above)
    while (s === mine && s.turn === turn && app.clipping()) await sleep(60);
    if (s !== mine || s.turn !== turn) return;
    s.step = 1;
    s.phase = 'ready';
    render();
  }

  // Waits for the learner: as long as it takes to begin (within reason), then until they have gone quiet.
  async function untilSaid(mine, turn) {
    const live = () => s === mine && s.turn === turn;
    const length = ((mine.b - mine.a) / mine.rate) * 1000;
    if (!mine.mic) { // nothing to listen with: leave room to say it
      const end = performance.now() + (together ? 0 : length + 1500);
      while (live() && !mine.finish && (performance.now() < end || app.clipping())) await sleep(50);
      return;
    }
    const source = audio().createMediaStreamSource(mine.mic);
    const analyser = audio().createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser); // to the meter only, never to the speakers
    audio().resume().catch(() => {});
    const samples = new Float32Array(analyser.fftSize);
    const began = performance.now();
    let lowest = 1;
    let last = 0;
    while (live() && !mine.finish) {
      await sleep(50);
      const now = performance.now();
      analyser.getFloatTimeDomainData(samples);
      const level = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
      lowest = Math.min(lowest, level);
      if (level > Math.min(0.04, Math.max(0.015, lowest * 4))) {
        last = now;
        if (!mine.spoke) { mine.spoke = true; if (live()) render(); }
      }
      const bar = box.querySelector('.meter i');
      if (bar) bar.style.width = `${Math.min(100, Math.round(level * 600))}%`;
      if (app.clipping()) continue; // still speaking along
      if (mine.spoke ? now - last > QUIET : now - began > PATIENCE) break;
      if (now - began > length * 3 + 10000) break;
    }
    source.disconnect();
  }

  // The learner's turn, recorded from the microphone: after the speaker, or along with them.
  async function take() {
    const mine = s;
    const turn = s.turn;
    const gone = () => s !== mine || s.turn !== turn;
    Object.assign(s, { phase: 'starting', mine: null, spoke: false, finish: false });
    render();
    if (!s.mic) {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        if (s !== mine) return void mic.getTracks().forEach((track) => track.stop());
        s.mic = mic;
        s.deaf = false;
      } catch {
        if (s !== mine) return;
        s.deaf = true; // still worth doing: only the comparing is lost
      }
    }
    if (gone()) return;
    if (together) {
      for (let count = 3; count > 0; count--) {
        Object.assign(s, { phase: 'count', count });
        render();
        await sleep(650);
        if (gone()) return;
      }
    } else {
      s.phase = 'playing';
      render();
      await play();
      if (gone()) return;
    }
    const chunks = [];
    const tape = s.mic ? new MediaRecorder(s.mic) : null;
    if (tape) {
      tape.ondataavailable = (event) => chunks.push(event.data);
      s.tape = tape;
      tape.start();
    }
    s.phase = 'recording';
    render();
    if (together) play();
    await untilSaid(mine, turn);
    if (gone()) return;
    app.stopClip(); // "done" while the speaker was still going
    if (tape) {
      await new Promise((done) => { tape.onstop = done; tape.stop(); });
      try {
        const buffer = await audio().decodeAudioData(await new Blob(chunks, { type: tape.mimeType }).arrayBuffer());
        if (gone()) return;
        mine.mine = shape(buffer);
      } catch { mine.mine = { length: 0, bars: [] }; }
    }
    if (gone()) return;
    s.phase = 'review';
    render();
  }

  const sound = (recording) => new Promise((done) => {
    voice?.stop();
    voice = null;
    if (!recording?.length) return done();
    voice = audio().createBufferSource();
    voice.buffer = recording.buffer;
    voice.connect(audio().destination);
    voice.onended = done;
    voice.start(0, recording.start, recording.length);
  });

  const hearSpeaker = () => (s.original?.length ? sound(s.original) : play());
  const hearMine = () => sound(s.mine);
  async function hearBoth() {
    const mine = s;
    const turn = s.turn;
    await hearSpeaker();
    await sleep(350);
    if (s === mine && s.turn === turn) await hearMine();
  }

  // The one button, and Space, walk the steps forward. Neither ever throws a take away.
  function forward() {
    if (!s) return;
    if (s.phase === 'recording') { s.finish = true; return; } // "I have said it"
    if (waiting()) return; // the speaker has the floor
    if (s.phase === 'review') {
      halt();
      if (s.step < 2) { s.step++; s.phase = 'ready'; s.mine = null; s.peek = false; }
      else s.phase = 'done';
      return render();
    }
    if (s.phase === 'done') { halt(); Object.assign(s, { step: 1, phase: 'ready', mine: null, peek: false }); return render(); }
    halt();
    return s.step === 0 ? listen() : take();
  }

  function again() {
    if (!s || s.step === 0) return s && s.phase === 'ready' ? forward() : undefined;
    halt();
    s.phase = 'ready';
    s.mine = null;
    forward();
  }

  // ---- what is on screen ----

  const waiting = () => ['listening', 'starting', 'count', 'playing'].includes(s.phase);

  // Whose turn it is, said large.
  function floor() {
    const say = (kind, ...children) => el('div', { className: `turn ${kind}`, role: 'status' }, children);
    if (s.phase === 'listening' || s.phase === 'playing') return say('them', icon('sound'), el('strong', { textContent: t('shadowHim') }), el('span', { textContent: t(s.phase === 'playing' ? 'shadowThenYou' : 'shadowStep0') }));
    if (s.phase === 'starting') return say('them', icon('mic'), el('strong', { textContent: t('shadowAllow') }));
    if (s.phase === 'count') return say('them', el('b', { textContent: String(s.count) }), el('span', { textContent: t('shadowReady') }));
    return say(`you${s.spoke ? ' hearing' : ''}`, icon('mic'), el('strong', { textContent: t('shadowYourTurn') }),
      s.mic ? el('div', { className: 'meter', 'aria-hidden': 'true' }, el('i')) : '',
      el('span', { textContent: t(!s.mic ? 'shadowNoMic' : s.spoke ? 'shadowHearing' : 'shadowSpeakNow') }));
  }

  // Before a turn: what is about to happen, and when to speak.
  function ready() {
    if (s.step === 0) return el('p', { className: 'shadow-hint', textContent: t(s.b - s.a > LONG ? 'shadowLong' : 'shadowStep0') });
    const choice = (value, label) => el('button', { type: 'button', textContent: t(label), 'aria-pressed': String(together === value), onclick: () => { together = value; render(); } });
    return el('div', { className: 'shadow-when' },
      el('p', { className: 'shadow-hint', textContent: t(together ? `shadowWith${s.step}` : `shadowStep${s.step}`) }),
      el('div', { className: 'seg', role: 'group', 'aria-label': t('shadowWhen') }, choice(false, 'shadowAfter'), choice(true, 'shadowSame')));
  }

  function verdict() {
    if (!s.mine) return s.deaf ? t('shadowNoMic') : '';
    if (!s.mine.length) return t('shadowSilent');
    if (!s.original?.length) return t('shadowByEar');
    const wanted = s.original.length / s.rate;
    const ratio = s.mine.length / wanted;
    const times = t('shadowTimes', { you: s.mine.length.toFixed(1), them: wanted.toFixed(1) });
    return `${ratio > 1.25 ? t('shadowSlow') : ratio < 0.75 ? t('shadowShort') : t('shadowGood')} ${times}`;
  }

  // The two takes on one time scale, so the longer one looks longer.
  function takes() {
    if (s.phase !== 'review') return '';
    const longest = Math.max(s.original ? s.original.length / s.rate : 0, s.mine?.length || 0, 0.1);
    const row = (name, recording, length, run, kind) => el('div', { className: `take ${kind}` },
      iconButton('sound', t('shadowHear', { who: name }), run),
      el('span', { textContent: name }),
      el('div', { className: 'wave', dir: 'ltr', 'aria-hidden': 'true' }, el('div', { style: `width:${Math.round((100 * length) / longest)}%` },
        (recording?.bars || []).map((level) => el('i', { style: `height:${Math.max(8, Math.round(level * 100))}%` })))));
    const note = verdict();
    return el('div', { className: 'takes' },
      row(t('shadowSpeaker'), s.original, s.original ? s.original.length / s.rate : 0, () => { halt(); hearSpeaker(); }, 'them'),
      s.mine?.length ? row(t('shadowYou'), s.mine, s.mine.length, () => { halt(); hearMine(); }, 'you') : '',
      note ? el('p', { className: 'shadow-verdict', dir: 'auto', textContent: note }) : '',
      s.mine?.length ? el('button', { type: 'button', className: 'link', textContent: t('shadowBoth'), onclick: () => { halt(); hearBoth(); } }) : '');
  }

  function render() {
    if (!s) return;
    box.dir = WT.dir();
    box.dataset.phase = s.phase;
    const hidden = s.step === 2 && !s.peek && s.phase !== 'review' && s.phase !== 'done';
    const label = s.phase === 'recording' ? t('shadowSaid')
      : s.phase === 'count' ? t('shadowReady')
        : waiting() ? t('shadowWait')
          : s.phase === 'review' ? t(s.step < 2 ? 'shadowNext' : 'shadowFinish')
            : s.phase === 'done' ? t('shadowMore')
              : t(`shadowDo${s.step}`);
    const main = el('button', { type: 'button', className: 'btn primary shadow-main', onclick: forward, disabled: waiting() },
      s.step && s.phase === 'ready' ? icon('mic') : null, el('span', { textContent: label }), el('kbd', { textContent: 'Space' }));
    const text = s.text.toLowerCase();
    const keep = s.phase === 'done' ? el('button', { type: 'button', className: 'btn', textContent: state.saved.has(text) ? t('saved') : t('savePart'), disabled: state.saved.has(text) }) : null;
    if (keep) keep.onclick = async () => {
      keep.disabled = true;
      await saveChunk(s.text, s.line, keep, { a: s.a, b: s.b }, { start: s.a, end: s.b });
      render();
    };
    const middle = s.phase === 'ready' ? ready()
      : s.phase === 'review' ? el('p', { className: 'shadow-hint', textContent: t('shadowCompare') })
        : s.phase === 'done' ? el('p', { className: 'shadow-hint', textContent: t('shadowDone') })
          : floor();
    box.setAttribute('aria-label', t('shadow'));
    box.replaceChildren(
      el('header', {},
        el('ol', { className: 'shadow-steps' }, [0, 1, 2].map((i) => el('li', {
          className: s.phase === 'done' || i < s.step ? 'past' : i === s.step ? 'now' : '', textContent: t(i === 1 && together ? 'shadowName1b' : `shadowName${i}`), 'aria-current': i === s.step ? 'step' : null
        }))),
        el('div', { className: 'seg', role: 'group', 'aria-label': t('speed'), dir: 'ltr' }, [0.75, 1].map((rate) => el('button', {
          type: 'button', textContent: `${rate}×`, 'aria-pressed': String(s.rate === rate), onclick: () => { halt(); s.rate = rate; if (s.phase !== 'done') { s.phase = 'ready'; s.mine = null; } render(); }
        }))),
        iconButton('close', t('close'), () => close())),
      el('p', { className: `shadow-text${hidden ? ' hide' : ''}`, dir: 'ltr' }, s.words.flatMap((w) => [el('span', { textContent: w.text }), ' '])),
      s.step === 2 && s.phase === 'ready'
        ? el('button', { type: 'button', className: 'link reveal', textContent: t(s.peek ? 'shadowHideText' : 'shadowShowText'), onclick: () => { s.peek = !s.peek; render(); } }) : '',
      middle,
      takes(),
      el('div', { className: 'shadow-actions' },
        s.phase === 'review' ? el('button', { type: 'button', className: 'btn', textContent: t('shadowAgain'), onclick: again })
          : s.step === 1 && s.phase === 'ready' ? el('button', { type: 'button', className: 'btn', textContent: t('shadowListenAgain'), onclick: () => { halt(); play(); } }) : '',
        main, keep || ''));
  }

  app.on((what) => {
    if (what === 'clip' && heard && !app.clipping()) {
      const done = heard;
      heard = null;
      done(true);
    }
    if (what === 'video' && s) close({ resume: false });
    if (what === 'prefs' && s) render();
  });

  // Space does the next thing, wherever the focus is. The other keys of the extension wait their turn.
  let held = false;
  const OURS = new Set(['Space', 'Escape', 'KeyR', 'KeyS', 'KeyA', 'KeyD', 'KeyB', 'KeyQ', 'KeyE', 'KeyW']);
  window.addEventListener('keydown', (event) => {
    if (!s || !OURS.has(event.code) || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    held ||= event.code === 'Space';
    if (event.repeat) return;
    if (event.code === 'Space') forward();
    else if (event.code === 'Escape') close();
    else if (event.code === 'KeyR') again();
  }, true);
  // The player also answers to Space coming up.
  window.addEventListener('keyup', (event) => {
    if (event.code !== 'Space' || !held) return;
    held = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  // Only its own button and Escape close it, and while it is open the video goes nowhere: it says the part
  // when asked and waits otherwise. (Another video starting is left alone: this one is then closed.)
  document.addEventListener('play', (event) => {
    if (s && !app.clipping() && event.target === app.video() && event.target.currentSrc === s.source) event.target.pause();
  }, true);

  WT.shadowing = { open, close, isOpen: () => Boolean(s) };
})();
