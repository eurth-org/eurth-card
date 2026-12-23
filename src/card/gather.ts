// Several profile files, one nation. A profile is meant to be one file that each tool adds to,
// but a tool pressed "Save profile" without a file loaded gives a file with only its own part.
// Card is where a nation ends up, so it takes those files together and makes the one file of
// them. The joining itself is @eurth/profile's `mergeProfiles`: every section of both, and
// where both hold one, the newer by its `updated`.

import { mergeProfiles, type EurthProfile } from '@eurth/profile';
import { SECTION_LABEL, type SectionName } from './model.ts';

/** The most files taken at once: a profile has seventeen sections, so more is a mistake. */
export const MAX_FILES = 20;

export interface Gathered {
  /** The one profile made of them all. */
  profile: EurthProfile;
  /** How many files went into it, the nation already loaded not counted. */
  files: number;
  /** The names the files give their nation, the one that is kept first. */
  nations: string[];
  /** The sections that came new: all of them, or those the loaded nation did not have. */
  added: string[];
  /** The sections of the loaded nation that a newer file replaced. */
  renewed: string[];
  /** The sections that more than one file held. The newer one is kept. */
  twice: string[];
}

const sections = (profile: EurthProfile): string[] => Object.keys(profile).filter((key) => key !== 'meta');

const written = (profile: EurthProfile): number => Date.parse(String(profile.meta?.updated ?? '')) || 0;

/** The fullest file leads, and gives the nation its name; between equals, the newest. */
function fullest(profiles: readonly EurthProfile[]): EurthProfile {
  return profiles.reduce((best, next) => {
    const more = sections(next).length - sections(best).length;
    return more > 0 || (more === 0 && written(next) > written(best)) ? next : best;
  });
}

/**
 * Makes one profile of several. With `onto`, the files are added to a nation that is already
 * loaded: it keeps its name, and each of its sections unless a file has a newer one.
 * Null when there is nothing to gather.
 */
export function gather(profiles: readonly EurthProfile[], onto?: EurthProfile): Gathered | null {
  if (!profiles.length) return null;
  const base = onto ?? fullest(profiles);
  const rest = profiles.filter((profile) => profile !== base);
  const profile = rest.reduce((merged, next) => mergeProfiles(merged, next), base);

  const all = onto ? [onto, ...profiles] : profiles;
  const held = new Map<string, number>();
  for (const one of all) for (const key of sections(one)) held.set(key, (held.get(key) ?? 0) + 1);

  const had = new Set(onto ? sections(onto) : []);
  const nations: string[] = [];
  for (const one of [base, ...rest]) {
    const nation = String(one.meta?.nation ?? '').trim();
    if (nation && !nations.some((known) => known.toLowerCase() === nation.toLowerCase())) nations.push(nation);
  }

  const record = profile as unknown as Record<string, unknown>;
  const before = base as unknown as Record<string, unknown>;
  return {
    profile,
    files: profiles.length,
    nations,
    added: sections(profile).filter((key) => !had.has(key)),
    renewed: onto ? sections(profile).filter((key) => had.has(key) && record[key] !== before[key]) : [],
    twice: [...held].filter(([, count]) => count > 1).map(([key]) => key),
  };
}

/** A section as it is called in the tool: "coat of arms", "ruling house". */
const part = (key: string): string => (SECTION_LABEL[key as SectionName] ?? key).toLowerCase();

function listed(keys: readonly string[]): string {
  const names = keys.map(part);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? '');
}

const count = (n: number, one: string, many: string): string => `${n === 1 ? 'one' : n} ${n === 1 ? one : many}`;

/** A file that could not be used, and why. */
export interface Refusal {
  name: string;
  message: string;
}

/**
 * What was done with the files, in a sentence or two for the person. Empty for the plain case:
 * one good file, loaded as it is.
 */
export function gatherNote(result: Gathered, refused: readonly Refusal[] = [], onto?: string): string {
  const said: string[] = [];
  const [kept, ...others] = result.nations;
  if (onto) {
    if (result.added.length) said.push(`Added to ${onto}: ${listed(result.added)}.`);
    if (result.renewed.length) said.push(`Renewed, because the file's was newer: ${listed(result.renewed)}.`);
    if (!result.added.length && !result.renewed.length) said.push(`Nothing new: ${onto} already has every part of ${result.files === 1 ? 'that file' : 'those files'}, as new or newer.`);
    // The loaded nation's own name in its file comes first; `onto` is how the card shows it,
    // which may be its official name, so the two are not compared.
    if (others.length) said.push(`${result.files === 1 ? 'That file is' : 'Some of those files are'} named for another nation (${others.join(', ')}); the card keeps ${onto}.`);
  } else if (result.files > 1) {
    said.push(`Gathered from ${count(result.files, 'file', 'files')} into one nation: ${listed(result.added)}.`);
    if (result.twice.length) said.push(`More than one file held the ${listed(result.twice)}; the newer was kept.`);
    if (others.length) said.push(`The files name more than one nation (${[kept, ...others].join(', ')}); the card goes by the fullest file, ${kept}.`);
  }
  if (refused.length) {
    const names = refused.map((file) => file.name).filter(Boolean);
    const some = count(refused.length, 'file was', 'files were');
    said.push(`${some.charAt(0).toUpperCase()}${some.slice(1)} left out${names.length ? `: ${names.join(', ')}` : ''}. ${refused[0]?.message ?? ''}`.trim());
  }
  if (said.length && (onto || result.files > 1)) said.push('Save profile gives you all of it as one file.');
  return said.join(' ');
}
