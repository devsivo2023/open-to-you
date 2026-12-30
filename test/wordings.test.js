// Made-up sentences, one per kind of wording. Each is read as a whole post.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkJob, splitSentences } from '../src/eligibility.js';

const kenya = { country: 'KE', usAuthorized: false };
const us = { country: 'US', usAuthorized: true };
const remote = (description, more = {}) => ({ id: 99, remote: true, usAuthLabel: 'unknown', description, ...more });
const chicago = (description, more = {}) => ({ id: 98, remote: false, city: 'Chicago', country: 'US', usAuthLabel: 'unknown', description, ...more });
const status = (job, person = kenya) => checkJob(job, person).status;

// ---- Visas ----
for (const no of ['We do not sponsor visas.', 'We don’t sponsor work visas.', 'We are unable to sponsor visas.', 'We cannot sponsor a visa for this role.', 'We are not able to offer visa sponsorship.', 'No visa sponsorship.', 'Visa sponsorship is not available.']) {
  test(`no visa help, onsite: ${no}`, () => {
    const r = checkJob(chicago(no), kenya);
    assert.equal(r.status, 'closed');
    assert.equal(r.reasons[0].quote, no);
    assert.equal(status(chicago(no), us), 'open');
  });
}
test('no visa help does not hide a permission rule', () => {
  assert.equal(status(remote('You must be authorized to work in the United States. We do not sponsor visas.')), 'closed');
});
test('no visa help alone leaves a remote job unclear, and does not undo a clear yes', () => {
  assert.equal(status(remote('We do not sponsor visas.')), 'ask');
  assert.equal(status(remote('We hire contractors in any country. We do not sponsor visas.')), 'open');
});
test('real visa help still opens an onsite job', () => {
  assert.equal(status(chicago('We sponsor work visas.')), 'open');
});
test('visa help on a remote job is a question, not a yes', () => {
  const r = checkJob(remote('We sponsor work visas.'), kenya);
  assert.equal(r.status, 'ask');
  assert.doesNotMatch(r.reasons[0].why, /undefined/);
});

// ---- The six wordings the scout found, in made-up sentences ----
for (const [text, fromKenya, fromUs] of [
  ['Must live and work in the United States, United Kingdom or Canada.', 'closed', 'open'],
  ['You must reside within the contiguous United States.', 'closed', 'open'],
  ['US Citizenship required.', 'closed', 'ask'],
  ['All tasks must be performed while residing in Florida, Massachusetts or Texas.', 'closed', 'ask'],
  ['Remote (US-Based).', 'closed', 'open'],
  ['We work with freelancers around the world.', 'open', 'open'],
]) {
  test(`wording: ${text}`, () => {
    const r = checkJob(remote(text), kenya);
    assert.equal(r.status, fromKenya);
    assert.equal(r.reasons[0].quote, text);
    assert.equal(status(remote(text), us), fromUs);
  });
}
test('states are named in the reason', () => {
  assert.match(checkJob(remote('You must be based in Florida or Texas.'), kenya).reasons[0].why, /Florida or Texas/);
});
test('"US" in capitals is the country, "us" is not', () => {
  assert.equal(status(remote('You must be based in the US.')), 'closed');
  assert.equal(status(remote('You must be based in Kenya to join us.'), us), 'closed');
});

// ---- Sentences that look like a rule and are not ----
for (const text of ['US citizenship is not required.', 'You do not need to be authorized to work in the United States.', 'We are a US-based company.', 'We are a worldwide leader in maps.', 'You will support customers around the world.', 'You must be in good spirits before noon.', 'This role is not open worldwide.', 'We cannot hire worldwide.']) {
  test(`unclear, so ask: ${text}`, () => assert.equal(status(remote(text)), 'ask'));
}
test('countries they cannot hire in', () => {
  const text = 'We cannot hire in some countries, including Kenya and Ghana.';
  assert.equal(status(remote(text)), 'closed');
  assert.equal(status(remote(text), { country: 'IN' }), 'ask');
  assert.equal(status(remote('We hire in any country except Kenya.')), 'closed');
  assert.equal(status(remote('We hire in any country except Kenya.'), { country: 'GH' }), 'open');
});
test('one sentence that opens and limits is a question', () => {
  assert.equal(status(remote('Work from anywhere in the world if you are authorized to work in the United States.')), 'ask');
});
test('a rule whose place we cannot read is a question', () => {
  assert.equal(status(remote('You must be based in Australia.')), 'ask');
  assert.equal(status(remote('You must be authorized to work in your country.')), 'ask');
});

// ---- Location line and label ----
test('a location line naming another country makes a silent post a question, and says why', () => {
  const r = checkJob(remote('Fix bugs and write tests.', { location: 'Remote, United States', usAuthLabel: 'not required' }), kenya);
  assert.equal(r.status, 'ask');
  assert.equal(r.reasons[0].quote, 'Remote, United States');
  assert.equal(r.reasons[0].from, 'location');
  assert.match(r.reasons[0].why, /label/);
});
test('a clear yes in the post stays, with a warning about the location line', () => {
  const r = checkJob(remote('We work with freelancers around the world.', { location: 'Remote, United States' }), kenya);
  assert.equal(r.status, 'open');
  assert.equal(r.locationDiffers, true);
});
test('a location line that sets a limit closes a silent post', () => {
  const r = checkJob(remote('Fix bugs.', { location: 'Remote (US-based)', usAuthLabel: 'not required' }), kenya);
  assert.equal(r.status, 'closed');
  assert.equal(r.labelMisleads, true);
});
test('a limit in the location line against a yes in the post is a question', () => {
  assert.equal(status(remote('We hire contractors in any country.', { location: 'Remote (US-based)' })), 'ask');
});
test('a location line that names your country', () => {
  const r = checkJob(remote('Fix bugs.', { location: 'Remote, Kenya' }), kenya);
  assert.equal(r.status, 'open');
  assert.equal(r.locationDiffers, false);
});
test('a "required" label against a yes in the post is a question', () => {
  const job = remote('We hire contractors in any country.', { usAuthLabel: 'required' });
  assert.equal(status(job), 'ask');
  assert.equal(status(job, us), 'open');
});

// ---- Splitting a post into sentences ----
test('no words are lost, even without a final full stop', () => {
  assert.deepEqual(splitSentences('We build maps. US Citizenship required'), ['We build maps.', 'US Citizenship required']);
});
test('U.S. and U.K. do not end a sentence', () => {
  assert.deepEqual(splitSentences('U.S. citizenship required. You must live in the U.S. or the U.K. to apply.'), ['U.S. citizenship required.', 'You must live in the U.S. or the U.K. to apply.']);
  assert.deepEqual(splitSentences('You must live in the U.S. We pay weekly.'), ['You must live in the U.S.', 'We pay weekly.']);
});
test('a US label says nothing about an onsite job in another country', () => {
  const london = { ...chicago('We do not sponsor visas.', { usAuthLabel: 'not required' }), city: 'London', country: 'GB' };
  assert.equal(checkJob(london, kenya).labelMisleads, false);
});
