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

Subtitle centred above the control bar, lower when YouTube hides it. The card sits above its word and covers the sentence only when it needs the room. Transcript and practice sit in the column beside the video; with no column (full screen, Shorts) they open as a sheet over the paused video.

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

The day card is a report of one day drawn on a canvas in the chosen theme, previewed exactly as it will be shared. Width 1080; four sizes of text; each section on a rounded panel of its own. The day's summary is the one panel in the theme's deep colour, with light writing and gold for the goal; its three figures and the review figures sit on tiles. Posters stand in a shelf, videos in rows, words in two columns; what was added by hand shows its kind's icon. `Full` is as long as the day and drops nothing; post, story and square keep their size, give every section a line first and say how much more there is.

## Films and series

A search field, then posters. Choosing one moves its poster into place beside what can be picked; a bar stays at the foot with the total, the day and one button. The next episode is picked already, and the shelf offers it in one press. On adding, the poster flies to History (the longer moment, 620 ms). Where the data comes from, and each key, sits at the foot of the page.

## My level

One road from A1 to the target, a bar per level: quiet fill for levels already held, accent and gold for words learned and being learned above them. The test shows one word at a time with two equal choices and nothing else.

## The word card

Read top to bottom: the word; the ways of hearing it as one named group; its sentence; its meaning; two equal choices about the word (save, know); then the sentence's tools as one quiet row. The meaning's button is the only solid one.

## Do's and Don'ts

- Do keep at most two hinted words in a sentence.
- Do let the learner guess before showing a meaning.
- Do honour reduced motion.
- Don't show Arabic unless Arabic is the chosen language.
- Don't add a second caption line.
- Don't use emoji as icons.

## Motion

Exponential ease-out, 220 to 320 ms; the word flying to the counter is the one longer moment (620 ms).
