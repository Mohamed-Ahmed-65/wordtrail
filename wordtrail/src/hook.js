// Runs in YouTube's own page. It only copies the caption files the player downloads, and lists the caption tracks.
(() => {
  let last = null;
  const post = (data) => window.postMessage(data, location.origin);
  const isCaption = (url) => String(url).includes('/api/timedtext');
  const keep = (url, body) => {
    if (!body) return;
    last = { source: 'wordtrail-captions', url: new URL(url, location.href).href, body };
    post(last);
  };

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (isCaption(url)) {
      this.addEventListener('load', () => {
        try { if (this.status === 200) keep(url, this.responseText); } catch { /* not a text response */ }
      });
    }
    return open.call(this, method, url, ...rest);
  };

  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || String(args[0]);
      if (isCaption(url) && response.ok) response.clone().text().then((body) => keep(url, body), () => {});
    } catch { /* never break the page */ }
    return response;
  };

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.data?.source !== 'wordtrail-ask') return;
    const player = document.querySelector('#movie_player');
    const info = player?.getPlayerResponse?.();
    post({
      source: 'wordtrail-tracks',
      video: info?.videoDetails?.videoId || '',
      title: info?.videoDetails?.title || '',
      channel: info?.videoDetails?.author || '',
      tracks: (info?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [])
        // YouTube answers with an empty file when a track that has a name is asked for without it.
        .map((t) => ({ lang: t.languageCode, kind: t.kind || '', name: new URL(t.baseUrl || '', location.origin).searchParams.get('name') || '' }))
    });
    if (last) post(last);
  });
})();
