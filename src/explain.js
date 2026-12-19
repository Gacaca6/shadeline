// Every sentence a person or an agent reads about a result is written here, from the numbers.
import { clock, longDate } from './dates.js';

const deg = (n) => `${n.toFixed(1)}°C`;
const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
export function spokenTime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h > 0 && plural(h, 'hour'), (m > 0 || h === 0) && plural(m, 'minute')].filter(Boolean).join(' ');
}

export function explainReadiness(name, r) {
  if (r.stage === 'acclimatized') return `${name} is used to the heat: ${r.countedDays.length} days in it recently.`;
  if (r.stage === 'building') return `${name} can work a full day but still needs the lower limit. This is day ${r.exposureDay} in the heat.`;
  const share = Math.round(r.cap * 100);
  if (r.stage === 'returning') return `${name} is coming back to the heat. Day ${r.exposureDay}: no more than ${share}% of a full day in it.`;
  return `${name} is new to the heat. Day ${r.exposureDay}: no more than ${share}% of a full day in it.`;
}

export function explainResult(job) {
  const { person, result, problem } = job;
  if (problem === 'no-person') return 'Nobody is on this job, so it cannot be checked.';
  if (problem === 'overdue') return 'The planned day has passed. Pick a new day.';
  if (problem === 'no-forecast') return 'No forecast reaches this day yet. Check again closer to the time.';
  const { name } = person;
  if (result.reason === 'no-forecast') return 'Part of the forecast is missing for these hours, so this cannot be called safe.';
  if (result.reason === 'new-to-heat') {
    return result.minutesDone > 0
      ? `${name} reaches today's limit for someone new to the heat after ${spokenTime(result.minutesDone)}, with ${spokenTime(result.minutesNeeded - result.minutesDone)} of work left.`
      : `${name} has no time in the heat left for this day.`;
  }
  if (result.reason === 'too-hot') {
    const slot = result.slots.at(-1);
    return `At ${clock(slot.hour)} it reaches ${deg(slot.wbgt)} WBGT, too hot for ${name} to do this work even with 45 minutes of rest an hour.`;
  }
  if (result.reason === 'no-time') return `With the rest ${name} needs, this job cannot finish by 20:00.`;
  if (job.handover) {
    return `${name} works the first ${spokenTime(job.handover.minutes)} with ${job.partner.name}, who finishes by ${clock(result.finishHour)}.`;
  }
  if (result.verdict === 'rest') {
    const tightest = Math.min(...result.slots.map((s) => s.allowed));
    return `${name} can do this with rest in the shade: as little as ${tightest} minutes of work in the hottest hour. Done by ${clock(result.finishHour)}.`;
  }
  return `${name} can do this without extra rest. Done by ${clock(result.finishHour)}.`;
}

/** What else changes when this option is used. */
export function explainFollowers(followers = []) {
  return followers.map((f) => {
    if (!f.date) return `${f.key} waits for this job and has no safe time left. Plan it again before you start.`;
    if (!f.checked) return `Also moves ${f.key} to ${longDate(f.date)}. It has no heat details, so check it there.`;
    return `Also moves ${f.key} to ${longDate(f.date)} at ${clock(f.start)}, because it waits for this job.`;
  });
}

export const explainOption = (option, job) =>
  [explainChange(option, job), ...explainFollowers(option.followers)].join(' ');

function explainChange(option, job) {
  const { kind, person, start, date, result } = option;
  const rest = result.restMinutes > 0 ? `${spokenTime(result.restMinutes)} of rest` : 'no extra rest';
  const tail = `Done by ${clock(result.finishHour)}, ${rest}.`;
  if (kind === 'start') return `Start at ${clock(start)} instead of ${clock(job.start)}. ${tail}`;
  if (kind === 'share') return `${job.person.name} works the first ${spokenTime(option.firstMinutes)} with ${person.name}, who finishes the job. ${tail}`;
  if (kind === 'person') {
    return `Give it to ${person.name}${start === job.start ? '' : `, starting at ${clock(start)}`}. ${tail}`;
  }
  return `Move it to ${longDate(date)} at ${clock(start)}. ${tail}`;
}

const LABELS = {
  stop: ['Change the plan', 'removed'],
  rest: ['Rest needed', 'moved'],
  clear: ['Good to go', 'success'],
};
/** The label Jira shows beside the closed Heat plan section. Nothing is shown for an unchecked job. */
export function statusLabel(verdict) {
  if (!LABELS[verdict]) return {};
  const [label, type] = LABELS[verdict];
  return { status: { type: 'lozenge', value: { label, type } } };
}
