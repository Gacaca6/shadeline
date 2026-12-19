// When a job moves, the jobs that wait for it may have to move too.
import { acclimatizationOn } from './acclimatization.js';
import { isSafe, walkJob } from './plan.js';

const MOST_MOVES = 50;
const startsBefore = (job, ready) =>
  job.date < ready.date || (job.date === ready.date && (job.start ?? 0) < ready.hour);

/**
 * @param {{moved:{key:string, date:string, start:number, finish:number, personId:string,
 *   partnerId?:string|null, heat:{personId:string, minutes:number}[]}, jobs:object[], days:object[], people:Map,
 *   exposure:Map<string, {date:string, minutes:number, key:string}[]>, finishOf:Function,
 *   earliestStart:(date:string)=>number, latestFinish:number}} input
 *   jobs are the open jobs. `blocks` on a job lists the keys that wait for it.
 * @returns {{key:string, summary:string, date:string|null, start:number|null, checked:boolean}[]}
 *   In the order they must happen. A date of null means no safe time was found.
 */
export function followersOf({ moved, jobs, days, people, exposure, finishOf, earliestStart, latestFinish }) {
  const byKey = new Map(jobs.map((j) => [j.key, j]));
  const placed = new Map([[moved.key, moved]]);
  const answers = new Map();
  const queue = [moved.key];

  /** Heat time from everything except this job and the old places of jobs that have moved. */
  function personOn(person, date, exceptKey) {
    const seen = [
      ...exposure.get(person.id).filter((e) => e.key !== exceptKey && !placed.has(e.key)),
      ...[...placed.values()].flatMap((p) =>
        p.heat.filter((h) => h.personId === person.id && h.minutes > 0).map((h) => ({ date: p.date, minutes: h.minutes }))),
    ];
    return {
      ...acclimatizationOn({ exposure: seen, on: date, experienced: person.experienced }),
      hotMinutesPlanned: seen.filter((e) => e.date === date).reduce((sum, e) => sum + e.minutes, 0),
    };
  }
  function isFree(person, date, start, finish, exceptKey) {
    const busy = [
      ...jobs.filter((j) => !placed.has(j.key) && j.start !== undefined && [j.personId, j.partnerId].includes(person.id))
        .map((j) => ({ key: j.key, date: j.date, start: j.start, finish: finishOf(j) })),
      ...[...placed.values()].filter((p) => [p.personId, p.partnerId].includes(person.id)),
    ];
    return !busy.some((b) => b.key !== exceptKey && b.date === date && b.start < finish && b.finish > start);
  }
  /** The first day that works. On that day the planned hour if it is safe, else the one with least rest. */
  function firstSafe(job, person, ready) {
    for (const day of days.filter((d) => d.date >= ready.date)) {
      const from = Math.max(earliestStart(day.date), day.date === ready.date ? Math.ceil(ready.hour) : 0);
      const who = personOn(person, day.date, job.key);
      const found = [];
      for (let start = from; start + job.duration <= latestFinish; start += 1) {
        const result = walkJob({ hours: day.hours, job: { ...job, start }, person: who, latestFinish });
        if (isSafe(result) && isFree(person, day.date, start, result.finishHour, job.key)) found.push({ start, result });
      }
      const best = found.find((f) => f.start === job.start)
        ?? found.sort((a, b) => a.result.restMinutes - b.result.restMinutes || Math.abs(a.start - job.start) - Math.abs(b.start - job.start))[0];
      if (best) return { date: day.date, ...best };
    }
    return null;
  }

  for (let moves = 0; queue.length > 0 && moves < MOST_MOVES; moves += 1) {
    const before = placed.get(queue.shift());
    const ready = { date: before.date, hour: before.finish };
    for (const key of byKey.get(before.key)?.blocks ?? []) {
      const job = byKey.get(key);
      if (!job || key === moved.key || !startsBefore(placed.get(key) ?? job, ready)) continue;
      const { summary } = job;
      const person = people.get(job.personId);
      placed.delete(key);
      if (!person || job.start === undefined) {
        // Nothing to check against, so only keep the order right.
        answers.set(key, { key, summary, date: ready.date, start: null, checked: false });
        placed.set(key, { key, date: ready.date, start: ready.hour, finish: ready.hour, personId: null, heat: [] });
        queue.push(key);
        continue;
      }
      const slot = firstSafe(job, person, ready);
      answers.delete(key);
      answers.set(key, { key, summary, date: slot?.date ?? null, start: slot?.start ?? null, checked: true });
      if (slot) {
        placed.set(key, {
          key, date: slot.date, start: slot.start, finish: slot.result.finishHour, personId: person.id,
          heat: [{ personId: person.id, minutes: slot.result.hotMinutes }],
        });
        queue.push(key);
      }
    }
  }
  return [...answers.values()];
}
