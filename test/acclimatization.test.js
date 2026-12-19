import { test } from 'node:test';
import assert from 'node:assert/strict';
import { acclimatizationOn } from '../src/core/acclimatization.js';

const days = (from, count) =>
  Array.from({ length: count }, (_, i) =>
    new Date(Date.parse(`${from}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10));
const exposed = (dates, minutes = 240) => dates.map((date) => ({ date, minutes }));
const cap = (dates, on, experienced) => acclimatizationOn({ exposure: exposed(dates), on, experienced }).cap;

test('a new worker follows 20, 40, 60, 80, 100%', () => {
  const on = days('2026-07-01', 5);
  assert.deepEqual(on.map((d, i) => cap(on.slice(0, i), d)), [0.2, 0.4, 0.6, 0.8, 1]);
});

test('a worker with experience follows 50, 60, 80, 100%', () => {
  const on = days('2026-07-01', 4);
  assert.deepEqual(on.map((d, i) => cap(on.slice(0, i), d, true)), [0.5, 0.6, 0.8, 1]);
});

test('full hours come back before the higher limit does', () => {
  const s = acclimatizationOn({ exposure: exposed(days('2026-07-01', 5)), on: '2026-07-06' });
  assert.deepEqual([s.stage, s.cap, s.acclimatized], ['building', 1, false]);
  assert.equal(acclimatizationOn({ exposure: exposed(days('2026-07-01', 7)), on: '2026-07-08' }).stage, 'acclimatized');
});

test('a weekend off keeps it, seven full days away loses it', () => {
  const worked = days('2026-07-01', 8); // last hot day is 8 July
  assert.equal(acclimatizationOn({ exposure: exposed(worked), on: '2026-07-11' }).stage, 'acclimatized');
  assert.equal(acclimatizationOn({ exposure: exposed(worked), on: '2026-07-15' }).stage, 'acclimatized');
  const back = acclimatizationOn({ exposure: exposed(worked), on: '2026-07-16' });
  assert.deepEqual([back.stage, back.cap, back.daysSinceHeat], ['returning', 0.5, 8]);
});

test('someone who left before adapting starts again as new', () => {
  assert.equal(cap(days('2026-07-01', 3), '2026-07-20'), 0.2);
});

test('today, future and repeated dates do not count', () => {
  assert.equal(cap(['2026-07-05', '2026-07-06', '2026-07-04', '2026-07-04'], '2026-07-05'), 0.4);
});

test('a first-day worker who uses their whole 96 minutes moves to day two', () => {
  const after = (minutes) =>
    acclimatizationOn({ exposure: [{ date: '2026-07-01', minutes }], on: '2026-07-02' }).exposureDay;
  assert.equal(after(96), 2);
  assert.equal(after(95), 1);
});

test('later days need two hours in the heat, summed over jobs', () => {
  const first = { date: '2026-07-01', minutes: 96 };
  const second = (...parts) =>
    acclimatizationOn({
      exposure: [first, ...parts.map((minutes) => ({ date: '2026-07-02', minutes }))],
      on: '2026-07-03',
    }).exposureDay;
  assert.equal(second(119), 2);
  assert.equal(second(60, 60), 3);
});
