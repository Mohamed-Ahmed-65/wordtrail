// A page you switched WordTrail on for: finds its video and lays our own layer over it, without touching theirs.
(() => {
  const WT = globalThis.WT;
  const { files } = WT;
  const area = (v) => { const r = v.getBoundingClientRect(); return r.width * r.height; };
  const biggest = () => [...document.querySelectorAll('video')].sort((a, b) => area(b) - area(a))[0] || null;

  let video = biggest();
  const id = `p-${files.key(location.origin + location.pathname + location.search)}`;

  const box = document.createElement('div');
  box.id = 'wordtrail-box';
  box.style.cssText = 'position:fixed;margin:0;padding:0;border:0;pointer-events:none;z-index:2147483646;direction:ltr;text-align:start';

  // Over the picture wherever it goes. In full screen only what is inside the full-screen element is drawn.
  function place() {
    if (!box.isConnected && box.dataset.off) return;
    if (!video?.isConnected) video = biggest();
    const full = document.fullscreenElement;
    const home = full && full !== video && full.contains(video) ? full : document.body;
    if (box.parentNode !== home) home.append(box);
    const r = video?.getBoundingClientRect();
    box.style.display = r && r.width > 80 ? '' : 'none';
    if (r) Object.assign(box.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    requestAnimationFrame(place);
  }
  place();

  WT.site = {
    box,
    videoId: () => (video && !box.dataset.off ? id : ''),
    player: () => (video && !box.dataset.off ? box : null),
    video: () => (box.dataset.off ? null : video),
    title: () => document.title.trim().slice(0, 200) || location.hostname,
    kind: () => 'page',
    link: (time) => `${chrome.runtime.getURL('player.html')}#v=${id}&t=${Math.floor(time)}s`,
    column: () => null,
    off() { box.dataset.off = '1'; box.remove(); },
    on() { delete box.dataset.off; place(); }
  };
})();
