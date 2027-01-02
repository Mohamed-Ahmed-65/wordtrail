---
name: WordTrail
description: Help on the sentence itself, inside the video.
themes:
  # hue, hint hue (OKLCH); every colour is a tone of these two, see wordtrail/css/theme.css
  sage: [170, 85]
  ocean: [245, 80]
  lavender: [300, 75]
  rose: [5, 80]
  sand: [70, 190]
  # a third number makes the accent stronger (1 when left out); backgrounds and writing stay quiet
  blue: [257, 80, 2.4]
  indigo: [285, 85, 2.3]
  teal: [200, 75, 1.4]
  berry: [350, 85, 2.1]
  tangerine: [52, 250, 2]
  graphite: [260, 85, 0.2]
typography:
  body:
    fontFamily: "Segoe UI, Noto Sans Arabic, system-ui, sans-serif"
    fontSize: "14px"
    lineHeight: 1.6
  subtitle:
    fontSize: "23px"
    fontWeight: 600
    lineHeight: 1.4
rounded:
  card: "24px"
  surface: "16px"
  pill: "999px"
---

# Design System: WordTrail

## Overview

The video is the screen. WordTrail shows one sentence, puts help on the words that need it and gets out of the way. Extension pages are calm and plain.

## Colors

After Material 3, kept soft. The learner picks one of five themes and Auto, Light or Dark. `primary` means "this is being said" or "press this"; `hint` means "new to you": word hints, underlines, progress-bar dots and the saved counter. Over video it is always white text on dark glass. Never write a hex colour in a stylesheet; use the tokens.

## Typography

One family for Latin and Arabic. Subtitle size scales with the player width and the learner's setting.

## Layout

Subtitle centred above the control bar, lower when YouTube hides it. The card sits above its word and covers the sentence only when it needs the room. Transcript and practice sit in the column beside the video; with no column (full screen, Shorts) they open as a sheet over the paused video. Some videos have captions burnt into the picture, so the box can be dragged anywhere on it (by its edge or the grip in its tools) and stays there; a double click puts it back, and near the top the card opens below the word.

## Elevation & Depth

Shadows only on what floats over the video: card, menu, sheet.

## Components

Material 3 shapes: pill buttons, segmented buttons in place of short dropdowns, underline tabs, switches, tonal selection for the current page and option. Pointing at a word shows a plain white chip with dark letters. Sticky actions at the foot of the card. Line icons drawn in `ui.js`.

## Home

Today comes first, in one panel: the goal ring, the cards due, reviewed and saved, then the actions (review, add time, today's card). Only one action is solid. The totals follow under "All time".

## Adding time

One small dialog: what, how long, when, one solid button. A timer is the quiet second choice; stopping it fills the form to be checked. What was added by hand shows its kind's icon instead of a thumbnail and has no link.

## History, habit and the day card

The history page reads top to bottom: the habit (today's ring, strength, stage, 90-day curve), the week, one day with its videos and their thumbnails, then the year; choosing a square in the year scrolls up to that day. Gold marks a goal that was reached. Entrances play when the page is opened, never on a live redraw. 

The day card is a report of one day drawn on a canvas, previewed exactly as it will be shared. Width 1080, and painted at twice that size when saved, copied or shared (posters are fetched in their large size). It comes in seven looks, shown as small pictures of the day itself, each with its own colour that any theme or any hue can replace (colours are still derived in oklch from a hue, never written as hex):

- **Magazine** (red, on cream paper): a heavy masthead, the picture across two thirds with a column of colour for the streak, an enormous figure, rules instead of panels, numbered rows, words in italic serif. Arabic stays in the plain family, bold at most.
- **Glass** (lime, over the photo): frosted panes, readings in columns, a bar for each thing's share of the time, the week as a line.
- **Night** (blue): a large light figure with a glowing ring, pills, tiles, the week as capsules filling up, light along the bottom.
- **Trail** (green): what was watched as stops on a dotted path that changes sides, each with the words met there, a flag at the end.
- **Receipt** (red, on a torn slip): monospaced, leaders to each figure, a total, a stamp once the goal is met, a barcode made of the date.
- **Bento** (violet): rounded tiles of different sizes, the picture one of them.
- **Poster** (violet): one huge figure, a band of colour edge to edge, the words as large as the line allows with every other one in outline.

A look that builds differently lives in `card-more.js`. A look may lead with another section (the poster's words follow the figure) until the reader moves one.

The picture behind is one's own photo (kept on the device), else the thumbnail of what took most of the day, or none; it can be black and white or tinted, moved up and down, dimmed and (on glass) blurred. `Full` is as long as the day and drops nothing; post, story and square keep their size, make the picture smaller first, then give every section a line and say how much more there is.

## Films and series

A search field, then posters. Choosing one moves its poster into place beside what can be picked; a bar stays at the foot with the total, the day and one button. The next episode is picked already, and the shelf offers it in one press. On adding, the poster flies to History (the longer moment, 620 ms). Where the data comes from, and each key, sits at the foot of the page.

## My level

One road from A1 to the target, a bar per level: quiet fill for levels already held, accent and gold for words learned and being learned above them. The test shows one word at a time with two equal choices and nothing else.

## The word card

Read top to bottom: the word; the ways of hearing it as one named group; its sentence; its meaning; two equal choices about the word (save, know); then the sentence's tools as one quiet row. The meaning's button is the only solid one.

## Levels, phrases and Arabic on request

Each CEFR level has one hue (`.lv`, in `theme.css`), the same on the video, in the word card and in the list; the level's name is always written on it. A common phrase is one tinted stretch with a line under it, never a second text. Arabic that was not asked for waits behind a blur (`.veil`) and clears on a press.

My words is grouped by level, with phrases and unlisted words in groups of their own. A row is one line; everything else is in the pane beside the list (a sheet from the bottom on a narrow window). Hovering previews, pressing keeps.

## EarCatch

The listening game owns the video only at the end of a sentence. Order is fixed: choices, the line, the hold, the answer, then the Arabic. Choices deal in 60 ms apart; a wrong one shakes and is struck through, and the line is said again. Score, streak and the keys 1 to 4 stay out of the sentence's way.

## Do's and Don'ts

- Do keep at most two hinted words in a sentence.
- Do let the learner guess before showing a meaning.
- Do honour reduced motion.
- Don't show Arabic unless Arabic is the chosen language.
- Don't add a second caption line.
- Don't use emoji as icons.

## Navigation and sizes

One list, three shapes: a labelled sidebar from 1100 px; a slim rail, icon over name, from 700 px; below that a bar at the bottom with the four daily places (home, review, history, words) and `More` for the rest. Every place keeps its name; no page scrolls sideways at 390 px.

## Motion

Exponential ease-out, 220 to 320 ms; the word flying to the counter is one longer moment (620 ms). The review card is the other: it turns on a spring (about 850 ms in all), grows to what it has to say, follows the finger and leaves at the speed it was flung. It has its own switch in Settings, so it does not follow the system's reduced motion. A page's parts rise 8 px as it arrives, 40 ms apart, once; the mark in the navigation slides from the old place to the new; buttons give to 97% under the finger. All of these do follow reduced motion.
