import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkJob, readPost, hoursAt } from '../src/eligibility.js';
import { JOBS } from '../src/jobs.js';

const statuses = (person, answers) => JOBS.map((j) => checkJob(j, person, answers).status);
const job = (id) => JOBS.find((j) => j.id === id);
const kenya = { country: 'KE', usAuthorized: false };

test('a student in Kenya', () => {
  assert.deepEqual(statuses(kenya), ['closed', 'open', 'ask', 'open', 'ask', 'open', 'closed', 'ask', 'closed', 'open', 'ask', 'closed', 'open']);
});
test('a student in the United States', () => {
  assert.deepEqual(statuses({ country: 'US', usAuthorized: true }), ['open', 'open', 'ask', 'closed', 'open', 'ask', 'open', 'open', 'closed', 'open', 'open', 'closed', 'open']);
});
test('a student in Germany is inside Europe', () => {
  assert.equal(checkJob(job(9), { country: 'DE' }).status, 'open');
});
test('US permission helps with permission rules, not with where you must live', () => {
  const p = { country: 'KE', usAuthorized: true };
  assert.equal(checkJob(job(7), p).status, 'open');
  assert.equal(checkJob(job(1), p).status, 'closed');
});
test('a "not required" label that the text contradicts is flagged', () => {
  assert.equal(checkJob(job(1), kenya).labelMisleads, true);
  assert.equal(checkJob(job(7), kenya).labelMisleads, false);
});
test('every closed answer quotes a sentence that is in the post', () => {
  for (const j of JOBS) {
    const r = checkJob(j, kenya);
    if (r.status === 'closed') for (const reason of r.reasons) assert.ok(j.description.includes(reason.quote), j.title);
  }
});
test('an employer answer replaces the guess, for that country only', () => {
  const answers = { '3:KE': 'yes' };
  assert.equal(checkJob(job(3), kenya, answers).status, 'open');
  assert.equal(checkJob(job(3), { country: 'NG' }, answers).status, 'ask');
});
test('no country chosen gives no verdict', () => {
  assert.equal(checkJob(job(1), { country: '' }).status, 'unset');
});
test('a post with no rule gives no facts', () => {
  assert.deepEqual(readPost(job(3).description), []);
});
test('working hours convert, in winter and summer', () => {
  assert.equal(hoursAt(job(3).hours, 'KE', new Date('2027-01-10')), '8 PM to 4 AM in Nairobi');
  assert.equal(hoursAt(job(3).hours, 'KE', new Date('2027-07-10')), '7 PM to 3 AM in Nairobi');
  assert.equal(hoursAt(job(3).hours, 'IN', new Date('2027-01-10')), '10:30 PM to 6:30 AM in Delhi');
});
