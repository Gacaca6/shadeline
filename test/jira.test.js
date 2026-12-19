import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createJira } from '../src/adapters/jira.js';
import { UserError } from '../src/errors.js';

const route = (parts, ...values) => String.raw({ raw: parts }, ...values);
function jiraAnswering(...answers) {
  const sent = [];
  const request = async (path, options) => {
    sent.push({ path, ...options });
    const { status, body = {} } = answers[Math.min(sent.length, answers.length) - 1];
    return { status, ok: status < 400, json: async () => body };
  };
  return { sent, jira: createJira({ request, route, wait: async () => {} }) };
}
const DATABASE = { status: 500, body: { errorMessages: ['Caught PSQLException for select'] } };
const fields = { summary: 'Dig', duedate: '2026-07-01', labels: [] };

test('a moment of trouble in Jira is tried again', async () => {
  const { jira, sent } = jiraAnswering(DATABASE, { status: 201, body: { key: 'A-1' } });
  assert.equal(await jira.create('1', '2', fields, { start: 8 }), 'A-1');
  assert.equal(sent.length, 2);
});

test('lasting trouble is explained without database text', async () => {
  const { jira, sent } = jiraAnswering(DATABASE);
  await assert.rejects(jira.setFields('A-1', {}), (e) => e instanceof UserError && !/SQL/.test(e.message));
  assert.equal(sent.length, 3);
});

test('a comment is never sent twice, and a refusal is not repeated', async () => {
  const comment = jiraAnswering(DATABASE);
  await assert.rejects(comment.jira.comment('A-1', ['Hello']), UserError);
  assert.equal(comment.sent.length, 1);
  const refused = jiraAnswering({ status: 400, body: { errors: { duedate: 'Not on this screen.' } } });
  await assert.rejects(refused.jira.setFields('A-1', {}), /Not on this screen/);
  assert.equal(refused.sent.length, 1);
});
