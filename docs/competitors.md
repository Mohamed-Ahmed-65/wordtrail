# WordTrail compared with other tools (January 2027)

Seven research agents looked at Language Reactor, Trancy, Linglass, Readlang, Immersive Translate (with Google Translate, DeepL and Reverso), LanguageTool and Grammarly, and open-source alternatives (asbplayer, EasySubs, Yomitan, Lute and Read Frog).

**Limits of this research:** the agents read product pages, help pages and some user reviews. No tool was installed or tried, and some statements come from summaries. Features listed as missing from WordTrail were checked against the code, not by running it. Prices and limits may change.

## First batch (small effort, high value)

All four are implemented in 1.18.0.

| # | Feature | Why it helps | Seen in |
|---|---|---|---|
| 1 | **Listen first:** blur the English line until asked, in the transcript too | Hear before reading | Trancy, Language Reactor |
| 2 | **Type the answer** on gap and listening cards | Recall and spelling beat self-grading | Trancy, Readlang, Language Reactor |
| 3 | **New cards by usefulness and frequency** instead of newest first | Useful older words are not buried | Readlang |
| 4 | **Edit the meaning or add your own note** | A wrong saved meaning gets memorised wrong | Readlang, Language Reactor |

## Later

| # | Feature | Note | Seen in |
|---|---|---|---|
| 5 | Right-click a word on any web page to see its meaning and save it | Needs the `contextMenus` permission | Immersive, Linglass, Readlang, Read Frog |
| 6 | A frame from the video on the card | Will not work on protected video | Linglass, EasySubs |
| 7 | Import a list of words you already know | Better comprehension estimates and hints | Language Reactor, EasySubs |
| 8 | Highlight your saved phrases in later videos | Meet them in a new context | Readlang |
| 9 | English and Arabic examples from [Tatoeba](https://tatoeba.org) | Free (CC BY 2.0 FR); the word is sent to an outside service | Idea from Reverso |

## Needs a trial first

- **Grammar checking without a key** on the Writing page using [Harper](https://github.com/Automattic/harper) (Apache-2.0). It adds about 20 MB to the extension. Try it first on 30–50 sentences with typical mistakes of Arabic learners; if it misses most article and tense errors, do not add it.
- **LanguageTool API:** not as a default, since its terms favour personal use and it sends the whole text to their server.

## Not planned

- Automatic captions for videos without them (Whisper or speech recognition): heavy or paid. Local browser recognition may be tried later.
- Netflix and other platforms: constant maintenance, and the largest complaint about Language Reactor.
- Accounts and sync: they need a server.
- An AI conversation partner.
- Full-page translation: Chrome already does it, and it encourages skipping the English.

## Complaints about other tools worth watching

- YouTube's automatic translation disappears before the speaker finishes (Language Reactor): worth testing here.
- Poor sentence splitting and long lines (Trancy).
- Saved words disappearing (one report about EasySubs).
- Daily limits, upgrade pop-ups and forced sign-in (several tools).

## As an open-source project

- **Publishing on the Chrome Web Store:** manual installation is probably the biggest obstacle (an estimate, not measured). It needs a developer account with a one-time fee, and a privacy policy.
- A `CONTRIBUTING.md` file and issue templates.
- Run the tests on every pull request, not only on releases.
