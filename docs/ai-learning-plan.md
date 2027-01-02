# How AI can actually help in WordTrail

## Summary

**AI should make you try first and then help. It should not do the work for you.**

Most AI buttons in the extension currently hand you something finished: an explanation, a translation, a summary. That is comfortable, but more learning comes from the effort you make yourself.

## How a language is learnt

| Step | What research says | What WordTrail has | What is missing |
|---|---|---|---|
| Hear a lot while understanding | English captions improve comprehension and vocabulary by a large effect ([review of 18 studies][captions]) | Subtitles on the video | — |
| Content at your level | Knowing about 95% of the words gives good comprehension, 98% very good ([coverage study][coverage]) | Word levels | No figure telling you whether a video suits you |
| Notice the word | Attention to the word and the phrase | Clicking a word, highlighted phrases | — |
| Recall it at intervals | Spaced review has some of the strongest evidence for vocabulary ([review of 48 studies][spacing]) | FSRS cards | — |
| Work with the word | Tasks that make you search, choose and decide teach more than extra time alone ([Involvement Load][load]) | Quizzes | Nowhere to write a sentence with your word |
| Produce and be corrected | Being pushed to fix your own error helps more than being told the answer, in classrooms ([Lyster & Saito][feedback]) | Dictation, shadowing, a hint button in Writing | Practice is not tied to your words, and your errors are not remembered |

## Where AI helps and where it hurts

**Helps:** as a practice partner that is always available, explains at your level and builds exercises from the video you are watching. Recent analyses find gains in listening, speaking and writing ([2026 analysis][ai-meta]), though most experiments are short and the field is young.

**Hurts:** when it hands you the answer. In a trial with high-school students in **mathematics**, those using plain GPT did better during practice but about 17% worse than non-users on the exam without it. When the tool gave hints instead of solutions, the harm nearly disappeared ([Bastani, PNAS][harm]). This was not a language study, but the idea carries over.

**And it makes mistakes:** it tends to rewrite the whole sentence instead of fixing only the error, and is more accurate on clear rules (such as a/the) than on errors that depend on meaning.

## Rules for any AI feature

1. **Try first:** guess or write before the explanation appears.
2. **Hint before correction:** a hint once, then the correction if still needed.
3. **Smallest edit:** fix only the error and keep the learner's style.
4. **One thing at a time:** the most important mistake, not ten.
5. **Still useful without a key:** "Copy for Claude" follows the same rules.

## Development plan

### Phase 1: most value for least work

1. **"Your sentence":** after saving a word, or in review, write or say a sentence with it. The AI hints, you revise, then it shows the correction.
2. **Guess before the explanation:** choose the meaning from three options based on the sentence, then see the explanation. Skippable.
3. **Tutor prompts:** rewrite the "correction" and "Copy for Claude" prompts to follow the rules above.

### Phase 2: the AI gets to know you

4. **Your error notebook:** each mistake is recorded by type on your device (as tense practice already keeps the sentences you got wrong) and comes back as a review exercise.
5. **"Tell it":** after part of a video, say two or three sentences about it using your saved words. Speech recognition already exists in the repetition exercise.
6. **A short conversation about the video:** five replies, with feedback at the end so you are not interrupted.

### Phase 3: choosing content

7. **"Is this video right for you?":** the share of words you know, **without AI**, from the level lists. If it is low, the AI suggests words to study before watching.

### Not recommended

- AI translation of every line without being asked.
- Writing for you.
- Telling you "your level is B1" as if it were an exam. There is no evidence that this would be accurate.

## How to know it worked

Everything is measured on your device, without accounts:

- The share of words you remember after a week (with and without "your sentence").
- The number of words you have used in a sentence of your own.
- Whether the same mistake happens less often.

## Limits of this research

- It relies on **summaries** of studies found by web search, not on reading the full papers. Two pages opened for checking (the 2026 analysis and PNAS) refused access.
- Most studies are short or classroom-based, not self-study on YouTube.
- The error notebook and the conversation are proposals built on these principles and have not been tested themselves.

[captions]: https://www.sciencedirect.com/science/article/abs/pii/S0346251X13001012
[coverage]: https://www.cambridge.org/core/journals/language-teaching/article/how-much-vocabulary-is-needed-to-use-english-replication-of-van-zeeland-schmitt-2012-nation-2006-and-cobb-2007/1D217A56A2E0056E67802A6A8360FDDE
[spacing]: https://uwo.scholaris.ca/items/f431513b-1582-423d-998a-7073b78bd87b
[load]: https://www.cambridge.org/core/product/5C5984B326F37FBF3A3DDA3C0EB2996C
[feedback]: https://www.cambridge.org/core/product/4999EE1C8379B2BF026B148EAF373CA1
[ai-meta]: https://link.springer.com/article/10.1007/s10791-026-10015-1
[harm]: https://www.pnas.org/doi/10.1073/pnas.2422633122
