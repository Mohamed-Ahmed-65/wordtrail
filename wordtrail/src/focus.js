// Tense focus: marks the chosen tenses as they are said, and now and then stops to ask what the speaker meant.
(() => {
  const WT = globalThis.WT;
  const { el, iconButton, send, app, t, tenses } = WT;
  const { state } = app;

  const BATCH = 40; // sentences sent to the model at a time
  const APART = 35; // seconds of video between two questions, at least
  const MOST = 8; // questions in one video
  const PARTNER = { presentSimple: 'presentContinuous', presentContinuous: 'presentSimple', presentPerfect: 'pastSimple', pastSimple: 'presentPerfect' };
  // A time line for each tense: where "now" is, the moments, and the stretch that joins them.
  const PICTURE = {
    presentSimple: { now: 50, dots: [14, 32, 68, 86] },
    presentContinuous: { now: 50, bar: [36, 64] },
    presentPerfect: { now: 74, dots: [26], bar: [26, 74] },
    pastSimple: { now: 74, dots: [26] }
  };

  const card = el('div', { className: 'quiz', role: 'dialog' });
  card.hidden = true;
  WT.stage.add(card);

  let labels = new Map(); // from the model: line text -> phrases
  let batches = new Set(); // already asked for
  let failed = false;
  const plans = new Map(); // line index -> { found, kind, line, done }
  let shown = -1; // the line the open card belongs to
  let stops = 0;
  let lastStop = -Infinity;
  let lastTense = '';
  let focusWas = '';

  const chosen = () => String(state.prefs?.focus || '').split(',').filter((name) => tenses.TENSES.includes(name));
  const shuffle = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

  // The model's phrases when it has read this line; plain word patterns until then.
  function matches(line) {
    const want = chosen();
    if (!want.length) return [];
    const read = labels.get(line.text);
    const all = read
      ? read.map((d) => { const found = tenses.fromPhrase(line.text, d.verb, d.tense, d.base); return found && { ...found, why: d.why }; }).filter(Boolean)
      : tenses.find(line.text);
    return all.filter((found) => want.includes(found.tense));
  }

  function load() {
    if (!state.ai || state.source !== 'track' || !chosen().length || !state.lines.length || !app.playing()) return;
    const at = Math.max(0, state.index);
    for (const from of [Math.floor(at / BATCH), Math.floor((at + 10) / BATCH)].map((n) => n * BATCH)) {
      if (batches.has(from) || from >= state.lines.length) continue;
      batches.add(from);
      const video = state.videoId;
      const lines = state.lines.slice(from, from + BATCH).map((l) => l.text);
      send({ type: 'tenses', video, from, lines }).then((data) => {
        if (video !== state.videoId) return;
        for (const text of lines) labels.set(text, data[text] || []);
        for (const [index, plan] of plans) if (!plan.done) plans.delete(index);
        app.emit('line');
      }, (e) => { failed = true; console.info('WordTrail tenses', e.message); });
    }
  }

  function forget() {
    plans.clear();
    stops = 0;
    lastStop = -Infinity;
    lastTense = '';
    state.quiz = -1;
    close();
  }

  // Whether to stop at the end of this sentence, and what to ask.
  function planFor(index, line) {
    const old = plans.get(index);
    if (old) return old;
    if (!state.prefs.focusAsk || state.range || state.source !== 'track' || state.blank === index) return null;
    const apart = Math.abs(line.start - lastStop);
    if (stops >= MOST || apart < APART || state.focus.seen.includes(line.text)) return null;
    const list = matches(line);
    const found = list.find((m) => m.tense !== lastTense) || list[0];
    if (!found || (chosen().length === 2 && found.tense === lastTense && apart < APART * 2)) return null;
    // Once a tense has been understood a few times, every other question is about its form.
    const form = (state.focus.right[found.tense] || 0) >= 3 && stops % 2 === 1 && tenses.choices(found);
    const plan = { found, line, kind: form ? 'form' : 'meaning', done: false };
    plans.set(index, plan);
    return plan;
  }

  // Called each time the sentence on the video is drawn.
  function decorate(line, english) {
    if (state.prefs.focus !== focusWas) { focusWas = state.prefs.focus; forget(); }
    state.quiz = -1;
    if (!chosen().length) return;
    const tokens = english.querySelectorAll('.tok');
    for (const found of matches(line)) for (const i of found.tokens) tokens[i]?.classList.add('vt');
    const plan = planFor(state.index, line);
    if (!plan || plan.done) return;
    state.quiz = state.index;
    if (plan.kind !== 'form') return;
    for (const i of plan.found.tokens) {
      const token = tokens[i];
      if (token) token.replaceChildren(el('span', { className: 'w gap', textContent: tenses.gapped(line.text.split(' ')[i], { tokens: [0] }) }));
    }
  }

  // ---- the question ----

  const marked = (line, found) => line.text.split(' ').flatMap((token, i) => [found.tokens.includes(i) ? el('mark', { textContent: token }) : token, ' ']);

  function picture(tense) {
    const { now, dots = [], bar } = PICTURE[tense];
    const put = (tag, className, left, width, text) => {
      const node = el(tag, { className, textContent: text || '' });
      node.style.left = `${left}%`;
      if (width) node.style.width = `${width}%`;
      return node;
    };
    return el('div', { className: 'timeline', dir: 'ltr', 'aria-hidden': 'true' },
      el('i', { className: 'axis' }),
      bar ? put('i', 'stretch', bar[0], bar[1] - bar[0]) : '',
      dots.map((left) => put('i', 'moment', left)),
      put('i', 'now', now), put('span', 'label', 10, 0, t('tlPast')), put('span', 'label', now, 0, t('tlNow')));
  }

  function reveal(plan, right) {
    const { found, line } = plan;
    const url = `https://www.youtube.com/watch?v=${state.videoId}&t=${Math.floor(line.start)}s`;
    const entry = { tense: found.tense, verb: found.verb, base: found.base, sentence: line.text, translation: line.translation || '', url, time: Math.floor(line.start) };
    app.change({ type: 'focusAnswer', ...entry, right }).catch((e) => console.warn('WordTrail', e));
    const keep = el('button', { type: 'button', className: 'btn', textContent: t(right ? 'keepReview' : 'keptReview'), disabled: !right });
    keep.addEventListener('click', () => {
      keep.disabled = true;
      keep.textContent = t('keptReview');
      app.change({ type: 'keepTense', ...entry }).catch((e) => console.warn('WordTrail', e));
    });
    return [
      el('p', { className: right ? 'verdict good' : 'verdict', dir: 'auto', textContent: `${t(right ? 'yesRight' : 'notQuite')} · ${t(`mean_${found.tense}`)}` }),
      found.why ? el('p', { dir: 'auto', textContent: found.why }) : '',
      el('div', { className: 'parts', dir: 'ltr' }, found.parts.map((part) => el('span', { 'data-role': part.role },
        el('b', { textContent: part.text }), el('small', { textContent: t(`role_${part.role}`) })))),
      el('p', { className: 'formula', dir: 'ltr' }, el('b', { textContent: t(found.tense) }), ` · ${t(`form_${found.tense}`)}`),
      picture(found.tense),
      el('div', { className: 'quiz-actions' },
        el('button', { type: 'button', className: 'btn', textContent: t('hearAgain'), onclick: () => app.playClip(line.start, line.end) }),
        keep,
        el('button', { type: 'button', className: 'btn primary', textContent: t('continue'), onclick: () => { close(); app.video()?.play()?.catch(() => {}); } }))
    ];
  }

  function show(plan) {
    const { found, line, kind } = plan;
    shown = state.index;
    stops++;
    lastStop = line.start;
    lastTense = found.tense;
    const after = el('div', { className: 'reveal', 'aria-live': 'polite' });
    let options;
    if (kind === 'form') {
      const { answer, options: forms } = tenses.choices(found);
      options = shuffle(forms).map((text) => ({ text, right: text === answer }));
    } else {
      const want = chosen();
      const pair = want.length === 2 ? want : [found.tense, PARTNER[found.tense]];
      options = shuffle(pair).map((name) => ({ text: t(`mean_${name}`), right: name === found.tense }));
    }
    const sentence = el('p', { className: 'sentence', dir: 'ltr' },
      kind === 'form' ? `${tenses.gapped(line.text, found)} (${found.base})` : marked(line, found));
    const buttons = options.map((option) => el('button', {
      type: 'button', className: 'option', dir: kind === 'form' ? 'ltr' : 'auto', textContent: option.text,
      onclick: (event) => {
        plan.done = true;
        event.currentTarget.parentElement.remove();
        sentence.replaceChildren(...marked(line, found));
        after.replaceChildren(...reveal(plan, option.right));
        app.emit('line'); // the verb comes back on the video
        card.scrollTop = 0;
      }
    }));
    card.dir = WT.dir();
    card.replaceChildren(
      el('header', {}, el('small', { textContent: t(kind === 'form' ? 'whichForm' : 'whatMeans') }), iconButton('close', t('close'), skip)),
      sentence, el('div', { className: 'options' }, buttons), after);
    card.hidden = false;
    card.scrollTop = 0;
  }

  function close() {
    if (card.hidden) return;
    card.hidden = true;
    shown = -1;
  }

  // Leaving a question unanswered: it is not asked again in this viewing.
  function skip() {
    const plan = plans.get(shown);
    if (plan) plan.done = true;
    close();
    app.emit('line');
  }

  function tick() {
    if (!state.prefs?.enabled) return close();
    load();
    if (!card.hidden) { if (shown !== state.index) close(); return; }
    const plan = plans.get(state.index);
    const video = app.video();
    if (!plan || plan.done || state.quiz !== state.index || !video?.paused || app.clipping() || state.sheet) return;
    if (video.currentTime < plan.line.end - 0.6 || video.currentTime > plan.line.end + 1) return;
    if (WT.stage.busy()) return; // a word card or the menu is open
    show(plan);
  }

  document.addEventListener('play', () => { if (!card.hidden && !app.clipping()) skip(); }, true);
  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape' || card.hidden) return;
    event.stopImmediatePropagation();
    skip();
  }, true);

  // ---- choosing ----

  function picker() {
    const want = chosen();
    return el('div', { className: 'tense-picks', role: 'group', 'aria-label': t('focusTitle'), dir: 'ltr' },
      tenses.TENSES.map((name) => el('button', {
        type: 'button', textContent: t(name), 'data-tense': name, 'aria-pressed': String(want.includes(name)),
        // Two at most: the difference between them is what is worth noticing.
        onclick: () => app.setPref('focus', (want.includes(name) ? want.filter((n) => n !== name) : [...want, name].slice(-2)).join(','))
      })));
  }

  app.on((what) => {
    if (what === 'tick') return tick();
    if (what === 'video') {
      forget();
      labels = new Map();
      batches = new Set();
      failed = false;
    }
  });

  WT.focus = { decorate, picker, chosen, usesPatterns: () => !state.ai || failed };
})();
