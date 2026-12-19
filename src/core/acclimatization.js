// How used to the heat is each person? Worked out from the hot jobs they have done.
// NIOSH 2016-106, Table 4-1: new workers start at no more than 20% of the usual time in the
// heat and add no more than 20% a day; workers with previous experience do 50, 60, 80, 100%.
// The body adapts over 7 to 14 days of at least two hours in the heat (section 4.1.5).
// A week or more away loses a significant part of it.

const DAY_MS = 86400000;
const NEW_SCHEDULE = [0.2, 0.4, 0.6, 0.8, 1];
const RETURNING_SCHEDULE = [0.5, 0.6, 0.8, 1];
export const DAYS_TO_ACCLIMATIZE = 7;
export const DAYS_AWAY_TO_LOSE = 7;
export const MINUTES_TO_COUNT = 120;
/** Usual hours of hot work in a day. The share allowed to a new worker is taken from this. */
export const USUAL_HOT_HOURS = 8;

export const shareMinutes = (cap) => Math.round(cap * USUAL_HOT_HOURS * 60);
const dayNumber = (isoDate) => Math.round(Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS);
const scheduledCap = (returning, run) =>
  (returning ? RETURNING_SCHEDULE : NEW_SCHEDULE)[run] ?? 1;

/**
 * @param {{exposure:{date:string, minutes:number}[], on:string, experienced?:boolean}} input
 *   exposure: minutes worked in heat per ISO date. on: the ISO date being planned.
 *   experienced: a supervisor confirmed the person has done this kind of hot work before.
 * @returns {{stage:'new'|'returning'|'building'|'acclimatized', acclimatized:boolean,
 *   exposureDay:number, cap:number, daysSinceHeat:number|null, countedDays:string[]}}
 *   cap: largest share of the usual time in the heat allowed that day.
 */
export function acclimatizationOn({ exposure, on, experienced = false }) {
  const today = dayNumber(on);
  const totals = new Map();
  for (const { date, minutes } of exposure) {
    if (dayNumber(date) < today) totals.set(date, (totals.get(date) ?? 0) + minutes);
  }

  let counted = [];
  let last = null;
  let returning = experienced;
  const breakIfAway = (day) => {
    if (last !== null && day - last > DAYS_AWAY_TO_LOSE) {
      returning = returning || counted.length >= DAYS_TO_ACCLIMATIZE;
      counted = [];
    }
  };
  for (const date of [...totals.keys()].sort()) {
    const day = dayNumber(date);
    breakIfAway(day);
    // A new worker's first share is under two hours, so using all of it counts as a day.
    const enough = Math.min(MINUTES_TO_COUNT, shareMinutes(scheduledCap(returning, counted.length)));
    if (totals.get(date) >= enough) {
      counted.push(date);
      last = day;
    }
  }
  breakIfAway(today);

  const run = counted.length;
  const base = { exposureDay: run + 1, daysSinceHeat: last === null ? null : today - last, countedDays: counted };
  if (run >= DAYS_TO_ACCLIMATIZE) return { stage: 'acclimatized', acclimatized: true, cap: 1, ...base };
  const cap = scheduledCap(returning, run);
  const stage = cap < 1 ? (returning ? 'returning' : 'new') : 'building';
  return { stage, acclimatized: false, cap, ...base };
}
