# Levels and first-run plan

**Status: shipped in 1.6.0**, except the hands-on "try it yourself" screen, which was postponed. The rest of this document is the plan as it was written.

## Goal

Learners should make real progress: know their level, learn the words they do not know, and see how far they have come.

## Where things stood

- The level choice was hidden in Settings, and the default was B1.
- The level was only sent to the AI. Without an AI key, any word outside a small list of common words was marked as new, whether the learner was A1 or C1.
- The welcome page was four lines long.

## Sources

| Source | What it gives | Licence |
| --- | --- | --- |
| [CEFR-J Vocabulary Profile 1.5](https://github.com/openlanguageprofiles/olp-en-cefrj) | Words from A1 to B2 | Free for research and commercial use with attribution |
| [Octanove C1/C2](https://github.com/openlanguageprofiles/olp-en-cefrj) | C1 and C2 words | CC BY-SA 4.0 (modified data must be shared under the same licence) |
| [NGSL](https://www.newgeneralservicelist.com/) | Frequency order (fallback) | CC BY-SA 4.0 |
| Oxford 3000/5000 | Well-known lists | **Not used:** no explicit permission to redistribute them was found |

Required CEFR-J attribution: "The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies."

## 1. New words according to your level

- A small file inside the extension maps each word to a level. It works without AI and offline.
- Order of rules: words marked "I know it" are never highlighted; words being learnt always are; any other word is highlighted if it is above your level.
- Still at most two words per sentence, preferring those closest to your level (the next step, not the hardest word).
- Inflections (went → go) need a small table. Names are left alone.

## 2. First run (about three minutes, skippable)

1. **Try it yourself:** a sample sentence. Click a word, save it, review it. That is the whole explanation.
2. **Explanation language:** Arabic, or English only.
3. **Your level:** either choose it (A1 to C2, each with an example sentence) or take a **two-minute test**.
4. **Daily goal.**
5. Open a video.

**The test:** "Do you know what this word means?" for about 40 words across all levels, mixed with invented words to detect guessing. It is a rough estimate of the words you recognise in writing, not of listening, and not a certified test. The result can be changed.

## 3. "My level" page

- For each level: how many of its words you know, and what comes next.
- "Add 10 words from my level" to the flashcards. When one of them turns up in a video, the card takes its sentence and sound.
- When you know a large share of a level, suggest moving up, and offer a new test every month.

## 4. Is this video right for me?

The share of words in the video that you know: 95% or more is suitable, 90–95% is a stretch, below 90% is hard. These figures are approximate and rest on listening-comprehension research on short passages (van Zeeland & Schmitt: 95% is usually enough, 98% is more comfortable).

Reference: [How much vocabulary is needed to use English?](https://www.cambridge.org/core/journals/language-teaching/article/how-much-vocabulary-is-needed-to-use-english-replication-of-van-zeeland-schmitt-2012-nation-2006-and-cobb-2007/1D217A56A2E0056E67802A6A8360FDDE)

## Order of work

1. Level data, and highlighting words by level.
2. First run and the test.
3. The "My level" page.
4. Video suitability.

## Downloaded files

All files and their licence details are listed in `data/sources/README.md`. The first two, from `openlanguageprofiles/olp-en-cefrj`:

- `cefrj-vocabulary-profile-1.5.csv` (about 230 KB)
- `octanove-vocabulary-profile-c1c2-1.0.csv` (about 46 KB)
