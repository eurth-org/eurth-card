// Random: an invented nation, dealt as a card. The quickest way in for a newcomer, and a way
// to see what a card can hold before there is a profile to load. Everything here is made up:
// the names are put together from syllables, and nothing is taken from a real country.
//
// The nation is laid out as a small profile and read by the same reader a profile file gets,
// so a random card is held to every limit a real one is.

import type { CardData } from './model.ts';
import { readCard } from './read.ts';

/** A number from 0 up to, not including, 1. */
export type Rng = () => number;

/** A repeatable source of numbers, for tests and for pictures made when the site is built. */
export function seeded(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STARTS = ['Al', 'Bel', 'Cor', 'Dra', 'El', 'Fen', 'Gal', 'Hal', 'Is', 'Kar', 'Lor', 'Mar', 'Nor', 'Or', 'Per', 'Quel', 'Ros', 'Sel', 'Tar', 'Ul', 'Val', 'Wen', 'Yar', 'Zan'];
const MIDDLES = ['an', 'en', 'or', 'ar', 'el', 'is', 'un', 'ath', 'em', 'ov'];
const ENDS = ['dor', 'mar', 'wick', 'moor', 'stad', 'heim', 'ven', 'gard', 'holm', 'mere', 'vale', 'reth'];
const CITY_ENDS = ['mouth', 'haven', 'ford', 'burg', 'port', 'stead', 'gate', 'bridge'];
const GIVEN = ['Maelin', 'Corin', 'Ysolde', 'Aerin', 'Dara', 'Tomas', 'Ilse', 'Oren', 'Linnea', 'Bram', 'Sela', 'Joren', 'Mira', 'Hale', 'Vesna', 'Arlo'];
const FAMILY = ['Ostrevin', 'Ashdale', 'Kalluna', 'Voss', 'Marrow', 'Thorne', 'Lindqvist', 'Haldane', 'Vey', 'Corwen', 'Brightwater', 'Estrand'];
const REGNAL = ['', ' II', ' III', ' IV', ' V'];
const MOTTOS = [
  'Steady against the tide',
  'Onward, together',
  'What we build, we keep',
  'From many rivers, one sea',
  'The mountain remembers',
  'Bread, salt and an open door',
  'Slow to anger, slower to forget',
  'Under one roof',
  'Light the way home',
  'Plough deep, sleep sound',
  'Neither first nor last',
  'Hold fast',
  'The harbour is always open',
  'Ask the wind',
  'Late, but in earnest',
  'Our word is our wall',
];
const UNITS = ['mark', 'crown', 'florin', 'thaler', 'ducat', 'shilling', 'guilder', 'sol', 'penning', 'talent'];
const CHAMBERS = ['National Assembly', 'House of Delegates', 'The Diet', 'Council of the Realm', 'People’s Chamber', 'The Estates'];
const PARTIES = ['Unity Party', 'Harbour League', 'The Greens', 'Liberal Union', 'Agrarian Alliance', 'Labour Front', 'Reform', 'Crown Loyalists', 'Free Cities', 'Independents'];
// Told apart by their names on the card; the colours differ in lightness as well as in hue.
const PARTY_COLOURS = ['#123a5a', '#f2c230', '#b3262e', '#7fc8a9', '#5b2a86', '#e0782a', '#1f6b3a', '#9fb8d9'];
const SYSTEMS = ['Proportional representation', 'First past the post', 'Mixed-member proportional'];
const CALENDARS: readonly (readonly [string, string])[] = [
  ['Lantern Reckoning', 'LR'],
  ['Harvest Count', 'HC'],
  ['Founders’ Calendar', 'FC'],
  ['Tide Calendar', 'TC'],
];
const ANTHEMS = ['Lanterns on the Water', 'The Long Road Home', 'Hymn to the Harvest', 'Stand, Ye Hills', 'Song of the Three Rivers', 'Morning over the Harbour'];
const RANKS = ['Marshal of the Realm', 'Grand Admiral', 'General of the Army', 'Captain-General'];
const PASSPORTS = ['#7a1f2b', '#123a5a', '#1f4d3a', '#1c1c1c'];
const EVENTS = ['The Long Winter', 'First constitution', 'The harbour fire', 'Union of the provinces', 'The great canal opens', 'Votes for all', 'The quiet revolution', 'Treaty of the Three Rivers', 'The grain riots', 'The lighthouse law'];

// A flag's colours are its subject, so they are data: dark ones and light ones, never two of a
// kind side by side.
const DARK = ['#123a5a', '#b3262e', '#1f6b3a', '#1c1c1c', '#5b2a86'];
const LIGHT = ['#f4f1e8', '#f2c230', '#9fd0f0', '#f0a35e'];

interface Form {
  /** "Kingdom of". */
  style: string;
  government: string[];
  /** The head of state's title or titles. */
  heads: string[];
  /** The head of government's title, where there is one apart from the head of state. */
  second?: string;
  crowned: boolean;
  /** What the timeline ends on. */
  turn: string;
}

const FORMS: Form[] = [
  { style: 'Republic of', government: ['Parliamentary republic', 'Presidential republic'], heads: ['President'], second: 'Prime Minister', crowned: false, turn: 'Republic declared' },
  { style: 'Kingdom of', government: ['Parliamentary constitutional monarchy', 'Constitutional monarchy'], heads: ['King', 'Queen'], second: 'Prime Minister', crowned: true, turn: 'The crown accepts the charter' },
  { style: 'Grand Duchy of', government: ['Constitutional monarchy'], heads: ['Grand Duke', 'Grand Duchess'], second: 'First Minister', crowned: true, turn: 'The duchy’s charter' },
  { style: 'Free State of', government: ['Directorial republic', 'Parliamentary republic'], heads: ['Chancellor'], crowned: false, turn: 'The free state proclaimed' },
  { style: 'Commonwealth of', government: ['Federal parliamentary republic'], heads: ['President'], second: 'Premier', crowned: false, turn: 'The provinces federate' },
  { style: 'Principality of', government: ['Constitutional monarchy'], heads: ['Prince', 'Princess'], second: 'Chief Minister', crowned: true, turn: 'The prince grants a parliament' },
];

const xml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function flagSvg(pick: <T>(list: readonly T[]) => T, random: Rng): string {
  const dark = pick(DARK);
  const other = pick(DARK.filter((colour) => colour !== dark));
  const light = pick(LIGHT);
  const open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200">';
  const kind = Math.floor(random() * 5);
  if (kind === 0) return `${open}<path fill="${dark}" d="M0 0h300v200H0z"/><path fill="${light}" d="M0 67h300v66H0z"/><path fill="${other}" d="M0 133h300v67H0z"/></svg>`;
  if (kind === 1) return `${open}<path fill="${dark}" d="M0 0h300v200H0z"/><path fill="${light}" d="M100 0h100v200H100z"/><path fill="${other}" d="M200 0h100v200H200z"/></svg>`;
  if (kind === 2) return `${open}<path fill="${dark}" d="M0 0h300v200H0z"/><circle cx="150" cy="100" r="50" fill="${light}"/></svg>`;
  if (kind === 3) return `${open}<path fill="${dark}" d="M0 0h300v200H0z"/><path fill="${light}" d="M80 0h40v200H80z"/><path fill="${light}" d="M0 80h300v40H0z"/></svg>`;
  return `${open}<path fill="${light}" d="M0 0h300v200H0z"/><path fill="${dark}" d="M0 100h300v100H0z"/><path fill="${other}" d="M0 0l120 100L0 200z"/></svg>`;
}

function armsSvg(pick: <T>(list: readonly T[]) => T, random: Rng): string {
  const field = pick(DARK);
  const charge = pick(LIGHT);
  const shield = 'M10 10h180v110c0 60-40 95-90 110C50 215 10 180 10 120z';
  const kind = Math.floor(random() * 3);
  const inner = kind === 0 ? `<circle cx="100" cy="105" r="42" fill="${charge}"/>` : kind === 1 ? `<path fill="${charge}" d="M10 80h180v44H10z"/>` : `<path fill="${charge}" d="M100 44l48 96H52z"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240"><path fill="${xml(field)}" d="${shield}"/>${inner}</svg>`;
}

/** A whole number with three figures that mean something: 12,480,000, not 12,483,117. */
function rounded(value: number): number {
  const size = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(value, 1))) - 2);
  return Math.round(value / size) * size;
}

/**
 * An invented nation as a small profile. Names and a flag every time; each other part more
 * often than not, so no two cards are filled alike. About one in twelve has everything, and
 * earns the gold edge.
 */
export function randomProfile(random: Rng = Math.random): Record<string, unknown> {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
  const between = (low: number, high: number): number => low + random() * (high - low);
  const logBetween = (low: number, high: number): number => Math.exp(between(Math.log(low), Math.log(high)));
  const whole = (low: number, high: number): number => Math.floor(between(low, high + 1));
  // One in nineteen is given everything outright; about one in thirty more comes by all ten of
  // the sections a card counts on its own. Together: about one in twelve.
  const everything = random() < 1 / 19;
  const has = (chance: number): boolean => everything || random() < chance;

  const name = `${pick(STARTS)}${pick(MIDDLES)}${pick(ENDS)}`;
  const form = pick(FORMS);
  const demonym = `${name}${/[aeiou]$/.test(name) ? 'n' : 'ian'}`;
  const city = (): string => `${pick(STARTS)}${pick(['', 'a', 'en', 'er', 'in'])}${pick(CITY_ENDS)}`;
  const capital = city();
  const person = (): string => `${pick(GIVEN)} ${pick(FAMILY)}`;
  const house = pick(FAMILY);
  const title = pick(form.heads);
  const head = form.crowned ? `${title} ${pick(GIVEN)}${pick(REGNAL)}` : `${title} ${person()}`;

  const population = rounded(logBetween(400_000, 90_000_000));
  // Early enough that the history that follows ends before the present day.
  const founded = whole(820, 1400);

  const profile: Record<string, unknown> = {
    meta: { nation: name },
    identity: {
      commonName: name,
      officialName: `${form.style} ${name}`,
      capital,
      demonym,
      motto: pick(MOTTOS),
      languages: [demonym],
    },
    flag: { svg: flagSvg(pick, random), ratio: '2:3' },
  };

  if (has(0.6)) profile.arms = { svg: armsSvg(pick, random) };
  if (has(0.85)) {
    profile.government = {
      form: pick(form.government),
      headOfState: head,
      headOfGovernment: form.second ? `${form.second} ${person()}` : undefined,
    };
  }
  if (has(0.7)) {
    const total = pick([99, 120, 150, 200, 251, 300]);
    const names = [...PARTIES].sort(() => random() - 0.5).slice(0, whole(3, 6));
    const weights = names.map(() => between(0.3, 1) ** 2);
    const sum = weights.reduce((a, b) => a + b, 0);
    const seats = weights.map((weight) => Math.max(1, Math.floor((weight / sum) * total)));
    seats[0] = (seats[0] ?? 0) + total - seats.reduce((a, b) => a + b, 0);
    profile.seats = {
      chamber: pick(CHAMBERS),
      total,
      system: pick(SYSTEMS),
      parties: names.map((party, index) => ({ name: party, seats: seats[index], colour: PARTY_COLOURS[index % PARTY_COLOURS.length] })),
    };
  }
  if (has(0.4)) profile.names = { language: demonym };
  if (has(0.9)) {
    profile.stats = {
      population,
      areaKm2: rounded(logBetween(8_000, 1_500_000)),
      gdpUsd: rounded(population * logBetween(4_000, 70_000)),
      lifeExpectancy: Math.round(between(61, 84) * 10) / 10,
      // Between one in a thousand and one in fifty under arms, and an economy that mostly grows.
      activeMilitary: rounded(population * logBetween(0.001, 0.02)),
      gdpGrowth: Math.round(between(-1.5, 6.5) * 10) / 10,
    };
  }
  if (form.crowned && has(0.9)) profile.dynasty = { house: `House of ${house}`, monarch: head, heir: `${pick(['Prince', 'Princess'])} ${pick(GIVEN)}`, law: pick(['Absolute primogeniture', 'Male-preference primogeniture', 'Elective']) };
  else if (everything) profile.dynasty = { house: `House of ${house}`, law: 'In abeyance since the republic' };
  if (has(0.4)) {
    const [calendar, era] = pick(CALENDARS);
    profile.calendar = { name: calendar, era, daysPerYear: whole(360, 366) };
  }
  if (has(0.7)) {
    const middle = [...EVENTS].sort(() => random() - 0.5).slice(0, whole(2, 4));
    let year = founded;
    const events = [{ year, title: `Founding of ${capital}` }];
    for (const event of middle) {
      year += whole(30, 110);
      events.push({ year, title: event });
    }
    events.push({ year: year + whole(30, 110), title: form.turn });
    profile.timeline = { title: `A short history of ${name}`, events };
  }
  if (has(0.8)) {
    const unit = pick(UNITS);
    profile.bank = { currency: `${name} ${unit}`, code: `${name.slice(0, 2)}${unit.slice(0, 1)}`.toUpperCase() };
  }
  if (has(0.4)) profile.passport = { colour: pick(PASSPORTS) };
  if (has(0.4)) profile.rank = { branches: ['Army', 'Navy', 'Air Force'].slice(0, whole(1, 3)), ranks: [{ name: pick(RANKS) }] };
  if (has(0.6)) {
    const second = city();
    profile.cities = {
      urbanisation: whole(38, 91),
      list: [
        { name: capital, population: rounded(population * between(0.06, 0.2)), capital: true },
        { name: second, population: rounded(population * between(0.02, 0.05)) },
      ],
    };
  }
  if (has(0.5)) profile.anthem = { title: pick(ANTHEMS) };
  if (has(0.4)) profile.wiki = { drivesOn: pick(['left', 'right']) };

  return profile;
}

/** An invented nation's card. */
export function randomCard(random: Rng = Math.random): CardData {
  return readCard(randomProfile(random));
}
