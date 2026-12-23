import { describe, expect, it } from 'vitest';
import { EDIT_FIELDS, EDIT_GROUPS, hasEdits, identityWith, profileWith, shown, typedSections, unread, withEdits } from '../src/card/edit.ts';
import { readCard } from '../src/card/read.ts';
import { bare, calderwyn, vantmoor } from './helpers.ts';

describe('editing the name, the capital and the motto', () => {
  it('leaves a card alone when nothing is typed', () => {
    expect(withEdits(calderwyn(), {})).toEqual(calderwyn());
    expect(hasEdits({})).toBe(false);
    expect(hasEdits({ motto: '' })).toBe(true);
  });

  it('lays what is typed over the profile', () => {
    const card = withEdits(calderwyn(), { name: 'Free State of Calderwyn', capital: 'Wynmere', motto: 'Onward' });
    expect(card).toMatchObject({ name: 'Free State of Calderwyn', capital: 'Wynmere', motto: 'Onward', commonName: 'Calderwyn' });
    expect(card.population).toBe(12_480_000);
  });

  it('removes what is emptied out', () => {
    const card = withEdits(calderwyn(), { capital: '  ', motto: '' });
    expect(card.capital).toBeUndefined();
    expect(card.motto).toBeUndefined();
    expect(withEdits(calderwyn(), { name: '' }).name).toBe('');
  });

  it('cleans what is typed as it cleans a file', () => {
    const card = withEdits(bare(), { name: `Te‮land${'x'.repeat(200)}`, motto: 'a\n\nb' });
    expect(card.name).toHaveLength(80);
    expect(card.name.startsWith('Teland')).toBe(true);
    expect(card.motto).toBe('a b');
  });

  it('drops a common name that only repeats the name', () => {
    expect(withEdits(calderwyn(), { name: 'Calderwyn' }).commonName).toBeUndefined();
  });

  it('counts the names and basics as filled once something is typed', () => {
    expect(withEdits(bare(), { capital: 'Selunna' }).filled).toEqual(['identity']);
    expect(withEdits(bare(), { capital: ' ' }).filled).toEqual([]);
    expect(withEdits(vantmoor(), { motto: 'x' }).filled).toEqual(vantmoor().filled);
  });

  it('does not change what it is given', () => {
    const before = calderwyn();
    withEdits(before, { name: 'X', capital: '', motto: 'Y' });
    expect(before).toEqual(calderwyn());
  });
});

describe('the section to save', () => {
  const identity = { link: 'https://wiki.eurth.org/', commonName: 'Calderwyn', officialName: 'Kingdom of Calderwyn', capital: 'Haldermouth', languages: ['Calderwynian'], future: { kept: true } };

  it('writes only what was edited and keeps every other key', () => {
    expect(identityWith(identity, { capital: 'Wynmere' })).toEqual({ ...identity, capital: 'Wynmere' });
    expect(identityWith(identity, {})).toEqual(identity);
    expect(identityWith(identity, { name: 'Free State', motto: 'Onward' })).toEqual({ ...identity, officialName: 'Free State', motto: 'Onward' });
  });

  it('removes a key that was emptied', () => {
    expect(identityWith(identity, { capital: '' })).not.toHaveProperty('capital');
  });

  it('starts a section where there was none', () => {
    expect(identityWith(undefined, { name: 'Teland' })).toEqual({ officialName: 'Teland' });
    expect(readCard({ identity: identityWith(undefined, { name: 'Teland', motto: 'Steady' }) })).toMatchObject({ name: 'Teland', motto: 'Steady' });
  });

  it('does not change the section it is given', () => {
    const copy = structuredClone(identity);
    identityWith(identity, { name: 'X', capital: '' });
    expect(identity).toEqual(copy);
  });
});

describe('typing the facts, with no profile at all', () => {
  const blank = () => readCard({});

  it('makes a card from what is typed: who governs, how many people, what money', () => {
    const card = withEdits(blank(), {
      name: 'Republic of Teland',
      capital: 'Selunna',
      demonym: 'Telandic',
      languages: 'Telandic, Low Eskish;  ',
      government: 'Parliamentary republic',
      headOfState: 'President Maelin Ostrevin',
      population: '48.2 million',
      areaKm2: '512,000',
      gdpUsd: '$1.94 trillion',
      lifeExpectancy: '78.4',
      activeMilitary: '120 000',
      currency: 'Selun',
      currencyCode: 'TLS',
    });
    expect(card).toMatchObject({
      name: 'Republic of Teland',
      capital: 'Selunna',
      demonym: 'Telandic',
      languages: ['Telandic', 'Low Eskish'],
      government: 'Parliamentary republic',
      headOfState: 'President Maelin Ostrevin',
      population: 48_200_000,
      areaKm2: 512_000,
      gdpUsd: 1.94e12,
      lifeExpectancy: 78.4,
      activeMilitary: 120_000,
      currency: 'Selun',
      currencyCode: 'TLS',
    });
    // Only the names and basics count as a filled section: the rest is not in any profile.
    expect(card.filled).toEqual(['identity']);
  });

  it('reads numbers however they are typed, and leaves the card alone when it can’t', () => {
    expect(withEdits(calderwyn(), { population: '13 million' }).population).toBe(13_000_000);
    expect(withEdits(calderwyn(), { population: '12,480,001.4' }).population).toBe(12_480_001);
    expect(withEdits(calderwyn(), { population: 'lots' }).population).toBe(12_480_000);
    expect(withEdits(calderwyn(), { population: '-5' }).population).toBe(12_480_000);
    expect(withEdits(calderwyn(), { gdpUsd: '9e99' }).gdpUsd).toBe(calderwyn().gdpUsd);
    expect(unread({ population: 'lots', gdpUsd: '1 trillion', areaKm2: '-1', capital: 'anything' })).toEqual(['population', 'areaKm2']);
    expect(unread({ population: '' })).toEqual([]);
  });

  it('removes a fact that is emptied out', () => {
    const card = withEdits(calderwyn(), { population: ' ', government: '', languages: ' , ' });
    expect(card.population).toBeUndefined();
    expect(card.government).toBeUndefined();
    expect(card.languages).toBeUndefined();
  });

  it('shows each fact as it could be typed back', () => {
    const data = calderwyn();
    expect(shown(data, 'population')).toBe('12,480,000');
    expect(shown(data, 'languages')).toBe('Calderwynian, Low Eskish');
    expect(shown(data, 'name')).toBe('Kingdom of Calderwyn');
    expect(shown(blank(), 'gdpUsd')).toBe('');
    for (const field of EDIT_FIELDS) expect(withEdits(data, { [field.id]: shown(data, field.id) }), field.id).toEqual(data);
  });

  it('says which other tools’ sections hold typed facts', () => {
    expect(typedSections({ name: 'X', capital: 'Y' })).toEqual([]);
    expect(typedSections({ government: 'Republic', population: '5 million', currency: '' })).toEqual(['government', 'stats']);
    expect(typedSections({ population: 'lots' })).toEqual([]);
  });

  it('keeps every field in a group, and every group to one section', () => {
    expect(EDIT_GROUPS.flatMap((group) => group.fields)).toHaveLength(EDIT_FIELDS.length);
    expect(EDIT_GROUPS.map((group) => group.section)).toEqual(['identity', 'government', 'stats', 'bank', 'wiki']);
  });
});

describe('what is saved, and what only the card knows', () => {
  it('saves the names and basics, and nothing that belongs to another tool', () => {
    const edits = { name: 'Teland', demonym: 'Telandic', languages: 'Telandic, Eskish', government: 'Republic', population: '5 million', currency: 'Selun' };
    expect(identityWith(undefined, edits)).toEqual({ officialName: 'Teland', demonym: 'Telandic', languages: ['Telandic', 'Eskish'] });
    expect(identityWith({ languages: ['Old'] }, { languages: '' })).toEqual({});
  });

  it('can read a profile as if the typed facts were in it, without changing the profile', () => {
    const profile = { meta: { nation: 'Teland' }, stats: { population: 1, link: 'kept' }, flag: { svg: '<svg/>' } };
    const copy = structuredClone(profile);
    const made = profileWith(profile, { population: '5 million', government: 'Republic', currencyCode: 'TLS', lifeExpectancy: 'old' });
    expect(made.stats).toEqual({ population: 5_000_000, link: 'kept' });
    expect(made.government).toEqual({ form: 'Republic' });
    expect(made.bank).toEqual({ code: 'TLS' });
    expect(made.flag).toBe(profile.flag);
    expect(profile).toEqual(copy);
    expect(readCard(made)).toMatchObject({ population: 5_000_000, government: 'Republic', currencyCode: 'TLS' });
    expect(profileWith(null, {})).toEqual({});
  });
});
