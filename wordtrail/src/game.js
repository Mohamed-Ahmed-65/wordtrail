// EarCatch: the challenge mode. The choices come up, the line is said, the video waits for your ear;
// the right word drops into its gap, the Arabic comes up under it, and the video goes on.
(() => {
  const WT = globalThis.WT;
  const { el, icon, iconButton, send, app, subs, t } = WT;
  const { state } = app;
  const { after, move, reduced, redraw } = WT.stage;

  const LEVELS = { easy: 2, normal: 3, hard: 4, write: 0 };
  const POINTS = [100, 50, 20];
  const LEAD = 1600; // time to read the choices before the line is said
  const NEXT = 2800; // time to read the Arabic before going on
  // Words that sound the same cannot be told apart by ear.
  const SAME = 'their there theyre|to too two|your youre|its its|hear here|by buy bye|for four|know no|new knew|one won|right write|see sea|son sun|week weak|hour our|whole hole|would wood|weather whether|which witch|meet meat|read red|than then|of off'
    .split('|').map((group) => new Set(group.split(' ')));
  const PARTICLES = ['up', 'out', 'off', 'on', 'in', 'to', 'for', 'at', 'with', 'of', 'over', 'away', 'back', 'down', 'into', 'through', 'after', 'forward', 'around', 'along'];

  const fresh = () => ({ score: 0, streak: 0, best: 0, asked: 0, first: 0, missed: new Map() });
  let run = fresh();
  const done = new Set(); // lines already played through
  let reached = -1; // the furthest line asked since the last step back
  let q = null; // the question on screen
  let line = null;
  let english = null;
  let translated = null;
  let timer = 0; // the lead before a line, or the wait before going on
  let wasPlaying = false; // before the setup opened
  let pool = null; // level-list words by length, for choices that sound alike
  let wasDeaf = false; // what the score bar last said

  const level = () => (Object.hasOwn(LEVELS, state.prefs?.gameLevel) ? state.prefs.gameLevel : 'normal');
  const playing = () => state.prefs?.mode === 'play' && state.prefs.enabled && Boolean(state.videoId);
  // The game needs each sentence before it is said, which words read off the screen cannot give.
  const deaf = () => !state.lines.length || state.source === 'screen';
  const stopClock = () => { clearTimeout(timer); timer = 0; };
  const play = () => app.video()?.play()?.catch(() => {});

  // ---- the panels: the score, the setup and the summary ----

  const hud = el('div', { className: 'hud', role: 'status' });
  const setupBox = el('div', { className: 'game-panel', role: 'dialog' });
  const summaryBox = el('div', { className: 'game-panel', role: 'dialog' });
  hud.hidden = setupBox.hidden = summaryBox.hidden = true;
  for (const node of [hud, setupBox, summaryBox]) WT.stage.add(node);

  function renderHud() {
    hud.hidden = !playing() || !setupBox.hidden || !summaryBox.hidden;
    if (hud.hidden) return;
    wasDeaf = deaf();
    hud.dir = WT.dir();
    hud.replaceChildren(
      el('strong', { textContent: t('gameName') }),
      wasDeaf ? el('small', { textContent: t('gameNoCaptions') }) : '',
      el('span', { className: 'hud-score', title: t('gameScore') }, el('b', { textContent: run.score, dir: 'ltr' })),
      el('span', { className: `hud-streak${run.streak > 1 ? ' hot' : ''}`, title: t('gameStreak') }, icon('flame'), el('b', { textContent: run.streak })),
      iconButton('gear', t('gameSetup'), setup),
      iconButton('close', t('gameEnd'), summary));
  }

  function choice(label, name, options) {
    return el('div', { className: 'group' }, el('span', { textContent: label }),
      el('div', { className: 'seg', role: 'group', 'aria-label': label }, options.map(([value, text]) => el('button', {
        type: 'button', textContent: text, 'aria-pressed': String(state.prefs[name] === value),
        onclick: async () => { state.prefs[name] = value; renderSetup(); await app.setPref(name, value); }
      }))));
  }

  let optionsOpen = false;
  function renderSetup() {
    setupBox.dir = WT.dir();
    const options = el('details', { className: 'game-options', open: optionsOpen },
      el('summary', { textContent: t('gameOptions') }),
      choice(t('gameBefore'), 'gameBefore', [['none', t('gb_none')], ['short', t('gb_short')], ['wait', t('gb_wait')]]),
      choice(t('gameAfter'), 'gameNext', [['auto', t('ga_auto')], ['wait', t('ga_wait')]]),
      choice(t('gameSounds'), 'gameSound', [[true, t('on')], [false, t('off')]]),
      el('p', { className: 'muted small', textContent: t('gameKeys') }));
    options.addEventListener('toggle', () => { optionsOpen = options.open; });
    setupBox.replaceChildren(
      el('header', {}, el('h2', { textContent: t('gameName') }), iconButton('close', t('close'), () => closeSetup(false))),
      el('p', { className: 'muted', textContent: t('gameHow') }),
      el('div', { className: 'game-levels', role: 'radiogroup', 'aria-label': t('gameLevel') }, Object.keys(LEVELS).map((name) => el('button', {
        type: 'button', role: 'radio', 'aria-checked': String(level() === name),
        onclick: async () => { state.prefs.gameLevel = name; renderSetup(); await app.setPref('gameLevel', name); }
      }, el('b', { textContent: t(`gl_${name}`) }), el('span', { textContent: t(`gl_${name}_help`) })))),
      el('p', { className: 'game-about', textContent: t(`gl_${level()}_more`) }),
      el('button', { type: 'button', className: 'btn primary game-start', textContent: t('gameStart'), onclick: () => closeSetup(true) }),
      options);
  }

  function setup() {
    if (!playing()) return;
    stopClock();
    if (app.clipping()) app.stopClip();
    wasPlaying = app.playing() || wasPlaying;
    app.video()?.pause();
    summaryBox.hidden = true;
    setupBox.hidden = false;
    renderSetup();
    renderHud();
    move(setupBox, [{ opacity: 0, transform: 'translate(-50%, -46%) scale(.96)' }, { opacity: 1, transform: 'translate(-50%, -50%)' }], 320);
  }

  function closeSetup(start) {
    setupBox.hidden = true;
    q = null;
    redraw();
    renderHud();
    // From the beginning of the sentence on screen, so that none of it is missed.
    const current = state.lines[state.index];
    if (start && current && !done.has(state.index)) app.video().currentTime = current.start;
    if (start || wasPlaying) play();
    wasPlaying = false;
  }

  function summary() {
    stopClock();
    if (app.clipping()) app.stopClip();
    app.video()?.pause();
    setupBox.hidden = true;
    const missed = [...run.missed.values()];
    const save = async (item, button) => {
      button.disabled = true;
      try {
        await app.change({ type: 'saveWord', word: item.id, sentence: item.line.text, translation: item.line.translation, url: app.link(item.line.start), time: Math.floor(item.line.start) });
        button.textContent = t('saved');
      } catch (e) {
        button.disabled = false;
        console.warn('WordTrail', e);
      }
    };
    const rows = missed.map((item) => {
      const button = el('button', { type: 'button', className: 'btn small', textContent: state.saved.has(item.id) ? t('saved') : t('save'), disabled: state.saved.has(item.id), onclick: () => save(item, button) });
      return el('li', {}, el('b', { dir: 'ltr', textContent: item.id }),
        iconButton('replay', t('play'), () => app.playLine(state.lines.indexOf(item.line), { stop: true })), button);
    });
    const figure = (value, label) => el('div', {}, el('b', { textContent: value, dir: 'ltr' }), el('span', { textContent: label }));
    summaryBox.dir = WT.dir();
    summaryBox.replaceChildren(
      el('header', {}, el('h2', { textContent: t('gameOver') }), iconButton('close', t('close'), () => leave())),
      el('div', { className: 'game-figures' }, figure(run.score, t('gameScore')), figure(run.asked ? `${Math.round((100 * run.first) / run.asked)}%` : '—', t('gameFirstTry')), figure(run.best, t('gameBest'))),
      missed.length ? el('h3', { textContent: t('gameMissed') }) : el('p', { className: 'muted', textContent: run.asked ? t('gameClean') : t('gameNone') }),
      missed.length ? el('ul', { className: 'game-missed' }, rows) : '',
      el('div', { className: 'decide' },
        el('button', { type: 'button', className: 'btn primary', textContent: t('gameAgain'), onclick: () => { run = fresh(); done.clear(); reached = -1; setup(); } }),
        el('button', { type: 'button', className: 'btn', textContent: t('gameLeave'), onclick: () => leave() })));
    summaryBox.hidden = false;
    renderHud();
    move(summaryBox, [{ opacity: 0, transform: 'translate(-50%, -44%)' }, { opacity: 1, transform: 'translate(-50%, -50%)' }], 360);
  }

  function leave() {
    summaryBox.hidden = setupBox.hidden = true;
    app.setPref('mode', 'watch');
  }

  // ---- which word to take away ----

  const soundKey = (word) => word.replace(/'/g, '').replace(/ph/g, 'f').replace(/p/g, 'b').replace(/v/g, 'f').replace(/c|q|ck/g, 'k').replace(/(.)\1/g, '$1').replace(/[aeiouy]+/g, 'a');
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  const alike = (a, b) => a === b || SAME.some((group) => group.has(a.replace(/'/g, '')) && group.has(b.replace(/'/g, '')));

  // Other words that could be mistaken for this one: close in sound, in length and in level.
  function decoys(id, count) {
    if (!pool) {
      pool = new Map();
      (WT.LEVEL_DATA?.lists || []).forEach((words, i) => words.split(' ').forEach((w) => {
        if (w.length < 3 || w.includes("'")) return;
        (pool.get(w.length) || pool.set(w.length, []).get(w.length)).push({ w, level: i + 1, key: soundKey(w) });
      }));
    }
    const key = soundKey(id);
    const own = subs.levelOf(id) || 3;
    const said = new Set(subs.wordsIn(line.text));
    const ranked = [];
    const sizes = [...pool.keys()].sort((a, b) => Math.abs(a - id.length) - Math.abs(b - id.length));
    for (const size of sizes) {
      if (Math.abs(size - id.length) > 2 && ranked.length >= count) break;
      for (const other of pool.get(size)) {
        if (alike(id, other.w) || said.has(other.w) || other.w.startsWith(id) || id.startsWith(other.w)) continue;
        const score = distance(key, other.key) + 0.4 * Math.abs(size - id.length) + 0.35 * Math.abs(other.level - own)
          - (other.w.slice(-2) === id.slice(-2) ? 0.8 : 0) - (other.w[0] === id[0] ? 0.6 : 0);
        ranked.push([score, other.w]);
      }
    }
    ranked.sort((a, b) => a[0] - b[0]);
    const close = ranked.slice(0, count * 3).map((r) => r[1]);
    return close.sort(() => Math.random() - 0.5).slice(0, count);
  }

  // Words that only hold a sentence together: never the one taken away.
  const GLUE = new Set(('the and for are was were but not you your she her his its our they them their this that these those with from into onto out off ' +
    'all any can will would could should has have had how what when who why where which then than also just very here there some').split(' '));

  // The gap of a sentence: a word you saved, one just above your level, or the small word of a phrase.
  // A line with only easy words still gets one: the question is whether your ear caught it.
  function target(hard) {
    const tokens = line.text.split(' ');
    if (level() === 'hard' && state.prefs.chunks) {
      for (const { from, to, chunk } of WT.chunks.find(tokens)) {
        for (let i = to; i > from; i--) {
          const id = subs.wordsIn(tokens[i])[0];
          if (PARTICLES.includes(id)) return { token: i, id, chunk };
        }
      }
    }
    let best = null;
    let easy = null;
    tokens.forEach((token, i) => {
      for (const word of token.match(new RegExp(subs.WORD, 'gu')) || []) {
        const id = subs.normalize(word);
        const name = i > 0 && /^\p{Lu}/u.test(word) && !/[.!?]$/.test(tokens[i - 1]);
        if (name || id.length < 3 || id.includes("'")) continue;
        const own = subs.levelOf(id);
        const weight = (state.marks[id] === 'learning' ? 1000 : 0) + (hard.has(id) ? 500 : 0) + (own >= 2 ? 100 - own * 5 : own ? 0 : 20) + Math.min(9, id.length);
        if (weight >= 20 && (!best || weight > best.weight)) best = { token: i, id, weight };
        if (!GLUE.has(id) && (!easy || weight > easy.weight)) easy = { token: i, id, weight };
      }
    });
    return best || easy;
  }

  function question(index, hard) {
    const found = target(hard);
    if (!found) return null;
    const count = LEVELS[level()];
    const others = !count ? [] : found.chunk
      ? PARTICLES.filter((p) => p !== found.id && !subs.wordsIn(line.text).includes(p)).sort(() => Math.random() - 0.5).slice(0, count - 1)
      : decoys(found.id, count - 1);
    if (count && others.length < count - 1) return null;
    return {
      ...found, index, text: line.text, level: level(), options: count ? [found.id, ...others].sort(() => Math.random() - 0.5) : [],
      ruled: new Set(), tries: 0, answered: false, missed: false, led: false, hint: false
    };
  }

  // ---- the question ----

  const ended = () => (app.video()?.currentTime || 0) >= line.end - 0.35;
  const gapNode = () => [...english.querySelectorAll('.tok')][q.token]?.querySelector(`.w[data-word="${CSS.escape(q.id)}"]`);
  // Hidden choices: the hard level shows them once the line has been heard.
  const waiting = () => q.level === 'hard' && !q.heard && app.playing() && !ended();

  function tone(good) {
    if (!state.prefs.gameSound) return;
    try {
      const audio = (tone.audio ||= new AudioContext());
      audio.resume();
      (good ? [660, 880] : [220]).forEach((pitch, i) => {
        const source = audio.createOscillator();
        const volume = audio.createGain();
        const at = audio.currentTime + i * 0.09;
        source.frequency.value = pitch;
        volume.gain.setValueAtTime(0.07, at);
        volume.gain.exponentialRampToValueAtTime(0.001, at + 0.16);
        source.connect(volume).connect(audio.destination);
        source.start(at);
        source.stop(at + 0.17);
      });
    } catch { /* silent is fine */ }
  }

  function replay(rate) {
    // Asked for while the sentence was still going: it comes back to where it is held, at its end, not half way.
    if (!app.clipping() && !ended()) {
      app.video().pause();
      app.video().currentTime = Math.max(line.start, line.end - 0.2);
    }
    if (!app.playClip(line.start, line.end, rate)) app.playLine(q.index, { stop: true });
  }

  function settle(right) {
    // Picked while the choices were still being read: the line has not been said yet, so it is said now.
    if (q.leading) { stopClock(); q.leading = false; }
    q.answered = true;
    q.missed = !right;
    run.asked++;
    if (right && !q.tries) {
      run.first++;
      run.best = Math.max(run.best, ++run.streak);
    } else run.streak = 0;
    const points = right ? POINTS[q.tries] || 0 : 0;
    run.score += points;
    q.points = points;
    if (!right || q.tries) run.missed.set(q.id, { id: q.id, line });
    tone(right);
    redraw();
    renderHud();
    if (right) land(points);
    if (!ended()) play(); // picked before the line was over, or while it stood half way
    follow();
  }

  function land(points) {
    const node = english.querySelector('.w.won');
    if (node && points) {
      const badge = el('span', { className: 'gain', textContent: `+${points}`, dir: 'ltr', 'aria-hidden': 'true' });
      node.append(badge);
      setTimeout(() => badge.remove(), 900);
    }
    const streak = hud.querySelector('.hud-streak.hot');
    if (streak) move(streak, [{ transform: 'scale(1.35)' }, { transform: 'none' }], 300);
  }

  function choose(option, button) {
    if (!q || q.answered || q.ruled.has(option)) return;
    if (option === q.id) return settle(true);
    q.ruled.add(option);
    q.tries++;
    tone(false);
    if (button) {
      button.disabled = true;
      move(button, [{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], 220);
    }
    // Out of choices that could be wrong: say which it was. Otherwise hear it again, more slowly each time.
    if (q.level !== 'write' && q.ruled.size >= q.options.length - 1 && q.options.length > 2) return settle(false);
    if (q.level === 'write' && q.tries >= 3) return settle(false);
    if (q.tries > 1) q.hint = true;
    if (q.leading) return begin();
    redraw();
    replay(q.tries > 1 ? 0.75 : undefined);
  }

  // Past this sentence, and on.
  function next() {
    if (!q) return;
    stopClock();
    done.add(q.index);
    q = null;
    state.blank = -1; // pressed before the line ended: it must not stop there after all
    redraw();
    // A word being recorded is left to finish; anything else that borrowed the video gives it back first.
    if (app.capturing()) return app.resumeAfterCapture();
    if (app.clipping()) app.stopClip();
    play();
  }

  // Once answered and the line over, go on after a moment, or when asked.
  function follow() {
    stopClock();
    if (!q?.answered || state.prefs.gameNext !== 'auto' || !ended() || app.clipping()) return;
    if (app.playing() || WT.cardOpen?.()) return; // reading a word's card takes as long as it takes
    const wait = q.missed ? NEXT * 1.5 : NEXT;
    q.going = { since: performance.now(), wait };
    timer = setTimeout(next, wait);
    after.append(countdown(q.going)); // the bar that shows it is about to go on
  }
  const stopCountdown = () => { stopClock(); after.querySelector('.lead-bar')?.remove(); };

  // A moment to read the choices before the line is said.
  function lead() {
    q.led = true;
    if (q.level === 'hard' || q.level === 'write' || state.prefs.gameBefore === 'none' || !app.playing() || ended()) return;
    const v = app.video();
    v.pause();
    // A line comes up a touch before it is said: stopped there, it would count as the line before.
    if (v.currentTime < line.start) v.currentTime = line.start;
    q.leading = true;
    if (state.prefs.gameBefore === 'short') timer = setTimeout(begin, LEAD);
  }

  function begin() {
    if (!q?.leading) return;
    stopClock();
    q.leading = false;
    redraw();
    play();
  }

  const pill = (text, onclick, kind = '', key = '') => el('button', { type: 'button', className: `game-act ${kind}`, onclick },
    el('span', { textContent: text }), key ? el('kbd', { textContent: key, dir: 'ltr' }) : '');

  function drawChoices() {
    if (q.level === 'write') {
      const input = el('input', { className: 'game-type', dir: 'ltr', spellcheck: false, autocomplete: 'off', placeholder: t('gameType'), 'aria-label': t('gameType') });
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter' || !input.value.trim()) return;
        const typed = subs.normalize(input.value.trim());
        choose(typed === q.id ? q.id : `?${typed}`);
      });
      return [input];
    }
    return q.options.map((option, i) => {
      // The key that chooses it is drawn by the style, so the button's text is the word alone.
      const button = el('button', { type: 'button', className: 'pick', dir: 'ltr', disabled: q.ruled.has(option), 'data-key': i + 1, textContent: option, onclick: () => choose(option, button) });
      button.style.setProperty('--i', i);
      return button;
    });
  }

  function draw() {
    const node = gapNode();
    if (!node) return;
    english.classList.toggle('asking', !q.answered); // nothing to hover or press in the line until you answer
    delete node.dataset.gloss;
    if (q.answered) {
      node.classList.add(q.missed ? 'shown' : 'won');
    } else {
      node.textContent = q.hint ? `${q.id[0]}${'_'.repeat(Math.min(8, q.id.length - 1))}` : '_'.repeat(Math.max(3, Math.min(9, q.id.length)));
      node.classList.add('gap');
    }
    // The Arabic is the reward: kept back until the answer, then shown.
    const arabic = state.prefs.help !== 'en' && state.prefs.translation !== 'off' && Boolean(line.translation);
    translated.hidden = !(q.answered && arabic);
    translated.classList.remove('peek');
    translated.classList.toggle('reward', q.answered);

    after.classList.add('game');
    const tools = q.answered ? [
      pill(t('continue'), next, 'strong', 'Space'),
      pill(t('hearAgain'), () => replay(), '', 'S'),
      state.saved.has(q.id) ? '' : pill(t('saveTheWord'), (event) => {
        event.currentTarget.disabled = true;
        app.change({ type: 'saveWord', word: q.id, sentence: line.text, translation: line.translation, url: app.link(line.start), time: Math.floor(line.start) }).catch(() => {});
      })
    ] : q.leading ? [pill(t('gameListen'), begin, 'strong', 'Space')] : [
      pill(t('hearAgain'), () => replay(), 'strong', 'Space'),
      pill(t('waySlow'), () => replay(0.75)),
      q.hint ? '' : pill(t('gameHint'), () => { q.hint = true; q.tries = Math.max(q.tries, 1); redraw(); }, '', 'H'),
      pill(t('gameSkip'), () => settle(false))
    ];
    after.replaceChildren(
      q.answered || waiting() ? '' : el('div', { className: 'picks' }, drawChoices()),
      q.answered ? el('p', { className: `verdict ${q.missed ? 'bad' : 'good'}`, role: 'status', dir: WT.dir(), textContent: q.missed ? t('wrong', { a: q.id }) : t(q.tries ? 'gameGot' : 'gameGreat') }) : '',
      el('div', { className: 'game-tools', dir: WT.dir() }, tools),
      q.leading && state.prefs.gameBefore === 'short' ? el('i', { className: 'lead-bar', 'aria-hidden': 'true' }) : '',
      q.answered && timer && q.going ? countdown(q.going) : '');
  }

  function countdown({ since, wait }) {
    const bar = el('i', { className: 'lead-bar', 'aria-hidden': 'true' });
    bar.style.animationDuration = `${wait}ms`;
    bar.style.animationDelay = `${since - performance.now()}ms`; // drawn again part of the way through
    return bar;
  }

  // Called by the overlay each time it draws the sentence.
  function decorate(current, englishNode, translatedNode, hard) {
    line = current;
    english = englishNode;
    translated = translatedNode;
    renderHud();
    if (!setupBox.hidden || !summaryBox.hidden) { translated.hidden = true; return; }
    const index = state.index;
    // Gone back to hear it again: from here on it asks again.
    if (index < reached) for (const past of [...done]) if (past >= index) done.delete(past);
    reached = index;
    if (done.has(index)) return;
    // The sentence itself can change under the same number, when better captions arrive.
    if (!q || q.index !== index || q.level !== level() || q.text !== line.text) {
      stopClock();
      q = question(index, hard);
    }
    if (!q) return;
    state.blank = index; // main.js holds the video at the end of this sentence
    draw();
    if (!q.led) { lead(); if (q.leading) draw(); }
  }

  let was = '';
  app.on((what) => {
    if (what === 'video') {
      stopClock();
      run = fresh();
      done.clear(); reached = -1;
      q = null;
      setupBox.hidden = summaryBox.hidden = hud.hidden = true;
      return;
    }
    if (what === 'prefs') {
      const mode = state.prefs?.mode;
      // Chosen just now, not merely still chosen from before: ask how to play.
      if (mode === 'play' && was && was !== 'play') { WT.found('play'); run = fresh(); done.clear(); reached = -1; q = null; setup(); }
      if (mode !== 'play') { stopClock(); q = null; setupBox.hidden = summaryBox.hidden = hud.hidden = true; after.classList.remove('game'); }
      else if (!setupBox.hidden) renderSetup();
      was = mode || was;
      return;
    }
    if (what !== 'tick' || !playing()) { if (what === 'tick') hud.hidden = true; return; }
    if (hud.hidden || wasDeaf !== deaf()) renderHud();
    if (!q || q.index !== state.index || !setupBox.hidden || !summaryBox.hidden) return;
    // The hard level's choices appear as the line finishes.
    if (q.level === 'hard' && !q.heard && (ended() || !app.playing())) { q.heard = true; redraw(); }
    if (q.leading && app.playing()) { stopClock(); q.leading = false; redraw(); } // you pressed play yourself
    if (q.answered && !timer && !app.playing() && ended() && !app.clipping()) follow();
    if (timer && q.answered && (app.playing() || WT.cardOpen?.())) stopCountdown();
  });

  document.addEventListener('ended', (event) => {
    if (playing() && run.asked && event.target === app.video()) summary();
  }, true);

  // One rule for the space bar while the game is on: it presses the green button, and it never stops the video.
  function spaceAct() {
    if (!summaryBox.hidden) return () => {};
    if (!setupBox.hidden) return () => closeSetup(true);
    if (q && q.index === state.index) return q.answered ? next : q.leading ? begin : () => replay();
    // Between two questions there is nothing to press: it only goes on if the video stands.
    return () => { if (app.video()?.paused) play(); };
  }

  // 1 to 4 choose, H hints. By key position, so an Arabic keyboard works too.
  let held = false; // the space bar is ours until it comes up again
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && !(setupBox.hidden && summaryBox.hidden)) {
      event.stopImmediatePropagation();
      return summaryBox.hidden ? closeSetup(false) : leave();
    }
    // With nothing to ask about, over an advert, on the study sheet or while a part repeats, the keys stay YouTube's.
    if (!playing() || deaf() || state.sheet || state.range || app.player()?.classList.contains('ad-showing')) return;
    if (WT.cardOpen?.() || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = WT.inside(event.composedPath()[0]);
    if (target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName)) return;
    const space = event.code === 'Space';
    // One of our buttons reached with the keyboard is pressed as any button is. One merely clicked a moment
    // ago, or one of YouTube's, does not get to take the space bar.
    if (target?.tagName === 'BUTTON' && target.getRootNode() === hud.getRootNode() && target.matches(':focus-visible') && (space || event.code === 'Enter')) return;
    let act = null;
    if (space) act = spaceAct();
    else if (q && q.index === state.index && setupBox.hidden && summaryBox.hidden) {
      const digit = /^(?:Digit|Numpad)([1-4])$/.exec(event.code)?.[1];
      const option = digit && q.options[digit - 1];
      if (option && !q.answered && !waiting()) act = () => choose(option, after.querySelectorAll('.pick')[digit - 1]);
      else if (event.code === 'KeyH' && !q.answered) act = () => { q.hint = true; q.tries = Math.max(q.tries, 1); redraw(); };
    }
    if (!act) return;
    event.preventDefault();
    event.stopImmediatePropagation(); // YouTube uses these keys too
    held ||= space;
    if (!event.repeat) act();
  }, true);
  // YouTube's buttons and player also answer to the key coming up, which would stop the video after all.
  window.addEventListener('keyup', (event) => {
    if (event.code !== 'Space' || !held) return;
    held = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  // While the game is on, what has not been asked and answered is not to be read beside the video.
  function veiled(index) {
    if (!playing() || deaf()) return false;
    const now = state.index >= 0 ? state.index : subs.lineAt(state.lines, app.video()?.currentTime || 0);
    if (index !== now) return index > now;
    return !done.has(index) && !(q?.index === index && q.answered);
  }

  WT.game = { decorate, setup, veiled };
})();
