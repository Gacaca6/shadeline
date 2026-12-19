// Stands in for @forge/bridge in the local preview: the real service on an in-memory Jira.
import sample from '../src/sample/singapore.json';
import { createWorld, loadWholeSample } from './memory-world.js';

const params = new URLSearchParams(location.search);
const { service, issues } = createWorld({ sample, clock: Date.now, fetch: (url) => fetch(url) });
const ready = params.has('empty') ? Promise.resolve() : loadWholeSample(service);
const extension = { project: { key: 'DEMO' }, type: params.has('issue') ? 'jira:issueContext' : 'jira:projectPage' };

const handlers = {
  board: () => service.board('DEMO'),
  job: () => service.job(extension.issue.key),
  saveJob: (p) => service.saveJob(extension.issue.key, p),
  applyOption: (p) => service.applyOption(p.issueKey, p.optionId),
  saveSite: (p) => service.saveSite('DEMO', p),
  saveCrew: (p) => service.saveCrew('DEMO', p.crew),
  findPlaces: (p) => service.findPlaces(p.name),
  loadSample: (p) => service.loadSample('DEMO', p.from),
};

export async function invoke(name, payload) {
  await ready;
  if (params.has('issue')) {
    const open = [...issues.values()].filter((i) => !i.done);
    extension.issue = { key: open[Number(params.get('issue')) || 0].key };
  }
  try {
    return { ok: true, data: await handlers[name](payload) };
  } catch (error) {
    console.error(error);
    return { ok: false, message: error.message };
  }
}
export const view = { getContext: async () => ({ extension }), theme: { enable: async () => {} } };
export const router = { open: async (url) => console.log('Would open', url) };
