// Everything on the video: the sentence that lights up as it is spoken, help above the hard words,
// the word card, the button in YouTube's control bar and its menu.
(() => {
  const WT = globalThis.WT;
  const { el, icon, iconButton, send, app, subs, t } = WT;
  const { state } = app;
  const { host, root } = WT.shadow('wordtrail-overlay', 'overlay');
  host.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:63';
  host.classList.add('dark'); // over a video, whatever YouTube's theme
  const control = WT.shadow('wordtrail-button', 'button');

  const english = el('p', { className: 'en', dir: 'ltr' });
  const translated = el('p', { className: 'tr', dir: 'auto' });
  const after = el('div', { className: 'after' }); // study and challenge buttons
  const lineSave = iconButton('bookmark', '', () => saveLine());
  const lineLoop = iconButton('loop', '', () => app.repeatLine());
  // Asking is done in another app, so the video waits.
  const hold = () => { hoverPaused = false; app.video()?.pause(); };
  const lineArabic = iconButton('translate', '', () => app.cycleTranslation());
  const lineAsk = WT.ask.button(() => { const line = lineAt(); return line && { kind: 'line', text: line.text, ...WT.ask.around(line) }; }, { before: hold });
  const grip = iconButton('grip', '', () => {}); // takes the subtitles somewhere else
  grip.classList.add('grip');
  // Say this sentence after the speaker (src/shadow.js).
  const lineShadow = iconButton('mic', '', () => { const line = lineAt(); if (line) WT.shadowing?.open(line.start, line.end); });
  const tools = el('div', { className: 'tools' }, grip, lineLoop, lineSave, lineShadow, lineAsk, lineArabic);
  const subtitles = el('div', { className: 'subs' }, tools, english, translated);
  const dock = el('div', { className: 'dock' }, subtitles, after);
  const status = el('div', { className: 'status', role: 'status' });
  const card = el('div', { className: 'card', role: 'dialog' });
  const menu = el('div', { className: 'menu', role: 'dialog', 'aria-label': 'WordTrail' });
  const finale = el('div', { className: 'finale', role: 'dialog' });
  const taping = el('div', { className: 'taping', role: 'status' }, el('i'), el('span'));
  // The listening game, one click away on the picture itself.
  const earLabel = el('span');
  const ear = el('button', { type: 'button', className: 'ear', hidden: true, onclick: () => { setMenu(false); app.setPref('mode', 'play'); } }, icon('headphones'), earLabel);
  // The AI's answers get a page of their own beside the card (see "the AI page" below).
  const aiTitle = el('strong');
  const aiAbout = el('p', { className: 'ai-about', dir: 'ltr' });
  const aiLog = el('div', { className: 'ai-log', role: 'log', 'aria-live': 'polite' });
  const aiInput = el('input', { type: 'text', dir: 'auto', maxLength: 300 });
  const aiSend = el('button', { type: 'submit', className: 'btn' });
  const aiForm = el('form', { className: 'ai-ask' }, aiInput, aiSend);
  const aiClose = iconButton('close', '', () => closeAi());
  const aiPage = el('div', { className: 'aipage', role: 'dialog' }, el('header', {}, aiTitle, aiClose), aiAbout, aiLog, aiForm);
  // One's own note on what was just saved from outside the card (see "a note of one's own" below).
  const jot = el('div', { className: 'jot' });
  const offer = el('div', { className: 'jot offer', hidden: true }); // the first visit: a look around, if wanted
  const stage = el('div', { className: 'stage' }, status, taping, ear, dock, card, aiPage, menu, finale, jot, offer);
  root.append(stage);
  WT.cardOpen = () => !card.hidden || !aiPage.hidden || Boolean(WT.shadowing?.isOpen());
  card.hidden = aiPage.hidden = dock.hidden = status.hidden = menu.hidden = finale.hidden = taping.hidden = jot.hidden = true;

  const count = el('b', { hidden: true });
  const toggle = el('button', { type: 'button', className: 'wt', title: 'WordTrail', 'aria-label': 'WordTrail', 'aria-haspopup': 'dialog', onclick: () => setMenu(menu.hidden) }, icon('trail'), count);
  control.root.append(toggle);

  let glosses = {}; // hard words of this video: { word: { ar, en } }
  let glossFor = '';
  let hintError = '';
  const local = new Map(); // words translated on this computer
  let translator = null;
  let dictionary = ''; // 'available' | 'downloadable' | 'unavailable'
  let dictionaryFor = '';
  let hoverPaused = false;
  let resumeAfterCard = false;
  let open = null; // the word on the card: { word, id, line, data }
  let statusSince = 0;
  let session = []; // words saved while watching this video
  let studyShown = -1;
  let dotsKey = '';

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const move = (node, frames, duration = 280) => (reduced() || !node.animate ? null : node.animate(frames, { duration, easing: 'cubic-bezier(.16,1,.3,1)' }));
  const openSettings = () => send({ type: 'openApp', page: 'settings' }).catch(() => {});
  const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn ${kind}`, textContent: text, onclick });
  const lineAt = () => state.lines[state.index];

  // ---- which words get help ----

  // At most two a sentence, so the screen stays clean. Names (capitals mid-sentence) are left alone.
  function hardWords(line) {
    const found = [];
    line.text.split(' ').forEach((token, i) => {
      for (const word of token.match(new RegExp(subs.WORD, 'gu')) || []) {
        const id = subs.normalize(word);
        const mark = subs.markOf(state.marks, id);
        const name = i > 0 && /^\p{Lu}/u.test(word) && !/[.!?]$/.test(line.text.split(' ')[i - 1]);
        if (mark === 'known' || name || word.length < 3 || (!mark && subs.isCommon(id))) continue;
        if (Object.keys(glosses).length && !glosses[id] && mark !== 'learning') continue;
        // Your own words first, then the ones just above your level: the next step, not the hardest word.
        const level = subs.levelOf(id);
        found.push({ id, weight: (mark === 'learning' ? 1000 : 0) + (level ? 100 - level * 10 : 0) + Math.min(9, id.length) });
      }
    });
    return new Set(found.sort((a, b) => b.weight - a.weight).slice(0, 2).map((f) => f.id));
  }

  const glossOf = (id) => (state.prefs.help === 'en' ? glosses[id]?.en : glosses[id]?.ar || local.get(id)) || '';

  // Automatic captions are translated by YouTube in pieces that are not our sentences, so the Arabic can run a
  // few words early or late. Where Chrome can translate here, the sentence itself is translated instead.
  async function matchTranslation(line, node) {
    const automatic = !line.caption && line.ends?.some((end) => end !== undefined);
    if (!automatic || !translator || line.matched || state.prefs.help === 'en') return;
    line.matched = true;
    try {
      line.translation = await translator.translate(line.text);
      if (node.isConnected && lineAt() === line) node.textContent = line.translation;
    } catch {
      line.matched = false; // YouTube's stays
    }
  }

  async function translateOnDevice(id, node) {
    if (!translator || state.prefs.help === 'en' || glossOf(id)) return;
    try {
      local.set(id, await translator.translate(id));
      if (node.isConnected) node.dataset.gloss = local.get(id);
    } catch {
      // the word simply stays without a hint
    }
  }

  // Chrome can translate on this computer for free; it needs one click to download the language.
  async function prepareDictionary(download = false) {
    const Translator = globalThis.Translator;
    const target = state.prefs.native;
    if (!Translator) { dictionary = 'unavailable'; return; }
    const pair = { sourceLanguage: 'en', targetLanguage: target };
    try {
      dictionary = await Translator.availability(pair);
      if (dictionary === 'available' || download) {
        translator = await Translator.create(pair);
        dictionary = 'available';
        local.clear();
      }
    } catch {
      dictionary = 'unavailable';
    }
    if (download) { renderMenu(); renderLine(); }
  }

  async function loadGlosses() {
    const video = state.videoId;
    glossFor = video;
    const words = subs.study(state.lines, state.marks).words.slice(0, 80).map((w) => w.word);
    if (!words.length) return;
    try {
      const data = await send({ type: 'glosses', video, words, transcript: state.lines.map((l) => l.text).join(' ') });
      if (video !== state.videoId) return;
      glosses = data;
      hintError = '';
      dotsKey = '';
      renderLine();
    } catch (e) {
      hintError = e.message;
    }
    if (!menu.hidden) renderMenu();
  }

  // ---- the sentence ----

  function renderLine() {
    const p = state.prefs;
    const line = lineAt();
    const active = Boolean(p?.enabled && state.videoId);
    document.documentElement.classList.toggle('wt-hide-captions', active && state.lines.length > 0);
    dock.hidden = !active || (!line && !state.range) || state.hideText || state.sheet;
    subtitles.hidden = !line;
    after.replaceChildren();
    after.classList.remove('game');
    state.blank = -1;
    studyShown = -1;
    if (dock.hidden || !line) return;
    maybeOffer();
    for (const [node, label] of [[grip, 'moveSubs'], [lineShadow, 'shadow'], [lineAsk, 'ask'], [lineLoop, 'repeatLine'], [lineSave, 'saveLine']]) { node.title = t(label); node.setAttribute('aria-label', t(label)); }
    const arabicState = `${t('trMode')}: ${t(`tr_${p.translation}`)}`;
    lineArabic.title = arabicState;
    lineArabic.setAttribute('aria-label', arabicState);
    lineArabic.hidden = p.help === 'en';
    lineArabic.dataset.mode = p.translation;
    lineSave.classList.toggle('on', state.saved.has(line.text.toLowerCase()));

    subtitles.classList.remove('aimed');
    // In the game the sentence stays bare: no tints, hints or underlines to compete with the gap.
    const inGame = p.mode === 'play' && !state.range;
    stage.classList.toggle('gaming', inGame);
    english.classList.remove('asking'); // the game says so again while it waits for an answer
    english.replaceChildren(...line.text.split(' ').flatMap((token) =>
      [el('span', { className: 'tok' }, WT.words(token, state.marks, (word, node) => openCard(word, line, node))), ' ']));
    // Common chunks are tinted, as one piece, with their level.
    if (p.chunks && !inGame) {
      const tokens = english.querySelectorAll('.tok');
      for (const { from, to, chunk } of WT.chunks.find(line.text.split(' '))) {
        for (let i = from; i <= to; i++) {
          tokens[i].classList.add('ck');
          tokens[i].classList.toggle('ck-a', i === from);
          tokens[i].classList.toggle('ck-b', i === to);
          tokens[i].dataset.level = chunk.level;
          tokens[i].title = WT.chunks.about(chunk);
        }
      }
    }
    const hard = inGame ? new Set() : hardWords(line);
    for (const node of english.querySelectorAll('.w')) {
      const id = node.dataset.word;
      const learning = node.dataset.mark === 'learning';
      if (!inGame && (learning || hard.has(id))) node.replaceChildren(el('u', { textContent: node.textContent })); // underline the word, not its hint
      if (!hard.has(id)) continue;
      node.classList.add('hard');
      if (glossOf(id)) node.dataset.gloss = glossOf(id);
      else translateOnDevice(id, node);
    }

    const showTranslation = p.help !== 'en' && p.translation !== 'off' && Boolean(line.translation);
    translated.textContent = line.translation;
    translated.hidden = !showTranslation;
    if (showTranslation) matchTranslation(line, translated);
    // Listen first: the English waits behind a blur until it is pointed at. The Arabic would give it away, so it waits too.
    const blind = p.listenFirst && !inGame && !state.range;
    const held = p.translation === 'hover' || blind;
    english.classList.toggle('peek', blind);
    english.title = blind ? t('showLine') : '';
    translated.classList.toggle('peek', held);
    translated.title = held ? t('showArabic') : '';
    if (p.mode === 'play' && !state.range) WT.game?.decorate(line, english, translated, hard);
    // Show which words are being repeated.
    if (state.range) english.querySelectorAll('.tok').forEach((token, i) => {
      const at = line.times?.[i] ?? line.start;
      token.classList.toggle('sel', at >= state.range.a - 0.1 && at < state.range.b - 0.1);
    });
    if (!inGame) WT.focus?.decorate(line, english);
    else state.quiz = -1; // one question at a time: no tense question while the game is on
    light();
    seat();
  }

  // ---- where the subtitles sit ----

  // Some videos have captions burnt into the picture, so the line can be put anywhere on it. The place is kept
  // as shares of the picture's size, so it holds in theater and full screen. Below zero means "where it usually is".
  let moving = null;
  function seat() {
    const { lift, slide } = moving?.to || state.prefs || {};
    const placed = lift >= 0;
    stage.classList.toggle('moved', placed);
    if (!placed) { dock.style.transform = ''; return null; }
    const height = stage.clientHeight;
    const width = stage.clientWidth;
    if (!height || dock.hidden) return null;
    // Clear of YouTube's controls while they show, and of the top edge, where the line's buttons need room.
    const floor = stage.classList.contains('idle') || moving ? 4 : 58 * (Number(scale) || 1);
    const up = Math.max(floor, Math.min(lift * height, height - dock.offsetHeight - 44));
    const room = Math.max(0, (width - subtitles.offsetWidth) / 2 - 4);
    const across = Math.max(-room, Math.min(room, slide * width));
    stage.style.setProperty('--lift', `${Math.round(up)}px`);
    dock.style.transform = `translateX(${Math.round(across)}px)`;
    return { lift: up / height, slide: across / width };
  }

  function keep(place) {
    Object.assign(state.prefs, place); // at once, so it does not jump back while it is being saved
    seat();
    app.change({ type: 'setPrefs', patch: place }).catch((e) => console.warn('WordTrail', e));
  }
  // Where the box is now, in the same shares.
  function spot() {
    const box = stage.getBoundingClientRect();
    const at = subtitles.getBoundingClientRect();
    return {
      lift: (box.bottom - dock.getBoundingClientRect().bottom) / box.height,
      slide: (at.left + at.width / 2 - box.left - box.width / 2) / box.width
    };
  }
  // Words, the translation and the other buttons keep their own presses; the rest of the box is a handle.
  const handle = (node) => !node.closest('.tok, .tr, button:not(.grip)');

  subtitles.addEventListener('pointerdown', (event) => {
    if (event.button || !handle(event.target)) return;
    event.preventDefault();
    moving = { x: event.clientX, y: event.clientY, from: spot(), to: null };
    subtitles.setPointerCapture(event.pointerId);
  });
  subtitles.addEventListener('pointermove', (event) => {
    if (!moving) return;
    const dx = event.clientX - moving.x;
    const dy = event.clientY - moving.y;
    if (!moving.to && Math.hypot(dx, dy) < 5) return; // a press, not yet a drag
    stage.classList.add('dragging');
    moving.to = { lift: Math.max(0, moving.from.lift - dy / stage.clientHeight), slide: moving.from.slide + dx / stage.clientWidth };
    seat();
  });
  const drop = () => {
    if (!moving) return;
    const place = moving.to && seat();
    moving = null;
    stage.classList.remove('dragging');
    if (place) keep(place);
  };
  subtitles.addEventListener('pointerup', drop);
  subtitles.addEventListener('pointercancel', drop);
  const putBack = () => keep({ lift: -1, slide: 0 });
  subtitles.addEventListener('dblclick', (event) => { if (handle(event.target)) putBack(); });
  grip.addEventListener('keydown', (event) => {
    const step = { ArrowUp: [0.03, 0], ArrowDown: [-0.03, 0], ArrowLeft: [0, -0.03], ArrowRight: [0, 0.03] }[event.key];
    if (event.key !== 'Home' && !step) return;
    event.preventDefault();
    if (!step) return putBack();
    const now = spot();
    keep({ lift: Math.max(0, now.lift + step[0]), slide: now.slide + step[1] });
  });

  // Words light up as they are said.
  function light() {
    const line = lineAt();
    const time = app.video()?.currentTime;
    if (!line || dock.hidden) return;
    const tokens = english.querySelectorAll('.tok');
    let current = -1;
    // A word lights a touch before its time, or it reads as late. Estimated times get a little more.
    if (line.times) line.times.forEach((at, i) => { if (time >= at - (line.ends?.[i] !== undefined ? 0.05 : 0.1)) current = i; });
    tokens.forEach((token, i) => {
      token.classList.toggle('later', Boolean(line.times) && i > current);
      token.classList.toggle('now', i === current && app.playing());
    });
  }

  // The tick is too coarse for this: a word would light up as much as a tenth of a second late.
  let gliding = false;
  function glide() {
    if (gliding || !app.playing() || dock.hidden) return;
    gliding = true;
    const frame = () => {
      if (!app.playing() || dock.hidden) { gliding = false; return; }
      light();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  // Study mode: when the sentence ends and the video holds, offer the next moves.
  function studyBar() {
    const video = app.video();
    if (state.prefs.mode !== 'study' || state.quiz === state.index || state.range || app.clipping() || dock.hidden || !video?.paused || !card.hidden || studyShown === state.index) return;
    const line = lineAt();
    if (!line || video.currentTime < line.end - 0.6) return;
    studyShown = state.index;
    after.replaceChildren(
      button(t('replayLine'), () => app.playLine(state.index, { stop: true }), 'glass'),
      state.prefs.help !== 'en' && line.translation ? button(t('showTr'), () => { translated.hidden = false; translated.classList.remove('peek'); }, 'glass') : '',
      button(t('continue'), () => video.play()?.catch(() => {}), 'glass strong'));
    move(after, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }]);
  }

  function renderStatus() {
    const active = Boolean(state.prefs?.enabled && state.videoId);
    const key = { waiting: 'waiting', none: 'noCaptions', screen: 'screenMode', file: 'chooseSubs' }[state.status];
    status.hidden = !active || !key || (state.status !== 'none' && state.lines.length > 0 && performance.now() - statusSince > 6000);
    status.textContent = key ? t(key) : '';
  }

  // The line can slide or change under a pointer that is only resting there (YouTube's controls coming
  // and going, the next caption). Only a pointer that really moved counts as pointing at a word.
  let pointer = '';
  const where = (event) => `${event.screenX},${event.screenY}`;
  const moveAway = () => {
    if (hoverPaused && card.hidden) app.video()?.play()?.catch(() => {});
    hoverPaused = false;
  };
  const moved = (event) => {
    if (where(event) === pointer) return;
    pointer = where(event);
    const path = event.composedPath();
    const over = path.includes(subtitles);
    subtitles.classList.toggle('aimed', over);
    if (!over) return moveAway();
    // Not in the game: the pointer crosses the words on its way to the choices.
    if (stage.classList.contains('gaming')) return;
    if (!path.some((node) => node.classList?.contains('w')) || !state.prefs?.hoverPause || !app.playing() || app.clipping()) return;
    app.video().pause();
    hoverPaused = true;
  };
  // Inside our layer the whole path is seen only from its root: on a page of someone else's the root is closed.
  root.addEventListener('pointermove', moved, true);
  document.addEventListener('pointermove', (event) => { if (!event.composedPath().includes(host)) moved(event); }, true);
  subtitles.addEventListener('pointerleave', (event) => {
    subtitles.classList.remove('aimed');
    if (where(event) !== pointer) moveAway(); // it left, rather than the line sliding away
  });

  // ---- repeating and saving a phrase ----

  let dragFrom = -1; // the word where a drag began
  let dragTo = -1;
  const tokenAt = (node) => [...english.querySelectorAll('.tok')].indexOf(node.closest?.('.tok'));
  const paintDrag = () => english.querySelectorAll('.tok').forEach((token, i) => token.classList.toggle('sel', i >= Math.min(dragFrom, dragTo) && i <= Math.max(dragFrom, dragTo)));

  english.addEventListener('pointerdown', (event) => {
    dragFrom = dragTo = event.button || english.classList.contains('asking') ? -1 : tokenAt(event.target);
  });
  document.addEventListener('pointermove', (event) => {
    if (dragFrom < 0) return;
    const hit = root.elementFromPoint(event.clientX, event.clientY);
    const at = hit ? tokenAt(hit) : -1;
    if (dragFrom < 0 || at < 0 || !(event.buttons & 1) || at === dragTo) return;
    dragTo = at;
    app.video()?.pause();
    paintDrag();
  });
  document.addEventListener('pointerup', () => {
    const line = lineAt();
    const [i, j] = [Math.min(dragFrom, dragTo), Math.max(dragFrom, dragTo)];
    dragFrom = dragTo = -1;
    if (!line || i < 0 || i === j) return;
    const words = line.text.split(' ');
    let text = words.slice(i, j + 1).join(' ');
    if (i > 0 || j < words.length - 1) text = text.replace(/[,;:.!?]+$/, '');
    hoverPaused = false;
    app.loop(subs.span(line, i).start, subs.span(line, j).end);
    if (state.range) state.range.picked = { text, line };
    app.emit('loop');
  }, true);

  const shorten = (text) => (text.length > 28 ? `${text.slice(0, 26)}…` : text);

  // Records the sentence (or the part itself) and keeps it with the card, so review sounds like the video.
  async function keepSound(id, range, part) {
    if (state.source !== 'track') return;
    const piece = part || { start: range.a, end: range.b };
    // A caption is not always shown exactly while it is said, so the word's own time counts too. The room on
    // both sides is for the player, which does not start or stop to the split second.
    const clip = await app.capture(Math.max(0, Math.min(range.a, piece.start) - 0.6), Math.max(range.b, piece.end) + 0.4);
    if (!clip) return;
    await app.change({ type: 'saveAudio', word: id, audio: clip.audio, from: Math.max(0, piece.start - clip.from), to: piece.end - clip.from }).catch((e) => console.warn(e));
  }

  // A chunk: a sentence or a phrase kept whole, reviewed with its own cards.
  async function saveChunk(text, line, from, range, part) {
    const inCard = Boolean(from && card.contains(from));
    // Pressing save on what is already kept is how a note is added to it later.
    if (state.saved.has(text.toLowerCase())) return void (inCard ? noteInCard(text) : offerNote(text));
    const at = (from || subtitles).getBoundingClientRect();
    let meaning = '';
    // The sentence already has its translation; a phrase gets one from the dictionary on this computer.
    if (text !== line.text && translator && state.prefs.help !== 'en') {
      try { meaning = await translator.translate(text); } catch { /* saved without it */ }
    }
    const url = app.link(line.start);
    try {
      await app.change({ type: 'saveWord', chunk: true, word: text, sentence: line.text, translation: line.translation, card: meaning ? { meaning } : null, url, time: Math.floor(line.start) });
      session.push({ id: text, start: line.start });
      fly(shorten(text), at);
      keepSound(text, range || { a: line.start, b: line.end }, part);
      if (inCard) noteInCard(text);
      else offerNote(text);
    } catch (e) {
      status.textContent = e.message;
      status.hidden = false;
    }
  }

  function saveLine() {
    const line = lineAt();
    if (line && !dock.hidden) saveChunk(line.text, line, english);
  }

  // ---- word card ----

  // A press keeps the blurred Arabic clear until the next sentence.
  translated.addEventListener('click', () => translated.classList.remove('peek'));

  function openCard(word, line, from) {
    if (!line || from?.classList.contains('gap')) return;
    const id = subs.normalize(word);
    const here = from && english.contains(from) ? tokenAt(from) : -1;
    const index = here >= 0 ? here : line.text.split(' ').findIndex((token) => subs.wordsIn(token).includes(id));
    // Pressing the same word again puts its card away.
    if (!card.hidden && open?.id === id && open.line === line && open.index === index) return void closeCard();
    if (app.capturing()) { // let the recording finish under the card
      const was = app.holdAfterCapture();
      if (card.hidden) resumeAfterCard = was;
    } else {
      app.stopClip();
      if (card.hidden) {
        resumeAfterCard = app.playing() || hoverPaused;
        app.video()?.pause();
      }
    }
    setMenu(false);
    closeAi(true);
    WT.found('word');
    open = { word, id, line, index, data: null, dict: null, arabic: false };
    card.hidden = false;
    renderCard();
    place(from);
    if (state.saved.has(open.id)) look();
  }

  // The card sits above the word, and only covers the sentence when it needs the room.
  // With the subtitles moved to the top of the picture, the card opens under the word instead.
  let anchor = 64;
  let below = false;
  let home = { left: 12, width: 380 }; // where the card stands when it is alone
  function fit() {
    if (card.hidden) return;
    fitCard();
    layoutAi();
  }
  function fitCard() {
    const height = stage.clientHeight;
    card.style.maxHeight = 'none';
    const edge = Math.max(12, Math.min(anchor, height - card.offsetHeight - 12));
    card.style.top = below ? `${edge}px` : 'auto';
    card.style.bottom = below ? 'auto' : `${edge}px`;
    card.style.maxHeight = `${height - edge - 12}px`;
  }

  // More meanings opened, or closed: find the card's place again. (`toggle` does not bubble.)
  card.addEventListener('toggle', () => fit(), true);

  // It grows out of the word that was clicked.
  function place(from) {
    const box = stage.getBoundingClientRect();
    const at = from?.isConnected ? from.getBoundingClientRect() : null;
    const width = Math.min(380, box.width - 24);
    const center = at ? at.left + at.width / 2 - box.left : box.width / 2;
    const left = Math.max(12, Math.min(box.width - width - 12, center - width / 2));
    below = Boolean(at) && english.contains(from) && at.top - box.top < box.height * 0.4;
    anchor = at ? Math.max(12, below ? subtitles.getBoundingClientRect().bottom - box.top + 8 : box.bottom - at.top + 8) : 64;
    home = { left, width };
    card.style.width = `${width}px`;
    card.style.left = `${left}px`;
    card.style.transformOrigin = `${center - left}px ${below ? '0%' : '100%'}`;
    fit();
    move(card, [{ opacity: 0, transform: 'translateY(14px) scale(.8)' }, { opacity: 1, transform: 'none' }]);
  }

  function closeCard() {
    if (card.hidden) return;
    card.hidden = true;
    if (chat?.holder === open) closeAi(true);
    open = null;
    if (app.capturing()) { if (resumeAfterCard) app.resumeAfterCapture(); }
    else {
      app.stopClip();
      if (resumeAfterCard) app.video()?.play()?.catch(() => {});
    }
    resumeAfterCard = false;
  }

  const sentenceWithMark = (text, id) => text.split(subs.WORD).map((part) => (subs.normalize(part) === id ? el('mark', { textContent: part }) : part));

  const meaningBox = el('div', { className: 'meaning' });
  const chunkBox = el('div', { className: 'in-chunk' });
  const extraBox = el('div', { className: 'extra', dir: 'auto' });
  const sentenceTools = el('div', { className: 'more' });
  const actions = el('div', { className: 'actions' });
  const noteBox = el('div', { className: 'noting' });

  // The word as the speaker said it. The computer voice is only for when the video has no timing for it.
  function hear(rate) {
    const { line, index, word } = open;
    if (state.source === 'track' && line.times && index >= 0) {
      const { start, end } = subs.span(line, index);
      if (app.playClip(start, end, rate)) return;
    }
    WT.speak(word, rate ? 0.6 : 0.95);
  }

  // A stretch of the line, without the punctuation that only belongs to the whole of it.
  const partText = (words, a, b) => {
    const text = words.slice(a, b + 1).join(' ');
    return a > 0 || b < words.length - 1 ? text.replace(/[,;:.!?]+$/, '') : text;
  };
  const sentenceBox = el('div', { className: 'said' });

  function renderSentence() {
    const { line, id, part } = open;
    const words = line.text.split(' ');
    const redraw = () => { renderSentence(); fit(); };
    if (!part) {
      sentenceBox.replaceChildren(
        el('p', { className: 'sentence', dir: 'ltr' }, sentenceWithMark(line.text, id)),
        words.length > 1 ? button(t('partPick'), () => { const i = Math.max(0, open.index); open.part = { a: i, b: i }; redraw(); }, 'quiet part-start') : '');
      return;
    }
    const { a, b } = part;
    const text = partText(words, a, b);
    const timed = state.source === 'track' && Boolean(line.times);
    const sound = () => ({ start: subs.span(line, a).start, end: subs.span(line, b).end });
    // One word chosen: the next press is the other end. A stretch chosen: the next press starts again.
    const pick = (i) => { open.part = a === b ? { a: Math.min(a, i), b: Math.max(a, i) } : { a: i, b: i }; redraw(); };
    const keep = button(state.saved.has(text.toLowerCase()) ? t('saved') : t('savePart'), async () => {
      const asked = open;
      keep.disabled = true;
      await saveChunk(text, line, sentenceBox, { a: line.start, b: line.end }, timed ? sound() : undefined);
      if (open === asked) { asked.part = null; redraw(); }
    }, 'primary');
    keep.disabled = state.saved.has(text.toLowerCase());
    sentenceBox.replaceChildren(
      el('p', { className: 'sentence pickable', dir: 'ltr' }, words.flatMap((word, i) => [
        el('button', { type: 'button', className: i >= a && i <= b ? 'pk on' : 'pk', textContent: word, 'aria-pressed': String(i >= a && i <= b), onclick: () => pick(i) }), ' '])),
      el('p', { className: 'muted part-hint', textContent: t(a === b ? 'partHint' : 'partAgain') }),
      el('div', { className: 'part-do' },
        keep,
        timed ? button(t('hearPart'), () => { const { start, end } = sound(); app.playClip(start, end); }) : '',
        state.ai ? button(t('explainAi'), (e) => explainText(text, line.text, e.currentTarget)) : '',
        WT.ask.button(() => ({ kind: 'line', ...WT.ask.around(line), text }), { label: true, className: 'btn', before: hold }),
        button(t('cancel'), () => { open.part = null; redraw(); }, 'quiet')));
  }

  function renderCard() {
    const { word, line } = open;
    card.dir = WT.dir();
    // The word first; then every way of hearing it, together, each with its name.
    const way = (node, name) => { node.append(el('span', { textContent: t(name) })); return node; };
    const fromVideo = state.source === 'track' && Boolean(line.times);
    card.replaceChildren(
      el('header', {},
        el('strong', { textContent: word, dir: 'ltr' }),
        WT.levelTag(subs.levelOf(word)) || '',
        iconButton('close', t('close'), closeCard)),
      el('div', { className: 'listen', role: 'group', 'aria-label': t('listen') },
        way(iconButton('sound', t('hearInVideo'), () => hear(), { className: 'ib hear' }), fromVideo ? 'wayVideo' : 'wayListen'),
        way(el('button', { type: 'button', className: 'ib slow', title: t('hearSlow'), 'aria-label': t('hearSlow'), onclick: () => hear(0.6) }, el('b', { textContent: '0.6×', dir: 'ltr' })), 'waySlow'),
        way(iconButton('book', t('fromDictionary'), () => { app.stopClip(); WT.speak(word); }, { className: 'ib dict' }), 'wayDictionary'),
        way(iconButton('loop', t('repeatLine'), () => { resumeAfterCard = false; closeCard(); app.loop(line.start, line.end); }), 'wayRepeat')),
      meaningBox, chunkBox,
      el('div', { className: 'context' }, sentenceBox, sentenceTools),
      actions, noteBox, extraBox);
    extraBox.textContent = '';
    noteBox.dataset.for = '';
    noteBox.replaceChildren();
    renderSentence();
    renderChunk();
    renderMeaning();
    renderActions();
  }

  // The chunk the pressed word belongs to, if it is part of one here.
  function renderChunk() {
    const { line, index } = open;
    const hit = state.prefs.chunks ? WT.chunks.find(line.text.split(' ')).find((c) => index >= c.from && index <= c.to) : null;
    chunkBox.hidden = !hit;
    if (!hit) return void chunkBox.replaceChildren();
    const { chunk, from, to } = hit;
    const text = partText(line.text.split(' '), from, to);
    const kept = state.saved.has(text.toLowerCase());
    const keep = button(kept ? t('saved') : t('savePhrase'), async () => {
      const asked = open;
      keep.disabled = true;
      await saveChunk(text, line, chunkBox, { a: line.start, b: line.end },
        state.source === 'track' && line.times ? { start: subs.span(line, from).start, end: subs.span(line, to).end } : undefined);
      if (open === asked) renderChunk();
    }, 'small');
    keep.disabled = kept;
    chunkBox.replaceChildren(
      el('p', {}, el('small', { textContent: t('partOfChunk') }), ' ', el('b', { dir: 'ltr', textContent: chunk.phrase }), ' ', WT.levelTag(chunk.level)),
      el('p', { className: 'muted', dir: 'ltr', textContent: chunk.meaning }),
      WT.veil(chunk.arabic, false, 'dict-arabic'), keep);
  }

  // Chrome's on-device Arabic, or the hint already made for this video.
  const quickArabic = (id) => glosses[id]?.ar || local.get(id) || '';

  // Arabic is always one click away, even when learning in English only.
  function arabicPart() {
    const { id, line, data } = open;
    const quick = data?.meaning || quickArabic(id);
    if (!open.arabic) {
      return button(t('inArabic'), async () => {
        const asked = open;
        asked.arabic = true;
        if (!quick && translator) { try { local.set(id, await translator.translate(id)); } catch { /* shown as missing below */ } }
        if (open === asked) renderMeaning();
      }, 'quiet');
    }
    // The word's own Arabic first; the sentence's under its own name, so it is never read as the word's meaning.
    const word = [quick, data?.exampleMeaning, data?.tip].filter(Boolean);
    return el('div', { className: 'arabic', dir: 'auto' },
      word.length
        ? word.map((text, i) => el('p', { className: i ? '' : 'big', dir: 'auto', textContent: text }))
        : el('p', { className: 'muted', textContent: t('noWordArabic') }),
      line.translation ? el('div', { className: 'whole' }, el('small', { textContent: t('sentenceArabic') }), el('p', { dir: 'auto', textContent: line.translation })) : '');
  }

  // What the dictionary said, without AI. `open.arabic` has been pressed on a saved word or in English-only mode.
  function dictPart() {
    const { dict, id } = open;
    const english = state.prefs.help === 'en';
    return WT.wordInfo(english ? { ...dict, entries: dict.entries.map((e) => ({ ...e, senses: e.senses.map((x) => ({ ...x, arabic: [] })) })) } : dict,
      { arabic: english ? '' : quickArabic(id), open: !english && state.prefs.translation === 'always' });
  }

  const askAi = () => (state.ai ? button(t('explainAi'), (e) => explain(e.currentTarget), open.dict ? 'quiet ai' : 'primary ai') : '');

  const next = (...items) => el('div', { className: 'next' }, items);

  function renderMeaning() {
    const english = state.prefs.help === 'en';
    const { data, dict } = open;
    if (!data) {
      if (!dict) {
        const quick = !english && glossOf(open.id);
        meaningBox.replaceChildren(
          quick ? el('p', { className: 'big', dir: 'auto', textContent: quick }) : el('p', { className: 'muted', textContent: t('guess') }),
          // With a key, the learner's AI answers first, as before; the dictionary needs none.
          next(button(t('show'), state.ai ? (e) => explain(e.currentTarget) : look, 'primary'), state.ai ? button(t('fromTheDictionary'), look, 'quiet') : '', english ? arabicPart() : ''));
      } else {
        meaningBox.replaceChildren(dictPart(), next(askAi(), english ? arabicPart() : ''));
      }
      return fit();
    }
    const asked = open;
    // The level already stands beside the word: it is only said again here when the AI's differs.
    const level = subs.levelOf(asked.word);
    const heading = level ? subs.LEVELS[level - 1] : '';
    const details = [english ? '' : data.pos, data.ipa && el('bdi', { dir: 'ltr', textContent: `/${data.ipa.replaceAll('/', '')}/` }), data.level === heading ? '' : data.level]
      .filter(Boolean).flatMap((part, i) => (i ? ['  ·  ', part] : [part]));
    meaningBox.replaceChildren(
      el('p', { className: 'big', dir: english ? 'ltr' : 'auto', textContent: english ? data.definition || data.meaning : data.meaning }),
      el('p', { className: 'muted' }, details),
      next(
        english ? arabicPart() : '',
        explained(data).length && asked.chat ? button(t('aiMore'), (e) => showAi(asked.chat, e.currentTarget), 'quiet ai') : '',
        dict ? el('details', { ontoggle: () => fit() }, el('summary', { textContent: t('fromTheDictionary') }), dictPart()) : ''));
    fit();
  }

  // The dictionary, then Chrome's translator for the Arabic when it has it.
  async function look() {
    const asked = open;
    meaningBox.replaceChildren(el('p', { className: 'muted', textContent: t('thinking') }));
    if (translator && state.prefs.help !== 'en' && !quickArabic(asked.id)) {
      try { local.set(asked.id, await translator.translate(asked.id)); } catch { /* English only */ }
    }
    try {
      const dict = await send({ type: 'lookup', word: asked.id });
      if (open !== asked) return;
      asked.dict = dict;
      renderMeaning();
    } catch (e) {
      if (open !== asked) return;
      meaningBox.replaceChildren(el('p', { className: 'error', dir: 'auto', textContent: e.message }), button(t('again'), look, 'primary'), askAi());
      fit();
    }
  }

  // The long part of an AI explanation, each piece under its name.
  function explained(data) {
    const english = state.prefs.help === 'en';
    return [
      english ? null : [t('definition'), data.definition],
      [t('synonyms'), data.synonyms],
      [t('example'), english ? data.example : [data.example, data.exampleMeaning].filter(Boolean).join('\n')],
      english ? null : [t('tip'), data.tip]
    ].filter((field) => field?.[1]);
  }

  // The word: its meaning goes on the card, the rest on the AI page.
  function explain(from) {
    const asked = open;
    askPage(asked, {
      label: t('aiExplain'), about: asked.word, sentence: asked.line.text, from,
      work: async () => {
        const data = await send({ type: 'card', word: asked.word, sentence: asked.line.text });
        asked.data = data;
        if (open === asked) renderMeaning();
        return explained(data);
      }
    });
  }

  // Any stretch of the line, explained by the learner's AI.
  function explainText(text, sentence, from) {
    askPage(open, { label: t('explainAi'), about: text, sentence, from, work: () => send({ type: 'explain', text, sentence }) });
  }

  // What the card of a saved word should hold, from what is on screen.
  function cardFor() {
    const { data, dict, id } = open;
    if (data) return data;
    const meaning = state.prefs.help === 'en' ? '' : quickArabic(id);
    const first = dict?.entries[0];
    const found = {
      meaning, definition: dict?.easy || first?.senses[0]?.definition || '', ipa: dict?.ipa || '',
      example: first?.senses.find((x) => x.example)?.example || '', synonyms: first?.senses[0]?.synonyms.join(', ') || ''
    };
    const filled = Object.fromEntries(Object.entries(found).filter(([, value]) => value));
    return Object.keys(filled).length ? filled : null;
  }

  function grammar(from) {
    const { text } = open.line;
    askPage(open, { label: t('grammar'), about: text, sentence: text, from, work: () => send({ type: 'grammar', sentence: text }) });
  }

  function renderActions() {
    const { id, line } = open;
    const isSaved = state.saved.has(id);
    const isKnown = state.marks[id] === 'known';
    const save = button(isSaved ? t('saved') : t('saveTheWord'), async () => {
      save.disabled = true;
      const url = app.link(line.start);
      const from = card.querySelector('header strong').getBoundingClientRect();
      try {
        await app.change({ type: 'saveWord', word: id, sentence: line.text, translation: line.translation, card: open ? cardFor() : null, url, time: Math.floor(line.start) });
        session.push({ id, start: line.start });
        fly(id, from);
        const index = line.text.split(' ').findIndex((token) => subs.wordsIn(token).includes(id));
        keepSound(id, { a: line.start, b: line.end }, index >= 0 && line.times ? subs.span(line, index) : null);
        if (open?.id === id) noteInCard(id);
      } catch (e) {
        extraBox.textContent = e.message;
      }
    }, 'primary');
    save.disabled = isSaved;
    const know = button(isKnown ? t('unknow') : t('know'), () => app.change({ type: 'mark', words: [id], status: isKnown ? 'learning' : 'known' })
      .then(closeCard, (e) => { extraBox.textContent = e.message; }));
    const kept = state.saved.has(line.text.toLowerCase());
    // What to decide about the word comes first; the rest works on its sentence and stays quiet.
    const tool = (name, label, onclick) => el('button', { type: 'button', className: 'tool', onclick }, icon(name), el('span', { textContent: label }));
    const sentence = tool('bookmark', kept ? t('saved') : t('saveSentence'), () => saveChunk(line.text, line, card.querySelector('.sentence')));
    sentence.disabled = kept;
    const { word } = open;
    const ask = WT.ask.button(() => ({ kind: 'word', word, ...WT.ask.around(line) }), { label: true, className: 'tool', before: hold });
    actions.replaceChildren(el('div', { className: 'decide' }, save, know));
    sentenceTools.replaceChildren(...[sentence, state.ai ? tool('grammar', t('grammar'), (e) => grammar(e.currentTarget)) : null, ask].filter(Boolean));
    renderNote();
  }

  // ---- a note of one's own, offered the moment something is saved ----

  // Saved as it is typed (and on leaving the box), so closing whatever holds it loses nothing.
  function noteField(name, title) {
    let written = state.memos[name.toLowerCase()] || '';
    let timer = 0;
    const said = el('small', { role: 'status' });
    const input = el('textarea', { rows: 2, maxLength: 500, dir: 'auto', placeholder: t('noteHint'), value: written, 'aria-label': title });
    const keep = async () => {
      clearTimeout(timer);
      const memo = input.value;
      if (memo === written) return;
      const before = written;
      written = memo;
      try {
        await app.change({ type: 'editWord', word: name, memo });
        said.textContent = t('noteSaved');
      } catch (e) {
        written = before;
        said.textContent = e.message;
      }
    };
    input.addEventListener('input', () => { said.textContent = ''; clearTimeout(timer); timer = setTimeout(keep, 800); });
    input.addEventListener('blur', keep);
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      keep();
      input.blur();
    });
    return { node: el('label', { className: 'jotting' }, el('span', { textContent: title, dir: 'auto' }), input, said), input, keep };
  }

  const noteTitle = (name) => t('noteOn', { w: shorten(name) });

  // The card's note is on the last thing saved from it, or else on whatever of it is already kept.
  function renderNote() {
    const { id, line } = open;
    const name = open.noting || (state.saved.has(id) ? id : state.saved.has(line.text.toLowerCase()) ? line.text : '');
    noteBox.hidden = !name;
    if (noteBox.dataset.for === name.toLowerCase()) return; // what is being typed stays
    noteBox.dataset.for = name.toLowerCase();
    noteBox.replaceChildren(...(name ? [noteField(name, noteTitle(name)).node] : []));
  }

  function noteInCard(name) {
    if (!open) return;
    open.noting = name;
    renderNote();
    fit();
    noteBox.scrollIntoView({ block: 'nearest' });
  }

  // Saved from the subtitles, the loop bar or the transcript: a small box that leaves by itself if ignored.
  // Writing in it holds the video.
  let jotting = null; // { timer, held, keep }
  function offerNote(name) {
    closeJot();
    const field = noteField(name, `${t('saved')} ✓ ${shorten(name)}`);
    const mine = jotting = { timer: 0, held: false, keep: field.keep };
    const wait = () => {
      clearTimeout(mine.timer);
      mine.timer = setTimeout(() => (jot.matches(':hover, :focus-within') ? wait() : closeJot()), 8000);
    };
    field.input.addEventListener('focus', () => {
      clearTimeout(mine.timer);
      const video = app.video();
      if (video && !video.paused) { video.pause(); mine.held = true; }
    });
    field.input.addEventListener('blur', () => setTimeout(() => { if (jotting === mine && !jot.matches(':focus-within')) closeJot(); }, 150));
    jot.dir = WT.dir();
    jot.replaceChildren(field.node, iconButton('close', t('close'), closeJot));
    jot.hidden = false;
    move(jot, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }]);
    wait();
  }

  function closeJot() {
    if (!jotting) return;
    const { timer, held, keep } = jotting;
    jotting = null;
    clearTimeout(timer);
    keep();
    jot.hidden = true;
    jot.replaceChildren();
    if (held) app.video()?.play()?.catch(() => {});
  }

  // A saved word flies into the WordTrail button.
  function fly(word, from) {
    count.textContent = session.length;
    count.hidden = false;
    const box = stage.getBoundingClientRect();
    const to = toggle.getBoundingClientRect();
    const ghost = el('span', { className: 'ghost', textContent: word, dir: 'ltr' });
    ghost.style.left = `${from.left - box.left}px`;
    ghost.style.top = `${from.top - box.top}px`;
    stage.append(ghost);
    const flight = move(ghost, [
      { transform: 'none', opacity: 1 },
      { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(.35)`, opacity: 0.3 }
    ], 620);
    const land = () => { ghost.remove(); move(toggle, [{ transform: 'scale(1.35)' }, { transform: 'none' }]); };
    if (flight) flight.onfinish = land;
    else land();
  }

  // ---- the AI page ----
  // An answer never grows inside what it was asked from: the card steps aside and the answer gets a page of its
  // own beside it, grown out of the button that was pressed.
  let chat = null; // what the page is showing: { holder, about, sentence, log: [{ q, about, answer, error }] }
  let leaving = null; // the page on its way out

  const textOf = (answer) => (Array.isArray(answer) ? answer.map((field) => field[1]).join('\n') : String(answer || ''));
  const paragraphs = (text) => String(text).split('\n').filter((line) => line.trim()).map((line) => el('p', { dir: 'auto', textContent: line }));

  // `holder` is whatever was asked from (a word's card, the repeated part): it keeps its own conversation.
  async function askPage(holder, { label, about, sentence, from, work }) {
    if (!holder) return;
    const mine = (holder.chat ||= { holder, log: [] });
    Object.assign(mine, { about, sentence });
    const done = mine.log.find((turn) => turn.q === label && turn.about === about && !turn.error);
    showAi(mine, from);
    if (done || mine.busy) return;
    const turn = { q: label, about, busy: true };
    mine.log = mine.log.filter((x) => !x.error);
    mine.log.push(turn);
    mine.busy = true;
    renderAi();
    try { turn.answer = await work(mine); }
    catch (e) {
      turn.error = e.message;
      turn.setup = e.code === 'setup';
      turn.again = () => askPage(holder, { label, about, sentence, work });
    }
    turn.busy = mine.busy = false;
    if (chat === mine) renderAi();
  }

  function renderAi() {
    if (aiPage.hidden || !chat) return;
    aiPage.dir = WT.dir();
    aiTitle.textContent = t('aiTitle');
    aiClose.title = t('close');
    aiClose.setAttribute('aria-label', t('close'));
    aiAbout.textContent = chat.about;
    aiInput.placeholder = t('aiAskHint');
    aiInput.setAttribute('aria-label', t('aiAskHint'));
    aiSend.textContent = t('aiSend');
    aiSend.disabled = Boolean(chat.busy);
    aiLog.replaceChildren(...chat.log.map((turn) => el('div', { className: 'ai-turn' },
      el('p', { className: 'ai-q', dir: 'auto', textContent: turn.q }),
      turn.busy ? el('p', { className: 'muted', textContent: t('thinking') })
        : turn.error ? [el('p', { className: 'error', dir: 'auto', textContent: turn.setup ? t('needKey') : turn.error }),
          turn.setup ? button(t('addKey'), openSettings, 'primary') : button(t('again'), turn.again, 'primary')]
          : el('div', { className: 'ai-text' }, Array.isArray(turn.answer)
            ? turn.answer.map(([label, text]) => el('div', { className: 'field' }, el('small', { textContent: label }), paragraphs(text)))
            : paragraphs(turn.answer)))));
    layoutAi();
    const last = aiLog.lastElementChild;
    if (last) aiLog.scrollTop = last.offsetTop;
  }

  aiForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const question = aiInput.value.trim();
    if (!question || !chat || chat.busy) return;
    aiInput.value = '';
    const earlier = chat.log.filter((turn) => turn.answer).slice(-2).map((turn) => ({ q: turn.q, text: textOf(turn.answer) }));
    askPage(chat.holder, { label: question, about: chat.about, sentence: chat.sentence, work: (c) => send({ type: 'coach', kind: 'ask', question, earlier, word: c.about, sentence: c.sentence }) });
  });

  // Beside the card, level with it. With no card (the repeated part) it stands at the side of the picture.
  function layoutAi() {
    if (aiPage.hidden) return;
    const box = stage.getBoundingClientRect();
    const gap = 10;
    const put = (style) => Object.assign(aiPage.style, style);
    if (card.hidden) {
      const bottom = Math.max(12, Math.min(box.bottom - dock.getBoundingClientRect().top + 8, box.height - 240));
      const width = Math.min(380, box.width - 24);
      return put({ left: `${box.width - width - 12}px`, width: `${width}px`, top: 'auto', bottom: `${bottom}px`, maxHeight: `${box.height - bottom - 12}px`, minHeight: `${Math.min(220, box.height - bottom - 12)}px` });
    }
    let width = Math.min(home.width, (box.width - 24 - gap) / 2);
    const stacked = width < 250; // no room for two: the page lies over the card
    if (stacked) width = home.width;
    const left = stacked ? home.left : Math.max(12, Math.min(home.left, (box.width - width * 2 - gap) / 2));
    card.style.width = `${width}px`;
    card.style.left = `${left}px`;
    fitCard();
    const edge = below ? card.offsetTop : box.height - card.offsetTop - card.offsetHeight;
    const room = box.height - edge - 12;
    put({ left: `${stacked ? left : left + width + gap}px`, width: `${width}px`, top: below ? `${edge}px` : 'auto', bottom: below ? 'auto' : `${edge}px`, maxHeight: `${room}px`, minHeight: `${Math.min(room, Math.max(card.offsetHeight, 300))}px` });
  }

  // The card slides from where it was to where it is now.
  function slide(was) {
    const dx = was.left - card.getBoundingClientRect().left;
    if (Math.abs(dx) > 1) move(card, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], 460);
  }

  function showAi(mine, from) {
    chat = mine;
    WT.found('ai');
    leaving?.cancel();
    leaving = null;
    if (!aiPage.hidden) return renderAi();
    const at = from?.isConnected ? from.getBoundingClientRect() : null;
    const was = card.hidden ? null : card.getBoundingClientRect();
    aiPage.hidden = false;
    renderAi();
    if (was) slide(was);
    if (!at) return;
    const r = aiPage.getBoundingClientRect();
    const dot = `translate(${at.left + at.width / 2 - r.left - r.width / 2}px, ${at.top + at.height / 2 - r.top - r.height / 2}px) scale(.08)`;
    move(aiPage, [{ transform: dot, opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }], 520);
  }

  // `now` skips the way out: what it belongs to is going too.
  function closeAi(now) {
    if (aiPage.hidden) return;
    const finish = () => {
      leaving?.cancel();
      leaving = null;
      aiPage.hidden = true;
      chat = null;
      if (card.hidden) return;
      const was = card.getBoundingClientRect();
      card.style.width = `${home.width}px`;
      card.style.left = `${home.left}px`;
      fit();
      slide(was);
    };
    if (now || reduced() || !aiPage.animate) return finish();
    if (leaving) return;
    leaving = aiPage.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(-48px) scale(.9)', opacity: 0 }], { duration: 180, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
    leaving.onfinish = finish;
  }

  // ---- menu in the control bar ----

  function setMenu(show) {
    menu.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    if (!show) return;
    closeCard();
    closeAi(true);
    renderMenu();
    move(menu, [{ opacity: 0, transform: 'translateY(10px) scale(.96)' }, { opacity: 1, transform: 'none' }], 220);
  }

  let tensesOpen = false;
  function tenseGroup() {
    const group = el('details', { className: 'fold', open: tensesOpen },
      el('summary', {}, el('span', { textContent: t('focusTitle') }),
        el('small', { dir: 'ltr', textContent: WT.focus.chosen().map((name) => t(name)).join(' + ') })),
      WT.focus.picker());
    group.addEventListener('toggle', () => { tensesOpen = group.open; });
    return group;
  }

  function renderMenu() {
    const p = state.prefs;
    if (!p || menu.hidden) return;
    menu.dir = WT.dir();
    const choice = (label, name, options) => el('div', { className: 'group' },
      el('span', { textContent: label }),
      el('div', { className: 'seg' }, options.map(([value, text]) => el('button', {
        type: 'button', textContent: text, 'aria-pressed': String(p[name] === value),
        onclick: () => app.setPref(name, value)
      }))));
    const row = (text, onclick, key = '') => el('button', { type: 'button', className: 'row', onclick }, el('span', { textContent: text }), key ? el('kbd', { textContent: key }) : '');
    const flip = (text, name) => el('button', { type: 'button', className: 'row flip', role: 'switch', 'aria-checked': String(Boolean(p[name])), onclick: () => app.setPref(name, !p[name]) }, el('span', { textContent: text }), el('i'));
    if (!p.enabled) return menu.replaceChildren(row(t('turnOn'), () => app.setPref('enabled', true)));
    menu.replaceChildren(
      choice(t('modeLabel'), 'mode', [['watch', t('modeWatch')], ['study', t('modeStudy')], ['play', t('modePlay')]]),
      choice(t('helpLabel'), 'help', [['ar', 'عربي'], ['en', 'English']]),
      WT.focus ? tenseGroup() : '',
      p.help === 'en' ? '' : choice(t('trMode'), 'translation', ['off', 'hover', 'always'].map((v) => [v, t(`tr_${v}`)])),
      flip(t('listenFirst'), 'listenFirst'),
      flip(t('chunkMarks'), 'chunks'),
      p.mode === 'play' && WT.game ? row(t('gameSetup'), () => { setMenu(false); WT.game.setup(); }) : '',
      el('div', { className: 'group' }, el('span', { textContent: t('theme') }), WT.swatches(p.theme, (name) => app.setPref('theme', name))),
      row(t('repeatPart'), () => { setMenu(false); if (!state.range) app.repeatLine(); }, 'R'),
      row(t('openSheet'), () => { setMenu(false); WT.sheet.open(); }, 'E'),
      dictionary === 'downloadable' && p.help !== 'en' ? row(t('getDictionary'), (e) => { e.currentTarget.disabled = true; prepareDictionary(true); }) : '',
      !state.ai && p.help === 'en' ? el('p', { className: 'note', textContent: t('englishNeedsKey') }) : '',
      hintError ? el('p', { className: 'note', dir: 'auto', textContent: hintError }) : '',
      WT.css || WT.site ? '' : row(t('tourRow'), () => { setMenu(false); videoTour(); }),
      row(t('settings'), () => { setMenu(false); openSettings(); }),
      row(t('turnOff'), () => app.setPref('enabled', false)));
  }

  document.addEventListener('pointerdown', (event) => {
    const path = event.composedPath();
    if (!path.includes(host) && !path.includes(control.host)) setMenu(false);
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape') return;
    // The note box goes with any Escape, and takes the press for itself only while it is being written in.
    if (!jot.hidden) {
      const writing = jot.matches(':focus-within');
      closeJot();
      if (writing) return void event.stopImmediatePropagation();
    }
    if (!aiPage.hidden) closeAi();
    else if (!card.hidden) closeCard();
    else if (!menu.hidden) setMenu(false);
    else if (!finale.hidden) finale.hidden = true;
    else if (state.range && !state.sheet) app.stopLoop();
    else return;
    event.stopImmediatePropagation(); // one layer at a time
  }, true);
  // Pressing play yourself closes whatever is in the way.
  document.addEventListener('play', () => {
    if (app.clipping()) return; // the card is playing its own word
    finale.hidden = true;
    if (!after.classList.contains('game')) after.querySelector('.strong') && after.replaceChildren(); // the study bar, not the game's choices
    studyShown = -1;
    if (!card.hidden) { resumeAfterCard = false; closeCard(); }
  }, true);

  // ---- end of video ----

  document.addEventListener('ended', (event) => {
    if (!session.length || state.range || event.target !== app.video()) return;
    finale.dir = WT.dir();
    finale.replaceChildren(
      el('h2', { textContent: t('savedHere', { n: session.length }) }),
      el('p', { textContent: t('replayMoments') }),
      el('div', { className: 'moments' }, session.map(({ id, start }) => el('button', {
        type: 'button', dir: 'ltr', textContent: shorten(id), title: id,
        onclick: () => { finale.hidden = true; app.playLine(subs.lineAt(state.lines, start), { stop: true }); }
      }))),
      button(t('startReview'), () => send({ type: 'openApp', page: 'review' }).catch(() => {}), 'primary'),
      button(t('close'), () => { finale.hidden = true; }, 'quiet'));
    finale.hidden = false;
    move(finale, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], 420);
  }, true);

  // ---- the new words on the progress bar ----

  function dots(player) {
    const bar = player.querySelector('.ytp-progress-bar');
    const length = app.video()?.duration;
    let layer = player.querySelector('.wt-dots');
    if (!bar || !state.prefs.enabled || !Number.isFinite(length) || !state.lines.length) { layer?.remove(); dotsKey = ''; return; }
    const key = `${state.videoId}|${state.lines.length}|${Object.keys(glosses).length}|${Object.keys(state.marks).length}|${state.prefs.level}`;
    if (key === dotsKey && layer?.parentNode === bar) return;
    dotsKey = key;
    layer?.remove();
    const marked = state.lines.filter((line) => subs.wordsIn(line.text).some((w) => state.marks[w] === 'learning')); // only your own words
    layer = el('div', { className: 'wt-dots', 'aria-hidden': 'true' }, marked.slice(0, 60).map((line) => {
      const dot = el('i');
      dot.style.left = `${(100 * line.start) / length}%`;
      return dot;
    }));
    bar.append(layer);
  }

  // ---- keeping up ----

  let scale = '';
  function follow() {
    const player = app.player();
    if (!player || !state.videoId) { host.remove(); control.host.remove(); return; }
    if (host.parentNode !== player) player.append(host);
    const controls = player.querySelector('.ytp-right-controls');
    const home = controls || stage;
    if (control.host.parentNode !== home) home.prepend(control.host);
    control.host.classList.toggle('floating', !controls);
    control.host.style.display = !controls && state.sheet ? 'none' : ''; // the sheet's own corner is there
    const ad = player.classList.contains('ad-showing');
    host.hidden = ad;
    // It needs the sentences before they are said, so not where they are only read off the screen.
    ear.hidden = !state.prefs.enabled || state.prefs.mode === 'play' || !state.lines.length || state.source === 'screen';
    earLabel.textContent = t('gameName');
    ear.dir = WT.dir();
    const idle = player.classList.contains('ytp-autohide');
    if (idle !== stage.classList.contains('idle')) subtitles.classList.remove('aimed'); // the line is about to move
    stage.classList.toggle('idle', idle);
    stage.classList.toggle('shorts', location.pathname.startsWith('/shorts/'));
    const size = { s: 0.85, m: 1, l: 1.25 }[state.prefs.size] || 1;
    // By the picture, not the player: in theater mode the player is far wider than what is shown.
    const picture = Math.min(player.clientWidth, (player.clientHeight * 16) / 9);
    const next = (Math.min(1.7, Math.max(0.7, picture / 900)) * size).toFixed(2);
    if (next !== scale) { scale = next; stage.style.setProperty('--s', next); }
    renderStatus();
    if (ad || !state.prefs.enabled) return;
    seat();
    if (state.ai && state.prefs.autoHints && state.source === 'track' && glossFor !== state.videoId && app.playing()) loadGlosses();
    light();
    glide();
    studyBar();
    dots(player);
  }

  app.on((what) => {
    if (what === 'tick') return follow();
    if (what === 'clip') {
      taping.hidden = !app.capturing();
      taping.lastElementChild.textContent = t('taping');
      return void card.classList.toggle('hearing', app.clipping());
    }
    if (what === 'lap') return;
    if (!state.prefs) return;
    if (what === 'video') {
      closeJot();
      touring?.end(false);
      offer.hidden = true;
      card.hidden = menu.hidden = finale.hidden = count.hidden = true;
      open = null;
      resumeAfterCard = hoverPaused = false;
      glosses = {};
      glossFor = hintError = dotsKey = '';
      session = [];
      statusSince = performance.now();
    }
    if (what === 'lines') statusSince ||= performance.now();
    if (what === 'status') statusSince = performance.now();
    if (what === 'prefs') {
      // A new level or language asks for new hints.
      const wanted = `${state.prefs.native}|${state.prefs.level}`;
      if (dictionaryFor !== wanted) {
        if (dictionaryFor) { glosses = {}; glossFor = ''; translator = null; local.clear(); }
        dictionaryFor = wanted;
        prepareDictionary().then(renderLine);
      }
      toggle.classList.toggle('off', !state.prefs.enabled);
      if (!state.prefs.enabled) { closeCard(); finale.hidden = true; }
      renderMenu();
      if (open) renderActions();
    }
    renderLine();
    renderStatus();
  });

  // ---- the tour: what can be done on a video, each thing lit where it is ----

  let touring = null;
  let offered = false;
  function maybeOffer() {
    // Once, on YouTube, when there is a sentence to show it on.
    if (offered || WT.css || WT.site || !state.found || state.found.tourVideo || state.prefs.mode === 'play' || WT.cardOpen()) return;
    offered = true;
    const answer = () => { offer.hidden = true; state.found.tourVideo = true; WT.found('tourVideo'); };
    offer.dir = WT.dir();
    offer.replaceChildren(
      el('p', { textContent: t('tourOffer') }),
      el('div', { className: 'offer-acts' },
        button(t('tourNo'), answer, 'quiet'),
        button(t('tourShow'), () => { answer(); videoTour(); }, 'primary')));
    offer.hidden = false;
    move(offer, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }]);
    const leave = () => { if (offer.matches(':hover, :focus-within')) setTimeout(leave, 5000); else offer.hidden = true; };
    setTimeout(leave, 20000); // ignored: it goes, and asks again another day
  }

  function videoTour() {
    offer.hidden = true;
    state.found.tourVideo = true;
    WT.found('tourVideo');
    WT.shadowing?.close();
    const video = app.video();
    const going = WT.stage.clear() || Boolean(video && !video.paused);
    app.stopLoop();
    video?.pause();
    // Between two sentences there is nothing to point at: go back to the start of the last one.
    if (video && !lineAt() && state.lines.length) video.currentTime = [...state.lines].reverse().find((l) => l.start <= video.currentTime)?.start ?? state.lines[0].start;
    stage.classList.add('touring');
    setTimeout(() => {
      const seen = (node) => Boolean(node?.isConnected && node.getBoundingClientRect().width > 4);
      const script = () => document.querySelector('#wordtrail-panel');
      const steps = [
        { target: () => english, title: t('tvWords'), text: t('tvWordsText') },
        { target: () => tools, title: t('tvTools'), text: t('tvToolsText') },
        { target: () => ear, title: t('gameName'), text: t('tvEarText') },
        { target: () => toggle, title: t('tvMenu'), text: t('tvMenuText') },
        { target: script, side: true, title: t('tvScript'), text: t('tvScriptText') },
        { title: t('tvKeys'), text: t('tvKeysText') }
      ].filter((step) => !step.target || seen(step.target()));
      const dark = host.classList.contains('dark');
      touring = WT.tour(steps, { dark, onEnd: () => {
        touring = null;
        stage.classList.remove('touring');
        if (going) app.video()?.play()?.catch(() => {});
      } });
    }, 250);
  }

  WT.videoTour = videoTour;
  WT.openCard = openCard;
  WT.saveChunk = saveChunk;
  WT.saveLine = saveLine;
  WT.offerNote = offerNote;
  // A question of the tense focus sits under the word card and the menu.
  WT.stage = { dock, after, move, saveChunk, reduced, clear: () => {
    const going = hoverPaused || resumeAfterCard;
    hoverPaused = resumeAfterCard = false; // or the video plays on as soon as the subtitles leave the pointer
    closeCard(); closeAi(true); closeJot(); setMenu(false);
    return going;
  }, shade: (on) => stage.classList.toggle('shadowing', on), askPage, closeAi: (holder) => { if (chat?.holder === holder) closeAi(true); }, add: (node) => stage.insertBefore(node, card), busy: () => !card.hidden || !aiPage.hidden || !menu.hidden || !finale.hidden || Boolean(WT.shadowing?.isOpen()), redraw: () => renderLine() };
})();
