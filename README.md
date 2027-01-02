# WordTrail

**Learn English from the YouTube videos you already enjoy.**

WordTrail is a free, open-source Chrome extension for Arabic speakers learning English. Click any word in the subtitles, understand it in its sentence, save it, and meet it again in review. There is no account and no server. AI explanations are optional and use your own key.

> **Project status:** in active development and not yet on the Chrome Web Store. The automated tests run against a demo video page, so something may behave differently on real YouTube. If it does, please [open an issue](https://github.com/Mohamed-Ahmed-65/wordtrail/issues).

<img src="docs/screenshots/01-watch.png" width="100%" alt="Subtitles on the video with the transcript beside it">

<sub>Screenshots come from a demo page with example data, not from real YouTube or a real account. The interface is available in English and Arabic.</sub>

**Contents:** [Features](#features) · [Installation](#installation) · [Getting started](#getting-started) · [Keyboard shortcuts](#keyboard-shortcuts) · [AI key](#ai-key-optional) · [Films and other sites](#films-and-other-sites) · [Updating](#updating) · [Privacy](#privacy) · [Development](#development)

## Features

### While you watch

- **Subtitles on the video.** Every word is clickable, with an Arabic translation underneath or English only.
- **Subtitles where you want them.** Drag them anywhere over the picture, for example away from burned-in captions. Double-click to put them back.
- **In time with the voice.** Each word lights up as it is said. Hand-written captions are aligned with YouTube's automatic ones when both exist.
- **Word card.** The meaning in this sentence, the level, and pronunciation from the video itself, slowed down, or from a dictionary. Save the word, a phrase or the whole sentence.
- **Explanations without AI.** Definitions, word forms, examples and synonyms from Wiktionary. With a key you can also ask the AI about any part of a sentence you select.
- **Your own notes.** Write how you understood a word as you save it. The note comes back in review and in your word list.
- **Common phrases highlighted.** Expressions such as *look forward to* and *pick up* are marked as one piece, with level and meaning.
- **EarCatch.** A listening game on the video: choices appear, the line is spoken, the video stops and you pick what you heard. Four levels, up to typing the word yourself.
- **Shadowing.** Hear a line, say it with the speaker, then say it without the text, and compare your timing with theirs. Your recording stays on your device and is not saved.
- **Listen first.** Optionally keep the English line blurred until you point at it.
- **Transcript.** Search it, and click any sentence to jump there.
- **Tense focus.** Pick one or two tenses and see their verbs as they are spoken. The video sometimes pauses to ask what the speaker meant.
- **Practice from the same video.** Fill in the gap, dictation and repetition, plus comprehension questions and a summary (these two need an AI key).
- **Placement test.** Two minutes, A1 to C2. Words above your level are marked automatically.

<p align="center">
<img src="docs/screenshots/02-word-card.png" width="49%" alt="The word card">
<img src="docs/screenshots/03-tense-focus.png" width="49%" alt="Tense focus marking a present simple verb">
</p>

### After you watch

- **Flashcards** scheduled by FSRS, the algorithm Anki uses, with the word's sound taken from the video where you met it. Flip, swipe or use the keyboard (`Space`, `1`–`4`, `S`, `F`, `E`, `A`), type your answer to see where it went wrong, and edit the meaning or add a note.
- **My words.** Grouped by level and phrases, or by the day you saved them, with the explanation beside the list. Search, quiz yourself, export to CSV or Anki, and back up.
- **Writing.** Write a sentence and get a hint or a correction (needs an AI key).

<p align="center">
<img src="docs/screenshots/08-review.png" width="49%" alt="Review">
<img src="docs/screenshots/09-words.png" width="49%" alt="My words">
</p>

### Your day and your habit

- **A daily goal** from 5 to 120 minutes, a streak, and habit strength.
- **YouTube time is counted for you.** Anything else you can add by hand or with a timer. Videos in Arabic are not counted.
- **Films and series** you watched count towards the day, with their posters.
- **History** of what you watched and for how long, day by day.
- **A tour and a checklist.** A short guided tour of the app and the video, and a *Discover WordTrail* list that ticks itself as you try each feature.

<p align="center">
<img src="docs/screenshots/04-home.png" width="49%" alt="Home">
<img src="docs/screenshots/05-add-time.png" width="49%" alt="Add time">
</p>
<p align="center">
<img src="docs/screenshots/06-history.png" width="49%" alt="History and habit">
<img src="docs/screenshots/10-home-dark.png" width="49%" alt="Dark mode">
</p>

### Day card

Your day as one picture to save, copy or share. Choose from 7 styles (magazine, glass, night, trail, receipt, bento, poster) and preview each with your own day. Pick the size (full, post, story, square), light or dark, Arabic or English and any colour, reorder or remove sections, or put a photo of your own behind the card. The photo stays on your device. Images are exported at 2160 pixels wide.

<img src="docs/screenshots/card-looks.png" width="100%" alt="The seven day card styles">

<img src="docs/screenshots/07-day-card.png" width="100%" alt="Day card options">

**Copy for Claude**, found in several places, copies the word, its sentence and your level so you can paste them into the Claude app without any key.

## Installation

WordTrail needs Chrome on a computer. It does not run on phones.

1. Download `wordtrail-….zip` from **Assets** on the [latest release](https://github.com/Mohamed-Ahmed-65/wordtrail/releases/latest).
2. Unzip it somewhere permanent. The extension runs from this folder, so do not delete it.
3. Open `chrome://extensions`.
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and choose the **`wordtrail`** folder inside the unzipped files.
6. Open an English YouTube video with captions (the CC mark). Refresh the page if it was already open.

## Getting started

1. Click the WordTrail icon, choose **Open WordTrail**, and take the **level test**.
2. In **Settings**, choose your language and the interface language, and set your daily goal on **History**.
3. Open a video, click a word you do not know and save it. Click the word again to close the card. To save part of a sentence with its sound, use **Save part of it** on the card, or drag across the words.
4. Open **Review**. The word comes back when it is due.

## Keyboard shortcuts

These work on YouTube, including with an Arabic keyboard layout.

| Key | Action |
| :---: | --- |
| `A` / `D` | Previous / next sentence |
| `S` | Replay the sentence |
| `R` | Repeat the sentence, or stop repeating |
| `B` | Save the sentence |
| `Q` | Study mode |
| `W` | Translation: hidden, on hover, or always |
| `E` | Transcript beside the video |
| `Esc` | Close whatever is open |

## AI key (optional)

Subtitles, translation, saving and review all work without a key. A key only adds **AI meanings and explanations** inside the extension.

1. Get an API key from [Anthropic (Claude)](https://console.anthropic.com/), [OpenAI](https://platform.openai.com/api-keys), [Google Gemini](https://aistudio.google.com/apikey) or [OpenRouter](https://openrouter.ai/keys).
2. Open WordTrail, then **Settings**.
3. Under **Your AI**, choose the provider, paste the key, pick a model (**Load models** lists them) and click **Save and test**.

Your provider may charge for each request. Choose **Other** to use any OpenAI-compatible server, such as a model running on your own computer.

**Your key is stored only in your browser. Do not share it or put it in any file in this project.**

## Films and other sites

**A film from your computer:** click the WordTrail icon, choose **Play a film from your computer**, and drop in the film and its English subtitle file (plus the Arabic one if you have it). The files stay on your computer.

**A video on any website:** open the page, click the icon and choose **Use on this page's video**. English captions are used automatically when the video has them; otherwise choose a subtitle file.

**Timing:** if a subtitle file runs ahead of or behind the voices, WordTrail listens to the audio and corrects it after about a minute of speech, and you can undo that. The **Timing** button also lets you nudge it by hand or click the line you are hearing.

Limitations:

- MP4 and WebM work best. Some MKV files play without sound.
- Protected video (such as Netflix) and some sites do not allow their audio to be read: saving works without sound, and timing is manual.
- A video inside a frame from another site cannot be reached.
- Outside YouTube, the extension does nothing until you click its button.

## Logging other study time

Click **Add time** on **Home**, in **History** or from the extension icon, choose what you did, how long and when, and add it.

For a song or video elsewhere, paste its link and click **Get** to fetch the picture and length, then say how much of it you heard. Chrome asks for permission the first time for each site. You can also **start a timer**: it keeps running if you close the page, and you review the time before it is added.

## Films and series data (optional)

Series work without a key (TVmaze). For films you need a free key from [TMDB](https://www.themoviedb.org/settings/api) or [OMDb](https://www.omdbapi.com/apikey.aspx), entered under **Data sources** on the **Films & series** page.

## Updating

**Windows** (version 1.18.0 or later): double-click **`update.cmd`** inside the `wordtrail` folder, then open the extension, click **Reload the extension** and refresh YouTube.

**Other systems, or updating from 1.17.0 or earlier:** download the ZIP from the [latest release](https://github.com/Mohamed-Ahmed-65/wordtrail/releases/latest), copy the contents of its `wordtrail` folder **over your existing folder**, and click ↻ on `chrome://extensions`.

WordTrail tells you when a new release is out; you can turn that off in **Settings**.

> **Keep your data:** do not move the extension to another folder (Chrome treats it as a new, empty extension) and do not remove it (that deletes your data). Take a backup from **My words** before updating; it does not contain your keys. To move **everything** to another computer, use **Back up everything, with keys** under **Settings → Your data**, and never share that file. Load it with the normal **Restore** button.

## Privacy

There is no account and no WordTrail server. Your words, history and settings are stored in your browser. This is what leaves your device:

- Text from the video goes to your AI provider, **only if** you add a key.
- A word you play from a dictionary is looked up on Wiktionary for a recording.
- A word you look up (also when you save it) is sent to [freedictionaryapi.com](https://freedictionaryapi.com), or to [dictionaryapi.dev](https://dictionaryapi.dev) if that does not answer. You can turn this off in **Settings**.
- At most twice a day, GitHub is asked whether there is a new release. You can turn this off.
- Video thumbnails come from YouTube; film searches and posters from TMDB, TVmaze or OMDb.
- The repetition exercise uses the browser's speech recognition, which in Chrome may send your voice to Google while you practise. Shadowing recordings stay on your device.

## Development

Fork it and change what you like. There is no build step: edit a file and click ↻ on the extension.

| Path | Contents |
| --- | --- |
| `wordtrail/src/` | Everything shown on the video |
| `wordtrail/app.js` | The app pages |
| `wordtrail/src/i18n.js` | All Arabic and English text |
| `wordtrail/src/game.js` | The EarCatch game |
| `wordtrail/data/chunks.js` | The common phrases, one per line |
| `wordtrail/card-draw.js`, `card-more.js` | Day card drawing |
| `tests/` | Tests |
| `DESIGN.md` | The design and its rules |

The tests need Node 22 or newer. The browser tests also need Chromium (`npx playwright install chromium`), and the film test needs ffmpeg.

```
node tests/unit.mjs
node tests/providers.mjs
node tests/e2e.mjs
node tests/films.mjs
```

## Credits

- Word levels: CEFR-J (Tono Laboratory, TUFS), Octanove (CC BY-SA 4.0) and the NGSL lists (CC BY-SA 4.0). See [data/sources](data/sources/README.md).
- Word explanations: [Wiktionary](https://en.wiktionary.org/) (CC BY-SA 4.0) through [freedictionaryapi.com](https://freedictionaryapi.com) and [dictionaryapi.dev](https://dictionaryapi.dev).
- Common phrases: our own list in `wordtrail/data/chunks.js`. Its CEFR levels are estimates, not from a graded source.
- Word recordings: contributors to Wiktionary and Wikimedia Commons, under their CC licences.
- [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT, licence in `wordtrail/vendor/`).
- Film and series data and posters: [TMDB](https://www.themoviedb.org/), [TVmaze](https://www.tvmaze.com/) (CC BY-SA 4.0) and [OMDb](https://www.omdbapi.com/) (CC BY-NC 4.0). This product uses the TMDB API but is not endorsed or certified by TMDB.
- Habit strength uses the smoothing formula of [Loop Habit Tracker](https://github.com/iSoron/uhabits). The code here is our own.

## Licence

The code is released under the [MIT licence](LICENSE): use it, change it and share it. The word lists keep their own licences (see [data/sources](data/sources/README.md)); the generated data in `wordtrail/data/` is CC BY-SA 4.0.
