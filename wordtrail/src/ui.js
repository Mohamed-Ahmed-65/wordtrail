// Small building blocks shared by the on-video view, the panel and the extension pages.
(() => {
  const WT = (globalThis.WT ||= {});

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key.startsWith('data-') || key.startsWith('aria-') || key === 'role') node.setAttribute(key, value);
      else node[key] = value;
    }
    node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  }

  const ICONS = {
    prev: 'M6 5h2v14H6zM20 5v14L9 12z', next: 'M16 5h2v14h-2zM4 5l11 7-11 7z',
    replay: 'M12 5V1L7 6l5 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z', loop: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z',
    pause: 'M7 5h3v14H7zM14 5h3v14h-3z', translate: 'M12.9 15.1 10.4 12.6c1.7-1.9 3-4.1 3.8-6.5H17V4h-7V2H8v2H1v2h11.2a14 14 0 0 1-3.2 5.4 14 14 0 0 1-2.3-3.3h-2a16 16 0 0 0 3 4.5L.9 17.6 2.3 19l5-5 3.1 3.1zM18.5 10h-2L12 22h2l1.1-3h4.8l1.1 3h2zm-2.6 7 1.6-4.3 1.6 4.3z',
    panel: 'M3 4h18v16H3zm2 2v12h8V6zm10 0v12h4V6z', close: 'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
    sound: 'M3 9v6h4l5 5V4L7 9zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z',
    headphones: 'M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h3v-8H5v-1a7 7 0 0 1 14 0v1h-3v8h3a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9z',
    flame: 'M13.5 1s.7 2.6.7 4.7c0 2-1.3 3.6-3.3 3.6S7.4 7.7 7.4 5.7v-.4C5.4 7.6 4 10.8 4 14a8 8 0 0 0 16 0c0-5.4-2.6-10.2-6.5-13z',
    cards: 'M8 4h11a2 2 0 0 1 2 2v10h-2V6H8zM3 9a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
    older: 'M15.4 7.4 14 6l-6 6 6 6 1.4-1.4L10.8 12z',
    newer: 'M8.6 16.6 10 18l6-6-6-6-1.4 1.4L13.2 12z',
    book: 'M4 4a2 2 0 0 1 2-2h13v17H6.5a1 1 0 0 0 0 2H19v1H6a2 2 0 0 1-2-2zm4 3v2h7V7z',
    ask: 'M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM7 9h10v2H7zm0-3h10v2H7zm0 6h7v2H7z',
    grammar: 'M12.45 16h2.09L9.43 3H7.57L2.46 16h2.09l1.12-3h5.64zm-6.02-5L8.5 5.48 10.57 11zm15.16.59-8.09 8.09L9.83 16l-1.41 1.41 5.09 5.09L23 13z',
    film: 'M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V4z',
    bookmark: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z',
    check: 'M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z', plus: 'M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z',
    grip: 'M9 4h2v2H9zm4 0h2v2h-2zM9 11h2v2H9zm4 0h2v2h-2zM9 18h2v2H9zm4 0h2v2h-2z',
    trash: 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z',
    flip: 'M12 6v3l4-4-4-4v3a8 8 0 0 0-8 8c0 1.57.46 3.03 1.24 4.26L6.7 14.8A5.87 5.87 0 0 1 6 12a6 6 0 0 1 6-6zm6.76 1.74L17.3 9.2A5.9 5.9 0 0 1 18 12a6 6 0 0 1-6 6v-3l-4 4 4 4v-3a8 8 0 0 0 8-8c0-1.57-.46-3.03-1.24-4.26z',
    mic: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72z',
    pen: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z',
    school: 'M12 3 1 9l11 6 9-4.91V17h2V9zM5 13.18v4L12 21l7-3.82v-4L12 17z',
    timer: 'M9 1h6v2H9zm2 13h2V8h-2zm8-6.6 1.4-1.4-1.4-1.4-1.4 1.4A9 9 0 1 0 19 7.4zM12 20a7 7 0 1 1 0-14 7 7 0 0 1 0 14z',
    home: 'M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z',
    calendar: 'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14v11z',
    more: 'M6 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm6 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
    gear: 'M19.14 12.94a7 7 0 0 0 0-1.88l2.03-1.58a.5.5 0 0 0 .12-.61l-1.92-3.32a.5.5 0 0 0-.59-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.48-.41h-3.84a.5.5 0 0 0-.47.41l-.36 2.54a7 7 0 0 0-1.62.94l-2.39-.96a.5.5 0 0 0-.59.22L2.74 8.87a.5.5 0 0 0 .12.61l2.03 1.58a7 7 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.61l1.92 3.32a.5.5 0 0 0 .59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54a.5.5 0 0 0 .48.41h3.84a.5.5 0 0 0 .47-.41l.36-2.54a7 7 0 0 0 1.62-.94l2.39.96a.5.5 0 0 0 .59-.22l1.92-3.32a.5.5 0 0 0-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z',
    trail: 'M5 19a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm7-5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5zm7-5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z'
  };

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('icon');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  const iconButton = (name, label, onclick, extra = {}) =>
    el('button', { type: 'button', className: 'ib', title: label, 'aria-label': label, onclick, ...extra }, icon(name));

  async function send(message) {
    let reply;
    try {
      reply = await chrome.runtime.sendMessage(message);
    } catch {
      throw new Error(WT.t('reload'));
    }
    if (!reply?.ok) throw Object.assign(new Error(reply?.error || WT.t('error')), { code: reply?.code });
    return reply.data;
  }

  // English text as clickable words, coloured by what the learner knows.
  function words(text, marks, onWord) {
    return text.split(WT.subs.WORD).map((part) => {
      if (!/^\p{L}/u.test(part)) return part;
      const id = WT.subs.normalize(part);
      const mark = WT.subs.markOf(marks, id) || (WT.subs.isCommon(id) ? 'common' : 'new');
      return el('span', {
        className: 'w', textContent: part, tabIndex: 0, role: 'button', 'data-word': id, 'data-mark': mark,
        onclick: (e) => { e.stopPropagation(); onWord(part, e.currentTarget); },
        onkeydown: (e) => { if (e.key === 'Enter') onWord(part, e.currentTarget); }
      });
    });
  }

  // ---- sound ----
  // A single word is played from a recording of a person (see pronounce.js). The computer voice is for
  // sentences, and for words nobody has recorded.

  const audible = new Audio();
  let context = null;
  let source = null;
  let turn = 0; // a newer request silences an older one still on its way
  let voiceName = '';
  const setVoice = (name) => { voiceName = name || ''; };

  // English voices, the most natural first.
  function voices() {
    const rank = (v) => (/natural|neural/i.test(v.name) ? 8 : 0) + (/google (us|uk) english/i.test(v.name) ? 4 : 0) + (/en[-_]us/i.test(v.lang) ? 1 : 0);
    return speechSynthesis.getVoices().filter((v) => /^en\b|^en[-_]/i.test(v.lang)).sort((a, b) => rank(b) - rank(a));
  }

  function hush() {
    speechSynthesis.cancel();
    audible.pause();
    try { source?.stop(); } catch { /* already over */ }
  }

  async function play(data, rate, mine) {
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0));
    try {
      // A media element keeps the pitch when slowed down.
      URL.revokeObjectURL(audible.src);
      audible.src = URL.createObjectURL(new Blob([bytes], { type: data.slice(5, data.indexOf(';')) }));
      audible.playbackRate = rate;
      await audible.play();
    } catch {
      if (mine !== turn) return; // stopped for a newer word, not refused
      // A page may refuse the element; decoded sound is not subject to that.
      context ||= new AudioContext();
      await context.resume();
      const buffer = await context.decodeAudioData(bytes.buffer);
      if (mine !== turn) return;
      source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      source.connect(context.destination);
      source.start();
    }
  }

  async function speak(text, rate = 0.95) {
    const mine = ++turn;
    hush();
    if (/^\p{L}[\p{L}'’-]{0,39}$/u.test(text)) {
      try {
        const found = await send({ type: 'pronounce', word: text });
        if (mine !== turn) return;
        if (found.audio) return await play(found.audio, rate < 0.8 ? 0.75 : 1, mine);
      } catch (e) {
        console.warn('WordTrail recording', e);
      }
      if (mine !== turn) return;
    }
    const utterance = Object.assign(new SpeechSynthesisUtterance(text), { lang: 'en-US', rate });
    const voice = voices().find((v) => v.name === voiceName) || voices()[0];
    if (voice) utterance.voice = voice;
    speechSynthesis.speak(utterance);
  }

  // A shadow root keeps our styles and YouTube's apart, and keeps typing away from YouTube's shortcuts.
  const roots = new WeakMap(); // host -> its root: a closed one cannot be asked for from outside
  function shadow(id, ...sheets) {
    const host = el('div', { id });
    // On a page of someone else's (WT.css is handed in there) the root is closed, so the page cannot read the learner's words,
    // and the styles come as text: the page is given no address of ours to load.
    const root = host.attachShadow({ mode: WT.css ? 'closed' : 'open' });
    for (const sheet of ['theme', ...sheets]) {
      root.append(WT.css ? el('style', { textContent: WT.css[sheet] }) : el('link', { rel: 'stylesheet', href: chrome.runtime.getURL(`css/${sheet}.css`) }));
    }
    for (const type of ['keydown', 'keyup', 'keypress', 'click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'wheel', 'contextmenu']) {
      host.addEventListener(type, (e) => e.stopPropagation());
    }
    roots.set(host, root);
    return { host, root };
  }
  // What really has the keyboard, when an event only names one of our hosts.
  const inside = (node) => { while (roots.get(node)?.activeElement) node = roots.get(node).activeElement; return node; };

  // Each theme: its hue, the hue for "new to you", and how strong the colour is (1 is the soft one).
  // css/theme.css turns them into every colour.
  const THEMES = {
    sage: [170, 85], ocean: [245, 80], lavender: [300, 75], rose: [5, 80], sand: [70, 190],
    blue: [257, 80, 2.4], indigo: [285, 85, 2.3], teal: [200, 75, 1.4], berry: [350, 85, 2.1], tangerine: [52, 250, 2], graphite: [260, 85, .2]
  };

  // Set once on the page; the shadow roots inherit it.
  function paint(name) {
    const [hue, hint, strength = 1] = THEMES[name] || THEMES.sage;
    let style = document.getElementById('wordtrail-theme');
    if (!style) (document.head || document.documentElement).append(style = el('style', { id: 'wordtrail-theme' }));
    const css = `html { --wt-h: ${hue}; --wt-hint: ${hint}; --wt-c: ${strength}; }`;
    if (style.textContent !== css) style.textContent = css;
  }

  const swatches = (chosen, pick) => el('div', { className: 'swatches', role: 'group', 'aria-label': WT.t('theme') }, Object.entries(THEMES).map(([name, [hue, , strength = 1]]) => {
    const label = WT.t(`th_${name}`);
    const swatch = el('button', { type: 'button', title: label, 'aria-label': label, 'aria-pressed': String(chosen === name), 'data-theme': name, onclick: () => pick(name) });
    swatch.style.background = `oklch(68% ${Math.min(.085 * strength, .17).toFixed(3)} ${hue})`;
    return swatch;
  }));

  // 'auto' follows whatever is around: the system, or YouTube.
  const isDark = (appearance, auto) => appearance === 'dark' || (appearance !== 'light' && auto);

  // What the learner has tried or been shown, for the "discover" list on the home page. Said once a page.
  const told = new Set();
  function found(key) {
    if (told.has(key)) return;
    told.add(key);
    send({ type: 'found', key }).catch(() => told.delete(key));
  }

  Object.assign(WT, { found, el, icon, iconButton, send, words, speak, voices, setVoice, shadow, inside, paint, swatches, isDark, THEMES });
})();
