// The rules behind the answer. No page code in here, so it can be tested alone.
import { COUNTRIES, countriesIn, inSentence, statesIn } from './places.js';

// A new sentence starts after . ! or ?, but the dots in "U.S." don't end one unless a usual opening word follows.
const BREAK = /(?<=[.!?])(?<!\b[A-Z]\.)\s+|(?<=\b[A-Z]\.)\s+(?=(?:We|You|The|This|Our|It|If|All|No|Must|Applicants)\b)/;
export const splitSentences = (text) => text.trim().split(BREAK);

// "not", a few words, then the word it turns around: "do not sponsor", "are unable to offer visa sponsorship".
const not = (words) => new RegExp(`(?:\\b(?:not|cannot|unable to|no|never|without)|n['’]t)\\s+(?:[\\w-]+\\s+){0,3}?(?:${words})`, 'i');
const any = (...tests) => (s) => tests.some((t) => t.test(s));

const US = '(?:US|U\\.S\\.|USA|United States)';
const EVERYWHERE = '(?:any country|worldwide|around the world)';
const PEOPLE = '(?:open|hire|hiring|freelancers?|contractors?|applicants?|candidates?|apply|work from|remote)';

// Each pattern turns one sentence of a post into a fact. First match wins, so the "no" wordings come first.
const LIMITS = [
  { kind: 'authorized', test: (s) => /\b(authorized|authorised|right) to work in\b/i.test(s) && !/\b(not|n['’]t|no)\s+(need|have|required)\s+to\s+(be|have)\b/i.test(s) },
  { kind: 'citizen', test: (s) => new RegExp(`\\b${US}\\s+citizen(ship|s)?\\b.*\\b(required|only|must)\\b|\\bmust\\b.*\\b${US}\\s+citizen`, 'i').test(s) && !/\b(not|n['’]t)\b/i.test(s) },
  { kind: 'only', test: any(
    /\bmust (be|live|reside)( and work)? (based |located |living |residing )?(with)?in\b/i,
    /\b(completed|performed|done) (from within|while (residing|living) in)\b/i,
    /\bonly hire in\b/i,
    /(?<!\bnot )\bopen to applicants in\b/i,
    /\bremote\s*[(,–-]?\s*(US|U\.S\.|USA|UK|United States|United Kingdom)[- ](based|only)\b/i,
  ) },
];
const PATTERNS = [
  { kind: 'except', test: any(not('hire in'), /\bnot open to applicants in\b/i) },
  { kind: 'some', test: any(/\bhire in\b.*\bincluding\b/i) },
  { kind: 'pay', test: any(/\b(SSN|ITIN|US tax number|US bank account)\b/) },
  { kind: 'no visa', test: any(not('sponsor (?:[\\w-]+ )?visas?|visa sponsorship'), /\bvisa sponsorship (is |are )?(not|n['’]t|unavailable)\b/i) },
  { kind: 'visa', test: any(/\bsponsor (a |your |work )?visas?\b/i) },
];
const saysEverywhere = (s) => (/\banywhere in the world\b/i.test(s) || new RegExp(`\\b${PEOPLE}(?:\\s+(?!customers|clients|users)[\\w-]+){0,3}\\s+${EVERYWHERE}\\b`, 'i').test(s));
const deniesEverywhere = any(not('open|hire|hiring|accept|available|work'));

function kindOf(sentence) {
  const limit = LIMITS.find((p) => p.test(sentence))?.kind;
  if (saysEverywhere(sentence)) {
    if (limit) return 'mixed';
    return deniesEverywhere(sentence) ? undefined : 'worldwide';
  }
  return limit ?? PATTERNS.find((p) => p.test(sentence))?.kind;
}

export function readPost(text) {
  const facts = [];
  for (const quote of splitSentences(text)) {
    const kind = kindOf(quote);
    if (!kind) continue;
    // "Any country except Kenya": what follows "except" is left out, not named.
    const [named, ...left] = quote.split(/\b(?:except|excluding|other than)\b/i);
    facts.push({ kind, quote, places: countriesIn(named), states: statesIn(named), excluded: countriesIn(left.join(' ')) });
  }
  return facts;
}

const either = (names) => new Intl.ListFormat('en', { type: 'disjunction' }).format(names);
const list = (codes) => either(codes.map(inSentence));

const placesWanted = (fact) => {
  const region = fact.quote.match(/\b(Europe|East Africa|Africa|Latin America|Asia)\b/);
  if (region) return region[0];
  return fact.places.length ? list(fact.places) : either(fact.states);
};

// One fact, seen by one person: does it open the door, close it, or leave a question?
// A "maybe" only counts when nothing else in the post settles it.
function judge(fact, person, job) {
  const here = person.country;
  const place = inSentence(here);
  const unread = !fact.places.length && !fact.states.length;
  if (fact.excluded.includes(here)) return { effect: 'closed', why: `They leave out ${place}.` };
  switch (fact.kind) {
    case 'worldwide':
      return { effect: 'open', why: 'They take people from any country.' };
    case 'mixed':
      return { effect: 'ask', why: 'This says people can be anywhere, and sets a limit too.' };
    case 'only':
      if (fact.places.includes(here)) return { effect: 'open', why: `They take people in ${place}.` };
      if (unread) return { effect: 'ask', why: 'They limit where you can be, but we couldn’t match the place to a country on our list.' };
      if (here === 'US' && fact.states.length) return { effect: 'ask', why: `They only take people in ${either(fact.states)}, so check your state.` };
      return { effect: 'closed', why: `${job.remote ? 'The work is remote, but you' : 'You'} have to be in ${placesWanted(fact)}.` };
    case 'except':
      return fact.places.includes(here)
        ? { effect: 'closed', why: `They name ${place} as a country they can’t hire in.` }
        : { effect: 'maybe', why: `They can’t hire in some countries, and don’t say if ${place} is one.` };
    case 'some':
      return fact.places.includes(here)
        ? { effect: 'open', why: `They name ${place} as a country they hire in.` }
        : { effect: 'ask', why: `They hire in several countries but don’t name ${place}.` };
    case 'authorized': {
      if (!fact.places.length) return { effect: 'ask', why: 'You need permission to work, but we couldn’t tell in which country.' };
      const ok = fact.places.includes(here) || (fact.places.includes('US') && person.usAuthorized);
      return ok
        ? { effect: 'open', why: `You can already work in ${placesWanted(fact)}.` }
        : { effect: 'closed', why: `You need permission to work in ${placesWanted(fact)}, and they don’t offer to help with it.` };
    }
    case 'citizen':
      return here === 'US' || person.usAuthorized
        ? { effect: 'ask', why: 'You have to be a US citizen. Permission to work in the US isn’t enough.' }
        : { effect: 'closed', why: 'You have to be a US citizen.' };
    case 'pay':
      return here === 'US'
        ? { effect: 'none' }
        : { effect: 'ask', why: 'They pay through a US tax number (SSN or ITIN), which you may not have.' };
    case 'visa':
      if (job.remote) return { effect: 'maybe', why: 'They help with visas, so they may expect you to move.' };
      return job.country === here
        ? { effect: 'none' }
        : { effect: 'open', why: `You’d move to ${job.city}, and they help with the visa.` };
    case 'no visa':
      if (job.remote) return here === 'US' || person.usAuthorized ? { effect: 'none' } : { effect: 'maybe', why: `They don’t help with visas, and don’t say if you can work from ${place}.` };
      return isLocal(job, person)
        ? { effect: 'none' }
        : { effect: 'closed', why: `You’d have to move to ${job.city}, and they don’t help with a visa.` };
  }
}

const isLocal = (job, person) => job.country === person.country || (job.country === 'US' && person.usAuthorized);

// The line under the title, such as "Remote, United States". It can set a rule, or only hint at one.
function judgeLocation(job, person) {
  if (!job.remote || !job.location) return [];
  const from = { quote: job.location, from: 'location' };
  const facts = readPost(job.location);
  if (facts.length) return facts.map((f) => ({ ...judge(f, person, job), ...from }));
  const places = countriesIn(job.location);
  if (!places.length) return [];
  if (places.includes(person.country)) return [{ effect: 'open', why: `The location line names ${inSentence(person.country)}.`, ...from }];
  const label = job.usAuthLabel === 'not required' && places.includes('US') ? 'The label says US work authorization isn’t required, but the' : 'The';
  return [{ effect: 'maybe', why: `${label} location line only names ${list(places)}. The post doesn’t say if you have to be there.`, ...from }];
}

// status is one of: open, closed, ask. Every reason keeps the words it came from.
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
    .map((f) => ({ ...judge(f, person, job), quote: f.quote }));

  if (!job.remote) {
    if (isLocal(job, person)) judged.push({ effect: 'open', why: `The work is in ${job.city}, and you can already work there.` });
    else if (!hasVisaHelp && !facts.some((f) => f.kind === 'no visa')) judged.push({ effect: 'ask', why: `You’d have to move to ${job.city}, and the post doesn’t say if they help with a visa.` });
  }

  const postSaysYes = judged.some((r) => r.effect === 'open') && !judged.some((r) => r.effect === 'closed');
  const canWorkInUS = person.country === 'US' || person.usAuthorized;
  if (postSaysYes && job.usAuthLabel === 'required' && !canWorkInUS && !hasVisaHelp) {
    judged.push({ effect: 'ask', why: 'The post sounds open to you, but the label says US work authorization is required.' });
  }

  // When the location line and the post pull in opposite directions, neither one wins.
  const line = judgeLocation(job, person);
  judged.push(...line.map((r) => (r.effect === 'closed' && postSaysYes ? { ...r, effect: 'ask', why: `The post sounds open to you, but the location line doesn’t. ${r.why}` } : r)));

  const effect = ['closed', 'ask', 'open', 'maybe'].find((e) => judged.some((r) => r.effect === e));
  const status = effect === undefined || effect === 'maybe' ? 'ask' : effect;
  const reasons = judged.filter((r) => r.effect === effect).map(({ why, quote, from }) => ({ why, quote, from }));
  if (!effect) {
    reasons.push({ why: 'The post says remote, but not where you can live while you do it.' });
  }

  // The label that says "not required" while the text rules the person out.
  const labelMisleads = status === 'closed' && job.usAuthLabel === 'not required' && (job.remote || job.country === 'US');
  const locationDiffers = status === 'open' && line.some((r) => r.effect === 'maybe');
  return { status, reasons, labelMisleads, locationDiffers };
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
