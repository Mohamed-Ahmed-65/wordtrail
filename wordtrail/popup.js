// Toolbar popup: today at a glance and the switches used most.
(async () => {
  const { el, send, t } = globalThis.WT;
  const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;

  const open = async (page) => { await send({ type: 'openApp', page }); window.close(); };
  const playFile = async () => { await chrome.tabs.create({ url: chrome.runtime.getURL('player.html') }); window.close(); };

  // ---- on any page with a video: only when asked, and only this tab (activeTab) ----

  const SCRIPTS = ['src/i18n.js', 'data/levels.js', 'src/subtitles.js', 'data/chunks.js', 'src/chunks.js', 'src/subfile.js', 'src/ui.js', 'src/wordinfo.js', 'src/ask.js', 'data/verbs.js', 'src/tenses.js',
    'src/page-site.js', 'src/main.js', 'src/overlay.js', 'src/game.js', 'src/focus.js', 'src/loopbar.js', 'src/practice.js', 'src/panel.js', 'src/film.js', 'src/page.js'];

  async function runHere(tab, note) {
    try {
      const frames = await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        func: () => ({ on: Boolean(globalThis.WT?.page), size: Math.max(0, ...[...document.querySelectorAll('video')].map((v) => v.getBoundingClientRect().width * v.getBoundingClientRect().height)) })
      });
      const best = frames.sort((a, b) => b.result.on - a.result.on || b.result.size - a.result.size)[0];
      if (!best?.result.on && !best?.result.size) { note.textContent = t('runNoVideo'); return; }
      const target = { tabId: tab.id, frameIds: [best.frameId] };
      if (best.result.on) {
        await chrome.scripting.executeScript({ target, func: () => globalThis.WT.page.turn(true) });
      } else {
        // The styles go in as text, so the page is never handed an address of ours.
        const css = Object.fromEntries(await Promise.all(['theme', 'overlay', 'button', 'panel', 'film'].map(async (name) => [name, await (await fetch(chrome.runtime.getURL(`css/${name}.css`))).text()])));
        await chrome.scripting.executeScript({ target, func: (sheets) => { (globalThis.WT ||= {}).css = sheets; }, args: [css] });
        await chrome.scripting.executeScript({ target, files: SCRIPTS });
      }
      window.close();
    } catch (e) {
      console.warn('WordTrail page', e);
      note.textContent = t('runBlocked');
    }
  }

  async function draw() {
    const state = await send({ type: 'state' });
    const { timer } = await chrome.storage.local.get('timer');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    // YouTube has us already; Chrome's own pages take no extensions.
    const other = /^(https?|file):/.test(tab?.url || '') && !/^https:\/\/www\.youtube\.com\//.test(tab.url);
    const p = state.prefs;
    globalThis.WT.setLang(p.uiLang);
    globalThis.WT.paint(p.theme);
    document.documentElement.classList.toggle('dark', globalThis.WT.isDark(p.appearance, systemDark));
    document.documentElement.dir = globalThis.WT.dir();
    const set = async (patch) => { await send({ type: 'setPrefs', patch }); draw(); };
    const toggle = (name, label) => el('label', {}, el('span', { textContent: label }),
      el('input', { type: 'checkbox', checked: p[name], onchange: (e) => set({ [name]: e.target.checked }) }));
    const note = el('p', { className: 'note', role: 'status' });
    const tile = (value, label) => el('div', {}, el('b', { textContent: value }), el('span', { textContent: label }));
    // A Material segmented button: every choice in view, no dropdown.
    const group = (label, name, options) => el('div', { className: 'group' }, el('span', { textContent: label }),
      el('div', { className: 'seg', role: 'group', 'aria-label': label }, options.map(([value, text]) => el('button', {
        type: 'button', textContent: text, 'aria-pressed': String(p[name] === value), onclick: () => set({ [name]: value })
      }))));

    // Newer files waiting for a reload, or a newer release to fetch.
    const update = el('p', { className: 'note', role: 'status' });
    import('./update.js').then(async ({ onDisk, latest, RELEASES }) => {
      const here = await onDisk();
      if (here) return update.replaceChildren(t('upReady', { v: here }), el('button', { type: 'button', className: 'primary', textContent: t('upReload'), onclick: () => chrome.runtime.reload() }));
      const version = p.updateCheck ? await latest() : '';
      if (version) update.replaceChildren(el('a', { href: RELEASES, target: '_blank', rel: 'noopener', textContent: t('upNew', { v: version }) }), ` ${t('upHow')}`);
    }).catch((e) => console.warn('WordTrail update', e));

    // The switches for how it all looks are set once and left alone: they wait folded away.
    const wasOpen = document.querySelector('details.look')?.open;
    const action = (name, text, onclick, kind = '') => el('button', { type: 'button', className: kind, onclick }, globalThis.WT.icon(name), el('span', { textContent: text }));
    const waiting = timer && Math.max(1, Math.round(((timer.stoppedAt || Date.now()) - timer.startedAt) / 60000));

    for (const node of [...document.body.children]) if (node.tagName !== 'SCRIPT') node.remove();
    document.body.append(
      el('header', {}, el('strong', { className: 'logo' }, globalThis.WT.icon('trail'), 'WordTrail'),
        el('span', { className: 'streak', title: t('streak') }, globalThis.WT.icon('flame'), String(state.streak)),
        globalThis.WT.iconButton('gear', t('settings'), () => open('settings'))),
      el('div', { className: 'tiles' },
        tile(state.due, t('dueNow')),
        tile(Math.round((state.today.watched || 0) / 60), t('minutes')),
        tile(state.today.saved || 0, t('savedToday'))),
      state.due ? el('button', { type: 'button', className: 'primary', textContent: t('startReview'), onclick: () => open('review') }) : '',
      el('div', { className: 'actions' },
        other ? action('panel', t('runHere'), () => runHere(tab, note), 'run-here wide') : '',
        action('timer', !timer ? t('addTime') : t(timer.stoppedAt ? 'atWaiting' : 'atTimer', { n: waiting }), () => open('home/add'), 'add-time'),
        action('film', t('playFile'), playFile, 'play-file'),
        action('home', t('openApp'), () => open('home')),
        action('calendar', t('todayCard'), () => open('history/today/card'))),
      note,
      update,
      toggle('enabled', t('enabled')),
      toggle('listenFirst', t('listenFirst')),
      toggle('chunks', t('chunkMarks')),
      group(t('modeLabel'), 'mode', [['watch', t('modeWatch')], ['study', t('modeStudy')], ['play', t('modePlay')]]),
      p.help === 'en' ? '' : group(t('trMode'), 'translation', ['off', 'hover', 'always'].map((v) => [v, t(`tr_${v}`)])),
      el('details', { className: 'look', open: wasOpen }, el('summary', { textContent: t('popLook') }),
        group(t('helpLabel'), 'help', [['ar', 'عربي'], ['en', 'English']]),
        group(t('appearance'), 'appearance', ['auto', 'light', 'dark'].map((v) => [v, t(`ap_${v}`)])),
        globalThis.WT.swatches(p.theme, (name) => set({ theme: name }))));
  }

  draw();
})();
