import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agreement, hotMinutesLeft, saferOptions, walkJob } from '../src/core/plan.js';

const day = (curve) => Object.entries(curve).map(([hour, sun]) => ({ hour: Number(hour), sun, shade: sun - 3 }));
const HOT = day({ 5: 20, 6: 21, 7: 22, 8: 24, 9: 26, 10: 28, 11: 30, 12: 31, 13: 32, 14: 32, 15: 31, 16: 29, 17: 27, 18: 24, 19: 22 });
const MILD = day(Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 5, 18])));
const job = { start: 12, duration: 3, workload: 'moderate', clothing: 'normal' };
const USED = { acclimatized: true, cap: 1 };
const NEW = { acclimatized: false, cap: 0.2 };
const tom = { id: 'tom', ...USED };
const ana = { id: 'ana', ...NEW };
const ask = (over) =>
  saferOptions({ days: [{ date: 'd1', hours: HOT }], job, assignee: ana, crew: [ana], personOn: (p) => p, ...over });

test('cool weather is clear for everyone', () => {
  for (const person of [USED, NEW]) {
    const r = walkJob({ hours: MILD, job, person });
    assert.deepEqual([r.verdict, r.finishHour, r.restMinutes, r.hotMinutes], ['clear', 15, 0, 0]);
  }
});

test('heat adds rest and the job finishes later', () => {
  const r = walkJob({ hours: HOT, job, person: USED });
  assert.equal(r.verdict, 'rest');
  assert.ok(r.finishHour > 15);
  assert.equal(r.minutesDone, 180);
});

test('a first-day worker is stopped by their daily share of heat', () => {
  const mild = day({ 12: 26, 13: 26, 14: 26, 15: 26, 16: 26, 17: 26, 18: 26, 19: 26 });
  const r = walkJob({ hours: mild, job, person: NEW });
  assert.deepEqual([r.verdict, r.reason, r.minutesDone], ['stop', 'new-to-heat', 96]);
  assert.equal(walkJob({ hours: mild, job, person: USED }).verdict, 'clear');
});

test('heat already planned on another job counts against the share', () => {
  assert.equal(hotMinutesLeft(NEW), 96);
  assert.equal(hotMinutesLeft(NEW, 60), 36);
  assert.equal(hotMinutesLeft(NEW, 500), 0);
  assert.equal(hotMinutesLeft(USED, 500), Infinity);
});

test('a missing hour is unknown, never clear', () => {
  const r = walkJob({ hours: MILD.filter((h) => h.hour !== 13), job, person: USED });
  assert.deepEqual([r.verdict, r.finishHour], ['unknown', null]);
});

test('work that cannot finish by the end of the day is stopped', () => {
  const r = walkJob({ hours: MILD, job: { ...job, start: 18 }, person: USED });
  assert.deepEqual([r.verdict, r.reason], ['stop', 'no-time']);
});

test('every option offered is safe for the person it names', () => {
  const options = ask({ crew: [ana, tom], days: [{ date: 'd1', hours: HOT }, { date: 'd2', hours: MILD }] });
  assert.ok(options.length >= 3);
  for (const o of options) {
    const hours = o.date === 'd1' ? HOT : MILD;
    const r = walkJob({ hours, job: { ...job, start: o.start }, person: o.person });
    assert.ok(['clear', 'rest'].includes(r.verdict));
  }
});

test('an earlier start on the same day comes first', () => {
  const [first] = ask();
  assert.deepEqual([first.kind, first.result.verdict], ['start', 'clear']);
  assert.ok(first.start < job.start);
});

test('a new worker can start a job and hand it over', () => {
  const mild = day({ 12: 26, 13: 26, 14: 26, 15: 26, 16: 26, 17: 26, 18: 26, 19: 26 });
  const share = ask({ days: [{ date: 'd1', hours: mild }], crew: [tom] }).find((o) => o.kind === 'share');
  assert.deepEqual([share.person.id, share.firstMinutes], ['tom', 96]);
});

test('no safe way means no options', () => {
  const brutal = day(Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 5, 40])));
  assert.deepEqual(ask({ days: [{ date: 'd1', hours: brutal }], crew: [tom] }), []);
});

test('agreement counts the runs that finish', () => {
  assert.deepEqual(agreement({ runs: [HOT, MILD, MILD], job, person: NEW }), { safe: 2, total: 3 });
});
