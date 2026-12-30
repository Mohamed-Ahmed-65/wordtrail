// Toolbar popup: today at a glance and the switches used most.
(async () => {
  const { el, send, t } = globalThis.WT;
  const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;

  const open = async (page) => { await send({ type: 'openApp', page }); window.close(); };

  async function draw() {
    const state = await send({ type: 'state' });
    const { timer } = await chrome.storage.local.get('timer');
    const p = state.prefs;
    globalThis.WT.setLang(p.uiLang);
    globalThis.WT.paint(p.theme);
    document.documentElement.classList.toggle('dark', globalThis.WT.isDark(p.appearance, systemDark));
    document.documentElement.dir = globalThis.WT.dir();
    const set = async (patch) => { await send({ type: 'setPrefs', patch }); draw(); };
    const toggle = (name, label) => el('label', {}, el('span', { textContent: label }),
      el('input', { type: 'checkbox', checked: p[name], onchange: (e) => set({ [name]: e.target.checked }) }));
    const tile = (value, label) => el('div', {}, el('b', { textContent: value }), el('span', { textContent: label }));
    // A Material segmented button: every choice in view, no dropdown.
    const group = (label, name, options) => el('div', { className: 'group' }, el('span', { textContent: label }),
      el('div', { className: 'seg', role: 'group', 'aria-label': label }, options.map(([value, text]) => el('button', {
        type: 'button', textContent: text, 'aria-pressed': String(p[name] === value), onclick: () => set({ [name]: value })
      }))));

    for (const node of [...document.body.children]) if (node.tagName !== 'SCRIPT') node.remove();
    document.body.append(
      el('header', {}, el('strong', { className: 'logo' }, globalThis.WT.icon('trail'), 'WordTrail'), el('span', { className: 'streak', title: t('streak') }, globalThis.WT.icon('flame'), String(state.streak))),
      el('div', { className: 'tiles' },
        tile(state.due, t('dueNow')),
        tile(Math.round((state.today.watched || 0) / 60), t('minutes')),
        tile(state.today.saved || 0, t('savedToday'))),
      state.due ? el('button', { type: 'button', className: 'primary', textContent: t('startReview'), onclick: () => open('review') }) : '',
      el('button', { type: 'button', className: 'add-time', textContent: !timer ? t('addTime') : t(timer.stoppedAt ? 'atWaiting' : 'atTimer', { n: Math.max(1, Math.round(((timer.stoppedAt || Date.now()) - timer.startedAt) / 60000)) }), onclick: () => open('home/add') }),
      el('button', { type: 'button', textContent: t('openApp'), onclick: () => open('home') }),
      el('button', { type: 'button', textContent: t('todayCard'), onclick: () => open('history/today/card') }),
      toggle('enabled', t('enabled')),
      group(t('modeLabel'), 'mode', [['watch', t('modeWatch')], ['study', t('modeStudy')], ['play', t('modePlay')]]),
      group(t('helpLabel'), 'help', [['ar', 'عربي'], ['en', 'English']]),
      p.help === 'en' ? '' : group(t('trMode'), 'translation', ['off', 'hover', 'always'].map((v) => [v, t(`tr_${v}`)])),
      group(t('appearance'), 'appearance', ['auto', 'light', 'dark'].map((v) => [v, t(`ap_${v}`)])),
      globalThis.WT.swatches(p.theme, (name) => set({ theme: name })),
      el('button', { type: 'button', textContent: t('settings'), onclick: () => open('settings') }));
  }

  draw();
})();
