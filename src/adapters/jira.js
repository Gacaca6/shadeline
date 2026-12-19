import { UserError } from '../errors.js';

export const JOB_PROPERTY = 'shadeline-job';
const BLOCKS = 'Blocks';
const json = { 'Content-Type': 'application/json', Accept: 'application/json' };

const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });

const RETRY_AFTER_MS = [500, 1500];
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** @param {{request:Function, route:Function, wait?:Function}} deps request is asUser() or asApp() requestJira. */
export function createJira({ request, route, wait = sleep }) {
  /** A new or busy Jira site sometimes fails for a moment, so that is tried again unless `once` is set. */
  async function call(path, { method = 'GET', body, once = false } = {}) {
    const send = () => request(path, { method, headers: json, ...(body && { body: JSON.stringify(body) }) });
    let response = await send();
    for (const ms of once ? [] : RETRY_AFTER_MS) {
      if (response.status !== 429 && response.status < 500) break;
      await wait(ms);
      response = await send();
    }
    if (response.ok) return response.status === 204 ? null : response.json().catch(() => null);
    console.error('Jira request failed', method, response.status);
    if (response.status === 429 || response.status >= 500) {
      throw new UserError('Jira is having a problem right now. Wait a minute, then try again.');
    }
    const detail = await response.json().catch(() => ({}));
    const reason = [...(detail.errorMessages ?? []), ...Object.values(detail.errors ?? {})].join(' ');
    if (response.status === 404) throw new UserError('Jira could not find that, or you do not have access to it.');
    if (response.status === 401 || response.status === 403) throw new UserError('You do not have permission to do that in Jira.');
    throw new UserError(reason ? `Jira refused the change: ${reason}` : 'Jira did not answer as expected. Try again.');
  }

  const toJob = (issue) => ({
    key: issue.key,
    projectKey: issue.fields.project.key,
    summary: issue.fields.summary,
    date: issue.fields.duedate,
    done: issue.fields.status.statusCategory.key === 'done',
    status: issue.fields.status.name,
    labels: issue.fields.labels ?? [],
    heat: issue.properties?.[JOB_PROPERTY] ?? null,
    blocks: (issue.fields.issuelinks ?? [])
      .filter((l) => l.type.name === BLOCKS && l.outwardIssue)
      .map((l) => l.outwardIssue.key),
  });
  const FIELDS = ['summary', 'duedate', 'status', 'project', 'issuelinks', 'labels'];

  return {
    async can(projectKey, permission) {
      const { permissions } = await call(
        route`/rest/api/3/mypermissions?projectKey=${projectKey}&permissions=${permission}`,
      );
      return permissions[permission]?.havePermission === true;
    },

    project: (keyOrId) => call(route`/rest/api/3/project/${keyOrId}`),

    async job(key) {
      return toJob(await call(route`/rest/api/3/issue/${key}?fields=${FIELDS.join(',')}&properties=${JOB_PROPERTY}`));
    },

    async jobs(projectKey, from, to) {
      const found = [];
      let nextPageToken;
      do {
        const page = await call(route`/rest/api/3/search/jql`, {
          method: 'POST',
          body: {
            jql: `project = "${projectKey.replace(/["\\]/g, '')}" AND duedate >= "${from}" AND duedate <= "${to}" ORDER BY duedate ASC`,
            fields: FIELDS,
            properties: [JOB_PROPERTY],
            maxResults: 100,
            ...(nextPageToken && { nextPageToken }),
          },
        });
        found.push(...page.issues.map(toJob));
        nextPageToken = page.nextPageToken;
      } while (nextPageToken);
      return found;
    },

    setFields: (key, fields) => call(route`/rest/api/3/issue/${key}`, { method: 'PUT', body: { fields } }),
    setHeat: (key, heat) =>
      call(route`/rest/api/3/issue/${key}/properties/${JOB_PROPERTY}`, { method: 'PUT', body: heat }),
    comment: (key, lines) =>
      call(route`/rest/api/3/issue/${key}/comment`, {
        method: 'POST',
        once: true,
        body: { body: { type: 'doc', version: 1, content: lines.map(paragraph) } },
      }),

    async create(projectId, issueTypeId, { summary, duedate, labels }, heat) {
      const { key } = await call(route`/rest/api/3/issue`, {
        method: 'POST',
        body: {
          fields: { project: { id: projectId }, issuetype: { id: issueTypeId }, summary, duedate, labels },
          properties: [{ key: JOB_PROPERTY, value: heat }],
        },
      });
      return key;
    },
    /** After this, `after` waits for `first`. */
    block: (first, after) =>
      call(route`/rest/api/3/issueLink`, {
        method: 'POST',
        body: { type: { name: BLOCKS }, inwardIssue: { key: first }, outwardIssue: { key: after } },
      }),
    async finish(key) {
      const { transitions } = await call(route`/rest/api/3/issue/${key}/transitions`);
      const done = transitions.find((t) => t.to.statusCategory.key === 'done');
      if (!done) throw new UserError(`${key} has no direct transition to a Done status.`);
      await call(route`/rest/api/3/issue/${key}/transitions`, { method: 'POST', body: { transition: { id: done.id } } });
    },
  };
}
