import { JOBS } from './jobs.js';
import { COUNTRIES, inSentence } from './places.js';
import { checkJob, hoursAt, splitSentences } from './eligibility.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---- What the page remembers (in this browser only) ----
const KEY = 'open-to-you';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const saved = load();
const state = {
  country: saved.country in COUNTRIES || saved.country === '' ? saved.country : 'KE',
  usAuthorized: Boolean(saved.usAuthorized),
  asked: saved.asked ?? {},     // "jobId:country" -> true once the question is sent
  answers: saved.answers ?? {}, // "jobId:country" -> "yes" or "no"
  show: 'all', query: '', job: 1, writing: false,
};
const save = () => {
  const { country, usAuthorized, asked, answers } = state;
  try { localStorage.setItem(KEY, JSON.stringify({ country, usAuthorized, asked, answers })); } catch { /* private window */ }
};

const key = (job) => `${job.id}:${state.country}`;
const check = (job) => checkJob(job, state, state.answers);
const place = () => inSentence(state.country);

const ICON = {
  open: '<path d="M4 10.5l4 4 8-9"/>',
  closed: '<path d="M5 5l10 10M15 5L5 15"/>',
  ask: '<path d="M7 7.5a3 3 0 1 1 4.2 2.8c-.8.4-1.2.9-1.2 1.9M10 15.4v.1"/>',
};
const icon = (s) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[s]}</svg>`;
const TAG = {
  open: () => `Open to ${place()}`,
  closed: () => `Not open to ${place()}`,
  ask: (job) => (state.asked[key(job)] ? 'Question sent' : 'Ask first'),
};
const logo = (job) => `<span class="logo" style="background:${job.color}" aria-hidden="true">${esc(job.employer[0])}</span>`;
const where = (job) => (job.remote ? job.location ?? 'Remote' : `Onsite in ${job.city}`);

// ---- Filters ----
const matches = (job) => `${job.title} ${job.employer} ${job.description}`.toLowerCase().includes(state.query);
const CHIPS = { all: 'All jobs', open: 'Open to me', ask: 'Ask first', closed: 'Not open to me' };

function drawFilters() {
  const from = $('from');
  from.innerHTML = state.country ? `<i>Applying from</i> <b>${esc(COUNTRIES[state.country].name)}</b> ▾` : 'Where are you applying from? ▾';
  from.classList.toggle('need', !state.country);
  const found = JOBS.filter(matches);
  $('chips').innerHTML = Object.entries(CHIPS).filter(([k]) => k === 'all' || state.country).map(([k, name]) => {
    const n = k === 'all' ? found.length : found.filter((j) => check(j).status === k).length;
    return `<button class="chip" data-show="${k}" aria-pressed="${state.show === k}">${name} <span>${n}</span></button>`;
  }).join('');
}

function drawList() {
  const jobs = JOBS.filter(matches).filter((j) => state.show === 'all' || check(j).status === state.show);
  $('count').textContent = `${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}`;
  $('jobs').innerHTML = jobs.map((job) => {
    const { status } = check(job);
    return `<li><button class="row" data-job="${job.id}" aria-current="${job.id === state.job}">
      ${logo(job)}<span><span class="who">${esc(job.employer)}</span>
      <span class="what">${esc(job.title)}</span>
      <span class="meta">${job.pay} · ${job.type} · ${esc(where(job))}</span>
      ${status === 'unset' ? '' : `<span class="tag ${status}">${icon(status)}${TAG[status](job)}</span>`}</span></button></li>`;
  }).join('') || `<li class="empty"><b>No jobs here</b><p>${state.query ? 'Try a shorter search, or look at all jobs.' : 'Nothing matches this filter right now.'}</p><button class="btn" id="reset">Show all jobs</button></li>`;
}

// ---- Job details ----
const question = (job) => {
  const ask = job.remote
    ? `Your post says the work is remote, but not where applicants can live. Can I apply from ${place()}?`
    : `Your post says the work is in ${job.city}. Can I apply from ${place()}, and would you help with a visa?`;
  const [first] = check(job).reasons;
  const about = /SSN/.test(first.why) ? `Your post asks for a US tax number before payment. Can I apply from ${place()} and be paid another way?`
    : first.quote ? `Your ${first.from === 'location' ? 'location line' : 'post'} says “${first.quote}”${first.from === 'location' ? '.' : ''} Can I apply from ${place()}?`
    : ask;
  return `Hello,\n\nI’m interested in the ${job.title} job. ${about}\n\nThank you,\nWanjiru`;
};

function verdict(job) {
  if (!state.country) {
    return `<section class="verdict"><div class="body"><p><strong>Can you apply for this job?</strong></p><p>Tell us where you’re applying from and we’ll check the post for you.</p><button class="btn dark" data-do="pick">Choose your country</button></div></section>`;
  }
  const r = check(job);
  const sent = state.asked[key(job)];
  const title = { open: `Yes, you can apply from ${place()}`, closed: `You can’t apply from ${place()}`, ask: r.reasons.some((x) => x.quote) ? `Check one thing before applying from ${place()}` : `The post doesn’t say if you can apply from ${place()}` }[r.status];
  const reasons = r.reasons.map(({ why, quote, from }) => `<p>${esc(why)}</p>${quote ? `<blockquote><cite>From the ${from === 'location' ? 'location line' : 'post'}</cite>“${esc(quote)}”</blockquote>` : ''}`).join('');
  const quoted = r.reasons.some((x) => x.quote);

  let next = '';
  if (r.status === 'closed') next = '<button class="btn" data-do="open-only">Show jobs open to me</button>';
  if (r.status === 'ask' && !sent && !state.writing) next = '<button class="btn dark" data-do="write">Ask the employer</button>';
  if (r.status === 'ask' && !sent && state.writing) {
    next = `<div class="composer"><label for="msg">Your question to ${esc(job.employer)}</label><textarea id="msg">${esc(question(job))}</textarea>
      <p class="hint">Their answer will show on this job for everyone applying from ${place()}.</p>
      <div class="acts" style="border:0;padding:0"><button class="btn dark" data-do="send">Send question</button><button class="btn" data-do="cancel">Cancel</button></div></div>`;
  }
  if (r.status === 'ask' && sent) {
    next = `<p><strong>Question sent.</strong> We’ll tell you when ${esc(job.employer)} answers.</p>
      <div class="demo"><span>For this demo, choose their answer:</span><button class="btn" data-do="yes">They say yes</button><button class="btn" data-do="no">They say no</button></div>`;
  }
  return `<section class="verdict" aria-label="Can you apply from ${esc(place())}?">
    <header class="${r.status}">${icon(r.status)}<span>${title}</span></header>
    <div class="body">${reasons}
    ${r.labelMisleads ? '<p class="warn"><strong>The label is misleading here.</strong> It says US work authorization isn’t required, but the post still limits where you can be.</p>' : ''}
    ${r.locationDiffers ? `<p class="warn"><strong>The location line says something else.</strong> It reads “${esc(job.location)}”, but the post is clear.</p>` : ''}
    ${quoted ? '<button class="link" data-do="find">${r.reasons[0].from === 'location' ? 'Find it on the page' : 'Find it in the post'}</button>' : ''}${next}</div></section>`;
}

function drawDetail() {
  const job = JOBS.find((j) => j.id === state.job);
  const quotes = check(job).reasons.map((r) => r.quote).filter(Boolean);
  const local = hoursAt(job.hours, state.country);
  $('detail').innerHTML = `
    <button class="btn back" data-do="back">‹ All jobs</button>
    <div class="emp">${logo(job)}<div><b>${esc(job.employer)}</b>${esc(job.industry)}</div></div>
    <h2>${esc(job.title)}</h2>
    <p class="dates">Posted ${job.posted} · Apply by ${job.applyBy}</p>
    <div class="acts"><button class="btn" data-do="save">Save</button><button class="btn dark" data-do="apply">Apply</button></div>
    ${verdict(job)}
    <section class="glance"><h3>At a glance</h3>
      <p>${job.pay}</p><p>${quotes.includes(job.location) ? `<mark>${esc(where(job))}</mark>` : esc(where(job))}</p><p>${job.kind}<small>${job.type}</small></p>
      ${job.hours ? `<p>${job.hours.label}${local ? `<small>That’s ${local}</small>` : ''}</p>` : ''}
      <p>US work authorization ${job.usAuthLabel === 'unknown' ? 'requirements unknown' : job.usAuthLabel}</p></section>
    <section class="desc"><h3>Job description</h3><p>${splitSentences(job.description).map((s) => (quotes.includes(s) ? `<mark>${esc(s)}</mark>` : esc(s))).join(' ')}</p></section>`;
}

const draw = () => { drawFilters(); drawList(); drawDetail(); save(); };

let hide;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('on');
  clearTimeout(hide);
  hide = setTimeout(() => $('toast').classList.remove('on'), 3200);
}

// ---- What people can press ----
const panel = (open) => {
  $('panel').hidden = !open;
  $('from').setAttribute('aria-expanded', open);
  if (open) $('country').focus();
};

const ACTIONS = {
  pick: () => { back(); panel(true); },
  'open-only': () => { state.show = 'open'; draw(); back(); $('jobs').querySelector('button')?.focus(); },
  write: () => { state.writing = true; drawDetail(); $('msg').focus(); },
  cancel: () => { state.writing = false; drawDetail(); },
  send: (job) => { state.writing = false; state.asked[key(job)] = true; draw(); $('detail').focus(); toast('Demo: no message left this page.'); },
  yes: (job) => { state.answers[key(job)] = 'yes'; draw(); $('detail').focus(); },
  no: (job) => { state.answers[key(job)] = 'no'; draw(); $('detail').focus(); },
  find: () => {
    const m = $('detail').querySelector('mark');
    m.scrollIntoView({ block: 'center', behavior: 'smooth' });
    m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash');
  },
  save: () => toast('Saving isn’t part of this prototype.'),
  apply: () => toast('Applying isn’t part of this prototype.'),
  back: () => { back(); $('jobs').querySelector('[aria-current=true]')?.focus(); },
};
function back() { $('split').classList.remove('viewing'); }

$('detail').addEventListener('click', (e) => {
  const what = e.target.closest('[data-do]')?.dataset.do;
  // Stop here, so opening the picker isn't undone by the "click outside" rule below.
  if (what) { e.stopPropagation(); ACTIONS[what](JOBS.find((j) => j.id === state.job)); }
});
$('jobs').addEventListener('click', (e) => {
  if (e.target.id === 'reset') { state.show = 'all'; state.query = $('q').value = ''; draw(); return; }
  const row = e.target.closest('[data-job]');
  if (!row) return;
  state.job = Number(row.dataset.job); state.writing = false;
  draw();
  $('split').classList.add('viewing');
  $('detail').scrollTop = 0;
  $('detail').focus();
});
$('chips').addEventListener('click', (e) => {
  const chip = e.target.closest('[data-show]');
  if (!chip) return;
  state.show = chip.dataset.show; draw();
  $('chips').querySelector(`[data-show=${state.show}]`).focus();
});
$('q').addEventListener('input', (e) => { state.query = e.target.value.trim().toLowerCase(); drawFilters(); drawList(); });
$('from').addEventListener('click', () => panel($('panel').hidden));
$('done').addEventListener('click', () => { panel(false); $('from').focus(); });
$('country').addEventListener('change', (e) => { state.country = e.target.value; state.show = 'all'; state.writing = false; draw(); });
$('usauth').addEventListener('change', (e) => { state.usAuthorized = e.target.checked; draw(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('panel').hidden) { panel(false); $('from').focus(); } });
document.addEventListener('click', (e) => { if (!e.target.closest('.picker')) panel(false); });

// ---- Start ----
$('nav').innerHTML = ['Home', 'Jobs', 'Inbox', 'Events', 'People', 'Employers', 'Feed'].map((n) => `<li class="${n === 'Jobs' ? 'on' : ''}${n === 'Inbox' ? ' gap' : ''}">${n}</li>`).join('');
$('country').innerHTML = '<option value="">Choose a country</option>' + Object.entries(COUNTRIES).map(([c, { name }]) => `<option value="${c}">${name}</option>`).join('');
$('country').value = state.country;
$('usauth').checked = state.usAuthorized;
draw();
