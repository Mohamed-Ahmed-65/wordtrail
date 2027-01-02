// The small bar on a page you switched WordTrail on for: subtitles, timing, and switching off again.
(() => {
  const WT = globalThis.WT;
  const { el, send, t, files, app, site, film } = WT;
  const { state } = app;

  const { host, root } = WT.shadow('wordtrail-film', 'film');
  host.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483647;width:max-content;max-width:min(600px,calc(100vw - 32px))';
  const chip = el('button', { type: 'button', className: 'film-btn primary chip', textContent: 'WordTrail', hidden: true, onclick: () => fold(false) });
  root.append(film.bar, chip);
  const hide = el('button', { type: 'button', className: 'film-btn hide', onclick: () => fold(true) });
  const off = el('button', { type: 'button', className: 'film-btn off', onclick: () => turn(false) });
  film.extras.append(hide, off);

  function fold(yes) {
    film.bar.hidden = yes;
    chip.hidden = !yes;
  }

  let watching = 0;
  let running = false;
  const theirs = new Map(); // their subtitle track -> how it was before we hid it
  film.bar.addEventListener('chosen', () => clearInterval(watching)); // your file now, not the video's track
  function turn(on) {
    if (on && running) return fold(false);
    running = on;
    if (!on) {
      for (const [track, mode] of theirs) track.mode = mode;
      theirs.clear();
      film.stop();
      clearInterval(watching);
      site.off();
      host.remove();
      return;
    }
    site.on();
    (document.body || document.documentElement).append(host);
    fold(false);
    begin();
  }

  // The video's own subtitle tracks, when it has them. Players that stream load them a piece at a time.
  const cuesOf = (track) => files.tidy([...(track?.cues || [])].map((c) => ({ start: c.startTime, end: c.endTime, text: c.text || '' })));
  function tracks() {
    const video = site.video();
    const subs = [...(video?.textTracks || [])].filter((track) => track.kind === 'subtitles' || track.kind === 'captions');
    const english = subs.find((track) => /^en/i.test(track.language) || /english/i.test(track.label));
    const own = state.prefs?.native || 'ar';
    const other = subs.find((track) => track.language.startsWith(own));
    for (const track of [english, other]) {
      if (!track || theirs.has(track)) continue;
      theirs.set(track, track.mode);
      track.mode = 'hidden'; // ours is shown instead of theirs
    }
    return { english, other };
  }

  async function begin() {
    await film.start({ id: site.videoId(), video: site.video() });
    let count = 0;
    let tries = 0;
    const read = () => {
      const { english, other } = tracks();
      const cues = cuesOf(english);
      if (cues.length <= count) {
        if (!english && tries++ > 4) clearInterval(watching); // no track here: a file it is
        return;
      }
      count = cues.length;
      film.use({ english: cues, other: cuesOf(other) }, t('fmTrack'), { exact: true });
    };
    clearInterval(watching);
    watching = setInterval(read, 1500);
    read();
  }

  let started = false;
  app.on((what) => {
    if (what !== 'prefs' || !state.prefs) return;
    host.dir = WT.dir();
    host.classList.toggle('dark', WT.isDark(state.prefs.appearance, matchMedia('(prefers-color-scheme: dark)').matches));
    hide.textContent = t('fmHide');
    off.textContent = t('fmOff');
    if (started) return;
    started = true;
    turn(true);
  });

  send({ type: 'join' }).catch(() => {});
  WT.page = { turn };
})();
