// Repeating a part of the video: a close-up of the timeline under the sentence, with a handle at each end.
(() => {
  const WT = globalThis.WT;
  const { el, iconButton, app, t } = WT;
  const { state } = app;
  const { dock, after, move, saveChunk } = WT.stage;

  let from = 0; // the seconds the close-up shows
  let to = 1;
  let dragging = ''; // 'a' or 'b'
  let running = false;

  const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`;
  const blocks = el('div', { className: 'blocks', 'aria-hidden': 'true' });
  const chosen = el('div', { className: 'chosen' });
  const head = el('div', { className: 'head' });
  const handle = (side) => el('div', { className: `handle ${side}`, role: 'slider', tabIndex: 0, 'data-side': side, onpointerdown: grab, onpointermove: drag, onpointerup: release, onpointercancel: release, onkeydown: nudge });
  const first = handle('a');
  const last = handle('b');
  const track = el('div', { className: 'track' }, blocks, chosen, head, first, last);
  const times = el('bdi', { className: 'times', dir: 'ltr' });
  const laps = el('span', { className: 'laps', role: 'status' });
  const speeds = el('div', { className: 'seg', role: 'group' }, [0.5, 0.75, 1].map((rate) => el('button', { type: 'button', textContent: `${rate}×`, 'data-rate': rate, onclick: () => app.setRate(rate) })));
  const save = el('button', { type: 'button', className: 'btn glass', onclick: () => { const part = partOf(state.range); if (part) saveChunk(part.text, part.line, save, { a: state.range.a, b: state.range.b }); } });
  const stop = iconButton('close', '', () => app.stopLoop());
  const ask = WT.ask.button(() => {
    const part = partOf(state.range);
    const line = part && state.lines.find((l) => l.start === part.line.start);
    return part && { ...(line ? WT.ask.around(line) : { sentence: part.line.text, video: WT.ask.videoName() }), kind: 'line', text: part.text };
  }, { before: () => app.video()?.pause() });
  // The learner's AI on whatever part is picked: its answer opens on the AI page.
  const ai = {}; // the conversation about the repeated part
  const explain = el('button', { type: 'button', className: 'btn glass', onclick: (e) => {
    const part = partOf(state.range);
    if (!part) return;
    app.video()?.pause();
    WT.stage.askPage(ai, { label: t('explainAi'), about: part.text, sentence: part.line.text, from: e.currentTarget, work: () => WT.send({ type: 'explain', text: part.text, sentence: part.line.text }) });
  } });
  // Say the repeated part after the speaker (src/shadow.js).
  const shadow = el('button', { type: 'button', className: 'btn glass shadow-open', onclick: () => { if (state.range) WT.shadowing.open(state.range.a, state.range.b); } });
  const bar = el('div', { className: 'loop', role: 'group', dir: 'ltr' }, el('div', { className: 'loop-row' }, times, laps, speeds, save, shadow, explain, ask, stop), track);
  bar.hidden = true;
  dock.insertBefore(bar, after);

  // Where a handle may rest: the start or the end of any word.
  function edges(side) {
    return state.lines.flatMap((line) => (line.times?.length
      ? line.times.map((at, i) => (side === 'a' ? at : line.ends?.[i] ?? line.times[i + 1] ?? line.end))
      : [side === 'a' ? line.start : line.end]));
  }

  // The words inside the part, and the sentences they come from.
  function partOf(range) {
    if (!range) return null;
    if (range.picked) return range.picked;
    const lines = [];
    const words = [];
    for (const line of state.lines) {
      if (line.end <= range.a || line.start >= range.b) continue;
      const inside = line.text.split(' ').filter((_, i) => {
        const at = line.times?.[i] ?? line.start;
        return at >= range.a - 0.1 && at < range.b - 0.1;
      });
      if (inside.length) { lines.push(line); words.push(...inside); }
    }
    if (!lines.length) return null;
    const sentence = lines.map((l) => l.text).join(' ');
    let text = words.join(' ');
    if (text !== sentence) text = text.replace(/[,;:.!?]+$/, '');
    return { text, line: { text: sentence, translation: lines.map((l) => l.translation).filter(Boolean).join(' '), start: lines[0].start } };
  }

  const place = (time) => Math.max(0, Math.min(100, (100 * (time - from)) / (to - from)));

  function frame() {
    const { a, b } = state.range;
    const pad = Math.max(3, (b - a) * 0.6);
    from = Math.max(0, a - pad);
    to = Math.min(app.video()?.duration || b + pad, b + pad);
  }

  function paint() {
    const { a, b, rate, laps: count } = state.range;
    bar.setAttribute('aria-label', t('repeatPart'));
    chosen.style.left = first.style.left = `${place(a)}%`;
    last.style.left = `${place(b)}%`;
    chosen.style.width = `${place(b) - place(a)}%`;
    blocks.replaceChildren(...state.lines.filter((l) => l.end > from && l.start < to).map((line) => {
      const block = el('i');
      block.style.left = `${place(line.start)}%`;
      block.style.width = `calc(${place(line.end) - place(line.start)}% - 2px)`;
      return block;
    }));
    for (const [node, label, value] of [[first, 'loopStart', a], [last, 'loopEnd', b]]) {
      node.setAttribute('aria-label', t(label));
      node.setAttribute('aria-valuemin', '0');
      node.setAttribute('aria-valuemax', String(Math.round(app.video()?.duration || b)));
      node.setAttribute('aria-valuenow', value.toFixed(1));
      node.setAttribute('aria-valuetext', clock(value));
    }
    times.textContent = `${clock(a)} – ${clock(b)}`;
    laps.textContent = count ? t('times', { n: count }) : '';
    speeds.setAttribute('aria-label', t('speed'));
    for (const button of speeds.children) button.setAttribute('aria-pressed', String(Number(button.dataset.rate) === rate));
    const part = partOf(state.range);
    const saved = part && state.saved.has(part.text.toLowerCase());
    save.textContent = saved ? t('saved') : part && part.text === part.line.text ? t('saveSentence') : t('savePart');
    save.disabled = !part || saved;
    shadow.textContent = t('shadow');
    shadow.dir = WT.dir();
    explain.textContent = t('explainAi');
    explain.dir = WT.dir(); // the bar itself runs left to right
    explain.disabled = !part;
    if (ai.chat && part?.text !== ai.chat.about) { WT.stage.closeAi(ai); ai.chat = null; }
    stop.title = t('stopRepeat');
    stop.setAttribute('aria-label', t('stopRepeat'));
    band();
  }

  // The same part, marked on YouTube's progress bar.
  function band() {
    const player = app.player();
    let mark = player?.querySelector('.wt-loop');
    const length = app.video()?.duration;
    if (!state.range || !Number.isFinite(length)) { mark?.remove(); return; }
    const host = player.querySelector('.ytp-progress-bar');
    if (!host) return;
    if (mark?.parentNode !== host) { mark = el('div', { className: 'wt-loop', 'aria-hidden': 'true' }); host.append(mark); }
    mark.style.left = `${(100 * state.range.a) / length}%`;
    mark.style.width = `${(100 * (state.range.b - state.range.a)) / length}%`;
  }

  function sweep() {
    if (running) return;
    running = true;
    const step = () => {
      const video = app.video();
      if (!state.range || !video) { running = false; return; }
      head.style.left = `${place(video.currentTime)}%`;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function nearest(list, time) {
    let best;
    for (const value of list) if (best === undefined || Math.abs(value - time) < Math.abs(best - time)) best = value;
    return best;
  }

  const allowed = (side) => edges(side).filter((x) => (side === 'a' ? x <= state.range.b - 0.4 : x >= state.range.a + 0.4));

  function setEdge(side, value, options) {
    const { a, b } = state.range;
    app.loop(side === 'a' ? value : a, side === 'a' ? b : value, options);
  }

  function grab(event) {
    dragging = event.currentTarget.dataset.side;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    app.video()?.pause();
    track.classList.add('dragging');
  }

  // While dragging, the video shows the moment under the handle.
  function drag(event) {
    if (!dragging || !state.range) return;
    const box = track.getBoundingClientRect();
    const value = nearest(allowed(dragging), from + ((event.clientX - box.left) / box.width) * (to - from));
    if (value === undefined || value === state.range[dragging]) return;
    setEdge(dragging, value, { seek: false, start: false });
    app.video().currentTime = dragging === 'a' ? value : value - 0.15;
  }

  function release() {
    if (!dragging) return;
    dragging = '';
    track.classList.remove('dragging');
    if (!state.range) return;
    frame();
    app.loop(state.range.a, state.range.b);
  }

  // Arrow keys move a handle one word at a time.
  function nudge(event) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.code];
    if (!direction || !state.range) return;
    event.preventDefault();
    event.stopPropagation();
    const side = event.currentTarget.dataset.side;
    const list = allowed(side).sort((x, y) => x - y);
    const at = list.indexOf(nearest(list, state.range[side]));
    const value = list[Math.max(0, Math.min(list.length - 1, at + direction))];
    if (value === undefined) return;
    setEdge(side, value);
  }

  app.on((what) => {
    if (what === 'tick') return state.range ? band() : undefined;
    if (what === 'lap') {
      if (!state.range) return;
      laps.textContent = t('times', { n: state.range.laps });
      move(laps, [{ transform: 'scale(1.6)' }, { transform: 'none' }], 360);
      move(chosen, [{ filter: 'brightness(2.2)' }, { filter: 'none' }], 420);
      head.classList.add('jump'); // glide back to the start
      setTimeout(() => head.classList.remove('jump'), 260);
      return;
    }
    if (what === 'clip') return;
    if (!state.range) {
      bar.hidden = true;
      WT.stage.closeAi(ai);
      dragging = '';
      band();
      return;
    }
    const opening = bar.hidden;
    const { a, b } = state.range;
    // Keep the close-up still while a handle is held; otherwise follow the part.
    if (opening || (!dragging && (a < from || b > to || b - a < (to - from) * 0.2))) frame();
    bar.hidden = false;
    paint();
    sweep();
    if (opening) move(bar, [{ opacity: 0, transform: 'translateY(16px) scale(.96)' }, { opacity: 1, transform: 'none' }], 320);
  });
})();
