// The habit: how firmly watching English has taken root, from the minutes of each day.
//
// The strength is exponential smoothing, the method Loop Habit Tracker (github.com/iSoron/uhabits) uses:
//   strength = yesterday * m + done * (1 - m),   m = 0.5 ^ (sqrt(times per day) / 13)
// For a daily habit, m = 0.5 ^ (1/13): a day done lifts it, a day missed lowers it a little, nothing resets it.
// This is our own code for that formula; theirs (GPL-3.0) is not copied.
import * as store from './words.js';

export const MULTIPLIER = 0.5 ** (1 / 13);
// Where each stage begins.
export const STAGES = [0, 0.2, 0.45, 0.7, 0.9];
export const stageOf = (strength) => STAGES.reduce((stage, from, i) => (strength >= from ? i : stage), 0);

const noon = (date, offset = 0) => {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
};

export function habit(days, goal, now = new Date()) {
  const todayKey = store.today(now);
  const first = Object.keys(days).filter((key) => key <= todayKey && days[key].watched > 0).sort()[0] || todayKey;
  const [y, m, d] = first.split('-').map(Number);
  const series = [];
  let strength = 0;
  let run = 0;
  let best = 0;
  for (let date = new Date(y, m - 1, d, 12); store.today(date) <= todayKey; date = noon(date, 1)) {
    const key = store.today(date);
    const minutes = (days[key]?.watched || 0) / 60;
    const done = Math.min(1, minutes / goal);
    const next = strength * MULTIPLIER + done * (1 - MULTIPLIER);
    // Today is not over, so it can lift the number but not pull it down yet.
    strength = key === todayKey ? Math.max(strength, next) : next;
    if (done >= 1) run++;
    else if (key !== todayKey) run = 0;
    best = Math.max(best, run);
    series.push({ key, strength, met: done >= 1, minutes });
  }
  const stage = stageOf(strength);
  const target = STAGES[stage + 1];
  return {
    series, strength, stage, streak: run, best,
    today: (days[todayKey]?.watched || 0) / 60,
    month: series.slice(-30).filter((s) => s.met).length,
    // Days of reaching the goal that would bring the next stage.
    toNext: target ? Math.max(1, Math.ceil(Math.log((1 - target) / (1 - strength)) / Math.log(MULTIPLIER))) : 0
  };
}
