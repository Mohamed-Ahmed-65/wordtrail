// Everything the day card can show about one day, gathered from what is stored. No page is needed, so it can be tested.
import * as store from './words.js';
import { habit } from './habit.js';
import { showKey } from './media.js';

export const minutesOf = (seconds) => (seconds ? Math.max(1, Math.round(seconds / 60)) : 0);

const noon = (date, offset = 0) => {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};
const onDay = (time, key) => store.today(new Date(time)) === key;

// "S1 E1–E3, E5 · S2 E1": episodes that follow each other are written as one run.
export function episodeRuns(episodes) {
  const seasons = new Map();
  for (const { season, episode } of episodes) {
    if (!seasons.has(season)) seasons.set(season, new Set());
    seasons.get(season).add(episode);
  }
  return [...seasons].sort(([a], [b]) => a - b).map(([season, set]) => {
    const numbers = [...set].sort((a, b) => a - b);
    const runs = [];
    for (const n of numbers) {
      if (runs.length && n === runs.at(-1)[1] + 1) runs.at(-1)[1] = n;
      else runs.push([n, n]);
    }
    return `S${season} ${runs.map(([from, to]) => (from === to ? `E${from}` : `E${from}–E${to}`)).join(', ')}`;
  }).join(' · ');
}

// Videos and films stay one each; the episodes of a series become one entry.
function watchedOf(videos) {
  const list = [];
  const shows = new Map();
  for (const video of videos) {
    const media = video.media;
    if (media?.kind === 'episode') {
      const key = showKey(media);
      let show = shows.get(key);
      if (!show) {
        show = { id: `w:${key}`, kind: 'series', title: video.title, seconds: 0, episodes: [], picture: { id: video.id, poster: media.poster } };
        shows.set(key, show);
        list.push(show);
      }
      show.seconds += video.seconds;
      show.episodes.push(media);
    } else if (video.from) {
      list.push({ id: `w:${video.id}`, kind: 'film', title: video.title, channel: '', seconds: video.seconds, picture: null });
    } else if (video.manual) {
      list.push({ id: `w:${video.id}`, kind: 'study', how: video.manual.kind, title: video.title, channel: '', seconds: video.seconds, picture: video.manual.poster ? { id: video.id, poster: video.manual.poster } : null });
    } else {
      list.push({ id: `w:${video.id}`, kind: media ? 'film' : 'video', title: video.title, channel: video.channel || '', seconds: video.seconds, picture: { id: video.id, ...(media ? { poster: media.poster } : {}) } });
    }
  }
  return list.sort((a, b) => b.seconds - a.seconds).map(({ episodes, seconds, ...item }) => ({
    ...item, minutes: minutesOf(seconds), seconds, ...(episodes ? { runs: episodeRuns(episodes), count: episodes.length } : {})
  }));
}

// `day` is what the history knows of one day (history.js: dayData); `data` is everything stored.
export function cardData(day, data) {
  const { days, log = [], focus, prefs } = data;
  const watched = watchedOf(day.videos);
  const sum = (kind) => watched.filter((w) => w.kind === kind).reduce((total, w) => total + w.seconds, 0);
  const split = { video: minutesOf(sum('video') + (day.unlisted || 0)), film: minutesOf(sum('film')), series: minutesOf(sum('series')), study: minutesOf(sum('study')) };

  const answers = log.filter((entry) => onDay(entry.t, day.key));
  const tenses = new Map();
  for (const item of focus?.items || []) {
    if (!onDay(item.at, day.key)) continue;
    const tense = tenses.get(item.tense) || { name: item.tense, right: 0, total: 0 };
    tense.total++;
    if (item.right) tense.right++;
    tenses.set(item.tense, tense);
  }

  return {
    key: day.key,
    date: day.date,
    minutes: minutesOf(day.seconds),
    goal: prefs.goal,
    streak: store.streak(days, day.date),
    habit: Math.round(habit(days, prefs.goal, day.date).strength * 100),
    split,
    watched,
    words: day.saved.filter((w) => !w.chunk).map((w) => ({ id: `v:${w.word}`, word: w.word, video: w.url?.match(/[?&#]v=([\w-]+)/)?.[1] || '', // the video it was met in
       meaning: w.card?.meaning || '', definition: w.card?.definition || '' })),
    sentences: day.saved.filter((w) => w.chunk).map((w) => ({ id: `s:${w.word}`, sentence: w.word, translation: w.translation || '' })),
    reviews: {
      count: day.reviewed,
      remembered: answers.length ? Math.round((100 * answers.filter((entry) => entry.rating > 1).length) / answers.length) : null
    },
    tenses: [...tenses.values()].sort((a, b) => b.total - a.total),
    week: Array.from({ length: 7 }, (_, i) => {
      const date = noon(day.date, i - 6);
      const key = store.today(date);
      return { date, minutes: minutesOf(days[key]?.watched || 0), current: key === day.key };
    })
  };
}
