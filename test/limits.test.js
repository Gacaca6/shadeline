import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recommendedAlertLimit, recommendedExposureLimit, workMinutesPerHour } from '../src/core/limits.js';

const hour = (over) => ({
  workWbgt: 25, restWbgt: 25, workload: 'moderate', clothing: 'normal', acclimatized: true, ...over,
});

test('limits follow the NIOSH equations', () => {
  assert.equal(recommendedExposureLimit(100), 56.7 - 23);
  assert.ok(Math.abs(recommendedAlertLimit(100) - (59.9 - 28.2)) < 1e-9);
  for (const w of [115, 180, 300, 415, 520]) assert.ok(recommendedAlertLimit(w) < recommendedExposureLimit(w));
});

test('the same hour is fine for one person and not for another', () => {
  assert.equal(workMinutesPerHour(hour({ workWbgt: 27, restWbgt: 27 })).minutes, 60);
  assert.equal(workMinutesPerHour(hour({ workWbgt: 27, restWbgt: 27, acclimatized: false })).minutes, 30);
});

test('more heat, heavier work or thicker clothing never allows more work', () => {
  const minutes = (over) => workMinutesPerHour(hour(over)).minutes;
  let last = 60;
  for (let t = 15; t <= 45; t += 0.25) {
    const now = minutes({ workWbgt: t, restWbgt: t });
    assert.ok(now <= last);
    last = now;
  }
  assert.equal(last, 0);
  for (let t = 18; t <= 36; t += 0.5) {
    const at = { workWbgt: t, restWbgt: t };
    assert.ok(minutes({ ...at, workload: 'heavy' }) <= minutes(at));
    assert.ok(minutes({ ...at, clothing: 'double_layer' }) <= minutes(at));
  }
});

test('resting in shade allows at least as much work as resting in the sun', () => {
  for (let t = 20; t <= 36; t += 0.5) {
    const sun = workMinutesPerHour(hour({ workWbgt: t, restWbgt: t })).minutes;
    const shade = workMinutesPerHour(hour({ workWbgt: t, restWbgt: t - 3 })).minutes;
    assert.ok(shade >= sun);
  }
});

test('unknown heat is unknown, not safe', () => {
  assert.equal(workMinutesPerHour(hour({ workWbgt: NaN })), null);
  assert.equal(workMinutesPerHour(hour({ restWbgt: undefined })), null);
});
