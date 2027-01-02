// Tells the rest of WordTrail that the video here is a file of yours on our own page.
(() => {
  const WT = globalThis.WT;
  const film = { id: '', title: '' }; // filled by player.js when a file is opened
  const $ = (id) => document.getElementById(id);

  WT.site = {
    film,
    videoId: () => film.id,
    player: () => (film.id ? $('box') : null),
    video: () => (film.id ? $('video') : null),
    title: () => film.title,
    kind: () => 'file',
    link: (time) => `${chrome.runtime.getURL('player.html')}#v=${film.id}&t=${Math.floor(time)}s`,
    column: () => (document.fullscreenElement || $('main').hidden ? null : $('side'))
  };
})();
