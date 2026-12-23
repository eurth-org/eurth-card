// Trading-card styles: the same card data, dealt as a game card with a front and a back.
// Stijn's decisions of 21 December 2026 (docs/card-styles.md):
//   - three styles beside the fact card, each its own take on a well-known card game's feel,
//     never a copy of its frame, logo or symbols;
//   - front: flag and arms side by side on a neutral white panel, the name, the power stats;
//     back: the seat chart, the timeline and the other facts;
//   - the whole card is tinted by its continent, and a corner badge names the continent in two
//     letters, so nobody has to tell continents apart by colour alone;
//   - every number on the card is judged on its own, against fixed bands, never against other
//     nations: one card can't know where it stands among the rest.
// Plain numbers and words only: the drawing is in deck-render.ts.

import * as format from './format.ts';
import { complete, type CardData } from './model.ts';

export const STYLES = [
  // The names are Stijn's working titles. Each needs a name of Eurth's own before the door.
  { id: 'holo', name: 'Pokémon', about: 'A shiny monster card: life points, an ability, two moves. Tilt it to catch the light.' },
  { id: 'arcane', name: 'Magic', about: 'A fantasy spell card: a cost, keywords, the motto as flavour text, power and toughness.' },
  { id: 'trumps', name: 'Top Trumps', about: 'Six real numbers to read out. The bigger number wins the hand.' },
] as const;

export type StyleId = (typeof STYLES)[number]['id'];

/** The fact card, or one of the game styles. */
export type CardStyle = 'fact' | StyleId;

/** A style id, or the fact card for anything else. */
export function styleOf(id: unknown): CardStyle {
  return STYLES.find((style) => style.id === id)?.id ?? 'fact';
}

/**
 * Eurth's seven continents, with their two-letter badges. The colours are the wiki's own: the
 * table on IIWiki's "Eurth" page gives each continent a CSS colour word (Stijn, 21 December
 * 2026), and `colour` is that word's value. Argis is white on the wiki; a white card has no
 * edge, so the card shows it as silver. Several of these are too pale or too dark to stand
 * beside a pale panel by themselves: deck-render.ts works out an edge and a panel for each
 * (paletteOf), and the badge carries the continent in letters whatever the colour.
 */
export const CONTINENTS = [
  // In the order of the alphabet, which is the order every list of them is shown in.
  { id: 'AL', name: 'Alharu', word: 'black', colour: '#000000' },
  { id: 'AN', name: 'Antargis', word: 'cyan', colour: '#00ffff' },
  { id: 'AR', name: 'Argis', word: 'white', colour: '#c0c0c0' },
  { id: 'AU', name: 'Aurelia', word: 'yellow', colour: '#ffff00' },
  { id: 'EU', name: 'Europa', word: 'purple', colour: '#800080' },
  { id: 'MA', name: 'Marenesia', word: 'blue', colour: '#0000ff' },
  { id: 'TH', name: 'Thalassa', word: 'red', colour: '#ff0000' },
] as const;

export type ContinentId = (typeof CONTINENTS)[number]['id'];
export type Continent = (typeof CONTINENTS)[number];

/** The tint of a card with no continent chosen. */
export const NO_CONTINENT_COLOUR = '#5b6470';

/** A continent by its badge, or undefined for anything else. */
export function continentOf(id: unknown): Continent | undefined {
  return CONTINENTS.find((continent) => continent.id === id);
}

// ---------------------------------------------------------------------------------------------
// Ratings: 1 to 10, by where a number stands among Eurth's own nations. A 1 is the lowest tenth
// of them, a 10 the highest tenth: a nation of 12.5 million is a 3, because seven in ten of
// Eurth's nations have more people than that. Rated against the real wurld's giants, or along a
// straight line from Eurth's smallest to its largest, nearly every nation would land on the same
// two or three steps.
//
// The cut points are the nine marks between Eurth's tenths, read from the statistics of the
// nations (the file an.eurth.org serves, 113 nations, on 23 December 2026) and fixed here: the
// card asks nothing of the network, and the same number always gets the same rating. GDP is
// people times GDP for each person. The armed forces rest on the 21 nations that give a count
// of active personnel. Eurth's statistics hold no life expectancy yet, so that one keeps a
// straight band of its own.

/** The nine marks between the tenths of Eurth's nations, lowest first. */
export const DECILES = {
  population: [5.84e6, 9.98e6, 1.34e7, 1.8e7, 2.24e7, 2.63e7, 3.46e7, 4.8e7, 6.83e7],
  gdp: [9.53e10, 2.01e11, 2.8e11, 3.39e11, 4.39e11, 5.67e11, 7.31e11, 1.08e12, 1.91e12],
  gdpPerPerson: [8450, 10_900, 14_400, 17_600, 19_400, 24_100, 30_600, 38_600, 47_700],
  area: [34_200, 77_500, 190_000, 244_000, 280_000, 329_000, 413_000, 528_000, 668_000],
  forces: [100_000, 150_000, 172_000, 205_000, 226_000, 239_000, 336_000, 450_000, 510_000],
} as const;

/** The fixed ends of the one band that is not read from Eurth's nations. */
export const BANDS = {
  lifeExpectancy: [50, 86],
} as const;

/** Which tenth a value falls in, from 1 (the lowest) to 10 (the highest). */
export function decileRating(value: number, marks: readonly number[]): number {
  return 1 + marks.filter((mark) => value >= mark).length;
}

/** A value on a straight scale between two fixed ends, as a whole number from 1 to 10. */
export function linearRating(value: number, low: number, high: number): number {
  const share = (value - low) / (high - low);
  return Math.min(10, Math.max(1, Math.round(1 + 9 * share)));
}

export interface Ratings {
  population?: number;
  gdp?: number;
  gdpPerPerson?: number;
  area?: number;
  forces?: number;
  lifeExpectancy?: number;
}

/** Each number the card has, rated 1 to 10. A number the profile lacks stays out. */
export function ratings(data: CardData): Ratings {
  const out: Ratings = {};
  const { population, gdpUsd, areaKm2, activeMilitary, lifeExpectancy } = data;
  if (population !== undefined) out.population = decileRating(population, DECILES.population);
  if (gdpUsd !== undefined) out.gdp = decileRating(gdpUsd, DECILES.gdp);
  if (gdpUsd !== undefined && population) out.gdpPerPerson = decileRating(gdpUsd / population, DECILES.gdpPerPerson);
  if (areaKm2 !== undefined) out.area = decileRating(areaKm2, DECILES.area);
  if (activeMilitary !== undefined) out.forces = decileRating(activeMilitary, DECILES.forces);
  if (lifeExpectancy !== undefined) out.lifeExpectancy = linearRating(lifeExpectancy, ...BANDS.lifeExpectancy);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Specialties: a nation's keywords, each from one fixed rule, most telling first.

export interface Trait {
  id: string;
  name: string;
  /** What earned it, in a short line of plain words. */
  reason: string;
}

/** Every trait the card's numbers earn, in a fixed order; the card shows the first one or two. */
export function traits(data: CardData): Trait[] {
  const out: Trait[] = [];
  const { population, areaKm2, gdpUsd, activeMilitary, lifeExpectancy, gdpGrowth } = data;
  const perPerson = gdpUsd !== undefined && population ? gdpUsd / population : undefined;
  const density = population !== undefined && areaKm2 ? population / areaKm2 : undefined;

  if (perPerson !== undefined && perPerson >= 50_000) out.push({ id: 'wealthy', name: 'Wealthy', reason: `${format.money(Math.round(perPerson), format.signOf(data))} for every person` });
  if (activeMilitary !== undefined && population && activeMilitary / population >= 0.01) {
    out.push({ id: 'militarist', name: 'Militarist', reason: `${format.percent((activeMilitary / population) * 100)} of the people under arms` });
  }
  if (data.house && data.heir) out.push({ id: 'dynasty', name: 'Dynasty', reason: `${data.house}, with ${data.heir} as heir` });
  if (population !== undefined && population >= 100_000_000) out.push({ id: 'populous', name: 'Populous', reason: `${format.count(population)} people` });
  if (areaKm2 !== undefined && areaKm2 >= 2_000_000) out.push({ id: 'vast', name: 'Vast lands', reason: format.area(areaKm2) });
  if (density !== undefined && density >= 500) out.push({ id: 'crowded', name: 'Crowded', reason: `${format.group(Math.round(density))} people per km²` });
  if (gdpGrowth !== undefined && gdpGrowth >= 5) out.push({ id: 'booming', name: 'Booming', reason: `${format.percent(gdpGrowth)} growth a year` });
  if (lifeExpectancy !== undefined && lifeExpectancy >= 80) out.push({ id: 'long-lived', name: 'Long-lived', reason: `${format.group(lifeExpectancy, 1)} years of life expected` });
  if (density !== undefined && density < 10) out.push({ id: 'wide-open', name: 'Wide open', reason: `${format.group(density, 1)} people per km²` });
  if (population !== undefined && population < 1_000_000) out.push({ id: 'small', name: 'Small but proud', reason: `${format.count(population)} people` });
  return out;
}

// ---------------------------------------------------------------------------------------------
// What each style prints.

/** A move of the monster style: a name, what it rests on, and its damage. */
export interface Move {
  /** What the move draws on: it decides the symbol on its tokens. */
  kind: 'forces' | 'gdp' | 'population';
  name: string;
  detail: string;
  damage: number;
}

export interface HoloStats {
  /** Life points: twice the life expectancy, in tens. */
  hp?: number;
  ability?: Trait;
  moves: Move[];
  /** Three small figures along the foot of the card. */
  foot: { label: string; value: string }[];
}

export function holoStats(data: CardData): HoloStats {
  const rated = ratings(data);
  const out: HoloStats = { moves: [], foot: [] };
  if (data.lifeExpectancy !== undefined) out.hp = Math.max(10, Math.round((data.lifeExpectancy * 2) / 10) * 10);
  const first = traits(data)[0];
  if (first) out.ability = first;
  if (rated.forces !== undefined && data.activeMilitary !== undefined) {
    out.moves.push({ kind: 'forces', name: 'Call to arms', detail: `${format.count(data.activeMilitary)} active troops`, damage: rated.forces * 10 });
  }
  if (rated.gdp !== undefined && data.gdpUsd !== undefined) {
    out.moves.push({ kind: 'gdp', name: 'Market force', detail: `GDP of ${format.money(data.gdpUsd, format.signOf(data))}`, damage: rated.gdp * 10 });
  }
  if (out.moves.length < 2 && rated.population !== undefined && data.population !== undefined) {
    out.moves.push({ kind: 'population', name: 'Strength in numbers', detail: `${format.count(data.population)} people`, damage: rated.population * 10 });
  }
  if (data.areaKm2 !== undefined) out.foot.push({ label: 'Area', value: format.area(data.areaKm2) });
  if (data.gdpUsd !== undefined && data.population) out.foot.push({ label: 'Per person', value: format.money(Math.round(data.gdpUsd / data.population), format.signOf(data)) });
  if (data.population !== undefined && data.areaKm2) {
    const density = format.density(data.population, data.areaKm2);
    if (density) out.foot.push({ label: 'Density', value: density });
  }
  return out;
}

/** What a skill does on the table: it decides the symbol beside its name. */
export type SkillKind = 'attack' | 'defence' | 'power';

/** A nation's one invented skill on the spell card: a name and a line of rules, for a smile. */
export interface Skill {
  kind: SkillKind;
  name: string;
  text: string;
}

/**
 * How a nation stands among the others, which decides the kind of joke it gets:
 *   - mighty: its numbers are near the top of their bands, so its skill is a handicap;
 *   - humble: a poor or weak nation, so its skill is quietly the best in the game;
 *   - plain: everyone else, whose skill follows from their first keyword.
 * The point is balance: the big ones can laugh at themselves, and the small ones have nothing
 * to be jealous of.
 */
export type Standing = 'mighty' | 'humble' | 'plain';

const skill = (kind: SkillKind, name: string, text: string): Skill => ({ kind, name, text });

/** For a nation that hardly needs the help. */
const MIGHTY: readonly Skill[] = [
  skill('power', 'Red Tape', 'Before this nation attacks, it must hold a public consultation. It attacks next turn, if the minutes are approved.'),
  skill('defence', 'Too Big to Hide', 'Every other nation always knows where this one is. It could not sneak up on a sleeping cat.'),
  skill('power', 'Committee of Committees', 'Whenever this nation would do something clever, it forms a working group instead.'),
  skill('attack', 'Parade First', 'This nation may not attack until it has held a parade. The parade takes all turn.'),
  skill('defence', 'Heavy Crown', 'So grand that it enters play out of breath, and asking for a chair.'),
];

/** For a nation the numbers are unkind to. Each of these wins games. */
const HUMBLE: readonly Skill[] = [
  skill('power', 'Grandmother’s Kitchen', 'Once per game, every nation stops fighting and comes to dinner. Nobody attacks the host. Ever.'),
  skill('defence', 'Nothing to Steal', 'Raiders leave empty-handed, a little embarrassed, and carrying a jar of homemade jam.'),
  skill('attack', 'Underdog', 'When a nation with twice its power attacks, the crowd picks a side. It is never the big one.'),
  skill('power', 'Everybody Knows Somebody', 'Tap: call in a favour from a cousin. There is always a cousin.'),
  skill('defence', 'Stubborn as Bedrock', 'This nation has been conquered on paper nine times. Nobody has told it.'),
];

/** For everyone else: one skill for each keyword. */
const BY_TRAIT: Readonly<Record<string, Skill>> = {
  wealthy: skill('power', 'Discreet Banking', 'Tap: an opponent’s treasure goes missing. Nobody saw anything, and the receipts are in order.'),
  militarist: skill('attack', 'Boots by the Door', 'Attacks first, asks questions never, and polishes the boots afterwards.'),
  dynasty: skill('defence', 'Awkward Family Dinner', 'Enemy envoys are seated between two great-aunts. They will agree to anything in order to leave.'),
  populous: skill('attack', 'Rush Hour', 'Sends so many people that the enemy capital simply runs out of pavement.'),
  vast: skill('defence', 'The Scenic Route', 'Invaders get lost for three turns. One of them founds a village and stays.'),
  crowded: skill('defence', 'No Room at All', 'An invading army arrives and cannot find anywhere to park.'),
  booming: skill('power', 'Growth Spurt', 'At the start of each turn this nation gets a little bigger, and needs new trousers.'),
  'long-lived': skill('power', 'Back in My Day', 'Counter target bright idea. This nation has seen it tried before, and it did not work then either.'),
  'wide-open': skill('defence', 'Miles of Nothing', 'Attackers must cross it all on foot. Half of them take up birdwatching on the way.'),
  small: skill('defence', 'Missing from the Map', 'Cannot be the target of anyone who cannot find it. Most cannot.'),
};

/** For a nation of no extremes at all. */
const ORDINARY: readonly Skill[] = [
  skill('power', 'Strongly Worded Letter', 'Deals no damage. The target feels rather bad about itself all the same.'),
  skill('defence', 'Tea Break', 'At four o’clock all fighting stops. This is not open to discussion.'),
  skill('power', 'Sensible Shoes', 'Never the first to arrive, never the last to leave, and never once caught in the rain.'),
];

/** The same name always gives the same number, so a nation keeps its skill from visit to visit. */
function nameNumber(name: string): number {
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + (letter.codePointAt(0) ?? 0)) % 1_000_003;
  return hash;
}

/** Where the numbers put a nation. Fixed lines, like the ratings: never one nation against another. */
export function standing(data: CardData): Standing {
  const rated = ratings(data);
  const power = average(rated.forces, rated.gdp);
  const all = average(rated.population, rated.gdp, rated.area, rated.forces, rated.gdpPerPerson);
  if ((power !== undefined && power >= 8) || (all !== undefined && all >= 8)) return 'mighty';
  if ((rated.gdpPerPerson !== undefined && rated.gdpPerPerson <= 3) || (power !== undefined && power <= 3)) return 'humble';
  return 'plain';
}

/** The one skill a nation gets. A card with no numbers at all has none yet. */
export function skillOf(data: CardData): Skill | undefined {
  const rated = ratings(data);
  if (!Object.keys(rated).length) return undefined;
  const pick = nameNumber(data.name);
  const place = standing(data);
  if (place === 'mighty') return MIGHTY[pick % MIGHTY.length];
  if (place === 'humble') return HUMBLE[pick % HUMBLE.length];
  const first = traits(data)[0];
  return (first && BY_TRAIT[first.id]) ?? ORDINARY[pick % ORDINARY.length];
}

/**
 * A nation's classes, as a fantasy game names its characters: what it would be if it were one
 * adventurer. Up to two, from fixed rules, most telling first.
 */
export function classesOf(data: CardData): string[] {
  const ids = new Set(traits(data).map((trait) => trait.id));
  const government = (data.government ?? '').toLowerCase();
  const out: string[] = [];
  const add = (word: string): void => {
    if (!out.includes(word)) out.push(word);
  };
  if (ids.has('dynasty') || /monarch|kingdom|empire|duchy|principality|sultanate/.test(government)) add('Noble');
  if (ids.has('militarist')) add('Knight');
  if (ids.has('wealthy')) add('Merchant');
  if (/theocra|ecclesi|caliphate/.test(government)) add('Cleric');
  if (ids.has('populous')) add('Giant');
  if (ids.has('small')) add('Halfling');
  if (ids.has('vast') || ids.has('wide-open')) add('Ranger');
  if (ids.has('crowded')) add('Rogue');
  if (ids.has('booming')) add('Artificer');
  if (ids.has('long-lived')) add('Sage');
  if (standing(data) === 'humble') add('Peasant Hero');
  if (/republic|democra|federa|confedera/.test(government)) add('Advisor');
  if (!out.length) add('Bard');
  return out.slice(0, 2);
}

export interface ArcaneStats {
  /** One to five pips in the corner: how big a nation it is to bring into play. */
  cost?: number;
  /** "Nation — Noble Sage", or "Legendary Nation — ..." for a complete profile. */
  typeLine: string;
  classes: string[];
  keywords: Trait[];
  skill?: Skill;
  power?: number;
  toughness?: number;
}

function average(...values: (number | undefined)[]): number | undefined {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : undefined;
}

export function arcaneStats(data: CardData): ArcaneStats {
  const rated = ratings(data);
  const classes = classesOf(data);
  const out: ArcaneStats = {
    typeLine: `${complete(data) ? 'Legendary Nation' : 'Nation'} — ${classes.join(' ')}`,
    classes,
    keywords: traits(data).slice(0, 3),
  };
  const special = skillOf(data);
  if (special) out.skill = special;
  if (rated.population !== undefined) out.cost = Math.max(1, Math.ceil(rated.population / 2));
  // Power: how hard it hits. Toughness: how much it can take.
  const power = average(rated.forces, rated.gdp);
  const toughness = average(rated.population, rated.area);
  if (power !== undefined) out.power = power;
  if (toughness !== undefined) out.toughness = toughness;
  return out;
}

/** One row of the stats table: the real number, never a rating, so bigger simply wins. */
export interface TrumpRow {
  label: string;
  value: string;
  /** How the number rates on its fixed band, 1 to 10; absent where the profile has none. */
  rating?: number;
}

/** The six rows, always in the same order, so two cards can be read against each other. */
export function trumpRows(data: CardData): TrumpRow[] {
  const { population, areaKm2, gdpUsd, activeMilitary, lifeExpectancy } = data;
  const rated = ratings(data);
  const none = '—';
  const row = (label: string, value: string | undefined, rating: number | undefined): TrumpRow => (value === undefined ? { label, value: none } : { label, value, rating });
  return [
    row('Population', population === undefined ? undefined : format.count(population), rated.population),
    row('Area', areaKm2 === undefined ? undefined : format.area(areaKm2), rated.area),
    row('GDP', gdpUsd === undefined ? undefined : format.money(gdpUsd, format.signOf(data)), rated.gdp),
    row('GDP per person', gdpUsd === undefined || !population ? undefined : format.money(Math.round(gdpUsd / population), format.signOf(data)), rated.gdpPerPerson),
    row('Armed forces', activeMilitary === undefined ? undefined : format.count(activeMilitary), rated.forces),
    row('Life expectancy', lifeExpectancy === undefined ? undefined : `${format.group(lifeExpectancy, 1)} years`, rated.lifeExpectancy),
  ];
}
