// The whole picture for one project: who is ready for how much heat, and which jobs to change.
import { acclimatizationOn } from './acclimatization.js';
import { followersOf } from './followers.js';
import { planningHours } from './forecast.js';
import { agreement, isHotHour, isSafe, minutesByHour, saferOptions, VERDICT, walkJob } from './plan.js';

export const EARLIEST_START = 5;
export const LATEST_FINISH = 20;
const REST_WORTH_SAVING = 60;

const byDateThenStart = (a, b) => a.date.localeCompare(b.date) || a.start - b.start;
const finishOf = (job) => job.result?.finishHour ?? job.start + job.duration;

const trackFor = (day, job, person) =>
  minutesByHour({ hours: day.hours, job, person }).filter((h) => h.hour >= EARLIEST_START && h.hour < LATEST_FINISH);

/** Minutes of a finished job that were in heat, from the weather on that day. */
function pastHotMinutes(job, hours) {
  const end = job.start + job.duration;
  return hours
    .filter((h) => h.hour + 1 > job.start && h.hour < end && isHotHour(h, job))
    .reduce((sum, h) => sum + 60 * (Math.min(end, h.hour + 1) - Math.max(job.start, h.hour)), 0);
}

/**
 * @param {{jobs:object[], crew:{id:string, name:string, experienced?:boolean}[],
 *   forecast:{date:string, runs:object[][]}[], past:{date:string, runs:object[][]}[],
 *   now:{date:string, hour:number}, unchecked?:object[]}} input
 *   `unchecked` are open jobs without heat details. They matter only when they wait for another job.
 *   A job has key, date, start, duration, workload, clothing, shaded, personId, partnerId, done.
 */
export function buildBoard({ jobs, crew, forecast, past, now, unchecked = [] }) {
  const people = new Map(crew.map((p) => [p.id, p]));
  const pastHours = new Map(past.map((d) => [d.date, d.runs[0]]));
  const days = forecast
    .filter((d) => d.date >= now.date)
    .map((d) => ({ date: d.date, runs: d.runs, hours: planningHours(d.runs) }));
  const dayOf = new Map(days.map((d) => [d.date, d]));
  const exposure = new Map(crew.map((p) => [p.id, []]));
  const evidence = new Map(crew.map((p) => [p.id, []]));

  for (const job of jobs.filter((j) => j.done && j.date <= now.date).sort(byDateThenStart)) {
    const hours = pastHours.get(job.date);
    const minutes = hours ? pastHotMinutes(job, hours) : 0;
    for (const id of [job.personId, job.partnerId]) {
      if (minutes > 0 && exposure.has(id)) {
        exposure.get(id).push({ date: job.date, minutes });
        evidence.get(id).push({ date: job.date, key: job.key, minutes });
      }
    }
  }

  const readiness = (person, date) =>
    acclimatizationOn({ exposure: exposure.get(person.id), on: date, experienced: person.experienced });
  const hotMinutesOn = (personId, date, exceptKey) =>
    exposure.get(personId)
      .filter((e) => e.date === date && e.key !== exceptKey)
      .reduce((sum, e) => sum + e.minutes, 0);
  const personOn = (person, date, exceptKey) => ({
    ...readiness(person, date),
    hotMinutesPlanned: hotMinutesOn(person.id, date, exceptKey),
  });

  // Walk open jobs in date order, so Monday's work counts towards Tuesday's readiness.
  const open = [];
  for (const job of jobs.filter((j) => !j.done).sort(byDateThenStart)) {
    const day = dayOf.get(job.date);
    const person = people.get(job.personId);
    const partner = people.get(job.partnerId);
    const entry = { ...job, person: person ?? null, partner: partner ?? null, readiness: null, result: null, runs: null, track: [] };
    open.push(entry);
    if (job.date < now.date) {
      entry.problem = 'overdue';
    } else if (!person) {
      entry.problem = 'no-person';
    } else if (!day) {
      entry.problem = 'no-forecast';
    } else {
      const who = personOn(person, job.date);
      entry.readiness = readiness(person, job.date);
      entry.track = trackFor(day, job, who);
      entry.trackName = person.name;
      entry.result = walkJob({ hours: day.hours, job, person: who, latestFinish: LATEST_FINISH });
      entry.runs = agreement({ runs: day.runs, job, person: who, latestFinish: LATEST_FINISH });
      if (entry.result.reason === 'new-to-heat' && partner) {
        const other = personOn(partner, job.date);
        const whole = walkJob({ hours: day.hours, job, person: other, latestFinish: LATEST_FINISH });
        if (isSafe(whole)) {
          exposure.get(partner.id).push({ date: job.date, minutes: whole.hotMinutes, key: job.key });
          entry.track = trackFor(day, job, other);
          entry.trackName = partner.name;
          entry.handover = { minutes: entry.result.minutesDone };
          entry.result = { ...whole, ownHotMinutes: entry.result.hotMinutes };
          entry.runs = agreement({ runs: day.runs, job, person: other, latestFinish: LATEST_FINISH });
        }
      }
      exposure.get(person.id).push({
        date: job.date,
        minutes: entry.result.ownHotMinutes ?? entry.result.hotMinutes,
        key: job.key,
      });
    }
  }

  const isFree = (exceptKey) => (person, date, start, finish) =>
    !open.some(
      (j) =>
        j.key !== exceptKey &&
        j.date === date &&
        (j.personId === person.id || j.partnerId === person.id) &&
        j.start < finish &&
        finishOf(j) > start,
    );

  const earliestStart = (date) => (date === now.date ? Math.max(EARLIEST_START, now.hour + 1) : EARLIEST_START);
  const followers = (job, option) =>
    followersOf({
      moved: {
        key: job.key, date: option.date, start: option.start, finish: option.result.finishHour,
        personId: option.person.id, partnerId: option.kind === 'share' ? job.person.id : null,
        heat: [
          { personId: option.person.id, minutes: option.result.hotMinutes },
          ...(option.kind === 'share' ? [{ personId: job.person.id, minutes: option.firstMinutes }] : []),
        ],
      },
      jobs: [...open, ...unchecked],
      days, people, exposure, finishOf, earliestStart, latestFinish: LATEST_FINISH,
    });
  const idOf = (o) =>
    [o.kind, o.date, o.start, o.person.id, ...o.followers.map((f) => `${f.key}@${f.date ?? 'none'}T${f.start ?? ''}`)].join(':');

  /** Safer ways to do one job. Each has an id that is only valid while the plan is unchanged. */
  const optionsFor = (key) => {
    const job = open.find((j) => j.key === key);
    if (!job?.result || job.result.verdict === VERDICT.CLEAR) return [];
    const from = days.findIndex((d) => d.date === job.date);
    const options = saferOptions({
      days: days.slice(from),
      job,
      assignee: job.person,
      crew,
      personOn: (person, date) => personOn(person, date, key),
      isFree: isFree(key),
      earliestStart,
      latestFinish: LATEST_FINISH,
    })
      .map((o) => ({ ...o, followers: followers(job, o) }))
      .map((o) => ({ ...o, id: idOf(o) }));
    if (!isSafe(job.result)) return options;
    // A plan that is already safe is only worth changing for a same-day start that saves real time.
    const saves = (o) => job.result.restMinutes - o.result.restMinutes >= REST_WORTH_SAVING;
    return options.filter((o) => o.kind === 'start' && saves(o));
  };

  return {
    days: days.map(({ date, hours }) => ({ date, hours })),
    jobs: open,
    crew: crew.map((p) => ({ ...p, readiness: readiness(p, now.date), evidence: evidence.get(p.id) })),
    toChange: open.filter((j) => j.result?.verdict === VERDICT.STOP).length,
    optionsFor,
  };
}
