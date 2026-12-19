// What the app does, independent of Forge. Jira, weather and storage are passed in.
import { buildBoard, EARLIEST_START, LATEST_FINISH } from './core/board.js';
import { CLOTHING, WORKLOADS } from './core/limits.js';
import { isSafe } from './core/plan.js';
import { addDays, clock, longDate } from './dates.js';
import { UserError } from './errors.js';
import { explainOption, explainReadiness, explainResult } from './explain.js';
import { SAMPLE_LABEL, sampleCrew, sampleJobs } from './sample/crew.js';
import { FORECAST_DAYS, HISTORY_DAYS } from './adapters/weather.js';

const EMPTY = { site: null, crew: [] };
const MAX_CREW = 100;
const SAMPLE_BATCH = 6;
const SAMPLE_AT_ONCE = 3;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const toBoardJob = (j) => ({ ...j, ...j.heat, personId: j.heat.personId ?? null });

function cleanHeat(input, crew) {
  const heat = {
    start: Number(input.start),
    duration: Number(input.duration),
    workload: input.workload,
    clothing: input.clothing,
    shaded: input.shaded === true,
    personId: input.personId || null,
    partnerId: input.partnerId || null,
  };
  if (!Number.isInteger(heat.start) || heat.start < EARLIEST_START || heat.start >= LATEST_FINISH) {
    throw new UserError(`Start must be a full hour from ${clock(EARLIEST_START)} to ${clock(LATEST_FINISH - 1)}.`);
  }
  if (!(heat.duration >= 0.5 && heat.duration <= 12)) {
    throw new UserError('Work time must be between 30 minutes and 12 hours.');
  }
  if (!Object.hasOwn(WORKLOADS, heat.workload)) throw new UserError('Choose how hard the work is.');
  if (!Object.hasOwn(CLOTHING, heat.clothing)) throw new UserError('Choose what the crew wears.');
  for (const id of [heat.personId, heat.partnerId]) {
    if (id && !crew.some((p) => p.id === id)) throw new UserError('That person is not in this crew any more.');
  }
  if (heat.partnerId === heat.personId) heat.partnerId = null;
  return heat;
}

const presentJob = (job, board) => ({
  key: job.key,
  summary: job.summary,
  date: job.date,
  start: job.start,
  duration: job.duration,
  workload: job.workload,
  clothing: job.clothing,
  shaded: job.shaded,
  person: job.person && { id: job.person.id, name: job.person.name },
  partner: job.partner && { id: job.partner.id, name: job.partner.name },
  verdict: job.result?.verdict ?? 'unknown',
  reason: job.result?.reason ?? job.problem ?? null,
  explanation: explainResult(job),
  track: job.track,
  trackName: job.trackName ?? null,
  handoverMinutes: job.handover?.minutes ?? null,
  finishHour: job.result?.finishHour ?? null,
  runs: job.runs,
  options: board.optionsFor(job.key).map((o) => ({
    id: o.id,
    kind: o.kind,
    text: explainOption(o, job),
    date: o.date,
    start: o.start,
    finishHour: o.result.finishHour,
    restMinutes: o.result.restMinutes,
    person: { id: o.person.id, name: o.person.name },
  })),
});

const presentPerson = (p) => ({
  id: p.id,
  name: p.name,
  experienced: p.experienced === true,
  stage: p.readiness.stage,
  cap: p.readiness.cap,
  exposureDay: p.readiness.exposureDay,
  explanation: explainReadiness(p.name, p.readiness),
  evidence: p.evidence,
});

/** @param {{jira:object, weather:object, store:{get:Function, set:Function}}} deps */
export function createService({ jira, weather, store }) {
  const settingsKey = (projectKey) => `project:${projectKey}`;
  const settingsOf = async (projectKey) => (await store.get(settingsKey(projectKey))) ?? EMPTY;

  async function need(projectKey, permission, message) {
    if (!(await jira.can(projectKey, permission))) throw new UserError(message);
  }
  const needRead = (k) => need(k, 'BROWSE_PROJECTS', 'You do not have access to this project.');
  const needEdit = (k) => need(k, 'EDIT_ISSUES', 'You need permission to edit work items in this project.');
  /** Jira administrators control every project, but Jira does not list them as project administrators. */
  const canSetUp = async (k) =>
    (await Promise.all(['ADMINISTER_PROJECTS', 'ADMINISTER'].map((p) => jira.can(k, p)))).includes(true);
  const needAdmin = async (k) => {
    if (!(await canSetUp(k))) throw new UserError('Only a project or Jira administrator can change the site or the crew.');
  };

  const jobsAround = (projectKey, today) =>
    jira.jobs(projectKey, addDays(today, -HISTORY_DAYS), addDays(today, FORECAST_DAYS));

  async function load(projectKey) {
    const settings = await settingsOf(projectKey);
    if (!settings.site) return { settings, board: null };
    const sky = await weather.forSite(settings.site);
    const found = (await jobsAround(projectKey, sky.now.date)).filter((j) => j.date);
    const jobs = found.filter((j) => j.heat).map(toBoardJob);
    const unchecked = found.filter((j) => !j.heat && !j.done);
    return { settings, sky, board: buildBoard({ jobs, unchecked, crew: settings.crew, ...sky }) };
  }

  async function board(projectKey) {
    await needRead(projectKey);
    const [{ settings, sky, board: b }, canChange, setUp] = await Promise.all([
      load(projectKey),
      jira.can(projectKey, 'EDIT_ISSUES'),
      canSetUp(projectKey),
    ]);
    const access = { canChange, canSetUp: setUp };
    if (!b) return { ready: false, site: null, crew: settings.crew, access };
    return {
      ready: true,
      site: settings.site,
      source: sky.source,
      now: sky.now,
      days: b.days,
      jobs: b.jobs.map((j) => presentJob(j, b)),
      crew: b.crew.map(presentPerson),
      toChange: b.toChange,
      access,
    };
  }

  async function job(issueKey) {
    const issue = await jira.job(issueKey);
    const { jobs, ...view } = await board(issue.projectKey);
    const { key, summary, date, done, heat } = issue;
    return { ...view, issue: { key, summary, date, done, heat }, job: jobs?.find((j) => j.key === key) ?? null };
  }

  async function saveJob(issueKey, input) {
    const issue = await jira.job(issueKey);
    await needEdit(issue.projectKey);
    const { crew } = await settingsOf(issue.projectKey);
    const heat = cleanHeat(input, crew);
    if (!DATE.test(input.date ?? '')) throw new UserError('Choose the day of the job.');
    if (input.date !== issue.date) await jira.setFields(issueKey, { duedate: input.date });
    await jira.setHeat(issueKey, heat);
    return job(issueKey);
  }

  /** Apply one offered option. It is worked out again first, so an outdated plan cannot be applied. */
  async function applyOption(issueKey, optionId) {
    const issue = await jira.job(issueKey);
    await needEdit(issue.projectKey);
    const { settings, board: b } = await load(issue.projectKey);
    const current = b?.jobs.find((j) => j.key === issueKey);
    if (!current) throw new UserError(`${issueKey} has no heat plan yet.`);
    const option = b.optionsFor(issueKey).find((o) => o.id === optionId);
    if (!option) {
      throw new UserError(
        'The forecast or the plan has changed since this was suggested. Look at the new suggestions and choose again.',
      );
    }

    const heat = cleanHeat({ ...issue.heat, personId: current.personId }, settings.crew);
    if (option.kind === 'share') {
      heat.partnerId = option.person.id;
    } else {
      Object.assign(heat, { start: option.start, personId: option.person.id, partnerId: null });
    }
    const fields = {};
    if (option.date !== issue.date) fields.duedate = option.date;

    if (Object.keys(fields).length > 0) await jira.setFields(issueKey, fields);
    await jira.setHeat(issueKey, heat);
    const changed = explainOption(option, current);
    const missed = await moveFollowers(option.followers, issueKey, settings.crew);
    await jira.comment(issueKey, [
      `Shadeline: plan changed because of heat. ${changed}`,
      `Before: ${explainResult(current)}`,
    ]);
    return { key: issueKey, changed: missed.length ? `${changed} Could not move ${missed.join(', ')}. Change it by hand.` : changed };
  }

  /** The main job has already changed here, so one that fails is reported instead of stopping the rest. */
  async function moveFollowers(followers, becauseOf, crew) {
    const missed = [];
    for (const f of followers.filter((x) => x.date)) {
      try {
        const issue = await jira.job(f.key);
        if (f.date !== issue.date) await jira.setFields(f.key, { duedate: f.date });
        if (f.checked) await jira.setHeat(f.key, cleanHeat({ ...issue.heat, start: f.start }, crew));
        await jira.comment(f.key, [
          `Shadeline: moved to ${longDate(f.date)}${f.checked ? ` at ${clock(f.start)}` : ''}, because ${becauseOf} moved and this work waits for it.`,
        ]);
      } catch (error) {
        console.error('Could not move a waiting job:', error.message);
        missed.push(f.key);
      }
    }
    return missed;
  }

  async function saveSite(projectKey, { name, lat, lon }) {
    await needAdmin(projectKey);
    const site = { name: String(name ?? '').trim().slice(0, 120), lat: Number(lat), lon: Number(lon) };
    if (!site.name) throw new UserError('Give the site a name.');
    if (!(Math.abs(site.lat) <= 90 && Math.abs(site.lon) <= 180)) {
      throw new UserError('Those coordinates are not on the map.');
    }
    await store.set(settingsKey(projectKey), { ...(await settingsOf(projectKey)), site });
    return board(projectKey);
  }

  async function saveCrew(projectKey, crew) {
    await needAdmin(projectKey);
    if (!Array.isArray(crew) || crew.length > MAX_CREW) {
      throw new UserError(`A crew can have up to ${MAX_CREW} people.`);
    }
    // Crew members are names only. Nothing here is tied to an Atlassian account.
    const clean = crew.map((p) => ({
      id: String(p.id ?? ''),
      name: String(p.name ?? '').trim().slice(0, 80),
      experienced: p.experienced === true,
    }));
    if (clean.some((p) => !p.id || !p.name)) throw new UserError('Everyone in the crew needs a name.');
    if (new Set(clean.map((p) => p.id)).size !== clean.length) {
      throw new UserError('Two people in the crew have the same id.');
    }
    await store.set(settingsKey(projectKey), { ...(await settingsOf(projectKey)), crew: clean });
    return board(projectKey);
  }

  /**
   * Sample work items are added a few at a time so one call stays inside Forge's time limit.
   * If Jira fails partway, calling this again finishes the same sample instead of starting another.
   */
  async function loadSample(projectKey, from = 0) {
    await needAdmin(projectKey);
    const settings = await settingsOf(projectKey);
    if (settings.site && !settings.site.sample) {
      throw new UserError('This project already has a real site. Load the sample in an empty project.');
    }
    const site = { name: 'Singapore (sample)', sample: true };
    const { now } = await weather.forSite(site);
    const [project, around] = await Promise.all([jira.project(projectKey), jobsAround(projectKey, now.date)]);
    const added = around.filter((j) => j.labels.includes(SAMPLE_LABEL));
    if (settings.site && from === 0 && added.length > 0) throw new UserError('The sample is already in this project.');
    const usable = project.issueTypes.filter((t) => !t.subtask && (t.hierarchyLevel ?? 0) === 0);
    const type = usable.find((t) => t.name === 'Task') ?? usable[0];
    if (!type) throw new UserError('This project has no work type the sample can use.');

    const jobs = sampleJobs(now.date);
    const batch = jobs.slice(from, from + SAMPLE_BATCH);
    const add = async ({ summary, date, done, offset, waitsForPrevious, ...details }) => {
      const heat = { ...details, sample: true };
      const before = added.find((j) => j.summary === summary && j.date === date);
      const fields = { summary, duedate: date, labels: [SAMPLE_LABEL] };
      const key = before?.key ?? (await jira.create(project.id, type.id, fields, heat));
      if (before && !before.heat) await jira.setHeat(key, heat);
      if (done && !before?.done) await jira.finish(key);
      return { key, blocks: before?.blocks ?? [] };
    };
    const items = [];
    for (let i = 0; i < batch.length; i += SAMPLE_AT_ONCE) {
      items.push(...(await Promise.all(batch.slice(i, i + SAMPLE_AT_ONCE).map(add))));
    }
    for (const [i, { waitsForPrevious }] of batch.entries()) {
      if (waitsForPrevious && !items[i - 1].blocks.includes(items[i].key)) {
        await jira.block(items[i - 1].key, items[i].key);
      }
    }
    const created = from + batch.length;
    const finished = created >= jobs.length;
    if (finished) await store.set(settingsKey(projectKey), { site, crew: sampleCrew });
    return { created, total: jobs.length, finished };
  }

  /**
   * The answer to "may work on this start?" Only a job known to be unsafe is held back. One that
   * cannot be checked is let through, so a missing forecast never stops a whole crew.
   */
  async function startCheck(issueKey) {
    const issue = await jira.job(issueKey);
    if (!issue.heat) return { allowed: true };
    const { board: b } = await load(issue.projectKey);
    const planned = b?.jobs.find((j) => j.key === issueKey);
    if (!planned?.result || isSafe(planned.result) || planned.result.verdict === 'unknown') return { allowed: true };
    return { allowed: false, message: `Not safe in the heat as planned. ${explainResult(planned)} Open Shadeline on ${issueKey} to choose a safer plan.` };
  }

  /** Comment once on each of tomorrow's jobs that is not safe as planned. */
  async function warnAboutTomorrow(projectKey) {
    const { sky, board: b } = await load(projectKey);
    if (!b) return [];
    const tomorrow = addDays(sky.now.date, 1);
    const warned = [];
    for (const j of b.jobs.filter((x) => x.date === tomorrow && x.result && !isSafe(x.result))) {
      const mark = `warned:${j.key}`;
      const plan = [j.date, j.start, j.personId, j.partnerId].join(':');
      if ((await store.get(mark)) === plan) continue;
      const options = b.optionsFor(j.key).map((o) => explainOption(o, j));
      await jira.comment(j.key, [
        `Shadeline: this job is not safe as planned for ${longDate(tomorrow)}. ${explainResult(j)}`,
        options.length
          ? `Safer ways to do it: ${options.join(' ')}`
          : 'No safe time was found in the forecast. Talk to the crew lead before anyone starts.',
      ]);
      await store.set(mark, plan);
      warned.push(j.key);
    }
    return warned;
  }

  return {
    board,
    job,
    saveJob,
    applyOption,
    saveSite,
    saveCrew,
    loadSample,
    warnAboutTomorrow,
    startCheck,
    findPlaces: (name) => weather.findPlaces(String(name ?? '').trim()),
  };
}
