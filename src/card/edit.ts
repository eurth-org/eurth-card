// What a visitor may type into a card. A card needs no profile file: a name makes one, and the
// plain facts (who governs, how many people, what money) can be typed in here.
//
// Two rules hold it together:
//   - Card writes one section of a profile, "identity", and so only the names and basics typed
//     here are saved to the file. The other facts belong to the tools that own their sections;
//     typed here they live in the card, its link and its picture, and the profile is left alone.
//   - What is typed is someone's input like any other: it goes through the same cleaners as a
//     file does, and a number that can't be read changes nothing.

import * as clean from './clean.ts';
import type { CardData, SectionName } from './model.ts';
import { formatNumber, parseNumber } from './wiki/model.ts';

interface Field {
  /** The field's name here, and the key of the card's data it sets ("name" sets the name). */
  id: string;
  label: string;
  /** The profile section the fact belongs to. */
  section: SectionName;
  /** Where the fact sits in a profile: the section's own key. */
  key: string;
  kind: 'text' | 'number' | 'list' | 'choice';
  /** Longest text kept, or the largest number taken. */
  max: number;
  /** For a choice: the answers it takes, as the profile writes them. */
  options?: readonly string[];
  integer?: boolean;
  placeholder?: string;
  /** A line under the field, where the label alone leaves a question. */
  help?: string;
}

/** Every fact that can be typed, in the order the form shows them. */
export const EDIT_FIELDS = [
  { id: 'name', label: 'Country', section: 'identity', key: 'officialName', kind: 'text', max: 80, placeholder: "Your nation's name" },
  { id: 'capital', label: 'Capital', section: 'identity', key: 'capital', kind: 'text', max: 80 },
  { id: 'motto', label: 'Motto', section: 'identity', key: 'motto', kind: 'text', max: 200 },
  { id: 'demonym', label: 'Demonym', section: 'identity', key: 'demonym', kind: 'text', max: 80, placeholder: 'Telandic', help: 'What its people are called.' },
  { id: 'languages', label: 'Languages', section: 'identity', key: 'languages', kind: 'list', max: 6, placeholder: 'Telandic, Low Eskish', help: 'With commas between them.' },
  { id: 'government', label: 'Form of government', section: 'government', key: 'form', kind: 'text', max: 80, placeholder: 'Parliamentary republic' },
  { id: 'headOfState', label: 'Head of state', section: 'government', key: 'headOfState', kind: 'text', max: 80, placeholder: 'President Maelin Ostrevin' },
  { id: 'headOfGovernment', label: 'Head of government', section: 'government', key: 'headOfGovernment', kind: 'text', max: 80, placeholder: 'Prime Minister Aerin Kalluna' },
  { id: 'legislature', label: 'Legislature', section: 'government', key: 'legislature', kind: 'text', max: 80, placeholder: 'National Assembly' },
  { id: 'population', label: 'Population', section: 'stats', key: 'population', kind: 'number', max: 1_000_000_000_000, integer: true, placeholder: '48.2 million' },
  { id: 'areaKm2', label: 'Area in km²', section: 'stats', key: 'areaKm2', kind: 'number', max: 1e10, placeholder: '512,000' },
  { id: 'gdpUsd', label: 'GDP in US dollars', section: 'stats', key: 'gdpUsd', kind: 'number', max: 1e16, placeholder: '1.94 trillion' },
  { id: 'lifeExpectancy', label: 'Life expectancy in years', section: 'stats', key: 'lifeExpectancy', kind: 'number', max: 200, placeholder: '78.4' },
  { id: 'activeMilitary', label: 'Armed forces', section: 'stats', key: 'activeMilitary', kind: 'number', max: 1_000_000_000_000, integer: true, placeholder: '120,000', help: 'People in active service.' },
  { id: 'currency', label: 'Currency', section: 'bank', key: 'currency', kind: 'text', max: 80, placeholder: 'Selun' },
  { id: 'currencyCode', label: 'Currency code', section: 'bank', key: 'code', kind: 'text', max: 10, placeholder: 'TLS' },
  { id: 'drivesOn', label: 'Drives on', section: 'wiki', key: 'drivesOn', kind: 'choice', max: 5, options: ['left', 'right'], help: 'The side of the road. It is in the Markdown and the wiki infobox, and on a card that has room for it.' },
] as const satisfies readonly Field[];

export type EditField = (typeof EDIT_FIELDS)[number];
export type EditKey = EditField['id'];

/** What the visitor has typed over the profile's own values. A key that is absent is untouched. */
export type Edits = Partial<Record<EditKey, string>>;

/** A field as the form needs it: the optional parts are there to ask for, whichever field it is. */
export type FormField = Field & { id: EditKey };

/** The fields in the groups the form shows them in: one for each section they belong to. */
export const EDIT_GROUPS: readonly { section: SectionName; title: string; fields: readonly FormField[] }[] = (
  [
    ['identity', 'Names and basics'],
    ['government', 'Government'],
    ['stats', 'Numbers'],
    ['bank', 'Money'],
    ['wiki', 'Roads'],
  ] as const
).map(([section, title]) => ({ section, title, fields: EDIT_FIELDS.filter((field) => field.section === section) }));

/** Typed, but not something this field can take: the card keeps what it had. */
const UNREAD = Symbol('unread');

/** What a field makes of what was typed: a value, undefined for "emptied", or UNREAD. */
function read(field: EditField, typed: string): string | number | string[] | undefined | typeof UNREAD {
  if (field.kind === 'text') return clean.text(typed, field.max);
  if (field.kind === 'choice') {
    const answer = typed.trim().toLowerCase();
    if (!answer) return undefined;
    return (field.options as readonly string[]).includes(answer) ? answer : UNREAD;
  }
  if (field.kind === 'list') {
    const items = clean.list(typed.split(/[,;]/), field.max, (item) => clean.text(item, 80));
    return items.length ? items : undefined;
  }
  if (!typed.trim()) return undefined;
  const parsed = parseNumber(typed);
  if (parsed === null) return UNREAD;
  const value = clean.number('integer' in field && field.integer ? Math.round(parsed) : parsed, 0, field.max, { integer: 'integer' in field && field.integer });
  return value === undefined ? UNREAD : value;
}

/** The card's data with what was typed laid over it. A field emptied out removes the fact. */
export function withEdits(data: CardData, edits: Edits): CardData {
  const out: CardData = { ...data };
  const facts = out as unknown as Record<string, unknown>;
  let basics = false;
  for (const field of EDIT_FIELDS) {
    const typed = edits[field.id];
    if (typed === undefined) continue;
    const value = read(field, typed);
    if (value === UNREAD) continue;
    if (field.id === 'name') out.name = typeof value === 'string' ? value : '';
    else if (value === undefined) delete facts[field.id];
    else facts[field.id] = value;
    if (field.section === 'identity' && value !== undefined) basics = true;
  }
  // A common name that now says the same as the name says nothing.
  if (out.commonName && out.commonName === out.name) delete out.commonName;
  if (basics && !out.filled.includes('identity')) out.filled = ['identity', ...out.filled];
  // The side of the road is all a card shows of the wiki page: chosen away, the page no longer
  // counts as on the card.
  if (edits.drivesOn !== undefined && out.drivesOn === undefined) out.filled = out.filled.filter((name) => name !== 'wiki');
  return out;
}

/** True when an edit changes anything. */
export function hasEdits(edits: Edits): boolean {
  return EDIT_FIELDS.some((field) => edits[field.id] !== undefined);
}

/** The fields whose typed text can't be read: a number field holding something that isn't one. */
export function unread(edits: Edits): EditKey[] {
  return EDIT_FIELDS.filter((field) => {
    const typed = edits[field.id];
    return typed !== undefined && read(field, typed) === UNREAD;
  }).map((field) => field.id);
}

/**
 * The sections, other than the names and basics, that hold a typed fact. Those facts are on the
 * card and in its link, but not in the profile file: their sections are other tools' to write.
 */
export function typedSections(edits: Edits): SectionName[] {
  const sections = new Set<SectionName>();
  for (const field of EDIT_FIELDS) {
    const typed = edits[field.id];
    if (field.section === 'identity' || typed === undefined) continue;
    const value = read(field, typed);
    if (value !== UNREAD && value !== undefined) sections.add(field.section);
  }
  return [...sections];
}

/** A fact as the form shows it before anything is typed over it. */
export function shown(data: CardData, id: EditKey): string {
  const value = (data as unknown as Record<string, unknown>)[id];
  if (typeof value === 'number') return formatNumber(value, 2);
  if (Array.isArray(value)) return value.join(', ');
  return typeof value === 'string' ? value : '';
}

/** One section with what was typed for it written over its own keys. Every other key stays. */
function sectionWith(old: Record<string, unknown> | undefined, section: SectionName, edits: Edits): Record<string, unknown> {
  const out: Record<string, unknown> = { ...old };
  for (const field of EDIT_FIELDS) {
    const typed = edits[field.id];
    if (field.section !== section || typed === undefined) continue;
    const value = read(field, typed);
    if (value === UNREAD) continue;
    if (value === undefined) delete out[field.key];
    else out[field.key] = value;
  }
  return out;
}

/**
 * The "identity" section to save: the profile's own, with the names and basics typed here
 * written over it. Every other key of the section, known or not, comes through untouched.
 */
export function identityWith(identity: Record<string, unknown> | undefined, edits: Edits): Record<string, unknown> {
  return sectionWith(identity, 'identity', edits);
}

/**
 * The names and basics of a card as an "identity" section: what a card with no profile behind
 * it (typed in, from a link, or random) has to put in a new profile file.
 */
export function identityOf(data: CardData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const put = (key: string, value: unknown): void => {
    if (value !== undefined && value !== '') out[key] = value;
  };
  put('officialName', data.name);
  put('commonName', data.commonName);
  put('capital', data.capital);
  put('demonym', data.demonym);
  put('motto', data.motto);
  put('languages', data.languages);
  return out;
}

/**
 * A profile as it would read with everything typed here in it. For working out what the card
 * says elsewhere (the wiki infobox); never for saving, since most of it isn't Card's to write.
 */
export function profileWith(profile: unknown, edits: Edits): Record<string, unknown> {
  const whole = clean.record(profile) ?? {};
  const out: Record<string, unknown> = { ...whole };
  for (const { section } of EDIT_GROUPS) {
    if (!EDIT_FIELDS.some((field) => field.section === section && edits[field.id] !== undefined)) continue;
    out[section] = sectionWith(clean.record(whole[section]), section, edits);
  }
  return out;
}
