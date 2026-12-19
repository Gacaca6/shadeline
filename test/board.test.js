import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard } from '../src/core/board.js';

const curve = (f) => Array.from({ length: 24 }, (_, hour) => ({ hour, sun: f(hour), shade: f(hour) - 2 }));
const hot = curve((h) => (h < 9 || h > 17 ? 21 : 27));
const dates = (from, n) =>
  Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00Z`) + i * 86400000).toISOString().slice(0, 10));
const forecast = dates('2026-07-10', 5).map((date) => ({ date, runs: [hot, hot] }));
const past = dates('2026-06-20', 20).map((date) => ({ date, runs: [hot] }));
const crew = [{ id: 'tom', name: 'Tom' }, { id: 'ana', name: 'Ana' }];
const job = (key, over) => ({
  key, date: '2026-07-10', start: 10, duration: 4, workload: 'moderate', clothing: 'normal', personId: 'ana', done: false, ...over,
});
const history = dates('2026-07-01', 9).map((date, i) => job(`OLD-${i}`, { date, personId: 'tom', done: true }));
const board = (jobs, over) =>
  buildBoard({ jobs: [...history, ...jobs], crew, forecast, past, now: { date: '2026-07-10', hour: 6 }, ...over });

test('readiness comes from finished jobs, with the jobs as evidence', () => {
  const [tom, ana] = board([]).crew;
  assert.equal(tom.readiness.stage, 'acclimatized');
  assert.deepEqual(tom.evidence[0], { date: '2026-07-01', key: 'OLD-0', minutes: 240 });
  assert.deepEqual([ana.readiness.stage, ana.readiness.cap, ana.evidence.length], ['new', 0.2, 0]);
});

test('the same job passes for Tom and stops for Ana', () => {
  const b = board([job('A-1'), job('A-2', { personId: 'tom' })]);
  assert.deepEqual(b.jobs.map((j) => [j.key, j.result.verdict]), [['A-1', 'stop'], ['A-2', 'clear']]);
  assert.equal(b.toChange, 1);
});

test('planned work early in the week builds readiness for later days', () => {
  const week = dates('2026-07-10', 3).map((date, i) => job(`W-${i}`, { date, duration: 1.5 }));
  assert.deepEqual(board(week).jobs.map((j) => j.readiness.exposureDay), [1, 1, 1]); // 90 minutes is under the share
  const longer = week.map((j) => ({ ...j, duration: 2 }));
  assert.deepEqual(board(longer).jobs.map((j) => j.readiness.exposureDay), [1, 2, 3]);
});

test('two hot jobs on one day share one daily limit', () => {
  const b = board([job('A-1', { start: 9, duration: 1 }), job('A-2', { start: 13, duration: 1 })]);
  assert.deepEqual(b.jobs.map((j) => j.result.verdict), ['rest', 'stop']);
});

test('a busy person is not offered for the hours they are busy', () => {
  const offers = (b) => b.optionsFor('A-1').filter((o) => o.person.id === 'tom' && o.date === '2026-07-10');
  assert.ok(offers(board([job('A-1')])).some((o) => o.start === 10));
  const busy = offers(board([job('A-1'), job('A-2', { personId: 'tom' })]));
  for (const o of busy) assert.ok(o.result.finishHour <= 10 || o.start >= 14, o.id);
});

test('hours already gone today are not offered', () => {
  const late = board([job('A-1')], { now: { date: '2026-07-10', hour: 12 } });
  for (const o of late.optionsFor('A-1')) assert.ok(o.date > '2026-07-10' || o.start > 12);
});

test('sharing a job makes it safe and records the handover', () => {
  const [shared] = board([job('A-1', { partnerId: 'tom' })]).jobs;
  assert.equal(shared.result.verdict, 'clear');
  assert.ok(shared.handover.minutes > 0 && shared.handover.minutes < 240);
  assert.equal(shared.trackName, 'Tom'); // the hours shown are for whoever finishes
});

test('an unassigned job, a day without a forecast and an overdue job are never called safe', () => {
  const b = board([
    job('A-1', { personId: null }), job('A-2', { date: '2026-08-01' }), job('A-3', { date: '2026-07-01' }),
  ]);
  assert.deepEqual(b.jobs.map((j) => [j.problem, j.result]).sort(), [['no-forecast', null], ['no-person', null], ['overdue', null]]);
});

test('taking any option makes the job safe', () => {
  const b = board([job('A-1')]);
  for (const o of b.optionsFor('A-1')) {
    const change = o.kind === 'share' ? { partnerId: o.person.id } : { date: o.date, start: o.start, personId: o.person.id };
    const after = board([job('A-1', change)]).jobs[0];
    assert.ok(['clear', 'rest'].includes(after.result.verdict), o.id);
  }
});

test('a safe job gets suggestions only when they save an hour of rest', () => {
  const tiring = curve((h) => (h < 9 || h > 17 ? 21 : 30));
  const b = (over) =>
    buildBoard({
      jobs: [...history, job('A-1', { personId: 'tom', ...over })], crew, past,
      forecast: [{ date: '2026-07-10', runs: [tiring] }], now: { date: '2026-07-10', hour: 3 },
    });
  const long = b({ duration: 2 });
  assert.equal(long.jobs[0].result.verdict, 'rest');
  for (const o of long.optionsFor('A-1')) assert.ok(long.jobs[0].result.restMinutes - o.result.restMinutes >= 60);
  assert.ok(long.optionsFor('A-1').length > 0);
  assert.deepEqual(b({ start: 8, duration: 1.5 }).optionsFor('A-1'), []);
});

const dayMove = (b) => b.optionsFor('A-1').find((o) => o.kind === 'day');
const tooLong = { duration: 2, start: 10, blocks: ['B-1'] };

test('a job that waits for a moved job moves to a safe time after it', () => {
  const b = board([job('A-1', tooLong), job('B-1', { personId: 'tom', start: 15, duration: 2, summary: 'Next' })]);
  const move = dayMove(b);
  const [next] = move.followers;
  assert.equal(move.followers.length, 1);
  assert.ok(next.date > move.date || (next.date === move.date && next.start >= move.result.finishHour));
  assert.ok(move.id.includes(`B-1@${next.date}T${next.start}`)); // a different knock-on is a different option
});

test('a whole chain moves in order, and a job already later stays', () => {
  const b = board([
    job('A-1', tooLong),
    job('B-1', { personId: 'tom', start: 14, duration: 1, blocks: ['C-1', 'D-1'] }),
    job('C-1', { personId: 'tom', start: 15, duration: 1 }),
    job('D-1', { personId: 'tom', date: '2026-07-14', start: 8, duration: 1 }),
  ]);
  const at = new Map(dayMove(b).followers.map((f) => [f.key, f.date + String(f.start).padStart(2, '0')]));
  assert.deepEqual([...at.keys()], ['B-1', 'C-1']);
  assert.ok(at.get('C-1') > at.get('B-1'));
});

test('a circle of waiting jobs ends, and never moves the first job again', () => {
  const b = board([job('A-1', tooLong), job('B-1', { personId: 'tom', start: 14, duration: 1, blocks: ['A-1', 'B-1'] })]);
  assert.deepEqual(dayMove(b).followers.map((f) => f.key), ['B-1']);
});

test('a waiting job with no safe day is reported, and one without details only keeps its order', () => {
  const furnace = curve(() => 33);
  const cool = { date: '2026-07-11', runs: [curve((h) => (h < 9 ? 21 : 33))] };
  const days = [{ date: '2026-07-10', runs: [furnace] }, cool];
  const b = board([job('A-1', { ...tooLong, blocks: ['B-1', 'X-1'] }), job('B-1', { personId: 'tom', start: 14, duration: 4, workload: 'heavy' })], {
    forecast: days, unchecked: [{ key: 'X-1', date: '2026-07-10', summary: 'No details' }],
  });
  const [first, second] = dayMove(b).followers;
  assert.deepEqual([first.key, first.date], ['B-1', null]);
  assert.deepEqual([second.key, second.date, second.checked], ['X-1', '2026-07-11', false]);
});

test('sharing counts the first worker\'s heat time against a job that waits', () => {
  const b = board([job('A-1', { start: 10, duration: 4, blocks: ['B-1'] }), job('B-1', { start: 12, duration: 1, summary: 'Ana again' })]);
  const share = b.optionsFor('A-1').find((o) => o.kind === 'share');
  const [next] = share.followers;
  assert.ok(next.date > '2026-07-10' || next.start >= 18, 'Ana has used her share, so only a cool hour or a later day is left');
});
