// Puts the heat forecast, the job and the person together.
import { shareMinutes } from './acclimatization.js';
import { recommendedAlertLimit, workMinutesPerHour, WORKLOADS, CLOTHING } from './limits.js';

export const VERDICT = { CLEAR: 'clear', REST: 'rest', STOP: 'stop', UNKNOWN: 'unknown' };
const RANK = { clear: 0, rest: 1, stop: 2, unknown: 3 };
export const isSafe = (result) => RANK[result.verdict] < 2;

const heatAt = (hour, job) => (job.shaded ? hour.shade : hour.sun);

/** True when an hour is hot enough to count as heat exposure for this job. */
export const isHotHour = (hour, job) =>
  heatAt(hour, job) + CLOTHING[job.clothing].adjustment >
  recommendedAlertLimit(WORKLOADS[job.workload].watts);

/** Minutes this person may still work in heat today. */
export const hotMinutesLeft = (person, alreadyPlanned = 0) =>
  person.cap >= 1 ? Infinity : Math.max(0, shareMinutes(person.cap) - alreadyPlanned);

const allowedAt = (heat, job, person) =>
  workMinutesPerHour({
    workWbgt: heatAt(heat, job),
    restWbgt: heat.shade,
    workload: job.workload,
    clothing: job.clothing,
    acclimatized: person.acclimatized,
  });

/** What this person may do at this work in every hour of the day. */
export const minutesByHour = ({ hours, job, person }) =>
  hours.map((h) => {
    const { minutes, limit } = allowedAt(h, job, person);
    return { hour: h.hour, wbgt: heatAt(h, job), limit, allowed: minutes };
  });

/**
 * Walk one person through one job, hour by hour.
 * @param {{hours:{hour:number, sun:number, shade:number}[],
 *   job:{start:number, duration:number, workload:string, clothing:string, shaded?:boolean},
 *   person:{acclimatized:boolean, cap:number, hotMinutesPlanned?:number}, latestFinish?:number}} input
 *   duration is hours of actual work; rest is added on top.
 */
export function walkJob({ hours, job, person, latestFinish = 20 }) {
  const byHour = new Map(hours.map((h) => [h.hour, h]));
  const needed = Math.round(job.duration * 60);
  let budget = hotMinutesLeft(person, person.hotMinutesPlanned);
  const slots = [];
  let done = 0;
  let stopped = null;

  for (let hour = job.start; done < needed && !stopped; hour += 1) {
    const heat = byHour.get(hour);
    const allowed = heat && allowedAt(heat, job, person);
    if (hour >= latestFinish) {
      stopped = [VERDICT.STOP, 'no-time'];
    } else if (!allowed) {
      stopped = [VERDICT.UNKNOWN, 'no-forecast'];
    } else {
      const hot = isHotHour(heat, job);
      const wanted = Math.min(allowed.minutes, needed - done);
      const minutes = hot ? Math.min(wanted, budget) : wanted;
      if (hot) budget -= minutes;
      done += minutes;
      slots.push({ hour, wbgt: heatAt(heat, job), limit: allowed.limit, allowed: allowed.minutes, minutes, hot });
      if (allowed.minutes === 0) stopped = [VERDICT.STOP, 'too-hot'];
      else if (minutes < wanted) stopped = [VERDICT.STOP, 'new-to-heat'];
    }
  }

  const needsRest = slots.some((s) => s.allowed < 60);
  const [verdict, reason] = stopped ?? [needsRest ? VERDICT.REST : VERDICT.CLEAR, null];
  return {
    verdict,
    reason,
    slots,
    minutesDone: done,
    minutesNeeded: needed,
    hotMinutes: slots.reduce((sum, s) => sum + (s.hot ? s.minutes : 0), 0),
    restMinutes: slots.reduce((sum, s) => sum + (60 - s.allowed), 0),
    finishHour: stopped ? null : job.start + slots.length,
    peakWbgt: slots.length ? Math.max(...slots.map((s) => s.wbgt)) : null,
  };
}

/** How many forecast runs let this person finish the job. */
export function agreement({ runs, job, person, latestFinish }) {
  const safe = runs.filter((hours) => isSafe(walkJob({ hours, job, person, latestFinish })));
  return { safe: safe.length, total: runs.length };
}

/**
 * Ways to get the job done safely, least disruptive first: another hour, two people sharing,
 * another person, then the first later day that works.
 * @param {{days:{date:string, hours:object[]}[], job:object, assignee:object, crew:object[],
 *   personOn:(person:object, date:string)=>object,
 *   isFree?:(person:object, date:string, start:number, finish:number)=>boolean,
 *   earliestStart?:(date:string)=>number, latestFinish?:number}} input
 *   days[0] is the planned day.
 */
export function saferOptions({
  days, job, assignee, crew, personOn, isFree = () => true, earliestStart = () => 5, latestFinish = 20,
}) {
  const attempt = (day, start, person) => ({
    date: day.date,
    start,
    person,
    result: walkJob({ hours: day.hours, job: { ...job, start }, person: personOn(person, day.date), latestFinish }),
  });
  const works = (o) => isSafe(o.result) && isFree(o.person, o.date, o.start, o.result.finishHour);
  const byLeastHeat = (a, b) =>
    RANK[a.result.verdict] - RANK[b.result.verdict] ||
    a.result.restMinutes - b.result.restMinutes ||
    Math.abs(a.start - job.start) - Math.abs(b.start - job.start);
  const bestStart = (day, people, skip) => {
    const found = [];
    for (let start = earliestStart(day.date); start + job.duration <= latestFinish; start += 1) {
      if (start !== skip) found.push(...people.map((person) => attempt(day, start, person)));
    }
    return found.filter(works).sort(byLeastHeat)[0];
  };

  const [today, ...later] = days;
  const options = [];

  const sameDay = bestStart(today, [assignee], job.start);
  if (sameDay) options.push({ kind: 'start', ...sameDay });

  const others = crew.filter((p) => p.id !== assignee.id);
  if (job.start >= earliestStart(today.date)) {
    // Someone new to the heat still needs some of it to adapt, so let them start and hand over.
    const own = attempt(today, job.start, assignee).result;
    const partner = others
      .map((p) => attempt(today, job.start, p))
      .filter(works)
      .sort(byLeastHeat)[0];
    if (partner && own.reason === 'new-to-heat' && own.minutesDone >= 30) {
      options.push({ kind: 'share', ...partner, firstMinutes: own.minutesDone });
    }
  }
  const swap = bestStart(today, others);
  if (swap) options.push({ kind: 'person', ...swap });

  for (const day of later) {
    const best = bestStart(day, [assignee]);
    if (best) {
      options.push({ kind: 'day', ...best });
      break;
    }
  }
  return options;
}
