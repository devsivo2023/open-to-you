// The rules behind the answer. No page code in here, so it can be tested alone.
import { COUNTRIES, countriesIn, inSentence } from './places.js';

export const splitSentences = (text) => text.match(/[^.!?]+(?:\b[A-Z]\.)*[^.!?]*[.!?]+/g)?.map((s) => s.trim()) ?? [text];

// Each pattern turns one sentence of a post into a fact. First match wins.
const PATTERNS = [
  { kind: 'worldwide', test: /\b(any country|anywhere in the world|worldwide)\b/i },
  { kind: 'authorized', test: /\b(authorized|authorised|right) to work in\b/i },
  { kind: 'some', test: /\bhire in\b.*\bincluding\b/i },
  { kind: 'only', test: /\b(must (be|live) (based |located )?in|completed from within|open to applicants in|only hire in)\b/i },
  { kind: 'pay', test: /\b(SSN|ITIN|US tax number|US bank account)\b/ },
  { kind: 'visa', test: /\bsponsor (a |your |work )?visas?\b/i },
];

export function readPost(text) {
  const facts = [];
  for (const quote of splitSentences(text)) {
    const hit = PATTERNS.find((p) => p.test.test(quote));
    if (hit) facts.push({ kind: hit.kind, quote, places: countriesIn(quote) });
  }
  return facts;
}

const list = (codes) => new Intl.ListFormat('en', { type: 'disjunction' }).format(codes.map(inSentence));

// One fact, seen by one person: does it open the door, close it, or leave a question?
function judge(fact, person, job) {
  const here = person.country;
  const place = inSentence(here);
  switch (fact.kind) {
    case 'worldwide':
      return { effect: 'open', why: 'They take people from any country.' };
    case 'only':
      return fact.places.includes(here)
        ? { effect: 'open', why: `They take people in ${place}.` }
        : { effect: 'closed', why: `${job.remote ? 'The work is remote, but you' : 'You'} have to be in ${placesWanted(fact)}.` };
    case 'some':
      return fact.places.includes(here)
        ? { effect: 'open', why: `They name ${place} as a country they hire in.` }
        : { effect: 'ask', why: `They hire in several countries but don’t name ${place}.` };
    case 'authorized': {
      const ok = fact.places.includes(here) || (fact.places.includes('US') && person.usAuthorized);
      return ok
        ? { effect: 'open', why: `You can already work in ${placesWanted(fact)}.` }
        : { effect: 'closed', why: `You need permission to work in ${placesWanted(fact)}, and they don’t offer to help with it.` };
    }
    case 'pay':
      return here === 'US'
        ? { effect: 'none' }
        : { effect: 'ask', why: 'They pay through a US tax number (SSN or ITIN), which you may not have.' };
    case 'visa':
      return job.country === here
        ? { effect: 'none' }
        : { effect: 'open', why: `You’d move to ${job.city}, and they help with the visa.` };
  }
}

const placesWanted = (fact) => {
  const named = fact.quote.match(/\b(Europe|Africa|East Africa|Latin America|Asia)\b/);
  return named ? named[0] : list(fact.places);
};

// status is one of: open, closed, ask. Every reason keeps the sentence it came from.
export function checkJob(job, person, answers = {}) {
  if (!person.country) return { status: 'unset', reasons: [] };

  const answer = answers[`${job.id}:${person.country}`];
  if (answer === 'yes' || answer === 'no') {
    return {
      status: answer === 'yes' ? 'open' : 'closed',
      answered: true,
      reasons: [{ why: `The employer answered: ${answer === 'yes' ? 'yes, you can' : 'no, you can’t'} apply from ${inSentence(person.country)}.` }],
    };
  }

  const facts = readPost(job.description);
  const hasVisaHelp = facts.some((f) => f.kind === 'visa');
  const judged = facts
    .filter((f) => !(f.kind === 'authorized' && hasVisaHelp))
    .map((f) => ({ ...judge(f, person, job), quote: f.quote }))
    .filter((r) => r.effect !== 'none');

  if (!job.remote) {
    const local = job.country === person.country || (job.country === 'US' && person.usAuthorized);
    if (local) judged.push({ effect: 'open', why: `The work is in ${job.city}, and you can already work there.` });
    else if (!hasVisaHelp) judged.push({ effect: 'ask', why: `You’d have to move to ${job.city}, and the post doesn’t say if they help with a visa.` });
  }

  const status = ['closed', 'ask', 'open'].find((s) => judged.some((r) => r.effect === s)) ?? 'ask';
  const reasons = judged.filter((r) => r.effect === status).map(({ why, quote }) => ({ why, quote }));
  if (!reasons.length) {
    reasons.push({ why: `The post says remote, but not where you can live while you do it.` });
  }

  // The label that says "not required" while the text rules the person out.
  const labelMisleads = status === 'closed' && job.usAuthLabel === 'not required';
  return { status, reasons, labelMisleads };
}

// "9 AM to 5 PM Pacific" in the student's own time.
export function hoursAt(hours, country, on = new Date()) {
  if (!hours || !country) return null;
  const to = COUNTRIES[country].tz;
  if (to === hours.tz) return null;
  const at = (h) => {
    const shown = new Intl.DateTimeFormat('en-US', { timeZone: hours.tz, hour: 'numeric', hourCycle: 'h23' });
    const guess = Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), on.getUTCDate(), h);
    const off = (h - Number(shown.format(guess)) + 36) % 24 - 12;
    return new Intl.DateTimeFormat('en-US', { timeZone: to, hour: 'numeric', minute: '2-digit' })
      .format(guess + off * 3600e3).replace(':00', '').replace(/\u202f/g, ' ');
  };
  return `${at(hours.start)} to ${at(hours.end)} in ${COUNTRIES[country].city}`;
}
