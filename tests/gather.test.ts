// Several profile files, one nation: what Card makes of them, and what it says it did.

import { readFileSync } from 'node:fs';
import { validateProfile, type EurthProfile } from '@eurth/profile';
import { describe, expect, it } from 'vitest';
import { MAX_FILES, gather, gatherNote } from '../src/card/gather.ts';
import { CARD_SECTIONS, complete, counted, SECTIONS } from '../src/card/model.ts';
import { readCard } from '../src/card/read.ts';
import { readFiles } from '../src/tool/files.ts';
import { example, oneSection } from './helpers.ts';

const full = example('calderwyn') as unknown as EurthProfile;
const one = (name: (typeof SECTIONS)[number]) => oneSection(name) as unknown as EurthProfile;
const dated = (profile: EurthProfile, section: string, updated: string, more: Record<string, unknown> = {}) =>
  ({ ...profile, [section]: { ...(profile as unknown as Record<string, Record<string, unknown>>)[section], updated, ...more } }) as EurthProfile;
const tool = readFileSync(new URL('../src/tool/Card.svelte', import.meta.url), 'utf8');
const files = readFileSync(new URL('../src/tool/files.ts', import.meta.url), 'utf8');

describe('several files, gathered into one nation', () => {
  it('makes the whole nation of a file for each section', () => {
    const result = gather(SECTIONS.map(one));
    expect(result?.files).toBe(16);
    expect(result?.added).toHaveLength(16);
    expect(result?.twice).toEqual([]);
    expect(result?.nations).toEqual(['Calderwyn']);
    // The same card as the one file gives, gold edge and all.
    const card = readCard(result?.profile);
    expect(counted(card)).toHaveLength(CARD_SECTIONS.length);
    expect(complete(card)).toBe(true);
    expect(card.filled).toEqual(readCard(full).filled);
    expect(validateProfile(result?.profile).ok).toBe(true);
  });

  it('gives one file back as it came', () => {
    const flag = one('flag');
    const result = gather([flag]);
    expect(result?.profile).toBe(flag);
    expect(gatherNote(result!)).toBe('');
    expect(gather([])).toBeNull();
  });

  it('keeps the newer of a part that two files hold, whichever came first', () => {
    const old = dated(one('government'), 'government', '2026-01-01T00:00:00Z', { form: 'Old republic' });
    const fresh = dated(one('government'), 'government', '2026-12-01T00:00:00Z', { form: 'New kingdom' });
    for (const order of [[old, fresh, one('flag')], [one('flag'), fresh, old]]) {
      const result = gather(order);
      expect(readCard(result?.profile).government).toBe('New kingdom');
      expect(result?.twice).toEqual(['government']);
      expect(gatherNote(result!)).toContain('More than one file held the government; the newer was kept.');
    }
  });

  it('goes by the fullest file for the name, and says so when the files disagree', () => {
    const other = { ...one('flag'), meta: { schema: 1, nation: 'Orioni', updated: '2026-12-20T00:00:00Z' } } as EurthProfile;
    const result = gather([other, full]);
    expect(result?.profile.meta.nation).toBe('Calderwyn');
    expect(result?.nations).toEqual(['Calderwyn', 'Orioni']);
    expect(gatherNote(result!)).toContain('The files name more than one nation (Calderwyn, Orioni); the card goes by the fullest file, Calderwyn.');
    // The same name in other letters is the same nation.
    const shout = { ...one('flag'), meta: { ...full.meta, nation: ' CALDERWYN ' } } as EurthProfile;
    expect(gather([full, shout])?.nations).toEqual(['Calderwyn']);
  });

  it('says what it gathered, and that Save profile gives the one file', () => {
    const note = gatherNote(gather([one('flag'), one('arms'), one('dynasty')])!);
    expect(note).toBe('Gathered from 3 files into one nation: flag, coat of arms and ruling house. Save profile gives you all of it as one file.');
  });

  it('changes none of the files it is given', () => {
    const first = one('flag');
    const second = one('arms');
    const before = JSON.stringify([first, second]);
    gather([first, second]);
    expect(JSON.stringify([first, second])).toBe(before);
  });
});

describe('a file added to the nation that is loaded', () => {
  const loaded = { meta: full.meta, identity: full.identity, flag: full.flag } as EurthProfile;

  it('adds what is new and keeps the nation’s name', () => {
    const stranger = { ...one('arms'), meta: { schema: 1, nation: 'Orioni', updated: '2026-12-20T00:00:00Z' } } as EurthProfile;
    const result = gather([stranger], loaded);
    expect(result?.profile.meta.nation).toBe('Calderwyn');
    expect(result?.added).toEqual(['arms']);
    expect(result?.renewed).toEqual([]);
    expect(readCard(result?.profile).filled).toEqual(['identity', 'flag', 'arms']);
    expect(gatherNote(result!, [], 'Calderwyn')).toBe(
      'Added to Calderwyn: coat of arms. That file is named for another nation (Orioni); the card keeps Calderwyn. Save profile gives you all of it as one file.',
    );
    // The card may show the nation by its official name: that is no other nation.
    expect(gatherNote(gather([one('arms')], loaded)!, [], 'Kingdom of Calderwyn')).toBe('Added to Kingdom of Calderwyn: coat of arms. Save profile gives you all of it as one file.');
  });

  it('renews a part only from a newer file', () => {
    const newer = dated(one('flag'), 'flag', '2030-01-01T00:00:00Z');
    const older = dated(one('flag'), 'flag', '2001-01-01T00:00:00Z');
    expect(gather([newer], loaded)?.renewed).toEqual(['flag']);
    expect(gatherNote(gather([newer], loaded)!, [], 'Calderwyn')).toContain("Renewed, because the file's was newer: flag.");
    const kept = gather([older], loaded);
    expect(kept?.renewed).toEqual([]);
    expect((kept?.profile as unknown as Record<string, unknown>).flag).toBe(loaded.flag);
    expect(gatherNote(kept!, [], 'Calderwyn')).toContain('Nothing new: Calderwyn already has every part of that file, as new or newer.');
  });
});

describe('reading the files', () => {
  const file = (name: string, value: unknown) => new File([typeof value === 'string' ? value : JSON.stringify(value)], name, { type: 'application/json' });

  it('takes the profiles and names the files it can’t use', async () => {
    const picked = await readFiles([file('flag.eurth.json', one('flag')), file('notes.json', '{"hello": 1}'), file('arms.eurth.json', one('arms')), file('broken.json', '{')]);
    expect(picked.profiles).toHaveLength(2);
    expect(picked.refused.map((refusal) => refusal.name)).toEqual(['notes.json', 'broken.json']);
    expect(picked.refused[0]?.message).toMatch(/\.$/);
    const note = gatherNote(gather(picked.profiles)!, picked.refused);
    expect(note).toContain('Gathered from 2 files into one nation: flag and coat of arms.');
    expect(note).toContain('2 files were left out: notes.json, broken.json.');
  });

  it('says so when one good file comes with one that isn’t a profile', async () => {
    const picked = await readFiles([file('flag.eurth.json', one('flag')), file('holiday.json', '[]')]);
    expect(gatherNote(gather(picked.profiles)!, picked.refused)).toMatch(/^One file was left out: holiday\.json\. /);
  });

  it('turns away more files than a nation can have', async () => {
    const many = Array.from({ length: MAX_FILES + 1 }, (_, index) => file(`${index}.eurth.json`, one('flag')));
    const picked = await readFiles(many);
    expect(picked.profiles).toEqual([]);
    expect(picked.refused[0]?.message).toContain(`more than ${MAX_FILES} files`);
  });

  it('is what the tool’s picker and its drop use, and both take several files', () => {
    expect(files).toContain('input.multiple = true');
    expect(files).toContain('Array.from(transfer.files ?? [])');
    expect(tool).toContain('const picked = await pickProfiles();');
    expect(tool).toContain('$effect(() => profilesDrop(window, took));');
    // @eurth/profile's own picker and drop take one file: the tool no longer uses them.
    expect(tool).not.toMatch(/\bpickProfile\(|\bprofileDrop\(/);
  });

  it('asks before it touches a nation that is loaded', () => {
    expect(tool).toContain("if (origin === 'profile' && profile) {");
    expect(tool).toContain('<dialog class="eu-dialog" bind:this={choice} aria-labelledby="ask-title"');
    expect(tool).toContain('Add to {name}</button>');
    expect(tool).toContain('Replace it</button>');
    expect(tool).toContain('Keep mine</button>');
  });
});
