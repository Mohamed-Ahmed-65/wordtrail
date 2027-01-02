// The player page: a film from your computer, with WordTrail on it. Nothing leaves the computer.
(() => {
  const WT = globalThis.WT;
  const { el, icon, send, t, files, app, site } = WT;
  const { state } = app;
  const $ = (id) => document.getElementById(id);
  const video = $('video');
  const input = $('files');
  const isVideo = (file) => file.type.startsWith('video/') || /\.(mkv|mp4|m4v|webm|mov|ogv|avi)$/i.test(file.name);
  const isSubs = (file) => /\.(srt|vtt|ass|ssa)$/i.test(file.name);

  let waiting = []; // subtitle files given before their film
  let asked = null; // { id, at }: where a saved word wants to go
  let address = '';
  let saved = 0; // when the position was last written down
  let soundChecked = false;

  const clock = (seconds) => {
    const s = Math.floor(seconds);
    const rest = `${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
    return s >= 3600 ? `${Math.floor(s / 3600)}:${rest}` : rest;
  };

  // ---- the films opened before: the browser lets us keep a pointer to a file, never a copy ----

  const database = new Promise((resolve) => {
    const request = indexedDB.open('wordtrail-player', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('films', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
  async function store(mode, act) {
    const db = await database;
    if (!db) return null;
    return new Promise((resolve) => {
      const request = act(db.transaction('films', mode).objectStore('films'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    });
  }
  const recall = (id) => store('readonly', (films) => films.get(id));
  const remember = (record) => store('readwrite', (films) => films.put(record));

  async function recent() {
    const all = ((await store('readonly', (films) => films.getAll())) || []).sort((a, b) => b.seen - a.seen).slice(0, 6);
    const rows = await Promise.all(all.map(async (record) => {
      const at = (await send({ type: 'film', id: record.id }).catch(() => null))?.at;
      return el('li', {}, el('button', { type: 'button', onclick: () => reopen(record) },
        el('span', { dir: 'auto', textContent: record.title }), el('span', { textContent: at > 5 ? t('plAt', { n: clock(at) }) : '' })));
    }));
    $('recent').hidden = !rows.length;
    $('recent').replaceChildren(el('h3', { textContent: t('plRecent') }), el('ul', {}, rows));
  }

  async function reopen(record) {
    try {
      const open = async (handle) => {
        if (await handle.queryPermission() !== 'granted' && await handle.requestPermission() !== 'granted') throw new Error('refused');
        return { file: await handle.getFile(), handle };
      };
      const film = await open(record.video);
      const subs = [];
      for (const handle of record.subs || []) subs.push(await open(handle).catch(() => null));
      await take([film, ...subs.filter(Boolean)]);
    } catch (e) {
      console.warn('WordTrail film', e);
      tell(t('plGone'));
    }
  }

  // ---- opening ----

  const tell = (text) => { $('message').hidden = !text; $('message').textContent = text; };

  // items: [{ file, handle? }]
  async function take(items) {
    const film = items.find((i) => isVideo(i.file));
    const subs = items.filter((i) => isSubs(i.file));
    if (!film) {
      if (!subs.length) return;
      if (!site.film.id) { waiting = subs; return tell(t('plDrop')); }
      await WT.film.addFiles(subs.map((i) => i.file));
      return keep(null, subs);
    }
    tell('');
    const { file } = film;
    site.film.id = `f-${files.key(`${file.name}|${file.size}`)}`;
    site.film.title = files.title(file.name);
    $('name').textContent = document.title = site.film.title;
    $('start').hidden = true;
    $('main').hidden = false;
    $('another').hidden = false;
    soundChecked = false;
    URL.revokeObjectURL(address);
    address = URL.createObjectURL(file);
    const before = await WT.film.start({ id: site.film.id, video });
    const from = asked?.id === site.film.id ? Math.max(0, asked.at - 4) : before?.at;
    asked = null;
    video.addEventListener('loadedmetadata', () => { if (from > 5 && from < video.duration - 20) video.currentTime = from; }, { once: true });
    video.src = address;

    const known = await recall(site.film.id);
    let texts = subs.length ? subs : waiting;
    waiting = [];
    if (!texts.length) {
      for (const handle of known?.subs || []) {
        if (await handle.queryPermission() === 'granted') texts.push({ file: await handle.getFile().catch(() => null), handle });
      }
      texts = texts.filter((i) => i.file);
    }
    if (texts.length) await WT.film.addFiles(texts.map((i) => i.file));
    await keep(film, texts);
  }

  async function keep(film, subs) {
    const known = await recall(site.film.id);
    const handle = film?.handle || known?.video;
    if (!handle) return;
    const handles = subs.map((i) => i.handle).filter(Boolean);
    await remember({ id: site.film.id, title: site.film.title, video: handle, subs: handles.length ? handles : known?.subs || [], seen: Date.now() });
  }

  async function pick() {
    if (!window.showOpenFilePicker) return input.click();
    try {
      const handles = await window.showOpenFilePicker({ multiple: true });
      await take(await Promise.all(handles.map(async (handle) => ({ handle, file: await handle.getFile() }))));
    } catch (e) {
      if (e.name !== 'AbortError') input.click();
    }
  }

  input.addEventListener('change', () => { take([...input.files].map((file) => ({ file }))); input.value = ''; });
  document.addEventListener('dragover', (event) => { event.preventDefault(); document.body.classList.add('over'); });
  document.addEventListener('dragleave', (event) => { if (!event.relatedTarget) document.body.classList.remove('over'); });
  document.addEventListener('drop', async (event) => {
    event.preventDefault();
    document.body.classList.remove('over');
    // Both must be asked for before the first await, while the drop is still fresh.
    const dropped = [...event.dataTransfer.items].filter((i) => i.kind === 'file')
      .map((item) => ({ file: item.getAsFile(), handle: item.getAsFileSystemHandle?.().catch(() => null) }));
    await take(await Promise.all(dropped.map(async ({ file, handle }) => ({ file, handle: (await handle) || undefined }))));
  });

  // ---- while it plays ----

  function keepPlace() {
    if (!site.film.id || !video.currentTime) return;
    saved = Date.now();
    // In the credits there is nothing to come back to.
    const over = video.currentTime > video.duration - Math.min(180, video.duration * 0.05);
    send({ type: 'setFilm', id: site.film.id, patch: { at: over ? 0 : video.currentTime } }).catch(() => {});
  }
  video.addEventListener('pause', keepPlace);
  window.addEventListener('pagehide', keepPlace);
  video.addEventListener('timeupdate', () => {
    if (Date.now() - saved > 5000 && !video.paused) keepPlace();
    if (!soundChecked && video.currentTime > 3 && !video.muted && video.webkitAudioDecodedByteCount !== undefined) {
      soundChecked = true;
      if (!video.webkitAudioDecodedByteCount) WT.film.say(t('fmSoundless'));
    }
  });
  video.addEventListener('error', () => { if (video.getAttribute('src')) WT.film.say(t('fmNoPlay')); });

  // Full screen is the whole box, so our sentence and cards come with the picture.
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : $('box').requestFullscreen());
  const full = el('button', { type: 'button', className: 'film-btn full', onclick: fullscreen });
  WT.film.extras.append(full);
  $('under').append(WT.film.bar);
  video.addEventListener('dblclick', (event) => { event.preventDefault(); fullscreen(); });
  document.addEventListener('keydown', (event) => {
    if (!site.film.id || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.composedPath()[0];
    if (/^(INPUT|TEXTAREA|SELECT|BUTTON|VIDEO)$/.test(target?.tagName) || target?.isContentEditable) return;
    if (event.code === 'KeyF') fullscreen();
    else if (event.code === 'Space') { event.preventDefault(); video.paused ? video.play() : video.pause(); }
  });

  // ---- the page itself ----

  const systemDark = matchMedia('(prefers-color-scheme: dark)');
  function paint() {
    if (!state.prefs) return;
    const dark = WT.isDark(state.prefs.appearance, systemDark.matches);
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.toggleAttribute('dark', dark);
    document.documentElement.dir = WT.dir();
    document.documentElement.lang = WT.lang();
    $('logo').replaceChildren(icon('trail'), 'WordTrail');
    $('openApp').textContent = t('openApp');
    $('another').textContent = t('plOther');
    $('dropTitle').textContent = t('plDrop');
    $('dropHow').textContent = t('plHow');
    $('pick').textContent = t('plPick');
    full.textContent = t('plFull');
  }

  $('pick').addEventListener('click', pick);
  $('another').addEventListener('click', pick);
  $('openApp').addEventListener('click', () => send({ type: 'openApp', page: 'home' }));
  systemDark.addEventListener('change', paint);

  let started = false;
  app.on(async (what) => {
    if (what !== 'prefs') return;
    paint();
    if (started) return;
    started = true;
    await recent();
    // Came here from a saved word.
    const [, id, at] = location.hash.match(/^#v=([\w-]+)&t=(\d+)/) || [];
    if (!id) return;
    asked = { id, at: Number(at) };
    if (id.startsWith('p-')) return tell(t('plFromPage'));
    const record = await recall(id);
    if (!record) return tell(t('plGone'));
    $('message').hidden = false;
    $('message').replaceChildren(el('button', { type: 'button', className: 'film-btn primary', textContent: `${t('plAgain')}: ${record.title}`, onclick: () => reopen(record) }));
  });
})();
