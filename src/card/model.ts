// What a card holds. Everything here has already been through the cleaners in clean.ts, so the
// layout, the drawing, the description and the link can use it without checking again.

/** The profile's sixteen sections, in the order the profile file writes them. */
export const SECTIONS = [
  'identity',
  'flag',
  'arms',
  'government',
  'seats',
  'names',
  'stats',
  'dynasty',
  'calendar',
  'timeline',
  'bank',
  'passport',
  'rank',
  'cities',
  'anthem',
  'wiki',
] as const;

export type SectionName = (typeof SECTIONS)[number];

/**
 * The sections a card counts: the ones that put something on a card's picture. The names and
 * basics, the flag, the arms, who governs, the seats, the numbers, the history and the money are
 * on every card that has them; the ruling house gives a foil card its Dynasty ability and a spell
 * card the keyword; the wiki page holds the side of the road, the last fact a card finds room for.
 *
 * The other six (naming language, calendar, passport, ranks, cities, anthem) are still read,
 * and still reach the Markdown, the wiki infobox and the card in words, but no picture shows
 * them once the key facts are there. So they are not counted, not asked for, and not needed for
 * the gold edge (Stijn, 23 December 2026).
 */
export const CARD_SECTIONS = ['identity', 'flag', 'arms', 'government', 'seats', 'stats', 'dynasty', 'timeline', 'bank', 'wiki'] as const satisfies readonly SectionName[];

/** The counted sections a card has, in the order of CARD_SECTIONS. */
export function counted(data: CardData): SectionName[] {
  return CARD_SECTIONS.filter((name) => data.filled.includes(name));
}

/**
 * The tool that fills each section, by its id in @eurth/style's tools.json (its subdomain of
 * eurth.org). The page turns these into links at build time; the engine never holds an address.
 */
export const SECTION_TOOL: Readonly<Record<SectionName, string>> = {
  identity: 'wiki',
  flag: 'flag',
  arms: 'arms',
  government: 'gov',
  seats: 'seats',
  names: 'names',
  stats: 'stats',
  dynasty: 'dynasty',
  calendar: 'cal',
  timeline: 'time',
  bank: 'bank',
  passport: 'passport',
  rank: 'rank',
  cities: 'cities',
  anthem: 'anthem',
  wiki: 'wiki',
};

/** What each section is called on the page: "Coat of arms", not "arms". */
export const SECTION_LABEL: Readonly<Record<SectionName, string>> = {
  identity: 'Names and basics',
  flag: 'Flag',
  arms: 'Coat of arms',
  government: 'Government',
  seats: 'Seats',
  names: 'Naming language',
  stats: 'Statistics',
  dynasty: 'Ruling house',
  calendar: 'Calendar',
  timeline: 'History',
  bank: 'Currency',
  passport: 'Passport',
  rank: 'Ranks',
  cities: 'Cities',
  anthem: 'Anthem',
  wiki: 'Wiki page',
};

/** A picture from the profile: SVG text, only ever shown through an image, never as markup. */
export interface Picture {
  svg: string;
  /** Width divided by height. */
  ratio: number;
}

export interface Party {
  name: string;
  seats: number;
  /** A six-digit hex code, lower case. */
  colour?: string;
}

export interface Seats {
  chamber?: string;
  /** Never less than the parties' seats added up. */
  total: number;
  /** Largest first; at most MAX_PARTIES, the rest folded into "Others". */
  parties: Party[];
  system?: string;
  election?: string;
}

export interface TimelineEvent {
  year: number;
  title: string;
}

export interface Timeline {
  title?: string;
  /** The era its years are counted in, when the timeline says so itself. */
  era?: string;
  /** True when its years are plain years (the timeline's own calendar is the everyday one). */
  plain?: true;
  /** Earliest first; at most MAX_EVENTS, picked evenly from a longer list. */
  events: TimelineEvent[];
}

export interface City {
  name: string;
  population?: number;
}

export interface CardData {
  /** The official name, else the common name, else the profile's own name. May be empty. */
  name: string;
  commonName?: string;
  motto?: string;
  flag?: Picture;
  arms?: Picture;

  /**
   * True once the nation has a continent of Eurth: its money is then written in A$. Not part of
   * the profile or the link; whoever draws the card sets it from the continent chosen.
   */
  onEurth?: boolean;

  /**
   * The unit the nation's sums are written in where it has no continent: "€", "kr". Absent
   * means dollars. Like the continent, it is the card's own and has no place in a profile.
   */
  moneyUnit?: string;

  // The key facts, in the card's order.
  capital?: string;
  population?: number;
  government?: string;
  headOfState?: string;
  gdpUsd?: number;
  currency?: string;
  currencyCode?: string;

  // The rest, shown where a format has room.
  headOfGovernment?: string;
  legislature?: string;
  areaKm2?: number;
  demonym?: string;
  languages?: string[];
  largestCity?: City;
  urbanisation?: number;
  house?: string;
  heir?: string;
  law?: string;
  calendar?: string;
  era?: string;
  daysPerYear?: number;
  anthem?: string;
  namingLanguage?: string;
  lifeExpectancy?: number;
  gdpGrowth?: number;
  activeMilitary?: number;
  branches?: string[];
  highestRank?: string;
  passportColour?: string;
  drivesOn?: 'left' | 'right';

  seats?: Seats;
  timeline?: Timeline;

  /** The sections the profile had filled in, in the order of SECTIONS. */
  filled: SectionName[];
}

/** How many parties a card keeps; smaller ones are folded into "Others". */
export const MAX_PARTIES = 10;

/** How many events a card keeps. */
export const MAX_EVENTS = 8;

/** The counted sections a card lacks, in the order of CARD_SECTIONS. */
export function missing(data: CardData): SectionName[] {
  return CARD_SECTIONS.filter((name) => !data.filled.includes(name));
}

/** Every counted section filled: the gold edge. */
export function complete(data: CardData): boolean {
  return CARD_SECTIONS.every((name) => data.filled.includes(name));
}

/** The name to print: the card's, or a stand-in when the profile has none. */
export function displayName(data: CardData): string {
  return data.name || data.commonName || 'Unnamed nation';
}

/**
 * The era to write after a year of the timeline. A timeline made in Time counts its years in a
 * calendar of its own, which need not be the nation's: it says so, and is believed. One that
 * says nothing (written by hand, or by an older tool) is read in the nation's calendar.
 */
export function timelineEra(data: CardData): string | undefined {
  if (data.timeline?.plain) return undefined;
  return data.timeline?.era ?? data.era;
}
