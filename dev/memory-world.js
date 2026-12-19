// An in-memory Jira and store with the same methods as the real ones.
// Used by the tests and by the local preview. Never part of the deployed app.
import { createWeather } from '../src/adapters/weather.js';
import { createService } from '../src/service.js';

export function createWorld({ sample, clock, fetch }) {
  const issues = new Map();
  const saved = new Map();
  const comments = [];
  const deny = [];
  let next = 1;
  const jira = {
    can: async (_, permission) => !deny.includes(permission),
    project: async () => ({ id: '1', issueTypes: [{ id: '9', name: 'Task', subtask: false, hierarchyLevel: 0 }] }),
    job: async (key) => structuredClone(issues.get(key)),
    jobs: async (_, from, to) => structuredClone([...issues.values()].filter((i) => i.date >= from && i.date <= to)),
    setFields: async (key, f) => {
      if (f.duedate) issues.get(key).date = f.duedate;
    },
    setHeat: async (key, heat) => { issues.get(key).heat = structuredClone(heat); },
    comment: async (key, lines) => { comments.push({ key, text: lines.join(' ') }); },
    create: async (_, __, { summary, duedate, labels }, heat) => {
      const key = `DEMO-${next++}`;
      issues.set(key, { key, projectKey: 'DEMO', summary, date: duedate, done: false, labels, heat: structuredClone(heat), blocks: [] });
      return key;
    },
    block: async (first, after) => { issues.get(first).blocks.push(after); },
    finish: async (key) => { issues.get(key).done = true; },
  };
  const store = {
    get: async (k) => structuredClone(saved.get(k)),
    set: async (k, v) => { saved.set(k, structuredClone(v)); },
  };
  const weather = createWeather({ fetch, cache: store, sample, clock });
  return { service: createService({ jira, weather, store }), jira, issues, comments, saved, deny };
}

export async function loadWholeSample(service) {
  let step = { created: 0, finished: false };
  while (!step.finished) step = await service.loadSample('DEMO', step.created);
}
