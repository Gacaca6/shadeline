import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spokenTime, statusLabel } from '../src/explain.js';

test('times read as hours and minutes', () => {
  assert.deepEqual([0, 1, 45, 60, 96, 120, 156].map(spokenTime), [
    '0 minutes', '1 minute', '45 minutes', '1 hour', '1 hour 36 minutes', '2 hours', '2 hours 36 minutes',
  ]);
});

test('a job gets a label only when it has been checked', () => {
  assert.equal(statusLabel('stop').status.value.label, 'Change the plan');
  assert.equal(statusLabel('clear').status.value.type, 'success');
  for (const v of ['unknown', undefined]) assert.deepEqual(statusLabel(v), {});
});
