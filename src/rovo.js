// Tools for the Rovo agent and for MCP clients. Both use the same service as the screens.
import { clock, longDate } from './dates.js';
import { UserError } from './errors.js';
import { asUser } from './forge.js';

const tool = (run) => async (payload) => {
  try {
    return await run(payload);
  } catch (error) {
    if (error instanceof UserError) return { error: error.message };
    console.error('Tool failed', error.stack);
    return { error: 'Shadeline could not answer. Try again.' };
  }
};

function checked(value, pattern, message) {
  const key = String(value ?? '').trim().toUpperCase();
  if (!pattern.test(key)) throw new UserError(message);
  return key;
}
const projectKeyOf = (v) => checked(v, /^[A-Z][A-Z0-9_]+$/, 'Give a project key, for example RIV.');
const issueKeyOf = (v) => checked(v, /^[A-Z][A-Z0-9_]+-\d+$/, 'Give a work item key, for example RIV-12.');

const NOT_SET_UP = 'This project has no site yet. A project administrator can set it on the Shadeline page.';
async function readyBoard(projectKey) {
  const board = await asUser.board(projectKeyOf(projectKey));
  if (!board.ready) throw new UserError(NOT_SET_UP);
  return board;
}

const sourceText = (s) =>
  s.sample
    ? `Sample forecast for ${s.place}, recorded ${s.recorded}. Not live weather.`
    : `Live forecast for ${s.place} from Open-Meteo, 31 model runs.`;

const brief = (j) => ({
  key: j.key,
  summary: j.summary,
  planned: `${longDate(j.date)} (${j.date}) at ${clock(j.start)}`,
  person: j.person?.name ?? null,
  verdict: j.verdict,
  why: j.explanation,
  ...(j.runs && { forecastAgreement: `Safe in ${j.runs.safe} of ${j.runs.total} forecast runs` }),
  saferOptions: j.options.map((o) => ({ optionId: o.id, change: o.text })),
});

export const getHeatPlan = tool(async ({ projectKey }) => {
  const board = await readyBoard(projectKey);
  return { forecast: sourceText(board.source), jobsToChange: board.toChange, jobs: board.jobs.map(brief) };
});

export const checkJobHeat = tool(async ({ issueKey }) => {
  const view = await asUser.job(issueKeyOf(issueKey));
  if (!view.ready) throw new UserError(NOT_SET_UP);
  if (!view.job) throw new UserError('This work item has no heat plan. Someone can add one in its Shadeline panel.');
  return { forecast: sourceText(view.source), ...brief(view.job) };
});

export const getCrewReadiness = tool(async ({ projectKey }) => {
  const { crew } = await readyBoard(projectKey);
  return {
    crew: crew.map((p) => ({ name: p.name, readiness: p.explanation, basedOn: p.evidence.map((e) => e.key) })),
  };
});

export const changeJobPlan = tool(({ issueKey, optionId }) =>
  asUser.applyOption(issueKeyOf(issueKey), String(optionId ?? '').trim()),
);
