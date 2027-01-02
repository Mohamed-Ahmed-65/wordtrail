// Transcript, new words and practice: beside the video, or on a sheet over it where there is no beside (full screen, Shorts).
(() => {
  const WT = globalThis.WT;
  const { el, iconButton, send, app, subs, t } = WT;
  const { state } = app;
  const { host, root } = WT.shadow('wordtrail-panel', 'panel');
  let resume = false;

  let tab = 'script';
  let built = false;
  let rows = [];
  let hovering = false;
  let picks = null;

  const openApp = (page) => send({ type: 'openApp', page }).catch(() => {});
  const head = el('header');
  const pause = () => app.video()?.pause();
  // The whole video, as far as one message can reasonably carry it.
  const askVideo = WT.ask.button(() => state.lines.length && { kind: 'video', video: WT.ask.videoName(), text: state.lines.map((l) => l.text).join(' ').slice(0, 8000) }, { before: pause, empty: 'needLines' });
  const tabs = el('nav', { role: 'tablist' });
  const search = el('input', { type: 'search', className: 'search' });
  const body = el('div', { className: 'body' });
  const panel = el('section', { className: 'panel', 'aria-label': 'WordTrail' }, head, tabs, search, body);
  root.append(panel);

  body.addEventListener('pointerenter', () => { hovering = true; });
  body.addEventListener('pointerleave', () => { hovering = false; });
  search.addEventListener('input', filter);

  // How this video suits the learner's level. 95% known words is about where listening gets comfortable.
  const fit = (percent) => {
    const verdict = percent >= 95 ? 'good' : percent >= 90 ? 'stretch' : 'hard';
    return el('p', { className: 'muted small fit', 'data-fit': verdict, textContent: `${t('follow', { n: percent })} ${t(`fit_${verdict}`)}` });
  };

  function chrome_() {
    panel.dir = WT.dir();
    head.replaceChildren(
      el('strong', { className: 'logo' }, WT.icon('trail'), 'WordTrail'),
      askVideo,
      iconButton('close', t('close'), () => (state.sheet ? close() : app.setPref('panel', false))));
    tabs.replaceChildren(...['script', 'words', 'practice'].map((name) => el('button', {
      type: 'button', role: 'tab', 'aria-selected': String(tab === name), textContent: t(name),
      onclick: () => { if (tab === name) return; WT.practice.leave(); tab = name; chrome_(); content(); }
    })));
    search.placeholder = t('search');
    search.hidden = tab !== 'script';
  }

  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const empty = () => el('p', { className: 'muted pad', textContent: t(state.status === 'none' ? 'noCaptions' : 'waiting') });

  function script() {
    const blind = state.shadowing || (state.prefs.listenFirst && state.prefs.mode !== 'play');
    rows = state.lines.map((line, index) => el('li', {},
      el('button', { type: 'button', className: 'time', textContent: clock(line.start), onclick: () => { if (state.sheet) { resume = false; close(); } app.playLine(index); } }),
      el('div', {},
        el('p', { className: `en ${blind ? 'blind' : ''}`, dir: 'ltr' }, WT.chunks.group(line.text, (part) => WT.words(part, state.marks, (word, node) => WT.openCard(word, line, node)), state.prefs.chunks)),
        line.translation && state.prefs.help !== 'en' && state.prefs.translation !== 'off'
          ? el('p', { className: `tr ${state.prefs.translation === 'hover' || blind ? 'later' : ''}`, dir: 'auto', textContent: line.translation })
          : ''),
      iconButton('bookmark', t('saveSentence'), () => WT.saveChunk(line.text, line), { className: state.saved.has(line.text.toLowerCase()) ? 'ib on' : 'ib' }),
      WT.ask.button(() => ({ kind: 'line', text: line.text, ...WT.ask.around(line) }), { before: pause })));
    body.replaceChildren(rows.length ? el('ol', { className: 'lines' }, rows) : empty());
    filter();
    highlight();
    veil();
  }

  // The listening game asks about these sentences: they are blurred here until it has.
  function veil() {
    if (tab === 'script') rows.forEach((row, i) => row.classList.toggle('veiled', Boolean(WT.game?.veiled(i))));
  }

  function filter() {
    const query = search.value.trim().toLowerCase();
    rows.forEach((row, i) => {
      const line = state.lines[i];
      row.hidden = Boolean(query) && !line.text.toLowerCase().includes(query) && !line.translation.includes(query);
    });
  }

  function highlight() {
    if (tab !== 'script') return;
    body.querySelector('li.now')?.classList.remove('now');
    const row = rows[state.index];
    if (!row) return;
    row.classList.add('now');
    if (!hovering && !search.value) body.scrollTop = row.offsetTop - body.clientHeight / 3;
  }

  function wordList() {
    if (!state.lines.length) return body.replaceChildren(empty());
    const { words } = subs.study(state.lines, state.marks);
    const picked = el('div', { className: 'picks' });
    const showPicks = () => picked.replaceChildren(...(picks || []).map(({ word, meaning }) => el('button', {
      type: 'button', className: 'choice',
      onclick: () => WT.openCard(word, state.lines.find((l) => subs.wordsIn(l.text).includes(subs.normalize(word))) || state.lines[0])
    }, el('strong', { textContent: word, dir: 'ltr' }), el('span', { textContent: meaning, dir: 'auto' }))));
    showPicks();
    const pick = el('button', {
      type: 'button', className: 'btn primary wide', textContent: t('picks'),
      onclick: async () => {
        if (!state.ai) return openApp('settings');
        pick.disabled = true;
        pick.textContent = t('thinking');
        const video = state.videoId;
        try {
          const list = await send({ type: 'picks', words: words.slice(0, 120).map((w) => w.word), transcript: state.lines.map((l) => l.text).join('\n') });
          if (video !== state.videoId) return;
          picks = list;
          showPicks();
        } catch (e) {
          picked.replaceChildren(el('p', { className: 'error', textContent: e.message }));
        }
        pick.disabled = false;
        pick.textContent = t('picks');
      }
    });
    const item = ({ word, count, line, mark }) => el('li', { 'data-mark': mark },
      el('button', { type: 'button', className: 'word', textContent: word, dir: 'ltr', onclick: () => WT.openCard(word, state.lines[line]) }),
      el('span', { className: 'muted', textContent: count > 1 ? t('times', { n: count }) : '' }),
      iconButton('check', t('know'), () => app.change({ type: 'mark', words: [word], status: 'known' }).catch(() => {})),
      mark === 'learning' ? '' : iconButton('plus', t('save'), () => {
        const source = state.lines[line];
        app.change({
          type: 'saveWord', word, sentence: source.text, translation: source.translation, time: Math.floor(source.start),
          url: app.link(source.start)
        }).then(() => WT.offerNote(word), () => {});
      }),
      WT.ask.button(() => ({ kind: 'word', word, ...WT.ask.around(state.lines[line]) }), { before: pause }));
    body.replaceChildren(
      el('div', { className: 'pad' }, fit(subs.study(state.lines, state.marks).percent), pick, picked, el('h3', { textContent: t('newWords', { n: words.length }) })),
      words.length ? el('ul', { className: 'vocab' }, words.slice(0, 150).map(item)) : el('p', { className: 'muted pad', textContent: t('noNew') }));
  }

  function content() {
    if (tab === 'script') return script();
    if (tab === 'words') return wordList();
    const container = el('div', { className: 'pad' });
    body.replaceChildren(container);
    WT.practice.render(container);
  }

  // The column beside the video, when the page has one that can be seen.
  function column() {
    if (WT.site) return WT.site.column();
    if (document.fullscreenElement || location.pathname !== '/watch') return null;
    const side = document.querySelector('#secondary-inner');
    return side && side.offsetWidth > 0 ? side : null;
  }

  function open() {
    if (column()) return app.setPref('panel', true);
    if (state.sheet || !state.videoId || !state.prefs?.enabled) return;
    resume = app.playing();
    app.video()?.pause();
    state.sheet = true;
    follow();
    app.emit('sheet');
    panel.animate?.([{ opacity: 0, transform: 'translateX(40px)' }, { opacity: 1, transform: 'none' }],
      { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320, easing: 'cubic-bezier(.16,1,.3,1)' });
  }

  function close() {
    if (!state.sheet) return;
    state.sheet = false;
    follow();
    app.emit('sheet');
    if (resume) app.video()?.play()?.catch(() => {});
    resume = false;
  }

  let height = 0;
  function follow() {
    const player = app.player();
    const side = column();
    if (side && state.sheet) { state.sheet = false; app.emit('sheet'); } // left full screen
    const active = Boolean(player && state.videoId && state.prefs?.enabled);
    const docked = active && Boolean(side) && state.prefs.panel;
    if (!docked && !(active && state.sheet)) {
      if (host.isConnected) { WT.practice.leave(); host.remove(); built = false; }
      return;
    }
    const home = docked ? side : player;
    if (host.parentNode !== home) {
      host.classList.toggle('docked', docked);
      host.style.cssText = docked ? 'display:block;margin-bottom:12px' : 'position:absolute;inset:0;pointer-events:none;z-index:62';
      height = 0;
      if (docked) home.prepend(host);
      else home.append(host);
    }
    // Beside the video it follows YouTube; over the video it stays dark. A choice of light or dark wins over both.
    host.classList.toggle('dark', WT.isDark(state.prefs.appearance, !docked || document.documentElement.hasAttribute('dark')));
    if (docked) {
      // As tall as the video, like YouTube's own chat.
      const wanted = Math.max(360, Math.min(player.clientHeight, innerHeight - 80));
      if (wanted !== height) { height = wanted; host.style.height = `${wanted}px`; }
    }
    if (!built) { built = true; chrome_(); content(); }
  }

  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Escape' || !state.sheet || WT.cardOpen?.()) return;
    event.stopPropagation();
    close();
  }, true);

  WT.sheet = { open, close, toggle: () => { if (column()) app.setPref('panel', !state.prefs.panel); else if (state.sheet) close(); else open(); } };

  app.on((what) => {
    if (what === 'tick') { follow(); if (built) veil(); return; }
    if (what === 'video') {
      WT.practice.leave();
      picks = null;
      rows = [];
      search.value = '';
    }
    if (!built || !state.prefs) return;
    if (what === 'line') return highlight();
    if (what === 'loop' || what === 'lap' || what === 'clip' || what === 'sheet') return; // nothing listed changes with these
    chrome_();
    if (tab === 'practice' && what !== 'video') return;
    const top = body.scrollTop;
    content();
    if (what === 'prefs' || what === 'marks') body.scrollTop = top;
  });

  app.start();
})();
