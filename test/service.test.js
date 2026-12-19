import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld, loadWholeSample } from '../dev/memory-world.js';
import { createWeather } from '../src/adapters/weather.js';
import { UserError } from '../src/errors.js';
import { createService } from '../src/service.js';

const sample = JSON.parse(readFileSync(new URL('../src/sample/singapore.json', import.meta.url)));
const NOW = Date.parse('2026-07-06T00:30:00Z'); // 08:30 in Singapore

const setup = () => createWorld({ sample, clock: () => NOW, fetch: () => assert.fail('no network in tests') });

async function seeded() {
  const world = setup();
  await loadWholeSample(world.service);
  return world;
}
const stopped = (board) => board.jobs.filter((j) => j.verdict === 'stop');

test('a new project asks for setup instead of showing a verdict', async () => {
  const board = await setup().service.board('DEMO');
  assert.deepEqual([board.ready, board.jobs], [false, undefined]);
});

test('the sample shows jobs to change and every readiness stage it claims', async () => {
  const board = await (await seeded()).service.board('DEMO');
  assert.ok(board.toChange >= 2);
  assert.deepEqual(new Set(board.crew.map((p) => p.stage)), new Set(['acclimatized', 'returning', 'new']));
  assert.ok(stopped(board).every((j) => j.options.length > 0));
});

test('the sample cannot be loaded twice or over a real site', async () => {
  const { service } = await seeded();
  await assert.rejects(service.loadSample('DEMO', 0), UserError);
  const other = setup();
  other.saved.set('project:DEMO', { site: { name: 'Real', lat: 1, lon: 1 }, crew: [] });
  await assert.rejects(other.service.loadSample('DEMO', 0), UserError);
});

test('a sample that Jira interrupted is finished on the next try, without copies', async () => {
  const { service, jira, issues } = setup();
  const working = { ...jira };
  let calls = 0;
  for (const name of ['create', 'finish', 'block']) {
    jira[name] = (...args) => {
      calls += 1;
      if (calls % 5 === 0) throw new UserError('Jira is having a problem right now.');
      return working[name](...args);
    };
  }
  for (let tries = 0; !(await service.board('DEMO')).ready; tries += 1) {
    assert.ok(tries < 60, 'the sample never finished');
    if (tries === 2) Object.assign(jira, working);
    await loadWholeSample(service).catch((e) => assert.ok(e instanceof UserError));
  }
  const whole = await seeded();
  const shape = (world) => [...world.values()].map((i) => [i.summary, i.date, i.done, i.heat.sample, i.blocks.length].join()).sort();
  assert.deepEqual(shape(issues), shape(whole.issues));
});

test('applying each option fixes that job and leaves a comment', async () => {
  const first = await (await seeded()).service.board('DEMO');
  for (const job of stopped(first)) {
    for (const option of job.options) {
      const { service, comments } = await seeded();
      await service.applyOption(job.key, option.id);
      const after = (await service.board('DEMO')).jobs.find((j) => j.key === job.key);
      assert.ok(['clear', 'rest'].includes(after.verdict), `${job.key} ${option.id}`);
      assert.equal(comments.at(-1).key, job.key);
    }
  }
});

test('an outdated or invented option is refused and nothing changes', async () => {
  const { service, issues, comments } = await seeded();
  const [job] = stopped(await service.board('DEMO'));
  await service.applyOption(job.key, job.options[0].id);
  const before = structuredClone(issues.get(job.key));
  await assert.rejects(service.applyOption(job.key, job.options[0].id), UserError);
  await assert.rejects(service.applyOption(job.key, 'start:2026-07-07:6:sample-mei'), UserError);
  assert.deepEqual(issues.get(job.key), before);
  assert.equal(comments.length, 1);
});

test('people without permission cannot read, change or set up', async () => {
  const { service, deny } = await seeded();
  const [job] = stopped(await service.board('DEMO'));
  deny.push('ADMINISTER_PROJECTS', 'EDIT_ISSUES');
  await service.saveCrew('DEMO', (await service.board('DEMO')).crew); // a Jira administrator still can
  deny.push('ADMINISTER');
  await assert.rejects(service.applyOption(job.key, job.options[0].id), /permission/);
  await assert.rejects(service.saveJob(job.key, {}), /permission/);
  await assert.rejects(service.saveCrew('DEMO', []), /administrator/);
  await assert.rejects(service.saveSite('DEMO', { name: 'x', lat: 0, lon: 0 }), /administrator/);
  deny.push('BROWSE_PROJECTS');
  await assert.rejects(service.board('DEMO'), /access/);
  await assert.rejects(service.job(job.key), /access/);
});

test('bad job details are refused', async () => {
  const { service } = await seeded();
  const [job] = (await service.board('DEMO')).jobs;
  const good = { date: job.date, start: 8, duration: 2, workload: 'light', clothing: 'normal', personId: 'sample-mei' };
  const bad = [
    { start: 3 }, { start: 8.5 }, { duration: 0 }, { duration: 'x' }, { workload: 'constructor' },
    { clothing: '' }, { personId: 'nobody' }, { date: 'soon' },
  ];
  for (const change of bad) {
    await assert.rejects(service.saveJob(job.key, { ...good, ...change }), UserError, JSON.stringify(change));
  }
  assert.equal((await service.saveJob(job.key, good)).job.person.name, 'Mei Tan');
});

test('the daily check warns once per plan', async () => {
  const { service, comments } = await seeded();
  const first = await service.warnAboutTomorrow('DEMO');
  assert.ok(first.length >= 1);
  assert.match(comments[0].text, /not safe as planned/);
  assert.deepEqual(await service.warnAboutTomorrow('DEMO'), []);
  assert.equal(comments.length, first.length);
});

test('an Atlassian account id sent with a crew member is never stored', async () => {
  const { service, saved } = await seeded();
  const { crew } = await service.board('DEMO');
  await service.saveCrew('DEMO', crew.map((p) => ({ ...p, accountId: `acc-${p.id}` })));
  assert.doesNotMatch(JSON.stringify([...saved]), /acc-|accountId/);
});

test('a failed forecast is reported, never shown as safe', async () => {
  const real = { site: { name: 'Real', lat: 1, lon: 1 }, crew: [] };
  const store = { get: async (k) => (k.startsWith('project:') ? real : undefined), set: async () => {} };
  const fetch = async () => ({ ok: false, status: 503 });
  const weather = createWeather({ fetch, cache: store, sample, clock: () => NOW });
  const service = createService({ jira: { can: async () => true, jobs: async () => [] }, weather, store });
  await assert.rejects(service.board('DEMO'), /forecast service did not answer/);
});

test('a week of live forecast fits in storage, and a gap in it stays a gap', async () => {
  const time = Array.from({ length: 8 * 24 }, (_, i) => new Date(Date.UTC(2026, 6, 6, i)).toISOString().slice(0, 16));
  const hourly = { time };
  const values = { temperature_2m: 33.33, relative_humidity_2m: 61, wind_speed_10m: 2.7, shortwave_radiation: 612, direct_radiation: 401, surface_pressure: 1008.8 };
  for (let m = 0; m < 31; m += 1) {
    const suffix = m === 0 ? '' : `_member${String(m).padStart(2, '0')}`;
    for (const [k, v] of Object.entries(values)) hourly[k + suffix] = time.map(() => v);
  }
  hourly.temperature_2m[12] = null;
  const body = { latitude: 1, longitude: 1, utc_offset_seconds: 0, hourly };
  const saved = new Map();
  const weather = createWeather({
    fetch: async () => ({ ok: true, json: async () => body }),
    cache: { get: async (k) => saved.get(k), set: async (k, v) => { saved.set(k, v); } },
    sample, clock: () => NOW,
  });
  const { forecast } = await weather.forSite({ name: 'Real', lat: 1, lon: 1 });
  assert.ok(Buffer.byteLength(JSON.stringify([...saved.values()][0])) < 120 * 1024);
  assert.deepEqual([forecast.length, forecast[0].runs.length], [7, 31]);
  assert.ok(!forecast[0].runs[0].some((h) => h.hour === 12));
  assert.ok(forecast[0].runs[1].some((h) => h.hour === 12));
});

test('moving a job moves the work that waits for it, in Jira too', async () => {
  const { service, issues, comments } = await seeded();
  const job = (await service.board('DEMO')).jobs.find((j) => j.summary.startsWith('Read water meters'));
  const move = job.options.find((o) => o.kind === 'day');
  const waiting = [...issues.values()].find((i) => i.summary.startsWith('Swap faulty meters'));
  assert.match(move.text, new RegExp(`Also moves ${waiting.key}`));
  const was = waiting.date;
  await service.applyOption(job.key, move.id);
  const now = issues.get(waiting.key);
  assert.ok(now.date > was && now.date >= issues.get(job.key).date);
  assert.ok(comments.some((c) => c.key === waiting.key && c.text.includes(job.key)));
  const after = (await service.board('DEMO')).jobs.find((j) => j.key === waiting.key);
  assert.ok(['clear', 'rest'].includes(after.verdict), after.explanation);
});

test('the workflow check holds back only jobs known to be unsafe', async () => {
  const { service, issues } = await seeded();
  const [unsafe] = stopped(await service.board('DEMO'));
  const held = await service.startCheck(unsafe.key);
  assert.equal(held.allowed, false);
  assert.match(held.message, /Not safe in the heat/);
  await service.applyOption(unsafe.key, unsafe.options[0].id);
  assert.deepEqual(await service.startCheck(unsafe.key), { allowed: true });
  issues.get(unsafe.key).heat = null; // not a hot job
  assert.deepEqual(await service.startCheck(unsafe.key), { allowed: true });
});
