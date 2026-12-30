// Countries offered in the picker, and the regions that job posts name.
export const COUNTRIES = {
  BR: { name: 'Brazil', tz: 'America/Sao_Paulo', city: 'São Paulo', regions: ['latin america', 'south america'] },
  CA: { name: 'Canada', tz: 'America/Toronto', city: 'Toronto', regions: ['north america'] },
  DE: { name: 'Germany', tz: 'Europe/Berlin', city: 'Berlin', regions: ['europe', 'the european union', 'emea'] },
  GH: { name: 'Ghana', tz: 'Africa/Accra', city: 'Accra', regions: ['africa', 'west africa', 'emea'] },
  IN: { name: 'India', tz: 'Asia/Kolkata', city: 'Delhi', regions: ['asia', 'south asia'] },
  KE: { name: 'Kenya', tz: 'Africa/Nairobi', city: 'Nairobi', regions: ['africa', 'east africa', 'emea'] },
  NG: { name: 'Nigeria', tz: 'Africa/Lagos', city: 'Lagos', regions: ['africa', 'west africa', 'emea'] },
  PH: { name: 'Philippines', tz: 'Asia/Manila', city: 'Manila', regions: ['asia', 'southeast asia'] },
  TZ: { name: 'Tanzania', tz: 'Africa/Dar_es_Salaam', city: 'Dar es Salaam', regions: ['africa', 'east africa', 'emea'] },
  UG: { name: 'Uganda', tz: 'Africa/Kampala', city: 'Kampala', regions: ['africa', 'east africa', 'emea'] },
  GB: { name: 'United Kingdom', tz: 'Europe/London', city: 'London', regions: ['europe', 'emea'] },
  US: { name: 'United States', tz: 'America/New_York', city: 'New York', regions: ['north america'] },
};

const ALIASES = {
  US: ['united states', 'u.s.', 'usa'],
  GB: ['united kingdom', 'u.k.'],
};

// Capitals only, so "join us" isn't a country. "US dollars" and "US tax number" say nothing about place.
const SHORT = { US: /\bUS\b(?! (dollars|tax|bank|time))/, GB: /\bUK\b/ };

const STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming'];
const STATE = new RegExp(`\\b(${[...STATES].sort((a, b) => b.length - a.length).join('|')})\\b`, 'g');

// US states named in a piece of text, in the order they appear.
export const statesIn = (text) => [...new Set(text.match(STATE) ?? [])];

export const inSentence = (code) => (['US', 'GB', 'PH'].includes(code) ? 'the ' : '') + COUNTRIES[code].name;

// Which of our countries does a piece of text name, directly or by region?
export function countriesIn(text) {
  const t = ` ${text.toLowerCase()} `;
  const has = (word) => new RegExp(`(^|[^a-z])${word.replace(/\./g, '\\.')}([^a-z]|$)`).test(t);
  return Object.keys(COUNTRIES).filter((code) => {
    const names = ALIASES[code] ?? [COUNTRIES[code].name.toLowerCase()];
    return names.some(has) || SHORT[code]?.test(text) || COUNTRIES[code].regions.some(has);
  });
}
