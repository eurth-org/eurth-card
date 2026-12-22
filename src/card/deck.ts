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
import type { CardData } from './model.ts';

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
// Ratings: 1 to 10, from fixed bands. Sizes grow by orders of magnitude, so most bands are read
// on a log scale: a nation of 100,000 still gets a 1 and not a zero, and a giant can't push
// everyone else down to nothing.

/** A value on a log scale between two fixed ends, as a whole number from 1 to 10. */
export function logRating(value: number, low: number, high: number): number {
  if (!(value > 0)) return 1;
  const share = (Math.log10(value) - Math.log10(low)) / (Math.log10(high) - Math.log10(low));
  return Math.min(10, Math.max(1, Math.round(1 + 9 * share)));
}

/** A value on a straight scale between two fixed ends, as a whole number from 1 to 10. */
export function linearRating(value: number, low: number, high: number): number {
  const share = (value - low) / (high - low);
  return Math.min(10, Math.max(1, Math.round(1 + 9 * share)));
}

/** The fixed ends of each band: where a 1 stops and a 10 starts. */
export const BANDS = {
  population: [1e5, 1e9],
  gdp: [1e9, 2e13],
  gdpPerPerson: [1e3, 1e5],
  area: [1e3, 1e7],
  forces: [1e3, 2e6],
  lifeExpectancy: [50, 86],
} as const;

export interface Ratings {
  population?: number;
  gdp?: number;
  gdpPerPerson?: number;
  area?: number;
  forces?: number;
  lifeExpectancy?: number;
}

/** Each number the card has, rated 1 to 10 on its own band. A number the profile lacks stays out. */
export function ratings(data: CardData): Ratings {
  const out: Ratings = {};
  const { population, gdpUsd, areaKm2, activeMilitary, lifeExpectancy } = data;
  if (population !== undefined) out.population = logRating(population, ...BANDS.population);
  if (gdpUsd !== undefined) out.gdp = logRating(gdpUsd, ...BANDS.gdp);
  if (gdpUsd !== undefined && population) out.gdpPerPerson = logRating(gdpUsd / population, ...BANDS.gdpPerPerson);
  if (areaKm2 !== undefined) out.area = logRating(areaKm2, ...BANDS.area);
  if (activeMilitary !== undefined) out.forces = logRating(activeMilitary, ...BANDS.forces);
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

  if (perPerson !== undefined && perPerson >= 50_000) out.push({ id: 'wealthy', name: 'Wealthy', reason: `${format.money(Math.round(perPerson))} for every person` });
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
    out.moves.push({ kind: 'gdp', name: 'Market force', detail: `GDP of ${format.money(data.gdpUsd)}`, damage: rated.gdp * 10 });
  }
  if (out.moves.length < 2 && rated.population !== undefined && data.population !== undefined) {
    out.moves.push({ kind: 'population', name: 'Strength in numbers', detail: `${format.count(data.population)} people`, damage: rated.population * 10 });
  }
  if (data.areaKm2 !== undefined) out.foot.push({ label: 'Area', value: format.area(data.areaKm2) });
  if (data.gdpUsd !== undefined && data.population) out.foot.push({ label: 'Per person', value: format.money(Math.round(data.gdpUsd / data.population)) });
  if (data.population !== undefined && data.areaKm2) {
    const density = format.density(data.population, data.areaKm2);
    if (density) out.foot.push({ label: 'Density', value: density });
  }
  return out;
}

export interface ArcaneStats {
  /** One to five pips in the corner: how big a nation it is to bring into play. */
  cost?: number;
  /** "Nation — Federal republic". */
  typeLine: string;
  keywords: Trait[];
  power?: number;
  toughness?: number;
}

const average = (...values: (number | undefined)[]): number | undefined => {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : undefined;
};

export function arcaneStats(data: CardData): ArcaneStats {
  const rated = ratings(data);
  const out: ArcaneStats = {
    typeLine: data.government ? `Nation — ${format.capitalise(data.government)}` : 'Nation',
    keywords: traits(data).slice(0, 2),
  };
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
    row('GDP', gdpUsd === undefined ? undefined : format.money(gdpUsd), rated.gdp),
    row('GDP per person', gdpUsd === undefined || !population ? undefined : format.money(Math.round(gdpUsd / population)), rated.gdpPerPerson),
    row('Armed forces', activeMilitary === undefined ? undefined : format.count(activeMilitary), rated.forces),
    row('Life expectancy', lifeExpectancy === undefined ? undefined : `${format.group(lifeExpectancy, 1)} years`, rated.lifeExpectancy),
  ];
}
