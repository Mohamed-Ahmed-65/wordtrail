// A pasted link to a song or a video, from whatever site: its name, its picture and how long it runs,
// read from what the page itself publishes. Used by the extension page only.

const LONGEST = 3_000_000; // characters of a page worth looking through

export function webAddress(text) {
  const typed = String(text || '').trim();
  if (!typed || /\s/.test(typed)) return null;
  try {
    const url = new URL(/^https?:/i.test(typed) ? typed : `https://${typed}`);
    url.protocol = 'https:';
    return url.hostname.includes('.') && !url.username && url.href.length <= 500 ? url : null;
  } catch {
    return null;
  }
}

const youtubeId = (url) => {
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const id = host === 'youtu.be' ? url.pathname.slice(1)
    : host === 'youtube.com' ? url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1]
      : '';
  return /^[\w-]{11}$/.test(id || '') ? id : '';
};
const spotifyItem = (url) => (url.hostname === 'open.spotify.com' ? url.pathname.match(/\/(track|episode)\/(\w+)/) : null);
const vimeo = (url) => /^(www\.)?vimeo\.com$/.test(url.hostname) && /^\/\d+/.test(url.pathname);

// The sites to be allowed before this address can be read (YouTube already is). The browser only asks
// from a button press, so this has to be known without waiting for anything.
export function originsFor(url) {
  if (youtubeId(url)) return [];
  const bare = url.hostname.replace(/^www\./, '');
  const hosts = new Set([url.hostname, bare]);
  if (bare.split('.').length === 2) hosts.add(`www.${bare}`); // many send one on to the other
  if (bare === 'on.soundcloud.com') ['soundcloud.com', 'www.soundcloud.com'].forEach((h) => hosts.add(h));
  return [...hosts].map((host) => `https://${host}/*`);
}

async function fetched(address) {
  const response = await fetch(address, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
  // A link straight to a file would otherwise be downloaded whole just to be looked at.
  if (!response.ok || !/html|json|xml/i.test(response.headers.get('content-type') || '')) {
    response.body?.cancel();
    throw new Error(`${response.status}`);
  }
  return response;
}
const page = async (address) => (await (await fetched(address)).text()).slice(0, LONGEST);
const json = async (address) => (await fetched(address)).json();

// "213", "PT3M34S" or "PT00H03M33S", as seconds.
function lengthOf(value) {
  const s = String(value ?? '').trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
  const iso = s.match(/^P(?:0D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  return iso ? Math.round((Number(iso[1]) || 0) * 3600 + (Number(iso[2]) || 0) * 60 + (Number(iso[3]) || 0)) : 0;
}

function facts(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'); // nothing in it runs or loads
  const meta = (...names) => {
    for (const name of names) {
      const value = doc.querySelector(`meta[property="${name}"], meta[name="${name}"], meta[itemprop="${name}"]`)?.getAttribute('content');
      if (value) return value;
    }
    return '';
  };
  const seconds = ['music:duration', 'music:song:duration', 'video:duration', 'og:video:duration', 'duration'].map((name) => lengthOf(meta(name))).find(Boolean)
    || lengthOf(html.match(/"duration"\s*:\s*"(PT[\dHMS.]+)"/i)?.[1])
    || lengthOf(html.match(/"lengthSeconds"\s*:\s*"(\d+)"/)?.[1]);
  return { title: meta('og:title', 'twitter:title') || doc.title, picture: meta('og:image', 'og:image:url', 'twitter:image'), seconds };
}

const unquote = (text) => { try { return JSON.parse(`"${text}"`); } catch { return text; } };

async function read(url) {
  const video = youtubeId(url);
  if (video) {
    const found = facts(await page(`https://www.youtube.com/watch?v=${video}`));
    return { ...found, title: found.title.replace(/ - YouTube$/, ''), picture: found.picture || `https://i.ytimg.com/vi/${video}/mqdefault.jpg` };
  }
  const song = spotifyItem(url);
  if (song) {
    // Spotify's own page says nothing: the name and picture come from its embed service, the length from its player.
    const address = `https://open.spotify.com/${song[1]}/${song[2]}`;
    const [about, player] = await Promise.all([
      json(`https://open.spotify.com/oembed?url=${encodeURIComponent(address)}`),
      page(`https://open.spotify.com/embed/${song[1]}/${song[2]}`).catch(() => '')
    ]);
    const artist = player.match(/"artists":\[\{"name":"((?:[^"\\]|\\.)*)"/)?.[1];
    return {
      title: [about.title, artist && unquote(artist)].filter(Boolean).join(' - '),
      picture: about.thumbnail_url || '',
      seconds: Math.round(Number(player.match(/"duration":(\d+)/)?.[1] || 0) / 1000)
    };
  }
  if (vimeo(url)) {
    const about = await json(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url.href)}`);
    return { title: about.title, picture: about.thumbnail_url, seconds: lengthOf(about.duration) };
  }
  const response = await fetched(url.href);
  const found = facts((await response.text()).slice(0, LONGEST));
  // Anghami shows every visitor its own name and logo instead of the song.
  if (/(^|\.)anghami\.com$/.test(url.hostname) && !found.seconds) return {};
  if (found.picture) {
    try { found.picture = new URL(found.picture, response.url).href; } catch { found.picture = ''; }
  }
  return found;
}

export async function readLink(url) {
  const found = await read(url);
  const picture = String(found.picture || '').replace(/^http:/, 'https:');
  const link = {
    url: url.href,
    title: String(found.title || '').trim().slice(0, 100),
    picture: picture.startsWith('https://') && picture.length <= 1000 ? picture : '',
    seconds: Math.min(36000, found.seconds || 0)
  };
  if (!link.title && !link.picture && !link.seconds) throw new Error('nothing to read');
  return link;
}
