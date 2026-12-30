// Films and series: finding them, their posters and how long they run. Used by the extension page only.
// TMDB covers everything with a free key; TVmaze covers series with no key; OMDb is a spare for films.
import { today } from './words.js';

const TMDB = 'https://api.themoviedb.org/3';
const TMDB_IMAGES = 'https://image.tmdb.org/t/p/';
const TVMAZE = 'https://api.tvmaze.com';
const OMDB = 'https://www.omdbapi.com/';

export const SOURCES = [
  { id: 'tmdb', name: 'TMDB', needsKey: true, join: 'https://www.themoviedb.org/signup', get: 'https://www.themoviedb.org/settings/api', home: 'https://www.themoviedb.org/' },
  { id: 'tvmaze', name: 'TVmaze', needsKey: false, home: 'https://www.tvmaze.com/' },
  { id: 'omdb', name: 'OMDb', needsKey: true, get: 'https://www.omdbapi.com/apikey.aspx', home: 'https://www.omdbapi.com/' }
];

const fail = (code) => Object.assign(new Error(code), { code });

async function json(url, fetcher, headers) {
  let response;
  try { response = await fetcher(url, headers ? { headers } : undefined); } catch { throw fail('network'); }
  if (response.status === 401 || response.status === 403) throw fail('key');
  if (response.status === 429) throw fail('limit');
  // OMDb explains a refusal in the body, whatever the status.
  const body = await response.json().catch(() => null);
  if (!body) throw fail('network');
  if (!response.ok && !body.Response) throw fail('network');
  return body;
}

// The short key goes in the address; the long "read access token" goes in a header.
function tmdb(path, params, key, fetcher) {
  const token = key.startsWith('eyJ');
  const query = new URLSearchParams(token ? params : { ...params, api_key: key });
  return json(`${TMDB}${path}?${query}`, fetcher, token ? { Authorization: `Bearer ${key}` } : null);
}

async function omdb(params, key, fetcher) {
  const body = await json(`${OMDB}?${new URLSearchParams({ ...params, apikey: key })}`, fetcher);
  if (body.Response === 'False') {
    if (/api key/i.test(body.Error)) throw fail('key');
    if (/limit/i.test(body.Error)) throw fail('limit');
    return null;
  }
  return body;
}

const year = (date) => String(date || '').slice(0, 4);
const plain = (html) => String(html || '').replace(/<[^>]*>/g, '').trim();
const known = (value) => (value && value !== 'N/A' ? value : '');
export const minutesIn = (value) => Math.max(0, Math.round(parseInt(value, 10) || 0));

const fromTmdb = (kind) => (x) => ({
  source: 'tmdb', kind, id: String(x.id), title: x.title || x.name || '', year: year(x.release_date || x.first_air_date),
  poster: x.poster_path ? `${TMDB_IMAGES}w342${x.poster_path}` : '', overview: x.overview || ''
});

async function searchTmdb(query, kind, key, fetcher) {
  const path = kind === 'film' ? '/search/movie' : kind === 'series' ? '/search/tv' : '/search/multi';
  const body = await tmdb(path, { query, include_adult: 'false', language: 'en-US' }, key, fetcher);
  return (body.results || []).flatMap((x) => {
    const type = x.media_type || (kind === 'film' ? 'movie' : 'tv');
    return type === 'movie' || type === 'tv' ? [fromTmdb(type === 'movie' ? 'film' : 'series')(x)] : [];
  }).slice(0, 18);
}

async function searchTvmaze(query, fetcher) {
  const body = await json(`${TVMAZE}/search/shows?${new URLSearchParams({ q: query })}`, fetcher);
  return (Array.isArray(body) ? body : []).map(({ show: s }) => ({
    source: 'tvmaze', kind: 'series', id: String(s.id), title: s.name || '', year: year(s.premiered),
    poster: s.image?.medium || '', overview: plain(s.summary), runtime: s.averageRuntime || s.runtime || 0
  }));
}

async function searchOmdb(query, key, fetcher) {
  const body = await omdb({ s: query, type: 'movie' }, key, fetcher);
  return (body?.Search || []).map((x) => ({
    source: 'omdb', kind: 'film', id: x.imdbID, title: x.Title, year: year(x.Year), poster: known(x.Poster), overview: ''
  }));
}

// `kind` is 'all', 'film' or 'series'. Says what could not be searched, so the page can tell the learner.
export async function search(query, kind, keys, fetcher = fetch) {
  let problem = null;
  if (keys.tmdb) {
    try { return { results: await searchTmdb(query, kind, keys.tmdb, fetcher), needFilmKey: false, problem }; }
    catch (e) { problem = { source: 'tmdb', code: e.code }; } // fall back to the others
  }
  const asked = [
    kind !== 'film' && ['tvmaze', searchTvmaze(query, fetcher)],
    kind !== 'series' && keys.omdb && ['omdb', searchOmdb(query, keys.omdb, fetcher)]
  ].filter(Boolean);
  const answers = await Promise.allSettled(asked.map(([, promise]) => promise));
  answers.forEach((answer, i) => { if (answer.status === 'rejected') problem ||= { source: asked[i][0], code: answer.reason.code }; });
  return {
    results: answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : [])),
    needFilmKey: kind !== 'series' && !keys.omdb, problem
  };
}

const whole = new Map(); // TVmaze sends every episode of a show at once
async function mazeEpisodes(id, fetcher) {
  if (!whole.has(id)) {
    const body = await json(`${TVMAZE}/shows/${encodeURIComponent(id)}/episodes`, fetcher);
    whole.set(id, Array.isArray(body) ? body : []);
  }
  return whole.get(id);
}

const out = (date, now) => !date || date <= now; // not an episode that has yet to be shown
// The date where the learner is: by UTC an episode would appear hours late east of London.
const todayIso = () => today();

// What the list of results does not say: how long a film is, or which seasons a series has.
export async function details(item, keys, fetcher = fetch) {
  const id = encodeURIComponent(item.id);
  if (item.source === 'tvmaze') {
    const list = (await mazeEpisodes(item.id, fetcher)).filter((e) => out(e.airdate, todayIso()));
    return { overview: item.overview, seasons: [...new Set(list.map((e) => e.season))] };
  }
  if (item.source === 'omdb') {
    const body = await omdb({ i: item.id }, keys.omdb, fetcher);
    return { overview: known(body?.Plot), minutes: minutesIn(body?.Runtime) };
  }
  if (item.kind === 'film') {
    const body = await tmdb(`/movie/${id}`, { language: 'en-US' }, keys.tmdb, fetcher);
    return { overview: body.overview || item.overview, minutes: body.runtime || 0 };
  }
  const body = await tmdb(`/tv/${id}`, { language: 'en-US' }, keys.tmdb, fetcher);
  return {
    overview: body.overview || item.overview, runtime: body.episode_run_time?.[0] || body.last_episode_to_air?.runtime || 0,
    seasons: (body.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0 && out(s.air_date, todayIso())).map((s) => s.season_number)
  };
}

// The episodes of one season that have been shown, with their running times (0 when nobody knows).
export async function episodes(item, season, keys, runtime = 0, fetcher = fetch) {
  const usual = runtime || item.runtime || 0;
  if (item.source === 'tvmaze') {
    return (await mazeEpisodes(item.id, fetcher)).filter((e) => e.season === season && e.number && out(e.airdate, todayIso()))
      .map((e) => ({ season, number: e.number, name: e.name || '', minutes: e.runtime || usual }));
  }
  const body = await tmdb(`/tv/${encodeURIComponent(item.id)}/season/${Number(season)}`, { language: 'en-US' }, keys.tmdb, fetcher);
  return (body.episodes || []).filter((e) => out(e.air_date, todayIso()))
    .map((e) => ({ season, number: e.episode_number, name: e.name || '', minutes: e.runtime || usual }));
}

export async function testKey(source, key, fetcher = fetch) {
  if (source === 'tmdb') await tmdb('/authentication', {}, key, fetcher);
  else if (!(await omdb({ i: 'tt0111161' }, key, fetcher))) throw fail('key');
}

// ---- what was added, as a shelf ----

export const showKey = (item) => `${item.source}:${item.id}`;
export const later = (a, b) => (a.season - b.season) || (a.number - b.number);

// Every film and series in the history, the latest added first.
export function shelf(watch) {
  const all = new Map();
  for (const [date, entries] of Object.entries(watch || {})) {
    for (const [key, entry] of Object.entries(entries)) {
      const m = entry.media;
      if (!m) continue;
      const id = `${m.source}:${m.id}`;
      const item = all.get(id) || { source: m.source, id: m.id, kind: m.kind === 'film' ? 'film' : 'series', title: entry.title, poster: m.poster, seconds: 0, last: 0, seen: new Map(), furthest: null };
      item.seconds += entry.seconds;
      if ((entry.last || 0) >= item.last) Object.assign(item, { last: entry.last || 0, date, poster: m.poster || item.poster, title: entry.title });
      item.seen.set(key, date);
      if (m.kind === 'episode') {
        const at = { season: m.season, number: m.episode };
        if (!item.furthest || later(at, item.furthest) > 0) item.furthest = at;
      }
      all.set(id, item);
    }
  }
  return [...all.values()].sort((a, b) => b.last - a.last);
}

const LETTER = { tmdb: 't', tvmaze: 'z', omdb: 'o' };
// The name an entry is stored under, so that adding the same episode twice does not count it twice.
export const entryKey = (item, episode) => (episode
  ? `e-${LETTER[item.source]}-${item.id}-${episode.season}-${episode.number}`
  : `m-${LETTER[item.source]}-${item.id}`);
