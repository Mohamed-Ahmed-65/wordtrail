# WordTrail

تعلّم الإنجليزي من فيديوهات يوتيوب اللي بتحبها.

A Chrome extension for Arabic speakers learning English while they watch YouTube: tap a word, understand it from its sentence, keep it, and meet it again in spaced review.

**Status:** in development. Not published in any store, and not yet fully tried on real YouTube.

## What it does

- One clickable subtitle line inside the video, with an Arabic or English-only mode.
- A two-minute level test (CEFR). Words above your level are pointed out, and a level page shows the next words to learn.
- Word cards, phrase and sentence saving, pronunciation from the video's own audio, part repeat.
- Transcript and practice beside the video.
- Tense focus: pick up to two tenses; their verbs are marked as they are said, and now and then the video stops to ask what the speaker meant, then shows the form. Missed sentences go to review.
- Films and series watched elsewhere: search, pick the film or the episodes, and their running time joins your day, with posters in the history. Series work with no key (TVmaze); films need a free key from TMDB or OMDb, entered on that page.
- FSRS flashcards (the algorithm Anki uses), with backup and export.
- History by day, a habit tracker and a shareable day card: everything watched, learnt and reviewed that day on one picture, as long as the day or in post, story and square sizes. Choose the sections and their order, leave single things out, add a title and a note, and pick its language.
- "Copy for Claude" everywhere: copies the word or sentence, its context and your level, ready to paste into the Claude app. No key needed.
- AI help with your own API key. No accounts and no server of ours.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. **Load unpacked** and choose the `wordtrail` folder.
3. Open a YouTube video with English captions.

## Tests

Node 22 or newer. The browser test also needs Chromium (`npx playwright install chromium`, or set `CHROMIUM_PATH`).

```
node tests/unit.mjs
node tests/providers.mjs
node tests/e2e.mjs
```

The browser test runs against a stand-in video page, not real YouTube.

## Privacy

Words, history and settings, including your API key, stay in the browser's local storage. Text from a video is sent to the AI provider you choose, only when you set one up. Video thumbnails are loaded from `i.ytimg.com`. When you play a single word, that word is looked up on Wiktionary for a recording. What you type on the films and series page is sent to TMDB, TVmaze or OMDb to search.

## Credits

- Word levels: CEFR-J (Tono Laboratory, TUFS), Octanove (CC BY-SA 4.0) and the NGSL lists (CC BY-SA 4.0). See [data/sources](data/sources/README.md).
- Word recordings: contributors to Wiktionary and Wikimedia Commons, under their CC licences.
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT, licence in `wordtrail/vendor/`).
- Film and series data and posters: [TMDB](https://www.themoviedb.org/), [TVmaze](https://www.tvmaze.com/) (CC BY-SA 4.0) and [OMDb](https://www.omdbapi.com/) (CC BY-NC 4.0). This product uses the TMDB API but is not endorsed or certified by TMDB.
- Habit strength uses the smoothing formula of [Loop Habit Tracker](https://github.com/iSoron/uhabits). The code here is our own.

## Licence

Not chosen yet. Until one is added, all rights are reserved.
