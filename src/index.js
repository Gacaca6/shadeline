import forgeResolver from '@forge/resolver';
import { kvs, WhereConditions } from '@forge/kvs';
import { UserError } from './errors.js';
import { statusLabel } from './explain.js';
import { asApp, asUser } from './forge.js';
import { defaultExport } from './interop.js';

export { changeJobPlan, checkJobHeat, getCrewReadiness, getHeatPlan } from './rovo.js';

const Resolver = defaultExport(forgeResolver);
const resolver = new Resolver();
const projectOf = ({ context }) => context.extension.project.key;
const issueOf = ({ context }) => context.extension.issue.key;

/** The screen shows UserError messages as written. Anything else is a fault and stays in the log. */
function define(name, handler) {
  resolver.define(name, async (request) => {
    try {
      return { ok: true, data: await handler(request) };
    } catch (error) {
      if (error instanceof UserError) return { ok: false, message: error.message };
      console.error(name, 'failed', error.stack);
      return { ok: false, message: 'Something went wrong in Shadeline. Try again.' };
    }
  });
}

define('board', (r) => asUser.board(projectOf(r)));
define('job', (r) => asUser.job(issueOf(r)));
define('saveJob', (r) => asUser.saveJob(issueOf(r), r.payload));
define('applyOption', (r) => asUser.applyOption(r.payload.issueKey, r.payload.optionId));
define('saveSite', (r) => asUser.saveSite(projectOf(r), r.payload));
define('saveCrew', (r) => asUser.saveCrew(projectOf(r), r.payload.crew));
define('findPlaces', (r) => asUser.findPlaces(r.payload.name));
define('loadSample', (r) => asUser.loadSample(projectOf(r), r.payload.from));

export const ui = resolver.getDefinitions();

/** Jira asks for this each time a work item is opened. A missing label must never block the page. */
export async function jobStatus({ extension }) {
  try {
    const { job } = await asUser.job(extension.issue.key);
    return statusLabel(job?.verdict);
  } catch (error) {
    if (!(error instanceof UserError)) console.error('Job label failed', error.stack);
    return {};
  }
}

/** Workflow check. A fault here must not stop people from working, so it lets the change through. */
export async function checkStart({ issue }) {
  try {
    const { allowed, message } = await asApp.startCheck(issue.key);
    return allowed ? { result: true } : { result: false, errorMessage: message };
  } catch (error) {
    console.error('Start check failed', error.stack);
    return { result: true };
  }
}

const PROJECT = 'project:';
const projectPage = (cursor) => {
  const query = kvs.query().where('key', WhereConditions.beginsWith(PROJECT));
  return (cursor ? query.cursor(cursor) : query).getMany();
};

export async function dailyCheck() {
  let cursor;
  do {
    const page = await projectPage(cursor);
    for (const { key } of page.results) {
      try {
        const warned = await asApp.warnAboutTomorrow(key.slice(PROJECT.length));
        console.log('Daily check done. Jobs warned:', warned.length);
      } catch (error) {
        console.error('Daily check failed for one project:', error.message);
      }
    }
    cursor = page.nextCursor;
  } while (cursor);
}
