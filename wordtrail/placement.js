// The level test: "do you know this word?" for words of each level, mixed with made-up words.
// Saying yes to a made-up word shows how much guessing to take off. An estimate of the words
// a learner recognises in writing, not an exam.

export const TESTED = ['A1', 'A2', 'B1', 'B2', 'C1'];
export const PER_LEVEL = 8;
export const PASS = 0.7;
export const MADE_UP = ['plorn', 'blenter', 'drepple', 'tormish', 'snoint', 'quorpin', 'clonter', 'vorgate', 'frimble', 'spraden'];

function sample(list, size, random) {
  const pool = [...list];
  return Array.from({ length: Math.min(size, pool.length) }, () => pool.splice(Math.floor(random() * pool.length), 1)[0]);
}

// `lists` are the words of A1 to C2, each a space separated string.
export function buildTest(lists, random = Math.random) {
  const items = TESTED.flatMap((_, level) =>
    sample(lists[level].split(' ').filter((w) => /^[a-z]{4,}$/.test(w)), PER_LEVEL, random).map((word) => ({ word, level })));
  items.push(...MADE_UP.map((word) => ({ word, level: -1 })));
  return sample(items, items.length, random);
}

export function score(items, answers) {
  const share = (level) => {
    const asked = items.map((item, i) => [item, answers[i]]).filter(([item]) => item.level === level);
    return asked.length ? asked.filter(([, yes]) => yes).length / asked.length : 0;
  };
  const guessing = share(-1);
  const scores = TESTED.map((_, level) => (guessing < 1 ? Math.max(0, (share(level) - guessing) / (1 - guessing)) : 0));
  // The level is the last one passed with every level before it.
  let passed = 0;
  while (passed < scores.length && scores[passed] >= PASS) passed++;
  return {
    level: TESTED[Math.max(0, passed - 1)],
    below: passed === 0, // not even A1 yet
    scores: Object.fromEntries(TESTED.map((name, i) => [name, Math.round(100 * scores[i])])),
    unsure: guessing > 0.3 // said yes to many made-up words
  };
}
